# 鸿蒙重构：Android 与 Figma 逐页取舍

结论：**以 Android 为默认基线，Figma 择优**。交互、信息架构、加载 / 错误 / 空态、分页、权限流程跟 Android；视觉默认 Android，Figma 只在「同一信息结构下层级 / 间距 / 圆角 / 卡片容器明显更好」时采用，须有同条件截图证据并记入取舍表。壳层（底部 Dock、分段控件）执行三端统一规格，不再各端各定。

## 执行规则

1. 交互、信息架构、加载 / 错误 / 空态、分页、权限流程：跟 Android。
2. 视觉默认 Android；Figma 只在「同一信息结构下层级 / 间距 / 圆角 / 卡片容器明显更好」时采用，须有同条件截图证据与理由，逐条记入取舍表。
3. Android 无画板或无对应状态稿的页面（发布、建群、新会话、私聊页头、通知筛选、搜索发现态、分享、登录设备、屏蔽名单、后台）：以 Android 为准。
4. Android 胜出且与 Figma 画板不一致：先同步 Figma 画板并记 `docs/figma-change-log.md`，再合并。
5. 鸿蒙平台能力优于 Android 的保留实现，只对齐外观框架：原生地图、系统选择器、Asset 存储、权限流。
6. 图标统一 Lucide 线框，不照搬 Android 的 Material 实心字形；缺的图标从前端已安装的 lucide 包取 SVG 路径，放 `rawfile/icons/`。
7. 不动：`core/`、API 调用与路由参数、WS 订阅、CI 校验的 token 刻度（色 / 字号 / 圆角 / on-soft）、平板与桌面壳的断点分支、鸿蒙独有页面的功能；不新增 Android 独有的后台页。
8. 底栏与分段控件按「壳层统一规格」执行，三端一致。
9. 每页 PR 写明采用端与冲突项，不静默混搭；取舍记录以本文件为准，方案对比留在会话与 PR 正文。

## 壳层统一规格（底部 Dock 与分段控件）

| 项 | 规格 | 落点 |
|---|---|---|
| 底部 Dock 形态 | 圆角矩形，圆角 20（与内容卡同档）；手机与平板同形态（平板只保留更大的最大宽度 680）；桌面侧栏不变 | 鸿蒙 `PhoneLayout.ets`（`LAYOUT.FLOATING_DOCK_HEIGHT` / `SHAPE.CARD`）、Android `BottomNav.kt`（`Dimens.bottomNavHeight` / `AppShapes.card`）、Web `MobilePortrait` / `TabletLayout` / `MobileLandscape`（`h-[60px]` / `rounded-lg`） |
| 底部 Dock 尺寸 | 面板高 60；左右缩 14；底部 max(12, 系统安全区)；中央发布钮 48 在面板内垂直居中 | 同上 |
| 分段控件 `segmented` | 轨道高 34，选中块填满轨道内高、不留纵向内距，按钮与外框只隔一层发丝描边；热区纵向外扩到 ≥44 | 鸿蒙 `TabsPillGroup.ets`（`COMPONENT.SEGMENTED_TRACK_HEIGHT`）、Android `Tabs.kt`（`Dimens.tabBar`）、Web `TabBar.svelte`（`h-[34px]`）；`pills` / `underline` 形态不变 |
| 设计稿 | 底部导航主组件 `87:668` 与各画板「底部导航」；流切换分段栏 `755:22` / `755:82` | 改稿经 Figma Local Bridge，记录见 `docs/figma-change-log.md` |

取数口径：Web 用 `getBoundingClientRect`（轨道与选中块高相等、面板高 60 圆角 20px）；Android 用 `uiautomator dump`（选中块 34dp、面板 60dp）；鸿蒙用 `uitest dumpLayout`（选中块 34vp、外框 36vp = 34 + 两层发丝描边，面板 60vp；密度按屏幕像素宽 ÷ vp 宽现算）。三端差异已知项：Web 与鸿蒙轨道有发丝描边、Android 与设计稿没有；首页分段栏 Android 通栏、Web / 鸿蒙 / 设计稿限宽 220 居中（留待首页批次定）。

