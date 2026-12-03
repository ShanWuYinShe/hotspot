/**
 * HomePage — 纯内容流（2026-10-20，对齐 web 首页）
 *
 * 用户审查结论：「不需要标题块，直接就显示内容；没必要让用户专门去关注当前看的内容是什么」。
 * 因此本页**没有标题、没有 tab、没有分组小标题**，就是一条流：
 *   - 关系流（moments/fetch_following，需登录）在前 —— 与你最相关的内容优先；
 *   - 发现流（moments/search 热门，匿名可用）续后，按 moment_id 去重；
 *   - 附近用户/群组及其关注、入群交互由附近枢纽与叶子页承担。
 * 视觉上无标题，但 ArkUI 的页面语义由路由与 accessibilityText 承担（不做伪 h1）。
 */

import { PageShellContainer } from '../../../components/PageShellContainer';
import { UnreadCount, KEY_UNREAD_COUNT } from '../../../core/state/GlobalStateManager';
import type { BreakpointType } from '../../../core/responsive/Breakpoint';
import { ApiClient } from '../../../core/api/ApiClient';
import { AppRouter, MomentDetailRouteParam } from '../../../core/router/AppRouter';
import { PageNames } from '../../../constants/AppConstants';
import { interactionEventHub } from '../../../core/state/InteractionStateStore';
import { MomentItem, SearchMomentsRequest, FetchFollowingMomentsRequest } from '../../../core/types/api';
import { SurfaceIconButton } from '../../../components/SurfaceIconButton';
import { SystemLoadingView } from '../../../components/SystemLoadingView';
import { DesignConstants, textLineHeight } from '../../../constants/DesignConstants';
import { MotionUtil } from '../../../core/accessibility/MotionUtil';
import { BackToTopButton } from '../../../components/BackToTopButton';
import { AppIcon } from '../../../components/SystemIcon';
import { LucideIcon } from '../../../components/LucideIcon';
import { EmptyState, RefreshIndicator } from '../../../components/EmptyState';
import { Pressable } from '../../../components/Pressable';
import { LoadingUtil } from '../../../core/utils/LoadingUtil';
import { SystemUiController } from '../../../core/utils/SystemUiController';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { AppThemeVisuals } from '../../../core/theme/AppThemeVisuals';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';
import { getErrorMessage } from '../../../core/network/ApiErrorUtil';
import { curves } from '@kit.ArkUI';
import { MomentFeedCard } from '../../../components/MomentFeedCard';
import { TabsPillGroup, TabItem } from '../../../components/TabsPillGroup';
import { Skeleton } from '../../../components/states/Skeleton';
import { SkeletonShimmer } from '../../../components/states/SkeletonShimmer';

const DOMAIN_NUMBER: number = 0xFF10;
const TAG: string = 'HomePage';

/** 每段首屏条数（对齐 web PAGE_SIZE=20 的首屏语义；本端暂不做无限续载） */
const FEED_PAGE_SIZE: number = 20;

