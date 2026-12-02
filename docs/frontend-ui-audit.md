# 前端 / 鸿蒙 UI 审计基线（2026-10-21）

> **口径变更（2026-10-29）**：前端 MSW mock 已移除，dev 环境改由后端种子数据（`./scripts/seed-dev.sh`）
> 提供稳定测试内容，所有请求走真实后端/WS/S3。本文中标注「mock」的历史实测数据与结论（性能基线、
> 详情页种子 ID、外链图片 LCP 等）保留原记录，**新基线以 seed 环境为准**；引用旧结论前先确认口径。

本文件记录**已实测通过**的 UI 质量项与逐页结论。**这些项已确认达标，不必每次改动都重审**；
新增页面或大改布局时，用对应方法复测一节即可。方法全部基于 `agent-browser`（前端）与
`hdc uitest`（鸿蒙），不使用自研浏览器管线。

## 一、可测质量项（已全部通过）

| 项 | 方法 | 结果（2026-10-21） |
|---|---|---|
| 宽屏内容填充 | 视口 1397×750 / 1920×1080，量最外层内容跨度 ÷ 可用宽度 | 1397：全站 0.96；1920：抽查 10 路由全 **0.97**，无横向滚动 |
| 内容卡留白对称 | 量最宽内容卡的左右留白差（`abs(left-right)`） | 全站 **skew 0**；修复过 `/me/relationships`（180/180）与 `/admin/{config,stats,rbac}`（52/52） |
| 深色主题对比度 | WCAG 相对亮度公式 | 正文 14.21:1 / 次级 7.84:1 / 强调 6.66:1 / 警告 9.68:1 —— 全部 ≥ AA |
| 深色层级表达 | 查表面 token | 页面 `#0B1424` → 卡片 `#152134`（用表面提亮表达 elevation，符合深色模式实践）|
| 动效一致性 | grep 硬编码 transition 时长 | **0 处**硬编码，全部走 `--cst-motion-*` |
| 触控热区 | 视口 390×844 遍历可点元素 | `.hit-slop` 外扩 6px：36→48、34→46、32→44（全部 ≥44）；28px chip 为 40（可接受例外）|
| 键盘焦点可见 | 按 Tab 6 次读 `activeElement` 的 outline | 6/6 均有 **outline solid 2px** |
| 空态完整性 | 检查 EmptyState 调用 | 组件四要素（icon/title/description/action）；未传 icon 时渲染默认 Inbox（2026-10-21 加）|
| 动效/骨架屏 | 端上观察 | 鸿蒙列表页加载态为**骨架屏**（avatar + 文本条 + 图片占位）|

## 二、逐页走查结论（前端 1397 视口）

| 页面 | 结论 |
|---|---|
| 首页 / 消息 / 通知 / 附近三叶 | ✅ |
| 搜索（发现态双列、结果列表限宽居中）| ✅ |
| 个人中心 / 编辑资料 / 我的群组/瞬间/举报 | ✅ |
| 设置（描述列 240–300px 自适应）| ✅ 已修参差断行 |
| 关系（列表限宽居中）| ✅ 已修右侧空白 |
| 群组详情 / 瞬间详情 | ✅（hero 全幅 + 双栏侧栏）|
| 管理后台（概览/用户/地理统计）| ✅，合计数值用 accent 强调属设计意图 |

## 三、鸿蒙端结论

- 原语层强制 `MIN_HIT_TARGET=44`，行级动作用 `.responseRegion` 外扩（不占布局）；
- 免登录页面已全部走查（首页/附近三叶/群组详情/瞬间详情/用户主页/搜索/消息游客/我的游客/登录页）；
- 登录门后页面用**访客登录**（登录页「访客」tab）可走查；管理后台需管理员账号；
- 已修：页面容器档位（搜索/管理概览等 6 页 form→default）、搜索页重复卡、空态卡、
  无封面精选卡紧凑化、附近列表设点后自动重载、设置页两处文案/截断。

## 四、未完成/待确认

- 鸿蒙账号密码登录在模拟器上稳定失败（提交瞬间账号字段被改写，未发出请求）→ 待人工/真机复核；
- 鸿蒙「编辑资料」页保留底部 tab 栏（其他推入页没有）→ 可能丢失草稿，需改导航结构；
- 鸿蒙区块标题文字链接热区 < 44vp（需结构调整）。

## 状态组件审计（2026-10-21，两端逐处核对）

**规则**：加载/错误/空态应落在**所在页面或容器自身的表面**上，不得再叠一层卡片
（状态"浮在页面上"的直接原因）；卡片只用于本身就是一个独立表面（弹层、Sheet、浮层）。

| 组件 | 端 | 处数 | 结论 |
|---|---|---|---|
| `EmptyState` | 鸿蒙 | 55 | 全部 `bare: true`（34 处原为卡片，已改）|
| `<EmptyState>` | 前端 | 51 | 全部带 `bare`（29 处补充）|
| `SystemLoadingView` | 鸿蒙 | 31 | 默认无卡（`card` 选项保留给浮层）|
| `<LoadError>` | 前端 | 34 | 内部就是 `<EmptyState bare>` |
| `<InlineLoading>`、`<ListEnd>`、`<LoadMoreButton>` | 前端 | 41 / – / – | 本身无卡 |
| `Skeleton`、`SkeletonShimmer`、`ListEnd` | 鸿蒙 | – | 本身无卡 |
| `+error.svelte` | 前端 | 1 | 整页错误页，无卡 |
| 硬编码状态文案 | 鸿蒙 10 / 前端若干 | – | 均为页内纯文本，**0 处**带卡片 |

**复核方法**（可重跑）：用括号/标签平衡解析枚举调用点（`grep` 首行会漏掉跨行 `bare`，
本会话曾因此误报 6 处），再检查调用点上文是否出现卡片样式；对告警处逐一读取父级容器判断
是"状态放在页面卡片内"（正确）还是"额外套了一层"（错误）。

**未改动（有意）**：状态仍为**垂直居中**摆放 —— 这是版式选择，与"叠卡片"无关。
## 2026-10-26 补充（Round 12：骨架屏 / 场景化空态 / 超宽屏 / 页头口径 / 鸿蒙氛围画布）

**口径**：web 用 agent-browser（headless，独立 session）；鸿蒙用真机 HUAWEI Mate 60（hdc target
`MJE0224A11012728`，1216×2688，非模拟器）。证据根目录：`.workwork/ui-polish-1026/`
（web: `fe/`；鸿蒙: `ha/`；独立复核: `review/`，均为 gitignored 本地产物）。

### 一、Web 端本轮实测（改后基线）

| 项 | 方法 | 结果 |
|---|---|---|
| 全量回归 | 39 页（390×844 / 1440×900 亮暗 + 2560×1440）同口径 metrics | 横向溢出 0、坏图 0、h1 全 =1（基线 desktop 首页 h1=0、分栏聊天 h1=2 已修）、console error 0 |
| 骨架屏真实加载态 | 页面内 patch fetch 延迟 → 可信点击 SPA 导航 → 加载窗口截图 + DOM 量测 | 桌面 12 页 + 移动 5 页均出现 `[data-skeleton-root]` 且 `aria-busy=true`；行高 68–72、前导圆 40/44、文本条 14·55% / 11·35%、条间距 8、圆角 12；骨架→内容首块位移 ≤2px |
| reduced-motion | `prefers-reduced-motion: reduce` 下同法采集 | `animation-duration≈0.01ms`、`animations=0`，骨架保留形、不闪动 |
| 场景化空态 | 消息访客 / 我的访客 / 我的瞬间访客 / 搜索无结果 × 390+1440 × 亮暗 | spotlight 装饰层 0→1，几何 320/288/168/±102 与 spec 一致；`aria-hidden`、`pointer-events:none`、无动画 |
| 2560 超宽屏 | 1440/2560 量 `h1` 与正文首块 x/宽 | `/settings` Δ605→0（页头与正文同 56rem 居中）；`/search` 2xl 两段式（左栏 4 分栏 + 热门动态整行 4 卡，左下空白消除）；1440/390 像素不变 |
| 页头图标口径 | 截图 + computed style | 首页品牌头 ghost（2 枚：搜索/通知）；标准 PageHeader surface（hit-slop 48px≥44）；`/nearby` 枢纽偏离已修 |

### 二、鸿蒙端本轮实测（真机）

| 项 | 结果 |
|---|---|
| 氛围画布 AmbientBackdrop | 三主题 × 明暗 6/6 像素校验一致（星尘/星座/轨道/天际线、等高线/暖阳/林线、墨山/圆相/墨点）；深色可见世界层；`hitTestBehavior(None)` + `accessibilityLevel('no')`；无逐帧动画（平台适配） |
| 场景化空态 spotlight | 消息/我的访客态、我的群组空态、搜索无结果均渲染；双环为正圆（`.border()` 在 `.borderRadius()` 之前）、访客消息态氛围层可见 |
| 页头对齐 | 首页 2×ghost（无地图）；附近枢纽/附近人/附近群组 trailing = surface；与 web 移动端并排一致 |
| 搜索页三态 | 输入即搜 + Skeleton 加载 + 无结果 spotlight；结果用户行 68vp 紧凑行对齐 web；无「只有 tab 下方全空」中间态 |
| 触控热区 | 区块标题链接 `responseRegion` ≥44vp（原登记 backlog 关闭） |
| 构建 | hvigor `assembleApp`：TYPE CHECK SUCCESSFUL + BUILD SUCCESSFUL；`bun run check:theme` 四项全绿 |

### 三、待观察（未计入本轮缺陷）

- settings 2560 正文列宽 1024→896（页头/正文对齐的预期副作用）；search ≥1792 新布局需产品确认；
- 鸿蒙氛围画布多实例内存（实测 4→5 块 Canvas、PSS 218.7→330.2MB 含页面数据）与搜索 Tab 计数格式差异见 `docs/ui-improvement-handoff.md` 待做。
## 2026-10-27 补充（Round 2：整卡图片卡 / 去页面级边框 / 选中态无障碍）

**口径**：web 用 agent-browser（headless，独立 session，worktree 8889 实现环境）；鸿蒙本轮**真机不可用**
（hdc 离线；模拟器系统截图黑屏、componentSnapshot 离屏取证失败，均已复现并存档），鸿蒙侧证据为
`assembleApp` 构建日志 + uitest 布局树 + token 一致性脚本，真机像素验收清单见 ha report §7。

### 一、Web 本轮实测（改后基线）

| 项 | 方法 | 结果 |
|---|---|---|
| 整卡图片卡 | 10 核心页 × 5 视口（390/768/1024/1440/2560）× 亮暗 = 100 张矩阵 | 图片铺满整卡、无 border、圆角 20；feed 4:5、网格 3:4；顶/底遮罩覆盖作者/徽章/标题/元信息/操作行；多图首图 + 1/N；无图 fallback 主题渐变+0.08 水印+主题色文字；横向矩阵 0 控制台错误、0 横向溢出 |
| 压图文字对比度 | 卡内封面替换纯白 data-URI（最坏情况），元素「有字/无字」两帧取字形区逐像素算 WCAG | 初测发现顶部作者行不达标（昵称 2.46/时间 1.71）→ 顶部遮罩改三段 0.86/0.64@40%/transparent + 高度 128（双端）后复测达标：昵称 7.47/7.69、时间 4.89/5.04；全局最低 4.81（群名 light），feed 标题 10.70/12.14；明细 `fe/after/contrast-metrics.json`、`review/verdict-r2.md` |
| 去页面级边框 | 桌面 1440/2560 截图 + DOM 量测 | 顶栏/侧栏/主内容 border=0、bg=transparent、无圆角/投影；ambient 单实例（DOM 计数 1）；侧栏↔主内容交界无接缝；PageHeader 无硬底边线（半透明画布+blur）；移动首页品牌头/聊天头/在线条硬线移除 |
| Tab 选中态 | 浏览器 `filter: grayscale(1)` 实拍（亮/暗） | segmented 选中 = accent 实底 + ✓ + semibold；pills/underline = semibold（underline 有下划线）；灰度下选中项一眼可辨 |
| 骨架零位移 | 延迟 API 5s → 骨架矩形 vs 内容首卡矩形 | 首页 390：骨架 334×418 @(28,115) = 内容 334×418 @(28,115)；SkeletonFeed 已改整卡形状 |
| 回归 | 100 张矩阵 metrics + 39 页同口径巡检 | 0 横向溢出、0 坏图、h1 全 =1、console error 0 |

### 二、鸿蒙本轮（代码/构建/布局树，待真机像素验收）

| 项 | 结果 |
|---|---|
| 整卡图片卡 | `MomentFeedCard variant='overlay'`（首页 4:5、我的瞬间 3:4）、`NearbyImageCard mediaOverlay`（三叶 3:4）、`MediaOverlay` 原语（顶/底遮罩、fallback 渐变+0.08 水印、强遮罩徽章、白图标操作键）；布局树实测 feed 0.800、网格 0.750；无 border；多图 1/N；fallback 主题色文字 |
| 去页面级边框 | `SystemPageHeader` 去硬底边线；`DesktopLayout` 侧栏/主面板/顶栏去白浮卡、侧栏分组线删除；内容单元卡片保留并逐页登记 |
| Tab 选中态 | `TabsPillGroup` variant（segmented/pills/underline）：segmented = 实底 + ✓ + semibold；布局树可见独立 ✓ 节点 |
| 跨端 token | 新增 scrim/fallback/watermark 与 web 逐值一致（`check_scrim_parity.py` 6/6 PASS）；`check:theme` 四项全绿 |
| 构建 | `assembleApp` TYPE CHECK SUCCESSFUL + BUILD SUCCESSFUL；无 .ets 晚于构建 |
| 待真机 | 三主题×明暗矩阵、灰度 Tab、压图对比度像素实测、覆盖态双态截图、web↔鸿蒙并排 compare —— checklist 见 `ha/report.md` §7 |

### 三、去边框判定口径（本轮登记，后续沿用）

| 位置 | 判定 |
|---|---|
| 桌面顶栏/侧栏/主内容、PageHeader、移动品牌头/聊天头/在线条、群详情概览白卡 | **页面级框 → 去** |
| 设置分组 ListContainer、瞬间详情单帖卡、群详情右栏、成员胶囊、rail 卡片 | **内容单元 → 留**（浅底/投影/极浅描边，不读成整页框） |
| 消息分栏竖线 | 功能分栏，降级为 `border-subtle/40` 发丝线保留 |
| 聊天输入条/底部 dock/弹层 | 控件/遮罩层，保留 |
## 2026-10-27 补充（Round 3：内容软岛 / 页面级硬线清零 / 次级页精致化）

**范围**：Web 22 文件 + 鸿蒙 15 文件；方案见 `docs/design-system.md` §19。证据：
`.workwork/ui-polish-1026/r3/fe/{raw,compare}`、`r3/ha/{compare,interim}`。**鸿蒙真机仍离线**：
端上像素（软岛阴影/圆角/gap、按钮 hover、未读态、骨架零位移）未验证，待真机矩阵。

### 一、内容软岛（Web 实测）

| 项 | 方法 | 结果 |
|---|---|---|
| 岛形态 | DOM 抽测 + 截图 | 无 1px border；`rounded-lg`(20) + `bg-surface-island` + `shadow-xs`；`p-2`、行透明、行间 gap 2、hover 填充离边 8 |
| 暗色可辨 | 岛 vs 画布亮度比（像素采样） | vibrant 1.33 / forest 1.16 / inkwash 1.31（修复前 1.01–1.07 糊平） |
| 岛内文字对比 | 既有 token 口径计算 | light 13.5–15.5、dark 10.7–13.1；次要文字 5.3–7.6，全部 ≥4.5 |
| forest 亮色岛 | 合成实测 | 与画布同色（ratio 1.00），边界仅靠 shadow-xs；登记待产品决策是否改 `primary 92% + text 8%` |
| 暗色行透明 bug | 截图/像素 | 修复前暗色岛被不透明行盖住（ratio 1.01），已修为行透明（1.18–1.33） |

### 二、页面级硬线扫描结论（全站）

| 位置 | 类型 | 结论 |
|---|---|---|
| /me 自定义页头、他人主页分区头、群详情分区标题、搜索页头/sticky 分区、reports 过滤行 | 页面级 | **删除** |
| 聊天输入条 / 粘底操作条（border-t） | 功能线 | 保留 |
| 消息分栏竖线（border-r） | 功能分栏 | 保留（`border-subtle/40` 发丝线） |
| 表格/统计行（admin stats 等） | 数据功能线 | 保留 |
| 卡片内新手引导/演示分隔 | 内容单元内 | 保留 |

### 三、六页打磨与骨架

| 页 | 结论 |
|---|---|
| /me | 身份卡/数据列软岛；编辑/设置按钮软填底无描边；stats capsule；页头线删除；桌面版同步 |
| /me/edit | 字段收进表单软岛；输入框功能边界与错误态不变；danger 改危险软底、注销入口软岛行（二次确认保留） |
| /settings | 7 组卡全部软岛；segmented/开关/badge/退出登录收敛；页内无页面级横线 |
| /notify | 列表软岛；接受=主按钮、拒绝=软填底；未读点/分页 tabs/空态保留；16+ 行长列表仍成组 |
| /me/relationships | 列表软岛；发消息软填底；tabs/搜索框控件语言保留 |
| /search | 结果/发现列表统一软岛；最近搜索/热门话题/人物/群组/动态语言一致 |

- **N1 搜索骨架**：行高 60→64（对齐真实行）+ 分组头占位（48×16 + 24×11）；骨架→内容零位移。
- **N2 消息骨架**：移动端非分栏形态补在线条 92px 占位（与真实条几何一致），避免加载后整体下推。

### 四、鸿蒙镜像（代码/构建/布局树，待真机像素）

| 项 | 结果 |
|---|---|
| surfaceIsland | 6/6 与 web 逐值一致（`check_surface_parity.py` PASS）；`ListGroup`/`SystemCard`/`SettingsSectionCard` 软岛；ProfileIdentityCard 去框 20；stats capsule；通知容器式软岛+未读态；搜索页头/分区线清零；骨架同步 |
| 构建 | `assembleApp` TYPE CHECK + BUILD SUCCESSFUL；`check:theme` 全绿 |
| 真机 | 软岛像素/阴影/圆角/gap、按钮 hover、未读态、骨架零位移待真机矩阵（Round 13+14 同批补） |
## 2026-10-27 补充（Round 4：长尾/后台软岛化 + 交互状态/可访问性）

**范围**：Web 18 文件（+51/−48）+ 鸿蒙长尾页面（P0 原语已完成，P1/P2 镜像中）；方案见 design-system §19.5（例外清单）/ §20（交互基线）。
证据：`.workwork/ui-polish-1026/r4/fe/{raw/before-matrix,raw/after-matrix,raw/audit,compare}`、`r4/ha/{interim,compare}`。**鸿蒙真机仍离线**，端上像素待补。

### 一、长尾/后台软岛化（Web 实测）

| 页面/区域 | 结果 |
|---|---|
| 瞬间详情 | 单帖卡改内容软岛；媒体容器/九宫格/回复框去 1px 描边、保留圆角/阴影/focus-ring；统计/评论分隔发丝线保留 |
| 首页长尾 | onboarding 卡、未登录关注卡、悬浮 Tab 容器、HeroStats、GroupCarousel、NearbyUserRows 去框；整卡图片卡语言不变 |
| 群详情 | hero 封面去描边保留圆角/阴影/占位；指标/操作/成员分组与 5 个子列表按钮软岛/软填 |
| 他人主页 | 身份/数据卡与 /me 同构；私信/屏蔽提示收敛 |
| admin 10 页 | 概览身份条+9 模块卡、config 5 分区卡+保存条、stats 卡/图表容器/筛选、tags danger callout；6 张表共用 `table.ts`：外壳去描边、表头 bg-subtle+行线+行 hover 保留、行按钮软填/soft danger、390 横向滚动、空态/分页统一 |

### 二、交互状态与可访问性（独立实测基线）

| 项 | 方法 | 结果 |
|---|---|---|
| focus-visible | 键盘 Tab 逐次 + computed outline；亮/暗 | 2px solid accent（rgb(43,94,178)）；admin 表格行按钮（tab36 进入「封禁」）同 2px；moment/group/users 390 可见；skip link 首 Tab 可见 |
| hover / press / disabled | 计算样式 + 截图 | 行按钮 soft danger 背景 0.065→0.13；press scale .94–.95；disabled opacity-faint + pointer-events |
| reduced-motion | `set media reduced-motion` 遍历 | ambient 24s/36s、ping 1s、pulse 2s、hover 0.18s → reduced 下 ambient 消失、其余 1e-05s 单次、hover 1e-05s（全局 utilities 规则）。**2026-10-28 R15 起 ambient 动画默认关闭**（opt-in），本条仅适用于历史版本与 motion 显式开启页面 |
| 加载/空/错误 | 逐页核查 | moment = Skeleton；group/users = InlineLoading（理由：单实体/短列表、<1s、避免二次位移）；admin = InlineLoading + EmptyState + LoadError + LoadMoreButton；mock 后台筛选参数未实现 → 空态不可复现（已注明，未伪造） |

### 三、回归

- QA 23/23 `issues: []`、console 0；补充 16 路由 ×2 视口 32/32（0 溢出 / 0 坏图 / h1 正常 / 0 error）；
- check 0 errors 0 warnings + eslint 0 + theme 四联 OK；test 100 文件/518；build 通过。

### 四、鸿蒙（代码/构建/布局树，像素待真机）

- P0：`FocusRing`（focusBox 2vp accent + 2vp 外距，SystemButton/SurfaceIconButton/Pressable/SystemInput 接入）；`MotionUtil`（reduced 下 spring duration=0 / pressScale=1 / shimmer 关闭，原语已接）；AdminOverview 软岛。
- P1/P2：MomentDetail/GroupDetail/他人主页软岛映射（按 web 终稿值），布局树与 compare 见 r4/ha；build/check:theme/parity 全绿；端上像素待真机。
## 2026-10-27 补充（Round 5：三主题验收 + 可访问性/触控/性能质量门）

**范围**：Web 39 文件（+167/−136）+ 鸿蒙 19 文件（+72/−5）+ 文档 4（+136/−6）+ 技能 3（+35）；基线 `4c61487d`。
方法与工具：axe-core 4.10.2（`agent-browser --init-script axe.min.js` 注入）；触控扫描脚本；Performance API 采样。
**鸿蒙真机仍离线**：TalkBack / 系统 reduced-motion 开启路径 / 焦点环 / 软岛像素待真机。

