---
name: hotspot-frontend-style
description: hotspot 前端 web 样式与交互状态契约：样式自查清单（圆角/字号/字距/行高/阴影/模糊/opacity/焦点/z-index 等强制档位）、交互状态与按钮 hover 两档、按钮语言两派、卡片交互契约、媒体图片管线与占位、骨架/空态、质量门与性能红线。触发：新增或修改任何前端样式；写 Tailwind 类名；使用 design token；处理 hover/focus/active/disabled 状态；列表行/弹层/输入框样式；图片与媒体占位；样式自查与 UI 质量门（axe/触控/主题矩阵）。
---

# hotspot-frontend-style

> 数值档位与双端对照的**唯一权威**是根 `docs/design-system.md`（圆角§6 / 字号§4 / 间距§5 / 模糊§9 / 动效§10 / 阴影§8 / 图片卡§17 / 软岛§19 / 氛围画布§16 / 运行时§21.12）；本文件只保留前端执行规则与速记档位，改 token 数值时以它为准并两端同步。页面结构见 skill `hotspot-frontend-layout`，token 定义见 `hotspot-frontend-theme`，鸿蒙端见 `hotspot-harmony-ui`。

## 样式自查清单（新增/修改样式后逐条过）

> **核心原则：少档位 + 强制收敛**。设计系统的价值在约束而非自由——档位要少、近邻值必须归并（1-2px 差异人眼分不清，并存只会让界面碎、无节奏）。「不够用就归到最近档位」是默认动作，新增档位需充分论证；同一类东西禁止变体过多。

1. **圆角（4 档 + full）**：控件/卡片一律用 `rounded-*` 类（`--radius-*`：**sm 12 / md 16 / lg 20 / xl 24px** + `rounded-full` + `rounded-sheet` 28px 弹层）或 `var(--cst-shape-sm/md/lg/xl)`；禁止任意值 `rounded-[13px]`、禁止内联 `border-radius:20px`、禁止近邻档位并存（不得再引入 compact/tight/small/control/relaxed/panel/feature 这类近邻档）。例外仅限物理形状细件（开关半高圆角、1-3px 状态条、拖拽把手）。
2. **颜色**：组件内禁止 hex/rgba 字面量（数据层同样禁止）；arbitrary 类（`bg-[#...]`/`shadow-[...]`）禁止含色值；阴影色值统一走 `--shadow-*` token。
3. **字号（强制，9 档）**：一律用 `text-*` 刻度类——**4 档自定义 token（`--text-*`：xxs=10 / xs=11 / sm=12 / md=14）+ Tailwind 默认 5 档**（text-lg 及以上 18/20/24/30/36），与 `check-cross-platform-scale.mjs` 的 `FONT_MAP`、`docs/design-system.md` §4.1「字号刻度」同口径。xxs=10 极小 uppercase 标签（eyebrow）；xs=11 辅助文字（副标题/计数/时间戳）；sm=12 正文（13px 档已归并）；md=14 强调正文（昵称/按钮主标/侧栏导航）。**禁止 1-2px 近邻档并存**；禁止 `text-[Npx]` arbitrary、禁止内联 `font-size`（含动态 ternary——移到 class 三元）。已登记例外：`Avatar` fallback 首字母 `font-size:{size*0.42}px`（随头像等比缩放）。
   `PageHeader` 的 `titleSize`/`subtitleSize` 是字号档位 prop（`md/base/lg/xl/2xl/3xl` → `TITLE_SIZE_CLASS`），默认变体全站统一 `xl`(20)（三端一致；Android `titleLarge`、鸿蒙 `FONT.SIZE.XL` 同档），不得逐页自选、不得再传 `2xl`(24)——标题层级是页面锚点。**例外：`variant="integrated"`（hub/列表页）使用组件内置紧凑档 `text-lg sm:text-xl`，页面不再传 titleSize**（页头与筛选同处内容画布，标题需让位给内容）。
