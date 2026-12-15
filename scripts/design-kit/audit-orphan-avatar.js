// ============================================================================
// audit-orphan-avatar.js —— 列表行孤立头像门禁（只读）
//
// 覆盖结构层缺陷：列表行被删改后残留的「只有头像首字、右侧无任何行文字」的孤立头像
// （如地图选点桌面左列：测试群行被删后留下 44×44 'R' 头像，渲染即一行空白留头像）。
// 判据：同一屏内，同 x 列（±4px）上已有 ≥2 个头像首字方块（36..52 方形 FRAME，内含单个可见字符 TEXT）
// 右侧存在行文字（水平 8..280px、垂直重叠 ≥8px），而该头像右侧没有行文字 → 孤立行残留。
// 只读；返回值 { summary, violations, pass }，violations 为空即通过。
// ============================================================================
var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var violations = [];
var st = { pages: 0, screens: 0, avatars: 0 };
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
    var avatars = [];
    function walk(n, ax, ay, clip, inAvatar) {
      if (n.visible === false) return;
      var gx = ax + (n.x || 0), gy = ay + (n.y || 0);
      var w = n.width || 0, h = n.height || 0;
      if (clip && (clip.w <= 0 || clip.h <= 0 || gx + w <= clip.x || gx >= clip.x + clip.w || gy + h <= clip.y || gy >= clip.y + clip.h)) return;
      if (n.type === 'TEXT') {
        var s = String(n.characters || '').trim();
        if (s) texts.push({ id: n.id, gx: gx, gy: gy, w: w, h: h, s: s, inAvatar: inAvatar });
      }
      var isAv = false;
      if (n.type === 'FRAME' && w >= 35.5 && w <= 52.5 && Math.abs(w - h) <= 1 && n.children) {
        var tcs = [];
        for (var ci = 0; ci < n.children.length; ci++) {
          var cn = n.children[ci];
          if (cn.type === 'TEXT' && cn.visible !== false) tcs.push(cn);
        }
        if (tcs.length === 1) {
          var cs = String(tcs[0].characters || '').trim();
          if (cs.length === 1) {
            isAv = true;
            avatars.push({ id: n.id, gx: gx, gy: gy, w: w, h: h, ch: cs, tid: tcs[0].id });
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
        for (var j = 0; j < n.children.length; j++) walk(n.children[j], gx, gy, nc, isAv);
      }
    }
    var roots = fr.children || [];
    for (var ri = 0; ri < roots.length; ri++) walk(roots[ri], 0, 0, null, false);
    st.avatars += avatars.length;
    var cols = [];
    for (var ai = 0; ai < avatars.length; ai++) {
      var av = avatars[ai];
      var placed = false;
      for (var c = 0; c < cols.length; c++) {
        if (Math.abs(cols[c].x - av.gx) <= 4) { cols[c].items.push(av); placed = true; break; }
      }
      if (!placed) cols.push({ x: av.gx, items: [av] });
    }
    for (var c2 = 0; c2 < cols.length; c2++) {
      var items = cols[c2].items;
      var labeledCount = 0;
      var labeledFlags = [];
      for (var k = 0; k < items.length; k++) {
        var a = items[k];
        var bandL = a.gx + a.w + 8, bandR = a.gx + a.w + 280;
        var found = false;
        for (var t = 0; t < texts.length; t++) {
          var tx = texts[t];
          if (tx.inAvatar || tx.id === a.tid) continue;
          var vOverlap = Math.min(a.gy + a.h, tx.gy + tx.h) - Math.max(a.gy, tx.gy);
          if (vOverlap >= 8 && tx.gx + tx.w > bandL && tx.gx < bandR) { found = true; break; }
        }
        if (found) labeledCount++;
        labeledFlags.push(found);
      }
      if (labeledCount >= 2) {
        for (var u = 0; u < items.length; u++) {
          if (labeledFlags[u]) continue;
          var av2 = items[u];
          violations.push({ rule: 'orphan-avatar-row', page: page.name, screen: screenName, nodeId: av2.id, ch: av2.ch, x: Math.round(av2.gx), y: Math.round(av2.gy), columnLabeled: labeledCount });
        }
      }
    }
  }
}
return {
  summary: { pages: st.pages, screens: st.screens, avatars: st.avatars, violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 60)
};