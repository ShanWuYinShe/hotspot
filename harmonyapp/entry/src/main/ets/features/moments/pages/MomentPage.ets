/**
 * 我的瞬间（/me/moments）
 *
 * 结构对齐 Android MeMomentsScreen 与设计稿「我的瞬间」87:3257：
 * - 页头（返回 + 标题）
 * - 筛选行：发布 / 喜欢 / 收藏 胶囊（带已加载数）+ 右侧「共 N 则记录」
 * - 两列 4:5 封面砖网格（MomentGridTile），底部为加载更多 / 到底提示
 * - 加载 / 失败 / 空态与分页行为跟 Android；「喜欢」档为鸿蒙已有能力，保留
 *
 * 数据分别来自 moments/fetch_created、users/fetch_reacted_moments、moments/fetch_favorites。
 */

import { GlobalStateManager } from '../../../core/state/GlobalStateManager';
import { ApiClient } from '../../../core/api/ApiClient';
import { PageNames, DefaultConfig } from '../../../constants/AppConstants';
import {
  MomentItem,
  FetchCreatedMomentsRequest,
  FetchFavoritesRequest,
  FetchUserReactedMomentsRequest,
  PaginationParams
} from '../../../core/types/api';
import { SystemPageHeader } from '../../../components/SystemPageHeader';
import { EmptyState, LoadingMoreIndicator, RefreshIndicator, ErrorState } from '../../../components/EmptyState';
import { SystemLoadingView } from '../../../components/SystemLoadingView';
import { ListEnd } from '../../../components/ListEnd';
import { PageShellContainer } from '../../../components/PageShellContainer';
import { TabsPillGroup, TabItem } from '../../../components/TabsPillGroup';
import { AppIcon } from '../../../components/SystemIcon';
import { LucideIcon } from '../../../components/LucideIcon';
import { MomentGridTile } from '../components/MomentGridTile';
import { DesignConstants, textLineHeight } from '../../../constants/DesignConstants';
import type { BreakpointType } from '../../../core/responsive/Breakpoint';
import { BasicDataSource } from '../../../core/utils/BasicDataSource';
import { SystemToast } from '../../../components/SystemToast';
import { AppRouter, LoginRouteParam, MomentDetailRouteParam } from '../../../core/router/AppRouter';
import { SafeAreaUtils } from '../../../core/utils/SafeAreaUtils';
import { SystemUiController } from '../../../core/utils/SystemUiController';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';
import { getErrorMessage } from '../../../core/network/ApiErrorUtil';
import { hilog } from '@kit.PerformanceAnalysisKit';

const DOMAIN_NUMBER: number = 0xFF05;
const TAG: string = 'MomentPage';
const PAGE_SIZE: number = DefaultConfig.PAGE_SIZE_LARGE;
const TAB_POSTS: number = 0;
const TAB_LIKED: number = 1;
const TAB_SAVED: number = 2;

interface TabFetchResult {
  code: number;
  message: string;
  items: MomentItem[];
  nextCursor: string;
}

