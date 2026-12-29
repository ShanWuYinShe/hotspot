# 前端 UI 组件清单（原语目录与统一契约）

> 组件是壳，design token 是壳的大脑（`src/styles/theme/`）。本清单是前端 UI
> 组件的唯一目录：新增任何 UI 前先查这里；一个交互意图只允许一种反馈实现，
> 新需求通过扩展原语的 prop 表达，而不是新建近似组件。

## 原语目录

### 布局壳（每页恰好一次，页面不得自建）
| 原语 | 职责 |
|---|---|
| `layout/MainLayout` → desktop/tablet/mobile 三壳 | 设备分派、侧栏/底栏/顶栏 |
| `layout/page/RoutedContentViewport` | 三端唯一滚动 owner（`data-desktop-main`） |
| `layout/page/PageViewport` | 路由画布（`data-page-viewport`） |
| `layout/ambient/AmbientBackdrop` | 页面氛围画布（三主题世界层装饰，`z-index:-1`，由 PageViewport/认证页/错误页/启动占位统一挂载） |
| `layout/page/StandardPageLayout` / `SplitPageLayout` / `ContentColumn` | 页面骨架与内容栏档位 |
| `layout/page/PageHeader` | 唯一页面头部（sticky/内容内 `integrated`/搜索/ below 插槽） |

### 列表（行交互的唯一体系）
| 原语 | 职责 |
|---|---|
| `list/ListContainer` | 列表容器。`bordered` = 「开放页面内容软岛」——`bg-surface-island + shadow-xs + rounded-lg(20)`、无 1px 描边、`p-2`(8)、行背景透明、行间 `gap-y-0.5`(2)、hover 填充离岛边 8（不画行横线）；embedded（面板内集合）× `inset`（内缩圆角行）/ 默认（分隔线）不变。调用方不得再给 `bordered` 覆写 border/bg/radius |
| `list/ListItem` | **唯一行交互原语**。hover/选中填充、12px 圆角、键盘、aria、`tone: joined/card`、`surface: default/none`（放在自绘软岛卡内时传 `none` 让行背景透明，避免行自带 surface 盖出「大色块」）。行级卡片类禁止（eslint 强制）。列表容器内自动包 `role=listitem`（ListContainer 经 context 声明；ListEnd/InlineLoading 同机制），裸用不变。行点击由内部透明覆盖按钮（`[data-cover]`）承载，行内操作按钮自动抬升（z 序），根不持 button 语义（axe nested-interactive 清零） |
| 行包装组件 | `ChatListItem` / `home/ActivityRow` / `profile/UserCardRow`（用户/群组实体行；avatarShape 区分圆形/圆角方头像） / `forms/SettingRow`——只做内容编排，交互全部委托 ListItem |
| `messages/GroupChatBadge` | 群聊类型角标（群头像右下角 Users 图标；与私聊 `OnlineDot` 同位互斥）——会话列表与群聊头部的唯一实现，保证「群聊 / 私聊」在混合列表与聊天头部一眼可分 |

### 卡片（CSS 卡语言 + 一个内容卡原语）
| 原语 | 职责 |
|---|---|
| `data-display/MediaCard` | **通用图片/封面优先卡底座**（`GroupCard` / `MomentCard` / `HomeFeedItem` / `ProfileGroupTile` / `GroupCarousel`）：整卡 `object-cover` + 遮罩覆盖层，`horizontal` 变体为左侧 40% 图 + 右侧信息面板；根节点 `isolate` + `use:cardPress`；**卡面契约**：`rounded-lg bg-surface-island shadow-xs ring-1 ring-border-strong`。**唯一来源 `components/data-display/MediaCard.svelte`**，禁止再建第二份。**无图 moment 契约**：业务卡（`MomentCard` / `HomeFeedItem`）改走「文字优先海报」——小引号 + 放大的正文居中排版，保持 3:4/4:5 卡位，读作文字卡而非缺图骨架；不叠加大面积半透明水印 |
| `data-display/NearbyImageCard` | 邻近场景图片优先内容卡（附近瞬间/附近的人/附近群组/首页轮播/群组详情）；根节点必须 `isolate` + `use:cardPress` |
| `data-display/ImageCardActions` | **图片卡覆盖操作行唯一实现**：点赞/评论/分享/收藏四类操作、计数弹跳、状态语义与 hover/press/focus 全站一致；`size="md"\|"sm"`（sm 用于手机 2 列窄卡） |
| `.media-badge` / `.media-badge--icon`（utilities） | **压图徽章唯一类**：深色遮罩底 + 反色字 + h-5 紧凑档（**禁止 backdrop-filter**，见 design-system §21.11）；分类/位置/距离/1-N/已关注/身份角标一律用本类，禁止手写组合 |
| `data-display/Badge` | **非压图徽章/标签唯一原语**：尺寸四档 `sm`=20px（`h-5 px-2 text-xxs`）/`md`=24px（`h-6 px-2.5 text-xs`）/`status`=20px 状态药丸（`h-5 px-2.5 text-xs`，11px Medium、水平垂直居中；举报状态与举报类型徽标专用，`/admin/reports` 类型=accent / 待处理=warning / 已确认=online / 已驳回=neutral）/`author`=28×16 评论作者微徽章（`h-4 px-1 rounded-[4px] text-xxs`，与昵称间距 6px；4px 圆角是微徽章物理形状细件的登记例外，禁止扩散到其它徽章）；`tone`=`neutral/accent/solid/danger/warning/online/outline`；数字未读用 `shared/UnreadBadge`（`variant="accent"\|"inverse"`）。`.badge` 类仅兼容保留，新代码禁止使用。**`style` 逃生口仅限地图 marker 调色板等动态语义色**（值必须是 design token 变量，禁止 hex/rgba；常规场景一律用 `tone`）。**状态药丸口径（C71）**：`size="status"` = 20 高 / 11px Medium / 横 10 / 胶囊（`h-5 px-2.5 text-xs`）；Figma 39 状态药丸（管理后台-举报 33 + 我的举报 3 + 我的分享 3）；Android `BadgeSize.STATUS` 用于我的举报状态与分享可用性 3 药丸；鸿蒙 MyReportsPage / MySharesPage 同口径；`sm`/`md`/`author` 档不变。**未读数字徽章口径（C73）**：`shared/UnreadBadge` = 20 高 / min-w 20 / 横 8 / 10px Semibold 600 / 胶囊 / leading-none / tabular-nums / 99+ 截断（`h-5 min-w-5 px-2 text-xxs font-semibold`）；Figma 117 屏 79 个未读数字徽章（20 高 / 10px 600）；Android `UnreadBadge`（`MessagesScreen`）；鸿蒙 `SystemBadge`（Dock/侧栏）与 `MessagePage` 会话行（10fp Semibold） |
| `use:cardPress`（lib/motion） | 卡片按压统一入口：卡本体/覆盖按钮按下 → 根节点 `data-pressed` → CSS 按 `--cst-card-tap-scale` 缩放；行内按钮按下不缩放整卡 |
| `card-hover`（utilities） | 可点击卡片唯一 hover 语言：投影抬升 + `--cst-hover-lift`（vibrant）/ 纸面微染+边框（forest）；按压档由 `[data-pressed]` 规则承载（`--cst-card-tap-scale`） |
| `card-raised` / `surface-hero` / `ListItem tone=card` | 静态卡片语言（白底 + 投影），禁止再发明第四种 |
| 单帖卡（瞬间详情） | 内容软岛（无描边 + `surface-island` + shadow-xs + 圆角 20）；媒体容器去 1px 描边、保留圆角/阴影/加载占位/focus-ring；统计与评论分隔发丝线保留 |
| Hero 封面（群详情/主页） | 去 1px 描边，保留圆角/阴影/加载占位（媒体 hero 例外，见 design-system §19.5） |
| 表格（admin） | 外壳去描边改软岛；**表头 bg-subtle + 行线 + 行 hover 保留**；行内按钮次级软填 / soft danger；390 横向滚动可及全部列；分页 ≤20 行不强制 sticky；空态/分页/筛选统一 |
| `image-hover-frame` | 相册小方格专用（照片墙缩略图），内容卡不得使用 |

