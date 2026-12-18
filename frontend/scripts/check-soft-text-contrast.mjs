#!/usr/bin/env node
/**
 * 对比度 token 用法检查（设计系统契约，纯静态）：
 *
 *  R1 soft-text-not-on-soft
 *     tint 淡底（bg-accent-soft / bg-accent-bg / bg-danger-bg / bg-status-*-bg）上的同色系文字
 *     必须用 on-soft 档（text-text-accent-on-soft / text-text-status-*-on-soft）。
 *     依据：.agents/skills/hotspot-frontend-theme/SKILL.md「状态色 on-soft 档」；
 *     反例 text-accent-default 在深色主题的淡底/软岛上仅 3.19~3.97:1（< 4.5）。
 *
 *  R2 soft-hover-text-not-on-soft
 *     常态是语义色文字（text-accent-default / text-status-*），悬停才出现 tint 淡底时，
 *     必须同时写 hover:text-text-*-on-soft（group-hover 同理）。
 *
 *  R3 solid-bg-content-inverse
 *     实底（bg-accent-default / bg-status-{danger,online,warning}）配 text-content-inverse（恒白）
 *     —— 白字在高亮实底上：亮色主题尚可，深色主题实底提亮（#5b9cf6 / #52b878 / #e8967f）后仅 2.31~2.79:1。
 *     实底反白字必须用 text-text-on-accent / text-text-on-status（随明暗翻转成深字）。
 *
 * 用法：node scripts/check-soft-text-contrast.mjs（已挂入 bun run check → check:ui-consistency）。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');

const TINTS = {
	accent: { bg: ['bg-accent-soft', 'bg-accent-bg'], text: ['text-accent-default'], onSoft: 'text-text-accent-on-soft' },
	danger: { bg: ['bg-danger-bg', 'bg-status-danger-bg'], text: ['text-status-danger'], onSoft: 'text-text-status-danger-on-soft' },
	online: { bg: ['bg-status-online-bg'], text: ['text-status-online'], onSoft: 'text-text-status-online-on-soft' },
	warning: { bg: ['bg-status-warning-bg'], text: ['text-status-warning'], onSoft: 'text-text-status-warning-on-soft' }
};
const SOLIDS = {
	accent: { bg: ['bg-accent-default'], expected: 'text-text-on-accent' },
	danger: { bg: ['bg-status-danger'], expected: 'text-text-on-accent' },
	online: { bg: ['bg-status-online'], expected: 'text-text-on-status' },
	warning: { bg: ['bg-status-warning'], expected: 'text-text-on-status' }
};
const BREAKPOINTS = new Set(['sm', 'md', 'lg', 'xl', '2xl']);

const RULES = {
	'soft-text-not-on-soft': 'tint 淡底 + 同色语义文字必须用 on-soft 文字档（text-text-*-on-soft）',
	'soft-hover-text-not-on-soft': '悬停出现 tint 淡底时须同时写 hover:text-text-*-on-soft',
	'solid-bg-content-inverse': '实底反白字必须用 text-text-on-accent / text-text-on-status，禁止 text-content-inverse'
};

function walk(dir, out = []) {
	for (const name of readdirSync(dir)) {
		const full = join(dir, name);
		const st = statSync(full);
		if (st.isDirectory()) {
			if (name === '__tests__') continue;
			walk(full, out);
		} else if (/\.(svelte|ts)$/.test(name) && !/\.test\.ts$/.test(name)) out.push(full);
	}
	return out;
}

function lineOf(text, index) {
	let line = 1;
	for (let i = 0; i < index && i < text.length; i++) if (text[i] === '\n') line++;
	return line;
}

/** 提取源码里的所有字符串字面量片段（单引号/双引号/模板串），返回 { text, index }。
 *  双引号/模板串里嵌套的单引号分支（Svelte class="base {cond ? 'a' : 'b'}"）会被拆成独立片段：
 *  同一元素的互斥分支不能合并判定，否则 A 分支的底 + B 分支的字会误报。 */
