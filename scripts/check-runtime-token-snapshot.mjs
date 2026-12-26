#!/usr/bin/env node
/**
 * 门禁：runtime token 快照（docs/design-kit/tokens/runtime.json）不得腐化。
 *
 * runtime.json 是浏览器抓取快照（需 dev 栈 + agent-browser），因此不参与
 * 离线重生成比对；但它同时是 Figma 变量 / 设计包配色的取数依据，一旦长期
 * 不重抓就会与真实 token 源脱节（实测 C130：快照停在 33a59ba68，main 已到
 * 7d59f4be；新增 7 token、残留 1 已删 token、inkwash-dark 47 变量漂移）。
 *
 * 本门禁的判定口径：**token 源文件内容哈希**。
 *   - 抓取时 capture-tokens.mjs 把 sourcesHash 写进快照 meta；
 *   - 本门禁离线重算同一哈希，与 meta.sourcesHash 不一致 → 红；
 *   - meta.sourcesHash 缺失（旧快照）→ 红（提示先重抓一次）。
 *
 * 修正方向：node scripts/design-kit/capture-tokens.mjs（前置：dev compose 已启动
 * http://localhost:8888、agent-browser 可用），重抓后连同快照一起提交。
 *
 * 用法：node scripts/check-runtime-token-snapshot.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { computeTokenSourcesHash, listTokenSourceFiles } from './design-kit/token-sources-hash.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SNAPSHOT = join(ROOT, 'docs', 'design-kit', 'tokens', 'runtime.json');

const problems = [];
function fail(message) {
	problems.push(message);
}

let snapshot = null;
try {
	snapshot = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
} catch (e) {
	fail(`读取 runtime.json 失败：${e.message}`);
}

const sources = listTokenSourceFiles(ROOT);
if (sources.length === 0) {
	fail('token 源文件清单为空（frontend/src/styles/theme 下未找到定义 --cst-* 的 .css）—— 门禁不可信');
}
const currentHash = computeTokenSourcesHash(ROOT);

if (snapshot) {
	const meta = snapshot.meta || {};
	const recorded = meta.sourcesHash || '';
	if (!recorded) {
		fail(
			`runtime.json 缺少 meta.sourcesHash（该快照由旧版抓取脚本生成）—— 重抓一次即可：` +
				`node scripts/design-kit/capture-tokens.mjs`
		);
	} else if (recorded !== currentHash) {
		fail(
			`runtime.json 已过期：meta.sourcesHash=${recorded.slice(0, 12)}… 与当前 token 源文件哈希 ` +
				`${currentHash.slice(0, 12)}… 不一致（token 源已改、快照未重抓）—— 修正：` +
				`node scripts/design-kit/capture-tokens.mjs（前置：dev compose 已启动、agent-browser 可用）`
		);
	}
	const commit = (meta.commit || '').trim();
	if (!commit) {
		fail('runtime.json 的 meta.commit 为空 —— 重抓一次即可');
	}
	const combos = Object.keys(snapshot.data || {});
	if (combos.length !== 6) {
		fail(`runtime.json 主题模式数应为 6（3 主题 × 明暗），实际 ${combos.length}`);
	}
}

if (problems.length > 0) {
	console.error('runtime token 快照腐化（漂移即 CI 红）：');
	for (const p of problems) console.error(`  - ${p}`);
	process.exit(1);
}
console.log(
	`runtime token 快照新鲜 OK：sourcesHash=${currentHash.slice(0, 12)}…（源文件 ${sources.length} 个）`
);
