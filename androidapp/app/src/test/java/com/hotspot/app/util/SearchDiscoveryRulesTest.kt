package com.hotspot.app.util

import org.junit.Assert.assertEquals
import org.junit.Test

class SearchDiscoveryRulesTest {
    @Test
    fun collectsDistinctTrimmedTopics() {
        val tags = listOf(listOf("胶片", " 扫街 ", "胶片"), listOf("", "暗房"))
        assertEquals(listOf("胶片", "扫街", "暗房"), collectDiscoveryTopics(tags))
    }

    @Test
    fun skipsLongTagsAndLimitsCount() {
        val longTag = "这是一条超过十二个字符限制的话题标签"
        val tags = listOf(listOf(longTag) + (1..12).map { "话题" + it })
        val result = collectDiscoveryTopics(tags, limit = 10)
        assertEquals(10, result.size)
        assertEquals(false, result.contains(longTag))
    }
}
