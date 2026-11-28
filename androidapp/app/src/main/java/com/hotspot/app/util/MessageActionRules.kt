package com.hotspot.app.util

/** 消息长按操作（私聊/群聊共用）：点赞、复制、编辑（自己的文本）、撤回（自己的）、举报（他人的）。 */
enum class MessageAction { LIKE, REPLY, COPY, EDIT, RECALL, REPORT }

object MessageActionRules {
    /**
     * 根据消息归属/类型/撤回状态计算可用操作：
     * - 复制：仅未撤回的文本消息且内容非空；
     * - 编辑：自己发送的未撤回文本消息（spec：仅 type=text 可编辑，服务端校验作者与撤回态）；
     * - 撤回：自己发送的未撤回非系统消息（时间窗由服务端校验，超时返回 10400）；
     * - 举报：他人发送的未撤回非系统消息。
     */
    fun availableActions(
        isMine: Boolean,
        isRecalled: Boolean,
        type: String,
        content: String?,
        /** 是否仍在撤回时间窗内（调用方按 limits.message_recall_window_seconds 计算）。 */
        withinRecallWindow: Boolean = true,
        /** 是否提供引用回复（端上未接入时传 false，避免菜单出现无效项）。 */
        allowReply: Boolean = true,
    ): List<MessageAction> = buildList {
        if (isRecalled || type == "system") return@buildList
        add(MessageAction.LIKE)
        // 引用回复：任何未撤回、非系统消息都可被引用（自己/他人的都行）
        if (allowReply) add(MessageAction.REPLY)
        if (type == "text" && !content.isNullOrBlank()) add(MessageAction.COPY)
        if (isMine) {
            if (type == "text" && !content.isNullOrBlank()) add(MessageAction.EDIT)
            if (withinRecallWindow) add(MessageAction.RECALL)
        } else {
            add(MessageAction.REPORT)
        }
    }
}
