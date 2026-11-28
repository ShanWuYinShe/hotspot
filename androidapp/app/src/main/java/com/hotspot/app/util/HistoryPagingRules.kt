package com.hotspot.app.util

/**
 * 聊天历史分页（向上加载更早消息）的纯规则。
 *
 * 列表 reverseLayout = true（index 0 = 最新贴底），滚动读历史时可见 index 递增；
 * 接近尾部（最早端）时触发加载，合并时按 id 去重防止 WS/分页重复。
 */
object HistoryPagingRules {
    /** 合并更早一页：existing 在前（较新），older 追加；按 id 去重保持顺序。 */
    fun mergeOlder(existing: List<String>, older: List<String>): List<String> =
        (existing + older).distinct()

    /** 引用跳转补拉是否继续：目标未命中 + 还有更早消息 + 未到页数上限。 */
    fun shouldKeepLoadingForJump(foundIndex: Int, hasMore: Boolean, pagesLoaded: Int, maxPages: Int = 10): Boolean =
        foundIndex < 0 && hasMore && pagesLoaded < maxPages

    /** 是否应触发加载更早一页（最后可见 index 距尾 ≤ threshold 且还有更多、未在飞）。 */
    fun shouldLoadMore(
        lastVisibleIndex: Int?,
        itemCount: Int,
        hasMore: Boolean,
        loading: Boolean,
        threshold: Int = 2,
    ): Boolean {
        if (!hasMore || loading || lastVisibleIndex == null || itemCount <= 0) return false
        return lastVisibleIndex >= itemCount - threshold
    }
}
