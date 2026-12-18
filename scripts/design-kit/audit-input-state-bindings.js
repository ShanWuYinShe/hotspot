// ============================================================================
// audit-input-state-bindings.js —— 设计规范页输入框四态表面/描边绑定巡检（只读）
//
// 规则 input-state-bindings（C52）：
//   与三端输入框契约同源（Web .input-surface / 鸿蒙 SystemInput / Android SystemInput）：
//   1) Input/default   背景 bound field-bg         + 1px INSIDE SOLID 描边 bound field-border；
//   2) Input/focus     背景 bound field-bg         + 2px INSIDE SOLID 描边 bound accent-default
//      （Web 1px 边 + 1px 同色内缘 / 鸿蒙 HAIRLINE→STRONG 2vp / Android 2dp 单层边界的 2px 视觉等效）；
//   3) Input/error     背景 bound field-bg         + 2px INSIDE SOLID 描边 bound status-danger；
//   4) Input/disabled  背景 bound field-bg-disabled + 1px INSIDE SOLID 描边 bound border-subtle
//      （Web .input-surface:disabled 底 field-bg-disabled 不叠 opacity、Android fieldBgDisabled + borderSubtle）；
//   四态统一 r16 / h43 / w220。
//
// 实测基线（2026-12-19）：01 规范页 4 个 Input/* 组件；C52 修复前 3 条违规
// （disabled 填 field-bg、focus/error 描边 1px）→ 修复后 0 违规，作为防漂移锁上线。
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
let inputs = 0;

if (!specPage) {
  violations.push({ rule: 'input-state-bindings', reasons: ['缺少 01 设计规范页（未找到组件库）'] });
} else {
  await figma.setCurrentPageAsync(specPage);
  await specPage.loadAsync();
  const all = [];
  const walk = (n) => { all.push(n); for (const k of (n.children || [])) walk(k); };
  for (const c of (specPage.children || [])) walk(c);
  const compByName = {};
  for (const n of all) if (n.type === 'COMPONENT') compByName[String(n.name || '')] = n;

  const largestFillRect = (comp) => {
    const stack = [...(comp.children || [])];
    let best = null;
    let bestArea = -1;
    while (stack.length) {
      const n = stack.pop();
      if (n.visible !== false && n.type === 'RECTANGLE') {
        const fills = (n.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
        const b = n.absoluteBoundingBox;
        if (fills.length && b) {
          const area = b.width * b.height;
          if (area > bestArea) { bestArea = area; best = n; }
        }
      }
      for (const k of (n.children || [])) stack.push(k);
    }
    return best;
  };

  const EXPECTED = [
    { name: 'Input/default', fill: 'field-bg', stroke: 'field-border', strokeWeight: 1 },
    { name: 'Input/focus', fill: 'field-bg', stroke: 'accent-default', strokeWeight: 2 },
    { name: 'Input/error', fill: 'field-bg', stroke: 'status-danger', strokeWeight: 2 },
    { name: 'Input/disabled', fill: 'field-bg-disabled', stroke: 'border-subtle', strokeWeight: 1 }
  ];

  for (const exp of EXPECTED) {
    const comp = compByName[exp.name];
    if (!comp) {
      violations.push({ rule: 'input-state-bindings', component: exp.name, reasons: ['缺少组件 ' + exp.name] });
      continue;
    }
    inputs++;
    const bg = largestFillRect(comp);
    if (!bg) {
      violations.push({ rule: 'input-state-bindings', component: exp.name, reasons: ['未找到可见 SOLID 填充背景矩形'] });
      continue;
    }
    const reasons = [];
    const fills = (bg.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
    const fn = boundVarName(fills[0]);
    if (fn !== exp.fill) reasons.push('背景填充绑定 ' + fn + '（应为 ' + exp.fill + '）');
    const strokes = (bg.strokes || []).filter((s) => s && s.visible !== false && s.type === 'SOLID');
    if (strokes.length !== 1) {
      reasons.push('描边数量 ' + strokes.length + '（应为 1 条 SOLID 描边）');
    } else {
      const sv = boundVarName(strokes[0]);
      if (sv !== exp.stroke) reasons.push('描边绑定 ' + sv + '（应为 ' + exp.stroke + '）');
    }
    if (Math.abs(Number(bg.strokeWeight) - exp.strokeWeight) > 0.01) {
      reasons.push('描边宽度 ' + bg.strokeWeight + '（应为 ' + exp.strokeWeight + '）');
    }
    if (bg.strokeAlign !== 'INSIDE') reasons.push('描边对齐 ' + bg.strokeAlign + '（应为 INSIDE）');
    if (typeof bg.cornerRadius !== 'number' || Math.abs(bg.cornerRadius - 16) > 0.6) reasons.push('圆角 ' + bg.cornerRadius + '（应为 16）');
    const b = bg.absoluteBoundingBox;
    if (!b || Math.abs(b.height - 43) > 0.6) reasons.push('高度 ' + (b ? b.height : 'n/a') + '（应为 43）');
    if (!b || Math.abs(b.width - 220) > 0.6) reasons.push('宽度 ' + (b ? b.width : 'n/a') + '（应为 220）');
    if (reasons.length) violations.push({ rule: 'input-state-bindings', component: exp.name, reasons });
  }

  if (inputs !== EXPECTED.length) {
    violations.push({ rule: 'input-state-bindings', reasons: ['Input/* 组件数 ' + inputs + ' ≠ ' + EXPECTED.length] });
  }
}

return {
  pass: violations.length === 0,
  summary: { components: inputs, inputs, violations: violations.length, pass: violations.length === 0 },
  violations
};
