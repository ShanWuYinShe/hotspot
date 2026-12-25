package com.hotspot.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.MailOutline
import androidx.compose.material.icons.filled.Place
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import coil.compose.AsyncImagePainter
import coil.request.ImageRequest
import com.hotspot.app.R
import com.hotspot.app.data.model.GroupItem
import com.hotspot.app.data.model.MomentItem
import com.hotspot.app.data.model.UserItem
import com.hotspot.app.ui.theme.AppShapes
import com.hotspot.app.ui.theme.Dimens
import com.hotspot.app.ui.theme.HotSpotTextStyles
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Spacing
import com.hotspot.app.ui.theme.Tokens
import com.hotspot.app.util.MediaUrls
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

// 附近模块（设计稿 87:4409 枢纽 / 87:4192 人 / 87:3798 群组 / 87:3995 瞬间）共用卡片与原语。
// 距离由后端下发，客户端只格式化展示；关注/加入的交互态由页面持有，卡片只做展示 + 回调。

private val DateChipFormatter = DateTimeFormatter.ofPattern("M月d日").withZone(ZoneId.systemDefault())

/** 距离标签：<1000m 显示 "Nm"，否则 "N.Nkm"；无距离返回 null（不展示假数据）。 */
fun nearbyDistanceLabel(meters: Double?): String? {
    val value = meters ?: return null
    return if (value < 1000) value.toInt().toString() + "m" else String.format("%.1fkm", value / 1000)
}

/** 瞬间日期胶囊：ISO → "10月29日"；解析失败回落相对时间。 */
fun nearbyMomentDate(createdAt: String?): String {
    if (createdAt.isNullOrBlank()) return ""
    return try {
        DateChipFormatter.format(Instant.parse(createdAt))
    } catch (_: Exception) {
        try {
            DateChipFormatter.format(java.time.OffsetDateTime.parse(createdAt).toInstant())
        } catch (_: Exception) {
            ""
        }
    }
}

/** 定位胶囊（设计稿：标题右侧「济源市南天门 · 5km 内」白色胶囊）。 */
@Composable
fun NearbyLocationChip(text: String, modifier: Modifier = Modifier) {
    val colors = HotSpotTheme.colors
    Row(
        modifier = modifier
            .clip(AppShapes.pill)
            .background(colors.island)
            .border(1.dp, colors.borderSubtle, AppShapes.pill)
            .padding(horizontal = Spacing.md2, vertical = Spacing.xs),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            imageVector = Icons.Filled.Place,
            contentDescription = null,
            modifier = Modifier.size(Dimens.icon2xs),
            tint = colors.textSecondary,
        )
        Spacer(Modifier.width(Spacing.xs))
        Text(
            text = text,
            // C92：11/400（Figma 附近各页副标 11/400；Web PageHeader subtitle text-xs）
            style = HotSpotTextStyles.caption,
            color = colors.textSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** 实时附近统计卡（设计稿 87:4409：icon + 实时附近 + 实时雷达 + 位置/范围 + 人/瞬间/在线）。 */
@Composable
fun NearbyStatsCard(
    subtitle: String,
    peopleCount: String,
    momentsCount: String,
    onlineCount: String,
    modifier: Modifier = Modifier,
) {
    val colors = HotSpotTheme.colors
    SystemCard(modifier = modifier, contentPadding = PaddingValues(Spacing.lg)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(colors.accentSoftBg),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Filled.Place,
                    contentDescription = null,
                    modifier = Modifier.size(Dimens.iconSm),
                    tint = colors.accent,
                )
            }
            Spacer(Modifier.width(Spacing.md))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "实时附近",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.textPrimary,
                    )
                    Spacer(Modifier.width(Spacing.sm))
                    Badge(text = "实时雷达", tone = BadgeTone.ONLINE, size = BadgeSize.SM)
                }
                Spacer(Modifier.height(2.dp))
                Text(
                    text = subtitle,
                    // C92：11/400（Figma 附近枢纽 11/400；Web HeroStats text-xs text-text-secondary）
                    style = HotSpotTextStyles.caption,
                    color = colors.textSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        Spacer(Modifier.height(Spacing.md))
        SoftDivider()
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
            NearbyStatItem(value = peopleCount, label = "人", tint = colors.textPrimary, modifier = Modifier.weight(1f))
            NearbyStatItem(value = momentsCount, label = "瞬间", tint = colors.textPrimary, modifier = Modifier.weight(1f))
            NearbyStatItem(value = onlineCount, label = "在线", tint = colors.online, modifier = Modifier.weight(1f))
        }
    }
}

