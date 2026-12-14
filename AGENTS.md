# hotspot

多模块项目：HarmonyOS ArkTS 客户端 + Svelte Web 前端 + Go 主后端。

通用约束（Git 规范、Commit 格式、验证流程、工具链偏好、Docker 等）以全局 `~/AGENTS.md` 为准（各 AI 工具的全局指令文件均链接到该文件），本文件只做项目特有补充，不得放宽或违背全局约束。

## 仓库地图
- `backend-go/`：Go 主后端，模块化单体 + S2 地理索引，当前所有后端开发在此进行。
- `frontend/`：Svelte Web 主前端，SvelteKit 2 + Svelte 5 + TypeScript + Tailwind CSS，当前所有前端开发在此进行。
- `harmonyapp/`：HarmonyOS ArkTS 客户端。
- `androidapp/`：Android Kotlin + Jetpack Compose 客户端。设计 token 不手写：由 `scripts/design-tokens/gen-android.mjs` 从 Web CSS（`frontend/src/styles/theme/`）生成 `ui/theme/Tokens.kt`，`frontend/scripts/check-cross-platform-android.mjs` 在 `bun run check:theme` 与 CI 中逐值校验，漂移即失败。
- `spec/`：API 契约的唯一权威来源（只读）。
- `reception-bot/`：社区温度接待机器人（多人格拟真人账号：欢迎/关怀/收件箱回复），**定位为本地调试/联调用途，不做常驻服务**，按需手动启停；运行规程见 `.agents/skills/hotspot-reception-bot/SKILL.md`（唯一事实源）；`state/` 为运行时状态（git 已忽略，含口令归档文件，勿入库）。

## skill 索引（改对应领域前先加载对应 skill）

| skill | 管什么 |
|---|---|
| `hotspot-backend-migrations` | `backend-go/migrations/` 命名、幂等与向后兼容纪律 |
| `hotspot-frontend-style` | 前端样式自查清单与交互状态契约 |
| `hotspot-frontend-theme` | 前端主题/Token 三层架构与配色硬约束 |
| `hotspot-frontend-routing` | 前端文件路由表与组件放置规则 |
| `hotspot-frontend-layout` | 前端 Standard/Split 布局契约 |
| `hotspot-frontend-map` | 前端自研地图契约：marker 全量投影、GCJ-02 同口径、滚轮缩放与漂移实测 |
| `hotspot-frontend-prod-console` | 线上控制台报错分诊：CF beacon、Firefox preload/CSS 告警、弱网 chunk 失败 |
| `hotspot-harmony-ui` | 鸿蒙端设计 token、原语与跨端同步机制 |
| `hotspot-harmony-device-verify` | 鸿蒙端端上实测（真机优先、模拟器兜底）：设备选择、hdc + uitest 走查流程、模拟器坐标基线、走查账号与陷阱 |
| `hotspot-android-device-verify` | Android 端端上实测（真机优先、模拟器兜底）：设备选择、Windows 原生 AVD（`win-adb`）与 adb reverse 联调、平台限定的 10.0.2.2 可达判据、登录与截图走查、造数与清理 |
| `hotspot-worktree-debug` | worktree 内 compose 隔离调试、端口重映射与清理 |
| `hotspot-reception-bot` | 接待机器人运行、人格与线上接入（运行时位置见该 skill 内说明） |
| `hotspot-figma-automation` | Figma 设计稿云端自动化修改、清洗、去系统化与闭环截图同步规程（DSH 专属，位于 `.dsh/skills/`） |

## 构建 & 验证

各模块命令以子项目 `AGENTS.md` 为唯一维护处（`backend-go/AGENTS.md`、`frontend/AGENTS.md`、`harmonyapp/AGENTS.md`、`androidapp/AGENTS.md`），此处不重复列出（一律以子项目为准）。

## CI 门禁与本地验证分工

重活（全量测试、构建、打包、E2E、集成测试、镜像构建）一律交给 GitHub Actions，本地只跑秒级检查。
完整流程见全局 skill `github-ci-flow`：开发分支推送 → `gh pr create` → `gh pr checks --watch`
全绿 → `gh pr merge --rebase --delete-branch` → 本地 `git pull --ff-only` 并清理 worktree。

