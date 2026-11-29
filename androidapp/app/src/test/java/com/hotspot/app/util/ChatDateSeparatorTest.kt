package com.hotspot.app.util

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter

class ChatDateSeparatorTest {
    private val zone: ZoneId = ZoneId.systemDefault()
    private val dateFormatter = DateTimeFormatter.ofPattern("yyyy年M月d日").withZone(zone)

    @Test
    fun dateLabel_todayAndYesterday() {
        val now = ZonedDateTime.now(zone)
        assertEquals("今天", TimeFormat.dateLabel(now.toInstant().toString()))
        assertEquals("昨天", TimeFormat.dateLabel(now.minusDays(1).toInstant().toString()))
    }

    @Test
    fun dateLabel_oldYearIncludesYear() {
        val iso = "2020-03-04T05:06:00Z"
        assertEquals(dateFormatter.format(Instant.parse(iso)), TimeFormat.dateLabel(iso))
    }

    @Test
    fun dayKey_sameLocalDay() {
        val base = ZonedDateTime.of(2025, 6, 1, 10, 0, 0, 0, zone)
        assertEquals(
            TimeFormat.dayKey(base.toInstant().toString()),
            TimeFormat.dayKey(base.plusHours(10).toInstant().toString()),
        )
    }

    @Test
    fun dayKey_blankReturnsEmpty() {
        assertEquals("", TimeFormat.dayKey(null))
        assertEquals("", TimeFormat.dateLabel("not-a-date"))
    }
}
