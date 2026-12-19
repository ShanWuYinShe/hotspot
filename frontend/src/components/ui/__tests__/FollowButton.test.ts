// FollowButton 契约测试：关注胶囊高度来源（C81）。
// pill 档的高度由 Button size="sm" 的 h-8（32 高）承担，pill 只覆写横内距与字号；
// 若 Button sm 的高度被改（见 button-size-geometry 规则），这里会先红。
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import FollowButton from '../FollowButton.svelte';

describe('FollowButton', () => {
	it('pill 档渲染 h-8（32 高，关注胶囊 canonical）且保留 px-3.5 横内距', () => {
		const { container } = render(FollowButton, { props: { active: false, onToggle: () => {} } });
		const btn = screen.getByRole('button');
		expect(btn.className).toContain('h-8');
		expect(btn.className).toContain('px-3.5');
		expect(container.querySelector('button')?.className).toContain('h-8');
	});

	it('chip 档走 h-5（20 高），与 pill 分档', () => {
		render(FollowButton, { props: { active: false, size: 'chip', onToggle: () => {} } });
		const btn = screen.getByRole('button');
		expect(btn.className).toContain('h-5');
		expect(btn.className).not.toContain('px-3.5');
	});
});
