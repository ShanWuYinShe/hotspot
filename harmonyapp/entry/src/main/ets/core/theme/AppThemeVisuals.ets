import { DesignConstants } from '../../constants/DesignConstants';
import { AppThemeManager } from './AppThemeManager';

export interface ThemeCardVisualStyle {
  backgroundColor: ResourceColor;
  borderColor: ResourceColor;
  borderWidth: number;
  shadow: ShadowOptions;
  borderRadius: number;
  padding: number;
  minHeight?: number;
}

export interface ThemeButtonVisualStyle {
  backgroundColor: ResourceColor;
  textColor: ResourceColor;
  borderColor: ResourceColor;
  borderWidth: number;
  shadow: ShadowOptions;
  borderRadius: number;
  height: number;
  horizontalPadding: number;
}

export interface ThemeInputVisualStyle {
  backgroundColor: ResourceColor;
  borderColor: ResourceColor;
  borderWidth: number;
  borderRadius: number;
  shadow: ShadowOptions;
  height: number;
  horizontalPadding: number;
}

/** 输入框边框态解析结果（focus / error 态覆盖 borderColor + shadow） */
export interface InputBorderResolution {
  borderColor: ResourceColor;
  shadow: ShadowOptions;
}

export interface ThemeMetricVisualStyle extends ThemeCardVisualStyle {
  iconColor: ResourceColor;
  valueFontSize: number;
}

export interface ThemeProfileIdentityStyle {
  avatarSize: number;
  titleFontSize: number;
  subtitleFontSize: number;
  avatarShadow: ShadowOptions;
}

export interface ThemeProfileQuickActionStyle extends ThemeCardVisualStyle {
  iconSize: number;
  iconWrapperSize: number;
  labelFontSize: number;
}

export interface ThemeProfileIntentStyle extends ThemeCardVisualStyle {
  iconWrapperSize: number;
  titleFontSize: number;
  descriptionFontSize: number;
  minHeight: number;
}

export interface ThemeProfileVisualStyle {
  card: ThemeCardVisualStyle;
  metricCard: ThemeMetricVisualStyle;
  primaryButton: ThemeButtonVisualStyle;
  secondaryButton: ThemeButtonVisualStyle;
  input: ThemeInputVisualStyle;
  identity: ThemeProfileIdentityStyle;
  quickAction: ThemeProfileQuickActionStyle;
  intentCard: ThemeProfileIntentStyle;
}

export interface ThemeTabBarVisualStyle {
  backgroundColor: ResourceColor;
  activeBackgroundColor: ResourceColor;
  borderColor: ResourceColor;
  borderWidth: number;
  shadow: ShadowOptions;
  height: number;
  radius: number;
  floatingMargin: number;
  createButtonWidth: number;
  createButtonHeight: number;
  indicatorWidth: number;
  indicatorHeight: number;
  indicatorBorderRadius: number;
  itemHeight: number;
}

export interface ThemePreviewVisualStyle {
  card: ThemeCardVisualStyle;
  primaryButton: ThemeButtonVisualStyle;
  tileRadius: number;
  heroAvatarSize: number;
}

export interface ThemeChatVisualStyle {
  listRadius: number;
  composerRadius: number;
  input: ThemeInputVisualStyle;
  sendButton: ThemeButtonVisualStyle;
}

export class AppThemeVisuals {
  private static surfaceCardCache: Map<string, ThemeCardVisualStyle> = new Map();
  private static elevatedCardCache: Map<string, ThemeCardVisualStyle> = new Map();
  private static listItemCardCache: Map<string, ThemeCardVisualStyle> = new Map();
  private static primaryButtonCache: Map<string, ThemeButtonVisualStyle> = new Map();
  private static secondaryButtonCache: Map<string, ThemeButtonVisualStyle> = new Map();
  private static inputCache: Map<string, ThemeInputVisualStyle> = new Map();
  private static profileMetricCache: Map<string, ThemeMetricVisualStyle> = new Map();
  private static profileIdentityCache: Map<string, ThemeProfileIdentityStyle> = new Map();
  private static profileVisualCache: Map<string, ThemeProfileVisualStyle> = new Map();
  private static tabBarCache: Map<string, ThemeTabBarVisualStyle> = new Map();
  private static previewCache: Map<string, ThemePreviewVisualStyle> = new Map();
  private static chatVisualCache: Map<string, ThemeChatVisualStyle> = new Map();

