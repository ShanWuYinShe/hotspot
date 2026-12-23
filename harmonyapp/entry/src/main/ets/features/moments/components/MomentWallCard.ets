import { MomentItem } from '../../../core/types/api';
import { interactionActions } from '../../../core/state/InteractionActions';
import {
  interactionEventHub,
  MomentSocialState,
  isMomentLikedByReactions,
  sumReactionCounts
} from '../../../core/state/InteractionStateStore';
import { AppRouter, MomentDetailRouteParam, ProfileRouteParam } from '../../../core/router/AppRouter';
import { PageNames } from '../../../constants/AppConstants';
import { DesignConstants, lineHeightFor, textLineHeight } from '../../../constants/DesignConstants';
import { AppIcon } from '../../../components/SystemIcon';
import { NearbyImageCard } from '../../../components/NearbyImageCard';
import { formatCardTime, cleanPlainText } from '../../../core/utils/FormatUtil';
import { SystemAvatar } from '../../../components/SystemAvatar';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';
import { MotionUtil } from '../../../core/accessibility/MotionUtil';
import { LucideIcon } from '../../../components/LucideIcon';

/**
 * 附近瞬间墙卡（对齐设计稿「附近瞬间」87:3995 与前端 nearby/moments 的 MomentCard）：
 * - 图片卡：封面铺满 8:9 卡面，底部遮罩上压 2 行正文 + 作者行 + 点赞 / 评论
 * - 文字卡：标签 / 日期胶囊 → 引号 + 正文 → 作者行 + 点赞 / 评论，按内容自适应高度（瀑布流）
 * - 日期胶囊：图上深色反白，文字卡浅色
 * 点赞走 InteractionActions 乐观更新；计数为 0 时显示「赞 / 评论」占位文案（与前端 ImageCardActions 同口径）。
 * Builder 一律直接读 this 上的状态（不经按值参数传递），复用实例与状态变化时才能正确刷新。
 */
@Reusable
@Component
export struct MomentWallCard {
  @Prop moment: MomentItem;
  /** 卡片宽高比（宽/高）：默认 8:9（设计稿双列卡 173×195） */
  @Prop cardAspectRatio: number = 8 / 9;
  /** 卡宽（vp）：由所在瀑布流页面按列数均分后显式下发；0 = 未下发（首帧），根节点退回 100% */
  @Prop cardWidth: number = 0;
  /** 首屏前几张封面高清档 */
  @Prop priority: boolean = false;
  onOpenDetail?: (moment: MomentItem) => void;
  // 仅持有本卡社交态：事件总线按 moment_id 定向更新，任意卡片点赞不会让全部墙卡重算
  @State private socialState: MomentSocialState | undefined = undefined;
  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;
  @State private likePopped: boolean = false;
  /** 当前是否「图上有内容」（false = 文字卡或图片失败回退，文字改用主题色） */
  @State private mediaActive: boolean = false;

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  private getMomentState(): MomentSocialState | undefined {
    return this.socialState;
  }

  aboutToAppear(): void {
    this.mediaActive = this.getCoverUrl().length > 0;
    this.socialState = interactionEventHub.getMomentState(this.moment.moment_id);
    interactionEventHub.on('moment_updated', this.handleMomentStateUpdate);
  }

  /** 复用实例承载另一条瞬间：重置图面状态并按新 moment_id 重新取社交态快照 */
  aboutToReuse(_params: Record<string, Object | undefined | null>): void {
    this.mediaActive = this.getCoverUrl().length > 0;
    this.likePopped = false;
    this.socialState = interactionEventHub.getMomentState(this.moment.moment_id);
  }

  aboutToDisappear(): void {
    interactionEventHub.off('moment_updated', this.handleMomentStateUpdate);
  }

  private handleMomentStateUpdate = (payload: Object): void => {
    const state = payload as MomentSocialState;
    if (state && state.moment_id === this.moment.moment_id) {
      this.socialState = state;
    }
  };

  private isLikedByMe(): boolean {
    const state = this.getMomentState();
    return isMomentLikedByReactions(state?.reactions ?? this.moment.reactions);
  }

  private getLikeCount(): number {
    const state = this.getMomentState();
    return state?.likes_count ?? sumReactionCounts(this.moment.reactions);
  }

