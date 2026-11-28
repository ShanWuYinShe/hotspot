package com.hotspot.app.util

import org.junit.Assert.assertEquals
import org.junit.Test

class QuoteJumpRulesTest {
    private val ids = listOf("m3", "m2", "m1") // 数组按 sent_at 倒序（最新在前）

    @Test
    fun `命中返回数组下标`() {
        assertEquals(1, QuoteJumpRules.messageIndexOf(ids, "m2"))
    }

    @Test
    fun `未命中或空 id 返回 -1`() {
        assertEquals(-1, QuoteJumpRules.messageIndexOf(ids, "missing"))
        assertEquals(-1, QuoteJumpRules.messageIndexOf(ids, " "))
    }

    @Test
    fun `reverseLayout 翻转列表下标`() {
        assertEquals(1, QuoteJumpRules.listIndexFor(1, 3, reverseLayout = false))
        assertEquals(1, QuoteJumpRules.listIndexFor(1, 3, reverseLayout = true))
        assertEquals(0, QuoteJumpRules.listIndexFor(2, 3, reverseLayout = true))
    }

    @Test
    fun `越界返回 -1`() {
        assertEquals(-1, QuoteJumpRules.listIndexFor(-1, 3, reverseLayout = true))
        assertEquals(-1, QuoteJumpRules.listIndexFor(3, 3, reverseLayout = true))
    }
}
