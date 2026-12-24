/**
 * 通知中心（HTTP + WebSocket 联动）
 */
import { NotificationSyncService } from '../core/services/NotificationSyncService';
import { ApiClient } from '../core/api/ApiClient';
import { GroupInviteItem, NotifyItem, NotifyPayload, NotifyType, SystemAnnouncementItem, UserInfo } from '../core/types/api';
import { SystemIcon, AppIcon } from './SystemIcon';
import { SystemButton } from './SystemButton';
import { TabsPillGroup, TabItem } from './TabsPillGroup';
import { AppRouter, AnnouncementsRouteParam, GroupDetailRouteParam, MomentDetailRouteParam, ProfileRouteParam } from '../core/router/AppRouter';
import { PageNames } from '../constants/AppConstants';
import { SystemToast } from './SystemToast';
import { LoginPromptView } from './LoginPromptView';
import { SystemAvatar } from './SystemAvatar';
import { BackToTopButton } from './BackToTopButton';
import { SurfaceIconButton } from './SurfaceIconButton';
import { SystemDialog } from './SystemDialog';
import { AccessibilityManager } from '../core/accessibility/AccessibilityManager';
import { MotionUtil } from '../core/accessibility/MotionUtil';
import { DesignConstants, lineHeightFor } from '../constants/DesignConstants';
import { AppThemeVisuals } from '../core/theme/AppThemeVisuals';
import { curves } from '@kit.ArkUI';
import { SmartNotificationService, NotificationEvent, SmartNotification } from '../core/services/SmartNotificationService';
import { EmptyState, LoadingMoreIndicator, RefreshIndicator } from './EmptyState';
import { Skeleton } from './states/Skeleton';
import { SkeletonShimmer } from './states/SkeletonShimmer';
import { SearchInput } from './SearchInput';
import { AppThemeManager } from '../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../core/theme/AppThemeTypes';
import { LucideIcon } from '../components/LucideIcon';
import { MediaUrlUtil } from '../core/utils/MediaUrlUtil';
import { ImageUrlUtil } from '../core/utils/ImageUrlUtil';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { common } from '@kit.AbilityKit';

const DOMAIN_NUMBER: number = 0xFF13;
const TAG: string = 'NotificationCenter';

// 过滤维度对齐前端 /notify FILTER_TABS（全部/点赞/关注/评论/附近）：
// 按「语义类型」分栏，而非「业务域」——域分组（互动/群组/举报/系统）是桌面 Rail 的视角，
// 移动端 TabBar 只给 5 项，两端信息架构必须一致。
type NotificationFilterKey = 'all' | 'unread' | 'reaction' | 'follow' | 'comment' | 'nearby' | 'announcement';

/**
 * 列表条目：kind='header' 是卡外的分区标题（页面画布上），kind='group' 是收在
 * 软岛卡里的通知行集合。List 里用一条扁平条目流承载，标题与卡片才能交替出现
 * （对齐 web /notify：SectionHead 在卡外，ListContainer 是卡）。
 */
interface NotificationListEntry {
  key: string;
  // announcements：平台公告卡区（置顶，仅「全部」档且无搜索词时展示）
  kind: 'header' | 'group' | 'announcements';
  label: string;
  count: number;
  showBell: boolean;
  items: NotifyItem[];
}

class NotificationFilterOption {
  key: string = '';
  label: string = '';
  constructor(key: string, label: string) {
    this.key = key;
    this.label = label;
  }
}

@Component
export struct NotificationCenter {
  @StorageLink('isLoggedIn') private isLoggedIn: boolean = false;
  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;
  onClose?: () => void;
  @State private visibleNotifications: NotifyItem[] = [];
  @State private selectedFilter: NotificationFilterKey = 'all';
  /** 平台公告（H-06，对齐 Web #387 AnnouncementCards；/system/announcements/fetch 公开节点） */
  @State private announcements: SystemAnnouncementItem[] = [];
  /**
   * C113：待处理入群邀请（画布 1299:3541-3555 的「入群邀请」分组卡片数据源）。
   * 走 groups/invites/fetch_received（缺省 pending），与 Web listMyInvites / Android receivedInvites 同源；
   * 此前鸿蒙从通知流里挑邀请通知 → 会渲染已过期 / 已处理的邀请（服务端只允许处理 pending 邀请）。
   */
  @State private invites: GroupInviteItem[] = [];
  /** C113：已处理的邀请 id：接受 / 拒绝成功后同步移除对应通知行（Web removeInvite / Android 同口径）。 */
  @State private handledInviteIds: string[] = [];
  @State private isLoading: boolean = false;
  @State private enterOpacity: number = 1;
  @State private enterOffset: number = 0;
  @State private showBackToTop: boolean = false;
  @State private viewportHeight: number = 0;
  private backToTopScroller: Scroller = new Scroller();
  private enterPlayed: boolean = false;

  @State private isRefreshing: boolean = false;
  @State private isLoadingMore: boolean = false;
  @State private hasMore: boolean = false;
  @State private errorMessage: string = '';
  @State private actionLoadingIds: string[] = [];
  // 全部已读确认弹窗（对齐全站 SystemDialog 范式，替代系统 showAlertDialog）
  @State private markAllDialogVisible: boolean = false;
  // 搜索：通知契约无 keyword 参数，搜索时先加载完全部分页（最多 10 页）再本地筛选。
  @State private searchKeyword: string = '';
  @State private searchLoadingAll: boolean = false;
  // applyFilter 结果版本：过滤后行集合变化但分组键可能不变（搜索词先于防抖筛选写入），
  // 需在键里带版本强制重建 List 分组内容，否则复用上一批行
  @State private listVersion: number = 0;
  @State private searchError: string = '';
  private searchTimer: number = -1;
  @State private pressedNotificationId: string = '';

  private syncService = NotificationSyncService.getInstance();
  private accessibilityManager = AccessibilityManager.getInstance();
  private smartNotificationService = SmartNotificationService.getInstance();
  private filterOptions: NotificationFilterOption[] = [
    new NotificationFilterOption('all', '全部'),
    // 未读档对齐 Web /notify（spec FetchNotifyRequest.is_read）：只保留未读通知
    new NotificationFilterOption('unread', '未读'),
    // 点赞语义 = reaction_added（契约已删 moment_liked），Tab 文案对齐前端「点赞」
    new NotificationFilterOption('reaction', '点赞'),
    new NotificationFilterOption('follow', '关注'),
    new NotificationFilterOption('comment', '评论'),
    new NotificationFilterOption('nearby', '附近'),
    new NotificationFilterOption('announcement', '公告')
  ];

  private syncListener: (() => void) | null = null;
  private notificationCreatedListener: ((event: NotificationEvent, notification: SmartNotification, extra?: Object) => void) | null = null;

