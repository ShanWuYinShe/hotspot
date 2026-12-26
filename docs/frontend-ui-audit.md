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
| 瞬间卡三族 | 白卡 `MomentFeedCard`（首页 / 附近预览 / 搜索热门动态）、紧凑媒体卡 `MomentWallCard`（附近瞬间，封面 8:9 + 遮罩信息）、4:5 封面砖 `MomentGridTile`（我的瞬间）；`NearbyImageCard mediaOverlay`（三叶等整卡图场景）、`MediaOverlay` 原语（顶/底遮罩、fallback 渐变+0.08 水印、强遮罩徽章、白图标操作键）；布局树实测 feed 0.800、封面砖 0.800；无 border；多图 1/N；fallback 主题色文字；瀑布流单卡宽由页面按实测墙宽显式下发（FlowItem 子节点 `width('100%')` 基准不可靠） |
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

### 鸿蒙悬浮 Dock 与屏幕方向

### 鸿蒙 Dock 底带触摸隔离

- Dock 覆盖层底带增加透明阻挡层：除胶囊导航本身外，两侧空白与底部安全区不再把点击透传给下方卡片，避免点系统小白条附近时误进详情；胶囊导航仍可正常切换。

### 首页分段栏：按钮填满轨道（三端统一）

- 分段控件（`segmented`）轨道高 34，选中块填满轨道内高、不留纵向内距，按钮与外框只隔一层发丝描边；规格与取数口径见 `docs/design-system.md` §18「轨道几何」。
- 三端落地：鸿蒙 `TabsPillGroup`（胶囊高 = `SEGMENTED_TRACK_HEIGHT`，`responseRegion` 外扩热区）、Android `SegmentedTabs`（外层 Box 热区外扩到 44）、Web `TabBar.svelte`（`h-[34px]` + `hit-slop-y-44`）；设计稿 `755:22` / `755:82` 已同步。
- 底部 Dock 同轮统一为圆角矩形（圆角 20、面板高 60，手机与平板同形态），三端与设计稿 `87:668` 及各画板一致。

- 加强触摸隔离：底带 Stack 与胶囊 Row 均监听触摸并 stopPropagation，同时胶囊 Row 兜底 onClick 吞掉图标间空白；验证空白侧翼、Dock 上方透出卡片不跳转，四个 Tab/FAB 仍可点击。

- 根因修正：覆盖层原本用 HitTestMode.Transparent，按 ArkUI 语义会同时放行兄弟节点命中（即使点中 Dock 子节点，下层卡片仍参与测试）。改为默认命中（Default）：Dock 底带内阻止下层内容，底带外页面点击不受影响。

### 鸿蒙首页 / 附近瞬间卡改为图片优先叠层（对齐 Figma 33:38424）

- 问题：鸿蒙 `MomentFeedCard` 是「作者行 → 方图 → 正文 → 标签/位置 → 操作行」纵向堆叠，卡高约 330vp，双列一屏只放得下一行多；Figma 首页「信息流卡片 1 / Feed card」是 174×232（3:4）的图片优先卡：图片铺满整卡，作者行压顶部（24 头像 + 昵称），正文/标签/动作/时间压底部（顶 43 / 底 102 的遮罩），整卡高度只有 232。
- 改动：`MomentFeedCard` 新增 `buildOverlayCard` —— 3:4 `Stack` + 图片铺满（`ImageFit.Cover`）+ `CardScrimTop`/`CardScrimBottom(58%)`，作者行（头像/昵称/多图角标）压顶部，正文 2 行、`#标签 · 📍位置`、`MediaActionButton` 点赞/评论与相对时间压底部；无图/加载失败走 `CardFallbackBackground(QUOTE)` 文字海报；通栏 2.2:1 的搜索热门动态保留原图文分层（`buildStackedCard`）。
- 结果：首页双列卡高约 330 → 230vp（3:4），一屏可见 2 行卡；图片、作者行、正文、动作全部叠在图上，和 web `HomeFeedItem`、Android `MomentCard` 的图片优先结构一致。
- 证据：鸿蒙真机（BRA-AL00）首页改前/改后截图；Figma 设计卡截图对照。

### 三端图标尺寸收敛（页头 20/24 / 最小 14 / 热区 ≥44）

- 体检结论：Web 226 个图标里 56 个 <16px（36 个 <14px），根因是 `ActionIconButton` 默认按 `size×0.42` 推导（36→15、32→13），34 处调用有 30 处未传 `iconSize`；鸿蒙 9 个卡片元信息图标用 `FONT.SIZE.XS/XS2`（11/10vp）当图标尺寸，个人中心页头铃铛 15、搜索页返回 16；Android 主体达标（导航 24 / 页头动作 24/44 / 返回 20 / 列表行 20），问题集中在自绘浮层（瞬间详情 18/36、地图 15–16）与三个小热区纯图标控件（发布页移除 12/20、换头像 12/22、聊天发送 18/40）。
- 修复口径：图标最小可见档 14；页头返回 20、页头动作 24（36 视觉圆 + 44 热区）；压图/状态角标与分段选中勾 12 属特例；纯图标可点控件热区 ≥44。
- Web：`ActionIconButton` 默认改档位推导（36→24 / 32→18 / 其余 16），8 个返回钮显式 20；卡片元信息、关注 chip、附近页定位 chip 10→14，多图/通知角标 10→12，换头像 12→16，评论点赞 14→16。
- 鸿蒙：`UserCard` / `GroupCard` 的 8 处 10–11vp 图标改 `ICON_SIZE_2XS`(14)；个人中心页头铃铛 15→24；搜索页返回 16→20；桌面顶栏显式 16。
- Android：瞬间详情浮层（返回 20 / 动作 24 / 热区 44）、地图浮层（返回 20 / 筛选 16 / 缩放与浮钮 20，热区 ≥44）、发布页移除 16/44、换头像 16/44、聊天发送 20/44、取消回复 44、搜索空态 32、评论点赞 16、卡片位置 pin 与置顶 14。
- 证据：Web 390×844 前后对比图（详情 / 设置 / 附近 / 我的 / 编辑资料）、Figma 移动端「附近的人」改后截图、鸿蒙真机改前截图 + hvigor 构建通过、Android `assembleDebug` 通过。
- 契约沉淀：`docs/design-system.md` §12.2 增加「图标最小可见档 14 / 页头 20·24 / 纯图标热区 ≥44」；skill `hotspot-frontend-style` 与 `hotspot-harmony-ui` 同步口径；Figma 改动见 `docs/figma-change-log.md`（2026-12-06 条，含改前命名版本）。

### 鸿蒙 8 位 ARGB 与 withAlpha

- 主题调色板 borderColor 等为 #AARRGGBB（8 位）；withAlpha 之前再次前置 alpha，得到 10 位非法色串，ArkUI 回退黑色（浅色主题卡片硬黑描边）。
- 修复为 8 位输入替换原 alpha、保留 RGB；6 位输入逻辑不变。同页对照：旧实现边框纯黑，修复后为正常半透明蓝灰。

### 鸿蒙 Dock 命中范围收敛

- 根因：Dock 覆盖层虽只画底部胶囊，但外层是全高 Column，默认命中会拦截整页；用户表现为除底栏外全页面点击无响应。
- 改为 position 绝对定位的底带（rootHeightVp 由根 Stack onAreaChange 提供），触摸阻断只覆盖底带矩形；页面其余区域恢复点击。

### 页头工具图标统一为 ghost + 24 字形

- 首页去掉搜索/通知的圆形底，附近页搜索/地图加大到 24；SystemPageHeader 所有右侧动作默认 ghost、44 热区、22 图标。
- Android HeaderIconButton 去掉 subtle 圆底、图标 20→24；Web ActionIconButton 新增 iconSize，首页/附近页 44 热区 + 22 图标。三端与 Figma ghost 图标契约一致。

## 2026-12-08 补充（媒体降级态三端统一：无图 / 加载失败）

### 背景与问题

浏览器巡检（27 页桌面 + 5 页移动，seed 账号登录态）发现首页 / 我的瞬间 / 搜索结果 / 详情右栏多处
「图片位是一块空黑矩形」——例如 `/moments/moment_seed_01` 右栏「更多动态」首条的缩略图、`/users/user_seed_lumos`
的瞬间网格首格、首页信息流首卡的图片位。根因分两层：

1. **视觉层**：web 端降级底是 `--cst-surface-card-fallback` = `--cst-surface-primary`（纯色），与卡片自身的
   `bg-surface-island` 几乎同色 → 暗色主题下读成「破洞」；鸿蒙是三段渐变 + 8% 水印图标，Android 是纯色 island
   → **三端三种表现**，且 web 侧 `.surface-accent-gradient`（实为 `background-color: surface-island`）名不副实。
2. **数据层**：dev 库残留旧版种子格式的媒体行（`storage_key = published/user_seed_lumos/upload_<hash>.jpg`，
   对象早已不在 SeaweedFS）→ S3 返回 403，前端 `fadeImage` 保持 opacity 0 → 用户看到破图位。

### 改动

- **规范**：`docs/design-system.md` §15/§17 写死「媒体降级态」唯一口径——降级底 = 135° 三段渐变
  （cardFallbackStart 0% → cardFallbackMid 55% → surfaceBackground 100%）；纯文字卡**不叠任何引号/水印装饰**
  （正文即视觉；用户此前明确反馈压字水印「灰影费眼」），仅「图片位无正文」时给居中 accent 8% 水印图标。
- **Web**：新增 `--cst-palette-card-fallback-start/mid`（三主题×明暗，与鸿蒙 ColorConfig 同 hex）+
  `--cst-surface-card-fallback-start/mid`，`--cst-surface-card-fallback` 改为三段渐变；新增
  `.surface-card-fallback` 工具类；`MediaCard` 加载中/无图/失败三态统一走降级面（旧的
  `surface-accent-gradient` 移除），水印三态（默认 Photo 图标 / 自定义 / `watermark={null}` 关闭）；
  `.media-placeholder`（列表小缩略图槽）自动获得渐变底 → 「破洞」消失。
- **Harmony**：`CardFallbackBackground` 增 `showIcon` 开关，纯文字卡（`MomentFeedCard`）传 `showIcon: false`，
  与 web/Android 的「正文即视觉」同构；渐变色值沿用端上已验收实现，作为三端共享源。
- **Android**：token 生成器新增 `surface-card-fallback-start/mid` → `Tokens.kt` / `design-tokens.json` 重新生成；
  `HotSpotColors` 增两色；`MomentCard` 无图/失败态改三段渐变底（原来是纯色 island），并移除前景彩色引号。
- **CI**：`check-cross-platform-colors.mjs` 新增 cardFallbackStart/Mid 映射（16 组映射），
  跨端色值逐值校验从「人工核对例外」升级为机器校验；`check-cross-platform-watermark.mjs` 注释同步。

### 验证

- 前端 `bun run check` 0 error；`bun run test` 163 文件 / 1005 用例全过（改 4 条契约用例 + 新增 1 条
  「纯文字卡 watermark={null} 不渲染水印」）。
- 跨端脚本：主题一致性 OK、跨端色彩 16 组 OK、跨端刻度 OK、氛围画布 OK、整卡遮罩 OK、水印透明度 OK、
  Android token 逐值 OK（3 主题 × 明暗 × 语义色 78 项）。
- Android `assembleDebug` 通过；鸿蒙 `hvigor assembleApp`（buildMode=debug）TYPE CHECK + BUILD SUCCESSFUL。
- 浏览器巡检复跑：首页 / 搜索 / 详情右栏 / 资料页的降级位改为「有色可辨的降级面 + 纯文字卡正文直落」，
  无破图位、无破图标。

### 未验证 / 后续

- **鸿蒙真机像素未复核**（本轮只做构建 + 布局树）：`showIcon: false` 的文字卡观感需真机确认；
  端上回归清单沿用 `docs/ui-improvement-handoff.md` 的 harmony checklist。
- **Figma 未改稿**：降级态是运行时失败态，设计稿不表达该状态，色值沿用鸿蒙已验收实现；
  若要在规范页登记 cardFallback 变量，需在具备 Figma MCP 的会话补做（见 `docs/figma-change-log.md` 本轮条目）。

## 2026-12-08 补充（Round 2：桌面首页信息流断点悬崖 + Round 1 的 Android 端上复核）

### 桌面首页信息流在 1280 宽退化成「1 列巨卡」

- **现象**：1280×800 视口下，首页信息流只排得下 1 列 618px 宽的整卡（高 773px），
  标题与「点赞/评论/时间」操作行整块落在首屏之外（实测 title top=770 > vh=632，actions top=813），
  用户首屏只看到一张照片 + 作者行，看不到任何文案与互动入口。
- **根因**：`SplitPageLayout` 的右 rail 在 ≥1280（xl）出现，主列被压到 ~618px；
  首页 feed 的 `minTrackRem={20}`（320px）使 auto-fill 在 618px 内只排得下 1 列
  → 单轨被拉伸成 618px 的「巨卡」（违反 layout skill「禁止拉成巨卡」的硬约束）。
- **改动**：首页 feed 最小轨宽 20rem → **18.75rem**（与 `AdaptiveCardGrid` 默认一致），
  骨架栅格类串同步（`repeat(auto-fill,minmax(18.75rem,1fr))`），骨架→内容零位移。
- **实测（agent-browser 取数，seed 登录态）**：

| 视口 | 改前 | 改后 | 标题/操作行首屏可见 |
|---|---|---|---|
| 1024×768 | 2 列 × 348 | 2 列 × 348（不变） | ✓ / ✓ |
| 1280×800 | **1 列 × 618** | **2 列 × 301** | ✗ → **✓** |
| 1440×900 | 2 列 × 380 | 2 列 × 380（不变，设计稿档） | ✓ / ✓ |
| 1920×1080 | 3 列 × 392 | 3 列 × 392（不变） | ✓ / ✓ |

- **骨架 parity**：同容器宽度下实测骨架栅格 `301.203px 301.203px` = 内容栅格 `301.203px 301.219px` ✓。
- **Figma**：1440 档（设计稿桌面画板宽度）栅格与改前完全一致，无需改稿。

### Round 1「媒体降级态」的 Android 真机复核（补上一轮缺口）