- 本地（提交前，秒级）：`git commit` 的 husky 钩子按改动路径跑对应门禁（`frontend/` → `bun run check`；`backend-go/` → gofmt + 受影响包 `go build`/`go vet`/`go test -short`；`harmonyapp/` → hvigor `assembleApp`，工具链缺失时告警跳过），另有 `gofmt -l backend-go`、`go vet -C backend-go ./...` 等秒级复核命令。**不跑**：`go test ./...`（全量/含 `-race`）、生产镜像构建（`docker compose --profile prod build`）；前端 `bun run test`/`bun run build` 仅在本地复现失败或截图取证需要时允许、**不作为合并门禁**，全量以 CI 为准；本地 dev 容器（`docker-compose.dev.yml`）仅在交互式调试时按需构建/启动。
- CI 覆盖（`.github/workflows/ci.yml`，`push: main` + `pull_request: main`；job 列表与数量以该文件 `jobs:` 段为准，不在此写死）：
  - `证据图不得入库（no-evidence-images）`：禁止一次性证据图（如 `pr-evidence/`）提交进仓库，PR 截图用 `gh --attach`。
  - `Go Backend (Unit Tests)`：go build、gofmt、go vet、govulncheck、staticcheck、gosec、迁移序号校验、`go test` + 覆盖率门禁。
  - `Go Backend (Postgres Integration)`：真实 Postgres 迁移与 schema/索引校验、迁移幂等、真实库 repository 集成测试、模块覆盖率 ≥90%、SeaweedFS、后端 + nginx 网关 HTTP E2E。
  - `Frontend (SvelteKit)`：`bun install`、svelte-check、vitest、`bun build`。
  - `Infra (Compose & Nginx Config)`：`docker compose config`（base / dev / prod）、Prometheus 配置校验、`nginx -t`（base / dev / prod-tls）。
  - `Contract Prefix Guard`：禁止 legacy 管理节点前缀回归（现行前缀为 `/admin/api/v1`，见 `spec/api_spec_base.md`）。
  - `Secret scan (gitleaks)`：全量历史密钥扫描。
  - `Android (Compose Build)`：Android SDK 37 + JDK 21 环境跑 `./gradlew --no-daemon assembleDebug testDebugUnitTest`，并先跑 `node frontend/scripts/check-cross-platform-android.mjs` 校验 Android 设计 token 与 Web CSS 逐值一致。
  - `Docker Build + Runtime Smoke (Prod Images)`：生产后端/前端镜像构建 + 生产后端镜像运行时冒烟。
- Android 端 `androidapp/` 的构建与 token 校验由 CI `Android (Compose Build)` 覆盖；本地改 UI/token 后可选跑（需本机 SDK）：`cd androidapp && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ANDROID_HOME="$HOME/Library/Android/sdk" ./gradlew --no-daemon assembleDebug`。

CI 覆盖不到、必须本地/端上验证的：鸿蒙端 `harmonyapp/` 的构建与类型检查（hvigor `assembleApp`，依赖本机 DevEco 工具链与签名材料，CI 无对应 job，见 `harmonyapp/AGENTS.md`）；端上走查（见 skill `hotspot-android-device-verify`、`hotspot-harmony-device-verify`）——**先枚举已连接设备，优先用符合条件的真机，无合格真机才用模拟器**，选中设备后在 PR 证据与走查记录里写明型号 + 系统版本 + serial/target；前端浏览器巡检与质量门禁（`bun run browser:qa` / `audit:ui` 等依赖 dev 环境与 agent-browser，CI 无浏览器，见 `frontend/AGENTS.md`）。
- 发版/发布门禁：日常验证以 CI 为准；打 tag 前只需确认 `origin/main` 最近一次 CI 全绿（含 `Docker Build + Runtime Smoke`），镜像构建与容器内集成由 CI 在 PR/main 上覆盖，本地不再构建生产镜像、不再核对本地镜像指纹。详见下节「版本号与发布」。

### PR 描述：排查记录与证据（固定结构）

每个 PR 的描述要让 reviewer **不打开代码仓库就能核对「问题 → 改动 → 证据」**，固定包含四段：

1. **背景 / 问题**：现象 → 根因；实现过程中发现的问题、关键 `log` / 命令输出贴 fenced 代码块（不要只给结论）；
   设计对齐类 PR 标注设计稿节点号（如 `87:3617`）。
2. **改动**：按模块列点，标注关键文件。
3. **证据（截图）**：端上 / 浏览器走查截图与设计稿对照贴进 PR body，用 `gh` 的 `--attach` 上传：
   大小上限以 GitHub 附件为准（图片 10MB / 视频 100MB / 单次 50 个），压到 540 宽只为加快加载；
   body 里照常写本地路径 `![改前](./before.png)`，建 PR 时 `gh pr create --body-file body.md --attach 'before.png#改前' --attach 'after.png#改后'`，
   gh 会把本地路径替换成附件地址。**证据图不提交进仓库，`.github/pr-evidence/` 不再使用**。
   ⚠️ **正文里的路径必须与 `--attach` 传的路径逐字一致**（同相对形式或同绝对路径）：gh 按**字符串精确匹配**
   替换，不一致就会原样留在正文里 → GitHub 上显示破图（实测：正文写 `./x.png`、
   `--attach` 传 `/tmp/.../x.png` → 证据图会全部裂开）。建 PR 后用
   `gh pr view <n> --json body --jq .body | grep -cE '\]\(\./'` 自检：应为 0。
