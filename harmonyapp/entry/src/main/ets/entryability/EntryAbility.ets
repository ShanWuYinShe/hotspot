/**
 * 深度集成HarmonyOS原生能力的应用入口
 * 利用HarmonyOS完整的系统服务和生命周期管理
 */

import {
  AbilityConstant,
  ConfigurationConstant,
  UIAbility,
  Want,
  Configuration,
  bundleManager,
  common
} from '@kit.AbilityKit';
import { window, display } from '@kit.ArkUI';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { notificationManager } from '@kit.NotificationKit';
import { deviceInfo, BusinessError } from '@kit.BasicServicesKit';
import { ServiceRegistry } from '../core/services/ServiceRegistry';
import { RdbManager } from '../core/database/RdbManager';
import { AnchorHistoryUtil } from '../core/utils/AnchorHistoryUtil';
import { ChatDraftStore } from '../core/utils/ChatDraftStore';
import { DesignConstants } from '../constants/DesignConstants';
import { SystemSurfaceStyle, SystemUiThemeStore } from '../core/utils/SystemUiThemeStore';
import { KEY_IS_LOGGED_IN } from '../core/state/GlobalStateManager';
import { WebSocketService } from '../core/network/WebSocketService';
import { PreferencesUtil } from '../core/storage/PreferencesUtil';
import { TokenAssetStore } from '../core/storage/TokenAssetStore';
import { DEBUG_BUILD, PageNames, StorageKeys } from '../constants/AppConstants';
import { ApiClient } from '../core/api/ApiClient';
import { AppThemeManager } from '../core/theme/AppThemeManager';
import { DarkModePreference } from '../core/theme/AppThemeTypes';
import { AppRouter, ShareResolutionRouteParam } from '../core/router/AppRouter';
import { getBreakpointType, type BreakpointType } from '../core/responsive/Breakpoint';

const DOMAIN_NUMBER: number = 0xFF00;
const TAG: string = 'GeoTalk';

export default class EntryAbility extends UIAbility {
  private windowStage: window.WindowStage | null = null;
  private mainWindow: window.Window | null = null;
  private avoidAreaCallback?: (options: window.AvoidAreaOptions) => void;
  private windowSizeCallback?: (size: window.Size) => void;
  private cachedDensityScale: number = 0;
  private surfaceStyleUnsubscribe?: () => void;
  private currentSurfaceStyle: SystemSurfaceStyle = SystemUiThemeStore.getStyle();
  private isDarkMode: boolean = false;
  // 最近一次已成功下发给 setColorMode 的值。setColorMode 即使值不变也会再触发
  // onConfigurationUpdate，若在配置回调里无条件重申会无限递归（栈溢出启动即崩），
  // 目标值与上次相同时必须跳过。
  private appliedColorMode: ConfigurationConstant.ColorMode | null = null;
  private serviceRegistry = ServiceRegistry.getInstance();
  private rdbManager = RdbManager.getInstance();

  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    hilog.info(DOMAIN_NUMBER, TAG, 'GeoTalk应用启动 - 启动原因: %{public}s',
      JSON.stringify(launchParam.launchReason));

    // 冷启动经由分享深链（https://chaoset.com/share/{code} 或 hotspot://share/{code}）拉起时，
    // 此时 AppRouter 尚未初始化，先暂存 code，由 Index 页面就绪后消费并推入分享解析页。
    this.captureShareCodeFromWant(want);

    // 初始化应用级配置
    this.initializeAppConfiguration();

    // 设置应用主题跟随系统
    this.setupThemeConfiguration();

    // 初始化通知管理
    this.initializeNotifications();

    // 获取设备信息
    this.logDeviceInfo();
    
    // 初始化数据库
    this.rdbManager.init(this.context);

    // 初始化锚点历史工具
    AnchorHistoryUtil.init(this.context);

    // 初始化聊天草稿工具（与 Web/Android 同语义，按会话持久化未发送文本）
    ChatDraftStore.init(this.context);

