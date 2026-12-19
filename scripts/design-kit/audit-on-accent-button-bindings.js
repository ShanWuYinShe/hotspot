// ============================================================================
// audit-on-accent-button-bindings.js —— 设计规范页按钮族底色/文案绑定巡检（只读）
//
// 规则 on-accent-button-bindings（C53；C54 扩展至全 5 变体 × 3 尺寸 = 15 组件）：
//   与三端 SystemButton / ui/button 变体契约同源（C53/C54 查→改→验→立门禁）：
//   1) Button/primary/{SM,MD,LG}：背景 bound accent-default + 文案 TEXT bound text-on-accent；
//   2) Button/danger/{SM,MD,LG}：背景 bound status-danger + 文案 TEXT bound text-on-accent
//      （= Web button.svelte danger text-text-on-accent / Android SystemButton DANGER colors.textOnAccent /
//       鸿蒙 SystemButton danger palette.accentText；暗色主题 text-on-accent 翻转为深字，压亮 danger ≥6.95:1）；
//   3) Button/secondary/{SM,MD,LG}：背景 bound surface-primary + 文案 bound text-primary；
//   4) Button/soft/{SM,MD,LG}：背景 bound surface-subtle + 文案 bound text-primary；
//   5) Button/ghost/{SM,MD,LG}：背景无 SOLID 填充 + 文案 bound text-primary
//      （= Web button.svelte ghost text-text-primary / 鸿蒙 SystemButton ghost p.textPrimary /
//       Android SystemButton GHOST colors.textPrimary；C54 修复 Figma 原绑 text-secondary）。
//
// 实测基线（2026-12-19）：C53 时 6 个实底组件 canonical（0 违规）；C54 扩展后红基线 3 条
// （Button/ghost/{SM,MD,LG} 文案绑 text-secondary）→ 修复后 0 违规（15 组件）。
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
const counts = { primary: 0, secondary: 0, soft: 0, ghost: 0, danger: 0 };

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
    { group: 'primary', bg: 'accent-default', text: 'text-on-accent' },
    { group: 'secondary', bg: 'surface-primary', text: 'text-primary' },
    { group: 'soft', bg: 'surface-subtle', text: 'text-primary' },
    { group: 'ghost', bg: null, text: 'text-primary' },
    { group: 'danger', bg: 'status-danger', text: 'text-on-accent' }
  ];
  for (const exp of EXPECTED) {
    for (const size of ['SM', 'MD', 'LG']) {
      const name = 'Button/' + exp.group + '/' + size;
      const comp = compByName[name];
      if (!comp) {
        violations.push({ rule: 'on-accent-button-bindings', component: name, reasons: ['缺少组件 ' + name] });
        continue;
      }
      counts[exp.group]++;
      const rects = (comp.children || []).filter((n) => n.type === 'RECTANGLE' && n.visible !== false);
      const filledRect = rects.find((n) => (n.fills || []).some((f) => f && f.visible !== false && f.type === 'SOLID'));
      const txt = (comp.children || []).find((n) => n.type === 'TEXT' && n.visible !== false);
      const reasons = [];
      if (exp.bg === null) {
        if (filledRect) {
          const fills = (filledRect.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
          reasons.push('背景应无 SOLID 填充（实际绑定 ' + boundVarName(fills[0]) + '）');
        }
      } else if (!filledRect) {
        reasons.push('未找到 SOLID 填充背景矩形（应为 ' + exp.bg + '）');
      } else {
        const fills = (filledRect.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
        const fn = boundVarName(fills[0]);
        if (fn !== exp.bg) reasons.push('背景填充绑定 ' + fn + '（应为 ' + exp.bg + '）');
      }
      if (!txt) {
        reasons.push('未找到文案 TEXT');
      } else {
        const tfills = (txt.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
        const tn = tfills.length ? boundVarName(tfills[0]) : null;
        if (tn !== exp.text) reasons.push('文案填充绑定 ' + tn + '（应为 ' + exp.text + '）');
      }
      if (reasons.length) violations.push({ rule: 'on-accent-button-bindings', component: name, reasons });
    }
  }

  for (const grp of Object.keys(counts)) {
    if (counts[grp] !== 3) violations.push({ rule: 'on-accent-button-bindings', reasons: ['Button/' + grp + ' 组件数 ' + counts[grp] + ' ≠ 3'] });
  }
}

const totalComponents = Object.values(counts).reduce((a, b) => a + b, 0);
return {
  pass: violations.length === 0,
  summary: {
    components: totalComponents,
    primaryButtons: counts.primary,
    secondaryButtons: counts.secondary,
    softButtons: counts.soft,
    ghostButtons: counts.ghost,
    dangerButtons: counts.danger,
    violations: violations.length,
    pass: violations.length === 0
  },
  violations
};
