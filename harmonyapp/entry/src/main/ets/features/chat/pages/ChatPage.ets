/**
 * 聊天详情页面
 * 重构：使用 List 组件优化消息列表，支持自动滚动
 * 优化：集成消息历史缓存 (RDB)
 */
// 聊天发送钮属已登记例外 — 已在 harmonyapp/AGENTS.md 组件原语例外清单登记，手写 Button('发送') 保留因 ChatTheme/getChatVisualStyle 定制样式与 isSendInteractive 动态交互（需主题派生背景/禁用态/按压缩放），未收敛为 SystemButton({variant:'primary', pill:true})

import { GlobalStateManager, KEY_CURRENT_USER } from '../../../core/state/GlobalStateManager';
import { ApiClient } from '../../../core/api/ApiClient';
import { formatDateLabel } from '../../../core/utils/FormatUtil';
import { ChatDraftStore } from '../../../core/utils/ChatDraftStore';
import { WebSocketService } from '../../../core/network/WebSocketService';
import { ApiError } from '../../../core/network/ApiError';
import { MessageSyncManager } from '../../../core/state/MessageSyncManager';
import { AccountInfo, MessageType, PrivateMessageItem, GroupMessageItem, GroupMemberItem, SendPrivateMessageRequest, SendGroupMessageRequest, FetchPrivateMessagesRequest, FetchGroupMessagesRequest, MarkPrivateReadRequest, MarkGroupReadRequest, OpenUserDoorRequest, CreateReportRequest, MediaCategory, MessageSentResult, Reaction } from '../../../core/types/api';
import type {
  ServerEvent,
  PrivateMessageNewEvent,
  PrivateMessageEditedEvent,
  PrivateMessageRecalledEvent,
  GroupMessageNewEvent,
  GroupMessageEditedEvent,
  GroupMessageRecalledEvent,
  PrivateTypingEvent,
  GroupTypingEvent,
  ReactionAddedEvent,
  ReactionRemovedEvent,
  ReactionAddedPayload,
  ReactionRemovedPayload
} from '../../../core/types/WebSocketTypes';
import { PageNames } from '../../../constants/AppConstants';
import { Pressable } from '../../../components/Pressable';
import { SystemAvatar } from '../../../components/SystemAvatar';
import { ChatPageHeader } from '../../../components/ChatPageHeader';
import { ChatJumpToBottomButton } from '../../../components/ChatJumpToBottomButton';
import { ChatMessageItem, ChatMessageView } from '../components/ChatMessageItem';
import { DatePill } from '../components/DatePill';
import { canRecallMessage, canAdminRecallMessage, canEditMessage, hasMessageActions } from '../components/ChatMessageRules';
import { mapMessageById } from '../components/ChatMessageListUtils';
import { buildGroupTypingHint } from '../components/ChatTypingRules';
import { resolveStableBottomInset, isNearBottom as isMessageListNearBottom } from '../components/ChatViewportRules';
import { ChatMessageListItem, dedupeMessages, mergeMessagesById, buildMessageFingerprint, buildMessageContentSignature, buildReplyLine, buildReplyLineFromMessage, recalledQuoteLine, formatMessageTime, formatMutedUntil, getLocalDayKey, getLastSentMessageId, needsDateSeparator } from '../components/ChatMessageListUtils';
import type { ChatActionRulesInput } from '../components/ChatMessageRules';
import { ChatActionsSheet } from '../components/ChatActionsSheet';
import { MessageActionsSheet } from '../components/MessageActionsSheet';
import { ResponsiveContainer } from '../../../components/ResponsiveContainer';
import { SystemLoadingView } from '../../../components/SystemLoadingView';
import { EmptyState, LoadingMoreIndicator } from '../../../components/EmptyState';
import { SystemToast } from '../../../components/SystemToast';
import { SystemButton } from '../../../components/SystemButton';
import { SystemDialog } from '../../../components/SystemDialog';
import { DesignConstants, textLineHeight } from '../../../constants/DesignConstants';
import { ListEnd } from '../../../components/ListEnd';
import { AppIcon } from '../../../components/SystemIcon';
import { SoftDivider } from '../../../components/SoftDivider';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { MessageCacheService, MessageCacheItem } from '../../../core/database/MessageCacheService';
import { AuthAccountManager } from '../../../core/state/AuthAccountManager';
import { LoadingUtil } from '../../../core/utils/LoadingUtil';
import { BasicDataSource } from '../../../core/utils/BasicDataSource';
import { AppRouter, LoginRouteParam, GroupDetailRouteParam, ProfileRouteParam } from '../../../core/router/AppRouter';
import { SafeAreaUtils } from '../../../core/utils/SafeAreaUtils';
import { SystemUiController } from '../../../core/utils/SystemUiController';
import { KeyboardDismissManager } from '../../../core/utils/KeyboardDismissManager';
import { MediaUrlUtil } from '../../../core/utils/MediaUrlUtil';
import { MediaServiceManager } from '../../../core/media/MediaServiceManager';
import { common } from '@kit.AbilityKit';
import { picker } from '@kit.CoreFileKit';
import { curves } from '@kit.ArkUI';
import { KeyboardAvoidMode as UIContextKeyboardAvoidMode } from '@ohos.arkui.UIContext';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { AppThemeVisuals } from '../../../core/theme/AppThemeVisuals';
import { ChatThemeManager } from '../../../core/theme/ChatTheme';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';
import { LucideIcon } from '../../../components/LucideIcon';

const DOMAIN_NUMBER: number = 0xFF09;
const TAG: string = 'ChatPage';
const MESSAGE_CONTENT_MAX: number = 5000;
const TYPING_THROTTLE_MS: number = 3000;
const TYPING_INDICATOR_TTL_MS: number = 4500;
const RECONNECT_BACKFILL_THRESHOLD_MS: number = 10000;
const SEND_DUPLICATE_GUARD_WINDOW_MS: number = 1200;
const KEYBOARD_DISMISS_NAV_GUARD_MS: number = 260;
// 撤回时间窗（spec message_recall_window_seconds，默认 300s；服务端 10400 兜底，
const RECALLED_MESSAGE_TEXT: string = '消息已撤回';

// 统一消息接口用于UI展示（直接复用 ChatMessageView：extends 列表项最小集 + 共享扩展）
interface ChatMessage extends ChatMessageView {
}

/** 群聊 @ 提及候选（对齐前端 ChatInputBar 的 mentionCandidates） */
interface MentionCandidate {
  id: string;
  name: string;
}

interface ChatParams {
  chatId: string;
  chatType: 'private_chat' | 'group_chat';
  title: string;
  targetId?: string;
}

@Preview
@Component
export struct ChatPage {
  pathStack: NavPathStack = new NavPathStack();
  @StorageLink(KEY_CURRENT_USER) currentUser: AccountInfo | null = null;
  @StorageLink('safeAreaTop') safeAreaTop: number = 0;
  @StorageLink('safeAreaBottom') safeAreaBottom: number = 0;
  @StorageLink(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;
  
  @Watch('onMessagesChanged')
  @State messages: ChatMessage[] = [];
  @State private lastSentMessageId: string = '';
  private messagesDataSource: BasicDataSource<ChatMessage> = new BasicDataSource<ChatMessage>([]);

  private onMessagesChanged(): void {
    this.lastSentMessageId = getLastSentMessageId(this.messages);
  }
  @State inputText: string = '';
  /** 引用回复目标：id + 预览行「昵称：内容」；发送成功后清空。 */
  @State private replyTargetId: string = '';
  @State private replyTargetText: string = '';
  /** 引用跳转命中后的短暂高亮（1.6s 后清空，对齐 Web .chat-jump-flash / Android 高亮） */
  @State private highlightMessageId: string = '';
  // 引用跳转 10 页上限仍未命中：保留目标 id，弹窗询问是否继续加载（对齐 Web #470）。
  @State private jumpMoreVisible: boolean = false;
  @State private jumpMoreId: string = '';
  /** 引用跳转在飞守卫：自动补拉期间重复点击直接忽略。 */
  private jumpInFlight: boolean = false;

  // @ 提及（对齐前端 s2-08：输入 `@` 弹成员浮层，发送时透传 mentions）
  @State private mentionCandidates: MentionCandidate[] = [];
  @State private mentionOpen: boolean = false;
  @State private mentionQuery: string = '';
  @State isLoading: boolean = true;
  /** loadHistory 在飞标志：与 UI 的 isLoading 分离——isLoading 初始即为 true（首屏
   * 加载态），不能当在飞判据，否则首次进入直接 return、聊天永远卡在「加载消息…」
   * （ff9ee4fb 引入的回归，模拟器实测 10-18） */
  private loadHistoryInFlight: boolean = false;
  @State errorMessage: string = '';
  @State isSending: boolean = false;
  /** 相册图片上传中（选图 → presign → PUT → complete 期间禁用入口） */
  @State isUploadingImage: boolean = false;
  // 发送失败：输入栏上方内联错误条 + 重试（对齐 web ChatInputBar；失败不清空输入，
  // 重试直接重发当前输入，避免用户重敲长消息）
  @State private sendErrorText: string = '';
  @State isSendPressed: boolean = false;
  @State isInputFocused: boolean = false;
  // 输入栏动作折叠：默认只露「更多」+ 输入 + 发送，图片/文件收进展开面板（对齐 Web/Android）。
  @State private showInputActions: boolean = false;
  @State isOtherUserTyping: boolean = false;
  @State groupTypingUserIds: string[] = [];
  @State title: string = '聊天';
  @State hasMoreHistory: boolean = false;
  @State historyNextCursor: string = '';
  @State isLoadingMoreHistory: boolean = false;
  @State showConversationActionsSheet: boolean = false;
  @State showReportConfirm: boolean = false;
  @State reportSubmitting: boolean = false;
  @State targetAvatar: string = '';
  @State targetPresenceText: string = '';
  @State targetPresenceOnline: boolean = false;
  /** 群聊页头数据（对齐前端 GroupChatView：头像 + 副文本「N 位成员」） */
  @State groupAvatarUrl: string = '';
  @State groupMembersCount: number = 0;
  @State isGroupServerMuted: boolean = false;
  @State groupMutedUntil: string = '';
  /** 单条消息操作面板（编辑/撤回，对齐前端 MessageBubble ⋮ 菜单） */
  @State showMessageActionsSheet: boolean = false;
  @State actionMessage: ChatMessage | null = null;

  private chatId: string = '';
  private chatType: 'private_chat' | 'group_chat' = 'private_chat';
  private targetId?: string;
  private webSocketService = WebSocketService.getInstance();
  private messageCacheService = MessageCacheService.getInstance();
  private scroller: ListScroller = new ListScroller();
  private firstVisibleIndex: number = 0;
  private lastVisibleIndex: number = 0;
  /** 非近底部时累计的新消息数（0 = 只显示箭头） */
  @State newMessageCount: number = 0;
  /** 距底部较远（方案 A：末尾消息不可见）时显示回底按钮 */
  @State showJumpToBottom: boolean = false;
  @State private nearBottom: boolean = true;
  /** 上滑期间暂缓上报的已读消息 id，回底/贴底时补报 */
  private pendingReadId: string = '';
  private typingStopTimer: number = -1;
  private lastTypingSentAt: number = 0;
  private typingStateReported: boolean = false;
  private privateTypingResetTimer: number = -1;
  private groupTypingTimers: Map<string, number> = new Map();
  private wsHasConnectedOnce: boolean = false;
  private isReconnectReconcileInFlight: boolean = false;
  private scrollTimer: number = -1;
  private stableSafeAreaBottom: number = 0;
  private lastSendSignature: string = '';
  private lastSendAtMs: number = 0;
  private lastKeyboardDismissAtMs: number = 0;
  /** 当前用户在群聊中的角色（owner/admin 可撤回他人消息；私聊不使用） */
  private groupRole: string = 'member';

  aboutToAppear(): void {
    SystemUiController.syncWithCurrentTheme();

    this.stableSafeAreaBottom = Math.max(0, this.safeAreaBottom);
    this.applyKeyboardAvoidMode(UIContextKeyboardAvoidMode.RESIZE);
  }

  private getCurrentThemePalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  private getSurfaceBackground(): string {
    return this.getCurrentThemePalette().surfaceBackground;
  }

  private getSurfaceSubtle(): string {
    return this.getCurrentThemePalette().surfaceSubtle;
  }

  private getSurfaceBorder(): string {
    return this.getCurrentThemePalette().borderColor;
  }

  private getAccentBackground(): string {
    return this.getCurrentThemePalette().accentBackground;
  }

  private getChatTheme() {
    return ChatThemeManager.current();
  }

  private getChatVisualStyle() {
    return AppThemeVisuals.getChatVisualStyle(this.resolvedThemeId);
  }

  /** 底部安全区稳定性（键盘尖峰抑制）：规则实现在 ChatViewportRules */
  private getStableBottomInset(): number {
    const next = resolveStableBottomInset(this.safeAreaBottom, this.stableSafeAreaBottom);
    this.stableSafeAreaBottom = next;
    return next;
  }

  private getComposerBottomPadding(): number {
    const stableInset = this.getStableBottomInset();
    return SafeAreaUtils.resolveBottomPadding(stableInset, 0, DesignConstants.SPACING.SM);
  }

  /** 当前会话的草稿键：私聊按对端 user_id、群聊按 group_id（与 Web/Android 同语义，避免同 id 串档） */
  private draftKeyForChat(): string {
    if (this.chatType === 'group_chat') {
      return ChatDraftStore.key('group', this.chatId);
    }
    return ChatDraftStore.key('private', this.targetId ?? '');
  }

  /** 本地日期 key：用于判断两条消息是否跨天（对齐前端 groupMessagesByDay） */
  /** 该索引消息是否需要展示日期分隔胶囊（与上一条不同日 / 首条）——实现在 ChatMessageListUtils */
  private shouldShowDatePill(index: number): boolean {
    return needsDateSeparator(this.messages, index);
  }

  private dismissKeyboardOnOutsideTap(): void {
    // 「更多」面板展开时，点空白同样收起（与 Web 外点 / 返回键一致）
    if (this.showInputActions) {
      this.showInputActions = false;
    }
    if (!this.isInputFocused) {
      return;
    }
    KeyboardDismissManager.getInstance().dismiss();
    this.isInputFocused = false;
    this.lastKeyboardDismissAtMs = Date.now();
    this.stopTyping();
  }

  private handleBackNavigation(): boolean {
    // 「更多」面板展开时，返回键优先收起（对齐 Web 的 Esc/点空白收起）
    if (this.showInputActions) {
      this.showInputActions = false;
      return true;
    }
    if (this.isInputFocused) {
      this.dismissKeyboardOnOutsideTap();
      return true;
    }
    if (this.shouldConsumePostDismissNavigation()) {
      return true;
    }
    AppRouter.pop();
    return true;
  }

  private shouldConsumePostDismissNavigation(): boolean {
    if (this.lastKeyboardDismissAtMs <= 0) {
      return false;
    }
    return Date.now() - this.lastKeyboardDismissAtMs <= KEYBOARD_DISMISS_NAV_GUARD_MS;
  }

  private applyKeyboardAvoidMode(mode: UIContextKeyboardAvoidMode): void {
    try {
      this.getUIContext().setKeyboardAvoidMode(mode);
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, `设置键盘避让模式失败: ${JSON.stringify(error)}`);
    }
  }

