// ============================================================================
// audit-input-geometry.js —— 01 规范页 Input 四态组件几何/字号/内距巡检（只读）
//
// 规则 input-geometry-bindings（C69）：
//   - 4 个 Input/{default,focus,error,disabled}：
//     220×43、文案字号 14、字重 400、左内距 12（±1）、垂直居中（±1）。
//     （C52 已锁四态表面/描边绑定，本门禁只锁文案排版几何。）
// ============================================================================
const STATES = ['default', 'focus', 'error', 'disabled'];
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const specPage = pages.find((p) => String(p.name || '').indexOf('01 ') === 0);
const violations = [];
let reasonsCount = 0;
let components = 0, checked = 0;
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'input-geometry-bindings', ...payload, reasons });
  reasonsCount += reasons.length;
};
const bb = (n) => n.absoluteBoundingBox;
const isVisible = (n) => n.visible !== false;

if (!specPage) {
  addViolation({ where: '01 规范页' }, ['缺少 01 设计规范页']);
} else {
  await figma.setCurrentPageAsync(specPage);
  await specPage.loadAsync();
  const all = [];
  const walk = (n) => { all.push(n); for (const k of (n.children || [])) walk(k); };
  for (const c of (specPage.children || [])) walk(c);
  const comps = all.filter((n) => n.type === 'COMPONENT' && /^Input\/(default|focus|error|disabled)$/.test(String(n.name || '')));
  components = comps.length;
  if (comps.length !== 4) addViolation({ where: '01 规范页 Input' }, ['Input 组件数 ' + comps.length + ' ≠ 4']);
  for (const st of STATES) {
    const name = 'Input/' + st;
    const comp = comps.find((c) => String(c.name) === name);
    if (!comp) { addViolation({ where: name }, ['缺少组件 ' + name]); continue; }
    checked += 1;
    const reasons = [];
    const cb = bb(comp);
    if (Math.abs(cb.width - 220) > 1) reasons.push('组件宽 ' + Math.round(cb.width * 10) / 10 + '（应为 220）');
    if (Math.abs(cb.height - 43) > 0.6) reasons.push('组件高 ' + Math.round(cb.height * 10) / 10 + '（应为 43）');
    const kids = (comp.children || []).filter((n) => isVisible(n) && bb(n));
    const text = kids.find((n) => n.type === 'TEXT');
    if (!text) {
      reasons.push('缺少文案文本');
    } else {
      const tb = bb(text);
      if (!String(text.characters || '').trim()) reasons.push('文案为空');
      if (Math.abs(text.fontSize - 14) > 0.1) reasons.push('字号 ' + text.fontSize + '（应为 14）');
      if (Math.abs(Number(text.fontWeight) - 400) > 1) reasons.push('字重 ' + text.fontWeight + '（应为 400 Regular）');
      const leftInset = Math.round((tb.x - cb.x) * 10) / 10;
      if (Math.abs(leftInset - 12) > 1) reasons.push('左内距 ' + leftInset + '（应为 12 ±1）');
      const cyOff = Math.round(((tb.y + tb.height / 2) - (cb.y + cb.height / 2)) * 10) / 10;
      if (Math.abs(cyOff) > 1) reasons.push('垂直中心偏移 ' + cyOff + '（应 ≤1）');
    }
    if (reasons.length) addViolation({ where: name, componentId: comp.id }, reasons);
  }
}
return {
  pass: violations.length === 0,
  summary: {
    components,
    checked,
    violations: violations.length,
    reasons: reasonsCount,
    pass: violations.length === 0
  },
  violations
};
