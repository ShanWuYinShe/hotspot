/**
 * PhoneLayout — 鸿蒙手机 + 平板布局（完整版）
 *
 * 适用断点：xs / sm / md（< 840vp）
 *
 * 完整业务：
 * - 4 Tab（首页 / 附近 / 发布FAB / 消息 / 我的）对齐前端底栏导航
 * - 通知中心 / 通知 banner / 通知铃铛按钮
 * - 发布入口（悬浮 Dock 中间「+」按钮，推整页 CreateMomentPage，对齐 Android PublishScreen）
 * - 性能详情 overlay
 * - Login Prompt（未登录时包装消息 tab）
 * - Upgrade Banner（临时用户时包装消息 tab）
 *
 * 状态传递：通过 @Link 接收 Index.ets 维护的 6 个 @State
 * 业务回调（initApp / WS / 通知同步等）仍由 Index.ets 的 aboutToAppear 触发
 *
 * 图标：lucide 线描 SVG（LucideIcon，对齐前端 @lucide/svelte；见 harmonyapp/AGENTS.md）
 */

import { HomePage } from '../../features/home/pages/HomePage';
import { MessagePage } from '../../features/messages/pages/MessagePage';
import { ProfilePage } from '../../features/me/pages/ProfilePage';
// 附近一级 Tab 落点：NearbyPage 枢纽页（对齐 web /nearby）。
// 2026-10-19 信息架构调整（两端已同步）：web 将 /nearby 从 307 跳转改为枢纽页、
// 首页改为「关注/发现」双轴；本端同步——Tab 落点 → NearbyPage 枢纽；
// HomePage → 「关注/发现」双轴（附近用户/群组区块移出首页，统计卡迁到枢纽页）。
// 【仍未对齐】① MomentsFeedPage 仍带「热门/周边/关注」三 Tab（web 侧已收敛为纯地理流）；
// ② 枢纽表现形态：web 用分区平铺（人/瞬间/群组三段同屏），本端用 TabsPillGroup 段位。
import { NearbyPage } from '../../features/nearby/pages/NearbyPage';
import { LoginPromptView } from '../LoginPromptView';
import { SystemPageHeader } from '../SystemPageHeader';
import { type BreakpointType, isWideForm } from '../../core/responsive/Breakpoint';
import { NotificationCenter } from '../NotificationCenter';
import { NotificationBanner } from '../NotificationBanner';
import { PerformanceIndicator } from '../PerformanceIndicator';
import { NotificationRenderer } from '../../core/services/notification/NotificationRenderer';
import { type SmartNotification, type NotificationAction } from '../../core/services/notification/NotificationDataManager';
import { AppThemeManager } from '../../core/theme/AppThemeManager';
import { AppThemeVisuals } from '../../core/theme/AppThemeVisuals';
import { DesignConstants } from '../../constants/DesignConstants';
import { curves } from '@kit.ArkUI';
import { SystemBadge } from '../SystemBadge';
import { SystemButton } from '../SystemButton';
import { AppIcon } from '../SystemIcon';
import { LucideIcon } from '../LucideIcon';
import { AppRouter } from '../../core/router/AppRouter';
import { PageNames, StorageKeys } from '../../constants/AppConstants';
import { AmbientBackdrop } from './AmbientBackdrop';
import { DEFAULT_RESOLVED_THEME_ID } from '../../core/theme/AppThemeTypes';
import { SafeAreaUtils } from '../../core/utils/SafeAreaUtils';

interface TabItem {
  label: string;
  icon: AppIcon;
}

const TAB_ITEMS: TabItem[] = [
  { label: '首页', icon: AppIcon.HOME },
  { label: '附近', icon: AppIcon.COMPASS },
  { label: '发布', icon: AppIcon.ADD },
  { label: '消息', icon: AppIcon.MESSAGE },
  { label: '我的', icon: AppIcon.PERSON }
];

const CREATE_TAB_INDEX: number = 2;

@Component
export struct PhoneLayout {
  // 来自父组件（Index.ets）的 6 个核心状态
  @Link currentTabIndex: number;
  @Link showNotificationCenter: boolean;
  @Link showPerformanceDetails: boolean;

