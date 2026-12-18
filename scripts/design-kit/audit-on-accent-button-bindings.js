// ============================================================================
// audit-on-accent-button-bindings.js —— 设计规范页实底主/危险按钮文字绑定巡检（只读）
//
// 规则 on-accent-button-bindings（C53）：
//   与三端 danger/primary 实底文字契约同源（C53 查→改→验→立门禁）：
//   1) Button/primary/{SM,MD,LG}：背景 bound accent-default + 文案 TEXT bound text-on-accent；
//   2) Button/danger/{SM,MD,LG}：背景 bound status-danger + 文案 TEXT bound text-on-accent
//      （= Web button.svelte danger text-text-on-accent / Android SystemButton DANGER colors.textOnAccent /
//       鸿蒙 SystemButton danger palette.accentText；暗色主题 text-on-accent 翻转为深字，压亮 danger ≥6.95:1，
//       替代此前鸿蒙硬编码白字的 2.10–2.77:1）。
//
// 实测基线（2026-12-19）：01 规范页 6 个组件（3 primary + 3 danger）均已 canonical（0 违规），
// 作为防回退锁上线（零基线 = 回归锁，不是修复）。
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
let primaryButtons = 0;
let dangerButtons = 0;

if (!specPage) {
  violations.push({ rule: 'on-accent-button-bindings', reasons: ['缺少 01 设计规范页（未找到组件库）'] });
} else {
  await figma.setCurrentPageAsync(specPage);
  await specPage.loadAsync();
  const all = [];
  const walk = (n) => { all.push(n); for (const k of (n.children || [])) walk(k); };
  for (const c of (specPage.children || [])) walk(c);
  const compByName = {};
  for (const n of all) if (n.type === 'COMPONENT') compByName[String(n.name || '')] = n;

  const EXPECTED = [
    { group: 'primary', bg: 'accent-default' },
    { group: 'danger', bg: 'status-danger' }
  ];
  for (const exp of EXPECTED) {
    for (const size of ['SM', 'MD', 'LG']) {
      const name = 'Button/' + exp.group + '/' + size;
      const comp = compByName[name];
      if (!comp) {
        violations.push({ rule: 'on-accent-button-bindings', component: name, reasons: ['缺少组件 ' + name] });
        continue;
      }
      if (exp.group === 'primary') primaryButtons++; else dangerButtons++;
      const rect = (comp.children || []).find((n) => n.type === 'RECTANGLE' && n.visible !== false);
      const txt = (comp.children || []).find((n) => n.type === 'TEXT' && n.visible !== false);
      const reasons = [];
      if (!rect) {
        reasons.push('未找到背景矩形');
      } else {
        const fills = (rect.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
        const fn = fills.length ? boundVarName(fills[0]) : null;
        if (fn !== exp.bg) reasons.push('背景填充绑定 ' + fn + '（应为 ' + exp.bg + '）');
      }
      if (!txt) {
        reasons.push('未找到文案 TEXT');
      } else {
        const tfills = (txt.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
        const tn = tfills.length ? boundVarName(tfills[0]) : null;
        if (tn !== 'text-on-accent') reasons.push('文案填充绑定 ' + tn + '（应为 text-on-accent）');
      }
      if (reasons.length) violations.push({ rule: 'on-accent-button-bindings', component: name, reasons });
    }
  }

  if (primaryButtons !== 3) violations.push({ rule: 'on-accent-button-bindings', reasons: ['Button/primary 组件数 ' + primaryButtons + ' ≠ 3'] });
  if (dangerButtons !== 3) violations.push({ rule: 'on-accent-button-bindings', reasons: ['Button/danger 组件数 ' + dangerButtons + ' ≠ 3'] });
}

return {
  pass: violations.length === 0,
  summary: { components: primaryButtons + dangerButtons, primaryButtons, dangerButtons, violations: violations.length, pass: violations.length === 0 },
  violations
};