  /**
   * 分组对齐前端 /notify：入群邀请 → 新消息（未读）→ 已读。
   * 原实现按「今天 / 昨天 / 更早」时间分组，信息架构与 web 不同：同一屏既读不出
   * 「哪条还没处理」，也读不出「哪些是新消息」。
   * 每个分区输出两条：卡外标题 + 收行的软岛卡。
   */
  /** 平台公告：公开节点，未登录也能读；失败静默（公告区不阻塞通知流）。 */
  private async loadAnnouncements(): Promise<void> {
    try {
      const res = await ApiClient.getSystemAnnouncements({});
      if (res.code === 0 && res.data) {
        this.announcements = res.data.items ?? [];
      }
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, '公告加载失败');
    }
  }

  /**
   * C113：待处理入群邀请（缺省 pending）。
   * 与 Web listMyInvites / Android receivedInvites 同源。
   * 加载失败必须可见：通知行已无行内接受 / 拒绝（动作只在「入群邀请」卡片上），
   * 静默失败会让用户误以为没有待处理邀请（Web / Android 同口径）。
   */
  private async loadInvites(): Promise<void> {
    try {
      const res = await ApiClient.getGroupInvites({});
      if (res.code === 0 && res.data) {
        this.invites = res.data.items ?? [];
      } else {
        hilog.warn(DOMAIN_NUMBER, TAG, '入群邀请加载失败');
        SystemToast.showError(res.message || '入群邀请加载失败，请稍后重试', this.getUIContext());
      }
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, '入群邀请加载失败');
      SystemToast.showError('入群邀请加载失败，请稍后重试', this.getUIContext());
    }
  }

  private buildNotificationListEntries(): NotificationListEntry[] {
    const unread: NotifyItem[] = [];
    const read: NotifyItem[] = [];
    for (const notification of this.visibleNotifications) {
      // C113：邀请通知行回到「新消息 / 已读」（画布 1299:3615-3618 同），不再被抽进邀请分组：
      // 邀请分组改为「待处理邀请卡片」（fetch_received pending），行内不再带接受 / 拒绝（画布同）。
      if (this.isHandledInvite(notification)) {
        continue;
      }
      if (!notification.is_read) {
        unread.push(notification);
      } else {
        read.push(notification);
      }
    }
    if (this.selectedFilter === 'announcement') {
      const visible = this.visibleAnnouncements();
      return visible.length > 0 ? [{
        key: `announcement-${this.listVersion}`,
        kind: 'announcements',
        label: '平台公告',
        count: visible.length,
        showBell: false,
        items: []
      }] : [];
    }
    const entries: NotificationListEntry[] = [];
    const pushSection = (key: string, label: string, items: NotifyItem[], showBell: boolean): void => {
      // key 带 selectedFilter + 搜索词：切分类/改搜索词时强制重建 ListItemGroup，
      // 否则 ArkUI 复用旧分组内容（搜索后仍渲染上一批行）
      const scoped = `${this.selectedFilter}-${this.searchKeyword.trim()}-${this.listVersion}-${key}`;
      entries.push({ key: `${scoped}-header`, kind: 'header', label: label, count: items.length, showBell: showBell, items: [] });
      entries.push({ key: scoped, kind: 'group', label: label, count: items.length, showBell: showBell, items: items });
    };
    if (unread.length > 0) {
      pushSection('unread', '新消息', unread, true);
    }
    if (read.length > 0) {
      pushSection('read', '已读', read, false);
    }

    return entries;
  }

  /** 公告档本地过滤：公告不参与通知搜索接口，复用搜索框做标题/内容匹配。 */
  private visibleAnnouncements(): SystemAnnouncementItem[] {
    const keyword = this.searchKeyword.trim().toLowerCase();
    if (!keyword) {
      return this.announcements;
    }
    return this.announcements.filter((item: SystemAnnouncementItem) =>
      item.title.toLowerCase().includes(keyword) || item.content.toLowerCase().includes(keyword)
    );
  }

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  aboutToAppear() {
    this.attachSyncListener();
    void this.loadAnnouncements();
    this.refreshNotifications();
    this.setupNotificationListener();
  }

  aboutToDisappear() {
    if (this.syncListener) {
      this.syncService.unsubscribe(this.syncListener);
      this.syncListener = null;
    }
    if (this.notificationCreatedListener) {
      this.smartNotificationService.removeEventListener(NotificationEvent.CREATED, this.notificationCreatedListener);
      this.notificationCreatedListener = null;
    }
  }

  private attachSyncListener(): void {
    if (this.syncListener) {
      return;
    }
    this.syncListener = () => {
      this.applyFilter();
      this.hasMore = this.syncService.hasMoreData();
      this.errorMessage = this.syncService.getLastError();
    };
    this.syncService.subscribe(this.syncListener);
  }

  private setupNotificationListener(): void {
    this.notificationCreatedListener = () => {
      if (!this.isLoading && !this.isRefreshing) {
        this.refreshNotifications();
      }
    };
    this.smartNotificationService.addEventListener(NotificationEvent.CREATED, this.notificationCreatedListener);
  }

  private async refreshNotifications(): Promise<void> {
    if (this.isLoading) {
      return;
    }

    // 公告、待处理邀请与通知流一起刷新（各自失败互不影响）
    void this.loadAnnouncements();
    void this.loadInvites();
    this.isLoading = true;
    this.errorMessage = '';

    try {
      await this.syncService.refresh();
      await this.syncService.syncUnreadCount();
      this.applyFilter();
      this.hasMore = this.syncService.hasMoreData();
    } catch (error) {
      const message = error instanceof Error ? error.message : '加载通知失败';
      if (this.visibleNotifications.length === 0) {
        this.errorMessage = message;
      }
      SystemToast.showError(message, this.getUIContext());
    } finally {
      this.isLoading = false;
      this.resetContentEnter();
      this.playContentEnter();
      this.isRefreshing = false;
    }
  }

  private matchNotification(notification: NotifyItem, keyword: string): boolean {
    const hay = [
      this.buildNotificationTitle(notification),
      this.buildNotificationMessage(notification),
      notification.type
    ].join(' ').toLowerCase();
    return hay.includes(keyword.toLowerCase());
  }

  private onSearchChange(value: string): void {
    this.searchKeyword = value;
    if (this.searchTimer >= 0) {
      clearTimeout(this.searchTimer);
      this.searchTimer = -1;
    }
    const keyword = value.trim();
    if (!keyword) {
      this.searchError = '';
      this.searchLoadingAll = false;
      this.applyFilter();
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.searchTimer = -1;
      void this.runSearch(keyword);
    }, 350);
  }

  private async runSearch(keyword: string): Promise<void> {
    this.searchLoadingAll = true;
    this.searchError = '';
    try {
      // 契约无 keyword：先把分页拉完（上限 10 页），再交给 applyFilter 统一做类型 + 关键词筛选
      let pages = 0;
      while (this.syncService.hasMoreData() && pages < 10) {
        await this.syncService.loadMore();
        pages++;
      }
      this.applyFilter();
    } catch (error) {
      this.searchError = error instanceof Error ? error.message : '搜索通知失败';
    } finally {
      this.searchLoadingAll = false;
    }
  }

  private async loadMoreNotifications(): Promise<void> {
    if (this.isLoadingMore || !this.hasMore || this.searchKeyword.trim()) {
      return;
    }

    this.isLoadingMore = true;
    try {
      await this.syncService.loadMore();
      this.applyFilter();
      this.hasMore = this.syncService.hasMoreData();
    } catch (error) {
      const message = error instanceof Error ? error.message : '加载更多通知失败';
      SystemToast.showError(message, this.getUIContext());
    } finally {
      this.isLoadingMore = false;
    }
  }

  private applyFilter(): void {
    const items = this.syncService.getNotifications();
    // 同 notification_id 去重：分页/WS 合并边界可能重复推送同一通知
    const seen: Set<string> = new Set<string>();
    const deduped = items.filter((item: NotifyItem) => {
      if (seen.has(item.notify_id)) {
        return false;
      }
      seen.add(item.notify_id);
      return true;
    });
    let filtered = deduped;

    if (this.selectedFilter === 'unread') {
      filtered = deduped.filter(item => !item.is_read);
    } else if (this.selectedFilter !== 'all') {
      filtered = deduped.filter(item => this.mapTypeToCategory(item.type) === this.selectedFilter);
    }
    const keyword = this.searchKeyword.trim();
    if (keyword) {
      filtered = filtered.filter(item => this.matchNotification(item, keyword));
    }

    this.visibleNotifications = filtered;
    this.listVersion++;
  }

  private onFilterSelected(filter: NotificationFilterKey): void {
    if (this.selectedFilter === filter) {
      return;
    }
    this.selectedFilter = filter;
    this.applyFilter();
  }

  private async onMarkAllRead(): Promise<void> {
    try {
      await this.syncService.markAllAsRead();
      await this.syncService.syncUnreadCount();
      this.applyFilter();
      SystemToast.showSuccess('已全部标记为已读', this.getUIContext());
    } catch (error) {
      const message = error instanceof Error ? error.message : '标记失败';
      SystemToast.showError(message, this.getUIContext());
    }
  }

  private async onMarkRead(notification: NotifyItem): Promise<void> {
    if (notification.is_read) {
      return;
    }
    try {
      await this.syncService.markAsRead([notification.notify_id]);
      await this.syncService.syncUnreadCount();
      this.applyFilter();
      await this.accessibilityManager.announceText('通知已标记为已读');
    } catch (error) {
      const message = error instanceof Error ? error.message : '标记失败';
      SystemToast.showError(message, this.getUIContext());
    }
  }

  private async handleNotificationClick(notification: NotifyItem): Promise<void> {
    await this.onMarkRead(notification);
    if (this.navigateByNotification(notification)) {
      if (this.onClose) {
        this.onClose();
      }
      return;
    }
    const message = this.buildNotificationMessage(notification);
    if (message.trim().length > 0) {
      SystemToast.showInfo(message, this.getUIContext());
    }
  }

  private navigateByNotification(notification: NotifyItem): boolean {
    switch (notification.type) {
      case 'new_follower':
      case 'mutual_follow': {
        const userId = notification.payload?.actor?.user_id ?? notification.payload?.user?.user_id ?? '';
        if (!userId) return false;
        const params = new ProfileRouteParam();
        params.userId = userId;
        AppRouter.push(PageNames.PROFILE, params);
        return true;
      }
      case 'moment_commented':
      case 'comment_reply':
      case 'mentioned': {
        const momentId = notification.payload?.moment_id ?? '';
        if (!momentId) return false;
        const params = new MomentDetailRouteParam();
        params.momentId = momentId;
        AppRouter.push(PageNames.MOMENT_DETAIL, params);
        return true;
      }
      case 'reaction_added': {
        // 表情反应目标可能是 moment/comment/message；仅 moment 可直达详情
        if (notification.payload?.target_type !== 'moment') {
          return false;
        }
        const targetMomentId = notification.payload?.target_id ?? '';
        if (!targetMomentId) return false;
        const params = new MomentDetailRouteParam();
        params.momentId = targetMomentId;
        AppRouter.push(PageNames.MOMENT_DETAIL, params);
        return true;
      }
      case 'nearby_new_moment': {
        const momentId = notification.payload?.moment_id ?? '';
        if (!momentId) return false;
        const params = new MomentDetailRouteParam();
        params.momentId = momentId;
        AppRouter.push(PageNames.MOMENT_DETAIL, params);
        return true;
      }
      case 'group_invite_received':
      case 'group_mentioned':
      case 'group_application_received':
      case 'group_application_accepted':
      case 'group_application_rejected': {
        const groupId = notification.payload?.group_id ?? '';
        if (!groupId) return false;
        const params = new GroupDetailRouteParam();
        params.groupId = groupId;
        AppRouter.push(PageNames.GROUP_DETAIL, params);
        return true;
      }
      case 'system_announcement': {
        const params = new AnnouncementsRouteParam();
        params.focusAnnouncementId = notification.payload?.announcement_id ?? '';
        AppRouter.push(PageNames.ANNOUNCEMENTS, params);
        return true;
      }
      default:
        return false;
    }
  }

  private isActionLoading(notificationId: string): boolean {
    return this.actionLoadingIds.includes(notificationId);
  }

  private setActionLoading(notificationId: string, loading: boolean): void {
    if (loading) {
      if (!this.actionLoadingIds.includes(notificationId)) {
        this.actionLoadingIds = [...this.actionLoadingIds, notificationId];
      }
      return;
    }
    this.actionLoadingIds = this.actionLoadingIds.filter((id: string) => id !== notificationId);
  }

  private canHandleGroupApplication(notification: NotifyItem): boolean {
    return notification.type === 'group_application_received' && !!notification.payload?.application_id;
  }

  private async handleGroupApplicationAction(notification: NotifyItem, action: 'approve' | 'reject'): Promise<void> {
    if (!this.canHandleGroupApplication(notification) || this.isActionLoading(notification.notify_id)) {
      return;
    }
    const applicationId = notification.payload?.application_id ?? '';
    const groupId = notification.payload?.group_id ?? '';
    if (!applicationId || !groupId) {
      SystemToast.showWarning('申请信息缺失，无法处理', this.getUIContext());
      return;
    }
    this.setActionLoading(notification.notify_id, true);
    try {
      const response = action === 'approve'
        ? await ApiClient.approveGroupApplication({ group_id: groupId, application_id: applicationId })
        : await ApiClient.rejectGroupApplication({ group_id: groupId, application_id: applicationId });
      if (response.code !== 0) {
        SystemToast.showError(response.message || (action === 'approve' ? '批准申请失败' : '拒绝申请失败'), this.getUIContext());
        return;
      }
      await this.onMarkRead(notification);
      SystemToast.showSuccess(action === 'approve' ? '已批准入群申请' : '已拒绝入群申请', this.getUIContext());
      await this.refreshNotifications();
    } catch (error) {
      const message = error instanceof Error ? error.message : (action === 'approve' ? '批准申请失败' : '拒绝申请失败');
      SystemToast.showError(message, this.getUIContext());
    } finally {
      this.setActionLoading(notification.notify_id, false);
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

  private updateBackToTop(): void {
    const offset: OffsetResult | undefined = this.backToTopScroller.currentOffset();
    const y: number = offset ? offset.yOffset : 0;
    const threshold: number = this.viewportHeight > 0 ? this.viewportHeight * 1.5 : 1200;
    const next: boolean = y > threshold;
    if (next !== this.showBackToTop) {
      this.showBackToTop = next;
    }
  }

  private scrollToTop(): void {
    this.showBackToTop = false;
    this.backToTopScroller.scrollTo({
      xOffset: 0,
      yOffset: 0,
      animation: { duration: MotionUtil.reduced() ? 0 : 300, curve: Curve.EaseInOut }
    });
  }

  @Builder
  private buildBackToTopOverlay() {
    BackToTopButton({
      visible: this.showBackToTop,
      onTap: () => { this.scrollToTop(); }
    })
      .margin({ right: DesignConstants.SPACING.LG, bottom: DesignConstants.SPACING.XXL })
  }

  build() {
    Column({ space: DesignConstants.SPACING.LG }) {
      // 标题栏（对齐 web /notify PageHeader）：36 圆返回钮 + 标题 20/600 +
      // 未读胶囊（web subtitle pill）+ 右侧「全部已读」安静动作
      Row({ space: DesignConstants.SPACING.MD }) {
        if (this.onClose) {
          // 返回钮统一走 SurfaceIconButton（36 圆钮 + 发丝描边 + 轻投影 + 44 热区 + 无障碍名）
          SurfaceIconButton({
            icon: AppIcon.BACK,
            kind: 'surface',
            buttonSize: 42,
            glyphSize: 20,
            accessibilityLabel: '返回',
            onPress: () => {
              if (this.onClose) {
                this.onClose();
              }
            }
          })
        }

        Column({ space: DesignConstants.SPACING.XS }) {
          Text('通知')
            .fontSize(DesignConstants.FONT.SIZE.XL)
            .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
            .fontColor(this.getPalette().textPrimary)
        }
        .alignItems(HorizontalAlign.Start)
        .layoutWeight(1)

        if (this.getUnreadCount() > 0) {
          SystemButton({
            label: '全部已读',
            icon: AppIcon.CHECK_ALL,
            showIcon: true,
            // web 是安静的文字 + 图标动作（trailing soft/ghost），不是页头主操作
            variant: 'ghost',
            buttonSize: 'small',
            // 批量标记不可撤销：二次确认防误触
            onPress: () => {
              this.markAllDialogVisible = true;
            }
          })
        }
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)
      .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG })

      // 搜索框（通知数量多时快速定位；契约无 keyword：加载全部分页后本地筛选）
      if (this.isLoggedIn && (this.visibleNotifications.length > 0 || this.searchKeyword.trim().length > 0)) {
        SearchInput({
          value: this.searchKeyword,
          placeholder: '搜索通知内容 / 用户 / 类型…',
          showClearButton: true,
          onChange: (value: string) => { this.onSearchChange(value); }
        })
          .margin({
            left: DesignConstants.SPACING.LG,
            right: DesignConstants.SPACING.LG,
            bottom: DesignConstants.SPACING.MD
          })
      }

      // 过滤器标签（游客态隐藏，对齐 web 通知访客引导无筛选行）
      if (this.isLoggedIn) {
        TabsPillGroup({
          variant: 'text',
          tabs: this.filterOptions.map((filter: NotificationFilterOption) => ({
            label: filter.label,
            count: filter.key === 'all' ? this.getUnreadCount() : undefined
          } as TabItem)),
          activeIndex: this.filterOptions.findIndex((filter: NotificationFilterOption) => filter.key === this.selectedFilter),
          actions: {
            onChange: (index: number) => {
              const option = this.filterOptions[index];
              if (option) {
                this.onFilterSelected(option.key as NotificationFilterKey);
              }
            }
          }
        })
          .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG, bottom: DesignConstants.SPACING.SM })
      }

