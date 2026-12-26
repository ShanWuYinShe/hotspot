# Android 端 UI 走查基线

本文记录 Android 客户端**当前版本**的端上 UI 走查口径与已确认结论。已确认达标的页面不重复走查；新增页面按本文方法复测对应项。

## 走查环境

- 真机：`WQCDU20414003234`（YAL-AL50，Android 10，1080×2340/480dpi，状态栏+挖孔 inset 108px）；真机优先。
- 模拟器兜底：Windows 原生 AVD `HotSpotPhone`（1080×2400，API 36，`win-adb`），`adb reverse tcp:8888 tcp:8888` 联调 dev 后端。
- 构建：`./gradlew --no-daemon assembleDebug -PHOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888`。
- 账号：`admin@hotspot.local`（平台管理员，可进入管理后台）。
- 顶部安全区判据：`dumpsys window` 的 statusBars/cutout 为 108px 时，ComposeView 顶应为 0，页面首个内容容器只加一次 108px；登录页 `HotSpot` 文案顶约 297px。
- 主题入口：我的 → 设置 → 应用主题（星际/清野/水墨）+ 外观模式（浅色/深色）。
- 判定以**截图**为准；`uiautomator dump` 只用于定位，不单独作为页面正常的证据。

## 主题矩阵（管理后台）

覆盖 3 主题 × 明暗共 6 套，逐套进入「设置 → 管理后台」，检查管理首页与全部管理模块：举报审核、用户管理、群组管理、系统公告、统计分析、权限与角色、标签管理（重点看搜索框、筛选 tab、统计图表、列表行与操作按钮）。

| 主题 | 外观 | 管理首页 | 举报审核 | 结论 |
|---|---|---|---|---|
| 星际（vibrant） | 浅色 | 浅蓝画布 + 白色卡片，标题/说明对比清晰 | 搜索框、待处理计数、通过/驳回按钮对比正常 | 通过 |
| 星际（vibrant） | 深色 | 深蓝画布 + 深色卡片，文字/分隔线可见 | 搜索框与按钮（蓝底）在深色下可辨 | 通过 |
| 清野（forest） | 浅色 | 浅绿画布 + 白色卡片，层级正常 | 绿色主按钮与浅底对比正常 | 通过 |
| 清野（forest） | 深色 | 深绿画布 + 深灰卡片，文字对比正常 | 搜索框、按钮与背景分层清楚 | 通过 |
| 水墨（inkwash） | 浅色 | 米白画布 + 白色卡片，弱对比但可读 | 深色文字/按钮在米白底可读 | 通过 |
| 水墨（inkwash） | 深色 | 深灰画布 + 深色卡片，文字/图标可见 | 搜索框、按钮、计数文案可辨 | 通过 |

其余管理模块抽查（6 套主题均通过）：
- 用户管理/群组管理：搜索框、筛选 tab、行标题/副标题、封禁/解散按钮对比正常；
- 系统公告：级别 tab、搜索框、编辑/删除按钮在浅色/深色下均可辨；
- 统计分析：存量卡、近 7 日柱状图（主题强调色）、热门地点/区域列表文字与分隔线正常；
- 权限与角色：管理员/角色/权限 tab、授权/刷新按钮、角色摘要与「没有更多了」可读；
- 标签管理：搜索框、使用次数/创建时间副标题、屏蔽按钮对比正常。

共同检查项（6 套均通过）：

- 系统栏图标颜色随主题切换（浅色主题深色图标、深色主题浅色图标）；
- 页面背景/卡片/分隔线/次级文字层级可辨，无「白字白底」或「黑字黑底」；
- 搜索框 placeholder、空态/错误态、加载态沿用语义 token，无硬编码颜色；
- 管理后台入口卡片、行标题/副标题、列表行间距一致，无截断或重叠。

## 用户侧页面抽查

管理后台矩阵之外，按同样 6 套主题抽查用户侧核心页面（QA 账号，含 3 个群组）：

| 页面 | 检查内容 | 结论 |
|---|---|---|
| 首页信息流 | 推荐/关注 tab、图片卡、作者与位置浮层、底部导航 | 6 套均通过 |
| 瞬间详情 | 头图沉浸式、作者/标签/互动图标、评论与底部输入条 | 6 套均通过 |
| 附近 | 地图/列表、距离与位置文案、导航胶囊 | 6 套均通过 |
| 消息 | 搜索框、会话行、未读/在线点、底部导航选中态 | 6 套均通过 |
| 我的 | 资料卡、指标、我的内容入口 | 6 套均通过 |
| 群详情 | 封面卡、简介/成员/公告 tab、成员头像与公告卡、打开群聊按钮 | 6 套均通过 |

抽查未发现主题相关缺陷：图片卡遮罩文字可读、选中态与未选中态可区分、输入条与底部导航在深色下不刺眼。

其余用户页按同样 6 套主题抽查：

| 页面 | 检查内容 | 结论 |
|---|---|---|
| 搜索 | 输入框、用户/瞬间/群组 tab、空态提示 | 6 套均通过 |
| 通知中心 | 搜索框、未读点、已读/未读卡片、时间 | 6 套均通过 |
| 聊天会话 | 自己/他人气泡、时间戳、图片气泡、输入条与发送 | 6 套均通过 |
| 我的瞬间 | 发布/收藏 tab、私密与已删除占位、网格卡片 | 6 套均通过 |
| 我的群组 | 搜索框、成员数/最近消息副标题、列表卡 | 6 套均通过 |

## 交互态抽查

在 6 套主题下抽查覆盖层与全屏交互态：

| 交互态 | 检查内容 | 结论 |
|---|---|---|
| 消息长按操作面板 | 遮罩、面板背景、复制/举报项、分隔线、圆角 | 6 套均通过 |
| 聊天图片全屏查看器 | 黑色沉浸背景、关闭按钮、图片居中 | 6 套一致（有意固定深色） |
| 确认弹窗（退出登录/公告删除） | 容器、标题/正文、取消/危险按钮 | 6 套主题均通过（容器跟随主题 surface） |

长按操作面板的背景/文字/分隔线随主题变化，遮罩不会让底层内容失真；图片查看器固定黑底，属于设计预期，不随主题切换。

## 搜索相关页面走查

长列表搜索（用户/群组/标签、举报审核、系统公告、群组详情成员、统计区域下钻、通知中心、我的举报、屏蔽名单）按以下项检查：

- 搜索框在浅色/深色下均可见，placeholder 与输入文字对比正常；
- 输入关键词后显示「已加载/匹配」计数（或「共 N 条 · 匹配 M 条」），清空后恢复全量；
- 无匹配时显示独立空态，不回退为「暂无数据」；
- 搜索期间列表滚动位置与底部「加载更多」/「没有更多了」状态一致。

## 复现方式

```bash
# 启动模拟器并安装 debug 包（需本机 Android SDK）
adb reverse tcp:8888 tcp:8888
adb install -r androidapp/app/build/outputs/apk/debug/app-debug.apk

# 登录后：我的 → 设置 → 应用主题/外观模式，逐套切换；
# 再进入 设置 → 管理后台，截图管理首页与举报审核列表。
```

截图仅作为 PR 附件，不入库。

## 未覆盖项

- 本次矩阵覆盖管理后台全部模块 + 用户侧 11 个页面（首页/瞬间详情/附近/消息/我的/群详情/搜索/通知中心/聊天会话/我的瞬间/我的群组）；聊天文件/语音等媒体状态、消息长按面板等交互态未逐套重拍，新增/改动时按本文矩阵补测；
- 消息编辑（长按面板「编辑」入口 / 面板内 TextArea / 气泡「· 已编辑」标记）本轮仅在 vibrant 浅色真机走查私聊与群聊，未逐套重拍主题矩阵。
- 平板/横屏、字体放大、TalkBack 无障碍尚未纳入本矩阵；
- 无自动化主题截图门禁，依赖端上人工走查。

## 真机联调记录（YAL-AL50 · Android 10 · 横屏 2340×1080）

**环境**：debug 包以 `HOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888` 构建，主开发环境经 `adb reverse tcp:8888 tcp:8888` 串联；账号 qa@hotspot.local。

**登录页控件定位（踩坑）**：设备横屏时登录页「账号 → 密码」在纵向滚动容器内，密码步的输入框与「登录」按钮初始在屏幕外：

- 直接 `input tap` 可见区域只命中账号框；
- 必须 `input swipe 1170 950 1170 300 300` 上滑把密码框（EditText bounds `[324,171][2040,315]`）与「登录」按钮（`[1149,547][1233,602]`）滚入视口后再输入；
- 未先 `adb reverse` 就点登录会报「网络连接失败，请检查网络后重试」（端内 base URL 为 127.0.0.1:8888），补 reverse 后同一操作即成功。

**已走查**：登录成功 → 首屏「为你推荐」信息流、个人中心（鹿鸣 / 在线 / 8 瞬间 · 4 粉丝 · 8 关注）渲染正常，无 ANR/崩溃。

**待补**：我的分享（搜索）、他人主页（群组 / 反应过的瞬间 / 隐私提示）、通知中心（六档）三个页面的端上截图——本轮受设备旋转与控件滚动限制，仅完成登录链路与首屏验证，下轮继续。

**入口纠偏（下轮走查必读）**：「我的分享」「我的举报」不在个人中心列表里，而在 **设置页**（`SettingsScreen.kt` 系统与关于分组，`title = "我的分享"` / `"我的举报"`）。个人中心（`MeScreen`）只有资料卡 + 编辑资料/设置两个按钮。上轮在个人中心上滑找不到入口属走查路径错误，不是布局缺陷；下轮从「我的 → 设置 → 我的分享」进入。

## 首页评论图标语义

首页卡片评论入口此前复用 `Icons.Filled.MailOutline`（信封），与评论语义不符；Figma/Harmony 均为对话气泡。

- 改为内联 `CommentBubbleIcon`（Material chat bubble 路径），不新增依赖；
- 真机 WQCDU20414003234 深色主题改前/改后截图；点赞/评论计数与布局不变。


## C86 登记：Android `typography.labelSmall`（11sp/500）次要文字字重系统性 backlog

- **事实**：Android `Type.kt:46` 定义 `labelSmall = style(fs.xs, 15f, FontWeight.Medium)` → **11sp / 行高 15 / 字重 500**；
  而 Figma 的次要文字档位是 **11px / 400**（会话行时间、枢纽行距离等）。Android 端凡是直接用 `typography.labelSmall`
  的次要文字，字重都比稿重一档（500 vs 400）。
- **已修（2 处，均在会话/行式条这类高频行）**：
  - `screens/MessagesScreen.kt` 会话行时间（11·500 → **11·400**，C86）
  - `components/NearbyCards.kt` `NearbyUserRow` 距离（11·500 → **11·400**，C85）
- **C91 已收敛（批 1：消息 / 通知 / 关系，9 处）**：复用既有 `HotSpotTextStyles.caption`(11/15/400) / `micro`(10/15/400)：
  - `screens/MessagesScreen.kt` 2→**0**：未读/已读 meta → `caption`；「最近」→ `micro.copy(letterSpacing = 1.4.sp)`（Web `.eyebrow` / 鸿蒙 `XS2 + EYEBROW`）
  - `screens/NotifyScreen.kt` 4→**2**：通知行时间 → `caption`（Figma 通知时间 11/400）；公告时间 → `micro`（Web `text-xxs` / 鸿蒙 `XS2`）；分组计数 2 处保留 `labelSmall`（Figma/SectionHead count 11/500）；分组标题 2 处（`NotifyGroupHeader`「新消息」+「平台公告」）`titleSmall` 12/600 主色 → `eyebrow` 10/500 次色 + 图标次色（Figma 10/500 次色；Web `SectionHead eyebrow` / 鸿蒙 `buildGroupHeader`）
  - `screens/RelationshipsScreen.kt` 5→**0**：tab 计数 → `micro`（Figma 10/400）；屏蔽说明 / 屏蔽行 meta / 关系副文 / 在线离线 → `caption`（Figma 11/400；Web `text-xs`）
- **C92 已收敛（批 2：附近模块，8 处 + 距离色）**：
  - `components/NearbyCards.kt` 16→**8**：`NearbyLocationChip` 文本 / `NearbyStatsCard` 副标 → `caption`（11/400；Figma 附近各页副标 11/400）；`NearbyGroupCard` / `NearbyGroupListCard` 成员 → `caption`、距离 → `caption` + **accent**（图标同步 accent；Figma 群组卡距离 11/400 accent / Web `GroupCard` `text-accent-default`）；`NearbyGroupListCard` 分类胶囊 + `NearbyMomentCard` 日期角标 → `micro.copy(fontWeight = Medium)`（10/500，Figma 10/500）。
  - 保留 8 处 `labelSmall`（Figma 11/500：`NearbyStatItem` 统计标签 / `NearbySectionHead` 计数与「查看全部」/ `NearbyFilterChips`（显式字重）/ `NearbyFollowButton` / `NearbyMomentCard` 作者与赞评计数）；`NearbyPeopleScreen`「排序」、`NearbyGroupsScreen`「人在线」保留（Figma 11/500）。
- **C93 已收敛（批 3：瞬间模块 `MomentCard.kt` 首页 compact 卡片，4 处 labelSmall 替换）**：
  - `components/MomentCard.kt` 7→**3**：compact 作者 `fontWeight` 条件 `Medium`（11/500；原 SemiBold 600）；compact 位置 → `micro`（10/400）；compact 正文 `labelSmall.copy(SemiBold)` 11/600 → `titleMedium` 14/500（条件 Medium，非 compact 保持 SemiBold）；compact 标签 → `micro.copy(Medium)`（10/500）；compact 底部时间 → `micro`（10/400）。对齐 Figma 首页信息流 `1298:114`；三端联动：Web `HomeFeedItem` 作者/正文 `font-semibold`→`font-medium` + 图数角标去 `sm:text-xs`、鸿蒙 `MomentFeedCard` overlay 作者 SEMIBOLD→MEDIUM + `1/n` 补 MEDIUM + `MediaActionButton` 计数 12→11 保持 Medium。
  - 保留 3 处 `labelSmall`：compact 作者 style、非 compact 顶部时间（搜索热门动态 Figma 无对应卡，未核）、`ActionCount`（11/500）。