  private getCommentCount(): number {
    const state = this.getMomentState();
    return state?.comments_count ?? this.moment.comments_count ?? 0;
  }

  /** 计数为 0 时用占位文案代替 0（前端 ImageCardActions.placeholderLabels 同口径） */
  private countLabel(count: number, placeholder: string): string {
    return count > 0 ? count.toString() : placeholder;
  }

  private getPrimaryTag(): string {
    const tags = this.moment.tags ?? [];
    return tags.length > 0 ? tags[0] : '';
  }

  private getDateLabel(): string {
    return formatCardTime(this.moment.created_at);
  }

  private getCoverUrl(): string {
    const images = this.moment.images ?? [];
    return images.length > 0 ? (images[0].url ?? '') : '';
  }

  private getNickname(): string {
    return this.moment.user?.nickname || '匿名用户';
  }

  private openDetail(): void {
    if (this.onOpenDetail) {
      this.onOpenDetail(this.moment);
      return;
    }
    const params = new MomentDetailRouteParam();
    params.momentId = this.moment.moment_id;
    AppRouter.push(PageNames.MOMENT_DETAIL, params);
  }

  private openUserProfile(): void {
    const userId = this.moment.user?.user_id;
    if (!userId) {
      return;
    }
    const params = new ProfileRouteParam();
    params.userId = userId;
    AppRouter.push(PageNames.PROFILE, params);
  }

  private onLikeClick(): void {
    // 状态 pop 仅在激活方向播；reduced-motion 直接终态
    if (!this.isLikedByMe()) {
      MotionUtil.statePop(this.getUIContext(),
        () => { this.likePopped = true; },
        () => { this.likePopped = false; });
    }
    interactionActions.toggleMomentLike(this.moment.moment_id);
  }

