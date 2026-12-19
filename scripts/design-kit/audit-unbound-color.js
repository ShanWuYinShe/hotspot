// ============================================================================
// audit-unbound-color.js —— 纯色画笔未绑定变量巡检（只读）
//
// 规则 unbound-color：
//   117 张内容屏（排除 01 设计规范页）内所有可见节点的可见 SOLID 填充/描边，
//   必须通过 paint.boundVariables.color 绑定到已存在的 COLOR 变量；写死 hex 或
//   绑定到已删除变量均判违规（随主题/明暗/变量模式变化会失真）。
//   与旧主审计 rule 9 的区别：不再豁免设置页主题预览九色——预览色点应绑定
//   palette / surface-subtle 变量并配合节点级显式变量模式（explicit mode），
//   不再用静态 hex 展示其它主题。
//
// 实测基线（2026-12-19）：108 屏 12,124 个 SOLID 填充 + 4,536 条 SOLID 描边，
//   仅设置页 3 屏的主题预览色点 27 个填充未绑定（移动/平板/桌面各 9 点）；
//   修复后 27 → 0。
// ============================================================================
const colorVars = await figma.variables.getLocalVariablesAsync('COLOR');
const varNameById = {};
for (const v of colorVars) varNameById[v.id] = v.name;

const pages = figma.root.children.filter((p) => p.type === 'PAGE' && String(p.name || '').indexOf('01 ') !== 0);
const violations = [];
let screens = 0;
let solidFills = 0, solidStrokes = 0, boundPaints = 0;

function hexOf(c) {
  if (!c) return null;
  const h = (x) => Math.max(0, Math.min(255, Math.round(x * 255))).toString(16).padStart(2, '0');
  return '#' + h(c.r) + h(c.g) + h(c.b);
}

for (const page of pages) {
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const screen of page.children) {
    if (!['FRAME', 'COMPONENT', 'SECTION'].includes(screen.type)) continue;
    screens++;
    const stack = [];
    for (const c of screen.children || []) stack.push(c);
    while (stack.length) {
      const n = stack.pop();
      if (n.visible === false) continue;
      const kids = n.children || [];
      for (let i = 0; i < kids.length; i++) stack.push(kids[i]);
      const groups = [];
      if (Array.isArray(n.fills) && n.fills.length) groups.push({ role: 'fill', paints: n.fills });
      if (Array.isArray(n.strokes) && n.strokes.length) groups.push({ role: 'stroke', paints: n.strokes });
      for (const g of groups) {
        for (const p of g.paints) {
          if (!p || p.visible === false || p.type !== 'SOLID') continue;
          if (g.role === 'fill') solidFills++; else solidStrokes++;
          const ref = p.boundVariables && p.boundVariables.color ? p.boundVariables.color.id : null;
          if (ref && varNameById[ref]) { boundPaints++; continue; }
          violations.push({
            rule: 'unbound-color',
            page: page.name,
            screen: screen.name,
            screenId: screen.id,
            nodeId: n.id,
            nodeName: String(n.name || n.type).slice(0, 24),
            nodeType: n.type,
            role: g.role,
            hex: hexOf(p.color),
            opacity: typeof p.opacity === 'number' ? Number(p.opacity.toFixed(3)) : 1,
            nodeOpacity: typeof n.opacity === 'number' ? Number(n.opacity.toFixed(3)) : 1,
            boundRef: ref || null,
            hint: 'SOLID 画笔必须绑定 COLOR 变量（paint.boundVariables.color）；展示其它主题时用节点级显式变量模式（setExplicitVariableModeForCollection），禁止写死 hex'
          });
        }
      }
    }
  }
}

const pass = violations.length === 0;
return {
  pass,
  summary: {
    pages: pages.length,
    screens,
    solidFills,
    solidStrokes,
    solidPaints: solidFills + solidStrokes,
    boundPaints,
    unbound: violations.length,
    pass
  },
  violations: violations.slice(0, 200)
};