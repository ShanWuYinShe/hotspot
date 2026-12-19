// TabBar 契约测试：下划线分类 Tab 的 aria-pressed、指示条与切换回调。
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import TabBar, { type TabItem } from '../TabBar.svelte';

const items: TabItem[] = [
	{ id: 'moments', label: '动态', count: 3 },
	{ id: 'groups', label: '群组' }
];

describe('TabBar', () => {
	it('渲染全部 tab 与计数', () => {
		render(TabBar, { props: { items, value: 'moments', onChange: () => {} } });
		expect(screen.getByRole('button', { name: /动态/ })).toBeTruthy();
		expect(screen.getByRole('button', { name: /群组/ })).toBeTruthy();
		expect(screen.getByText('3')).toBeTruthy();
	});

	it('激活项 aria-pressed=true，非激活为 false', () => {
		render(TabBar, { props: { items, value: 'moments', onChange: () => {} } });
		expect(screen.getByRole('button', { name: /动态/ }).getAttribute('aria-pressed')).toBe('true');
		expect(screen.getByRole('button', { name: /群组/ }).getAttribute('aria-pressed')).toBe('false');
	});

	it('点击 tab 触发 onChange 并传入 id', async () => {
		const onChange = vi.fn();
		render(TabBar, { props: { items, value: 'moments', onChange } });
		await fireEvent.click(screen.getByRole('button', { name: /群组/ }));
		expect(onChange).toHaveBeenCalledWith('groups');
	});

	it('variant="segmented" 同样以 aria-pressed 表达选中（统一筛选器语义）', async () => {
		// 契约变更：segmented 曾用 role=tablist/tab/aria-selected，但本组件是内容
		// 筛选器（无 tabpanel 关联、无方向键导航），残缺 ARIA tabs 模式对读屏
		// 是混合语义；按 AGENTS.md 登记契约统一为 aria-pressed。
		const onChange = vi.fn();
		render(TabBar, { props: { items, value: 'moments', onChange, variant: 'segmented' } });
		const buttons = screen.getAllByRole('button');
		expect(buttons).toHaveLength(2);
		expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
		expect(buttons[1].getAttribute('aria-pressed')).toBe('false');
		await fireEvent.click(buttons[1]);
		expect(onChange).toHaveBeenCalledWith('groups');
	});
});

// 回归守卫（全站复审 C1）：后台模块导航在 390px 下藏 328px，原先无任何「还有内容」提示。
// 溢出侧加渐隐类、非溢出侧不加；滚到末尾后右侧渐隐消失（避免假提示）。
describe('TabBar 横向滚动渐隐提示', () => {
	const mockScroll = (el: HTMLElement, { sw, cw, sl }: { sw: number; cw: number; sl: number }) => {
		Object.defineProperty(el, 'scrollWidth', { value: sw, configurable: true });
		Object.defineProperty(el, 'clientWidth', { value: cw, configurable: true });
		Object.defineProperty(el, 'scrollLeft', { value: sl, writable: true, configurable: true });
	};

	it('内容溢出时右侧加渐隐类；滚到末尾后消失', async () => {
		const { container } = render(TabBar, {
			props: { items: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], value: 'a', onChange: () => {} }
		});
		const el = container.querySelector('[data-tab-bar]') as HTMLElement;
		mockScroll(el, { sw: 682, cw: 354, sl: 0 });
		el.dispatchEvent(new Event('scroll'));
		await tick();
		expect(el.className).toContain('scroll-fade-right');
		expect(el.className).not.toContain('scroll-fade-left');

		// 滚到末尾：右侧无更多内容 → 右侧渐隐消失、左侧出现
		mockScroll(el, { sw: 682, cw: 354, sl: 328 });
		el.dispatchEvent(new Event('scroll'));
		await tick();
		expect(el.className).not.toContain('scroll-fade-right');
		expect(el.className).toContain('scroll-fade-left');
	});

	it('内容不溢出时两侧都不加渐隐类', async () => {
		const { container } = render(TabBar, {
			props: { items: [{ id: 'a', label: 'A' }], value: 'a', onChange: () => {} }
		});
		const el = container.querySelector('[data-tab-bar]') as HTMLElement;
		mockScroll(el, { sw: 300, cw: 300, sl: 0 });
		el.dispatchEvent(new Event('scroll'));
		await tick();
		expect(el.className).not.toContain('scroll-fade-right');
		expect(el.className).not.toContain('scroll-fade-left');
	});
});

// C75：通知中心筛选 tab（text 变体）计数胶囊对齐 Figma 6 个 BadgeBg 与端上。
describe('TabBar 筛选 tab 计数胶囊', () => {
	it('text 变体计数胶囊为 24×16 / 横 8 / 10px Regular 400，且与标签间距 4', () => {
		render(TabBar, { props: { items, value: 'moments', onChange: () => {}, variant: 'text' } });
		const count = screen.getByText('3');
		expect(count.className).toContain(
			'inline-flex h-4 min-w-6 items-center justify-center rounded-full bg-accent-default px-2 text-[10px] leading-4 font-normal text-text-on-accent'
		);
		expect(count.closest('button')?.className).toContain('gap-1');
	});
});
