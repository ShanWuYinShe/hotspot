# 移动端 UI 对齐审计（Android 基线）

> 目标：以用户认可的 Android 客户端为视觉基线，逐页对比 Figma 移动端画板与 HarmonyOS 实现，记录差异与决策。

## 对比范围与结论（首轮）

| 页面 | Android | Figma | HarmonyOS | 决策 |
|---|---|---|---|---|
| 首页信息流 | 作者行地点、时间右下、0 计数 | 同左 | Harmony/Web 均已对齐 | 已统一 |
| 附近枢纽 | 实时卡 + 人/瞬间/群组三段 | 结构一致 | 结构一致，密度略大 | Android 为基线，逐项收口间距 |
| 通知 | 未读/已读分组，蓝色未读底卡 | 已同步为分组蓝底卡 | 深色卡，分组结构一致 | 已采用 Android 分组，Figma 已更新 |
| 个人中心 | 标题 20 + 右上铃铛；资料卡 + 我的内容 | 标题 18，缺铃铛 | 标题 24，缺铃铛 | **本轮修复**：Harmony 标题 20 + 铃铛；Figma 补铃铛 |
| 搜索 | 最近/热门/推荐 | — | 空态雷达环 + chips | 已对齐 |

## 本轮落地

- HarmonyOS 个人中心：标题 24→20，右上补通知铃铛（复用首页通知入口）；
- Figma `87:3393`：补铃铛节点 `通知入口 / NotificationBell`；
- 前序：鸿蒙附近二级页补返回、去搜索/地图入口、隐藏底栏。


### 消息与详情页（本轮审计）

| 页面 | Android | Figma | 结论 |
|---|---|---|---|
| 消息列表 | 扁平行 + 「最近」分组 + 新会话胶囊 | 白色列表岛 + 相同头部 | 两种均成立；保留 Figma 列表岛（分组更强），不来回改 |
| 私聊 | 返回胶囊 + 头像/在线态、蓝白气泡、日期分隔、引用/撤回/已读 | 同结构，并含图片/视频/语音/文件态 | 已对齐，无代码改动 |
| 群详情 | 大图 + 标题白块、简介胶囊、统计、成员、公告、打开群聊 | 同结构；标题压图渐变、多分享入口 | Android 标题可读性更好；Figma 分享能力更全，按功能单独立项，不在本轮视觉对齐中改 |

> 真机媒体图依赖反向端口：Android `adb reverse tcp:8888 tcp:8888`，Harmony `hdc rport tcp:8888 tcp:8888`；未设置时两端都会出现「图片加载失败」，属环境问题。
## 后续批次

1. 首页信息流卡片：Android 白/图双态卡结构与文字基线对齐到 Harmony；
2. ~~通知列表~~：已完成 Figma 分组蓝底卡同步；
3. ~~消息列表/私聊/群详情~~：已复核，视觉结构对齐，无代码改动；
4. 统一页头字号、卡片圆角/间距后跑三端截图矩阵。
### 首页信息流卡片（对齐 Android）

- 作者行内联地点（`昵称 · 地点`），底栏只保留标签；
- 相对时间固定到操作行最右，与点赞/评论同排；
- 零计数显示 `0`，不再显示「赞 / 评论」；
- 真机 BRA-AL00 改前/改后截图；Figma 首页原本即为该布局，无需改稿。

### 真机媒体图预检

无线 hdc 重连后若未建立 `hdc rport tcp:8888 tcp:8888`，后端预签名图片 URL 的 `127.0.0.1` 在手机上不可达，卡片会全部落到无图 fallback，表现为「鸿蒙首页与 Android 差距很大」。本轮已确认并恢复 rport，图片正常加载。## C124 Dock 图标 / 角标 / 选中态三端 parity（Web + 鸿蒙 + Android）



- **图标边长**：Web 25 → **24px**、Android `Dimens.iconMd` **24dp**、鸿蒙 `ICON_SIZE_MD` **24vp** → 三端恒定 24；选中态三端**一致地不再放大**（Web 去 `scale-110`、Android 去 `scale(1.1f)`、鸿蒙去 `scale 1.1`），改以主色 + 指示条表达。

- **未读角标**：三端统一为 **16 高 / min 16 / 限宽 24** 的小胶囊，且**一律外挂图标右缘外侧 2px**（Web `left-full + ml-0.5`、Android `offset(iconMd + 2dp)`、鸿蒙 `.position(x = ICON_SIZE_MD + DOCK_BADGE_GAP)`）→ 改前「角标压在图标内」在 Web 盖住图标 15/28px、在鸿蒙直接叠在图标右上角，现三端均**零重叠**。Android 本批**补齐角标**（此前只有 Web/鸿蒙有），数据源走 spec `POST /api/v1/system/bootstrap` 的 `unread_summary`（私聊 + 群聊未读），与 Web `unread.chat`、鸿蒙 `unreadCount` 同口径。

- **标签与 FAB**：标签字号三端统一 **12**（Web text-xs / Android 12sp / 鸿蒙 `FONT.SIZE.SM`）；中心 FAB **48 圆钮 + 20 加号**（Web 加号 `size-5.5` → `size-5`，Android/鸿蒙沿用 48/20）。

- **实测**：Web 390 视口 DOM 图标 24×24 @803、角标 16×16 @273,804（图标 247..271，零重叠）；Android 真机（YAL-AL50）角标 48px = 16dp（x 765..812，气泡描边止于 752）、FAB 144px = 48dp；鸿蒙模拟器（Mate X7）角标数字 6.1×9.9vp、起点在消息图标框（1269..1344px）之外。

- **门禁**：`frontend/scripts/check-cross-platform-dock.mjs` 增 27 条断言（图标 24 / 角标 16·限宽 24·间距 2 / 选中不放大 / 标签 12 / 加号 20 / Android 角标 parity 与数据源 / 三端同值），另加 `check-cross-platform-colors.mjs` 与 `check-component-consistency.mjs` 各 1 条 → **29 条变异体实测可红**。


## C125 固定规格控件不被均分拉宽三端 parity（Web + 鸿蒙 + Android）

- **群组卡「加入」胶囊**：画布 canonical **48×32 右对齐**（`1299:3013`）→ Android 由通栏 `fillMaxWidth()` 改为 **48×32 右对齐**（真机实测 ≈144px = 48dp @density 3，改前 393px ≈ 131dp）；鸿蒙 `GroupCard.ets` 本就是 **内容宽 pill**（`fillWidth: false`，高 `BUTTON_HEIGHT_SM` = 32vp）→ 三端在「不随卡片拉伸」上同口径（Android 精确 48 宽，鸿蒙内容宽）。

