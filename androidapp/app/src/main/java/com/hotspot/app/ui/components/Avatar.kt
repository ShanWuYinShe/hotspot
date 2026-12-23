package com.hotspot.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import coil.request.ImageRequest
import com.hotspot.app.ui.theme.Dimens
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Tokens
import com.hotspot.app.util.MediaUrls
import kotlin.math.max

/**
 * 头像占位首字字号（sp）：直径 × 比例，下限 14sp。
 *
 * 与前端 shared/Avatar.svelte（max(--cst-avatar-initial-min, 直径×--cst-avatar-initial-ratio)）、
 * 鸿蒙 SystemAvatar（max(FONT.SIZE.MD, size × ICON_GLYPH_RATIO)）、设计稿（88px 圆内 36px）同口径：
 * 大头像的首字随直径放大，小头像不缩到不可读。token 由 Web CSS 生成（见 Tokens.Avatar）。
 * 纯函数以便单测锁定口径（AvatarInitialFontSizeTest）。
 */
fun avatarInitialFontSizeSp(diameterDp: Float): Float {
    if (diameterDp.isNaN()) return Tokens.Avatar.initialMin
    return max(Tokens.Avatar.initialMin, diameterDp * Tokens.Avatar.initialRatio)
}

/**
 * 头像：首字母占位层始终渲染（有 name 取首字母；无 name 用占位符），图片 absolute 覆盖渐显；
 * 失败保留占位不闪烁（对齐前端 shared/Avatar 契约）。
 *
 * 首字字号 = 直径 × ratio，下限 initialMin（token 由 Web CSS --cst-avatar-initial-* 生成）：
 * 与前端 shared/Avatar.svelte、鸿蒙 SystemAvatar（max(FONT.SIZE.MD, size × ICON_GLYPH_RATIO)）、
 * 设计稿（88px 圆内 36px）同口径 —— 大头像的首字随直径放大，小头像不缩到不可读。
 */
@Composable
fun Avatar(
    name: String,
    imageUrl: String?,
    modifier: Modifier = Modifier,
    size: Dp = Dimens.avatarSm,
    shape: Shape = CircleShape,
    /** 行式条头像 1px 描边（C90：对齐 Figma 移动枢纽行式条 1299:3391 / Web Avatar ring）：1dp accentBorderSoft */
    ring: Boolean = false,
    contentDescription: String? = null,
) {
    val colors = HotSpotTheme.colors
    val initial = name.trim().take(1).ifEmpty { "?" }
    val absoluteUrl = MediaUrls.absolute(imageUrl)
    Box(
        modifier = modifier
            .size(size)
            .clip(shape)
            .background(colors.accentSoftBg),
        contentAlignment = Alignment.Center,
    ) {
        // 首字随直径缩放，下限 14sp；lineHeight 取 1.5 倍（与 titleMedium 的 21/14 同比）
        val initialFontSize = avatarInitialFontSizeSp(size.value).sp
        Text(
            text = initial,
            style = MaterialTheme.typography.titleMedium,
            fontSize = initialFontSize,
            lineHeight = initialFontSize * 1.5f,
            fontWeight = FontWeight.SemiBold,
            color = colors.textAccentOnSoft,
            maxLines = 1,
        )
        if (absoluteUrl != null) {
            AsyncImage(
                model = ImageRequest.Builder(LocalContext.current)
                    .data(absoluteUrl)
                    .crossfade(true)
                    .build(),
                contentDescription = contentDescription ?: name,
                modifier = Modifier
                    .size(size)
                    .clip(shape),
                contentScale = ContentScale.Crop,
            )
        }
        if (ring) {
            // 叠加层保证描边画在占位与图片之上；matchParentSize 不参与布局
            Box(
                modifier = Modifier
                    .matchParentSize()
                    .border(1.dp, colors.accentBorderSoft, shape),
            )
        }
    }
}
