// 会话列表摘要文案（私聊 / 群聊共用）：跨端唯一口径。
//
// 背景（2026-12-08 真机 + 代码核对）：
// - Android MessagesScreen.previewText / groupPreview：非文本消息显示类型占位
//   （[图片]/[视频]/[语音]/[文件]/[分享]/[系统消息]），群聊另带发送者前缀「昵称：」。
// - 鸿蒙 MessagePage.formatLastMessage：非文本消息显示类型占位（未知类型兜底 [消息]）。
// - Web（改前）：直接用 last_message.content —— 非文本消息 content 恒为 null
//   → 会话行摘要整行空白（web 与两端不一致且信息缺失）。
//
// 本模块把「类型占位 + 群聊发送者前缀」收敛成纯函数，三端同一套文案。

import type { MessageBrief } from '@/api/types';

/** 非文本消息的类型占位（与 Android 一致；鸿蒙未知类型兜底 [消息] 语义等价）。 */
function previewBody(last: MessageBrief): string {
	switch (last.type) {
		case 'image':
			return '[图片]';
		case 'video':
			return '[视频]';
		case 'audio':
			return '[语音]';
		case 'file':
			return '[文件]';
		case 'share':
			return '[分享]';
		case 'system':
			return last.content ?? '[系统消息]';
		default:
			return last.content ?? '';
	}
}

/** 私聊会话行摘要：无消息时提示开始聊天。 */
export function privateChatPreview(last: MessageBrief | null | undefined): string {
	if (!last) return '开始聊天';
	return previewBody(last);
}

/**
 * 群聊会话行摘要：带发送者前缀「昵称：内容」（Android 同口径）。
 * 发送者昵称为空时退化为纯内容。
 */
export function groupChatPreview(last: MessageBrief | null | undefined): string {
	if (!last) return '群聊已创建';
	const body = previewBody(last);
	const sender = last.sender?.nickname?.trim() ?? '';
	return sender ? `${sender}：${body}` : body;
}