### 一、三主题 × 明暗验收

| 组合 | 软岛/画布亮度比 | 说明 |
|---|---|---|
| vibrant light / dark | 1.11 / 1.33 | 未变 |
| forest light | **1.17（#E4E6E2）** | R5 决策：仅 forest light 覆写 `surface-primary 92% + text-primary 8%`（原 1.00，纸面主题画布与卡片同色，仅阴影不足） |
| forest dark / inkwash light / inkwash dark | 1.16 / 1.06 / 1.31 | 未变；inkwash light 1.06 偏弱但文字对比达标，保持 |

- 岛内文字：forest light primary 13.11:1 / secondary 6.42:1；其余组合 ≥4.5（axe color-contrast 主题扫描 36 runs 0 flagged）。
- 主题相关 axe 对比问题修复：settings「已登录」徽章、瞬间详情 tag chip、admin/入群申请状态徽章（改实底 + on-accent 字）。

### 二、可访问性（axe-core）

| 项 | 修复前 | 修复后 |
|---|---|---|
| 主扫描 50 runs（35×1440 light + 5×390 light + 10×1440 dark） | 23/50 页 0 violation；critical 3、serious 多类 | **50/50 页 0 violation** |
| 主题附加 36 runs | 4 处 color-contrast | **0 flagged** |

- 修复项：nested-interactive 7 页/51 节点（整卡改「覆盖按钮 + 行内动作 auto-lift」，卡片根不再持 button/aria-label）、
  aria-required-children 3（列表行补 `role=listitem`）、definition-list/dlitem（MetricRow 改 `div role=group`）、
  aria-prohibited-attr 13（listitem/徽章去 aria-label，改覆盖按钮或 sr-only 文本）、scrollable-region-focusable
  （admin config `pre` 加 tabindex/role=region/aria-label）、landmark（login/register/error 页补 main）、
  image-redundant-alt（头像装饰化 alt=""/aria-hidden）。
- 新增验证入口：axe 扫描脚本与基线（工具在 `.workwork/ui-polish-1026/r5/tools/axe.min.js`，页面注入即扫）。

### 三、触控目标（390×20 页）

| 项 | 修复前 | 修复后 |
|---|---|---|
| 可点元素有效热区 ≥44 | 321/465 = 69.0% | **425/466 = 91.2%** |
| 离群 | 144 | **41（全部登记例外）** |

- 新增 `.hit-slop-44` 原语（孤立图标/文本链扩 44，不占布局）；紧凑按钮视觉 ≥32 或 slop。
- 例外清单：地图 marker 17（36×53，防相邻误点）+ 地图控件 2、相邻 TagPill 22（/me/edit×16、/search×6，WCAG 24 已满足，扩 44 会强制 26px 间距溢出）、
  表单控件 34、skip link 19（聚焦展开）。鸿蒙侧 responseRegion 补 5 处，边缘 tap 实测通过；同类例外登记。

### 四、性能基线（本地 dev/mock，仅相对参考）

| 指标 | 实测 |
|---|---|
| TTFB | 5–12ms |
| FCP | 152–284ms |
| LCP | 180–436ms |
| CLS | 0–0.0195（全部 <0.1） |
| 长任务 | 0 |

结论：无修复项；关键页首屏/布局稳定性达标，记录为基线（生产环境需另测）。

### 五、修复过程中发现并修掉的回归

- **/login 横向溢出 13px**（复核 Blocker）：`.hit-slop-44::before` 的 5 个未定位 link-btn 宿主以登录页 `<main class="relative">` 为基准撑宽页面；
  修法：`.hit-slop-44:not(.absolute):not(.fixed):not(.sticky){position:relative}`（宿主自动获得定位基准，显式 absolute 不被覆盖），
  utilities 注释写明「宿主必须定位」；复验 /login 1440/390 ovf=0、28/28 hit-slop-44 路由 0 溢出、39 页回归不退化。

### 六、回归

- 39 页：主巡检 22/22 `issues=[]`、console 0；补充 16 路由×2 视口 32/32（0 溢出/0 坏图/h1 正常/0 error）。
- check 0 errors 0 warnings + eslint 0 + theme 四联 OK；build 通过；test 全量（MetricRow 契约已随语义更新）。
## 2026-10-27 补充（Round 6：图片加载管线 + 感知性能 + 搜索键盘导航）

**范围**：Web 22 文件（20 改 + 2 新增：`lib/images.ts` + 单测；+266/−31）+ 鸿蒙 15 文件（14 改 + 1 新增 `ImageUrlUtil.ets`；+196/−18）+ 文档 4 + 技能 3；总计 41 改 + 3 新；基线 `eaa3098e`（数字以复核快照为准）。
规范：design-system §20.8。证据：`.workwork/ui-polish-1026/r6/fe/{har,compare,raw/after/screens}`、`r6/ha/{interim,logs}`。
**鸿蒙真机仍离线**：流量/首屏时间/渐显像素/reduced 系统路径待真机。

### 一、图片管线

- `lib/images.ts`：仅 `images.unsplash.com` 追加/覆盖 `auto=format&fit=crop&q=78|80|82|85&w=<width>`；其他域名/本地/blob/无效 URL 原样；
  6 档预设（avatar/thumb/card/cover/hero/full）+ `presetSrcSet` + `avatarImageWidths`（32→64/96、48→96/144、xl→160）+ `fadeImage`（0.22s，reduced 1e-05s）。
- 接入 26 个 `<img>`：feed 封面/行卡、附近卡、详情大图+九宫格、群 hero、头像、通知、搜索、他人主页、rail、ImageViewer（full 1600/q85 eager）、地图图钉；
  首屏仅 feed 前 2、附近的人/附近瞬间前 2（复核 N1 已补）、详情首图、hero、Viewer eager+high，其余 lazy+async；非 unsplash 不生成 srcset；
  onerror/srcset 降级保留；静态 logo 补 `decoding=async`。

### 二、前后数据（transferSize，各 2 轮）

| 页面/视口 | before → after | 变化 | CLS |
|---|---|---|---|
| `/` 1440 | 443,364 → 168,762 | **−62.0%** | 0.0195→0.0195 |
| `/` 390 | 324,624 → 117,284 / 150,667 | −63.9% / −53.6% | 0 |
| `/nearby/people` 1440 | 108,037 → 154,305 | **+43%（清晰度收益：封面 200w→400w）** | 0 |
| `/me` 1440 / 390 | 18,679 → 10,043 / 5,596 | −46.2% / −70.0% | 0 |
| 详情 1440 | 264,510 → 59,207 | **−77.6%** | 0.0213→0 |
| 详情 390 | 93,961 → 45,051 | −52.1% | 0 |

- LCP 方向改善/持平（本地 dev 噪声、冷启动离群已在报告注明）；CLS 全部不回归（详情 0.0213→0）。
- 结论：清晰度提升 + 流量整体大幅下降；nearby 唯一上涨为「低清→清晰」的有意取舍（如需省流可对非首屏回退 thumb 档，登记备选）。

### 三、搜索键盘导航

- `/search`：↑↓ 在输入框/相关话题/结果行/最近条目间移动焦点（真实链接/按钮，focus-ring 可见），Enter 打开（实测 → /users/user_lumos），
  Esc 清空并回输入框；未引入 combobox/aria-activedescendant；Tab 顺序不变；axe 复扫 50 runs 0 violation。

### 四、回归

- axe 39 页/50 runs **50/50 0 violation（0 serious/critical）**；browser-qa 23/23 页 issues=[]、console 0；
- check 0 errors/0 warnings + eslint 0 + 主题四联 OK；test **101 文件 / 526 用例**；build 通过。

### 五、鸿蒙镜像（代码/构建/布局树，像素待真机）

- `ImageUrlUtil.ets`：与 web 同 host/参数规则（w/auto=format/fit=crop/q=78），其他域名原样；15 处接入（卡片/详情/头像/缩略图/通知）；
  宽度档对齐（首屏 1080/大图、卡片 900:800、头像 2x）；首屏前 2 优先、LazyForEach 离屏不创建（ArkUI 无 fetchpriority/lazy，登记平台差异）；
  高频图占位 + onComplete 渐显 200ms（reduced 直接显示）；失败 fallback 保留；build/check:theme/parity/布局树全绿。
## 2026-10-27 补充（Round 7：微动效与状态反馈）

**范围**：Web 16 文件（14 改 + 2 新增 `lib/motion.ts` + 单测；+184/−37）+ 鸿蒙 16 文件（+491/−30）；基线 `6d292e98`。
规范：design-system §20.9。证据：`.workwork/ui-polish-1026/r7/fe/{compare,raw}`、`r7/ha/{interim,logs}`。
**鸿蒙真机仍离线**：动效手感/中间帧像素/reduced 系统开启路径待真机。

### 一、动效实现

| 项 | 实现 | reduced 行为 |
|---|---|---|
| 页面进场 | `RoutedContentViewport` afterNavigate 仅 `nav.type!=='enter'`（首屏不播护 LCP；popstate 播）；内容层 opacity 0→1 + translateY 4px，180ms | 不播（无类/无事件） |
| 骨架→内容 | home/notify/messages/search/admin-users `contentFade`（仅实际展示骨架时、缓存命中不播） | 直接显示 |
| Toast 退场 | 每条 `out:toastExit`（fade+y −8px，150ms）+ 容器常驻（最后一条可退）；空 aria-live 无噪音 | 立即移除 |
| 状态 pop | 点赞/收藏/关注/加入 11 处（MomentCard/MomentPostBody 点赞收藏评论赞/FollowButton/JoinButton/群详情加入/鸿蒙 11 处）；仅激活方向，点击 nonce 驱动 | 无 class/无事件 |
| 评论新增 | 仅本次新增行 fade+6px（160ms；600ms 标记清除） | 跳过 |

- reduced 全矩阵：normal vs reduced 对照截图与 computed（`cst-page-enter` 0.18s vs 无；`cst-state-pop` 0.22s vs 无；toast 30ms 仍存在→300ms 移除 vs 30ms 已 0）；
  JS 路径均走 `prefersReducedMotion()` 判断，无动画类/定时器残留。

### 二、性能红线

| 指标 | 结果 |
|---|---|
| LCP（dev） | home 560/412、nearby 628/276、detail 796/616、search 640/492（同 r6 量级；首屏无进场动画） |
| CLS | home 1440 0.0195（与基线一致）、390/其它 0；search 390 0.0995（既有 discovery 位移，非本轮） |
| 长任务 | 0 |

### 三、回归

- axe 39 页/50 runs **0 violation**；browser-qa 23/23 页 issues=[]、console 0；
- check 0 errors/0 warnings + eslint 0 + 主题四联 OK；test **102 文件 / 540**；build 通过。

### 四、鸿蒙镜像（代码/构建/布局树）

- `MotionUtil` 扩展为唯一动画入口：`contentEnter`（180ms）、`statePop`（220ms，1→1.15→1，keyframeAnimateTo 两段）、`popScale`、`enterOffset`；reduced 直接终态；
- 内容进场 10 处（Home 冷启动跳过、tab 切换/刷新重播、缓存命中不播；触发/跳过条件见 ha report §2 表）；状态 pop 11 处，旧手写 150ms/1.3 模式全部替换；
- 无新增 token；build/check:theme/parity/布局树快照正常。
## 2026-10-27 补充（Round 8：媒体占位/降级 + 搜索 URL 状态）

**范围**：Web 12 文件（10 改 + 2 新增 `lib/search-url.ts` + 单测；+122/−41）+ 鸿蒙 7 文件（+212/−67）；基线 `1bdf0b5e`。
规范：design-system §20.10；证据：`.workwork/ui-polish-1026/r8/fe/{raw,compare}`、`r8/ha/{interim,logs}`。
**鸿蒙真机仍离线**：占位/渐显/失败像素与慢网表现待真机。

### 一、媒体占位与降级

- Avatar：占位层始终渲染（有 name 首字母 / 无 name UserRound，`aria-hidden`）+ 图片 absolute 覆盖 + `fadeImage` 渐显；失败保留占位不闪烁；decorative/alt 语义不变、无布局变化。
- 统一 `.media-placeholder` 主题渐变占位：群封面、通知缩略图、搜索缩略图、rail thumb、用户主页瞬间、详情封面与九宫格、群 hero；有 Skeleton 列表不叠加。
- **慢网实测**（延迟图片 3.5s）：4 页 × 390/1440「加载中 vs 完成」——加载中无纯灰圆/灰块，占位可见，完成后渐显；无 CLS。
- 占位文字对比（accent-bg 上，text-primary）：vibrant 11.75/9.25、forest 11.58/10.11、inkwash 10.21/8.49（均 ≥4.5；text-secondary 在 inkwash 仅 4.01/4.26 故不用）。

### 二、搜索 URL 状态（`?query=&tab=&tag=`）

| 场景 | 结果 |
|---|---|
| 深链 `/search?query=咖啡` | 恢复 query+tab+tag，执行搜索（**仅 1 组请求**，无 discovery 额外请求） |
| 输入防抖/联想 | 不写 URL（避免历史污染） |
| Enter/选最近·热门/点 tag/切 Tab/Esc | `replaceState` 同步，history.length 不变 |
| 刷新 / 前进 / 后退 | 恢复（popstate 也只 1 组请求） |
| 非法 tab / 空 query | tab→all；空 query 清空全部参数回发现态 |

### 三、回归

- axe 39 页/50 runs **0 violation**；browser-qa 23/23 页 issues=[]、console 0；
- LCP 408/228（home）、324/208、608/220、700/144（1440/390）；CLS home 0.0195 持平、其余 0/0.0025/0.0077（search 390 既有 0.0995 降至 0.0077）；0 长任务；
- check 0 errors/0 warnings + eslint 0 + 主题四联 OK；test **103 文件 / 546**；build 通过。

### 四、鸿蒙镜像（代码/构建/布局树）

- `SystemAvatar`：占位层始终渲染（有 name 首字母 trim+slice(0,1) / 无 name 人形图标，accentMuted 底 + textSecondary 字）+ Image 覆盖 + onComplete 渐显（reduced 直接显示）+ onError 保留占位；decorative/alt/尺寸不变；
- 通知头像改 SystemAvatar（相邻含姓名时 decorative）；缩略图 6 处统一占位 + fade + 失败保留；群 hero 渐变登记为已有意义占位；搜索 URL N/A；
- build 断言无 `.ets` 晚于构建；check:theme/parity/6 页布局树正常。
## 2026-10-27 补充（Round 9：页头滚动/SPA 焦点播报/回顶/reflow）

**范围**：Web 7 文件（5 改 + 2 新增 `BackToTop.svelte`/`route-announcer.ts`，+104/−10）+ 鸿蒙 5 文件（+195/−9）；总计 17 修改 + 3 新增（+400/−21）；基线 `86705ced`。
规范：design-system §20.11；证据：`.workwork/ui-polish-1026/r9/fe/{compare,raw}`、`r9/ha/{interim,logs}`。
**鸿蒙真机仍离线**：回顶出现时机/位置/手感/遮挡、reduced 显隐待真机。

### 一、页头滚动感知（Web）

- 顶部（scrollTop ≤4px）：透明（bg rgba(0,0,0,0)、无 border/shadow/blur），不再有白带；
- 滚动 >4px：`surface-page 78% + blur(16px) saturate(1.4)` + 细底边 + elevation，过渡 150ms（reduced 1e-05s）；
- 三主题 × 亮暗矩阵数据一致（top 透明 / scrolled 玻璃）；页头滚动过程 **0 layout-shift**；滚动回顶恢复透明；18 处 PageHeader 调用无需改。
- **修复既有缺陷（复核 N1）**：`SplitPageLayout` 桌面 3 分支 header 外层缺 sticky（`shrink-0` 包裹高度=header 高 → 内部 sticky 无行程），`/notify` 1440 滚动时 header 随内容滚出；
  给外层加 `sticky top-0 z-sticky`（保留 ContentColumn 对齐）后复验：/notify 1440 scroll 200/400 header top=64 吸顶 + 玻璃态可见，回顶恢复透明；
  /search /settings 1440、390 /notify 无回归，layout-shift 不变。

### 二、SPA 焦点与播报（Web a11y）

| 场景 | activeElement | announcer |
|---|---|---|
| 首屏 | BODY | 空（不播） |
| 导航（首页→附近的人） | main#main-content | 「附近的人」 |
| 后退 / 前进 | main#main-content | 「首页」/「附近的人」 |

- 焦点程序化（preventScroll、outline none），skip link 首 Tab 仍可用、Enter 后焦点 main；不聚焦 h1（避免与 announcer 重复播报）；
- announcer `aria-live=polite`/atomic、1.5s 去重。

### 三、回到顶部（Web）

- 滚动 >1.5 屏出现 44px 圆钮（桌面 bottom-6、距 MockBadge 28px；移动 bottom-24、距底栏 14px）；点击平滑回顶（reduced 直接跳），19ms 内隐藏（<200ms 防闪烁）；键盘可达、不可见移出无障碍树。

### 四、Reflow（Web）

- 320px × 34 页 + 200% 文本缩放（root 32px）× 8 关键页：documentElement/main 横向溢出 = 0；仅装饰 ambient SVG 超出被裁剪。

### 五、回归

- axe 39 页/50 runs **0 violation**；browser-qa 23/23 页 issues=[]、console 0；CLS home 0.0195 持平、notify 0.0069、me/detail 0；0 longtask；LCP 288–644ms；
- check 0 errors/0 warnings + eslint 0 + 主题四联 OK；test **103 文件 / 546**；build 通过。

### 六、鸿蒙镜像（代码/构建/布局树）

- TopBar 滚动玻璃 **N/A**：`grep -rn '.sticky('` = 0，所有 TopBar 在滚动容器外、内容不穿过页头（依据+复现写入 ha report）；
- 回顶：新增 `BackToTopButton.ets`（48vp、ARROW_UP、surface+hairline+shadow、opacity 180ms via MotionUtil/reduced 直接、不可见禁触+移出无障碍树、label「回到顶部」）；
  Home/Nearby/Notification/Search/MomentsFeed 5 页接入（阈值 1.5×视口高、scrollTo 300ms/reduced 0ms、右下避底栏）；
- SPA 焦点/TalkBack、320/reflow 登记 N/A；build 断言无 .ets 晚于构建、check:theme/parity/2 页布局树正常（搜索/通知/瞬间墙回顶未稳定端上触发，非崩溃，登记验证限制）。
## 2026-10-27 补充（Round 10：聊天滚动策略 + 回底/新消息计数）

**范围**：Web 4 文件（chat.svelte.ts/ChatMessageList/ChatView/GroupChatView，+120/−14）+ 鸿蒙 2 文件（1 改：ChatPage +75/−38；1 新：`ChatJumpToBottomButton.ets`）+ 文档 4 + 技能 3；总计 12 改 + 1 新（+291/−57）；基线 `3d102907`。
规范：design-system §20.12；证据：`.workwork/ui-polish-1026/r10/fe/{compare,raw}`、`r10/ha/{interim,logs}`。
**鸿蒙真机仍离线**：上滑不跳/计数/按钮位置/键盘遮挡/150ms 手感待真机；聊天页布局树受登录态限制（游客无会话）。

### 一、滚动策略（Web）

| 场景 | 行为 |
|---|---|
| 初始/切会话 | 直接回底（无动画） |
| 自己发送 | 始终滚底（发送反馈） |
| 近底部（≤120px）收新消息 | 自动滚底（smooth；reduced auto） |
| 上滑（>120px）收新消息 | **不跳转**、计数累加、显示回底按钮 |
| 分页加载更早 | prepend + 视口保持（现有逻辑保留） |
| 会话切换 | 计数/按钮状态清零 |

实测矩阵（私聊/群聊 ×1440/390，WS 注入）：上滑 dist500 收 1 条 → scrollTop 完全不变；批量 2→3、120→「99+」；点击回底 dist0/清零/隐藏；底部注入自动滚；自己发送(dist450)→dist0；reduced 回底 18ms；上滑注入 3 条 CLS 0。

### 二、回底按钮（Web）

- 44px、距底 >200px 显示、right-14 bottom-3（与 dev MockBadge 间距 12px、距输入栏 35px，无重叠）；仅箭头 / 「N 条新消息」（>99→99+）；
  `aria-live=polite`、aria-label 与文本一致；150ms in/out（reduced 0）；键盘 Shift+Tab 可达 + Enter 回底；回底后隐藏。

### 三、markRead 延后

- 移除 WS 即时已读；仅初始/近底部/点回底补标（1s 节流）；上滑期间与离开页面不补标；切会话计数/状态清零。

### 四、回归

- axe 39 页/50 runs **0 violation**；browser-qa 23/23 页 issues=[]、console 0；CLS 0；check 0/0；test **103 文件/546**；build 通过。

### 五、鸿蒙镜像（代码/构建/布局树）

- 新 `ChatJumpToBottomButton.ets`：48vp、ARROW_DOWN、count>0 徽标（99+）、opacity 150ms via MotionUtil/reduced 直接、不可见禁触+移出无障碍树、
  label「回到底部 / 回到底部，N 条新消息」；ChatPage（私聊+群聊共用）ListScroller + `onScrollIndex` 末尾可见近似（无距底像素 API，平台差异登记）；
  仅近底自动滚/markRead、上滑计数不跳、自己发送/初始/分页保持；旧 78% 胶囊删除；build 断言无 `.ets` 晚于构建、check:theme/parity 正常。

## 2026-10-27 补充（Round 11：UI 质量门禁脚本化）

**背景**：r5 的 axe/触控检查此前是一次性会话脚本（未入库）；本轮固化为仓库命令，后续每轮可重复跑。
**范围**：frontend 依赖 + 脚本 + docs + skill；基线 `9245d736`；未 commit。

### 命令

