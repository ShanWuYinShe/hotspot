// ============================================================================
// audit-text-touch.js —— 同行文本墨迹紧贴门禁（只读）
//
// 覆盖表格/列表列间距缺陷：同一行两个不同文本节点的字形墨迹几乎相贴（间隙 0..3px），
// 如右对齐数字列紧贴左对齐日期列，渲染成「72026-10-09」「46—」「浏览推送」等粘连观感。
// 判据：可见 TEXT 墨迹盒（absoluteRenderBounds）垂直重叠 ≥较小盒 50% 且 ≥4px，
// 水平间隙 0..3px（后节点在右），去空白后文本不同 → 违规；墨迹重叠由 C34 负责。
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
      for (var b = 0; b < texts.length; b++) {
        if (a === b) continue;
        var A = texts[a], B = texts[b];
        if (A.key === B.key) continue;
        if (B.x <= A.x) continue;
        var vOverlap = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y);
        if (vOverlap < Math.min(A.h, B.h) * 0.5 || vOverlap < 4) continue;
        var gap = B.x - (A.x + A.w);
        if (gap < 0 || gap > 3) continue;
        violations.push({ rule: 'text-ink-touch', page: page.name, screen: screenName, nodeA: A.id, nodeB: B.id, textA: A.s.slice(0, 20), textB: B.s.slice(0, 20), gap: Math.round(gap * 10) / 10, ax: Math.round(A.gx), ay: Math.round(A.gy), bx: Math.round(B.gx), by: Math.round(B.gy) });
      }
    }
  }
}
return {
  summary: { pages: st.pages, screens: st.screens, texts: st.texts, violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 60)
};