### 按钮 / 输入 / 导航 / 弹层 / 反馈
| 原语 | 职责 |
|---|---|
| `ui/button` | 全部动作按钮的唯一壳（表单/CTA/弹层确认/详情动作区；`ui/FollowButton` 等复合钮经它派生）。**`variant="soft"`**：中性软填底（`bg-surface-subtle/60`）+ 无描边 + hover 全量，是「安静次级动作」的唯一形态（与派 C 同源，替代各页手写的软填/描边变体）。**`shape`**：`"rect"`（默认，派 A `rounded-md`）/`"pill"`（派 B/C，`rounded-full` + `text-xs`）；调用方禁止再用 class 覆盖 `rounded-*`。**尺寸档（C68，对齐端上 SystemButton）**：`sm` 32（`h-8 px-3 text-sm`）/ `md` 42（`h-10.5 px-4 text-md`）/ `lg` 48（`h-12 px-5 text-md`），字号 sm 12 / md·lg 14 Medium、内距 12/16/20；派 B/C `pill` 的 `text-xs` 仍压过尺寸档字号（两派形状保留为登记平台差异，见 design-system §20.6）。**新增 `variant="danger-soft"`**：危险动作的安静档（style skill §19.4）——danger 软填底（`bg-danger-bg`）+ on-soft 危险字（`text-text-status-danger-on-soft`）+ hover 描边加深（`border-status-danger-border`），用于「注销账号 / 退出群聊」等破坏性但不做主 CTA 的动作；页面不得再用 `outline` + class 覆写模拟危险态 |
| `data-display/OnlineDot` | 头像在线状态点（唯一实现）。**档位（C77）**：固定三档 `sm` 8 / `md` 10 / `lg` 12（`sizeMap = { sm: 8, md: 10, lg: 12 }`），贴头像右下角（`absolute bottom-0 right-0`），身份卡用 `lg` + 内缩 4（`bottom-1 right-1`）；**禁止按头像尺寸自适应**（端上旧 `avatarSize*0.28` 已删，68px 资料头像曾得 19vp 圆点）。档位映射：会话页头 sm / 会话行·搜索行·群成员行 md / 附近的人卡·在线条 lg / 身份卡 lg+内缩 4；端上对应鸿蒙 `ONLINE_DOT_SM/MD/LG` + `onlineDotInset`；Figma 117 屏 25 个头像角标点只有 10 / 12 两档（由 `online-dot-geometry` 锁定） |
| `navigation/ActionIconButton` | 图标按钮（ghost/outline/overlay）。**未读徽标（C76）**：`badge > 0` 时在右上角悬挂 `shared/UnreadBadge`（20 高 / min-w 20 / 横 8 / 10px Semibold 600 / 99+ 截断）并锚定 `absolute -right-1 -top-1 z-1`（外扩 4）；对齐 Figma 页头 39 个铃铛徽标与 Android `HeaderIconButton`（`UnreadBadge` + `offset(4,-4)`）/ 鸿蒙 `HomePage`（`SystemBadge` + `.offset({ x: 4, y: -4 })`）；由 `action-icon-badge-anchor` 锁定 |
| `hover-btn` / `scale-btn`（utilities） | 行内文字/图标动作的 hover/tap CSS 语言 |
| `hit-slop` / `hit-slop-y`（utilities） | 紧凑控件的触控热区扩展（视觉尺寸不变）。`hit-slop` 四周各 6px，用于图标按钮等**孤立**控件；`hit-slop-y` 只扩纵向，用于**横向相邻**的紧凑控件（筛选胶囊、分段控制器）——前者的水平 6px 会与相邻项重叠，命中落到 DOM 靠后那颗。注意：两者都靠 `::before` 绝对定位，**会被祖先的 `overflow` 裁剪**，横滚容器需留出纵向 padding（TabBar 的 `py-1` 即为此） |
| `forms/SearchInput` / `forms/Input` / `forms/Toggle` / `forms/ImagePicker` / `forms/TagPill` | 输入类原语。**输入族**：两者共用 `.input-surface` 表面（单层 1px 边 + hover 边界加深 + focus accent 2px 单层视觉边界（1px 边界 + 1px 同色内缘，无外层柔光环）+ danger 单层错误边界 + disabled 弱化底，见 utilities.css）；`forms/SearchInput` = 搜索胶囊（rounded-full / 39px / text-md 14 / 图标 16 / 32px 清空钮 + hit-slop 44 命中 / `ariaLabel` 按页面语义 / 清空后回焦 / Esc 清空 / ⌘K 提示槽）；`forms/Input` = 表单 16 圆角（43px ≈ INPUT 42 / text-md / 默认 px-3 py-2.5（横向内距 12，C69 对齐端上 SystemInput）；`label`/`labelSnippet`、`prefix`、`clearable`、错误态三件套、`compact` 形态均保留）。契约对齐鸿蒙 `SystemInput`（表单）/`SearchInput`（搜索）；`forms/Toggle` = 50×28 轨道 + 22 滑块 + 边距 3px 对称（on 左 25 / off 左 3；`compact` 48×28 → on 23 / off 3；C70，对齐鸿蒙 `SystemToggle`） |
| `layout/page/DetailHeader` | 实体详情页专用页头（瞬间/群组/他人主页）。**顶部透明、与画布融合**，外层始终保持 `pointer-events-none bg-transparent`，绝对禁止通栏硬条与白带遮挡底层内容。**对齐与宽度契约**：初始态左侧返回胶囊与右侧操作按钮严格对齐正文 `ContentColumn` 的两侧边线（共享 `px-[var(--cst-page-gutter)]` 与页面宽度，严禁双层嵌套 padding 或写死窄宽度造成页头偏内悬浮）。**页面锚点岛（Page Island）跨端契约**：桌面端页头整体 `lg:h-0 lg:overflow-hidden`（不显示页内工具行），身份/行动由常驻灵动岛承担（作者头像 + 名字 + 地点·时间 + 行动区，`data-desktop-dynamic-island`）；移动/平板端首屏为左右分离的微毛玻璃悬浮胶囊，滚动超过 `scrollThreshold`（默认 48px × uiScale）后收敛为页内居中吸顶胶囊（`data-detail-header-island`）。 |
| `layout/page/PageHeader` | 页面页头（sticky，移动/平板显示）。**顶部透明（与画布融合、无白带）→ 滚动 >4px 加 glass**（`surface-page 78% + blur(16px) + 细底边 + elevation`，150ms，reduced 立即）；仅背景/边框/阴影变化，不改定位；`glass` prop 统一为该行为。**桌面端默认整条隐藏（`desktopVisible={false}` → `lg:hidden`）**：标题/副标题/`below` 筛选行由常驻灵动岛承担；隐藏时组件额外输出 `sr-only` h1（`hidden lg:block`，移动端 display:none 不重复）保证唯一可访问一级标题；移动/平板端：**有返回钮的子页标题让位**（常规 iOS 返回位，登记例外），**顶层页不占位、标题与正文同轴**（轴漂移实测以 390 为准）；展开面板 footer 统一由 `IslandCapsule` 渲染，页面片段不自带。`/messages` 左栏是唯一传 `desktopVisible` 的登记例外。**`variant="floating"`（通用沉浸页原语）**：整行玻璃工具条（返回 + 可见标题 + 更多同一面板：`rounded-md` + 细边 + `bg-surface-primary/85` + `backdrop-blur-md` + `shadow-raised-sm`，吸顶）；保留给需要悬浮 chrome 的沉浸页。**瞬间详情页使用 `DetailHeader`**，不使用本 `floating` 变体，也不使用「不吸顶极简工具行」（见「详情页契约」）。**`variant="integrated"`（hub/列表页「内容内页头」）**：桌面/平板无背景/边框/吸顶、整段随内容滚走；移动端（<600px）例外吸顶（画布 85% + blur，保证筛选入口不随内容滚走）；标题（紧凑 `text-lg sm:text-xl`，不再随 titleSize 变页面大标题）+ 副标题/计数 + trailing 工具同一行，below 筛选/操作 `mt-2.5` 紧随，正文 `pt-4` 开始。适用：/nearby/people、/nearby/groups、/nearby/moments、/me/relationships、/me/reports、/notify；这些页面**禁止在正文重复页面标题/再放一条分区头**。**/nearby 枢纽页是登记例外**：使用默认 sticky 变体（顶部保留常驻搜索/地图工具；桌面端整条隐藏，地图入口由左侧栏 `LocationCard` 常驻承担，不重复进岛）。搜索页桌面端不渲染页头，输入框/筛选中枢由灵动岛 `center` 承担；移动端 integrated 吸顶保住输入入口。设置/表单页、聊天分栏、品牌首页不属于同类，保持各自形态。**页面锚点岛注册 API（仅桌面端）**：`island`（默认 true；`floating` 变体不注册）/`islandMeta`（岛上第二行，缺省用 subtitle）/`islandTrailing`（岛上右侧行动区，≤2 控件）/`islandExpanded`（展开中枢内容，未传且有 `below` 时自动映射）/`islandIcon`（左侧语义图标）。上下文由 `stores/header-island.svelte.ts` 注册，岛默认常驻（无滚动交接动画），形态与展开契约见 design-system §22。默认变体全站统一 `titleSize = 'xl'`(20)（三端一致），不得逐页自选、不得再传 `2xl`(24)。 |
| `layout/page/IslandCapsule` + `layout/page/PageIsland` | 桌面端顶栏「页面锚点岛」唯一形态实现：`IslandCapsule` 承载常驻 34px 胶囊外壳 / 展开中枢（宽度 min/max 插值 + 高度 slide + 圆角 20→24px，220ms）/ 统一 hover·focus 表面呼吸 / 最右侧 18px 阅读进度圆环（`stroke-dashoffset` 每帧直写、无 CSS 过渡）/ `Esc`·点外收起；`PageIsland` 只组合内容（返回（注册 onBack 才有）/ 作者头像 / 标题 + meta / `center` / ≤2 行动 / 默认展开面板（页面控制或作者名片））；展开面板 footer（`Esc` 收起 / `平滑回顶`）由本组件统一渲染，页面片段不自带；回顶仅在页面可滚动时出现（短页只留 Esc），回顶按钮带 44px 命中扩展。首页 `HomeDesktop`、搜索页 `search/+page.svelte` 直接注册 store（复用同一形态）。点击标题/身份回锚点/作者主页；`role="group"` + `aria-label`；`data-desktop-dynamic-island` 为稳定测试钩子。岛常驻显示（与滚动无关），移动/平板不渲染；顶栏定位按**视口居中**（实测两侧宽度补偿，空间不足按可用区夹取，展开态不压左右控件）。 |
| `navigation/BackToTop` | 回顶浮动圆钮：滚动 > 1.5×视口高出现（44px，移动 bottom-24 / 桌面 bottom-6，避开底栏与浮层），点击平滑回顶（reduced 直接跳）、回顶后 200ms 内隐藏；`aria-label="回到顶部"`；fixed 不占流 |
| `lib/route-announcer` | SPA 导航播报：`#route-announcer`（sr-only `aria-live=polite`/atomic）播报新页 h1 标题；首屏不播、1.5s 去重；焦点落 `main#main-content`（tabindex=-1、preventScroll），不叠加 h1 聚焦 |
| `list/InfiniteSentinel` | **内容型列表「滚到底自动续载」唯一实现**：列表尾部渲染 1px 隐形哨兵（`aria-hidden`），进入视口（rootMargin 320px 预载）且空闲（`hasMore && !loading && !error`）时调用 `onLoadMore`；**自动补屏**——加载完成后哨兵仍在视口内（首屏不足一屏）自动继续拉下一页，直到填满或到底；两次触发至少间隔 300ms 防紧循环，同段可见期最多 30 页兜底；错误态停止自动重试，交由页面 `LoadError` 手动重试；到底由页面渲染 `ListEnd`。**内容列表（feed/评论/通知/成员/举报/附近三列表）一律用它，不再放手动「加载更多」按钮**；显式分页场景（管理后台六模块/统计）才用 `LoadMoreButton`。 |
| `navigation/TabBar` | 分类/过滤胶囊（唯一 Tab 原语；底栏走 `layout/mobile/NavTab`）。三个变体：`pills`（筛选/分类，可横滚）、`segmented`（二选一/系统级分段，等宽轨道）、`underline`（页级两态切换：全宽等分、无轨道、激活项 + 2px accent 下划线）。**选中态不得只靠颜色**（色弱/色盲用户不可辨）：`segmented` 选中 = accent 实底 + ✓ 图标 + `font-semibold`；`pills` 选中 = accent-soft 淡底 + accent 字 + `font-semibold`（实底留给主操作/分段控制器）；`underline` 选中 = `font-semibold` + 下划线形状线索；验收须过灰度截图（`filter:grayscale(1)`）。计数徽标不得叠 `opacity-emphasis` 折半（10px 小字会跌破 4.5:1）。`disabled` 整体禁用并置灰；**移动端触控高度**：按钮 `py-3`（视觉 41px）+ 滚动根 `py-1` + `.hit-slop-y` → 有效 ≈49px，桌面 `lg:py-1.5` 保持紧凑。**segmented 几何（C74）**：轨道 34 高 / 选中块填满轨道高 / 选项间距 4（`gap-1` ↔ Figma 7 屏 gap 4 ↔ Android `Arrangement.spacedBy(Spacing.xs)` ↔ 鸿蒙 `SPACING.XS`）/ ✓ 14×14（`size-3.5` ↔ `Dimens.icon2xs` ↔ `ICON_SIZE_2XS`）/ 文字与 ✓ 间距 4（鸿蒙 segmented Row `SPACING.XS`）；字号 sm 11 / md 12 与端上 12 登记差异。**筛选 tab 计数胶囊（C75）**：`text` 变体计数胶囊 = 24×16（min-w 24 / h 16）/ 横 8 / 10px Regular 400 / 行高 16 / 胶囊 / accent 实底 + on-accent 字 / 与标签间距 4（`inline-flex h-4 min-w-6 items-center justify-center rounded-full bg-accent-default px-2 text-[10px] leading-4 font-normal text-text-on-accent` ↔ Figma 通知中心 6 个 BadgeBg 23.5×16 ↔ Android `NotifyScreen` height 16 + minWidth 24 + 横 8 + 10sp Normal ↔ 鸿蒙 `TabsPillGroup` text h16 + minWidth 24 + 横 8 + 10fp Regular + Row gap 4）；pills/underline/segmented 间距不变 |
| `overlays/SheetShell`、`ui/dialog`、`ui/popover`、`ui/dropdown-menu` | 弹层体系。`Dialog.Content` 提供 `floating`（浮层卡片式底部 sheet：inset-x-4/bottom-4/max-w-md/rounded-xl/shadow-modal 唯一实现）；调用方只传内距 `p-4|p-5`，不得再自拼定位/圆角/阴影；标准 bottom sheet 仍为 `rounded-t-sheet`(28) 贴底全宽 |
| `overlays/MenuPanel` | 弹出菜单面板唯一实现（标题 + 选项行 + 可选底部动作；容器走 `ui/popover` Content）。已有：地图源菜单、地图筛选菜单。新菜单只传数据，不复制行结构 |
| `data-display/EmptyState` / `InlineLoading` / `LoadError` / `ListEnd`、`overlays/ToastViewport`、`shared/ConnectionBanner` | 状态反馈。Toast 可带**一个**可选行动入口（`showToast(message, kind, { label, onAction })`，如分享成功后「管理分享」），点按即执行并关闭 toast；禁止在一张 toast 里堆多个按钮。`EmptyState` 可选 `spotlight`：超大空态的信标装饰层（光晕 + 双环 + 四向星点，纯 token、无动画、`aria-hidden`）；小面板空态不得开启。`LoadError` 为独立失败态（C64）：64 r20 `bg-danger-bg` 砖 + 32 `TriangleAlert` `text-text-status-danger-on-soft` 1.5（淡底 on-soft 档）+ 标题「加载失败」12 medium + 12 描述 + `secondary sm` 重试（仅 `onRetry` 时显示），禁止回退 `EmptyState` bare。`ListEnd` 收尾提示（C65）：11px/15 行高 Regular `text-text-secondary` 居中 + 上下留白 16（Web `py-4 text-xs` 总高 47，禁止旧 `py-6`；Figma `List End` 240×47 + 17 屏节点；Android/鸿蒙已 canonical）。`InlineLoading` 分页行内档（C66）：`inline` 横向 16 环 + 11 文案 + gap 8 + 上下 16（总高 48，`flex-row items-center justify-center gap-2 py-4` + `spinner size-4` + `text-xs text-text-secondary`）；仅 4 处分页调用启用。默认页面级档（C67）：24 环（`spinner size-6`）+ 11 文案（`text-xs`）+ gap 12 + `py-20`（Web 平台呼吸；Android `LoadingState` / 鸿蒙 `SystemLoadingView` 为 24 环 + 11 文 + gap 12 + 上下 32）；`compact` 弹层档（20 环 + `py-6`，1 处）保留 |
| `data-display/Skeleton` / `SkeletonList` / `SkeletonFeed` | 列表/信息流**首屏骨架屏**。`Skeleton` 基础占位块（`aria-hidden`）；`SkeletonList` 行式（前导圆 36/40/44/48 + 两行文本条，`role=status + aria-busy`，ListContainer 内自动补 listitem）；`SkeletonFeed` 卡式（同步整卡图片卡：图片块 + 底部文本条，与真实卡同比例/同文字位置，保证零位移；另有 `card`/`portrait` 形态）。几何对齐鸿蒙 `Skeleton`/`SkeletonShimmer`，动效 `--cst-motion-skeleton`(1500ms)，reduced-motion 停用。**列表骨架几何口径（C72）**：条间距 8（`gap-2`）、主条 14·55% + 次条 11·35%、圆角 12、前导圆 36/40/44/48 默认 40；鸿蒙 `ListSkeleton` 已对齐（条间距 4→8 / 次条 34%→35%） |
| `shared/Avatar` | 头像（尺寸/形状/状态点/环）。图片经 `lib/images.ts` avatar 档、渐显；**占位层始终渲染**（有 name 首字母 / 无 name UserRound，`aria-hidden`）+ 图片 absolute 覆盖渐显、失败保留占位不闪烁；占位字用 text-primary（accent-bg 上 3 主题×亮暗 ≥4.5） |
| `.media-placeholder`（utilities） | **媒体占位统一底层**：主题 accent 渐变/图标占位，图片渐显覆盖、失败保留；用于群封面/通知·搜索·rail·主页瞬间缩略图/详情封面与九宫格/群 hero；有 Skeleton 的列表不叠加（design-system §21.13 第 6 条） |
| `lib/search-url.ts` | **搜索 URL 状态契约**：`?query=&tab=&tag=` 解析/序列化；`people/posts` 为内部 Tab（兼容 `users/moments` 别名）、非法 tab→all、空 query 清空全部参数；replaceState 同步（不增历史）、popstate 恢复。路由契约见 `hotspot-frontend-routing` skill |
| `lib/images.ts` | **图片管线唯一入口**：`optimizedImageUrl`（仅 unsplash 追加/覆盖 `auto=format&fit=crop&q&w`，其他域名原样）、6 档预设（avatar/thumb/card/cover/hero/full）、`presetSrcSet`、`avatarImageWidths`、`fadeImage` 渐显 action；规范见 design-system §17 / §20.4 |
| `lib/motion.ts` | **动效唯一入口**：`MOTION`（enter 180 / exit 150 / pop 220）、`prefersReducedMotion()`、`motionDuration()`、`pop` action、`playPageEnter()`、`toastExit`；CSS `cst-page-enter` / `cst-state-pop` / `cst-comment-enter`；规范见 design-system §10 |