## 壳层原语统一规格（页头 / 按钮 / 输入 / 三态 / 头像）

鸿蒙 `components/` 下的壳层原语按同一政策对齐：默认 Android，Figma 只在有明确优势处取用。取数口径：Android 读 `ui/components/*.kt`、`ui/theme/Type.kt`、`Dimens.kt`；鸿蒙读 `DesignConstants.ets` 与各组件；端上用 `uitest dumpLayout` / `uiautomator dump` 实测。

| 项 | 规格 | 取舍 | 落点 |
|---|---|---|---|
| 页头 `SystemPageHeader` | 行高 52；返回钮 42 实底圆 + 投影、无描边，热区 44，图标 20；图标钮 36 视觉圆 + 24 图标 + 44 热区；二级页标题 20 / 行高 28 semibold，顶级 Tab 页 24 | Android 与 Figma「顶部导航栏」一致，取 Android（不画 1px 内描边）。Figma 标题用 Medium 是设计稿对加权标题的表达（Noto Sans SC 无 SemiBold 档），Web / Android / 鸿蒙代码均为 semibold，不改稿 | `SystemPageHeader.ets`（`LAYOUT.PAGE_HEADER_ROW_HEIGHT` / `BACK_BUTTON_SIZE` / `ICON_BUTTON_SIZE`） |
| 页头贴窗口两缘 | 页头宽 ≈ 窗口宽时整行自带 16 页边距；在容器 gutter 内的页面不叠加 | 真机走查发现返回钮离屏幕左缘仅 1vp。按宽度而不是按坐标判定，避免转场结束瞬间跳动 | `SystemPageHeader` 的 `edgeToEdge` |
| 按钮 `SystemButton` | SM 32 / MD 42 / LG 48；文字 SM 12、MD 与 LG 14 medium；内距 12 / 16 / 20；**外形保持全圆角胶囊** | 档位与文字跟 Android。形状取 Figma / 鸿蒙现状：Figma 组件库 15 个按钮全是胶囊，鸿蒙同此；Android 代码曾为 16 圆角（与它自己的文档口径不符），已于 C68 改为 `AppShapes.pill` 全胶囊对齐（由 `checkCrossPlatformControlSurfaces()` 断言锁定）；Web `button.svelte` 保留「按钮语言两派」`shape`（`rect` 16 页面动作 / `pill` 行内 chip），Web 按钮形状为登记平台差异（design-system §20.6） | `SystemButton.ets` |
| 输入 `SystemInput` | 43 高 / 圆角 16 / 字号 14 / 横向内距 12；聚焦或错误 2vp 单层边，默认发丝边，无柔光环 | Android 与 Figma Input 一致（C69：Figma Input 文案 13→14、左内距 14→12、垂直居中；Web `forms/Input` 默认横 16→12 对齐）；去掉此前的柔光环 | `SystemInput.ets`、`AppThemeVisuals.resolveInputBorder` |
| 搜索输入 `SearchInput` | 胶囊 39 / 图标 16 / 间距 10 / 内距 14（C69 更正，旧文档误记 12）/ 字号 14 | Android 与 Figma 一致。原 `SearchPageHeader` 全仓无引用，已删；页头搜索框迁到 `SearchInput` | `components/SearchInput.ets` |
| 多行输入 `SystemTextArea` | 最小 129（43 × 3）、最大 215；内距横 12 纵 6；字号 14 | Android（C69：Web `forms/Textarea` 已对齐 `px-3 py-1.5` = 12/6；Web 高度由 rows/min-h 决定登记为平台差异） | `SystemTextArea.ets` |
| 空态 `EmptyState` | 64 软底圆角砖 + 32 图标 + 14 semibold 标题 + 12 描述 + 次级小号动作钮；内边距横 24 纵 32；`bare` 为无砖紧凑变体，`iconTone` 选中性砖 / accent 圆 | Android、Web、设计系统一致；Figma 的 Empty State 主组件滞后，已同步（`docs/figma-change-log.md`） | `EmptyState.ets` |
| 失败态 `ErrorState` | 危险色软底圆角砖 + 警示图标 + 可选标题 + 描述 + 重试；失败分支不得复用空态 | Android `ErrorState`。鸿蒙此前 24 处失败分支用「bare 空态 + 重试」，已迁移 | `EmptyState.ets` |
| 空态 / 失败态放在滚动内容里 | 上方还有其它内容时传 `wrapContent: true` | 默认根节点 `height('100%')` 在无界父容器里被解析成视口高度：瞬间详情评论区空态落到屏幕外、群公告空态离标题约半屏，两处已修。附近页、地点选择器、消息搜索的空态是所在区域唯一内容，居中后仍在屏内，保持原样 | `MomentDetailPage`、`GroupDetailPage` |
| 加载态 `SystemLoadingView` | 24 旋转环（不确定进度）或 2vp 环形进度（确定进度）+ 11 文 | Android `LoadingState`；原 46 环与无引用的 `card` 模式已删 | `SystemLoadingView.ets` |
| 行内加载 / 到底提示 | `LoadingMoreIndicator`：16 环 + 11 文，上下 16；`ListEnd`：11 / 行高 15 次要色，上下 16 | Android `InlineLoading` / `ListEnd` | `EmptyState.ets`、`ListEnd.ets` |
| 列表骨架 `ListSkeleton` | 行内上下 12 / 前导圆 40（`AVATAR_SIZE.SMALL`）/ 主条 14·55% + 次条 11·35% / 条间距 8（`SPACING.SM`）/ 圆角 12（`RADIUS.SM`） | Web `SkeletonList` canonical；C72 修内列条间距 XS 4→SM 8、次条 34%→35%；行间（外层 8 + 行内 24 = 32）与 Web 相邻行 24 登记平台差异 | `ListSkeleton.ets` |
| 分段控制器 `TabsPillGroup`（segmented） | 轨道 34 / 选中块填满轨道 / 选项间距 4（非末项 `.margin({ right: SPACING.XS })`）/ ✓ `ICON_SIZE_2XS` 14 + 文字与 ✓ `SPACING.XS` 4 / 字重选中 600 未选中 400 | Figma 规范页 + 7 屏与 Web `TabBar` gap-1 4 为 canonical；C74：选项间距 0→4、行内 gap 6→4；文案字号 12 登记与 Web sm 11 / md 12 差异；Web ✓ absolute right-3 登记差异 | `TabsPillGroup.ets` |
| 状态药丸（举报 / 分享） | 20 高 / 11fp Medium / 横 10 / 全胶囊 / 水平垂直居中（`Row` height `SPACING.LG2` + `FONT.SIZE.XS` + `padding MD2` + `RADIUS.FULL`） | Android `BadgeSize.STATUS(20, md2, xs)`、Web `Badge size="status"`、Figma 39 状态药丸一致（C71：`MyReportsPage` 已 canonical，`MySharesPage` 由 10fp/6px 改对齐） | `MyReportsPage.ets`、`MySharesPage.ets` |
| 头像在线状态点（`SystemAvatar`） | 固定三档 `ONLINE_DOT_SM` 8 / `ONLINE_DOT_MD` 10 / `ONLINE_DOT_LG` 12（默认 LG 12）/ `onlineDotInset` 内缩 0 或 4 | Web `OnlineDot` sizeMap canonical；C77：删除 `avatarSize*0.28` 自适应（68px 资料头像曾得 19vp）、`ChatPageHeader` MD→SM 8、`ExternalProfileView` 显式 LG 12 + 内缩 4；Android 未渲染在线点（平台差异） | `SystemAvatar.ets`、`ChatPageHeader.ets`、`ExternalProfileView.ets` |
| 页头通知铃铛未读徽标（`HomePage`） | 复用 `SystemBadge`（20 高 / min 20 / 横 8 / 10fp Semibold 600 / 99+）/ 右上外扩 4（`Row().offset({ x: 4, y: -4 })`） | Figma 页头 39 个铃铛徽标 + Web `ActionIconButton` canonical；C76：原内联 `Text`（min 16×16 / 横 4 / offset 2,-2）→ 对齐；Android `HeaderIconButton` 同步由 8dp 红点改 `UnreadBadge` | `HomePage.ets` |
| 筛选 tab 计数胶囊（`TabsPillGroup` text） | 24×16（`height(16)` / `constraintSize minWidth 24`）/ 横 8（`SPACING.SM`）/ 10fp Regular 400（`XS2`）/ 行高 16 / 胶囊 / `accentBackground` + `accentText` / 居中；text 变体 Row 间距 4（`SPACING.XS`） | Figma 通知中心 6 个 BadgeBg + Web `TabBar` text canonical；C75：原 `padding 5/1`（≈14 高 / 15 宽）与 Row gap 6 → 对齐；Android `NotifyScreen` 同步 | `TabsPillGroup.ets` |
| 未读数字徽章 `SystemBadge` | 20 高 / min 20（`LAYOUT.UNREAD_BADGE_SIZE`）/ 横 8（`SPACING.SM`）/ 10fp Semibold 600 / 胶囊 / 居中；`MessagePage` 会话行 10fp（`XS2`） | Web `shared/UnreadBadge` canonical；C73：`SystemBadge` 由 10fp Medium 500 / 横 6 / ≈12 高改对齐，`MessagePage` 11→10fp；Android 新增 `UnreadBadge`；Figma 79 未读数字徽章 400→600 | `SystemBadge.ets`、`MessagePage.ets` |
| 头像首字母占位 `SystemAvatar` | accent 软底 + `textAccentOnSoft` 字，字号 `max(14, 尺寸 × 0.42)` semibold | 字号与字重跟 Android；无 name 时保留人形图标（Android 显示「?」），人形图标语义更清楚 | `SystemAvatar.ets` |

