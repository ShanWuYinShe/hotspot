/**
 * 页面级加载态（对齐 Android LoadingState）：24 旋转环 + 11 号次要色说明，四周 32 留白。
 *
 * 选型规则：列表型首屏等待用骨架屏（states/ListSkeleton 等）；页面/面板级等待用本组件
 * （与页面背景一体，不悬浮卡片）；分页「加载更多」用 LoadingMoreIndicator；提交/动作反馈
 * 由触发它的按钮以 loading 态表达。
 */

import { DesignConstants, textLineHeight } from '../constants/DesignConstants';
import { AppThemeManager } from '../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../core/theme/AppThemeTypes';

@Component
export struct SystemLoadingView {
  @Prop message: string = '加载中…';
  @Prop showProgress: boolean = true;
  @Prop progressType: 'indeterminate' | 'determinate' = 'indeterminate';
  @Prop maxProgress: number = 100;
  @Prop externalProgress: number = 0;
  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  build() {
    Column({ space: DesignConstants.SPACING.MD }) {
      if (this.showProgress) {
        if (this.progressType === 'determinate') {
          Progress({
            value: this.externalProgress,
            total: this.maxProgress,
            type: ProgressType.Ring
          })
            .width(DesignConstants.COMPONENT.LOADING_GLYPH_SIZE)
            .height(DesignConstants.COMPONENT.LOADING_GLYPH_SIZE)
            .color(this.getPalette().accentBackground)
            .style({ strokeWidth: DesignConstants.COMPONENT.PROGRESS_STROKE_WIDTH })
            .accessibilityText('正在加载')
        } else {
          LoadingProgress()
            .width(DesignConstants.COMPONENT.LOADING_GLYPH_SIZE)
            .height(DesignConstants.COMPONENT.LOADING_GLYPH_SIZE)
            .color(this.getPalette().accentBackground)
            .accessibilityText('正在加载')
        }
      }

      Text(this.message)
        .fontSize(DesignConstants.FONT.SIZE.XS)
        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
        .fontColor(this.getPalette().textSecondary)
        .textAlign(TextAlign.Center)

      if (this.showProgress && this.progressType === 'determinate') {
        Text(`${Math.round(this.externalProgress)}%`)
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .fontColor(this.getPalette().textTertiary)
          .textAlign(TextAlign.Center)
      }
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    // 对齐 Android LoadingState：上下各 32（横向同值，保证窄面板内文案不贴边）
    .padding(DesignConstants.SPACING.XXL)
    .accessibilityText(this.message)
  }
}