- **C94 附近瞬间卡三端字阶/字重对齐（Android `NearbyMomentCard` 文字卡正文 12/500）**：`NearbyCards.kt` 文字卡正文补 `fontWeight = FontWeight.Medium`（`Type.kt` `bodyMedium = style(fs.sm=12, 17f)` 默认 400 → 12/500 lh 17，对齐 Figma 附近瞬间 `1299:3028` / 平板 `1302:8513` / 桌面 `1303:17007` 文字卡正文 12/500 lh 19.5）；图片卡无压图正文（信息在图片下方，与 Figma 图上卡无正文一致，与 Web/鸿蒙保留图上正文不同）；`NearbyMomentCard` 无标签胶囊（Figma/Web/鸿蒙有）；`labelSmall` 仍 **146 处 / 39 文件**（本批未增减）。
- **C95 已收敛（批 4：详情/个人资料 4 文件，17 处替换）**：
  - `screens/MomentDetailScreen.kt` 4→**1**：作者次级行 `bodyMedium` 12/400 + `buildAnnotatedString` 位置段 `SpanStyle(Medium)` 12/500（对齐 Figma `1299:2750 / 1302:8233 / 1303:16508`）；`DetailCount` → `HotSpotTextStyles.numeric` 12/500；编辑对话框标签计数 → `caption` 11/400；`TopicTag` 保留 `labelSmall` 11/500。
  - `screens/MeScreen.kt` 6→**2**：@句柄/位置/分区说明/菜单副文 → `caption` 11/400；统计标签/菜单计数保留 `labelSmall` 11/500。
  - `screens/UserProfileScreen.kt` 10→**5**：备注提示/句柄/位置/屏蔽提示 → `caption` 11/400；`GalleryEmpty` 说明 → `bodyMedium` 字号/字重 12/400（对齐 Web `EmptyState` `text-sm` / 鸿蒙 `SM`；行高差 Android lh 17 vs Web ~19.5 未端上验）；3 处分区计数/标签/统计标签保留 `labelSmall` 11/500。
  - `screens/EditProfileScreen.kt` 6→**1**：@句柄/头像提示/字数计数/标签计数/分区说明 → `caption` 11/400；标签保留 `labelSmall` 11/500；`SelectablePill` / `TagFlow` 选中字重 `Medium`→`SemiBold`（600，对齐 Web `TagPill` / 鸿蒙 `ProfileEditPage`）。
  - 跨端 C95 断言 **红 23 → 绿 0**；鸿蒙 `MomentDetailPage` 位置/点/时间 `XS`→`SM` 12；Web 已对齐未改。
- **C96 已收敛（批 5：设置页，1 文件 20 处替换）**：
  - `screens/SettingsScreen.kt` 20→**0**：18 处说明/辅助/状态/错误 → `caption` 11/400（对齐 Figma 设置三端 `1299:3818 / 1302:9713 / 1303:18493` 11/400）；`ThemeOptionCard` / `DarkModeOptionCard` 选项标签 → `caption.copy(fontWeight = FontWeight.SemiBold)` 11/600（对齐 Web `AppearanceSection` `text-xs sm:text-sm font-semibold` / 鸿蒙 `SettingsSupport.ets:264-266` `XS+SEMIBOLD`；Figma 移动 11/500 加权映射 600，平板/桌面 12/500 断点差登记）；Web/鸿蒙已对齐未改。
  - 跨端 C96 断言 **红 7 → 绿 0**；`labelSmall` 129/39 → **109/38**（`SettingsScreen.kt` 行移除，表 38 行合计 109）；Figma 画板实拍 `figma-settings-mobile.png`（390×891）+ 三端探针 `probe_c96_settings_all_out.json`。
- **C97 已收敛（批 6：管理后台公告/举报/群组详情 3 文件 10 处替换）**：
  - `screens/AdminAnnouncementsScreen.kt` 3→**0**、`screens/AdminReportsScreen.kt` 4→**0**、`screens/AdminGroupDetailScreen.kt` 3→**0**：汇总/时间/发布人·阅读·推送 meta/裁决提示/举报人 meta/群组与群主 ID/成员角色·加入时间 → `caption` 11/400（Figma 举报 `1297:104573` 11/400；公告/概览无直接稿内样本或 Android 适配，按平台 helper/后台 secondary 口径登记）。
  - `screens/AdminHomeScreen.kt` 原保持 **1**（Android-only 概览说明无稿内样本）→ **C104 已收口 1→0（caption 11/400）**。
  - 跨端 C97 断言 **红 11 → 绿 0**；`labelSmall` 109/38 → **99/35**（3 行移除，表 35 行合计 99）；Figma 画板实拍 `figma-admin-announcements-mobile.png` / `figma-admin-reports-mobile.png`。
- **C98 已收敛（批 7：管理后台标签/用户 3 文件 4 处归零 + 鸿蒙个人资料统计标签）**：
  - `screens/AdminTagsScreen.kt` 2→**0**：`已屏蔽` → `micro.copy(Medium)` 10/500（对齐 Figma 用户状态徽标 10/500 / Web Badge sm）；`使用 N 次 · 创建于 …` meta → `caption` 11/400（Android 卡片附加 meta；Web 表格分列 12/400 且创建时间移动端隐藏，登记布局差）。
  - `screens/AdminUsersScreen.kt` 1→**0**、`screens/AdminUserDetailScreen.kt` 1→**0**：`正常/已封禁` → `micro.copy(Medium)` 10/500（对齐 Figma 用户状态药丸 10/500 / Web Badge sm 10/500；Android 纯文字无胶囊底色/边框且颜色 textSecondary/danger（Figma/Web online/danger on-soft + 淡底胶囊）登记形态与配色差；详情页 Android-only）。
  - 鸿蒙 `ProfileHeaderAtoms.ets` 宽屏统计标签 XS2(10)→XS(11) + `lineHeight(textLineHeight(XS))` + `MEDIUM`（补 `textLineHeight` 导入）；`ExternalProfileView.ets` `statItem` 标签补 `MEDIUM`（均 11/500，对齐 Figma 统计标签；颜色/大写/字距保留既有宽屏样式）。
  - 跨端 C98 断言 **红 16 → 绿 0**；`labelSmall` 99/35 → **95/32**（3 行移除，表 32 行合计 95）；Figma 画板实拍 `figma-admin-tags-mobile.png` / `figma-admin-users-mobile.png`。
- **C99 已收敛（批 8：管理后台审计/统计 2 文件 13 处替换）**：
  - `screens/AdminAuditScreen.kt` 11→**6**：搜索汇总、对话框日志 ID meta、`AuditRow` 目标行/详情/网络 → `caption` 11/400（Web 审计目标 `text-xs` 11/400 + 平台 secondary；动态状态登记）；保留时间筛选 11/500、详情标题、复制按钮、`DetailLine` 标签、目标 accent 标签、operator·time 混合行 6 处。
  - `screens/AdminStatsScreen.kt` 11→**3**：`合计 · 统计于` → `micro` 10/400（Figma `统计生成于` 10/400 / Web `text-xxs`）；点击行提示、明细汇总、明细 meta、`PlaceRow`/`RegionRow` 排名+breakdown 7 处 → `caption` 11/400；保留 `TotalCell` 统计卡标签 11/500（Figma）与 `TrendChart` 数值/日期轴 2 处（Figma 趋势关无样本、Web 日期轴 10/400，登记后续）。
  - 鸿蒙 `features/admin` 仅 `AdminOverviewPage`，无审计/统计页面；Web 已对齐零改动。跨端 C99 断言 **红 11 → 绿 0**；`labelSmall` 95/32 → **82/32**（表 32 行合计 82）；Figma 画板实拍 `figma-admin-audit-mobile.png` / `figma-admin-stats-mobile.png`。
- **C100 已收敛（批 9：管理后台角色权限 7→0 + 统计 TrendChart 3→1）**：
  - `screens/AdminRbacScreen.kt` 7→**0**：已选/搜索中/candidate ID/最近授权/权限键列表 → `caption` 11/400；`permission.description` → `micro` 10/400（Web `text-xxs`）；`N 项权限` → `micro.copy(Medium)` 10/500（Figma 角色 `7 项` 徽标 10/500 / Web Badge sm）；补 `HotSpotTextStyles`/`FontWeight` 导入；登记已选 Android-only、candidate ID Web 等宽未沿用、最近授权/权限列表 Android 追加、角色名/管理员昵称 Figma 12/400 vs Android 14/400 未改。
  - `screens/AdminStatsScreen.kt` 3→**1**：`TrendChart` 数值/日期轴 → `micro` 10/400（关闭 C99 登记；Figma 趋势关无样本、Web 日期轴 `text-xxs` 10/400）；保留 `TotalCell` 统计卡标签 11/500。
  - 跨端 C100 断言 **红 15 → 绿 0**（同步更新 C99 统计断言）；`labelSmall` 82/32 → **73/31**（`AdminRbacScreen` 行移除、`AdminStatsScreen` 3→1；表 31 行合计 73）；Figma 画板实拍 `figma-admin-rbac-mobile.png`。
- **C101 已收敛（批 10：我的举报 5→1 / 我的分享 3→1 / 会话管理 3→0 + 鸿蒙我的举报时间/会话 meta）**：
  - `screens/ReportsScreen.kt` 5→**1**：条数/提交描述/时间/处理结果说明 → `caption` 11/400；动作标签「未构成违规」保留 `labelSmall` + Medium（11/500，Figma `/Web Badge status`）。
  - `screens/MySharesScreen.kt` 3→**1**：副标/创建时间 → `caption` 11/400（Figma 11/400 / Web text-xs）；「链接已失效」保留 `labelSmall` 11/500（Figma `有效`/Web Badge status；纯文字无胶囊形态差登记）→ **C106 已收口 1→0（改 `caption` 11/400，状态由上方「已失效」药丸承载）**。
  - `screens/SessionManagementScreen.kt` 3→**0**：提示/设备 meta/最近活跃 → `caption` 11/400（Web 设备行 text-xs；无 Figma 独立画板）。
  - 鸿蒙 `MyReportsPage` 时间 XS2 10/textTertiary → XS 11/textSecondary（字号对齐 Figma 11/400；色对齐 Web/Android）；`SettingsSupport` 会话创建/最近活跃 SM 12 → XS 11；`MySharesPage` 富卡（副标 14/meta 12）差异登记不改。
  - 跨端 C101 断言 **红 17 → 绿 0**；`labelSmall` 73/31 → **64/30**（表 30 行合计 64）；Figma 画板实拍 `figma-reports-mobile.png` / `figma-shares-mobile.png`。
- **C102 已收敛（批 11：发布 6→0 / 创建群组 4→2 / 群聊 3→0 / 私聊回复条 1→0 + 鸿蒙发布/群组/系统消息）**：
  - `screens/PublishScreen.kt` 6→**0**：字数计数/位置说明 → `caption` 11/400；图片计数/添加/氛围计数 → `micro` 10/400；发布状态 → `micro.copy(Medium)` 10/500（Web Badge sm）；补导入。
  - `screens/CreateGroupScreen.kt` 4→**2**：封面提示/位置说明 → `caption` 11/400；「移除封面」保留 `labelSmall` 11/500 动作档；分类 chip 保留 `labelSmall` 11 + 选中 SemiBold 600；补导入。
  - `screens/GroupChatScreen.kt` 3→**0**：回复条/提及标题 → `caption` 11/400；系统消息 → `chat` 14/400；页头群名 titleLarge 20/600、成员数 caption 11/400。
  - `screens/ChatScreen.kt` 1→**0**：回复条 → `caption` 11/400。
  - `components/MoodChips.kt` 保留 1（氛围 chip 11）选中 SemiBold 600；鸿蒙 `CreateMomentPage` 计数/添加/状态字号字重 + 氛围 chip SEMIBOLD，`CreateGroupPage` 分类 chip 12→11，`ChatMessageItem` 系统消息 12→14 + chat 行高。
  - 跨端 C102 断言 **红 28 → 绿 0**；`labelSmall` 64/30 → **52/27**（3 行移除、CreateGroup 4→2；表 27 行合计 52）；Figma 群聊画板实拍 `figma-groupchat-mobile.png` / `figma-groupchat-tablet.png`。
- **C103 已收敛（批 12：视频/图片失败/反应胶囊/群信息编辑/举报对话框/群设置/群邀请弹窗 7 文件 10 处 + 鸿蒙 2 处）**：
  - `components/ChatVideoBubble.kt` 2→**0**：文件名 `caption.copy(Medium)` 11/500（Android-only 压视频角标）、时长 `caption` 11/400；补导入。
  - `components/ChatImageBubble.kt` 1→**0**：「点击重试」`caption` 11/400（Web `text-xs` / 鸿蒙 `XS`）；补导入。
  - `components/MessageReactionBadge.kt` 1→**0**：计数 `caption` 11/400（Web/鸿蒙 `XS`；胶囊几何差登记）；补导入。
  - `components/GroupInfoEditorDialog.kt` 2→**0**：头像提示/上传错误 `caption` 11/400；补导入。
  - `components/ReportDialog.kt` 2→**0**：说明 `caption` 11/400；原因 chip `caption` + 选中 SemiBold 600；补 `FontWeight`/`HotSpotTextStyles` 导入。
  - `components/GroupSettingsDialog.kt` 1→**0**：`JoinMethodRow` 说明 `caption` 11/400；补导入。
  - `components/GroupSentInvitesDialog.kt` 1→**0**：邀请状态 `caption` 11/400（保留 pending accent）；补导入。
  - `components/FullscreenImageViewer.kt` 保留 1（Web ImageViewer 页码 11/500 / 鸿蒙 XS+MEDIUM 已对齐）。
  - 鸿蒙 `ChatMessageItem` 图片失败标题 `XS` 11→`SM` 12 + 行高；`GroupDetailPage` 群头像编辑提示 `SM` 12→`XS` 11 + 行高。
  - 跨端 C103 断言 **红 27 → 绿 0**；`labelSmall` 52/27 → **42/20**（7 行移除；表 20 行合计 42）；参考实拍 `reference-groupchat-mobile.png` + `probe_c103_text_out.json`。
- **C104 已收敛（批 13：黑名单 2→0 / 管理后台概览 1→0 + 审计拆行与完整时间 + Dock/查看全部字重）**：
  - `screens/BlockedUsersScreen.kt` 2→**0**：顶部说明/行 meta → `caption` 11/400（Web SectionBlocked `text-xs` / 鸿蒙 `buildUserLine` `XS`）；补导入。
  - `screens/AdminHomeScreen.kt` 1→**0**：平台说明 → `caption` 11/400（Web /admin 身份行 11/400 / Figma 概览权限文案 11/400；Android-only 入口页登记）；补导入。
  - `screens/AdminAuditScreen.kt` 6→**6**：`AuditRow` 操作者保持 `labelSmall` 11/500，分隔符 + 时间改 `bodyMedium` 12/400（Figma 审计 12/400）；`Format.kt` 新增 `TimeFormat.dateTime`（`yyyy-MM-dd HH:mm`）用于审计行与详情。
  - `components/BottomNav.kt` 1→**1**：未选中 `Normal`→`Medium` 500（Figma Dock 11/500 / Web NavTab 500 / 鸿蒙 PhoneLayout 500）；选中仍 SemiBold 600 + 指示条。
  - Web `SectionHead.svelte` action 加 `font-medium`（11/500，对齐 Figma 搜索/附近 查看全部）；鸿蒙 `SearchPage.ets`「查看全部」加 `MEDIUM` 500；`SearchScreen` 1、`MomentCard` 3 等 canonical 项保留。
  - 跨端 C104 断言 **红 16 → 绿 0**（同步 C97 AdminHome 断言）；`labelSmall` 42/20 → **39/18**（2 行移除；表 18 行合计 39）；Figma 审计/搜索画板实拍 `figma-admin-audit-mobile.png` / `figma-search-mobile.png`。