  private onPrivateMessageNew = async (event: ServerEvent): Promise<void> => {
    if (event.type !== 'PrivateMessageNew') return;
    if (this.chatType !== 'private_chat') return;

    const payload = (event as PrivateMessageNewEvent).payload;
    const currentUserId = await AuthAccountManager.getCurrentUserId();
    const targetId = this.targetId;

    if (!currentUserId || !targetId) return;

    // PrivateMessageNewPayload uses sender (UserInfo)
    if (!payload.sender) return;
    const isRelevant = 
      (payload.sender.user_id === currentUserId && payload.target_user_id === targetId) ||
      (payload.sender.user_id === targetId && payload.target_user_id === currentUserId);
    
    if (!isRelevant) return;
    if (payload.sender.user_id === targetId) {
      this.resetPrivateTypingState();
    }

    const newMessage: ChatMessage = {
      id: payload.message_id,
      content: payload.media?.url || payload.content || (payload.type === 'image' ? '[图片]' : '[非文本消息]'),
      senderId: payload.sender.user_id,
      senderName: payload.sender.nickname ?? '',
      senderAvatar: payload.sender.avatar_url,
      type: payload.type as MessageType,
      sentAt: payload.sent_at,
      isSelf: payload.sender.user_id === currentUserId,
      isSystem: payload.type === 'system',
      replyToText: buildReplyLine(payload.reply_to),
      replyToId: payload.reply_to?.message_id ?? '',
      rawData: payload
    };
    this.handleNewMessage(newMessage);
  }

  private onGroupMessageNew = async (event: ServerEvent): Promise<void> => {
    if (event.type !== 'GroupMessageNew') return;
    if (this.chatType !== 'group_chat') return;

    const payload = (event as GroupMessageNewEvent).payload;
    if (payload.group_id !== this.chatId) return;
    if (!payload.sender) return;
    const senderId = payload.sender.user_id ?? '';
    if (senderId.length > 0) {
      this.clearGroupTypingTimer(senderId);
      this.groupTypingUserIds = this.groupTypingUserIds.filter((id: string) => id !== senderId);
    }

    const currentUserId = await AuthAccountManager.getCurrentUserId();
    const newMessage: ChatMessage = {
      id: payload.message_id,
      content: payload.media?.url || payload.content || (payload.type === 'image' ? '[图片]' : '[非文本消息]'),
      senderId: payload.sender.user_id ?? '',
      senderName: payload.sender.nickname ?? '',
      senderAvatar: payload.sender.avatar_url,
      type: payload.type as MessageType,
      sentAt: payload.sent_at,
      isSelf: payload.sender.user_id === currentUserId,
      isSystem: payload.type === 'system',
      replyToText: buildReplyLine(payload.reply_to),
      replyToId: payload.reply_to?.message_id ?? '',
      rawData: payload
    };
    this.handleNewMessage(newMessage);
  }

  private onPrivateTyping = (event: ServerEvent): void => {
    if (event.type !== 'PrivateTyping') return;
    if (this.chatType !== 'private_chat') return;

    const payload = (event as PrivateTypingEvent).payload;
    const targetId = this.targetId;
    if (!targetId) return;

    // 契约：payload 统一 actor: UserInfo，按 actor.user_id 匹配会话对端
    const actorUserId = payload.actor?.user_id ?? '';
    if (actorUserId !== targetId) return;

    if (payload.is_typing) {
      this.isOtherUserTyping = true;
      this.schedulePrivateTypingAutoClear();
      return;
    }
    this.resetPrivateTypingState();
  }

  private onGroupTyping = (event: ServerEvent): void => {
    if (event.type !== 'GroupTyping') return;
    if (this.chatType !== 'group_chat') return;

    const payload = (event as GroupTypingEvent).payload;
    if (payload.group_id !== this.chatId) return;
    const actorUserId = payload.actor?.user_id ?? '';
    if (actorUserId === (this.currentUser?.user_id ?? '')) return;

    if (payload.is_typing) {
      if (this.groupTypingUserIds.indexOf(actorUserId) === -1) {
        this.groupTypingUserIds = this.groupTypingUserIds.concat([actorUserId]);
      }
      this.scheduleGroupTypingAutoClear(actorUserId);
      return;
    }
    this.clearGroupTypingTimer(actorUserId);
    this.groupTypingUserIds = this.groupTypingUserIds.filter((id: string) => id !== actorUserId);
  }

  private onConnectionEstablished = (_event: ServerEvent): void => {
    if (!this.wsHasConnectedOnce) {
      this.wsHasConnectedOnce = true;
      return;
    }
    if (!this.shouldBackfillAfterReconnect()) {
      return;
    }
    this.reconcileRecentMessagesAfterReconnect();
  }

  private handleNewMessage(newMessage: ChatMessage) {
    const normalizedId = newMessage.id.trim();
    const newFingerprint = buildMessageFingerprint(newMessage);
    const duplicated = this.messages.some((item: ChatMessage) => {
      const itemId = item.id.trim();
      if (normalizedId.length > 0 && itemId === normalizedId) {
        return true;
      }
      return buildMessageFingerprint(item) === newFingerprint;
    });
    if (duplicated) {
      return;
    }

    // 乐观气泡确认：WS 回显与本地 pending 消息匹配（本人 + 同类型 + 同内容）时，
    // 用服务端消息替换 pending（保留真实 id），避免重复展示
    if (newMessage.isSelf) {
      const pendingIndex = this.messages.findIndex((m: ChatMessage) =>
        m.pending === true && m.content === newMessage.content && m.type === newMessage.type);
      if (pendingIndex >= 0) {
        this.messages[pendingIndex] = newMessage;
        // BasicDataSource 无 replaceData，用 setData 全量刷新
        this.messagesDataSource.setData(this.messages);
        this.scrollToBottom();
        this.messageCacheService.addMessage({
          id: newMessage.id,
          chatId: this.chatId,
          type: newMessage.type,
          senderId: newMessage.senderId,
          content: newMessage.content,
          sentAt: newMessage.sentAt,
          data: JSON.stringify(newMessage.rawData ?? null)
        });
        return;
      }
    }

    this.messages.push(newMessage);
    this.messagesDataSource.setData(this.messages);

    if (!newMessage.isSelf) {
      // 仅近底时自动滚动到底；上滑阅读期间只累加计数、暂缓 markRead
      if (this.nearBottom) {
        this.scrollToBottom();
        this.markAsRead(newMessage.id);
      } else {
        this.newMessageCount += 1;
        this.pendingReadId = newMessage.id;
        this.showJumpToBottom = true;
      }
    } else {
      // 自己的消息（含乐观气泡确认）总是滚动到底
      this.scrollToBottom();
    }

    this.messageCacheService.addMessage({
      id: newMessage.id,
      chatId: this.chatId,
      type: newMessage.type,
      senderId: newMessage.senderId,
      content: newMessage.content,
      sentAt: newMessage.sentAt,
      data: JSON.stringify(newMessage.rawData ?? null)
    });
  }

  aboutToDisappear() {
    this.newMessageCount = 0;
    this.showJumpToBottom = false;
    this.pendingReadId = '';
    this.applyKeyboardAvoidMode(UIContextKeyboardAvoidMode.OFFSET);
    this.isInputFocused = false;
    this.stopTyping();
    if (this.scrollTimer !== -1) {
      clearTimeout(this.scrollTimer);
      this.scrollTimer = -1;
    }
    MessageSyncManager.getInstance().leaveChat();
    if (this.chatType === 'private_chat' && this.targetId) {
      this.webSocketService.unsubscribeUsers([this.targetId]);
    }
    this.resetPrivateTypingState();
    this.resetGroupTypingState();
    this.unsubscribeFromEvents();
    if (this.chatType === 'group_chat' && this.chatId) {
      this.webSocketService.unsubscribeGroupChats([this.chatId]);
    }
  }

