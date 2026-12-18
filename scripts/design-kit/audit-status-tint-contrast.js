// ============================================================================
// audit-status-tint-contrast.js —— status 淡底 on-soft 合成底对比度门禁（只读）
//
// 规则 status-tint-contrast：
//   每个变量模式（3 主题 × 明暗）里，text-status-{online,warning,danger}-on-soft
//   压在各自 status-*-bg 淡底上的合成底对比度必须 ≥4.5:1：
//     - 表面：surface-subtle（头像占位内底等）与 surface-panel（Dialog/Sheet 底）
//     - 淡底：全量（14%/12%）与 /50 档（Badge danger tone、行内按钮）
//   Figma 变量均带透明度，按 srgb 逐通道合成后计算 WCAG 相对亮度。
//
// 实测背景（2026-12-19）：forest-dark hot #D97C5A 时 danger on-soft #DC9377
//   压 status-danger-bg@14% 叠 surface-panel = 4.44；inkwash-dark hot #DE8496
//   时 on-soft #E098A4 叠 subtle/panel = 4.44 / 4.22；提亮后（#DE8C6F/#E6A0AE，
//   inkwash online #82B297→#8FBAA2）最低 4.70（inkwash-dark warning/panel）。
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
const HUES = ['online', 'warning', 'danger'];
const need = ['surface-subtle', 'surface-panel'];
for (const h of HUES) need.push('text-status-' + h + '-on-soft', 'status-' + h + '-bg');
const missing = need.filter((n) => !byName[n]);
if (missing.length) return { pass: false, error: '缺少变量: ' + missing.join(', '), violations: [] };

function to255(c) { return [c.r, c.g, c.b].map((x) => Math.round(x * 255)); }
function alphaOf(c) { return c.a === undefined ? 1 : c.a; }
function hexOf(rgb) { return '#' + rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join(''); }
function blendRgb(topRgb, a, baseRgb) {
  return [0, 1, 2].map((i) => Math.round(topRgb[i] * a + baseRgb[i] * (1 - a)));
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
let minPair = '';
for (const mode of col.modes) {
  const mid = mode.modeId;
  const surfaceVals = {};
  let missingMode = false;
  for (const s of ['surface-subtle', 'surface-panel']) {
    const c = byName[s].valuesByMode[mid];
    if (!c) { missingMode = true; break; }
    if (alphaOf(c) < 0.999) {
      violations.push({ rule: 'status-tint-contrast', mode: mode.name, surface: s, hint: '承托表面应为不透明变量色' });
      continue;
    }
    surfaceVals[s] = to255(c);
  }
  if (missingMode) { violations.push({ rule: 'status-tint-contrast', mode: mode.name, hint: 'surface 变量缺少该模式取值' }); continue; }
  for (const hue of HUES) {
    const fgC = byName['text-status-' + hue + '-on-soft'].valuesByMode[mid];
    const tintC = byName['status-' + hue + '-bg'].valuesByMode[mid];
    if (!fgC || !tintC) { violations.push({ rule: 'status-tint-contrast', mode: mode.name, hue, hint: '变量缺少该模式取值' }); continue; }
    if (alphaOf(fgC) < 0.999) { violations.push({ rule: 'status-tint-contrast', mode: mode.name, hue, hint: 'on-soft 文字应为不透明色' }); continue; }
    const fg = to255(fgC);
    const tintRgb = to255(tintC);
    const tintA = alphaOf(tintC);
    for (const [surfName, surfRgb] of Object.entries(surfaceVals)) {
      for (const mul of [1, 0.5]) {
        const a = tintA * mul;
        const bg = blendRgb(tintRgb, a, surfRgb);
        const cr = contrast(fg, bg);
        checked++;
        if (cr < minContrast) { minContrast = cr; minPair = mode.name + '/' + hue + '/' + surfName + (mul < 1 ? '/50' : ''); }
        if (cr < 4.5) {
          violations.push({
            rule: 'status-tint-contrast', mode: mode.name, hue, surface: surfName, tintAlpha: Math.round(a * 100) / 100,
            fg: hexOf(fg), tint: hexOf(tintRgb) + '@' + Math.round(a * 100) + '%', bg: hexOf(bg),
            contrast: Math.round(cr * 100) / 100, required: 4.5,
            hint: 'text-status-' + hue + '-on-soft 压 status-' + hue + '-bg over ' + surfName + ' 对比度 ' + (Math.round(cr * 100) / 100) + ':1 < 4.5'
          });
        }
      }
    }
  }
}
return {
  pass: violations.length === 0,
  summary: { collection: col.name, modes: col.modes.length, checked, minContrast: Math.round(minContrast * 100) / 100, minPair, violations: violations.length },
  violations
};
