/**
 * TabsPillGroup - 分类/筛选胶囊组（对齐前端 navigation/TabBar）
 * 形态（与 web navigation/TabBar 三个 variant 同名同义）：
 * - variant='segmented'：系统分段控制器 —— surfaceSubtle 灰底轨道 + hairline ring；
 *   **选中 = accent 实底胶囊 + 反色字 + ✓ + semibold**（不依赖颜色也能辨认，色弱/色盲可用）；
 *   胶囊高 = SEGMENTED_TRACK_HEIGHT（34）填满轨道内高，按钮与外框只隔一层发丝描边
 *   （三端统一规格：外框不再比按钮高一圈）
 * - variant='pills'：流式胶囊 —— 选中 = accentMuted 淡底 + accent 字 + semibold
 * - variant='underline'：页级信息流切换 —— 无轨道，选中 = semibold + 下划线形状线索
 * - variant=''（legacy，未迁移调用点）：保持既有视觉，便于逐步迁移
 * - freeWidth：仅控制布局（透明容器、自适应内容宽左对齐），不决定选中样式
 *
 * 交互契约（四态）：
 * - 按压差异：选中胶囊按压 = 底色加深（active 加深反馈）；未选中按压 = SCALE_PRESSED_PILL 缩放
 * - hover（仅键鼠外接触发）：选中 = textPrimary 字已表达，无底色增量；未选中 = surfaceSubtle 淡底预览
 * - 触控热区：胶囊视觉高度不变，外层透明命中区扩到 LAYOUT.MIN_HIT_TARGET
 * - ForEach key 只含 label-index（拼 activeIndex 会导致切换激活时全部胶囊销毁重建、打断位移动画）
 */

import { DesignConstants } from '../constants/DesignConstants';
import { AppThemeManager } from '../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../core/theme/AppThemeTypes';
import { AppIcon } from './SystemIcon';
import { LucideIcon } from './LucideIcon';
import { curves } from '@kit.ArkUI';

export interface TabItem {
  label: string;
  icon?: AppIcon;
  /** 角标计数（如「未读 3」；对齐前端 TabBar { id, label, count? } 契约） */
  count?: number;
}

export interface TabsPillGroupActions {
  onChange?: (index: number) => void;
}

