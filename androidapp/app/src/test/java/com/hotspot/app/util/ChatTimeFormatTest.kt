package com.hotspot.app.util

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

class ChatTimeFormatTest {
    private val clockFormatter = DateTimeFormatter.ofPattern("HH:mm").withZone(ZoneId.systemDefault())
    private val dateFormatter = DateTimeFormatter.ofPattern("yyyy年M月d日").withZone(ZoneId.systemDefault())

    @Test
    fun clock_formatsHourMinute() {
        val iso = "2025-01-02T03:04:00Z"
        assertEquals(clockFormatter.format(Instant.parse(iso)), TimeFormat.clock(iso))
    }

    @Test
    fun chatList_oldMessageUsesFullDate() {
        val iso = "2020-03-04T05:06:00Z"
        assertEquals(dateFormatter.format(Instant.parse(iso)), TimeFormat.chatList(iso))
    }

    @Test
    fun chatList_todayUsesClock() {
        val iso = Instant.now().toString()
        assertEquals(TimeFormat.clock(iso), TimeFormat.chatList(iso))
    }

    @Test
    fun chatList_blankReturnsEmpty() {
        assertEquals("", TimeFormat.clock(null))
        assertEquals("", TimeFormat.chatList("not-a-date"))
    }
}
