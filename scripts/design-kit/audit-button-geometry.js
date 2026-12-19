// ============================================================================
// audit-button-geometry.js —— 01 规范页 Button 15 组件尺寸/字号/胶囊几何巡检（只读）
//
// 规则 button-geometry-bindings（C68）：
//   - 15 个 Button/{primary,secondary,soft,ghost,danger}/{SM,MD,LG}：
//     130×32/42/48、胶囊圆角（≥ 高/2）、文案字号 12/14/14、字重 ≥500、
//     水平/垂直居中（C53/C54 已锁底色/文案变量绑定，本门禁只锁几何与排版）。
// ============================================================================
const TONES = ['primary', 'secondary', 'soft', 'ghost', 'danger'];
const SIZES = { SM: { h: 32, fs: 12 }, MD: { h: 42, fs: 14 }, LG: { h: 48, fs: 14 } };
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const specPage = pages.find((p) => String(p.name || '').indexOf('01 ') === 0);
const violations = [];
let reasonsCount = 0;
let components = 0, checked = 0;
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'button-geometry-bindings', ...payload, reasons });
  reasonsCount += reasons.length;
};
const bb = (n) => n.absoluteBoundingBox;
const cx = (b) => b.x + b.width / 2;
const cy = (b) => b.y + b.height / 2;
const isVisible = (n) => n.visible !== false;

if (!specPage) {
  addViolation({ where: '01 规范页' }, ['缺少 01 设计规范页']);
} else {
  await figma.setCurrentPageAsync(specPage);
  await specPage.loadAsync();
  const all = [];
  const walk = (n) => { all.push(n); for (const k of (n.children || [])) walk(k); };
  for (const c of (specPage.children || [])) walk(c);
  const comps = all.filter((n) => n.type === 'COMPONENT' && /^Button\/(primary|secondary|soft|ghost|danger)\/(SM|MD|LG)$/.test(String(n.name || '')));
  components = comps.length;
  if (comps.length !== 15) addViolation({ where: '01 规范页 Button' }, ['Button 组件数 ' + comps.length + ' ≠ 15']);
  for (const tone of TONES) {
    for (const sz of ['SM', 'MD', 'LG']) {
      const name = 'Button/' + tone + '/' + sz;
      const exp = SIZES[sz];
      const comp = comps.find((c) => String(c.name) === name);
      if (!comp) { addViolation({ where: name }, ['缺少组件 ' + name]); continue; }
      checked += 1;
      const reasons = [];
      const cb = bb(comp);
      if (Math.abs(cb.width - 130) > 1) reasons.push('组件宽 ' + Math.round(cb.width * 10) / 10 + '（应为 130）');
      if (Math.abs(cb.height - exp.h) > 0.6) reasons.push('组件高 ' + Math.round(cb.height * 10) / 10 + '（应为 ' + exp.h + '）');
      const kids = (comp.children || []).filter((n) => isVisible(n) && bb(n));
      const rect = kids.find((n) => n.type === 'RECTANGLE');
      if (!rect) {
        reasons.push('缺少按钮底矩形');
      } else {
        const rb = bb(rect);
        if (Math.abs(rb.width - 130) > 1 || Math.abs(rb.height - exp.h) > 0.6) reasons.push('底矩形尺寸 ' + Math.round(rb.width) + '×' + Math.round(rb.height * 10) / 10 + '（应为 130×' + exp.h + '）');
        if (typeof rect.cornerRadius !== 'number' || rect.cornerRadius < exp.h / 2 - 0.6) reasons.push('底矩形圆角 ' + (rect.cornerRadius === undefined ? '缺失' : rect.cornerRadius) + '（应为胶囊 ≥ ' + (exp.h / 2) + '）');
      }
      const text = kids.find((n) => n.type === 'TEXT');
      if (!text) {
        reasons.push('缺少文案文本');
      } else {
        const tb = bb(text);
        if (!String(text.characters || '').trim()) reasons.push('文案为空');
        if (Math.abs(text.fontSize - exp.fs) > 0.1) reasons.push('字号 ' + text.fontSize + '（应为 ' + exp.fs + '）');
        if (!(text.fontWeight >= 500)) reasons.push('字重 ' + text.fontWeight + '（应 ≥500）');
        if (text.textAlignHorizontal !== 'CENTER') reasons.push('文案需水平居中（alignH=' + text.textAlignHorizontal + '）');
        if (Math.abs(cx(tb) - cx(cb)) > 1.5) reasons.push('文案水平未居中（偏移 ' + Math.round((cx(tb) - cx(cb)) * 10) / 10 + 'px）');
        if (Math.abs(cy(tb) - cy(cb)) > 1.5) reasons.push('文案垂直未居中（偏移 ' + Math.round((cy(tb) - cy(cb)) * 10) / 10 + 'px）');
      }
      if (reasons.length) addViolation({ where: name, componentId: comp.id }, reasons);
    }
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
