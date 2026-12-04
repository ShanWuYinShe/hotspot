import { MomentItem, UserInfo } from '../core/types/api';
import { interactionActions } from '../core/state/InteractionActions';
import { interactionEventHub, MomentSocialState, isMomentLikedByReactions, sumReactionCounts } from '../core/state/InteractionStateStore';
import { SystemAvatar } from './SystemAvatar';
import { AppIcon } from './SystemIcon';
import { DesignConstants, lineHeightFor } from '../constants/DesignConstants';
import { MediaUrlUtil } from '../core/utils/MediaUrlUtil';
import { ImageUrlUtil } from '../core/utils/ImageUrlUtil';
import { MotionUtil } from '../core/accessibility/MotionUtil';
import { LocationUtil } from '../core/location/LocationUtil';
import { SystemShareService } from '../core/services/SystemShareService';
import { common } from '@kit.AbilityKit';
import { AppRouter, MomentDetailRouteParam, ProfileRouteParam } from '../core/router/AppRouter';
import { PageNames } from '../constants/AppConstants';
import { AppThemeManager } from '../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../core/theme/AppThemeTypes';
import { LucideIcon } from '../components/LucideIcon';
import { formatCardTime, formatFeedRelativeTime, cleanPlainText } from '../core/utils/FormatUtil';
import { MediaActionButton } from './media/MediaOverlay';

@Reusable
@Component
export struct MomentFeedCard {
  @Prop moment: MomentItem;
  /** feedCard 方图宽高比（宽/高）：双列 1:1；通栏紧凑卡（搜索热门动态）按 Figma 358:161≈2.2 */
  @Prop feedImageAspectRatio: number = 1;
  /** R6：首屏优先（首 2 张卡封面高清档 900，其余 720） */
  @Prop priority: boolean = false;
  onOpenDetail?: (moment: MomentItem) => void;
  onImagePreview?: (momentId: string, images: string[], index: number) => void;
  // 仅持有本卡社交态：历史上整 Map @StorageLink，任意卡片点赞会让全列表
  // 可见卡重算；改为事件总线按 moment_id 过滤的定向更新（快照冷启动播种见
  // aboutToAppear，快照本体仍在 AppStorage 供跨页恢复）。
  @State private socialState: MomentSocialState | undefined = undefined;
  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;
  @State private isPressed: boolean = false;
  @State private pressedActionKey: string = '';
  // 加载失败的图片 URL 集合（onError 后切换 surfaceSubtle 占位，对齐 SystemAvatar 兜底模式）
  @State private failedImageUrls: string[] = [];
  /** R6：已完成加载的图片 URL（onComplete 触发渐显） */
  @State private loadedImageUrls: string[] = [];

  // location pill 地名截断宽度（布局几何，非主题风格）
  private static readonly LOCATION_MAX_WIDTH: number = 120;

  private isImageFailed(url: string): boolean {
    return this.failedImageUrls.indexOf(url) >= 0;
  }

  private markImageFailed(url: string): void {
    if (!url || this.isImageFailed(url)) return;
    const next: string[] = this.failedImageUrls.slice();
    next.push(url);
    this.failedImageUrls = next;
  }

  // ==================== R6 图片加载体验 ====================

  private isImageLoaded(url: string): boolean {
    return this.loadedImageUrls.indexOf(url) >= 0;
  }

  private markImageLoaded(url: string): void {
    if (!url || this.isImageLoaded(url)) return;
    const next: string[] = this.loadedImageUrls.slice();
    next.push(url);
    this.loadedImageUrls = next;
  }

  /** 首屏卡高清档（≥2.5x 显示宽度），非首屏降档 */
  private getOptimizedCoverWidth(): number {
    // 与 fe HomeFeedItem 档位对齐：priority 900 / 非首屏 800（≈2.2x 显示宽）
    return this.priority ? 900 : 800;
  }

  aboutToAppear(): void {
    // 播种：组件创建晚于状态写入时（返回列表/翻页回看）从 store 快照恢复
    this.socialState = interactionEventHub.getMomentState(this.moment.moment_id);
    interactionEventHub.on('moment_updated', this.handleMomentStateUpdate);
  }

  aboutToDisappear(): void {
    interactionEventHub.off('moment_updated', this.handleMomentStateUpdate);
  }

