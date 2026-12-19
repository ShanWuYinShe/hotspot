// ============================================================================
// audit-error-state-bindings.js —— 01 规范页 Error State 规范组件巡检（只读）
//
// 规则 error-state-bindings（C64）：
//   - 组件 240×226，内边距横 24 / 纵 32：64 r20 status-danger-bg 图标砖 @(88,32)；
//   - 砖内 32×32 警示线框图标（stroke text-status-danger-on-soft, 1.5 ROUND，居中）；
//   - 标题「加载失败」12px Medium(≥500) text-primary 行高 17 @(24,108) 水平居中；
//   - 描述「请检查网络后重试」12px Regular(400) text-secondary 行高 17 @(24,129) 水平居中；
//   - 次按钮 130×32 r999 surface-primary + 1px INSIDE border-default @(55,162)，文案「重试」
//     12px Medium(≥500) text-primary 居中，底边距 32（226-(162+32)）。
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
const paintHasVar = (n, key, name) => solidPaints(n, key).some((p) => boundVar(p) === name);
const isVisible = (n) => n.visible !== false;
const bb = (n) => n.absoluteBoundingBox;
const cx = (b) => b.x + b.width / 2;
const cy = (b) => b.y + b.height / 2;

const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const specPage = pages.find((p) => String(p.name || '').indexOf('01 ') === 0);
const violations = [];
let reasonsCount = 0;
let components = 0, tiles = 0, icons = 0, buttons = 0;
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'error-state-bindings', ...payload, reasons });
  reasonsCount += reasons.length;
};

