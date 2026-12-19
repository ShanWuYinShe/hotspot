/**
 * 通用空状态组件
 * 用于列表无数据等场景的统一展示；加载失败走同文件的 ErrorState（禁止静默转空态）。
 * 几何对齐 Android EmptyState（设计系统 §21.7「新版 EmptyState」）：
 * 64 软底图标砖 + 14 semibold 标题 + 12 描述 + 次级小号动作按钮。
 */

import { DesignConstants, textLineHeight } from '../constants/DesignConstants';
import { AppIcon } from './SystemIcon';
import { AppThemeManager } from '../core/theme/AppThemeManager';
import { SystemButton, ButtonVariant } from './SystemButton';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../core/theme/AppThemeTypes';
import { LucideIcon } from './LucideIcon';
import { EmptySpotlight } from './states/EmptySpotlight';

/** 空态图标底砖色调（对齐 Android EmptyStateIconTone）：subtle = 中性软底圆角砖 + 中性图标（默认）；accent = accent 软底圆 + accent 图标 */
export type EmptyStateIconTone = 'subtle' | 'accent';

@Reusable
@Component
export struct EmptyState {
  @Prop icon: AppIcon = AppIcon.EMPTY;
  /** 主标题（大字，对齐前端 EmptyState title） */
  @Prop title: string = '';
  /** 说明文字（小字，向后兼容：等价于前端 description） */
  @Prop message: string = '';
  @Prop actionLabel: string = '';
  /** 整页空态：撑开 min-height 垂直居中（对齐前端 fill 模式，用于下方无并列内容的空态） */
  @Prop fillMode: boolean = false;
  /** 按内容高度排布（不撑满父容器、不垂直居中）：放在 Scroll/List 等高度无界的滚动内容里的
   *  区块级空态必须传 true——默认的 height('100%') 在无界父容器里会被解析成视口高度，
   *  内容在这块区域里垂直居中后被推到标题下方约半屏之外，整块看不见。与 fillMode 互斥。 */
  @Prop wrapContent: boolean = false;
  /** 极简空态：不画图标底砖（tab 内容区/列表内空态），图标直接渲染 + muted 文案 */
  @Prop bare: boolean = false;
  /** 场景化空态装饰：仅超大空态开启（访客引导/我的内容空态），小面板空态保持 false */
  @Prop spotlight: boolean = false;
  /** 图标底砖色调，默认中性软底（subtle） */
  @Prop iconTone: EmptyStateIconTone = 'subtle';
  /** 动作按钮档位（对齐 Android EmptyState.actionVariant）：默认次级；页面级引导动作用 primary */
  @Prop actionVariant: ButtonVariant = 'secondary';
  onAction?: () => void;

  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  /** 图标砖之后、首行文字之前的间距：bare 紧凑 16，标准 12（Android Spacing.md） */
  private gapAfterIcon(): number {
    return this.bare ? DesignConstants.SPACING.LG : DesignConstants.SPACING.MD;
  }

  /** 说明文字之前的间距：bare 保持 16（原紧凑间距不变），标准 4（Android Spacing.xs） */
  private gapBeforeMessage(): number {
    if ((this.title ?? '').length === 0) {
      return this.gapAfterIcon();
    }
    return this.bare ? DesignConstants.SPACING.LG : DesignConstants.SPACING.XS;
  }