设计稿侧尚未同步的既有不一致（不在本表范围，另立事项）：页头 20px 标题的 Medium 与 Regular 混用；首字母头像占位的字号与字重不统一。

## 逐页取舍表

「处理」列：**随壳层** = 已与基线同构，只随原语与壳层更新；**重写** = 按 Android 重写 UI 层（数据、路由、订阅、权限调用不动）；**保留** = 不重写。「证据」列：三端并排 = 已有 Figma / Android / 鸿蒙同页截图；初判 = 缺页取证待补，结论可被证据推翻。

| 页面（鸿蒙） | 处理 | 采用 | 要点 / 冲突项 | 证据 |
|---|---|---|---|---|
| 首页 `HomePage` | 随壳层 | Figma = 鸿蒙 | 分段栏限宽 220 居中（Android 通栏，留待本批定）；卡片白卡族一致 | 三端并排 |
| 瞬间详情 `MomentDetailPage` | 随壳层 | Figma = 鸿蒙 | 已同构 | 初判（Android 缺页） |
| 他人主页 `ProfilePage` 他人分支 + `ExternalProfileView` | 随壳层 | Figma = 鸿蒙 | 关注 / 私信改等宽；不显示内部 user id | 三端并排 |
| 个人中心 `ProfilePage` | 随壳层 | Android | 标题 + 铃铛（Figma 已反向同步）；资料卡无封面带 | 三端并排 |
| 消息列表 `MessagePage` | 随壳层 | Figma | 保留列表岛（既有决定，不来回改） | 初判（鸿蒙缺页） |
| 私聊 / 群聊 `ChatPage` + `chat/components/*` | 随壳层 | Android | 页头与输入条跟 Android | 初判 |
| 附近枢纽 `NearbyPage` | 重写 | Android | 交互与三段分区跟 Android，统计卡 / 分区容器取卡片 token | 三端并排 |
| 附近的人 `NearbyUsersListPage` + `UserCard` | 重写 | Android | Figma 画板滞后（仍带搜索 / 地图入口与底栏），先反向同步 | 三端并排 |
| 附近群组 `NearbyGroupsListPage` + `GroupCard` | 重写 | Android | 同上 | 初判（鸿蒙缺页） |
| 附近瞬间 `MomentsFeedPage` | 重写 | Android 结构 + Figma 紧凑媒体卡 | Android `NearbyMomentCard` 是「图在上 + 作者行在下」；卡片取 Figma 87:3995 / Web `MomentCard`（封面铺满 8:9，正文与作者行压底部遮罩），交互与三态跟 Android | 改前/改后 + Figma 87:3995 |
| 搜索 `SearchPage` + `SearchRows` | 重写 | Android | 发现态 / 结果态 / 空态跟 Android | 三端并排 |
| 我的瞬间 `MomentPage` | 重写 | Android + Figma 4:5 封面砖 | 两列 4:5 封面砖跟 Android `MomentGridTile` 与 Figma 87:3257（软删占位）；Android 外的「喜欢」档是鸿蒙既有能力，保留 | 改前/改后 + Figma 87:3257 |
| 我的群组 `GroupPage` | 重写 | Android | — | 初判（鸿蒙缺页） |
| 群详情 `GroupDetailPage` + 群组 sheets | 重写 | Android | — | 初判 |
| 关系 `RelationshipHubPage` | 重写 | Android | 四 tab 计数 + 下划线选中 | 初判 |
| 我的举报 `MyReportsPage` | 重写 | Android | 筛选 + 状态徽章 | 初判 |
| 我的分享 `MySharesPage` | 重写 | Android | — | 初判 |
| 设置及账号 / 隐私 / 安全 / 高级子页 | 重写 | Android | Android 8 个分区（Figma 只画 4 个），先反向同步 | 三端并排 |
| 通知中心 `NotificationCenter` | 重写 | Android | 补「全部已读」与搜索；未读浅蓝卡与分组容器可取 Figma | 三端并排 |
| 登录 / 注册 `LoginPage` | 重写 | Android | 分段三态（登录 / 注册 / 访客）与门禁 | 初判 |
| 编辑资料 `ProfileEditPage` | 重写 | Android（表单结构） | 注销卡保留 Figma 内联卡；Android 确认弹窗为平台差异 | 三端并排 |
| 发布 `CreateMomentPage` | 重写 | Android（无画板） | 底栏中央「+」推入整页（Android 是第 5 个 Tab 根页，鸿蒙为整页 + 返回）；草稿并入页面后删除 `CreateMomentSheet` | 改前/改后 |
| 建群 `CreateGroupPage` | 重写 | Android（无画板） | — | 初判（无 Figma 画板） |
| 图片预览 `PhotoPreviewPage` | 重写 | Android（无画板） | 右上关闭钮 + 多图底部页码胶囊；缩放 1–5 倍、放大后拖拽、双击 1↔2 倍、放大时禁止翻页 | 改前/改后 |
| 地图选点 `LocationPickerPage` | 保留 | 鸿蒙原生 | 原生 MapKit 优于 Android 示意底图，只对齐外观框架 | 初判 |
| 公告 `AnnouncementsPage`、订阅 `SubscriptionsPage`、管理后台概览 `AdminOverviewPage`、分享中转 `ShareResolutionPage`、调试面板、账号管理 | 保留 | — | 鸿蒙独有或工具页，只随原语更新 | — |

