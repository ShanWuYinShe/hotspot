/**
 * ProfileContentAtoms —— 个人页菜单行 ProfileMenuItem。
 * 主题经 resolvedThemeId 自解析，动作回调上抛，按压态组件自持。
 */

import { curves } from '@kit.ArkUI';
import { DesignConstants, textLineHeight } from '../../../constants/DesignConstants';
import { AppIcon } from '../../../components/SystemIcon';
import { LucideIcon } from '../../../components/LucideIcon';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { AppThemeVisuals } from '../../../core/theme/AppThemeVisuals';
import { DEFAULT_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';

@Component
export struct ProfileMenuItem {
  @Prop title: string = '';
  @Prop icon: AppIcon;
  /** 右侧计数/描述（对齐前端个人数据列表项「好友 42」契约） */
  @Prop value: string = '';
  /** 副标题描述行（对齐前端 ListItem detail，如「查看已发布的记录」） */
  @Prop detail: string = '';
  /** 底部分隔线：多行同卡拼接时除末行外传 true（个人中心把菜单行并入个人数据卡） */
  @Prop divider: boolean = false;
  @Prop resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;
  @State pressed: boolean = false;
  onTap: () => void = () => {};

  build() {
    Row({ space: DesignConstants.SPACING.MD3 }) {
      // 图标砖对齐 web ListItem：40 圆角 12 + accent-soft 底 + 18 accent-on-soft 图标
      Row() {
        LucideIcon({
          icon: this.icon,
          iconSize: DesignConstants.COMPONENT.ICON_SIZE_MEDIA_ACTION,
          color: AppThemeManager.getPaletteById(this.resolvedThemeId).textAccentOnSoft,
          overrideThemeId: this.resolvedThemeId
        })
      }
      .width(DesignConstants.COMPONENT.AVATAR_SIZE.SMALL)
      .height(DesignConstants.COMPONENT.AVATAR_SIZE.SMALL)
      .borderRadius(DesignConstants.RADIUS.SM)
      .backgroundColor(AppThemeManager.getPaletteById(this.resolvedThemeId).accentMuted)
      .justifyContent(FlexAlign.Center)
      .alignItems(VerticalAlign.Center)

      Column({ space: DesignConstants.SPACING.HALF }) {
        Text(this.title)
          .fontSize(DesignConstants.FONT.SIZE.MD)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.MD))
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .fontColor(AppThemeManager.getPaletteById(this.resolvedThemeId).textPrimary)
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
        if (this.detail.length > 0) {
          Text(this.detail)
            .fontSize(DesignConstants.FONT.SIZE.XS)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
            .fontColor(AppThemeManager.getPaletteById(this.resolvedThemeId).textSecondary)
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
        }
      }
      .alignItems(HorizontalAlign.Start)
      .layoutWeight(1)

      if (this.value.length > 0) {
        Text(this.value)
          .fontSize(DesignConstants.FONT.SIZE.XS)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .fontColor(AppThemeManager.getPaletteById(this.resolvedThemeId).textSecondary)
      }

      LucideIcon({
        icon: AppIcon.ARROW_RIGHT,
        iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
        color: AppThemeManager.getPaletteById(this.resolvedThemeId).textSecondary,
        overrideThemeId: this.resolvedThemeId
      })
    }
    .width('100%')
    .padding({
      left: DesignConstants.SPACING.SM, right: DesignConstants.SPACING.SM, // 外层 ListGroup 8 + 内层 8 = 16
      top: DesignConstants.SPACING.MD, bottom: DesignConstants.SPACING.MD
    })
    // 分组语言：软岛卡内行间用 gap（ListGroup），行本身不再画底线（divider 参数保留兼容）
    .border({ width: 0 })
    .scale(this.pressed ? { x: 0.985, y: 0.985 } : { x: 1, y: 1 })
    .animation({ curve: curves.springMotion(
      DesignConstants.INTERACTION.SPRING_RESPONSE_PRESS,
      DesignConstants.INTERACTION.SPRING_DAMPING_PRESS
    ) })
    .onTouch((event: TouchEvent) => {
      if (event.type === TouchType.Down) {
        this.pressed = true;
      } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
        this.pressed = false;
      }
    })
    .onClick(() => { this.onTap(); })
  }
}
