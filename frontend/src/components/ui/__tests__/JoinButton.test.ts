// JoinButton 契约测试：加入胶囊高度来源（C83）。
// 加入胶囊 32 高由 Button size="sm" 的 h-8 承担，胶囊形由 shape="pill" 的 rounded-full 承担；
// JoinButton 不自管高度（不写 h-7/h-9），若被改回自管高度或改形状，这里会先红。
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import JoinButton from '../JoinButton.svelte';

describe('JoinButton', () => {
	it('未加入态渲染 h-8（32 高，加入胶囊 canonical）且为胶囊形', () => {
		render(JoinButton, { props: { group: { joined: false }, onToggle: () => {} } });
		const btn = screen.getByRole('button');
		expect(btn.className).toContain('h-8');
		expect(btn.className).toContain('rounded-full');
		expect(btn.className).not.toContain('h-7');
		expect(btn.className).not.toContain('h-9');
	});

	it('已加入态同样保持 32 高（状态切换不改高度）', () => {
		render(JoinButton, { props: { group: { joined: true }, onToggle: () => {} } });
		const btn = screen.getByRole('button');
		expect(btn.className).toContain('h-8');
		expect(btn.className).toContain('rounded-full');
	});
});
