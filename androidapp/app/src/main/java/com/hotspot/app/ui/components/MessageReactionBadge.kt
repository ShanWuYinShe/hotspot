package com.hotspot.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import com.hotspot.app.data.model.Reaction
import com.hotspot.app.ui.theme.HotSpotTextStyles
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Spacing

/** 消息反应胶囊：展示非零表情计数（最多 4 个）。 */
@Composable
fun MessageReactionBadge(
    reactions: List<Reaction>,
    modifier: Modifier = Modifier,
    /** 点击胶囊切换该 emoji（Web/鸿蒙均支持；未注入时只读） */
    onToggle: ((String) -> Unit)? = null,
) {
    val visible = reactions.filter { it.count > 0 }.take(4)
    if (visible.isEmpty()) return
    val colors = HotSpotTheme.colors
    Row(
        modifier = modifier.padding(top = 2.dp, start = Spacing.xs, end = Spacing.xs),
        horizontalArrangement = Arrangement.spacedBy(Spacing.xs),
    ) {
        visible.forEach { reaction ->
            Text(
                text = reaction.emoji + " " + reaction.count,
                // C103：反应计数 11/400（Web text-xs / 鸿蒙 XS）
                style = HotSpotTextStyles.caption,
                color = if (reaction.reactedByMe) colors.accent else colors.textSecondary,
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(colors.subtle)
                    .then(if (onToggle != null) Modifier.clickable { onToggle.invoke(reaction.emoji) } else Modifier)
                    .padding(horizontal = Spacing.sm, vertical = 2.dp),
            )
        }
    }
}