| 命令 | 作用 | 失败条件 | 输出 |
|---|---|---|---|
| `bun run audit:a11y` | axe-core 扫描全部桌面页（默认 1440，39 页：QA 19 + 审计扩展 17 + 详情 3；详情 ID 取不到则 36） | serious/critical > 0、axe 未注入、页面加载失败 | `.workwork/browser-check/a11y-<ts>/` |
| `bun run audit:a11y -- --mobile` | 追加 390×844 5 页（首页/附近的人/搜索/设置/通知） | 同上 | 同上 |
| `bun run audit:a11y -- --reduced` | reduced-motion：关键类残留 + 非允许 CSS 动画 >20ms | 有残留/长动画 | `raw/reduced.jsonl` |
| `bun run audit:touch` | 390×844 触控有效热区，**默认全量页面**（QA 19 + 审计扩展 17 + 详情页，最多 39 页），对照 allowlist | 未登记离群、页面加载失败 | `.workwork/browser-check/touch-<ts>/` |
| `bun run audit:touch -- --baseline` | 仅 r5 基线 22 页（快速/对照） | 同上 | 同上 |
| `bun run audit:keyboard` | 列表键盘导航：消息会话列表 ↑↓ + 搜索框 ↓ 进首行、/notify ↑↓、/search 结果候选 ↑↓、/settings 分段控件（主题/明暗）←→↑↓ + Home/End、/me/relationships 搜索框 ↓ 进首行 + 行 ↑↓（14 条断言） | 任一断言失败、未登录、候选不足 | `.workwork/browser-check/keyboard-<ts>/` |
| `bun run audit:permission` | 权限态：QA 普通账号打开 /admin/users（正文无访问权限、岛「管理后台 / 需要管理员权限」、无平台管理语境/返回概览/模块导航）；切换 admin 后恢复模块语境与后台工具（11 条断言） | 任一断言失败、登录失败、后端不可达 | `.workwork/browser-check/permission-<ts>/` |
| `bun run audit:ui` | browser-qa --mobile + a11y + touch + keyboard + permission | 任一子检查失败整体 exit 1 | 五个报告路径 + 摘要 |

参数：`--base`、`--session`、`--theme vibrant|forest|inkwash`、`--mode light|dark`、`--reduced`、`--mobile`、`--limit <n>`（调试）、`--allowlist <path>`（touch，负向验证用）、`--help`。

### 我的分享页（/me/shares）

Web 端分享管理页（对齐鸿蒙/Android「我的分享」）：类型 Tab（全部/瞬间/用户/群组/位置）+ 列表（预览、有效/已失效状态、复制链接、撤销确认）+ 空/加载/失败/鉴权四态；消费 `share/fetch_created` 与 `share/revoke`（spec `api_spec_share.md`），入口在设置页「隐私与安全」。

接入门禁基线（worktree 独立环境 8889，种子 `share_seed_1`）：

- `audit:a11y`：39 页 / 788 元素，**0 violation**（含 /me/shares）→ PASS；
- `audit:touch`：39 页 / 788 元素 / 分母 728、≥44 通过 691、登记例外 37、覆盖率 94.9%、未登记离群 0 → PASS（行内「复制链接/撤销」28px 视觉高 + `hit-slop-44` 命中区）；
- 单元测试：`lib/shares.test.ts`（状态同口径、分享链接拼接、类型文案）3 项通过。

### 基线（8898 worktree / 2026-10-27）

- a11y：5 页抽样 0 violations（vibrant light；forest dark 3 页 0）；`--reduced` 5 页 0 异常；
- touch：18 页全量 447 元素 / 分母 419、≥44 通过 378、登记例外 41（全部命中 r5 例外）、排除表单/skip link 28、覆盖率 90.2%、未登记离群 0；
- 负向验证：DOM 注入无 alt 图片 + 无名称按钮 → axe `image-alt`/`button-name` critical，脚本 exit 1；临时移除 TagPill allowlist 规则 → touch 未登记离群，exit 1（临时文件已删除，未改仓库）。

### allowlist 维护

- 文件：`frontend/scripts/ui-quality-touch-allowlist.json`；每条规则 = `id` + 稳定 `selector` + `reason`（可选 `exclude: true` 表示不计入分母）；
- **禁止**写入 nth-child / 纯坐标 / 易漂移选择器；优先 `.marker-hit`、`[role=...][aria-label=...]` 这类语义/稳定类；
- 新增例外前先修样式（`hit-slop-44` / 提高视觉尺寸）；确需例外时同步更新本文件与本文登记表，并在 PR/轮次报告中说明；
- 表单控件与 skip link 为 `exclude`（r5 口径，不计入 44 门槛分母）。

### 注意

- 脚本使用独立 session（`hotspot-audit-*-<pid>`），结束时自动关闭；不要与交互会话混用；
- `--limit` 仅调试用；正式门禁不带；输出目录带时间戳，可重复运行；
- 脚本依赖 dev 环境与 agent-browser，**不加入 `check` 链**（check 保持静态检查）；
- 鸿蒙端无浏览器脚本，对应检查仍走 build/check:theme/parity/布局树（见 harmonyapp/AGENTS.md），本门禁为 Web 侧。

### 触控全量收尾修复（2026-10-27）
默认门禁已切到全量页面；此前 `--full` 暴露的 r5 未覆盖离群已全部按 ≥44 修复（视觉尽量不变、无布局位移、无相邻重叠）：
| 位置 | 修复前 | 修复后 | 方式 |
|---|---|---|---|
| /admin/audit 表格文字链（5+） | 22×15 → eff 41 | 22×19 → eff 45 | hit-slop-44 + py-0.5 |
| /admin/stats 明细按钮（2） | 42×23 → eff 23 | 390 下 44×44（桌面不变） | max-sm:min-h-11/max-sm:min-w-11 |
| /admin/stats 热力聚合点（2） | 28×28 → eff 28 | 28×28 视觉不变 → eff 54 | hit-slop-44 |
| 聊天头部整行按钮（2） | 304×36 → eff 36 | 304×36 视觉不变 → eff 48 | hit-slop |
| /share 分享 CTA | 106×40 → eff 40 | 106×40 视觉不变 → eff 52 | hit-slop |
| 404/错误页按钮（3） | 40 高 → eff 40 | 40 高视觉不变 → eff 52 | hit-slop |

全量结果：8898 touch 35 页、8888 待复跑；详见 R11 report.md。

## 2026-10-27 补充（Round 12：主题矩阵 a11y 收口 + on-soft 状态文字）

**背景**：r11 门禁默认只扫 vibrant light；专项矩阵发现 forest light / vibrant dark / inkwash dark 等主题下「tint 软底 + 同色语义文字」有 serious color-contrast。修复采用语义 on-soft 文字 token，背景 mix 不动。

### 矩阵命令

- `bun run audit:a11y -- --matrix`：3 主题 × 2 明暗 × 桌面全量页面（35–38）+ 移动 5 页；聚合 report.json（matrix：每组合 pages/impact/errors）与 summary 矩阵表；serious/critical>0、axe 错误/加载失败 → exit 1。
- 耗时：单 worker 约 25–30min；`--parallel 2` 约 15–20min（各 worker 独立 session/输出文件）。合并前专项门禁，**不进 audit:ui 默认**（默认仍 vibrant light）。
- 快查：`--only /admin/reports,/me/edit --limit 2`（定向路由 + 每组页数），`--limit`/并行仅调试/专项。

### 修复（全站同类组合，非逐页 hack）

- 新增 `--cst-text-{accent,status-online,status-warning,status-danger}-on-soft` = 语义色 80% + text-primary 20%；registry 注册 `text-text-*-on-soft`；
- 替换全站「tint 软底 + 同色文字」：TagPill 激活、admin pending/已确认/警告徽章、后台行内危险按钮（ROW_BTN_DANGER）、确认/举报/Toast/危险菜单项、资料卡徽章、TabBar 激活等（35 文件；含 hover/高亮态写法 `text-status-* hover:text-text-status-*-on-soft`）；
- 背景 token/mix 不动；before→after 对比度（最差软底，含 danger /50）：vibrant light 5.33、vibrant dark 6.64、forest light 5.68、forest dark 5.83、inkwash light 5.18、inkwash dark 6.12（全部 ≥4.5）。
- 鸿蒙：`ColorConfig` 新增 4 个 OnSoft 字段（同 80/20、palette 不变），`harmonyapp/scripts/check_status_parity.py` 断言双端 hex 与对比度。

## 2026-10-28 补充（Round 13：全站视觉改版——锚点/同轴/安静动作）

**范围**：Web 全站（外壳、认证、首页/附近/搜索、资料域、消息/通知、详情页、后台、地图）。方案与规则：`docs/design-system.md` §21 / skill `hotspot-frontend-style`「Round 13」/ `hotspot-frontend-layout`「内容轴」；本轮工作区证据根：`.workwork/ui-review-r13/`（before 基线 / after-<模块> / after-full 全量矩阵 / critique-design.md 独立评审 / DESIGN-SPEC.md）。
**基线**：`9fc07a3b` + R12 未提交改动（状态色 on-soft 与主题矩阵门禁随本轮一起入库）。
**鸿蒙**：本轮只做前端（用户指定）；R12 已同步的 on-soft token 与矩阵门禁不变，鸿蒙侧无新增改动。

### 一、方法

1. **基线取证**：3 主题 × 明暗 × 桌面 1440 / 平板 768·1024 / 移动 390 × 登录/访客/管理员三态，共 528 张（`before/`；含 detail/查询态/空态补充 `extra/`）。
2. **独立评审**：另起只读评审代理通读矩阵 + 关键处像素实测 + 源码定位，输出 `critique-design.md`（P0 2 项 / P1 9 项 / P2 29 项，含可执行改法），Lead 逐项派单到模块。
3. **并行实施**：6 个模块负责人（外壳/信息流/资料/消息/详情/后台）按 `DESIGN-SPEC.md` 与评审清单改造，Lead 提供共享原语（MetricRow strip、SectionHead、EmptyState、NeedsAuthNotice、Button soft、图片卡文字层级、Confirm/Report 弹层）。
4. **验收**：全量矩阵重拍（`after-full/`）与 before 同口径对比；check/test/build；axe 主题矩阵；390 触控；文档与 skill 登记。

### 二、关键改造（按母题）

| 母题 | 落地 |
|---|---|
| 一个锚点 | `IdentityHero`（/me、/users、移动资料页）——封面 132/92 + 头像压封面 + 桌面两栏（左身份/右指标+动作），1024/1440 不再右半空；`/settings` 改单列分组（标题描述在上、软岛在下）；`/nearby/groups` 精选卡降高 192 + 右面板两栏；`/me/groups` 图片网格改横排列表限宽；关系/搜索/举报行补「第二信息位」 |
| 同一张卡 | 全站图片卡统一：标题 `text-base sm:text-lg`、作者行头像 24–32 + 昵称 14、meta 12、动作计数 12 tabular、比例移动 3/4 / ≥600 4/5；MomentCard / HomeFeedItem / UserCard / GroupCard / 我的瞬间 全量对齐 |
| 一条轴 | `/search` 删自设 max-w（标题 284 = 正文 284，修前 +116px）；`/admin` 概览卡片 284 = Tab 栏；`/me` 身份卡与正文同轴；`/moments/[id]` 粘底条与帖子卡逐 px 对齐；后台/详情页统一满宽 + page gutter |
| 安静动作 | `ui/button variant="soft"` 成为唯一安静次级动作（编辑资料/设置/发消息/私信/拒绝/新会话/全部已读/表格行内）；`FollowButton`/`JoinButton` 两态收敛为 surface-accent + soft；描边只留筛选 chip 与功能边界 |
| 指标与分区 | 灰药丸指标块全量替换为 `MetricRow strip`（附近枢纽/资料页/群组详情/后台 KPI/stats）；分区标题统一 `SectionHead`（icon + 标题 + count + 查看全部；rail 变体） |
| 空态/访客 | `EmptyState` 升级（64px 软底图标砖 + 14 semibold 标题 + 12 描述 + extra 建议 chips）；`NeedsAuthNotice` 升级为访客引导面板（3 条价值点 + 主/次 CTA），/me、/messages、/notify、me 子页统一 |
| 外壳/认证 | 登录/注册桌面双栏品牌页 + `/register` 深链（修外部 404）；404 品牌化（路径 sr-only）；分享页挂氛围画布；侧栏分组/选中态、移动底栏选中态与 FAB 光晕；地图左面板悬浮岛 + 类型图标砖 + 图例 + 移动面板收敛 |
| 消息/通知 | 聊天页统一页面画布/内容软岛、气泡/日期分隔/输入条精修、空会话面板（引导 + 最近 3 条建议）、窄平板 ?peer= 深链修复；通知未读条 + 成对动作（接受 primary / 拒绝 soft）+ 右 rail MetricRow strip |
| 管理后台 | 概览真仪表盘（KPI 行 + 9 模块卡 + 举报待办角标 + 最近审计活动）；10 页统一工具栏/表头/行 hover/行内动作；枚举中文化、目标列链到内容、audit 列折叠、stats 筛选标签化、config 布尔统一 Toggle |
| 详情 | 瞬间详情帖子卡与评论层级重排、移动端动作行去重、粘底条同轴；群组详情 hero 层级、指标 strip、群公告摘要行、右 rail 动作重排、审核中状态 bug 修复 |

### 三、评审 P0/P1 关闭情况

- P0-1 设置页主题/地图源 segmented 文字截断：`TabBar` segmented 标签 `whitespace-nowrap` + ✓ 绝对定位 + 选中项隐藏 swatch；设置页整行宽度 —— 已修（1440/768/1024 × 三主题复验）。
- P0-2 访客 /messages 白色实底页头横带：根因是 messages 页显式 `!bg-surface-primary`，访客分支去掉后与连续画布一致 —— 已修。
- P1-1 次级动作三形态 → soft 唯一形态（`FollowButton`/`JoinButton`/rail/关系/通知/后台）—— 已收敛。
- P1-2 内容轴漂移 → search/admin/me/详情 全部同轴 —— 已修。
- P1-3 通知接受/拒绝权重 → primary + soft，移动端行尾同列 —— 已修。
- P1-4 宽容器空岛 → IdentityHero 两栏 / settings 单列 / 精选卡两栏 / 行第二信息位 —— 已修。
- P1-5 附近群组首屏 → 精选卡降高 + 两栏，网格首行信息可见 —— 已修。
- P1-6 移动瞬间详情动作重复 → 移动只留粘底条 —— 已修。
- P1-7 自己的内容无管理入口 → `ProfileMomentTile`/`ProfileGroupTile` 加 `…` 菜单（编辑/删除/退出群组 + ConfirmDialog）—— 已修。
- P1-8 后台表格问题 → 列优先级折叠/操作列表头/枚举中文/目标链接/stats 筛选标签/config 布尔 Toggle —— 已修。
- P1-9 1024×768 断点：宽平板移除 pb-28（/messages 内容盒 669→665 撑满）、首页操作行不再被 dock 遮挡 —— 已修。

> 逐条证据见 `.workwork/ui-review-r13/after-*` 截图与各模块交付说明；未关闭项见下方「未完成」。

### 四、门禁（最终态）

- `bun run check`：0 error / 0 warning，eslint + theme 四联全 OK。
- `bun run test`：112 files / 588 tests 全绿（含本轮新增 IdentityHero / ProfileCompleteness / AdminModuleCard / deep-link / ChatEmptyPanel / NeedsAuthNotice / MetricRow strip 等契约测试）。
- `bun run build`：通过（`vite build` + adapter-static，7.6s）。
- `bun run audit:a11y -- --matrix --parallel 2 --only '<11 条代表路由>' --base …`：**90 页 × 6 组合（vibrant/forest/inkwash × light/dark）全部 0 违规（serious/critical/moderate/minor 均为 0，0 加载错误）**；命令与原始报告见 `.workwork/browser-check/a11y-20261028-030606/`。
  详情页种子 ID 在 mock/空库环境不可发现，本轮用 `AUDIT_DETAIL_MOMENT/USER/GROUP` 环境变量兜底（脚本已支持）。
- `bun run audit:touch`（390×844）：**38 页 / 826 元素 / 计入分母 742 / ≥44 通过 695 / 登记例外 47 / 覆盖率 93.7% / 未登记离群 0 → PASS**（`.workwork/browser-check/touch-20261028-032912/`）。触控修复：admin/reports 目标链接加 hit-slop-44+py-0.5、share CTA 加 hit-slop、瞬间详情作者头像按钮加 hit-slop、群详情退出按钮加 hit-slop。
- 视觉矩阵：`after-full/` 与 `before/` 同口径（528 张）逐页对比，全部图片有效（无空图/主题错位，脚本校验通过）。

### 五、未完成 / 后续

## 2026-10-28 补充（Round 16：运行时响应 / 消息页 / 导航可读性）


**范围**：Web 前端 30 文件（24 改 + 4 新：`ChatColumn.svelte`、`nav-preload.ts`、`nav-preload.test.ts`、
`ChatMessageList.test.ts`）+ 文档 4 + skill 3。基线 `d311819b`。方案契约见 `docs/design-system.md` §21.12；
证据根 `.worktree/r16-runtime-polish/.workwork/`（perf / messages / nav / audit / lead）。
**触发（用户原话）**：「整个页面反应都慢一拍」「特别的消息页面现在看起来明显很奇怪」「侧边栏的 hover 效果
也太不明显，对色弱、色盲的用户很不友好」，要求「不减少特效」地优化。

### 一、根因（可复现）

| 假设 | 实测结论 | 证据 |
|---|---|---|
| 特效拖慢 GPU | 否（R15 已治理；本轮内容页 animation=0、longtask=0、滚动 60fps） | lead/after |
| 单次交互慢 | 否：Event Timing INP click 16–64ms、hover 24ms、键盘 24–48ms；弹窗 10ms | audit §3 |
| **dev 首访路由按需编译** | **是**：冷路由 58–900ms（页面 + 依赖 transform），warm 8–37ms；生产同路由 8–49ms | perf before/after |
| **页面进场从 opacity:0 起 180ms** | **是**：点击后先空白一拍再淡入，warm 导航「可见」= DOM + 180ms | perf |
| **全局 scroll-smooth** | **是（间接）**：把任何 scrollTop 赋值/无参 scrollTo 动画化 **766–768ms**，破坏滚动恢复/回底 | perf scroll-exp |
| 消息页顶部锚定 + 228px 死空白 | **是**（存量 R13）：短会话最后气泡底 612 / 输入条顶 840 | audit P1-4 |
| 消息页「没有更多了」噪音 | **是**（存量）：未分页会话顶部即渲染 ListEnd | audit P1-5 |
| 消息三列不同轴 | **是**：1440 消息 852@576 / 输入 768@618 / 群聊头 768@618（每侧差 26px）；1920 差 128px/侧 | messages before |
| 侧栏 hover 太淡 | **是**：旧 token 9% text-primary 混 surface-primary，hover 底/画布仅 1.07–1.19:1 | nav before |
| 全站 button 无 pointer 光标 | **是**：侧栏/顶栏/TabBar computed cursor=default（只有 card-hover 等少数是 pointer） | audit P2-1 |

### 二、整改与实测（dev worktree 8898、1440×900、mock）

| 项 | 改前 | 改后 |
|---|---|---|
| 关系页导航 click→DOM / click→完全可见 | 390.9 / 532.4ms | **29.9 / 127.6ms** |
| 通知 click→DOM / 完全可见 | 288.5 / 461.8ms | **26.9 / 167.4ms** |
| 设置 click→DOM / 完全可见 | 454.5 / 598.1ms | **31.7 / 133.6ms** |
| 服务端路由模块 transform（冷） | 58–720ms | **3.3–9.6ms**（warmup 生效） |
| 页面进场 | 180ms / opacity 0 / 4px | **120ms / opacity 0.6 / 2px** |
| 骨架→内容 fade | 150ms | **110ms** |
| main scrollBehavior | smooth | **auto**（程序化滚动即时；回顶仍显式 smooth） |
| 首页 will-change 元素 | 12 | **0** |
| 生产构建（本地静态+真实后端）导航 click→DOM / 完全可见 | 5–49ms / +180ms | **5–34ms / 148–180ms**（含 120ms 进场） |

- 预取：hover 350ms 未点击时已请求目标路由模块；reload 后 7s 内空闲预取 6 个常用路由完成；
  `preloadCode` 不执行 load，无额外 API 请求；`saveData` 跳过。
- 消息页：三列 1303 全部 x=576/w=715、1440 全部 x=576/w=852、1920 全部 x=730/w=1024（±1px）；
  短会话底对齐（最后气泡距输入条 27px）；短会话无「没有更多了」；气泡正文 12→14px、时间戳 10→11px；
  自己气泡正文/时间戳对比度 5.76–7.60、对方 12.5–15.7 / 5.36–8.84（改前 3.97 不达标）；日期标签去胶囊。
- 侧栏：普通文字 4.93–8.45、hover 文字 10.28–12.05、选中文字 8.61–12.05、选中图标/指示条 3.73–5.55；
  hover 底/画布 1.17–1.25、选中 1.27–1.33（旧 1.07–1.19 / 1.13）；灰度 L* 梯 hover→选中 4.3–6.8，
  选中另有指示条 + 内缘描边 + semibold + 描边粗细 4 项非颜色信号（灰度截图 `nav/after/v2-sidebar-contactsheet-all.png`）。
- 光标：`base.css` 全局补 `button:not(:disabled)/[role=button] → cursor:pointer`（内容页实测 pointer）。

### 三、门禁（全绿）

| 检查 | 结果 |
|---|---|
| `bun run check` | **0 error / 0 warning**（svelte-check + eslint + theme 四联 OK） |
| `bun run test` | **117 files / 631 tests 全绿**（安静环境 128s；含新增 nav-preload 8 条、ChatMessageList 契约、motion CSS-JS 同源断言） |
| `bun run build` | 通过（13.6s，adapter-static） |
| `bun run audit:a11y -- --base 8898 --mobile` | **40 页 / 0 违规（minor/moderate/serious/critical 全 0）/ 0 加载错误 → PASS** |
| `audit:a11y -- --matrix --only /messages,/me --limit 2` | **12 页 × 6 组合（3 主题 × 明暗）0 违规 → PASS** |
| `bun run audit:touch -- --base 8898` | 35 页 / 890 元素 / 计入分母 810 / ≥44 通过 763 / 登记例外 47 / **未登记离群 0 / 覆盖率 94.2% → PASS** |
| `bash scripts/browser-qa.sh --base 8898 --mobile` | **23/23 页 issues=[]**（0 横向溢出/0 坏图/0 控制台错误） |
| 截图矩阵 | 消息 1303/1440/1920/390 + 亮暗 + 三主题；侧栏三态 × 6 组合 + 灰度；证据在 `.workwork/{messages,nav,lead}/` |

### 四、独立审计发现（**未关闭**，超出本轮用户反馈范围，登记 backlog）

> 来源：独立只读审计（`.workwork/audit/report.md`，62 次页面加载/67 张截图）。均为**改动前既有**问题，
> 本轮未修改（避免扩大改动面）；复验方法见该报告 §6。