@Composable
private fun NearbyStatItem(value: String, label: String, tint: Color, modifier: Modifier = Modifier) {
    val colors = HotSpotTheme.colors
    Column(modifier = modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            text = value,
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.SemiBold,
            color = tint,
        )
        Spacer(Modifier.height(2.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = colors.textSecondary,
        )
    }
}

/** 分区头（设计稿：标题 + 计数 + 右侧「查看全部 ›」）。 */
@Composable
fun NearbySectionHead(
    icon: Painter,
    title: String,
    count: Int?,
    onSeeAll: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val colors = HotSpotTheme.colors
    Row(
        modifier = modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            painter = icon,
            contentDescription = null,
            tint = colors.textSecondary,
            modifier = Modifier.size(16.dp),
        )
        Spacer(Modifier.width(Spacing.sm))
        Text(
            text = title,
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.SemiBold,
            color = colors.textPrimary,
        )
        if (count != null) {
            Spacer(Modifier.width(Spacing.sm))
            Text(
                text = count.toString(),
                style = MaterialTheme.typography.labelSmall,
                color = colors.textSecondary,
            )
        }
        Spacer(Modifier.weight(1f))
        if (onSeeAll != null) {
            Row(
                modifier = Modifier
                    .clip(AppShapes.compact)
                    .clickable(onClick = onSeeAll)
                    .padding(horizontal = Spacing.xs, vertical = Spacing.xs),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "查看全部",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.accent,
                )
                Icon(
                    painter = painterResource(R.drawable.ic_chevron_right),
                    contentDescription = null,
                    modifier = Modifier.size(Dimens.icon2xs),
                    tint = colors.accent,
                )
            }
        }
    }
}

/** 筛选胶囊行（设计稿：全部/摄影/户外/旅行/音乐/美食/阅读）。 */
@Composable
fun NearbyFilterChips(
    options: List<String>,
    selectedIndex: Int,
    onSelected: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = HotSpotTheme.colors
    LazyRow(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(Spacing.sm2),
        contentPadding = PaddingValues(horizontal = 2.dp),
    ) {
        itemsIndexed(options) { index, label ->
            val selected = index == selectedIndex
            Box(
                modifier = Modifier
                    .height(28.dp)
                    .clip(AppShapes.pill)
                    .background(if (selected) colors.accent else Color.Transparent)
                    .clickable { onSelected(index) }
                    .padding(horizontal = if (selected) 12.dp else Spacing.sm2),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                    color = if (selected) colors.textOnAccent else colors.textSecondary,
                )
            }
        }
    }
}

/** 关注胶囊（设计稿：关注 = accent 软底胶囊；已关注 = subtle 底）。 */
@Composable
fun NearbyFollowButton(
    following: Boolean,
    busy: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = HotSpotTheme.colors
    Row(
        modifier = modifier
            // C81：关注胶囊 32 高（对齐 Figma 人卡 70×32 / 群组卡 48×32 / 关系行 81×32）
            .height(Dimens.followPill)
            .clip(AppShapes.pill)
            .background(if (following) colors.subtle else colors.accentSoftBg)
            .clickable(enabled = !busy, onClick = onClick)
            .padding(horizontal = Spacing.md),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (!following) {
            Icon(
                imageVector = Icons.Filled.Add,
                contentDescription = null,
                modifier = Modifier.size(Dimens.iconXs),
                tint = colors.accent,
            )
            Spacer(Modifier.width(2.dp))
        }
        Text(
            text = if (following) "已关注" else "关注",
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Medium,
            color = if (following) colors.textSecondary else colors.textAccentOnSoft,
        )
    }
}

