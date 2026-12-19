// ============================================================================
// audit-tab-count-badge.js —— 通知中心筛选 tab 计数胶囊几何/字重巡检（只读）
//
// 规则 tab-count-badge-geometry（C75）：
//   对齐 Web TabBar text 变体 ↔ Android NotifyScreen ↔ 鸿蒙 TabsPillGroup text：
//   - Figma 108 屏通知中心筛选行「全部」计数徽章 3 个（C78 删除深色对照稿克隆后）：
//     23.5×16（≈24×16）胶囊 r≥10，accent-default 实底 + text-on-accent 字，
//     10px Regular 400 / 行高 16、水平内距 8±1.5 居中、垂直居中 ±1.5；
//     与左侧标签字形（12px × 字数）间距 4±1.5 且不得压字。
//   实测基线（2026-12-19）：画布已 canonical，违规 0；C78 删除深色克隆后 6 → 3；本门禁防回归。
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

const PILL_H = 16;
const PILL_W = 23.5;
const PILL_W_TOL = 1.5;
const PAD_X = 8;
const GAP = 4;
const FONT_PX = 10;
const FONT_W = 400;
const violations = [];
let reasonsCount = 0;
let pills = 0;
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'tab-count-badge-geometry', ...payload, reasons });
  reasonsCount += reasons.length;
};

const pages = figma.root.children.filter((p) => p.type === 'PAGE');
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
    const visibleTexts = nodes.filter((n) => isVisible(n) && n.type === 'TEXT' && bb(n) && String(n.characters || '').trim().length > 0);
    for (const n of nodes) {
      if (!isVisible(n) || !bb(n)) continue;
      if (n.type !== 'RECTANGLE' && n.type !== 'FRAME') continue;
      const b = bb(n);
      if (b.height < 14.5 || b.height > 17.5 || b.width < 18 || b.width > 30) continue;
      if (firstSolidVar(n) !== 'accent-default') continue;
      const r = typeof n.cornerRadius === 'number' ? n.cornerRadius : -1;
      if (r < b.height / 2 - 1) continue;
      const inside = visibleTexts.filter((t) => {
        const tb = bb(t);
        return cx(tb) >= b.x - 1 && cx(tb) <= b.x + b.width + 1 && cy(tb) >= b.y - 1 && cy(tb) <= b.y + b.height + 1;
      });
      if (inside.length !== 1) continue;
      const t = inside[0];
      const str = String(t.characters || '').trim();
      if (!/^[0-9]+$/.test(str)) continue;
      pills++;
      const reasons = [];
      const tb = bb(t);
      if (Math.abs(b.height - PILL_H) > 0.6) reasons.push('高度 ' + Math.round(b.height * 10) / 10 + '（应为 ' + PILL_H + '）');
      if (Math.abs(b.width - PILL_W) > PILL_W_TOL) reasons.push('宽度 ' + Math.round(b.width * 10) / 10 + '（应为 ' + PILL_W + ' ±' + PILL_W_TOL + '）');
      if (!(r >= b.height / 2 - 0.5)) reasons.push('圆角 ' + r + '（应胶囊 ≥' + b.height / 2 + '）');
      if (Math.abs(t.fontSize - FONT_PX) > 0.1) reasons.push('字号 ' + t.fontSize + '（应为 ' + FONT_PX + '）');
      if (Math.abs(t.fontWeight - FONT_W) > 0.5) reasons.push('字重 ' + t.fontWeight + '（应为 ' + FONT_W + ' Regular）');
      if (firstSolidVar(t) !== 'text-on-accent') reasons.push('文字色 ' + firstSolidVar(t) + '（应为 text-on-accent）');
      const leftI = Math.round((tb.x - b.x) * 10) / 10;
      const rightI = Math.round(((b.x + b.width) - (tb.x + tb.width)) * 10) / 10;
      if (Math.abs(leftI - PAD_X) > 1.5 || Math.abs(rightI - PAD_X) > 1.5) reasons.push('水平内距 ' + leftI + '/' + rightI + '（应 ' + PAD_X + '/' + PAD_X + ' ±1.5）');
      if (Math.abs(cy(tb) - cy(b)) > 1.5) reasons.push('垂直中心偏移 ' + Math.round((cy(tb) - cy(b)) * 10) / 10 + '（应 ≤1.5）');
      const labels = visibleTexts.filter((lb) => {
        if (lb === t) return false;
        if (firstSolidVar(lb) !== 'text-primary') return false;
        const lbb = bb(lb);
        const glyphRight = lbb.x + String(lb.characters || '').trim().length * lb.fontSize;
        return glyphRight <= b.x + 2 && Math.abs(cy(lbb) - cy(b)) <= 10;
      });
      if (!labels.length) {
        reasons.push('未找到左侧标签文字');
      } else {
        const lb = labels.reduce((best, cur) => {
          const rBest = bb(best).x + String(best.characters || '').trim().length * best.fontSize;
          const rCur = bb(cur).x + String(cur.characters || '').trim().length * cur.fontSize;
          return rCur > rBest ? cur : best;
        }, labels[0]);
        const lbb = bb(lb);
        const glyphRight = lbb.x + String(lb.characters || '').trim().length * lb.fontSize;
        const gap = Math.round((b.x - glyphRight) * 10) / 10;
        if (gap < -0.5) reasons.push('压住标签「' + String(lb.characters || '').trim() + '」：间距 ' + gap + '（应 ≥0）');
        else if (Math.abs(gap - GAP) > 1.5) reasons.push('与标签间距 ' + gap + '（应为 ' + GAP + ' ±1.5）');
      }
      addViolation({ page: pname, where: screen, badgeId: n.id, textId: t.id, text: str }, reasons);
    }
  }
}
// C78：删除 9 个深色对照稿克隆后 108 屏，通知中心筛选 tab 计数胶囊 3（原 6 含 3 深色克隆）
if (pills !== 3) addViolation({ where: '108 屏' }, ['识别筛选 tab 计数胶囊数 ' + pills + ' ≠ 3（检查颜色/高度规则是否过期）']);
return {
  pass: violations.length === 0,
  summary: { pills, violations: violations.length, reasons: reasonsCount, pass: violations.length === 0 },
  violations: violations.slice(0, 30)
};
