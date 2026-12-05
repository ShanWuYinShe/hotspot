# 鸿蒙端审计基线与假阳性规律（hotspot harmonyapp）

本文件是 skill `hotspot-harmony-ui` 的明细：三类审计的正确判据与脚本假阳性规律。改列表/图片/交互/性能相关代码后按此回归。

## 1. 「固定高度」审计的正确判据

项目要求「固定高度容器（搜索框、菜单行、pill）改用最小尺寸约束，系统大字体时要能随内容撑高而不是截断」。据此审计全仓「`.height(...)` 且块内含 Text」的位置，**结论：无缺口、不需要改动**（审计口径：`grep -rn '\.height(' harmonyapp/entry/src/main/ets` 后按判据逐处核对）。判据如下，不要重复怀疑：

| 类别 | 例子 | 判定 |
|---|---|---|
| **图形容器**（只含 Icon/头像/徽章，无文字） | `EMPTY_ICON_SIZE`、`ICON_SIZE_MD`、`AVATAR_SIZE.*`、`UNREAD_BADGE_SIZE`、`LOADING_ICON_SIZE`、`DIALOG_ICON_TILE_SIZE` | ✅ **固定尺寸正确**——图形不随字体缩放，改 minHeight 反而错 |
| **按钮 / 输入框** | `SystemButton`(BUTTON_HEIGHT*)、`SystemInput`(INPUT_HEIGHT)、`SearchInput`(`COMPONENT.SEARCH_INPUT_HEIGHT` = 39) | ✅ **固定高度正确**——前端同为固定高（`button.svelte` 用 `h-10`/`h-11`，全仓 `min-h-*` 只出现在特殊场景）。控件固定高是跨端一致的既定契约 + 行业惯例，改成 minHeight 会破坏跨端一致 |
| **可撑高容器** | `SystemTextArea`(`constraintSize({minHeight})`)、`EmptyState`(`EMPTY_FILL_MIN_HEIGHT`)、`CreateMomentSheet` 多行输入 | ✅ 已用 minHeight，正确 |
| **热区扩展** | `TabsPillGroup`：视觉高度由内层固定、外层 `constraintSize({minHeight: MIN_HIT_TARGET})` 只扩命中区 | ✅ 正确范式，可作参考 |

**审计脚本的坑**：「块内 N 行含 Text」这种粗判会把**图标容器**误报为「文本容器」（其中绝大多数是图标容器）——要按**该 height 所属元素自身**是否承载文字判断，不要用「附近有 Text」。

## 2. 交互反馈审计的正确判据

项目原则要求「交互状态一眼可辨：hover / focus / active / disabled 四态差异长在元素本体上」。按「可点元素链上是否有反馈」做全仓审计，**候选全部为误报**——原因：按压反馈**不一定写在 onClick 所在的那条属性链上**。以下都是合法承载方式：

| 承载方式 | 例子 | 说明 |
|---|---|---|
| **组件内部承载** | `SystemCard({ clickable: true })` 外层再 `.onClick` | 卡片组件内部用 `isPressed` → `SCALE_PRESSED_CARD` + spring 动画 |
| **状态驱动的样式** | `TabsPillGroup` 的 `.onClick` 只 dispatch | 反馈由 `hoveredIndex` / 选中态驱动背景与缩放（相关代码见 `TabsPillGroup`） |
| **属性开关** | `SystemIcon` 的 `clickable` | 反馈由使用方通过该开关启用 |
| **聚焦态代替按压态** | `SystemInput` | 输入框交互靠 focus border 表达，**不需要**按压缩放 |
| **父级行承载** | 设置行的 `.onClick` | 行组件统一提供按压填充（`surfaceSubtle`） |

**结论：本仓交互原语（Pressable / SystemButton / SystemCard / SurfaceIconButton / SystemToggle / TabsPillGroup / SystemInput / 设置行）的反馈机制完备，无需补齐。**

**审计脚本的坑**：用「onClick 所在属性链上是否出现 scale/onTouch/animation/backgroundColor」做启发式，误报率极高（候选全为误报）——因为反馈常在**组件内部**或**由状态间接驱动**。要判断某处是否真缺反馈，必须**打开该组件与其使用上下文**看，不能只扫属性链。

## 3. 性能审计基线（全部无缺口）

ArkUI 性能清单四项实测结果与复核方法（改列表/图片相关代码后按此回归）：

| 项 | 结果 | 复核方法 |
|---|---|---|
| LazyForEach/ForEach 键稳定性 | **全部稳定** | 键函数是 ForEach 块**收尾行**的 `(item) => 表达式`；逐一核对均为稳定 ID（user_id/moment_id/session_id/图片 url）。两类含 index 的属合法：静态 tab 配置（`` `${tab.label}-${index}` ``）、骨架占位（`conv-skeleton-${i}`，键=字符串项自身，HomePage 的 `(_, s) => s` 同理） |
| cachedCount | 长列表全部配置（取值以复核命令现取为准） | `grep -oE 'cachedCount\([0-9]+\)' harmonyapp/entry/src/main/ets -r | sort | uniq -c` |
| @Reusable | 高频卡组件均已标注（含 MomentFeedCard/MomentWallCard/MomentGridTile/UserCard/EmptyState） | `grep -rn '@Reusable' harmonyapp/entry/src/main/ets` |
| Image 尺寸约束 | **全部**有 objectFit + 宽高/aspectRatio | 动态图全用 `.width('100%') + .aspectRatio() + objectFit(Cover) + alt + onError` 契约 |
| 事件生命周期 | **全部**组件 on/off 配对完整 | interactionEventHub 订阅组件 5 个（MomentFeedCard / MomentWallCard / MomentDetailPage / GroupCard / UserCard）+ ChatPage 9on/9off + ProfilePage 双事件双注销 + NativeMapComponent（清定时器/清聚合层/**release 全部 PixelMap**）；地图监听挂组件自有 controller 随组件销毁。新增订阅时必须在 aboutToDisappear 注销同 handler 引用 |

**审计脚本的坑（同一规律）**：Image 约束检查报「缺尺寸」，实际都有 `.width('100%') + .aspectRatio()` —— 脚本只认数字 `.width(N)/.height(N)`。启发式只产候选清单，判定必须人工开上下文；键函数要按「块收尾行」提取而非开头。

## 4. 通用规律（指针）

审计启发式的通用规律（只产候选清单、判定必须人工开上下文、结论须可复现）**单点权威**见 skill `hotspot-frontend-style` 的审计方法明细「审计脚本通用规律」一节；项目级「环境类结论必须可复现」纪律见仓库根 `AGENTS.md`。本文件各节只保留鸿蒙端专属实例与数据。
