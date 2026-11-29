package com.hotspot.app.util

import com.hotspot.app.data.model.Reaction
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MessageReactionToggleTest {
    @Test
    fun addsReactionWhenMissing() {
        val next = toggleReaction(emptyList(), "❤️", true)
        assertEquals(1, next.size)
        assertEquals("❤️", next[0].emoji)
        assertEquals(1, next[0].count)
        assertTrue(next[0].reactedByMe)
    }

    @Test
    fun incrementsExistingCount() {
        val next = toggleReaction(listOf(Reaction("❤️", 2, false)), "❤️", true)
        assertEquals(3, next[0].count)
        assertTrue(next[0].reactedByMe)
    }

    @Test
    fun decrementsAndKeepsOthersReaction() {
        val next = toggleReaction(listOf(Reaction("❤️", 2, true)), "❤️", false)
        assertEquals(1, next[0].count)
        assertEquals(false, next[0].reactedByMe)
    }

    @Test
    fun removesWhenCountReachesZero() {
        val next = toggleReaction(listOf(Reaction("👍", 1, true)), "👍", false)
        assertTrue(next.isEmpty())
    }
}
