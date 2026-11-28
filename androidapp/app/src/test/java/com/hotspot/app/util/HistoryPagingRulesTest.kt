package com.hotspot.app.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HistoryPagingRulesTest {
    @Test
    fun `合并更早分页保持顺序并按 id 去重`() {
        assertEquals(listOf("m3", "m2", "m1"), HistoryPagingRules.mergeOlder(listOf("m3", "m2"), listOf("m2", "m1")))
        assertEquals(emptyList<String>(), HistoryPagingRules.mergeOlder(emptyList(), emptyList()))
    }

    @Test
    fun `接近尾部且还有更多时触发加载`() {
        assertTrue(HistoryPagingRules.shouldLoadMore(lastVisibleIndex = 18, itemCount = 20, hasMore = true, loading = false))
        assertFalse(HistoryPagingRules.shouldLoadMore(lastVisibleIndex = 10, itemCount = 20, hasMore = true, loading = false))
    }

    @Test
    fun `没有更多或在飞或空列表不触发`() {
        assertFalse(HistoryPagingRules.shouldLoadMore(lastVisibleIndex = 19, itemCount = 20, hasMore = false, loading = false))
        assertFalse(HistoryPagingRules.shouldLoadMore(lastVisibleIndex = 19, itemCount = 20, hasMore = true, loading = true))
        assertFalse(HistoryPagingRules.shouldLoadMore(lastVisibleIndex = null, itemCount = 20, hasMore = true, loading = false))
        assertFalse(HistoryPagingRules.shouldLoadMore(lastVisibleIndex = 0, itemCount = 0, hasMore = true, loading = false))
    }
}
