package com.hotspot.app.util

import com.hotspot.app.data.model.NotifyItem

/** 通知分类档 id（与 Web /notify FILTER_TABS 同口径）。 */
private val NOTIFY_CATEGORY_IDS = setOf("reaction", "follow", "comment", "nearby")

/** 契约通知 type → 分类档（与 Web normalizeNotifType 映射一致）。 */
private val NOTIFY_TYPE_TO_CATEGORY = mapOf(
    "reaction_added" to "reaction",
    "new_follower" to "follow",
    "mutual_follow" to "follow",
    "moment_commented" to "comment",
    "comment_reply" to "comment",
    "mentioned" to "comment",
    "group_mentioned" to "comment",
    "nearby_new_moment" to "nearby",
)

/** 把契约 type 归一为分类档；已是分类 id 的测试/兼容值原样保留，其余归 event。 */
fun notifyCategoryOf(type: String): String =
    NOTIFY_TYPE_TO_CATEGORY[type] ?: if (type in NOTIFY_CATEGORY_IDS) type else "event"

/** 通知分类档是否命中（all/unread 不过滤 type，其余按语义分类匹配）。 */
fun notifyCategoryMatches(type: String, filterId: String): Boolean =
    filterId == "all" || filterId == "unread" || notifyCategoryOf(type) == filterId

/**
 * 通知列表过滤：分类优先，其次关键词（内容 / 用户 ID / 类型）。
 * 「未读」的服务端 is_read=false 由调用方在请求参数里处理，这里不再按 isRead 过滤，
 * 保证与 Web「已加载页内本地过滤」的行为一致。
 */
fun filterNotifyItems(items: List<NotifyItem>, query: String, filterId: String): List<NotifyItem> {
    val keyword = query.trim()
    return items.filter { item ->
        notifyCategoryMatches(item.type, filterId) &&
            (
                keyword.isBlank() ||
                    item.type.contains(keyword, ignoreCase = true) ||
                    item.notifyId.contains(keyword, ignoreCase = true) ||
                    item.payload.toString().contains(keyword, ignoreCase = true)
                )
    }
}