@Preview
@Component
export struct MomentPage {
  @StorageProp('currentBreakpoint') currentBreakpoint: BreakpointType = 'sm';
  @StorageLink('safeAreaTop') safeAreaTop: number = 0;
  @StorageLink('safeAreaBottom') safeAreaBottom: number = 0;
  @StorageLink(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  private stateManager = GlobalStateManager.getInstance();
  private momentsDataSource: BasicDataSource<MomentItem> = new BasicDataSource<MomentItem>([]);
  private isDestroyed: boolean = false;

  @State activeTab: number = TAB_POSTS;
  @State posts: MomentItem[] = [];
  @State liked: MomentItem[] = [];
  @State saved: MomentItem[] = [];
  @State postsCursor: string = '';
  @State likedCursor: string = '';
  @State savedCursor: string = '';
  @State postsHasMore: boolean = false;
  @State likedHasMore: boolean = false;
  @State savedHasMore: boolean = false;
  @State loadedTabs: boolean[] = [false, false, false];
  @State isLoggedIn: boolean = false;
  @State isLoading: boolean = true;
  @State isRefreshing: boolean = false;
  @State isLoadingMore: boolean = false;
  /** 触底加载更多失败：网格底部给行内失败态 + 重试（不清空已加载内容） */
  @State loadMoreError: boolean = false;
  /** 正在首次加载的档位（-1 = 无）：该档显示加载态，避免先闪一下空态；按档记录，快速连切时不会卡在加载态 */
  @State loadingTab: number = -1;
  @State errorMessage: string = '';
  /** 网格滚动器：切换档位时回到顶部（对齐 Android requestScrollToItem(0)） */
  private gridScroller: Scroller = new Scroller();
  /** 网格当前是否已挂载（未挂载时滚动器未绑定，调用滚动会抛错） */
  private gridMounted: boolean = false;

  async aboutToAppear() {
    SystemUiController.syncWithCurrentTheme();
    const user = this.stateManager.getCurrentUser();
    if (!user) {
      this.isLoggedIn = false;
      this.isLoading = false;
      return;
    }
    this.isLoggedIn = true;
    await this.loadAllTabs();
  }

  aboutToDisappear(): void {
    this.isDestroyed = true;
  }

  private getCurrentThemePalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  private getUserId(): string {
    return this.stateManager.getCurrentUser()?.user_id ?? '';
  }

  private activeItems(): MomentItem[] {
    if (this.activeTab === TAB_LIKED) {
      return this.liked;
    }
    if (this.activeTab === TAB_SAVED) {
      return this.saved;
    }
    return this.posts;
  }

  private activeHasMore(): boolean {
    if (this.activeTab === TAB_LIKED) {
      return this.likedHasMore;
    }
    if (this.activeTab === TAB_SAVED) {
      return this.savedHasMore;
    }
    return this.postsHasMore;
  }

  private setTabData(tab: number, items: MomentItem[], cursor: string, hasMore: boolean): void {
    if (tab === TAB_LIKED) {
      this.liked = items;
      this.likedCursor = cursor;
      this.likedHasMore = hasMore;
    } else if (tab === TAB_SAVED) {
      this.saved = items;
      this.savedCursor = cursor;
      this.savedHasMore = hasMore;
    } else {
      this.posts = items;
      this.postsCursor = cursor;
      this.postsHasMore = hasMore;
    }
    const loaded: boolean[] = this.loadedTabs.slice();
    loaded[tab] = true;
    this.loadedTabs = loaded;
    if (tab === this.activeTab) {
      this.refreshDataSource();
    }
  }

  private refreshDataSource(): void {
    this.momentsDataSource.setData(this.activeItems());
  }

  private async fetchTab(tab: number, cursor: string): Promise<TabFetchResult> {
    const pagination: PaginationParams = { limit: PAGE_SIZE };
    if (cursor.length > 0) {
      pagination.cursor = cursor;
    }
    try {
      if (tab === TAB_LIKED) {
        const userId = this.getUserId();
        if (!userId) {
          return { code: 10100, message: '请先登录', items: [], nextCursor: '' };
        }
        const request: FetchUserReactedMomentsRequest = { user_id: userId, pagination };
        const response = await ApiClient.getUserReactedMoments(request);
        if (response.code === 0) {
          return {
            code: 0,
            message: '',
            items: response.data?.items ?? [],
            nextCursor: response.data?.next_cursor ?? ''
          };
        }
        return { code: response.code, message: getErrorMessage(response, '加载喜欢的瞬间失败'), items: [], nextCursor: '' };
      }
      if (tab === TAB_SAVED) {
        const request: FetchFavoritesRequest = { pagination };
        const response = await ApiClient.getMyFavorites(request);
        if (response.code === 0) {
          return {
            code: 0,
            message: '',
            items: response.data?.items ?? [],
            nextCursor: response.data?.next_cursor ?? ''
          };
        }
        return { code: response.code, message: getErrorMessage(response, '加载收藏的瞬间失败'), items: [], nextCursor: '' };
      }
      const request: FetchCreatedMomentsRequest = { pagination };
      const response = await ApiClient.getMyMoments(request);
      if (response.code === 0) {
        return {
          code: 0,
          message: '',
          items: response.data?.items ?? [],
          nextCursor: response.data?.next_cursor ?? ''
        };
      }
      return { code: response.code, message: getErrorMessage(response, '加载我的瞬间失败'), items: [], nextCursor: '' };
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, `加载我的瞬间失败: ${JSON.stringify(error)}`);
      return {
        code: -1,
        message: error instanceof Error ? error.message : '加载我的瞬间失败',
        items: [],
        nextCursor: ''
      };
    }
  }