@Component
export struct TabsPillGroup {
  /** 当前按下胶囊的索引（-1 表示无）：按 index 记录，仅缩放被按的那颗，不再整组齐缩 */
  @State pressedIndex: number = -1;
  /** hover 中的胶囊索引（-1 表示无；onHover 仅键鼠外接触发，触屏不受影响） */
  @State hoveredIndex: number = -1;
  @Prop tabs: TabItem[] = [];
  @Prop activeIndex: number = 0;
  /** 胶囊间距：对齐前端 TabBar 容器 gap-1.5(6px)（原 XS(4) 偏紧） */
  @Prop gap: number = DesignConstants.SPACING.SM2;
  /** 形态：与 web TabBar variant 同名（segmented/pills/underline）；空串 = legacy 兼容既有调用点 */
  @Prop variant: string = '';
  /** 自由宽度模式：透明容器 + 自适应内容宽（对齐前端 TabBar；缺省等宽布局） */
  @Prop freeWidth: boolean = false;
  /** 自动换行（管理后台 10 个模块 tab 需两行铺满，对齐 web flex-wrap） */
  @Prop wrap: boolean = false;
  /** 标签字号（默认 SM 12 不变；画布 11px 的筛选行页面传 XS，对齐 web TabBar pills 的 text-xs 11） */
  @Prop labelSize: number = DesignConstants.FONT.SIZE.SM;
  actions?: TabsPillGroupActions;
  @StorageProp(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  private isActive(index: number): boolean {
    return this.activeIndex === index;
  }

  private dispatchChange(index: number) {
    const handler = this.actions?.onChange;
    if (handler) {
      handler(index);
    }
  }

  /** 胶囊底色：选中 = accentMuted 淡底（soft 弱高亮，对齐前端 TabBar 选中态——
   *  亮 accent 实底收给主按钮）；未选中 hover = surfaceSubtle 淡底（「将选中」预览，
   *  与选中态同语言不同档，避免 hover 即选中） */
  private isSegmented(): boolean {
    return this.variant === 'segmented';
  }

  private isUnderline(): boolean {
    return this.variant === 'underline';
  }

  /** 新口径（segmented/pills/underline）启用；legacy 空串保持旧视觉 */
  private isFilterSolid(): boolean {
    return this.variant === 'filterSolid';
  }

  private isText(): boolean {
    return this.variant === 'text';
  }

  private isNewStyle(): boolean {
    return this.variant === 'segmented' || this.variant === 'pills' || this.variant === 'underline' || this.isFilterSolid() || this.isText();
  }

  private getPillBackground(index: number, isActiveTab: boolean): ResourceColor {
    const palette = this.getPalette();
    if (this.isText()) {
      return DesignConstants.COLOR.TRANSPARENT;
    }
    if (isActiveTab) {
      // segmented：accent 实底；pills：accentMuted 淡底；underline：无底
      if (this.isSegmented() || this.isFilterSolid()) {
        return palette.accentBackground;
      }
      if (this.isUnderline()) {
        return DesignConstants.COLOR.TRANSPARENT;
      }
      return palette.accentMuted;
    }
    if (this.isUnderline()) {
      return DesignConstants.COLOR.TRANSPARENT;
    }
    return this.hoveredIndex === index ? palette.surfaceSubtle : DesignConstants.COLOR.TRANSPARENT;
  }

  /**
   * 胶囊文字/图标色。
   *
   * 关键：选中态底色是 accentMuted（**淡色底**），前景必须是 textPrimary / accentBackground，
   * 不能用 accentText——accentText 的语义是「accentBackground 亮实底上的反色前景」
   * （深色主题 #071426），配到 accentMuted 深蓝底（#182943）上对比度极低，
   * 实测「距离 / 全部」等选中胶囊文字几乎不可见（附近页排序/筛选行整排看不清）。
   */
  private getPillForeground(index: number, isActiveTab: boolean): ResourceColor {
    const palette = this.getPalette();
    if (this.isText()) {
      return isActiveTab ? palette.textPrimary : palette.tabBarInactive;
    }
    if (isActiveTab) {
      if (this.isSegmented() || this.isFilterSolid()) {
        // segmented/filterSolid 是 accent 实底 → 必须用 accentText（反色前景）；accentMuted 淡底才配
        // accentBackground 字（历史教训：淡底配 accentText 近乎不可见）
        return palette.accentText;
      }
      return palette.accentBackground;
    }
    // 未选中：hover 的时候底色会变 surfaceSubtle，文字随之提亮
    return this.hoveredIndex === index ? palette.textPrimary : palette.tabBarInactive;
  }

  /** 选中字重（新口径统一 semibold；legacy 保留 medium） */
  private getPillFontWeight(isActiveTab: boolean): FontWeight {
    if (isActiveTab) {
      return this.isNewStyle() ? DesignConstants.FONT.WEIGHT.SEMIBOLD : DesignConstants.FONT.WEIGHT.MEDIUM;
    }
    return DesignConstants.FONT.WEIGHT.REGULAR;
  }

  /** 是否展示 ✓（仅 segmented 选中项）：颜色之外的第二条可辨线索 */
  private shouldShowCheck(isActiveTab: boolean): boolean {
    return this.isSegmented() && isActiveTab;
  }

  /** 胶囊视觉高度：text = 44 热区高；segmented = 轨道内高（按钮填满轨道）；其余 = 30 */
  private pillVisualHeight(): number {
    if (this.isText()) {
      return DesignConstants.LAYOUT.MIN_HIT_TARGET;
    }
    return this.isSegmented() ? DesignConstants.COMPONENT.SEGMENTED_TRACK_HEIGHT : DesignConstants.COMPONENT.FILTER_CHIP_HEIGHT;
  }

  @Builder
  private buildTab(tab: TabItem, index: number) {
    // 激活态必须在 builder 体内内联经 this.isActive(index) 读取（不可作按值参数传入）：
    // ForEach key 不含 activeIndex（保位移动画），复用项只有自身状态依赖变化才会刷新，
    // 按值传参会让高亮冻结在首帧（实测设置页明暗三档切换高亮不动，须重进页面才更新）
    Column() {
      // C75：text 变体标签与计数胶囊间距 4（对齐 Figma 6 屏 gap 4 / Web gap-1 / Android spacedBy(XS)）
      Row({ space: this.isSegmented() || this.isText() ? DesignConstants.SPACING.XS : DesignConstants.SPACING.SM2 }) {
        if (tab.icon) {
          LucideIcon({
            icon: tab.icon,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
            color: this.getPillForeground(index, this.isActive(index))
          })
        }

        Text(tab.label)
          .fontSize(this.labelSize)
          .fontWeight(this.getPillFontWeight(this.isActive(index)))
          .fontColor(this.getPillForeground(index, this.isActive(index)))

        // ✓：分段控制器选中项的非颜色线索（色弱/色盲可用；12~14 档取 2XS=14，gap 4）
        if (this.shouldShowCheck(this.isActive(index))) {
          LucideIcon({
            icon: AppIcon.CHECK,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
            color: this.getPillForeground(index, true)
          })
        }

        if (tab.count !== undefined && tab.count > 0) {
          if (this.isText()) {
            // C75：筛选 tab 计数胶囊对齐 Figma 6 个 BadgeBg（24×16 / 胶囊 / accent 实底 / 10fp Regular 400 行高 16 / 横 8 居中）
            Text(`${tab.count}`)
              .fontSize(DesignConstants.FONT.SIZE.XS2)
              .lineHeight(16)
              .fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)
              .fontColor(this.getPalette().accentText)
              .backgroundColor(this.getPalette().accentBackground)
              .borderRadius(DesignConstants.RADIUS.FULL)
              .height(16)
              .constraintSize({ minWidth: 24 })
              .padding({ left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM })
              .textAlign(TextAlign.Center)
          } else {
            Text(`${tab.count}`)
              .fontSize(DesignConstants.FONT.SIZE.XS2)
              .fontColor(this.getPillForeground(index, this.isActive(index)))
              .opacity(this.isActive(index) ? DesignConstants.OPACITY.SUBTLE : DesignConstants.OPACITY.EMPHASIZED)
          }
        }
      }
      .justifyContent(FlexAlign.Center)
      .alignItems(VerticalAlign.Center)
      // 自由宽度：内层 Row 不设宽，由 label 文本撑开（设 100% 会依赖容器宽形成循环，
      // 导致胶囊被拉满——此前 3 次滚动容器尝试失败的真正原因）；
      // 等宽分段：占满各自 layoutWeight 份额
      .width(this.freeWidth ? undefined : '100%')
      // 自由宽度态的水平内距必须落在**胶囊本体**（本 Row，其上有 borderRadius/背景色），
      // 对齐前端 TabBar pill 的 px-3.5(14)；写在外层 Column 上会让胶囊退化成
      // 「与文字等宽的色块」并把整颗胶囊相对 gutter 右移 14vp（实测附近页 pill 就这样变形）
      .padding({
        left: this.freeWidth ? DesignConstants.SPACING.MD3 : 0,
        right: this.freeWidth ? DesignConstants.SPACING.MD3 : 0
      })
      // segmented：胶囊高度 = 轨道内高（SEGMENTED_TRACK_HEIGHT 34），按钮与外框等高、只隔一层发丝描边
      // （ArkUI 描边占布局：外框视觉高 = 34 + 2×hairline，与 Web ring 外描边同观感）；
      // 其余形态统一 30 档：对齐前端 TabBar pill(py-1.5+text ≈ 28-32)
      .height(this.pillVisualHeight())
      .borderRadius(DesignConstants.RADIUS.FULL)
      // 选中态播报（对齐前端 TabBar 的 aria-pressed={isActive}）：屏幕阅读器需知道
      // 当前哪个分类/Tab 处于选中，否则只能靠颜色猜测
      .accessibilityText(this.isActive(index) ? `${tab.label}，已选中` : tab.label)
      .backgroundColor(this.getPillBackground(index, this.isActive(index)))
      .animation({
        curve: curves.springMotion(
          DesignConstants.INTERACTION.SPRING_RESPONSE_TAB,
          DesignConstants.INTERACTION.SPRING_DAMPING_TAB
        )
      })

      if (this.isText()) {
        Divider()
          .strokeWidth(2)
          .width(20)
          .color(this.isActive(index) ? this.getPalette().accentBackground : DesignConstants.COLOR.TRANSPARENT)
          .margin({ top: 2 })
      }

      // underline：选中项下方 2vp 线（形状线索；页级信息流使用）
      if (this.isUnderline()) {
        Column()
          .width(this.isActive(index) ? '64%' : 0)
          .height(DesignConstants.BORDER_WIDTH.STRONG)
          .borderRadius(DesignConstants.RADIUS.SM)
          .backgroundColor(this.getPalette().accentBackground)
          .margin({ top: DesignConstants.SPACING.XS })
          .animation({
            duration: DesignConstants.ANIMATION.DURATION_FAST,
            curve: DesignConstants.ANIMATION.CURVE_EASE_OUT
          })
      }
    }
    // 外壳（热区壳）不得带水平 padding：内距已在胶囊本体内表达，
    // 否则胶囊会相对页面 gutter 右移一截（对齐前端 TabBar 容器无内距的契约）
    .padding(0)
    // 等宽分段用 layoutWeight(1)；自由宽度收缩到内容宽
    .layoutWeight(this.freeWidth ? 0 : 1)
    // 按压差异：选中胶囊按压不再缩放（底色已表达选中），未选中按压缩放（「将选中」预览）
    .scale(!this.isActive(index) && this.pressedIndex === index ?
    {
      x: DesignConstants.INTERACTION.SCALE_PRESSED_PILL,
      y: DesignConstants.INTERACTION.SCALE_PRESSED_PILL
    } : { x: 1, y: 1 })
    .animation({
      curve: curves.springMotion(
        DesignConstants.INTERACTION.SPRING_RESPONSE_PRESS,
        DesignConstants.INTERACTION.SPRING_DAMPING_PRESS
      )
    })
    .onTouch((event: TouchEvent) => {
      if (event.type === TouchType.Down) {
        this.pressedIndex = index;
      } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
        this.pressedIndex = -1;
      }
    })
    .onHover((isHover: boolean) => {
      this.hoveredIndex = isHover ? index : -1;
    })
    .onClick(() => {
      if (!this.isActive(index)) {
        this.dispatchChange(index);
      }
    })
    // 触控热区：视觉高度由内层 Row 固定。
    // - 分段模式：外壳高度 = 胶囊高度（按钮填满轨道，轨道不再比按钮高一圈），
    //   命中区由 responseRegion 纵向外扩到 44
    // - 自由宽度模式（紧凑胶囊行）：**布局高度保持胶囊视觉高 30**，命中区改用 responseRegion
    //   纵向外扩到 44。否则外壳高 44 会把页面里所有 `padding: 12/8` 的间距顶出 7vp，
    //   实测附近页「排序行→分隔线」比前端多出约 14vp，页头整体偏高。
    // Flex 无 space，换行模式用外边距补胶囊间距
    // C74：segmented 选项间距 4（对齐 Web TabBar gap-1 / Android spacedBy(4dp) / Figma 7 屏 gap 4）；pills/换行保持既有 gap
    .margin(this.wrap ? { right: this.gap, bottom: this.gap } : (this.isSegmented() && index < this.tabs.length - 1 ? { right: DesignConstants.SPACING.XS } : {}))
    .constraintSize({ minHeight: this.freeWidth || this.isSegmented() ? undefined : DesignConstants.LAYOUT.MIN_HIT_TARGET })
    .responseRegion(this.freeWidth || this.isSegmented() ? {
      x: 0,
      y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - this.pillVisualHeight()) / 2,
      width: '100%',
      height: DesignConstants.LAYOUT.MIN_HIT_TARGET
    } : {
      x: 0, y: 0, width: '100%', height: '100%'
    })
    // 热区 Column 高于视觉胶囊（44 > 32），必须垂直居中——否则胶囊贴 Column 顶、
    // 热区空隙全落在下方，视觉上「分段内容靠上不居中」（实拍：群组详情 tabs）
    .justifyContent(FlexAlign.Center)
    .alignItems(HorizontalAlign.Center)
  }

  build() {
    Flex({
      wrap: this.wrap ? FlexWrap.Wrap : FlexWrap.NoWrap,
      direction: FlexDirection.Row,
      justifyContent: FlexAlign.Start,
      alignItems: ItemAlign.Center
    }) {
      ForEach(this.tabs, (tab: TabItem, index: number) => {
        this.buildTab(tab, index)
      }, (tab: TabItem, index: number) => `${tab.label}-${index}-${tab.count ?? 0}`)
    }
    // 自由宽度不设 width：由内容撑开（外层可套 Scroll 横向滚动，对齐前端 overflow-x-auto 胶囊行）；
    // 换行模式铺满容器；等宽分段占满容器
    .width(this.wrap || !this.freeWidth ? '100%' : undefined)
    // 容器：segmented = surfaceSubtle 轨道 + hairline ring（对齐 web 分段控制器），无内距——
    // 胶囊填满轨道内高，按钮与外框只隔一层描边；pills/underline = 透明容器；legacy 按 freeWidth 保持旧视觉。
    // 注意 ArkUI 属性顺序：.border() 写在 .borderRadius() 之后会把圆角覆盖为 0，
    // 因此这里必须 border 先、borderRadius 后。
    .padding(this.isSegmented() || this.isNewStyle() || this.freeWidth ? 0 : DesignConstants.SPACING.THREE)
    .border(this.isSegmented()
      ? { width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getPalette().borderColor }
      : { width: 0, color: DesignConstants.COLOR.TRANSPARENT })
    .borderRadius(this.isSegmented() ? DesignConstants.RADIUS.FULL :
      (this.isNewStyle() || this.freeWidth ? 0 : DesignConstants.RADIUS.FULL))
    .backgroundColor(this.isSegmented() ? this.getPalette().surfaceSubtle :
      (this.isNewStyle() || this.freeWidth ? DesignConstants.COLOR.TRANSPARENT : this.getPalette().surfaceSubtle))
  }
}