// C113：入群邀请卡片区（画布 1299:3541-3555）
      // 独立于通知 List：本页卡片放在通知 List 内时其 Button 点击无响应（端上实测：
      // 同页页头「全部已读」Button 可点、List 内通知行 onClick 可点）；
      // C114 更正：该现象只在本页观察到，群页同结构按钮可点，成因未定位，故不作框架级结论；
      // 故把邀请卡放到 List 之外；Web InvitesPendingCard 与画布亦都是「邀请卡在上、通知列表在下」的独立区块。
      if (this.invites.length > 0 && this.selectedFilter !== 'announcement') {
        this.buildInviteCardsSection()
      }

      // 内容区域
      if (!this.isLoggedIn) {
        // 游客态：对齐 web /notify 的 NeedsAuthNotice 内联引导，而不是把 10100 当普通错误
        LoginPromptView({
          title: '登录后查看通知',
          subtitle: '收到的点赞、评论与关注会出现在这里',
          icon: AppIcon.PERSON,
          loginAction: '查看通知',
          highlights: [
            { icon: AppIcon.HEART, text: '谁点赞了你的瞬间' },
            { icon: AppIcon.PERSON_ADD, text: '新的关注与互相关注' },
            { icon: AppIcon.GROUP, text: '入群邀请与群申请结果' }
          ]
        })
          .layoutWeight(1)
      } else if (this.isLoading && this.visibleNotifications.length === 0) {
        // 列表型首屏等待用骨架屏（对齐首页 feed 骨架），与通知行同几何：
        // 软岛卡 + 44 头像 + 两行文字条（14/11），行内 16/14、行间距 2，与真实行一致。
        // 仅在尚无内容的首屏展示；WS 新通知/下拉刷新/邀请操作后的后台刷新保留现有列表，
        // 避免已加载内容被骨架顶掉（否则每次刷新都会闪回空白骨架）。
        Column() {
          Column() {
            SkeletonShimmer({ active: true }) {
              Column({ space: DesignConstants.SPACING.HALF }) {
                ForEach([0, 1, 2, 3, 4], (index: number) => {
                  Row({ space: DesignConstants.SPACING.MD3 }) {
                    Skeleton({
                      blockWidth: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL_PLUS,
                      blockHeight: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL_PLUS,
                      cornerRadius: '50%'
                    })
                    Column({ space: DesignConstants.SPACING.HALF }) {
                      Skeleton({
                        blockWidth: '58%',
                        blockHeight: DesignConstants.FONT.SIZE.SM,
                        cornerRadius: DesignConstants.RADIUS.SM
                      })
                      Skeleton({
                        blockWidth: '36%',
                        blockHeight: DesignConstants.FONT.SIZE.XS,
                        cornerRadius: DesignConstants.RADIUS.SM
                      })
                    }
                    .layoutWeight(1)
                    .alignItems(HorizontalAlign.Start)
                  }
                  .width('100%')
                  .alignItems(VerticalAlign.Center)
                  .padding({
                    left: DesignConstants.SPACING.LG,
                    right: DesignConstants.SPACING.LG,
                    top: DesignConstants.SPACING.MD3,
                    bottom: DesignConstants.SPACING.MD3
                  })
                  // 行内缩 8 离岛边，与真实通知行（buildNotifyItem）一致
                  .margin({ left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM })
                }, (index: number) => 'notify-skeleton-' + index)
              }
              .width('100%')
            }
          }
          .width('100%')
          // 与真实列表的 ListItemGroup 软岛同构：surfaceIsland + 20 圆角 + 轻投影 + 岛内上下 8
          .backgroundColor(this.getPalette().surfaceIsland)
          .borderRadius(DesignConstants.SHAPE.CARD)
          .shadow(this.getPalette().surfaceShadow)
          .padding({ top: DesignConstants.SPACING.SM, bottom: DesignConstants.SPACING.SM })
          .clip(true)
        }
        .width('100%')
        .layoutWeight(1)
        .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG, top: DesignConstants.SPACING.SM })
        .accessibilityText('正在加载通知')
      } else if (this.searchLoadingAll) {
        Column({ space: DesignConstants.SPACING.MD }) {
          LoadingProgress()
            .width(DesignConstants.COMPONENT.AVATAR_SIZE.XS)
            .height(DesignConstants.COMPONENT.AVATAR_SIZE.XS)
            .color(this.getPalette().accentBackground)
          Text('正在搜索通知…')
            .fontSize(DesignConstants.FONT.SIZE.MD)
            .fontColor(this.getPalette().textSecondary)
        }
        .width('100%')
        .height(DesignConstants.COMPONENT.LOADING_AREA_HEIGHT)
        .justifyContent(FlexAlign.Center)
      } else if (this.searchKeyword.trim() && this.searchError) {
        Column({ space: DesignConstants.SPACING.LG }) {
          SystemIcon({
            icon: AppIcon.WARNING,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_EMPTY,
            iconColor: this.getPalette().textSecondary
          })
          Text(this.searchError)
            .fontSize(DesignConstants.FONT.SIZE.LG)
            .fontColor(this.getPalette().textSecondary)
            .textAlign(TextAlign.Center)
          SystemButton({
            label: '重试',
            variant: 'primary',
            buttonSize: 'small',
            onPress: () => { void this.runSearch(this.searchKeyword.trim()); }
          })
        }
        .width('100%')
        .layoutWeight(1)
        .justifyContent(FlexAlign.Center)
      } else if (this.searchKeyword.trim() && this.visibleNotifications.length === 0) {
        Column({ space: DesignConstants.SPACING.MD }) {
          SystemIcon({
            icon: AppIcon.SEARCH,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_EMPTY,
            iconColor: this.getPalette().textTertiary
          })
          Text('没有找到通知')
            .fontSize(DesignConstants.FONT.SIZE.LG)
            .fontColor(this.getPalette().textSecondary)
          Text('换个通知内容 / 用户 / 类型关键词试试')
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .fontColor(this.getPalette().textTertiary)
          SystemButton({
            label: '清空搜索',
            variant: 'surface',
            buttonSize: 'small',
            onPress: () => { this.onSearchChange(''); }
          })
        }
        .width('100%')
        .layoutWeight(1)
        .justifyContent(FlexAlign.Start)
        .padding({ top: DesignConstants.SPACING.XXL })
      } else if (this.visibleNotifications.length === 0 && this.errorMessage) {
        Column({ space: DesignConstants.SPACING.LG }) {
          SystemIcon({
            icon: AppIcon.WARNING,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_EMPTY,
            iconColor: this.getPalette().textSecondary
          })
          Text(this.errorMessage)
            .fontSize(DesignConstants.FONT.SIZE.LG)
            .fontColor(this.getPalette().textSecondary)
            .textAlign(TextAlign.Center)
          SystemButton({
            label: '重试',
            variant: 'primary',
            buttonSize: 'small',
            onPress: () => this.refreshNotifications()
          })
        }
        .width('100%')
        .layoutWeight(1)
        .justifyContent(FlexAlign.Center)
      } else if (this.selectedFilter === 'announcement' ? this.visibleAnnouncements().length === 0 : this.visibleNotifications.length === 0) {
        Refresh({ refreshing: $$this.isRefreshing, builder: RefreshIndicator }) {
          Column({ space: DesignConstants.SPACING.MD }) {
            SystemIcon({
              icon: AppIcon.NOTIFICATION,
              iconSize: DesignConstants.COMPONENT.ICON_SIZE_EMPTY,
              iconColor: this.getPalette().textTertiary
            })
            Text(this.selectedFilter === 'announcement' ? '暂无平台公告' : '暂无通知')
              .fontSize(DesignConstants.FONT.SIZE.LG)
              .fontColor(this.getPalette().textSecondary)
            // 空态指引（r39）：告知接收范围可在应用内调整
            Text(this.selectedFilter === 'announcement' ? '平台更新与规则调整会在这里发布。' : '收到的点赞、评论与关注会出现在这里。')
              .fontSize(DesignConstants.FONT.SIZE.SM)
              .fontColor(this.getPalette().textTertiary)
          }
          .width('100%')
          .height('100%')
          .justifyContent(FlexAlign.Center)
        }
        .pullToRefresh(false)
        .refreshOffset(64)
        .onRefreshing(() => {
          if (!this.isRefreshing) {
            this.isRefreshing = true;
            this.refreshNotifications();
          }
        })
      } else {
        Refresh({ refreshing: $$this.isRefreshing, builder: RefreshIndicator }) {
          List({ space: DesignConstants.SPACING.SM, scroller: this.backToTopScroller }) {
            ForEach(this.buildNotificationListEntries(), (entry: NotificationListEntry) => {
              if (entry.kind === 'announcements') {
                ListItem() {
                  this.buildAnnouncementsSection()
                }
              } else if (entry.kind === 'header') {
                // 分区标题在卡外（页面画布上），与 web SectionHead 位置一致：
                // 卡外标题 + 卡内行，标题读起来是「分组」而不是「卡片标题」
                ListItem() {
                  this.buildGroupHeader(entry.label, entry.count, entry.showBell)
                }
              } else {
                ListItemGroup({
                  // web 软岛内行间距 gap-y-0.5(2)：行本身已有 14 上下内距
                  space: DesignConstants.SPACING.HALF
                }) {
                  ForEach(entry.items, (notification: NotifyItem) => {
                    ListItem() {
                      this.buildNotifyItem(notification)
                    }
                  }, (notification: NotifyItem) =>
                    notification.notify_id + '_p' + (this.actionLoadingIds.indexOf(notification.notify_id) >= 0))
                }
                .width('100%')
                // Figma 87:4613：逐条成卡，未读浅蓝 / 已读白卡由行自身承担
                .backgroundColor(DesignConstants.COLOR.TRANSPARENT)
              }
            }, (entry: NotificationListEntry) => entry.key)

            if (this.isLoadingMore) {
              ListItem() {
                LoadingMoreIndicator({ message: '正在加载更多通知…' })
              }
            }
          }
          .edgeEffect(EdgeEffect.None)
          .scrollBar(BarState.Off)
          .width('100%')
          .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG, bottom: DesignConstants.SPACING.LG })
          .onReachEnd(() => { if (!this.searchKeyword.trim()) this.loadMoreNotifications(); })
          // 搜索/切分类时 List 内容需重建：ForEach 分组键已带维度，但 List 惰性子树
          // 仍可能复用旧行（实测 N=1 仍渲染上一批通知），用 id 强制换实例
          .id('notify-list-' + this.selectedFilter + '-' + this.searchKeyword.trim() + '-' + this.listVersion)
          .onDidScroll(() => { this.updateBackToTop(); })
          .onAreaChange((oldArea: Area, newArea: Area) => { this.viewportHeight = Number(newArea.height); })
        }
        .layoutWeight(1)
        .pullToRefresh(false)
        .refreshOffset(64)