- **C105 已收敛（管理后台列表视觉对齐：名称 12/400 + 状态/级别/权限/标签 Badge 胶囊，Android 7 文件；本轮不涉 `labelSmall`，计数保持 39/18）**：
  - `components/Badge.kt`：`Text` 补 `overflow = TextOverflow.Ellipsis`（已有 `maxLines = 1`，对齐 Web `truncate`）。
  - `screens/AdminUsersScreen.kt`：昵称 14→**12/400**；状态纯文字 → `Badge(SM, DANGER/ONLINE)` 软底胶囊（Figma `1297:104854` 状态 10/500 / Web Badge sm）。
  - `screens/AdminUserDetailScreen.kt`：状态 → `Badge(SM, DANGER/ONLINE)`（Android-only 详情页沿用后台口径）。
  - `screens/AdminTagsScreen.kt`：标签名 → `Badge("#" + name, ACCENT, SM)`；已屏蔽 → `Badge(DANGER, SM)`（Figma `1297:104755` `#tag` 10/500）。
  - `screens/AdminAnnouncementsScreen.kt`：级别文案 `通知/警告/错误` → `信息/警告/严重`；标题去 `[级别] ` 前缀改 **12/400**；级别 → `Badge(SM, NEUTRAL/WARNING/DANGER)` 置于标题与时间之间（Figma `1268:104159`）。
  - `screens/AdminGroupsScreen.kt`：群名与 meta 14/11 → **12/400**（解散确认对话框 `bodySmall` 保留；Figma `1297:104362` 单元格 12/400）。
  - `screens/AdminRbacScreen.kt`：`AdminRow` 昵称 14→**12/400** + `superadmin`/`N 项` `Badge(SM, ACCENT/NEUTRAL)` + 角色列独立 12/400（无角色 `—`，删 `roleSuffix`）；`RoleRow` 角色名 14→**12/400** + 权限数 `Badge("N 项", NEUTRAL, SM)`（Figma `1297:104460`）。
  - C98/C100 登记的「状态纯文字无胶囊」「角色名/管理员昵称 14/400 未改」在此收口；Web/鸿蒙已对齐未改；跨端 C105 断言 **红 40（校准 1 条期望）→ 绿 0**；Figma 画板实拍 `figma-admin-users-mobile.png` / `figma-admin-tags-mobile.png` / `figma-admin-rbac-mobile.png` / `figma-admin-announcements-mobile.png` / `figma-admin-groups-mobile.png`。
- **C106 已收敛（我的分享状态药丸/文案 + 鸿蒙富卡副标/meta 对齐，Android 1 文件 + 鸿蒙 1 文件）**：
  - `screens/MySharesScreen.kt` **1→0**：状态药丸由 OUTLINE/WARNING（长期有效/有效期至/已撤销）改 `Badge(status)`：`有效`（ONLINE）/ `已失效`（NEUTRAL），对齐 Figma `1299:2325` 绿色软底 `有效` 11/500 / Web Badge status online·neutral；创建时间行并入 ` · 有效期至 …`（对齐 Web）；失效提示 `链接已失效` 由 `labelSmall` 11/500 改 `caption` 11/400（状态由上方药丸承载，行移除）。
  - 鸿蒙 `features/share/pages/MySharesPage.ets`：`shareStatusText` `进行中/已撤销` → `有效/已失效`；状态色改 `textStatusOnlineOnSoft + success 软底` / `textSecondary + neutral 软底`；富卡内容标题 `LG` 16 → `SM` 12 Medium（对齐 Figma 标题 12/500 / Web `text-sm font-medium` / Android `titleSmall`）；副标 `MD` 14 → `XS` 11 + `textLineHeight(XS)` + 单行省略；`分享代码` 与类型/创建/有效期 meta 12 → `XS` 11 + `textLineHeight(XS)`（对齐 Figma 我的分享 11/400 / Web text-xs）。
  - 跨端 C106 断言 **红 22 → 绿 0**（同步 C71 状态药丸断言为 2 分支、C101 MyShares 计数断言）；`labelSmall` 39/18 → **38/17**（`MySharesScreen` 行移除；表 17 行合计 38）；Figma 画板实拍 `figma-shares-mobile.png`（复用 C101 同一未改画板）+ `probe_c106_shares_out.json`。
  - 登记：鸿蒙富卡版式（封面/分享代码/分享状态独立区/`撤销分享`）与 Figma/Web 列表行版式差、Android 分享卡无缩略图/类型徽章置顶版式差保留；Figma 无已失效样本按 Web `已失效`/neutral；后端 `is_revoked` 覆盖过期与撤销（`repo_postgres_read.go` + 契约测试），鸿蒙动作位/状态说明文案同步改 `已失效`/`链接已失效`；鸿蒙副标保留 2 行、富卡标题 16 → 12/500。
- **C107 已收敛（个人中心 / 他人主页「分区标题 + 分区计数」跨端档位对齐，Android 3 文件 + 鸿蒙 1 文件）**：
  - `screens/MeScreen.kt`：`我的内容` 分区头 `titleSmall + SemiBold`(12/600) → `bodyLarge + SemiBold` **14/600**（Figma `1299:2374` 14/500 加权口径 / Web `SectionHead` `text-md font-semibold` / 鸿蒙 `ProfileDataSection` 14/600）。
  - `screens/UserProfileScreen.kt`：`最近瞬间` 分区头 → **14/600**；`群组` / `反应过的瞬间` 分区头 `titleSmall + SemiBold`(12/600) → `titleSmall` **12/500**（Figma `1299:4095` / `1302:10045` / `1303:19111` 三断点 12/500 / Web `UserCollections` h2 `text-sm font-medium`）；两处分区计数 `labelSmall` 11/500 → `HotSpotTextStyles.numeric` **12/500**（画布 12/500 / Web 计数随 h2 继承 12/500）；群组行标题由共享 `ListRow` 14/500 → `titleStyle = MaterialTheme.typography.titleSmall` **12/500**（画布群组名 12/500 / Web / 鸿蒙 12/500），消除「12/500 分区头低于 14/500 行标题」倒挂。
  - `components/Surfaces.kt`：`ListRow` 新增可选参数 `titleStyle: TextStyle = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium)`（默认 14/500 不变，其余 30 处调用点不受影响）。
  - 鸿蒙 `features/me/components/ExternalProfileView.ets`：`最近瞬间` 分区计数补 `MEDIUM`（11/400 → **11/500**）；`buildSectionHeader`（群组/反应过的瞬间）标题 `MD + SEMIBOLD` → `SM + MEDIUM` **12/500**、计数 `XS` 无字重(11/400) → `SM + MEDIUM` **12/500**。Web 已对齐零改动。
  - 跨端 C107 断言 **红 12 → 绿 0**（同步 C95 `labelSmall` 断言 5 → 3）；`labelSmall` 38/17 → **36/17**（`UserProfileScreen.kt` 2 处移出；表 17 行合计 36）；**真机实拍**（YAL-AL50 / Android 10 / `WQCDU20414003234`）：个人中心 `我的内容` 文本盒高 48→55px（12sp→14sp），他人主页 `最近瞬间` 48→55px、`群组`/`反应过的瞬间` 计数 39→42px、群组行标题 55→48px；Figma 证据为 C95 归档探针（**复用，画布未改**）。
  - 登记：平板/桌面画板无「最近瞬间」标题文本样本（仅计数 11/500）；移动画板无「反应过的瞬间」分区头样本；分区头图标色三端不一（鸿蒙 accent / Android textPrimary / Web accent-default）本轮只对齐字号字重；设置页行标题 `titleSmall + SemiBold`(12/600) vs 画布 12/500 属设置页域差异，未扩范围 → **C108 已收口**。
- **C108 已收敛（设置页「分区标题 + 行标题 + 账号名 + 编辑资料动作」跨端档位对齐，Android 1 文件 + Web 1 文件 + 鸿蒙 1 文件）**：
  - `screens/SettingsScreen.kt`：
    - `SettingsSectionTitle`（9 个分区共用）分区标题 `titleSmall + SemiBold`(12/600) → `bodyLarge + SemiBold` **14/600**（Figma `1299:3818` / `1302:9713` / `1303:18493` 三断点 14/500 加权口径 / Web `SettingsSection` `text-md font-semibold` / 鸿蒙 `SettingsGroupLabel` 14/600）。
    - 行标题 10 处（`附近新瞬间通知`/`账号可见性`/`位置共享`/`允许被搜索`/`允许关注`/`允许私信`/`应用主题`/`外观模式`/地图锚点名/`VisibilityToggle` 标题）`titleSmall + SemiBold`(12/600) → `titleSmall` 纯 **12/500**（画布行标题 12/500 / Web `SettingRow` `text-sm font-medium` / 鸿蒙 `SM + MEDIUM`）。
    - 设置页 `ListRow` 11 处（`我的举报`/`我的分享`/`升级为正式账号`/`修改密码`/`登录设备`/`删除账号`/`版本`/`检查更新`/`屏蔽名单`/`管理后台`/`退出登录`）由共享默认 14/500 → `titleStyle = MaterialTheme.typography.titleSmall` **12/500**（复用 C107 已加的可选参数；`ListRow` 默认值不变，其余 18 处调用点不受影响）。
    - 账号名 `bodyLarge + SemiBold`(14/600) → `titleSmall` **12/500**（画布「鹿鸣」12/500）。
    - 「编辑资料」`labelMedium`(12/500) + `colors.accent` → `HotSpotTextStyles.caption` **11/400** + `colors.textSecondary`（chevron tint 同步；画布 11/400 次色 / Web `text-xs text-text-secondary` / 鸿蒙 `XS`+`textSecondary`）。
  - Web `frontend/src/routes/(app)/settings/+page.svelte`：账号名 `text-sm font-semibold`(12/600) → `text-sm font-medium` **12/500**（该文件 `font-semibold` 归零）。
  - 鸿蒙 `features/settings/pages/SettingsPage.ets`：账号名 `.fontWeight(SEMIBOLD)` → `.fontWeight(MEDIUM)` **12/500**（`SM` 字号不变）。
  - 跨端 C108 断言 **红 9 → 绿 0**（同步 C96 `caption 18` → 19、C107 `ListRow titleStyle` 断言措辞）；`labelSmall` **36/17 不变**（本轮未增减）；**真机实拍**（YAL-AL50 / Android 10 / `WQCDU20414003234`）：设置页改前/改后同滚动区段对照 3 组（`device-01/02/03-settings-*-before.png` → `*-after.png`；改后分区标题变大、其后内容整体下移约 35px），`uiautomator` 文本盒高实测分区标题 **48→55px**（12→14sp）、账号名 **55→48px**（14→12sp）、「编辑资料」**48→44px**（12→11sp）、`ListRow` 行标题（`版本`）**55→48px**（14→12sp）；颜色量化：编辑资料主色 **RGB(91,156,246) accent → RGB(163,177,196) 次色灰**；Figma 证据为 C96 归档探针 + 归档画板实拍（**复用，画布未改**）。
  - 登记：无稿内直接样本的行按行标题角色类推 12/500；Android 地图与位置区内容为锚点位置、画布为地图源底图切换（内容差保留）；鸿蒙 `ThemeSheet` 大图预览补充弹层（web 无对应、画布无样本）18/500 登记不改，设置页内联选卡 11/600 沿用 C96 口径；本机真机无独立 600 字面，行标题 600→500 降权不可见，属实现口径对齐画布。
- **C109 已收敛（通知中心 / 关系页 / 我的举报 字号档位对齐，Android 3 文件 + 鸿蒙 3 文件）**：
  - `screens/NotifyScreen.kt`：通知行标题 `bodyLarge`(14) → `titleSmall` **12**（画布 `1299:3575` 动作文案 12/400；Web `NotifyRow` `text-sm` 12、鸿蒙 `NotificationCenter` `SM` 12 已对齐）。
  - `screens/RelationshipsScreen.kt`：关系行昵称 2 处（好友行 + 黑名单行）`bodyLarge + Medium`(14/500) → `titleSmall` **12/500**（画布 `1299:2219` 12/500；Web `EntityRow` `text-sm font-medium` 12/500 已对齐）；关系页 tab 标签 `bodyMedium`(12) → `bodySmall` **11**、选中标签色 `colors.textPrimary` → `colors.accent`（画布 `1299:2200` 选中 RGB(39,82,154) accent；Web pills accent-soft + accent 字、鸿蒙 `TabsPillGroup` accentMuted + accent 字已对齐）。
  - `screens/ReportsScreen.kt`：我的举报筛选 tab 标签 `labelMedium`(12) → `bodySmall` **11**（画布 `1299:2287` `全部` 11/500 选中；Web `TabBar` pills `text-xs` 11 已对齐）。
  - 鸿蒙 `features/settings/pages/SettingsSupport.ets` `buildUserLine`：关系行昵称 `FONT.SIZE.MD`(14) → `FONT.SIZE.SM` **12/500**。
  - 鸿蒙 `components/TabsPillGroup.ets`：新增可选参数 `labelSize: number = DesignConstants.FONT.SIZE.SM`（**默认 12 不变**），标签改走 `.fontSize(this.labelSize)`；`features/settings/pages/RelationshipHubPage.ets` 与 `features/me/pages/MyReportsPage.ets` 传 `labelSize: DesignConstants.FONT.SIZE.XS` → **11**（计数胶囊仍 10fp Regular 400）。
  - 跨端 C109 断言 **红 10 → 绿 0**（同步 C91 `NotifyScreen titleSmall 2` → 3）；`labelSmall` **36/17 不变**；**真机实拍**（YAL-AL50 / Android 10 / `WQCDU20414003234`，**深色主题**，亮色主题本轮未实拍）：关系页 / 通知中心 / 我的举报 改前改后对照共 6 张（`device-01-relations-before|after.png`、`device-02-notify-before|after.png`、`device-03-reports-before|after.png`），`uiautomator` 文本盒高实测：关系页 tab 标签 **48→44px**（12→11sp）、关系行昵称 **55→48px**（14→12sp）、通知行标题 **55→48px**（14→12sp）、我的举报 tab 标签 **48→44px**（12→11sp）；Figma 证据为 C91/C101 归档探针（**复用，画布未改**；本轮 `figma-mcp shot`/`get_metadata` 持续 fetch failed 无新实拍）。
  - 登记：画布两板 tab 档位不同（关系页/我的举报 11px vs 通知中心 12px）→ 按板逐一对齐、共享组件默认值不动；鸿蒙 `MomentPage`/`MomentsFeedPage` 的 pills 仍 12（无画布样本）与 Web pills 11 的跨端差；Android 关系页选中下划线（18×2dp accent）无画布样本；`发消息` 按钮画布 11/500 vs Android/鸿蒙共享原语 small 12；Android 通知行结构差（actor：preview 合在副行 11/400 + 时间在首行右侧 vs 画布 `[actor 12/500 + 正文 12/400]` / `[时间 11/400]` 两行）与通知行字重差（Android 已读 400/未读 600、鸿蒙 500/600、Web 500）；关系行画板仅好友行样本（黑名单行按行标题角色类推 12/500）；关系页页标题画布 18/500 vs 三端统一 20px（既有门禁口径）→ 不改；我的举报画板 3 个 tab vs Android 4 个（含已驳回）→ 内容差。
