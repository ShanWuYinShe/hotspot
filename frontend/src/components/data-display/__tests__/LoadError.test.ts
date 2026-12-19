// LoadError 契约测试：ErrorState 危险软底砖 + 32px 警示图标 + 标题/描述/重试与 class 透传（C64）。
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import LoadError from '../LoadError.svelte';

describe('LoadError', () => {
	it('渲染 64px 危险软底砖 + 32px 警示图标 + 标题与描述（C64）', () => {
		const { container } = render(LoadError, { props: { message: '网络异常，请重试' } });
		const tile = container.querySelector('.size-16') as HTMLElement;
		expect(tile).not.toBeNull();
		expect(tile.className).toContain('rounded-lg');
		expect(tile.className).toContain('bg-danger-bg');
		expect(tile.className).toContain('text-text-status-danger-on-soft');
		const icon = tile.querySelector('.lucide-triangle-alert');
		expect(icon).not.toBeNull();
		expect(icon?.getAttribute('class')).toContain('size-8');
		expect(container.querySelector('.rounded-full')).toBeNull();
		expect(container.textContent).not.toContain('暂无内容');
		expect(screen.getByText('加载失败')).toBeTruthy();
		expect(screen.getByText('网络异常，请重试')).toBeTruthy();
	});

	it('重试按钮触发 onRetry；未传 onRetry 时不渲染按钮', async () => {
		const onRetry = vi.fn();
		const { unmount } = render(LoadError, { props: { onRetry } });
		await fireEvent.click(screen.getByRole('button', { name: '重试' }));
		expect(onRetry).toHaveBeenCalledTimes(1);
		unmount();
		render(LoadError, { props: { message: '无重试回调' } });
		expect(screen.queryByRole('button', { name: '重试' })).toBeNull();
	});

	it('透传 class 并允许覆盖外层留白（h-full / py-8）', () => {
		const { container } = render(LoadError, { props: { class: 'h-full py-8' } });
		const root = container.firstElementChild as HTMLElement;
		expect(root.className).toContain('h-full');
		expect(root.className).toContain('py-8');
		expect(root.className).not.toContain('py-20');
	});
});