| 级别 | 问题 | 关键数据/根因 | 建议 |
|---|---|---|---|
| P1 | /me 总览页头与正文内容轴漂移 | h1 左缘 284 vs 身份卡 330（Δ46@1440）、Δ158@1920；ProfilePage.svelte:152 正文 max-w-5xl/6xl/7xl 但 PageHeader 未传 maxWidth | 推荐删页级 max-w（正文直接落 ContentColumn）或 PageHeader 传同档 maxWidth |
| P1 | /me/relationships、/me/reports 宽屏填充率低 | 1440 内容 712/1172=0.61；1920 672/1652=0.41；RelationshipsPage/ReportsPage contentMaxWidth=48rem 固定 | 列表页去掉 48rem 或加宽屏档（R13 验收要求 ≥0.70） |
| P1 | /search 移动端首屏 CLS 0.16 | 640ms 两段 shift（section 下移 121px + 卡片 261→4px）；发现态异步分区未预留高度 | 各分区骨架固定高度/min-h；目标 <0.05 |
| P2 | BSP 瓦片墙左缘比页头右移 7px | bsp-layout.ts inset=gap/2 + 页面 gap=14 | 外层 -mx-[7px] |
| P2 | 慢图下移动首页 7 个占位 pulse 常驻 | HomeFeedItem/NearbyImageCard 占位 animate-pulse | 占位限时转静态（生产 S3 影响小） |
| P2 | /nearby 枢纽「在线数」同屏重复 | 页头 chip + Hero 指标 | 保留 Hero，chip 换雷达/刷新 |
| P2 | 首屏卡片图仍 lazy（mock 外链 LCP 1.2–5.2s） | R6 管线仅前 2 张 eager；mock unsplash 外链是预览环境产物 | 真实 S3 环境复测 LCP 后决定是否加 eager |
| P2 | ListItem hover 时间戳对比度部分 <4.5 | palette-hover 半透明叠加 text-secondary：inkwash-dark 3.2 / inkwash-light 3.75 / vibrant-dark 4.03 / forest-dark 4.16 / vibrant-light 4.43（非 hover 5.31–7.62 达标） | **已修复（R17）**：只给 `[data-list-item]` 在 hover/focus 时把行内次级文字升到 `text-primary`（`ListItem.svelte` style 段），不动 palette/全站 hover 语言；选中态 `data-active` 排除。 |

### 五、遗留风险

- 长会话翻页后 ListEnd 仅单测覆盖（mock 会话太短），真实长会话视觉未验；
- 气泡 ⋯ 菜单在 hover:none 真机常显位置未真机复核（headless 按 fine pointer 不显示）；
- 空闲预取在真实网络下多 6 个后台 chunk 请求（`saveData` 已跳过）；若线上不接受，可在
  `scheduleIdlePreload` 加一行开关；
- 主题矩阵已补齐全量：3 主题 × 明暗 6 组合 × 43 页 = 258 页 axe 复跑 0 违规（Round 137，命令 `bun run audit:a11y -- --matrix --parallel 2`）；后续主题/组件改动按该口径复跑。

## 2026-10-29 补充（Round 17：backlog 清偿）

