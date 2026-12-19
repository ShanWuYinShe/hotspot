// ============================================================================
// audit-switch-toggle-bindings.js —— 开关（Toggle/Switch）轨道与滑块绑定巡检（只读）
//
// 规则 switch-toggle-bindings（C57）：
//   与三端开关契约同源（Web Toggle on=accent-default / off=surface-toggle-off /
//   thumb=surface-toggle-thumb；鸿蒙 SystemToggle on=accentBackground / off=surfaceToggleOff /
//   thumb=surfaceToggleThumb；Android hotSpotSwitchColors on=accent / off=toggleOff /
//   thumb=toggleThumb=toggle-thumb）：
//   - 108 屏内扁平化开关（50×28 轨道 + 22×22 滑块）：on 轨道 accent-default、
//     off 轨道 surface-toggle-off、滑块统一 surface-toggle-thumb，且滑块水平位置与状态一致；
//   - 01 规范页动效示意 Toggle（52×32 轨道 + 24×24 滑块）同口径；
//   - 识别为「胶囊轨道（w44–60/h26–36/圆角≥半高）+ 轨道内圆形滑块（w18–28）」；
//   - C70 扩展：滑块内距对称 —— 上下内距与 on 右内距 / off 左内距均 = (轨道高 − 滑块高) / 2
//     （108 屏 50×28/22 → 3；01 规范页 52×32/24 → 4），禁止 on 右距 5 / off 左距 2。
//
// 实测基线（2026-12-19）：C57 修复前 22 个开关中 22 个违规（23 条原因：20 屏内滑块 +
// 规范页 2 滑块 + 1 轨道填 surface-subtle）→ 修复后 0。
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
const firstSolidVar = (node) => {
  const fills = (node.fills || []).filter((f) => f && f.visible !== false && f.type === 'SOLID');
  return fills.length ? boundVarName(fills[0]) : null;
};

const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const violations = [];
let switches = 0;
let screens = 0;
let specDemos = 0;
let tracksOn = 0;
let tracksOff = 0;
let reasonsCount = 0;

