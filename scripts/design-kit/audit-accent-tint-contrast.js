// ============================================================================
// audit-accent-tint-contrast.js —— accent 淡底 on-soft 合成底对比度门禁（只读）
//
// 规则 accent-tint-contrast：
//   每个变量模式（3 主题 × 明暗）里，text-accent-on-soft 压在 accent 淡底上的
//   最差合成底对比度必须 ≥4.5:1：
//     1) 头像占位：accent-soft-bg 叠在 surface-subtle 内底（Avatar.svelte）
//     2) 弹层选中项：accent-soft 叠在 surface-panel（ReportDialog 等 Dialog/Sheet）
//   Figma 变量均带透明度，须按 srgb 逐通道合成后计算 WCAG 相对亮度。
//
// 实测背景（2026-12-19）：inkwash-dark accent #DF7F6A 时 on-soft #E19480
//   压 accent-soft@0.12 叠 surface-subtle(#313434) = 4.40、叠 surface-panel(#353738) = 4.19；
//   accent 提亮到 #E8967F 后 on-soft #E8A691 分别为 4.98 / 4.80。
// ============================================================================
const vars = await figma.variables.getLocalVariablesAsync('COLOR');
const cols = await figma.variables.getLocalVariableCollectionsAsync();
let col = null;
for (const c of cols) {
  if (c.name === 'HotSpot Tokens' || (c.modes || []).some((m) => m.name === 'inkwash-dark')) { col = c; break; }
}
if (!col) return { pass: false, error: '未找到 HotSpot Tokens 变量集合', violations: [] };

const byName = {};
for (const v of vars) {
  if (v.variableCollectionId !== col.id) continue;
  byName[v.name] = v;
}
const need = ['text-accent-on-soft', 'accent-soft-bg', 'accent-soft', 'surface-subtle', 'surface-panel'];
const missing = need.filter((n) => !byName[n]);
if (missing.length) {
  return { pass: false, error: '缺少变量: ' + missing.join(', '), violations: [] };
}

function to255(c) { return [c.r, c.g, c.b].map((x) => Math.round(x * 255)); }
function alphaOf(c) { return c.a === undefined ? 1 : c.a; }
function hexOf(rgb) { return '#' + rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join(''); }
function blend(top, base) {
  const a = alphaOf(top);
  const t = to255(top);
  const b = to255(base);
  return [0, 1, 2].map((i) => Math.round(t[i] * a + b[i] * (1 - a)));
}
function lum(rgb) {
  const f = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}
function contrast(a, b) {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const violations = [];
let checked = 0;
let minContrast = 99;
let minMode = '';
for (const mode of col.modes) {
  const mid = mode.modeId;
  const fgC = byName['text-accent-on-soft'].valuesByMode[mid];
  const subtleC = byName['surface-subtle'].valuesByMode[mid];
  const panelC = byName['surface-panel'].valuesByMode[mid];
  const tintAvatarC = byName['accent-soft-bg'].valuesByMode[mid];
  const tintDialogC = byName['accent-soft'].valuesByMode[mid];
  if (!fgC || !subtleC || !panelC || !tintAvatarC || !tintDialogC) {
    violations.push({ rule: 'accent-tint-contrast', mode: mode.name, hint: '变量缺少该模式取值' });
    continue;
  }
  if (alphaOf(fgC) < 0.999) {
    violations.push({ rule: 'accent-tint-contrast', mode: mode.name, hint: 'text-accent-on-soft 应为不透明色' });
    continue;
  }
  const fg = to255(fgC);
  const cases = [
    ['surface-subtle', tintAvatarC, subtleC],
    ['surface-panel', tintDialogC, panelC]
  ];
  for (const [surfName, tint, surf] of cases) {
    if (alphaOf(surf) < 0.999) {
      violations.push({ rule: 'accent-tint-contrast', mode: mode.name, surface: surfName, hint: '承托表面应为不透明变量色' });
      continue;
    }
    const bg = blend(tint, surf);
    const cr = contrast(fg, bg);
    checked++;
    if (cr < minContrast) { minContrast = cr; minMode = mode.name + '/' + surfName; }
    if (cr < 4.5) {
      violations.push({
        rule: 'accent-tint-contrast', mode: mode.name, surface: surfName,
        fg: hexOf(fg), tint: hexOf(to255(tint)) + '@' + Math.round(alphaOf(tint) * 100) + '%',
        bg: hexOf(bg), contrast: Math.round(cr * 100) / 100, required: 4.5,
        hint: 'text-accent-on-soft 压 accent 淡底 over ' + surfName + ' 对比度 ' + (Math.round(cr * 100) / 100) + ':1 < 4.5'
      });
    }
  }
}
return {
  pass: violations.length === 0,
  summary: { collection: col.name, modes: col.modes.length, checked, minContrast: Math.round(minContrast * 100) / 100, minPair: minMode, violations: violations.length },
  violations
};
