// ============================================================================
// audit-segmented-selection.js —— 分段控件（segmented）选中态与轨道几何巡检（只读）
//
// 规则 segmented-selection（C58）：
//   对齐 design-system §18「选中态不得仅依赖颜色」与「轨道几何」：
//   - 01 规范页 Tabs/Pills（结构为共享 surface-subtle 轨道 + accent 实底选中块，
//     即 segmented 规范组件；pills 变体无共享轨道）：
//       轨道 300×34 r17 surface-subtle；选中块填满轨道高（h=34、顶/左对齐轨道、r17、
//       宽 = (轨道宽 - 4×(n-1))/n，n=3 → 97.33）；选中项 accent 实底 + text-on-accent +
//       ✓ 图标（14×14，位于文字右侧 gap 4，stroke text-on-accent 2.5 round）+ semibold 近似档；
//       未选中项 text-secondary + Regular(400)。
//   - 108 屏内 5 处 segmented（首页信息流×2、设置×3）：选中块填满轨道高（宽 = (轨道宽 − 4×(n−1))/n，n 等分 gap 4）；
//       选中项文字 text-on-accent（weight 500）且 ✓ 位于文字右侧；未选中 text-secondary weight 400；
//   - C74 扩展：✓ 图标框 14×14、文字与 ✓ 间距 4 ±1.5（规范组件 + 7 屏统一，轨道选项间距 4）。
//
// 实测基线（2026-12-19）：C58 修复前 1 规范组件 + 7 屏 = 8 违规 → 修复后 0；C78 删除 9 个深色对照稿克隆后 tracks 7 → 5。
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
const firstSolidVar = (n) => {
  const f = solidPaints(n, 'fills');
  return f.length ? boundVar(f[0]) : null;
};
const paintHasVar = (n, key, name) => solidPaints(n, key).some((p) => boundVar(p) === name);
const isVisible = (n) => n.visible !== false;
const bb = (n) => n.absoluteBoundingBox;
const cx = (b) => b.x + b.width / 2;
const cy = (b) => b.y + b.height / 2;

const TRACK_GAP = 4;
const CHECK_FRAME = 14;
const CHECK_GAP = 4;
const violations = [];
let reasonsCount = 0;
let specComponents = 0;
let specTracks = 0;
let screenTracks = 0;
const segmentedScreens = new Set();
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'segmented-selection', ...payload, reasons });
  reasonsCount += reasons.length;
};

const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const specPage = pages.find((p) => String(p.name || '').indexOf('01 ') === 0);