const checkGroup = (pageName, label, nodes, isSpec) => {
  const tracks = [];
  const thumbs = [];
  for (const n of nodes) {
    if (n.visible === false) continue;
    const b = n.absoluteBoundingBox;
    if (!b) continue;
    const w = b.width, h = b.height;
    const r = typeof n.cornerRadius === 'number' ? n.cornerRadius : -1;
    if ((n.type === 'RECTANGLE' || n.type === 'FRAME' || n.type === 'COMPONENT') && w >= 44 && w <= 60 && h >= 26 && h <= 36 && r >= h / 2 - 1) {
      tracks.push({ node: n, b, w, h, r });
      continue;
    }
    const round = (n.type === 'ELLIPSE' || ((n.type === 'RECTANGLE' || n.type === 'FRAME') && r >= Math.min(w, h) / 2 - 1));
    if (round && w >= 18 && w <= 28 && h >= 18 && h <= 28 && Math.abs(w - h) <= 2) {
      thumbs.push({ node: n, b, w, h, cx: b.x + w / 2, cy: b.y + h / 2 });
    }
  }
  const usedThumbs = new Set();
  for (const tr of tracks) {
    const tcx = tr.b.x + tr.w / 2;
    const tcy = tr.b.y + tr.h / 2;
    const cands = thumbs
      .filter((th) => !usedThumbs.has(th.node.id) && th.cx > tr.b.x && th.cx < tr.b.x + tr.w && Math.abs(th.cy - tcy) <= 3)
      .sort((a, b) => Math.abs(a.cy - tcy) - Math.abs(b.cy - tcy));
    if (!cands.length) continue;
    const th = cands[0];
    usedThumbs.add(th.node.id);
    switches++;
    if (isSpec) specDemos++;
    const trackVar = firstSolidVar(tr.node);
    const thumbVar = firstSolidVar(th.node);
    if (trackVar === 'accent-default') tracksOn++;
    else if (trackVar === 'surface-toggle-off') tracksOff++;
    const reasons = [];
    if (trackVar !== 'accent-default' && trackVar !== 'surface-toggle-off') {
      reasons.push('轨道填充绑定 ' + trackVar + '（应为 accent-default 或 surface-toggle-off）');
    }
    if (thumbVar !== 'surface-toggle-thumb') {
      reasons.push('滑块填充绑定 ' + thumbVar + '（应为 surface-toggle-thumb）');
    }
    if (trackVar === 'accent-default' && th.cx <= tcx) reasons.push('on 态滑块应位于轨道右侧（中心 x=' + Math.round(th.cx) + ' ≤ ' + Math.round(tcx) + '）');
    if (trackVar === 'surface-toggle-off' && th.cx >= tcx) reasons.push('off 态滑块应位于轨道左侧（中心 x=' + Math.round(th.cx) + ' ≥ ' + Math.round(tcx) + '）');
    // C70：滑块内距对称（= (轨道高 − 滑块高) / 2）：上下均等 + on 右距 / off 左距
    const insetTop = Math.round((th.b.y - tr.b.y) * 10) / 10;
    const insetBottom = Math.round(((tr.b.y + tr.h) - (th.b.y + th.h)) * 10) / 10;
    const insetLeft = Math.round((th.b.x - tr.b.x) * 10) / 10;
    const insetRight = Math.round(((tr.b.x + tr.w) - (th.b.x + th.w)) * 10) / 10;
    const expectedInset = Math.round(((tr.h - th.h) / 2) * 10) / 10;
    if (Math.abs(insetTop - expectedInset) > 0.6 || Math.abs(insetBottom - expectedInset) > 0.6) {
      reasons.push('滑块上下内距 ' + insetTop + '/' + insetBottom + '（应均为 ' + expectedInset + '）');
    }
    if (trackVar === 'accent-default' && Math.abs(insetRight - expectedInset) > 0.6) {
      reasons.push('on 态滑块右内距 ' + insetRight + '（应为 ' + expectedInset + '，与上下对称）');
    }
    if (trackVar === 'surface-toggle-off' && Math.abs(insetLeft - expectedInset) > 0.6) {
      reasons.push('off 态滑块左内距 ' + insetLeft + '（应为 ' + expectedInset + '，与上下对称）');
    }
    if (reasons.length) {
      violations.push({
        rule: 'switch-toggle-bindings',
        page: pageName,
        where: label,
        track: { id: tr.node.id, var: trackVar },
        thumb: { id: th.node.id, var: thumbVar },
        reasons
      });
      reasonsCount += reasons.length;
    }
  }
  return switches > 0;
};

for (const page of pages) {
  const pname = String(page.name || '');
  const isSpec = pname.indexOf('01 ') === 0;
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  if (isSpec) {
    const all = [];
    const walk = (n) => { all.push(n); for (const k of (n.children || [])) walk(k); };
    for (const c of (page.children || [])) walk(c);
    const before = switches;
    checkGroup(pname, '01 规范页 Toggle 动效示意', all, true);
    if (switches === before) specDemos += 0;
  } else {
    let pageScreenCount = 0;
    for (const top of (page.children || [])) {
      const nodes = [];
      const walk = (n) => { nodes.push(n); for (const k of (n.children || [])) walk(k); };
      walk(top);
      const before = switches;
      checkGroup(pname, String(top.name || ''), nodes, false);
      if (switches > before) pageScreenCount++;
    }
    screens += pageScreenCount;
  }
}

if (switches === 0) violations.push({ rule: 'switch-toggle-bindings', reasons: ['未识别到任何开关（检查轨道/滑块几何规则是否过期）'] });
if (switches !== 22) violations.push({ rule: 'switch-toggle-bindings', reasons: ['识别到的开关数 ' + switches + ' ≠ 22（108 屏 20 + 规范页 2；若画布新增/删除开关请同步更新门禁基线）'] });

return {
  pass: violations.length === 0,
  summary: {
    switches,
    screens,
    specDemos,
    tracksOn,
    tracksOff,
    violations: violations.length,
    reasons: reasonsCount,
    pass: violations.length === 0
  },
  violations: violations.slice(0, 60)
};
