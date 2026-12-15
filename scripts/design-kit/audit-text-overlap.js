// ============================================================================
// audit-text-overlap.js —— 文本墨迹重叠门禁（只读）
//
// 覆盖排版层缺陷：同一屏内两个不同文本节点的字形墨迹（absoluteRenderBounds）互相压叠，
// 如群名加长后压住右侧群 ID、或拆分捕获残留的重复分隔点叠在合并文本内部。
// 判据：可见 TEXT 墨迹盒两两相交，交集面积 ≥ 较小墨迹盒 15%，且去空白后文本不同 → 违规。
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
    var texts = [];
    function walk(n, ax, ay, clip) {
      if (n.visible === false) return;
      var gx = ax + (n.x || 0), gy = ay + (n.y || 0);
      var w = n.width || 0, h = n.height || 0;
      if (clip && (clip.w <= 0 || clip.h <= 0 || gx + w <= clip.x || gx >= clip.x + clip.w || gy + h <= clip.y || gy >= clip.y + clip.h)) return;
      if (n.type === 'TEXT') {
        var s = String(n.characters || '').trim();
        if (s) {
          var rb = n.absoluteRenderBounds;
          if (rb && rb.width > 0.5 && rb.height > 0.5) {
            texts.push({ id: n.id, s: s, key: s.replace(/\s+/g, ''), x: rb.x, y: rb.y, w: rb.width, h: rb.height, gx: gx, gy: gy });
          }
        }
      }
      if (n.children) {
        var nc = clip;
        if (n.clipsContent && n.type === 'FRAME') {
          var r = { x: gx, y: gy, w: w, h: h };
          if (!nc) nc = r;
          else {
            var x1 = Math.max(nc.x, r.x), y1 = Math.max(nc.y, r.y);
            var x2 = Math.min(nc.x + nc.w, r.x + r.w), y2 = Math.min(nc.y + nc.h, r.y + r.h);
            nc = { x: x1, y: y1, w: Math.max(0, x2 - x1), h: Math.max(0, y2 - y1) };
          }
        }
        for (var j = 0; j < n.children.length; j++) walk(n.children[j], gx, gy, nc);
      }
    }
    var roots = fr.children || [];
    for (var k = 0; k < roots.length; k++) walk(roots[k], 0, 0, null);
    st.texts += texts.length;
    for (var a = 0; a < texts.length; a++) {
      for (var b = a + 1; b < texts.length; b++) {
        var A = texts[a], B = texts[b];
        if (A.key === B.key) continue;
        var ix = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x);
        var iy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y);
        if (ix <= 0 || iy <= 0) continue;
        var inter = ix * iy;
        var minArea = Math.min(A.w * A.h, B.w * B.h);
        if (inter / minArea >= 0.15) {
          violations.push({ rule: 'text-ink-overlap', page: page.name, screen: screenName, nodeA: A.id, nodeB: B.id, textA: A.s.slice(0, 20), textB: B.s.slice(0, 20), ratio: Math.round(inter / minArea * 100) / 100, ax: Math.round(A.gx), ay: Math.round(A.gy), bx: Math.round(B.gx), by: Math.round(B.gy) });
        }
      }
    }
  }
}
return {
  summary: { pages: st.pages, screens: st.screens, texts: st.texts, violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 60)
};