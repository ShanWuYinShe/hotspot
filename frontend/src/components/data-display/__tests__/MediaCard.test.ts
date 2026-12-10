// MediaCard 契约测试：图片/占位渲染、点击与键盘触发。
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/svelte';
import MediaCard from '../MediaCard.svelte';

describe('MediaCard', () => {
	it('有图片时渲染 img 并带 alt', () => {
		const { container } = render(MediaCard, {
			props: { imageSrc: 'https://example.com/a.jpg', imageAlt: '群组封面' }
		});
		expect(container.querySelector('img')?.getAttribute('alt')).toBe('群组封面');
	});

	it('无图片时渲染降级面（cardFallback 渐变，与鸿蒙同口径）', () => {
		const { container } = render(MediaCard, {
			props: { imageSrc: '', placeholder: (() => null) as never }
		});
		expect(container.querySelector('.surface-card-fallback')).not.toBeNull();
		expect(container.querySelector('img')).toBeNull();
	});

	it('装饰占位层不带 z-index（footer tray/徽章绘制在上）', () => {
		// 回归防线：占位层曾带 z-[1]，无图时整层盖住 footer 与徽章——
		// DOM/a11y 一切正常，视觉上卡片只剩占位字母（线上实测，见 GroupCarousel 无图群组卡）。
		// jsdom 不做层叠绘制，只能靠类串断言拦截：装饰层禁止任何 z 工具类。
		for (const props of [
			{ imageSrc: '', placeholder: (() => null) as never },
			{ imageSrc: 'https://example.com/a.jpg' }
		] as never[]) {
			const { container, unmount } = render(MediaCard, { props });
		for (const layer of Array.from(container.querySelectorAll('.surface-card-fallback'))) {
				expect(layer.className).not.toMatch(/(?:^|\s)z-(?:\[|\d)/);
			}
			unmount();
		}
	});

	it('图片盒显式 w/h 拉满(替换元素仅 inset 全拉锚不拉伸)', () => {
		// 回归防线:abs 定位的 img 在 width/height:auto 时按固有尺寸渲染(CSS2 §10.3.7),
		// inset-0 拉不开、object-cover 无从生效——mock 小图在卡片内露底/错裁(线上实测)。
		// jsdom 不做布局,按本文件既有惯例以类串断言拦截:纵横两变体的 img 都必须
		// 带显式高度/宽度档(h-full + w-full / w-2/5)。
		const { container, unmount } = render(MediaCard, {
			props: { imageSrc: 'https://example.com/a.jpg' }
		});
		const cls = container.querySelector('img')?.className ?? '';
		expect(cls).toContain('h-full');
		expect(cls).toContain('w-full');
		unmount();

		const horizontal = render(MediaCard, {
			props: { imageSrc: 'https://example.com/a.jpg', horizontal: true }
		});
		const hCls = horizontal.container.querySelector('img')?.className ?? '';
		expect(hCls).toContain('h-full');
		expect(hCls).toContain('w-2/5');
		horizontal.unmount();
	});

	it('加载中占位用限时脉冲类（media-placeholder--pulse），不再用 Tailwind animate-pulse', () => {
		// R17：旧 animate-pulse 2s/infinite 会在慢图/lazy 卡上常驻；改 3 次后静态。
		const { container } = render(MediaCard, {
			props: { imageSrc: 'https://example.com/a.jpg' }
		});
		const placeholder = container.querySelector('.media-placeholder--pulse');
		expect(placeholder).not.toBeNull();
		expect(placeholder?.className).not.toContain('animate-pulse');
		expect(placeholder?.getAttribute('aria-hidden')).toBe('true');
	});

	it('onClick 提供时由覆盖按钮承载点击（根不再持 button 语义）', async () => {
		const onClick = vi.fn();
		const { container } = render(MediaCard, {
			props: { imageSrc: 'x', onClick }
		});
		const card = container.querySelector('article') as HTMLElement;
		expect(card.getAttribute('role')).toBeNull();
		const cover = card.querySelector('[data-cover]') as HTMLElement;
		expect(cover.tagName).toBe('BUTTON');
		await fireEvent.click(cover);
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it('按钮抬升类必须排除覆盖按钮自身（:not([data-cover])）', () => {
		// 回归防线:jsdom 不应用 Tailwind 样式表,塌缩(0×0)只能靠类串断言拦截——
		// [&_button]:relative 与覆盖按钮 absolute 同 specificity 且 .relative 后生成,
		// 一旦漏排除,真实浏览器整卡点击失效(线上实测 P0)
		const { container } = render(MediaCard, {
			props: { imageSrc: 'x', onClick: () => {} }
		});
		const root = container.querySelector('article') as HTMLElement;
		expect(root.className).toContain('[&_button:not([data-cover])]:relative');
		expect(root.className).toContain('[&_button:not([data-cover])]:z-20');
		expect(root.className).not.toMatch(/\[&_button\]:(?:relative|z-\d+)/);
		// 卡片根自成堆叠上下文：内部按钮保持可点，整卡滚动到 sticky header
		// 下方时不再平级竞胜（用户反馈：卡片按钮压 header）。
		expect(root.className.split(/\s+/)).toContain('isolate');
	});

	it('覆盖按钮为原生 button（键盘 Enter/Space 原生激活）', async () => {
		const onClick = vi.fn();
		const { container } = render(MediaCard, {
			props: { imageSrc: 'x', onClick }
		});
		const cover = container.querySelector('[data-cover]') as HTMLElement;
		expect(cover.tagName).toBe('BUTTON');
		expect((cover as HTMLButtonElement).type).toBe('button');
		await fireEvent.click(cover);
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it('按压反馈由统一 cardPress 驱动（卡本体/覆盖按钮按下 → data-pressed，松开复位）', async () => {
		const { container } = render(MediaCard, { props: { imageSrc: 'x', onClick: () => {} } });
		const card = container.querySelector('article') as HTMLElement;
		// 覆盖按钮是卡片本体的点击面：按下它等于按下整卡（应缩放）
		const cover = card.querySelector('[data-cover]') as HTMLElement;
		await fireEvent.pointerDown(cover);
		expect(card.dataset.pressed).toBe('true');
		await fireEvent.pointerUp(card);
		expect(card.dataset.pressed).toBeUndefined();
	});

	it('卡根统一恢复交互控件 pointer-events-auto（覆盖层穿透契约兜底）', () => {
		const { container } = render(MediaCard, { props: { imageSrc: 'x', onClick: () => {} } });
		const card = container.querySelector('article') as HTMLElement;
		expect(card.className).toContain('[&_button:not([data-cover])]:pointer-events-auto');
		expect(card.className).toContain('[&_a]:pointer-events-auto');
	});

	// §17.2：无图降级层可渲染 64px 主题水印（snippet 由调用方提供，MediaCard 统一承载颜色/透明度 token）。
	it('watermark snippet 渲染在降级面内（无图卡主题水印）', () => {
		const { container } = render(MediaCard, {
			props: { imageSrc: '', watermark: (() => null) as never }
		});
		expect(container.querySelector('.surface-card-fallback .opacity-watermark')).not.toBeNull();
	});

	// 回归（2026-12-08 浅色主题实测）：图片加载中，占位底是浅色 cardFallback 渐变，
	// 而压图文字（标题/作者/操作行）此时已按「压在图上」用白色 → 白字压浅色渐变 ≈1.1:1 不可读。
	// 遮罩必须跟随「有图」而不是「图已加载」：加载期就先铺 scrim，文字始终有底。
	it('图片加载中即铺压图遮罩（浅色主题白字不压浅色占位渐变）', () => {
		const { container } = render(MediaCard, {
			props: { imageSrc: 'https://example.com/a.jpg', imageAlt: '封面' }
		});
		// jsdom 不会真的加载图片 → imageLoaded 恒 false，正好覆盖「加载中」这一态
		expect(container.querySelector('.media-placeholder--pulse')).not.toBeNull();
		expect(container.querySelector('[style*="card-scrim-bottom"]')).not.toBeNull();
	});

	// Round 20 · L3：压图文字可读性由 footer 自带的「贴合内容实底」承担 ——
	// 固定高度底部遮罩在小卡（移动端 174×232）上会让标题落到遮罩顶缘（渐变近乎透明），
	// 实测对比度仅 1.2:1（不可读）；改为 footer 实底后升至 18.6:1。
	it('有图且带 footer 时，footer 自带贴合式压图实底（保证标题落在实底区）', () => {
		const { container } = render(MediaCard, {
			props: {
				imageSrc: 'https://example.com/a.jpg',
				imageAlt: '封面',
				footer: (() => null) as never
			}
		});
		expect(container.querySelector('[style*="card-scrim-base"]')).not.toBeNull();
	});

	it('无图时 footer 不铺深色底（无图卡正文是深色，压深底会读不出来）', () => {
		const { container } = render(MediaCard, {
			props: { imageSrc: '', footer: (() => null) as never }
		});
		expect(container.querySelector('[style*="card-scrim-base"]')).toBeNull();
	});

	it('纯文字卡可用 hideWatermark 关闭卡面水印（正文即视觉）', () => {
		const { container } = render(MediaCard, {
			props: { imageSrc: '', hideWatermark: true }
		});
		expect(container.querySelector('.surface-card-fallback')).not.toBeNull();
		expect(container.querySelector('.opacity-watermark')).toBeNull();
	});
});