- **C110 已收敛（通知行结构 + 文案语义对齐画布，Android 1 文件 + Web 2 文件 + 鸿蒙 1 文件）**：
  - `screens/NotifyScreen.kt`：通知行重排为画布口径 —— 第一行「发送者名 12（已读 500 次色 / 未读 600 主色）+ 动作文案 12/400」同行（`notifyHeadline` AnnotatedString，单行 + Ellipsis），第二行「时间 11/400」左对齐同起点；新增 `notifyActorName`（契约 `actor → user → applicant → rejected_by`，无发送者返回空串）、`notifyPhrase`（逐条对齐 `spec/api_spec_notify.md` + Web/鸿蒙文案表）、`notifyDistanceSuffix`；删除旧 `notifyTitle` / `notifyBody`（14 条类型短语 + `actor：preview` 副行拼接）。
  - Web：文案与发送者映射抽到共享模块 `notify-view.ts`（`notifyActorOf` / `notifyPhraseOf`），`useNotifyData.svelte.ts` 走共享映射并补 `mentioned` 分支 —— 契约 `mentioned` 只有 `actor` + `target_type` + `comment_preview`（**无 `message`**），旧实现落到 else 分支取 `payload.message` → 通知行文案空白；`NotifyRow.svelte` 无发送者时不渲染空名与前导空格；新增 `__tests__/notify-view.test.ts` 契约用例（13 条）+ `NotifyRow.test.ts` 补 2 条渲染断言。
  - 鸿蒙 `components/NotificationCenter.ets`：`getActorName` 去掉「有人」占位名兜底（契约中 `report_resolved` / `report_dismissed` / `group_application_accepted` / `system_announcement` 无发送者 → 只显示文案行）。
  - 跨端 C110 断言 **红 22 → 绿 0**（断言块 22 条：Android 行结构/短语表、Web 共享映射 `notify-view.ts` + 契约用例、鸿蒙占位名；同步 C91 `titleSmall` 措辞、C109 通知行断言改为计数式 `titleSmall` 3 处）；`labelSmall` **36/17 不变**；**真机实拍**（YAL-AL50 / Android 10 / `WQCDU20414003234`，**深色主题**，亮色主题本轮未实拍）：通知中心改前/改后对照 2 张（`device-01-notify-before.png` / `device-01-notify-after.png`），`uiautomator` 实测：首行 '林一 关注了你' [252,687][478,735] / 48px（12sp）、时间 [252,741][469,785] / 44px（11sp，第二行左对齐且与首行同起点 x=252），改前为时间首行右对齐 [767,689][984,733] + 副行 '林一' [252,741][318,785] / 44px；长句 '野原 回复了你的评论：云龙湖北岸那个木栈…' 单行省略号正常；Figma 证据为 C91 归档探针（**复用，画布未改**；本轮 `figma-mcp shot`/`get_metadata` 持续 fetch failed 无新实拍）。
  - 登记：发送者名字重画布 500 / 实现未读 600（既有「未读加重」约定，本轮只让三端实现互相一致）；画布入群邀请为独立双按钮卡 vs 当时三端列表行 + 行内按钮（结构差不改；**C112 更新**：Web 早已是卡片形态，C112 已让 Android 对齐；**鸿蒙仍是「通知行 + 行内双按钮」形态 → 见 C112 登记⑤**）；Android 公告走独立 `AnnouncementCard`，与画布**通知行**非同一形态 → 另开批次（**C112 更正**：画布 `1299:3624`/`1299:3625` 是 `system_announcement` 通知行样本，C110 已对齐；「平台公告卡」在当前画板无样本）；**信息量变化**：群邀请通知行不再显示 payload.message 邀请留言预览，改群名口径（与 Web/鸿蒙一致）；未知类型兜底仍为 `payload.message ?: ''`（契约 15 类已全覆盖）；本机 HarmonyOS 单族字面无 600 face → 未读 600 与画布 500 的字重差在该设备不可见。
- **C111 已收敛（通知行细节收口：鸿蒙头像取 applicant + 距离后缀同口径，Android 1 文件 + 鸿蒙 1 文件）**：
  - Android `screens/NotifyScreen.kt`：距离后缀米分支改走新 helper `notifyMetersLabel`（整米输出整数、非整米保留原值）—— 此前一律取整，与 Web `useNotifyData` 的 `（${dist}m）` 在小数米时不一致。
  - 鸿蒙 `components/NotificationCenter.ets`：抽出 `getActorObject`（`actor → user → applicant → rejected_by`），**通知行头像与名称同源** → 群申请通知（契约里发送者是 applicant）此前只显示类型图标，现补申请人头像，与 Web/Android 一致。
  - 跨端 C111 断言（4 条）**红 4 → 绿 0**；`labelSmall` **36/17 不变**；**无端上实拍**（鸿蒙无设备 `hdc list targets` `[Empty]`；Android 距离差异仅小数米可见而种子 `distance` 为整米 520 → 端上不可见）→ 以门禁断言 + 文档登记为准。
  - 登记：契约 `NotifyPayload` 未定义 `user` / `rejected_by` 两个发送者字段（`rejected_by` 明确不暴露审批者身份），三端取值链兜底项实际不触发，仅为跨端同口径保留；`mentioned` 的 `comment_preview` 三端均未展示（画布无 `mentioned` 样本，三端口径一致）→ 登记不改。
- **C112 已收敛（通知中心「入群邀请」分组：Android 补齐，Android 1 文件 + 门禁 1 文件 + 文档 4 处）**：
  - Android `screens/NotifyScreen.kt`：新增「入群邀请」分组（`groupRepository.receivedInvites()` 拉 pending，与 Web `listMyInvites` 同源）置于「新消息」之前，每条邀请一张 `SystemCard`（44dp 圆角方形群头像 / 群名 12/500 `titleSmall` / 「邀请人 邀请你 · 时间」11/400 `bodySmall` / 接受·拒绝竖排胶囊）；接受·拒绝接 `acceptInvite` / `rejectInvite`，成功后按 `invite_id` 同步移除邀请分组与通知流条目（Web `removeInvite` 同口径）；有待处理邀请时通知流为空也不显示空态。
  - 跨端 C112 断言（**15 条**）**红 15 → 绿 0**（13 条 C112 断言红 + 2 条 `titleSmall` 计数同步红 + 2 条「有待处理邀请时不显示空态」守卫断言红；Web/鸿蒙两条跨端不变式改造前即绿）；`labelSmall` **36/17 不变**（实测 `androidapp/` 36 处 / 17 文件）；**Android 真机实拍**（YAL-AL50 / Android 10 / `WQCDU20414003234`，**深色主题**，亮色主题本轮未实拍）：通知中心改前/改后对照 2 张（改前 = 基线 `3b46bb730` APK、改后 = C112 APK），`uiautomator` 实测：分组标「入群邀请」[48,585][185,624] / 39px（10/500）、群名「黄楼夜读角」[240,779][420,827] / **48px = 12sp**、副行「青砚 邀请你 · 12月7日 07:00」[240,827][666,871] / **44px = 11sp**、接受 [888,726][960,774] / 48px、拒绝 [888,876][960,924] / 48px；改前通知中心**无该分组**（首分组即「新消息」）；**接受 / 拒绝成功路径已在真机走通**：远程栈的种子邀请 `invite_seed_1` 已超 `expires_at`（契约：超期 pending 邀请自动置 `revoked` → 拒绝接口返回 10400「邀请已失效」），故改用**新建邀请**验证（群主 `sophia@hotspot.local` 调 `POST /api/v1/groups/admin/invites/create` 给 qa 发临时邀请）→ 真机点「拒绝」→ 后端 200 + Toast「已拒绝邀请」+ 邀请卡与对应通知行**同步消失**（按 `invite_id` 移除）；取证数据已从远程栈清理（残留 0 行）。Figma 证据为 C91 归档探针（node 级 id + 坐标 + 字号字重）+ 归档画板图 `light-notify-mobile.png`（**复用，画布未改**；该图内容与 C91 探针逐项吻合：行文案/字号/坐标一致，且与三端实现渲染风格不同（画板有左侧 accent 竖条 + 照片头像 + 类型角标），但原始抓取命令未留痕 → 仅作内容对照，画稿证据以探针 JSON 为准；本轮 `figma-mcp` 通道持续 fetch failed 无新实拍）；种子数据与画布同款（黄楼夜读角 / 青砚）故端上可与画板逐项对照；鸿蒙 / Web 本轮零改动（**鸿蒙的入群邀请分组仍是「通知行 + 行内双按钮」形态 → 见登记⑤**）。
  - 登记：接受/拒绝按钮画布 11/500 vs Android `SystemButton` SM / 鸿蒙 `SystemButton` small 12/500（共享原语无 11 档）→ 登记不改（同「发消息」先例）；邀请通知行仍保留在「新消息/已读」（画布同）；头像复用既有 `Dimens.avatarRow` 44 档，未新增尺寸档；⑤ 鸿蒙的「入群邀请」分组仍是「通知行 + 行内双按钮」形态（画布 / Web / 本批新版 Android 是「群头像 + 群名 + 邀请人·时间」卡片形态）→ 结构差异登记，留待后续批次（鸿蒙无设备 → 改后无端上实拍，取证成本高）。
- **C113 已收敛（通知中心「入群邀请」三端对齐画布卡片形态，Android 1 文件 + 鸿蒙 1 文件 + Web 4 文件 + 门禁 1 文件 + 文档 4 处）**：
  - `screens/NotifyScreen.kt`：公告 `action_url` 补 **http(s) 白名单**（`safeActionUrl`；此前直接 `Intent.ACTION_VIEW`，`javascript:` / `data:` 等协议有注入式跳转面 → 非 http(s) 降级为纯文本、不再可点，鸿蒙本批同步补白名单）；邀请卡内距由 `PaddingValues(Spacing.md)` 统一为**横 12 / 纵 14**（对齐 Web `px-3 py-3.5` / 鸿蒙 `SPACING.MD` + `SPACING.MD3`）；头像↔文案↔按钮间距由 `Spacing.sm`(8) 统一为 **`Spacing.md3`(14)**（对齐 Web `gap-x-3.5`）。
  - 鸿蒙 `components/NotificationCenter.ets`：补「入群邀请」卡片分组（画布 `1299:3541`-`1299:3555`）、数据源改 `fetch_received`（pending，此前取通知流会渲染已过期邀请）、卡片移出通知 `List`（C113 端上实测：卡在通知 `List` 内时其「接受/拒绝」按钮点击无回调、无请求；成因未定位，见 C114 更正）、通知行行内接受/拒绝移除、公告 `action_url` 白名单 + `openLink` 外跳。
  - Web `notify/shared/*`：通知行移除行内接受/拒绝与 `stripInviteRowActions` 补丁（动作统一在「入群邀请」卡片）。
  - 跨端 C113 相关断言共 **34 条**（C113 块 33 + 更新 C112 鸿蒙分组断言 1 条）**改造前实测红 31 → 绿 0**（3 条改造前即绿）；`labelSmall` **36/17 不变**（本轮未改 Android 字号档位）。
  - **真机实拍**（YAL-AL50 / Android 10 / `WQCDU20414003234`，`adb reverse tcp:8888` 联调远程 WSL 正主栈，账号 @qa）：通知中心改前/改后对照 2 张（改前 = C112 APK，改后 = C113 APK），`uiautomator` 实测群名/副行起点 x **240 → 258**（间距 8 → 14dp）、接受/拒绝 y **726 → 732 / 876 → 882**（纵向内距 12 → 14dp）、分组标不变；dump 原始文件 `ui-android-before.xml` / `ui-android-after.xml`。Figma 证据为 C91 归档探针（**复用，画布未改**）。
  - **终审补强实测（处理后通知落已读 / 多行全落已读）**：对同一邀请连续创建两次 → 服务端对同一 `invite_id` 推了 **2 条**通知行（初始均 `is_read=f`）→ 真机点「拒绝」→ 实测 **两条通知行 `is_read` 全部翻为 `t`**，退出通知中心再进入时该邀请行落在「已读」（截图 `android-04-notify-after-reject.png` / `android-05-notify-reenter-after-reject.png`）；服务端侧取数口径：远程栈 `notifications` 表按 `user_id=user_seed_lumos AND type=group_invite_received` 查询。
  - 登记：接受/拒绝按钮画布 11/500 vs Android `SystemButton` SM 12/500（共享原语无 11 档，同「发消息」先例）；Android 公告走独立 `AnnouncementCard`、与画布**通知行**非同一形态（C112 更正）→ 本轮只补协议白名单、不改形态。
  - **C114 复核（鸿蒙「List 内按钮」结论更正，仅文档 + 门禁护栏）**：群页「我的群邀请」实测行内「接受/拒绝」**可点**（`POST /api/v1/groups/invites/reject` → 200 → `code=0`，列表随即变「我的群邀请 0 条」空态）→ C113 登记的「ArkUI `List` 内 `Button` 不响应点击」**过宽**：目前**已实测失效的只有通知中心这一处**，其余 `List` 内按钮**未逐处核查**，**成因未定位**；4 份文档已更正，并新增 3 条护栏断言锁住群页既有实现（改造前即绿，**变异测试实测可红**：临时改坏群页 `ListItem`/按钮 → 门禁 exit 1 报 3 条，还原后 exit 0）。