// ── 01 规范页 Tabs/Pills 组件 ──
if (!specPage) {
  addViolation({ where: '01 规范页' }, ['缺少 01 设计规范页']);
} else {
  await figma.setCurrentPageAsync(specPage);
  await specPage.loadAsync();
  const all = [];
  const walk = (n) => { all.push(n); for (const k of (n.children || [])) walk(k); };
  for (const c of (specPage.children || [])) walk(c);
  const comps = all.filter((n) => n.type === 'COMPONENT' && String(n.name || '') === 'Tabs/Pills');
  specComponents = comps.length;
  if (comps.length !== 1) {
    addViolation({ where: '01 规范页 Tabs/Pills' }, ['Tabs/Pills 组件数 ' + comps.length + ' ≠ 1']);
  }
  const comp = comps[0];
  if (comp) {
    const nodes = [];
    const wc = (n) => { nodes.push(n); for (const k of (n.children || [])) wc(k); };
    wc(comp);
    const shapes = nodes.filter((n) => isVisible(n) && (n.type === 'RECTANGLE' || n.type === 'FRAME') && bb(n));
    const track = shapes.find((n) => firstSolidVar(n) === 'surface-subtle' && Math.abs(bb(n).height - 34) <= 1 && bb(n).width >= 250 && n !== comp);
    const pill = track ? shapes.find((n) => n !== track && firstSolidVar(n) === 'accent-default' && bb(n).width >= 40) : null;
    const texts = nodes.filter((n) => isVisible(n) && n.type === 'TEXT' && bb(n));
    const reasons = [];
    if (!track) {
      reasons.push('未找到轨道（surface-subtle / h=34）');
    } else {
      specTracks = 1;
      const tb = bb(track);
      if (Math.abs(tb.width - 300) > 1 || Math.abs(tb.height - 34) > 0.6 || !(typeof track.cornerRadius === 'number' && track.cornerRadius >= 16.5)) {
        reasons.push('轨道几何 ' + Math.round(tb.width) + '×' + Math.round(tb.height) + ' r' + track.cornerRadius + '（应为 300×34 r17）');
      }
      if (!pill) {
        reasons.push('未找到选中块（accent-default）');
      } else {
        const pb = bb(pill);
        const n = texts.length;
        const expectedW = n >= 2 ? (tb.width - TRACK_GAP * (n - 1)) / n : tb.width;
        if (Math.abs(pb.height - tb.height) > 0.6) reasons.push('选中块高 ' + Math.round(pb.height * 10) / 10 + ' ≠ 轨道高 ' + Math.round(tb.height * 10) / 10 + '（须填满轨道高）');
        if (Math.abs(pb.y - tb.y) > 0.8) reasons.push('选中块顶部相对轨道偏移 ' + Math.round((pb.y - tb.y) * 10) / 10 + 'px（应为 0）');
        if (Math.abs(pb.x - tb.x) > 0.8) reasons.push('选中块左侧相对轨道偏移 ' + Math.round((pb.x - tb.x) * 10) / 10 + 'px（应为 0）');
        if (Math.abs(pb.width - expectedW) > 0.8) reasons.push('选中块宽 ' + Math.round(pb.width * 10) / 10 + ' ≠ 期望 ' + Math.round(expectedW * 10) / 10 + '（' + n + ' 等分 gap ' + TRACK_GAP + '）');
        if (!(typeof pill.cornerRadius === 'number' && pill.cornerRadius >= tb.height / 2 - 0.8)) reasons.push('选中块圆角 ' + pill.cornerRadius + '（应 ≥ ' + tb.height / 2 + '）');
        const activeTexts = texts.filter((t) => firstSolidVar(t) === 'text-on-accent');
        const inactiveTexts = texts.filter((t) => firstSolidVar(t) === 'text-secondary');
        if (activeTexts.length !== 1) reasons.push('选中文字数 ' + activeTexts.length + ' ≠ 1（text-on-accent）');
        const activeText = activeTexts[0] || null;
        if (activeText && !(activeText.fontWeight >= 500)) reasons.push('选中文字字重 ' + activeText.fontWeight + '（应 semibold/Medium ≥500）');
        const badInactive = inactiveTexts.filter((t) => t.fontWeight !== 400);
        if (badInactive.length) reasons.push('未选中文字字重 ' + badInactive.map((t) => t.fontWeight).join(',') + '（应为 Regular 400）');
        // ✓ 图标：选中块内 Vector，stroke/fill 绑定 text-on-accent，位于选中文字右侧
        const vectors = nodes.filter((n) => isVisible(n) && n.type === 'VECTOR' && bb(n) && bb(n).x >= pb.x - 1 && bb(n).x + bb(n).width <= pb.x + pb.width + 1 && bb(n).y >= pb.y - 1 && bb(n).y + bb(n).height <= pb.y + pb.height + 1 && (paintHasVar(n, 'strokes', 'text-on-accent') || paintHasVar(n, 'fills', 'text-on-accent')));
        if (!vectors.length) {
          reasons.push('选中项缺少 ✓ 图标（text-on-accent Vector）');
        } else {
          const v = vectors[0];
          const vb = bb(v);
          if (activeText && cx(vb) <= cx(bb(activeText))) reasons.push('✓ 位于选中文字左侧（应在右侧）');
          if (activeText && Math.abs(cy(vb) - cy(bb(activeText))) > 2.5) reasons.push('✓ 与选中文字垂直中心偏差 ' + Math.round(Math.abs(cy(vb) - cy(bb(activeText))) * 10) / 10 + 'px（应 ≤2.5）');
          if (vb.width < 5 || vb.width > 14 || vb.height < 4 || vb.height > 10) reasons.push('✓ 尺寸异常 ' + Math.round(vb.width) + '×' + Math.round(vb.height));
          const pframe = v.parent;
          if (pframe && pframe.type === 'FRAME' && bb(pframe)) {
            const fb = bb(pframe);
            if (Math.abs(fb.width - CHECK_FRAME) > 0.6 || Math.abs(fb.height - CHECK_FRAME) > 0.6) reasons.push('✓ 图标框尺寸 ' + Math.round(fb.width * 10) / 10 + '×' + Math.round(fb.height * 10) / 10 + '（应为 ' + CHECK_FRAME + '×' + CHECK_FRAME + '）');
            if (activeText) {
              const atb = bb(activeText);
              const gap = Math.round((fb.x - (atb.x + atb.width)) * 10) / 10;
              if (Math.abs(gap - CHECK_GAP) > 1.5) reasons.push('✓ 与选中文字间距 ' + gap + '（应为 ' + CHECK_GAP + ' ±1.5）');
            }
          }
        }
      }
    }
    if (reasons.length) addViolation({ where: '01 规范页 Tabs/Pills', componentId: comp.id }, reasons);
  }
}