> R16 §四登记的 8 项 backlog 全部整改完毕（P1×3 + P2×5）。方案契约补记入 design-system §21.13；
> 证据 `.worktrees/r17-backlog/.workwork/`（base/ 基线、lead/{before,after}/、search-cls/、media-a11y/、lead/*.log）。

| backlog 项 | 整改 | 整改后实测 |
|---|---|---|
| P1 /me 轴漂移（Δ46/158px） | ProfilePage 总览与分区模式统一 `contentMaxWidth=1280` 呼吸档，PageHeader 传同值，删正文包裹 max-w | h1 与身份卡左缘同轴（1440 Δ0）；/me/moments、/me/groups 分区页同步对齐 |
| P1 关系/举报页填充率 0.61/0.41 | Relationships/Reports `48rem`→1280；ProfileUserSection/SectionGroups 删内层 `max-w-2xl/3xl` | 列表岛 1116/1172=**0.95**@1440、1224/1652=**0.74**@1920（≥0.70 达标） |
| P1 /search 移动 CLS 0.16 | 发现态三请求独立 loading 态，加载期在最终位置渲染等高骨架（话题 chips/人物/群组/动态四种），落定原位替换 | 390 冷启动 8 次 median 0.08/max 0.40 → **0×8**；1440 → **0×8**；几何逐项相同（scrollH 2817→2817） |
| P2 BSP 左缘 +7px | BspCardCanvas 容器外扩 `±gap/2`（布局几何，非主题值） | moments 1440：slot0 x=284 = h1 x=284（Δ0） |
| P2 占位 pulse 常驻 | 新 `.media-placeholder--pulse`（3×skeleton token ≈4.5s 后静态），HomeFeedItem/NearbyImageCard 替换 | 390 首页改前 7 个 infinite pulse 常驻 → 改后 3 次后归零（@8s/@14s = 0），reduced-motion 0 |
| P2 /nearby 在线数双写 | 删页头「N 在线」chip，Hero MetricRow 单一表达 | 同屏「在线」节点 2 → 1 |
| P2 首屏图 lazy 缺口 | GroupCard 加 `priority` prop；/nearby 枢纽前 2 张 UserCard、/nearby/groups featured+rest[0] 传值 | /nearby 1440 eager 0→2、/nearby/groups 1440/390 eager 0→2（像素 diff 0 回归） |
| P2 ListItem hover 对比度 <4.5 | ListItem 根 `data-list-item` + 组件内规则：hover(fine pointer)/focus-within 时行内 `.text-text-secondary` 升 text-primary（pressed 行排除） | 真实鼠标 hover 实测 6 组合 fg 全部切 primary；按合成底色算 **10.61–13.86 全 PASS**（改前 2.49–4.7），pressed 行不受影响 |

### 门禁（R17 合并树，全绿）

`bun run check` 0/0（含 theme 四联）；`bun run test` **117 files / 640 tests**（新增 SearchDiscovery 骨架契约 3 条、媒体/列表/群组卡契约）；`bun run build` 通过；`audit:a11y -- --mobile` **40 页 0 违规 PASS**；`audit:touch` 35 页未登记离群 0（94.2%）；`browser:qa --mobile` 23/23 页 issues=[]。

### 仍开放（非本轮范围）

- 首屏图 LCP 需真实 S3 环境复测（mock unsplash 外链不能代表生产）；
- 搜索骨架按 limit 估算，极端标签分布仍可能有 28/36px 级一次性位移（当前 mock 六视口零位移）；
- GroupCarousel 若未来移入首屏需补 priority 接口（当前首屏外，未加）。

## 2026-10-29 补充（Round 18：卡片 hover 的 GPU/CPU 峰值收敛）

> 用户反馈：快速晃动鼠标在不同卡片间来回滑动时 GPU/CPU 占用飙升（首页 + 附近的人 /
> 附近群组 / 附近瞬间 / 我的瞬间 / 我的群组等卡片页）。要求不降低特效。
> 方案契约见 design-system §21.14；证据与脚本在 `.workwork/r18-hover/`（未入库）。

### 一、定位（可复现）

- 工具：agent-browser 驱动 headless Chrome（真 GPU，ANGLE Metal M1），CDP profiler trace
  分线程归因 + 逐进程 CPU 时间采样（renderer 全进程 / GPU 进程）+ 页面 rAF/长任务。
- 场景：1440×1000 @DPR2，拟真晃动 = 卡内小幅往返为主 + 5–6 次跨卡/s（每次跨卡触发
  进出各一套 hover 动画），6s 窗口 ×3 轮交替采样；对照组为同一页面滚到底再回顶（热身），
  避免懒加载图片解码污染。
- 结论：稳定复现「每次 hover = 4 条动画」，其中**整卡覆盖按钮（`[data-cover]`）背景色过渡**
  与**卡片 box-shadow 过渡**是整卡面积的 paint 动画，每帧重绘整卡；空闲 GPU 进程 CPU 仅
  0.013–0.02 cores，晃动时 0.14–0.15 cores。中等窗口下 renderer 0.18 cores。
- 归因对照：禁用全部 transition/animation → GPU 0.093 cores；仅把覆盖按钮底色改成
  合成器 opacity → GPU -13%；再叠加卡片/配图常驻合成层 → 合计 -27%。给卡片套 DOM
  包装层改「预绘阴影 + opacity」的方案实测反而 +5%（整卡层合成开销 > 阴影重绘），已弃用。

### 二、整改（不降低特效，视觉等价）

| 改动 | 位置 | 说明 |
|---|---|---|
| 覆盖按钮 hover 底色改伪元素 opacity | `styles/theme/utilities.css`（无 layer 区） | `[data-cover]::before` 用同一 `--cst-interactive-hover-fill`、同一 160ms；`[data-cover]:hover` 自身底色透明。卡片与 ListItem 覆盖按钮共用，视觉等价 |
| 卡片/配图 fine pointer 常驻合成层 | 同上（`.card-hover`、`.image-hover-frame__image` 段） | 仅在 `(hover:hover) and (pointer:fine)` 下 `will-change: transform`；批量小图标（`.hover-btn/.hover-action`）红线不变 |
| 死类清理 | `nearby/groups/shared/GroupCard.svelte`、`nearby/people/UserCard.svelte` | 删 `hover:shadow-raised-sm`（被 `.card-hover:hover` 的 `!important` 覆盖）与 `transition-all`（被 `.card-hover` 过渡覆盖） |
| 契约守卫 | `styles/__tests__/perf-contract.test.ts` | 新增「卡片 hover 只走合成器属性（R18）」3 条断言 |

### 三、实测（worktree 8898 vs 主环境 8888，同 harness 交替 3 轮，DPR2）

| 指标 | 改前 | 改后 | 变化 |
|---|---|---|---|
| GPU 进程 CPU | 0.141–0.146 cores | 0.101–0.109 cores | **-27%** |
| renderer 全进程 CPU | 0.182–0.187 cores | 0.177–0.182 cores | -3% |
| 空闲 GPU | 0.013–0.016 cores | 0.013–0.016 cores | 不变 |
| Chrome RSS | 基线 | ±4MB | 无常驻层膨胀 |
| 滚动 GPU（1440 DPR1） | 0.127 cores | 0.090 cores | -29% |
| hover 视觉增量（/me/moments 单卡） | — | 178,601 vs 178,622 px（重叠 178,586） | 视觉等价（差异 3,294px=1.8%，亚像素抗锯齿） |

### 四、门禁（R18 worktree 8898 实测）

- `bun run check` **0 error / 0 warning**（svelte-check + eslint）；`check:theme` 四联全绿；
- `bun run test` **117 files / 642 tests 全绿**（新增 perf-contract 2 条）；`bun run build` 通过；
- `audit:a11y --base http://localhost:8898` **35 页 0 违规 PASS**；
- `audit:touch --base http://localhost:8898` **35 页 PASS**：890 元素 / 分母 810 / 通过 763 / 登记例外 47 / 覆盖率 94.2% / 未登记离群 0（本轮无触控几何变化，纯 hover 执行路径优化）；
- `browser:qa --base http://localhost:8898 --mobile` **23/23 页 issues=[]**（桌面 18 + 移动 5，无控制台错误）。

### 五、仍开放（非本轮范围）

- renderer 主线程成本主要来自「每次 hover 状态变更」本身（命中测试 + 样式重算 + 合成提交），
  约 0.12–0.14 cores 无法通过 CSS 属性选择消除；如需进一步下降，需要减少 hover 命中面
  变化频率（交互改版）而非特效实现。
- 极端快速整卡跳变（鼠标逐帧在两卡中心间跳）实测仍会短时拉高 GPU（动画重启频率上限），
  已从 0.19 降到 0.14 cores 量级。

## 2026-10-29 输入类 UI 重构（搜索框 / 表单输入 / input-surface）

**范围**：`forms/SearchInput`、`forms/Input`、`input-surface` 表面体系及其消费方（搜索页/消息/关系/我的群组/管理后台/地图面板/弹层/登录/设置/编辑资料），跨端同步 `harmonyapp SearchPageHeader`。改前证据：`.workwork/search-redesign/{before,audit-shots,audit-data,audit.md}`（72 个可见输入实例的实测盘点）。

### 改前基线（2026-10-29 实测）

- 72 个可见输入实例 → **9 档高度**（32.66–44px）、**3 档字号**（11/12/14）、8 种 padding；搜索框两派圆角（hero 胶囊 / 其余 16）。
- 聚焦前后边框对比仅 **1.24–1.45:1**（<3:1），浅色主题下肉眼不可辨；axe 不覆盖该项。
- placeholder 叠 0.6 透明度 → 实测 **2.43–4.0:1**（<4.5）；清空钮 25×25 无 hit-slop。
- vibrant 给所有 `.input-surface` 加 `backdrop-filter: blur(16px)`（大面积毛玻璃，违反性能红线）；搜索页传非 token 的 `shadow-xs`。

### 改后契约（详见 `docs/ui-components.md`「输入族契约」/ skill `hotspot-frontend-style`）

- 搜索 = 胶囊 39px（`px-3.5 py-2` + `text-md`）/ 图标 16 / 清空钮 32px 视觉 + hit-slop 44 / `ariaLabel` 按页面语义 / 清空回焦 / Esc 清空 / ⌘K 提示；表单 = 16 圆角 43px（`px-4 py-2.5` + `text-md`）。
- 表面单一来源 `.input-surface`：静态字段底 + 1px border；hover 升 border-strong；focus accent 1px + 内缘 1px（视觉 2px）+ 3px 柔光环；error danger + danger 光环；disabled 弱化底；placeholder `text-secondary` + `opacity:1`。
- 原语消费方不得传 padding/圆角/字号覆盖；裸 `.input-surface` 只允许 43px（`px-4 py-2.5`）/ 39px（`px-3.5 py-2`）两档，textarea 走内容 padding；`/search` hero 桌面 `max-w-3xl`（布局例外已登记）；主题文件不得覆写输入表面；⌘K / Ctrl+K 全局唤出搜索（决策抽到 `lib/search-shortcut.ts` + 9 条单测；弹层打开/非搜索页表单编辑中让位，已在搜索页则聚焦全选）。弹层内 Esc 先清空输入、空输入再交给弹层关闭（`stopPropagation`），避免「清空 + 连关」；Enter/Escape 已加 IME `isComposing` 防护。

### 验收（2026-10-29，worktree 独立环境 8889，最终版本）

- **静态检查**：宿主机全量 `bun run check`（`svelte-kit sync + svelte-check --tsgo + eslint + check:theme 四联`）→ svelte-check **0 error / 0 warning**、eslint 通过、主题一致性/跨端色彩/跨端刻度/类名有效性四联全绿。
- **测试**：`bun run test` **119 files / 670 tests 全绿**（新增 `input-surface-contract` 9 条、SearchInput 11 条、Input 17 条、`search-shortcut` 9 条；既有用例全部保持）。
- **构建**：`bun run build` 通过（先按 frontend/AGENTS.md 停掉 frontend 容器，避免与 dev server 共享 `.svelte-kit`；adapter-static 写出 `frontend/build/`，日志见主工作树 `.workwork/search-redesign/build.log`）；harmonyapp `assembleApp --no-daemon` **BUILD SUCCESSFUL**（两轮：首次同步 + 聚焦色/投影/静态边修正后复审；日志见主工作树 `.workwork/search-redesign/harmony-build.log`，CI 不覆盖鸿蒙，tag 前仍需人工确认本机可编）。
- **a11y**：`audit:a11y --base http://localhost:8889` **PASS**，35 页 0 违规（serious/critical/moderate/minor 全 0；报告 worktree `.workwork/browser-check/a11y-20261029-134450`）。
- **触控**：`audit:touch --base http://localhost:8889` **PASS**，35 页 / 890 元素 / 计入分母 810 / ≥44 通过 763 / 登记例外 47 / **未登记离群 0** / 覆盖率 94.2%（报告 `.../touch-20261029-134751`）。
- **视觉 QA**：报告主工作树 `.workwork/search-redesign/qa-after/qa-after.md` + **56 张截图**（P2 修复后按运行态快照 `a1e380ec…` 重截聚焦/hover 与 12 张主题矩阵）；主体快照 diff sha `9fb46e36…`（13:44 冻结）；三主题×明暗、桌面 1440×900 + 移动 390×844、焦点/已填/键盘焦点/hover/disabled/弹层/登录错误态全覆盖；全页 overflowX=0、console error 0。指针聚焦曾被 hover 规则（特异度更高）覆盖为 border-strong，已加 `:not(:focus-within)` 修复并由 QA 复测通过（`qa-after.md` §12）。
- **四个原始问题对照（改前 → 改后）**：满宽条带 1116px → 768px；聚焦边框对比 1.61:1 → **5.35–7.11:1**（accent 边框 + 视觉 2px + 3px 光环）；placeholder 2.43–4.0:1 → **5.36–8.84:1**；清空钮 25×25 → **32×32 视觉 + hit-slop 44 命中**。
- **⌘K 实测**：5/5 入口页（/、/messages、/me/edit、/settings、/admin/users）→ `/search` 且输入框获焦；搜索页再按一次全选；/me/edit 编辑中与弹层打开时正确让位（首轮 13:28 偶发的「焦点落 main」已由导航后 rAF 显式补聚焦消除）。
- **环境事故与恢复**：dev 容器运行时在宿主机跑 `bun run check/test/sync` 会用宿主相对路径重写 `.svelte-kit/generated/server/internal.js`，导致容器 SSR 全站 500（本轮共 6 次，均用容器内 `bunx svelte-kit sync` 恢复）。结论写入本页：**dev 容器在跑时，check/test/build 只能走容器内命令，或先停 frontend 容器**；该纪律已同步 QA 报告 §11。

### 已知遗留 / 显式决策（2026-10-29）

- **静态字段边界对比 1.30–1.57:1（<WCAG 1.4.11 的 3:1）——显式接受**：这是全站 hairline 边界语言的一部分（卡片/分隔线同档，改前同值甚至更弱）；字段识别由 label + placeholder（5.36–8.84:1）+ 焦点环（accent，视觉 2px，对比 5.35–7.11:1）承担。若后续无障碍评审要求升档，改 `semantic.css` 一处 `--cst-field-border: var(--cst-border-strong)` 即可（视觉略重，已备选）。
- mobile 14px 字段在 iOS Safari 聚焦会触发自动放大（<16px 的确定性平台行为）；受全站 9 档字号约束不做 16px 字段，需真机复测观感。
- 地图移动端主搜索由手写 44px 统一到 39px 搜索档（输入框不在 `audit:touch` 扫描集；39px 为全站搜索统一档）。
- admin 原生 `<select>` 实测 37px vs input 39px（2px，原生控件高度不可精确控；同排视觉无明显落差，注释已改为「≈39px 档」）；hero 实际用 `max-w-3xl`(768)，与设计提案 720 的差异按 Tailwind 标准档取舍记录。

## 2026-10-29 第二轮：同类型 UI 全局一致性收口（搜索/输入族 + 徽章/按钮/浮层）

**触发**：用户「一定要保持所有地方的搜索框风格都一致，任何相同类型的 UI 组件都应该在所有地方保持一致」。

### 盘点（`ui-inventory`，inventory.md 434 行 + 61 截图 + 57 份 DOM census）

- **搜索族**：11 文件 12 处 `SearchInput` 实测同形同尺寸（39px/rounded-full/text-md 14/图标 16/清空钮 44 命中），仅宽度按上下文覆盖；无手写搜索控件、无遗漏 ✅。
- **输入族**：单行输入 4 档高度（39 裸 compact / 41 三处 / 43 原语 / 44 聊天条例外）、Textarea 12 处 5 种壳 padding × 3 种行高、Select 6 处裸原生（37px）、Checkbox 5 处原生（12–13px、无 token）、图片上传 3 套触发 UI。
- **其他族**：Badge 三档高度 14/20/24（手写 h-5 17 处 + h-6 7 处；旧 `.badge` 14px 与 AGENTS 徽章契约冲突）；同语义按钮两形态（设置页 33px 手写胶囊 vs Button 40；me/edit 桌面 40 胶囊 vs 移动 44 矩形）；按钮 `rounded-full` 覆盖 19 处、`rounded-sm` 破档 1 处；底部浮层 3 套圆角（28/28/0/0、28/28/24/24 混用、24 浮层）；通知头像手写 `<img>`、InviteMembers 加载/空态手写；未注册 `rounded-2xl` 3 处。

### 新增/增强原语

- `forms/Textarea`：统一 `px-3.5 py-3` 壳 + `footer` 壳内计数；`forms/Select`：`field`（43/39 + chevron）/`ghost`（行内排序）；`forms/Checkbox`：原生 + `accent-accent-default` 语义色 + focus-ring。
- `forms/Input`：新增 `density`（default 43 / compact 39）、`reserveErrorSpace`（错误行常驻防跳动）、`suffix`（密码显隐）、`type=date`。
- `data-display/Badge`：sm 20px（h-5 px-2 text-xxs）/ md 24px（h-6 px-2.5 text-xs）+ `tone` 枚举 + `style` 逃生口（仅地图 marker 动态 token 色）。
- `ui/button` 新增 `shape: 'rect'|'pill'`（派 A / 派 B·C，禁止 class 覆盖 `rounded-*`）；`ui/dialog` 新增 `floating`（浮层卡片 bottom sheet 唯一实现）；`shared/UnreadBadge` 新增 `variant: 'accent'|'inverse'`。

### 迁移与收口（25 + 44 文件）

- 输入族 25 文件：auth 登录/注册 7 字段、settings 安全设置 6 字段、me/edit、users/[userId]、admin 8 页、群公告/群设置/新建群组/创建瞬间/瞬间编辑弹层、nearby/people 排序（ghost）。
- 其他族 44 文件：Badge 24 文件（旧 `.badge` 清零）；Button 圆角覆盖清零（派 B/C chip 改 `shape="pill"`、手写 accent 胶囊 CTA 回归 Button、`LoadMoreButton` 视觉守恒）；3 处用户操作浮层改 `Dialog.Content floating`；NotifyRow 手写头像改 `Avatar`（类型角标保留外层，注释说明理由）、ChatListItem 未读改 `UnreadBadge inverse`；压图角标改 `.media-badge`；`rounded-2xl` 归一到 `rounded-lg/md`；MockBadge 改用 Badge。

### 强制一致性门禁

- `scripts/check-component-consistency.mjs` **10 条 → 16 条规则**：新增 `raw-badge`/`button-radius-override`/`untiered-radius`/`handwritten-cta`/`raw-avatar-img`/`sheet-radius-override`；已挂入 `bun run check`（CI frontend job 拦截）。
- allowlist **10 条**（聊天/评论输入条、气泡内联编辑、头像/封面 file input、搜索页选择器字符串、ImageViewer 浮层 chrome、地图筛选 CTA），每条带 `reason`，见 `frontend/scripts/ui-consistency-allowlist.json`。

### 验收（2026-10-29，8899 独立环境）

- `bun run check`：svelte-check **0/0** + eslint + theme 四联 + **16 条规则 0 违规（扫描 321 文件）**。
- `bun run test`：**122 files / 691 tests** 全绿；`bun run build` 通过。
- `audit:a11y`：35 页 **PASS，0 违规**；`audit:touch`：35 页 **PASS，未登记离群 0，覆盖率 94.2%**（报告 `.workwork/browser-check/a11y-20261029-151102` / `touch-20261029-151102`）。
- **搜索一致性实测**（Lead 直测）：8 个页面级消费方（/search、/messages、/me/relationships、/me/groups、admin users/groups/tags、/map 桌面）+ 地图移动 + 搜索页移动 = 全部 **39px / 9999px 圆角 / 14px 字**（弹层消费方由原语保证）。
- **Badge 实测**：admin/users 7 个徽章全部 20px；群详情 Badge 20px + media-badge 20px；源码旧 `.badge` **0 处**、`rounded-2xl/3xl` **0 处**；`shape="pill"` 11 处；floating sheet 实测 **24px 圆角 / 448 宽 / 水平居中 / 距底 16px**。
- 说明：本轮 QA/审查 teammate 浏览器长任务连续失败（3 次，无产出），上述审计与实测均由 Lead 直接执行；截图证据在 `.workwork/ui-consistency/{lead-qa,shots,raw}`，盘点清单在 `.workwork/ui-consistency/inventory.md`。

### 已知取舍（显式接受）

- `NotifyRow` 通知类型角标保留外层绝对定位（Avatar `overflow-hidden` 会裁切 18px 角标，已注释；后续可给 Avatar 加 overflow-visible 变体再迁）。
- `MockBadge` 由「白底 + warning 描边」改为 warning 软底（Badge tone 枚举统一）；announcements「严重」由实底红改 `danger` 软底（全站徽章统一软底语言；solid 仅 accent「已登录」档）。
- 地图 marker 4 处动态 pin 色用 Badge `style` 逃生口（值仅 CSS token 变量，禁止 hex/rgba）；admin 表格行内 27px/12px 按钮（ROW_BTN）为既有登记例外，不属动作按钮契约。


## 2026-10-29 第三轮：卡片交互修复 + 瞬间详情页改版

**触发**：用户反馈 ① 首页卡片点「已关注」却播放打开动态动画；要求所有卡片 UI 响应逐个过一遍；② 瞬间详情页顶部有明显横条、评论输入区格格不入、图片比例失真；要求联网调研后改。

### 调研依据（联网抓取，2026-10-29）

- [MUI Card](https://mui.com/material-ui/react-card/)：卡片次级动作要 "stand detached from the main action area in order to avoid event overlap" → 卡内动作必须是与整卡覆盖层分离的真按钮。
- [NN/g Cards](https://www.nngroup.com/articles/cards-component/)：整卡可点要有清晰 signifier；卡内可有 secondary clickable elements，但层级要区分。
- [Bootstrap stretched-link](https://getbootstrap.com/docs/5.3/helpers/stretched-link/)：拉伸链接不推荐叠加多个 tap target，需要 z-index/定位处理。
- [NN/g Sticky headers](https://www.nngroup.com/articles/sticky-headers/)：持久页头只有 unobtrusive、高对比、动效克制且确有必要才成立；可考虑 partially persistent 或不用。
- [MDN object-fit](https://developer.mozilla.org/en-US/docs/Web/CSS/object-fit)：`cover` 保持比例填满但会裁剪；`contain` 保持比例完整显示（可留边）。
- [web.dev aspect-ratio](https://web.dev/articles/aspect-ratio)：用固有比例/占位避免重排。
- [NN/g 移动输入清单](https://www.nngroup.com/articles/mobile-input-checklist/)：移动输入需满足触控/标签/可见性等 14 项。
- [NN/g Image-focused design](https://www.nngroup.com/articles/image-focused-design/)：大图需被正确优先级组织，而非无约束铺满。

### 卡片交互：根因与修复

- 根因（8888 旧版实测）：作者行外层 `pointer-events-none`，「已关注」是不可点 `span`（无 `pointer-events-auto`）；真实指针点击 hit-test 落到整卡覆盖按钮（agent-browser 实测提示 "covered by button.absolute.inset-0"）→ 打开详情。
- 修复：HomeFeedItem / MomentCard 关注态改 `ui/FollowButton size="chip"`（真按钮 + `pointer-events-auto` + `aria-pressed` + 「取消/关注 + 名字」label + 乐观态 + toast + `stopPropagation`）；默认只在已关注作者卡显示，取关后就地保留「关注」，未关注作者卡不新增常驻按钮。
- 真实指针复测（8897）：点「已关注」→ 路径保持 `/`、chip 变「关注」并出 toast；旧版同点位命中覆盖层（打开详情）。

**卡片响应审计矩阵（真实指针 + 代码核对）**

| 页面/卡片 | 控件 | 预期 | 结果 |
|---|---|---|---|
| 首页信息流卡 | 头像/昵称 | 进作者主页 | ✅ |
| 首页信息流卡 | 已关注/关注 chip | 取关/关注，不导航 | ✅（本轮修复） |
| 首页信息流卡 | 点赞/收藏/分享 | 仅切换状态，不导航 | ✅ |
| 首页信息流卡 | 评论计数 | 进详情评论区 | ✅ |
| 首页信息流卡 | 标签 | 进搜索 | ✅ |
| 首页信息流卡 | 封面/其它区域 | 进详情（cardPress 动画） | ✅ |
| 附近的人卡 | 关注图标钮 | 切换，不导航 | ✅（真实点击） |
| 附近群组卡 | 加入/已加入 | 切换，不导航 | ✅（真实点击） |
| 附近瞬间/资料瞬间卡 | 作者/点赞/评论/收藏/分享 | 作者→主页、动作不导航、评论→详情 | ✅ |
| 所有卡 | 行内按钮按下 | 不触发整卡 press 缩放 | ✅ |

### 瞬间详情页改版（改前 8888 → 改后 8897 实测）

| 项 | 改前 | 改后 |
|---|---|---|
| 页头 | 平板滚动后 sticky glass 带 `h=79 / border-bottom 1px`，内容从横杠下穿过 | `PageHeader variant="floating"`：透明无底边/阴影（bg rgba(0,0,0,0)、border 0、shadow none，h=52–58），仅悬浮返回/更多圆钮，标题 sr-only |
| 单图比例 | 固定 `h-cover-height-lg`（692×380）+ `object-cover`：渲染比例 1.821 vs 原图 1.488（裁切/观感失真） | `object-contain` + 自身比例 + `max-h(min(60vh/26rem) 移动 / min(72vh/38rem) 桌面)`：moment_1 1.487 vs 1.488、moment_4 1.626 vs 1.629（误差 <0.2%） |
| 评论输入（桌面） | 固定底栏宽 804 > 卡片内容宽 692（错位 56px），白底 + 1px 上边线 | 评论区顶部 `inline` 输入器：宽 692 = 卡片内容宽、radius 16、软底浅槽、无固定定位 |
| 评论输入（移动） | 底部两条通栏：动作条 48 + 输入条 64（合计 ≈112px chrome，`border-t` 硬边） | 动作条内嵌内容；仅一条浮动 dock `366×~56`（inset 12 / 底 12 / radius 16 / 细边 + 玻璃底 + 投影），发送钮 40px（与聊天统一） |
| 顶部投入 | 页头 + 内容卡两段割裂 | 内容卡从画布直接开始，仅两个圆钮悬浮，无整条 chrome |

- 同轮收口：CreateSheet「谁可以看到」两列自绘按钮（49px 扁条）→ `TabBar variant="segmented"`（与 MomentEditDialog 同形）。
- 代码：`components/ui/FollowButton.svelte`（chip/onMedia/pointer-events-auto）、`components/home/HomeFeedItem.svelte`、`components/moments/MomentCard.svelte`、`components/layout/page/PageHeader.svelte`（floating）、`routes/(app)/moments/[momentId]/{+page,MomentPostBody}.svelte`、`shared/CommentInputBar.svelte`、`components/overlays/CreateSheet.svelte`。
- 测试：HomeFeedItem 10、MomentCard 6、PageHeader 7、MomentPostBody 3、CommentInputBar 4 全绿（新增交互/媒体契约 13 条：HomeFeedItem +2 / MomentCard +2 / PageHeader +2 / MomentPostBody +3 / CommentInputBar +4）；全量 check/test/build 见提交信息与 CI。

### 已知取舍

- 详情单图未用固定 aspect-ratio 占位（API 无 width/height 字段）；首屏以 min-height + 渐显承载，后续 API 下发尺寸可升级为精确 ratio 占位消除 CLS。
- 移动端悬浮 dock 与键盘联动沿用 SplitPageLayout footer 机制；安全区由 footer 容器负责。


## 2026-10-29 第四轮：详情页工具条改为随正文滚走（用户反馈「返回/更多压住内容」）

**反馈**：滚动到评论区时，返回 / 更多两个悬浮圆钮叠在图片上，读起来像内容重叠，位置不合适；问有没有更好的方案。

**候选方案对比**：

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| A 永久吸顶透明悬浮（旧实现） | 返回常驻、沉浸 | 内容从按钮下穿过，重叠感最强（用户本次反馈） | 否 |
| B 吸顶 + 不透明画布底 / 玻璃条 | 不重叠、返回常驻 | 形成用户上一轮已反馈过的「顶部横条」，chrome 常驻 | 否 |
| C 页头留在文档流、随正文滚走（采用） | 零遮挡、无横条、内容优先；顶部仍保留工具条位置 | 滚动后返回走浏览器/系统返回与全局「回到顶部」 | ✅ 采用 |

**实现**：

- `SplitPageLayout` 新增 `headerSticky?: boolean`（默认 `true`）：为 `false` 时页头包装容器不吸顶，留在文档流随正文滚走；默认值不变，所有既有页面行为完全不受影响；
- `PageHeader variant="floating"` 支持 `sticky={false}`（标题仍 `sr-only`，返回/更多按钮不变）；
- 瞬间详情页同时传 `headerSticky={false}` + `sticky={false}`；其余页面继续默认吸顶。

**实测（8897，1440×900 / 390×600）**：

- 页头 computed `position: static`（非 sticky）；滚动后返回按钮 `top=-319`（桌面）/ `top=-261`（移动），完全滚出视口；
- 滚动状态页面内无任何悬浮按钮覆盖图片/评论（改前截图可见按钮叠在图片上）；
- 顶部初始状态不变：返回/更多在内容卡上方的画布工具行，不重叠；
- 上下滚动、评论区输入/发送、动作条均正常；其他页面（首页/附近/用户详情等）吸顶行为未变。

**测试与门禁**：PageHeader 9 tests（新增 2 条 `sticky={false}` 契约）；`bun run check` / `bun run test`（704+）/ `bun run build` 全绿；a11y 40 页 0 错误、touch PASS（见 `.workwork/browser-check/` 最新报告）。

**取舍**：滚动后不再有持久返回入口，依赖浏览器/系统返回与全局「回到顶部」（1.5 屏后出现）。若后续希望在长评论页常驻返回，可再做「下滑隐藏、上滑浮出单枚返回钮」的渐进方案——本轮不做，避免重新引入重叠。


## 2026-10-29 第五轮：详情页工具条改为整行悬浮玻璃面板（用户反馈「只有两个按钮悬浮很奇怪」）

**反馈原文**：「可以做成这一行区域都是悬浮的，只有这两个按钮是悬浮的话就很奇怪，要的是一个和谐感」。即：不要再让返回/更多两枚圆钮各自孤零零地浮在内容上，工具条本身要有统一的悬浮承载面。

**方案对比**：

| 方案 | 结果 |
|---|---|
| 两枚独立悬浮圆钮（第 3 轮） | 按钮可见，但缺乏承载面，滚动/静止时都显得零散；用户本次反馈的主体 |
| 工具条随正文滚走（第 4 轮临时方案） | 零遮挡，但返回入口会消失，且「悬浮」感被削弱 |
| **整行悬浮玻璃工具条（采用，第 5 轮）** | 返回 + 标题 + 更多同处一块圆角半透明面板（对齐内容卡宽度、吸顶），滚动时内容透过毛玻璃承接；视觉上是一个完整 chrome 对象，不再像两枚补丁 |

**实现**：

- `PageHeader variant="floating"` 重做：整行渲染 `[data-floating-toolbar]` 面板——`rounded-md / border-border-default/60 / bg-surface-primary/85 / backdrop-blur-md / shadow-raised-sm`，左返回、中标题（可见、居中、truncate）、右更多；返回/更多仍为 42px 圆钮。
- 恢复吸顶：撤回第 4 轮的 `headerSticky={false}` / `sticky={false}` 使用（`SplitPageLayout` 的 `headerSticky` 扩展一并撤回，保持布局原语最小面）；详情页回到默认 sticky。
- 不加通栏背景/顶雾：工具条自身是完整悬浮面，避免再次形成「横条」观感；页面在顶部时保持画布透明。
- 其他页面（默认 PageHeader）零变化。

**实测（8897，vibrant light/dark）**：

- 桌面：面板 748×52 @ x312，与内容卡（748 @ x312）严格同宽同轴；radius 16px、背景 85% surface-primary、backdrop blur 12px、1px 细边；标题「瞬间详情」可见居中；滚动 400px 后面板吸顶 y=72，内容从下方透出。
- 移动：面板 358×52 @ x16，与内容卡同宽；顶部 y=8，无横向溢出。
- 深色：面板底色 `oklab(0.2467 … / 0.85)`、标题 `rgb(232,241,255)`，对比清晰。
- 交互：返回点击回退成功；更多菜单展开「复制链接 / 编辑动态 / 删除动态」，锚点正常。
- 作用域：仅 `variant="floating"` 详情页；其他页面 header 不受影响。

**测试与门禁**：`PageHeader` 7 tests（floating 面板契约 2 条：唯一面板、返回/标题/更多同容器、可见标题）；16 条源码一致性检查器 OK；`bun run check` / `bun run test` / `bun run build` 全绿；a11y 40 页 0 错误、touch PASS（见 `.workwork/browser-check/` 最新报告）。

**历史说明**：第 4 轮「随正文滚走」方案已被本轮取代，保留其记录用于追溯；当前详情页契约以本轮为准（见 `docs/ui-components.md`「详情页契约」）。


## 2026-10-29 第六轮：详情页去掉横栏 + 画廊级图片展陈（用户反馈「要融合感/无横栏/图片留白难看」）

**反馈原文**：「要有融合感，同时也不要有明显的横栏，联网搜索下，给我更好的方案。而且这个图片显示的也不好，两边还有留白，展示图片的时候要像画廊一样，要有艺术感、设计感、审美感」。

### 联网调研（2026-10-29 抓取）

| 来源 | 关键结论 | 对本案的指导 |
|---|---|---|
| [MDN object-fit](https://developer.mozilla.org/en-US/docs/Web/CSS/object-fit) | `contain` 保持比例完整显示，但比例不匹配时会 letterbox/pillarbox；`cover` 保持比例填满但会裁剪 | 画廊主图必须 `contain` 保真；留边用「同图模糊铺底」承接而不是空白 |
| [web.dev aspect-ratio / object-fit](https://web.dev/articles/aspect-ratio) | 用固有比例承载媒体；`contain` 存整图、`cover` 会在低边界放大裁剪 | 主图 `w-full + h-auto + max-h + object-contain`，高度由比例决定 |
| [NN/g Photos as Web Content](https://www.nngroup.com/articles/photos-as-web-content/) | 用户会仔细审视照片，照片是内容而非装饰 | 详情页把图片升级为内容卡首屏 hero，而不是正文里的缩略配图 |
| [NN/g Image-Focused Design](https://www.nngroup.com/articles/image-focused-design/) | 大图能吸引注意，但必须被正确优先级组织 | 图片优先、控件让位：去掉常驻 chrome，工具行退成无表面的一行 |
| [NN/g Product Photos on Listing Pages](https://www.nngroup.com/articles/product-photos-listing-pages/) | 图片应够大够清楚；如 Helmut Lang 案例中「照片周围大量空白」会让用户难以辨认内容 | 禁止两侧空白条/空底色，主图必须尽量铺满展台 |
| [NN/g Sticky Headers](https://www.nngroup.com/articles/sticky-headers/) | 持久页头只有在不抢内容、chrome 占比最小时成立；要考虑「是否真的需要 sticky」 | 详情页不再使用吸顶横栏/玻璃工具条；工具行随内容滚走 |
| [MDN blur()](https://developer.mozilla.org/en-US/docs/Web/CSS/filter-function/blur) / [backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter) | filter 可对元素本身模糊；backdrop-filter 处理元素背后区域 | 用同图模糊衬底（ambient matte）填充比例差，而不是露空底色 |

### 方案对比

| 方案 | 问题 |
|---|---|
| 悬浮玻璃横栏（上一轮） | 无论多圆润，仍是一条明显的横向 chrome；用户明确要求「不要明显横栏」 |
| 两枚孤立悬浮圆钮（更早） | 无承载面、零散（上一轮反馈） |
| **内容内极简工具行 + 画廊 hero（采用）** | 工具行与画布同底、无表面、非吸顶，不构成横栏；图片作为首屏 hero 整幅出血；返回/更多仍在首屏可见，滚动后交给浏览器/系统返回与全局回顶 |

### 实现

- **页面**：移除 `PageHeader`/header snippet；内容顶部改为一条 `ghost` 工具行（返回 + 居中可见 `h1`「瞬间详情」+ 更多，36px，无背景/边框/吸顶，随内容滚走）；加载/错误/空态同样保留；更多菜单逻辑抽为 `moreMenu` snippet；骨架屏同步改为「hero → 作者/正文 → 动作条 → 评论区」零位移结构。
- **图片（MomentPostBody）**：媒体区移到卡片首屏（作者/正文后移）；单图 hero：
  - 左右/上方负 margin 出血到卡片边缘（`-mx-4 sm:-mx-5 md:-mx-7 -mt-4…`），卡片 `overflow-hidden` 裁出圆角；
  - 主图 `w-full h-auto max-h-[min(78vh,44rem)] object-contain`，保持原比例、不裁切；
  - 同图 `scale-110 object-cover opacity-soft filter:blur(var(--cst-blur-lg))` + 既有 `--cst-surface-media-scrim-card` 作环境衬底：宽图铺满无留白，竖图两侧显示同图模糊展墙，不再出现空底色；
  - 顶部/底部/圆角/阴影保持卡片语言；多图首图 hero + 下方 3 列缩略图（方图 `object-cover` 语义不变）；
  - 点击主图/缩略图仍打开 ImageViewer。
- **PageHeader `variant="floating"`** 保留为通用沉浸页原语（当前详情页不再使用），文档已注明。

### 实测（8897，vibrant light/dark，1440×900 / 390×844）

| 项 | 结果 |
|---|---|
| 横栏 | 无 PageHeader/无横栏；工具行 36px、同画布底、非吸顶；标题可见居中；滚动后随内容离开 |
| 主图宽度 | 748px = 内容卡整宽（旧实现为 692px 内缩 + 部分比例两侧留白） |
| 比例 | moment_1 渲染 1.488 vs 原图 1.490；moment_2 1.500 vs 1.501；moment_3 1.500 vs 1.501；moment_4 1.626 vs 1.627（误差 <0.2%，不裁切） |
| 竖图（注入 600×900 测试图） | 主图框 748×702，两侧由同图模糊衬底填满，无空底色 |
| 布局顺序 | 图片 hero → 作者/位置/时间 → 正文 → 标签 → 动作条 → 评论；骨架与真实结构同序 |
| 主题 | light/dark 均验证；无横向溢出、无布局抖动 |
| 交互 | 返回、更多菜单（复制链接/编辑/删除/举报）、图片查看器均正常 |

**测试与门禁**：MomentPostBody 4 tests（新增画廊主图/模糊衬底契约）；`bun run check` / `bun run test` / `bun run build` 全绿；a11y 40 页 0 错误、touch PASS（见 `.workwork/browser-check/` 最新报告）。

**历史说明**：第 5 轮「整行悬浮玻璃工具条」已被本轮取代（用户明确不要显性横栏）；当前详情页契约为「内容内极简工具行 + 画廊 hero」，见 `docs/ui-components.md`「详情页契约」。


## 2026-10-29 第七轮：hub/列表页页头去框，统一为「内容内页头」（用户反馈「顶部大边框」）

**反馈原文**：「顶部这个大边框太难看了,没有更加能融合成一体的设计么,我希望你改了这个以后在所有其他类似地方都用这样的设计,还是那句话,同样类型的东西在所有地方都要保持一致的风格」。

### 问题定位

- 附近人/群组页：`sticky + glass` 的 PageHeader（标题 20/24 + 副标题 + trailing 圆钮 + below 筛选胶囊）在顶部形成一块独立、厚重、与内容割裂的页头区；滚动时再出现一条玻璃横带。
- 人/群组正文又重复了一次页面标题（「附近的人 6」「此刻附近群组 4 个」），等于「大页头 + 第二个分区头」叠加，首张卡片被推到 y=239（1440×900）。
- 同类页面（附近、附近人/群组/瞬间、关系、举报、通知）页头结构一致但实现细节漂移：有的筛选在 below、有的在正文；有的有重复标题、有的没有。

### 方案：`PageHeader variant="integrated"`（内容内页头）

- **无背景、无边框、无描边、无圆角、非吸顶**：页头不再是独立面板/横栏，和卡片栅格同处一张画布，滚动时整体随内容离开（不再出现滚动后的玻璃横带）。
- **标题 + 副标题/计数 + 工具同一行**：标题紧凑档 `text-lg sm:text-xl`；副标题/计数紧贴标题（如「徐州 · 5km 内 · 6 人」「… · 4 个群组」）；trailing 工具统一 `ghost` 图标（36px），不再用 surface 圆钮形成第二组悬浮块。
- **筛选/操作 below 紧随**：PageHeader 统一 `mt-2.5` 间距，页面不再自行加 `mt-3/pb-2`；人页把排序下拉收进筛选行右端（筛选左、排序右），群组页在线人数收进标题行右侧。
- **删除正文重复分区头**：人页「附近的人 + 计数 + 排序」整行删除（计数/排序上移）；群组页「此刻附近群组 + 计数 + 在线」整行删除（计数/在线并入副标题/trailing）。正文首块内容直接开始。
- **同类统一覆盖（7 处）**：/nearby、/nearby/people、/nearby/groups、/nearby/moments（tag 筛选从正文移入 header below）、/me/relationships、/me/reports、/notify。
- **不是同类的保持原形态（登记）**：/search（搜索优先，sticky 搜索框是核心控件）、设置/表单页、聊天分栏、品牌首页。默认 `PageHeader`（sticky/glass）继续用于这些页面。

### 实测（1440×900，8897）

| 项 | 改前 | 改后 |
|---|---|---|
| PageHeader 高度（附近人） | 127px（sticky/glass） | 99px（static，无背景） |
| 首张卡片 y | 239 | 179（提前 60px） |
| 重复标题 | 页头 + 正文「附近的人 6」 | 仅页头，正文直接栅格 |
| 滚动行为 | sticky，滚动后玻璃横带 | 非吸顶，页头随内容滚走；sticky headers = 0 |
| 筛选/排序 | 筛选 below + 排序独占正文一行 | 同一行：筛选左、排序右 |
| 页头工具 | surface 圆钮 | ghost 图标（36px） |
| 移动端 | 标题/筛选/内容分层 | 标题行（含副标题/计数/工具）→ 筛选行 → 内容；无横向溢出 |
| 主题 | — | vibrant light/dark 均验证（附近人/群组/瞬间/通知/关系/举报/附近枢纽） |

截图：`.workwork/integrated-intro/`（改前 `before-people-header.png` / 改后 `after-dark-*.png`、`after-light-nearby-people.png`、`after-mobile-*.png`、`after-guest-collapsed-people.png`）。

### 测试与门禁

- PageHeader 新增 integrated 契约测试（无 page-header-scroll/sticky、data-page-intro、标题+副标题同容器、紧凑标题档），PageHeader 共 9 tests 通过；全量 **124 文件 / 707 tests** 通过；check（含 eslint/theme/utility/一致性 16 条）0 错；build 成功；**audit:ui PASS**（browser-qa 0 console error；axe 35 页 0 错；touch 35 页 94.2% PASS）。
- 文档同步：`docs/ui-components.md` PageHeader 行、skill `hotspot-frontend-layout` 页头规则、`hotspot-frontend-style` 标题档/图标钮、`frontend/AGENTS.md`「页面布局」。


## 全站跨页一致性 / 图表尺寸 / 三端差异化（用户反馈轮）

**反馈原文**：「全面检查前端项目，确保同一设备上所有页面都保持同一风格、审美品味都在线、同时所有图表大小都合适，不要太小也不要过大，同时桌面端和移动端/平板端因为设备分辨率、操作习惯不一样，要注意区别设计」。

### 取证方式

worktree 独立环境（`http://localhost:8889`，端口重映射 + 独立 seed）用 agent-browser 采集 **35 路由 × 5 视口（390/768/1024/1440/1920）= 175 条实测指标 + 140 张截图**；另做代码级静态审计（338 源文件）与图表尺寸专项审计。取数脚本与原始数据在 `.workwork/ui-audit-20261104/`（raw/metrics.ndjson、shots/、analysis.md）。

### 主要问题与修复

| 类别 | 问题（实测） | 修复 |
|---|---|---|
| 图表 | 柱状图宽度未收敛：7 天数据在 1440/1920 柱宽被 `max-w-8`(32) 封顶，仅占组宽 151/220 的 21%/15%；0 值柱渲染 1.3–2px 淡色凸起像渲染瑕疵；30 天档 x 轴标签在 <1280 必然叠字（组宽 7–19px vs 标签 26–28px） | 新增 `--cst-chart-band-step`（7rem）：少数据点时图表带按「点数 × 该值」收窄居中、柱宽上限 32/48px、0 值改 2px 中性基线记号、全 0 换「近 N 天暂无新增」空态、x 轴标签按端抽稀（移动 ≤6 / 平板桌面 ≤16 个） |
| 图表 | 区域分布图长宽比失控：390 1.24 / 768 2.50 / 1920 **2.93**（过扁） | `--cst-chart-map-height` 按端分档（移动 clamp(16,60vw,18rem)、平板 clamp(18,52vw,26rem)、桌面 clamp(18,36vw,44rem)）→ 实测 1.40 / 1.80 / 1.93 / 2.15 / 2.31 |
| 三端 | 桌面 1024–1279 密度倒挂：`SplitPageLayout` rail 写死 `w-84`(336px) 覆盖 clamp token，主列仅 ~418px，首页 feed 1 列 | rail 宽度回归 `--cst-context-rail-width`（clamp 18→21rem）并在 <1280 收起 rail，主列恢复整宽；首页 feed 最小轨 21.25rem→20rem，1024 档回到 2 列 336×420（不再是 1 列 688×860 巨卡） |
| 三端 | `/map` 桌面 1024 地图面板仅 396×668（0.59:1） | 左栏 `w-85 → w-72 xl:w-85`；实测 448×668（0.67:1，1024 最小桌面档） |
| 三端 | 自适应网格手机断点用 640，与 platform store / Tailwind `sm=600` 不一致（600–639 区间两端打架） | `adaptive-grid.ts` 的 `MOBILE_MAX` 统一为 600 |
| 一致性 | 骨架屏栅格与真实 `AdaptiveCardGrid` 不一致（附近三页 + 首页）：列数/间距/行高全不同，骨架→内容跳变 | 骨架屏改与真实网格同源（2 列 / 3 列 / `auto-fill(min-track)` + `grid-auto-rows` + 同 gap），卡片 `h-full` 跟随行高 |
| 一致性 | 内容卡材质多套并存：UserCard 用 `surface-card-menu/80 + border + blur`、详情 rail 四种材质、群详情 fallback hero 带 1px 描边、引导卡三种表面 | UserCard / RailSection island / 群详情操作卡 / 群详情 fallback hero / SparseContentHint / 首页引导卡 统一为**内容软岛**（`bg-surface-island + shadow-xs + rounded-lg`，无描边无玻璃） |
| 一致性 | 页面级空态内距 48/64/80 三档；首页父子留白叠成 28/32/80；admin 内容岛 p-4/p-5 两档；附近三页页头 trailing gap 8/10；groups「加载更多」用隐形哨兵 | 空态归默认 `py-20`、首页留白单侧提供、admin 内容岛统一 `p-4`、trailing 统一 `gap-2`、groups 改可见 `InlineLoading`（与人物/瞬间页一致）、删除 `ListEnd` 冗余 `pb-6` |
| 契约 | 毛玻璃实际落在 Tailwind 档位（md=12px），token 口径是 16px（29 处 `backdrop-blur-md`） | `theme-registry.css` 注册 `--blur-sm/md/lg → --cst-blur-*`（一处生效全站）；`backdrop-blur-xs`(4) → `sm`(8)，`xl`(24) → `lg`(24，数值不变) |
| 契约 | `PageHeader variant="integrated"` 移动端被加了 `max-sm:sticky + glass`，与 layout skill / design-system 明文相反 | 保留实现（移动端与其它页头保持同一 sticky 语言），**同步文档**：layout skill、`frontend/AGENTS.md`、`docs/ui-components.md`、design-system 均标注「桌面/平板无背景/边框/吸顶；移动端 <600px 例外吸顶」 |

### 修复后实测

| 项 | 修复前 | 修复后 |
|---|---|---|
| 7 天柱状图（1440） | 图带宽 1084，组宽 151，柱 32（21%），图表横跨整卡 | 图带宽 784（居中），组宽 108.6，柱 48（44%） |
| 7 天柱状图（1920） | 图带宽 1564，组宽 220，柱 32（15%） | 图带宽 784（居中），组宽 108.6，柱 48（44%） |
| 30 天标签（1440 / 390） | 1440 全部 30 个标签；390 必叠字 | 1440 每 2 天一个（15 个）；390 每 6 天一个（6 个），无叠字 |
| 区域分布图比例（390/768/1024/1440/1920） | 1.24 / 2.50 / 1.93 / 2.15 / 2.93 | 1.40 / 1.80 / 1.93 / 2.15 / 2.31 |
| 1024 桌面首页 feed | 1 列 383×478（rail 挤压） | 2 列 336×420（rail 收起，主列整宽） |
| 1024 地图页地图 | 396×668（0.59:1） | 448×668（0.67:1，左栏 288） |
| 毛玻璃 | 25 处 12px（token 口径外） | 全部走 `--cst-blur-*`（8/16/24） |

### 门禁

- `svelte-check` 0 error / 0 warning；`eslint` 通过；`check-utility-classes` / `check-component-consistency`（16 条）通过；主题 5 项检查通过；
- `bun run test`：133 文件 / **812 tests** 通过（RailSection island 契约用例同步更新）；
- `bun run build` 成功；
- `audit:a11y`（worktree 8889，43 页 = 桌面全量 + 移动 5 页）：**PASS，axe 0 error（serious/critical=0）**；
- `audit:touch`（390×844，38 页）：**PASS，294/294 个可点元素 ≥44px（覆盖率 100%）**。

### 未纳入本轮（登记 backlog）

- 首页右侧 rail 的人物/话题行仍是页面手写（未走 `RailUserRow`/`ListItem`）；
- `?demo=a/b/c/d` 设计评审分支仍内嵌在生产代码（会改内容轴/gutter，非默认路径）；
- 群详情/瞬间详情内的小块提示条仍用 `surface-subtle/N`（非页面级卡片，本轮未动）；
- 1024–1279 若需要完整分栏（rail）体验，可考虑把 rail 改为可折叠抽屉（当前直接收起）；
- **纯文字瞬间卡**（无图 moment）在 1440/768 首屏呈整块空白图位（4/5 卡位里只有很淡的 fallback 渐变 + 弱水印），观感接近骨架；需要设计决策：改「文字优先」卡，或加强 fallback（渐层/大标签/引号排版）；
- ~~**768 平板后台表格**：/admin/users 操作列落在横向滚动区外、/admin/audit「详情」列在 x≈742 截断~~ → 已按断点列裁剪策略解决（`TH_TABLET_HIDDEN`/`TD_TABLET_HIDDEN`），实测 768 无横向溢出，详见「审计 backlog 复核（Round 125）」。
- **群聊非成员直链**（/messages/group/:id，未加入时）：页面显示「消息加载失败，请检查网络后重试」，语义错误；应按错误码区分「未加入/无权限」并给「加入群组」引导；
- **/users/:id 统计与空态矛盾**：「6 瞬间」与「最近瞬间 · 还没有照片」同页并存（两种视口一致），需查最近瞬间的过滤口径；
- **1440 首页右栏不吸顶**：滚动后右侧 rail 留大片空白（可选优化，非缺陷）；
- **页头返回钮导致标题左缘偏移**：有返回钮的页面标题 x=70、无返回钮 x=16（54px 跳变），可考虑所有页头预留统一 leading 槽位。