## 第一批

- 根门禁：无 session 只渲染 LoginPage（Android 同构），不再允许未登录直接进入 Tab。

## 首页最新对比 · 33:38424

Figma 最新首页与 Android HomeScreen 对比：

| 项 | Figma | Android | 采用 |
|---|---|---|---|
| 顶栏图标 | ghost 无圆底 | 浅底圆钮 | Figma（用户已确认去圆底） |
| 分段栏 | 居中 220 | 通栏 | Figma/Web |
| 卡片 | 白卡：作者行→方图→正文→标签/位置→动作 | 图片/信息卡 | Figma |
| 状态机 | 静态稿 | 加载/错误/空态/分页完整 | Android |
| 底栏 | 悬浮 Dock | 悬浮 Dock | 一致 |

实现：`MomentFeedCard` 新增 `feedCard` 变体，首页由 `overlay` 切换为 `feedCard`；作者行只保留昵称，地点移到底部元信息行。

## 附近枢纽 · 87:4409

Figma/Android/鸿蒙当前结构已同构：标题+定位胶囊+搜索/地图、实时统计卡、附近的人、附近瞬间、附近群组。

差异与取舍：

- 统计卡：Figma 无分隔线，Android 头部与统计之间有 SoftDivider、无竖线；采用 Android——水平分隔线分组更清楚，避免三列竖线切碎卡片。
- 在线数字：Android 用 online 色；采用绿色，和实时雷达语义一致。
- 其余卡片容器、关注按钮、分区头沿用 Figma/现有实现。

