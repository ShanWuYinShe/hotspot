import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/svelte';
import MessageBubble from './MessageBubble.svelte';

describe('MessageBubble 视频/语音加载失败兜底', () => {
	it('视频 error 后显示可重试占位，点击恢复 video', async () => {
		const { container, getByRole } = render(MessageBubble, {
			text: '',
			videoUrl: 'https://example.com/missing.mp4',
			sent: false,
			time: '12:00'
		});
		const video = container.querySelector('video');
		expect(video).toBeTruthy();
		await fireEvent.error(video!);

		const retry = getByRole('button', { name: '视频加载失败，点击重试' });
		expect(retry.textContent).toContain('视频加载失败');
		await fireEvent.click(retry);
		expect(container.querySelector('video')).toBeTruthy();
	});

	it('语音 error 后显示可重试占位，点击恢复 audio', async () => {
		const { container, getByRole } = render(MessageBubble, {
			text: '',
			audioUrl: 'https://example.com/missing.webm',
			sent: false,
			time: '12:00'
		});
		const audio = container.querySelector('audio');
		expect(audio).toBeTruthy();
		await fireEvent.error(audio!);

		const retry = getByRole('button', { name: '语音加载失败，点击重试' });
		expect(retry.textContent).toContain('语音加载失败');
		await fireEvent.click(retry);
		expect(container.querySelector('audio')).toBeTruthy();
	});

	it('正常媒体不渲染失败占位', () => {
		const { container } = render(MessageBubble, {
			text: '',
			videoUrl: 'https://example.com/ok.mp4',
			sent: true,
			time: '12:00'
		});
		expect(container.querySelector('video')).toBeTruthy();
		expect(container.textContent).not.toContain('视频加载失败');
	});
});
