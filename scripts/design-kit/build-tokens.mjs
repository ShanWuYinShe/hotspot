#!/usr/bin/env node
/**
 * 生成跨端 UI 设计 token（Web CSS ↔ HarmonyOS DesignConstants）。
 * 输出：
 *   docs/design-kit/tokens/global.json
 *   docs/design-kit/tokens/themes/<theme>-<mode>.json
 *   docs/design-kit/tokens.json
 * 用法：node scripts/design-kit/build-tokens.mjs [--out <dir>]
 *   --out <dir> 把产物写到 <dir>（默认 docs/design-kit），供漂移门禁生成到临时目录比对。
 * 值解析：整值 var() 链、任意位置内嵌 var()（如 linear-gradient 停靠色）、
 *   color-mix(in srgb, A p1%, B p2%)（A/B 可为 var()/字面色/嵌套 color-mix/transparent，
 *   输出 rgba(r, g, b, a)，a 保留 3 位）。无法解析的值不再静默丢失，会汇总告警。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const THEME_DIR = join(ROOT, 'frontend/src/styles/theme');
const OUT_DIR = (() => {
	const argv = process.argv.slice(2);
	const idx = argv.indexOf('--out');
	const eq = argv.find((a) => a.startsWith('--out='));
	const dir = idx >= 0 ? argv[idx + 1] : eq ? eq.slice('--out='.length) : null;
	if ((idx >= 0 && !dir) || eq?.length === '--out='.length) {
		console.error('--out 需要目录参数');
		process.exit(2);
	}
	return dir ? resolvePath(process.cwd(), dir) : join(ROOT, 'docs/design-kit');
})();
const THEMES = ['vibrant', 'forest', 'inkwash'];

function read(file) {
	return readFileSync(join(THEME_DIR, file), 'utf8');
}

/** 解析 CSS 中所有「selector { --cst-*: value; }」块。 */
function parseBlocks(css) {
	const blocks = [];
	const re = /([^{}]+){([^{}]*)}/g;
	let m;
	while ((m = re.exec(css))) {
		const selector = m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim();
		const body = m[2];
		const decls = {};
		const dre = /--cst-([a-z0-9-]+)\s*:\s*([^;]+);/g;
		let d;
		while ((d = dre.exec(body))) decls['--cst-' + d[1]] = d[2].trim();
		if (Object.keys(decls).length) blocks.push({ selector, decls });
	}
	return blocks;
}

function pickThemeVars(theme) {
	const css = read('themes/' + theme + '.css');
	const blocks = parseBlocks(css);
	const light = {};
	const dark = {};
	for (const { selector, decls } of blocks) {
		if (!selector.includes('.' + theme)) continue;
		if (selector.includes('.dark')) Object.assign(dark, decls);
		else Object.assign(light, decls);
	}
	return { light, dark };
}

/** 解析 semantic.css 的 :root 别名映射。 */
function parseSemantic() {
	const blocks = parseBlocks(read('semantic.css'));
	const map = {};
	for (const { selector, decls } of blocks) {
		if (!selector.includes(':root')) continue;
		Object.assign(map, decls);
	}
	return map;
}

/** 解析 shared.css 的 shape / border / motion / blur / z-index。 */
function parseShared() {
	const blocks = parseBlocks(read('shared.css'));
	const map = {};
	for (const { decls } of blocks) Object.assign(map, decls);
	return map;
}

/** 解析前端字号刻度（rem → px，基准 16）。 */
function parseTypeScale() {
	const css = read('theme-registry.css');
	const sizes = {};
	const re = /--text-([a-z0-9]+)\s*:\s*([0-9.]+)rem/g;
	let m;
	while ((m = re.exec(css))) sizes[m[1]] = Math.round(parseFloat(m[2]) * 16 * 100) / 100;
	return sizes;
}

/** 解析 harmonyapp FONT.SIZE / SPACING / RADIUS 常量，用于跨端对照。 */
function parseHarmony() {
	const ets = readFileSync(join(ROOT, 'harmonyapp/entry/src/main/ets/constants/DesignConstants.ets'), 'utf8');
	const fontBlock = ets.match(/SIZE:\s*\{([\s\S]*?)\}/);
	const font = {};
	if (fontBlock) {
		const re = /([A-Z0-9_]+):\s*([0-9.]+)/g;
		let m;
		while ((m = re.exec(fontBlock[1]))) font[m[1]] = Number(m[2]);
	}
	const spacingBlock = ets.match(/const SPACING:[\s\S]*?=\s*\{([\s\S]*?)\};/);
	const spacing = {};
	if (spacingBlock) {
		const re = /([A-Z0-9_]+):\s*([0-9.]+)/g;
		let m;
		while ((m = re.exec(spacingBlock[1]))) spacing[m[1]] = Number(m[2]);
	}
	const radiusBlock = ets.match(/const RADIUS:\s*RadiusSystem\s*=\s*\{([\s\S]*?)\};/);
	const radius = {};
	if (radiusBlock) {
		const re = /([A-Z]+):\s*([0-9.]+)/g;
		let m;
		while ((m = re.exec(radiusBlock[1]))) radius[m[1]] = Number(m[2]);
	}
	return { font, spacing, radius };
}