> 四种列表状态各司其职，不得互相替代：空 `EmptyState` / 加载中 `InlineLoading` /
> 失败 `LoadError` / 已到底 `ListEnd`（文案「没有更多了」）。无限滚动列表
> 在内容耗尽时必须渲染 `ListEnd`——自动续载停止而无收尾提示，用户无法
> 区分「已到底」与「加载卡住」。

**骨架屏使用口径**：
- **首屏加载**高频列表/信息流 → 骨架屏（`SkeletonList` / `SkeletonFeed`），与真实内容同栅格、同列数、同卡片外壳，做到「骨架→内容零位移」；
- **分页加载更多** → 内容列表用 `InfiniteSentinel` 自动续载（可见加载暗示用 `InlineLoading`，不换骨架：契约语义是「更多」而非「首屏」）；只有管理后台等显式分页场景用 `LoadMoreButton`；
- **短促/异构内容**（表单、设置、详情区块、admin 表格、聊天首屏）→ 保留 spinner（骨架行高与气泡差异会造成滚动跳动，收益低于维护成本）；
- 语义：外层 `role=status` + `aria-busy=true` + `aria-label`（「加载动态中…」等）；占位块 `aria-hidden`，不进读屏/焦点；reduced-motion 下保留骨架形、停止脉冲。

### 按钮语言两派契约

动作按钮只有两种被允许的形态，**按场景分派、同页同场景不得混用**；两种形态都必须
经由 `ui/button` 原语（含其派生 `ui/FollowButton`），禁止绕过原语手写描边/实底钮：

| 派别 | 形态 | 适用场景 | 例 |
|---|---|---|---|
| A 页面级动作（默认） | `shape="rect"`（`rounded-md` 16px）+ 字号 sm 12 / md·lg 14（`text-sm` / `text-md`），高度档 sm 32 / md 42 / lg 48（`h-8 / h-10.5 / h-12`），内距 12 / 16 / 20（C68 对齐端上 SystemButton 尺寸档） | 表单提交、弹层确认、详情页动作区、移动端动作条、错误页动作 | 登录/保存/举报提交/屏蔽/加入群组/私信动作条 |
| B 行内关系 chip | `shape="pill"`（`rounded-full` + `text-xs`），`px-3.5 py-1.5`（行内）/ `px-4 py-2`（详情宽位） | 卡片/列表行内的关系与轻量动作（嵌在内容里的小动作） | 关注/加入/接受/拒绝/私聊入口 chip |
| C 安静动作 | `shape="pill"` + `bg-surface-subtle/60` 软填底、**无描边**、`text-text-primary`；hover → `bg-surface-subtle` 全量 | 设置/关系/通知等次级页面的行内或分组动作（不抢内容） | 编辑资料/设置、发消息、拒绝、已读、会话操作 |

- **尺寸档对齐端上 SystemButton（C68）**：`sm 32 / md 42 / lg 48`、文字 `12 / 14 / 14 Medium`、内距 `12 / 16 / 20`；派 B/C `pill` 保持 `rounded-full` + `text-xs`；Web 两派形状与 Figma/Android/鸿蒙的 SystemButton 胶囊为登记平台差异（不宣称四端按钮同形，见 design-system §20.6）。由第 25 条规则 `button-size-geometry` 锁定。
- **同级动作不得混用「描边胶囊」与「软填胶囊」**（同级动作视觉一致性要求）；内容单元功能边界（输入框、主题 swatch）不属动作按钮、保留。
- **圆角只由 `shape` 表达**：A 用默认 `rect`，B/C 用 `shape="pill"`；**调用方禁止再用 class 传 `rounded-*`**（`button-radius-override` 检查器拦截）。动作按钮禁 `rounded-sm`(12)/`rounded-lg`(20)/`rounded-xl`(24)；
  圆形图标钮走 `ActionIconButton`/`size-* rounded-full`。导航项、菜单行、Toast、
  图片格等非动作控件按各自组件语言，不套本契约。
- 卡片/面板**内嵌**的次级动作钮用 `flat` 去投影（投影语义归容器，见 `ui/button` 注释）。
- 链接跳转用 `<a>` 时沿用派 A 的原语类语言（如错误页「返回首页」），不自造第三种形态。

### 页头动作图标钮口径（跨端对齐）

页面头部右侧的纯图标动作（搜索/通知/地图等）按页头形态分派，**两端同一口径**
（前端 `ActionIconButton.variant` ↔ 鸿蒙 `SurfaceIconButton.kind`）：

| 页头形态 | 样式 | 前端 | 鸿蒙 |
|---|---|---|---|
| 品牌头（首页 logo + wordmark） | **ghost**（透明底、裸图标，36px） | `variant="ghost"` | `kind: 'neutral'` |
| 标准 PageHeader（内页） | **surface**（浅底圆钮 + hairline，36px） | 默认 `variant="surface"` | `kind: 'surface'`（`SystemPageHeader.IconAction` 已支持） |

