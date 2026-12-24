import { DesignConstants } from '../constants/DesignConstants';
import { UserTypeUtil } from '../core/utils/UserTypeUtil';
import { MediaUrlUtil } from '../core/utils/MediaUrlUtil';
import { AppThemeManager } from '../core/theme/AppThemeManager';
import { AppThemeVisuals } from '../core/theme/AppThemeVisuals';
import { LucideIcon } from './LucideIcon';
import { AppIcon } from './SystemIcon';
import { ImageUrlUtil } from '../core/utils/ImageUrlUtil';
import { MotionUtil } from '../core/accessibility/MotionUtil';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../core/theme/AppThemeTypes';

/**
 * SystemAvatar - 头像组件
 * 支持图片、首字母、在线状态、用户类型标识
 */
@Reusable
@Component
export struct SystemAvatar {
  @Prop src: string | Resource | undefined;
  @Prop @Watch('resetImageLoaded') avatarUrl: string | undefined;
  @Prop name: string = '';
  @Prop avatarSize: number = 40;
  @Prop isOnline: boolean = false;
  /** 在线角标尺寸（对齐前端 OnlineDot sizeMap：sm 8 / md 10 / lg 12）；
   *  0 = 取默认档 ONLINE_DOT_LG（12）。C77 起不再按头像尺寸自适应：
   *  旧行为 avatarSize*0.28 会让 68px 资料头像得到 19vp 圆点（Web 为 12），且引入未登记的第四档 */
  @Prop onlineDotSize: number = 0;
  /** 在线角标相对头像右下角的内缩（vp）：0 = 贴角（对齐 Web bottom-0 right-0）；
   *  4 = 内缩 4（对齐 Web 身份卡 bottom-1 right-1 与 Figma 他人主页 4px 内缩） */
  @Prop onlineDotInset: number = 0;
  @Prop showBorder: boolean = false;
  /** 行式条头像 1px 描边（C90：对齐 Figma 移动枢纽行式条 1299:3391）：1vp accent-border-soft */
  @Prop ring: boolean = false;
  /** 头像形状：circle 圆形（用户）/ square 圆角方 RADIUS.SM=12（群）/ squircle 连续超椭圆 0.22 系数。
   *  C115 起三端群头像圆角统一 12，squircle 已无调用点，仅保留兼容（勿再用于群头像） */
  @Prop shape: 'circle' | 'squircle' | 'square' = 'circle';
  /** 右下角群聊徽标（C89：对齐 Figma 群聊行头像 1299:2699 的 16×16 徽标 / Web GroupChatBadge /
   *  Android ic_badge_group）。默认 false，不改其它调用方 */
  @Prop showGroupBadge: boolean = false;
  @Prop userType: string = '';
  @Prop inset: boolean = false;
  /** 装饰性头像（相邻已有姓名文本）：从无障碍树移除，避免「头像：X」与姓名重复播报 */
  @Prop decorative: boolean = false;
  @State private imageLoadFailed: boolean = false;
  /** R6：onComplete 渐显（reduced-motion 时直接显示） */
  @State private imageLoaded: boolean = false;
  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  /** URL 变更时重置渐显状态（列表复用场景） */
  private resetImageLoaded(): void {
    this.imageLoaded = false;
    this.imageLoadFailed = false;
  }

  /** unsplash 头像按显示尺寸 2x 取图；本地/其他域名原样 */
  private getOptimizedSrc(): string | Resource | undefined {
    const source = this.getActualSrc();
    if (typeof source === 'string' && source.length > 0) {
      return ImageUrlUtil.optimized(source, Math.ceil(this.avatarSize * 2));
    }
    return source;
  }

