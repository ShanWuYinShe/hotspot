# 鸿蒙重构：Android 与 Figma 逐页取舍

结论：**不以“某端全盘照抄”作为唯一答案**。Android 提供完整信息架构、交互与状态；Figma 提供更干净的视觉层级。逐页对比后，壳层与状态逻辑跟 Android，内容页视觉优先 Figma；冲突必须记录理由。

| 页面 | Android | Figma | 采用 | 理由 |
|---|---|---|---|---|
| 登录门禁 | 无 session 只渲染 LoginScreen | 登录画板 | Android | 阻断未登录直达内页，避免游客版半成品页面 |
| 通知中心 | 搜索 + 分类 + 新消息/已读分组，单行列表 | 87:4613，同结构 + 未读浅蓝卡 + 分组软岛 | Figma | 信息结构等价，Figma 层级更清楚；保留 Android 的加载/错误/分页状态 |
| 首页 | 2 列瀑布流 + 分段 + FAB | 33:38424，同结构、视觉 token 更完整 | Figma | 布局同构，Figma 的留白/卡片层级更好 |
| 附近 | 人/群/瞬间入口 + 统计 | 87:4409，分区与卡片更完整 | Figma | Android 功能入口无缺口，视觉采用 Figma |
| 我的 | 标题 + 通知 + 资料卡 + 统计/操作 | 87:3393，资料卡与操作层级更清晰 | Figma | 资料卡容器、标题层级以 Figma 为准 |
| 编辑资料 | 设置页内弹窗删除账号 | 87:3128，内联注销卡 | Figma | 注销按钮与说明同卡，避免“按钮出框”；Android 弹窗保留为平台差异 |
| 详情/聊天/设置 | 状态与路由完整 | 画板覆盖不完全 | Android | 有真实交互与错误态，不照抄静态稿 |

## 执行规则

1. 导航、登录门禁、API 状态、错误/空态、权限与系统交互以 Android 为准；
2. 同一信息结构下的间距、圆角、层级、卡片容器以 Figma 为准；
3. Figma 缺少交互态时回退 Android，不凭空发明；
4. 每页 PR 写明采用端与冲突项，不静默混搭。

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

未完成：新 HAP 已构建，设备锁屏，白卡端上截图待解锁验收。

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
## 瞬间卡片统一 · 33:38424 / 87:3995 / 87:3257 / 87:4718

Figma 最新稿里所有瞬间卡都是同一族「白卡：作者行 → 图 → 正文 → 元信息 → 动作」：首页双列方图、附近瞬间双列、我的瞬间双列、搜索热门动态通栏（2.2:1 图）。Android 的 `NearbyMomentCard` 仍是旧「图在上 + 作者行在下」。

取舍：卡片视觉按 Figma（与已合并的首页 feedCard 一致），状态/分页/下拉刷新保留 Android 行为。

- 附近枢纽预览、我的瞬间、附近瞬间列表、搜索热门动态全部切到 `MomentFeedCard.feedCard`；
- 附近瞬间列表由「List 行切分 + 固定比例墙卡」改为 WaterFlow 真瀑布流承载变高卡；
- 新增 `feedImageAspectRatio`（双列默认 1:1，搜索通栏 2.2）；
- 删除旧实现：`MomentWallCard`、overlay 变体（`buildOverlayCard` / `buildOverlayTop` / `buildOverlayBottom` / `buildDenseTextCard` 及其 helper）、`dense` / `overlayAspectRatio` props、`MediaOverlayBadge`。

`MomentFeedCard` 的 default 变体（`cardContent` 等 7 个 builder 及 7 个 props）与仅它引用的 `IntelligentLocationCard` 已无调用方，一并删除；组件收敛为单一 `feedCard` 布局，`variant` prop 移除。
## 发布页文案 · Android PublishScreen

Android 发布页 PageHeader 为「发布 / 分享此刻」，正文占位「分享此刻的想法…」；鸿蒙此前为「发布瞬间」且占位是长句。

- 标题改「发布」，副标题「分享此刻」；
- 占位改「分享此刻的想法…」；
- 编辑态仍保留「编辑瞬间」。
