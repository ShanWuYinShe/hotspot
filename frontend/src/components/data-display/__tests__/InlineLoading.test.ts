// InlineLoading 契约测试：默认页面级（24 环 + 11 文 + gap 12 + py-20，C67）/ inline 分页行内档（16 环 + 11 文 + gap 8 + 上下 16，C66）/ compact 弹层档（C66）。
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import InlineLoading from '../InlineLoading.svelte';

describe('InlineLoading', () => {
	it('默认页面级：flex-col gap-3 py-20 + 24 环（size-6）+ 11 文案（text-xs）', () => {
		const { container } = render(InlineLoading);
		const root = screen.getByRole('status');
		expect(root.getAttribute('aria-label')).toBe('加载中…');
		expect(root.className).toContain('flex-col gap-3 py-20');
		const spinner = container.querySelector('.spinner')?.className ?? '';
		expect(spinner).toContain('size-6');
		expect(spinner).not.toContain('size-7');
		const label = screen.getByText('加载中…');
		expect(label.className).toContain('text-xs');
		expect(label.className).toContain('text-text-secondary');
		expect(label.className).not.toContain('text-sm');
	});

	it('inline 分页档：横向 gap-2 py-4 + 16 环 + 11 文案 + role=status', () => {
		const { container } = render(InlineLoading, { props: { inline: true, label: '加载更多…' } });
		const root = screen.getByRole('status');
		expect(root.getAttribute('aria-label')).toBe('加载更多…');
		expect(root.className).toContain('flex-row gap-2 py-4');
		expect(root.className).not.toContain('py-20');
		expect(container.querySelector('.spinner')?.className).toContain('size-4');
		expect(container.querySelector('.spinner')?.className).not.toContain('size-6');
		const label = screen.getByText('加载更多…');
		expect(label.className).toContain('text-xs');
		expect(label.className).toContain('text-text-secondary');
		expect(label.className).not.toContain('text-sm');
	});

	it('compact 弹层档保留 flex-col gap-2 py-6 + 20 环 + 11 文案', () => {
		const { container } = render(InlineLoading, { props: { compact: true, label: '正在解析分享…' } });
		const root = screen.getByRole('status');
		expect(root.className).toContain('flex-col gap-2 py-6');
		expect(container.querySelector('.spinner')?.className).toContain('size-5');
		expect(screen.getByText('正在解析分享…').className).toContain('text-xs');
	});
});
