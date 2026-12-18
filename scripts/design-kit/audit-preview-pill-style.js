// ============================================================================
// audit-preview-pill-style.js —— 设置页主题预览胶囊口径巡检（只读）
//
// 规则 preview-pill-style（C46）：
//   设置页 3 屏（移动/平板/桌面）「应用主题」3 卡 × 3 色点的预览胶囊必须与
//   Web/Harmony/Android 现行实现同口径：
//   1) 胶囊底：矩形填充绑定 surface-primary + 节点 opacity ≈ 0.9（当前主题表面 90%）；
//   2) 发丝环：同几何无填充描边矩形，stroke SOLID 绑定 border-default + 节点 opacity ≈ 0.4，
//      绘制顺序位于胶囊底之后、色点之前（Web ring-border-default/40 / 鸿蒙 borderColor@0.4 /
//      Android colors.border@0.4）；
//   3) 三色点：每卡 3 点按标注 token 绑定（palette-accent-primary / surface-subtle /
//      palette-page-bg），节点级显式模式固定目标档（vibrant-dark / forest-light /
//      inkwash-light），opacity 1 / 0.8 / 0.5，几何保持原样。
//
// 实测基线（2026-12-19）：3 屏共 9 卡；改前 9 卡全部违规（底绑定 surface-nav-glass、
//   节点 opacity 1、缺发丝环）→ 改后 0 违规。
// ============================================================================
const colorVars = await figma.variables.getLocalVariablesAsync('COLOR');
const varNameById = {};
for (const v of colorVars) varNameById[v.id] = v.name;
const colls = await figma.variables.getLocalVariableCollectionsAsync();
const coll = colls.find((c) => c.name === 'HotSpot Tokens');
const modeName = {};
if (coll) for (const m of coll.modes) modeName[m.modeId] = m.name;
const modeForTheme = ['vibrant-dark', 'forest-light', 'inkwash-light'];
const roleVars = ['palette-accent-primary', 'surface-subtle', 'palette-page-bg'];
const roleOps = [1, 0.8, 0.5];
const round2 = (v) => Math.round(v * 100) / 100;
const near = (a, b, eps = 0.02) => Math.abs(a - b) <= eps;
const sameBox = (a, b, eps = 0.6) => a && b && ['x', 'y', 'width', 'height'].every((k) => Math.abs(a[k] - b[k]) <= eps);
const boundVarName = (paint) => {
  try {
    const id = paint && paint.boundVariables && paint.boundVariables.color && paint.boundVariables.color.id;
    return id ? varNameById[id] || id : null;
  } catch (e) { return null; }
};

const pages = figma.root.children.filter((p) => p.type === 'PAGE' && String(p.name || '').indexOf('01 ') !== 0);
const violations = [];
let screens = 0, cards = 0, dotsOk = 0, pillsOk = 0, ringsOk = 0;

