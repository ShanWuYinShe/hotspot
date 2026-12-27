# HotSpot 设计系统

> **现行权威**：本文件是三端（Web / HarmonyOS / Android）设计 token 数值的唯一权威文档，与
> `frontend/scripts/check-cross-platform-*.mjs`（CI 强制执行）共同保证三端一致。
> 改色、改字号、改间距、改圆角、改阴影、改动效时，两端必须同步，漂移由
> `bun run check:theme` 在 CI 拦截。强制的同步流程与组件规则见两端 `AGENTS.md`
> （根 `AGENTS.md` / `frontend/AGENTS.md` / `harmonyapp/AGENTS.md`）。

> 单一事实源（Single Source of Truth）。本文件整理 Svelte Web 前端的 `--cst-*` token 体系
> 与鸿蒙 `DesignConstants` / `ThemeConstants` 的逐项映射，覆盖**桌面端 / 平板端 / 移动端**三档设备形态。
>
> **token 落点**（前端，均在 `frontend/src/styles/theme/`）：
> `semantic.css`（语义别名与派生公式）、`shared.css`（z-index / shape / 边框宽度 / 动效 / 缓动 / 模糊 /
> 弹层高度 / 聊天宽度 / 页面 gutter / 大屏缩放）、`layout.css`（布局壳尺寸）、
> `themes/*.css`（三主题 × 明暗的色板与情境覆写）、`utilities.css`（入场时长等类内 token）、
> `theme-registry.css`（Tailwind v4 `@theme inline` 注册）。
> 鸿蒙侧统一走 `DesignConstants`（尺寸/动效/形状/间距/token）与 `ThemeConstants`（主题色/阴影/氛围色板）。

---

## 1. 设计原则

1. **好看**：效果克制、有节奏，不堆叠效果。
2. **交互状态一眼可辨**：hover / focus / active / disabled 四态差异长在元素本体上。
3. **风格统一**：复用既有原语，禁止每页自造交互样式。
4. **风格走 token**：所有风格类变化（颜色、阴影、圆角、字号、字距、行高、透明度、
   边框粗细、动效时长）必须落在 token 体系；页面只消费语义 token，禁止内联硬编码。
5. **少档位 + 强制收敛**：1–2px 近邻档位一律归并；「不够用就归到最近档位」是默认动作。
6. **页面不空荡**：内容稀疏/空态页必须有视觉纵深，禁止大面积纯白空屏；用主题化「氛围画布」
   背景层兜底（见第 16 节），不靠堆卡片或占位文案凑密度。

---

## 2. 断点与设备形态

两端统一采用「三档设备形态 + 一处内容双栏阈值」：

| 语义 | 前端（`platform.svelte.ts`） | 鸿蒙（`core/responsive/Breakpoint.ets`） | 值 |
|---|---|---|---|
| 移动端（手机） | `platform === 'mobile'` | `!isTablet` | `< 600` |
| 平板端 | `platform === 'tablet'` | `isTablet` 且 `!isDesktopForm` | `600 – 1023` |
| 桌面端 | `isDesktop` | `isDesktopForm` | `≥ 1024`（两端一致） |
| 内容双栏（master-detail） | `isWideTablet` | `isWideForm` | `≥ 960` |

- **宽度来源**：鸿蒙 `EntryAbility` 把窗口宽 vp 写入 `AppStorage.currentWidthVp`，`Breakpoint` 语义函数按宽度精确判定（阈值 600/960/1024，以 web 为基准）；无宽度来源时回退命名断点（xl/xxl 视为桌面）。
- **chrome 归桌面**：两端 ≥1024 切桌面顶栏 + 侧边栏；其余走 Phone/TabletLayout（**移动端和平板端的导航栏永远在底部**，禁止在左侧出现 side rail 侧边栏）。
- **内容双栏归 isWide**：≥960 内容可双栏；960–1023 仍是「平板悬浮 Dock + 内容可双栏」，不是桌面侧边栏。
- 鸿蒙 `Breakpoint.ets` 底层 6 档（xs/sm/md/lg/xl/xxl，阈值 320/600/840/1200/1600vp）只服务 ArkUI 栅格；业务一律用语义派生量（宽度判定优先）。
- 前端 Tailwind 断点在 `tailwind.css` 覆写为：`sm` 600 / `md` 960 / `lg` 1024 / `xl` 1280 / `2xl` 1536，与 `platform.svelte.ts` 的语义阈值咬合（**不是 Tailwind 默认 640/768/1024/1280/1536**）。

---

## 3. 颜色系统

三层架构：**primitive**（`--cst-palette-*`）→ **semantic**（`--cst-*`）→ **registry**（Tailwind `@theme`）。

主题族（vibrant / forest / inkwash）双端可选集一致：前端三套齐全；鸿蒙 `default_clean` = forest 清野、`inkwash` = 水墨， vibrant 为默认。每主题族 × 明暗模式。

### 3.1 原始色板（primitive `--cst-palette-*`）

| Token | Vibrant 亮 | Vibrant 暗 | Forest 亮 | Forest 暗 | Inkwash 亮 | Inkwash 暗 |
|---|---|---|---|---|---|---|
| `page-bg` | `#EFF3F9` | `#0B0E14` | `#F6F7F3` | `#161A16` | `#F5F2EA` | `#181A1C` |
| `bg` | `#FFFFFF` | `#121622` | `#F6F7F3` | `#161A16` | `#FBF9F3` | `#212426` |
| `chat-bg` | `#EDF3FC` | `#0E121B` | `#F2F3F2` | `#0E100E` | `#F1EDE3` | `#1D2022` |
| `text` | `#16233A` | `#F1F5F9` | `#152219` | `#E8F1E9` | `#2B2A26` | `#EAE6DA` |
| `text-muted` | `#47586F` | `#A3B1C4` | `#354B3D` | `#B7CDBD` | `#5D594F` | `#B7B3A8` |
| `accent-primary` | `#2B5EB2` | `#5B9CF6` | `#39714F` | `#52B878` | `#A63A2E` | `#E8967F` |
| `on-accent` | `#FFFFFF` | `#0B0E14` | `#FFFFFF` | `#0C1911` | `#FFFFFF` | `#1F1512` |
| `online` | `#0D6A62` | `#34D399` | `#39714F` | `#52B878` | `#3F7256` | `#8FBAA2` |
| `hot`（危险） | `#C81E4E` | `#F87171` | `#A04B37` | `#DE8C6F` | `#9E2140` | `#E6A0AE` |
| `warning` | `#9C4708` | `#FBBF24` | `#7E602B` | `#C4A75A` | `#7F6422` | `#D6A54E` |
| `map-user` | `#2B5EB2` | `#5B9CF6` | `#39714F` | `#52B878` | `#A63A2E` | `#E8967F` |
| `map-group` | `#0B7653` | `#34D399` | `#4A703F` | `#88B85A` | `#4A7048` | `#7FA88B` |
| `map-moment` | `#C2470B` | `#FB923C` | `#8A6426` | `#C4A75A` | `#8A6426` | `#C89B5A` |

> 三主题各 37 项 `--cst-palette-*`（每项在 light/dark 各一处定义）；上表为主色板，其余为派生/情境原料：`border` / `border-pressed` /
> `accent-soft` / `accent-soft-border` / `hover` / `active-hover` / `glow` / `shadow-light` / `shadow-dark` /
> `shadow-card` / `shadow-btn` / `overlay-strong` / `opacity-*` 等，真值与完整清单见 `themes/*.css`。
> 三主题变量集合由 `check-theme-parity.mjs` 强制一致（light/dark 各自比对）。

> `workspace-bg` 整层底色不存在（与 `page-bg` 两档整层灰并存会造成断裂）：桌面舞台不用白浮卡包住侧栏/主面板，
> 整窗为一张连续画布，侧栏、主内容、顶栏均无外框、无硬分隔线，层级只由内容单元卡片与留白表达
> （见 §17 与 theme skill「连续画布契约」）。

> 派生档位（`-bg` 淡底 / `-border` 淡边框 / `-glow` 光晕）由 `color-mix(in srgb, 主色 12~14%, transparent)`
> 统一生成，禁止组件/数据层再写 `color-mix`。

### 3.2 语义层与情境 token（`semantic.css`）

语义 token 是组件唯一消费面：跨主题/明暗同名，值随主题解析。别名映射集中定义在
`semantic.css`，主题相关覆写在 `themes/*.css`（见 §3.4）。

**基础语义**

| 语义 token | 指向 / 公式 | 用途 |
|---|---|---|
| `--cst-text-primary` / `-secondary` | `palette-text` / `palette-text-muted` | 正文 / 辅助文字 |
| `--cst-text-on-accent` | `palette-on-accent` | accent 实底上的文字 |
| `--cst-surface-primary` / `-page` / `-chat` | `palette-bg` / `page-bg` / `chat-bg` | 卡片面 / 画布 / 聊天画布 |
| `--cst-surface-subtle` / `-raised` / `-panel` | 主题层：primary 混 8% text-primary（弱化嵌入面） / primary / primary | 分段底轨、置顶行等低一档填充 / 浮起控件 / 面板 |
| `--cst-surface-island` | light `color-mix(surface-primary 86%, transparent)`（forest 92% + text-primary 8%）；dark 94% primary + 6% text-primary（vibrant 显式 `#181E2B`） | 内容岛表面（§19） |
| `--cst-surface-overlay` / `-overlay-strong` | 主题层（遮罩色随主题/明暗覆写） / `palette-overlay-strong` | 遮罩 / 强遮罩 |
| `--cst-surface-scrim` / `-media-scrim-card` / `-media-scrim-strong` | 主题层（见 §3.4） | 弹层底遮罩 / 图片卡底部渐隐 / 强压暗 |
| `--cst-content-inverse` / `-muted` / `-secondary` | 主题层（白系） | 压图/深底上的反色文字三档 |
| `--cst-content-secondary` | `text-secondary` | 次级内容 |
| `--cst-text-on-status` / `--cst-content-on-marker` | 主题层（深色） | 状态/标记实底上的文字 |
| `--cst-accent-default` / `-soft` / `-border` | `accent-primary` / `accent-soft` / `accent-soft-border` | 品牌 / 淡底 / 淡描边 |
| `--cst-accent-soft-bg` / `-border-soft` | accent 12% / 30% `color-mix(... transparent)` | accent 淡底 / 淡边框 |
| `--cst-glow-accent` / `-danger` | `palette-glow` / `rgba(0,0,0,.12)` | 微阴影光晕原料 |
| `--cst-border-default` / `-strong` / `-subtle` / `-inverse` | `border` / `border-pressed` / `border-default` / 主题层 | 常规 / 强 / 弱分隔 / 反色描边 |
| `--cst-interactive-hover` / `-active` / `-hover-fill` / `-active-fill` | `palette-hover` / `active-hover`（fill 与其同源） | 悬停/按压实底 |
| `--cst-surface-hover` | accent 7% 混 primary | accent 系悬停面 |
| `--cst-hover-lift` / `-image-zoom` | `2px` / `1.045` | 卡片悬停抬升 / 图片放大 |
| `--cst-status-online` / `-danger` / `-warning` | `online` / `hot` / `warning` | 状态色 |
| `--cst-status-*-bg` / `-border` | 14% / 28% `color-mix(... transparent)` | 状态淡底 / 淡边框 |
| `--cst-text-accent-on-soft` / `-status-*-on-soft` | 80% 语义色 + 20% text-primary | 淡软底上的同色系文字（对比度 ≥4.5；accent on-soft 另校验 surface-subtle/panel 合成底） |
| `--cst-marker-user/group/moment` | `map-*` | 地图标记主色 |
| `--cst-marker-*-bg` / `-border` / `-glow` | 14% / 30% / 50% `color-mix(... transparent)` | 标记淡底 / 边框 / 光晕 |
| `--cst-elevation-shadow-light` / `-dark` | `palette-shadow-light` / `-shadow-dark` | 投影原料 |
| `--cst-elevation-card` / `-button` | `palette-shadow-card` / `-shadow-btn` | 卡片 / 按钮投影（鸿蒙侧镜像字段） |

**输入族（field surface，唯一输入表面语言）**

| token | 值 | 用途 |
|---|---|---|
| `--cst-field-bg` / `-bg-disabled` | surface-primary / surface-subtle | 常态 / 禁用底 |
| `--cst-field-border` / `-border-hover` / `-border-focus` | border-default / border-strong / accent-default | 边界三态 |
| `--cst-field-ring` / `-ring-danger` | accent 22% / danger 24% `color-mix(... transparent)` | 焦点 / 错误柔光环 |

**导航、交互与浮层（组件情境）**

| token | 值 / 来源 | 用途 |
|---|---|---|
| `--cst-navigation-content` / `-content-active` / `-active-indicator` | text-secondary / accent-default / accent-default | 桌面侧栏文字 / 选中 / 指示条 |
| `--cst-surface-navigation-hover` / `-active` / `-active-hover` | text-primary 12% / accent 26% / accent 34% 混 surface-page | 侧栏三态底（灰度可分） |
| `--cst-surface-toggle-off` / `-thumb` | 主题层（灰 22% / panel） | 开关轨道关态 / 滑块 |
| `--cst-elevation-toggle-on` / `-off` / `-thumb` | 主题层 | 开关 inset 与滑块投影 |
| `--cst-surface-card-menu` / `--cst-border-card-menu` | surface-primary / border-subtle | 卡片菜单表面 / 描边 |
| `--cst-elevation-menu` / `-modal` / `-sheet` / `-side-sheet` / `-control-thumb` / `-fab` / `-nav` / `-rail-hover` / `-profile-avatar` | 主题层（见 §8） | 各浮层/控件级投影（Tailwind `shadow-menu` 等注册） |
| `--cst-surface-nav-glass` / `-border-nav-glass` | panel 90% / accent 18% | 顶栏玻璃与描边 |
| `--cst-surface-map-control` | 主题层 | 地图控件面 |
| `--cst-card-tap-scale` | 1（主题覆写 0.94 / 0.97） | 卡片按压缩放 |
| `--cst-surface-cover-scrim` / `-gallery-scrim` / `-gallery-label` / `-cover-placeholder` / `-card-fallback` / `-card-scrim-top` / `-card-scrim-bottom` | 主题层（渐变 / 占位） | 封面、画廊、整卡图片卡的遮罩与占位 |

> 新增语义 token 的完整同步链：`themes/*.css` 三主题 × 明暗补齐 → `semantic.css` 别名/公式 →
> `theme-registry.css` 注册 Tailwind 类 → `check-theme-parity` / `check-cross-platform-colors` 通过。
> Tailwind 未注册的 utility 会静默失效，注册层不能漏。

### 3.3 鸿蒙侧颜色消费

- 画布：`palette.pageBackground` / `palette.surfaceBackground`（对齐前端
  `--cst-surface-page` / `--cst-surface-primary`）
- **画布契约（克制画廊 / 连续画布）**：应用内只允许一个整层底色 =
  画布 `pageBackground`（对齐前端 `--cst-surface-page`）；外壳各层（手机壳 / 桌面舞台 /
  顶栏 / 页面整底 / header bar 变体）只许用画布色连续铺底。**页面级容器不用卡片外框**：
  桌面壳的侧栏/主面板、手机/平板顶栏与页头都不得出现包裹整页的描边、圆角、白底或硬分隔线
  （会形成屏幕边缘的「框线」观感；详情页 DetailHeader 外层恒为 `bg-transparent`，禁止附加通栏底色或毛玻璃白带，交互胶囊悬浮于画布之上，与瞬间/群组详情一致）。层级只由**内容单元软岛**
  （`surfaceIsland` 表面 + 轻投影 + 圆角 20，**无 1px 描边**，如设置分组卡、通知列表岛、rail 卡片）
  与留白表达；内容单元格本身不属于「页面框」，可保留。软岛语言见 §19；分组小标用
  `textSecondary` eyebrow（`SettingsGroupLabel`）。
- 表面：`palette.surfaceSubtle` / `palette.surfaceElevated` / `palette.chatBackground`
- 文字：`palette.textPrimary` / `palette.textSecondary` / `palette.textTertiary`
- 品牌：`palette.accentBackground`（forest `#39714F`，与前端
  `--cst-palette-accent-primary`（`--cst-accent-default`）一致）
- 语义：`palette.success` / `palette.warning` / `palette.error` / `palette.info`
- 地图标记：`palette.mapUser / mapGroup / mapMoment`（随主题/明暗变）；状态淡底：
  `palette.dangerSoft / warningSoft`（对齐前端 `--cst-status-danger/warning-bg` 12~14%
  预混档位；success/info 淡底用 `getSoftStatusBackground('success' | 'info')` 派生）
- 主题解析：`AppThemeManager.getPaletteById(resolvedThemeId)` → `@StorageProp(KEY_RESOLVED_THEME_ID)`
- 明暗三档：`DarkModePreference`（`auto` 跟随系统 / `light` 手动浅色 / `dark` 手动深色，
  缺省 `auto`，与 `ThemeMode` 主题族正交，持久化键 `dark_mode_preference`，单通道经
  `AppThemeManager.setDarkModePreference` 读写）；`auto` 时解析看系统 `isDarkMode`，
  `manual` 时直接取偏好（`onSystemColorModeChange` 仅 `auto` 时改变结果）；
  `setColorMode` 对应关系：`dark`→`COLOR_MODE_DARK` / `light`→`COLOR_MODE_LIGHT` /
  `auto`→`COLOR_MODE_NOT_SET`（`EntryAbility` 三处 + 设置页切换处统一按此三选一，
  `settings_dark_forced=true` 的存量偏好按 `dark` 读取）
- 不存在主题族的存量偏好一律映射 vibrant 对应明暗

### 3.4 主题层（`themes/*.css`，三主题 × 明暗）

主题层是主题相关 token 的唯一真值：每主题 `light` 与 `dark` 两组变量，集合必须完全一致
（`check-theme-parity.mjs` 以 vibrant 为锚逐主题比对；缺变量会静默回落到其他主题/模式，造成跨主题漂移）。

| 分组 | 代表 token | 用途 |
|---|---|---|
| 色板原料 | `--cst-palette-*`（37 项：主色 / border / hover / opacity / shadow / overlay / chat / glow） | 一切语义 token 的输入 |
| 画布与表面 | `--cst-surface-primary` / `-page` / `-chat` / `-island` / `-subtle` / `-panel` / `-raised` / `-overlay` / `-overlay-strong` | 层级与遮罩 |
| 压图与反色 | `--cst-content-inverse`（三档） / `--cst-content-on-marker` / `--cst-text-on-status` / `--cst-surface-media-scrim-*` / `--cst-surface-cover-*` / `--cst-surface-card-scrim-*` / `--cst-surface-card-fallback` / `--cst-surface-gallery-*` | 图片上的文字、徽章与占位 |
| 交互与导航 | `--cst-surface-navigation-*` / `--cst-surface-hover` / `--cst-surface-toggle-*` / `--cst-surface-card-menu` / `--cst-border-card-menu` / `--cst-card-tap-scale` / `--cst-hover-lift` / `--cst-hover-image-zoom` | 交互态 |
| 投影与玻璃 | `--cst-elevation-*`（menu / modal / sheet / side-sheet / control-thumb / fab / nav / rail-hover / profile-avatar / toggle-*） / `--cst-surface-nav-glass` / `--cst-border-nav-glass` | 层级与毛玻璃 |
| 氛围画布 | `--cst-ambient-*`（glow1/2、sky、line、dot、sun、ink1–3、emblem、horizon、vignette） | §16 装饰层 |
| 状态与标记 | `--cst-status-*-bg` / `-border` / `--cst-marker-*-bg` / `-border` / `-glow` / `--cst-accent-soft-bg` / `--cst-accent-border-soft` | 淡底、边框、光晕 |

> 改主题色只改 `themes/*.css` 与 `ThemeConstants` 两端同源值，不要改 `semantic.css` 的派生公式。
> 覆盖范围：`ColorConfig` 中参与跨端映射的字段（14 组 palette 映射 + 合成色规则）由 `check-cross-platform-colors.mjs` 逐值校验，
> 其余装饰字段（glow / tabBar 等）与 `ThemeShadows` 为手工镜像；
> `AmbientColorConfig`（氛围画布 12 字段，预合成 `#AARRGGBB`）由 `check-cross-platform-ambient.mjs` 逐值校验。

---

## 4. 字体系统

### 4.1 字号刻度（`--text-*` ↔ `FONT.SIZE`）

| 档 | 前端（px @16 基准） | 鸿蒙 `FONT.SIZE` | 用途 |
|---|---|---|---|
| xxs | `10`（`--text-xxs` 0.625rem） | `XS2` | 极小 uppercase 标签（eyebrow、分组标） |
| xs | `11`（`--text-xs` 0.6875rem） | `XS` | 辅助文字（副标题、计数、时间戳） |
| sm | `12`（`--text-sm` 0.75rem） | `SM` | 正文 |
| md | `14`（`--text-md` 0.875rem） | `MD` | 强调正文（昵称、按钮主标） |
| lg | `18`（Tailwind 默认 `text-lg`） | `LG_PLUS` | 小标题 |
| xl | `20`（Tailwind 默认） | `XL` | 标题 |
| 2xl | `24`（Tailwind 默认） | `XXL` | 大标题 |
| 3xl | `30`（Tailwind 默认） | `XXXL` | 强调大数字 / 节标题 |
| 4xl | `36`（Tailwind 默认，前端最大 text 档） | `HERO` | 错误码 / 超大数字 |

> 前端只覆写 xxs/xs/sm/md 四档（`theme-registry.css` @theme），lg 及以上沿用 Tailwind 默认（18/20/24/30/36）。
> **鸿蒙平台适配例外**：`FONT.SIZE.LG = 16` 为 HarmonyOS 标准正文尺寸（web 端正文 12/14 偏小），
> 是唯一多出的档位，两端有意不同，属已登记豁免，不属于漂移；前端无 16px 档，9px `XS_MINUS` 档不存在（最小档 10px）。
> 近邻档（13/15/22/28/32/48/56 等）一律归并到上表档位，禁止引入。
>
> **大屏缩放**：前端字号 token 用 rem 表达（0.625/0.6875/0.75/0.875rem），16px 基准下等价上表 px；
> ≥1920 视口随根字号等比放大（见 §23），鸿蒙端保持设备独立字号。`check-cross-platform-scale.mjs`
> 按 16px 基准把 rem 折算回 px 后与 `FONT.SIZE` 逐档比对（含 lg+ Tailwind 默认档与行高）。

### 4.2 字重 / 行高 / 字距

- 字重：`FONT.WEIGHT.{REGULAR, MEDIUM, SEMIBOLD, BOLD}`（400/500/600/700）。
- **行高（三档口径，按场景选）**：
  - **各字号默认行高（最常用）：`textLineHeight(fontSize)`**，对齐前端 Tailwind 各档
    `text-*` 自带行高。**凡是单行/普通文本，必须显式调用它**——ArkUI Text 不设
    `lineHeight` 时行盒 ≈ 字号 × 1.17，而前端是 1.33~1.56，不设会系统性矮约 15%：

    | 字号 | 行高 | 来源比例 |
    |---|---|---|
    | 10（XS2） | 15 | 1.5（项目新增档走 base 1.5） |
    | 11（XS） | 15 | 16/12 = 1.3333 |
    | 12（SM） | 17 | 20/14 = 1.4286 |
    | 14（MD） | 21 | 1.5 |
    | 16（LG） | 25 | 28/18 ≈ 1.5556 |
    | 18（LG_PLUS） | 28 | 28/18 ≈ 1.5556 |
    | 20（XL） | 28 | 28/20 = 1.4 |
    | 24（XXL） | 32 | 32/24 = 1.3333 |
    | 30（XXXL） | 36 | 36/30 = 1.2 |

    该映射由 `check-cross-platform-scale.mjs` 逐档断言，CI 漂移即拦截。

  - 比例制 `FONT.LINE_RATIO.{DEFAULT 1.5, CHAT 1.43, CARD 1.7, COPY 1.75}` + `lineHeightFor(fontSize, ratio)`，
    对齐前端 `theme-registry.css` 的 `--leading-*` 标尺（`chat=1.43 / card=1.7`）。
    **多行长文正文用它**（覆盖默认行高）：

    | 语义 | 比例 | 适用 |
    |---|---|---|
    | `DEFAULT` | 1.5 | 基线（对齐前端 base.css 元素级 1.5） |
    | `CHAT` | 1.43 | 聊天气泡正文（前端 `--leading-chat`，14→20） |
    | `CARD` | 1.7 | 卡片正文（前端 `--leading-card`） |
    | `COPY` | 1.75 | 长文正文、简介、公告、动态正文（前端 `--leading-copy`） |

  - 绝对档 `FONT.LINE_HEIGHT.{XS 18, SM 20, MD 22, LG 24, XL 26}` 只用于**单行紧凑**场景。
    ⚠️ 绝对档与字号是解耦的：把 `LINE_HEIGHT.SM`(20) 用在 `SIZE.LG`(16) 上比值只有 1.25。
    误用会让比值散落 1.57~1.83；多行长文一律走上表比例制。
- 字距：`FONT.LETTER_SPACING.{EYEBROW 1.4, LABEL 1.2, FIELD 1.28, ICON_LABEL 0.6, TITLE -0.12}`
  （对齐前端 `--tracking-{eyebrow 0.14em, label 0.12em, field 0.08em, title -0.01em}` 刻度，鸿蒙按 10px 基准折算）。
- 前端行高/字距注册：`--tracking-*`（上四档）、`--leading-{card 1.7, copy 1.75}`；其余行高走 Tailwind 默认
  （`leading-none` 1 / `leading-snug` 1.375 / `leading-relaxed` 1.625 等）。禁止 `tracking-[…]` / `leading-[…]` arbitrary 类。

---

## 5. 间距（`SPACING`）

4px 网格 + 微步，**不强制收敛**（间距的 2px 差异是布局设计的一部分）：

`HALF 2` / `THREE 3` / `XS 4` / `SM2 6` / `SM 8` / `MD2 10` / `MD 12` / `MD3 14` / `LG 16` / `LG_PLUS 18` / `LG2 20` / `XL 24` / `XXL 32`

禁止组件内 `padding({left:16})` 这类裸数——用 `SPACING.LG`。1vp 级微距（top:1 等）与 0 值允许保留（对齐前端间距不强制收敛原则）。

前端对应：间距用 Tailwind 默认 4px 阶梯（`p-1`/`p-2`/`gap-3` 等）；页面级另有 `--cst-page-gutter`（§5.1）
与布局 token（`--cst-workspace-*`/`--cst-context-rail-*`/`--cst-cover-height-*` 等，见 §12），
并通过 `@theme` 注册 `spacing-cover-height{,-sm,-lg}`/`spacing-page-gutter` 类。

### 5.1 页面级横向 gutter（唯一来源，强制）

**横向留白只能由 `PageShellContainer` 提供**，页面内不得再为自己的正文写
`left`/`right` padding：

| 断点 | 鸿蒙 `PAGE_SHELL` gutter | 前端 `--cst-page-gutter` |
|---|---|---|
| 手机（< 600） | `GUTTER_MOBILE` = 16 | 1rem |
| 平板（600 – 1279） | `GUTTER_TABLET` = 24 | 1.5rem |
| 桌面（≥ 1280） | `GUTTER_DESKTOP` = 28 | 1.75rem |

> 两端同一阈值：鸿蒙 `PageShellContainer` 读 `AppStorage.currentWidthVp` 精确解析（无宽度时回退命名断点），
> 与 web 的 600 / 1280 断点一致；改阈值必须两端同步。

- **禁止**「容器 gutter + 页面自加 padding」双重留白——会叠成 36~40，与只用容器
  gutter 的页面差 16~20vp，各页正文左边缘不在同一条竖线上，滑动时边界跳动。
- **禁止**用 `noHorizontalPadding: true` 关掉容器留白再另写一套值。
- **通栏元素（封面图等）说明**：前端用 `-mx-[var(--cst-page-gutter)]` 抵消 gutter，
  但 **ArkUI 不能照搬**——子元素 `width('100%')` 是相对**父内容盒**解析的，负 margin 只会
  位移不会加宽（实测：群详情封面加左右各 −20vp 后仍是 x=70..1186 / 屏宽 1256）。
  当前约定：封面/hero 一律与下方内容同宽（收束式 hero），不做通栏；确需通栏须把该页整页改为
  `noHorizontalPadding: true` + 各区块自加 gutter（已登记例外），或改用 `calc` 宽度。
- `SystemPageHeader` 只带纵向节奏、**不带横向 padding**（自加 20 与
  容器 gutter 叠加会让页头标题比正文多缩进一截）。唯一例外：页头贴窗口左右两缘的页面
  （根未走 `PageShellContainer`）由组件运行时按「页头宽 ≈ 窗口宽」判定后自带同档页边距，页面不传参。

### 5.2 页面纵向节奏（强制）

| 语义 | 值 | 用途 |
|---|---|---|
| `PAGE_SHELL.PAGE_TOP_GAP` | 16 | 页头与首个分区 |
| `PAGE_SHELL.SECTION_GAP` | 24 | 相邻分区之间（用**底距**，含首块） |
| `PAGE_SHELL.SECTION_INNER_GAP` | 12 | 分区标题与其内容 |

- 分区之间必须**明显大于**「分区标题→其内容」（24 : 12 = 2:1），标题才在视觉上归属
  下方内容；否则标题飘在两块之间，整页读不出分组。
- 分区间距统一用**底距**且**每个分区都要有**（含首个分区）：用「上距」或漏给首块加
  底距时，标题上方间距会随各卡片自身 padding 变化，同类标题间距不一致。

---

## 6. 圆角（`--radius-*` / `RADIUS` + `SHAPE`）

| 档 | 值 | 用途 |
|---|---|---|
| sm | `12` | 小控件、卡片角标、pill |
| md | `16` | 按钮、输入框、中等卡片 |
| lg | `20` | 面板、列表容器、大卡片 |
| xl | `24` | 封面、hero 区、feature 卡 |
| full | `999` | 圆/胶囊 |
| sheet | `28` | 底部弹层专用大圆角 |

前端实现：`--radius-{sm,md,lg,xl,full}` 映射 `--cst-shape-{sm,md,lg,xl,full}`（shared.css），`--radius-sheet` = 1.75rem；`rounded-*` 类由 `@theme` 注册，禁止 arbitrary 圆角。

语义形状（`SHAPE`）：`CARD 20 / HERO_CARD 24 / COMPACT_CARD 16 / PREVIEW_CARD 20 / LIST_ITEM 20 / ICON_TILE 12 / INPUT 16 / BUTTON FULL / CHIP FULL / TAB_BAR 24 / SHEET_TOP_RADIUS 28`，按前端语义用法对齐（hero/feature 24、主按钮胶囊 FULL、弹层顶部 28）。近邻档 8/18/22 不存在，禁止引入。**输入族两派**：搜索输入 = 胶囊（前端 `rounded-full`，鸿蒙 `SearchInput` 用 `SHAPE.BUTTON`）；表单输入保持 `INPUT 16`（鸿蒙 `SystemInput` 不变）。

---

## 7. 边框宽度（`--cst-border-width-*` / `BORDER_WIDTH`）

前端：`--cst-border-width-{hairline 1px, regular 1.5px, strong 2px, heavy 3px}`（shared.css），`@theme` 注册 `border-width-*`——`border` 默认 = hairline、`border-2` = strong。
鸿蒙：`BORDER_WIDTH.{SUBPIXEL 0.5, HAIRLINE 1, REGULAR 1.5, STRONG 2, HEAVY 3}`。
禁止 `.border({ width: 1 })` / `border-[1.5px]` 这类裸数，一律走 token。

---

## 8. 阴影与层级

### 8.1 层级（z-index，`shared.css`）

| token | 值 | 用途 |
|---|---|---|
| `--cst-z-dropdown` | 10 | 下拉 / 菜单 |
| `--cst-z-sticky` | 20 | 页内 sticky 头 / 筛选条（滚动内容之上、浮层之下） |
| `--cst-z-chrome` | 30 | 桌面顶栏 / 侧栏（页内 sticky 之上、遮罩之下） |
| `--cst-z-overlay` | 40 | 遮罩 |
| `--cst-z-modal` | 50 | 模态 |
| `--cst-z-toast` | 60 | Toast |

### 8.2 投影（前端 token）

原料：`--cst-elevation-shadow-light` / `-dark`（来自 `palette-shadow-*`）；组件级投影值由 `themes/*.css` 预定义。

| 刻度 | token | 值 / 用途 |
|---|---|---|
| raised | `--shadow-raised-sm` / `-md` / `-lg` | 0/1/3 · 0/2/8 · 0/6/16：控件/按钮 → 卡片 → 大卡片/封面 |
| inset | `--shadow-inset-sm` / `-md` | 双向凹陷：输入聚焦、选中态 |
| glow（accent） | `--shadow-glow-sm` / `-md` / `-lg` | 中性投影 + `--cst-glow-accent`，accent 实底控件 hover/按压 |
| glow（danger） | `--shadow-danger-glow-sm` / `-md` | 危险操作 hover 抬档 |
| toggle | `--shadow-toggle-on` / `-off` / `-thumb` | 开关 inset 与滑块 |
| overlay | `--shadow-menu` / `-modal` / `-sheet` / `-side-sheet` / `-control-thumb` | 浮层统一投影（菜单/Toast/模态/上下 sheet/侧滑面板） |

- `@theme` 把上表注册为 `shadow-*` 类；组件禁止 `shadow-[var(--cst-elevation-*)]` arbitrary 写法。
- 组件级：`--cst-elevation-{fab, nav, rail-hover, profile-avatar, modal, sheet, side-sheet, menu, control-thumb}`，值在 `themes/*.css`。
- 悬停/按压缩放另走 `--cst-hover-lift`（2px）与 `--cst-hover-image-zoom`（1.045）。

### 8.3 鸿蒙投影契约（`SHADOW` / `ThemeShadowRegistry`）

扁平设计默认 `SHADOW.*` 全零；需要投影时用主题注册表
`AppThemeManager.getPaletteById(...).{surfaceShadow, elevatedShadow, controlShadow, tabBarShadow}`
（真值在 `ThemeConstants` 的 ThemeShadowRegistry），禁止组件内 `.shadow({ radius: N, ... })` 手写。

**全端统一中性 raised 投影语言**：主按钮/主图标钮/加入·关注·发布等 accent 实底控件静态用
`surfaceShadow`、hover/按压抬档 `elevatedShadow`，禁止 `accentShadow` 彩色光晕
（`accentShadow` 字段已随 glow 体系删除，对齐前端 ui/button
`shadow-raised-sm hover:shadow-raised-md` 契约）。

### 8.4 跨端投影契约速查

| 场景 | 静态 | hover/按压 |
|---|---|---|
| 主按钮（SystemButton primary/danger） | `surfaceShadow` | `elevatedShadow` |
| 次级按钮（SystemButton secondary） | `surfaceShadow`（对齐 Web `shadow-raised-sm`） | —（hover 描边加深） |
| accent 实底图标钮（SurfaceIconButton primary） | `surfaceShadow` | `elevatedShadow` |
| 未加入群组/未关注/发布等可点 accent 控件 | `surfaceShadow` | `elevatedShadow` |
| FAB | `elevatedShadow`（对齐前端 `--cst-elevation-fab` 中性投影） | — |
| 内容岛/统计卡/徽章/**列表分组容器**（ListGroup / SettingsSectionCard） | `surfaceShadow`（软岛用 `shadow-xs`） | — |
| 列表行（分组内的行） | **无投影**（层级由分组容器 + 发丝分隔线承担） | — |
| 选中胶囊（TabsPillGroup） | `controlShadow`（hover 增量走底色） | — |
| 输入框静态 | 字段表面色（surface-primary）+ 1px border-default，无投影（纸面主题一致） | hover：边框升 border-strong |
| 输入框聚焦 | accent 2px 单层边界（1px 边界 + 1px 同色内缘，无外层柔光环） | — |
| 菜单/浮层（NotificationCenter、sheet 内浮钮） | `controlShadow` | — |
| 静态内容卡（登录卡/表单区块/提示 banner/空态卡/骨架卡） | `surfaceShadow` | — |

> **次级按钮投影取舍（C47）**：Web `button.svelte` secondary 带 `shadow-raised-sm`，鸿蒙按同一 raised 语言取 `surfaceShadow`（hover 仅描边加深不抬档）；Figma 组件库全部按钮 effects 为空（primary/secondary/danger 均无投影）、Android SystemButton 整族无投影，属两端既有实现差异，C47 不改动。
> **档位纪律**：`elevatedShadow`（radius 24~44 / offsetY 8~12）**只允许**
> 出现在 FAB、hover/按压抬档、以及桌面外壳（DesktopLayout 侧栏/主面板）三类场景。
> 「白卡/hero 卡/列表行/统计卡」的静态投影一律 `surfaceShadow`——取 `elevatedShadow`
> 会让所有页面内容都像悬浮卡片。

---

## 9. 模糊（`--cst-blur-*`）

`--cst-blur-sm 8px`（轻徽章/浮层）/ `--cst-blur-md 16px`（sticky header/overlay）/ `--cst-blur-lg 24px`（底部导航/tablet dock）；三档强制收敛，值在 `shared.css`（可按主题覆写），禁止组件内联手写 blur 半径。

鸿蒙映射系统 `BlurStyle` 枚举（平台原生，非数值 token）：`BlurStyle.Thin` ↔ sm、
`BlurStyle.Regular` ↔ md、`BlurStyle.Thick` ↔ lg（当前 SDK 的 BlurStyle 枚举无
`Medium` 档，强档一律用 `Thick`）。

---

## 10. 动效与交互反馈

### 10.1 时长与曲线（禁用裸 `duration: N` / 裸 curve）

**前端 token（`shared.css` 定义，`@theme` 注册）**

| token | 值 | 用途 |
|---|---|---|
| `--cst-motion-instant` | 100ms | 即时状态切换 |
| `--cst-motion-rapid` | 150ms | 快速反馈 / 退场 |
| `--cst-motion-snappy` | 180ms | 紧凑过渡 |
| `--cst-motion-standard` | 220ms | 状态 pop / 默认过渡 |
| `--cst-motion-relaxed` | 260ms | 宽松面板过渡 |
| `--cst-motion-spring` | 300ms | 弹性位移 |
| `--cst-motion-slow` | 400ms | 大面板 / 弹层 |
| `--cst-motion-gentle` | 500ms | 缓慢强调 |
| `--cst-motion-spinner` | 700ms | 加载旋转 |
| `--cst-motion-pulse` | 2400ms | 占位 / 关注脉冲 |
| `--cst-motion-reduced` | 1400ms | reduced-motion 降级周期 |
| `--cst-motion-skeleton` | 1500ms | 骨架屏 shimmer 循环（仅骨架屏；对齐鸿蒙 `DURATION_SLOW 1500`） |
| `--cst-motion-ambient` / `-ambient-slow` | 24000ms / 36000ms | 氛围画布超长循环（仅装饰层） |
| `--cst-ease-standard` | `cubic-bezier(.22,1,.36,1)` | 标准曲线（`ease-standard`） |
| `--cst-ease-bounce` | `cubic-bezier(.34,1.56,.64,1)` | 弹簧 overshoot（`ease-bounce`） |

- 页面进场/内容淡入：`utilities.css` 的 `--cst-page-enter-duration` 120ms、`--cst-content-fade-duration` 110ms；
  JS 侧 `lib/motion.ts` 的 `MOTION.{enter 120, contentFade 110, exit 150, pop 220}` 与之同源，改一处必须同步。
- `@theme` 注册：`--transition-duration-{instant,rapid,snappy,standard,relaxed,spring,slow,gentle}`、`--animate-fade-in`。

**鸿蒙 `ANIMATION`**：`DURATION_FAST 150` / `DURATION_SHORT 200` / `DURATION_MEDIUM 300` /
`DURATION_CONTENT_SWITCH 400` / `DURATION_SHEET 320`（底部弹层统一）/ `DURATION_SLOW 1500`（脉冲/shimmer）/
`DURATION_STAGGER_DELAY 150`；曲线 `CURVE_EASE_IN_OUT` / `CURVE_EASE_OUT` / `CURVE_FAST_OUT_SLOW_IN` / `CURVE_SMOOTH`。
骨架屏脉冲两端同源（`--cst-motion-skeleton: 1500ms` ↔ `DURATION_SLOW 1500`），勿单独改一端。
Toast/震动等行为时长保留字面量并注释（非视觉 token 范畴）。

### 10.2 交互反馈（`INTERACTION`，禁用裸 `scale(...)` / 裸 curve）

按压强度用 `SCALE_PRESSED_*`（对齐前端 `tap-*`/`hover-btn` 契约，数值为 HarmonyOS 平台适配档）：

- 主按钮按压 0.95 ↔ 前端 `hover-btn` tap 0.94；行内图标 0.90 ↔ `scale-btn` tap 0.94
- 卡片 0.97 ↔ `tap-97`；瀑布流卡 0.96 ↔ `tap-96`（前端按页微调档同理）
- 输入行 0.98 ↔ `tap-98`；胶囊/筛选 0.94 ↔ `tap-94`
- hover 抬升用 `HOVER_ELEVATION`（ArkUI elevation，对应前端 fine-pointer hover 缩放），
  弹簧动效用 `SPRING_RESPONSE_*` / `SPRING_DAMPING_*`（对应前端 `--cst-ease-bounce`）

---

## 11. 透明度

前端 `--cst-opacity-*`（`semantic.css` 映射 `--cst-palette-opacity-*`，`@theme` 生成 `opacity-*` 类）：

| token | 默认值 | 用途 |
|---|---|---|
| `--cst-opacity-none` | 0 | 完全透明 |
| `--cst-opacity-faint` | 0.30 | 极弱提示 |
| `--cst-opacity-subtle` | 0.40 | 弱化元素 |
| `--cst-opacity-muted` | 0.50 | 次要文字 / 图标 |
| `--cst-opacity-dim` | 0.60 | 弱化控件 |
| `--cst-opacity-soft` | 0.70 | 软提示 |
| `--cst-opacity-emphasis` | 0.80 | 强调 / 次级 |
| `--cst-opacity-tap` | 0.84 | 按压反馈 |
| `--cst-opacity-hover` | 0.90 | 悬停反馈 |
| `--cst-opacity-full` | 1 | 不透明 |
| `--cst-opacity-active` | 0.13 | 选中叠加（mix 档） |
| `--cst-opacity-glow` | 按主题 / 明暗覆写 | 光晕与主题强调档（见 `themes/*.css`） |
| `--cst-opacity-watermark` | 0.08 | 可选装饰水印透明度（`MediaCard` watermark 槽位；内容卡不使用） |

- 组件只消费 `opacity-*` 语义类，禁止内联 opacity 字面量（AGENTS.md UI 原则 #4）。
- 鸿蒙 `OPACITY`：`DISABLED 0.38` / `PRESSED 0.72` / `LOADING 0.58` / `SUBTLE 0.85` / `MUTED 0.5` / `EMPHASIZED 0.8`；
  FADED 0.4 档不存在。

---

## 12. 组件与布局尺寸（禁止裸 `width(N)` / `height(N)`）

### 12.1 前端布局与尺寸 token（`layout.css` / `shared.css` / `@theme`）

| 分组 | token | 值 | 用途 |
|---|---|---|---|
| 内容栏 | `--cst-content-breath` | `clamp(80rem, 60vw, 100rem)` | 呼吸式页面（首页/发现） |
| | `--cst-content-feed` | `clamp(64rem, 52vw, 80rem)` | 信息流 |
| | `--cst-content-detail` | `clamp(58rem, 50vw, 70rem)` | 详情页 |
| | `--cst-content-form` | `clamp(56rem, 42vw, 64rem)` | 表单页 |
| | `--cst-content-form-narrow` | `clamp(48rem, 36vw, 56rem)` | 窄表单 |
| | `--cst-page-content-max` | 100% | `ContentColumn` 默认流式宽度 |
| 工作区 / 侧栏 | `--cst-workspace-gap` | `clamp(0.875rem, 1.5vw, 1.25rem)` | 桌面工作区间距 |
| | `--cst-workspace-inset` | `0.75rem` | 浮动卡片工作区距舞台内缩 |
| | `--cst-context-rail-width` | `clamp(18rem, 20vw, 21rem)` | 右 rail 宽 |
| | `--cst-context-rail-gap` | `clamp(1rem, 1.75vw, 1.5rem)` | 主区与 rail 间距 |
| | `--cst-context-rail-inset` | `1rem` | rail 内边距 |
| | `--cst-desktop-sidebar-width` / `-collapsed` | `14rem` / `4.5rem`（224 / 72px） | 桌面侧栏展开 / 折叠 |
| | `--cst-desktop-header-height` | `3.25rem`（52px） | 桌面顶栏高 |
| | `--cst-tablet-dock-max` | `22.5rem`（360px） | 悬浮 Dock 面板宽度上限（手机竖屏 / 手机横屏 / 平板三形态共用；**由内容决定**，360 = 内距 6×2 + 槽位 73×4 + FAB 块 56，见 §20.63） |
| 移动壳 | `--cst-mobile-rail-width` / `-item` | `4rem` / `3.25rem`（64 / 52px） | 横屏左侧 rail |
| | `--cst-bottom-nav-pad-top` / `-bottom` | `0.5rem` / `2.125rem`（8 / 34px） | 竖屏底栏留白下限（与 safe-area 取大；宽平板 Dock 下限 20px 独立档） |
| 封面 | `--cst-cover-height-sm` | `clamp(7.5rem, 18vw, 10rem)` | 编辑资料小封面 |
| | `--cst-cover-height` | `clamp(13.75rem, 28vw, 21.25rem)` | 群 / 个人封面 |
| | `--cst-cover-height-lg` | `clamp(13.75rem, 38vw, 23.75rem)` | 动态详情大封面 |
| 弹层 | `--cst-sheet-height` / `-max-height` | `78vh` / `700px` | center 模态弹层 |
| | `--cst-sheet-height-lg` / `-xl` / `-2xl` | `85%` / `90%` / `92%` | 底部 sheet 三档 |
| 聊天 | `--cst-chat-bubble-max-width` | `min(75%, 40rem)` | 气泡最大宽度（窄屏占比 75%，宽屏封顶 640px） |
| 大屏 | `--cst-ui-scale` | 1（JS 同步） | 数值型内联尺寸缩放（§23） |
| 注册类 | `--spacing-page-gutter` / `--spacing-cover-height{,-sm,-lg}` | 同上 | `@theme` 生成对应 spacing 类，消除 arbitrary 写法 |

> 布局 token 统一 rem 表达；≥1920 视口随根字号等比放大（§23）。页面正文宽度用 `ContentColumn` 档位，
> 禁止页面自设 `max-w-*`（例外见 §21.13）。

### 12.2 鸿蒙尺寸常量（`DesignConstants`）

- 头像 `AVATAR_SIZE.{XXS 22, XS 32, SMALL 40, SMALL_PLUS 44, MEDIUM 48, PROFILE 68, LARGE 80, XLARGE 96}`；
  按钮 `BUTTON_HEIGHT_SM 32` / `BUTTON_HEIGHT 42` / `BUTTON_HEIGHT_LG 48` / `ACTION_BUTTON_HEIGHT 28` /
  `ACTION_BUTTON_HEIGHT_MD 40` / `ACTION_BUTTON_HEIGHT_LG 34` / `SHEET_ACTION_HEIGHT 44` /
  `FILTER_CHIP_HEIGHT 30` / `LOGOUT_BUTTON_HEIGHT 50`
- 输入框 `INPUT_HEIGHT 43`（通用表单）/ `SEARCH_INPUT_HEIGHT 39`（搜索框）。输入族
  两端同口径：搜索框 = 胶囊 + 39px（前端 py-2(8) + text-md 行高 21 + border 2 = 39），
  图标 16、字号 14、图标与文字间距 `gap-2.5`(10)、横向内距 14（前端 `px-3.5` / Android `Spacing.md3` / 鸿蒙 `SPACING.MD3` 三端代码一致）；表单输入 = 16 圆角 + 43px（前端 px-3 py-2.5（横向内距 12，对齐 Android/鸿蒙 `Spacing.md`/`SPACING.MD` 与 Figma Input 左内距 12）+ 行高 21 + border 2 = 43，与 `INPUT_HEIGHT` 同值；Web `density="compact"` 39px 档保留 `px-3.5 py-2` 为 Web 专有紧凑档）；多行输入纵向内距 6（`Spacing.sm2`/`SPACING.SM2`）
- 图标 `ICON_SIZE_2XS 14` / `ICON_SIZE_XS 16` / `ICON_SIZE_SM 20` / `ICON_SIZE_SM_PLUS 22` /
  `ICON_SIZE_MD 24` / `ICON_SIZE_LG 32` / `ICON_SIZE_EMPTY 48`（与 `FONT.SIZE` 解耦的独立
  ICON 刻度，图标尺寸一律走此档，不用字号 token）/ `STATUS_ICON_SIZE 28` /
  `LOADING_ICON_SIZE 20` / `LOADING_GLYPH_SIZE 24` / `BRAND_ICON_SIZE 38`；
  画布侧由设计稿门禁 **C18 `icon-size-off-scale`** 按同一刻度校验（Dock 图标 25、既有 12 微档、40 水印图标登记为已知例外），
  **C19 `icon-frame-solid-fill`** 校验纯矢量图标框不得残留 SOLID 底填充（水印/半透明图标应透明底 + 节点 opacity），
  **C20 `bg-covers-earlier-text`** 校验容器底不得排在内容之后盖住文字（z-index 须沿子树继承），
  **C21 `opacity-off-scale`** 校验节点 opacity 落在 `--cst-opacity-*` / watermark 透明度刻度上，
  **C22 `header-title-occluded`** 校验顶部页头标题不被后序实底形状盖住，
  **C23 `duplicate-avatar-frame`** 校验同一坐标不得残留重复的头像帧，
  **C24 `text-contrast-low`** 校验不透明文字压不透明 SOLID 实底的 WCAG AA 对比度（≥24px 或 ≥18px 粗体 3:1，其余 4.5:1；tint 软底/图片/渐变承托跳过），
  **C25 `cjk-font-missing`** 校验含中文文本字族必须为 Noto Sans SC（Inter 缺中文字形），
  **C26 `text-overflows-backplate`** 校验字形墨迹不得超出紧邻下方圆角承托形状（r≥4、非全屏）>2px（溢出应约束宽度并截断），
  **C27 `empty-card-visible`** 校验屏内完全可见的圆角 SOLID 卡片（r≥12、140..500×120..420）不得无文字/图片内容（空卡片应补内容或删除并同步计数），
  **C28 `section-heading-occluded`** 校验字号 14..20 分节标题不得被后序圆角卡片从行内覆盖 >20%（纵向排布错位），
  **C29 `text-flush-screen-edge`** 校验长正文（len≥12、≥12px、宽≥200）不得 x≤1 贴画板左缘（移动端正文应有 16px 内距），
  **C30 `qa-copy-leak`**（`audit-copy-leak.js`）校验设计稿不得残留测试账号/测试群名/复测/夜巡草稿/重复字符等 QA 文案，
  **C31 `orphan-avatar-row`**（`audit-orphan-avatar.js`）校验列表行不得残留只有头像首字、右侧无行文字的孤立头像（删行须同步重排，避免空白行），
  **C32 `clipped-text-sliver`**（`audit-clip-sliver.js`）校验文本不得被裁剪祖先裁到只剩 ≤8px 细缝（可见面积 <20%）形成屏边残片（溢出节点应删除或完整展示），
  **C33 `blank-input-avatar`**（`audit-blank-input-avatar.js`）校验输入栏左侧头像不得为空白中性灰占位圆（应有用户头像图片或首字覆盖），
  **C34 `text-ink-overlap`**（`audit-text-overlap.js`）校验同一屏内不同文本的字形墨迹不得互相重叠（交集面积 ≥较小墨迹盒 15% 且文本不同），
  **C35 `text-ink-touch`**（`audit-text-touch.js`）校验同行不同文本的字形墨迹不得紧贴（垂直重叠 ≥50% 且 ≥4px、水平间隙 0..3px，如表格相邻列粘连），
  **C36 `badge-covers-text`**（`audit-badge-covers-text.js`）校验小型角标胶囊底（宽 20..110 / 高 10..28）不得覆盖相邻文字墨迹（交集 ≥文字墨迹 8% 且文字中心在胶囊外），
  **C37 `content-under-dock`**（`audit-dock-overflow.js`）校验透明吸底输入栏（仅上边框、无填充、宽 ≥0.55W）上方的滚动内容不得越界穿越栏顶边（文字墨迹不被栏内宽控件完整包含、实心圆角气泡底边越过栏顶边均违规）；
  **C38 `accent-tint-contrast`**（`audit-accent-tint-contrast.js`）校验 6 个变量模式的 `text-accent-on-soft` 压 accent 淡底合成底 ≥4.5（头像占位 `accent-soft-bg` over `surface-subtle`、弹层选中项 `accent-soft` over `surface-panel`，最低 4.80）；
  **C39 `status-tint-contrast`**（`audit-status-tint-contrast.js`）校验 6 个变量模式的 `text-status-{online,warning,danger}-on-soft` 压各自状态淡底（全量/50 档）over `surface-subtle` / `surface-panel` ≥4.5（72 项，最低 4.70）；
  **C40 `top-text-touch`**（`audit-top-text-touch.js`）校验屏顶（相对 y<150）可见文字不得被后绘实心圆角矩形贴靠/覆盖（矩形顶边落在 [文字顶−1, 文字底+4]、水平重叠 ≥4px；117 屏 1095 屏顶文字 / 388 形状，最低命中 0）；
  **C41 `translucent-text-contrast`**（`audit-translucent-text-contrast.js`）校验绑定 `text-secondary` 的可见信息文字不得带半透明 opacity（有效 alpha<1）压 SOLID/渐变（含 stop alpha）合成底跌破 4.5:1（排除 `·`/`/` 等纯装饰标点分隔符；117 屏 0 违规）；
  **C42 `inline-text-baseline`**（`audit-inline-text-baseline.js`）校验同排标签/表头（同 y/高/字号组）、相邻内联文字与单字头像首字（相对圆心 |dy|≤2px）渲染墨迹垂直中心一致（≤2px；排除纯标点、多行、被后绘层遮挡与上下叠行文字；117 屏 0 违规）；
  **C43 `token-variable-parity`**（`audit-token-variable-parity.js`，由 `gen-token-parity-gate.mjs` 生成）校验 Figma 颜色变量 ↔ 代码设计 token 全量一致（136 变量 × 6 模式，±1/255 容差；缺失/未映射判违规；仅 allowlist `surface-glass-badge`；0 违规）；
  **C44 `unbound-color`**（`audit-unbound-color.js`）校验 117 屏全部可见 SOLID 填充/描边必须绑定现有 COLOR 变量（设置页主题预览色点改绑 `palette-accent-primary` / `surface-subtle` / `palette-page-bg` + 节点级显式模式，旧 9 色豁免取消；13,028 填充 + 4,995 描边 0 未绑定）；
  **C46 `preview-pill-style`**（`audit-preview-pill-style.js`）校验设置页 3 主屏 9 卡主题预览胶囊口径：胶囊底 `surface-primary`@0.9、无填充发丝环 `border-default`@0.4/1px INSIDE/同几何/绘制顺序位于底与色点之间、27 色点 token+显式模式+opacity（0 违规）；
  **C47 `sheet-secondary-bindings`**（`audit-sheet-secondary-bindings.js`，C50 扩展 Toast、C51 扩展 Navigation/Dock）校验 Figma 01 规范页 `Sheet/Bottom` / `Toast` 背景绑定 `surface-panel`、`Button/secondary/{SM,MD,LG}` 背景 `surface-primary` + 1px INSIDE `border-default`、`Navigation/Dock` surface-island + border-default 1px INSIDE + r20/h60 + 14×3 accent 指示条（6 组件 0 违规，防回退锁）；
  **C52 `input-state-bindings`**（`audit-input-state-bindings.js`）校验 Figma 01 规范页 `Input/{default,focus,error,disabled}` 四态：填充 `field-bg`（disabled 为 `field-bg-disabled`）+ 1px（focus/error 2px）INSIDE 描边（`field-border` / `accent-default` / `status-danger` / `border-subtle`）、r16 / w220 / h43（4 组件 0 违规，防回退锁）；
  **C53 `on-accent-button-bindings`**（`audit-on-accent-button-bindings.js`）校验 Figma 01 规范页 `Button/primary/{SM,MD,LG}`（底 `accent-default`）与 `Button/danger/{SM,MD,LG}`（底 `status-danger`）文案均绑 `text-on-accent`（C54 扩展至全 5 变体 × 3 尺寸 = 15 组件：secondary/soft/ghost 文案 `text-primary`，底色 `surface-primary` / `surface-subtle` / 无填充；15 组件 0 违规）；
  **C55 `card-surface-bindings`**（`audit-card-surface-bindings.js`）校验 Figma 01 规范页 `Card/Feed` 外卡绑定 `surface-island`（r20 / 240×300）与内嵌图占位绑定 `surface-subtle`（r20 / 240×220）（1 组件 0 违规，防回退锁）；
  前端 `check-soft-text-contrast.mjs`（`bun run check` → `check:ui-consistency`）静态拦截：tint 淡底同色字必须 on-soft、悬停淡底须配 hover on-soft、实底反白字必须 `text-text-on-accent` / `text-text-on-status`（禁 `content-inverse`）、`text-text-secondary` 不得叠加无条件 opacity 档（R4 `secondary-text-not-translucent`，仅 aria-hidden 装饰点豁免）；
  **最小可见档 14**：任何承载语义或可点的图标不得低于 14（行内元信息、卡片元信息、关注 chip、
  输入框清除钮统一 14）；只有压图/状态角标与分段选中勾允许 12（特例，见下）；
  **页头**：返回 20 字形（42 视觉圆 + 44 热区）、图标动作 24 字形（36 视觉圆 + 44 热区），
  三端同一口径，不得用 0.42 之类的自动推导把页头图标缩到 15；
  **纯图标可点控件**热区一律 >=44，视觉字形可以小于热区但不得小于 14；
  容器 `EMPTY_ICON_SIZE 64` / `BANNER_HEIGHT 140` /
  `SKELETON_CARD_HEIGHT 100` / `PLACEHOLDER_AREA_HEIGHT 120` / `IMAGE_PLACEHOLDER_HEIGHT 110` /
  `SHARE_CARD_HEIGHT 130` / `LOG_AREA_HEIGHT 300` / `PROGRESS_STROKE_WIDTH 2`
- 布局 `LAYOUT.{DESKTOP_HEADER_HEIGHT 52, DESKTOP_SIDEBAR_WIDTH 224, RIGHT_SIDEBAR_WIDTH 220,
  MOBILE_BOTTOM_NAV_HEIGHT 56, TABLET_NAV_MAX_WIDTH 680, FAB_SIZE 48, ICON_BUTTON_SIZE 36,
  LABEL_WIDTH 60, HOME_COLUMN_WIDTH 420, FILTER_PANEL_WIDTH 180}`（无 `GLOW_BLOB_*` 光晕尺寸；
  完整字段见 `DesignConstants.ets` 的 `LAYOUT` / `COMPONENT`）
- 其他布局尺寸：`BACK_BUTTON_SIZE 42`（`DesignConstants.ets LAYOUT.BACK_BUTTON_SIZE=42`，与前端
  「页面级返回键统一 42」、Android `Dimens.backButton` 一致）/ `PAGE_HEADER_ROW_HEIGHT 52`（页头
  标题行高 = 返回钮 42 + 上下各 5，对齐 Android `PageHeader`）/ `MIN_HIT_TARGET 44`（触控热区底线，见 skill
  `mobile-ui-conventions`：官方底线 ≥40vp、推荐 46）/ `UNREAD_BADGE_SIZE 20` /
  `COVER_HEIGHT 220` / `NICKNAME_MAX_WIDTH 56` / `LOGIN_CARD_MAX_WIDTH 400`
- **页面横向 gutter 与纵向节奏**：`PAGE_SHELL.{GUTTER_MOBILE 16, GUTTER_TABLET 24,
  GUTTER_DESKTOP 28}` 与 `PAGE_SHELL.{SECTION_GAP 24, SECTION_INNER_GAP 12,
  PAGE_TOP_GAP 16}` —— **语义与强制规则见第 5.1 / 5.2 节**，此处仅登记存在，
  数值不重复维护（两处重复必漂移）
- 聊天 `CHAT.{BUBBLE_PADDING_H 16, BUBBLE_PADDING_V 10, IMAGE_BUBBLE_PADDING_H 14,
  IMAGE_BUBBLE_PADDING_V 6, IMAGE_MAX_WIDTH 200, ...}`
- 页面内容栏档位（`PAGE_SHELL`）：`SHELL_FORM_MAX 560` / `SHELL_NARROW_MAX 720` /
  `SHELL_DEFAULT_MAX 1180` / `SHELL_WIDE_MAX 1320`；feed：`FEED_NARROW_MAX 640` / `FEED_MEDIUM_MAX 960`。
  前端对应为 `ContentColumn` 的 `maxWidth` 档 + `--cst-content-*` 流式宽度（§12.1），无 `.page-shell` 常量类


### 12.3 移动端底部阻断带（页面内容铺满屏底）

移动端（Web 手机竖屏 / 鸿蒙手机 / Android 手机）**无底部 Dock 的页面**统一口径：

- **内容铺到屏底**：页面滚动视口铺满到屏幕最底，内容从阻断带下方透出；滚动内容末尾净空 = **阻断带高度**（不再叠加 24–48 的额外留白），最后一项停在带上方不被永久遮挡。
- **阻断带高度** = max(系统底部安全区, 12)：手势条设备约 28vp/28dp/34px，无安全区设备保底 12。Web 用 max(12px, env(safe-area-inset-bottom, 12px))；鸿蒙 `SafeAreaUtils.resolveBottomBand(safeAreaBottom)`；Android `rememberBottomBandHeight()`。
- **阻断带吞掉点击/触摸**：透明、全宽、贴屏底的独立层（仿照 Dock 底带，鸿蒙 `HitTestMode.Block`、Web pointer-events-auto、Android pointerInput consume），带内点击与滑动手势不落到内容上，避免贴近系统手势条时误触；有 Dock 的 Tab 根页沿用 Dock 底带，不重复叠加。
- **吸底栏优先级**：页面自带吸底栏（聊天/群聊输入条、瞬间详情评论条、发布页 CTA）保持在阻断带之上，交互区可正常点击；阻断带只覆盖它们下方的安全区留白。

---

## 13. 组件原语与跨端映射

双端共享组件映射（新增/修改组件时先查此表，避免两端各自发明同类组件）。

> **本表覆盖范围**：**业务组件**（有明确跨端对应物的）。基础原语
> （`SystemButton` / `SystemToggle` / `SystemTextArea` / `SystemBadge` /
> `SurfaceIconButton` / `Pressable` / `SoftDivider` / `LucideIcon` / `SystemIcon` /
> `NativeMapComponent`）登记在 skill `hotspot-harmony-ui` 的「组件原语强制」章节，
> 不重复列在这里。
>
> 注（C59）：`Badge` 非压图软底 tone 的文案字重口径为 Medium 500（Web `font-medium` / Android `Badge()` `FontWeight.Medium` / Figma 规范组件与 117 屏 172 徽章）；鸿蒙暂无通用 tone Badge 原语（`SystemBadge` 为数字未读徽章），后续复用需新增。

| 前端（Svelte） | 鸿蒙（ArkTS） | 说明 |
|---|---|---|
| `layout/page/PageHeader` | `SystemPageHeader` / `ChatPageHeader` | 页面头部（聊天页头专用 `ChatPageHeader`；页头下方的搜索框用 `SearchInput`） |
| `StandardPageLayout` / `SplitPageLayout` / `ContentColumn` | `PageShellContainer` | 页面内容栏档位（form/narrow/default/wide/feed） |
| `MainLayout`（desktop/mobile/tablet） | `layout/DesktopLayout` / `PhoneLayout` / `ResponsiveContainer` | 设备外壳分派 |
| `EmptyState` | `EmptyState` / `ErrorState` | 空态与失败态（空态同名同契约；失败态是独立组件 `ErrorState`） |
| `shared/Avatar` | `SystemAvatar` | 头像（尺寸/形状/状态点） |
| `forms/SearchInput` | `SearchInput`（`SystemInput` 的胶囊派）/ `SystemInput`（通用单行输入） | 搜索输入（搜索两端统一胶囊 39px / 字号 14 / 图标 16，表单 `SystemInput` / 前端 `forms/Input` 仍 16 圆角） |
| `navigation/TabBar` / `NavTab` | `TabsPillGroup`（默认等宽分段；`freeWidth` 形态对齐前端胶囊行，`TabItem.count` 对齐角标） / `PhoneLayout` 底部导航 | 分类/导航 Tab |
| `list/ListContainer`（bordered / embedded） | `components/ListGroup`（`bordered` 开关）+ `ListItemGroup` | 列表**分组容器**。开放页面 `bordered` = 内容软岛（无 1px 描边 + `surfaceIsland` + `surfaceShadow`/`shadow-xs` + 圆角 20 + 行 gap、行透明；无行间发丝线），见 §19；embedded 面板形态仍保留行分隔线。行本身禁止再叠边框/圆角/投影 |
| `list/ListItem` | `SettingsEntryRow` / `SettingsToggleRow` / `GroupMemberRow` 等行组件 | 列表行：只写 padding + 按压反馈，不写背景/圆角/投影 |
| `overlays/SheetShell` / `ui/dialog` | `SystemDialog` / `bindSheet` | 弹层/抽屉 |
| `forms/TagPill` | `TabsPillGroup` chip / `FILTER_CHIP_HEIGHT` | 标签/筛选胶囊 |
| `data-display/EmptyState` | `EmptyState` | 空列表态（同名同契约；`fillMode` 对齐前端 fill 模式；放在高度无界的滚动内容里传 `wrapContent`） |
| `data-display/ListEnd` | `components/ListEnd` | **分页到底收尾提示**（「没有更多了」）。分页列表内容耗尽**必须**渲染，否则用户无法区分「已到底」与「加载卡住」。几何（C65）：11px / 行高 15 / Regular `text-secondary` / 水平垂直居中 / 上下留白 16（总高 47）；Web `ListEnd` 用 `py-4 text-xs`（Tailwind 行高≈14.67），Figma 01 规范页 `List End` 240×47 + 17 屏节点，Android `States.kt` / 鸿蒙 `ListEnd.ets` 已 canonical；由 `list-end-spacing` / `list-end-bindings` 门禁约束 |
| `data-display/LoadError` | `ErrorState`（`components/EmptyState.ets`） | 加载失败态：危险色软底砖 + 警示图标 + 重试。契约要求「失败必须展示错误并提供重试，禁止静默转空态」，失败分支不得复用 `EmptyState` |
| `data-display/InlineLoading` | 无独立组件 → `LoadingMoreIndicator`（分页）/ 行内 `LoadingProgress`（局部） | 局部加载态。分页场景一律走 `LoadingMoreIndicator`（含向上分页，如聊天「加载更早消息…」）；行内指示用 `LoadingProgress`。**分页行内加载几何（C66）**：16px 环 + 11px/行高 15 `textSecondary` 文案 + gap 8 + 上下留白 16（总高 48）；Web `InlineLoading inline`（`flex-row items-center justify-center gap-2 py-4` + `spinner size-4` + `text-xs text-text-secondary`）、Android `States.kt` `InlineLoading`（`Dimens.iconXs` 16 + `bodySmall` 11/15 + `Spacing.sm` 8 + 上下 `Spacing.lg` 16）、鸿蒙 `LoadingMoreIndicator`（`ICON_SIZE_XS` 16 + `XS` 11/15 + `SPACING.SM` 8 + 上下 `SPACING.LG` 16）三端一致；Figma 117 屏可见文本探针未发现行内加载态文案（仅管理后台-审计「加载更多」操作文案 1 处）、01 规范页无 Inline Loading 组件（不改稿）。**页面级加载默认档（C67）**：24px 环 + 11px/行高 15 `textSecondary` 文案 + gap 12；Web `InlineLoading` 默认档（`spinner size-6` + `text-xs` + `gap-3` + `py-20` 平台呼吸）、Android `LoadingState`（`Dimens.iconMd` 24 + `bodySmall` 11/15 + `Spacing.md` 12 + 上下 `Spacing.xxl` 32）、鸿蒙 `SystemLoadingView`（`LOADING_GLYPH_SIZE` 24 + `FONT.XS` 11/15 + `SPACING.MD` 12 + 上下 `SPACING.XXL` 32）；Web 保留 `py-20` 页面级呼吸（与 EmptyState/LoadError 同语言，端上 32 登记为平台差异）；由第 24 条规则 `inline-loading-page` 锁定 |
| `data-display/EmptyState` 整页加载 | `SystemLoadingView` / `Skeleton` / `SkeletonShimmer` | 整页/面板加载与列表骨架 |
| `data-display/Skeleton` / `SkeletonList` / `SkeletonFeed` | `components/states/Skeleton` / `SkeletonShimmer` | **列表/信息流首屏骨架屏**（前端三原语）。几何同源：行内 12、前导圆 36/40/44/48、文本条 14·55% + 11·35%、条间距 8、圆角 12；`role=status + aria-busy`，占位块 `aria-hidden`。**列表骨架几何口径（C72）**：Web `SkeletonList` 与鸿蒙 `ListSkeleton` 同值（条间距 8 `gap-2` ↔ `SPACING.SM`、次条 35%；鸿蒙原 4 / 34% 已修；前导圆默认 40 = `AVATAR_SIZE.SMALL`；Android 无列表骨架，行式等待用 `LoadingState`） |
| `layout/ambient/AmbientBackdrop` | `components/layout/AmbientBackdrop` | 氛围画布（三主题世界层，装饰层唯一实现）。鸿蒙为静态 Canvas 一次性绘制，挂载于 `PageShellContainer`；详见第 16 节 |
| `data-display/EmptyState`（`spotlight` 开启） | `EmptyState`（`spotlight`）+ `components/states/EmptySpotlight` | 场景化空态装饰层（超大空态专用）。几何/token 见第 16.6 节，两端同一 spec |
| `data-display/MetricRow` / `HeroStats` | `HomePage.buildHeroStats`（页面内 @Builder） | 统计段（只有首页一处消费，暂不抽独立组件） |
| `routes/moments/shared/MomentCard` | `MomentFeedCard` / `MomentWallCard` / `MomentGridTile` | 动态卡片三族：白卡 `MomentFeedCard`（首页 / 附近预览 / 搜索热门动态）、紧凑媒体卡 `MomentWallCard`（附近瞬间，封面 8:9 铺满 + 底部遮罩信息）、4:5 封面砖 `MomentGridTile`（我的瞬间），spec 见 §17 |
| `auth/LoginPromptSheet` | `LoginPromptView` | 未登录引导 |
| `messages/ChatView` 等 | `ChatPage` / `ChatPageHeader` | 聊天界面 |
| `routes/(app)/nearby/+page.svelte`（附近聚合） | `features/nearby/pages/NearbyPage` | 附近聚合页（tab 式：附近的人/附近群组/附近瞬间三分区，各分区拉取并渲染内容）。手机/平板底栏「附近」tab |
| `data-display/NearbyImageCard` | `components/NearbyImageCard` | 图片优先卡。图片铺满整卡 + 遮罩覆盖信息（3:4），徽章/操作压在图上（footer 覆盖、白字/白图标、对比度硬约束）；`horizontal` 横排两段式保留为列表场景例外。`HomeFeedItem` card ↔ 鸿蒙 `MomentFeedCard variant='overlay'`（4:5）。spec 见 §17 |
| `routes/(app)/notify/+page.svelte` + `notify/shared/NotifyRow` | `components/NotificationCenter` | 通知中心（列表 + 行） |
| `shared/ConnectionBanner`（近似） | `components/NotificationBanner` | 顶部横幅提示（前端对应为连接横幅，语义近似；鸿蒙端承载更广） |

**本端特有组件（前端无对应，属平台适配，已登记）**：
`IntelligentLocationCard`（智能位置卡）、`AnchorEntry`（浏览锚点入口）、
`PerformanceIndicator`（性能指示器）、`SystemCard` / `MasonryCard`（通用卡与瀑布流卡）。
这些不参与跨端同步，改动只需本端自查。

---

## 14. 跨端 token 对齐校验

前端与鸿蒙共享同一套设计 token 刻度，同步由 CI 脚本强制拦截，**改两端任一 token 必须同步改另一端**：

| 校验 | 脚本 | 覆盖范围 |
|---|---|---|
| 主题变量一致性 | `frontend/scripts/check-theme-parity.mjs` | vibrant / forest / inkwash × light/dark 的 `--cst-*` 变量集合必须一致；`semantic.css` 引用的 `--cst-palette-*` 必须在每个主题中定义 |
| 跨端色彩 | `frontend/scripts/check-cross-platform-colors.mjs` | `themes/*.css --cst-palette-*` ↔ `ThemeConstants.ets ColorConfig` 逐值一致（3 主题 × 2 明暗 × 映射组）+ 主题 swatch + 语义基础表面 78 项（`surfaceSubtle` 92/8、`surfaceElevated` light primary / dark 86/14、`surfaceBackground`=surface-primary、`surfaceIsland`=Web `--cst-surface-island`（vibrant_dark 固定 `#181E2B`、dark forest/inkwash 94/6、light vibrant/inkwash 86% alpha）、`inputBackgroundColor`=surface-primary、`inputBackgroundDisabled`=`field-bg-disabled`=surface-subtle、`surfaceToggleOff`/`surfaceToggleThumb`/`sheetBackground`=surface-panel、`buttonSecondaryBackground`=surface-primary、`buttonSecondaryText`=text-primary、`borderStrongColor`=`--cst-border-strong`、`accentBorderSoft`=`--cst-accent-border-soft`（C90），C45/C47/C48/C52/C56）+ 控件表面接线三端静态断言（含输入框四态/danger 文字色/outline-secondary 描边态/Android Switch 开关 `hotSpotSwitchColors()`（全量 Kotlin 扫描 4 处调用））+ danger 实底文字对比度 6 项（`text-on-accent` 压 `status-danger`，最低 5.60:1）+ 三端主题预览语义断言（C57 补 Android Switch 全量 Kotlin 扫描接线断言） |
| 跨端刻度 | `frontend/scripts/check-cross-platform-scale.mjs` | 字号 9 档（`--text-*` ↔ `FONT.SIZE`，含 lg+ Tailwind 默认档）+ 圆角 5 档 + 各档行高（`textLineHeight()`）逐值一致；单端加近邻档即拦截。已登记豁免：`FONT.SIZE.LG=16`（HarmonyOS 平台适配档） |
| 类名有效性 | `frontend/scripts/check-utility-classes.mjs` | 源码消费的 token 类名必须已在 `@theme` 注册（含变体前缀与功能类白名单）；未注册的 utility 会静默失效 |
| 跨端氛围画布 | `frontend/scripts/check-cross-platform-ambient.mjs` | web `--cst-ambient-*`（6 组合 × 12 字段）按 `color-mix` 公式预合成 ↔ 鸿蒙 `ThemeConstants.AMBIENT` 逐值一致 |
| 跨端整卡遮罩 | `frontend/scripts/check-cross-platform-card-scrim.mjs` | web `--cst-surface-card-scrim-top/bottom` 渐变的 rgba 色标（6 组合 × 5 档）↔ 鸿蒙 `ColorConfig.cardScrim*` 预合成 `#AARRGGBB` 逐值一致（alpha × 255 四舍五入 + 主题色调 RGB） |
| 跨端水印透明度 | `frontend/scripts/check-cross-platform-watermark.mjs` | web `--cst-opacity-watermark` ↔ 鸿蒙 `DesignConstants.OPACITY.WATERMARK` 逐值一致（当前 0.08）；并校验 `theme-registry.css` 已把 `--opacity-watermark` 注册为 Tailwind opacity 名 |

以上脚本串入 `bun run check:theme`（随 `bun run check` 与 CI 生效），漂移即红；
组件原语同类型一致性另由 `check-component-consistency.mjs` 在 `bun run check` 中校验。

---

**状态色 on-soft 校验**：`python3 harmonyapp/scripts/check_status_parity.py` 断言 web `--cst-text-*-on-soft`（80% 语义色 + 20% text-primary）与鸿蒙 `ColorConfig.*OnSoft` 双端一致，且 3 主题×明暗×4 语义色对最差软底（含 danger /50）≥4.5；同时断言鸿蒙 `accentText` == web `--cst-palette-on-accent` 且 `accentText` 压实底 `accentBackground` ≥4.5；`check-cross-platform-colors.mjs`（`bun run check:theme`，CI 生效）同时逐主题/明暗复算 4 类语义色 on-soft 压各自淡底（全量/50 档）over `surface-subtle`（头像占位/危险区）/ `surface-panel`（弹层选中项/危险区）≥4.5，`check_status_parity.py` 同步 96 项合成底断言；改状态色/新增语义色时与 `check:theme` 一起跑。

## 15. 已登记例外与平台适配

- `FONT.SIZE.LG = 16`：HarmonyOS 标准正文尺寸，平台有意差异（跨端刻度脚本豁免项；前端无 16px 档）。
- **媒体降级底（无图 / 加载失败）已统一为三端同口径，并纳入跨端逐值校验**（旧例外已取消）：
  web `--cst-surface-card-fallback` = 135° 三段渐变（`--cst-surface-card-fallback-start` 0% →
  `--cst-surface-card-fallback-mid` 55% → `--cst-surface-primary` 100%），与鸿蒙 `CardFallbackBackground`
  （`cardFallbackStart` → `cardFallbackMid` → `surfaceBackground`）**同色值同角度**。
  起止色由 `check-cross-platform-colors.mjs` 逐值校验（web `--cst-palette-card-fallback-start/mid` ↔ 鸿蒙
  `ColorConfig.cardFallbackStart/cardFallbackMid`，3 主题 × 明暗）；Android 由
  `scripts/design-tokens/gen-android.mjs` 从同一调色板生成（`check-cross-platform-android.mjs` 复核）。
  改任一端必须同步另两端。旧实现是 web 纯色（= `--cst-surface-primary`），暗色主题下与卡面同色 → 读成「破洞」。
- **降级水印图标**（纯文字卡的引号 / 无正文卡的图片图标）：accent 色 + `--cst-opacity-watermark`（0.08）居中；
  透明度由 `check-cross-platform-watermark.mjs` 校验（web ↔ 鸿蒙 `OPACITY.WATERMARK`）。
- `BORDER_WIDTH.SUBPIXEL 0.5`：鸿蒙仅有的亚像素档（前端无对应，用于极细分割）。
- `RADIUS.FULL`：前端 9999 / 鸿蒙 999，均为胶囊语义，数值差异不判漂移。
- `XS_MINUS`（9px）档不存在：两端最小字号档为 10px（`XS2`）。
- 明暗切换：鸿蒙 `DarkModePreference` 三档（auto/light/dark），web 端可手动切换；
  主题族（vibrant/forest/inkwash）两端可选集一致。
- 布局几何（width/height/gap 的 px）：非主题风格，不受 token 约束。
- 主题选择器 swatch：外观菜单色点引用 `THEME_OPTIONS.swatch`（静态展示各主题 light accent：vibrant `#2B5EB2` / forest `#39714F` / inkwash `#A63A2E`，由 `checkSwatches` 锁定与 themes 同步）。
  设置页主题预览三色点（C44 统一口径，三端 + Figma 同值）：容器胶囊底四端统一为当前主题 `surface`@0.9 + `border`@0.4 发丝环（Web `bg-surface-primary/90 ring-border-default/40`；鸿蒙 `surfaceBackground@0.9 + borderColor@0.4`；Android `colors.surface@0.9 + colors.border@0.4`；Figma 用 `surface-primary` 节点 opacity 0.9 + 无填充描边环矩形 `border-default` 节点 opacity 0.4 / 1px INSIDE，C46 门禁校验）；三点固定目标档（vibrant 取 dark 档呈现「深空」，forest/inkwash 取 light 档）——
  首点目标 `palette-accent-primary`（vibrant `#5B9CF6` / forest `#39714F` / inkwash `#A63A2E`）、次点目标 `surface-subtle`@0.8（vibrant-dark `#242833` / forest-light `#E4E6E2` / inkwash-light `#EAE8E3`）、第三点目标 `palette-page-bg`@0.5（`#0B0E14 / #F6F7F3 / #F5F2EA`）。
  实现：Web 读作用域 palette 变量并用 `color-mix(palette-bg 92%, palette-text 8%)` 复算 surface-subtle（嵌套作用域语义变量不重解析）；鸿蒙 `SettingsThemeSegmentCard` 用 `getPaletteById` 固定目标档 + `mixOpaque(..., 0.92, ..., 0.08)`；Android `ThemeOptionCard` 用 `Tokens.Semantic` 目标档 `accentDefault / surfaceSubtle / surfacePage`；Figma 用 `palette-accent-primary / surface-subtle / palette-page-bg` 变量 + 节点级显式变量模式（`vibrant-dark / forest-light / inkwash-light`）。禁止字面 hex，由 `checkPreviewDerivation()`（`bun run check:theme`）与 C44 `unbound-color` 双端拦截。
- 鸿蒙 `surfaceIsland` 已改为 `ColorConfig` 显式 token（C48）：六模式值 vibrant_light `#DBFFFFFF`（surface-primary@86%）、vibrant_dark `#181E2B`、forest_light `#E4E6E2`、forest_dark `#232723`、inkwash_light `#DBFBF9F3`（surface-primary@86%）、inkwash_dark `#2D3031`，与 Web `--cst-surface-island` / Figma `surface-island` / Android `surfaceIsland` 逐值一致（此前 vibrant_dark 按暗色统一 94/6 公式算成 `#1F232F`）；`AppThemeManager` 直接映射 `colors.surfaceIsland`，由 `checkHarmonySemanticSurfaces()` 断言锁定（C56 起 72 项）。
- 鸿蒙 `SystemDialog`（确认对话框，19 处调用）卡片背景已在 C49 改为 `sheetBackground`（surface-panel），对齐 Web `Dialog.Content` 居中模态 `bg-surface-panel` 与 Android `AlertDialog`（`surfaceContainerHigh = colors.panel`，C47）；浅色同值、暗色抬升到 `#282C38/#2B302B/#353738`。仅统一表面色，圆角 20 / 1px `floatingBorderColor` / `elevatedShadow` 与 Web（`rounded-md` / 无边框 / `shadow-modal`）的既有形态差异不在 C49；`checkCrossPlatformControlSurfaces()` 锁定 SystemDialog 表面断言。`NotificationBanner` 与 Web `ToastViewport` 表面已在 C50 统一为 surface-panel；`ConnectionBanner` 仍为网络状态横幅表面（用 surface-primary）；浮钮/全屏 overlay 仍用 `surfaceBackground`。
- 悬浮 Dock 三端对齐（C51）：Web `bg-surface-island/95` + `border-border-default/70`；Android `BottomNav` `colors.island × 0.95` + `colors.border × 0.70`；鸿蒙 `PhoneLayout` 手机/平板 Dock 背景改 `withAlphaFactor(surfaceIsland, 0.95)`（乘算 alpha，light vibrant/inkwash `#D0FFFFFF` 有效 0.816 = Web/Figma App 屏 `fa 0.816`；其余模式 `#F2…` 0.95）、描边改 `withAlphaFactor(borderColor, 0.7)`（有效 12.6% = Web `border-default/70` / Android `colors.border × 0.70` / Figma App 屏 0.125）；移除冗余 `tabBarBackground` 字段；`getTabBarVisualStyle` 背景 `palette.surfaceIsland` / 描边 `withAlphaFactor(palette.borderColor, 0.7)` / `activeBackgroundColor` `palette.accentBackground`；平板 `FloatingTabItem` 去方形底、改 24 图标 + SEMIBOLD + 14×3 accent 指示条；Figma `Navigation/Dock` 组件同步为 r20/h60 + 指示条 `1947:2`（组件库保留原始 `surface-island`/`border-default` token 绑定，App 屏为计算后有效值）并纳入 `sheet-secondary-bindings` 门禁（6 组件）。
- 实底 danger 按钮文字色统一（C53）：Web `button.svelte` danger = `text-text-on-accent`、Android `SystemButton` DANGER = `colors.textOnAccent`、Figma `Button/danger/{SM,MD,LG}` 文案绑 `text-on-accent` 均为 canonical（light 白 / dark 深字，压 `status-danger` 对比度 5.60–8.52:1）；鸿蒙 `SystemButton.ets` `danger` 分支原硬编码 `DesignConstants.COLOR.WHITE`，暗色亮 danger（`#F87171/#DE8C6F/#E6A0AE`）上仅 2.77/2.60/2.10:1，C53 改为 `p.accentText`（= `text-on-accent`）并由 `checkDangerButtonContrast()` 6 项断言（最低 5.60:1）+ `checkCrossPlatformControlSurfaces()` 三端接线断言（红基线 2→0）+ 第 24 条画布门禁 `on-accent-button-bindings` 锁定；Figma `Button/ghost/*` 文案绑 `text-secondary` 而三端为 `text-primary` 已另案登记并已于 C54 修复。范围限定：仅实底 danger 文字色，不改背景/投影/圆角/尺寸与 `surface-danger` 软填分支。
- 鸿蒙 `SystemButton` outline/secondary 描边态对齐 Web（C56）：新增 `borderStrongColor`（六模式 = Web `--cst-border-strong`，ArkTS `#612A4934/#4DA9C7B2/#522B5EB2/#38A0B9DC/#522B2A26/#47EAE6DA`，由 `checkHarmonySemanticSurfaces()` 72 项锁定）；`outline` 文案 `p.accentBackground → p.textPrimary`、描边 `→ p.borderColor`；`outline`/`secondary` 描边宽 `BORDER_WIDTH.REGULAR`(1.5) → `HAIRLINE`(1)（对齐 Web 1px / Android 1dp / Figma 1px / 鸿蒙 `getSecondaryButtonStyle` 1；C47 门禁误写 `REGULAR` 一并修正）；`secondary`/`outline` hover 描边 `→ p.borderStrongColor`（§8.4「hover 描边加深」真正落地），`outline` hover 不再铺 `accentMuted` 底；Web/Android/Figma 无改动（Web canonical、Android 无 OUTLINE、Figma 无 outline 组件）；`checkCrossPlatformControlSurfaces()` 红基线 16 条 → 0，回退旧按钮敏感性 6 条 → 0。
- 内容卡卡面 `surface-island` 对齐（C55）：Figma 01 规范页 `Card/Feed` 外卡矩形 `1268:104131` 填充由 `surface-primary` 改绑 `surface-island`（r20 / 240×300、内嵌图占位 `surface-subtle`、文字绑定、无描边不变），对齐 §17.2 / §19.1 / §27.2 与三端（Web `MediaCard` `bg-surface-island` / 鸿蒙 `MomentFeedCard`·`ListGroup` `surfaceIsland` / Android `SystemCard`·`ListGroup` `colors.island`）及 117 屏（全屏 285 张大圆角卡 276 张 `surface-island`，内容页 169/169；另 9 张 `surface-primary` 为登录/注册/分享落地静态卡）；旧插件 `figma-runtime.js`/`code.js` 同步重建 verify exit 0；新增第 25 条画布门禁 `card-surface-bindings`（红基线 1 条 → 0）；描边/投影差异（Web ring-border-strong / 鸿蒙 borderColor hairline / Android shadow / Figma 屏 stroke null）本轮不锁。
- Figma 组件库 ghost 文案色对齐（C54）：`Button/ghost/{SM,MD,LG}` 文案原绑 `text-secondary`，改绑 `text-primary`（= Web `button.svelte` ghost `text-text-primary` 38 处 / 鸿蒙 `SystemButton` ghost `p.textPrimary` 4 处 / Android GHOST `colors.textPrimary` 6 处）；旧插件 `figma-runtime.js` ghost 文案 token 同步并重建 `code.js`（verify exit 0）；C53 画布门禁扩展至全 15 个 Button 组件（红基线 3 条 ghost 文案 → 0，summary `components:15 ... violations:0`）；117 屏为扁平化（INSTANCE=0），按 ghost 候选文案探测均为 `text-primary`，但无法可靠归属全部屏内副本，仅改规范页组件库。
- 输入框四态表面/描边三端与设计稿统一（C52）：Web `.input-surface` 常态 `field-bg` + 1px `field-border`、focus/error 1px 边 + 1px 同色内缘（2px 视觉）、disabled 底 `field-bg-disabled` 不叠 opacity；Android `SystemInput` / `SystemTextArea` 同口径（`fieldBgDisabled` + `borderSubtle` + 2dp，无 opacity）；鸿蒙 `SystemInput` 禁用态改 `inputBackgroundDisabled`（`ColorConfig` 新增六模式 = surface-subtle，由 `checkHarmonySemanticSurfaces()` 66 项（C56 起 72 项）锁定）并移除 `TextInput` 的 `OPACITY.DISABLED` 0.38 叠层；Figma `Input/disabled` 填充改绑 `field-bg-disabled`、`Input/focus` / `Input/error` 描边 2px INSIDE（纳入 C52 门禁）。范围限定：仅表面/描边状态，SearchInput 胶囊派与既有形态不变。影响面：Web 管理后台 `admin/config`（`Input disabled={!canWrite}`）与 `admin/reports`（`disabled={!canBan}`）、Android 多处 `SystemInput`/`SystemTextArea` 提交中 `enabled = !busy` 均命中并已正确呈现；鸿蒙当前无页面传 `disabled`（仅 `SearchInput` 透传 prop），本轮补其禁用分支并与 Figma 对齐、门禁锁定。
- 浮层 Toast / 通知横幅表面已在 C50 统一为 surface-panel：Web `ToastViewport`（toast 项 `bg-surface-primary/95 → bg-surface-panel/95`）、鸿蒙 `NotificationBanner`（`surfaceBackground → sheetBackground`）；Figma `Toast` 已为 `surface-panel` + `border-default` 1px INSIDE（纳入 `sheet-secondary-bindings` 门禁，5 组件）。范围限定：仅表面色，Figma 16 圆角/单描边、Web 状态色边框/24 圆角/95%+blur、鸿蒙 opaque/24 圆角等形态差异保留；`ConnectionBanner` 与浮动按钮不改。
- 弹层与次级按钮表面已统一（C47 闭环 C45 登记）：`sheetBackground` 六模式 = surface-panel，鸿蒙 17 处 bindSheet 与拆件内层根节点（GroupDetail/GroupPage/GroupMemberListSheet/AnnouncementEditorSheet/GroupApplicationListSheet/ChatActionsSheet/MessageActionsSheet/DesktopLayout）、Android 4 处 `ModalBottomSheet` + M3 `surfaceContainer/surfaceContainerHigh`（`HotSpotColors.panel`，联动 AlertDialog/DropdownMenu/DatePickerDialog）、Web `Dialog.Content/SheetShell`、Figma `Sheet/Bottom` 四端一致；`buttonSecondaryBackground` = surface-primary，鸿蒙 `SystemButton secondary` 补 1px `borderColor` + 静态 `surfaceShadow`，`getSecondaryButtonStyle` 同步 `borderColor` + `surfaceShadow`，Web `button.svelte` / Android `SystemButton` / Figma `Button/secondary/{SM,MD,LG}` 同口径；未消费字段 `quickActionBackgroundColor` 与 `quickAction` 样式已移除。`floatingBorderColor` 等为平台派生字段。
- `figma_neu` 主题：鸿蒙存量兼容项，非双端对齐目标。

---

## 16. 氛围画布（Ambient canvas，双端装饰层）

**目的**：解决桌面宽屏 / 内容稀疏 / 空态页「大面积纯白，看起来空荡荡」的观感问题。
借鉴现代界面环境光设计，为页面赋予通透深邃的「环境光源」纵深，杜绝粗暴生硬的具象背景插画与繁杂剪影。

### 16.1 分层结构

实现（两端同构，共用同一套高质感环境光语言与 token）：

- 前端：`frontend/src/components/layout/ambient/AmbientBackdrop.svelte`（高质感渐变光晕；**动画默认关闭**，
  仅稀疏页面用 `<AmbientBackdrop motion />` 显式开启，见 16.4 与 §21.11）；
- 鸿蒙：`harmonyapp/entry/src/main/ets/components/layout/AmbientBackdrop.ets`（单 Canvas 一次性绘制，静态无逐帧动画）。

| 层 | 实现 | 作用 |
|---|---|---|
| 天光 sky | 渐变 div | 顶部天光，柔化视口上边缘，提供从容阅读引导 |
| 环境微光 glow | 双层径向渐变 div (a/b) | 顶部广角微漫射 + 底部地平线微漫射，提供通透空气感与景深 |
| 地平线雾 horizon | 底部渐隐带 | 地平线轻雾，自然收敛视口底部 |
| 暗角 vignette | 径向渐变 | 边缘收束，聚焦核心正文，提升品质感 |
| 颗粒抖动 grain | 静态噪点层（`::after`） | 打断低对比渐变的 8-bit 量化台阶（暗底上呈竖条纹/等高线），给画布一层极细的胶片颗粒质感 |

### 16.2 主题色彩与质感设计（去除具象插画，主色精细化）

三套主题均去除具象插画/天际线/树林/墨山等背景图案，转而通过精心打磨的主题主色与环境光搭配传递风格：

| 主题 | 风格定位与色彩质感 |
|---|---|
| vibrant 星际 | 现代电气质感：浅色高透冷灰蓝晶透画布，深色深邃星海绀蓝，搭配湛蓝/青绿环境天光 |
| forest 清野 | 自然有机质感：浅色温润淡雅晨雾画布，深色沉稳松柏曜黑，搭配林冠暖绿与琥珀天光 |
| inkwash 水墨 | 东方素雅质感：浅色宣纸凝脂微暖画布，深色冷烟松烟砚黑，搭配淡墨微光与朱砂点缀 |

色值全部来自 `themes/*.css` 的 `--cst-ambient-*` token（3 主题 × 明暗）：
`glow-1/glow-2`（天光/地平线光源）、`sky`（顶部天光）、`horizon`（地平线雾）、`vignette`（暗角）。
保证底纹纯净通透，绝不喧宾夺主，永远让位正文内容。

颗粒抖动层不属于主题调色（三主题 × 明暗共用一档）：纹理 `frontend/static/textures/ambient-grain.png`
（64×64 中性灰随机噪点，平铺），透明度走 `shared.css` 的 `--cst-ambient-grain-opacity`（1.2%）。
它存在的唯一原因：这些环境光渐变的幅度只有 2–3 个 sRGB 色阶，大面积暗底上量化台阶会被眼睛读成竖条纹。

### 16.3 挂载点（全站统一，页面不得自建）

- **外壳内容区**：`DesktopLayout` 根节点挂**一次整窗实例**（
  顶栏/侧栏/主内容共享同一世界层，不按区域各挂一份，避免区域交界出现渐变接缝）；
  `TabletLayout`、`MobilePortrait`、`MobileLandscape` 内容区各挂一次（canvas 完整版）——
  氛围层固定于可见内容区，**不随路由滚动**；`PageViewport` 底色透明以透出装饰层
  （画布底色由外壳统一提供 = `surface-page`）；
- `variant="chrome"`（轻量天光）：仅在确实需要给导航 chrome 单独铺光的场景使用；桌面连续画布
  下不使用（整窗已共享世界层）。
- 认证页（`routes/(auth)/login`）、错误页（`routes/+error.svelte`）；
- 启动占位（根布局 BootSplash 外层）：开屏即「世界 + 徽记」，接近游戏加载画面。
- **鸿蒙端**：统一挂在 `PageShellContainer`（`fillHeight=true` 的页面视口容器）内、内容之下；Tab 页与 NavDestination 推入页自动继承。消息 Tab 未登录分支在 `PhoneLayout` 显式接线（底板 → AmbientBackdrop → LoginPromptView，登录提示不得给不透明底色，否则会盖住氛围层）。页面不得自建第二套背景装饰。

> 挂载点必须在外壳内容区：`PageViewport` 高度固定为视口高、内容溢出其外，`position:sticky`
> 无活动空间，背景会随滚动消失。

### 16.4 硬约束

- 装饰层必须 `aria-hidden="true"` + `pointer-events:none`；挂载容器 `relative isolate`，
  层自身 `z-index:-1`（压在画布底色之上、正文之下），不参与布局 / 交互 / 焦点 / 读屏；
- 不允许页面内手写第二套背景装饰（新页面自动继承画布；确需场景化空态时另立组件评审）；
- **动效默认关闭（强制）**：全屏渐变/星层无限动画会让浏览器 GPU
  进程在页面完全空闲时持续合成（实测首页 idle GPU 进程 24.6%→0%、滚动 19.3%→14.9%、
  1.6%→0%），因此基础类不带 `animation`；只有显式 `<AmbientBackdrop motion />`
  （→ `.ambient-backdrop--motion`）才播放，且仅限空态/稀疏页面使用；
  动画只允许 `transform` / `opacity` 合成属性，时长走 `--cst-motion-ambient*`（24s/36s，仅 motion opt-in 时生效）；
  `prefers-reduced-motion: reduce` 下全部停用（含 opt-in）；
- `variant="chrome"` 只允许天光/边光（不得画世界层/剪影/暗角），用于顶栏、侧栏这类
  窄而高的导航 chrome；主内容区必须用默认 canvas 变体；
- **不引入第二整层底色**：装饰层是透明渐变/图形叠加，不改变「`--cst-surface-page` 是唯一
  整层底色」契约（见第 3 节与 `hotspot-frontend-theme` skill）；
- **颗粒抖动层（强制）**：`.ambient-backdrop::after` 是静态噪点层——不得带 `animation`
  （全屏噪声动画 = 持续合成，性能红线）；**不得用 `mix-blend-mode`**：`.ambient-backdrop`
  是 `z-index:-1` 的独立合成层，混合背景板是层内透明渐变，soft-light/overlay 会退化成
  普通 source-over（实测整页提亮 5 级）；只能「中性灰噪点 + 普通混合 + token 透明度」。
  1.2% 档全屏均值偏移 < 1.5/255（肉眼不可感知），台阶被完全打断（实测最大平坦段
  1.4k px → < 30 px）。改动这块必须过 `src/styles/__tests__/perf-contract.test.ts`；
- 世界层固定在外壳内容区（不随路由滚动），形成纵深视差；全画布页（消息分栏 / 地图）
  由自身不透明画布覆盖，氛围不可见属预期；
- **窄屏构图修正（≤640px）**：世界层经 `xMidYMid slice` 裁切时右侧母题会出画，手机档把
  星际轨道环/星座、水墨朱砂圆相平移到画面中部并缩小（`utilities.css` 媒体查询）；
  新增主题的世界层若含右侧母题，必须同步补窄屏构图。鸿蒙端按同一 1600×900 设计空间与
  slice 裁切口径复刻（窄屏变换同 web）。
- **鸿蒙端 Canvas 约束**：静态一次性绘制（尺寸/主题变化才重绘）、`hitTestBehavior(HitTestMode.None)`、
  `accessibilityLevel('no')`、无逐帧状态更新；每个 `fillHeight` 页面一块画布实例（Tab 页常驻，
  实测 4→5 实例、PSS 218.7→330.2MB 含页面数据，单画布理论 ≈12MB）。实例数/内存优化是已登记
  backlog（见 `docs/ui-improvement-handoff.md`），未优化前不得再增加挂载点。

### 16.5 已知边界

- 鸿蒙端实现：`AmbientBackdrop.ets` + `ThemeConstants.AMBIENT`（6 组合 × 12 色，预合成 `#AARRGGBB`）。
  字段语义与 web `--cst-ambient-*` 一一对应；数值按 web `color-mix(palette 色 N%, transparent)` 的同一 N 预合成，
  由 `check-cross-platform-ambient.mjs` 逐值校验（改 web alpha 后同步重算，否则 CI 红）；
- **平台适配差异（已登记）**：web 与鸿蒙默认都为静态世界（web 动画默认关闭，
  统一以性能优先）；web 额外支持 `motion` 逐页 opt-in，鸿蒙保持静态 Canvas；
  鸿蒙每页一块画布（见 16.4）；两端同主题同明暗的世界语言/构图一致；
- 若后续觉得氛围过淡/过浓，调 `--cst-ambient-*` 的 alpha 即可全站生效（不改组件），
  鸿蒙需按同口径重算 `ThemeConstants.AMBIENT` 的 ARGB 值；
- **待优化 backlog**：鸿蒙多画布实例的内存/首帧成本（上提到外壳单实例 or 共享绘制缓存）。

### 16.6 场景化空态装饰（Spotlight，超大空态专用）

**目的**：给整页/整块内容区的超大空态（访客引导、我的内容空、搜索无结果等）一个「信标」
意象，与氛围画布协同一体；小面板空态保持纯图标/文案，**不得开启**（堆装饰反而吵）。

**实现（两端同一 spec）**：

- 前端：`EmptyState` 的 `spotlight?: boolean`（默认 false）+ `.empty-spotlight*`；
- 鸿蒙：`EmptyState` 的 `spotlight` + `components/states/EmptySpotlight.ets`。

**几何（vp/px 同值，1:1）**：

| 层 | 尺寸 | 样式 | token |
|---|---|---|---|
| 中心光晕 | 320×320 | 径向渐变，中心色 → 70% 透明 | `--cst-ambient-glow-2` / `AMBIENT.glow2` |
| 外环 | 288×288 | 1 发丝描边、无填充 | `--cst-ambient-line` / `AMBIENT.line` |
| 内环 | 168×168 | 1 发丝描边、无填充 | 同上 |
| 四向星点 | 4×4 ×4 | 外环半径 144 的 45° 等分位（相对中心 ±102, ±102） | `--cst-ambient-dot` / `AMBIENT.dot` |

**硬约束**：无动画；装饰层 `aria-hidden` / `accessibilityLevel('no')`、`pointer-events:none` /
`hitTestBehavior(None)`、位于内容之下（前端 `z-index:-1` + 父级 `relative isolate`）；
颜色只取 ambient token（随三主题 × 明暗自适应）；ArkTS 侧 `.border()` 必须写在
`.borderRadius()` 之前（否则圆环被重置为直角，实拍确认）。
---

## 17. 整卡图片卡（Image-first overlay card）

**目的**：图像是卡片主体——图片占满整个卡片，信息覆盖在图片上方，文字与动作以
遮罩层形式压在图上，而不是「图片 + 白色信息托盘」两段式。

### 17.1 适用范围

- 适用：首页信息流卡（`HomeFeedItem` card）、附近的人/群组/瞬间网格卡（`NearbyImageCard` 非 horizontal）、
  我的瞬间/我的群组卡、群组详情精选卡等**图像优先的内容卡**；鸿蒙 `MomentFeedCard` / `NearbyImageCard` 同。
- 保留两段式（已登记例外）：横排紧凑列表卡（`horizontal`，图左 40% + 右侧信息托盘，用于手机我的群组等
  列表场景）、搜索/关系等非图片列表行、详情页 hero/封面（已是覆盖式）。

### 17.2 结构与几何

- 图片 `object-cover` 铺满整卡；所有内容卡（`MediaCard` / `UserCard` / `AdminModuleCard`）统一同一套卡面契约：**圆角 `rounded-lg`(20)**（鸿蒙 `SHAPE.CARD`）+ **`bg-surface-island` 卡面** + **`shadow-xs` 常驻微投影** + **1px `ring-border-strong` 轮廓**；hover 走 `card-hover` 抬升并**保留 ring**（图片卡/文字卡/人物卡/群组卡表现一致，浅画布上不糊边）。
- 比例：feed 卡 `aspect-[4/5]`；网格卡（附近人/群、我的瞬间/群组、群组精选）`aspect-[3/4]`；
  同一视图只用一档。BSP 瓦片墙按布局单元铺满（登记例外）；横排 `horizontal` 紧凑卡保留两段式（例外）。
- 两层覆盖（装饰层 `pointer-events-none`，交互按钮自身可点）：
  1. **顶部默认不铺全宽遮罩**：分类/位置/多图计数/关注等徽章一律用 `media-badge`（深色强遮罩胶囊 + 白字）
     自带局部底，图片上半区保持干净；唯一例外是顶部压图作者行（`HomeFeedItem`，头像+白字昵称）——
     `MediaCard` 开启 `topScrim` 时只铺 **h-14 局部顶部遮罩**；`--cst-surface-card-scrim-top`
     其余场景仅保留给详情页 hero 等「顶部需要压图白字工具条」的局部用途；
  2. **底部遮罩** `--cst-surface-card-scrim-bottom`（高 **36%**；四段 alpha：亮 0.94/0.86/0.64/0，
     暗 0.96/0.88/0.68/0）：只承载标题/摘要（白字，≤2 行）+ 作者行 + 操作行
     （点赞/评论/收藏/分享，白色图标 + 计数）；高度不再铺到卡片中线，避免压掉图片主体；
  3. 中间保持画面干净，不叠半透明层。
- 内边距 16（移动）/ 20（平板·桌面）；feed 标题 16 semibold；网格卡 171px 宽为登记例外
  （正文 `text-sm`=12 / 作者 `text-md`=14，避免 16px 两行挤压操作行）；元信息 `text-xs`=11（非 12，
  以 `theme-registry.css` 实际刻度为准）。
- 多图：封面取首图 + 右上「1/N」计数徽章（详情页仍可看全部）。
- 无图/加载失败 fallback（**三端统一**，见 §15）：`--cst-surface-card-fallback` 135° 三段渐变底 + 边缘
  `border-strong` 轮廓（浅画布上不糊边），降级面上不压白字；**纯文字瞬间**走「文字优先海报」——正文用
  `text-primary` 居中排版，引号作为**卡面水印**（accent 8%，与鸿蒙 `CardFallbackBackground(QUOTE)` 同构），
  不再在正文上方叠前景彩色引号（与正文抢视觉重心）；无正文时用居中图片水印图标提示「此处本应有图」。
  `MomentCard` / `HomeFeedItem` / Android `MomentCard` / 鸿蒙 `MomentFeedCard` 同源，卡位保持 3:4/4:5 不变。
- 骨架屏：整卡图片占位 + 顶部作者行/底部文本条占位，与真实卡同比例、同文字位置（零位移）。
- 覆盖态按钮（`onMedia` 变体）：关注/加入/已加入/审核中等压图按钮 = 深色强遮罩胶囊 + 白字 + 白描边
  （未加入主按钮可用 accent 实底 + `text-on-accent`）；亮图/暗图都稳。

### 17.3 硬约束

- 压图文字对比度 **≥4.5:1**（像素级实测：纯白底图最坏情况下的字形区 vs 背景），亮暗双主题都要测；
  徽章一律深色强遮罩 + 白字（禁止浅玻璃底 + 白字：4.16:1 不达标）。
- 操作行热区 ≥44、纯图标按钮有 `aria-label`；整卡点击仍走覆盖按钮，行内动作抬 z 序可点
  （沿用 `NearbyImageCard` 既有「覆盖按钮 + auto-lift」模式，不得嵌套交互元素）。
- 点赞/收藏等**状态**不依赖色相：填充形状 + 白色描边共同表达（色弱可辨）。
- 新增 scrim/fallback token 必须三主题 × 明暗齐备（前端 `themes/*.css`；鸿蒙 6 套 palette 同值），
  其余颜色一律走 token，禁止页面内写 rgba。
- 对比度实测方法：卡内封面替换纯白 data-URI（最坏情况）→ 元素「有字/无字」两帧原子截图取字形区 →
  按 WCAG 逐像素算 min/P5，全部 ≥4.5:1 才算通过。基线：全局最低 4.81（附近群组群名 light）；
  顶部作者行必须用「三段 0.86/0.64@40%/transparent + 高 128」遮罩，实测昵称 7.47/时间 4.89（light）、
  7.69/5.04（dark），全项达标。
- 触控：操作行图标 18px + `hit-slop` → ≥44；覆盖按钮热区同样 ≥44。

---

## 18. 选中态不得仅依赖颜色（TabBar / TabsPillGroup）

**选中态不能只靠颜色区分**（色弱/色盲用户不可辨）。所有「有选中态」的控件必须同时
提供**非颜色线索**（形状 / 图标 / 字重 / 下划线 / 位置）：

| 形态 | 选中态要求 |
|---|---|
| `segmented`（分段控制器：首页「为你推荐/正在关注」、设置明暗、登录模式） | accent 实底胶囊 + **✓ 图标**（`Check` / `AppIcon.CHECK`，12–14px）+ **font-semibold**；未选中 normal |
| `pills`（筛选/分类胶囊） | accent-soft 底 + accent 字 + **font-semibold** |
| `underline`（页级两态切换） | **下划线**（2px accent）+ **font-semibold** + 主文字色 |

- ✓ 图标与文字 gap 4；图标尺寸不得盖过文字；有 swatch/icon 的分段项仍加 ✓（不挤时可放文字后）。
- 验收：强制灰度（`filter: grayscale(1)`）截图中，选中项必须仍一眼可辨；两端（web / 鸿蒙）同口径。

**轨道几何（三端统一，`segmented` 专用；`pills` / `underline` 不适用）**

| 项 | 规格 | 落点 |
|---|---|---|
| 轨道高 | 34（内容高） | Web `h-[34px]`（`TabBar.svelte`）/ Android `Dimens.tabBar` / 鸿蒙 `COMPONENT.SEGMENTED_TRACK_HEIGHT`；设计稿 `755:22`、`755:82` |
| 选中块 | **填满轨道内高，不留纵向内距**——按钮与外框等高，中间只隔一层发丝描边 | 三端 segmented 容器 padding 为 0；鸿蒙 `TabsPillGroup` 不再有 `pillFill` 开关 |
| 外框描边 | Web `ring-1`、鸿蒙 hairline（描边占布局，外框视觉高 = 34 + 2）；Android 与设计稿轨道无描边 | 不新增档位，沿用既有发丝描边 token |
| 触控热区 | 轨道只有 34，纵向外扩到 ≥44：Web `hit-slop-y-44`、鸿蒙 `responseRegion`、Android 外层 Box `wrapContentHeight(unbounded) + heightIn(min = minTouchTarget)` | 视觉尺寸不变，只扩命中区 |
| 验收 | 取数：Web `getBoundingClientRect`（轨道与选中块高度相等）、Android `uiautomator dump`、鸿蒙 `uitest dumpLayout`（选中块高 = 34vp、外框 = 36vp） | 三端同页同条件截图并排 |

- **设计稿同步（C58）**：01 规范页 `Tabs/Pills`（`1268:104114`，共享轨道 segmented 结构）选中块填满 34 高（97.33×34 r17，三列 gap 4）、✓ 14×14 置于选中文字右侧 gap 4、未选中 Regular(400)；117 屏 7 处 segmented 选中项 ✓ 同步移至文字右侧；旧插件 `figma-runtime.js` 同步重建（SPEC 108 屏 5 处 segmented 核对均已 ✓ 右侧）；由第 27 条门禁 `audit-segmented-selection.js`（`segmented-selection`）锁定。
  **平台差异（登记）**：Web 分段 ✓ 以 `absolute right-3` 固定段尾（标签居中不跳动；按源码尺寸 108px 段 gap≈4px、158px 段≈29px），Android / 鸿蒙 / Figma 为「文字 + gap 4 + ✓」组居中；三端 ✓ 均在文字右侧，暂不强行统一 Web 布局。

---

## 19. 内容岛（Content Island）

**背景**：页面不要明显的边界。页面级/壳层不画框；开放页面的**内容分组**统一为「软岛」：
无描边、表面色 + 轻投影 + 圆角 20 分层——设置/通知/关系/搜索/个人中心不再是一格一格的框，
而是若干安静的浮起内容块。

### 19.1 形态（强制）

| 项 | 值 |
|---|---|
| 容器 | `bg-surface-island` + `shadow-xs` + `rounded-lg`(20)，**无 border** |
| 内边距 | `p-2`(8)；行 hover/focus 填充离岛边 ≥8 |
| 行 | 行背景透明，行间 `gap-y-0.5`(2px)；**不加 1px 行横线**；hover 填充 + 12 圆角 |
| 岛内元素 | chip/segmented 等用既有 `surface-subtle`/`surface-primary` 单元，不得套第二层带框卡片 |
| 例外（登记） | 弹层/Sheet、hero/封面预览、单帖卡、聊天输入条等功能/内容单元不纳入岛统一 |

### 19.2 token `--cst-surface-island`（三主题 × 明暗 6 处，必须一致）

| 组合 | 定义 | 合成到画布实测 | 岛/画布亮度比 |
|---|---|---|---|
| light | vibrant/inkwash：`color-mix(surface-primary 86%, transparent)`；**forest 覆写**：`color-mix(surface-primary 92%, text-primary 8%)` | vibrant #FDFDFE / **forest #E4E6E2** / inkwash #FAF8F2 | vibrant 1.11 / forest **1.17** / inkwash 1.06（forest 纸面主题画布与卡片同色，仅阴影不足以分层，故用 8% text-primary 提亮；岛屿文字 primary 13.11 / secondary 6.42） |
| dark | vibrant 显式覆写 `#181E2B`；forest / inkwash：`color-mix(in srgb, var(--cst-surface-primary) 94%, var(--cst-text-primary) 6%)` | vibrant #181E2B / forest #232723 / inkwash #2D3031 | 1.18–1.33（暗色阴影不可见，必须靠表面差分层） |

- registry：`--color-surface-island: var(--cst-surface-island)` → `bg-surface-island`。
- 新增主题必须同时补 light/dark 两处，`check-theme-parity` 会校验变量集合。
- 鸿蒙镜像：`ColorConfig.surfaceIsland`（显式 6 值，C48：`#DBFFFFFF / #181E2B / #E4E6E2 / #232723 / #DBFBF9F3 / #2D3031`；`AppThemeManager` 直接映射 `colors.surfaceIsland`），`ListGroup`/`SystemCard` 走同形态。

### 19.3 页面级硬线

- 页头/分区标题下**不得有 1px 硬线**（用留白 + eyebrow 分组）；页面内允许保留的只有功能线：
  聊天输入条/粘底操作条（`border-t`）、消息分栏竖线（降为 `border-subtle/40` 发丝线）、
  表格/统计行、内容单元内演示分隔。
- 每次新增页面按 §19.1/§19.3 自查，并在审计表登记「保留的功能线」。

### 19.4 按钮语言（安静化）

- 主操作：accent 实底 + `text-on-accent`（保存/接受/加入）。
- 次级/安静：`bg-surface-subtle/60` 软填底、无描边、`text-text-primary`；hover → `bg-surface-subtle` 全量；
  focus-ring / active scale 保留（编辑资料、设置、发消息、拒绝、已读、会话操作）。
- 危险：软填 danger 底 + danger 文字，保留二次确认（注销、退出登录）。
- **同级动作不得混用「描边胶囊」与「软填胶囊」**；功能边界（输入框、主题 swatch）保留。

### 19.5 例外清单（类型 / 理由 / 是否保留 1px）

| 类型 | 位置示例 | 理由 | 保留 1px |
|---|---|---|---|
| 表格行线 / 表头线 | admin 全部表格 TH/TR | 数据对齐与扫读必需 | ✅ 保留 |
| 表格外壳 / 容器框 | TABLE_WRAP | 内容分组，非功能线 | ❌ 移除 |
| 表单输入框 / select / textarea | SearchInput、admin 筛选 | 控件功能边界（可点击区域/输入态） | ✅ 保留 |
| 媒体容器（单帖大图/行卡配图/九宫格） | MomentPostBody、HomeFeedItem | 图片与背景边界靠圆角+阴影+占位即可 | ❌ 移除（圆角/阴影/focus-ring 保留） |
| Hero 封面（群详情/主页封面） | group-detail hero | 媒体 hero 例外 | ❌ 移除描边（保留圆角/阴影/占位） |
| 内容分隔发丝线 | 单帖统计/评论分隔、群详情 tab 下 | 内容分区，非卡片边界 | ✅ 保留 |
| 评论输入条 / 底部操作条 | moment detail、group detail | 功能栏 | ✅ 保留 |
| 内容 chip / badge / 筛选 pill | 标签、状态胶囊、tab pill | 内容单元边界 + 可点控件 | ✅ 保留 |
| 头像圆环 | 头像、评论头像 | 头像与背景分离的功能边界 | ✅ 保留 |
| 弹层 / Sheet / Dialog / 菜单 | overlays/*、sheets | 浮层容器 | ✅ 保留 |
| 地图桌面面板 | map/desktop/* | 功能浮层（与地图强耦合） | ✅ 保留 |
| demo-only 演示卡 | `/?demo=` 雷达/轮播演示 | 非默认用户路径，避免为改而改 | ✅ 保留（不改） |
| 举报裁决 segmented | admin/reports 弹窗 | 表单控件选中态边界 | ✅ 保留 |
| 浮动保存条 | admin/config sticky bar | 功能反馈条，去 1px 但保留阴影/模糊 | ❌ 移除 1px |
| 悬浮 Tab 容器 | 首页桌面分段器 | 浮岛，底色/投影表达 | ❌ 移除 1px |

---

## 20. 交互状态与可访问性基线

### 20.1 焦点可见（focus-visible，强制）

- 所有 interactive（按钮/链接/行/输入/自定义卡片点击区/表格行按钮）必须有可见焦点环：
  **2px accent + 2px offset**（web `ring-accent` / 鸿蒙 `focusBox`）。
- 键盘 Tab 顺序可到达；skip link 首 Tab 可见；**去描边不得连带丢焦点环**。
- 亮/暗主题都要验证；父容器 overflow/裁切不得吃掉焦点环（ArkUI 需父级 padding ≥2vp）。
- 验收：键盘 Tab 截图 + computed outline（web）/ 布局树 + 代码参数（鸿蒙）。

### 20.2 减少动态（prefers-reduced-motion，强制）

- 全局 `@media (prefers-reduced-motion: reduce)` 覆盖：位移动画/脉冲/骨架 shimmer/悬停过渡禁用
  （duration ≈0 / 单次）；透明度淡入可保留。
- web 走 `styles/theme/utilities.css` 全局规则；鸿蒙走 `MotionUtil`（`shouldReduceMotion()`），
  新增动画一律走统一入口，禁止裸写动画参数；默认（未开启）行为必须与既有完全一致。

### 20.3 hover / press / disabled

- 卡片 hover 抬升 + 图片微缩放（`card-hover`）；按钮 active scale .94–.98；行 hover 填充；
  disabled 不可点且可辨（opacity + pointer-events）；同级元素手感一致。

### 20.4 加载 / 空 / 错误态

- 首屏加载：列表/卡片优先 Skeleton；单实体/短列表可 InlineLoading（需给理由：结构轻、<1s、
  避免二次位移）。空态/错误态统一 `EmptyState` / `LoadError` + 重试；失败态不得静默转空态或复用
  `EmptyState`（C64，口径见 §21.7）；admin/长尾页一致。
- **列表到底收尾 ListEnd 口径（C65，首次显式登记几何）**：分页内容耗尽**必须**渲染 `ListEnd`（文案「没有更多了」），区分「已到底」与「加载卡住」；规格为 **11px / 行高 15 / Regular 400 / `text-secondary`（opacity 1）/ 水平垂直居中 / 上下留白 16（总高 47）**。Web `ListEnd.svelte` 用 `py-4 text-center text-xs text-text-secondary`（原 `py-6` 上下 24 → 16；`text-xs` 字号 11px、Tailwind 默认行高≈14.67，与 15 差 0.33px）；Android `States.kt` `ListEnd`（`bodySmall`=11/15、`Spacing.lg` 上下 16、`textSecondary`）与鸿蒙 `ListEnd.ets`（`FONT.SIZE.XS` 11 / `textLineHeight=15`、`SPACING.LG` 上下 16、`textSecondary`）已 canonical 不改；Figma 17 屏「没有更多了」节点由 `h=62.7 / 行高 14.7 / alignV TOP`（文字贴顶、下方 48 空白）修为 `h=47 / 行高 15 / alignV CENTER`，01 规范页新增 `List End` 组件（**240×47 为首次登记新规格**：内文 192×15 @(24,16) 11/15 Regular `text-secondary` 居中）；Web 由第 22 条规则 `list-end-spacing` 锁定、Figma 由第 31 条门禁 `list-end-bindings` 锁定。平台范围：仅对齐收尾提示几何与颜色，不改四态语义/文案（空 `EmptyState` / 加载 `InlineLoading` / 失败 `LoadError` / 到底 `ListEnd`），不宣称行高完全逐像素一致（Web≈14.67 vs 端上/Figma 15）。
- **分页行内加载 InlineLoading 口径（C66，首次显式登记几何）**：分页「加载更多… / 加载更早消息…」加载中必须走行内横向样式——**16px 旋转环 + 11px/行高 15 `text-secondary` 文案 + 间距 8 + 上下留白 16（总高 48，整行水平居中、无卡片/无投影）**。Web `InlineLoading.svelte` 新增向后兼容的 `inline` 布尔 prop（默认页面级 `flex-col gap-3 py-20` + 28 环 + 12 文案、`compact` 弹层档 `flex-col gap-2 py-6` + 20 环 + 11 文案均保留）；4 处分页调用（`nearby/moments` / `nearby/groups` / `nearby/people` 的「加载更多…」与 `ChatMessageList` 的「加载更早消息…」，去掉 `py-3` 覆盖）改用 `inline`；Android `States.kt` `InlineLoading`（`Dimens.iconXs` 16 / `bodySmall` 11/15 / `Spacing.sm` 8 / 上下 `Spacing.lg` 16）与鸿蒙 `EmptyState.ets` `LoadingMoreIndicator`（`ICON_SIZE_XS` 16 / `XS` 11/15 / `SPACING.SM` 8 / 上下 `SPACING.LG` 16）已 canonical 不改；Figma 01 规范页 33 个组件无 Inline Loading；117 屏可见文本探针仅管理后台-审计「加载更多」操作文案（`1299:4408`，非加载态），未发现行内加载态文案实例，不改稿。**范围**：仅分页加载 4 处对齐；其余 29 处页面级/弹层/搜索加载保留既有 `default` / `compact` 形态，不在本轮口径内（页面级加载三端各自实现，不宣称一致）；由第 23 条规则 `inline-loading-pagination` 锁定。
- **页面级加载 InlineLoading 默认档口径（C67，首次显式登记几何）**：单实体/短列表页面级加载使用默认档——**24px 旋转环 + 11px/行高 15 `text-secondary` 文案 + 间距 12 + `py-20`（Web 页面级呼吸，与 EmptyState/LoadError 同平台约定；端上上下 32 登记为平台差异）**。Web `InlineLoading.svelte` 默认档由 `spinner size-7`（28）+ `text-text-secondary text-sm`（12）改为 `spinner size-6`（24）+ `text-text-secondary text-xs`（11），三档文案统一 11px；`gap-3`（12）与 `py-20` 保留；`inline` 分页档（16 环 + gap 8 + `py-4`，C66）与 `compact` 弹层档（20 环 + `py-6`，仅 share 解析弹层 1 处）不变；28 处默认档调用（页面级/弹层/搜索）源不变自动生效，4 处 inline + 1 处 compact 零改动。Android `States.kt` `LoadingState`（`Dimens.iconMd` 24 + `bodySmall` 11/15 + `Spacing.md` 12 + 上下 `Spacing.xxl` 32）与鸿蒙 `SystemLoadingView`（`LOADING_GLYPH_SIZE` 24 + `FONT.XS` 11/15 + `SPACING.MD` 12 + 上下 `SPACING.XXL` 32）已 canonical 不改；Figma 01 规范页 33 个组件无 Inline Loading、117 屏可见文本探针仅 1 处管理后台-审计「加载更多」操作文案（非加载态），不改稿。**范围**：仅对齐默认档环形尺寸与文案字号；Web `py-20` vs 端上 32、`compact` 弹层档与搜索场景的组件选型不在本轮口径内（不宣称完全一致）；由第 24 条规则 `inline-loading-page` 锁定。
- 回归基线：39 页 0 console error / 0 横向溢出 / h1=1。

### 20.5 语义结构规则（axe-core 基线）

自动化基线：axe-core 4.10.2（`frontend/node_modules/axe-core/axe.min.js`，经 `agent-browser --init-script` 注入；`bun run audit:a11y` 即全量跑）；
验收目标 **0 serious / 0 critical**。规则：

- **整卡可点**：卡片根不得持 button/aria-label + 内层交互（nested-interactive）；用「覆盖按钮（承载点击/键盘/aria）
  + 行内动作 auto-lift」模式（NearbyImageCard / HomeFeedItem / ListItem 均用此模式）。
- **列表语义**：`role=list` 的直接子节点必须是 `role=listitem`（自定义行也要补）；`role=listitem` 上不挂 `aria-label`，
  名称由覆盖按钮或可见文本承载。
- **定义列表**：`dl` 只能直接包含 `dt/dd`；指标组/统计组用 `div role=group`（MetricRow 即此实现）。
- **aria-prohibited**：无 role 的 `div` 不得挂 `aria-label`；用可见文本 / `sr-only` 文本 / 覆盖按钮承载。
- **地标**：每页有 `main`（登录/注册/错误页也要），必需 landmark 不重复；`lang` 正确。
- **可滚动区域**：可滚动且非键盘可达的容器（如 admin config 的 `pre`）加 `tabindex=0` + `role=region` + `aria-label`。
- **图片**：装饰图 `alt=""` + `aria-hidden`；内容图 alt 提供信息，避免与相邻文本重复（image-redundant-alt）。

### 20.6 按钮尺寸与形状口径（C68，首次显式登记跨端口径）

- **SystemButton 三档几何（canonical = 鸿蒙 `SystemButton.ets` / Android `Dimens`）**：**SM 32 / MD 42 / LG 48；文字 SM 12、MD 与 LG 14 Medium；横向内距 12 / 16 / 20；形状全胶囊（r = 高 / 2）**。
  - Web `frontend/src/components/ui/button.svelte`：`SIZES` 由 `sm: 'h-8 px-3 text-sm'` / `md: 'h-10 px-4 text-sm'` / `lg: 'h-11 px-5 text-sm'`（32/40/44 全 12 字号）改为 `sm: 'h-8 px-3 text-sm'`（32/12）、`md: 'h-10.5 px-4 text-md'`（42/14）、`lg: 'h-12 px-5 text-md'`（48/14）；**Web 保留「按钮语言两派」`shape` API**（`rect` 16 页面动作默认 / `pill` 行内 chip `rounded-full` + `text-xs`，`SHAPES[shape]` 排在 `SIZES[size]` 后仍压过尺寸档字号），与 SystemButton 胶囊为登记平台差异，不改默认 shape；由第 25 条规则 `button-size-geometry` 锁定（红基线 4 → 0）。
  - Android `SystemButton.kt`：高度/字号/内距已对（`ButtonSize` SM 32/12、MD 42/14、LG 48/14；`Dimens.buttonSm = 32.dp` / `buttonMd = 42.dp` / `buttonLg = 48.dp`），形状由 `AppShapes.compact`（16 圆角，与文档口径不符）改为 `AppShapes.pill`（`.clip` / `.background` / secondary `.border` 全部胶囊），focus ring `hotSpotFocusRing(cornerRadius = (height ?: size.height) / 2)`；由 `checkCrossPlatformControlSurfaces()` 断言锁定（红基线 5 → 0）。
  - Figma 15 个 Button 组件（`Button/{primary,secondary,soft,ghost,danger}/{SM,MD,LG}`）：130×32/42/48、底矩形圆角 ≥ 高/2（胶囊）、文案字号 12/14/14 Medium、水平垂直居中；原 5 个 MD 组件文案字号 13（越级档）改为 14 并重新居中，由第 32 条门禁 `button-geometry-bindings` 锁定（红基线 5 → 0）；旧插件 `figma-runtime.js` 同步 `sizes` 为 `[['SM',32,12],['MD',42,14],['LG',48,14]]` 并重建 `code.js`。
  - **范围**：只锁 SystemButton/Button 的尺寸/字号/内距/胶囊形状与居中；Web 两派 `shape`（`rect`/`pill`）与 secondary 投影、Android 无投影等既有登记差异不在本轮内，不宣称四端按钮完全同形；117 屏按钮为扁平节点，不改屏内实例。

### 20.7 Input 族内距与字号口径（C69，首次显式登记跨端几何）

- **表单输入（43 高 / 16 圆角 / 字号 14）**：横向内距 **12**（左内距 12）；Web `forms/Input.svelte` 默认 `shellPadding` `px-4 py-2.5`（16）→ `px-3 py-2.5`（12）；`forms/Select.svelte` field 默认同改 `px-3 py-2.5`（同页输入/下拉文字左轴对齐）；`density="compact"` 39px 档保留 `px-3.5 py-2`（14）为 Web 专有紧凑档（端上无 compact 变体，登记平台差异）；Android `SystemInput.kt` `.padding(horizontal = Spacing.md)`（12）、鸿蒙 `SystemInput.ets` 非 pill 返回 `SPACING.MD`（12）已 canonical；Figma `Input/{default,focus,error,disabled}` 4 组件文案字号 13（越级档）→ 14、左内距 14 → 12、y 12 → 13（43 高内垂直居中，cyOff 0），由第 33 条门禁 `input-geometry-bindings` 锁定（红 `components:4 checked:4 violations:4 reasons:12` → 绿 0）。
- **多行输入 Textarea**：内距 **横 12 纵 6**；Web `forms/Textarea.svelte` 壳 `px-3.5 py-3`（14/12）→ `px-3 py-1.5`（12/6）；Android `SystemTextArea.kt` `.padding(horizontal = Spacing.md, vertical = Spacing.sm2)`（12/6）与鸿蒙 `SystemTextArea.ets` `left/right SPACING.MD` + `top/bottom SPACING.SM2`（12/6）已 canonical；**高度**：Web 由 `rows`/`minHeightClass` 决定、端上最小 `INPUT_HEIGHT × 3 = 129` / 最大 `215`，登记为平台差异（不宣称高度一致）。
- **搜索输入 SearchInput**：胶囊 39 高横向内距 **14**（Web `px-3.5 py-2`、Android `SearchInput.kt` `Spacing.md3`、鸿蒙 `SystemInput pill` `SPACING.MD3`，三端代码一致；旧文档「横向内距 12」更正为 14；表单输入仍 12，两派不互换）。
- **范围**：只锁 Input 族内距/字号与 Figma 4 组件排版几何；不改表面/描边状态（C52）、不改圆角/高度档、不改 SearchInput 胶囊 39 高与 Web 专有 compact 档、不改 Textarea 高度策略；117 屏内扁平输入节点未改。Web 由第 26 条规则 `input-field-geometry` 锁定（红 6 → 0），跨端 `checkCrossPlatformControlSurfaces()` 扩展断言（Web 3 项 + Android/鸿蒙 canonical，红 3 → 0），Figma 由第 33 条 `input-geometry-bindings` 锁定。

### 20.8 开关 Toggle 滑块几何口径（C70，首次显式登记跨端几何）

- **轨道 50×28 + 滑块 22 + 边距 3px 对称**：上下边距 = on 右距 = off 左距 = (轨道高 − 滑块高) / 2 = **3**（01 规范页动效示意 52×32 + 24 滑块同公式 = 4，已对称）。Web `forms/Toggle.svelte` 默认 `width 50` / `thumbOffset 25`（on `left: 1.5625rem` 右距 3；off `left: 0.1875rem` 左距 3，`top: 0.1875rem`），原 on 23（右距 5）/ off 2（`0.125rem`）不对称已修；`compact` Web 专有 48×28 档 `thumbOffset 23`（on `1.4375rem`，右距 3）/ off 3 同规则（仅 `CreateGroupSheet` / `GroupSettingsSheet` 4 处使用，端上无 compact 变体，登记平台差异）；鸿蒙 `SystemToggle.ets` `TRACK_WIDTH 50` / `TRACK_HEIGHT 28` / `THUMB_SIZE 22` / `THUMB_MARGIN 3`（on `50 - 22 - 3 = 25` / off 3）已 canonical；Android 使用 M3 `Switch`（`hotSpotSwitchColors()` 由跨端门禁锁定配色，几何为 Material 平台组件，登记平台差异）；Figma 117 屏 4 屏 20 个屏幕开关（管理后台-配置 12 + 设置 8：19 on + 1 off）修正为对称边距 3（on 左 23→25 / 右 5→3；off 左 2→3 / 右 26→25），01 规范页 2 个动效示意已对称不改。
- **范围**：只锁 Toggle 滑块对称内距（纵向 + 状态侧边距）；不改配色绑定（C57）、不改轨道/滑块尺寸档、不改 Web compact 48×28 档、不改 Android M3 Switch 几何。Web 由第 27 条规则 `toggle-thumb-geometry` 锁定（红 4 → 0；探针 2）；Figma 由第 29 条门禁 `switch-toggle-bindings` 扩展内距断言（红 20 开关 / 20 条 → 0；22 开关 0 违规）。

### 20.9 状态药丸（Badge status 档）几何口径（C71，首次显式登记跨端几何）

- **状态药丸 = 20 高 / 11px Medium / 横向内距 10 / 全胶囊 / 水平垂直居中**（文字上下各 4.5 居中）：用于举报状态/类型（`/admin/reports`、`/me/reports`）与分享可用性状态（`/me/shares`）。canonical = Web `Badge size="status"`（`h-5 px-2.5 text-xs` + `font-medium rounded-full leading-none`，3 处消费）+ Figma 117 屏 39 个状态药丸（管理后台-举报 33 + 我的举报 3 + 我的分享 3：20h / 11fs / 500fw / 胶囊 r≥10 / 左右内距 10 / 上下 4.5 居中）+ 鸿蒙 `MyReportsPage`（`Row` `height(SPACING.LG2)` 20 + `FONT.SIZE.XS` 11 + `WEIGHT.MEDIUM` + `padding MD2` 10 + `RADIUS.FULL` + 居中）。
- Android `Badge.kt` 新增 `BadgeSize.STATUS(20.dp, Spacing.md2, Tokens.FontSize.xs)`（原仅 SM 20/横 8/10 字 与 MD 24/横 10/11 字）；`ReportsScreen.kt`（我的举报状态）与 `MySharesScreen.kt`（已撤销 / 有效期至 / 长期有效 3 个可用性状态药丸；类型标签保持 SM）改用 `size = BadgeSize.STATUS`。
- 鸿蒙 `MySharesPage.ets` 状态药丸由 `Text`（`XS2` 10 / `padding SM2` 6 / 上下 `XS` 4 ≈ 18 高）改为 `Row` 20 高 + `FONT.SIZE.XS` 11 + `lineHeight(textLineHeight(11))` + `padding MD2` 10 + `RADIUS.FULL` + 居中（与 `MyReportsPage` 同构）。
- **不变**：Badge `sm`（20 高 / 10 字 / 横 8；Figma 117 个 20/10 标签）、`md`（24 高 / 11 字 / 横 10；Figma 18 个 24/11 徽章）、`author`（28×16 / 10px）已四端对齐不改；配色/字重绑定（C59）不改；117 屏画布不改（39 状态药丸已 canonical）。
- **范围**：锁状态药丸几何（20 高 / 11px Medium / 横 10 / 胶囊 / 垂直居中）；Android 与鸿蒙由跨端 `checkCrossPlatformControlSurfaces()` C71 断言锁定（红 6 → 0；Web Badge status 档 + 鸿蒙 MyReportsPage 已 canonical 一并锁定）；Web 由第 28 条规则 `badge-status-geometry` 防漂移锁（探针 2）；Figma 由第 28 条画布门禁 `badge-bindings`（C59 扩展）锁定 `statusPills 39`（探针 39 条）。

### 20.10 列表骨架 ListSkeleton 几何口径（C72，首次显式登记跨端几何）

- **几何同源（canonical）**：行内上下 12、前导圆 36/40/44/48（默认 40）、文本列「主条高 14 · 宽 55% + 次条高 11 · 宽 35%」、条间距 **8**、条圆角 **12**（`RADIUS.SM`）。Web `data-display/SkeletonList.svelte`（`px-4 py-3`、`leading` 默认 40、文本列 `gap-2` 8、主条 `height: 0.875rem; width: 55%`、次条 `height: 0.6875rem; width: 35%`、`rounded-sm` 12）已 canonical 不改；鸿蒙 `components/states/ListSkeleton.ets` 文本列 `Column({ space: SPACING.XS })`（4）→ `SPACING.SM`（8）、次条 `blockWidth: '34%'` → `'35%'`；行内上下 `SPACING.MD` 12、前导 `AVATAR_SIZE.SMALL` 40、头像列间距 `SPACING.MD` 12、条圆角 `RADIUS.SM` 12 已一致。Android 无列表骨架原语（行式列表等待用 `LoadingState`，卡片墙用 `CardGridSkeleton`），登记平台差异。
- **范围**：只锁列表骨架文本条几何（条间距 8 / 主条 14·55% / 次条 11·35% / 圆角 12 / 前导圆档位 36/40/44/48 默认 40）；不改脉冲（`--cst-motion-skeleton 1500ms ↔ DURATION_SLOW`）、不改骨架行横向布局与行间距（Web 行 `px-4 py-3`、相邻行 24；鸿蒙外层 gutter 16 + 行内 12、行间 8 + 12 + 12 = 32，为既有列表壳差异）、不改卡片墙 `CardGridSkeleton`。Web 由第 29 条规则 `skeleton-list-geometry` 防漂移锁（探针 3）；跨端 `checkCrossPlatformControlSurfaces()` C72 断言锁定 Web + 鸿蒙（红 4 → 0）；Figma 画布无骨架组件/屏，不改稿（画布门禁仍 33 条，未重跑）。

### 20.11 未读数字徽章 UnreadBadge 几何口径（C73，首次显式登记跨端几何）

- **未读数字徽章 = 20 高 / min-w 20 / 横向内距 8 / 10px Semibold 600 / 全胶囊 / 水平垂直居中 / tabular-nums / max 99 截断（99+）**：canonical = Web `shared/UnreadBadge.svelte`（`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-2 text-xxs font-semibold leading-none tabular-nums`，`count > max ? `${max}+` : String(count)`，`variant` accent/inverse；消费 ChatListItem / NavTab / SidebarNavItem / ActionIconButton / MapFilterMenu）+ Figma 117 屏 **79** 个未读数字徽章（底部 Dock / 侧栏 / 消息行 / 管理后台等：20 高 / 10px **Semibold 600** / 胶囊 / 左右内距 8.3–9.3 / 垂直居中；原 400 → 600）。
- Android `Badge.kt` 新增 `UnreadBadge(text, modifier)`：`height(20.dp)` + `defaultMinSize(minWidth = 20.dp)` + 横 `Spacing.sm` 8 + `Tokens.FontSize.xxs` 10sp（lineHeight 10sp）/ `FontWeight.SemiBold` / `fontFeatureSettings = "tnum"` / accent 实底 + textOnAccent；`MessagesScreen.kt` 会话行未读徽章由 `Badge(SOLID, SM)`（10sp Medium 500）改为 `UnreadBadge(text = if (unread > 99) "99+" else ...)`。
- 鸿蒙 `SystemBadge.ets`（Dock / 侧栏 / 桌面导航）由 `Text`（10fp **Medium 500** / 横 `SM2` 6 / 上下 1 ≈ 12 高）改为 `Row`（`Text` 10fp Semibold 600 / lineHeight 10 / `minFontScale 0.8`；`Row` `minWidth`/`height` 20 `LAYOUT.UNREAD_BADGE_SIZE` / 横 `SPACING.SM` 8 / `RADIUS.FULL` / `justifyContent/alignItems Center` / accentBackground 底 + accentText 字）；`MessagePage.ets` 会话行未读徽章字号 **11 → 10**（`FONT.SIZE.XS` → `XS2`，lineHeight 同步 10），其余（20 高 / min 20 / 横 8 / Semibold 600）已一致；`dotOnly` 8×8 纯红点分支保留。
- **范围**：只锁未读数字徽章几何/字号/字重（20 高 / min-w 20 / 横 8 / 10px Semibold 600 / 胶囊 / 居中 / tabular-nums / 99+ 截断）；Figma 屏内固定宽 23.5（左右内距 8.3–9.3）vs Web 内容自适应 `min-w 20 + px-2`（"1" ≈21 / "6" ≈23）登记为写法差异；不改 Figma 通知中心筛选 tab 16 高计数胶囊（24×16，属 TabBar 计数 chip 非 UnreadBadge）与 24 个空文本纯点（16/18 圆点，dot 语义）；不改 Android 页头通知红点（8dp dot）/ 鸿蒙 `dotOnly` 纯红点；不改 `Badge` 尺寸档（C59/C71）。Android 由跨端 `checkCrossPlatformControlSurfaces()` C73 断言锁定（红 13 → 0）；Web 由第 30 条规则 `unread-badge-geometry` 防漂移锁（探针 4）；Figma 由第 34 条门禁 `unread-badge-geometry` 锁定（79 个，红 79 → 0）。

### 20.12 分段控制器 SegmentedTabs 几何口径（C74，首次显式登记跨端选项间距与 ✓ 几何）

- **轨道 34 高 / 选中块填满轨道高 / 选项间距 4 / ✓ 14×14 居中于轨道 / 文字与 ✓ 间距 4**（n 等分选中块宽 = (轨道宽 − 4×(n−1)) / n）：canonical = Figma 01 规范页 `Tabs/Pills`（300×34、97.33×34 选中块 gap 4、✓ 14×14 与文字间距 4）+ 117 屏 7 处 segmented（首页信息流 ×4 移动/桌面/水墨 220/384 轨、设置 ×3 310/320 轨，全部 gap 4、✓ 14×14、文字→✓ gap 4）+ Web `TabBar.svelte` segmented（`grid h-[34px] grid-flow-col auto-cols-fr gap-1` 4px、✓ `size-3.5` 14px 绝对定位 `right-3`——绝对定位布局为 C58 登记平台差异）。
- Android `Tabs.kt` `SegmentedTabs`：`Row(horizontalArrangement = Arrangement.spacedBy(Spacing.xs))` 选项间距 0 → 4；`Check` 图标 `Modifier.size(12.dp)` → `Modifier.size(Dimens.icon2xs)`（14）；`Spacer(Spacing.xs)` 4 已一致。
- 鸿蒙 `TabsPillGroup.ets`：segmented 非末项 Column `.margin({ right: SPACING.XS })`（0 → 4）；Tab 内 `Row({ space })` segmented 用 `SPACING.XS` 4（原 `SM2` 6；pills/换行保持 6）；✓ `ICON_SIZE_2XS` 14 已一致。
- **不变**：文案字号不统一锁定 —— Web `TabBar` `size="sm"` 11 / `size="md"` 12、Figma 移动 11 / 平板·桌面·设置 12、Android/Harmony 恒 12，登记为既有平台/断点差异；Web ✓ `absolute right-3` vs 端上/Figma 行内 gap 4（C58 登记）；不改 `pills` / `underline` 变体间距与 ✓ 显示规则（`text` 变体计数胶囊与标签间距由 C75 改为 4，见 §20.13）；不改轨道配色/字重（C58）。
- **范围**：只锁 segmented 选项间距 4、✓ 14×14、文字与 ✓ 间距 4（Figma 规范组件 + 7 屏）；Android/Harmony 由跨端 `checkCrossPlatformControlSurfaces()` C74 断言锁定（红 7 → 0）；Web 由第 31 条规则 `segmented-tab-geometry` 防漂移锁（探针 4）；Figma 由第 27 条画布门禁 `segmented-selection`（C58 扩展）锁定（选中块宽容差 1.5→0.8、✓ 框 14、文字→✓ gap 4；探针 TRACK_GAP 6 / CHECK_GAP 8 → 8 违规 / 9 条）。

### 20.13 通知中心筛选 tab 计数胶囊几何口径（C75，TabBar text 变体）

- **筛选 tab 计数胶囊 = 24×16（min-w 24 · h 16）/ 横向内距 8 / 10px Regular 400 / 行高 16 / 全胶囊 / accent 实底 + text-on-accent / 水平垂直居中 / 与标签间距 4**：canonical = Figma 117 屏通知中心 3 屏 + 3 深色对照稿共 6 个 `BadgeBg`（23.5×16 r9999、accent-default 底 + text-on-accent 字、Inter Regular 10px 行高 16、左右内距 8.3/8.2、与左侧 12px「全部」字形（24）间距 4）。Web `TabBar.svelte` `variant="text"` 计数 span 改 `inline-flex h-4 min-w-6 items-center justify-center rounded-full bg-accent-default px-2 text-[10px] leading-4 font-normal text-text-on-accent`（原 `px-1.5` 横 6 ≈18 宽、字重继承按钮选中 600 → 显式 Regular 400）；Android `NotifyScreen.kt` 计数 Box 由 `padding(horizontal = 5.dp, vertical = 1.dp)` + `labelSmall`（11sp Medium 行高 15 → ≈17 高 / 16.5 宽）改 `height(16.dp)` + `defaultMinSize(minWidth = 24.dp)` + `padding(horizontal = Spacing.sm)` 8 + `TextStyle(fontSize = Tokens.FontSize.xxs.sp, lineHeight = 16.sp, fontWeight = FontWeight.Normal)`；鸿蒙 `TabsPillGroup.ets` text 变体计数 `Text` 由 `padding({ left: 5, right: 5, top: 1, bottom: 1 })`（≈14 高 / 15 宽）改 `lineHeight(16)` + `height(16)` + `constraintSize({ minWidth: 24 })` + 横 `SPACING.SM` 8 + `FONT.WEIGHT.REGULAR` + `textAlign(Center)`，Row 间距在 segmented/text 均用 `SPACING.XS` 4（text 原 `SM2` 6）；标签字号/字重与 pills/underline/segmented 变体不变。
- **范围**：只锁筛选 tab 计数胶囊几何/字号/字重（24×16 / 横 8 / 10px Regular 400 / 行高 16 / 胶囊 / accent 实底 / 与标签间距 4）；不改 Figma 画布（6 个胶囊已 canonical，仅新增只读门禁）；不改 TabBar 标签字号/字重（Web 12 semibold 选中 vs Figma 500 登记既有差异）、不改 pills/underline/segmented 变体间距（C74 segmented 4 / pills 与换行 6）、不改未读数字徽章（C73 20 高 / 600）。Android/Harmony 由跨端 `checkCrossPlatformControlSurfaces()` C75 断言锁定（红 14 → 0）；Web 由第 32 条规则 `tab-count-badge-geometry` 防漂移锁（红 2 → 0；探针 2）；Figma 由第 35 条画布门禁 `tab-count-badge-geometry` 锁定（6 个，0 违规；探针 6 违规 / 24 条）。

### 20.14 页头通知铃铛未读徽标几何口径（C76，ActionIconButton / HeaderIconButton / HomePage）

- **页头铃铛未读徽标 = UnreadBadge（20 高 / min-w 20 / 横向内距 8 / 10px Semibold 600 / 全胶囊 / accent 实底 + text-on-accent / 99+ 截断）/ 右上角外扩 4**：canonical = Figma 页头右上角通知铃铛徽标共 **39** 个（移动 2 + 平板 2 + 桌面 35，含深色对照稿：23.5×20 r9999、accent-default 底 + text-on-accent 字、10px Semibold 600、左右内距 8、距铃铛按钮右上角外扩 4）+ Web `ActionIconButton.svelte`（`badge > 0` 时 `<span class="absolute -right-1 -top-1 z-1"><UnreadBadge count={badge} /></span>`；HomeMobile / HomeTablet / DesktopLayout 均传 `badge={unread.notify}`）。
- Android `PageHeader.kt` `HeaderIconButton`：由「固定 8dp `colors.danger` 红点、忽略 `badgeCount` 数值」改为外层不裁剪容器 + 内层 44 圆钮（保留点击/焦点环），`badgeCount > 0` 渲染 `UnreadBadge(text = if (badgeCount > 99) "99+" else badgeCount.toString(), modifier = Modifier.align(Alignment.TopEnd).offset(x = 4.dp, y = (-4).dp))`；`HomeScreen.kt` 已传 `badgeCount = unreadTotal`。鸿蒙 `HomePage.ets`：铃铛徽标由内联 `Text`（min 16×16 / 横 4 / 10fp 600 / offset 2,−2）改为 `Row() { SystemBadge({ count: this.unreadCount.total_unread_count }) }.offset({ x: 4, y: -4 })`（复用 C73 canonical `SystemBadge`：20 高 / min 20 / 横 8 / 10fp 600 / 99+）。
- **范围**：只锁页头通知铃铛未读徽标（UnreadBadge 几何 / 10px Semibold 600 / 右上外扩 4 / 99+ 截断）；不改 Figma 画布（39 个徽标已 canonical；既有第 34 条 `unread-badge-geometry` 已覆盖 79 个数字徽标含页头铃铛）；不改 Web `ActionIconButton` 组件实现（已 canonical，仅新增契约测试与门禁）；不改 Android/鸿蒙其他未读徽标（消息 Dock / 侧栏 C73）、不改鸿蒙桌面侧栏「通知」项与顶栏结构差异（另行登记）。Android/Harmony 由跨端 `checkCrossPlatformControlSurfaces()` C76 断言锁定（红 10 → 0）；Web 由第 33 条规则 `action-icon-badge-anchor` 防漂移锁（探针 4）；Figma 由第 34 条 `unread-badge-geometry` 既有覆盖（页头 39 个徽标 0 违规；suite 35 条不变未重跑）。

### 20.15 在线状态点档位口径（C77，收敛鸿蒙自适应第四档）

- **在线状态点 = 固定三档 sm 8 / md 10 / lg 12（贴头像右下角，默认贴角；身份卡内缩 4）**：canonical = Web `data-display/OnlineDot.svelte`（`sizeMap = { sm: 8, md: 10, lg: 12 }`，`absolute bottom-0 right-0` 贴角，2px `border-strong` + `surface-primary` 描边环，`status-online` 底）+ Figma 117 屏头像角标在线点 **25** 个（移动 6 / 平板 6 / 桌面 13：10×10 与 12×12 两档，`status-online` 实心、无描边，贴角或内缩 4）。调用点档位：会话页头私聊头像 = sm 8（`ChatView.svelte`）、会话列表行 = md 10（`ChatListItem.svelte`）、身份卡 = lg 12 + 内缩 4（`IdentityHero.svelte` `bottom-1 right-1`）、附近的人卡 = 12（`UserCard.svelte` `size-3`）、搜索结果行 = md 10、在线条 = lg 12、群成员行 = md 10。
- 鸿蒙 `SystemAvatar.ets`：**删除 `avatarSize * 0.28` 自适应分支**（旧行为让 68px 资料头像得到 19vp 圆点、44px 头像得到 12.3vp，且引入未登记的第四档，违反「近邻档位一律归并」）；改为 `onlineDotSize > 0 ? onlineDotSize : ONLINE_DOT_LG(12)` 固定档；新增 `ONLINE_DOT_SM: 8` 档位（此前只有 MD 10 / LG 12）与 `onlineDotInset` 内缩 prop（`offset({ x: -inset, y: -inset })`，0 = 贴角、4 = 身份卡内缩 4）。调用点：`ChatPageHeader.ets` 会话页头 ONLINE_DOT_MD(10) → **ONLINE_DOT_SM(8)**（对齐 Web ChatView sm）；`ExternalProfileView.ets` 资料身份卡由自适应（68×0.28 ≈ 19vp）→ **ONLINE_DOT_LG(12) + onlineDotInset 4**（对齐 Web IdentityHero lg + 内缩 4 / Figma 他人主页 12 内缩 4）；`MessagePage.ets`（在线条 lg 12、会话行 md 10）与 `UserCard.ets`（卡 lg 12、行 md 10）已与 Web 一致，不改。
- **不变**：Web `OnlineDot.svelte` 组件实现不改（已 canonical，仅补测试与门禁）；在线点底色仍为 `status-online`、2px 描边环仍为表面色；6×6 内联状态点（我的群组 / 关系 / 附近群组的在线·分组小圆点，`INDICATOR_DOT_SIZE`）与头像角标不是同一元素，不在本规则范围。
- **范围**：只锁在线状态点的**尺寸档位**（8/10/12）与**身份卡内缩 4**；Android 客户端未渲染头像在线点（数据层已有 `presence_status`，UI 无在线点原语）登记为平台差异，不在本轮新增；不改在线点底色/描边环；不改 6×6 内联状态点；不改 Web 组件实现。Android/Harmony 由跨端 `checkCrossPlatformControlSurfaces()` C77 断言锁定（红 8 → 0）；Web 由第 34 条规则 `online-dot-scale` 防漂移锁；Figma 由第 36 条画布门禁 `online-dot-geometry` 锁定（25 个角标点仅 10 / 12 两档且不压字；探针期望档改 9 → 命中 12 违规）。

### 20.16 Figma 画布「一屏一稿」与深色验证方式（C78，删除深色对照稿克隆）

- **一屏一稿**：02/03/04 三端页面在 Figma 里**每个路由只保留一张画板**（共 108 屏）。深色渲染通过切换 `HotSpot Tokens` 变量集合的 6 个模式（vibrant-light/dark、forest-light/dark、inkwash-light/dark）实现，不再另存「同路由的深色克隆画板」——克隆是 Figma 唯一能做同屏并排对照的机制，但会与浅色稿分叉（改一处漏一处），且把深色覆盖锁死在少数几屏。删除后的深色验证由三条替代路径承担：画布内逐模式复核（108 屏 × 6 模式）、代码侧主题矩阵（前端 `check:theme` + Android 跨端 token 校验 + 鸿蒙 `checkHarmonySemanticSurfaces()`）、画布门禁的逐模式对比度与变量一致性（`audit-accent-tint-contrast` 72 项 / `audit-status-tint-contrast` 72 项 / `audit-token-variable-parity` 816 项）。
- **可逆性**：需要并排对照时，跑 `scripts/design-kit/restore-dark-reference-frames.js`（幂等）即可从浅色原屏重建 9 个深色克隆（首页信息流 / 瞬间详情 / 通知中心 × 移动 / 平板 / 桌面，模式 `inkwash-dark`）；实测重建与原克隆逐节点一致、整屏渲染像素差 1/347,490。
- **门禁**：新增第 37 条画布门禁 `screen-duplication`（`audit-screen-duplication.js`）：02/03/04 页内不得出现名字含 dark 的画板、同页同路由不得有第二个画板（01 规范页 `mode/*-dark` 模式卡是内容，豁免）；108 屏 0 违规。
- **基线刷新**：删除 9 个克隆后 117 → 108 屏，5 条门禁的硬编码基线随之过期并已刷新（分段轨道 7→5、软底徽章 170→169、收尾文案 17→15、未读数字徽章 79→69、筛选 tab 计数胶囊 6→3），其余各门禁的统计量同步刷新（见 `docs/figma-design-audit.md` §七/§八）。
- **范围**：只动画布结构与门禁基线，**不改任何节点的填充/描边/文字/几何，三端代码零改动**；深色稿历史上用于「浅色看不见」的缺陷发现（如「无图降级卡浅底浅字 1.19:1」），该职责改由切模式复核 + 代码侧主题矩阵承担。

### 20.17 卡墙骨架与内容同构（C79，附近的人卡墙骨架）

- **不变量：骨架头像块尺寸 == 真实卡头像尺寸**（骨架必须与加载后内容同构，否则加载完成整卡跳变）。三端实测（C79 当时值）：Web `SkeletonFeed` namecard 头像块 `size-14`(56) ↔ `UserCard` 头像 `size={56}`；Android `CardGridSkeleton` 头像块 56dp ↔ `NearbyUserCard` 头像 56dp；鸿蒙 `CardGridSkeleton` 头像块 `AVATAR_SIZE.MEDIUM`(48) ↔ `UserCard.ets` 头像 `AVATAR_SIZE.MEDIUM`(48)。**C80 已把 Web/Android 两侧同步到 48（见 §20.18），本段数值仅为 C79 历史记录。**
- **Web「附近的人」骨架改用 namecard 变体**：原用 `variant="portrait"`（整卡图片位 + 底部两行文字条），而内容是 `UserCard`（顶栏徽章 + 头像 + 两行文字 + 底栏关注钮）—— 骨架与内容**不同构**，加载完成时整卡从「图片位」跳变为「头像 + 文字 + 按钮」。新增 `namecard` 变体按 `UserCard` 同构排布：顶栏徽章条 `h-5 w-11`(20 高) + 距离条 `h-2.5 w-5` → 头像 `size-14`(56) + 昵称条 `h-4 w-[55%]`(16 高) + 副标题条 `h-3 w-[35%]`(12 高) → 底栏标签条 `h-5 w-7` + 关注胶囊 `h-7 w-14`(28 高)；卡壳 `rounded-lg bg-surface-island p-4`（与 `UserCard` 外壳同档）。附近群组用 `variant="card"`（整卡封面 + 底部两行）与 `GroupCard`（封面图 + 覆盖文字）同构，不改。**（C80/C81 已把上述数值同步为 头像 48 / 昵称 12 / 副标题 10 / 关注胶囊 32，见 §20.18、§20.19；本段为 C79 历史记录。）**
- **待收敛（卡片本身与 Figma 的差异）**：Figma 附近的人卡（画板 `附近的人 · /nearby/people`、卡 `1299:3188`、头像圆 `1299:3196`）为**竖排**：卡内距 12 · 头像 **48×48** · 昵称 **12px** · 副标题 **10px** · 关注胶囊 **70×32**(32 高)；Web `UserCard` 为**横向**（头像左 + 文字右）：卡内距 16 · 头像 56 · 昵称 16 · 副标题 11（`text-xs` = 11px，非 12）· 关注钮 32 高（`FollowButton` pill → `Button size="sm"` 的 `h-8`，此前按 padding+行高记为「≈28」有误）；Android `NearbyUserCard` 竖排：头像 56 · 昵称 14 · 副标题 11 · 关注钮 28；鸿蒙 `UserCard` 竖排：头像 48 · 昵称 12 · 副标题 10 · 关注钮 28。关注胶囊高度已由 C81 统一为 32（Figma 人卡 70×32 / 群组卡 48×32），宽度差异（内容驱动）登记不锁；Web 卡片为横向布局而 Figma 与端上为竖排（登记为布局差异）。这些是**卡片**层面的收敛项，需逐项对齐（涉及卡片重排与视觉取舍），与本轮的骨架同构修复分开推进。

### 20.18 附近的人名片卡几何对齐 Figma（C80，头像 48 · 昵称 12 Bold · 副标题 10）

- **canonical（Figma 附近的人卡 `1299:3188`）**：头像 **48×48**（`1299:3196`）· 昵称 **12px Bold 700 / 行高 17**（`1299:3200`）· 副标题 **10px Regular 400 / 行高 15**（`1299:3201`）· 标签胶囊 **62×20**（文字 10px，`1299:3190`）· 距离文字 10px（`1299:3192`）· 关注胶囊 **70×32**（文字 11px，`1299:3202`）。
- **Web**（`components/data-display/UserCard.svelte`，仅 2 处消费：`nearby/people` 与 `nearby/shared/NearbyHubSections`）：**`isHorizontal`（2x1 宽卡）档**头像 `size={56}` → **`size={48}`**、昵称 `text-base`(16) → **`text-sm`**(12) + `font-bold``、副标题 `text-xs`(**11**) → **`text-xxs`**(10)；**默认 1x1 档本已是 48 / 12 / 10**（此前 §20.18 记为「1x1 档」有误，C82 更正）；顶栏徽章 sm(20 高) 与距离 `text-xxs`(10) 已一致。
- **Android**（`NearbyCards.kt` `NearbyUserCard`）：头像 `size = 56.dp` → **`Dimens.avatarMd`(48)**；昵称 `bodyLarge`(14) + SemiBold → **12sp / 行高 17 / Bold**；副标题 `labelSmall`(11) → **10sp / 行高 15 / Regular**；标签胶囊文字与距离 `labelSmall`(11) → **10sp / 行高 15 / Regular**。
- **鸿蒙**（`nearby/components/UserCard.ets`）：头像 `AVATAR_SIZE.MEDIUM`(48) 与副标题 `XS2`(10) 已一致；昵称由 `SEMIBOLD`(600) → **`BOLD`(700)**（对齐 Figma 700）；标签/距离 `XS2`(10) 已一致。
- **骨架同步**（C79 门禁字面量随之更新）：Web `SkeletonFeed` namecard 头像块 `size-14`(56) → **`size-12`(48)**、昵称条 `h-4`(16) → **`h-3`(12)**、副标题条 `h-3`(12) → **`h-2.5`(10)**；Android `CardSkeleton` 头像块 56dp → **`Dimens.avatarMd`(48)**。
- **仍待收敛**：Web 名片卡为**横向**排布（头像左 + 文字右）而 Figma 与端上为**竖排**；卡内距 Web 16 vs Figma/端上 12；关注胶囊**宽度**差异（Figma 人卡 70 / 群组卡 48 / 关系行 81 vs Web 约 50 / Android 约 66）属内容驱动（标签长度 + 是否带加号图标），登记不锁；高度已由 C81 统一为 32。
- **门禁**：前端新增第 36 条 `user-card-geometry`（锁 Web 名片卡头像 48 / 昵称 12 Bold / 副标题 10，并禁回退 56 / 16 / 11）；跨端 `checkCrossPlatformControlSurfaces()` C80 断言锁定三端头像 48 与昵称/副标题档位；C79 的 `card-skeleton-geometry` 与跨端 C79 断言同步为 48/12/10。Figma 画布不改（稿即 canonical，37 条门禁基线不变）。

### 20.19 关注胶囊高度口径（C81，32 高）

- **关注/回关胶囊高 32**（canonical = Figma 附近的人卡「关注」`1299:3202` 70×32、附近群组卡「加入」`1299:3013` 48×32，两处同为 32 高；关系页行内的**动作**按钮「发消息」亦为 81×32，属行内动作胶囊、与关注胶囊分属不同语义，不作为本条依据）：
  - **Web**：`FollowButton` 的 `pill` 档高度由 `Button size="sm"` 的 **h-8（32）** 承担（`pill` 只覆写横内距 `px-3.5` 与 `text-xs`，此前按 padding+行高估为 28 有误）；`wide` 档同为 32 高（横内距 16），归属「详情页宽胶囊」不变。Web 侧本轮只需把**骨架**胶囊条由 28（`h-7`）同步到 **32（`h-8`）**。
  - **Android**：新增 `Dimens.followPill = 32.dp`（不复用 `ACTION_BUTTON_HEIGHT` 类常量、不写裸 dp）；`NearbyFollowButton` 高度 28 → **32**（该控件的三处调用点——人卡 / 群组卡 / 关系页行——在 Figma 均为 32 高，故全局改为 Figma 支撑）。
  - **鸿蒙**：新增 `COMPONENT.FOLLOW_PILL_HEIGHT: 32`（**不动** `ACTION_BUTTON_HEIGHT`(28)，它同时驱动 `SystemButton` compact 与 `CardGridSkeleton` 的旧胶囊块）；`UserCard.buildFollowPill` 高度 28 → **32**；`CardGridSkeleton` 关注胶囊块同步为 32。
  - **骨架**：Web `SkeletonFeed` namecard 胶囊条 `h-7` → `h-8`；Android `CardSkeleton` 胶囊块 28 → `Dimens.followPill`；鸿蒙 `CardGridSkeleton` 胶囊块 → `FOLLOW_PILL_HEIGHT`。
- **只锁高度不锁宽度**：Figma 两处关注/加入胶囊宽度（70 / 48）随标签长度与是否带加号图标变化，属内容驱动，登记为差异，不进门禁。
- **门禁**：前端新增第 37 条 `follow-pill-height`（锁 `FollowButton` 的 `pill` 内距契约与非 block 档走 Button sm；并与 C79 的 `card-skeleton-geometry` 同步 `h-8 w-14`）；跨端 `checkCrossPlatformControlSurfaces()` C81 断言锁定三端 32 高（Web `h-8 w-14` + Button sm / Android `Dimens.followPill` / 鸿蒙 `FOLLOW_PILL_HEIGHT`）。Figma 画布不改（稿即 canonical，37 条门禁基线不变）。
- **门禁**：前端新增第 35 条 `card-skeleton-geometry`（锁 namecard 变体几何 + 「附近的人」必须用 namecard、禁 portrait）；跨端 `checkCrossPlatformControlSurfaces()` C79 断言锁定三端「骨架头像块 == 真实卡头像」不变量。Figma 画布无骨架屏组件，本轮不改稿、不新增画布门禁（37 条门禁基线不变）。

### 20.20 「附近的人」名片卡画布门禁（C78 新增，锁 Figma canonical）

- **Figma 三端「附近的人」画板**（02 移动 / 03 平板 / 04 桌面）里的名片卡是三端实现的 canonical：C80（头像 48 / 昵称 12 Bold / 副标题 10）与 C81（关注胶囊 32 高）已按此收敛代码侧，但**画布侧此前没有任何门禁锁住这张卡**——稿漂移不会被发现。本轮补上第 38 条画布门禁 `nearby-card-geometry`。
- **锁定项**：关注胶囊 **70×32**（文案 11px / 500）· 头像圆 **48×48** · 昵称 **12px / 700 / 行高 17** · 副标题 **10px / 400 / 行高 15** · 顶栏标签胶囊 **62×20**（文案 10px / 500）。识别方式：以「32 高圆角胶囊 + 内含『关注』11px 文案」为卡锚点，向上取最近的头像圆 / 12px 昵称 / 10px 副标题 / 20 高标签胶囊。
- **防「空扫描通过」**：每端至少须识别到 4 张卡（实测移动 6 / 平板 15 / 桌面 6，合计 27），识别逻辑失效会直接判违规。
- **实测基线（2026-12-20）**：三端 27 张卡全部符合，**0 违规**；本门禁为**锁稿型**（画布本已 canonical，不计红基线）。
- **范围**：只读巡检、不改画布；不改三端代码（本轮 C82 无代码改动）；画布门禁总数 37 → **38**。

### 20.21 群组卡「加入」胶囊高度口径（C83，32 高 + 分类胶囊 20 高）

- **加入胶囊高 32**（canonical = Figma 附近群组卡「加入」`1299:3013` 48×32；平板 `1302:8499`、桌面 `1303:16946` 同为 48×32）：
  - **Web**：`JoinButton` 走 `Button size="sm"`（h-8 = 32）+ `shape="pill"`（rounded-full），不自管高度；渲染级断言见 `src/components/ui/__tests__/JoinButton.test.ts`。
  - **Android**：新增 `Dimens.joinPill = 32.dp`（与 `Dimens.followPill` 同值但语义不同：加入 vs 关注；**不复用** `ACTION_BUTTON_HEIGHT`）；群组卡加入钮此前由 padding 驱动（≈25 高）改为 `.height(Dimens.joinPill)`。
  - **鸿蒙**：实现本就是 `COMPONENT.BUTTON_HEIGHT_SM`(32)，本轮只更正注释（此前记「视觉 36vp」与实现不符）。
- **Android 群组卡分类胶囊同步 Figma**：改后胶囊固定 **20dp** 高、文字 **10sp / 15 行高 / Medium**（Figma 分类胶囊实测 40×20、文字 10px·500，`1299:2998`）。改前为 padding 驱动 ≈**19dp**（上下各 2dp + `labelSmall` 11sp / 15 行高 / Medium）—— 高度差仅 1dp，**可见差异在字号 11sp → 10sp**；改后高度不再随字号漂移。
- **只锁高度不锁宽度**：加入钮 48 宽、分类胶囊 40 宽随文案长度变化（内容驱动），登记不锁。
- **门禁**：前端新增第 38 条 `join-pill-height`（锁 `JoinButton` 的 `size="sm"` + `shape="pill"`，禁 `h-7`/`h-9`）；跨端 `checkCrossPlatformControlSurfaces()` C83 断言锁定三端 32 高与 Android 分类胶囊 20/10（端上按**函数块**限定：Android `NearbyGroupCard` / 鸿蒙 `buildJoinPill`·`buildCategoryChip`，避免同名尺寸串误命中）。断言只锁代码，不锁注释字面量 —— 注释改写不应让 CI 红。
- **登记不锁的差异**：加入钮文字三端 12px vs Figma 11px·500（受 `button-size-geometry` 约束）；鸿蒙群名 14/600 vs Figma 14/500；Android 群组卡用 96 高封面图块 vs Figma 64×64 首字圆；Web 群组卡为封面媒体卡 vs Figma/端上竖排名片卡。

### 20.22 「附近的群组」名片卡画布门禁（C83 新增第 39 条）

- **Figma 三端「附近的群组」画板**（02 移动 `1299:2850` / 03 平板 `1302:8335` / 04 桌面 `1303:16748`）里的名片卡是三端实现的 canonical：C83 已按此收敛 Android 侧，但画布侧此前无门禁 → 本轮补第 39 条 `group-card-geometry`。
- **锁定项**：加入胶囊 **高 32** / 圆角 FULL / 文字 **11px·500** · 分类胶囊 **高 20** / 圆角 FULL / 文字 **10px·500** · 首字圆 **64×64** / 圆角 FULL（首字 30px）· 群名 **14px·500** · meta（成员「2 人」+ 距离「0m」）**11px·400**。识别方式：以「高 32 + 宽 44~52 + 圆角 FULL 的胶囊」为加入钮锚点，向上取最近的 20 高分类胶囊 / 64×64 首字圆 / 14px·500 群名 / 群名与按钮之间的 11px·400 meta。
- **防「空扫描通过」**：每端至少须识别 4 张卡（实测移动 4 / 平板 4 / 桌面 4 = 12 张）。
- **实测基线（2026-12-20）**：12 张卡全部符合，**0 违规**；本门禁为**锁稿型**（画布本已 canonical，不计红基线）。
- **只锁高度不锁宽度**：分类胶囊实测 40 宽、加入钮 48 宽，随文案变化，登记不锁。
- **范围**：只读巡检、不改画布；画布门禁总数 38 → **39**。

### 20.23 瞬间卡角标胶囊「状态双轨」（C84，压图 20 高 / 描边 21 高）

- **双轨是设计意图，不是缺陷**：Figma 同一画板内两类角标并存 ——
  - **压图档**（盖在封面图上）：**高 20、无描边**（`1299:3138`「11月4日」，`strokes=[]`，填色为压图遮罩）
  - **描边档**（文字卡内的浅底描边 chip）：**高 21、带 1px 描边**（`1299:3142`「10月3日」、`1299:3146`「夜色」，`strokeWeight=1`）
  - 两者文字均 **10px·500**、圆角 FULL、宽度随文案变化。
  - 此前把「21 高批次」当作孤例、想统一成 20，是误判：描边档 21 = 3 + 15 行高 + 3 本身自洽。**本轮不改画布。**
- **三端收敛（离群者只有鸿蒙的压图档）**：
  - **鸿蒙** `MomentWallCard.buildDatePill`：原先压图/描边共用一套 3/3 padding → 压图档也是 21（离群）。本轮按状态分档：新增 `COMPONENT.MEDIA_BADGE_HEIGHT = 20`（压图）与 `COMPONENT.OUTLINE_CHIP_HEIGHT = 21`（描边），实现改为 Row + 固定高 + 垂直居中。
  - **Web** `MomentCard.svelte`：文字卡形态原为 `px-2 py-0.5 text-xxs` **自适应高**（随继承行高漂移）→ 新增命名类 `.chip-outline`（固定 21 高，只负责高与排版，底色/描边仍走 Tailwind 语义类）；压图形态沿用 `.media-badge`（20 高）。
  - **Android**：`MediaBadge` 已是 20dp（压图档 ✓）；文字卡（无封面）**无日期角标** → 登记为端上差异，本轮不改。
- **门禁**：前端第 39 条 `moment-chip-height`（锁 `MomentCard` 双轨 + `.media-badge` 20px / `.chip-outline` 21px 固定高，禁 `py-0.5` 浮动）；跨端 C84 断言（**红 5 → 绿 0** 实测）；渲染断言 `MomentCard.test.ts` 新增 2 例；画布第 40 条 `moment-chip-geometry`。
- **红基线**：前端第 39 条为**实测红→绿型**（非锁稿型）：撤 `frontend/src` 后门禁红 **2** 处 → 恢复后绿 0；探针（去掉 `chip-outline` + 把 `.chip-outline` 高改 20px）→ 红 1 处 → 恢复绿。跨端 C84 断言红 **5** 处（Web 2 + 鸿蒙 3）→ 绿 0。画布第 40 条为**锁稿型**（双轨本已 canonical，不计红基线）。

### 20.24 「瞬间卡角标胶囊」画布门禁（C84 新增第 40 条）

- **锁定双轨**：以 `\d+月\d+日` 日期文本为锚点，向上取最近的圆角胶囊宿主（高 19~22、r≥999），按**是否有描边**分轨断言：压图档 **高 20 且不得有描边**；描边档 **高 21 且描边宽必须为 1**；文字均 10px·500。
- **容差 ±0.5**：不能用既有门禁的 ±1.2 —— 21 会被判成 20 通过，等于没锁。
- **防「空扫描通过」**：每端至少识别 8 个胶囊（实测移动 13 / 平板 14 / 桌面 13）。
- **实测基线（2026-12-20）**：40 个胶囊（压图 21 / 描边 19）全部符合，**0 违规**；本门禁为**锁稿型**（画布双轨本已 canonical，不计红基线）。
- **范围**：只读巡检、不改画布；画布门禁总数 39 → **40**。

### 20.25 附近枢纽「附近的人」行式条档位（C85，移动端行式条为 canonical）

- **两种版式并存（设计意图，不是端间漂移）**：Figma「附近枢纽」画板（移动 `1299:3348` / 平板 `1302:9084` / 桌面 `1303:17522`）的「附近的人」预览按端空间分轨：
  - **行式条（移动端）**：头像 **44×44**（带 1px 描边）· 昵称 **12px/500** · 距离 **11px/400** · 关注胶囊 **70×32**（文字 11px/500 + 箭头）
  - **名片卡（平板/桌面）**：头像 **48×48** · 昵称 **12px/700** · 副标题 **10px/400** · 关注胶囊 **70×32**（文字 11px/500）
  - 此前把「移动 44 / 平板桌面 48」记为端间不一致（backlog），本轮更正为**版式差异**（移动端横滑精简条 vs 大屏完整名片卡）。
- **三端对齐行式条**（canonical = 移动端行式条）：
  - **Web**：现状已对齐（枢纽移动端走 `NearbyHubSections` 的行式条 → `NearbyUserRows` → `EntityRow` 非 card 档 = 44 头像 / 昵称 12·500 / 副行 11px），本轮**零代码改动**。
  - **Android**：原为 48 头像（`Dimens.avatarMd`）+ `bodyLarge` **14px** 昵称 + `labelSmall` 11·**500** 距离 → 本轮改 **44**（新增语义档 `Dimens.avatarRow = 44.dp`）/ 昵称 **12·500** / 距离 **11·400**。
  - **鸿蒙**：原为 `FONT.SIZE.MD` **14px** 昵称 + `FONT.SIZE.SM` **12px** 副行（字重未锁）→ 本轮改昵称 **12**（`FONT.SIZE.SM`）/ 副行 **11**（`FONT.SIZE.XS`）+ 显式 `WEIGHT.REGULAR`（400）。
- **共享档位不动**：`Dimens.avatarMd`(48) 与 `EntityRow` 的 `tone='card'` 档仍服务 C80 的 1×1 名片卡；行式条另用 `avatarRow` / 非 card 档，不为行式条改共享原语。
- **门禁**：前端第 40 条 `hub-row-geometry`（Web 侧**锁稿型**：现状已合规、main 即绿）；跨端 C85 断言（**红 8 → 绿 0** 实测：Android 5 + 鸿蒙 3）；画布第 41 条 `hub-row-geometry`（锁双轨，容差 ±0.5；移动端 ≥4 行、平板/桌面 ≥4 张卡，防空扫描）。
- **登记（不静默丢弃）**：① 行式条是否展示 `#标签`（Figma 无、Web/鸿蒙有、Android 无）属数据/实现差异，本轮不改；② 行式条头像描边（Figma 1px、Web `Avatar ring` 有、鸿蒙 `SystemAvatar` 无）→ 登记待对齐。

### 20.26 「附近的人」枢纽预览画布门禁（C85 新增第 41 条）

- **锁定双轨**：以 **70×32 圆角胶囊**为锚点，按**同排头像直径**分轨 —— 44 → 行式条轨（昵称 12·500 / 距离 11·400）、48 → 名片卡轨（昵称 12·700 / 副标题 10·400）；两轨的头像位置不同（行式条=左侧同排、名片卡=上方同列），故按轨分别匹配，不按画板分区（移动端「附近的人」区块上方还有另一个版式不同的区块，按容器找会串轨）。
- **头像只取 RECTANGLE**：行式条里 44 的 RECTANGLE（带描边）与首字 FRAME 同位置重叠，取 FRAME 会双计。
- **容差 ±0.5**；每端每轨至少 4 个，防「空扫描通过」。
- **实测基线（2026-12-20）**：行式条 4 行 + 名片卡 10 张（平板 4 / 桌面 6）全部符合，**0 违规**；本门禁为**锁稿型**（画布双轨本已 canonical，不计红基线）。
- **范围**：只读巡检、不改画布；画布门禁总数 40 → **41** 条。

### 20.27 消息列表会话行字重口径（C86）

- **Figma 会话行 canonical**（消息列表画板，移动 `1299:2636` / 平板 `1302:8122` / 桌面 `1303:16314`）：昵称 **14px/500** · 时间 **11px/400** · 末条预览 **12px/400** · 头像 **44（私聊）/ 40（群聊）**（桌面端群聊行「回龙窝胶片会」为 40 头像 + 首字 16·500 + 右下群聊徽标，与 44 私聊行**并存** —— 按行类型分档，属设计意图而非漂移）。
- **三端对齐（本轮只修确定偏差）**：
  - **Web**：`ChatListItem` 现状已对齐（常规头像 44 / 桌面分栏 `compact` 40、昵称 `text-md` 14、时间 `text-xs` 11、末条 `text-sm` 12）→ **零改动**，仅加门禁锁住。
  - **Android**：会话行 `ConversationRow` 未读昵称 **700 → 600**（对齐 Web / 鸿蒙 的 `SEMIBOLD`）；时间 `labelSmall`（11·**500**）→ **11·400**（显式 `FontWeight.Normal` + 行高 15）。
  - **鸿蒙**：会话行头像 44 ✓、昵称 14 ✓、末条 12 ✓；时间 11 档 ✓ 但**字重靠 ArkUI 默认值** → 本轮**显式** `WEIGHT.REGULAR`（400），不让默认值漂移。
- **未读字重口径**：Figma 稿**未展示未读态** → canon 取 Web / 鸿蒙一致的 **600（SEMIBOLD）**（已读态三端统一 500），登记「稿未展示未读态」。
- **门禁**：前端第 41 条 `conversation-row-type`（Web 侧**锁稿型**：现状已合规、main 即绿）；跨端 C86 断言（**红 4 → 绿 0** 实测：Android 3 + 鸿蒙 1）；画布第 42 条 `conversation-row-geometry`（锁稿型：三端各 3 行带完整「昵称+时间」的会话行，9 行 0 违规；末条预览可选，存在时须 12·400）。
- **系统性 backlog（登记，不在本轮混做）**：
  1. **Android `typography.labelSmall` = 11sp/500**（`Type.kt:46`）在次要文字上全仓 **167 处 / 41 个文件**（清单见 `docs/android-ui-audit.md`）——本轮只改了会话行 1 处（C85 另有 `NearbyUserRow` 1 处），其余按域逐批收敛，避免「每轮只修一处」。
  2. **会话行头像 40/44**：C86 曾按「私聊 44 / 群聊 40 的版式分档」登记；**C87 已更正** —— 移动与平板的群聊行同样是 **44 方形**，只有**桌面端群聊行 40**（稿内不一致），详见 §20.28。

### 20.28 消息列表会话行头像按行类型分轨（C87）

- **canonical（Figma 移动 1299:2636 / 平板 1302:8122 实测一致）**：
  - **私聊轨**：圆形头像 **44×44**（r=9999）+ 首字 18px
  - **群聊轨**：圆角方形头像 **44×44（r=12）** + 首字 **18px/500** + 右下 **16×16** 圆形群聊徽标（相对头像 +30,+30）+ 徽标内 12×12 图标
  - 三端画板里**只有桌面端群聊行是 40×40 / 首字 16·500 / 徽标相对 +26** → 属**稿内不一致**（桌面是孤例），不是「群聊=40」的分型（C86 的旧记述已被本条更正）。
- **三端对齐（本轮只修确定偏差）**：
  - **Android**：会话行头像原用 `Dimens.avatarSm`(40) → 新增语义档 `Dimens.avatarConversation = 44.dp`（**不动**共享 `avatarSm`/`avatarMd`，它们服务别的场景），私聊 44 圆 / 群聊 44 圆角方（`AppShapes.iconTile` = r12 ✓）+ 群聊徽标（已有 `ic_badge_group` 16dp ✓）。
  - **Web**：`ChatListItem` 现状已合规（常规 44 / 桌面分栏 `compact` 40、群聊 `shape='rounded'` + `GroupChatBadge`）→ **零改动**，由前端第 43 条锁住。
  - **鸿蒙**：会话行头像 44 ✓（`AVATAR_SIZE.SMALL_PLUS`）；群聊方形 + 16 群聊徽标当时登记为下一轮 → **C89 已补齐**（见 §20.30）。
- **Figma 改稿尝试与结论**：桌面群聊行 40→44 需同时改首字字号（16→18）与徽标位置（+26→+30），而 MCP 写通道在 TEXT 字体属性上不可用（`fontSize` / `setRangeFontSize` 均报「await the returned promise first」，三次尝试均失败且**事务回滚、稿面完好**）。为避免留下「头像 44 / 首字 16」的半改不一致，**本轮不改稿**，桌面漂移改由画布第 43 条门禁以 **known-issue** 显式记录（不判红、也不静默放过），待写通道恢复后专修。
- **门禁**：画布**第 43 条** `conversation-avatar-geometry`（以「圆角方形头像 + 首字 + 右下 16 徽标」定位群聊行，重叠节点按 (x,y,w,h) 去重；私聊轨只锁圆形 44；每端 ≥1 群聊行 + ≥3 私聊行；实测 3 群聊 + 15 私聊，**0 违规 + 1 条 known-issue**）；前端第 43 条 `conversation-avatar-type`（Web 锁稿型）；跨端 C87 断言（**红 2 → 绿 0** 实测：Android 两项）。
- **验证**：新门禁单跑绿（0 违规 + 1 known-issue）；43 条画布门禁 suite：**两次全量复跑未取到全绿**（第 1 次 13 条、第 2 次 10 条因 Figma MCP 通道 `figma-mcp: fetch failed` / `terminated` 未返回结果；第 2 次 33 条通过、其中新门禁 `conversation-avatar-geometry` pass:true），**0 条真实门禁违规**，通道稳定后补跑；跨端红基线 **红 2 → 绿 0**；前端第 43 条锁稿型（main 即绿）；`bun run check` exit 0（43 条 / 413 文件）；Android `assembleDebug` BUILD SUCCESSFUL。证据：Figma **桌面画板实拍** `figma-desktop-messages.png`（真实截图，肉眼可见群聊行头像偏小）；移动端画板实拍受通道 `fetch failed` 未取到。

### 20.29 桌面消息页未登录态只保留一处登录提示（C88）

- **问题（用户反馈）**：桌面消息页未登录时「登录提示」出现在多个区域、页面割裂不融合。实测代码结构：左列为**会话列表列**（`w-80` = 320px 固定宽，含 PageHeader「消息」+ 搜索框 + `ChatListBody` 的 `NeedsAuthNotice`「登录后查看消息」+ 三条特性行 + 登录按钮），右列为**会话详情列**（`flex-1` 占满剩余，未登录时渲染 `ChatEmptyPanel`「选择一个会话」引导）→ **两栏并排的两处空态**，左列被挤在 320px 窄条里、右列大片空白。
- **修复（仅 Web 桌面端）**：
  - `routes/(app)/messages/desktop/MessagesDesktop.svelte`：右列（会话详情列）整体置于 `{#if !data.needsAuth}` 守卫内 —— **未登录时不渲染**，消除第二处空态与右侧空白；同时左列在未登录时放开固定 320 宽（`flex-1`，且去掉分栏描边），让唯一一处提示独占画布。
  - `routes/(app)/messages/shared/ChatListBody.svelte`：未登录分支的 `NeedsAuthNotice` 包进 `flex-1 + items-center + justify-center` 容器 → 空态**垂直居中**，不再挤在窄列顶部。
  - 登录后布局完全不变（左 320 列表列 + 右详情列）。
- **为什么只改这一处**：未登录时右侧详情列**没有会话可选**（`queryPeer`/`selectedChat` 皆空 → 走 `ChatEmptyPanel`），它承载不了任何有效信息；登录提示只在列表列出现一次即可。
- **门禁**：前端第 42 条 `messages-auth-single`（**实测红 2 → 绿 0**：撤 `frontend/src` 后红 2 处 —— ① 会话详情列未被紧邻的 `{#if !data.needsAuth}` 守卫 ② 未登录空态缺 `flex-1 items-center justify-center` 独占居中容器；恢复后绿 0）。守卫检查带**邻近性**判定（守卫与右列之间不得夹别的内容块），避免被页面里更早的同名守卫蒙混通过。另有渲染断言 `ChatListBody.test.ts`（未登录时标题唯一 + 居中容器）与结构断言 `MessagesDesktop.auth.test.ts`（右列守卫位置、左列条件化、无第二处提示）。
- **三端核对**：鸿蒙 `MessagePage.ets` 与 Android `MessagesScreen.kt` 的消息页**只有单列**，未登录时走空列表 / 「没有找到会话」路径，**不存在并列第二处空态** → 本轮不改。
- **Figma 结论**：现有消息列表画板（移动 / 平板 / 桌面）均为**已登录会话态**，**无未登录画板** → 本轮**不改稿**；视觉沿用既有 `NeedsAuthNotice`（`EmptyState` spotlight 语汇），不引入新视觉。

### 20.30 鸿蒙会话行群聊头像分档补齐（C89）

- **补齐 C87 的登记项**：鸿蒙 `MessagePage.buildChatItem` 会话行头像原统一 `shape: 'circle'` 且无群聊徽标 → 现按**行类型**分档：
  - **私聊**：44 圆形（不变）
  - **群聊**：44 **圆角方**（`shape: 'square'` → `RADIUS.SM` = **12**，对齐 Figma 群聊头像 `1299:2694` r=12）+ 右下 **16 群聊徽标**
- **徽标口径（对齐 Figma 实测 `1299:2699` / `1303:16431`）**：16×16 r9999，**accent 实底**（`VariableID:5:15`）+ **2px surface/白环**（`VariableID:5:36`，`BORDER_WIDTH.STRONG = 2`）；内图标 **`AppIcon.GROUP`**（`sys.symbol.person_2`）9vp、`accentText`（on-accent；图标节点取色 MCP timeout 未取到，沿用 Web/Android 口径）。位置相对头像右下**外扩 2**（Figma 徽标 16 在 44 头像上相对 +30,+30 → 越界 2，与 Web `-bottom-0.5 -right-0.5` 同）。
- **实现**：`SystemAvatar` 新增 `@Prop showGroupBadge = false`（默认关，不影响其余 39 处调用方）；在 `buildAvatarContent` 的 BottomEnd Stack 内按 `showGroupBadge` 渲染徽标（与在线点 `isOnline` 互斥：群聊无 presence）。新增语义 token：`COMPONENT.GROUP_BADGE_SIZE = 16`、`COMPONENT.GROUP_BADGE_ICON_SIZE = 9`。
- **未改**：Figma（移动/平板 canonical 无变化；桌面群聊行 40 仍 known-issue）、Android（C87 已对齐）、Web（C87 已合规）。鸿蒙 `SystemAvatar` 共 **39 处**调用点（含 `MessagePage` 在线条与本轮会话行），本轮**仅改 `buildChatItem`**（在线条仅私聊无需改）；其余（GroupCard / GroupDetail 等）不在会话行范围，维持各自形状。
- **登记**：占位首字差异 —— 鸿蒙占位首字为 `SEMIBOLD` + `accentMuted` 软底，Figma 群聊首字为 18·500（实底色未核实）；为圆/方两种形状共有的既有差异，本轮不改。
- **门禁**：跨端 `checkCrossPlatformControlSurfaces()` C89 断言（**红 8 → 绿 0** 实测：撤 `harmonyapp` 后 8 条缺失 → 恢复绿；按 `extractFnBlock` 锁 `buildChatItem(` 与 `buildAvatarContent()` 两块）。画布门禁仍 43 条、前端规则仍 43 条（无新增规则）。
- **验证**：hvigor `assembleApp` → BUILD SUCCESSFUL（44 tasks）；`bun run check` exit 0（43 条 / 413 文件）；`check-cross-platform-colors` exit 0。
- **无实拍原因**：鸿蒙无真机（`hdc list targets` = `[Empty]`）；本机模拟器 Pura 90 Pro 实例 ~156s 后内核 panic（skill 已记该实例不稳定），且本机 8888=503（Docker 不可用）/ 远程 192.168.2.3 Host is down → 无后端无法登录造数 → 按证据图纪律**不放图**，改用文本证据（门禁红绿 + hvigor 构建输出）。

### 20.31 行式条头像描边与名片卡头像环（C90）

- **规则（对齐 Figma 附近枢纽）**：**行式条 44 头像**（`NearbyUserRow` / `UserCard.buildRow` / `EntityRow` 非 card 档）带 **1px `accent-border-soft` 描边**（Figma 移动 `1299:3391/3403/3415/3427`，`VariableID:5:81`；Web `Avatar ring` → `--cst-accent-border-soft`；Android `Avatar(ring = true)` → `colors.accentBorderSoft`；鸿蒙 `SystemAvatar(ring: true)` → `palette.accentBorderSoft`）；**名片卡 48 头像无描边**（移动 `1299:3196` / 平板 `1302:9132` / 桌面 `1303:17615`；Web `EntityRow` `ring={tone !== 'card'}`、`UserCard` 1x1/2x1 去掉 `ring-2 ring-accent-default/*`，Android/Harmony 名片卡天然无描边）。
- **鸿蒙 token**：`ColorConfig.accentBorderSoft` 6 模式 = `#3D39714F` / `#4D52B878` / `#402B5EB2` / `#4D5B9CF6` / `#3DA63A2E` / `#4DE8967F`（ArkTS `#AARRGGBB`），逐值对齐 Web `--cst-accent-border-soft`（浅色 24–25% / 深色 30% accent）；`AppThemePalette` / `buildPalette` 同步接线（`checkHarmonySemanticSurfaces()` 13 字段 × 6 = 78 项）。
- **登记**：`UserCard` 2x2（88 头像）Figma 无对应名片卡画板 → 保留现状；附近群组/瞬间帧 44 圆头像另绑 `interactive-active` 0.16 描边（非行式条口径）→ 不改。

### 20.32 Android 次要文字 labelSmall 逐域收敛 批 1（消息 / 通知 / 关系，C91）

- **问题**：Android `Type.kt` `labelSmall` = 11sp/500，而次要文字 canonical 多为 11/400（Web `text-xs` / 鸿蒙 `FONT.SIZE.XS` / Figma 关系、通知画板 11px 主档 400）；`labelSmall` 全仓 167 处 / 41 文件（C86 登记）。
- **Figma 实测（移动 02 画板，2026-12-24）**：关系画板 tab 计数 **10/400**、在线/离线 **11/400**、`@handle` 副行 **11/400**（按钮「发消息」11/500 不在本轮）；通知中心通知时间 **11/400**、分组小标 **10/500**、分组计数 **11/500**、未读胶囊计数 **10/400**；通知中心/关系 11px 以 400 为主档（关系 13/13/12、通知中心 7/10/16）。
- **修复（Android only：`labelSmall` 9 处替换，另通知分组标题 2 处 + 分组图标次色 2 处，复用既有 `HotSpotTextStyles`）**：
  - `MessagesScreen.kt`：页头「N 条未读/全部已读」→ `caption`(11/15/400)（Web `MessagesMobile/Desktop` `text-xs`、鸿蒙 `XS`）；「最近」→ `micro.copy(letterSpacing = 1.4.sp)`(10/15/400/1.4 字距)（Figma 消息列表实测「最近」10/400、未读 meta 11/400；Web `.eyebrow` 10 + 0.14em + uppercase、鸿蒙 `MessagePage` `XS2` + `EYEBROW`）。
  - `NotifyScreen.kt`：通知行时间 → `caption`(11/400)（Figma 通知时间 11/400）；公告时间 → `micro`(10/400)（Web `text-xxs` / 鸿蒙 `XS2`）；分组计数 2 处保留 `labelSmall`(11/500)（Figma/SectionHead count 11/500）；分组标题 2 处（`NotifyGroupHeader`「新消息」+「平台公告」）由 `titleSmall` 12/600 主色改为 `eyebrow`(10/500 + 1.4 字距) 次色 + 图标次色（Figma 通知中心「新消息/入群邀请」10/500 次色；Web `SectionHead variant="eyebrow"` / 鸿蒙 `buildGroupHeader` `XS2` + `MEDIUM` + `EYEBROW`）。
  - `RelationshipsScreen.kt`：tab 计数 → `micro`(10/400)（Figma 关系画板 10/400 / 鸿蒙 TabsPillGroup）；屏蔽说明/屏蔽行 meta/关系行副文/在线离线 → `caption`(11/400)（Figma 11/400；Web `SectionBlocked`/`SectionFollowing`/`SectionFriends` `text-xs`）；屏蔽说明为 Android-only 文案、按 `SectionHead` 副标题 11/400 角色对齐。
- **门禁**：跨端 `checkCrossPlatformControlSurfaces()` C91 断言（**改造前实测红 12 → 绿 0**：3 处导入 + 9 项出现次数契约；补锁通知分组标题后二次红 **2 → 绿 0**；锁定三文件 `labelSmall` 0/2/0、`caption` 1/1/4、`micro` 0/1/1、`eyebrow` 0/2/0、`titleSmall` NotifyScreen 保留 2 + 消息「最近」`micro.copy(letterSpacing = 1.4.sp)` 1）。画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① Web `.eyebrow` 未显式 `font-weight`（继承 400）而 Figma 通知中心分组小标为 10/500、鸿蒙分组小标 `WEIGHT.MEDIUM` 500（既有漂移，本轮不改 Web/鸿蒙）；② 其余 `labelSmall` 158 处 / 39 文件按域后续批次收敛（附近/瞬间/我的/设置/管理后台）。
- **验证**：`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）。无端上/浏览器实拍（环境限制），证据为 Figma 文本实测 JSON + 门禁红绿 + 构建输出。

### 20.33 Android labelSmall 逐域收敛 批 2：附近模块（C92）

- **问题**：Android `labelSmall`（11sp/500）在附近模块（`NearbyCards.kt` 16 处）多处偏离 Figma 实测；另群组卡距离色 Figma 与 Web 均为 accent、Android 原为 secondary。
- **Figma 实测（移动 02 画板，2026-12-24）**：附近枢纽 `1299:3348`（副标 11/400；统计标签 人/瞬间/在线 11/500；查看全部/计数 11/500；行式条距离 11/400）；附近群组 `1299:2850`（副标 11/400；筛选选中 11/500 / 未选中 11/400；分类胶囊 10/500；成员 11/400 次色；**距离 11/400 accent**）；附近瞬间 `1299:3028`（日期角标 10/500；作者 11/500；赞评计数 11/500）；附近的人 `1299:3170`（副标 11/400）。
- **修复（Android only，`NearbyCards.kt` 8 处替换 + 距离 accent ×2 卡片）**：`NearbyLocationChip` / `NearbyStatsCard` 副标 → `caption`(11/15/400)；`NearbyGroupCard` / `NearbyGroupListCard` 成员 → `caption`，距离 → `caption` + `accent`（图标 `tint = colors.accent` 同步，对齐 Figma accent / Web `GroupCard` `text-accent-default`）；`NearbyGroupListCard` 分类胶囊 + `NearbyMomentCard` 日期角标 → `micro.copy(fontWeight = FontWeight.Medium)`(10/15/500)。
- **保留 8 处 `labelSmall`（Figma 11/500）**：`NearbyStatItem` 统计标签、`NearbySectionHead` 计数与「查看全部」、`NearbyFilterChips`（显式字重覆盖）、`NearbyFollowButton`、`NearbyMomentCard` 作者与赞/评计数；`NearbyPeopleScreen`「排序」、`NearbyGroupsScreen`「人在线」亦保留（Figma 11/500）。
- **门禁**：跨端 `checkCrossPlatformControlSurfaces()` C92 断言（**改造前实测红 19 → 绿 0**：导入 1 + 文件级计数 3 + 函数块级 13 + 距离 accent/胶囊 2）；锁 `NearbyCards.kt` `labelSmall` 8、`caption` 6、`micro.copy` 2 与 9 个函数块计数、两张群组卡 `tint = colors.accent` 1 / `color = colors.accent,` 2；`NearbyPeopleScreen`/`NearbyGroupsScreen` 各 1。画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① 字体刻度折算（非漂移，不改）：精选胶囊/关系 tab 选中态 Figma 显示 Medium(500)，按既有口径「Noto Sans SC 无 SemiBold 档，Figma Medium 表达加权；Web/Android/鸿蒙代码保持 semibold 600」（见 `docs/harmony-rebuild-decisions.md` 页头行与 `docs/figma-change-log.md` 1258/2203），Web `TabBar` pills / 鸿蒙 `TabsPillGroup` / Android `NearbyFilterChips`·`RelationshipsScreen` tab 均不改，撤销 C92 登记的待改 backlog；② 其余 `labelSmall`（C93 后 146 处 / 39 文件）后续批次。
- **验证**：`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；无端上/浏览器实拍（设备/环境限制），证据为 Figma 文本实测 JSON + 门禁红绿 + 构建输出。

### 20.34 首页信息流卡片次要文字/字重三端对齐（C93）

- **Figma 实测（02/03/04 首页信息流）**：移动 `1298:114`：作者 11/500、位置 10/400（`· 地点`）、正文 14/500、标签 10/500、时间 10/400、赞/评计数 11/500、图数角标 10/500；平板 `1301:5646` / 桌面 `1303:12567`：作者 12/500、位置 11/400、正文 18/500、标签 11/500、时间 11/400、计数 11/500、图数角标 10/500。
- **修复（三端对齐）**：
  - **Web `components/home/HomeFeedItem.svelte`**：作者 `text-xs font-semibold sm:text-sm` → `font-medium`（11/12 · 500）；正文 `text-md font-semibold leading-tight sm:text-lg` → `font-medium`（14/18 · 500）；图数角标 `media-badge ... text-xxs sm:text-xs` → `text-xxs`（恒 10/500，`.media-badge` 自带 500；原 `sm:text-xs` 抬到 11）。位置/标签/时间（`text-xxs sm:text-xs`，标签 `font-medium`）与计数（`ImageCardActions size="sm"` → `text-xs font-medium`）现状已对齐。
  - **鸿蒙 `components/MomentFeedCard.ets` + `components/media/MediaOverlay.ets`**：overlay 作者 `XS + SEMIBOLD` → `XS + MEDIUM`（11/500；`buildStackedCard` 不改）；`1/n` 角标两处补 `MEDIUM`（10/500）；`MediaActionButton` 计数 label `FONT.SIZE.SM`(12) → `XS`(11) 保持 `MEDIUM`（计数 11/500，对齐 Figma/Web/Android）。正文 14/500、位置 10/400、标签 10/500、时间 10/400 移动端已对齐。
  - **Android `components/MomentCard.kt` compact 档**：作者 `fontWeight = if (compact) Medium else SemiBold`（11/500）；位置 → `HotSpotTextStyles.micro`（10/400）；正文 → `MaterialTheme.typography.titleMedium`（14/500；条件 Medium，非 compact 保持 SemiBold）；标签 → `micro.copy(fontWeight = Medium)`（10/500）；底部时间 → `micro`（10/400）；动作计数保持 `labelSmall`（11/500）。
- **门禁**：跨端 `checkCrossPlatformControlSurfaces()` C93 断言（**改造前实测红 16 → 绿 0**）；画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① Web `MomentCard.svelte`（附近/资料网格卡：正文 `text-xs sm:text-sm font-semibold` 12/14·600、作者 `text-xs font-semibold` 12·600）与鸿蒙 `MomentWallCard.ets` 未对齐 Figma 附近瞬间卡（`1299:3028`：正文 12/500、作者/计数 11/500）→ 下一轮（**C94 已对齐**，见 §20.35）；② Android 非 compact `MomentCard`（搜索热门动态）Figma 02 搜索画板无对应卡 → 未核保持现状；③ 平板/桌面断点尺寸差：Android compact 恒 2 列 11/14、鸿蒙 overlay 恒 10/14，Web 已按 11/14→12/18 响应；④ Android compact 正文改用 `titleMedium`（行高 21）vs Figma 行高 17.5，无设备未验多行换行/溢出（maxLines=2），登记待端上核对；⑤ 鸿蒙 `MediaActionButton` 计数 11 同步作用于 `buildStackedCard`（搜索热门动态），该卡 Figma 02 搜索画板无对应实例未核；Web `HomeFeedItem` 无图文字海报标题 `text-lg font-semibold sm:text-xl` 未改未核 → 登记。
- **验证**：`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；vitest HomeFeedItem + ImageCardActions 2 文件 18 passed；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。

### 20.35 附近瞬间卡次要文字/字重三端对齐（C94）

- **范围与 Figma 探针**：本轮对齐**文字卡字号/字重**；Figma 三断点图上卡均无压图正文（`probe_c94_cards_out.json`：移动 3 段 12/500 正文祖先 Frame `1299:3100/3114/3129` 均 `imageNodes: 0` 无图文字卡；平板/桌面无 12px 正文），Web/鸿蒙仍渲染图上正文属既有**布局差**（已登记，未改布局）。Figma 实测（02/03/04 附近瞬间）：移动 `1299:3028` 页副标 11/400、筛选选中 11/500 / 未选 11/400、日期 10/500、文字卡正文 **12/500 lh 19.5**、标签文字 11/400、首字 14/500、作者 11/500、计数 11/500；平板 `1302:8513` / 桌面 `1303:17007` 日期 10/500、标签 12/400、首字 14/500、作者 11/500、计数 11/500。
- **修复（三端字阶/字重）**：
  - **Web `components/moments/MomentCard.svelte`**：图上正文 `text-xs sm:text-sm font-semibold leading-snug` → `text-sm font-medium leading-snug`（基础 12/500；`isHorizontal || isHero` 在 `sm+` 仍叠 `sm:text-base` → 16/500）；作者按钮/span `text-xs font-semibold` → `text-xs font-medium`（11/500）；无图文字卡正文 `font-semibold` → `font-medium`（12/500，保留 `sm:text-base`）。
  - **鸿蒙 `features/moments/components/MomentWallCard.ets`**：图上正文 `FONT.SIZE.XS`(11) → `SM`(12) 且行高/字重同步 `lineHeight(SM)` + `WEIGHT.MEDIUM`；`buildTextCard` 正文补 `WEIGHT.MEDIUM`（12/500）；`buildFooterRow` 作者补 `WEIGHT.MEDIUM`（11/500）。
  - **Android `components/NearbyCards.kt`**：`NearbyMomentCard` 文字卡正文补 `fontWeight = FontWeight.Medium`（`Type.kt` `bodyMedium = style(fs.sm=12, 17f)` 默认 400 → 12/500 lh 17）；图片卡无压图正文（信息在图片下方）；作者/计数 `labelSmall`(11/500)、日期 `micro`(10/500) 保持 C92 口径。
- **门禁**：跨端 `checkCrossPlatformControlSurfaces()` C94 断言（**改造前实测红 8 → 绿 0**）；画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① Figma 标签胶囊文字 11/400（移动）/12/400（平板/桌面）vs Web `.media-badge` 10/500（`utilities.css:1269`）/ 鸿蒙 `buildTagPill` `XS2` 10/500，且 Android `NearbyMomentCard` 无标签胶囊（缺元素，非本轮字重范围）→ 待核/后续对齐；② 图上正文布局差：Figma 三断点图上卡无压图正文，Web/鸿蒙保留图上正文；Web 横/巨幕卡 `sm+` 计算样式 16px/500（`sm:text-base`）；③ 无图文字卡 Web 平板/桌面 `sm:text-base` 16/500，Figma 平板/桌面无文字卡正文样本；④ Android 图片卡无压图正文（信息在图片下方）；⑤ 行高：Web 文字卡 `leading-relaxed` 计算 19.5 已对齐 Figma，图上 `leading-snug` 16.5；鸿蒙文字卡 `lineHeightFor(SM, CARD)`=20、图上 `textLineHeight(SM)`=17；Android `bodyMedium` lh 17 —— 均未端上验 8:9 压图 2 行换行/溢出；⑥ `labelSmall` 仍 146 处 / 39 文件；⑦ Web `MomentCard` 为共享原语（附近瞬间 + `ProfileMomentTile` 等），字重/字号改动同步生效。
- **验证**：跨端 C94 **红 8 → 绿 0**；`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；vitest 3 文件 26 passed；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**真实浏览器实拍**（本地 vite dev 5199 + 同源 mock 数据；agent-browser headless，light，2x）：`web-nearby-moments-mobile-light.png`（780×1782）/ `web-nearby-moments-desktop-light.png`（2880×1800），计算样式 `web-eval-mobile.json` / `web-eval-desktop.json`（文字卡 12/500 lh 19.5、作者 11/500；桌面横卡 16/500）；证据另含 `probe_c94_out.json` + `probe_c94_cards_out.json` + 门禁红绿日志 + 构建输出；无端上实拍（无 Android/鸿蒙设备）。

### 20.36 Android labelSmall 逐域收敛 批 4：瞬间详情 / 个人中心 / 他人主页 / 编辑资料 + 鸿蒙瞬间详情元信息行（C95）

- **Figma 实测（三断点）**：
  - 瞬间详情（移动 `1299:2750` / 平板 `1302:8233` / 桌面 `1303:16508`）：位置 12/500、`·`/时间 12/400、动作计数 12/500、话题标签 11/500；评论时间 11/400、回复/计数 11/500；桌面侧栏「位置 · 时间」11/400。
  - 个人中心（移动 `1299:2374` / 平板 `1302:7847` / 桌面 `1303:15630`）：@句柄 11/400、位置 11/400、分区/菜单副文 11/400；统计标签 11/500、菜单计数 11/500。
  - 他人主页（移动 `1299:4095` / 平板 `1302:10045` / 桌面 `1303:19111`）：@句柄 11/400、位置 11/400、分区计数 11/500、标签 11/500、统计标签 11/500；群成员 11/400。
  - 编辑资料（移动 `1299:1878` / 平板 `1302:7369` / 桌面 `1303:14594`）：@句柄/提示/字数计数 `6/150`/标签计数 `(3/5)`/分区说明 11/400；标签胶囊 11/500；保存按钮 12/500（平板）。
- **修复（Android 4 文件 17 处替换 + 鸿蒙 1 文件）**：
  - **`MomentDetailScreen.kt` 4→1**：作者次级行改 `bodyMedium` 12/400 + `buildAnnotatedString` 位置段 `SpanStyle(Medium)` 12/500（`·`/时间 12/400）；动作计数 `DetailCount` → `HotSpotTextStyles.numeric`（12/500）；编辑瞬间对话框标签计数 → `caption`（11/400）；`TopicTag` `labelSmall` 保留（11/500）。
  - **`MeScreen.kt` 6→2**：@句柄、位置、分区说明「内容与关系资产」、菜单副文 → `caption`（11/400）；统计标签、菜单计数保留 `labelSmall`（11/500）。
  - **`UserProfileScreen.kt` 10→5**：备注提示、@句柄、位置、屏蔽提示 → `caption`（11/400）；`GalleryEmpty` 说明 → `bodyMedium`（**字号/字重** 12/400 对齐 Web `EmptyState` `text-sm` / 鸿蒙 `ExternalProfileView` `SM`；行高差：Android `bodyMedium` lh 17 vs Web `leading-relaxed` ~19.5 / 鸿蒙默认行高，未端上验；Figma 无空态样本）；3 处分区计数、标签、统计标签保留 `labelSmall`（11/500）。
  - **`EditProfileScreen.kt` 6→1**：@句柄、头像提示、字数计数、标签计数、分区说明 → `caption`（11/400）；标签胶囊保留 `labelSmall`（11/500）；`SelectablePill` 与 `TagFlow` 选中字重 `Medium`→`SemiBold`（600，对齐 Web `TagPill` `font-semibold` / 鸿蒙 `ProfileEditPage` `SEMIBOLD`；Figma 编辑资料标签全部 11/500 未按态分字重，三端交互态按既有约定选中 600 加权/未选 400）。
  - **鸿蒙 `MomentDetailPage.ets`**：作者次级行位置（保持 `MEDIUM`）、分隔点、时间（保持 `REGULAR`）`FONT.SIZE.XS`(11)→`SM`(12) 且行高同步 `textLineHeight(SM)`（对齐 Figma 12/12/12）。
  - **Web 零改动**（核对已对齐：`MomentPostBody` `text-sm` 12 + 位置 `font-medium accent` + 计数 `text-sm font-medium`；`IdentityHero` @句柄/位置 `text-xs`；`me/edit` 计数/提示 `text-xs`；`TagPill` 选中 `font-semibold`）。
- **Figma 同步与门禁**：画布**不改稿**（三断点实测即 canonical）；跨端 `checkCrossPlatformControlSurfaces()` C95 断言（**改造前实测红 23 → 绿 0**）；画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① 鸿蒙 `ProfileHeaderAtoms.ets:106` 统计标签 `XS2`(10) vs Figma 个人中心/他人主页统计标签 11/500 → 下一批；鸿蒙 `ExternalProfileView.ets:282-285` @句柄 `XS2`(10) 为 320vp 窄屏兜底（文件注释：31 位 user_id 不截断），按既有取舍登记不改；② 鸿蒙 `ExternalProfileView` 空态说明 `SM`(12) 已与 Web/Android `bodyMedium` 对齐；③ 无直接稿内样本项：`MomentDetailScreen` 编辑对话框标签计数按编辑资料 `(3/5)` 11/400 口径；`UserProfileScreen` 备注/屏蔽提示按 Web `text-xs` 11/400、空态说明按 Web/Harmony EmptyState 口径（Figma 未给空态/备注弹窗）；④ Android `EditProfile` 标签交互态选中 600/未选 400 三端一致，Figma 全部 11/500 记录在案；⑤ 空态说明行高差（Android `bodyMedium` lh 17 vs Web `leading-relaxed` ~19.5 / 鸿蒙默认行高）未端上验，不改布局；⑥ `labelSmall` backlog **146/39 → 129/39**（MomentDetail 4→1 / Me 6→2 / UserProfile 10→5 / EditProfile 6→1；39 文件仍在）。
- **验证**：跨端 C95 **红 23 → 绿 0**；`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。无端上/浏览器实拍（无设备；Web 无改动），证据为 Figma 三断点探针 JSON（`probe_c95_profile_detail_out.json` / `probe_c95_td_out.json`）+ 门禁红绿 + 构建输出。

### 20.37 Android labelSmall 逐域收敛 批 5：设置页（C96）

- **Figma 实测（三端）**：设置移动 `1299:3818` / 平板 `1302:9713` / 桌面 `1303:18493`：账号说明、外观与显示说明、地图与位置说明、系统与关于说明等辅助文案 11/400；分区标题 14/500、行标题 12/500；账号信息 @句柄/邮箱 11/400；主题/外观模式选项标签移动 11/500、平板/桌面 12/500（加权口径）。
- **修复（Android `SettingsScreen.kt` 20→0，1 文件；Web/鸿蒙零改动已对齐）**：
  - 18 处说明/辅助/状态/错误文案 → `HotSpotTextStyles.caption`（11/400）：账号句柄/邮箱、隐私开关说明 ×5、加载/保存状态、主题说明、外观模式说明、位置锚点说明、改密/注销/升级对话框提示与错误、设置行/区块 description 与 subtitle。
  - 2 处选项标签（`ThemeOptionCard` / `DarkModeOptionCard`）`labelSmall` + 显式 `FontWeight.Medium` → `HotSpotTextStyles.caption.copy(fontWeight = FontWeight.SemiBold)`（11/600）：对齐 Web `AppearanceSection` `text-xs sm:text-sm font-semibold` 与鸿蒙 `SettingsSupport.ets:264-266` `XS+SEMIBOLD`（Figma 移动 11/500 加权映射为代码 600）。
  - **Web 核对已对齐**：`SettingsControlRow` / `SettingsSection` 说明 `text-xs` 11/400、`AppearanceSection` 选项标签 11/12 · 600；**鸿蒙核对已对齐**：`SettingsSupport.ets:334` 行副文 `XS` 11/400、`:264-266` 选项标签 `XS+SEMIBOLD`。
- **Figma 同步与门禁**：画布**不改稿**（三端探针即 canonical）；跨端 C96 断言（**改造前实测红 7 → 绿 0**）；画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① 平板/桌面选项标签 Figma 12/500，而 Android/鸿蒙固定 11/600（Web 已响应 12/600）→ 断点尺寸差登记、不改布局；② 加载/保存/错误提示属动态状态，Figma 静态画板未给样本，按 Web `text-xs` 11/400 与鸿蒙 `XS` 11/400 口径对齐；③ `labelSmall` backlog **129/39 → 109/38**（`SettingsScreen.kt` 20→0 从清单移除；表格 38 行合计 109）。
- **验证**：跨端 C96 **红 7 → 绿 0**；`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**Figma 画板实拍**：`figma-settings-mobile.png`（390×891 真实 PNG，`figma-mcp shot` 成功）+ 三端探针 `probe_c96_settings_all_out.json`；无 Android/鸿蒙端上实拍（无设备：`adb devices` 空、`hdc list targets` `[Empty]`，记录 `device-check.txt`）。

### 20.38 Android labelSmall 逐域收敛 批 6：管理后台公告 / 举报 / 群组详情（C97）

- **Figma 实测与口径**：管理后台公告移动 `1268:104159`（列表仅标题/级别/状态/操作；无时间/发布人/阅读列，Android 卡片 meta 为平台适配）；举报移动 `1297:104573`：举报人/处理人 meta 11/400、举报时间 11/400、说明 11/400；管理后台概览 `1297:104953` 模块卡副文 11/500；管理后台-群组 `1297:104362` 仅列表（Android 群组详情无稿内画板）。
- **修复（Android 3 文件 10 处全部 → `HotSpotTextStyles.caption` 11/400）**：
  - `AdminAnnouncementsScreen.kt` 3→0：列表汇总「共 N 条」、行时间、行「发布人 · 阅读 · 推送」meta → `caption`（Android 卡片附加 meta，按平台卡片次要文字 11/400；桌面 Web 表格 `TD_SECONDARY` 为 `text-sm` 12/400，不强行一致）。
  - `AdminReportsScreen.kt` 4→0：列表汇总「待处理 N 条」、裁决确认提示、行时间、行举报人/描述 meta → `caption`（对齐 Figma 举报帧 11/400；汇总/提示为动态状态按平台 helper 11/400）。
  - `AdminGroupDetailScreen.kt` 3→0：群组 ID、群主 user_id、成员「角色 · 加入时间」→ `caption`（Android-only 管理后台群组详情无 Figma/Web 详情路由，按后台次级元信息与既有成员数 `bodySmall` 11/400 口径）。
  - `AdminHomeScreen.kt` 保留 1 处 `labelSmall`（Android-only 概览说明「仅平台管理员可见…」，Figma 概览无对应文案、模块卡副文为 11/500，暂无样本不改）。
- **Figma 同步与门禁**：画布**不改稿**（公告/举报帧即 canonical；概览/群组列表仅核口径；画布门禁仍 43 条、前端规则仍 44 条）；跨端 C97 断言（**改造前实测红 11 → 绿 0**）。
- **登记**：① 公告移动卡片时间/发布人/阅读 meta 为 Android 追加，Figma 公告帧无这些列；桌面 Web 用 12/400 表格列且移动端隐藏 → 布局/口径差登记；② 举报汇总/确认提示为动态态，无稿内样本，按 Web `text-xs` / 平台 helper 11/400；③ 管理后台群组详情无 Figma 画板/Web 路由，Android-only 页按平台 secondary meta 11/400；④ `AdminHomeScreen` 概览说明保留 11/500 并登记；⑤ `labelSmall` backlog **109/38 → 99/35**（3 行移除；表 35 行合计 99）。
- **验证**：跨端 C97 **红 11 → 绿 0**；`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**Figma 画板实拍**（真实 PNG 390×891）：`figma-admin-announcements-mobile.png` / `figma-admin-reports-mobile.png`（另取 `figma-admin-groups-mobile.png` / `figma-admin-overview-mobile.png` 核口径）+ `probe_c97_admin_out.json`；无 Android/鸿蒙端上实拍（无设备：`device-check.txt` adb 空、hdc `[Empty]`）。

### 20.39 Android labelSmall 批 7 + 鸿蒙个人资料统计标签 11/500（C98）

- **Figma 实测**：管理后台-用户移动 `1297:104854`：状态列药丸 `正常` **10/500**（`已封禁/正常` 筛选 tab 11/400，状态列头 11/500）；管理后台-标签 `1297:104755`：`#tag` 10/500、使用次数数值 12/400、`状态管理` 11/500（无已屏蔽行与创建时间列）；个人中心/他人主页统计标签 **11/500**（C95 三断点探针 `probe_c95_profile_detail_out.json` / `probe_c95_td_out.json`）。
- **修复（Android 3 文件 4 处 labelSmall 归零 + 鸿蒙 2 文件）**：
  - `AdminTagsScreen.kt` **2→0**：`已屏蔽` → `HotSpotTextStyles.micro.copy(fontWeight = FontWeight.Medium)`（10/500，对齐 Figma 状态徽标 10/500 / Web `Badge` 默认 `sm` 10/500）；`使用 N 次 · 创建于 …` → `caption` 11/400（Android 卡片附加 meta；Web 表格为使用次数/创建时间两列 12/400 且创建时间列移动端隐藏 → 登记布局差）。
  - `AdminUsersScreen.kt` **1→0**：`正常/已封禁` → `micro.copy(Medium)` 10/500（Figma 状态药丸 10/500、Web `<Badge tone="danger">已封禁</Badge>` / `<Badge tone="online">正常</Badge>` 默认 sm 10/500；Android 为纯文字无胶囊底色，登记形态差）。
  - `AdminUserDetailScreen.kt` **1→0**：`正常/已封禁` → `micro.copy(Medium)` 10/500（Android-only 管理后台用户详情无 Figma 画板，沿用后台状态徽标 10/500 口径）。
  - **鸿蒙 `ProfileHeaderAtoms.ets`**：宽屏 `ProfileStatsRow` 统计标签 `FONT.SIZE.XS2`(10) → `XS`(11) + `lineHeight(textLineHeight(XS))` + `WEIGHT.MEDIUM`（补 `textLineHeight` 导入；颜色 accent/大写字距/opacity 保留既有宽屏样式）；`ExternalProfileView.ets` `statItem` 标签补 `WEIGHT.MEDIUM`（已为 11/行高）→ 两处均对齐 Figma 统计标签 11/500。Web 已对齐（`Badge.svelte` sm 10/500、个人中心统计 11/500），零改动。
- **Figma 同步与门禁**：画布**不改稿**（用户/标签帧与个人资料统计探针即 canonical）；跨端 C98 断言（**改造前实测红 16 → 绿 0**）；画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① `AdminTagsScreen` `已屏蔽`/创建时间 meta 为 Android 卡片适配（Figma 标签帧无已屏蔽行/创建时间列；Web 表格分列 12/400 + Badge sm 10/500）；② Android 用户状态为纯文字无徽章胶囊底色/边框，且颜色用 textSecondary（正常）/ danger（已封禁），而 Figma 状态列与 Web Badge 为 online/danger 语义 on-soft 文字 + 淡底胶囊 → 形态与配色差登记（本轮仅对齐字号/字重）；③ 管理后台用户详情无 Figma 画板，Android-only 沿用状态 10/500 口径；④ 鸿蒙宽屏统计保留 accent/UpperCase/FIELD 字距/EMPHASIZED 既有宽屏样式，仅对齐字号/字重；⑤ `labelSmall` backlog **99/35 → 95/32**（3 行移除；表 32 行合计 95）。
- **验证**：跨端 C98 **红 16 → 绿 0**；`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**Figma 画板实拍**（真实 PNG 390×891）：`figma-admin-tags-mobile.png` / `figma-admin-users-mobile.png`（另取 `figma-admin-audit-mobile.png` / `figma-admin-stats-mobile.png` 核口径）+ `probe_c98_admin_out.json`；无 Android/鸿蒙端上实拍（无设备：`device-check.txt` adb 空、hdc `[Empty]`）。

### 20.40 Android labelSmall 逐域收敛 批 8：管理后台审计 / 统计（C99）

- **Figma 实测与口径**：管理后台-审计移动 `1268:104223`：表格仅时间 12/400 与操作者 12/400/11/500 两列（表头 11/500）；管理后台-统计 `1297:104660`：统计卡标签 11/500、`统计生成于 …` **10/400**、`点击「明细」查看该网格` **11/400**、表头 `#/网格中心` 11/500、观测到排名行 `11/400`。鸿蒙 `features/admin` 仅有 `AdminOverviewPage`，无审计/统计同类页面。
- **修复（Android 2 文件 13 处替换，labelSmall 95/32 → 82/32）**：
  - `AdminAuditScreen.kt` **11→6**：搜索汇总（Android-only 动态）、对话框 `日志 ID` meta、`AuditRow` 目标行/详情/网络 meta → `caption` 11/400（Web 审计目标列 `text-xs` 11/400 为依据；其余按平台 secondary meta）；保留 6 处 `labelSmall`：时间筛选标签（Figma 11/500）、对话框「详情」标题、`复制` 按钮、`DetailLine` 字段标签、`AuditRow` 目标 accent 标签、operator·time 混合行（Figma 11/500 + 12/400 合一行，登记待拆）。
  - `AdminStatsScreen.kt` **11→3**：统计生成行「合计 N · 统计于 …」→ `HotSpotTextStyles.micro`（10/400，对齐 Figma `统计生成于` / Web `text-xxs`）；点击行提示、明细汇总「共 N 条」、明细行位置/坐标/时间 meta、`PlaceRow` 排名+breakdown、`RegionRow` 排名+坐标 breakdown 共 7 处 → `caption` 11/400；保留 3 处 `labelSmall`：`TotalCell` 统计卡标签（Figma 11/500）、`TrendChart` 数值与日期轴 2 处（趋势图在 Figma「趋势关」无样本，Web 日期轴 `text-xxs` 10/400，保留并登记）。
  - **Web 零改动**（核对 `admin/audit` 目标 `text-xs`、`admin/stats` 生成时间 `text-xxs`/明细 `text-xs` 已对齐）；**鸿蒙零改动**（无审计/统计页面）。
- **Figma 同步与门禁**：画布**不改稿**（审计/统计帧即 canonical；Android 卡片附加 meta 按 Web/platform 口径登记）；跨端 C99 断言（**改造前实测红 11 → 绿 0**）；画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① 审计行 summary/日志 ID/目标/详情/网络为 Android 卡片/对话框附加（Figma 仅时间/操作者两列）；operator·time 混合行与目标 accent 标签、详情标题、复制按钮、DetailLine 标签保留 11/500；② 统计排名/breakdown 为 Android 卡片附加 meta（Web 表格分列 12/400 与手风琴式明细 `text-xs`），按平台 secondary 口径对齐；③ 统计 `TrendChart` 数值/日期轴保留 `labelSmall`（Figma 趋势关无样本，Web 日期轴 10/400）→ 后续批次；④ `labelSmall` backlog **95/32 → 82/32**（`AdminAuditScreen` 11→6、`AdminStatsScreen` 11→3；表 32 行合计 82）。
- **验证**：跨端 C99 **红 11 → 绿 0**；`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**Figma 画板实拍**（真实 PNG 390×891）：`figma-admin-audit-mobile.png` / `figma-admin-stats-mobile.png` + `probe_c99_admin_out.json`；无 Android/鸿蒙端上实拍（无设备：`device-check.txt` adb 空、hdc `[Empty]`）。

### 20.41 Android labelSmall 批 9：管理后台角色权限 + TrendChart（C100）

- **Figma 实测与口径**：角色权限移动 `1297:104460`：角色卡权限数徽标 `7 项 / 8 项` **10/500**、`superadmin` 10/500、角色名 12/400、权限/编辑/删除/撤销 11/500；Web `admin/rbac`：权限描述 `text-xxs` **10/400**、候选用户 ID `text-xs` 11/400 mono、角色权限数 `<Badge>{n} 项</Badge>` 默认 `sm` 10/500、管理员授权时间/角色列在表格中 12/400。
- **修复（Android 2 文件 9 处替换，labelSmall 82/32 → 73/31）**：
  - `AdminRbacScreen.kt` **7→0**：① 授权对话框「已选：nickname（id）」→ `caption` 11/400（Android-only 对话框状态；Web 已选用 12/500 计数，登记口径差）；② `搜索中…` → `caption`；③ 候选用户 ID → `caption` 11/400（Web `text-xs` mono，Android 未用等宽登记）；④ `permission.description` → `micro` **10/400**（对齐 Web `text-xxs`）；⑤ `AdminRow`「最近授权 …」→ `caption` 11/400（Android 卡片附加 meta；Web 表格授权时间 12/400）；⑥ `RoleRow`「N 项权限」→ `micro.copy(fontWeight = FontWeight.Medium)` **10/500**（对齐 Figma 角色 `7 项` 徽标 10/500 / Web Badge 默认 `sm` 10/500）；⑦ `RoleRow` 权限键列表 → `caption` 11/400（Android 追加行，Web 列表无权限键列）。补 `HotSpotTextStyles` / `FontWeight` 导入。
  - `AdminStatsScreen.kt` **3→1**：`TrendChart` 数值标签与日期轴 → `HotSpotTextStyles.micro` 10/400（关闭 C99 登记项；Figma 统计画板为「趋势关」无直接样本，日期轴对齐 Web `text-xxs` 10/400，数值按图表次级刻度 10/400；仅保留 `TotalCell` 统计卡标签 11/500）。
  - **Web / 鸿蒙零改动**（Web 已对齐；鸿蒙无权限/统计页面）。
- **Figma 同步与门禁**：画布**不改稿**（权限画板即 canonical；Android 卡片/对话框附加 meta 按 Web/platform 口径登记）；跨端 C100 断言（**改造前实测红 15 → 绿 0**，含同步更新 C99 `AdminStatsScreen` 计数断言）；画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① 授权对话框「已选」状态为 Android-only（Web 用 12/500 已选计数），candidate ID Web 用等宽 `font-mono`（Android 未加，登记）；② `最近授权`、权限键列表为 Android 卡片追加（Web 表格授权时间 12/400、无权限键列）；③ Figma 角色名/管理员昵称 12/400 vs Android `RoleRow` `role.name` / `AdminRow` 昵称 `bodyLarge` 14/400 差异本轮未改（登记）；④ `TrendChart` 数值/日期轴 Figma 趋势关无样本，按图表次级刻度/Web 日期轴 10/400 对齐；⑤ `labelSmall` backlog **82/32 → 73/31**（`AdminRbacScreen` 7→0 行移除、`AdminStatsScreen` 3→1；表 31 行合计 73）。
- **验证**：跨端 C100 **红 15 → 绿 0**；`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**Figma 画板实拍**（真实 PNG 390×891）：`figma-admin-rbac-mobile.png` + `probe_c100_admin_out.json`；无 Android/鸿蒙端上实拍（无设备：`device-check.txt` adb 空、hdc `[Empty]`）。

### 20.42 Android labelSmall 批 10：我的举报 / 我的分享 / 会话管理 + 鸿蒙举报时间与会话 meta（C101）

- **Figma 实测**：我的举报移动 `1299:2287`：条目数 `2 条` 11/400、提交说明 11/400、时间 `12月7日 19:00` 11/400、处理结果说明 11/400、动作标签 `未构成违规` **11/500**；我的分享移动 `1299:2325`：副标 `瞬间 · 鹿鸣` 11/400、创建时间 11/400、状态 `有效` **11/500**；会话管理无 Figma 独立画板（Web `AccountSecuritySection` 设备行 meta `text-xs` 11/400 + 设置区说明 text-xs）。
- **修复（Android 3 文件 9 处替换 + 鸿蒙 2 文件 3 处，labelSmall 73/31 → 64/30）**：
  - `ReportsScreen.kt` **5→1**：列表条数、提交描述、时间、处理结果说明 → `caption` 11/400（对齐 Figma 我的举报 11/400 / Web `text-xs`）；动作标签 `未构成违规` 保留 `labelSmall` + 显式 Medium（11/500，对齐 Figma 11/500 / Web Badge status）。
  - `MySharesScreen.kt` **3→1**：`preview.subtitle`、`创建于 …` → `caption` 11/400（对齐 Figma 我的分享 11/400 / Web `text-xs`）；「链接已失效」保留 `labelSmall` 11/500（对齐 Figma `有效` 状态 11/500 / Web Badge status；Android 纯文字无徽章胶囊形态差登记）→ **C106 已收口 1→0（改 `caption` 11/400 + 状态药丸对齐）**。
  - `SessionManagementScreen.kt` **3→0**：页面提示、设备 meta（位置/IP）、`最近活跃` → `caption` 11/400（对齐 Web `AccountSecuritySection` 设备行 `text-xs` 11/400；页面提示为 Android-only helper 登记；无 Figma 独立画板）。
  - **鸿蒙 `MyReportsPage.ets`**：我的举报时间 `XS2`(10)→`XS`(11) 对齐 Figma 11/400；颜色 textTertiary→textSecondary 对齐 Web/Android（Figma 探针仅证字号/字重，未测色）。
  - **鸿蒙 `SettingsSupport.ets`**：`SessionListSection`「创建于 …」「最近活跃 …」`SM`(12) → `XS`(11)（对齐 Web 设备行 text-xs / Android caption 11/400）。
  - **Web 零改动**（已对齐）；鸿蒙 `MySharesPage` 为富卡形态（副标 14、meta 12 vs Figma 列表 11/400）→ 登记不改。
- **Figma 同步与门禁**：画布**不改稿**（我的举报/我的分享帧即 canonical；会话管理无画板按 Web 口径）；跨端 C101 断言（**改造前实测红 17 → 绿 0**）；画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① 会话管理无 Figma 独立画板，Android 提示为平台 helper、设备 meta 对齐 Web text-xs；② 鸿蒙 `MySharesPage` 为详情富卡（副标 14/创建与状态 12）与 Figma 列表 11/400 口径不同，登记不改；③ 鸿蒙 `SessionListSection` 设备标题 `MD` 14/Medium 与 Web `text-sm` 12 差未改，登记；④ Android 分享失效/状态为纯文字无 Badge 胶囊底色（Web/Figma 为状态徽章）；⑤ `labelSmall` backlog **73/31 → 64/30**（Reports 5→1 / MyShares 3→1 / Session 3→0 行移除；表 30 行合计 64）。
- **验证**：跨端 C101 **红 17 → 绿 0**；`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**Figma 画板实拍**（真实 PNG 390×891）：`figma-reports-mobile.png` / `figma-shares-mobile.png` + `probe_c101_screens_out.json`；无 Android/鸿蒙端上实拍（无设备：`device-check.txt` adb 空、hdc `[Empty]`）。

### 20.43 Android labelSmall 批 11：发布 / 创建群组 / 群聊 + 回复条与 pills 选中字重（C102）

- **Figma 实测**：群聊会话 移动 `1299:2502` / 平板 `1302:7985` / 桌面 `1303:15837`：群名 移动/平板 20/500、桌面 18/500（按 Web `text-xl`/`text-lg` font-semibold 600 加权映射）；成员数 11/400；日期 11/500；气泡正文 14/400、时间/已编辑 11/400；平板系统消息 `欢迎 @鹿鸣 加入群聊` 14/400；撤回 `消息已撤回` 14/400。发布/创建群组无独立 Figma 画板（§27.2 已登记，按 Web `CreateSheet` / `CreateGroupSheet` 与原语组合）。
- **修复（Android 4 文件 12 处替换 + 组件/鸿蒙同步，labelSmall 64/30 → 52/27）**：
  - `PublishScreen.kt` **6→0**：字数计数、位置说明 → `caption` 11/400（Web `text-xs`）；图片计数、添加瓦片、氛围计数 → `micro` 10/400（Web `ImagePicker` / 已选计数 `text-xxs`）；发布状态 → `micro.copy(Medium)` 10/500（Web Badge `sm` `text-xxs` font-medium）；补 `HotSpotTextStyles` 导入。
  - `CreateGroupScreen.kt` **4→2**：封面提示、位置说明 → `caption` 11/400（Web `text-xs`）；「移除封面」保留 `labelSmall` 11/500（Android-only 操作标签，显式 Medium）；分类 chip 保留 `labelSmall` 11 并选中 `Medium`→`SemiBold` 600（对齐 Web `TagPill` `font-semibold` / §18 pills）；补导入。
  - `GroupChatScreen.kt` **3→0**：回复条、提及面板标题（Android-only）→ `caption` 11/400（Web 回复条 `text-xs`；Web 提及浮层无标题行）；系统消息 → `HotSpotTextStyles.chat` 14/400（Figma 平板 14/400 / Web 气泡正文）；群聊页头群名 `titleMedium`(14/600)→`titleLarge`(20/600)（对齐 Figma 20/500 加权 / Web `text-xl font-semibold` / 鸿蒙 XL 20/600）、成员数 `bodySmall`(12/400)→`caption`(11/400)（对齐 Figma 11/400 / Web `text-xs` / 鸿蒙 XS）。
  - `ChatScreen.kt` **1→0**：回复条 → `caption` 11/400（与群聊共用 Web `ChatInputBar` 口径）。
  - `MoodChips.kt` 保留 `labelSmall` 1 处（氛围 chip 11），选中 `Medium`→`SemiBold` 600（对齐 Web `TagPill` / §18）。
  - **鸿蒙同步**：`CreateMomentPage.ets` 字数计数 11/500→11/400；图片计数/氛围计数/添加瓦片 11/500→`XS2` 10/400（对齐 Web `text-xxs`）；发布状态 11/500→`XS2` 10/500（Web Badge sm）；氛围 chip 选中 `MEDIUM`→`SEMIBOLD` 600；`CreateGroupPage.ets` 分类 chip `SM` 12→`XS` 11（行高同步）+ 选中 `SEMIBOLD` 保持；`ChatMessageItem.ets` 系统消息 `SM` 12→`MD` 14 + chat 行高（对齐 Figma/Web 14/400；保留 pill 形态）。
  - **Web 零改动**（锁稿核对：CreateSheet / ImagePicker / CreateGroupSheet / TagPill / GroupChatView / ChatInputBar 已对齐）。
- **Figma 同步与门禁**：画布**不改稿**（群聊画板即 canonical；发布/创建群组无独立画板按 Web 原语口径登记）；跨端 C102 断言（**改造前实测红 28 → 绿 0**）；画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① 发布/创建群组无独立 Figma 画板（§27.2），按 Web `CreateSheet`/`CreateGroupSheet` 与原语口径；② Android 系统消息居中纯文字、鸿蒙系统 pill、Figma/Web 为带时间白色气泡——形态差登记仅对齐字号字重；③ Android 回复条整行 `caption` 11/400 不区分发送者 `font-medium text-text-primary` 前缀（与既有引用块同口径）；④ 群聊群名 Figma 移动/平板 20/500、桌面 18/500 vs 代码 20/600（加权约定），桌面尺寸差登记；⑤ Android 提及面板标题为 Android-only helper（Web 提及浮层无标题行）；⑥ 创建群组鸿蒙表单无封面提示/位置 helper、无「移除封面」文字动作（以卡片按钮替代，Android-only 操作标签保留）；⑦ 无 Figma 画板页的版式差：Web `CreateSheet` 字数计数在输入框 footer、氛围计数仅 >0 显示、发布状态走 Badge + 按钮文案；Android/鸿蒙为分区头计数与吸底条上方纯文字；Web `ImagePicker` 计数在添加瓦片内且无「添加」文字，Android/鸿蒙为分区头计数 + Android「添加」标签；⑧ `labelSmall` backlog **64/30 → 52/27**（PublishScreen / GroupChatScreen / ChatScreen 3 行移除、CreateGroupScreen 4→2；表 27 行合计 52）。
- **验证**：跨端 C102 **红 28 → 绿 0**；`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**Figma 画板实拍**（真实 PNG）：`figma-groupchat-mobile.png`（390×891）/ `figma-groupchat-tablet.png`（752×1024）+ `probe_c102_groupchat_out.json` + `c102_all_frames_out.json`；无 Android/鸿蒙端上实拍（无设备：`device-check.txt` adb 空、hdc `[Empty]`）。

### 20.44 Android labelSmall 批 12：消息媒体/反应 + 对话框组件（C103）

- **Figma 实测**：全画布文本检索 `probe_c103_text_out.json` 仅 9 条无关命中（反应均为通知/设置文案；视频/图片失败态/反应胶囊/举报弹窗/群邀请弹窗无稿内样本）；群聊画板 `1299:2502` / `1302:7985` 图片消息直接圆角图贴底、时间 11/400；群聊/私聊画板无视频/反应/失败态样本。
- **修复（Android 7 文件 10 处全部 → `HotSpotTextStyles`，labelSmall 52/27 → 42/20）**：
  - `ChatVideoBubble.kt` **2→0**：文件名 → `caption.copy(Medium)` 11/500（Android-only 压视频角标；Web/鸿蒙原生播放器无覆盖层）；时长 → `caption` 11/400（对齐 Web/鸿蒙 meta）。
  - `ChatImageBubble.kt` **1→0**：失败「点击重试」→ `caption` 11/400（Web 失败占位 `text-xs` / 鸿蒙 `XS`；失败标题保持 `bodyMedium` 12/400 对齐 Web `text-sm`）。
  - `MessageReactionBadge.kt` **1→0**：emoji+计数 → `caption` 11/400（Web `text-xs` 400 / 鸿蒙 `XS` 400）；登记胶囊几何差（Android 无边框、padding 驱动高度；Web `h-6` 24 带边 / 鸿蒙带边）。
  - `GroupInfoEditorDialog.kt` **2→0**：头像提示/上传错误 → `caption` 11/400（Web `GroupSettingsSheet` 头像提示 `text-xs`；错误按 C96 caption 口径）。
  - `ReportDialog.kt` **2→0**：说明 → `caption` 11/400；原因 chip → `caption` 11/400 + 选中 `SemiBold` 600 / 未选 400（§18 pills；Web 为 14/500 单选行 + 11/400 hint，Android 为紧凑 chip 适配，登记）。
  - `GroupSettingsDialog.kt` **1→0**：`JoinMethodRow` 说明 → `caption` 11/400（Web `GroupSettingsSheet` 说明 `text-xs` / 鸿蒙 `GroupDetailPage` 说明 `XS`；Android-only 加入方式单选行登记）。
  - `GroupSentInvitesDialog.kt` **1→0**：邀请状态 → `caption` 11/400（Web `InvitesList` 状态随行 `text-xs`；保留 pending accent 色；Android 弹窗 vs Web 列表登记）。
  - 保留 `FullscreenImageViewer.kt` 1 处 `labelSmall`：Web `ImageViewer` 页码 `text-xs font-medium` 11/500、鸿蒙 `PhotoPreviewPage` `XS+MEDIUM` 已对齐（不改）。
  - **鸿蒙同步**：`ChatMessageItem.ets` 图片失败标题 `XS` 11→`SM` 12 + 行高（对齐 Web `text-sm` / Android `bodyMedium`；重试保持 `XS` 11/400）；`GroupDetailPage.ets` 群头像编辑提示 `SM` 12→`XS` 11 + 行高（对齐 Web/Android 群头像提示）。
  - **Web 零改动**（锁稿：MessageBubble 图片失败/反应胶囊、ImageViewer 页码、ReportDialog 14/400 + 11/400 hint、GroupSettingsSheet 提示、InvitesList 状态行）。
- **Figma 同步与门禁**：画布**不改稿**（无对应组件/弹窗样本，探针留档；群聊帧仅作图片气泡上下文）；跨端 C103 断言（**改造前实测红 27 → 绿 0**）；画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① 视频文件名/时长压层与无原生播放器为 Android-only；② 图片失败占位标题三端 12/400、重试三端 11/400；③ 反应胶囊 Android 无边框/padding 驱动高度 vs Web 24 高带边/鸿蒙带边；④ 举报弹窗 Android 紧凑 AlertDialog + 原因 chips vs Web 居中模态/移动底部 sheet 单选行（14/500 + hint 11/400）；鸿蒙为确认式举报无原因选择（SystemDialog）；⑤ 群设置入群方式 Android 独立单选行（Web 仅隐私/审核开关）；⑥ 群邀请记录 Android 弹窗（Web 群详情 tab 列表；鸿蒙无对应 UI，仅 API 类型）；⑦ `labelSmall` backlog **52/27 → 42/20**（7 行移除；表 20 行合计 42）。
- **验证**：跨端 C103 **红 27 → 绿 0**；`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**参考实拍**：群聊画板 `figma-groupchat-mobile.png`（真实 PNG 390×891，图片气泡上下文；C103 组件无目标态画板样本）；无 Android/鸿蒙端上实拍（无设备：`device-check.txt` adb 空、hdc `[Empty]`）。

### 20.45 Android labelSmall 批 13：黑名单/管理后台概览收口 + 审计拆行/完整时间 + Dock/查看全部字重（C104）

- **Figma 实测**：管理后台-审计 `1268:104223`：时间列 `2026-12-07 01:00` **12/400**、操作者列 **11/500**；搜索 `1299:3682`：`清除/查看全部` **11/500**（Android `labelSmall` canonical）；移动画板 Dock 标签 **11/500**（`1298:114` 等；规范页 `Navigation/Dock` 组件 10/500 为组件/画板差登记）；管理概览 `1297:104953`：`拥有全部平台权限` 11/400、`超级管理员` 11/500；关系 `1299:2195` 仅 `黑名单` tab 11/400（无行样本）。
- **修复（Android 2 文件 3 处 labelSmall 归零 + 审计/Dock 对齐 + Web/鸿蒙动作字重；labelSmall 42/20 → 39/18）**：
  - `BlockedUsersScreen.kt` **2→0**：顶部说明、行 meta（屏蔽时间/原因）→ `caption` 11/400（Web `SectionBlocked` meta `text-xs` 11/400 / 鸿蒙 `SettingsSupport.buildUserLine` meta `XS` 11/400）；补导入。
  - `AdminHomeScreen.kt` **1→0**：平台说明 → `caption` 11/400（Web `/admin` 身份行 11/400 / Figma 概览权限文案 11/400；Android-only 管理入口页无独立画板，登记）。
  - `AdminAuditScreen.kt` **6→6**：`AuditRow`「操作者 · 时间」拆行——操作者保持 `labelSmall` 11/500，分隔符 + 时间改 `bodyMedium` 12/400（对齐 Figma 审计时间列 12/400）；`Format.kt` 新增 `TimeFormat.dateTime()`（`yyyy-MM-dd HH:mm`，对齐 Web `formatDateTime` / Figma `2026-12-07 01:00`），审计行与详情时间改用它（不再用 `TimeFormat.relative`/`absolute`）。
  - `BottomNav.kt` **1→1**：未选中 `Normal`→`Medium` 500（Web `NavTab` 未选 `font-medium` 500 / 鸿蒙 `PhoneLayout` 未选 `MEDIUM` 500 / Figma 移动画板 Dock 11/500）；选中仍 `SemiBold` 600 + 指示条（§18）。
  - **Web**：`SectionHead.svelte` action 链接加 `font-medium`（11/500，对齐 Figma 搜索/附近枢纽「查看全部/清除」11/500；`SectionHead` 为跨页共享原语，同步生效）。
  - **鸿蒙**：`SearchPage.ets` `buildDiscoverySectionHeadAction`「查看全部」加 `MEDIUM` 500（对齐 Figma/Web/Android）。
  - 保留：`SearchScreen.kt` 1 处 `labelSmall` 11/500（Figma 搜索动作 canonical）；`MomentCard.kt` 3 处（compact 作者/计数 Figma 11/500 + 搜索热门动态无样本未改）；其余 11/500 canonical 项保留。
- **Figma 同步与门禁**：画布**不改稿**（探针/实拍即 canonical）；跨端 C104 断言（**改造前实测红 16 → 绿 0**，同步更新 C97 `AdminHomeScreen` 断言）；画布门禁仍 43 条、前端规则仍 44 条。
- **登记**：① `AdminHomeScreen` 为 Android-only 管理入口页无独立 Figma 画板（Figma 为管理概览），按 Web `/admin` / Figma 概览 11/400 口径；② 关系画板仅 `黑名单` tab 11/400、无屏蔽用户行样本，三端行 meta 统一 11/400；③ 审计行/详情时间改用完整 `yyyy-MM-dd HH:mm`，`TimeFormat.absolute`（`MM-dd HH:mm`）其他业务保持不动；④ 规范页 `Navigation/Dock` 组件 10/500 vs App 移动画板 Dock 11/500（按 App 画板/Web/鸿蒙口径：未选 500、选中 600，登记组件/画板差）；⑤ `SectionHead` action 改 11/500 作用于全站「查看全部/清除」文字链；⑥ `labelSmall` backlog **42/20 → 39/18**（`BlockedUsersScreen` / `AdminHomeScreen` 2 行移除；表 18 行合计 39）。
- **验证**：跨端 C104 **红 16 → 绿 0**；`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44 条 / 413 文件）；`bun run check` exit 0；vitest SectionHead/NavTab 2 文件 9 passed；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**Figma 画板实拍**（真实 PNG 390×891）：`figma-admin-audit-mobile.png` / `figma-search-mobile.png` + `probe_c104_screens_out.json` + `probe_c104_nav_screen_out.json`；无 Android/鸿蒙端上实拍（无设备：`device-check.txt` adb 空、hdc `[Empty]`）。

### 20.46 Android 管理后台列表视觉对齐：名称 12/400 + 状态/级别/权限/标签 Badge 胶囊（C105）

- **Figma 实测**：管理后台-用户 `1297:104854` 昵称 `阿榆` **12/400**、状态 `正常` **10/500** 软底药丸；管理后台-群组 `1297:104362` 群名/群主/成员数单元格 **12/400**（表头 `群主/成员数` 11/500）；管理后台-标签 `1297:104755` `#云龙湖` **10/500**（accent 胶囊）；管理后台-权限 `1297:104460` 角色名/管理员昵称/角色列 `—` **12/400**、`7 项/8 项` 与 `superadmin` **10/500** 徽章；管理后台-公告 `1268:104159` 级别文案 `信息/警告/严重`、行标题 **12/400**、级别 `信息/警告` **10/500**。Web 对应页已对齐（表格 `text-sm` 12/400 + `Badge` 默认 sm：accent/danger/warning/neutral/online，`truncate`）。
- **修复（Android 7 文件；Web / 鸿蒙已对齐零改动；`labelSmall` 保持 39/18）**：
  - `components/Badge.kt`：`Text` 补 `overflow = TextOverflow.Ellipsis`（已有 `maxLines = 1`；对齐 Web `truncate`，长昵称/标签在胶囊内省略不撑破）。
  - `screens/AdminUsersScreen.kt`：昵称 `bodyLarge` 14 → `bodyMedium` **12/400**；状态纯文字 `micro.copy(Medium)` → `Badge(SM, DANGER/ONLINE)` 软底胶囊（对齐 Figma 10/500 状态药丸 / Web Badge sm）。
  - `screens/AdminUserDetailScreen.kt`：状态 → `Badge(SM, DANGER/ONLINE)`（Android-only 用户详情无独立画板，沿用后台状态徽章口径）。
  - `screens/AdminTagsScreen.kt`：标签名 `bodyLarge` → `Badge("#" + name, ACCENT, SM)`；`已屏蔽` → `Badge(DANGER, SM)`（Figma 标签画板无已屏蔽行，按 Web Badge danger）。
  - `screens/AdminAnnouncementsScreen.kt`：`AnnouncementSeverities` 文案 `通知/警告/错误` → `信息/警告/严重`（对齐 Figma/Web）；标题去掉 `[级别] ` 前缀并改 `bodyMedium` **12/400**，级别改 `Badge(SM, NEUTRAL/WARNING/DANGER)` 置于标题与时间之间。
  - `screens/AdminGroupsScreen.kt`：群名与 meta（成员/群主/创建于，Android 合并一行）`bodyLarge`/`bodySmall` → `bodyMedium` **12/400**；解散确认对话框 `bodySmall` 保留 1 处。
  - `screens/AdminRbacScreen.kt`：`AdminRow` 昵称 **12/400** + `superadmin` / `N 项` `Badge(SM, ACCENT/NEUTRAL)`，角色列独立成行 **12/400**（无角色显示 `—`，移除 `roleSuffix` 内联拼接）；`RoleRow` 角色名 **12/400** + 权限数 `Badge("N 项", NEUTRAL, SM)`。C98 / C100 登记的「Android 状态纯文字无胶囊」「角色名/管理员昵称 14/400 未改」在本节一并收口。
- **Figma 同步与门禁**：画布**不改稿**（探针与实拍即 canonical）；跨端 C105 断言（**改造前实测红 40 → 校准 1 条期望后绿 0**，同步更新 C98/C100 旧 `micro.copy(Medium)` 断言 1→0 由 Badge 断言接管）；画布门禁仍 43 条、前端规则仍 44 条；`labelSmall` 保持 **39/18**（本轮不涉 `labelSmall`）。
- **登记**：① `AdminUserDetailScreen` 为 Android-only，无 Figma 独立画板；② 标签 `已屏蔽` Figma 无行样本，按 Web Badge danger；③ `AdminGroupsScreen` 成员/群主/创建时合并一行（Android 适配，Web 表格分列）；④ `AdminAnnouncementsScreen` 标题/级别/时间单行排列（Web 表格分列）；⑤ `AdminRbacScreen` 管理员行角色列拆行 + 最近授权/权限键列表为 Android 卡片附加；⑥ `AdminTagsScreen` `状态管理` 为 Web 操作列文案（Android 用开关），不改；⑦ 剩余 `labelSmall` backlog 39/18 不强行归零。
- **验证**：`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44/413）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**Figma 画板实拍**（真实 PNG 390×891）：`figma-admin-users-mobile.png` / `figma-admin-tags-mobile.png` / `figma-admin-rbac-mobile.png` / `figma-admin-announcements-mobile.png` / `figma-admin-groups-mobile.png` + `probe_c105_admin_out.json`；无端上实拍（无设备：`device-check.txt` adb 空、hdc `[Empty]`）。

### 20.47 我的分享状态药丸/文案与鸿蒙富卡副标 meta 对齐（C106）

- **Figma 实测**：我的分享移动 `1299:2325`：状态药丸 `有效` **11/500**（绿色软底胶囊），标题 **12/500**、副标 `瞬间 · 鹿鸣` **11/400**、时间 **11/400**、动作 `复制链接/撤销` 11/500；Web `SharesPage`：`shareAvailabilityLabel` = `有效`/`已失效`，`<Badge size="status" tone={active ? 'online' : 'neutral'}>`，副标/时间 `text-xs text-text-secondary` 11/400，有效期 `· 有效期至 …` 并入时间行。Android `MySharesScreen` 状态仍为描边 `OUTLINE`（长期有效/有效期至）与 `WARNING` 已撤销，失效提示用 `labelSmall` 11/500；鸿蒙 `MySharesPage` 状态文案 `进行中/已撤销`（info/warning 软底），富卡副标 `MD` 14/400、分享代码与 类型/创建/有效期 meta 12/400。
- **修复（Android 1 文件 + 鸿蒙 1 文件；Web 已对齐零改动；`labelSmall` 39/18 → 38/17）**：
  - Android `MySharesScreen.kt`：状态药丸改 `Badge(text = "有效", tone = BadgeTone.ONLINE, size = BadgeSize.STATUS)` / `Badge(text = "已失效", tone = BadgeTone.NEUTRAL, size = BadgeSize.STATUS)`（对齐 Figma 绿色软底 `有效` / Web Badge status online·neutral；删除 OUTLINE/WARNING 分支）；创建时间行并入 ` · 有效期至 …`（对齐 Web），仍 `caption` 11/400；失效分支 `链接已失效` 由 `labelSmall` 11/500 改 `caption` 11/400（状态已由上方「已失效」药丸承载，行移除 backlog）。
  - 鸿蒙 `MySharesPage.ets`：`shareStatusText` `进行中/已撤销` → `有效/已失效`；`shareStatusColor`/`shareStatusBackground` 改 `textStatusOnlineOnSoft + getSoftStatusBackground('success')`（有效）/ `textSecondary + getSoftStatusBackground('neutral')`（已失效），对齐 Web Badge status online/neutral；富卡**内容标题** `LG` 16 → `SM` 12 + Medium（对齐 Figma 我的分享标题 12/500 / Web `text-sm font-medium` / Android `titleSmall`）；副标 `MD` 14 → `XS` 11 + `textLineHeight(XS)` + 单行省略，`分享代码` 与 `类型/创建/有效期` meta 12 → `XS` 11 + `textLineHeight(XS)`（对齐 Figma 列表 meta 11/400 / Web text-xs）；顺带移除不再使用的 `lineHeightFor` 导入。
- **Figma 同步与门禁**：画布**不改稿**（我的分享 `1299:2325` 即 canonical）；跨端 C106 断言（**改造前实测红 22 → 绿 0**，同步更新 C71 状态药丸断言为 2 分支与 C101 MyShares 计数断言）；画布门禁仍 43 条、前端规则仍 44 条；`labelSmall` **39/18 → 38/17**（`MySharesScreen.kt` 行移除；表 17 行合计 38）。
- **登记**：① 鸿蒙 `MySharesPage` 仍为富卡形态（封面/分享代码/类型·创建·有效期/分享状态独立区 + `撤销分享` 按钮）与 Figma/Web 列表行版式差（含 48 缩略图、按钮 `复制链接`/`撤销`、状态位右上）→ 本轮仅对齐字号/文案/状态色语义，版式差登记；② Android 分享卡无缩略图、类型徽章置顶，版式差保留登记；③ Figma 无已失效分享样本，已失效文案/tone 按 Web `shareAvailabilityLabel` / Badge neutral；④ 后端 `is_revoked` 口径为「过期与撤销统一呈现为不可用」（`backend-go/internal/modules/share/repo_postgres_read.go` + 契约测试），三端统一用 `已失效` 表达，不再出现 `已撤销`/`进行中` 混合文案；⑤ 鸿蒙副标保留 2 行（Android/Web 可换行，仅字号对齐），富卡标题 16 → 12/500；⑥ Web 零改动；⑦ 剩余 `labelSmall` backlog 38/17 逐批处理。
- **验证**：`check-cross-platform-colors` exit 0；`check-component-consistency` exit 0（44/413）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**Figma 画板实拍**（真实 PNG 390×891，复用 C101 同一未改画板）：`figma-shares-mobile.png` + `probe_c106_shares_out.json`；无端上实拍（无设备：`device-check.txt` adb 空、hdc `[Empty]`）。

### 20.48 个人中心 / 他人主页「分区标题 + 分区计数」跨端档位对齐（C107）

- **Figma 实测（复用 C95 归档探针，画布未改）**：个人中心移动 `1299:2374`：`我的内容` **14/500**、副标 `内容与关系资产` 11/400、统计标签 11/500、行标题 `我的瞬间` 14/500 + 计数 `6 条` 11/500；他人主页移动 `1299:4095`：`最近瞬间` **14/500** + 计数 `3` **11/500**、`群组` **12/500** + 计数 `3` **12/500**、群组名 `黄楼夜读角` 12/500；平板 `1302:10045` / 桌面 `1303:19111`：`最近瞬间` 计数 11/500、`群组` 12/500 + 计数 12/500、`反应过的瞬间` 12/500 + 计数 12/500、群组名 12/500、成员数 11/400。
- **口径（14px 与 12px 分档）**：14px 分区头画布 500 = 加权表达 → 代码 **14/600**（`docs/harmony-rebuild-decisions.md:34`「Figma 标题用 Medium 是设计稿对加权标题的表达（Noto Sans SC 无 SemiBold 档），Web / Android / 鸿蒙代码均为 semibold」+ `docs/figma-change-log.md` 搜索 SectionHead 案例「Figma 三端搜索画板 14 个 SectionHeader 标题字重由 Regular 统一为 Medium…与三端实现的 SemiBold 视觉近似」）；12px 次级分区头与行标题画布 500 → 代码 **12/500**（`docs/design-system.md` §20.37 设置页实测「分区标题 14/500、行标题 12/500」）。
- **修复（Android 3 文件 + 鸿蒙 1 文件；Web 零改动已对齐）**：
  - Android `MeScreen.kt`：`我的内容` 分区头 `titleSmall`(12/500) + `SemiBold` → `bodyLarge`(14) + `SemiBold` = **14/600**（对齐 Web `SectionHead variant="section"` `text-md font-semibold` / 鸿蒙 `ProfileDataSection` `MD + SEMIBOLD`）。
  - Android `UserProfileScreen.kt`：`最近瞬间` 分区头同口径 → **14/600**；`群组` / `反应过的瞬间` 分区头 `titleSmall + SemiBold`(12/600) → `titleSmall` 纯 **12/500**（画布三断点 12/500 / Web `UserCollections` h2 `text-sm font-medium`）；两处分区计数 `labelSmall`(11/500) → `HotSpotTextStyles.numeric` **12/500**（画布 12/500 / Web 计数随 h2 继承 12/500）；群组行标题由共享 `ListRow` 的 **14/500** → `titleStyle = MaterialTheme.typography.titleSmall` **12/500**（画布群组名 12/500 / Web `text-sm font-medium` / 鸿蒙 `SM + MEDIUM`），顺带消除「12/500 的分区头低于自己 14/500 的行标题」倒挂。
  - Android `Surfaces.kt`：`ListRow` 新增可选参数 `titleStyle: TextStyle = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium)`（默认 14/500 不变，其余 30 处调用点不受影响），行标题改走 `style = titleStyle`。
  - 鸿蒙 `ExternalProfileView.ets`：`最近瞬间` 分区计数补 `WEIGHT.MEDIUM`（11/400 → **11/500**）；`buildSectionHeader`（`群组` / `反应过的瞬间` 两个调用点）标题 `MD + SEMIBOLD`(14/600) → `SM + MEDIUM` **12/500**、计数 `XS` 无字重(11/400) → `SM + MEDIUM` **12/500**；`最近瞬间` 标题保持 `MD + SEMIBOLD` 14/600。
  - Web `SectionHead.svelte` / `UserCollections.svelte` 已与画布一致（`最近瞬间` 14/600 + 计数 11/500；`群组`/`反应过的瞬间` h2 12/500 + 计数继承 12/500），零改动。
- **Figma 同步与门禁**：画布**不改稿**（目标档位画布已表达：14px 分区头 500 加权、12px 次级头与行标题 500）；跨端 C107 断言（**改造前实测红 12 → 绿 0**，同步更新 C95 `Android UserProfileScreen labelSmall 保留 5` → 3）；画布门禁仍 43 条、前端规则仍 44 条；`labelSmall` **38/17 → 36/17**（`UserProfileScreen.kt` 2 处分区计数移出）。
- **登记**：① 平板/桌面画板「最近瞬间」**无标题文本样本**（仅计数 11/500），14/600 的标题证据只有移动画板 `1299:4095`，其余为 Web/鸿蒙现状佐证；② 移动画板无「反应过的瞬间」分区头样本（平板/桌面有 12/500），按出现过的两个断点取 12/500；③ 分区头图标色三端不一（鸿蒙 `accentBackground` / Android `textPrimary` / Web `accent-default`），本轮只对齐字号字重，色差登记；④ §21.6 写「count 12 次级」，实际 `SectionHead` 计数为 11/500（C95 锁定，画布 `最近瞬间` 计数同为 11/500），§21.6 该处口径过时，待后续统一；⑤ 设置页行标题为 `titleSmall + SemiBold`（12/600）而画布行标题 12/500，属设置页域差异，本轮未扩范围 → **C108 已收口**（见 §20.49）；⑥ 剩余 `labelSmall` backlog 36/17 逐批处理；⑦ **端上字重实测**：本机（YAL-AL50）系统字体仅 HarmonyOS 单族字面（`HarmonyOS.ttf` / `HarmonyOSHans.ttf`，无独立 600 face），实测 `FontWeight.SemiBold(600)` 与 `FontWeight.Medium(500)` 在 12sp 上**渲染像素完全一致**（改前/改后「群组」分区头裁剪区 `maxdiff = 0`，对照项「2 成员」maxdiff = 1 为抗锯齿噪声）——即本轮「群组/反应过的瞬间」分区头 600→500 在该设备上不可见，属**实现口径对齐画布**（在有 600 字面的字体上才体现降权，如 Web 自托管字体）；可量化验证的字号档位变化（12→14 / 11→12 / 14→12）已在真机实测通过。
- **验证**：`check-cross-platform-colors` exit 0（改造前实测红 12 → 绿 0）；`check-component-consistency` exit 0（44/413）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（首次全量 44 tasks；pre-commit 复跑 42 tasks = 20 executed + 22 up-to-date）。**Android 真机实拍**（YAL-AL50 / Android 10 / serial `WQCDU20414003234`，1080×2340@3x，`adb reverse tcp:8888` 联调远程 WSL 正主栈，账号 @qa）：`device-04-me-before.png` / `device-01-me-top.png`（个人中心，改前/改后）与 `device-05-profile-before.png` / `device-02-profile-top.png`（他人主页，改前/改后同滚动位置）、`device-03-profile-groups.png`（他人主页滚到群组区），改前/改后同屏对照——`我的内容` 文本盒高 **48px → 55px**（12sp → 14sp）、`最近瞬间` 48px → 55px、`群组`/`反应过的瞬间` 计数 39px → 42px、群组行标题 55px → 48px（12sp），即画布「14px 主分区头 + 12px 次级分区头」两级结构在真机成立（口径见 `.workwork/evidence/c107/device-typography-measurements.md`）。Figma 侧证据为 **C95 归档探针 JSON（复用，画布未改）**，本轮 Figma 远程通道 fetch failed 无新实拍；鸿蒙端无设备（`hdc list targets` `[Empty]`），无鸿蒙实拍。
### 20.49 设置页「分区标题 + 行标题 + 账号名 + 编辑资料动作」跨端档位对齐（C108）

- **Figma 实测（复用 C96 归档探针，画布未改）**：设置移动 `1299:3818` / 平板 `1302:9713` / 桌面 `1303:18493`，三断点一致——分区标题 `账号信息`/`外观与显示`/`地图与位置`/`系统与关于`/`通知偏好`/`隐私与安全` **14/500**；分区副标 11/400；行标题 `鹿鸣`/`应用主题`/`外观模式`/`地图源`/`推送通知`/`附近新瞬间通知`/`私密账号`/`位置共享`/`社交列表可见`/`群组列表可见`/`反应瞬间可见`/`允许被关注`/`我的举报`/`我的分享`/`关于 HotSpot`/`退出登录当前账号` **12/500**；`编辑资料` **11/400**（次色，见 C96 归档画板实拍 `figma-settings-mobile.png`）；账号邮箱 `hello@hotspot.io` 11/400；`已登录` pill **10/500**。
- **口径（沿用 C95/C107 分档）**：14px 分区标题画布 500 = 加权表达 → 代码 **14/600**（`harmony-rebuild-decisions.md:34` + figma-change-log 搜索 SectionHead 案例）；12px 行标题与账号名画布 500 → 代码 **12/500**（§20.37 设置页实测同源）；11px 次级文字画布 400 → 代码 **11/400**。
- **修复（Android 1 文件 + Web 1 文件 + 鸿蒙 1 文件）**：
  - Android `SettingsScreen.kt`：
    - `SettingsSectionTitle`（9 个分区共用）分区标题 `titleSmall + SemiBold`(12/600) → `bodyLarge + SemiBold` **14/600**（对齐 Web `SettingsSection` `text-md font-semibold` / 鸿蒙 `SettingsGroupLabel` `MD + SEMIBOLD`）。
    - 行标题 10 处（`附近新瞬间通知`/`账号可见性`/`位置共享`/`允许被搜索`/`允许关注`/`允许私信`/`应用主题`/`外观模式`/地图锚点名/`VisibilityToggle` 标题）`titleSmall + SemiBold`(12/600) → `titleSmall` 纯 **12/500**（画布行标题 12/500 / Web `SettingRow` `text-sm font-medium` / 鸿蒙 `SettingsEntryRow`/`SettingsControlRow`/`SettingsToggleRow` `SM + MEDIUM`）。
    - 设置页 `ListRow` 行标题 11 处（`我的举报`/`我的分享`/`升级为正式账号`/`修改密码`/`登录设备`/`删除账号`/`版本`/`检查更新`/`屏蔽名单`/`管理后台`/`退出登录`）由共享 `ListRow` 默认 **14/500** → 传 `titleStyle = MaterialTheme.typography.titleSmall` **12/500**（复用 C107 已加的可选参数；`ListRow` 默认值本身不变，其余 18 处调用点——管理后台 8 / 搜索 7 / 我的群组 1 / 群组详情 1 / 他人主页 1——不受影响）。
    - 账号名 `bodyLarge + SemiBold`(14/600) → `titleSmall` **12/500**（画布 `鹿鸣` 12/500 / Web `text-sm font-medium` / 鸿蒙 `SM + MEDIUM`）。
    - 「编辑资料」`labelMedium`(12/500) + `colors.accent` → `HotSpotTextStyles.caption` **11/400** + `colors.textSecondary`，chevron `tint` 同步 `textSecondary`（画布 11/400 次色 / Web `text-xs text-text-secondary` / 鸿蒙 `XS` + `textSecondary`）。
  - Web `frontend/src/routes/(app)/settings/+page.svelte`：账号名 `text-sm font-semibold`(12/600) → `text-sm font-medium` **12/500**（该文件 `font-semibold` 归零）。
  - 鸿蒙 `features/settings/pages/SettingsPage.ets`：账号名 `.fontWeight(SEMIBOLD)` → `.fontWeight(MEDIUM)` **12/500**（`SM` 字号不变）。
- **Figma 同步与门禁**：画布**不改稿**（目标档位画布已表达，三端均为画布的离群端）；跨端 C108 断言（**改造前实测红 9 → 绿 0**，同步更新 C96 `Android SettingsScreen caption 18` → 19、C107 `ListRow titleStyle` 断言措辞）；画布门禁沿用上批 43 条（本轮 Figma 远程通道 fetch failed，**未复跑**）、前端规则仍 44 条；`labelSmall` **36/17 不变**（本轮未动 `labelSmall`）。
- **登记**：① 无稿内直接样本的行按行标题角色类推 12/500：`允许被搜索`/`允许私信`/`账号可见性`/地图锚点名/`升级为正式账号`/`修改密码`/`登录设备`/`删除账号`/`版本`/`检查更新`/`屏蔽名单`/`管理后台`/`退出登录`；② Android 地图与位置区内容为「锚点位置」而画布为「地图源（底图切换）」，内容差保留登记，本轮只对齐字号字重；③ 鸿蒙 `ThemeSheet`（大图预览补充弹层，web 无对应）选项名 `LG + MEDIUM`(18/500) 画布无样本，按平台补充入口登记不改；设置页内联选卡 `SettingsThemeSegmentCard`/`SettingsAppearanceOptionTile` 11/600 沿用 C96 口径；④ Android `ListRow` 默认仍 14/500（画布无对应样本）；⑤ §21.6 原写「count 12 次级 / 查看全部 12 accent」为过时口径，实际 `SectionHead` 计数与查看全部均为 **11/500**（C95/C107 锁定，画布 `最近瞬间` 计数同为 11/500）——本轮已更正；⑥ **端上字重实测**：本机（YAL-AL50）系统字体仅 HarmonyOS 单族字面（无独立 600 face），`FontWeight.SemiBold(600)` 与 `FontWeight.Medium(500)` 在 12sp 上渲染像素完全一致（C107 已测 maxdiff = 0）——即本轮行标题 600→500 降权在该设备不可见，属**实现口径对齐画布**；可量化验证的字号档位变化（分区标题 12→14、账号名 14→12、编辑资料 12→11、ListRow 行标题 14→12）已在真机实测通过。
- **验证**：`check-cross-platform-colors` exit 0（改造前实测红 9 → 绿 0）；`check-component-consistency` exit 0（44/413）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks）。**Android 真机实拍**（YAL-AL50 / Android 10 / serial `WQCDU20414003234`，1080×2340@3x，`adb reverse tcp:8888` 联调远程 WSL 正主栈，账号 @qa）：`device-01-settings-top-before.png` / `device-01-settings-top-after.png`（账号卡 + 通知偏好，改前/改后同滚动区段对照；改后分区标题变大，其后内容整体下移约 35px，故为同区段而非像素级同屏）、`device-02-settings-scrolled-before.png` / `device-02-settings-scrolled-after.png`（互动与发现 + 资料展示）、`device-03-settings-rows-before.png` / `device-03-settings-rows-after.png`（外观与显示 + 地图与位置 + 系统与关于）——`uiautomator` 文本盒高实测：分区标题 **48px → 55px**（12sp → 14sp）、账号名 **55px → 48px**（14sp → 12sp）、「编辑资料」**48px → 44px**（12sp → 11sp）、`ListRow` 行标题（`版本`）**55px → 48px**（14sp → 12sp）；颜色量化：编辑资料主色 **RGB(91,156,246) accent → RGB(163,177,196) 次色灰**。口径见 `.workwork/evidence/c108/device-typography-measurements.md`。Figma 侧证据为 **C96 归档探针 + 归档画板实拍 `figma-settings-mobile.png`（复用，画布未改）**，本轮 Figma 远程通道 fetch failed 无新实拍；鸿蒙端无设备（`hdc list targets` `[Empty]`），无鸿蒙实拍。

### 20.50 通知中心 / 关系页 / 我的举报 字号档位对齐（C109）

- **Figma 实测（复用 C91/C101 归档探针，画布未改；node 级实测含节点 id + 坐标 + 颜色）**：
  - 关系页（`1299:2200`-`1299:2206`，**同 y=5170、x 步进 72** 的 tab 行）：`好友` **11/500**（选中色 RGB(39,82,154) accent）、`关注`/`粉丝`/`黑名单` **11/400**（次色 RGB(71,88,111)）；tab 计数 `5`/`6`/`6` **10/400**；搜索框 `搜索好友…` 14/400；关系行 `小满`/`Mika`/`野原`/`阿禾`/`巡检员` **12/500**、`在线`/`离线` **11/400**、`发消息` **11/500**、@handle **11/400**。
  - 通知中心（`1299:3531`-`1299:3540`，同 y=9274 的 tab 行）：`全部` **12/500**、其余 6 个 tab **12/400**（**与关系页 11px 不同板不同档**）；通知行动作文案 `关注了你`（`1299:3575`）**12/400**、发送者名 `林一`（`1299:3577`）**12/500**、时间 **11/400**；组标 `新消息` 10/500 + 计数 11/500。
  - 我的举报（`1299:2287`）：`全部` **11/500**、`待处理`/`已处理` **11/400**。
- **口径**：11px 选项标签 / tab 标签（画布选中 500 = 加权表达 → 代码 **600**，未选 400）；12px 行标题（画布 500 → 代码 **500**，同 C107/C108 分档）；12px tab 标签按画布板逐板取值（通知中心 12、关系页 11、我的举报 11）。
- **修复（Android 3 文件 + 鸿蒙 3 文件；Web 零改动已对齐）**：
  - Android `NotifyScreen.kt`：通知行标题 `bodyLarge`(14/400·600) → `titleSmall` **12**（画布动作文案 12/400；Web `NotifyRow` `text-sm` 12、鸿蒙 `NotificationCenter` `SM` 12 已对齐）。
  - Android `RelationshipsScreen.kt`：关系行昵称 2 处 `bodyLarge + Medium`(14/500) → `titleSmall` **12/500**（画布 1299:2219 12/500；Web `EntityRow` `text-sm font-medium` 12/500 已对齐）；关系页 tab 标签 `bodyMedium`(12) → `bodySmall` **11**、选中标签色 `colors.textPrimary` → `colors.accent`（画布 39,82,154；Web pills 变体 accent-soft 底 + accent 字、鸿蒙 `TabsPillGroup` accentMuted 底 + accent 字已对齐）。
  - Android `ReportsScreen.kt`：我的举报筛选 tab 标签 `labelMedium`(12) → `bodySmall` **11**（画布 11/500 选中；Web `TabBar` pills `text-xs` 11 已对齐）。
  - 鸿蒙 `SettingsSupport.ets` `buildUserLine`：关系行昵称 `FONT.SIZE.MD`(14) → `FONT.SIZE.SM` **12/500**（画布 12/500；Web 已对齐）。
  - 鸿蒙 `TabsPillGroup.ets`：新增可选参数 `labelSize: number = DesignConstants.FONT.SIZE.SM`（**默认 12 不变**），标签改走 `.fontSize(this.labelSize)`；`RelationshipHubPage.ets`（关系页）与 `MyReportsPage.ets`（我的举报）传 `labelSize: DesignConstants.FONT.SIZE.XS` → **11**（画布 11/500 选中；Web pills 11 已对齐）。计数胶囊仍 10fp Regular 400 不变。
- **Figma 同步与门禁**：画布**不改稿**（目标档位画布已表达，偏差全在三端实现侧）；跨端 C109 断言（**改造前实测红 10 → 绿 0**，同步 C91 `Android NotifyScreen titleSmall 2` → 3）；画布门禁沿用上批 43 条（本轮 Figma 远程通道间歇 fetch failed，未复跑）、前端规则仍 44 条；`labelSmall` **36/17 不变**。
- **登记**：① 画布两板 tab 档位不同（关系页/我的举报 11px vs 通知中心 12px）→ 按板逐一对齐，**共享组件默认值不动**（鸿蒙 `labelSize` 默认 12、Web `TabBar` pills 11 不动）；② 鸿蒙 `MomentPage`/`MomentsFeedPage` 的 pills 变体仍 12（画布无样本），与 Web pills 11 存在跨端差；③ Android 关系页选中下划线（18×2dp accent）画布无样本；④ `发消息` 动作按钮画布 11/500，Android/鸿蒙 12（共享 Button 原语 small 档）、Web `text-xs` 11 → 共享原语档，登记不改；⑤ Android 通知行把「actor：preview」合在副行 11/400 且时间在首行右侧，画布为 `[actor 12/500 + 正文 12/400]` / `[时间 11/400]` 两行结构（Web/鸿蒙已按画布）→ 本轮只对齐标题行字号，结构差登记；⑥ 通知行字重差：Android 已读 400/未读 600、鸿蒙已读 500/未读 600、Web actor 已读 500（画布静态板仅一组样本）→ 登记；⑦ 关系行画板仅好友行样本，黑名单行昵称按行标题角色类推 12/500；⑧ 关系页画板页标题 `关系` 18/500 vs 三端统一 20px（页头标题统一 20px 为既有门禁口径）→ 登记不改；⑨ 我的举报画板 tab 仅 3 个，Android 另有 `已驳回` → 内容差登记。
- **验证**：`check-cross-platform-colors` exit 0（改造前实测红 10 → 绿 0）；`check-component-consistency` exit 0（44/413）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks，全量执行）。**Android 真机实拍**（YAL-AL50 / Android 10 / serial `WQCDU20414003234`，1080×2340@3x，`adb reverse tcp:8888` 联调远程 WSL 正主栈，账号 @qa，**深色主题**；亮色主题本轮未实拍）：`device-01-relations-before.png` / `device-01-relations-after.png`（关系页）、`device-02-notify-before.png` / `device-02-notify-after.png`（通知中心）、`device-03-reports-before.png` / `device-03-reports-after.png`（我的举报）——`uiautomator` 文本盒高实测：关系页 tab 标签 **48px → 44px**（12sp → 11sp）、关系行昵称 **55px → 48px**（14sp → 12sp）、通知行标题 **55px → 48px**（14sp → 12sp）、我的举报 tab 标签 **48px → 44px**（12sp → 11sp）；通知中心 tab 标签 48px（12sp）与 tab 计数 35px（10sp）未变。口径见 `.workwork/evidence/c109/device-typography-measurements.md`。Figma 侧证据为 **C91/C101 归档探针（复用，画布未改）**，本轮 `figma-mcp shot`/`get_metadata` 持续 fetch failed 无新实拍；鸿蒙端无设备（`hdc list targets` `[Empty]`），无鸿蒙实拍。

### 20.51 通知行结构与文案语义对齐画布（C110）

- **画布实测（复用 C91 归档探针，画布未改；node 级含 id + 坐标）**：通知中心行 `1299:3577` `林一` **12/500**（x=1070, y=9562）与 `1299:3575` `关注了你` **12/400**（x=1099, y=9561，**同行相邻**）构成第一行；`1299:3578` `12月8日 00:30` **11/400**（x=1070, y=9580）为第二行（与第一行同起点 x）；公告行 `1299:3624` `近期系统维护通知` **12/400** + `1299:3625` 时间 **11/400`，**无发送者名**。
- **口径**：通知行 = 「发送者名 12（画布 500；代码已读 500 / 未读 600，既有「未读加重」约定）+ 动作文案 12/400」同行 + 「时间 11/400」第二行；**无发送者**的通知（契约 `report_resolved` / `report_dismissed` / `group_application_accepted` / `system_announcement`）只渲染文案行 + 时间行。
- **修复（三端）**：
  - Android `NotifyScreen.kt`：通知行由「类型短语 + 时间右对齐 / `actor：preview` 副行」改为画布口径；新增 `notifyHeadline`（`AnnotatedString`：发送者名 span + 空格 + 文案 span，单行 + Ellipsis）、`notifyActorName`（契约 `actor → user → applicant → rejected_by` 取值链，无则空串）、`notifyPhrase`（逐条对齐 `spec/api_spec_notify.md` 与 Web/鸿蒙文案表）、`notifyDistanceSuffix`（≤1000m 走米、否则 km）；删除旧 `notifyTitle` / `notifyBody` 类型短语表。
  - Web：文案与发送者映射抽到共享模块 `notify-view.ts`（`notifyActorOf` / `notifyPhraseOf`，与鸿蒙 `buildNotificationMessage`、Android `notifyPhrase` 同口径）；`useNotifyData.svelte.ts` 调用共享映射，其中补 `mentioned` 分支 —— 契约里 `mentioned` 只有 `actor` + `target_type` + `comment_preview`，**没有 `message`**，旧实现落到 else 分支取 `payload.message` → 通知行文案空白；`NotifyRow.svelte` 无发送者时不渲染空名与前导空格；新增 `__tests__/notify-view.test.ts` 契约用例（13 条）+ `NotifyRow.test.ts` 补 2 条渲染断言。
  - 鸿蒙 `NotificationCenter.ets`：`getActorName` 去掉「有人」占位名兜底（契约中无发送者的通知只显示文案）。
- **Figma 同步与门禁**：画布**不改稿**（目标结构画布已表达，偏差全在三端实现侧）；跨端 C110 断言（22 条）**改造前实测红 22 → 绿 0**（同步 C91 `titleSmall` 措辞、C109 通知行断言改为计数式 `titleSmall` 3 处）。
- **登记**：① 画布发送者名为 500，Web/鸿蒙/Android 未读为 600（既有「未读加重」约定；本轮只让 Android 与 Web/鸿蒙一致，不动画布与既有约定）；①b **信息量变化**：群邀请通知行由「类型短语 + payload.message 预览（青砚：夜读角本周读…来吗？）」改为「青砚 邀请你加入 黄楼夜读角」（群名口径，与 Web/鸿蒙一致），不再显示邀请留言预览；①c 未知类型兜底仍为 `payload.message ?: ''` —— 契约 15 类已全覆盖，未覆盖类型且无 `message` 时通知行文案为空（登记）；② 画布入群邀请是**独立双按钮卡**（`1299:3548`-`1299:3555`：群名 12/500 + `青砚 邀请你 · 12月7日 07:00` 11/400 + 接受/拒绝 11/500），三端通知中心均为**列表行 + 行内按钮** → 结构差登记不改；③ Android 公告走独立 `AnnouncementCard` 区块，与画布**通知行**非同一形态 → 另开批次核对，本轮只改通知行。**（C112 更正）** 画布 `1299:3624` / `1299:3625`（「近期系统维护通知」12/400 + 时间 11/400）是 `system_announcement` **通知行**样本，C110 已对齐；「平台公告卡」在当前画板（`1299:*`）**无样本**，其结构只有 2026-11-28 归档 change-log 记录的旧桌面板 `87:*` 散文口径，不作为画布对齐依据。
- **验证**：`check-cross-platform-colors` exit 0（改造前实测红 22 → 绿 0）；`check-component-consistency` exit 0（44/413）；`bun run check` exit 0；**vitest 175 文件 / 1075 用例全通过**（新增 `notify-view.test.ts` 13 条 + `NotifyRow.test.ts` 2 条）；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks 全量）。**Android 真机实拍**（YAL-AL50 / Android 10 / serial `WQCDU20414003234`，`adb reverse tcp:8888` 联调远程 WSL 正主栈，账号 @qa，**深色主题**）：`device-01-notify-before.png` / `device-01-notify-after.png`，`uiautomator` 实测首行 '林一 关注了你' [252,687][478,735] / 48px（12sp）、时间 '12月8日 00:30' [252,741][469,785] / 44px（11sp，第二行左对齐、与首行同起点），改前为时间首行右对齐 [767,689][984,733] + 副行 '林一' [252,741][318,785]；口径见 `.workwork/evidence/c110/device-structure-measurements.md`。Figma 侧证据为 **C91 归档探针（复用，画布未改）**，本轮 Figma 远程通道 fetch failed 无新实拍；鸿蒙端无设备（`hdc list targets` `[Empty]`），无鸿蒙实拍。
### 20.52 通知行细节收口：鸿蒙头像取 applicant + 距离后缀同口径（C111）

- **背景**：C110 顾问终审遗留 4 项 —— ① 鸿蒙通知行头像只读 `payload.actor`，而契约里 `group_application_received` 的发送者是 **applicant**，导致鸿蒙端群申请通知只显示类型图标（Web/Android 已按新链路显示申请人头像）；② Android 距离后缀米分支一律取整（`（800m）`）而 Web 打印原值（`（800.5m）`）；③ Web 发送者取值链比改造前多 `user` / `rejected_by` 两级兜底（需登记）；④ `mentioned` 三端均不使用契约可选字段 `comment_preview`（需登记）。
- **修复**：Android `NotifyScreen.notifyDistanceSuffix` 米分支改走新 helper `notifyMetersLabel`（整米输出整数、非整米保留原值，与 Web `useNotifyData` 同口径）；鸿蒙 `NotificationCenter` 抽出 `getActorObject`（`actor → user → applicant → rejected_by`），**头像与名称同源** → 群申请通知补头像。
- **门禁**：跨端 C111 断言（4 条）**改造前实测红 4 → 绿 0**；`labelSmall` 全仓 **36 处 / 17 文件不变**。
- **登记**：① 契约 `NotifyPayload` 未定义 `user` / `rejected_by` 两个发送者字段（`rejected_by` 明确不暴露审批者身份），三端的取值链兜底项实际不触发，仅为跨端同口径而保留；② `mentioned` 的 `comment_preview` 三端均未展示（画布无 `mentioned` 样本，三端口径一致），登记不改；③ 距离后缀已统一为 Web 口径（后端 `distance` 为米制 float，≤1000m 保留原值、>1000m 保留 1 位小数）。
- **验证**：`check-cross-platform-colors` exit 0（改造前红 4 → 绿 0）；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（44 tasks 全量）。**无端上实拍**：鸿蒙端无设备（`hdc list targets` `[Empty]`）；Android 距离差异仅在**小数米**时出现，而种子数据 `distance` 为整米（520）→ 端上不可见，故以门禁断言 + 文档登记为准，不放实拍图。
### 20.53 通知中心「入群邀请」分组：Android 补齐（对齐画布 1299:3541-3555）

- **背景**：画布「通知中心 · /notify」板（`1299:*`）有独立的**「入群邀请」分组卡**：分组标 + 计数 + 群头像 + 群名 + 「邀请人 邀请你 · 时间」+ 接受/拒绝双胶囊按钮。Web（`InvitesPendingCard`）与鸿蒙（`buildNotificationListEntries` 的 `'invites'` 分组）都已实现该分组，**Android 通知中心只有「新消息 / 已读」两组** —— 待处理邀请无法在通知中心处理（只能去「我的群组」页），与画布及另两端都不一致。
- **修复**：Android `NotifyScreen` 拉取 `groupRepository.receivedInvites()`（pending，与 Web `listMyInvites` 同源），在「新消息」之前渲染「入群邀请」分组（复用 `NotifyGroupHeader` → 分组标 10/500 + 计数 11/500），每条邀请一张 `SystemCard`：44dp 圆角方形群头像（Web `Avatar lg=44 rounded`，圆角 = 44×0.28 ≈ 12）+ 群名 **12/500**（`titleSmall`）+ 「邀请人 邀请你 · 时间」**11/400**（`bodySmall`）+ 右端竖排「接受」（accent 实底胶囊）/「拒绝」（软底胶囊）；处理走 `acceptInvite` / `rejectInvite`，成功后邀请分组与通知流按 `invite_id` 同步移除（Web `removeInvite` 同口径），失败走既有错误提示，处理中禁用按钮。
- **门禁**：跨端 C112 断言（**15 条**）**改造前实测红 15 → 绿 0**（13 条 C112 断言红 + 2 条 `titleSmall` 计数同步红 + 2 条「有待处理邀请时不显示空态」守卫断言红；Web / 鸿蒙两条跨端不变式改造前即绿）；`labelSmall` 全仓 **36 处 / 17 文件不变**（实测 `androidapp/`）。
- **登记**：① 接受/拒绝按钮画布 **11/500**，Android `SystemButton` SM 与鸿蒙 `SystemButton` small 均为 **12/500**（共享原语档位）→ 登记不改（与「发消息」按钮同先例），Web 因 `Button` 的 pill 形状强制 `text-xs` 恰好为 11/500；② 邀请通知行仍保留在「新消息 / 已读」（画布 `1299:3615`-`1299:3618` 亦如此），不去重；③ 头像 44dp 复用既有 `Dimens.avatarRow`（C85 为枢纽行式条新增的 44 档），未新增尺寸档；④ 有待处理邀请时通知流为空也不显示空态（邀请分组仍可见），与 Web 常驻渲染一致；⑤ 鸿蒙的「入群邀请」分组仍是「通知行 + 行内双按钮」形态（画布 / Web / 本批新版 Android 是「群头像 + 群名 + 邀请人·时间」卡片形态）→ 结构差异登记，留待后续批次（鸿蒙无设备 → 改后无端上实拍，取证成本高）；
- **验证**：`check-cross-platform-colors` exit 0（改造前红 15 → 绿 0）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）；`labelSmall` 实测 `androidapp/` 36 处 / 17 文件不变。**Android 真机实拍**（YAL-AL50 / Android 10 / `WQCDU20414003234`，**深色主题**，亮色主题本轮未实拍）：改前 = 基线 `3b46bb730` APK（**无该分组**，首分组即「新消息」）、改后 = C112 APK（分组标 39px = 10/500、群名 48px = 12/500、副行 44px = 11/400 → 与画布 `1299:3541` / `1299:3550` / `1299:3551` **逐值一致**，副行文案也逐字一致）。**接受 / 拒绝成功路径已在真机走通**（种子邀请已超 `expires_at` → 新建临时邀请 → 点「拒绝」→ 后端 200 + Toast「已拒绝邀请」+ 邀请卡与对应通知行同步消失），取证数据已从远程栈清理。Figma 侧为 C91 归档探针（node 级 id + 坐标 + 字号字重）+ 归档画板图（**复用，画布未改**；内容与探针逐项吻合，但原始抓取命令未留痕 → 仅作内容对照，画稿证据以探针 JSON 为准）；鸿蒙 / Web 本轮零改动（鸿蒙分组仍是「通知行 + 行内双按钮」形态 → 见登记⑤）。
### 20.54 通知中心「入群邀请」三端对齐画布卡片形态（鸿蒙补卡片 + 行内按钮收敛 + 公告 action_url 白名单，C113）

- **画布实测（复用 C91 归档探针，画布未改）**：通知中心板 `1299:*` 的「入群邀请」是**独立分组卡** —— 分组标 `1299:3541` **10/500** 次色、计数 `1299:3542` **11/500** 次色、群头像首字 `1299:3548` **18/500** accent、群名 `1299:3550` **12/500**、副行 `1299:3551`「青砚 邀请你 · 12月7日 07:00」**11/400**、「接受」`1299:3553` **11/500** accent 实底胶囊、「拒绝」`1299:3555` **11/500** primary 软底胶囊（右端竖排）；**邀请通知行 `1299:3615`-`1299:3618` 行内无接受/拒绝按钮**（动作只在卡片上）。
- **背景（C112 登记⑤的结构差 + 两个实现缺陷）**：C112 让 Android 对齐了卡片形态，但鸿蒙仍停在「通知行 + 行内双按钮」，Web 通知行也带行内双按钮 → 同一屏出现两组重复 CTA。叠加两处实现缺陷：① 鸿蒙「入群邀请」分组取自**通知流**，会渲染已过期/已处理的邀请（服务端只允许处理 pending），分组计数虚高（基线 HAP 显示「入群邀请 3」，真实待处理仅 1）；② Web 靠 `stripInviteRowActions` 在邀请列表加载后**抹掉**行内按钮 → 加载前会闪现行内 CTA。
- **修复（鸿蒙 1 文件 + Web 4 文件 + Android 1 文件）**：
  - 鸿蒙 `components/NotificationCenter.ets`：新增「入群邀请」**卡片分组**（置于「新消息」之前，分组标/计数复用 `buildGroupHeader` 10/500 + 11/500）；卡片 = 44 群头像（`AVATAR_SIZE.SMALL_PLUS` + `RADIUS.SM`=12 圆角 `shape:'square'`，对齐 Web 0.28×44 / Android `Spacing.md`=12dp）+ 群名 **12/500** + 「邀请人 邀请你 · 时间」**11/400** + 右端竖排接受/拒绝胶囊（`primary` accent 实底 / `surface` 软底，`pill` + `small`）；卡内距横 **12**（`SPACING.MD`）/ 纵 **14**（`SPACING.MD3`），对齐 Web `px-3 py-3.5`；数据源改 `ApiClient.getGroupInvites({})`（`fetch_received` 默认 pending，与 Web `listMyInvites` / Android `receivedInvites` 同源，失败静默）；通知行移除行内接受/拒绝，邀请通知行**回归「新消息 / 已读」**，按 `invite_id` 判定已处理则跳过渲染；接受/拒绝成功后同步移除卡片与对应通知行；平台公告补 `action_url` **http(s) 白名单** +「查看详情」`UIAbilityContext.openLink` 外跳（此前鸿蒙完全忽略 `action_url`）。
  - Web `notify/shared/NotifyRow.svelte`：删除行内接受/拒绝与 `actionPending` / `onAccept` / `onReject` 三个 prop；`notify/+page.svelte` 同步移除传参；`useNotifyData.svelte.ts` 删除 `stripInviteRowActions` 补丁（行内按钮已不存在，无需再抹除）；新增 `__tests__/InvitesPendingCard.test.ts`（卡片接受/拒绝回调 `invite_id`）并补 `NotifyRow.test.ts`「入群邀请通知行不渲染行内接受/拒绝按钮」。
  - Android `screens/NotifyScreen.kt`：公告 `action_url` 补 **http(s) 白名单**（`safeActionUrl`；此前直接 `ACTION_VIEW`，`javascript:` / `data:` 等协议存在注入式跳转面），非 http(s) 降级为纯文本、不再可点；邀请卡内距由 `PaddingValues(Spacing.md)` 统一为**横 12 / 纵 14**，头像↔文案↔按钮间距由 `Spacing.sm`(8) 统一为 **`Spacing.md3`(14)**（对齐 Web `gap-x-3.5`）。
- **终审补强（顾问终审后追加，三端同口径）**：① **邀请加载失败必须可见** —— 行内接受/拒绝收敛到卡片后，邀请列表拉取失败若仍静默，用户将无从处理任何邀请：Web `useNotifyData` 在 `invitesRes.code !== 0` 时提示「入群邀请加载失败，请稍后重试」（一次会话只提示一次，避免刷新反复弹）、Android `NotifyScreen` 拉取失败弹 Toast、鸿蒙 `loadInvites` 失败或业务码非 0 均走 `SystemToast.showError`；② **处理成功后通知落已读** —— 接受/拒绝后三端把对应邀请通知标记已读（Web `removeInvite` → `markRead(scope: ids)`、Android `markRead(notifyId)`、鸿蒙 `markInviteNotificationRead`），避免该行重新进入通知中心时回到「新消息」却已无任何操作入口（画布 `1299:3615-3618` 行内无按钮）；③ **同一次邀请的多条通知行全部落已读** —— 邀请被重复创建时服务端会各推一条通知（真机实测同一 `invite_id` 对应 2 条通知行），只标记第一条会留下一条仍为未读的死端行，三端改为按 `invite_id` 过滤出全部未读行一并落已读。
- **结构决策（端上实测现象，非审美取舍；成因未定位）**：鸿蒙邀请卡**移出通知 `List`**，作为独立区块渲染在通知列表上方 —— 端上实测：卡放在通知 `List` 内时，其「接受/拒绝」`SystemButton` 点击**无回调、无请求**（`uitest` 合成点击与 `uinput` 真实触摸注入两种方式均无效）；移出后按钮立即可用（C113 实测拒绝请求 200/code=0）。**C114 更正**：该现象**不能**推广为「ArkUI `List` 内 `Button` 不响应点击」—— 群页「我的群邀请」为**同样的** `List` → `ListItemGroup` → `ListItem` 结构，行内按钮实测**可点**；目前**已实测失效的只有通知中心这一处**，全仓其余 `List` 内按钮**尚未逐处核查**（不据此断言别处正常），**成因未定位**（C113 记的两个猜测均未经证实），详见 §20.55。移出后同时对齐 Web `InvitesPendingCard` 与画布的「邀请卡在上、通知列表在下」独立区块结构；分组标行补 `.width('100%')`（离开 `List` 后 `Column` 默认居中会让分组标跑到中间，画布 `1299:3541` 为左对齐）。
- **门禁**：跨端 C113 相关断言共 **34 条**（C113 块 33 + 更新 C112 鸿蒙分组断言 1）**改造前实测红 31 → 绿 0**（`check-cross-platform-colors`；3 条改造前即绿：Web `InvitesPendingCard` 保留接受/拒绝 2 条 + 鸿蒙 `markInviteNotificationRead` 早退守卫 1 条——基线尚无该方法）。断言覆盖鸿蒙卡片结构 / 字号档位 / 数据源 / 行内按钮移除 / 公告白名单、Web 行内按钮收敛与两条契约用例、Android 卡片内距与公告白名单，以及终审补强的三条：邀请加载失败必须可见、处理成功后通知落已读、同一次邀请的多条通知行全部落已读。
- **登记**：① 接受/拒绝按钮画布 **11/500** vs 三端共享原语 **12/500** → 登记不改（同「发消息」先例；鸿蒙端上实测按钮 44px = 12vp）；② 群头像首字三端均 **18.48**（0.42×44）vs 画布 **18** → 登记；③ 鸿蒙群头像圆角取 `RADIUS.SM`=12（对齐 Web/Android），此前 `SystemAvatar` 用 `'squircle'`（0.22 系数，GroupPage / SearchPage / ChatPageHeader 等 **6 处**群头像）→ **C115 已收敛**（6 处统一改 `'square'` = 12vp，见 §20.56）；④ **入群申请行内批准/拒绝保留**（画布无该样本，不动）；⑤ **鸿蒙无真机**（`hdc list targets -v` 复测 `[Empty]`），本轮证据取自**模拟器**，不得当作真机结论；⑥ **C114 更正**：C113 登记的「ArkUI `List` 内 `Button` 不响应点击」**过宽** —— 群页「我的群邀请」同结构实测**可点**（见 §20.55）；目前**已实测失效的只有通知中心这一处**，其余 `List` 内按钮**未逐处核查**，**成因未定位**；⑦ **Web 本轮无浏览器实拍**（线上为远程 WSL 正主栈的 C112 版本），Web 侧以契约测试作证。
- **验证**：`check-cross-platform-colors` exit 0（改造前红 31 → 绿 0）；`bun run check` exit 0（svelte-check 0 errors / 1 既有 warning）；notify vitest **5 文件 / 27 用例全绿**（新增「邀请通知行无行内按钮」「卡片接受/拒绝回调 invite_id」两例）；鸿蒙 `assembleApp` BUILD SUCCESSFUL；Android `assembleDebug` BUILD SUCCESSFUL（38 tasks）。**鸿蒙模拟器实拍**（Mate X7 / HarmonyOS 7.0.0(26.0.0) / 1080×2444 / density 3.125 / serial `127.0.0.1:5555` / 账号 qa）：改前 = 基线 `d8413a8c4` HAP（「入群邀请 3」= 3 条行内邀请行，含已过期项）、改后 = C113 HAP（「入群邀请 1」= 1 张卡片，通知行无行内按钮）；点「拒绝」→ `hilog` 出现 `POST http://10.0.2.2:8888/api/v1/groups/invites/reject` 成功（76ms）→ 分组标 / 卡片 / 按钮 / 对应通知行**全部消失**；字号实测群名 44px→12vp、副行 40px→11vp、分组标 47px→10。**Android 真机实拍**（YAL-AL50 / serial `WQCDU20414003234`，`adb reverse tcp:8888` 联调远程 WSL 正主栈，账号 @qa）：改前 = C112 APK、改后 = C113 APK，`uiautomator` 实测群名/副行起点 x **240 → 258**（间距 8 → 14dp）、接受/拒绝 y **726 → 732 / 876 → 882**（纵向内距 12 → 14dp）、分组标不变。Figma 侧证据为 **C91 归档探针（复用，画布未改）**，本轮 Figma 远程通道 fetch failed 无新实拍。

### 20.55 鸿蒙「List 内按钮」结论复核与更正（C114）

- **背景**：C113 把「入群邀请」卡移出通知 `List`，并在四份文档登记了「ArkUI `List` / `ListItemGroup` 内 `Button` 不响应点击」这一**框架级结论**；C114 复核发现该结论**过宽** —— 若被后续批次当作通用规律，会把本来正常的页面改坏。
- **两条实测事实（只记这两条，不外推）**：
  1. 通知中心「入群邀请」卡放在通知 `List` 内时，卡上「接受/拒绝」`SystemButton` 点击**无回调、无请求**（`uitest` 合成点击与 `uinput` 真实触摸注入两种方式均无效）；把卡移出 `List`、作为独立区块渲染后按钮**立即可用**（C113 实测：拒绝请求 200/code=0）。
  2. 群页「我的群邀请」列表是**同样的** `List` → `ListItemGroup` → `ListItem` 结构，其行内「接受/拒绝」按钮**点击正常**（C114 实测：`POST /api/v1/groups/invites/reject` → 200 → `code=0`，列表随即变「我的群邀请 0 条」空态）。
- **结论（更正）**：「ArkUI `List` 内 `Button` 不响应点击」**不成立为通用规律**；**已实测失效的只有通知中心这一处**，全仓其余 `List` 内按钮**尚未逐处核查**（不据此断言别处正常），**成因尚未定位**。C113 曾记录的两个猜测（① `List` 吞点击；② 父容器 `onClick` 吞子按钮）**均未经证实** —— C113 版的邀请卡位于 `ListItem` 内、自身无 `onClick`，与可点的群页结构一致。
- **动作**：① 更正 design-system §20.54、figma-design-audit §4.107、figma-change-log C113、android-ui-audit C113 中的过宽表述；② 新增 **3 条护栏断言**（`frontend/scripts/check-cross-platform-colors.mjs`）锁住群页「我的群邀请」的 `ListItem` 内行内按钮，防止后续批次按该误判把群页按钮移出 `List`；③ 已合并的 **PR #853 正文与提交信息无法回改**，以本节更正为准。
- **门禁**：新增 3 条护栏断言**改造前即绿**（守的是**不该改**的既有实现，故不计入「红 → 绿」计数）；C113 相关断言仍为 **34 条 / 改造前实测红 31 → 绿 0**。护栏断言经**变异测试实测可红**（临时把群页 `ListItem` 改 `Column` + 改按钮文案/动作 → 门禁 exit 1 并精确报出这 3 条；还原后 exit 0）。
- **登记**：① 通知中心那一处为何失效**未定位** → 不作为已知规律使用，后续若再遇到同类现象，先在该页做最小复现再下结论；② 本轮**不改任何 UI 行为**、不动画布（画布本轮未涉及）；③ 鸿蒙无真机（`hdc list targets -v` 复测 `[Empty]`），C114 复核证据取自**模拟器**。
- **验证**：`check-cross-platform-colors` exit 0；`bun run check` exit 0（svelte-check 0 errors / 1 既有 warning）；鸿蒙 `assembleApp` BUILD SUCCESSFUL（本轮复跑，未改三端实现代码）。

### 20.56 群头像圆角三端统一 12（RADIUS.SM / r.sm，C115）

- **背景**：C113 登记 ③「鸿蒙 `SystemAvatar` 用 `'squircle'`（0.22 系数）的 **6 处**群头像」留待后续批次 —— 同一张群头像，鸿蒙与 Web / Android 的圆角**值不同、曲线族也不同**（ArkUI 连续超椭圆 vs CSS / Compose 圆弧）。C115 把该 backlog 收敛为三端统一 **12**。
- **三端现状（C115 逐处核对）**：
  - 鸿蒙 `SystemAvatar` 的 `shape` 三档：`circle` → `50%`；`squircle` → `avatarSize × 0.22`（40 档 **8.8vp** / 44 档 **9.68vp** / 48 档 **10.56vp**，连续超椭圆）；`square` → `RADIUS.SM` = **12vp**（圆弧圆角）。C113 的通知中心邀请卡、鸿蒙会话行群头像已用 `'square'`；本批把 `GroupPage` ×3 / `CreateGroupPage` / `SearchPage` / `ChatPageHeader` 共 **6 处** `'squircle'` 统一改为 `'square'`。
  - Web `Avatar.svelte` 的 `shape='rounded'` → `Math.round(px × 0.28)`（36 档 10px / 40 档 11px / **44 档 12px** / 48 档 13px / 64 档 18px），圆弧圆角（CSS `border-radius`）。
  - Android 群头像统一用 `AppShapes.iconTile` = `RoundedCornerShape(r.sm)` = **12dp**（`r.sm` = 12，圆角档 12 / 16 / 20 / 24 / 9999 / 28，见 `Tokens.kt`），圆弧圆角；但**群聊页头**（`GroupChatScreen.kt`）未传 `shape` → 走默认 `CircleShape`（圆形），是三端唯一形状不一致处。
- **改动**：
  - 鸿蒙 **6 处**群头像 `shape: 'squircle'` → `shape: 'square'`（= `RADIUS.SM` 12vp 圆弧圆角）：`GroupPage.ets`（我的群邀请行 40 / 群组申请行 40 / 群组卡 48）、`CreateGroupPage.ets`（48）、`SearchPage.ets`（44）、`ChatPageHeader.ets`（40，私聊仍 `circle`）。
  - Android **群聊页头**群头像 `Avatar(... size = Dimens.avatarSm)` → 补 `shape = AppShapes.iconTile`（12dp 圆角方），与 Web `shape="rounded"`、鸿蒙 `'square'` 同族同值。
  - `SystemAvatar` 的 `shape` prop 注释标注 `'squircle'` **已无调用点**（仅保留兼容，勿再用于群头像）。
  - 更正 C113 遗留的**引用错位**：Android 群头像圆角的权威来源是**圆角档** `AppShapes.iconTile` = `r.sm` = **12dp**（圆角档 12 / 16 / 20 / 24 / 9999 / 28）；C113 注释引的是**间距** token `Spacing.md`（其值恰为 12dp，数值相同但语义错位）—— `NotificationCenter.ets` 注释与门禁断言描述同步改引 `r.sm`。
- **画布**：**本轮未能读到画布**（Figma 远程 MCP 全程 fetch failed；本地 Bridge 服务未运行、桌面 Figma 未启动，`figma-bridge.mjs status` = 未运行）→ **画布未改、画布值未核实**，不得据本节声称任何画布节点半径。锚点是**仓库内已确立的三端口径**：Android `AppShapes.iconTile` = `r.sm` = 12dp（固定值，与尺寸无关）、鸿蒙既有群头像 `'square'` = `RADIUS.SM` = 12vp、Web 44 档 0.28×44 = 12px。
- **门禁**：`check-cross-platform-colors.mjs` 新增 **11 条** C115 断言（4 条 `mustExclude` 禁鸿蒙 `squircle` 回潮 + 5 条 `mustInclude` 锁鸿蒙 6 处 `'square'` 与 Android `AppShapes.iconTile` + 1 条锁 Web 0.28 系数现状 + 1 条锁 `SystemAvatar` 弃用注释）；**变异测试实测可红**（把群页 1 处改回 `'squircle'` + Android 去掉 `shape` → 门禁 exit 1 并精确报出这 2 条；还原后 exit 0）。
- **端上实测**：**鸿蒙模拟器**（Mate X7 / HarmonyOS 7.0.0(26.0.0) / 1080×2444 / density 3.125 / serial `127.0.0.1:5555`，账号 @qa）**像素级拟合圆角弧**（改前 / 改后同页同机位；以头像直边为基准，对左上角多行「最外侧照片像素」轨迹做圆弧拟合）：群组卡 48vp 拟合半径 **10.34vp → 12.00vp**（标称 0.22×48 = 10.56vp → 12vp）、群聊页头 40vp **8.45vp → 11.58vp**（标称 0.22×40 = 8.8vp → 12vp；改后略小于标称系首行抗锯齿采样偏小）→ **改后实测收敛到标称 12vp**；改前的超椭圆在像素上与同半径圆弧几乎不可分辨（这正是 0.22 系数的真实视觉量级）。**Android 真机**（YAL-AL50 / Android 10 / serial `WQCDU20414003234`，`adb reverse tcp:8888` 联调远程 WSL 正主栈，账号 @qa）：群聊页头群头像**改前圆形 → 改后 12dp 圆角方**（同页对照截图 2 张）。**鸿蒙无真机**（`hdc list targets -v` 复测 `[Empty]`），鸿蒙证据取自**模拟器**，不得当真机结论。
- **登记**：① **Web 群头像圆角按 0.28 比例随尺寸缩放**（36 档 10px / 40 档 11px / 44 档 12px / 48 档 13px / 64 档 18px），与三端固定 12 的差额为 **−2 ~ +6px**（视尺寸档）—— **本轮不改**（比例式是 Web 既有设计，且无画布依据），留待画布通道恢复后复核；② **Web 对应上下文逐处核对**：群组申请行 36 档（`SectionGroupApplications.svelte`）→ 10px；群资料 / 创建群组 64 档（`GroupSettingsSheet.svelte` / `CreateGroupSheet.svelte`）→ 18px；**Web 我的群组 tile 走群封面图**（`ProfileGroupTile.svelte` 用 `group.banner || group.avatar`，不走 Avatar 圆角方）→ 鸿蒙群组卡 48 档**无 Web 同上下文对照**；③ **鸿蒙创建群组页头像 48vp vs Web 64px** 属**尺寸档**偏差（不只是圆角），登记待后续批次；④ 鸿蒙 `GroupCard.ets` 的群卡头像为 `circle`（居中字母圆的既有设计），不动；⑤ Android 群聊页头头像本批由圆形改 12dp 圆角方，**改前圆形是三端唯一形状不一致处**；⑥ **C116 更正**：原写「`SearchScreen` 另有 `AppShapes.compact`（16dp）档位用于其它实体行，**非群头像**，不动」**有误** —— `SearchScreen.kt` 搜索**群**结果行与**发现群卡**两处用的正是 `AppShapes.compact`（16dp），属**群头像**偏差，**C116 已收敛为 `AppShapes.iconTile`（12dp）**；**C118 更正**：原写「同屏**用户**瞬间结果行仍 `compact`（16dp 圆角方，Web 同上下文为圆形）→ 属**用户**头像形状族问题」**有误** —— 该前导是**瞬间封面缩略图**（`moment.images[0].url`，缺图才回退作者头像），Web 同上下文也是缩略图（`size-10 rounded-sm` = 12px），并非圆形头像；**C118 已收敛为 `AppShapes.iconTile`（12dp）**。⑦ **画布待办**（通道恢复后执行）：复核画布群头像的真实圆角值与曲线（决定 12 是否即画布值），并复核 Web 比例式 0.28 在 36 / 40 / 48 / 64 档是否应改为固定 12。
- **验证**：`check-cross-platform-colors` exit 0（0 problems）；`bun run check` exit 0；鸿蒙 `assembleApp` BUILD SUCCESSFUL；Android `assembleDebug` BUILD SUCCESSFUL。


### 20.57 Android 搜索页群头像圆角 16dp → 12dp（C116）

- **背景**：C115 收敛了鸿蒙 6 处群头像与 Android 群聊页头，但**漏了 Android 搜索页的 2 处群头像** —— 它们用 `AppShapes.compact`（`RoundedCornerShape(r.md)` = **16dp**），而同页搜索建议行用 `AppShapes.iconTile`（12dp）。C116 先把 Android 全站群头像逐处清点（口径：渲染群头像图片的位置 = `Avatar(imageUrl = …group…)` **10 处** + 消息列表群会话行头像 **1 处**，共 **11 处**；`NearbyCards.kt` 的 `NearbyGroupCard` 用的是**群封面图**（96dp 高 `AsyncImage` + `ContentScale.Crop`），非头像组件、不受圆角档约束，不计入本口径），再收敛这 2 处。
- **清点结果（C116 前）**：显式 `AppShapes.iconTile`（12dp）**4 处**（通知中心邀请卡、我的资料页群头像、群聊页头（C115）、消息列表群会话行 `MessagesScreen.kt`：`shape = if (kind == ConversationKind.GROUP) AppShapes.iconTile else CircleShape`）；显式 `AppShapes.compact`（16dp）**2 处**（搜索群结果行、发现群卡 → 本批收敛）；**未指定 `shape`**（`Avatar` 默认参数 `shape: Shape = CircleShape` → 圆形）**5 处**（管理员群组详情 / 管理员群组列表 / 我的群组·邀请 / 我的群组·申请 / 我的群组·列表）→ 形状族问题，见下方登记 ①。**C116 后**：iconTile **6 处** / compact **0 处** / 圆形 5 处。
- **同上下文对照**：搜索**群结果行** —— Web `EntityRow avatarShape="rounded"`（tone=row → 44px）→ `Math.round(44 × 0.28)` = **12px**；鸿蒙 `SearchPage.ets` `buildGroupItem`（44vp，C115 后 `'square'` → `RADIUS.SM` = **12vp**）；Android `SearchScreen.kt`（40dp 头像 + 16dp 圆角）→ **12dp**。**发现群卡** —— Web `SearchDiscovery.svelte` 推荐群组行同款 `EntityRow`（44px → 12px）；鸿蒙 `buildDiscoveryGroupRow`（44vp）仍 `shape: 'circle'` → **圆形**（登记 ②）；Android → **12dp**。
- **改动**：
  - Android 搜索**群**结果行（`group.group.avatarUrl`）与**发现群卡**（`item.group.avatarUrl`）两处 `shape = AppShapes.compact` → `shape = AppShapes.iconTile`（12dp）。
  - Android 通知中心邀请卡群头像 `shape = RoundedCornerShape(Spacing.md)` → `shape = AppShapes.iconTile`（**值 12 不变**，仅引用语义更正：此前引的是**间距** token `Spacing.md`，与 C115 更正的 C113 注释同类）。
  - 更正 C115 已合并文档的**错登记**：C115 登记 ⑥ 写「`SearchScreen` 的 `AppShapes.compact`（16dp）档位用于其它实体行，**非群头像**，不动」——**有误**，搜索群结果行与发现群卡两处正是群头像，本批已收敛。
- **画布**：**本轮画布仍不可读**（Figma 远程 MCP fetch failed；本地 Bridge 服务未运行、桌面 Figma 未启动）→ **画布未改、画布值未核实**；锚点 = Android 自身群头像 canonical `AppShapes.iconTile`（`r.sm` = 12dp）+ Web 44 档 12px + 鸿蒙 `RADIUS.SM` 12vp。
- **门禁**：`check-cross-platform-colors.mjs` 新增 **6 条** C116 断言（2 条 `mustInclude` 锁两处搜索群头像 `iconTile` + 2 条 `mustExclude` 禁回潮 `compact` + 1 条 `mustInclude` 锁通知中心邀请卡改引 `iconTile`（多行 needle，含 `size = Dimens.avatarRow`）+ 1 条 `mustExclude` 禁回引 `RoundedCornerShape(Spacing.md)`）+ C112 既有 1 条断言的 needle 跟随语义更正；**变异测试实测可红**（把搜索群结果行 + 发现群卡改回 `compact`、通知中心改回 `RoundedCornerShape(Spacing.md)` → 门禁 exit 1 并**同时报出 7 条相关断言**（6 条新增 + C112 既有 1 条 needle 语义更正）；还原后 exit 0）。
- **端上实测**：**Android 真机**（YAL-AL50 / Android 10 / `WQCDU20414003234`，`adb reverse tcp:8888` 联调远程 dev 栈，账号 @qa）**两处改动点均取到实拍**：搜索页**群组结果行**（整页 + 特写各 1 张改前/改后）与搜索页**发现态「推荐群组」行**（特写改前/改后，共 6 张附件）。该群头像为深色底 + 深色图标，**对比度不足无法做像素级圆角拟合**（采样不可靠）→ 只作前后对照，**不给数值**，取值以代码 token 为准（`AppShapes.compact` = `r.md` = 16dp → `AppShapes.iconTile` = `r.sm` = 12dp）。
- **取证踩坑（勿重犯）**：改后包首次构建漏带 `-PHOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888` → 包内基址指向生产 `https://chaoset.com`（可用 `unzip -p app-debug.apk 'classes*.dex' | strings | grep chaoset` 自证），设备上应用报「网络连接失败，请检查网络后重试」，一度误判为链路故障；重建（带参数）后正常。另：`groups/search` 的 radius=5000 以 dev 栈 `client_config.defaults.default_location`（「济源市南天门」35.0976, 112.6124）为锚点时只返回 1 个群，与种子数据所在地「云龙湖」（34.2604, 117.1855）相距约 500km —— 取发现态数据需把浏览锚点设到云龙湖（`adb shell run-as com.hotspot.app` 写 `shared_prefs/hotspot_browse_anchor.xml`）。
- **登记**：① Android 群头像 5 处**未指定 `shape`**（默认 `CircleShape` → 圆形）：管理员群组详情 / 管理员群组列表 / 我的群组·邀请 / 我的群组·申请 / 我的群组·列表 —— 与 Web「群=圆角方、用户=圆形」的形状族规则（`EntityRow` 注释）不一致，但 Web 对应场景多用**群封面** `group.banner`（64px / 18px 圆角），形状与尺寸档均无画布依据 → **C117 已收敛其中 3 处**（我的群组·邀请 / 申请 / 群列表行：鸿蒙 `GroupPage.ets` 同上下文 3 处自 C115 起已是 'square' = `RADIUS.SM` 12vp，跨端锚点成立），**管理员群组列表 / 管理员群组详情 2 处仍登记**（鸿蒙管理后台只有 AdminOverviewPage.ets（不渲染群头像）、80dp 大尺寸档跨端无锚点）→ 另案；② 鸿蒙 `SearchPage.ets` **发现态**群行 `buildDiscoveryGroupRow` 仍 `'circle'`（C115 只改了搜索结果行，漏了发现态）→ 另案；③ **C118 更正**：原写「同屏**用户**瞬间结果行仍 `AppShapes.compact`（16dp 圆角方；Web 同上下文用户行为圆形）→ 用户头像形状族」**有误** —— 该前导是**瞬间封面缩略图**（`moment.images[0].url`，缺图才回退作者头像），Web 同上下文为 `size-10 rounded-sm`（12px）缩略图，**不是圆形头像**；**C118 已收敛为 `AppShapes.iconTile`（12dp）**。④ Web 群头像比例式 0.28 的差额、鸿蒙创建群组 48vp vs Web 64px 尺寸档差异，沿用 C115 登记；⑤ Android 搜索页头像直径 `Dimens.avatarSm` = **40dp**，Web / 鸿蒙同上下文为 44 → 尺寸档差异待画布复核。
- **验证**：`check-cross-platform-colors` exit 0（0 problems）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL。


### 20.58 Android「我的群组」3 处群头像 圆形 → 12dp 圆角方（C117）

- **背景**：C116 清点 Android 全站 11 处群头像时，登记了 5 处**未指定 `shape`**（`Avatar` 默认 `CircleShape` → 圆形）。C117 只收敛其中**有同上下文跨端锚点**的 3 处：鸿蒙 `GroupPage.ets` 的群**邀请卡** / **申请卡** / **群列表行**自 C115 起已是 `shape: 'square'`（`RADIUS.SM` = **12vp**），而 Android `MeGroupsScreen.kt` 同上下文 3 处仍走默认圆形 → **同上下文三端形状不一致**；Android 自身群头像 canonical 亦为 `AppShapes.iconTile`（`r.sm` = **12dp**）。C116 登记 ① 已同步更正。
- **改动**：Android `MeGroupsScreen.kt` 3 处群头像补 `shape = AppShapes.iconTile`（12dp）+ `AppShapes` import：入群邀请卡（`invite.group.avatarUrl`）、我的入群申请卡（`application.group.avatarUrl`）、群列表行（`item.group.avatarUrl`）。收敛后 Android 全站 11 处群头像 = **iconTile 9 处 / 圆形 2 处**。
- **未改（登记）**：**管理员群组列表**（`AdminGroupsScreen.kt`，40dp）与**管理员群组详情**（`AdminGroupDetailScreen.kt`，80dp）2 处仍默认圆形 —— 鸿蒙管理后台只有 AdminOverviewPage.ets（概览 + 模块入口，不渲染群头像），且 80dp 大尺寸档的圆角值跨端无锚点 → 待画布复核后再定，不在本批凭经验取值。
- **画布**：**本轮画布仍不可读**（Figma 远程 MCP fetch failed；本地 Bridge 未运行、桌面 Figma 未启动）→ **画布未改、画布值未核实**；锚点 = 鸿蒙同上下文 `'square'`（12vp）+ Android canonical `AppShapes.iconTile`（12dp）。
- **门禁**：`check-cross-platform-colors.mjs` 新增 **4 条** C117 断言（3 条 `mustInclude` 分别锁邀请卡 / 申请卡 / 群列表行的 `imageUrl + size + shape` 上下文 + 1 条 `expectOccurrences` 计数断言：`MeGroupsScreen.kt` 中 `shape = AppShapes.iconTile,` 恰为 **3 处**，防止新增群头像又走默认圆形）；**变异测试实测可红**（把 3 处改回默认圆形 → 门禁 exit 1 并报出对应断言；还原后 exit 0）。
- **端上实测**：**Android 真机**（YAL-AL50 / Android 10 / SDK 29 / `WQCDU20414003234`，`adb reverse tcp:8888` 联调远程 dev 栈，账号 @qa）「我的群组」页改前 / 改后同页对照（整页各 1 张 + 特写各 1 张）：改前群头像为**圆形**、改后为 **12dp 圆角方**。该群头像为深色底 + 深色图标，对比度不足 → **不做像素级圆角拟合、不给数值**，取值以代码 token 为准（`Avatar` 默认 `CircleShape` → `AppShapes.iconTile` = `r.sm` = 12dp）。**端上只取到 2 处改动点的实拍**（申请卡 + 群列表行）——该账号当时无待处理入群邀请，邀请卡未在端上出现（数据缺位，非改动失效）。
- **验证**：`check-cross-platform-colors` exit 0（0 problems）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（带 `-PHOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888`，包内基址已自证）。

### 20.59 Android 搜索「瞬间」结果行前导缩略图 16dp → 12dp（C118）

- **背景**：C116 清点时把搜索「瞬间」结果行的前导记为「用户头像形状族」，并称「Web 同上下文为圆形」—— **该登记有误**：这个前导是**瞬间封面缩略图**（`moment.images[0].url`，该瞬间无图时才回退作者头像），Web 同上下文 `SearchResults.svelte` 也是缩略图 —— `media-placeholder flex size-10 ... overflow-hidden rounded-sm`，即 **40px 缩略图 + `rounded-sm`**，而 `--radius-sm: var(--cst-shape-sm)` = **12px**（`--cst-shape-sm: 0.75rem`），并非圆形头像；Web **无图分支**同样是 `size-10 + rounded-sm`（FileText 占位）→ 两分支圆角档一致，锚点对两种分支都成立。C118 据此更正登记并把 Android 侧收敛到同一圆角档。
- **改动**：Android `SearchScreen.kt` 瞬间结果行前导 `shape = AppShapes.compact`（`RoundedCornerShape(r.md)` = 16dp）→ `shape = AppShapes.iconTile`（`r.sm` = **12dp**），并补注释标明跨端口径。
- **口径提醒**：`AppShapes.compact`（16dp）在输入框、聊天图片气泡、地图标记、骨架块等处**仍是合法的圆角档**，本批只改「封面缩略图」这一处语义 → 门禁断言按上下文限定（锁 `MomentResults` 函数体内不得出现 `compact`），**不做全仓禁用**。
- **鸿蒙**：同上下文是卡片形态（`SearchPage.ets` `buildMomentSearchCard`），**没有紧凑行前导缩略图** → 无同上下文对照，登记待画布复核。
- **画布**：**本轮画布仍不可读**（Figma 远程 MCP fetch failed；本地 Bridge 未运行、桌面 Figma 未启动）→ **画布未改、画布值未核实**；锚点 = Web 同上下文 `rounded-sm`（`--radius-sm` = 12px）+ Android 圆角档 canonical `AppShapes.iconTile`（`r.sm` = 12dp）。
- **门禁**：`check-cross-platform-colors.mjs` 新增 **5 条** C118 断言（1 条 `mustInclude` 锁 Android 瞬间行前导 `imageUrl + size + shape` + 注释的完整上下文、1 条 `mustExclude` 锁 **`MomentResults` 函数体内**不得再出现 `AppShapes.compact`、1 条 `expectOccurrences` 计数断言（该函数体内 `shape = AppShapes.iconTile,` 恰 **1 处**）、1 条 `mustInclude` 锁 Web 瞬间行前导为 `size-10 rounded-sm`、1 条 `mustInclude` 守卫断言（`MomentResults` 函数块**提取成功**，函数改名须同步改断言，否则作用域断言会静默放行））；**变异测试实测可红**（**5 个变异体**：回退 `compact`（保留 / 删除注释两种均报 **3 条**）、重复插入 `iconTile` 报计数 **1 条**、**函数改名**（作用域失配）报 **2 条**、Web 改 `rounded-full` 报 **1 条** —— 均 exit 1；还原后 exit 0）。
- **端上实测**：**Android 真机**（YAL-AL50 / Android 10 / SDK 29 / `WQCDU20414003234`，`adb reverse tcp:8888` 联调远程 dev 栈，账号 @qa）搜索页「瞬间」tab（搜索「胶片」→ 瞬间 tab → #胶片 话题 chip）改前 / 改后同页对照（整页 + 特写共 4 张附件）。该前导为深色底 + 深色图标，对比度不足 → **不做像素级圆角拟合、不给数值**，取值以代码 token 为准（16dp → 12dp）。 **端上取数口径（本组实拍覆盖的是**无图回退**分支）**：dev 栈 `POST /api/v1/moments/search`（`tag=胶片`）确实返回 `images`（moment_seed_11 1 张 / moment_seed_09 2 张），但 nginx 访问日志 60 分钟内**媒体路径请求数 = 0**（`GET /(s3|public/v1/media|uploads)` 计数 0，同期 `moments/search` 16 次）→ **设备端从未发起图片请求**，前导 tile 渲染为**无图回退**的首字占位；圆角档位由同一 `Avatar(shape=…)` 决定，故改前 / 改后对照仍成立，**封面缩略图分支需 dev 媒体恢复后另案取证** → **已由 C119 补齐**（根因是走查真机无网络，见 §20.60；真实封面缩略图实拍见 C119 附件）。
- **验证**：`check-cross-platform-colors` exit 0（0 problems）；`bun run check` exit 0；Android `assembleDebug` BUILD SUCCESSFUL（带 `-PHOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888`，包内基址已自证）。

### 20.60 端上图片实拍口径根因：走查真机无网络 → Coil 离线不发图（C119）

- **背景**：C118 更正 C116 登记时发现端上瞬间行前导渲染为「首字占位」而非封面缩略图，遂追查根因 —— 结论是**取证环境问题**，既不是 app 缺陷，也不是 dev 栈媒体缺陷。
- **根因（可复现）**：走查真机 YAL-AL50（`WQCDU20414003234`）当时 **Wi-Fi 关闭 + 无 SIM 卡 + 无默认路由**（`ip route` 空），`dumpsys connectivity` → `Active default network: none`。Coil 2.7 的 `NetworkObserver` 判定离线后**不发起任何图片请求** → 头像 / 封面全部回退首字占位（首页瞬间卡走「文字优先海报」渐变）。API 请求却照常成功，因为走 `127.0.0.1` 回环（adb reverse），不依赖设备网络 → **「接口通 ≠ 图片通」**，极易误判成渲染缺陷。
- **交叉取数口径**：远程 nginx 访问日志 24 小时内**媒体路径请求 50 次全部来自 `libcurl-agent`**（种子脚本 / 探针），**Android 端（UA `HotSpot…` / okhttp）0 次**；设备恢复网络后 3 分钟内媒体请求 **17 次**（封面 `/s3/...upload_seed_09_img1.jpg` 200、头像 `/s3/...upload_seed_avatar_*.jpg` 200、`/public/v1/media/avatars/...` 302）。
- **处置**：`adb shell svc wifi enable`（已保存网络自动重连）→ `wlan0 inet 192.168.0.104/24`、`Active default network: 100` → 图片正常加载。
- **影响面更正**：C115–C118 的**圆角结论不受影响**（取值以代码 token 为准：`AppShapes.iconTile` = `r.sm` = 12dp）；但此前真机实拍里的**头像 / 封面都是首字占位回退**，不得表述为「真实图片渲染」。C119 起补真实封面实拍。
- **门禁（流程）**：新增 `scripts/check-android-device-network.sh`（走查前置检查：无网络 exit 2 / 有网络 exit 0，**两种状态均实测**）+ skill `hotspot-android-device-verify` 增补「走查前置：设备必须具备可用网络」段（判定命令 + 症状对照 + 处置）。
- **证据**：Android 真机恢复网络后搜索页「瞬间」tab（#胶片 话题 chip）**真实封面缩略图**实拍（整页 + 特写）+ 首页信息流真实封面整页，共 3 张附件。
- **画布**：本轮不涉画布改动 → **画布未改、值未核实**。
- **验证**：前置脚本离线 exit 2 / 在线 exit 0（实测）；`bun run check` exit 0（改动仅涉文档 / skill / 脚本）。

### 20.61 C115–C118 改动点真实图片实拍补录（C120）

- **背景**：C119 定位到走查真机无网络导致 Coil 离线不发图后，此前三批的端上实拍里**头像 / 封面都是首字占位回退**（结论取值以代码 token 为准，不受影响，但缺「真实图片渲染」这一支）。设备恢复网络后重拍三处改动点。
- **C115（群聊页头群头像）**：群聊页头群头像渲染为**真实群图**（40dp 档、`AppShapes.iconTile` 12dp 圆角方），同页聊天内图片亦正常加载 → 证明该处此前只是「无图回退」，不是加载失败。
- **C116（搜索页群结果行群头像）**：搜索页「群组」tab 群结果行渲染为**真实群图**（`AppShapes.iconTile` 12dp 圆角方）。
- **C117（我的群组·申请卡 + 群列表行群头像）**：「我的入群申请」卡与群列表行两处均渲染为**真实群图**（12dp 圆角方）；**入群邀请卡仍未出现**（该账号无待处理邀请数据，与 C117 记录一致，非改动失效）。
- **C118（瞬间结果行前导封面缩略图）**：见 C119 证据（搜索页「瞬间」tab #胶片 话题 chip，真实封面缩略图）。
- **结论**：三批的圆角档位结论**全部成立且此前即成立**（取值以代码 token 为准）；本轮只是把「真实图片渲染」这一支补齐，实拍不再只有占位回退。
- **取证前置**：走查前必须先过 `scripts/check-android-device-network.sh`（设备无可用网络 → exit 2），否则头像 / 封面实拍只会是占位回退。
- **画布**：本轮不涉画布改动 → 画布未改、值未核实。
### 20.62 鸿蒙搜索页「发现」区群头像 圆形 → 12vp 圆角方（C121）

- **背景**：C116 收敛 Android 搜索「发现群卡」群头像为 12dp 圆角方时，在 `SearchScreen.kt` 注释里把「鸿蒙「发现态群行」仍为 `'circle'`（形状族差异，无画布依据，另案登记）」登记为待办。C121 即这条另案：鸿蒙搜索页**发现态群行**（`buildDiscoveryGroupRow`）与同页**群结果行**（`buildGroupItem`，C115 起已是 `'square'`）同页、同尺寸档（`AVATAR_SIZE.SMALL_PLUS` = 44vp）、同实体（群头像）却是两种形状。
- **口径**：形状族 = **群 = 圆角方、用户 = 圆形**。三端同上下文（搜索发现态「推荐群组」行）锚点一致：
  - Web `SearchDiscovery.svelte:210` → `EntityRow avatarShape="rounded"` → `EntityRow.svelte:52` `size={44}` → `Avatar.svelte:72` 圆角 = `Math.round(44 × 0.28)` = **12px**（搜索结果「群组」行 `SearchResults.svelte:245` 同款）；
  - Android `SearchScreen.kt` 的 `SearchDiscovery` 发现群卡 → `shape = AppShapes.iconTile`（`r.sm` = **12dp**，C116 起）；
  - 鸿蒙同页 `buildGroupItem`（C115）→ `'square'`（`RADIUS.SM` = **12vp**）。
- **改动**：`harmonyapp/entry/src/main/ets/features/search/pages/SearchPage.ets` `buildDiscoveryGroupRow`（行 1223）`shape: 'circle'` → `shape: 'square'`（`RADIUS.SM` = 12vp）+ 口径注释；**不动**同页 `buildDiscoveryUserRow`（行 1275）/ `buildUserItem`（行 1618）的 `'circle'`（用户头像）。Android `SearchScreen.kt:728-729` 注释同步更正（C116 那条「另案登记」本批关闭）。
- **端上实测**：Mate X7 模拟器（`const.product.model` = `emulator` / `const.ohos.fullname` = OpenHarmony-7.0.0.105 / API 26 / 截图 2210×2416 / 密度 **3.125** 由头像容器 138px ÷ 44vp 反推 / target `127.0.0.1:5555`）发现态页**同机位**对照：改前群头像为**圆形**，改后为**12vp 圆角方**。像素判据（IoU 网格拟合 r = 0..69px，对照圆形模型 r = 69px）：改前最佳拟合 **r ≈ 62px**（≈ 半框 → 圆形；圆形模型 IoU 0.9582），改后最佳拟合 **r = 33px（10.56vp）**、同一圆形模型 IoU 降至 **0.8261 被否决**。截图取的是**真实群图**（头像中心像素 (153,115,79)、饱和像素占比 ≈50%），非首字占位；占位分支复拍结论一致（改前圆形 IoU 0.9743 / 改后 r = 34px IoU 0.9945）。
- **取证环境坑（与 C119 同源）**：`hdc rport tcp:8888 tcp:8888` 报 `[Fail]TCP Port listen failed at 8888` 时是**热启动残留转发**（`hdcd` 占着 8888 却不转发），头像会静默回退首字占位 —— 必须 `hdc shell reboot`（约 40s 转 `Connected`）后重设 rport 才能拿到真实图。模拟器启动另有独立坑：`"$EMULATOR" -start "Mate X7"`（**不带** `-instancePath` / `-imageRoot`）才能连上；带路径参数时进程必退（`Deployed path is empty` / `can not read sn`）—— 受控 A/B 实测：带参形式 `procs=0` + hdc `Offline`，裸形式 48s 转 `Connected`。
- **画布**：本轮画布通道不可读（远程 MCP fetch failed；Bridge 未运行、桌面 Figma 未启动）→ **画布未改、12vp 值未在画布核实**。
### 20.63 固定规格控件宽度由内容决定：悬浮 Dock 收成内容宽小岛（C123）

- **出发点（用户口径，别做成一刀切）**：UI 的宽度应由**内容与审美**决定，不是「屏越大就越大」。但**不是所有东西都要收窄**——为沉浸感服务的**全出血元素就该铺满**（群详情封面图铺满宽度并顶到屏顶是正确设计）。要收的只有一类：**固定规格控件被容器摊开**（出现「很宽很宽的按钮」、菜单分得很开的导航条）。本条只给判定口径，不替设计做决定。
- **判定规则**：固定规格交互控件（按钮 / 胶囊 / chip / 图标钮 / **导航槽** / 工具条项）的宽度 = 其内容宽度；容器型导航条宽度 = 内容宽 + 内距。屏变宽时**不拉伸**（`w-full` / `fillMaxWidth` / `flex-1` 均摊 / `SpaceEvenly` 摊开都算摊开）；屏变窄时允许整体收缩到可读可点下限（触控 ≥44px）。显式设计成等分刻度的（分段控件轨道、统计刻度行、表格列）不受此限。
- **canonical（悬浮 Dock）**：画布规范页「Navigation/Dock」组件 **360×60**（本轮实测 `522:2`：背景 360×60、标签中心 44/118/196/266/340）= 面板内距 6×2 + 导航槽位 **73**×4 + FAB 块 **56**；槽位 73 = (360 − 12 − 56) ÷ 4 = 菜单节度。移动端画板实测同为 362×60（槽位 73），两者一致 → **360 是三端 canonical 面板宽**。
- **改动（三端 + 画布）**：
  - **Web**：`layout.css` `--cst-tablet-dock-max` **42.5rem（680px）→ 22.5rem（360px）**（该 token 此前**声明但未被任何代码引用**，是死 token；本批启用为面板宽度上限）→ `TabletLayout` / `MobilePortrait` / `MobileLandscape` 三处 Dock 面板由 `max-w-lg` / `max-w-md` 改为 `max-w-[var(--cst-tablet-dock-max)]`，FAB 块统一 `px-1`（56）、横屏 FAB 由 44 收为 48；槽位仍是 `flex-1`，但**等分的是已封顶的面板**，故节度恒为 73。
  - **Android**：`Dimens` 新增 `dockPanelWidth = 360.dp` / `dockSlotWidth = 73.dp` / `dockFabBlockWidth = 56.dp`；`BottomNav` 的 Row 由 `fillMaxWidth()` 改为 `widthIn(max = Dimens.dockPanelWidth)`、FAB 项定宽 56dp、其余 4 槽 `weight(1f)` 等分、外层 Box `contentAlignment = Alignment.Center`（平板上居中而非通栏），去掉 `Arrangement.SpaceEvenly`。
  - **鸿蒙**：`DesignConstants.LAYOUT` 新增 `DOCK_PANEL_MAX_WIDTH = 360` / `DOCK_SLOT_WIDTH = 73` / `DOCK_FAB_BLOCK_WIDTH = 56`，废止 `TABLET_NAV_MAX_WIDTH`（680）与 `MOBILE_DOCK_MAX_WIDTH`（448）；`PhoneLayout` 手机/平板两个 Dock builder：Row 由 `width('100%')` + `SpaceAround` 改为 `constraintSize(maxWidth: DOCK_PANEL_MAX_WIDTH)` + `justifyContent(Center)` + 槽位 `layoutWeight(1)`，FAB 包 56vp 容器（`FloatingFabBlock`），平板 Dock 内距由 12 改 6（与手机同口径）。
  - **画布**：规范页组件本已是 360×60（canonical 来源，不改）；**平板端 4 块 + 移动端 4 块有 Dock 的画板**按改后实测几何重排（画板由 Web DOM 抓取生成，改前平板画板忠实记录着被拉伸的 512/110），其余 32 块/页为二级页或后台页、本就没有 Dock。
- **实测（端上/浏览器）**：Web 平板 834 视口 Dock **512 → 360**、槽位 **110 → 73**（手机 390 视口 362 → 360、槽位 73 不变 → 手机观感无变化）；鸿蒙 Mate X7 模拟器（2210×2416 / 密度 3.125）槽位节距 **132.5vp → 72.6vp**；Android 真机 YAL-AL50（`WQCDU20414003234`）+ `wm size` 模拟 720dp 平板：Dock 由**通栏 720dp** 收成 **360dp 居中小岛**。
- **门禁**：新增 `frontend/scripts/check-cross-platform-dock.mjs`（Web/Android/鸿蒙 Dock 几何 + 三端刻度互相一致，**14 条变异体实测可红**），挂入 `bun run check:theme` → CI `Frontend (SvelteKit)` 覆盖。
- **全量审计结论（本批只整改 Dock，其余按设计意图分类登记）**：Web 28 条 / 鸿蒙 35 行 / Android 13 条命中「宽度被容器绑定」；分类为 **保留**（有明确设计意图，不得收窄）：沉浸式/全出血媒体（群详情封面图、整卡图片）、单枚主 CTA 占满表单列（登录/发布/保存）、列表行 / 卡片 / 输入框 / 分段控件轨道 / 统计刻度 / 骨架占位；**待整改**（下一批）：并排固定规格按钮被均分拉宽（取消/确认、编辑资料/设置、接受/拒绝、关注/私信）、有明确画布宽度却被通栏（Android 群组卡「加入」48×32、群详情底部 CTA 358 宽、「发布公告」/「加载更多」SM 按钮）、桌面灵动岛内 `flex-1 hit-slop h-8` 的扁宽按钮、聊天输入栏动作按钮在宽屏被摊到 330–380px。

### 20.64 Dock 图标 / 角标 / 选中态规格：图标恒 24、角标外挂零重叠、选中不放大（C124）

- **出发点（用户投诉）**：底部 Dock 的**图标与布局难看**，且**消息角标把导航图标挡住了**。改前实测（Web 390 视口）：消息图标 28×28（选中放大），角标 22×20 挂在图标右上角内侧，水平盖住图标 **15/28px**、纵向从图标顶边就开始 → 气泡轮廓被「啃掉」一块，与主色实心 FAB 叠在一起更像一坨蓝；鸿蒙用 `Stack(TopEnd)` 把角标直接压在图标右上角，同病。
- **口径（顾问 5 轮评审 + 用户拍板）**：① 导航图标边长**恒定**（三端统一 **24**），选中**只加粗不放大**（避免与角标糊成一团）；② 角标改为**外挂图标右缘外侧**的小胶囊，与图标主体**零重叠**；③ 「99+」**限宽 24**，保证不越出 73 槽位、不压相邻槽位图标；④ Android **补齐未读角标**（此前只有 Web/鸿蒙有，三端 parity 缺口）。
- **canonical（本批实测 + 画布同步）**：
  | 项 | 值 | 口径 |
  |---|---|---|
  | 导航图标边长 | **24**（Web px / Android dp / 鸿蒙 vp） | 三端同值，选中不再放大 |
  | 图标描边 | 未选 2 / 选中 2.25（Web） | 加粗代替放大 |
  | 未读角标 | **16 高 / min 16 / 上限 24 / 与图标右缘间距 2** | 外挂零重叠，99+ 限宽 |
  | 标签字号 | **12**（Web text-xs / Android 12sp / 鸿蒙 FONT.SIZE.SM） | 三端统一 |
  | 选中指示条 | 14×3（位置不变） | 颜色线索之外的形状线索 |
  | 发布 FAB | 48 圆钮 + **20** 加号（56 块） | 与 24 图标协调 |
  | 槽位内垂直节奏 | 上 6 + 图标 24 + 5 + 标签 12 + 5 + 指示条 3 + 下 6 = **60** | 面板高与 C123 不变 |
- **改动（三端 + 画布）**：
  - **Web**：`NavTab.svelte` 图标 `iconSize` 25 → **24**，选中态去掉 `scale-110`（改为描边 2.25 + 主色），未选描边 1.75 → 2；角标由 `-right-2.5 -top-1`（压在图标内）改为 **`left-full top-0 ml-0.5`**（外挂图标右缘外侧，间距 2px），并给 `UnreadBadge` 新增 **dock 档**（h-4 / min-w-4 / max-w-6 / px-1 / text-xxs）；槽位列 `gap-1` → `gap-1.25` 凑满 60 高节奏；`MobilePortrait` / `MobileLandscape` / `TabletLayout` 三处 `iconSize={25}` → `{24}`，中心 FAB 的加号 `size-5.5` → **`size-5`**（20）。
  - **Android**：`BottomNav.kt` 去掉选中 `scale(1.1f)`（图标恒 `Dimens.iconMd` 24dp），标签字号 11 → **12sp**；新增**消息未读角标**（`BadgeSize.DOCK` 16 高 / 横 4 / 10 字，`offset(x = iconMd + 2dp)` 外挂图标右缘）；`Badge.kt` 徽章原语新增 `DOCK` 档；数据源新增 spec `POST /api/v1/system/bootstrap`（`unread_summary` 的私聊+群聊未读，与 Web/鸿蒙同口径）+ `SystemRepository.bootstrapChatUnread()`。
  - **鸿蒙**：`SystemBadge.ets` 新增 **dock 档**（16 高 / min 16 / max 24 / 横 4，prop 名用 `badgeSize` 以避开 `CustomComponent` 基类的 `size` 属性）；`PhoneLayout.ets` 三个 Dock builder（`TabBarBuilder` / `MobileDockItem` / `FloatingTabItem`）的 `Stack(TopEnd)` → **`Stack(TopStart)`** + 角标 `.position({ x: ICON_SIZE_MD + DOCK_BADGE_GAP, y: 0 })`（图标右缘外挂、零重叠），去掉选中 `scale 1.1`，标签字号 `FONT.SIZE.XS`(11) → `FONT.SIZE.SM`(12)，指示条上补 4vp 间距；`DesignConstants.LAYOUT` 新增 `DOCK_BADGE_HEIGHT/MIN_WIDTH/MAX_WIDTH/PADDING/GAP`（16/16/24/4/2）。
  - **画布**：**8 块含 Dock 的画板**（移动端 4 + 平板端 4）按改后实测几何重排——图标帧 25/28 → **24×24**（@面板 +31/104/232/305，y +6）、标签 y +35、指示条 14×3（@+37/+51）、FAB 44 → **48×48**（@+156，y +6）、加号 22 → **20×20**（@+170/+20）、角标 24×20 → **16×16**（@+258/+7，数字居中）；**规范组件「Navigation/Dock」（`1268:104135`）此前只有文字层**（标签中心 44/118/266/340、FAB 椭圆 @172，与真实槽位不符），本批对齐到 360/73 口径（标签 33/106/234/307、FAB @156、指示条 @37）并**补齐 4 个图标层 + 角标样例**；**加号修正**：6 处 FAB 加号（规范组件 + 5 块画板）两笔原在 20×20 框内右下角相接（渲染成「⌐」），规范组件加号还是 TEXT 字形且偏右 16px → 规范组件改克隆 20×20 矢量、6 处两笔统一居中成十字，与三端实现（20×20 居中）一致。
- **实测（三端）**：**Web**（390 视口，真实 DOM）图标恒 24×24 @803（46/119/247/320）、角标 **16×16 @273,804**（图标 247..271 → 零重叠，间距 2）、标签 21×11 @832、指示条 14×3 @848、FAB 48@171 + 加号 20×20@185，节奏 6/24/5/12/5/3/6 = 60。**Android**（真机 YAL-AL50 / Android 10 / `WQCDU20414003234`，1080×2340 / density 3）角标像素实测 **48px = 16dp**（x 765..812），消息气泡描边止于 x=752、角标自 x=766 起 → **零重叠**；FAB 144px = 48dp；平板视口（`wm size 2502x3412`，实际截图 2160×3412 = 720dp）同口径。**鸿蒙**（Mate X7 模拟器 2210×2416 / 密度 3.125）角标数字 Text bounds `[1366,2170][1385,2201]` = 6.1×9.9vp（10vp 字号），消息图标框 1269..1344px（24vp）→ 角标起点在图标右缘之外；标签 24×14vp（12vp）。**画布**回读与 Web DOM 逐值一致。
- **门禁**：`frontend/scripts/check-cross-platform-dock.mjs` 扩 **27 条断言**（三端图标 24 / 角标 16·限宽 24·间距 2 / 选中不放大 / 标签 12 / 加号 20 / Android 角标 parity 与 bootstrap 数据源 / 跨端同值），连同 `check-cross-platform-colors.mjs`、`check-component-consistency.mjs` 各 1 条，**合计 29 条变异体逐条实测可红**；CI 回归修正（`UnreadBadge` default 档 class 整串逐字回退）再补 **7 个变异体 × 14 处断言**实测可红，**合计 36 条**（还原后 exit 0）。
- **CI 回归与修正（首轮 CI `Frontend (SvelteKit)` 红 1 条）**：首版把 `UnreadBadge` 的尺寸类拆成「共用基类 + 尺寸片段」（`h-5 min-w-5 px-2 text-xxs` + `inline-flex {sizeClass} items-center …`），**default 档渲染出的 class 串被重排**，而 `ActionIconButton` 契约测试按**连续子串**断言 `inline-flex h-5 min-w-5 items-center justify-center rounded-full px-2 text-xxs font-semibold leading-none tabular-nums` → 断言红（CI 1077/1078 通过、1 条失败）。修正口径：**default 档 class 整串与 C73 canonical 逐字不变**（不可拆成子串拼接——拆开会打断连续子串），dock 档同结构另起一串（16 高 / 限宽 24 / 横 4 / 10px Semibold 600）；`check-cross-platform-colors.mjs` / `check-component-consistency.mjs` / `check-cross-platform-dock.mjs` 的 needle 同步改为整串。修正后本地 `bun run check` exit 0、`bun run test` **1078/1078** 全绿，新增 **7 个变异体 × 14 处断言实测可红**（还原后三门禁 exit 0）。
- **登记（本批不改）**：桌面灵动岛内 `flex-1 hit-slop h-8` 的扁宽按钮、聊天输入栏动作按钮宽屏摊到 330–380px、`IdentityHero` 的 `lg:[&>*]:w-full`、Android 他人主页「关注/私信」各占半卡宽 → 属「并排固定规格按钮被均分拉宽」，留待下一批（其中**群详情底部 CTA 需按断点判**：画布 `1298:2` 内底部区 `1298:86` = 358×143（358 = 390 − 32 gutter = 移动端内容宽）→ **移动端通栏即正确**，只有宽屏需封顶，不是一味收窄）；鸿蒙/鸿蒙侧标线宽度加粗属素材限制（SVG 静态图），本批以主色 + 指示条表达选中。
### 20.65 固定规格控件不被均分 / 通栏拉宽：并排动作、桌面岛动作、群卡「加入」胶囊（C125）

- **出发点（用户原话）**：「有些 UI 因为要考虑到沉浸式还是要占满宽度的……不要总是一刀切，比如群组详情的图片，就是铺满宽度、然后高度顶到屏幕最上方，这样才有沉浸感。我之所以之前说不让 UI 无脑占满宽度，也是为了审美，而不是单纯的为了减少宽度，我一切的出发点都是审美和用户体验。」→ **规则必须自带例外清单，不能一刀切**。
- **口径**：固定规格交互控件（动作按钮 / 胶囊 / chip / 加载更多）的宽度由**内容**决定，不得用 `flex-1` / `fillMaxWidth` / `fullWidth` / `w-full` 把它**均分**或**铺满**容器；但下列类别**保持通栏 / 全出血**，属审美与沉浸式意图，不得收窄：
  | 类别 | 例子 | 判定依据 |
  |---|---|---|
  | 沉浸式全出血媒体 | 群卡封面、群详情封面（390×891 顶到屏顶） | 用户点名保留；画布 `1298:2` 封面为全出血 |
  | 表单单枚主 CTA | 登录 / 注册 / 保存 / 发布 / 注销 | 表单范式，一行一枚主操作 |
  | 弹层动作项 | sheet 内每行一个动作按钮 | 弹层按行扫读，整行可点 |
  | 移动端两枚并排动作 | 他人主页「私信 / 关注」各占一半 | 手机范式（sm 断点以上才收为内容宽） |
- **canonical（画布 fileKey `jI4ZLOpzPKSomGkedXrVFI` 实测）**：
  | 项 | 画布节点 | 值 |
  |---|---|---|
  | 桌面他人主页动作行 | `1303:19111` | 私信 **82×42** / 已关注 **96×42**，gap 8，**右对齐** |
  | 平板画板动作行 | `1302:10045` | 78×40 / 90×40，gap 8（内容宽） |
  | 移动画板动作行 | `1299:4095` | 159 / 159（手机各半） |
  | 群组卡「加入」 | `1299:3013` | **48×32**，右对齐 |
  | 群详情底部主 CTA | `1298:86` | 358×143（358 = 390 − 32 gutter = 移动端内容宽）→ **移动端通栏正确** |
- **改动（Web 5 处 + Android 2 处 + 鸿蒙 4 处 + 画布 1 处）**：
  - **Web**：`IdentityHero.svelte` 动作行由 `lg:flex-col lg:items-stretch lg:[&>*]:w-full` 改为 **`lg:justify-end`**（桌面端两枚动作改为内容宽并排右对齐；移动端 <sm 仍各半，因按钮自身仍是 `flex-1 … sm:flex-none`）；`MessagesDesktop.svelte` / `LocationDesktopPanel.svelte` 两座岛的动作按钮去掉 `flex-1`，并**删除页面级重复「Esc 收起」底栏**（地图岛连同重复的「返回上一页」一并删除，标准底栏由 `IslandCapsule.svelte` 唯一承担）；`notify/+page.svelte`「全部标为已读」去掉 `flex-1`；`ChatInputBar.svelte` 动作面板加 `w-fit`、三枚动作钮去掉 `flex-1`。
  - **Android**：`NearbyCards.kt` 群组卡「加入」胶囊由 `fillMaxWidth()` 改为 **`.align(Alignment.End).width(48.dp).height(Dimens.joinPill)`**（48×32，右对齐）；`NotifyScreen.kt`「加载更多」外层 Box 加 `contentAlignment = Alignment.Center`（内容宽居中，对齐 Web `LoadMoreButton` 的 `flex justify-center`）。
  - **鸿蒙**：`GroupDetailPage.ets` 群管理三动作（编辑群组信息 / 邀请成员 / 封禁名单）与 `MyReportsPage.ets`「加载更多」去掉 `fullWidth: true` → 鸿蒙 `fullWidth: true` 由 **42 处降至 38 处**，其余 38 处全部落在上表例外类别内。
  - **画布**：桌面他人主页板 `1303:19111` 两个动作底板 240×40 @796 → **私信 82×42 @850**、**已关注 96×42 @940**（圆角保持 16 = Button `rounded-md` 档；图标 / 文字随之重定位），与 Web 桌面实测逐值一致。
- **实测（Web 真实 DOM / Android 真机像素）**：
  - Web 桌面（1440）：他人主页 **私信 82×42 @850** / **已关注 96×42 @940**（gap 8，右对齐，列右缘 1036）；移动 390 仍 **159 / 159** 不变；桌面消息岛 **发起新会话 104×32** / **创建群聊 94×32**（原 208 / 210）；桌面地图岛 **重置默认 92×32** / **完成返回 72×32**；两座岛的 `Esc` 键位计数 = **1**（原 2）。
  - Android 真机（YAL-AL50 / Android 10 / `WQCDU20414003234`，density 3）：「加入」胶囊纯色段 **≈140px + 抗锯齿边 ≈144px = 48dp**（改前通栏 **393px ≈ 131dp**）。
- **门禁**：新增 `frontend/scripts/check-cross-platform-fixed-buttons.mjs`（**34 处静态断言**：Web 21 + Android 6 + 鸿蒙 7；另加鸿蒙 `fullWidth` 白名单 **25 项动态校验**（12 文件逐项 + 合计），挂入 `bun run check:theme`；**21 条变异体逐条实测可红**（还原后 exit 0、逐文件字节级还原校验通过）。
- **保留不动（登记，避免后续一刀切）**：群详情底部主 CTA（画布 358 = 移动端内容宽，移动端通栏正确，仅宽屏需封顶）、群详情封面全出血（用户点名保留的沉浸式）、Android / 鸿蒙他人主页**手机端**「关注 / 私信」各半、鸿蒙表单单枚主 CTA、弹层动作项、鸿蒙「发布新公告」pill（无画布证据，登记待查）、加载更多之外的列表尾部。

### 20.66 平板及以上视口，他人主页动作行收为内容宽（C126）

- **出发点**：C125 只把「桌面端」的并排动作从均分拉宽改回内容宽；**平板宽屏**（600–1023）下的他人主页动作行仍被均分拉成两个扁按钮（Android 真机实测「私信」文字落在 1569..1653、「已关注」落在 519..645 = 两枚各占半卡），与 Web / 画布的「内容宽 + gap 8」口径不一致 → 本批补齐断点，规则带形态表（按视口分档，不是无脑收窄）。
- **口径（canonical）**：断点 **600** = Web Tailwind `sm`（`frontend/src/styles/tailwind.css` 的 `--breakpoint-sm: 600px`），与 Android `sw600dp`、鸿蒙 `isTablet`（≥600vp）同源；三端必须同值。

  | 视口 | 动作行形态 | canonical（画布） |
  |---|---|---|
  | < 600（手机） | 两枚**各占一半**（手机范式，保留不动） | 移动画板 `1299:4095` = 159 / 159 |
  | 600–1023（平板） | **内容宽并排**，gap 8、**靠左** | 平板画板 `1302:10045` = 私信 **82×42 @48** / 已关注 **96×42 @138** |
  | ≥ 1024（桌面） | 内容宽并排，gap 8、**右对齐** | 桌面画板 `1303:19111` = 82×42 / 96×42 |

  - 各端字体度量不同（Web px / Android dp / 鸿蒙 vp），内容宽按各自度量自然得出（Web 82 / 96，Android 与鸿蒙 ≈ 84 / 98）→ **不跨端比像素**，只对齐「断点 + 形态 + gap + 对齐方式」。
- **三端落地**：
  - **Web**：本批 **0 处改动**——动作行已是 `hit-slop-44 flex-1 gap-1.5 sm:flex-none`（窄屏各半 / sm 以上内容宽），本批只补门禁与画布回写。
  - **Android**：`Dimens.kt` 新增 `profileActionContentMinDp = 600`；`UserProfileScreen.kt` 动作行按**窗口宽** `LocalWindowInfo.current.containerDpSize.width >= Dimens.profileActionContentMinDp` 判定（**C131 更正**：原按整屏宽 `LocalConfiguration.screenWidthDp`，分屏 / 自由窗口 / 折叠展开时窄窗口会被误判成宽屏档，见 §20.69）——宽屏 `Modifier`（不设 weight）+ `fillMaxWidth = false`（内容宽），窄屏保持 `Modifier.weight(1f)` + `fillMaxWidth = true`（各占一半）。
  - **鸿蒙**：`DesignConstants.LAYOUT.PROFILE_ACTION_CONTENT_MIN_VP = 600`；`ExternalProfileView.ets` 视口宽取**窗口几何**（`window.getLastWindow(...).windowRect.width` → `px2vp`，与 EntryAbility 断点链路同口径），首帧再用 `AppStorage 'currentWidthVp'` 铺种子（避免「先窄屏后宽屏」跳变）；动作行**单树**实现——宽窄差异只落在动作列宽 `layoutWeight(0 / 1)`，按钮 `fullWidth: !this.isWideActionRow()`。
- **ArkTS / ArkUI 踩坑（三条，均端上实测并已写进门禁）**：
  1. **`private get` 访问器在 ArkTS 的 `@Component` 结构体里静默求值为 `undefined`** → 宽窄分支永远走窄屏（端上临时诊断文本实测 `wide=undefined`）。项目内 `@Component` 的派生判断一律写成方法 `private isXxx(): boolean`。
  2. **ArkUI 的 `Column` 默认撑满父容器宽** → 用 `Column` 包裹动作会把两枚拉成各占半槽（端上实测各 968px = 被均分拉宽）；必须用 `Row` 包裹（Row 主轴按内容宽排布）。
  3. **ArkUI 的 `@Reusable` 组件在结构不同的两棵树间切换会串位** → 宽窄各写一棵 `if/else` 树时，折叠后「私信 / 已关注」**图标互换**；改为单树（只差 `layoutWeight`）后消失。
- **断点边界实测（Web，dev 栈 8888 实拍）**：视口 **599px** = 两枚**各占一半**（私信 264×42 @32 / 已关注 264×42 @304）→ 视口 **600px** 起 = **内容宽**（私信 82×42 @48 / 已关注 96×42 @138），601 / 640 同 → 断点精确落在 **600**（= Tailwind `sm` 的语义起点）。
- **口径注记（Android）· C131 已更正**：原注记「`LocalConfiguration.screenWidthDp` 是**屏幕**宽 dp 而非窗口宽 dp → 分屏 / 自由窗口场景下按屏幕宽判定可能与实际窗口不符（Web 用视口宽、鸿蒙用窗口宽）。本批按屏幕宽实现（平板全屏场景等价），分屏差异**登记待办**，不外推。」——C131 已把判宽改为**窗口宽**（`LocalWindowInfo.current.containerDpSize.width`），该待办**结案**，详见 §20.69。
- **门禁**：新增 `frontend/scripts/check-cross-platform-profile-actions.mjs`（他人主页动作行门禁断言 **32 条**，含 6 处作用域提取守卫；C129 新增 9 条：三端已关注态顺序 3 + 私信主次档 1 + 私信图标色 1 + 作用域提取守卫 4；计数式 = 脚本内 mustInclude / mustExclude / expectOccurrences / extractScope / fail 调用点 − 10（5 个函数定义 + 5 个内部报告调用），可复算；脚本**运行时自报断言总数并反查本节登记数字**（须全文档唯一且与自报一致，漂移即 CI 红），挂入 `bun run check:theme`；**17 条变异体逐条实测可红**（C129 再加 12 条 → 本门禁合计 29 条）（还原后 exit 0、逐文件字节级还原校验）。**变异脚本按仓库惯例不入库**（`git ls-files` 全仓无 mutation 脚本，变异脚本属一次性验证工件）：可复现性由「断言 needle 逐字一致 + 断言数机器化反查文档 + 变异目标逐条登记」三者承担（C129 的 12 条变异目标见本节与 PR 正文）。
- **C129（Android 他人主页动作顺序与主次档对齐 Web / 鸿蒙 / 画布）· 2026-12-26 08:03**：**问题**：Android 他人主页动作行恒「关注在前、双方都安静档」，与 Web / 鸿蒙在**已关注态**不一致（Web / 鸿蒙：私信在前且为主操作）——C115 / C121 已登记为「另开批次」，本批收敛。**画布 canonical（读画布取证，Figma fileKey `jI4ZLOpzPKSomGkedXrVFI`）**：三块他人主页板的「私信」文本节点 x 均小于「已关注」→ 移动 1299（私信 1299:4132 @x94 / 已关注 1299:4136 @x255）、平板 1302（私信 1302:10082 @x62 / 已关注 1302:10086 @x152）、桌面 1303（私信 1303:19192 @x605 / 已关注 1303:19196 @x696）→ **私信在前**。故本批是「Android 向画布 / Web / 鸿蒙收敛」，**画布无需改动**。**实现（仅 Android 一端改动）**：两枚动作抽为 `RowScope` 扩展函数 `ProfileFollowAction` / `ProfileMessageAction`；已关注态 → **私信在前 + 主操作**（PRIMARY，图标随主档取 onAccent）、已关注在后 + 安静档；未关注态 → 关注在前 + 主操作、私信在后 + 安静档（与 Web / 鸿蒙一致，未改）。**三端实测**：Android 真机（YAL-AL50 / Android 10 / `WQCDU20414003234` / density 3）改前 [已关注][私信] → 改后 [私信(主)][已关注]；未关注态 [关注(主)][私信] 未变；鸿蒙模拟器已关注态实拍 [私信(主)][已关注]；Web 390 实测 私信 x=32(w159) / 已关注 x=199(w159)。**门禁**：`check-cross-platform-profile-actions.mjs` 断言 23 → **32**（新增 9：三端顺序 3 + 私信主次档 1 + 私信图标色 1 + 作用域提取守卫 4；Android 作用域随实现改为「ProfileCard → StatColumn 之前」以覆盖新抽出的两枚动作）；断言数已**机器化**（脚本运行时自报并反查 `docs/design-system.md` 登记数字，漂移即 CI 红）；**12 条变异体逐条实测可红**（9 条顺序/档位/图标色/作用域 + 3 条断言数机器化自检漂移：文档数字改小 / 登记被删 / 登记重复出现；还原后 exit 0、逐文件字节级一致）；变异脚本按仓库惯例不入库（一次性验证工件），可复现性由「needle 逐字一致 + 断言数机器化反查 + 变异目标逐条登记」承担。**画布同步结论**：三板 canonical 已是「私信在前」，本批**不改稿**。
- **登记（另开批次，本批不改）**：Android 他人主页动作**顺序**（已关注在前）与 Web / 鸿蒙（私信在前）不一致；鸿蒙页面层 `@StorageProp` 读数问题（组件内直读实测 707 正常）；他人主页群组行群头像三端不一致（另批）。——**C131 结案**：鸿蒙页面层读数探针实测正常（读数正确，无需改）；Android 判宽口径已改窗口宽，见 §20.69。


### 20.67 他人主页「群组」分区行内群头像三端一致：36×36 圆形（C127）

- **出发点**：C121 / C126 登记的待办「他人主页群组行群头像三端不一致」——Web 是 36px 圆形、Android 是 40dp + 12dp 圆角方、鸿蒙是 44vp 圆形；当时**画布该位无样本**，无法定 canonical（「先定 canonical 再改」）→ 本批先把画布读通再改。
- **canonical（画布实测 + 目视复核）**：群头像 = **36×36 圆形**（`cornerRadius` 9999），行左内边距 **12**。
  - 移动他人主页板 `1299:4095`：群组行底板 `1299:4163` = 358×52 r16 @988,11987；群头像 `1299:4172` = **36×36 r9999** @1000,11995（= 行左缘 + 12）。
  - 平板他人主页板 `1302:10045`：群组行底板 `1302:10113` = 786×52 r16 @954,22105；群头像 `1302:10115` = **36×36 r9999** @966,22113。
  - Web 实测（dev 栈 8888，`/users/user_seed_sophia`，390 / 834 视口）：行 358×52 / 786×52，群头像 **36×36、`border-radius: 9999px`**、x = 行左缘 + 12 → 与画布**逐值一致**。
- **三端落地**：
  - **Web**：**0 处改动**（`UserCollections.svelte` 已是 `size-9`（= 36px）+ `rounded-full` + 行 `px-3`（= 12px））。
  - **Android**：`Dimens.kt` 新增 `avatarGroupRow = 36.dp`；`UserProfileScreen.kt` 群组行 `Avatar(size = Dimens.avatarGroupRow, shape = CircleShape)`（原 `Dimens.avatarSm` 40dp + `AppShapes.iconTile` 12dp 圆角方）。
  - **鸿蒙**：`DesignConstants.AVATAR_SIZE` 新增 `GROUP_ROW = 36`（接口 `AvatarSizes` 同步补字段，否则 ArkTS 编译不过）；`ExternalProfileView.ets` 群组行 `avatarSize: AVATAR_SIZE.GROUP_ROW`（原 `SMALL_PLUS` 44vp）。
- **族例外（登记，不外推）**：§20.56「群头像圆角三端统一 12（`RADIUS.SM` / `r.sm`）」覆盖的是**群卡 / 群聊页头 / 搜索群行 / 我的群组行**等群实体上下文；**他人主页「群组」分区行**是「用户主页语境下的群头像」，画布 canonical 为**圆形**，故本处**不改 12 族**，也不把圆形外推到其它群头像位。
- **端上实测**：
  - Android 真机（YAL-AL50 / Android 10 / `WQCDU20414003234`，1080×2340 / density 3）：改前头像节点 **120×120px = 40dp**（12dp 圆角方，实拍可见圆角方）→ 改后 **108×108px = 36dp**（实拍**圆形**）；行标题 x 由 228px 移到 216px（头像缩 4dp，标题随之后移，行内距不变）。
  - 鸿蒙模拟器（Mate X7，展开 2210×2416 @3.125 = **707vp**）：改前 **138×138px = 44.16vp** → 改后 **113×113px = 36.16vp**（36vp @3.125 取整）。
- **门禁**：新增 `frontend/scripts/check-cross-platform-profile-group-avatar.mjs`（**16 处断言**：Web 直径 / 形状 / 行内距 3 处 + Android 常量与调用点 5 处 + 鸿蒙接口 / 常量 / 调用点 5 处 + 三端同值 3 处，含 **2 处作用域提取守卫**），挂入 `bun run check:theme`；**12 条变异体逐条实测可红**（还原后 exit 0、逐文件字节级还原校验）。
- **登记（本批不改）**：Android 他人主页动作**顺序**（已关注在前）与 Web / 鸿蒙（私信在前）不一致；鸿蒙页面层 `@StorageProp('currentWidthVp')` 读数问题；Android `screenWidthDp` 是屏幕宽；Android `labelSmall` 36 处收敛。

### 20.68 群组详情封面沉浸式通栏：移动/平板铺满宽度 + 顶到内容区顶部（C128）

- **出发点**：用户明确「群组详情的图片要铺满宽度，高度顶到屏幕最上方才有沉浸感」，并强调**不要一刀切**——「不让 UI 无脑占满宽度」是为了审美，不是为了减少宽度，一切出发点是审美与用户体验。故本条不是「凡图皆通栏」，而是**登记一类明确允许通栏的语境**（首屏主视觉大图 + 顶栏浮于图上），其余语境仍受 §21 内容轴约束。
- **canonical（画布回写后实测 + 目视复核）**：
  - 移动群详情板 `1298:2`（390×891）：封面矩形 `1298:7` / 封面 Frame `1298:8` = **390×220 r0 @0,47**（满宽、直角、顶到状态栏下沿）。
  - 平板群详情板 `1301:5534`（834×1136）：封面矩形 `1301:5540` / 封面 Frame `1301:5541` = **834×234 r0 @0,24**。
  - 桌面板 `1303:12362`（1440×900）：封面 `1303:12412` = **1116×340 r24 @284,64**（**保持内容列宽 + 圆角卡**，桌面不参与通栏 —— 内容轴优先）。
  - 平板板页头组 z 序：`1301:5537`（胶囊底）→ `1301:5538`（标题文字）→ `1301:5539`（右胶囊底），三者须整体在封面 `1301:5541` **之上**，且胶囊底在标题文字**之下**（否则标题文字被封面遮住）。
- **三端落地**：
  - **Web**（`frontend/src/routes/(app)/groups/[groupId]/shared/GroupHero.svelte` + `+page.svelte` + `StandardPageLayout.svelte`）：
    - 封面用 `rounded-none lg:rounded-xl lg:shadow-raised-sm`（移动/平板直角无阴影、桌面保持圆角卡）；
    - 父级用 `-mx-[var(--cst-page-gutter)] lg:mx-0` 抵消 `ContentColumn` 的 gutter 铺满宽度（桌面回到内容列宽）；
    - `StandardPageLayout` 新增 `headerOverlay`：页头**保持 sticky 吸顶**并用**负外边距抵消其占位高度**（移动 `-mb-14` = 56px、≥sm `sm:-mb-[3.75rem]` = 60px、桌面 `lg:mb-0`），口径与既有 `SplitPageLayout.overlayHeaderMobile` 同源。
  - **Android**（`GroupDetailScreen.kt`）：内容列用 `BoxWithConstraints` 取 `maxWidth`，通栏宽 = `maxWidth + Spacing.lg * 2`，以 `Modifier.requiredWidth(bleedWidth)` **破出父级 16dp 内边距**（Compose `offset` 只位移不加宽）；顶部导航 `GroupTopNavBar` 移到内容 `Box` 之后、以 `Box(Modifier.align(Alignment.TopCenter))` 浮在封面上。
    - 坑：`requiredWidth` 破出时子节点以**父级左缘**落位，**不可再叠负 offset**（叠加会左移 16dp、右侧反缺 16dp）；且必须直接挂在封面**本体**上（挂包裹 `Column` 上时子节点 `fillMaxWidth` 仍被父级约束压回 328dp，实测少 16dp）。
    - 坑 2：`BoxWithConstraints` 的内容作用域是 **BoxScope** —— 其内容若直接并列会**叠在一起**（群名带底压住封面上部），故通栏容器内必须再套一层 `Column` 纵向排列。
    - **群名改为叠在封面左下**（分类胶囊在上、群名在下，白字 `contentInverse` + 底部压暗 scrim，对齐 Web `GroupHero` 封面分支与画布 canonical）→ **独立「白底群名带」移除**（`GroupNameBand` 及其高度常量一并删除）。scrim 口径 = Web `--cst-surface-cover-scrim`（底部 `rgba(0,0,0,0.7)`，向上 35% 渐隐为透明）；**无封面图时走软底兜底，此时不加 scrim、群名用主文字色**（对齐 Web 无 banner 分支）。
  - **鸿蒙**（`GroupDetailPage.ets`）：hero Stack 用 `calc(100% + 2×gutter)` 宽度 + 左右负 margin 抵消容器留白（ArkUI 下**负 margin 只位移不加宽**，单靠负 margin 仍是内缩）；通栏后去掉卡片圆角 / `clip` / 阴影；封面内文字按 `resolvePageGutter(currentBreakpoint)` 自留内距。
    - **hero 补上群封面图**（此前鸿蒙群详情 hero 只有浅色占位，用户的「图片铺满宽度」在鸿蒙无对象）：URL 走 `MediaUrlUtil.normalize(group.avatar_url)` 归一（相对路径 → 绝对地址），`Image` 以 `ImageFit.Cover` 满宽渲染（未加载时回落到浅色占位底）；叠加底部压暗 scrim（`DesignConstants.COLOR.COVER_SCRIM = #B3000000`，对齐 Web `--cst-surface-cover-scrim`），叠字改用媒体反色文字 `MEDIA_CHROME_TEXT`（无图时用主文字色）。
- **端上实测**：
  - Web（dev 栈 8888，`/groups/group_seed_4`）：390 → 封面 **390×220 @0,0 r0 无阴影**；834 → **834×234 @0,0 r0**；1440 → 仍 **1116×340 r24 @284,64**（桌面不变）。
  - Web 页头浮层：390/834 页头 `position: sticky`、返回胶囊浮在图上（390 @16,8 / 834 @24,10）；1440 页头回到 `relative`、桌面岛接管。滚动 300px 后返回键 `elementFromPoint` 仍命中 `BUTTON[返回]`（**用 sticky 而非 absolute，否则滚动后返回键失联**）。
  - Android 真机（YAL-AL50 / Android 10 / `WQCDU20414003234`）：封面 ImageView **0..1080px = 360dp 满宽**，top 36dp；返回钮 @84..144px、更多钮 @936..996px 均浮在封面顶部；**群名叠在封面左下**（白字 + scrim）：分类胶囊 @24..44dp / y 118..131dp，群名 @16..160dp / y 145..176dp（封面 36..192dp 内），tabs 顺移至 229..245dp。
  - **复核发现并修掉的真实缺陷（两处）**：① `BoxWithConstraints` 的内容作用域是 **BoxScope**，拆出的封面块与群名带**直接并列会叠在一起**（群名带底色压住封面上部 64dp，照片只露下半段）→ 通栏容器内再套一层 `Column` 纵向排列；② 群名原在封面**下方的独立白底名带**（与 Web / 鸿蒙「叠在封面内」不一致）→ 改为**叠在封面左下**（白字 `contentInverse` + 底部压暗 scrim），独立名带与名带高度常量一并移除。修后实测：封面 **0..1080px、108..576px 完整可见**。
  - 鸿蒙模拟器（Mate X7，展开 2210×2416 @3.125 = 707vp）：通栏节点 **x=0、宽 2210px = 707.2vp 全屏宽**、顶 122px（39vp，紧贴状态栏下）；**群封面图已渲染**（此前恒为浅色占位），分类胶囊 @x=131px、群名 @x=300px / y=588px 叠在图上。
- **门禁**：新增 `frontend/scripts/check-cross-platform-group-cover.mjs`（共 **135 条断言**：mustInclude 87 / mustExclude 18 / assertThat 4 / **作用域提取守卫 10** / 数值与登记类 fail 断言 16；按段：**Web 18**（通栏类名 / gutter 抵消 / 页头浮层 sticky 口径 + **内容区无顶部内缩（封面顶边 = 0 的第三条腿）2** + **C134 档高公式基准 clamp(13.75rem, 28vw, 21.25rem) 与 h-cover-height 各 1**）+ **Android 34**（BoxWithConstraints / requiredWidth / 负 offset 禁用 / 顶部导航浮层 / 通栏容器 Column 纵向排列 / 封面 scrim / 群名叠封面内 / 无独立群名带 / 压暗渐变区间 3 / 群名投影仅压图时生效 1 / **C134 档高三常量 + 公式 + 窗口宽来源 + 桌面档阈值 + 内容列宽 + r24 圆角 + 抬升阴影 + 档高随参数 + tab 锚点 11**）+ **鸿蒙 35**（calc 宽度 / 负 margin / 封面图 / 封面 URL 归一 / 复用 MediaOverlay.CardScrimBottom + 压暗区间 65% + 不得自绘 linearGradient + 压暗高度随档高 + 百分比高度反向护栏 + COVER_SCRIM 不得复活 + 标题投影仅压图时生效 / **C134 桌面档判定 + 档高公式 + 窗口宽读取 + 三常量 + 桌面档保留状态栏内缩 + 浮层偏移取增量 + 禁叠完整安全区** / **C143 到顶档左右负 margin 破 gutter + 到顶档直角**）+ **C143 到顶 18**（安卓 6：沉浸顶栏置位 / 桌面档不沉浸 / 沉浸态导航补状态栏高度 / 浅色状态栏图标 / **顶部导航按档位进入沉浸态** / **封面滚出状态栏带后切回主题图标**；鸿蒙 12：到顶档 `expandSafeArea` / 画框高度补 safeAreaTop / 到顶档顶部浮层完整避让状态栏 / 桌面档保留内缩圆角卡 / `buildHeroBody` 两支复用 + **状态栏图标色 parity 6**：页面级覆盖位 / 覆盖位随样式透传 / EntryAbility 置状态栏图标色 / 控制器提供覆盖入口 / 封面图加载成功才切浅色 / 离开页面复位 / **桌面档不得切浅色图标**）+ **画布 canonical 台账与数值 8** + 反向护栏 15 + 三端同值与档高公式自检 6 + **文档登记数字自检 1**（跨端遮罩守卫联动 2 并入鸿蒙段；C134 新增断言清单见 §20.70；C143 新增断言清单见 §20.77）；其中 **10 处作用域提取守卫**：Web 1 / Android 4 / 鸿蒙 4 / 反向护栏的封面 breakout 容器 1），挂入 `bun run check:theme`；脚本**运行时自报断言总数**并反查本节登记的断言数（本节登记的断言数须全文档唯一且与脚本自报一致），对不上即 CI 红（杜绝「文档写 34、脚本实际 56」这类数字漂移）。
- **顾问复核闭环（2026-12-26 05:45）**：① **断言数机器化** —— 门禁脚本运行时自报断言总数（81）并反查本节登记数字，文档数字与脚本漂移即 CI 红；**变异体扩到 55 条**（43 + 本批新增 12 条：Web 三主题 cover-scrim token 3 + Android 压暗渐变区间 3 + 鸿蒙压暗实现相关 6（第四轮已按「复用组件」新实现重写目标，见下）；原 43 = 24 基础 + Web breakout class 整串 3 + 文档登记数字 / 画布 canonical 数值 6 + Android 通栏容器 Column 2 + Android 封面 scrim / 群名白字 / 群名带回归 4 + 鸿蒙封面图 / URL 归一 / scrim 4）逐条实测可红、还原后字节级一致。② **画布命名版本**：`save_file_version` 已保存（fileKey `jI4ZLOpzPKSomGkedXrVFI`，file_version_id `2436991369989113810`，标题「细节精修版 · 群组详情封面沉浸式通栏 (12月26日 05:45)」）。③ **两端重建**（覆盖「从 dangling stash 恢复后未重建」风险）：Android `:app:compileDebugKotlin --rerun-tasks`（7 tasks executed / BUILD SUCCESSFUL / 31s）+ 鸿蒙 `assembleApp`（41 tasks executed / BUILD SUCCESSFUL / 41s，签名 HAP 产出，`build-profile.json5` md5 还原一致）。④ **loading / error 态取证**：Web 390 与 1440 均实拍（错误态 = 真实 404「群组不存在」；加载态 = fetch 延迟 12s 后发真实请求），浮层页头与两态内容无重叠（390 页头 sticky 高 56；1440 桌面页头 `relative`、岛接管）。⑤ **平板板底部空白裁决**：834×1136 实拍确认真实页面同样存在底部留白（内容短所致，非本批引入——改前仅整体下移 60px），**不改代码**，登记为短内容页正常留白。
- **第三轮复核（2026-12-26 06:30，提交前）**：① **抓到证据与产物不同步**——上一轮「鸿蒙补封面图 / Android 群名叠封面」的端上截图取自 **06:07 之前构建的包**，而 `GroupDetailPage.ets` / `GroupDetailScreen.kt` / `DesignConstants.ets` / 门禁脚本的 mtime 均晚于产物（06:08–06:09）→ 旧证据**不能证明**当前源码；已按当前源码**两端重建**（Android `assembleDebug` 38 tasks 全 up-to-date、内容哈希一致；鸿蒙 `assembleApp` 全量重编 41 tasks executed / BUILD SUCCESSFUL）并**重新实拍**取证。② **鸿蒙压暗 scrim 的 ArkUI 实测坑**：压图层上的**半透明灰色 `linearGradient` 不渲染**（黑色/近黑色止点、含 `alpha=0` 止点；`direction` / `angle`、直挂 / 嵌套 / `Blank()` 包裹、多止点、与 `backgroundColor` 共存等组合逐条实测**均不可见**；不透明纯色渐变与实色 `backgroundColor` 正常）→ 鸿蒙改用 **8 段实色近似渐变**（自上而下 0.08 → 0.70，覆盖封面底部 56%，最底一段取 `DesignConstants.COLOR.COVER_SCRIM` = `rgba(0,0,0,0.7)`），并给标题加投影 `.textShadow({radius:4, color:'#73000000', offsetX:0, offsetY:1})`（对齐 Android `Shadow`）保证压图白字可读；**效果等价、实现分平台**。③ **Web / Android 口径不变且被新断言逐值锁死**：Web 三主题 `--cst-surface-cover-scrim`（`to top / rgba(0,0,0,0.7) / transparent 65%`）与 Android `Brush.verticalGradient`（起点距顶 35% = 距底 65%、终点底边、底边 70% 黑）为同一渐变区间；门禁据此新增 **12 条断言**（Web 3 / Android 3 / 鸿蒙 6，含 1 处作用域提取守卫），**总断言数 68 → 80**，变异体 **43 → 55 条**。④ **复现方式**：鸿蒙构建安装后进「群组详情」，对比封面底部是否有压暗带；
- **第四轮复核（2026-12-26 07:30，advisor 定稿后）**：① **鸿蒙压暗 scrim 改为复用既有组件** —— advisor 判定「8 段实色近似」有**可见横向分层**、审美不达标；ArkUI 实测本页自绘 `linearGradient`（直挂 Stack 子节点 / 嵌套 + `rgba()` 止点 / 嵌套 + hex 止点 / `angle` / `direction` / 多止点等组合）**均不渲染**（不透明纯色渐变与实色 `backgroundColor` 正常）→ 改为复用 `MediaOverlay.CardScrimBottom`（首页动态卡底部渐变实测可见），`CardScrimBottom({ heightRatio: '65%' })`，与 Web `--cst-surface-cover-scrim`（`transparent 65%`）/ Android（距底 65%）**同区间、黑度分平台**（鸿蒙底边 0.94 alpha 取 `cardScrimBottomStrong`；Web / Android 0.70 alpha）；模拟器实拍：封面底部平滑压暗、白字标题清晰可读。② **压暗容器高度必须固定 vp** —— 用 `'100%'` 会把下方 `Blank` 撑到 724px、封面整块空白 → 固定 `DesignConstants.LAYOUT.COVER_HEIGHT`，门禁加「百分比高度即红」反向护栏。③ **标题投影条件化** —— 鸿蒙 `.textShadow(有封面图 ? {...} : undefined)`、Android `shadow = if (hasCover) Shadow(...) else null`：无封面图的浅色兜底用深色标题，不再叠黑晕。④ **删除死常量** —— `DesignConstants.COLOR.COVER_SCRIM` 随复用组件改造已无引用（接口 + 取值一并移除），门禁加「不得复活」反向护栏。⑤ **门禁断言数 80 → 83**（鸿蒙段改写为「复用组件」口径：移除 5 条 8 段实色 / 常量相关、新增 5 条复用组件与高度护栏，另加 Android 群名投影条件化 1 条 + **跨端遮罩守卫联动 2 条**：兄弟门禁 `check-cross-platform-card-scrim.mjs` 须锁 `cardScrimBottomStrong` 且不得被摘出 `check:theme` 链）；**变异体 55 → 57 条**（8 条按新实现重写目标：鸿蒙压暗区间漂移 / 回退自绘 linearGradient / 标题投影无条件化 / 压暗容器高度改百分比 / 压暗组件 import 缺失 / 压暗组件被移除 / COVER_SCRIM 常量复活 / Android 群名投影无条件化；另新增 2 条遮罩守卫护栏变异体），逐条实测可红、还原后字节级一致。⑥ **advisor 复核销号（遮罩 token 漂移实测）**：把 `ThemeConstants.ets` 的 `cardScrimBottomStrong` 由 `#F00A120C` 改成 `#E00A120C` 时，**本门禁 exit 0**（token 取值不归本门禁管），兄弟门禁 `check-cross-platform-card-scrim.mjs` **exit 1** 并报「forest_light.cardScrimBottomStrong: 鸿蒙 #E00A120C ≠ 期望 #F00A120C」→ 守卫在 CI 链内确实有效；故本门禁新增 2 条断言锁住「守卫在位 + 已接入 check:theme」，避免守卫被悄悄删除。⑦ **端上补测（advisor 点名的未验证项）**：鸿蒙模拟器实拍**无封面分支**（浅色主题：深色群名、无黑晕 → `.textShadow(undefined)` 生效）；**返回键触摸回归通过**（坐标 56,202 → 回到「我的群组」，证明压暗层 `HitTestMode.None` + `accessibilityLevel('no')` 不拦截）；**右上群组图标按设计为装饰件**（对齐 Web 无 banner 分支的 accent-soft Users 方块），点击无响应属预期。
- **Figma 同步结论**：本批**已回写画布**（移动板 + 平板板封面改通栏、页头组 z 序上提、内容整体上移 56/60px；桌面板不动），改前 / 改后巡检 `audit-figma-design.js` 均为 **violations 0 / warnings 0**（108 屏），无新增违规。

<!-- C128-GROUP-COVER-CANONICAL
C128-GROUP-COVER-CANONICAL
移动群详情板 1298:2（390×891）：封面矩形 1298:7 = 390×220 r0 @0,47；封面 Frame 1298:8 = 390×220 r0 @0,47
平板群详情板 1301:5534（834×1136）：封面矩形 1301:5540 = 834×234 r0 @0,24；封面 Frame 1301:5541 = 834×234 r0 @0,24
平板页头组 z 序（须整体在封面 1301:5541 之上，且 5537 胶囊底在 5538 标题文字之下）：1301:5537 → 1301:5538 → 1301:5539
桌面板 1303:12362（1440×900）：封面 1303:12412 = 1116×340 r24 @284,64（保持内缩，不参与通栏）
-->


### 20.69 三端判宽统一为「窗口宽」+ 语义阈值同值（C131）

- **规则（强制）**：判宽一律用**窗口宽**，不得用整屏宽，也不得用断点桶代替精确宽度。

  | 端 | 窗口宽来源 | 禁止 |
  |---|---|---|
  | Web | 视口宽（`platform.svelte.ts` 的 `window.innerWidth`） | — |
  | Android | `LocalWindowInfo.current.containerDpSize.width`（dp） | `LocalConfiguration.current.screenWidthDp`（整屏宽） |
  | 鸿蒙 | `AppStorage` 键 `currentWidthVp`（vp，由 `EntryAbility` 写入） | 以断点桶下界代替语义阈值 |

- **语义阈值三端同值**：宽屏档 **960**（鸿蒙 `WIDE_MIN_VP`）/ 桌面档 **1024**（鸿蒙 `DESKTOP_MIN_VP`）；他人主页动作行内容宽档 **600**（Web Tailwind `sm` 600px = Android `Dimens.profileActionContentMinDp` 600dp = 鸿蒙 `LAYOUT.PROFILE_ACTION_CONTENT_MIN_VP` 600vp）；断点桶下界 320 / 600 / 840 / 1200 / 1600 仅作**兜底档**，不得用于语义阈值判定。
- **Android 是真 bug，不是风格差**：`LocalConfiguration.screenWidthDp` 是**整屏**宽 dp —— 分屏 / 自由窗口 / 折叠展开时窗口比整屏窄，窄窗口会被误判成宽屏档，把动作行拉成内容宽并排。改为窗口宽后，分屏窄窗口保持手机范式「各占一半」。
- **鸿蒙侧不改（端上探针证伪旧前提）**：临时探针实测 `PhoneLayout` 读数 `currentWidthVp = 707 / appStorage = 707` → 页面层 11 处 `@StorageProp` 读取**正确**（C134 群详情封面新增第 11 处），本批不改；旧记「读数为 0」不成立（断点值在 UI 建树前写入，hilog 时序：当前断点 → WindowStage 创建 → 主页面加载成功）。
- **鸿蒙降级改为可观测**：`EntryAbility.refreshBreakpointFromWindow` 的 `px <= 0` 提前返回此前**静默**（宽保持旧值 → 语义阈值悄悄回退到断点桶），本批补 `hilog.warn`，降级可追。
- **端上实测（Android 真机 YAL-AL50 / Android 10 / density 3）**：窄档 **360dp**（默认 1080×2340 @480dpi）两枚动作**各占一半**（各 432px = 144dp，私信 @96 / 已关注 @552）；切到宽窗口（`wm size 1200x2200` + `wm density 240` = **800dp**）后改为**内容宽并排靠左**（私信 82dp + gap 8dp + 已关注 74dp），分支随**窗口宽**在 600dp 阈值正确切换；测完 `wm size reset` + `wm density reset` 已还原设备。**环境限制**：Android 10 的 `am start` **无 `--windowingMode`**（`am start --help | grep -c windowing` = 0）→ 无法用 adb 脚本化「窗口比整屏窄」的分屏 / 自由窗口场景，故「整屏宽 ≠ 窗口宽」的差异由源码口径与门禁保证，真机侧以阈值两侧分支正确为证。
- **门禁**：新增 `frontend/scripts/check-cross-platform-window-width.mjs`（挂入 `bun run check:theme`），窗口宽口径门禁断言 **31 条** —— Web 视口宽来源 1 + Web sm 600px 1 + Android 禁用 screenWidthDp（树级）1 + 必须用 containerDpSize 1 + 必须 `@OptIn(ExperimentalComposeUiApi::class)` 1 + 阈值 600dp 1 + 全仓 screenWidthDp 0 处 1 + 鸿蒙阈值 600vp 1 + `WIDE_MIN_VP` 960 1 + `DESKTOP_MIN_VP` 1024 1 + 断点桶下界 320/600/840/1200/1600 各 1（5）+ 窗口宽写入 AppStorage 1 + 无效宽必须告警 1 + 页面层 12 处读取点逐文件锁定（12，C134 群详情封面 +1、C141 首页页头桌面判定 +1）+ 全仓恒 12 处 1 + 他人主页直读路径 1 = 31。计数口径 = 脚本运行时对每条**实际执行**的断言计数（`mustInclude` / `mustExclude` / `expectOccurrences` / `mustIncludeFile` 各 +1），末尾反查本节登记数字（须**全文档唯一**且与自报一致，漂移即 CI 红）。
- **同步更正旧门禁**：`check-cross-platform-profile-actions.mjs` 的 Android needle 随实现改为窗口宽（`screenWidthDp` → `containerDpSize`），**断言条数不变（32 条）**，登记数字无需改动。
- **C131（Android 他人主页判宽改窗口宽 + 鸿蒙降级可观测 + 窗口宽口径门禁）· 2026-12-26 23:20**：**问题**：三端判宽来源不统一 —— Web 用视口宽（正确）；Android 他人主页动作行用 `LocalConfiguration.current.screenWidthDp`（**整屏**宽：分屏 / 自由窗口 / 折叠展开时窗口比整屏窄 → 把窄窗口误判成宽屏档而拉宽动作行）；鸿蒙用 `@StorageProp` 读 `currentWidthVp`（AppStorage 窗口宽 vp）。**白天复核推翻了旧前提**：此前记「鸿蒙 10 处读数为 0」，端上探针实测（C131 临时 hilog 打印 + 重启读数）证明 `currentWidthVp=707 / appStorage=707` —— **读数正确**，只是断点值在 UI 建树前写入，旧假设「setOrCreate 不通知已绑定 @StorageProp」不成立 → **鸿蒙 10 处读取不改**。同时更正两处旧笔记错误：断点桶下界语义（getBreakpointVp 返回桶**下界** lg=840 / xl=1200）与分叉区间（isWide 960→[960,1200) / isDesktop 1024→[1024,1200) / gutter→[1280,1600)），以及「Emulator CLI 支持 -g WxH」并不存在（`-instance` 子命令无该旗标；本机只能起 Mate X7 一个实例，第二个实例起不来：`can not read uuid file`）。**修复**：① Android 改用 `LocalWindowInfo.current.containerDpSize.width`（dp 语义，与 Web 视口宽 / 鸿蒙窗口宽同口径；`LocalWindowInfo` 属 `@ExperimentalComposeUiApi` → 必须显式 `@OptIn(ExperimentalComposeUiApi::class)`），并删除 `LocalConfiguration` 导入；② 鸿蒙 `EntryAbility.refreshBreakpointFromWindow` 的 `px <= 0` 提前返回此前**静默**（宽保持旧值 → 语义阈值悄悄回退到断点桶），补 `hilog.warn` 使降级可观测。**门禁**：见本节门禁条目（29 条，机器化自检 + 文档登记反查）。**Figma 同步结论**：**画布不改稿** —— 本批只改「取宽实现与降级可观测性」，语义阈值 960 / 1024 与画布 canonical 一致。


### 20.70 群组详情封面档高三档化 + 桌面档内缩（Android + 鸿蒙，Web 零改动，C134）

- **出发点**：画布 canonical 早就给出三档封面高（移动 `1298:8` = 390×220 / 平板 `1301:5541` = 834×234 / 桌面 `1303:12412` = 1116×340），但两端实现**都没按档走**：
  - **Android 封面恒 `156.dp`**（比画布移动档矮 64dp ≈ 29%）；
  - **鸿蒙恒 `COVER_HEIGHT` 220**，且被 `expandSafeArea` 裁掉一截 —— 端上实测**可见高仅 181.1vp**（= 220 − 38.9，正好一个安全区顶高）；
  - **Web 已按 `--cst-cover-height: clamp(13.75rem, 28vw, 21.25rem)` 走**（= 220 / 28vw / 340）✅ 本批 **Web 零改动**，直接作为基准。
- **统一公式（连续式，非硬分档）**：`封面高 = clamp(220, 0.28 × 窗口宽, 340)`
  - 窗口宽按 **C131 §20.69 口径**（Web 视口宽 / Android `LocalWindowInfo.current.containerDpSize` / 鸿蒙 `currentWidthVp`），**不是整屏宽**；
  - 该公式在 **390 / 834 / 1440** 三处恰命中画布三档（**220 / 233.5≈234 / 340**）→ 门禁以**数值自检**锁死（见「门禁」）；
  - 中间宽度连续过渡（不跳档），与 Web `28vw` 同为连续式。
- **顶部口径（本批维持画布口径；与用户原话「高度顶到屏幕最上方」的字面解读存在差异，已登记待用户拍板）**：封面顶边落在**应用内容区顶部（状态栏下沿）**，与画布 `1298:8 @0,47`、Android 根布局 `safeDrawing Top`、Web 视口顶**同口径**。本批读法 = 「顶到屏幕最上方」指**内容区顶部 + 通栏满宽 + 浮层压封面顶边**（画布与 C128 登记口径），**不是**把封面压到状态栏底下（那会让状态栏图标压在图上、与画布 @0,47 不符）。**若改为「真·压住状态栏」**（封面自 y=0 起）：三端都要动（Android `ChromeInsets.edgeToEdgeTop`、鸿蒙安全区方案重做）+ **画布必须改稿**（移动 / 平板封面 @0,47 → @0,0，浮层按钮下移 47 / 24）→ **单独立批**，不在本批范围；本批不预判该选择。
- **桌面档（窗口宽 ≥ 1024）**：封面**不再破出通栏**，回**各端自己的内容轴宽度** + **r24 圆角卡**（+ 1dp 抬升阴影，对齐 Web `lg:mx-0 lg:rounded-xl lg:shadow-raised-sm` / 画布桌面 `1116×340 r24 @284,64`）：
  - **Web** = 居中内容列（1440 视口下 1116 = 画布 canonical）；
  - **Android 实测** = **页面自身内容宽**（1280dp 视口下封面左缘 16dp、宽 ≈1248dp，**不是** 1116 居中列）—— 原生 push 页没有 Web 的「侧栏 + 居中内容列」骨架（**既有 parity 差，登记待另批**，不在本批范围）；
  - **鸿蒙** = 页面内容宽（桌面布局下同样无居中内容列）。
- **鸿蒙 39vp 裁剪的成因与修法**（端上实测 + 顾问复核）：
  - **成因**：封面 hero Stack 用了 `.expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP])` —— ArkUI 下该属性把**画框**上扩到状态栏区却**不加高**，子节点仍按原内容原点布局，封面底边被画框裁掉整整一个安全区顶高（实测可见 181.1vp = 220 − 38.9）。
  - **修法**：**去掉 `expandSafeArea`**，改为**显式顶部内缩 `safeAreaTop`**（封面顶边 = 状态栏下沿，与画布 / Android 同口径），画框 = [39, 259]、220 档全可见；
  - **连带修**：封面浮层（返回 / 更多）顶部偏移改用**安全区增量**（`getHeaderTopPadding() − safeAreaTop`），否则会整体下沉一个状态栏高度。
- **端上实测**：
  - **鸿蒙模拟器**（Mate X7 展开 2210×2416 @3.125 = 707.2vp）：`onAreaChange` 探针读数 `coverStack w=707.2 h=220 gx=0 gy=38.72` → 满宽 707.2vp ✓、顶边 38.72vp（= 状态栏下沿 ✓）、高 220vp **全可见** ✓；截图核对：状态栏区为页面底色、封面自状态栏下沿起、分类胶囊与群名叠封面左下 ✓。
  - **Android 真机**（YAL-AL50 / Android 10 / density 3）：**360dp** 档 → 封面 37..253dp（高 **220dp** ✓、通栏满宽 ✓）；**800dp** 档（`wm size 1200x2200` + `wm density 240`）→ 高 **224dp**（= 0.28×800）、仍通栏 ✓；**1280dp** 档（`wm size 2048x2560` + `wm density 160`）→ 高 **340dp** 且**回内容列宽 + 圆角** ✓；测完 `wm size reset` + `wm density reset` 已还原设备 ✓。
  - **环境限制（可复现）**：本机鸿蒙模拟器只有 Mate X7 一个实例且**不支持 `-g WxH`**（`emulator -instance` 无该旗标，第二个实例起不来：`can not read uuid file`），故**平板 834 / 桌面 1024 两档鸿蒙端不可达**，该两档由公式数值自检 + 画布 canonical + Android 同值实现保证；Android 1280dp 下群详情为**全屏 push**（无 Web 的侧栏 + 内容列骨架），属既有布局差异，不在本批范围。
- **门禁**：`frontend/scripts/check-cross-platform-group-cover.mjs` 扩到 **112 条断言**（C143 已扩到 **124**，见 §20.77；分类与分段拆解见 §20.68 门禁条目；C134 新增：三端档高公式同值 + **数值自检复现画布三档** + Android 桌面档内缩/圆角/阴影 + 鸿蒙顶部安全区内缩 / **禁 `expandSafeArea`** / 浮层偏移取增量 / 压暗高度随档高），断言数机器化自报并反查 §20.68 登记数字（全文档唯一，漂移即 CI 红）。连带 `check-cross-platform-window-width.mjs` 29 → **30 条**（页面层窗口宽读取点 10 → **11** 处，C134 群详情封面新增 1 处）。
- **Figma 同步结论**：**画布不改稿** —— 画布 canonical 的三档（220 / 234 / 340）、桌面内缩 r24、移动通栏直角**均已与本批实现逐值对齐**，本批只把两端**实现**拉齐到既有稿件（无新视觉决策、无新 token）→ 无需回写画布。


## 21. 视觉语言：锚点、同轴与安静动作

> 本节登记**可验收的规则**（页面/组件按此执行，新增页面不得另起一套）；数值全部复用既有
> token（无新增 palette、无新增字号/圆角档位）。

### 21.1 三个母题

1. **一个锚点**：每屏只允许一个视觉主角（一张图 / 一个人 / 一组数字），其余退到
   `text-secondary` + 11–12px；**容器宽度服从内容**，不得为填满容器而拉伸
   （反面：1024 宽身份卡右半 400px 全空、精选横卡右半 350px 空）。
2. **同一张卡**：所有图片优先卡共用一套几何与覆盖语法——一个左上分类/标签胶囊、
   一个右上距离/隐私徽标、底部一行标题 + 一行 meta + 一行动作；**比例只随断点变一档**
   （移动 3/4，≥600px 4/5；BSP 瓦片墙为算法产物例外）。
3. **一条轴，一种安静**：页头标题、正文列、粘底动作条共用同一条内容轴；
   安静次级动作只有一种形态（`ui/button variant="soft"` 中性软填、无描边）。

### 21.2 内容轴（强制）

- 页面**不得自设页面级 `max-w-*`**（除已登记的表单/列表窄列例外），正文与
  `PageHeader` 共用 `ContentColumn` 的 `--cst-page-gutter`；分栏页主列恒为
  「主列 + gap + rail」，不随视口漂移。
- **gutter 只有一层**：`ContentColumn` 是左右 gutter 的唯一管理者。布局组件/页面
  不得在它外层再叠一层页面级左右内距（`SplitPageLayout` 外层只保留 rail 的右侧
  内距）；否则正文比标准页右移一档 gutter（1920 桌面实测 312 vs 284，切页横向跳动）。
- **全宽页正文轴 = 主内容面板左缘 + `--cst-page-gutter`**（1920 桌面：284）。
  分栏页主列同为 284；带内容上限的页面（`--cst-content-*` 档，如 settings/me/
  notify/moments/users）按上限居中，但页头、正文、粘底条仍共用同一条轴。
- 粘底条（评论输入/移动操作条）内部内容与内容卡同轴（1440 实测应完全对齐：
  例 /moments/[id] 284–1060 = 卡片 284–1060）。
- 表格/后台页正文与模块 Tab 栏同轴（`/admin` 概览卡片起点 = Tab 栏起点）。

### 21.3 指标条（MetricRow strip）

- 用法：`MetricRow variant="strip"`（详见 `docs/ui-components.md`）。
- 数字 24px（紧凑 20）semibold `tabular-nums` `tracking-tight`；标签 12px 次级；
  `divide-x divide-border-subtle` 发丝分隔；**每屏最多一处强调色**（如"在线"绿色 + 圆点），
  其余中性。
- 禁止：灰色药丸指标块、每个数字套圆角矩形、「卡片里的卡片」。

### 21.4 资料身份封面（IdentityHero）

- 封面条：桌面 132 / 移动 92，主题渐变或封面图 + 遮罩（token）；
  头像 88/72，`-mt-11` 压封面 + `ring-4 ring-surface-page`；
  桌面两栏（左身份 / 右指标+动作），移动动作整行；stats 用 21.3。
- 动作：主操作 = accent 实底；次操作 = `soft`。他人主页动作形态二选一：
  未关注（关注 primary / 私信 soft）、已关注（私信 primary / 已关注 soft），**禁止第三种描边胶囊**。

### 21.5 安静次级动作（soft 变体）

- `ui/button variant="soft"`（`bg-surface-subtle/60`、无描边、hover 全量）是页面/行内
  次级动作唯一形态：编辑资料/设置/发消息/私信/拒绝/新会话/全部已读/表格行内动作等。
- 描边只留给「可切换的筛选 chip」（TagPill/TabBar）与「功能边界」（输入框、主题 swatch）。
- 状态型关系 chip（已关注/已加入）同族：未激活 = surface-accent，已激活 = soft。

### 21.6 分区标题（SectionHead）

- icon 16 + 标题 14 semibold + count **11** 次级（11/500）+ 右侧「查看全部」文字链（**11/500** accent，C95/C107 锁定口径）；
  rail 变体（11 semibold）用于右侧栏卡片；`eyebrow` 只用于表单/微型分组标。
- 页面不再手写「标题 + 查看全部」行；同一页多个分区间距 24，标题→内容 12。

### 21.7 空态与访客引导

- 页面级空态：新版 EmptyState（64px 软底图标砖 + 14 semibold 标题 + 12 描述 + 动作），
  超大空态开 `spotlight`；小面板不开。
- **图标砖口径（C60）**：64px 中性 `surface-subtle` 20px 圆角砖（accent tone 为 `accent-soft` 圆形软底）+ 32px 线框图标（默认 Lucide Inbox，stroke `text-secondary`）；14 Medium 标题（行高 21）+ 12 Regular 描述（行高 17）；Web 保留 `shadow-raised-sm`（§8.4 静态空态卡 surfaceShadow 语言），Android/鸿蒙无投影。Figma 规范页 `Empty State`（240×182）与旧插件同步，由第 29 条门禁 `empty-state-bindings` 锁定。
- **bare 紧凑空态口径（C62，首次显式登记）**：无图标砖；图标规格声明与鸿蒙 `EmptyState` bare 对齐——24px（Web `class="size-6"` ↔ 鸿蒙 `ICON_SIZE_MD=24`）+ `text-text-secondary` + `opacity-50`（↔ 鸿蒙 `textSecondary` + `OPACITY.MUTED=0.5`），线宽 1.5。本轮只对齐图标规格，不宣称 bare 标题/间距三端一致（Web 标题 14 medium `text-primary`，鸿蒙 bare 标题 12 medium `text-secondary`、间距 16）；无图标 bare 实例与地图搜索中 spinner 不纳入。Web 由 `empty-state-icon-size`（bare 24px）与 `empty-state-icon-tone` 两条规则锁定；Android `EmptyState` 无 bare 参数（地图选点 36px accent-soft 圆 + 20dp 图标、画廊 48 圆 + 图标均为带圆底紧凑态，不在无砖口径内），Figma 无 bare 规范组件（仅 2 处地图选点「暂无最近记录」为 36px accent-soft 圆 + 20px 图标的独立紧凑空态）。
- **非 bare 纵向节奏（C63）**：砖→标题 12 / 标题→描述 4（C63 只读复测 Figma `Empty State` 240×182：EmptyTile y32 h64→标题 y108→描述 y133；Android `States.kt` 一致）/ 描述→extra 12（Android `EmptyState` extra spacer 12；鸿蒙 `EmptyState` 无 extra 槽）/ 底部 action 16（Android/Harmony 均 16；Figma 规范组件无 action 槽）。Web `EmptyState.svelte` 非 bare 改为显式 `mt-3`/`mt-1`/`mt-3`/`mt-4`（原内层统一 `gap-3` 导致标题→描述 12、动作前 12），由第 20 条规则 `empty-state-spacing` 锁定；bare 保留 `gap-3` 紧凑节奏，不宣称 bare 间距三端一致；extra/action 包装 `empty:hidden` 避免空 snippet 留白。
- **失败态 ErrorState / LoadError 口径（C64，首次登记跨端对齐口径）**：失败必须展示错误并提供重试，禁止静默转空态，失败分支不得复用 `EmptyState`（§20.4 契约）。规格为**危险色软底砖（64px，20px 圆角，`status-danger-bg`）+ 32px 警示线框图标（`TriangleAlert`，stroke `text-status-danger-on-soft` / Web `text-text-status-danger-on-soft`，1.5 ROUND）+ 文案 + 重试**。Web `LoadError.svelte` 为独立实现（不再 import/渲染 `EmptyState`）：根 `py-20` 页面级呼吸 + `class` 透传（可覆盖 `py-8`/`h-full`）；图标砖 `size-16 rounded-lg bg-danger-bg text-text-status-danger-on-soft shadow-raised-sm`（§8.4 surfaceShadow 平台语言；图标色取淡底 on-soft 档，满足 `check-soft-text-contrast` 与 6 模式淡底对比度 ≥4.5）；固定标题「加载失败」12 medium `text-primary`（`mt-3`）+ 描述 12 `text-secondary`（`mt-1 max-w-xs` 居中）+ 重试按钮 `Button variant="secondary" size="sm"` + `mt-4 hit-slop`（仅 `onRetry` 传入时显示）；间距 12/4/16；由第 21 条规则 `load-error-state` 锁定。Figma 新增 01 规范页独立组件 `Error State`（240×226：IconTile 64 r20 `status-danger-bg` @(88,32) + 32 `TriangleAlert` `text-status-danger-on-soft` 1.5 + 标题「加载失败」12/17 Medium `text-primary` @y108 + 描述「请检查网络后重试」12/17 Regular `text-secondary` @y129 + 次按钮 130×32 r999 `surface-primary`/1px INSIDE `border-default` @(55,162) 文案「重试」12 Medium `text-primary`，底边距 32；**240×226 与次按钮 130×32 为本轮首次登记的新规格**），由第 30 条门禁 `error-state-bindings` 锁定，旧插件 runtime 同步。**平台范围**：Android `States.kt` `ErrorState` 无标题（仅 message + 图标/重试，图标 tint `colors.textDangerOnSoft`），鸿蒙 `ErrorState.ets` 标题可选（图标色 `palette.textStatusDangerOnSoft`），Web 固定标题「加载失败」；**图标色三端 + Figma 统一 on-soft 档**（Web `text-text-status-danger-on-soft` / Figma `text-status-danger-on-soft` / Android `textDangerOnSoft` / 鸿蒙 `textStatusDangerOnSoft`）；本轮只声明「危险砖 + 警示图标 + 重试」规格对齐，不宣称标题/padding 三端完全一致（Web 保留 `py-20` 与 `shadow-raised-sm`）。
- 访客态整页/整块：`NeedsAuthNotice` 面板（spotlight + 3 条价值点 + 主/次 CTA），
  页面按语境传 highlights（如消息：私聊与群聊会话 / 在线好友与群组 / 消息实时同步）。
- **桌面端页面级空态整页居中（强制）**：页面级空态的水平中心对齐**整页（视口）中心**，与页面锚点岛同轴
  （1440 视口即 x=720），不再取「侧栏右侧正文列」中心；由 `EmptyState pageCentered` 开启
  （`lib/actions/center-on-page.ts` 实测位移，自动适配侧栏折叠与分栏 rail）。
  分栏/面板内空态（消息会话列表、「选择一个会话」、评论区、管理后台表格等）保持所在面板居中，
  不得整页居中。Figma 04 桌面端「我的群组」「他人主页」两帧已按该契约更新。
- **图标规范（强制）**：禁止 emoji / Unicode 字符当图标（如 `▶`、`✕`、`❝❝`、`⌄`）；
  一律线框矢量图标——Web `@lucide/svelte`、鸿蒙 `sys.symbol.*`、Android vector drawable
  （路径与 Lucide 同名图标对齐）。emoji 只允许作为用户内容/表情数据出现（反应、文案表情），
  不得用于任何图标位。

### 21.8 卡片文字层级（图片优先卡）

- 标题：`text-base sm:text-lg` semibold `leading-tight`（压图仍白字，禁止降低遮罩对比度）；
- 作者行：头像 24–32 + 昵称 14 semibold + 时间 12；meta 行 12；动作计数 12 `tabular-nums`、动作间距 24；
- 压图对比度保持 §17（徽章强遮罩 + 白字；位置信息只出现一次）。

### 21.9 卡片交互

- **层叠**：图片内容卡根 = `card-hover isolate group relative overflow-hidden`；`isolate` 让卡内
  `z-20` 操作限制在卡内，页内 sticky header 稳定压住整卡（移动端「卡片 UI 压标题栏」的根因即卡根缺 `isolate`）。
- **按压**：`use:cardPress` + `data-pressed` + `--cst-card-tap-scale`（vibrant 0.94 / forest·inkwash 0.97），
  仅卡本体/覆盖按钮按下缩放；行内按钮不带动整卡。
- **操作行**：`data-display/ImageCardActions` 唯一实现（点赞红/收藏 accent/评论分享中性；pop 仅激活方向；
  md/sm 两档；计数 `tabular-nums`；aria 完备），信息流大卡与网格卡共用。
- **压图徽章**：`.media-badge`（图标方角标 `--icon`）唯一实现：深色遮罩 + 反色字 + h-5；
  **禁止 backdrop-filter**（见 §21.11）。
- **作者区**：有 `userId` 时可点进主页（头像/昵称同 hover 语言）；分享统一 `lib/moment-actions.shareMoment`。

### 21.11 性能纪律（强制）

**背景**：首页打开后浏览器进程管理器 GPU 占用高。实测（headless Chrome，GPU 进程 CPU%；采集环境为 MSW mock 前端，结论对真实后端同样适用）定位到三个叠加项：

| 因素 | 实测影响（首页 1440x900） | 处理 |
|---|---|---|
| 氛围画布 3 条无限动画（全屏渐变 x2 + 星层 opacity） | 空闲 GPU **24.6% -> 0%**（对照：关闭后 0%） | 默认关闭，motion opt-in |
| .media-badge 的 backdrop-filter（一屏 18 个） | 滚动 GPU 19.3%->14.9% 中约 1/3 | 禁止使用（深色遮罩已保证对比度） |
| .hover-action 常驻 will-change（首页 48 个） | 合成层数 79->12（CPU 影响小，显存/层数大） | 禁止常驻 |

现状实测：首页空闲 GPU 0.0%、滚动 10.5%（剩余为右栏 glass 与吸顶胶囊的少量毛玻璃，保留设计语言）；滚动 + 关 backdrop 的对照为 6.1%。

**规则（新增 UI 自检）**：

1. 全屏/大面积**无限循环动画默认不允许**；需要时逐页 opt-in，并给出 idle GPU 实测；
2. will-change 只允许加在「持续动画的固定图层」上，禁止挂到批量列表/卡片内的交互类（.hover-btn/.hover-action 明确禁止；transform 过渡 Chrome 会自动提升）；
3. backdrop-filter 只用于**少量、大面积有设计意义的 glass 面板**（右栏玻璃卡、吸顶胶囊），禁止用于批量小角标；新增毛玻璃必须评估滚动成本；
4. 性能改动必须给出可复现量测：见 docs/frontend-ui-audit.md 的「性能」采样方法（GPU 进程 CPU / document.getAnimations() / 合成层计数），并保留对照数据。

### 21.10 验收（可重跑）

- 全量截图矩阵：3 主题 × 2 明暗 × 桌面 1440 / 平板 768·1024 / 移动 390 × 登录/访客/管理员三态；
- `bun run audit:a11y -- --matrix --parallel 2`（3×2，0 serious/critical）；
- `bun run audit:touch`（390 起，未登记离群 0）；
- 轴与密度：同屏标题左缘 = 正文首元素左缘（±1px）；登记例外：移动端带返回钮的子页，标题让返回位后右移（顶层页不占位）；1440 内容包围盒 / 容器包围盒 ≥70%，
  容器内侧无 >120px 空带（截图量测）；
- 交互：hover/focus/press/reduced-motion 仍走既有基线（§20）。
- 性能（§21.11）：内容页空闲 GPU 进程 CPU 约 0%（document.getAnimations() 为 0）；
  bun run test 含 src/styles/__tests__/perf-contract.test.ts 源码契约守卫。

### 21.12 运行时响应与导航可读性（强制）

> 背景：可感知迟滞不是单次交互慢（Event Timing INP 16–64ms、hover 24ms、60fps），而来自
> ① dev 首访路由按需编译（58–900ms，生产 8–49ms）+ ② 页面进场动画从 `opacity:0` 起、180ms
> （点击后「空白一拍」再淡入）+ ③ 唯一滚动容器上的全局 `scroll-smooth` 把程序化滚动动画化 766ms。
> 同口径 dev 导航基线「点击→DOM / 点击→完全可见」：关系 **29.9/127.6ms**，通知 **26.9/167.4ms**，
> 设置 **31.7/133.6ms**（1440×900）。

**1. 页面进场预算（强制）**

- 客户端导航进场 ≤**120ms**，起点 `opacity ≥ 0.6`、位移 ≤2px；**禁止从 opacity:0 起**
  （先空白再淡入 = 可感知的「慢一拍」，特效保留但去掉不可见窗口）。
- 骨架→内容 fade ≤**110ms**。首屏不播进场（保护 LCP）；reduced-motion 由 JS 直接跳过（不加类）。
- 时长唯一来源：CSS `.page-enter` / `.content-fade` 的 `--cst-page-enter-duration` /
  `--cst-content-fade-duration` 与 `lib/motion.ts` 的 `MOTION`，由
  `lib/__tests__/motion.test.ts` 源码级锁定（改一处必须同步另一处）。

**2. 导航意图预取（强制，button 导航必须补齐）**

- SvelteKit 的 `data-sveltekit-preload-data="hover"` 只覆盖 `<a>`；本项目侧栏/顶栏是
  `<button>` + `goto()`，必须经 `lib/nav-preload.ts`：`preloadRoute()`（`preloadCode`、
  Set 去重、失败静默、当前路径跳过）+ `scheduleIdlePreload()`（5s 后 requestIdleCallback
  预热常用路由，saveData 跳过）。事件委托放 `DesktopLayout` 的 `<svelte:window>`
  （**必须在模板顶层**，放进元素内会编译失败）。
- 只允许预取**代码**（preloadCode）：本应用没有会取数的路由 load 函数，改成 preloadData
  会在真实后端产生额外请求。
- dev 必须配 `vite.config.ts` → `server.warmup.clientFiles`（全部路由 `+page.svelte` +
  布局/消息/导航组件；glob 用 `src/routes/*/**` 绕开 `(app)` 括号陷阱），否则首访路由
  按需编译 58–720ms，就是「每个新页面都要等一拍」的根因。
- 验收：冷 hover 300ms 后点击导航，click→DOM ≤50ms；未 hover 直点不回归。

**3. 全局滚动（禁止 scroll-smooth）**

- 唯一滚动容器（`RoutedContentViewport` 的 `<main>`）禁止 `scroll-smooth`：实测把任何
  `scrollTop` 赋值 / 无参 `scrollTo` 动画化 766–768ms，破坏滚动恢复、回底与分页视口保持；
  需要平滑的入口（BackToTop）自己传 `behavior:'smooth'`。
- 键盘 PageDown/Home 的 ~134ms 平滑是浏览器原生行为，与 CSS 无关（不要为此回退）。

**4. 合成层（§21.11 补充）**

- will-change 只允许「持续动画的固定图层」；`.image-hover-frame__image` 与
  `.avatar-entry__avatar img` 不得加常驻 will-change，`NearbyImageCard.svelte` 不得带
  `will-change-transform` Tailwind 类（Tailwind 类不受 CSS 删除影响）。新增同类交互禁止再加。

**5. 侧栏导航三态（强制）**

| 状态 | 底色 | 图标/文字 | 非颜色信号 |
|---|---|---|---|
| 普通 | 透明 | secondary / 1.5 描边 | — |
| hover（未选中） | `--cst-surface-navigation-hover`（text-primary 12% 混 surface-page，中性低彩度） | primary | 图标 scale 1.1 |
| 选中 | `--cst-surface-navigation-active`（accent 26% 混 surface-page） | accent 图标 / primary 文字 | 左侧 3×20px 指示条 + 1px accent 内缘描边 + semibold |
| 选中 + hover | `--cst-surface-navigation-active-hover`（accent 34%） | 同选中 | 同选中 |

- hover 不得使用 accent 色相（避免与选中混淆，且色盲/灰度可辨）；token 定义在
  `semantic.css`、Tailwind 类在 `theme-registry.css` 注册（`bg-surface-navigation-*`）。
- **灰度验收口径**：hover 底/画布 ≥1.2、选中底/画布 ≥1.4，且选中至少 2 种非颜色线索；
  `filter:grayscale(1)` 截图留档（三主题 × 明暗）。
- 全站按钮光标：`button:not(:disabled)` / `[role="button"]:not([aria-disabled="true"])`
  由 `base.css` 全局给 `cursor:pointer`——浏览器对 `<button>` 默认是箭头，会让 hover 反馈
  「不像可点」（实测侧栏/顶栏/TabBar 默认全是箭头）。

**6. 消息页（聊天）内容轴与降噪（强制）**

- 页头 / 消息列 / 输入栏必须共用 `components/messages/ChatColumn.svelte` 的同一列宽
  （`max-w-3xl lg:max-w-5xl`），禁止各自写 `max-w-*`；面板窄于该档自然 w-full。
  实测三列：1440 全部 x=576 / w=852；1920 全部 x=730 / w=1024。
- 短会话消息**底对齐**（`min-h-full` + `justify-end`，空白留在上方）——顶部锚定 + 底部
  228px 死空白是「消息页很怪」的主因之一。
- 「没有更多了」（ListEnd）只在历史确实分页并耗尽后出现；首屏一次返回全部
  （`next_cursor=null`）不得显示。
- 列表行右侧时间/未读徽标/状态等尾部元素距卡片右缘 **12px**（Figma 934:34、Web ChatListItem `pr-3`、鸿蒙 MessagePage、Android ConversationRow 同一内距），不得贴边；
- 字号：消息正文 `text-md`(14) + `leading-chat`(1.43→20)；气泡内距 12×6（`px-3 py-1.5`，三端一致）；时间戳 `text-xs`(11)；群聊发送者名
  `text-sm`(12)；输入框 `text-md`(14)。accent 实底气泡内文字用 `text-text-on-accent`
  全量、**不得叠 opacity**（叠 0.7 只有 3.97:1，不达标）。
- 日期分节 = 中性 11px 文本标签（无底色/无投影），禁止白底胶囊（像按钮）。
- 会话行三态：选中 accent 实底 + 行首长指示条（on-accent）+ semibold；未读 淡 tint +
  行首短指示条（accent）+ 数字徽标 + semibold；普通无条 medium。选中行内文字 on-accent 全量。

**7. 验收**

- `bun run check` 0 error / 0 warning（含 eslint + theme 四联）；`bun run test` 117 files / 631 tests 全绿。
- 消息页三视口三列同轴（±1px）、短会话底对齐（最后气泡距输入条 27px）、无 ListEnd 噪音；
  正文/时间/日期/选中行对比度实测 ≥4.5（6 主题 × 明暗）。
- 侧栏 3 主题 × 明暗：普通文字 4.93–8.45、hover 10.28–12.05、选中 8.61–12.05；
  hover 底/画布 1.17–1.25、选中底/画布 1.27–1.33；灰度 L* 梯 hover→选中 4.3–6.8 且多 4 项非颜色信号。
- 页面性能纪律：内容页 `getAnimations()`=0、will-change 0、longtask 0、滚动 60fps；
  `main` computed `scroll-behavior:auto`。

### 21.12.1 移动端返回键（强制）

- 仅底部导航一级页（首页 / 附近 / 消息 / 我的等）可以没有页内返回钮；
- 凡不在底部导航中的页面，移动端必须提供返回钮（Web `PageHeader onBack`、Android `PageHeader onBack`、Harmony `SystemPageHeader` 的返回位）；
- 二级页同时隐藏底部导航：只有底部导航一级页（及附近枢纽）显示底栏，推入的二级页不显示；
- 返回钮占用标题左缘时，标题让位右移；标题与定位/副标题无法同行时，副标题另起一行，不得截断；
- 新增非一级页时一并检查返回钮与设计稿，避免只靠系统返回。

### 21.13 宽屏填充与列表轴（强制）

> 背景：页头与正文轴漂移、宽屏填充率低、BSP 瓦片墙左缘偏移，根因都是「页面自设窄列但页头
> 不跟随」与「组件内层再收窄」。规则收口：

1. **页头必须跟随正文宽度**：`PageHeader` 的 `maxWidth` 与 `StandardPageLayout` 的
   `contentMaxWidth` 必须同值（一对 prop 一起传）；只改其一即轴漂移。
2. **宽屏呼吸档 = 1280px**（数字字面量，布局几何）：需要「长内容呼吸型」的页面
   （/me 总览、关系、举报）统一用 `contentMaxWidth={1280}`，不再自造
   `max-w-5xl/6xl/7xl` 或 `48rem` 私有档。
3. **列表组件不得内层再收窄**：ProfileUserSection（好友/关注/粉丝/黑名单）、
   SectionGroups 等列表/卡片分区内层禁止 `mx-auto max-w-2xl/3xl`——宽度只由页面
   ContentColumn 一层决定。骨架与内容必须同宽（骨架→内容零位移的前提）。
4. **列表行 hover 次级文字对比度（无障碍，强制）**：行 hover 底色是半透明
   palette-hover，叠加后行内 `.text-text-secondary` 实测跌到 3.2–4.7:1。ListItem
   在 hover（fine pointer）与 focus-within 时把行内次级文字升 `--cst-text-primary`
   （pressed/on-accent 行排除）。新增行类组件必须按此口径自检，不得只测静态态。
5. **BSP 瓦片墙轴对齐**：BSP 几何从 `gap/2` 内缩起算，容器外扩 `±gap/2`
   （BspCardCanvas 内置），保证首卡左缘 = 页头正文左缘；调用方不要再手补 margin。
6. **媒体占位动画限时**：图片占位 pulse 类动画最多 **3 个周期**（`.media-placeholder--pulse`，
   ≈4.5s）后转静态；禁止 infinite 占位动画（慢图下批量常驻会拖 GPU，见 §21.11）。
7. **首屏图优先级口径（补齐）**：每个列表首屏**前 2 张**内容图 eager + fetchpriority=high
   （GroupCard 现支持 `priority` prop）；行式列表头像小图、rail 缩略图保持 lazy。
8. **同屏信息不双写**：同一指标（如「N 在线」）同屏只允许一个表达位（Hero MetricRow
   或页头 chip 二选一）。

**验收**：/me 全页族 h1 与内容左缘 Δ0@1440；关系/举报列表岛填充 0.95@1440、
0.74@1920（≥0.70）；BSP slot0 x = h1 x（Δ0@1440）；ListItem hover 对比度 6 组合
10.61–13.86（全 ≥4.5）；/search 390 CLS 0×8 采样；/nearby 与 /nearby/groups 首屏
eager 图各 2 张且像素 diff 0 回归。

### 21.14 卡片 hover 的合成器纪律（强制）

> 背景：快速晃动鼠标跨卡滑动时 GPU/CPU 占用飙升（首页 / 附近的人 / 附近群组 / 附近瞬间 /
> 我的瞬间 / 我的群组等全部卡片页）。定位方法：agent-browser 驱动 headless Chrome（真 GPU：
> ANGLE Metal）+ CDP trace 分线程归因 + 逐进程 CPU 时间采样，视口 1440×1000 @DPR2。
> 根因：每次 hover 同时启动 4 条动画——卡片上浮（transform）、box-shadow、图片缩放
> （transform）、整卡覆盖按钮背景色；其中 box-shadow 与整卡按钮底色是「整卡面积逐帧重绘」
> 的 paint 动画（GPU 进程 CPU 0.14–0.15 cores，空闲仅 0.02；renderer 主线程 0.18 cores）。

1. **整卡命中面 hover 底色改伪元素 opacity（视觉等价）**：`[data-cover]::before`
   （`position:absolute; inset:0; border-radius:inherit; background:var(--cst-interactive-hover-fill);
   opacity:0; pointer-events:none; transition:opacity 160ms`）+ `[data-cover]:hover` 自身
   `background-color:transparent`（压过全局 button hover 填充）。颜色 token 与 160ms 时长
   与既有行为一致，只有执行位置从主线程重绘换成合成器；卡片与 ListItem 的覆盖按钮共用。
   **例外**：图片内容卡（`.card-hover`，已有合成器上浮 + 配图 1.045 缩放）不显示整卡底色——
   `.card-hover [data-cover]:hover::before { opacity: 0 }`（无 layer 区、特异性覆盖）。
   列表行没有抬升/缩放，**保留**底色反馈。
2. **卡片 hover 动画限定合成器属性**：`.card-hover` 只过渡 `transform` + `border-color`；
   抬升用 transform（vibrant 2px / forest·inkwash 0），配图缩放仍是 transform。
3. **卡片/配图在 fine pointer 下常驻合成层**：`@media (hover:hover) and (pointer:fine)` 内
   `.card-hover, .image-hover-frame__image { will-change: transform; }`——避免快速跨卡时
   反复提升/销毁层并重栅格化整卡；批量交互小类（`.hover-btn/.hover-action`）仍禁止。
4. **禁止死类**：卡片 className 不得写 `hover:shadow-raised-sm`（被 `.card-hover:hover` 的
   `!important` 覆盖）与 `transition-all`（被 `.card-hover` 过渡覆盖）——它们不生效，
   会让人误以为在承载 hover 视觉。

**验收**（worktree 8898 与主环境 8888 同 harness 交替采样，DPR2）

- GPU 进程 CPU：**0.141–0.146 → 0.101–0.109 cores（-27%）**；renderer 0.182–0.187 → 0.177–0.182（-3%）。
- hover 视觉增量像素级一致：/me/moments 单卡 hover-delta 178,601 vs 178,622 px，重叠 178,586 px
  （差异 3,294 px = 1.8%，全部为亚像素抗锯齿/合成取整）。
- 空闲 GPU 0.013–0.016 cores 不变；Chrome RSS ±4MB；滚动 GPU 0.127 → 0.090 cores（副作用为正向）。
- 契约守卫：`src/styles/__tests__/perf-contract.test.ts` 的「卡片 hover 只走合成器属性」一组。

## 22. 页面锚点岛（Page Island，桌面端）

**目标**：桌面端把页面级上下文（标题 / 身份 / 状态）与页面主行动固定在 52px 顶栏视口中部（空间不足时按可用区夹取），
正文区不再被页头标题栏占用；上下文随路由实时同步，并可向下展开控制中枢直接操作。

**当前模型：默认常驻 + 向下展开（滚动不参与岛本体）**

- 桌面端页面注册后岛**常驻显示**，与滚动位置无关；不做滚动飞行/缩放入场，也不因滚动方向隐藏。
- 桌面端标准页头（`PageHeader`）默认 `desktopVisible={false}` → `lg:hidden`：标题、副标题、
  `below` 筛选行在桌面端都不在正文里显示，全部由岛承担；移动/平板仍显示原页头，且不渲染岛。
  `/messages` 左栏是登记例外（传 `desktopVisible`，栏头在桌面端保留，岛同时提供全局上下文）。
- 点击岛右侧展开控件向下展开「控制中枢」：承载分类/筛选/页面工具/身份名片等；
  `Esc`、点击岛外空白、标题/上下文变化都会自动收起。
- 首页（无页面标题）由 `HomeDesktop` 注册；搜索页桌面端由 `search/+page.svelte` 注册（内联搜索输入框）。

**唯一形态实现**

- `components/layout/page/IslandCapsule.svelte`：外壳与交互唯一实现（尺寸 / 圆角 morph / 表面 /
  hover / focus / 进度圆环 / 展开容器 / 键盘与外部点击收起）。桌面端仅此一处形态。
- `components/layout/page/PageIsland.svelte`：页面锚点岛业务组合——`leading` 规则、标题/身份、
  默认展开面板（页面控制 / 作者名片），把 store 内容注入 `IslandCapsule`。
- `DesktopLayout.svelte` 在顶栏绝对定位渲染，**按视口居中**（不是「品牌 | 弹性中间区 | 控制枢纽」的中间区居中）：实测两侧宽度后补偿位移，空间不足时按可用区夹取（12px 边距），展开态不压左右控件；搜索岛/展开面板共用同一中心（52px 顶栏内按 34px 胶囊垂直居中）；
  `[data-desktop-dynamic-island]` 为稳定测试钩子。

**形态与几何（强制）**

| 项 | 契约 |
|---|---|
| 常驻胶囊 | 高 34px（`h-8.5`）；宽 `min-w-[260px] sm:min-w-[290px]`、`max-w-[380px]`（内容驱动：普通页 290，详情页随标题/行动区约 290–343，搜索态 400）；带 `center` 的搜索态 `min/max-w-[360px] sm:400px` |
| 展开中枢 | 宽固定 440/460px（`min-w` + `max-w` 成对表达）；头部行高 44px（`h-11`，`rounded-t-xl` + `bg-surface-subtle/25` + 底分割线）；主体与底栏高度自适应，底栏 `rounded-b-xl` |
| 圆角 morph | 常驻 `rounded-lg`(20px)——34px 高时渲染即半高胶囊；展开 `rounded-xl`(24px)。**禁止常驻态 `rounded-full`**：9999px 会被浏览器按半高钳制，展开过渡末帧才骤降到 24px，观感是「大圆角突然变小小圆角」 |
| 形变节奏 | 宽度/高度/圆角同步 220ms `duration-standard` + `--cst-ease-standard`：宽度靠 min/max-width 插值（`width:auto` 不可插值，禁止显式 `w-*` 驱动展开），高度由主体 slide 驱动，圆角只走 20→24px。`prefers-reduced-motion` 由全局规则瞬时化 |
| 表面 | 常驻 `bg-surface-primary/75 + border-border-default/45 + shadow-xs + backdrop-blur-xl`；hover / focus-within 升 `bg-surface-primary/95 + border-accent-border/50 + shadow-raised-sm` + `scale(1.01)`；展开态 `bg-surface-primary/95 + border-accent-border/40 + shadow-modal + backdrop-blur-2xl` |
| 层级 | 顶栏内 overlay（`z-50`），不参与页面布局 → 无 CLS |

**内容（`PageIsland` 组合规则）**

- `leading`：返回按钮（注册 `onBack` 才有：`showBack` 为真）/ 作者头像 22px（`author` 身份模式）/
  语义图标（`islandIcon`，22px accent 软底圆）/ 缺省 6px accent 微点。
- 标题区：默认 `title` 12px semibold 单行截断 + `meta` 11px secondary；`meta` 变化时 120ms 淡入。
- 标题组对齐契约（登记例外）：`leading` 图标 + 两行标题靠左成组、`trailing`/进度环靠右锚定（页头式左对齐），**不按岛中心居中**——岛体在顶栏的视口居中（`DesktopLayout`）与岛内标题组左对齐是两个层面的「居中」。Figma 桌面画板（管理后台-公告 `1302:10181` 内岛体 `1302:10341`：图标距岛左缘 9px、两行标题紧随其后）同为左对齐布局。
  详情页 `author` 模式下 title = 作者/实体名，meta 缺省回退「作者地点 · 时间」。
- `center`：自定义交互区（搜索页内联搜索框），出现时替代默认标题文本。
- `trailing`：页面行动区，≤2 个控件（32px 命中 + `aria-label`）。
- 进度圆环：最右侧 18px（accent 弧 + 极淡底轨，`aria-hidden` 纯展示），弧长每帧直接写
  `stroke-dashoffset`（无 CSS 过渡）；同一读数只此一处，不提供百分比/下划线等第二种表达。

**展开中枢（注册方决定内容）**

- `PageHeader`：传 `islandExpanded` 时用它；否则若页面有 `below`，自动映射为
  `below`（筛选/标签/工具行）+ `islandTrailing`（缺省 `trailing`）；面板底部控制条统一由
  `IslandCapsule` 外壳渲染，页面片段不得自带 footer（否则两层重复）。
- `PageHeader` 无 `below` 且无 `islandExpanded`：`PageIsland` 的「页面控制与导航」默认面板（meta + trailing）。
- `DetailHeader`：作者名片面板（头像 + 名称/角色徽章 + 地点·时间 + 「查看资料」主按钮）。
- 首页：信息流频道面板（`为你推荐 / 正在关注` 分段切换 + 刷新动态）。
- 搜索：搜索中枢面板（搜索类型/结果计数 + 热门话题）。
- 面板底部统一「Esc 收起 / 平滑回顶」（唯一渲染点在 `IslandCapsule`；滚动 owner `#main-content`，reduced 直接跳）。「平滑回顶」只在页面实际可滚动（`scrollHeight - clientHeight > 8`）时渲染：短页只保留 Esc，不暴露死操作；展开后再量一次以覆盖异步数据。

**岛内交互（统一契约）**

| 元素 | 交互 | 说明 |
|---|---|---|
| 整个胶囊 | hover / 键盘 focus-within → 表面「醒」起来 | 半透明玻璃转实底 + accent 细边 + 抬升 + 轻微放大；**除展开 morph 外不改宽度**，不在 hover 时位移布局。反馈统一由外壳承载 |
| 标题区 | 点击执行 `onTitleClick` | 语义由页面给：页面岛 = 回锚点/回顶，详情 = 进作者主页，首页 = 回顶；展开态下点击同时收起。**不画独立 hover 灰底**（显式 `hover:bg-transparent` 退出全局按钮兜底填充），键盘聚焦有可见 focus ring |
| 返回（leading） | 点击返回上一页/关闭 | 仅注册 `onBack` 的页面出现 |
| 行动区（trailing） | 点击执行页面主行动 | ≤2 控件、32px 命中、带 `aria-label`；展开后头部不显示行动区，行动收进面板，避免同一动作两份 |
| 展开控件 | 点击展开/收起 | 常驻态 chevron（`aria-label="展开控制面板"`），hover 只提亮图标 + 自身圆形淡底；展开态同位置换成关闭钮（`aria-label="收起控制面板"`） |
| 进度圆环 | 只读 | 不做点击/拖拽；展开时同样显示（位置不跳动） |
| 键盘 | `Tab`：leading → 标题/center → trailing → 展开控件 | 全部控件 `focus-ring`；`Esc` 收起；不抢页面焦点 |

**状态与注册（API）**

- `stores/header-island.svelte.ts` 单例：`register(token, config)` / `update(token, config)` / `release(token)`。
  同一时刻**最后注册者生效**（嵌套页头按挂载顺序，如消息页选中会话后由会话页头接管岛）；
  注册/释放都会把交接帧归零，路由切换不串台。
- `config`：`title` / `meta` / `author` / `onBack` / `backLabel` / `onAuthorClick` / `onTitleClick` /
  `icon` / `center` / `trailing` / `expanded`。
- 注册方：`PageHeader`（`island` 默认 true；`floating` 变体不注册）、`DetailHeader`（桌面）、
  `HomeDesktop`、`search/+page.svelte`；面板内嵌页头（如地图左侧面板）同样注册，内容随页面结构生效。
- 阅读进度：唯一滚动 owner `RoutedContentViewport` 的 `<main id="main-content">` 上报（passive + rAF），
  `headerIsland.setProgress(0–100)` 与注册 token 无关（首页/搜索同样消费）。

**与滚动的关系（现行）**

- 岛常驻，滚动**不**影响岛本体的显隐/位置；滚动唯一驱动的是最右阅读进度圆环。
- `PageHeader` / `DetailHeader` 仍在上报 `publishHandoff` 帧（`lib/island-handoff.ts`），供页头 band
  退场与 `data-island-*` 测试钩子使用；桌面端标准页头已隐藏，这些帧当前不改变岛本体。
  `lib/island-handoff.ts` 的飞行 action（`islandHandoff`）与 `.island-flight-*` / `.island-bloom` /
  `.island-land` / `--cst-island-content` 已不在岛渲染路径上（保留实现与单测，属待清理 backlog）。
- 移动/平板 `islandEnabled=false`，不注册、不渲染岛，页头行为不变。

**无障碍 / 测试钩子 / 性能**

- `role="group"` + `aria-label`；标题按钮、返回、展开/收起、清空等全部带可访问名；`Esc` 收起；
  键盘焦点可见；岛内文字不重复播报。
- 桌面端标准页头整条隐藏（`lg:hidden`）时，`PageHeader` 额外输出 `sr-only` h1
  （`hidden lg:block`，移动端 display:none 不重复），保证每页唯一可访问一级标题；
  `/search` 自定义岛同样补 `sr-only` h1。展开面板 footer 唯一渲染点在 `IslandCapsule`。
- 测试钩子：岛根 `data-desktop-dynamic-island`；进度圆环 `data-island-progress-ring` /
  `data-island-progress`；页面侧 `data-island-visible` / `data-island-band-hidden` / `data-island-handoff`
  （页面退场与断言用，不参与岛样式）。
- 性能：岛为顶栏 overlay，无 CLS；展开/收起是用户点击触发的一次布局动画（宽/高/圆角一致节奏）；
  进度圆环每帧只写 `stroke-dashoffset`；hover/focus 只过渡颜色/投影/轻缩放。

**按页内容映射（现状基线）**

| 页面类型 | title | meta | trailing | 展开中枢 |
|---|---|---|---|---|
| 首页 /（`HomeDesktop` 注册） | 为你推荐 / 正在关注 | 推荐语境 / 关注语境 | — | 信息流频道切换（segmented）+ 刷新动态 |
| hub/列表（/nearby/people、/nearby/groups、/nearby/moments、/me/relationships、/me/reports、/me/shares、/notify） | 页面标题 | 当前筛选/分类/tab + 计数 / 未读数（如「附近的人 · … · 20 人」） | 全部已读（/notify）/ — | 页面 `below` 筛选/标签/工具行（分类、排序、话题等）+ trailing + Esc/回顶 |
| /nearby 枢纽 | 附近 | 地点 · 5km 内 | — | 页面控制与导航（当前定位） |
| /search（自定义注册） | —（`center` 内联搜索框 + ⌘K 提示） | — | 清空搜索（有词时） | 搜索中枢（类型/结果计数 + 热门话题） |
| 详情（瞬间/群组/他人主页，`DetailHeader`） | 作者名 / 实体名 | 作者地点 · 时间；群组为分类 · 成员数 | 分享动态 / 分享资料 / 更多操作（≤2） | 作者/用户/群组卡（头像 + 名称/角色 + 地点·时间 + 查看资料/查看群组） |
| /messages（左栏 PageHeader 桌面可见的登记例外） | 消息 | 全部已读 | — | 会话操作（全部已读 / 发起新会话 / 创建群聊） |
| /map（左侧面板 PageHeader 注册） | 位置选择 | 地点 · 5km 内 | — | 位置与漫游锚点（重置默认 / 完成返回） |
| /me、/me/edit、/settings 等 | 页面标题（/me/edit 无 meta） | 计数 / 模块 | 编辑资料 / 保存（按页；/settings 等无 trailing） | 页面控制与导航（页面工具） |
| /admin 及子页 | 管理员：管理后台 / 模块名；未登录/非管理员：管理后台 | 管理员：平台管理；未登录：需要登录；校验中：权限校验中；非管理员：需要管理员权限 | 管理员子页：返回概览；未登录/非管理员：— | 管理员：管理模块 10 项两行网格（概览/统计/用户/群组/举报/标签/公告/角色权限/审计日志/系统配置）；非管理员为空面板（头部不得出现「平台管理」语境） |

**动效待做项与复测方法**见 `docs/frontend-animation-handoff.md`（含筛选/排序过渡、画廊交叉淡入、拖拽关闭等）。

## 23. 大屏 UI 等比放大（≥1920）

**问题**：2560/3440/4K 下 UI 元素尺寸不变，文字/图标/控件相对视口过小、不易读；单纯封顶内容宽度不会放大元素，不能解决可读性。

**契约**（等效浏览器 zoom，版面比例按「1920 视口」保持）：

- **根字号**：`html { font-size: clamp(1rem, calc(100vw / 120), 2rem) }`（`styles/theme/shared.css`）：1920→16px、2560→21.33px、3840→32px，上限 2×。所有 rem 尺寸（Tailwind spacing/字号/圆角、布局 token、组件 rem 化尺寸）自动等比放大；≤1920 与移动/平板仍为 16px，基线零变化。
- **字号 token 用 rem**：`--text-xxs/xs/sm/md` = 0.625/0.6875/0.75/0.875rem（10/11/12/14px @16 基准）；跨端刻度脚本按 16px 基准折算回 px 与鸿蒙 FONT.SIZE 对齐。
- **数值型内联尺寸**：lucide `size={n}` 图标由 `svg.lucide[width][height]:not([class*='size-']) { zoom: var(--cst-ui-scale) }` 统一缩放（`app.html` 首帧写入、`platform` store resize 同步）；Avatar/ActionIconButton/PinMedia/Toggle 等在组件内 rem 化。新增代码禁止裸写 px 尺寸（1px 发丝线、地图瓦片 256px 除外）。
- **JS 阈值**：滚动阈值（页头交接窗口 120→260px、`DetailHeader` 的 `scrollThreshold` 默认 48px）等乘 `platform.uiScale`（PageHeader/DetailHeader 已接）。
- **验收**：1920 与既有基准一致；2560/3840 读 `getComputedStyle(document.documentElement).fontSize` 与侧栏/顶栏/正文字号，确认比值 = 视口宽度比（±1px）、无横向溢出。


## 24. 数据量自适应（0 / 1 / 2 / 3+ / 大量）

**硬约束**：任何数据量下都要好看且和谐。骨架、卡片尺寸、间距、字号恒定，只改排列与空态；禁止孤卡贴边、卡片拉成巨卡、大片无解释空白、加载/到底控件空转。

- **统一判定**：`components/layout/AdaptiveCardGrid.svelte` + `lib/adaptive-grid.ts`（纯函数，已单测）。
  - 列数按**视口**断点（手机 2 / 平板 3 / 桌面 auto-fill 反推；fixed 模式按 base/lg/xl），轨道宽按**容器**计算；
  - `count < 可见列数` → 整行居中，轨道宽 = 密排宽（不放大/不缩小）；`count ≥ 列数` → 显式列数铺开（最后一行保持列对齐）；
  - BSP 网格传 `centerSparse={layouts.every(tier === '1x1')}`；`semantic-bsp` 在数据 ≤3 时强制 1x1，避免跨列撑破居中轨道。
- **0 条**：紧凑空态（图标 + 原因 + 动作），不占首屏；`查看全部` / 分页 / 到底在无更多时隐藏。
- **覆盖**：附近的人 / 附近群组 / 附近瞬间 / 枢纽页预览 / 个人主页瞬间 / 首页 feed 默认网格；新增网格必须复用，不得各页重写 auto-fill + 稀疏分支。
- **验收**：390/768/1440/1920/3840 × {0,1,2,3,8,20} 截图矩阵；同断点卡片宽高恒定（count 1→4→8 不变）、居中/列对齐正确、无横向溢出。

## 25. 图表尺寸（Chart）

图表不单独造 px 高度：统一由 shared.css 的语义 token 控制，随大屏根字号等比放大。
**高度与宽度都必须收敛**——只给高度会在大屏出现「细柱 + 大留白」（7 天数据在 1440/1920 曾只占组宽 21%/15%）。

| token | 值 | 用途 |
|---|---|---|
| `--cst-chart-plot-height` | `clamp(8rem, 14vw, 12.5rem)` | 柱状图数据区高度（轴标签由内容撑高，避免数据少时图形被压扁） |
| `--cst-chart-band-step` | `7rem` | 柱状图「图表带」单个数据点的宽度基准：容器宽度 = min(100%, 点数 × 该值)，少数据点（≤10）时居中收窄，30 天档自然铺满 |
| `--cst-chart-map-height` | 移动 `clamp(16rem, 60vw, 18rem)` / 平板(≥600) `clamp(18rem, 52vw, 26rem)` / 桌面(≥1024) `clamp(18rem, 36vw, 44rem)` | 区域分布地图/大画布图表高度（按端收敛长宽比：移动 ≈1.4:1、平板 ≈1.8:1、桌面 1.9–2.6:1） |

柱状图实现契约（`routes/(app)/admin/stats/+page.svelte`）：

- 柱宽上限 `max-w-8`（移动 32px）/ `sm:max-w-12`（≥600 48px）；30 天档柱宽由列宽决定（`w-full`），不设上限。
- **0 值柱不画 accent 色条**（会读成 2px 渲染瑕疵）：画 `h-0.5 bg-border-strong` 中性基线记号；全窗口为 0 时整图换「近 N 天暂无新增」紧凑文案。
- **x 轴标签抽稀**：点数 >10 时按端抽稀（移动最多 6 个、平板/桌面最多 16 个标签），未显示的标签用不可见同高占位（不改变柱位）。
- 新增图表优先复用这三个 token 或扩展语义档，不在页面内裸写 px 高度/宽度。

## 26. 设计包（Figma / Stitch 交付）

跨端设计规范的**可交付副本**在 `docs/design-kit/`：由代码 token 生成的可交互规范页 `ui-kit.html`、DTCG 格式 token（`tokens/`，可直接导入 Figma Tokens Studio）、Web 390×844 与 HarmonyOS 页面截图画廊（`pages/`）。

- 生成：`node scripts/design-kit/build-tokens.mjs` + `node scripts/design-kit/build-ui-kit.mjs`；截图重捕：`bash scripts/design-kit/capture-pages.sh`；
- **不要手工编辑** `docs/design-kit/tokens.json` 与 `ui-kit.html`——改代码 token（`frontend/src/styles/theme`、`harmonyapp/.../DesignConstants.ets`）后重新生成；
- **漂移门禁**：`node scripts/check-design-kit-tokens.mjs`（已挂 CI `Frontend (SvelteKit)` job 同名步骤）离线重生成并与已提交的 `tokens.json` / `tokens/global.json` / `tokens/themes/*.json` 逐文件比对，漂移即失败；`tokens/runtime.json` 需浏览器抓取 dev 栈、含时间戳，不纳入自动门禁，靠 `capture-tokens.mjs` 重抓并核对 `meta.commit`；
- **color-mix 支持范围**：`build-tokens.mjs` 支持 `color-mix(in srgb, A [p1%], B [p2%])`（A/B 可为 `var()` 链、字面色、嵌套 `color-mix`、`transparent`；输出 `rgba(r, g, b, a)`，a 保留 3 位）；`linear-gradient(...)` 原样保留并标 `$type: string`；dark 模式按浏览器级联叠加 light 块再叠 dark 块；范围外的值会汇总告警到 stderr，禁止静默丢失；
- 导入 Figma / Stitch 的步骤、设计约束与页面清单见 `docs/design-kit/README.md`；
- 本文件仍是设计决策的权威来源；设计包只是同一事实源的机器可读/可视化副本。

## 27. Android 端（`androidapp/`，Kotlin + Jetpack Compose）

Android 是第三端实现，**不新增 token 事实源**：颜色/字号/圆角/动效全部从 Web CSS 生成，校验进 CI；
结构/几何/交互对齐 Figma 设计稿移动端（390）并遵循本文档既有契约。

### 27.1 token 链路（唯一事实源，禁止手改生成物）

```
frontend/src/styles/theme/themes/{vibrant,forest,inkwash}.css + semantic.css + shared.css
  └─ node scripts/design-tokens/gen-android.mjs
       ├─ androidapp/app/src/main/java/com/hotspot/app/ui/theme/Tokens.kt      （Compose 常量）
       └─ androidapp/app/src/main/assets/design-tokens.json                    （生成清单/校验基准）
  └─ node frontend/scripts/check-cross-platform-android.mjs  ← 已挂 bun run check:theme 与 CI
```

- `Tokens.kt` 由 `scripts/design-tokens/gen-android.mjs` 生成，覆盖 palette 23 项、语义色 76 项、
  字号 9 档、圆角 6 档、动效 16 档（3 主题 × 明暗）。改 Web token 后必须重跑生成器并提交生成物，
  否则 `check:theme` / CI 直接红。
- **透明色换算**：CSS 透明度不写进 8 位 hex，生成器按「premultiplied-alpha 合成到不透明底」求值
  （与鸿蒙侧同一规则），避免两端「看着一样、实际通道不同」。
- 消费面：`HotSpotTheme`（Material3 ColorScheme）+ `HotSpotTheme.colors`（`HotSpotColors`
  CompositionLocal，承载 `--cst-surface-island` / 状态四色 / on-soft 文字 / 输入族 / 导航三态等
  Material 覆盖不到的语义 token）；排版 `HotSpotTypography` + `HotSpotTextStyles`；圆角 `AppShapes`；
  间距 `Spacing`/`Dimens`（4px 网格，与 Web 同一节奏）。

### 27.2 组件原语（与 Web/harmony 同构，禁止页面内硬编码风格值）

| 原语 | 规格（对齐设计规范页 `421:8`） |
|---|---|
| `SystemButton` | primary/secondary/soft/ghost/danger × SM 32 / MD 42 / LG 48，文字 12/14/14 Medium，内距 12/16/20，按下缩放 + 状态色，热区 ≥44dp。外形为全圆角胶囊（Figma 组件库 / Android `AppShapes.pill` / 鸿蒙 `RADIUS.FULL` 同此；Web `button.svelte` 保留两派 `shape` 为登记平台差异，见 §20.6）；Android 已于 C68 由 `AppShapes.compact`（16 圆角）改为 `AppShapes.pill`，`Dimens.buttonSm/Md/Lg` = 32/42/48 与 focus ring `(height ?: size.height) / 2` 由 `checkCrossPlatformControlSurfaces()` 锁定 |
| `SystemInput` | 43 高 / 圆角 16 / 字号 14 / 横向内距 12（`.padding(horizontal = Spacing.md)`；Web 默认 `px-3 py-2.5` 于 C69 对齐）/ 三态边框（默认 1dp `fieldBorder`，聚焦或错误加粗到 2dp 单层 `fieldBorderFocus` / `danger`，无柔光环），支持前置图标槽；禁用态底切 `inputBackgroundDisabled`（= `field-bg-disabled` = surface-subtle）、文字不叠 opacity（C52） |
| `SystemTextArea` | 多行输入（公告正文等）：与 `SystemInput` 同表面（fieldBg / 16 圆角 / 焦点 2dp accent / 错误 danger / disabled 弱底），内距横 12 纵 6（`Spacing.md` / `Spacing.sm2`；Web C69 对齐 `px-3 py-1.5`），最小 3 行、默认最高 215dp（超出后内部滚动） |
| `SearchInput` | 39 高 / 全圆角胶囊（搜索派唯一壳）：左搜索图标 16 + 14 字号（`bodyLarge`）+ 横向内距 14（Web `px-3.5` / Android `Spacing.md3` / 鸿蒙 `SPACING.MD3`，C69 更正旧文档 12），聚焦 2dp 单层边；表单输入仍走 `SystemInput`（横 12），两派不在页面内互换 |
| `Badge` | sm 20 / md 24 + 语义 tone（accent/online/warning/danger/neutral），数字未读用同族 accent |
| `SegmentedTabs` / `Tabs` | 轨道 34 高胶囊分段，选中块填满轨道内高（不留内距，见 §18 轨道几何），热区纵向外扩到 44 / 34 高 Tab 行，选中态底色 + 文字色切换，垂直居中 |
| `MomentCard` / `Surfaces` / `ListGroup` | 无描边软岛（`--cst-surface-island`）+ 圆角 20 + 轻投影，行 64 |
| `PageHeader` / `BottomNav` | 页头返回 42 圆钮 + 标题；底部 5 tab（首页/附近/发布+/消息/我的）为**悬浮 Dock**（三端统一规格，手机与平板同形态）：圆角矩形圆角 20（与内容卡同档）、面板高 60（Android `Dimens.bottomNavHeight` / 鸿蒙 `LAYOUT.FLOATING_DOCK_HEIGHT` / Web `h-[60px]`）、左右 14、底部 max(12, 系统手势区)、玻璃底 + 发丝边 + 抬升投影，中心「发布」为 48 圆钮（无文字，面板内垂直居中）；其余 tab 24 图标 + 12fp 标签（C124 由 11 改 12，见 §20.64）+ **选中指示条在图标与文字下方**（设计稿 底部导航 `522:2` / 主组件 `87:668`，14×3 圆角条；未选中保留同尺寸占位避免跳动）。**图标族 = 线框矢量**（Lucide 语义 home / compass / plus / message-circle / circle-user，Android 落在 `res/drawable/ic_nav_*.xml`，Web 用 `@lucide/svelte` 同族），禁止用 Material Filled 图标（`Icons.Filled.*` 实心图形与设计稿不一致） |
| 附近 4 屏（`87:4409 / 87:4192 / 87:3798 / 87:3995`） | 枢纽 = 定位胶囊 + 实时附近统计卡（人/瞬间/在线）+ 附近的人行预览（关注）+ 附近瞬间两列预览 + 附近群组两列预览，各段「查看全部」进叶子页；叶子页 = 定位/计数胶囊 + 兴趣筛选胶囊（全部/摄影/户外/旅行/音乐/美食/阅读）+ 排序（距离最近/最新）+ 两列卡片；用户卡 = 标签/距离 + 头像/昵称/副标题 + 关注两态，群卡 = 封面或首字 + 深色分类胶囊 + 状态点 + 成员/距离 + 加入两态，瞬间卡 = 日期胶囊 + 图/文 + 作者 + 互动计数。**发现类请求必须显式传 `reference_point`（client_config.defaults.default_location）**——服务端回退链在 groups/moments 上与 users 不一致（实测不传锚点 groups 为空），客户端显式传参规避 |
| 我的 3 屏（`87:3393 / 87:3300 / 87:3128`） | 个人中心 = 资料卡（头像 64 / 昵称 / @句柄 / 简介 / 所在地）+ 瞬间·粉丝·群组三指标 + 编辑资料/设置按钮 + 「我的内容」5 行（我的瞬间/我的群组/好友/关注/粉丝，右侧计数 + chevron）；关系页 = 好友/关注/粉丝/黑名单四 tab（前三者计数 + 下划线选中态）+ 搜索 + 行内「发消息」/关注两态/解除屏蔽 + 分批分页；编辑资料 = 头像卡（Photo Picker → avatar 上传 → avatar_file_id 即时更新）+ 基本信息（昵称 / 简介 150 字计数）+ 更多信息（性别单选 / 兴趣标签多选 ≤5）+ 吸底保存。**契约缺口**：`users/fetch_following/fetch_followers` 的 `user.relation` 实测为 null，端上按列表语义兜底（关注列表默认已关注，粉丝列表按 relation 判断回关） |
| 设置 / 我的举报（`87:4864 / 87:3350`） | 设置 = 标题下划说明胶囊 + 账号信息卡（头像/昵称/已登录徽章/@句柄/编辑资料）+ 外观与显示卡（应用主题三张预览卡：三色点 + 选中 accent 描边；外观模式三张卡：图标 + 单选点）+ 系统与关于卡（版本 / 我的举报 / 退出登录）；「地图与位置」区块在 Android 未渲染（原生地图 TODO，禁止提供无效开关）。我的举报 = 顶部「我的举报」+ 全部/待处理/已处理/已驳回筛选 + 举报卡片（举报对象·原因 + 描述 + 时间 + 状态徽章 + 处理结果行）；状态色：待处理 warning / 已处理 online / 已驳回 neutral |
| 他人主页（`87:5163`） | 顶部浮层 = 返回玻璃圆钮 + 右侧玻璃胶囊（分享/更多）；资料卡 = 头像 64 + 昵称 + 在线/离线徽章 + @句柄 + 简介 + 位置/标签胶囊 + 瞬间/粉丝/关注三列计数 + 关注/私信双按钮（屏蔽态禁用并提示）；「最近瞬间」= 带图瞬间两列画廊（文字瞬间不计入，空态文案固定），更多菜单 = 设置备注（仅已关注）/屏蔽与解除/举报用户 |
| 发布瞬间（无独立画板，Android 由原语组合） | 文案输入（计数 N/上限）+ 图片九宫（添加块 84dp + 缩略图右上移除）+ 氛围标签 chips（≤10，服务端可能拒绝被屏蔽标签）+ 可见范围分段（附近可见/仅自己）+ 位置卡（默认当前浏览位置，点击进入地图选点）+ 吸底全宽 CTA；上传期间 CTA loading 并在上方显示「正在上传第 x/n 张 · p%」 |
| `Avatar` / `States` / `AmbientCanvas` | 首字母占位 + 图片渐显；加载/空/错误三态；主题氛围画布 |
| `CommentThread` / `CommentInputBar` / `CommentAuthorBadge` | 瞬间详情评论区（方案 B，与 Web/harmony 同契约）：楼中楼透明回复块 + Canvas 静态导引线（1.25dp / α0.35 / 圆头，随主评论实测行高自适应）、作者微徽章 28×16 / r4 / 10sp、docked 输入条（头像 36 + 16 圆角输入槽 + 发送 40，IME 避让、回复 chip）、`reactions/set` 乐观点赞；归组/分页/笛卡尔去重逻辑在 `util/CommentThreading.kt`（纯 JVM 单测覆盖） |

要求：颜色/字号/间距/圆角/动效一律走 token；触控热区 ≥44dp；焦点可见；尊重系统
`animator_duration_scale`（减弱动态时位移/缩放归零）。

#### 27.2.1 悬浮 Dock 覆盖内容的滚动净空（显示 Dock 的页面统一）

- Dock 覆盖内容、不占布局高度：显示 Dock 的页面内容视口铺满整屏，滚动时内容可从 Dock 底下透出；
  滚到底时最后一条内容完整停在 Dock 面板上方，不得被遮挡。
- **底部净空只能加在滚动内容的末尾**：Web 用内容容器 `pb-36`；鸿蒙用 Scroll 内末尾 Spacer /
  内容 Column 的底部 padding / List 末尾占位 ListItem，取值统一走
  `SafeAreaUtils.resolveDockContentInset(safeAreaBottom)`（= `MOBILE_DOCK_CONTENT_INSET + 安全区`，
  与 Dock 触摸阻断底带同高）。
- **禁止把净空写成 `List` / `Scroll` 自身的 `padding`**：ArkUI 会把滚动内容裁剪在 padding 内，
  Dock 上方出现一条内容断带（实测 List padding-bottom 132vp 时，内容在面板上方 45vp 处被硬切、
  Dock 底下透不出内容）；排查与复现见 skill `hotspot-harmony-ui` 的 `references/layout-pitfalls.md` §8。
- Android 当前 `MainScaffold` 的 `BottomNav` 占布局高度（内容区在 Dock 上方结束），不适用本契约；
  若后续改为覆盖式 Dock，按同口径在滚动内容末尾补净空。

### 27.3 数据与调试

- API：RPC + JSON（仅 POST），路径由 `data/api/Endpoints.kt` 统一维护，成功判定 `code === 0`，
  Bearer token 持久化，`10100` 触发登录态失效。
- 调试拓扑：默认基址 `http://10.0.2.2:8888`（指向宿主 nginx 网关）；模拟器/真机联调统一
  `adb reverse tcp:8888 tcp:8888` + `-PHOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888`；debug 允许明文、
  release 仅 HTTPS。
- macOS 本机 AVD（`HotSpotPhone`，API 36 arm64）基线：端内请求 `10.0.2.2:8888` 会在 connectTimeout 后报
  「网络超时」且 nginx 无访问日志；同期 `adb shell nc 10.0.2.2 8888` 可连通——**shell 连通性不能作为
  端内可达判据**。模拟器已默认迁 Windows 原生 AVD（`win-adb`），该结论未在 Windows AVD 复核，先现测
  `~/.local/bin/win-adb -s emulator-5554 shell 'nc -z -w 3 10.0.2.2 8888; echo $?'` 或直接 reverse。
  复现：默认基址装包 → 登录页提交后看 `docker logs hotspot-nginx-1` 是否有
  `POST /public/v1/auth/signin`；改用 reverse + `127.0.0.1` 覆盖基址后请求即达。
- 验证：`cd androidapp && JAVA_HOME="<Android Studio JBR>" ANDROID_HOME="$HOME/Library/Android/sdk"
  ./gradlew --no-daemon assembleDebug testDebugUnitTest`；CI job `Android (Compose Build)` 兜底。
  发版前另跑 `./gradlew --no-daemon assembleRelease`（R8 + 资源压缩 + lintVital，产物未签名，
  `app-release-unsigned.apk`；CI 只跑 debug，release 由本地/发版流程覆盖）。
- 端上走查（Windows 原生 AVD 启动、登录、控件定位、截图与清理）：`.agents/skills/hotspot-android-device-verify/SKILL.md`。

- **C130（runtime token 快照新鲜度门禁 + 快照重抓）· 2026-12-26 08:42**：**问题**：`docs/design-kit/tokens/runtime.json` 是浏览器抓取快照（需 dev 栈 + agent-browser），按设计不纳入离线重生成门禁（`check-design-kit-tokens.mjs` 只比对 `tokens.json` / `global.json` / `themes/*.json`）→ 代价是它可长期腐化而无人察觉。实测确认：快照 `meta.commit` = **33a59ba68**（2026-12-11），main 已到 **7d59f4bec**（v1.15.89）；逐变量 diff 6 个主题模式 = **新增 42 / 残留 6（源已删仍在快照）/ 值变化 88**，其中 **inkwash-dark 47 个变量**随 accent 族整体漂移 `#DF7F6A → #E8967F`（Figma 侧早已按新值更新、只有快照没跟上）、6 模式 `--cst-bottom-nav-pad-bottom` **1.25rem → 2.125rem**；变量总数 262 → **268**。**修复**：① 抓取脚本 `scripts/design-kit/capture-tokens.mjs` 写入 `meta.sourcesHash`（token 源文件内容哈希；哈希逻辑抽到共享模块 `scripts/design-kit/token-sources-hash.mjs`，抓取与门禁**同源**计算）；② 快照重抓（6 模式 / 268 变量 / `meta.commit` 与 main 一致 / `sourcesHash` 已更新）。**门禁**：新增 `scripts/check-runtime-token-snapshot.mjs`（**纯离线**，不需浏览器），4 项判定：① 当前 token 源哈希 = 快照 `meta.sourcesHash`；② `meta.sourcesHash` 存在（旧快照即红）；③ `meta.commit` 非空；④ 主题模式数 = 6；挂入 CI `Frontend (SvelteKit)` job（紧随「设计包 token 漂移门禁」之后）。**哈希范围刻意收窄为「定义 `--cst-xxx:` 的 8 个源文件」**（layout / semantic / shadcn / shared / utilities + themes/{forest,inkwash,vibrant}）——纯引用文件（`base.css` / `index.css` / `theme-registry.css`）只把 `--cst-*` 映射到 Tailwind 类、不改变 token 值，纳入哈希会让任何注释改动都要求重抓快照，而 CI 无法做浏览器重抓。**变异体 4 条逐条实测**：token 定义文件改动 → 报「已过期」变红 / 快照缺 `sourcesHash` → 变红 / 快照主题模式数被改 → 变红 / **纯引用文件改动 → 保持绿（反向用例，证明不误伤）**；还原后 exit 0、逐文件字节级一致。**抖动检测**：连抓两次 `data` 逐值完全一致 → 快照里那些末位舍入差（如 `rgba(0,0,0,0.54)` → `0.541`）是**真实 CSS 变化**而非引擎噪声。既有离线门禁 `check-design-kit-tokens.mjs` 仍绿（8 files）。**Figma 同步结论**：**画布不改稿** —— 本批只修「快照与 token 源脱节」这一取数链路，画布变量本身已在对应 C 批次更新（新快照与画布口径一致）。
### 20.71 群公告发布入口三端收敛：标题行右侧安静档「发公告」（Web + Android + 鸿蒙，C135）

- **出发点**：群组详情「群公告」区段的发布入口三端各行其是 —— **形态**（Web 软填小按钮 / Android 主操作整行按钮 / 鸿蒙 accent 整行胶囊）、**位置**（行内 / 标题下方整行）、**文案**（「发公告」/「发布公告」/「发布新公告」）三处都发散；整行按钮还把公告列表整体下推一行、抢走区段标题的视觉重心。
- **统一口径**：
  - **位置**：发布入口 = 「群公告」**区段标题行右侧**（与标题 + 计数同一行）。
  - **文案**：三端统一 **「发公告」**。
  - **形态**：**安静档软填小按钮**（中性软填底 + 主文字色 + **无描边**）—— Web `variant="soft"` / Android `ButtonVariant.SOFT` / 鸿蒙 `variant: 'surface'`（三档同语义：surface-subtle 60% 底 + 主文字 + 0 描边）。
  - **尺寸**：**SM 档**（32 高 / 12 字号 / 横向内距 12）—— Web `size="sm"` / Android `ButtonSize.SM` / 鸿蒙 `buttonSize: 'small'`。
  - **图标**：按钮**不带前置图标** —— Android 仅 `material-icons-core`、鸿蒙仅 `lucide-static` v0.460 资产，两端都**没有 megaphone**，硬凑只会得到「Web 喇叭 + 原生铃铛」的两套图标；**空态的喇叭图标保留**（装饰件，不承担动作语义）。
  - **空态**：标题统一 **「暂无公告」**；说明两档 —— 管理者「发布第一条群公告，让成员第一时间看到最新安排。」/ 其他「群主发布公告后会出现在这里。」
- **实现**：
  - **Web**（`AnnouncementsList.svelte`）：**仅去掉按钮前置 `<Megaphone>`**，其余零改动（Web 是既有基准；空态喇叭图标保留）。
  - **Android**（`GroupDetailScreen.kt`）：`GroupSectionHeading` 新增 `actionSlot: (@Composable () -> Unit)? = null`（行内动作槽，**优先于** `actionLabel/onAction`）；公告 tab 的整行 PRIMARY 按钮改为标题行动作槽内的 SOFT/SM「发公告」；概览 tab 的「还没有群公告」占位同步改「暂无公告」。
  - **鸿蒙**（`GroupDetailPage.ets`）：标题行加 `Blank()` 把按钮推到右侧，按钮 `label: '发公告'` / `variant: 'surface'` / `buttonSize: 'small'`（surface 变体天然 0 描边 + 胶囊圆角）；删掉原标题下方的整行 accent 胶囊按钮；空态 `message` 按 `canManageAnnouncements()` 分两档。
- **形状差异（登记，不在本批范围）**：Web 按「按钮语言两派」默认 `shape="rect"`（页面动作档），原生两端 `SystemButton` 为**全胶囊**（C68 口径）—— 属 §20.7 按钮三档几何条目已登记的**平台差异**，本批不改默认 shape、不宣称四端完全同形。
- **端上实测**：
  - **鸿蒙模拟器**（Mate X7 展开 2210×2416 @3.125 = 707.2vp，**群主视角**）：「群公告」+ 计数 0 在左（`@125,1084` / `@269,1094`），「发公告」安静小按钮在**同一行右侧**（`@1935,1095..2048,1139`）；空态「暂无公告」`@1030,1492` + 管理者档说明「发布第一条群公告，让成员第一时间看到最新安排。」`@674,1595`。
  - **Android 真机**（YAL-AL50 / Android 10 / density 3，**群主视角**）：「群公告 0」`@111,1092`、「发公告」`@942,1092`（**同一 y** = 同行右侧）、空态「暂无公告」`@540,1545` + 管理者档说明 `@540,1609`。
  - **Web**（dev 栈 1280×900，**群主视角**，v1.15.93 发布后补测）：沿用仓库自带浏览器巡检的登录口径（种子账号 API 登录，非表单代输）→「发公告」按钮 `getBoundingClientRect` = **60×32px**（SM 档 32 高 + 12 字号 + 横 12 内距），按钮内 **svg 元素数 = 0**（去前置喇叭图标生效），空态「暂无公告」+ 管理者档说明同步显示；实拍图见对应 PR 附件（证据图不入库）。
  - **取证方式与限制**：发布入口**仅 owner/admin 可见** → 走查用 QA 账号（鹿鸣）在 dev 库临时建群（`POST /api/v1/groups/create`，建者即群主）取证，取证后已用 `POST /admin/api/v1/groups/dismiss` **解散临时群**（QA 已加入群数复原为 2，dev 库无残留）。复现口径：浏览器打开 dev 站点 → 登录 QA → 我的群组 → 进入自建群 → 公告 tab。
  - **顺带登记（既有问题，不在本批范围）**：鸿蒙端群主视角下，「入群申请 / 群管理」等管理入口在**三个 tab 都会渲染**（公告 tab 顶部即管理区，滚到底才见「群公告」区）；Android / Web 的管理入口不在公告 tab 内 —— 属既有 parity 差，**待另批**。
- **门禁**：新增 `frontend/scripts/check-cross-platform-group-announcement.mjs`（群公告发布入口门禁断言 **46 条**：mustInclude 25 / mustExclude 11 / assertThat 7 / 作用域提取守卫 3；分段：**Web 12** / **Android 18** / **鸿蒙 12** / **三端同值自检 4**），挂入 `bun run check:theme`；脚本**运行时自报断言总数**并反查本节登记数字（全文档唯一，漂移即 CI 红）。连带 `check-cross-platform-fixed-buttons.mjs` 的鸿蒙 `fullWidth:true` 白名单：`GroupDetailPage.ets` 11 → **10** 处、全量 38 → **37** 处（整行按钮下线）。
- **Figma 同步结论**：**画布不改稿** —— 全量画布元数据检索实测：「发公告」**0 命中**；「发布公告」7 处均为**动态流 / 管理后台**条目（`1268:104189` 在审计日志板、`1299:4221` 等同理）；群详情三档板只有「群公告」标题 + 计数 + 最新公告预览（移动 `1298:69` / `1298:70`、平板 `1301:5602`、桌面 `1303:12474`），**没有发布按钮节点** → 画布对该入口**沉默**（画板即 Web DOM 快照，Web 实现即事实基准）。本批是**实现层收敛**，不产生新的视觉决策、无新 token、无新几何 → 无需回写画布。
### 20.72 Dock 消息角标未读口径收敛：聊天未读（私聊 + 群聊），通知未读只服务铃铛（C138）

- **规则**：「消息」入口（私聊 + 群聊会话）的角标一律取**聊天未读** = 私聊未读 + 群聊未读；通知未读（`notify_total`）只服务通知铃铛 / 通知中心，**不得**进 Dock 或桌面侧栏「消息」角标。
- **三端取值**：
  - **Web**：`unread.chat`（`stores/unread.svelte.ts` 由 `system/bootstrap` 的 `unread_summary` 校准：`private_chat_unread_count + group_chat_unread_count`）；移动 Dock `MobilePortrait.svelte` 消息项 `count={unread.chat}`；桌面侧栏「消息」`badge={item.id === 'messages' ? unread.chat : 0}`；铃铛 `badge={unread.notify}`。
  - **Android**：`BottomNav` → `SystemRepository.bootstrapChatUnread()` → `system/bootstrap` 的 `unreadSummary.chatUnreadCount`（= private + group）。
  - **鸿蒙**（C138 起）：Dock（`PhoneLayout` 三处）与桌面侧栏（`DesktopLayout`）的「消息」角标取 `KEY_CHAT_UNREAD_COUNT`；铃铛（`HomePage`）仍取 `total_unread_count`（通知未读）。
- **改前缺陷**：鸿蒙角标取 `total_unread_count`（**通知**总数），同一账号下鸿蒙显示 **7**、Web / Android 显示 **1**；桌面侧栏「消息」角标同样取错（同一份 `unreadCount` 透传）。
- **鸿蒙实现**：
  - **分键存放**：新增 `KEY_CHAT_UNREAD_COUNT`（`GlobalStateManager`），聊天未读与通知未读互不覆盖；同步清理 `UnreadCount` 中**从未被任何代码读取**的死字段 `private_chat_count?` / `group_chat_count?`。
  - **服务端真相**：`ApiClient.getBootstrap()` → `POST /api/v1/system/bootstrap`（`client_type: 'app'`）→ `MessageSyncManager.syncChatUnreadCount()` 校准；触发点 = 冷启动 / 登录态切换 / 切前台（`onPageShow`）。
  - **增量**：收到 `PrivateMessageNew` / `GroupMessageNew` 时 +1（过滤自己发送的回显；正在查看的会话不计 —— 消息即时已读）。
  - **回写**：会话列表**服务端拉取成功后**按真相覆盖（对齐 Web `useChatListData → setChatUnread`）；缓存兜底路径不回写，避免旧缓存清零角标。
- **端上实测（2026-12-27，QA 账号 / dev 栈）**：服务端 `unread_summary` = `notify_total 7 / private_chat_unread_count 1 / group_chat_unread_count 0`（`notify/unread_summary.total` = 7 一致）→ 聊天未读 **1**。**鸿蒙模拟器**（Mate X7 展开 2210×2416 @3.125 = 707.2vp）：同一屏上铃铛角标 **7**、Dock「消息」角标 **1**（角标数字 Text bounds `[1366,2170][1385,2201]`）→ 同屏并存即两口径分离的直接证据。**Android 真机**（YAL-AL50 / Android 10 / density 3）：Dock「消息」角标 **1**。**Web**（dev 栈 1280 宽）：桌面侧栏「消息」角标 **1**、顶栏铃铛角标 **7**。
- **门禁**：新增 `frontend/scripts/check-cross-platform-unread-badge.mjs`（未读角标口径门禁断言 **77 条**：Web 10 / Android 10 / 鸿蒙 41 / 三端同值自检 2 / 作用域提取守卫 5 / 角标宿主白名单 9），挂入 `bun run check:theme`；脚本**运行时自报断言总数**并反查本节登记数字（全文档唯一，漂移即 CI 红）。
- **Figma 同步结论**：**画布不改稿** —— 角标**数值口径**是数据源问题，画布检索（未读 / 角标 / 徽标 / 总数 共 11 处命中）显示画布只表达徽标的形状与位置、**不表达数字语义**；本批徽标的形态 / 位置 / 配色 / 尺寸全部不变 → 无新视觉决策、无新 token、无新几何 → 无需回写画布。
### 20.73 聊天未读回写失败兜底：拉取失败保留原值，不清零（C139）

- **出发点**：C138 的回写路径（会话列表拉取成功后按未读合计覆盖聊天未读）在**拉取失败**时会误清零 —— 鸿蒙 `loadPrivateChats` / `loadGroupChats` 把失败吞成空数组，回写遂写成 0，Dock「消息」角标凭空消失；Web `useChatListData` 在拉取失败时**保留上次数值**（`chats` 只在 try 成功分支赋值），两端行为不一致。
- **修法**：两个拉取方法区分「失败」与「成功但空列表」—— 失败返回 `null`、成功空列表返回 `[]`；回写仅在**两侧均成功**时发生，任一侧失败即保留原值（与 Web 同构）。
- **端上说明**：成功路径端上可复现（进「消息」页后角标仍为 1）；失败路径依赖网络异常，端上无法稳定制造，**以门禁断言 + 代码路径保证**（见下）。
- **门禁**：`check-cross-platform-unread-badge.mjs` 新增 5 条断言（私聊失败返回 null / 群聊失败返回 null / 回写受两侧成功约束 + 2 处作用域提取守卫），断言总数 **59 → 68**（登记见 §20.72）。
- **角标几何复测（C138 构建，浅色主题）**：角标 bbox x 1350..1399（50×50px = 16vp），图标描边右缘 x=1336 → 水平净距 **14px**、角标底↔描边最近距离 **14.0px**、两者 bbox **不相交（零重叠）**。取数脚本 `.workwork/evidence/c139/dock_measure_light.py`（一次性工件，不入库）；判定阈值：角标蓝像素 `b>140 且 b−r>60 且 g<b−20`，暗色描边 `luma<110 且非蓝`，连通块 `≥60px 且 18..90px 方寸`。
- **证据口径订正**：C138 的「改前鸿蒙显示 7」是**代码 + 接口推断**（改前角标取 `total_unread_count`、服务端 `notify_total=7`），端上未复现改前截图（改前构建已不可复得）；改后端上实测为角标 **1** / 铃铛 **7**。Web **移动** Dock 截图未取到（浏览器 `viewport` 未生效，`innerWidth` 恒 1280），Web 侧端上证据为**桌面档**侧栏「消息」角标 **1** + 顶栏铃铛 **7**；移动 Dock 取数由门禁锁死（`count={unread.chat}`）。

### 20.74 群详情管理入口归属收敛：申请审批 / 邀请管理 / 封禁名单归「成员」tab，「群管理」常驻于内容之后（C140）

- **出发点（真实三端 parity 差）**：鸿蒙群详情把管理能力**铺满三个 tab** —— 「入群申请」「邀请成员」「封禁名单」在简介 / 成员 / 公告三个 tab 都会渲染；且「群管理」块排在「导航行分组」之后（= tab 内容**之前**）。三端基准：
  - **Web（基准端）**：申请审批 / 邀请管理 / 封禁名单是**成员 tab 的子 Tab**（`{ id: 'applications', label: '申请审批' }` / `{ id: 'invites', label: '邀请管理' }` / `{ id: 'banned', label: '封禁名单' }`）；「群管理」入口在 `GroupActionCard` 里，**位于 tab 切换之外、内容下方**。
  - **Android**：管理入口在**页头更多菜单**（`DropdownMenuItem text = "入群申请"`），不铺进 tab 内容。
  - **鸿蒙（改前）**：唯一把管理区铺到三个 tab 的一端。
- **决策（对齐 Web 1:1，不是「一刀切塞成员 tab」）**：
  1. **申请审批 / 邀请管理 / 封禁名单 → 归「成员」tab**：鸿蒙「入群申请」行加 `this.activeTab === 1` 守卫；「邀请成员」「封禁名单」保留在「群管理」块内、与「编辑群组信息」同处**一个 `ListItem` 的内层 `Column`**，条件 `if (this.activeTab === 1)` 写在 Column 内层 —— 三个按钮视觉连续（拆成两个 `ListItem` 会在按钮之间多出一条发丝分隔线，徒增视觉噪声）。
  2. **「群管理」入口（编辑群组信息）常驻，但位于 tab 内容之后**：整个 `ListItemGroup` 从「导航行分组」之后移到「公告分组结束」之后 —— 与 Web `GroupActionCard`（tab 外、内容下方）同序。
  3. **简介 / 公告 tab 不出现管理区行**：两 tab 只保留底部常驻的「群管理 → 编辑群组信息」，避免管理区抢占视觉重心、把正文整体下推。
- **ArkUI 实现坑（真实根因：List 懒渲染，不是条件求值）**：`List` 只创建**视口内**的子节点 —— 视口外的 `ListItem` 根本不进布局树，因此「dumpLayout 里看不到某个按钮」**不能**推断为「被裁剪」或「条件没求值」。**判据**：判「按钮是否可达」必须**先在列表内滚动一次**再取 dumpLayout + 截图。**实测（变体构建）**：把条件写在 `ListItem` 内层 `Column`（不拆 `ListItem`）后构建，成员 tab 显示「邀请成员 / 封禁名单」、公告 tab 不显示 → **内层条件会随 `activeTab` 正常重新求值**（此前「写在 Column 内不重新求值」的说法是未滚动导致的误判，已作废）。
- **端上实测（2026-12-27，鸿蒙模拟器 Mate X7 展开 2210×2416 @3.125 = 707.2vp，QA = 群主；成员 / 公告证据取自临时群 `group_e91a81a117f9bb471f119228`，简介 tab 复检取自临时群 `group_d79c19ceaa024b23aa902d49`，两群取证后均已解散，dev 库无残留）**：
  - **成员 tab（最终构建）**：顶部 = 成员 1（鹿鸣 群主）`@125,1049` + 入群申请 `@125,1382` + 群管理 `@125,1594` + 编辑群组信息 `@974,1738`；上滑后 = 入群申请 `@125,1012` + 群管理 `@125,1201` + 编辑群组信息 `@974,1345` + 邀请成员 `@1017,1513` + 封禁名单 `@1017,1682`。
  - **公告 tab（最终构建）**：顶部 = 群公告 0 `@125,1066` + 发公告 `@1935,1077` + 暂无公告空态 + 群管理 `@125,1855`；上滑后 = 群管理 `@125,1539` + **编辑群组信息 `@974,1683`**（常驻入口可达）；**全程无入群申请 / 邀请成员 / 封禁名单**。
  - **简介 tab（最终构建复检）**：顶部 = 描述 + 四宫格（群成员 / 在线 / 距你 / 公告）+ 活跃成员 + 群管理 `@125,1790`；上滑后 = 群管理 `@125,1539` + 编辑群组信息 `@974,1683`；**无入群申请 / 邀请成员 / 封禁名单**。
- **纠正两次误判（避免后人重复踩）**：① 本批中途曾把「群管理块里的邀请成员 / 封禁名单按钮在 dumpLayout 里看不到」记为「列表底部裁剪缺陷」—— **实测不是裁剪**：ArkUI `List` 懒渲染只创建视口内子节点，视口外的 `ListItem` 不进 dumpLayout，于是「`ListItemGroup` 底边 == `List` 底边」被误读成「被裁剪」；实际 `List` 可正常滚动，上滑后按钮即出现。② 由此还连带误判出「条件写在 `ListItem` 内层 `Column` 里不会随 `activeTab` 重新求值」—— **变体构建实测证伪**：条件写在 Column 内层时，成员 tab 显示、公告 tab 不显示，求值正常。最终实现即采用「三按钮同处一个 `ListItem` 内层 `Column` + 条件写内层」的形态（既满足归属口径，又不引入额外分隔线）。
- **门禁**：新增 `frontend/scripts/check-cross-platform-group-management.mjs`（群管理入口归属门禁断言 **13 条**：Web 5 / Android 1 / 鸿蒙 7），挂入 `bun run check:theme`；脚本运行时**自报断言总数**并反查本节登记数字（全文档唯一，漂移即 CI 红）。
- **Figma 同步结论**：**画布不改稿** —— 全量画布元数据（13410 行）检索：「群管理」「封禁名单」「邀请成员」「申请审批」「邀请管理」**各 0 命中**；「入群申请」6 处命中全是「我的入群申请」（个人页列表标题 ×3）与「入群申请有效时长（小时）」（群设置字段 ×2）及通知行文案，**没有一处是群详情的管理入口**。**三档画板逐节点复核**：移动 `1298:2` / 平板 `1301:5534` / 桌面 `1303:12362` 三个群详情画板的**全部文本节点**已逐条列出（分别为 31 / 34 / 52 个节点），内容只有封面标题与描述、统计四宫格、活跃成员、群公告标题 + 计数 + 置顶公告预览、底部「打开群聊 / 已加入 · 点击退出」——**没有任何管理入口节点** → 画布对「管理入口归属」**沉默**；本批是三端实现向 Web 既有基准收敛，无新视觉决策、无新 token、无新几何 → 无需回写画布（画布未落后于实现）。**未改稿的登记**：若后续要把群详情管理入口补进稿件，需先打通 Figma **写通道**（当前官方桌面 MCP 只能读：MCode 插件连接器只有 `get_figma_data` / `download_figma_images`）。
- **复现步骤（鸿蒙模拟器，QA=群主）**：登录 →「我的」→ 上滑 →「我的群组」→ 目标群 → 分别点「简介 / 成员 / 公告」并 dumpLayout + 截图；判断「按钮是否被裁剪」时在列表内**先上滑一次**（`uitest uiInput swipe 1100 1750 1100 1050 400`）再取数。
### 20.75 桌面形态通知入口对齐：顶栏铃铛 + 通知未读徽标，侧栏与页头不再重复出现通知项（C141）

- **出发点（真实 parity 差，且此前登记有误）**：C138 结尾登记「鸿蒙桌面侧栏『通知』项 `badge: 'notifications'` 未实现分支 → 侧栏通知项无角标」为待办 parity 差。**复核后该登记不成立**：Web 桌面侧栏**根本没有「通知」项**（`PERSONAL_NAV` = 消息 / 我的瞬间 / 我的群组 / 关系），通知入口在**顶栏铃铛**（`ActionIconButton badge={unread.notify}`）；侧栏只给「消息」带角标（`unread.chat`）。**鸿蒙桌面顶栏实测（本批前）**：顶栏动作 = 搜索 / 新建 / 主题 / 设置 / 头像，**没有铃铛** → 桌面形态下**通知未读（7 条）在桌面完全没有信号**；侧栏多了一个无角标的「通知」项（画布与 Web 都没有）。
- **决策（按画布 / Web canonical 收敛，不是新发明）**：桌面形态的通知入口**只有一个** —— 顶栏铃铛 + 通知未读徽标：
  1. **桌面顶栏补铃铛**：位置在「发布」与「主题」之间（对齐 Web 桌面顶栏工具簇顺序：发布 → 通知 → 主题 → 设置 → 头像；画布桌面顶栏同序）；徽标复用 `SystemBadge`（C76 canonical：20 高 / min 20 / 横 8 / 10fp Semibold 600 / 99+），右上外扩 4（对齐 Web `ActionIconButton` 的 `-right-1 -top-1` 与画布徽标）；数据源 = **通知未读总数**（`KEY_UNREAD_COUNT`，与手机端铃铛同源，与侧栏「消息」角标的**聊天未读**分键存放、互不覆盖）。
  2. **桌面侧栏去掉「通知」项**：与 Web 桌面侧栏、画布桌面侧栏逐项一致（画布桌面侧栏个人组 = 消息 + 徽标 / 我的瞬间 / 我的群组 / 关系，**无通知项**）；通知入口改由顶栏铃铛承担，点击行为不变（打开通知中心 overlay）。
  3. **清理随之失效的字段**：`AppNavItem.badge` 的 `'notifications'` 取值与 `openNotificationCenter` 标记（C141 起桌面侧栏不再有通知项）。
  4. **页面级铃铛在桌面形态隐藏（入口唯一）**：首页页头（`HomePage.buildStickyHeader`）与个人中心页头（`ProfilePage.buildSelfPageHeader`）的铃铛是**移动形态页头契约**（对齐 web 移动端首页 `PageHeader` trailing「搜索 + 通知」/ Android `PageHeader` 右上角通知入口）。桌面 chrome 已提供铃铛，页头再挂一枚会**同屏重复** —— 平板桌面形态实测改前同屏两枚铃铛 + 两个「7」徽标；且消息类桌面页（消息 / 我的瞬间 / 我的群组 / 关系）本就无页头铃铛 → 入口口径不统一。改法：两处页头铃铛统一加 `useSidebarChrome(currentBreakpoint, currentWidthVp)` 守卫（≥1024vp = 桌面 chrome 判定，与 `Index.ets` 分派 `PhoneLayout` / `DesktopLayout` 同一谓词），桌面形态不渲染；**手机 / 平板页头铃铛保留**（手机端实测徽标 7 未回归）。
  5. **桌面 chrome 避让系统状态栏**：桌面壳层顶栏此前**不带 `safeAreaTop` 内缩**，沉浸式窗口下整条顶栏落在系统状态栏带内（平板桌面形态实测：品牌字标压住系统时钟、铃铛徽标挤在状态栏图标旁）。改法：桌面画布整体 `padding({ top: this.safeAreaTop })`，顶栏 / 侧栏 / 内容一起下移（对齐 web 桌面：chrome 永远在视口顶部之下）。
- **门禁**：新增 `frontend/scripts/check-cross-platform-desktop-notification.mjs`（桌面通知入口门禁断言 **30 条**：Web 5 / 鸿蒙 23 / 手机端不回归 2），挂入 `bun run check:theme`；脚本运行时自报断言总数并反查本节登记数字（全文档唯一，漂移即 CI 红）。断言覆盖：顶栏铃铛与通知未读徽标口径、铃铛在工具簇中的位序（发布 → 铃铛 → 主题）、桌面侧栏无通知项、侧栏「消息」角标取聊天未读、**页面级铃铛的桌面守卫（守卫须出现在铃铛之前）**、**桌面画布避让系统状态栏**、手机端页头铃铛不回归。
- **Figma 同步结论（订正 C141 初稿的「画布即目标态」）**：画布**内部不一致** —— 桌面**群详情**画板 `1303:12362`（1440×900）顶栏**含**铃铛（图标框 `1303:12546` @1260,17 18×18 + 徽标 `BadgeBg` `1303:12549` @1265.5,7 23.5×20 + 数字 `1303:12550`）与「发布 → 铃铛 → 主题 → 设置 → 头像」顺序，桌面侧栏个人组只有「消息（带徽标）/ 我的瞬间 / 我的群组 / 关系」；但桌面**首页**画板 `1303:12567`（1440×900）顶栏右侧只有 `1303:12574`（搜索）/ `1303:12575`（发布）/ `1303:12576`（1250,7 126×38）三块，**没有铃铛节点**。即：**桌面首页画板落后于实现（缺铃铛），桌面群详情画板已是目标态** → 本批 = 实现向「Web 桌面顶栏 + 群详情画板」canonical 收敛，**首页画板待补稿**。**本批不改稿**：Figma **写通道不可用**（本会话 `tool_search figma` / `mcp__figma` 均 0 命中；官方桌面 MCP 只读，MCode 插件连接器只有 `get_figma_data` / `download_figma_images`）→ 待补稿项登记在 `docs/figma-change-log.md` 与 `docs/figma-design-audit.md`（桌面首页画板顶栏补「铃铛 + 未读徽标」，位序与几何对齐 `1303:12362`），打通写通道后回写。
- **端上实测（2026-12-27，平板模拟器 MatePad Pro 13 横屏 2880×1920 @320 = 1440vp 桌面形态，QA 账号 / dev 栈）**：**改后**桌面首页顶栏 = 搜索 / 发布 / **铃铛（徽标 7）** / 主题 / 设置 / 头像（铃铛按钮 `@2496,94–2568,166`，徽标数字 Text `@2556,88–2568,108`）；页面页头只剩搜索（**无第二枚铃铛**）；侧栏 = 首页 / 附近瞬间 / 附近的人 / 附近的群组 / 个人中心 / 消息（角标 1）/ 我的瞬间 / 我的群组 / 关系 / 管理后台（**无通知项**）；个人中心页页头只剩标题（**无第三枚铃铛**），顶栏铃铛常驻；顶栏品牌字标 `@88,109–234,151` 已让开系统状态栏（状态栏时钟 `@32,22–113,63`）。**手机端不回归**：Mate X7 模拟器页头铃铛 + 徽标 7 在位（按钮 `@1997,146–2135,284`，徽标 `@2103,150–2122,181`），Dock「消息」角标 1；手机**个人中心**页头铃铛保留（按钮 `@2011,165–2124,278`，标题「个人中心」`@75,189–325,252`）→ 手机 / 平板页头入口不受桌面守卫影响。**铃铛行为实测**：桌面顶栏铃铛点击 → 通知中心 overlay 正常打开（标题「通知」+ 搜索 + 分类 tab「全部 7 / 未读 / 点赞 / 关注 / 评论 / 附近 / 公告」+ 列表「鹿鸣 和你互相关注了 / 林一 关注了你 / …」，打开后未读徽标 7 → 6）。**safe-area 改动后的其余桌面页**：消息页（标题「消息」+「1 条未读」+ 会话列表 + 侧栏「消息」角标 1）、附近的群组列表（14 个群组）、群详情（黄楼夜读角：封面 + 简介/成员/公告 tab + 四宫格 + 底部「加入群组」，封面仍按画布桌面口径 1116×340 @284,64 内缩，**未**压状态栏）均正常渲染。证据归档 `.workwork/evidence/c141/`（不入库，PR 用 `gh pr create --attach` 附）。
- **环境订正（推翻旧结论「平板 / 桌面档本机不可达」）**：本地已部署 MatePad Pro 13（tablet）与 MateBook Pro（pc）实例，此前只缺系统镜像；下载 tablet 镜像 2.14GB（`HarmonyOS-7.0.0/tablet_arm`，7.0.0.107）并把实例 `config.ini` 的 `os.softwareVersion` 改为 7.0.0.107 后，`Emulator -start "MatePad Pro 13" -hdcPort 10086` 可启动（`hdcPort` 必须落在 10000–16555），横屏即 1440vp 桌面形态；MateBook Pro 的 pc 镜像仍未下载（2in1 真桌面档，未验证）。
- **未收口项（另立批次）**：① 桌面首页页头仍与桌面壳层顶栏**重复品牌字标 + 搜索**（Web 桌面首页内容区无页头、画布桌面首页画板内容区亦无页头）→ 属页面级页头去重，不在 C141「通知入口」范围，留 C142 候选；② feed 图片占位：dev 栈返回的媒体 URL 是宿主回环绝对地址（`http://127.0.0.1:8888/s3/...`，取数命令见 `docs/mobile-ui-parity-audit.md` C141 条），模拟器访问不到（`CURLcode result 7`）→ 非本批 UI 问题，媒体链路另查（**该归因来自接口返回体与 hilog，未在端上直接复现**）。③ **通知中心 overlay 的两个既有缺陷**（本批端上实测发现，**非本批引入**）：**a)** overlay 不消费系统 Back 键 —— 桌面与手机**同样复现**（平板：点铃铛开 overlay → 按 Back → 直接退回系统桌面；手机：同样退出应用；对照：推送页（附近的群组 / 群详情）按 Back 正常回退栈），因 overlay 是根布局里的 `Stack` 而非 `NavDestination`；**b)** overlay 自身页头未避让系统状态栏（「通知」标题压住系统时钟、「全部已读」压住系统状态图标）。本批**不修**（跨形态共用组件 + 需新增关闭入口与画布同步，另立批次）；桌面顶栏铃铛成为主入口后该缺陷更易被触发，需在下一批优先处理。

### 20.76 通知中心外壳：状态栏避让 + 返回键消费 + 退后台关闭（C142）

- **出发点（C141 端上实测登记的两个既有缺陷，本批处理；手机 / 桌面同样复现）**：通知中心在鸿蒙端是**覆盖在根页面上的 overlay**（根 `Stack` 的子节点），不是 `NavDestination`，由此派生三个缺陷：
  1. **返回钮被系统时钟完全遮住**：桌面 overlay 缺 `padding({ top: this.safeAreaTop })`（桌面壳层 C141 起整体避让，overlay 作为根 Stack 的兄弟节点仍从 y=0 起画），通知页头（返回钮 / 「通知」标题 / 「全部已读」）画进系统状态栏带内 —— 返回钮位置正好落在系统时钟白气泡上，**既不可见也不可点**（改前点击 (76,120) 无响应）。窄屏 `PhoneLayout` 通知中心**早已有**同款避让（其注释：「全屏通知面板避让状态栏：否则页头（标题/返回钮）画进系统时钟区域」），**桌面分支与平板宽屏分支漏了**。
  2. **overlay 不消费系统 Back 键**：系统返回键默认直接**退出应用**（桌面与手机同样复现）；对照：push 出去的页面（附近的群组 / 群详情）按 Back 正常回退栈。
  3. **overlay 退到后台后恢复仍开着**：overlay 状态只活在内存里，`onPageHide` 在 `Index.ets` 中**此前不存在**（只有 `onPageShow`）→ 应用退后台再回前台，通知中心仍是打开态，看起来像「应用没退干净」。
- **决策（只修外壳三处，不重做通知中心信息架构）**：
  1. **状态栏避让**：桌面 overlay 内层 `Column` 与 `PhoneLayout` 宽屏（≥960vp 右侧滑出面板）内层 `Column` 补 `.padding({ top: this.safeAreaTop })`（窄屏全屏模态分支已有，保持不变）。
  2. **返回键消费**：根页 `Index.ets` 新增 `onBackPress()` —— **先判路由栈**：栈内有 push 出来的页面时一律 `return false` 交回默认路由（返回键必须回退那个**看得见**的页面，而不是去关一个「看不见的 overlay」）；栈为空时，通知中心 / 性能详情打开则关闭并 `return true`（消费返回键，应用留在前台）；两者都未打开则 `return false`（根页退出应用）。
  3. **退后台关闭**：根页新增 `onPageHide()` —— 退后台时关闭通知中心与性能详情层，恢复前台不再重开。
- **画布 / 端形态差异（如实声明，不做 parity 声明）**：Web 通知板是**路由页** `/notify`（`guardNav('查看通知', ROUTES.notify)`），浏览器返回由路由栈天然消费；**画布桌面通知板是壳内页面**（`1303:17797`：侧栏 + 顶栏 + 搜索 + 分类 tab），移动通知板 `1299:3520` 同为页面；**鸿蒙是全屏 overlay** —— 「路由页 vs overlay」是**已知形态差异**（非本批引入），本批只把「返回键必须可用 / 页头不得被状态栏遮住」这一**行为**拉齐，不改鸿蒙的信息架构，也不把两端形态说成一致。
- **端上实测（2026-12-27，鸿蒙模拟器，QA 账号 / dev 栈；判定一律以截图为准 —— overlay 打开后其节点不进 `dumpLayout`，merged tree 缺「通知 / 全部已读」）**：
  - **平板 MatePad Pro 13 横屏 2880×1920 @2 = 1440vp（桌面形态）**：改后通知页头返回钮**清晰可见**（原被时钟白气泡遮住），点击返回钮 → overlay 关闭、应用留前台；**系统 Back** 同样关闭 overlay 且应用留前台（进程存活）；push「附近群组」后按 Back **正常回退栈**（未退出应用）；根页按 Back **退出应用**（回到系统桌面）；打开 overlay 后按 Home 退后台再回前台，overlay **未**重开。
  - **平板竖屏 1920×2880 @2 = 960vp（`PhoneLayout` 宽屏分支）**：右侧滑出面板的页头返回钮可见（面板背景覆盖状态栏带、页头整体下移），系统 Back 关闭面板且应用留前台。
  - **手机 Mate X7 展开 2210×2416 @3.125 = 707vp（窄屏分支）**：返回钮可见，系统 Back 关闭 overlay 且应用留前台（**不回归**）；**手机端补齐三个 Back 场景**：点瞬间文案推进详情页 → Back **正常回退栈**（回到首页）→ 根页再按 Back **退出应用**（回到系统桌面）。
  - **未验证**：2in1（MateBook Pro pc 镜像）未下载，真桌面档未测。
- **门禁**：新增 `frontend/scripts/check-cross-platform-notification-center-shell.mjs`（通知中心外壳门禁断言 **31 条**：Web 2 / 鸿蒙桌面 5 / 鸿蒙手机两分支 8 / 返回键与退后台 11 / 通知中心组件不回归 4 / 画布差异登记 1），挂入 `bun run check:theme`；脚本运行时**自报断言总数**并反查本节登记数字（全文档唯一，漂移即 CI 红）。
- **顺带收紧既有门禁（顾问复核发现）**：C141 的 `check-cross-platform-desktop-notification.mjs` 原来按**文件级**断言「桌面画布避让状态栏」，C142 在同一文件新增了第二处 `safeAreaTop` 内缩（通知中心 overlay）→ **删掉画布内缩不再会变红**（断言被 overlay 那一处顶替）。已把该断言改为**按出现顺序锚在画布那一处**（首个内缩必须落在通知中心 overlay 之前），C141 断言总数不变（仍 30 条，文档登记无需改），并由变异测试实测「删画布内缩」可红。
- **Figma 同步结论**：**画布不改稿** —— 本批修的是「overlay 外壳几何 + 系统返回键行为」，通知页头结构（36 圆返回钮 + 「通知」标题 + 「全部已读」）与全部 token 不变，只是整体下移 `safeAreaTop`；无新视觉决策、无新 token、无新几何。**画布差异（桌面通知板是壳内页面 vs 鸿蒙全屏 overlay）已在本节登记**，属既有形态差异而非本批引入。Figma **写通道**当前不可用（官方桌面 MCP 只读，连接器仅 `get_figma_data` / `download_figma_images`），本批无画布改动需回写。
### 20.77 群组详情封面「顶到屏幕最上方」：实测、实现与端上验收（C143）

- **出发点（用户诉求）**：「群组详情的图片要铺满宽度，高度顶到屏幕最上方才有沉浸感」；并明确「不要总是一刀切不让 UI 占满宽度，一切出发点是审美与用户体验」。
- **顾问定稿口径**：**移动 + 平板通栏到顶**（压在系统状态栏之下），**桌面 ≥1024 保持内容列宽的内缩圆角卡**；Web 三档若已符合则不改。
- **Web 全宽度扫描（把「到顶」从抽查扩成全覆盖）**：同一 dev 栈、真实视口逐档量封面矩形 —— **360 → [0,0,360,220] r0** / **480 → [0,0,480,220] r0** / **600 → [0,0,600,220] r0** / **768 → [0,0,768,220] r0** / **900 → [0,0,900,252] r0** / **1023 → [0,0,1023,286] r0** / **1024 → [275,64,713,287] r24** / **1280 → [283,64,957,340] r24** / **1440 → [284,64,1116,340] r24**（与画布 canonical 桌面 `1303:12412` 逐值一致）。即 **<1024 全段顶边恒为 0、通栏、直角**，≥1024 切内缩圆角卡；高度全档符合 `clamp(220, 0.28 × 窗口宽, 340)`（768 → 215 被下限夹到 220；900 → 252；1023 → 286）→ **此前只抽查 390 / 834 / 1440 三点，现已覆盖 360→1440 全宽度区间，无断点漏网**。
- **实测取证（先测后改）**：用 `agent-browser` 设**真实视口** 390×844 / 834×1136 / 1440×900 三档量 Web（`innerWidth` 与 `getBoundingClientRect` 实测；**此前 headless `--window-size=390` 被 Chrome 最小窗宽钳到 500px，截出来的是 500px 视口裁切，该取证口径已弃用**）：390 → 封面 **x0 y0 390×220 r0**；834 → **x0 y0 834×233.5 r0**；1440 → **x284 y64 1116×340 r24**。即 **Web 三档已与画布 canonical 完全一致**（浏览器无系统状态栏，视口顶即屏幕顶）→ **Web 不改**。鸿蒙端 dumpLayout 实测（改前基线）：手机（Mate X7 展开 2210×2416 @3.125 = 707vp）封面 Stack **`[0,122][2210,809]`** = 宽度已通栏，但**顶端停在系统状态栏带下沿 39vp**；平板（MatePad Pro 13 横屏 2880×1920 @2 = 1440vp）封面 **`[260,86][2620,758]`**（1180×336vp @x=130、y=43）= 内容列宽的内缩圆角卡（桌面档）。
- **本轮加固的三条（自交付代码的回归护栏）**：① 鸿蒙**桌面档不得切浅色状态栏图标**（桌面封面是内缩卡、不盖状态栏带，浅色图标会压在浅底上读不清 → `const coverAtTop = !this.isDesktopCover() && this.coverImageLoaded;`）；② 安卓**顶部导航须按档位进入沉浸态**（`immersiveTop = immersiveCover`，桌面档不补状态栏高度）；③ 安卓**封面滚出状态栏带后须切回主题图标**（`scrollState.value < coverHeightPx - statusBarPx`）。三条**逐条变异实测可红**、还原字节级一致。
- **门禁补腿（Web「封面顶边 = 0」的三条腿现已逐条锁死）**：① 页头浮层负外边距抵消页头占位（`w-full -mb-14 sm:-mb-[3.75rem] lg:mb-0`）② 封面容器 `-mx-[var(--cst-page-gutter)] lg:mx-0` 破 gutter —— 两条此前已锁；③ **内容区自身无顶部内缩** —— 本轮补上：`StandardPageLayout` 默认 `contentClassName` 带 `pt-4 lg:pt-2.5`，群详情页必须显式覆盖为 `contentClassName="pb-6 max-sm:pb-[max(12px,env(safe-area-inset-bottom,12px))]"`；此前若有人把 ③ 改回默认值，**封面会静默掉离 y=0 而没有任何断言变红**。新增 2 条断言（覆盖值必须在位 + 不得出现 `contentClassName="pt-`），**逐条变异实测可红**、还原字节级一致。
- **鸿蒙实现（已落地）**：ArkUI 的 `expandSafeArea` **无法条件应用** → 封面画框**按档位分两支**渲染，封面内容抽成 `@Builder buildHeroBody()` 供两支复用：
  - **到顶档（移动 / 平板，<1024vp）**：`.height(this.heroFrameHeight())`（= `coverHeight() + safeAreaTop`，把状态栏带算进画框高度 → **顶边上到 y=0 而底边与原来一致**，标题 / 浮层位置不动）、`.width(\`calc(100% + ${this.heroGutter() * 2}vp)\`)`（破出页面 gutter，对齐 Web `-mx-page-gutter`）、`.margin({ top: 0, left: -this.heroGutter(), right: -this.heroGutter() })`、`.expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP])`、`.borderRadius(0)`。
  - **桌面档（≥1024vp）**：`.height(this.coverHeight())` / `.width('100%')` / `.margin({ top: this.safeAreaTop, left: 0, right: 0 })` / `.borderRadius(DesignConstants.SHAPE.HERO_CARD)`，**不 expandSafeArea**（上扩会裁掉底部 39vp）。
  - **顶部浮层（返回 / 更多）**：`getHeroOverlayTopPadding()` 到顶档返回 `getHeaderTopPadding()`（= safeAreaTop + 呼吸，**完整避让状态栏**，不压系统时钟）；桌面档仍只取「状态栏下沿 + 呼吸」的增量。
- **鸿蒙踩坑（失败路径已回退，ArkUI 实测结论留档）**：
  - **页面内容原点被系统安全区自动内缩到 39vp**（**ArkUI 系统安全区自动内缩**，非手写 padding —— 已核实 `PhoneLayout.ets:295` / `:318` 的 `padding({ top: safeAreaTop })` **只作用于通知中心 overlay 面板**（C142 加的），页面内容本身无手写顶部内缩）→ **只把封面 margin top 归零到不了顶**（实测顶边仍在 122px），且可见高从 220vp 掉到 **181.1vp**（ArkUI 里 margin 会压缩 Stack 子级可用高度：220 − 39 = 181）→ **属回归，已 `git checkout` 回退**。
  - **可用配方（三条实测约束）**：① `expandSafeArea` 画框上扩但**内容原点不动**（可见高被裁 safeAreaTop）→ 画框高度必须补 `safeAreaTop` 抵消该测量交互；② `expandSafeArea` 不能条件应用 → 必须分两支画框；③ margin 会压缩子级可用高度 → 到顶档用 `margin top = 0` + 左右负 margin 破 gutter，不能靠加顶部 padding。
- **鸿蒙端上实测（模拟器，QA 账号 / dev 栈；判定一律以截图 + 像素对比为准 —— `dumpLayout` 报的是布局盒，**不含 expandSafeArea 的上扩**，故「是否到顶」必须用截图像素判定）**：
  - **手机（707vp）**：顶部带 0–121px 由页面底色 `(233,237,246)` 变为封面色 `(252,253,255)`，**5490/5490 采样点全变** → **封面顶边已到屏幕最上方**；封面**底边仍在 809px（259vp，与基线一致）**；返回 / 更多浮层完整避让状态栏（不压系统时钟）。
  - **平板（1440vp，桌面档）**：封面几何与基线**逐值一致**（`[260,86][2620,758]`），顶部带 **0/4680** 采样点变化 → **零回归**。
  - **平板竖屏 960vp（1920×2880 @2，<1024vp → 同属到顶分支）**：群详情页封面画框同样**顶到屏幕最上方**（y=0 起铺满全宽，群名 / 分类胶囊叠在封面左下）→ 此前登记为「未验证」的该档**已补测通过**。**如实登记（已由 C146 更正）**：当时该模拟器**加载不到封面图**（根因 = 模拟器缺到本机 dev 栈的端口转发，见 §20.81；已用 `hdc rport tcp:8888 tcp:8888` 修复），故当时那档截图是浅色占位底、**不是真实封面图**；到顶判定只看画框几何，不受图片可达性影响。**C146 已补该档真实封面实拍**（封面真实渲染 + 到顶 + 通栏 + 状态栏浅色图标）。
  - **未验证**：2in1（MateBook Pro pc 镜像）未下载，真桌面档未测。
- **状态栏图标色 parity（顾问复核发现 → 本批已修掉）**：到顶档封面图盖住系统状态栏带时，**深色状态栏文字压在深色封面图上读不清**（端上实测：改前手机 707vp 的时钟是黑色，压在深色照片上几乎不可见）。安卓已有 `ChromeInsets.lightStatusBarIcons`，**鸿蒙原先没有对应机制** → 本批补齐**页面级覆盖位**：`SystemSurfaceStyle.lightStatusBarIcons`（`SystemUiThemeStore` 随样式透传）→ `EntryAbility.applySystemBarStyle` 据此置 `isStatusBarLightIcon` / `statusBarContentColor`；`SystemUiController.setLightStatusBarIcons(enabled)` 提供页面级入口（进入任意页面由 `syncWithCurrentTheme()` 复位为主题默认，避免浅色图标漏到别的页面）。群详情页在**封面图真实加载成功**（`Image.onComplete`）且处于到顶档时才切浅色图标（图裂 / 无封面图仍用主题图标），**离开页面必须复位**（浅色图标压在浅底上读不清）。**端上实测（截图判定）**：手机 707vp 有封面图的群 → 状态栏时钟**白色**（压在深色封面上可读）；返回上一页 → 复位**深色**时钟；无封面图的群 → 保持**深色**时钟。**平板 960vp 竖屏档**曾观测到状态栏为主题深色图标 —— **该观测已由 C146 更正**：当时是**环境缺陷**（模拟器缺端口转发 → 封面图加载失败 → `onError` → `coverImageLoaded` 保持 false → 覆盖位按设计不生效，浅色占位底配深色图标本就正确）；修复转发后该档**封面真实渲染**，状态栏**实测为浅色（白）图标**（时钟区 max 亮度 254.7 / 656 亮像素）→ **覆盖位机制在平板档同样生效**。**机制本身未失效**：手机 707vp 同一构建下已实测白字生效。**门禁新增 6 条**，逐条变异实测可红。
- **安卓（已实现；编译级验证，端上实测未做）**：`GroupDetailScreen.kt` 接入仓内**既有**沉浸顶栏机制 `ChromeInsets.edgeToEdgeTop`（同仓 `MomentDetailScreen` 同款范式，桌面档（≥1024dp）不沉浸）；沉浸态顶部导航补状态栏高度（返回 / 更多钮避开系统时钟带）；封面图盖住状态栏带时用浅色状态栏图标，图片滚出后切回主题图标。**验证状态**：`:app:compileDebugKotlin` 与 `:app:assembleDebug` 均 **BUILD SUCCESSFUL**（40s，7 tasks executed）；**未做端上实测**（本机无安卓端 —— `win-adb` 报 `WIN_HOST: 未设置`，`ssh dsh-arch` 的 `adb devices` 为空）→ 本条只覆盖编译，不构成端上验收；CI `Android (Compose Build)` 负责编译把关。
- **门禁**：`frontend/scripts/check-cross-platform-group-cover.mjs` 断言数 **112 → 135**（新增 **C143 到顶 18 条 + Web 内容区顶部内缩 2 条**：安卓 4（沉浸顶栏置位 / 桌面档不沉浸 / 导航补状态栏高度 / 浅色状态栏图标）+ 鸿蒙 5（到顶档 `expandSafeArea` / 画框高度补 safeAreaTop / 到顶档顶部浮层完整避让状态栏 / 桌面档保留内缩圆角卡 / `buildHeroBody` 两支复用）；**作用域提取守卫 8 → 10**（新增「桌面档分支」「到顶档分支」两个作用域）。既有鸿蒙断言同步改写为**按档位分支锚定**：桌面档禁 `expandSafeArea`、桌面档保留 `safeAreaTop` 内缩、到顶档禁纯 `width('100%')` 三条由**文件级**收窄为**分支作用域级**（改到顶档不再误伤桌面档），圆角条件化与左右负 margin 两条拆为桌面 / 到顶两支各自的断言。新增断言**逐条变异实测可红**、还原字节一致；脚本运行时自报断言总数并反查本节登记数字（全文档唯一，漂移即 CI 红）。
- **画布差异登记 + Figma 同步结论**：`C128-GROUP-COVER-CANONICAL` 台账**继续陈述画布节点真实几何**（移动 @0,47 / 平板 @0,24 / 桌面 @284,64），**不改数值**（改了即失真）。「移动 / 平板档封面顶边 = 0（压在系统状态栏之下）」是**实现与画布的已知差异**（画布把移动 / 平板板封面画在状态栏带之下）→ **本批画布不改稿**：移动 / 平板板封面矩形**需上移到 y=0**（高度维持 220 / 234，顶部另加状态栏带高度的压暗以保证状态栏图标可读），平板页头组 z 序（`1301:5537 → 5538 → 5539`）须整体仍在封面 `1301:5541` 之上 —— 但 **Figma 写通道本会话不可用**（官方桌面 MCP 只读，连接器仅 `get_figma_data` / `download_figma_images`），故**登记为待补稿项**（见 `docs/figma-change-log.md` 与 `docs/figma-design-audit.md` 的 C143 条目），写通道打通后回写并记 file version。

### 20.78 底部导航栏（Dock）审美：现状取证与演进方案（待裁决，C144）

- **用户诉求**：「底部导航栏中的图标和布局就很难看，而且消息的角标都把导航栏中的图标挡住了」—— 并明确要求**顾问给方案**。
- **顾问不可用（如实登记）**：顾问对本项连续 4 次调用**均只给风险清单、未产出方案**；本轮再次调用返回 **429（Token Plan 用量上限）** → 本节方案为**自拟、未经顾问确认**。按项目纪律（涉及审美 / 视觉的 UI 改动必须先经顾问审查）→ **本批只做取证与成文规格，不实施任何 Dock 改动**，等顾问可用 + 用户裁决后再落地。
- **现状实测（先测后改）**：
  - **Web 移动档（真实视口 390×844，`agent-browser set viewport` + `getBoundingClientRect`）**：Dock 外层 `nav` = `fixed bottom-0 / inset-x-0`，实测 **x0 y750 w390 h94**（面板 60 + 底部浮空 34）；面板 **x15..375（宽 360，内容决定）**、**y750..810（高 60）**、**圆角 20px**、底色 `surface-island/95` + `blur(24px)`、1px 描边、内距 `0 6px`；5 个槽位 = 首页 x22..94.5 / 附近 x94.5..167 / **FAB 槽 x167..223（内含 48 圆钮）** / 消息 x223..295.5 / 我的 x295.5..368；图标恒 **24×24**（y756..780）、标签 12px、选中指示条 **3×14**。
  - **Web 登录 QA（未读 = 1）实测**：消息图标 **x247.25..271.25**；角标 **x273.25..289.25（16 宽 × 18 高，"1"）** → 角标左缘 = 图标右缘 **+ 2px**，与图标主体**零重叠**；角标右缘 289.25 → 距「我的」槽左缘 295.5 仅 **6.25px**。
  - **鸿蒙手机档（707vp）**：角标数字 bounds `[1366,2170][1385,2201]`，「消息」气泡图标 x≈1269..1344 → 同样**零重叠**（4× 特写见证据图）。
- **纠正前提（重要）**：**「角标挡住图标」在当前实现里不成立** —— C124（`a47d638d1`）已把三端 Dock 角标改为「图标右缘外挂、与图标主体零重叠」，并由 `check-cross-platform-dock.mjs` 逐条锁死（面板宽 360 / 槽位节度 73 / FAB 56 / 图标 24 / 角标 16 三端同值）。真实观感问题是**外挂式角标与图标脱节**（Web：紧贴图标右缘 2px；鸿蒙：图标右侧中高度的一颗独立蓝点），以及「消息」槽与相邻槽位余量只剩 6.25px。
- **「难看」的真实来源（据 Web 390 截图判断）**：① 面板离底 **34px** + 重模糊 → 读作悬浮暗色孤岛而不是底栏；② FAB 的 48 圆钮几乎占满 60 高面板、与激活态首页图标争夺视觉重心；③ 60 高里塞了图标 24 + gap 5 + 标签 12 + 指示条 3 → 纵向拥挤；④ 半透明面板叠在实景图上时图标对比度不稳定。
- **演进方案（三选一，数字已按现有 token 写死，待裁决）**：
  - **A 通栏底栏**：去掉 360 限宽与 34 浮空 → **64 高贴底通栏 + 顶角 r-2xl**；FAB 56 内嵌、**上探 14px**；角标 **14px 内挂**图标右上角 + 2px 描边。
  - **B 保留悬浮胶囊、只修比例（自拟倾向，改动面最小）**：面板高 60 → **64**、离底 34 → **20**、圆角 20 → **24（r-3xl）**、FAB 48 → **44 且上探 8px**；角标 16 → **14 内挂**图标右上角 + 2px `surface` 描边（不再外挂）。
  - **C 只调角标与图标**：角标 16 → **14 内挂 + 描边**；激活态由「缩放 / 变色」改为 **28 圆形 accent-soft 底衬**；指示条 3×14 → **4×16**。
- **跨端影响（实施前必须一起做）**：面板宽 / 槽位节度 / FAB / 图标 / 角标五个值由 `check-cross-platform-dock.mjs` 逐条锁死三端同值 → 任何几何改动必须 **Web / 鸿蒙 / Android 三端同步** + 门禁断言同步 + 画布登记（**画布写通道当前不可用** → 只能登记待补稿项）。安卓端本机无设备（远程 adb 通道未配置）→ 只能编译级验证。
- **角标位置全量审计（三端实测，替用户把「在哪个界面」缩小到一处）**：把 Web / 鸿蒙 / 安卓所有「角标 + 图标」组合逐处量过，结论如下 ——

  | 位置 | 角标几何（实测） | 与图标关系 | 是否压图标 |
  |---|---|---|---|
  | 移动 / 桌面 Dock「消息」tab（Web） | 16 宽 × 18 高，`absolute left-full top-0 ml-0.5`；消息图标 x247.25..271.25、角标 x273.25..289.25 | 图标右缘 **+2px** 外挂，角标右缘距「我的」槽左缘 295.5 仅 **6.25px** | **否**（零重叠，C124 起） |
  | 移动 Dock「消息」tab（鸿蒙 707vp） | 16vp 方角标 `[1350,2160][1400,2210]`；消息图标框 `[1269,2160][1344,2235]`（24vp） | 图标右缘 **+2vp** 外挂、**顶部对齐** | **否**（与 Web 同口径） |
  | 移动 Dock「消息」tab（安卓） | `BadgeSize.DOCK` 16dp + `offset(x = iconMd + 2dp)` + `TopStart` | 图标右缘 **+2dp** 外挂 | **否**（与 Web / 鸿蒙同口径） |
  | 桌面侧栏「消息」行（Web 1440） | 徽标 22×20，**static**（`ml-auto mr-2.5`）排在行尾独立列 [192,328] | 与图标 [35,329] 相距 157px | **否** |
  | **桌面顶栏「通知」铃铛**（Web 1440 实测） | 徽标 22×20，`absolute -right-1 -top-1`（右上外扩 4，C76 canonical）；铃铛图标 **18×18** [1260,17]、按钮 32×32 | 徽标压在图标右上角，**重叠 125 / 324 px² ≈ 39%** | **是 —— 三端唯一真重叠处** |
  | ~~移动横屏左栏「消息」~~（`RailIcon`，**死代码**） | 角标 `absolute -right-2 -top-1.5`（锚在图标右上角内侧，**与 C124 零重叠口径相悖**），但该组件**从未被任何布局导入渲染** | 若渲染则会压住图标右上角 | **否（从未渲染）** —— C145 已清除该死代码，并把「角标宿主集合」锁进门禁（§20.79） |

  - **三端「角标压住图标」的判定**：**Dock 与侧栏都不压**（C124 起角标改为图标右缘外挂 2px，零重叠，并由 `check-cross-platform-dock.mjs` 逐条锁死三端同值）；**唯一真重叠是桌面顶栏的通知铃铛** —— 且是**三端一致的既有规格**（鸿蒙 `.offset({ x: 4, y: -4 })`、安卓「右上角外扩 4」、Web `-right-1 -top-1`，C76 canonical），属**角标叠角标的行业惯例**，但 Web 实测徽标 **22×20 比铃铛图标 18×18 还大**、盖住约 39% 的字形 → **可优化项（非缺陷）**：把通知徽标降到与 Dock 同档的 **16 高小胶囊**（或让三端统一为外挂零重叠）。
  - **给用户的定位结论**：若看到的是「角标压住图标」，最可能是**桌面顶栏的通知铃铛**（而非底栏「消息」tab）——底栏那个自 C124（首发 v1.15.84，现网 v1.15.100 已含）起就是零重叠。若是顶栏铃铛，则优化方向明确（徽标降到 16 高 / 三端统一），但仍属**视觉改动**，需先过顾问。

- **未验证 / 待确认**：本节**未实施**，无端上验证结论；用户对「在哪个界面看到角标遮挡」的确认**超时未达**（问卷自动选中 = Web 移动端底栏，**非用户选择**），实施前需再次确认。

### 20.79 未读角标宿主白名单：死代码清除 + 「新增角标必须显式评审」（C145）

- **起因**：§20.78 的「角标位置全量审计」在补查 Web 侧角标宿主时发现一处**审计漏项** —— `components/layout/mobile/RailIcon.svelte` 的角标锚点是 `absolute -right-2 -top-1.5`（**锚在图标右上角内侧**，与 C124 确立的「图标右缘外挂 +2px、与图标主体零重叠」口径相悖，若渲染则会压住图标右上角）；而两份设计文档（§20.11 与 `figma-design-audit.md`）却把它列为 `UnreadBadge` 的 canonical 消费方 —— 即**代码里根本不存在的组件被文档登记为规范**。
- **关键事实**：`RailIcon` **从未被任何布局导入渲染**（`MobilePortrait` / `MobileLandscape` / `TabletLayout` 三个壳层用的都是 `NavTab`；全仓 `RailIcon` 仅出现在文档与一条注释里），即它是**死代码**，线上从未出现过它压图标的观感。C145 之前它是**审计盲区 + 文档漂移**，不是线上缺陷 —— 本节不把「已修线上问题」当结论。
- **改动**：
  - **死代码清除**：删除 `frontend/src/components/layout/mobile/RailIcon.svelte`（同时把 `check-utility-classes.mjs` 里以它举例的注释改为不指名组件，避免注释再次过期）。
  - **文档校正**：§20.11 的 canonical 消费方列表与 `figma-design-audit.md` 同步去掉 `RailIcon`（现为 ChatListItem / NavTab / SidebarNavItem / ActionIconButton / MapFilterMenu）。
  - **门禁**（`check-cross-platform-unread-badge.mjs`，断言 **68 → 77**，新增 9 条）：
    1. `RailIcon.svelte` 不得复现（死代码回归即红）；
    2. **角标宿主集合 == canonical 白名单**（代码实测 == 白名单，不多不少）：新增角标宿主必须同时进白名单与本节文档 → **「又来一个压住图标的角标」无法无人评审合入**。宿主识别匹配**任何**指向该组件的 import 写法（别名 `@/components/shared/UnreadBadge.svelte` **或**相对路径 `../../shared/UnreadBadge.svelte`）——eslint **不约束 import 别名**（无 `no-restricted-imports` 路径规则），若只认别名写法，改用相对路径的新宿主就会绕开白名单检查；
    3. 每个宿主的**已批准渲染形态**正例断言：Dock `left-full` 外挂（零重叠）/ 桌面顶栏铃铛 `-right-1 -top-1`（C76 canonical，当前唯一与图标有重叠的角标）/ 桌面侧栏行尾独立列 `ml-auto mr-2.5` / 会话行与地图筛选菜单为行内元素（无绝对定位包裹）；
    4. **文档 ↔ 代码双向对齐**：§20.11 的 canonical 消费方列表必须与代码实测集合逐项一致（门禁反查文档登记，漂移即红）。
- **为什么本批不动顾问**：本次**不改动任何已渲染界面**（删的是从未被渲染的死代码），不产生新的视觉决策；新增断言只是把**既有**口径（C124 零重叠 / C76 canonical）机器化。唯一的真实重叠项（桌面顶栏铃铛）本次**只登记不改动** —— 改它仍属视觉改动，须先过顾问（见 §20.78）。
- **验证**：9 条新断言**逐条变异实测可红**（复活 `RailIcon` / 新增一个未登记的角标宿主 / 改写顶栏铃铛锚点 / 改写桌面侧栏锚点 / 改写会话行形态 / 改写地图筛选菜单形态 / 篡改 §20.11 文档消费方列表 / §20.11 列表塞回 `RailIcon` / figma 设计审计塞回 `RailIcon`），还原后**字节级一致**（sha256 逐一比对）；**加固后补充两条变异**（新增角标宿主分别用**相对路径**与**别名** import）——实测**均变红**（旧写法只认别名写法，相对路径那一条会漏检）；`bun run check` 全绿；脚本自报 77 并反查 §20.72 登记（全文档唯一，漂移即 CI 红）。Dock 槽位锚点的零重叠断言仍由 `check-cross-platform-dock.mjs`（C124）持有，本批未改动该脚本。
- **未验证 / 边界**：本节**未做任何端上实测**（改的是死代码，不存在端上可观测面）；桌面顶栏铃铛徽标的 39% 重叠**仍然存在**，本节只把它登记为「已知唯一重叠角标」并锁住其锚点，不做视觉改动。

### 20.80 C143 安卓端端上实测补齐：沉浸封面到顶 + 通栏（1080×2400 / 420dpi / API 36）

- **补的什么缺口**：C143 交付时**安卓端只做到编译级验证**（`:app:assembleDebug` BUILD SUCCESSFUL），端上实测因「远程 adb 通道未配置」一直挂起（本项目此前记为「安卓端上实测不可行」）。本轮打通通道后补齐。
- **环境（已写入 skill，可复现）**：Windows 原生 AVD `emulator-5554`（`sdk_gphone64_x86_64` / Android 16 / API 36 / x86_64 / **1080×2400 / 420dpi → 411×914dp**，属移动档 <960dp）。通道三坑：① `win-adb` 需 `WIN_HOST`（其余 win-* 脚本有默认值，唯独它没有）；② 模拟器**无 default 路由** → Android 报 `Active default network: none`（Coil 不发图，实拍无效）；③ `adb root` 重启 adbd **清空 `adb reverse`** → 须 root 之后重设反向转发。详见 `.agents/skills/hotspot-android-device-verify/SKILL.md`。
- **实测结论（截图 + 像素取数；判定到顶一律以截图像素为准，dumpLayout 不含上扩）**：
  - **到顶**：状态栏带 y=0..66 的逐行「亮度极差」= **105~207**、均亮度 **68~95**（暗）；对照内容区 y=640/760 极差 **5.1 / 5.4**、均亮度 **233~235**（平坦亮底）→ **y=0 起就是封面图本身**，不是 App 底色 → 状态栏压在图上 = **到顶**。
  - **通栏**：x=2 像素 `(164,140,107)`（木纹）、x=1077 像素 `(57,56,52)`（机身暗部）→ 左右边缘都是图，无左右留白 = **通栏**。
  - **封面高**：底边实测 **y≈580px** → 580 ÷ 2.625（420dpi）= **221dp**，与 Web canonical `clamp(220, 0.28×宽, 340)` 的下限 **220** 一致（跨端同值）。
  - **状态栏图标色**：有封面图 → 状态栏为**白字**（压在暗图上可读）。
- **未验证 / 边界**：**滚动出封面后的状态栏图标色回切分支未能在本设备触发** —— 该群「回龙窝胶片会」的简介 / 成员 / 公告在本屏**不溢出**（无滚动），`scrollState` 恒为 0 → 该分支仍**只有代码级断言**保护（`check-cross-platform-group-cover.mjs` 的「安卓 封面滚出状态栏带后须切回主题图标」），**不构成本节的端上实测结论**。→ **已由 §20.82 补齐并更正**：安卓端该分支**端上实测通过**（A/B 对照），且该分支**只有安卓端有**（鸿蒙端结构上不可达）。
- **Figma 同步结论**：**画布不改稿** —— 本节只做**既有实现**的端上取证，未改任何视觉规格；「顶边 = 0」与画布 canonical 的差异仍按 §20.77 / C143-GROUP-COVER-CANONICAL 登记为待补稿项（画布写通道不可用）。

### 20.81 鸿蒙平板端「媒体不可达」根因定位与修复：模拟器缺端口转发（C146）

- **现象（此前记为「平板 960vp 模拟器加载不到封面图」）**：平板模拟器（`127.0.0.1:10086`）首页信息流与群组封面**只渲染首字占位 / 浅色底**，真实图片一张不出；同账号在安卓模拟器与 Web 上正常。
- **根因**：**鸿蒙模拟器没有到本机 dev 栈的端口转发**。`hdc -t <target> fport ls` = `[Empty]` → 模拟器内 `127.0.0.1:8888` 指向模拟器自身，不是宿主机的 dev 网关；而**媒体 URL 由后端按请求来源下发为回环地址** → 设备侧取不到媒体。**API 请求能通是因为走的是另一条通道 → 「接口通 ≠ 图片通」**。
- **修复（一条命令）**：`hdc -t 127.0.0.1:10086 rport tcp:8888 tcp:8888`（设备 8888 → 宿主 8888，`fport ls` 显示 `tcp:8888 tcp:8888 [Reverse]`）。注意 `fport` 与 `rport` 方向相反：`fport localnode remotenode` 是「本地监听 → 远端设备」，本机 8888 被 dev 网关占用时会报 `TCP Port listen failed at 8888`；**要「设备 → 宿主」必须用 `rport`**。修复后同一台平板首页信息流**真实图片全部渲染**。
- **与安卓端同源**：安卓侧是同一问题的另一半 —— `adb reverse tcp:8888 tcp:8888`（本轮实测有效）；**两端都不配转发都会退化成「图片全挂而 API 照通」**。
- **平板 960vp 群组详情页封面实拍（C143 平板档实拍已补齐）**：修复转发后进入群「黄楼夜读角」（附近 tab → 附近群组）→ 封面**真实图片**渲染，且
  - **到顶**：状态栏带 y=0..60 逐行「亮度极差」= **195~217**（图像纹理）→ y=0 起就是封面图本身；对照内容区 y=700 极差 **4.3**、均亮 **238.8**（平坦亮底）。
  - **通栏**：x=0 像素 `(57,62,81)`、x=1919 像素 `(61,62,80)` → 左右边缘均为图，无左右留白。
  - **状态栏图标色**：有封面图 → **浅色（白）图标**（时钟区 max 亮度 254.7 / 656 个亮像素；右侧状态区 5485 个亮像素）→ §20.77 中「平板档因封面图不可达而无法验证浅色图标」的结论**已被本轮推翻并更正**（此前是环境缺陷，不是机制失效）。
  - **未在本轮复测**：平板档**封面高度**未重新量取（底部压暗渐变使边界判定不可靠）→ 高度仍以既有 canonical 与门禁为准（`check-cross-platform-group-cover.mjs` 平板档 834×234）。
- **未验证 / 边界（如实登记）**：平板档**滚动出封面后的状态栏图标色回切分支**未触发（该群内容不溢出、无滚动）；2in1 真桌面档仍未测。→ **已由 §20.82 澄清**：鸿蒙端封面是滚动容器的**固定兄弟节点**，该分支**结构上不可达**（并非缺陷，也无需造溢出数据）。
- **Figma 同步结论**：**画布不改稿** —— 本节是环境根因与修复，无任何视觉规格变更。
### 20.82 「封面滚出状态栏带 → 状态栏图标回切」端上实测通过（安卓端），并厘清该分支的跨端可达性（C147）

- **补的什么缺口**：§20.80 / §20.81 都把「滚动出封面后的状态栏图标色回切分支未触发」登记为未验证项（群组内容不溢出 → 无滚动 → 该分支只有代码级断言保护）。本轮造出**内容溢出**的群组后，安卓端该分支**端上实测通过**；同时查明**该分支只存在于安卓端**（鸿蒙端结构上不可达，Web 端无系统状态栏）。
- **为什么此前滚不动**（两处真实卡点，均已定位）：
  1. **安卓端切页签会把页面自动滚到锚点**：`GroupDetailScreen.kt` 的 `LaunchedEffect(tabIndex) { scrollState.animateScrollTo(tabAnchorPx) }`，`tabAnchorPx = (coverHeight + GroupHeaderToTabsGap).toPx()`。切到「公告」页签后页面已在封面下方，**再往上滑只会继续向下滚**（回切方向相反）。
  2. **内容不够高就跨不过阈值**：回切判据是 `scrollState.value < coverHeightPx - statusBarPx`（封面 220dp = 577px，状态栏 63px → 阈值 **514px**）。群详情页总高必须比视口高出 ≥514px，`scrollState` 才可能越过阈值；原先 6 条公告的总高只够滚 ~444px，**差约 70px**。
- **造数（可复现，本地 dev 栈）**：往 `group_seed_1`（「回龙窝胶片会」）灌 8 条长公告（标题「溢出探针公告标题占位用于撑高内容」），公告数 2 → 10。造数过程中的三个真实卡点：
  - **`POST /public/v1/auth/signin` 必须带非空 `device_id`**：请求体写 `device_id: null` 或**省略**都返回 10000「参数错误」—— `resolveDeviceID` 对 Web 端先读请求体、**再回落到 `device_id` Cookie**，两者都空即拒（此前把 10000 误判为凭据问题，实际是缺 device_id）。
  - **站点管理员（grant_all）也不在群里**：`admin@hotspot.local` 调 `POST /api/v1/groups/admin/announcements/create` 返回 **10200 非群成员** —— 群管理端点的守卫只看**群内角色**，站点权限不越过群边界。
  - **群主账号可登**：seed 账号 `marco@hotspot.local`（口令取 `backend-go/internal/seed/specs_users.go` 的 `defaultDevAccountPassword`；marco 是 `group_seed_1` 的 owner）。会话过期后再调同接口同样 10000 → **先重登再造数**。
- **实测结论（安卓 1080×2400 / 420dpi / API 36，A/B 对照；判读一律以截图像素为准）**：

  | 状态 | 状态栏带 y=0..62 均亮 | 暗像素 | 亮像素 | 判读 |
  |---|---|---|---|---|
  | 封面压住状态栏带（滚回顶部） | **79.9** | 12560 | 643 | 背景 = 封面纹理 → 图标为**白字** |
  | 封面滚出状态栏带 | **220.5** | 300 | 15684 | 背景 = 浅色页面底 → 图标已切**深色主题图标** |
  | 滚到底再核一次 | **236.3** | 12 | 16190 | 同上，深色图标压在浅底清晰可读 |

  → `coverCoversStatusBar` 由 true 翻到 false，`ChromeInsets.lightStatusBarIcons` 随之复位 → **回切分支端上实测通过**。
- **跨端可达性澄清（口径更正）**：
  - **安卓端**：封面在 `Column(verticalScroll(scrollState))` 内 → 随内容滚走 → 回切分支**可达**（本节实测）。
  - **鸿蒙端**：封面 hero 是 `build()` 里 `Column` 的**固定首子节点**，只有下面的 `List()` 滚动 → 封面**永不离开状态栏带** → 该分支**结构上不可达**；鸿蒙的浅色图标判据只看「封面图是否真实加载成功 + 非桌面档」（`const coverAtTop = !this.isDesktopCover() && this.coverImageLoaded;`），**与滚动无关** → 与「封面不动」的布局自洽，**不是缺陷**。实拍佐证：鸿蒙手机 707vp 上用 `uitest uiInput fling` 滚动公告列表，**滚动前后状态栏带像素完全一致**（极差 234.0、均值 98.7、左右边缘同色）→ 封面未被推动。
  - **Web 端**：浏览器无系统状态栏，且页头浮层按 canonical 保持 `sticky top-0` → 无对应分支。
  - **因此**：此前登记的「三端最后一支未触发」应更正为「**该分支只有安卓端有**」；鸿蒙端若要让封面随内容滚走属于**跨端结构差异的审美决策**，须先经顾问审方案再动手，本轮不动。
- **未验证 / 边界**：安卓端只验了**移动档 411dp**；平板 / 桌面档封面为内缩圆角卡（不盖状态栏带）→ 无此分支；鸿蒙平板 960vp 同理不可达；2in1 真桌面档仍未测；安卓端「公告页签自动滚动把页签压在状态栏带下」这一处观感未做审美评审（归入 §20.78 那批待裁决）。
- **Figma 同步结论**：**画布不改稿** —— 本节只做既有实现的端上取证与口径更正，未改任何视觉规格。