- **并排动作行**：桌面他人主页 canonical = **内容宽 + gap 8 + 右对齐**（画布 `1303:19111`：82×42 / 96×42）→ Web 端 `lg:justify-end` 落地（桌面 82×42 @850 / 96×42 @940，移动 390 仍 159 / 159 各半）；**鸿蒙 / Android 他人主页动作行在平板宽屏下仍随卡拉宽**（需断点处理）→ 登记待办，本批未改。

- **桌面岛 / 通知中心 / 聊天动作面板**：Web 侧统一改为内容宽——消息岛 104×32 / 94×32（原 208 / 210）、地图岛 92×32 / 72×32、通知中心「全部标为已读」内容宽、聊天动作面板 `w-fit`；**两座岛的重复「Esc 收起」底栏删除**，标准底栏由 `IslandCapsule.svelte` 唯一承担（`Esc` 键位计数 2 → 1）。Android 侧「加载更多」补 `contentAlignment = Alignment.Center`，与 Web `LoadMoreButton`（`flex justify-center`）同口径；鸿蒙侧「加载更多」去 `fullWidth: true`（ArkTS `Column` 默认居中）→ 三端「加载更多 = 内容宽居中」同口径。

- **鸿蒙 `fullWidth: true` 白名单**：42 → **38 处**，其余全部落在例外清单（沉浸式全出血媒体 / 表单单枚主 CTA / 弹层动作项）；新增 `fullWidth` 必须先归类登记，门禁逐文件校验（25 条）。

- **门禁**：新增 `frontend/scripts/check-cross-platform-fixed-buttons.mjs`（**34 处静态断言** + 鸿蒙 `fullWidth` 白名单 **25 项动态校验**），挂入 `bun run check:theme`；21 条变异体逐条实测可红。

## C126 他人主页动作行断点三端 parity（Web + 鸿蒙 + Android）

- **断点常量三端同值 = 600**：Web Tailwind `sm`（`frontend/src/styles/tailwind.css` 的 `--breakpoint-sm: 600px`）→ Android `Dimens.profileActionContentMinDp = 600` → 鸿蒙 `DesignConstants.LAYOUT.PROFILE_ACTION_CONTENT_MIN_VP = 600`（= Android `sw600dp` / 鸿蒙 `isTablet` 阈值）。门禁逐端比对，任一端漂移即 CI 红。
- **形态分档（按视口，不是无脑收窄）**：< 600 手机 = 两枚**各占一半**（手机范式保留）；600–1023 平板 = **内容宽并排 + gap 8 + 靠左**；≥ 1024 桌面 = 内容宽并排 + gap 8 + **右对齐**（仅 Web 有桌面形态）。
- **实测对齐**：Web 834 视口 **私信 82×42 @48 / 已关注 96×42 @138**；鸿蒙 707vp **私信 84vp @125 / 已关注 98vp @413**（gap 8、靠左，鸿蒙自身度量：图标 20 + 间隙 4 + 文字 + 内距 32）；Android 720dp **「已关注」@144..270 /「私信」@456..540**（并排靠左）。各端字体度量不同 → **内容宽不跨端比像素**，只对齐断点 / 形态 / gap / 对齐方式。
- **手机端未被破坏**：Web 390 仍 159 / 159；Android 360dp 复位后仍两枚各占一半；鸿蒙折叠 346vp 两枚各占一半（[100..528] / [553..981]）。
- **断点边界实测**：Web 视口 **599px** = 各占一半（264×42 @32 / 264×42 @304）→ **600px** 起 = 内容宽（82×42 @48 / 96×42 @138），601 / 640 同 → 三端常量 600 精确落在同一语义起点（Tailwind `sm` = `sw600dp` = 鸿蒙 `isTablet`）。
- **鸿蒙实现要点（可复用经验）**：视口宽取**窗口几何**（`window.getLastWindow(...).windowRect.width` → `px2vp`，与 EntryAbility 断点链路同口径），首帧用 `AppStorage 'currentWidthVp'` 铺种子；动作行**单树**（宽窄只差 `layoutWeight(0/1)`），避免 ArkUI `@Reusable` 跨结构切换串位；`private get` 访问器在 `@Component` 结构体里静默 undefined → 一律用方法。
- **门禁**：新增 `frontend/scripts/check-cross-platform-profile-actions.mjs`（他人主页动作行门禁断言 **32 条**，含 6 处作用域提取守卫；C129 新增 9 条），挂入 `bun run check:theme`；脚本运行时自报断言总数并反查 `docs/design-system.md` 登记数字（漂移即 CI 红）；**17 条变异体逐条实测可红**（C129 再加 12 条 → 本门禁合计 29 条）。**变异脚本按仓库惯例不入库**（一次性验证工件）：可复现性由「needle 逐字一致 + 断言数机器化反查文档 + 变异目标逐条登记」承担。
- **C129（Android 他人主页动作顺序与主次档对齐 Web / 鸿蒙 / 画布）· 2026-12-26 08:03**：**问题**：Android 他人主页动作行恒「关注在前、双方都安静档」，与 Web / 鸿蒙在**已关注态**不一致（Web / 鸿蒙：私信在前且为主操作）——C115 / C121 已登记为「另开批次」，本批收敛。**画布 canonical（读画布取证，Figma fileKey `jI4ZLOpzPKSomGkedXrVFI`）**：三块他人主页板的「私信」文本节点 x 均小于「已关注」→ 移动 1299（私信 1299:4132 @x94 / 已关注 1299:4136 @x255）、平板 1302（私信 1302:10082 @x62 / 已关注 1302:10086 @x152）、桌面 1303（私信 1303:19192 @x605 / 已关注 1303:19196 @x696）→ **私信在前**。故本批是「Android 向画布 / Web / 鸿蒙收敛」，**画布无需改动**。**实现（仅 Android 一端改动）**：两枚动作抽为 `RowScope` 扩展函数 `ProfileFollowAction` / `ProfileMessageAction`；已关注态 → **私信在前 + 主操作**（PRIMARY，图标随主档取 onAccent）、已关注在后 + 安静档；未关注态 → 关注在前 + 主操作、私信在后 + 安静档（与 Web / 鸿蒙一致，未改）。**三端实测**：Android 真机（YAL-AL50 / Android 10 / `WQCDU20414003234` / density 3）改前 [已关注][私信] → 改后 [私信(主)][已关注]；未关注态 [关注(主)][私信] 未变；鸿蒙模拟器已关注态实拍 [私信(主)][已关注]；Web 390 实测 私信 x=32(w159) / 已关注 x=199(w159)。**门禁**：`check-cross-platform-profile-actions.mjs` 断言 23 → **32**（新增 9：三端顺序 3 + 私信主次档 1 + 私信图标色 1 + 作用域提取守卫 4；Android 作用域随实现改为「ProfileCard → StatColumn 之前」以覆盖新抽出的两枚动作）；断言数已**机器化**（脚本运行时自报并反查 `docs/design-system.md` 登记数字，漂移即 CI 红）；**12 条变异体逐条实测可红**（9 条顺序/档位/图标色/作用域 + 3 条断言数机器化自检漂移：文档数字改小 / 登记被删 / 登记重复出现；还原后 exit 0、逐文件字节级一致）；变异脚本按仓库惯例不入库（一次性验证工件），可复现性由「needle 逐字一致 + 断言数机器化反查 + 变异目标逐条登记」承担。**画布同步结论**：三板 canonical 已是「私信在前」，本批**不改稿**。
- **登记（另开批次）**：Android 动作顺序（已关注在前）与 Web / 鸿蒙（私信在前）不一致；鸿蒙页面层 `@StorageProp('currentWidthVp')` 读数问题；Android `screenWidthDp` 为屏幕宽（分屏差异）；~~他人主页群组行群头像三端不一致~~ → **C127 已收敛**（见下节）。