  private getBorderOptions(): BorderOptions {
    // 无描边时返回 0 宽边框而非 undefined：.border(undefined) 在部分 ArkUI 版本
    // 会破坏同链前序属性（实测 borderRadius 失效渲染直角）
    if (!this.showBorder && !this.inset) {
      // C90：行式条头像 1px accent-border-soft；showBorder/inset 的 surface 分隔环优先级更高（既有调用不变）
      if (this.ring) {
        const ringBorder: BorderOptions = {
          width: DesignConstants.BORDER_WIDTH.HAIRLINE,
          color: this.getPalette().accentBorderSoft
        };
        return ringBorder;
      }
      const none: BorderOptions = { width: 0, color: DesignConstants.COLOR.TRANSPARENT };
      return none;
    }
    const borderOptions: BorderOptions = {
      width: this.inset ? DesignConstants.BORDER_WIDTH.HEAVY : DesignConstants.BORDER_WIDTH.STRONG,
      color: this.getPalette().surfaceBackground
    };
    return borderOptions;
  }

  private getOnlineDotSize(): number {
    // C77：固定三档（sm 8 / md 10 / lg 12），未显式指定时取 lg 12；不再按头像尺寸自适应
    return this.onlineDotSize > 0 ? this.onlineDotSize : DesignConstants.COMPONENT.ONLINE_DOT_LG;
  }

  private getAvatarShadow(): ShadowOptions {
    // 对齐前端 Avatar：统一普通头像投影，无 halo 光晕特例
    return AppThemeVisuals.getAvatarShadow(this.resolvedThemeId);
  }

  private getActualSrc(): string | Resource | undefined {
    const source = this.avatarUrl ?? this.src;
    if (typeof source === 'string') {
      return MediaUrlUtil.normalize(source);
    }
    return source;
  }

  @Builder
  private buildAvatarContent() {
    Stack({ alignContent: Alignment.BottomEnd }) {
      // R8：底层占位始终渲染（加载中/失败可见），不再出现纯灰圆/空块
      this.buildAvatarPlaceholder()
      if (this.getActualSrc() && !this.imageLoadFailed) {
        // 图片覆盖占位层，onComplete 渐显；reduced 直接显示；失败保留占位
        Image(this.getOptimizedSrc()!)
          .width(this.avatarSize)
          .height(this.avatarSize)
          .objectFit(ImageFit.Cover)
          .borderRadius(this.getBorderRadius())
          .border(this.getBorderOptions())
          .alt($r('app.media.foreground'))
          .accessibilityText(this.name ? `头像：${this.name}` : '用户头像')
          .opacity(this.imageLoaded || MotionUtil.reduced() ? 1 : 0)
          .animation({
            duration: MotionUtil.reduced() ? 0 : DesignConstants.ANIMATION.DURATION_SHORT,
            curve: DesignConstants.ANIMATION.CURVE_EASE_OUT
          })
          .onComplete(() => { this.imageLoaded = true; })
          .onError(() => {
            this.imageLoadFailed = true;
          })
      }

      if (this.isOnline) {
        // 对齐前端 OnlineDot：absolute bottom-0 right-0 贴角（无负外扩）+ 固定档尺寸
        // + border-strong/surface-primary 描边把角标与头像图分开
        Row()
          .width(this.getOnlineDotSize())
          .height(this.getOnlineDotSize())
          .backgroundColor(this.getPalette().online)
          .borderRadius(DesignConstants.RADIUS.FULL)
          .border({ width: DesignConstants.BORDER_WIDTH.STRONG, color: this.getPalette().surfaceBackground })
          .shadow(this.getPalette().controlShadow)
          // C77：内缩档（身份卡 4vp，对齐 Web bottom-1 right-1 / Figma 他人主页 4px 内缩）
          .offset({ x: -this.onlineDotInset, y: -this.onlineDotInset })
      } else if (this.userType && UserTypeUtil.isTempUser(this.userType)) {
        Text('临时')
          .fontSize(this.avatarSize * 0.25)
          .fontColor(this.getPalette().textSecondary)
          .backgroundColor(this.getPalette().surfaceSubtle)
          .borderRadius(DesignConstants.RADIUS.SM)
          .padding({ left: DesignConstants.SPACING.HALF, right: DesignConstants.SPACING.HALF })
          .margin({ bottom: -2, right: -2 })
      }

      if (this.showGroupBadge) {
        // C89 群聊徽标（对齐 Figma 群聊行 1299:2699：16×16 r9999 = accent 实底 + 2px surface 白环；
        // 与 Web GroupChatBadge / Android ic_badge_group 同语汇）。
        // 相对头像右下外扩 2：Figma 徽标 16 在 44 头像上相对 +30,+30 → 越出右下角 2（同 Web -bottom-0.5 -right-0.5）。
        Stack({ alignContent: Alignment.Center }) {
          Stack({ alignContent: Alignment.Center }) {
            LucideIcon({
              icon: AppIcon.GROUP,
              iconSize: DesignConstants.COMPONENT.GROUP_BADGE_ICON_SIZE,
              paletteRole: 'accentText'
            })
          }
          .width(DesignConstants.COMPONENT.GROUP_BADGE_SIZE - DesignConstants.BORDER_WIDTH.STRONG * 2)
          .height(DesignConstants.COMPONENT.GROUP_BADGE_SIZE - DesignConstants.BORDER_WIDTH.STRONG * 2)
          .borderRadius(DesignConstants.RADIUS.FULL)
          .backgroundColor(this.getPalette().accentBackground)
        }
        .width(DesignConstants.COMPONENT.GROUP_BADGE_SIZE)
        .height(DesignConstants.COMPONENT.GROUP_BADGE_SIZE)
        .borderRadius(DesignConstants.RADIUS.FULL)
        .backgroundColor(this.getPalette().surfaceBackground)
        .offset({ x: 2, y: 2 })
        .accessibilityLevel('no')
      }
    }
    .width(this.avatarSize)
    .height(this.avatarSize)
    .borderRadius(this.getBorderRadius())
  }

