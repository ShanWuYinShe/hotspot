package com.hotspot.app.util

import org.junit.Assert.assertEquals
import org.junit.Test

class ReplyPreviewRulesTest {
    @Test
    fun `文本引用保留昵称与正文`() {
        assertEquals(
            "回复 阿禾：明天下午三点老地方见",
            ReplyPreviewRules.quoteLine("阿禾", "text", "明天下午三点老地方见"),
        )
    }

    @Test
    fun `超长文本截断到 40 字并加省略号`() {
        val line = ReplyPreviewRules.quoteLine("阿禾", "text", "一".repeat(50))
        assertEquals("回复 阿禾：" + "一".repeat(40) + "…", line)
    }

    @Test
    fun `媒体消息用类型占位`() {
        assertEquals("回复 鹿鸣：[图片]", ReplyPreviewRules.quoteLine("鹿鸣", "image", null))
        assertEquals("回复 鹿鸣：[文件]", ReplyPreviewRules.quoteLine("鹿鸣", "file", ""))
        assertEquals("回复 鹿鸣：[消息]", ReplyPreviewRules.quoteLine("鹿鸣", "unknown", "  "))
    }

    @Test
    fun `空昵称回退为「消息」`() {
        assertEquals("回复 消息：你好", ReplyPreviewRules.quoteLine("", "text", "你好"))
    }

    @Test
    fun `mediaPlaceholder 覆盖全部类型与兜底`() {
        assertEquals("[视频]", ReplyPreviewRules.mediaPlaceholder("video"))
        assertEquals("[语音]", ReplyPreviewRules.mediaPlaceholder("audio"))
        assertEquals("[分享]", ReplyPreviewRules.mediaPlaceholder("share"))
        assertEquals("[消息]", ReplyPreviewRules.mediaPlaceholder("system"))
    }
}
