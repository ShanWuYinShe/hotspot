import { DesignConstants } from '../constants/DesignConstants';
import { AppThemeManager } from '../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../core/theme/AppThemeTypes';

/**
 * 角标组件（对齐前端 unread badge）
 * - count > 0：数字徽章（> maxCount 显示 "N+"），accentBackground 底 + accentText 字
 * - count <= 0 且 dotOnly=true：纯小红点
 * - count <= 0 且 dotOnly=false：不渲染
 */
@Reusable
@Component
export struct SystemBadge {
  @Prop count: number = 0;
  @Prop maxCount: number = 99;
  /** count<=0 时是否降级为红点 */
  @Prop dotOnly: boolean = false;
  /** C124：default = 20 高常规徽标；dock = 16 高小胶囊（Dock 图标右缘外挂、零重叠） */
  @Prop badgeSize: string = 'default';

  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  private getDisplayText(): string {
    if (this.count > this.maxCount) {
      return `${this.maxCount}+`;
    }
    return String(this.count);
  }

  build() {
    if (this.count > 0) {
      // C73：对齐 Web shared/UnreadBadge（h-5 min-w-5 px-2 text-xxs font-semibold leading-none tabular-nums）——
      // 20 高 / min 20（UNREAD_BADGE_SIZE）/ 横 8 / 10fp Semibold 600 / 胶囊 / 居中；
      // 原 10fp Medium / 横 SM2 6 / 上下 1（≈12 高）已修。
      Row() {
        Text(this.getDisplayText())
          .fontSize(DesignConstants.FONT.SIZE.XS2)
          .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
          .fontColor(this.getPalette().accentText)
          .lineHeight(DesignConstants.FONT.SIZE.XS2) // leading-none：行高锁字号
          .minFontScale(0.8)
          .maxLines(1)
      }
      // C124：dock 档 16 高 / min 16 / max 24（99+ 限宽）/ 横 4；default 档保持 20 高 / 横 8
      .constraintSize(this.badgeSize === 'dock'
        ? { minWidth: DesignConstants.LAYOUT.DOCK_BADGE_MIN_WIDTH, maxWidth: DesignConstants.LAYOUT.DOCK_BADGE_MAX_WIDTH }
        : { minWidth: DesignConstants.LAYOUT.UNREAD_BADGE_SIZE })
      .height(this.badgeSize === 'dock' ? DesignConstants.LAYOUT.DOCK_BADGE_HEIGHT : DesignConstants.LAYOUT.UNREAD_BADGE_SIZE)
      .padding({ left: this.badgeSize === 'dock' ? DesignConstants.LAYOUT.DOCK_BADGE_PADDING : DesignConstants.SPACING.SM, right: this.badgeSize === 'dock' ? DesignConstants.LAYOUT.DOCK_BADGE_PADDING : DesignConstants.SPACING.SM })
      .borderRadius(DesignConstants.RADIUS.FULL)
      .backgroundColor(this.getPalette().accentBackground)
      .justifyContent(FlexAlign.Center)
      .alignItems(VerticalAlign.Center)
    } else if (this.dotOnly) {
      Row()
        .width(DesignConstants.SPACING.SM)
        .height(DesignConstants.SPACING.SM)
        .borderRadius(DesignConstants.RADIUS.FULL)
        .backgroundColor(this.getPalette().accentBackground)
    }
  }
}