/** 附近的人 · 网格卡（设计稿 87:4192：标签/距离 → 头像 → 昵称 → 副标题 → 关注）。 */
@Composable
fun NearbyUserCard(
    user: UserItem,
    following: Boolean,
    followBusy: Boolean,
    onToggleFollow: () -> Unit,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
) {
    val colors = HotSpotTheme.colors
    val label = user.tags.firstOrNull()?.let { "#$it" } ?: "#热点邻居"
    Box(
        modifier = modifier
            .shadow(1.dp, AppShapes.card, ambientColor = colors.shadowDark, spotColor = colors.shadowDark)
            .clip(AppShapes.card)
            .background(colors.island)
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(Spacing.md),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .clip(AppShapes.pill)
                        .background(colors.subtle)
                        .padding(horizontal = Spacing.sm2, vertical = 2.dp),
                ) {
                    Text(
                        text = label,
                        // C80：标签 10px Regular（对齐 Figma 1299:3191：10 / 400 / 行高 15）
                        style = TextStyle(
                            fontSize = Tokens.FontSize.xxs.sp,
                            lineHeight = 15.sp,
                            fontWeight = FontWeight.Normal,
                        ),
                        color = colors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Spacer(Modifier.weight(1f))
                val distance = nearbyDistanceLabel(user.location?.distance)
                if (distance != null) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(5.dp).clip(CircleShape).background(colors.accent))
                        Spacer(Modifier.width(Spacing.xs))
                        Text(
                            text = distance,
                            // C80：距离 10px Regular（对齐 Figma 1299:3192：10 / 400 / 行高 15）
                            style = TextStyle(
                                fontSize = Tokens.FontSize.xxs.sp,
                                lineHeight = 15.sp,
                                fontWeight = FontWeight.Normal,
                            ),
                            color = colors.textSecondary,
                        )
                    }
                }
            }
            Spacer(Modifier.height(Spacing.md2))
            Avatar(
                name = user.user.nickname,
                imageUrl = user.user.avatarUrl,
                // C80：头像 48（对齐 Figma 1299:3196）
                size = Dimens.avatarMd,
            )
            Spacer(Modifier.height(Spacing.sm))
            Text(
                text = user.user.nickname.ifBlank { "匿名用户" },
                // C80：昵称 12px Bold / 行高 17（对齐 Figma 1299:3200：12 / 700 / 17.1）
                style = TextStyle(
                    fontSize = Tokens.FontSize.sm.sp,
                    lineHeight = 17.sp,
                    fontWeight = FontWeight.Bold,
                ),
                color = colors.textPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(2.dp))
            Text(
                text = user.bio?.takeIf { it.isNotBlank() } ?: "热点邻居",
                // C80：副标题 10px Regular / 行高 15（对齐 Figma 1299:3201：10 / 400 / 15）
                style = TextStyle(
                    fontSize = Tokens.FontSize.xxs.sp,
                    lineHeight = 15.sp,
                    fontWeight = FontWeight.Normal,
                ),
                color = colors.textSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(Spacing.md))
            NearbyFollowButton(following = following, busy = followBusy, onClick = onToggleFollow)
        }
    }
}

/** 附近的人 · 行（枢纽预览用：头像 + 昵称/距离 + 关注）。 */
@Composable
fun NearbyUserRow(
    user: UserItem,
    following: Boolean,
    followBusy: Boolean,
    onToggleFollow: () -> Unit,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
) {
    val colors = HotSpotTheme.colors
    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(vertical = Spacing.sm),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Avatar(
            name = user.user.nickname,
            imageUrl = user.user.avatarUrl,
            // C85：枢纽行式条头像 44（Figma 移动端枢纽行式条 44×44；名片卡仍用 avatarMd 48）
            size = Dimens.avatarRow,
            // C90：行式条头像 1px accent-border-soft 描边（Figma 1299:3391）
            ring = true,
        )
        Spacer(Modifier.width(Spacing.md))
        Column(Modifier.weight(1f)) {
            Text(
                text = user.user.nickname.ifBlank { "匿名用户" },
                // C85：昵称 12·500（原 bodyLarge 14px；对齐 Figma 行式条 12px/500）
                style = TextStyle(
                    fontSize = Tokens.FontSize.sm.sp,
                    lineHeight = 17.sp,
                    fontWeight = FontWeight.Medium,
                ),
                color = colors.textPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            val distance = nearbyDistanceLabel(user.location?.distance)
            if (distance != null) {
                Text(
                    text = distance,
                    // C85：距离 11·400（原 labelSmall 11·500；Figma 行式条距离为 11px/400）
                    style = TextStyle(
                        fontSize = Tokens.FontSize.xs.sp,
                        lineHeight = 15.sp,
                        fontWeight = FontWeight.Normal,
                    ),
                    color = colors.textSecondary,
                )
            }
        }
        NearbyFollowButton(following = following, busy = followBusy, onClick = onToggleFollow)
    }
}

