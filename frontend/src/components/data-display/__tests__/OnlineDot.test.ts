// OnlineDot 契约测试：尺寸档位与颜色 token 覆盖。
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/svelte';
import OnlineDot from '../OnlineDot.svelte';

describe('OnlineDot', () => {
	it('默认 md 尺寸（10px）并使用在线状态 token', () => {
		const { container } = render(OnlineDot, { props: {} });
		const dot = container.firstElementChild as HTMLElement;
		expect(dot.style.width).toBe('0.625rem');
		expect(dot.style.height).toBe('0.625rem');
		expect(dot.style.background).toContain('var(--cst-status-online)');
	});

	it('size=lg 应用 12px', () => {
		const { container } = render(OnlineDot, { props: { size: 'lg' } });
		const dot = container.firstElementChild as HTMLElement;
		expect(dot.style.width).toBe('0.75rem');
	});

	it('color 覆盖默认背景', () => {
		const { container } = render(OnlineDot, {
			props: { color: 'var(--cst-accent-default)' }
		});
		const dot = container.firstElementChild as HTMLElement;
		expect(dot.style.background).toContain('var(--cst-accent-default)');
	});

	// C77：在线状态点固定三档（8 / 10 / 12），禁止按头像尺寸自适应
	it('size 档位固定 sm 8 / md 10 / lg 12', () => {
		const sizes = { sm: '0.5rem', md: '0.625rem', lg: '0.75rem' } as const;
		for (const [size, expected] of Object.entries(sizes)) {
			const { container } = render(OnlineDot, { props: { size: size as 'sm' | 'md' | 'lg' } });
			const dot = container.firstElementChild as HTMLElement;
			expect(dot.style.width).toBe(expected);
			expect(dot.style.height).toBe(expected);
		}
	});
});
