// EmptyState 契约测试：标题/描述渲染、bare 模式与图标容器尺寸、spotlight 装饰层。
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import EmptyState from '../EmptyState.svelte';
import EmptyStateHost from './EmptyStateHost.svelte';

describe('EmptyState', () => {
	it('渲染标题与描述', () => {
		render(EmptyState, { props: { title: '暂无消息', description: '去打个招呼吧' } });
		expect(screen.getByText('暂无消息')).toBeTruthy();
		expect(screen.getByText('去打个招呼吧')).toBeTruthy();
	});

	it('未传 icon 时渲染 20 圆角中性图标砖与默认 32px Inbox 图标（C60）', () => {
		const { container } = render(EmptyState, { props: { title: '暂无内容' } });
		expect(container.querySelector('.rounded-lg')).not.toBeNull();
		expect(container.querySelector('.rounded-full')).toBeNull();
		expect(container.querySelector('.lucide-inbox')).not.toBeNull();
	});

	it('accent 色调图标砖保持圆形软底（C60）', () => {
		const { container } = render(EmptyState, {
			props: { title: '暂无内容', iconTone: 'accent' }
		});
		expect(container.querySelector('.rounded-full')).not.toBeNull();
		expect(container.querySelector('.rounded-lg')).toBeNull();
	});

	it('bare 模式无图标砖容器', () => {
		const { container } = render(EmptyState, {
			props: { title: '空', bare: true, iconSize: 72 }
		});
		expect(container.querySelector('.rounded-lg')).toBeNull();
		expect(container.querySelector('.rounded-full')).toBeNull();
	});

	it('spotlight 装饰层对读屏与指针隐藏，且 bare 内容契约不变', () => {
		const { container } = render(EmptyState, { props: { title: '空', bare: true, spotlight: true } });
		const layer = container.querySelector('[data-empty-spotlight]') as HTMLElement;
		expect(layer).not.toBeNull();
		expect(layer.getAttribute('aria-hidden')).toBe('true');
		expect(layer.className).toContain('empty-spotlight');
		expect(container.querySelector('.empty-spotlight__glow')).not.toBeNull();
		expect(container.querySelector('.empty-spotlight__ring')).toBeNull();
		expect(screen.getByText('空')).toBeTruthy();
	});

	it('默认不渲染 spotlight 装饰层', () => {
		const { container } = render(EmptyState, { props: { title: '空' } });
		expect(container.querySelector('[data-empty-spotlight]')).toBeNull();
	});

	it('非 bare 纵向节奏：砖→标题 12 / 标题→描述 4 / 描述→extra 12 / 底部 action 16（C63）', () => {
		const extra = createRawSnippet(() => ({ render: () => '<div data-test-extra>价值点</div>' }));
		const action = createRawSnippet(() => ({ render: () => '<button data-test-action>重试</button>' }));
		const { container } = render(EmptyState, {
			props: { title: '空', description: '描述', extra, action }
		});
		const title = screen.getByText('空');
		const desc = screen.getByText('描述');
		const inner = title.parentElement as HTMLElement;
		expect(title.className).toContain('mt-3');
		expect(desc.className).toContain('mt-1');
		expect(inner.className).not.toContain('gap-3');
		const extraWrap = container.querySelector('[data-test-extra]')?.parentElement as HTMLElement;
		const actionWrap = container.querySelector('[data-test-action]')?.parentElement as HTMLElement;
		expect(extraWrap?.className).toContain('mt-3');
		expect(extraWrap?.className).toContain('empty:hidden');
		expect(actionWrap?.className).toContain('mt-4');
		expect(actionWrap?.className).toContain('empty:hidden');
	});

	it('bare 保留 gap-3 紧凑节奏且不加非 bare 的 mt 间距（C63）', () => {
		const { container } = render(EmptyState, { props: { title: '空', bare: true } });
		const title = screen.getByText('空');
		const inner = title.parentElement as HTMLElement;
		expect(inner.className).toContain('gap-3');
		expect(title.className).not.toContain('mt-3');
		expect(container.querySelector('.rounded-lg')).toBeNull();
	});

	it('空 extra/action snippet 包装带 empty:hidden 且无非注释节点（C63）', () => {
		const { container } = render(EmptyStateHost);
		const wraps = Array.from(container.querySelectorAll('div')).filter((el) =>
			el.className.includes('empty:hidden')
		) as HTMLElement[];
		expect(wraps.length).toBe(2);
		for (const w of wraps) {
			// CSS :empty 忽略注释与零长文本节点；不允许存在元素节点或非空文本节点
			const blocking = Array.from(w.childNodes).filter(
				(n) =>
					n.nodeType === Node.ELEMENT_NODE ||
					(n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').length > 0)
			);
			expect(blocking.length).toBe(0);
			expect(w.textContent).toBe('');
		}
	});
});