.onRefreshing(() => {
          if (!this.isRefreshing) {
            this.isRefreshing = true;
            this.refreshNotifications();
          }
        })
        .opacity(this.enterOpacity)
        .translate({ y: this.enterOffset })
        .overlay(this.buildBackToTopOverlay(), { align: Alignment.BottomEnd })
      }

      // 全部已读二次确认（与全站确认弹窗视觉一致）
      SystemDialog({
        visible: this.markAllDialogVisible,
        title: '全部标记已读',
        description: `将 ${this.getUnreadCount()} 条通知标记为已读，此操作不可撤销。`,
        confirmText: '标记',
        showCancel: true,
        onCancel: () => {
          this.markAllDialogVisible = false;
        },
        onConfirm: () => {
          this.markAllDialogVisible = false;
          this.onMarkAllRead();
        }
      })
    }
    .width('100%')
    .height('100%')
    .backgroundColor(this.getPalette().pageBackground)
  }

  /** 平台公告严重级文案（对齐 Web AnnouncementCards：info=公告 / warning=提醒 / error=重要）。 */
  private announcementSeverityLabel(severity: string): string {
    if (severity === 'warning') return '提醒';
    if (severity === 'error') return '重要';
    return '公告';
  }

  private announcementSeverityColor(severity: string): string {
    if (severity === 'warning') return this.getPalette().textStatusWarningOnSoft;
    if (severity === 'error') return this.getPalette().textStatusDangerOnSoft;
    return this.getPalette().textAccentOnSoft;
  }

  private announcementSeverityBackground(severity: string): string {
    if (severity === 'warning') return this.getPalette().warningSoft;
    if (severity === 'error') return this.getPalette().dangerSoft;
    return this.getPalette().accentMuted;
  }

