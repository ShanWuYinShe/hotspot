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
// 策展方式（Round 23）：承载元素显式标注 `data-overlay-text="<id>"`，探针按属性收集，
// 不再靠结构选择器猜 —— 同一种卡片在多个页面复用，label 必须能指出是哪个组件；
// 旧的三条结构选择器保留为**兼容兜底**（元素没有 data 属性时才用），避免漏测历史页面。
//
// 渐变方向（Round 23 修复）：旧实现按「第一个 stop 的百分比是否小于最后一个」判方向，
// 但 stop 解析后恒为升序 → 顶部 to-bottom 渐变会被当成 to-top 反向映射（顶部 scrim 量出假低值）。
// 现在按 CSS 角度（`to bottom` / `135deg`）在元素矩形内投影取 t。
//
// 文字透明度（Round 23）：旧实现把 opacity<0.9 或色 alpha<0.9 的元素直接跳过（且不报错），
// `opacity-emphasis`（0.8）的小字因此从未被量过。现在把「文字色 × 元素 opacity」
// 合成为实际字形色再算对比度（WCAG 口径：字形是半透明时与背景混合后的颜色参与计算）。
//
// 返回：{ items: [...], targets: {...}, candidates: N, measured: M, skipped: [...], error: string|null }
(() => {
  var C = { candidates: 0, measured: 0, items: [], targets: {}, skipped: [] };
  try {
    var srgb = function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    var lum = function (r, g, b) { return 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b); };
    var ratio = function (l1, l2) { return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
    var clamp01 = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
    var parseColor = function (str) {
      if (!str) return null;
      var s = String(str).trim();
      if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
      var m = s.match(/rgba?\(([^)]+)\)/);
      if (m) {
        var p = m[1].split(/[,\s\/]+/).filter(Boolean).map(Number);
        return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
      }
      var ms = s.match(/color\(srgb ([^)]+)\)/);
      if (ms) {
        var q = ms[1].split(/[\s\/]+/).filter(Boolean).map(Number);
        if (q.length >= 3) return { r: q[0] * 255, g: q[1] * 255, b: q[2] * 255, a: q.length > 3 ? q[3] : 1 };
      }
      return null;
    };
    // CSS 渐变角度：0deg = to top，90deg = to right（与 CSS 规范一致）。
    var angleOf = function (head) {
      var t = String(head || '').trim().toLowerCase();
      var m = t.match(/^to\s+(top|bottom|left|right)(?:\s+(top|bottom|left|right))?$/);
      if (m) {
        var a = m[1], b = m[2];
        if (b) {
          if ((a === 'top' && b === 'right') || (a === 'right' && b === 'top')) return 45;
          if ((a === 'bottom' && b === 'right') || (a === 'right' && b === 'bottom')) return 135;
          if ((a === 'bottom' && b === 'left') || (a === 'left' && b === 'bottom')) return 225;
          if ((a === 'top' && b === 'left') || (a === 'left' && b === 'top')) return 315;
        }
        return a === 'top' ? 0 : a === 'right' ? 90 : a === 'bottom' ? 180 : 270;
      }
      var md = t.match(/^(-?[\d.]+)deg$/);
      if (md) return parseFloat(md[1]);
      var mt = t.match(/^(-?[\d.]+)turn$/);
      if (mt) return parseFloat(mt[1]) * 360;
      var mr = t.match(/^(-?[\d.]+)rad$/);
      if (mr) return (parseFloat(mr[1]) * 180) / Math.PI;
      return null;
    };
    var parseGradient = function (bg) {
      if (!bg || bg === 'none' || bg.indexOf('gradient') < 0) return null;
      var inner = bg.slice(bg.indexOf('(') + 1, bg.lastIndexOf(')'));
      if (!inner) return null;
      var parts = inner.split(/,(?![^(]*\))/).map(function (s) { return s.trim(); });
      if (!parts.length) return null;
      // 首个片段是方向（不是颜色）时取出角度；CSS 缺省方向为 180deg（to bottom）。
      var deg = 180;
      var start = 0;
      if (!parseColor(parts[0])) {
        var a = angleOf(parts[0]);
        if (a !== null) { deg = a; start = 1; }
      }
      var raw = [];
      parts.slice(start).forEach(function (s) {
        var c = parseColor(s);
        if (!c) return;
        // 百分比只认「本 stop 段」里的最后一个 N%（颜色函数内部的数字不带 %）
        var pcts = s.match(/([\d.]+)%/g);
        var t = pcts ? parseFloat(pcts[pcts.length - 1]) / 100 : null;
        raw.push({ c: c, t: t });
      });
      if (!raw.length) return null;
      var prev = 0;
      raw.forEach(function (s) { if (s.t === null) s.t = prev; else prev = s.t; s.t = clamp01(s.t); });
      raw.sort(function (a, b) { return a.t - b.t; });
      return { stops: raw, deg: deg };
    };
    var gradT = function (g, rect, x, y) {
      var rad = (g.deg * Math.PI) / 180;
      var sin = Math.sin(rad), cos = Math.cos(rad);
      var w = rect.width, h = rect.height;
      var len = Math.abs(w * sin) + Math.abs(h * cos);
      if (!len) return 0;
      var cx = rect.left + w / 2, cy = rect.top + h / 2;
      // 屏幕坐标 y 向下；CSS 角度向量为 (sin, -cos)。
      return clamp01(0.5 + ((x - cx) * sin - (y - cy) * cos) / len);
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
    // 策展面：显式 data 标注（唯一入口）；旧结构选择器只在元素缺 data 时兜底。
    var ATTR = 'data-overlay-text';
    var LEGACY = [
      { id: 'feed-card-title', selector: 'article.card-hover p.text-content-inverse' },
      { id: 'feed-card-meta', selector: 'article.card-hover span.text-content-inverse' },
      { id: 'group-cover-title', selector: 'h2.text-content-inverse' }
    ];
    var seen = new Set();
    var candidates = [];
    var push = function (el, id) {
      if (!el || seen.has(el)) return;
      seen.add(el);
      if (!ownText(el)) return;
      var txt = (el.textContent || '').trim();
      if (!txt || txt.length > 80) { C.skipped.push({ target: id, reason: 'text-length' }); return; }
      var cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') return;
      var r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return;
      el.__overlayTarget = id;
      candidates.push(el);
    };
    var marked = document.querySelectorAll('[' + ATTR + ']');
    for (var mi = 0; mi < marked.length; mi++) push(marked[mi], marked[mi].getAttribute(ATTR) || 'marked');
    LEGACY.forEach(function (t) {
      var list = [];
      try { list = document.querySelectorAll(t.selector); } catch (e) { list = []; }
      for (var i = 0; i < list.length; i++) {
        if (list[i].hasAttribute && list[i].hasAttribute(ATTR)) continue;
        push(list[i], t.id);
      }
    });
    C.candidates = candidates.length;
    candidates.forEach(function (el) {
      var target = el.__overlayTarget || 'unknown';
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
      if (!img) { C.skipped.push({ target: target, reason: 'no-image' }); return; }
      var ir = img.getBoundingClientRect();
      var host = img.parentElement;
      while (host && !host.contains(el)) host = host.parentElement;
      if (!host) { C.skipped.push({ target: target, reason: 'no-host' }); return; }
      var cs = getComputedStyle(el);
      var tc = parseColor(cs.color);
      if (!tc) { C.skipped.push({ target: target, reason: 'unparsable-color' }); return; }
      // 元素自身 opacity 参与字形色合成（祖先 opacity 会同时影响遮罩，不在此展开）。
      var ownOpacity = parseFloat(cs.opacity);
      if (!isFinite(ownOpacity)) ownOpacity = 1;
      var textAlpha = clamp01(tc.a * ownOpacity);
      if (textAlpha < 0.35) { C.skipped.push({ target: target, reason: 'too-transparent' }); return; }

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
      if (x1 <= x0 || y1 <= y0) { C.skipped.push({ target: target, reason: 'outside-photo' }); return; }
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
              var t = gradT(sc.grad, sc.rect, sx, sy);
              var gc = gradAt(sc.grad.stops, t);
              var ga = clamp01(gc.a);
              pr = pr * (1 - ga) + gc.r * ga; pg = pg * (1 - ga) + gc.g * ga; pb = pb * (1 - ga) + gc.b * ga;
            } else if (sc.bg && sc.bg.a > 0) {
              var ba = clamp01(sc.bg.a);
              pr = pr * (1 - ba) + sc.bg.r * ba; pg = pg * (1 - ba) + sc.bg.g * ba; pb = pb * (1 - ba) + sc.bg.b * ba;
            }
          }
          // 字形色按 alpha 与背景混合后再算对比度（半透明文字的真实观感）
          var gr = pr * (1 - textAlpha) + tc.r * textAlpha;
          var gg = pg * (1 - textAlpha) + tc.g * textAlpha;
          var gb = pb * (1 - textAlpha) + tc.b * textAlpha;
          var cr2 = ratio(lum(gr, gg, gb), lum(pr, pg, pb));
          if (cr2 < min) min = cr2;
          sum += cr2; n++;
        }
      }
      if (!isFinite(min) || n === 0) { C.skipped.push({ target: target, reason: 'empty-sample' }); return; }
      var large = isLarge(cs.fontSize, cs.fontWeight);
      C.items.push({
        target: target,
        label: target + ' ' + (el.getAttribute('aria-label') || (el.textContent || '').trim()).slice(0, 18),
        min: Number(min.toFixed(2)),
        avg: Number((sum / n).toFixed(2)),
        threshold: large ? 3 : 4.5,
        fontSize: cs.fontSize,
        fontWeight: cs.fontWeight,
        textColor: cs.color,
        textAlpha: Number(textAlpha.toFixed(3))
      });
      C.measured++;
      C.targets[target] = (C.targets[target] || 0) + 1;
    });
    return JSON.stringify({ items: C.items, targets: C.targets, candidates: C.candidates, measured: C.measured, skipped: C.skipped.slice(0, 40), error: null });
  } catch (err) {
    return JSON.stringify({ items: C.items, targets: C.targets, candidates: C.candidates, measured: C.measured, skipped: C.skipped.slice(0, 40), error: String(err && err.message ? err.message : err) });
  }
})()
