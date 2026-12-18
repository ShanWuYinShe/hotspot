// ============================================================================
// audit-top-text-touch.js —— 屏顶文字被后绘圆角实底贴靠/覆盖巡检（只读）
//
// 规则 top-text-touch：
//   屏顶区域（相对 y < 150）可见文字（有效不透明度 ≥0.5），不得被绘制在其之后、
//   顶部落在 [文字顶 −1px, 文字底 +4px] 内、水平重叠 ≥4px 的实心圆角矩形
//   （cornerRadius ≥6、宽 ≥40、高 20..120、宽 ≤0.9 屏宽、填充有效透明度 ≥0.5）
//   重叠或贴靠（水平重叠 ≥4px）。
//   典型缺陷：滚动内容未按容器裁剪，消息气泡顶边压住页头副文案（如移动私聊
//   「离线」被首条气泡覆盖 3px）。页头底形/胶囊底（顶边早于文字顶）不计。
//
// 实测背景（2026-12-19）：117 屏探针（1095 条屏顶文字 / 388 个实心圆角矩形）
//   精确命中 1 处：1299:2568 移动私聊「离线」1299:2575 被 1299:2576 气泡覆盖 3px。
// ============================================================================
var pages = figma.root.children.filter(function (p) {
  return p.type === 'PAGE' && String(p.name || '').indexOf('01 ') !== 0;
});
var violations = [];
var stats = { pages: 0, screens: 0, topTexts: 0, shapes: 0 };

function radiusOf(n) {
  if (typeof n.cornerRadius === 'number') return n.cornerRadius;
  if (typeof n.topLeftRadius === 'number') return n.topLeftRadius;
  return 0;
}
function solidOpacity(n) {
  var f = Array.isArray(n.fills) ? n.fills[0] : null;
  if (!f || f.type !== 'SOLID' || f.visible === false) return 0;
  var a = (f.opacity === undefined) ? 1 : f.opacity;
  if (typeof n.opacity === 'number') a *= n.opacity;
  return a;
}
function textOpacity(n) {
  var f = Array.isArray(n.fills) ? n.fills[0] : null;
  if (!f || f.type !== 'SOLID' || f.visible === false) return 0;
  var a = (f.opacity === undefined) ? 1 : f.opacity;
  if (typeof n.opacity === 'number') a *= n.opacity;
  return a;
}
function later(a, b) {
  var pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  var n = Math.min(pa.length, pb.length);
  for (var i = 0; i < n; i++) {
    if (pa[i] !== pb[i]) return pb[i] > pa[i];
  }
  return pb.length > pa.length;
}

for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  stats.pages++;
  var tops = page.children.filter(function (c) {
    return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION';
  });
  for (var fi = 0; fi < tops.length; fi++) {
    var screen = tops[fi];
    var s = screen.absoluteBoundingBox;
    if (!s) continue;
    stats.screens++;
    var texts = [], shapes = [];
    (function walk(n, order) {
      if (n.visible === false) return;
      var b = n.absoluteBoundingBox;
      if (b && (n.type === 'TEXT' || n.type === 'RECTANGLE')) {
        var rx = b.x - s.x, ry = b.y - s.y;
        if (ry >= 0 && ry < 150 && b.width > 0 && b.height > 0) {
          if (n.type === 'TEXT') {
            var txt = String(n.characters || '').trim();
            if (txt && textOpacity(n) >= 0.5) {
              texts.push({ id: n.id, order: order, x: rx, y: ry, w: b.width, h: b.height, txt: txt.slice(0, 16) });
            }
          } else {
            var a = solidOpacity(n);
            var r = radiusOf(n);
            if (a >= 0.5 && r >= 6 && b.width >= 40 && b.height >= 20 && b.height <= 120 && b.width <= s.width * 0.9) {
              shapes.push({ id: n.id, order: order, x: rx, y: ry, w: b.width, h: b.height });
            }
          }
        }
      }
      var kids = n.children || [];
      for (var i = 0; i < kids.length; i++) walk(kids[i], order + '.' + i);
    })(screen, '0');
    stats.topTexts += texts.length;
    stats.shapes += shapes.length;
    for (var ti = 0; ti < texts.length; ti++) {
      var t = texts[ti];
      for (var si = 0; si < shapes.length; si++) {
        var sh = shapes[si];
        if (!later(t.order, sh.order)) continue;
        if (sh.y < t.y - 1 || sh.y > t.y + t.h + 4) continue;
        var ox = Math.min(t.x + t.w, sh.x + sh.w) - Math.max(t.x, sh.x);
        if (ox < 4) continue;
        var gap = sh.y - (t.y + t.h);
        violations.push({
          rule: 'top-text-touch', page: page.name, screen: screen.name, screenId: screen.id,
          nodeId: t.id, text: t.txt, textBox: [Math.round(t.x), Math.round(t.y), Math.round(t.w), Math.round(t.h)],
          shapeId: sh.id, shapeBox: [Math.round(sh.x), Math.round(sh.y), Math.round(sh.w), Math.round(sh.h)],
          gapPx: Math.round(gap * 10) / 10, overlapPx: gap < 0 ? Math.round(-gap * 10) / 10 : 0,
          hint: '屏顶文字被后绘圆角实底贴靠/覆盖（间隙 ' + (Math.round(gap * 10) / 10) + 'px，应留 >4px）'
        });
        break;
      }
    }
  }
}
return {
  pass: violations.length === 0,
  summary: { pages: stats.pages, screens: stats.screens, topTexts: stats.topTexts, shapes: stats.shapes, violations: violations.length, pass: violations.length === 0 },
  violations: violations
};
