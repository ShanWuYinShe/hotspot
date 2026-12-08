// FallbackImage 契约测试：加载失败不露破图、降级面口径、不透明度类不冲突。
import { describe, it, expect } from 'vitest';
	import { render, fireEvent } from '@testing-library/svelte';
	import FallbackImage from '../FallbackImage.svelte';

	describe('FallbackImage', () => {
		it('渲染 img 并透传 alt / src', () => {
			const { container } = render(FallbackImage, {
				props: { src: 'https://example.com/a.jpg', alt: '群组封面' }
			});
			const img = container.querySelector('img') as HTMLImageElement;
			expect(img.getAttribute('alt')).toBe('群组封面');
			expect(img.getAttribute('src')).toContain('a.jpg');
		});

		it('加载失败后图片不可见（单一 opacity 类，不与 opacity-100 冲突）', async () => {
			const { container } = render(FallbackImage, {
				props: { src: 'https://example.com/a.jpg', alt: '封面' }
			});
			const img = container.querySelector('img') as HTMLImageElement;
			await fireEvent.error(img);
			// Tailwind 同属性工具类按生成顺序决胜：opacity-100 排在 opacity-0 之后，
			// 两个类同时存在时「隐藏」失效（2026-12 实测：瞬间画廊破图裸露）。
			expect(img.className.split(/\s+/)).toContain('opacity-0');
			expect(img.className.split(/\s+/)).not.toContain('opacity-100');
		});

		it('加载失败后展示 cardFallback 降级面（与 MediaCard / 鸿蒙同口径）', async () => {
			const { container } = render(FallbackImage, {
				props: { src: 'https://example.com/a.jpg' }
			});
			const img = container.querySelector('img') as HTMLImageElement;
			await fireEvent.error(img);
			expect(container.querySelector('.surface-card-fallback')).not.toBeNull();
			// 默认水印：Photo 图标（accent 8%）
			expect(container.querySelector('.opacity-watermark')).not.toBeNull();
		});

		it('加载成功后图片可见', async () => {
			const { container } = render(FallbackImage, {
				props: { src: 'https://example.com/a.jpg' }
			});
			const img = container.querySelector('img') as HTMLImageElement;
			await fireEvent.load(img);
			expect(img.className.split(/\s+/)).toContain('opacity-100');
			expect(img.className.split(/\s+/)).not.toContain('opacity-0');
		});

		it('src 为空时不渲染 img（避免浏览器拿当前页 URL 发请求）', () => {
		const { container } = render(FallbackImage, { props: { src: '' } });
		expect(container.querySelector('img')).toBeNull();
		// 降级面照常呈现
		expect(container.querySelector('.surface-card-fallback')).not.toBeNull();
	});

	it('失败后元素仍留在 DOM（保留占位尺寸与 alt 可访问性）', async () => {
			const { container } = render(FallbackImage, {
				props: { src: 'https://example.com/a.jpg', alt: '封面' }
			});
			const img = container.querySelector('img') as HTMLImageElement;
			await fireEvent.error(img);
			expect(container.querySelector('img')).toBe(img);
			expect(img.getAttribute('alt')).toBe('封面');
		});
	});