- 设备：YAL-AL50（华为 nova 5，Android 10，1080×2340）真机，`adb reverse tcp:8888 tcp:8888` +
  `-PHOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888` 构建 debug 包安装；
- 走查：登录 qa@hotspot.local → 首页信息流滚动到纯文字瞬间卡 →
  **cardFallback 渐变底可见、无前景彩色引号** ✓（与 web 同构）；
- 列表到底：末卡完整可见 + 「没有更多了」收尾 + 与底部 Dock 之间留白充足，无截断 ✓。

## 2026-12-08 补充（Round 3：零计数动作行三端同口径 + 平板断点首次纳入巡检）

### 零计数时 web 网格卡显示「赞 / 评论」，与首页大卡、鸿蒙、Android 不一致

- **现象**（平板 834×1136，`/nearby/moments`）：网格卡的点赞/评论计数为 0 时显示**文字标签**
  「赞」「评论」；而同一产品的首页大卡（`HomeFeedItem`）、鸿蒙 `MomentFeedCard.formatCount`、
  Android 首页信息流都显示**数字 0** → 同一 App 内两种表现、且三端不一致。
- **根因**：`ImageCardActions` 有 `placeholderLabels` 开关（默认 true = 显示占位文案），
  但只有首页大卡传了 `placeholderLabels={false}`；网格卡（`MomentCard`：附近瞬间 / 我的瞬间 /
  枢纽预览）走默认值 → 分裂的根因是「同一原语上留了一个只有一处覆盖的开关」。
- **改动**：删除 `placeholderLabels` 开关，零计数一律显示数字 0（原语不再有分裂入口）；
  契约测试改为断言「零计数显示 0、不出现占位文案」。
- **三端口径复核**：鸿蒙 `MomentFeedCard.overlayActionLabel → formatCount` 输出数字 ✓；
  Android 真机（YAL-AL50）信息流实测「♡ 0  💬 0」✓；web 首页大卡 `placeholderLabels={false}` → 0 ✓。
- **文档纠偏**：`docs/harmony-rebuild-decisions.md` 里「计数为 0 时显示「赞 / 评论」占位文案」的
  说法与端上实现不符，已改为数字 0 口径。

### 平板断点首次纳入本轮巡检

- 834×1136 逐页巡检 12 个关键路由（首页 / 附近三页 / 通知 / 消息 / 我的 / 搜索 / 设置 /
  瞬间详情 / 用户主页 / 群组主页）：**无横向溢出、无坏图、无控制台错误、每页唯一 h1**
  （h1 计数只统计实际渲染的元素：桌面隐藏页头保留的 sr-only h1 在 <1024 时 `display:none`，
  不进无障碍树——用 `querySelectorAll('h1').length` 判定会产生假阳性）。
- 巡检中同时暴露了上面的零计数文案分裂（平板下 12 张网格卡全是 0 计数，一眼可见）。

## 2026-12-08 补充（Round 4：会话列表摘要跨端口径 + 聊天/后台/平板巡检覆盖）

### 会话列表摘要：web 非文本消息摘要空白、群聊缺发送者前缀

- **现象**：会话列表（移动/桌面共用）里，若会话最后一条消息不是纯文本（图片/视频/语音/文件/分享），
  web 的摘要整行空白（`last_message.content` 恒为 null）；群聊行也没有「发送者：」前缀。
  同一列表在 Android 显示 `[图片]` 等类型占位、群聊带「野原：…」前缀；鸿蒙显示类型占位。
- **根因**：web 直接把 `last_message.content` 当摘要用，没有按消息类型映射占位文案，
  也没给群聊行加发送者前缀；Android 侧代码注释写着「群聊预览带发送者前缀（\"野原：...\"），
  与 Web 群会话行语义一致」——**注释描述的是期望，web 侧从未实现**。
- **改动**：
  - web 新增 `lib/chat-preview.ts`（纯函数）：非文本消息按类型映射 `[图片]/[视频]/[语音]/[文件]/[分享]/[系统消息]`，
    群聊行加发送者前缀「昵称：」，无消息时私聊「开始聊天」/ 群聊「群聊已创建」；
    `useChatListData` 的私聊/群聊两处改用该函数（原来直接取 `content`）。
  - 鸿蒙 `MessagePage.formatLastMessage` 同步：补 `[分享]/[系统消息]`、群聊发送者前缀、
    无消息文案（此前为空串）。Android 已是目标口径，无需改动。
- **验证**：web 新增 `lib/__tests__/chat-preview.test.ts`（7 条用例）；三端摘要口径一致。

### 本轮巡检覆盖与两处假阳性（方法沉淀）

- **聊天页**（桌面分栏 + 移动会话 + 会话列表）：无溢出/无坏图/无控制台错误；气泡、日期分隔、
  引用归属、撤回态、图片气泡、输入栏与底部阻断带留白均正常。
- **管理后台**（概览/用户/举报/配置/审计/统计 6 页，管理员账号）：KPI 行、9 模块卡、
  举报裁决双列卡、工具栏/表头/行内动作均符合现有契约，无缺陷。
- **假阳性 1（h1 计数）**：`querySelectorAll('h1').length` 会把 `display:none` 的 sr-only h1 一并计入，
  在 <1024 断点会误报「h1=2/3」。判定必须只统计**实际渲染**的元素（项目自带 `browser-qa.sh` 已如此实现 ✓）。
- **假阳性 2（会话行点击）**：合成 `.click()` 命中的是行内文本节点（无 onClick），会误判为「点了没反应」；
  行内真正可点的是覆盖按钮（`button.absolute inset-0`）。用坐标点击/直接点覆盖按钮后，会话正常打开。

## 2026-12-08 补充（Round 5：桌面「我」页动作入口去重）

### 同一页同一功能出现两个入口：顶栏胶囊 + 身份卡动作区

- **现象**（桌面 1440×900，`/me`）：「编辑资料」同时出现在顶栏常驻胶囊（x=718，84×32）与
  身份卡右侧动作区（x=1136，240×40）→ 同一功能两个入口，其中身份卡那个还是全宽软填大按钮，
  把身份卡的视觉重量全压在两个按钮上，挤掉了原本的指标行层级。
- **口径依据**：layout skill「桌面端页头整条隐藏…**页面工具（搜索/编辑/全部已读等）要保留就放进
  `islandTrailing`**」→ 桌面端页面工具的归属地是顶栏胶囊；`ui-components.md` 的 IdentityHero 契约
  也写明「桌面两栏（右指标+动作）」→ 身份卡保留动作位即可，但同一功能不得重复。
  页面原注释已写明「同一页同一功能只允许一个入口」（此前实现与之相悖）。
- **改动**：桌面端身份卡动作区不再重复「编辑资料」（由顶栏胶囊常驻承载，且胶囊上是 primary 按钮，
  层级更准）；平板/移动没有顶栏胶囊，身份卡拇指操作区仍提供「编辑资料 + 设置」（ProfileMobile 同口径，未动）。
- **验证**：桌面 `/me` 测量改前「编辑资料」×2 → 改后仅顶栏胶囊 1 处；身份卡动作区只剩「设置」；
  平板 834 与移动 390 的入口数量与改前一致（未回归）。

## 2026-12-08 补充（Round 7：浅色主题加载期压图文字不可读 + 触控热区 44 复核）

### 浅色主题：图片加载中，白字压在浅色占位渐变上（≈1.1:1，不可读）

- **现象**：浅色主题首页信息流，图片尚未加载完成时，卡片底是 `surface-card-fallback` 浅色渐变占位，
  而压图文字（标题 / 作者行 / 标签 / 操作计数）此时已按「压在图上」用白色 → 白字压浅蓝渐变几乎读不出来。
  深色主题下同场景是白字压深色渐变 → 看不出来，所以此前所有巡检截图（默认深色）都漏掉了。
- **根因**：`MediaCard` 的压图遮罩（scrim-top / scrim-bottom）只在 `imageLoaded` 之后才渲染，
  但「有图」状态下 footer 已用 on-cover（白字）样式；于是**加载期 = 白字 + 无遮罩 + 浅色占位底**。
- **改动**：遮罩跟随「有图」而不是「图已加载」——加载期就先铺 scrim（占位底即代替图片承托文字），
  图加载完成后视觉不变；无图/加载失败态仍不铺遮罩、走主题文字色。
- **回归测试**：新增 MediaCard 用例「图片加载中即铺压图遮罩」（jsdom 下图片不加载，正好覆盖加载期）；
  改前代码上该用例失败（`expected null not to be null`），改后通过。

### 触控热区复核（audit:touch 离群 8 例）

- 浏览器实测（`getComputedStyle(el,'::before')` 取真实命中盒，不靠类名估算）：
  · `/notify` 过滤 Tab（`未读` 等 6 个）：视觉 24×23，`hit-slop-y-44` 为 ±8.5px → 有效高 **40.14px < 44** ✗
    → 修：TabBar 过滤档补 `min-h-[27px]`（与胶囊档同高的既有口径），实测有效高 **44px** ✓；
  · `/` 信息流卡作者昵称文字链：命中区宽随昵称长度 40~48px（高 44 达标）→ 属卡片内次级入口
    （同排头像按钮 50×50、整卡是主目标、视觉高 ≥24 满足 WCAG 2.2 2.5.8）→ 按既有机制登记触控 allowlist 例外。

## 2026-12-08 补充（浅色主题巡检覆盖扩展 + 门禁现状）

### 巡检维度补齐：浅色主题

此前多轮巡检的截图几乎都取自默认**深色**主题，而三主题 × 明暗是设计系统的验收矩阵（design-system
「方块验收：三主题 × 明暗关键页截图 + 软岛/画布亮度比 + 文字对比（≥4.5）」）。本轮把浅色主题纳入
逐页巡检后**新发现 2 处深色下完全看不见的缺陷**（已在 PR #666 修复）：

- 图片加载期压图白字压在浅色占位渐变上（≈1.1:1）；
- `/notify` 过滤 Tab 触控热区实测只有 40.14px（`hit-slop-y-44` 是固定 ±8.5px，视觉高只有 23px）。

### 本轮浅色主题逐页覆盖（桌面 1440×900，vibrant light）

| 页面 | 结论 |
|---|---|
| 首页信息流 | 正常（加载期缺陷见上，已修） |
| 通知 | 正常（过滤 Tab 热区缺陷见上，已修） |
| 我的瞬间 | 正常（操作行为主题次级色，实测 rgb(71,88,111) 可读） |
| 搜索（发现态） | 正常 |
| 消息（分栏 + 空态） | 正常 |
| 附近的人 | 正常 |
| 地图（左侧面板 + 吸底 CTA + 图层控件） | 正常 |
| 设置（主题 swatch / 外观模式 / 地图源 / 各类开关） | 正常 |
| 我的（身份卡 + 动作区） | 正常 |
| 用户主页 | 正常 |

结论：浅色主题下除上述 2 处外无新增缺陷。

### 质量门禁现状（main，修复后）

- `audit:a11y`：39 页全部完成扫描，serious/critical 0 → PASS（长跑时 8 例 `axe-not-loaded` 的工具侧
  失败已由 PR #668 补注入兜底修复）；
- `audit:touch`：`/notify` 过滤 Tab 6 例离群已修（有效高 40.14px → 44px），信息流昵称链按既有机制
  登记 allowlist 例外；
- `audit:keyboard`：15 项断言全过；`audit:permission`：11 项全过；`browser-qa`：27+5 页 issues 全空。

## 2026-12-08 补充（Round 11：触控门禁离群归零 + forest/inkwash 主题巡检）

### audit:touch 未登记离群：9 例 → 0 例

- 修复后整链复跑（390×844，39 页 / 扫描 968 元素 / 计入分母 907）先降到 1 例：
  聊天「跳转到引用消息」chip 高度 23px → 24px（补 `min-h-[24px]`）已满足 WCAG 2.5.8 最小 24，
  但未达项目自定的 44px 口径（该 chip 是气泡内的次级跳转入口，扩到 44 会把气泡撑高）→ 登记 allowlist 例外。
- 上一轮修复后整链复跑：未登记离群 **9 → 1 例**（剩引用 chip，其高 24px 满足 WCAG 2.5.8 但未达项目自定 44px 口径，
  已按「气泡内次级跳转入口、扩到 44 会撑高气泡」登记 allowlist 例外 → 预期归零，整链复跑结果待下一次确认）；
  该次实测：≥44 通过 662 / 登记例外 244 / 排除 61，覆盖率（含例外）73%。

### forest / inkwash 主题的逐页视觉巡检

此前巡检只覆盖 vibrant 的明暗两态，本轮补齐另外两套主题（桌面 1440×900，首页/通知/我的瞬间/搜索）：

- **结论**：三套主题在明暗两态下，卡面/软岛/文字层级、媒体降级面（cardFallback 渐变）、
  选中态与动作按钮的对比度均正常，未发现新增缺陷（vibrant 两态的结论见上一轮）。
- 三主题 × 明暗的**自动**对比度校验已由 `audit:a11y --matrix` 覆盖（6 组合），本轮补的是**视觉**复核。

## 2026-12-08 补充（Round 12：触控门禁归零 + 移动端浅色主题巡检）

### audit:touch 未登记离群归零（PASS）

整链复跑（390×844，39 页 / 扫描 968 元素 / 计入分母 907）：

```
≥44 通过: 662  登记例外: 245  排除(表单/skip link): 61
覆盖率(含例外): 73%
未登记离群: 0
结果: PASS
```

三类问题各归其位：**能修的修**（引用 chip 23→24px、通知过滤 Tab 有效高 40.14→44px）、
**相邻元素不能横向扩的登记例外**（相邻文字 Tab / 气泡内表情 chip / 气泡内引用 chip，均满足
WCAG 2.2 2.5.8 的 24×24 最小目标）、**本来即非缺陷的排除**（表单控件、skip link）。

### 移动端浅色主题巡检（390×844，vibrant light）

