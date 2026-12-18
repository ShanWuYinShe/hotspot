// ============================================================================
// audit-sheet-secondary-bindings.js —— 设计规范页弹层/次级按钮/Toast/Dock 表面绑定巡检（只读）
//
// 规则 sheet-secondary-bindings（C47；C50 扩展 Toast；C51 扩展 Navigation/Dock）：
//   与三端弹层/次级按钮/Toast 口径同源（C47/C50 查→改→验→立门禁）：
//   1) 01 规范页组件库存在 Sheet/Bottom，最大可见 SOLID 填充矩形必须绑定
//      surface-panel（= Web Dialog.Content / SheetShell bg-surface-panel、
//      鸿蒙 sheetBackground、Android ModalBottomSheet colors.panel）；
//   2) 存在 Button/secondary/{SM,MD,LG}，其背景矩形必须绑定 surface-primary
//      + 1px INSIDE SOLID 描边绑定 border-default（= Web button.svelte secondary /
//      鸿蒙 buttonSecondaryBackground + borderColor / Android colors.surface + border）；
//   3)（C50）存在 Toast，背景矩形必须绑定 surface-panel + 1px INSIDE SOLID 描边 border-default
//      （= Web ToastViewport bg-surface-panel/95、鸿蒙 NotificationBanner sheetBackground）；
//   4)（C51）存在 Navigation/Dock，背景矩形绑定 surface-island + border-default 1px INSIDE、r20/h60，
//      且含 14×3 r9999 accent-default 选中指示条（= Web/Android/鸿蒙悬浮 Dock 统一规格）。
//
// 实测基线（2026-12-19）：01 规范页 6 个组件（1 Sheet/Bottom + 3 Button/secondary + 1 Toast + 1 Navigation/Dock）全部符合（0 违规），作为防漂移锁上线。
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
let specPage = pages.find((p) => String(p.name || '').indexOf('01 ') === 0);
const violations = [];
let sheets = 0, secondaryButtons = 0, toasts = 0, docks = 0;

