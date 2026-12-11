#!/usr/bin/env node
/**
 * 设计包 token 漂移门禁（离线，无需浏览器）。
 * 原理：调 build-tokens.mjs --out <临时目录> 重生成，与已提交产物逐文件做 JSON 规范化比对；
 * 有差异时打印首个差异路径并 exit 1，无差异打印 OK 并 exit 0。
 * 比对范围：docs/design-kit/tokens.json、tokens/global.json、tokens/themes/*.json。
 * 不比对 tokens/runtime.json：它需浏览器抓取 dev 栈（CI 无浏览器），且含生成时间戳与 canvas 舍入噪声；
 * 其新鲜度靠 capture-tokens.mjs 人工重抓 + meta.commit 记录保证，不纳入自动门禁。
 * 用法：node scripts/check-design-kit-tokens.mjs
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMMITTED_DIR = join(ROOT, 'docs/design-kit');

function listFiles(base) {
	const files = [];
	if (existsSync(join(base, 'tokens.json'))) files.push('tokens.json');
	if (existsSync(join(base, 'tokens', 'global.json'))) files.push('tokens/global.json');
	const themesDir = join(base, 'tokens', 'themes');
	if (existsSync(themesDir)) {
		for (const f of readdirSync(themesDir).filter((x) => x.endsWith('.json')).sort())
			files.push('tokens/themes/' + f);
	}
	return files;
}

/** 返回首个差异 { path, committed, generated }，无差异返回 null（JSON 规范化：只比解析后的值）。 */
function firstDiff(a, b, path) {
	if (a === b) return null;
	const aObj = a !== null && typeof a === 'object';
	const bObj = b !== null && typeof b === 'object';
	if (!aObj || !bObj || Array.isArray(a) !== Array.isArray(b))
		return { path, committed: a, generated: b };
	if (Array.isArray(a)) {
		const n = Math.max(a.length, b.length);
		for (let i = 0; i < n; i++) {
			const d = firstDiff(a[i], b[i], path + '[' + i + ']');
			if (d) return d;
		}
		return null;
	}
	const keys = [...Object.keys(a), ...Object.keys(b).filter((k) => !(k in a))];
	for (const k of keys) {
		const d = firstDiff(a[k], b[k], path + '.' + k);
		if (d) return d;
	}
	return null;
}

const tmp = mkdtempSync(join(tmpdir(), 'design-kit-tokens-'));
let exitCode = 0;
try {
	const res = spawnSync(
		process.execPath,
		[join(ROOT, 'scripts/design-kit/build-tokens.mjs'), '--out', tmp],
		{ encoding: 'utf8' }
	);
	if (res.stderr && res.stderr.trim()) process.stderr.write(res.stderr);
	if (res.status !== 0) {
		console.error('FAIL build-tokens.mjs 生成失败，exit=' + res.status);
		exitCode = 1;
	} else {
		const files = [...new Set([...listFiles(COMMITTED_DIR), ...listFiles(tmp)])].sort();
		for (const file of files) {
			const committedPath = join(COMMITTED_DIR, file);
			const generatedPath = join(tmp, file);
			if (!existsSync(committedPath) || !existsSync(generatedPath)) {
				console.error(
					'FAIL ' + file + ': 文件缺失（committed=' + existsSync(committedPath) + ', generated=' + existsSync(generatedPath) + '）'
				);
				exitCode = 1;
				break;
			}
			const committed = JSON.parse(readFileSync(committedPath, 'utf8'));
			const generated = JSON.parse(readFileSync(generatedPath, 'utf8'));
			const diff = firstDiff(committed, generated, '$');
			if (diff) {
				console.error('FAIL ' + file + ': 首个差异 at ' + diff.path);
				console.error('  committed: ' + JSON.stringify(diff.committed));
				console.error('  generated: ' + JSON.stringify(diff.generated));
				console.error('提示：改动了 frontend/src/styles/theme 或 DesignConstants 后，跑 node scripts/design-kit/build-tokens.mjs 重新生成并提交。');
				exitCode = 1;
				break;
			}
		}
		if (exitCode === 0) console.log('OK design-kit tokens up to date (' + files.length + ' files)');
	}
} finally {
	rmSync(tmp, { recursive: true, force: true });
}
process.exitCode = exitCode;
