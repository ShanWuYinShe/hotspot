// ============================================================================
// audit-blank-input-avatar.js —— 输入栏空白头像门禁（只读）
//
// 覆盖内容层缺陷：输入栏/评论栏左侧头像位只剩一个空白中性灰占位圆，缺少应显示的
// 用户头像图片（如桌面瞬间详情评论栏：移动/平板均显示登录用户头像，桌面缺图片层）。
// 判据：可见中性灰圆（32..48、圆角≥0.45w、单层 SOLID、无子节点）中心无文字/图片/图标覆盖，
// 且右侧 0..28px 紧邻宽输入框（宽≥150、高 28..52、圆角≥12、纵向重叠≥60%）→ 违规。
// 只读；返回值 { summary, violations, pass }，violations 为空即通过。
// ============================================================================
var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var violations = [];
var st = { pages: 0, screens: 0, neutralCircles: 0 };
for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  st.pages++;
  var tops = page.children.filter(function (c) { return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION'; });
  for (var fi = 0; fi < tops.length; fi++) {
    var fr = tops[fi]; st.screens++;
    var screenName = String(fr.name || '');
    var nodes = [];
    function walk(n, ax, ay, clip) {
      if (n.visible === false) return;
      var gx = ax + (n.x || 0), gy = ay + (n.y || 0);
      var w = n.width || 0, h = n.height || 0;
      if (clip && (clip.w <= 0 || clip.h <= 0 || gx + w <= clip.x || gx >= clip.x + clip.w || gy + h <= clip.y || gy >= clip.y + clip.h)) return;
      if (w > 0 && h > 0) nodes.push({ id: n.id, t: n.type, gx: gx, gy: gy, w: w, h: h, r: typeof n.cornerRadius === 'number' ? n.cornerRadius : 0, fills: n.fills || [], hasKids: !!(n.children && n.children.length), txt: n.type === 'TEXT' ? String(n.characters || '').trim() : '' });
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
    for (var a = 0; a < nodes.length; a++) {
      var c = nodes[a];
      if (c.t !== 'RECTANGLE' && c.t !== 'ELLIPSE') continue;
      if (c.hasKids) continue;
      if (c.w < 32 || c.w > 48 || Math.abs(c.w - c.h) > 1) continue;
      if (c.t !== 'ELLIPSE' && c.r < c.w * 0.45) continue;
      var solid = c.fills.filter(function (f) { return f.type === 'SOLID' && f.visible !== false; });
      if (solid.length !== 1 || c.fills.length !== 1) continue;
      var col = [solid[0].color.r, solid[0].color.g, solid[0].color.b].map(function (v) { return Math.round(v * 255); });
      if (Math.max(col[0], col[1], col[2]) - Math.min(col[0], col[1], col[2]) > 16) continue;
      st.neutralCircles++;
      var cx = c.gx + c.w / 2, cy = c.gy + c.h / 2, rad = c.w * 0.32;
      var covered = false;
      for (var o = 0; o < nodes.length; o++) {
        var d = nodes[o];
        if (d.id === c.id) continue;
        var dx = d.gx + d.w / 2, dy = d.gy + d.h / 2;
        if (Math.abs(dx - cx) > rad || Math.abs(dy - cy) > rad) continue;
        if (d.t === 'TEXT' && d.txt.length >= 1 && d.w <= c.w + 8 && d.h <= c.h + 8) { covered = true; break; }
        if (d.fills && d.fills.some(function (f) { return f.type === 'IMAGE' && f.visible !== false; }) && d.w >= c.w * 0.6) { covered = true; break; }
        if (d.t !== 'RECTANGLE' && d.w <= 28 && d.h <= 28) { covered = true; break; }
        if (d.t === 'RECTANGLE' && d.w <= c.w * 0.7 && d.h <= c.h * 0.7 && d.w > 4) { covered = true; break; }
      }
      if (covered) continue;
      var adjacent = false;
      for (var m = 0; m < nodes.length; m++) {
        var r2 = nodes[m];
        if (r2.id === c.id || r2.t !== 'RECTANGLE') continue;
        if (r2.w < 150 || r2.h < 28 || r2.h > 52 || r2.r < 12) continue;
        var gap = r2.gx - (c.gx + c.w);
        if (gap < -4 || gap > 28) continue;
        var vOverlap = Math.min(c.gy + c.h, r2.gy + r2.h) - Math.max(c.gy, r2.gy);
        if (vOverlap < Math.min(c.h, r2.h) * 0.6) continue;
        adjacent = true; break;
      }
      if (adjacent) violations.push({ rule: 'blank-input-avatar', page: page.name, screen: screenName, nodeId: c.id, x: Math.round(c.gx), y: Math.round(c.gy), size: Math.round(c.w), fill: col.join(',') });
    }
  }
}
return {
  summary: { pages: st.pages, screens: st.screens, neutralCircles: st.neutralCircles, violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 60)
};