@Preview
@Component
export struct HomePage {
  @StorageLink('isLoggedIn') isLoggedIn: boolean = false;
  @StorageLink('safeAreaTop') safeAreaTop: number = 0;
  @StorageLink('safeAreaBottom') safeAreaBottom: number = 0;
  @StorageLink(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;
  // 全局未读总数（spec system/bootstrap unread_summary；与 Web 铃铛角标同口径）
  @StorageLink(KEY_UNREAD_COUNT) unreadCount: UnreadCount = { total_unread_count: 0 };
  @StorageProp('currentBreakpoint') currentBreakpoint: BreakpointType = 'sm';

  /** 发现流（热门，匿名可用） */
  @Watch('onMomentsChanged')
  @State moments: MomentItem[] = [];
  /** 关系流（我关注的人，需登录） */
  @Watch('onMomentsChanged')
  @State followingMoments: MomentItem[] = [];
  @State private cachedDisplayedMoments: MomentItem[] = [];
  @State momentsLoading: boolean = true;
  @State followingLoading: boolean = false;
  @State momentsError: string = '';
  @State followingError: string = '';

  /** 分段流：0 = 为你推荐, 1 = 正在关注 */
  @State private activeTab: number = 0;
  private readonly feedTabs: TabItem[] = [
    { label: '为你推荐' },
    { label: '正在关注' }
  ];

  /** 「查看全部」链接的按下态索引（-1 = 无；对齐前端 link 按压反馈） */
  @State viewAllPressedIndex: number = -1;
  @State isRefreshing: boolean = false;
  /** R7 内容进场（仅内容层 opacity/translate；首屏跳过） */
  @State private enterOpacity: number = 1;
  @State private enterOffset: number = 0;
  private enterPlayed: boolean = false;
  private hasCompletedFirstLoad: boolean = false;
  @State private showBackToTop: boolean = false;
  @State private viewportHeight: number = 0;
  private backToTopScroller: Scroller = new Scroller();

  private isDestroyed: boolean = false;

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

  private onMomentsChanged(): void {
    const merged: MomentItem[] = [];
    const seen: Set<string> = new Set<string>();
    for (const m of this.followingMoments) {
      if (seen.has(m.moment_id)) continue;
      seen.add(m.moment_id);
      merged.push(m);
    }
    for (const m of this.moments) {
      if (seen.has(m.moment_id)) continue;
      seen.add(m.moment_id);
      merged.push(m);
    }
    this.cachedDisplayedMoments = merged;
  }

  private currentTabMoments(): MomentItem[] {
    if (this.activeTab === 1) {
      return this.followingMoments;
    }
    return this.moments;
  }

  private isTabLoading(): boolean {
    if (this.activeTab === 1) {
      return this.followingLoading;
    }
    return this.momentsLoading;
  }

  private currentTabError(): string {
    if (this.activeTab === 1) {
      return this.followingError;
    }
    return this.momentsError;
  }

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  /** 切号/登出：两段流都清空后按新身份重载，避免 B 账号看到 A 的推荐/关注流 */
  private authUserChangedListener: (payload: Object) => void = (): void => {
    if (this.isDestroyed) {
      return;
    }
    this.moments = [];
    this.followingMoments = [];
    this.momentsError = '';
    this.followingError = '';
    this.reloadFeed();
  };

  async aboutToAppear() {
    SystemUiController.syncWithCurrentTheme();
    interactionEventHub.on('auth_user_changed', this.authUserChangedListener);
    this.onMomentsChanged();
    // 一条流 = 关系流 + 发现流：两者并行加载，渲染时关系流在前、发现流去重续后
    this.loadDiscoverMoments();
    if (this.isLoggedIn) {
      this.loadFollowingMoments();
    }
  }

  aboutToDisappear() {
    this.isDestroyed = true;
    interactionEventHub.off('auth_user_changed', this.authUserChangedListener);
  }

  // ==================== 数据加载 ====================

  /** 发现段：moments/search 热门模式（spec：承接发现页首屏；匿名可用） */
  private async loadDiscoverMoments(): Promise<void> {
    this.momentsLoading = true;
    this.momentsError = '';
    try {
      const request: SearchMomentsRequest = {
        sort_by: 'popular',
        pagination: { limit: FEED_PAGE_SIZE }
      };
      const response = await LoadingUtil.withMinimumTime(() => ApiClient.searchMoments(request));
      if (this.isDestroyed) return;
      if (response.code === 0) {
        this.moments = (response.data?.items ?? []).filter((m: MomentItem) => m.moment_id && m.user);
      } else {
        this.momentsError = getErrorMessage(response, '加载失败');
      }
    } catch {
      this.momentsError = '加载热门内容失败';
    } finally {
      if (!this.isDestroyed) {
        this.momentsLoading = false;
        if (!this.hasCompletedFirstLoad) {
          // 冷启动首屏：跳过进场（保护首屏/系统转场不叠加）
          this.hasCompletedFirstLoad = true;
        } else {
          this.resetContentEnter();
          this.playContentEnter();
        }
      }
    }
  }

  /** 关注段：moments/fetch_following（无匿名版，未登录走登录引导） */
  private async loadFollowingMoments(): Promise<void> {
    this.followingLoading = true;
    this.followingError = '';
    try {
      const request: FetchFollowingMomentsRequest = { pagination: { limit: FEED_PAGE_SIZE } };
      const response = await LoadingUtil.withMinimumTime(() => ApiClient.fetchFollowingMoments(request));
      if (this.isDestroyed) return;
      if (response.code === 0) {
        this.followingMoments = (response.data?.items ?? []).filter((m: MomentItem) => m.moment_id && m.user);
      } else {
        this.followingError = getErrorMessage(response, '加载失败');
      }
    } catch {
      this.followingError = '加载关注动态失败';
    } finally {
      if (!this.isDestroyed) this.followingLoading = false;
    }
  }

  private openMomentDetail(moment: MomentItem): void {
    const params = new MomentDetailRouteParam();
    params.momentId = moment.moment_id;
    AppRouter.push(PageNames.MOMENT_DETAIL, params);
  }

  private feedLoading(): boolean {
    return this.momentsLoading || this.followingLoading;
  }

  private feedError(): string {
    return this.momentsError.length > 0 ? this.momentsError : this.followingError;
  }

  private reloadFeed(): void {
    this.loadDiscoverMoments();
    if (this.isLoggedIn) {
      this.loadFollowingMoments();
    }
  }

  private async refreshHome(): Promise<void> {
    try {
      await this.loadDiscoverMoments();
      if (this.isLoggedIn) {
        await this.loadFollowingMoments();
      }
    } finally {
      this.isRefreshing = false;
    }
  }

  // ==================== UI ====================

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
    if (this.showBackToTop) {
      BackToTopButton({
        visible: true,
        onTap: () => { this.scrollToTop(); }
      })
        .margin({ right: DesignConstants.SPACING.LG, bottom: DesignConstants.SPACING.XXL })
    }
  }