  private async loadAllTabs(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = '';
    await this.loadTab(TAB_POSTS, true);
    await this.loadTab(TAB_LIKED, true);
    await this.loadTab(TAB_SAVED, true);
    if (!this.isDestroyed) {
      this.isLoading = false;
      this.refreshDataSource();
    }
  }

  private async loadTab(tab: number, replace: boolean): Promise<void> {
    const cursor = replace ? '' : this.cursorForTab(tab);
    const result = await this.fetchTab(tab, cursor);
    if (this.isDestroyed) {
      return;
    }
    if (result.code === 10100) {
      this.isLoggedIn = false;
      return;
    }
    if (result.code !== 0) {
      if (replace) {
        this.errorMessage = result.message;
        this.setTabData(tab, [], '', false);
      } else {
        this.loadMoreError = true;
      }
      return;
    }
    const existing = replace ? [] : this.itemsForTab(tab);
    const nextItems = existing.concat(result.items);
    this.setTabData(tab, nextItems, result.nextCursor, result.nextCursor.length > 0);
    this.loadMoreError = false;
  }

  private cursorForTab(tab: number): string {
    if (tab === TAB_LIKED) {
      return this.likedCursor;
    }
    if (tab === TAB_SAVED) {
      return this.savedCursor;
    }
    return this.postsCursor;
  }

  private itemsForTab(tab: number): MomentItem[] {
    if (tab === TAB_LIKED) {
      return this.liked;
    }
    if (tab === TAB_SAVED) {
      return this.saved;
    }
    return this.posts;
  }

  private switchTab(index: number): void {
    if (index === this.activeTab || this.isLoading) {
      return;
    }
    this.activeTab = index;
    this.loadMoreError = false;
    this.refreshDataSource();
    if (this.gridMounted) {
      this.gridScroller.scrollTo({ xOffset: 0, yOffset: 0 });
    }
    if (!this.loadedTabs[index]) {
      this.loadingTab = index;
      this.loadTab(index, true).then(() => {
        if (this.loadingTab === index) {
          this.loadingTab = -1;
        }
      });
    }
  }

  private async refreshActive(): Promise<void> {
    if (this.isRefreshing) {
      return;
    }
    this.isRefreshing = true;
    await this.loadTab(this.activeTab, true);
    if (!this.isDestroyed) {
      this.isRefreshing = false;
      this.refreshDataSource();
    }
  }

  private async loadMore(): Promise<void> {
    if (this.isLoadingMore || !this.activeHasMore()) {
      return;
    }
    this.isLoadingMore = true;
    await this.loadTab(this.activeTab, false);
    if (!this.isDestroyed) {
      this.isLoadingMore = false;
    }
  }

  private openComposer(): void {
    const currentUser = this.stateManager.getCurrentUser();
    if (!currentUser) {
      SystemToast.showWarning('请先登录后再发布', this.getUIContext());
      const lp = new LoginRouteParam();
      lp.reason = 'action_required';
      lp.action = '发布瞬间';
      lp.redirectUrl = PageNames.CREATE_MOMENT;
      AppRouter.push(PageNames.LOGIN, lp);
      return;
    }
    AppRouter.push(PageNames.CREATE_MOMENT);
  }