此前移动端只跑过深色主题，本轮补齐浅色（首页 / 通知 / 消息 / 我的 / 我的瞬间 / 附近的人 / 搜索 / 设置）：
**未发现新增缺陷** ✓ —— 两列信息流的文字海报、动作计数、作者行均可读；通知页筛选 Tab 与邀请卡、
设置页主题 swatch / 外观模式 / 地图源控件层级正常；媒体加载态在浅色主题下由 Round 7 的
「加载期铺遮罩」兜底（压图文字有底可读）。

## 2026-12-08 补充（Round 13：认证页 / 错误页巡检覆盖）

### 公共入口页面的首次逐页复核

此前巡检覆盖的是「登录后」的应用外壳，登录/注册/404 这类**新用户第一眼**与**迷路时**落到的页面未被逐页复核过。
本轮补齐（桌面 1440×900 + 移动 390×844，vibrant 明暗两态）：

| 页面 | 结论 |
|---|---|
| 登录（/login） | 正常 —— 桌面双列品牌页（左：主标题 + 3 条价值点；右：表单卡），移动单列；明暗两态层级与对比度均正常 |
| 注册（/register） | 正常 —— 同壳表单，字段与底部入口层级一致 |
| 404（未匹配路由） | 正常 —— 大号 404 + 说明文案 + 「返回首页 / 返回上一页」双动作，垂直居中 |

结论：未发现新增缺陷。

## 2026-12-08 补充（Round 14：平板浅色主题巡检覆盖）

### 平板断点（834×1136）浅色主题逐页复核

平板档此前只跑过默认深色主题，本轮补齐浅色（首页 / 通知 / 消息 / 我的 / 我的瞬间 / 附近的人 / 搜索 / 设置）：

- **结论：未发现新增缺陷** ✓ —— 平板专属壳（浮底 Dock、整宽内容列、分组软岛）在浅色主题下层级与对比度正常；
  通知页筛选 Tab / 邀请卡 / 未读行、消息页在线条与会话行选中态、设置页各控件均正常。
- 与 Round 7 的「加载期铺遮罩」修复叠加后，媒体加载态在浅色主题下同样可读（首页信息流卡顶部/底部有 scrim 承托压图文字）。

### 至此的巡检维度矩阵

| 维度 | 桌面 1440 | 平板 834 | 移动 390 |
|---|---|---|---|
| vibrant 明 / 暗 | ✅ | ✅ | ✅ |
| forest 明 / 暗 | ✅ | ✅ | ✅ |
| inkwash 明 / 暗 | ✅ | ✅ | ✅ |

- **首页信息流**已覆盖全部 18 个组合（三主题 × 三断点 × 明暗），逐张复核无新增缺陷；
  三套主题的媒体加载态在浅色下均由 Round 7 的「加载期铺遮罩」兜底（压图文字有底可读）。
- 其余页面目前以 **vibrant 明暗两态**为主覆盖（浅色/深色 + 桌面/平板/移动），
  认证页与错误页为明暗双态桌面 + 移动。


## 2026-12-08 补充（Round 16：管理后台 8 个模块页 + 发布弹层巡检覆盖）

### 管理后台其余 8 个模块页（桌面 1440×900，管理员账号）

| 页面 | 结论 |
|---|---|
| 用户管理 /admin/users | 正常 —— 工具栏 + 表格外壳 + 行内动作 |
| 审计日志 /admin/audit | 正常 —— 按断点折叠次要列，行内「详情」入口 |
| 地理统计 /admin/stats | 正常 —— KPI 行（用户/群组/动态/合计，带发丝分隔）、维度与时间筛选 chip、地图分布与高德署名 |
| 系统配置 /admin/config | 正常 |
| 标签管理 /admin/tags | 正常 |
| 群组管理 /admin/groups | 正常 |
| 角色权限 /admin/rbac | 正常 —— 角色表（权限/编辑/删除）+ 平台管理员表（授权时间/撤销 danger-soft 按钮） |
| 系统公告 /admin/announcements | 正常 |

8 页全部无横向溢出、标题/页岛/侧栏结构一致、软岛与表格层级正常，**未发现新增缺陷**。

### 发布弹层（CreateSheet，桌面 1440 + 移动 390）

- 桌面：标题「记录此刻」+ 创建群组 + 关闭；作者行（头像/昵称/位置）；正文区（占位文案 + 表情 + # 工具行 + 0/2000 计数）；
  照片位（0/9）；此刻氛围 chip 组（松弛/漫游/咖啡/展览/自然/夜色）；可见范围（附近可见 / 仅自己）；
  底部「选择氛围，让附近的人更容易找到你」+ 空内容时「发布瞬间」为禁用态 ✓ —— 结构、层级、禁用态均正常。
- 移动：底栏 FAB「发布」打开同一弹层（bottom sheet 形态）✓。
- **未发现新增缺陷**。

### 图标与正文行的硬约束

- 圆形/圆角图标容器内，图标字形包围盒中心必须与容器中心重合（误差 ≤0.5px），不能只对齐图标 Frame。
- 正文起点 ≥ 图标容器右缘 + 8px；标题与明细使用同一左基线，不允许绝对坐标压到图标底圆。
- 设计稿与三端实现按此复核；文本、日期右对齐不挤占图标安全区。

## 2026-12-08 补充（Round 17：分享页真实分享码巡检 + 媒体失败态破图裸露）

### 分享码落地页（/share/:code）真实分享码覆盖

此前只验证过无效码错误态。本轮从 dev 库 `shares` 表取真实分享码，覆盖三种类型（桌面 1440 + 移动 390）：

| 分享码 | 落地目标 | 结论 |
|---|---|---|
| `SEEDUSERPAGE` | 用户主页 /users/user_seed_lumos | 正常 —— 身份卡 + 最近瞬间 + 群组 + 反应过的瞬间四区结构完整，无横向溢出 |
| `SEEDSUNSET23` | 瞬间详情 /moments/moment_seed_01 | 正常 —— 画廊 + 作者行 + 正文 + 评论楼中楼 + 常驻输入栏 |
| `AJAM6PHPBC35` | 群组主页 /groups/group_97f0dbb8e57e69bd6ccf1cbe | 正常 —— 封面 + 简介/成员/公告 Tab + 加入群组 CTA + 统计行 |

三态在两个断点下均**无横向溢出**，标题分别渲染为「用户主页 / 瞬间详情 / 群组主页」，文案与距离/成员数等数据正常。

### 缺陷：图片加载失败时裸露浏览器原生破图图标（4 处）

巡检中用探针扫描全站 `img` 的 `naturalWidth/computed opacity`，发现 4 处失败图片仍以
`opacity: 1` 渲染 —— 即浏览器原生破图图标（含 alt 文本）直接露在页面上：

| 位置 | 组件 | 改前表现 |
|---|---|---|
| 瞬间详情画廊主图 | `MomentPostBody.svelte` | 页面顶部一块空白媒体区，左上角裸破图图标 + 「动态图片」alt 文本 |
| 用户主页群组头像 | `UserCollections.svelte` | 36px 圆形头像位内一块破图方块 |
| 用户主页「反应过的瞬间」卡图 | `UserCollections.svelte` | 120/175px 缩略图位内破图方块 |
| 我的分享条目缩略图 | `SharesPage.svelte` | 48px 缩略图位内破图方块 |

根因有两层：

1. **画廊主图**的兜底是命令式 `classList.add('opacity-0')`，而元素上同时挂着 Tailwind 的
   `opacity-100` —— 同属性工具类按**样式表生成顺序**决胜，`opacity-100` 排在 `opacity-0`
   之后恒胜出，「隐藏」等于没做（实测：改前元素 class 为
   `... opacity-100 opacity-0`，计算 opacity 仍为 1）。
2. 其余三处是**裸 `<img>`**：既无 `onerror` 兜底、也无 `use:fadeImage`（后者靠
   `img-fade/img-loaded` 类对失败图保持 opacity-0），失败即露原生破图图标。

### 改动

- 新增共享原语 `components/data-display/FallbackImage.svelte`：失败即落到降级面
  （默认 cardFallback 三段渐变 + Photo 图标水印，与 MediaCard / 鸿蒙 CardFallbackBackground 同口径）；
  不透明度**只由状态派生**（`loaded ? 'opacity-100' : 'opacity-0'`），禁止命令式追加同属性工具类；
  失败后元素仍留在 DOM 且 opacity-0，保留占位尺寸与 alt 可访问性；可传 `fallback` 片段自定义降级内容。
- 画廊主图：改为状态驱动（`imageFailed`），失败时主图与 ambient matte 同时隐藏，可见层由
  cardFallback 降级面 + Photo 水印承接；多图缩略图改走 FallbackImage。
- 群组头像 / 反应卡 / 分享缩略图：改走 FallbackImage，失败态与「无图」态完全一致（群图标 / 心形 / 分享图标）。

### 验证

- 改前失败、改后通过：`MomentPostBody.test.ts` 新增用例在改前代码上失败
  （`expected [...] to not include 'opacity-100'`），改后通过。
- 新增 `FallbackImage.test.ts`（5 例）与 `UserCollections.test.ts`（3 例）；全量
  `bun run test`：167 文件 / 1025 用例全过；`bun run check`（svelte-check + lint + 主题/跨端一致性）全绿。
- 端上复检（桌面 1440 / 移动 390）：上述 4 处失败图片计算 opacity 全部为 0，页面不再出现原生破图图标。
- **全量静态审计（收口口径）**：对 `frontend/src` 全部 `<img>` 逐处核查兜底覆盖 ——
  改前有 4 处用户内容图（瞬间画廊主图、群头像、反应卡、分享缩略图）既无 `onerror` 也无
  `use:fadeImage`（后者靠 `img-fade/img-loaded` 类让失败图保持 opacity-0），失败即露原生破图图标；
  改后这 4 处全部纳入 FallbackImage，**用户内容图已无裸 img**。
  余下 4 处 `<img>` 是打包内置静态资源（`imgHotSpot` logo ×3）与本地 blob 预览（ImagePicker），
  不存在 404 风险，无需兜底。

### 独立发现：dev 环境媒体对象全部 404（环境问题，另行修复）

本轮取证时发现 dev 环境 **SeaweedFS 内全部媒体对象 404**（首页/详情/头像/缩略图无一例外），
导致 dev 上任何带图页面都显示破图。根因不在前端：

- `docker-compose.yml` 的 `seaweedfs` 服务**没有挂载 `seaweedfs_data` 具名卷**（顶层声明了却没用），
  `/data` 落在**匿名卷**上 → 容器一重建（换镜像 / `compose down` / Docker 崩溃恢复）全部对象丢失，
  而 Postgres 行仍在（`postgres_data` 具名卷）→ DB 指向不存在的对象 → 全站 404；
- `docker compose -f docker-compose.yml -f docker-compose.prod.yml config` 确认**生产同样没有该映射**
  → 生产也存在「容器重建即丢全部用户媒体」的暴露面；
- 具名卷 `hotspot_seaweedfs_data` 里确实有 14.4MB 历史数据（Nov 26 前），当前容器用的匿名卷只有 232KB
  且几乎为空 —— 与「容器重建换卷」的判断一致。

结论：dev 媒体缺失是**基础设施缺陷**（与本轮前端修复无关），已单独立项修复（compose 挂具名卷 +
CI 防复发校验 + 重建容器后 `seed-dev.sh --reset` 恢复对象）。在此之前，dev 上的带图页面视觉结论
均需按「媒体缺失」状态解读。

## 2026-12-08 补充（Round 18：基础设施缺陷 —— 对象存储未挂具名卷，媒体随容器重建全丢）

### 现象与根因

Round 17 在前端复检时发现 dev 环境 **SeaweedFS 内全部媒体对象 404**（首页/详情/头像/缩略图
无一例外），导致 dev 上任何带图页面都显示破图。排查结论：**不在前端**。

- `docker-compose.yml` 的 `seaweedfs` 服务**没有挂载 `seaweedfs_data` 具名卷**（顶层
  `volumes:` 段声明了，却从未被任何服务引用）；镜像自带 `VOLUME /data`，未显式挂载时
  Docker 会自动建**匿名卷** → 容器一重建（换镜像 / `compose down` / Docker 崩溃恢复）全部
  对象丢失，而 Postgres 行仍在（`postgres_data` 是具名卷）→ DB 指向不存在的对象 → 全站 404。
- `docker compose -f docker-compose.yml -f docker-compose.prod.yml config` 确认**生产同样
  没有该映射**（prod 覆盖只改 networks）→ 生产同样暴露在「容器重建即丢全部用户媒体」的风险里。
- 佐证：具名卷 `hotspot_seaweedfs_data` 里确实有 14.4MB 历史数据（Nov 26 前），而当前容器
  用的匿名卷只有 232KB 且几乎为空 —— 与「容器重建换卷」完全吻合。
- 更严重的是**文档与备份规程早已按具名卷编写**（`docs/backup-restore.md` 第 4 节、
  `scripts/backup-seaweedfs.sh` 打包 `hotspot_seaweedfs_data`）→ 备份一直在打包一块没人用的
  空卷，活对象在被丢弃的匿名卷里。实现与文档契约长期不一致，没有任何校验拦过。

### 改动

- `docker-compose.yml`：`seaweedfs` 服务挂 `seaweedfs_data:/data`（dev 与 prod 同时生效）。
- 新增 `scripts/check-compose-persistence.sh`：对 base / base+dev / base+prod 三种叠加组合校验
  两条不变量 ——
  1. 有状态服务（postgres/redis/seaweedfs/prometheus/grafana）的数据目录必须挂**顶层
     `volumes:` 里声明过的具名卷**（缺挂载即匿名卷 → 容器重建即丢数据）；
  2. 顶层声明的每个具名卷都必须被至少一个服务引用（**「声明了却没用」= 假持久化**，
     正是本次事故的成因）。

  脚本从**源 YAML** 抽顶层卷声明（`docker compose config` 会剔除未被引用的卷，合并后的配置里
  看不见死声明），因此第 2 条能真正拦住本次事故。
- CI `Infra (Compose & Nginx Config)` job 增加一步调用该脚本。
- 文档：`AGENTS.md`（种子数据段补「DB 行在但图片 404 = 对象丢了，重跑 seed 即可补齐，
  不用 --reset」）、`docs/backup-restore.md` 第 4 节（补历史与现状说明）。