/**
   * C113：公告 action_url 白名单（对齐 Web AnnouncementCards.safeUrl）：
   * 仅 http(s) 可外跳，javascript: / data: 等一律降级为纯文本，防注入式跳转（Android 本批同步补白名单）。
   */
  private announcementActionUrl(item: SystemAnnouncementItem): string {
    const url = (item.action_url ?? '').trim();
    if (url.length === 0) {
      return '';
    }
    const lower = url.toLowerCase();
    if (lower.startsWith('http://') || lower.startsWith('https://')) {
      return url;
    }
    return '';
  }

  /** C113：打开公告 action_url（白名单已过滤；打不开时提示，不静默失败）。 */
  private openAnnouncementAction(item: SystemAnnouncementItem): void {
    const url = this.announcementActionUrl(item);
    if (url.length === 0) {
      return;
    }
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    if (!context) {
      return;
    }
    context.openLink(url).catch(() => {
      SystemToast.showWarning('无法打开链接', this.getUIContext());
    });
  }
  private formatAnnouncementTime(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }

  /**
   * 平台公告区（H-06，对齐 Web #387 AnnouncementCards）：
   * 置顶于通知流之前，卡内为「严重级胶囊 + 标题 + 时间 + 两行摘要 + 查看详情」；
   * C113：action_url 为 http(s) 时「查看详情」与卡片点击直接外跳（对齐 Web AnnouncementCards / Android），
   * 无安全外链时点卡片进入公告页并聚焦对应公告。
   */
  @Builder
  private buildAnnouncementsSection() {
    Column({ space: DesignConstants.SPACING.SM }) {
      this.buildGroupHeader('平台公告', this.visibleAnnouncements().length, false)

      Column({ space: DesignConstants.SPACING.SM }) {
        ForEach(this.visibleAnnouncements(), (item: SystemAnnouncementItem) => {
          Column({ space: DesignConstants.SPACING.XS }) {
            Row({ space: DesignConstants.SPACING.SM }) {
              Text(this.announcementSeverityLabel(item.severity))
                .fontSize(DesignConstants.FONT.SIZE.XS2)
                .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
                .fontColor(this.announcementSeverityColor(item.severity))
                .padding({
                  left: DesignConstants.SPACING.SM,
                  right: DesignConstants.SPACING.SM,
                  top: DesignConstants.SPACING.HALF,
                  bottom: DesignConstants.SPACING.HALF
                })
                .backgroundColor(this.announcementSeverityBackground(item.severity))
                .borderRadius(DesignConstants.RADIUS.FULL)

              Text(item.title)
                .fontSize(DesignConstants.FONT.SIZE.SM)
                .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
                .fontColor(this.getPalette().textPrimary)
                .maxLines(1)
                .textOverflow({ overflow: TextOverflow.Ellipsis })
                .layoutWeight(1)

              Text(this.formatAnnouncementTime(item.created_at))
                .fontSize(DesignConstants.FONT.SIZE.XS2)
                .fontColor(this.getPalette().textTertiary)
            }
            .width('100%')

            Text(item.content)
              .fontSize(DesignConstants.FONT.SIZE.XS)
              .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.XS, DesignConstants.FONT.LINE_RATIO.COPY))
              .fontColor(this.getPalette().textSecondary)
              .maxLines(2)
              .textOverflow({ overflow: TextOverflow.Ellipsis })
              .width('100%')

// C113：action_url 仅 http(s) 可外跳（对齐 Web AnnouncementCards.safeUrl 白名单）
            if (this.announcementActionUrl(item).length > 0) {
              Row() {
                Text('查看详情')
                  .fontSize(DesignConstants.FONT.SIZE.XS)
                  .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
                  .fontColor(this.getPalette().accentText)
              }
              .width('100%')
              .justifyContent(FlexAlign.End)
              .onClick(() => this.openAnnouncementAction(item))
            }
          }
          .width('100%')
          .padding(DesignConstants.SPACING.LG)
          .backgroundColor(this.getPalette().surfaceIsland)
          .borderRadius(DesignConstants.SHAPE.CARD)
          .shadow(this.getPalette().surfaceShadow)
          .onClick(() => {
            // C113：有安全外链时点卡片直接打开链接（对齐 Android）；否则进公告页聚焦该公告
            if (this.announcementActionUrl(item).length > 0) {
              this.openAnnouncementAction(item);
              return;
            }
            const params = new AnnouncementsRouteParam();
            params.focusAnnouncementId = item.announcement_id;
            AppRouter.push(PageNames.ANNOUNCEMENTS, params);
          })
          .accessibilityText(`${this.announcementSeverityLabel(item.severity)}：${item.title}。${item.content}`)
        }, (item: SystemAnnouncementItem) => item.announcement_id)
      }
      .width('100%')
    }
    .width('100%')
  }

