package com.hotspot.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import coil.compose.AsyncImagePainter
import coil.request.ImageRequest
import com.hotspot.app.R
import com.hotspot.app.data.model.MomentItem
import com.hotspot.app.ui.theme.AppShapes
import com.hotspot.app.ui.theme.Dimens
import com.hotspot.app.ui.theme.HotSpotTextStyles
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Spacing
import com.hotspot.app.util.MediaUrls
import com.hotspot.app.util.TimeFormat

private val CommentBubbleIcon: ImageVector = ImageVector.Builder(
    name = "CommentBubble",
    defaultWidth = 24.dp,
    defaultHeight = 24.dp,
    viewportWidth = 24f,
    viewportHeight = 24f,
).apply {
    path(fill = SolidColor(Color.Black)) {
        moveTo(20f, 2f)
        horizontalLineTo(4f)
        curveTo(2.9f, 2f, 2f, 2.9f, 2f, 4f)
        verticalLineTo(22f)
        lineTo(6f, 18f)
        horizontalLineTo(20f)
        curveTo(21.1f, 18f, 22f, 17.1f, 22f, 16f)
        verticalLineTo(4f)
        curveTo(22f, 2.9f, 21.1f, 2f, 20f, 2f)
        close()
    }
}.build()

/**
 * 整卡图片卡（design-system §17 Image-first overlay card）：
 * 图片铺满整卡 + 底部遮罩承载描述/作者/操作行 + 无图走「文字优先海报」。
 * feed 档 4:5，网格档 3:4（同一视图只用一档）。
 */