for (const page of pages) {
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const screen of page.children) {
    if (!['FRAME', 'COMPONENT', 'SECTION'].includes(screen.type)) continue;
    if (String(screen.name || '').indexOf('设置') !== 0) continue;
    // 只处理带「应用主题」文案的设置主屏
    let hasThemeTitle = false;
    const stack = [...(screen.children || [])];
    while (stack.length) {
      const n = stack.pop();
      if (n.type === 'TEXT' && String(n.characters || '').trim() === '应用主题') { hasThemeTitle = true; break; }
      for (const k of (n.children || [])) stack.push(k);
    }
    if (!hasThemeTitle) continue;
    screens++;
    // 收集预览三色点（小圆点 + 绑定 palette/surface 变量）
    const dots = [];
    const allNodes = [];
    const walk = (parent, nodes) => {
      for (const n of nodes) {
        if (n.visible === false) continue;
        allNodes.push(n);
        for (const k of (n.children || [])) walk(n, [k]);
      }
    };
    walk(screen, screen.children || []);
    for (const n of allNodes) {
      if (n.type !== 'RECTANGLE') continue;
      const b = n.absoluteBoundingBox;
      if (!b || b.width > 10.5 || b.height > 10.5 || b.width < 5.5 || b.height < 5.5) continue;
      if (typeof n.cornerRadius !== 'number' || n.cornerRadius < 100) continue;
      const f0 = (n.fills || [])[0];
      if (!f0 || f0.type !== 'SOLID' || f0.visible === false) continue;
      const vn = boundVarName(f0);
      if (!vn || roleVars.indexOf(vn) < 0) continue;
      dots.push({ node: n, vn, box: b, parent: n.parent });
    }
    if (dots.length !== 9) {
      violations.push({ rule: 'preview-pill-style', page: page.name, screen: screen.name, screenId: screen.id, reasons: ['预览三色点数量 ' + dots.length + ' ≠ 9'] });
      continue;
    }
    // 按父容器 + y 聚类为 3 卡（按 x 排序，每 3 点一组）
    const sorted = dots.slice().sort((a, b) => (a.parent.id === b.parent.id ? a.box.x - b.box.x : 0));
    // group into cards by nearest 3 in x within same y band
    const cardsDots = [];
    for (const parentId of Array.from(new Set(sorted.map((d) => d.parent.id)))) {
      const group = sorted.filter((d) => d.parent.id === parentId).sort((a, b) => a.box.x - b.box.x);
      for (let i = 0; i + 2 < group.length; i += 3) cardsDots.push({ parent: group[i].parent, items: group.slice(i, i + 3) });
    }
    if (cardsDots.length !== 3) {
      violations.push({ rule: 'preview-pill-style', page: page.name, screen: screen.name, screenId: screen.id, reasons: ['预览主题卡数量 ' + cardsDots.length + ' ≠ 3（色点未按 3 屏每卡 3 点分组）'] });
      continue;
    }
    cardsDots.sort((a, b) => a.items[0].box.x - b.items[0].box.x);
    for (let ci = 0; ci < cardsDots.length; ci++) {
      cards++;
      const card = cardsDots[ci];
      const reasons = [];
      const items = card.items.slice().sort((a, b) => a.box.x - b.box.x);
      const targetMode = modeForTheme[ci];
      for (let di = 0; di < 3; di++) {
        const d = items[di];
        const node = d.node;
        const f0 = (node.fills || [])[0] || {};
        const em = node.explicitVariableModes || {};
        const emName = coll && em[coll.id] ? modeName[em[coll.id]] || em[coll.id] : null;
        const op = typeof node.opacity === 'number' ? node.opacity : 1;
        const ok = d.vn === roleVars[di] && emName === targetMode && near(op, roleOps[di]);
        if (ok) dotsOk++;
        else reasons.push('点' + (di + 1) + ' token/mode/opacity 不符: var=' + d.vn + ' mode=' + emName + ' op=' + round2(op));
      }
      const minX = Math.min(...items.map((d) => d.box.x));
      const maxX = Math.max(...items.map((d) => d.box.x + d.box.width));
      const minY = Math.min(...items.map((d) => d.box.y));
      const maxY = Math.max(...items.map((d) => d.box.y + d.box.height));
      const parent = card.parent;
      const siblings = parent.children || [];
      const candidates = siblings.filter((n) => {
        if (n.type !== 'RECTANGLE' || n.visible === false) return false;
        const b = n.absoluteBoundingBox;
        if (!b) return false;
        if (typeof n.cornerRadius !== 'number' || n.cornerRadius < 100) return false;
        const w = b.width, h = b.height;
        if (!((Math.abs(w - 40) <= 1 && Math.abs(h - 12) <= 1) || (Math.abs(w - 50) <= 1 && Math.abs(h - 18) <= 1))) return false;
        return b.x <= minX + 2 && b.x + b.width >= maxX - 2 && b.y <= minY + 2 && b.y + b.height >= maxY - 2;
      });
      const pillBg = candidates.find((n) => {
        const f0 = (n.fills || []).find((f) => f && f.visible !== false && f.type === 'SOLID');
        return !!f0;
      });
      const ring = candidates.find((n) => {
        const fills = (n.fills || []).filter((f) => f && f.visible !== false);
        const strokes = (n.strokes || []).filter((s) => s && s.visible !== false && s.type === 'SOLID');
        return fills.length === 0 && strokes.length === 1 && boundVarName(strokes[0]) === 'border-default';
      });
      if (!pillBg) {
        reasons.push('胶囊底矩形缺失');
      } else {
        const f0 = (pillBg.fills || []).find((f) => f && f.visible !== false && f.type === 'SOLID');
        const pvn = boundVarName(f0);
        const pop = typeof pillBg.opacity === 'number' ? pillBg.opacity : 1;
        if (pvn === 'surface-primary' && near(pop, 0.9)) pillsOk++;
        else reasons.push('胶囊底 var=' + pvn + ' opacity=' + round2(pop) + '（应为 surface-primary / 0.9）');
      }
      if (!ring) {
        reasons.push('发丝环缺失（应为无填充描边矩形 stroke=border-default opacity=0.4）');
      } else {
        const s0 = (ring.strokes || []).find((s) => s && s.visible !== false && s.type === 'SOLID');
        const rvn = boundVarName(s0);
        const rop = typeof ring.opacity === 'number' ? ring.opacity : 1;
        const sw = ring.strokeWeight;
        const sa = ring.strokeAlign;
        const sameGeom = pillBg ? sameBox(ring.absoluteBoundingBox, pillBg.absoluteBoundingBox) : true;
        if (rvn === 'border-default' && near(rop, 0.4) && near(sw, 1, 0.01) && sa === 'INSIDE' && sameGeom) ringsOk++;
        else reasons.push('发丝环属性不符: var=' + rvn + ' opacity=' + round2(rop) + ' weight=' + sw + ' align=' + sa + ' sameBox=' + sameGeom);
      }
      if (pillBg && ring) {
        const idxBg = siblings.indexOf(pillBg), idxRing = siblings.indexOf(ring);
        const minDotIdx = Math.min(...items.map((d) => siblings.indexOf(d.node)));
        if (!(idxRing > idxBg && idxRing < minDotIdx)) reasons.push('发丝环绘制层级异常: bg=' + idxBg + ' ring=' + idxRing + ' dotMin=' + minDotIdx);
      }
      if (reasons.length) {
        violations.push({ rule: 'preview-pill-style', page: page.name, screen: screen.name, screenId: screen.id, card: ci, reasons });
      }
    }
  }
}
if (screens !== 3) violations.push({ rule: 'preview-pill-style', reasons: ['找到设置主屏 ' + screens + ' 个，应为 3'] });
return {
  pass: violations.length === 0,
  summary: { pages: pages.length, screens, cards, dotsOk, pillsOk, ringsOk, violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 100)
};