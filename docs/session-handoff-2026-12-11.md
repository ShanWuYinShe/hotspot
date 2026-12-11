# 会话交接文档（2026-12-11）

> 面向「换一台机器 / 换一个会话继续」的接手人。读完这一篇即可接上。
> 主线：把 UI 从「干净可用」推向**精致、细腻、有设计感、艺术感、高级感**（体系级精修四杠杆），
> 并把这套精修**变成可测量、可门禁、可复现**的工程资产。

## 一、一句话现状

四根杠杆（L1 影像调色 / L2 材质三档 / L3 压图文字系统 / L4 字阶与动效）已全部合并；
本轮续推又合并了三个 PR：**#687**（压图实底柔化）、**#691**（设计包 token 漂移修复 + 门禁）、
**#693**（压图文字门禁扩面 + 首页整卡作者行实底修复）。
远程正主栈 7 容器 healthy、后端已按 Go 1.26.12 重建、三个浏览器门禁待本轮复跑结果（见 §五）。

- **无在途 PR**（本文档即由 PR #688 合入，合并后不应再有红灯 PR）；
- **唯一等人操作**：Figma 桌面端运行插件**刷新画板**（Variables 已于 2026-12-11 用远程 MCP 同步到位，133 变量 / 0 漂移；链路见 §七）。

## 二、环境事实（最容易踩的一节）

### 2.1 Docker 只能跑远程 Windows/WSL，本机 OrbStack 禁用

- **正主 dev 栈 = 远程 WSL**：`ssh dsh-wsl` → `/home/liyou/work/hotspot`，7 容器 healthy。
- 本机 OrbStack **已停用**（`win-status` → `local_orbstack=stopped`）；**不要用本机 docker**。
- Mac 侧 `8888/8025/5432/8081/8333/6379` 由 `win-hotspot-tunnel`（launchd）转发到远程栈；
  浏览器仍打 `http://localhost:8888`，但**背后是远程栈**。
- 远程跑 compose 必须在远端执行（bind mount）：
  `ssh dsh-wsl 'cd /home/liyou/work/hotspot && docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d'`。
- 远程仓库同步：`ssh dsh-wsl 'cd /home/liyou/work/hotspot && git pull --ff-only origin main'`（不是 worktree，直接 pull）。

### 2.2 Go 工具链升级后必须重建后端镜像（本轮实测踩到）

main 把 `go.mod` 提到 **1.26.12** 后，只做 `git pull` + `docker compose up -d` **后端会一直 502**：
容器里仍是旧工具链（`go: go.mod requires go >= 1.26.12 (running go 1.26.11; GOTOOLCHAIN=local)`），
air 构建失败。正确处置：

```bash
ssh dsh-wsl 'cd /home/liyou/work/hotspot && docker compose -f docker-compose.yml -f docker-compose.dev.yml build backend && docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --force-recreate backend'
# 验证：curl -s -o /dev/null -w '%{http_code}' http://localhost:8888/healthz   → 200
```

### 2.3 浏览器自动化（agent-browser）

- 统一走 `agent-browser`（`~/.agents/bin/agent-browser` 或 `$HOME/.local/bin/agent-browser`），会话名按任务隔离，用完 `ab close`（禁止 `close --all`）。
- **必须加代理绕过参数**（系统代理会把 localhost 也代理掉 → ERR_CONNECTION_CLOSED）：
  `export AGENT_BROWSER_ARGS="--disable-blink-features=AutomationControlled --proxy-bypass-list=localhost;127.0.0.1"`。
- **脚本里不要调 `ensure_login`**（内部等 `networkidle`，页面有 WebSocket 会永久挂住）；
  门禁脚本的 `ensure_login` 是项目自研实现，可用。
- 复杂探针写成独立 `.js` 后 `ab eval --stdin < file`（内联 JS 引号转义极易踩坑）。
- 沙盒内浏览器起不来时按 `browser-automation-safety` skill 处置，不要绕过 wrapper。

## 三、已合并的 PR（全部 CI 9/9）

