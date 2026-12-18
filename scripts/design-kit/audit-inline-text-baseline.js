// ============================================================================
// audit-inline-text-baseline.js —— 同排标签/内联文字垂直基线巡检（只读）
//
// 规则 inline-text-baseline：
//   同一视觉行内的标签、筛选胶囊、表头与内联 meta 文字，渲染墨迹垂直中心必须一致（≤2px）。
//   两类违规形态：
//   1) 同几何标签组（同 y / 同高 / 同字号，如 tabs、筛选胶囊、表头）：
//      组内任一文字 textAlignVertical 混用或墨迹垂直中心离散 >2px；
//   2) 相邻内联文字对（同字号、墨迹水平间距 -2..44px、垂直中心距 ≤16px，如卡片 meta 行）：
//      墨迹垂直中心差 >2px；
//   3) 单字头像首字（汉字/字母）：渲染墨迹中心须与所属圆形头像圆心对齐（|dy|≤2px）。
//   排除：纯标点分隔符（· / | 等）、多行文本（墨迹高 >1.35×行高）、
//   被后绘实底/图片层遮挡的文字（尊重祖先 clipsContent）、上下叠行文字（纵向间隙 ≤4px 同 x）。
//   位置取 absoluteRenderBounds（真实字形渲染范围），不是视觉噪声更大的文本框。
//
// 实测背景（2026-12-19）：后台模块 tabs/统计筛选与表头/附近分类胶囊共 27 组 + 桌面后台举报
//   meta 行 1 对，字形中心偏移 5.5~10.2px；统一居中后 0 违规。
// ============================================================================
const pages = figma.root.children.filter((p) => p.type === 'PAGE' && String(p.name || '').indexOf('01 ') !== 0);
const sepRe = /^[·\/\|•—–-]+$/;
const violations = [];
let screens = 0, textCount = 0, groupCount = 0, pairCount = 0, initialCount = 0;

function later(a, b) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  const n = Math.min(pa.length, pb.length);
  for (let i = 0; i < n; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i];
  return pa.length > pb.length;
}
function intersect(a, b) {
  const x0 = Math.max(a.x0, b.x0), y0 = Math.max(a.y0, b.y0), x1 = Math.min(a.x1, b.x1), y1 = Math.min(a.y1, b.y1);
  return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}
function inClip(x, y, c) { return x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1; }
function round1(v) { return Math.round(v * 10) / 10; }

