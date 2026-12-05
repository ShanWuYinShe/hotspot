/**
 * 附近瞬间页面（术语与 web 统一：spec 权威术语为「生活瞬间」；原「附近动态」已改名）
 * 结构对齐 Android NearbyMomentsScreen 与设计稿「附近瞬间」87:3995：
 * 页头（返回 + 标题 + 行内定位胶囊）→ 筛选胶囊（全部 + 数据派生标签）→ 两列瞬间墙卡
 * （MomentWallCard）。本页是二级页：带返回、不显示底部 Dock。
 */

import { GlobalStateManager, KEY_CURRENT_LOCATION, KEY_BROWSE_ANCHOR } from '../../../core/state/GlobalStateManager';
import { PageShellContainer } from '../../../components/PageShellContainer';
import type { BreakpointType } from '../../../core/responsive/Breakpoint';
import { isDesktopForm } from '../../../core/responsive/Breakpoint';
import { LocationInfo } from '../../../core/location/LocationUtil';
import { ApiClient } from '../../../core/api/ApiClient';
import { getErrorMessage } from '../../../core/network/ApiErrorUtil';
import { AppRouter, MomentDetailRouteParam } from '../../../core/router/AppRouter';
import { PageNames, DefaultConfig } from '../../../constants/AppConstants';
import { InteractionStateStore } from '../../../core/state/InteractionStateStore';
import {
  MomentItem,
  GeoPoint, PaginationParams,
  FetchNearbyMomentsRequest,
  ApiResponse, PaginatedData
} from '../../../core/types/api';
import { SystemLoadingView } from '../../../components/SystemLoadingView';
import { SystemPageHeader } from '../../../components/SystemPageHeader';
import { TabsPillGroup, TabItem } from '../../../components/TabsPillGroup';
import { DesignConstants } from '../../../constants/DesignConstants';
import { MotionUtil } from '../../../core/accessibility/MotionUtil';
import { BackToTopButton } from '../../../components/BackToTopButton';
import { ListEnd } from '../../../components/ListEnd';
import { AppIcon } from '../../../components/SystemIcon';
import { MomentWallCard } from '../components/MomentWallCard';
import { LoadingUtil } from '../../../core/utils/LoadingUtil';
import { BasicDataSource } from '../../../core/utils/BasicDataSource';
import { SystemUiController } from '../../../core/utils/SystemUiController';
import { SafeAreaUtils } from '../../../core/utils/SafeAreaUtils';
import { EmptyState, RefreshIndicator, LoadingMoreIndicator, ErrorState } from '../../../components/EmptyState';
import { hilog } from '@kit.PerformanceAnalysisKit';

const DOMAIN_NUMBER: number = 0xFF11;
const TAG: string = 'MomentsFeedPage';

@Preview
@Component
export struct MomentsFeedPage {
  @StorageLink(KEY_BROWSE_ANCHOR) browseAnchor: LocationInfo | null = null;
  @StorageLink(KEY_CURRENT_LOCATION) currentLocation: LocationInfo | null = null;
  @StorageLink('safeAreaBottom') safeAreaBottom: number = 0;
  @StorageProp('currentBreakpoint') currentBreakpoint: BreakpointType = 'sm';
  @StorageProp('currentWidthVp') currentWidthVp: number = 0;
  /** 作为路由页 push 时显示返回按钮（桌面布局内嵌时隐藏） */
  @Prop showBackButton: boolean = false;

  @State isLoading: boolean = true;
  @State errorMessage: string = '';
  @State hotMoments: MomentItem[] = [];
  private hotMomentsDataSource: BasicDataSource<MomentItem> = new BasicDataSource<MomentItem>([]);
  private interactionStore = InteractionStateStore.getInstance();
  private isDestroyed: boolean = false;
  @State isRefreshing: boolean = false;
  /** 触底加载更多状态（cursor 分页，照 NearbyUsersListPage 模式） */
  @State isLoadingMore: boolean = false;
  @State hasMore: boolean = false;
  @State nextCursor: string = '';
  @State activeTag: string = '';
  /** R7 内容进场（只包内容区；首屏为导航进入，播放） */
  @State private enterOpacity: number = 1;
  @State private enterOffset: number = 0;
  @State private showBackToTop: boolean = false;
  @State private viewportHeight: number = 0;
  /** 瀑布流实际宽（vp），由 onAreaChange 回写；单卡宽按它均分后显式下发给卡片 */
  @State private wallWidth: number = 0;
  private backToTopScroller: Scroller = new Scroller();
  private enterPlayed: boolean = false;
  /** 动态 tag 列表（从前 N 条 moment.tags 聚合去重，对齐前端 moments tagsList 派生模式） */
  @State hotTags: string[] = [];

