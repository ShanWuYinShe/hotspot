/**
 * 附近的人 - 独立列表页
 * 对齐前端 /nearby/people（web 390 移动端）：页头 18/600 + 位置副标题；正文 2 列
 * 白底名片卡墙（桌面 3 列，列/行间距 12；卡内居中头像/姓名/副行 + 关注 pill）；
 * 搜索/排序/分类行保留；下拉刷新 + 上拉分页。数据来自 users/search。
 */

import { GlobalStateManager, KEY_BROWSE_ANCHOR, KEY_CURRENT_LOCATION } from '../../../core/state/GlobalStateManager';
import { PageShellContainer } from '../../../components/PageShellContainer';
import { isDesktopForm, BreakpointType } from '../../../core/responsive/Breakpoint';
import { LocationInfo, LocationUtil } from '../../../core/location/LocationUtil';
import { ApiClient } from '../../../core/api/ApiClient';
import { AppRouter } from '../../../core/router/AppRouter';
import { PageNames, DefaultConfig } from '../../../constants/AppConstants';
import { UserItem, GeoPoint, SearchUsersRequest } from '../../../core/types/api';
import { UserCard } from '../components/UserCard';
import { CardGridSkeleton } from '../../../components/states/CardGridSkeleton';
import { SystemInput } from '../../../components/SystemInput';
import { DesignConstants, textLineHeight } from '../../../constants/DesignConstants';
import { ListEnd } from '../../../components/ListEnd';
import { AppIcon } from '../../../components/SystemIcon';
import { LucideIcon } from '../../../components/LucideIcon';
import { LoadingUtil } from '../../../core/utils/LoadingUtil';
import { BasicDataSource } from '../../../core/utils/BasicDataSource';
import { EmptyState, RefreshIndicator, LoadingMoreIndicator } from '../../../components/EmptyState';
import { SystemPageHeader } from '../../../components/SystemPageHeader';
import { SurfaceIconButton } from '../../../components/SurfaceIconButton';
import { TabsPillGroup, TabItem } from '../../../components/TabsPillGroup';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';
import { getErrorMessage } from '../../../core/network/ApiErrorUtil';

