# HotSpot 前端（SvelteKit / Svelte 5 / TypeScript）

本文件是前端专属约束。根 `AGENTS.md` 中的通用原则（Git 规范、Commit 格式、Docker 等）仍然适用。

## 功能边界

Svelte Web 主前端。认证/注册/发现与搜索/信息流/生活瞬间与评论/群组/聊天/附近/用户页面/个人中心/地图/管理后台。用户管理、支付与交易不在范围。

API 契约见 `spec/api_spec_*.md`（`spec/` 目录只读权威）。

## 技术栈

- 框架：SvelteKit 2 + Svelte 5（runes）+ `adapter-static` SPA 模式
  （`ssr=false` + `fallback: 'index.html'`，nginx `try_files` 回退；全部页面客户端渲染。
  本项目不需要 SSR，禁止引入服务端渲染相关代码、依赖或 `hooks.server.ts`/`+server.ts`）
- 样式：Tailwind CSS v4 + CSS Token 三层架构（`hover-*` CSS 类承载交互反馈）
- UI 组件：bits-ui 生态组件（`components/ui/` 封装层：dialog、dropdown-menu、popover、button）+ 页面级自研视觉组件
- 包管理：bun（`bun install` / `bun run`）
- 测试：vitest + @testing-library/svelte（宿主机 `bun run test`）
- 组件测试约定：与组件同目录的 `__tests__/Xxx.test.ts`（如
  `components/shared/__tests__/Avatar.test.ts`）；snippet 类 props
  在 jsdom 下传参不稳定，契约用例以渲染/交互/布局差异为准
- 开发数据：dev 环境直连真实后端，**不内置任何 API mock**。可复现的测试数据由
  后端种子命令注入（Postgres + SeaweedFS 双写），见根 `AGENTS.md`「开发种子数据」与
  `backend-go/AGENTS.md`：`./scripts/seed-dev.sh`（幂等；`--reset` 重建）。
  测试账号 `qa@hotspot.local`（普通用户）与 `admin@hotspot.local`（管理员，同时是完整普通用户），
  口令经 `.env` 的 `SEED_QA_PASSWORD` / `SEED_ADMIN_PASSWORD` 注入，仅本地开发使用。

## 开发模式：必须通过 Docker Compose + Nginx 网关

前端是纯 UI 层，所有 API、WebSocket、S3 请求都依赖后端服务。禁止直接在宿主机启动 dev server。

### 正确流程

**执行端前提**：默认 Docker daemon 在 WSL（`win-docker` / `DOCKER_HOST=ssh://dsh-arch`），本机 OrbStack 仅 fallback（手动开启，用完退出）。远程 dev 栈需要 `win-hotspot-tunnel` 才有 `http://localhost:8888`；在本机起占用 8888 的栈前先 `win-hotspot-tunnel stop`。带 bind mount 时在 WSL 内跑 compose（`offloadctl sync` + `ssh dsh-arch`），详见 `docker-workflow` skill。

```bash
# 1. 启动全部服务（含前端 Vite dev server + 后端 + DB + nginx）
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d

# 2. 唯一访问入口
open http://localhost:8888
```

worktree 内启动与收尾清理见根 `AGENTS.md`「worktree 调试与清理」。

Nginx 网关（`docker/nginx.dev.conf`）统一反代：
| 路径 | 上游 |
|------|------|
| `/` | Vite dev server（容器内 `frontend:5173`，不暴露到宿主机） |
| `/api/` | Go 后端（容器内 `backend:8081`） |
| `/ws/` | Go 后端 WebSocket |
| `/s3/` | SeaweedFS S3 |

### OrbStack 本地域名（`.orb.local`）访问

同一个实例除 `http://localhost:8888` 外，还有 OrbStack 发布的本地域名，可直接走
HTTPS（OrbStack 自带受信任的开发证书）：

- **同一个 nginx 容器有多个域名**，都指向当前容器：
  `nginx.<compose 项目名>.orb.local`（服务名.项目名，主工作树即
  `nginx.hotspot.orb.local`）、`<容器名>.orb.local`（如
  `hotspot-nginx-1.orb.local`）；worktree 起的独立项目是
  `nginx.<worktree 目录名>.orb.local`。
- **只在本机有效**：解析走 **mDNS 多播**（`/etc/resolver/orb.local` 并不存在，
  路由器 DNS 对 `.orb.local` 返回 NXDOMAIN，只有 `dns-sd` 能查到）。因此手机、
  另一台电脑都解析不了——那类场景用 Mac 的局域网 IP。开了 VPN 或代理软件 TUN
  模式也可能让多播失效，重启 OrbStack 恢复。
