// ============================================================================
// audit-unread-badge-geometry.js —— 108 屏未读数字徽章几何/字号巡检（只读）
//
// 规则 unread-badge-geometry（C73）：
//   - 对齐 Web shared/UnreadBadge.svelte（h-5 min-w-5 px-2 text-xxs font-semibold
//     leading-none tabular-nums rounded-full）与鸿蒙 MessagePage/Android UnreadBadge：
//     20 高 / min 20 / 横 8 / 10px Semibold 600 / 全胶囊 / 水平垂直居中。
//   - 108 屏内 accent-default 胶囊 + 数字文案（digits / 99+）共 69 个（底部 Dock / 侧栏导航 / 消息行等）：
//     h=20（±0.6）、w 20–26、胶囊 r≥10、文案 10px、字重 ≥600、左右内距 8±1.5、垂直居中 ±1.5。
// ============================================================================
const colorVars = await figma.variables.getLocalVariablesAsync('COLOR');
const varNameById = {};
for (const v of colorVars) varNameById[v.id] = v.name;
const boundVar = (paint) => {
  try {
    const id = paint && paint.boundVariables && paint.boundVariables.color && paint.boundVariables.color.id;
    return id ? varNameById[id] || id : null;
  } catch (e) { return null; }
};
const firstSolidVar = (n) => {
  const f = (n.fills || []).filter((p) => p && p.visible !== false && p.type === 'SOLID');
  return f.length ? boundVar(f[0]) : null;
};
const isVisible = (n) => n.visible !== false;
const bb = (n) => n.absoluteBoundingBox;
const cx = (b) => b.x + b.width / 2;
const cy = (b) => b.y + b.height / 2;
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const violations = [];
let reasonsCount = 0;
let badges = 0;
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'unread-badge-geometry', ...payload, reasons });
  reasonsCount += reasons.length;
};
for (const page of pages) {
  const pname = String(page.name || '');
  if (pname.indexOf('01 ') === 0) continue;
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const top of (page.children || [])) {
    const screen = String(top.name || '');
    const nodes = [];
    const walk = (n) => { nodes.push(n); for (const k of (n.children || [])) walk(k); };
    walk(top);
    for (const n of nodes) {
      if (!isVisible(n) || !bb(n)) continue;
      if (n.type !== 'RECTANGLE' && n.type !== 'FRAME') continue;
      const b = bb(n);
      if (b.height < 19 || b.height > 21 || b.width < 18 || b.width > 30) continue;
      if (firstSolidVar(n) !== 'accent-default') continue;
      const r = typeof n.cornerRadius === 'number' ? n.cornerRadius : -1;
      if (r < b.height / 2 - 1) continue;
      const texts = nodes.filter((t) => isVisible(t) && t.type === 'TEXT' && bb(t) && cx(bb(t)) >= b.x - 1 && cx(bb(t)) <= b.x + b.width + 1 && cy(bb(t)) >= b.y - 1 && cy(bb(t)) <= b.y + b.height + 1);
      if (texts.length !== 1) continue;
      const t = texts[0];
      const str = String(t.characters || '').trim();
      if (!/^(?:\d+|\d+\+)$/.test(str)) continue;
      badges++;
      const reasons = [];
      const tb = bb(t);
      if (Math.abs(b.height - 20) > 0.6) reasons.push('高度 ' + Math.round(b.height * 10) / 10 + '（应为 20）');
      if (b.width < 20 || b.width > 26) reasons.push('宽度 ' + Math.round(b.width * 10) / 10 + '（应在 20–26）');
      if (!(r >= 10 - 0.5)) reasons.push('圆角 ' + r + '（应胶囊 ≥10）');
      if (Math.abs(t.fontSize - 10) > 0.1) reasons.push('字号 ' + t.fontSize + '（应为 10）');
      if (!(t.fontWeight >= 600)) reasons.push('字重 ' + t.fontWeight + '（应 ≥600 Semibold）');
      const leftI = Math.round((tb.x - b.x) * 10) / 10;
      const rightI = Math.round(((b.x + b.width) - (tb.x + tb.width)) * 10) / 10;
      if (Math.abs(leftI - 8) > 1.5 || Math.abs(rightI - 8) > 1.5) reasons.push('水平内距 ' + leftI + '/' + rightI + '（应 8/8 ±1.5）');
      if (Math.abs(cy(tb) - cy(b)) > 1.5) reasons.push('垂直中心偏移 ' + Math.round((cy(tb) - cy(b)) * 10) / 10 + '（应 ≤1.5）');
      if (reasons.length) addViolation({ page: pname, where: screen, badgeId: n.id, textId: t.id, text: str }, reasons);
    }
  }
}
// C78：删除 9 个深色对照稿克隆后 108 屏，未读数字徽章 69（原 79 含深色克隆）
if (badges !== 69) addViolation({ where: '108 屏' }, ['识别未读数字徽章数 ' + badges + ' ≠ 69（检查几何/颜色规则是否过期）']);
return {
  pass: violations.length === 0,
  summary: { badges, violations: violations.length, reasons: reasonsCount, pass: violations.length === 0 },
  violations: violations.slice(0, 40)
};