## 个人中心 · 87:3393

Android MeMetrics 与 Figma 个人中心均无统计分隔线；鸿蒙资料卡此前有「顶部发丝线 + 两列竖线」，把 0/0/0 切碎。

- 删除 ProfileIdentityCard / ProfileGuestView 的统计顶部线与列间竖线；
- ExternalProfileView 同步删除竖分隔；
- 三列统计改为 SpaceEvenly 对齐 Android。

## 旧 UI 清理 · 第一批

- 删除 `ProfileMomentGallery.ets`：个人页旧九宫格画廊，已被 ProfileMobile 的最近瞬间图墙取代，全仓无引用。
- 删除 `ProfileContentAtoms` 中 `CompactStatItem` / `ProfileQuickAction` / `ProfileIntentCard`：旧个人页内容原子，全仓无引用；仅保留仍在用的 `ProfileMenuItem`。
- 仅删死代码，不改视觉与交互。

## 旧 UI 清理 · 第二批

- 删除 `SystemCard.MasonryCard`：旧小红书风瀑布流卡，已被 MomentFeedCard 的 feedCard/overlay 双列实现取代，全仓无引用。
- 仅删死代码，不改视觉与交互。

## 旧 UI 清理 · 第三批

- 删除 `MomentFeedCard.buildPostCard` 及其 `postCard` 分支：旧图在上/作者行在下的卡片，全仓无调用方（首页已切 feedCard，附近/搜索用 overlay）。
- 仅删死代码，不改视觉与交互。