- **部署侧一次性迁移**（单独 PR）：切到具名卷意味着生产容器会换卷 —— 线上现存媒体仍在旧匿名卷里，
  不迁移就直接滚动更新，线上媒体会全部失联（新卷还没有 bucket，用户上传随即失败）。
  新增 `scripts/migrate-seaweedfs-volume.sh`：停服把旧卷整体拷进具名卷（filer 元数据与 bucket
  定义都在 `/data` 里），幂等；`scripts/deploy-production.sh` 在滚动更新前自动调用，失败即中止。
  脚本随 tag 一起分发到服务器（与 `backup-seaweedfs.sh` 同批）。

### 验证

- 校验脚本在**改前** compose 上按预期失败（两种叠加组合 × 两条不变量共 6 条错误），改后通过：

  ```
  改前：✗ compose 持久卷校验失败：
    - base: 服务 seaweedfs 的数据目录 /data 未挂具名卷 —— Docker 会建匿名卷，容器重建即丢数据
    - base: 顶层卷 seaweedfs_data 声明了却没有任何服务引用（假持久化：备份脚本按它写，实际数据不在里面）
    - base+dev / base+prod：同上
  改后：✓ compose 持久卷校验通过：有状态服务数据目录均挂具名卷，且无「声明未用」的死卷
  ```

- `docker compose config -q`（base / +dev / +prod）三组合仍全部通过。
- 端到端复核（dev 环境，已实测通过）：

  ```
  $ docker inspect hotspot-seaweedfs-1 --format '{{range .Mounts}}{{.Type}} {{.Name}} -> {{.Destination}}{{end}}'
  volume hotspot_seaweedfs_data -> /data
  $ docker compose up -d --force-recreate seaweedfs   # 强制重建容器
  $ ./scripts/seed-dev.sh                            # 38 个媒体对象全部 PUT 成功
  重建后复检（浏览器探针 naturalWidth 统计）：
    /moments/moment_seed_01  total=15 loaded=15 failed=0
    /users/user_seed_lumos   total=9  loaded=9  failed=0
    /                       total=41 loaded=33 failed=0（12 张为懒加载未进视口）
  ```

  → **容器重建不再丢媒体**成立（此前同一操作会让全站图片 404）。
- 附带发现与处置：该具名卷里残留着 11 月遗留的**旧 master 元数据**（`/data/m9333`），master 据此
  认为「无可写卷」，seed 写入全部 500。处置是**只删 master 元数据、保留 volume 数据文件**，
  让 master 按磁盘上的 volume 文件重新注册（详见 `docs/backup-restore.md` 第 4 节排障段）。

## 2026-12-10 补充（Round 19：远程正主栈媒体恢复 + 压图文字对比度实测 + 环境口径更正）

### 一、环境口径更正（先看这条，避免下轮再踩）

**hotspot 的正主 dev 栈在远程 WSL（<HOST_IP>:2222，源码 `/home/liyou/work/hotspot`）**，
Mac 侧 `8888/8025/5432/8081/8333/6379` 由 `win-hotspot-tunnel`（launchd `com.chaoset.hotspot-tunnel`）转发。
本机 OrbStack 只是**兜底**，且启动前必须先 `win-hotspot-tunnel stop`（两者都占 8888）。

- Round 17/18 的验证跑在了**本机那套重复栈**上（它与隧道抢同一个 8888，探针命中的未必是正主）；
  本轮已在远程正主栈把全部结论重做一遍，**结论一致**，并以下文远程数据为准。
- 本机 OrbStack 已停（本轮起不再使用），远程 `win-docker` / `ssh dsh-wsl` 才是执行端；
  远程 compose 带 bind mount，必须在远端执行（`offloadctl sync` → `ssh dsh-wsl 'cd /home/liyou/work/hotspot && docker compose …'`）。

### 二、远程正主栈的媒体：14.5MB 真媒体躺在具名卷里，容器却挂着空匿名卷

Round 18（PR #678）在远程栈落地后实测到**真正的故障现场**（此前只在本机重复栈上见过症状）：

```
$ docker inspect hotspot-seaweedfs-1 --format '{{range .Mounts}}{{.Type}} {{.Name}} -> {{.Destination}}{{end}}'
volume b1d64230c218c679d1d39069967101c9f88ce5c6fd47643f8cf7950c6c90da92 -> /data   ← 匿名卷

具名卷 hotspot_seaweedfs_data  : 14.5M   ← 真实媒体（一直躺在里面，没人用）
容器当前匿名卷                  : 280.0K  ← 几乎为空，连 bucket 都没有
```

- 容器在跑、探针全绿，但**全站没有一张图**：保留期清扫的列举直接报 `media object storage list failed: status 404`
  （bucket 不存在）。这正是 PR #678 要修的形态；#679 的迁移脚本在真实环境也验证了它的保护分支 ——
  **「目标卷已有内容 → 不覆盖」** 拦住了本次拷贝（否则会用 280KB 空卷盖掉 14.5MB 真媒体），
  随后仅靠 compose 切卷即恢复：

```
切换后：/  41 张图（33 已加载 / 0 失败 / 12 懒加载未进视口），S3 图片请求全 200
        /moments/moment_seed_01  15/15 loaded，failed=0
        /users/user_seed_lumos    9/9  loaded，failed=0
```

- **归因更正（上一轮口头判断有误）**：本机栈上「seed 对象消失」**不是**保留期清扫删的 ——
  远程实测：bucket 存在后清扫正常执行且 0 删除（行引用保护成立：`media_upload_sessions` 任意状态的行
  都算引用，见 `media/retention.go` 注释），对象跨过 2 天保留期仍存活。本机栈的丢失应归因于
  **容器/卷层面的丢失**（具名卷体量从 14.4M 降到 11.7M，差值与 38 个种子对象体量吻合）。

### 三、压图文字对比度实测（补 axe 的盲区）

axe 无法合成「图片 + 兄弟遮罩」，此前只验证过**加载期/降级态**的白字底。媒体恢复后用真实照片实测：
把照片按 `object-fit: cover` 画进 canvas，叠加 `--cst-surface-card-scrim-bottom` 渐变后，
取标题文字盒内每个像素与白字（`text-content-inverse` = rgb(255,255,255)）算 WCAG 对比度，取最小值。

| 主题 / 明暗 | 有图大卡 | 最小对比度 | 平均 |
|---|---|---|---|
| vibrant / light | 9 | **10.91** | 12.54 |
| vibrant / dark | 9 | **12.32** | 13.72 |
| forest / light | 9 | **10.38** | 12.03 |
| forest / dark | 9 | **11.71** | 13.15 |
| inkwash / light | 9 | **10.05** | 11.70 |
| inkwash / dark | 9 | **11.49** | 12.95 |

- 六个组合全部 **≥ 10:1**，远超 WCAG AA(4.5:1) 与 AAA(7:1) → 深色高 alpha 的底部 scrim 档位成立；
- 移动端（390）目视复核：双列信息流大卡的标题压图可读、个人页画廊（3 张真实照片）与身份卡头像均正常，**未发现新增缺陷**；
- 结论：压图标题在**真实照片**上可读，此前「浅色主题加载期白字压浅色渐变 ≈1.1:1」的问题（Round 7 修复）
  只存在于**加载期占位面**，图片就位后不存在。

### 四、线上巡检补一条：数据卷持久化断言

上述故障在容器巡检下是**全绿**的（容器在跑、health 通、备份新鲜），只有「卷挂错」这一层没被任何巡检覆盖。
`scripts/health-check.sh` 新增 **2.6 数据卷持久化断言**：有状态容器（postgres/redis/seaweedfs）的数据目录
必须挂**具名卷**；匿名卷（Docker 自动创建，64 位十六进制名）= 容器重建即丢数据，判失败并给出整改提示。
真实环境三分支实测：

```
ok: hotspot-postgres-1 的 /var/lib/postgresql → 具名卷 hotspot_postgres_data
ok: hotspot-redis-1 的 /data → 具名卷 hotspot_redis_data
ok: hotspot-seaweedfs-1 的 /data → 具名卷 hotspot_seaweedfs_data
FAIL: vol-test-anon4 的 /data 挂在匿名卷 d8aa9b5b…（容器重建即丢数据）
FAIL: hotspot-mailpit-1 的 /data 未挂载卷（mount=none）
```

### 五、远程正主栈的门禁复跑

- `audit:a11y`：**39/39 页 PASS**，impact minor/moderate/serious/critical 全 0（真实照片下复跑）。
- `audit:touch`：**39 页 PASS**（扫描 969 元素 / 计入分母 908 / ≥44 通过 662 / 登记例外 246 / 排除 61），无未登记离群。

## 2026-12-10 补充（Round 20：压图文字系统 + 可测量门禁（补 axe 盲区））

### 一、为什么要做这个

axe 的 color-contrast 规则**合成不了「图片 + 兄弟遮罩」** → 压图文字长期是盲区
（Round 19 记录：「媒体压字层豁免(color-contrast): 0 节点」）。Round 19 已在真实照片上量过首页大卡，
但那是一次性抽查，没有门禁守着。本轮把它做成**可复现、可失败**的门禁，并在其上发现一个真实缺陷。

### 二、门禁：frontend/scripts/browser-overlay-contrast.sh

实测路径（照真实绘制顺序复算有效背景）：

```
照片像素（object-fit: cover 映射）
  → 宿主内盖在图上的定位层（scrim 渐变 / 半透明底）
  → 文字自身及祖先链上的背景色（由外向内，愈内层愈上）
  → 与文字色算 WCAG 对比度（普通文字 ≥4.5:1 / 大字号 ≥3:1）
```

三个关键设计（都是踩坑后定下的，写在这里避免后人重犯）：

1. **只测策展面**：启发式「白字且与图片相交」会把角标、胶囊、列表元信息全算成压图文字 →
   假阳性淹没真问题（首版 39 条「违规」里绝大多数是角标底）。改为只测设计确实压图的面：
   整卡图片卡标题、整卡图片卡顶部作者行、群组封面标题。
2. **探针失败必须判失败**：首版探针超时无输出，被上层兜底成空数组 → 门禁报「0 处违规 = PASS」的**假绿**。
   现在探针无输出/报错一律记为 error 并判 FAIL；且「一处都没测到」也判 FAIL。
3. **性能受控**：逐候选新建 canvas + 密集 getImageData 会把 eval 拖到超时 → 同一张图只画一次（按图缓存）、
   每个候选最多 ~120 采样点、只看自身承载文字的元素。

接入：`package.json` 新增 `audit:overlay`，并入 `audit:ui` 聚合入口（与 a11y / touch / keyboard / permission 同级）。

### 三、门禁发现的真实缺陷：移动端整卡标题压在明亮照片上不可读

门禁首跑（改前）报出 14 处违规，**全部集中在移动端 `feed-card-title`**（桌面端干净）：

```
✗ / (mobile) 「feed-card-title 云龙湖的落日把水面染成金色…」 1.22:1 < 4.5:1  [14px 600]
```

根因（浏览器实测几何 + 遮罩）：移动端小卡 174×232，底部固定遮罩 `h-[36%]` = 84px，
而标题正好落在**遮罩顶缘** —— 那里渐变已接近透明（`transparent 90%` 色标之后），白字直接压在明亮照片上。
桌面端卡片 380×475，遮罩 171px，标题深陷在强区 → 10~12:1 无事。

### 四、修复：压图底改为「贴合内容」

- 新增 token `--cst-surface-card-scrim-base`（三主题 × 明暗，取 scrim 最强档作实底）。
- `MediaCard` 的 footer 容器自带贴合式渐变：实底覆盖文字区，顶部 28px 渐隐区落在 padding 里 →
  卡片尺寸/文案行数变化时，标题**永远**落在实底上（小卡与大卡通吃）。
- 固定高度遮罩保留：它承担的是「照片底缘自然沉下去」的画面层；文字可读性由 footer 实底承担，两者并存。
- 无图卡不铺深色底（无图卡正文是深色，压深底会读不出来）。

实测（同一批真实照片）：

| 面 | 改前 | 改后 |
|---|---|---|
| 移动端整卡标题 | **1.22 ~ 2.9:1** ✗ | **18.71 ~ 19.24:1** ✓ |
| 桌面端整卡标题 | 19.05:1 ✓ | 19.63 ~ 19.69:1 ✓ |
| 群组封面标题（移动） | 4.36:1 ✓（大字号门槛 3） | 4.36:1 ✓ |

### 五、回归与门禁现状

- `MediaCard.test.ts`：Round 7 的「加载中即铺压图遮罩」回归断言保留（画面层遮罩仍在），
  另新增 2 例（footer 实底：有图时铺 / 无图时不铺）。
- `bun run check` 0 error（三主题变量集合一致 light 118 / dark 96、跨端色值/类名/刻度/氛围/遮罩/水印/Android token 全绿）；
  `bun run test` 全过；
- `audit:overlay` 在改后实现上 **PASS**（14 页 / 42 处压图文字实测，最小 4.36:1，全部过阈值）。

## 2026-12-10 补充（Round 21：字阶光学分档 + 交互幅度收敛（体系级精修 L4））

### 一、字阶：标题缺光学字距分档

字距此前只有 `tracking-title`（-0.01em）一档，页面级大标题（30px 粗体）与 18~24px 标题共用同一档 ——
字越大越需要收紧负字距，否则大标题显松散、不精致。新增 `tracking-display`（-0.02em）专用于 ≥24px 标题：

- `PageHeader` 最大档（`3xl`）标题；
- 群组封面标题（text-2xl / md:text-3xl，有封面与无封面两处）。

实测（群组封面标题 30px/700）：字距 **-0.3px → -0.6px**。

### 二、交互幅度：同一动作在不同上下文幅度不一

| 族 | 原 hover | 原 press | 现 hover | 现 press |
|---|---|---|---|---|
| 状态动作（点赞/关注/收藏，17 处 `.hover-action`） | 1.20 | 0.94 | **1.15** | 0.95 |
| 通用缩放按钮（`.scale-btn`） | 1.10 | 0.94 | 1.10 | 0.94 |
| 顶栏图标（`.header-action`） | **1.18** | **0.84** | 1.10 | 0.94 |
| 圆形按钮（`.circle-hover`） | 1.10 | — | 1.10 | — |