const semantic = parseSemantic();
const shared = parseShared();
const typeScale = parseTypeScale();
// theme-registry 只显式定义 xxs~md（压档收敛），lg 及以上沿用 Tailwind 默认（18/20/24/30/36），
// 与鸿蒙 FONT.SIZE 的 LG_PLUS/XL/XXL/XXXL/HERO 一一对应，这里补齐成完整刻度。
const TAILWIND_SIZES = { lg: 18, xl: 20, '2xl': 24, '3xl': 30, '4xl': 36 };
for (const [k, v] of Object.entries(TAILWIND_SIZES)) if (!typeScale[k]) typeScale[k] = v;
const harmony = parseHarmony();

/** 按顶层逗号切分（忽略括号内的逗号）。 */
function splitTopLevel(s) {
	const parts = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < s.length; i++) {
		if (s[i] === '(') depth++;
		else if (s[i] === ')') depth--;
		else if (s[i] === ',' && depth === 0) {
			parts.push(s.slice(start, i));
			start = i + 1;
		}
	}
	parts.push(s.slice(start));
	return parts;
}

/** 解析字面色为 { r, g, b, a }（r/g/b 为 0~255，a 为 0~1）；不支持时返回 null。 */
function parseLiteralColor(v) {
	const s = String(v).trim().toLowerCase();
	if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
	if (s === 'white') return { r: 255, g: 255, b: 255, a: 1 };
	if (s === 'black') return { r: 0, g: 0, b: 0, a: 1 };
	let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/);
	if (m) {
		const hex = m[1];
		if (hex.length === 3)
			return {
				r: parseInt(hex[0] + hex[0], 16),
				g: parseInt(hex[1] + hex[1], 16),
				b: parseInt(hex[2] + hex[2], 16),
				a: 1
			};
		return {
			r: parseInt(hex.slice(0, 2), 16),
			g: parseInt(hex.slice(2, 4), 16),
			b: parseInt(hex.slice(4, 6), 16),
			a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1
		};
	}
	m = s.match(/^rgba?\(\s*([0-9.]+)[ ,]+([0-9.]+)[ ,]+([0-9.]+)(?:\s*,\s*([0-9.]+)|\s*\/\s*([0-9.]+))?\s*\)$/);
	if (m) {
		const aRaw = m[4] ?? m[5];
		return {
			r: Number(m[1]),
			g: Number(m[2]),
			b: Number(m[3]),
			a: aRaw === undefined ? 1 : Number(aRaw.endsWith('%') ? String(Number(aRaw.slice(0, -1)) / 100) : aRaw)
		};
	}
	return null;
}

function formatRgba({ r, g, b, a }) {
	const clamp = (n) => Math.min(255, Math.max(0, Math.round(n)));
	const alpha = Math.min(1, Math.max(0, a));
	return 'rgba(' + clamp(r) + ', ' + clamp(g) + ', ' + clamp(b) + ', ' + alpha.toFixed(3) + ')';
}

/**
 * 求值 color-mix(in srgb, A [p1%], B [p2%])，A/B 先经 resolve（可嵌套 var 与 color-mix）。
 * 按 CSS Color 5 预乘混合：百分比缺省时另一侧补 100-p；总数 <100% 时 alpha 同比缩放。
 * 不支持的插值空间或分量无法解析为颜色时返回 null。
 */