/** 附近群组 · 网格卡（设计稿 87:3798：封面/首字 + 分类胶囊 + 群名 + 成员/距离 + 加入）。 */
@Composable
fun NearbyGroupCard(
    group: GroupItem,
    joined: Boolean,
    pending: Boolean,
    busy: Boolean,
    onClick: () -> Unit,
    onJoin: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = HotSpotTheme.colors
    val avatarUrl = MediaUrls.absolute(group.group.avatarUrl)
    Box(
        modifier = modifier
            .shadow(1.dp, AppShapes.card, ambientColor = colors.shadowDark, spotColor = colors.shadowDark)
            .clip(AppShapes.card)
            .background(colors.island)
            .clickable(onClick = onClick),
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(96.dp)
                    .background(colors.subtle),
                contentAlignment = Alignment.Center,
            ) {
                if (avatarUrl != null) {
                    AsyncImage(
                        model = ImageRequest.Builder(LocalContext.current).data(avatarUrl).crossfade(true).build(),
                        contentDescription = group.group.name,
                        modifier = Modifier.fillMaxSize(),
                        contentScale = ContentScale.Crop,
                    )
                } else {
                    Text(
                        text = group.group.name.trim().take(1).ifEmpty { "群" },
                        style = MaterialTheme.typography.headlineMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.accent,
                    )
                }
                // 分类胶囊（深色，对齐设计稿左上的「摄影/户外/其他」徽章）
                // C83：胶囊高 20 / 文字 10px（对齐 Figma 群组卡分类胶囊 40×20、文字 10px）
                Box(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(Spacing.sm)
                        .height(20.dp)
                        .clip(AppShapes.pill)
                        .background(colors.textPrimary)
                        .padding(horizontal = Spacing.sm2),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = group.tags.firstOrNull() ?: "其他",
                        style = TextStyle(
                            fontSize = Tokens.FontSize.xxs.sp,
                            lineHeight = 15.sp,
                            fontWeight = FontWeight.Medium,
                        ),
                        color = colors.island,
                        maxLines = 1,
                    )
                }
                // 加入状态点（设计稿右上圆点：已加入 = online 实心）
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(Spacing.sm)
                        .size(10.dp)
                        .clip(CircleShape)
                        .background(if (joined) colors.online else colors.textPrimary.copy(alpha = 0.35f)),
                )
            }
            Column(Modifier.padding(Spacing.md)) {
                Text(
                    text = group.group.name.ifBlank { "未命名群组" },
                    style = MaterialTheme.typography.bodyLarge,
                    fontWeight = FontWeight.SemiBold,
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(Spacing.xs))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = group.group.membersCount.toString() + " 位成员",
                        // C92：11/400（Figma 附近群组卡成员 11/400 次色）
                        style = HotSpotTextStyles.caption,
                        color = colors.textSecondary,
                    )
                    Spacer(Modifier.weight(1f))
                    val distance = nearbyDistanceLabel(group.location?.distance)
                    if (distance != null) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Filled.Place,
                                contentDescription = null,
                                modifier = Modifier.size(Dimens.icon2xs),
                                // C92：距离 accent 色（Figma 群组卡距离 11/400 accent；Web GroupCard 距离 text-accent-default）
                                tint = colors.accent,
                            )
                            Spacer(Modifier.width(2.dp))
                            Text(
                                text = distance,
                                style = HotSpotTextStyles.caption,
                                color = colors.accent,
                            )
                        }
                    }
                }
                Spacer(Modifier.height(Spacing.sm))
                // C83：加入胶囊固定高 32（对齐 Figma 群组卡加入钮 48×32；原为 padding 驱动 ≈25）
                // C125：宽度回到画布 48×32（Figma 1299:3013），不再通栏铺满卡片；右对齐与画布一致
                Box(
                    modifier = Modifier
                        .align(Alignment.End)
                        .width(48.dp)
                        .height(Dimens.joinPill)
                        .clip(AppShapes.pill)
                        .background(
                            when {
                                joined -> colors.subtle
                                else -> colors.accentSoftBg
                            },
                        )
                        .clickable(enabled = !joined && !pending && !busy, onClick = onJoin),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = when {
                            joined -> "已加入"
                            pending -> "已申请"
                            else -> "加入"
                        },
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Medium,
                        color = when {
                            joined -> colors.textSecondary
                            else -> colors.textAccentOnSoft
                        },
                    )
                }
            }
        }
    }
}

