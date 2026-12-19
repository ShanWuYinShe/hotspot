// ============================================================================
// audit-card-surface-bindings.js —— 设计规范页 Card/Feed 卡面/图占位绑定巡检（只读）
//
// 规则 card-surface-bindings（C55）：
//   与三端内容卡卡面契约同源（design-system §17.2 / §19.1 / §27.2）：
//   - Card/Feed 外卡（240×300 r20）背景必须绑定 surface-island
//     （= Web MediaCard bg-surface-island / 鸿蒙 MomentFeedCard·ListGroup surfaceIsland /
//       Android SystemCard·ListGroup colors.island；117 屏内容页 169/169 卡片为 surface-island，
//       全屏大圆角卡 276/285 为 surface-island，另 9 张为登录/注册/分享落地静态卡）；
//   - 内嵌图片占位（240×220 r20）绑定 surface-subtle；
//   - 仅锁卡面填充绑定与几何，描边/投影差异（Web ring-border-strong / 鸿蒙 borderColor hairline /
//     Android shadow / Figma 屏内卡片 stroke null）不在本轮。
//
// 实测基线（2026-12-19）：C55 修复前 1 条违规（外卡填 surface-primary）→ 修复后 0（1 组件）。
// ============================================================================
const colorVars = await figma.variables.getLocalVariablesAsync('COLOR');
const varNameById = {};
for (const v of colorVars) varNameById[v.id] = v.name;
const boundVarName = (paint) => {
  try {
    const id = paint && paint.boundVariables && paint.boundVariables.color && paint.boundVariables.color.id;
    return id ? varNameById[id] || id : null;
  } catch (e) { return null; }
};

const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const specPage = pages.find((p) => String(p.name || '').indexOf('01 ') === 0);
const violations = [];
let cards = 0;

if (!specPage) {
  violations.push({ rule: 'card-surface-bindings', reasons: ['缺少 01 设计规范页（未找到组件库）'] });
} else {
  await figma.setCurrentPageAsync(specPage);
  await specPage.loadAsync();
  const all = [];
  const walk = (n) => { all.push(n); for (const k of (n.children || [])) walk(k); };
  for (const c of (specPage.children || [])) walk(c);
  const comps = all.filter((n) => n.type === 'COMPONENT' && String(n.name || '') === 'Card/Feed');
  if (comps.length === 0) {
    violations.push({ rule: 'card-surface-bindings', component: 'Card/Feed', reasons: ['缺少组件 Card/Feed'] });
  } else {
    const comp = comps[0];
    cards = comps.length;
    const fillRects = (comp.children || [])
      .filter((n) => n.visible !== false && n.type === 'RECTANGLE' && (n.fills || []).some((f) => f && f.visible !== false && f.type === 'SOLID'))
      .sort((a, b) => {
        const ba = a.absoluteBoundingBox, bb = b.absoluteBoundingBox;
        return (bb ? bb.width * bb.height : 0) - (ba ? ba.width * ba.height : 0);
      });
    const bg = fillRects[0];
    const placeholder = fillRects[1];
    const reasons = [];
    const checkRect = (label, rect, expectVar, expectW, expectH, expectR) => {
      if (!rect) {
        reasons.push('未找到' + label);
        return;
      }
      const f = (rect.fills || []).filter((x) => x && x.visible !== false && x.type === 'SOLID');
      const vn = f.length ? boundVarName(f[0]) : null;
      if (vn !== expectVar) reasons.push(label + '填充绑定 ' + vn + '（应为 ' + expectVar + '）');
      const b = rect.absoluteBoundingBox;
      if (!b || Math.abs(b.width - expectW) > 0.6) reasons.push(label + '宽度 ' + (b ? Math.round(b.width) : 'n/a') + '（应为 ' + expectW + '）');
      if (!b || Math.abs(b.height - expectH) > 0.6) reasons.push(label + '高度 ' + (b ? Math.round(b.height) : 'n/a') + '（应为 ' + expectH + '）');
      if (typeof rect.cornerRadius !== 'number' || Math.abs(rect.cornerRadius - expectR) > 0.6) reasons.push(label + '圆角 ' + rect.cornerRadius + '（应为 ' + expectR + '）');
    };
    checkRect('外卡背景', bg, 'surface-island', 240, 300, 20);
    checkRect('图片占位', placeholder, 'surface-subtle', 240, 220, 20);
    if (reasons.length) violations.push({ rule: 'card-surface-bindings', component: 'Card/Feed', reasons });
  }
  if (cards !== 1) violations.push({ rule: 'card-surface-bindings', reasons: ['Card/Feed 组件数 ' + cards + ' ≠ 1'] });
}

return {
  pass: violations.length === 0,
  summary: { components: cards, cards, violations: violations.length, pass: violations.length === 0 },
  violations
};