/**
   * C113：待处理入群邀请卡片（画布 1299:3548-3555 + Web InvitesPendingCard / Android InviteCard）：
   * 44 圆角方形群头像（圆角 12 = Web Avatar rounded 0.28×44 / Android AppShapes.iconTile=r.sm=12dp）
   * + 群名 12/500（画布 1299:3550）+ 「邀请人 邀请你 · 时间」11/400（画布 1299:3551）
   * + 右端竖排接受 / 拒绝胶囊（画布 1299:3553 / 1299:3555）。
   */
  @Builder
  private buildInviteCard(invite: GroupInviteItem) {
    Row({ space: DesignConstants.SPACING.MD3 }) {
      SystemAvatar({
        avatarUrl: invite.group.avatar_url ?? '',
        name: invite.group.name,
        avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL_PLUS,
        // C113：圆角 12（RADIUS.SM），对齐 Web Avatar rounded（0.28×44=12）/ Android AppShapes.iconTile=r.sm=12dp（圆角档 r.sm，勿引间距 token）
        shape: 'square',
        decorative: true
      })

      Column({ space: DesignConstants.SPACING.HALF }) {
        Text(invite.group.name || '未命名群组')
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .fontColor(this.getPalette().textPrimary)
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })

        Text(`${invite.inviter.nickname || '群主'} 邀请你 · ${this.formatTimestamp(invite.created_at)}`)
          .fontSize(DesignConstants.FONT.SIZE.XS)
          .fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)
          .fontColor(this.getPalette().textSecondary)
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
      }
      .layoutWeight(1)
      .alignItems(HorizontalAlign.Start)

      Column({ space: DesignConstants.SPACING.SM2 }) {
        SystemButton({
          label: '接受',
          variant: 'primary',
          buttonSize: 'small',
          pill: true,
          loading: this.isInviteBusy(invite.invite_id),
          disabled: this.isInviteBusy(invite.invite_id),
          onPress: () => this.handleInviteAction(invite, 'accept')
        })

        SystemButton({
          label: '拒绝',
          variant: 'surface',
          buttonSize: 'small',
          pill: true,
          disabled: this.isInviteBusy(invite.invite_id),
          onPress: () => this.handleInviteAction(invite, 'reject')
        })
      }
    }
    .width('100%')
    .alignItems(VerticalAlign.Center)
    // Web InvitesPendingCard：px-3 py-3.5（横 12 / 纵 14）
    .padding({
      left: DesignConstants.SPACING.MD,
      right: DesignConstants.SPACING.MD,
      top: DesignConstants.SPACING.MD3,
      bottom: DesignConstants.SPACING.MD3
    })
    .backgroundColor(this.getPalette().surfaceIsland)
    .borderRadius(DesignConstants.SHAPE.CARD)
    .shadow(this.getPalette().surfaceShadow)
    .accessibilityText(`入群邀请：${invite.group.name}。${invite.inviter.nickname} 邀请你加入`)
  }

  /** C113：该邀请是否正在处理中（卡片按钮禁点，防重复提交）。 */
  private isInviteBusy(inviteId: string): boolean {
    return this.actionLoadingIds.indexOf(inviteId) >= 0;
  }

  /** C113：邀请通知行是否已被本机处理（处理成功后按 invite_id 同步移除该行）。 */
  private isHandledInvite(notification: NotifyItem): boolean {
    const inviteId = notification.payload?.invite_id ?? '';
    return inviteId.length > 0 && this.handledInviteIds.indexOf(inviteId) >= 0;
  }

  /**
   * C113：处理待处理入群邀请（接受 / 拒绝）。
   * 成功后：移出邀请卡片 + 同步移除对应通知行 + 该通知标记已读（Web removeInvite / Android 同口径）。
   */
  private async handleInviteAction(invite: GroupInviteItem, action: 'accept' | 'reject'): Promise<void> {
    if (!invite.invite_id || this.isActionLoading(invite.invite_id)) {
      return;
    }
    this.setActionLoading(invite.invite_id, true);
    try {
      const response = action === 'accept'
        ? await ApiClient.acceptGroupInvite({ invite_id: invite.invite_id })
        : await ApiClient.rejectGroupInvite({ invite_id: invite.invite_id });
      if (response.code !== 0) {
        SystemToast.showError(response.message || (action === 'accept' ? '接受邀请失败' : '拒绝邀请失败'), this.getUIContext());
        return;
      }
      this.handledInviteIds = [...this.handledInviteIds, invite.invite_id];
      this.invites = this.invites.filter((item: GroupInviteItem) => item.invite_id !== invite.invite_id);
      await this.markInviteNotificationRead(invite.invite_id);
      SystemToast.showSuccess(action === 'accept' ? '已接受群组邀请' : '已拒绝群组邀请', this.getUIContext());
      await this.refreshNotifications();
    } catch (error) {
      const message = error instanceof Error ? error.message : (action === 'accept' ? '接受邀请失败' : '拒绝邀请失败');
      SystemToast.showError(message, this.getUIContext());
    } finally {
      this.setActionLoading(invite.invite_id, false);
    }
  }

  /**
   * C113：处理成功后把对应邀请通知标记为已读（无对应通知时静默跳过）。
   * 同一次邀请可能有多条通知行（邀请被重复创建时服务端各推一条），必须全部落已读，
   * 否则旧行会留在「新消息」成为没有操作入口的死端通知（Web / Android 同口径）。
   */
  private async markInviteNotificationRead(inviteId: string): Promise<void> {
    for (const notification of this.visibleNotifications) {
      if ((notification.payload?.invite_id ?? '') === inviteId) {
        await this.onMarkRead(notification);
      }
    }
  }