## C127 他人主页群组行群头像三端 parity（Web + 鸿蒙 + Android）

- **canonical**：群头像 **36×36 圆形**、行左内边距 **12**——画布移动板 `1299:4172`（行底板 `1299:4163` 358×52 r16 @988 → 头像 36×36 r9999 @1000）、平板板 `1302:10115`（行底板 `1302:10113` 786×52 r16 @954 → 头像 36×36 r9999 @966）；Web 实测 390 / 834 视口 **36×36、border-radius 9999px、x = 行左缘 + 12** → 三端口径同源。
- **改前 → 改后**：Web **36px 圆形 → 不变（0 改动）**；Android **40dp + 12dp 圆角方 → 36dp 圆形**（真机实测 120×120px → 108×108px @density 3）；鸿蒙 **44vp 圆形 → 36vp 圆形**（模拟器实测 138×138px → 113×113px @3.125）。
- **族边界**：三端「群头像」并非单一形状族——**群实体上下文**（群卡 / 群聊页头 / 搜索群行 / 我的群组行）走 **12 圆角方**（C115–C117 收敛），**他人主页群组行**走 **圆形**（本批）。本批只改后者的尺寸/形状，**不外推**。
- **门禁**：新增 `frontend/scripts/check-cross-platform-profile-group-avatar.mjs`（**16 处断言**，含 2 处作用域提取守卫），挂入 `bun run check:theme`；**12 条变异体逐条实测可红**。
- **登记（另开批次）**：Android 动作顺序（已关注在前）与 Web / 鸿蒙（私信在前）不一致；鸿蒙页面层 `@StorageProp('currentWidthVp')` 读数问题；Android `screenWidthDp` 为屏幕宽（分屏差异）。

## C128 群组详情封面沉浸式通栏（Web + 鸿蒙 + Android 三端 parity）

- **canonical（画布回写后实测 + 目视 + 三端实测四重印证）**：移动群详情板 `1298:2` 封面 = **390×220 r0 @0,47**；平板群详情板 `1301:5534` = **834×234 r0 @0,24**；桌面板 `1303:12362` = **1116×340 r24 @284,64**（**桌面不参与通栏**）。平板页头组 z 序：`1301:5537`（胶囊底）→ `1301:5538`（标题文字）→ `1301:5539`（右胶囊底），须整体在封面之上且胶囊底在文字之下。
- **三端改前 → 改后**：
  - **Web**：390 视口封面 **358×220 r24 @y=56 → 390×220 r0 @0,0**；834 视口 **786×234 r24 @y=60 → 834×234 r0 @0,0**；1440 视口 **1116×340 r24 @284,64 不变**（分档，非一刀切）。页头从「流内占据高度」改为「浮在封面上」且**保持 sticky 吸顶**（初版 absolute 会让滚动后返回键失联，已修）。
  - **鸿蒙**：hero **659vp 宽 / 左右各 24vp / 顶 39vp（内缩） → 707.2vp 满宽 / x=0 / 顶 39vp**（模拟器 Mate X7 展开 2210×2416 @3.125 = 707vp 实测：通栏节点 x=0、宽 2210px = 全屏宽）。同时去掉卡片圆角 / `clip` / 阴影，封面内文字按页面 gutter 自留内距。
  - **Android**：封面卡 **358×220 r20 内缩 → 360dp 满宽直角**（真机 YAL-AL50 / Android 10 / `WQCDU20414003234`，1080×2340 / density 3 实测：封面 ImageView 0..1080px = 360dp，top 36dp），顶部导航由流内改为 `align(Alignment.TopCenter)` 浮层压在封面上；**群名带落在封面下方**（Android 原沿用自身「封面 + 群名带」结构，与 Web / 鸿蒙「叠在封面内」不一致）→ 本批**一并统一**：Android 去掉独立白底名带，群名叠在封面左下（白字 + 底部压暗 scrim），**三端群名位置现已统一**（详见下一条）。
- **三端实现差异（各按平台约束落地，非各行其是）**：
  - Web 用 `-mx-[var(--cst-page-gutter)]` 抵消 `ContentColumn` 的 gutter；
  - Android 用 `requiredWidth(maxWidth + 2×Spacing.lg)` **破出父级内边距**（Compose `offset` 只位移不加宽；破出时以**父级左缘**落位，**不可再叠负 offset**）；
  - 鸿蒙用 `calc(100% + 2×gutter)` **宽度** + 左右负 margin（ArkUI 负 margin **只位移不加宽**，单靠负 margin 仍是内缩）。
  - 三端均把「顶部导航浮在图上」落地为各自的浮层机制；页头**高度口径**统一：Web 用 sticky + 负外边距（与既有 `SplitPageLayout.overlayHeaderMobile` 同源），Android/鸿蒙用各自浮层容器。