  private openLogin(): void {
    const lp = new LoginRouteParam();
    lp.reason = 'action_required';
    lp.action = '查看我的瞬间';
    lp.redirectUrl = PageNames.MOMENT;
    AppRouter.push(PageNames.LOGIN, lp);
  }

  private openMomentDetail(moment: MomentItem): void {
    if (!moment.moment_id) {
      return;
    }
    const params = new MomentDetailRouteParam();
    params.momentId = moment.moment_id;
    AppRouter.push(PageNames.MOMENT_DETAIL, params);
  }

  private getEmptyIcon(): AppIcon {
    if (this.activeTab === TAB_LIKED) {
      return AppIcon.HEART;
    }
    if (this.activeTab === TAB_SAVED) {
      return AppIcon.BOOKMARK;
    }
    return AppIcon.PHOTO;
  }

  /** 空态文案：发布 / 收藏两档与 Android 一致；「喜欢」档为鸿蒙已有能力，文案同构 */
  private getEmptyTitle(): string {
    if (this.activeTab === TAB_LIKED) {
      return '还没有喜欢的瞬间';
    }
    if (this.activeTab === TAB_SAVED) {
      return '还没有收藏过瞬间';
    }
    return '还没有发布过瞬间';
  }

  private getEmptyMessage(): string {
    if (this.activeTab === TAB_LIKED) {
      return '在瞬间详情里点亮爱心，之后可以在这里快速找到。';
    }
    if (this.activeTab === TAB_SAVED) {
      return '在瞬间详情里收藏喜欢的内容，之后可以在这里快速找到。';
    }
    return '发布的内容会按时间倒序出现在这里，包括仅自己可见的私密瞬间。';
  }

  /** 空态动作：发布档给发布入口（页头不再带发布钮），其余档与 Android 一致为刷新 */
  private getEmptyActionLabel(): string {
    return this.activeTab === TAB_POSTS ? '发布瞬间' : '刷新';
  }

  private onEmptyAction(): void {
    if (this.activeTab === TAB_POSTS) {
      this.openComposer();
    } else {
      this.refreshActive();
    }
  }