## 媒体卡压字层对比度审计口径（axe 误报治理）

**现象**：主题矩阵 `bun run audit:a11y -- --matrix --parallel 2` 在 forest/light 与 inkwash/light 报 `color-contrast` serious（首页卡片「查看评论」计数、附近瞬间页徽章/计数，共 3 条）；vibrant/light 与三个深色组合全绿。

**根因**：媒体卡（`MediaCard` / `HomeFeedItem` / `MomentCard`）底部压字层 `[data-card-footer]`、顶部 `[data-card-children]` 的真实背景是「图片 + 主题渐变遮罩」，而遮罩是绝对定位的**兄弟节点**（`--cst-surface-card-scrim-bottom` 等渐变）。axe 判定文字对比度时只回溯 DOM 祖先背景，取到卡片容器的 `bg-surface-island`：forest/inkwash 亮色为不透明浅色（如 `rgb(246,247,243)`），白字 `text-content-inverse` 被判 white-on-light；vibrant 亮色该 token 为 `color(srgb 1 1 1 / 0.86)`，axe 无法合成反而不报。

**真实对比度**（按 WCAG 相对亮度计算，以最亮纯白图片为底）：三个亮色主题底部遮罩最弱区间 α=0.64，叠白后合成背景分别约 `rgb(98,103,99)` / `rgb(106,103,101)` / `rgb(97,100,106)`（forest / inkwash / vibrant），白字对比度 5.74:1 / 5.60:1 / 5.97:1；α≥0.86 的底部 30% 区间为 12.5~13.6:1，均满足 WCAG AA（正常文本 ≥4.5:1）。

**口径（登记为工具误报，不降低其他检查）**：

- 仅对 `color-contrast` 规则、仅对**图片卡**的压字层（`[data-card-footer]` 纵排底部压字层、`[data-card-children]` 压图内容层）跳过自动判定；无图/加载失败卡的 surface 实底、横排卡 `bg-surface-card-menu` 实底面板不豁免，axe 照常判定（`scripts/lib/a11y-run.js`）；
- 命中数记入 `contrastMediaOverlayIgnored`，由 `scripts/lib/a11y-summary.mjs` 汇总进 `report.json`，并在 `summary.txt` 输出「媒体压字层豁免(color-contrast)」行；矩阵逐组合打印 `ignored=`，豁免面异常放大时据此回查；
- axe 的其余规则（含 `color-contrast` 在普通表面上的判定）与其余页面检查照常执行，矩阵仍要求 serious/critical=0；
- 媒体压字层的可读性由设计 token 保证：新增/修改图片卡时必须使用 `text-content-inverse` + 主题 scrim token（`--cst-surface-card-scrim-top/bottom`），PR 自查按「白字 + 遮罩」人工核对（深/浅主题、明暗各一）。

**验证**：修复后主题矩阵 6 组合 × 43 页（258 页次）PASS，serious/critical=0；豁免计数仅覆盖上述 3 条误报，单组合 `audit:a11y`（38 页）与 `audit:touch` 保持 PASS。后续该计数若明显增大，应按本口径回查是否新增压字层或误豁免。

## 审计 backlog 复核（Round 125）

「未纳入本轮（登记 backlog）」逐项复核：5 项已可关闭，1 项保留。

**关闭**

- **群聊非成员直链语义错误** → 已修（PR #237）：`10200 not_group_member` 改为 `EmptyState` 加入引导；direct 群加入后重拉历史/群信息、approval 群转待审核、invite_only 内联服务端原因；未入群隐藏输入栏。实测：invite_only 群显示「该群组仅限邀请加入，请通过邀请加入」，direct 群（R48 邀请测试群）加入后成员数/历史即时更新。
- **纯文字瞬间卡整块空白图位** → 已实现：`HomeFeedItem` 无图 fallback 分支渲染「文字优先海报」（小引号 + 放大正文居中），实测文字卡 `hasPosterText=true`（`p.text-lg`），不再读成缺图/骨架。
- **`/users/:id` 统计与空态矛盾** → 已澄清：无带图瞬间时文案为「还没有带图瞬间 / 带图瞬间会展示在这里；文字瞬间暂不计入画廊。」，与「4 瞬间」统计口径一致（实测 `/users/user_a4a2618315605049c03247e5`）；不是缺陷。
- **1440 首页右栏不吸顶** → 不成立：`.context-rail` 自带 `position: sticky; top: 0; align-self: flex-start`，实测 1440 首页 `main-content.scrollTop=600` 后 rail `getBoundingClientRect().top` 仍为 64（滚动前后一致）。
- **768 平板后台表格列裁剪** → 已解决：后台表格已按断点隐藏次要列（`TH_TABLET_HIDDEN` / `TD_TABLET_HIDDEN`）。实测 768 视口 `/admin/users` 表格 `scrollWidth=clientWidth=720`、操作列完整可见；`/admin/audit` 仅保留「时间/操作者/动作/目标」，详情/IP 等列在平板隐藏（非截断），无横向溢出。

**保留（仍待处理）**

- **页头返回钮导致标题左缘偏移**：有/无返回钮的标题 x=70/16（54px 跳变），需统一 leading 槽位，属视觉决策。



## 2026-11-25 补充（列表键盘导航覆盖与门禁）

**覆盖范围（web，均真实浏览器实测）**：

| 页面 | 交互 | 实现 | 门禁断言 |
|---|---|---|---|
| `/notify` | 列表行 ↑↓；搜索框 ↓ 进首行 | `lib/search-nav` + 页面接线（PR #242） | ↓ 到第二行、↑ 回第一行 |
| `/messages` | 会话列表 ↑↓；搜索框 ↓ 进首行 | `lib/chat-list-nav` + `ChatListBody` / `SearchInput.onKeydown`（PR #281/#283） | 搜索框 ↓ 进首行、↓ 到第二行、↑ 回第一行 |
| `/search` | 输入框/相关话题/结果行/最近条目间 ↑↓、Esc 清空回输入框、Enter 打开 | `useSearchPageData.handleSearchNavKeydown` + `searchNavCandidates`（PR #242） | 首候选 ↓ 到第二、↑ 回第一 |
| `/settings` | 分段控件（应用主题 / 外观模式，`role=radiogroup`）←→↑↓ 移动并选中、Home/End 跳首末项；roving tabindex（组内仅选中项可 Tab 进入） | `lib/roving-radio.ts` + `AppearanceSection` 组内接线 | 主题 → 移动到 forest 且 html class 同步、End→inkwash、Home→vibrant、外观模式 → 移动并选中 |
| `/me/relationships` | 搜索框 ↓ 进入好友列表首行、行间 ↑↓；候选 = 行覆盖按钮（`[data-list-item] [data-cover]`），行内动作按钮用 Tab 到达；搜索框放正文顶部（桌面直接可见） | `RelationshipsPage` 页级 window 监听 + `lib/search-nav` | 搜索框 ↓ 到首行、↓ 到第二行、↑ 回首行；桌面 1440 搜索框可见 |

**自动门禁**：`bun run audit:keyboard`（`scripts/keyboard-nav.sh`）——复用 `qa-common.sh` 的健康检查/QA 登录/session 清理，行数据异步轮询，未登录或候选不足 2 直接失败；已作为第四步纳入 `bun run audit:ui`。最近一次：

```text
✓ 搜索框 ↓ 进入首行（打开与 阿禾 的会话）
✓ 会话列表 ↓ 移到第二行（打开与 巡检员 的会话）
✓ 会话列表 ↑ 回到首行
✓ /notify ↓ 移到第二行
✓ /notify ↑ 回到首行
✓ /search ↓ 移到第二个候选（#云龙湖）
✓ /search ↑ 回到第一个候选
结果: PASS（通过 7，跳过 0）
```

**暂缓**：feed/首页卡片列表（行内控件多、与滚动/读屏交互冲突风险高），按交接文档 #19 的读屏/真机验证结论再评估；移动端物理键盘场景未单独覆盖（触屏主路径）。

## 2026-11-25 补充（前端体验性能基线脚本）

- 新增 `frontend/scripts/perf-baseline.mjs` / `bun run perf:baseline`：用 agent-browser 逐页采集 FCP / LCP / CLS / TTFB / 请求数 / 传输字节，输出 `.workwork/browser-check/perf-<ts>/{report.json,summary.md}`；`--compare <旧 report.json>` 输出 ΔLCP / ΔCLS / Δ传输，用于改动前后相对对照。
- 取数口径：本地 dev（Docker + Nginx 网关、本机网络、QA 登录态），每页 `open` 后静置 2.5s 读取 Performance API；**仅作相对参考，生产需真实网络另测**。命令：`cd frontend && bun run perf:baseline`。
- 最近一次全量运行（9 页，2026-11-25，本地 dev）：

| 页面 | FCP(ms) | LCP(ms) | CLS | 传输(KB) |
|---|---|---|---|---|
| `/` | 120 | 172 | 0.0269 | 109 |
| `/nearby/people` | 104 | 404 | 0 | 302 |
| `/nearby/moments` | 96 | 172 | 0 | 247 |
| `/nearby/groups` | 96 | 396 | 0 | 179 |
| `/messages` | 124 | 168 | 0.0092 | 779 |
| `/search` | 96 | 180 | 0 | 288 |
| `/notify` | 92 | 136 | 0 | 238 |
| `/me` | 104 | 156 | 0 | 372 |
| `/settings` | 148 | 176 | 0 | 258 |

- 解读：`/messages` 传输偏高来自头像/封面图（非首屏 LCP 元素）；`/` 的 CLS 0.0269 来自首屏骨架→媒体卡替换（既有基线，非新增回归）；`/nearby/people`、`/nearby/groups` LCP ~400ms 与首屏图片 eager 一致。回归时用 `--compare` 看差值，不追绝对数。

### 线上公开页探测（经本机代理，非真实用户基线；2026-11-25，`--no-login`）

用 `bun run perf:baseline -- --base https://chaoset.com --no-login --pages /login,/register`（每次全新浏览器 profile，等同新访客冷缓存）连续 3 次：

| 页面 | FCP(ms) | LCP(ms) | CLS | 传输(KB) |
|---|---|---|---|---|
| `/login` | 2712 / 3056 / 5552 | 4280 / 3904 / 6384 | 0 | 310 / 311 / 311 |
| `/register` | 860 / 636 / 488 | 2628 / 1376 / 1304 | 0 | 3 / 3 / 3 |

口径与解读：

- 每次运行使用全新 agent-browser session（独立临时 profile），因此是**冷缓存新访客**口径；同一 session 内二次加载会快很多，不可与 dev 的重复测量直接比较。
- **重要口径修正**：本机 macOS 配了系统代理（`scutil --proxy`：HTTP/HTTPS 127.0.0.1:10809），agent-browser 的 Chrome 继承系统代理，因此上述数字是「本机代理链路」的探测值，**不能代表真实用户网络，也不能据此判定登录页慢**。`/login` 探测值波动大（3.9–6.4s）主要受代理链路影响；真实基线需在无代理环境（远程直连主机/云测）用同一脚本复测后再下结论。
- `/register` 传输仅 3KB（页面本身轻量/跳转态），LCP 1.3–2.6s 波动同样来自网络与调度。
- 登录态页面（`/`、`/messages`、`/search` 等）生产测量需要真实账号与专业工具，未纳入本轮；本轮脚本的 `--no-login` 避免向线上发送种子账号登录尝试。
- 已验证：本机 `curl` 直连（`--noproxy "*"`）可访问；但 Chrome 侧本轮尝试用 `--args --no-proxy-server` 未确认生效（脚本仍输出偏慢的 FCP/LCP），真实网络基线不在本机代理环境下采集。

## 权限态 UI 门禁（/admin 头部与后台工具随权限收敛）

