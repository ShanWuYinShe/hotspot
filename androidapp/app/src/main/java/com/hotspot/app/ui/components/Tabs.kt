package com.hotspot.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.hotspot.app.ui.theme.AppShapes
import com.hotspot.app.ui.theme.Dimens
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Spacing

/**
 * 分段控制器（segmented）：accent 实底胶囊 + ✓ 图标 + semibold（design-system §18：
 * 选中态不得仅依赖颜色，灰度下仍可辨）。
 * 轨道高 [Dimens.tabBar]（34），选中块填满轨道内高、不留内距——三端统一规格：
 * 按钮与外框等高，外框不再比按钮高一圈（Web TabBar segmented / 鸿蒙 TabsPillGroup 同口径）。
 * 触控热区：轨道只有 34 高，选项的命中区纵向外扩到 [Dimens.minTouchTarget]（视觉尺寸不变），
 * 与 Web `hit-slop-y-44` / 鸿蒙 `responseRegion` 同口径。
 */
@Composable
fun SegmentedTabs(
    options: List<String>,
    selectedIndex: Int,
    onSelected: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = HotSpotTheme.colors
    val trackShape = RoundedCornerShape(percent = 50)
    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(Dimens.tabBar)
            // 轨道不加 clip：clip 会连带裁掉溢出轨道的触控热区；轨道形状由 background(shape) 绘制
            .background(colors.subtle, trackShape),
        // C74：选项间距 4（对齐 Web TabBar gap-1 / 鸿蒙 SPACING.XS / Figma 7 屏 gap 4）
        horizontalArrangement = Arrangement.spacedBy(Spacing.xs),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        options.forEachIndexed { index, label ->
            val selected = index == selectedIndex
            // 外层 = 热区壳：布局高仍为轨道高（fillMaxHeight），内部允许溢出并纵向撑到 44 后居中
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .wrapContentHeight(unbounded = true)
                    .heightIn(min = Dimens.minTouchTarget)
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                    ) { onSelected(index) },
                contentAlignment = Alignment.Center,
            ) {
                // 内层 = 视觉胶囊：填满轨道内高
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(Dimens.tabBar)
                        .clip(trackShape)
                        .background(if (selected) colors.accent else androidx.compose.ui.graphics.Color.Transparent, trackShape)
                        .hotSpotFocusRing(cornerRadius = 17.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = label,
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (selected) colors.textOnAccent else colors.textSecondary,
                            maxLines = 1,
                        )
                        if (selected) {
                            Spacer(Modifier.width(Spacing.xs))
                            Icon(
                                imageVector = Icons.Filled.Check,
                                contentDescription = null,
                                // C74：✓ 14×14（对齐 Web size-3.5 / 鸿蒙 ICON_SIZE_2XS / Figma 14×14）
                                modifier = Modifier.size(Dimens.icon2xs),
                                tint = colors.textOnAccent,
                            )
                        }
                    }
                }
            }
        }
    }
}

/** 筛选/分类胶囊（pills）：选中 accent-soft + accent 字 + semibold；可横滚。 */
@Composable
fun TabPills(
    options: List<String>,
    selectedIndex: Int,
    onSelected: (Int) -> Unit,
    modifier: Modifier = Modifier,
    minWidth: androidx.compose.ui.unit.Dp = 56.dp,
    horizontalPadding: androidx.compose.ui.unit.Dp = Spacing.md3,
) {
    val colors = HotSpotTheme.colors
    val shape = RoundedCornerShape(percent = 50)
    LazyRow(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(Spacing.sm),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 2.dp),
    ) {
        itemsIndexed(options) { index, label ->
            val selected = index == selectedIndex
            Box(
                modifier = Modifier
                    .height(Dimens.tabBar)
                    .widthIn(min = minWidth)
                    .clip(shape)
                    .background(if (selected) colors.accentSoftBg else colors.subtle, shape)
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                    ) { onSelected(index) }
                    .hotSpotFocusRing(cornerRadius = 17.dp)
                    .padding(horizontal = horizontalPadding),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                    color = if (selected) colors.textAccentOnSoft else colors.textSecondary,
                    maxLines = 1,
                )
            }
        }
    }
}
