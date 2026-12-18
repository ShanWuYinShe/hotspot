// ============================================================================
// audit-dock-overflow.js —— 吸底输入栏越界内容门禁（只读）
//
// 覆盖滚动吸底叠加缺陷：聊天等屏的透明输入栏（仅上边框 border-t、无填充）上方的
// 滚动消息被输入栏顶边裁切后仍溢出绘制（气泡白底露到输入栏内、时间戳被边框横切、
// 被「+」按钮压住或浮在输入栏空白处）。
// 判据：屏内找到吸底栏候选（有上描边、无填充、宽 ≥0.55W、高 40..110、位于底部）后：
//   (1) 任一文字墨迹底边低于栏顶边 >1.5px 且不被栏内控件完整包含 → 违规；
//   (2) 任一实心圆角气泡（r≥8、高 36..90、宽 60..0.85W）顶边在栏上方、底边越过栏顶边 → 违规。
// 只读；返回值 { summary, violations, pass }，violations 为空即通过。
// ============================================================================
var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var violations = [];
var st = { pages: 0, screens: 0, dockBars: 0, texts: 0 };
for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  st.pages++;
  var tops = page.children.filter(function (c) { return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION'; });
  for (var fi = 0; fi < tops.length; fi++) {
    var fr = tops[fi]; st.screens++;
    var W = fr.width, H = fr.height;
    var screenName = String(fr.name || '');
    var sb = fr.absoluteBoundingBox; var ox = sb.x, oy = sb.y;
    var nodes = [];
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
            st.texts++;
            nodes.push({ kind: 'text', id: n.id, x: rb.x - ox, y: rb.y - oy, w: rb.width, h: rb.height, s: s.slice(0, 24) });
          }
        }
      } else if (n.type === 'RECTANGLE' || n.type === 'ELLIPSE') {
        var solid = 0;
        for (var f = 0; f < (n.fills || []).length; f++) { if (n.fills[f].type === 'SOLID' && n.fills[f].visible !== false) solid++; }
        var rr = typeof n.cornerRadius === 'number' ? n.cornerRadius : (n.type === 'ELLIPSE' ? 9999 : 0);
        nodes.push({ kind: 'rect', id: n.id, x: gx, y: gy, w: w, h: h, r: rr, sw: n.strokeTopWeight || 0, fills: (n.fills || []).length, solid: solid });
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
    var bars = [];
    for (var b = 0; b < nodes.length; b++) {
      var N = nodes[b];
      if (N.kind !== 'rect') continue;
      if (N.sw >= 0.5 && N.fills === 0 && N.w >= W * 0.55 && N.h >= 40 && N.h <= 110 && N.y >= H - 180 && N.y <= H - 20) bars.push(N);
    }
    st.dockBars += bars.length;
    for (var bi = 0; bi < bars.length; bi++) {
      var B = bars[bi];
      var controls = [];
      for (var ci = 0; ci < nodes.length; ci++) {
        var C = nodes[ci];
        if (C.kind !== 'rect' || C.id === B.id) continue;
        if (C.w < 80 || C.h < 24) continue;
        if (C.y < B.y - 2 || C.y + C.h > B.y + B.h + 2) continue;
        controls.push(C);
      }
      for (var ti = 0; ti < nodes.length; ti++) {
        var T = nodes[ti];
        if (T.kind === 'text') {
          if (T.y + T.h < B.y - 0.1) continue;
          var contained = false;
          for (var q = 0; q < controls.length; q++) {
            var K = controls[q];
            // 仅宽控件（输入框等）可视为合法承载文案；小圆形按钮（如 +）不承载文字
            if (T.x >= K.x - 2 && T.x + T.w <= K.x + K.w + 2 && T.y >= K.y - 2 && T.y + T.h <= K.y + K.h + 2) { contained = true; break; }
          }
          if (!contained) violations.push({ rule: 'content-under-dock', page: page.name, screen: screenName, kind: 'text', nodeId: T.id, text: T.s, inkBottom: Math.round(T.y + T.h), dockTop: Math.round(B.y) });
        } else if (T.kind === 'rect') {
          if (T.solid >= 1 && T.r >= 8 && T.h >= 36 && T.h <= 90 && T.w >= 60 && T.w <= W * 0.85) {
            if (T.y < B.y - 0.5 && T.y + T.h > B.y + 1) {
              violations.push({ rule: 'content-under-dock', page: page.name, screen: screenName, kind: 'bubble', nodeId: T.id, top: Math.round(T.y), bottom: Math.round(T.y + T.h), dockTop: Math.round(B.y) });
            }
          }
        }
      }
    }
  }
}
return {
  summary: { pages: st.pages, screens: st.screens, dockBars: st.dockBars, texts: st.texts, violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 60)
};