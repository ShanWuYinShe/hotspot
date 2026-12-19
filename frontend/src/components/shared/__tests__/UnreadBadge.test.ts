// UnreadBadge 契约测试（C73）：20 高 / min-w 20 / 横 8 / 10px Semibold 600 / 胶囊 / tabular-nums / 99+ 截断。
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/svelte';
import UnreadBadge from '../UnreadBadge.svelte';

describe('UnreadBadge', () => {
	it('count>0：h-5 min-w-5 px-2 text-xxs font-semibold leading-none tabular-nums rounded-full', () => {
		const { container } = render(UnreadBadge, { props: { count: 3 } });
		const el = container.firstElementChild as HTMLElement;
		expect(el.textContent?.trim()).toBe('3');
		for (const c of ['h-5', 'min-w-5', 'px-2', 'text-xxs', 'font-semibold', 'leading-none', 'tabular-nums', 'rounded-full', 'bg-accent-default', 'text-text-on-accent']) {
			expect(el.className).toContain(c);
		}
	});

	it('超过 max（默认 99）显示 99+', () => {
		const { container } = render(UnreadBadge, { props: { count: 150 } });
		expect(container.firstElementChild?.textContent?.trim()).toBe('99+');
	});

	it('自定义 max 与 inverse 变体', () => {
		const { container } = render(UnreadBadge, { props: { count: 12, max: 9, variant: 'inverse' } });
		const el = container.firstElementChild as HTMLElement;
		expect(el.textContent?.trim()).toBe('9+');
		expect(el.className).toContain('bg-text-on-accent');
		expect(el.className).toContain('text-accent-default');
	});

	it('count<=0 不渲染', () => {
		const { container } = render(UnreadBadge, { props: { count: 0 } });
		expect(container.firstElementChild).toBeNull();
	});
});
