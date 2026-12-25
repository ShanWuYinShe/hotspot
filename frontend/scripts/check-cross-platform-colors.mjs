// 跨端色彩 token 校验：frontend themes/*.css 的 --cst-palette-* 与
// harmonyapp ThemeConstants.ets 的 ColorConfig 必须逐值一致（归一化后比较），
// 防止两端各自改色后漂移。配套约定见 frontend/AGENTS.md「跨端色彩对齐」。
//
// 用法：node scripts/check-cross-platform-colors.mjs（由 `bun run check:theme` 串联）
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import { buildTokenModel } from '../../scripts/design-tokens/gen-android.mjs';

const frontendRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repoRoot = dirname(frontendRoot);
const harmonyTheme = join(repoRoot, 'harmonyapp/entry/src/main/ets/core/theme/ThemeConstants.ets');

// ── 权威映射表：CSS palette 变量 ↔ ColorConfig 字段（一对多：ets 派生字段共用一个色源）──
// 仅列两端都有明确对应关系的色；ets 侧独有装饰色（glow/tabBar 等）不在此列。
const MAPPING = [
	['--cst-palette-page-bg', ['pageBackground']],
	['--cst-palette-chat-bg', ['chatBackground']],
	['--cst-palette-text', ['textPrimary']],
	['--cst-palette-text-muted', ['textSecondary']],
	['--cst-palette-accent-primary', ['accentBackground', 'info', 'primaryButtonBorderColor']],
	['--cst-palette-on-accent', ['accentText']],
	['--cst-palette-online', ['online', 'success']],
	['--cst-palette-hot', ['error']],
	['--cst-palette-warning', ['warning']],
	['--cst-palette-map-user', ['mapUser']],
	['--cst-palette-map-group', ['mapGroup']],
	['--cst-palette-map-moment', ['mapMoment']],
	['--cst-palette-overlay-strong', ['overlayStrong']],
	['--cst-palette-border', ['borderColor']],
	// 媒体降级底（无图/加载失败）三段渐变的起止色：两端同值，改一端必须同步另一端
	['--cst-palette-card-fallback-start', ['cardFallbackStart']],
	['--cst-palette-card-fallback-mid', ['cardFallbackMid']]
];

// ── 合成色规则：ets 侧为不透明 hex = CSS 半透明色按 alpha 叠加底色的结果 ──
// ArkTS 无法表达「引用式透明叠加」，只能预合成不透明色；alpha 或底色一变即漂移，
// 故在此按同一公式复算校验（容差 ±1，四舍五入边界）。
//   blend(fg, bg, a) = round(fg*a + bg*(1-a)) 逐通道
const COMPOSED = [
	// accent-soft（10%~14% accent）叠 page-bg
	['accentMuted', '--cst-palette-accent-soft', '--cst-palette-page-bg'],
	// 底部导航 active 指示器：accent @ --cst-palette-opacity-active(0.13) 叠 page-bg
	// （nav 玻璃底 = surface-panel 90% over page，预合成近似 page-bg）
	['tabBarActiveBackground', '--cst-palette-accent-primary@opacity-active', '--cst-palette-page-bg']
];

function blendColor(fg, bg) {
	// fg/bg: #rrggbbaa；返回不透明 #rrggbbaa（a=ff）
	const a = parseInt(fg.slice(7, 9), 16) / 255;
	const mix = (i) =>
		Math.round(parseInt(fg.slice(1 + i * 2, 3 + i * 2), 16) * a + parseInt(bg.slice(1 + i * 2, 3 + i * 2), 16) * (1 - a));
	const near = (v, t) => Math.abs(v - t) <= 1;
	return { hex: `#${[0, 1, 2].map((i) => mix(i).toString(16).padStart(2, '0')).join('')}ff`, near };
}

function nearColor(a, b) {
	if (a.length !== 9 || b.length !== 9) return false;
	for (let i = 1; i <= 6; i += 2) {
		if (Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) > 1) return false;
	}
	return a.slice(7, 9) === b.slice(7, 9);
}

// ── 鸿蒙语义基础表面 token 与 Web/Android/Figma 对齐（C45）──
// 鸿蒙 ColorConfig.surfaceSubtle / surfaceElevated / inputBackgroundColor 须等于 Web token：
//   surfaceSubtle        = --cst-surface-subtle = 92% surface-primary(palette-bg) + 8% text-primary(palette-text)
//   surfaceElevated      = --cst-surface-raised = light: surface-primary；dark: 86% surface-primary + 14% text-primary
//   inputBackgroundColor = --cst-field-bg (= surface-primary)
//   surfaceToggleOff    = --cst-surface-toggle-off（rgba(120,120,128,0.22)）
//   surfaceToggleThumb  = --cst-surface-toggle-thumb (= surface-panel：light surface-primary / dark 90% + 10%)
// 容差 ±1/255（与 checkComposed 同口径）；Android gen-android 与 Figma C43 已锁同一 token。
function checkHarmonySemanticSurfaces(cssThemes, arkPalettes) {
	const problems = [];
	const tokenModel = buildTokenModel();
	for (const theme of THEMES) {
		for (const mode of MODES) {
			const ark = arkPalettes[`${theme}_${mode}`];
			if (!ark) continue;
			const primary = cssThemes[theme][mode]['--cst-palette-bg'];
			const text = cssThemes[theme][mode]['--cst-palette-text'];
			if (!primary || !text) continue;
			const p6 = primary.slice(0, 7);
			const t6 = text.slice(0, 7);
			const rawToggleOff = cssThemes[theme][mode].__raw__ && cssThemes[theme][mode].__raw__['--cst-surface-toggle-off'];
			const toggleOffExpected = rawToggleOff ? normalizeColor(rawToggleOff) : null;
			// surface-island：直接取 gen-android 的 Web CSS 求值模型（与 Android design-tokens / Tokens.kt 同源），避免硬编码；
			// light vibrant/inkwash = surface-primary@86%（alpha）、forest light = 92%+8%、dark vibrant = CSS 固定 #181E2B、forest/inkwash dark = 94%+6%
			const islandExpected = tokenModel.themes[theme][mode].semantic['surface-island'];
			const expected = [
				['surfaceSubtle', `${mixHex(p6, t6, 0.92)}ff`, '--cst-surface-subtle (92% surface-primary + 8% text-primary)'],
				['surfaceElevated', `${mode === 'light' ? p6 : mixHex(p6, t6, 0.86)}ff`, '--cst-surface-raised (light surface-primary / dark 86% + 14%)'],
				['surfaceBackground', `${p6}ff`, '--cst-surface-primary (= palette-bg)'],
				['surfaceIsland', islandExpected, '--cst-surface-island (Web/Figma/Android canonical)'],
				['inputBackgroundColor', `${p6}ff`, '--cst-field-bg (= surface-primary)'],
				['inputBackgroundDisabled', tokenModel.themes[theme][mode].semantic['field-bg-disabled'], '--cst-field-bg-disabled (= surface-subtle)'],
				...(toggleOffExpected ? [['surfaceToggleOff', toggleOffExpected, '--cst-surface-toggle-off']] : []),
				['surfaceToggleThumb', `${mode === 'light' ? p6 : mixHex(p6, t6, 0.9)}ff`, '--cst-surface-toggle-thumb (= surface-panel: light surface-primary / dark 90% + 10%)'],
				['buttonSecondaryBackground', `${p6}ff`, '--cst-surface-primary (次级按钮底 = surface-primary)'],
				['buttonSecondaryText', `${t6}ff`, '--cst-palette-text (= text-primary)'],
				['sheetBackground', `${mode === 'light' ? p6 : mixHex(p6, t6, 0.9)}ff`, '--cst-surface-panel (light surface-primary / dark 90% + 10%)'],
				['borderStrongColor', tokenModel.themes[theme][mode].semantic['border-strong'], '--cst-border-strong (Web/Figma border-strong)'],
				['accentBorderSoft', tokenModel.themes[theme][mode].semantic['accent-border-soft'], '--cst-accent-border-soft (Web/Figma accent-border-soft)']
			];
			for (const [field, exp, desc] of expected) {
				const actual = ark[field];
				if (actual === undefined) {
					problems.push(`${theme}_${mode}: ColorConfig 缺少字段 ${field}（对应 ${desc}）`);
				} else if (!nearColor(actual, exp)) {
					problems.push(`${theme}_${mode}: ColorConfig.${field}(${actual.slice(0, 7)}) ≠ ${desc}(${exp.slice(0, 7)})`);
				}
			}
		}
	}
	return problems;
}

function checkComposed(theme, mode, ark) {
	const problems = [];
	const vars = cssThemes[theme][mode];
	for (const [field, fgVar, bgVar] of COMPOSED) {
		let fg = vars[fgVar];
		let fgDesc = fgVar;
		if (fgVar.includes('@')) {
			// accent-primary @ opacity-active：从 CSS 原文抓透明度档
			const [baseVar, opacityName] = fgVar.split('@');
			const css = readFileSync(join(frontendRoot, `src/styles/theme/themes/${theme}.css`), 'utf8');
			const blockStart = css.indexOf(mode === 'light' ? `.${theme} {` : `.${theme}.dark {`);
			const blockEnd = css.indexOf('\n}', blockStart);
			const block = css.slice(blockStart, blockEnd < 0 ? undefined : blockEnd);
			const om = block.match(new RegExp(`--cst-palette-${opacityName}:\\s*([\\d.]+)`));
			if (!om) { problems.push(`${theme}_${mode}: CSS 缺少 --cst-palette-${opacityName}`); continue; }
			const base = vars[baseVar];
			if (!base) continue;
			const alpha = Math.round(Number(om[1]) * 255).toString(16).padStart(2, '0');
			fg = base.slice(0, 7) + alpha;
			fgDesc = `${baseVar}@${om[1]}`;
		}
		const bg = vars[bgVar];
		if (!fg || !bg) continue;
		const expected = blendColor(fg, bg).hex;
		const actual = ark[field];
		if (actual === undefined) {
			problems.push(`${theme}_${mode}: ColorConfig 缺少字段 ${field}（合成自 ${fgDesc} over ${bgVar}）`);
		} else if (!nearColor(actual, expected)) {
			problems.push(
				`${theme}_${mode}: ColorConfig.${field}(${actual.slice(0, 7)}) ≠ 预合成 ${fgDesc} over ${bgVar}(${expected.slice(0, 7)})`
			);
		}
	}
	return problems;
}

const THEMES = ['vibrant', 'forest', 'inkwash'];
// ets 侧常量前缀映射：前端 forest(清野) ≡ harmonyapp default_clean（accent #3D7A55 同源）；
// harmonyapp 另有 figma_neu 开发用主题，前端无对应，不纳入校验。
const ETS_PREFIX = { vibrant: 'VIBRANT', forest: 'DEFAULT_CLEAN', inkwash: 'INKWASH' };
const MODES = ['light', 'dark'];