- 同一页头内图标数量保持一致：web 移动端首页只有「搜索 + 通知」（地图入口在附近域页头）；
- 触控热区：web 36px 视觉 + `hit-slop` → 48px；鸿蒙 `SurfaceIconButton` 外扩 ≥44vp；
- 图片/封面上悬浮的返回/更多用 `overlay` 变体（媒体镀铬，平台适配，保留）。

### 图像内容卡形态

图像是卡片主体：**图片铺满整张卡 + 信息以遮罩形式覆盖在图上**
（完整 spec 见 `docs/design-system.md` §17）。同一视图只用一档：

| 形态 | 规格 | 使用场景 |
|---|---|---|
| 整卡图片 feed 卡 | `aspect-[4/5]` 图铺满 + 顶/底遮罩 + 覆盖信息（白字/白图标）；无 border，`rounded-lg`(20) | 首页信息流卡（`HomeFeedItem` card） |
| 整卡图片网格卡 | `aspect-[3/4]` 图铺满 + 覆盖信息 + 底部 footer 覆盖（白字） | 附近的人/群组/瞬间网格、我的瞬间/我的群组、群组精选卡 |
| 横向紧凑卡（例外） | 固定高 `h-32`，`horizontal` 图左 40% + 右侧信息托盘 | 我的群组手机列表等列表型场景（信息可读性优先，保留两段式） |

- 发现流 BSP 瓦片墙比例是布局算法产物（`minRatio 0.68 / maxRatio 1.48`，有意设计），
  不得据此另造卡片形态；BSP 图块同样走整卡图片 + 覆盖信息。
- 视觉/无障碍硬约束：遮罩 token（`--cst-surface-card-scrim-*`）、压图文字 ≥4.5:1 像素实测、
  徽章一律深色强遮罩 + 白字、无图 fallback 主题渐变 + 主题色文字、多图 1/N、
  操作热区 ≥44、点赞/收藏状态用形状+白描边不只色相（§17）。
- 首页双列人物卡壳由 `ListItem tone="card"` 唯一承担（如仍用列表形态），禁止外层再包手写卡；
  简单关系列表走 `ListContainer bordered` + 连接行，不逐行拆独立卡片。

### 视觉原语

| 原语 | 职责与契约 |
|---|---|
| `data-display/MetricRow` `variant="strip"` | **数字横幅唯一形态**（资料页/附近枢纽/群组详情/后台 KPI）：`flex divide-x divide-border-subtle` + 24px（`size="sm"` 20px）semibold `tabular-nums` 数字 + 12px 次级标签；`align="center"\|"start"`；可点项渲染为 button（focus-ring）。**禁止新增灰色药丸指标块**（`capsule` 仅保留既有调用） |
| `home/SectionHead`（全站共享） | **分区标题唯一实现**：icon（16，text-secondary）+ 标题 14 semibold + `count`（12 次级 tabular）+ 副标题 + 右侧 `action` 文字链；`variant="section"\|"rail"\|"eyebrow"`。页面/rail 不再手写「标题 + 查看全部」行 |
| `data-display/EmptyState` | 非 bare 图标砖 64px（`iconTone="neutral"\|"accent"`，accent = accent-soft 圆形软底，neutral = surface-subtle 20px 圆角砖；默认 32px Inbox 线框图标；非 bare 自定义 `icon` snippet 统一 32px `class="size-8"`（`strokeWidth={1.5}` 与默认 Inbox 对齐）；bare 紧凑空态图标统一 24px `class="size-6 text-text-secondary opacity-50"`（对齐鸿蒙 `ICON_SIZE_MD=24` / `OPACITY.MUTED=0.5`，仅图标规格对齐）；分别由 `empty-state-icon-size` / `empty-state-icon-tone` 门禁约束；C60 与 Figma/Android/鸿蒙对齐）；非 bare 纵向节奏：砖→标题 12 / 标题→描述 4 / 描述→extra 12 / 底部 action 16（C63；bare 保留 gap-3，由 `empty-state-spacing` 锁定）；标题 14 semibold、描述 12 次级；新增 `extra` snippet（价值点/建议 chips，位于描述与动作之间）；spotlight 契约不变；`pageCentered` 开启桌面端页面级空态整页水平居中（分栏/面板内空态禁用，见 design-system §21.7） |
| `data-display/LoadError` | **失败态独立实现（C64，对齐 ErrorState）**：不再复用 `EmptyState` bare；根 `py-20`（`class` 可透传覆盖如 `h-full`/`py-8`）+ 64px（`size-16`）20 圆角 `bg-danger-bg` 图标砖（保留 `shadow-raised-sm`）+ 32px 线框 `TriangleAlert`（`strokeWidth={1.5}`，`text-text-status-danger-on-soft`）+ 固定标题「加载失败」12 medium `text-primary`（`mt-3`）+ 描述 12 `text-secondary`（`mt-1 max-w-xs text-center leading-relaxed`）+ 重试按钮 `Button secondary sm` `mt-4 hit-slop`（仅 `onRetry` 传入时显示）；间距 12/4/16；由 `load-error-state` 规则锁定。平台范围：Android `ErrorState` 无标题（仅 message，图标 `textDangerOnSoft`），鸿蒙 `ErrorState` 标题可选（图标 `textStatusDangerOnSoft`），Web 固定标题；图标色三端统一 on-soft 档；只声明危险砖 + 警示图标 + 重试对齐，Figma `Error State` 240×226/次按钮 130×32 为本轮首次登记新规格（§21.7） |
| `data-display/ListEnd` | **分页到底收尾提示（C65，对齐 Android/Harmony）**：默认文案「没有更多了」；`<p class="py-4 text-center text-xs text-text-secondary">`（11px 辅助字号 / 行高≈14.67 / 次要色 / 上下留白 16，总高 47；禁止旧 `py-6` 上下 24）；列表容器内自动包 `role=listitem`，裸用不包裹；仅「内容耗尽」后渲染，不得替代空/加载/失败态；Figma `List End` 240×47 + 17 屏节点由 `list-end-bindings` 锁定，Web 由 `list-end-spacing` 锁定；Android `States.kt` ListEnd / 鸿蒙 `ListEnd.ets` 已 canonical 不改 |
| `data-display/InlineLoading` | **列表/内容区加载态（C66 分页行内档 + C67 页面级默认档）**：默认页面级 `flex-col gap-3 py-20` + 24px `spinner size-6` + 11px `text-text-secondary text-xs`（对齐 Android `LoadingState` / 鸿蒙 `SystemLoadingView` 的 24 环 + 11 文 + gap 12；`py-20` 为 Web 平台呼吸，端上 32 登记为平台差异）；`compact` 弹层档 `flex-col gap-2 py-6` + 20px `spinner size-5` + 11px 文案（share 解析 1 处）；**`inline` 分页档** `flex-row items-center justify-center gap-2 py-4` + 16px `spinner size-4` + 11px `text-text-secondary`（总高 48，对齐 Android `InlineLoading` / 鸿蒙 `LoadingMoreIndicator`；仅用于「加载更多… / 加载更早消息…」4 处，禁止 `py-*` 覆盖）；三档文案统一 11px；`role=status` + `aria-label={label}`；列表容器内自动包 `role=listitem`；分别由 `inline-loading-pagination` / `inline-loading-page` 规则锁定 |
| `auth/NeedsAuthNotice` | **访客引导面板**：spotlight + accent 图标砖 + 标题/描述 + `highlights`（≤3 条 icon+文案）+ 主 CTA（登录/注册）+ 次 CTA（先随便逛逛，默认回首页浏览；语义见「登录/访客引导契约」）；`/me`、`/messages`、`/notify`、me 子页访客态统一使用 |
| `profile/IdentityHero` | **资料页身份封面唯一实现**（/me、/users/[id]、ProfileMobile）：封面条（桌面 132 / 移动 92，主题渐变/封面图 + 遮罩）→ 头像（88/72，`-mt-11` 压封面 + `ring-4 ring-surface-page`）→ 昵称/handle/在线状态/简介/位置/标签 → `MetricRow strip` → `actions` snippet；桌面两栏（左身份 / 右指标+动作）、移动动作整行。**禁止页面再自写身份卡** |
| `profile/ProfileCompleteness` | 资料状态卡：<100% 分段点 + 可点补全入口；100% 隐藏进度条只留完成态。`variant="card"`（默认，标题在卡内）/ `"section"`（桌面双栏用，标题在卡外，与左列 SectionHead 同基线） |
| `profile/ProfileMomentTile` / `profile/ProfileGroupTile` | 我的瞬间/我的群组卡片：整卡图片 + `…` 管理菜单（编辑/删除/退出群组，桌面 `desktop-reveal`、移动常显；删除/退出走 ConfirmDialog + 本地移除） |
| `settings/SettingsControlRow` | 设置单列分组行：icon + 标题/描述 + 整行控件（主题/明暗/地图源 segmented 给整行宽度，杜绝文字截断） |
| `messages/ChatEmptyPanel`（routes 内私有） | 聊天空会话面板：引导 + 最近 3 条会话建议 + 「发起新会话」；小面板不开 spotlight |

> 新增页面优先组合上述原语；不一致的手写形态按模块逐步收敛。

### 卡片交互契约