// ── 108 屏内 segmented ──
for (const page of pages) {
  const pname = String(page.name || '');
  if (pname.indexOf('01 ') === 0) continue;
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const top of (page.children || [])) {
    const screenName = String(top.name || '');
    const nodes = [];
    const walk = (n) => { nodes.push(n); for (const k of (n.children || [])) walk(k); };
    walk(top);
    const tracks = [];
    const pills = [];
    for (const n of nodes) {
      if (!isVisible(n) || !bb(n)) continue;
      const b = bb(n);
      const w = b.width, h = b.height;
      const r = typeof n.cornerRadius === 'number' ? n.cornerRadius : -1;
      if ((n.type === 'RECTANGLE' || n.type === 'FRAME') && h >= 32 && h <= 36 && w >= 120 && w <= 520 && r >= h / 2 - 1 && firstSolidVar(n) === 'surface-subtle') {
        tracks.push({ n, b, w, h, r });
      }
      if ((n.type === 'RECTANGLE' || n.type === 'FRAME') && h >= 26 && h <= 35 && w >= 40 && w <= 220 && r >= h / 2 - 1 && firstSolidVar(n) === 'accent-default') {
        pills.push({ n, b, w, h, r });
      }
    }
    for (const tr of tracks) {
      const insidePills = pills.filter((p) => p.b.x >= tr.b.x - 2 && p.b.x + p.w <= tr.b.x + tr.w + 2 && p.b.y >= tr.b.y - 2 && p.b.y + p.h <= tr.b.y + tr.h + 2);
      if (!insidePills.length) continue;
      screenTracks++;
      segmentedScreens.add(top.id);
      for (const pill of insidePills) {
        const reasons = [];
        if (Math.abs(pill.h - tr.h) > 0.6) reasons.push('选中块高 ' + Math.round(pill.h * 10) / 10 + ' ≠ 轨道高 ' + Math.round(tr.h * 10) / 10 + '（须填满轨道高）');
        if (Math.abs(pill.b.y - tr.b.y) > 1) reasons.push('选中块顶部相对轨道偏移 ' + Math.round((pill.b.y - tr.b.y) * 10) / 10 + 'px');
        const texts = nodes.filter((n) => isVisible(n) && n.type === 'TEXT' && bb(n) && cx(bb(n)) >= tr.b.x - 1 && cx(bb(n)) <= tr.b.x + tr.w + 1 && cy(bb(n)) >= tr.b.y - 1 && cy(bb(n)) <= tr.b.y + tr.h + 1);
        const nT = texts.length;
        const expW = nT >= 2 ? (tr.w - TRACK_GAP * (nT - 1)) / nT : tr.w;
        if (Math.abs(pill.w - expW) > 0.8) reasons.push('选中块宽 ' + Math.round(pill.w * 10) / 10 + ' ≠ 期望 ' + Math.round(expW * 10) / 10 + '（' + nT + ' 等分 gap ' + TRACK_GAP + '）');
        const activeTexts = texts.filter((t) => firstSolidVar(t) === 'text-on-accent');
        const inactiveTexts = texts.filter((t) => firstSolidVar(t) === 'text-secondary');
        if (activeTexts.length !== 1) reasons.push('选中文字数 ' + activeTexts.length + ' ≠ 1（text-on-accent）');
        const activeText = activeTexts[0] || null;
        if (activeText && !(activeText.fontWeight >= 500)) reasons.push('选中文字字重 ' + activeText.fontWeight + '（应 ≥500）');
        const badInactive = inactiveTexts.filter((t) => t.fontWeight !== 400);
        if (badInactive.length) reasons.push('未选中文字字重 ' + badInactive.map((t) => t.fontWeight).join(',') + '（应为 400）');
        const vectors = nodes.filter((n) => isVisible(n) && n.type === 'VECTOR' && bb(n) && bb(n).x >= pill.b.x - 1 && bb(n).x + bb(n).width <= pill.b.x + pill.w + 1 && bb(n).y >= pill.b.y - 1 && bb(n).y + bb(n).height <= pill.b.y + pill.h + 1 && (paintHasVar(n, 'strokes', 'text-on-accent') || paintHasVar(n, 'fills', 'text-on-accent')));
        if (!vectors.length) {
          reasons.push('选中项缺少 ✓ 图标（text-on-accent Vector）');
        } else {
          const v = vectors[0];
          const vb = bb(v);
          if (activeText && cx(vb) <= cx(bb(activeText))) reasons.push('✓ 位于选中文字左侧（应在右侧）');
          if (activeText && Math.abs(cy(vb) - cy(bb(activeText))) > 2.5) reasons.push('✓ 与选中文字垂直中心偏差 ' + Math.round(Math.abs(cy(vb) - cy(bb(activeText))) * 10) / 10 + 'px（应 ≤2.5）');
        }
        if (reasons.length) addViolation({ page: pname, where: screenName, trackId: tr.n.id, pillId: pill.n.id }, reasons);
      }
    }
  }
}

// C78：删除 9 个深色对照稿克隆后 108 屏，屏内分段轨道 5（首页信息流 ×2：移动/桌面 + 设置 ×3）
if (screenTracks < 5) addViolation({ where: '108 屏' }, ['识别到的屏内分段控件轨道数 ' + screenTracks + ' < 5（检查几何规则是否过期）']);
if (specComponents !== 1) addViolation({ where: '01 规范页 Tabs/Pills' }, ['规范组件数 ' + specComponents + ' ≠ 1']);

return {
  pass: violations.length === 0,
  summary: {
    components: specComponents,
    specTracks,
    tracks: screenTracks,
    screens: segmentedScreens.size,
    violations: violations.length,
    reasons: reasonsCount,
    pass: violations.length === 0
  },
  violations: violations.slice(0, 40)
};
