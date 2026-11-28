import { MessageBrief, MessageType } from '../../../core/types/api';
import { ChatActionRulesInput } from './ChatMessageRules';

/**
 * 「正在输入」提示所需的最小消息面：定位成员展示名只用 senderId + senderName。
 * 视图模型经显式 extends 纳入（ArkTS 禁结构化类型，跨文件传参必须显式继承）。
 */
export interface TypingMessageSource {
  senderId: string;
  senderName: string;
}

/**
 * ChatMessageListUtils —— 聊天消息列表纯函数工具（去重/合并/时间格式化）。
 * 从 ChatPage 抽取：入参为消息展示模型，无状态、无 UI 依赖。
 */

/** 本地乐观消息去重时间窗（同内容签名在该窗口内视为重复） */
export const DUPLICATE_MESSAGE_TIME_WINDOW_MS: number = 1500;

/** 消息列表项最小字段集（页面 ChatMessage 接口 extends 本接口，规避结构化类型限制） */
export interface ChatMessageListItem extends ChatActionRulesInput {
  id: string;
  senderId: string;
  type: MessageType;
  sentAt: string;
  content: string;
  isSelf: boolean;
  isSystem: boolean;
  recalled?: boolean;
  pending?: boolean;
}

/** 引用回复预览的最大字符数（对齐 Web lib/chat-reply 与 Android ReplyPreviewRules）。 */
const REPLY_PREVIEW_MAX: number = 40;

/** 媒体消息在引用行里的占位文案（文本消息返回空串）。 */
export function replyMediaPlaceholder(type: MessageType): string {
  if (type === 'image') return '[图片]';
  if (type === 'video') return '[视频]';
  if (type === 'audio') return '[语音]';
  if (type === 'file') return '[文件]';
  if (type === 'share') return '[分享]';
  return '[消息]';
}

/** 服务端 reply_to（MessageBrief）→「昵称：预览」一行；无引用返回空串。 */
export function buildReplyLine(brief: MessageBrief | null | undefined): string {
  if (!brief) return '';
  const content: string = (brief.content ?? '').trim();
  let preview: string = '';
  if (content.length > 0) {
    preview = content.length > REPLY_PREVIEW_MAX ? content.substring(0, REPLY_PREVIEW_MAX) + '…' : content;
  } else {
    preview = replyMediaPlaceholder(brief.type);
  }
  const name: string = (brief.sender?.nickname ?? '').trim();
  return name.length > 0 ? `${name}：${preview}` : preview;
}

/** 引用目标撤回后的一行文案：保留「昵称：」前缀，预览替换为「消息已撤回」。 */
export function recalledQuoteLine(line: string): string {
  const text: string = line.trim();
  if (text.length === 0) return '消息已撤回';
  const idx: number = text.indexOf('：');
  return idx >= 0 ? text.substring(0, idx + 1) + '消息已撤回' : '消息已撤回';
}

/** 本地消息（乐观气泡/操作面板）→ 引用行；媒体消息用类型占位。 */
export function buildReplyLineFromMessage(senderName: string, type: MessageType, content: string): string {
  const raw: string = content.trim();
  const preview: string = raw.length > 0
    ? (raw.length > REPLY_PREVIEW_MAX ? raw.substring(0, REPLY_PREVIEW_MAX) + '…' : raw)
    : replyMediaPlaceholder(type);
  const name: string = senderName.trim();
  return name.length > 0 ? `${name}：${preview}` : preview;
}
/** 禁言解除时间展示（MM-DD HH:mm；无效时间戳原样返回） */
export function formatMutedUntil(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const pad = (n: number): string => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(month)}-${pad(day)} ${pad(hours)}:${pad(minutes)}`;
}

/** 消息时间行展示（HH:mm；无效时间戳返回空串） */
export function formatMessageTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

/** 本地日期 key（用于判断两条消息是否跨天，对齐前端 groupMessagesByDay） */
export function getLocalDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** 最后一条自己发送的消息 id（对齐前端 lastSentId 已读勾选） */
export function getLastSentMessageId(messages: ChatMessageListItem[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].isSelf) {
      return messages[i].id;
    }
  }
  return '';
}

/** 该索引消息是否需要展示日期分隔胶囊（与上一条不同日 / 首条） */
export function needsDateSeparator(messages: ChatMessageListItem[], index: number): boolean {
  if (index < 0 || index >= messages.length) return false;
  if (index === 0) return true;
  return getLocalDayKey(messages[index].sentAt) !== getLocalDayKey(messages[index - 1].sentAt);
}

export function buildMessageFingerprint(message: ChatMessageListItem): string {
  const sentAtMs = Date.parse(message.sentAt);
  const normalizedSentAt = Number.isNaN(sentAtMs) ? message.sentAt : String(sentAtMs);
  return `${message.senderId}|${message.type}|${normalizedSentAt}|${message.content}`;
}

export function buildMessageContentSignature(message: ChatMessageListItem): string {
  return `${message.senderId}|${message.type}|${message.content}`;
}

/** 去重：优先按 id 精确去重；无 id/新内容按指纹与「近期同内容」时间窗去重（泛型保元素静态类型） */
export function dedupeMessages<T extends ChatMessageListItem>(messages: T[]): T[] {
  const seenIds: Set<string> = new Set();
  const seenFingerprints: Set<string> = new Set();
  const recentContentSentAt: Map<string, number> = new Map();
  const uniqueMessages: T[] = [];

  messages.forEach((message: T) => {
    const normalizedId = message.id.trim();
    if (normalizedId.length > 0) {
      if (seenIds.has(normalizedId)) {
        return;
      }
      seenIds.add(normalizedId);
    }

    const fingerprint = buildMessageFingerprint(message);
    if (seenFingerprints.has(fingerprint)) {
      return;
    }

    const sentAtMs = Date.parse(message.sentAt);
    if (!Number.isNaN(sentAtMs)) {
      const contentSignature = buildMessageContentSignature(message);
      const previousSentAt = recentContentSentAt.get(contentSignature);
      if (previousSentAt !== undefined &&
        Math.abs(sentAtMs - previousSentAt) <= DUPLICATE_MESSAGE_TIME_WINDOW_MS) {
        return;
      }
      recentContentSentAt.set(contentSignature, sentAtMs);
    }
    seenFingerprints.add(fingerprint);
    uniqueMessages.push(message);
  });

  return uniqueMessages;
}

/** 按 id 定位并替换单条消息（返回新数组；id 不存在时原样返回） */
export function mapMessageById<T extends ChatMessageListItem>(messages: T[], id: string, transform: (m: T) => T): T[] {
  return messages.map((m: T): T => (m.id === id ? transform(m) : m));
}

/** 按 sentAt 升序合并两段消息（先整体去重再排序；id 为次序 tie-break） */
export function mergeMessagesById<T extends ChatMessageListItem>(currentMessages: T[], recentMessages: T[]): T[] {
  const mergedMessages = dedupeMessages(currentMessages.concat(recentMessages));
  mergedMessages.sort((a: ChatMessageListItem, b: ChatMessageListItem) => {
    const timeDiff = new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    return a.id.localeCompare(b.id);
  });
  return mergedMessages;
}