- **画布**：本批**已回写画布**（移动板 + 平板板封面改通栏、页头组 z 序上提、内容整体上移 56/60px；桌面板不动），改前 / 改后巡检 `audit-figma-design.js` 均 **violations 0 / warnings 0**（108 屏），无新增违规；详见 `docs/figma-design-audit.md` §4.121。
- **门禁**：新增 `frontend/scripts/check-cross-platform-group-cover.mjs`（共 **83 条断言**，含 8 处作用域提取守卫），挂入 `bun run check:theme`；脚本**自报断言总数**并反查 `docs/design-system.md` §20.68 的登记数字（对不上即 CI 红）；**55 条变异体逐条实测可红**（24 条基础 + Web breakout class 整串 3 条 + 文档登记数字/画布 canonical 数值 6 条 + Android 通栏容器 Column 2 条 + Android 封面 scrim / 群名白字 / 群名带回归 4 条 + 鸿蒙封面图 / URL 归一 / scrim 4 条 + **本批新增 12 条**：Web 三主题 cover-scrim token 3 / Android 压暗渐变区间 3 / 鸿蒙压暗实现相关 6（第四轮已按「复用组件」新实现重写目标））（还原后 exit 0、逐文件字节级还原校验）。
- **第四轮复核（2026-12-26 07:30，advisor 定稿后）**：① **鸿蒙压暗 scrim 改为复用既有组件** —— advisor 判定「8 段实色近似」有**可见横向分层**、审美不达标；ArkUI 实测本页自绘 `linearGradient`（直挂 Stack 子节点 / 嵌套 + `rgba()` 止点 / 嵌套 + hex 止点 / `angle` / `direction` / 多止点等组合）**均不渲染**（不透明纯色渐变与实色 `backgroundColor` 正常）→ 改为复用 `MediaOverlay.CardScrimBottom`（首页动态卡底部渐变实测可见），`CardScrimBottom({ heightRatio: '65%' })`，与 Web `--cst-surface-cover-scrim`（`transparent 65%`）/ Android（距底 65%）**同区间、黑度分平台**（鸿蒙底边 0.94 alpha 取 `cardScrimBottomStrong`；Web / Android 0.70 alpha）；模拟器实拍：封面底部平滑压暗、白字标题清晰可读。② **压暗容器高度必须固定 vp** —— 用 `'100%'` 会把下方 `Blank` 撑到 724px、封面整块空白 → 固定 `DesignConstants.LAYOUT.COVER_HEIGHT`，门禁加「百分比高度即红」反向护栏。③ **标题投影条件化** —— 鸿蒙 `.textShadow(有封面图 ? {...} : undefined)`、Android `shadow = if (hasCover) Shadow(...) else null`：无封面图的浅色兜底用深色标题，不再叠黑晕。④ **删除死常量** —— `DesignConstants.COLOR.COVER_SCRIM` 随复用组件改造已无引用（接口 + 取值一并移除），门禁加「不得复活」反向护栏。⑤ **门禁断言数 80 → 83**（鸿蒙段改写为「复用组件」口径：移除 5 条 8 段实色 / 常量相关、新增 5 条复用组件与高度护栏，另加 Android 群名投影条件化 1 条 + **跨端遮罩守卫联动 2 条**：兄弟门禁 `check-cross-platform-card-scrim.mjs` 须锁 `cardScrimBottomStrong` 且不得被摘出 `check:theme` 链）；**变异体 55 → 57 条**（8 条按新实现重写目标：鸿蒙压暗区间漂移 / 回退自绘 linearGradient / 标题投影无条件化 / 压暗容器高度改百分比 / 压暗组件 import 缺失 / 压暗组件被移除 / COVER_SCRIM 常量复活 / Android 群名投影无条件化；另新增 2 条遮罩守卫护栏变异体），逐条实测可红、还原后字节级一致。⑥ **advisor 复核销号（遮罩 token 漂移实测）**：把 `ThemeConstants.ets` 的 `cardScrimBottomStrong` 由 `#F00A120C` 改成 `#E00A120C` 时，**本门禁 exit 0**（token 取值不归本门禁管），兄弟门禁 `check-cross-platform-card-scrim.mjs` **exit 1** 并报「forest_light.cardScrimBottomStrong: 鸿蒙 #E00A120C ≠ 期望 #F00A120C」→ 守卫在 CI 链内确实有效；故本门禁新增 2 条断言锁住「守卫在位 + 已接入 check:theme」，避免守卫被悄悄删除。⑦ **端上补测（advisor 点名的未验证项）**：鸿蒙模拟器实拍**无封面分支**（浅色主题：深色群名、无黑晕 → `.textShadow(undefined)` 生效）；**返回键触摸回归通过**（坐标 56,202 → 回到「我的群组」，证明压暗层 `HitTestMode.None` + `accessibilityLevel('no')` 不拦截）；**右上群组图标按设计为装饰件**（对齐 Web 无 banner 分支的 accent-soft Users 方块），点击无响应属预期。
- **登记（自动选中项 + 边界）**：① 「页头浮在封面图上」与 ② 「桌面 ≥1024 保持主列宽 1116 + 圆角卡」是**自动选中的默认值**（非用户逐项选择）；③ 通栏口径**只**适用于「群组详情首屏主视觉」，**不外推**到群卡 / 列表图 / 他人主页图位；④ Android / 鸿蒙无桌面形态，其宽屏目前亦按通栏实现，**待按平台断档另行收敛**（登记待办）；⑤ 三端封面顶边统一为「**应用内容区顶部**」（紧贴状态栏下沿），Web 因浏览器无系统状态栏故从 y=0 起——语义等价、像素不同，PR 正文已如实说明。
- **顶边口径实测（三端）**：Android 真机封面 ImageView 顶边 **36dp**（紧贴状态栏下沿）、鸿蒙模拟器 **39vp**（122px @3.125）、Web 浏览器无系统状态栏故 y=0 —— 统一表述为「紧贴系统状态栏下沿 / 应用内容区顶部」，**不等于物理屏顶**，PR 正文按此口径表述。
- **顾问复核后收敛的两处三端差异（本批已修）**：① **鸿蒙群详情 hero 此前无封面图分支**（只有 `surfaceIsland` 浅色占位 → 用户的「图片铺满宽度」在鸿蒙无对象）→ 本批**补上群封面图**（`MediaUrlUtil.normalize` 归一 URL + `Image`/`ImageFit.Cover` + 底部压暗 scrim + 叠字改媒体反色），三端现均有封面图。② **群名位置**：Android 原在封面**下方的独立白底名带**（与 Web / 鸿蒙「叠在封面内」不一致）→ 本批**改为叠在封面左下**（白字 + scrim），与 Web 封面分支及画布 canonical 一致；**三端群名位置现已统一**。 ③ **压暗 scrim 的平台差异（ArkUI 实测坑）**：Web 用 `--cst-surface-cover-scrim`（`to top / rgba(0,0,0,0.7) / transparent 65%`）、Android 用 `Brush.verticalGradient`（起点距顶 35% = 距底 65%、终点底边、底边 70% 黑），两者**同一渐变区间**且由门禁逐值锁死；**鸿蒙实测「压图层上的半透明灰色 `linearGradient` 不渲染」**（黑色/近黑色止点、含 `alpha=0` 止点；`direction` / `angle`、直挂 / 嵌套 / `Blank()` 包裹、多止点、与 `backgroundColor` 共存等组合逐条实测均不可见；不透明纯色渐变与实色 `backgroundColor` 正常）→ 鸿蒙改用 **8 段实色近似渐变**（自上而下 0.08 → 0.70，覆盖封面底部 56%；最底一段取 `DesignConstants.COLOR.COVER_SCRIM` = `rgba(0,0,0,0.7)`），并给标题加投影 `.textShadow({radius:4, color:'#73000000', offsetX:0, offsetY:1})`（对齐 Android `Shadow`）保证压图白字可读 —— **效果等价、实现分平台**，门禁以「多段实色在位 + 不得回退 `linearGradient` + 标题投影在位」三条断言锁死。