  // 实例级箭头函数：绑定当前实例 this，且各卡片实例在 Set 中独立，防止 off 互相误伤
  private handleMomentStateUpdate = (payload: Object): void => {
    const state = payload as MomentSocialState;
    if (state && state.moment_id === this.moment.moment_id) {
      this.socialState = state;
    }
  };

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  @Builder
  private imageFallback() {
    Column() {
      LucideIcon({
        icon: AppIcon.PHOTO,
        iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
        color: this.getPalette().textSecondary
      })
      .opacity(DesignConstants.OPACITY.MUTED)
    }
    .backgroundColor(this.getPalette().surfaceSubtle)
    .justifyContent(FlexAlign.Center)
  }

  private formatCount(count?: number): string {
    const value = count || 0;
    if (value >= 10000) {
      return `${(value / 10000).toFixed(1)}w`;
    }
    if (value >= 1000) {
      return `${(value / 1000).toFixed(1)}k`;
    }
    return value.toString();
  }

  private formatTime(timeStr: string): string {
    // 统一收敛 FormatUtil（跨年分支此前走 toLocaleDateString 输出美式日期）。
    return formatCardTime(timeStr);
  }

  private onLikeClick(moment: MomentItem): void {
    interactionActions.toggleMomentLike(moment.moment_id);
  }

  private onFavoriteClick(moment: MomentItem): void {
    interactionActions.toggleMomentFavorite(moment.moment_id);
  }

  private openMomentDetail(moment: MomentItem): void {
    if (this.onOpenDetail) {
      this.onOpenDetail(moment);
      return;
    }
    const params = new MomentDetailRouteParam();
    params.momentId = moment.moment_id;
    AppRouter.push(PageNames.MOMENT_DETAIL, params);
  }

  private openUserProfile(user: UserInfo | undefined): void {
    const userId = user?.user_id;
    if (!userId) {
      return;
    }
    const params = new ProfileRouteParam();
    params.userId = userId;
    AppRouter.push(PageNames.PROFILE, params);
  }

  // ==================== feedCard 共用：位置/计数/动作文案 ====================

  /** 位置文本：位置名 + 距离（仅在右上徽章出现一次，meta 不再重复） */
  private getOverlayLocationText(): string {
    const location = this.moment.location;
    if (!location || !location.location_name) {
      return '';
    }
    if (location.distance === undefined || location.distance === null) {
      return location.location_name;
    }
    return location.location_name + ' · ' + LocationUtil.formatDistance(location.distance);
  }

  private getOverlayLikeCount(): number {
    return this.getMomentState()?.likes_count ?? sumReactionCounts(this.moment.reactions);
  }

  private getOverlayCommentCount(): number {
    return this.getMomentState()?.comments_count ?? this.moment.comments_count;
  }

  private overlayActionLabel(count: number): string {
    return this.formatCount(count);
  }

  /** Figma 33:38424 首页白卡：作者行 → 方图 → 正文 → 标签/位置 → 动作 */
  @Builder
  private buildFeedCard(): void {
    Column({ space: DesignConstants.SPACING.MD }) {
      Row({ space: DesignConstants.SPACING.SM }) {
        SystemAvatar({
          avatarUrl: this.moment.user?.avatar_url ?? '',
          name: this.moment.user?.nickname ?? '匿名用户',
          avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.XXS,
          shape: 'circle'
        })

        Text(this.moment.user?.nickname ?? '匿名用户')
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
          .fontColor(this.getPalette().textPrimary)
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .layoutWeight(1)

        if (this.moment.images && this.moment.images.length > 1) {
          Text('1/' + this.moment.images.length)
            .fontSize(DesignConstants.FONT.SIZE.XS2)
            .fontColor(this.getPalette().textPrimary)
            .backgroundColor(this.getPalette().surfaceSubtle)
            .borderRadius(DesignConstants.RADIUS.FULL)
            .padding({ left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM, top: DesignConstants.SPACING.HALF, bottom: DesignConstants.SPACING.HALF })
        }
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)

      if (this.moment.images && this.moment.images.length > 0) {
        Stack({ alignContent: Alignment.Center }) {
          // 加载中/失败都有占位，避免白卡出现整块空白
          Column() {
            LucideIcon({
              icon: AppIcon.PHOTO,
              iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
              color: this.getPalette().textSecondary
            })
              .opacity(DesignConstants.OPACITY.MUTED)
          }
          .width('100%')
          .aspectRatio(this.feedImageAspectRatio)
          .justifyContent(FlexAlign.Center)
          .backgroundColor(this.getPalette().surfaceSubtle)

          if (!this.isImageFailed(this.moment.images[0].url)) {
            Image(ImageUrlUtil.optimized(MediaUrlUtil.normalize(this.moment.images[0].url), this.getOptimizedCoverWidth()))
              .width('100%')
              .aspectRatio(this.feedImageAspectRatio)
              .objectFit(ImageFit.Cover)
              .backgroundColor(this.getPalette().surfaceSubtle)
              .alt($r('app.media.foreground'))
              .opacity(this.isImageLoaded(this.moment.images[0].url) || MotionUtil.reduced() ? 1 : 0)
              .animation({
                duration: MotionUtil.reduced() ? 0 : DesignConstants.ANIMATION.DURATION_SHORT,
                curve: DesignConstants.ANIMATION.CURVE_EASE_OUT
              })
              .onComplete(() => this.markImageLoaded(this.moment.images[0].url))
              .onError(() => this.markImageFailed(this.moment.images[0].url))
          }
        }
        .width('100%')
        .aspectRatio(this.feedImageAspectRatio)
        .borderRadius(DesignConstants.RADIUS.MD)
        .clip(true)
      }

      if (this.moment.description) {
        Text(cleanPlainText(this.moment.description))
          .fontSize(DesignConstants.FONT.SIZE.MD)
          .fontColor(this.getPalette().textPrimary)
          .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.MD, DesignConstants.FONT.LINE_RATIO.CARD))
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .maxLines(2)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .width('100%')
      }

