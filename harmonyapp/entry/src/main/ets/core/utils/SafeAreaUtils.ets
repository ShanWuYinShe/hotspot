import { DesignConstants } from '../../constants/DesignConstants';

export class SafeAreaUtils {
  /**
   * 悬浮 Dock 页面滚动内容的底部净空（唯一来源）。
   *
   * 取值 = Dock 底带高度（PhoneLayout 的触摸阻断区域）= MOBILE_DOCK_CONTENT_INSET + safeAreaBottom：
   * - 内容视口铺满整屏，滚动时内容可从 Dock 底下透出，不被裁在 Dock 上方；
   * - 滚到底时最后一条内容完整停在 Dock 面板上方，不会被遮挡。
   *
   * 契约：净空只能加在**滚动内容的末尾**（Scroll 内 Spacer/内容 padding、List 末尾占位 ListItem），
   * 禁止写成 List/Scroll 自身的 padding —— ArkUI 会把滚动内容裁剪在 padding 内，
   * 表现为 Dock 上方一条内容断带（内容滚到那里就消失）。
   */
  static resolveDockContentInset(safeAreaBottom: number): number {
    return DesignConstants.LAYOUT.MOBILE_DOCK_CONTENT_INSET + Math.max(0, safeAreaBottom);
  }

  /**
   * 移动端页面底部「阻断带」高度（唯一来源）。
   *
   * 口径（仿照 Dock 底带）：页面滚动视口铺满到屏幕底，内容可在带下方透出；
   * 带内为透明触摸阻断层，不响应点击（避免贴近系统手势条的误触）。
   * 滚动内容末尾净空 = 本值（最后一项停在带上方，不会永久被遮）。
   *
   * 取值 = max(系统底部安全区, 12)：手势条设备约 28vp，无安全区设备保底 12vp。
   */
  static resolveBottomBand(safeAreaBottom: number): number {
    return Math.max(Math.max(0, safeAreaBottom), DesignConstants.SPACING.MD);
  }

  static resolveTopPadding(safeAreaTop: number, extra: number = DesignConstants.SPACING.SM,
    fallback: number = DesignConstants.SPACING.LG): number {
    const base = Math.max(safeAreaTop, fallback);
    return base + extra;
  }

  static resolveFlexibleTop(safeAreaTop: number, fallback: number): number {
    return Math.max(safeAreaTop, fallback);
  }

  static resolveBottomPadding(safeAreaBottom: number, extra: number = 0,
    fallback: number = DesignConstants.SPACING.LG): number {
    const base = Math.max(safeAreaBottom, fallback);
    return base + extra;
  }

  static resolveFloatingBottomOffset(safeAreaBottom: number, fallback: number = DesignConstants.SPACING.XL): number {
    return Math.max(safeAreaBottom, fallback);
  }
}
