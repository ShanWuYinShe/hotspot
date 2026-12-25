package com.hotspot.app.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.hotspot.app.AppContainer
import com.hotspot.app.R
import com.hotspot.app.data.api.ApiResult
import com.hotspot.app.navigation.Routes
import com.hotspot.app.ui.theme.AppShapes
import com.hotspot.app.ui.theme.Dimens
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Tokens
import com.hotspot.app.ui.theme.Spacing

private data class BottomNavItem(
    val route: String,
    val label: String,
    @DrawableRes val iconRes: Int,
    val primary: Boolean = false,
)

/** 悬浮 Dock 留白（左右 14 / 底部 max(安全区, 设备下限)，下限见 rememberBottomSafeFloor：手机 34 / 平板 20）。 */
private val DockSideInset = 14.dp
/** 岛体左右内距：命中区不贴圆角边；面板高度固定，纵向不留内距。 */
private val DockIslandPadding = 6.dp
private val DockIndicatorWidth = 14.dp
private val DockIndicatorHeight = 3.dp
private val DockFabSize = 48.dp
private val DockBadgeGap = 2.dp
private val DockBadgeMinWidth = 16.dp

/**
 * 底部 5 tab：首页 / 附近 / 发布(+) / 消息 / 我的。
 * 形态对齐设计稿「底部导航」522:2 与 Web MobilePortrait 悬浮岛：
 * 页面底部左右 14 留白 + 底部 max(系统导航栏 inset, 设备下限 34/20) 留白，岛体为圆角矩形（20 圆角，与内容卡同档）、
 * 面板高 [Dimens.bottomNavHeight]（60，三端统一）/ 玻璃底 / 发丝边 / 抬升投影；
 * 中心「发布」为 48 圆钮（无文字，对齐 Web 中心 FAB）；其余 tab 为 24 图标 + 11fp 标签 + 选中指示条。
 */
@Composable
fun BottomNav(
    currentRoute: String?,
    onNavigate: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = HotSpotTheme.colors
    // 线框图标（Lucide 语义 home / compass / plus / message-circle / circle-user），
    // 与设计稿「底部导航」522:2 及 Web MobilePortrait 的图标族一致；禁止用 Material Filled 图标。
    var chatUnread by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) {
        when (val result = AppContainer.systemRepository.bootstrapChatUnread()) {
            is ApiResult.Ok -> chatUnread = result.data
            is ApiResult.Err -> Unit
        }
    }
    val items = listOf(
        BottomNavItem(Routes.HOME, "首页", R.drawable.ic_nav_home),
        BottomNavItem(Routes.NEARBY, "附近", R.drawable.ic_nav_nearby),
        BottomNavItem(Routes.PUBLISH, "发布", R.drawable.ic_nav_publish, primary = true),
        BottomNavItem(Routes.MESSAGES, "消息", R.drawable.ic_nav_messages),
        BottomNavItem(Routes.ME, "我的", R.drawable.ic_nav_me),
    )
    // 底部安全区由系统提供：取系统导航栏 inset 与设备下限（手机 34 / 平板 20）的较大值；系统更大时取系统值，不写死总高
    val navBarBottom = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    val bottomFloor = rememberBottomSafeFloor()
    val bottomGap = if (navBarBottom > bottomFloor) navBarBottom else bottomFloor
    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(
                start = DockSideInset,
                end = DockSideInset,
                bottom = bottomGap,
            ),
        // C123：Dock 面板宽度由内容决定（≤ Dimens.dockPanelWidth），不再随屏宽拉长——
        // 面板在屏宽方向居中，宽屏（平板）上仍是 360dp 孤岛，而不是 806dp 通栏。
        contentAlignment = Alignment.Center,
    ) {
        Row(
            modifier = Modifier
                // 宽度上限 = 内容推导的面板宽（360dp）；窄屏时收缩到可用宽，槽位等分缩小。
                .widthIn(max = Dimens.dockPanelWidth)
                .shadow(
                    elevation = 12.dp,
                    shape = AppShapes.card,
                    ambientColor = colors.shadowDark,
                    spotColor = colors.shadowDark,
                )
                .clip(AppShapes.card)
                .background(colors.island.copy(alpha = colors.island.alpha * 0.95f))
                .border(1.dp, colors.border.copy(alpha = colors.border.alpha * 0.7f), AppShapes.card)
                .height(Dimens.bottomNavHeight)
                .padding(horizontal = DockIslandPadding),
            verticalAlignment = Alignment.CenterVertically,
            // C123：槽位由 weight 等分「已封顶的面板宽」，不再用 SpaceEvenly 把固定规格图标摊到整屏宽。
        ) {
            items.forEach { item ->
                BottomNavItemView(
                    badgeCount = if (item.route == Routes.MESSAGES) chatUnread else 0,
                    item = item,
                    selected = Routes.isTabActive(item.route, currentRoute),
                    onClick = { onNavigate(item.route) },
                    // C123：FAB 为固定 56 块（48 圆钮 + 左右各 4），其余 4 个导航槽位等分剩余宽度
                    // （面板 360 → 每槽 73），槽位节度三端一致。
                    modifier = if (item.primary) {
                        Modifier.width(Dimens.dockFabBlockWidth)
                    } else {
                        Modifier.weight(1f)
                    },
                )
            }
        }
    }
}