**背景**：`/admin` 布局头部曾无条件渲染「平台管理」语境——QA 普通账号打开 `/admin/users` 时正文是「无访问权限」、岛标题却是「用户管理 / 平台管理」并带「返回概览」，自相矛盾（PR #299 修复）。为避免回归，新增 `bun run audit:permission`（第五步进 `audit:ui`）。

**断言**（`scripts/permission-ui.sh`，1440×900）：

1. 非管理员：正文「无访问权限」；岛为「管理后台 / 需要管理员权限」；岛不含「平台管理」；无「返回概览」、无「管理模块导航」、正文不出现模块名「用户管理」；
2. 管理员（同一 session 内切 admin 账号）：正文无「无访问权限」；岛恢复「用户管理 / 平台管理 / 返回概览」；「管理模块导航」存在。

**取数口径**：岛文本取 `[data-desktop-dynamic-island]` 的 innerText（归一空白）；正文取 `document.body.innerText`；布尔字段在 eval 内转字符串（`qa_json_field` 只解析字符串字段）。

**最近一次**：11 条断言 PASS（`permission-20261125-101325`）。

**五步串联最近一次**：`bun run audit:ui` PASS——browser-qa / audit:a11y / audit:touch / audit:keyboard / audit:permission 退出码均为 0；子报告：`qa-20261125-102047`、`a11y-20261125-102211`、`touch-20261125-102525`、`keyboard-20261125-102812`、`permission-20261125-102835`。

## 浏览器回归：近三轮 Web 改动的线上验证（1280×900，浅色，qa@hotspot.local）

在**主开发环境**（localhost:8888，main = 37f1cb177）逐项验证，均为真实后端数据：

| 交互 | 断言 | 结果 |
|---|---|---|
| 通知中心搜索 | 输入 zzz 后「平台公告」区不再渲染（#421） | 通过 |
| 我的分享搜索 | /me/shares 存在搜索框；输入「群组」→ ?q=群组、空态「没有匹配的分享」（#403/#417） | 通过 |
| 他人主页集合 | /users/user_seed_sophia 出现 [data-user-collections]，群组链接 3 个（#404） | 通过 |

截图见 PR 附件（搜索态通知页 / 分享搜索空态 / 他人主页集合区）；均为功能验证，非视觉基线变更。

## 浏览器回归：聊天媒体消息（视频）端到端验证

浏览器 1280×900、浅色、主环境真实后端（qa@hotspot.local ↔ 阿禾）。真实媒体文件为 574,823 字节的 640×360 MP4（演示视频），通过正式链路造数与发送：

1. `POST /public/v1/auth/signin`（阿禾，client_type=app）拿到 Bearer Token；
2. `POST /api/v1/media/presign_upload`（category=chat_video）→ `PUT` 直传 → `POST /api/v1/media/complete_upload` 得到 file_id；
3. `POST /api/v1/private_messages/send`（type=video，带 Idempotency-Key）→ 鹿鸣会话收到视频消息；
4. Web 端在输入栏用 `input[type=file]` 注入同一视频（`accept=image/*,video/*`）→ 走 Web 自身 `chat_video` 上传与 `type=video` 发送。

| 断言 | 结果 |
|---|---|
| 收到视频气泡：`<video>` 元素存在、`videoWidth×videoHeight = 640×360`、原生 controls 显示 0:13 | 通过 |
| 发送视频：输入栏 `accept=image/*,video/*`，注入后会话新增右侧视频气泡且无错误条 | 通过 |

结论：#423（渲染）与 #424（发送）在主环境真实媒体链路上验证通过；截图见 PR 附件（收到/发出两条视频气泡）。

## 服务端语音时长解析：端到端验证（#435 合并后）

主环境（localhost:8888，main = a0e343f14），真实上传链路：

1. `POST /public/v1/auth/signin`（阿禾，client_type=app）取 Bearer Token；
2. `presign_upload`（chat_audio，audio/aac）→ `PUT` 13,389B 的 m4a → `complete_upload`；
3. 返回 `duration: 2`（before #435：`duration: null`）；
4. `private_messages/send`（type=audio）发给鹿鸣，Web 登录鹿鸣查看。

| 断言 | 结果 |
|---|---|
| complete_upload 返回 duration | `2`（服务端解析成功，落库） |
| Web 语音气泡 | `<audio> readyState=4`，`duration=2.229116`，控件显示 `0:00 / 0:02` |

结论：服务端时长解析对客户端可见；WebM（MediaRecorder）在真实设备录制后同样走该解析（本地无音频设备未能造出合法 webm，见 #434 说明）。


## 引用回复 · 媒体消息预览一致性（#447 修复）

群聊引用走查（group_seed_1，1280×900，main = 70e485fba）：

| 断言 | 结果 |
|---|---|
| 消息菜单出现「回复」 | 通过（菜单项：回复/举报） |
| 点回复后输入区出现引用条与取消按钮 | 通过（取消按钮 aria-label「取消回复」） |
| 发送后气泡上方出现引用块（可点击按钮） | 通过 |
| 点击引用块跳回原消息并高亮 | 通过（.chat-jump-flash 计数 = 1） |
| 引用图片消息时的预览占位 | 发现缺陷：输入条与乐观气泡均显示「[消息]」，刷新/服务端回填后才显示「[图片]」 |

根因：本地乐观气泡与输入条直接使用 `reply.text.slice(0, 40) || '[消息]'`，媒体消息正文为空统一退化为「[消息]」；服务端 `reply_to` 回填后由 `buildReplyPreview` 才走类型占位。

修复：新增 `previewOfMessage()`（文本 40 字截断 / 图片/视频/语音/文件按类型占位），乐观气泡与输入条统一复用；`chat-reply.test.ts` 补 3 项（共 8 项）。复测：引用图片消息时输入条与气泡均显示「[图片]」。

## 引用回复 · 被引用消息撤回后的预览（#448 修复）

主环境（1280×900，main = 4326e10d1）造数：鹿鸣发 A → 阿禾引用 A 回复 → 鹿鸣撤回 A。

| 断言 | 改前 | 改后 |
|---|---|---|
| 阿禾那条回复的引用块 | 仍显示 A 的原文快照「鹿鸣 撤回引用测试…」 | 显示「鹿鸣 消息已撤回」 |

根因：引用预览来自服务端 `reply_to` 快照与本地乐观值，撤回事件只更新被撤回消息本身，未回写所有引用它的消息。

修复：`markRecalledReplies()` 在历史映射、撤回成功、WS 撤回事件时统一把指向已撤回消息的引用预览替换为「消息已撤回」（未命中时返回原数组，避免多余渲染）；单测覆盖 3 项。

## 聊天输入栏动作折叠与同类密度审计（#474）

**问题**：聊天输入区在 Web 常驻「语音 + 图片/视频」两个等重圆钮（Android/鸿蒙另加文件入口），加上输入与发送共 4 个控件，窄屏下输入宽度被挤压；Figma 仅私聊移动端画板带媒体按钮，群聊/平板画板仍是「输入 + 发送」，设计稿与实现/各画板互不一致。

**改动**：三端合并为单个「＋」+ 展开面板（语音 / 图片·视频 / 文件），选动作 / 点空白 / Esc 自动收起；Web 面板 48px 高、复用 surface-primary / border-default / shadow-raised-md，移动端沿用既有圆钮与胶囊样式。

**同类审计**（1280×900，桌面端）：发布器工具条仅「心情 + 话题 + 字数」；群详情主操作「加入/打开群聊」+「已加入·退出」为单一主次；通知页头仅「全部已读 + 刷新」；搜索页与用户主页无并排等重图标按钮。未发现第二处需要折叠的常驻按钮排。

**证据**：PR #474 改前/折叠/展开三张同条件截图 + DOM 断言（`#chat-actions-panel` items = 语音 / 图片·视频 / 文件）；Figma `934:114/934:148/935:114/935:148` 与状态稿 `1058:36` 已同步。

## 水平居中与图标基线审计（#479）

**口径**：按钮/胶囊内单文本中心 vs 背景中心（|dx| > 3 且 |dx| > |dy|）；图标与文字同级时比较两者垂直中心（|dy| > 3）。

**结果**：水平候选 9 处、垂直候选 25 处，逐条核对后均为预期形态——发布/筛选/全部已读/「全部」等按钮是「图标 + 文字」整体居中（文字自然偏离背景中心 ≈ 图标宽度的一半），Tab 栏是图标在上、文字在下的纵向堆叠（中心差 ≈ 22px）；无真实缺陷，未做改动。

**同轮 Figma 同步**：桌面端私聊/群聊输入条（`950:283` / `951:142`）改为折叠「＋ + 输入 + 发送」，与移动端/平板/状态稿一致。

## 群聊 @提及与媒体失败态回归（#488）

**口径**：1280×900 桌面端、种子群「回龙窝胶片会」（group_seed_1），当前账号巡检员；逐项验证后已退出群组、恢复原状态。

**结果**：
- 输入 `@` 弹出 `listbox`「提及群成员」，共 6 项（野原 / 阿禾 / 鹿鸣 / Mika / 青砚 / 林一），首项 selected，行内显示「名称 + user_id」，与 `MENTION_MAX = 6` 一致；
- `ArrowDown` + `Enter` 后输入框变为 `@阿禾 `，浮层关闭；
- 再次输入 `@` 后按 `Esc`，浮层关闭（DOM 中 `listbox` 计数 0）；
- 群聊历史中的失效媒体显示「图片加载失败，点击重试」按钮，与 `MessageBubble` 失败占位一致。

**Figma 同步**：三端「输入辅助与失败态」状态稿（`1102:35` / `1102:68` / `1102:101`）的 @提及说明同步为「≤6 条，名称+ID；↑↓/Enter 选择插入，Esc 收起」。

**结论**：@提及浮层、键盘选择、Esc 收起与媒体失败占位均按设计工作，无需改代码。

## 搜索发现态：设计稿与三端实现区块差异（待对齐）

按「设计稿有则对齐设计稿；否则先对齐三端实现再更新稿」口径复核搜索空查询发现态：

| 端 | 区块顺序 |
|---|---|
| Figma 移动端 `搜索 · /search` | 最近搜索 / 热门话题 / 人物推荐 / **推荐群组** |
| Figma 平板端、桌面端 | 最近搜索 / 热门话题 / 人物推荐 / **推荐群组** / **热门动态** |
| Web `SearchDiscovery` | 最近搜索 / 热门话题 / 人物推荐 / **热门动态**（无推荐群组） |
| 鸿蒙 `SearchPage` | 最近搜索 / 热门话题 / 人物推荐 / **热门动态**（无推荐群组） |
| Android `SearchScreen` | 最近搜索 / 热门话题 / 人物推荐 / **热门动态**（无推荐群组） |

结论与后续：

1. **推荐群组**为设计稿既有区块、三端均缺失 → 按设计稿补齐三端（头像 + 群名 + 标签/人数 + 距离，右侧「查看全部」）；
2. **热门动态**三端均已实现，移动端设计稿缺失（平板/桌面已有）→ 补齐三端实现后同步移动端画板；
3. 区块顺序以设计稿为准：推荐群组在热门动态之前；
4. 补齐后再做一轮像素级复核（标题基线、卡片内边距、chip 行距、行高）。

> 本次仅记录审计结论；三端实现与设计稿更新分后续 PR 完成，避免半成品。

### 搜索发现态推荐群组补齐（已完成）

- Web/鸿蒙/Android 均已上线「推荐群组」：数据 `groups/search` popular 前 3，行样式对齐设计稿；
- 遗留细节：Android 发现态四个区块标题（最近搜索/热门话题/人物推荐/推荐群组）没有设计稿中的 16px 前置图标，
  Web 与鸿蒙有图标；已列为下一轮 UI 细节修复项（需补 Android 图标资源与行内基线对齐）。

### Android 发现态标题图标（已完成）

- 五个区块标题统一为 16dp 图标 + 8dp 间隔 + labelSmall 文本，动作右对齐；
- 「最近搜索」动作统一为「清除」；人物推荐补「查看全部」入口；
- 真机截图核对图标/文本基线一致（见 PR #513）。

### 发现态标题基线复核（Android 已完成）

- 实测（1080×2340 / density 3）：标题文本起点 120px = 40dp，符合设计「16 页边距 + 16 图标 + 8 间距」；
- 标题字号自 11 提升到 14、字重 SemiBold、颜色 text-primary，与 Web/鸿蒙一致；
- 动作补 12dp chevron（设计 12px），右缘 1032px = 344dp，距屏右 16dp；
- 鸿蒙动作箭头待解锁后补；Figma 14 个标题节点字重已统一为 Medium（无 SemiBold 档）。

### 搜索空态（Android 已完成）

- 图标由默认 Refresh 改为搜索图标（accent 软底），与设计稿/Web 一致；
- 补热门话题 chips（FlowRow 居中、最多 6 个），点击可发起对应话题搜索；
- 文案/描述与 Web 完全一致；鸿蒙空态同样缺 chips 与搜索图标，待真机解锁后对齐。

### 人物推荐行信息（Android 已完成）

- 副标题补 `#标签 · 距离`（Web/鸿蒙同口径，距离由后端计算、端上仅格式化）；
- 行尾补 chevron，在线用户头像右下补绿点（10dp + 2dp 描边）；
- 真机前后对比：改前仅昵称，改后显示 `0m` + 箭头；
- 鸿蒙已具备该行结构，无需改。

### 热门动态卡片（Android 已完成）

- 发现态热门动态由紧凑行改为首页同款 4:5 `MomentCard`，与设计稿平板/桌面及 Web/鸿蒙一致；
- 图片 404 时沿用 MomentCard 的文字海报降级；
- 互动行沿用全局 MomentCard（心/信/分享），与首页一致；跨端图标语言差异属全局组件议题，未在搜索页单独改。

### 最近搜索行（Android 已完成）

- 由胶囊 chips 改为列表卡：clock 图标 + 关键词 + chevron，点击整行重搜；
- 行高与人物/群组推荐行一致，区块节奏统一；
- 真机点击「漫游」行后关键词与结果区正确切换。

### 搜索发现态状态稿与三端区块对齐

- 状态稿 `1120:35` 末行已补「推荐群组」，与三端实现（最近搜索/热门话题/人物推荐/推荐群组/热门动态）一致；
- 移动端主搜索画板仍缺热门动态（由状态稿覆盖），后续如补画板可复用平板/桌面 4:5 卡片结构。

### 附近枢纽区块标题（Android 已完成）

- 三个标题补 16dp 前置图标（用户/图片/群组），标题起点 24dp，与设计稿一致；
- 标题与计数间距 4→8dp；
- 真机前后对比：改前纯文本，改后图标 + 文本基线正常。

### 附近瞬间预览图片失败降级（Android 已完成）

- `NearbyMomentCard` 增加 `AsyncImagePainter.State.Error` → 文字海报降级（引号 + 描述），与首页 MomentCard 一致；
- 真机同一数据下：改前两卡空白仅剩日期，改后显示文字海报；
- 纯客户端健壮性修复，设计稿无需调整。

### 画板为视口截取：折叠区内容不属于“设计缺失”

复核搜索页「热门动态」画板时确认：Figma 搜索画板是 **视口快照**（移动 390×891、平板 834×1136），
超出画板高度的滚动内容会被画板裁剪，导出截图不会展示。

```text
# 平板搜索画板
画板高 1136；热门动态板块 y=959，高 514 → 导出仅可见顶部 177px
# 移动搜索画板
画板高 891；推荐群组板块 y=743 起（已超出底部），热门动态在更下方 → 画板不展示
```

结论：

- 移动端主搜索画板没有「热门动态」**不是设计缺失**，而是折叠区内容不在视口内；该区块由移动状态稿 `1120:35` 覆盖；
- 平板/桌面「热门动态」卡片导出只看到 177px 是同一原因，不是图层被裁剪损坏；无需重建卡片；
- 后续检查画板内容时，先看目标 y 是否在画板高度内，避免把「折叠区」误判成「缺稿」。

### 消息列表在线点（Android 已完成）

- 12dp 无描边 → 10dp + 2dp surface 描边，与 Web `OnlineDot`、鸿蒙 `ONLINE_DOT_MD + STRONG` 一致；
- 群聊角标保持 16dp 蓝底；
- 真机前后对比：改前贴边、改后有贴合卡面的白色间隔。

### 消息列表置顶/免打扰（Android 已完成）

- 置顶从第二行文字徽标改为昵称旁 12dp Pin 图标，与 Web/鸿蒙一致；
- 新增免打扰 BellOff 图标（此前 Android 无静音标识）；
- 设计稿 PinBadge 仅用于公告卡片，会话行无需改稿。

### 登录页链接行（Android 已完成）

- 忘记密码从按钮下方移入底部链接行，顺序与设计稿一致（注册新账号 → 忘记密码 → 访客模式）；
- 协议说明保持在链接行上方；注册态维持原样；
- 真机前后对比：改前按钮下单独一行、改后三链接同排。

### 登录页动作文案（Android 已完成）

- 「忘记密码？」→「忘记密码」，与设计稿一致；
- 协议行去掉句号，与设计稿「…隐私政策」一致；
- 真机前后对比：改前问号/句号，改后无。

### 首页品牌标志（Android 已完成）

- 26dp 品牌图标 + 8dp 间距 + 14sp SemiBold「HotSpot」，与设计稿 BrandLogo 一致；
- 搜索/通知按钮与未读红点不变；
- **另发现**：Android 首页信息流为单列全宽卡（LazyColumn），设计稿/Web/鸿蒙为两列 3:4 卡片；属布局架构差异，
  需产品确认是否改为两列后再动，本次未改。

### 分段栏勾选位置（Android 已完成）

- 选中项 ✓ 由文字左侧移到右侧，与设计稿 StreamSegmentBar、鸿蒙 TabsPillGroup 一致；
- 间距 4dp、图标 12dp，颜色 textOnAccent；
- 真机前后对比：改前「✓ 为你推荐」，改后「为你推荐 ✓」。

### 首页两列信息流（Android 已完成）

- 单列全宽 → 每行两张 3:4 卡，间距 12dp，奇数列补位；
- `MomentCard(compact=true)`：头像/字号/内边距/操作间距整体降档，半宽下无重叠；
- 位置信息改为 `· 地点` 文本（≤84dp 省略），保留设计稿的地点语义；
- 真机前后对比：改前单列大卡，改后两列 3:4 卡。

### 首页两列卡 meta（Android 已完成）

- 文案下方补 `#tag · 时间`（仅 compact 且有标签），压图白字、文字卡同路径；
- 无标签时不渲染，卡片高度不变；
- 真机前后对比：图片卡新增标签与时间行。

### 首页两列卡图集角标（Android 已完成）

- `images.size > 1` 时作者行末尾显示 `1/N` MediaBadge；
- 地点文本在角标存在时收窄到 52dp，避免角标被挤出；
- 真机前后对比：多图卡（野原 1/3）新增角标。

### 私聊页头部在线态（Android 已完成）

- 副标题由固定「私聊」改为 正在输入…/在线/离线（未知回退「私聊」）；
- 在线态用 colors.online，输入中用 accent；
- `PageHeader` 新增可选 subtitleColor，其他调用方默认次色不变；
- 真机前后对比：改前「私聊」，改后「离线」（阿禾当前不可见在线状态）。

### 他人主页区块顺序（Android 已完成）

- 顺序改为 身份卡 → 最近瞬间 → 群组 → 反应过的瞬间，对齐 Web/鸿蒙；
- 最近瞬间分页 footer 跟随该区块；
- 设计稿只画到最近瞬间，集合区块在折叠区，无需改稿；
- 真机前后对比：改前群组在前，改后最近瞬间在前。

### 他人主页区块计数与 footer（Android 已完成）

- 三个区块标题补数量，文案对齐 Web/鸿蒙（群组/反应过的瞬间）；
- 画廊分页 footer 移到列表末尾，不再夹在集合区块前；
- 真机前后对比：改前标题无计数，改后「最近瞬间 3」等；巡检员空画廊时 footer 不再出现在区块之间。

### 他人主页更多菜单（Android 已完成）

- 设置备注/屏蔽/举报补 16dp 图标；
- 屏蔽项文案+图标使用 danger，与 Web 危险操作语义一致；
- 设计稿未画该弹层，以 Web 为准；
- 真机前后对比：改前纯文字菜单，改后有图标与红色屏蔽项。

### 首页两列卡时间文案（Android 已完成）

- 卡片时间统一为 meta 行「#tag · N周前」；顶部作者行不再重复时间；
- 周粒度对齐 Web `formatRelativeDays`（今天/N天前/N周前），无空格；
- 全宽卡保持绝对时间；
- 真机前后对比：改前顶部与 meta 双时间且被挤断，改后仅 meta 一处「4周前」。

### 首页两列卡操作行（Android 已完成）

- compact 卡操作行改为 心+评论 左、时间右，去掉分享；
- meta 行只保留 #标签，时间不重复；
- 动作组间距 12dp，贴近设计稿 y208 行的 12/52 起点；
- 全宽卡保持三动作（心/评论/分享）。

### 通知中心筛选行（Android 已完成）

- TabPills 新增 minWidth/horizontalPadding 参数（默认不变）；
- 通知中心 6 档筛选（全部/未读/点赞/关注/评论/附近）一屏可见，不再把「附近」挤出；
- 选中态仍为 accent-soft 胶囊 + accent 文案，与设计稿一致；
- 真机前后对比：改前 5 档、改后 6 档。

### 通知中心公告卡（Android 已完成）

- 徽标移到标题左侧，标题右侧补时间；
- 「查看详情」改为右下 soft 小按钮；
- 设计稿已有该结构，无需改稿；
- 真机前后对比：改前徽标右置/无时间/左下文本链，改后与稿件一致。

### 通知中心页头与末尾（Android 已完成）

- 页头补「N 条未读」文本（未读数>0 时），全部已读按钮保留；
- 公告-only 视图补「没有更多了」；
- 通知列表 cursor==null 时补 ListEnd，仍有下一页时显示加载更多；
- 真机前后对比：游客公告列表末尾新增「没有更多了」；未读数为登录态，游客截图不体现。

### 通知中心平台公告区块头（Android 已完成）

- 区块头补 megaphone 图标与公告数量；
- 图标 16dp、文字 titleSmall SemiBold、数量 labelSmall 次色，间距 8dp；
- 真机前后对比：改前纯文字，改后有图标 + 计数 3。

### 通知中心个人通知行（Android 已完成）

