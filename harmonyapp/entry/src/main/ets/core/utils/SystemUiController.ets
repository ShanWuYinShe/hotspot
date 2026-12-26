import { SystemSurfaceStyle, SystemUiThemeStore } from './SystemUiThemeStore';
import { AppThemeManager } from '../theme/AppThemeManager';

export class SystemUiController {
  static useSurface(style: SystemSurfaceStyle): void {
    SystemUiThemeStore.setStyle(style);
  }

  static syncWithCurrentTheme(): void {
    // C143：页面级状态栏图标色**不复用**到别的页面 —— 进入任意页面都先复位为主题默认，
    // 需要浅色状态栏图标的页面（如群详情顶部封面图）再显式调 setLightStatusBarIcons(true)。
    // 注：ArkTS 不支持对象展开（arkts-no-spread），故逐字段显式透传。
    const themeStyle = AppThemeManager.getCurrentSurfaceStyle();
    SystemUiThemeStore.setStyle({
      baseColor: themeStyle.baseColor,
      overlayOpacity: themeStyle.overlayOpacity,
      preferDarkContent: themeStyle.preferDarkContent,
      lightStatusBarIcons: false
    });
  }

  /**
   * C143：设置状态栏内容色覆盖位（true = 浅色状态栏图标）。
   * 页面顶部被深色封面图覆盖时用浅色图标；**离开页面必须复位**，否则浅色图标压在浅底上读不清。
   */
  static setLightStatusBarIcons(enabled: boolean): void {
    const current = SystemUiThemeStore.getStyle();
    SystemUiThemeStore.setStyle({
      baseColor: current.baseColor,
      overlayOpacity: current.overlayOpacity,
      preferDarkContent: current.preferDarkContent,
      lightStatusBarIcons: enabled
    });
  }
}