@Composable
private fun BottomNavItemView(
    item: BottomNavItem,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    badgeCount: Int = 0,
) {
    val colors = HotSpotTheme.colors
    val tint = if (selected) colors.accent else colors.navContent
    Column(
        modifier = modifier
            .fillMaxHeight()
            .clip(RoundedCornerShape(12.dp))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            ),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        if (item.primary) {
            // 中心发布：48 圆钮（对齐设计稿 522:2 / Web size-12 FAB），无文字
            Box(
                modifier = Modifier
                    .size(DockFabSize)
                    .shadow(
                        elevation = 8.dp,
                        shape = CircleShape,
                        ambientColor = colors.accent,
                        spotColor = colors.accent,
                    )
                    .clip(CircleShape)
                    .background(colors.accent),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painter = painterResource(item.iconRes),
                    contentDescription = "发布",
                    modifier = Modifier.size(Dimens.iconSm),
                    tint = colors.textOnAccent,
                )
            }
        } else {
            Box(modifier = Modifier.size(Dimens.iconMd)) {
                Icon(
                    painter = painterResource(item.iconRes),
                    contentDescription = null,
                    modifier = Modifier.size(Dimens.iconMd),
                    tint = tint,
                )
                if (badgeCount > 0) {
                    Badge(
                        text = if (badgeCount > 99) "99+" else badgeCount.toString(),
                        tone = BadgeTone.SOLID,
                        size = BadgeSize.DOCK,
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .offset(x = Dimens.iconMd + DockBadgeGap)
                            .defaultMinSize(minWidth = DockBadgeMinWidth),
                    )
                }
            }
            Spacer(Modifier.height(Spacing.xs))
            Text(
                text = item.label,
                style = MaterialTheme.typography.labelSmall,
                fontSize = Tokens.FontSize.sm.sp,
                lineHeight = Tokens.FontSize.sm.sp,
                // C104：未选中 500（Figma Dock 11/500 / Web NavTab font-medium / 鸿蒙 PhoneLayout MEDIUM）；选中保持 600 + 指示条
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                color = tint,
                maxLines = 1,
            )
            // 选中指示条在「图标 + 文字」下方（设计稿 底部导航 522:2：label 下方 14x3 短横条），
            // 形状线索不依赖颜色（design-system §18）；未选中保留同尺寸占位避免文字跳动。
            Spacer(Modifier.height(Spacing.xs))
            Box(
                modifier = Modifier
                    .width(DockIndicatorWidth)
                    .height(DockIndicatorHeight)
                    .background(if (selected) colors.accent else Color.Transparent, AppShapes.pill),
            )
        }
    }
}
