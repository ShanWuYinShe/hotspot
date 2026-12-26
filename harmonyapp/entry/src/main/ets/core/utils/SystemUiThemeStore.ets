import { DesignConstants } from '../../constants/DesignConstants';

export interface SystemSurfaceStyle {
  baseColor: string;
  overlayOpacity?: number;
  preferDarkContent?: boolean;
  /**
   * C143：状态栏内容色**覆盖位** —— 页面顶部被深色封面图覆盖时置 true（用浅色状态栏图标）。
   * 对齐安卓 `ChromeInsets.lightStatusBarIcons`（封面图盖住状态栏带时用浅色图标，滚出后切回主题图标）。
   */
  lightStatusBarIcons?: boolean;
}

type SystemSurfaceListener = (style: SystemSurfaceStyle) => void;

const DEFAULT_SYSTEM_SURFACE_STYLE: SystemSurfaceStyle = {
  baseColor: DesignConstants.COLOR.SYSTEM_SURFACE_BEIGE,
  overlayOpacity: 1,
  preferDarkContent: true
};

export class SystemUiThemeStore {
  private static listeners: SystemSurfaceListener[] = [];
  private static currentStyle: SystemSurfaceStyle = DEFAULT_SYSTEM_SURFACE_STYLE;

  static getStyle(): SystemSurfaceStyle {
    return {
      baseColor: SystemUiThemeStore.currentStyle.baseColor,
      overlayOpacity: SystemUiThemeStore.currentStyle.overlayOpacity,
      preferDarkContent: SystemUiThemeStore.currentStyle.preferDarkContent,
      lightStatusBarIcons: SystemUiThemeStore.currentStyle.lightStatusBarIcons
    };
  }

  static setStyle(style: SystemSurfaceStyle): void {
    SystemUiThemeStore.currentStyle = {
      baseColor: style.baseColor ?? SystemUiThemeStore.currentStyle.baseColor,
      overlayOpacity: style.overlayOpacity ?? 1,
      preferDarkContent: style.preferDarkContent ?? SystemUiThemeStore.currentStyle.preferDarkContent,
      lightStatusBarIcons: style.lightStatusBarIcons ?? SystemUiThemeStore.currentStyle.lightStatusBarIcons
    };
    SystemUiThemeStore.notify();
  }

  static subscribe(listener: SystemSurfaceListener): () => void {
    SystemUiThemeStore.listeners.push(listener);
    return () => {
      SystemUiThemeStore.listeners = SystemUiThemeStore.listeners.filter((item) => item !== listener);
    };
  }

  private static notify(): void {
    const snapshot: SystemSurfaceStyle = {
      baseColor: SystemUiThemeStore.currentStyle.baseColor,
      overlayOpacity: SystemUiThemeStore.currentStyle.overlayOpacity,
      preferDarkContent: SystemUiThemeStore.currentStyle.preferDarkContent,
      lightStatusBarIcons: SystemUiThemeStore.currentStyle.lightStatusBarIcons
    };
    for (const listener of SystemUiThemeStore.listeners) {
      listener(snapshot);
    }
  }
}