- **C130（runtime token 快照新鲜度门禁 + 快照重抓）· 2026-12-26 08:42**：**问题**：`docs/design-kit/tokens/runtime.json` 是浏览器抓取快照（需 dev 栈 + agent-browser），按设计不纳入离线重生成门禁（`check-design-kit-tokens.mjs` 只比对 `tokens.json` / `global.json` / `themes/*.json`）→ 代价是它可长期腐化而无人察觉。实测确认：快照 `meta.commit` = **33a59ba68**（2026-12-11），main 已到 **7d59f4bec**（v1.15.89）；逐变量 diff 6 个主题模式 = **新增 42 / 残留 6（源已删仍在快照）/ 值变化 88**，其中 **inkwash-dark 47 个变量**随 accent 族整体漂移 `#DF7F6A → #E8967F`（Figma 侧早已按新值更新、只有快照没跟上）、6 模式 `--cst-bottom-nav-pad-bottom` **1.25rem → 2.125rem**；变量总数 262 → **268**。**修复**：① 抓取脚本 `scripts/design-kit/capture-tokens.mjs` 写入 `meta.sourcesHash`（token 源文件内容哈希；哈希逻辑抽到共享模块 `scripts/design-kit/token-sources-hash.mjs`，抓取与门禁**同源**计算）；② 快照重抓（6 模式 / 268 变量 / `meta.commit` 与 main 一致 / `sourcesHash` 已更新）。**门禁**：新增 `scripts/check-runtime-token-snapshot.mjs`（**纯离线**，不需浏览器），4 项判定：① 当前 token 源哈希 = 快照 `meta.sourcesHash`；② `meta.sourcesHash` 存在（旧快照即红）；③ `meta.commit` 非空；④ 主题模式数 = 6；挂入 CI `Frontend (SvelteKit)` job（紧随「设计包 token 漂移门禁」之后）。**哈希范围刻意收窄为「定义 `--cst-xxx:` 的 8 个源文件」**（layout / semantic / shadcn / shared / utilities + themes/{forest,inkwash,vibrant}）——纯引用文件（`base.css` / `index.css` / `theme-registry.css`）只把 `--cst-*` 映射到 Tailwind 类、不改变 token 值，纳入哈希会让任何注释改动都要求重抓快照，而 CI 无法做浏览器重抓。**变异体 4 条逐条实测**：token 定义文件改动 → 报「已过期」变红 / 快照缺 `sourcesHash` → 变红 / 快照主题模式数被改 → 变红 / **纯引用文件改动 → 保持绿（反向用例，证明不误伤）**；还原后 exit 0、逐文件字节级一致。**抖动检测**：连抓两次 `data` 逐值完全一致 → 快照里那些末位舍入差（如 `rgba(0,0,0,0.54)` → `0.541`）是**真实 CSS 变化**而非引擎噪声。既有离线门禁 `check-design-kit-tokens.mjs` 仍绿（8 files）。**Figma 同步结论**：**画布不改稿** —— 本批只修「快照与 token 源脱节」这一取数链路，画布变量本身已在对应 C 批次更新（新快照与画布口径一致）。

- **C131（Android 他人主页判宽改窗口宽 + 鸿蒙降级可观测 + 窗口宽口径门禁）· 2026-12-26 23:20**：**三端判宽口径收敛为「窗口宽」**：Web 视口宽 / Android `LocalWindowInfo.current.containerDpSize.width`（dp）/ 鸿蒙 `AppStorage` 键 `currentWidthVp`（vp）——语义阈值 960（宽屏）/ 1024（桌面）/ 600（动作行内容宽）三端同值。**鸿蒙不改**：端上临时探针实测 `PhoneLayout` 读数 `currentWidthVp = 707 / appStorage = 707` → 页面层 10 处读取**正确**，旧记「读数为 0」被证伪；仅把 `EntryAbility.refreshBreakpointFromWindow` 的 `px <= 0` 静默降级补成 `hilog.warn`（降级可观测）。**门禁**：新增 `frontend/scripts/check-cross-platform-window-width.mjs`（29 条）。**画布**：不改稿（阈值与画布 canonical 一致）。
- **C134（群组详情封面档高三档化 + 桌面档内缩）· 2026-12-27 00:20**：**三端 parity 对齐画布三档**：统一公式 `clamp(220, 0.28 × 窗口宽, 340)`（= Web `clamp(13.75rem, 28vw, 21.25rem)`），窗口宽按 C131 口径（Web 视口 / Android `containerDpSize` / 鸿蒙 `currentWidthVp`）。**两端旧值与修法**：Android 恒 156.dp → 按公式；鸿蒙恒 220 但被 `expandSafeArea` 裁掉 38.9vp（可见 181.1vp）→ 去 `expandSafeArea`、改显式顶部内缩 `safeAreaTop`，浮层顶部偏移改取安全区增量。**桌面档**（≥1024 窗口宽）回内容列宽 + r24 + 抬升阴影。**门禁**：`check-cross-platform-group-cover.mjs` 83 → 112 条；窗口宽门禁 29 → 30 条（读取点 11 处）。**画布**：不改稿。**端上实测**：鸿蒙 `coverStack w=707.2 h=220 gy=38.72`；Android 真机 360/800/1280dp 三档分别 220/224/340dp（1280dp 起不再破出通栏，回页面内容宽 ≈1248dp + r24 圆角；与 Web 居中内容列 1116 的骨架差异属既有 parity 差），设备已还原。