4. **accent/status 实色背景上的内容**：文字/图标必须用对应 `on-*` token（`text-text-on-accent`/`text-text-on-status`/`text-content-on-marker`），禁止恒白 `content-inverse`；选中行（accent 实底）内与 accent 同色的类型文字/无底色图标一律换 on-accent 档（参照 `PinMedia` 的 `selected`）。
5. **列表行**：交互行一律走 `ListItem`（高亮圆角/背景/反色由组件统一），不在页面自写 hover 背景或叠行级卡片类。
6. **token 注册与类名有效性（强制）**：新 token 需类名消费时同步补 `theme-registry.css` 注册，并核对类名不带 `cst-` 前缀（`text-text-on-status` 而非 `text-cst-...`）。Tailwind v4 对**未注册 utility 静默失效**（不报错、不生成 CSS、svelte-check 无感）：写 token 语义类名前确认其在注册层/定义层/项目自定义 `.class` 中真实存在；项目自定义工具类拼写与 `utilities.css` 一致（如 `no-scrollbar`，写成 `scrollbar-none` 会静默失效）；`bun run check:theme` 已串联 `scripts/check-utility-classes.mjs` 自动拦截，本地 `bun run check` 与 CI 都会失败——不要绕过该检查。
7. **hover/tap 类**：交互反馈用既有工具类（`hover-btn`/`hover-bg`/`scale-btn`/`tap-*`/`header-action`/`surface-ghost`/`card-hover`），不新发明交互类；禁止双重边框（高亮与元素自带边框不得叠成两圈），契约见下「交互状态契约」。
8. **字距（强制）**：一律 `tracking-*` 刻度类，禁止 `tracking-[Nem]` 与内联 `letter-spacing`：`tracking-eyebrow`=0.14em（uppercase 分组标签、在线/未读/最近小标、新消息/较早分组标）；`tracking-label`=0.12em（次级 uppercase 小标，DesktopLayout 侧栏分组）；`tracking-field`=0.08em（表单字段标签）；`tracking-title`=-0.01em（大标题微收紧）；边界场景用内置 `tracking-tight`(-0.025em)/`tracking-wide`(0.025em)。动态字距用 class 三元，禁止内联。
9. **行高**：禁止 `leading-[N]` arbitrary 与内联 `line-height`。优先语义档位 `leading-card`(1.7 卡片正文/摘要/副标题，theme-registry.css `--leading-card`；鸿蒙 `FONT.LINE_RATIO.CARD=1.7` 同步) / `leading-copy`(1.75 正文阅读) / `leading-none`(单行紧凑如数字、徽标)；多行正文段落允许 Tailwind 默认 `leading-5/6/7`（固定 px 行高，对可读性敏感、随字号变化需要不同行距）。
10. **阴影（强制，3+2+3 档）**：一律 `shadow-*` token 类或 `var(--shadow-*)`/`var(--cst-elevation-*)`，禁止 arbitrary 投影串、禁止内联手抄。按语义选择（数值见 theme-registry.css）：**抬升（单向小投影）** `shadow-raised-sm/md/lg`（sm=0/1/3 控件/按钮、md=0/2/8 卡片、lg=0/6/16 大卡片/封面），消费 `--cst-elevation-shadow-{dark,light}` 原料；不用双向新拟态投影（满宽卡片会显「框框感」），层级主力交给灰画布×白卡表面分层。**凹陷** `shadow-inset-sm/md`（双向内阴影，sm=5/5/10、md=8/8/16；用于输入框聚焦凹陷、选中态凹陷）。**accent / danger 微投影** `shadow-glow-sm/md/lg`（黑淡影 8~12% + accent 光晕色逐档加深）、`shadow-danger-glow-sm/md`（danger 实底按钮/hover 抬档）。**弹层/overlay**：`var(--cst-elevation-card)`/`-button`（经 palette 派生）与 themes/*.css 定义的 `-modal`/`-sheet`/`-menu`，registry 另注册 `shadow-menu/modal/sheet/side-sheet/control-thumb` 类；弹层/下拉用投影表达层级、不依赖描边环。地图标记用结构 token `var(--cst-marker-shadow)`（0 2px 10px）/`var(--cst-marker-halo)`（0 0 8px 小光点），色值由调用方按 marker tone 提供（`var(--cst-marker-*-glow)`），定义于 shared.css，禁止组件内联手抄。命名按投影方向/语义（raised/inset/glow/elevation-card），禁止设计风格前缀（neu-/skeuo-/glass-）。**投影例外**：头像压封面等特例使用既有 `--cst-elevation-*` 语义 token（如 me/edit 的 `var(--cst-elevation-profile-avatar)`），不得手写偏移/色值；vibrant 显影、forest/inkwash 浅色主题两值为全透明（层级改由 border 表达），inkwash 深色保留 60% 黑。
11. **font-weight（强制）**：用 `font-*` 类（`font-medium`=500/`font-semibold`=600/`font-bold`=700/`font-normal`=400），禁止内联 `font-weight`；动态字重（选中态切换）用 class 三元。
12. **页面纵向间距**：`contentClassName` 白名单与页面级/区块级间距三档（12/16/24）的落地口径见 skill `hotspot-frontend-layout`「纵向节奏 → 前端落地口径」与「内容轴」，此处不重复。**窄列特例**（不进 `--cst-page-gutter`，用 `px-4` 压缩 gutter，已登记例外，其他窄列场景需在 AGENTS.md 补登记）：桌面消息分栏左栏（`w-80`=320px）、桌面地图左侧面板（`w-85`=340px，`LocationDesktopPanel` 的 PageHeader 传 `contentClassName="px-4"`，搜索/Tab/列表/确认区统一 `px-4`）。**布局尺寸 token**（layout.css 定义，禁止组件内裸数字）：`--cst-desktop-sidebar-width`（224px 展开）/`--cst-desktop-sidebar-collapsed`（72px 折叠）/`--cst-tablet-dock-max`（680px 平板 Dock）/`--cst-cover-height`（clamp 220→340px）/`--cst-cover-height-lg`（clamp 220→380px）/`--cst-cover-height-sm`（clamp 120→160px 编辑资料小封面）。
13. **尺寸与间距**：控件/图标尺寸优先用 `size-*` 刻度类（`size-9`=36px 等），减少内联宽高。**间距**（gap/px/py/mt/mb）用 Tailwind 默认 4px 步进刻度（`gap-1/1.5/2/2.5/3...`），**不强制收敛、不建 spacing token**——间距的 2px 差异是布局设计的一部分（卡片内 8、section 间 16 等刻意微调），与字号/圆角的「1px 无感噪声」性质不同，强行归并会破坏视觉层次。横向页面 gutter 是唯一例外（`--cst-page-gutter`，由 ContentColumn 统一管理）。存量内联尺寸（地图 PIN、StatusBar 信号/电池等物理装饰细件）可保留；布局尺寸例外：对话框 `78vh/max-height:700px`（桌面居中模态统一档）、移动 bottom-sheet `85%`（新会话）/`92%`（建群）、聊天空态 `min-height:240px/max-width:220px`、上传占位 `height:110px`、封禁页 `max-width:360px`、横幅 `h-7` 属物理例外——新增此类优先 Tailwind 类，确需内联则登记。
14. **毛玻璃模糊半径（强制，3 档）**：`backdrop-filter:blur()` 半径一律 `var(--cst-blur-sm/md/lg)`（sm=8 轻徽章、md=16 sticky header/overlay、lg=24 底部导航/tablet dock），禁止内联 `blur(Npx)` 字面量（blur 半径只有这 3 档，不得再引入 10/18/28px 这类档位）。
15. **opacity**：优先 Tailwind `opacity-*` 标准档类（10/20/30.../100），减少内联 `style="opacity:0.N"`；装饰性图标/文字透明度归标准档（0.5→opacity-50），导航激活态背景等精确视觉调校（0.12~0.15 区间）可保留内联。
16. **焦点可见性（强制）**：所有可交互元素必须有可见键盘焦点环，统一 `focus-ring` 类（`focus-visible` 时 accent outline）或等效 `focus-visible:ring-2 focus-visible:ring-accent-default`；**禁止无替代地使用 `outline-none`**（Tailwind v4 会压掉 base.css 的全局按钮轮廓）。图标按钮必须同时提供 `aria-label`；紧凑图标按钮（<44px）叠加 `hit-slop` 扩展热区（注意下方「hit-slop 陷阱」）。
17. **减弱动效（强制）**：新增加载/装饰动画必须考虑 `prefers-reduced-motion`；utilities.css 已提供全局降级（动画瞬时化、`map-pulse-halo` 停用、spinner 放慢），不得绕过；JS 动画（Svelte transition/class 定时器）必须显式判断（`motionDuration(ms)`，reduced 返回 0），否则 reduced 下仍会播。
18. **动效曲线（强制）**：过渡缓动一律 `var(--cst-ease-*)`：`--cst-ease-standard`=(0.22,1,0.36,1) 标准减速曲线（绝大多数 transition）；`--cst-ease-bounce`=(0.34,1.56,0.64,1) 弹簧 overshoot（FAB、toggle 滑块、地图标记放大、sheet 拖拽回弹等「有弹性」的入场/位移）。Tailwind 类消费经 `--ease-standard`（theme-registry 注册）。**duration 不强制 token 化**：0.10s~0.30s 精细差异是 Figma 动效契约的有意设计（btn 0.17s、action 0.14s、tap 0.10s），`--cst-motion-standard:220ms` 仅作基准参考，不代表统一时长。
19. **z-index 层叠**：分两类不混用。全站页面级层叠（弹层/抽屉/Toast 等跨组件浮层）用 `--cst-z-*` token（dropdown=10/overlay=40/modal=50/toast=60），经 `z-[var(--cst-z-modal)]` 等引用；局部 stacking context 内层叠（卡片角标盖图片、地图容器内部排序、sticky header）用 Tailwind 默认 `z-10/20/30` 或 arbitrary `z-[1]/z-[2]`，表达「盖几层」的相对语义，不套全站 token——它们在各自 `position:relative` 容器内独立成层。地图组件内部 `z-index:0~50` 内联属此类（地图外层 `overflow:hidden` 形成独立 stacking context）。
20. **背景装饰层（氛围画布）**：页面不允许自造背景纹理/插画；全站唯一实现 `components/layout/ambient/AmbientBackdrop.svelte`（PageViewport 等处已挂载，新页面自动继承）。组件内确需装饰层必须同时满足：`aria-hidden="true"` + `pointer-events:none` + 父容器 `relative isolate` + 自身 `z-index:-1`、颜色只用 `--cst-ambient-*`/既有 token、动效走 `transform/opacity` 且 reduced-motion 停用。完整规范见 `docs/design-system.md` 第 16 节与 skill `hotspot-frontend-theme`。
21. **大屏等比放大（≥1920，强制）**：尺寸/字号必须用 rem 表达（根字号 `clamp(1rem, 100vw/120, 2rem)` 在 ≥1920 线性放大，≤1920 不变）；禁止新增裸 `px` 尺寸（1px 发丝线、地图瓦片 256px 例外）。收数字 px 的组件（Avatar/ActionIconButton 等）在组件内 `/16` rem 化；lucide `size={n}` 由全局 `--cst-ui-scale` zoom 统一缩放；JS 阈值/rootMargin 乘 `platform.uiScale`。验收：2560/3840 下侧栏宽、顶栏高、正文字号与 1920 的比值 = 视口宽度比，且无横向溢出。

## 交互状态契约（现状即规范，改动前先对齐）

| 元素 | hover | focus / active |
|------|-------|----------------|
| 输入框（input-surface） | 边框升 border-strong（单层，不叠内缘） | 聚焦：accent 1px 边 + 内缘 1px（视觉 2px）+ 3px accent 柔光环；内层 input 不画自身 outline；错误态 danger 边 + danger 光环 |
| 图片卡（image-hover-frame） | 内嵌 accent 2px 描边 + 图片缩放 1.045（仅 fine pointer） | — |
| 带边框卡片（card-hover） | 边框变 accent（`hover:border-accent-default`）或投影抬升，不画外环 | — |
| 可交互 surface-flat | 描边加深（border-strong） | — |
| 弹层 / 下拉菜单 | 无描边环，层级靠 elevation-menu 投影 | — |

### 按钮 hover 底色：两档，按「控件是否有可见轮廓/底色」选

utilities.css 的全局规则会给**无 `bg-*` 且无 `hover:*` 类**的 `<button>` 自动填 `--cst-interactive-hover-fill`（仅 fine pointer）。因此有底色/描边的按钮被该规则排除，必须**显式**给 hover；两档按控件是否「有可见轮廓」选择，不要混用：

| 控件形态 | hover 底色 | 例 |
|----------|-----------|-----|
| 透明底图标按钮 / 行式按钮 / 未选中 pill | `hover:bg-interactive-hover`（中性灰） | 图标按钮、ListItem、`CreateSheet` 心情/话题按钮 |
| 有可见轮廓或底色（border / ring / `bg-surface-primary`） | `hover:bg-accent-soft`（accent 淡底，更强信号） | `ProfilePage` 描边白底按钮、`AppearanceMenu` ring-1 控件、下拉菜单项 |

- **禁止透明度越档**：`hover:bg-accent-soft/50` 之类 `/N` 变体一律用整档 `hover:bg-interactive-hover`（accent-soft 本身 10~14% 淡底，再砍半档等于用 opacity 造新档位，违反第 15 条）。
- 已选中态（`aria-pressed=true` / `bg-accent-soft` 打底）的 hover 走 `hover:bg-interactive-active`，不用 interactive-hover。
- 导航 Tab 不参与本表：`.tab-item` 规则统一提供 `--cst-interactive-hover-fill`（无 layer，优先级高于 `@layer utilities`），**不要在 TabBar 上再写 `hover:bg-*`**（写了也不生效，是死类名）。

硬性规则：
- 输入框聚焦态由整框承载：内层 input/textarea 不画自身焦点框（utilities.css `.input-surface:focus-visible` 统一压制，与第 16 条配合）。聚焦以 accent 为唯一信号（accent 边界 + 内缘 1px + 3px 柔光环，视觉 2px 满足焦点指示周长），控件内图标可随聚焦转 accent；错误态改用 danger 边界 + danger 光环，与 accent 互斥。
- 禁止双重边框：card-hover 只抬投影不画外环；带边框的卡片 hover 用 `hover:border-accent-default`；surface-flat 的 hover 描边仅对可交互元素生效。
- 图片缩放必须由外层 `overflow:hidden` + 圆角裁剪，图片任何像素不得溢出卡片。
- **禁止渲染空 src 图片**：`<img src="">` 会被浏览器解析为当前页面 URL 而显示破图。无图/空 URL 一律走占位：大图/整卡用主题降级面（`.surface-card-fallback` = `--cst-surface-card-fallback` 135° 三段渐变；加载中叠加 `.media-placeholder--pulse` 限时脉冲，加载完成叠加 `img-fade` 渐显），小缩略图槽位用 `.media-placeholder`（同一渐变底，失败时图片保持 opacity 0 → 渐变透出，不再是「破洞」），头像用 `Avatar`（`components/shared/Avatar.svelte`，首字母兜底），列表小缩略图内联 `{#if url}` 分支。
- **计数变化反馈**：点赞/评论等瞬时数值变化用 `lib/motion.ts` 的 `countPop` action（`<span use:countPop={likePop}>{n}</span>`）在点击处理器里递增 nonce 触发 `.count-pop` 弹跳（utilities.css cst-count-pop，snappy + bounce）。**不要用静态 `.count-pop` + `{#key 值}`**：元素挂载即播，首屏所有卡片数字会集体弹跳（初始数据同步/首帧不播），且 reduced-motion 需由 action 显式跳过。
- **大图查看统一入口**：任何「点击查看大图」交互一律复用 `components/overlays/ImageViewer`（bits-ui Dialog 底座：Esc/外点关闭、左右键/滑动切图、单击图片切换放大（以点击位置为锚）与滚轮连续缩放、放大后拖拽平移、缩略图条），禁止各页自建 lightbox。入口仅限动态详情页（单图封面/多图网格）；列表卡片与画廊一律整卡跳详情，不在卡片上直接开大图。
- **地图筛选菜单统一**：`routes/(app)/map/shared/MapFilterMenu.svelte` 是桌面/移动唯一筛选实现（Popover 外点/Escape 关闭、徽章、至少一项约束、「全部显示」重置）；地图空白点击一律经 `MapCanvas onMapTap`（内部区分拖拽，拖动不误触），禁止父级用原生 onclick 判定。
- **键盘导航**：列表/搜索页可加 ↑↓ 焦点移动（落到真实链接/按钮、focus-ring 可见），Enter 原生打开、Esc 清空/返回；不引入 combobox/aria-activedescendant；Tab 顺序不变；⌘K（Mac）/ Ctrl+K 全局唤出搜索（监听在 `(app)/+layout.svelte`、提示在搜索页输入框尾部，两处必须同时存在）。新增交互后必须跑 axe（0 serious/critical）。
- **按钮光标**：`base.css` 全局 `button:not(:disabled)` / `[role="button"]:not([aria-disabled])` 给 `cursor:pointer`（Chrome 默认箭头会让 hover 反馈「不像可点」）。
- **行类组件 hover 态对比度自检（强制）**：行 hover 底色（半透明 palette-hover）叠加后，行内 `.text-text-secondary` 实测仅 **3.2–4.7:1**（不达标；非 hover 基线 5.31–7.62 达标）。ListItem 内置规则：hover（仅 fine pointer）/ `focus-within` 时行内次级文字升 `--cst-text-primary`（pressed/on-accent 行排除）。**新增任何「行类」组件必须自检 hover 态对比度**（不能只测静态态）；修复优先在组件内做状态化文字升档，不改 palette（跨端联动）、不删 hover 底色（减特效）。真实鼠标 hover 实测 6 组合 10.61–13.86 全 ≥4.5。
- **tint 淡底 + 同色语义文字**必须用 on-soft 文字档：`text-text-accent-on-soft` / `text-text-status-{online,warning,danger}-on-soft`（= 语义色 80% + text-primary 20%，semantic.css 派生；定义见 skill `hotspot-frontend-theme`）；仅限 tint 软底（徽章/胶囊/软底容器/危险菜单 hover），实底/画布正文继续用 `text-status-*` / `text-accent-default`。悬停才出现 tint 的场景写成 `text-status-* hover:text-text-status-*-on-soft` + `hover:bg-*`。

### 输入族契约（强制）

- **输入族唯一原语**：搜索 = `forms/SearchInput`（胶囊 39px，横向内距 14 `px-3.5 py-2`）；单行 = `forms/Input`（`density="default"` 43px / `"compact"` 39px，default 横向内距 12 `px-3 py-2.5`，compact 39px `px-3.5 py-2`，`prefix`/`suffix`/`reserveErrorSpace`）；多行 = `forms/Textarea`（统一 `px-3 py-1.5` 壳，内距横 12 纵 6，`footer` 放计数）；下拉 = `forms/Select`（`field`/`ghost`）；复选 = `forms/Checkbox`。**页面不得手写 `<input>`/`<textarea>`/`<select>`/`.input-surface`，不得传 padding/圆角/字号覆盖原语**；上下文差异只允许用原语变体（如 `density`/`variant`）表达。聊天输入条/评论输入条/气泡内联编辑/头像封面上传为登记例外（`frontend/scripts/ui-consistency-allowlist.json`）。
- **同类型一致性（强制）**：任何同类型 UI（搜索/输入/文本域/下拉/复选/Tab/按钮/卡片/列表行/空态…）在所有页面必须走同一原语或同一登记类契约；禁止页内近似实现。输入族由 `bun run check:ui-consistency` 源码级拦截（已挂入 `bun run check`，CI 漂移即失败）；契约见 `docs/ui-components.md`「输入族契约」/「同类型一致性契约」，新增例外必须登记 allowlist 并写理由。
- **状态单一来源**：`.input-surface`（utilities.css）——静态字段底 + 1px border；hover 边框升 border-strong；focus accent 边界 + 内缘 1px（视觉 2px）+ 3px 柔光环；error danger 边界 + danger 光环；disabled 弱化底。**禁止回退**：静态态双层描边（border + 同色 inset 环）、双向内凹阴影、输入表面 `backdrop-filter`、主题文件覆写 `.input-surface`（focus 的 accent 内缘 1px 是刻意的 2px 焦点指示，不属此禁）。源码契约测试 `src/styles/__tests__/input-surface-contract.test.ts`。
- **placeholder**：锁 `text-secondary` + `opacity:1`（全站 CSS 已接管），不要再叠 `opacity-*`（0.6 透明度下仅 2.43–4.0:1；现行 5.3–8.8:1）。
- **清空钮**：32px 视觉 + `hit-slop`（44 命中），图标 14；点击后焦点回输入框；搜索钮 aria-label「清空搜索」、表单「清空」。
- **读屏名称**：搜索输入按页面语义传 `ariaLabel`（搜索会话/用户/标签/联系人…），不得一律「搜索」；搜索输入带 `inputmode=search`/`enterkeyhint`/`autocomplete=off`。
- **快捷键**：⌘K（Mac）/ Ctrl+K 全局唤出搜索；决策抽到 `lib/search-shortcut.ts`（纯函数 + 9 条单测），监听在 `(app)/+layout.svelte`、提示在搜索页输入框尾部 kbd 胶囊——两处必须同时存在，否则提示即假承诺。让位规则：弹层打开、非搜索页焦点在表单控件内时不劫持；已在搜索页则聚焦全选（导航落点用 rAF 显式补聚焦，避免被路由焦点管理抢到 main）。
- **页面宽度**：`/search` hero 桌面 `max-w-3xl` 限宽（布局例外，见 skill `hotspot-frontend-layout`），移动满宽。

## 按钮语言两派与组件档位

动作按钮只有两种允许形态，**按场景分派、同页同场景不得混用**，全部经由 `ui/button` 原语（含派生 `ui/FollowButton`），禁止绕过原语手写描边/实底动作钮：

- **派 A 页面级动作（默认）**：`rounded-md`(16) + 字号 sm 12 / md·lg 14（`text-sm` / `text-md`），高度档 sm 32 / md 42 / lg 48（`h-8 / h-10.5 / h-12`），内距 12 / 16 / 20（C68 对齐端上 SystemButton 尺寸档；表单提交、弹层确认、详情动作区、移动动作条、错误页动作）。
- **派 B 行内关系 chip**：`rounded-full` + `text-xs`，`px-3.5 py-1.5`（行内）/`px-4 py-2`（详情宽位）（关注/加入/接受/私聊入口等嵌在内容里的小动作）。**高度一律走 `Button size="sm"`（h-8 = 32 高），组件不得自管高度**（禁 `h-7`/`h-9`）——门禁 `follow-pill-height` / `join-pill-height` 锁定；Figma 关注胶囊 70×32、群组卡「加入」钮 48×32（宽度随文案变化，不锁）。
- **瞬间卡角标胶囊走状态双轨（C84）**：压图形态（有封面）走 `.media-badge`（**固定 20 高**、无描边）；文字卡形态（无封面）走 `.chip-outline`（**固定 21 高** = 3+15+3、带 1px 描边）。**禁止用 `py-0.5` 自适应角标高度**（随继承行高漂移）——门禁 `moment-chip-height` 锁定；Figma 实测同一画板内两类并存（20/21）是设计意图，不要互相合并。
- **枢纽「附近的人」行式条（C85）**：移动端枢纽预览走**行式条**（`NearbyHubSections` 的 `useRows` → `NearbyUserRows` → `EntityRow` **非 card 档** = 头像 **44** / 昵称 12·500 / 副行 11px / 关注胶囊 32）；平板与桌面走 `UserCard` 名片卡网格（48 头像 / 12·700）——**这是版式差异不是漂移**，禁止把移动端改成双列卡片（头像会变 48）；门禁 `hub-row-geometry` 锁定。
- **未登录只提示一次（C88）**：桌面分栏页未登录时**只保留一处**登录提示 —— 详情列（无内容可承载的会话区）在未登录时**不渲染**，列表列放开固定宽独占画布，空态**垂直居中**；禁止在两个区域各放一套登录/引导空态（会读成「重复且割裂」）。门禁 `messages-auth-single`。
- **头像描边按版式分轨（C90）**：行式条 44 头像带 1px `accent-border-soft`（`Avatar ring` → `.svelte` 内联 `var(--cst-accent-border-soft)`，对齐 Figma 移动枢纽 `1299:3391`）；名片卡 48 头像无描边 —— `EntityRow` `ring={tone !== 'card'}`（card 档 48 不带环）、`UserCard` 1x1/2x1 不得带头像 `ring-2 ring-accent-default/*`；`UserCard` 2x2（Figma 无对应画板）暂保留 1 处环并登记；门禁 `avatar-ring-track` 锁定。
- **会话行头像分轨（C87）**：消息列表会话行头像按行类型分档 —— **私聊 44 圆 / 群聊 44 圆角方（r12）+ 16 群聊徽标**（Figma 移动与平板 canonical；桌面群聊行 40 是稿内不一致）。`ChatListItem` 用 `size={compact ? 40 : 44}` + `shape={isGroup ? 'rounded' : 'circle'}` + `GroupChatBadge`；Android 会话行用 `Dimens.avatarConversation`(44)；门禁 `conversation-avatar-type`。
- **消息会话行档位（C86）**：`ChatListItem` = 昵称 **14**（`text-md`）/ 时间 **11**（`text-xs`）/ 末条 **12**（`text-sm`）/ 头像常规 **44**、桌面分栏 `compact` **40**；未读昵称加粗到 600（`font-semibold`），已读 500。门禁 `conversation-row-type` 锁定。
- 圆角禁档：动作按钮禁 `rounded-sm`(12)/`rounded-lg`(20)/`rounded-xl`(24)；圆形图标钮走 `ActionIconButton`/`size-* rounded-full`；导航项/菜单行/Toast/图片格等非动作控件按各自组件语言，不套本契约。
- **按钮圆角只由 `shape` 表达**：派 A 用默认 `shape="rect"`（rounded-md），派 B/C 用 `shape="pill"`（rounded-full + text-xs）；**禁止在 `<Button class>` 里写 `rounded-*`**（检查器 `button-radius-override` 拦截）。**尺寸档（C68）**：A 派 sm 32（`h-8` + 12 字号）/ md 42（`h-10.5` + 14）/ lg 48（`h-12` + 14），内距 12 / 16 / 20；B/C `pill` 仍 `text-xs`（`SHAPES` 后置压过尺寸档字号），由 `button-size-geometry` 锁定；Web 两派形状与 Figma/Android/鸿蒙 SystemButton 胶囊（C68：Android `AppShapes.pill`）为登记平台差异（design-system §20.6）。手写 accent 实底胶囊 CTA 必须改 `<Button variant="primary">`（`handwritten-cta`）。
- **徽章/标签唯一原语**：非压图 `data-display/Badge`（`size="sm"` 20px / `"md"` 24px / `"status"` 20px 状态药丸 11px（举报状态/类型专用）/ `"author"` 28×16 评论作者微徽章 r4 10px），`tone` 走语义 token；压图 `.media-badge`；未读 `shared/UnreadBadge`（accent/inverse）。禁止手写 h-5/h-6 胶囊或旧 `.badge`（`raw-badge`）；同页同类徽章必须同 size/tone 语义。
- **底部浮层两档**：标准 bottom sheet = `Dialog.Content side="bottom"`（rounded-t-sheet 28 贴底全宽）；浮层卡片 sheet（成员操作/邀请/更多/分享等操作面板）= `side="bottom" floating`（`rounded-xl` + inset + max-w-md + shadow-modal 唯一实现）。调用方只传内距与内容，**禁止自拼定位/圆角/阴影**（`sheet-radius-override`）。
- **未注册圆角档**：只允许 design-system 登记档（4 档 + full + sheet）；`rounded-2xl/3xl` 等禁止（`untiered-radius`）。
- **头像**：一律 `shared/Avatar`（尺寸档/形状/占位/渐显/失败兜底），裸 `<img rounded-full>` 头像禁止（`raw-avatar-img`；品牌 logo 除外）。
- **卡片行内交互（强制）**：卡片作者行外层常为 `pointer-events-none`——所有看着可点的东西（尤其「已关注/关注」）必须是真实 `button` + `pointer-events-auto` + `stopPropagation`；**禁止不可点徽章伪装成按钮**（会穿透到整卡覆盖层、点击直接打开详情）。关注态统一 `ui/FollowButton size="chip"`（`aria-pressed` + 「取消关注/关注 + 名字」label + 乐观态），成功不额外 toast（按钮状态已表达），失败才提示；点击不得触发卡片 `onClick`。非交互状态徽章保持纯展示、允许点击穿透（点卡片其他区域打开详情是预期）。新增卡片必须过「行内控件逐一点击」审计：头像/昵称→主页、动作→只切换、评论→详情评论区、封面→详情、关注→取关且不导航。
- **Toast 分级（操作反馈）**：成功 toast 只用于「结果不在当前视口或无可见状态」的动作——复制链接、保存后离开、删除后跳转、后台/管理操作、提交申请等；状态已由控件即时表达的 toggle（关注/点赞/收藏/主题/设置开关/全部已读等）成功不弹 toast，失败一律提示；失败/网络/权限错误必须可见。禁止与操作无关的自动弹窗或提示。
- **详情页（瞬间详情）**：顶部用 `DetailHeader`（`sticky top-0`、`scrollThreshold=160`，滚动后收成居中胶囊岛并常驻）；**不渲染 `PageHeader`/横栏**（不渲染 PageHeader 是正确的；不采用非吸顶写法）。图片是内容卡首屏画廊 hero：整幅出血、`w-full h-auto object-contain` 按自身比例，**高图由页面滚动承载，不用 `max-h` 压缩**，禁止固定高度 `h-cover-height-*` + `object-cover` 裁切；ambient matte 仅作加载失败兜底，不作常规填满手段。评论输入器全端 `docked`（常驻贴底，`SplitPageLayout` footer：桌面 `sticky bottom-0` 且与内容卡同宽、内部对齐内容轴；移动端 `fixed` + footerHeight 补内容内距；横向 padding + 顶分割线 + 毛玻璃实底），输入槽 `rounded-md`（16px）、发送钮 `size-10`（40px）、图标 16；移动端不叠加第二条底部动作条。**评论区楼中楼「方案 B」**：回复块无灰底/无描边/无卡片内距并与主评论文字列同轴，主评论头像底中心到首条回复头像左缘的 1.25px/opacity-35 静态导引线（装饰，`aria-hidden`+`pointer-events-none`，随主评论行高自适应），作者用 `Badge size="author"`。依据见 `docs/ui-components.md`「详情页契约」与「评论楼中楼（方案 B）」。
- 卡片/面板**内嵌**次级动作钮用 `flat` 去投影（投影语义归容器）。
- 完整表格与示例见 `docs/ui-components.md`「按钮语言两派契约」。

**组件级档位约定**（走既有 token 刻度，不新增档位；两端口径经源码逐项核对）：

| 约定 | 值 | 两端口径 |
|---|---|---|
| 页面级返回键 | 42px + `hit-slop`（`ActionIconButton` 承载；标准页隐藏、详情页显示） | 两端一致：鸿蒙 `DesignConstants.LAYOUT.BACK_BUTTON_SIZE = 42` |
| 分区标题 | 14px semibold（`text-md` 档）；`eyebrow` 仅限微型分组标（11px uppercase + tracking） | 14px = 既有 `text-md` ↔ 鸿蒙 `FONT.SIZE.MD=14` |
| 开关 Toggle | 50×28 轨道 + 22 滑块 + 边距 3px 对称（on 左 25 / off 左 3；`compact` 48×28 → on 23 / off 3） | 鸿蒙 `SystemToggle` 同值（50/28/22/3）；Android 用 M3 `Switch`（几何平台差异）；Figma 117 屏 20 开关已对齐（C70）；由 `toggle-thumb-geometry` 锁定 |
| 状态药丸 Badge status | 20 高 + 11px Medium + 横 10 + 胶囊 + 水平垂直居中（`h-5 px-2.5 text-xs` + `font-medium rounded-full leading-none`） | 鸿蒙 MyReportsPage / MySharesPage（Row 20 + XS 11 + MD2 10 + FULL）；Android `BadgeSize.STATUS`（20/10/11）；Figma 39 状态药丸（管理后台-举报 33 + 我的举报 3 + 我的分享 3）；`sm`（20/10/8）/ `md`（24/11/10）/ `author` 档不改（C71）；由 `badge-status-geometry` 锁定 |
| 未读数字徽章 UnreadBadge | 20 高 / min-w 20 / 横 8 / 10px Semibold 600 / 胶囊 / leading-none / tabular-nums / 99+ 截断（`h-5 min-w-5 px-2 text-xxs font-semibold`） | 鸿蒙 `SystemBadge`（Dock/侧栏：min 20 + 横 8 + 10fp 600）与 `MessagePage` 会话行 10fp；Android `UnreadBadge`（20/min 20/横 8/10sp 600/tnum）；Figma 79 未读数字徽章（20 高 / 10px 600，固定宽 23.5 登记差异）；由 `unread-badge-geometry` 锁定（C73） |
| 分段控制器 SegmentedTabs | 轨道 34 高 + 选中块填满轨道高 + 选项间距 4（`gap-1`）+ ✓ 14×14（`size-3.5`，绝对定位 right-3 登记差异）+ 文字与 ✓ 间距 4 | Figma 规范页 + 7 屏（220/310/320/384 轨）；Android `Arrangement.spacedBy(Spacing.xs)` + `Dimens.icon2xs`；鸿蒙 `SPACING.XS` 选项右距 + segmented Row `SPACING.XS` + `ICON_SIZE_2XS`；字号 sm11/md12 vs 端上 12 登记差异（C74）；由 `segmented-tab-geometry` 锁定 |
| 筛选 tab 计数胶囊（TabBar text） | 24×16（min-w 24 / h 16）/ 横 8 / 10px Regular 400 / 行高 16 / 胶囊 / accent 实底 / 与标签间距 4（`inline-flex h-4 min-w-6 items-center justify-center rounded-full bg-accent-default px-2 text-[10px] leading-4 font-normal text-text-on-accent`） | Figma 通知中心 6 个 BadgeBg（23.5×16 / 10px 400 / 内距 8 / gap 4）；Android `NotifyScreen` 16/min 24/横 8/10sp Normal/行高 16；鸿蒙 `TabsPillGroup` text 16/min 24/横 8/10fp Regular/行高 16 + Row gap 4；由 `tab-count-badge-geometry` 锁定（C75） |
| 页头/导航图标按钮未读徽标（ActionIconButton） | 20 高 / min-w 20 / 横 8 / 10px Semibold 600 / 胶囊 / 99+ 截断（`UnreadBadge`）+ 右上角外扩 4（`absolute -right-1 -top-1 z-1`） | Figma 页头 39 个铃铛徽标（23.5×20 / 10px 600 / 外扩 4）；Android `HeaderIconButton` 复用 `UnreadBadge` + `offset(4,-4)`、`HomeScreen` 传 `badgeCount`；鸿蒙 `HomePage` 复用 `SystemBadge` + `.offset({ x: 4, y: -4 })`；由 `action-icon-badge-anchor` 锁定（C76） |
| 头像在线状态点 OnlineDot | 固定三档 sm 8 / md 10 / lg 12（`sizeMap`），贴头像右下角；身份卡 lg 12 + 内缩 4（`bottom-1 right-1`） | Figma 117 屏 25 个头像角标在线点仅 10 / 12 两档（`status-online` 实心、无描边、不压字）；鸿蒙 `ONLINE_DOT_SM/MD/LG` + `onlineDotInset`（旧 `avatarSize*0.28` 自适应已删，C77）；Android 未渲染在线点（平台差异）；由 `online-dot-scale` 锁定（C77） |
| bare 空态源图标 | 24px（Web `class="size-6 text-text-secondary opacity-50"`）；非 bare 圆形容器默认 64（`NeedsAuth` 64 容器为登记例外） | 图标规格两端一致：鸿蒙 `EmptyState` 用 `ICON_SIZE_MD=24` + `textSecondary` + `OPACITY.MUTED=0.5` / `EMPTY_ICON_SIZE=64`；Web 由 `empty-state-icon-size` + `empty-state-icon-tone` 锁定（仅图标规格，标题/间距各端实现不同） |
| 横屏壳一级导航 | 固定 5 slot：首页 / 附近 / 发布(FAB) / 消息 / 我的 | Web 壳契约（鸿蒙端布局独立，不套用） |
| admin 表格移动端列裁剪 | 低优先级列 `max-sm:hidden`（600px = platform 移动/平板阈值），只留主体/关键状态/操作三类列；共享常量 `admin/shared/table.ts` 的 `TH_SECONDARY`/`TD_SECONDARY` | Web admin 专属模式（鸿蒙 admin 为卡片页） |

- **移动端底部阻断带（强制）**：`MobilePortrait` 内容层末尾有固定 `[data-mobile-bottom-band]`（高 `max(12px, env(safe-area-inset-bottom, 12px))`，透明、吞点击），页面滚动内容末尾净空 = 该高度；无 Dock 页面不要写 24–48 的额外 `pb-*`；吸底栏（聊天/评论输入条）保持 `z-sticky` 在带之上。

**图标尺寸（强制）**：最小可见档 **14**（size-3.5）——行内元信息、卡片元信息、关注 chip、输入框清除钮统一 14；**禁止再用 size-2.5(10)/size-2(8) 承载语义**，压图/状态角标与分段选中勾允许 12（size-3，特例）。页头返回 iconSize={20}（36 视觉圆 + hit-slop 48）、页头图标动作 iconSize={24}（ActionIconButton 默认推导已改为 size>=36 → 24 / size>=32 → 18 / 其余 16，不要用小值覆盖）。自查：grep -rn 'size-2.5' frontend/src --include=*.svelte 只剩角标/装饰点；36px 返回钮均显式 iconSize={20}。

**图标线宽四档**（Lucide strokeWidth；新增图标按档选，禁止引入第五档）：1.5 大尺寸/装饰性图标（size-5+，如 MomentCard 占位 MapPin 20）；1.75 标准 UI 图标（size-4/5 列表行、导航，全站默认）；2 小尺寸强调（size-3.5/4 状态类，如 Toast 状态图标）；2.5-3 极小可见性特例（size-3 选中态 Check，如 MenuPanel 选中勾）。跨端：harmonyapp 用系统符号（`sys.symbol.*`，线宽由 HarmonyOS 设计定，无 strokeWidth 参数），两端无法字面统一线宽，以「同尺寸视觉重量相当」为准。

**触控热区（强制）**：任何可点元素的**视觉高度 < 44px 时必须带 `hit-slop`**（或 `hit-slop-y`/`hit-slop-y-44`/`hit-slop-44`）。`.hit-slop` 用 `::before` 外扩 6px，实测换算：36×36 顶栏图标按钮 → 48×48 ✅；34×34 消息行更多操作 → 46×46 ✅；32（Button `h-8`）→ 44×44 ✅ 刚好达标；40（`py-1.5` 文本按钮）→ 52 ✅；28（筛选 chip）→ 40 ✗ 可接受（chip 为次级筛选、行长 ≥44，且带横向间距）；输入框清空钮 32 → 44 ✅（SearchInput/Input 统一）。**27px TabBar 胶囊**用 `hit-slop-y-44`（纵向 ±8.5 → 44）；`hit-slop-44` 按视觉高度 +26px 计算，15px 文本按钮需同时给 `min-h-[18px]` 才到 44。审计方法：`set viewport 390 844` → `open <路由>` → `eval` 遍历 `button, a[href], [role=button]` 收集 `getBoundingClientRect()` 与上表核对。

## 卡片交互契约（信息流卡/网格卡统一）

1. **层叠：卡片必须自成堆叠上下文**。所有图片内容卡根节点必须同时具备：`card-hover isolate group relative overflow-hidden`。原因：行内操作经根上 `[&_button…]:z-20` 抬升；若根无 `isolate`，这些 `z-20` 会在页面堆叠上下文里与页内 sticky header 的 `--cst-z-sticky(20)` 平级，DOM 更晚的卡片胜出 → 卡片 UI 压住标题栏；`isolate` 后卡片内 `z-20` 只在卡内生效，sticky header 稳定压住整卡。验收：移动端首页滚动到卡片作者行与吸顶 tab 重叠，`document.elementsFromPoint` 首位必须是吸顶条而非卡片按钮。同类陷阱：`ProfileMomentTile` / `ProfileGroupTile` 这类「卡片 + 卡片外 z-20 菜单」的包装层也要 `isolate`。
2. **按压：唯一入口 `use:cardPress`**。按压态只由 `.card-hover[data-pressed="true"] { transform: scale(var(--cst-card-tap-scale)) }` 表达（`data-pressed` 由 `use:cardPress` 驱动）；`lib/motion.ts` 的 `cardPress`：卡本体/覆盖按钮按下 → `data-pressed`；行内 `button:not([data-cover])/a/input…` 按下不缩放整卡。禁止组件内手写 pointerdown/pointerleave + 内联 transform（会产生两套缩放量感）。
3. **操作行：唯一原语 `ImageCardActions`**。信息流大卡（HomeFeedItem）、网格卡（MomentCard）、我的瞬间卡全部使用；不允许在卡片里再手写点赞/评论/收藏/分享按钮。状态语义（全站唯一）：点赞 = 危险红填充（压图态白描边）；收藏 = accent 填充；评论/分享 = 中性；**不能只靠色相**（填充形状 + 颜色双信号）；压图态所有操作内容满亮度反色（禁止叠 opacity）。**零计数一律显示数字 0**，不显示「赞 / 评论」占位文案（与鸿蒙 `MomentFeedCard.formatCount`、Android 首页信息流同口径；首页大卡与网格卡不得分裂）。交互：图标/计数一起 hover 放大（hover-action）、按压缩小、focus-ring、计数 count-pop（仅激活方向）、`aria-label/aria-pressed`、点击 `stopPropagation`。档位：`size="md"`（图标 18 / 间距 24 / 计数 12）；`size="sm"`（图标 16 / 间距 12 / 计数 11，`text-xs`）用于手机 2 列窄卡，四类操作必须全部落在卡内（171px 卡实测量取右侧不越界）。
4. **压图徽章：唯一类 `.media-badge`**。深色遮罩底 + 反色字 + h-5 紧凑档；图标方角标用 `.media-badge--icon`；**禁止 backdrop-filter**；分类/位置/距离/1-N/已关注/身份徽章一律用 `.media-badge`，禁止手写 `bg-surface-overlay-strong` 或 `bg-surface-media-scrim-strong + px + text-xxs` 组合；非压图 fallback 用 `.badge` + 主题色。
5. **作者区与分享**：作者区在有 userId 时可点（头像 hover-action、昵称下划线，stopPropagation → 主页）；无目标渲染纯文本。分享统一 `lib/moment-actions.shareMoment`（系统分享 → 剪贴板 + toast）；点赞/收藏统一 `setMomentLiked/setMomentSaved`（失败 toast + 调用方回滚乐观态）。

## 视觉语言：唯一实现与安静动作

- **安静次级动作唯一形态**：`ui/button variant="soft"`（中性软填 `bg-surface-subtle/60`、无描边、hover 全量）。编辑资料/设置/发消息/私信/拒绝/新会话/全部已读/表格行内动作一律用它；**禁止手写软填胶囊或描边胶囊**。描边只留给可切换筛选 chip（TagPill/TabBar）与功能边界（输入框、主题 swatch）。**同级动作不混用**：主操作 = accent 实底；次级/安静 = soft；危险 = soft danger 底 + danger 文字；同一页/同一组动作不得混用「描边胶囊」和「软填胶囊」。关系 chip（关注/加入）两态同族：未激活 `surface-accent`、已激活 `soft`（已关注/已加入不用 accent 描边）。
- **指标不用灰药丸**：用 `MetricRow variant="strip"`（24px semibold tabular 数字 + 12px 次级标签 + `divide-x divide-border-subtle` 发丝分隔），每屏最多一处强调色（如「在线」绿点）；禁止每个数字套圆角底块、禁止「卡片里的卡片」。
- **分区标题唯一实现** `home/SectionHead`（icon 16 + 标题 14 semibold + count 11（`text-xs`）+ 右侧「查看全部」文字链；rail 变体 11）；页面不得再手写「标题 + 查看全部」行。
- **资料身份卡唯一实现** `profile/IdentityHero`（封面 132/92 + 头像 88/72 压封面 ring-4 + 身份/简介/标签 + MetricRow strip + actions）；页面不得自写身份卡；他人主页动作：未关注=关注 primary/私信 soft，已关注=私信 primary/已关注 soft（禁止第三种描边胶囊）。
- **空态**：页面级用新版 EmptyState（64px 软底图标砖 + 14 semibold 标题 + 12 描述 + `extra` 建议 chips/价值点；非 bare 纵向节奏砖→标题 12 / 标题→描述 4 / 描述→extra 12 / 底部 action 16，C63；bare 保留 gap-3），超大空态开 spotlight；访客态整块用 `auth/NeedsAuthNotice`（3 条 highlights + 主/次 CTA）。
- **失败态**：`data-display/LoadError` 独立实现（C64，对齐 ErrorState）：64px 危险软底砖 `bg-danger-bg` + 32px `TriangleAlert`（`text-text-status-danger-on-soft`，1.5；淡底 on-soft 档）+ 标题「加载失败」12 medium + 12 描述 + `Button secondary sm` 重试（`mt-4 hit-slop`，仅 `onRetry` 时显示）；间距 12/4/16，根保留 `py-20` 与 `shadow-raised-sm`；**禁止静默转空态或回退 EmptyState bare**（由 `load-error-state` 锁定）；平台范围：Android `ErrorState` 无标题（图标 `textDangerOnSoft`）、鸿蒙标题可选（图标 `textStatusDangerOnSoft`）、Web 固定标题；图标色三端统一 on-soft 档。
- **收尾提示**：`data-display/ListEnd`（C65）— 文案「没有更多了」`py-4 text-center text-xs text-text-secondary`（11px / 行高≈14.67 / 次要色 / 上下 16，总高 47）；禁止旧 `py-6`（上下 24）；与 Android `ListEnd`（11/15 + 16）、鸿蒙 `ListEnd.ets`（11/15 + 16）对齐，由 `list-end-spacing` 锁定；只用于分页内容耗尽，不替代空/加载/失败态。
- **页面级加载**：`InlineLoading` 默认档（C67）— `flex-col gap-3 py-20` + `spinner size-6`（24px）+ `text-text-secondary text-xs`（11px）；对齐 Android `LoadingState` / 鸿蒙 `SystemLoadingView` 的 24 环 + 11 文 + gap 12（`py-20` 为 Web 页面级呼吸约定，端上 32 登记为平台差异）；禁止旧 `size-7` / `text-sm`，由 `inline-loading-page` 锁定。
- **分页加载中**：`InlineLoading inline`（C66）— 横向 16px 环 + 11px `text-secondary` 文案 + `gap-2`（8）+ `py-4`（上下 16），总高 48，对齐 Android `InlineLoading` / 鸿蒙 `LoadingMoreIndicator`；仅用于「加载更多… / 加载更早消息…」分页加载，禁止 `py-*` 覆盖；页面级默认（28 环 + `py-20`）与 `compact` 弹层档保留不变，由 `inline-loading-pagination` 锁定。
- **图片卡文字层级**：标题 `text-base sm:text-lg` semibold leading-tight（压图仍白字，禁止降低遮罩对比度）；作者行头像 24–32 + 昵称 14 semibold + 时间 12；动作计数 12 tabular、动作间距 24；卡比例只随断点变一档（移动 3/4、≥600 4/5）。
- **选中态不得只依赖颜色**：`segmented` 选中 = accent 实底 + ✓ icon + `font-semibold`；`pills` 选中 = `font-semibold`；`underline` 选中 = `font-semibold` + 下划线。验收必须附 `filter: grayscale(1)` 灰度截图，选中项仍一眼可辨；新增 Tab/分段控件按此执行。
- **内容轴**：页面不得自设页面级 `max-w-*`，正文/页头/粘底条同轴（规则见 skill `hotspot-frontend-layout`「内容轴」）。
- **页面级容器与分组**：页面级去边框/连续画布、内容软岛、页头与分区硬线清零见 skill `hotspot-frontend-layout`；导航三态 token 与灰度验收口径见 skill `hotspot-frontend-theme`。

## 会话列表摘要口径（跨端唯一）

- 会话行摘要 = 非文本消息按类型占位（`[图片]/[视频]/[语音]/[文件]/[分享]/[系统消息]`）、
  群聊行带发送者前缀「昵称：内容」、无消息时私聊「开始聊天」/ 群聊「群聊已创建」；
  web 走 `lib/chat-preview.ts`（纯函数 + 单测），Android `MessagesScreen.previewText/groupPreview`、
  鸿蒙 `MessagePage.formatLastMessage` 同口径。
- **禁止直接拿 `last_message.content` 当摘要**：非文本消息 content 恒为 null → 会话行摘要整行空白。

## 消息页排版与降噪

- 正文 `text-md`(14) + `leading-card`；时间戳 `text-xs`(11)；群聊发送者名 `text-sm`(12)；输入框 `text-md`(14)、高 44。
- accent 实底气泡内文字用 `text-text-on-accent` 全量，**不得叠 opacity**（0.7 时 3.97:1 不达标）；对方气泡时间戳仍用 secondary（实测 5.36–8.84）。
- 日期分节 = 中性 11px 文本标签（禁止白底胶囊）；`ListEnd` 仅分页耗尽后出现；短会话底对齐（空白留在上方）。
- 会话行三态：选中 = accent 实底 + 长指示条（on-accent）+ semibold；未读 = 淡 tint + 短指示条（accent）+ 数字徽标 + semibold；普通 = 无条 medium。选中行文字 on-accent 全量。
- 圆角统一 `rounded-md`(16)；⋯ 菜单绝对定位不占文档流（否则底对齐最后一条会上移 ~40px）。

## 动效与运行时响应

- **统一入口 `lib/motion.ts`**：`MOTION.enter 120 / contentFade 110 / exit 150 / pop 220`、`prefersReducedMotion()`、`motionDuration()`、`pop` action、`playPageEnter()`、`toastExit`；CSS 用 `cst-page-enter` / `cst-state-pop` / `cst-comment-enter`。禁止手写新 duration/scale 数字。
- **页面进场预算（不减少特效、只去掉空白窗口）**：页面进场只允许客户端导航（`afterNavigate` 且 `nav.type !== 'enter'`）；客户端导航进场 ≤120ms、起点 `opacity ≥0.6` + 位移 ≤2px（禁止 opacity:0 起——点击后先空白再淡入就是「慢一拍」）；骨架→内容 fade ≤110ms；首屏不播（护 LCP）；只包内容层，不动 sticky/滚动/焦点。时长双源：CSS `.page-enter/.content-fade`（`--cst-page-enter-duration` / `--cst-content-fade-duration`）↔ `lib/motion.ts` 的 `MOTION.enter/contentFade`，`motion.test.ts` 源码锁定，改一处必须同步。
- **骨架→内容**只在「实际展示过骨架」时 fade，缓存命中不播；不得逐项 stagger 大列表。**状态 pop** 只在用户激活操作触发（点击 nonce/显式 handler）；初始数据同步/首帧已激活不播，取消不 pop。**toast 退场**用 `out:toastExit`，容器常驻（最后一条可退）；空 aria-live 无内容。
- **导航意图预取**：SvelteKit `data-sveltekit-preload-data` 只覆盖 `<a>`；button + goto 的导航（桌面侧栏/顶栏/位置卡/头像）必须经 `lib/nav-preload.ts`：hover/focus/touchstart 时 `preloadRoute()` + 5s 空闲兜底 `scheduleIdlePreload()`；外壳用 `<svelte:window>`（模板顶层）事件委托。dev 必须配 `vite.config.ts` `server.warmup.clientFiles`（全部路由 + 布局/消息/导航组件；glob 用 `src/routes/*/**` 绕开 `(app)` 括号陷阱），否则首访路由按需编译 58–720ms；只用 preloadCode（本应用无路由 load 数据）。
- **滚动与合成层**：唯一滚动容器 `main` **禁止 `scroll-smooth`**（会把 scrollTop 赋值/无参 scrollTo 动画化 766ms）；平滑只给显式入口（BackToTop 传 `behavior:'smooth'`）。键盘 PageDown 的 ~134ms 是浏览器原生，勿回退。`will-change` 只允许「hover 时会动画、且面积大/会被反复提升」的图层：卡片（`.card-hover`）与卡片配图（`.image-hover-frame__image`）在 fine pointer 下允许常驻 `transform` 层（实测：快速跨卡晃动 GPU 进程 CPU -27%）；批量交互小类（`.hover-btn/.hover-action`）、头像入口、批量小图标一律不加（层数多、收益为零）。
- **验收**：normal/reduced 双路径 computed + 中间态截图；无动画类/事件/定时器残留；QA 截图不得因动效抖动（动画 ≤260ms，动效 QA 建议在 reduced-motion 下取基线）；不得动画首屏 LCP 元素、不得引入 CLS。

## 媒体与图片

- **统一图片管线**：所有 `<img>` 用 `lib/images.ts`：`presetImageUrl/presetSrcSet`（avatar/thumb/card/cover/hero/full）+ 调用方 `sizes`；仅 unsplash 追加 `auto=format&fit=crop&q&w`，其他域名/本地/blob/地图瓦片原样；禁止裸写 `<img src>`。尺寸按**显示尺寸 × 2x/3x** 取档：avatar（显示 32/48→64/96/144）、thumb 200/400、card 400/800、cover 800/1600、hero 1080+、full 1600（ImageViewer 打开即加载）；调用方必须给 `sizes`（移动单列 100vw、桌面对应列宽/固定 px），否则浏览器按 100vw 选档浪费流量；首屏仅可见图 `loading=eager` + `fetchpriority=high`（feed 前 2/详情首图/hero/ImageViewer），其余 `lazy` + `decoding=async`；非 unsplash 不生成 srcset。
- **占位与降级**：网络媒体（头像/封面/缩略图/内容图）加载中必须有意义占位，不得纯灰圆/灰块：头像=首字母/UserRound；封面缩略图=`.media-placeholder`（= cardFallback 渐变底，与鸿蒙 `CardFallbackBackground` 同色值，CI 逐值校验）；加载完成渐显覆盖（0.22s，reduced 直接显示）；失败保留占位或降级图标。**降级面不得与卡面同色**（旧实现纯色 surface-primary → 暗色主题读成破洞）。Avatar 占位层始终渲染（`aria-hidden`），图片 absolute 覆盖；decorative/alt 语义不变；占位文字用 text-primary（accent-bg 上各主题/明暗 ≥4.5，text-secondary 在 inkwash 不达标）。有 Skeleton 的列表用骨架、不叠加占位；占位与图片同尺寸（无 CLS）。
- **整卡图片卡（与 design-system §17 同源）**：图像优先的内容卡图片 `object-cover` 铺满整卡，标题/作者/操作以**底部局部遮罩**（36%，token）压在图上，顶部徽章用 `media-badge` 自带强遮罩、不铺整条顶部遮罩（顶部压图作者行例外：`topScrim` 仅铺 h-14 局部遮罩）；禁止「图片 + 白色信息托盘」两段式（横排 `horizontal` 列表卡为登记例外）。所有内容卡（`MediaCard`/`UserCard`/`AdminModuleCard`）统一卡面契约：圆角 `rounded-lg`(20) + `bg-surface-island` + `shadow-xs` + 1px `ring-border-strong` 轮廓（图片/文字/人物/群组卡一致，浅画布不糊边）；hover 抬升走 `card-hover`（图片微缩放 + 卡片上浮）且保留 ring。遮罩只用 `--cst-surface-card-scrim-top` / `--cst-surface-card-scrim-bottom` / `--cst-surface-card-fallback`（三主题×明暗）；禁止组件内写 rgba/gradient 字面量。压图白字/白图标对比度 **≥4.5:1**（纯白底图最坏情况，字形区像素法实测，方法见 `references/audit-methods.md`）；徽章一律深色强遮罩 + 白字，禁止浅玻璃底 + 白字；点赞/收藏等状态用填充形状 + 白描边，不只色相。位置信息只在右上徽章出现一次；底部元信息只留「时间 · 标签」；多图 → 首图 + 1/N 徽章。无图 fallback（**三端统一**）：`--cst-surface-card-fallback` 135° 三段渐变底 + **主题色文字**（不压白字），轮廓由卡片统一 ring 承担；纯文字瞬间走「文字优先海报」——正文（text-primary）居中排版 + **引号作为卡面水印**（accent 8%，与鸿蒙 `CardFallbackBackground(QUOTE)` 同构；不再叠前景彩色引号），保持 3:4/4:5 卡位，读作文字卡而不是缺图骨架（`MomentCard` / `HomeFeedItem` 同源）。
- **占位动画限时**：图片占位 pulse 用 `.media-placeholder--pulse`（3 × skeleton token ≈4.5s 后静态）；**禁止 `animate-pulse`（infinite）做图片占位**（慢图下批量常驻）；reduced-motion 由全局规则压制。验证口径：加载完成后 `document.getAnimations()` 中 pulse 计数归零（实测 390 首页 7→0）。
- **覆盖层穿透契约（统一规则，新增卡必须遵守）**：图片卡 = 图片 + 覆盖 UI。**非交互覆盖层一律 `pointer-events-none`**（`NearbyImageCard` 的 `data-card-children`/`data-card-footer`、`HomeFeedItem` 的 `data-card-info`、全部徽章角标），点击穿透到整卡 `[data-cover]` 打开卡片；**交互控件必须是真实 `button/a`**，由卡根 `[&_button:not([data-cover])]:pointer-events-auto [&_a]:pointer-events-auto` 统一恢复（配合 z-20 抬升）。两个卡片原语均有单测锁定该契约；不要再逐处排查穿透或给徽章加特殊 click 处理。
- **新图片接入必须同时给**「占位 + 失败降级 + 尺寸档/srcset」（口径见 `docs/ui-components.md`「图片加载」条目；design-system 相关章节：§20.4 加载态、§21.13 第 6 条「媒体占位动画限时」）。

## 骨架屏 / 场景化空态 / 页头图标

- **首屏骨架**：高频列表/信息流一律骨架屏（`data-display/Skeleton*`：`SkeletonList` / `SkeletonFeed`），禁止再用 spinner 占位：与真实内容同栅格/同列数/同卡片外壳，做到「骨架→内容零位移」（首块 y/高度差 ≤2px）。几何与鸿蒙 `Skeleton`/`SkeletonShimmer` 同源（不要单独改一端）：行内上下 12、前导圆 36/40/44/48、文本条 14·55% + 11·35%、条间距 8、圆角 `rounded-sm`(12)；脉冲 `--cst-motion-skeleton`(1500ms)，reduced-motion 下保留骨架形、停止脉冲。语义：外层 `role=status + aria-busy=true + aria-label`（「加载动态中…」等）；占位块 `aria-hidden`、不可聚焦；ListContainer 内自动补 `listitem`。**不得换骨架**：分页加载更多（LoadMoreButton/spinner）、表单/设置/admin 表格/聊天首屏（异构或短促，骨架行高与真实气泡差异会造成滚动跳动）。新增页面接入前先看 `docs/ui-components.md`「骨架屏使用口径」。
- **卡墙骨架必须与内容同构（C79/C80/C81）**：`SkeletonFeed` 的 `namecard` 变体用于名片卡墙（附近的人）：按 `UserCard` 同构排布（顶栏徽章 20 高 → 头像 48 → 昵称 12 高 · 55% 宽 / 副标题 10 高 · 35% 宽 → 底栏标签 + 关注胶囊 32 高），**头像块尺寸必须等于真实卡头像尺寸**（Web 48 / Android `Dimens.avatarMd` 48dp / 鸿蒙 `AVATAR_SIZE.MEDIUM` 48，各端与自身卡片一致）；名片卡墙**禁止**用整卡图片位骨架（`portrait`），否则加载完成整卡跳变；附近群组用 `card` 变体（封面图 + 底部两行，与 `GroupCard` 同构）。
- **场景化空态装饰**（`EmptyState.spotlight`）：只用于**超大空态**（整页/整块内容区：访客引导、我的内容空、搜索无结果）；窄面板/小空态不得开启。几何与鸿蒙 `EmptySpotlight` 同一 spec：光晕 320 + 外环 288 + 内环 168 + 四向星点 4px@(±102, ±102)；颜色只取 `--cst-ambient-*`；无动画；装饰层 `aria-hidden` + `pointer-events:none` + `z-index:-1`（父级 `relative isolate`）。规范全文见 `docs/design-system.md` 第 16.6 节；改几何/颜色必须两端同步。
- **页头动作图标钮**：品牌头（首页 logo + wordmark）用 ghost 变体（透明底裸图标，36px）；默认/浮动 PageHeader（内页）用 surface 变体（浅底圆钮 + hairline，36px）；**`variant="integrated"` 内容内页头用 ghost**（页头无承载面，圆钮会重新变成悬浮控件块）；图片/封面上悬浮的返回/更多用 overlay 变体（平台适配，保留）。36px 视觉 + `hit-slop` = 48px（≥44）；纯图标按钮必须带 `aria-label`。详细口径与鸿蒙映射见 `docs/ui-components.md`「页头动作图标钮口径」。

## 质量门与性能红线

- **每次改 UI 后跑**：`bun run audit:a11y`（axe 0 serious/critical）、`bun run audit:touch`（390 触控无未登记离群）、`bun run audit:ui`（含 browser-qa）；reduced-motion 用 `bun run audit:a11y -- --mobile --reduced`（残留类/长动画即失败）。触控例外只允许走 `scripts/ui-quality-touch-allowlist.json` 稳定 selector + 理由（禁止 nth-child），维护说明见 `docs/frontend-ui-audit.md`；命令依赖 dev 环境 + agent-browser，不进 `check` 链；`--limit` 仅调试。
- **合并前主题矩阵**：`bun run audit:a11y -- --matrix --parallel 2`（约 15–20min，0 serious/critical）；快查 `--only/--limit`；默认 `audit:ui` 仍只扫 vibrant light。三主题×明暗关键页必测；状态色/徽章对比口径与命令见 `references/quality-gates.md`（单点权威）。
- **a11y 结构基线**：整卡可点必须用「覆盖按钮 + 行内动作 auto-lift」，卡片根不得持 button/aria-label（nested-interactive）；`role=list` 子节点补 `role=listitem`；listitem 不挂 aria-label；`dl` 只包 dt/dd；无 role 的 div 不挂 aria-label；每页有 `main`；可滚动非键盘可达容器加 `tabindex=0` + `role=region` + `aria-label`；装饰图 `alt=""` + `aria-hidden`。新的可点结构先跑 axe 再加。键盘验收：Tab 全站可达、skip link 首 Tab 可见、去描边不得丢焦点环、父容器 overflow 不得裁切、亮/暗都测（键盘截图 + computed outline）。
- **性能红线（违反即回退）**：全屏/大面积无限动画默认禁止——氛围画布基础类不带 animation，只有 `.ambient-backdrop--motion`（`<AmbientBackdrop motion />`，仅空态/稀疏页）才播放；新增无限动画必须先给 idle GPU 实测。`will-change` 不得挂在批量交互类上（`.hover-btn/.hover-action` 禁止；首页 48 个实例 = 48 个常驻层）；允许且仅允许 `.card-hover` 与 `.image-hover-frame__image` 在 fine pointer 下常驻 `transform` 层（实测，见下条）。`backdrop-filter` 只给少量大面积 glass（右栏玻璃卡/吸顶胶囊），禁止给批量小角标。源码契约守卫 `src/styles/__tests__/perf-contract.test.ts`（改 CSS 后必须过）。氛围颗粒抖动层同样受其约束：静态、无动画、**禁止 `mix-blend-mode`**（隔离层内会退化成整页提亮）。CLS 应 <0.1（图片显式尺寸/懒加载/骨架零位移）；性能基线：关键页 LCP/CLS 采样（本地 dev 环境仅作相对参考）。
- **hover 只走合成器属性（实测）**：整卡面积元素上的 `background-color` / `box-shadow` 过渡会让整卡逐帧重绘——快速跨卡晃动时 GPU/CPU 飙升的头号原因。整卡命中面（`[data-cover]`，卡片/列表行覆盖按钮）的 hover 底色必须由伪元素 `opacity` 承载（`[data-cover]::before`，颜色 token 与 160ms 时长不变，视觉等价）；卡片 hover 的抬升/图片缩放用 `card-hover` 的合成器插值。实测（DPR2、首页 12 卡、拟真晃动 6s×3）：GPU 进程 CPU 0.141–0.146 → 0.101–0.109 cores（**-27%**），renderer 持平，hover 视觉增量像素级一致（178.6k px 中差异 3.3k px / 1.8% 为亚像素抗锯齿）。新增整卡/大面积 hover 组件必须按此口径自检（command: `bun run test -- perf-contract`）。**图片内容卡（`.card-hover`）例外**：卡片已有上浮 + 配图缩放双重反馈，不再叠整卡 hover 底色（`.card-hover [data-cover]:hover::before { opacity: 0 }`）；列表行保留底色作为唯一反馈。
- 完整命令、主题矩阵与 reduced-motion 验收明细、GPU/性能实测基线与定位方法见 `references/quality-gates.md`；压图对比度像素实测、原语绕过判据与审计脚本假阳性规律见 `references/audit-methods.md`。

## 反模式与陷阱

- **替换元素绝对定位必须显式 w/h 拉满**：`<img>` 等替换元素 `position:absolute` + `inset-0`（含 `inset-y-0`/`inset-x-0`）**拉不开**——CSS2 §10.3.7：abs 定位替换元素 `width/height:auto` 时按固有尺寸渲染，left/right 锚定不参与拉伸；`object-cover` 因此无从裁剪。表现为小图按原尺寸在卡片内露底、大图按固有比例错裁，且大图恰好溢出时被 `overflow-hidden` 裁得「看起来正常」，同页面只有小图露馅，极难肉眼归因（装饰 div 是非替换元素，inset 全拉锚有效——同一原语里 div 正常、img 露底更迷惑）。**规则**：图片优先卡片原语里，abs 定位的 img 一律显式 `h-full w-full`（横排局部列如 `h-full w-2/5`），不靠 inset 拉伸；inset 全拉锚仅用于非替换装饰层。验证：jsdom 不做布局，svelte-check 与既有单测无感——类串断言拦回归（`components/data-display/__tests__/MediaCard.test.ts`「图片盒显式 w/h 拉满」用例），最终以浏览器实测 `img.getBoundingClientRect()` 对比卡片 rect 为准（正确时应≈99%w/99%h）。
- **`hit-slop` 不能用在绝对定位元素上**：它自带 `position: relative`，而 `styles/theme/utilities.css` 在 `tailwindcss` 之后导入、同 `@layer utilities` 同权重下后者胜 → 会把 `absolute` 压成 `relative`。地图图钉（`MapPinMarker`，`absolute` + `translate(-50%,-100%)` 地理投影）加 `.hit-slop` 后实测 17 个 marker 只剩 12 个仍落在覆盖层内、坐标整体错位（投影失效）。此类元素改用**只补伪元素、不碰 position** 的等价写法：`.marker-hit::before { content: ''; position: absolute; inset: -6px; }`（见 `MapPinMarker.svelte`）。
- **压图文字对比度不可用自动指标**：`getComputedStyle` 取色拿到的是父级不透明度叠加值而非图片像素，对压在图片上的文字**不可信**（自动指标不计入 AA 结论）。要判定必须像素级实测，且测量区取「字形区」而非元素矩形（用元素矩形含 padding 会把最差比压到 1.0–4.0 造成假阴性）；压图徽标一律用深色遮罩（`bg-surface-media-scrim-strong` = 0.55 黑，白字在纯白底上仍有 ~4.9:1），不要浅玻璃底 + 白字（`glass-badge` 0.18 白是结构性不达标）。完整方法见 `references/audit-methods.md`。
- **不要拿鸿蒙的原语标准套前端**：前端与鸿蒙的原语纪律**不同**——鸿蒙强制 SystemButton 原语；前端允许原生 `<button>` + token 类（Svelte/Tailwind 惯例），约束落在**交互反馈类**（第 7 条）。据此对全仓原生 `<button>` 审计结论为无缺口（数量与取数命令见 `references/audit-methods.md`）。合规基线（命中任一即合规）：反馈工具类（`hover-btn`/`hover-bg`/`hover:bg-*`/`tap-*`/`scale-btn`/`focus-ring`/`focus-visible:ring-*`）、`link-btn` 工具类、共享常量 `ROW_BTN / ROW_BTN_DANGER`（`routes/(app)/admin/shared/table.ts`）、`ListItem` 组件。审计脚本的假阳性规律与判据详见 `references/audit-methods.md`。

## references

- `references/quality-gates.md`：质量门命令、主题矩阵与 reduced-motion 验收、性能实测基线（GPU 定位与 A/B 方法）、页面进场/预取细则。
- `references/audit-methods.md`：压图文字对比度像素实测法、前端按钮「原语绕过」审计判据、审计脚本假阳性规律。