@Composable
fun MomentCard(
    moment: MomentItem,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    aspectRatio: Float = 4f / 5f,
    onAuthorClick: (() -> Unit)? = null,
    likedByMe: Boolean = false,
    onToggleLike: (() -> Unit)? = null,
    /** 半宽网格卡的紧凑档：缩小头像/字号/内边距，隐藏位置徽标，避免 174dp 宽下重叠。 */
    compact: Boolean = false,
) {
    val colors = HotSpotTheme.colors
    // compact 档内距下限 10（Spacing.md2）：角标/作者行贴边距不低于 10，避免半宽卡内元素过度贴边
    val pad = if (compact) Spacing.md2 else Spacing.md
    val imageUrl = MediaUrls.absolute(moment.images.firstOrNull()?.url)
    // 图片 404/网络失败时与「无图」同口径降级为文字优先海报（对齐 Web MomentCard / 鸿蒙 NearbyImageCard），
    // 不能因 URL 仍存在而把整卡留成空白渐变 + 压图白字
    var imageFailed by remember(imageUrl) { mutableStateOf(false) }
    val hasImage = imageUrl != null
    val showImage = hasImage && !imageFailed
    Box(
        modifier = modifier
            .fillMaxWidth()
            .aspectRatio(aspectRatio)
            .clip(AppShapes.card)
            // 无图/加载失败：降级面 = cardFallback 三段渐变（起止色 + 卡面底），
            // 与鸿蒙 CardFallbackBackground、Web .surface-card-fallback 同口径同色值。
            .background(if (showImage) colors.subtle else colors.surface)
            .then(
                if (showImage) Modifier
                else Modifier.background(
                    Brush.linearGradient(
                        listOf(colors.cardFallbackStart, colors.cardFallbackMid, colors.surface)
                    )
                )
            )
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            )
            .hotSpotFocusRing(cornerRadius = 20.dp),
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
            // 底部遮罩：承载标题/作者/操作行（压图白字对比度硬约束）
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            0f to Color.Transparent,
                            0.52f to Color.Transparent,
                            1f to colors.overlayStrong,
                        ),
                    ),
            )
            // 顶部作者行局部遮罩
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(if (compact) 48.dp else 72.dp)
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(colors.overlayStrong, Color.Transparent),
                        ),
                    ),
            )
        } else {
            // 文字优先海报：保持卡位不变，读作文本卡而不是缺图骨架。
            // 不叠引号装饰（前景彩色引号与正文抢视觉重心；卡面水印压字会被判为「灰影费眼」），
            // 与 Web MomentCard / HomeFeedItem、鸿蒙 MomentFeedCard 同构。
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(if (compact) Spacing.sm else Spacing.lg2),
                verticalArrangement = Arrangement.Center,
            ) {
                Text(
                    text = moment.description.ifBlank { "内容已删除" },
                    style = if (compact) MaterialTheme.typography.labelMedium else MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Medium,
                    color = colors.textPrimary,
                    maxLines = if (compact) 4 else 5,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }

        // 顶部作者行（压图：头像 + 白字昵称/时间）
        Row(
            modifier = Modifier
                .align(Alignment.TopStart)
                .fillMaxWidth()
                .padding(pad)
                .then(if (onAuthorClick != null) Modifier.clickable { onAuthorClick() } else Modifier),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Avatar(
                name = moment.user.nickname,
                imageUrl = moment.user.avatarUrl,
                size = if (compact) 20.dp else 28.dp,
            )
            Spacer(Modifier.width(Spacing.sm))
            Column(Modifier.weight(1f)) {
                Text(
                    text = moment.user.nickname.ifBlank { "未知用户" },
                    style = if (compact) MaterialTheme.typography.labelSmall else MaterialTheme.typography.titleSmall,
                    // C93：compact 作者 11/500（Figma 首页信息流 11/500；非 compact 保持 SemiBold）
                    fontWeight = if (compact) FontWeight.Medium else FontWeight.SemiBold,
                    color = if (showImage) colors.contentInverse else colors.textPrimary,
                    maxLines = 1,
                )
                if (!compact) {
                    Text(
                        text = TimeFormat.relative(moment.createdAt),
                        style = MaterialTheme.typography.labelSmall,
                        color = if (showImage) colors.contentInverseMuted else colors.textSecondary,
                        maxLines = 1,
                    )
                }
            }
            val locationName = moment.location?.locationName
            val imageCount = moment.images.size
            if (!locationName.isNullOrBlank()) {
                if (compact) {
                    Text(
                        text = "· " + locationName,
                        // C93：10/400（Figma 首页信息流位置 10/400）
                        style = HotSpotTextStyles.micro,
                        color = if (showImage) colors.contentInverseMuted else colors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.widthIn(max = if (compact && imageCount > 1) 52.dp else 84.dp),
                    )
                } else {
                    MediaBadge(text = locationName)
                }
            }
            if (compact && imageCount > 1) {
                Spacer(Modifier.width(Spacing.xs))
                MediaBadge(text = "1/$imageCount")
            }
        }

        // 底部信息 + 操作行
        Column(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .fillMaxWidth()
                .padding(pad),
        ) {
            if (showImage) {
                Text(
                    text = moment.description.ifBlank { "内容已删除" },
                    // C93：正文 14/500（Figma 首页信息流卡片正文 14/500；原 compact 11/600 偏小偏重）
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = if (compact) FontWeight.Medium else FontWeight.SemiBold,
                    color = colors.contentInverse,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(if (compact) Spacing.xs else Spacing.sm))
            }
            if (compact) {
                val tag = moment.tags.firstOrNull()?.trim().orEmpty()
                if (tag.isNotEmpty()) {
                    Text(
                        text = "#" + tag,
                        // C93：10/500（Figma 首页信息流标签 10/500）
                        style = HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium),
                        color = if (showImage) colors.contentInverse else colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Spacer(Modifier.height(Spacing.xs))
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                ActionCount(
                    icon = Icons.Filled.Favorite,
                    count = moment.likeCount,
                    tint = if (likedByMe) colors.accent else if (showImage) colors.contentInverse else colors.textSecondary,
                    active = likedByMe,
                    onClick = onToggleLike,
                )
                Spacer(Modifier.width(if (compact) Spacing.md else Spacing.lg))
                ActionCount(
                    icon = CommentBubbleIcon,
                    count = moment.commentsCount,
                    tint = if (showImage) colors.contentInverse else colors.textSecondary,
                )
                if (compact) {
                    Spacer(Modifier.weight(1f))
                    Text(
                        text = TimeFormat.feedRelative(moment.createdAt),
                        // C93：10/400（Figma 首页信息流时间 10/400）
                        style = HotSpotTextStyles.micro,
                        color = if (showImage) colors.contentInverseMuted else colors.textSecondary,
                        maxLines = 1,
                    )
                } else {
                    Spacer(Modifier.width(Spacing.lg))
                    ActionCount(
                        icon = Icons.Filled.Share,
                        count = moment.sharesCount,
                        tint = if (showImage) colors.contentInverse else colors.textSecondary,
                    )
                }
            }
        }
    }
}

@Composable
private fun ActionCount(
    icon: ImageVector,
    count: Int,
    tint: Color,
    active: Boolean = false,
    onClick: (() -> Unit)? = null,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = if (onClick != null) {
            Modifier
                .heightIn(min = Dimens.minTouchTarget)
                .clip(AppShapes.pill)
                .clickable(onClick = onClick)
        } else {
            Modifier
        },
    ) {
        Icon(
            imageVector = icon,
            contentDescription = when {
                onClick == null -> null
                active -> "取消点赞"
                else -> "点赞瞬间"
            },
            modifier = Modifier.size(18.dp),
            tint = tint,
        )
        Spacer(Modifier.width(Spacing.xs))
        Text(
            text = count.toString(),
            style = MaterialTheme.typography.labelSmall,
            color = tint,
            maxLines = 1,
        )
    }
}
