# UI 精致化体系级精修方案（2026-12-10 起）

> 目标：让全站 UI 从「干净可用」走向**精致、细腻、有设计感、艺术感、高级感**。
> 路线：**体系级精修**（token/原语层），一次改动全站与三端受益，可被门禁量化保护；
> 范围：**Web 先行，Android 由 token 生成器自动跟随，鸿蒙随后镜像常量**。
> 设计稿同步：token 源是 CSS，设计稿由 `scripts/design-kit/*` 流水线**从代码生成** ——
> 本地可完成抓取与插件打包，最后「在 Figma 桌面端刷新画板」一步需桌面端在跑。

## 一、现状诊断（证据优先）

| 维度 | 现状 | 证据 |
|---|---|---|
| 材质层级 | 几乎只有两级底色（page / island），`--cst-surface-panel` 与 `--cst-surface-raised` **都等于 primary** | `styles/theme/semantic.css:117-118` |
| 描边 | 卡片主要靠 1px `ring-border-strong` 区分 | `MediaCard.svelte` 根 class |
| 影像 | **全站内容图零统一调色**（无任何 filter 处理），异质照片各自为政 | `grep -rn 'filter:' frontend/src` 仅命中地图反色/启动页光晕 |
| 压图文字 | 各处自行组合（scrim 档位不同、无统一文字投影/描边），且 **axe 无法合成图片+遮罩** → 长期无覆盖 | `docs/frontend-ui-audit.md` Round 19「媒体压字层豁免 0 节点」 |
| 字体 | 字号 9 档已对齐三端；标题字距靠 `tracking-title` 单一档 | `design-system.md` §4 |
| 动效 | 时长 6 档 + 曲线齐全，但 hover/press 的位移与抬升无统一「抬升感」 | `design-system.md` §10 |

已达标、不动的部分：色板与语义层（113/91 变量、跨端逐值校验）、圆角 5 档、阴影 3 档 + inset + glow、
氛围画布（ambient 12 色）、Spotlight 空态、页头玻璃、焦点环、触控 44、a11y/触控/键盘门禁。

## 二、四个杠杆（按杠杆收益排序，每项一个 PR）

### L1 · 影像统一调色（Photo Grade）—— 最高杠杆

目标：让任意来源的照片读起来像**同一套作品集**，而不是「贴了几张图」。

- 新增语义 token：
  - `--cst-media-grade-filter`：轻微降饱和 + 提对比 + 压亮度（电影感基底）
  - `--cst-media-grade-tint`：极低透明度主题色叠加（把照片拉进主题色温）
- 落地方式：新增 `.media-grade` 工具类（只作用在 `<img>` 上，**不作用在容器** ——
  容器加 filter 会创建包含块并影响其上的文字/遮罩层）。
- 覆盖面：**内容大图**（MediaCard / 用户画廊 / 群组封面 / 瞬间画廊）；
  小尺寸（头像、右栏 46px 缩略图、本地预览）不参与 —— 收益低且有 GPU 成本。
- 遮罩层顺带带主题色温：底部 scrim 的色值与主题 ink/ambient 耦合（当前是纯黑系），
  让「压图区」与主题同色系，而不是黑灰。
- 验收：`perf-baseline` 前后对比（FCP/LCP/传输字节）+ 三主题 × 明暗截图目视 + 压图对比度矩阵复测。

### L2 · 材质三档（Material Scale）—— 厚度感

目标：卡片/面板/浮层有**可读的三层关系**，而不是「一块底 + 一根描边」。

- L1 画布（page）→ L2 卡片（island/panel）→ L3 浮层与强调块（raised）：
  - 底色：panel = primary 上浮一档（暗色提亮 2~3%、亮色压深 1~2%），raised 再一档；
  - 描边：随层级递进（`--cst-surface-border-*` 三档），并加**顶边 1px 内高光**（暗色主题的高光、亮色主题的暗边），
    这是「有厚度」最关键的一笔，成本几乎为零；
  - 投影：raised 用 `shadow-raised-lg`，panel 用 `shadow-raised-md`，并保留原 1px 描边。
