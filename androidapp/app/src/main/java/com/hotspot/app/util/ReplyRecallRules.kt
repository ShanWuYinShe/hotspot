package com.hotspot.app.util

/**
 * 被引用消息撤回后的引用预览回写（对齐 Web lib/chat-reply.markRecalledReplies）。
 *
 * 服务端 reply_to 是快照，撤回事件只更新被撤回消息本身；列表里指向它的引用块
 * 需要统一替换为「消息已撤回」，否则已撤回正文仍会透过引用块可见。
 */
object ReplyRecallRules {
    const val RECALLED_PREVIEW: String = "消息已撤回"

    /** 从 (messageId, recalledAt) 列表里筛出已撤回消息 id。 */
    fun recalledIds(recalledAtById: List<Pair<String, String?>>): Set<String> =
        recalledAtById.mapNotNull { (id, recalledAt) -> if (recalledAt != null) id else null }.toSet()

    /** 引用目标已撤回 → 「消息已撤回」，否则保留原预览。 */
    fun previewFor(replyToId: String?, recalledIds: Set<String>, current: String?): String? =
        if (replyToId != null && replyToId in recalledIds) RECALLED_PREVIEW else current
}
