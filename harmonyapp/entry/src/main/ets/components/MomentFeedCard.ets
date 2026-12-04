import { MomentItem, MomentImage, UserInfo } from '../core/types/api';
import { interactionActions } from '../core/state/InteractionActions';
import { interactionEventHub, MomentSocialState, isMomentLikedByReactions, sumReactionCounts } from '../core/state/InteractionStateStore';
import { SystemAvatar } from './SystemAvatar';
import { AppIcon } from './SystemIcon';
import { SurfaceIconButton } from './SurfaceIconButton';
import { DesignConstants, lineHeightFor } from '../constants/DesignConstants';
import { MediaUrlUtil } from '../core/utils/MediaUrlUtil';
import { ImageUrlUtil } from '../core/utils/ImageUrlUtil';
import { MotionUtil } from '../core/accessibility/MotionUtil';
import { LocationUtil } from '../core/location/LocationUtil';
import { SystemShareService } from '../core/services/SystemShareService';
import { common } from '@kit.AbilityKit';
import { curves } from '@kit.ArkUI';
import { AppRouter, MomentDetailRouteParam, ProfileRouteParam } from '../core/router/AppRouter';
import { PageNames } from '../constants/AppConstants';
import { SystemCard, CardVariant } from './SystemCard';
import { IntelligentLocationCard } from './IntelligentLocationCard';
import { AppThemeManager } from '../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../core/theme/AppThemeTypes';
import { LucideIcon } from '../components/LucideIcon';
import { formatCardTime, formatFeedRelativeTime, cleanPlainText } from '../core/utils/FormatUtil';
import { CardScrimTop, CardScrimBottom, MediaOverlayBadge, MediaActionButton } from './media/MediaOverlay';

@Reusable
@Component
export struct MomentFeedCard {
  @Prop moment: MomentItem;
  @Prop variant: string = 'default';
  /** overlay 卡宽高比（宽/高）：feed 4:5=0.8；网格/我的瞬间 3:4=0.75 */
  @Prop overlayAspectRatio: number = 0.8;
  @Prop imageMode: string = 'preview';
  @Prop showTags: boolean = false;
  @Prop showLocationCard: boolean = false;
  @Prop showTime: boolean = false;
  @Prop showFavorite: boolean = true;
  @Prop textMaxLines: number = 3;
  @Prop textFontSize: number = DesignConstants.FONT.SIZE.SM;
  /** 紧凑双列 feed 卡（web 移动端首页 2 列）：缩小字号/内距、顶栏不放时间/位置、隐藏收藏/分享 */
  @Prop dense: boolean = false;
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

  // ==================== R2 整卡图片卡（Image-first Card）====================

  private getOverlayCoverUrl(): string {
    const images = this.moment.images;
    if (!images || images.length === 0) {
      return '';
    }
    return ImageUrlUtil.optimized(MediaUrlUtil.normalize(images[0].url), this.getOptimizedCoverWidth());
  }

  private getOverlayImageCount(): number {
    return this.moment.images ? this.moment.images.length : 0;
  }

  /** 推荐理由文案（对齐 web HomeFeedItem recommendationBadge） */
  private getRecommendationLabel(): string {
    switch (this.moment.recommendation) {
      case 'trending':
        return '热门';
      case 'following':
        return '来自关注';
      case 'nearby':
        return '身边动态';
      case 'friend_liked':
        return '好友赞过';
      case 'tag_match':
        return '兴趣推荐';
      default:
        return '';
    }
  }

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

  /** 无图或封面加载失败 → 主题 fallback（主题文字色，不使用白字遮罩） */
  private isOverlayFallback(): boolean {
    const url = this.moment.images && this.moment.images.length > 0 ? this.moment.images[0].url : '';
    return url.length === 0 || this.isImageFailed(url);
  }

  private getOverlayTitleColor(): ResourceColor {
    return this.isOverlayFallback() ? this.getPalette().textPrimary : DesignConstants.COLOR.WHITE;
  }

  private getOverlayMetaColor(): ResourceColor {
    return this.isOverlayFallback() ? this.getPalette().textSecondary : DesignConstants.COLOR.WHITE;
  }

  /** 卡片 meta 字号：dense 双列卡用 10（对齐 web text-xxs），大卡 11 */
  private getMetaFontSize(): number {
    return this.dense ? DesignConstants.FONT.SIZE.XS2 : DesignConstants.FONT.SIZE.XS;
  }

  private getOverlayLikeCount(): number {
    return this.getMomentState()?.likes_count ?? sumReactionCounts(this.moment.reactions);
  }

  private getOverlayCommentCount(): number {
    return this.getMomentState()?.comments_count ?? this.moment.comments_count;
  }

  private isOverlayFavorited(): boolean {
    return this.getMomentState()?.is_favorited ?? this.moment.is_favorited;
  }

  private overlayActionLabel(count: number): string {
    return this.formatCount(count);
  }

