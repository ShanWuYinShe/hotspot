package com.hotspot.app.util

/** 引用回复的原文预览（对齐 Web lib/chat-reply：文本 40 字截断、媒体用类型占位）。 */
object ReplyPreviewRules {
    private const val MAX_PREVIEW_CHARS = 40

    fun mediaPlaceholder(type: String): String = when (type) {
        "image" -> "[图片]"
        "video" -> "[视频]"
        "audio" -> "[语音]"
        "file" -> "[文件]"
        "share" -> "[分享]"
        else -> "[消息]"
    }

    /** 引用行文案：「回复 昵称：预览」；无昵称时省略昵称段。 */
    fun quoteLine(senderName: String, type: String, content: String?): String {
        val text = content.orEmpty().trim()
        val preview = if (text.isNotEmpty()) {
            if (text.length > MAX_PREVIEW_CHARS) text.take(MAX_PREVIEW_CHARS) + "…" else text
        } else {
            mediaPlaceholder(type)
        }
        val name = senderName.trim().ifEmpty { "消息" }
        return "回复 $name：$preview"
    }
}