- **C121（鸿蒙搜索页「发现」区群头像 圆形 → 12vp 圆角方；含 Android 注释更正 + 跨端门禁，鸿蒙 + Android 注释 + 门禁 1 文件 + 文档 4 处）**：C116 收敛 Android 发现群卡 12dp 时把「鸿蒙「发现态群行」仍为 `'circle'`」登记为另案；C121 复核三端同上下文（Web 推荐群组行 44 档 `rounded` → 12px / Android 发现群卡 `AppShapes.iconTile` → 12dp / 鸿蒙同页群结果行 `RADIUS.SM` → 12vp）判定**鸿蒙发现态群行是唯一离群端** → 收敛为 `shape: 'square'`（`RADIUS.SM` = 12vp），同页 `buildDiscoveryUserRow` / `buildUserItem` 的用户头像 `'circle'` 不动。**Android 注释更正**：`SearchScreen.kt:728-729` 那条「鸿蒙…仍为 `'circle'`（形状族差异，无画布依据，另案登记）」本批关闭。**门禁**：C121 断言 **3 → 9 条**（新增 6 条：Android `SearchDiscovery` 提取守卫 + Web 推荐群组行 / 群组结果行 `rounded` 各恰 1 处 + Android 发现群卡 `iconTile` 恰 1 处 + 该块不再用 `compact` + 鸿蒙用户行仍 `'circle'` 反向护栏）；**变异测试 7 个变异体全部实测可红**（逐个 exit 1 且报出对应条目，还原 exit 0）。**模拟器实拍**（Mate X7 / `const.product.model` = emulator / OpenHarmony-7.0.0.105 / API 26 / 2210×2416 / 密度 3.125 / `127.0.0.1:5555` / 账号 鹿鸣）：发现态「推荐群组」同机位对照，**真实群图**（非首字占位）—— 改前圆形（IoU 最佳拟合 r ≈ 62px，圆形模型 IoU 0.9582）→ 改后 12vp 圆角方（最佳拟合 r = 33px = 10.56vp，圆形模型 IoU 0.8261 被否决）。**形状族全量审计**：鸿蒙 18 处 `shape: 'circle'` 逐处判实体 —— 用户实体 15 处圆形正确；群实体 3 处（本批收敛 1 处 / `GroupCard.ets:285` C115 已登记平台差异保留 / `ExternalProfileView.ets:567` 他人主页群组行三端不一致：Web 圆形 36px vs Android 12dp vs 鸿蒙圆形 44vp，画布无样本 → **登记下一批**）。**画布不可读** → 画布未改、值未核实。
- **C120（C115–C118 改动点真实图片实拍补录）**：C119 定位到走查真机无网络 → Coil 离线不发图，此前 C115–C118 的端上实拍里头像 / 封面均为首字占位回退（圆角结论以代码 token 为准，不受影响）。设备恢复网络后重拍：**C115** 群聊页头群头像、**C116** 搜索页「群组」tab 群结果行群头像、**C117**「我的入群申请」卡 + 群列表行群头像 —— 均渲染为**真实群图**（12dp 圆角方，同页聊天内图片亦正常加载）；C118 封面缩略图分支见 C119 证据。**入群邀请卡仍未出现**（该账号无待处理邀请数据，与 C117 记录一致）。取证前置：走查前先过 `scripts/check-android-device-network.sh`（无网络 exit 2）。**画布不可读** → 画布未改、值未核实。
- **C119（端上图片实拍口径根因：走查真机无网络 → Coil 离线不发图）**：追查 C118 实拍里头像 / 封面只呈现「首字占位」的原因 —— 走查真机 YAL-AL50（`WQCDU20414003234`）Wi-Fi 关闭 + 无 SIM 卡 + 无默认路由（`dumpsys connectivity` → `Active default network: none`），Coil 2.7 的 `NetworkObserver` 判定离线后**不发起任何图片请求** → 头像 / 封面全部首字占位回退（首页瞬间卡走文字优先海报）；API 请求照常成功（走 `127.0.0.1` 回环 + adb reverse，不依赖设备网络）→ **「接口通 ≠ 图片通」**。**取数口径**：nginx 24 小时内媒体路径请求 50 次全部来自 `libcurl-agent`，Android 端（UA `HotSpot…`）0 次；设备恢复网络后 3 分钟内 17 次（封面 / 头像 200、`/public/v1/media/avatars/...` 302）。**处置**：新增 `scripts/check-android-device-network.sh` 前置检查（离线 exit 2 / 在线 exit 0，两种状态均实测）+ skill `hotspot-android-device-verify` 增补走查前置段（判定命令 + 症状对照 + 处置）。**影响面更正**：C115–C118 的圆角结论不变（以代码 token 为准），但此前真机实拍中的头像 / 封面均为占位回退，**真实封面缩略图实拍见 C119**（搜索页「瞬间」tab #胶片 话题 chip，整页 + 特写 2 张 + 首页信息流整页 1 张）。**画布不可读** → 画布未改、值未核实。
- **C118（Android 搜索「瞬间」结果行前导缩略图 16dp → 12dp）**：Android `SearchScreen.kt` 瞬间结果行前导（`moment.images[0].url`，无图才回退作者头像）由 `AppShapes.compact`（16dp）收敛为 `AppShapes.iconTile`（12dp = `r.sm`）；锚点 = Web 同上下文 `SearchResults.svelte` 的 `media-placeholder size-10 rounded-sm`（`--radius-sm` = `--cst-shape-sm` = **12px**）。**更正 C116 两处登记**（原写成「用户头像形状族 / Web 同上下文为圆形」——实为封面缩略图，Web 非圆形）。`AppShapes.compact` 在输入框/聊天图片气泡/地图标记/骨架块等处仍是合法 16dp 档 → 门禁断言**按上下文限定**，不做全仓禁用。**真机实拍**：搜索页「瞬间」tab 改前 / 改后同页对照（整页 + 特写 4 张；深色底缩略图对比度不足 → **不做像素级圆角拟合**，只给前后对照，取值以代码 token 为准）。 **端上取数口径（本组实拍覆盖的是**无图回退**分支）**：dev 栈 `POST /api/v1/moments/search`（`tag=胶片`）确实返回 `images`（moment_seed_11 1 张 / moment_seed_09 2 张），但 nginx 访问日志 60 分钟内**媒体路径请求数 = 0**（`GET /(s3|public/v1/media|uploads)` 计数 0，同期 `moments/search` 16 次）→ **设备端从未发起图片请求**，前导 tile 渲染为**无图回退**的首字占位；圆角档位由同一 `Avatar(shape=…)` 决定，故改前 / 改后对照仍成立，**封面缩略图分支需 dev 媒体恢复后另案取证** → **已由 C119 补齐**（根因是走查真机无网络，见 §20.60；真实封面缩略图实拍见 C119 附件）。鸿蒙同上下文为卡片形态（`buildMomentSearchCard`）→ 无同上下文对照，登记待画布复核；门禁新增 **5 条断言**（含 1 条作用域守卫断言：`MomentResults` 函数块提取成功，函数改名须同步改断言；变异测试实测可红：回退 `compact`（保留 / 删除注释）均报 **3 条**、重复插入 `iconTile` 报 **1 条**、**函数改名**（作用域失配）报 **2 条**、Web 改 `rounded-full` 报 **1 条**，均 exit 1 → 还原 exit 0）；**登记**：dev 端上媒体完全不加载（设备 0 次媒体请求）→ 头像 / 封面实拍全部走首字占位回退（C116 / C117 同因），另案定位 Android 端媒体请求链路；**画布不可读** → 画布未改、值未核实。
- **C117（Android「我的群组」3 处群头像 圆形 → 12dp 圆角方）**：Android `MeGroupsScreen.kt` 入群邀请卡 / 我的入群申请卡 / 群列表行 3 处群头像由默认圆形（`Avatar` 默认 `shape = CircleShape`）收敛为 `AppShapes.iconTile`（12dp = `r.sm`）；锚点 = 鸿蒙 `GroupPage.ets` 同上下文 3 处自 C115 起已是 'square'（`RADIUS.SM` 12vp）+ Android 自身 canonical。收敛后 Android 全站 11 处群头像 = **iconTile 9 处 / 圆形 2 处**（管理员群组列表、**管理员群组详情 80dp 仍登记**，鸿蒙管理后台只有 AdminOverviewPage.ets（不渲染群头像）、跨端无锚点）。**真机实拍**：我的群组页改前圆形 / 改后 12dp 圆角方（整页 + 特写 4 张；深色底占位头像对比度不足 → **不做像素级圆角拟合**，只给前后对照，取值以代码 token 为准）；**端上只取到 2 处改动点**（申请卡 + 群列表行）——该账号当时无待处理入群邀请，邀请卡未在端上出现（数据缺位，非改动失效）。门禁新增 4 条断言（3×`mustInclude` + 1×计数断言 `iconTile` 恰 3 处；变异测试实测可红）；**更正 C116 登记 ①**（3 处已收敛、2 处仍登记）；**画布不可读** → 画布未改、值未核实。
- **C116（Android 搜索页群头像圆角 16dp → 12dp）**：Android `SearchScreen.kt` 搜索**群**结果行与**发现群卡**两处群头像由 `AppShapes.compact`（16dp）收敛为 `AppShapes.iconTile`（12dp = `r.sm`，对齐 Web 44 档 rounded 12px / 鸿蒙 `RADIUS.SM` 12vp）；通知中心邀请卡群头像 `RoundedCornerShape(Spacing.md)` → `AppShapes.iconTile`（**值 12 不变**，引用语义更正）。Android 全站群头像 11 处经清点为 4 处 12dp / 2 处 16dp（本批收敛）/ 5 处未指定 shape（默认圆形，另案）。**真机实拍**：搜索页群组结果行（整页 + 特写）与发现态「推荐群组」行（特写）两处改动点均取到实拍（6 张附件；该群头像为深色占位图、对比度不足 → **不做像素级圆角拟合**，只给前后对照，取值以代码 token 为准 16dp → 12dp）。**更正 C115 错登记**：C115 写搜索页 `compact` 档位「非群头像、不动」——实为 2 处群头像，本批已收敛。门禁新增 6 条断言（变异测试实测可红）+ 1 条既有断言 needle 语义更正；**C118 更正**：原登记「同屏**用户**瞬间行仍 16dp 圆角方（Web 同上下文为圆形）→ 用户头像形状族」**有误** —— 该前导是**瞬间封面缩略图**（`moment.images[0].url`，缺图才回退作者头像），Web 同上下文是 `size-10 rounded-sm`（12px）缩略图；**C118 已收敛为 `AppShapes.iconTile`（12dp）**；**画布不可读** → 画布未改、值未核实。
- **C115（群头像圆角三端统一 12：鸿蒙 6 处 + Android 群聊页头）**：鸿蒙 `SystemAvatar` 的 `'squircle'`（0.22 系数 → 40 / 44 / 48 档 8.8 / 9.68 / 10.56vp，连续超椭圆）6 处改 `'square'`（= `RADIUS.SM` 12vp 圆弧圆角）；Android `GroupChatScreen` 群聊页头群头像由默认**圆形**改 `AppShapes.iconTile`（12dp 圆角方，与 Web `shape="rounded"` / 鸿蒙 `'square'` 同族同值）；**Android 真机实拍**：群聊页头改前圆形 / 改后 12dp 圆角方（同页对照 2 张）；**鸿蒙模拟器像素级拟合圆角弧**：群组卡 48vp **10.34vp → 12.00vp**、群聊页头 40vp **8.45vp → 11.58vp**（标称 10.56vp / 8.8vp → 12vp，改后收敛到标称）。门禁新增 11 条断言（变异测试实测可红：改回 `'squircle'` + 去掉 Android `shape` → exit 1 报 2 条 → 还原 exit 0）；**画布本轮不可读**（Figma MCP fetch failed + 本地 Bridge 服务未运行 + 桌面 Figma 未启动）→ 画布未改、值未核实；登记：Web 群头像圆角按 0.28 比例随尺寸缩放（36→10 / 40→11 / 44→12 / 48→13 / 64→18px），差额 −2 ~ +6px 留待画布复核，本轮不改；Web 群资料 / 创建群组为 64 档、我的群组 tile 走群封面图；鸿蒙创建群组页 48vp vs Web 64px 属尺寸档偏差；**画布待办**：通道恢复后复核画布群头像圆角值 / 曲线与 Web 比例式取舍。
- **未修 backlog**：全仓 **36 处 / 17 个文件**仍用 `typography.labelSmall`（下表；C104 黑名单 2→0 / 管理后台概览 1→0，C106 我的分享 1→0，C107 他人主页群组/反应过的瞬间分区计数 2→0；其余 11/500 多为 Figma canonical 保留项，如 NearbyCards 8 / UserProfile 3 / AdminAudit 6 / MomentCard 3 等；C105 未增减；C108 / C109 未增减；`AdminAuditScreen` 行数与 `BottomNav` 不变）——按域**逐批**收敛，
  不做「一次性全局替换」（每处的 canonical 可能不同：有的是次要说明，有的是计数徽标）。
- **建议处理顺序**：①–⑨ 已完成域不再扩；下一批 ⑩ 仅处理剩余 17 文件中的新发现真实偏差（先 Figma 探针核实，不强行归零 canonical 11/500）。

| 文件 | `typography.labelSmall` 用法数 |
|---|---|
| `components/NearbyCards.kt` | 8 |
| `screens/AdminAuditScreen.kt` | 6 |
| `screens/AdminStatsScreen.kt` | 1 |
| `screens/UserProfileScreen.kt` | 3 |
| `components/MomentCard.kt` | 3 |
| `screens/EditProfileScreen.kt` | 1 |
| `screens/MeScreen.kt` | 2 |
| `screens/ReportsScreen.kt` | 1 |
| `screens/CreateGroupScreen.kt` | 2 |
| `screens/MomentDetailScreen.kt` | 1 |
| `screens/NotifyScreen.kt` | 2 |
| `components/BottomNav.kt` | 1 |
| `components/FullscreenImageViewer.kt` | 1 |
| `components/MoodChips.kt` | 1 |
| `screens/NearbyGroupsScreen.kt` | 1 |
| `screens/NearbyPeopleScreen.kt` | 1 |
| `screens/SearchScreen.kt` | 1 |
## C123 悬浮 Dock 宽度由内容决定（真机 YAL-AL50 实拍 · 2026-12-26）

- **问题**：底部 Dock 跟随屏幕宽无脑拉长。Android 根因：`BottomNav.kt` 外层 `Box.fillMaxWidth()` + 内层 `Row.fillMaxWidth()` + `Arrangement.SpaceEvenly` + 5 项 `weight(1f)` → 平板（834dp 屏）岛体 ≈806dp、每槽 ≈161dp，而槽内只有 24dp 图标 + 11sp 标签。**Android 全端无任何页面级最大宽度约束**（`widthIn(max=)` 仅用于聊天气泡/评论正文/媒体气泡），故 `fillMaxWidth` 在平板上就等于屏宽。
- **改动**：`Dimens` 新增 `dockPanelWidth = 360.dp` / `dockSlotWidth = 73.dp` / `dockFabBlockWidth = 56.dp`；`BottomNav` 的 Row 改 `widthIn(max = Dimens.dockPanelWidth)`、FAB 项定宽 56dp（48 圆钮 + 左右各 4）、其余 4 槽 `weight(1f)` 等分剩余、外层 Box `contentAlignment = Alignment.Center` 居中、去掉 `Arrangement.SpaceEvenly`。
- **端上实测（YAL-AL50 / Android 10 / serial `WQCDU20414003234`）**：手机视口（1080×2340 / density 3 = 360dp）Dock 保持满宽 minus 28dp 内距（面板 332dp），槽位等分缩小 → **手机观感不变**（改前改后 FAB 坐标逐像素相同：uiautomator `发布` 图标 [510,2118][570,2178] 前后一致）；**平板视口**用 `adb shell wm size 2502x3412` 模拟（实际截图为 2160×3412 = 720dp 宽），改前 Dock 岛体像素实测 **2076px = 692dp（通栏）**，改后 **1080px = 360dp（居中小岛，x 540..1619）**。截图 `.workwork/evidence/c123/android-before-tablet.png` / `android-after-tablet.png`（+ `android-before-phone.png` / `android-after-phone.png`）。
- **门禁**：新增 `frontend/scripts/check-cross-platform-dock.mjs`（含 Android `Dimens` 三档 + `BottomNav` 封顶/FAB 块/去 SpaceEvenly 断言），14 条变异体实测可红；挂入 `bun run check:theme`。
- **验证**：`assembleDebug` BUILD SUCCESSFUL（改前/改后各一次，含 `-PHOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888` 联调基址）；`bun run check` exit 0；真机 `wm size` 已 `reset` 复原（Physical size: 1080x2340）。
- **登记（本批不改，下一批）**：Android 清单 13 条命中中，「群组卡加入胶囊通栏（设计 48×32）」「群详情底部 CTA（设计 358 宽）」「发布公告 / 加载更多 SM 按钮通栏」「关注 / 私信各占半卡宽」「并排 `weight(1f)` 按钮」属待整改；「登录 / 发布 / 保存 单枚主 CTA 占满表单列」按设计意图保留（沉浸式/表单范式，非摊开）。

## C124 Dock 图标 / 角标 / 选中态规格统一（Web + 鸿蒙 + Android）

