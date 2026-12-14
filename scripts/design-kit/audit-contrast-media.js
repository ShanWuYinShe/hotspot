// ============================================================================
// audit-contrast-media.js —— 对比度与媒体完整性【实验性，勿并入门禁】
//
// 为什么标为实验性：文本与「承托底色」的静态解析在真实画布上不可靠 ——
//   · 胶囊底常略小于正文文本框，覆盖判定（±1px）会失败，退化成量到页面底色；
//   · 压在照片/渐变上的文字无法静态定色。
// 实测：108 屏报出 357 条，其中绝大多数是上述解析失败，**不可作为缺陷清单**。
//
// 当前唯一可采信的结论：「封禁」按钮（深红 #A41F4A 文字压 #888888 灰底）对比度 2.06:1，
//   低于 4.5:1 —— 已记入 docs/figma-design-audit.md 五节的 P2 项。
//
// 若要做成门禁，需先把「承托底色」换成 Figma 的渲染期取色（或按 token 显式配对），
// 而不是几何推断。此文件保留作为后续工作的起点。
//
// 可稳定交付的部分：F2 image-fill-missing（IMAGE 填充缺 imageHash）——实测 357 个图片填充、
//   缺失 0，可作为媒体完整性的只读检查。
// ============================================================================
function lin(c) { return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function lum(p) { return 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]); }
function ratio(a, b) { var x = lum(a), y = lum(b), hi = Math.max(x, y), lo = Math.min(x, y); return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100; }
function blend(t, b, a) { return [t[0] * a + b[0] * (1 - a), t[1] * a + b[1] * (1 - a), t[2] * a + b[2] * (1 - a)]; }
function paint(n) {
  if (!n || (n.type !== 'RECTANGLE' && n.type !== 'FRAME')) return null;
  var f = n.fills && n.fills.length ? n.fills[0] : null;
  if (!f || f.type !== 'SOLID' || !f.color) return null;
  var a = (f.opacity === undefined ? 1 : f.opacity) * (n.opacity === undefined ? 1 : n.opacity);
  return { rgb: [f.color.r, f.color.g, f.color.b], a: a };
}
function textRGB(n) {
  var f = n.fills && n.fills.length ? n.fills[0] : null;
  if (!f || f.type !== 'SOLID' || !f.color) return null;
  return [f.color.r, f.color.g, f.color.b];
}
// 由下往上合成：父级自己的填充 + 更早的覆盖兄弟，逐层 alpha 叠加
function backdrop(textNode) {
  var layers = [];
  var cur = textNode, guard = 0;
  while (cur && cur.type !== 'PAGE' && guard < 8) {
    var parent = cur.parent;
    if (!parent) break;
    var pp = paint(parent);
    if (pp) layers.push(pp);
    var sibs = parent.children || [];
    var before = [];
    for (var i = 0; i < sibs.length; i++) {
      if (sibs[i] === cur) break;
      var sp = paint(sibs[i]);
      if (!sp) continue;
      var s = sibs[i];
      if (s.x <= textNode.x + 1 && s.y <= textNode.y + 1 &&
          s.x + s.width >= textNode.x + textNode.width - 1 &&
          s.y + s.height >= textNode.y + textNode.height - 1) before.push(sp);
    }
    for (var j = before.length - 1; j >= 0; j--) layers.push(before[j]);
    cur = parent; guard++;
  }
  if (!layers.length) return [1, 1, 1];
  var bg = [1, 1, 1];
  for (var k = layers.length - 1; k >= 0; k--) bg = blend(layers[k].rgb, bg, layers[k].a);
  return bg;
}
var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var violations = [], st = { screens: 0, texts: 0, measured: 0, imageFills: 0, missingImage: 0, errors: 0 };
var real = 0;
for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  var tops = page.children.filter(function (c) { return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION'; });
  for (var fi = 0; fi < tops.length; fi++) {
    st.screens++;
    (function walk(node, screen) {
      var kids = node.children;
      if (!kids) return;
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        try {
          if (k.fills && k.fills.length) for (var q = 0; q < k.fills.length; q++) {
            if (k.fills[q].type === 'IMAGE') { st.imageFills++; if (!k.fills[q].imageHash) st.missingImage++; }
          }
          if (k.type === 'TEXT') {
            var s = String(k.characters || '');
            if (s.trim()) {
              st.texts++;
              var fg = textRGB(k);
              if (fg) {
                st.measured++;
                var bg = backdrop(k);
                var fs = typeof k.fontSize === 'number' ? k.fontSize : 12;
                var w = typeof k.fontWeight === 'number' ? k.fontWeight : 400;
                var need = (fs >= 18 || (fs >= 14 && w >= 700)) ? 3 : 4.5;
                var cr = ratio(fg, bg);
                if (cr < need) {
                  real++;
                  if (violations.length < 25) violations.push({ rule: 'text-contrast', page: page.name, screen: screen, nodeId: k.id, text: s.slice(0, 12), fontSize: fs, contrast: cr, need: need, bg: [Math.round(bg[0]*255), Math.round(bg[1]*255), Math.round(bg[2]*255)], fg: [Math.round(fg[0]*255), Math.round(fg[1]*255), Math.round(fg[2]*255)] });
                }
              }
            }
          }
          if (k.type === 'FRAME' || k.type === 'GROUP' || k.type === 'COMPONENT' || k.type === 'INSTANCE') walk(k, screen);
        } catch (e) { st.errors++; }
      }
    })(tops[fi], String(tops[fi].name || ''));
  }
}
return { summary: { stats: st, contrastViolations: real, shown: violations.length, pass: real === 0 }, violations: violations };
