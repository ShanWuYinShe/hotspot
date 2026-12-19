// ============================================================================
// audit-badge-bindings.js —— 非压图 Badge 规范组件与屏内状态徽章巡检（只读）
//
// 规则 badge-bindings（C59）：
//   对齐 Web Badge.svelte（font-medium 500，md h24/11px，accent/online/warning/danger
//   soft 底 + on-soft 字）与 Android Badge.kt（FontWeight.Medium，MD 24dp/11sp）。
//   - 01 规范页 Badge/{accent,online,warning,danger}：
//       88×24 胶囊（r9999）；填充绑 accent-soft-bg（或等值 accent-soft）/ status-*-bg；
//       文案绑对应 text-*-on-soft、11px、字重 Medium 500、水平/垂直居中（≤1.5px）。
//   - 108 屏内软底状态徽章（h19–25 / w30–140 / 胶囊圆角，绑定上述 4 族 soft 底）：
//       文案字重 ≥500 且绑定对应 on-soft 字色（C78 删除深色克隆后 169 个徽章 / 171 文本，全部 500）；
//   - C71 扩展：状态药丸（20 高 / 11 字号 / 500 字重，管理后台-举报 33 + 我的举报 3 + 我的分享 3 = 39）：
//       胶囊圆角 ≥10、水平内距 10/10（±1.5）、垂直居中（上下差 ≤1.5），识别数恒为 39。
//
// 实测基线（2026-12-19）：C59 修复前规范页 4 组件文案字重 400（4 违规）→ 修复后 0。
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
const cy = (b) => b.y + b.height / 2;

const EXPECTED = {
  'Badge/accent': { bg: ['accent-soft-bg', 'accent-soft'], fg: 'text-accent-on-soft' },
  'Badge/online': { bg: ['status-online-bg'], fg: 'text-status-online-on-soft' },
  'Badge/warning': { bg: ['status-warning-bg'], fg: 'text-status-warning-on-soft' },
  'Badge/danger': { bg: ['status-danger-bg'], fg: 'text-status-danger-on-soft' }
};
const BG_TO_FG = {
  'accent-soft-bg': 'text-accent-on-soft',
  'accent-soft': 'text-accent-on-soft',
  'status-online-bg': 'text-status-online-on-soft',
  'status-warning-bg': 'text-status-warning-on-soft',
  'status-danger-bg': 'text-status-danger-on-soft'
};

const violations = [];
let reasonsCount = 0;
let specBadges = 0;
let screenPills = 0;
let screenTexts = 0;
let statusPills = 0;
const screensWithPills = new Set();
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'badge-bindings', ...payload, reasons });
  reasonsCount += reasons.length;
};
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const specPage = pages.find((p) => String(p.name || '').indexOf('01 ') === 0);

// ── 01 规范页 Badge/* ──
if (!specPage) {
  addViolation({ where: '01 规范页' }, ['缺少 01 设计规范页']);
} else {
  await figma.setCurrentPageAsync(specPage);
  await specPage.loadAsync();
  const all = [];
  const walk = (n) => { all.push(n); for (const k of (n.children || [])) walk(k); };
  for (const c of (specPage.children || [])) walk(c);
  for (const name of Object.keys(EXPECTED)) {
    const comp = all.find((n) => n.type === 'COMPONENT' && String(n.name || '') === name);
    if (!comp) { addViolation({ component: name }, ['缺少组件 ' + name]); continue; }
    specBadges++;
    const exp = EXPECTED[name];
    const nodes = [];
    const wc = (n) => { nodes.push(n); for (const k of (n.children || [])) wc(k); };
    wc(comp);
    const shapes = nodes.filter((n) => n !== comp && isVisible(n) && (n.type === 'RECTANGLE' || n.type === 'FRAME') && bb(n));
    const box = shapes.sort((a, b) => (bb(b).width * bb(b).height) - (bb(a).width * bb(a).height))[0];
    const texts = nodes.filter((n) => isVisible(n) && n.type === 'TEXT' && bb(n));
    const reasons = [];
    if (!box) {
      reasons.push('未找到徽章底矩形');
    } else {
      const b = bb(box);
      if (Math.abs(b.width - 88) > 1 || Math.abs(b.height - 24) > 0.6) reasons.push('底矩形尺寸 ' + Math.round(b.width) + '×' + Math.round(b.height) + '（应为 88×24）');
      if (!(typeof box.cornerRadius === 'number' && box.cornerRadius >= b.height / 2 - 0.5)) reasons.push('底矩形圆角 ' + box.cornerRadius + '（应胶囊 r≥12）');
      const fillVar = firstSolidVar(box);
      if (!exp.bg.includes(fillVar)) reasons.push('底填充绑定 ' + fillVar + '（应为 ' + exp.bg.join(' / ') + '）');
      if (texts.length !== 1) reasons.push('文案节点数 ' + texts.length + ' ≠ 1');
      else {
        const t = texts[0];
        const tb = bb(t);
        if (firstSolidVar(t) !== exp.fg) reasons.push('文案填充绑定 ' + firstSolidVar(t) + '（应为 ' + exp.fg + '）');
        if (Math.abs(t.fontSize - 11) > 0.1) reasons.push('文案字号 ' + t.fontSize + '（应为 11）');
        if (!(t.fontWeight >= 500)) reasons.push('文案字重 ' + t.fontWeight + '（应为 Medium 500）');
        if (Math.abs(cx(tb) - cx(b)) > 1.5) reasons.push('文案水平中心偏移 ' + Math.round((cx(tb) - cx(b)) * 10) / 10 + 'px');
        if (Math.abs(cy(tb) - cy(b)) > 1.5) reasons.push('文案垂直中心偏移 ' + Math.round((cy(tb) - cy(b)) * 10) / 10 + 'px');
      }
    }
    if (reasons.length) addViolation({ where: '01 规范页 ' + name, componentId: comp.id }, reasons);
  }
}