| 层 | 强制契约 |
|---|---|
| 卡片根 | `card-hover isolate group relative overflow-hidden rounded-lg bg-surface-island shadow-xs ring-1 ring-border-strong` + `use:cardPress`；`isolate` **不可省**——否则内部 `z-20` 按钮会逃出卡片堆叠上下文，滚动到页内 sticky header 下方时压住标题栏（真实 bug）；hover 升投影时必须保留 ring（否则悬停描边消失） |
| 覆盖点击层 | 最后绘制 `absolute inset-0 z-10` 的真 `<button data-cover>`；行内控件经根上 `[&_button:not([data-cover])]:relative ...:z-20 [&_a]:relative [&_a]:z-20` 抬升；卡片根不持 button/aria-label |
| 操作行 | 一律 `ImageCardActions`：图标 size-4.5（sm 档 4）、间距 24（sm 12）、计数 text-sm tabular；点赞 = 危险红填充（压图白描边）、收藏 = accent 填充、评论/分享 = 中性；只在激活方向 pop；`aria-label/aria-pressed` 完备；点击 stopPropagation |
| 按压 | 只由 `use:cardPress` + `.card-hover[data-pressed="true"]` 驱动，缩放值走 `--cst-card-tap-scale`（vibrant 0.94 / forest·inkwash 0.97）；不允许再在组件内手写 transform/pointer 监听 |
| 压图徽章 | 一律 `.media-badge`（图标方角标加 `--icon`），禁止再手写 `bg-surface-overlay-strong`/`bg-surface-media-scrim-strong` 组合；非压图徽章统一 `data-display/Badge`（sm/md + tone），禁止手写 h-5/h-6 胶囊 |
| 作者区 | 有 `userId` 时头像/昵称均为可点按钮（hover：头像放大、昵称下划线；点击 stopPropagation → 主页）；无目标时保持纯文本 |
| **行内关注态** | 卡片作者行的「已关注/关注」必须是真实按钮（`ui/FollowButton size="chip"`，`aria-pressed` + `aria-label`「取消/关注 + 名字」），**禁止用不可点徽章**：徽章在 `pointer-events-none` 作者行里会穿透到整卡覆盖层，真实点击 = 打开详情（真实 bug）。chip 在作者行内必须显式 `pointer-events-auto` + `stopPropagation` + 乐观取关/关注 + toast；点击绝不触发卡片 onClick。默认只在已关注作者卡显示，取关后就地保留「关注」chip，未关注作者卡不新增常驻按钮（降噪） |
| 行内控件通用 | 所有行内可交互元素必须是 `button/a` 且 `pointer-events-auto`（作者行外层是 `pointer-events-none`）；非交互状态徽章保持纯展示并允许点击穿透（= 点卡片其他区域打开详情是预期） |
| hover 反馈 | 图片内容卡（`card-hover`）hover = **上浮 + 配图缩放**，**不叠整卡底色蒙板**（`.card-hover [data-cover]:hover::before { opacity: 0 }`，上浮 + 缩放已是双重反馈）；列表行（无抬升/缩放）保留 `[data-cover]` 伪元素底色 |
| **覆盖层穿透（统一契约）** | 图片卡 = 图片 + 覆盖 UI。**非交互覆盖层一律 `pointer-events-none`**（`NearbyImageCard` 的 `data-card-children`/`data-card-footer`、`HomeFeedItem` 的 `data-card-info`、全部徽章角标），点击穿透到 `[data-cover]` 打开卡片；**交互控件必须是真实 `button/a`**，由卡根 `[&_button:not([data-cover])]:pointer-events-auto [&_a]:pointer-events-auto` 统一恢复并抬到 cover(z-10) 之上（头像→主页、点赞/评论/分享/收藏→各自动作、关注 chip→只切换）。**新增卡/覆盖 UI 只需遵守这两条**，不要再逐处排查或给徽章加特殊 click 处理；`HomeFeedItem`/`NearbyImageCard` 单测锁定该契约 |
| 分享 | 统一 `lib/moment-actions.shareMoment`（系统分享 → 复制链接 + toast），信息流卡与网格卡同一实现 |

### 详情页（瞬间详情）契约

| 项 | 强制契约 |
|---|---|
| 页头/工具行 | **不渲染 `PageHeader`、不出现通栏横条/白带**，实体详情页（瞬间、群组、个人资料等）顶部统一使用 `DetailHeader`（`sticky top-0` + `z-sticky`，`scrollThreshold 默认 48px`）：<br/>① **顶栏外层恒为透明（`bg-transparent`）**：绝对禁止在 `<header>` 容器上出现通栏背景（如 `bg-surface-page/85` 或 `backdrop-blur`），整个页头空间天然与页面环境画布（连续蓝灰渐变/天际线）无缝融合，不产生任何割裂区域；<br/>② **双端自包含悬浮胶囊与内容对齐**：未滚动时，左侧返回+面包屑与右侧操作按钮各自收敛在独立的 38px 悬浮微毛玻璃胶囊（`rounded-full border border-border-default/60 bg-surface-primary/85 backdrop-blur-md shadow-raised-sm`）内；容器宽度与 padding 严格继承 `ContentColumn` 的 `px-[var(--cst-page-gutter)]`，其左右边缘与下方卡片/正文像素级严丝合缝对齐；<br/>③ **滚动收敛为灵动胶囊岛**：滚动超过 `scrollThreshold`（默认 48px × uiScale）后平滑过渡为居中胶囊岛（`Dynamic Island`）常驻；加载/错误/空态同样保留。禁止：①整条不透明/毛玻璃 sticky 通栏硬条；②玻璃悬浮工具条或孤立圆钮压内容；③页头内层写死 58rem 等窄宽度导致与满宽内容卡错位。 |
| 媒体（单图） | **画廊级展陈**：图片 hero 位于内容卡首屏（作者/正文在图片之后），整幅出血到卡片左右边缘；主图 **`w-full` + `h-auto`（宽度撑满内容卡、高度按图片自身比例）**：任何分辨率下图片盒子比例恒等于图片宽高比、**左右不出现留白或模糊铺底**；禁止用 `max-h` 压高度——高图只是更高、由页面滚动承载。ambient matte（同图 `scale-110 + blur`）仅保留为图片加载失败时的兜底底色，正常加载时不可见。**多图**：主图 + 底部横向缩略图导航（56px 方图 `object-cover`、选中态 `ring-2 ring-accent-default` + 全不透明、未选中 `opacity-60`、窄屏横滚；点击缩略图**内联切换主图**、不打开全屏），主图右下角页码 `N / M`（非交互，替代「共 N 张」角标按钮）；点击主图进全屏查看器。**图片区只保留顶部圆角**（由卡片 `overflow-hidden` 裁剪、与卡片一致），底部直角贴边——禁止「悬浮的圆角矩形」式图片卡。缩略图条容器用 `-mx-1 px-1 py-1` 给选中态 ring（画在按钮外 2px）留绘制空间，禁止让 `overflow-x-auto` 把 ring 裁掉一部分。主图切换用 `{#key imageIndex}` 重挂载 + 渐显，避免残留旧图。依据 MDN object-fit（contain 保比例但可能留边）、web.dev aspect-ratio、NN/g 图像内容（大图且避免过多空白）。 |
| 动作条 | 所有端都内嵌在内容中（`MomentPostBody` 内），**移动端没有第二条底部动作条**，避免与输入器叠成两条通栏横杠。 |
| 评论输入器 | 页面私有 `CommentInputBar`，全端唯一形态 `docked`（常驻贴底）：由 `SplitPageLayout` 的 `footer` 槽承载——桌面 `sticky bottom-0`、移动端 `fixed` 并由布局用 footerHeight 补内容内距；包装层 `border-t border-border-default/60 + bg-surface-primary/95 + backdrop-blur-md + pb-[calc(0.5rem+env(safe-area-inset-bottom))]`。桌面（xl）底栏左右让出 page-gutter、与内容卡同宽，内部左右 padding 对齐内容列 gutter（头像/发送钮与评论内容轴齐平）；平板/手机保持通栏 12px。随时可发评论、不随内容滚走，消除悬浮漏光与双色割裂。组件壳：`Avatar md`（36）+ `rounded-md`（16px）输入槽（`bg-surface-subtle/50`，focus 转 `bg-surface-primary`）+ 发送钮 **`size-10`（40px）**、图标 16，靠 `hit-slop` 补足热区。IME 组合中的 Enter 不作发送。**三端落地**：Web `CommentInputBar`（`SplitPageLayout` footer）、鸿蒙 `MomentDetailPage.ets` 吸底输入条、Android `ui/components/CommentInputBar.kt`（回复 chip + IME 避让，行为同口径）。 |
| 与评论的关系 | 输入器仍归属评论动作：全端 `docked` 常驻底栏由同一 `commentComposer` snippet 经 `SplitPageLayout` footer 渲染（桌面 sticky / 移动 fixed），不再内嵌评论区顶部；回复目标 chip 在输入器上方。 |
| 评论楼中楼（方案 B） | 回复块**无灰底/无描边/无内距**改透明，与主评论文字列同轴（x=48，回复区 `pl-12`）；回复头像 20 + 头像右 8px 内容列（回复头/正文/回复动作统一 x=28，回复头 11 / 回复·@·时间 10 / 正文 11）；主评论与回复的「作者」微徽章统一 `Badge size="author"`（与昵称间距 6px）。**ThreadLine 建筑导引线**：主评论头像底中心垂直下探、圆角右转收敛于首条回复头像左缘左侧 6px（1.25px 描边、`text-secondary` + `opacity-35`），纯静态 CSS 装饰（`aria-hidden` + `pointer-events-none`，无动效，reduced-motion 无影响），末端随主评论行高自适应（对齐端上实测口径）。**三端落地**：Web `MomentPostBody.svelte`（CSS 伪边框装饰）、鸿蒙 `MomentDetailPage.ets`（`Path` + `onAreaChange` 实测行高）、Android `ui/components/CommentThread.kt`（Compose Canvas + `onSizeChanged` 实测行高，几何与 Web 同口径）。 |

## 统一交互契约

1. **行高亮**：hover / 选中 / 键盘焦点同形状（12px 圆角 `--cst-shape-sm`），
   由 ListItem 内聚；容器 `inset` 时高亮天然离边 8px，禁止行高亮顶容器边。
2. **卡片 hover**：只走 `card-hover`；参数全部 token 化
   （`--cst-hover-lift` / `--cst-hover-image-zoom` / `--cst-card-tap-scale`），
   主题在 `themes/{vibrant,forest,inkwash}.css` 各自演绎。卡片根必须 `isolate`（防压 sticky header）。
3. **按压**：行 = opacity-tap；卡片 = `use:cardPress` + `--cst-card-tap-scale`（唯一入口）；按钮 = `hover-btn`。
4. **明暗**：一律 token，禁止组件写死色值/色 mix。
5. **焦点可见（强制）**：所有 interactive（按钮/链接/行/输入/自定义点击区/表格行按钮）
   必须有可见焦点环：2px accent + 2px offset（`focus-ring`）；键盘 Tab 顺序可达、skip link 首 Tab 可见；
   **去描边不得连带丢焦点环**；亮/暗都测；父容器 overflow 不得裁切焦点环。
6. **减少动态（强制）**：全局 `prefers-reduced-motion` 下禁用位移/缩放/脉冲/shimmer/悬停过渡
   （过渡降为 ≈0）；透明度淡入可留；新增动画不得裸写，走既有全局规则/`MotionUtil`。
7. **加载/空/错误**：首屏列表/卡片优先 `Skeleton`；单实体/短列表可用 `InlineLoading`
   （需在页面注释给理由：结构轻/<1s/避免二次位移）；空 `EmptyState`、失败 `LoadError` + 重试、
   到底 `ListEnd` 四态不得互替。
8. **语义结构（axe 基线）**：整卡可点必须用「覆盖按钮 + 行内动作 auto-lift」，卡片根不得持
   button/aria-label 语义；`role=list` 子节点必须 `role=listitem`，listitem 不挂 aria-label；`dl` 只包 `dt/dd`，
   指标组用 `div role=group`；无 role 的 div 不挂 aria-label；每页有 `main`；可滚动非键盘可达容器加
   `tabindex=0` + `role=region` + `aria-label`；装饰图 `alt=""` + `aria-hidden`。验收：axe-core 0 serious/critical。
