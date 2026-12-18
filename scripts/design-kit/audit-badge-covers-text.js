// ============================================================================
// audit-badge-covers-text.js —— 角标胶囊压字门禁（只读）
//
// 覆盖卡片压图角标缺陷：小型圆角胶囊底（多图计数 1/2、状态角标等，宽 20..110 / 高 10..28）
// 叠在相邻文字上，但文字中心不在胶囊内（不是胶囊自己的标签），导致文字后半被遮。
// 判据：胶囊底按绘制序在文字之后出现，与文字墨迹盒相交且交集 ≥文字墨迹面积 8%，文字中心在胶囊外 → 违规。
// 只读；返回值 { summary, violations, pass }，violations 为空即通过。
// ============================================================================
var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var violations = [];
var st = { pages: 0, screens: 0, texts: 0, pills: 0 };
for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  st.pages++;
  var tops = page.children.filter(function (c) { return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION'; });
  for (var fi = 0; fi < tops.length; fi++) {
    var fr = tops[fi]; st.screens++;
    var screenName = String(fr.name || '');
    var sb = fr.absoluteBoundingBox; var ox = sb.x, oy = sb.y;
    var nodes = []; var seq = 0;
    function walk(n, ax, ay, clip) {
      if (n.visible === false) return;
      var gx = ax + (n.x || 0), gy = ay + (n.y || 0);
      var w = n.width || 0, h = n.height || 0;
      if (w <= 0 || h <= 0) { if (n.children) for (var q0 = 0; q0 < n.children.length; q0++) walk(n.children[q0], gx, gy, clip); return; }
      if (clip && (clip.w <= 0 || clip.h <= 0 || gx + w <= clip.x || gx >= clip.x + clip.w || gy + h <= clip.y || gy >= clip.y + clip.h)) return;
      if (n.type === 'TEXT') {
        var s = String(n.characters || '').trim();
        if (s) {
          var rb = n.absoluteRenderBounds;
          if (rb && rb.width > 0.5 && rb.height > 0.5) {
            nodes.push({ kind: 'text', seq: seq++, id: n.id, s: s, x: rb.x - ox, y: rb.y - oy, w: rb.width, h: rb.height });
          }
        }
      }
      if ((n.type === 'RECTANGLE' || n.type === 'ELLIPSE') && w >= 20 && w <= 110 && h >= 10 && h <= 28) {
        var rr = typeof n.cornerRadius === 'number' ? n.cornerRadius : (n.type === 'ELLIPSE' ? 9999 : 0);
        if (rr >= h * 0.45) {
          var solid = n.fills && n.fills.filter(function (f) { return f.type === 'SOLID' && f.visible !== false; });
          if (solid && solid.length === 1 && n.fills.length === 1) {
            var fop = solid[0].opacity === undefined ? 1 : solid[0].opacity;
            var nop = typeof n.opacity === 'number' ? n.opacity : 1;
            var eff = fop * nop;
            if (eff >= 0.25) nodes.push({ kind: 'pill', seq: seq++, id: n.id, x: gx, y: gy, w: w, h: h, op: eff });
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
    for (var p = 0; p < nodes.length; p++) {
      var P = nodes[p]; if (P.kind !== 'pill') continue; st.pills++;
      for (var t = 0; t < nodes.length; t++) {
        var T = nodes[t]; if (T.kind !== 'text') continue;
        if (T.seq > P.seq) continue;
        var ix = Math.min(P.x + P.w, T.x + T.w) - Math.max(P.x, T.x);
        var iy = Math.min(P.y + P.h, T.y + T.h) - Math.max(P.y, T.y);
        if (ix <= 1 || iy <= 1) continue;
        var inter = ix * iy; var tArea = T.w * T.h;
        if (inter / tArea < 0.08) continue;
        var tcx = T.x + T.w / 2, tcy = T.y + T.h / 2;
        if (tcx >= P.x && tcx <= P.x + P.w && tcy >= P.y && tcy <= P.y + P.h) continue;
        violations.push({ rule: 'badge-covers-text', page: page.name, screen: screenName, pillId: P.id, textId: T.id, text: T.s.slice(0, 20), overlapPct: Math.round(inter / tArea * 100), pill: Math.round(P.x) + ',' + Math.round(P.y) + ' ' + Math.round(P.w) + 'x' + Math.round(P.h), textPos: Math.round(T.x) + ',' + Math.round(T.y) + ' ' + Math.round(T.w) + 'x' + Math.round(T.h) });
      }
    }
    st.texts += nodes.filter(function (n) { return n.kind === 'text'; }).length;
  }
}
return {
  summary: { pages: st.pages, screens: st.screens, texts: st.texts, pills: st.pills, violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 60)
};