三个问题：

1. **动作族 hover 1.20 比鸿蒙激活 pop（1→1.15→1）还大 4%** —— 两端手感不一致；
2. **顶栏按钮按下去陷到 0.84**，比其它族（0.94）深一截，读起来像「坏掉」而不是「按下」；
3. 数值散落成 1.10 / 1.18 / 1.20 三档、0.84 / 0.94 两档，写死在各处。

收敛为两族 token（`semantic.css`）：`--cst-hover-scale-action: 1.15`（状态动作，与鸿蒙 pop 同幅）、
`--cst-hover-scale-control: 1.1`（控件族）、`--cst-press-scale-action: 0.95`、`--cst-press-scale-control: 0.94`。
四族按钮全部改走 token，不再有裸 `scale(...)`。

### 三、卡片 hover 抬升：主题切换会改变交互物理

`--cst-hover-lift` 此前是 **vibrant 2px / forest·inkwash 0px** —— 换主题后卡片「不浮了」，像换了个 app。
现统一为 **1px**（三主题一致）：主题差异只体现在阴影与色温（`elevation-button` 为 accent 着色），
动作幅度保持一致。

### 四、回归与门禁

- `bun run check` 0 error（三主题变量集合一致 light 118 / dark 96、跨端色值/类名/刻度/氛围/遮罩/水印/Android token 全绿；
  新增的 4 个动效 token 由 `scripts/design-tokens/gen-android.mjs` 以 CSS 为真值重新生成 Android token）；
- `bun run test` 167 文件 / 1028 用例全过；
- 构建产物核验：`tracking-display{--tw-tracking:-.02em;letter-spacing:-.02em}` 已生成；
  动效 token 运行时解析值：hover-lift=1px / scale-action=1.15 / scale-control=1.1 / press-control=0.94。

## 2026-12-10 补充（Round 22：体系级精修后的跨主题视觉回归 + 压图实底柔化）

### 一、为什么补这一轮

L1~L4 四根杠杆改动的是**全站**（整卡图片、浮层、压图文字、动效），此前只在默认主题（vibrant）
复验过 —— 三套主题各有一套色温与纸面语言，同一处改动在不同主题下的观感可能不一致。
本轮把**首页整卡图片卡**在 3 主题 × 明暗共 6 种模式下逐一看过（同一张卡、同一照片）。

### 二、复核结论

| 主题模式 | 影像调色 | 压图实底 | 结论 |
|---|---|---|---|
| vibrant / light | 暖调微偏，照片保留原有暖调 | 深蓝黑实底，文字清晰 | ✓ |
| vibrant / dark | 同上，暗底更收敛 | 同上 | ✓ |
| forest / light | 轻微冷偏（hue-rotate -6deg），贴合森林色温 | 墨绿实底 | ✓ |
| forest / dark | 同上 | 同上 | ✓ |
| inkwash / light | **近单色**（saturate .72 + sepia），照片读成「印在纸上」 | 墨色实底 | ✓ 与水墨纸面语言一致 |
| inkwash / dark | 同上，单色化最强（saturate .66） | 同上 | ✓ |

六个模式均无「调色发灰」「压图文字读不出」「实底突兀」问题 —— 四根杠杆在全部主题下成立。

### 三、复核中发现并修掉的一处审美问题：实底过重

贴合式实底最初取 alpha 0.95/0.96（近乎纯黑）+ 28px 渐隐区 → **亮色主题里读成一大块纯黑「字幕条」**，
把照片压掉约 40%，与「高级感」相悖（数值上没问题：对比度 18.7:1）。

柔化后：

- 实底 alpha **0.95/0.96 → 0.86**（照片透出 14%，深色带读成渐变而非平涂色块）；
- 渐隐区 **28px → 44px**（过渡更柔，照片露出更多）。

可读性不受影响：白字压在最亮照片上的对比度仍 **≥15:1**（门槛 4.5:1），
`bun run audit:overlay` 复跑 **PASS**（14 页 / 42 处压图文字）。

## 2026-12-11 补充（Round 23：压图文字门禁扩面 + 首页整卡作者行实底修复）

### 一、为什么要扩面

Round 20 只策展三处（整卡标题 / 整卡顶部作者行 span / 群组封面标题），且靠结构选择器猜。本轮把「图上叠字」全站清了一遍（`text-content-inverse` 全量 50 命中文件 + 组件结构逐条核对）：

- **真正压在照片上、此前没被量过的**：首页整卡顶部作者行（昵称是 `<button>`，旧选择器只匹配 `span`；地点小字带 `opacity-emphasis` 被跳过）、附近群组卡、附近群组轮播；
- **不构成压图文字**（交接清单里三项有两项属此类）：右栏缩略图（RailMomentThumb / RailLocationMini）与通知缩略图（NotifyRow）的文字在图片**右侧正常流**、图内无叠加元素；详情页移动端浮动标头是玻璃底 + 深色字；
- `.media-badge` 角标自带 55% 黑底，白字对纯白照片最坏 ≈4.75:1 已达标，纳入无信息量。

### 二、门禁侧五处正确性修复（都在扩面过程中查实）

```text
1) 渐变方向：旧实现按「首个 stop 百分比 < 末个」判方向，但 stop 解析后恒升序 →
   顶部 to-bottom scrim 被当成 to-top 反向映射（顶部文字会量出假低值）。
2) 半透明文字：旧实现把元素 opacity<0.9 或色 alpha<0.9 的候选直接跳过且不报错，
   opacity-emphasis(0.8) 的地点/时间小字从未被量过。
3) 覆盖只判全局：单页零命中被读成「无压图文字」。现按 target 分组统计，
   并用 --required 断言每类策展面都真的被测到；未测得判 FAIL。
4) 懒加载预热失效：路由滚动 owner 是内容列元素而非 window（实测 body.scrollHeight 恒等于视口高），
   旧实现 window.scrollTo(0, scrollHeight) 对只读 body 无效 → 折叠区图片永不加载，
   压图文字被记成 skip=no-image（假阴性）。新增 lib/overlay-lazy-warmup.js：
   找真实滚动容器按 3/4 视口步长扫到底 + 轮询等图片收敛，再回顶。
5) 浏览锚点不确定：附近页位置来自 localStorage（上一会话留下的「济源」），
   5km 内只有无封面的走查测试群 → 群组策展面结构性不可测。门禁现在把锚点固定到
   种子城市（徐州·回龙窝，backend-go/internal/seed/specs_groups.go），可复现。
```

修复 4 之后同一批页面的实测点从 134 处增加到 **218 处**（折叠区卡片被真正测到），说明旧门禁的覆盖面比显示的小。

### 三、实测发现的真缺陷：首页/附近整卡作者行压明亮照片不可读

```text
✗ /       (desktop) feed-author-meta 「汉文化景区」  3.67:1 < 4.5:1 [11px 400]
✗ /       (mobile)  feed-author      「大傻的是」    4.18:1 < 4.5:1 [11px 600]
✗ /nearby (desktop) feed-author      「模拟走查A」   2.91:1 < 4.5:1 [12px 600]
✗ /nearby (desktop) feed-author-meta 「济源市南天门」 2.54:1 < 4.5:1 [11px 400]
首轮 18 页 / 134 处实测，14 处低于阈值，全部落在整卡作者行；底部标题区 12~14:1 无问题。
```

根因与 Round 20 底部小卡同构：用**固定高度遮罩**（h-14 = 56px，`.86 → .64@40% → 透明`）承托可变高度内容——桌面作者行高 56px、移动 44px，文字下半段必然落在渐变尾段，地点小字再叠 0.8 透明度后掉到 2.5:1。

### 四、修复：作者行改为贴合内容实底

`MediaCard` 删掉 `topScrim` 开关与固定遮罩，`HomeFeedItem` 作者行自带 `--cst-surface-card-scrim-base` 实底（覆盖文字区，末 20px 渐隐落在 padding 里；无图降级态不铺），与 footer 的贴合式实底同构。不改 `--cst-surface-card-scrim-top`：该 token 与鸿蒙 `cardScrimTop` 逐值锁定，改值要三端同步，且固定高度只会把坑往后挪。

### 五、改后复核（最终门禁：9 路由 × 桌面/移动 = 18 次扫描，218 处实测）

| 策展面 | 处数 | 改前最小 | 改后最小 |
|---|---:|---:|---:|
| `feed-author` | 37 | 2.91 | **13.58** |
| `feed-author-meta` | 37 | 2.54 | **9.27** |
| `feed-title` | 37 | 14.17 | 14.16 |
| `feed-card-meta` | 57 | 12.19 | 9.34（折叠区新纳入） |
| `feed-card-title`（旧选择器兜底命中 1 处） | 1 | — | 12.21 |
| `moment-title` | 17 | 14.17 | 14.17 |
| `moment-author` | 17 | 18.59 | 17.43 |
| `group-name` | 7 | — | 13.94 |
| `carousel-group-name` | 6 | — | 14.44 |
| `group-cover-title` | 2 | 4.36（大字阈值 3） | 4.36 |

改后 **0 处低于阈值**、页面加载失败 0、探针 error 0；`--required` 的 8 类策展面全部测得。三主题 × 明暗 + 移动端截图目视：顶部压暗更均匀地贴合作者行（亮森林/浅色手部/亮山坡三类照片上地点小字由「洗白」变为清晰），不是硬黑带。

### 六、覆盖边界（下轮别重复走）

- 群组卡/群组轮播依赖「种子群有封面图 + 浏览锚点在种子城市」，门禁已固定锚点；横排档（`inset-y-0 right-0 left-2/5`）的文字在右侧实底面板上，探针按 outside-photo 跳过，属预期。
- `/moments/moment_seed_01`（详情页）与 `/users/user_seed_lumos`（个人主页）当前无压图文字：标题不在照片上、画廊砖不是 `MomentCard`；页单保留作回归位。
- 新增页面若含压图文字，必须同时加页单与 REQUIRED，否则只是「没测到」。

复跑：`cd frontend && bun run audit:overlay`（依赖 dev 栈 + 已注入种子数据）。
## 2026-12-26 补充（Round 24：悬浮 Dock 宽度由内容决定（C123）· 三端通用规则落地）

- **问题**：底部 Dock 跟随分辨率无脑拉长 → 菜单分得很开、点着不便；进一步推广为通用规则后**不能一刀切收窄**（沉浸式全宽元素如群详情封面图就该铺满顶到屏顶），要收的只是「固定规格控件被容器摊开」。
- **改动（Web）**：`layout.css` `--cst-tablet-dock-max` 42.5rem(680px) → **22.5rem(360px)**（此前声明但代码未引用的死 token，本批启用为 Dock 面板宽度上限）；`TabletLayout` / `MobilePortrait` / `MobileLandscape` 三处面板由 `max-w-lg` / `max-w-md` 改为 `max-w-[var(--cst-tablet-dock-max)]`，`justify-between` → `justify-center`；FAB 块统一 `px-1`（56）、横屏 FAB 44 → 48；`NavTab` 槽位仍 `flex-1 min-w-0`，但等分的是**已封顶的面板** → 节度恒定。
- **浏览器实测（真实渲染 DOM，非截图估算）**：平板 834×1136 视口 —— 面板 **512 → 360**（x 161→237）、4 槽位 **110 → 73**（168/278/447/557 → 244/317/445/518）、FAB 48@393 不变；手机 390×891 视口 —— 面板 **362 → 360**（x 14→15）、槽位 **73 不变**（22/95/223/296）、FAB 48@171 不变 → **手机端观感无变化**。截图 `.workwork/evidence/c123/web-before-tablet.png` / `web-after-tablet.png` / `web-before-mobile.png` / `web-after-mobile.png`，几何 JSON 同名 `-geom.json`。
- **画布同步**：规范页「Navigation/Dock」组件本就是 360×60（canonical 来源）；平板端 4 块 + 移动端 4 块有 Dock 的画板按实测几何重排并回读校验（详见 figma-design-audit §4.116）。
- **门禁**：新增 `frontend/scripts/check-cross-platform-dock.mjs`（Web/Android/鸿蒙 Dock 几何 + 三端刻度互一致），**14 条变异体实测可红**，挂入 `bun run check:theme`。
- **验证**：`bun run check` exit 0（svelte-check 0 error；主题/色彩/刻度/头像/氛围/遮罩/水印/标题字号/Android token/组件一致性/对比度 全绿）；改前/改后 DOM 几何取自 worktree 独立 dev server（5199，临时代理配置，取证后删除，不入库）与主树 dev 栈（8888）。
- **登记（全量审计结论）**：Web 28 条命中「宽度被容器绑定」→ **保留**：沉浸式/全出血媒体、单枚主 CTA 占满表单列、列表行/卡片/输入框/分段轨道/统计刻度/骨架；**待整改**：并排固定规格按钮被均分拉宽（桌面灵动岛 `flex-1 hit-slop h-8` 扁宽按钮、聊天输入栏动作按钮宽屏 330–380px）、`IdentityHero` 的 `lg:[&>*]:w-full` 把 60–100px 内容按钮撑成 240px 全宽。

## C124 Dock 图标 / 角标 / 选中态规格统一（Web + 鸿蒙 + Android）