  // 来自父组件的只读状态
  /**
   * 聊天未读（私聊 + 群聊会话未读合计）——「消息」tab 角标的数据源。
   * 通知未读不参与此处角标（铃铛用通知未读），口径对齐 Web unread.chat / Android bootstrapChatUnread。
   */
  @Prop chatUnreadCount: number = 0;
  @Prop visibleNotifications: SmartNotification[] = [];
  @Prop isLoggedIn: boolean = false;
  @Prop safeAreaBottom: number = 0;
  @Prop safeAreaTop: number = 0;
  @Prop isTablet: boolean = false;
  @Prop resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;
  /** 实时断点（AppStorage 写入），用于在 PhoneLayout 内决策宽屏通知侧栏 */
  @StorageProp('currentBreakpoint') currentBreakpoint: BreakpointType = 'sm';
  @StorageProp('currentWidthVp') currentWidthVp: number = 0;

  // 内部状态
  /** 当前按下的底部导航 Tab 索引（-1 表示无），用于按下缩放反馈，对齐前端 hover-btn:active */
  @State pressedTabIndex: number = -1;
  @State private tabletFabPressed: boolean = false;
  /**
   * 编辑资料态隐藏底栏：编辑资料是「我的」页内的 isEditing 状态（不是 push 页），
   * 底栏在编辑期间一直可见 —— 用户切 tab 会丢失草稿（2026-10-21 端上走查）。
   * 由 ProfilePage 在进入/退出编辑时通过 AppStorage 写入。
   */
  @StorageLink('hideMainTabBar') hideMainTabBar: boolean = false;
  /** 根 Stack 高度（vp）：Dock 底带用绝对定位，避免全高覆盖层拦截整页点击 */
  @State rootHeightVp: number = 0;
  /** 路由页切 tab 一次性信号（设置页「个人资料」等）：≥0 为目标 tab，消费后复位 -1 */
  @StorageLink(StorageKeys.SWITCH_TAB_REQUEST) @Watch('onSwitchTabRequest') switchTabRequest: number = -1;

  private tabsController: TabsController = new TabsController();

  aboutToAppear(): void {
    // Tab 上下文标记：PageShellContainer 仅给激活 Tab 挂氛围画布（主 Tab 布局）
    AppStorage.setOrCreate<number>(StorageKeys.MAIN_TAB_INDEX, this.currentTabIndex);
  }

  /** 消费切 tab 请求：立即复位，避免同值不再触发 @Watch */
  private onSwitchTabRequest(): void {
    const target = this.switchTabRequest;
    if (target < 0) {
      return;
    }
    AppStorage.setOrCreate<number>(StorageKeys.SWITCH_TAB_REQUEST, -1);
    if (target === CREATE_TAB_INDEX) {
      // 「+」不是真实标签，路由页也不应从底栏触达发布器
      return;
    }
    this.tabsController.changeIndex(target);
    this.currentTabIndex = target;
    AppStorage.setOrCreate<number>(StorageKeys.MAIN_TAB_INDEX, target);
  }

