// ============================================================================
// audit-list-end-bindings.js —— 01 规范页 List End 规范组件 + 108 屏「没有更多了」巡检（只读）
//
// 规则 list-end-bindings（C65）：
//   - 01 规范页存在且仅 1 个 COMPONENT「List End」，240×47；
//   - 组件内 TEXT 192×15 @(24,16)：「没有更多了」11px Regular(400) 行高 15
//     text-secondary（opacity 1）水平/垂直居中；
//   - 108 屏可见 TEXT「没有更多了」≥15 处（C78 删除深色克隆后）：11px / 行高 15 / Regular 400 /
//     水平居中 / 垂直居中 / 行高盒高 47（上下各 16 留白）/ text-secondary opacity 1 /
//     textAutoResize NONE；禁止旧 h=62.7 + alignV TOP（文字贴顶 48px 空白）。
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
const solidPaints = (n, key) => (n[key] || []).filter((p) => p && p.visible !== false && p.type === 'SOLID');
const firstSolidVar = (n) => { const f = solidPaints(n, 'fills'); return f.length ? boundVar(f[0]) : null; };
const isVisible = (n) => n.visible !== false;
const bb = (n) => n.absoluteBoundingBox;
const cx = (b) => b.x + b.width / 2;

const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const specPage = pages.find((p) => String(p.name || '').indexOf('01 ') === 0);
const violations = [];
let reasonsCount = 0;
let components = 0, specTexts = 0, screenTexts = 0;
const screenIds = new Set();
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'list-end-bindings', ...payload, reasons });
  reasonsCount += reasons.length;
};
const lineHeightPx = (t) => (t.lineHeight && t.lineHeight.unit === 'PIXELS' ? t.lineHeight.value : null);

if (!specPage) {
  addViolation({ where: '01 规范页' }, ['缺少 01 设计规范页']);
} else {
  await figma.setCurrentPageAsync(specPage);
  await specPage.loadAsync();
  const all = [];
  const walk = (n) => { all.push(n); for (const k of (n.children || [])) walk(k); };
  for (const c of (specPage.children || [])) walk(c);
  const comps = all.filter((n) => n.type === 'COMPONENT' && String(n.name || '') === 'List End');
  components = comps.length;
  if (comps.length !== 1) addViolation({ where: '01 规范页 List End' }, ['List End 组件数 ' + comps.length + ' ≠ 1']);
  const comp = comps[0];
  if (comp) {
    const reasons = [];
    const cb = bb(comp);
    if (Math.abs(cb.width - 240) > 1 || Math.abs(cb.height - 47) > 1) reasons.push('组件尺寸 ' + Math.round(cb.width) + '×' + Math.round(cb.height * 10) / 10 + '（应为 240×47）');
    const texts = (comp.children || []).filter((n) => n.type === 'TEXT' && isVisible(n));
    specTexts = texts.length;
    const text = texts.find((t) => String(t.characters || '') === '没有更多了');
    if (!text) {
      reasons.push('未找到文案「没有更多了」文本');
    } else {
      const b = bb(text);
      const relX = b.x - cb.x, relY = b.y - cb.y;
      if (Math.abs(text.fontSize - 11) > 0.1) reasons.push('规范文案字号 ' + text.fontSize + '（应为 11）');
      if (text.fontWeight !== 400) reasons.push('规范文案字重 ' + text.fontWeight + '（应为 400）');
      const lh = lineHeightPx(text);
      if (lh === null || Math.abs(lh - 15) > 0.2) reasons.push('规范文案行高 ' + (lh === null ? 'AUTO' : lh) + '（应为 15px）');
      if (text.textAlignHorizontal !== 'CENTER') reasons.push('规范文案需水平居中');
      if (text.textAlignVertical !== 'CENTER') reasons.push('规范文案需垂直居中');
      if (firstSolidVar(text) !== 'text-secondary') reasons.push('规范文案填充应为 text-secondary');
      const f = solidPaints(text, 'fills')[0];
      if (f && Math.abs((f.opacity === undefined ? 1 : f.opacity) - 1) > 0.01) reasons.push('规范文案不透明度应为 1');
      if (Math.abs(b.width - 192) > 1 || Math.abs(b.height - 15) > 1) reasons.push('规范文案尺寸 ' + Math.round(b.width) + '×' + Math.round(b.height * 10) / 10 + '（应为 192×15）');
      if (Math.abs(relX - 24) > 1) reasons.push('规范文案 x=' + Math.round(relX * 10) / 10 + '（应为 24）');
      if (Math.abs(relY - 16) > 1) reasons.push('规范文案 y=' + Math.round(relY * 10) / 10 + '（应为 16）');
      if (Math.abs(cx(b) - cx(cb)) > 1) reasons.push('规范文案水平未居中');
    }
    if (reasons.length) addViolation({ where: '01 规范页 List End', componentId: comp.id }, reasons);
  }
}

// 108 屏巡检
for (const page of pages) {
  const pname = String(page.name || '');
  if (pname.indexOf('01 ') === 0) continue;
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const top of (page.children || [])) {
    const nodes = [];
    const w = (n) => { nodes.push(n); for (const k of (n.children || [])) w(k); };
    w(top);
    for (const t of nodes.filter((n) => isVisible(n) && n.type === 'TEXT' && String(n.characters || '') === '没有更多了')) {
      screenTexts += 1;
      screenIds.add(top.id);
      const reasons = [];
      const b = bb(t);
      if (Math.abs(t.fontSize - 11) > 0.1) reasons.push('字号 ' + t.fontSize + '（应为 11）');
      if (t.fontWeight !== 400) reasons.push('字重 ' + t.fontWeight + '（应为 400）');
      const lh = lineHeightPx(t);
      if (lh === null || Math.abs(lh - 15) > 0.2) reasons.push('行高 ' + (lh === null ? 'AUTO' : lh) + '（应为 15px）');
      if (t.textAlignHorizontal !== 'CENTER') reasons.push('未水平居中');
      if (t.textAlignVertical !== 'CENTER') reasons.push('未垂直居中（旧 alignV=' + t.textAlignVertical + '，文字贴顶）');
      if (t.textAutoResize !== 'NONE') reasons.push('textAutoResize=' + t.textAutoResize + '（应为 NONE）');
      if (firstSolidVar(t) !== 'text-secondary') reasons.push('填充应为 text-secondary');
      const f = solidPaints(t, 'fills')[0];
      if (f && Math.abs((f.opacity === undefined ? 1 : f.opacity) - 1) > 0.01) reasons.push('不透明度应为 1');
      if (Math.abs(b.height - 47) > 1) reasons.push('盒高 ' + Math.round(b.height * 10) / 10 + '（应为 47 = 上下 16 + 行高 15）');
      if (b.width < 200) reasons.push('宽度 ' + Math.round(b.width) + ' 过窄（应撑满行宽）');
      if (reasons.length) addViolation({ where: pname + ' / ' + String(top.name || ''), nodeId: t.id }, reasons);
    }
  }
}
// C78：删除 9 个深色对照稿克隆后 108 屏，可见「没有更多了」15 处
if (screenTexts < 15) addViolation({ where: '108 屏' }, ['可见「没有更多了」文本 ' + screenTexts + ' 处（基线 ≥15）']);

return {
  pass: violations.length === 0,
  summary: {
    components,
    specTexts,
    screenTexts,
    screens: screenIds.size,
    violations: violations.length,
    reasons: reasonsCount,
    pass: violations.length === 0
  },
  violations
};