## 个人中心资料卡封面带 · 87:3393 / Android MeProfileCard

鸿蒙资料卡顶部有一条 92 高的空渐变「封面带」+ 头像压边环，是 web IdentityHero 的叙事封面母题；Android `MeProfileCard` 与 Figma `87:3393` 都没有——卡内 padding lg 后直接是头像行（Android 64 / Figma 72，垂直居中）。

采用 Android/Figma：删除封面带与头像环/压边，头像行垂直居中，简介限 3 行。登录卡与游客卡同步。
## 瞬间卡族 · 33:38424 / 87:3995 / 87:3257 / 87:4718

Figma 与 Android 的瞬间卡按信息结构分三族，鸿蒙按用途分别同构；三族的取数口径都是「Figma 画板节点 + 对应端代码 + 端上实测」：

| 族 | 信息结构 | Figma | Android | 鸿蒙落点 | 用在哪 |
|---|---|---|---|---|---|
| 白卡 `feedCard` | 作者行 → 方图 → 正文 → 元信息 → 动作 | 33:38424 首页、87:4718 搜索热门动态（通栏 2.2:1 图） | HomeScreen（同构） | `MomentFeedCard` | 首页、附近枢纽预览、搜索热门动态 |
| 紧凑媒体卡 | 封面铺满 8:9；无封面退文字卡（引号 + 正文）；正文与作者行压底部遮罩；标签 / 日期胶囊浮角 | 87:3995 | `NearbyMomentCard`（旧「图在上 + 作者行在下」，未跟进） | `MomentWallCard` | 附近瞬间 |
| 封面砖 | 4:5 封面铺满、圆角 20；无图 4 行正文；软删占位；私密徽章 | 87:3257（画板只有软删占位砖） | MeMomentsScreen `MomentGridTile` | `MomentGridTile` | 我的瞬间 |

取舍：紧凑媒体卡与封面砖的卡片视觉取 Figma（同一信息结构下层级更清楚：图上叠信息省掉整行作者托盘，4:5 砖比 1:1 多露出约 25% 画面）；三态、分页、下拉刷新、筛选与入口跟 Android。标签与日期胶囊跟 Web `MomentCard`：有封面用深色玻璃胶囊（`MEDIA_SCRIM_STRONG` 底 + 白字），文字卡用浅色描边胶囊；计数为 0 时显示数字 0（与 Web `ImageCardActions`、Android 首页信息流同口径；早期「赞 / 评论」占位文案口径已废弃）。