  @Builder
  private buildOverlayTop() {
    Row() {
      Row({ space: DesignConstants.SPACING.SM }) {
        Column() {
          SystemAvatar({
            avatarUrl: this.moment.user?.avatar_url ?? '',
            name: this.moment.user?.nickname ?? '',
            avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.XS,
            shape: 'circle'
          })
        }
        .onClick(() => this.openUserProfile(this.moment.user))

        Column({ space: DesignConstants.SPACING.XS }) {
          Row({ space: DesignConstants.SPACING.SM2 }) {
            Text(this.moment.user?.nickname ?? '匿名用户')
              .fontSize(this.dense ? DesignConstants.FONT.SIZE.XS : DesignConstants.FONT.SIZE.MD)
              .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
              .fontColor(this.getOverlayTitleColor())
              .maxLines(1)
              .textOverflow({ overflow: TextOverflow.Ellipsis })
              .flexShrink(1)
              .onClick(() => this.openUserProfile(this.moment.user))

            // 对齐 Android/Figma：双列卡作者行内联「· 地点」，底栏不再重复
            if (this.dense && this.getOverlayLocationText().length > 0) {
              Text('· ' + this.getOverlayLocationText())
                .fontSize(DesignConstants.FONT.SIZE.XS)
                .fontColor(this.getOverlayMetaColor())
                .opacity(this.isOverlayFallback() ? 1 : DesignConstants.OPACITY.SUBTLE)
                .maxLines(1)
                .textOverflow({ overflow: TextOverflow.Ellipsis })
                .flexShrink(1)
            }

            // 对齐 web 移动端 HomeFeedItem：关注/推荐 chip 在 <sm 隐藏；双列卡不显示
            if (!this.dense && this.moment.author_relation?.is_following) {
              MediaOverlayBadge({
                text: '已关注',
                showIcon: false,
                onMedia: !this.isOverlayFallback()
              })
            }

            if (!this.dense && this.getRecommendationLabel().length > 0) {
              MediaOverlayBadge({
                text: this.getRecommendationLabel(),
                showIcon: false,
                onMedia: !this.isOverlayFallback()
              })
            }
          }
          .alignItems(VerticalAlign.Center)

          // 对齐 web：顶部作者行只留昵称，时间/位置移到卡片底部 meta；双列卡不重复时间
          if (!this.dense) {
            Text(this.formatTime(this.moment.created_at))
              .fontSize(DesignConstants.FONT.SIZE.XS)
              .fontColor(this.getOverlayMetaColor())
              .opacity(this.isOverlayFallback() ? 1 : DesignConstants.OPACITY.SUBTLE)
          }
        }
        .alignItems(HorizontalAlign.Start)
        .layoutWeight(1)
      }
      .alignItems(VerticalAlign.Center)
      .layoutWeight(1)

      Row({ space: DesignConstants.SPACING.SM2 }) {
        if (this.getOverlayImageCount() > 1) {
          MediaOverlayBadge({
            icon: AppIcon.IMAGES,
            text: '1/' + this.getOverlayImageCount(),
            onMedia: !this.isOverlayFallback()
          })
        }
        if (!this.dense && this.getOverlayLocationText().length > 0) {
          MediaOverlayBadge({
            icon: AppIcon.LOCATION,
            text: this.getOverlayLocationText(),
            onMedia: !this.isOverlayFallback()
          })
        }
      }
      .alignItems(VerticalAlign.Center)
      .flexShrink(0)
    }
    .width('100%')
    .alignItems(VerticalAlign.Top)
    .padding(this.dense ? DesignConstants.SPACING.MD2 : DesignConstants.SPACING.LG)
  }