- **C135（群公告发布入口三端收敛 + 空态文案统一）· 2026-12-27 01:20**：**三端 parity 收敛到「标题行右侧安静档小按钮」**：位置 = 区段标题行右侧（Web SectionHead 同行 / Android `GroupSectionHeading` 的 `actionSlot` 动作槽 / 鸿蒙标题 Row 内 `Blank()` 推右）；文案 = 三端统一「发公告」；形态 = 安静档软填无描边（Web `soft` / Android `SOFT` / 鸿蒙 `surface`）；尺寸 = SM 档 32 高 · 12 字号（三端数值同值，门禁自检）；图标 = 按钮不带前置图标（原生端图标集无 megaphone，空态喇叭保留）；空态 = 标题统一「暂无公告」+ 说明两档（管理者「发布第一条群公告，让成员第一时间看到最新安排。」/ 其他「群主发布公告后会出现在这里。」）。**改前**：Web 行内但带喇叭图标 + 文案「发公告」/ Android 整行 PRIMARY「发布公告」/ 鸿蒙整行 accent 胶囊「发布新公告」—— 形态、位置、文案三处发散。**门禁**：新增 `check-cross-platform-group-announcement.mjs`（群公告发布入口门禁断言 **46 条**），挂入 `bun run check:theme`；`check-cross-platform-fixed-buttons.mjs` 鸿蒙 `fullWidth:true` 白名单 38 → 37 处。**端上实测**：鸿蒙模拟器群主视角「发公告」`@1935,1095..2048,1139`（与「群公告」同一行）；Android 真机群主视角「发公告」`@942,1092`（与「群公告 0」`@111,1092` 同 y）。**既有 parity 差（待另批）**：鸿蒙群主视角下「入群申请 / 群管理」在**三个 tab 都渲染**（公告 tab 顶部即管理区），Android / Web 不然。**画布**：不改稿。

- **C136（Dock 消息角标遮挡投诉的端上复核）· 2026-12-27 01:20**：用户投诉「消息的角标把导航栏中的图标挡住了」→ **当前版本两端均测得零重叠，投诉现象不复现**（改前确实压住：Web 角标水平盖住图标 15/28px、鸿蒙 `Stack(TopEnd)` 压在图标右上角）。**Android 真机**（density 3）：角标 48×48px = 16dp（x 765..812），气泡描边止于 x=752 → 净距 **13px**、最近像素距离 **13.6px**、bbox 不相交。**鸿蒙模拟器**（3.125）：角标 50×50px = 16vp（x 1350..1399），气泡描边右缘 ≤1338 → 净距 **≥12px**、最近距离 **12.0px**、bbox 不相交。取数：截图颜色分割 + 连通块 bbox + 像素最近距离（脚本一次性，不入库）。**画板 = Web DOM 快照 → 不能当「不遮挡」的独立证据**，独立证据 = 两端真机像素实测。**仍未闭环的是审美而非遮挡**：Dock 图标形状 / 标签档位的进一步演进（顾问 A1 角标 14px + 标签 11；B1 `circle-user`→`user`）**违背现有画布 canonical**，属用户审美拍板项，需先定方案再改稿（且需 Figma 写通道）。
- **C139（聊天未读回写失败兜底：拉取失败保留原值，不清零）· 2026-12-27 03:15**：**C138 的连带缺陷**：回写路径（会话列表拉取成功后按未读合计覆盖聊天未读）在**拉取失败**时误清零 —— 鸿蒙 `loadPrivateChats` / `loadGroupChats` 把失败吞成空数组（`return []`），回写遂写成 0，Dock「消息」角标凭空消失；**Web `useChatListData` 在拉取失败时保留上次数值**（`chats` 只在 try 成功分支赋值）→ 两端行为不一致。**修法**：两个拉取方法区分「失败」（返回 `null`）与「成功但空列表」（返回 `[]`），回写仅在**两侧均成功**时发生，任一侧失败即保留原值（与 Web 同构）。**端上说明**：成功路径端上可复现（进「消息」页后角标仍为 1），失败路径依赖网络异常、端上无法稳定制造 → 由门禁断言 + 代码路径保证。**门禁**：`check-cross-platform-unread-badge.mjs` 新增 5 条断言（私聊/群聊失败返回 null + 回写受两侧成功约束 + 2 处作用域提取守卫），断言总数 **59 → 68**（登记见 design-system §20.72）。**角标几何复测（C138 构建）**：浅色主题下角标 bbox x 1350..1399（50×50px = 16vp）、图标描边右缘 x=1336 → 水平净距 **14px**、最近距离 **14.0px**、bbox **不相交（零重叠）**。**证据口径订正**：C138 的「改前鸿蒙显示 7」属**代码 + 接口推断**，端上未复现改前截图；Web 移动 Dock 截图未取到（浏览器 `viewport` 未生效），Web 端上证据为桌面档侧栏「消息」角标 1 + 顶栏铃铛 7。**画布**：不改稿。