| PR | 主题 | 关键结论 |
|---|---|---|
| #677 | 图片加载失败不再裸露破图图标 | `FallbackImage` 原语；根因是 **Tailwind 同属性工具类按样式表顺序决胜**（`opacity-100` 恒压 `opacity-0`） |
| #678 | 对象存储挂具名卷 + CI 持久卷校验 | compose 的 seaweedfs 从未挂载已声明的 `seaweedfs_data` → 容器重建即丢媒体 |
| #679 | 部署侧旧卷→具名卷迁移脚本 | 切卷前必须迁移，否则线上媒体全部失联 |
| #681 | 线上巡检补「数据卷持久化断言」 | 容器在跑但数据在匿名卷 = 数据随时会没 |
| #682 | L1 影像统一调色 | 三主题 × 明暗一档 `--cst-media-grade-filter`；`.media-grade` 只作用在 `<img>` |
| #683 | L2 材质三档 | `--cst-surface-panel/raised` 独立成档 + 顶边内高光 |
| #685 | L3 压图文字系统 + 可测量门禁 | 新增 `bun run audit:overlay`；修掉移动端小卡标题 1.22:1 |
| #686 | L4 字阶光学分档 + 交互幅度收敛 | `tracking-display`；hover/press 收敛为两族 token |
| #687 | 压图实底柔化 | 实底 alpha 0.95/0.96→0.86、渐隐 28→44px；亮色主题不再读成纯黑字幕条 |
| #691 | 设计包 token 漂移修复 + 门禁 | `build-tokens.mjs` 支持 `color-mix`/`var()` fallback/渐变；六套产物 semantic **47~61 → 98**；新增离线漂移门禁挂 CI |
| #693 | 压图门禁扩面 + 作者行实底 | 门禁修 5 处正确性问题；实测点 **134 → 218** 处、0 违规；首页作者行 **2.54:1 → 9.27:1** |

配套文档：`docs/ui-elevation-plan.md`（四杠杆总方案）、`docs/frontend-ui-audit.md`（Round 17~23 巡检结论）、
`docs/design-system.md` §26（设计包 token 生成与漂移门禁）。

## 四、体系级精修四杠杆的当前形态

| 杠杆 | 落地内容 | 状态 |
|---|---|---|
| L1 影像调色 | 三主题×明暗 `--cst-media-grade-filter`；vibrant 暖调 / forest 冷偏 / inkwash 近单色 | ✅ #682 |
| L2 材质三档 | `--cst-surface-panel/raised` + `--cst-surface-panel-highlight`（顶边内高光）+ `.surface-panel-sheen` | ✅ #683 |
| L3 压图文字系统 |「压图文字永远落在实底上」：footer 贴合实底 + **顶部作者行同构实底**；`data-overlay-text` 显式策展 + `--required` 覆盖校验 | ✅ #685 / #687 / #693（Round 23） |
| L4 字阶与动效 | `tracking-display`；`--cst-hover/press-scale-{action,control}`；`--cst-hover-lift` 三主题统一 1px | ✅ #686 |

## 五、门禁现状

### 5.1 静态门禁（可在宿主机跑）

```bash
cd /Users/liyou/work/hotspot/frontend
bun run check        # svelte-check + 主题一致性/跨端色值/类名/刻度/氛围/遮罩/水印/Android token/UI 一致性
bun run test         # vitest（CI 全量）
cd .. && node scripts/check-design-kit-tokens.mjs   # 设计包 token 漂移门禁（离线，已挂 CI）
```

### 5.2 浏览器门禁（依赖 dev 栈，CI 无浏览器）

```bash
cd /Users/liyou/work/hotspot/frontend
bun run audit:overlay   # 压图文字对比度：10 类策展面 / 218 处实测 / 0 违规（PASS）
bun run audit:a11y      # axe：39/39 页 PASS
bun run audit:touch     # 触控热区：39 页 PASS
bun run audit:keyboard  # 列表键盘导航
bun run audit:permission# 权限态（QA + admin 双账号）
bun run audit:ui        # 聚合入口（qa + a11y + touch + keyboard + permission）
```