  build() {
    // 对齐前端 shared/Avatar.svelte：无 halo 光晕层（前端去炫光治理已删除 glow，
    // 大尺寸头像同样只保留白卡/描边语言），仅头像本体 + 状态点
    Stack({ alignContent: Alignment.Center }) {
      this.buildAvatarContent()
    }
    .accessibilityLevel(this.decorative ? 'no' : 'auto')
  }

  private getBorderRadius(): Length {
    // 圆形用百分比：部分 ArkUI 版本对超过尺寸的数值圆角（999）不生效，渲染成方角
    if (this.shape === 'circle') return '50%';
    if (this.shape === 'squircle') return (this.avatarSize * 0.22) + 'vp';
    return DesignConstants.RADIUS.SM;
  }

  @Builder
  private buildAvatarPlaceholder() {
    // 首字母占位（对齐 Android Avatar / 设计稿 87:4878-4879）：accent 软底 + 软底同色系 semibold 首字母；
    // 字号最小 14（Android 固定 titleMedium 14——小头像不缩到不可读），大头像按 0.42 比例放大。
    // 无 name 时人形图标兜底（比 Android 的「?」更像「暂无头像」而非错误标记）
    Flex({ justifyContent: FlexAlign.Center, alignItems: ItemAlign.Center }) {
      if (this.getInitials(this.name).length > 0) {
        Text(this.getInitials(this.name))
          .fontSize(Math.max(DesignConstants.FONT.SIZE.MD, this.avatarSize * DesignConstants.COMPONENT.ICON_GLYPH_RATIO))
          .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
          .fontColor(this.getPalette().textAccentOnSoft)
          .textAlign(TextAlign.Center)
      } else {
        LucideIcon({
          icon: AppIcon.PERSON,
          iconSize: this.avatarSize * 0.5,
          color: this.getPalette().textSecondary
        })
      }
    }
    .width(this.avatarSize)
    .height(this.avatarSize)
    .backgroundColor(this.getPalette().accentMuted)
    .borderRadius(this.getBorderRadius())
    .clip(true)
    .border(this.getBorderOptions())
    .accessibilityLevel('no')
  }

  /** 与 web Avatar.svelte 一致：trim + slice(0,1)，不额外大写；无名字返回空串由人形图标兜底 */
  private getInitials(name: string): string {
    const trimmed: string = name ? name.trim() : '';
    return trimmed.length > 0 ? trimmed.substring(0, 1) : '';
  }
}