  build() {
    Stack() {
      Column() {
        // 通知 banner（流式排布，把下方内容往下推，不再浮盖在页面之上）
        if (this.visibleNotifications.length > 0) {
          Column() {
            ForEach(this.visibleNotifications, (notification: SmartNotification) => {
              NotificationBanner({
                notification: notification,
                onClose: () => NotificationRenderer.getInstance().hideNotification(notification.id, 'manual'),
                onBannerClick: () => NotificationRenderer.getInstance().handleClick(notification),
                onAction: (action: NotificationAction) => NotificationRenderer.getInstance().handleAction(action, notification)
              })
                .transition(TransitionEffect.OPACITY
                  .animation({ duration: DesignConstants.ANIMATION.DURATION_FAST, curve: DesignConstants.ANIMATION.CURVE_EASE_OUT }))
            }, (item: SmartNotification) => item.id)
          }
          .width('100%')
          .padding({ top: DesignConstants.SPACING.MD, left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG })
        }

        // 主体：Tabs + 5 TabContent（Nearby / Discover / Create / Message / Profile）
        Tabs({ barPosition: BarPosition.End, controller: this.tabsController, index: this.currentTabIndex }) {
          TabContent() { HomePage() }.tabBar(this.TabBarBuilder(0))
          // 附近一级 Tab 落点：枢纽页（人/群组/瞬间预览 + 查看全部），对齐 web /nearby。
          // 2026-10-19 IA 调整：此前直挂 NearbyUsersListPage，导致一级 Tab 的语义比落点窄
          // （点「附近」只看到人）。三个完整列表页仍是叶子页，从枢纽「查看全部」进入。
          TabContent() { NearbyPage() }.tabBar(this.TabBarBuilder(1))
          TabContent() { Column() {} }.tabBar(this.emptyCreateTabBar())
          TabContent() {
            if (this.isLoggedIn) {
              Column() {
                MessagePage()
              }.width('100%').height('100%')
            } else {
              // Tab 内嵌场景无 PageShell 托底，必须显式绘制页面底色：
              // 透明背景会让窗口默认底色（浅色）透出，深色主题下整屏发灰。
              // 底板与氛围层分开：底板铺画布色，氛围画布压在其上、提示内容之下，
              // 与已登录页（PageShellContainer 内挂 AmbientBackdrop）保持同一视觉语言。
              Stack({ alignContent: Alignment.Center }) {
                Column()
                  .width('100%')
                  .height('100%')
                  .backgroundColor(this.getPalette().pageBackground)

                AmbientBackdrop()

                Column() {
                  // 对齐 web /messages 访客态：标题仍保留在页内引导上方
                  SystemPageHeader({
                    title: '消息',
                    titleSize: DesignConstants.FONT.SIZE.XL,
                    titleWeight: DesignConstants.FONT.WEIGHT.SEMIBOLD,
                    backgroundVariant: 'transparent'
                  })
                    .padding({
                      left: DesignConstants.PAGE_SHELL.GUTTER_MOBILE,
                      right: DesignConstants.PAGE_SHELL.GUTTER_MOBILE
                    })
                  // 内嵌场景不注入 surfaceColor：底色由本分支底层 Column 的 pageBackground 提供，
                  // LoginPromptView 保持透明才能让中间的 AmbientBackdrop 透出
                  // （此前传 pageBackground 会让其根 Stack 不透明底把氛围层盖住）。
                  LoginPromptView({
                    title: '登录后查看消息',
                    subtitle: '登录后即可查看和发起会话',
                    highlights: [
                      { icon: AppIcon.MESSAGE, text: '私聊与群聊会话' },
                      { icon: AppIcon.GROUP, text: '在线好友与群组' },
                      { icon: AppIcon.SYNC, text: '消息实时同步' }
                    ]
                  })
                    .layoutWeight(1)
                }
                .width('100%')
                .height('100%')
              }
              .width('100%')
              .height('100%')
            }
          }.tabBar(this.TabBarBuilder(3))
          TabContent() { ProfilePage() }.tabBar(this.TabBarBuilder(4))
        }
        // 手机/平板统一隐藏系统 Tabs bar，改用悬浮 Dock（对齐 web 移动端悬浮胶囊导航）
        .barHeight(0)
        .scrollable(false)
        .barMode(BarMode.Fixed)
        .divider({ strokeWidth: 0, color: DesignConstants.COLOR.TRANSPARENT, startMargin: 0, endMargin: 0 })
        .onChange((index: number) => {
          if (index === CREATE_TAB_INDEX) {
            // 发布是整页（对齐 Android PublishScreen），不再弹底部抽屉
            AppRouter.push(PageNames.CREATE_MOMENT);
            return;
          }
          this.currentTabIndex = index;
          AppStorage.setOrCreate<number>(StorageKeys.MAIN_TAB_INDEX, index);
        })
        // 系统 bar 已隐藏，玻璃/描边/投影由自定义浮动 Dock 承载；Tabs 自身不再铺底
        .layoutWeight(1)
        // 不在 Tabs 容器再加 maxWidth 约束：各页面通过 PageShellContainer / ResponsiveContainer
        // 按断点自管宽度。原先 isTablet ? 720 会把 ≥960vp 开启的 master-detail 双栏
        // （HomePage / MomentsFeedPage 右栏 420/220）挤在 720vp 内、左侧被压到 300/500vp，
        // 与 useMasterDetail 的设计意图冲突。

        // 平板浮动药丸底栏（Tabs 系统 bar 已隐藏，用自定义浮动药丸替代，对齐前端 TabletBottomNav）
      }
      .width('100%')
      .height('100%')

      // 悬浮 Dock 底带：绝对定位在根 Stack 底部（不占内容高度，也不再用全高覆盖层）。
      // 触摸阻断只发生在 band 自身矩形内，页面其余区域完全不受影响。
      if (this.rootHeightVp > 0) {
        if (this.isTablet) {
          Stack({ alignContent: Alignment.Bottom }) {
            Column()
              .width('100%')
              .height('100%')
              // 底带透明改引 token（原 '#01000000' 近全透明字面量），可见性不变、仅消除硬编码
              .backgroundColor(DesignConstants.COLOR.TRANSPARENT)
              .hitTestBehavior(HitTestMode.Block)
              .onClick(() => {})
              .onTouch((event: TouchEvent) => { event.stopPropagation(); })
            this.buildFloatingTabletNav()
          }
          .width('100%')
          .height(SafeAreaUtils.resolveDockContentInset(this.safeAreaBottom))
          .position({ x: 0, y: this.rootHeightVp - SafeAreaUtils.resolveDockContentInset(this.safeAreaBottom) })
        } else if (!this.hideMainTabBar) {
          Stack({ alignContent: Alignment.Bottom }) {
            Column()
              .width('100%')
              .height('100%')
              .backgroundColor(DesignConstants.COLOR.TRANSPARENT)
              .hitTestBehavior(HitTestMode.Block)
              .onClick(() => {})
              .onTouch((event: TouchEvent) => { event.stopPropagation(); })
            this.buildFloatingMobileNav()
          }
          .width('100%')
          .height(SafeAreaUtils.resolveDockContentInset(this.safeAreaBottom))
          .position({ x: 0, y: this.rootHeightVp - SafeAreaUtils.resolveDockContentInset(this.safeAreaBottom) })
          .onClick(() => {})
          .onTouch((event: TouchEvent) => { event.stopPropagation(); })
        }
      }

      // 通知中心 overlay：
      // - 窄屏（< 960vp）：全屏模态遮罩（与原行为一致，遮罩外点击关闭）
      // - 宽屏（≥ 960vp / 平板横屏 / 折叠屏展开）：右侧滑出侧栏卡片（约 420vp），
      //   整页不被通知中心全屏接管（与「桌面侧边栏常驻 + 通知/详情内嵌」心智一致）
      if (this.showNotificationCenter) {
        if (isWideForm(this.currentBreakpoint, this.currentWidthVp)) {
          Stack({ alignContent: Alignment.Center }) {
            Column()
              .width('100%').height('100%')
              .backgroundColor(this.getPalette().overlayStrong)
              .transition(TransitionEffect.OPACITY
                .animation({ duration: DesignConstants.ANIMATION.DURATION_FAST, curve: DesignConstants.ANIMATION.CURVE_EASE_OUT }))
              .onClick(() => { this.showNotificationCenter = false; })
            Row() {
              Blank().layoutWeight(1)
              Column() {
                NotificationCenter({ onClose: () => { this.showNotificationCenter = false; } })
              }
              .width(DesignConstants.LAYOUT.HOME_COLUMN_WIDTH)
              .height('100%')
              // C142：宽屏（≥960vp）右侧滑出面板同样避让系统状态栏 —— 平板竖屏 960vp 会命中本分支，
              // 面板页头（返回钮 / 「通知」标题）否则画进系统状态栏带内（与窄屏分支同款）。
              .padding({ top: this.safeAreaTop })
              .backgroundColor(this.getPalette().pageBackground)
              .borderRadius({ topLeft: DesignConstants.SHAPE.HERO_CARD, bottomLeft: DesignConstants.SHAPE.HERO_CARD })
              .shadow(this.getPalette().elevatedShadow)
              .transition(TransitionEffect.OPACITY
                .animation({ duration: DesignConstants.ANIMATION.DURATION_FAST, curve: DesignConstants.ANIMATION.CURVE_EASE_OUT }))
            }
            .width('100%').height('100%')
          }
          .width('100%').height('100%')
        } else {
          Stack() {
            Column()
              .width('100%').height('100%')
              .backgroundColor(this.getPalette().overlayStrong)
              .transition(TransitionEffect.OPACITY
                .animation({ duration: DesignConstants.ANIMATION.DURATION_FAST, curve: DesignConstants.ANIMATION.CURVE_EASE_OUT }))
              .onClick(() => { this.showNotificationCenter = false; })
            Column() {
              NotificationCenter({ onClose: () => { this.showNotificationCenter = false; } })
            }
            .width('100%').height('100%')
            // 全屏通知面板避让状态栏：否则页头（标题/返回钮）画进系统时钟区域
            .padding({ top: this.safeAreaTop })
            .backgroundColor(this.getPalette().pageBackground)
            .transition(TransitionEffect.OPACITY
              .animation({ duration: DesignConstants.ANIMATION.DURATION_FAST, curve: DesignConstants.ANIMATION.CURVE_EASE_OUT }))
          }
          .width('100%').height('100%')
        }
      }

      // 性能详情 overlay（模态，保留在叠加层）
      if (this.showPerformanceDetails) {
        Column() {
          PerformanceIndicator({ showDetails: true, compact: false })
        }
        .width('100%').height('100%')
        .backgroundColor(this.getPalette().pageBackground)
        .transition(TransitionEffect.OPACITY
          .animation({ duration: DesignConstants.ANIMATION.DURATION_FAST, curve: DesignConstants.ANIMATION.CURVE_EASE_OUT }))
        .onClick(() => { this.showPerformanceDetails = false; })
      }

    }
    .width('100%').height('100%')
    .backgroundColor(this.getPalette().pageBackground)
    .onAreaChange((_oldArea: Area, newArea: Area) => {
      this.rootHeightVp = Number(newArea.height);
    })
  }

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  @Builder TabBarBuilder(index: number) {
    Column() {
      Column() {
        // Stack 不设固定尺寸 → 跟随图标 Text 尺寸，图标居中撑满；
        // 未读 badge 由 TopEnd 钉到图标右上角，不再把图标挤偏。
        Stack({ alignContent: Alignment.TopStart }) {
          LucideIcon({
            icon: TAB_ITEMS[index].icon,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_MD,
            paletteRole: this.currentTabIndex === index ? 'tabActive' : 'tabInactive'
          })
          // 消息 tab（index 3）未读角标，对齐前端 inbox badge（口径：私聊 + 群聊会话未读）
          if (index === 3 && this.chatUnreadCount > 0) {
            SystemBadge({ count: this.chatUnreadCount, badgeSize: 'dock' })
              .position({ x: DesignConstants.COMPONENT.ICON_SIZE_MD + DesignConstants.LAYOUT.DOCK_BADGE_GAP, y: 0 })
          }
        }

        Text(TAB_ITEMS[index].label)
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .fontColor(
            this.currentTabIndex === index
              ? this.getPalette().accentBackground
              : this.getPalette().tabBarInactive
          )
          .fontWeight(
            this.currentTabIndex === index ? DesignConstants.FONT.WEIGHT.SEMIBOLD : DesignConstants.FONT.WEIGHT.MEDIUM
          )
          .margin({ top: DesignConstants.SPACING.XS })

        // web 底部 NavTab 的选中指示微胶囊（占位常驻，仅切透明度/缩放，防止文字上下跳动）
        Column()
          .width(DesignConstants.SPACING.MD3)
          .height(DesignConstants.SPACING.THREE)
          .margin({ top: DesignConstants.SPACING.XS })
          .borderRadius(DesignConstants.RADIUS.FULL)
          .backgroundColor(this.getPalette().accentBackground)
          .shadow({
            radius: DesignConstants.SHADOW.SMALL.radius,
            color: this.getPalette().accentBackground
          })
          .opacity(this.currentTabIndex === index ? 1 : 0)
          .scale(this.currentTabIndex === index ? { x: 1, y: 1 } : { x: 0.5, y: 0.5 })
          .animation({
            duration: DesignConstants.ANIMATION.DURATION_FAST,
            curve: DesignConstants.ANIMATION.CURVE_EASE_OUT
          })
      }
      .width(DesignConstants.LAYOUT.LABEL_WIDTH)
      .padding({ top: DesignConstants.SPACING.XS, bottom: DesignConstants.SPACING.XS })
      // 按压差异：选中 tab 按压不缩放（accent 指示条已表达选中），未选中按压缩放预览
      .scale(
        this.pressedTabIndex === index && this.currentTabIndex !== index
          ? { x: DesignConstants.INTERACTION.SCALE_PRESSED_PILL, y: DesignConstants.INTERACTION.SCALE_PRESSED_PILL }
          : { x: 1, y: 1 }
      )
      .animation({
        curve: curves.springMotion(
          DesignConstants.INTERACTION.SPRING_RESPONSE_TAB,
          DesignConstants.INTERACTION.SPRING_DAMPING_TAB
        )
      })
      .onTouch((event: TouchEvent) => {
        if (event.type === TouchType.Down) {
          this.pressedTabIndex = index;
        } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
          this.pressedTabIndex = -1;
        }
      })
    }
    .height(DesignConstants.LAYOUT.MOBILE_BOTTOM_NAV_HEIGHT)
    .justifyContent(FlexAlign.Center)
    .onClick(() => {
      if (index !== CREATE_TAB_INDEX) {
        this.tabsController.changeIndex(index);
        this.currentTabIndex = index;
      }
    })
  }

  // 手机悬浮 Dock（三端统一规格：圆角矩形圆角 20（与内容卡同档）、面板高 FLOATING_DOCK_HEIGHT、
  // 左右缩 14、底部 max(12, 安全区) + 玻璃 + 发丝边 + 投影；对齐设计稿「底部导航」522:2）
  @Builder buildFloatingMobileNav() {
    Column() {
      Row() {
        this.MobileDockItem(0)
        this.MobileDockItem(1)
        this.FloatingFabBlock()
        this.MobileDockItem(3)
        this.MobileDockItem(4)
      }
      .width('100%')
      .height(DesignConstants.LAYOUT.FLOATING_DOCK_HEIGHT)
      // C123：面板宽度由内容决定——上限 DOCK_PANEL_MAX_WIDTH（360vp），窄屏收缩、宽屏不长；
      // 槽位 layoutWeight(1) 等分剩余宽度（每槽 73vp），不再用 SpaceAround 把固定规格图标摊开。
      .constraintSize({ maxWidth: DesignConstants.LAYOUT.DOCK_PANEL_MAX_WIDTH })
      .justifyContent(FlexAlign.Center)
      .alignItems(VerticalAlign.Center)
      .padding({ left: DesignConstants.SPACING.SM2, right: DesignConstants.SPACING.SM2 })
      .borderRadius(DesignConstants.SHAPE.CARD)
      .backgroundColor(AppThemeVisuals.withAlphaFactor(this.getPalette().surfaceIsland, 0.95))
      // 胶囊内部空白（图标之间）也吞掉触摸，避免透出卡片
      .onClick(() => {})
      .onTouch((event: TouchEvent) => { event.stopPropagation(); })
      .backgroundBlurStyle(BlurStyle.Thick, {
        colorMode: this.getPalette().isDarkTheme ? ThemeColorMode.DARK : ThemeColorMode.LIGHT
      })
      .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: AppThemeVisuals.withAlphaFactor(this.getPalette().borderColor, 0.7) })
      .shadow(this.getPalette().elevatedShadow)
    }
    .width('100%')
    .alignItems(HorizontalAlign.Center)
    .padding({
      left: DesignConstants.SPACING.MD3,
      right: DesignConstants.SPACING.MD3,
      top: DesignConstants.SPACING.XS,
      bottom: Math.max(this.safeAreaBottom, DesignConstants.SPACING.MD)
    })
  }

  /** 「发布」占位 TabContent 的空 tabBar：系统 tabBar 已 barHeight(0) 隐藏，发布入口由悬浮 Dock 中央钮承担 */
  @Builder
  emptyCreateTabBar() {
  }

  @Builder MobileDockItem(index: number) {
    Column() {
      Stack({ alignContent: Alignment.TopStart }) {
        LucideIcon({
          icon: TAB_ITEMS[index].icon,
          iconSize: DesignConstants.COMPONENT.ICON_SIZE_MD,
          paletteRole: this.currentTabIndex === index ? 'tabActive' : 'tabInactive'
        })
        if (index === 3 && this.chatUnreadCount > 0) {
          SystemBadge({ count: this.chatUnreadCount, badgeSize: 'dock' })
            .position({ x: DesignConstants.COMPONENT.ICON_SIZE_MD + DesignConstants.LAYOUT.DOCK_BADGE_GAP, y: 0 })
        }
      }

      Text(TAB_ITEMS[index].label)
        .fontSize(DesignConstants.FONT.SIZE.SM)
        .fontColor(
          this.currentTabIndex === index
            ? this.getPalette().accentBackground
            : this.getPalette().tabBarInactive
        )
        .fontWeight(
          this.currentTabIndex === index ? DesignConstants.FONT.WEIGHT.SEMIBOLD : DesignConstants.FONT.WEIGHT.MEDIUM
        )
        .margin({ top: DesignConstants.SPACING.XS })

      Column()
        .width(DesignConstants.SPACING.MD3)
        .height(DesignConstants.SPACING.THREE)
        .margin({ top: DesignConstants.SPACING.XS })
        .borderRadius(DesignConstants.RADIUS.FULL)
        .backgroundColor(this.getPalette().accentBackground)
        .opacity(this.currentTabIndex === index ? 1 : 0)
        .scale(this.currentTabIndex === index ? { x: 1, y: 1 } : { x: 0.5, y: 0.5 })
        .animation({
          duration: DesignConstants.ANIMATION.DURATION_FAST,
          curve: DesignConstants.ANIMATION.CURVE_EASE_OUT
        })
    }
    .layoutWeight(1)
    .height(48)
    .justifyContent(FlexAlign.Center)
    .accessibilityText(TAB_ITEMS[index].label)
    .onClick(() => {
      this.tabsController.changeIndex(index);
      this.currentTabIndex = index;
    })
  }

  // 平板悬浮 Dock（与手机同形态：圆角矩形圆角 20 + 面板高 FLOATING_DOCK_HEIGHT，
  // 仅保留更宽的最大宽度 680 与更大的左右/底部留白；玻璃 blur + safe-area）
  @Builder buildFloatingTabletNav() {
    Column() {
      Row() {
        this.FloatingTabItem(0)
        this.FloatingTabItem(1)
        this.FloatingFabBlock()
        this.FloatingTabItem(3)
        this.FloatingTabItem(4)
      }
      .width('100%')
      .height(DesignConstants.LAYOUT.FLOATING_DOCK_HEIGHT)
      .alignItems(VerticalAlign.Center)
      // C123：平板 Dock 与手机同形态同宽度（面板 360vp 上限，槽位 73vp），
      // 此前 680vp 上限 + SpaceAround 把 288vp 内容甩到容器两端（菜单分得很开、点着不便）。
      .constraintSize({ maxWidth: DesignConstants.LAYOUT.DOCK_PANEL_MAX_WIDTH })
      .justifyContent(FlexAlign.Center)
      .padding({ left: DesignConstants.SPACING.SM2, right: DesignConstants.SPACING.SM2 })
      .borderRadius(DesignConstants.SHAPE.CARD)
      .backgroundColor(AppThemeVisuals.withAlphaFactor(this.getPalette().surfaceIsland, 0.95))
      .onClick(() => {})
      .onTouch((event: TouchEvent) => { event.stopPropagation(); })
      // 平板悬浮 Dock：Medium 档毛玻璃（对齐前端 tablet dock --cst-blur-lg）
      .backgroundBlurStyle(BlurStyle.Thick, {
        colorMode: this.getPalette().isDarkTheme ? ThemeColorMode.DARK : ThemeColorMode.LIGHT
      })
      .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: AppThemeVisuals.withAlphaFactor(this.getPalette().borderColor, 0.7) })
      .shadow(this.getPalette().elevatedShadow)
    }
    .width('100%')
    .alignItems(HorizontalAlign.Center)
    // 平板 Dock 下限 20（LG2）：系统安全区更大时取系统值；原下限 SM(8) 低于设计口径平板 20
    .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG, top: DesignConstants.SPACING.SM, bottom: Math.max(this.safeAreaBottom, DesignConstants.SPACING.LG2) })
  }

  @Builder FloatingTabItem(index: number) {
    Column() {
      Stack({ alignContent: Alignment.TopStart }) {
        LucideIcon({
          icon: TAB_ITEMS[index].icon,
          iconSize: DesignConstants.COMPONENT.ICON_SIZE_MD,
          paletteRole: this.currentTabIndex === index ? 'tabActive' : 'tabInactive'
        })
        // 消息 tab 未读角标，与手机端 TabBarBuilder 一致
        if (index === 3 && this.chatUnreadCount > 0) {
          SystemBadge({ count: this.chatUnreadCount, badgeSize: 'dock' })
            .position({ x: DesignConstants.COMPONENT.ICON_SIZE_MD + DesignConstants.LAYOUT.DOCK_BADGE_GAP, y: 0 })
        }
      }
      Text(TAB_ITEMS[index].label)
        .fontSize(DesignConstants.FONT.SIZE.SM)
        .fontColor(
          this.currentTabIndex === index
            ? this.getPalette().accentBackground
            : this.getPalette().tabBarInactive
        )
        .fontWeight(
          this.currentTabIndex === index ? DesignConstants.FONT.WEIGHT.SEMIBOLD : DesignConstants.FONT.WEIGHT.MEDIUM
        )
        .margin({ top: DesignConstants.SPACING.XS })

      // 对齐 Web NavTab：底部 14×3 水平微胶囊指示条（占位常驻，仅淡入/缩放，去除选中态方形底贴片）
      Column()
        .width(DesignConstants.SPACING.MD3)
        .height(DesignConstants.SPACING.THREE)
        .margin({ top: DesignConstants.SPACING.XS })
        .borderRadius(DesignConstants.RADIUS.FULL)
        .backgroundColor(this.getPalette().accentBackground)
        .opacity(this.currentTabIndex === index ? 1 : 0)
        .scale(this.currentTabIndex === index ? { x: 1, y: 1 } : { x: 0.5, y: 0.5 })
        .animation({
          duration: DesignConstants.ANIMATION.DURATION_FAST,
          curve: DesignConstants.ANIMATION.CURVE_EASE_OUT
        })
    }
    // C123：槽位等分「已封顶的面板宽」（每槽 73vp），不再固定 LABEL_WIDTH 后被 SpaceAround 甩开
    .layoutWeight(1)
    .padding({ top: DesignConstants.SPACING.XS, bottom: DesignConstants.SPACING.XS })
    // 按压差异：选中 tab 按压不缩放（accent 底已表达选中），未选中按压缩放预览
    .scale(
      this.pressedTabIndex === index && this.currentTabIndex !== index
        ? { x: DesignConstants.INTERACTION.SCALE_PRESSED_PILL, y: DesignConstants.INTERACTION.SCALE_PRESSED_PILL }
        : { x: 1, y: 1 }
    )
    .animation({
      curve: curves.springMotion(
        DesignConstants.INTERACTION.SPRING_RESPONSE_TAB,
        DesignConstants.INTERACTION.SPRING_DAMPING_TAB
      )
    })
    .onTouch((event: TouchEvent) => {
      if (event.type === TouchType.Down) {
        this.pressedTabIndex = index;
      } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
        this.pressedTabIndex = -1;
      }
    })
    .onClick(() => {
      this.tabsController.changeIndex(index);
      this.currentTabIndex = index;
    })
  }

  /** FAB 块（C123）：56vp 宽容器内居中 48vp 圆钮（左右各 4），保证槽位节度 73vp 与 Web/Android 同口径 */
  @Builder FloatingFabBlock() {
    Row() {
      this.FloatingFab()
    }
    .width(DesignConstants.LAYOUT.DOCK_FAB_BLOCK_WIDTH)
    .justifyContent(FlexAlign.Center)
    .alignItems(VerticalAlign.Center)
  }

  @Builder FloatingFab() {
    Row() {
      LucideIcon({
        icon: AppIcon.ADD,
        iconSize: DesignConstants.COMPONENT.ICON_SIZE_SM,
        paletteRole: 'accentText'
      })
    }
    .width(DesignConstants.LAYOUT.FAB_SIZE)
    .height(DesignConstants.LAYOUT.FAB_SIZE)
    .justifyContent(FlexAlign.Center)
    .backgroundColor(this.getPalette().accentBackground)
    .borderRadius(DesignConstants.RADIUS.FULL)
    .shadow(this.getPalette().elevatedShadow)
    .accessibilityText('发布动态')
    // 按压反馈（缩放走 spring，reduced-motion 由系统设置处理）
    .scale(this.tabletFabPressed ?
      { x: DesignConstants.INTERACTION.SCALE_PRESSED_BUTTON, y: DesignConstants.INTERACTION.SCALE_PRESSED_BUTTON } :
      { x: 1, y: 1 })
    .animation({
      curve: curves.springMotion(
        DesignConstants.INTERACTION.SPRING_RESPONSE_PRESS,
        DesignConstants.INTERACTION.SPRING_DAMPING_PRESS
      )
    })
    .onTouch((event: TouchEvent) => {
      if (event.type === TouchType.Down) {
        this.tabletFabPressed = true;
      } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
        this.tabletFabPressed = false;
      }
    })
    .onClick(() => {
      AppRouter.push(PageNames.CREATE_MOMENT);
    })
  }
}
