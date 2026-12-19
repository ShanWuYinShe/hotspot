// Toggle 契约测试：role=switch、aria-label、点击触发回调。
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import Toggle from '../Toggle.svelte';

describe('Toggle', () => {
	it('渲染 role=switch 与 aria-label', () => {
		render(Toggle, { props: { on: false, onToggle: () => {}, label: '深色模式' } });
		expect(screen.getByRole('switch', { name: '深色模式' })).toBeTruthy();
	});

	it('点击触发 onToggle', async () => {
		const onToggle = vi.fn();
		render(Toggle, { props: { on: false, onToggle, label: '通知' } });
		await fireEvent.click(screen.getByRole('switch'));
		expect(onToggle).toHaveBeenCalledTimes(1);
	});
});

// C70 几何契约：50×28 轨道 + 22 滑块 + 边距 3px 对称（on 右距 3 / off 左距 3）；
// compact 48×28 → on 左 23（23/16rem）、off 左 3；禁止旧 on 23（右距 5）/ off 2（0.125rem）。
describe('Toggle 滑块内距（C70 对称边距 3px）', () => {
	const trackAndThumb = (container: HTMLElement) => {
		const root = container.querySelector('[role="switch"]') as HTMLElement;
		const track = root.querySelector('span') as HTMLElement;
		const thumb = track.querySelector('span') as HTMLElement;
		return { track, thumb };
	};

	it('默认 off：50×28 轨道 + 滑块 left 0.1875rem（3px）', () => {
		const { container } = render(Toggle, { props: { on: false, onToggle: () => {}, label: '通知' } });
		const { track, thumb } = trackAndThumb(container);
		expect(track.style.width).toBe('3.125rem');
		expect(track.style.height).toBe('1.75rem');
		expect(thumb.style.left).toBe('0.1875rem');
		expect(thumb.style.top).toBe('0.1875rem');
	});

	it('默认 on：滑块 left 1.5625rem（25px，右侧留 3px）', () => {
		const { container } = render(Toggle, { props: { on: true, onToggle: () => {}, label: '通知' } });
		const { thumb } = trackAndThumb(container);
		expect(thumb.style.left).toBe('1.5625rem');
	});

	it('compact：48×28 轨道 + on 滑块 left 1.4375rem（23px）', () => {
		const { container } = render(Toggle, { props: { on: true, onToggle: () => {}, label: '通知', compact: true } });
		const { track, thumb } = trackAndThumb(container);
		expect(track.style.width).toBe('3rem');
		expect(thumb.style.left).toBe('1.4375rem');
	});
});