- **C138（Dock 消息角标未读口径收敛：聊天未读，通知未读只服务铃铛）· 2026-12-27 02:30**：**鸿蒙真缺陷**（数据源层）：鸿蒙 Dock「消息」角标与桌面侧栏「消息」角标取的是 `total_unread_count`（**通知**总数），Web / Android 同位置取**私聊 + 群聊会话未读** —— 同一入口两种口径。**端上实测（QA 账号 / dev 栈）**：服务端 `system/bootstrap` 的 `unread_summary` = `notify_total 7 / private_chat_unread_count 1 / group_chat_unread_count 0` → 聊天未读 **1**；改前鸿蒙 Dock 显示 **7**（错），改后**同一屏**「铃铛 **7** + Dock「消息」角标 **1**」（两口径分离的直接证据）；Android 真机 Dock 角标 **1**、Web 桌面侧栏「消息」角标 **1** + 顶栏铃铛 **7**（两端本已正确，作为基准）。**改法（仅鸿蒙端，不动契约 / 后端）**：新增 `KEY_CHAT_UNREAD_COUNT`（聊天未读与通知未读**分键存放**，避免两路同步互相覆盖）；`ApiClient.getBootstrap()` 取 `system/bootstrap`（`client_type: 'app'`）→ `MessageSyncManager.syncChatUnreadCount()` 以服务端真相校准（冷启动 / 登录态切换 / 切前台三处触发）；增量 = 收到 `PrivateMessageNew` / `GroupMessageNew` +1（过滤自己发送的回显，正在看的会话不计）；回写 = 会话列表**服务端拉取成功后**按真相覆盖（对齐 Web `useChatListData → setChatUnread`，缓存兜底不回写）；Dock 三处 + 桌面侧栏角标改取 `chatUnreadCount`，铃铛仍取通知未读。顺手清理 `GlobalStateManager.UnreadCount` 里**从未被读取的死字段** `private_chat_count?` / `group_chat_count?`。**门禁**：新增 `check-cross-platform-unread-badge.mjs`（未读角标口径门禁断言 **68 条**），挂入 `bun run check:theme`，断言数自报 + 反查 `docs/design-system.md` §20.72 登记（全文档唯一）。**画布**：不改稿（角标数值口径是数据源问题，画布只表达「消息」项有徽标，不表达数字语义）。**既有 parity 差（待另批）**：鸿蒙桌面侧栏「通知」项 `badge: 'notifications'` 在 `badgeCount()` 里**未实现分支** → 侧栏通知项无角标（Web 桌面顶栏铃铛有 `unread.notify` 角标）。〔**C141 已订正：该条登记不成立** —— Web 桌面侧栏同样没有「通知」项（通知入口在顶栏铃铛），且 Web 侧栏只给「消息」带角标（`unread.chat`）；鸿蒙当时的实情是「侧栏多了一个无角标的通知项 + 顶栏没有铃铛」，C141 已按画布 / Web 收敛，见下条〕

- **C141（桌面形态通知入口对齐：顶栏铃铛 + 通知未读徽标，通知入口唯一）· 2026-12-27 04:40 → 05:15（端上实测后补记）**：**鸿蒙真缺陷（桌面形态信息架构差，三处）**：① 桌面顶栏动作 = 搜索 / 新建 / 主题 / 设置 / 头像，**没有铃铛** → 通知未读在桌面形态**完全没有信号**；② 侧栏又单独挂了一个**无角标**的「通知」项，而 Web 桌面侧栏**根本没有通知项**（通知入口在顶栏铃铛）；③ 桌面首页**页头还挂着一枚移动形态铃铛**（移动端页头契约：web 移动首页 `PageHeader` trailing「搜索 + 通知」/ Android `PageHeader` 右上角通知入口），与桌面 chrome 的铃铛**同屏重复** —— 平板桌面形态实测改前**顶栏 + 页头两枚铃铛 + 两个「7」徽标**。**改法（仅鸿蒙）**：① 桌面顶栏在「发布」与「主题」之间补铃铛（`AppIcon.NOTIFICATION` + `SurfaceIconButton`），右上外挂 `SystemBadge` 徽标（`.offset({ x: 4, y: -4 })`，C76 canonical：20 高 / min 20 / 横 8 / 10fp Semibold 600 / 99+），数据源 = `KEY_UNREAD_COUNT` 通知未读总数（与手机端铃铛同源，与侧栏「消息」角标的聊天未读**分键存放**），点击打开通知中心 overlay；② 桌面侧栏去掉「通知」项（与 Web 桌面侧栏、画布桌面侧栏逐项一致），并清理随之失效的 `badge: 'notifications'` 取值与 `openNotificationCenter` 标记；③ 首页页头（`HomePage.buildStickyHeader`）与个人中心页头（`ProfilePage.buildSelfPageHeader`）的铃铛统一加 `useSidebarChrome(currentBreakpoint, currentWidthVp)` 守卫（≥1024vp 桌面 chrome 判定，与 `Index.ets` 分派 `PhoneLayout` / `DesktopLayout` 同一谓词），**桌面形态不渲染、手机 / 平板保留**；④ 桌面 chrome 整体避让系统状态栏：桌面画布 `padding({ top: this.safeAreaTop })`（此前桌面顶栏**不带** safeAreaTop 内缩，沉浸式窗口下品牌字标压住系统时钟、铃铛徽标挤在状态栏图标旁）。**端上实测（2026-12-27，平板模拟器 MatePad Pro 13 横屏 2880×1920 @320 = 1440vp 桌面形态，QA 账号 / dev 栈）**：桌面首页顶栏 = 搜索 / 发布 / **铃铛（徽标 7）** / 主题 / 设置 / 头像（铃铛按钮 `@2496,94–2568,166`，徽标数字 Text `@2556,88–2568,108`），**页头只剩搜索**（无第二枚铃铛），侧栏 = 首页 / 附近瞬间 / 附近的人 / 附近的群组 / 个人中心 / 消息（角标 1）/ 我的瞬间 / 我的群组 / 关系 / 管理后台（**无通知项**）；个人中心页页头只剩标题（**无第三枚铃铛**），顶栏铃铛常驻；顶栏品牌字标 `@88,109–234,151` 已让开系统状态栏（状态栏时钟 `@32,22–113,63`）。**手机端不回归**：Mate X7 模拟器页头铃铛 + 徽标 7 在位（按钮 `@1997,146–2135,284`，徽标 `@2103,150–2122,181`），Dock「消息」角标 1。**环境订正（推翻旧结论「平板 / 桌面档本机不可达」）**：本地已部署 MatePad Pro 13（tablet）与 MateBook Pro（pc）实例，此前只缺系统镜像；下载 tablet 镜像 2.14GB（`HarmonyOS-7.0.0/tablet_arm`，7.0.0.107）并把实例 `config.ini` 的 `os.softwareVersion` 改为 7.0.0.107 后，`Emulator -start "MatePad Pro 13" -hdcPort 10086` 可启动（`hdcPort` 必须落在 10000–16555）；横屏即 1440vp 桌面形态（竖屏 960vp 走 PhoneLayout）；MateBook Pro 的 pc 镜像仍未下载（2in1 真桌面档，未验证）。**媒体占位说明（非 UI 缺陷）**：dev 栈 moments 接口返回的媒体 URL 是宿主回环绝对地址 `http://127.0.0.1:8888/s3/hotspot/uploads/...`（预签名 MinIO URL），模拟器访问不到 → 图片占位 + `CURLcode result 7`；取数口径：`POST /api/v1/moments/search`（`sort_by: popular`）的 `data.items[].images[].url`。**门禁**：新增 `check-cross-platform-desktop-notification.mjs`（桌面通知入口门禁断言 **30 条**：Web 5 / 鸿蒙 23 / 手机端不回归 2），挂入 `bun run check:theme`，断言数自报 + 反查 `docs/design-system.md` §20.75 登记（全文档唯一）。**画布**：桌面群详情画板已是目标态，桌面**首页画板缺铃铛 → 待补稿**（写通道不可用，本批不改稿）。**铃铛行为实测（顾问要求项）**：桌面顶栏铃铛点击 → 通知中心 overlay 正常打开（标题「通知」+ 搜索 + 分类 tab「全部 7 / 未读 / 点赞 / 关注 / 评论 / 附近 / 公告」+ 通知列表），打开后未读徽标 7 → 6（进入即已读）。**safe-area 改动后其余桌面页实测**：消息页（标题「消息」+「1 条未读」+ 会话列表，侧栏「消息」角标 1）、附近的群组列表（14 个群组）、群详情（黄楼夜读角：封面 + 简介/成员/公告 tab + 四宫格 + 底部「加入群组」；封面仍按画布桌面口径 1116×340 @284,64 内缩，**未**压状态栏）均正常渲染。**手机个人中心**页头铃铛保留（按钮 `@2011,165–2124,278`）→ 手机 / 平板页头入口不受桌面守卫影响。**本批实测发现的既有缺陷（非本批引入，登记留后续批次）**：① **通知中心 overlay 不消费系统 Back 键** —— 桌面与手机**同样复现**（点铃铛开 overlay → 按 Back → 直接退回系统桌面；对照：推送页（附近的群组 / 群详情）按 Back 正常回退栈），因 overlay 是根布局里的 `Stack` 而非 `NavDestination`；本批把桌面顶栏铃铛立为主入口后更易触发，需在下一批优先处理；② overlay 自身页头未避让系统状态栏（「通知」标题压系统时钟、「全部已读」压系统状态图标）。**一次性观测（未复现）**：应用被 Back 退出后用 `aa start` 恢复，在恢复瞬间点侧栏「附近的群组」曾出现整页空白（hilog：`AceNavigation: can't find target destination by index, create empty node`）；随后两次同路径复测（带 / 不带通知中心状态）均正常渲染 → 判为恢复时序偶发，未复现，不作为本批结论。**证据**：`.workwork/evidence/c141/`（01 桌面首页 / 02 顶栏铃铛特写 / 03 侧栏无通知项 / 04 个人中心页 / 05 手机页头铃铛不回归 / 06 改前品牌压时钟 / 07 改前双铃铛 / 08 桌面通知中心 / 09 通知中心状态栏重叠 / 10 桌面消息页 / 11 桌面群详情 / 12 手机个人中心铃铛保留），不入库，PR 用 `gh pr create --attach` 附。