- **改动**：`NavTab.svelte` 导航图标 **25 → 24**（三处壳 `iconSize={24}`）、选中态**取消 `scale-110`**（改为描边 2.25 + 主色 + 指示条表达）、未选描边 1.75 → 2；未读角标由「压在图标右上角内侧」改为**外挂图标右缘外侧 2px**（`left-full top-0 ml-0.5`），`UnreadBadge` 新增 dock 档（16 高 / min 16 / max-w-6 限宽 24，99+ 不越 73 槽位）；槽位内节奏 `gap-1` → `gap-1.25`（6 + 24 + 5 + 12 + 5 + 3 + 6 = 60）；中心 FAB 加号 `size-5.5` → `size-5`（20）。
- **浏览器实测（真实渲染 DOM，非截图估算；390×891 视口，worktree 独立 dev server 5199 + 代理到远程 dev 栈）**：改前 图标 25×25（选中 28×28）且角标 22×20 @259,800 **压在**图标 246..274 上（盖住 15/28px）；改后 图标恒 **24×24** @803（46/119/247/320）、角标 **16×16 @273,804**（图标 247..271 → **零重叠**，间距 2px）、标签 21×11 @832、指示条 14×3 @848（选中）、FAB 48@171 + 加号 20×20@185、面板 360×60 @15 不变。截图 `.workwork/evidence/c124/web-dock-before-full.png` / `web-dock-before-crop.png`（改前）与 `web-dock-after-full.png` / `web-dock-after-crop.png`（改后）、几何 JSON `web-dock-before-dock-geom.json` / `web-dock-after-home.json`。
- **画布同步**：8 块含 Dock 的画板 + 规范组件「Navigation/Dock」（此前只有文字层）一并对齐到 24 / 16 / 48 口径（详见 figma-design-audit §4.117）。
- **门禁**：`check-cross-platform-dock.mjs` 新增 27 条断言（含 Web 图标 24 / 选中不放大 / 角标外挂零重叠 / 加号 20），`check-cross-platform-colors.mjs` 与 `check-component-consistency.mjs` 各同步 1 条 → **29 条变异体实测可红**。
- **验证**：`bun run check` exit 0（svelte-check 0 error；主题/色彩/刻度/头像/氛围/遮罩/水印/标题字号/Dock/Android token/组件一致性/对比度 全绿）。
- **登记**：桌面灵动岛内 `flex-1 hit-slop h-8` 的扁宽按钮、聊天输入栏动作按钮宽屏摊到 330–380px、`IdentityHero` 的 `lg:[&>*]:w-full` → 属「并排固定规格按钮被均分拉宽」，留待下一批。

## C125 固定规格控件不被均分拉宽（Web + 鸿蒙 + Android）

- **问题**：C124 登记的「并排固定规格按钮被均分拉宽」本批整改。用户明确要求**不要一刀切**：「有些 UI 因为要考虑到沉浸式还是要占满宽度的……群组详情的图片就是铺满宽度、然后高度顶到屏幕最上方，这样才有沉浸感……出发点是审美和用户体验」→ 本批规则带例外清单（沉浸式全出血媒体 / 表单单枚主 CTA / 弹层动作项 / 移动端两枚并排动作保持原状）。
- **改动（Web 5 处）**：
  - `components/profile/IdentityHero.svelte`：动作行 `lg:flex-col lg:items-stretch lg:[&>*]:w-full` → **`lg:justify-end`**（桌面端两枚动作 = 内容宽并排右对齐；移动端 <sm 仍各半——按钮自身保持 `hit-slop-44 flex-1 gap-1.5 sm:flex-none`，sm 断点以上才收为内容宽）。
  - `routes/(app)/messages/desktop/MessagesDesktop.svelte`：两枚动作按钮 `flex-1 hit-slop h-8` → `hit-slop h-8`；**删除页面级重复「Esc 收起」底栏**。
  - `routes/(app)/map/desktop/LocationDesktopPanel.svelte`：同上；并删除**重复的「返回上一页」**（页面已由 `PageHeader` 提供返回），连带移除未用的 `ArrowLeft` import。
  - `routes/(app)/notify/+page.svelte`：「全部标为已读」去掉 `flex-1`。
  - `components/messages/ChatInputBar.svelte`：动作面板加 `w-fit`（容器宽度 = 内容宽），三枚动作钮去掉 `flex-1`。
- **浏览器实测（真实渲染 DOM，非截图估算；worktree 独立 dev server 5199 + 代理远程 dev 栈）**：
  - 桌面（1440）他人主页：**私信 82×42 @850** / **已关注 96×42 @940**（gap 8，右对齐，列右缘 1036）；改前为 240×40 整行宽。
  - 移动（390）：仍 **159 / 159** 各半，**观感不变**。
  - 桌面消息岛：**发起新会话 104×32** / **创建群聊 94×32**（改前 208 / 210，被 `flex-1` 摊满）。
  - 桌面地图岛：**重置默认 92×32** / **完成返回 72×32**。
  - 两座岛 `Esc` 键位计数 = **1**（改前 2，重复底栏消除）。
  - 截图与几何 JSON：`.workwork/evidence/c125/c125-profile-desktop.png` / `-mobile.png` / `c125-island-desktop2.png` / `c125-map-island.png` + 同名 `-geom.json`。
- **画布同步**：桌面他人主页板 `1303:19111` 两个动作底板 240×40 @796 → **私信 82×42 @850,35999** / **已关注 96×42 @940,35999**（圆角保持 16，图标 / 文字重定位），回读截图 `canvas-profile-desktop-after.png`（详见 figma-design-audit §4.118）。
- **门禁**：新增 `frontend/scripts/check-cross-platform-fixed-buttons.mjs`（**34 处静态断言**：Web 21 + Android 6 + 鸿蒙 7；另加鸿蒙 `fullWidth` 白名单 **25 项动态校验**（12 文件逐项 + 合计），挂入 `bun run check:theme`；**21 条变异体逐条实测可红**（还原后 exit 0 + 字节级还原校验）。白名单机制保证：鸿蒙新增 `fullWidth: true` 必须先判定归类并登记，否则 CI 红。
- **验证**：`bun run check` exit 0（svelte-check 0 error / 主题 / 色彩 / 刻度 / 头像 / 氛围 / 遮罩 / 水印 / 标题字号 / Dock / 固定规格 / Android token / 组件一致性 / 对比度 全绿）。
- **顾问复核补录（2026-12-26 03:10）**：顾问要求核实通知中心另两处「全部已读」控件是否也被拉伸 → 实测：390 视口「全部已读」**88×32**（内容宽，未拉伸）；1440 视口为图标态 `ActionIconButton` **32×32**（aria-label「全部已读」）。两者**均非 `flex-1`**，本就不随容器摊开。**未取证项**：桌面「全部标为已读」按钮受 `data.totalUnread > 0` 门控，本轮 QA 账号无未读 → 未渲染、**无实拍**（沿用 C124 已登记的「未读 > 0 状态补拍」待办），本批该处仅由门禁断言覆盖（`class="hit-slop h-8"` 1 处 + 禁止 `flex-1`）。
- **登记（本批不改）**：群详情底部主 CTA（画布 358 = 390 − 32 gutter = 移动端内容宽 → **移动端通栏正确**，仅宽屏需封顶）；群详情封面全出血（用户点名保留）；移动端他人主页两枚动作各半；鸿蒙表单单枚主 CTA、弹层动作项；Web 群组卡「加入」未取证（待画布 canonical）。

## C126 他人主页动作行在平板宽屏收为内容宽（Web + 鸿蒙 + Android）

- **问题**：C125 只改了桌面端；平板视口（600–1023）下 Web 已按 `sm` 断点收为内容宽，但**画布平板板仍是旧快照 78×40 / 90×40**，Android / 鸿蒙在平板宽屏仍被均分拉宽 → 本批把断点口径（600）固化为三端同值常量，并回写画布。
- **Web 取证（canonical 来源）**：Tailwind `sm` = **600px**（`frontend/src/styles/tailwind.css` 的 `--breakpoint-sm: 600px`）；834×1136 视口实测 **私信 82×42 @48 / 已关注 96×42 @138**（gap 8、靠左），1440 视口 82×42 @850 / 96×42 @940（gap 8、右对齐），390 视口 159 / 159（手机各半）。**Web 本批 0 处改动**（动作行已是 `hit-slop-44 flex-1 gap-1.5 sm:flex-none`）。
- **断点边界实测（dev 栈 8888 实拍）**：视口 **599px** = 两枚各占一半（私信 264×42 @32 / 已关注 264×42 @304）→ **600px** 起 = 内容宽（82×42 @48 / 96×42 @138），601 / 640 同 → 断点精确落在 600。
- **画布同步**：平板画板 `1302:10045` 动作底板 → **私信 82×42 @978,21799（r=16）** / **已关注 96×42 @1068,21799（r=16）**，与 Web 834 实测逐值一致（详见 figma-design-audit §4.119），写后截图 `canvas-profile-tablet-after.png`。
- **鸿蒙 / Android 同步**：见 android-ui-audit C126 段与 mobile-ui-parity-audit C126 段；鸿蒙端上实测 707vp 私信 84vp @125 / 已关注 98vp @413（gap 8、靠左），折叠 346vp 各占一半。
- **门禁**：新增 `frontend/scripts/check-cross-platform-profile-actions.mjs`（他人主页动作行门禁断言 **32 条**，含 6 处作用域提取守卫；C129 新增 9 条：三端已关注态顺序 3 + 私信主次档 1 + 私信图标色 1 + 作用域提取守卫 4；计数式 = 脚本内 mustInclude / mustExclude / expectOccurrences / extractScope / fail 调用点 − 10（5 个函数定义 + 5 个内部报告调用），可复算；脚本**运行时自报断言总数并反查本节登记数字**（须全文档唯一且与自报一致，漂移即 CI 红），挂入 `bun run check:theme`；**17 条变异体逐条实测可红**（C129 再加 12 条 → 本门禁合计 29 条）（还原后 exit 0、逐文件字节级还原校验）。**变异脚本按仓库惯例不入库**（`git ls-files` 全仓无 mutation 脚本，变异脚本属一次性验证工件）：可复现性由「断言 needle 逐字一致 + 断言数机器化反查文档 + 变异目标逐条登记」三者承担（C129 的 12 条变异目标见本节与 PR 正文）。
- **C129（Android 他人主页动作顺序与主次档对齐 Web / 鸿蒙 / 画布）· 2026-12-26 08:03**：**问题**：Android 他人主页动作行恒「关注在前、双方都安静档」，与 Web / 鸿蒙在**已关注态**不一致（Web / 鸿蒙：私信在前且为主操作）——C115 / C121 已登记为「另开批次」，本批收敛。**画布 canonical（读画布取证，Figma fileKey `jI4ZLOpzPKSomGkedXrVFI`）**：三块他人主页板的「私信」文本节点 x 均小于「已关注」→ 移动 1299（私信 1299:4132 @x94 / 已关注 1299:4136 @x255）、平板 1302（私信 1302:10082 @x62 / 已关注 1302:10086 @x152）、桌面 1303（私信 1303:19192 @x605 / 已关注 1303:19196 @x696）→ **私信在前**。故本批是「Android 向画布 / Web / 鸿蒙收敛」，**画布无需改动**。**实现（仅 Android 一端改动）**：两枚动作抽为 `RowScope` 扩展函数 `ProfileFollowAction` / `ProfileMessageAction`；已关注态 → **私信在前 + 主操作**（PRIMARY，图标随主档取 onAccent）、已关注在后 + 安静档；未关注态 → 关注在前 + 主操作、私信在后 + 安静档（与 Web / 鸿蒙一致，未改）。**三端实测**：Android 真机（YAL-AL50 / Android 10 / `WQCDU20414003234` / density 3）改前 [已关注][私信] → 改后 [私信(主)][已关注]；未关注态 [关注(主)][私信] 未变；鸿蒙模拟器已关注态实拍 [私信(主)][已关注]；Web 390 实测 私信 x=32(w159) / 已关注 x=199(w159)。**门禁**：`check-cross-platform-profile-actions.mjs` 断言 23 → **32**（新增 9：三端顺序 3 + 私信主次档 1 + 私信图标色 1 + 作用域提取守卫 4；Android 作用域随实现改为「ProfileCard → StatColumn 之前」以覆盖新抽出的两枚动作）；断言数已**机器化**（脚本运行时自报并反查 `docs/design-system.md` 登记数字，漂移即 CI 红）；**12 条变异体逐条实测可红**（9 条顺序/档位/图标色/作用域 + 3 条断言数机器化自检漂移：文档数字改小 / 登记被删 / 登记重复出现；还原后 exit 0、逐文件字节级一致）；变异脚本按仓库惯例不入库（一次性验证工件），可复现性由「needle 逐字一致 + 断言数机器化反查 + 变异目标逐条登记」承担。**画布同步结论**：三板 canonical 已是「私信在前」，本批**不改稿**。
- **登记（本批不改）**：Web 平板视口（600–1023）动作行靠左、桌面（≥1024）右对齐——鸿蒙 / Android 无桌面形态，本批只做「≥600 内容宽 + 靠左」，不外推右对齐；他人主页群组行群头像三端不一致（另批 → **C127 已收敛**）。

## C127 他人主页群组行群头像三端一致（Web 0 改动 + 门禁 + 画布复核）

- **问题**：他人主页「群组」分区的行内群头像三端不一致（Web 36px 圆形 / Android 40dp 12dp 圆角方 / 鸿蒙 44vp 圆形），C121 登记为待办（当时画布该位无样本）。
- **Web 取证（canonical 交叉验证）**：dev 栈 8888 实测 `/users/user_seed_sophia` → 390 视口：群组行 `x=16, w=358, h=52`，群头像 **36×36 @x=28**（= 行左缘 + 12）、`border-radius: 9999px`；834 视口：行 `x=24, w=786, h=52`，群头像 **36×36 @x=36**（+12）→ **与画布逐值一致**（画布移动板行 358×52 @988、头像 36×36 @1000；平板板行 786×52 @954、头像 36×36 @966）。取数口径：`agent-browser eval` 取 `getBoundingClientRect` + `getComputedStyle().borderRadius`。
- **改动**：**Web 0 处**（`UserCollections.svelte` 已是 `size-9` + `rounded-full` + 行 `px-3`）。Android / 鸿蒙改动见 android-ui-audit C127 段。
- **画布**：canonical 与画布一致 → **画布未改动**（节点几何 + 目视截图 + Web 实测三重印证，详见 figma-design-audit §4.120）。
- **门禁**：新增 `frontend/scripts/check-cross-platform-profile-group-avatar.mjs`（**16 处断言**：Web 直径 / 形状 / 行内距 3 处 + Android 5 处 + 鸿蒙 5 处 + 三端同值 3 处，含 2 处作用域提取守卫），挂入 `bun run check:theme`；**12 条变异体逐条实测可红**（还原后 exit 0、逐文件字节级还原校验）。其中 Web 的行内距断言用**整串 class**（`hover-btn flex items-center gap-3 rounded-md bg-surface-primary px-3 py-2 shadow-xs`）而非 `px-3 py-2`——后者在同文件出现 6 次（隐私提示段落也用它），单值断言会漏放行。
- **登记（本批不改）**：他人主页群组行群头像三端不一致一项**本批已收敛**（见 mobile-ui-parity-audit C127 段）；Web 平板视口（600–1023）动作行靠左、桌面（≥1024）右对齐——鸿蒙 / Android 无桌面形态，不外推右对齐。