  @Builder
  private buildOverlayBottom() {
    Column({ space: DesignConstants.SPACING.SM2 }) {
      // 无图卡正文已在中央文字海报里渲染，底部不再重复标题
      if (!this.isOverlayFallback() && this.moment.description) {
        Text(cleanPlainText(this.moment.description))
          // web 移动端图片卡标题 text-xs 12（sm 起 14）；dense 双列卡按 12 对齐
          .fontSize(this.dense ? DesignConstants.FONT.SIZE.XS : DesignConstants.FONT.SIZE.LG)
          .lineHeight(lineHeightFor(this.dense ? DesignConstants.FONT.SIZE.XS : DesignConstants.FONT.SIZE.LG, DesignConstants.FONT.LINE_RATIO.CARD))
          .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
          .fontColor(this.getOverlayTitleColor())
          .maxLines(2)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .width('100%')
      }

      // 元信息：对齐 web 顺序 #标签 · 地点 · 相对时间；dense 卡用 XS 档
      Row({ space: DesignConstants.SPACING.XS }) {
        if (this.moment.tags && this.moment.tags.length > 0) {
          Text('#' + this.moment.tags[0])
            .fontSize(this.getMetaFontSize())
            .fontColor(this.getOverlayMetaColor())
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
        }
        if (!this.dense && this.getOverlayLocationText().length > 0) {
          if (this.moment.tags && this.moment.tags.length > 0) {
            Text('·')
              .fontSize(this.getMetaFontSize())
              .fontColor(this.getOverlayMetaColor())
          }
          LucideIcon({
            icon: AppIcon.LOCATION,
            iconSize: this.dense ? DesignConstants.FONT.SIZE.XS2 : DesignConstants.COMPONENT.ICON_SIZE_2XS,
            color: this.getOverlayMetaColor()
          })
          Text(this.getOverlayLocationText())
            .fontSize(this.getMetaFontSize())
            .fontColor(this.getOverlayMetaColor())
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
            // 地点可压缩，保证右侧相对时间不被挤出卡片
            .layoutWeight(1)
        }
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)
      .opacity(this.isOverlayFallback() ? 1 : DesignConstants.OPACITY.SUBTLE)

      Row() {
        Row({ space: DesignConstants.SPACING.LG2 }) {
          MediaActionButton({
            // 压图红态：填充形状本身即非颜色线索（Symbol 不支持白描边，登记平台适配）
            icon: this.isLikedByMe() ? AppIcon.HEART_FILL : AppIcon.HEART,
            label: this.overlayActionLabel(this.getOverlayLikeCount()),
            active: this.isLikedByMe(),
            activeColor: this.getPalette().error,
            onMedia: !this.isOverlayFallback(),
            accessibilityLabel: '点赞',
            onPress: () => this.onLikeClick(this.moment)
          })
          MediaActionButton({
            icon: AppIcon.MESSAGE,
            label: this.overlayActionLabel(this.getOverlayCommentCount()),
            onMedia: !this.isOverlayFallback(),
            accessibilityLabel: '评论',
            onPress: () => this.openMomentDetail(this.moment)
          })
          // 首页 feed 极简操作：仅点赞/评论；收藏/分享留在详情与非 dense 网格
          if (!this.dense) {
            MediaActionButton({
              icon: this.isOverlayFavorited() ? AppIcon.BOOKMARK_FILL : AppIcon.BOOKMARK,
              label: '',
              active: this.isOverlayFavorited(),
              activeColor: this.getPalette().accentBackground,
              onMedia: !this.isOverlayFallback(),
              accessibilityLabel: this.isOverlayFavorited() ? '已收藏' : '收藏',
              onPress: () => this.onFavoriteClick(this.moment)
            })
          }
        }
        .alignItems(VerticalAlign.Center)

        Blank()

        // 对齐 Android/Figma：相对时间固定在操作行最右
        if (formatFeedRelativeTime(this.moment.created_at).length > 0) {
          Text(formatFeedRelativeTime(this.moment.created_at))
            .fontSize(this.getMetaFontSize())
            .fontColor(this.getOverlayMetaColor())
            .opacity(this.isOverlayFallback() ? 1 : DesignConstants.OPACITY.SUBTLE)
            .maxLines(1)
        }

        if (!this.dense) {
          MediaActionButton({
            icon: AppIcon.SHARE,
            label: this.moment.shares_count > 0 ? this.formatCount(this.moment.shares_count) : '',
            onMedia: !this.isOverlayFallback(),
            accessibilityLabel: '分享动态',
            onPress: () => this.shareMoment(this.moment)
          })
        }
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)
    }
    .width('100%')
    .alignItems(HorizontalAlign.Start)
    .padding({
      left: this.dense ? DesignConstants.SPACING.SM : DesignConstants.SPACING.LG,
      right: this.dense ? DesignConstants.SPACING.SM : DesignConstants.SPACING.LG,
      bottom: this.dense ? DesignConstants.SPACING.SM : DesignConstants.SPACING.LG
    })
  }