if (!specPage) {
  addViolation({ where: '01 规范页' }, ['缺少 01 设计规范页']);
} else {
  await figma.setCurrentPageAsync(specPage);
  await specPage.loadAsync();
  const all = [];
  const walk = (n) => { all.push(n); for (const k of (n.children || [])) walk(k); };
  for (const c of (specPage.children || [])) walk(c);
  const comps = all.filter((n) => n.type === 'COMPONENT' && String(n.name || '') === 'Error State');
  components = comps.length;
  if (comps.length !== 1) addViolation({ where: '01 规范页 Error State' }, ['Error State 组件数 ' + comps.length + ' ≠ 1']);
  const comp = comps[0];
  if (comp) {
    const cb = bb(comp);
    const nodes = [];
    const wc = (n) => { nodes.push(n); for (const k of (n.children || [])) wc(k); };
    wc(comp);
    const reasons = [];
    if (Math.abs(cb.width - 240) > 1 || Math.abs(cb.height - 226) > 1) reasons.push('组件尺寸 ' + Math.round(cb.width) + '×' + Math.round(cb.height) + '（应为 240×226）');
    const children = nodes.filter((n) => n !== comp && isVisible(n) && bb(n));
    const tile = children.find((n) => (n.type === 'FRAME' || n.type === 'RECTANGLE') && Math.abs(bb(n).width - 64) <= 0.6 && Math.abs(bb(n).height - 64) <= 0.6 && typeof n.cornerRadius === 'number' && Math.abs(n.cornerRadius - 20) <= 0.6 && firstSolidVar(n) === 'status-danger-bg');
    let tb = null;
    if (!tile) {
      reasons.push('未找到 64×64 r20 status-danger-bg 危险软底砖');
    } else {
      tiles = 1;
      tb = bb(tile);
      const relX = tb.x - cb.x, relY = tb.y - cb.y;
      if (Math.abs(relX - 88) > 1) reasons.push('图标砖 x=' + Math.round(relX * 10) / 10 + '（应为 88 居中）');
      if (Math.abs(relY - 32) > 1) reasons.push('图标砖 y=' + Math.round(relY * 10) / 10 + '（应为 32 上边距）');
      if (solidPaints(tile, 'strokes').length) reasons.push('图标砖不应有描边');
    }
    const iconVectors = tb ? children.filter((n) => n.type === 'VECTOR' && paintHasVar(n, 'strokes', 'text-status-danger-on-soft') && bb(n) && bb(n).x >= tb.x - 1 && bb(n).x + bb(n).width <= tb.x + tb.width + 1 && bb(n).y >= tb.y - 1 && bb(n).y + bb(n).height <= tb.y + tb.height + 1) : [];
    if (!iconVectors.length) {
      reasons.push('图标砖内缺少 stroke=text-status-danger-on-soft 的警示线框图标');
    } else {
      icons = iconVectors.length;
      const parent = iconVectors[0].parent;
      const pb = parent && parent.type === 'FRAME' && bb(parent) ? bb(parent) : null;
      if (pb) {
        if (Math.abs(pb.width - 32) > 1 || Math.abs(pb.height - 32) > 1) reasons.push('图标容器尺寸 ' + Math.round(pb.width) + '×' + Math.round(pb.height) + '（应为 32×32）');
        if (tb && (Math.abs(cx(pb) - cx(tb)) > 1.5 || Math.abs(cy(pb) - cy(tb)) > 1.5)) reasons.push('图标未居中于图标砖');
      } else {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const v of iconVectors) { const b = bb(v); minX = Math.min(minX, b.x); minY = Math.min(minY, b.y); maxX = Math.max(maxX, b.x + b.width); maxY = Math.max(maxY, b.y + b.height); }
        if (tb && (Math.abs((minX + maxX) / 2 - cx(tb)) > 2 || Math.abs((minY + maxY) / 2 - cy(tb)) > 2)) reasons.push('图标未居中于图标砖');
      }
      for (const v of iconVectors) {
        if (Math.abs((v.strokeWeight || 0) - 1.5) > 0.1) reasons.push('警示图标线宽 ' + v.strokeWeight + '（应为 1.5）');
        break;
      }
      const hasExclamation = iconVectors.some((v) => { const b = bb(v); return b.width <= 1.5 && b.height >= 3; });
      if (!hasExclamation) reasons.push('警示图标缺少竖线笔划（疑似非 TriangleAlert）');
    }
    const texts = children.filter((n) => n.type === 'TEXT');
    const title = texts.find((t) => String(t.characters || '') === '加载失败');
    const desc = texts.find((t) => String(t.characters || '') === '请检查网络后重试');
    const retryLabel = texts.find((t) => String(t.characters || '') === '重试');
    const checkText = (label, t, expectFs, expectFw, expectLh, expectRelY, expectH) => {
      if (!t) { reasons.push('未找到' + label + '文本'); return; }
      const b = bb(t);
      const relY = b.y - cb.y;
      if (Math.abs(t.fontSize - expectFs) > 0.1) reasons.push(label + '字号 ' + t.fontSize + '（应为 ' + expectFs + '）');
      if (expectFw === 500 ? !(t.fontWeight >= 500) : t.fontWeight !== expectFw) reasons.push(label + '字重 ' + t.fontWeight + '（应为 ' + (expectFw === 500 ? '≥500' : expectFw) + '）');
      const lh = t.lineHeight && t.lineHeight.unit === 'PIXELS' ? t.lineHeight.value : null;
      if (expectLh && (lh === null || Math.abs(lh - expectLh) > 0.5)) reasons.push(label + '行高 ' + (lh === null ? 'AUTO' : lh) + '（应为 ' + expectLh + 'px）');
      if (Math.abs(cx(b) - cx(cb)) > 1.5) reasons.push(label + '水平未居中（偏移 ' + Math.round((cx(b) - cx(cb)) * 10) / 10 + 'px）');
      if (Math.abs(relY - expectRelY) > 1) reasons.push(label + ' y=' + Math.round(relY * 10) / 10 + '（应为 ' + expectRelY + '）');
      if (Math.abs(b.height - expectH) > 1) reasons.push(label + '高度 ' + Math.round(b.height * 10) / 10 + '（应为 ' + expectH + '）');
    };
    checkText('标题', title, 12, 500, 17, 108, 17);
    checkText('描述', desc, 12, 400, 17, 129, 17);
    if (title && firstSolidVar(title) !== 'text-primary') reasons.push('标题填充应为 text-primary');
    if (desc && firstSolidVar(desc) !== 'text-secondary') reasons.push('描述填充应为 text-secondary');
    const button = children.find((n) => (n.type === 'RECTANGLE' || n.type === 'FRAME') && Math.abs(bb(n).width - 130) <= 0.8 && Math.abs(bb(n).height - 32) <= 0.8 && typeof n.cornerRadius === 'number' && n.cornerRadius >= 16 && firstSolidVar(n) === 'surface-primary' && paintHasVar(n, 'strokes', 'border-default'));
    if (!button) {
      reasons.push('未找到 130×32 r999 surface-primary + border-default 重试按钮底');
    } else {
      buttons = 1;
      const btn = bb(button);
      const relX = btn.x - cb.x, relY = btn.y - cb.y;
      if (Math.abs(relX - 55) > 1) reasons.push('重试按钮 x=' + Math.round(relX * 10) / 10 + '（应为 55 居中）');
      if (Math.abs(relY - 162) > 1) reasons.push('重试按钮 y=' + Math.round(relY * 10) / 10 + '（应为 162）');
      const bottomPad = (cb.y + cb.height) - (btn.y + btn.height);
      if (Math.abs(bottomPad - 32) > 1) reasons.push('底边距 ' + Math.round(bottomPad * 10) / 10 + '（应为 32）');
      if (!retryLabel) {
        reasons.push('未找到重试按钮文案「重试」');
      } else {
        if (firstSolidVar(retryLabel) !== 'text-primary') reasons.push('重试文案填充应为 text-primary');
        if (Math.abs(retryLabel.fontSize - 12) > 0.1) reasons.push('重试文案字号 ' + retryLabel.fontSize + '（应为 12）');
        if (retryLabel.fontWeight < 500) reasons.push('重试文案字重 ' + retryLabel.fontWeight + '（应为 ≥500）');
        const lb = bb(retryLabel);
        if (Math.abs(cx(lb) - cx(btn)) > 1.5) reasons.push('重试文案水平未居中于按钮');
        if (Math.abs((lb.y - btn.y) - 9) > 2) reasons.push('重试文案垂直位置 y=' + Math.round((lb.y - btn.y) * 10) / 10 + '（应约 9）');
      }
    }
    if (reasons.length) addViolation({ where: '01 规范页 Error State', componentId: comp.id }, reasons);
  }
}

return {
  pass: violations.length === 0,
  summary: {
    components,
    tiles,
    icons,
    buttons,
    violations: violations.length,
    reasons: reasonsCount,
    pass: violations.length === 0
  },
  violations
};