  build() {
    Stack({ alignContent: Alignment.Center }) {
      // 场景化空态装饰层（web EmptyState.spotlight 同构）：内容之下、页面氛围画布之上
      if (this.spotlight) {
        EmptySpotlight()
      }
      Column() {
        if (this.bare) {
          LucideIcon({
            icon: this.icon,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_MD,
            color: this.getPalette().textSecondary
          })
            .opacity(DesignConstants.OPACITY.MUTED)
        } else {
          // 64 软底图标砖（对齐 Android EmptyState / 设计稿 755:74）：subtle = 圆角 20 中性砖，
          // accent = accent 软底圆；无描边、无投影
          Stack() {
            Column()
              .width(DesignConstants.COMPONENT.EMPTY_ICON_SIZE)
              .height(DesignConstants.COMPONENT.EMPTY_ICON_SIZE)
              .borderRadius(this.iconTone === 'accent' ? DesignConstants.RADIUS.FULL : DesignConstants.SHAPE.CARD)
              .backgroundColor(this.iconTone === 'accent' ? this.getPalette().accentMuted : this.getPalette().surfaceSubtle)

            LucideIcon({
              icon: this.icon,
              iconSize: DesignConstants.COMPONENT.ICON_SIZE_LG,
              color: this.iconTone === 'accent' ? this.getPalette().accentBackground : this.getPalette().textSecondary
            })
          }
          .width(DesignConstants.COMPONENT.EMPTY_ICON_SIZE)
          .height(DesignConstants.COMPONENT.EMPTY_ICON_SIZE)
        }

        // 主标题：标准 14 semibold 主文字色（Android titleMedium + SemiBold）；
        // bare 变体 12 medium 次要色（紧凑面板内的 muted 文案）
        if ((this.title ?? '').length > 0) {
          Text(this.title)
            .fontSize(this.bare ? DesignConstants.FONT.SIZE.SM : DesignConstants.FONT.SIZE.MD)
            .lineHeight(textLineHeight(this.bare ? DesignConstants.FONT.SIZE.SM : DesignConstants.FONT.SIZE.MD))
            .fontWeight(this.bare ? DesignConstants.FONT.WEIGHT.MEDIUM : DesignConstants.FONT.WEIGHT.SEMIBOLD)
            .fontColor(this.bare ? this.getPalette().textSecondary : this.getPalette().textPrimary)
            .textAlign(TextAlign.Center)
            .margin({ top: this.gapAfterIcon() })
        }

        // 说明文字：12 / 行高 17 次要色（Android bodyMedium）
        if ((this.message ?? '').length > 0) {
          Text(this.message)
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontColor(this.getPalette().textSecondary)
            .textAlign(TextAlign.Center)
            .margin({ top: this.gapBeforeMessage() })
        }

        // 动作按钮：小号 32，默认次级（Android SystemButton SECONDARY / SM；设计稿 755:32 的重试钮同档）
        if ((this.actionLabel ?? '').length > 0 && this.onAction) {
          SystemButton({
            label: this.actionLabel ?? '',
            variant: this.actionVariant,
            buttonSize: 'small',
            onPress: () => {
              this.onAction?.();
            }
          })
            .margin({ top: DesignConstants.SPACING.LG })
        }
      }
      .width('100%')
      // 与外层 24 留白合计：横向 24、纵向 32（Android EmptyState padding）
      .padding(this.bare ? 0 : { top: DesignConstants.SPACING.SM, bottom: DesignConstants.SPACING.SM })
    }
    .width('100%')
    .height(this.wrapContent ? 'auto' : '100%')
    .padding(DesignConstants.SPACING.XL)
    .constraintSize({ minHeight: this.fillMode ? DesignConstants.COMPONENT.EMPTY_FILL_MIN_HEIGHT : 0 })
  }
}

/**
 * ErrorState —— 加载失败态（对齐 Android ErrorState）：64 danger 软底砖 + 警告图标 +
 * 用户可读的错误说明 + 重试按钮。失败必须展示错误并提供重试，禁止静默转空态；
 * 空列表用 EmptyState，不用本组件。
 *
 * title 可选（如「加载失败」/「搜索失败」），对应设计稿 755:32 的 12 medium 标题行。
 */
