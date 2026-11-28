package com.hotspot.app.util

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MessageActionRulesReplyTest {
    @Test
    fun `私聊未撤回消息提供回复`() {
        val actions = MessageActionRules.availableActions(isMine = false, isRecalled = false, type = "text", content = "你好")
        assertTrue(MessageAction.REPLY in actions)
        assertTrue(MessageAction.REPORT in actions)
    }

    @Test
    fun `allowReply=false 时不提供回复（群聊端入口未实现）`() {
        val actions = MessageActionRules.availableActions(
            isMine = false,
            isRecalled = false,
            type = "text",
            content = "你好",
            allowReply = false,
        )
        assertFalse(MessageAction.REPLY in actions)
    }

    @Test
    fun `撤回消息不提供任何操作`() {
        assertTrue(
            MessageActionRules.availableActions(isMine = true, isRecalled = true, type = "text", content = "x").isEmpty(),
        )
    }
}