function evalColorMix(value, vars, depth) {
	const inner = value.slice('color-mix('.length, -1);
	const parts = splitTopLevel(inner);
	if (parts.length !== 3) return null;
	if (parts[0].trim().replace(/\s+/g, ' ') !== 'in srgb') return null;
	const comps = parts.slice(1).map((part) => {
		const t = part.trim();
		const pm = t.match(/^(.+?)\s+(-?[0-9.]+)%$/);
		const expr = pm ? pm[1].trim() : t;
		const pct = pm ? Number(pm[2]) : null;
		const rgba = parseLiteralColor(resolve(expr, vars, depth + 1));
		return rgba ? { ...rgba, pct } : null;
	});
	if (comps.some((c) => !c)) return null;
	let [p1, p2] = [comps[0].pct, comps[1].pct];
	if (p1 === null && p2 === null) [p1, p2] = [50, 50];
	else if (p1 === null) p1 = 100 - p2;
	else if (p2 === null) p2 = 100 - p1;
	const sum = p1 + p2;
	if (sum <= 0) return 'rgba(0, 0, 0, 0.000)';
	const w1 = p1 / sum;
	const w2 = p2 / sum;
	const [c1, c2] = comps;
	const denom = c1.a * w1 + c2.a * w2;
	const alphaMult = sum < 100 ? sum / 100 : 1;
	if (denom <= 0) return formatRgba({ r: 0, g: 0, b: 0, a: 0 });
	return formatRgba({
		r: (c1.r * c1.a * w1 + c2.r * c2.a * w2) / denom,
		g: (c1.g * c1.a * w1 + c2.g * c2.a * w2) / denom,
		b: (c1.b * c1.a * w1 + c2.b * c2.a * w2) / denom,
		a: denom * alphaMult
	});
}

/** 替换字符串中所有 var(--cst-x[, fallback])（fallback 可再嵌套 var()，按括号平衡解析）。 */
function substituteVars(v, vars, depth) {
	let out = '';
	let i = 0;
	while (i < v.length) {
		const idx = v.indexOf('var(', i);
		if (idx < 0) {
			out += v.slice(i);
			break;
		}
		out += v.slice(i, idx);
		let d = 0;
		let j = idx + 3;
		for (; j < v.length; j++) {
			if (v[j] === '(') d++;
			else if (v[j] === ')') {
				d--;
				if (d === 0) break;
			}
		}
		if (j >= v.length) return v; // 括号不平衡：原样返回，上层告警
		const parts = splitTopLevel(v.slice(idx + 4, j));
		const name = parts[0].trim();
		const fallback = parts.length > 1 ? parts.slice(1).join(',').trim() : undefined;
		if (vars[name] !== undefined) out += resolve(vars[name], vars, depth + 1);
		else if (fallback !== undefined) out += resolve(fallback, vars, depth + 1);
		else out += v.slice(idx, j + 1); // 无定义又无 fallback：保留原样，上层过滤时告警
		i = j + 1;
	}
	return out;
}

/** 把 var(--cst-x) 解析为最终值：整值 var 链（含 fallback）、内嵌 var 替换、整值 color-mix 求值（最多 10 层）。 */
function resolve(value, vars, depth = 0) {
	if (depth > 10) return value;
	const v = String(value).trim();
	if (v.startsWith('color-mix(') && v.endsWith(')')) {
		const mixed = evalColorMix(v, vars, depth);
		return mixed !== null ? mixed : v;
	}
	if (v.includes('var(')) return substituteVars(v, vars, depth);
	return v;
}

function toHex(value) {
	return value;
}

function buildThemeTokens(theme, mode) {
	// 浏览器级联：light 块选择器（:root, .<theme>）在 dark 下同样生效，dark 块（.<theme>.dark）只覆盖同名 token，
	// 因此 dark 模式须先叠 light 再叠 dark；此前两块互斥，导致只在 light 定义的 token（如 surface-subtle）在 dark 产物中丢失。
	const themeVars = pickThemeVars(theme);
	const themed = mode === 'dark' ? { ...themeVars.light, ...themeVars.dark } : themeVars.light;
	const vars = { ...semantic, ...shared, ...themed };
	const palette = {};
	const colors = {};
	const unresolved = [];
	for (const [key, raw] of Object.entries(vars)) {
		if (!key.startsWith('--cst-palette-')) continue;
		palette[key.replace('--cst-palette-', '')] = toHex(resolve(raw, vars));
	}
	for (const [key, raw] of Object.entries(vars)) {
		if (!key.startsWith('--cst-')) continue;
		if (key.startsWith('--cst-palette-')) continue;
		if (!/(color|bg|surface|text|border|accent|status|navigation|content|glow|scrim|overlay|shadow)/.test(key)) continue;
		const resolved = resolve(raw, vars);
		if (!resolved.includes('var(')) {
			// linear-gradient 不是单色：原样保留并标 string 类型，禁止静默丢弃。
			const $type = resolved.includes('linear-gradient(') ? 'string' : 'color';
			colors[key.replace('--cst-', '')] = { $type, $value: resolved };
		} else {
			unresolved.push(theme + '-' + mode + ' ' + key + ' = ' + raw);
		}
	}
	return { palette, colors, unresolved };
}