- **C140（群详情管理入口归属收敛）· 2026-12-27 03:40**：**鸿蒙真缺陷（parity 差）**：群详情把管理能力**铺满三个 tab**（简介 / 成员 / 公告都出现「入群申请 / 邀请成员 / 封禁名单」），且「群管理」块位置排在 tab 内容**之前**（在「导航行分组」之后）→ 与 Web（成员 tab 子 Tab + `GroupActionCard` 位于内容下方）、Android（页头更多菜单）三端不一致。**改法（仅鸿蒙）**：① 「入群申请」行加 `this.activeTab === 1` 守卫（归成员 tab）；② 「邀请成员」「封禁名单」与「编辑群组信息」同处**一个 `ListItem` 的内层 `Column`**，条件 `if (this.activeTab === 1)` 写在 Column 内层（ArkUI `List` 只创建视口内子节点，条件本身**会**随 `activeTab` 正常重新求值 —— 端上实测：成员 tab 显示、公告 tab 不显示；三个按钮同处一个 Column，视觉连续，不引入额外发丝分隔线）；③ 「群管理」`ListItemGroup` 整块从「导航行分组」之后移到「公告分组结束」之后（对齐 Web `GroupActionCard` 的 tab 外、内容下方顺序），「编辑群组信息」保持常驻。**端上实测（鸿蒙模拟器 Mate X7 展开 2210×2416 @3.125 = 707.2vp，QA=群主；成员 / 公告证据取自临时群 `group_e91a81a117f9bb471f119228`，简介 tab 复检取自临时群 `group_d79c19ceaa024b23aa902d49`，两群取证后均已解散，dev 库无残留）**：成员 tab（最终构建）顶部 = 成员 1（鹿鸣 群主）`@125,1049` + 入群申请 `@125,1382` + 群管理 `@125,1594` + 编辑群组信息 `@974,1738`，上滑后 = 入群申请 `@125,1012` + 群管理 `@125,1201` + 编辑群组信息 `@974,1345` + 邀请成员 `@1017,1513` + 封禁名单 `@1017,1682`；公告 tab = 群公告 0 `@125,1066` + 发公告 `@1935,1077` + 暂无公告空态，**全程无入群申请 / 邀请成员 / 封禁名单**（顶部仅「群管理」`@125,1855`，上滑后「编辑群组信息」`@974,1683` 可见）；简介 tab（最终构建复检）= 描述 + 四宫格 + 活跃成员 + 底部「群管理」`@125,1790`，上滑后「编辑群组信息」`@974,1683` 可见，同样无入群申请 / 邀请成员 / 封禁名单。**纠正两次误判**：① 本批中途曾把「邀请成员 / 封禁名单 在 dumpLayout 里看不到」记为「列表底部裁剪缺陷」——**实测不是裁剪**：ArkUI `List` 懒渲染只创建视口内子节点，视口外的 `ListItem` 不进 dumpLayout，「`ListItemGroup` 底边 == `List` 底边」被误读成裁剪；实际 `List` 可正常滚动，上滑后按钮即出现。② 由此还连带误判出「条件写在 `ListItem` 内层 `Column` 里不随 `activeTab` 重新求值」——**变体构建实测证伪**（条件写内层：成员 tab 显示、公告 tab 不显示）。**判据**：判「按钮是否可达 / 是否被裁剪」必须**先滚动再取 dumpLayout + 截图**，不能只看单次 dumpLayout 容器底边。**门禁**：新增 `check-cross-platform-group-management.mjs`（群管理入口归属门禁断言 **13 条**），挂入 `bun run check:theme`。**画布**：不改稿。