  // 2026-10-19 信息架构调整（与 web 同口径）：本页是**地理叶子页**，只承担「周边」流——
  // 分类切换器、「热门/关注」数据分支、推荐用户/群组与桌面右栏均已移除；
  // 「热门」（算法轴）与「关注」（关系轴）归首页两个段（首页「发现」/「关注」）。
  // 标签药片（hotTags）保留为筛选维度。

  /** 行内定位胶囊文案（对齐 Android NearbyLocationChip：{位置} · 5km 内 · N 则） */
  private getLocationSubtitle(): string {
    const name = (this.browseAnchor ?? this.currentLocation)?.locationName ?? '';
    const base = name.length > 0 ? `${name} · 5km 内` : '附近 · 5km 内';
    return this.hotMoments.length > 0 ? `${base} · ${this.hotMoments.length} 则` : base;
  }

  /** 标签药片客户端过滤：activeTag 为空（未选）时恢复全部 */
  private getVisibleMoments(): MomentItem[] {
    if (!this.activeTag) {
      return this.hotMoments;
    }
    const tag = this.activeTag;
    return this.hotMoments.filter((moment: MomentItem) => (moment.tags ?? []).includes(tag));
  }

  /** 动态聚合 tag 药片（从前 N 条 moment.tags 去重 + 取前 8；对齐前端 tagsList 派生） */
  private deriveHotTags(): void {
    const collected: Set<string> = new Set();
    for (const moment of this.hotMoments) {
      for (const tag of moment.tags ?? []) {
        if (tag && tag.length > 0 && tag.length <= 12) {
          collected.add(tag);
          if (collected.size >= 8) break;
        }
      }
      if (collected.size >= 8) break;
    }
    this.hotTags = Array.from(collected);
    // 当前选中的 tag 已不在新列表 → 清空，恢复全部
    if (this.activeTag && !this.hotTags.includes(this.activeTag)) {
      this.activeTag = '';
    }
  }

  /** 同步过滤到数据源（activeTag 变更/数据加载后调用，保持数据源与筛选一致） */
  private refreshVisibleDataSource(): void {
    this.hotMomentsDataSource.setData(this.getVisibleMoments());
  }

  async aboutToAppear() {
    SystemUiController.syncWithCurrentTheme();
    await this.loadData();
  }

  aboutToDisappear(): void {
    this.isDestroyed = true;
  }

  private hasAnyData(): boolean {
    return this.hotMoments.length > 0;
  }

  /** 唯一数据源：附近瞬间（moments/fetch_nearby，距离序；reference_point 可选） */
  private async loadNearbyFeed(): Promise<void> {
    const version = this.loadVersion;
    const refLoc: LocationInfo | null = this.browseAnchor ?? this.currentLocation;
    // 契约：reference_point 可选，无定位时不传（服务端按回退链解析），不再用 0,0 兜底
    const refPoint: GeoPoint | undefined = refLoc ? { latitude: refLoc.latitude, longitude: refLoc.longitude } : undefined;
    const request: FetchNearbyMomentsRequest = {
      reference_point: refPoint,
      radius: DefaultConfig.NEARBY_RADIUS,
      pagination: { limit: 20 }
    };
    const response = await LoadingUtil.withMinimumTime(() => ApiClient.fetchNearbyMoments(request));
    if (this.isDestroyed || version !== this.loadVersion) return;
    if (response.code === 0) {
      this.hotMoments = response.data?.items ?? [];
      this.storeCursor(response);
      this.deriveHotTags();
      this.hotMomentsDataSource.setData(this.getVisibleMoments());
      this.hotMoments.forEach((item: MomentItem) => this.interactionStore.patchMomentFromItem(item));
    } else if (!this.hasAnyData()) {
      this.errorMessage = getErrorMessage(response, '加载附近瞬间失败');
    }
  }

