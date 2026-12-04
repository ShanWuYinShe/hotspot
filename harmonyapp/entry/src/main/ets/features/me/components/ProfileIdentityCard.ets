/**
 * ProfileIdentityCard —— 个人中心身份卡（对齐 Android MeProfileCard / Figma 87:3393）
 *
 * 结构：
 *   卡内 padding lg → 头像 68 + 昵称 20/600 + handle 11（垂直居中同行）
 *   → 简介 12（最多 3 行）+ 位置行（MapPin 14 + 11）
 *   → 三列统计（数字 24/600 + 标签 11）
 *   → 动作整行（编辑资料 primary + 设置 soft，等宽 42 高）
 *
 * 无封面带、无头像压边环：Android/Figma 资料卡均直接以头像行起卡。
 */

import { DesignConstants, lineHeightFor, textLineHeight } from '../../../constants/DesignConstants';
import { AppIcon } from '../../../components/SystemIcon';
import { LucideIcon } from '../../../components/LucideIcon';
import { SystemAvatar } from '../../../components/SystemAvatar';
import { SystemButton } from '../../../components/SystemButton';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { formatCount } from '../../../core/utils/FormatUtil';
import { DEFAULT_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';

interface ProfileMetricItem {
  label: string;
  value: number;
}

@Component
export struct ProfileIdentityCard {
  @Prop resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;
  @Prop avatarUrl: string = '';
  @Prop nickname: string = '';
  @Prop locationName: string = '';
  @Prop bio: string = '';
  @Prop momentsCount: number = 0;
  @Prop followersCount: number = 0;
  @Prop groupsCount: number = 0;
  onEditProfile: () => void = () => {};
  onOpenSettings: () => void = () => {};

  private getPalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  @Builder
  private metricColumn(metric: ProfileMetricItem, showDivider: boolean) {
    Column({ space: DesignConstants.SPACING.SM }) {
      Text(formatCount(metric.value))
        // web text-2xl(24) font-semibold leading-none tabular-nums
        .fontSize(DesignConstants.FONT.SIZE.XXL)
        .lineHeight(DesignConstants.FONT.SIZE.XXL)
        .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
        .fontColor(this.getPalette().textPrimary)
      Text(metric.label)
        .fontSize(DesignConstants.FONT.SIZE.XS)
        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
        .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
        .fontColor(this.getPalette().textSecondary)
    }
    .layoutWeight(1)
    .alignItems(HorizontalAlign.Center)
    .justifyContent(FlexAlign.Center)
    .padding({
      left: DesignConstants.SPACING.LG,
      right: DesignConstants.SPACING.LG
    })
  }

  build() {
    Column() {
      Column() {
        // ===== 身份行：头像压封面 + 昵称/handle（底对齐） =====
        Row({ space: DesignConstants.SPACING.LG }) {
          SystemAvatar({
            avatarUrl: this.avatarUrl,
            name: this.nickname,
            avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.PROFILE,
            shape: 'circle',
            decorative: true
          })

          Column({ space: DesignConstants.SPACING.HALF }) {
            Text(this.nickname || '未设置昵称')
              .fontSize(DesignConstants.FONT.SIZE.XL)
              .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XL))
              .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
              .fontColor(this.getPalette().textPrimary)
              .maxLines(1)
              .textOverflow({ overflow: TextOverflow.Ellipsis })
            if (this.nickname) {
              Text(`@${this.nickname}`)
                .fontSize(DesignConstants.FONT.SIZE.XS)
                .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
                .fontColor(this.getPalette().textSecondary)
                .maxLines(1)
                .textOverflow({ overflow: TextOverflow.Ellipsis })
            }
          }
          .alignItems(HorizontalAlign.Start)
          .layoutWeight(1)
        }
        .width('100%')
        .alignItems(VerticalAlign.Center)

        // ===== 简介（12 / leading-relaxed） =====
        if (this.bio) {
          Text(this.bio)
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.SM, 1.625))
            .fontColor(this.getPalette().textSecondary)
            .maxLines(3)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
            .width('100%')
            .margin({ top: DesignConstants.SPACING.MD })
        }

        // ===== 位置 =====
        Row({ space: DesignConstants.SPACING.SM2 }) {
          LucideIcon({
            icon: AppIcon.LOCATION,
            iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
            color: this.getPalette().accentBackground
          })
          Text(this.locationName || '未设置位置')
            .fontSize(DesignConstants.FONT.SIZE.XS)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
            .fontColor(this.getPalette().textSecondary)
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
        }
        .alignItems(VerticalAlign.Center)
        .margin({ top: DesignConstants.SPACING.MD2 })

        // ===== 发丝线 + 三列统计（web border-t mt-4 pt-4） =====
        Column() {
          Row() {
            this.metricColumn({ label: '瞬间', value: this.momentsCount }, false)
            this.metricColumn({ label: '粉丝', value: this.followersCount }, true)
            this.metricColumn({ label: '群组', value: this.groupsCount }, true)
          }
          .width('100%')
          .alignItems(VerticalAlign.Center)
        }
        .width('100%')
        .padding({ top: DesignConstants.SPACING.LG })
        .margin({ top: DesignConstants.SPACING.LG })

        // ===== 动作行：编辑资料 primary + 设置 soft（web 卡内底部整行） =====
        Row({ space: DesignConstants.SPACING.SM }) {
          Column() {
            SystemButton({
              label: '编辑资料',
              icon: AppIcon.EDIT,
              showIcon: true,
              variant: 'primary',
              buttonSize: 'default',
              fullWidth: true,
              onPress: () => { this.onEditProfile(); }
            })
          }
          .layoutWeight(1)

          Column() {
            SystemButton({
              label: '设置',
              icon: AppIcon.SETTINGS,
              showIcon: true,
              variant: 'surface',
              buttonSize: 'default',
              fullWidth: true,
              onPress: () => { this.onOpenSettings(); }
            })
          }
          .layoutWeight(1)
        }
        .width('100%')
        .alignItems(VerticalAlign.Center)
        .margin({ top: DesignConstants.SPACING.LG })
      }
      .width('100%')
      .alignItems(HorizontalAlign.Start)
      .padding({
        top: DesignConstants.SPACING.LG,
        left: DesignConstants.SPACING.LG,
        right: DesignConstants.SPACING.LG,
        bottom: DesignConstants.SPACING.LG
      })
    }
    .width('100%')
    .alignItems(HorizontalAlign.Start)
    .borderRadius(DesignConstants.SHAPE.CARD)
    .backgroundColor(this.getPalette().surfaceIsland)
    .shadow(this.getPalette().surfaceShadow)
    .clip(true)
  }
}