const globalTokens = {
	$description: 'HotSpot 跨端设计 token（Web CSS 为源，HarmonyOS DesignConstants 已对齐）',
	typography: {
		fontFamily: {
			sans: { $type: 'fontFamily', $value: 'Inter, -apple-system, PingFang SC, Noto Sans SC, sans-serif' }
		},
		fontSize: Object.fromEntries(
			Object.entries(typeScale).map(([k, v]) => [k, { $type: 'dimension', $value: v + 'px' }])
		),
		fontWeight: {
			regular: { $type: 'fontWeight', $value: 400 },
			medium: { $type: 'fontWeight', $value: 500 },
			semibold: { $type: 'fontWeight', $value: 600 },
			bold: { $type: 'fontWeight', $value: 700 }
		},
		lineHeight: Object.fromEntries(
			Object.entries(harmony.font)
				.filter(([k]) => ['XS', 'SM', 'MD', 'LG', 'XL'].includes(k))
				.map(([k, v]) => [k.toLowerCase(), { $type: 'dimension', $value: v + 'px' }])
		)
	},
	radius: Object.fromEntries(
		Object.entries(harmony.radius).map(([k, v]) => [k.toLowerCase(), { $type: 'dimension', $value: v + 'px' }])
	),
	spacing: Object.fromEntries(
		Object.entries(harmony.spacing).map(([k, v]) => [k.toLowerCase(), { $type: 'dimension', $value: v + 'px' }])
	),
	borderWidth: {
		hairline: { $type: 'dimension', $value: shared['--cst-border-width-hairline'] || '1px' },
		regular: { $type: 'dimension', $value: shared['--cst-border-width-regular'] || '1.5px' },
		strong: { $type: 'dimension', $value: shared['--cst-border-width-strong'] || '2px' },
		heavy: { $type: 'dimension', $value: shared['--cst-border-width-heavy'] || '3px' }
	},
	opacity: Object.fromEntries(
		Object.entries(shared)
			.filter(([k]) => k.startsWith('--cst-opacity-'))
			.map(([k, v]) => [k.replace('--cst-opacity-', ''), { $type: 'number', $value: Number(v) }])
	),
	motion: Object.fromEntries(
		Object.entries(shared)
			.filter(([k]) => k.startsWith('--cst-motion-') || k.startsWith('--cst-ease-'))
			.map(([k, v]) => [k.replace('--cst-', ''), { $type: 'string', $value: v }])
	),
	blur: Object.fromEntries(
		Object.entries(shared)
			.filter(([k]) => k.startsWith('--cst-blur-'))
			.map(([k, v]) => [k.replace('--cst-blur-', ''), { $type: 'dimension', $value: v }])
	),
	zIndex: Object.fromEntries(
		Object.entries(shared)
			.filter(([k]) => k.startsWith('--cst-z-'))
			.map(([k, v]) => [k.replace('--cst-z-', ''), { $type: 'number', $value: Number(v) }])
	),
	harmonyReference: {
		$description: 'HarmonyOS DesignConstants 对照（vp/fp），用于跨端对齐',
		fontSize: harmony.font,
		spacing: harmony.spacing,
		radius: harmony.radius
	}
};

mkdirSync(join(OUT_DIR, 'tokens', 'themes'), { recursive: true });
writeFileSync(join(OUT_DIR, 'tokens', 'global.json'), JSON.stringify(globalTokens, null, 2) + '\n');

const combined = { global: globalTokens, themes: {} };
const allUnresolved = [];
for (const theme of THEMES) {
	combined.themes[theme] = {};
	for (const mode of ['light', 'dark']) {
		const { palette, colors, unresolved } = buildThemeTokens(theme, mode);
		allUnresolved.push(...unresolved);
		const set = {
			$description: theme + ' / ' + mode + '（Web --cst-* 解析值）',
			color: {
				palette: Object.fromEntries(
					Object.entries(palette).map(([k, v]) => [k, { $type: 'color', $value: v }])
				),
				semantic: Object.fromEntries(
					Object.entries(colors).map(([k, v]) => [k.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), v])
				)
			}
		};
		combined.themes[theme][mode] = set;
		writeFileSync(
			join(OUT_DIR, 'tokens', 'themes', theme + '-' + mode + '.json'),
			JSON.stringify(set, null, 2) + '\n'
		);
	}
}
writeFileSync(join(OUT_DIR, 'tokens.json'), JSON.stringify(combined, null, 2) + '\n');
if (allUnresolved.length) {
	console.warn('未解析 token（已跳过，请检查是否超出 color-mix(in srgb)/var 支持范围）:');
	for (const line of allUnresolved) console.warn('  ' + line);
}
console.log('tokens generated:', Object.keys(typeScale).length, 'font sizes,', THEMES.length * 2, 'theme sets');