// ── 108 屏内软底状态徽章 ──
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
    for (const n of nodes) {
      if (!isVisible(n) || !bb(n)) continue;
      if (n.type !== 'RECTANGLE' && n.type !== 'FRAME') continue;
      const b = bb(n);
      const r = typeof n.cornerRadius === 'number' ? n.cornerRadius : -1;
      if (b.height < 19 || b.height > 25 || b.width < 30 || b.width > 140 || !(r === 9999 || r >= 9)) continue;
      const bgVar = firstSolidVar(n);
      if (!BG_TO_FG[bgVar]) continue;
      const texts = nodes.filter((t) => isVisible(t) && t.type === 'TEXT' && bb(t) && cx(bb(t)) >= b.x - 1 && cx(bb(t)) <= b.x + b.width + 1 && cy(bb(t)) >= b.y - 1 && cy(bb(t)) <= b.y + b.height + 1);
      if (!texts.length) continue;
      screenPills++;
      screensWithPills.add(top.id);
      const reasons = [];
      // C71：状态药丸（20 高 / 11 字号 / 500 字重）—— 胶囊 + 横 10/10 + 垂直居中
      const isStatusPill = texts.length === 1 && Math.abs(b.height - 20) <= 0.6 && Math.abs(texts[0].fontSize - 11) <= 0.1;
      if (isStatusPill) {
        statusPills++;
        const st = texts[0];
        const sb = bb(st);
        if (!(r === 9999 || r >= 9.5)) reasons.push('状态药丸圆角 ' + r + '（应胶囊 ≥10）');
        const leftI = Math.round((sb.x - b.x) * 10) / 10;
        const rightI = Math.round(((b.x + b.width) - (sb.x + sb.width)) * 10) / 10;
        if (Math.abs(leftI - 10) > 1.5 || Math.abs(rightI - 10) > 1.5) reasons.push('状态药丸水平内距 ' + leftI + '/' + rightI + '（应 10/10）');
        const topI = Math.round((sb.y - b.y) * 10) / 10;
        const botI = Math.round(((b.y + b.height) - (sb.y + sb.height)) * 10) / 10;
        if (Math.abs(topI - botI) > 1.5) reasons.push('状态药丸垂直未居中（上/下 ' + topI + '/' + botI + '）');
      }
      for (const t of texts) {
        screenTexts++;
        if (!(t.fontWeight >= 500)) reasons.push('文案「' + String(t.characters || '').slice(0, 8) + '」字重 ' + t.fontWeight + '（应 ≥500）');
        const fg = firstSolidVar(t);
        if (fg !== BG_TO_FG[bgVar]) reasons.push('文案「' + String(t.characters || '').slice(0, 8) + '」填充 ' + fg + '（应为 ' + BG_TO_FG[bgVar] + '）');
      }
      if (reasons.length) addViolation({ page: pname, where: screen, pillId: n.id }, reasons);
    }
  }
}
if (specBadges !== 4) addViolation({ where: '01 规范页 Badge/*' }, ['识别规范组件数 ' + specBadges + ' ≠ 4']);
// C78：删除 9 个深色对照稿克隆后 108 屏，屏内软底徽章 169（状态药丸 39 不变）
if (screenPills < 169) addViolation({ where: '108 屏' }, ['识别屏内软底徽章数 ' + screenPills + ' < 169（检查几何/变量规则是否过期）']);
if (statusPills !== 39) addViolation({ where: '108 屏' }, ['识别状态药丸数 ' + statusPills + ' ≠ 39（管理后台-举报 33 + 我的举报 3 + 我的分享 3；20 高 / 11 字号 / 500 字重）']);

return {
  pass: violations.length === 0,
  summary: {
    components: specBadges,
    screenPills,
    statusPills,
    screenTexts,
    screens: screensWithPills.size,
    violations: violations.length,
    reasons: reasonsCount,
    pass: violations.length === 0
  },
  violations: violations.slice(0, 40)
};