## C128 群组详情封面沉浸式通栏（Web 通栏 + 页头浮层 sticky 口径 + 门禁 + 画布回写）

- **问题**：群组详情首屏封面此前是内缩圆角卡（390 视口 358×220 r24 @y=56 / 834 视口 786×234 r24 @y=60 / 1440 视口 1116×340 r24 @284,64），用户要求「图片铺满宽度、高度顶到屏幕最上方才有沉浸感」，并提醒**不要一刀切**——「不让 UI 无脑占满宽度」是为审美、不是为减少宽度。
- **Web 取证与实现（dev 栈 8888，`/groups/group_seed_4`）**：
  - 改后 390 → 封面 **390×220 @0,0 r0 无阴影**；834 → **834×234 @0,0 r0**；1440 → 仍 **1116×340 r24 @284,64**（桌面不变）。
  - 改动 3 处：`GroupHero.svelte` 封面 `rounded-none lg:rounded-xl lg:shadow-raised-sm`；`+page.svelte` 封面外套 `-mx-[var(--cst-page-gutter)] lg:mx-0` 抵消 `ContentColumn` 的 gutter；`StandardPageLayout.svelte` 新增 `headerOverlay`。
- **踩坑（初版做错、已修，已写进门禁）**：
  - 初版 `headerOverlay` 用 `absolute inset-x-0 top-0` 覆盖页头 → **滚动后返回 / 操作键失联**（页头随内容滚走，用户无法返回）。
  - 改为**项目既有口径** `SplitPageLayout.overlayHeaderMobile`：页头**保持 `sticky top-0` 吸顶**，用**负外边距抵消其占位高度**（移动 `-mb-14` = 56px = py-2 ×2 + h-10；≥sm `sm:-mb-[3.75rem]` = 60px；桌面 `lg:mb-0`，因桌面页头本身高度为 0）。
  - 实测：390 / 834 页头 `position: sticky`（h56 / h60）、返回胶囊浮在图上（390 @16,8 / 834 @24,10）；1440 页头回到 `relative`、桌面顶栏岛接管；**滚动 300px 后 `elementFromPoint` 仍命中 `BUTTON[返回]`**（取数口径：`agent-browser eval` + `main-content` 容器 `scrollTop`）。
  - 加载 / 错误态另加 `pt-14 lg:pt-0` 让出浮层页头高度。
- **画布**：本批**已回写画布**——移动板 `1298:2` + 平板板 `1301:5534` 封面改通栏（移动 390×220 r0 @0,47 / 平板 834×234 r0 @0,24）、平板页头组 z 序上提到封面之上、内容整体上移 56/60px；桌面板 `1303:12362` 不动。改前 / 改后巡检 `audit-figma-design.js` 均 **violations 0 / warnings 0**（108 屏）。详见 `docs/figma-design-audit.md` §4.121（并更正 §4.118 把 `1298:2` 画板误记为「封面全出血」的登记）。
- **门禁**：新增 `frontend/scripts/check-cross-platform-group-cover.mjs`（全脚本共 **83 条断言**，其中 Web 侧 **26 条**：通栏类名 / gutter 抵消 / 页头浮层 sticky 口径，含「页头浮层不得用 absolute」与「必须保留 `lg:mx-0`」的反向护栏，含 1 处作用域提取守卫（另有三主题 cover-scrim token 3 条断言）；另含封面 breakout 容器 class 整串判定），挂入 `bun run check:theme`；脚本**自报断言总数**并反查 `docs/design-system.md` §20.68 的登记数字，不一致即 CI 红；
- **本批 Web 侧的 canonical 角色**：Web 的 `GroupHero` 封面分支（图片 + `--cst-surface-cover-scrim` + 左下胶囊 + 白字群名）即**三端 canonical 参照**——本批复核把 Android（群名叠封面 + 同口径 scrim）与鸿蒙（补封面图 + 同口径 scrim）都对齐到 Web，**Web 本身 0 改动**。**43 条变异体逐条实测可红**（24 条基础 + Web breakout class 整串 3 条 + 文档登记数字/画布 canonical 数值 6 条 + Android 通栏容器 Column 2 条 + Android 封面 scrim / 群名白字 / 群名带回归 4 条 + 鸿蒙封面图 / URL 归一 / scrim 4 条）（还原后 exit 0、逐文件字节级还原校验）。
- **顾问复核补证**：① **loading / error 态实拍**（390 + 1440）：错误态用不存在的群组 id（后端真 404 → `LoadError`「加载失败 / 群组不存在 / 重试」），加载态用 fetch 延迟 12s 后发真实请求（`InlineLoading`「加载群组…」）——两态下浮层页头均不与内容重叠（390 页头 sticky 高 56；1440 桌面页头 `relative`、岛接管）。② **平板首屏实拍**（834×1136）：封面 834 满宽贴顶 + 页头浮于图上；内容止于 y≈770 之后的留白与画布平板板一致 —— 系**短内容页正常留白，非本批引入**。③ **门禁断言数机器化**：脚本自报总数并反查文档登记数字（漂移即红），新增变异体覆盖「文档登记数字漂移 / 重复登记 / 画布 canonical 数值漂移」6 条。
- **第四轮复核（2026-12-26 07:30，advisor 定稿后）**：① **鸿蒙压暗 scrim 改为复用既有组件** —— advisor 判定「8 段实色近似」有**可见横向分层**、审美不达标；ArkUI 实测本页自绘 `linearGradient`（直挂 Stack 子节点 / 嵌套 + `rgba()` 止点 / 嵌套 + hex 止点 / `angle` / `direction` / 多止点等组合）**均不渲染**（不透明纯色渐变与实色 `backgroundColor` 正常）→ 改为复用 `MediaOverlay.CardScrimBottom`（首页动态卡底部渐变实测可见），`CardScrimBottom({ heightRatio: '65%' })`，与 Web `--cst-surface-cover-scrim`（`transparent 65%`）/ Android（距底 65%）**同区间、黑度分平台**（鸿蒙底边 0.94 alpha 取 `cardScrimBottomStrong`；Web / Android 0.70 alpha）；模拟器实拍：封面底部平滑压暗、白字标题清晰可读。② **压暗容器高度必须固定 vp** —— 用 `'100%'` 会把下方 `Blank` 撑到 724px、封面整块空白 → 固定 `DesignConstants.LAYOUT.COVER_HEIGHT`，门禁加「百分比高度即红」反向护栏。③ **标题投影条件化** —— 鸿蒙 `.textShadow(有封面图 ? {...} : undefined)`、Android `shadow = if (hasCover) Shadow(...) else null`：无封面图的浅色兜底用深色标题，不再叠黑晕。④ **删除死常量** —— `DesignConstants.COLOR.COVER_SCRIM` 随复用组件改造已无引用（接口 + 取值一并移除），门禁加「不得复活」反向护栏。⑤ **门禁断言数 80 → 83**（鸿蒙段改写为「复用组件」口径：移除 5 条 8 段实色 / 常量相关、新增 5 条复用组件与高度护栏，另加 Android 群名投影条件化 1 条 + **跨端遮罩守卫联动 2 条**：兄弟门禁 `check-cross-platform-card-scrim.mjs` 须锁 `cardScrimBottomStrong` 且不得被摘出 `check:theme` 链）；**变异体 55 → 57 条**（8 条按新实现重写目标：鸿蒙压暗区间漂移 / 回退自绘 linearGradient / 标题投影无条件化 / 压暗容器高度改百分比 / 压暗组件 import 缺失 / 压暗组件被移除 / COVER_SCRIM 常量复活 / Android 群名投影无条件化；另新增 2 条遮罩守卫护栏变异体），逐条实测可红、还原后字节级一致。⑥ **advisor 复核销号（遮罩 token 漂移实测）**：把 `ThemeConstants.ets` 的 `cardScrimBottomStrong` 由 `#F00A120C` 改成 `#E00A120C` 时，**本门禁 exit 0**（token 取值不归本门禁管），兄弟门禁 `check-cross-platform-card-scrim.mjs` **exit 1** 并报「forest_light.cardScrimBottomStrong: 鸿蒙 #E00A120C ≠ 期望 #F00A120C」→ 守卫在 CI 链内确实有效；故本门禁新增 2 条断言锁住「守卫在位 + 已接入 check:theme」，避免守卫被悄悄删除。⑦ **端上补测（advisor 点名的未验证项）**：鸿蒙模拟器实拍**无封面分支**（浅色主题：深色群名、无黑晕 → `.textShadow(undefined)` 生效）；**返回键触摸回归通过**（坐标 56,202 → 回到「我的群组」，证明压暗层 `HitTestMode.None` + `accessibilityLevel('no')` 不拦截）；**右上群组图标按设计为装饰件**（对齐 Web 无 banner 分支的 accent-soft Users 方块），点击无响应属预期。
- **登记（自动选中项，非用户明示）**：① 「页头浮在封面图上」、② 「桌面 ≥1024 保持主列宽 1116 + 圆角卡」两项均为**自动选中的默认值**（非用户逐项选择），PR 正文已如实标注；③ 通栏口径**只**适用于群组详情首屏主视觉，**不外推**到其它图片位（§21.2 内容轴仍约束正文与列表图）。


- **C130（runtime token 快照新鲜度门禁 + 快照重抓）· 2026-12-26 08:42**：**问题**：`docs/design-kit/tokens/runtime.json` 是浏览器抓取快照（需 dev 栈 + agent-browser），按设计不纳入离线重生成门禁（`check-design-kit-tokens.mjs` 只比对 `tokens.json` / `global.json` / `themes/*.json`）→ 代价是它可长期腐化而无人察觉。实测确认：快照 `meta.commit` = **33a59ba68**（2026-12-11），main 已到 **7d59f4bec**（v1.15.89）；逐变量 diff 6 个主题模式 = **新增 42 / 残留 6（源已删仍在快照）/ 值变化 88**，其中 **inkwash-dark 47 个变量**随 accent 族整体漂移 `#DF7F6A → #E8967F`（Figma 侧早已按新值更新、只有快照没跟上）、6 模式 `--cst-bottom-nav-pad-bottom` **1.25rem → 2.125rem**；变量总数 262 → **268**。**修复**：① 抓取脚本 `scripts/design-kit/capture-tokens.mjs` 写入 `meta.sourcesHash`（token 源文件内容哈希；哈希逻辑抽到共享模块 `scripts/design-kit/token-sources-hash.mjs`，抓取与门禁**同源**计算）；② 快照重抓（6 模式 / 268 变量 / `meta.commit` 与 main 一致 / `sourcesHash` 已更新）。**门禁**：新增 `scripts/check-runtime-token-snapshot.mjs`（**纯离线**，不需浏览器），4 项判定：① 当前 token 源哈希 = 快照 `meta.sourcesHash`；② `meta.sourcesHash` 存在（旧快照即红）；③ `meta.commit` 非空；④ 主题模式数 = 6；挂入 CI `Frontend (SvelteKit)` job（紧随「设计包 token 漂移门禁」之后）。**哈希范围刻意收窄为「定义 `--cst-xxx:` 的 8 个源文件」**（layout / semantic / shadcn / shared / utilities + themes/{forest,inkwash,vibrant}）——纯引用文件（`base.css` / `index.css` / `theme-registry.css`）只把 `--cst-*` 映射到 Tailwind 类、不改变 token 值，纳入哈希会让任何注释改动都要求重抓快照，而 CI 无法做浏览器重抓。**变异体 4 条逐条实测**：token 定义文件改动 → 报「已过期」变红 / 快照缺 `sourcesHash` → 变红 / 快照主题模式数被改 → 变红 / **纯引用文件改动 → 保持绿（反向用例，证明不误伤）**；还原后 exit 0、逐文件字节级一致。**抖动检测**：连抓两次 `data` 逐值完全一致 → 快照里那些末位舍入差（如 `rgba(0,0,0,0.54)` → `0.541`）是**真实 CSS 变化**而非引擎噪声。既有离线门禁 `check-design-kit-tokens.mjs` 仍绿（8 files）。**Figma 同步结论**：**画布不改稿** —— 本批只修「快照与 token 源脱节」这一取数链路，画布变量本身已在对应 C 批次更新（新快照与画布口径一致）。

- **C131（Android 他人主页判宽改窗口宽 + 鸿蒙降级可观测 + 窗口宽口径门禁）· 2026-12-26 23:20**：**Web 0 处改动** —— Web 判宽本就用视口宽（`platform.svelte.ts` 的 `window.innerWidth`），是三端窗口宽口径的基准；本批只把它锁进新门禁（防回退成整屏宽 / 断点桶），并确认 `sm` 断点 600px 与 Android 600dp / 鸿蒙 600vp 同值。**门禁**：新增 `frontend/scripts/check-cross-platform-window-width.mjs`（29 条）。**画布**：不改稿。
- **C134（群组详情封面档高三档化 + 桌面档内缩）· 2026-12-27 00:20**：**Web 0 处改动** —— Web 的 `--cst-cover-height: clamp(13.75rem, 28vw, 21.25rem)` 已是三端基准；本批把 Android（恒 156.dp）与鸿蒙（可见 181.1vp）拉齐到画布三档（220 / 234 / 340），公式统一为 `clamp(220, 0.28 × 窗口宽, 340)`（窗口宽按 C131 口径），桌面档（≥1024）回内容列宽 + r24 + 抬升阴影。**门禁**：`check-cross-platform-group-cover.mjs` 83 → 112 条（新增三端公式同值 + 数值自检复现画布三档 + 桌面档内缩 + 鸿蒙安全区内缩与禁 `expandSafeArea`）；`check-cross-platform-window-width.mjs` 29 → 30 条（读取点 10 → 11 处）。**画布**：不改稿（实现向既有 canonical 对齐）。**端上实测**：鸿蒙探针 `w=707.2 h=220 gy=38.72`（满宽 / 220 全可见 / 顶边=状态栏下沿）；Android 真机 360dp→220dp、800dp→224dp、1280dp→340dp 且不再破出通栏（回页面内容宽 + r24 圆角），设备已 `wm size/density reset` 还原。