`MomentFeedCard` 只有 `feedCard` 一种布局；`MomentWallCard`、`MomentGridTile` 是各自族的唯一实现，均以 `@Reusable` 供瀑布流复用。紧凑媒体卡与我的瞬间都在 WaterFlow 里使用，单卡宽由页面按实测墙宽均分后显式下发（`MomentWallCard.cardWidth`），不依赖 FlowItem 子节点的百分比宽度。

## 内容链 · 发布 / 我的瞬间 / 附近瞬间 / 图片预览

走查设备：模拟器 Mate X7 折叠态外屏（软件 7.0.0.106，API 26，1080×2444，`127.0.0.1:5555`），走查账号 `qa@hotspot.local`；改前包 = `main` 构建，改后包 = 本批构建，同账号同数据同深/浅主题。

| 页 | 采用端 | 与 Android 的有意差异 | 关键实现 |
|---|---|---|---|
| 发布 `CreateMomentPage` | Android `PublishScreen`（无画板） | 鸿蒙整页推入带返回（Android 为第 5 个 Tab 根页、发布后留在页内）；编辑态只读图片条保留 | 页头「发布 / 分享此刻」→ 输入（最小 150）+ 计数 → 「图片 N/9」84 瓦片（圆角 12、右上 20 删除钮）→「此刻氛围 N/10」换行胶囊 → 「谁可以看到」分段控件 → 位置卡（点击地图选点）→ 底部通栏主按钮；草稿 `MomentDraftStore` 进入回填 / 写透 / 发布成功清空 |
| 我的瞬间 `MomentPage` | Android `MeMomentsScreen` + Figma 87:3257 封面砖 | 保留鸿蒙已有的「喜欢」档（Android 只有发布 / 收藏）；保留下拉刷新；空态动作发布档为「发布瞬间」 | 页头返回 + 胶囊筛选（发布 N / 喜欢 N / 收藏 N）+ 日历图标「共 N 则记录」→ 两列 4:5 砖 → 跨列页脚（加载更多 / 失败重试 / 没有更多了）；切档回顶；私密徽章与 Android 同为 NEUTRAL（`subtle` 底 + 次要色字） |
| 附近瞬间 `MomentsFeedPage` | Android 结构 + Figma 87:3995 紧凑媒体卡 | 定位胶囊与标题同行（Figma 的页头行内槽；Android 页头没有该槽，落到下一行）；保留下拉刷新与回顶钮；未登录空态动作「发布第一条瞬间」 | 二级页带返回、无底栏；筛选胶囊固定不随流滚动（全部 + 热门标签，选中 accent 实底）；两列紧凑媒体卡 WaterFlow → 跨列页脚 |
| 图片预览 `PhotoPreviewPage` | Android `FullscreenImageViewer`（无画板） | 保留单击退出（业内惯例） | 纯黑底；右上关闭钮 44 热区（内容区已避开状态栏，只再内缩 8）；多图底部居中「N / M」半透明胶囊；双指 1–5 倍、放大后拖拽与边界回弹、双击 1↔2 倍、放大时禁止翻页 |

端上修复的缺陷（本批范围内）：分页状态条移入 WaterFlow 跨列页脚（此前固定在滚动视口外，列表未到底就显示「没有更多了」）；`NearbyImageCard` 图片失败时补发 `onMediaStateChange(false)`（否则白字留在浅色兜底上不可读）；图片预览关闭钮改为顶对齐并去掉重复的状态栏内缩（此前落在屏幕右侧中部）；瀑布流卡宽显式下发（FlowItem 子节点的 `width('100%')` 以整条瀑布流为基准，左右两列压叠；`main` 上两页同样存在，本批一并修）。

## 发布页文案 · Android PublishScreen

Android 发布页 PageHeader 为「发布 / 分享此刻」，正文占位「分享此刻的想法…」；鸿蒙此前为「发布瞬间」且占位是长句。

- 标题改「发布」，副标题「分享此刻」；
- 占位改「分享此刻的想法…」；
- 编辑态仍保留「编辑瞬间」。