- 风险：改 `--cst-surface-panel/raised` 会影响若干页面 → 必须过 a11y 对比度矩阵与三主题截图。

### L3 · 压图文字系统（Overlay Type System）—— 可读性即高级感 ✅ 已完成（Round 20 / PR #685）

> Round 23 扩面：门禁从「三处结构选择器」改为承载元素 `data-overlay-text` 显式策展 + REQUIRED 覆盖校验，并修掉探针两处错误结论（顶部渐变方向反转、半透明文字被静默跳过）；扩面后查实首页整卡作者行在明亮照片上最低 2.54:1，已改为贴合内容实底（详见 `docs/frontend-ui-audit.md` Round 23）。

目标：所有「图上叠字」用**同一套策略**，并把它变成**可测量、可门禁**的契约。

- 统一策略：底部/顶部 scrim（既有 token）+ 文字微投影（`drop-shadow-sm`）+ 大字号标题额外加 1px 暗描边；
- 新增门禁脚本 `frontend/scripts/browser-overlay-contrast.sh`：
  在真实照片上实测压图文字对比度（canvas 采样 + scrim 渐变合成），
  阈值：普通文字 ≥4.5:1、大字号（≥24px 或 ≥18.66px 粗体）≥3:1，低于阈值即 exit 1 ——
  补上 axe 无法覆盖的盲区（Round 19 实测：首页大卡 min 10.05~12.32 ✅；群组封面标题移动端 4.32 ⚠️ 需提一档）。

### L4 · 字阶与动效曲线精修 —— 手感 ✅ 已完成（Round 21 / PR #686）

- 光学字距：大标题负字距档（现有 `tracking-title` 一档不够，按 20/24/30px 分档）；
- 数字：指标位一律 `tabular-nums`（已有，需补齐剩余位点）；
- 动效：卡片 hover 统一「微抬升」（-1px + 投影升一档）、press 统一回弹曲线，曲线走既有 token 不写裸值；
- reduced-motion 下全部瞬时（既有契约）。

## 三、执行顺序与验收

| 轮次 | 主题 | 关键验收 |
|---|---|---|
| PR-1 | L1 影像调色 | 三主题 × 明暗截图、压图对比度矩阵复测、perf 基线无回退 |
| PR-2 | L2 材质三档 | a11y 39/39、触控 39 页、三主题截图目视 |
| PR-3 | L3 压图文字系统 + 门禁脚本 | 新门禁脚本可复现（注入低对比即 fail）、群组封面标题提到阈值内 |
| PR-4 | L4 字阶与动效 | 键盘/焦点/reduced 门禁不回归、动效基线 |

每轮：worktree → PR（四段式正文 + 同条件前后截图）→ CI 9/9 → 合并 → 远程正主栈复检。

## 四、Figma 同步路径

设计稿由代码生成，token 改动的同步链路是：

```
改 CSS token → node scripts/design-kit/capture-tokens.mjs      # 抓 6 主题模式运行时色
              → node scripts/design-kit/capture-screens.mjs      # 抓页面盒模型/文字/图片/阴影
              → node scripts/design-kit/build-design-spec.mjs   # 生成设计规格（.workwork，不入库）
              → node scripts/design-kit/build-figma-plugin.mjs  # 打包 Figma 插件
              → 通过当前官方 Figma MCP 执行生成脚本，或运行生成的设计规范插件 → docs/figma-change-log.md 记录
```

前四步在本地可完成；最后一步使用当前会话的官方 Figma MCP（`use_figma` + `save_file_version`）。脚本超过 MCP 单次长度上限时按页面或区块拆分，不恢复兼容桥。

## 五、跨端节奏

- **Web**：本轮实施对象；
- **Android**：色值 token 由 `scripts/design-kit/gen-android.mjs` 从 CSS 自动生成 → 跟跑即可；
  滤镜类（影像调色）在 Android 侧需 `RenderEffect/ColorMatrix` 实现，登记为后续项；
- **鸿蒙**：调色/材质常量在 `DesignConstants`/`ThemeShadowRegistry` 手动镜像；
  本机缺 `.p12` 签名材料，只能走到 `PackageHap`，真机像素验收另立（受阻塞）。