- **`server.allowedHosts` 必须用前导点通配**：`vite.config.ts` 里写
  `['.orb.local']`，Vite 的语义是「该域及其所有子域」。**禁止写死单个主机名**——
  实测写死 `nginx.hotspot.orb.local` 时，`hotspot-nginx-1.orb.local`（容器名形式）
  与 worktree 的 `nginx.<目录名>.orb.local` 全部返回 403
  `Blocked request. This host ... is not allowed`。

### 宿主机上允许的调试操作（按需，非合并门禁）

> 以下仅用于本地复现失败或截图取证；全量测试与构建以 CI 为准（见根 `AGENTS.md`「CI 门禁与本地验证分工」）。

- 类型检查：`bun run check`（svelte-check）
- 测试：`bun run test`（vitest，不依赖 Docker）
- 构建验证：`bun run build`
- **`bun run check` 会执行 `svelte-kit sync` 重建 `.svelte-kit/`**：与运行中的 Vite dev container 共用该目录，在 dev 环境运行时跑 check 可能让页面 500；在 worktree 调试时跑完 check 请重启对应 frontend 容器（验证：`curl -s -o /dev/null -w '%{http_code}' http://localhost:8889/` 应为 200）。
- 体验性能基线：`bun run perf:baseline`（逐页 FCP/LCP/CLS/TTFB/传输字节，输出 `.workwork/browser-check/perf-<ts>/`；本地 dev 口径仅作相对参考，生产需真实网络另测；`--compare <旧 report.json>` 输出差值）

### 浏览器巡检（可选，需 dev 环境已启动）

前置：dev 环境已启动（见上），宿主机已装好 `agent-browser` 包装器。
**不要执行 `bun install -g agent-browser`**：本机 `~/.bun/bin/agent-browser` 与 `~/.local/bin/agent-browser`
都是指向 `~/.agents/bin/agent-browser`（自建 wrapper，含 chrome-guard 防弹窗与 session 隔离）的软链，
重装会把它覆盖成上游原版，直接失去浏览器自动化红线。缺失时按 `browser-automation-safety` skill 处置。

```bash
# 桌面 22 页（QA 19 + 详情 3）
bun run browser:qa
# 桌面 22 页 + 移动 5 页（390×844）
bun run browser:qa:mobile
# 指定网关地址（如 worktree 独立环境 8889）
bash scripts/browser-qa.sh --base http://localhost:8889 --mobile
```

以种子账号真实登录（默认 `qa@hotspot.local`，seed 未注入时降级访客/未登录）自动巡检：横向溢出 / 坏图 / h1 数量 / TabBar 数量 / 控制台错误，
逐页截图并生成报告。输出统一在仓库根 `.workwork/browser-check/qa-<时间戳>/`
（已 gitignore，不提交）。页面打开/评估失败时脚本以非零退出（报告仍会落盘），可直接作为发布前门禁。

沙盒/受限环境两个坑：
1. 脚本按 `command -v agent-browser` 找二进制，沙盒内可能解析到绕过 wrapper 的裸
   二进制（socket 目录不可写直接全 FAIL）——用 `AB=~/.local/bin/agent-browser`
   前缀显式指到 wrapper；被拦后按现行方案对该命令按当前 harness 的提权语义申请提权（DSH/Codex 为 `danger-full-access`）原生启动；插件有意不放行 `~/.agent-browser`）；
2. qa 会话是独立 `--session` 实例、自带独立临时 profile，与既有
   会话无 profile 冲突；`close --all` 属红线禁止（会关掉全机所有会话，wrapper 会直接
   拦截并给出正确指引）。浏览器起不来时先 `agent-browser session list` 复查残留，
   再用 `node ~/.agents/bin/ab-reap-orphans.mjs --min-age 0` 清孤儿（先确认无活任务），
   而不是关别人的会话。

`bun run build` 是 `write-version-info`（注入版本信息）+ `vite build`（不含
`svelte-kit sync`；重建 `.svelte-kit/` 的是
`dev`/`check` 脚本里的 `svelte-kit sync`），但会读取并写入 `.svelte-kit/` 产物，
与正在运行的 dev server 共用该目录，可能相互干扰。需要跑 build 前先停掉 frontend
容器（`docker compose stop frontend`），跑完再 `docker compose start frontend`。


### 质量门禁脚本（需 dev 环境 + agent-browser）

