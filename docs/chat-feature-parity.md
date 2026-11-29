# 聊天能力三端对照（Web / Android / HarmonyOS）

> 现状文档：描述当前实现与验证口径，不记录变更史。契约以 `spec/api_spec_chat.md`、`spec/api_spec_types.md` 为准；
> 改动聊天任一能力时，按本文矩阵同步三端并在 PR「验证」段注明对应端状态。

## 1. 能力矩阵

| 能力 | Web (`frontend/`) | Android (`androidapp/`) | HarmonyOS (`harmonyapp/`) |
|---|---|---|---|
| 文本发送 / 历史 | `lib/chat.svelte.ts` + `ChatView`/`GroupChatView`（分页 cursor） | `ChatScreen`/`GroupChatScreen`（`HistoryPagingRules` + `snapshotFlow` 向上分页） | `ChatPage`（`loadMoreHistory` + 锚点恢复） |
| 图片发送 | 媒体按钮 + `chatUploadPlanOfFile` | Photo Picker → 三步上传 | 相册（`MediaServiceManager.selectMedia`） |
| 视频/语音/文件发送 | 同上（`handleSendVideo/Audio/File`） | `ChatVideoUploader` / 录音（`HoldToTalkMicButton`）/ `OpenDocument` | 视频、文件（`picker.DocumentViewPicker`）/ 语音录制 |
| 媒体展示 | `MessageBubble` 分支（图片/视频/语音/文件卡） | `ChatImageBubble` / `ChatVideoBubble` / `AudioMessageBubble` / 文件卡 | `ChatMessageItem.build*Message` |
| 图片失败兜底 | 「图片加载失败 / 点击重试」（可重试） | 同文案，点击重试（Coil） | 同文案，点击重试（Image 重新加载） |
| 视频/语音失败兜底 | Web 有错误占位可重试；Android 视频用缩略图+深色占位、点击走系统播放器，语音 URL 为空时禁用；鸿蒙用原生 Image/Video 占位 | — | — |
| 引用回复：发送 | `sendMessage(text, mentions, replyToId)` → `reply_to_message_id`（私聊/群聊） | `sendTextMessage(..., replyToMessageId)` / `sendGroupTextMessage(..., replyToMessageId)` | `ChatPage.sendMessage` 按 `replyTargetId` 下发 |
| 引用回复：展示 | `buildReplyPreview`（40 字截断 + 媒体占位） | `ReplyPreviewRules.quoteLine` | `buildReplyLine` |
| 引用跳转 | 引用块按钮 → 滚动居中 + `.chat-jump-flash` 1.6s + 自动补拉 10 页；未命中且仍有更早分页 → 操作条「继续加载 / 关闭」，每次再补 10 页 | `QuoteJumpRules` + `highlightMessageId` 1.6s + 补拉 10 页；未命中弹 `AlertDialog`（继续加载/关闭），每次再补 10 页 | `jumpToQuotedMessage` + `highlightMessageId` 1.6s + 补拉 10 页；未命中弹 `SystemDialog`（继续加载/关闭），每次再补 10 页 |
| 被引用消息撤回 | `markRecalledReplies`（历史映射/撤回成功/WS 撤回） | `ReplyRecallRules` + `markQuotedRecalls`（reload/WS/撤回成功） | `recalledQuoteLine` + `markQuotedRecalls`（撤回/历史/分页） |
| 语音时长 | 服务端 `media.duration` + `probeAudioDuration` seek 兜底 | 服务端 duration | `media.duration` |

## 2. 一致性规则（改动前必读）

1. **引用预览口径**：文本按 40 字符截断并追加 `…`；正文为空时按类型占位 `[图片]/[视频]/[语音]/[文件]/[分享]/[消息]`；预览行形如「昵称：预览」，昵称缺失时回退「消息/对方/我」。三端必须同口径。
2. **引用跳转**：命中后滚动到视口中央并高亮 1.6s；目标不在已加载分页时自动补拉 10 页（Web `ChatMessageList.jumpToMessage`、Android `HistoryPagingRules.shouldKeepLoadingForJump`、鸿蒙 `jumpToQuotedMessage`）。10 页仍命中不了且服务端还有更早分页时，不报「找不到」，而是给「继续加载 / 关闭」入口（三端同语义），每次继续再补 10 页；仅当确实没有更早分页才提示「已删除/不在会话」。
3. **撤回语义**：撤回消息正文统一展示「消息已撤回」；所有引用它的气泡必须同步替换引用预览，禁止让快照内容继续可见。
4. **失败兜底**：媒体对象 404/过期时给「加载失败 / 点击重试」文案（图片三端一致；视频/语音以各端现有控件能力为限），不得留浏览器破图或空白控件。
5. **契约字段**：`reply_to_message_id`（发送）、`reply_to: MessageBrief`（读取，WS 帧恒带）、`next_cursor`（分页）。禁止客户端字段改名或省略分页参数。

## 3. 验证方式

| 场景 | 方式 |
|---|---|
| 契约/回归 | CI：Frontend（svelte-check + vitest + build）、Android（assembleDebug + 单测）、Go（单测/集成/运行时冒烟） |
| 纯函数/规则 | Web `lib/chat-reply.test.ts`（11 项）、Android `HistoryPagingRulesTest` / `QuoteJumpRulesTest` / `ReplyRecallRulesTest`，`./gradlew :app:testDebugUnitTest --tests 'com.hotspot.app.util.*'` |
| 组件失败态 | Web `MessageBubble.image-fallback.test.ts` / `media-fallback.test.ts`（jsdom 触发 error） |
| 浏览器走查 | 主环境 8888 或 worktree 环境（`.agents/worktrees/<branch>` compose + 端口重映射），逐条断言 DOM（菜单项、`.chat-jump-flash`、引用块文案） |
| 端上走查 | Android/鸿蒙按 `hotspot-android-device-verify` / `hotspot-harmony-device-verify` 执行；**当前无可用设备，端上视觉与交互走查为未验证项** |

## 4. 已知差异与阻塞

- **真机走查缺失**：Android / HarmonyOS 当前均无设备或模拟器，引用/媒体/分页的端上视觉与手势未做真机确认；有设备后优先复测：引用条与气泡布局、跳转滚动位置、失败态点击重试、向上分页锚点。
- **视频/语音失败态**：Web 已具备可重试占位；Android 视频依赖缩略图占位、语音仅在 URL 缺失时禁用；鸿蒙为原生占位。若统一交互，以本文「失败兜底」规则为基础单独立项。
- 群聊引用在服务端会校验目标归属（跨群引用返回 10300），三端展示服务端 `message`；新增错误码时同步本文与 PR 记录。