@Preview
@Component
export struct NearbyUsersListPage {
  @StorageProp('currentBreakpoint') currentBreakpoint: BreakpointType = 'sm';
  @StorageProp('currentWidthVp') currentWidthVp: number = 0;
  @StorageLink(KEY_BROWSE_ANCHOR) @Watch('onBrowseAnchorChanged') browseAnchor: LocationInfo | null = null;
  @StorageLink(KEY_CURRENT_LOCATION) currentLocation: LocationInfo | null = null;
  @StorageLink(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;
  @StorageLink('safeAreaTop') safeAreaTop: number = 0;
  @StorageLink('safeAreaBottom') safeAreaBottom: number = 0;

  @State users: UserItem[] = [];
  @State isLoading: boolean = true;
  @State isRefreshing: boolean = false;
  @State isLoadingMore: boolean = false;
  @State hasMore: boolean = false;
  @State nextCursor: string = '';
  @State errorMessage: string = '';
  @State keyword: string = '';
  @State activeSort: string = 'distance';
  // 「在线」tab：users/search 接口无在线筛选/排序参数，但 UserItem 带 presence_status，
  // 因此「在线」为客户端过滤开关（不改变服务端 sort_by）
  @State onlineOnly: boolean = false;
  // 附近域统一分类词库（对齐前端 nearby/shared/categories.ts NEARBY_CATEGORIES：
  // 全部/摄影/户外/旅行/音乐/美食/阅读/健身 —— 附近的人与附近群组共用同一套，
  // 此前两端词库割裂：本端群组用「游戏」、人用「运动/艺术」，前端均无对应项，选中必空结果）
  @State activeTag: string = '全部';
  private static readonly FILTER_TAGS: string[] = ['全部', '摄影', '户外', '旅行', '音乐', '美食', '阅读', '健身'];
  private usersDataSource: BasicDataSource<UserItem> = new BasicDataSource<UserItem>([]);
  private isDestroyed: boolean = false;
  private loadVersion: number = 0;

  private getCurrentThemePalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  private getSurfaceBorder(): ResourceColor {
    return this.getCurrentThemePalette().borderColor;
  }

  private getReferencePoint(): GeoPoint | null {
    const ref = this.browseAnchor ?? this.currentLocation;
    if (ref) {
      return { latitude: ref.latitude, longitude: ref.longitude };
    }
    return null;
  }

  /** 位置行副标题（对齐前端 pageSubtitle：{locationName} · 5km 内 / 5km 内 · 实时更新，加载完成后追加 · N 人） */
  private getLocationSubtitle(): string {
    const name = (this.browseAnchor ?? this.currentLocation)?.locationName ?? '';
    const base = name.length > 0 ? `${name} · 5km 内` : '5km 内 · 实时更新';
    const countSuffix = (!this.isLoading && this.users.length > 0) ? ` · ${this.users.length} 人` : '';
    return base + countSuffix;
  }

  /**
   * 浏览锚点变化 → 若当前处于「未选位置」错误态则自动重载。
   * 场景：错误态点「去设置位置」→ 选点页设锚点 → 返回仍是错误页（此前必须退出再进）。
   * 用 @Watch 而非 onPageShow：本项目导航走 AppRouter，页面生命周期回调不触发（实测）。
   */
  onBrowseAnchorChanged(): void {
    if (this.errorMessage.includes('位置信息不可用') && this.getReferencePoint()) {
      void this.loadUsers();
    }
  }

  aboutToAppear() {
    // 首次加载不能在 aboutToAppear 里同步发起：@StorageLink(browseAnchor/currentLocation)
    // 的绑定晚于该生命周期，此刻读到的还是默认 null，getReferencePoint() 返回 null →
    // 页面直接落到「位置信息不可用，请在首页选择浏览位置」错误态（实测稳定复现，
    // 点一次「重试」即恢复，因为那时绑定已完成）。
    // 延后到下一帧，等 AppStorage 同步完成后再取锚点。
    setTimeout(() => {
      if (!this.isDestroyed) {
        this.loadUsers();
      }
    }, 0);
  }

  aboutToDisappear() {
    this.isDestroyed = true;
  }

  private hasAnyData(): boolean {
    return this.users.length > 0;
  }

  /** 刷新列表数据源：onlineOnly 时按 presence_status 客户端过滤在线用户 */
  /** 排序菜单选择：0=距离 1=在线（客户端过滤） 2=共同好友（relevance） */
  private onSortSelected(index: number): void {
    if (index === 1) {
      if (!this.onlineOnly) {
        this.onlineOnly = true;
        this.refreshUsersDataSource();
      }
      return;
    }
    const sortMap: string[] = ['distance', 'distance', 'relevance'];
    const newSort = sortMap[index] || 'distance';
    const needReload = newSort !== this.activeSort;
    this.onlineOnly = false;
    if (needReload) {
      this.activeSort = newSort;
      this.loadUsers(true);
    } else {
      this.refreshUsersDataSource();
    }
  }

  private refreshUsersDataSource(): void {
    let filtered = this.users;
    // 兴趣分类（对齐前端 tagFilter 全量匹配）：「全部」不过滤；其余按 tags 全量匹配，首标签之外同样可命中
    if (this.activeTag !== '全部') {
      filtered = filtered.filter((u: UserItem) => {
        const tags = u.tags ?? [];
        return tags.includes(this.activeTag);
      });
    }
    if (this.onlineOnly) {
      filtered = filtered.filter((u: UserItem) => u.presence_status === 'online');
    }
    this.usersDataSource.setData(filtered);
  }

  /** 当前筛选后的用户（分类 + 在线开关，均为客户端过滤） */
  private getVisibleUsers(): UserItem[] {
    let filtered = this.users;
    if (this.activeTag !== '全部') {
      filtered = filtered.filter((u: UserItem) => (u.tags ?? []).includes(this.activeTag));
    }
    if (this.onlineOnly) {
      filtered = filtered.filter((u: UserItem) => u.presence_status === 'online');
    }
    return filtered;
  }

  /** 双列名片卡按行切分：WaterFlow 在姓名卡上出现列宽/重叠异常，改为 List 行承载 */
  private getUserRows(): UserItem[][] {
    const list = this.getVisibleUsers();
    const rows: UserItem[][] = [];
    for (let i = 0; i < list.length; i += this.getGridColumnCount()) {
      rows.push(list.slice(i, i + this.getGridColumnCount()));
    }
    return rows;
  }

  private async loadUsers(refresh: boolean = false): Promise<void> {
    const ref = this.getReferencePoint();
    // 未拿到位置时不直接报错：与附近枢纽一致回退到服务端默认地理口径，
    // 否则从枢纽「查看全部」进入会立刻显示「位置信息不可用」，与上一页已有内容矛盾。
    const referencePoint = ref ?? undefined;
    // 请求版本号：每次进入递增，避免较慢的旧请求解析后覆盖较新的结果
    const capturedVersion = ++this.loadVersion;
    if (!refresh) { this.isLoading = true; }
    this.errorMessage = '';
    try {
      const me = GlobalStateManager.getInstance().getCurrentUser();
      const myId = me?.user_id;
      const request: SearchUsersRequest = {
        reference_point: referencePoint,
        radius: DefaultConfig.NEARBY_RADIUS,
        sort_by: this.activeSort as 'distance' | 'relevance' | 'newest',
        keyword: this.keyword || undefined,
        pagination: { limit: DefaultConfig.PAGE_SIZE_LARGE }
      };
      const response = await LoadingUtil.withMinimumTime(() => ApiClient.searchUsers(request));
      if (this.isDestroyed) return;
      // 旧请求晚于新请求返回：丢弃结果，避免覆盖最新数据
      if (capturedVersion !== this.loadVersion) return;
      if (response.code === 0) {
        const items = (response.data?.items ?? []).filter((u: UserItem) => u.user?.user_id);
        this.users = typeof myId === 'string'
          ? items.filter((u: UserItem) => u.user!.user_id !== myId)
          : items;
        this.refreshUsersDataSource();
        this.hasMore = !!(response.data?.next_cursor);
        this.nextCursor = response.data?.next_cursor ?? '';
      } else {
        this.errorMessage = getErrorMessage(response, '加载失败');
        this.users = [];
        this.usersDataSource.clear();
      }
    } catch (error) {
      // 仅当当前请求仍为最新时才上报错误
      if (capturedVersion === this.loadVersion) {
        this.errorMessage = '加载附近用户失败';
      }
    } finally {
      // 仅当前最新请求可重置加载态，否则会把新请求的 loading 提前置 false
      if (capturedVersion === this.loadVersion) {
        this.isLoading = false;
        this.isRefreshing = false;
      }
    }
  }

  private async loadMoreUsers(): Promise<void> {
    if (this.isLoadingMore || !this.hasMore) return;
    const ref = this.getReferencePoint();
    this.isLoadingMore = true;
    try {
      const request: SearchUsersRequest = {
        reference_point: ref ?? undefined,
        radius: DefaultConfig.NEARBY_RADIUS,
        sort_by: this.activeSort as 'distance' | 'relevance' | 'newest',
        keyword: this.keyword || undefined,
        pagination: { limit: DefaultConfig.PAGE_SIZE_LARGE, cursor: this.nextCursor }
      };
      const response = await ApiClient.searchUsers(request);
      if (this.isDestroyed) return;
      if (response.code === 0) {
        const me = GlobalStateManager.getInstance().getCurrentUser();
        const myId = me?.user_id;
        const items = (response.data?.items ?? []).filter((u: UserItem) => u.user?.user_id);
        const filtered = typeof myId === 'string'
          ? items.filter((u: UserItem) => u.user!.user_id !== myId)
          : items;
        this.users = this.users.concat(filtered);
        // onlineOnly 模式下仅追加在线用户，保持当前过滤视图一致
        this.usersDataSource.appendData(
          this.onlineOnly ? filtered.filter((u: UserItem) => u.presence_status === 'online') : filtered
        );
        this.hasMore = !!(response.data?.next_cursor);
        this.nextCursor = response.data?.next_cursor ?? '';
      }
    } catch (error) {
      // 静默失败，用户可再次触底重试
    } finally {
      this.isLoadingMore = false;
    }
  }

  private getGridColumnCount(): number {
    // 对齐前端 /nearby/people gridColumns：mobile/tablet 2 列，desktop(≥1024) 3 列
    return isDesktopForm(this.currentBreakpoint, this.currentWidthVp) ? 3 : 2;
  }

  build() {
    NavDestination() {
    PageShellContainer({ variant: 'default', currentBreakpoint: this.currentBreakpoint}) {
      Column() {
        // ── 页头区块（对齐前端 PageHeader：标题行 + `below` 排序胶囊行，分隔线画在 below 之下）──
        // web /nearby/people 的 header 高 122.8 = pt-4(16) + 标题行 42.66 + mt-3(12) + 胶囊行 29.14
        //   + pb-2(8) + pb-3.5(14) + 1px 线；排序胶囊属于页头、筛选胶囊属于正文。
        Column() {
        SystemPageHeader({
          // 页头自身不再画底部分隔线（由本区块统一画在排序行之下），
          // 且底部留白交给排序行承担 —— 对齐前端 PageHeader hasBelow 契约
          title: '附近的人',
          subtitle: this.getLocationSubtitle(),
          subtitleIcon: AppIcon.LOCATION,
          // 附近域页头标题对齐 web 18px/600（audit §2.3 页头分档）
          titleSize: DesignConstants.FONT.SIZE.LG_PLUS,
          titleWeight: DesignConstants.FONT.WEIGHT.SEMIBOLD,
          // 对齐 web 移动端 /nearby/people：底栏仍在，页头不显示返回钮（标题左对齐）
          showBackButton: false,
          backgroundVariant: 'transparent',
          hasBelowContent: true,
          showDivider: false
        }) {
          // trailing：搜索/地图两个页面级工具入口（对齐 web 移动端 /nearby/people 页头
          // trailing —— 内页统一 surface 浅底圆钮、gap 8；此前误用 ghost，与 web 内页不一致）。
          // 计数（N 人）前端移动端不在 header 尾部，是正文里的统计；此处不再挤占标题行。
          Row({ space: DesignConstants.SPACING.SM }) {
            SurfaceIconButton({
              icon: AppIcon.SEARCH,
              accessibilityLabel: '搜索',
              kind: 'neutral',
              buttonSize: DesignConstants.LAYOUT.ICON_BUTTON_SIZE,
              onPress: () => AppRouter.push(PageNames.SEARCH)
            })
            SurfaceIconButton({
              icon: AppIcon.MAP,
              accessibilityLabel: '地图浏览',
              kind: 'neutral',
              buttonSize: DesignConstants.LAYOUT.ICON_BUTTON_SIZE,
              onPress: () => AppRouter.push(PageNames.LOCATION_PICKER)
            })
          }
        }

        // 筛选区（对齐 web nearby/people 移动端 below）：分类胶囊占整行，排序在其下方右对齐
        Column({ space: DesignConstants.SPACING.SM }) {
          Scroll() {
            TabsPillGroup({
              variant: 'filterSolid',
              tabs: NearbyUsersListPage.FILTER_TAGS.map((label: string): TabItem => ({ label })),
              freeWidth: true,
              activeIndex: NearbyUsersListPage.FILTER_TAGS.indexOf(this.activeTag),
              actions: {
                onChange: (index: number) => {
                  const tag = NearbyUsersListPage.FILTER_TAGS[index] || '全部';
                  if (tag === this.activeTag) return;
                  this.activeTag = tag;
                  this.refreshUsersDataSource();
                }
              }
            })
          }
          .width('100%')
          .scrollable(ScrollDirection.Horizontal)
          .scrollBar(BarState.Off)
          .align(Alignment.Start)
          .clip(true)

          Row({ space: DesignConstants.SPACING.XS }) {
            Blank()
            Text('排序')
              .fontSize(DesignConstants.FONT.SIZE.XS)
              .fontColor(this.getCurrentThemePalette().textTertiary)
            Text(this.onlineOnly ? '在线' : (this.activeSort === 'relevance' ? '共同好友' : '距离'))
              .fontSize(DesignConstants.FONT.SIZE.SM)
              .fontColor(this.getCurrentThemePalette().textSecondary)
            LucideIcon({
              icon: AppIcon.ARROW_DOWN,
              iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
              paletteRole: 'textSecondary'
            })
          }
          .width('100%')
          .justifyContent(FlexAlign.End)
          .alignItems(VerticalAlign.Center)
          .padding({ right: DesignConstants.SPACING.LG })
          .accessibilityText('排序方式')
          .bindMenu([
            { value: '距离', action: () => this.onSortSelected(0) },
            { value: '在线', action: () => this.onSortSelected(1) },
            { value: '共同好友', action: () => this.onSortSelected(2) }
          ])
        }
        .width('100%')
        .padding({ top: DesignConstants.SPACING.MD, bottom: DesignConstants.SPACING.SM })
        }
        .border({
          width: { bottom: DesignConstants.BORDER_WIDTH.HAIRLINE },
          color: this.getSurfaceBorder()
        })

        // ── 正文（对齐前端内容列 pt-4 pb-6）──
        // 内容区
        if (this.isLoading) {
          // 卡墙首屏用同构卡片骨架（加载前/后网格几何一致，避免 spinner 空窗）
          CardGridSkeleton({ columns: this.getGridColumnCount(), rows: 3 })
        } else if (!this.hasAnyData() && this.errorMessage) {
          EmptyState({
            bare: true,
            icon: AppIcon.WARNING,
            message: this.errorMessage,
            // 「位置信息不可用」的根因是用户没选浏览位置，重试只会再次失败 —— 引导去选位置。
            // 与 NearbyGroupsListPage 同一判断（此前两个列表页对同一原因给了不同引导，2026-10-21 端上走查）。
            actionLabel: this.errorMessage.includes('位置信息不可用') ? '去设置位置' : '重试',
            onAction: () => {
              if (this.errorMessage.includes('位置信息不可用')) {
                AppRouter.push(PageNames.LOCATION_PICKER);
              } else {
                this.loadUsers();
              }
            }
          })
            .layoutWeight(1)
        } else if (!this.hasAnyData()) {
          EmptyState({
            bare: true,
            icon: AppIcon.COMPASS,
            title: '附近暂时没有匹配的用户',
            message: '可稍后再来，或发布一条动态让附近的人发现你',
            fillMode: true
          })
            .layoutWeight(1)
        } else {
          Refresh({ refreshing: $$this.isRefreshing, builder: RefreshIndicator }) {
            Column() {
              // 名片卡为内容自撑高（非图片比例），用 WaterFlow 承载双列网格：
              // Grid 的行高不会由子项 aspectRatio/内容撑开（实测内容溢出），WaterFlow 按子项实测高排版
              List({ space: DesignConstants.SPACING.MD }) {
                ForEach(this.getUserRows(), (row: UserItem[], rowIndex: number) => {
                  ListItem() {
                    Row({ space: DesignConstants.SPACING.MD }) {
                      ForEach(row, (user: UserItem) => {
                        UserCard({ user: user })
                          .layoutWeight(1)
                      }, (user: UserItem) => user.user?.user_id ?? '')
                      if (row.length === 1) {
                        Blank().layoutWeight(1)
                      }
                    }
                    .width('100%')
                    .alignItems(VerticalAlign.Top)
                  }
                }, (row: UserItem[], rowIndex: number) => 'users-row-' + rowIndex)
              }
              .width('100%')
              .layoutWeight(1)
              .scrollBar(BarState.Off)
              .edgeEffect(EdgeEffect.None)
              .onReachEnd(() => { this.loadMoreUsers(); })

              // 分页状态条（Grid 外常驻，规避 GridItem 跨列占位）
              if (this.hasMore) {
                LoadingMoreIndicator()
              } else {
                                ListEnd()
              }
            }
            .width('100%')
            .height('100%')
          }
          .layoutWeight(1)
          .pullToRefresh(false)
          .refreshOffset(64)
          .onRefreshing(() => { this.loadUsers(true); })
        }
      }
      .width('100%')
      .height('100%')
    }
    }
    .hideTitleBar(true)
  }
}

@Builder
export function NearbyUsersListPageBuilder() {
  NearbyUsersListPage()
}