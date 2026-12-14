// ============================================================================
// audit-scrim-fit.js —— 压图实底贴合度巡检（只读）
//
// 规则 scrim-overshoot：图片卡片上的压图实底（深色实底/渐变）高度不得明显超出
//   「文字块墨迹高 + 2×24px 容差」。多出的每一像素都在白白压暗照片。
//
// 实测背景（2026-12-14）：修复前 83 处超出，群详情三端是整张照片被压黑
//   （卡高 220/234/340，实底 100% 高，文字仅 57~61px）；首页信息流实底 177px 压 67px 文字。
//   已按「文字块 + 上下各 14px 内距、下缘对齐卡片底」修复 65 处。
// ============================================================================
function round1(v) { return Math.round(v * 10) / 10; }
function isDarkPaint(f) {
  if (!f) return false;
  if (f.type === 'SOLID' && f.color) {
    var o = (f.opacity === undefined) ? 1 : f.opacity;
    return f.color.r < 0.3 && f.color.g < 0.3 && f.color.b < 0.35 && o >= 0.4;
  }
  if (String(f.type).indexOf('GRADIENT') === 0) {
    var st = f.gradientStops || [];
    for (var i = 0; i < st.length; i++) {
      var c = st[i].color;
      if (c && c.r < 0.3 && c.g < 0.3 && c.b < 0.35) return true;
    }
  }
  return false;
}
function hasImage(node) {
  var fs = node.fills || [];
  for (var i = 0; i < fs.length; i++) if (fs[i].type === 'IMAGE') return true;
  var kids = node.children || [];
  for (var j = 0; j < kids.length && j < 12; j++) {
    var kf = kids[j].fills || [];
    for (var q = 0; q < kf.length; q++) if (kf[q].type === 'IMAGE') return true;
  }
  return false;
}

// 封面类遮罩（实现侧 --cst-surface-cover-scrim）本就是整幅覆盖，不适用贴合判定
function isCoverScrim(f) {
  if (!f) return false;
  if (String(f.type).indexOf('GRADIENT') !== 0) return false;
  var st = f.gradientStops || [];
  if (st.length !== 2) return false;
  var a = st[0].color, b = st[1].color;
  if (!a || !b) return false;
  var aA = (a.a === undefined) ? 1 : a.a;
  var bA = (b.a === undefined) ? 1 : b.a;
  var dark = a.r < 0.1 && a.g < 0.1 && a.b < 0.1;
  var pos = Math.round(st[1].position * 100);
  return dark && aA >= 0.6 && aA <= 0.8 && bA === 0 && pos >= 55 && pos <= 75;
}

var PAD_TOL = 24;
var pages = figma.root.children.filter(function (p) {
  return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0;
});
var violations = [];
var stats = { pages: 0, screens: 0, cards: 0, scrims: 0 };

for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  stats.pages++;
  var tops = page.children.filter(function (c) {
    return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION';
  });
  for (var fi = 0; fi < tops.length; fi++) {
    var fr = tops[fi];
    stats.screens++;
    (function scan(node, screen) {
      var kids = node.children;
      if (!kids) return;
      for (var i = 0; i < kids.length; i++) {
        var card = kids[i];
        var isCard = (card.type === 'FRAME' || card.type === 'RECTANGLE') &&
                     card.width >= 140 && card.height >= 100 && hasImage(card);
        if (isCard) {
          stats.cards++;
          var ck = card.children || [];
          var texts = [];
          for (var t = 0; t < ck.length; t++) {
            if (ck[t].type === 'TEXT' && String(ck[t].characters || '').trim()) texts.push(ck[t]);
          }
          for (var s = 0; s < ck.length; s++) {
            var sc = ck[s];
            if (sc.type !== 'RECTANGLE') continue;
            if (sc.width < card.width * 0.85) continue;
            if (!isDarkPaint(sc.fills && sc.fills[0])) continue;
            if (isCoverScrim(sc.fills && sc.fills[0])) continue;   // 封面类：整幅覆盖属设计意图
            stats.scrims++;
            var top = null, bot = null;
            for (var ti = 0; ti < texts.length; ti++) {
              var tx = texts[ti];
              if (tx.y < sc.y - 6) continue;
              if (tx.y + tx.height > sc.y + sc.height + 6) continue;
              if (top === null || tx.y < top) top = tx.y;
              var b = tx.y + tx.height;
              if (bot === null || b > bot) bot = b;
            }
            if (top === null) continue;
            var textH = bot - top;
            var allowed = textH + PAD_TOL * 2;
            if (sc.height > allowed) {
              violations.push({
                rule: 'scrim-overshoot', page: page.name, screen: screen, nodeId: sc.id,
                scrimH: Math.round(sc.height), textH: Math.round(textH),
                overshoot: Math.round(sc.height - textH),
                hint: '压图实底 ' + Math.round(sc.height) + 'px，文字块仅 ' + Math.round(textH) +
                      'px：实底应贴合文字区（文字块 + 上下内距），多出的部分白白压暗照片'
              });
            }
          }
        }
        if (card.type === 'FRAME' || card.type === 'GROUP' ||
            card.type === 'COMPONENT' || card.type === 'INSTANCE') scan(card, screen);
      }
    })(fr, String(fr.name || ''));
  }
}
return {
  summary: { pages: stats.pages, screens: stats.screens, cards: stats.cards, scrims: stats.scrims,
             violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 25)
};
