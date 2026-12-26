/**
 * 消息列表页面
 * 使用 HarmonyOS 原生能力 + 系统颜色资源（支持深色模式）
 * 会话列表：LazyForEach 虚拟化（过滤后的视图绑 filteredChatDataSource）
 * ＋ MessageCacheService（RDB）本地缓存首屏兜底；行操作走长按上下文菜单
 * （置顶/删除），不使用 swipeAction。
 */

import { GlobalStateManager, KEY_CURRENT_USER, KEY_LAST_MESSAGE_SYNC_TIME } from '../../../core/state/GlobalStateManager';
import { interactionEventHub } from '../../../core/state/InteractionStateStore';
import { formatCardTime } from '../../../core/utils/FormatUtil';
import { ChatDraftStore } from '../../../core/utils/ChatDraftStore';
import { PageShellContainer } from '../../../components/PageShellContainer';
import type { BreakpointType } from '../../../core/responsive/Breakpoint';
import { ApiClient } from '../../../core/api/ApiClient';
import { AppRouter, ChatRouteParam } from '../../../core/router/AppRouter';
import { SystemUiController } from '../../../core/utils/SystemUiController';
import { Pressable } from '../../../components/Pressable';
import { SafeAreaUtils } from '../../../core/utils/SafeAreaUtils';
import { PageNames } from '../../../constants/AppConstants';
import {
  PrivateChatItem,
  GroupItem,
  AccountInfo,
  FetchJoinedGroupsRequest,
  ExitGroupRequest,
  DeletePrivateChatRequest
} from '../../../core/types/api';
import { SystemAvatar } from '../../../components/SystemAvatar';
import { Skeleton } from '../../../components/states/Skeleton';
import { SkeletonShimmer } from '../../../components/states/SkeletonShimmer';
import { SystemToast } from '../../../components/SystemToast';
import { SystemPageHeader } from '../../../components/SystemPageHeader';
import { SystemDialog } from '../../../components/SystemDialog';
import { SearchInput } from '../../../components/SearchInput';
import { EmptyState, LoadingMoreIndicator, RefreshIndicator, ErrorState } from '../../../components/EmptyState';
import { useMasterDetail } from '../../../core/responsive/Breakpoint';
import { DesignConstants, lineHeightFor, textLineHeight } from '../../../constants/DesignConstants';
import { MotionUtil } from '../../../core/accessibility/MotionUtil';
import { AppIcon } from '../../../components/SystemIcon';
import { LucideIcon } from '../../../components/LucideIcon';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { BasicDataSource } from '../../../core/utils/BasicDataSource';
import { MessageCacheService, ChatCacheItem } from '../../../core/database/MessageCacheService';
import { VibrationUtil } from '../../../core/utils/VibrationUtil';
import { scanBarcode, scanCore } from '@kit.ScanKit';
import { common } from '@kit.AbilityKit';
import pasteboard from '@ohos.pasteboard';
import { LoadingUtil } from '../../../core/utils/LoadingUtil';
import { InteractionStateStore } from '../../../core/state/InteractionStateStore';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { AppThemeVisuals } from '../../../core/theme/AppThemeVisuals';
import { FocusRing } from '../../../core/accessibility/FocusRing';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';

const DOMAIN_NUMBER: number = 0xFF08;
const TAG: string = 'MessagePage';

interface ChatItem {
  id: string;
  type: 'private' | 'group';
  name: string;
  avatarUrl?: string;
  lastMessage?: string;
  lastTime: string;
  lastTimestamp: number;
  isPinned: boolean;
  unreadCount: number;
  data: PrivateChatItem | GroupItem;
}

