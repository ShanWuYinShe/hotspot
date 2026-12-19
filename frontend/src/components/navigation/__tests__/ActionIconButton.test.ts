// ActionIconButton 契约测试：aria、点击、disabled、variant 样式。
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { ArrowLeft } from '@lucide/svelte';
import ActionIconButton from '../ActionIconButton.svelte';

describe('ActionIconButton', () => {
	it('渲染 aria-label 与 title', () => {
		render(ActionIconButton, { props: { icon: ArrowLeft, label: '返回' } });
		const btn = screen.getByRole('button', { name: '返回' });
		expect(btn.getAttribute('title')).toBe('返回');
	});

	it('点击触发 onClick', async () => {
		const onClick = vi.fn();
		render(ActionIconButton, { props: { icon: ArrowLeft, label: '返回', onClick } });
		await fireEvent.click(screen.getByRole('button'));
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it('disabled 时按钮禁用并带禁用透明度类', () => {
		const { container } = render(ActionIconButton, {
			props: { icon: ArrowLeft, label: '返回', disabled: true }
		});
		const btn = container.querySelector('button') as HTMLButtonElement;
		expect(btn.disabled).toBe(true);
		expect(btn.className).toContain('disabled:opacity-muted');
	});

	it('variant=overlay 使用遮罩背景 token', () => {
		const { container } = render(ActionIconButton, {
			props: { icon: ArrowLeft, label: '返回', variant: 'overlay' }
		});
		const btn = container.querySelector('button') as HTMLButtonElement;
		expect(btn.style.background).toContain('var(--cst-surface-overlay)');
	});

	it('默认图标尺寸按按钮档位推导：36→24 / 32→18', () => {
		const { container: c36 } = render(ActionIconButton, {
			props: { icon: ArrowLeft, label: '返回', size: 36 }
		});
		expect(c36.querySelector('svg')?.getAttribute('width')).toBe('24');

		const { container: c32 } = render(ActionIconButton, {
			props: { icon: ArrowLeft, label: '返回', size: 32 }
		});
		expect(c32.querySelector('svg')?.getAttribute('width')).toBe('18');
	});

	it('显式 iconSize 优先于档位推导', () => {
		const { container } = render(ActionIconButton, {
			props: { icon: ArrowLeft, label: '返回', size: 36, iconSize: 20 }
		});
		expect(container.querySelector('svg')?.getAttribute('width')).toBe('20');
	});
});

// C76：页头/导航图标按钮未读徽标复用 UnreadBadge 并锚定右上外扩 4（对齐 Figma 页头铃铛徽标与端上）。
describe('ActionIconButton 未读徽标', () => {
	it('badge>0 时右上角渲染 UnreadBadge（20 高 / 10px Semibold 600），99+ 截断', () => {
		const { container } = render(ActionIconButton, { props: { icon: ArrowLeft, label: '通知', badge: 120 } });
		const wrap = container.querySelector('span.absolute') as HTMLElement;
		expect(wrap.className).toContain('absolute -right-1 -top-1 z-1');
		const badge = wrap.querySelector('span') as HTMLElement;
		expect(badge.className).toContain(
			'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-2 text-xxs font-semibold leading-none tabular-nums'
		);
		expect(badge.textContent?.trim()).toBe('99+');
	});

	it('badge=0 不渲染徽标', () => {
		const { container } = render(ActionIconButton, { props: { icon: ArrowLeft, label: '通知' } });
		expect(container.querySelector('span.absolute')).toBeNull();
	});
});