function stringChunks(text) {
	const out = [];
	const re = /'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
	let m;
	while ((m = re.exec(text))) {
		const chunk = m[0];
		if (chunk[0] !== "'") {
			const inner = /'(?:[^'\\]|\\.)*'/g;
			let im;
			let outer = '';
			let last = 0;
			while ((im = inner.exec(chunk))) {
				outer += chunk.slice(last, im.index) + ' ';
				out.push({ text: im[0], index: m.index + im.index });
				last = im.index + im[0].length;
			}
			outer += chunk.slice(last);
			out.push({ text: outer, index: m.index });
		} else {
			out.push({ text: chunk, index: m.index });
		}
	}
	return out;
}

/** 解析一个 class token：前缀链去掉后拿 utility；返回 { utility, base, conditional, prefixes }。 */
function parseToken(raw) {
	const cleaned = raw.replace(/^['"`]+|['"`,;(){}]+$/g, '');
	if (!cleaned) return null;
	const parts = cleaned.split(':').filter(Boolean);
	if (!parts.length) return null;
	const utility = parts[parts.length - 1];
	const prefixes = parts.slice(0, -1);
	const conditional = prefixes.some((p) => !BREAKPOINTS.has(p));
	const base = utility.split('/')[0];
	return { raw: cleaned, utility, base, prefixes, conditional };
}

const violations = [];
function report(rule, file, line, detail) {
	violations.push({ rule, file, line, detail });
}

const files = walk(SRC);
for (const abs of files) {
	const file = relative(ROOT, abs).split(sep).join('/');
	const text = readFileSync(abs, 'utf8');
	for (const chunk of stringChunks(text)) {
		const tokens = chunk.text.split(/\s+/).map(parseToken).filter(Boolean);
		if (!tokens.length) continue;
		for (const [hue, cfg] of Object.entries(TINTS)) {
			const persBg = tokens.some((t) => !t.conditional && cfg.bg.includes(t.base));
			const persText = tokens.some((t) => !t.conditional && cfg.text.includes(t.base));
			const anyOnSoft = tokens.some((t) => t.base === cfg.onSoft && !t.conditional);
			if (persBg && persText) {
				report('soft-text-not-on-soft', file, lineOf(text, chunk.index), `${hue}: ${cfg.text.join('/')} 压 ${cfg.bg.join('/')} 应改用 ${cfg.onSoft}`);
				continue;
			}
			const hoverTintBg = tokens.some((t) => t.conditional && t.prefixes.some((p) => p === 'hover' || p === 'group-hover') && cfg.bg.includes(t.base));
			const hoverOnSoft = tokens.some((t) => t.base === cfg.onSoft && t.prefixes.some((p) => p === 'hover' || p === 'group-hover'));
			if (persText && hoverTintBg && !hoverOnSoft) {
				report('soft-hover-text-not-on-soft', file, lineOf(text, chunk.index), `${hue}: 悬停 tint 淡底缺 hover:${cfg.onSoft}（当前 ${cfg.text.join('/')}）`);
			}
			if (anyOnSoft) continue;
		}
		for (const [hue, cfg] of Object.entries(SOLIDS)) {
			const persSolid = tokens.some((t) => !t.conditional && cfg.bg.includes(t.base));
			const persInv = tokens.some((t) => !t.conditional && t.base === 'text-content-inverse');
			if (persSolid && persInv) {
				report('solid-bg-content-inverse', file, lineOf(text, chunk.index), `${hue}: ${cfg.bg.join('/')} 配 text-content-inverse → 改用 ${cfg.expected}`);
			}
		}
	}
}

if (violations.length === 0) {
	console.log('对比度 token 用法 OK：淡底 on-soft / 悬停 on-soft / 实底 on-accent 契约全部满足（扫描 ' + files.length + ' 文件）。');
	process.exit(0);
}

const byRule = new Map();
for (const v of violations) {
	if (!byRule.has(v.rule)) byRule.set(v.rule, []);
	byRule.get(v.rule).push(v);
}
console.error('对比度 token 用法检查失败：');
for (const [rule, items] of byRule) {
	console.error('');
	console.error('[' + rule + '] ' + RULES[rule] + ' —— ' + items.length + ' 处');
	for (const v of items.slice(0, 40)) console.error('  ' + v.file + ':' + v.line + '  ' + v.detail);
	if (items.length > 40) console.error('  ... 其余 ' + (items.length - 40) + ' 处省略');
}
console.error('');
process.exit(1);