> 2026-12-11 合并 #691 / #693 后在远程正主栈复跑：`audit:overlay` 218 处 0 违规、
> `audit:a11y` 39/39 页 PASS（serious/critical 0）、`audit:touch` 39 页 PASS（969 元素）、
> `audit:keyboard` 15 项 PASS、`audit:permission` 11 项 PASS。

> `audit:overlay` 本轮（#693）做了四处加固，接手时别退回旧实现：
> ① 渐变按 CSS 角度投影取 t（旧实现会把顶部 to-bottom 反向映射）；
> ② 文字 `opacity` 参与字形色合成（旧实现静默跳过 `.opacity-emphasis`）；
> ③ `--required` 断言每类策展面都真的被测到（旧实现单页零命中=通过）；
> ④ `lib/overlay-lazy-warmup.js` 用真实滚动容器预热（`window.scrollTo` 对只读 body 无效），
>    并把浏览锚点固定到种子城市 —— 否则折叠区图片永不加载、群组卡/轮播结构性不可测。

## 六、本会话踩过的坑（省得再踩一遍）

1. **gh 附件路径必须逐字一致**：PR 正文写 `./x.png` 而 `--attach` 传 `/tmp/.../x.png` → 不替换 → 破图。
   建 PR 后自检：`gh pr view <n> --json body --jq .body | grep -cE '\]\(\./'` 应为 0；再 `pr-evidence post --pr <n>`。
2. **门禁必须区分「没测到」与「没有违规」**：探针无输出/报错一律 FAIL；**target 维度**也要断言（#693）。
3. **浏览器探针的性能**：同一张图只画一次（按图缓存）、每候选 ≤120 采样点、只看自身承载文字的元素。
4. **Tailwind 同属性工具类不能同挂**（`opacity-100` 恒胜 `opacity-0`）：不透明度一律由状态派生。
5. **固定高度遮罩承托可变高度内容必踩坑**：底部 1.22:1（Round 20）、顶部 2.54:1（Round 23）都是同一结构性问题；
   正解是「贴合内容的实底 + 末段渐隐」。
6. **`color-mix` 会被生成器静默丢弃**：`build-tokens.mjs` 旧实现只解整值 `var()`，200+ 派生 token 不在设计包里；
   改 token 后必须跑生成器并提交产物（漂移门禁会拦）。
7. **`window.scrollTo` 不等于页面滚动**：hotspot 的路由滚动 owner 是内容列元素，懒加载预热要操作真正的滚动容器。
8. **附近页的「位置」来自 localStorage**（`hotspot_last_location`）：门禁/截图脚本要固定锚点，否则结果不可复现。
9. **Go 工具链升级后必须重建后端镜像**（见 2.2），只 pull 不重建 = 后端 502。

## 七、待办（按优先级）

### 7.1 合并本文档（PR #688）

rebase 到最新 main → CI 全绿 → `gh pr merge 688 --rebase --delete-branch`。
（原 CI 红是因为旧基线 govulncheck 的标准库漏洞，main 已用 Go 1.26.12 修掉。）

### 7.2 需要人操作：Figma 画板刷新

设计稿**由代码生成**（`scripts/design-kit/*`）。token 源已在 #691 收敛（六套产物 semantic 98、runtime.json 262 变量）；
**Figma Variables 已于 2026-12-11 同步**（远程 Figma MCP `use_figma`：新增 6 / 更新 43，集合 127 → 133，回读复核缺失 0 / 漂移 0，见 `docs/figma-change-log.md`）。
**只剩画板重建需要桌面端**：

```bash
node scripts/design-kit/capture-tokens.mjs        # 抓 6 主题模式 token 运行时值
node scripts/design-kit/capture-screens.mjs        # 抓页面盒模型/文字/图片/阴影（耗时长）
node scripts/design-kit/build-design-spec.mjs      # 生成设计规格（.workwork，不入库）
node scripts/design-kit/build-figma-plugin.mjs     # 打包 Figma 插件
# 然后：Figma 桌面端运行「Figma Local Bridge / 设计规范」插件刷新画板
# 最后：docs/figma-change-log.md 记录本次同步
```

