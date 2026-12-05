import { MomentItem } from '../../../core/types/api';
import { AppIcon } from '../../../components/SystemIcon';
import { LucideIcon } from '../../../components/LucideIcon';
import { DesignConstants, textLineHeight } from '../../../constants/DesignConstants';
import { MediaUrlUtil } from '../../../core/utils/MediaUrlUtil';
import { ImageUrlUtil } from '../../../core/utils/ImageUrlUtil';
import { MotionUtil } from '../../../core/accessibility/MotionUtil';
import { cleanPlainText } from '../../../core/utils/FormatUtil';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';

/**
 * 我的瞬间网格封面砖（对齐 Android MeMomentsScreen 的 MomentGridTile 与设计稿「我的瞬间」87:3257）：
 * 封面 4:5 / 圆角 20 / surfaceSubtle 底。有图铺满；无图居中显示 4 行正文；
 * 软删占位为不可点的居中说明；私密瞬间右上角「私密」徽章。整砖点击进入详情。
 */
@Reusable
@Component
export struct MomentGridTile {
  @Prop moment: MomentItem;
  /** 首屏优先（首行封面高清档），与 MomentFeedCard 的 priority 同义 */
  @Prop priority: boolean = false;
  onTap?: (moment: MomentItem) => void;
  /** 已完成加载 / 加载失败的封面地址：按地址记录，复用实例换数据后不残留上一张的状态 */
  @State private loadedUrl: string = '';
  @State private failedUrl: string = '';
  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  private getCoverUrl(): string {
    if (this.moment.is_deleted) {
      return '';
    }
    const images = this.moment.images ?? [];
    return images.length > 0 ? (images[0].url ?? '') : '';
  }

  private isPrivate(): boolean {
    return !this.moment.is_deleted && this.moment.privacy_level === 'private';
  }

  private accessibilityLabel(): string {
    if (this.moment.is_deleted) {
      return '该瞬间已删除';
    }
    const label = this.moment.description.trim().length > 0 ? this.moment.description : '瞬间封面';
    return this.moment.privacy_level === 'private' ? `私密瞬间，${label}` : label;
  }

  build() {
    Stack({ alignContent: Alignment.Center }) {
      if (this.moment.is_deleted) {
        Text('该瞬间已删除')
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
          .fontColor(this.getPalette().textSecondary)
          .textAlign(TextAlign.Center)
          .padding(DesignConstants.SPACING.MD)
      } else if (this.getCoverUrl().length > 0) {
        // 加载中 / 失败都有占位（与 MomentFeedCard 同口径），避免网格里出现整块空白
        Column() {
          LucideIcon({
            icon: AppIcon.PHOTO,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
            color: this.getPalette().textSecondary
          })
            .opacity(DesignConstants.OPACITY.MUTED)
        }
        .width('100%')
        .height('100%')
        .justifyContent(FlexAlign.Center)

        if (this.failedUrl !== this.getCoverUrl()) {
          Image(ImageUrlUtil.optimized(MediaUrlUtil.normalize(this.getCoverUrl()), this.priority ? 900 : 800))
            .width('100%')
            .height('100%')
            .objectFit(ImageFit.Cover)
            .backgroundColor(this.getPalette().surfaceSubtle)
            .opacity(this.loadedUrl === this.getCoverUrl() || MotionUtil.reduced() ? 1 : 0)
            .animation({
              duration: MotionUtil.reduced() ? 0 : DesignConstants.ANIMATION.DURATION_SHORT,
              curve: DesignConstants.ANIMATION.CURVE_EASE_OUT
            })
            .onComplete(() => {
              this.loadedUrl = this.getCoverUrl();
            })
            .onError(() => {
              this.failedUrl = this.getCoverUrl();
            })
        }
      } else {
        Text(cleanPlainText(this.moment.description) || '无配图瞬间')
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
          .fontColor(this.getPalette().textSecondary)
          .maxLines(4)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .padding(DesignConstants.SPACING.MD)
      }

      if (this.isPrivate()) {
        Text('私密')
          .fontSize(DesignConstants.FONT.SIZE.XS2)
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .fontColor(this.getPalette().textSecondary)
          .height(DesignConstants.LAYOUT.UNREAD_BADGE_SIZE)
          .padding({ left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM })
          .borderRadius(DesignConstants.RADIUS.FULL)
          .backgroundColor(this.getPalette().surfaceSubtle)
          .accessibilityLevel('no')
          // 右上角内缩 8：position 到右缘后用 markAnchor 右对齐，offset 再推回内边距
          .position({ x: '100%', y: 0 })
          .markAnchor({ x: '100%', y: 0 })
          .offset({ x: -DesignConstants.SPACING.SM, y: DesignConstants.SPACING.SM })
      }
    }
    .width('100%')
    .aspectRatio(0.8)
    .backgroundColor(this.getPalette().surfaceSubtle)
    .borderRadius(DesignConstants.SHAPE.CARD)
    .clip(true)
    .accessibilityGroup(true)
    .accessibilityText(this.accessibilityLabel())
    .onClick(() => {
      if (this.moment.is_deleted || !this.moment.moment_id) {
        return;
      }
      if (this.onTap) {
        this.onTap(this.moment);
      }
    })
  }
}