  private static getPalette(themeId: string) {
    return AppThemeManager.getPalette(themeId);
  }

  private static getThemeKey(themeId: string): string {
    return AppThemeVisuals.getPalette(themeId).id;
  }

  static getSurfaceShadow(themeId: string): ShadowOptions {
    return AppThemeVisuals.getPalette(themeId).surfaceShadow;
  }

  static getElevatedShadow(themeId: string): ShadowOptions {
    return AppThemeVisuals.getPalette(themeId).elevatedShadow;
  }

  static getControlShadow(themeId: string): ShadowOptions {
    return AppThemeVisuals.getPalette(themeId).controlShadow;
  }

  static getOverlayStrong(themeId: string): string {
    return AppThemeVisuals.getPalette(themeId).overlayStrong;
  }

  static getSurfaceCardStyle(themeId: string): ThemeCardVisualStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.surfaceCardCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const style: ThemeCardVisualStyle = {
      backgroundColor: palette.surfaceBackground,
      borderColor: palette.borderColor,
      borderWidth: 1,
      // 白卡静态投影 = surfaceShadow（design-system.md §8.1「白卡/统计卡/徽章」登记档）。
      // 原用 elevatedShadow（radius 24~44 / offsetY 8~12）是「所有内容都像悬浮」的根因：
      // elevatedShadow 的登记用途只有 FAB 与 hover/按压抬档，静态白卡取它会让整屏卡片浮起。
      shadow: palette.surfaceShadow,
      borderRadius: palette.visuals.shape.surfaceCard,
      padding: palette.visuals.metrics.cardPadding
    };
    AppThemeVisuals.surfaceCardCache.set(key, style);
    return style;
  }

  static getElevatedCardStyle(themeId: string): ThemeCardVisualStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.elevatedCardCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const style: ThemeCardVisualStyle = {
      backgroundColor: palette.surfaceElevated,
      borderColor: palette.floatingBorderColor,
      borderWidth: 1,
      // hero/弹层卡：画布契约要求「白卡 + 发丝描边，不加光晕」，静态投影同样收敛 surfaceShadow
      shadow: palette.surfaceShadow,
      borderRadius: palette.visuals.shape.heroCard,
      padding: palette.visuals.metrics.heroPadding
    };
    AppThemeVisuals.elevatedCardCache.set(key, style);
    return style;
  }

  static getListItemCardStyle(themeId: string): ThemeCardVisualStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.listItemCardCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const style: ThemeCardVisualStyle = {
      backgroundColor: palette.surfaceBackground,
      borderColor: palette.borderColor,
      borderWidth: 1,
      // 列表行**不再是独立卡片**：本样式只提供圆角/内边距档位，
      // 外框与投影由分组容器 ListGroup 统一承担（design-system.md §13 列表行契约）。
      // 保留 surfaceShadow 仅为裸用单行卡的极端场景兜底，禁止再取 elevatedShadow。
      shadow: palette.surfaceShadow,
      borderRadius: palette.visuals.shape.listItem,
      padding: palette.visuals.metrics.cardPadding,
      minHeight: palette.visuals.metrics.listItemMinHeight
    };
    AppThemeVisuals.listItemCardCache.set(key, style);
    return style;
  }

  static getSecondaryButtonStyle(themeId: string): ThemeButtonVisualStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.secondaryButtonCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const style: ThemeButtonVisualStyle = {
      backgroundColor: palette.buttonSecondaryBackground,
      textColor: palette.buttonSecondaryText,
      borderColor: palette.floatingBorderColor,
      borderWidth: 1,
      shadow: palette.visuals.effects.previewShadow,
      borderRadius: palette.visuals.shape.button,
      height: palette.visuals.metrics.actionButtonHeight,
      horizontalPadding: palette.visuals.metrics.secondaryButtonHorizontalPadding
    };
    AppThemeVisuals.secondaryButtonCache.set(key, style);
    return style;
  }

  static getPrimaryButtonStyle(themeId: string): ThemeButtonVisualStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.primaryButtonCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const style: ThemeButtonVisualStyle = {
      backgroundColor: palette.accentBackground,
      textColor: palette.accentText,
      borderColor: palette.primaryButtonBorderColor,
      borderWidth: 1,
      shadow: palette.surfaceShadow,
      borderRadius: palette.visuals.shape.button,
      height: palette.visuals.metrics.profilePrimaryButtonHeight,
      horizontalPadding: palette.visuals.metrics.profilePrimaryButtonHorizontalPadding + DesignConstants.SPACING.XS
    };
    AppThemeVisuals.primaryButtonCache.set(key, style);
    return style;
  }

  static getInputStyle(themeId: string): ThemeInputVisualStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.inputCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const style: ThemeInputVisualStyle = {
      backgroundColor: palette.inputBackgroundColor,
      borderColor: palette.borderColor,
      borderWidth: 1,
      borderRadius: palette.visuals.shape.input,
      shadow: palette.controlShadow,
      height: DesignConstants.COMPONENT.INPUT_HEIGHT,
      horizontalPadding: DesignConstants.SPACING.LG
    };
    AppThemeVisuals.inputCache.set(key, style);
    return style;
  }

  static getProfileMetricCardStyle(themeId: string): ThemeMetricVisualStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.profileMetricCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const baseStyle = AppThemeVisuals.getSurfaceCardStyle(themeId);
    const style: ThemeMetricVisualStyle = {
      backgroundColor: baseStyle.backgroundColor,
      borderColor: baseStyle.borderColor,
      borderWidth: baseStyle.borderWidth,
      shadow: palette.surfaceShadow,
      borderRadius: palette.visuals.shape.heroCard,
      padding: palette.visuals.metrics.metricCardPadding,
      minHeight: palette.visuals.metrics.profileMetricMinHeight,
      iconColor: palette.accentBackground,
      valueFontSize: palette.visuals.metrics.profileMetricValueFontSize
    };
    AppThemeVisuals.profileMetricCache.set(key, style);
    return style;
  }

  static getProfileIdentityStyle(themeId: string): ThemeProfileIdentityStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.profileIdentityCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const style: ThemeProfileIdentityStyle = {
      avatarSize: palette.visuals.metrics.profileAvatarSize,
      titleFontSize: palette.visuals.metrics.profileTitleFontSize,
      subtitleFontSize: palette.visuals.metrics.profileSubtitleFontSize,
      avatarShadow: palette.visuals.effects.avatarShadow
    };
    AppThemeVisuals.profileIdentityCache.set(key, style);
    return style;
  }

  static getProfileVisualStyle(themeId: string): ThemeProfileVisualStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.profileVisualCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const style: ThemeProfileVisualStyle = {
      card: AppThemeVisuals.getElevatedCardStyle(themeId),
      metricCard: AppThemeVisuals.getProfileMetricCardStyle(themeId),
      primaryButton: AppThemeVisuals.getPrimaryButtonStyle(themeId),
      secondaryButton: AppThemeVisuals.getSecondaryButtonStyle(themeId),
      input: AppThemeVisuals.getInputStyle(themeId),
      identity: AppThemeVisuals.getProfileIdentityStyle(themeId),
      quickAction: {
        backgroundColor: palette.quickActionBackgroundColor,
        borderColor: palette.floatingBorderColor,
        borderWidth: 1,
        // 个人中心快捷操作瓦片：静态白卡档（surfaceShadow），不再按弹层档浮起
        shadow: palette.surfaceShadow,
        borderRadius: DesignConstants.SHAPE.COMPACT_CARD,
        padding: DesignConstants.SPACING.MD,
        iconSize: DesignConstants.COMPONENT.ICON_SIZE_SM_PLUS,
        iconWrapperSize: 56,
        labelFontSize: DesignConstants.FONT.SIZE.SM
      },
      intentCard: {
        backgroundColor: palette.surfaceElevated,
        borderColor: palette.floatingBorderColor,
        borderWidth: 1,
        shadow: palette.surfaceShadow,
        borderRadius: palette.visuals.shape.heroCard,
        padding: palette.visuals.metrics.cardPadding,
        iconWrapperSize: 40,
        titleFontSize: DesignConstants.FONT.SIZE.XL,
        descriptionFontSize: DesignConstants.FONT.SIZE.MD,
        minHeight: 120
      }
    };
    AppThemeVisuals.profileVisualCache.set(key, style);
    return style;
  }

  static getTabBarVisualStyle(themeId: string): ThemeTabBarVisualStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.tabBarCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const style: ThemeTabBarVisualStyle = {
      backgroundColor: palette.tabBarBackground,
      activeBackgroundColor: palette.tabBarActiveBackground,
      borderColor: palette.floatingBorderColor,
      borderWidth: 1,
      shadow: palette.tabBarShadow,
      height: palette.visuals.metrics.tabBarHeight,
      radius: palette.visuals.shape.tabBar,
      floatingMargin: palette.visuals.metrics.tabBarFloatingMargin,
      createButtonWidth: palette.visuals.metrics.createButtonWidth,
      createButtonHeight: palette.visuals.metrics.createButtonHeight,
      indicatorWidth: 22,
      indicatorHeight: 2.5,
      indicatorBorderRadius: 2,
      itemHeight: palette.visuals.metrics.tabBarHeight
    };
    AppThemeVisuals.tabBarCache.set(key, style);
    return style;
  }

  static getThemePreviewStyle(themeId: string): ThemePreviewVisualStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.previewCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const style: ThemePreviewVisualStyle = {
      card: {
        backgroundColor: palette.surfaceElevated,
        borderColor: palette.floatingBorderColor,
        borderWidth: 1,
        shadow: palette.visuals.effects.previewShadow,
        borderRadius: palette.visuals.shape.previewCard,
        padding: palette.visuals.metrics.heroPadding
      },
      primaryButton: {
        backgroundColor: palette.accentBackground,
        textColor: palette.accentText,
        borderColor: palette.borderColor,
        borderWidth: 1,
        shadow: palette.surfaceShadow,
        borderRadius: palette.visuals.shape.button,
        height: palette.visuals.metrics.previewPrimaryButtonHeight,
        horizontalPadding: DesignConstants.SPACING.LG
      },
      tileRadius: palette.visuals.shape.compactCard,
      heroAvatarSize: palette.visuals.metrics.previewHeroAvatarSize
    };
    AppThemeVisuals.previewCache.set(key, style);
    return style;
  }

  static getAvatarShadow(themeId: string): ShadowOptions {
    return AppThemeVisuals.getPalette(themeId).visuals.effects.avatarShadow;
  }

  static getChatVisualStyle(themeId: string): ThemeChatVisualStyle {
    const key = AppThemeVisuals.getThemeKey(themeId);
    const cached = AppThemeVisuals.chatVisualCache.get(key);
    if (cached) {
      return cached;
    }
    const palette = AppThemeVisuals.getPalette(themeId);
    const style: ThemeChatVisualStyle = {
      listRadius: palette.visuals.metrics.chatListRadius,
      composerRadius: palette.visuals.shape.heroCard,
      input: {
        backgroundColor: palette.surfaceSubtle,
        borderColor: palette.borderColor,
        borderWidth: 1,
        borderRadius: palette.visuals.shape.input,
        shadow: palette.controlShadow,
        height: DesignConstants.CHAT.INPUT_HEIGHT,
        horizontalPadding: DesignConstants.CHAT.BUBBLE_PADDING_H
      },
      sendButton: {
        backgroundColor: palette.accentBackground,
        textColor: palette.accentText,
        borderColor: palette.borderColor,
        borderWidth: 1,
        shadow: palette.surfaceShadow,
        borderRadius: palette.visuals.shape.button,
        height: palette.visuals.metrics.chatSendButtonHeight,
        horizontalPadding: DesignConstants.SPACING.LG
      }
    };
    AppThemeVisuals.chatVisualCache.set(key, style);
    return style;
  }

  /**
   * 输入框边框态解析，对齐前端 focus（borderColor=brand + glow）/ error（红边 + 红色软发光）。
   * ArkUI 的 ShadowOptions 没有 spread 参数，无法表达 CSS `0 0 0 2px` 硬边环，
   * 这里降级为「提色边框 + 软发光阴影」的组合，是最接近前端 focus 观感的写法。
   */
  static resolveInputBorder(base: ThemeInputVisualStyle, focused: boolean, error: boolean, themeId: string): InputBorderResolution {
    const palette = AppThemeVisuals.getPalette(themeId);
    if (error) {
      return {
        borderColor: palette.error,
        shadow: { radius: 8, color: AppThemeVisuals.withAlpha(palette.error, 0.10), offsetX: 0, offsetY: 0 } as ShadowOptions
      };
    }
    if (focused) {
      return {
        borderColor: palette.accentBackground,
        shadow: { radius: 8, color: AppThemeVisuals.withAlpha(palette.accentBackground, 0.18), offsetX: 0, offsetY: 0 } as ShadowOptions
      };
    }
    return {
      borderColor: base.borderColor,
      shadow: base.shadow
    };
  }

  /** 两色不透明混合（r3 surfaceIsland dark = color-mix(surface-primary 94%, text-primary 6%)） */
  static mixOpaque(hexA: string, ratioA: number, hexB: string, ratioB: number): string {
    const a: number[] = AppThemeVisuals.rgbOf(hexA);
    const b: number[] = AppThemeVisuals.rgbOf(hexB);
    const total: number = ratioA + ratioB;
    const r: number = Math.round((a[0] * ratioA + b[0] * ratioB) / total);
    const g: number = Math.round((a[1] * ratioA + b[1] * ratioB) / total);
    const b2: number = Math.round((a[2] * ratioA + b[2] * ratioB) / total);
    return "#FF" + AppThemeVisuals.hex2(r) + AppThemeVisuals.hex2(g) + AppThemeVisuals.hex2(b2);
  }

  private static rgbOf(hex: string): number[] {
    const body: string = hex.startsWith("#") ? hex.slice(1) : hex;
    const off: number = body.length === 8 ? 2 : 0;
    const r: number = parseInt(body.substring(off, off + 2), 16);
    const g: number = parseInt(body.substring(off + 2, off + 4), 16);
    const b: number = parseInt(body.substring(off + 4, off + 6), 16);
    return [r, g, b];
  }

  private static hex2(v: number): string {
    const h: string = v.toString(16).toUpperCase();
    return h.length === 1 ? "0" + h : h;
  }

  /** 把 #RRGGBB（6 位）拼 alpha → #AARRGGBB（8 位，ArkUI 颜色串 alpha 在前）；
   *  此前误拼成 #RRGGBBAA（Web 顺序）导致全仓半透明色相错乱（蓝 accent 渲染成绿） */
  static withAlpha(hex: string, alpha: number): string {
    const a: number = Math.round(alpha * 255);
    const aHex: string = a < 16 ? '0' + a.toString(16).toUpperCase() : a.toString(16).toUpperCase();
    const raw: string = hex.startsWith('#') ? hex.slice(1) : hex;
    // 主题调色板的 borderColor 等已经是 #AARRGGBB（8 位）；直接拼会得到 10 位非法色串，
    // ArkUI 回退黑色（浅色主题下卡片出现硬黑描边）。8 位时替换原 alpha、保留 RGB。
    const body: string = raw.length === 8 ? raw.slice(2) : raw;
    return '#' + aHex + body;
  }
}