  build() {
    NavDestination() {
      PageShellContainer({ variant: 'default', currentBreakpoint: this.currentBreakpoint }) {
        Column() {
          SystemPageHeader({
            title: '我的瞬间',
            backgroundVariant: 'transparent',
            showBackButton: true,
            onBack: () => { AppRouter.pop(); }
          })

          // 筛选行：左胶囊（发布 N / 喜欢 N / 收藏 N，N = 该档已加载数），右「共 N 则记录」
          Row() {
            Scroll() {
              TabsPillGroup({
                variant: 'pills',
                freeWidth: true,
                tabs: [
                  { label: `发布 ${this.posts.length}` },
                  { label: `喜欢 ${this.liked.length}` },
                  { label: `收藏 ${this.saved.length}` }
                ] as TabItem[],
                activeIndex: this.activeTab,
                actions: {
                  onChange: (index: number) => { this.switchTab(index); }
                }
              })
            }
            .scrollable(ScrollDirection.Horizontal)
            .scrollBar(BarState.Off)
            .align(Alignment.Start)
            .layoutWeight(1)

            LucideIcon({
              icon: AppIcon.CALENDAR,
              iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
              color: this.getCurrentThemePalette().textSecondary
            })
              .margin({ left: DesignConstants.SPACING.SM })
            Text(`共 ${this.activeItems().length} 则记录`)
              .fontSize(DesignConstants.FONT.SIZE.XS)
              .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
              .fontColor(this.getCurrentThemePalette().textSecondary)
              .maxLines(1)
              .flexShrink(0)
              .margin({ left: DesignConstants.SPACING.SM2 })
          }
          .width('100%')
          .alignItems(VerticalAlign.Center)
          .padding({ top: DesignConstants.SPACING.SM2, bottom: DesignConstants.SPACING.SM2 })

          if (this.isLoading || this.loadingTab === this.activeTab) {
            SystemLoadingView({ message: '正在加载瞬间…' })
              .layoutWeight(1)
          } else if (!this.isLoggedIn) {
            // 访客态（鸿蒙已有引导，Android 由根门禁拦截）：保留登录引导
            EmptyState({
              spotlight: true,
              icon: AppIcon.PERSON,
              title: '登录后查看',
              message: '登录后即可查看你的瞬间与收藏',
              actionLabel: '去登录',
              onAction: () => { this.openLogin(); }
            })
              .layoutWeight(1)
          } else if (this.errorMessage.length > 0 && this.activeItems().length === 0) {
            ErrorState({
              message: this.errorMessage,
              onRetry: () => { this.loadTab(this.activeTab, true); }
            })
              .layoutWeight(1)
          } else if (this.activeItems().length === 0) {
            EmptyState({
              icon: this.getEmptyIcon(),
              title: this.getEmptyTitle(),
              message: this.getEmptyMessage(),
              actionLabel: this.getEmptyActionLabel(),
              onAction: () => { this.onEmptyAction(); }
            })
              .layoutWeight(1)
          } else {
            Refresh({ refreshing: $$this.isRefreshing, builder: RefreshIndicator }) {
              Column() {
                this.buildMomentGrid()
              }
              .width('100%')
              .height('100%')
            }
            .layoutWeight(1)
            .pullToRefresh(false)
            .refreshOffset(64)
            .onRefreshing(() => { this.refreshActive(); })
          }
        }
        .width('100%')
        .height('100%')
      }
    }
    .hideTitleBar(true)
  }

  /** 两列 4:5 封面砖网格（间距 12，与 Android LazyVerticalGrid 同栅格）；分页状态条是跨列页脚，随内容滚动 */
  @Builder
  private buildMomentGrid() {
    WaterFlow({
      scroller: this.gridScroller,
      footer: () => { this.buildGridFooter(); }
    }) {
      LazyForEach(this.momentsDataSource, (moment: MomentItem, index: number) => {
        FlowItem() {
          MomentGridTile({
            moment: moment,
            priority: index < 2,
            onTap: (item: MomentItem) => { this.openMomentDetail(item); }
          })
        }
      }, (moment: MomentItem) => moment.moment_id)
    }
    .columnsTemplate('1fr 1fr')
    .columnsGap(DesignConstants.SPACING.MD)
    .rowsGap(DesignConstants.SPACING.MD)
    .width('100%')
    .layoutWeight(1)
    .cachedCount(4)
    .edgeEffect(EdgeEffect.None)
    .scrollBar(BarState.Off)
    .padding({
      top: DesignConstants.SPACING.SM,
      bottom: SafeAreaUtils.resolveBottomPadding(this.safeAreaBottom, DesignConstants.SPACING.XXL, 0)
    })
    .onAppear(() => { this.gridMounted = true; })
    .onDisAppear(() => { this.gridMounted = false; })
    .onReachEnd(() => { this.loadMore(); })
  }

  /** 分页状态条：加载更多 → 行内失败（可重试，不清空已加载内容）→ 到底提示 */
  @Builder
  private buildGridFooter() {
    if (this.isLoadingMore) {
      LoadingMoreIndicator()
    } else if (this.loadMoreError) {
      ErrorState({
        message: '加载失败',
        wrapContent: true,
        onRetry: () => { this.loadMore(); }
      })
    } else if (!this.activeHasMore()) {
      ListEnd()
    }
  }
}

@Builder
export function MomentPageBuilder() {
  MomentPage()
}
