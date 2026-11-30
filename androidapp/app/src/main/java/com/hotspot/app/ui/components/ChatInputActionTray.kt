package com.hotspot.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.hotspot.app.R
import com.hotspot.app.ui.theme.Dimens
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Spacing

/**
 * 聊天输入栏「更多」展开面板（对齐 Web #xxx 的折叠输入栏）：
 * 默认只露一个「更多」主按钮；语音/图片视频/文件收进本面板，点击后由调用方执行并收起。
 * 每项 48dp 高（触控下限），软底与输入栏同一 surface 背景，三端结构一致。
 */
@Composable
fun ChatInputActionTray(
    onVoice: () -> Unit,
    onMedia: () -> Unit,
    onFile: () -> Unit,
    voiceEnabled: Boolean = true,
    mediaEnabled: Boolean = true,
    fileEnabled: Boolean = true,
) {
    val colors = HotSpotTheme.colors
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(colors.surface)
            .padding(horizontal = Spacing.md, vertical = Spacing.xs),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(colors.surface)
                .border(1.dp, colors.borderSubtle, RoundedCornerShape(12.dp))
                .padding(Spacing.xs),
            horizontalArrangement = Arrangement.spacedBy(Spacing.sm),
        ) {
        ChatInputTrayAction(
            iconRes = R.drawable.ic_mic,
            label = "语音",
            modifier = Modifier.weight(1f),
            enabled = voiceEnabled,
            onClick = onVoice,
        )
        ChatInputTrayAction(
            iconRes = R.drawable.ic_action_gallery,
            label = "图片 / 视频",
            modifier = Modifier.weight(1f),
            enabled = mediaEnabled,
            onClick = onMedia,
        )
        ChatInputTrayAction(
            iconRes = R.drawable.ic_action_file,
            label = "文件",
            modifier = Modifier.weight(1f),
            enabled = fileEnabled,
            onClick = onFile,
        )
        }
    }
}

@Composable
private fun ChatInputTrayAction(
    iconRes: Int,
    label: String,
    modifier: Modifier,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    val colors = HotSpotTheme.colors
    Row(
        modifier = modifier
            .heightIn(min = 44.dp)
            .clip(RoundedCornerShape(8.dp))
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = Spacing.sm),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            painter = painterResource(iconRes),
            contentDescription = null,
            modifier = Modifier.size(Dimens.iconXs),
            tint = colors.textSecondary,
        )
        Spacer(Modifier.width(Spacing.xs))
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = colors.textPrimary,
            maxLines = 1,
        )
    }
}