  private async loadHistory() {
    if (this.loadHistoryInFlight) return; // 在飞守卫：错误态重试按钮可与慢速首屏并发，避免双 setData + 双 scrollToBottom
    this.loadHistoryInFlight = true;
    this.isLoading = true;
    this.errorMessage = '';
    
    await this.loadFromCache();

    try {
      await LoadingUtil.withMinimumTime(async () => {
        let items: (PrivateMessageItem | GroupMessageItem)[] = [];
        let nextCursor: string | null = null;

        if (this.chatType === 'private_chat') {
          const targetUserId = this.targetId;
          if (!targetUserId) {
            throw new Error('target_user_id is required for private chat');
          }
          const response = await ApiClient.privateChatOpenTheDoor({ target_user_id: targetUserId });
          if (response.code === 0 && response.data) {
            items = response.data.recent_messages?.items ?? [];
            nextCursor = response.data.recent_messages?.next_cursor ?? null;
          }
        } else {
          const request: FetchGroupMessagesRequest = { group_id: this.chatId, pagination: { limit: 20 } };
          const response = await ApiClient.getGroupMessages(request);
          if (response.code === 0) {
            items = response.data?.items ?? [];
            nextCursor = response.data?.next_cursor ?? null;
          }

          // 获取群组详情中的 viewer_state，填充服务端禁言状态与角色（角色用于管理员撤回）
          try {
            const groupResp = await ApiClient.getGroupDetail({ group_id: this.chatId });
            if (groupResp.code === 0 && groupResp.data?.viewer_state) {
              this.isGroupServerMuted = groupResp.data.viewer_state.is_muted;
              this.groupMutedUntil = groupResp.data.viewer_state.muted_until ?? '';
              this.groupRole = groupResp.data.viewer_state.role;
            }
            // 群名/头像/成员数 → 页头（对齐前端 GroupChatView：副文本「N 位成员」，
            // 群名以详情接口为准，路由参数里的会话名可能滞后）
            if (groupResp.code === 0 && groupResp.data?.group) {
              const groupInfo = groupResp.data.group;
              if (groupInfo.name && groupInfo.name !== this.title) {
                this.title = groupInfo.name;
              }
              this.groupAvatarUrl = groupInfo.avatar_url ?? '';
              this.groupMembersCount = groupInfo.members_count ?? 0;
            }
            // @ 提及候选：群成员首屏（limit 100 = 分页上限）；失败静默——提及是增强，
            // 不应影响聊天主流程（对齐前端 GroupChatView 的 getGroupMembers 处理）
            try {
              const memResp = await ApiClient.getGroupMembers({
                group_id: this.chatId,
                pagination: { limit: 100 }
              });
              if (memResp.code === 0 && memResp.data?.items) {
                const currentUserId = await AuthAccountManager.getCurrentUserId();
                this.mentionCandidates = memResp.data.items
                  .filter((m: GroupMemberItem) => m.user.user_id !== currentUserId)
                  .map((m: GroupMemberItem) => {
                  const cand: MentionCandidate = {
                    id: m.user.user_id,
                    name: m.user.nickname && m.user.nickname.length > 0 ? m.user.nickname : m.user.user_id
                  };
                  return cand;
                });
              }
            } catch (e) {
              hilog.warn(DOMAIN_NUMBER, TAG, `加载群成员（提及候选）失败: ${JSON.stringify(e)}`);
            }
          } catch (e) {
            hilog.warn(DOMAIN_NUMBER, TAG, `加载群组禁言状态失败: ${JSON.stringify(e)}`);
          }
        }

        const currentUserId = await AuthAccountManager.getCurrentUserId();
        const convertedMessages = await Promise.all(items.reverse().map(item => this.convertMessage(item, currentUserId)));
        const newMessages = dedupeMessages(convertedMessages);
        this.messages = newMessages;
        this.messagesDataSource.setData(newMessages);
        this.markQuotedRecalls();
        this.hasMoreHistory = !!(nextCursor);
        this.historyNextCursor = nextCursor ?? '';
        
        this.updateCache(newMessages);
        this.scrollToBottom();
      });
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, `加载历史消息失败: ${error}`);
      if (this.messages.length === 0) {
        this.errorMessage = '加载消息失败';
      }
    } finally {
      this.loadHistoryInFlight = false;
      this.isLoading = false;
    }
  }

  private async loadMoreHistory(): Promise<void> {
    if (this.isLoadingMoreHistory || !this.hasMoreHistory) return;
    // 加载前记录锚点：首条可见 index（此时顶部无指示项，List index 与消息 index 一致）与当前条数
    const anchorIndex = this.firstVisibleIndex;
    this.isLoadingMoreHistory = true;
    try {
      let items: (PrivateMessageItem | GroupMessageItem)[] = [];
      let nextCursor: string | null = null;

      if (this.chatType === 'private_chat') {
        const targetUserId = this.targetId;
        if (!targetUserId) return;
        const request: FetchPrivateMessagesRequest = {
          target_user_id: targetUserId,
          pagination: { limit: 20, cursor: this.historyNextCursor }
        };
        const response = await ApiClient.getPrivateMessages(request);
        if (response.code === 0) {
          items = response.data?.items ?? [];
          nextCursor = response.data?.next_cursor ?? null;
        }
      } else {
        const request: FetchGroupMessagesRequest = {
          group_id: this.chatId,
          pagination: { limit: 20, cursor: this.historyNextCursor }
        };
        const response = await ApiClient.getGroupMessages(request);
        if (response.code === 0) {
          items = response.data?.items ?? [];
          nextCursor = response.data?.next_cursor ?? null;
        }
      }

      const currentUserId = await AuthAccountManager.getCurrentUserId();
      const olderMessages = await Promise.all(items.reverse().map(item => this.convertMessage(item, currentUserId)));
      // 合并基于 fetch 后的 this.messages 快照：fetch 期间 WS 新消息会追加到
      // 尾部，若用 fetch 前的 previousCount 计数会使 addedCount 多算、视口锚点
      // 错位跳变（修复：按合并前后差值取「顶部前插条数」）。
      const mergedMessages = dedupeMessages(olderMessages.concat(this.messages));
      const prependedCount = mergedMessages.length - this.messages.length;
      this.messages = mergedMessages;
      this.messagesDataSource.setData(mergedMessages);
      this.markQuotedRecalls();
      // spec：next_cursor 为 null 表示没有更多数据
      this.hasMoreHistory = !!(nextCursor);
      this.historyNextCursor = nextCursor ?? '';
      // setData 走 notifyDataReload 全量重建，按「旧首条可见 index + 前插条数」恢复视口锚点，避免跳变
      this.restoreHistoryAnchor(anchorIndex, prependedCount);
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, `加载更早消息失败: ${error}`);
    } finally {
      this.isLoadingMoreHistory = false;
    }
  }

  private async loadFromCache() {
    const cachedMessages = await this.messageCacheService.getCachedMessages(this.chatId);
    if (cachedMessages.length > 0) {
      const cachedMapped = await Promise.all(cachedMessages.reverse().map(async item => {
        const rawData = JSON.parse(item.data) as Object;
        return await this.convertMessage(rawData as PrivateMessageItem | GroupMessageItem);
      }));
      const messages = dedupeMessages(cachedMapped);
      this.messages = messages;
      this.messagesDataSource.setData(messages);
      this.scrollToBottom();
      hilog.info(DOMAIN_NUMBER, TAG, `Loaded ${messages.length} messages from cache`);
    }
  }

  private async updateCache(messages: ChatMessage[]): Promise<void> {
    const cacheItems: MessageCacheItem[] = messages.map(msg => {
      const cacheItem: MessageCacheItem = {
        id: msg.id,
        chatId: this.chatId,
        type: msg.type,
        senderId: msg.senderId,
        content: msg.content,
        sentAt: msg.sentAt,
        data: JSON.stringify(msg.rawData ?? null)
      };
      return cacheItem;
    });
    await this.messageCacheService.cacheMessages(this.chatId, cacheItems);
  }

  // currentUserId 允许批量调用方一次解析后透传（Preferences 读取 + JSON.parse
  // 索引较重，逐条 await 会在批量转换时放大成 N 次重复 IO）。
  private async convertMessage(item: PrivateMessageItem | GroupMessageItem, currentUserId?: string | null): Promise<ChatMessage> {
    const uid = currentUserId ?? await AuthAccountManager.getCurrentUserId();
    
    let senderId: string;
    let senderName: string;
    let senderAvatar: string | undefined;
    let isSelf: boolean;
    
    // Both PrivateMessageItem and GroupMessageItem use sender: UserInfo
    const msgItem = item as PrivateMessageItem | GroupMessageItem;
    if (msgItem.sender) {
      senderId = msgItem.sender.user_id ?? '';
      senderName = msgItem.sender.nickname ?? '';
      senderAvatar = msgItem.sender.avatar_url;
      isSelf = senderId === uid;
    } else {
      senderId = '';
      senderName = '';
      senderAvatar = undefined;
      isSelf = false;
    }
    
    const messageType: MessageType = item.type as MessageType;
    // 后端 null 时间可能序列化为空串；仅非空字符串才算已撤回（否则所有历史消息都会被显示成「消息已撤回」）
    const isRecalled = typeof item.recalled_at === 'string'
      ? item.recalled_at.length > 0
      : item.recalled_at !== null && item.recalled_at !== undefined;
    return {
      id: item.message_id,
      // 已撤回消息统一渲染占位文案（对齐前端：m.recalled_at ? '消息已撤回' : content）
      content: isRecalled ? RECALLED_MESSAGE_TEXT :
        (item.media?.url || item.content || (item.type === 'image' ? '[图片]' : '[非文本消息]')),
      senderId: senderId,
      senderName: senderName,
      senderAvatar: senderAvatar,
      type: messageType,
      sentAt: item.sent_at,
      isSelf: isSelf,
      isSystem: item.type === 'system',
      recalled: isRecalled,
      // 同上：空串不算已编辑（否则每条消息都显示「已编辑」）
      edited: typeof item.edited_at === 'string'
        ? item.edited_at.length > 0
        : item.edited_at !== null && item.edited_at !== undefined,
      // 消息表情反应（H-03）：服务端随消息下发 reactions，气泡据此渲染胶囊行
      reactions: item.reactions ?? [],
      // 语音/文件气泡需要文件名、大小与时长（图片/视频气泡只用到 content 里的 url）
      mediaFileName: item.media?.file_name ?? undefined,
      mediaFileSize: item.media?.file_size ?? undefined,
      mediaDuration: item.media?.duration ?? undefined,
      // 引用回复：服务端 reply_to（MessageBrief）→「昵称：预览」一行
      replyToText: buildReplyLine(item.reply_to),
      replyToId: item.reply_to?.message_id ?? '',
      rawData: item
    };
  }

  private shouldBackfillAfterReconnect(): boolean {
    const disconnectDurationMs = this.webSocketService.getLastDisconnectDurationMs();
    return disconnectDurationMs > RECONNECT_BACKFILL_THRESHOLD_MS;
  }

  private async reconcileRecentMessagesAfterReconnect(): Promise<void> {
    if (this.isReconnectReconcileInFlight || this.isLoading) {
      return;
    }
    this.isReconnectReconcileInFlight = true;
    try {
      let items: (PrivateMessageItem | GroupMessageItem)[] = [];
      if (this.chatType === 'private_chat') {
        const targetUserId = this.targetId;
        if (!targetUserId) {
          return;
        }
        const response = await ApiClient.getPrivateMessages({
          target_user_id: targetUserId,
          pagination: { limit: 20 }
        });
        if (response.code === 0) {
          items = response.data?.items ?? [];
        }
      } else {
        const response = await ApiClient.getGroupMessages({
          group_id: this.chatId,
          pagination: { limit: 20 }
        });
        if (response.code === 0) {
          items = response.data?.items ?? [];
        }
      }

      if (items.length === 0) {
        return;
      }
      const currentUserId = await AuthAccountManager.getCurrentUserId();
      const recentMessages = await Promise.all(items.reverse().map(item => this.convertMessage(item, currentUserId)));
      const mergedMessages = mergeMessagesById(this.messages, recentMessages);
      this.messages = mergedMessages;
      this.messagesDataSource.setData(mergedMessages);
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, `重连后消息回补失败: ${JSON.stringify(error)}`);
      SystemToast.show('部分消息可能未同步，下拉刷新', this.getUIContext());
    } finally {
      this.isReconnectReconcileInFlight = false;
    }
  }

  private subscribeToEvents() {
    this.webSocketService.on('PrivateMessageNew', this.onPrivateMessageNew);
    this.webSocketService.on('GroupMessageNew', this.onGroupMessageNew);
    this.webSocketService.on('PrivateMessageEdited', this.onPrivateMessageEdited);
    this.webSocketService.on('PrivateMessageRecalled', this.onPrivateMessageRecalled);
    this.webSocketService.on('GroupMessageEdited', this.onGroupMessageEdited);
    this.webSocketService.on('GroupMessageRecalled', this.onGroupMessageRecalled);
    this.webSocketService.on('PrivateTyping', this.onPrivateTyping);
    this.webSocketService.on('GroupTyping', this.onGroupTyping);
    this.webSocketService.on('ReactionAdded', this.onReactionAdded);
    this.webSocketService.on('ReactionRemoved', this.onReactionRemoved);
    this.webSocketService.on('ConnectionEstablished', this.onConnectionEstablished);
  }

  private unsubscribeFromEvents() {
    this.webSocketService.off('PrivateMessageNew', this.onPrivateMessageNew);
    this.webSocketService.off('GroupMessageNew', this.onGroupMessageNew);
    this.webSocketService.off('PrivateMessageEdited', this.onPrivateMessageEdited);
    this.webSocketService.off('PrivateMessageRecalled', this.onPrivateMessageRecalled);
    this.webSocketService.off('GroupMessageEdited', this.onGroupMessageEdited);
    this.webSocketService.off('GroupMessageRecalled', this.onGroupMessageRecalled);
    this.webSocketService.off('PrivateTyping', this.onPrivateTyping);
    this.webSocketService.off('GroupTyping', this.onGroupTyping);
    this.webSocketService.off('ReactionAdded', this.onReactionAdded);
    this.webSocketService.off('ReactionRemoved', this.onReactionRemoved);
    this.webSocketService.off('ConnectionEstablished', this.onConnectionEstablished);
  }

  // ==================== 消息表情反应（H-03） ====================

  private onReactionAdded = (event: ServerEvent): void => {
    if (event.type !== 'ReactionAdded') return;
    this.applyReactionEvent((event as ReactionAddedEvent).payload, true);
  };

  private onReactionRemoved = (event: ServerEvent): void => {
    if (event.type !== 'ReactionRemoved') return;
    this.applyReactionEvent((event as ReactionRemovedEvent).payload, false);
  };

  /** WS 反应事件只带 target/emoji/actor，不带计数：本地按增量合并。 */
  private applyReactionEvent(payload: ReactionAddedPayload | ReactionRemovedPayload, active: boolean): void {
    if (payload.target_type !== 'message' || !payload.target_id || !payload.emoji) return;
    const mine = payload.actor != null && payload.actor.user_id === this.currentUser?.user_id;
    this.messages = this.messages.map((m: ChatMessage) => {
      if (m.id !== payload.target_id) return m;
      return this.withReactionDelta(m, payload.emoji, active, mine);
    });
  }

  /** 切换消息表情反应：乐观更新 + 失败回滚（服务端同一消息只保留一个 emoji）。 */
  private async toggleMessageReaction(messageId: string, emoji: string, active: boolean): Promise<void> {
    const target = this.messages.find((m: ChatMessage) => m.id === messageId);
    if (!target) return;
    const before: Reaction[] = (target.reactions ?? []).concat();
    this.messages = this.messages.map((m: ChatMessage) => (m.id === messageId ? this.withMyReaction(m, emoji, active) : m));
    try {
      const res = await ApiClient.setMessageReaction(messageId, emoji, active);
      if (res.code !== 0) throw new Error(res.message || '操作失败');
    } catch (err) {
      this.messages = this.messages.map((m: ChatMessage) => (m.id === messageId ? this.withReactions(m, before) : m));
      SystemToast.showError(err instanceof Error ? err.message : '操作失败，请重试', this.getUIContext());
    }
  }

  private withReactions(msg: ChatMessage, reactions: Reaction[]): ChatMessage {
    const next: ChatMessage = {
      id: msg.id,
      senderId: msg.senderId,
      type: msg.type,
      sentAt: msg.sentAt,
      content: msg.content,
      isSelf: msg.isSelf,
      isSystem: msg.isSystem,
      recalled: msg.recalled,
      pending: msg.pending,
      edited: msg.edited,
      senderAvatar: msg.senderAvatar,
      senderName: msg.senderName,
      reactions: reactions,
      rawData: msg.rawData
    };
    return next;
  }

  private withReactionDelta(msg: ChatMessage, emoji: string, active: boolean, mine: boolean): ChatMessage {
    const reactions: Reaction[] = [];
    let found = false;
    for (const r of msg.reactions ?? []) {
      if (r.emoji !== emoji) {
        reactions.push(r);
        continue;
      }
      found = true;
      const count = active ? r.count + 1 : Math.max(0, r.count - 1);
      if (count > 0) {
        const nextMine = active ? (r.reacted_by_me || mine) : (mine ? false : r.reacted_by_me);
        reactions.push({ emoji: r.emoji, count: count, reacted_by_me: nextMine } as Reaction);
      }
    }
    if (active && !found) reactions.push({ emoji: emoji, count: 1, reacted_by_me: mine } as Reaction);
    return this.withReactions(msg, reactions);
  }

  private withMyReaction(msg: ChatMessage, emoji: string, active: boolean): ChatMessage {
    const reactions: Reaction[] = [];
    for (const r of msg.reactions ?? []) {
      const count = r.reacted_by_me ? Math.max(0, r.count - 1) : r.count;
      if (count > 0) reactions.push({ emoji: r.emoji, count: count, reacted_by_me: false } as Reaction);
    }
    if (active) {
      const existing = reactions.find((r: Reaction) => r.emoji === emoji);
      if (existing) {
        existing.count = existing.count + 1;
        existing.reacted_by_me = true;
      } else {
        reactions.push({ emoji: emoji, count: 1, reacted_by_me: true } as Reaction);
      }
    }
    return this.withReactions(msg, reactions);
  }

  private scrollToBottom() {
    if (this.scrollTimer !== -1) clearTimeout(this.scrollTimer);
    this.scrollTimer = setTimeout(() => {
      this.scrollTimer = -1;
      this.scroller.scrollEdge(Edge.Bottom);
      this.nearBottom = true;
      this.newMessageCount = 0;
      this.showJumpToBottom = false;
      const pending = this.pendingReadId;
      this.pendingReadId = '';
      if (pending.length > 0) {
        this.markAsRead(pending);
      }
    }, 100);
  }

  /** 是否贴底（末尾 3 条内视为贴底）：上翻读历史时收新消息不拽回底部 */
  /** 列表头部固定项数：无更多历史时的 ListEnd + 加载更多指示条（消息索引需扣除） */
  private listHeaderCount(): number {
    return (this.hasMoreHistory ? 0 : 1) + (this.isLoadingMoreHistory ? 1 : 0);
  }

  /** 是否接近底部：方案 A（List 无距底像素 API）——末尾一条消息可见即视为近底 */
  private isNearBottom(): boolean {
    if (this.messages.length === 0) return true;
    return this.lastVisibleIndex >= this.listHeaderCount() + this.messages.length - 1;
  }

  /** 滚动/新消息后刷新近底态、回底按钮与新消息计数（加载/分页期间索引抖动不更新） */
  private updateScrollState(): void {
    if (this.isLoading || this.isLoadingMoreHistory) return;
    const nextNearBottom = this.isNearBottom();
    this.nearBottom = nextNearBottom;
    this.showJumpToBottom = !nextNearBottom && this.messages.length > 0;
    if (nextNearBottom) {
      this.newMessageCount = 0;
      const pending = this.pendingReadId;
      this.pendingReadId = '';
      if (pending.length > 0) {
        this.markAsRead(pending);
      }
    }
  }

  /** 回底按钮点击：滚到底、清零计数/隐藏按钮、补报已读 */
  private jumpToBottom(): void {
    this.newMessageCount = 0;
    this.showJumpToBottom = false;
    this.nearBottom = true;
    this.scrollToBottom();
  }

  /** 加载更早历史后恢复视口锚点：等 reload 布局与顶部指示项移除完成后，定位到「旧 index + 新增条数」 */
  private restoreHistoryAnchor(anchorIndex: number, addedCount: number): void {
    if (addedCount <= 0) return;
    if (this.scrollTimer !== -1) clearTimeout(this.scrollTimer);
    this.scrollTimer = setTimeout(() => {
      this.scrollTimer = -1;
      this.scroller.scrollToIndex(anchorIndex + addedCount, false);
    }, 100);
  }



  private openConversationActions(): void {
    if (this.isInputFocused) {
      this.dismissKeyboardOnOutsideTap();
      return;
    }
    if (this.shouldConsumePostDismissNavigation()) {
      return;
    }

    if (this.chatType === 'group_chat') {
      const groupParam = new GroupDetailRouteParam();
      groupParam.groupId = this.chatId;
      AppRouter.push(PageNames.GROUP_DETAIL, groupParam);
      return;
    }

    this.showConversationActionsSheet = true;
  }

  /** 发送钮可交互条件（背景/字色/透明度/缩放/enabled 统一入口） */
  private isSendInteractive(): boolean {
    return !this.isSending && this.inputText.trim().length > 0 && !this.isGroupServerMuted;
  }

  /** 当前匹配的提及候选（最多 6 条，对齐前端 MENTION_MAX） */
  private filteredMentionCandidates(): MentionCandidate[] {
    const q: string = this.mentionQuery.toLowerCase();
    const out: MentionCandidate[] = [];
    for (const c of this.mentionCandidates) {
      if (c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)) {
        out.push(c);
        if (out.length >= 6) {
          break;
        }
      }
    }
    return out;
  }

  /** 输入变化时同步 `@查询` 状态（按整串尾部判定，与前端的光标兜底口径一致） */
  private syncMention(value: string): void {
    if (this.mentionCandidates.length === 0) {
      this.mentionOpen = false;
      return;
    }
    const m = /(?:^|\s)@([^\s@]*)$/.exec(value);
    if (m) {
      this.mentionQuery = m[1];
      this.mentionOpen = this.isInputFocused && this.filteredMentionCandidates().length > 0;
    } else {
      this.mentionQuery = '';
      this.mentionOpen = false;
    }
  }

  /** 选中成员：把尾部 `@查询` 替换为 `@昵称 `（对齐前端 applyMention） */
  private applyMention(name: string): void {
    this.inputText = this.inputText.replace(/(^|\s)@([^\s@]*)$/, `$1@${name} `);
    this.mentionQuery = '';
    this.mentionOpen = false;
  }

  /** 发送时把文本里仍存在的 @昵称 映射回 user_id（去重、上限 20，spec mentions 上限） */
  private collectMentions(text: string): string[] {
    const ids: string[] = [];
    for (const c of this.mentionCandidates) {
      if (text.includes(`@${c.name}`) && !ids.includes(c.id)) {
        ids.push(c.id);
      }
    }
    return ids.slice(0, 20);
  }

  @Builder
  mentionPanel() {
    Column() {
      ForEach(this.filteredMentionCandidates(), (c: MentionCandidate) => {
        Pressable({
          onPress: () => {
            this.applyMention(c.name);
          },
          hoverFill: this.getCurrentThemePalette().surfaceSubtle
        }) {
          Row({ space: DesignConstants.SPACING.SM }) {
            Text(c.name)
              .fontSize(DesignConstants.FONT.SIZE.MD)
              .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.MD))
              .fontColor(this.getCurrentThemePalette().textPrimary)
              .layoutWeight(1)
              .maxLines(1)
              .textOverflow({ overflow: TextOverflow.Ellipsis })
            Text(c.id)
              .fontSize(DesignConstants.FONT.SIZE.XS2)
              .fontColor(this.getCurrentThemePalette().textTertiary)
          }
          .width('100%')
          .padding({ left: DesignConstants.SPACING.MD, right: DesignConstants.SPACING.MD, top: DesignConstants.SPACING.SM, bottom: DesignConstants.SPACING.SM })
        }
      }, (c: MentionCandidate) => c.id)
    }
    .width('100%')
    .backgroundColor(this.getCurrentThemePalette().surfaceBackground)
    .borderRadius(DesignConstants.RADIUS.MD)
    .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getCurrentThemePalette().borderColor })
    .clip(true)
    .margin({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG, bottom: DesignConstants.SPACING.XS })
  }

  private retrySend(): void {
    if (this.isSending) {
      return;
    }
    this.sendErrorText = '';
    void this.sendMessage();
  }

  /** 回滚乐观气泡（发送失败时） */
  private removePendingMessage(pendingId: string): void {
    const index = this.messages.findIndex((m: ChatMessage) => m.id === pendingId);
    if (index < 0) {
      return;
    }
    this.messages.splice(index, 1);
    this.messagesDataSource.setData(this.messages);
  }

  /** 用服务端 message_id/sent_at 确认乐观气泡；无返回时保留 pending 等 WS 回显替换 */
  private confirmPendingMessage(pendingId: string, sentResult: MessageSentResult | null): void {
    if (!sentResult || !sentResult.message_id) {
      return;
    }
    const index = this.messages.findIndex((m: ChatMessage) => m.id === pendingId);
    if (index < 0) {
      // WS 回显已先到并替换了 pending，无需再处理
      return;
    }
    const confirmed = this.messages[index];
    confirmed.id = sentResult.message_id;
    if (sentResult.sent_at) {
      confirmed.sentAt = sentResult.sent_at;
    }
    confirmed.pending = false;
    this.messages[index] = confirmed;
    this.messagesDataSource.setData(this.messages);
  }

  private async sendMessage() {
    if (this.isSending) {
      return;
    }
    if (!this.currentUser) {
      SystemToast.showWarning('请先登录后再发送消息', this.getUIContext());
      const loginParams = new LoginRouteParam();
      loginParams.reason = 'action_required';
      loginParams.action = '发送消息';
      AppRouter.push(PageNames.LOGIN, loginParams);
      return;
    }

    const content = this.inputText.trim();
    if (!content) return;
    if (content.length > MESSAGE_CONTENT_MAX) {
      SystemToast.showError(`消息内容最多 ${MESSAGE_CONTENT_MAX} 字符`, this.getUIContext());
      return;
    }

    const sendSignature = `${this.chatType}|${this.chatId}|${this.targetId ?? ''}|${content}`;
    const nowMs = Date.now();
    if (this.lastSendSignature === sendSignature &&
      nowMs - this.lastSendAtMs <= SEND_DUPLICATE_GUARD_WINDOW_MS) {
      hilog.warn(DOMAIN_NUMBER, TAG, '检测到短时间重复发送，已拦截');
      return;
    }
    this.lastSendSignature = sendSignature;
    this.lastSendAtMs = nowMs;

    // 乐观气泡必须「先上屏再请求」：若等 API 成功后才 push，WS 回显可能先到
    // （本地后端尤其常见），此时 pending 尚不存在，回显被当新消息插入，随后
    // pending 再 push → 同一消息两条。改为先插 pending，成功用返回的
    // message_id/sent_at 确认，失败回滚。
    const pendingId = `pending-${Date.now()}`;
    const pendingMessage: ChatMessage = {
      id: pendingId,
      content: content,
      senderId: this.currentUser.user_id,
      senderName: this.currentUser.nickname ?? '',
      senderAvatar: this.currentUser.avatar_url ?? '',
      type: 'text',
      sentAt: new Date().toISOString(),
      isSelf: true,
      isSystem: false,
      // 乐观气泡直接显示引用行；发送成功后由服务端回包/WS 覆写
      replyToText: this.replyTargetId.length > 0 ? this.replyTargetText : '',
      replyToId: this.replyTargetId,
      pending: true
    };
    this.messages.push(pendingMessage);
    // dataSource 与 messages 可能是同一数组引用（历史加载后 setData 传入的就是 this.messages），
    // 再 addData 会把同一条消息二次追加；统一 setData 全量刷新
    this.messagesDataSource.setData(this.messages);
    this.scrollToBottom();

    this.isSending = true;
    this.sendErrorText = '';
    let sentResult: MessageSentResult | null = null;
    try {
      if (this.chatType === 'private_chat') {
        const targetUserId = this.targetId;
        if (!targetUserId) {
          SystemToast.showError('无法获取目标用户ID', this.getUIContext());
          this.removePendingMessage(pendingId);
          return;
        }
        const request: SendPrivateMessageRequest = {
          target_user_id: targetUserId,
          type: 'text',
          content: content
        };
        if (this.replyTargetId.length > 0) {
          request.reply_to_message_id = this.replyTargetId;
        }
        const response = await ApiClient.sendPrivateMessage(request);
        sentResult = response.data ?? null;
      } else {
        // @ 提及：文本里仍存在的 @昵称 映射回 user_id（对齐前端与 spec
        // api_spec_chat.md:135 —— 仅非空时下发 mentions）
        const mentions: string[] = this.collectMentions(content);
        const request: SendGroupMessageRequest = {
          group_id: this.chatId,
          type: 'text',
          content: content
        };
        if (this.replyTargetId.length > 0) {
          request.reply_to_message_id = this.replyTargetId;
        }
        if (mentions.length > 0) {
          request.mentions = mentions;
        }
        const response = await ApiClient.sendGroupMessage(request);
        sentResult = response.data ?? null;
      }

      // 用服务端 message_id/sent_at 确认 pending：WS 回显后续按 id 去重；
      // 即使 WS 未回显也不会一直停在 pending 态。
      this.confirmPendingMessage(pendingId, sentResult);
      this.inputText = '';
      this.replyTargetId = '';
      this.replyTargetText = '';
      // 发送成功：丢弃该会话草稿（与 Web/Android 同语义）
      ChatDraftStore.remove(this.draftKeyForChat());
    } catch (error) {
      this.lastSendSignature = '';
      this.lastSendAtMs = 0;
      // 契约 errors.md：send 返回 10200 时 data = { forbidden_reason: ForbiddenReason }（blocked_by_user/privacy_setting/stranger_quota_exceeded）
      const reason = ApiError.forbiddenReasonOf(error as Object);
      let failMessage = '发送失败';
      if (reason === 'blocked_by_user') {
        failMessage = '你已被对方拉黑';
      } else if (reason === 'privacy_setting') {
        failMessage = '对方隐私设置不允许发送消息';
      } else if (reason === 'stranger_quota_exceeded') {
        failMessage = '今日陌生人消息额度已用完';
      }
      this.sendErrorText = failMessage;
    } finally {
      this.stopTyping();
      this.isSending = false;
    }
  }

  /**
   * 相册选图 → 上传 chat_image → 发送图片消息。
   * 说明：图片消息是 app 端功能（Web 私聊/群聊输入栏无图片入口，仅能展示），
   * 鸿蒙此前无入口导致「有图片气泡却发不出图」；这里补齐与 Android 对等的发送能力。
   */
  private async pickAndSendImage(): Promise<void> {
    if (this.isSending || this.isUploadingImage) {
      return;
    }
    if (!this.currentUser) {
      SystemToast.showWarning('请先登录后再发送消息', this.getUIContext());
      const loginParams = new LoginRouteParam();
      loginParams.reason = 'action_required';
      loginParams.action = '发送图片';
      AppRouter.push(PageNames.LOGIN, loginParams);
      return;
    }
    if (this.isGroupServerMuted) {
      return;
    }
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    if (!context) {
      return;
    }
    let selected: string[] = [];
    try {
      // 与 Android/Web 对齐：同一入口可选图片或视频（chat_image / chat_video）
      selected = await MediaServiceManager.selectMedia(context, 1);
    } catch (error) {
      // 取消选图也走 catch：静默返回，不打扰用户
      return;
    }
    if (!selected || selected.length === 0) {
      return;
    }
    this.isUploadingImage = true;
    this.sendErrorText = '';
    try {
      const uri = selected[0];
      const isVideo = /\.(mp4|mov|m4v|webm|mkv)$/i.test(uri);
      const media = await ApiClient.uploadFile(context, uri, isVideo ? 'chat_video' : 'chat_image');
      await this.sendMediaMessage(media.file_id, isVideo ? 'video' : 'image');
    } catch (error) {
      this.sendErrorText = '媒体发送失败，请重试';
      SystemToast.showWarning('媒体发送失败，请重试', this.getUIContext());
    } finally {
      this.isUploadingImage = false;
    }
  }


  /**
   * 系统文件选择器 → 上传 chat_file → 发送 type=file。
   * 黑名单约束由服务端校验（spec media.md chat_file 安全约束），端上只做 100MB 契约上限提示。
   */
  private async pickAndSendFile(): Promise<void> {
    if (this.isSending || this.isUploadingImage) {
      return;
    }
    if (!this.currentUser) {
      SystemToast.showWarning('请先登录后再发送消息', this.getUIContext());
      return;
    }
    if (this.isGroupServerMuted) {
      return;
    }
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    if (!context) {
      return;
    }
    let uris: string[] = [];
    try {
      const documentPicker = new picker.DocumentViewPicker(context);
      uris = await documentPicker.select({ maxSelectNumber: 1 });
    } catch (error) {
      // 取消选择也走 catch：静默返回
      return;
    }
    if (!uris || uris.length === 0) {
      return;
    }
    this.isUploadingImage = true;
    this.sendErrorText = '';
    try {
      const media = await ApiClient.uploadFile(context, uris[0], 'chat_file');
      await this.sendMediaMessage(media.file_id, 'file');
    } catch (error) {
      this.sendErrorText = '文件发送失败，请重试';
      SystemToast.showWarning('文件发送失败，请重试', this.getUIContext());
    } finally {
      this.isUploadingImage = false;
    }
  }

  /** 发送媒体消息（图片/视频/文件，file_id 已在 complete_upload 完成后拿到）；成功后拉历史拿 media.url 渲染气泡 */
  private async sendMediaMessage(fileId: string, kind: 'image' | 'video' | 'file'): Promise<void> {
    this.isSending = true;
    this.sendErrorText = '';
    try {
      if (this.chatType === 'private_chat') {
        const targetUserId = this.targetId;
        if (!targetUserId) {
          throw new Error('无法获取目标用户ID');
        }
        const request: SendPrivateMessageRequest = {
          target_user_id: targetUserId,
          type: kind,
          file_id: fileId
        };
        const response = await ApiClient.sendPrivateMessage(request);
        if (response.code !== 0) {
          throw new Error(response.message || (kind === 'video' ? '发送视频失败' : kind === 'file' ? '发送文件失败' : '发送图片失败'));
        }
      } else {
        const request: SendGroupMessageRequest = {
          group_id: this.chatId,
          type: kind,
          file_id: fileId
        };
        const response = await ApiClient.sendGroupMessage(request);
        if (response.code !== 0) {
          throw new Error(response.message || (kind === 'video' ? '发送视频失败' : kind === 'file' ? '发送文件失败' : '发送图片失败'));
        }
      }
      // 图片气泡渲染依赖服务端 media.url（WS 回显可能未及时到），主动刷新一次历史
      await this.loadHistory();
      this.scrollToBottom();
    } finally {
      this.isSending = false;
    }
  }

  private handleTypingInput(value: string): void {
    const isTyping = value.trim().length > 0;
    if (!isTyping) {
      this.stopTyping();
      return;
    }

    const now = Date.now();
    if (now - this.lastTypingSentAt >= TYPING_THROTTLE_MS) {
      this.sendTypingState(true);
      this.lastTypingSentAt = now;
    }

    // 防抖：停止输入 3 秒后自动发送 is_typing=false
    if (this.typingStopTimer !== -1) {
      clearTimeout(this.typingStopTimer);
      this.typingStopTimer = -1;
    }
    this.typingStopTimer = setTimeout(() => {
      this.stopTyping();
    }, TYPING_THROTTLE_MS);
  }

  private sendTypingState(isTyping: boolean): void {
    if (this.typingStateReported === isTyping) {
      return;
    }
    if (this.chatType === 'private_chat' && this.targetId) {
      this.webSocketService.sendPrivateTyping(this.targetId, isTyping);
      this.typingStateReported = isTyping;
      return;
    }
    if (this.chatType === 'group_chat' && this.chatId) {
      this.webSocketService.sendGroupTyping(this.chatId, isTyping);
      this.typingStateReported = isTyping;
      return;
    }
    if (!isTyping) {
      this.typingStateReported = false;
    }
  }

  private stopTyping(): void {
    if (this.typingStopTimer !== -1) {
      clearTimeout(this.typingStopTimer);
      this.typingStopTimer = -1;
    }
    this.sendTypingState(false);
    this.lastTypingSentAt = 0;
  }

  private schedulePrivateTypingAutoClear(): void {
    if (this.privateTypingResetTimer !== -1) {
      clearTimeout(this.privateTypingResetTimer);
      this.privateTypingResetTimer = -1;
    }
    this.privateTypingResetTimer = setTimeout(() => {
      this.privateTypingResetTimer = -1;
      this.isOtherUserTyping = false;
    }, TYPING_INDICATOR_TTL_MS);
  }

  private resetPrivateTypingState(): void {
    if (this.privateTypingResetTimer !== -1) {
      clearTimeout(this.privateTypingResetTimer);
      this.privateTypingResetTimer = -1;
    }
    this.isOtherUserTyping = false;
  }

  private clearGroupTypingTimer(userId: string): void {
    const timer = this.groupTypingTimers.get(userId);
    if (timer === undefined) {
      return;
    }
    clearTimeout(timer);
    this.groupTypingTimers.delete(userId);
  }

  private scheduleGroupTypingAutoClear(userId: string): void {
    this.clearGroupTypingTimer(userId);
    const timer = setTimeout(() => {
      this.groupTypingTimers.delete(userId);
      this.groupTypingUserIds = this.groupTypingUserIds.filter((id: string) => id !== userId);
    }, TYPING_INDICATOR_TTL_MS);
    this.groupTypingTimers.set(userId, timer);
  }

  private resetGroupTypingState(): void {
    this.groupTypingTimers.forEach((timer: number, _userId: string) => {
      clearTimeout(timer);
    });
    this.groupTypingTimers.clear();
    this.groupTypingUserIds = [];
  }

  /** 群聊「正在输入」提示：规则实现在 ChatTypingRules（纯函数，入参为成员列表与消息列表） */
  private groupTypingHintText(): string {
    return buildGroupTypingHint(this.groupTypingUserIds, this.messages);
  }

  private markAsRead(upToMessageId: string): void {
    if (!upToMessageId) return;

    (async () => {
      try {
        if (this.chatType === 'private_chat') {
          const targetUserId = this.targetId;
          if (!targetUserId) return;
          const request: MarkPrivateReadRequest = { scope: "session", target_user_id: targetUserId, up_to_message_id: upToMessageId };
          await ApiClient.markPrivateMessagesRead(request);
        } else {
          const request: MarkGroupReadRequest = { scope: "group", group_id: this.chatId, up_to_message_id: upToMessageId };
          await ApiClient.markGroupMessagesRead(request);
        }
        GlobalStateManager.getInstance().notifyMessageSync();
      } catch (e) {
        // 已读上报 best-effort：失败不阻塞用户，但留痕便于排障（角标不清零类反馈）
        hilog.warn(DOMAIN_NUMBER, TAG, `已读上报失败: ${JSON.stringify(e)}`);
      }
    })();
  }

  /** 从 onReady 参数初始化后，异步加载聊天数据 */
  private async initChatData(): Promise<void> {
    this.newMessageCount = 0;
    this.showJumpToBottom = false;
    this.nearBottom = true;
    this.pendingReadId = '';
    // 通知 MessageSyncManager 当前正在查看此会话，避免重复刷新消息列表
    const activeChatId = this.chatType === 'private_chat' ? (this.targetId ?? this.chatId) : this.chatId;
    MessageSyncManager.getInstance().enterChat(activeChatId);

    await this.loadHistory();
    this.subscribeToEvents();
    this.wsHasConnectedOnce = this.webSocketService.isConnected();

    // spec: PrivateTyping 依赖 user 订阅
    if (this.chatType === 'private_chat' && this.targetId) {
      this.webSocketService.subscribeUsers([this.targetId]);
    }

    // spec: GroupMessageNew 需要先订阅对应群聊才能收到推送
    if (this.chatType === 'group_chat' && this.chatId) {
      this.webSocketService.subscribeGroupChats([this.chatId]);
    }

    const last = this.messages.length > 0 ? this.messages[this.messages.length - 1] : undefined;
    if (last) {
      this.markAsRead(last.id);
    }

    if (this.chatType === 'private_chat' && this.targetId) {
      this.loadTargetProfile();
    }
  }

  private async loadTargetProfile(): Promise<void> {
    if (!this.targetId) return;
    try {
      const resp = await ApiClient.getUserProfile({ user_id: this.targetId } as OpenUserDoorRequest);
      if (resp.code === 0 && resp.data) {
        this.targetAvatar = resp.data.user.user.avatar_url ?? '';
      }
    } catch (e) {
      hilog.warn(DOMAIN_NUMBER, TAG, `加载目标用户头像失败: ${e}`);
    }
  }

  build() {
    NavDestination() {
    Stack() {
    ResponsiveContainer({ fill: true }) {
    Column() {
      // 头部 —— 统一走 ChatPageHeader（浮动卡片 + 返回 + 头像 + 标题 + 信息操作；
      // 群聊对齐前端 GroupChatView：群头像圆角方 + 「N 位成员」副文本 + 头部点击进群详情）
      ChatPageHeader({
        title: this.title,
        showAvatar: this.chatType === 'private_chat',
        targetAvatar: this.targetAvatar ?? '',
        presenceText: this.chatType === 'private_chat' ? this.targetPresenceText : '',
        presenceOnline: this.targetPresenceOnline,
        isGroup: this.chatType === 'group_chat',
        groupAvatar: this.groupAvatarUrl,
        membersCount: this.groupMembersCount,
        typingHint: this.groupTypingHintText(),
        // web 私聊/群聊头部均无右侧动作钮（群操作走头像入口）
        showTrailing: false,
        onBack: () => this.handleBackNavigation(),
        onTrailingAction: () => this.openConversationActions(),
        // 私聊头像 + 标题 = 对方资料入口（对齐前端 ChatView avatar-entry）
        onOpenProfile: () => {
          if (!this.targetId) {
            return;
          }
          const profileParam = new ProfileRouteParam();
          profileParam.userId = this.targetId;
          AppRouter.push(PageNames.PROFILE, profileParam);
        },
        onOpenGroupDetail: () => {
          const groupParam = new GroupDetailRouteParam();
          groupParam.groupId = this.chatId;
          AppRouter.push(PageNames.GROUP_DETAIL, groupParam);
        }
      })

      if (this.isLoading) {
        SystemLoadingView({ message: '加载消息…' })
          .layoutWeight(1)
          .onTouch((event: TouchEvent) => {
            if (event.type === TouchType.Down) {
              this.dismissKeyboardOnOutsideTap();
            }
          })
          .transition(
            TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
              .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
          )
      } else if (this.messages.length === 0 && this.errorMessage) {
        EmptyState({
          bare: true,
          icon: AppIcon.WARNING,
          message: this.errorMessage,
          actionLabel: '重试',
          fillMode: true,
          onAction: () => { this.loadHistory(); }
        })
          .layoutWeight(1)
          .onTouch((event: TouchEvent) => {
            if (event.type === TouchType.Down) {
              this.dismissKeyboardOnOutsideTap();
            }
          })
          .transition(
            TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
              .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
          )
      } else if (this.messages.length === 0) {
        EmptyState({
          bare: true,
          icon: AppIcon.MESSAGE,
          title: '暂无消息',
          message: '发送一条消息开始聊天吧',
          fillMode: true
        })
          .layoutWeight(1)
          .onTouch((event: TouchEvent) => {
            if (event.type === TouchType.Down) {
              this.dismissKeyboardOnOutsideTap();
            }
          })
      } else {
      List({ scroller: this.scroller, initialIndex: this.messages.length - 1 + (this.hasMoreHistory ? 0 : 1) }) {
        // 列表头部：没有更早历史时展示（语义=顶端收尾，原误置列表尾部）
        if (!this.hasMoreHistory) {
          ListItem() {
                        ListEnd()
          }
        }
        // 顶部加载更多历史指示器（向上分页）
        // 复用 LoadingMoreIndicator 原语（它本就是「加载中 + 文案」的居中胶囊），
        // 此前是逐字重写：Row + LoadingProgress + Text + 居中 + padding MD，
        // 与向下分页的实现不一致（同角色两种写法）。
        if (this.isLoadingMoreHistory) {
          ListItem() {
            LoadingMoreIndicator({ message: '加载更早消息…' })
          }
        }
            LazyForEach(this.messagesDataSource, (msg: ChatMessage, index: number) => {
              ListItem() {
                Column() {
                  if (this.shouldShowDatePill(index)) {
                    this.buildDatePill(formatDateLabel(msg.sentAt))
                  }
                  ChatMessageItem({
                    msg: msg,
                    isGroupChat: this.chatType === 'group_chat',
                    isLastSent: msg.isSelf && msg.id === this.lastSentMessageId,
                    timeText: formatMessageTime(msg.sentAt),
                    hasActions: hasMessageActions(msg, this.isAdminRecallContext()),
                    onToggleReaction: (emoji: string, active: boolean) => { void this.toggleMessageReaction(msg.id, emoji, active); },
                    onMessageClick: (view: ChatMessageView) => { this.openMessageActions(view); },
                    onJumpToReply: (messageId: string) => { void this.jumpToQuotedMessage(messageId); },
                    palette: this.getCurrentThemePalette(),
                    chatTheme: this.getChatTheme()
                  })
                }
                .width('100%')
                // 引用跳转命中：短暂 accent 描边（对齐 Web .chat-jump-flash）
                .border({
                  width: msg.id === this.highlightMessageId ? DesignConstants.BORDER_WIDTH.STRONG : 0,
                  color: this.getCurrentThemePalette().accentBackground,
                  radius: DesignConstants.SHAPE.BUTTON
                })
              }
            }, (msg: ChatMessage) => `${msg.id}_${msg.content}_${msg.edited ? 1 : 0}_${msg.recalled ? 1 : 0}_${msg.pending ? 1 : 0}_${(msg.reactions ?? []).map((r: Reaction) => `${r.emoji}${r.count}${r.reacted_by_me ? 1 : 0}`).join('')}`)

      }
      .scrollBar(BarState.Off)
      .width('100%')
      .layoutWeight(1)
      .cachedCount(8)
      .padding({
        left: DesignConstants.SPACING.LG,
        right: DesignConstants.SPACING.LG,
        top: DesignConstants.SPACING.MD,
        bottom: DesignConstants.SPACING.MD
      })
      .backgroundColor(this.getChatTheme().listBackground)
      .borderRadius(this.getChatVisualStyle().listRadius)
      .onScrollIndex((start: number, end: number) => {
        this.firstVisibleIndex = start;
        this.lastVisibleIndex = end;
        // 当滚动到列表顶部附近时加载更早的消息
        if (start <= 1 && this.hasMoreHistory && !this.isLoadingMoreHistory) {
          this.loadMoreHistory();
        }
        this.updateScrollState();
      })
      .onTouch((event: TouchEvent) => {
        if (event.type === TouchType.Down) {
          this.dismissKeyboardOnOutsideTap();
        }
      })
      .transition(
        TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
          .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
      )
      }

      if (this.chatType === 'private_chat' && this.isOtherUserTyping) {
        Row() {
          Text('对方正在输入…')
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontColor(this.getCurrentThemePalette().textSecondary)
        }
        .width('100%')
        .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG, top: DesignConstants.SPACING.XS })
        .onTouch((event: TouchEvent) => {
          if (event.type === TouchType.Down) {
            this.dismissKeyboardOnOutsideTap();
          }
        })
      }
      if (this.chatType === 'group_chat' && this.groupTypingUserIds.length > 0) {
        Row() {
          Text(this.groupTypingHintText())
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontColor(this.getCurrentThemePalette().textSecondary)
        }
        .width('100%')
        .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG, top: DesignConstants.SPACING.XS })
        .onTouch((event: TouchEvent) => {
          if (event.type === TouchType.Down) {
            this.dismissKeyboardOnOutsideTap();
          }
        })
      }

      // 服务端禁言横幅
      if (this.isGroupServerMuted) {
        Row({ space: DesignConstants.SPACING.XS }) {
          LucideIcon({
              icon: AppIcon.WARNING,
              iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
              color: this.getCurrentThemePalette().error
            })
          Text(this.groupMutedUntil ? `你已被禁言，解除时间：${formatMutedUntil(this.groupMutedUntil)}` : '你已被禁言')
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontColor(this.getCurrentThemePalette().error)
        }
        .width('100%')
        .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG, top: DesignConstants.SPACING.XS, bottom: DesignConstants.SPACING.XS })
        .justifyContent(FlexAlign.Center)
      }

      // 发送失败：输入栏上方内联错误条 + 重试（失败不清空输入，重试重发当前文本）
      if (this.sendErrorText.length > 0) {
        Row({ space: DesignConstants.SPACING.XS }) {
          LucideIcon({
            icon: AppIcon.WARNING,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
            color: this.getCurrentThemePalette().error
          })
          Text(this.sendErrorText)
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontColor(this.getCurrentThemePalette().error)
            .layoutWeight(1)
          SystemButton({
            label: '重试',
            variant: 'ghost',
            buttonSize: 'small',
            disabled: this.isSending,
            onPress: () => { this.retrySend(); }
          })
        }
        .width('100%')
        .padding({
          left: DesignConstants.SPACING.LG,
          right: DesignConstants.SPACING.LG,
          top: DesignConstants.SPACING.XS,
          bottom: DesignConstants.SPACING.XS
        })
        .alignItems(VerticalAlign.Center)
      }

      // @ 提及浮层（对齐前端 ChatInputBar：输入 `@` 触发，选中插入 `@昵称 `）
      if (this.mentionOpen) {
        this.mentionPanel()
      }

      // 引用回复条：显示「回复 昵称：预览」+ 取消（发送成功后自动清空，对齐 Web/Android）
      if (this.replyTargetId.length > 0) {
        Row({ space: DesignConstants.SPACING.SM }) {
          Text(`回复 ${this.replyTargetText}`)
            .layoutWeight(1)
            .fontSize(DesignConstants.FONT.SIZE.XS)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
            .fontColor(this.getCurrentThemePalette().textSecondary)
          SystemButton({
            label: '取消回复',
            variant: 'ghost',
            buttonSize: 'small',
            onPress: () => {
              this.replyTargetId = '';
              this.replyTargetText = '';
            }
          })
        }
        .width('100%')
        .padding({
          left: DesignConstants.SPACING.LG,
          right: DesignConstants.SPACING.LG,
          bottom: DesignConstants.SPACING.XS
        })
        .alignItems(VerticalAlign.Center)
      }

      // 输入栏动作折叠：图片/文件收进「更多」面板，点选后自动收起（对齐 Web/Android 输入栏）
      if (this.showInputActions) {
        Row({ space: DesignConstants.SPACING.SM }) {
          Button() {
            Row({ space: DesignConstants.SPACING.XS }) {
              LucideIcon({
                icon: AppIcon.PHOTO,
                iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
                color: this.getCurrentThemePalette().textSecondary
              })
              Text('图片 / 视频')
                .fontSize(DesignConstants.FONT.SIZE.XS)
                .fontColor(this.getCurrentThemePalette().textPrimary)
            }
          }
          .type(ButtonType.Capsule)
          .stateEffect(false)
          .height(DesignConstants.LAYOUT.MIN_HIT_TARGET)
          .layoutWeight(1)
          .backgroundColor(this.getCurrentThemePalette().surfaceSubtle)
          .enabled(!this.isSending && !this.isUploadingImage)
          .accessibilityText('发送图片或视频')
          .onClick(() => {
            this.showInputActions = false;
            void this.pickAndSendImage();
          })

          Button() {
            Row({ space: DesignConstants.SPACING.XS }) {
              LucideIcon({
                icon: AppIcon.CODE,
                iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
                color: this.getCurrentThemePalette().textSecondary
              })
              Text('文件')
                .fontSize(DesignConstants.FONT.SIZE.XS)
                .fontColor(this.getCurrentThemePalette().textPrimary)
            }
          }
          .type(ButtonType.Capsule)
          .stateEffect(false)
          .height(DesignConstants.LAYOUT.MIN_HIT_TARGET)
          .layoutWeight(1)
          .backgroundColor(this.getCurrentThemePalette().surfaceSubtle)
          .enabled(!this.isSending && !this.isUploadingImage)
          .accessibilityText('发送文件')
          .onClick(() => {
            this.showInputActions = false;
            void this.pickAndSendFile();
          })
        }
        .width('100%')
        .padding({
          left: DesignConstants.SPACING.LG,
          right: DesignConstants.SPACING.LG,
          bottom: DesignConstants.SPACING.XS
        })
      }

      // 输入条：媒体入口（图片/视频）+ 输入框 + 发送钮。相册选中后按扩展名分流
      // chat_image / chat_video 上传并以 type=image/video 发送（与 Android/Web 对等）。
      Row() {
        // 更多：默认折叠图片/文件入口（对齐 Web/Android 输入栏折叠），点开在上方面板选择
        Button() {
          LucideIcon({
            icon: this.showInputActions ? AppIcon.CLOSE : AppIcon.ADD,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
            color: this.getCurrentThemePalette().textSecondary
          })
        }
        .type(ButtonType.Circle)
        .accessibilityText(this.showInputActions ? '收起更多操作' : '更多操作')
        .stateEffect(false)
        .width(DesignConstants.COMPONENT.ACTION_BUTTON_HEIGHT_MD)
        .height(DesignConstants.COMPONENT.ACTION_BUTTON_HEIGHT_MD)
        .responseRegion({
          x: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.COMPONENT.ACTION_BUTTON_HEIGHT_MD) / 2,
          y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.COMPONENT.ACTION_BUTTON_HEIGHT_MD) / 2,
          width: DesignConstants.LAYOUT.MIN_HIT_TARGET,
          height: DesignConstants.LAYOUT.MIN_HIT_TARGET
        })
        .backgroundColor(this.getCurrentThemePalette().surfaceBackground)
        .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getChatTheme().inputBorder })
        .shadow(DesignConstants.SHADOW.SMALL)
        .enabled(!this.isSending)
        .margin({ right: DesignConstants.SPACING.MD2 })
        .onClick(() => { this.showInputActions = !this.showInputActions; })
        TextInput({ text: this.inputText, placeholder: '发送消息…' })
          .layoutWeight(1)
          .maxLength(MESSAGE_CONTENT_MAX)
          // web 输入器 h-11(44) + rounded-md(16)：44 = 触控基准高度，圆角取 chat 输入档 16
          .height(DesignConstants.LAYOUT.MIN_HIT_TARGET)
          .fontSize(DesignConstants.FONT.SIZE.MD)
          // web input-surface：surface-primary 底 + hairline 常规描边、无静态投影；
          // 聚焦 2vp accent 边（web focus 2px），软发光阴影只在聚焦时保留
          .backgroundColor(this.getCurrentThemePalette().surfaceBackground)
          .placeholderColor(this.getCurrentThemePalette().textTertiary)
          .borderRadius(this.getChatVisualStyle().input.borderRadius)
          .border({
            width: this.isInputFocused ? DesignConstants.BORDER_WIDTH.STRONG : DesignConstants.BORDER_WIDTH.HAIRLINE,
            color: AppThemeVisuals.resolveInputBorder(this.getChatVisualStyle().input, this.isInputFocused, false, this.resolvedThemeId).borderColor
          })
          .shadow(this.isInputFocused ?
            AppThemeVisuals.resolveInputBorder(this.getChatVisualStyle().input, true, false, this.resolvedThemeId).shadow :
            DesignConstants.SHADOW.SMALL)
          .padding({ left: DesignConstants.SPACING.MD3, right: DesignConstants.SPACING.MD3 })
          .onChange((value) => {
            this.inputText = value;
            // 输入即时落盘：切回会话 / 冷启动可恢复（空白等同清除，见 ChatDraftStore.set）
            ChatDraftStore.set(this.draftKeyForChat(), value);
            this.syncMention(value);
            this.handleTypingInput(value);
          })
          .onFocus(() => {
            this.isInputFocused = true;
            // 键盘弹出时收起「更多」面板，避免面板与键盘同时占用底部空间
            if (this.showInputActions) {
              this.showInputActions = false;
            }
            // 聚焦时按当前草稿重新同步 @ 浮层（草稿以 @ 结尾时此时才弹出）
            this.syncMention(this.inputText);
          })
          .onBlur(() => {
            this.isInputFocused = false;
            this.mentionOpen = false;
            this.stopTyping();
            KeyboardDismissManager.getInstance().dismiss();
          })
          .onSubmit(() => {
            this.sendMessage();
          })

        // 对齐前端：圆形发送钮（纸飞机 icon）；交互态 accent 底，非交互灰底；
        // 发送中旋转指示（LoadingProgress 替代静态时钟图标）
        Button() {
          if (this.isSending) {
            LoadingProgress()
              .width(DesignConstants.COMPONENT.LOADING_ICON_SIZE)
              .height(DesignConstants.COMPONENT.LOADING_ICON_SIZE)
              .color(this.getChatTheme().sendButtonActiveText)
          } else {
            LucideIcon({
              icon: AppIcon.SEND,
              iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
              color: this.isSendInteractive() ? this.getChatTheme().sendButtonActiveText : this.getCurrentThemePalette().textSecondary
            })
          }
        }
        .type(ButtonType.Circle)
        // 纯图标钮：无障碍文案随发送态变化（skill mobile-ui-conventions 要求
        // 动态状态文案随之变化，而不是固定一句）
        .accessibilityText(this.isSending ? '发送中' : '发送消息')
        .stateEffect(false)
        // web 发送钮 size-10(40)：可发 = accent 实底白图标；不可发 = surface 底 + 描边 + 次色图标
        .width(DesignConstants.COMPONENT.ACTION_BUTTON_HEIGHT_MD)
        .height(DesignConstants.COMPONENT.ACTION_BUTTON_HEIGHT_MD)
        // 发送钮热区扩到 44（视觉 40 不变，对齐 MIN_HIT_TARGET 契约）
        .responseRegion({
          x: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.COMPONENT.ACTION_BUTTON_HEIGHT_MD) / 2,
          y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.COMPONENT.ACTION_BUTTON_HEIGHT_MD) / 2,
          width: DesignConstants.LAYOUT.MIN_HIT_TARGET,
          height: DesignConstants.LAYOUT.MIN_HIT_TARGET
        })
        .backgroundColor(this.isSendInteractive() ? this.getChatTheme().sendButtonActive : this.getCurrentThemePalette().surfaceBackground)
        .shadow(this.getChatVisualStyle().sendButton.shadow)
        .border({
          width: DesignConstants.BORDER_WIDTH.HAIRLINE,
          color: this.isSendInteractive() ? DesignConstants.COLOR.TRANSPARENT : this.getChatTheme().inputBorder
        })
        .margin({ left: DesignConstants.SPACING.MD2 })
          .scale(this.isSendPressed && this.isSendInteractive() ?
            { x: DesignConstants.INTERACTION.SCALE_PRESSED_BUTTON, y: DesignConstants.INTERACTION.SCALE_PRESSED_BUTTON } :
            { x: 1, y: 1 })
          .animation({
            curve: curves.springMotion(
              DesignConstants.INTERACTION.SPRING_RESPONSE_PRESS,
              DesignConstants.INTERACTION.SPRING_DAMPING_PRESS
            )
          })
          .enabled(this.isSendInteractive())
          .onTouch((event: TouchEvent) => {
            if (!this.isSendInteractive()) {
              return;
            }
            if (event.type === TouchType.Down) {
              this.isSendPressed = true;
            } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
              this.isSendPressed = false;
            }
          })
          .accessibilityText('发送消息')
          .onClick(() => this.sendMessage())
      }
      .width('100%')
      .padding({
        left: DesignConstants.SPACING.LG,
        right: DesignConstants.SPACING.LG,
        top: DesignConstants.SPACING.MD2,
        bottom: this.getComposerBottomPadding()
      })
      // web 输入条：背景透明，只留顶部一条发丝线（功能线例外），无投影、无圆角外壳，
      // 输入器本体才是唯一的「控件表面」
      .backgroundColor(DesignConstants.COLOR.TRANSPARENT)
      .border({ width: { top: DesignConstants.BORDER_WIDTH.HAIRLINE }, color: this.getChatTheme().inputBorder })

      // 焦点落点：用于将 TextInput 失焦，从而收起软键盘
      Button('')
        .id('chatKeyboardDismissTarget')
        .width(1)
        .height(1)
        .opacity(0)
        .focusable(true)
        .accessibilityLevel('no')
        .onClick(() => {})
    }
    .width('100%')
    .height('100%')
    .backgroundColor(this.getCurrentThemePalette().chatBackground)
    .bindSheet($$this.showConversationActionsSheet, this.conversationActionsSheetBuilder(), {
      height: SheetSize.FIT_CONTENT,
      showClose: true,
      dragBar: true,
      backgroundColor: this.getCurrentThemePalette().sheetBackground
    })
    .bindSheet($$this.showMessageActionsSheet, this.messageActionsSheetBuilder(), {
      height: SheetSize.FIT_CONTENT,
      showClose: true,
      dragBar: true,
      backgroundColor: this.getCurrentThemePalette().sheetBackground
    })
    }

    // 回到底部按钮：Stack 同级子节点 + 全屏 Transparent 容器。
    // 不能用 List.overlay()：overlay 节点会拦截列表内的点击（R112 踩坑：空/装饰 overlay
    // 既拦滚动也拦点击），表现为聊天消息点按无反应（操作面板/图片预览都打不开）。
    Column() {
      ChatJumpToBottomButton({
        visible: this.showJumpToBottom,
        count: this.newMessageCount,
        onTap: () => { this.jumpToBottom(); }
      })
        .margin({ right: DesignConstants.SPACING.LG, bottom: DesignConstants.SPACING.MD })
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.End)
    .alignItems(HorizontalAlign.End)
    .hitTestBehavior(HitTestMode.Transparent)

    // 举报二次确认
    SystemDialog({
      visible: this.showReportConfirm,
      title: '举报',
      description: '将对该用户及相关聊天内容提交举报，我们会尽快审核处理',
      confirmText: '提交举报',
      confirmVariant: 'danger',
      onCancel: () => { this.showReportConfirm = false; },
      onConfirm: () => {
        this.showReportConfirm = false;
        this.submitReport();
      }
    })

    // 引用跳转达到单页上限：继续加载 = 再补 10 页（对齐 Web #470 toast 操作条）
    SystemDialog({
      visible: this.jumpMoreVisible,
      title: '没找到原消息',
      description: '目标消息在更早的分页里，继续加载更多历史？',
      confirmText: '继续加载',
      cancelText: '关闭',
      onCancel: () => { this.jumpMoreVisible = false; this.jumpMoreId = ''; },
      onConfirm: () => {
        this.jumpMoreVisible = false;
        const pendingId: string = this.jumpMoreId;
        this.jumpMoreId = '';
        if (pendingId.length > 0) {
          void this.jumpToQuotedMessage(pendingId, 10);
        }
      }
    })

    }
    }
    .hideTitleBar(true)
    .onBackPressed((): boolean => this.handleBackNavigation())
    .onReady((context: NavDestinationContext) => {
      this.pathStack = context.pathStack;
      const param = context.pathInfo.param as Record<string, Object> | undefined;
      if (param && param.chatId) {
        this.chatId = String(param.chatId ?? '');
        this.chatType = String(param.chatType ?? 'private_chat') as 'private_chat' | 'group_chat';
        this.title = String(param.title ?? '聊天');
        this.targetId = param.targetId ? String(param.targetId) : undefined;
        this.targetPresenceText = String(param.presenceText ?? '');
        this.targetPresenceOnline = this.targetPresenceText === '在线';
        this.initChatData();
        // 恢复该会话未发送草稿（与 Web lib/chat-draft、Android ChatDrafts 同语义）
        this.inputText = ChatDraftStore.get(this.draftKeyForChat());
      } else {
        // 缺参兜底（对齐 GroupDetailPage 缺群组ID模式）：直接进错误态，
        // 不调 initChatData，否则 isLoading 恒 true 陷入无限加载。
        hilog.error(DOMAIN_NUMBER, TAG, 'ChatPage 缺少路由参数');
        this.errorMessage = '缺少聊天参数';
        this.isLoading = false;
      }
    })
  }


  /** 日期分隔胶囊：渲染在 DatePill 组件（props 注入主题） */
  @Builder
  buildDatePill(label: string) {
    DatePill({
      label: label,
      palette: this.getCurrentThemePalette()
    })
  }

  private async submitReport(): Promise<void> {
    if (this.reportSubmitting) {
      return;
    }
    this.reportSubmitting = true;
    try {
      const reportReq: CreateReportRequest = {
        target_type: 'user',
        target_id: this.targetId ?? this.chatId,
        reason: 'harassment',
        description: '来自聊天页面的举报'
      };
      await ApiClient.createReport(reportReq);
      SystemToast.show('举报已提交', this.getUIContext());
    } catch {
      SystemToast.showError('举报提交失败', this.getUIContext());
    } finally {
      this.reportSubmitting = false;
    }
  }

  // ==================== 消息撤回/编辑（对齐前端 MessageBubble ⋮ 菜单） ====================
  // 规则实现在 ../components/ChatMessageRules.ets（纯函数模块）；此处仅保留
  // 依赖页面状态的上下文判定（群角色 / 群聊类型）。

  private isGroupAdminOrOwner(): boolean {
    return this.groupRole === 'owner' || this.groupRole === 'admin';
  }

  private isAdminRecallContext(): boolean {
    return this.chatType === 'group_chat' && this.isGroupAdminOrOwner();
  }

  /** 气泡点击：定位原始消息并唤起操作面板 */
  private openMessageActions(view: ChatMessageView): void {
    const target = this.messages.find((m: ChatMessage) => m.id === view.id);
    if (target === undefined || !hasMessageActions(target, this.isAdminRecallContext())) {
      return;
    }
    this.dismissKeyboardOnOutsideTap();
    this.actionMessage = target;
    this.showMessageActionsSheet = true;
  }

  /** 面板回填内容（避免 Builder 内可空链式求值） */
  private resolveActionMessageContent(): string {
    const msg = this.actionMessage;
    if (msg === null) {
      return '';
    }
    return msg.content;
  }

  private isActionMessageEditable(): boolean {
    const msg = this.actionMessage;
    if (msg === null) {
      return false;
    }
    return canEditMessage(msg);
  }

  /**
   * 点击引用行：定位原消息并滚动（列表头有 1 个 ListEnd item，需加偏移）。
   * 目标可能不在已加载分页：先最多自动补拉 10 页再定位（对齐 Web #441）。
   */
  private async jumpToQuotedMessage(messageId: string, extraPages: number = 0): Promise<void> {
    if (this.jumpInFlight) return;
    this.jumpInFlight = true;
    try {
      let index: number = this.messages.findIndex((m: ChatMessage) => m.id === messageId);
      let pages: number = 0;
      const maxPages: number = 10 + extraPages;
      while (index < 0 && this.hasMoreHistory && pages < maxPages) {
        await this.loadMoreHistory();
        index = this.messages.findIndex((m: ChatMessage) => m.id === messageId);
        pages += 1;
      }
      if (index < 0) {
        if (this.hasMoreHistory) {
          // 还有更早分页：弹窗由用户决定是否继续（对齐 Web #470 的「继续加载」）。
          this.jumpMoreId = messageId;
          this.jumpMoreVisible = true;
        } else {
          SystemToast.showWarning('原消息已被删除或不在当前会话', this.getUIContext());
        }
        return;
      }
      const headCount: number = (this.hasMoreHistory ? 0 : 1) + (this.isLoadingMoreHistory ? 1 : 0);
      this.scroller.scrollToIndex(index + headCount, false);
      this.highlightMessageId = messageId;
      const targetId: string = messageId;
      setTimeout(() => {
        if (this.highlightMessageId === targetId) {
          this.highlightMessageId = '';
        }
      }, 1600);
    } finally {
      this.jumpInFlight = false;
    }
  }

  /** 面板点「回复」：记录引用目标（预览行与 Web/Android 同口径）并收起面板。 */
  private beginReplyToActionMessage(): void {
    const target = this.actionMessage;
    if (!target || target.recalled === true) return;
    this.replyTargetId = target.id;
    this.replyTargetText = buildReplyLineFromMessage(target.senderName, target.type, target.content);
    this.actionMessage = null;
  }

  private isActionMessageRecallable(): boolean {
    const msg = this.actionMessage;
    if (msg === null) {
      return false;
    }
    return canRecallMessage(msg) || canAdminRecallMessage(msg, this.isAdminRecallContext());
  }

  /** 本地标记撤回（HTTP 成功后先落本地，WS 回环再幂等覆盖；对齐前端 handleRecall） */
  /** 被引用消息撤回后，引用预览统一回写「消息已撤回」（对齐 Web/Android）。 */
  private markQuotedRecalls(): void {
    const recalledIds: Set<string> = new Set<string>();
    this.messages.forEach((m: ChatMessage) => {
      if (m.recalled === true) {
        recalledIds.add(m.id);
      }
    });
    if (recalledIds.size === 0) return;
    let changed: boolean = false;
    this.messages.forEach((m: ChatMessage) => {
      const replyToId: string = m.replyToId ?? '';
      const preview: string = m.replyToText ?? '';
      if (replyToId.length > 0 && recalledIds.has(replyToId) && preview !== '消息已撤回') {
        m.replyToText = recalledQuoteLine(preview);
        changed = true;
      }
    });
    if (changed) {
      this.messagesDataSource.setData(this.messages);
    }
  }

  private applyRecallLocally(messageId: string): void {
    if (!messageId) {
      return;
    }
    this.messages = mapMessageById(this.messages, messageId, (m: ChatMessage): ChatMessage => {
      const next: ChatMessage = {
        id: m.id,
        content: RECALLED_MESSAGE_TEXT,
        senderId: m.senderId,
        senderName: m.senderName,
        senderAvatar: m.senderAvatar,
        type: m.type,
        sentAt: m.sentAt,
        isSelf: m.isSelf,
        isSystem: m.isSystem,
        recalled: true,
        rawData: m.rawData
      };
      return next;
    });
    this.messagesDataSource.setData(this.messages);
  }

  /** 本地应用编辑结果（HTTP 成功后先落本地，WS 回环再幂等覆盖；对齐前端 handleEdit） */
  private applyEditLocally(messageId: string, content: string): void {
    if (!messageId) {
      return;
    }
    this.messages = mapMessageById(this.messages, messageId, (m: ChatMessage): ChatMessage => {
      const next: ChatMessage = {
        id: m.id,
        content: content,
        senderId: m.senderId,
        senderName: m.senderName,
        senderAvatar: m.senderAvatar,
        type: m.type,
        sentAt: m.sentAt,
        isSelf: m.isSelf,
        isSystem: m.isSystem,
        recalled: m.recalled,
        edited: true,
        rawData: m.rawData
      };
      return next;
    });
    this.messagesDataSource.setData(this.messages);
    this.markQuotedRecalls();
  }

  private async handleRecallMessage(): Promise<void> {
    const msg = this.actionMessage;
    this.showMessageActionsSheet = false;
    this.actionMessage = null;
    if (!msg) {
      return;
    }
    try {
      if (msg.isSelf) {
        // 自己的消息走消息撤回端点（仅作者，时间窗内）
        if (this.chatType === 'private_chat') {
          await ApiClient.recallPrivateMessage({ message_id: msg.id });
        } else {
          await ApiClient.recallGroupMessage({ message_id: msg.id });
        }
      } else {
        // 群主/管理员撤回他人消息走 groups/admin/messages/recall（无时间窗）
        await ApiClient.recallGroupMessageAsAdmin({ group_id: this.chatId, message_id: msg.id });
      }
      this.applyRecallLocally(msg.id);
    } catch {
      SystemToast.showError('撤回失败', this.getUIContext());
    }
  }

  private async handleEditMessageSubmit(content: string): Promise<void> {
    const msg = this.actionMessage;
    if (!msg || !content) {
      return;
    }
    try {
      if (this.chatType === 'private_chat') {
        await ApiClient.updatePrivateMessage({ message_id: msg.id, content: content });
      } else {
        await ApiClient.updateGroupMessage({ message_id: msg.id, content: content });
      }
      this.showMessageActionsSheet = false;
      this.actionMessage = null;
      this.applyEditLocally(msg.id, content);
    } catch {
      SystemToast.showError('编辑失败', this.getUIContext());
    }
  }

  // ==================== 消息编辑/撤回 WS 事件（实时同步对端操作） ====================

  private onPrivateMessageEdited = (event: ServerEvent): void => {
    if (event.type !== 'PrivateMessageEdited') return;
    if (this.chatType !== 'private_chat') return;
    const payload = (event as PrivateMessageEditedEvent).payload;
    if (this.targetId && payload.target_user_id !== this.targetId) return;
    this.applyEditLocally(payload.message_id, payload.content);
  }

  private onPrivateMessageRecalled = (event: ServerEvent): void => {
    if (event.type !== 'PrivateMessageRecalled') return;
    if (this.chatType !== 'private_chat') return;
    const payload = (event as PrivateMessageRecalledEvent).payload;
    if (this.targetId && payload.target_user_id !== this.targetId) return;
    this.applyRecallLocally(payload.message_id);
  }

  private onGroupMessageEdited = (event: ServerEvent): void => {
    if (event.type !== 'GroupMessageEdited') return;
    if (this.chatType !== 'group_chat') return;
    const payload = (event as GroupMessageEditedEvent).payload;
    if (payload.group_id !== this.chatId) return;
    this.applyEditLocally(payload.message_id, payload.content);
  }

  private onGroupMessageRecalled = (event: ServerEvent): void => {
    if (event.type !== 'GroupMessageRecalled') return;
    if (this.chatType !== 'group_chat') return;
    const payload = (event as GroupMessageRecalledEvent).payload;
    if (payload.group_id !== this.chatId) return;
    this.applyRecallLocally(payload.message_id);
  }

  @Builder
  private conversationActionsSheetBuilder() {
    ChatActionsSheet({
      isGroupChat: this.chatType === 'group_chat',
      targetId: this.targetId ?? '',
      palette: this.getCurrentThemePalette(),
      surfaceBackground: this.getSurfaceBackground(),
      surfaceBorder: this.getSurfaceBorder(),
      onOpenProfile: () => {
        this.showConversationActionsSheet = false;
        const profileParam = new ProfileRouteParam();
        profileParam.userId = this.targetId ?? '';
        AppRouter.push(PageNames.PROFILE, profileParam);
      },
      onScrollToBottom: () => {
        this.scrollToBottom();
        this.showConversationActionsSheet = false;
      },
      onClearInput: () => {
        this.inputText = '';
        this.showConversationActionsSheet = false;
      },
      onReport: () => {
        this.showConversationActionsSheet = false;
        this.showReportConfirm = true;
      },
      onClose: () => { this.showConversationActionsSheet = false; }
    })
  }

  @Builder
  private messageActionsSheetBuilder() {
    MessageActionsSheet({
      messageContent: this.resolveActionMessageContent(),
      canEdit: this.isActionMessageEditable(),
      canRecall: this.isActionMessageRecallable(),
      canReply: this.actionMessage !== null && this.actionMessage.recalled !== true,
      onReply: () => { this.beginReplyToActionMessage(); },
      palette: this.getCurrentThemePalette(),
      surfaceBackground: this.getSurfaceBackground(),
      surfaceBorder: this.getSurfaceBorder(),
      onEdit: (content: string) => { this.handleEditMessageSubmit(content); },
      onRecall: () => { this.handleRecallMessage(); },
      onReact: (emoji: string) => {
        const target = this.actionMessage;
        if (!target) return;
        const mine = (target.reactions ?? []).some((r: Reaction) => r.emoji === emoji && r.reacted_by_me);
        this.showMessageActionsSheet = false;
        void this.toggleMessageReaction(target.id, emoji, !mine);
      },
      onClose: () => {
        this.showMessageActionsSheet = false;
        this.actionMessage = null;
      }
    })
  }


}

@Builder
export function ChatPageBuilder() {
  ChatPage()
}