// ── 归一化：rgba(r,g,b,a) / #RGB / #RRGGBB / #RRGGBBAA / 带空格 → 统一 #RRGGBBAA（小写）──
function normalizeColor(raw) {
	let s = raw.trim().toLowerCase();
	const rgba = s.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
	if (rgba) {
		const [r, g, b] = [rgba[1], rgba[2], rgba[3]].map((v) => Number(v).toString(16).padStart(2, '0'));
		const alpha = rgba[4] === undefined ? 1 : Number(rgba[4]);
		return `#${r}${g}${b}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;
	}
	if (/^#[0-9a-f]{3}$/.test(s)) {
		s = `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
	}
	if (/^#[0-9a-f]{6}$/.test(s)) return `${s}ff`;
	if (/^#[0-9a-f]{8}$/.test(s)) return s;
	return null; // 无法解析（如 var() 引用）—— 由调用方跳过
}

// ── 解析 frontend themes css：{ theme: { mode: { var: normalized } } } ──
function parseThemeCSS(theme) {
	const css = readFileSync(join(frontendRoot, `src/styles/theme/themes/${theme}.css`), 'utf8');
	const result = { light: {}, dark: {} };
	// light 块：`.vibrant {` 到 `.vibrant.dark {`；dark 块：其后到配对结束
	const lightStart = css.indexOf(`.${theme} {`);
	const darkStart = css.indexOf(`.${theme}.dark {`);
	if (lightStart < 0 || darkStart < 0) throw new Error(`${theme}.css 缺少 .${theme}{} 或 .${theme}.dark{} 块`);
	const lightBlock = css.slice(lightStart, darkStart);
	const darkEnd = css.indexOf('\n}', darkStart);
	const darkBlock = css.slice(darkStart, darkEnd < 0 ? undefined : darkEnd);
	const rawKeyRe = /--cst-(surface-subtle|surface-panel|surface-toggle-off|surface-toggle-thumb|accent-soft-bg|status-online-bg|status-danger-bg|status-warning-bg)\s*:\s*([^;]+);/g;
	const rawLight = {};
	for (const m of lightBlock.matchAll(rawKeyRe)) rawLight[`--cst-${m[1]}`] = m[2].trim();
	const rawDark = { ...rawLight };
	for (const m of darkBlock.matchAll(rawKeyRe)) rawDark[`--cst-${m[1]}`] = m[2].trim();
	for (const [mode, block] of [
		['light', lightBlock],
		['dark', darkBlock]
	]) {
		for (const m of block.matchAll(/--cst-palette-([\w-]+):\s*([^;]+);/g)) {
			const normalized = normalizeColor(m[2]);
			if (normalized) result[mode][`--cst-palette-${m[1]}`] = normalized;
		}
	}
	result.light.__raw__ = rawLight;
	result.dark.__raw__ = rawDark;
	return result;
}

// ── 解析 harmonyapp ThemeConstants.ets：{ THEME_MODE: { field: normalized } } ──
function parseArkPalettes() {
	const ets = readFileSync(harmonyTheme, 'utf8');
	const palettes = {};
	for (const m of ets.matchAll(
		/static readonly (VIBRANT_LIGHT|VIBRANT_DARK|DEFAULT_CLEAN_LIGHT|DEFAULT_CLEAN_DARK|INKWASH_LIGHT|INKWASH_DARK)_COLORS: ColorConfig = \{([\s\S]*?)\n  \};/g
	)) {
		const [, constName, body] = m;
		const fields = {};
		for (const f of body.matchAll(/(\w+):\s*'([^']+)'/g)) {
			const raw = f[2].toLowerCase();
			let normalized = normalizeColor(raw);
			if (normalized && /^#[0-9a-f]{8}$/.test(raw)) {
				// ArkTS 8 位 hex 为 #AARRGGBB（alpha 前置），与本脚本标准 #RRGGBBAA 相反
				normalized = `#${raw.slice(3, 9)}${raw.slice(1, 3)}`;
			}
			if (normalized) fields[f[1]] = normalized;
		}
		// 常量名（如 DEFAULT_CLEAN_LIGHT）→ 主题族/明暗 归一到前端命名（forest_light 等）
		const key = constName
			.replace('DEFAULT_CLEAN', 'forest')
			.replace('VIBRANT', 'vibrant')
			.replace('INKWASH', 'inkwash')
			.toLowerCase();
		palettes[key] = fields;
	}
	return palettes;
}

// ── 前端主题选择器 swatch 校验：THEME_OPTIONS.swatch 必须等于该主题 light accent ──
function checkSwatches(cssThemes) {
	const store = readFileSync(join(frontendRoot, 'src/stores/theme.svelte.ts'), 'utf8');
	const problems = [];
	for (const m of store.matchAll(/\{ id: '(\w+)',[^}]*swatch: '(#[0-9a-fA-F]{6})'/g)) {
		const [, id, swatch] = m;
		const accent = cssThemes[id]?.light['--cst-palette-accent-primary'];
		if (!accent) {
			problems.push(`主题 ${id} 缺少 light accent-primary 定义`);
			continue;
		}
		if (normalizeColor(swatch) !== accent) {
			problems.push(`THEME_OPTIONS[${id}].swatch ${swatch} 与 themes/${id}.css accent-primary ${accent.slice(0, 7)} 不一致`);
		}
	}
	return problems;
}

// ── on-soft 合成底对比度：`--cst-text-{accent,status-*-on-soft}`（80/20）压在语义淡底上的最差软底 ──
// 头像占位（Avatar.svelte）= accent-soft-bg 叠 surface-subtle；弹层选中项/危险区（ReportDialog、
// GroupSettingsSheet 等）= 淡底叠 surface-panel。两者都比 page-bg 亮（暗色主题尤甚）；状态淡底
// 同时检查全量与 /50 档（Badge / 行内按钮使用 bg-danger-bg/50）。必须逐主题/明暗复算 ≥4.5。
function hexToRgb(hex) {
	const h = hex.replace('#', '').slice(0, 6);
	return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgbToHex([r, g, b]) {
	return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}
function mixHex(a, b, m) {
	const [ar, ag, ab] = hexToRgb(a);
	const [br, bg, bb] = hexToRgb(b);
	return rgbToHex([ar * m + br * (1 - m), ag * m + bg * (1 - m), ab * m + bb * (1 - m)]);
}
function blendWithAlpha(fg, alpha, bg) {
	const [fr, fg2, fb] = hexToRgb(fg);
	const [br, bg2, bb] = hexToRgb(bg);
	return rgbToHex([fr * alpha + br * (1 - alpha), fg2 * alpha + bg2 * (1 - alpha), fb * alpha + bb * (1 - alpha)]);
}
function contrastRatio(a, b) {
	const lum = (hex) => {
		const [r, g, bl] = hexToRgb(hex).map((v) => {
			const s = v / 255;
			return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
	};
	const la = lum(a);
	const lb = lum(b);
	return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function evalSurface(raw, vars) {
	if (!raw) return null;
	const s = raw.trim();
	const primary = vars['--cst-palette-bg'];
	const text = vars['--cst-palette-text'];
	if (!primary || !text) return null;
	if (/^var\(--cst-surface-primary\)$/.test(s)) return primary.slice(0, 7);
	const m = s.match(/^color-mix\(in srgb,\s*var\(--cst-surface-primary\)\s+([\d.]+)%,\s*var\(--cst-text-primary\)(?:\s+([\d.]+)%)?\)$/);
	if (!m) return null;
	const p = Number(m[1]);
	const q = m[2] === undefined ? 100 - p : Number(m[2]); // CSS 只写一个百分比时另一侧补足 100%
	return mixHex(primary.slice(0, 7), text.slice(0, 7), p / (p + q));
}
function parseTintPercent(raw, paletteVar) {
	if (!raw) return NaN;
	const m = raw.match(/color-mix\(in\s+srgb,\s*var\(--cst-palette-([\w-]+)\)\s+([\d.]+)%,\s*transparent\)/);
	if (!m) return NaN;
	if (paletteVar && `--cst-palette-${m[1]}` !== paletteVar) return NaN;
	return Number(m[2]) / 100;
}
function checkSoftTintContrast(theme, mode) {
	const problems = [];
	const vars = cssThemes[theme][mode];
	const text = vars['--cst-palette-text'];
	if (!text) return problems;
	const raw = vars.__raw__ || {};
	const surfaces = {};
	for (const surfaceName of ['surface-subtle', 'surface-panel']) {
		const surfaceRaw = raw['--cst-' + surfaceName];
		const surface = evalSurface(surfaceRaw, vars);
		if (surface === null) {
			problems.push(`${theme}_${mode}: 无法解析 --cst-${surfaceName}（需为 var(--cst-surface-primary) 或 surface-primary/text-primary 百分比 color-mix，实际：${surfaceRaw || '缺失'}）`);
			continue;
		}
		surfaces[surfaceName] = surface;
	}
	const cases = [];
	const accent = vars['--cst-palette-accent-primary'];
	if (accent) {
		cases.push(
			{ cat: 'accent', fg: accent, tintName: 'accent-soft-bg', surfaceName: 'surface-subtle', surface: surfaces['surface-subtle'], alpha: parseTintPercent(raw['--cst-accent-soft-bg'], '--cst-palette-accent-primary') },
			{ cat: 'accent', fg: accent, tintName: 'accent-soft', surfaceName: 'surface-panel', surface: surfaces['surface-panel'], alpha: vars['--cst-palette-accent-soft'] ? parseInt(vars['--cst-palette-accent-soft'].slice(7, 9), 16) / 255 : NaN }
		);
	}
	for (const [cat, paletteKey, tintKey] of [
		['online', 'online', '--cst-status-online-bg'],
		['warning', 'warning', '--cst-status-warning-bg'],
		['danger', 'hot', '--cst-status-danger-bg']
	]) {
		const fg = vars['--cst-palette-' + paletteKey];
		if (!fg) continue;
		const alpha = parseTintPercent(raw[tintKey], '--cst-palette-' + paletteKey);
		if (!Number.isFinite(alpha)) {
			problems.push(`${theme}_${mode}: 无法解析 ${tintKey} 透明度（需为 color-mix(srgb, var(--cst-palette-${paletteKey}) N%, transparent)，实际：${raw[tintKey] || '缺失'}）`);
			continue;
		}
		for (const surfaceName of Object.keys(surfaces)) {
			cases.push({ cat, fg, tintName: tintKey.replace('--cst-', ''), surfaceName, surface: surfaces[surfaceName], alpha });
		}
	}
	for (const c of cases) {
		if (!c.surface) continue;
		if (!Number.isFinite(c.alpha)) {
			problems.push(`${theme}_${mode}: 无法解析 ${c.tintName} 透明度`);
			continue;
		}
		const onSoft = mixHex(c.fg.slice(0, 7), text.slice(0, 7), 0.8);
		for (const mul of [1, 0.5]) {
			const alpha = c.alpha * mul;
			const bg = blendWithAlpha(c.fg.slice(0, 7), alpha, c.surface);
			const ratio = contrastRatio(onSoft, bg);
			if (ratio < 4.5) {
				problems.push(`${theme}_${mode}: ${c.cat} on-soft(${onSoft}) 压 ${c.tintName}(${Math.round(alpha * 100)}%) over ${c.surfaceName}(${c.surface}→${bg}) 对比度 ${ratio.toFixed(2)} < 4.5`);
			}
		}
	}
	return problems;
}

const cssThemes = {};
for (const theme of THEMES) cssThemes[theme] = parseThemeCSS(theme);
const arkPalettes = parseArkPalettes();

const problems = [];
for (const theme of THEMES) {
	for (const mode of MODES) {
		const ark = arkPalettes[`${theme}_${mode}`];
		if (!ark) {
			problems.push(`ThemeConstants.ets 缺少 ${ETS_PREFIX[theme]}_${mode.toUpperCase()}_COLORS`);
			continue;
		}
		for (const [cssVar, arkFields] of MAPPING) {
			const cssValue = cssThemes[theme][mode][cssVar];
			if (!cssValue) continue; // 该主题未定义此 palette 变量（如个别主题无 map-*）
			for (const field of arkFields) {
				const arkValue = ark[field];
				if (arkValue === undefined) {
					problems.push(`${theme}_${mode}: ColorConfig 缺少字段 ${field}（对应 ${cssVar}）`);
				} else if (arkValue !== cssValue) {
					problems.push(
						`${theme}_${mode}: ${cssVar}(${cssValue.slice(0, 7)}) ≠ ColorConfig.${field}(${arkValue.slice(0, 7)})`
					);
				}
			}
		}
	}
	for (const mode of MODES) {
		problems.push(...checkComposed(theme, mode, arkPalettes[`${theme}_${mode}`]));
		problems.push(...checkSoftTintContrast(theme, mode));
	}
}
problems.push(...checkHarmonySemanticSurfaces(cssThemes, arkPalettes));
problems.push(...checkSwatches(cssThemes));

// ── 设置页主题预览防漂移（C44）：三端色点语义统一为「目标主题主色 / 次级面 / 画布」
//    固定目标档：vibrant → dark 档（vibrant_dark / vibrant-dark），forest/inkwash → light 档。
//    - Web：容器挂目标主题 class（vibrant dark / opt.id），三点直接读 palette CSS 变量；
//      语义变量（--cst-surface-*）在 :root 已求值，嵌套作用域不重解析，次级点须由
//      palette-bg/palette-text 按 92/8 复算 surface-subtle，禁止写死 hex / accent-soft。
//    - 鸿蒙：SettingsThemeSegmentCard 取固定目标调色板（getPaletteById）并用 mixOpaque(92/8)
//      复算次级面（ColorConfig 同名旧字段与 Web token 不同值，不直接复用）。
//    - Android：ThemeOptionCard 取 Tokens.Semantic 目标档，三色为 accentDefault /
//      surfaceSubtle / surfacePage（旧版主色/画布/在线绿已废弃）。
function checkPreviewDerivation() {
	const problems = [];
	const web = readFileSync(join(frontendRoot, 'src/routes/(app)/settings/AppearanceSection.svelte'), 'utf8');
	if (/#[0-9a-fA-F]{6}\b/.test(web)) {
		problems.push('AppearanceSection.svelte 出现字面 hex 预览色：预览三色须改读 palette CSS 变量，禁止写死色值');
	}
	for (const varName of ['--cst-palette-accent-primary', '--cst-palette-bg', '--cst-palette-text', '--cst-palette-page-bg']) {
		if (!web.includes('var(' + varName + ')')) {
			problems.push('AppearanceSection.svelte 缺少预览色变量引用 var(' + varName + ')');
		}
	}
	const subtleMix = 'color-mix(in srgb, var(--cst-palette-bg) 92%, var(--cst-palette-text) 8%)';
	if (!web.includes(subtleMix)) {
		problems.push('AppearanceSection.svelte 预览次级点须按 ' + subtleMix + ' 复算 surface-subtle（嵌套目标作用域下语义变量不会重解析）');
	}
	if (!web.includes("'vibrant dark'") || !web.includes('opt.id')) {
		problems.push('AppearanceSection.svelte 预览容器缺少目标主题作用域 class（vibrant dark / opt.id）：三色须按目标主题而非当前主题解析');
	}
	const harmony = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/settings/pages/SettingsSupport.ets'), 'utf8');
	const hStart = harmony.indexOf('export struct SettingsThemeSegmentCard');
	const hEnd = hStart >= 0 ? harmony.indexOf('@Component', hStart + 10) : -1;
	const hBlock = hStart >= 0 ? harmony.slice(hStart, hEnd > hStart ? hEnd : undefined) : '';
	if (!hBlock) {
		problems.push('SettingsSupport.ets 缺少 SettingsThemeSegmentCard 主题预览卡');
	} else {
		for (const target of ["getPaletteById('vibrant_dark')", "getPaletteById('default_clean_light')", "getPaletteById('inkwash_light')"]) {
			if (!hBlock.includes(target)) problems.push('SettingsThemeSegmentCard 预览缺少固定目标调色板 ' + target);
		}
		if (hBlock.includes('getThemePalette().surfaceSubtle')) {
			problems.push('SettingsThemeSegmentCard 次级色点不得直接取 ColorConfig.surfaceSubtle（与 Web --cst-surface-subtle 不同值），须用 mixOpaque 92/8 复算');
		}
		if (!hBlock.includes('mixOpaque') || !hBlock.includes('0.92') || !hBlock.includes('0.08')) {
			problems.push('SettingsThemeSegmentCard 次级色点须用 AppThemeVisuals.mixOpaque(..., 0.92, ..., 0.08) 复算 surface-subtle');
		}
		for (const token of ['accentBackground', 'pageBackground', 'EMPHASIZED', 'MUTED']) {
			if (!hBlock.includes(token)) problems.push('SettingsThemeSegmentCard 缺少预览色 token 引用 ' + token);
		}
	}
	const android = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/SettingsScreen.kt'), 'utf8');
	const aStart = android.indexOf('private fun ThemeOptionCard(');
	const aEnd = aStart >= 0 ? android.indexOf('@Composable', aStart + 10) : -1;
	const aBlock = aStart >= 0 ? android.slice(aStart, aEnd > aStart ? aEnd : undefined) : '';
	if (!aBlock) {
		problems.push('SettingsScreen.kt 缺少 ThemeOptionCard 主题预览卡');
	} else {
		for (const target of ['Tokens.Semantic.VibrantDark', 'Tokens.Semantic.ForestLight', 'Tokens.Semantic.InkwashLight']) {
			if (!aBlock.includes(target)) problems.push('ThemeOptionCard 预览缺少固定目标调色板 ' + target);
		}
		for (const token of ['accentDefault', 'surfaceSubtle', 'surfacePage', '0.8f', '0.5f']) {
			if (!aBlock.includes(token)) problems.push('ThemeOptionCard 缺少预览色 token 引用 ' + token);
		}
		if (aBlock.includes('palette.online') || aBlock.includes('Tokens.Palette.')) {
			problems.push('ThemeOptionCard 仍使用旧预览口径（Palette.* / online）；须改为 Tokens.Semantic 目标档的 accentDefault/surfaceSubtle/surfacePage');
		}
		if (/#[0-9a-fA-F]{6}|Color\(0x/.test(aBlock)) {
			problems.push('ThemeOptionCard 出现字面色值：预览色须取 Tokens.Semantic token');
		}
	}
	return problems;
}
// ── 控件表面接线（C47）：sheetBackground / buttonSecondaryBackground 三端 + Figma 同口径静态拦截 ──
//   Web：Dialog.Content / SheetShell 弹层底 bg-surface-panel；button.svelte secondary = surface-primary + border-default + shadow-raised-sm。
//   鸿蒙：SystemButton secondary = 1px borderColor + surfaceShadow；所有 bindSheet 弹层容器与内层根节点统一 sheetBackground；
//        已移除未消费字段 quickActionBackgroundColor / quickAction 视觉样式。
//   Android：HotSpotColors.panel = semantic.surfacePanel；全部 ModalBottomSheet containerColor = colors.panel。
// ── 实底 danger 按钮文字对比度（C53）──
// Web button.svelte danger = bg-status-danger + text-text-on-accent；Android SystemButton DANGER = colors.textOnAccent；
// Figma Button/danger/* 文字绑 text-on-accent；鸿蒙 SystemButton danger 原硬编码 COLOR.WHITE（暗色亮 danger 上 2.10–2.77:1 < 4.5），
// 改走 palette.accentText（= text-on-accent）。此处按 6 模式复算 text-on-accent / status-danger 对比度 ≥ 4.5。
// 注：semantic.css 中 --cst-text-on-accent: var(--cst-palette-on-accent)、--cst-status-danger: var(--cst-palette-hot)
// （14/79 行），且 themes/*.css 不覆写这两个语义别名，故直接读 palette 值与按钮实际渲染同源。
function checkDangerButtonContrast(cssThemes) {
	const problems = [];
	let min = Infinity;
	let minPair = '';
	let checked = 0;
	for (const theme of THEMES) {
		for (const mode of MODES) {
			const vars = cssThemes[theme][mode];
			const bg = vars && vars['--cst-palette-hot'];
			const fg = vars && vars['--cst-palette-on-accent'];
			if (!bg || !fg) {
				problems.push(`${theme}_${mode}: 缺少 --cst-palette-hot 或 --cst-palette-on-accent（danger 实底文字对比度无法复算）`);
				continue;
			}
			const ratio = contrastRatio(fg.slice(0, 7), bg.slice(0, 7));
			checked++;
			if (ratio < 4.5) {
				problems.push(`${theme}_${mode}: danger 实底文字 text-on-accent(${fg.slice(0, 7)}) 压 status-danger(${bg.slice(0, 7)}) 对比度 ${ratio.toFixed(2)} < 4.5`);
			}
			if (ratio < min) {
				min = ratio;
				minPair = `${theme}_${mode}`;
			}
		}
	}
	return { problems, checked, min, minPair };
}

function checkCrossPlatformControlSurfaces() {
	const problems = [];
	const mustInclude = (label, text, needle) => {
		if (!text.includes(needle)) problems.push(`${label} 缺少 ${needle}`);
	};
	const mustExclude = (label, text, needle) => {
		if (text.includes(needle)) problems.push(`${label} 仍包含 ${needle}（应改用 canonical 表面）`);
	};
	const extractFnBlock = (text, sig) => {
		const start = text.indexOf(sig);
		if (start < 0) return '';
		const open = text.indexOf('{', start);
		if (open < 0) return '';
		let depth = 0;
		for (let i = open; i < text.length; i++) {
			if (text[i] === '{') depth++;
			else if (text[i] === '}') { depth--; if (depth === 0) return text.slice(start, i + 1); }
		}
		return '';
	};
	// 词法级剥离 Kotlin 注释与字符串：避免 "http://" 后同行代码被误删、或字符串/注释里的 Switch( 误报
	const stripKotlinTrivia = (text) => {
		let out = '';
		let i = 0;
		const n = text.length;
		while (i < n) {
			const ch = text[i];
			const next = text[i + 1];
			if (ch === '/' && next === '/') {
				while (i < n && text[i] !== '\n') i++;
				out += ' ';
				continue;
			}
			if (ch === '/' && next === '*') {
				i += 2;
				while (i < n && !(text[i] === '*' && text[i + 1] === '/')) i++;
				i += 2;
				out += ' ';
				continue;
			}
			if (ch === '"') {
				if (text[i + 1] === '"' && text[i + 2] === '"') {
					i += 3;
					while (i < n && !(text[i] === '"' && text[i + 1] === '"' && text[i + 2] === '"')) i++;
					i += 3;
					out += ' ';
					continue;
				}
				i++;
				while (i < n) {
					if (text[i] === '\\') { i += 2; continue; }
					if (text[i] === '"') { i++; break; }
					if (text[i] === '\n') break;
					i++;
				}
				out += ' ';
				continue;
			}
			if (ch === "'") {
				let j = i + 1;
				if (text[j] === '\\') j += 2; else j++;
				if (text[j] === "'") { out += ' '; i = j + 1; continue; }
			}
			out += ch;
			i++;
		}
		return out;
	};
	const extractCalls = (text, sig) => {
		const calls = [];
		let i = 0;
		while (true) {
			const j = text.indexOf(sig, i);
			if (j < 0) break;
			const prev = j > 0 ? text[j - 1] : '';
			if (/[A-Za-z0-9_]/.test(prev)) { i = j + sig.length; continue; }
			let depth = 0;
			let k = j + sig.length - 1;
			for (; k < text.length; k++) {
				if (text[k] === '(') depth++;
				else if (text[k] === ')') { depth--; if (depth === 0) break; }
			}
			calls.push(text.slice(j, k + 1));
			i = k + 1;
		}
		return calls;
	};
	// Web
	const sheetShell = readFileSync(join(frontendRoot, 'src/components/overlays/SheetShell.svelte'), 'utf8');
	mustInclude('Web SheetShell.svelte', sheetShell, 'bg-surface-panel');
	const dialogContent = readFileSync(join(frontendRoot, 'src/components/ui/dialog/content.svelte'), 'utf8');
	mustInclude('Web dialog/content.svelte', dialogContent, 'bg-surface-panel');
	const button = readFileSync(join(frontendRoot, 'src/components/ui/button.svelte'), 'utf8');
	const secondaryMatch = button.match(/secondary:\s*'([^']+)'/);
	if (!secondaryMatch) {
		problems.push('Web button.svelte 缺少 secondary 变体定义');
	} else {
		mustInclude('Web button.svelte secondary', secondaryMatch[1], 'bg-surface-primary');
		mustInclude('Web button.svelte secondary', secondaryMatch[1], 'border-border-default');
		mustInclude('Web button.svelte secondary', secondaryMatch[1], 'shadow-raised-sm');
	}
	const dangerMatch = button.match(/danger:\s*'([^']+)'/);
	if (!dangerMatch) {
		problems.push('Web button.svelte 缺少 danger 变体定义');
	} else {
		mustInclude('Web button.svelte danger', dangerMatch[1], 'bg-status-danger');
		mustInclude('Web button.svelte danger', dangerMatch[1], 'text-text-on-accent');
		if (dangerMatch[1].includes('text-white')) problems.push('Web button.svelte danger 不得使用 text-white（须 text-text-on-accent，暗色主题翻转深字）');
	}
	const outlineMatch = button.match(/outline:\s*'([^']+)'/);
	if (!outlineMatch) {
		problems.push('Web button.svelte 缺少 outline 变体定义');
	} else {
		mustInclude('Web button.svelte outline', outlineMatch[1], 'text-text-primary');
		mustInclude('Web button.svelte outline', outlineMatch[1], 'border-border-default');
		mustInclude('Web button.svelte outline', outlineMatch[1], 'hover:border-border-strong');
	}
	// 鸿蒙
	const harmonyButton = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemButton.ets'), 'utf8');
	const bwStart = harmonyButton.indexOf('private getBorderWidth()');
	const bcStart = harmonyButton.indexOf('private getBorderColor()');
	const gwStart = harmonyButton.indexOf('private getShadow()');
	const bwBlock = bwStart >= 0 ? harmonyButton.slice(bwStart, bcStart > bwStart ? bcStart : undefined) : '';
	const bcBlock = bcStart >= 0 ? harmonyButton.slice(bcStart, gwStart > bcStart ? gwStart : undefined) : '';
	const giStart = harmonyButton.indexOf('private isInteractive()');
	const gwBlock = gwStart >= 0 ? harmonyButton.slice(gwStart, giStart > gwStart ? giStart : undefined) : '';
	if (!bwBlock || !bcBlock || !gwBlock) {
		problems.push('鸿蒙 SystemButton.ets 缺少 getBorderWidth/getBorderColor/getShadow 方法块');
	} else {
		if (!bwBlock.includes("'outline'") || !bwBlock.includes("'secondary'") || !bwBlock.includes('BORDER_WIDTH.HAIRLINE')) problems.push('鸿蒙 SystemButton secondary/outline 须为 1px 描边（BORDER_WIDTH.HAIRLINE，对齐 Web 1px / Android 1dp / Figma 1px）');
		if (bwBlock.includes('BORDER_WIDTH.REGULAR')) problems.push('鸿蒙 SystemButton secondary/outline 不得使用 BORDER_WIDTH.REGULAR（1.5px）');
		if (!/if \(this\.variant === 'outline' \|\| this\.variant === 'secondary'\)\s*\{\s*return p\.borderColor;\s*\}/.test(bcBlock)) {
			problems.push('鸿蒙 SystemButton outline/secondary 描边色须为 p.borderColor（border-default，对齐 Web outline/secondary）');
		}
		if (!gwBlock.includes("'secondary'") || !gwBlock.includes('p.surfaceShadow')) problems.push('鸿蒙 SystemButton secondary 静态投影应为 surfaceShadow（对齐 Web shadow-raised-sm）');
	}
	const hbStart = harmonyButton.indexOf('private getHoverOverlayBackground()');
	const hbEnd = hbStart >= 0 ? harmonyButton.indexOf('private getHoverBorderColor()', hbStart) : -1;
	const hbBlock = hbStart >= 0 && hbEnd > hbStart ? harmonyButton.slice(hbStart, hbEnd) : '';
	if (!hbBlock || !hbBlock.includes("const transparentVariants = ['ghost'];") || hbBlock.includes("'outline'")) {
		problems.push('鸿蒙 SystemButton outline hover 不得铺 accentMuted 底（Web outline hover 仅描边加深；transparentVariants 仅保留 ghost）');
	}
	const hbcStart = harmonyButton.indexOf('private getHoverBorderColor()');
	const hbcEnd = hbcStart >= 0 ? harmonyButton.indexOf('private isInteractive()', hbcStart) : -1;
	const hbcBlock = hbcStart >= 0 && hbcEnd > hbcStart ? harmonyButton.slice(hbcStart, hbcEnd) : '';
	if (!hbcBlock || !hbcBlock.includes('p.floatingBorderColor') || !hbcBlock.includes("'secondary'") || !hbcBlock.includes("'outline'") || !hbcBlock.includes('p.borderStrongColor')) {
		problems.push('鸿蒙 SystemButton hover 描边须保留 ghost floatingBorderColor，且 secondary/outline 使用 p.borderStrongColor（对齐 Web hover:border-border-strong）');
	}

	const gtStart = harmonyButton.indexOf('private getTextColor()');
	const gtEnd = gtStart >= 0 ? harmonyButton.indexOf('private getBorderWidth()', gtStart) : -1;
	const gtBlock = gtStart >= 0 && gtEnd > gtStart ? harmonyButton.slice(gtStart, gtEnd) : '';
	if (!gtBlock) {
		problems.push('鸿蒙 SystemButton.ets 缺少 getTextColor 方法块');
	} else {
		// 去注释后再匹配，避免注释里出现 return / COLOR.WHITE 造成假通过或假失败
		const gtClean = gtBlock.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
		const dangerReturn = gtClean.match(/case 'danger':\s*return\s+([^;]+);/);
		if (!dangerReturn || dangerReturn[1].trim() !== 'p.accentText') {
			problems.push('鸿蒙 SystemButton danger 文字色须为 p.accentText（= text-on-accent，随明暗翻转；与 Web/Android/Figma 一致）');
		}
		if (gtClean.includes('DesignConstants.COLOR.WHITE')) {
			problems.push('鸿蒙 SystemButton getTextColor 不得硬编码 DesignConstants.COLOR.WHITE（暗色主题白字压亮 danger 仅 2.10–2.77:1 < 4.5）');
		}
		const outlineReturn = gtClean.match(/case 'outline':\s*return\s+([^;]+);/);
		if (!outlineReturn || outlineReturn[1].trim() !== 'p.textPrimary') {
			problems.push('鸿蒙 SystemButton outline 文字色须为 p.textPrimary（对齐 Web outline text-text-primary）');
		}
	}
	const chatActions = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/chat/components/ChatActionsSheet.ets'), 'utf8');
	mustInclude('鸿蒙 ChatActionsSheet.ets', chatActions, '.backgroundColor(this.sheetBackground)');
	mustExclude('鸿蒙 ChatActionsSheet.ets', chatActions, '.backgroundColor(this.surfaceBackground)');
	const msgActions = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/chat/components/MessageActionsSheet.ets'), 'utf8');
	mustInclude('鸿蒙 MessageActionsSheet.ets', msgActions, '.backgroundColor(this.sheetBackground)');
	mustExclude('鸿蒙 MessageActionsSheet.ets', msgActions, 'surfaceBackground');
	const dialog = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemDialog.ets'), 'utf8');
	mustInclude('鸿蒙 SystemDialog.ets', dialog, '.backgroundColor(this.getPalette().sheetBackground)');
	mustExclude('鸿蒙 SystemDialog.ets', dialog, '.backgroundColor(this.getPalette().surfaceBackground)');
	const toast = readFileSync(join(frontendRoot, 'src/components/overlays/ToastViewport.svelte'), 'utf8');
	mustInclude('Web ToastViewport.svelte', toast, 'bg-surface-panel/95');
	mustExclude('Web ToastViewport.svelte', toast, 'bg-surface-primary/95');
	const notifBanner = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/NotificationBanner.ets'), 'utf8');
	mustInclude('鸿蒙 NotificationBanner.ets', notifBanner, '.backgroundColor(this.getPalette().sheetBackground)');
	mustExclude('鸿蒙 NotificationBanner.ets', notifBanner, '.backgroundColor(this.getPalette().surfaceBackground)');
	const chatPage = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/chat/pages/ChatPage.ets'), 'utf8');
	if ((chatPage.match(/sheetBackground: this\.getCurrentThemePalette\(\)\.sheetBackground/g) || []).length < 2) {
		problems.push('鸿蒙 ChatPage.ets 两个操作弹层须传入 sheetBackground');
	}
	const desktopLayout = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/layout/DesktopLayout.ets'), 'utf8');
	if ((desktopLayout.match(/backgroundColor: this\.getPalette\(\)\.sheetBackground/g) || []).length < 2) {
		problems.push('鸿蒙 DesktopLayout.ets 两处 bindSheet 背景须改用 sheetBackground');
	}
	const themeSheetStart = desktopLayout.indexOf('ThemeSheetContent() {');
	const themeSheetEnd = themeSheetStart >= 0 ? desktopLayout.indexOf('@Builder', themeSheetStart + 10) : -1;
	const themeSheetBlock = themeSheetStart >= 0 ? desktopLayout.slice(themeSheetStart, themeSheetEnd > themeSheetStart ? themeSheetEnd : undefined) : '';
	if (!themeSheetBlock || !themeSheetBlock.includes('.backgroundColor(this.getPalette().sheetBackground)') || themeSheetBlock.includes('surfaceBackground')) {
		problems.push('鸿蒙 DesktopLayout.ThemeSheetContent 根背景须为 sheetBackground');
	}
	const sheetRootChecks = [
		['鸿蒙 GroupDetailPage.ets', 'harmonyapp/entry/src/main/ets/features/groups/pages/GroupDetailPage.ets', 12],
		['鸿蒙 GroupPage.ets', 'harmonyapp/entry/src/main/ets/features/groups/pages/GroupPage.ets', 4],
		['鸿蒙 GroupMemberListSheet.ets', 'harmonyapp/entry/src/main/ets/features/groups/components/GroupMemberListSheet.ets', 1],
		['鸿蒙 AnnouncementEditorSheet.ets', 'harmonyapp/entry/src/main/ets/features/groups/components/AnnouncementEditorSheet.ets', 1],
		['鸿蒙 GroupApplicationListSheet.ets', 'harmonyapp/entry/src/main/ets/features/groups/components/GroupApplicationListSheet.ets', 1]
	];
	for (const [label, rel, minSheet] of sheetRootChecks) {
		const text = readFileSync(join(repoRoot, rel), 'utf8');
		mustExclude(label, text, 'pageBackground');
		if ((text.match(/sheetBackground/g) || []).length < minSheet) problems.push(`${label} sheetBackground 引用不足 ${minSheet} 处`);
	}
	const harmonyTheme = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/core/theme/ThemeConstants.ets'), 'utf8');
	const harmonyTypes = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/core/theme/AppThemeTypes.ets'), 'utf8');
	const harmonyManager = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/core/theme/AppThemeManager.ets'), 'utf8');
	const harmonyVisuals = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/core/theme/AppThemeVisuals.ets'), 'utf8');
	for (const [label, text] of [['ThemeConstants.ets', harmonyTheme], ['AppThemeTypes.ets', harmonyTypes], ['AppThemeManager.ets', harmonyManager], ['AppThemeVisuals.ets', harmonyVisuals]]) {
		mustExclude('鸿蒙 ' + label, text, 'quickActionBackgroundColor');
		mustExclude('鸿蒙 ' + label, text, 'tabBarBackground');
	}
	mustExclude('鸿蒙 AppThemeVisuals.ets', harmonyVisuals, 'quickAction: {');
	if (!harmonyManager.includes('surfaceIsland: colors.surfaceIsland')) problems.push('鸿蒙 AppThemeManager.ets surfaceIsland 须映射 colors.surfaceIsland（ColorConfig 显式 token）');
	if (harmonyManager.includes('surfaceIsland: colors.isDarkTheme')) problems.push('鸿蒙 AppThemeManager.ets surfaceIsland 仍使用动态公式（vibrant_dark 算成 #1F232F），须改用 colors.surfaceIsland');
	const secondaryStyleStart = harmonyVisuals.indexOf('static getSecondaryButtonStyle');
	const secondaryStyleEnd = secondaryStyleStart >= 0 ? harmonyVisuals.indexOf('static getPrimaryButtonStyle', secondaryStyleStart) : -1;
	const secondaryStyleBlock = secondaryStyleStart >= 0 ? harmonyVisuals.slice(secondaryStyleStart, secondaryStyleEnd > secondaryStyleStart ? secondaryStyleEnd : undefined) : '';
	if (!secondaryStyleBlock || !secondaryStyleBlock.includes('borderColor: palette.borderColor') || !secondaryStyleBlock.includes('shadow: palette.surfaceShadow') || !secondaryStyleBlock.includes('buttonSecondaryBackground')) {
		problems.push('鸿蒙 AppThemeVisuals.getSecondaryButtonStyle 须使用 borderColor + surfaceShadow + buttonSecondaryBackground');
	}
	const tabStyleStart = harmonyVisuals.indexOf('static getTabBarVisualStyle');
	const tabStyleEnd = tabStyleStart >= 0 ? harmonyVisuals.indexOf('static getThemePreviewStyle', tabStyleStart) : -1;
	const tabStyleBlock = tabStyleStart >= 0 ? harmonyVisuals.slice(tabStyleStart, tabStyleEnd > tabStyleStart ? tabStyleEnd : undefined) : '';
	if (!tabStyleBlock || !tabStyleBlock.includes('backgroundColor: palette.surfaceIsland') || !tabStyleBlock.includes('borderColor: AppThemeVisuals.withAlphaFactor(palette.borderColor, 0.7)') || !tabStyleBlock.includes('activeBackgroundColor: palette.accentBackground')) {
		problems.push('鸿蒙 AppThemeVisuals.getTabBarVisualStyle 须使用 backgroundColor: palette.surfaceIsland / borderColor: withAlphaFactor(palette.borderColor, 0.7) / activeBackgroundColor: palette.accentBackground');
	}
	if (!harmonyVisuals.includes('static withAlphaFactor(') || !harmonyVisuals.includes('baseAlpha * factor')) {
		problems.push('鸿蒙 AppThemeVisuals 须提供 withAlphaFactor(hex, factor) 乘算 alpha（对齐 Web bg-surface-island/95 复合 alpha）');
	}
	const phoneLayout = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/layout/PhoneLayout.ets'), 'utf8');
	if ((phoneLayout.match(/AppThemeVisuals\.withAlphaFactor\(this\.getPalette\(\)\.surfaceIsland, 0\.95\)/g) || []).length < 2) {
		problems.push('鸿蒙 PhoneLayout.ets 手机/平板 Dock 背景须使用 withAlphaFactor(this.getPalette().surfaceIsland, 0.95)（对齐 Web bg-surface-island/95）');
	}
	mustExclude('鸿蒙 PhoneLayout.ets', phoneLayout, 'tabBarBackground');
	mustExclude('鸿蒙 PhoneLayout.ets', phoneLayout, 'floatingBorderColor');
	mustExclude('鸿蒙 PhoneLayout.ets', phoneLayout, 'tabBarActiveBackground');
	if ((phoneLayout.match(/\.border\(\{ width: DesignConstants\.BORDER_WIDTH\.HAIRLINE, color: AppThemeVisuals\.withAlphaFactor\(this\.getPalette\(\)\.borderColor, 0\.7\) \}\)/g) || []).length < 2) {
		problems.push('鸿蒙 PhoneLayout.ets 手机/平板 Dock 描边须使用 withAlphaFactor(borderColor, 0.7)（对齐 Web/Android border-default/70）');
	}
	const floatingTabStart = phoneLayout.indexOf('@Builder FloatingTabItem(');
	const floatingFabStart = floatingTabStart >= 0 ? phoneLayout.indexOf('@Builder FloatingFab()', floatingTabStart) : -1;
	const floatingTabBlock = floatingTabStart >= 0 ? phoneLayout.slice(floatingTabStart, floatingFabStart > floatingTabStart ? floatingFabStart : undefined) : '';
	if (!floatingTabBlock || !floatingTabBlock.includes('ICON_SIZE_MD') || !floatingTabBlock.includes('SEMIBOLD') || !floatingTabBlock.includes('RADIUS.FULL') || !floatingTabBlock.includes('accentBackground')) {
		problems.push('鸿蒙 PhoneLayout.FloatingTabItem 选中态须对齐 Web NavTab（ICON_SIZE_MD + SEMIBOLD + 14×3 accentBackground 指示条）');
	}
	// Android
	const androidTheme = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Theme.kt'), 'utf8');
	if (!androidTheme.includes('val panel: Color') || !androidTheme.includes('panel = s.surfacePanel')) {
		problems.push('Android Theme.kt HotSpotColors 须新增 panel = s.surfacePanel');
	}
	if (!androidTheme.includes('surfaceContainer = colors.panel') || !androidTheme.includes('surfaceContainerHigh = colors.panel')) {
		problems.push('Android Theme.kt buildColorScheme 的 surfaceContainer / surfaceContainerHigh 须映射 colors.panel（AlertDialog/DropdownMenu 对齐 Web surface-panel）');
	}
	// 开关配色（C57）：Android Switch 统一走 hotSpotSwitchColors()，对齐 Web Toggle / 鸿蒙 SystemToggle 的 toggle token
	if (!androidTheme.includes('val toggleOff: Color') || !androidTheme.includes('val toggleThumb: Color')) {
		problems.push('Android Theme.kt HotSpotColors 须新增 toggleOff / toggleThumb 字段');
	}
	if (!androidTheme.includes('toggleOff = s.surfaceToggleOff') || !androidTheme.includes('toggleThumb = s.surfaceToggleThumb')) {
		problems.push('Android Theme.kt HotSpotColors 须映射 toggleOff = s.surfaceToggleOff / toggleThumb = s.surfaceToggleThumb');
	}
	const switchColorsBlock = extractFnBlock(androidTheme, 'fun hotSpotSwitchColors()');
	if (!switchColorsBlock || !switchColorsBlock.includes('SwitchDefaults.colors(') || !switchColorsBlock.includes('checkedTrackColor = colors.accent') || !switchColorsBlock.includes('checkedThumbColor = colors.toggleThumb') || !switchColorsBlock.includes('uncheckedTrackColor = colors.toggleOff') || !switchColorsBlock.includes('uncheckedThumbColor = colors.toggleThumb') || !switchColorsBlock.includes('OpacityTokens.DISABLED')) {
		problems.push('Android Theme.kt 须提供 hotSpotSwitchColors()：checkedTrack=colors.accent / checkedThumb & uncheckedThumb=colors.toggleThumb / uncheckedTrack=colors.toggleOff / disabled 用 OpacityTokens.DISABLED');
	}
	// 全量扫描 androidapp 主源码：任何 Switch 调用都必须走 hotSpotSwitchColors()（避免新增页面漏接）
	const androidMainRoot = join(repoRoot, 'androidapp/app/src/main/java');
	const walkKt = (dir) => {
		const files = [];
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const full = join(dir, entry.name);
			if (entry.isDirectory()) files.push(...walkKt(full));
			else if (entry.isFile() && entry.name.endsWith('.kt')) files.push(full);
		}
		return files;
	};
	let androidSwitchCallSites = 0;
	for (const file of walkKt(androidMainRoot)) {
		const text = readFileSync(file, 'utf8');
		const rel = relative(repoRoot, file);
		const codeOnly = stripKotlinTrivia(text);
		// Theme.kt 的 hotSpotSwitchColors() helper 自身调用 SwitchDefaults.colors(...) 是唯一许可点
		const defaultsScan = rel.endsWith('/ui/theme/Theme.kt')
			? codeOnly.replace(extractFnBlock(codeOnly, 'fun hotSpotSwitchColors()'), '')
			: codeOnly;
		if (defaultsScan.includes('SwitchDefaults.colors(')) problems.push(`Android ${rel} 仍包含 SwitchDefaults.colors(（应改用 hotSpotSwitchColors()）`);
		const calls = extractCalls(codeOnly, 'Switch(');
		if (calls.length === 0) continue;
		androidSwitchCallSites += calls.length;
		if (!/import\s+com\.hotspot\.app\.ui\.theme\.hotSpotSwitchColors\b/.test(codeOnly)) {
			problems.push(`Android ${rel} 缺少 import com.hotspot.app.ui.theme.hotSpotSwitchColors`);
		}
		calls.forEach((call, idx) => {
			if (!call.includes('colors = hotSpotSwitchColors()')) problems.push(`Android ${rel} 第 ${idx + 1} 处 Switch 须传 colors = hotSpotSwitchColors()`);
		});
	}
	if (androidSwitchCallSites === 0) problems.push('Android 未扫描到任何 Switch 调用（若开关已移除请更新 C57 门禁）');
	const bottomNav = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/BottomNav.kt'), 'utf8');
	mustInclude('Android BottomNav.kt', bottomNav, 'colors.island.copy(alpha = colors.island.alpha * 0.95f)');
	mustInclude('Android BottomNav.kt', bottomNav, 'colors.border.copy(alpha = colors.border.alpha * 0.7f)');
	const androidSheets = [
		['AdminAuditScreen.kt', 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminAuditScreen.kt'],
		['MomentDetailScreen.kt', 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/MomentDetailScreen.kt'],
		['MessageActionSheet.kt', 'androidapp/app/src/main/java/com/hotspot/app/ui/components/MessageActionSheet.kt'],
		['MemberActionSheet.kt', 'androidapp/app/src/main/java/com/hotspot/app/ui/components/MemberActionSheet.kt']
	];
	for (const [label, rel] of androidSheets) {
		const text = readFileSync(join(repoRoot, rel), 'utf8');
		mustInclude('Android ' + label, text, 'containerColor = colors.panel');
		mustExclude('Android ' + label, text, 'containerColor = colors.surface');
	}
	// 输入框四态表面（C52）：禁用态底 field-bg-disabled + 边 border-subtle + 不叠 opacity；focus/error 2px 单层边界
	const utilities = readFileSync(join(frontendRoot, 'src/styles/theme/utilities.css'), 'utf8');
	const disIdx = utilities.indexOf('.input-surface:has(input:disabled)');
	const disEnd = disIdx >= 0 ? utilities.indexOf('}', disIdx) : -1;
	const disBlock = disIdx >= 0 && disEnd > disIdx ? utilities.slice(disIdx, disEnd) : '';
	if (!disBlock || !disBlock.includes('background: var(--cst-field-bg-disabled) !important;')) {
		problems.push('Web utilities.css .input-surface 禁用态须使用 background: var(--cst-field-bg-disabled) !important');
	}
	if (disBlock.includes('opacity')) problems.push('Web .input-surface 禁用态不得叠 opacity（避免文字对比度掉档）');
	mustInclude('Web utilities.css .input-surface 聚焦态', utilities, 'box-shadow: inset 0 0 0 1px var(--cst-field-border-focus) !important;');
	mustInclude('Web utilities.css .input-surface 错误态', utilities, 'box-shadow: inset 0 0 0 1px var(--cst-status-danger) !important;');
	const harmonyInput = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemInput.ets'), 'utf8');
	mustInclude('鸿蒙 SystemInput.ets 禁用态底', harmonyInput, '.backgroundColor(this.disabled ? this.getPalette().inputBackgroundDisabled : this.getPalette().inputBackgroundColor)');
	mustExclude('鸿蒙 SystemInput.ets', harmonyInput, '.opacity(this.disabled');
	mustInclude('鸿蒙 ColorConfig', harmonyTheme, 'inputBackgroundDisabled: string;');
	if ((harmonyTheme.match(/^\s*inputBackgroundDisabled: '#[0-9A-Fa-f]{6,8}',/gm) || []).length < 6) {
		problems.push('鸿蒙 ThemeConstants.ets 须为 6 套色板配置 inputBackgroundDisabled（= field-bg-disabled / surfaceSubtle）');
	}
	mustInclude('鸿蒙 AppThemeTypes.ets', harmonyTypes, 'inputBackgroundDisabled: string;');
	mustInclude('鸿蒙 AppThemeManager.ets', harmonyManager, 'inputBackgroundDisabled: colors.inputBackgroundDisabled,');
	mustInclude('鸿蒙 ColorConfig', harmonyTheme, 'borderStrongColor: string;');
	if ((harmonyTheme.match(/^\s*borderStrongColor: '#[0-9A-Fa-f]{6,8}',/gm) || []).length < 6) {
		problems.push('鸿蒙 ThemeConstants.ets 须为 6 套色板配置 borderStrongColor（= --cst-border-strong）');
	}
	mustInclude('鸿蒙 AppThemeTypes.ets', harmonyTypes, 'borderStrongColor: string;');
	mustInclude('鸿蒙 AppThemeManager.ets', harmonyManager, 'borderStrongColor: colors.borderStrongColor,');
	mustInclude('鸿蒙 ColorConfig', harmonyTheme, 'accentBorderSoft: string;');
	if ((harmonyTheme.match(/^\s*accentBorderSoft: '#[0-9A-Fa-f]{6,8}',/gm) || []).length < 6) {
		problems.push('鸿蒙 ThemeConstants.ets 须为 6 套色板配置 accentBorderSoft（= --cst-accent-border-soft）');
	}
	mustInclude('鸿蒙 AppThemeTypes.ets', harmonyTypes, 'accentBorderSoft: string;');
	mustInclude('鸿蒙 AppThemeManager.ets', harmonyManager, 'accentBorderSoft: colors.accentBorderSoft,');
	const androidInput = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/SystemInput.kt'), 'utf8');
	mustInclude('Android SystemInput.kt 禁用态底', androidInput, '.background(if (enabled) colors.fieldBg else colors.fieldBgDisabled, shape)');
	mustInclude('Android SystemInput.kt 禁用态边', androidInput, '!enabled -> colors.borderSubtle');
	mustExclude('Android SystemInput.kt', androidInput, 'OPACITY.DISABLED');
	const androidButton = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/SystemButton.kt'), 'utf8');
	mustInclude('Android SystemButton.kt danger 文字色', androidButton, 'ButtonVariant.PRIMARY, ButtonVariant.DANGER -> colors.textOnAccent');
	mustExclude('Android SystemButton.kt', androidButton, 'ButtonVariant.DANGER -> Color.White');
	// C68：Button 尺寸/字号/胶囊形状四端对齐（SM 32/12 · MD 42/14 · LG 48/14 · 胶囊 FULL）
	mustInclude('Android SystemButton.kt 胶囊形状（clip）', androidButton, '.clip(AppShapes.pill)');
	mustInclude('Android SystemButton.kt 胶囊形状（背景）', androidButton, '.background(animatedBackground, AppShapes.pill)');
	mustInclude('Android SystemButton.kt secondary 描边胶囊', androidButton, 'Modifier.border(1.dp, colors.border, AppShapes.pill)');
	mustExclude('Android SystemButton.kt', androidButton, 'AppShapes.compact');
	mustInclude('Android SystemButton.kt focus ring 胶囊圆角', androidButton, 'hotSpotFocusRing(cornerRadius = (height ?: size.height) / 2)');
	const androidDimens = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Dimens.kt'), 'utf8');
	mustInclude('Android Dimens 按钮 SM 32', androidDimens, 'val buttonSm = 32.dp');
	mustInclude('Android Dimens 按钮 MD 42', androidDimens, 'val buttonMd = 42.dp');
	mustInclude('Android Dimens 按钮 LG 48', androidDimens, 'val buttonLg = 48.dp');
	const harmonyConstants = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/constants/DesignConstants.ets'), 'utf8');
	mustInclude('鸿蒙按钮 MD 42', harmonyConstants, 'BUTTON_HEIGHT: 42,');
	mustInclude('鸿蒙按钮 SM 32', harmonyConstants, 'BUTTON_HEIGHT_SM: 32,');
	mustInclude('鸿蒙按钮 LG 48', harmonyConstants, 'BUTTON_HEIGHT_LG: 48,');
	mustInclude('鸿蒙按钮胶囊形状 SHAPE.BUTTON FULL', harmonyConstants, 'BUTTON: RADIUS.FULL,');
	// C69：Input 族内距/字号四端对齐（表单 43 高 16 圆角 14 字号 横 12；Textarea 内距 12/6；Search 胶囊横 14）
	const webInput = readFileSync(join(repoRoot, 'frontend/src/components/forms/Input.svelte'), 'utf8');
	const webSelect = readFileSync(join(repoRoot, 'frontend/src/components/forms/Select.svelte'), 'utf8');
	const webTextarea = readFileSync(join(repoRoot, 'frontend/src/components/forms/Textarea.svelte'), 'utf8');
	const webSearchInput = readFileSync(join(repoRoot, 'frontend/src/components/forms/SearchInput.svelte'), 'utf8');
	mustInclude('Web forms/Input 表单内距 12', webInput, ": 'px-3 py-2.5'");
	mustInclude('Web forms/Select 表单内距 12', webSelect, ": 'px-3 py-2.5'");
	mustInclude('Web forms/Textarea 内距 12/6', webTextarea, 'rounded-md input-surface px-3 py-1.5');
	mustInclude('Web forms/SearchInput 胶囊内距 14', webSearchInput, 'rounded-full input-surface px-3.5 py-2');
	mustInclude('Android SystemInput.kt 表单内距 12', androidInput, '.padding(horizontal = Spacing.md)');
	const androidTextarea = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/SystemTextArea.kt'), 'utf8');
	mustInclude('Android SystemTextArea.kt 内距 12/6', androidTextarea, '.padding(horizontal = Spacing.md, vertical = Spacing.sm2)');
	const androidSearchInput = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/SearchInput.kt'), 'utf8');
	mustInclude('Android SearchInput.kt 胶囊内距 14', androidSearchInput, '.padding(horizontal = Spacing.md3)');
	const harmonyInputEts = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemInput.ets'), 'utf8');
	mustInclude('鸿蒙 SystemInput.ets 表单/胶囊内距', harmonyInputEts, 'return this.pill ? DesignConstants.SPACING.MD3 : DesignConstants.SPACING.MD;');
	const harmonyTextarea = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemTextArea.ets'), 'utf8');
	mustInclude('鸿蒙 SystemTextArea.ets 内距 12', harmonyTextarea, 'left: DesignConstants.SPACING.MD,');
	mustInclude('鸿蒙 SystemTextArea.ets 内距 6', harmonyTextarea, 'top: DesignConstants.SPACING.SM2,');
	// C71：状态药丸（Badge status 档）四端对齐（20 高 / 11 字号 Medium / 横 10 / 胶囊）
	const webBadge = readFileSync(join(repoRoot, 'frontend/src/components/data-display/Badge.svelte'), 'utf8');
	mustInclude('Web Badge status 档（20 高 / 11 字号 / 横 10）', webBadge, "status: 'h-5 px-2.5 text-xs'");
	const androidBadge = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/Badge.kt'), 'utf8');
	mustInclude('Android Badge.kt STATUS 档（20 高 / 11 字号 / 横 10）', androidBadge, 'STATUS(20.dp, Spacing.md2, com.hotspot.app.ui.theme.Tokens.FontSize.xs)');
	const androidReports = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/ReportsScreen.kt'), 'utf8');
	mustInclude('Android ReportsScreen 状态药丸使用 STATUS 档', androidReports, 'Badge(text = label, tone = tone, size = BadgeSize.STATUS)');
	const androidShares = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/MySharesScreen.kt'), 'utf8');
	// C106：分享可用性收敛为单一状态药丸（有效 online / 已失效 neutral，对齐 Figma 1299:2325 / Web Badge status）
	if ((androidShares.match(/size = BadgeSize\.STATUS/g) || []).length !== 2) {
		problems.push('Android MySharesScreen 状态药丸（有效/已失效 两分支）须使用 BadgeSize.STATUS（2 处，C106 对齐 Figma/Web）');
	}
	const harmonyReports = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/me/pages/MyReportsPage.ets'), 'utf8');
	mustInclude('鸿蒙 MyReportsPage 状态药丸 11 字号', harmonyReports, '.fontSize(DesignConstants.FONT.SIZE.XS)');
	mustInclude('鸿蒙 MyReportsPage 状态药丸横 10', harmonyReports, '.padding({ left: DesignConstants.SPACING.MD2, right: DesignConstants.SPACING.MD2 })');
	const harmonyShares = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/share/pages/MySharesPage.ets'), 'utf8');
	mustInclude('鸿蒙 MySharesPage 状态药丸高 20', harmonyShares, '.height(DesignConstants.SPACING.LG2)');
	mustInclude('鸿蒙 MySharesPage 状态药丸 11 字号', harmonyShares, '.fontSize(DesignConstants.FONT.SIZE.XS)');
	mustInclude('鸿蒙 MySharesPage 状态药丸横 10', harmonyShares, 'left: DesignConstants.SPACING.MD2,');
	// C72：列表骨架 ListSkeleton 几何同源（条间距 8 / 次条宽 35%）
	const webSkeletonList = readFileSync(join(repoRoot, 'frontend/src/components/data-display/SkeletonList.svelte'), 'utf8');
	mustInclude('Web SkeletonList 文本列条间距 8', webSkeletonList, 'flex min-w-0 flex-1 flex-col gap-2');
	mustInclude('Web SkeletonList 主条 14·55%', webSkeletonList, 'style="height: 0.875rem; width: 55%;"');
	mustInclude('Web SkeletonList 次条 11·35%', webSkeletonList, 'style="height: 0.6875rem; width: 35%;"');
	const harmonyListSkeleton = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/states/ListSkeleton.ets'), 'utf8');
	if ((harmonyListSkeleton.match(/Column\(\{ space: DesignConstants\.SPACING\.SM \}\)/g) || []).length < 2) {
		problems.push('鸿蒙 ListSkeleton 文本列条间距 8 缺少第二个 Column({ space: SPACING.SM })（内列原为 XS 4）');
	}
	mustExclude('鸿蒙 ListSkeleton', harmonyListSkeleton, 'Column({ space: DesignConstants.SPACING.XS })');
	mustInclude('鸿蒙 ListSkeleton 次条宽 35%', harmonyListSkeleton, "blockWidth: '35%'");
	mustExclude('鸿蒙 ListSkeleton', harmonyListSkeleton, "blockWidth: '34%'");
	// C73：未读数字徽章 UnreadBadge 四端对齐（20 高 / min 20 / 横 8 / 10px Semibold 600 / 胶囊 / tabular-nums）
	const webUnreadBadge = readFileSync(join(repoRoot, 'frontend/src/components/shared/UnreadBadge.svelte'), 'utf8');
	mustInclude('Web UnreadBadge 几何骨架（inline-flex + 尺寸档整串 + 色调）', webUnreadBadge, 'inline-flex {sizeClass} {tone}');
	mustInclude('Web UnreadBadge default 档整串（20 高 / min 20 / 横 8 / 10px Semibold 600）', webUnreadBadge, "'h-5 min-w-5 items-center justify-center rounded-full px-2 text-xxs font-semibold leading-none tabular-nums'");
	const androidBadgeKt = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/Badge.kt'), 'utf8');
	mustInclude('Android Badge.kt UnreadBadge 组件', androidBadgeKt, 'fun UnreadBadge(');
	mustInclude('Android UnreadBadge 最小宽 20', androidBadgeKt, 'defaultMinSize(minWidth = 20.dp)');
	mustInclude('Android UnreadBadge Semibold 600', androidBadgeKt, 'fontWeight = FontWeight.SemiBold');
	mustInclude('Android UnreadBadge tabular-nums', androidBadgeKt, 'fontFeatureSettings = "tnum"');
	const androidMessages = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/MessagesScreen.kt'), 'utf8');
	mustInclude('Android MessagesScreen 未读徽章使用 UnreadBadge', androidMessages, 'UnreadBadge(text =');
	const harmonySystemBadge = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemBadge.ets'), 'utf8');
	mustInclude('鸿蒙 SystemBadge 最小宽/高 20', harmonySystemBadge, 'DesignConstants.LAYOUT.UNREAD_BADGE_SIZE');
	mustInclude('鸿蒙 SystemBadge Semibold 600', harmonySystemBadge, 'DesignConstants.FONT.WEIGHT.SEMIBOLD');
	mustInclude('鸿蒙 SystemBadge 横 8', harmonySystemBadge, 'DesignConstants.SPACING.SM,');
	mustInclude('鸿蒙 SystemBadge 居中', harmonySystemBadge, 'justifyContent(FlexAlign.Center)');
	mustExclude('鸿蒙 SystemBadge', harmonySystemBadge, 'DesignConstants.SPACING.SM2');
	mustExclude('鸿蒙 SystemBadge', harmonySystemBadge, 'DesignConstants.FONT.WEIGHT.MEDIUM');
	const harmonyMessage = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/messages/pages/MessagePage.ets'), 'utf8');
	mustInclude('鸿蒙 MessagePage 未读徽章 10 字号', harmonyMessage, '.fontSize(DesignConstants.FONT.SIZE.XS2) // 10 对齐前端 text-xxs');
	mustExclude('鸿蒙 MessagePage', harmonyMessage, '.fontSize(DesignConstants.FONT.SIZE.XS) // 11 对齐前端 text-xs');
	// C74：分段控制器 SegmentedTabs 轨道选项间距 4 + ✓ 14×14 + 文字与 ✓ 间距 4 四端对齐
	const webTabBar = readFileSync(join(repoRoot, 'frontend/src/components/navigation/TabBar.svelte'), 'utf8');
	mustInclude('Web TabBar segmented 轨道间距 4', webTabBar, 'grid h-[34px] grid-flow-col auto-cols-fr gap-1 rounded-full bg-surface-subtle ring-1 ring-border-default/70');
	mustInclude('Web TabBar segmented ✓ 14×14', webTabBar, 'absolute right-3 top-1/2 size-3.5 -translate-y-1/2');
	const androidTabs = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/Tabs.kt'), 'utf8');
	mustInclude('Android SegmentedTabs 选项间距 4', androidTabs, 'horizontalArrangement = Arrangement.spacedBy(Spacing.xs)');
	mustInclude('Android SegmentedTabs ✓ 14', androidTabs, 'Modifier.size(Dimens.icon2xs)');
	mustExclude('Android SegmentedTabs', androidTabs, 'Modifier.size(12.dp)');
	const harmonyTabs = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/TabsPillGroup.ets'), 'utf8');
	mustInclude('鸿蒙 segmented 选项间距 4', harmonyTabs, 'this.isSegmented() && index < this.tabs.length - 1');
	mustInclude('鸿蒙 segmented 选项间距右距 4', harmonyTabs, '{ right: DesignConstants.SPACING.XS }');
	mustInclude('鸿蒙 segmented/text 文字与 ✓/计数间距 4', harmonyTabs, 'Row({ space: this.isSegmented() || this.isText() ? DesignConstants.SPACING.XS : DesignConstants.SPACING.SM2 })');
	mustExclude('鸿蒙 TabsPillGroup', harmonyTabs, 'Row({ space: DesignConstants.SPACING.SM2 })');
	// C75：筛选 tab 计数胶囊（text 变体）四端对齐（24×16 / 横 8 / 10px Regular 400 / 行高 16 / 胶囊 / accent 实底 / 与标签间距 4）
	mustInclude('Web TabBar 计数胶囊几何与字重', webTabBar, 'inline-flex h-4 min-w-6 items-center justify-center rounded-full bg-accent-default px-2 text-[10px] leading-4 font-normal text-text-on-accent');
	const androidNotify = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/NotifyScreen.kt'), 'utf8');
	mustInclude('Android NotifyScreen 计数胶囊高 16', androidNotify, '.height(16.dp)');
	mustInclude('Android NotifyScreen 计数胶囊最小宽 24', androidNotify, '.defaultMinSize(minWidth = 24.dp)');
	mustInclude('Android NotifyScreen 计数胶囊横 8', androidNotify, '.padding(horizontal = Spacing.sm)');
	mustInclude('Android NotifyScreen 计数胶囊 10sp xxs', androidNotify, 'fontSize = Tokens.FontSize.xxs.sp');
	mustInclude('Android NotifyScreen 计数胶囊行高 16', androidNotify, 'lineHeight = 16.sp');
	mustInclude('Android NotifyScreen 计数胶囊 Regular 400', androidNotify, 'fontWeight = FontWeight.Normal');
	mustExclude('Android NotifyScreen 计数胶囊', androidNotify, 'padding(horizontal = 5.dp, vertical = 1.dp)');
	mustInclude('鸿蒙 TabsPillGroup 计数胶囊高 16', harmonyTabs, '.height(16)');
	mustInclude('鸿蒙 TabsPillGroup 计数胶囊最小宽 24', harmonyTabs, '.constraintSize({ minWidth: 24 })');
	mustInclude('鸿蒙 TabsPillGroup 计数胶囊行高 16', harmonyTabs, '.lineHeight(16)');
	mustInclude('鸿蒙 TabsPillGroup 计数胶囊 10fp Regular 400', harmonyTabs, '.fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)');
	mustInclude('鸿蒙 TabsPillGroup 计数胶囊横 8', harmonyTabs, 'left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM');
	mustExclude('鸿蒙 TabsPillGroup 计数胶囊', harmonyTabs, '.padding({ left: 5, right: 5, top: 1, bottom: 1 })');
	// C76：页头通知铃铛未读徽标四端对齐（UnreadBadge 20 高 / min 20 / 横 8 / 10px Semibold 600 / 右上外扩 4）
	const webActionIcon = readFileSync(join(repoRoot, 'frontend/src/components/navigation/ActionIconButton.svelte'), 'utf8');
	mustInclude('Web ActionIconButton 未读徽标锚点外扩 4', webActionIcon, 'absolute -right-1 -top-1 z-1');
	mustInclude('Web ActionIconButton 未读徽标复用 UnreadBadge', webActionIcon, '<UnreadBadge count={badge} />');
	for (const rel of ['frontend/src/components/home/mobile/HomeMobile.svelte', 'frontend/src/components/home/tablet/HomeTablet.svelte', 'frontend/src/components/layout/desktop/DesktopLayout.svelte']) {
		const src = readFileSync(join(repoRoot, rel), 'utf8');
		if (!src.includes('badge={unread.notify}')) problems.push(`Web 通知铃铛入口（${rel}）须传 badge={unread.notify} 给 ActionIconButton`);
	}
	const androidPageHeader = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/PageHeader.kt'), 'utf8');
	mustInclude('Android HeaderIconButton 未读徽标复用 UnreadBadge', androidPageHeader, 'UnreadBadge(');
	mustInclude('Android HeaderIconButton 99+ 截断', androidPageHeader, 'if (badgeCount > 99) "99+" else badgeCount.toString()');
	mustInclude('Android HeaderIconButton 徽标锚点 TopEnd', androidPageHeader, 'Modifier.align(Alignment.TopEnd)');
	mustInclude('Android HeaderIconButton 徽标外扩 4', androidPageHeader, 'offset(x = 4.dp, y = (-4).dp)');
	mustExclude('Android HeaderIconButton', androidPageHeader, 'padding(top = Spacing.xs, end = Spacing.xs)');
	mustExclude('Android HeaderIconButton', androidPageHeader, 'background(colors.danger, CircleShape)');
	const androidHome = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/HomeScreen.kt'), 'utf8');
	mustInclude('Android HomeScreen 通知铃铛传未读数', androidHome, 'badgeCount = unreadTotal');
	const harmonyHomePage = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/home/pages/HomePage.ets'), 'utf8');
	mustInclude('鸿蒙 HomePage 通知铃铛徽标复用 SystemBadge', harmonyHomePage, 'SystemBadge({ count: this.unreadCount.total_unread_count })');
	mustInclude('鸿蒙 HomePage 通知铃铛徽标外扩 4', harmonyHomePage, '.offset({ x: 4, y: -4 })');
	mustExclude('鸿蒙 HomePage', harmonyHomePage, 'constraintSize({ minWidth: 16, minHeight: 16 })');
	mustExclude('鸿蒙 HomePage', harmonyHomePage, '.offset({ x: 2, y: -2 })');
	// C77：在线状态点档位收敛（固定三档 8/10/12，禁头像尺寸自适应）+ 调用点档位对齐
	const webOnlineDot = readFileSync(join(repoRoot, 'frontend/src/components/data-display/OnlineDot.svelte'), 'utf8');
	mustInclude('Web OnlineDot 固定三档 8/10/12', webOnlineDot, 'const sizeMap = { sm: 8, md: 10, lg: 12 } as const;');
	mustExclude('Web OnlineDot', webOnlineDot, '* 0.28');
	const webChatView = readFileSync(join(repoRoot, 'frontend/src/components/messages/ChatView.svelte'), 'utf8');
	mustInclude('Web 会话页头在线点 sm 档', webChatView, '<OnlineDot size="sm" />');
	const webChatList = readFileSync(join(repoRoot, 'frontend/src/components/messages/ChatListItem.svelte'), 'utf8');
	mustInclude('Web 会话列表行在线点 md 档', webChatList, '<OnlineDot size="md" />');
	const webIdentityHero = readFileSync(join(repoRoot, 'frontend/src/components/profile/IdentityHero.svelte'), 'utf8');
	mustInclude('Web 身份卡在线点 lg 档 + 内缩 4', webIdentityHero, '<OnlineDot size="lg" class="bottom-1 right-1" />');
	const harmonyDesignConstants = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/constants/DesignConstants.ets'), 'utf8');
	mustInclude('鸿蒙 ONLINE_DOT_SM 档 8', harmonyDesignConstants, 'ONLINE_DOT_SM: 8');
	mustInclude('鸿蒙 ONLINE_DOT_MD 档 10', harmonyDesignConstants, 'ONLINE_DOT_MD: 10');
	mustInclude('鸿蒙 ONLINE_DOT_LG 档 12', harmonyDesignConstants, 'ONLINE_DOT_LG: 12');
	const harmonySystemAvatar = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemAvatar.ets'), 'utf8');
	mustExclude('鸿蒙 SystemAvatar', harmonySystemAvatar, 'this.avatarSize * 0.28');
	mustInclude('鸿蒙 SystemAvatar 在线点默认档 lg 12', harmonySystemAvatar, 'DesignConstants.COMPONENT.ONLINE_DOT_LG');
	mustInclude('鸿蒙 SystemAvatar 在线点内缩档', harmonySystemAvatar, '.offset({ x: -this.onlineDotInset, y: -this.onlineDotInset })');
	const harmonyChatHeader = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/ChatPageHeader.ets'), 'utf8');
	mustInclude('鸿蒙会话页头在线点 sm 档', harmonyChatHeader, 'onlineDotSize: DesignConstants.COMPONENT.ONLINE_DOT_SM');
	mustExclude('鸿蒙 ChatPageHeader', harmonyChatHeader, 'onlineDotSize: DesignConstants.COMPONENT.ONLINE_DOT_MD');
	const harmonyExternalProfile = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/me/components/ExternalProfileView.ets'), 'utf8');
	mustInclude('鸿蒙资料页身份卡在线点 lg 档', harmonyExternalProfile, 'onlineDotSize: DesignConstants.COMPONENT.ONLINE_DOT_LG');
	mustInclude('鸿蒙资料页身份卡在线点内缩 4', harmonyExternalProfile, 'onlineDotInset: 4');
	// C79：卡墙骨架与内容同构——三端「骨架头像块尺寸 == 真实卡头像尺寸」不变量（Web namecard ↔ UserCard / Android CardSkeleton ↔ NearbyUserCard / 鸿蒙 CardGridSkeleton ↔ UserCard）
	const webSkeletonFeed = readFileSync(join(repoRoot, 'frontend/src/components/data-display/SkeletonFeed.svelte'), 'utf8');
	mustInclude('Web SkeletonFeed namecard 头像块 48', webSkeletonFeed, 'size-12 shrink-0 rounded-full');
	mustInclude('Web SkeletonFeed namecard 关注胶囊 32', webSkeletonFeed, 'h-8 w-14');
	const webUserCard = readFileSync(join(repoRoot, 'frontend/src/components/data-display/UserCard.svelte'), 'utf8');
	mustInclude('Web UserCard 头像 48（骨架须同尺寸）', webUserCard, 'size={48}');
	const androidSkeletons = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/Skeletons.kt'), 'utf8');
	mustInclude('Android CardSkeleton 头像块 48', androidSkeletons, 'SkeletonBlock(width = Dimens.avatarMd, height = Dimens.avatarMd');
	const androidNearbyCards = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/NearbyCards.kt'), 'utf8');
	mustInclude('Android NearbyUserCard 头像 48（骨架须同尺寸）', androidNearbyCards, 'size = Dimens.avatarMd');
	const harmonyCardGridSkeleton = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/states/CardGridSkeleton.ets'), 'utf8');
	mustInclude('鸿蒙 CardGridSkeleton 头像块用 AVATAR_SIZE.MEDIUM（与真实卡同档）', harmonyCardGridSkeleton, 'blockWidth: DesignConstants.COMPONENT.AVATAR_SIZE.MEDIUM');
	const harmonyUserCard = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/nearby/components/UserCard.ets'), 'utf8');
	mustInclude('鸿蒙 UserCard 头像用 AVATAR_SIZE.MEDIUM（骨架须同档）', harmonyUserCard, 'avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.MEDIUM');
	// C80：附近的人名片卡几何对齐 Figma 1299:3188（头像 48 / 昵称 12 Bold / 副标题 10 Regular / 标签·距离 10）
	mustInclude('Web UserCard 昵称 12px Bold', webUserCard, 'truncate text-sm font-bold');
	mustInclude('Web UserCard 副标题 10px', webUserCard, 'mt-0.5 text-xxs text-text-secondary');
	mustInclude('Android NearbyUserCard 昵称 12sp Bold', androidNearbyCards, 'fontSize = Tokens.FontSize.sm.sp');
	mustInclude('Android NearbyUserCard 昵称 Bold', androidNearbyCards, 'fontWeight = FontWeight.Bold');
	mustInclude('Android NearbyUserCard 副标题 10sp', androidNearbyCards, 'fontSize = Tokens.FontSize.xxs.sp');
	mustInclude('鸿蒙 UserCard 昵称 Bold 700', harmonyUserCard, '.fontWeight(DesignConstants.FONT.WEIGHT.BOLD)');
	mustInclude('鸿蒙 UserCard 昵称 12px', harmonyUserCard, '.fontSize(DesignConstants.FONT.SIZE.MD)');
	mustInclude('鸿蒙 UserCard 副标题 10px', harmonyUserCard, '.fontSize(DesignConstants.FONT.SIZE.XS2)');
	// C81：关注胶囊 32 高四端对齐（Web 由 Button sm 的 h-8 承担 / Android Dimens.followPill / 鸿蒙 COMPONENT.FOLLOW_PILL_HEIGHT）
	const webFollowButton = readFileSync(join(repoRoot, 'frontend/src/components/ui/FollowButton.svelte'), 'utf8');
	mustInclude('Web FollowButton 非 block 档走 Button sm（h-8 = 32 高）', webFollowButton, "size === 'block' ? 'lg' : 'sm'");
	mustInclude('Web FollowButton pill 档内距契约', webFollowButton, "size === 'pill' ? 'px-3.5 py-1.5 text-xs'");
	mustInclude('Web 骨架关注胶囊条 32 高', webSkeletonFeed, 'h-8 w-14');
	const androidDimensC81 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Dimens.kt'), 'utf8');
	mustInclude('Android 关注胶囊档 32', androidDimensC81, 'val followPill = 32.dp');
	mustInclude('Android NearbyFollowButton 用 followPill 档', androidNearbyCards, '.height(Dimens.followPill)');
	mustInclude('Android 骨架关注胶囊块 32', androidSkeletons, 'height = Dimens.followPill');
	const harmonyDesignConstantsC81 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/constants/DesignConstants.ets'), 'utf8');
	mustInclude('鸿蒙 FOLLOW_PILL_HEIGHT 档 32', harmonyDesignConstantsC81, 'FOLLOW_PILL_HEIGHT: 32');
	mustInclude('鸿蒙 UserCard 关注胶囊用 FOLLOW_PILL_HEIGHT', harmonyUserCard, '.height(DesignConstants.COMPONENT.FOLLOW_PILL_HEIGHT)');
	mustInclude('鸿蒙 骨架关注胶囊块 32', harmonyCardGridSkeleton, 'blockHeight: DesignConstants.COMPONENT.FOLLOW_PILL_HEIGHT');
	// C83：群组卡「加入」胶囊 32 高 + 分类胶囊 20 高 / 文字 10px（对齐 Figma 群组卡加入钮 48×32、分类胶囊 40×20）
	// 匹配口径：端上按**具体函数块**限定（Android NearbyGroupCard / 鸿蒙 buildJoinPill·buildCategoryChip），
	// 避免同文件其它变体（carousel / 详情页）里的同名尺寸串造成误命中 → 门禁看着绿、其实没锁住目标函数。
	const webJoinButton = readFileSync(join(repoRoot, 'frontend/src/components/ui/JoinButton.svelte'), 'utf8');
	mustInclude('Web JoinButton 走 Button sm（h-8 = 32 高）', webJoinButton, 'size="sm"');
	mustInclude('Web JoinButton 胶囊形', webJoinButton, 'shape="pill"');
	mustInclude('Android 加入胶囊档 32', androidDimensC81, 'val joinPill = 32.dp');
	const androidGroupCardBlock = extractFnBlock(androidNearbyCards, 'fun NearbyGroupCard(');
	mustInclude('Android 群组卡加入钮用 joinPill 档', androidGroupCardBlock, '.height(Dimens.joinPill)');
	mustInclude('Android 群组卡分类胶囊固定高 20', androidGroupCardBlock, '.height(20.dp)');
	mustInclude('Android 群组卡分类胶囊文字 10px', androidGroupCardBlock, 'fontSize = Tokens.FontSize.xxs.sp');
	const harmonyGroupCard = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/groups/components/GroupCard.ets'), 'utf8');
	const harmonyJoinPillBlock = extractFnBlock(harmonyGroupCard, 'private buildJoinPill()');
	mustInclude('鸿蒙 群组卡加入 pill 高 32（BUTTON_HEIGHT_SM）', harmonyJoinPillBlock, '.height(DesignConstants.COMPONENT.BUTTON_HEIGHT_SM)');
	const harmonyCategoryChipBlock = extractFnBlock(harmonyGroupCard, 'private buildCategoryChip()');
	mustInclude('鸿蒙 群组卡分类 chip 高 20', harmonyCategoryChipBlock, '.height(DesignConstants.SPACING.LG2)');
	// C84：瞬间卡角标胶囊**状态双轨**（压图 20 高无描边 / 文字卡 21 高带 1px 描边）
	// —— Figma 实测同一画板内两类并存（1299:3138 压图 20 高 strokes=[]；1299:3142/3146 描边 21 高 strokeWeight=1），
	//    故不是「统一成 21」，而是按状态分档：三端压图侧收敛到 20（鸿蒙此前离群为 21）。
	const webMomentCard = readFileSync(join(repoRoot, 'frontend/src/components/moments/MomentCard.svelte'), 'utf8');
	mustInclude('Web 压图角标走 .media-badge（固定 20 高）', webMomentCard, 'media-badge');
	mustInclude('Web 文字卡角标走 .chip-outline（固定 21 高）', webMomentCard, 'chip-outline');
	const webUtilitiesC84 = readFileSync(join(repoRoot, 'frontend/src/styles/theme/utilities.css'), 'utf8');
	mustInclude('Web .media-badge 固定高 20px', webUtilitiesC84, 'height: 20px');
	mustInclude('Web .chip-outline 固定高 21px', webUtilitiesC84, 'height: 21px');
	const harmonyDesignConstantsC84 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/constants/DesignConstants.ets'), 'utf8');
	mustInclude('鸿蒙 压图角标档 20', harmonyDesignConstantsC84, 'MEDIA_BADGE_HEIGHT: 20');
	mustInclude('鸿蒙 描边 chip 档 21', harmonyDesignConstantsC84, 'OUTLINE_CHIP_HEIGHT: 21');
	const harmonyMomentWallCard = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/moments/components/MomentWallCard.ets'), 'utf8');
	mustInclude('鸿蒙 日期胶囊按状态分档（压图 20 / 描边 21）', harmonyMomentWallCard, 'this.mediaActive ? DesignConstants.COMPONENT.MEDIA_BADGE_HEIGHT : DesignConstants.COMPONENT.OUTLINE_CHIP_HEIGHT');
	const androidBadgeC84 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/Badge.kt'), 'utf8');
	mustInclude('Android MediaBadge 压图角标 20 高', androidBadgeC84, '.height(20.dp)');
	// C85：附近枢纽「附近的人」行式条三端档位
	// —— canonical = Figma 移动端枢纽行式条（1299:3390 内 4 行）：头像 44×44（带 1px 描边）·
	//    昵称 12px/500 · 距离 11px/400 · 关注胶囊 70×32（文字 11px/500）
	//    （平板/桌面枢纽是另一种版式：完整名片卡 48 头像 / 12·700 昵称 / 70×32 胶囊，不在本条范围）
	const androidDimensC85 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Dimens.kt'), 'utf8');
	mustInclude('Android 行式条头像档 44', androidDimensC85, 'val avatarRow = 44.dp');
	const androidHubRowBlock = extractFnBlock(androidNearbyCards, 'fun NearbyUserRow(');
	mustInclude('Android 行式条头像用 avatarRow（44）', androidHubRowBlock, 'size = Dimens.avatarRow');
	mustInclude('Android 行式条昵称 12sp', androidHubRowBlock, 'fontSize = Tokens.FontSize.sm.sp');
	mustInclude('Android 行式条距离 11sp', androidHubRowBlock, 'fontSize = Tokens.FontSize.xs.sp');
	mustInclude('Android 行式条距离字重 Normal（400）', androidHubRowBlock, 'fontWeight = FontWeight.Normal');
	const harmonyUserCardC85 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/nearby/components/UserCard.ets'), 'utf8');
	const harmonyHubRowBlock = extractFnBlock(harmonyUserCardC85, 'private buildRow()');
	// 昵称断言必须与「SM + MEDIUM 字重」成对出现：buildRow 内的副行也是 SM，
	// 只查 SM 会被子行满足 → 断言看似在锁昵称、实际没锁。
	mustInclude('鸿蒙 行式条昵称 12·500（FONT.SIZE.SM + MEDIUM）', harmonyHubRowBlock,
		'.fontSize(DesignConstants.FONT.SIZE.SM)\n            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))\n            .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)');
	mustInclude('鸿蒙 行式条副行 11（FONT.SIZE.XS）', harmonyHubRowBlock, '.fontSize(DesignConstants.FONT.SIZE.XS)');
	mustInclude('鸿蒙 行式条副行字重 REGULAR（400）', harmonyHubRowBlock, '.fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)');
	// Web 现状（锁稿型：现状已对齐 canonical，本轮零代码改动）
	const webHubSectionsC85 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/nearby/shared/NearbyHubSections.svelte'), 'utf8');
	mustInclude('Web 枢纽移动端走行式条（useRows）', webHubSectionsC85, "devicePlatform === 'mobile'");
	const webNearbyUserRowsC85 = readFileSync(join(repoRoot, 'frontend/src/components/home/NearbyUserRows.svelte'), 'utf8');
	mustInclude('Web 行式条副行 11px（text-xs）', webNearbyUserRowsC85, 'text-xs');
	const webEntityRowC85 = readFileSync(join(repoRoot, 'frontend/src/components/list/EntityRow.svelte'), 'utf8');
	mustInclude('Web 行式条头像档 44（非 card）', webEntityRowC85, "size={tone === 'card' ? 48 : 44}");
	// C86：消息列表会话行字重三端对齐（Figma 会话行 canonical：昵称 14px/500 · 时间 11px/400 · 末条 12px/400）
	// —— 本轮修的是**确定偏差**：Android 未读昵称 700 → 600（对齐 Web / 鸿蒙）、Android 时间 11·500 → 400、
	//    鸿蒙时间显式锁 REGULAR（防默认值漂移）；Web 现状已对齐（锁稿型，零改动）。
	const androidMessagesC86 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/MessagesScreen.kt'), 'utf8');
	const androidConversationRowBlock = extractFnBlock(androidMessagesC86, 'private fun ConversationRow(');
	mustInclude('Android 会话行未读昵称 600（SemiBold）', androidConversationRowBlock, 'FontWeight.SemiBold');
	mustInclude('Android 会话行时间 11sp', androidConversationRowBlock, 'fontSize = Tokens.FontSize.xs.sp');
	mustInclude('Android 会话行时间字重 Normal（400）', androidConversationRowBlock, 'fontWeight = FontWeight.Normal');
	const harmonyMessagePageC86 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/messages/pages/MessagePage.ets'), 'utf8');
	mustInclude('鸿蒙 会话行时间 11 档 + 显式 REGULAR（400）', harmonyMessagePageC86,
		'.lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n            .fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)');
	// Web 现状（锁稿型：ChatListItem 已是 44/14/11/12，本轮零改动）
	const webChatListItemC86 = readFileSync(join(repoRoot, 'frontend/src/components/messages/ChatListItem.svelte'), 'utf8');
	mustInclude('Web 会话行头像档（compact 40 / 常规 44）', webChatListItemC86, 'size={compact ? 40 : 44}');
	mustInclude('Web 会话行昵称 14（text-md）', webChatListItemC86, 'text-md');
	mustInclude('Web 会话行时间 11（text-xs）', webChatListItemC86, 'text-xs');
	mustInclude('Web 会话行末条 12（text-sm）', webChatListItemC86, 'text-sm');
	// C87：会话行头像按**行类型**分轨（canonical = 移动/平板画板：私聊 44 圆 / 群聊 44 方形 r12 + 群聊徽标）
	// —— Android 原用 avatarSm(40)，本轮改用新增语义档 avatarConversation(44)；Web 已合规（44 圆 / rounded 方形 + GroupChatBadge）。
	//    鸿蒙群聊头像为 44 圆形且无群聊徽标 → C89 已补齐（见下方 C89 断言）。
	const androidDimensC87 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Dimens.kt'), 'utf8');
	mustInclude('Android 会话行头像档 44（avatarConversation）', androidDimensC87, 'val avatarConversation = 44.dp');
	const androidConversationRowC87 = extractFnBlock(androidMessagesC86, 'private fun ConversationRow(');
	mustInclude('Android 会话行头像用 avatarConversation（44）', androidConversationRowC87, 'size = Dimens.avatarConversation');
	mustInclude('Android 群聊头像圆角方（iconTile r12）', androidConversationRowC87, 'AppShapes.iconTile');
	mustInclude('Web 群聊头像方形（rounded）', webChatListItemC86, "shape={isGroup ? 'rounded' : 'circle'}");
	mustInclude('Web 群聊徽标', webChatListItemC86, 'GroupChatBadge');
	mustInclude('鸿蒙 会话行头像 44（现状锁，防漂移）', harmonyMessagePageC86, 'avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL_PLUS');
	// C89：鸿蒙会话行头像按行类型分档（补齐 C87 登记项）—— 私聊 44 圆 / 群聊 44 圆角方（'square' → RADIUS.SM=12）
	// + 右下 16 群聊徽标（对齐 Figma 1299:2699：16×16 r9999 accent 实底 + 2px surface 环；Web GroupChatBadge / Android ic_badge_group）。
	const harmonySystemAvatarC89 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemAvatar.ets'), 'utf8');
	mustInclude('鸿蒙 SystemAvatar 新增 showGroupBadge（默认 false，不影响其它调用方）', harmonySystemAvatarC89, '@Prop showGroupBadge: boolean = false;');
	const harmonyAvatarContentC89 = extractFnBlock(harmonySystemAvatarC89, 'private buildAvatarContent()');
	mustInclude('鸿蒙 群聊徽标按 showGroupBadge 渲染', harmonyAvatarContentC89, 'if (this.showGroupBadge) {');
	mustInclude('鸿蒙 群聊徽标图标 AppIcon.GROUP', harmonyAvatarContentC89, 'icon: AppIcon.GROUP');
	mustInclude('鸿蒙 群聊徽标实底 accent', harmonyAvatarContentC89, 'this.getPalette().accentBackground');
	const badgeRing = '        .borderRadius(DesignConstants.RADIUS.FULL)\n' +
		'        .backgroundColor(this.getPalette().surfaceBackground)\n' +
		'        .offset({ x: 2, y: 2 })';
	mustInclude('鸿蒙 群聊徽标外环 surface + 外扩 2（外环实例）', harmonyAvatarContentC89, badgeRing);
	const harmonyChatItemC89 = extractFnBlock(harmonyMessagePageC86, 'buildChatItem(item: ChatItem)');
	mustInclude('鸿蒙 会话行头像 shape 按行类型（群聊 square / 私聊 circle）', harmonyChatItemC89, "shape: item.type === 'group' ? 'square' : 'circle'");
	mustInclude('鸿蒙 会话行群聊显示徽标', harmonyChatItemC89, "showGroupBadge: item.type === 'group'");
	const harmonyConstantsC89 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/constants/DesignConstants.ets'), 'utf8');
	mustInclude('鸿蒙 群聊徽标外径档 16', harmonyConstantsC89, 'GROUP_BADGE_SIZE: 16');
	mustInclude('鸿蒙 群聊徽标图标档 9', harmonyConstantsC89, 'GROUP_BADGE_ICON_SIZE: 9');
	// C90：行式条头像 1px accent-border-soft 描边三端对齐 + 名片卡 48 无描边（Figma 1299:3391 / 1299:3196 / 1302:9132 / 1303:17615）
	const androidAvatarC90 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/Avatar.kt'), 'utf8');
	mustInclude('Android Avatar 新增 ring 参数（默认 false）', androidAvatarC90, 'ring: Boolean = false');
	mustInclude('Android Avatar ring 走语义 token accentBorderSoft', androidAvatarC90, 'colors.accentBorderSoft');
	const androidNearbyCardsC90 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/NearbyCards.kt'), 'utf8');
	const androidHubRowBlockC90 = extractFnBlock(androidNearbyCardsC90, 'fun NearbyUserRow(');
	mustInclude('Android 行式条头像开启 ring', androidHubRowBlockC90, 'ring = true');
	const harmonyUserCardC90 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/nearby/components/UserCard.ets'), 'utf8');
	const harmonyHubRowBlockC90 = extractFnBlock(harmonyUserCardC90, 'private buildRow()');
	mustInclude('鸿蒙 行式条头像开启 ring', harmonyHubRowBlockC90, 'ring: true');
	const harmonyAvatarC90 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemAvatar.ets'), 'utf8');
	mustInclude('鸿蒙 SystemAvatar 新增 ring 参数（默认 false）', harmonyAvatarC90, '@Prop ring: boolean = false;');
	const harmonyAvatarBorderC90 = extractFnBlock(harmonyAvatarC90, 'private getBorderOptions()');
	mustInclude('鸿蒙 SystemAvatar ring 宽 1vp（HAIRLINE）', harmonyAvatarBorderC90, 'width: DesignConstants.BORDER_WIDTH.HAIRLINE,');
	mustInclude('鸿蒙 SystemAvatar ring 取 accentBorderSoft', harmonyAvatarBorderC90, 'color: this.getPalette().accentBorderSoft');
	const webEntityRowC90 = readFileSync(join(repoRoot, 'frontend/src/components/list/EntityRow.svelte'), 'utf8');
	mustInclude('Web EntityRow 仅 row 档带描边环（card 48 无描边）', webEntityRowC90, "ring={tone !== 'card'}");
	const webUserCardC90 = readFileSync(join(repoRoot, 'frontend/src/components/data-display/UserCard.svelte'), 'utf8');
	mustExclude('Web UserCard 1x1 头像不得带 accent 描边环', webUserCardC90, 'ring-accent-default/20');
	if ((webUserCardC90.match(/ring-2 ring-accent-default\/30/g) || []).length !== 1) {
		problems.push('Web UserCard 2x1 名片卡头像须去除 accent 描边环（Figma 48 无描边；仅 2x2 无 Figma 对应画板的变体保留 1 处）');
	}
	// C91：Android 次要文字 labelSmall（11sp/500）逐域收敛 批 1 —— 消息 / 通知 / 关系（复用既有 HotSpotTextStyles）
	const androidMessagesC91 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/MessagesScreen.kt'), 'utf8');
	const androidNotifyC91 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/NotifyScreen.kt'), 'utf8');
	const androidRelC91 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/RelationshipsScreen.kt'), 'utf8');
	const expectOccurrences = (label, text, needle, expected) => {
		const got = text.split(needle).length - 1;
		if (got !== expected) problems.push(`${label} 应为 ${expected} 处（当前 ${got}）`);
	};
	for (const [name, txt] of [['MessagesScreen', androidMessagesC91], ['NotifyScreen', androidNotifyC91], ['RelationshipsScreen', androidRelC91]]) {
		mustInclude(`Android ${name} 导入 HotSpotTextStyles`, txt, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	}
	// 消息：未读/全部已读 meta 11/400（Web text-xs / 鸿蒙 XS）；「最近」10 + 1.4 字距 + 400（Web .eyebrow / 鸿蒙 MessagePage；Figma 消息列表画板待补核）
	expectOccurrences('Android MessagesScreen labelSmall 归零（C91）', androidMessagesC91, 'typography.labelSmall', 0);
	expectOccurrences('Android MessagesScreen 未读 meta 走 HotSpotTextStyles.caption', androidMessagesC91, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android MessagesScreen「最近」走 micro + 1.4 字距（10/400）', androidMessagesC91, 'style = HotSpotTextStyles.micro.copy(letterSpacing = 1.4.sp),', 1);
	// 通知：通知行时间 11/400（Figma 11/400）；公告时间 10/400（Web text-xxs / 鸿蒙 XS2）；分组计数保留 labelSmall 11/500（Figma/SectionHead count 11/500）
	expectOccurrences('Android NotifyScreen labelSmall 保留 2 处分组计数（11/500）', androidNotifyC91, 'typography.labelSmall', 2);
	expectOccurrences('Android NotifyScreen 分组标题（新消息/平台公告）走 eyebrow（10/500）', androidNotifyC91, 'style = HotSpotTextStyles.eyebrow,', 2);
	expectOccurrences('Android NotifyScreen typography.titleSmall 4 处（tab 标签 + 公告卡标题 + 通知行首行 12 + 入群邀请群名 12，C110 起首行 = 发送者名 + 动作文案同行，C112 起 + 邀请群名）', androidNotifyC91, 'typography.titleSmall', 4);
	expectOccurrences('Android NotifyScreen 通知行时间走 HotSpotTextStyles.caption', androidNotifyC91, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android NotifyScreen 公告时间走 HotSpotTextStyles.micro', androidNotifyC91, 'style = HotSpotTextStyles.micro,', 1);
	// 关系：tab 计数 10/400（Figma 关系画板 10/400）；说明/屏蔽 meta/副文/在线离线 11/400（Figma 关系画板 11/400；Web text-xs）
	expectOccurrences('Android RelationshipsScreen labelSmall 归零（C91）', androidRelC91, 'typography.labelSmall', 0);
	expectOccurrences('Android RelationshipsScreen 次要文字走 HotSpotTextStyles.caption（4 处）', androidRelC91, 'style = HotSpotTextStyles.caption,', 4);
	expectOccurrences('Android RelationshipsScreen tab 计数走 HotSpotTextStyles.micro（1 处）', androidRelC91, 'style = HotSpotTextStyles.micro,', 1);
	// C92：Android labelSmall 逐域收敛 批 2 —— 附近模块（NearbyCards 16→8；群组卡距离补 accent）
	const androidNearbyCardsC92 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/NearbyCards.kt'), 'utf8');
	mustInclude('Android NearbyCards 导入 HotSpotTextStyles', androidNearbyCardsC92, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	expectOccurrences('Android NearbyCards labelSmall 保留 8（均 Figma 11/500）', androidNearbyCardsC92, 'typography.labelSmall', 8);
	expectOccurrences('Android NearbyCards caption 6 处（位置胶囊/统计卡副标 + 群组卡成员/距离 ×2）', androidNearbyCardsC92, 'style = HotSpotTextStyles.caption,', 6);
	expectOccurrences('Android NearbyCards micro.copy(Medium) 2 处（分类胶囊 + 瞬间日期角标，10/500）', androidNearbyCardsC92, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 2);
	const nearbyBlocksC92 = [
		['fun NearbyLocationChip(', 1, 0],
		['fun NearbyStatsCard(', 1, 0],
		['private fun NearbyStatItem(', 0, 1],
		['fun NearbySectionHead(', 0, 2],
		['fun NearbyFilterChips(', 0, 1],
		['fun NearbyFollowButton(', 0, 1],
		['fun NearbyGroupCard(', 2, 0],
		['fun NearbyGroupListCard(', 2, 0],
		['fun NearbyMomentCard(', 0, 3]
	];
	for (const [fn, capN, lsN] of nearbyBlocksC92) {
		const blk = extractFnBlock(androidNearbyCardsC92, fn);
		expectOccurrences(`Android ${fn} caption`, blk, 'style = HotSpotTextStyles.caption,', capN);
		expectOccurrences(`Android ${fn} labelSmall`, blk, 'typography.labelSmall', lsN);
	}
	const groupCardC92 = extractFnBlock(androidNearbyCardsC92, 'fun NearbyGroupCard(');
	expectOccurrences('Android NearbyGroupCard 距离图标 accent', groupCardC92, 'tint = colors.accent', 1);
	expectOccurrences('Android NearbyGroupCard 距离文字 accent（含首字兜底共 2 处 accent 文色）', groupCardC92, 'color = colors.accent,', 2);
	const groupListCardC92 = extractFnBlock(androidNearbyCardsC92, 'fun NearbyGroupListCard(');
	expectOccurrences('Android NearbyGroupListCard 分类胶囊 10/500', groupListCardC92, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 1);
	expectOccurrences('Android NearbyGroupListCard 距离图标 accent', groupListCardC92, 'tint = colors.accent', 1);
	expectOccurrences('Android NearbyGroupListCard 距离文字 accent（含首字兜底共 2 处 accent 文色）', groupListCardC92, 'color = colors.accent,', 2);
	const nearbyMomentC92 = extractFnBlock(androidNearbyCardsC92, 'fun NearbyMomentCard(');
	expectOccurrences('Android NearbyMomentCard 日期角标 10/500', nearbyMomentC92, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 1);
	const nearbyPeopleC92 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/NearbyPeopleScreen.kt'), 'utf8');
	const nearbyGroupsC92 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/NearbyGroupsScreen.kt'), 'utf8');
	expectOccurrences('Android NearbyPeopleScreen 排序 labelSmall 保留 1（Figma 11/500）', nearbyPeopleC92, 'typography.labelSmall', 1);
	expectOccurrences('Android NearbyGroupsScreen 人在线 labelSmall 保留 1（Figma 11/500）', nearbyGroupsC92, 'typography.labelSmall', 1);
	// C93：首页信息流卡片三端对齐 Figma 首页信息流（移动 1298:114 / 平板 1301:5646 / 桌面 1303:12567）
	const webHomeFeedC93 = readFileSync(join(repoRoot, 'frontend/src/components/home/HomeFeedItem.svelte'), 'utf8');
	expectOccurrences('Web HomeFeedItem 作者 11/12 · 500', webHomeFeedC93, 'min-h-[1.125rem] truncate text-left text-xs font-medium sm:text-sm', 1);
	expectOccurrences('Web HomeFeedItem 正文 14/18 · 500', webHomeFeedC93, 'line-clamp-2 text-md font-medium leading-tight sm:text-lg', 1);
	expectOccurrences('Web HomeFeedItem 图数角标恒 10/500（去 sm:text-xs）', webHomeFeedC93, 'media-badge gap-0.5 sm:gap-1 text-xxs whitespace-nowrap', 1);
	const harmonyMomentFeedC93 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/MomentFeedCard.ets'), 'utf8');
	const harmonyOverlayC93 = extractFnBlock(harmonyMomentFeedC93, 'private buildOverlayCard()');
	expectOccurrences('鸿蒙 MomentFeedCard overlay 作者 11/500（XS + MEDIUM）', harmonyOverlayC93, '.fontSize(DesignConstants.FONT.SIZE.XS)\n                .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)', 1);
	expectOccurrences('鸿蒙 MomentFeedCard overlay 作者不再 SEMIBOLD', harmonyOverlayC93, 'DesignConstants.FONT.WEIGHT.SEMIBOLD', 0);
	expectOccurrences('鸿蒙 MomentFeedCard 图数角标 stacked 10/500', harmonyMomentFeedC93, '.fontSize(DesignConstants.FONT.SIZE.XS2)\n            .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)\n            .fontColor(this.getPalette().textPrimary)', 1);
	expectOccurrences('鸿蒙 MomentFeedCard 图数角标 overlay 10/500', harmonyMomentFeedC93, '.fontSize(DesignConstants.FONT.SIZE.XS2)\n                .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)\n                .fontColor(DesignConstants.COLOR.WHITE)', 1);
	const harmonyMediaOverlayC93 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/media/MediaOverlay.ets'), 'utf8');
	expectOccurrences('鸿蒙 MediaActionButton 计数 11/500（XS + MEDIUM）', harmonyMediaOverlayC93, 'Text(this.label)\n          .fontSize(DesignConstants.FONT.SIZE.XS)\n          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)', 1);
	const androidMomentCardC93 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/MomentCard.kt'), 'utf8');
	mustInclude('Android MomentCard 导入 HotSpotTextStyles', androidMomentCardC93, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	expectOccurrences('Android MomentCard labelSmall 保留 3', androidMomentCardC93, 'typography.labelSmall', 3);
	expectOccurrences('Android MomentCard micro 2 处（位置 + 底部时间 10/400）', androidMomentCardC93, 'style = HotSpotTextStyles.micro,', 2);
	expectOccurrences('Android MomentCard 标签 micro+Medium 10/500（1 处）', androidMomentCardC93, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 1);
	expectOccurrences('Android MomentCard compact 中等字重条件覆盖 2 处（作者/正文）', androidMomentCardC93, 'fontWeight = if (compact) FontWeight.Medium else FontWeight.SemiBold,', 2);
	mustExclude('Android MomentCard 紧凑正文不得回退 labelSmall+SemiBold', androidMomentCardC93, 'labelSmall.copy(fontWeight = FontWeight.SemiBold)');
	const momentCardBlockC93 = extractFnBlock(androidMomentCardC93, 'fun MomentCard(');
	expectOccurrences('Android MomentCard 块内 labelSmall 2 处（作者 style + 非 compact 时间）', momentCardBlockC93, 'typography.labelSmall', 2);
	expectOccurrences('Android MomentCard 块内 micro 2 处', momentCardBlockC93, 'style = HotSpotTextStyles.micro,', 2);
	const actionCountBlockC93 = extractFnBlock(androidMomentCardC93, 'private fun ActionCount(');
	expectOccurrences('Android ActionCount labelSmall 1 处（11/500）', actionCountBlockC93, 'typography.labelSmall', 1);
	// C94：附近瞬间卡三端对齐 Figma「附近瞬间」（移动 1299:3028 / 平板 1302:8513 / 桌面 1303:17007）
	const webMomentCardC94 = readFileSync(join(repoRoot, 'frontend/src/components/moments/MomentCard.svelte'), 'utf8');
	expectOccurrences('Web MomentCard 图上正文 12/500（text-sm font-medium）', webMomentCardC94, "line-clamp-2 {isHorizontal || isHero ? 'line-clamp-3 sm:text-base' : ''} text-sm font-medium leading-snug", 1);
	expectOccurrences('Web MomentCard 作者按钮 11/500', webMomentCardC94, 'min-h-[1.125rem] truncate text-left text-xs font-medium hit-slop-44 focus-ring', 1);
	expectOccurrences('Web MomentCard 作者 span 11/500', webMomentCardC94, 'min-w-0 truncate text-xs font-medium', 1);
	expectOccurrences('Web MomentCard 无图文字卡正文 500（保留 sm:text-base）', webMomentCardC94, 'line-clamp-3 text-sm font-medium leading-relaxed text-text-primary text-balance sm:line-clamp-5 sm:text-base', 1);
	const harmonyMomentWallC94 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/moments/components/MomentWallCard.ets'), 'utf8');
	expectOccurrences('鸿蒙 MomentWallCard 图上正文 12/500', harmonyMomentWallC94, "Text(cleanPlainText(this.moment.description))\n                  .fontSize(DesignConstants.FONT.SIZE.SM)\n                  .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))\n                  .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)", 1);
	expectOccurrences('鸿蒙 MomentWallCard 文字卡正文 12/500', harmonyMomentWallC94, "Text(cleanPlainText(this.moment.description) || '（无描述）')\n          .fontSize(DesignConstants.FONT.SIZE.SM)\n          .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.SM, DesignConstants.FONT.LINE_RATIO.CARD))\n          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)", 1);
	expectOccurrences('鸿蒙 MomentWallCard footer 作者 11/500', harmonyMomentWallC94, "Text(this.getNickname())\n          .fontSize(DesignConstants.FONT.SIZE.XS)\n          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)", 1);
	const androidNearbyCardsC94 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/NearbyCards.kt'), 'utf8');
	const nearbyMomentBlockC94 = extractFnBlock(androidNearbyCardsC94, 'fun NearbyMomentCard(');
	expectOccurrences('Android NearbyMomentCard 文字卡正文 12/500', nearbyMomentBlockC94, 'style = MaterialTheme.typography.bodyMedium,\n                            fontWeight = FontWeight.Medium,', 1);
	// C95：Android labelSmall 逐域收敛 批 4（瞬间详情/个人中心/他人主页/编辑资料）+ 鸿蒙瞬间详情作者次级行 12px
	const androidMomentDetailC95 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/MomentDetailScreen.kt'), 'utf8');
	const androidMeC95 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/MeScreen.kt'), 'utf8');
	const androidUserProfileC95 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/UserProfileScreen.kt'), 'utf8');
	const androidEditProfileC95 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/EditProfileScreen.kt'), 'utf8');
	for (const [name, txt] of [['MomentDetailScreen', androidMomentDetailC95], ['MeScreen', androidMeC95], ['UserProfileScreen', androidUserProfileC95], ['EditProfileScreen', androidEditProfileC95]]) {
		mustInclude(`Android ${name} 导入 HotSpotTextStyles（C95）`, txt, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	}
	expectOccurrences('Android MomentDetailScreen labelSmall 保留 1（TopicTag #话题 11/500）', androidMomentDetailC95, 'typography.labelSmall', 1);
	expectOccurrences('Android MomentDetailScreen 动作计数走 numeric 12/500', androidMomentDetailC95, 'style = HotSpotTextStyles.numeric,', 1);
	expectOccurrences('Android MomentDetailScreen caption 3 处（既有 2 + 编辑标签计数 11/400）', androidMomentDetailC95, 'style = HotSpotTextStyles.caption,', 3);
	const momentBodyC95 = extractFnBlock(androidMomentDetailC95, 'private fun MomentBody(');
	mustInclude('Android MomentDetail 作者次级行 bodyMedium 12/400', momentBodyC95, 'style = MaterialTheme.typography.bodyMedium,');
	mustInclude('Android MomentDetail 位置段 SpanStyle Medium（12/500）', momentBodyC95, 'withStyle(SpanStyle(fontWeight = FontWeight.Medium)) { append(metaLocation) }');
	const detailCountC95 = extractFnBlock(androidMomentDetailC95, 'private fun DetailCount(');
	expectOccurrences('Android MomentDetail 动作计数 block numeric 1', detailCountC95, 'style = HotSpotTextStyles.numeric,', 1);
	expectOccurrences('Android MomentDetail 动作计数 block labelSmall 0', detailCountC95, 'typography.labelSmall', 0);
	const topicTagC95 = extractFnBlock(androidMomentDetailC95, 'private fun TopicTag(');
	expectOccurrences('Android MomentDetail TopicTag labelSmall 保留 1', topicTagC95, 'typography.labelSmall', 1);
	expectOccurrences('Android MeScreen labelSmall 保留 2（统计标签 + 菜单计数 11/500）', androidMeC95, 'typography.labelSmall', 2);
	expectOccurrences('Android MeScreen caption 4 处（句柄/位置/分区说明/菜单副文 11/400）', androidMeC95, 'style = HotSpotTextStyles.caption,', 4);
	expectOccurrences('Android UserProfileScreen labelSmall 保留 3（最近瞬间分区计数 + 标签 + 统计标签 11/500；群组/反应过的瞬间计数 C107 改 12/500 numeric）', androidUserProfileC95, 'typography.labelSmall', 3);
	expectOccurrences('Android UserProfileScreen caption 4 处（备注提示/句柄/位置/屏蔽提示 11/400）', androidUserProfileC95, 'style = HotSpotTextStyles.caption,', 4);
	const galleryEmptyC95 = extractFnBlock(androidUserProfileC95, 'private fun GalleryEmpty(');
	expectOccurrences('Android GalleryEmpty bodyMedium 2 处（标题既有 + 说明 12/400，对齐 Web EmptyState / 鸿蒙 SM）', galleryEmptyC95, 'style = MaterialTheme.typography.bodyMedium,', 2);
	expectOccurrences('Android GalleryEmpty 说明不再用 labelSmall', galleryEmptyC95, 'typography.labelSmall', 0);
	expectOccurrences('Android EditProfileScreen labelSmall 保留 1（标签胶囊）', androidEditProfileC95, 'typography.labelSmall', 1);
	expectOccurrences('Android EditProfileScreen caption 5 处（句柄/说明/计数 ×2/分区说明 11/400）', androidEditProfileC95, 'style = HotSpotTextStyles.caption,', 5);
	expectOccurrences('Android EditProfile 可点选胶囊选中字重 SemiBold 2 处（对齐 Web TagPill / 鸿蒙 ProfileEditPage 600）', androidEditProfileC95, 'FontWeight.SemiBold else FontWeight.Normal', 2);
	expectOccurrences('Android EditProfile 选中字重不再用 Medium', androidEditProfileC95, 'FontWeight.Medium else FontWeight.Normal', 0);
	const harmonyMomentDetailC95 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/moments/pages/MomentDetailPage.ets'), 'utf8');
	mustInclude('鸿蒙 MomentDetail 位置 12/500', harmonyMomentDetailC95, "Text(moment.location.location_name)\n                  .fontSize(DesignConstants.FONT.SIZE.SM)\n                  .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))\n                  .fontColor(this.getCurrentThemePalette().accentBackground)\n                  .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)");
	mustInclude('鸿蒙 MomentDetail 分隔点 12/400', harmonyMomentDetailC95, "Text('·')\n                  .fontSize(DesignConstants.FONT.SIZE.SM)\n                  .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))\n                  .fontColor(this.getCurrentThemePalette().textTertiary)");
	mustInclude('鸿蒙 MomentDetail 时间 12/400', harmonyMomentDetailC95, "Text(this.formatTime(moment.created_at))\n                .fontSize(DesignConstants.FONT.SIZE.SM)\n                .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))\n                .fontColor(this.getCurrentThemePalette().textSecondary)");
	const webMomentPostBodyC95 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/moments/[momentId]/MomentPostBody.svelte'), 'utf8');
	expectOccurrences('Web MomentPostBody 元信息行 12/400', webMomentPostBodyC95, 'mt-0.5 flex items-center gap-1.5 text-sm text-text-secondary', 1);
	expectOccurrences('Web MomentPostBody 位置 12/500 accent', webMomentPostBodyC95, 'flex min-w-0 items-center gap-1 font-medium text-accent-default', 1);
	expectOccurrences('Web MomentPostBody 计数 12/500（snippet + 点赞计数 2 处）', webMomentPostBodyC95, 'text-sm font-medium tabular-nums', 2);
	// C96：Android labelSmall 批 5 —— 设置页（18 处说明/辅助/错误 11/400 + 2 处主题/外观选项标签 11/600）
	const androidSettingsC96 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/SettingsScreen.kt'), 'utf8');
	mustInclude('Android SettingsScreen 导入 HotSpotTextStyles', androidSettingsC96, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	expectOccurrences('Android SettingsScreen labelSmall 归零（20→0）', androidSettingsC96, 'typography.labelSmall', 0);
	expectOccurrences('Android SettingsScreen caption 19 处（说明/辅助/错误 11/400；C108「编辑资料」由 labelMedium 12/500 改 caption 11/400）', androidSettingsC96, 'style = HotSpotTextStyles.caption,', 19);
	expectOccurrences('Android SettingsScreen 选项标签 caption+SemiBold 2 处（11/600）', androidSettingsC96, 'style = HotSpotTextStyles.caption.copy(fontWeight = FontWeight.SemiBold),', 2);
	expectOccurrences('Android SettingsScreen 不再显式 FontWeight.Medium', androidSettingsC96, 'FontWeight.Medium', 0);
	const themeOptionC96 = extractFnBlock(androidSettingsC96, 'private fun ThemeOptionCard(');
	const darkModeOptionC96 = extractFnBlock(androidSettingsC96, 'private fun DarkModeOptionCard(');
	expectOccurrences('Android ThemeOptionCard 标签 caption+SemiBold 1', themeOptionC96, 'style = HotSpotTextStyles.caption.copy(fontWeight = FontWeight.SemiBold),', 1);
	expectOccurrences('Android DarkModeOptionCard 标签 caption+SemiBold 1', darkModeOptionC96, 'style = HotSpotTextStyles.caption.copy(fontWeight = FontWeight.SemiBold),', 1);
	const webSettingsControlC96 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/settings/SettingsControlRow.svelte'), 'utf8');
	expectOccurrences('Web SettingsControlRow 说明 11/400', webSettingsControlC96, 'mt-0.5 text-xs leading-relaxed text-text-secondary', 1);
	const webSettingsSectionC96 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/settings/SettingsSection.svelte'), 'utf8');
	expectOccurrences('Web SettingsSection 说明 11/400', webSettingsSectionC96, 'mt-1 text-xs leading-relaxed text-text-secondary break-words max-w-full', 1);
	const webAppearanceC96 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/settings/AppearanceSection.svelte'), 'utf8');
	expectOccurrences('Web AppearanceSection 选项标签 11/12·600（2 处）', webAppearanceC96, 'text-xs sm:text-sm font-semibold truncate transition-colors', 2);
	const harmonySettingsSupportC96 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/settings/pages/SettingsSupport.ets'), 'utf8');
	expectOccurrences('鸿蒙 SettingsSupport 主题卡 + 外观模式选项标签 11/600（XS + SEMIBOLD，2 处）', harmonySettingsSupportC96, 'Text(this.label)\n        .fontSize(DesignConstants.FONT.SIZE.XS)\n        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n        .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)', 2);
	// C97：Android labelSmall 批 6 —— 管理后台列表/说明（公告/举报/群组详情 3 文件 10 处 → caption 11/400）
	const androidAdminAnnC97 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminAnnouncementsScreen.kt'), 'utf8');
	const androidAdminRepC97 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminReportsScreen.kt'), 'utf8');
	const androidAdminGrpC97 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminGroupDetailScreen.kt'), 'utf8');
	const androidAdminHomeC97 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminHomeScreen.kt'), 'utf8');
	for (const [name, txt] of [['AdminAnnouncementsScreen', androidAdminAnnC97], ['AdminReportsScreen', androidAdminRepC97], ['AdminGroupDetailScreen', androidAdminGrpC97]]) {
		mustInclude(`Android ${name} 导入 HotSpotTextStyles（C97）`, txt, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	}
	expectOccurrences('Android AdminAnnouncementsScreen labelSmall 归零（3→0）', androidAdminAnnC97, 'typography.labelSmall', 0);
	expectOccurrences('Android AdminAnnouncementsScreen caption 3 处', androidAdminAnnC97, 'style = HotSpotTextStyles.caption,', 3);
	const adminAnnRowC97 = extractFnBlock(androidAdminAnnC97, 'private fun AnnouncementRow(');
	expectOccurrences('Android AnnouncementRow caption 2 处（时间 + 发布人/阅读 meta）', adminAnnRowC97, 'style = HotSpotTextStyles.caption,', 2);
	expectOccurrences('Android AdminReportsScreen labelSmall 归零（4→0）', androidAdminRepC97, 'typography.labelSmall', 0);
	expectOccurrences('Android AdminReportsScreen caption 4 处', androidAdminRepC97, 'style = HotSpotTextStyles.caption,', 4);
	const adminRepRowC97 = extractFnBlock(androidAdminRepC97, 'private fun AdminReportRow(');
	expectOccurrences('Android AdminReportRow caption 2 处（时间 + 举报人 meta）', adminRepRowC97, 'style = HotSpotTextStyles.caption,', 2);
	expectOccurrences('Android AdminGroupDetailScreen labelSmall 归零（3→0）', androidAdminGrpC97, 'typography.labelSmall', 0);
	expectOccurrences('Android AdminGroupDetailScreen caption 3 处（群组 ID/群主 ID/成员角色·加入时间）', androidAdminGrpC97, 'style = HotSpotTextStyles.caption,', 3);
	expectOccurrences('Android AdminHomeScreen labelSmall 归零（C104 收口 1→0）', androidAdminHomeC97, 'typography.labelSmall', 0);
	// C98：Android labelSmall 批 7 —— 管理后台状态徽标/标签 meta（AdminTags 2→0 / AdminUsers 1→0 / AdminUserDetail 1→0）+ 鸿蒙个人资料统计标签 11/500
	const androidAdminTagsC98 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminTagsScreen.kt'), 'utf8');
	const androidAdminUsersC98 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminUsersScreen.kt'), 'utf8');
	const androidAdminUserDetailC98 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminUserDetailScreen.kt'), 'utf8');
	for (const [name, txt] of [['AdminTagsScreen', androidAdminTagsC98], ['AdminUsersScreen', androidAdminUsersC98], ['AdminUserDetailScreen', androidAdminUserDetailC98]]) {
		mustInclude(`Android ${name} 导入 HotSpotTextStyles（C98）`, txt, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	}
	expectOccurrences('Android AdminTagsScreen labelSmall 归零（2→0）', androidAdminTagsC98, 'typography.labelSmall', 0);
	expectOccurrences('Android AdminTagsScreen caption 1 处（使用/创建 meta 11/400）', androidAdminTagsC98, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android AdminTagsScreen 已屏蔽状态 micro.copy（C105 已替换 Badge → 0）', androidAdminTagsC98, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 0);
	const adminTagRowC98 = extractFnBlock(androidAdminTagsC98, 'private fun TagRow(');
	expectOccurrences('Android AdminTags TagRow caption 1', adminTagRowC98, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android AdminTags TagRow micro.copy（C105 已替换 Badge → 0）', adminTagRowC98, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 0);
	expectOccurrences('Android AdminUsersScreen labelSmall 归零（1→0）', androidAdminUsersC98, 'typography.labelSmall', 0);
	expectOccurrences('Android AdminUsersScreen 正常/已封禁 micro.copy（C105 已替换 Badge → 0）', androidAdminUsersC98, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 0);
	expectOccurrences('Android AdminUserDetailScreen labelSmall 归零（1→0）', androidAdminUserDetailC98, 'typography.labelSmall', 0);
	expectOccurrences('Android AdminUserDetailScreen 正常/已封禁 micro.copy（C105 已替换 Badge → 0）', androidAdminUserDetailC98, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 0);
	const harmonyProfileAtomsC98 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/me/components/ProfileHeaderAtoms.ets'), 'utf8');
	mustInclude('鸿蒙 ProfileHeaderAtoms 导入 textLineHeight', harmonyProfileAtomsC98, "import { DesignConstants, textLineHeight } from '../../../constants/DesignConstants';");
	mustInclude('鸿蒙 ProfileStatsRow 统计标签 11/500（XS + 行高 + MEDIUM）', harmonyProfileAtomsC98, 'Text(stat.label)\n              .fontSize(DesignConstants.FONT.SIZE.XS)\n              .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n              .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)\n              .fontColor(AppThemeManager.getPaletteById(this.resolvedThemeId).accentBackground)');
	expectOccurrences('鸿蒙 ProfileHeaderAtoms 不再用 XS2', harmonyProfileAtomsC98, 'FONT.SIZE.XS2', 0);
	const harmonyExternalC98 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/me/components/ExternalProfileView.ets'), 'utf8');
	mustInclude('鸿蒙 ExternalProfileView 统计标签 11/500（XS + MEDIUM）', harmonyExternalC98, 'Text(label)\n        .fontSize(DesignConstants.FONT.SIZE.XS)\n        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n        .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)\n        .fontColor(this.getPalette().textSecondary)');
	const webAdminTagsC98 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/admin/tags/+page.svelte'), 'utf8');
	expectOccurrences('Web 管理后台标签 已屏蔽走 danger Badge（sm 10/500）', webAdminTagsC98, '<Badge tone="danger">已屏蔽</Badge>', 1);
	const webAdminUsersC98 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/admin/users/+page.svelte'), 'utf8');
	expectOccurrences('Web 管理后台用户 已封禁走 danger Badge（sm 10/500）', webAdminUsersC98, '<Badge tone="danger">已封禁</Badge>', 1);
	expectOccurrences('Web 管理后台用户 正常走 online Badge（sm 10/500）', webAdminUsersC98, '<Badge tone="online">正常</Badge>', 1);
	// C99：Android labelSmall 批 8 —— 管理后台审计/统计（AdminAudit 11→6 / AdminStats 11→3 → caption/micro）
	const androidAdminAuditC99 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminAuditScreen.kt'), 'utf8');
	const androidAdminStatsC99 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminStatsScreen.kt'), 'utf8');
	for (const [name, txt] of [['AdminAuditScreen', androidAdminAuditC99], ['AdminStatsScreen', androidAdminStatsC99]]) {
		mustInclude(`Android ${name} 导入 HotSpotTextStyles（C99）`, txt, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	}
	expectOccurrences('Android AdminAuditScreen labelSmall 保留 6（时间筛选/详情标题/复制/DetailLine/目标标签/operator·time）', androidAdminAuditC99, 'typography.labelSmall', 6);
	expectOccurrences('Android AdminAuditScreen caption 5 处（汇总/日志 ID/目标行/详情/网络 meta）', androidAdminAuditC99, 'style = HotSpotTextStyles.caption,', 5);
	const auditRowBlockC99 = extractFnBlock(androidAdminAuditC99, 'private fun AuditRow(');
	expectOccurrences('Android AuditRow caption 3 处（目标行/详情/网络）', auditRowBlockC99, 'style = HotSpotTextStyles.caption,', 3);
	expectOccurrences('Android AuditRow labelSmall 保留 2（目标 accent 标签 + operator·time）', auditRowBlockC99, 'typography.labelSmall', 2);
	const detailLineC99 = extractFnBlock(androidAdminAuditC99, 'private fun DetailLine(');
	expectOccurrences('Android DetailLine labelSmall 保留 1', detailLineC99, 'typography.labelSmall', 1);
	expectOccurrences('Android AdminStatsScreen labelSmall 保留 1（TotalCell 统计卡标签 11/500）', androidAdminStatsC99, 'typography.labelSmall', 1);
	expectOccurrences('Android AdminStatsScreen caption 7 处', androidAdminStatsC99, 'style = HotSpotTextStyles.caption,', 7);
	expectOccurrences('Android AdminStatsScreen micro 3 处（统计生成行 + TrendChart 数值/日期轴 10/400）', androidAdminStatsC99, 'style = HotSpotTextStyles.micro,', 3);
	const totalCellC99 = extractFnBlock(androidAdminStatsC99, 'private fun TotalCell(');
	expectOccurrences('Android TotalCell labelSmall 保留 1（Figma 统计卡标签 11/500）', totalCellC99, 'typography.labelSmall', 1);
	const trendChartC99 = extractFnBlock(androidAdminStatsC99, 'private fun TrendChart(');
	expectOccurrences('Android TrendChart labelSmall 归零（C100：数值/日期轴 → micro 10/400）', trendChartC99, 'typography.labelSmall', 0);
	expectOccurrences('Android TrendChart micro 2 处', trendChartC99, 'style = HotSpotTextStyles.micro,', 2);
	const placeRowC99 = extractFnBlock(androidAdminStatsC99, 'private fun PlaceRow(');
	expectOccurrences('Android PlaceRow caption 2 处（排名 + breakdown meta）', placeRowC99, 'style = HotSpotTextStyles.caption,', 2);
	const regionRowC99 = extractFnBlock(androidAdminStatsC99, 'private fun RegionRow(');
	expectOccurrences('Android RegionRow caption 2 处（排名 + 坐标 breakdown meta）', regionRowC99, 'style = HotSpotTextStyles.caption,', 2);
	const webAdminStatsC99 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/admin/stats/+page.svelte'), 'utf8');
	expectOccurrences('Web 管理后台统计 生成时间 10/400', webAdminStatsC99, 'text-xxs text-text-secondary\">统计生成于', 1);
	expectOccurrences('Web 管理后台统计 明细汇总 11/400', webAdminStatsC99, 'text-xs text-text-secondary\">已加载', 1);
	const webAdminAuditC99 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/admin/audit/+page.svelte'), 'utf8');
	expectOccurrences('Web 管理后台审计 目标类型 text-xs 11/400', webAdminAuditC99, 'text-xs text-text-secondary\">{AUDIT_TARGET_LABELS', 1);
	// C100：Android labelSmall 批 9 —— 管理后台权限 AdminRbac 7→0（caption 5 + micro 1 + micro.copy(Medium) 1）
	const androidAdminRbacC100 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminRbacScreen.kt'), 'utf8');
	mustInclude('Android AdminRbacScreen 导入 HotSpotTextStyles（C100）', androidAdminRbacC100, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	mustInclude('Android AdminRbacScreen 导入 FontWeight（C100）', androidAdminRbacC100, 'import androidx.compose.ui.text.font.FontWeight');
	expectOccurrences('Android AdminRbacScreen labelSmall 归零（7→0）', androidAdminRbacC100, 'typography.labelSmall', 0);
	expectOccurrences('Android AdminRbacScreen caption 5 处（已选/搜索中/candidate ID/最近授权/权限列表）', androidAdminRbacC100, 'style = HotSpotTextStyles.caption,', 5);
	expectOccurrences('Android AdminRbacScreen micro 1 处（权限描述 10/400，Web text-xxs）', androidAdminRbacC100, 'style = HotSpotTextStyles.micro,', 1);
	expectOccurrences('Android AdminRbacScreen 权限数 micro.copy（C105 已替换 Badge → 0）', androidAdminRbacC100, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 0);
	const adminRowC100 = extractFnBlock(androidAdminRbacC100, 'private fun AdminRow(');
	expectOccurrences('Android AdminRbac AdminRow caption 1（最近授权 meta）', adminRowC100, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android AdminRbac AdminRow labelSmall 0', adminRowC100, 'typography.labelSmall', 0);
	const roleRowC100 = extractFnBlock(androidAdminRbacC100, 'private fun RoleRow(');
	expectOccurrences('Android AdminRbac RoleRow caption 1（权限列表）', roleRowC100, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android AdminRbac RoleRow micro.copy（C105 已替换 Badge → 0）', roleRowC100, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 0);
	expectOccurrences('Android AdminRbac RoleRow labelSmall 0', roleRowC100, 'typography.labelSmall', 0);
	const webAdminRbacC100 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/admin/rbac/+page.svelte'), 'utf8');
	expectOccurrences('Web 权限页 管理员用户 ID 11/400 mono', webAdminRbacC100, 'max-sm:hidden text-xs text-text-secondary font-mono', 1);
	expectOccurrences('Web 权限页 权限描述 10/400', webAdminRbacC100, 'text-xxs text-text-secondary', 1);
	expectOccurrences('Web 权限页 角色权限数 Badge（默认 sm 10/500）', webAdminRbacC100, '<Badge>{rolePermissions.length} 项</Badge>', 1);
	// C101：Android labelSmall 批 10 —— 我的举报/我的分享/会话管理（Reports 5→1 / MyShares 3→1 / Session 3→0）+ 鸿蒙举报时间/会话 meta 11/400
	const androidReportsC101 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/ReportsScreen.kt'), 'utf8');
	const androidSharesC101 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/MySharesScreen.kt'), 'utf8');
	const androidSessionC101 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/SessionManagementScreen.kt'), 'utf8');
	for (const [name, txt] of [['ReportsScreen', androidReportsC101], ['MySharesScreen', androidSharesC101], ['SessionManagementScreen', androidSessionC101]]) {
		mustInclude(`Android ${name} 导入 HotSpotTextStyles（C101）`, txt, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	}
	expectOccurrences('Android ReportsScreen labelSmall 保留 1（未构成违规动作标签 11/500）', androidReportsC101, 'typography.labelSmall', 1);
	expectOccurrences('Android ReportsScreen caption 4 处（条目数/描述/时间/处理结果说明）', androidReportsC101, 'style = HotSpotTextStyles.caption,', 4);
	const reportRowC101 = extractFnBlock(androidReportsC101, 'private fun ReportRow(');
	expectOccurrences('Android Reports ReportRow caption 3 处', reportRowC101, 'style = HotSpotTextStyles.caption,', 3);
	expectOccurrences('Android Reports ReportRow labelSmall 保留 1（动作标签 + Medium）', reportRowC101, 'typography.labelSmall', 1);
	expectOccurrences('Android MySharesScreen labelSmall 归零（C106 链接已失效提示改 caption → 0）', androidSharesC101, 'typography.labelSmall', 0);
	expectOccurrences('Android MySharesScreen caption 3 处（副标/创建时间+有效期/链接已失效提示）', androidSharesC101, 'style = HotSpotTextStyles.caption,', 3);
	const shareCardC101 = extractFnBlock(androidSharesC101, 'private fun ShareCard(');
	expectOccurrences('Android MyShares ShareCard caption 3 处', shareCardC101, 'style = HotSpotTextStyles.caption,', 3);
	expectOccurrences('Android MyShares ShareCard labelSmall 归零（C106）', shareCardC101, 'typography.labelSmall', 0);
	expectOccurrences('Android SessionManagementScreen labelSmall 归零（3→0）', androidSessionC101, 'typography.labelSmall', 0);
	expectOccurrences('Android SessionManagementScreen caption 3 处（提示/设备详情/最近活跃）', androidSessionC101, 'style = HotSpotTextStyles.caption,', 3);
	const sessionCardC101 = extractFnBlock(androidSessionC101, 'private fun SessionCard(');
	expectOccurrences('Android SessionCard caption 2 处', sessionCardC101, 'style = HotSpotTextStyles.caption,', 2);
	const harmonyReportsC101 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/me/pages/MyReportsPage.ets'), 'utf8');
	mustInclude('鸿蒙 MyReportsPage 时间 11/400（XS + textSecondary）', harmonyReportsC101, 'Text(formatDetailTime(item.created_at))\n        .fontSize(DesignConstants.FONT.SIZE.XS)\n        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n        .fontColor(this.getCurrentThemePalette().textSecondary)');
	const harmonySettingsSupportC101 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/settings/pages/SettingsSupport.ets'), 'utf8');
	mustInclude('鸿蒙 SettingsSupport 会话创建于 11/400', harmonySettingsSupportC101, 'Text(`创建于 ${formatDateTime(item.created_at)}`)\n                .fontSize(DesignConstants.FONT.SIZE.XS)\n                .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n                .fontColor(this.getPalette().textSecondary)');
	mustInclude('鸿蒙 SettingsSupport 会话最近活跃 11/400', harmonySettingsSupportC101, 'Text(`最近活跃 ${formatDateTime(item.last_active_at)}`)\n                .fontSize(DesignConstants.FONT.SIZE.XS)\n                .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n                .fontColor(this.getPalette().textSecondary)');
	const webReportsC101 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/me/reports/ReportsPage.svelte'), 'utf8');
	expectOccurrences('Web 我的举报 条数统计 11/400', webReportsC101, 'text-text-secondary text-xs\" aria-live=\"polite\"', 1);
	expectOccurrences('Web 我的举报 描述 11/400', webReportsC101, 'text-xs text-text-secondary line-clamp-2', 1);
	expectOccurrences('Web 我的举报 处理结果 11/400', webReportsC101, 'text-xs leading-relaxed text-text-secondary', 1);
	const webSharesC101 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/me/shares/SharesPage.svelte'), 'utf8');
	expectOccurrences('Web 我的分享 副标/时间 11/400（2 处）', webSharesC101, '<p class=\"text-xs text-text-secondary\">', 2);
	// C102：Android labelSmall 批 11 —— 发布 / 创建群组 / 群聊 + 回复条（Publish 6→0 / CreateGroup 4→2 / GroupChat 3→0 / Chat 1→0）+ 鸿蒙同步 + pills 选中 600
	const androidPublishC102 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/PublishScreen.kt'), 'utf8');
	const androidCreateGroupC102 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/CreateGroupScreen.kt'), 'utf8');
	const androidGroupChatC102 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/GroupChatScreen.kt'), 'utf8');
	const androidChatC102 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/ChatScreen.kt'), 'utf8');
	const androidMoodChipsC102 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/MoodChips.kt'), 'utf8');
	for (const [name, txt] of [['PublishScreen', androidPublishC102], ['CreateGroupScreen', androidCreateGroupC102], ['GroupChatScreen', androidGroupChatC102], ['ChatScreen', androidChatC102]]) {
	mustInclude(`Android ${name} 导入 HotSpotTextStyles（C102）`, txt, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	}
	expectOccurrences('Android PublishScreen labelSmall 归零（6→0）', androidPublishC102, 'typography.labelSmall', 0);
	expectOccurrences('Android PublishScreen caption 2 处（字数计数/位置说明）', androidPublishC102, 'style = HotSpotTextStyles.caption,', 2);
	expectOccurrences('Android PublishScreen micro 3 处（图片计数/添加/氛围计数 10/400）', androidPublishC102, 'style = HotSpotTextStyles.micro,', 3);
	expectOccurrences('Android PublishScreen 发布状态 10/500（micro + Medium）', androidPublishC102, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 1);
	expectOccurrences('Android CreateGroupScreen labelSmall 保留 2（移除封面动作/分类 chip）', androidCreateGroupC102, 'typography.labelSmall', 2);
	expectOccurrences('Android CreateGroupScreen caption 2 处（封面提示/位置说明）', androidCreateGroupC102, 'style = HotSpotTextStyles.caption,', 2);
	mustInclude('Android CreateGroupScreen 移除封面保留 11/500 动作标签', androidCreateGroupC102, 'style = MaterialTheme.typography.labelSmall,\n                        fontWeight = FontWeight.Medium,');
	expectOccurrences('Android CreateGroupScreen 分类 chip 选中 SemiBold 600', androidCreateGroupC102, 'fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,', 1);
	expectOccurrences('Android MoodChips 选中 SemiBold 600（pills §18）', androidMoodChipsC102, 'fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal,', 1);
	expectOccurrences('Android MoodChips labelSmall 保留 1（chip 11）', androidMoodChipsC102, 'typography.labelSmall', 1);
	expectOccurrences('Android GroupChatScreen labelSmall 归零（3→0）', androidGroupChatC102, 'typography.labelSmall', 0);
	expectOccurrences('Android GroupChatScreen caption 6 处（回复条/提及标题/成员数/既有 3）', androidGroupChatC102, 'style = HotSpotTextStyles.caption,', 6);
	expectOccurrences('Android GroupChatScreen 系统消息走 chat 14/400', androidGroupChatC102, 'text = if (message.isRecalled) "该消息已撤回" else (message.content ?: ""),\n            style = HotSpotTextStyles.chat,', 1);
	const groupChatHeaderC102 = extractFnBlock(androidGroupChatC102, 'private fun GroupChatHeader(');
	expectOccurrences('Android GroupChatHeader 群名 titleLarge 20/600', groupChatHeaderC102, 'style = MaterialTheme.typography.titleLarge,', 1);
	expectOccurrences('Android GroupChatHeader 成员数 caption 11/400', groupChatHeaderC102, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android GroupChatHeader 清除 titleMedium', groupChatHeaderC102, 'typography.titleMedium', 0);
	expectOccurrences('Android GroupChatHeader 清除 bodySmall', groupChatHeaderC102, 'typography.bodySmall', 0);
	expectOccurrences('Android ChatScreen labelSmall 归零（1→0）', androidChatC102, 'typography.labelSmall', 0);
	expectOccurrences('Android ChatScreen caption 4 处（回复条 + 既有 3）', androidChatC102, 'style = HotSpotTextStyles.caption,', 4);
	const harmonyCreateMomentC102 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/moments/pages/CreateMomentPage.ets'), 'utf8');
	mustInclude('鸿蒙 CreateMomentPage 字数计数 11/400', harmonyCreateMomentC102, 'Text(`${this.description.length}/${resolveDescriptionMaxLength()}`)\n                .fontSize(DesignConstants.FONT.SIZE.XS)\n                .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n                .fontColor(this.getCurrentThemePalette().textSecondary)');
	mustInclude('鸿蒙 CreateMomentPage 图片计数 10/400（XS2 + REGULAR）', harmonyCreateMomentC102, 'Text(this.isEditMode ? `${this.existingImageUrls.length} 张` :\n        `${this.imageUrls.length}/${resolveMaxImages()}`)\n        .fontSize(DesignConstants.FONT.SIZE.XS2)\n        .fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)\n        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))\n        .fontColor(this.getCurrentThemePalette().textSecondary)');
	mustInclude('鸿蒙 CreateMomentPage 氛围计数 10/400（XS2 + REGULAR）', harmonyCreateMomentC102, 'Text(`${this.tags.length}/${resolveMaxTags()}`)\n        .fontSize(DesignConstants.FONT.SIZE.XS2)\n        .fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)\n        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))\n        .fontColor(this.getCurrentThemePalette().textSecondary)');
	mustInclude('鸿蒙 CreateMomentPage 添加瓦片 10/400（XS2 + REGULAR）', harmonyCreateMomentC102, "Text('添加')\n              .fontSize(DesignConstants.FONT.SIZE.XS2)\n              .fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)\n              .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))\n              .fontColor(this.getCurrentThemePalette().textSecondary)");
	mustInclude('鸿蒙 CreateMomentPage 氛围 chip 选中 SEMIBOLD 600', harmonyCreateMomentC102, '.fontWeight(this.tags.includes(mood) ?\n                      DesignConstants.FONT.WEIGHT.SEMIBOLD : DesignConstants.FONT.WEIGHT.REGULAR)');
	mustInclude('鸿蒙 CreateMomentPage 发布状态 10/500（XS2 + MEDIUM）', harmonyCreateMomentC102, 'Text(this.publishingMessage)\n          .fontSize(DesignConstants.FONT.SIZE.XS2)\n          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)\n          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))\n          .fontColor(this.getCurrentThemePalette().textSecondary)');
	const harmonyCreateGroupC102 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/groups/pages/CreateGroupPage.ets'), 'utf8');
	mustInclude('鸿蒙 CreateGroupPage 分类 chip 11/600（XS + SEMIBOLD）', harmonyCreateGroupC102, 'Text(category)\n                    .fontSize(DesignConstants.FONT.SIZE.XS)\n                    .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n                    .fontWeight(this.category === category ?\n                      DesignConstants.FONT.WEIGHT.SEMIBOLD : DesignConstants.FONT.WEIGHT.REGULAR)');
	const harmonyChatItemC102 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/chat/components/ChatMessageItem.ets'), 'utf8');
	mustInclude('鸿蒙 ChatMessageItem 系统消息 14/400（MD + chat 行高）', harmonyChatItemC102, 'Text(this.msg.content)\n          .fontSize(DesignConstants.FONT.SIZE.MD)\n          .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.MD, DesignConstants.FONT.LINE_RATIO.CHAT))\n          .fontColor(this.palette.textSecondary)');
	const webCreateSheetC102 = readFileSync(join(repoRoot, 'frontend/src/components/overlays/CreateSheet.svelte'), 'utf8');
	expectOccurrences('Web CreateSheet 字数计数 11/400', webCreateSheetC102, 'text-xs tabular-nums', 1);
	expectOccurrences('Web CreateSheet 已选氛围计数 10/400', webCreateSheetC102, '<span class="text-xxs text-text-secondary">已选 {draft.moods.length} 项</span>', 1);
	const webImagePickerC102 = readFileSync(join(repoRoot, 'frontend/src/components/forms/ImagePicker.svelte'), 'utf8');
	expectOccurrences('Web ImagePicker 添加瓦片计数 10/400', webImagePickerC102, '<span class="text-xxs tabular-nums">{files.length}/{max}</span>', 1);
	const webCreateGroupSheetC102 = readFileSync(join(repoRoot, 'frontend/src/components/overlays/CreateGroupSheet.svelte'), 'utf8');
	expectOccurrences('Web CreateGroupSheet 封面提示 11/400', webCreateGroupSheetC102, '<p class="mt-0.5 text-xs text-text-secondary">可选，创建后也可在群设置中修改</p>', 1);
	expectOccurrences('Web CreateGroupSheet 位置说明 11/400', webCreateGroupSheetC102, '使用当前浏览位置，暂不支持手动选择', 1);
	const webTagPillC102 = readFileSync(join(repoRoot, 'frontend/src/components/forms/TagPill.svelte'), 'utf8');
	expectOccurrences('Web TagPill 选中态 SemiBold 600（pills §18）', webTagPillC102, 'font-semibold', 2);
	const webGroupChatViewC102 = readFileSync(join(repoRoot, 'frontend/src/components/messages/GroupChatView.svelte'), 'utf8');
	expectOccurrences('Web GroupChatView 群成员数 11/400', webGroupChatViewC102, 'mt-0.5 text-xs {typing.active', 1);
	const webChatInputBarC102 = readFileSync(join(repoRoot, 'frontend/src/components/messages/ChatInputBar.svelte'), 'utf8');
	expectOccurrences('Web ChatInputBar 回复条 11/400', webChatInputBarC102, 'flex items-center gap-2 rounded-md bg-surface-subtle/60 px-2.5 py-1.5 text-xs text-text-secondary', 1);
	// C103：Android labelSmall 批 12 —— 消息媒体/反应 + 对话框（7 文件 10 处归零）+ 鸿蒙图片失败/群头像提示 + Web 锁稿
	const androidChatVideoC103 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/ChatVideoBubble.kt'), 'utf8');
	const androidChatImageC103 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/ChatImageBubble.kt'), 'utf8');
	const androidReactionC103 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/MessageReactionBadge.kt'), 'utf8');
	const androidGroupInfoC103 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/GroupInfoEditorDialog.kt'), 'utf8');
	const androidReportDialogC103 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/ReportDialog.kt'), 'utf8');
	const androidGroupSettingsC103 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/GroupSettingsDialog.kt'), 'utf8');
	const androidSentInvitesC103 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/GroupSentInvitesDialog.kt'), 'utf8');
	const androidFullscreenC103 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/FullscreenImageViewer.kt'), 'utf8');
	for (const [name, txt] of [['ChatVideoBubble', androidChatVideoC103], ['ChatImageBubble', androidChatImageC103], ['MessageReactionBadge', androidReactionC103], ['GroupInfoEditorDialog', androidGroupInfoC103], ['ReportDialog', androidReportDialogC103], ['GroupSettingsDialog', androidGroupSettingsC103], ['GroupSentInvitesDialog', androidSentInvitesC103]]) {
		mustInclude(`Android ${name} 导入 HotSpotTextStyles（C103）`, txt, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	}
	mustInclude('Android ReportDialog 导入 FontWeight（C103）', androidReportDialogC103, 'import androidx.compose.ui.text.font.FontWeight');
	expectOccurrences('Android ChatVideoBubble labelSmall 归零（2→0）', androidChatVideoC103, 'typography.labelSmall', 0);
	expectOccurrences('Android ChatVideoBubble 文件名 11/500（caption + Medium）', androidChatVideoC103, 'style = HotSpotTextStyles.caption.copy(fontWeight = FontWeight.Medium),', 1);
	expectOccurrences('Android ChatVideoBubble 时长 11/400（caption）', androidChatVideoC103, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android ChatImageBubble labelSmall 归零（1→0）', androidChatImageC103, 'typography.labelSmall', 0);
	expectOccurrences('Android ChatImageBubble 点击重试 caption 11/400', androidChatImageC103, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android ChatImageBubble 失败标题保持 bodyMedium 12/400', androidChatImageC103, 'style = MaterialTheme.typography.bodyMedium,', 1);
	expectOccurrences('Android MessageReactionBadge labelSmall 归零（1→0）', androidReactionC103, 'typography.labelSmall', 0);
	expectOccurrences('Android MessageReactionBadge 计数 caption 11/400', androidReactionC103, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android GroupInfoEditorDialog labelSmall 归零（2→0）', androidGroupInfoC103, 'typography.labelSmall', 0);
	expectOccurrences('Android GroupInfoEditorDialog caption 2 处（提示/错误）', androidGroupInfoC103, 'style = HotSpotTextStyles.caption,', 2);
	expectOccurrences('Android ReportDialog labelSmall 归零（2→0）', androidReportDialogC103, 'typography.labelSmall', 0);
	expectOccurrences('Android ReportDialog caption 2 处（说明/原因 chip）', androidReportDialogC103, 'style = HotSpotTextStyles.caption,', 2);
	expectOccurrences('Android ReportDialog 原因 chip 选中 SemiBold 600', androidReportDialogC103, 'fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,', 1);
	expectOccurrences('Android GroupSettingsDialog labelSmall 归零（1→0）', androidGroupSettingsC103, 'typography.labelSmall', 0);
	expectOccurrences('Android GroupSettingsDialog JoinMethodRow 说明 caption 11/400', androidGroupSettingsC103, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android GroupSentInvitesDialog labelSmall 归零（1→0）', androidSentInvitesC103, 'typography.labelSmall', 0);
	expectOccurrences('Android GroupSentInvitesDialog 状态 label caption 11/400', androidSentInvitesC103, 'style = HotSpotTextStyles.caption,', 1);
	expectOccurrences('Android FullscreenImageViewer 页码保留 11/500（对齐 Web ImageViewer）', androidFullscreenC103, 'typography.labelSmall', 1);
	const harmonyChatItemC103 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/chat/components/ChatMessageItem.ets'), 'utf8');
	mustInclude('鸿蒙 ChatMessageItem 导入 textLineHeight（C103）', harmonyChatItemC103, "import { DesignConstants, lineHeightFor, textLineHeight } from '../../../constants/DesignConstants';");
	mustInclude('鸿蒙 ChatMessageItem 图片失败标题 12/400（SM + 行高）', harmonyChatItemC103, "Text('图片加载失败')\n              .fontSize(DesignConstants.FONT.SIZE.SM)\n              .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))\n              .fontColor(this.palette.textSecondary)");
	mustInclude('鸿蒙 ChatMessageItem 图片失败重试保持 11/400（XS）', harmonyChatItemC103, "Text('点击重试')\n              .fontSize(DesignConstants.FONT.SIZE.XS)\n              .fontColor(this.palette.textSecondary)");
	const harmonyGroupDetailC103 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/groups/pages/GroupDetailPage.ets'), 'utf8');
	mustInclude('鸿蒙 GroupDetailPage 群头像编辑提示 11/400（XS + 行高）', harmonyGroupDetailC103, "Text(this.isEditGroupAvatarUploading ? '头像上传中…' : '点击头像可重新选择')\n                  .fontSize(DesignConstants.FONT.SIZE.XS)\n                  .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n                  .fontColor(this.getCurrentThemePalette().textSecondary)");
	const webBubbleC103 = readFileSync(join(repoRoot, 'frontend/src/components/messages/MessageBubble.svelte'), 'utf8');
	expectOccurrences('Web MessageBubble 图片失败标题 12/400', webBubbleC103, '<span class="text-sm text-text-primary">图片加载失败</span>', 1);
	expectOccurrences('Web MessageBubble 反应胶囊 11/400（text-xs）', webBubbleC103, 'flex h-6 items-center gap-1 rounded-full border px-2 text-xs tabular-nums', 1);
	const webImageC103 = readFileSync(join(repoRoot, 'frontend/src/components/overlays/ImageViewer.svelte'), 'utf8');
	expectOccurrences('Web ImageViewer 页码 11/500（text-xs font-medium）', webImageC103, 'h-6 items-center justify-center rounded-full bg-surface-media-scrim-strong px-2.5 text-xs font-medium leading-none tabular-nums text-content-inverse', 1);
	const webReportC103 = readFileSync(join(repoRoot, 'frontend/src/components/overlays/ReportDialog.svelte'), 'utf8');
	expectOccurrences('Web ReportDialog 说明 14/400', webReportC103, 'mt-1 text-md leading-relaxed text-text-secondary', 1);
	expectOccurrences('Web ReportDialog 原因 hint 11/400', webReportC103, 'mt-0.5 block truncate text-xs', 1);
	const webGroupSettingsC103 = readFileSync(join(repoRoot, 'frontend/src/components/groups/GroupSettingsSheet.svelte'), 'utf8');
	expectOccurrences('Web GroupSettingsSheet 封面提示 11/400', webGroupSettingsC103, '支持 jpg/png，建议正方形图片', 1);
	expectOccurrences('Web GroupSettingsSheet 入群说明 11/400', webGroupSettingsC103, '所有人都可以找到并加入', 1);
	const webInvitesC103 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/groups/[groupId]/shared/InvitesList.svelte'), 'utf8');
	expectOccurrences('Web InvitesList 邀请状态 11/400', webInvitesC103, '<span class="block truncate text-xs text-text-secondary">{inviteStatusText(inv.status)} · {formatDateTime(inv.created_at)}</span>', 1);
	// C104：Android labelSmall 批 13 —— 黑名单/管理后台概览收口 + 审计 operator/time 拆行与完整时间 + Dock 未选 500 + Web/鸿蒙 查看全部 500
	const androidBlockedC104 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/BlockedUsersScreen.kt'), 'utf8');
	const androidAdminHomeC104 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminHomeScreen.kt'), 'utf8');
	const androidAdminAuditC104 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminAuditScreen.kt'), 'utf8');
	const androidBottomNavC104 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/BottomNav.kt'), 'utf8');
	const androidSearchC104 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/SearchScreen.kt'), 'utf8');
	const androidMomentCardC104 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/MomentCard.kt'), 'utf8');
	const androidTimeFormatC104 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/util/Format.kt'), 'utf8');
	for (const [name, txt] of [['BlockedUsersScreen', androidBlockedC104], ['AdminHomeScreen', androidAdminHomeC104]]) {
		mustInclude(`Android ${name} 导入 HotSpotTextStyles（C104）`, txt, 'import com.hotspot.app.ui.theme.HotSpotTextStyles');
	}
	expectOccurrences('Android BlockedUsersScreen labelSmall 归零（2→0）', androidBlockedC104, 'typography.labelSmall', 0);
	expectOccurrences('Android BlockedUsersScreen caption 2 处（顶部说明/行 meta）', androidBlockedC104, 'style = HotSpotTextStyles.caption,', 2);
	expectOccurrences('Android AdminHomeScreen labelSmall 归零（1→0）', androidAdminHomeC104, 'typography.labelSmall', 0);
	expectOccurrences('Android AdminHomeScreen 平台说明 caption 11/400', androidAdminHomeC104, 'style = HotSpotTextStyles.caption,', 1);
	mustInclude('Android TimeFormat 新增 dateTime（yyyy-MM-dd HH:mm）', androidTimeFormatC104, 'fun dateTime(iso: String?): String {');
	mustInclude('Android TimeFormat dateTime 模式 yyyy-MM-dd HH:mm', androidTimeFormatC104, 'DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")');
	expectOccurrences('Android AdminAuditScreen 审计行/详情使用完整日期时间（2 处）', androidAdminAuditC104, 'TimeFormat.dateTime(item.createdAt)', 2);
	expectOccurrences('Android AdminAuditScreen 不再使用相对时间', androidAdminAuditC104, 'TimeFormat.relative(', 0);
	expectOccurrences('Android AdminAuditScreen 不再使用短日期 absolute', androidAdminAuditC104, 'TimeFormat.absolute(', 0);
	const auditRowC104 = extractFnBlock(androidAdminAuditC104, 'private fun AuditRow(');
	expectOccurrences('Android AuditRow 时间 12/400（bodyMedium）', auditRowC104, 'style = MaterialTheme.typography.bodyMedium,', 1);
	expectOccurrences('Android AuditRow 时间完整日期 + 分隔符', auditRowC104, 'text = " · " + TimeFormat.dateTime(item.createdAt),', 1);
	expectOccurrences('Android BottomNav labelSmall 保留 1（Tab 11）', androidBottomNavC104, 'typography.labelSmall', 1);
	expectOccurrences('Android BottomNav 未选中 500（Medium；选中仍 SemiBold 600）', androidBottomNavC104, 'fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,', 1);
	expectOccurrences('Android SearchScreen labelSmall 保留 1（Figma 搜索动作 11/500）', androidSearchC104, 'typography.labelSmall', 1);
	expectOccurrences('Android MomentCard labelSmall 保留 3（搜索热门动态无样本未改）', androidMomentCardC104, 'typography.labelSmall', 3);
	const harmonySearchC104 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/search/pages/SearchPage.ets'), 'utf8');
	mustInclude('鸿蒙 SearchPage 查看全部动作 11/500（XS + MEDIUM）', harmonySearchC104, 'Text(actionLabel)\n        .fontSize(DesignConstants.FONT.SIZE.XS)\n        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n        .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)\n        .fontColor(this.getCurrentThemePalette().accentBackground)');
	const webSectionHeadC104 = readFileSync(join(repoRoot, 'frontend/src/components/home/SectionHead.svelte'), 'utf8');
	expectOccurrences('Web SectionHead 动作链接 11/500（text-xs font-medium）', webSectionHeadC104, 'link-btn hit-slop-44 -my-2.5 flex shrink-0 items-center gap-0.5 px-1 py-2.5 text-xs font-medium text-accent-default focus-ring', 1);
	const webNavTabC104 = readFileSync(join(repoRoot, 'frontend/src/components/layout/mobile/NavTab.svelte'), 'utf8');
	expectOccurrences('Web NavTab 未选中 font-medium 500', webNavTabC104, 'font-medium text-text-secondary group-hover:text-text-primary', 1);
	const webAdminAuditC104 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/admin/audit/+page.svelte'), 'utf8');
	expectOccurrences('Web 审计行时间 formatDateTime（完整日期时间）', webAdminAuditC104, '<td class={TD}>{formatDateTime(log.created_at)}</td>', 1);
	// C105：管理后台列表视觉对齐 —— 名称 12/400 + 状态/级别/权限/标签徽章胶囊（Badge 原语）+ 公告级别文案 信息/警告/严重
	const androidBadgeC105 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/Badge.kt'), 'utf8');
	mustInclude('Android Badge.kt 导入 TextOverflow（C105）', androidBadgeC105, 'import androidx.compose.ui.text.style.TextOverflow');
	expectOccurrences('Android Badge.kt Text 单行省略（对齐 Web truncate）', androidBadgeC105, 'overflow = TextOverflow.Ellipsis,', 1);
	const androidAdminUsersC105 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminUsersScreen.kt'), 'utf8');
	const androidAdminUserDetailC105 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminUserDetailScreen.kt'), 'utf8');
	const androidAdminTagsC105 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminTagsScreen.kt'), 'utf8');
	const androidAdminAnnC105 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminAnnouncementsScreen.kt'), 'utf8');
	const androidAdminGroupsC105 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminGroupsScreen.kt'), 'utf8');
	const androidAdminRbacC105 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/AdminRbacScreen.kt'), 'utf8');
	for (const [name, txt] of [['AdminUsersScreen', androidAdminUsersC105], ['AdminUserDetailScreen', androidAdminUserDetailC105], ['AdminTagsScreen', androidAdminTagsC105], ['AdminAnnouncementsScreen', androidAdminAnnC105], ['AdminRbacScreen', androidAdminRbacC105]]) {
		mustInclude(`Android ${name} 导入 Badge（C105）`, txt, 'import com.hotspot.app.ui.components.Badge');
	}
	expectOccurrences('Android AdminUsersScreen 昵称 12/400', androidAdminUsersC105, 'style = MaterialTheme.typography.bodyMedium,', 1);
	expectOccurrences('Android AdminUsersScreen 状态 Badge SM（封禁 DANGER / 正常 ONLINE）', androidAdminUsersC105, 'tone = if (banned) BadgeTone.DANGER else BadgeTone.ONLINE,', 1);
	expectOccurrences('Android AdminUsersScreen 状态旧 micro.copy 清零', androidAdminUsersC105, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 0);
	expectOccurrences('Android AdminUserDetailScreen 状态 Badge SM（封禁 DANGER / 正常 ONLINE）', androidAdminUserDetailC105, 'tone = if (data.status == "banned") BadgeTone.DANGER else BadgeTone.ONLINE,', 1);
	expectOccurrences('Android AdminUserDetailScreen 状态旧 micro.copy 清零', androidAdminUserDetailC105, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 0);
	expectOccurrences('Android AdminTagsScreen 标签名 Badge ACCENT SM', androidAdminTagsC105, 'tone = BadgeTone.ACCENT,', 1);
	expectOccurrences('Android AdminTagsScreen 标签名 # 前缀', androidAdminTagsC105, 'text = "#" + item.name,', 1);
	expectOccurrences('Android AdminTagsScreen 已屏蔽 Badge DANGER SM', androidAdminTagsC105, 'tone = BadgeTone.DANGER,', 1);
	expectOccurrences('Android AdminTagsScreen 状态旧 micro.copy 清零', androidAdminTagsC105, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 0);
	expectOccurrences('Android AdminTagsScreen bodyLarge 清零（标签名改 Badge）', androidAdminTagsC105, 'typography.bodyLarge', 0);
	mustInclude('Android AdminAnnouncementsScreen 级别标签 信息/警告/严重', androidAdminAnnC105, 'private val AnnouncementSeverities = listOf("info" to "信息", "warning" to "警告", "error" to "严重")');
	expectOccurrences('Android AdminAnnouncementsScreen 标题 12/400（bodyMedium）', androidAdminAnnC105, 'style = MaterialTheme.typography.bodyMedium,', 1);
	expectOccurrences('Android AdminAnnouncementsScreen 标题不再带 [级别] 前缀', androidAdminAnnC105, 'text = item.title,', 1);
	expectOccurrences('Android AdminAnnouncementsScreen 级别 Badge 使用 severityLabel', androidAdminAnnC105, 'text = severityLabel(item.severity),', 1);
	expectOccurrences('Android AdminAnnouncementsScreen 级别 tone 三档映射', androidAdminAnnC105, '"error" -> BadgeTone.DANGER', 1);
	expectOccurrences('Android AdminAnnouncementsScreen bodyLarge 清零', androidAdminAnnC105, 'typography.bodyLarge', 0);
	expectOccurrences('Android AdminGroupsScreen 群名+meta 12/400（2 处 bodyMedium）', androidAdminGroupsC105, 'style = MaterialTheme.typography.bodyMedium,', 2);
	expectOccurrences('Android AdminGroupsScreen bodyLarge 清零', androidAdminGroupsC105, 'typography.bodyLarge', 0);
	expectOccurrences('Android AdminGroupsScreen bodySmall 保留 1 处（解散确认对话框）', androidAdminGroupsC105, 'typography.bodySmall', 1);
	expectOccurrences('Android AdminRbacScreen 权限徽标 accent 1 处（superadmin）', androidAdminRbacC105, 'tone = BadgeTone.ACCENT,', 1);
	expectOccurrences('Android AdminRbacScreen neutral 徽标 2 处（AdminRow N 项 + RoleRow N 项）', androidAdminRbacC105, 'tone = BadgeTone.NEUTRAL,', 2);
	expectOccurrences('Android AdminRbacScreen 旧 micro.copy 清零', androidAdminRbacC105, 'style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),', 0);
	const adminRowC105 = extractFnBlock(androidAdminRbacC105, 'private fun AdminRow(');
	expectOccurrences('Android AdminRbac AdminRow 名称/角色 12/400（2 处 bodyMedium）', adminRowC105, 'style = MaterialTheme.typography.bodyMedium,', 2);
	expectOccurrences('Android AdminRbac AdminRow superadmin 文案', adminRowC105, 'text = "superadmin",', 1);
	expectOccurrences('Android AdminRbac AdminRow 无角色显示 —', adminRowC105, 'text = if (item.roles.isEmpty()) "—" else item.roles.joinToString("、") { it.name },', 1);
	const roleRowC105 = extractFnBlock(androidAdminRbacC105, 'private fun RoleRow(');
	expectOccurrences('Android AdminRbac RoleRow 角色名 12/400', roleRowC105, 'style = MaterialTheme.typography.bodyMedium,', 1);
	expectOccurrences('Android AdminRbac RoleRow 权限数 Badge N 项', roleRowC105, 'text = role.permissions.size.toString() + " 项",', 1);
	// C106：我的分享状态药丸文案/语义对齐 Figma+Web（有效 online / 已失效 neutral）+ 期限并入时间 meta + 失效提示 11/400 + 鸿蒙富卡副标/meta 11/400
	const androidSharesC106 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/MySharesScreen.kt'), 'utf8');
	const shareCardC106 = extractFnBlock(androidSharesC106, 'private fun ShareCard(');
	mustInclude('Android MyShares ShareCard 有效状态 Badge ONLINE STATUS', shareCardC106, 'Badge(text = "有效", tone = BadgeTone.ONLINE, size = BadgeSize.STATUS)');
	mustInclude('Android MyShares ShareCard 已失效状态 Badge NEUTRAL STATUS', shareCardC106, 'Badge(text = "已失效", tone = BadgeTone.NEUTRAL, size = BadgeSize.STATUS)');
	mustInclude('Android MyShares ShareCard 有效期并入创建时间 meta（对齐 Web）', shareCardC106, '" · 有效期至 " + formatShareTime(item.expiresAt)');
	expectOccurrences('Android MyShares ShareCard 旧 OUTLINE 状态药丸清零', shareCardC106, 'BadgeTone.OUTLINE', 0);
	expectOccurrences('Android MyShares ShareCard 旧 WARNING 状态药丸清零', shareCardC106, 'BadgeTone.WARNING', 0);
	mustInclude('Android MyShares ShareCard 失效提示 caption 11/400', shareCardC106, 'Text(text = "链接已失效", style = HotSpotTextStyles.caption, color = colors.textSecondary)');
	const harmonySharesC106 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/share/pages/MySharesPage.ets'), 'utf8');
	const harmonyShareCardC106 = extractFnBlock(harmonySharesC106, 'private buildShareCard(');
	mustInclude('鸿蒙 MySharesPage 状态文案 有效/已失效（对齐 Figma/Web）', harmonySharesC106, "return share.is_revoked ? '已失效' : '有效';");
	mustInclude('鸿蒙 MySharesPage 已失效中性软底', harmonySharesC106, "return share.is_revoked\n      ? AppThemeManager.getSoftStatusBackground('neutral')\n      : AppThemeManager.getSoftStatusBackground('success');");
	mustInclude('鸿蒙 MySharesPage 已失效文字 textSecondary', harmonySharesC106, "return share.is_revoked\n      ? this.getCurrentThemePalette().textSecondary\n      : this.getCurrentThemePalette().textStatusOnlineOnSoft;");
	expectOccurrences('鸿蒙 MySharesPage 状态文案旧 进行中 清零', harmonySharesC106, "'进行中'", 0);
	mustInclude('鸿蒙 MySharesPage 动作位文案 已失效（与药丸同口径）', harmonySharesC106, "Text('已失效')");
	mustInclude('鸿蒙 MySharesPage 状态说明文案 链接已失效', harmonySharesC106, "share.is_revoked ? '链接已失效' : '对外链接可用'");
	expectOccurrences('鸿蒙 MySharesPage 旧文案 已撤销 清零', harmonySharesC106, "'已撤销'", 0);
	mustInclude('鸿蒙 MySharesPage 副标保留 2 行', harmonyShareCardC106, '.maxLines(2)\n          .textOverflow({ overflow: TextOverflow.Ellipsis })');
	mustInclude('鸿蒙 MySharesPage 副标 11/400（XS + textLineHeight）', harmonyShareCardC106, 'Text(share.preview.subtitle)\n          .fontSize(DesignConstants.FONT.SIZE.XS)\n          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))');
	mustInclude('鸿蒙 MySharesPage 内容标题 12/500（SM + MEDIUM，对齐 Figma/Web/Android）', harmonyShareCardC106, 'Text(share.preview?.title ?? this.defaultShareTitle(share))\n            .fontSize(DesignConstants.FONT.SIZE.SM)\n            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))\n            .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)');
	mustInclude('Android MyShares ShareCard 内容标题 12/500（titleSmall）', shareCardC106, 'style = MaterialTheme.typography.titleSmall,');
	mustInclude('Web 我的分享 内容标题 12/500（text-sm font-medium）', readFileSync(join(repoRoot, 'frontend/src/routes/(app)/me/shares/SharesPage.svelte'), 'utf8'), 'text-sm font-medium text-text-primary');
	expectOccurrences('鸿蒙 MySharesPage 富卡 11 字号 6 处（状态药丸 + 分享代码 + 副标 + 类型/创建/有效期）', harmonyShareCardC106, '.fontSize(DesignConstants.FONT.SIZE.XS)', 6);
	expectOccurrences('鸿蒙 MySharesPage 富卡 XS 行高 6 处', harmonyShareCardC106, 'textLineHeight(DesignConstants.FONT.SIZE.XS)', 6);
	// C107：个人中心 / 他人主页「分区标题 + 分区计数」跨端档位对齐
	// 画布口径（复用 C95 归档探针，画布未改）：14px 分区头画布 500 加权 → 代码 600
	// （harmony-rebuild-decisions.md:34 + figma-change-log 搜索 SectionHead 案例）；
	// 12px 次级分区头与行标题画布 500 → 代码 500（design-system §20.37 设置页实测「分区标题 14/500、行标题 12/500」）。
	const androidMeC107 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/MeScreen.kt'), 'utf8');
	const androidUserProfileC107 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/UserProfileScreen.kt'), 'utf8');
	const androidSurfacesC107 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/Surfaces.kt'), 'utf8');
	const harmonyExternalC107 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/me/components/ExternalProfileView.ets'), 'utf8');
	const webUserCollectionsC107 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/users/[userId]/shared/UserCollections.svelte'), 'utf8');
	const webSectionHeadC107 = readFileSync(join(repoRoot, 'frontend/src/components/home/SectionHead.svelte'), 'utf8');
	mustInclude('Android MeScreen 我的内容分区头 14/600（bodyLarge + SemiBold）', androidMeC107, 'text = "我的内容",\n                style = MaterialTheme.typography.bodyLarge,\n                fontWeight = FontWeight.SemiBold,');
	expectOccurrences('Android MeScreen titleSmall 清零（分区头升 14/600）', androidMeC107, 'typography.titleSmall', 0);
	mustInclude('Android UserProfileScreen 最近瞬间分区头 14/600（bodyLarge + SemiBold）', androidUserProfileC107, 'text = "最近瞬间",\n                                style = MaterialTheme.typography.bodyLarge,\n                                fontWeight = FontWeight.SemiBold,');
	expectOccurrences('Android UserProfileScreen titleSmall 3（群组/反应过的瞬间 分区头 12/500 ×2 + 群组行 12/500）', androidUserProfileC107, 'typography.titleSmall', 3);
	expectOccurrences('Android UserProfileScreen 分区计数 numeric 12/500（群组 + 反应过的瞬间）', androidUserProfileC107, 'style = HotSpotTextStyles.numeric,', 2);
	expectOccurrences('Android UserProfileScreen labelSmall 保留 3（最近瞬间分区计数 + 标签 + 统计标签 11/500）', androidUserProfileC107, 'typography.labelSmall', 3);
	mustInclude('Android UserProfileScreen 群组行标题 12/500（ListRow titleStyle 覆盖）', androidUserProfileC107, 'titleStyle = MaterialTheme.typography.titleSmall,');
	mustInclude('Android ListRow titleStyle 默认 14/500（bodyLarge + Medium；C108 起设置页行覆盖为 12/500，默认值本身不变）', androidSurfacesC107, 'titleStyle: TextStyle = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium),');
	mustInclude('Android ListRow 行标题走 titleStyle', androidSurfacesC107, 'style = titleStyle,');
	mustInclude('鸿蒙 ExternalProfileView 最近瞬间分区计数 11/500（XS + MEDIUM）', harmonyExternalC107, 'Text(`${this.moments.length}`)\n            .fontSize(DesignConstants.FONT.SIZE.XS)\n            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))\n            .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)\n            .fontColor(this.getPalette().textSecondary)');
	mustInclude('鸿蒙 ExternalProfileView 分区头 12/500（SM + MEDIUM，群组/反应过的瞬间）', harmonyExternalC107, 'Text(title)\n        .fontSize(DesignConstants.FONT.SIZE.SM)\n        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))\n        .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)\n        .fontColor(this.getPalette().textPrimary)');
	mustInclude('鸿蒙 ExternalProfileView 分区计数 12/500（SM + MEDIUM）', harmonyExternalC107, 'Text(`${count}`)\n          .fontSize(DesignConstants.FONT.SIZE.SM)\n          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))\n          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)\n          .fontColor(this.getPalette().textSecondary)');
	mustInclude('Web SectionHead 分区标题 14/600（text-md font-semibold）', webSectionHeadC107, "'text-md font-semibold text-text-primary'");
	mustInclude('Web SectionHead 分区计数 11/500（text-xs font-medium）', webSectionHeadC107, 'text-xs font-medium tabular-nums text-text-secondary');
	expectOccurrences('Web UserCollections 群组/反应过的瞬间 分区头 12/500（text-sm font-medium）', webUserCollectionsC107, 'mb-2 flex items-center gap-2 text-sm font-medium text-text-primary', 2);
	expectOccurrences('Web UserCollections 分区计数随标题 12/500（text-text-secondary）', webUserCollectionsC107, '<span class="text-text-secondary">', 2);
	// C108：设置页「分区标题 + 行标题 + 账号名 + 编辑资料动作」跨端档位对齐
	// 画布口径（复用 C96 归档探针 `probe_c96_settings_all_out.json`，画布未改；三断点一致）：
	//   分区标题 14/500 → 代码 600（14px 分区标题加权口径，C95/C107 已锁）；
	//   行标题 / 账号名 12/500 → 代码 500；
	//   编辑资料 11/400 次色；「已登录」pill 10/500（三端已合规，本轮只锁口径）。
	const androidSettingsC108 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/SettingsScreen.kt'), 'utf8');
	const webSettingsPageC108 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/settings/+page.svelte'), 'utf8');
	const harmonySettingsPageC108 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/settings/pages/SettingsPage.ets'), 'utf8');
	mustInclude('Android SettingsScreen 分区标题 14/600（bodyLarge + SemiBold）', androidSettingsC108, 'private fun SettingsSectionTitle(title: String, subtitle: String) {\n    val colors = HotSpotTheme.colors\n    Column {\n        Text(\n            text = title,\n            style = MaterialTheme.typography.bodyLarge,\n            fontWeight = FontWeight.SemiBold,');
	expectOccurrences('Android SettingsScreen titleSmall 样式 11 处（行标题 9 + VisibilityToggle 1 + 账号名 1，均 12/500）', androidSettingsC108, 'style = MaterialTheme.typography.titleSmall,', 11);
	expectOccurrences('Android SettingsScreen 显式 SemiBold 仅 3 处（分区标题 1 + 选项标签 2）', androidSettingsC108, 'fontWeight = FontWeight.SemiBold', 3);
	expectOccurrences('Android SettingsScreen ListRow titleStyle 覆盖 11 处（设置行标题 12/500）', androidSettingsC108, 'titleStyle = MaterialTheme.typography.titleSmall,', 11);
	mustInclude('Android SettingsScreen 账号名 12/500（titleSmall 无显式 SemiBold）', androidSettingsC108, 'text = account?.nickname?.ifBlank { "未设置昵称" } ?: "加载中…",\n                                style = MaterialTheme.typography.titleSmall,');
	mustInclude('Android SettingsScreen「编辑资料」11/400 次色（对齐画布 + Web + 鸿蒙）', androidSettingsC108, 'text = "编辑资料",\n                            style = HotSpotTextStyles.caption,\n                            color = colors.textSecondary,');
	expectOccurrences('Android SettingsScreen「已登录」pill 走默认 SM（10sp Medium，画布 10/500）', androidSettingsC108, 'Badge(text = "已登录", tone = BadgeTone.ONLINE)', 1);
	mustInclude('Web 设置页账号名 12/500（text-sm font-medium）', webSettingsPageC108, '<p class="text-sm font-medium text-text-primary truncate">{page.accountName || \'用户\'}</p>');
	expectOccurrences('Web 设置页 font-semibold 清零（账号名 12/600 → 12/500）', webSettingsPageC108, 'font-semibold', 0);
	expectOccurrences('Web 设置页「已登录」badge 默认 sm（10px text-xxs + font-medium）', webSettingsPageC108, '<Badge tone="solid">已登录</Badge>', 1);
	mustInclude('鸿蒙 SettingsPage 账号名 12/500（SM + MEDIUM）', harmonySettingsPageC108, "Text(this.currentUser?.nickname ?? '未命名用户')\n            .fontSize(DesignConstants.FONT.SIZE.SM)\n            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))\n            .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)");
	mustInclude('鸿蒙 SettingsPage「已登录」pill 10/500（XS2 + MEDIUM）', harmonySettingsPageC108, "Text('已登录')\n            .fontSize(DesignConstants.FONT.SIZE.XS2)\n            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))\n            .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)");
	// C109：通知中心 / 关系页 / 我的举报 字号档位对齐
	// 画布口径（复用 C91 归档探针，画布未改；node 级实测含 id + 坐标 + 颜色）：
	//   关系页 tab 行 1299:2200/2202/2204/2206（同 y=5170、x 步进 72）：11px，选中 500 accent(39,82,154) / 未选 400 次色(71,88,111)；tab 计数 10/400；
	//   关系行昵称 1299:2219 等：12/500；'在线' 11/400；'发消息' 11/500；@handle 11/400；
	//   通知中心 tab 行 1299:3531 等（同 y=9274）：12px（选中 500 主色 / 未选 400 次色）——与关系页 11px 不同板不同档；
	//   通知行：动作文案 1299:3575 = 12/400、发送者名 1299:3577 = 12/500、时间 11/400；
	//   我的举报 tab 行：'全部' 11/500、'待处理'/'已处理' 11/400。
	const androidNotifyC109 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/NotifyScreen.kt'), 'utf8');
	const androidRelC109 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/RelationshipsScreen.kt'), 'utf8');
	const androidReportsC109 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/ReportsScreen.kt'), 'utf8');
	const harmonySupportC109 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/settings/pages/SettingsSupport.ets'), 'utf8');
	const harmonyTabsC109 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/TabsPillGroup.ets'), 'utf8');
	const harmonyRelPageC109 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/settings/pages/RelationshipHubPage.ets'), 'utf8');
	const harmonyReportsPageC109 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/me/pages/MyReportsPage.ets'), 'utf8');
	expectOccurrences('Android NotifyScreen titleSmall 共 4 处（tab 标签 + 公告卡标题 + 通知行文案 12/400 + 入群邀请群名 12，C110 起与发送者名同行，C112 起 + 邀请群名）', androidNotifyC109, 'style = MaterialTheme.typography.titleSmall,', 4);
	expectOccurrences('Android RelationshipsScreen 关系行昵称 12/500（titleSmall，2 处）', androidRelC109, 'typography.titleSmall', 2);
	mustInclude('Android RelationshipsScreen 关系 tab 标签 11（bodySmall）且选中标签用 accent（画布 39,82,154）', androidRelC109, 'style = MaterialTheme.typography.bodySmall,\n                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,\n                        color = if (selected) colors.accent else colors.textSecondary,');
	mustInclude('Android ReportsScreen 筛选 tab 标签 11（bodySmall，画布 11/500 选中）', androidReportsC109, 'style = MaterialTheme.typography.bodySmall,\n                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,\n                        color = if (selected) colors.accent else colors.textSecondary,');
	mustInclude('鸿蒙 关系行昵称 12/500（SM + MEDIUM，画布 1299:2219 12/500）', harmonySupportC109, 'Text(nickname)\n          .fontSize(DesignConstants.FONT.SIZE.SM)\n          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))');
	mustInclude('鸿蒙 TabsPillGroup 标签字号可按页面指定（默认 SM 12 不变）', harmonyTabsC109, '@Prop labelSize: number = DesignConstants.FONT.SIZE.SM;');
	mustInclude('鸿蒙 TabsPillGroup 标签走 labelSize', harmonyTabsC109, 'Text(tab.label)\n          .fontSize(this.labelSize)');
	mustInclude('鸿蒙 关系页 tab 标签 11（XS，画布 11/500）', harmonyRelPageC109, 'labelSize: DesignConstants.FONT.SIZE.XS,');
	mustInclude('鸿蒙 我的举报 tab 标签 11（XS，画布 11/500）', harmonyReportsPageC109, 'labelSize: DesignConstants.FONT.SIZE.XS,');
// C110：通知行结构与文案语义对齐画布（复用 C91 归档探针，画布未改；node 级含 id + 坐标）
	// 画布口径：通知行第一行 = 发送者名 1299:3577（12/500，x=1070,y=9562）+ 动作文案 1299:3575（12/400，x=1099,y=9561，同行相邻）；
	// 第二行 = 时间 1299:3578（11/400，x=1070,y=9580）；公告行 = 标题 1299:3624（12/400）+ 时间 1299:3625（11/400），无发送者名。
	const androidNotifyC110 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/NotifyScreen.kt'), 'utf8');
	const webNotifyRowC110 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/notify/shared/NotifyRow.svelte'), 'utf8');
	const webNotifyDataC110 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/notify/shared/useNotifyData.svelte.ts'), 'utf8');
	const harmonyNotifyC110 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/NotificationCenter.ets'), 'utf8');
	mustInclude('Android NotifyScreen 通知行首行 = 发送者名 + 动作文案同行（titleSmall 12，画布 1299:3575/3577）', androidNotifyC110, 'text = notifyHeadline(item, colors),\n                style = MaterialTheme.typography.titleSmall,\n                maxLines = 1,\n                overflow = TextOverflow.Ellipsis,');
	mustInclude('Android NotifyScreen 通知时间移到第二行（11/400 caption，画布 1299:3578）', androidNotifyC110, 'Text(\n                text = notifyTimeText(item.createdAt),\n                // C91：11/400（Figma 通知中心通知时间 11/400；Web NotifyRow text-xs）');
	mustInclude('Android NotifyScreen 发送者名取值链含 applicant（契约 group_application_received 的 actor 是 applicant）', androidNotifyC110, '?: payloadStringPath(item, "applicant", "nickname")');
	mustExclude('Android NotifyScreen 旧类型短语表已移除（有人关注了你）', androidNotifyC110, '有人关注了你');
	mustExclude('Android NotifyScreen 旧类型短语表已移除（你的瞬间收到新评论）', androidNotifyC110, '你的瞬间收到新评论');
	mustInclude('Android NotifyScreen 通知短语「关注了你」对齐画布/Web/鸿蒙', androidNotifyC110, '"new_follower" -> "关注了你"');
	mustInclude('Android NotifyScreen 通知短语「做出了反应」对齐 Web/鸿蒙', androidNotifyC110, '"reaction_added" -> "做出了反应 "');
	mustInclude('Android NotifyScreen 通知短语「邀请你加入」对齐 Web/鸿蒙', androidNotifyC110, '"group_invite_received" -> "邀请你加入 $groupName"');
	mustInclude('Android NotifyScreen 通知短语「在评论中提到了你 / 在动态中提到了你」对齐鸿蒙（契约 mentioned 无 message 字段）', androidNotifyC110, '"在评论中提到了你" else "在动态中提到了你"');
	mustInclude('Android NotifyScreen 通知短语「你举报的内容已处理」对齐 Web/鸿蒙', androidNotifyC110, '"report_resolved" -> "你举报的内容已处理"');
	mustInclude('Android NotifyScreen 通知短语「在附近发布了新瞬间」对齐 Web/鸿蒙', androidNotifyC110, '"nearby_new_moment" -> "在附近发布了新瞬间"');
	mustInclude('Web NotifyRow 首行 12（text-sm）发送者名 + 动作文案同行', webNotifyRowC110, '<p class="truncate text-text-primary text-sm">');
	mustInclude('Web NotifyRow 无发送者时不渲染空名与前导空格', webNotifyRowC110, '{#if notif.user.name}');
	mustInclude('Web NotifyRow 时间第二行 11（text-xs）', webNotifyRowC110, '<p class="mt-0.5 text-xs text-text-secondary">{notif.time}</p>');
	// 新增文件在改造前不存在 → 用容错读取（缺失即视为断言不满足，避免脚本报错中断）
	const readMaybeC110 = (rel) => { try { return readFileSync(join(repoRoot, rel), 'utf8'); } catch { return ''; } };
	const webNotifyViewC110 = readMaybeC110('frontend/src/routes/(app)/notify/shared/notify-view.ts');
	mustInclude('Web notify-view mentioned 分支（契约无 message → 旧实现落到 else 取空串）', webNotifyViewC110, "case 'mentioned':");
	mustInclude('Web notify-view 发送者取值链含 applicant（契约 group_application_received 的 actor 是 applicant）', webNotifyViewC110, 'payload?.actor ?? payload?.user ?? payload?.applicant ?? payload?.rejected_by');
	mustInclude('Web notify-view 群申请文案带群名', webNotifyViewC110, "case 'group_application_received':");
	mustInclude('Web notify-view 举报文案对齐契约', webNotifyViewC110, "case 'report_resolved':");
	mustInclude('Web notify-view 附近距离后缀', webNotifyViewC110, "case 'nearby_new_moment':");
	mustInclude('Web useNotifyData 走共享文案映射 notifyPhraseOf', webNotifyDataC110, 'notifyPhraseOf(');
	mustInclude('Web useNotifyData 走共享发送者映射 notifyActorOf', webNotifyDataC110, 'notifyActorOf(');
	mustInclude('Web notify-view 契约测试覆盖 mentioned 分支', readMaybeC110('frontend/src/routes/(app)/notify/shared/__tests__/notify-view.test.ts'), "it('mentioned 按 target_type 给文案（旧实现为空串）'");
	mustInclude('Web NotifyRow 契约测试覆盖无发送者不渲染空名', readMaybeC110('frontend/src/routes/(app)/notify/shared/__tests__/NotifyRow.test.ts'), "it('无发送者时不渲染空名与前导空格'");
	mustInclude('鸿蒙 NotificationCenter 无发送者时不渲染占位名（C110）', harmonyNotifyC110, 'C110：契约里 report_resolved / report_dismissed / group_application_accepted / system_announcement 无发送者');
	mustExclude('鸿蒙 NotificationCenter 已移除「有人」占位名兜底', harmonyNotifyC110, "return '有人';");
// C111：通知行细节收口（顾问终审遗留项）
	//   ① 鸿蒙通知行头像与名称同源取值链 —— 契约里 group_application_received 的发送者是 applicant，
	//      此前鸿蒙头像只读 payload.actor → 群申请通知不渲染头像（Web/Android 按新链路显示申请人头像）；
	//   ② Android 距离后缀与 Web 同口径 —— Web 米分支打印原值（（800.5m）），Android 原先一律取整（（800m））。
	const androidNotifyC111 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/NotifyScreen.kt'), 'utf8');
	const harmonyNotifyC111 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/NotificationCenter.ets'), 'utf8');
	mustInclude('Android NotifyScreen 距离后缀米分支与 Web 同口径（整米输出整数 / 非整米保留原值）', androidNotifyC111, 'private fun notifyMetersLabel(meters: Double): String =');
	mustInclude('Android NotifyScreen 距离后缀走 notifyMetersLabel', androidNotifyC111, '"（" + notifyMetersLabel(meters) + "m）"');
	mustInclude('鸿蒙 NotificationCenter 通知行头像与名称同源取值链（群申请通知补头像）', harmonyNotifyC111, 'if (this.getActorObject(notification.payload)?.avatar_url) {');
	mustInclude('鸿蒙 NotificationCenter 发送者对象取值链 actor → user → applicant → rejected_by', harmonyNotifyC111, 'return payload.actor ?? payload.user ?? payload.applicant ?? payload.rejected_by;');
// C112：通知中心「入群邀请」分组（画布 1299:3541-3555 + 归档画板实拍 light-notify-mobile.png，画布未改）
	//   画布口径：分组标「入群邀请」10/500 次色 + 计数 11/500 次色（1299:3541 / 1299:3542）；
	//   群头像 44 圆角方形（1299:3548）；群名 12/500（1299:3550）；「青砚 邀请你 · 12月7日 07:00」11/400（1299:3551）；
	//   接受 11/500 accent 实底胶囊（1299:3553）+ 拒绝 11/500 primary 软底胶囊（1299:3555），右端竖排。
	//   此前只有 Web（InvitesPendingCard）与鸿蒙（'invites' 分组）有该分组，Android 通知中心缺 → 本批补齐；
	//   邀请通知行仍保留在「新消息 / 已读」（画布 1299:3615-3618 亦如此）。
	const androidNotifyC112 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/NotifyScreen.kt'), 'utf8');
	const webInvitesC112 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/notify/shared/InvitesPendingCard.svelte'), 'utf8');
	const harmonyNotifyC112 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/NotificationCenter.ets'), 'utf8');
	mustInclude('Android NotifyScreen 拉取待处理入群邀请（与 Web listMyInvites 同源）', androidNotifyC112, 'AppContainer.groupRepository.receivedInvites()');
	mustInclude('Android NotifyScreen 渲染「入群邀请」分组（画布 1299:3541）', androidNotifyC112, 'item { NotifyGroupHeader("入群邀请", invites.size, showBell = false) }');
	mustInclude('Android NotifyScreen 入群邀请分组置于新消息之前且公告档不显示', androidNotifyC112, 'if (invites.isNotEmpty() && filterId != "announcement") {');
	mustInclude('Android NotifyScreen 邀请卡群名 12/500（画布 1299:3550）', androidNotifyC112, 'text = groupName,\n                    // C112：画布 1299:3550 群名 12/500（titleSmall = 12sp/500）\n                    style = MaterialTheme.typography.titleSmall,');
	mustInclude('Android NotifyScreen 邀请卡副行 11/400（画布 1299:3551）', androidNotifyC112, 'text = inviterName + " 邀请你 · " + notifyTimeText(invite.createdAt),\n                    // C112：画布 1299:3551「青砚 邀请你 · 12月7日 07:00」11/400（bodySmall = 11sp/400）\n                    style = MaterialTheme.typography.bodySmall,');
	mustInclude('Android NotifyScreen 邀请卡头像 44dp 圆角方形（Web Avatar lg=44 rounded；C116 改引圆角档 AppShapes.iconTile=r.sm=12dp，值不变）', androidNotifyC112, 'size = Dimens.avatarRow,\n                shape = AppShapes.iconTile,');
	mustInclude('Android NotifyScreen 接受按钮 accent 实底胶囊（画布 1299:3553）', androidNotifyC112, 'text = "接受",\n                    onClick = onAccept,\n                    variant = ButtonVariant.PRIMARY,');
	mustInclude('Android NotifyScreen 拒绝按钮软底胶囊（画布 1299:3555）', androidNotifyC112, 'text = "拒绝",\n                    onClick = onReject,\n                    variant = ButtonVariant.SOFT,');
	mustInclude('Android NotifyScreen 接受邀请走 groupRepository.acceptInvite', androidNotifyC112, 'AppContainer.groupRepository.acceptInvite(invite.inviteId)');
	mustInclude('Android NotifyScreen 拒绝邀请走 groupRepository.rejectInvite', androidNotifyC112, 'AppContainer.groupRepository.rejectInvite(invite.inviteId)');
	mustInclude('Android NotifyScreen 处理成功后通知流同步移除同 invite_id（Web removeInvite 同口径）', androidNotifyC112, 'items = items.filterNot { payloadString(it, "invite_id") == invite.inviteId }');
	mustInclude('Android NotifyScreen 有待处理邀请时通知流为空也不显示空态（邀请分组仍可见，对齐 Web 常驻渲染）', androidNotifyC112, 'items.isEmpty() && invites.isEmpty() -> EmptyState(');
	mustInclude('Android NotifyScreen 有待处理邀请时分类结果为空也不显示空态', androidNotifyC112, 'filteredItems.isEmpty() && invites.isEmpty() -> EmptyState(');
	mustInclude('Web InvitesPendingCard 保留「入群邀请」分组（与 Android / 鸿蒙一致）', webInvitesC112, 'SectionHead variant="eyebrow" title="入群邀请"');
	mustInclude('鸿蒙 NotificationCenter 保留「入群邀请」分组（与 Android / Web 一致；C113 起为卡片形态）', harmonyNotifyC112, "this.buildGroupHeader('入群邀请', this.invites.length, false)");
// C113：通知中心「入群邀请」三端对齐画布卡片形态（画布 1299:3541-3555 + 1299:3615-3618，画布未改）
	//   画布口径：分组标「入群邀请」10/500 次色（1299:3541）+ 计数 11/500 次色（1299:3542）；
	//   群头像首字 18/500 accent（1299:3548）+ 群名 12/500（1299:3550）+「青砚 邀请你 · 12月7日 07:00」11/400（1299:3551）
	//   + 接受 11/500 accent 实底胶囊（1299:3553）/ 拒绝 11/500 primary 软底胶囊（1299:3555），右端竖排；
	//   邀请通知行 1299:3615-3618 行内**无**接受/拒绝按钮（动作只在卡片上）。
	//   本批：鸿蒙补卡片（数据源改 fetch_received pending —— 此前取通知流会渲染已过期邀请）
	//   + 通知行行内按钮三端收敛到卡片 + 公告 action_url 白名单（Web 已有，Android / 鸿蒙补齐）。
	const androidNotifyC113 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/NotifyScreen.kt'), 'utf8');
	const harmonyNotifyC113 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/NotificationCenter.ets'), 'utf8');
	const webNotifyRowC113 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/notify/shared/NotifyRow.svelte'), 'utf8');
	const webInvitesC113 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/notify/shared/InvitesPendingCard.svelte'), 'utf8');
	const webNotifyDataC113 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/notify/shared/useNotifyData.svelte.ts'), 'utf8');
	const readMaybeC113 = (rel) => { try { return readFileSync(join(repoRoot, rel), 'utf8'); } catch { return ''; } };
	// 鸿蒙：待处理入群邀请卡片
	mustInclude('鸿蒙 NotificationCenter 拉取待处理入群邀请走 fetch_received（与 Web listMyInvites / Android receivedInvites 同源）', harmonyNotifyC113, 'const res = await ApiClient.getGroupInvites({});');
	mustInclude('鸿蒙 NotificationCenter 渲染「入群邀请」卡片分组（画布 1299:3541）', harmonyNotifyC113, 'this.buildInviteCardsSection()');
	mustInclude('鸿蒙 NotificationCenter 入群邀请分组独立于通知 List 且置于新消息之前（本页 List 内 Button 端上无响应，成因未定位）', harmonyNotifyC113, "if (this.invites.length > 0 && this.selectedFilter !== 'announcement') {");
	mustInclude('鸿蒙 NotificationCenter 分组标行撑满宽度（左对齐，画布 1299:3541）', harmonyNotifyC113, ".width('100%')\n    // 与下方软岛卡左缘对齐");
	mustInclude('鸿蒙 NotificationCenter 邀请卡群名 12/500（画布 1299:3550）', harmonyNotifyC113, "Text(invite.group.name || '未命名群组')\n          .fontSize(DesignConstants.FONT.SIZE.SM)\n          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)\n          .fontColor(this.getPalette().textPrimary)");
	mustInclude('鸿蒙 NotificationCenter 邀请卡副行 11/400（画布 1299:3551）', harmonyNotifyC113, "Text(`${invite.inviter.nickname || '群主'} 邀请你 · ${this.formatTimestamp(invite.created_at)}`)\n          .fontSize(DesignConstants.FONT.SIZE.XS)\n          .fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)");
	mustInclude('鸿蒙 NotificationCenter 邀请卡群头像 44（AVATAR_SIZE.SMALL_PLUS，对齐 Web lg=44 / Android Dimens.avatarRow）', harmonyNotifyC113, 'avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL_PLUS,');
	mustInclude('鸿蒙 NotificationCenter 邀请卡群头像圆角 12（RADIUS.SM，对齐 Web 0.28×44 / Android AppShapes.iconTile=r.sm=12dp）', harmonyNotifyC113, "shape: 'square',");
	mustInclude('鸿蒙 NotificationCenter 邀请卡接受按钮 accent 实底胶囊（画布 1299:3553）', harmonyNotifyC113, "label: '接受',\n          variant: 'primary',\n          buttonSize: 'small',\n          pill: true,");
	mustInclude('鸿蒙 NotificationCenter 邀请卡拒绝按钮软底胶囊（画布 1299:3555）', harmonyNotifyC113, "label: '拒绝',\n          variant: 'surface',\n          buttonSize: 'small',\n          pill: true,");
	mustInclude('鸿蒙 NotificationCenter 邀请卡内距横 12 / 纵 14（对齐 Web InvitesPendingCard px-3 py-3.5）', harmonyNotifyC113, 'left: DesignConstants.SPACING.MD,\n      right: DesignConstants.SPACING.MD,\n      top: DesignConstants.SPACING.MD3,\n      bottom: DesignConstants.SPACING.MD3');
	// 鸿蒙：通知行行内按钮移除 + 邀请通知行回归新消息/已读
	mustExclude('鸿蒙 NotificationCenter 通知行不再渲染行内接受/拒绝（画布 1299:3615-3618 行内无按钮）', harmonyNotifyC113, 'handleGroupInviteAction');
	mustExclude('鸿蒙 NotificationCenter 邀请通知行不再被抽进邀请分组（回归新消息/已读）', harmonyNotifyC113, 'private isInviteNotification(');
	mustInclude('鸿蒙 NotificationCenter 邀请通知行按 invite_id 判定已处理并跳过渲染', harmonyNotifyC113, 'if (this.isHandledInvite(notification)) {');
	mustInclude('鸿蒙 NotificationCenter 接受/拒绝成功后同步移除卡片（Web removeInvite / Android 同口径）', harmonyNotifyC113, 'this.invites = this.invites.filter((item: GroupInviteItem) => item.invite_id !== invite.invite_id);');
	// 鸿蒙：公告 action_url 白名单（此前鸿蒙完全忽略 action_url）
	mustInclude('鸿蒙 NotificationCenter 公告 action_url 白名单（仅 http(s) 可外跳，对齐 Web AnnouncementCards.safeUrl）', harmonyNotifyC113, "if (lower.startsWith('http://') || lower.startsWith('https://')) {");
	mustInclude('鸿蒙 NotificationCenter 公告「查看详情」外跳（UIAbilityContext.openLink）', harmonyNotifyC113, 'context.openLink(url).catch(() => {');
	// Web：通知行行内按钮收敛到卡片
	mustExclude('Web NotifyRow 通知行不再渲染行内接受/拒绝（画布 1299:3615-3618 行内无按钮）', webNotifyRowC113, '>接受</Button>');
	mustInclude('Web InvitesPendingCard 保留接受（动作统一在卡片上，画布 1299:3553）', webInvitesC113, '>接受</Button>');
	mustInclude('Web InvitesPendingCard 保留拒绝（画布 1299:3555）', webInvitesC113, '>拒绝</Button>');
	mustExclude('Web useNotifyData 不再需要 stripInviteRowActions（行内按钮已移除）', webNotifyDataC113, 'stripInviteRowActions');
	mustInclude('Web NotifyRow 契约测试覆盖邀请通知行无行内按钮', readMaybeC113('frontend/src/routes/(app)/notify/shared/__tests__/NotifyRow.test.ts'), "it('入群邀请通知行不渲染行内接受/拒绝按钮'");
	mustInclude('Web InvitesPendingCard 契约测试覆盖卡片上接受/拒绝回调', readMaybeC113('frontend/src/routes/(app)/notify/shared/__tests__/InvitesPendingCard.test.ts'), "it('接受/拒绝按钮在卡片上并回调 invite_id'");
	// Android：卡片内距对齐 + 公告 action_url 白名单
	mustInclude('Android NotifyScreen 邀请卡内距对齐 Web px-3 py-3.5（横 12 / 纵 14）', androidNotifyC113, 'PaddingValues(horizontal = Spacing.md, vertical = Spacing.md3)');
	mustInclude('Android NotifyScreen 邀请卡头像↔文案↔按钮间距统一 14（Web gap-x-3.5 / 鸿蒙 Row space MD3）', androidNotifyC113, '.padding(start = Spacing.md3, end = Spacing.md3),');
	mustInclude('Android NotifyScreen 公告 action_url 白名单（仅 http(s) 可外跳，对齐 Web）', androidNotifyC113, 'val safeActionUrl = if (actionUrl.startsWith("http://", ignoreCase = true)');
	// C113 终审补强：行内动作收敛到卡片后，邀请区必须自带可见失败反馈 + 处理成功后通知行落已读
	mustInclude('Web 待处理入群邀请加载失败必须可见（行内已无接受/拒绝，静默失败 = 用户无从处理）', webNotifyDataC113, "showToast('入群邀请加载失败，请稍后重试', 'danger');");
	mustInclude('Web 处理邀请成功后把对应邀请通知标记已读（重新进通知中心不回「新消息」成死端）', webNotifyDataC113, "void markRead({ scope: 'ids', notify_ids: unreadTargets.map((n) => n.id) }).catch(() => {});");
	mustInclude('Android 待处理入群邀请加载失败必须可见（行内无接受/拒绝，静默失败 = 用户无从处理）', androidNotifyC113, 'Toast.makeText(context, "入群邀请加载失败，请稍后重试", Toast.LENGTH_SHORT).show()');
	mustInclude('Android 处理邀请成功后把对应邀请通知标记已读（重新进通知中心不回「新消息」成死端）', androidNotifyC113, 'unreadNotices.forEach { AppContainer.notifyRepository.markRead(it.notifyId) }');
	mustInclude('鸿蒙待处理入群邀请加载失败必须可见（行内已无接受/拒绝，静默失败 = 用户无从处理）', harmonyNotifyC113, "SystemToast.showError(res.message || '入群邀请加载失败，请稍后重试', this.getUIContext());");
	mustInclude('Web 同一次邀请的多条通知行全部落已读（邀请被重复创建时服务端各推一条）', webNotifyDataC113, 'const unreadTargets = targets.filter((n) => !n.read);');
	mustExclude('鸿蒙 markInviteNotificationRead 不再只标记第一条（旧行会留在「新消息」成死端）', harmonyNotifyC113, 'await this.onMarkRead(notification);\n        return;');
	// C114：更正 C113 的过宽断言 —— 群页「我的群邀请」为同样的 List → ListItemGroup → ListItem 结构，
	//   行内「接受 / 拒绝」按钮端上实测**可点**（invites/reject 200/code=0），
	//   故「List 内 Button 一律不响应」不能推广为通用规律；此处加护栏断言锁住群页既有实现，
	//   防止后续批次按该误判把群页按钮移出 List（改造前即绿：守的是不该改的既有实现）。
	const harmonyGroupPageC114 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/groups/pages/GroupPage.ets'), 'utf8');
	mustInclude('鸿蒙群页「我的群邀请」保留 ListItem 内渲染邀请行（C114 实测行内按钮可点，不得按通知中心的误判移出 List）', harmonyGroupPageC114, 'ListItem() {\n                this.buildMyInviteItem(invite)');
	mustInclude('鸿蒙群页「我的群邀请」行内保留接受按钮（C114 实测可点）', harmonyGroupPageC114, "label: this.isInviteHandling(invite.invite_id) ? '处理中…' : '接受',");
	mustInclude('鸿蒙群页「我的群邀请」行内保留拒绝按钮（C114 实测可点）', harmonyGroupPageC114, "onPress: () => { this.handleInviteAction(invite, 'reject'); }");
	// C115：群头像圆角统一 12（RADIUS.SM / r.sm）—— 鸿蒙 6 处 'squircle'（0.22 系数 → 40 档 8.8vp / 44 档 9.68vp / 48 档 10.56vp）
	//   改为 'square'（= RADIUS.SM 12vp 圆弧圆角），锚点 = Android AppShapes.iconTile（r.sm = 12dp，固定值）
	//   + 鸿蒙自身既有群头像 'square'（会话行 / 通知中心邀请卡）+ Web 44 档 0.28×44=12；
	//   Android 群聊页头群头像由默认圆形改 iconTile 12dp，与 Web / 鸿蒙同上下文同族同值。
	const harmonyGroupPageC115 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/groups/pages/GroupPage.ets'), 'utf8');
	const harmonyCreateGroupC115 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/groups/pages/CreateGroupPage.ets'), 'utf8');
	const harmonySearchC115 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/search/pages/SearchPage.ets'), 'utf8');
	const harmonyChatHeaderC115 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/ChatPageHeader.ets'), 'utf8');
	const androidGroupChatC115 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/GroupChatScreen.kt'), 'utf8');
	const webAvatarC115 = readFileSync(join(repoRoot, 'frontend/src/components/shared/Avatar.svelte'), 'utf8');
	mustExclude('鸿蒙群页群头像不再用 squircle 0.22 系数（40 档 8.8vp / 48 档 10.56vp），改 RADIUS.SM=12 圆弧圆角', harmonyGroupPageC115, "shape: 'squircle'");
	mustExclude('鸿蒙创建群组页群头像不再用 squircle 0.22 系数', harmonyCreateGroupC115, "shape: 'squircle'");
	mustExclude('鸿蒙搜索群结果行头像不再用 squircle 0.22 系数', harmonySearchC115, "shape: 'squircle'");
	mustExclude('鸿蒙群聊页头群头像不再用 squircle 0.22 系数（私聊仍 circle）', harmonyChatHeaderC115, "'squircle'");
	mustInclude('鸿蒙群页群头像圆角 12（RADIUS.SM，shape square）', harmonyGroupPageC115, "shape: 'square'");
	mustInclude('鸿蒙创建群组页群头像圆角 12（RADIUS.SM，shape square）', harmonyCreateGroupC115, "shape: 'square'");
	mustInclude('鸿蒙搜索群结果行头像圆角 12（RADIUS.SM，shape square）', harmonySearchC115, "shape: 'square'");
	mustInclude('鸿蒙群聊页头群头像圆角 12（RADIUS.SM，shape square；私聊仍 circle）', harmonyChatHeaderC115, "shape: this.isGroup ? 'square' : 'circle',");
	mustInclude('Android 群聊页头群头像圆角方 12（AppShapes.iconTile=r.sm，对齐 Web rounded / 鸿蒙 RADIUS.SM）', androidGroupChatC115, 'shape = AppShapes.iconTile');
	mustInclude('Web 群头像圆角维持比例式 0.28（44 档 = 12 与三端一致；36/40/48/64 档 10/11/13/18 差额登记待画布复核，本轮不改）', webAvatarC115, 'Math.round(px * 0.28)');
	const harmonySystemAvatarC115 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemAvatar.ets'), 'utf8');
	mustInclude('鸿蒙 SystemAvatar 的 squircle 档已标注弃用（C115 起群头像统一 12，无调用点）', harmonySystemAvatarC115, 'C115 起三端群头像圆角统一 12');
	// C116：Android 搜索页 2 处**群**头像由 AppShapes.compact(16dp) 收敛为 AppShapes.iconTile(12dp)——
	//   对齐 Web 群头像 rounded 0.28×44=12px 与鸿蒙 RADIUS.SM=12vp（Android 其余 5 处群头像本就是 12dp）；
	//   同屏**用户**瞬间结果行仍 compact（16dp 圆角方；Web 同上下文为圆形）→ 属**用户**头像形状族问题，另案登记。
	const androidSearchC116 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/SearchScreen.kt'), 'utf8');
	const androidNotifyC116 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/NotifyScreen.kt'), 'utf8');
	mustInclude('Android 搜索群结果行头像圆角 12（AppShapes.iconTile=r.sm=12dp；对齐 Web 群结果行 44 档 rounded 12px / 鸿蒙 SearchPage 群结果行 RADIUS.SM 12vp）', androidSearchC116, "imageUrl = group.group.avatarUrl,\n                            size = com.hotspot.app.ui.theme.Dimens.avatarSm,\n                            shape = AppShapes.iconTile,");
	mustInclude('Android 发现群卡头像圆角 12（AppShapes.iconTile=r.sm=12dp；Web 推荐群组行 44 档 rounded 12px；鸿蒙发现态群行为 circle → 形状族另案登记）', androidSearchC116, "imageUrl = item.group.avatarUrl,\n                                size = Dimens.avatarSm,\n                                shape = AppShapes.iconTile,");
	mustExclude('Android 搜索群结果行头像不再用 compact 16dp（群头像圆角统一 12）', androidSearchC116, "imageUrl = group.group.avatarUrl,\n                            size = com.hotspot.app.ui.theme.Dimens.avatarSm,\n                            shape = AppShapes.compact,");
	mustExclude('Android 发现群卡头像不再用 compact 16dp（群头像圆角统一 12）', androidSearchC116, "imageUrl = item.group.avatarUrl,\n                                size = Dimens.avatarSm,\n                                shape = AppShapes.compact,");
	mustInclude('Android 通知中心邀请卡群头像改引圆角档 AppShapes.iconTile=r.sm=12dp（值不变，不再引间距 token）', androidNotifyC116, "size = Dimens.avatarRow,\n                shape = AppShapes.iconTile,");
	mustExclude('Android 通知中心邀请卡群头像不再引间距 token Spacing.md', androidNotifyC116, "shape = RoundedCornerShape(Spacing.md),");
	// C117：Android「我的群组」3 处群头像由默认圆形（Avatar 默认 shape = CircleShape）收敛为圆角档 12dp——
	//   锚点：鸿蒙 GroupPage.ets 同上下文 3 处已是 'square'（RADIUS.SM = 12vp，C115 起）+ Android 自身 canonical AppShapes.iconTile(r.sm=12dp)；
	//   管理员群组列表 / 管理员群组详情 2 处仍为默认圆形（鸿蒙管理后台只有 AdminOverviewPage.ets（不渲染群头像）、80dp 大尺寸档无跨端锚点）→ 登记待画布复核。
	const androidMyGroupsC117 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/MeGroupsScreen.kt'), 'utf8');
	mustInclude('Android 我的群组·邀请卡群头像圆角 12（AppShapes.iconTile=r.sm，对齐鸿蒙 GroupPage 邀请卡 square 12vp）', androidMyGroupsC117, "imageUrl = invite.group.avatarUrl,\n                                size = Dimens.avatarSm,\n                                // C117：群头像圆角档 12（AppShapes.iconTile = r.sm）；鸿蒙 GroupPage 同上下文邀请卡已是 'square'（RADIUS.SM 12vp）\n                                shape = AppShapes.iconTile,");
	mustInclude('Android 我的群组·申请卡群头像圆角 12（AppShapes.iconTile=r.sm，对齐鸿蒙 GroupPage 申请卡 square 12vp）', androidMyGroupsC117, "imageUrl = application.group.avatarUrl,\n                                size = Dimens.avatarSm,\n                                // C117：群头像圆角档 12（AppShapes.iconTile = r.sm）；鸿蒙 GroupPage 同上下文申请卡已是 'square'（RADIUS.SM 12vp）\n                                shape = AppShapes.iconTile,");
	mustInclude('Android 我的群组·群列表行群头像圆角 12（AppShapes.iconTile=r.sm，对齐鸿蒙 GroupPage 群列表行 square 12vp）', androidMyGroupsC117, "imageUrl = item.group.avatarUrl,\n                size = Dimens.avatarSm,\n                // C117：群头像圆角档 12（AppShapes.iconTile = r.sm）；鸿蒙 GroupPage 同上下文群列表行已是 'square'（RADIUS.SM 12vp）\n                shape = AppShapes.iconTile,");
	expectOccurrences('Android 我的群组 3 处群头像全部显式指定圆角档 AppShapes.iconTile（不再走默认圆形）', androidMyGroupsC117, 'shape = AppShapes.iconTile,', 3);
	// C118：Android 搜索「瞬间」结果行前导封面缩略图由 AppShapes.compact(16dp) 收敛为圆角档 12dp——
	//   锚点：Web 同上下文 SearchResults.svelte 的 media-placeholder size-10 + rounded-sm（--radius-sm = --cst-shape-sm = 12px）；
	//   鸿蒙同上下文是卡片形态（buildMomentSearchCard），无紧凑行前导缩略图 → 无同上下文对照；
	//   注意 AppShapes.compact 在输入框/气泡/地图/骨架等处仍是合法的 16dp 档，故断言按上下文限定，不做全仓禁用。
	const androidSearchC118 = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/SearchScreen.kt'), 'utf8');
	const webSearchResultsC118 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/search/shared/SearchResults.svelte'), 'utf8');
	const androidMomentResultsC118 = extractFnBlock(androidSearchC118, 'private fun MomentResults(');
	mustInclude('Android MomentResults 函数块提取成功（C118 门禁作用域；函数改名须同步改断言，否则作用域断言会静默放行）', androidMomentResultsC118, 'private fun MomentResults(');
	mustInclude('Android 搜索瞬间结果行前导缩略图圆角 12（AppShapes.iconTile=r.sm，对齐 Web 40px rounded-sm 12px）', androidSearchC118, "imageUrl = moment.images.firstOrNull()?.url ?: moment.user.avatarUrl,\n                            size = com.hotspot.app.ui.theme.Dimens.avatarSm,\n                            // C118：瞬间封面缩略图圆角取**圆角档** 12（AppShapes.iconTile = r.sm）；Web 同上下文为 40px 缩略图 + rounded-sm（--radius-sm = 12px）\n                            shape = AppShapes.iconTile,");
	mustExclude('Android 搜索瞬间结果行（MomentResults 函数体内）不再用 compact 16dp（缩略图圆角档统一 12）', androidMomentResultsC118, 'AppShapes.compact');
	expectOccurrences('Android 搜索瞬间结果行前导缩略图圆角档唯一（iconTile 恰 1 处）', androidMomentResultsC118, 'shape = AppShapes.iconTile,', 1);
	mustInclude('Web 搜索瞬间结果行前导缩略图为 40px rounded-sm（--radius-sm=12px，对齐 Android iconTile 12dp）', webSearchResultsC118, 'media-placeholder flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-sm');
	// C121：鸿蒙搜索页「发现」区群行群头像由 'circle' 收敛为 'square'（RADIUS.SM = 12vp）——
	//   锚点：同页 buildGroupItem（C115 起已是 'square'，同为 AVATAR_SIZE.SMALL_PLUS 44vp 群头像）
	//        + Android 同上下文 AppShapes.iconTile（r.sm = 12dp，C116 起）+ Web 推荐群组行 44px → 12px；
	//   注意：同页 buildDiscoveryUserRow / buildUserItem 的 'circle' 是**用户**头像（形状族：群 = 圆角方、用户 = 圆形），保持不动。
	const harmonySearchC121 = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/features/search/pages/SearchPage.ets'), 'utf8');
	const harmonyDiscoveryGroupRowC121 = extractFnBlock(harmonySearchC121, 'private buildDiscoveryGroupRow(');
	mustInclude('鸿蒙 搜索页发现态群行函数块提取成功（C121 门禁作用域；函数改名须同步改断言，否则作用域断言会静默放行）', harmonyDiscoveryGroupRowC121, 'private buildDiscoveryGroupRow(');
	mustInclude('鸿蒙 搜索页发现态群头像圆角 12（RADIUS.SM，shape square，对齐同页 buildGroupItem 与 Android AppShapes.iconTile）', harmonyDiscoveryGroupRowC121, "shape: 'square'");
	mustExclude('鸿蒙 搜索页发现态群头像不再用 circle（RADIUS.SM 12vp 圆角方；用户头像行不受影响）', harmonyDiscoveryGroupRowC121, "shape: 'circle'");
	// C121 跨端锁 + 反向护栏（2026-12-25 补）：形状族「群 = 圆角方、用户 = 圆形」在三端同上下文（搜索发现态推荐群组行）已一致 ——
	//   Web：SearchDiscovery.svelte 推荐群组行 EntityRow avatarShape="rounded"（44 档 → Avatar 圆角 Math.round(44×0.28) = 12px）；
	//   Android：SearchScreen.kt 的 SearchDiscovery 发现群卡群头像 AppShapes.iconTile（r.sm = 12dp，C116 起）；
	//   鸿蒙：SearchPage.ets buildDiscoveryGroupRow 'square'（RADIUS.SM = 12vp，本批收敛）。
	//   反向护栏：同页 buildDiscoveryUserRow 仍须为 'circle'（用户头像）——防止把群头像规则误用到用户行。
	const webSearchDiscoveryC121 = readFileSync(join(repoRoot, 'frontend/src/routes/(app)/search/shared/SearchDiscovery.svelte'), 'utf8');
	const androidSearchDiscoveryC121 = extractFnBlock(androidSearchC118, 'private fun SearchDiscovery(');
	const harmonyDiscoveryUserRowC121 = extractFnBlock(harmonySearchC121, 'private buildDiscoveryUserRow(');
	mustInclude('Android 搜索发现态函数块提取成功（C121 门禁作用域；函数改名须同步改断言，否则作用域断言会静默放行）', androidSearchDiscoveryC121, 'private fun SearchDiscovery(');
	expectOccurrences('Web 搜索发现态「推荐群组」行群头像为圆角方 rounded（44 档 → 12px，对齐鸿蒙 square 12vp / Android iconTile 12dp）', webSearchDiscoveryC121, 'avatarShape="rounded"', 1);
	expectOccurrences('Web 搜索「群组」结果行群头像为圆角方 rounded（44 档 → 12px）', webSearchResultsC118, 'avatarShape="rounded"', 1);
	expectOccurrences('Android 搜索「发现群卡」群头像圆角档唯一（iconTile 恰 1 处 = 12dp）', androidSearchDiscoveryC121, 'shape = AppShapes.iconTile,', 1);
	mustExclude('Android 搜索「发现群卡」群头像不再用 compact 16dp（群头像圆角统一 12）', androidSearchDiscoveryC121, 'AppShapes.compact');
	mustInclude('鸿蒙 搜索页发现态用户行头像仍为圆形 circle（用户头像不受群头像规则影响；反向护栏）', harmonyDiscoveryUserRowC121, "shape: 'circle'");

	return problems;
}
problems.push(...checkPreviewDerivation());
problems.push(...checkCrossPlatformControlSurfaces());
const dangerContrast = checkDangerButtonContrast(cssThemes);
problems.push(...dangerContrast.problems);

if (problems.length > 0) {
	console.error('跨端色彩/主题预览 token 不一致（前端 themes/*.css ↔ harmonyapp ThemeConstants.ets / SettingsSupport.ets ↔ androidapp SettingsScreen.kt）：');
	for (const p of problems) console.error(`  - ${p}`);
	console.error('修正方向：以 spec/设计定稿为准，两侧同步改，勿单端改色。');
	process.exit(1);
}
console.log(
	`跨端色彩一致 OK：${THEMES.length} 主题 × ${MODES.length} 明暗 × ${MAPPING.length} 组映射 + ${THEMES.length * MODES.length} 组语义色 on-soft 合成底对比度（含 /50 档）+ 语义基础表面 ${THEMES.length * MODES.length * 13} 项（surfaceSubtle/surfaceElevated/surfaceBackground/surfaceIsland/inputBackgroundColor/inputBackgroundDisabled/surfaceToggleOff/surfaceToggleThumb/buttonSecondaryBackground/buttonSecondaryText/sheetBackground/borderStrongColor/accentBorderSoft）+ 控件表面接线（弹层表面/次级按钮/输入框四态/danger 文字/outline-secondary 描边三端 + Android/Figma canonical）+ 输入族内距（Web 表单横 12 / Textarea 12/6 / SearchInput 胶囊 14 ↔ Android/Harmony 同值）+ 状态药丸（20 高 / 11 字号 / 横 10：Web Badge status ↔ Android BadgeSize.STATUS ↔ 鸿蒙 MyReportsPage/MySharesPage）+ 列表骨架几何（条间距 8 / 主条 14·55% / 次条 11·35%：Web SkeletonList ↔ 鸿蒙 ListSkeleton）+ 未读数字徽章（20 高 / min 20 / 横 8 / 10px Semibold 600 / tabular-nums：Web UnreadBadge ↔ Android UnreadBadge ↔ 鸿蒙 SystemBadge/MessagePage）+ 分段控制器几何（轨道选项间距 4 / ✓ 14 / 文字与 ✓ 间距 4：Web TabBar ↔ Android SegmentedTabs ↔ 鸿蒙 TabsPillGroup）+ 筛选 tab 计数胶囊（24×16 / 横 8 / 10px Regular 400 / 行高 16：Web TabBar text ↔ Android NotifyScreen ↔ 鸿蒙 TabsPillGroup text）+ 页头通知铃铛未读徽标（20 高 / min 20 / 横 8 / 10px Semibold 600 / 右上外扩 4：Web ActionIconButton ↔ Android HeaderIconButton/HomeScreen ↔ 鸿蒙 HomePage/SystemBadge）+ 在线状态点档位（固定三档 8/10/12，禁自适应：Web OnlineDot ↔ 鸿蒙 ONLINE_DOT_SM/MD/LG）+ danger 实底文字对比度 ${dangerContrast.checked} 项（最低 ${Number.isFinite(dangerContrast.min) ? dangerContrast.min.toFixed(2) : 'n/a'}:1 ${dangerContrast.minPair}）+ 三端主题预览断言已对齐（${THEMES.join('/')} light+dark）。`
);