  /** 记录分页游标（spec：next_cursor 恒在，null = 没有更多） */
  private storeCursor(response: ApiResponse<PaginatedData<MomentItem>>): void {
    this.hasMore = !!(response.data?.next_cursor);
    this.nextCursor = response.data?.next_cursor ?? '';
  }

  /** 触底加载更多（cursor 分页）：追加并同步 tag 过滤与互动态 */
  private async loadMoreMoments(): Promise<void> {
    if (this.isLoadingMore || !this.hasMore || this.isLoading) return;
    const version = this.loadVersion;
    this.isLoadingMore = true;
    try {
      const refLoc: LocationInfo | null = this.browseAnchor ?? this.currentLocation;
      const refPoint: GeoPoint | undefined = refLoc ? { latitude: refLoc.latitude, longitude: refLoc.longitude } : undefined;
      const pagination: PaginationParams = { limit: 20, cursor: this.nextCursor };
      const request: FetchNearbyMomentsRequest = {
        reference_point: refPoint,
        radius: DefaultConfig.NEARBY_RADIUS,
        pagination: pagination
      };
      const response: ApiResponse<PaginatedData<MomentItem>> = await ApiClient.fetchNearbyMoments(request);
      if (this.isDestroyed || version !== this.loadVersion) return;
      if (response.code === 0) {
        // 按 moment_id 去重后追加，避免游标边界重复项打崩 LazyForEach 键
        const known = new Set<string>(this.hotMoments.map((m: MomentItem) => m.moment_id));
        const fresh = (response.data?.items ?? []).filter((m: MomentItem) => m.moment_id && !known.has(m.moment_id));
        this.hotMoments = this.hotMoments.concat(fresh);
        fresh.forEach((item: MomentItem) => this.interactionStore.patchMomentFromItem(item));
        this.storeCursor(response);
        this.deriveHotTags();
        this.refreshVisibleDataSource();
      }
    } catch {
      // 静默失败：保持游标不变，用户再次触底即可重试
    } finally {
      this.isLoadingMore = false;
    }
  }

  /** 数据加载版本号：快速刷新时旧响应不覆盖新内容 */
  private loadVersion: number = 0;

