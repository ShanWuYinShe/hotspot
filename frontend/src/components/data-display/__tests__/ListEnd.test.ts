// ListEnd 契约测试：11px/15 行高次要色居中 + 上下留白 16（py-4）+ 默认/自定义文案（C65）。
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import ListEnd from '../ListEnd.svelte';

describe('ListEnd', () => {
	it('渲染默认文案「没有更多了」并锁上下留白 16（py-4，禁止 py-6）', () => {
		const { container } = render(ListEnd);
		const row = screen.getByText('没有更多了');
		expect(row).toBeTruthy();
		expect(row.className).toContain('py-4');
		expect(row.className).toContain('text-center');
		expect(row.className).toContain('text-xs');
		expect(row.className).toContain('text-text-secondary');
		expect(row.className).not.toContain('py-6');
		expect(container.querySelector('[role="listitem"]')).toBeNull();
	});

	it('支持自定义文案并透传 class', () => {
		render(ListEnd, { props: { label: '已加载全部', class: 'px-4' } });
		const row = screen.getByText('已加载全部');
		expect(row.className).toContain('px-4');
		expect(row.className).toContain('py-4');
	});
});