for (const page of pages) {
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const screen of page.children) {
    if (!['FRAME', 'COMPONENT', 'SECTION'].includes(screen.type)) continue;
    const s = screen.absoluteBoundingBox;
    if (!s) continue;
    screens++;
    const texts = [], occluders = [], circles = [];
    function walk(n, order, clip) {
      if (n.visible === false) return;
      const b = n.absoluteBoundingBox;
      let nextClip = clip;
      if (b) {
        const rx = b.x - s.x, ry = b.y - s.y, w = b.width, h = b.height;
        if (rx + w > clip.x0 && rx < clip.x1 && ry + h > clip.y0 && ry < clip.y1) {
          if (n.type === 'TEXT') {
            const txt = String(n.characters || '').trim();
            if (txt) {
              const rb = n.absoluteRenderBounds;
              const r = rb ? { x: rb.x - s.x, y: rb.y - s.y, w: rb.width, h: rb.height } : { x: rx, y: ry, w, h };
              const lh = n.lineHeight && typeof n.lineHeight.value === 'number' ? n.lineHeight.value : (n.fontSize || 12) * 1.2;
              texts.push({
                id: n.id, txt, order, x: rx, y: ry, w, h,
                rx: r.x, ry: r.y, rw: r.w, rh: r.h, rcx: r.x + r.w / 2, rcy: r.y + r.h / 2,
                fs: n.fontSize || 0, lh, va: n.textAlignVertical,
                multiline: r.h > lh * 1.35, clip
              });
            }
          } else {
            const nOpacity = typeof n.opacity === 'number' ? n.opacity : 1;
            const f0 = Array.isArray(n.fills) ? n.fills[0] : null;
            if (f0 && f0.visible !== false && (n.type === 'ELLIPSE' || (n.type === 'RECTANGLE' && typeof n.cornerRadius === 'number' && n.cornerRadius >= Math.min(w, h) / 2 - 1 && Math.abs(w - h) <= 2 && w >= 18 && w <= 100))) {
              circles.push({ x: rx, y: ry, w, h, cx: rx + w / 2, cy: ry + h / 2 });
            }
            for (const f of (Array.isArray(n.fills) ? n.fills : [])) {
              if (!f || f.visible === false) continue;
              let opaque = false;
              if (f.type === 'SOLID') {
                const fa = f.opacity === undefined ? 1 : f.opacity;
                const ca = f.color && f.color.a !== undefined ? f.color.a : 1;
                opaque = fa * nOpacity * ca >= 0.5;
              } else if (f.type === 'IMAGE') {
                opaque = !!f.imageHash;
              } else if (f.type === 'GRADIENT_LINEAR') {
                const stops = f.gradientStops || [];
                const avg = stops.reduce((sum, st) => sum + (st.color && st.color.a !== undefined ? st.color.a : 1), 0) / Math.max(1, stops.length);
                opaque = avg * nOpacity >= 0.5;
              }
              if (opaque && w >= 4 && h >= 2) occluders.push({ order, x: rx, y: ry, w, h, clip });
            }
          }
        }
        if (n.clipsContent === true) {
          const next = intersect(clip, { x0: rx, y0: ry, x1: rx + w, y1: ry + h });
          if (next) nextClip = next;
        }
      }
      const kids = n.children || [];
      for (let i = 0; i < kids.length; i++) walk(kids[i], order + '.' + i, nextClip);
    }
    screen.children.forEach((k, i) => walk(k, String(i), { x0: 0, y0: 0, x1: s.width, y1: s.height }));

    const vis = texts.filter((t) => {
      if (sepRe.test(t.txt) || t.multiline) return false;
      if (!inClip(t.rcx, t.rcy, t.clip)) return false;
      for (const sh of occluders) {
        if (later(sh.order, t.order) && inClip(t.rcx, t.rcy, sh.clip) && t.rcx >= sh.x && t.rcx <= sh.x + sh.w && t.rcy >= sh.y && t.rcy <= sh.y + sh.h) return false;
      }
      return true;
    });
    textCount += vis.length;

    const stacked = (t) => vis.some((c) => c.id !== t.id && Math.abs(c.x - t.x) <= 14 && ((c.y + c.h <= t.y + 2 && t.y - (c.y + c.h) <= 4) || (t.y + t.h <= c.y + 2 && c.y - (t.y + t.h) <= 4)));

    // 1) 同几何标签组（tabs / 筛选胶囊 / 表头）
    const used = new Set();
    for (let i = 0; i < vis.length; i++) {
      if (used.has(vis[i].id)) continue;
      const g = [vis[i]];
      for (let j = i + 1; j < vis.length; j++) {
        const a = vis[i], b = vis[j];
        if (Math.abs(a.y - b.y) <= 1.0 && Math.abs(a.h - b.h) <= 1.0 && Math.abs(a.fs - b.fs) < 0.01) g.push(b);
      }
      if (g.length < 2) continue;
      g.forEach((t) => used.add(t.id));
      groupCount++;
      g.sort((a, b) => a.x - b.x);
      const cys = g.map((t) => t.rcy);
      const spread = Math.max.apply(null, cys) - Math.min.apply(null, cys);
      if (spread > 2.0 + 1e-6) {
        violations.push({
          rule: 'inline-text-baseline', kind: 'row-group', page: page.name, screen: screen.name, screenId: screen.id,
          spread: round1(spread), align: Array.from(new Set(g.map((t) => String(t.va)))),
          items: g.slice(0, 12).map((t) => ({ id: t.id, text: t.txt.slice(0, 10), va: t.va, cy: round1(t.rcy) })),
          hint: '同排标签/表头字形垂直中心相差 ' + round1(spread) + 'px（>2）：统一 textAlignVertical=CENTER（或统一 Y 坐标）'
        });
      }
    }

    // 2) 单字头像首字：墨迹中心须对齐所属圆心
    for (const t of vis) {
      if (!/[\u4e00-\u9fa5A-Za-z]/.test(t.txt) || t.txt.length !== 1) continue;
      const c = circles.find((cc) => t.x >= cc.x - 3 && t.x + t.w <= cc.x + cc.w + 3 && t.y >= cc.y - 3 && t.y + t.h <= cc.y + cc.h + 3 && Math.abs(t.x + t.w / 2 - cc.cx) <= 4);
      if (!c) continue;
      initialCount++;
      const dy = t.rcy - c.cy;
      if (Math.abs(dy) > 2.0 + 1e-6) {
        violations.push({
          rule: 'inline-text-baseline', kind: 'avatar-initial', page: page.name, screen: screen.name, screenId: screen.id,
          spread: round1(Math.abs(dy)), align: [String(t.va), 'circle'],
          items: [{ id: t.id, text: t.txt, va: t.va, dy: round1(dy), cy: round1(t.rcy), circleCy: round1(c.cy), diameter: round1(c.w) }],
          hint: '头像首字垂直中心偏离圆心 ' + round1(dy) + 'px：用 textAlignVertical=CENTER 对齐圆形头像中线'
        });
      }
    }

    // 3) 相邻内联文字对（不同几何盒的 meta 行等）
    for (let i = 0; i < vis.length; i++) {
      for (let j = i + 1; j < vis.length; j++) {
        const a = vis[i], b = vis[j];
        if (used.has(a.id) && used.has(b.id)) continue;
        if (Math.abs(a.fs - b.fs) >= 0.01) continue;
        if (stacked(a) || stacked(b)) continue;
        const [l, r] = a.rx <= b.rx ? [a, b] : [b, a];
        const gap = r.rx - (l.rx + l.rw);
        if (gap < -2 || gap > 44) continue;
        const dcy = Math.abs(a.rcy - b.rcy);
        if (dcy > 16) continue;
        pairCount++;
        if (dcy > 2.0 + 1e-6) {
          violations.push({
            rule: 'inline-text-baseline', kind: 'inline-pair', page: page.name, screen: screen.name, screenId: screen.id,
            spread: round1(dcy), align: [String(a.va), String(b.va)],
            items: [a, b].map((t) => ({ id: t.id, text: t.txt.slice(0, 12), va: t.va, cy: round1(t.rcy), y: round1(t.y), h: round1(t.h) })),
            hint: '相邻内联文字字形垂直中心相差 ' + round1(dcy) + 'px（>2）：对齐到同一行中线'
          });
        }
      }
    }
  }
}
return {
  pass: violations.length === 0,
  summary: { pages: pages.length, screens, texts: textCount, groups: groupCount, pairs: pairCount, initials: initialCount, violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 200)
};