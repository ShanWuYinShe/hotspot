// ============================================================================
// audit-clip-sliver.js —— 裁切文本残片门禁（只读）
//
// 覆盖结构层缺陷：文本/头像首字被祖先容器（clipsContent）裁到只剩一条细缝（可见高度 ≤8px、
// 可见面积 <20%），渲染成屏边的孤立残片（如平板通知中心底部 44×3 外框内的「M」头像首字）。
// 判据：可见 TEXT（完整高度 ≥12）存在裁剪祖先，可见交集高度 ≤8px 且可见面积占比 <20% → 违规；
// 修复应删除屏外溢出节点或完整展示该行，不能留下细缝残片。
// 只读；返回值 { summary, violations, pass }，violations 为空即通过。
// ============================================================================
var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var violations = [];
var st = { pages: 0, screens: 0, texts: 0 };
for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  st.pages++;
  var tops = page.children.filter(function (c) { return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION'; });
  for (var fi = 0; fi < tops.length; fi++) {
    var fr = tops[fi]; st.screens++;
    var screenName = String(fr.name || '');
    function walk(n, ax, ay, clip) {
      if (n.visible === false) return;
      var gx = ax + (n.x || 0), gy = ay + (n.y || 0);
      var w = n.width || 0, h = n.height || 0;
      if (clip && (clip.w <= 0 || clip.h <= 0)) return;
      if (n.type === 'TEXT') {
        var s = String(n.characters || '').trim();
        if (s) {
          st.texts++;
          if (clip && h >= 12 && w > 0) {
            var x1 = Math.max(gx, clip.x), y1 = Math.max(gy, clip.y);
            var x2 = Math.min(gx + w, clip.x + clip.w), y2 = Math.min(gy + h, clip.y + clip.h);
            var vw = Math.max(0, x2 - x1), vh = Math.max(0, y2 - y1);
            var frac = (vw * vh) / (w * h);
            if (vh > 0 && vh <= 8 && frac < 0.2) {
              violations.push({ rule: 'clipped-text-sliver', page: page.name, screen: screenName, nodeId: n.id, text: s.slice(0, 16), x: Math.round(gx), y: Math.round(gy), visibleHeight: Math.round(vh), visibleFraction: Math.round(frac * 100) / 100 });
            }
          }
        }
      }
      if (n.children) {
        var nc = clip;
        if (n.clipsContent && n.type === 'FRAME') {
          var r = { x: gx, y: gy, w: w, h: h };
          if (!nc) nc = r;
          else {
            var c1 = Math.max(nc.x, r.x), d1 = Math.max(nc.y, r.y);
            var c2 = Math.min(nc.x + nc.w, r.x + r.w), d2 = Math.min(nc.y + nc.h, r.y + r.h);
            nc = { x: c1, y: d1, w: Math.max(0, c2 - c1), h: Math.max(0, d2 - d1) };
          }
        }
        for (var j = 0; j < n.children.length; j++) walk(n.children[j], gx, gy, nc);
      }
    }
    var roots = fr.children || [];
    for (var ri = 0; ri < roots.length; ri++) walk(roots[ri], 0, 0, null);
  }
}
return {
  summary: { pages: st.pages, screens: st.screens, texts: st.texts, violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 60)
};