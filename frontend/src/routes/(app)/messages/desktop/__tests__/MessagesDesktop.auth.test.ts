// 桌面消息页未登录态结构契约（C88）：右列（会话详情列）在未登录时不得渲染，
// 左列同时放开固定 320 宽 —— 两栏并排的空态是这个页面「不融合 / 提示重复」的根因。
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const src = readFileSync(
	resolve(process.cwd(), 'src/routes/(app)/messages/desktop/MessagesDesktop.svelte'),
	'utf8'
);

describe('桌面消息页未登录态结构（C88）', () => {
	it('右列（会话详情列）被 needsAuth 守卫包住', () => {
		const rightIdx = src.indexOf('min-w-0 flex-1 overflow-hidden bg-surface-page/40');
		expect(rightIdx).toBeGreaterThan(-1);
		const guardIdx = src.lastIndexOf('{#if !data.needsAuth}', rightIdx);
		expect(guardIdx).toBeGreaterThan(-1);
		// 守卫与右列之间不得夹着别的内容块（确保右列确实在守卫内）
		expect(src.slice(guardIdx, rightIdx).trim().length).toBeLessThan(200);
	});

	it('左列在未登录时放开固定 320 宽，独占画布', () => {
		expect(src).toContain("? 'flex flex-1 flex-col overflow-hidden bg-surface-island/50'");
		expect(src).toContain(
			": 'flex w-80 shrink-0 flex-col overflow-hidden border-r border-border-default/25 bg-surface-island/50'"
		);
	});

	it('页面里不再出现第二处登录提示（登录提示只在 ChatListBody 一处）', () => {
		// 只比对属性写法，避免把本文件里的说明注释当成文案命中
		expect(src).not.toContain('title="登录后查看消息"');
		expect(src).not.toContain('NeedsAuthNotice');
	});
});