/** 附近瞬间 · 网格卡（设计稿 87:3995：日期胶囊 + 图/文 + 作者 + 互动计数）。 */

/** 附近群组叶子页 · 列表卡（设计稿 87:3798）：圆形首字头像 + 分类/状态角标 + 成员/距离 + 小号加入按钮。
 *  与枢纽页的封面卡（NearbyGroupCard）区分：叶子页信息更紧凑，加入按钮右对齐而非通栏。 */
@Composable
fun NearbyGroupListCard(
    group: GroupItem,
    joined: Boolean,
    pending: Boolean,
    busy: Boolean,
    onClick: () -> Unit,
    onJoin: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = HotSpotTheme.colors
    Box(
        modifier = modifier
            .shadow(1.dp, AppShapes.card, ambientColor = colors.shadowDark, spotColor = colors.shadowDark)
            .clip(AppShapes.card)
            .background(colors.island)
            .clickable(onClick = onClick),
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(104.dp),
            ) {
                Box(
                    modifier = Modifier
                        .align(Alignment.Center)
                        .size(64.dp)
                        .clip(CircleShape)
                        .background(colors.accentSoftBg),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = group.group.name.trim().take(1).ifEmpty { "群" },
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.accent,
                    )
                }
                Box(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(Spacing.sm)
                        .clip(AppShapes.pill)
                        .background(colors.textPrimary)
                        .padding(horizontal = Spacing.sm2, vertical = 2.dp),
                ) {
                    Text(
                        text = group.tags.firstOrNull() ?: "其他",
                        // C92：10/500（Figma 附近群组卡分类胶囊 10/500，对齐 NearbyGroupCard 同行口径）
                        style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),
                        color = colors.island,
                    )
                }
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(Spacing.sm)
                        .size(10.dp)
                        .clip(CircleShape)
                        .background(if (joined) colors.online else colors.textPrimary.copy(alpha = 0.35f)),
                )
            }
            Column(Modifier.padding(Spacing.md)) {
                Text(
                    text = group.group.name.ifBlank { "未命名群组" },
                    style = MaterialTheme.typography.bodyLarge,
                    fontWeight = FontWeight.SemiBold,
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(Spacing.xs))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = group.group.membersCount.toString() + " 人",
                        // C92：11/400（Figma 附近群组卡成员 11/400 次色）
                        style = HotSpotTextStyles.caption,
                        color = colors.textSecondary,
                    )
                    Spacer(Modifier.weight(1f))
                    val distance = nearbyDistanceLabel(group.location?.distance)
                    if (distance != null) {
                        Icon(
                            imageVector = Icons.Filled.Place,
                            contentDescription = null,
                            modifier = Modifier.size(Dimens.icon2xs),
                            // C92：距离 accent 色（Figma 群组卡距离 11/400 accent；Web GroupCard 距离 text-accent-default）
                            tint = colors.accent,
                        )
                        Spacer(Modifier.width(2.dp))
                        Text(
                            text = distance,
                            style = HotSpotTextStyles.caption,
                            color = colors.accent,
                        )
                    }
                }
                Spacer(Modifier.height(Spacing.sm))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    Box(
                        modifier = Modifier
                            .widthIn(min = 72.dp)
                            .clip(AppShapes.pill)
                            .background(if (joined) colors.subtle else colors.accentSoftBg)
                            .clickable(enabled = !joined && !pending && !busy, onClick = onJoin)
                            .padding(horizontal = Spacing.md, vertical = Spacing.xs),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = when {
                                joined -> "已加入"
                                pending -> "已申请"
                                else -> "加入"
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = if (joined) colors.textSecondary else colors.accent,
                        )
                    }
                }
            }
        }
    }
}
@Composable
fun NearbyMomentCard(
    moment: MomentItem,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    onAuthorClick: (() -> Unit)? = null,
) {
    val colors = HotSpotTheme.colors
    val imageUrl = MediaUrls.absolute(moment.images.firstOrNull()?.url)
    var imageFailed by remember(imageUrl) { mutableStateOf(false) }
    val showImage = imageUrl != null && !imageFailed
    Box(
        modifier = modifier
            .shadow(1.dp, AppShapes.card, ambientColor = colors.shadowDark, spotColor = colors.shadowDark)
            .clip(AppShapes.card)
            .background(colors.island)
            .clickable(onClick = onClick),
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(4f / 5f)
                    .background(if (showImage) colors.subtle else colors.island),
            ) {
                if (showImage) {
                    AsyncImage(
                        model = ImageRequest.Builder(LocalContext.current).data(imageUrl).crossfade(true).build(),
                        contentDescription = moment.description.ifBlank { "瞬间图片" },
                        modifier = Modifier.fillMaxSize(),
                        contentScale = ContentScale.Crop,
                        onState = { state ->
                            if (state is AsyncImagePainter.State.Error) imageFailed = true
                        },
                    )
                } else {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(Spacing.md),
                    ) {
                        Icon(
                            painter = painterResource(R.drawable.ic_quote),
                            contentDescription = null,
                            modifier = Modifier.size(Dimens.iconXs),
                            tint = colors.accent,
                        )
                        Spacer(Modifier.height(Spacing.sm2))
                        // C94：文字卡正文 12/500（Figma 附近瞬间正文 12/500）
                        Text(
                            text = moment.description.ifBlank { "（无描述）" },
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.Medium,
                            color = colors.textPrimary,
                            maxLines = 6,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                val date = nearbyMomentDate(moment.createdAt)
                if (date.isNotBlank()) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .padding(Spacing.sm)
                            .clip(AppShapes.pill)
                            .background(colors.textPrimary.copy(alpha = 0.82f))
                            .padding(horizontal = Spacing.sm2, vertical = 2.dp),
                    ) {
                        Text(
                            text = date,
                            // C92：10/500（Figma 附近瞬间日期角标 10/500）
                            style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),
                            color = colors.island,
                        )
                    }
                }
            }
            Column(Modifier.padding(Spacing.md)) {
                Row(
                    modifier = Modifier.then(
                        if (onAuthorClick != null) Modifier.clickable { onAuthorClick() } else Modifier,
                    ),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Avatar(
                        name = moment.user.nickname,
                        imageUrl = moment.user.avatarUrl,
                        size = 20.dp,
                    )
                    Spacer(Modifier.width(Spacing.xs))
                    Text(
                        text = moment.user.nickname.ifBlank { "匿名用户" },
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                }
                Spacer(Modifier.height(Spacing.sm2))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        imageVector = Icons.Filled.Favorite,
                        contentDescription = null,
                        modifier = Modifier.size(14.dp),
                        tint = colors.textSecondary,
                    )
                    Spacer(Modifier.width(2.dp))
                    Text(
                        text = moment.likeCount.toString(),
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.textSecondary,
                    )
                    Spacer(Modifier.width(Spacing.md))
                    Icon(
                        imageVector = Icons.Filled.MailOutline,
                        contentDescription = null,
                        modifier = Modifier.size(14.dp),
                        tint = colors.textSecondary,
                    )
                    Spacer(Modifier.width(2.dp))
                    Text(
                        text = moment.commentsCount.toString(),
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.textSecondary,
                    )
                }
            }
        }
    }
}