9. **触控目标**：移动端可点元素有效热区 ≥44×44（`hit-slop` / 新增 `hit-slop-44` / ArkUI
   `responseRegion`），视觉尺寸可小；横向相邻元素不得互相覆盖；例外登记（表单控件/chip/内联链接/地图
   marker/工具条/skip link）。验收：390 视口扫描覆盖率 + 命中测试。
10. **主题验收**：三主题×明暗关键页必测；软岛/画布亮度比与文字对比记录进 `frontend-ui-audit.md`；
   主题特有 token 变更两端同值并重跑 parity（design-system §14）。
11. **图片加载（design-system §17 / §20.4）**：所有 `<img>` 走 `lib/images.ts` 档位 + srcset/sizes；
   首屏仅可见图 eager+high、其余 lazy+async；占位 + 0.22s 渐显（reduced 直接显示）；失败走既有 fallback；
   非 unsplash/本地/blob 原样。`ImageViewer` 用 full 档（1600/q85）打开即加载。
12. **键盘导航**：搜索页 ↑↓ 在真实结果链接/最近/话题间移动焦点、Enter 打开、Esc 清空；列表页（/messages、/notify、/me/relationships）行间 ↑↓、搜索框 ↓ 进首行；高频输入控件（搜索框）放正文顶部直接可达——integrated 页头的 `below` 在桌面端会映射进岛展开面板（需先展开岛才能操作），不适合作为搜索入口（关系页已统一移到正文顶部）；
    设置页 `role=radiogroup` 分段控件（应用主题/外观模式）必须支持 ←→↑↓ 移动并选中、Home/End 跳首末项，组内 roving tabindex（仅选中项可 Tab 到达）；纯逻辑抽 `lib/roving-radio.ts`，新增长按选项组按同一契约接入并补 `audit:keyboard` 断言；
   不引入 combobox/aria-activedescendant；Tab 顺序与焦点环不变。
13. **动效（design-system §10）**：enter 180/exit 150/pop 220，仅 transform/opacity；页面进场仅客户端导航
   （首屏不播护 LCP）；骨架→内容仅实际展示骨架时 fade；toast 退场 150ms；JS 动画必须显式 reduced 判断；禁止动画 LCP/引入 CLS/列表逐项 stagger。
14. **状态反馈**：点赞/收藏/关注/加入仅在用户**激活**操作时 pop（220ms，1→1.18→1），取消不 pop，
   初始数据同步/首帧已激活不播；评论新增仅新行 fade+4px（160ms）。
15. **聊天滚动（design-system §21.12 第 6 条）**：近底部（≤120px）才自动滚；上滑阅读收到新消息**不跳转**，只累加计数；
   自己发送始终滚底；初始/切会话直接回底；分页 prepend 保持视口；markRead 仅初始/近底/回底补标（1s 节流），上滑/离开不补。
16. **回底按钮**：距底 >200px 显示（44px/鸿蒙 48vp），无消息只显箭头、有新消息「N 条新消息」（>99→99+），
   `aria-live=polite`、`aria-label` 与文本一致；150ms 显隐（reduced 直接）；点击滚底+清零+补 markRead；回底 200ms 内隐藏；
   不遮挡输入栏/浮层。鸿蒙 List 无距底像素 API，用 `onScrollIndex` 末尾可见近似（平台差异登记）。

### 登录 / 访客引导契约（强制）

**「随便逛逛」全站唯一语义：跳过登录/注册，去可浏览内容继续逛，不创建任何账号。** 任何地方出现这句文案都必须落到该语义；访客注册（创建临时账号）是另一个动作，入口统一叫「访客模式」，禁止命名为「随便逛逛」。

| 位置 | 原语 | 「随便逛逛」行为 | 访客注册入口 |
|---|---|---|---|
| 整页/分区登录墙（/me、/messages、/notify 等未登录态） | `auth/NeedsAuthNotice` | 默认 `onSecondary` → 回首页（当前页已被登录墙挡住，只能回可浏览页；页面可按语境传 `onSecondary` 换更合适的公开落点） | 无（主 CTA 是登录/注册） |
| 写操作拦截弹层（`requireAuth`） | `auth/LoginPromptSheet` | 关闭弹层 + 丢弃待执行操作，**留在当前公开页**继续浏览（不跳转） | 弹层内「访客模式」链接 |
| 登录/注册页 | `auth/AuthForm` | —（不允许再出现「随便逛逛」文案） | 「访客模式」链接 → 昵称可选表单 → 「以访客身份继续」 |

守卫用例：`components/auth/__tests__/guest-browse-semantics.test.ts`。

### 输入族契约（强制）

| 语义 | 原语 | 几何 | 说明 |
|---|---|---|---|
| 搜索（发现入口） | `forms/SearchInput` | 胶囊 `rounded-full`，39px（`px-3.5 py-2` + `text-md`），图标 16，清空钮 32px 视觉 + `hit-slop`（44 命中） | 页面不得再传 padding/圆角/字号覆盖；`ariaLabel` 按页面语义（搜索会话/用户/标签…）；清空后回焦；Esc 有内容时先清空（`stopPropagation`，弹层内不会连关），空输入才交还弹层；Enter/Escape 判 IME `isComposing`；输入带 `inputmode=search`/`enterkeyhint`/`autocomplete=off` |
| 单行输入 | `forms/Input` | `rounded-md`(16)；`density="default"` 43px（`px-3 py-2.5` + `text-md`，横向内距 12 对齐端上 SystemInput）/`density="compact"` 39px（`px-3.5 py-2`，Web 专有紧凑档） | label `tracking-field`；错误态三件套；`prefix`/`suffix` snippet；`reserveErrorSpace` 预留错误行（登录/设置防跳动）；清空钮同搜索 |
| 多行文本 | `forms/Textarea` | 壳 `rounded-md`(16) + `.input-surface` + `px-3 py-1.5`（内距横 12 纵 6，C69 对齐端上 SystemTextArea）；高度由 `rows`/`inputClass`(min-h) 决定 | label/错误态契约同 Input；`footer` snippet 放字符计数（同一壳内）；不套单行 39/43 档；全站多行输入统一用它 |
| 下拉选择 | `forms/Select` | `variant="field"`：`.input-surface` + `rounded-md` + `text-md`（default 43 / compact 39）+ 自绘 chevron；`variant="ghost"`：透明底 + accent 文字（行内排序/轻量切换） | 保留原生 `<select>` 可访问性；后台筛选/表单统一 `field`，行内排序统一 `ghost`；页面不得再写裸 select |
| 复选框 | `forms/Checkbox` | 原生 checkbox 16px + `accent-accent-default` 语义色 + `focus-ring` | 权限勾选/多选/危险确认统一用它；可见文案走 children，无文案传 `ariaLabel` |
| 表面状态 | 单一来源 `.input-surface`（utilities.css） | 静态 = `--cst-field-bg` + 1px `--cst-field-border`；hover = border-strong；focus = accent 1px + 内缘 1px 同色（视觉 2px 单层边界，不叠外层柔光环）；error = danger 单层边界；disabled = `--cst-field-bg-disabled` | 主题文件禁止覆写 `.input-surface`；输入表面禁止 `backdrop-filter`；placeholder 锁 `text-secondary` + `opacity:1`（叠 0.6 只有 2.43–4.0:1，不达标） |
| 快捷键 | `lib/search-shortcut.ts`（纯决策 + 9 条单测）+ `(app)/+layout.svelte` + 搜索页 trailing kbd 胶囊 | ⌘K（Mac）/ Ctrl+K | 任意页唤出搜索；已在搜索页则聚焦全选（导航后 rAF 显式补聚焦，避免被路由焦点管理抢到 main）；弹层打开 / 非搜索页表单编辑中让位；提示与监听必须同时存在 |
| 页面宽度 | `/search` hero | 桌面 `max-w-3xl`(768)，移动满宽 | 以当前 Figma 稿和 `docs/design-system.md` 为准 |

源码契约测试：`src/styles/__tests__/input-surface-contract.test.ts`（锁表面状态/单一来源/placeholder 对比度，禁止回退到「双层描边 + 双向内凹阴影 + vibrant 毛玻璃」）。

### 同类型一致性契约（强制）

**原则：一种语义（搜索/单行/多行/下拉/复选/文件/Tab/按钮/卡片/列表行/空态…）在全部页面只允许一种实现路径**。同类型组件在所有地方的视觉（几何/字号/圆角/状态）与行为（交互/可访问性）必须一致；上下文差异只能通过原语的**登记变体**（如 Input `density`、Select `field|ghost`）表达，**禁止页内近似实现**（手写 input/select/textarea/checkbox、复制粘贴的卡片样式、自绘 Tab、给原语传几何覆盖类）。

已强制覆盖的原语族（源码级检查器 `scripts/check-component-consistency.mjs` + 31 条规则）：