  build() {
    // 横向留白由容器 gutter 统一提供（页面不再自加左右 padding）
    PageShellContainer({ variant: 'default', currentBreakpoint: this.currentBreakpoint, ambientTabIndex: 0 }) {
      Column() {
        this.buildStickyHeader()

        // 分段切换：为你推荐 / 正在关注
        Row() {
          TabsPillGroup({
            tabs: this.feedTabs,
            activeIndex: this.activeTab,
            // 首页是系统级分段控制器（对齐 web TabBar variant=segmented）：
            // 选中 = accent 实底 + ✓ + semibold，不依赖颜色也能辨认
            variant: 'segmented',
            // 内胶囊填满 44 轨道内高：此前视觉胶囊 30、外壳 44，上下各空 10，明显比外框小一圈
            // （对齐 Android SegmentedTabs fillMaxHeight / Web segmented 按钮填满轨道内高）
            pillFill: true,
            actions: {
              onChange: (index: number) => {
                this.activeTab = index;
                // 内容替换（tab 切换）：有缓存内容时立即播进场；无内容等加载完成 finally 播
                if (this.currentTabMoments().length > 0) {
                  this.resetContentEnter();
                  this.playContentEnter();
                }
              }
            }
          })
            .width('100%')
            // 对齐 web 移动端 TabBar：容器 max-w-[13.75rem]（220px），居中，不铺满整行
            .constraintSize({ maxWidth: 220 })
        }
        .width('100%')
        .justifyContent(FlexAlign.Center)
        .padding({ bottom: DesignConstants.SPACING.XS })

        // 整页下拉刷新：Refresh 包内容区（sticky header 保持粘性在外）
        // 关键配置：
        // 1. builder: RefreshIndicator 保证全周期使用同一固定高度指示器（无跳变）
        // 2. pullToRefresh(false) 强制松手才刷新，彻底消除下拉位移超过阈值时系统吸附回弹与手指拖拽的冲突（鬼畜晃动根因）
        // 3. refreshOffset(64) 明确触发阈值
        Refresh({
          refreshing: $$this.isRefreshing,
          builder: RefreshIndicator
        }) {
          // R7 内容进场：只包内容层，不含 sticky header/Refresh 容器；首屏不播
          Column() {
          if (this.activeTab === 1 && !this.isLoggedIn) {
            Scroll() {
              this.buildLoginPrompt()
            }
            .width('100%')
            .height('100%')
            .align(Alignment.Top)
            .scrollBar(BarState.Off)
          } else if (this.isTabLoading() && this.currentTabMoments().length === 0) {
            // R2 整卡图片卡骨架：4:5 图片块 + 底部两行文字条（与真实卡同比例/同位置，零位移）
            this.buildFeedSkeleton()
          } else if (this.currentTabError().length > 0 && this.currentTabMoments().length === 0) {
            Scroll() {
              EmptyState({
                icon: AppIcon.WARNING,
                title: '内容加载失败',
                message: this.currentTabError(),
                bare: true,
                actionLabel: '重试',
                onAction: () => { this.reloadFeed(); }
              })
              .padding({ top: DesignConstants.SPACING.XXL })
            }
            .width('100%')
            .height('100%')
            .align(Alignment.Top)
            .scrollBar(BarState.Off)
          } else if (this.currentTabMoments().length === 0) {
            Scroll() {
              this.buildEmptyState()
            }
            .width('100%')
            .height('100%')
            .align(Alignment.Top)
            .scrollBar(BarState.Off)
          } else if (this.activeTab === 1) {
            this.buildFeedFor(this.followingMoments)
          } else {
            this.buildFeedFor(this.moments)
          }
          }
          .width('100%')
          .height('100%')
          .opacity(this.enterOpacity)
          .translate({ y: this.enterOffset })
        }
        .width('100%')
        .layoutWeight(1)
        .pullToRefresh(false)
        .refreshOffset(64)
        .onRefreshing(() => { this.refreshHome(); })
      }

      .width('100%')
      .height('100%')
    }
  }