- **C135（群公告发布入口三端收敛 + 空态文案统一）· 2026-12-27 01:20**：**Web 1 处改动** —— 仅去掉「发公告」按钮的前置 `<Megaphone>` 图标（Web 是三端基准，其余零改动）；原因：Android 仅 `material-icons-core`、鸿蒙仅 `lucide-static` v0.460 资产，两端**都没有 megaphone**，硬凑即「Web 喇叭 + 原生铃铛」两套图标（空态喇叭图标保留，装饰件）。**Android**：群详情公告 tab 的整行 PRIMARY「发布公告」→ 「群公告」区段标题行右侧的 SOFT/SM「发公告」（`GroupSectionHeading` 新增 `actionSlot` 动作槽参数，优先于 `actionLabel/onAction`），空态「还没有群公告」→「暂无公告」+ 说明两档。**鸿蒙**：标题下方整行 accent 胶囊「发布新公告」→ 标题行右侧（`Blank()` 推右）的 `surface` / `small`「发公告」，空态 message 按 `canManageAnnouncements()` 分两档。**门禁**：新增 `frontend/scripts/check-cross-platform-group-announcement.mjs`（群公告发布入口门禁断言 **46 条**：Web 12 / Android 18 / 鸿蒙 12 / 三端同值 4），挂入 `bun run check:theme`，断言数机器化自报并反查 `docs/design-system.md` §20.71 登记数字（全文档唯一）；连带 `check-cross-platform-fixed-buttons.mjs` 鸿蒙 `fullWidth:true` 白名单 38 → 37 处。**端上实测**：鸿蒙模拟器群主视角「群公告 0」在左 + 「发公告」同行右侧 `@1935..2048`；Android 真机群主视角「群公告 0」`@111,1092` + 「发公告」`@942,1092`（同 y 同行），空态两档文案均生效。**Web 实测（v1.15.93 发布后补测）**：按钮 rect **60×32px**、按钮内 **svg 元素数 = 0**（去前置喇叭图标生效），空态「暂无公告」+ 管理者档说明同步显示；Web 改动仅去图标一行，其余三端一致由门禁逐值锁死。**画布**：不改稿（画布对该入口沉默：「发公告」0 命中，7 处「发布公告」均为动态流 / 管理后台条目）。
- **C138（Dock 消息角标未读口径收敛）· 2026-12-27 02:30**：**Web 0 处改动** —— Web 的 Dock 消息项 `count={unread.chat}`、桌面侧栏「消息」`badge={item.id === 'messages' ? unread.chat : 0}`、铃铛 `badge={unread.notify}` 本就是正确口径，作为三端基准；本批只把**鸿蒙**拉到同一口径（鸿蒙此前取通知总数 7，Web 取聊天未读 1）。**Web 实测**：dev 栈 1280 宽桌面档，侧栏「消息」角标 **1**、顶栏铃铛角标 **7**（与 `system/bootstrap` 的 `unread_summary` 数值一致）。**门禁**：新增 `check-cross-platform-unread-badge.mjs`（未读角标口径门禁断言 **68 条**）把「Dock 消息角标 = 私聊 + 群聊未读、通知未读只服务铃铛」锁死（含 Web 侧 10 条断言：移动 Dock / 桌面侧栏 / 顶栏铃铛 / store 校准式）。**画布**：不改稿。
- **C139（聊天未读回写失败兜底）· 2026-12-27 03:15**：**Web 0 处改动** —— Web 的 `useChatListData` 在拉取失败时**保留上次数值**（`chats` 只在 try 成功分支赋值 → `totalUnread` 保持旧值 → `setChatUnread` 不清零），本批只是把**鸿蒙**拉到同一行为（鸿蒙此前把失败吞成空数组 → 回写 0 → 角标消失）。**门禁**：`check-cross-platform-unread-badge.mjs` 断言总数 **59 → 68**（新增鸿蒙失败兜底 5 条）。

- **C140（群详情管理入口归属收敛：申请审批 / 邀请管理 / 封禁名单归「成员」tab，「群管理」常驻于内容之后）· 2026-12-27 03:40**：**Web 0 处改动** —— Web 是本批**基准端**（成员 tab 子 Tab 三项：申请审批 / 邀请管理 / 封禁名单；「群管理」入口在 `GroupActionCard`、**位于 tab 切换之外且在内容下方**），本批只把**鸿蒙**拉到同一口径（改前鸿蒙把管理区铺满三个 tab，且「群管理」块排在 tab 内容**之前**）。**门禁**：新增 `check-cross-platform-group-management.mjs`（群管理入口归属门禁断言 **13 条**，含 Web 侧 5 条：成员 tab 子 Tab 三项 label + `GroupActionCard` 的「群管理」入口 + `GroupActionCard` 位置在 tab 结束之后），挂入 `bun run check:theme`，断言数自报 + 反查 `docs/design-system.md` §20.74 登记（全文档唯一）。**画布**：不改稿（画布对群管理归属沉默：「群管理 / 封禁名单 / 邀请成员 / 申请审批 / 邀请管理」各 0 命中）。

- **C141（桌面形态通知入口对齐：顶栏铃铛 + 通知未读徽标）· 2026-12-27 04:40 → 05:15（端上实测后补记）**：**Web 0 处改动** —— Web 桌面是本批**基准端**：顶栏铃铛 `ActionIconButton badge={unread.notify}`（通知未读），侧栏 `badge={item.id === 'messages' ? unread.chat : 0}`（**只有「消息」带角标**，聊天未读），且 Web 桌面侧栏**没有「通知」项**（通知入口只在顶栏）；Web 桌面**首页内容区没有页头**（无品牌字标 / 搜索 / 铃铛）→ 桌面通知入口全站**只有顶栏一枚**。→ 鸿蒙此前桌面顶栏无铃铛、侧栏多一个无角标的通知项、且**页面页头还挂着一枚移动形态铃铛**（同屏两枚铃铛 + 两个「7」徽标，平板桌面形态实测），三端信息架构不一致。**门禁**：新增 `check-cross-platform-desktop-notification.mjs`（桌面通知入口门禁断言 **30 条**，含 Web 侧 5 条：顶栏铃铛徽标取 `unread.notify` / 铃铛入口存在 / 侧栏只有「消息」带角标 / 桌面侧栏个人组内无通知项），挂入 `bun run check:theme`，断言数自报 + 反查 `docs/design-system.md` §20.75 登记（全文档唯一）。**画布**：桌面群详情画板已是目标态，桌面**首页画板缺铃铛 → 待补稿**（写通道不可用，本批不改稿）。
- **C142（通知中心外壳：状态栏避让 + 返回键消费 + 退后台关闭）· 2026-12-27 05:10 → 05:45（端上实测后补记）**：**Web 0 处改动** —— Web 通知板是**路由页** `/notify`（桌面顶栏铃铛 `guardNav('查看通知', ROUTES.notify)`），浏览器返回由路由栈天然消费，**不存在**「overlay 不消费返回键」的问题；本批只修鸿蒙端外壳。**鸿蒙真缺陷（三个既有缺陷，手机 / 桌面同样复现）**：① 桌面通知中心 overlay 缺 `padding({ top: this.safeAreaTop })`，页头（返回钮 / 「通知」标题 / 「全部已读」）画进系统状态栏带内 —— 返回钮正落在系统时钟白气泡上，**既不可见也不可点**（改前点击 (76,120) 无响应）；② overlay 是根 `Stack` 子节点而非 `NavDestination`，**系统 Back 直接退出应用**（改前实测：桌面与手机同样复现）；③ `Index.ets` 此前**没有 `onPageHide`** → 退后台再回前台，通知中心仍是打开态。**改法（仅鸿蒙）**：桌面 overlay 与 `PhoneLayout` 宽屏（≥960vp 右侧滑出面板）内层 `Column` 补 `safeAreaTop` 内缩（窄屏全屏模态分支早已有同款避让）；根页新增 `onBackPress()`（overlay / 性能详情打开时关闭并 `return true` 消费返回键，否则 `return false` 交回默认路由）与 `onPageHide()`（退后台关闭两个 overlay）。**端上实测（2026-12-27，鸿蒙模拟器，QA 账号 / dev 栈；判定一律以截图为准 —— overlay 打开后其节点不进 `dumpLayout`，merged tree 缺「通知 / 全部已读」）**：平板 MatePad Pro 13 横屏 2880×1920 @2 = 1440vp 桌面形态 —— 返回钮清晰可见、点击关闭且应用留前台、系统 Back 关闭 overlay 且应用留前台（进程存活）、push「附近群组」后按 Back 正常回退栈（未退出应用）、根页按 Back 退出应用、overlay 开着退后台再回前台**未**重开；平板竖屏 1920×2880 @2 = 960vp 宽屏分支 —— 右侧滑出面板页头返回钮可见、系统 Back 关闭面板且应用留前台；手机 Mate X7 展开 2210×2416 @3.125 = 707vp 窄屏分支 —— 返回钮可见、系统 Back 关闭 overlay（**不回归**）。**未验证**：2in1（MateBook Pro pc 镜像）未下载，真桌面档未测。**门禁**：新增 `check-cross-platform-notification-center-shell.mjs`（通知中心外壳门禁断言 **31 条**：Web 2 / 鸿蒙桌面 5 / 鸿蒙手机两分支 8 / 返回键与退后台 11 / 通知中心组件不回归 4 / 画布差异登记 1），挂入 `bun run check:theme`，断言数自报 + 反查 `docs/design-system.md` §20.76 登记（全文档唯一），30 条变异体逐条可红。**画布**：桌面通知板 `1303:17797` 是壳内页面（与鸿蒙全屏 overlay 形态不同，如实登记，不做 parity 声明）；本批不改稿。


- **C143（群组详情封面「铺满宽度 + 顶到屏幕最上方」）· 2026-12-27（实测 → 实现 → 端上验收）**：**Web 0 处改动 —— Web 已是基准端，本批不动**。用 `agent-browser` 设**真实视口**实测三档（`innerWidth` + `getBoundingClientRect`；**此前 headless `--window-size=390` 被 Chrome 最小窗宽钳到 500px，截出来的是 500px 视口裁切，该取证口径已弃用**）：390×844 → 封面 **x0 y0 390×220 r0**；834×1136 → **x0 y0 834×233.5 r0**；1440×900 → **x284 y64 1116×340 r24**。即 **Web 三档已与画布 canonical 完全一致**（浏览器无系统状态栏，视口顶即屏幕顶，封面天然到顶）→ **Web 本批不改**。**顾问定稿口径**：移动 + 平板通栏**到顶**（压在系统状态栏之下），桌面 ≥1024 保持内容列宽的内缩圆角卡。**鸿蒙已落地并端上实测**：ArkUI 的 `expandSafeArea` 无法条件应用 → 封面画框按档位分两支、内容抽 `@Builder buildHeroBody()` 复用（到顶档 = 画框高度补 `safeAreaTop` + `calc` 宽破 gutter + 左右负 margin + `expandSafeArea(TOP)` + 直角；桌面档保持内缩圆角卡且**禁** `expandSafeArea`）。**端上实测（判定以截图 + 像素对比为准 —— `dumpLayout` 报布局盒，不含 `expandSafeArea` 上扩）**：手机 707vp 顶部带 0–121px 由页面底色 `(233,237,246)` 变为封面色 `(252,253,255)`，**5490/5490 采样点全变** → 顶边已到屏幕最上方，底边仍在 809px（标题 / 浮层位置不动）；平板 1440vp 桌面档封面几何与基线**逐值一致**，顶部带 **0/4680** 变化 → **零回归**。**安卓**：接入既有 `ChromeInsets.edgeToEdgeTop` 沉浸顶栏（同仓 `MomentDetailScreen` 范式），`:app:compileDebugKotlin` 与 `:app:assembleDebug` 均 **BUILD SUCCESSFUL**（40s），**未端上实测**（本机无安卓端）。**状态栏图标色 parity（顾问复核发现 → 本批已修）**：到顶档封面图盖住系统状态栏带时，**深色状态栏文字压在深色封面图上读不清**（端上实测：改前手机 707vp 的时钟是黑色，压在深色照片上几乎不可见）。安卓已有 `ChromeInsets.lightStatusBarIcons`，**鸿蒙原先没有对应机制** → 本批补齐页面级覆盖位：`SystemSurfaceStyle.lightStatusBarIcons`（`SystemUiThemeStore` 透传）→ `EntryAbility.applySystemBarStyle` 据此置 `isStatusBarLightIcon` / `statusBarContentColor`，`SystemUiController.setLightStatusBarIcons(enabled)` 提供页面级入口（进入任意页面由 `syncWithCurrentTheme()` 复位为主题默认）；群详情页在**封面图真实加载成功**（`Image.onComplete`）且处于到顶档时才切浅色图标（图裂 / 无封面图仍用主题图标），**离开页面必须复位**。**端上实测（截图判定）**：有封面图的群 → 状态栏时钟**白色**（压在深色封面上可读）；返回上一页 → 复位**深色**时钟；无封面图的群 → 保持**深色**时钟。**门禁新增 6 条**（页面级覆盖位 / 覆盖位随样式透传 / EntryAbility 置图标色 / 控制器提供覆盖入口 / 封面图加载成功才切浅色 / 离开页面复位），逐条变异实测可红。 **门禁**：`check-cross-platform-group-cover.mjs` 断言 **112 → 130**（C143 到顶新增 9 条 + 作用域提取守卫 8 → 10，既有 4 条鸿蒙断言改写为按档位分支作用域），新增断言**逐条变异实测可红**、还原字节一致；脚本自报 124 并反查 `docs/design-system.md` §20.68 登记（全文档唯一）。**画布**：台账 `C128-GROUP-COVER-CANONICAL` **继续陈述画布真实几何不改数值**；「移动 / 平板档顶边 = 0」是实现与画布的**已知差异**，登记于 §20.77（写通道不可用 → 登记为待补稿项）。

