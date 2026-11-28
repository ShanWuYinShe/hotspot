package com.hotspot.app.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ReplyRecallRulesTest {
    @Test
    fun `筛出已撤回消息 id`() {
        val ids = ReplyRecallRules.recalledIds(
            listOf("m1" to "2026-01-01T00:00:00Z", "m2" to null, "m3" to ""),
        )
        assertEquals(setOf("m1", "m3"), ids)
    }

    @Test
    fun `引用已撤回消息时替换为消息已撤回`() {
        assertEquals(
            "消息已撤回",
            ReplyRecallRules.previewFor("m1", setOf("m1"), "原文快照"),
        )
    }

    @Test
    fun `引用未撤回消息或未知目标时保留原预览`() {
        assertEquals("你好", ReplyRecallRules.previewFor("m2", setOf("m1"), "你好"))
        assertNull(ReplyRecallRules.previewFor(null, setOf("m1"), null))
    }
}