  /** 关注流未登录引导卡片 */
  @Builder
  private buildLoginPrompt() {
    Column({ space: DesignConstants.SPACING.MD }) {
      LucideIcon({
        icon: AppIcon.PERSON,
        iconSize: DesignConstants.COMPONENT.ICON_SIZE_LG,
        color: this.getPalette().accentBackground
      })
      Text('登录后查看关注动态')
        .fontSize(DesignConstants.FONT.SIZE.MD)
        .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
        .fontColor(this.getPalette().textPrimary)
      Text('关注同频的好友与活跃邻居，即时获取 TA 们的最新瞬间与生活记录。')
        .fontSize(DesignConstants.FONT.SIZE.SM)
        .fontColor(this.getPalette().textSecondary)
        .textAlign(TextAlign.Center)
        .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG })
      Button('立即登录')
        .fontSize(DesignConstants.FONT.SIZE.SM)
        .fontColor(this.getPalette().accentText)
        .backgroundColor(this.getPalette().accentBackground)
        .borderRadius(DesignConstants.RADIUS.MD)
        .height(36)
        .padding({ left: DesignConstants.SPACING.XL, right: DesignConstants.SPACING.XL })
        .onClick(() => AppRouter.push(PageNames.LOGIN))
    }
    .width('100%')
    .padding({ top: DesignConstants.SPACING.XXL })
    .alignItems(HorizontalAlign.Center)
  }

  /** 空态：分段感知友好文案 */
  @Builder
  private buildEmptyState() {
    EmptyState({
      icon: AppIcon.NEARBY,
      title: this.activeTab === 1 ? '暂无关注动态' : '还没有内容',
      message: this.activeTab === 1 ? '去「为你推荐」发现更多有趣的人，或去附近看看身边正在发生什么。' : '去附近看看，或者发布第一条动态。',
      bare: true,
      actionLabel: this.activeTab === 1 ? '去看看推荐' : '去附近看看',
      onAction: () => {
        if (this.activeTab === 1) {
          this.activeTab = 0;
        } else {
          AppRouter.push(PageNames.NEARBY);
        }
      }
    })
    .padding({ top: DesignConstants.SPACING.XXL })
  }

  /** 首屏加载骨架：与整卡图片卡同几何，避免加载完成时的布局跳动 */
  @Builder
  private buildFeedSkeleton() {
    // 与 web SkeletonFeed 同构：移动端 3:4 整卡图片位 + 顶部作者行（圆头像/两行条）+ 底部两行文本条，
    // 与真实 feed 卡同外壳尺寸（零位移；web 移动端 aspect-[3/4]，sm 以上才 4/5）
    List({ space: DesignConstants.PAGE_SHELL.SECTION_INNER_GAP }) {
      ForEach([0, 1, 2, 3], (item: number, index: number) => {
        ListItem() {
          SkeletonShimmer({ active: true }) {
            Stack({ alignContent: Alignment.TopStart }) {
              Column()
                .width('100%')
                .aspectRatio(3 / 4)
                .borderRadius(DesignConstants.SHAPE.CARD)
                .backgroundColor(this.getPalette().surfaceSubtle)

              Column() {
                Row({ space: DesignConstants.SPACING.SM }) {
                  Skeleton({
                    blockWidth: DesignConstants.COMPONENT.AVATAR_SIZE.XS,
                    blockHeight: DesignConstants.COMPONENT.AVATAR_SIZE.XS,
                    cornerRadius: DesignConstants.RADIUS.FULL
                  })
                  Column({ space: DesignConstants.SPACING.XS }) {
                    Skeleton({ blockWidth: '45%', blockHeight: DesignConstants.FONT.SIZE.SM, cornerRadius: DesignConstants.RADIUS.SM })
                    Skeleton({ blockWidth: '30%', blockHeight: DesignConstants.FONT.SIZE.XS, cornerRadius: DesignConstants.RADIUS.SM })
                  }
                  .layoutWeight(1)
                  .alignItems(HorizontalAlign.Start)
                }
                .width('100%')
                .alignItems(VerticalAlign.Center)

                Blank()

                Column({ space: DesignConstants.SPACING.SM }) {
                  Skeleton({ blockWidth: '68%', blockHeight: DesignConstants.FONT.SIZE.LG, cornerRadius: DesignConstants.RADIUS.SM })
                  Skeleton({ blockWidth: '42%', blockHeight: DesignConstants.FONT.SIZE.XS, cornerRadius: DesignConstants.RADIUS.SM })
                }
                .width('100%')
                .alignItems(HorizontalAlign.Start)
              }
              .width('100%')
              .height('100%')
              .padding(DesignConstants.SPACING.LG)
            }
            .width('100%')
            .clip(true)
          }
        }
      }, (item2: number, index2: number) => 'feed-skeleton-' + index2)
    }
    .width('100%')
    .height('100%')
    .edgeEffect(EdgeEffect.None)
    .padding({ top: DesignConstants.SPACING.XS, bottom: DesignConstants.SPACING.XL + DesignConstants.LAYOUT.MOBILE_DOCK_CONTENT_INSET })
    .scrollBar(BarState.Off)
    .onDidScroll(() => { this.updateBackToTop(); })
    .onAreaChange((oldArea: Area, newArea: Area) => { this.viewportHeight = Number(newArea.height); })
  }

  /** 把当前流按 2 列切行，List 行内双卡（GridItem 行高不由 aspectRatio 撑开，易内容溢出） */
  private feedRows(): MomentItem[][] {
    const moments: MomentItem[] = this.currentTabMoments();
    const rows: MomentItem[][] = [];
    for (let i = 0; i < moments.length; i += 2) {
      const row: MomentItem[] = [moments[i]];
      if (i + 1 < moments.length) {
        row.push(moments[i + 1]);
      }
      rows.push(row);
    }
    return rows;
  }

  /** 动态流双列瀑布流：奇偶分列各自堆叠（图片卡 3:4、文字卡按内容高度） */
  private feedColumns(moments: MomentItem[]): MomentItem[][] {
    const columns: MomentItem[][] = [[], []];
    for (let i = 0; i < moments.length; i++) {
      columns[i % 2].push(moments[i]);
    }
    return columns;
  }

  /** 动态流：双列瀑布流（对齐 web masonry）；按 tab 分支调用保证切换时重建 */
  @Builder
  private buildFeedFor(moments: MomentItem[]) {
    Scroll(this.backToTopScroller) {
      Row({ space: DesignConstants.SPACING.MD2 }) {
        ForEach(this.feedColumns(moments), (columnMoments: MomentItem[], columnIndex: number) => {
          Column({ space: DesignConstants.SPACING.MD2 }) {
            ForEach(columnMoments, (moment: MomentItem) => {
              MomentFeedCard({
                moment: moment,
                // R2 整卡图片卡：双列 3:4、信息覆盖图面（对齐 web HomeFeedItem mobile）
                variant: 'overlay',
                overlayAspectRatio: 0.75,
                dense: true,
                // R6 首屏优先：首 2 张卡封面高清档 + 立即创建（ArkUI 无 fetchpriority，登记平台差异）
                priority: columnIndex === 0 && columnMoments.indexOf(moment) < 2,
                onOpenDetail: (m: MomentItem) => this.openMomentDetail(m)
              })
                .width('100%')
            }, (moment: MomentItem) => moment.moment_id)
          }
          .layoutWeight(1)
          .alignItems(HorizontalAlign.Start)
        }, (columnMoments: MomentItem[], columnIndex: number) => `home-feed-col-${columnIndex}`)
      }
      .width('100%')
      .alignItems(VerticalAlign.Top)
      .padding({ top: DesignConstants.SPACING.XS, bottom: DesignConstants.SPACING.XL + DesignConstants.LAYOUT.MOBILE_DOCK_CONTENT_INSET })
    }
    .width('100%')
    .height('100%')
    .edgeEffect(EdgeEffect.None)
    .scrollBar(BarState.Off)
    .onDidScroll(() => { this.updateBackToTop(); })
  }

  @Builder
  private buildStickyHeader() {
    // 沉浸流顶栏：左侧品牌字标锚点，右侧搜索/通知/地图动作，平衡首屏视觉重心
    Row() {
      Row({ space: DesignConstants.SPACING.SM }) {
        // 对齐 web 移动端首页：真实品牌 Logo（同源 hotspot-logo.png）+ 14px 粗体字标，
        // 不再用「附近」Lucide 图标充当品牌。
        Image($r('app.media.hotspot_logo'))
          .width(DesignConstants.COMPONENT.BRAND_LOGO_SIZE)
          .height(DesignConstants.COMPONENT.BRAND_LOGO_SIZE)
          .borderRadius(DesignConstants.RADIUS.FULL)
          .objectFit(ImageFit.Cover)
        Text('HotSpot')
          .fontSize(DesignConstants.FONT.SIZE.MD)
          .fontWeight(DesignConstants.FONT.WEIGHT.BOLD)
          .fontColor(this.getPalette().textPrimary)
      }
      .alignItems(VerticalAlign.Center)
      .accessibilityText('HotSpot 首页')

      // Blank 撑开使左右两端对称锚定
      Blank()
      Row({ space: DesignConstants.SPACING.SM2 }) {
        // 搜索/通知入口：ghost（透明底 + 主文字色图标），对齐 web 移动端首页
        // PageHeader trailing（web 移动端首页只有搜索 + 通知两枚 ghost 图标）。
        // 地图入口不在首页：对齐 web 移动端，地图属「附近」页工具（见 NearbyPage 页头）。
        SurfaceIconButton({
          icon: AppIcon.SEARCH,
          accessibilityLabel: '搜索',
          kind: 'neutral',
          buttonSize: 44,
          glyphSize: 24,
          onPress: () => AppRouter.push(PageNames.SEARCH)
        })

        Stack({ alignContent: Alignment.TopEnd }) {
          SurfaceIconButton({
            icon: AppIcon.NOTIFICATION,
            accessibilityLabel: this.unreadCount.total_unread_count > 0
              ? `通知，${this.unreadCount.total_unread_count} 条未读`
              : '通知',
            kind: 'neutral',
            buttonSize: 44,
            glyphSize: 24,
            onPress: () => AppStorage.setOrCreate<boolean>('openNotificationCenter', true)
          })

          // 未读角标（对齐 Web HomeMobile 铃铛 badge：accent 实心圆 + 白字，最多显示 99+）
          if (this.unreadCount.total_unread_count > 0) {
            Text(this.unreadCount.total_unread_count > 99 ? '99+' : `${this.unreadCount.total_unread_count}`)
              .fontSize(DesignConstants.FONT.SIZE.XS2)
              .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
              .fontColor(this.getPalette().accentText)
              .textAlign(TextAlign.Center)
              .constraintSize({ minWidth: 16, minHeight: 16 })
              .padding({ left: 4, right: 4 })
              .borderRadius(DesignConstants.RADIUS.FULL)
              .backgroundColor(this.getPalette().accentBackground)
              .offset({ x: 2, y: -2 })
          }
        }
      }
      .flexShrink(0)
    }
    .width('100%')
    // 安全区：页头此前由 SystemPageHeader 承担 immersive 的顶部内缩，换成自绘 Row 后
    // 必须自己补 safeAreaTop，否则动作图标压在状态栏上（2026-10-20 端上实测）。
    // 横向留白由 PageShellContainer 的 gutter 统一提供（此处再加会双重内缩）。
    .padding({
      top: this.safeAreaTop + DesignConstants.SPACING.SM,
      bottom: DesignConstants.SPACING.XS
    })

  }

  // ==================== 地图卡片 ====================

  @Builder
  private buildSectionHeader(title: string, linkText: string, pressedIndex: number, onViewAll: () => void) {
    // 对齐前端 SectionHead.svelte：分区标题用真实标题层级（15px semibold），
    // eyebrow 仅用于表单/分组 label；右侧 link-btn 文字链接 + 右箭头
    Row() {
      Text(title)
        .fontSize(DesignConstants.FONT.SIZE.MD)
        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.MD))
        .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
        .fontColor(this.getPalette().textPrimary)

      Blank()

      Row({ space: DesignConstants.SPACING.HALF }) {
        Text(linkText)
          // 对齐前端 SectionHead 的 action（text-xs=11）与附近页：首页此前用 SM(12)，
          // 同一角色跨页字号不一致
          .fontSize(DesignConstants.FONT.SIZE.XS)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
          .fontColor(this.getPalette().accentBackground)
        LucideIcon({
          icon: AppIcon.ARROW_RIGHT,
          iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
          color: this.getPalette().accentBackground
        })
      }
      .scale(this.viewAllPressedIndex === pressedIndex
        ? { x: DesignConstants.INTERACTION.SCALE_PRESSED_PILL, y: DesignConstants.INTERACTION.SCALE_PRESSED_PILL }
        : { x: 1, y: 1 })
      .animation({
        curve: curves.springMotion(
          DesignConstants.INTERACTION.SPRING_RESPONSE_PRESS,
          DesignConstants.INTERACTION.SPRING_DAMPING_PRESS
        )
      })
      .onTouch((event: TouchEvent) => {
        if (event.type === TouchType.Down) {
          this.viewAllPressedIndex = pressedIndex;
        } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
          this.viewAllPressedIndex = -1;
        }
      })
      .onClick(onViewAll)
      // 触控热区：行高 ~20vp，垂直外扩到 MIN_HIT_TARGET（responseRegion 不占布局）
      .responseRegion({
        x: -DesignConstants.SPACING.MD,
        y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.COMPONENT.FILTER_CHIP_HEIGHT) / 2,
        width: '120%',
        height: DesignConstants.LAYOUT.MIN_HIT_TARGET
      })
    }
    .width('100%')
    // 区块标题 → 其内容：SECTION_INNER_GAP(12)，与区块之间的 SECTION_GAP(24) 形成
    // 2:1 层次——标题才在视觉上归属下方内容，而不是飘在两块之间
    .margin({ bottom: DesignConstants.PAGE_SHELL.SECTION_INNER_GAP })
  }

  // ==================== 一条流 ====================

  /**
   * 一条流的数据：关系流（我关注的人）在前，发现流按 moment_id 去重续后。
   * 两个流各自失败不影响另一条：任一为空就只展示另一条。
   * 使用 cachedDisplayedMoments 响应式缓存，避免 build() 周期内 4 次重复遍历与数组分配。
   */
  private displayedMoments(): MomentItem[] {
    return this.cachedDisplayedMoments;
  }
}

class GroupDetailParams {
  groupId: string = '';
}