if (!specPage) {
  violations.push({ rule: 'sheet-secondary-bindings', reasons: ['缺少 01 设计规范页（未找到组件库）'] });
} else {
  await figma.setCurrentPageAsync(specPage);
  await specPage.loadAsync();
  const all = [];
  const walk = (n) => {
    all.push(n);
    for (const k of (n.children || [])) walk(k);
  };
  for (const c of (specPage.children || [])) walk(c);
  const components = all.filter((n) => n.type === 'COMPONENT');
  const compByName = {};
  for (const c of components) compByName[String(c.name || '')] = c;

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

  // 1) Sheet/Bottom
  const sheetComp = compByName['Sheet/Bottom'];
  if (!sheetComp) {
    violations.push({ rule: 'sheet-secondary-bindings', component: 'Sheet/Bottom', reasons: ['缺少组件 Sheet/Bottom'] });
  } else {
    sheets++;
    const bg = largestFillRect(sheetComp);
    if (!bg) {
      violations.push({ rule: 'sheet-secondary-bindings', component: 'Sheet/Bottom', reasons: ['未找到可见 SOLID 填充背景矩形'] });
    } else {
      const fills = (bg.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
      const vn = boundVarName(fills[0]);
      if (vn !== 'surface-panel') {
        violations.push({ rule: 'sheet-secondary-bindings', component: 'Sheet/Bottom', reasons: ['背景填充绑定 ' + vn + '（应为 surface-panel）'] });
      }
    }
  }

  // 1b) Toast（C50 扩展：浮层 Toast 表面与弹层同口径 surface-panel + border-default 1px INSIDE）
  const toastComp = compByName['Toast'];
  if (!toastComp) {
    violations.push({ rule: 'sheet-secondary-bindings', component: 'Toast', reasons: ['缺少组件 Toast'] });
  } else {
    toasts++;
    const bg = largestFillRect(toastComp);
    if (!bg) {
      violations.push({ rule: 'sheet-secondary-bindings', component: 'Toast', reasons: ['未找到可见 SOLID 填充背景矩形'] });
    } else {
      const reasons = [];
      const fills = (bg.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
      const fn = boundVarName(fills[0]);
      if (fn !== 'surface-panel') reasons.push('背景填充绑定 ' + fn + '（应为 surface-panel）');
      const strokes = (bg.strokes || []).filter((s) => s && s.visible !== false && s.type === 'SOLID');
      if (strokes.length !== 1) {
        reasons.push('描边数量 ' + strokes.length + '（应为 1 条 SOLID 描边）');
      } else {
        const sv = boundVarName(strokes[0]);
        if (sv !== 'border-default') reasons.push('描边绑定 ' + sv + '（应为 border-default）');
      }
      if (Math.abs(Number(bg.strokeWeight) - 1) > 0.01) reasons.push('描边宽度 ' + bg.strokeWeight + '（应为 1）');
      if (bg.strokeAlign !== 'INSIDE') reasons.push('描边对齐 ' + bg.strokeAlign + '（应为 INSIDE）');
      if (reasons.length) violations.push({ rule: 'sheet-secondary-bindings', component: 'Toast', reasons });
    }
  }

  // 1c) Navigation/Dock（C51：悬浮 Dock 表面 surface-island + border-default 1px INSIDE，r20 / h60 + 14×3 圆角选中指示条）
  const dockComp = compByName['Navigation/Dock'];
  if (!dockComp) {
    violations.push({ rule: 'sheet-secondary-bindings', component: 'Navigation/Dock', reasons: ['缺少组件 Navigation/Dock'] });
  } else {
    docks++;
    const bg = largestFillRect(dockComp);
    if (!bg) {
      violations.push({ rule: 'sheet-secondary-bindings', component: 'Navigation/Dock', reasons: ['未找到可见 SOLID 填充背景矩形'] });
    } else {
      const reasons = [];
      const fills = (bg.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
      const fn = boundVarName(fills[0]);
      if (fn !== 'surface-island') reasons.push('背景填充绑定 ' + fn + '（应为 surface-island）');
      const strokes = (bg.strokes || []).filter((s) => s && s.visible !== false && s.type === 'SOLID');
      if (strokes.length !== 1) {
        reasons.push('描边数量 ' + strokes.length + '（应为 1 条 SOLID 描边）');
      } else {
        const sv = boundVarName(strokes[0]);
        if (sv !== 'border-default') reasons.push('描边绑定 ' + sv + '（应为 border-default）');
      }
      if (Math.abs(Number(bg.strokeWeight) - 1) > 0.01) reasons.push('描边宽度 ' + bg.strokeWeight + '（应为 1）');
      if (bg.strokeAlign !== 'INSIDE') reasons.push('描边对齐 ' + bg.strokeAlign + '（应为 INSIDE）');
      if (typeof bg.cornerRadius !== 'number' || Math.abs(bg.cornerRadius - 20) > 0.6) reasons.push('圆角 ' + bg.cornerRadius + '（应为 20）');
      const b = bg.absoluteBoundingBox;
      if (!b || Math.abs(b.height - 60) > 0.6) reasons.push('高度 ' + (b ? b.height : 'n/a') + '（应为 60）');
      const stack = [...(dockComp.children || [])];
      let indicator = null;
      while (stack.length) {
        const n = stack.pop();
        if (n.visible !== false && n.type === 'RECTANGLE' && n.id !== bg.id) {
          const ib = n.absoluteBoundingBox;
          if (ib && Math.abs(ib.width - 14) <= 1 && Math.abs(ib.height - 3) <= 0.6) {
            const ifills = (n.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
            if (ifills.length && boundVarName(ifills[0]) === 'accent-default') { indicator = n; break; }
          }
        }
        for (const k of (n.children || [])) stack.push(k);
      }
      if (!indicator) reasons.push('缺少 14×3 accent-default 选中指示条');
      if (reasons.length) violations.push({ rule: 'sheet-secondary-bindings', component: 'Navigation/Dock', reasons });
    }
  }

  // 2) Button/secondary/{SM,MD,LG}
  for (const size of ['SM', 'MD', 'LG']) {
    const name = 'Button/secondary/' + size;
    const comp = compByName[name];
    if (!comp) {
      violations.push({ rule: 'sheet-secondary-bindings', component: name, reasons: ['缺少组件 ' + name] });
      continue;
    }
    secondaryButtons++;
    const bg = largestFillRect(comp);
    if (!bg) {
      violations.push({ rule: 'sheet-secondary-bindings', component: name, reasons: ['未找到背景矩形'] });
      continue;
    }
    const reasons = [];
    const fills = (bg.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
    const fn = boundVarName(fills[0]);
    if (fn !== 'surface-primary') reasons.push('填充绑定 ' + fn + '（应为 surface-primary）');
    const strokes = (bg.strokes || []).filter((s) => s && s.visible !== false && s.type === 'SOLID');
    if (strokes.length !== 1) {
      reasons.push('描边数量 ' + strokes.length + '（应为 1 条 SOLID 描边）');
    } else {
      const sv = boundVarName(strokes[0]);
      if (sv !== 'border-default') reasons.push('描边绑定 ' + sv + '（应为 border-default）');
    }
    if (Math.abs(Number(bg.strokeWeight) - 1) > 0.01) reasons.push('描边宽度 ' + bg.strokeWeight + '（应为 1）');
    if (bg.strokeAlign !== 'INSIDE') reasons.push('描边对齐 ' + bg.strokeAlign + '（应为 INSIDE）');
    if (reasons.length) violations.push({ rule: 'sheet-secondary-bindings', component: name, reasons });
  }

  if (sheets !== 1) violations.push({ rule: 'sheet-secondary-bindings', reasons: ['Sheet/Bottom 组件数 ' + sheets + ' ≠ 1'] });
  if (secondaryButtons !== 3) violations.push({ rule: 'sheet-secondary-bindings', reasons: ['Button/secondary 组件数 ' + secondaryButtons + ' ≠ 3'] });
  if (toasts !== 1) violations.push({ rule: 'sheet-secondary-bindings', reasons: ['Toast 组件数 ' + toasts + ' ≠ 1'] });
  if (docks !== 1) violations.push({ rule: 'sheet-secondary-bindings', reasons: ['Navigation/Dock 组件数 ' + docks + ' ≠ 1'] });
}

return {
  pass: violations.length === 0,
  summary: { components: sheets + secondaryButtons + toasts + docks, sheets, secondaryButtons, toasts, docks, violations: violations.length, pass: violations.length === 0 },
  violations,
};