- 有 actor：40dp 头像；无 actor：类型块 + 铃铛；
- 未读点移到头像右上角；
- 标题/正文/时间/未读底色保留；
- 真机前后对比：改前只有蓝点，改后可见巡检员头像与系统铃铛块。

### 通知中心公告滚动（Android 已完成）

- 公告抽成 AnnouncementsSection，登录态作为 LazyColumn 首项随列表滚动；
- 游客态用独立 LazyColumn 承载并保留末尾标记；
- 搜索态仍隐藏公告；
- 真机前后对比：改前滚动后公告仍固定，改后公告随列表滚出。

### 通知中心分组头（Android 已完成）

- 未读/已读分组，组头「新消息 N」（铃铛）/「已读 N」；
- 分组头仅组非空时出现，分页/搜索/筛选不变；
- 去掉原「共 N 条」平铺行；
- 真机前后对比：改前无分组，改后有新消息 5 / 已读 15。

### 通知类型角标（Android 已完成）

- 点赞/评论/关注/群类型在头像右下叠 16dp 角标；
- 系统通知用铃铛块，不叠角标；
- 未读点仍右上；
- 真机前后对比：评论通知出现气泡角标、互相关注出现关注角标。

### 通知中心时间格式（Android 已完成）

- 通知行/公告卡统一「M月D日 HH:mm」，今天/昨天走 dateLabel；
- 信息流卡片仍用 feedRelative 周粒度；
- 真机前后对比：改前同屏混用「2 天前 / 11-23 00:06」，改后全部「11月26日 08:03」。

### 消息列表头像档位（Android 已完成）

- 会话行头像 48→40，与 Web ChatListItem 移动端、站内通知行/用户行一致；
- 在线点/群聊角标随头像尺寸调整，文字与未读徽标不变；
- 设计稿消息画板为空态，无对应图层；
- 真机前后对比：改前头像偏大，改后与其它列表行同档。

### 消息列表未读标题（Android 已完成）

- 未读会话标题 700（Bold），已读 500（Medium）；
- 迭代：SemiBold(600) 在系统字体下与 Medium 无差异，改 Bold 才可辨；
- 设计稿消息画板为空态，以 Web 契约为准；
- 真机前后对比：游客·3wt6 未读标题明显加粗。

### 聊天输入栏发送钮（Android 已完成）

- 文字「发送」→ 40dp 圆形图标按钮；
- 空输入 surface+border+次色图标，有内容 accent+白图标，发送中 spinner；
- 新增 ic_send 矢量；
- 真机前后对比：改前灰字按钮，改后圆形纸飞机（禁用/激活两态都验证）。

### 聊天更多操作面板（Android 已完成）

- 三个独立胶囊 → 单个 border 容器 + 三个 flat 按钮；
- 按钮 44dp、圆角 8、图标 16 次色，对齐 Web；
- 设计稿无聊天页画板，以 Web 为准；
- 真机前后对比：改前三块软底卡，改后一个描边面板。

### 聊天气泡元信息（Android 已完成）

- 私聊/群聊两处：对方昵称 11→14 Medium，引用块改 subtle 胶囊 + 12sp；
- 群聊发送钮同步改为 40dp 圆形图标；
- 时间/已编辑/已读勾未改；
- 真机前后对比：私聊/群聊均为胶囊引用、昵称 14、圆形发送。

### 聊天时间/日期字号（Android 已完成）

- 气泡时间、「· 已编辑」、日期分隔统一 12sp（caption）；
- 对齐 Web text-xs；已读勾 14dp 不变；
- 真机前后对比：23:59/01:39/昨天略增，行高不变。

### 群聊页头在线点（Android 已完成）

- 移除群头像蓝点与 onlineCount 参数；
- 群组无在线态，与 Web/设计稿 87:3529 一致；
- 群名/成员数/返回钮不变；
- 真机前后对比：改前群头像右下蓝点，改后干净头像。

### 私聊页头头像（Android 已完成）

- 私聊页头补 32dp 对端头像 + 在线点，结构对齐群聊页头与 Web ChatView；
- 头像尺寸与群聊页头一致（avatarXs）；
- 昵称/状态可点进主页；
- 真机前后对比：改前无头像，改后有头像（离线态无点）。

### 群聊页头群徽标（Android 已完成）

- 头像右下补 16dp 群徽标（白圈+accent+9dp 群图标），位置对齐设计稿 87:3529；
- 与消息列表群角标同款，语义为“群组”而非在线；
- 真机前后对比：改前空头像，改后右下群徽标。

### 聊天页头头像尺寸（Android 已完成）

- 私聊/群聊页头头像 32→40（avatarSm），对齐设计稿 87:3529 与鸿蒙 ChatPageHeader；
- 群徽标/在线点仍贴右下；
- Web 36 → 后续对齐项；
- 真机前后对比：私聊/群聊页头头像放大到 40。

### 个人中心分组图标（Android 已完成）

- 「我的内容」图标由双人改为四宫格，对齐设计稿 87:3393 与 Web LayoutGrid；
- 标题/副标题/5 行内容不变；
- 真机前后对比：改前双人图标，改后网格图标。

### 个人中心在线徽标（Android 已完成）

- 移除自己的「在线」徽标，对齐设计稿 87:3393 与 Web IdentityHero self 模式；
- 访客徽标保留；
- 真机前后对比：改前昵称旁「在线」，改后干净。

### 设置页副标题（Android 已完成）

- 副标题从独立白色胶囊改为 PageHeader subtitle，标题下普通文字；
- 与 Web PageHeader 及其它页面口径一致；
- 分区/设置项/按钮不变；
- 真机前后对比：改前胶囊悬空，改后标题下副标题。

### 设置页账号安全区文案（Android 已完成）

- 标题改为「账号与安全」，描述与 Web 一致；
- 修改密码/登录设备副文案对齐 Web；
- 删除账号端侧入口保留；
- 真机前后对比：改前三处文案不同，改后与 Web 一致。

### 设置页与 Web 的结构/文案对照（待决策项）

本轮已对齐：账号与安全区标题、描述与两行副文案（PR #561）。其余差异属结构/信息架构层面，暂不单端改动：

- **通知偏好拆分**：Web 独立「通知偏好」分区（推送通知/附近新瞬间通知）；Android 合并进「隐私与安全」卡片。
- **互动与发现**：Android 有「允许被搜索/允许关注/允许私信」三组开关，Web 设置页只有「允许被关注」；其中「允许被搜索/允许私信」为端侧额外入口，涉及接口与产品口径，未擅自删改。
- **资料展示**：Android 有「关系列表/群组列表/反应过的瞬间/统计信息」四组可见性开关；Web 对应项在 PrivacySection 中为「社交列表可见/群组列表可见/反应瞬间可见」，文案与分组不同。
- **我的内容副标题**：Web「你的瞬间、群组与社交关系都在这里」vs 设计稿/Android「内容与关系资产」；改 Web 需前端环境与浏览器同条件截图，未在本轮处理。

结论：设置页已完成“标题/描述/行文案”层面对齐；分区拆分与端侧额外开关需产品定稿后再统一，避免单端删功能。

### 三端一致性待决策清单

以下差异已确认现状与影响面，但涉及产品口径或需前端/浏览器环境，暂不单端改动；按推荐方案确认后逐项执行。

| # | 差异 | 现状 | 推荐方案 | 影响面/阻塞 |
|---|---|---|---|---|
| 1 | 设置页通知偏好 | Web 独立「通知偏好」分区；Android 合并在「隐私与安全」 | 两端都保留分组，Android 后续拆出独立分区（不改接口） | 纯 UI 结构调整，需 Android 截图证据 |
| 2 | 互动与发现额外开关 | Android 有允许被搜索/允许私信；Web 仅允许被关注 | 保留 Android 端侧能力，Web 后续补齐同款开关 | 涉及 API 是否已有开关字段，需后端/产品确认 |
| 3 | 资料展示文案 | Android 关系列表/群组列表/反应过的瞬间/统计信息；Web 社交列表/群组列表/反应瞬间可见 | 以 Android 更具体文案为准，Web 同步 | 需前端环境与浏览器截图 |
| 4 | 我的内容副标题 | Web「你的瞬间、群组与社交关系都在这里」；设计稿/Android「内容与关系资产」 | 以设计稿为准，Web 改为「内容与关系资产」 | 需前端环境与浏览器截图 |
| 5 | 聊天页头头像 | Web 移动端 36；设计稿 87:3529/87:3393 与 Harmony/Android 为 40 | Web 移动端改 40 | 需 worktree 前端环境与浏览器同条件截图 |

阻塞共性：Web 改动需要可预览的 worktree 前端环境与浏览器走查截图；当前 Docker 主环境只挂主树，worktree 源码无法直接预览。

### 附近页页头地图入口（Android 已完成）

- 第二个动作由实心定位针改为 lucide map 折页图标，对齐设计稿 87:4409 与 Web MapIcon；
- 搜索/定位胶囊/统计/列表不变；
- 真机前后对比：改前定位针，改后地图图标。

### 附近的人预览卡（Android 已完成）

- 四行包进 SystemCard，对齐设计稿 87:4409 与 Web ListContainer；
- 行内容/关注按钮/空态不变；
- 真机前后对比：改前四行裸铺，改后卡内行。

### 设置页通知偏好分区（Android 已完成）

- 附近新瞬间通知从「隐私与安全」卡移入独立「通知偏好」分区；
- 隐私与安全只保留可见性/位置共享；
- 真机前后对比：改前通知项在隐私卡尾部，改后独立分区。

### 设置页分区顺序（Android 已完成）

- 账号与安全移至资料展示之后，整体顺序对齐 Web；
- 只移动区块，内容/回调/弹窗不变；
- 真机前后对比：改前账号与安全紧跟账号信息，改后先通知偏好/隐私/互动/资料，再到账号与安全。

### 设置页举报/分享入口（Android 已完成）

- 我的举报/我的分享从系统与关于移入资料展示卡末尾；
- 顺序与 Web PrivacySection 一致（举报在前）；
- 系统与关于保留版本/检查更新/屏蔽名单/管理后台/退出登录；
- 真机前后对比：改前在系统卡内，改后资料展示卡末尾。

### 附近群组叶子页列表卡（Android 已完成）

- 新增 NearbyGroupListCard：圆头像/分类胶囊/状态点/成员距离/右对齐加入；
- 枢纽页封面卡不变；
- 真机前后对比：改前通栏封面+通栏加入，改后圆头像+小号加入。

### 附近群组页页头（Android 已完成）

- 页头 trailing 改在线人数 + 搜索 + 地图；
- 移除 + 创建群组（我的群组页保留）与定位针；
- 在线数统计改为成员在线数求和；定位胶囊单独一行；
- 真机前后对比：改前 +/搜索/定位针 + 下方“4 个群在线”，改后“● 14 人在线”+ 搜索 + 地图。

### 附近群组分类 chips（Android 已完成）

- 水平内边距 12→8dp，7 类全部可见；
- 高度/选中态/描边/筛选逻辑不变；
- 真机前后对比：改前「阅读」被裁切，改后 7 类完整展示。

### 附近群组空态（Android 已完成）

- 文案改为「没有找到相关群组 / 换个分类看看，或去全景地图发现身边的圈子。」；
- 图标改为人群图标（accent-soft 圆底 + accent 色）；
- 真机前后对比：改前刷新图标+旧文案，改后人群图标+稿件文案。

### 附近瞬间页头地图图标（Android 已完成）

- 地图入口 Place → ic_map，与 87:3995/附近群组页一致；
- 真机前后对比：改前定位针，改后地图图标；
- 遗留：设计稿定位胶囊与标题同行，Android 仍为标题下一行，待后续对齐。

### 网站流量统计（Web 管理后台，新增）

- 入口：管理后台模块导航「流量统计」→ `/admin/traffic`；
- 指标条：浏览量 PV / 访客 UV / 人均浏览；时段 24 小时、近 7 天、近 30 天；
- 柱状图：按小时/按天 PV/UV 分组柱，空桶补零；热门页面 Top 10；
- 采集：Web 路由切换 `afterNavigate` 上报 pathname（keepalive、失败静默）；
- 隐私：只存匿名 visitor_hash（按天哈希）、path、referrer_host，不存 IP/UA/账号；
- 已验：桌面 1280 深色（真实数据 9 PV / 3 UV）、空数据态；浅色与移动端视口待补走查。

### 聊天撤回态与操作面板（Android 已完成）

- 撤回文案补斜体，对齐 Web MessageBubble；
- 操作面板改可滚动，5 项（含撤回）完整可见；
- 真机：YAL-AL50 / Android 10 / WQCDU20414003234，改前撤回非斜体、面板缺撤回；改后斜体且撤回可见。

### 通知中心设计稿同步（Figma 87:4613）

- 对照 Android 实机（YAL-AL50 / Android 10）与 Web `/notify`：搜索框、平台公告卡、新消息卡结构一致；
- 设计稿补齐搜索框、新消息卡（图标 + 未读点 + 标题/时间 + 摘要）、全部计数与「没有更多了」；
- 未改代码；后续如调整通知卡圆角/间距，以本画板为准。

### 通知分类空态文案（Android）

- 分类空态描述由「或切回「全部」」改为「或去附近逛逛」，与 Web `/notify`、Figma `1111:35` 一致；
- 真机 YAL-AL50 / Android 10：附近分类空态改前/改后同条件截图；标题、图标、无 CTA 均未变。

### Web 通知空态 CTA（已对齐）

- 未读/分类/搜索空态移除「去附近看看 / 逛逛热门瞬间」按钮，与 Figma `1111:35`「无 CTA」和 Android 一致；
- 桌面 1280 深色、未读 0/附近 0 条件实测，标题/描述/图标无变化。

### Android 搜索框清空按钮

- 通知/消息/群组等复用 `SearchInput` 的搜索框，有内容时右侧显示清空按钮；
- 48dp 命中、`contentDescription=清空搜索`、点击后焦点保持；真机 YAL-AL50 改前/改后同条件截图。

### Android 通知分类过滤（已修复）

- 根因：原始 type（reaction_added 等）与分类 id（reaction 等）直接比较；
- 修复：按 Web 同口径归一后比较，点赞/关注/评论/附近均有数据；
- 真机 YAL-AL50：点赞档改前空态、改后有「有人回应了你的内容 · 👍」；单测通过。

### Android 全局搜索清空按钮

- `SearchScreen` 关键字框有内容时显示清空按钮，清空后重置分类与提交态并保持焦点；
- 真机 YAL-AL50：搜索 R2 改前无清空入口、改后有 ×，点击后输入为空；
- 与 `SearchInput`（消息/通知/群组）行为一致。

### Web 聊天页头头像（响应式 36/40，已复核）

- Figma 桌面会话头 36×36（`87:15288`）、移动端 40×40（`934:101`），设计稿本身为响应式双档；
- `ChatView` 恢复 `compact ? 36 : 40`，桌面 1280 实测 DOM `2.25rem`，与桌面画板一致；
- 上一版「统一 40」属误判，已回退。

### Figma 头像图层命名（已规范）

- 桌面会话头头像重命名为 `头像照片 / AvatarPhoto`、`头像圆底 / AvatarInner`、`头像内容 / AvatarContent`；
- 视觉与 36×36 尺寸不变，巡检脚本可按语义名识别，避免再次误判「无头像」。

### Android 通知分类档补全分页（已修复）

- 改前：分类档只过滤首屏数据，较早通知（如 QA 的 nearby_new_moment）导致「该分类下暂无通知」误判；
- 改后：切档自动补全分页再过滤，附近档显示 Mika 通知；加载中显示「正在加载通知…」；
- 真机 YAL-AL50 同账号/同数据改前空态、改后有数据。

### 个人中心「我的内容」标题（移动端三端一致）

- Figma 移动端 `564:21` 字符「我的内容」，图层名已同步；
- Web 移动端 / 鸿蒙由「个人数据」改为「我的内容」，Android 原本一致；
- 副标题按形态保留：移动「内容与关系资产」、桌面/平板长句；
- Web 390×844 改前/改后同名区块截图核对；鸿蒙 `assembleApp` 构建通过。

### 附近瞬间/附近的人空态（按 1117:35 对齐）

- Android 附近瞬间改为「附近还没有瞬间 / 去全景地图看看身边正在发生什么，或者发布属于你的第一条瞬间。」；
- Android/鸿蒙附近的人标题统一「附近暂时没有匹配的用户」；
- 北京锚点真机改前/改后同条件截图；鸿蒙 CompileArkTS 通过；Web 原本一致。

### 附近瞬间空态主按钮（1117:35）

- Web/Android 空态增加「发布第一条瞬间」主按钮，分别接发布浮层与 Routes.PUBLISH；
- 仅默认档显示，标签筛选空态不诱导发布；
- Web 390×844 北京锚点、Android 北京锚点同条件改前/改后截图；主按钮为 accent 实心。

### 附近空态图标语义化

- Android 附近瞬间/附近的人空态由默认 Refresh 改为 image/users 语义图标（accent 软底）；
- 北京锚点同条件改前/改后截图；与 Web 空态图标语义一致。

### 附近筛选胶囊形状（已修正）

- Android 共用 `NearbyFilterChips`：选中 accent 实底 28dp 高胶囊，未选中纯文字无底；附近瞬间/附近的人/附近群组一致；
- `NearbyFollowButton` 同步固定 28dp 高，避免 padding+heightIn 叠加变圆；
- 真机改前/改后截图：2 字标签不再被撑成圆形。

### 附近筛选选中态（Web/Harmony 已对齐）

- Web `TabBar` 新增 `activeTone`，附近三页用 solid：accent 实底 + 反色字；
- Harmony `TabsPillGroup` 新增 `filterSolid`，附近的人页启用；
- Web 390×900 同页改前/改后截图；Harmony CompileArkTS 通过（真机仍离线，无法截图）。

### 通知中心筛选 tab（三端文字型）

- 按 87:4613 由胶囊改为纯文字：选中深字 semibold + accent 未读徽标，未选中灰字；
- Web TabBar 新增 text 变体；Android 替换 TabPills；Harmony TabsPillGroup 新增 text 变体；
- Web 390×900 与 Android 真机改前/改后截图；Harmony CompileArkTS 通过。

### 通知文字 tab 触控热区

- Android 通知 tab 行 `heightIn(min=44.dp)`，文字仍 14sp；
- Web text 变体补 `hit-slop-y-44`，视觉不变；
- Android 改前/改后截图核对行高与对齐。

### 通知页头未读副标题（已移除）

- 按 87:4613 去掉页头重复未读文案，未读数只保留在「全部」tab 徽标；
- Web 访客态、Android QA 账号改前/改后同条件截图；Harmony CompileArkTS 通过。

### 通知搜索与筛选顺序

- Web 按 87:4613 将筛选 tab 从页头下方移入正文，位于搜索框之后；
- 390×900 深色改前/改后截图；桌面/平板共用同一顺序。

### 鸿蒙通知搜索与筛选顺序

- 按 87:4613 将筛选 tab 移到搜索框之后；组件样式不变；
- 鸿蒙真机离线，仅 CompileArkTS 验证，端上截图待设备恢复。

### Android 通知未读徽标口径

- 由已加载条目数改为服务端 unread_summary 总数；
- 造 40 条未读后：改前徽标 20（首屏），改后 46（服务端总数）；
- 造数已清理。

### Android 通知空态图标

- 两处空态由默认 Refresh 改为 Bell + accent 软底；
- 搜索 zzz 同条件改前/改后截图。

### 通知平台公告筛选与选中下划线

- 新增「公告」筛选：平台公告只在公告档展示，默认全部不再常驻；
- 文字 tab 选中态增加 2px accent 下划线（Web/Android/Harmony）；
- Web 390×900 与 Android 真机改前/改后截图；Figma 87:4613 已同步。

### 鸿蒙公告档空态

- 公告档按 announcements 判空，文案改为「暂无平台公告」；
- 真机离线，仅 CompileArkTS 验证。

### 鸿蒙通知空态图标

- 通知/公告空态图标改为铃铛，与 Web/Android 一致；
- 真机离线，仅 CompileArkTS 验证。

### 通知筛选按压反馈与公告搜索

- Android tab 去掉矩形 ripple，仅保留选中下划线；
- 公告档保留搜索框，本地过滤公告标题/内容；
- Web/Android 改前（无搜索）与改后（搜索 + 过滤空态）截图。

### 移动端非底部导航页返回键

- 规则：仅底部导航一级页可无返回，其余页面必须有返回钮；
- Web 附近瞬间/的人/群组补 onBack；Android 已具备；
- Figma 87:3995 增加返回钮、定位胶囊另起一行；
- Web 390×900 改前/改后截图。

### 附近二级页移除导航级入口

- Web/Android 附近瞬间/的人/群组去掉搜索/地图按钮；
- Figma 87:3995 删除图标，定位恢复同行；
- Web 390×900、Android 真机改前/改后截图。

### 二级页隐藏底部导航

- Web/Android 附近二级页不再显示底栏，只保留返回；
- Figma 87:3995 删除底部导航节点；
- Web 390×900 与 Android 真机改前/改后截图。

### 鸿蒙附近二级页页头

- 附近的人/群组补返回钮，移除搜索/地图入口；
- 真机 BRA-AL00 / HarmonyOS 7.0.0.111 截图：返回可见、无底栏、无搜索/地图。

### 个人中心页头（对齐 Android）

- Harmony 标题 24→20、补通知铃铛；Figma 87:3393 补铃铛；
- 真机 BRA-AL00 改前/改后截图，详见 mobile-ui-parity-audit.md。

### 首页卡片（鸿蒙对齐 Android）

- 作者行内联地点、时间移至操作行右侧、零计数显示 0；
- 无线真机需 hdc rport 8888，否则预签名图片不可达会误判为无图；
- 真机 BRA-AL00 改前/改后截图。


### Web 首页卡片（对齐 Android/Figma）

- 地点从底部标签行移到作者行 `昵称 · 地点`；
- 相对时间固定到操作行右侧；
- 零计数显示 `0`（`placeholderLabels={false}`），不再显示「赞 / 评论」；
- 390×844 深/浅两套改前/改后截图；Figma 首页原本为该方法，无需改稿。


### 鸿蒙图标 SVG 与顶部快捷按钮

- `LucideIcon` 恢复 rawfile SVG 渲染，修正 ColorFilter 偏移量 0–255→0–1，图标可正确随主题染色；未收录的长尾图标仍回退系统符号。
- 首页搜索/通知：36 ghost → 40 圆形 surface；`SystemPageHeader` 右侧图标操作默认 36 neutral → 40 surface，与 Android 顶部圆形操作钮对齐。
