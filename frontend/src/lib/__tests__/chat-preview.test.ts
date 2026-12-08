// 会话列表摘要口径测试：非文本消息的类型占位 + 群聊发送者前缀（跨端唯一口径）。
import { describe, it, expect } from 'vitest';
import { groupChatPreview, privateChatPreview } from '../chat-preview';
import type { MessageBrief } from '@/api/types';

function brief(over: Partial<MessageBrief> = {}): MessageBrief {
	return {
		message_id: 'm1',
		type: 'text',
		content: '内容',
		share_code: null,
		sender: { user_id: 'u1', nickname: '野原', avatar_url: null },
		sent_at: '2026-12-07T01:00:00Z',
		...over
	};
}

describe('会话列表摘要', () => {
	it('私聊：文本消息显示内容', () => {
		expect(privateChatPreview(brief())).toBe('内容');
	});

	it('私聊：非文本消息显示类型占位（不再空白）', () => {
		expect(privateChatPreview(brief({ type: 'image', content: null }))).toBe('[图片]');
		expect(privateChatPreview(brief({ type: 'video', content: null }))).toBe('[视频]');
		expect(privateChatPreview(brief({ type: 'audio', content: null }))).toBe('[语音]');
		expect(privateChatPreview(brief({ type: 'file', content: null }))).toBe('[文件]');
		expect(privateChatPreview(brief({ type: 'share', content: null }))).toBe('[分享]');
	});

	it('私聊：无消息时提示开始聊天', () => {
		expect(privateChatPreview(null)).toBe('开始聊天');
	});

	it('群聊：带发送者前缀', () => {
		expect(groupChatPreview(brief())).toBe('野原：内容');
	});

	it('群聊：非文本消息同样带前缀与类型占位', () => {
		expect(groupChatPreview(brief({ type: 'image', content: null }))).toBe('野原：[图片]');
	});

	it('群聊：发送者昵称为空时退化为纯内容', () => {
		expect(
			groupChatPreview(brief({ sender: { user_id: 'u1', nickname: '  ', avatar_url: null } }))
		).toBe('内容');
	});

	it('群聊：无消息时提示群聊已创建', () => {
		expect(groupChatPreview(null)).toBe('群聊已创建');
	});
});