| 规则 | 强制内容 |
|---|---|
| `raw-search` | 任何搜索语义控件（placeholder/aria-label 含「搜索」）必须用 `forms/SearchInput` |
| `search-override` | SearchInput 调用方不得传 padding/圆角/字号/投影覆盖 |
| `search-aria` | 每个 SearchInput 必须传 `ariaLabel`（按页面语义命名） |
| `raw-input` | 单行输入必须用 `forms/Input`（聊天/评论输入条为登记例外） |
| `raw-textarea` | 多行文本必须用 `forms/Textarea`（聊天气泡内联编辑为登记例外） |
| `raw-select` | 下拉必须用 `forms/Select`（field/ghost 两种变体） |
| `raw-checkbox` | 复选框必须用 `forms/Checkbox` |
| `raw-file-input` | 文件上传必须走 `forms/ImagePicker`（头像/封面徽标为登记例外） |
| `input-surface-outside` | `.input-surface` 只能由输入族原语消费，页面不得手写输入表面 |
| `tab-role-outside` | Tab 必须用 `navigation/TabBar`，页面不得自绘 `role=tab/tablist` |
| `raw-badge` | 非压图徽章/标签必须用 `data-display/Badge`（压图用 `.media-badge`，未读用 `UnreadBadge`），禁止 `.badge` 或手写 h-5/h-6 胶囊 |
| `button-radius-override` | Button 调用方不得覆盖 `rounded-*`；派 B/C 用 `shape="pill"`，派 A 用默认 `rect` |
| `untiered-radius` | 禁止 `rounded-2xl/3xl` 等未注册圆角档，必须落到 design-system 登记的 4 档 + full/sheet |
| `handwritten-cta` | accent 实底胶囊 CTA 必须用 `Button`（主操作身份），禁止手写拼语言 |
| `raw-avatar-img` | 头像必须用 `shared/Avatar`（裸 `<img rounded-full>` 会丢占位/兜底/渐显；品牌 logo 除外） |
| `sheet-radius-override` | Dialog 圆角由组件档位决定：浮层卡片用 `floating`，禁止调用方 class 覆盖 `rounded-*` |
| `page-title-size` | 页头标题走默认档 `xl`(20px，三端统一)；页面级禁止再传 `titleSize="2xl"`(24px) |
| `empty-state-icon-size` | EmptyState 的 `{#snippet icon()}` 内组件根标签：非 bare 必须仅用 `class="size-8"`（32px，对齐 64px 图标砖/默认 Inbox），bare 必须仅用 `class="size-6"`（24px，对齐鸿蒙 `ICON_SIZE_MD=24`）；禁止混用 `size={n}` 属性；不支持 `<svelte:component>` / `{@render}` 动态渲染；不接受属性展开 `{...props}` 与 `cn(...)` 动态 class（静态字符串限定）；`bare={false}` 视作非 bare，其余 `bare` 表达式按 bare 处理；HTML 标签与无 icon snippet 实例跳过 |
| `empty-state-icon-tone` | EmptyState bare 的 `{#snippet icon()}` 内组件根标签 `class` 必须且仅含 `text-text-secondary` + `opacity-50`（对齐鸿蒙 `textSecondary` / `OPACITY.MUTED=0.5`；不可混叠其他颜色/透明度类；HTML 标签如地图搜索中 spinner 跳过） |
| `empty-state-spacing` | EmptyState.svelte 非 bare 纵向节奏：砖→标题 12 / 标题→描述 4 / 描述→extra 12 / 底部 action 16（C63 对齐 Figma/Android/Harmony；bare 仅保留 gap-3；extra/action 包装 `empty:hidden`，禁止保留内层统一 `gap-3`） |
| `load-error-state` | LoadError.svelte 必须独立对齐 ErrorState（C64）：64px 危险软底砖（`size-16 rounded-lg bg-danger-bg`）+ 32px `TriangleAlert`（`text-text-status-danger-on-soft`，`size-8`）+ 标题「加载失败」`mt-3 text-sm font-medium text-text-primary` + 描述 `mt-1 max-w-xs text-center text-sm leading-relaxed text-text-secondary` + `mt-4 hit-slop` 重试按钮（`onRetry`）；标记层禁止出现 `EmptyState`（禁止回退 bare） |
| `list-end-spacing` | ListEnd.svelte 收尾提示（C65）：标记层必须含 `py-4`（上下留白 16，对齐 Android/鸿蒙）、`text-center`、`text-xs`（11px）、`text-text-secondary`，源码默认文案「没有更多了」；禁止旧 `py-6`（上下 24） |
| `inline-loading-pagination` | InlineLoading.svelte 分页行内档（C66）：源码含 `inline = false` / `inline?: boolean`，标记层含 `flex items-center justify-center`、`flex-row gap-2 py-4`、`flex-col gap-2 py-6`、`flex-col gap-3 py-20`、`spinner size-4/5`、`role="status"`、`aria-label={label}`；所有「加载更多… / 加载更早消息…」`<InlineLoading>` 调用必须传 `inline` 且不得用 `py-*` 覆盖 |
| `inline-loading-page` | InlineLoading.svelte 页面级默认档（C67）：标记层含 `flex-col gap-3 py-20`、`spinner size-6`（24px）、`text-text-secondary text-xs`（11px 文案）；禁止旧 `spinner size-7`（28px）与 `text-sm`（12px） |
| `button-size-geometry` | Button.svelte 尺寸档对齐端上 SystemButton（C68）：`SIZES` 必须含 `sm: 'h-8 px-3 text-sm'`（32/12）、`md: 'h-10.5 px-4 text-md'`（42/14）、`lg: 'h-12 px-5 text-md'`（48/14）；禁止旧 `md: 'h-10 px-4 text-sm'`（40/12）与 `lg: 'h-11 px-5 text-sm'`（44/12） |
| `input-field-geometry` | Input 族内距/字号对齐端上 SystemInput（C69）：`Input.svelte` 与 `Select.svelte` 的 `shellPadding` 默认必须含 `: 'px-3 py-2.5'`（43 高 / 横 12），禁止旧 `'px-4 py-2.5'`；`Textarea.svelte` 壳必须含 `rounded-md input-surface px-3 py-1.5`（横 12 纵 6），禁止旧 `px-3.5 py-3`；`SearchInput.svelte` 必须保留 `rounded-full input-surface px-3.5 py-2`（胶囊横 14） |
| `toggle-thumb-geometry` | Toggle 滑块内距对齐鸿蒙 SystemToggle（C70）：`Toggle.svelte` 必须含 `const thumbOffset = $derived(compact ? 23 : 25);` 与 `left:{on ? thumbOffset / 16 : 0.1875}rem`（边距 3 对称），禁止旧 `0.125}rem`（off 2px）与 `compact ? 22 : 23`（on 右距 5/4） |
| `badge-status-geometry` | Badge 尺寸档/状态药丸防漂移（C71）：`Badge.svelte` 源码必须保留 `status: 'h-5 px-2.5 text-xs'`（20 高 / 横 10 / 11 字号）、`sm: 'h-5 px-2 text-xxs'`、`md: 'h-6 px-2.5 text-xs'`、`author: 'h-4 px-1 rounded-[4px] text-xxs'`；标记层必须含 `whitespace-nowrap rounded-full font-medium` 与 `leading-none`；禁止 `status: 'h-5 px-2 text-xxs'`（回退 sm 档） |
| `skeleton-list-geometry` | 列表骨架 SkeletonList 几何同源（C72）：源码必须含 `leading?: 36 | 40 | 44 | 48` 与 `leading = 40`；标记层必须含 `flex min-w-0 flex-1 flex-col gap-2`（条间距 8）、`style="height: 0.875rem; width: 55%;"`（主条 14·55%）、`style="height: 0.6875rem; width: 35%;"`（次条 11·35%）、`rounded-sm`（圆角 12）；禁止 `gap-1`（条间距回退 4） |
| `unread-badge-geometry` | 未读数字徽章 UnreadBadge（C73 防漂移）：`UnreadBadge.svelte` 源码必须含 `max = 99` / `count > max ?` / `String(count)`；标记层必须含 `inline-flex h-5 min-w-5 items-center justify-center rounded-full px-2 text-xxs font-semibold leading-none tabular-nums`；禁止 `font-medium`（500）/ `min-w-4`（16）/ `px-1.5`（横 6） |
| `segmented-tab-geometry` | 分段控制器 SegmentedTabs 几何（C74 防漂移）：`TabBar.svelte` 标记层必须含 `grid h-[34px] grid-flow-col auto-cols-fr gap-1 rounded-full bg-surface-subtle ring-1 ring-border-default/70`（轨道 34 + 选项间距 4）与 `absolute right-3 top-1/2 size-3.5 -translate-y-1/2`（✓ 14×14）；禁止 `grid-flow-col auto-cols-fr gap-0.5` 与 `top-1/2 size-3 -translate-y-1/2` |
| `tab-count-badge-geometry` | 筛选 tab 计数胶囊（C75 防漂移）：`TabBar.svelte` 标记层必须含 `inline-flex h-4 min-w-6 items-center justify-center rounded-full bg-accent-default px-2 text-[10px] leading-4 font-normal text-text-on-accent`（16 高 / min-w 24 / 横 8 / 10px Regular 400 / 行高 16 居中）；禁止 `rounded-full bg-accent-default px-1.5 text-[10px] leading-4`（回退横 6 且缺 min-w 24 / font-normal） |
| `action-icon-badge-anchor` | 页头/导航图标按钮未读徽标（C76 防漂移）：`ActionIconButton.svelte` 标记层必须含 `absolute -right-1 -top-1 z-1` 与 `<UnreadBadge count={badge} />`；禁止 `absolute -right-0.5 -top-0.5`（外扩回退 2）与 `size-2 rounded-full bg-danger`（8px 纯色圆点） |
| `online-dot-scale` | 在线状态点档位（C77 防漂移）：`OnlineDot.svelte` 源码必须含 `const sizeMap = { sm: 8, md: 10, lg: 12 } as const;`；禁止 `* 0.28`（按头像尺寸自适应，引入未登记的第四档） |
| `card-skeleton-geometry` | 卡墙骨架与内容同构（C79 防漂移 · C80 同步）：`SkeletonFeed.svelte` 的 `namecard` 变体必须含 `size-12 shrink-0 rounded-full`（头像 48）、`h-3 w-[55%]`（昵称 12 高 · 55%）、`h-2.5 w-[35%]`（副标题 10 高 · 35%）、`h-8 w-14`（关注胶囊 32）、`h-5 w-11`（顶栏徽章 20 高）；`nearby/people` 页必须用 `variant="namecard"`，禁止 `variant="portrait"`（整卡图片位与名片卡内容不同构，加载完成跳变） |
| `user-card-geometry` | 名片卡 UserCard 1x1 档几何（C80 防漂移，对齐 Figma 附近的人卡 `1299:3188`）：头像 `size={48}`、昵称 `truncate text-sm font-bold`（12px Bold）、副标题 `mt-0.5 text-xxs text-text-secondary`（10px）；禁止回退 `size={56}` / `truncate text-base font-bold`（16px） / `mt-0.5 text-xs text-text-secondary`（11px） |
| `follow-pill-height` | 关注胶囊 32 高（C81 防漂移，对齐 Figma 人卡 70×32 / 群组卡 48×32 / 关系行 81×32）：`FollowButton.svelte` 的 `pill` 档须保留 `px-3.5 py-1.5 text-xs`（高度由 `Button size="sm"` 的 `h-8` = 32 承担）与非 block 档走 `sm`；`SkeletonFeed` namecard 胶囊条须为 `h-8 w-14` |
| `join-pill-height` | 加入胶囊 32 高（C83 防漂移，对齐 Figma 群组卡加入钮 48×32）：`JoinButton.svelte` 须走 `Button size="sm"`（h-8 = 32 高）+ `shape="pill"`（rounded-full），不自管高度；禁止 `h-7`（压回 28）/ `h-9`（抬到 36）覆盖。渲染级断言见 `src/components/ui/__tests__/JoinButton.test.ts` |
| `moment-chip-height` | 瞬间卡角标胶囊**状态双轨**（C84 防漂移，对齐 Figma 实测 20/21）：压图形态走 `.media-badge`（固定 20 高、无描边）；文字卡形态走 `.chip-outline`（固定 21 高 = 3+15+3、带 1px 描边）；禁止 `MomentCard.svelte` 用 `py-0.5` 自适应角标高度（随继承行高漂移）；`utilities.css` 的 `.media-badge` 须含 `height: 20px`、`.chip-outline` 须含 `height: 21px`。渲染级断言见 `src/components/moments/__tests__/MomentCard.test.ts` |
| `hub-row-geometry` | 附近枢纽「附近的人」行式条（C85 防漂移 · Web 侧锁稿型：现状已对齐 Figma 移动端行式条 44 头像 / 12·500 昵称 / 11px 副行 / 70×32 关注胶囊）：移动端必须走 `NearbyHubSections` 的行式条分支（`NearbyUserRows` → `EntityRow` **非 card 档** = 头像 44），禁止改成 `columns=2` 双列卡片（头像会变 48）；`NearbyUserRows` 副行须 11px（`text-xs`）；`EntityRow` 头像档须保留 `size={tone === 'card' ? 48 : 44}`。Android 行式条头像 44（`Dimens.avatarRow`）/ 昵称 12sp / 距离 11sp Regular；鸿蒙行式条昵称 12（`FONT.SIZE.SM`）/ 副行 11（`XS`）+ `REGULAR` |
| `conversation-row-type` | 消息列表会话行字重档位（C86 防漂移 · Web 侧锁稿型：`ChatListItem` 现状已对齐 Figma 会话行 canonical 昵称 14px / 时间 11px / 末条 12px）：`ChatListItem.svelte` 须保留 `size={compact ? 40 : 44}`、昵称 `text-md`、时间 `text-xs`、末条 `text-sm`；Android 会话行未读昵称 600（`FontWeight.SemiBold`）/ 时间 11sp Normal；鸿蒙会话行时间显式 `WEIGHT.REGULAR`（400，不靠 ArkUI 默认值） |
| `messages-auth-single` | 桌面消息页未登录态只保留**一处**登录提示（C88 防漂移）：`MessagesDesktop.svelte` 的会话详情列（`min-w-0 flex-1 … bg-surface-page/40`）须位于 `{#if !data.needsAuth}` 守卫内（未登录不渲染，否则与列表列形成第二处空态），左列同时放开固定 320 宽独占画布；登录提示只在 `ChatListBody.svelte` 一处（`title="登录后查看消息"` + 居中容器），`MessagesDesktop` 不得再出现 `NeedsAuthNotice` |
| `conversation-avatar-type` | 消息列表会话行头像按行类型分轨（C87 防漂移 · canonical = 移动/平板画板：私聊 44 圆 / 群聊 44 圆角方 r12 + 16 群聊徽标）：`ChatListItem.svelte` 须保留 `size={compact ? 40 : 44}`、`shape={isGroup ? 'rounded' : 'circle'}` 与 `GroupChatBadge`；Android 会话行头像须用 `Dimens.avatarConversation`（44，不复用 `avatarSm` 40）且群聊走 `AppShapes.iconTile`；鸿蒙会话行须按行类型 `shape: item.type === 'group' ? 'square' : 'circle'` + `showGroupBadge: item.type === 'group'`（C89）：`SystemAvatar` 的 `showGroupBadge` 徽标（16 外径 / accent 实底 + 2px surface 环 / `AppIcon.GROUP` 9 / accentText）与 `COMPONENT.GROUP_BADGE_SIZE=16` / `GROUP_BADGE_ICON_SIZE=9` 须保留 |
| `avatar-ring-track` | 头像描边按版式分轨（C90 防漂移，对齐 Figma 枢纽）：行式条 44 头像带 1px `accent-border-soft`（Web `Avatar.svelte` `var(--cst-accent-border-soft)` / Android `Avatar(ring = true)` 用 `colors.accentBorderSoft` / 鸿蒙 `SystemAvatar` `ring: true` 用 `palette.accentBorderSoft`）；名片卡 48 头像无描边（Web `EntityRow.svelte` `ring={tone !== 'card'}`、`UserCard.svelte` 1x1/2x1 无 `ring-accent-default/*`）；`UserCard` 2x2（Figma 无对应画板）暂保留 1 处环 |