  private async loadData(refresh: boolean = false): Promise<void> {
    const version = ++this.loadVersion;
    if (!refresh) { this.isLoading = true; }
    this.errorMessage = '';
    // 首屏/刷新重置游标，避免残留上一轮 hasMore 误触发触底加载
    this.hasMore = false;
    this.nextCursor = '';
    try {
      await this.loadNearbyFeed();
    } catch {
      hilog.error(DOMAIN_NUMBER, TAG, '加载附近瞬间失败');
      if (!this.hasAnyData()) {
        this.errorMessage = '加载附近瞬间失败';
      }
    } finally {
      this.isLoading = false;
      this.isRefreshing = false;
      if (this.hasAnyData()) {
        this.resetContentEnter();
        this.playContentEnter();
      }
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

  /** 筛选胶囊切换（对齐前端 activeTag === id ? null : id；组件只派发未选中项的点击） */
  private onFilterChange(index: number): void {
    const tag = index <= 0 ? '' : (this.hotTags[index - 1] ?? '');
    this.activeTag = tag;
    this.refreshVisibleDataSource();
    // 内容替换（标签筛选）：重播进场
    this.resetContentEnter();
    this.playContentEnter();
  }

  // 注意：overlay builder 不能返回空——空 overlay 节点会拦截下层点击/滚动手势
  // （实测搜索结果 Tab、结果行点击全部失效）。始终渲染全屏 Row + HitTestMode.Transparent，
  // 空白区域手势穿透，按钮区域可点。
  @Builder
  private buildBackToTopOverlay() {
    Row() {
      if (this.showBackToTop) {
        BackToTopButton({
          visible: true,
          onTap: () => { this.scrollToTop(); }
        })
      }
    }
    .width('100%')
    .height('100%')
    .padding({ right: DesignConstants.SPACING.LG, bottom: DesignConstants.SPACING.XXL })
    .justifyContent(FlexAlign.End)
    .alignItems(VerticalAlign.Bottom)
    .hitTestBehavior(HitTestMode.Transparent)
  }

  build() {
    NavDestination() {
      PageShellContainer({ variant: 'feed-medium', currentBreakpoint: this.currentBreakpoint }) {
        Column() {
          // 页头：返回 + 标题 + 行内定位胶囊（设计稿 87:3995：定位胶囊与标题同行）
          SystemPageHeader({
            title: '附近瞬间',
            subtitle: this.getLocationSubtitle(),
            subtitleIcon: AppIcon.LOCATION,
            subtitleCapsule: true,
            subtitleInline: true,
            backgroundVariant: 'transparent',
            showBackButton: this.showBackButton,
            onBack: this.showBackButton ? () => { AppRouter.pop(); } : null
          })

          Column() {
            // 筛选胶囊：全部 + 数据派生标签；选中 accent 实底（对齐 Android NearbyFilterChips）
            Scroll() {
              TabsPillGroup({
                variant: 'filterSolid',
                freeWidth: true,
                tabs: [{ label: '全部' } as TabItem].concat(this.hotTags.map((tag: string): TabItem => ({ label: tag }))),
                activeIndex: this.activeTag ? Math.max(0, this.hotTags.indexOf(this.activeTag) + 1) : 0,
                actions: {
                  onChange: (index: number) => { this.onFilterChange(index); }
                }
              })
            }
            .scrollable(ScrollDirection.Horizontal)
            .scrollBar(BarState.Off)
            .width('100%')
            .align(Alignment.Start)
            .margin({ top: DesignConstants.SPACING.XS })

            if (this.isLoading) {
              SystemLoadingView({ message: '正在寻找附近瞬间…' })
                .layoutWeight(1)
            } else if (!this.hasAnyData() && this.errorMessage) {
              ErrorState({
                message: this.errorMessage,
                onRetry: () => { this.loadData(); }
              })
                .layoutWeight(1)
                .margin({ top: DesignConstants.SPACING.LG })
            } else if (this.getVisibleMoments().length === 0) {
              // 空态：标签过滤后为空给「查看全部」；整片无内容给发布入口（对齐 Android 空态文案）
              Column() {
                if (this.activeTag) {
                  EmptyState({
                    icon: AppIcon.NEARBY,
                    iconTone: 'accent',
                    title: `「${this.activeTag}」标签下暂时没有瞬间`,
                    message: '换个标签看看，或查看全部附近瞬间。',
                    actionLabel: '查看全部',
                    onAction: () => { this.onFilterChange(0); }
                  })
                } else {
                  EmptyState({
                    icon: AppIcon.NEARBY,
                    iconTone: 'accent',
                    title: '附近还没有瞬间',
                    message: '去全景地图看看身边正在发生什么，或者发布属于你的第一条瞬间。',
                    actionLabel: '发布第一条瞬间',
                    actionVariant: 'primary',
                    onAction: () => { AppRouter.push(PageNames.CREATE_MOMENT); }
                  })
                }
              }
              .width('100%')
              .layoutWeight(1)
            } else {
              // 注意：这里**不能**用裸 `{ }` 块包裹（2026-10-19 端上实测缺陷）：ArkUI 的块不是
              // 容器，内部的 layoutWeight(1) 不会生效，Column 高度塌陷 → WaterFlow 高度为 0 →
              // 页头计数正常但一条内容都不渲染（表现为"内容区全空"）。
              Column() {
                this.buildMomentFeed()
              }
              .width('100%')
              .layoutWeight(1)
            }
          }
          .width('100%')
          .layoutWeight(1)
        }
        .width('100%')
        .height('100%')
      }
    }
    .hideTitleBar(true)
  }

  // ==================== 瞬间墙（移动 / 平板 2 列，桌面 3 列） ====================
  // 筛选胶囊固定在墙上方（不随流滚动）以保留 WaterFlow 虚拟化；无首卡 hero，全部项进统一墙。
  @Builder
  buildMomentFeed() {
    Column() {
      // R7 内容进场（只包内容区，不含页头与筛选行）
      Column() {
        // Refresh 直接包可滚动的 WaterFlow（子组件需为滚动组件下拉刷新才生效）
        Refresh({ refreshing: $$this.isRefreshing, builder: RefreshIndicator }) {
          Column() {
            WaterFlow({
              scroller: this.backToTopScroller,
              footer: () => { this.buildFeedFooter(); }
            }) {
              ForEach(this.getVisibleMoments(), (moment: MomentItem, index: number) => {
                FlowItem() {
                  MomentWallCard({
                    moment: moment,
                    cardWidth: this.getCardWidth(),
                    priority: index < this.getWallColumns(),
                    onOpenDetail: (item: MomentItem) => this.openMomentDetail(item)
                  })
                }
              }, (moment: MomentItem) => moment.moment_id)
            }
            .columnsTemplate(this.getWallColumns() === 3 ? '1fr 1fr 1fr' : '1fr 1fr')
            .columnsGap(DesignConstants.SPACING.MD)
            .rowsGap(DesignConstants.SPACING.MD)
            .cachedCount(4)
            .width('100%')
            .layoutWeight(1)
            .padding({
              top: DesignConstants.SPACING.SM,
              bottom: SafeAreaUtils.resolveBottomPadding(this.safeAreaBottom, DesignConstants.SPACING.XXL, 0)
            })
            .edgeEffect(EdgeEffect.None)
            .scrollBar(BarState.Off)
            .onReachEnd(() => { this.loadMoreMoments(); })
            .onDidScroll(() => { this.updateBackToTop(); })
            .onAreaChange((_oldArea: Area, newArea: Area) => {
              this.viewportHeight = Number(newArea.height);
              this.wallWidth = Number(newArea.width);
            })
          }
          .width('100%')
          .height('100%')
        }
        .width('100%')
        .layoutWeight(1)
        .pullToRefresh(false)
        .refreshOffset(64)
        .onRefreshing(() => { this.loadData(true); })
      }
      .width('100%')
      .layoutWeight(1)
      .opacity(this.enterOpacity)
      .translate({ y: this.enterOffset })
    }
    .overlay(this.buildBackToTopOverlay(), { align: Alignment.BottomEnd })
    .width('100%')
    .height('100%')
  }

  /** 分页状态条（WaterFlow 跨列页脚，随内容滚动）：还有下一页显示加载更多，否则到底提示 */
  @Builder
  private buildFeedFooter() {
    if (this.hasMore) {
      LoadingMoreIndicator()
    } else {
      ListEnd()
    }
  }

  /**
   * 单卡宽（vp）=（墙宽 − 列间距）÷ 列数。
   * 必须显式下发：FlowItem 子节点写 width('100%') 时以整条瀑布流为基准（端上实测 980 > 列宽 471，
   * 左右两列互相压叠），不设宽度又退成按内容自适应。0 表示墙宽尚未测得（首帧），卡片退回 100%。
   */
  private getCardWidth(): number {
    if (this.wallWidth <= 0) {
      return 0;
    }
    const columns = this.getWallColumns();
    return Math.max(0, (this.wallWidth - DesignConstants.SPACING.MD * (columns - 1)) / columns);
  }

  private getWallColumns(): number {
    // 对齐前端 /nearby/moments gridColumns：mobile 2 / tablet 2 / desktop 3
    return isDesktopForm(this.currentBreakpoint, this.currentWidthVp) ? 3 : 2;
  }

  private openMomentDetail(moment: MomentItem): void {
    if (!moment.moment_id) return;
    const params = new MomentDetailRouteParam();
    params.momentId = moment.moment_id;
    AppRouter.push(PageNames.MOMENT_DETAIL, params);
  }
}

@Builder
export function MomentsFeedPageBuilder() {
  MomentsFeedPage({ showBackButton: true })
}