/**
   * C113：入群邀请卡片区（画布 1299:3541-3555 + Web InvitesPendingCard / Android InviteCard）：
   * 分组标「入群邀请」10/500 次色 + 计数 11/500 次色（复用 buildGroupHeader）+ 每条一张邀请卡。
   */
  @Builder
  private buildInviteCardsSection() {
    Column() {
      this.buildGroupHeader('入群邀请', this.invites.length, false)

      Column({ space: DesignConstants.SPACING.SM }) {
        ForEach(this.invites, (invite: GroupInviteItem) => {
          this.buildInviteCard(invite)
        }, (invite: GroupInviteItem) => invite.invite_id)
      }
      .width('100%')
    }
    .width('100%')
    .padding({
      left: DesignConstants.SPACING.LG,
      right: DesignConstants.SPACING.LG,
      bottom: DesignConstants.SPACING.SM
    })
  }

  @Builder
  private buildGroupHeader(label: string, count: number, showBell: boolean) {
    // 分组标题对齐 web SectionHead variant=eyebrow：10vp 次色小标 + 右侧计数（11vp），
    // 「新消息」组带铃铛图标。旧实现是「accent 圆点 + 12vp 主文字」，比正文还抢眼。
    Row({ space: DesignConstants.SPACING.SM }) {
      if (showBell) {
        LucideIcon({
          icon: AppIcon.NOTIFICATION,
          iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
          paletteRole: 'textSecondary'
        })
      }
      Text(label)
        .fontSize(DesignConstants.FONT.SIZE.XS2)
        .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
        .fontColor(this.getPalette().textSecondary)
        .textCase(TextCase.UpperCase)
        .letterSpacing(DesignConstants.FONT.LETTER_SPACING.EYEBROW)
        .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.XS2, DesignConstants.FONT.LINE_RATIO.DEFAULT))
      Text(`${count}`)
        .fontSize(DesignConstants.FONT.SIZE.XS)
        .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
        .fontColor(this.getPalette().textSecondary)
    }
    .alignItems(VerticalAlign.Center)
    // C113：邀请卡区在 List 之外，标题行需显式撑满宽度才与下方卡片左缘对齐
    // （否则 Column 默认居中 → 分组标跑到中间；画布 1299:3541 为左对齐）
    .width('100%')
    // 与下方软岛卡左缘对齐（横向留白由 List 的 gutter 承担，分区标题不再自加 left）
    .padding({
      top: DesignConstants.SPACING.SM,
      bottom: DesignConstants.SPACING.SM2
    })
  }

  @Builder
  private buildNotifyItem(notification: NotifyItem) {
    Stack({ alignContent: Alignment.Start }) {
      // 未读条：左侧 3vp accent 竖条（对齐 web NotifyRow；静态、不抢注意力，
      // 与列表的扫读方向一致）。替代旧的「整行底色 + 右侧类型色圆点」双信号。
      if (!notification.is_read) {
        Row()
          .width(DesignConstants.SPACING.THREE)
          .height(DesignConstants.COMPONENT.AVATAR_SIZE.SMALL_PLUS)
          .borderRadius(DesignConstants.RADIUS.FULL)
          .backgroundColor(this.getPalette().accentBackground)
      }

      Row({ space: DesignConstants.SPACING.MD3 }) {
        // 头像 + 类型图标徽章
        Stack({ alignContent: Alignment.Center }) {
          if (this.getActorObject(notification.payload)?.avatar_url) {
            // R8：统一 Avatar 原语（底层首字母/人形图标占位 + 渐显 + 失败保留占位）
            // 相邻正文已含 actor 姓名 → decorative 移出无障碍树
            // C111：头像与名称同源取值链（actor → user → applicant → rejected_by），
            // 群申请通知（契约里 actor 是 applicant）此前不渲染头像 → 与 Web/Android 不一致
            SystemAvatar({
              avatarUrl: this.getActorObject(notification.payload)?.avatar_url ?? '',
              name: this.getActorName(notification.payload),
              avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL,
              shape: 'circle',
              decorative: true
            })
          } else {
            Row() {
              LucideIcon({
                icon: this.getNotificationIcon(notification.type),
                iconSize: DesignConstants.COMPONENT.ICON_SIZE_SM,
                color: this.getTypeOnSoftColor(notification.type)
              })
            }
            .width(DesignConstants.COMPONENT.AVATAR_SIZE.SMALL)
            .height(DesignConstants.COMPONENT.AVATAR_SIZE.SMALL)
            .borderRadius(DesignConstants.RADIUS.FULL)
            .justifyContent(FlexAlign.Center)
            .backgroundColor(this.getSoftStatusColor(notification.type))
          }

          // 类型图标徽章：贴头像右下角（用 alignContent 取代硬编码坐标）
          Stack({ alignContent: Alignment.BottomEnd }) {
            Row() {
              LucideIcon({
                icon: this.getNotificationIcon(notification.type),
                iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
                color: this.getPalette().accentText
              })
            }
            .width(DesignConstants.COMPONENT.LOADING_ICON_SIZE)
            .height(DesignConstants.COMPONENT.LOADING_ICON_SIZE)
            .borderRadius(DesignConstants.RADIUS.FULL)
            .justifyContent(FlexAlign.Center)
            .backgroundColor(this.getTypeColor(notification.type))
            .border({ width: DesignConstants.BORDER_WIDTH.STRONG, color: this.getPalette().pageBackground })
          }
          // 徽章层必须与头像同尺寸：用 100% 会撑满整行/整卡，导致通知行高度塌陷成空白大卡
          .width(DesignConstants.COMPONENT.AVATAR_SIZE.SMALL)
          .height(DesignConstants.COMPONENT.AVATAR_SIZE.SMALL)
        }

        // 文本内容：未读 = 标题 semibold 主色；已读 = 标题 medium 次色（对齐 web）
        Column({ space: DesignConstants.SPACING.HALF }) {
          Text() {
            if (this.buildNotificationTitle(notification).length > 0) {
              Span(this.buildNotificationTitle(notification))
                .fontSize(DesignConstants.FONT.SIZE.SM)
                .fontColor(notification.is_read ? this.getPalette().textSecondary : this.getPalette().textPrimary)
                .fontWeight(notification.is_read ? DesignConstants.FONT.WEIGHT.MEDIUM : DesignConstants.FONT.WEIGHT.SEMIBOLD)
            }
            if (this.buildNotificationMessage(notification).length > 0) {
              Span((this.buildNotificationTitle(notification).length > 0 ? ' ' : '') + this.buildNotificationMessage(notification))
                .fontSize(DesignConstants.FONT.SIZE.SM)
                .fontColor(this.getPalette().textPrimary)
            }
          }
          .maxLines(2)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .lineHeight(DesignConstants.FONT.LINE_HEIGHT.XS)

          Text(this.formatTimestamp(notification.created_at))
            .fontSize(DesignConstants.FONT.SIZE.XS)
            .fontColor(this.getPalette().textSecondary)
            .margin({ top: DesignConstants.SPACING.HALF })
        }
        .layoutWeight(1)
        .alignItems(HorizontalAlign.Start)

        // 入群申请双按钮：行尾竖排（对齐 web 移动端 flex-col gap-1.5），
        // 主 = accent 实底 pill、次 = soft 软填 pill，两枚同档视觉重量。
        // C113：入群邀请的行内双按钮已移除（画布 1299:3615-3618 行内无按钮，动作统一在邀请卡片上）。
        if (this.canHandleGroupApplication(notification)) {
          Column({ space: DesignConstants.SPACING.SM2 }) {
            SystemButton({
              label: '批准',
              variant: 'primary',
              buttonSize: 'small',
              pill: true,
              loading: this.isActionLoading(notification.notify_id),
              disabled: this.isActionLoading(notification.notify_id),
              onPress: () => this.handleGroupApplicationAction(notification, 'approve')
            })

            SystemButton({
              label: '拒绝',
              variant: 'surface',
              buttonSize: 'small',
              pill: true,
              disabled: this.isActionLoading(notification.notify_id),
              onPress: () => this.handleGroupApplicationAction(notification, 'reject')
            })
          }
          .justifyContent(FlexAlign.Center)
        }
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)
      // web NotifyRow：px-4 py-3.5（16/14）
      .padding({
        left: DesignConstants.SPACING.LG,
        right: DesignConstants.SPACING.LG,
        top: DesignConstants.SPACING.MD3,
        bottom: DesignConstants.SPACING.MD3
      })
    }
    .width('100%')
    // Figma 87:4613：未读浅蓝卡 / 已读白卡，逐条成卡
    .backgroundColor(notification.is_read ? this.getPalette().surfaceIsland : this.getPalette().accentMuted)
    .borderRadius(DesignConstants.SHAPE.CARD)
    .shadow(this.getPalette().surfaceShadow)
    // 整行按压反馈（对齐 DesktopLayout 导航项 tap-97 语义）
    .scale(this.pressedNotificationId === notification.notify_id ?
      { x: DesignConstants.INTERACTION.SCALE_PRESSED_CARD, y: DesignConstants.INTERACTION.SCALE_PRESSED_CARD } :
      { x: 1, y: 1 })
    .animation({ curve: curves.springMotion(
      DesignConstants.INTERACTION.SPRING_RESPONSE_PRESS,
      DesignConstants.INTERACTION.SPRING_DAMPING_PRESS
    ) })
    .onTouch((event: TouchEvent) => {
      if (event.type === TouchType.Down) {
        this.pressedNotificationId = notification.notify_id;
      } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
        this.pressedNotificationId = '';
      }
    })
    .onClick(() => this.handleNotificationClick(notification))
    .accessibilityGroup(true)
    .accessibilityText(`${notification.is_read ? '' : '未读'}通知：${this.buildNotificationTitle(notification)}。${this.buildNotificationMessage(notification)}`)
  }

  private getUnreadCount(): number {
    let count = 0;
    for (const notif of this.visibleNotifications) {
      if (!notif.is_read) {
        count++;
      }
    }
    return count;
  }

  /** 语义分类 → 主色（对齐前端 TYPE_CONFIG 的 color 角色）：
   *  reaction=statusDanger（点赞爱心红）、follow=accent、comment=markerUser、nearby=statusOnline */
  private getTypeColor(type: string): string {
    switch (this.mapTypeToCategory(type as NotifyType)) {
      case 'reaction':
        return this.getPalette().error;
      case 'comment':
        return this.getPalette().accentBackground;
      case 'nearby':
        return this.getPalette().online;
      case 'follow':
      default:
        return this.getPalette().accentBackground;
    }
  }

  /** R12：soft 底上的类型图标用 on-soft 色（web text-status-*-on-soft 同口径） */
  private getTypeOnSoftColor(type: string): string {
    switch (this.mapTypeToCategory(type as NotifyType)) {
      case 'reaction':
        return this.getPalette().textStatusDangerOnSoft;
      case 'nearby':
        return this.getPalette().textStatusOnlineOnSoft;
      default:
        return this.getPalette().textAccentOnSoft;
    }
  }

  private getSoftStatusColor(type: string): string {
    switch (this.mapTypeToCategory(type as NotifyType)) {
      case 'reaction':
        return AppThemeManager.getSoftStatusBackground('danger');
      case 'nearby':
        return AppThemeManager.getSoftStatusBackground('success');
      default:
        return AppThemeManager.getSoftStatusBackground('info');
    }
  }

  private formatTimestamp(iso: string): string {
    try {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) {
        return iso;
      }
      // 对齐 web：11月10日 09:50（月/日不补零，时分补零）
      const month = date.getMonth() + 1;
      const day = date.getDate();
      const hour = this.padNumber(date.getHours());
      const minute = this.padNumber(date.getMinutes());
      return `${month}月${day}日 ${hour}:${minute}`;
    } catch (_) {
      return iso;
    }
  }

  private padNumber(value: number): string {
    return value < 10 ? `0${value}` : `${value}`;
  }

  /** 对齐 web NotifyRow：标题只放 actor 名，动作/内容在 message 里拼接 */
  private buildNotificationTitle(notification: NotifyItem): string {
    if (notification.type === 'system_announcement') {
      return '';
    }
    return this.getActorName(notification.payload);
  }

  /** 文案逐条对齐 frontend notify/shared/useNotifyData.svelte.ts 的 toViewItems */
  private buildNotificationMessage(notification: NotifyItem): string {
    const payload = notification.payload;
    const groupName = payload?.group_name ?? '群组';
    switch (notification.type) {
      case 'moment_commented':
        return payload?.comment_preview ?? '评论了你的动态';
      case 'comment_reply':
        return `回复了你的评论：${payload?.reply_content_preview ?? ''}`;
      case 'new_follower':
        return '关注了你';
      case 'mutual_follow':
        return '和你互相关注了';
      case 'group_invite_received':
        return `邀请你加入 ${groupName}`;
      case 'group_application_received':
        return `申请加入「${groupName}」，去群管理处理`;
      case 'group_application_accepted':
        return `你加入「${groupName}」的申请已通过`;
      case 'group_application_rejected':
        return `${payload?.rejected_by?.nickname ?? '管理员'} 拒绝了你的「${groupName}」入群申请`;
      case 'reaction_added':
        return `做出了反应 ${payload?.emoji ?? ''}`;
      case 'group_mentioned':
        return `在「${groupName}」群聊中 @ 了你${payload?.content_preview ? '：' + payload.content_preview : ''}`;
      case 'report_resolved':
        return `你举报的内容已处理${payload?.note ? '：' + payload.note : ''}`;
      case 'report_dismissed':
        return `你的举报未通过审核${payload?.note ? '：' + payload.note : ''}`;
      case 'nearby_new_moment':
        return `在附近发布了新瞬间${this.formatDistanceSuffix(payload?.distance)}`;
      case 'system_announcement':
        return payload?.title ?? '系统公告';
      case 'mentioned':
        return payload?.target_type === 'comment' ? '在评论中提到了你' : '在动态中提到了你';
      default:
        return payload?.message ?? '';
    }
  }

  private formatDistanceSuffix(distance?: number): string {
    if (typeof distance !== 'number') {
      return '';
    }
    return distance <= 1000 ? `（${distance}m）` : `（${(distance / 1000).toFixed(1)}km）`;
  }

  /** 语义分类 → 图标（对齐前端 TYPE_CONFIG：Heart / UserPlus / MessageCircle / MapPin） */
  private getNotificationIcon(type: NotifyType): AppIcon {
    switch (this.mapTypeToCategory(type)) {
      case 'reaction':
        return AppIcon.HEART;
      case 'follow':
        return AppIcon.PERSON_ADD;
      case 'comment':
        return AppIcon.MESSAGE;
      case 'nearby':
        return AppIcon.LOCATION;
      default:
        return AppIcon.NOTIFICATION;
    }
  }

  /** 发送者对象：契约 payload 的 actor → user → applicant → rejected_by 取值链（与 Web notifyActorOf / Android actorObject 同口径）。 */
  private getActorObject(payload?: NotifyPayload): UserInfo | undefined {
    if (!payload) {
      return undefined;
    }
    return payload.actor ?? payload.user ?? payload.applicant ?? payload.rejected_by;
  }

  private getActorName(payload?: NotifyPayload): string {
    // C110：契约里 report_resolved / report_dismissed / group_application_accepted / system_announcement 无发送者
    // （spec/api_spec_notify.md 的 NotifyPayload）→ 无发送者时不渲染占位名，与 Web NotifyRow / Android NotifyScreen 一致
    return this.getActorObject(payload)?.nickname ?? '';
  }

  /**
   * 后端 NotifyType → 语义分类键。
   * 与前端 frontend/src/routes/(app)/notify/shared/notify-data.ts 的
   * NOTIFY_TYPE_TO_CATEGORY 逐条一致（含群相关通知归入「评论」、举报/公告归入默认档）：
   * 两端同一后端事件在两端的过滤维度必须落在同一格，否则同一个通知在 web 与 app 里
   * 会被归到不同 Tab，用户切端后找不到刚看过的通知。
   */
  private mapTypeToCategory(type: NotifyType): NotificationFilterKey {
    switch (type) {
      case 'reaction_added':
        return 'reaction';
      case 'new_follower':
      case 'mutual_follow':
        return 'follow';
      case 'moment_commented':
      case 'comment_reply':
      case 'mentioned':
      // 群内被提及：前端归一为 comment（评论语义），不是群组域
      case 'group_mentioned':
        return 'comment';
      case 'nearby_new_moment':
        return 'nearby';
      default:
        // group_* / report_* / system_announcement 等无独立 Tab，归入「全部」
        return 'all';
    }
  }
}