- **改动**：
  - **Web**：`NavTab.svelte` 图标 25 → **24**（三处壳 `iconSize={24}`）、选中态**取消 `scale-110`**（只保留描边 2.25 + 主色）、未选描边 1.75 → 2、角标由压在图标内（`-right-2.5 -top-1`）改为**外挂图标右缘外侧**（`left-full top-0 ml-0.5`，间距 2px）、`UnreadBadge` 新增 **dock 档**（h-4 / min-w-4 / max-w-6 / px-1 / text-xxs，99+ 限宽 24）、槽位列 gap 4 → 5（凑满 60 高节奏）、中心 FAB 加号 22 → **20**。
  - **Android**：`BottomNav.kt` 去掉选中 `scale(1.1f)`（图标恒 `Dimens.iconMd` 24dp）、标签 11 → **12sp**；**新增消息未读角标**（此前 Android Dock 无角标，Web/鸿蒙都有）：`BadgeSize.DOCK`（16 高 / 横 4 / 10 字）经 `offset(x = Dimens.iconMd + DockBadgeGap)` 外挂图标右缘（`DockBadgeGap = 2.dp`）；`Badge.kt` 徽章原语新增 `DOCK` 档；数据源新增 spec `POST /api/v1/system/bootstrap` 的 `unread_summary`（私聊 + 群聊未读）+ `SystemRepository.bootstrapChatUnread()`，与 Web `unread.chat` / 鸿蒙 `unreadCount` 同口径。
  - **鸿蒙**：`SystemBadge.ets` 新增 **dock 档**（16 高 / min 16 / max 24 / 横 4；prop 命名 `badgeSize` 以避开 `CustomComponent` 基类的 `size` 属性）；`PhoneLayout.ets` 三个 Dock builder 的 `Stack(TopEnd)` → **`Stack(TopStart)`**、角标 `.position({ x: ICON_SIZE_MD + DOCK_BADGE_GAP, y: 0 })`（图标右缘外挂、零重叠）、去掉选中 `scale 1.1`、标签 `FONT.SIZE.XS` → `FONT.SIZE.SM`（12）、指示条上补 4vp 间距；`DesignConstants.LAYOUT` 新增 `DOCK_BADGE_HEIGHT/MIN_WIDTH/MAX_WIDTH/PADDING/GAP` = 16/16/24/4/2。
- **端上实测（YAL-AL50 / Android 10 / serial `WQCDU20414003234`，1080×2340 / density 3）**：未读角标像素实测 **48px = 16dp**（x 765..812），消息气泡图标描边止于 x=752、角标自 x=766 起 → **零重叠**（间隙约 4dp）；中心 FAB **144px = 48dp**（x 468..611，中心 539.5px = 179.8dp = 面板中线）；选中态首页图标描边 67px（24dp 图标框内笔画），**不再随选中放大**。平板视口（`adb shell wm size 2502x3412`，实际截图 2160×3412 = 720dp）同口径。截图 `.workwork/evidence/c124/android-after-phone.png` / `android-after-phone-dock.png` / `android-after-tablet.png`。
- **门禁**：`frontend/scripts/check-cross-platform-dock.mjs` 新增 27 条断言（图标 24 三端同值 / 角标 16·限宽 24·间距 2 / 选中不放大 / 标签 12 / 加号 20 / Android 角标 parity + bootstrap 数据源），连同 `check-cross-platform-colors.mjs`、`check-component-consistency.mjs` 各 1 条 → **29 条变异体实测可红**。
- **验证**：`assembleDebug` BUILD SUCCESSFUL（含 `-PHOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888`）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（42 tasks）；`bun run check` exit 0；真机 `wm size` 已 `reset` 复原（Physical size: 1080x2340）。
- **登记**：Android 侧选中态以主色 + 指示条表达（向量图标描边固定，不再 1.1 放大）；角标数据依赖 spec `system/bootstrap`（此前 Android 未调用该端点，本批新增）。

## C125 固定规格控件不被均分拉宽（Web + 鸿蒙 + Android）

- **问题**：并排固定规格控件被容器均分 / 铺满——Android 群组卡「加入」胶囊 `fillMaxWidth()` 铺满整张卡片（真机实测 393px ≈ 131dp，画布 canonical 是 **48×32** 右对齐）；通知中心「加载更多」按钮左贴边（其余列表同类按钮居中）。Web 侧同类问题：桌面他人主页动作行 `lg:[&>*]:w-full` 把 82 / 96 内容宽的按钮撑成 240px 整行宽；桌面消息岛 / 地图岛的动作按钮 `flex-1` 摊成扁宽药丸；聊天输入栏动作按钮宽屏摊到 330–380px；两座岛还各带一条**重复**的「Esc 收起」底栏（标准底栏已由 `IslandCapsule.svelte` 承担）。
- **改动**：
  - **Android**：`NearbyCards.kt` 群组卡「加入」胶囊 → **`.align(Alignment.End).width(48.dp).height(Dimens.joinPill)`**（48×32 右对齐，`.fillMaxWidth()` 删除；卡片内**群封面媒体框仍保留 1 处 `fillMaxWidth()`**——全出血媒体属例外，不得收窄）；`NotifyScreen.kt`「加载更多」外层 Box 加 **`contentAlignment = Alignment.Center`**（按钮内容宽居中）。
  - **Web**：`IdentityHero.svelte` 动作行 `lg:flex-col lg:items-stretch lg:[&>*]:w-full` → **`lg:justify-end`**；`MessagesDesktop.svelte` / `LocationDesktopPanel.svelte` 动作按钮去 `flex-1` + 删除页面级重复底栏；`notify/+page.svelte` 去 `flex-1`；`ChatInputBar.svelte` 面板加 `w-fit`、三枚动作钮去 `flex-1`。
  - **鸿蒙**：`GroupDetailPage.ets` 群管理三动作 + `MyReportsPage.ets`「加载更多」去 `fullWidth: true`（42 → 38 处）。
- **端上实测（YAL-AL50 / Android 10 / serial `WQCDU20414003234`，1080×2340 / density 3）**：「加入」胶囊纯色段 **≈140px + 抗锯齿边 ≈144px = 48dp**（改前通栏 **393px ≈ 131dp**），胶囊右缘与卡片内容区右缘对齐。截图 `.workwork/evidence/c125/android-join-after.png`（取数口径：`python3 /tmp/c125_join_edges.py` 取胶囊左右边缘像素）。
- **门禁**：新增 `frontend/scripts/check-cross-platform-fixed-buttons.mjs`（**34 处静态断言**：Web 21 + Android 6 + 鸿蒙 7；另加鸿蒙 `fullWidth` 白名单 **25 项动态校验**（12 文件逐项 + 合计），挂入 `bun run check:theme`；21 条变异体逐条实测可红。
- **验证**：Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）；`bun run check` exit 0（svelte-check 0 error / 主题 / 色彩 / 刻度 / 头像 / 氛围 / 遮罩 / 水印 / 标题字号 / Dock / 固定规格 / Android token / 组件一致性 / 对比度 全绿）。
- **顾问复核补录（2026-12-26 03:10）**：顾问提出「固定 48dp 能否装下『已加入 / 已申请』三字态」的疑虑 → 真机实测证伪：YAL-AL50 点「加入」后状态变「已加入」，uiautomator 文本节点 360..468（108px = 36dp），胶囊底色段 342..485（144px = **48dp**），字形像素 365..453 → 文字完整落在胶囊内，**两侧各留 7–10dp，无裁切**。截图 `.workwork/evidence/c125/android-join-joined.png` + 放大裁切 `android-join-joined-crop.png`（取数口径：按行扫描像素段，密度 3）。
- **登记（本批不改）**：Android 他人主页「关注 / 私信」**手机端各半**（手机范式保留）；平板宽屏下他人主页动作行随卡拉宽（需断点处理，登记待办）；鸿蒙群卡「加入」pill 宽度未取证（待画布定 canonical）；Android `labelSmall` 36 处逐域收敛（另一批次）。

## C126 他人主页动作行在平板宽屏收为内容宽（Web + 鸿蒙 + Android）

- **问题**：C125 登记的待办——平板宽屏（600–1023）下他人主页两枚动作仍被均分拉宽。Android 端表现为两枚扁按钮各占半卡（真机模拟 720dp 宽时「私信」文字落在 1569..1653、「已关注」落在 519..645，两枚分居卡片左右半边）。
- **改动**：`Dimens.kt` 新增 `val profileActionContentMinDp = 600`（口径 = Web Tailwind `sm` 断点 600px，与 `sw600dp` 平板阈值同源）；`UserProfileScreen.kt` 动作行新增 `val contentWidthActions = LocalConfiguration.current.screenWidthDp >= Dimens.profileActionContentMinDp`，两枚按钮改为 `modifier = if (contentWidthActions) Modifier else Modifier.weight(1f)`、`fillMaxWidth = !contentWidthActions`——宽屏 = 内容宽并排靠左（gap 8 = `Spacing.sm`），窄屏 = 保持手机范式各占一半（`weight(1f)` + `fillMaxWidth`）。
- **端上实测（YAL-AL50 / Android 10 / serial `WQCDU20414003234`，density 3）**：模拟平板视口（`wm size 2502x3412` → 2160×3412 = **720dp**）→ 改后「已关注」文字 **@144..270**、「私信」文字 **@456..540**（并排靠左，内容宽；改前分别落在 @519..645 / @1569..1653 的左右半卡）。复位 `wm size reset`（物理 1080×2340 = **360dp**）后两枚**仍各占一半**（手机范式未受影响）。截图 `.workwork/evidence/c126/android-profile-wide-720dp-actions.png` / `android-profile-narrow-360dp-actions.png`（取数口径：`uiautomator dump` 文本节点 bounds ÷ density 3）。
- **门禁**：`frontend/scripts/check-cross-platform-profile-actions.mjs` 覆盖 Android 侧 4 处断言（断点常量与 Web `sm` 同值、按 `screenWidthDp` 判定、宽屏不设权重 2 处、宽屏不铺满 2 处）。
- **C129（Android 他人主页动作顺序与主次档对齐 Web / 鸿蒙 / 画布）· 2026-12-26 08:03**：**问题**：Android 他人主页动作行恒「关注在前、双方都安静档」，与 Web / 鸿蒙在**已关注态**不一致（Web / 鸿蒙：私信在前且为主操作）——C115 / C121 已登记为「另开批次」，本批收敛。**画布 canonical（读画布取证，Figma fileKey `jI4ZLOpzPKSomGkedXrVFI`）**：三块他人主页板的「私信」文本节点 x 均小于「已关注」→ 移动 1299（私信 1299:4132 @x94 / 已关注 1299:4136 @x255）、平板 1302（私信 1302:10082 @x62 / 已关注 1302:10086 @x152）、桌面 1303（私信 1303:19192 @x605 / 已关注 1303:19196 @x696）→ **私信在前**。故本批是「Android 向画布 / Web / 鸿蒙收敛」，**画布无需改动**。**实现（仅 Android 一端改动）**：两枚动作抽为 `RowScope` 扩展函数 `ProfileFollowAction` / `ProfileMessageAction`；已关注态 → **私信在前 + 主操作**（PRIMARY，图标随主档取 onAccent）、已关注在后 + 安静档；未关注态 → 关注在前 + 主操作、私信在后 + 安静档（与 Web / 鸿蒙一致，未改）。**三端实测**：Android 真机（YAL-AL50 / Android 10 / `WQCDU20414003234` / density 3）改前 [已关注][私信] → 改后 [私信(主)][已关注]；未关注态 [关注(主)][私信] 未变；鸿蒙模拟器已关注态实拍 [私信(主)][已关注]；Web 390 实测 私信 x=32(w159) / 已关注 x=199(w159)。**门禁**：`check-cross-platform-profile-actions.mjs` 断言 23 → **32**（新增 9：三端顺序 3 + 私信主次档 1 + 私信图标色 1 + 作用域提取守卫 4；Android 作用域随实现改为「ProfileCard → StatColumn 之前」以覆盖新抽出的两枚动作）；断言数已**机器化**（脚本运行时自报并反查 `docs/design-system.md` 登记数字，漂移即 CI 红）；**12 条变异体逐条实测可红**（9 条顺序/档位/图标色/作用域 + 3 条断言数机器化自检漂移：文档数字改小 / 登记被删 / 登记重复出现；还原后 exit 0、逐文件字节级一致）；变异脚本按仓库惯例不入库（一次性验证工件），可复现性由「needle 逐字一致 + 断言数机器化反查 + 变异目标逐条登记」承担。**画布同步结论**：三板 canonical 已是「私信在前」，本批**不改稿**。
- **断点边界**：Android 判定是 `screenWidthDp >= 600`（= `sw600dp` 平板阈值），端上取到 **720dp** 与 **360dp** 两档实测（宽屏内容宽 / 窄屏各半）；**600dp 整**未单独取一档（真机无 600dp 视口，模拟 `wm size` 取整像素只能落到 599/601dp），故该档由常量断言覆盖。
- **口径注记**：`LocalConfiguration.screenWidthDp` 是**屏幕**宽 dp（不是窗口宽 dp）→ 分屏 / 自由窗口下判定可能与实际窗口不符（Web 用视口宽、鸿蒙用窗口宽）。本批按屏幕宽实现（全屏平板等价），分屏差异**登记待办**。
- **登记（本批不改）**：Android 他人主页动作**顺序**（已关注在前）与 Web / 鸿蒙（私信在前）不一致；Android `labelSmall` 36 处逐域收敛（另一批次）。

## C127 他人主页群组行群头像 40dp 圆角方 → 36dp 圆形（Android + 鸿蒙）

- **问题**：C121 / C126 登记的待办「他人主页群组行群头像三端不一致」——Android 他人主页「群组」分区的行内群头像用 `Dimens.avatarSm`（40dp）+ `AppShapes.iconTile`（12dp 圆角方），鸿蒙用 `AVATAR_SIZE.SMALL_PLUS`（44vp）+ 圆形，Web 是 36px 圆形；当时画布该位无样本，无法定 canonical。
- **canonical（画布实测 + 目视 + Web 实测三重印证）**：群头像 = **36×36 圆形**，行左内边距 12（移动板 `1299:4172` / 平板板 `1302:10115`，cornerRadius 9999；Web 390 / 834 视口实测 36×36、`border-radius: 9999px`、x = 行左缘 + 12）。
- **改动**：
  - `Dimens.kt` 新增 `val avatarGroupRow = 36.dp`（注释写明画布节点与 Web 对照）。
  - `UserProfileScreen.kt` 他人主页群组行：`Avatar(size = Dimens.avatarGroupRow, shape = CircleShape)`（原 `size = Dimens.avatarSm` + `shape = AppShapes.iconTile`）。
  - 鸿蒙 `DesignConstants.ets`：`AvatarSizes` 接口新增 `GROUP_ROW: number;` + `AVATAR_SIZE.GROUP_ROW = 36`；`ExternalProfileView.ets` 群组行改 `AVATAR_SIZE.GROUP_ROW`。
