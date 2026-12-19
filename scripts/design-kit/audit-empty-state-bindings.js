// ============================================================================
// audit-empty-state-bindings.js —— 01 规范页 Empty State 规范组件巡检（只读）
//
// 规则 empty-state-bindings（C60）：
//   对齐 design-system §21.7 / 旧变更日志已定口径与 Android/Harmony/Web（C60 统一）：
//   - 组件 240×182，内边距横 24 / 纵 32，间距 12（砖→标题）/ 4（标题→描述）；
//   - 图标砖 64×64 r20（surface-subtle，无描边/无投影），内含 32 线框 Inbox 图标
//     （stroke text-secondary，居中）；
//   - 标题「暂无内容」14px Medium(500) text-primary 行高 21，水平居中；
//   - 描述「换个筛选条件试试」12px Regular(400) text-secondary 行高 17，水平居中；
//   - 底边距 32（182 - (133+17)）。
//
// 实测基线（2026-12-19）：C60 修复前旧版 60 accent-soft 圆 + 无图标 + 14/11 描述 + 140 高
// （1 组件多原因）→ 修复后 0。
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
let components = 0;
let tiles = 0;
let icons = 0;
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'empty-state-bindings', ...payload, reasons });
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
  const comps = all.filter((n) => n.type === 'COMPONENT' && String(n.name || '') === 'Empty State');
  components = comps.length;
  if (comps.length !== 1) addViolation({ where: '01 规范页 Empty State' }, ['Empty State 组件数 ' + comps.length + ' ≠ 1']);
  const comp = comps[0];
  if (comp) {
    const cb = bb(comp);
    const nodes = [];
    const wc = (n) => { nodes.push(n); for (const k of (n.children || [])) wc(k); };
    wc(comp);
    const reasons = [];
    if (Math.abs(cb.width - 240) > 1 || Math.abs(cb.height - 182) > 1) reasons.push('组件尺寸 ' + Math.round(cb.width) + '×' + Math.round(cb.height) + '（应为 240×182）');
    const children = nodes.filter((n) => n !== comp && isVisible(n) && bb(n));
    const tile = children.find((n) => (n.type === 'FRAME' || n.type === 'RECTANGLE') && Math.abs(bb(n).width - 64) <= 0.6 && Math.abs(bb(n).height - 64) <= 0.6 && typeof n.cornerRadius === 'number' && Math.abs(n.cornerRadius - 20) <= 0.6 && firstSolidVar(n) === 'surface-subtle');
    let tb = null;
    if (!tile) {
      reasons.push('未找到 64×64 r20 surface-subtle 图标砖');
    } else {
      tiles = 1;
      tb = bb(tile);
      const relX = tb.x - cb.x, relY = tb.y - cb.y;
      if (Math.abs(relX - 88) > 1) reasons.push('图标砖 x=' + Math.round(relX * 10) / 10 + '（应为 88 居中）');
      if (Math.abs(relY - 32) > 1) reasons.push('图标砖 y=' + Math.round(relY * 10) / 10 + '（应为 32 上边距）');
      if (solidPaints(tile, 'strokes').length) reasons.push('图标砖不应有描边');
    }
    // 图标：图标砖内 stroke 绑定 text-secondary 的 VECTOR；框/并集尺寸与居中
    const iconVectors = tb ? children.filter((n) => n.type === 'VECTOR' && paintHasVar(n, 'strokes', 'text-secondary') && bb(n) && bb(n).x >= tb.x - 1 && bb(n).x + bb(n).width <= tb.x + tb.width + 1 && bb(n).y >= tb.y - 1 && bb(n).y + bb(n).height <= tb.y + tb.height + 1) : [];
    if (!iconVectors.length) {
      reasons.push('图标砖内缺少 text-secondary 线框图标（32px Inbox）');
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
        const iw = maxX - minX, ih = maxY - minY;
        if (iw < 20 || iw > 34 || ih < 18 || ih > 34) reasons.push('图标墨迹尺寸异常 ' + Math.round(iw) + '×' + Math.round(ih));
        if (tb && (Math.abs((minX + maxX) / 2 - cx(tb)) > 2 || Math.abs((minY + maxY) / 2 - cy(tb)) > 2)) reasons.push('图标未居中于图标砖');
      }
    }
    const texts = children.filter((n) => n.type === 'TEXT');
    const title = texts.find((t) => firstSolidVar(t) === 'text-primary');
    const desc = texts.find((t) => firstSolidVar(t) === 'text-secondary');
    const checkText = (label, t, expectFs, expectFw, expectLh, expectRelY, expectH) => {
      if (!t) { reasons.push('未找到' + label + '文本'); return; }
      const b = bb(t);
      const relY = b.y - cb.y;
      if (Math.abs(t.fontSize - expectFs) > 0.1) reasons.push(label + '字号 ' + t.fontSize + '（应为 ' + expectFs + '）');
      if (expectFw === 500 ? !(t.fontWeight >= 500) : t.fontWeight !== expectFw) reasons.push(label + '字重 ' + t.fontWeight + '（应为 ' + (expectFw === 500 ? '≥500' : expectFw) + '）');
      const lh = t.lineHeight && t.lineHeight.unit === 'PIXELS' ? t.lineHeight.value : null;
      if (lh === null || Math.abs(lh - expectLh) > 0.5) reasons.push(label + '行高 ' + (lh === null ? 'AUTO' : lh) + '（应为 ' + expectLh + 'px）');
      if (Math.abs(cx(b) - cx(cb)) > 1.5) reasons.push(label + '水平未居中（偏移 ' + Math.round((cx(b) - cx(cb)) * 10) / 10 + 'px）');
      if (Math.abs(relY - expectRelY) > 1) reasons.push(label + ' y=' + Math.round(relY * 10) / 10 + '（应为 ' + expectRelY + '）');
      if (Math.abs(b.height - expectH) > 1) reasons.push(label + '高度 ' + Math.round(b.height * 10) / 10 + '（应为 ' + expectH + '）');
    };
    checkText('标题', title, 14, 500, 21, 108, 21);
    checkText('描述', desc, 12, 400, 17, 133, 17);
    if (desc) {
      const db = bb(desc);
      const bottomPad = (cb.y + cb.height) - (db.y + db.height);
      if (Math.abs(bottomPad - 32) > 1) reasons.push('底边距 ' + Math.round(bottomPad * 10) / 10 + '（应为 32）');
    }
    if (reasons.length) addViolation({ where: '01 规范页 Empty State', componentId: comp.id }, reasons);
  }
}

return {
  pass: violations.length === 0,
  summary: {
    components,
    tiles,
    icons,
    violations: violations.length,
    reasons: reasonsCount,
    pass: violations.length === 0
  },
  violations
};