  @Builder
  private buildOverlayCard() {
    Stack({ alignContent: Alignment.TopStart }) {
      // 背景：封面铺满整卡；无图/失败 → 纯色卡面 + 中央文字海报（对齐 web HomeFeedItem）
      if (this.isOverlayFallback()) {
        Column()
          .width('100%')
          .height('100%')
          .backgroundColor(this.getPalette().surfaceBackground)
      } else {
        Column()
          .width('100%')
          .height('100%')
          .backgroundColor(this.getPalette().surfaceSubtle)
        Image(this.getOverlayCoverUrl())
          .width('100%')
          .height('100%')
          .objectFit(ImageFit.Cover)
          .alt($r('app.media.foreground'))
          .opacity(this.isImageLoaded(this.moment.images[0].url) || MotionUtil.reduced() ? 1 : 0)
          .animation({
            duration: MotionUtil.reduced() ? 0 : DesignConstants.ANIMATION.DURATION_SHORT,
            curve: DesignConstants.ANIMATION.CURVE_EASE_OUT
          })
          .onComplete(() => this.markImageLoaded(this.moment.images[0].url))
          .onError(() => this.markImageFailed(this.moment.images[0].url))

        Column() {
          CardScrimTop()
          Blank()
          CardScrimBottom()
        }
        .width('100%')
        .height('100%')
        .hitTestBehavior(HitTestMode.None)
        .accessibilityLevel('no')
      }

      // 信息层：顶部作者行 / 中央文字海报（无图）/ 底部元信息+操作行
      Column() {
        this.buildOverlayTop()
        if (this.isOverlayFallback() && this.moment.description) {
          Column({ space: DesignConstants.SPACING.SM2 }) {
            Text('“')
              .fontSize(DesignConstants.FONT.SIZE.XL)
              .fontColor(this.getPalette().accentBackground)
              .opacity(DesignConstants.OPACITY.WATERMARK)
            Text(cleanPlainText(this.moment.description))
              .fontSize(this.dense ? DesignConstants.FONT.SIZE.MD : DesignConstants.FONT.SIZE.LG_PLUS)
              .lineHeight(lineHeightFor(this.dense ? DesignConstants.FONT.SIZE.MD : DesignConstants.FONT.SIZE.LG_PLUS, DesignConstants.FONT.LINE_RATIO.CARD))
              .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
              .fontColor(this.getPalette().textPrimary)
              .maxLines(this.dense ? 3 : 5)
              .textOverflow({ overflow: TextOverflow.Ellipsis })
              .width('100%')
          }
          .layoutWeight(1)
          .justifyContent(FlexAlign.Center)
          .alignItems(HorizontalAlign.Start)
          .padding({
            left: this.dense ? DesignConstants.SPACING.SM : DesignConstants.SPACING.LG,
            right: this.dense ? DesignConstants.SPACING.SM : DesignConstants.SPACING.LG
          })
        } else {
          Blank()
        }
        this.buildOverlayBottom()
      }
      .width('100%')
      .height('100%')
      .accessibilityGroup(true)
      .accessibilityText(this.moment.user?.nickname ? '查看' + this.moment.user.nickname + '的瞬间详情' : '查看瞬间详情')
    }
    .width('100%')
    .aspectRatio(this.overlayAspectRatio)
    .borderRadius(DesignConstants.SHAPE.CARD)
    .clip(true)
    .backgroundColor(this.getPalette().surfaceSubtle)
    .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getPalette().borderColor })
    .shadow(this.getPalette().surfaceShadow)
    .scale(this.isPressed
      ? { x: DesignConstants.INTERACTION.SCALE_PRESSED_CARD, y: DesignConstants.INTERACTION.SCALE_PRESSED_CARD }
      : { x: 1, y: 1 })
    .animation({ duration: DesignConstants.ANIMATION.DURATION_FAST, curve: DesignConstants.ANIMATION.CURVE_EASE_OUT })
    .onTouch((event: TouchEvent) => {
      if (event.type === TouchType.Down) {
        this.isPressed = true;
      } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
        this.isPressed = false;
      }
    })
    .onClick(() => this.openMomentDetail(this.moment))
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
          .aspectRatio(1)
          .justifyContent(FlexAlign.Center)
          .backgroundColor(this.getPalette().surfaceSubtle)

          if (!this.isImageFailed(this.moment.images[0].url)) {
            Image(ImageUrlUtil.optimized(MediaUrlUtil.normalize(this.moment.images[0].url), this.getOptimizedCoverWidth()))
              .width('100%')
              .aspectRatio(1)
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
        .aspectRatio(1)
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
  @Builder
  private buildDenseTextCard(): void {
    Stack({ alignContent: Alignment.TopStart }) {
      Column() {
        this.buildOverlayTop()
        Column({ space: DesignConstants.SPACING.SM2 }) {
          Text('“')
            .fontSize(DesignConstants.FONT.SIZE.MD)
            .fontColor(this.getPalette().accentBackground)
            .opacity(DesignConstants.OPACITY.WATERMARK)
          Text(cleanPlainText(this.moment.description))
            .fontSize(DesignConstants.FONT.SIZE.MD)
            .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.MD, DesignConstants.FONT.LINE_RATIO.CARD))
            .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
            .fontColor(this.getPalette().textPrimary)
            .maxLines(6)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
            .width('100%')
        }
        .width('100%')
        .justifyContent(FlexAlign.Start)
        .alignItems(HorizontalAlign.Start)
        .padding({
          left: DesignConstants.SPACING.SM,
          right: DesignConstants.SPACING.SM,
          top: DesignConstants.SPACING.SM,
          bottom: DesignConstants.SPACING.SM
        })

        this.buildOverlayBottom()
      }
      .width('100%')
      .accessibilityGroup(true)
      .accessibilityText(this.moment.user?.nickname ? '查看' + this.moment.user.nickname + '的瞬间详情' : '查看瞬间详情')
    }
    .width('100%')
    .constraintSize({ minHeight: 180 })
    .borderRadius(DesignConstants.SHAPE.CARD)
    .clip(true)
    .backgroundColor(this.getPalette().surfaceSubtle)
    .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getPalette().borderColor })
    .shadow(this.getPalette().surfaceShadow)
    .scale(this.isPressed
      ? { x: DesignConstants.INTERACTION.SCALE_PRESSED_CARD, y: DesignConstants.INTERACTION.SCALE_PRESSED_CARD }
      : { x: 1, y: 1 })
    .animation({ duration: DesignConstants.ANIMATION.DURATION_FAST, curve: DesignConstants.ANIMATION.CURVE_EASE_OUT })
    .onTouch((event: TouchEvent) => {
      if (event.type === TouchType.Down) {
        this.isPressed = true;
      } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
        this.isPressed = false;
      }
    })
    .onClick(() => this.openMomentDetail(this.moment))
  }

  build() {
    if (this.variant === 'feedCard') {
      this.buildFeedCard()
    } else if (this.variant === 'postCard') {
      this.buildPostCard()
    } else if (this.variant === 'overlay') {
      if (this.dense && this.isOverlayFallback()) {
        this.buildDenseTextCard()
      } else {
        this.buildOverlayCard()
      }
    } else {
      Column() {
        SystemCard({
          variant: CardVariant.DEFAULT,
          cardPadding: DesignConstants.SPACING.LG,
          cardBorderRadius: DesignConstants.RADIUS.LG,
          cardBorderColor: this.getPalette().borderColor,
          cardBackgroundColor: this.getPalette().surfaceBackground,
          clickable: true
        }) {
          this.cardContent()
        }
      }
      .width('100%')
      .onClick(() => this.openMomentDetail(this.moment))
    }
  }

  @Builder
  private buildPostCard(): void {
    Column() {
      Stack({ alignContent: Alignment.TopStart }) {
        if (this.moment.images && this.moment.images.length > 0) {
          if (this.isImageFailed(this.moment.images[0].url)) {
            Column() {
              this.imageFallback()
            }
            .width('100%')
            .aspectRatio(16 / 9)
            .clip(true)
          } else {
            Image(ImageUrlUtil.optimized(MediaUrlUtil.normalize(this.moment.images[0].url), this.getOptimizedCoverWidth()))
              .width('100%')
              .aspectRatio(16 / 9)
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
        } else {
          Column()
            .width('100%')
            .aspectRatio(16 / 9)
            .backgroundColor(this.getPalette().surfaceSubtle)
        }

        // 标签 chip 锁定图上左上（对齐前端 absolute top-2.5 left-2.5）
        Column() {
          if (this.moment.tags && this.moment.tags.length > 0) {
            Text(this.moment.tags[0])
              .fontSize(DesignConstants.FONT.SIZE.XS2)
              .fontColor(DesignConstants.COLOR.WHITE)
              .backgroundColor(this.getPalette().accentBackground)
              .borderRadius(DesignConstants.RADIUS.FULL)
              .padding({ left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM, top: DesignConstants.SPACING.HALF, bottom: DesignConstants.SPACING.HALF })
          }
        }
        .alignItems(HorizontalAlign.Start)
        .margin({ left: DesignConstants.SPACING.SM2, top: DesignConstants.SPACING.SM2 })
      }
      .width('100%')
      .borderRadius({ topLeft: DesignConstants.RADIUS.LG, topRight: DesignConstants.RADIUS.LG })
      .clip(true)

      // 图下信息 footer（对齐前端 MomentCard footer：作者行/正文/动作栏；
      // 移除原白字覆盖层——深色图上白字可读性差且与前端结构漂移，Gemini 审查项）
      Row({ space: DesignConstants.SPACING.SM2 }) {
        SystemAvatar({
          avatarUrl: this.moment.user?.avatar_url ?? '',
          name: this.moment.user?.nickname ?? '',
          avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL,
          shape: 'circle'
        })

        Text(this.moment.user?.nickname ?? '')
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
          .fontColor(this.getPalette().textPrimary)
          .layoutWeight(1)
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })

        if (this.moment.location?.location_name) {
          Row({ space: DesignConstants.SPACING.HALF }) {
            LucideIcon({
                icon: AppIcon.LOCATION,
                iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
                color: this.getPalette().textSecondary
              })
            Text(this.moment.location.location_name)
              .fontSize(DesignConstants.FONT.SIZE.XS2)
              .fontColor(this.getPalette().textSecondary)
              .maxLines(1)
              .textOverflow({ overflow: TextOverflow.Ellipsis })
          }
          .alignItems(VerticalAlign.Center)
        }
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)
      .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG, top: DesignConstants.SPACING.MD })

      if (this.moment.description) {
        Text(cleanPlainText(this.moment.description))
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .fontColor(this.getPalette().textSecondary)
          .maxLines(2)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          // 动态正文对齐前端 --leading-copy(1.75)：绝对档 SM(20)/12=1.67 偏紧
          .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.SM, DesignConstants.FONT.LINE_RATIO.COPY))
          .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG, top: DesignConstants.SPACING.MD, bottom: DesignConstants.SPACING.XS })
          .width('100%')
      }

      Row() {
          Row({ space: DesignConstants.SPACING.MD }) {
            Row({ space: DesignConstants.SPACING.XS }) {
              LucideIcon({
                  icon: this.isLikedByMe() ? AppIcon.HEART_FILL : AppIcon.HEART,
                  iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
                  color: this.isLikedByMe() ? this.getPalette().accentBackground : this.getPalette().textSecondary
                })
              .padding(DesignConstants.SPACING.MD3)
              // 按压反馈 + 点赞色过渡（对齐前端动作条颜色变化语义）
              .scale(this.pressedActionKey === 'like' ?
                { x: DesignConstants.INTERACTION.SCALE_PRESSED_ICON, y: DesignConstants.INTERACTION.SCALE_PRESSED_ICON } :
                { x: 1, y: 1 })
              .animation({ curve: curves.springMotion(
                DesignConstants.INTERACTION.SPRING_RESPONSE_PRESS,
                DesignConstants.INTERACTION.SPRING_DAMPING_PRESS
              ) })
              .onTouch((event: TouchEvent) => {
                if (event.type === TouchType.Down) {
                  this.pressedActionKey = 'like';
                } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
                  this.pressedActionKey = '';
                }
              })
              .onClick(() => this.onLikeClick(this.moment))
              Text(this.formatCount(this.getMomentState()?.likes_count ?? sumReactionCounts(this.moment.reactions)))
                .fontSize(DesignConstants.FONT.SIZE.XS)
                .fontColor(this.getPalette().textSecondary)
            }

            Row({ space: DesignConstants.SPACING.XS }) {
              LucideIcon({
                  icon: AppIcon.MESSAGE,
                  iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
                  color: this.getPalette().textSecondary
                })
              .padding(DesignConstants.SPACING.MD3)
              .scale(this.pressedActionKey === 'comment' ?
                { x: DesignConstants.INTERACTION.SCALE_PRESSED_ICON, y: DesignConstants.INTERACTION.SCALE_PRESSED_ICON } :
                { x: 1, y: 1 })
              .animation({ curve: curves.springMotion(
                DesignConstants.INTERACTION.SPRING_RESPONSE_PRESS,
                DesignConstants.INTERACTION.SPRING_DAMPING_PRESS
              ) })
              .onTouch((event: TouchEvent) => {
                if (event.type === TouchType.Down) {
                  this.pressedActionKey = 'comment';
                } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
                  this.pressedActionKey = '';
                }
              })
              .onClick(() => this.openMomentDetail(this.moment))
              Text(this.formatCount(this.getMomentState()?.comments_count ?? this.moment.comments_count))
                .fontSize(DesignConstants.FONT.SIZE.XS)
                .fontColor(this.getPalette().textSecondary)
            }
          }

          Row({ space: DesignConstants.SPACING.MD }) {
            LucideIcon({
                icon: this.getMomentState()?.is_favorited ?? this.moment.is_favorited ? AppIcon.BOOKMARK_FILL : AppIcon.BOOKMARK,
                iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
                color: this.getMomentState()?.is_favorited ?? this.moment.is_favorited ? this.getPalette().accentBackground : this.getPalette().textSecondary
              })
            .padding(DesignConstants.SPACING.MD3)
            // 按压反馈 + 收藏色过渡（对齐前端动作条颜色变化语义）
            .scale(this.pressedActionKey === 'favorite' ?
              { x: DesignConstants.INTERACTION.SCALE_PRESSED_ICON, y: DesignConstants.INTERACTION.SCALE_PRESSED_ICON } :
              { x: 1, y: 1 })
            .animation({ curve: curves.springMotion(
              DesignConstants.INTERACTION.SPRING_RESPONSE_PRESS,
              DesignConstants.INTERACTION.SPRING_DAMPING_PRESS
            ) })
            .onTouch((event: TouchEvent) => {
              if (event.type === TouchType.Down) {
                this.pressedActionKey = 'favorite';
              } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
                this.pressedActionKey = '';
              }
            })
            .onClick(() => this.onFavoriteClick(this.moment))

            LucideIcon({
                icon: AppIcon.SHARE,
                iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
                color: this.getPalette().textSecondary
              })
            .padding(DesignConstants.SPACING.MD3)
            .scale(this.pressedActionKey === 'share' ?
              { x: DesignConstants.INTERACTION.SCALE_PRESSED_ICON, y: DesignConstants.INTERACTION.SCALE_PRESSED_ICON } :
              { x: 1, y: 1 })
            .animation({ curve: curves.springMotion(
              DesignConstants.INTERACTION.SPRING_RESPONSE_PRESS,
              DesignConstants.INTERACTION.SPRING_DAMPING_PRESS
            ) })
            .onTouch((event: TouchEvent) => {
              if (event.type === TouchType.Down) {
                this.pressedActionKey = 'share';
              } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
                this.pressedActionKey = '';
              }
            })
            .onClick(() => this.shareMoment(this.moment))
          }
      }
      .width('100%')
      .justifyContent(FlexAlign.SpaceBetween)
      // 三面 16px 统一（Gemini delta ①：卡片左/右/下保护性留白，动作栏不贴边）
      .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG, top: DesignConstants.SPACING.XS, bottom: DesignConstants.SPACING.LG })
    }
    .width('100%')
    .borderRadius(DesignConstants.RADIUS.LG)
    .backgroundColor(this.getPalette().surfaceBackground)
    .shadow(this.getPalette().surfaceShadow)
    .scale(this.isPressed
      ? { x: DesignConstants.INTERACTION.SCALE_PRESSED_CARD, y: DesignConstants.INTERACTION.SCALE_PRESSED_CARD }
      : { x: 1, y: 1 })
    .animation({ duration: DesignConstants.ANIMATION.DURATION_FAST, curve: DesignConstants.ANIMATION.CURVE_EASE_OUT })
    .onTouch((event: TouchEvent) => {
      if (event.type === TouchType.Down) {
        this.isPressed = true;
      } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
        this.isPressed = false;
      }
    })
    .onClick(() => this.openMomentDetail(this.moment))
  }

  @Builder
  private cardContent(): void {
    Column({ space: DesignConstants.SPACING.MD }) {
      // Header
      this.headerSection()

      // Content
      this.textSection()

      // Images
      this.imageSection()

      // Tags
      this.tagsSection()

      // Location card
      this.locationSection()

      // Action bar
      this.actionBar()
    }
  }

  @Builder
  private headerSection(): void {
    Row({ space: DesignConstants.SPACING.SM }) {
      SystemAvatar({
        avatarUrl: this.moment.user?.avatar_url ?? '',
        name: this.moment.user?.nickname ?? '',
        avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.SMALL,
        shape: 'circle'
      })
        .onClick(() => this.openUserProfile(this.moment.user))

      Column({ space: DesignConstants.SPACING.HALF }) {
        Text(this.moment.user?.nickname ?? '匿名用户')
          .fontSize(DesignConstants.FONT.SIZE.MD)
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .fontColor(this.getPalette().textPrimary)

        // meta：时间 · 距离（对齐前端 moment-card__meta）
        Row({ space: DesignConstants.SPACING.XS }) {
          if (this.showTime && this.moment.created_at) {
            Text(this.formatTime(this.moment.created_at))
              .fontSize(DesignConstants.FONT.SIZE.SM)
              .fontColor(this.getPalette().textSecondary)
          }
          if (this.moment.location?.distance !== undefined && this.moment.location?.distance !== null) {
            if (this.showTime && this.moment.created_at) {
              Text('·')
                .fontSize(DesignConstants.FONT.SIZE.SM)
                .fontColor(this.getPalette().textSecondary)
            }
            Text(LocationUtil.formatDistance(this.moment.location.distance))
              .fontSize(DesignConstants.FONT.SIZE.SM)
              .fontColor(this.getPalette().textSecondary)
          }
        }
      }
      .layoutWeight(1)

      // location pill（对齐前端 moment-card__location：品牌色胶囊 + MapPin + 地名）
      if (this.moment.location?.location_name) {
        Row({ space: DesignConstants.SPACING.THREE }) {
          LucideIcon({
              icon: AppIcon.LOCATION,
              iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
              color: this.getPalette().accentBackground
            })
          Text(this.moment.location.location_name)
            .fontSize(DesignConstants.FONT.SIZE.XS)
            .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
            .fontColor(this.getPalette().textAccentOnSoft)
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
            .constraintSize({ maxWidth: MomentFeedCard.LOCATION_MAX_WIDTH })
        }
        .padding({ left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM, top: DesignConstants.SPACING.XS, bottom: DesignConstants.SPACING.XS })
        .borderRadius(DesignConstants.RADIUS.FULL)
        .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getPalette().borderColor })
        .backgroundColor(this.getPalette().accentMuted)
        .alignItems(VerticalAlign.Center)
      }
    }
  }

  @Builder
  private textSection(): void {
    if (this.textMaxLines === 0) {
      Text(cleanPlainText(this.moment.description))
        .fontSize(this.textFontSize)
        .fontColor(this.getPalette().textPrimary)
        .lineHeight(DesignConstants.FONT.LINE_HEIGHT.XS)
    } else {
      Text(cleanPlainText(this.moment.description))
        .fontSize(this.textFontSize)
        .fontColor(this.getPalette().textPrimary)
        .lineHeight(DesignConstants.FONT.LINE_HEIGHT.XS)
        .maxLines(this.textMaxLines)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
    }
  }

  @Builder
  private imageSection(): void {
    if (this.moment.images && this.moment.images.length > 0) {
      if (this.imageMode === 'grid') {
        this.imageGrid()
      } else {
        this.imagePreview()
      }
    }
  }

  @Builder
  private imageGrid(): void {
    Scroll() {
      Row({ space: DesignConstants.SPACING.SM }) {
        ForEach((this.moment.images ?? []).slice(0, 4), (img: MomentImage, imgIndex: number) => {
          if (this.isImageFailed(img.url)) {
            Column() {
              this.imageFallback()
            }
            .width(DesignConstants.COMPONENT.AVATAR_SIZE.LARGE)
            .height(DesignConstants.COMPONENT.AVATAR_SIZE.LARGE)
            .borderRadius(DesignConstants.RADIUS.MD)
            .clip(true)
            .accessibilityText(`图片 ${imgIndex + 1}，共 ${(this.moment.images ?? []).length} 张`)
          } else {
            Image(ImageUrlUtil.optimized(MediaUrlUtil.normalize(img.url), 240))
              .width(DesignConstants.COMPONENT.AVATAR_SIZE.LARGE)
              .height(DesignConstants.COMPONENT.AVATAR_SIZE.LARGE)
              .objectFit(ImageFit.Cover)
              .borderRadius(DesignConstants.RADIUS.MD)
              .backgroundColor(this.getPalette().surfaceSubtle)
              .alt($r('app.media.foreground'))
              .opacity(this.isImageLoaded(img.url) || MotionUtil.reduced() ? 1 : 0)
              .animation({
                duration: MotionUtil.reduced() ? 0 : DesignConstants.ANIMATION.DURATION_SHORT,
                curve: DesignConstants.ANIMATION.CURVE_EASE_OUT
              })
              .onComplete(() => this.markImageLoaded(img.url))
              .onError(() => this.markImageFailed(img.url))
              .accessibilityText(`图片 ${imgIndex + 1}，共 ${(this.moment.images ?? []).length} 张`)
              .geometryTransition('moment_img_' + this.moment.moment_id + '_' + imgIndex)
              .onClick(() => {
                if (this.onImagePreview) {
                  const urls = (this.moment.images ?? []).map((m: MomentImage) => m.url);
                  this.onImagePreview!(this.moment.moment_id, urls, imgIndex);
                } else {
                  this.openMomentDetail(this.moment);
                }
              })
          }
        }, (img: MomentImage) => img.url)

        if ((this.moment.images ?? []).length > 4) {
          Text(`+${(this.moment.images ?? []).length - 4}`)
            .width(DesignConstants.COMPONENT.AVATAR_SIZE.LARGE)
            .height(DesignConstants.COMPONENT.AVATAR_SIZE.LARGE)
            .textAlign(TextAlign.Center)
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .fontColor(this.getPalette().textSecondary)
            .borderRadius(DesignConstants.RADIUS.MD)
            .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getPalette().borderColor })
            .onClick(() => this.openMomentDetail(this.moment))
        }
      }
    }
    .scrollable(ScrollDirection.Horizontal)
    .scrollBar(BarState.Off)
    .width('100%')
  }

  @Builder
  private imagePreview(): void {
    if (this.moment.images && this.moment.images.length > 0) {
      Stack({ alignContent: Alignment.BottomEnd }) {
        if (this.isImageFailed(this.moment.images[0].url)) {
          Column() {
            this.imageFallback()
          }
          .width('100%')
          .aspectRatio(1.6)
          .borderRadius(DesignConstants.SHAPE.CARD)
          .clip(true)
          .accessibilityText('动态图片')
        } else {
          Image(ImageUrlUtil.optimized(MediaUrlUtil.normalize(this.moment.images[0].url), this.getOptimizedCoverWidth()))
            .width('100%')
            .aspectRatio(1.6)
            .objectFit(ImageFit.Cover)
            .borderRadius(DesignConstants.SHAPE.CARD)
            .backgroundColor(this.getPalette().surfaceSubtle)
            .alt($r('app.media.foreground'))
            .opacity(this.isImageLoaded(this.moment.images[0].url) || MotionUtil.reduced() ? 1 : 0)
            .animation({
              duration: MotionUtil.reduced() ? 0 : DesignConstants.ANIMATION.DURATION_SHORT,
              curve: DesignConstants.ANIMATION.CURVE_EASE_OUT
            })
            .onComplete(() => this.markImageLoaded(this.moment.images[0].url))
            .onError(() => this.markImageFailed(this.moment.images[0].url))
            .accessibilityText('动态图片')
        }

        if (this.moment.images.length > 1) {
          Text(`+${this.moment.images.length - 1}`)
            .fontSize(DesignConstants.FONT.SIZE.XS)
            .fontWeight(DesignConstants.FONT.WEIGHT.BOLD)
            .fontColor(DesignConstants.COLOR.WHITE)
            .padding({ left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM, top: DesignConstants.SPACING.XS, bottom: DesignConstants.SPACING.XS })
            .borderRadius(DesignConstants.RADIUS.FULL)
            .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: DesignConstants.COLOR.IMAGE_BADGE_BORDER })
            .backgroundColor(DesignConstants.COLOR.IMAGE_BADGE_BG)
            .margin({ right: DesignConstants.SPACING.MD, bottom: DesignConstants.SPACING.MD })
        }
      }
      .width('100%')
      .onClick(() => {
        // 宿主页提供预览回调时直达全屏预览（与 grid 模式一致），否则进详情
        if (this.onImagePreview) {
          const urls = this.moment.images!.map((m: MomentImage) => m.url);
          this.onImagePreview!(this.moment.moment_id, urls, 0);
        } else {
          this.openMomentDetail(this.moment);
        }
      })
    }
  }

  @Builder
  private tagsSection(): void {
    if (this.showTags && this.moment.tags && this.moment.tags.length > 0) {
      Flex({ wrap: FlexWrap.Wrap }) {
        ForEach(this.moment.tags, (tag: string) => {
          Text(`#${tag}`)
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .fontColor(this.getPalette().accentBackground)
            .backgroundColor(this.getPalette().surfaceSubtle)
            .borderRadius(DesignConstants.SHAPE.CHIP)
            .padding({
              left: DesignConstants.SPACING.SM,
              right: DesignConstants.SPACING.SM,
              top: DesignConstants.SPACING.XS,
              bottom: DesignConstants.SPACING.XS
            })
            .margin({ right: DesignConstants.SPACING.XS, bottom: DesignConstants.SPACING.XS })
        }, (tag: string) => tag)
      }
    }
  }

  @Builder
  private locationSection(): void {
    if (this.showLocationCard && this.moment.location) {
      IntelligentLocationCard({
        locationName: this.moment.location.location_name,
        distance: this.moment.location.distance ?? -1
      })
    }
  }

  @Builder
  private actionBar(): void {
    // 内容动作钮统一走 SurfaceIconButton neutral（36 钮 + 44 命中区 + a11y）；
    // 动作钮语义为图标+计数并排，底色保持透明（对齐旧 IconButton 透明底用法）。
    Row() {
      Row({ space: DesignConstants.SPACING.LG2 }) {
        Row({ space: DesignConstants.SPACING.XS }) {
          SurfaceIconButton({
            icon: this.isLikedByMe() ? AppIcon.HEART_FILL : AppIcon.HEART,
            kind: 'neutral',
            iconColor: this.isLikedByMe()
              ? this.getPalette().accentBackground
              : this.getPalette().textSecondary,
            accessibilityLabel: this.isLikedByMe() ? '取消点赞' : '点赞',
            onPress: () => this.onLikeClick(this.moment)
          })
          Text(this.formatCount(this.getMomentState()?.likes_count ?? sumReactionCounts(this.moment.reactions)))
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .fontColor(this.getPalette().textSecondary)
        }

        Row({ space: DesignConstants.SPACING.XS }) {
          SurfaceIconButton({
            icon: AppIcon.MESSAGE,
            kind: 'neutral',
            iconColor: this.getPalette().textSecondary,
            accessibilityLabel: '查看评论',
            onPress: () => this.openMomentDetail(this.moment)
          })
          Text(this.formatCount(this.getMomentState()?.comments_count ?? this.moment.comments_count))
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .fontColor(this.getPalette().textSecondary)
        }
      }

      Blank()

      Row({ space: DesignConstants.SPACING.MD }) {
        SurfaceIconButton({
          icon: this.getMomentState()?.is_favorited ?? this.moment.is_favorited ? AppIcon.BOOKMARK_FILL : AppIcon.BOOKMARK,
          kind: 'neutral',
          iconColor: this.getMomentState()?.is_favorited ?? this.moment.is_favorited
            ? this.getPalette().accentBackground
            : this.getPalette().textSecondary,
          accessibilityLabel: this.getMomentState()?.is_favorited ?? this.moment.is_favorited ? '取消收藏' : '收藏',
          onPress: () => this.onFavoriteClick(this.moment)
        })
        SurfaceIconButton({
          icon: AppIcon.SHARE,
          kind: 'neutral',
          iconColor: this.getPalette().textSecondary,
          accessibilityLabel: '分享动态',
          onPress: () => this.shareMoment(this.moment)
        })
      }
    }
    .width('100%')
  }
}
