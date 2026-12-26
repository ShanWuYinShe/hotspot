#!/usr/bin/env node
/**
 * token 源文件清单与哈希（供 capture-tokens.mjs 写入快照、门禁离线复核共用）。
 *
 * 目的：runtime.json 是浏览器抓取快照，无法进离线门禁，容易「长期腐化」
 * （实测 C130：快照停在 2026-12-11 commit 33a59ba68，而 main 已到 7d59f4be；
 * 6 个主题模式累计新增 7 个 token、残留 1 个已删 token、inkwash-dark 47 个
 * 变量随 accent 族整体漂移，而 Figma 侧早已按新值更新）。
 *
 * 做法：抓取时把「token 源文件内容哈希」写进快照 meta；门禁离线重算同一哈希，
 * 与快照 meta.sourcesHash 不一致即红 —— 源文件改了、快照没重抓 = CI 红。
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** token 源目录（相对仓库根）。所有 --cst-* 定义都在这里。 */
export const TOKEN_SOURCE_DIR = join('frontend', 'src', 'styles', 'theme');

/** 只含「token 定义」的文件判定：内容里出现 --cst-xxx: 声明。 */
const TOKEN_DEFINITION_RE = /--cst-[a-z0-9-]+\s*:/;

/** 递归列出**定义 token 值**的源文件（相对仓库根、正斜杠、排序稳定）。 */
export function listTokenSourceFiles(root) {
	const base = join(root, TOKEN_SOURCE_DIR);
	const out = [];
	const walk = (dir) => {
		for (const name of readdirSync(dir).sort()) {
			const full = join(dir, name);
			const st = statSync(full);
			if (st.isDirectory()) walk(full);
			else if (name.endsWith('.css')) {
				const rel = relative(root, full).split(sep).join('/');
				// 只纳入「真正定义 token 值」的文件（内容含 --cst-xxx: 声明）。
				// 纯引用/注册文件（base.css / index.css / theme-registry.css）只把
				// --cst-* 映射到 Tailwind 类，不改变 token 值 → 它们的注释改动不应
				// 要求重抓快照（CI 也无法做浏览器重抓）。
				if (TOKEN_DEFINITION_RE.test(readFileSync(full, 'utf8'))) out.push(rel);
			}
		}
	};
	walk(base);
	return out.sort();
}

/** 源文件内容哈希（sha256，路径 + 内容，逐行稳定）。 */
export function computeTokenSourcesHash(root) {
	const h = createHash('sha256');
	for (const rel of listTokenSourceFiles(root)) {
		h.update(rel);
		h.update('\n');
		h.update(readFileSync(join(root, rel)));
		h.update('\n');
	}
	return h.digest('hex');
}
