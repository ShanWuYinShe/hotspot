// Avatar 契约测试：图片渲染、失败回退占位、尺寸应用。
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import Avatar from '../Avatar.svelte';

describe('Avatar', () => {
	it('有 src 时渲染 img 并带 alt', () => {
		render(Avatar, { props: { src: 'https://example.com/a.jpg', name: '鹿鸣' } });
		const img = screen.getByAltText('鹿鸣') as HTMLImageElement;
		expect(img).toBeTruthy();
	});

	it('src 为空时渲染首字母占位，不渲染 img', () => {
		const { container } = render(Avatar, { props: { name: '鹿鸣' } });
		expect(container.querySelector('img')).toBeNull();
		expect(screen.getByText('鹿')).toBeTruthy();
	});

	it('图片加载失败后回退为首字母占位', async () => {
		const { container } = render(Avatar, { props: { src: 'https://example.com/b.jpg', name: '清野' } });
		const img = container.querySelector('img') as Element;
		expect(img).not.toBeNull();
		await fireEvent.error(img);
		expect(container.querySelector('img')).toBeNull();
		expect(screen.getByText('清')).toBeTruthy();
	});

	it('size 应用到容器尺寸', () => {
		const { container } = render(Avatar, { props: { name: '测试', size: 48 } });
		const wrapper = container.firstElementChild as HTMLElement;
		// 大屏等比放大：容器尺寸用 rem 表达（16px 基准下 48px 等价 3rem）。
		expect(wrapper.style.width).toBe('3rem');
		expect(wrapper.style.height).toBe('3rem');
	});

	it('首字字号有 14px 可读下限（对齐鸿蒙 FONT.SIZE.MD / Android titleMedium）', () => {
		const { container } = render(Avatar, { props: { name: '鹿鸣', size: 20 } });
		const placeholder = container.querySelector('span') as HTMLElement;
		const style = placeholder.getAttribute('style') ?? '';
		// xs(20) 档按比例应为 8.4px，必须被 14px 下限兜住
		expect(style).toContain('max(var(--cst-avatar-initial-min)');
		expect(style).toContain('var(--cst-avatar-initial-ratio)');
	});

	it('外层容器不带 overflow-hidden，内层裁剪层持有 overflow-hidden 保护角标不被裁切', () => {
		const { container } = render(Avatar, { props: { name: '测试', size: 44 } });
		const wrapper = container.firstElementChild as HTMLElement;
		expect(wrapper.classList.contains('overflow-hidden')).toBe(false);
		const innerMask = wrapper.querySelector('.overflow-hidden') as HTMLElement;
		expect(innerMask).not.toBeNull();
		expect(innerMask.classList.contains('relative')).toBe(true);
	});
});