```bash
# axe 可访问性：全部桌面页（QA 19 + 审计扩展 17 + 详情页 3，详情取不到则 36）
bun run audit:a11y
# 追加 390×844 移动 5 页（可与 --reduced 组合）
bun run audit:a11y -- --mobile --reduced
# 390 触控热区：默认全量页面（QA 19 + 审计扩展 17 + 详情），对照 allowlist，未登记离群即失败
bun run audit:touch
# 列表键盘导航：消息会话列表 ↑↓、搜索框 ↓ 进首行、/notify 列表 ↑↓、/search 结果候选 ↑↓、/settings 分段控件方向键、/me/relationships 行 ↑↓
bun run audit:keyboard
# 权限态：非管理员 /admin 头部不显示平台管理语境/后台工具，管理员恢复模块导航（QA + admin 双账号）
bun run audit:permission
# 主题矩阵专项（3 主题×2 明暗×桌面全量+移动 5 页；合并前专项门禁，不进 audit:ui）
bun run audit:a11y -- --matrix --parallel 2        # 约 15–20min（单 worker 25–30min）
# 矩阵快查：--only 路由子串、--limit 每页组前 n 页
bun run audit:a11y -- --matrix --only /admin/reports,/me/edit --limit 2
# 一键：browser-qa --mobile + a11y + touch + keyboard + permission（任一失败整体 exit 1，末尾打印各报告路径）
bun run audit:ui
# 指定网关（worktree 独立环境）与调试抽样
bun run audit:a11y -- --base http://localhost:8898
bun run audit:touch -- --base http://localhost:8898 --limit 5
```

- 依赖：axe-core 为 devDependency（`bun install` 后从 `node_modules/axe-core` 注入），不进 build/check；
- 限流：dev 后端默认 `RATE_LIMIT_BYPASS=1`（见 `docker-compose.dev.yml`），QA/axe/触控审计与并发浏览器会话不会被 429 打断；要验证限流行为见 `backend-go/AGENTS.md`「dev 环境限流默认关闭」；
- 登录：QA 脚本用种子账号真实登录（`QA_LOGIN_ID` / `QA_PASSWORD`，默认 `qa@hotspot.local`，见 `.env.example`）；seed 未注入或登录失败时降级为「未登录态扫描」并提示先跑 `./scripts/seed-dev.sh`；
- 输出：仓库根 `.workwork/browser-check/{a11y,touch,qa,keyboard,permission}-<时间戳>/`（report.json + summary.txt + raw/），可重复运行；
- 会话：脚本使用独立 `hotspot-audit-*` session 并在结束时关闭，不干扰其它浏览器会话；
- allowlist 维护：`scripts/ui-quality-touch-allowlist.json`（稳定 selector + 理由，禁止 nth-child）；新增例外必须写明理由并在 `docs/frontend-ui-audit.md` 记录，详见该文「质量门禁」节；
- `--limit <n>` 仅用于调试抽样，正式门禁不要带；`audit:touch -- --baseline` 可只跑 r5 基线 22 页做快速对照。

## 硬约束

- 调试/开发/预览时，默认入口是 `http://localhost:8888`（nginx 网关），不是 dev server 地址
- 修改 nginx 配置后必须重启对应容器
- Svelte 组件互引必须写显式 `.svelte` 扩展名（默认导出）；Svelte 5 单文件单组件
- 新增依赖后**必须重建容器**：frontend 的 `entrypoint` 只在**启动时**跑 `bun install --frozen-lockfile`，运行中不会检测依赖变化——`docker compose up -d --force-recreate frontend`（验证方式：核对 `docker-compose.dev.yml` 第 166-169 行）
- 每个路由 `+page.svelte` 必须设置 `<svelte:head><title>`（格式 `页面名 · HotSpot`）；
  `(app)` 组外层已提供 skip link（`#main-content`），路由内容滚动区
  `RoutedContentViewport` 的 `<main id="main-content">` 不得移除


## 按需加载的 UI / 路由契约

以下规范正文只维护在对应 skill，本文件不再复写。改到对应领域前先加载：

| 改动领域 | 先加载 |
|---|---|
| 文件路由、页面/组件目录、设备分派 | `hotspot-frontend-routing` |
| 页面骨架、PageHeader/TabBar、分栏与锚点岛 | `hotspot-frontend-layout` |
| 交互状态、输入族、卡片/列表/媒体/详情页样式 | `hotspot-frontend-style` |
| 配色、CSS token、主题与字体 | `hotspot-frontend-theme` |
| 地图投影、marker 与滚轮锚点 | `hotspot-frontend-map` |
| 线上控制台报错分诊 | `hotspot-frontend-prod-console` |

设计值总表在 `docs/design-system.md`，组件原语与例外清单在 `docs/ui-components.md`；若 skill 与代码/这两份文档冲突，先核实并修正漂移，不要在本文件再留一份副本。