4. **验证**：CI 结论（job 数 / 是否全绿）+ 本地构建/单测结论 + 端上走查要点。

纯文档/注释类 PR 可省略截图，但「背景/问题」与「验证」两段不可省。

## 版本号与发布

版本号以 git tag 为源（流程见 `git-workflow`「版本号以 tag 为源」），版本串注入全部产物（后端 health/启动日志、前端 `/version.json` 与设置页徽标、镜像 OCI label），用于线上排障精确回溯。发布为产物分发：tag 触发 CI（`.github/workflows/release.yml`，内置门禁：tag 形态 `vX.Y.Z`、必须落在 `origin/main`、该提交 CI 全绿）构建镜像并附 `.sha256` 挂 GitHub Release，本地 `./scripts/deploy-production.sh vX.Y.Z` 下载分发到服务器 `docker load`——服务器不接触源码、不构建；回滚用 `./scripts/rollback-production.sh`（复用同一链路）。鸿蒙端版本约定见 `harmonyapp/AGENTS.md`。完整流程（含热修复）见 `docs/release-runbook.md`。

### 发布门禁（硬性）：main CI 全绿再打 tag

禁止在 `origin/main` 的 CI 未全绿时打 tag 发布。打 tag 前按顺序确认：

1. 本次改动已通过 PR 门禁：PR 上 CI 全绿（含 `Docker Build + Runtime Smoke (Prod Images)` 与 `Go Backend (Postgres Integration)`）——生产镜像构建、运行时冒烟、真实库集成与 HTTP E2E 均由 CI 在开发分支/PR 上覆盖，本地不构建生产镜像。
2. `origin/main` 最近一次 CI 全绿（`gh run list --branch main --limit 1 --json conclusion` 应为 `success`；Release 工作流也会在 tag 后强制断言该提交 CI 全绿）。
3. 鸿蒙端人工确认（CI 不覆盖 harmonyapp）：其构建/类型检查仅存在于开发者本机 DevEco 链路（pre-commit 调 hvigor `assembleApp`，工具链缺失时告警跳过），CI 无对应 job 兜底——tag 前必须人工确认涉及 `harmonyapp/` 的改动已在本地通过 hvigor 构建（见 `harmonyapp/AGENTS.md`）。

全部通过后才打 tag → 等 CI「Release」成功：Release 工作流构建前后端生产镜像（注入 `GIT_VERSION`/`GIT_COMMIT`/`GIT_BUILD_TIME` 指纹）、冒烟核对 OCI 指纹后打包挂到 GitHub Release，auto-deploy job 下载镜像包到服务器 `docker load` + compose 起服务；需要手动分发时执行 `./scripts/deploy-production.sh vX.Y.Z`（同一条链路，脚本会复核 tag 位置、发布包校验和、镜像 OCI 指纹与线上三级版本）。

**热修复遵循同一门禁**：本项目 tag 必须落在 `origin/main` 上，热修同样要回合主干后打 patch tag，不存在绕过主干的旁路发布；线上先止血用 `./scripts/rollback-production.sh --previous`。流程见 `docs/release-runbook.md`。

例外：纯文档/注释改动（`*.md`、代码注释）不影响镜像产物，无额外本地验证要求，仍以 CI 全绿为准。

## UI 审计基线

**Figma 设计稿同步（硬性）**：任何 UI/交互/视觉 token 改动都必须让 Figma 设计稿与代码保持一致——实现比稿件更好或稿件缺失/有误时，先用 Figma Local Bridge 更新对应画板/变量并记录 `docs/figma-change-log.md` 后合并；稿件正确时严格按稿实现。PR 的「验证」段必须写明本次 Figma 同步结论（改了哪些节点/变量，或为何无需改稿），不允许只改代码不交代设计稿状态。设计稿是产品最新视觉事实来源，不允许长期落后于实现。

前端与鸿蒙的 UI 质量项（视口填充、留白对称、对比度、动效、触控热区、焦点可见、空态）与逐页
走查结论见 `docs/frontend-ui-audit.md`；Android 端主题矩阵与长列表搜索走查结论见 `docs/android-ui-audit.md`。**已确认达标项不必重复审计**；新增页面按下表方法复测对应项。

