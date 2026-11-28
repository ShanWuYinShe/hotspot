import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/svelte';
import MessageBubble from './MessageBubble.svelte';

describe('MessageBubble 图片加载失败兜底', () => {
	it('图片 error 后显示可重试占位，点击后恢复 img', async () => {
		const { container, getByRole, queryByAltText } = render(MessageBubble, {
			text: '',
			imageUrl: 'https://example.com/missing.jpg',
			sent: false,
			time: '12:00'
		});
		const img = container.querySelector('img');
		expect(img).toBeTruthy();
		await fireEvent.error(img!);

		expect(getByRole('status').textContent).toContain('图片加载失败');
		expect(queryByAltText('图片消息')).toBeNull();

		// 点击重试：回到 img 分支（浏览器会重新发起请求）
		await fireEvent.click(getByRole('button', { name: '图片加载失败，点击重试' }));
		expect(container.querySelector('img')).toBeTruthy();
	});

	it('正常加载时不渲染失败占位', () => {
		const { container } = render(MessageBubble, {
			text: '',
			imageUrl: 'https://example.com/ok.jpg',
			sent: true,
			time: '12:00'
		});
		expect(container.querySelector('img')).toBeTruthy();
		expect(container.textContent).not.toContain('图片加载失败');
	});
});
