/**
 * SystemPageHeader
 * - 统一页面标题栏：行高 52 + 42 实底返回圆钮 + 20/28 semibold 标题
 *   （对齐 Android PageHeader 与设计稿「顶部导航栏」751:21）
 * - 覆盖全仓所有页面头部：标题 + 副标题 + 可选返回/左操作/尾随内容
 * - 结构特殊的页面（聊天页头）用 ChatPageHeader；页头下方的搜索框用 SearchInput
 *
 * 扩展 API（向后兼容旧消费者）：
 *   subtitle          标题下副文本（未读数/标语/计数）
 *   trailing          @BuilderParam 任意尾随内容（位置 chip/多按钮簇/头像），优先级高于 rightAction
 *   titleAlign        标题对齐（默认 Start，全站统一左对齐；Center 变体保留给 hero 封面页，2026-10-13 起标准二级页不再使用）
 *   titleSize/Weight  可覆盖（如 XL/LG/XXL 等 FONT.SIZE 档位）
 *   backgroundVariant 'transparent'(默认，透出氛围层) | 'bar'(显式全宽同底色) | 'card'(浮动圆角卡)
 */

import { DesignConstants, textLineHeight } from '../constants/DesignConstants';
import { AppThemeManager } from '../core/theme/AppThemeManager';
import { AppThemeShadow, DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../core/theme/AppThemeTypes';
import { AppIcon } from './SystemIcon';
import { LucideIcon } from './LucideIcon';
import { SurfaceIconButton } from './SurfaceIconButton';
import { SafeAreaUtils } from '../core/utils/SafeAreaUtils';

export interface IconAction {
  icon: AppIcon;
  onClick: () => void;
  /** 图标钮档位，透传 SurfaceIconButton：primary accent 实底 / surface 浅底凸起（内页 trailing）/ neutral ghost（顶级页）；
   *  缺省 36 视觉圆 + 24 图标 + 44 热区（对齐 Android HeaderIconButton） */
  kind?: 'primary' | 'neutral' | 'surface';
  disabled?: boolean;
  size?: number;
  iconSize?: number;
  /** 无障碍语义描述，透传给 SurfaceIconButton（图标钮读屏必需） */
  accessibilityLabel?: string;
}

/** 背景变体：bar=全宽底栏(默认)，transparent=透明(继承页面背景)，card=浮动圆角卡 */
export type HeaderBackgroundVariant = 'bar' | 'transparent' | 'card';

@Component
export struct SystemPageHeader {
  @Prop title: string = '';
  @Prop subtitle: string = '';
  /** 副文本颜色（缺省 textSecondary；如消息页「全部已读」用 success 色，对齐前端） */
  @Prop subtitleColor: string = '';
  @Prop showBackButton: boolean = false;
  onBack: (() => void) | null = null;
  leftAction: IconAction | null = null;
  rightAction: IconAction | null = null;
  /** 任意尾随内容（@BuilderParam，可选）。提供时优先于 rightAction。 */
  @BuilderParam trailing?: () => void;
  /** 副标题前置图标（可选；对齐前端 PageHeader subtitleIcon，如附近页 MapPin 位置行）。
   *  注：不用 @BuilderParam——ArkTS trailing lambda 要求唯一 BuilderParam，多参数会破坏全部现有调用。 */
  @Prop subtitleIcon: AppIcon | null = null;
  /**
   * 副标题胶囊（对齐 web PageHeader 位置 pill）：surface-island 底 + ring 描边 + 全圆角。
   * 仅用于「附近」这类以位置为副标题的页面，默认关闭保持其他页纯文本副标题。
   */
  @Prop subtitleCapsule: boolean = false;
  /** 副标题与标题同一行（对齐 web 附近枢纽：标题 + 位置 pill 同行，而不是上下堆叠）。 */
  @Prop subtitleInline: boolean = false;
  /** 标题对齐，默认 Start；详情页居中标题用 Center。 */
  @Prop titleAlign: TextAlign = TextAlign.Start;
  /** 标题字号，默认 FONT.SIZE.XL（20，行高 28；Android PageHeader 的 titleLarge）。
   *  顶级 Tab 页可传 XXL（24）。二级页不覆盖——统一走默认档。 */
  @Prop titleSize: number = DesignConstants.FONT.SIZE.XL;
  /** 标题字重，默认 500（对齐前端 PageHeader font-medium）。 */
  @Prop titleWeight: number = DesignConstants.FONT.WEIGHT.SEMIBOLD;
  /**
   * 背景变体：transparent(默认，透明、透出页面氛围层) / bar(显式全宽同底色，用于内容会滚到页头下方的场景) / card(浮动圆角卡)。
   * 默认透明对齐 Web PageHeader（静止透明、滚动才 glass）与设计画板（TopNavBar 无填充）；页头在滚动容器之外时
   * 铺同底色会把顶部氛围层截成一条平带，与其它页不一致。
   */
  @Prop backgroundVariant: HeaderBackgroundVariant = 'transparent';
  /** 滚动态（页面接滚动态传入）：静止无边线与页面融合，滚动后恢复边线并出现投影。 */
  @Prop elevated: boolean = false;
  /**
   * 是否绘制页头底部分隔线（默认 true）。
   * 前端 PageHeader 的 `below`（搜索框/胶囊 Tab 行）在**页头区块内部**，分隔线画在
   * below 之下；本组件因只有单一 @BuilderParam（ArkTS 尾随闭包约束）无法内联 below，
   * 需要「标题 + Tab 行 + 一条线」的页面改为：showDivider=false + 外层 Column 统画底线。
   * 不传时行为与历史一致（每个页头都有一条发丝线）。
   */
  @Prop showDivider: boolean = true;
  @StorageLink('safeAreaTop') safeAreaTop: number = 0;
  /** 窗口宽（vp，EntryAbility 写入）：判定页头是否贴窗口两缘的参照 */
  @StorageProp('currentWidthVp') windowWidthVp: number = 0;
  /** 页头贴窗口左右两缘（页面根未走 PageShellContainer 的 gutter）：整行需自带页边距。
   *  由根节点 onAreaChange 按「页头宽 ≈ 窗口宽」判定；已在容器 gutter 内的页面不会命中，无双重留白。 */
  @State private edgeToEdge: boolean = false;
  @Prop surfaceColor: ResourceColor | null = null;
  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  private getHeaderTopPadding(): number {
    // extra 0：市面惯例是头部内容紧贴状态栏下缘（行内 MD=12 提供呼吸感）。
    // 此前 resolveTopPadding 默认再 +SM(8)，实测返回钮距状态栏 35vp，观感「离
    // 边缘太远」（2026-10-10 模拟器 dumpLayout 实测 206px≈62vp）。
    return SafeAreaUtils.resolveTopPadding(this.safeAreaTop, 0);
  }

  private getBackgroundColor(): ResourceColor {
    if (this.surfaceColor) {
      return this.surfaceColor;
    }
    if (this.backgroundVariant === 'transparent') {
      return DesignConstants.COLOR.TRANSPARENT;
    }
    // 对齐前端 PageHeader：背景 = --cst-surface-page（页面画布同底）
    return this.getPalette().pageBackground;
  }

  private getHeaderShadow(): AppThemeShadow {
    // 滚动态（elevated）出现表面投影：Gemini 审查「静止时分割线显生硬，应改为
    // 滑动时以 elevation 区分层级」——prop 由页面接滚动态传入
    if (this.elevated) {
      return this.getPalette().surfaceShadow;
    }
    // card 变体用表面阴影；其余归零（bar 靠底边线分隔，transparent 无边无影）
    if (this.backgroundVariant === 'card') {
      return this.getPalette().surfaceShadow;
    }
    return new AppThemeShadow(0, DesignConstants.COLOR.TRANSPARENT, 0, 0);
  }


  private getRadius(): number {
    // card 变体底栏圆角（对齐 SHAPE.TAB_BAR）；bar/transparent 无圆角
    if (this.backgroundVariant === 'card') {
      return DesignConstants.SHAPE.TAB_BAR;
    }
    return 0;
  }

  private canShowBackButton(): boolean {
    return this.showBackButton && this.onBack !== null;
  }

  private hasLeftAction(): boolean {
    return this.canShowBackButton() || this.leftAction !== null;
  }

  private hasRightAction(): boolean {
    return this.rightAction !== null;
  }

  @Builder
  private buildIconActionButton(action: IconAction) {
    SurfaceIconButton({
      icon: action.icon,
      kind: action.kind ?? 'neutral',
      // 页头快捷操作：36 视觉圆 + 24 图标（热区由 SurfaceIconButton 抬到 44，对齐 Android HeaderIconButton）
      buttonSize: action.size ?? DesignConstants.LAYOUT.ICON_BUTTON_SIZE,
      glyphSize: action.iconSize ?? DesignConstants.COMPONENT.ICON_SIZE_MD,
      disabled: action.disabled ?? false,
      accessibilityLabel: action.accessibilityLabel ?? '',
      onPress: action.onClick
    })
  }

  @Builder
  private buildTitleText() {
    Text(this.title)
      .fontSize(this.titleSize)
      .fontWeight(this.titleWeight)
      // 行高取字号档的默认行高（20 → 28，对齐 Android titleLarge），不再 leading-none：
      // 行盒自带上下半行距，副标题直接贴在标题下方即可保持 4 的视觉间距
      .lineHeight(textLineHeight(this.titleSize))
      .fontColor(this.getPalette().textPrimary)
      .maxLines(1)
      .textOverflow({ overflow: TextOverflow.Ellipsis })
      .textAlign(this.titleAlign)
      // 标题不参与收缩：行内副标题过长时由副标题一侧截断
      .flexShrink(0)
  }

  @Builder
  private buildSubtitleRow() {
    Row({ space: DesignConstants.SPACING.XS }) {
      if (this.subtitleIcon !== null) {
        LucideIcon({
          icon: this.subtitleIcon,
          iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
          color: this.getPalette().accentBackground
        })
      }
      Text(this.subtitle)
        .fontSize(DesignConstants.FONT.SIZE.XS)
        // 11 → 行高 15（对齐 Android bodySmall）
        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
        .fontColor(this.subtitleColor.length > 0 ? this.subtitleColor : this.getPalette().textSecondary)
        .maxLines(1)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
        .flexShrink(1)
    }
    .alignItems(VerticalAlign.Center)
    // 与标题同行时可收缩（长地名在胶囊内截断，不把标题挤出屏幕）
    .flexShrink(this.subtitleInline ? 1 : 0)
    .padding(this.subtitleCapsule
      ? { left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM, top: DesignConstants.SPACING.HALF, bottom: DesignConstants.SPACING.HALF }
      : 0)
    .borderRadius(this.subtitleCapsule ? DesignConstants.RADIUS.FULL : 0)
    .backgroundColor(this.subtitleCapsule ? this.getPalette().surfaceIsland : DesignConstants.COLOR.TRANSPARENT)
    .border(this.subtitleCapsule
      ? { width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getPalette().borderColor }
      : { width: 0 })
  }

  build() {
    Column() {
      Row({ space: DesignConstants.SPACING.SM }) {
        // 左侧：返回按钮 / 左操作
        if (this.hasLeftAction()) {
          Row({ space: DesignConstants.SPACING.SM }) {
            if (this.canShowBackButton()) {
              SurfaceIconButton({
                icon: AppIcon.BACK,
                // 返回钮：42 实底圆 + 投影（surface，无描边），热区由 SurfaceIconButton 抬到 44；
                // 对齐 Android PageHeader 与设计稿「顶部导航栏」751:21
                kind: 'surface',
                buttonSize: DesignConstants.LAYOUT.BACK_BUTTON_SIZE,
                // 箭头 20（Android Dimens.iconSm）
                glyphSize: DesignConstants.COMPONENT.ICON_SIZE_SM,
                // 读屏标签：纯图标钮必须播报用途（缺省空串读屏只读「按钮」）
                accessibilityLabel: '返回',
                onPress: () => {
                  if (this.onBack) {
                    this.onBack();
                  }
                }
              })
            }

            if (this.leftAction) {
              this.buildIconActionButton(this.leftAction);
            }
          }
          .alignItems(VerticalAlign.Center)
        }

        // 标题区：标题 + 可选副标题（subtitleInline 时与标题同行，对齐 web 附近枢纽位置 pill）
        Column() {
          if (this.subtitleInline && this.subtitle.length > 0) {
            Row({ space: DesignConstants.SPACING.SM }) {
              this.buildTitleText()
              this.buildSubtitleRow()
            }
            .alignItems(VerticalAlign.Center)
            .width('100%')
          } else {
            this.buildTitleText()
            if (this.subtitle.length > 0) {
              this.buildSubtitleRow()
            }
          }
        }
        .layoutWeight(1)
        .alignItems(this.titleAlign === TextAlign.Center ? HorizontalAlign.Center : HorizontalAlign.Start)

        // 右侧：trailing(优先) → rightAction
        // trailing 包一层 flexShrink(0)：窄屏下操作簇不被压缩折行，由标题列
        // layoutWeight(1) + Text 省略先让位（对齐前端 PageHeader trailing shrink-0 契约）
        if (this.trailing) {
          Row() {
            this.trailing!()
          }
          .flexShrink(0)
          .alignItems(VerticalAlign.Center)
        } else if (this.hasRightAction()) {
          Row({ space: DesignConstants.SPACING.SM }) {
            if (this.rightAction) {
              this.buildIconActionButton(this.rightAction);
            }
          }
          .alignItems(VerticalAlign.Center)
        }
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)
      // 行高 52（返回钮 42 + 上下各 5，对齐 Android PageHeader），行内不另加纵向内边距；
      // 页头下方自带的搜索框/分段栏自行承担与页头的间距。按最小高约束——尾随内容高于
      // 52（头像、双按钮簇）时整行撑开居中，不裁剪。
      // **横向留白一律由 PageShellContainer 的 gutter 提供**：页头不得无条件自带横向 padding，
      // 否则与容器 gutter 叠加成双重留白，「页头标题比正文内容多缩进一截」。
      // 例外是页头贴窗口两缘的页面（根未走容器）：没有那层 gutter，返回钮 44 热区从 x=0 起、
      // 42 视觉圆仅离边 1vp，由 edgeToEdge 运行时判定后补同一档页边距，与容器内页面及
      // Android PageHeader 同位（热区 x=16–60、标题起点 x=68）。
      .padding({
        left: this.edgeToEdge ? DesignConstants.PAGE_SHELL.GUTTER_MOBILE : 0,
        right: this.edgeToEdge ? DesignConstants.PAGE_SHELL.GUTTER_MOBILE : 0
      })
      .constraintSize({ minHeight: DesignConstants.LAYOUT.PAGE_HEADER_ROW_HEIGHT })
    }
    .width('100%')
    .padding({
      top: this.getHeaderTopPadding()
    })
    .backgroundColor(this.getBackgroundColor())
    // 无硬底边线（R2 去边框）；滚动/浮起态由 shadow 表达层级
    .borderRadius(this.getRadius())
    .shadow(this.getHeaderShadow())
    .expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP])
    .onAreaChange((_oldValue: Area, newValue: Area) => {
      // 取不到窗口宽（EntryAbility 异常回退 0）时保持不补，等同历史行为
      if (this.windowWidthVp <= 0) {
        return;
      }
      // 页头宽 ≈ 窗口宽（两侧留白合计不足 8vp）即贴边。按宽度而非按坐标判定：页面推入的
      // 转场是整页平移，宽度全程不变；按坐标判会在转场结束、页头落到 x=0 的瞬间才补边距而跳动。
      // onAreaChange 的 Area 宽高与坐标单位为 vp，直接与窗口宽（vp）比较
      const widthVp = Number(newValue.width);
      const edgeToEdge = this.windowWidthVp - widthVp < DesignConstants.SPACING.SM;
      // 仅变化才写状态，避免测量回环
      if (edgeToEdge !== this.edgeToEdge) {
        this.edgeToEdge = edgeToEdge;
      }
    })
  }
}