  /** 元信息胶囊（标签 / 日期）：10 medium，全圆角 */
  @Builder
  private buildTagPill() {
    Text(this.getPrimaryTag())
      .fontSize(DesignConstants.FONT.SIZE.XS2)
      .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
      .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))
      .fontColor(this.getPalette().textSecondary)
      .maxLines(1)
      .padding({ left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM, top: DesignConstants.SPACING.THREE, bottom: DesignConstants.SPACING.THREE })
      .backgroundColor(this.getPalette().surfaceSubtle)
      .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getPalette().borderColor })
      .borderRadius(DesignConstants.RADIUS.FULL)
  }

  /** 日期胶囊：图上为深色遮罩反白，文字卡为浅色
   *  C84 双轨口径：压图态 = 20 高（COMPONENT.MEDIA_BADGE_HEIGHT，对齐 Web .media-badge 20px ↔
   *  Android MediaBadge 20dp，画布压图日期/分类胶囊实测 20 高）；描边态 = 21 高
   *  （COMPONENT.OUTLINE_CHIP_HEIGHT = 3 + 15 行高 + 3，对齐 Figma 描边日期/分类胶囊实测 21 高）。
   *  此前两种形态共用同一套 3/3 padding → 压图态也是 21 高（离群），本轮按状态拆档。 */
  @Builder
  private buildDatePill() {
    Row({ space: 0 }) {
      Text(this.getDateLabel())
        .fontSize(DesignConstants.FONT.SIZE.XS2)
        .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))
        .fontColor(this.mediaActive ? DesignConstants.COLOR.WHITE : this.getPalette().textSecondary)
        .maxLines(1)
    }
    .height(this.mediaActive ? DesignConstants.COMPONENT.MEDIA_BADGE_HEIGHT : DesignConstants.COMPONENT.OUTLINE_CHIP_HEIGHT)
    .padding({ left: DesignConstants.SPACING.LG, right: DesignConstants.SPACING.LG })
    .alignItems(VerticalAlign.Center)
    .backgroundColor(this.mediaActive ? DesignConstants.COLOR.MEDIA_SCRIM_STRONG : this.getPalette().surfaceSubtle)
    .border(this.mediaActive ? { width: 0 } : { width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getPalette().borderColor })
    .borderRadius(DesignConstants.RADIUS.FULL)
    .hitTestBehavior(HitTestMode.None)
    .accessibilityLevel('no')
  }

  /** 点赞钮：图标 16 + 计数 11 medium；视觉高 20，命中区纵向外扩到 44 */
  @Builder
  private buildLikeChip() {
    Row({ space: DesignConstants.SPACING.HALF }) {
      LucideIcon({
        icon: this.isLikedByMe() ? AppIcon.HEART_FILL : AppIcon.HEART,
        iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
        // 压图态点赞红填充；回退 / 文字卡用 danger 色，文字保持中性色
        color: this.isLikedByMe()
          ? this.getPalette().error
          : (this.mediaActive ? DesignConstants.COLOR.WHITE : this.getPalette().textSecondary)
      })
        .scale({ x: MotionUtil.popScale(this.likePopped), y: MotionUtil.popScale(this.likePopped) })
      Text(this.countLabel(this.getLikeCount(), '赞'))
        .fontSize(DesignConstants.FONT.SIZE.XS)
        .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
        .fontColor(this.mediaActive ? DesignConstants.COLOR.WHITE : this.getPalette().textSecondary)
        .scale({ x: MotionUtil.popScale(this.likePopped), y: MotionUtil.popScale(this.likePopped) })
    }
    .height(DesignConstants.LAYOUT.UNREAD_BADGE_SIZE)
    .alignItems(VerticalAlign.Center)
    .flexShrink(0)
    .id(`${NearbyImageCard.CHILD_CONTROL_PREFIX}like-${this.moment.moment_id}`)
    .responseRegion({
      x: 0,
      y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.LAYOUT.UNREAD_BADGE_SIZE) / 2,
      width: '100%',
      height: DesignConstants.LAYOUT.MIN_HIT_TARGET
    })
    .accessibilityText(this.isLikedByMe() ? '取消点赞' : '点赞')
    .onClick(() => this.onLikeClick())
  }

  @Builder
  private buildCommentChip() {
    Row({ space: DesignConstants.SPACING.HALF }) {
      LucideIcon({
        icon: AppIcon.MESSAGE,
        iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
        color: this.mediaActive ? DesignConstants.COLOR.WHITE : this.getPalette().textSecondary
      })
      Text(this.countLabel(this.getCommentCount(), '评论'))
        .fontSize(DesignConstants.FONT.SIZE.XS)
        .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
        .fontColor(this.mediaActive ? DesignConstants.COLOR.WHITE : this.getPalette().textSecondary)
    }
    .height(DesignConstants.LAYOUT.UNREAD_BADGE_SIZE)
    .alignItems(VerticalAlign.Center)
    .flexShrink(0)
    .margin({ left: DesignConstants.SPACING.SM })
    .id(`${NearbyImageCard.CHILD_CONTROL_PREFIX}comment-${this.moment.moment_id}`)
    .responseRegion({
      x: 0,
      y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.LAYOUT.UNREAD_BADGE_SIZE) / 2,
      width: '100%',
      height: DesignConstants.LAYOUT.MIN_HIT_TARGET
    })
    .accessibilityText('查看评论')
    .onClick(() => this.openDetail())
  }

  /** 作者行（头像 + 昵称，点击进主页）与点赞 / 评论同行 */
  @Builder
  private buildFooterRow() {
    Row() {
      Row({ space: DesignConstants.SPACING.XS }) {
        SystemAvatar({
          decorative: true,
          avatarUrl: this.moment.user?.avatar_url ?? '',
          name: this.getNickname(),
          avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.XXS,
          shape: 'circle'
        })
        Text(this.getNickname())
          .fontSize(DesignConstants.FONT.SIZE.XS)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .fontColor(this.mediaActive ? DesignConstants.COLOR.WHITE : this.getPalette().textPrimary)
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .flexShrink(1)
      }
      .layoutWeight(1)
      .alignItems(VerticalAlign.Center)
      .id(`${NearbyImageCard.CHILD_CONTROL_PREFIX}author-${this.moment.moment_id}`)
      .responseRegion({
        x: 0,
        y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.COMPONENT.AVATAR_SIZE.XXS) / 2,
        width: '100%',
        height: DesignConstants.LAYOUT.MIN_HIT_TARGET
      })
      .accessibilityText(`查看${this.getNickname()}的主页`)
      .onClick(() => this.openUserProfile())

      this.buildLikeChip()
      this.buildCommentChip()
    }
    .width('100%')
    .alignItems(VerticalAlign.Center)
  }

  /** 文字卡（无封面）：标签 / 日期胶囊 → 引号 + 正文 → 作者与操作行 */
  @Builder
  private buildTextCard() {
    Column() {
      Row() {
        if (this.getPrimaryTag().length > 0) {
          this.buildTagPill()
        }
        Blank()
        if (this.getDateLabel().length > 0) {
          this.buildDatePill()
        }
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)

      Column({ space: DesignConstants.SPACING.SM2 }) {
        LucideIcon({
          icon: AppIcon.QUOTE,
          iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
          color: this.getPalette().accentBackground
        })
        Text(cleanPlainText(this.moment.description) || '（无描述）')
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.SM, DesignConstants.FONT.LINE_RATIO.CARD))
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .fontColor(this.getPalette().textPrimary)
          .maxLines(3)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .width('100%')
      }
      .width('100%')
      .alignItems(HorizontalAlign.Start)
      .margin({ top: DesignConstants.SPACING.LG })

      Column() {
        this.buildFooterRow()
      }
      .width('100%')
      .margin({ top: DesignConstants.SPACING.MD })
    }
    .width('100%')
    .alignItems(HorizontalAlign.Start)
    .padding(DesignConstants.SPACING.MD)
    // 文字卡按内容自适应高度（固定 8:9 会让长文与作者行互相叠压，端上实测）
    .constraintSize({ minHeight: DesignConstants.COMPONENT.SKELETON_CARD_HEIGHT })
    .backgroundColor(this.getPalette().surfaceIsland)
    .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getPalette().borderColor })
    .borderRadius(DesignConstants.SHAPE.CARD)
    .shadow(this.getPalette().surfaceShadow)
    .clip(true)
    .accessibilityGroup(true)
    .accessibilityText(`查看${this.getNickname()}的瞬间详情`)
    .onClick(() => this.openDetail())
  }

  build() {
    // 根宽由 cardWidth 显式给定：瀑布流 FlowItem 子节点写 width('100%') 以整条瀑布流为基准
    // （端上实测 980 > 列宽 471，左右两列互相压叠），不设宽度又退成按内容自适应
    Stack() {
      if (this.getCoverUrl().length === 0) {
        this.buildTextCard()
      } else {
        Stack({ alignContent: Alignment.TopEnd }) {
          NearbyImageCard({
            imageUrl: this.getCoverUrl(),
            priority: this.priority,
            imageAlt: this.moment.description || '瞬间图片',
            cardAspectRatio: this.cardAspectRatio,
            cardRadius: DesignConstants.SHAPE.CARD,
            // 封面铺满卡面，信息覆盖在底部遮罩上
            mediaOverlay: true,
            fallbackIcon: AppIcon.PHOTO,
            // 左上角标签胶囊（深色玻璃底 + 白字，同 Web MomentCard 的 media-badge）；无标签时不渲染
            badgeText: this.getPrimaryTag(),
            badgeVariant: 'glass',
            badgeAlign: 'topLeft',
            onMediaStateChange: (active: boolean) => {
              this.mediaActive = active;
            },
            onPress: () => this.openDetail()
          }) {
            Column({ space: DesignConstants.SPACING.SM2 }) {
              if (this.moment.description) {
                Text(cleanPlainText(this.moment.description))
                  .fontSize(DesignConstants.FONT.SIZE.SM)
                  .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
                  .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
                  .fontColor(this.mediaActive ? DesignConstants.COLOR.WHITE : this.getPalette().textPrimary)
                  .maxLines(2)
                  .textOverflow({ overflow: TextOverflow.Ellipsis })
                  .width('100%')
              }
              this.buildFooterRow()
            }
            .width('100%')
            .alignItems(HorizontalAlign.Start)
            .padding({
              left: DesignConstants.SPACING.MD,
              right: DesignConstants.SPACING.MD,
              top: DesignConstants.SPACING.MD,
              bottom: DesignConstants.SPACING.SM2
            })
          }

          // 右上角日期胶囊压在遮罩之上
          if (this.getDateLabel().length > 0) {
            Row() {
              this.buildDatePill()
            }
            .margin({ top: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM })
          }
        }
        .width('100%')
      }
    }
    .width(this.cardWidth > 0 ? this.cardWidth : '100%')
  }
}