### 7.3 可选的后续方向

- **详情页「玻璃胶囊压图」模型**：移动端浮动标头是 85~90% 玻璃底 + 深色字，axe 与 overlay 门禁都覆盖不到；
  要测需要「半透明面板 + 背后照片」的合成模型（现有探针只处理压图白字）。
- **页面级艺术指导**：四杠杆已给全站打好底，可挑首页 / 群组页 / 个人主页做单页艺术指导（注意别风格漂移）。
- **移动端信息流孤卡满宽 → 2 列重排**（移动 2 列轨道仅 171px，孤卡缩到该宽会读成残缺）——**待产品取舍**。
- **鸿蒙真机像素验收**：本机缺 `.p12` 签名材料，只能走到 `PackageHap`，真机验收受阻。
- **Android/鸿蒙侧的影像调色**：Web 已实现滤镜调色，Android 需 `RenderEffect/ColorMatrix`、鸿蒙需镜像常量。

## 八、关键文件索引

| 文件 | 作用 |
|---|---|
| `docs/ui-elevation-plan.md` | 四杠杆总方案（现状诊断 + 每项验收 + Figma 链路 + 跨端节奏） |
| `docs/frontend-ui-audit.md` | Round 17~23 巡检结论（破图、卷持久化、压图对比度、跨主题复核、门禁扩面） |
| `docs/backup-restore.md` | 媒体卷备份/恢复 + 陈旧 master 元数据排障口径 |
| `docs/release-runbook.md` | 部署流程（含对象存储卷迁移步骤） |
| `docs/figma-change-log.md` | 设计稿变更记录（含「设计包 token 源重生成」「作者行实底待同步」） |
| `frontend/src/components/data-display/MediaCard.svelte` | 全站图片卡原语（贴合式 footer 实底；不再有 `topScrim`） |
| `frontend/src/components/home/HomeFeedItem.svelte` | 首页整卡（顶部作者行自带贴合实底） |
| `frontend/src/styles/theme/themes/*.css` | 三主题 × 明暗的全部视觉 token |
| `frontend/scripts/browser-overlay-contrast.sh` | 压图文字对比度门禁（`bun run audit:overlay`） |
| `frontend/scripts/lib/overlay-contrast-scan.js` | 门禁浏览器侧探针（渐变角度/半透明文字/data 策展） |
| `frontend/scripts/lib/overlay-lazy-warmup.js` | 懒加载预热（真实滚动容器 + 图片收敛） |
| `frontend/scripts/lib/overlay-contrast-summary.mjs` | 汇总 + `--required` 覆盖校验 |
| `scripts/design-kit/build-tokens.mjs` | 设计包 token 生成器（color-mix / var fallback / 渐变） |
| `scripts/check-design-kit-tokens.mjs` | 设计包 token 漂移门禁（CI Frontend job 调用） |
| `scripts/check-compose-persistence.sh` | compose 持久卷两条不变量校验（CI Infra job 调用） |
| `scripts/migrate-seaweedfs-volume.sh` | 对象存储旧卷→具名卷一次性迁移（服务器侧执行） |

## 九、接手前的最小检查

```bash
cd /Users/liyou/work/hotspot && git pull --ff-only && git log --oneline -3
~/.agents/bin/win-status | grep -E 'local_orbstack|remote hotspot'   # 本机 Docker 应为 stopped
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8888/healthz   # 期望 200（远程栈）
gh pr list --state open                                                 # 期望只有本文档 PR
cd frontend && bun run check                                            # 期望 0 error
```

## 十、本轮（2026-12-11 午后~傍晚）续推记录

- 合并 #687；新开并合并 #691（设计包 token）、#693（压图门禁 + 作者行实底）；
- 修远程正主栈后端构建失败（Go 1.26.12 镜像未重建）；
- 门禁侧新增/修复：`data-overlay-text` 策展、`--required` 覆盖校验、渐变角度、半透明文字合成、
  懒加载预热、固定浏览锚点；实测点 134 → 218，0 违规；
- 结论与逐面数据见 `docs/frontend-ui-audit.md` Round 23。