## 调试入口

不要直接启动前端 dev server 直连浏览器。前端是纯 UI，必须配合后端服务。

**Docker 执行端**：默认 daemon 在 WSL（`win-docker` / `DOCKER_HOST=ssh://dsh-arch`），本机 OrbStack 仅 fallback（手动开启，用完退出）。接远程 dev 栈时 Mac 的 `8888/8025/5432/8081/8333/6379` 由 `win-hotspot-tunnel` 转发，没有该隧道就没有 `http://localhost:8888`；在本机起占用 8888 的栈前先 `win-hotspot-tunnel stop`。带 bind mount 的 compose 必须在 WSL 内执行（`offload sync` 后 `ssh dsh-arch`），详见 `docker-workflow` skill。

**每轮开工先确认 8888 通到哪套栈**（`~/.agents/bin/win-status` 只读体检，或 `curl -s localhost:8888/healthz` + 核对容器挂载）：本机栈与隧道都占 8888，两者同时在跑时探针命中的未必是正主栈——`/healthz` 通过只说明 8888 有服务应答，不证明命中的是正主栈，须用 `win-status` 核对容器挂载判断归属。正主栈 = 远程 WSL 的 `/home/liyou/work/hotspot`（源码以 `git pull --ff-only` 同步，compose 在远端执行）；本机 OrbStack 起栈前先 `win-hotspot-tunnel stop`，用完退出。

| 项目 | 调试方式 | 入口 |
|------|----------|------|
| 前端 | docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d | http://localhost:8888（nginx 网关） |
| Go 后端 | 同上（Docker 内 hot-reload 由 air 负责） | 同上，/api 经 nginx 反代 |

详见各子项目 `AGENTS.md`：`frontend/AGENTS.md`、`backend-go/AGENTS.md`。

### 开发种子数据（dev 环境）

前端**不内置任何 API mock**：dev 下 API / WebSocket / S3 全部直连真实后端。首次启动（或数据被改乱后）
执行种子命令注入一套可复现的测试数据（Postgres + SeaweedFS 双写，幂等，重复执行不产生重复数据）：

```bash
./scripts/seed-dev.sh           # 缺失则写入；已有 seed 数据则跳过（保留开发中产生的互动）
./scripts/seed-dev.sh --reset   # 按固定前缀清空 seed 数据后重建（含 S3 对象）
./scripts/seed-dev.sh --dry-run # 只打印写入计划
```

> **媒体对象与 DB 行是双写的**：seed 每次执行都会把 `devdata/seed/media/` 的素材按固定 key
> PUT 进对象存储（幂等，同 key 覆盖），DB 行则按 `ON CONFLICT DO NOTHING` 保留开发中产生的互动。
> 因此「DB 行在、页面图片全 404」= **对象存储侧的对象丢了**（换卷 / 重建容器），重跑
> `./scripts/seed-dev.sh` 即可补齐对象，**不必用 `--reset`**（那会清掉开发中产生的互动）。
> 根治口径：对象存储必须挂具名卷（`seaweedfs_data`），CI 由
> `scripts/check-compose-persistence.sh` 持续校验（详见 `docs/frontend-ui-audit.md` Round 18）。

| 账号 | login_id | 口令（`.env` 可覆盖） | 角色 |
|------|----------|------------------------|------|
| 鹿鸣 | `qa@hotspot.local` | `SEED_QA_PASSWORD`（默认 `Qa12345678`） | 普通用户，QA 巡检主账号 |
| 巡检员 | `admin@hotspot.local` | `SEED_ADMIN_PASSWORD`（默认 `Admin12345678`） | 管理员（grant_all），同时是完整普通用户 |

口令仅本地开发使用，生产部署不得沿用；数据规格与实现见 `backend-go/internal/seed/`，媒体素材与
配套设施说明见 `devdata/seed/`（`README.md`），运行细节见 `backend-go/AGENTS.md`「开发种子数据」。

## worktree 调试与清理

worktree 内调试同样通过 Docker Compose，与主工作树自动隔离（以下按**本机 OrbStack** 执行；默认 Docker 在 WSL 时 bind mount 不成立，见 `docker-workflow`「远程 Docker」）。
**完整操作细则见 skill hotspot-worktree-debug**（compose 隔离与端口、目录名同名冲突时的
显式项目名与端口重映射、合并后重启主容器、清理顺序）。要点速记：

