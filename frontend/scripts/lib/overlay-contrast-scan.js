// 浏览器侧：压图文字（图片上叠加的文字）对比度实测。
//
// axe 的 color-contrast 规则合成不了「图片 + 兄弟遮罩」，压图文字长期是盲区
//（docs/frontend-ui-audit.md Round 19：「媒体压字层豁免(color-contrast): 0 节点」）。
// 这里按真实绘制顺序复算有效背景：
//   照片像素（object-fit: cover 映射）
//     → 宿主内盖在图上的定位层（scrim 渐变 / 半透明底）
//     → 文字自身及其祖先链上的背景色（由外向内，愈内层愈上）
//   最后与文字色算 WCAG 对比度。
//
// 性能约束（实测踩坑：逐候选新建 canvas + 密集 getImageData 会把 eval 拖到超时，
// 结果是「无输出」被上层兜底成空数组 → 门禁假绿）：
//   1) 只看**自身直接承载文字**的元素；
//   2) 同一张图片只画一次 canvas（按图片缓存）；
//   3) 每个候选最多取 ~120 个采样点。
//
// 返回：{ items: [...], candidates: N, measured: M, error: string|null }
(() => {
  var C = { candidates: 0, measured: 0, items: [] };
  try {
    var srgb = function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    var lum = function (r, g, b) { return 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b); };
    var ratio = function (l1, l2) { return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
    var parseColor = function (str) {
      if (!str) return null;
      var m = String(str).match(/rgba?\(([^)]+)\)/);
      if (m) {
        var p = m[1].split(/[,\s\/]+/).filter(Boolean).map(Number);
        return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
      }
      var ms = String(str).match(/color\(srgb ([^)]+)\)/);
      if (ms) {
        var q = ms[1].split(/[\s\/]+/).filter(Boolean).map(Number);
        if (q.length >= 3) return { r: q[0] * 255, g: q[1] * 255, b: q[2] * 255, a: q.length > 3 ? q[3] : 1 };
      }
      return null;
    };
    var parseGradient = function (bg) {
      if (!bg || bg === 'none' || bg.indexOf('gradient') < 0) return null;
      var inner = bg.slice(bg.indexOf('(') + 1, bg.lastIndexOf(')'));
      if (!inner) return null;
      var parts = inner.split(/,(?![^(]*\))/).map(function (s) { return s.trim(); });
      var raw = [];
      parts.slice(1).forEach(function (s) {
        var c = parseColor(s);
        if (!c) return;
        var pct = s.match(/([\d.]+)%/);
        raw.push({ c: c, t: pct ? parseFloat(pct[1]) / 100 : null });
      });
      if (!raw.length) return null;
      var prev = 0;
      raw.forEach(function (s) { if (s.t === null) s.t = prev; prev = s.t; });
      return raw.sort(function (a, b) { return a.t - b.t; });
    };
    var gradAt = function (stops, t) {
      if (t <= stops[0].t) return stops[0].c;
      for (var i = 1; i < stops.length; i++) {
        if (t <= stops[i].t) {
          var a = stops[i - 1], b = stops[i];
          var span = b.t - a.t;
          var k = span > 0 ? (t - a.t) / span : 0;
          return { r: a.c.r + (b.c.r - a.c.r) * k, g: a.c.g + (b.c.g - a.c.g) * k, b: a.c.b + (b.c.b - a.c.b) * k, a: a.c.a + (b.c.a - a.c.a) * k };
        }
      }
      var last = stops[stops.length - 1];
      return { r: last.c.r, g: last.c.g, b: last.c.b, a: last.c.a };
    };
    var isLarge = function (size, weight) {
      var px = parseFloat(size) || 0;
      var w = parseInt(weight, 10) || 400;
      return px >= 24 || (px >= 18.66 && w >= 700);
    };
    var ownText = function (el) {
      var nodes = el.childNodes;
      for (var i = 0; i < nodes.length; i++) {
        if (nodes[i].nodeType === 3 && nodes[i].textContent.trim()) return true;
      }
      return false;
    };
    var canvasCache = new Map();
    var canvasOf = function (img, ir) {
      var hit = canvasCache.get(img);
      if (hit) return hit;
      var cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(ir.width));
      cv.height = Math.max(1, Math.round(ir.height));
      var ctx = cv.getContext('2d', { willReadFrequently: true });
      var iw = img.naturalWidth, ih = img.naturalHeight;
      var fit = Math.max(cv.width / iw, cv.height / ih);
      var sw = cv.width / fit, sh = cv.height / fit;
      ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
      var entry = { cv: cv, ctx: ctx };
      canvasCache.set(img, entry);
      return entry;
    };
    var all = Array.prototype.slice.call(document.querySelectorAll('h1,h2,h3,h4,p,span,div,button,a'));
    // 只测**策展目标**：启发式「白字且与图片相交」会把角标、胶囊、列表元信息一并算成
    // 压图文字 → 假阳性淹没真问题。策展面即设计上确实压在照片上的文字：
    //   feed-card-title   整卡图片卡的标题（底部 scrim 承托）
    //   feed-card-meta    整卡图片卡顶部作者行（顶部 scrim 承托）
    //   group-cover-title 群组封面标题（cover scrim 承托）
    var targets = [
      { id: 'feed-card-title', selector: 'article.card-hover p.text-content-inverse' },
      { id: 'feed-card-meta', selector: 'article.card-hover span.text-content-inverse' },
      { id: 'group-cover-title', selector: 'h2.text-content-inverse' }
    ];
    var candidates = [];
    targets.forEach(function (t) {
      var list = [];
      try { list = document.querySelectorAll(t.selector); } catch (e) { list = []; }
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        if (!ownText(el)) continue;
        var txt = (el.textContent || '').trim();
        if (!txt || txt.length > 60) continue;
        var cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.9) continue;
        var col = parseColor(cs.color);
        if (!col || col.a < 0.9) continue;
        if (col.r < 200 || col.g < 200 || col.b < 200) continue;
        var r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) continue;
        el.__overlayTarget = t.id || t.selector;
        candidates.push(el);
      }
    });
    C.candidates = candidates.length;
    candidates.forEach(function (el) {
      var r = el.getBoundingClientRect();
      var img = null, node = el;
      while (node && !img) {
        var list = node.querySelectorAll ? node.querySelectorAll('img') : [];
        for (var q = 0; q < list.length; q++) {
          var cand = list[q];
          if (!cand.naturalWidth) continue;
          var cr = cand.getBoundingClientRect();
          if (cr.bottom < r.top || cr.top > r.bottom || cr.right < r.left || cr.left > r.right) continue;
          img = cand;
          break;
        }
        node = node.parentElement;
      }
      if (!img) return;
      var ir = img.getBoundingClientRect();
      var host = img.parentElement;
      while (host && !host.contains(el)) host = host.parentElement;
      if (!host) return;
      var cs = getComputedStyle(el);
      var tc = parseColor(cs.color);
      if (!tc) return;

      // 覆盖层（由下至上）：宿主内盖在图上的定位层 → 文字链上的背景层
      var layers = [];
      var hostLayers = host.querySelectorAll('div,span');
      for (var i = 0; i < hostLayers.length; i++) {
        var l = hostLayers[i];
        if (l.contains(el)) continue;
        var lcs = getComputedStyle(l);
        if (lcs.position !== 'absolute' && lcs.position !== 'fixed') continue;
        var lr = l.getBoundingClientRect();
        if (lr.width < 2 || lr.height < 2) continue;
        var g = parseGradient(lcs.backgroundImage);
        var bc = parseColor(lcs.backgroundColor);
        if (!g && (!bc || bc.a <= 0.02)) continue;
        layers.push({ grad: g, bg: bc, rect: lr });
      }
      // 文字链（由外向内）：每层的背景色/渐变都盖在照片之上
      var chain = [];
      var node2 = el;
      while (node2 && node2 !== host) {
        var ncs = getComputedStyle(node2);
        var nbg = parseColor(ncs.backgroundColor);
        var ng = parseGradient(ncs.backgroundImage);
        // 完全不透明且不含这张图的层 → 照片被它整个盖住，文字根本不在照片上
        if (nbg && nbg.a >= 0.9 && !node2.contains(img)) return;
        if ((nbg && nbg.a > 0.02) || ng) {
          var nr = node2.getBoundingClientRect();
          if (nr.width >= 2 && nr.height >= 2) chain.push({ grad: ng, bg: nbg, rect: nr });
        }
        node2 = node2.parentElement;
      }
      chain.reverse();
      layers = layers.concat(chain);

      var entry = canvasOf(img, ir);
      var ctx = entry.ctx;
      var cv = entry.cv;
      var x0 = Math.max(0, Math.round(r.left - ir.left));
      var x1 = Math.min(cv.width, Math.round(r.right - ir.left));
      var y0 = Math.max(0, Math.round(r.top - ir.top));
      var y1 = Math.min(cv.height, Math.round(r.bottom - ir.top));
      if (x1 <= x0 || y1 <= y0) return;
      var step = Math.max(2, Math.ceil(Math.sqrt(((x1 - x0) * (y1 - y0)) / 120)));
      var min = Infinity, sum = 0, n = 0;
      for (var y = y0; y < y1; y += step) {
        for (var x = x0; x < x1; x += step) {
          var d = ctx.getImageData(x, y, 1, 1).data;
          var pr = d[0], pg = d[1], pb = d[2];
          for (var s = 0; s < layers.length; s++) {
            var sc = layers[s];
            var sx = x + ir.left, sy = y + ir.top;
            if (sx < sc.rect.left || sx > sc.rect.right || sy < sc.rect.top || sy > sc.rect.bottom) continue;
            if (sc.grad) {
              var t = sc.grad[0].t <= sc.grad[sc.grad.length - 1].t
                ? (sc.rect.bottom - sy) / sc.rect.height
                : (sy - sc.rect.top) / sc.rect.height;
              var gc = gradAt(sc.grad, Math.max(0, Math.min(1, t)));
              pr = pr * (1 - gc.a) + gc.r * gc.a; pg = pg * (1 - gc.a) + gc.g * gc.a; pb = pb * (1 - gc.a) + gc.b * gc.a;
            } else if (sc.bg && sc.bg.a > 0) {
              pr = pr * (1 - sc.bg.a) + sc.bg.r * sc.bg.a; pg = pg * (1 - sc.bg.a) + sc.bg.g * sc.bg.a; pb = pb * (1 - sc.bg.a) + sc.bg.b * sc.bg.a;
            }
          }
          var cr2 = ratio(lum(pr, pg, pb), lum(tc.r, tc.g, tc.b));
          if (cr2 < min) min = cr2;
          sum += cr2; n++;
        }
      }
      if (!isFinite(min) || n === 0) return;
      var large = isLarge(cs.fontSize, cs.fontWeight);
      C.items.push({
        label: (el.__overlayTarget || '') + ' ' + (el.getAttribute('aria-label') || (el.textContent || '').trim()).slice(0, 18),
        min: Number(min.toFixed(2)),
        avg: Number((sum / n).toFixed(2)),
        threshold: large ? 3 : 4.5,
        fontSize: cs.fontSize,
        fontWeight: cs.fontWeight,
        textColor: cs.color
      });
      C.measured++;
    });
    return JSON.stringify({ items: C.items, candidates: C.candidates, measured: C.measured, error: null });
  } catch (err) {
    return JSON.stringify({ items: C.items, candidates: C.candidates, measured: C.measured, error: String(err && err.message ? err.message : err) });
  }
})()