- **执行**：`bun run check:ui-consistency`（已挂入 `bun run check`，CI frontend job 漂移即拦截）。
- **例外**：只能登记 `frontend/scripts/ui-consistency-allowlist.json`（`rule + file + reason`），并在 `docs/frontend-ui-audit.md` 记录理由；禁止用 ignore 注释绕过。
- **新增同类型 UI 的流程**：先查本表 → 有原语就复用/扩展 prop → 没有则**先建原语 + 契约测试 + 检查器规则**再使用，禁止直接在各页写近似实现。
- 非输入族的同类型偏差由 `docs/frontend-ui-audit.md` 的「UI 一致性」节登记与收敛（按钮/卡片/列表行等 backlog 见下节），新代码不得新增近似实现。

> 多行文本域统一 `forms/Textarea` 的 `px-3 py-1.5` 壳（内距横 12 纵 6，禁止各页传 `p-4`/`px-4 py-3`）；高度由 rows/min-h 决定，不套单行 39/43 档；不要为了「完全统一」把 textarea 压成单行高度。

## 近重复收敛 backlog（按危害排序）

1. **手写按钮**：仍有文件用 `hover-btn` 手写 `<button>`（`ui/button` 引用文件数见现取口径）。
   规则：改到某文件时把该文件的简单动作按钮顺手迁 `ui/button`/`ActionIconButton`；
   统计口径：`grep -rl 'hover-btn' --include=*.svelte frontend/src` 与
   `grep -rl 'ui/button' --include=*.svelte frontend/src`。
   约束（LoadMoreButton 迁移实测）：`ui/button` secondary 自带的
   `shadow-raised-sm` 是自定义主题 token，**不参与 tailwind-merge 冲突消解**——
   className 里写 `shadow-none` 也消不掉它，且生成 stylesheet 里它排在后面
   （浏览器实测 computed box-shadow 落到 raised-sm）。无投影的胶囊按钮
   （如 LoadMoreButton）在原语支持「去投影」开关之前**不得迁移**，否则静默
   加一层投影。`LoadMoreButton.test.ts` 的「视觉形态守恒」用例已锁定当前形态
   （token 边界匹配），任何加投影/改圆角/改字色的迁移会在此失败。
 2. **表单 Input 原语（全量收口）**：`forms/Input`（含 `density` 两档、
    `reserveErrorSpace`、`suffix`）+`forms/Textarea`+`forms/Select`+`forms/Checkbox` 建成，
    auth/settings/me-edit/users/admin 六页/群组弹层/overlay/nearby 排序全部迁移，
    裸 `input`/`textarea`/`select`/`checkbox`/`.input-surface` 由
    `bun run check:ui-consistency` 拦截（`scripts/check-component-consistency.mjs`）。
    保留的登记例外：聊天输入条（`ChatInputBar`）、评论输入条（`CommentInputBar`）、
    气泡内联编辑（`MessageBubble`）、头像/封面上传徽标（隐藏 file input）、
    `ImagePicker` 内部 file input —— 均为「输入条/媒体上传」等不同语义，
    见 `scripts/ui-consistency-allowlist.json` 理由。
3. **分组卡壳统一**：移动端 `ProfileMobile`
   与桌面 `ProfilePage` 统一为「内容软岛」（无描边 + `surfaceIsland` + `shadow-xs` + 圆角 20）；
   设置页「账号信息/外观与显示/地图与位置/系统与关于」等分组统一为 `ListContainer bordered inset`
   + `ListItem`（软岛语言，与通知/隐私/账号安全分组一致）。新增卡片默认先问：这是「列表集合」
   还是「独立内容卡」——列表集合必须走 ListContainer（软岛）；独立内容卡可保留 hero/封面例外。
4. **触屏列表 inset**：notify / me 个人数据 / 关系 / 搜索等
   开放页列表统一为软岛 `bordered` 形态（`inset` 行、行透明、gap 无发丝线），不保留分隔线形态。

## 流程要求

任何 UI 改动必须**截图对比审查**（改前/改后、双主题、受影响断面），
不允许只靠代码 diff 判断视觉结果；与市面成熟设计（Telegram/Slack/macOS
System Settings 等）的模式对表后再动手。

未注册 Tailwind 类由 `scripts/check-utility-classes.mjs`（挂 `bun run check:theme`）拦截，禁止使用未注册类名。

## 同类元素基准与密度原则（收敛中）

**目标**：同类元素必须同风格，同时在提高信息密度的前提下保持界面简洁，让用户自然找到功能与内容。

### 1. 密度原则（定档依据）

- **紧凑优先，但不断行**：能一行说完的信息不用两行；行高由内容决定，档位只有 3 档（见下），禁止近邻并存（如 62/64/68 三档并存 → 合并）。
- **留白只为分组，不为装饰**：区块内用 8/12 节奏，区块间 24；"看起来空"应通过增加可见信息量解决，不要靠加 padding。
- **一眼可辨的三层信息**：标题（14px semibold）→ 正文（12~14）→ 元信息（11~12 次级色）。超过三层即视为信息过载，降级而非缩小。
- **交互元素只在不打断扫读的前提下出现**：行尾 `⋯` / 图标按钮常显时必须是"操作"；辅助操作走 hover/focus 显现（`desktop-reveal`）。

### 2. 基准（390×844 / dark / vibrant，CDP 量取）

| 家族 | 基准 | 已登记例外 |
|---|---|---|
| 卡片容器 | `radius 16`（`rounded-md`）+ `border 1px` + `bg surface-primary` | 资料/英雄卡 `radius 20`（`rounded-lg`，`/me` 顶部）|
| 胶囊 chip | 紧凑 `20`（badge）/ 标准 `24`（标签）/ 筛选 `24~28`（TagPill sm/md）/ **行内动作 `28`（`h-7`）** | — |
| 列表行 | **`58`（单行无头像）/ `62`（单行带头像）/ `68`（双行）/ `74`（带控件设置行）** | — |
| 图标按钮 | `36`（header 动作）/ `44`（触控下限） | 卡片内操作 `28~32` |
| 按钮（Button 原语）| `sm 32`（`h-8`）/ `md 42`（`h-10.5`）/ `lg 48`（`h-12`），字号 12 / 14 / 14 Medium，内距 12 / 16 / 20（对齐 SystemButton；形状两派见「按钮语言两派契约」） | — |
| 区块标题 | 14px / semibold（`SectionHead`） | — |

### 3. 基准收敛口径（强制）

1. **胶囊高度**：内容撑高的胶囊一律固定档（如 `/notify` 接受/拒绝 `h-7`=28）；
2. **卡片底色**：卡片底色统一；透明底只允许出现在「叠在图片上」的封面区；
3. **列表行**：行高必须落在 58/62/68/74 四档内（58 单行无头像、62 单行带头像、68 双行、74 带控件设置行）；
4. **区块标题**：统一 `text-md`(14px)，禁止 `text-sm`(12px) 的 h2。

**基准表为硬约束**：新增 UI 必须先选档位，不新建中间值；如需例外，在本文件登记并写明理由。

> **行尺度**：`/search` 四类实体行（发现态人物/群组、结果态用户/群组）统一为 `profile/UserCardRow`
> （68px 双行 + 头像 44 + 名称 12px/500，群组用 `avatarShape="rounded"`）。
> **遗留**：`UserCardRow` 名称档 12px 与「三层信息标题 14px」密度原则存在张力，是否上调需跨消费方
> （关系/附近/搜索结果/发现推荐，6+ 页）截图评审后定。
