package com.hotspot.app.util

/**
 * 聊天列表跳转定位（引用块点击 → 原消息）。
 *
 * LazyColumn 用 reverseLayout = true（index 0 = 最新消息贴底），因此「消息数组下标」
 * 与「列表 item 下标」相反；目标不在当前已加载数组内时返回 -1，由页面提示后放弃。
 */
object QuoteJumpRules {
    /** 在消息 id 列表里找目标下标（未命中 -1）。 */
    fun messageIndexOf(ids: List<String>, targetId: String): Int {
        if (targetId.isBlank()) return -1
        return ids.indexOfFirst { it == targetId }
    }

    /** 消息数组下标 → LazyColumn item 下标（reverseLayout 时翻转）。 */
    fun listIndexFor(messageIndex: Int, total: Int, reverseLayout: Boolean): Int {
        if (messageIndex < 0 || messageIndex >= total) return -1
        return if (reverseLayout) total - 1 - messageIndex else messageIndex
    }
}