    // 初始化智能服务
    this.initializeSmartServices();
  }

  onDestroy(): void {
    hilog.info(DOMAIN_NUMBER, TAG, 'GeoTalk应用销毁');
    this.cleanup();
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    hilog.info(DOMAIN_NUMBER, TAG, 'WindowStage创建');
    this.windowStage = windowStage;

    // 配置窗口属性
    this.configureWindow(windowStage);

    // 加载主页面
    windowStage.loadContent('features/main/pages/Index')
      .then(() => {
        hilog.info(DOMAIN_NUMBER, TAG, '主页面加载成功');
        // 页面加载完成后的初始化
        this.onPageLoaded();
      })
      .catch((err: Error) => {
        hilog.error(DOMAIN_NUMBER, TAG, '主页面加载失败: %{public}s', err.message);
      });
  }

  onWindowStageDestroy(): void {
    hilog.info(DOMAIN_NUMBER, TAG, 'WindowStage销毁');
    this.detachAvoidAreaListener();
    this.detachWindowSizeListener();
    this.surfaceStyleUnsubscribe?.();
    this.surfaceStyleUnsubscribe = undefined;
    this.mainWindow = null;
    this.cachedDensityScale = 0;
    this.windowStage = null;
  }

  onForeground(): void {
    hilog.info(DOMAIN_NUMBER, TAG, '应用切换到前台');
    // 应用回到前台时的处理
    this.handleAppForeground();
  }

  onBackground(): void {
    hilog.info(DOMAIN_NUMBER, TAG, '应用切换到后台');
    // 应用进入后台时的处理
    this.handleAppBackground();
  }

  onConfigurationUpdate(newConfig: Configuration): void {
    hilog.info(DOMAIN_NUMBER, TAG, '系统配置更新: %{public}s', JSON.stringify(newConfig));
    // 处理系统配置变化（如语言、主题等）
    this.handleConfigurationChange(newConfig);
  }

  onNewWant(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    hilog.info(DOMAIN_NUMBER, TAG, '接收到新的Want请求: %{public}s', JSON.stringify(want));
    // 处理新的Intent请求（如分享、深度链接等）
    this.handleNewWant(want);
  }

  /**
   * 初始化应用配置
   */
  private async initializeAppConfiguration(): Promise<void> {
    try {
      // 获取当前应用的Bundle信息
      const bundleInfo = await bundleManager.getBundleInfoForSelf(
        bundleManager.BundleFlag.GET_BUNDLE_INFO_WITH_APPLICATION
      );

      // 提取关键信息
      const appName = bundleInfo.name; // 应用包名
      const versionName = bundleInfo.versionName; // 版本名称
      const versionCode = bundleInfo.versionCode; // 版本号

      // 打印日志
      hilog.info(DOMAIN_NUMBER, TAG, '当前应用信息: %{public}s', JSON.stringify({
        name: appName,
        bundleName: appName, // 包名和应用名通常一致
        versionName: versionName,
        versionCode: versionCode
      }));

    } catch (error) {
      // 错误处理
      const businessError = error as BusinessError;
      hilog.error(DOMAIN_NUMBER, TAG, '初始化应用配置失败: %{public}s', businessError.message);
      hilog.error(DOMAIN_NUMBER, TAG, '错误码: %{public}d', businessError.code);
    }
  }

  /**
   * 设置主题配置（初始跟随系统；Preferences 就绪后由 restoreDarkModePreference 按三档偏好覆盖）
   */
  private setupThemeConfiguration(): void {
    try {
      const appContext = this.context.getApplicationContext();

      // 默认颜色模式跟随系统（使用 ColorMode.COLOR_MODE_NOT_SET）
      this.appliedColorMode = ConfigurationConstant.ColorMode.COLOR_MODE_NOT_SET;
      appContext.setColorMode(ConfigurationConstant.ColorMode.COLOR_MODE_NOT_SET);

      // 监听系统配置变化
      // 注意：HarmonyOS的应用上下文事件监听可能需要不同的实现方式
      hilog.info(DOMAIN_NUMBER, TAG, '主题配置设置完成');

    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, '设置主题配置失败: %{public}s', JSON.stringify(error));
    }
  }

  /**
   * 按明暗三档偏好应用颜色模式：dark→DARK，light→LIGHT，auto→NOT_SET（跟随系统）。
   * 与 AppThemeManager.isEffectiveDarkMode 同源，主题解析单通道。
   */
  private applyColorModePreference(pref: DarkModePreference): void {
    try {
      const appContext = this.context.getApplicationContext();
      const target = pref === 'dark'
        ? ConfigurationConstant.ColorMode.COLOR_MODE_DARK
        : pref === 'light'
          ? ConfigurationConstant.ColorMode.COLOR_MODE_LIGHT
          : ConfigurationConstant.ColorMode.COLOR_MODE_NOT_SET;
      // setColorMode 会同步回调 onConfigurationUpdate；值未变化时跳过下发，避免递归
      if (this.appliedColorMode === target) {
        return;
      }
      this.appliedColorMode = target;
      appContext.setColorMode(target);
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, '应用颜色模式偏好失败: %{public}s', JSON.stringify(error));
    }
  }

  private async restoreDarkModePreference(): Promise<void> {
    try {
      // 按已保存的明暗偏好应用（三选一）
      this.applyColorModePreference(AppThemeManager.getDarkModePreference());
    } catch (error) {
      // 偏好读取失败时保持跟随系统，不阻塞启动
    }
  }

  /**
   * 初始化通知管理
   */
  private async initializeNotifications(): Promise<void> {
    try {
      const enabled = await notificationManager.isNotificationEnabled();
      // DEBUG 构建不在冷启动时弹系统通知授权：模拟器/自动化走查会被无法注入点击的系统弹窗挡住；
      // release 构建仍在启动时请求一次（首次安装/用户关闭后）。
      if (!enabled && !DEBUG_BUILD) {
        // 首次安装/用户关闭后主动拉起系统授权弹窗（1600004=已拒绝、1600013=弹窗已在展示，均不阻塞启动）
        try {
          await notificationManager.requestEnableNotification(this.context);
          hilog.info(DOMAIN_NUMBER, TAG, '已请求通知授权');
        } catch (requestError) {
          hilog.info(DOMAIN_NUMBER, TAG, '通知授权未完成: %{public}s', JSON.stringify(requestError));
        }
      }

      // 创建通知渠道
      await notificationManager.addSlot(notificationManager.SlotType.SOCIAL_COMMUNICATION);

      hilog.info(DOMAIN_NUMBER, TAG, '通知系统初始化成功');
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, '通知系统初始化失败: %{public}s', JSON.stringify(error));
    }
  }

  /**
   * 获取并记录设备信息
   */
  private async logDeviceInfo(): Promise<void> {
    try {
      const device = deviceInfo.deviceType;
      AppStorage.setOrCreate<boolean>('isTablet', device === 'tablet');
      const osVersion = deviceInfo.osFullName;
      const brand = deviceInfo.brand;
      const model = deviceInfo.productModel;

      hilog.info(DOMAIN_NUMBER, TAG,
        '设备信息 - 类型: %{public}s, 系统: %{public}s, 品牌: %{public}s, 型号: %{public}s',
        device, osVersion, brand, model);

      // 计算并存储当前响应式断点（xs/sm/md/lg/xl/xxl）
      this.computeAndStoreBreakpoint();
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, '获取设备信息失败: %{public}s', JSON.stringify(error));
    }
  }

  /**
   * 配置窗口属性
   */
  private async configureWindow(windowStage: window.WindowStage): Promise<void> {
    try {
      const mainWindow = await windowStage.getMainWindow();
      this.mainWindow = mainWindow;
      this.cachedDensityScale = 0;
      this.isDarkMode = this.context.config.colorMode === ConfigurationConstant.ColorMode.COLOR_MODE_DARK;
      AppThemeManager.onSystemColorModeChange(this.isDarkMode);
      // 窗口创建时按三档偏好强制颜色模式（manual 下覆盖系统值）
      this.applyColorModePreference(AppThemeManager.getDarkModePreference());
      const effectiveDark = AppThemeManager.isEffectiveDarkMode();

      // 全屏布局：内容延伸到屏幕边缘
      // 配合 expandSafeArea 让页面可延伸到状态栏区域
      // 可交互组件通过设置 safeAreaInsets 确保不被遮挡
      await mainWindow.setWindowLayoutFullScreen(true);

      this.updateSafeAreaInsets(mainWindow, 'init');
      this.registerAvoidAreaListener(mainWindow);
      this.registerWindowSizeListener(mainWindow);
      this.initializeSystemSurfaceSync(mainWindow);

      // 隐藏系统状态栏和导航栏（或设置为透明）
      await mainWindow.setWindowSystemBarEnable(['status', 'navigation']);

      // 设置状态栏和导航栏为透明
      await this.applySystemBarStyle(mainWindow, effectiveDark, this.currentSurfaceStyle);

      // 手机端全页面锁定竖屏（平板/2in1 保留横竖屏能力）；后续若单页需要横屏，
      // 再由该页通过 setPreferredOrientation 局部覆盖。
      const preferredOrientation = deviceInfo.deviceType === 'phone'
        ? window.Orientation.PORTRAIT
        : window.Orientation.AUTO_ROTATION;
      await mainWindow.setPreferredOrientation(preferredOrientation);

      hilog.info(DOMAIN_NUMBER, TAG,
        '窗口配置完成（全屏布局 + 透明系统栏），safeAreaTop=%{public}f, safeAreaBottom=%{public}f',
        AppStorage.get<number>('safeAreaTop') ?? 0,
        AppStorage.get<number>('safeAreaBottom') ?? 0);
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, '窗口配置失败: %{public}s', JSON.stringify(error));
    }
  }

  /**
   * 更新 Safe Area 高度（vp）供前端使用
   */
  private updateSafeAreaInsets(mainWindow: window.Window, source: string = 'manual'): void {
    try {
      const densityScale = this.getDensityScale();
      const systemArea = mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_SYSTEM);
      const cutoutArea = mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_CUTOUT);
      const navIndicatorArea = mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_NAVIGATION_INDICATOR);

      const safeAreaTopPx = Math.max(systemArea.topRect.height, cutoutArea.topRect.height);
      const bottomCandidates = [
        systemArea.bottomRect.height,
        navIndicatorArea.bottomRect.height
      ].filter(value => value && value > 0);
      const safeAreaBottomPx = bottomCandidates.length > 0 ? Math.max(...bottomCandidates) : 0;

      const safeAreaTop = this.pxToVp(safeAreaTopPx, densityScale);
      const safeAreaBottom = this.pxToVp(safeAreaBottomPx, densityScale);

      const previousTop = AppStorage.get<number>('safeAreaTop') ?? 0;
      const previousBottom = AppStorage.get<number>('safeAreaBottom') ?? 0;

      if (previousTop !== safeAreaTop) {
        AppStorage.setOrCreate('safeAreaTop', safeAreaTop);
      }
      if (previousBottom !== safeAreaBottom) {
        AppStorage.setOrCreate('safeAreaBottom', safeAreaBottom);
      }

      if (previousTop !== safeAreaTop || previousBottom !== safeAreaBottom) {
        hilog.info(DOMAIN_NUMBER, TAG,
          'SafeArea更新(%{public}s): top=%{public}f, bottom=%{public}f',
          source, safeAreaTop, safeAreaBottom);
      }
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, '更新 SafeArea 失败: %{public}s', JSON.stringify(error));
      AppStorage.setOrCreate('safeAreaTop', 0);
      AppStorage.setOrCreate('safeAreaBottom', 0);
    }
  }

  /**
   * 获取当前设备密度倍数
   */
  private getDensityScale(): number {
    if (this.cachedDensityScale > 0) {
      return this.cachedDensityScale;
    }
    try {
      const displayInfo = display.getDefaultDisplaySync();
      const scale = displayInfo.densityDPI / 160;
      this.cachedDensityScale = scale > 0 ? scale : 1;
      return this.cachedDensityScale;
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, '获取设备密度失败，使用默认值: %{public}s', JSON.stringify(error));
      this.cachedDensityScale = 1;
      return this.cachedDensityScale;
    }
  }

  /**
   * 计算并存储当前响应式断点到 AppStorage 'currentBreakpoint'
   * - 优先使用传入的窗口宽度（vp）；否则回退到 display.getDefaultDisplaySync()
   * - 用 getBreakpointType() 算断点；同步 'isTablet'（≥600vp 或平板设备 → 平板/宽屏形态）
   * - 同步 'currentWidthVp'（窗口宽 vp），供 Breakpoint 语义阈值（isDesktop/isWide）精确判定
   * - 写入 AppStorage，Index.ets / PhoneLayout / DesktopLayout 读取，驱动手机/平板/桌面自适应
   */
  private computeAndStoreBreakpoint(widthVpOverride?: number): void {
    try {
      let widthVp: number;
      if (widthVpOverride !== undefined && widthVpOverride > 0) {
        widthVp = widthVpOverride;
      } else {
        const displayInfo = display.getDefaultDisplaySync();
        const px = displayInfo.width;
        const density = displayInfo.densityDPI;
        if (px <= 0 || density <= 0) {
          hilog.warn(DOMAIN_NUMBER, TAG, 'display 信息异常 (px=%{public}d, density=%{public}d)，breakpoint 保持默认 lg', px, density);
          AppStorage.setOrCreate<BreakpointType>('currentBreakpoint', 'lg');
          AppStorage.setOrCreate<number>('currentWidthVp', 0);
          return;
        }
        widthVp = Math.floor((px * 160) / density);
      }
      const bp: BreakpointType = getBreakpointType(widthVp);
      const isTablet: boolean = widthVp >= 600 || deviceInfo.deviceType === 'tablet';
      AppStorage.setOrCreate<BreakpointType>('currentBreakpoint', bp);
      AppStorage.setOrCreate<boolean>('isTablet', isTablet);
      AppStorage.setOrCreate<number>('currentWidthVp', widthVp);
      hilog.info(DOMAIN_NUMBER, TAG, '当前断点: %{public}s (vp=%{public}d, isTablet=%{public}s)', bp, widthVp, String(isTablet));
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, '计算 breakpoint 失败，使用默认 lg: %{public}s', JSON.stringify(error));
      AppStorage.setOrCreate<BreakpointType>('currentBreakpoint', 'lg');
      AppStorage.setOrCreate<number>('currentWidthVp', 0);
    }
  }

  /**
   * 从窗口实时宽度（px）换算 vp 并刷新断点。
   * 比 display 整屏宽更准确：折叠屏 / 平行视界 / PC 自由窗口下窗口宽 ≠ 屏宽。
   */
  private refreshBreakpointFromWindow(mainWindow: window.Window, widthPx?: number): void {
    try {
      const px = widthPx && widthPx > 0
        ? widthPx
        : mainWindow.getWindowProperties().windowRect.width;
      if (px <= 0) {
        // C131：窗口宽取不到时不再静默 return——否则 currentWidthVp 保持旧值/0，
        // 页面层语义阈值会悄悄回退到「断点桶」（960/1024 的判定被替换成桶下界）。
        hilog.warn(DOMAIN_NUMBER, TAG, '窗口宽无效(px=%{public}d)，跳过本次断点刷新（宽保持旧值）', px);
        return;
      }
      const widthVp = Math.round(this.pxToVp(px));
      this.computeAndStoreBreakpoint(widthVp);
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, '按窗口宽刷新断点失败: %{public}s', JSON.stringify(error));
    }
  }

  /**
   * 将像素转换为 vp（基于屏幕密度）
   */
  private pxToVp(px: number, densityScale?: number): number {
    const scale = densityScale && densityScale > 0 ? densityScale : this.getDensityScale();
    if (px <= 0) {
      return 0;
    }
    return Number((px / scale).toFixed(2));
  }

  private getWindowBaseBackgroundColor(isDark: boolean): string {
    return AppThemeManager.getCurrentSurfaceStyle().baseColor;
  }


  private registerAvoidAreaListener(mainWindow: window.Window): void {
    this.detachAvoidAreaListener();
    const callback = (_data?: window.AvoidAreaOptions) => {
      this.updateSafeAreaInsets(mainWindow, 'event');
    };
    try {
      mainWindow.on('avoidAreaChange', callback);
      this.avoidAreaCallback = callback;
      hilog.info(DOMAIN_NUMBER, TAG, '已监听 avoidAreaChange 事件');
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, '注册 avoidAreaChange 失败: %{public}s', JSON.stringify(error));
    }
  }

  private detachAvoidAreaListener(): void {
    if (this.mainWindow && this.avoidAreaCallback) {
      try {
        this.mainWindow.off('avoidAreaChange', this.avoidAreaCallback);
      } catch (error) {
        hilog.warn(DOMAIN_NUMBER, TAG, '移除 avoidAreaChange 监听失败: %{public}s', JSON.stringify(error));
      }
    }
    this.avoidAreaCallback = undefined;
  }

  /**
   * 监听窗口尺寸变化（旋转 / 折叠屏展开 / 平板分屏 / PC 自由窗口缩放），
   * 实时重算断点，驱动 Phone ↔ Desktop 布局热切换。
   */
  private registerWindowSizeListener(mainWindow: window.Window): void {
    this.detachWindowSizeListener();
    // 注册即用当前窗口宽刷新一次，确保初始布局基于窗口（而非整屏）尺寸
    this.refreshBreakpointFromWindow(mainWindow);
    const callback = (size: window.Size) => {
      this.refreshBreakpointFromWindow(mainWindow, size?.width);
    };
    try {
      mainWindow.on('windowSizeChange', callback);
      this.windowSizeCallback = callback;
      hilog.info(DOMAIN_NUMBER, TAG, '已监听 windowSizeChange 事件');
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, '注册 windowSizeChange 失败: %{public}s', JSON.stringify(error));
    }
  }

  private detachWindowSizeListener(): void {
    if (this.mainWindow && this.windowSizeCallback) {
      try {
        this.mainWindow.off('windowSizeChange', this.windowSizeCallback);
      } catch (error) {
        hilog.warn(DOMAIN_NUMBER, TAG, '移除 windowSizeChange 监听失败: %{public}s', JSON.stringify(error));
      }
    }
    this.windowSizeCallback = undefined;
  }

  /**
   * 根据深色/浅色模式统一设置窗口背景和系统栏样式。
   *
   * 全屏布局配色方案：
   * - 系统栏背景 = 透明，让页面内容可以延伸到状态栏区域
   * - 状态栏内容颜色根据深色/浅色模式设置
   * - 页面中需要避开系统栏的组件使用 safeAreaLayout 区域
   */
  private initializeSystemSurfaceSync(mainWindow: window.Window): void {
    this.surfaceStyleUnsubscribe?.();
    this.currentSurfaceStyle = SystemUiThemeStore.getStyle();
    this.surfaceStyleUnsubscribe = SystemUiThemeStore.subscribe((style: SystemSurfaceStyle) => {
      this.currentSurfaceStyle = style;
      this.applySystemBarStyle(mainWindow, AppThemeManager.isEffectiveDarkMode(), style).catch(() => {});
    });
    this.applySystemBarStyle(mainWindow, AppThemeManager.isEffectiveDarkMode(), this.currentSurfaceStyle).catch(() => {});
  }

  private async applySystemBarStyle(mainWindow: window.Window, isDark: boolean, style?: SystemSurfaceStyle): Promise<void> {
    try {
      const windowBgColor = this.getWindowBaseBackgroundColor(isDark);
      // 状态栏内容颜色完全由系统深浅模式决定：浅色模式用黑色图标，深色模式用白色图标
      // 不使用页面传入的 preferDarkContent，因为透明状态栏下背景已通过 $r() 自动适配深浅
      const contentUsesDarkColor = !isDark;
      const contentColor = contentUsesDarkColor ? DesignConstants.COLOR.BLACK : DesignConstants.COLOR.WHITE;
      // C143：页面级覆盖 —— 顶部被深色封面图盖住时用浅色状态栏图标（对齐安卓 lightStatusBarIcons）
      const lightStatusIcons = style?.lightStatusBarIcons === true;

      // 窗口背景色跟随深浅模式，确保任务视图下颜色正确
      mainWindow.setWindowBackgroundColor(windowBgColor);

      // 状态栏和导航栏设为透明，让页面内容（已通过 expandSafeArea 延伸）自然填充
      await mainWindow.setWindowSystemBarProperties({
        statusBarColor: '#00000000',
        navigationBarColor: '#00000000',
        statusBarContentColor: lightStatusIcons ? DesignConstants.COLOR.WHITE : contentColor,
        navigationBarContentColor: contentColor,
        isStatusBarLightIcon: lightStatusIcons ? true : !contentUsesDarkColor,
        isNavigationBarLightIcon: !contentUsesDarkColor
      });
      hilog.info(DOMAIN_NUMBER, TAG,
        `系统栏样式已更新: isDark=${isDark}, transparent bars, contentDark=${contentUsesDarkColor}`);
    } catch {
      hilog.warn(DOMAIN_NUMBER, TAG, '更新系统栏样式失败');
    }
  }

  /**
   * 页面加载完成后的处理
   */
  private onPageLoaded(): void {
    // 可以在这里进行一些页面加载完成后的初始化工作
    hilog.info(DOMAIN_NUMBER, TAG, '页面加载完成，开始应用初始化');
  }

  /**
   * 应用前台处理：检查 token 有效性 + WS 重连
   */
  private handleAppForeground(): void {
    hilog.info(DOMAIN_NUMBER, TAG, '应用回到前台，检查 token 与 WS 状态');

    const isLoggedIn = AppStorage.get<boolean>(KEY_IS_LOGGED_IN) ?? false;
    if (!isLoggedIn) return;

    this.refreshTokenAndReconnectWs().catch((error: Error) => {
      hilog.warn(DOMAIN_NUMBER, TAG, `前台恢复失败: ${error.message}`);
    });
  }

  private async refreshTokenAndReconnectWs(): Promise<void> {
    // 调用 get_status 验证 token（HttpUtil 拦截器会自动 refresh 过期 token）
    const statusResp = await ApiClient.checkAuthStatus();
    if (statusResp.code !== 0) {
      hilog.warn(DOMAIN_NUMBER, TAG, '前台恢复：token 已失效');
      return;
    }

    // 检查 WS 连接状态，断开则重连
    const ws = WebSocketService.getInstance();
    if (!ws.isConnected()) {
      const token = (await TokenAssetStore.get(TokenAssetStore.ALIAS_CURRENT_ACCESS)) ?? '';
      if (token) {
        hilog.info(DOMAIN_NUMBER, TAG, '前台恢复：WS 已断开，重新连接');
        await ws.connect(token);
      }
    }
  }

  /**
   * 应用后台处理
   */
  private handleAppBackground(): void {
    hilog.info(DOMAIN_NUMBER, TAG, '应用进入后台');
  }

  /**
   * 处理系统配置变化
   */
  private handleConfigurationChange(config: Configuration): void {
    // 处理深色/浅色主题切换 → 实时更新系统状态栏样式
    if (config.colorMode !== undefined && this.windowStage) {
      hilog.info(DOMAIN_NUMBER, TAG, '主题模式变化: %{public}d', config.colorMode);
      const isDark = config.colorMode === ConfigurationConstant.ColorMode.COLOR_MODE_DARK;
      this.isDarkMode = isDark;
      AppThemeManager.onSystemColorModeChange(isDark);
      // 按三档偏好重申颜色模式（manual 下保持强制值，不被系统变化带跑）
      this.applyColorModePreference(AppThemeManager.getDarkModePreference());
      const effectiveDark = AppThemeManager.isEffectiveDarkMode();
      this.windowStage.getMainWindow()
        .then((mainWindow: window.Window) => {
          this.applySystemBarStyle(mainWindow, effectiveDark, this.currentSurfaceStyle);
          this.updateSafeAreaInsets(mainWindow, 'config_change');
          this.refreshBreakpointFromWindow(mainWindow);
        })
        .catch(() => {
          hilog.warn(DOMAIN_NUMBER, TAG, '更新系统栏样式失败');
        });
    }
    if (config.language !== undefined) {
      hilog.info(DOMAIN_NUMBER, TAG, '语言变化: %{public}s', config.language);
    }
  }

  /**
   * 处理新的Want请求
   */
  private handleNewWant(want: Want): void {
    if (want.action === 'ohos.want.action.sendData') {
      hilog.info(DOMAIN_NUMBER, TAG, '接收到分享请求');
      return;
    }

    // 处理深链接：解析 /share/{code} 路径（热启动时 Index 已在，由 StorageLink 监听消费）
    this.captureShareCodeFromWant(want);
  }

  /** 从 Want.uri 解析分享码并暂存到 AppStorage，统一由 Index 就绪后消费。 */
  private captureShareCodeFromWant(want: Want): void {
    const uri = want.uri;
    if (!uri) {
      return;
    }
    const shareMatch = uri.match(/\/share\/([A-HJ-NP-Z2-9]{12})$/i);
    if (shareMatch && shareMatch[1]) {
      const shareCode = shareMatch[1].toUpperCase();
      hilog.info(DOMAIN_NUMBER, TAG, `Deep link share code: ${shareCode}`);
      AppStorage.setOrCreate<string>('pendingShareCode', shareCode);
    }
  }

  /**
   * 清理资源
   */
  /**
   * 初始化智能服务
   */
  private async initializeSmartServices(): Promise<void> {
    try {
      hilog.info(DOMAIN_NUMBER, TAG, '开始初始化智能服务');
      
      // 1. 注册所有服务
      this.serviceRegistry.registerServices();

      // 2. 初始化需要Context的服务（含 PreferencesUtil.init）
      //    必须先于 preloadCoreServices：核心服务链（GlobalStateManager →
      //    AppThemeManager.initialize）会同步读偏好，Preferences 未就绪会抛
      //    'Storage not initialized' 中断整条初始化链，导致主题偏好、
      //    深色开关、登录态等持久化全部静默失效
      await this.serviceRegistry.initializeContextServices(this.context);


      // 3. 预加载核心服务
      await this.serviceRegistry.preloadCoreServices();
      
      // 4. 预加载功能服务
      await this.serviceRegistry.preloadFeatureServices();
      
      // 5. 输出服务统计信息
      const stats = this.serviceRegistry.getServiceStats();
      hilog.info(DOMAIN_NUMBER, TAG,
        `服务初始化完成: 总计${stats.totalServices}, 已初始化${stats.initializedServices}, 错误${stats.errorServices}`);

      // 6. 恢复用户明暗偏好（设置页三档持久化；Preferences 就绪后应用）
      await this.restoreDarkModePreference();

    } catch (error) {
      const err = error as BusinessError;
      hilog.error(DOMAIN_NUMBER, TAG, `智能服务初始化失败: ${err.message}`);
      
      // 即使智能服务初始化失败，也不影响应用基本功能
      // 可以在后台尝试重新初始化
      setTimeout(() => {
        this.retryServiceInitialization();
      }, 10000); // 10秒后重试
    }
  }

  /**
   * 重试服务初始化
   */
  private async retryServiceInitialization(): Promise<void> {
    try {
      hilog.info(DOMAIN_NUMBER, TAG, '重试智能服务初始化');
      await this.initializeSmartServices();
      hilog.info(DOMAIN_NUMBER, TAG, '智能服务重试初始化成功');
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, `智能服务重试初始化失败: ${JSON.stringify(error)}`);
    }
  }

  private async cleanup(): Promise<void> {
    try {
      this.detachAvoidAreaListener();
      this.detachWindowSizeListener();
      this.surfaceStyleUnsubscribe?.();
      this.surfaceStyleUnsubscribe = undefined;
      // 清理智能服务
      hilog.info(DOMAIN_NUMBER, TAG, '清理智能服务');
      await this.serviceRegistry.dispose();
      
      // 清理应用级资源
      hilog.info(DOMAIN_NUMBER, TAG, '清理应用级资源');

      hilog.info(DOMAIN_NUMBER, TAG, '资源清理完成');
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, '资源清理失败: %{public}s', JSON.stringify(error));
    }
  }
}