- 不要指定 -p：compose 项目名默认取当前目录名（主工作树 hotspot，worktree 该目录名），自动隔离；显式 -p hotspot 会接管主实例。
- worktree 目录名恰为 hotspot（目录名取分支名末段，如分支 `feat/hotspot` 落在 `.agents/worktrees/feat/hotspot`）时项目名冲突，必须显式 -p 加端口重映射，否则会接管主实例容器。
- 合并后若主环境容器在运行，必须主动重启受影响容器，确保最新代码生效。

> 细节、命令与排查见 skill；本处只保留必须记住的约束。

## 项目特有约束
- 契约权威：`spec/` 是 API 契约的唯一权威来源；修改接口、字段、错误码前先对齐 `spec/`。
- 跨端边界：距离与位置计算统一由后端完成，前端和客户端只展示结果。
- **int64 跨端序列化统一为字符串**：JS（Svelte）与 ArkTS 的 number 是 IEEE754 double，无法无损表示 Go int64（安全整数上限 2^53）。凡 spec 定义 string、后端为 int64 的字段（如 WS `server_seq`），后端 JSON tag 必须加 `,string` 下发字符串；前端/harmonyapp 类型保持 string 仅透传/去重、不做数值运算。禁止以「后端实际下发数字」为由把客户端类型改成 number——正确修法是后端序列化为字符串。
- Docker Compose 统一管理：运行时服务（postgres、redis、seaweedfs、backend、frontend、nginx）统一通过 `docker compose` 编排启动/停止；不得混用宿主机进程与容器，也不允许单独启动某个运行时服务绕过 compose。本地验证分工见「CI 门禁与本地验证分工」：秒级静态检查（`bun run check`、`gofmt`/`go vet` 等）可在宿主机执行，全量测试、构建与镜像构建交 CI。
- **改动生效闭环**：代码改动合并到主分支后，若主环境 Docker 容器在运行，必须主动重启相关容器，确保最新效果立即可见（命令与健康检查见 skill `hotspot-worktree-debug`）。
- **环境类结论必须可复现，否则视为未验证假设**：在 skill / 文档 / 对话里写下「本机不可验证」「必须真机」「环境限制」「某页面白屏」这类结论时，必须同时给出**验证方式（命令/取数口径）+ 复现步骤**；沿用既有环境结论前，**先证伪一次**。
  - 典型失真：把问题归为「推入式页面白屏、必须真机」可能掩盖真 bug（ArkUI 裸 `{ }` 块 → `layoutWeight` 失效 → 内容区全空），须在端上截图确认。
  - 推论：判定「页面是否正常」一律以**截图**为准；`dumpLayout` 的节点数只能证明"有无渲染"，页头正常而内容区全空时它同样有文本，会被误判为正常页。
- **开发必须独占 Worktree（红线）**：任何需要产生提交的改动（含代码、配置、文档、测试等，无例外）必须在 `.agents/worktrees/<分支名>` 独占目录中进行，严禁直接在主仓库切分支或在主工作树上修改/提交。
- **Figma 设计稿组织与图层纪律**：
  - **组件与分组（Frame）内聚**：强关联视觉元素（如品牌 Logo 图标、胶囊背景、品牌名、展开指示器）必须统一打包封装在语义 Frame 容器（如 `品牌标志 / BrandLogo`）内，禁止作为画布顶层松散子节点散落，确保局部相对坐标稳定、避免不同分辨率或自适应下的踏空重叠。
  - **Z 轴图层层级（Z-Order）防遮挡**：浮动操作条（顶部导航栏、返回胶囊、右上角更多/分享）在图层树中必须排在大图/全出血卡片之后（索引大于背景媒体），严禁浮动操作被实景大图遮挡。
  - **吸底元素安全视距与规范画板**：移动端标准为 390x891，平板端为 834x1136，桌面端为 1440x900；列表与滚动区域底部必须保留至少 16~32px 呼吸留白，严禁内容被吸底 Dock 或评论输入栏截断。
  - **更新通道双轨制与版本历史限制**：画布节点修改、对齐排版与截图闭环统一走 Figma MCP（`use_figma`，通道分工与兜底见 skill `hotspot-figma-automation` §1，该技能仅 DSH 加载、位于 `.dsh/skills/`）；因云端沙盒环境不支持 `saveVersionHistoryAsync`（抛出 `not yet supported`），命名版本里程碑打标走桌面 Local Bridge 插件（`node scripts/design-kit/figma-bridge.mjs save-version`）或桌面客户端手动保存（`Cmd+Opt+S`）。
- 范围外的问题记到 `.workwork/` 或如实告知用户，不擅自扩大改动面。

