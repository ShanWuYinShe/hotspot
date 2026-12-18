#!/usr/bin/env node
/**
 * gen-token-parity-gate.mjs — 生成 Figma 颜色变量 ↔ 代码设计 token 校验脚本。
 *
 * 输出：scripts/design-kit/audit-token-variable-parity.js（只读门禁，挂入 run-design-audit-suite.sh）
 * 期望值来源：
 *   - docs/design-kit/tokens/themes/<mode>.json 的 palette / semantic 颜色 token（Web CSS 为源）；
 *   - 语义映射：background→palette-bg、foreground→palette-text、destructive→status-danger、ring→accent-default、
 *     marker-*→palette-map-*、surface-card-fallback→surface-primary、interactive-{hover,active}{,-fill}→palette-{hover,active-hover}；
 *   - 派生公式（frontend/src/styles/theme/semantic.css）：field-ring = accent-default 22% alpha、
 *     field-ring-danger = status-danger 24% alpha；
 *   - 氛围变量 ambient-*（12 个）由 frontend/src/styles/theme/themes/*.css 的 color-mix/transparent/rgba 公式解析；
 *   - surface-glass-badge 为 Figma 专属徽标玻璃白（18%，无 CSS token 对应），列入 ALLOWLIST 不校验。
 *
 * 用法：node scripts/design-kit/gen-token-parity-gate.mjs [--check]
 *   --check 只比对生成物是否最新（不写文件），不一致时退出码 1。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const THEME_DIR = join(ROOT, 'frontend/src/styles/theme/themes');
const OUT = join(ROOT, 'scripts/design-kit/audit-token-variable-parity.js');
const MODES = ['vibrant-light', 'vibrant-dark', 'forest-light', 'forest-dark', 'inkwash-light', 'inkwash-dark'];
const ALLOWLIST = ['surface-glass-badge'];

function parseColor(v) {
	if (typeof v !== 'string') return null;
	const s = v.trim().toLowerCase();
	if (s === 'transparent') return [0, 0, 0, 0];
	if (s.startsWith('#')) {
		const h = s.slice(1);
		if (h.length === 6 && /^[0-9a-f]{6}$/.test(h)) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
		if (h.length === 8 && /^[0-9a-f]{8}$/.test(h)) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), Math.round((parseInt(h.slice(6, 8), 16) / 255) * 1000) / 1000];
		return null;
	}
	const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/);
	if (!m) return null;
	const a = m[4] === undefined ? 1 : Number(m[4]);
	return [Math.round(Number(m[1])), Math.round(Number(m[2])), Math.round(Number(m[3])), Math.round(a * 1000) / 1000];
}

function parseCssBlocks(file) {
	const blocks = new Map();
	let current = null;
	for (const line of readFileSync(file, 'utf8').split('\n')) {
		const m = line.match(/^(:root|\.(?:vibrant|forest|inkwash)(?:\.dark)?)\s*\{/);
		if (m) {
			current = m[1].trim();
			if (!blocks.has(current)) blocks.set(current, new Map());
			continue;
		}
		if (!current) continue;
		for (const t of line.matchAll(/(--cst-[a-zA-Z0-9-]+)\s*:\s*([^;]+);/g)) blocks.get(current).set(t[1], t[2].trim());
		if (/^\}/.test(line)) current = null;
	}
	return blocks;
}

function effectiveCssVars(blocks, theme, mode) {
	if (mode === 'light') {
		const merged = new Map(blocks.get(':root') ?? []);
		for (const [k, v] of blocks.get('.' + theme) ?? []) merged.set(k, v);
		return merged;
	}
	return blocks.get('.' + theme + '.dark') ?? new Map();
}

const AMBIENT_SUFFIXES = ['glow-1', 'glow-2', 'sky', 'line', 'dot', 'sun', 'ink-1', 'ink-2', 'ink-3', 'emblem', 'horizon', 'vignette'];
const EXPECTED = {};
for (const mode of MODES) {
	const [theme, shade] = mode.split('-');
	const color = JSON.parse(readFileSync(join(ROOT, 'docs/design-kit/tokens/themes', mode + '.json'), 'utf8')).color;
	const semantic = Object.fromEntries(Object.entries(color.semantic).map(([k, v]) => [k, v.$value]));
	const palette = Object.fromEntries(Object.entries(color.palette).map(([k, v]) => [k, v.$value]));
	const map = {};
	for (const [k, v] of Object.entries(semantic)) {
		if (k.startsWith('ambient-')) continue;
		const c = parseColor(v);
		if (c) map[k] = c;
	}
	for (const [k, v] of Object.entries(palette)) {
		const c = parseColor(v);
		if (c) map['palette-' + k] = c;
	}
	const need = (obj, key, label) => {
		if (!(key in obj)) throw new Error('缺少 token: ' + label);
		return obj[key].slice();
	};
	map.background = need(map, 'palette-bg', 'palette-bg');
	map.foreground = need(map, 'palette-text', 'palette-text');
	map.destructive = need(map, 'status-danger', 'status-danger');
	map.ring = need(map, 'accent-default', 'accent-default');
	map['marker-group'] = need(map, 'palette-map-group', 'palette-map-group');
	map['marker-moment'] = need(map, 'palette-map-moment', 'palette-map-moment');
	map['marker-user'] = need(map, 'palette-map-user', 'palette-map-user');
	map['surface-card-fallback'] = need(map, 'surface-primary', 'surface-primary');
	for (const suffix of ['interactive-hover', 'interactive-hover-fill']) map[suffix] = need(map, 'palette-hover', 'palette-hover');
	for (const suffix of ['interactive-active', 'interactive-active-fill']) map[suffix] = need(map, 'palette-active-hover', 'palette-active-hover');
	const ring = need(map, 'accent-default', 'accent-default');
	ring[3] = 0.22;
	map['field-ring'] = ring;
	const dangerRing = need(map, 'status-danger', 'status-danger');
	dangerRing[3] = 0.24;
	map['field-ring-danger'] = dangerRing;
	const blocks = parseCssBlocks(join(THEME_DIR, theme + '.css'));
	const cssVars = effectiveCssVars(blocks, theme, shade);
	for (const suffix of AMBIENT_SUFFIXES) {
		const raw = String(cssVars.get('--cst-ambient-' + suffix) ?? '').trim().toLowerCase();
		if (!raw) throw new Error('缺少 CSS 氛围 token: ' + mode + ' --cst-ambient-' + suffix);
		if (raw === 'transparent') {
			map['ambient-' + suffix] = [0, 0, 0, 0];
			continue;
		}
		const mix = raw.match(/^color-mix\(in srgb,\s*var\((--cst-palette-[a-z0-9-]+)\)\s*([\d.]+)%,\s*transparent\)$/);
		if (mix) {
			const pk = mix[1].replace('--cst-palette-', '');
			const base = parseColor(palette[pk]);
			if (!base) throw new Error('氛围公式引用了未知 palette: ' + mode + ' ' + pk);
			map['ambient-' + suffix] = [base[0], base[1], base[2], Math.round((Number(mix[2]) / 100) * 1000) / 1000];
			continue;
		}
		const literal = parseColor(raw);
		if (!literal) throw new Error('无法解析氛围公式: ' + mode + ' --cst-ambient-' + suffix + ' = ' + raw);
		map['ambient-' + suffix] = literal;
	}
	EXPECTED[mode] = Object.fromEntries(Object.keys(map).sort().map((k) => [k, map[k]]));
}

const names = Object.keys(EXPECTED[MODES[0]]);
for (const mode of MODES) {
	const keys = Object.keys(EXPECTED[mode]);
	if (keys.length !== names.length || keys.some((k, i) => k !== names[i])) throw new Error('各模式变量集合不一致: ' + mode);
}

const file = `// ============================================================================
// audit-token-variable-parity.js —— Figma 颜色变量 ↔ 代码设计 token 全量校验（只读）
// ⚠️ 本文件由 scripts/design-kit/gen-token-parity-gate.mjs 生成，禁止手改。
// 重新生成：node scripts/design-kit/gen-token-parity-gate.mjs
//
// 规则 token-variable-parity：
//   1) 期望变量（主题 palette/semantic + 语义映射 + field-ring 公式 + CSS ambient-* 公式）
//      在每个模式下的 RGBA 与期望值逐通道比对，容差 ≤1/255（±1 舍入误差）；
//      alpha=0 的双透明色忽略 RGB 差异；
//   2) 期望变量缺失、以及未纳入期望/白名单的 Figma 颜色变量均判违规；
//   3) ALLOWLIST（surface-glass-badge）为 Figma 专属徽标玻璃白，无 CSS token 对应，不参与比对。
//
// 实测背景（2026-12-19）：初版抓出 51 个变量 210 个模式取值漂移（旧近似色/透明混合残留）
//   + 4 个代码 token 缺变量；对齐后 136 变量 × 6 模式 = 816 项全绿。
// ============================================================================
const EXPECTED = ${JSON.stringify(EXPECTED)};
const ALLOWLIST = ${JSON.stringify(ALLOWLIST)};

const collection = (await figma.variables.getLocalVariableCollectionsAsync()).find((c) => c.name === 'HotSpot Tokens');
if (!collection) return { pass: false, error: '缺少变量集合 HotSpot Tokens', violations: [] };
const vars = await figma.variables.getLocalVariablesAsync('COLOR');
const byId = {};
const byName = {};
for (const v of vars) {
	byId[v.id] = v;
	byName[v.name] = v;
}
const modeIds = {};
for (const m of collection.modes) modeIds[m.name] = m.modeId;

function resolve(v, modeId, depth) {
	const val = v.valuesByMode[modeId];
	if (val && val.type === 'VARIABLE_ALIAS') {
		const target = byId[val.id];
		if (!target || depth > 4) return null;
		return resolve(target, modeId, depth + 1);
	}
	return val;
}
function hexOf(c) {
	const f = (x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0');
	const a = c[3];
	return '#' + f(c[0]) + f(c[1]) + f(c[2]) + (Math.abs(a - 255) > 0.5 ? f(a) : '');
}
function expHex(e) {
	return hexOf([e[0], e[1], e[2], e[3] * 255]);
}

const violations = [];
const expectedNames = Object.keys(EXPECTED[Object.keys(EXPECTED)[0]]);
const missingSet = new Set();
for (const name of expectedNames) {
	if (!byName[name]) {
		missingSet.add(name);
		violations.push({ rule: 'token-variable-parity', kind: 'missing-variable', variable: name, expected: expHex(EXPECTED[Object.keys(EXPECTED)[0]][name]) });
	}
}
const mismatched = new Set();
let checked = 0;
for (const mode of Object.keys(EXPECTED)) {
	const modeId = modeIds[mode];
	if (!modeId) {
		violations.push({ rule: 'token-variable-parity', kind: 'missing-mode', mode });
		continue;
	}
	for (const name of expectedNames) {
		const v = byName[name];
		if (!v) continue;
		const exp = EXPECTED[mode][name];
		const val = resolve(v, modeId, 0);
		if (!val || typeof val.r !== 'number') {
			violations.push({ rule: 'token-variable-parity', kind: 'unreadable-value', mode, variable: name });
			continue;
		}
		const act = [val.r * 255, val.g * 255, val.b * 255, (val.a === undefined ? 1 : val.a) * 255];
		const exp8 = [exp[0], exp[1], exp[2], exp[3] * 255];
		checked++;
		let diff = 0;
		if (!(exp[3] === 0 && act[3] <= 1)) {
			for (let i = 0; i < 4; i++) diff = Math.max(diff, Math.abs(act[i] - exp8[i]));
		}
		if (diff > 1.0001) {
			mismatched.add(name);
			violations.push({
				rule: 'token-variable-parity', kind: 'value-mismatch', mode, variable: name,
				actual: hexOf(act), expected: hexOf(exp8), maxDiff: Math.round(diff * 100) / 100
			});
		}
	}
}
const mapped = new Set(expectedNames);
for (const v of vars) {
	if (!mapped.has(v.name) && !ALLOWLIST.includes(v.name)) {
		violations.push({ rule: 'token-variable-parity', kind: 'unmapped-variable', variable: v.name });
	}
}
const modeCount = Object.keys(EXPECTED).length;
return {
	pass: violations.length === 0,
	summary: {
		collection: collection.name, modes: modeCount, variables: expectedNames.length,
		checked, allowlisted: ALLOWLIST.length, mismatchedVariables: mismatched.size,
		missingVariables: missingSet.size, violations: violations.length, pass: violations.length === 0
	},
	violations: violations.slice(0, 180)
};`;

if (process.argv.includes('--check')) {
	let current = '';
	try {
		current = readFileSync(OUT, 'utf8');
	} catch {}
	if (current !== file) {
		console.error('audit-token-variable-parity.js 不是最新生成物，请运行 node scripts/design-kit/gen-token-parity-gate.mjs');
		process.exit(1);
	}
	console.log('token parity gate up to date (' + Buffer.byteLength(file, 'utf8') + ' bytes)');
	process.exit(0);
}
writeFileSync(OUT, file, 'utf8');
console.log('wrote ' + OUT + ' (' + Buffer.byteLength(file, 'utf8') + ' bytes, ' + [...file].length + ' chars, ' + names.length + ' vars x ' + MODES.length + ' modes)');