@Component
export struct ErrorState {
  @Prop title: string = '';
  @Prop message: string = '';
  /** 整页错误态：撑开 min-height 垂直居中（同 EmptyState.fillMode） */
  @Prop fillMode: boolean = false;
  /** 按内容高度排布，语义与判据同 EmptyState.wrapContent（滚动内容里的区块级错误态必须传 true） */
  @Prop wrapContent: boolean = false;
  @Prop retryLabel: string = '重试';
  onRetry?: () => void;

  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  build() {
    Stack({ alignContent: Alignment.Center }) {
      Column() {
        // 64 danger 软底砖（圆角 20）+ 32 警告图标
        Stack() {
          Column()
            .width(DesignConstants.COMPONENT.EMPTY_ICON_SIZE)
            .height(DesignConstants.COMPONENT.EMPTY_ICON_SIZE)
            .borderRadius(DesignConstants.SHAPE.CARD)
            .backgroundColor(this.getPalette().dangerSoft)

          LucideIcon({
            icon: AppIcon.WARNING,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_LG,
            color: this.getPalette().textStatusDangerOnSoft
          })
        }
        .width(DesignConstants.COMPONENT.EMPTY_ICON_SIZE)
        .height(DesignConstants.COMPONENT.EMPTY_ICON_SIZE)

        if ((this.title ?? '').length > 0) {
          Text(this.title)
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
            .fontColor(this.getPalette().textPrimary)
            .textAlign(TextAlign.Center)
            .margin({ top: DesignConstants.SPACING.MD })
        }

        if ((this.message ?? '').length > 0) {
          Text(this.message)
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontColor(this.getPalette().textSecondary)
            .textAlign(TextAlign.Center)
            .margin({ top: (this.title ?? '').length > 0 ? DesignConstants.SPACING.XS : DesignConstants.SPACING.MD })
        }

        if (this.onRetry) {
          SystemButton({
            label: this.retryLabel,
            variant: 'secondary',
            buttonSize: 'small',
            onPress: () => {
              this.onRetry?.();
            }
          })
            .margin({ top: DesignConstants.SPACING.LG })
        }
      }
      .width('100%')
      // 与外层 24 留白合计：横向 24、纵向 32（Android ErrorState padding）
      .padding({ top: DesignConstants.SPACING.SM, bottom: DesignConstants.SPACING.SM })
    }
    .width('100%')
    .height(this.wrapContent ? 'auto' : '100%')
    .padding(DesignConstants.SPACING.XL)
    .constraintSize({ minHeight: this.fillMode ? DesignConstants.COMPONENT.EMPTY_FILL_MIN_HEIGHT : 0 })
  }
}


/**
 * 加载更多指示器（分页「加载更多…」的行内提示，对齐 Android InlineLoading）
 * 用于列表底部的加载更多状态展示
 */
@Reusable
@Component
export struct LoadingMoreIndicator {
  @Prop message: string = '加载更多…';
  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  build() {
    Row({ space: DesignConstants.SPACING.SM }) {
      LoadingProgress()
        .width(DesignConstants.COMPONENT.ICON_SIZE_XS)
        .height(DesignConstants.COMPONENT.ICON_SIZE_XS)
        .color(this.getPalette().accentBackground)
        .accessibilityText('正在加载')
      Text(this.message)
        .fontSize(DesignConstants.FONT.SIZE.XS)
        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
        .fontColor(this.getPalette().textSecondary)
    }
    .width('100%')
    .justifyContent(FlexAlign.Center)
    // 对齐 Android InlineLoading：居中 16 旋转环 + 11 号次要色文案，上下各 16 留白，
    // 不带卡片底色/描边/投影——列表底部的一条浮起胶囊条与周围内容格格不入
    .padding({ top: DesignConstants.SPACING.LG, bottom: DesignConstants.SPACING.LG })
    .alignItems(VerticalAlign.Center)
    .accessibilityText(this.message)
  }
}

/**
 * 下拉刷新指示器
 * 用于 Refresh 组件的 builder 参数
 */
@Builder
export function RefreshIndicator() {
  Row() {
    LoadingProgress()
      .width(DesignConstants.COMPONENT.ICON_SIZE_MD)
      .height(DesignConstants.COMPONENT.ICON_SIZE_MD)
      .color(AppThemeManager.getSafeCurrentPalette().accentBackground)
      .accessibilityText('正在刷新')
    Text('正在刷新…')
      .fontSize(DesignConstants.FONT.SIZE.MD)
      .margin({ left: DesignConstants.SPACING.SM })
      .fontColor(AppThemeManager.getSafeCurrentPalette().textSecondary)
  }
  .width('100%')
  // 固定指示器高度（布局几何，属非主题风格）：Refresh 的刷新区会随下拉距离增高，
  // 若 builder 不锁高度，内容会在整个刷新区里垂直居中——大幅下拉时 spinner 会漂到
  // 空白区中间，看起来像页面塌了一块。锁高后指示器始终贴在刷新区顶部（页头下方）。
  .height(DesignConstants.LAYOUT.MIN_HIT_TARGET + DesignConstants.SPACING.MD)
  .justifyContent(FlexAlign.Center)
  .padding(DesignConstants.SPACING.SM)
  .accessibilityText('正在刷新')
}
