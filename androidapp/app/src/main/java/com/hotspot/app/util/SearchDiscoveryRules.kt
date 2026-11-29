package com.hotspot.app.util

/** 搜索发现态：从热门动态的 tags 聚合热门话题（去重、去空白、限制长度与数量，对齐 Web SearchDiscovery）。 */
fun collectDiscoveryTopics(tagGroups: List<List<String>>, limit: Int = 10): List<String> =
    tagGroups
        .flatten()
        .map { it.trim() }
        .filter { it.isNotEmpty() && it.length <= 12 }
        .distinct()
        .take(limit)
