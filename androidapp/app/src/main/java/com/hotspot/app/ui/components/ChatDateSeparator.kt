package com.hotspot.app.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import com.hotspot.app.ui.theme.HotSpotTextStyles
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Spacing

/** 聊天日期分隔标签：今天 / 昨天 / M月D日（跨年带年份）。对齐 Web ChatDatePill（无底色、12px 次级文字、居中）。 */
@Composable
fun ChatDateSeparator(label: String, modifier: Modifier = Modifier) {
    val colors = HotSpotTheme.colors
    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(vertical = Spacing.xs),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = HotSpotTextStyles.caption,
            fontWeight = FontWeight.Medium,
            color = colors.textSecondary,
        )
    }
}