      Row({ space: DesignConstants.SPACING.XS }) {
        if (this.moment.tags && this.moment.tags.length > 0) {
          Text('#' + this.moment.tags[0])
            .fontSize(DesignConstants.FONT.SIZE.XS)
            .fontColor(this.getPalette().textSecondary)
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
        }
        if (this.getOverlayLocationText().length > 0) {
          if (this.moment.tags && this.moment.tags.length > 0) {
            Text('·')
              .fontSize(DesignConstants.FONT.SIZE.XS)
              .fontColor(this.getPalette().textSecondary)
          }
          LucideIcon({
            icon: AppIcon.LOCATION,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
            color: this.getPalette().textSecondary
          })
          Text(this.moment.location?.location_name ?? '')
            .fontSize(DesignConstants.FONT.SIZE.XS)
            .fontColor(this.getPalette().textSecondary)
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
            .layoutWeight(1)
        } else {
          Blank()
        }
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)

      Row() {
        Row({ space: DesignConstants.SPACING.SM }) {
          MediaActionButton({
            icon: this.isLikedByMe() ? AppIcon.HEART_FILL : AppIcon.HEART,
            label: this.overlayActionLabel(this.getOverlayLikeCount()),
            active: this.isLikedByMe(),
            activeColor: this.getPalette().error,
            onMedia: false,
            accessibilityLabel: '点赞',
            onPress: () => this.onLikeClick(this.moment)
          })
          MediaActionButton({
            icon: AppIcon.MESSAGE,
            label: this.overlayActionLabel(this.getOverlayCommentCount()),
            active: false,
            onMedia: false,
            accessibilityLabel: '查看评论',
            onPress: () => this.openMomentDetail(this.moment)
          })
        }

        Blank()

        if (this.moment.created_at) {
          Text(formatFeedRelativeTime(this.moment.created_at))
            .fontSize(DesignConstants.FONT.SIZE.XS2)
            .fontColor(this.getPalette().textSecondary)
        }
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)
    }
    .width('100%')
    .padding(DesignConstants.SPACING.LG)
    .backgroundColor(this.getPalette().surfaceIsland)
    .borderRadius(DesignConstants.SHAPE.CARD)
    .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getPalette().borderColor })
    .shadow(this.getPalette().surfaceShadow)
    .onClick(() => this.openMomentDetail(this.moment))
  }

  private getMomentState(): MomentSocialState | undefined {
    return this.socialState;
  }

  // 点赞态由 reactions[].reacted_by_me 推导（响应数据驱动，优先本地最新聚合，回退响应数据）
  private isLikedByMe(): boolean {
    const state = this.getMomentState();
    return isMomentLikedByReactions(state?.reactions ?? this.moment.reactions);
  }

  private async shareMoment(moment: MomentItem): Promise<void> {
    try {
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const content = SystemShareService.buildMomentShareContent(
        moment.description,
        moment.user?.nickname ?? '匿名用户',
        moment.moment_id
      );
      await SystemShareService.getInstance().shareText(context, content);
    } catch (error) {
      // User cancelled or share failed - non-fatal
    }
  }

  /** 双列纯文字卡：由内容撑高（固定 3:4 会把长文/操作行挤出卡片） */
  build() {
    this.buildFeedCard()
  }
}