- **端上实测（YAL-AL50 / Android 10 / serial `WQCDU20414003234`，1080×2340 / density 3）**：他人主页「群组」分区首行「黄楼夜读角」群头像节点（`content-desc=黄楼夜读角` 的 `android.view.View`）改前 **72..192 × 989..1109 = 120×120px = 40dp**（实拍为 12dp 圆角方）→ 改后 **72..180 × 1548..1656 = 108×108px = 36dp**（实拍**圆形**，与画布 canonical 一致）；同行标题 x 由 228px 移到 216px（头像缩 4dp 后标题随之后移，行内距 12dp 未变）。截图 `.workwork/evidence/c127/android-profile-group-avatar-before.png` / `-after.png`（取数口径：`uiautomator dump` 节点 bounds ÷ density 3）。
- **鸿蒙端上实测（模拟器 Mate X7，展开 2210×2416 @3.125 = 707vp）**：群组行头像节点改前 **138×138px = 44.16vp** → 改后 **113×113px = 36.16vp**（36vp @3.125 取整）；截图 `harmony-profile-group-avatar-before.jpeg` / `-after.jpeg`。**鸿蒙无真机**（`hdc list targets -v` 仅 `127.0.0.1:5555` 模拟器），不得当真机结论。
- **鸿蒙实拍说明（更正此前误判）**：鸿蒙截图里群头像**出的是真实群图**（圆形照片，改前改后皆然）；布局树里同位置另有首字占位节点「黄」——那是 `SystemAvatar` 的**常驻底层占位**（图片覆盖其上），**不是**「图片没加载」（此前一度误判为占位回退，已更正）。**本批在鸿蒙端只改尺寸不改形状**（改前改后均为圆形），尺寸档实测 138px → 113px 即为佐证。
- **族边界**：§20.56「群头像 12 圆角方」族覆盖群卡 / 群聊页头 / 搜索群行 / 我的群组行，**不含**他人主页群组行；本处按画布取圆形，且不外推到其它群头像位。
- **门禁**：`frontend/scripts/check-cross-platform-profile-group-avatar.mjs`（Android 侧 5 处断言：常量值 36dp、调用点用该档、`shape = CircleShape`、不再用 `AppShapes.iconTile`、不再用 `avatarSm`）+ 鸿蒙侧 5 处 + Web 3 处 + 三端同值 3 处；**12 条变异体逐条实测可红**。
- **登记（本批不改）**：Android 他人主页动作**顺序**（已关注在前）与 Web / 鸿蒙（私信在前）不一致；Android `screenWidthDp` 是屏幕宽而非窗口宽（分屏差异）；Android `labelSmall` 36 处逐域收敛。

## C128 群组详情封面沉浸式通栏（Android 满宽破出 + 顶部导航浮层）

- **问题**：群组详情首屏封面此前是**内缩圆角卡**（358×220 r20，左右各留 16dp），用户明确要求「图片铺满宽度、高度顶到屏幕最上方才有沉浸感」，并提醒**不要一刀切**（出发点是审美与用户体验，不是减少宽度）。故本批只对「群组详情首屏主视觉」放开通栏，**桌面断档不参与**。
- **canonical（画布回写后实测 + 目视 + Web 实测三重印证）**：移动群详情板 `1298:2` 封面 = **390×220 r0 @0,47**；平板群详情板 `1301:5534` = **834×234 r0 @0,24**；桌面板 `1303:12362` = **1116×340 r24 @284,64**（保持内缩）。
- **改动（`GroupDetailScreen.kt`）**：
  - 原「封面主卡」拆为 `GroupCoverBlock`（封面图本体）/ `GroupNameBand`（群名带），两者各带 `modifier: Modifier = Modifier` 参数以接受通栏宽度。
  - 内容列改用 `BoxWithConstraints(Modifier.fillMaxWidth())` 取 `maxWidth`，通栏宽 = `maxWidth + Spacing.lg * 2`，以 `Modifier.requiredWidth(bleedWidth)` **破出父级 16dp 内边距**。
  - 页面壳由 `Column` 改为**外层 `Box` + 内层 `Column`**：顶部导航 `GroupTopNavBar` 从流内首位移到内容 `Box` 之后，以 `Box(Modifier.align(Alignment.TopCenter))` 浮层压在封面上（返回 / 更多按钮不再把封面往下挤）。
- **踩坑（已写进门禁）**：
  - Compose 的 `offset` **只位移不加宽** → 通栏必须用 `requiredWidth`。
  - `requiredWidth` 破出父级内边距时，子节点以**父级左缘**落位 → **不可再叠负 offset**（叠加会左移 16dp、右侧反缺 16dp）。
  - `requiredWidth` 必须直接挂在封面**本体**上；挂包裹 `Column` 上时，子节点 `fillMaxWidth` 仍被父级约束压回 328dp（实测少 16dp）。
  - `(-Spacing.lg).dp` 编译失败（`Spacing.lg` 已是 `Dp`）→ 用 `-Spacing.lg`。
- **端上实测（YAL-AL50 / Android 10 / serial `WQCDU20414003234`，1080×2340 / density 3）**：封面 ImageView **0..1080px = 360dp 满宽**，top 36dp（紧贴状态栏下）；返回钮 @84..144px、更多钮 @936..996px 均浮在封面顶部；**群名叠在封面左下**（白字 + 压暗 scrim）：分类胶囊 @24..44dp / y 118..131dp，群名 @16..160dp / y 145..176dp（封面 36..192dp 内），tabs 顺移至 229..245dp。截图 `.workwork/evidence/c128/android-group-cover-overlay.png`（取数口径：`uiautomator dump` 节点 bounds ÷ density 3）。
- **复核发现并修掉的真实缺陷（两处）**：① `BoxWithConstraints` 的内容作用域是 **BoxScope**，拆出的 `GroupCoverBlock` / `GroupNameBand` **直接并列会叠在一起** —— 群名带的 surface 底压住封面上部 64dp，封面照片只露出下半段（初版 dump 把被压住的标题误读成「封面叠字」，实为 bug）→ 修法：通栏容器内再套一层 `Column` 纵向排列。② 群名原在封面**下方的独立白底名带**，与 Web / 鸿蒙「叠在封面内」及画布 canonical 不一致 → 改为**叠在封面左下**（白字 `contentInverse` + 底部压暗 scrim，对齐 Web `--cst-surface-cover-scrim`：底部 rgba(0,0,0,0.7) → 向上 35% 透明），`GroupNameBand` 及其高度常量一并移除；**无封面图时走软底兜底，不加 scrim、群名用主文字色**。修后实测：封面 ImageView **0..1080px = 360dp、108..576px（36..192dp）完整可见**。
- **门禁**：`frontend/scripts/check-cross-platform-group-cover.mjs` 的 Android 侧 **20 条断言**（12 条内容断言：BoxWithConstraints 取宽 / `bleedWidth = maxWidth + Spacing.lg * 2` / `requiredWidth(bleedWidth)` / 顶部导航 `align(Alignment.TopCenter)` / 封面块接 modifier / 不得自带圆角阴影壳 / 不得自带水平内距 / 不得叠负 offset / 压暗渐变区间 3（起点距顶 35% = 距底 65%、终点底边、底边 70% 黑）/ **群名投影仅在有封面图时生效 1**；**4 处作用域提取守卫**：顶部导航浮层 + 封面块 + 通栏容器 + 通栏 Column）+ 计入反向护栏 3 条（不得回到 `fillMaxWidth`、封面必须经 `bleedModifier` 传入、封面不得改回受父级内边距约束的 `fillMaxWidth`）；全脚本共 **83 条断言**（脚本自报并反查 `docs/design-system.md` §20.68 登记数字，对不上即 CI 红）；**55 条变异体逐条实测可红**（24 条基础 + Web breakout class 整串 3 条 + 文档登记数字/画布 canonical 数值 6 条 + **Android 通栏容器 Column 2 条**：去 Column 包裹 / 封面与群名带顺序颠倒 + **Android 封面叠字 4 条**：去封面 scrim / 群名改回主文字色 / 回归独立群名带 / 回归群名带高度常量 + **本批新增 12 条**：Web 三主题 cover-scrim token 3 / Android 压暗渐变区间 3 / 鸿蒙压暗实现相关 6（第四轮已按「复用组件」新实现重写目标））（含 Android 专属 4 条：去 requiredWidth / 叠负 offset / 顶部导航不浮层 / 去 BoxWithConstraints）。
- **第四轮复核（2026-12-26 07:30，advisor 定稿后）**：① **鸿蒙压暗 scrim 改为复用既有组件** —— advisor 判定「8 段实色近似」有**可见横向分层**、审美不达标；ArkUI 实测本页自绘 `linearGradient`（直挂 Stack 子节点 / 嵌套 + `rgba()` 止点 / 嵌套 + hex 止点 / `angle` / `direction` / 多止点等组合）**均不渲染**（不透明纯色渐变与实色 `backgroundColor` 正常）→ 改为复用 `MediaOverlay.CardScrimBottom`（首页动态卡底部渐变实测可见），`CardScrimBottom({ heightRatio: '65%' })`，与 Web `--cst-surface-cover-scrim`（`transparent 65%`）/ Android（距底 65%）**同区间、黑度分平台**（鸿蒙底边 0.94 alpha 取 `cardScrimBottomStrong`；Web / Android 0.70 alpha）；模拟器实拍：封面底部平滑压暗、白字标题清晰可读。② **压暗容器高度必须固定 vp** —— 用 `'100%'` 会把下方 `Blank` 撑到 724px、封面整块空白 → 固定 `DesignConstants.LAYOUT.COVER_HEIGHT`，门禁加「百分比高度即红」反向护栏。③ **标题投影条件化** —— 鸿蒙 `.textShadow(有封面图 ? {...} : undefined)`、Android `shadow = if (hasCover) Shadow(...) else null`：无封面图的浅色兜底用深色标题，不再叠黑晕。④ **删除死常量** —— `DesignConstants.COLOR.COVER_SCRIM` 随复用组件改造已无引用（接口 + 取值一并移除），门禁加「不得复活」反向护栏。⑤ **门禁断言数 80 → 83**（鸿蒙段改写为「复用组件」口径：移除 5 条 8 段实色 / 常量相关、新增 5 条复用组件与高度护栏，另加 Android 群名投影条件化 1 条 + **跨端遮罩守卫联动 2 条**：兄弟门禁 `check-cross-platform-card-scrim.mjs` 须锁 `cardScrimBottomStrong` 且不得被摘出 `check:theme` 链）；**变异体 55 → 57 条**（8 条按新实现重写目标：鸿蒙压暗区间漂移 / 回退自绘 linearGradient / 标题投影无条件化 / 压暗容器高度改百分比 / 压暗组件 import 缺失 / 压暗组件被移除 / COVER_SCRIM 常量复活 / Android 群名投影无条件化；另新增 2 条遮罩守卫护栏变异体），逐条实测可红、还原后字节级一致。⑥ **advisor 复核销号（遮罩 token 漂移实测）**：把 `ThemeConstants.ets` 的 `cardScrimBottomStrong` 由 `#F00A120C` 改成 `#E00A120C` 时，**本门禁 exit 0**（token 取值不归本门禁管），兄弟门禁 `check-cross-platform-card-scrim.mjs` **exit 1** 并报「forest_light.cardScrimBottomStrong: 鸿蒙 #E00A120C ≠ 期望 #F00A120C」→ 守卫在 CI 链内确实有效；故本门禁新增 2 条断言锁住「守卫在位 + 已接入 check:theme」，避免守卫被悄悄删除。⑦ **端上补测（advisor 点名的未验证项）**：鸿蒙模拟器实拍**无封面分支**（浅色主题：深色群名、无黑晕 → `.textShadow(undefined)` 生效）；**返回键触摸回归通过**（坐标 56,202 → 回到「我的群组」，证明压暗层 `HitTestMode.None` + `accessibilityLevel('no')` 不拦截）；**右上群组图标按设计为装饰件**（对齐 Web 无 banner 分支的 accent-soft Users 方块），点击无响应属预期。
- **重建复核（顾问要求：stash 恢复后必须重跑）**：`./gradlew --no-daemon :app:compileDebugKotlin --rerun-tasks -PHOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888` → **7 tasks executed / BUILD SUCCESSFUL**（31s），确认从 dangling stash 恢复的 `GroupDetailScreen.kt`（`GroupCoverBlock` / `GroupNameBand` 拆分 + `BoxWithConstraints` 通栏 + `GroupTopNavBar` TopCenter 浮层）可编译；产物 dex 自证含新实现（`GroupNameBand` 命中），旧 `GroupHeaderCard` **函数**已消失（仅保留 `GroupHeaderCardHeight` 常量）。
- **登记**：Android 无桌面形态，故「桌面 ≥1024 保持内容列宽」一项仅在 Web / 画布生效，**不外推**到 Android / 鸿蒙（其宽屏亦按通栏口径实现，待后续按平台断档另行收敛）。


- **C130（runtime token 快照新鲜度门禁 + 快照重抓）· 2026-12-26 08:42**：**问题**：`docs/design-kit/tokens/runtime.json` 是浏览器抓取快照（需 dev 栈 + agent-browser），按设计不纳入离线重生成门禁（`check-design-kit-tokens.mjs` 只比对 `tokens.json` / `global.json` / `themes/*.json`）→ 代价是它可长期腐化而无人察觉。实测确认：快照 `meta.commit` = **33a59ba68**（2026-12-11），main 已到 **7d59f4bec**（v1.15.89）；逐变量 diff 6 个主题模式 = **新增 42 / 残留 6（源已删仍在快照）/ 值变化 88**，其中 **inkwash-dark 47 个变量**随 accent 族整体漂移 `#DF7F6A → #E8967F`（Figma 侧早已按新值更新、只有快照没跟上）、6 模式 `--cst-bottom-nav-pad-bottom` **1.25rem → 2.125rem**；变量总数 262 → **268**。**修复**：① 抓取脚本 `scripts/design-kit/capture-tokens.mjs` 写入 `meta.sourcesHash`（token 源文件内容哈希；哈希逻辑抽到共享模块 `scripts/design-kit/token-sources-hash.mjs`，抓取与门禁**同源**计算）；② 快照重抓（6 模式 / 268 变量 / `meta.commit` 与 main 一致 / `sourcesHash` 已更新）。**门禁**：新增 `scripts/check-runtime-token-snapshot.mjs`（**纯离线**，不需浏览器），4 项判定：① 当前 token 源哈希 = 快照 `meta.sourcesHash`；② `meta.sourcesHash` 存在（旧快照即红）；③ `meta.commit` 非空；④ 主题模式数 = 6；挂入 CI `Frontend (SvelteKit)` job（紧随「设计包 token 漂移门禁」之后）。**哈希范围刻意收窄为「定义 `--cst-xxx:` 的 8 个源文件」**（layout / semantic / shadcn / shared / utilities + themes/{forest,inkwash,vibrant}）——纯引用文件（`base.css` / `index.css` / `theme-registry.css`）只把 `--cst-*` 映射到 Tailwind 类、不改变 token 值，纳入哈希会让任何注释改动都要求重抓快照，而 CI 无法做浏览器重抓。**变异体 4 条逐条实测**：token 定义文件改动 → 报「已过期」变红 / 快照缺 `sourcesHash` → 变红 / 快照主题模式数被改 → 变红 / **纯引用文件改动 → 保持绿（反向用例，证明不误伤）**；还原后 exit 0、逐文件字节级一致。**抖动检测**：连抓两次 `data` 逐值完全一致 → 快照里那些末位舍入差（如 `rgba(0,0,0,0.54)` → `0.541`）是**真实 CSS 变化**而非引擎噪声。既有离线门禁 `check-design-kit-tokens.mjs` 仍绿（8 files）。**Figma 同步结论**：**画布不改稿** —— 本批只修「快照与 token 源脱节」这一取数链路，画布变量本身已在对应 C 批次更新（新快照与画布口径一致）。