@Preview
@Component
export struct MessagePage {
  @StorageLink(KEY_CURRENT_USER) currentUser: AccountInfo | null = null;
  @StorageLink(KEY_LAST_MESSAGE_SYNC_TIME) @Watch('onMessageSync') lastMessageSyncTime: number = 0;
  @StorageLink('safeAreaTop') safeAreaTop: number = 0;
  @StorageLink('safeAreaBottom') safeAreaBottom: number = 0;
  @StorageLink(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;
  @StorageProp('currentBreakpoint') currentBreakpoint: BreakpointType = 'sm';
  @StorageProp('currentWidthVp') currentWidthVp: number = 0;

  private chatListDataSource: BasicDataSource<ChatItem> = new BasicDataSource([]);
  private messageCacheService = MessageCacheService.getInstance();
  private isDestroyed: boolean = false;
  private loadVersion: number = 0;

  @State isLoading: boolean = true;
  @State private enterOpacity: number = 1;
  @State private enterOffset: number = 0;
  private enterPlayed: boolean = false;

  @State isRefreshing: boolean = false;
  @State errorMessage: string = '';
  @State hasData: boolean = false;
  // 分页状态：私聊
  private privateHasMore: boolean = false;
  private privateNextCursor: string = '';
  // 分页状态：群聊
  private groupHasMore: boolean = false;
  private groupNextCursor: string = '';
  @State isLoadingMore: boolean = false;
  @State deletingChatKeys: string[] = [];
  @State showDeleteChatConfirm: boolean = false;
  @State pendingDeleteChat: ChatItem | null = null;
  @State pressedChatKey: string = '';
  @State searchKeyword: string = '';
  @State chatItems: ChatItem[] = [];
  @State filteredChatItems: ChatItem[] = [];
  /** 过滤后的视图数据源：LazyForEach 绑定它做虚拟化（原实现用 ForEach 全量渲染） */
  private filteredChatDataSource: BasicDataSource<ChatItem> = new BasicDataSource<ChatItem>([]);

  private getOnlineChats(): ChatItem[] {
    const online: ChatItem[] = [];
    for (let i = 0; i < this.chatListDataSource.totalCount(); i++) {
      const item = this.chatListDataSource.getData(i);
      if (item.type === 'private') {
        const pci = item.data as PrivateChatItem;
        if (pci.presence_status === 'online') {
          online.push(item);
        }
      }
    }
    return online;
  }

  private getTotalUnread(): number {
    let count = 0;
    for (let i = 0; i < this.chatListDataSource.totalCount(); i++) {
      count += this.chatListDataSource.getData(i).unreadCount;
    }
    return count;
  }

  // 会话过滤：仅按关键词。对齐前端消息页——前端没有「全部 / 未读 / 已读」分档，
  // 排序由服务端负责（置顶 > 未读 > 已读），客户端只做搜索过滤。
  private applyFilter(): void {
    const keyword = this.searchKeyword.trim().toLowerCase();
    this.filteredChatItems = this.chatItems.filter((item: ChatItem) => {
      if (keyword !== '' && item.name.toLowerCase().indexOf(keyword) < 0) return false;
      return true;
    });
    // 同步到 LazyForEach 数据源（虚拟化渲染的唯一数据入口）
    this.filteredChatDataSource.setData(this.filteredChatItems);
  }

  /** 切号/登出：会话列表属于上一个账号，清空后强制重拉（缓存也在切号时清过） */
  private authUserChangedListener: (payload: Object) => void = (): void => {
    if (this.isDestroyed) {
      return;
    }
    this.chatItems = [];
    this.filteredChatItems = [];
    this.loadData(true);
  };

  async aboutToAppear() {
    SystemUiController.syncWithCurrentTheme();
    interactionEventHub.on('auth_user_changed', this.authUserChangedListener);
    // 先从缓存加载（避免白屏），再强制调接口刷新
    await this.loadFromCache();
    await this.loadData(true);
  }

  aboutToDisappear(): void {
    this.isDestroyed = true;
    interactionEventHub.off('auth_user_changed', this.authUserChangedListener);
  }

  onMessageSync() {
    if (this.lastMessageSyncTime > 0) {
      hilog.info(DOMAIN_NUMBER, TAG, '收到消息同步通知，刷新列表');
      this.loadData(false, true);
    }
  }

  private getCurrentThemePalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  private async loadData(forceRefresh: boolean = false, refresh: boolean = false) {
    if (!forceRefresh) {
      await this.loadFromCache();
    }

    // 请求版本号：每次进入递增，避免较慢的旧请求解析后覆盖较新的结果
    const capturedVersion = ++this.loadVersion;
    if (!refresh) { this.isLoading = true; }
    this.errorMessage = '';

    try {
      const results = await LoadingUtil.withMinimumTime(() =>
        Promise.allSettled([this.loadPrivateChats(), this.loadGroupChats()])
      );
      if (this.isDestroyed) return;
      // 旧请求晚于新请求返回：丢弃结果，避免覆盖最新数据
      if (capturedVersion !== this.loadVersion) return;
      const privateChatsResult = results[0];
      const groupChatsResult = results[1];

      let allChats: ChatItem[] = [];

      if (privateChatsResult.status === 'fulfilled' && privateChatsResult.value) {
        allChats = allChats.concat(privateChatsResult.value);
      }
      if (groupChatsResult.status === 'fulfilled' && groupChatsResult.value) {
        allChats = allChats.concat(groupChatsResult.value);
      }

      // 两侧拉取均成功才回写聊天未读：任一侧失败时保留原值，不写 0
      // （对齐 Web useChatListData：拉取失败时 chats 保持上次数值，回写不会把角标清零）
      const privateOk = privateChatsResult.status === 'fulfilled' && privateChatsResult.value !== null;
      const groupOk = groupChatsResult.status === 'fulfilled' && groupChatsResult.value !== null;

      allChats = this.mergeAndSortChats([], allChats);

      this.chatListDataSource.setData(allChats);
      this.chatItems = allChats;
      this.applyFilter();
      this.hasData = allChats.length > 0;

      // 回写服务端真相：会话列表的未读合计即「聊天未读」，是 Dock「消息」角标的口径
      // （对齐 Web useChatListData → setChatUnread）。只在两侧服务端拉取均成功后回写，
      // 缓存兜底路径与失败路径都不参与，避免把角标误清零。
      if (privateOk && groupOk) {
        GlobalStateManager.getInstance().updateChatUnreadCount(this.getTotalUnread());
      }

      // 仅用户主动下拉刷新时触发振动反馈
      if (this.isRefreshing) {
        VibrationUtil.startSuccess();
      }

      this.updateCache(allChats);
    } catch {
      hilog.error(DOMAIN_NUMBER, TAG, '加载消息失败');
      // 仅当当前请求仍为最新时才上报错误/清空数据
      if (capturedVersion === this.loadVersion) {
        if (this.chatListDataSource.totalCount() === 0) {
          this.errorMessage = '加载消息失败，请检查网络';
          this.hasData = false;
        }
        if (this.isRefreshing) {
          VibrationUtil.startFail();
        }
      }
    } finally {
      // 仅当前最新请求可重置加载态，否则会把新请求的 loading 提前置 false
      if (capturedVersion === this.loadVersion) {
        this.isLoading = false;
        this.resetContentEnter();
        this.playContentEnter();
        this.isRefreshing = false;
      }
    }
  }

  private async loadFromCache() {
    const cachedItems = await this.messageCacheService.getCachedChatList();
    if (cachedItems.length > 0) {
      const chats = cachedItems.map(item => {
        const chatType = item.type as 'private' | 'group';
        const parsedData = JSON.parse(item.data) as PrivateChatItem | GroupItem;
        const chatItem: ChatItem = {
          id: item.id,
          type: chatType,
          name: item.name,
          avatarUrl: item.avatarUrl,
          lastMessage: item.lastMessage,
          lastTime: item.lastTime,
          lastTimestamp: this.parseTimestamp(item.lastTime),
          isPinned: this.extractPinnedFromData(chatType, parsedData),
          unreadCount: item.unreadCount,
          data: parsedData
        };
        return chatItem;
      });
      this.chatListDataSource.setData(chats);
      this.chatItems = chats;
      this.applyFilter();
      this.hasData = true;
      hilog.info(DOMAIN_NUMBER, TAG, `Loaded ${chats.length} chats from cache`);
    }
  }

  private async updateCache(chats: ChatItem[]): Promise<void> {
    const cacheItems: ChatCacheItem[] = chats.map(item => {
      const cacheItem: ChatCacheItem = {
        id: item.id,
        type: item.type,
        name: item.name,
        avatarUrl: item.avatarUrl,
        lastMessage: item.lastMessage,
        lastTime: item.lastTime,
        unreadCount: item.unreadCount,
        data: JSON.stringify(item.data)
      };
      return cacheItem;
    });
    await this.messageCacheService.cacheChatList(cacheItems);
  }

  /** 拉取私聊会话；返回 null = 拉取失败（网络异常 / 业务错误码），与「成功但空列表」区分开 */
  private async loadPrivateChats(cursor?: string): Promise<ChatItem[] | null> {
    try {
      const response = await ApiClient.getPrivateChats({ pagination: { limit: 50, cursor: cursor } });
      if (response.code === 0) {
        const items = response.data?.items ?? [];
        this.privateHasMore = !!(response.data?.next_cursor);
        this.privateNextCursor = response.data?.next_cursor ?? '';
        return items
          .filter((item: PrivateChatItem) => item.other_user?.user_id)
          .map((item: PrivateChatItem): ChatItem => {
            const chatItem: ChatItem = {
              id: item.other_user.user_id,
              type: 'private',
              name: item.other_user.nickname ?? '',
              avatarUrl: item.other_user.avatar_url,
              lastMessage: this.formatLastMessage(item.last_message, true),
              lastTime: item.last_message?.sent_at ?? item.last_activity_at,
              lastTimestamp: this.parseTimestamp(item.last_message?.sent_at ?? item.last_activity_at),
              isPinned: item.is_pinned ?? false,
              unreadCount: item.unread_count,
              data: item
            };
            return chatItem;
          });
      }
      return null;
    } catch {
      hilog.error(DOMAIN_NUMBER, TAG, '加载私聊失败');
      return null;
    }
  }

  /** 拉取群聊会话；返回 null = 拉取失败（网络异常 / 业务错误码），与「成功但空列表」区分开 */
  private async loadGroupChats(cursor?: string): Promise<ChatItem[] | null> {
    try {
      const request: FetchJoinedGroupsRequest = { pagination: { limit: 50, cursor: cursor } };
      const response = await ApiClient.getJoinedGroups(request);
      if (response.code === 0) {
        const items = response.data?.items ?? [];
        this.groupHasMore = !!(response.data?.next_cursor);
        this.groupNextCursor = response.data?.next_cursor ?? '';
        return items
          .filter((item: GroupItem) => item.group?.group_id)
          .map((item: GroupItem): ChatItem => {
            const chatItem: ChatItem = {
              id: item.group.group_id,
              type: 'group',
              name: item.group.name ?? '',
              avatarUrl: item.group.avatar_url,
              lastMessage: this.formatLastMessage(item.last_message),
              lastTime: item.last_message?.sent_at ?? item.last_activity_at ?? item.created_at ?? '',
              lastTimestamp: this.parseTimestamp(item.last_message?.sent_at ?? item.last_activity_at ?? item.created_at ?? ''),
              isPinned: item.viewer_state?.is_pinned ?? false,
              unreadCount: item.viewer_state?.unread_count || 0,
              data: item
            };
            return chatItem;
          });
      }
      return null;
    } catch {
      hilog.error(DOMAIN_NUMBER, TAG, '加载群聊失败');
      return null;
    }
  }

  private async loadMore(): Promise<void> {
    if (this.isLoadingMore) return;
    if (!this.privateHasMore && !this.groupHasMore) return;
    this.isLoadingMore = true;
    try {
      const promises: Promise<ChatItem[] | null>[] = [];
      if (this.privateHasMore) {
        promises.push(this.loadPrivateChats(this.privateNextCursor));
      }
      if (this.groupHasMore) {
        promises.push(this.loadGroupChats(this.groupNextCursor));
      }
      const results = await Promise.allSettled(promises);
      let newChats: ChatItem[] = [];
      for (const result of results) {
        if (result.status === 'fulfilled' && result.value) {
          newChats = newChats.concat(result.value);
        }
      }
      if (newChats.length > 0) {
        const existingItems = this.getAllDataFromSource();
        const mergedItems = this.mergeAndSortChats(existingItems, newChats);
        this.chatListDataSource.setData(mergedItems);
        this.chatItems = mergedItems;
        this.applyFilter();
        this.updateCache(mergedItems);
      }
    } catch {
      hilog.error(DOMAIN_NUMBER, TAG, '加载更多消息失败');
    } finally {
      this.isLoadingMore = false;
    }
  }

  /**
   * 会话列表摘要（跨端唯一口径，对齐 Web lib/chat-preview.ts 与 Android MessagesScreen）：
   * - 非文本消息显示类型占位（[图片]/[视频]/[语音]/[文件]/[分享]/[系统消息]），未知类型兜底 [消息]；
   * - 群聊行带发送者前缀「昵称：」（与 Android groupPreview 同口径）；
   * - 无消息时私聊给「开始聊天」、群聊给「群聊已创建」。
   */
  private formatLastMessage(message: Object | null | undefined, group: boolean = false): string {
    if (!message) {
      return group ? '群聊已创建' : '开始聊天';
    }
    const msgRecord = message as Record<string, Object>;
    const msgType = String(msgRecord.type || '');
    let body: string;
    if (msgType === 'text') {
      const content = msgRecord.content;
      body = content ? String(content) : '';
    } else if (msgType === 'image') {
      body = '[图片]';
    } else if (msgType === 'video') {
      body = '[视频]';
    } else if (msgType === 'audio') {
      body = '[语音]';
    } else if (msgType === 'file') {
      body = '[文件]';
    } else if (msgType === 'share') {
      body = '[分享]';
    } else if (msgType === 'system') {
      const content = msgRecord.content;
      body = content ? String(content) : '[系统消息]';
    } else {
      body = '[消息]';
    }
    if (!group) {
      return body;
    }
    const senderRecord = msgRecord.sender as Record<string, Object> | undefined;
    const sender = senderRecord ? String(senderRecord.nickname ?? '').trim() : '';
    return sender ? sender + '：' + body : body;
  }

  private extractPinnedFromData(type: 'private' | 'group', data: PrivateChatItem | GroupItem): boolean {
    if (type === 'private') {
      const privateData = data as PrivateChatItem;
      return privateData.is_pinned ?? false;
    }
    const groupData = data as GroupItem;
    return groupData.viewer_state?.is_pinned ?? false;
  }

  private parseTimestamp(value: string): number {
    const ts = new Date(value).getTime();
    return Number.isFinite(ts) ? ts : 0;
  }

  private buildChatKey(item: ChatItem): string {
    return `${item.type}:${item.id}`;
  }

  private mergeAndSortChats(existing: ChatItem[], incoming: ChatItem[]): ChatItem[] {
    const merged = new Map<string, ChatItem>();
    const upsert = (chat: ChatItem): void => {
      const key = this.buildChatKey(chat);
      const previous = merged.get(key);
      if (!previous || this.compareChatItems(chat, previous) < 0) {
        merged.set(key, chat);
      }
    };
    existing.forEach(upsert);
    incoming.forEach(upsert);
    const items = Array.from(merged.values());
    items.sort((a, b) => this.compareChatItems(a, b));
    return items;
  }

  private compareChatItems(a: ChatItem, b: ChatItem): number {
    // 1. 置顶优先
    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    // 2. 按最新消息时间倒序（已读/未读不参与排序，避免列表位置跳动；与 Web 端一致）
    const timeDiff = b.lastTimestamp - a.lastTimestamp;
    if (timeDiff !== 0) {
      return timeDiff;
    }
    if (a.type !== b.type) {
      return a.type === 'private' ? -1 : 1;
    }
    // id 是 int64 字符串，禁止 Number() 数值运算（>2^53 精度丢失），统一字符串比较
    return a.id.localeCompare(b.id);
  }

  private formatTime(timeStr: string): string {
    // 统一收敛 FormatUtil（跨年分支此前走 toLocaleDateString 输出美式日期）。
    return formatCardTime(timeStr);
  }

  private enterChat(item: ChatItem) {
    // 对齐前端：点击未读会话后徽章立即清零（列表按时间排序，位置不跳动）
    if (item.unreadCount > 0) {
      const updated: ChatItem[] = [];
      for (const chat of this.chatItems) {
        if (chat.id === item.id && chat.type === item.type) {
          updated.push({
            id: chat.id,
            type: chat.type,
            name: chat.name,
            avatarUrl: chat.avatarUrl,
            lastMessage: chat.lastMessage,
            lastTime: chat.lastTime,
            lastTimestamp: chat.lastTimestamp,
            isPinned: chat.isPinned,
            unreadCount: 0,
            data: chat.data
          });
        } else {
          updated.push(chat);
        }
      }
      this.chatItems = updated;
      this.chatListDataSource.setData(updated);
      this.applyFilter();
    }
    const targetUserId = item.type === 'private' ? (item.data as PrivateChatItem).other_user?.user_id ?? item.id : item.id;
    const chatParams = new ChatRouteParam();
    chatParams.chatId = targetUserId;
    chatParams.chatType = item.type === 'private' ? 'private_chat' : 'group_chat';
    chatParams.title = item.name;
    if (item.type === 'private') {
      chatParams.targetId = targetUserId;
      chatParams.presenceText = this.isChatOnline(item) ? '在线' : '离线';
    }
    AppRouter.push(PageNames.CHAT, chatParams);
  }

  private getChatKey(item: ChatItem): string {
    return `${item.type}:${item.id}`;
  }

  private isChatDeleting(item: ChatItem): boolean {
    return this.deletingChatKeys.indexOf(this.getChatKey(item)) >= 0;
  }

  private setChatDeleting(item: ChatItem, pending: boolean): void {
    const key = this.getChatKey(item);
    if (pending) {
      if (this.deletingChatKeys.indexOf(key) < 0) {
        this.deletingChatKeys = this.deletingChatKeys.concat([key]);
      }
      return;
    }
    this.deletingChatKeys = this.deletingChatKeys.filter((existingKey: string) => existingKey !== key);
  }

  private async deleteChat(item: ChatItem): Promise<void> {
    if (this.isChatDeleting(item)) {
      return;
    }
    this.setChatDeleting(item, true);
    try {
      VibrationUtil.startShort();
      if (item.type === 'private') {
        const privateData = item.data as PrivateChatItem;
        const targetUserId = privateData.other_user?.user_id ?? item.id;
        const request: DeletePrivateChatRequest = { target_user_id: targetUserId };
        await ApiClient.deletePrivateChat(request);
      } else {
        const groupData = item.data as GroupItem;
        const groupId = groupData.group?.group_id ?? item.id;
        const request: ExitGroupRequest = { group_id: groupId };
        await ApiClient.leaveGroup(request);
        InteractionStateStore.getInstance().updateGroupMembership(groupId, { is_member: false });
      }

      // 删除会话 / 退出群组后丢弃该会话未发送草稿（与 Web/Android 同语义）
      const draftScope: string = item.type === 'private' ? 'private' : 'group';
      const draftId: string = item.type === 'private'
        ? ((item.data as PrivateChatItem).other_user?.user_id ?? item.id)
        : ((item.data as GroupItem).group?.group_id ?? item.id);
      ChatDraftStore.remove(ChatDraftStore.key(draftScope, draftId));

      const index = this.chatListDataSource.getDataIndex(item);
      if (index >= 0) {
        this.chatListDataSource.deleteData(index);
      }
      this.chatItems = this.getAllDataFromSource();
      this.applyFilter();
      this.updateCache(this.getAllDataFromSource());
      SystemToast.show('操作成功', this.getUIContext());
    } catch {
      SystemToast.showError('操作失败', this.getUIContext());
    } finally {
      this.setChatDeleting(item, false);
    }
  }

  private getAllDataFromSource(): ChatItem[] {
    const items: ChatItem[] = [];
    for (let i = 0; i < this.chatListDataSource.totalCount(); i++) {
      items.push(this.chatListDataSource.getData(i));
    }
    return items;
  }

  private withPinned(chat: ChatItem, pinned: boolean): ChatItem {
    return {
      id: chat.id,
      type: chat.type,
      name: chat.name,
      avatarUrl: chat.avatarUrl,
      lastMessage: chat.lastMessage,
      lastTime: chat.lastTime,
      lastTimestamp: chat.lastTimestamp,
      isPinned: pinned,
      unreadCount: chat.unreadCount,
      data: chat.data
    };
  }

  /** 置顶/取消置顶：乐观更新并重排，失败回滚（对齐前端 togglePin） */
  private async togglePin(item: ChatItem): Promise<void> {
    const next = !item.isPinned;
    const apply = (pinned: boolean): void => {
      this.chatItems = this.chatItems.map((chat: ChatItem) =>
        chat.id === item.id && chat.type === item.type ? this.withPinned(chat, pinned) : chat
      );
      const merged = this.mergeAndSortChats([], this.chatItems);
      this.chatItems = merged;
      this.chatListDataSource.setData(merged);
      this.applyFilter();
    };

    apply(next);
    try {
      if (item.type === 'private') {
        const targetUserId = (item.data as PrivateChatItem).other_user?.user_id ?? item.id;
        await ApiClient.updatePrivateChatSettings({ target_user_id: targetUserId, is_pinned: next });
      } else {
        await ApiClient.updateGroupMySettings({ group_id: item.id, is_pinned: next });
      }
      this.updateCache(this.chatItems);
    } catch {
      apply(!next);
      SystemToast.showError('操作失败', this.getUIContext());
    }
  }

  private playContentEnter(): void {
    if (this.enterPlayed) return;
    this.enterPlayed = true;
    if (MotionUtil.reduced()) {
      this.enterOpacity = 1;
      this.enterOffset = 0;
      return;
    }
    this.enterOpacity = 0;
    this.enterOffset = MotionUtil.enterOffset();
    MotionUtil.contentEnter(this.getUIContext(), () => {
      this.enterOpacity = 1;
      this.enterOffset = 0;
    });
  }

  private resetContentEnter(): void {
    this.enterPlayed = false;
    this.enterOpacity = 1;
    this.enterOffset = 0;
  }

  build() {
  Stack() {
  PageShellContainer({ variant: 'default', currentBreakpoint: this.currentBreakpoint, ambientTabIndex: 3}) {
    Column() {
      // 粘性头部 —— 对齐前端移动端 PageHeader titleSize=2xl：未读计数与「+」在标题右侧同排
      SystemPageHeader({
        title: '消息',
        titleSize: DesignConstants.FONT.SIZE.XL,
        titleWeight: DesignConstants.FONT.WEIGHT.SEMIBOLD,
        backgroundVariant: 'transparent'
      }) {
        // trailing: 未读计数 + 添加(菜单)（对齐前端移动端 trailing：N 条未读 / 全部已读 + Plus ghost）；
        // 无会话时状态文本整体隐藏（空列表上「全部已读」无意义）
        // 对齐前端 trailing：flex gap-2(8) + 未读计数 + 圆钮
        Row({ space: DesignConstants.SPACING.SM }) {
          if (this.chatItems.length > 0) {
            if (this.getTotalUnread() > 0) {
              Text(`${this.getTotalUnread()} 条未读`)
                .fontSize(DesignConstants.FONT.SIZE.XS)
                .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
                .fontColor(this.getCurrentThemePalette().textSecondary)
            } else {
              // 对齐前端：全部已读用在线色（text-status-online），不是次色
              Text('全部已读')
                .fontSize(DesignConstants.FONT.SIZE.XS)
                .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
                .fontColor(this.getCurrentThemePalette().online)
            }
          }

          // 对齐前端 trailing「+ 新会话」pill：surface-subtle 软底 + 图标 16 + 12vp 文字 +
          // 高 36 + 胶囊。原实现是纯图标圆钮，功能全藏在菜单里，可发现性弱于 web。
          // 交互仍走 bindMenu（SystemButton 没有菜单 API，菜单必须挂在可触发节点上），
          // 视觉档位与 SystemButton surface/small 一致。
          Row({ space: DesignConstants.SPACING.XS }) {
            LucideIcon({
              icon: AppIcon.ADD,
              iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
              paletteRole: 'textSecondary'
            })
            Text('新会话')
              .fontSize(DesignConstants.FONT.SIZE.SM)
              .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
              .fontColor(this.getCurrentThemePalette().textPrimary)
              .maxLines(1)
          }
          .height(DesignConstants.COMPONENT.BUTTON_HEIGHT_SM)
          .padding({ left: DesignConstants.SPACING.MD3, right: DesignConstants.SPACING.MD3 })
          .borderRadius(DesignConstants.RADIUS.FULL)
          .backgroundColor(AppThemeVisuals.withAlpha(this.getCurrentThemePalette().surfaceSubtle, 0.60))
          .justifyContent(FlexAlign.Center)
          .alignItems(VerticalAlign.Center)
          .responseRegion({
            x: 0,
            y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.COMPONENT.BUTTON_HEIGHT_SM) / 2,
            width: '100%',
            height: DesignConstants.LAYOUT.MIN_HIT_TARGET
          })
          .accessibilityText('发起新会话')
          // 键盘焦点环（web ring-accent 2px offset 2）：悬浮页头动作同样需要可见焦点
          .focusable(true)
          .focusOnTouch(false)
          .focusBox(FocusRing.box(this.getCurrentThemePalette().accentBackground))
          .bindMenu([
            {
              value: '发起群聊',
              action: () => {
                AppRouter.push(PageNames.CREATE_GROUP);
              }
            },
            {
              value: '添加朋友',
              action: () => {
                AppRouter.push(PageNames.SEARCH);
              }
            },
            {
              value: '扫一扫',
              action: async () => {
                try {
                  if (canIUse('SystemCapability.Multimedia.Scan.ScanBarcode')) {
                    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
                    const scanTypes: scanCore.ScanType[] = [scanCore.ScanType.ALL];
                    const options: scanBarcode.ScanOptions = {
                      scanTypes: scanTypes,
                      enableMultiMode: true,
                      enableAlbum: true
                    };
                    const result = await scanBarcode.startScanForResult(context, options);
                    if (result.originalValue) {
                      const scanContent: string = result.originalValue;
                      const systemPasteboard = pasteboard.getSystemPasteboard();
                      const pasteData = pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, scanContent);
                      await systemPasteboard.setData(pasteData);
                      SystemToast.show(`扫码内容已复制: ${scanContent}`, this.getUIContext());
                    }
                  } else {
                    SystemToast.show('当前设备不支持扫码', this.getUIContext());
                  }
                } catch {
                  hilog.error(DOMAIN_NUMBER, TAG, '扫描启动失败');
                  SystemToast.showError('扫描启动失败', this.getUIContext());
                }
              }
            }
          ])
        }
      }

      // 搜索栏（对齐前端 SearchInput：前缀图标 + 实时过滤）
      SearchInput({
        value: this.searchKeyword,
        placeholder: '搜索会话…',
        onChange: (value: string) => {
          this.searchKeyword = value;
          this.applyFilter();
        }
      })
      // 对齐前端：搜索框距标题行 mt-3(12)、距页头下缘 pb-3.5(14)
      .margin({ top: DesignConstants.SPACING.MD, bottom: DesignConstants.SPACING.LG })

      // 宽屏（master-detail）提示：当前点击会话仍 push 独立页（保持聊天功能完整）
      if (useMasterDetail(this.currentBreakpoint, this.currentWidthVp)) {
        Row({ space: DesignConstants.SPACING.SM }) {
          LucideIcon({
            icon: AppIcon.INFO,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
            paletteRole: 'textSecondary'
          })
          Text('宽屏模式：点击左侧会话将在新页面打开聊天窗口')
            .fontSize(DesignConstants.FONT.SIZE.XS)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
            .fontColor(this.getCurrentThemePalette().textSecondary)
            .layoutWeight(1)
        }
        .width('100%')
        .padding({
          top: DesignConstants.SPACING.XS,
          bottom: DesignConstants.SPACING.SM
        })
      }

      // 内容区域
      if (this.isLoading) {
        // 骨架屏会话列表（对齐前端消息列表加载态；trailing lambda 组件包 Column 承载 layoutWeight）
        Column() {
          SkeletonShimmer({ active: true }) {
            Column() {
              // N2（对齐 fe ChatListBody）：在线条占位（eyebrow + 4×52 头像 + 昵称条），避免加载后列表下移
              Column() {
                Skeleton({ blockWidth: DesignConstants.SPACING.XXL, blockHeight: DesignConstants.FONT.SIZE.XS2, cornerRadius: DesignConstants.RADIUS.SM })
                Row({ space: DesignConstants.SPACING.LG }) {
                  ForEach([0, 1, 2, 3], (oi: number) => {
                    Column({ space: DesignConstants.SPACING.SM2 }) {
                      Skeleton({
                        blockWidth: DesignConstants.COMPONENT.AVATAR_SIZE.ONLINE_STRIP,
                        blockHeight: DesignConstants.COMPONENT.AVATAR_SIZE.ONLINE_STRIP,
                        cornerRadius: DesignConstants.RADIUS.FULL
                      })
                      Skeleton({ blockWidth: DesignConstants.LAYOUT.NICKNAME_MAX_WIDTH, blockHeight: DesignConstants.FONT.SIZE.XS, cornerRadius: DesignConstants.RADIUS.SM })
                    }
                    .alignItems(HorizontalAlign.Center)
                  }, (oi: number) => "online-skeleton-" + oi)
                }
                .margin({ top: DesignConstants.SPACING.MD })
              }
              .width('100%')
              .alignItems(HorizontalAlign.Start)
              .padding({ top: DesignConstants.SPACING.SM, bottom: DesignConstants.SPACING.LG })
              ForEach([0, 1, 2, 3, 4], (i: number) => {
                Row({ space: DesignConstants.SPACING.MD }) {
                  Skeleton({ blockWidth: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL, blockHeight: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL, cornerRadius: DesignConstants.RADIUS.FULL })
                  Column({ space: DesignConstants.SPACING.SM }) {
                    Skeleton({ blockWidth: '55%', blockHeight: DesignConstants.FONT.SIZE.MD, cornerRadius: DesignConstants.RADIUS.SM })
                    Skeleton({ blockWidth: '35%', blockHeight: DesignConstants.FONT.SIZE.XS, cornerRadius: DesignConstants.RADIUS.SM })
                  }
                  .alignItems(HorizontalAlign.Start)
                  .layoutWeight(1)
                }
                .width('100%')
                .padding({ top: DesignConstants.SPACING.MD, bottom: DesignConstants.SPACING.MD })
              }, (i: number) => `conv-skeleton-${i}`)
            }
            .width('100%')
          }
        }
        .width('100%')
        .layoutWeight(1)
      } else if (!this.hasData && this.errorMessage) {
        Refresh({ refreshing: $$this.isRefreshing, builder: RefreshIndicator }) {
          ErrorState({
            message: this.errorMessage,
            onRetry: () => { this.loadData(true); }
          })
        }
        .layoutWeight(1)
        .pullToRefresh(false)
        .refreshOffset(64)
        .onRefreshing(() => { this.loadData(true, true); })
        .transition(
          TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
            .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
        )
      } else if (!this.hasData) {
        Refresh({ refreshing: $$this.isRefreshing, builder: RefreshIndicator }) {
          // 空会话态（r48/r77）：不再悬挂「最近」标；「没有找到会话」是搜索无结果
          // 语义，误用于初始空列表——改「暂无消息」+「去附近看看」CTA 破冰
          // （对齐前端 bare 空态契约：裸图标 + muted 文案 + 主按钮）
          // 与 Web ChatListBody / Android MessagesScreen / 设计稿同文案；不再放「去附近看看」CTA
          EmptyState({
            icon: AppIcon.MESSAGE,
            title: '还没有会话',
            message: '和附近的人打个招呼，会话就会出现在这里。',
            bare: true
          })
        }
        .layoutWeight(1)
        .pullToRefresh(false)
        .refreshOffset(64)
        .onRefreshing(() => { this.loadData(true, true); })
        .transition(
          TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
            .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
        )
      } else {
        Refresh({ refreshing: $$this.isRefreshing, builder: RefreshIndicator }) {
          List() {
            // 过滤结果为空（对齐前端：无匹配会话空态）
            if (this.filteredChatItems.length === 0) {
              ListItem() {
                EmptyState({ icon: AppIcon.SEARCH, title: '没有找到会话', message: '换个关键词试试，或发起一个新会话。', bare: true })
                  .margin({ top: DesignConstants.SPACING.XXL })
              }
            }

            // 在线头像条
            if (this.filteredChatItems.length > 0 && this.getOnlineChats().length > 0) {
              ListItem() {
                this.buildOnlineAvatarsStrip()
              }
            }

            if (this.filteredChatItems.length > 0) {
              // "最近" 标签
              ListItem() {
                Text('最近')
                  .fontSize(DesignConstants.FONT.SIZE.XS2)
                  .fontColor(this.getCurrentThemePalette().textSecondary)
                  .textCase(TextCase.UpperCase)
                  .letterSpacing(DesignConstants.FONT.LETTER_SPACING.EYEBROW)
                  // 行高按前端全局 line-height:1.5 锁 15vp（10×1.5）；不锁则 ArkUI 默认行盒
                  // 只有 ~11.6vp，整段比前端矮 3.4vp
                  .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.XS2, DesignConstants.FONT.LINE_RATIO.DEFAULT))
                  // 对齐前端「最近」小标：px-4 mt-3 mb-1.5 + 列表 mt-1（横向留白由 PageShellContainer 提供）
                  .padding({
                    top: DesignConstants.SPACING.MD,
                    bottom: DesignConstants.SPACING.MD
                  })
              }
            }

            // 会话列表（对齐前端 ListContainer 嵌入式：无外框卡片，仅行间分割线）
            // LazyForEach 按可视区虚拟化；行间分割线交给 ListItemGroup.divider
            // 承担（原 ForEach 内手写的分割线 Row 已删除）。ListItemGroup 只包会话行，
            // 避免 List 级 divider 在空态/在线条/「最近」标签之间误画线。
            if (this.filteredChatItems.length > 0) {
              ListItemGroup() {
                LazyForEach(this.filteredChatDataSource, (item: ChatItem) => {
                  ListItem() {
                    this.buildChatItem(item)
                  }
                }, (item: ChatItem) => item.id + item.type)
              }
              .width('100%')
              // 内容软岛（对齐前端 ListContainer bordered）：最近会话收进一张 20 圆角软岛卡，
              // 行间不再画发丝分隔线——层级只由「surfaceIsland 表面 + 轻投影 + 岛内留白」表达。
              // 岛内 padding 8（web p-2）让行的按压填充离岛边 8；行本身不再带边框/圆角/投影。
              .padding(DesignConstants.SPACING.SM)
              .backgroundColor(this.getCurrentThemePalette().surfaceIsland)
              .borderRadius(DesignConstants.SHAPE.CARD)
              .shadow(this.getCurrentThemePalette().surfaceShadow)
              .clip(true)
            }

            if (this.isLoadingMore) {
              ListItem() {
                LoadingMoreIndicator()
                  .margin({ top: DesignConstants.SPACING.MD, bottom: DesignConstants.SPACING.MD })
              }
            }

            // Dock 覆盖内容的滚动净空：必须作为列表末尾占位项，禁止写成 List.padding——
            // ArkUI 会把列表内容裁剪在 padding 内，实测内容在 Dock 上方 45vp 处被截断（Dock 底下透不出内容），
            // 正是「内容显示被限制在 Dock 上方」的根因。末尾占位项只延长滚动范围，不裁剪可视区。
            if (this.filteredChatItems.length > 0) {
              ListItem() {
                Row()
                  .width('100%')
                  .height(SafeAreaUtils.resolveDockContentInset(this.safeAreaBottom))
              }
            }
          }
          .width('100%')
          .scrollBar(BarState.Off)
          .edgeEffect(EdgeEffect.None)
          // 与 ChatPage 会话/消息列表同档预加载
          .cachedCount(8)
          .onReachEnd(() => { this.loadMore(); })
        }
        .layoutWeight(1)
        .pullToRefresh(false)
        .refreshOffset(64)
.onRefreshing(() => { this.loadData(true, true); })
        .opacity(this.enterOpacity)
        .translate({ y: this.enterOffset })
        .transition(
          TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
            .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
        )
      }
    }
    .width('100%')
    .height('100%')
  }

  // 删除会话 / 退出群组二次确认
  SystemDialog({
    visible: this.showDeleteChatConfirm,
    title: this.pendingDeleteChat?.type === 'group' ? '退出群组' : '删除会话',
    description: this.pendingDeleteChat?.type === 'group' ?
      '退出后将不再接收该群组的消息' : '删除后该会话将从消息列表移除',
    confirmText: this.pendingDeleteChat?.type === 'group' ? '退出群组' : '删除',
    confirmVariant: 'danger',
    onCancel: () => {
      this.showDeleteChatConfirm = false;
      this.pendingDeleteChat = null;
    },
    onConfirm: () => {
      const target = this.pendingDeleteChat;
      this.showDeleteChatConfirm = false;
      this.pendingDeleteChat = null;
      if (target) {
        this.deleteChat(target);
      }
    }
  })
  }
  }

  @Builder
  buildOnlineAvatarsStrip() {
    // 对齐前端 OnlineStrip（lg）：eyebrow「在线」+ 52px 头像（2px accent 描边）+ 在线点 + 昵称
    Column() {
      Text('在线')
        .fontSize(DesignConstants.FONT.SIZE.XS2)
        .fontColor(this.getCurrentThemePalette().textSecondary)
        .textCase(TextCase.UpperCase)
        .letterSpacing(DesignConstants.FONT.LETTER_SPACING.EYEBROW)
        .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.XS2, DesignConstants.FONT.LINE_RATIO.DEFAULT))
        .padding({ bottom: DesignConstants.SPACING.MD })

      Scroll() {
        Row({ space: DesignConstants.SPACING.LG }) {
          ForEach(this.getOnlineChats(), (chat: ChatItem) => {
            Pressable({ onPress: () => {
              this.enterChat(chat);
            } }) {
              Column({ space: DesignConstants.SPACING.SM2 }) {
                // 对齐前端 OnlineStrip(lg)：52 外框 = 2 描边 + 2 间隙 + 44 头像
                // （前端 Avatar size=52 + padding:2px + border-width-strong）
                Column() {
                  SystemAvatar({
                    decorative: true,
                    avatarUrl: chat.avatarUrl,
                    name: chat.name,
                    avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL_PLUS,
                    shape: 'circle',
                    isOnline: true,
                    onlineDotSize: DesignConstants.COMPONENT.ONLINE_DOT_LG
                  })
                }
                .width(DesignConstants.COMPONENT.AVATAR_SIZE.ONLINE_STRIP)
                .height(DesignConstants.COMPONENT.AVATAR_SIZE.ONLINE_STRIP)
                .borderRadius(DesignConstants.RADIUS.FULL)
                .border({ width: DesignConstants.BORDER_WIDTH.STRONG, color: this.getCurrentThemePalette().accentBackground })
                .padding(DesignConstants.SPACING.HALF)
                .justifyContent(FlexAlign.Center)

                Text(chat.name)
                  .fontSize(DesignConstants.FONT.SIZE.XS)
                  .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
                  .fontColor(this.getCurrentThemePalette().textSecondary)
                  .maxLines(1)
                  .textOverflow({ overflow: TextOverflow.Ellipsis })
                  .constraintSize({ maxWidth: DesignConstants.LAYOUT.NICKNAME_MAX_WIDTH })
              }
              .alignItems(HorizontalAlign.Center)
            }
          }, (chat: ChatItem) => chat.id + chat.type)
        }

      }
      .scrollable(ScrollDirection.Horizontal)
      .scrollBar(BarState.Off)
      // 不设 maxHeight：条目高 = 52 头像 + gap 6 + 昵称行高 15 ≈ 73（对齐前端
      // 76.66），旧值 62 会把昵称裁掉
      .padding({ bottom: DesignConstants.SPACING.XS })
    }
    .width('100%')
    // 对齐前端 OnlineStrip 外层 px-4 pt-2 与 strip 自身 mb-4（横向留白由 PageShellContainer 提供）
    .padding({ top: DesignConstants.SPACING.SM, bottom: DesignConstants.SPACING.LG })
  }

  // 私聊对端在线（群聊无 presence 语义，恒 false；对齐前端 ChatListItem online 点）
  private isChatOnline(item: ChatItem): boolean {
    if (item.type !== 'private') return false;
    return (item.data as PrivateChatItem).presence_status === 'online';
  }

  @Builder
  buildChatItem(item: ChatItem) {
    // 对齐前端 ChatListItem（移动端）：头像 44 + gap-3(12) + 行内 px-4 py-3(16/12)；
    // 首行昵称 14（未读 semibold）+ 时间 11，次行预览 12 + 未读徽章 20/11。
    Row({ space: DesignConstants.SPACING.MD }) {
      // 头像 44（无描边）+ 在线角标 10（OnlineDot md）；群聊无 presence 语义不画点
      // C89：按行类型分档 —— 私聊 44 圆 / 群聊 44 圆角方（shape 'square' → RADIUS.SM=12，对齐 Figma
      // 群聊头像 1299:2694 r12）+ 右下 16 群聊徽标（对齐 Figma 1299:2699 徽标；Web GroupChatBadge / Android ic_badge_group）
      SystemAvatar({
        decorative: true,
        avatarUrl: item.avatarUrl,
        name: item.name,
        avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL_PLUS,
        shape: item.type === 'group' ? 'square' : 'circle',
        showGroupBadge: item.type === 'group',
        isOnline: this.isChatOnline(item),
        onlineDotSize: DesignConstants.COMPONENT.ONLINE_DOT_MD
      })

      Column({ space: DesignConstants.SPACING.XS }) {
        Row() {
          Row({ space: DesignConstants.SPACING.XS }) {
            Text(item.name)
              .fontSize(DesignConstants.FONT.SIZE.MD) // 14 对齐前端 text-md
              .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.MD))
              // 未读 semibold / 已读 medium（对齐前端 font-semibold 与 font-medium）
              .fontWeight(item.unreadCount > 0 ? DesignConstants.FONT.WEIGHT.SEMIBOLD : DesignConstants.FONT.WEIGHT.MEDIUM)
              .fontColor(this.getCurrentThemePalette().textPrimary)
              .maxLines(1)
              .textOverflow({ overflow: TextOverflow.Ellipsis })
              // 昵称收缩、Pin 紧跟其后（web：昵称 + 静态身份标识同一簇，不被推到行尾）
              .flexShrink(1)
            if (item.isPinned) {
              LucideIcon({
                icon: AppIcon.PIN_FILL,
                iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS, // 14 对齐前端 size-3.5
                paletteRole: 'accent'
              })
            }
          }
          .layoutWeight(1)

          Text(this.formatTime(item.lastTime))
            .fontSize(DesignConstants.FONT.SIZE.XS) // 11 对齐前端 text-caption
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
            .fontWeight(DesignConstants.FONT.WEIGHT.REGULAR) // C86：显式锁 400（ArkUI 默认即 Regular，但会话行时间字重属 canonical 档位，不留给默认值漂移）
            .fontColor(this.getCurrentThemePalette().textSecondary)
            .margin({ left: DesignConstants.SPACING.SM })
        }
        .width('100%')

        Row() {
          Text(item.lastMessage || '暂无消息')
            .fontSize(DesignConstants.FONT.SIZE.SM) // 12 对齐前端 text-sm 预览
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            // 未读预览升主文字色（对齐前端预览在未读/已读两档的对比度差异）
            .fontColor(item.unreadCount > 0 ? this.getCurrentThemePalette().textPrimary : this.getCurrentThemePalette().textSecondary)
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
            .layoutWeight(1)

          // 未读徽章回到次行右端（对齐前端 ChatListItem：日期在首行右端、徽章在次行右端）
          if (item.unreadCount > 0) {
            Row() {
              Text(item.unreadCount > 99 ? '99+' : `${item.unreadCount}`)
                .fontSize(DesignConstants.FONT.SIZE.XS2) // 10 对齐前端 text-xxs
                .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
                .fontColor(this.getCurrentThemePalette().accentText)
                .maxLines(1)
                .lineHeight(DesignConstants.FONT.SIZE.XS2) // leading-none：行高锁字号防下沉
            }
            .constraintSize({ minWidth: DesignConstants.LAYOUT.UNREAD_BADGE_SIZE })
            .height(DesignConstants.LAYOUT.UNREAD_BADGE_SIZE)
            // 徽章内距对齐 web UnreadBadge（h-5 px-2：20 高、左右 8）
            .padding({ left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM })
            .borderRadius(DesignConstants.RADIUS.FULL)
            .backgroundColor(this.getCurrentThemePalette().accentBackground)
            .justifyContent(FlexAlign.Center)
            .margin({ left: DesignConstants.SPACING.SM })
          }
        }
        .width('100%')
      }
      .layoutWeight(1)
      .alignItems(HorizontalAlign.Start)
    }
    .width('100%')
    // 行只承担按压反馈：常态透明（岛表面透出）、按压 surfaceSubtle、高亮圆角 16
    // （对齐前端 ListItem 岛内行 rounded-md）。置顶行不再常驻底色——否则列表会读成
    // 「一行一张卡」，置顶语义只留在昵称旁的 Pin 图标。
    .padding({
      left: DesignConstants.SPACING.LG,
      // 尾部时间/未读徽标距行右缘 12（对齐 Figma 934:34 与 Web pr-3）
      right: DesignConstants.SPACING.MD,
      top: DesignConstants.SPACING.MD,
      bottom: DesignConstants.SPACING.MD
    })
    .borderRadius(DesignConstants.RADIUS.MD)
    .backgroundColor(this.pressedChatKey === this.getChatKey(item) ?
      this.getCurrentThemePalette().surfaceSubtle : DesignConstants.COLOR.TRANSPARENT)
    .opacity(this.isChatDeleting(item) ? DesignConstants.OPACITY.LOADING : 1)
    .onTouch((event: TouchEvent) => {
      if (event.type === TouchType.Down) {
        this.pressedChatKey = this.getChatKey(item);
      } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
        this.pressedChatKey = '';
      }
    })
    .onClick(() => {
      if (this.isChatDeleting(item)) {
        return;
      }
      this.enterChat(item);
    })
    // 复合行无障碍语义：昵称 + 未读数 + 最后一条消息（读屏一次读完，不逐个节点播报）
    .accessibilityGroup(true)
    .accessibilityText(`${item.name}${item.unreadCount > 0 ? `，${item.unreadCount} 条未读` : ''}，最后消息：${item.lastMessage || '暂无消息'}`)
    // 长按弹上下文菜单（原 bindMenu 点击即弹，与行 onClick「点一下同时进聊天+弹菜单」冲突）
    .bindContextMenu(this.buildChatRowMenu(item), ResponseType.LongPress)
  }

  @Builder
  private buildChatRowMenu(item: ChatItem) {
    Menu() {
      MenuItem({
        content: item.isPinned ? '取消置顶' : '置顶'
      })
        .onClick(() => { this.togglePin(item); })
      MenuItem({
        content: item.type === 'group' ? '退出群组' : '删除'
      })
        .onClick(() => {
          this.pendingDeleteChat = item;
          this.showDeleteChatConfirm = true;
        })
    }
  }
}