- **C131（Android 他人主页判宽改窗口宽 + 鸿蒙降级可观测 + 窗口宽口径门禁）· 2026-12-26 23:20**：**Android 真 bug**：`UserProfileScreen.kt` 判宽原用 `LocalConfiguration.current.screenWidthDp`（**整屏**宽 dp）→ 分屏 / 自由窗口 / 折叠展开时窗口比整屏窄，窄窗口被误判成宽屏档、动作行被拉成内容宽并排。**修复**：改用 `LocalWindowInfo.current.containerDpSize.width`（窗口宽，dp 语义；`LocalWindowInfo` 属 `@ExperimentalComposeUiApi` → 显式 `@OptIn`），删除 `LocalConfiguration` 导入；阈值 `Dimens.profileActionContentMinDp = 600` 不变。**门禁**：新增 `frontend/scripts/check-cross-platform-window-width.mjs`（29 条，挂入 `bun run check:theme`）——树级锁「`screenWidthDp` 0 处」+ 必须用 containerDpSize + 必须 `@OptIn` + 阈值 600dp + 鸿蒙 600vp 同值 + 语义阈值 960 / 1024 + 页面层 10 处读取点逐文件锁定；`check-cross-platform-profile-actions.mjs` 的 Android needle 同步改窗口宽（断言数仍 32 条）。**画布**：不改稿。- **端上实测（Android 真机 YAL-AL50 / Android 10 / density 3）**：窄档 **360dp**（默认 1080×2340 @480dpi）两枚动作**各占一半**（各 432px = 144dp，私信 @96 / 已关注 @552）；切到宽窗口（`wm size 1200x2200` + `wm density 240` = **800dp**）后改为**内容宽并排靠左**（私信 82dp + gap 8dp + 已关注 74dp），分支随**窗口宽**在 600dp 阈值正确切换；测完 `wm size reset` + `wm density reset` 已还原设备。**环境限制**：Android 10 的 `am start` **无 `--windowingMode`**（`am start --help | grep -c windowing` = 0）→ 无法用 adb 脚本化「窗口比整屏窄」的分屏 / 自由窗口场景，故「整屏宽 ≠ 窗口宽」的差异由源码口径与门禁保证，真机侧以阈值两侧分支正确为证。
- **C134（群组详情封面档高三档化 + 桌面档内缩）· 2026-12-27 00:20**：**Android 真缺陷**：群详情封面恒 `GroupCoverHeight = 156.dp`，比画布移动档（390×220）矮 **64dp ≈ 29%**；且无窗口宽档位（平板 / 桌面档画布分别是 234 / 340）。**修复**：① 常量改 `GroupCoverHeightMinDp=220f / GroupCoverHeightRatio=0.28f / GroupCoverHeightMaxDp=340f`，新增 `groupCoverHeightFor(windowWidthDp)` = `clamp(220, 0.28×窗口宽, 340)`，窗口宽取 `LocalWindowInfo.current.containerDpSize.width.value`（C131 口径，`@OptIn(ExperimentalComposeUiApi::class)`）；② 桌面档（≥1024dp）不破出通栏，回**各端自己的内容轴宽度** + `RoundedCornerShape(24.dp)` + `shadow(1.dp)`（对齐 Web `lg:rounded-xl lg:shadow-raised-sm` / 画布桌面 `1116×340 r24`；注意原生 push 页无 Web 的「侧栏 + 居中内容列」骨架，Android 1280dp 实测封面 = 页面内容宽 ≈1248dp，非 1116 居中列 —— 既有 parity 差，登记待另批）；③ tab 滚动锚点随封面档高走（改前锚在 156dp 上，封面改 220+ 会滚不到位）。**门禁**：`check-cross-platform-group-cover.mjs` 83 → 112 条（锁三常量 / 公式 / 窗口宽来源 / 桌面档阈值 + 内容列宽 + r24 + 阴影 / 档高随参数 / tab 锚点）。**画布**：不改稿。**端上实测（真机 YAL-AL50 / Android 10 / density 3）**：360dp → 封面 37..253dp（高 220dp、通栏满宽、浮层压封面顶）；800dp（`wm size 1200x2200` + `wm density 240`）→ 高 224dp 仍通栏；1280dp（`wm size 2048x2560` + `wm density 160`）→ 高 340dp 且**不再破出通栏**（像素实测封面左缘 16px、宽 ≈1248dp = 页面自身内容宽）+ r24 圆角；测完 `wm size reset` + `wm density reset` 已还原设备。

- **C135（群公告发布入口三端收敛 + 空态文案统一）· 2026-12-27 01:20**：**Android 真缺陷**：群详情「群公告」tab 的发布入口是**整行 PRIMARY 按钮**「发布公告」（`fillMaxWidth = true`），与 Web（标题行右侧 soft 小按钮）、鸿蒙（标题下方整行 accent 胶囊「发布新公告」）**形态 / 位置 / 文案三处发散**，且整行按钮把公告列表整体下推一行、抢走区段标题的视觉重心。**修复**：① `GroupSectionHeading` 新增 `actionSlot: (@Composable () -> Unit)? = null` 参数（行内动作槽，**优先于** `actionLabel/onAction`）；② 公告 tab 改为 `GroupSectionHeading(title = "群公告", count = …, actionSlot = { SystemButton(text = "发公告", variant = ButtonVariant.SOFT, size = ButtonSize.SM) })`；③ 空态标题「还没有群公告」→「暂无公告」，说明两档（管理者「发布第一条群公告，让成员第一时间看到最新安排。」/ 其他「群主发布公告后会出现在这里。」）；④ 概览 tab 的「还没有群公告」占位同步改「暂无公告」。**门禁**：新增 `check-cross-platform-group-announcement.mjs`（Android 侧 18 条：禁整行发布按钮文案 / 禁 `fillMaxWidth` / 禁主操作档 / `actionSlot` 参数与优先渲染 / 文案·安静档·SM 档 / 空态两档 / 禁旧文案 / 动作槽位置序），挂入 `bun run check:theme`；连带 `check-cross-platform-fixed-buttons.mjs` 的鸿蒙 `fullWidth:true` 白名单同步（38 → 37）。**端上实测（真机 YAL-AL50 / Android 10 / density 3，群主视角）**：「群公告 0」`@111,1092`、「发公告」`@942,1092`（**同一 y** = 标题行右侧）、空态「暂无公告」`@540,1545` + 管理者档说明 `@540,1609`；暗色主题下按钮为中性软填底 + 主文字色、无描边胶囊。**取证方式**：发布入口仅 owner/admin 可见 → 用 QA 账号在 dev 库临时建群（建者即群主）取证，测完已解散临时群（dev 库无残留）。**画布**：不改稿。

- **C136（Dock 消息角标遮挡投诉的端上复核）· 2026-12-27 01:20**：**复核对象**：用户投诉「消息的角标把导航栏中的图标挡住了」。**结论：当前版本两端均测得「零重叠」，投诉现象不复现**（改前才是压住：C124 记录的 Web 角标水平盖住图标 15/28px、鸿蒙 `Stack(TopEnd)` 直接压在图标右上角）。**Android 真机实测**（YAL-AL50 / Android 10 / density 3，首页 Dock，截图 `screencap` + `uiautomator dump` 同轮取）：角标底色连通块 **48×48px = 16dp**（bbox x 765..812 / y 2072..2119）；消息气泡图标描边 bbox x **690..752** / y 2078..2140 → **水平净距 13px**（角标左缘 765 − 图标右缘 752）、**最近像素距离 13.6px**、两个 bbox **不相交**。取数口径：按颜色分割（角标蓝 = `b-r>60 且 b>140`；图标描边 = 亮度>115 且非蓝）取连通块后算 bbox 与像素最近距离，脚本 `/private/tmp/dock_measure.py`（一次性工件，不入库）。**鸿蒙模拟器实测**（Mate X7 展开 2210×2416 / 3.125）：角标圆 **50×50px = 16vp**（bbox x 1350..1399 / y 2160..2209）；消息气泡描边右缘 ≤1338 → **净距 ≥12px**、**最近像素距离 12.0px**、bbox 不相交；角标数字 Text bounds `[1366,2170][1385,2201]`（与 §20.64 登记一致）。**与画布的关系**：画板 = Web DOM 快照，故**画布不能作为「不遮挡」的独立证据**；本条的独立证据来自 **Android / 鸿蒙两端真机像素实测**。**剩余的审美问题（非遮挡）**：Dock 图标形状与标签节奏的进一步演进属**审美选择**（顾问 A1：角标 14px + 标签 11；B1：`circle-user` → `user`），二者**违背现有画布 canonical**，需用户拍板后再改稿 —— 本批**不动**。
- **C138（Dock 消息角标未读口径收敛）· 2026-12-27 02:30**：**Android 0 处逻辑改动** —— Android 的 Dock 消息角标本就取**聊天未读**（`BottomNav` → `SystemRepository.bootstrapChatUnread()` → `system/bootstrap` 的 `unreadSummary.chatUnreadCount` = 私聊 + 群聊），是本批的**基准端**；本批只修**鸿蒙**（此前取通知总数）。**Android 实测**：真机（YAL-AL50 / Android 10 / density 3）Dock「消息」角标 **1**（与 `unread_summary` 的 `private_chat_unread_count 1 + group_chat_unread_count 0` 一致）。**代码订正**：`data/model/Models.kt` 中 `chatUnreadCount` 的注释原写「与 Web unread.chat / **鸿蒙 unreadCount** 同口径」—— 改前鸿蒙并非该口径（该说法不成立），现改为「与 Web unread.chat / 鸿蒙 **Dock「消息」角标**同口径」。**门禁**：新增 `check-cross-platform-unread-badge.mjs`（未读角标口径门禁断言 **68 条**）锁死 Android 侧取数（`bootstrapChatUnread` / `SYSTEM_BOOTSTRAP` / private + group 两个字段映射 / Dock 不取通知未读汇总）。**画布**：不改稿。
- **C139（聊天未读回写失败兜底）· 2026-12-27 03:15**：**Android 0 处改动** —— 本批只修**鸿蒙**的回写失败清零（Android Dock 角标取 bootstrap 聊天未读，本就没有这条回写路径）。**门禁**：`check-cross-platform-unread-badge.mjs` 断言总数 **59 → 68**（新增鸿蒙失败兜底 5 条），Android 侧取数断言不变。

- **C141（桌面形态通知入口对齐）· 2026-12-27 04:40 → 05:15（端上实测后补记）**：**Android 0 处改动** —— Android 只有手机 / 平板形态，**无桌面 chrome**（顶栏 + 侧栏），本批的桌面形态对齐只涉及 Web 与鸿蒙两端；Android 侧仍以「页头通知铃铛未读徽标（20 高 / min 20 / 横 8 / 10px Semibold 600 / 右上外扩 4）」为同源规格（`HeaderIconButton` / `HomePage`），鸿蒙桌面顶栏铃铛复用**同一规格**，三端徽标几何同值；鸿蒙「页面级铃铛在桌面形态隐藏」的新守卫**不涉及 Android**（Android 无桌面形态，其页头铃铛在手机 / 平板始终在位）。**门禁**：`check-cross-platform-desktop-notification.mjs` 断言总数 **30 条**（Android 侧无桌面形态，不含 Android 断言）。**画布**：桌面群详情画板已是目标态，桌面首页画板缺铃铛 → 待补稿（写通道不可用，本批不改稿）。

- **C140（群详情管理入口归属收敛）· 2026-12-27 03:40**：**Android 0 处改动** —— Android 的管理入口在**页头更多菜单**（`DropdownMenuItem text = "入群申请"`），本身就没有把管理能力铺进 tab 内容，是三端基准之一；本批只把**鸿蒙**拉到 Web 口径（申请审批 / 邀请管理 / 封禁名单归「成员」tab，「群管理」常驻于内容之后）。**门禁**：`check-cross-platform-group-management.mjs` 断言总数 **13 条**（含 Android 侧 1 条：页头更多菜单的「入群申请」入口不得移进 tab 内容）。**画布**：不改稿。
- **C142（通知中心外壳：状态栏避让 + 返回键消费 + 退后台关闭）· 2026-12-27 05:10 → 05:45（端上实测后补记）**：**Android 0 处改动** —— Android 的通知中心是 `NotifyScreen.kt`（`AppNav.kt:228` 注册为**导航页**），系统返回由导航栈消费，**不存在**鸿蒙「overlay 不消费返回键」的缺陷；Android 也无「桌面 chrome 形态」，本批的 overlay 外壳修复只涉及鸿蒙（Web 侧同样是路由页 `/notify`，返回由路由栈消费）。**本批未做 Android 端上实测**（结论出自代码：通知中心是导航页而非覆盖层）。**门禁**：`check-cross-platform-notification-center-shell.mjs` 断言总数 **31 条**（Android 侧 0 条：本批不涉及 Android 实现）。**画布**：桌面通知板 `1303:17797` 是壳内页面（与鸿蒙全屏 overlay 形态不同，如实登记，不做 parity 声明）；本批不改稿。


- **C143（群组详情封面顶到屏幕最上方）· 2026-12-27（实测 → 实现 → 编译级验证）**：**Android 本批有改动，端上实测未做**。改动：`GroupDetailScreen.kt` 接入仓内**既有**沉浸顶栏机制 `ChromeInsets.edgeToEdgeTop`（同仓 `MomentDetailScreen` 同款范式：沉浸页置位、离开复位）—— 移动 / 平板档封面顶边到屏幕最上方（压在系统状态栏之下），**桌面档（≥1024dp）不沉浸**（封面是内容列宽的内缩圆角卡）；沉浸态顶部导航（返回 / 更多）补状态栏高度，避免按钮画进系统时钟带；封面图盖住状态栏带时用**浅色状态栏图标**，图片滚出后切回主题图标。**验证状态**：`:app:compileDebugKotlin` 与 `:app:assembleDebug` 均 **BUILD SUCCESSFUL**（40s，7 tasks executed）；**未做端上实测** —— `win-adb` 报 `WIN_HOST: 未设置`（远端地址不入库），`ssh dsh-arch` 可达但 `adb devices` 为空 → 本条结论**只覆盖编译，不构成端上验收**，CI `Android (Compose Build)` 负责编译把关。**状态栏图标色 parity（顾问复核发现 → 本批已修）**：到顶档封面图盖住系统状态栏带时，**深色状态栏文字压在深色封面图上读不清**（端上实测：改前手机 707vp 的时钟是黑色，压在深色照片上几乎不可见）。安卓已有 `ChromeInsets.lightStatusBarIcons`，**鸿蒙原先没有对应机制** → 本批补齐页面级覆盖位：`SystemSurfaceStyle.lightStatusBarIcons`（`SystemUiThemeStore` 透传）→ `EntryAbility.applySystemBarStyle` 据此置 `isStatusBarLightIcon` / `statusBarContentColor`，`SystemUiController.setLightStatusBarIcons(enabled)` 提供页面级入口（进入任意页面由 `syncWithCurrentTheme()` 复位为主题默认）；群详情页在**封面图真实加载成功**（`Image.onComplete`）且处于到顶档时才切浅色图标（图裂 / 无封面图仍用主题图标），**离开页面必须复位**。**端上实测（截图判定）**：有封面图的群 → 状态栏时钟**白色**（压在深色封面上可读）；返回上一页 → 复位**深色**时钟；无封面图的群 → 保持**深色**时钟。**门禁新增 6 条**（页面级覆盖位 / 覆盖位随样式透传 / EntryAbility 置图标色 / 控制器提供覆盖入口 / 封面图加载成功才切浅色 / 离开页面复位），逐条变异实测可红。 **门禁**：`check-cross-platform-group-cover.mjs` 断言 **112 → 130**（C143 新增安卓 4 条：沉浸顶栏置位 / 桌面档不沉浸 / 沉浸态导航补状态栏高度 / 浅色状态栏图标），4 条**逐条变异实测可红**、还原字节一致。**画布**：不改稿（台账继续陈述画布真实几何；「顶边 = 0」为实现与画布的已知差异，登记在 `design-system.md` §20.77）。

