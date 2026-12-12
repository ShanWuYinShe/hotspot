---
name: hotspot-worktree-debug
description: hotspot 项目的 worktree 调试环境操作细则：compose 隔离、同名冲突时的端口重映射、合并后重启主容器。
  触发：在 hotspot worktree 内启动/清理 docker compose 环境；worktree 目录名与主工作树同名导致 compose 项目名冲突；
  合并分支后需要让主开发容器生效最新代码；删除 worktree 前清理其 compose 资源。
---

# hotspot worktree 调试与清理

本 skill 覆盖 worktree 内的隔离调试、同名冲突处理、以及合并后的容器重启。
主工作树开发环境本身的启停约定见项目 AGENTS.md「调试入口」。

worktree 内调试同样通过 Docker Compose，与主工作树自动隔离。隔离原理（项目名取目录名、`-p` 接管风险）与同名冲突通用处理见全局 skill `docker-workflow`「worktree 隔离」节；下方是本项目的具体端口、命令与约束：

- 在对应 worktree 根目录执行（`docker-compose.yml` 在 worktree 内同样存在），cwd 必须是该目录
- 默认端口映射（8888 网关 / 8081 后端直连 / 5432 postgres / 8333 seaweedfs / 6379 redis / 8025 mailpit）与主实例相同，同一时间只允许一套 dev 环境运行；需要并行时按下方「目录名同名冲突」节重映射端口

**环境前提**：本 skill 的 compose 命令按**本机 OrbStack** 编写——dev compose 把本机主工作树路径 bind mount 进容器。当前默认 Docker daemon 在 WSL（`win-docker`，`DOCKER_HOST=ssh://dsh-arch`），直接对远程 daemon 执行这些命令时本机路径在 WSL 内不存在或指向错误目录，容器挂载为空、`air` 看不到改动。要按本 skill 调试需手动打开本机 OrbStack；要用远程栈则先 `offload sync <本地项目>` 把代码同步到 WSL，再 `ssh dsh-arch 'cd /home/liyou/work/<项目> && docker compose ...'`。远程 dev 栈的 8888 等端口由 `win-hotspot-tunnel` 转发；在本机起占用 8888 的栈前先 `win-hotspot-tunnel stop`。


自动隔离依赖「worktree 目录名 ≠ `hotspot`」。若 worktree 目录名恰为 `hotspot`
（目录名取分支名末段，如分支 `feat/hotspot` → `.agents/worktrees/feat/hotspot`），compose 项目名会与主工作树同名，
直接 `up` 会**接管主实例**：容器标签/挂载指向主工作树，worktree 改动不会生效。
此时必须显式指定独立项目名并重映射宿主端口，两套环境可同时运行：

1. 在 worktree 根目录创建不入库的 override（`.workwork/docker-compose.worktree.yml`，
   `.workwork/` 已 gitignore），用 `!override` 替换全部宿主端口：

   ```yaml
   services:
     postgres:
       ports: !override
         - "127.0.0.1:5433:5432"
     seaweedfs:
       ports: !override
         - "127.0.0.1:8334:8333"
     redis:
       ports: !override
         - "127.0.0.1:6380:6379"
     backend:
       ports: !override
         - "127.0.0.1:8083:8081"
     backend-test:
       ports: !override
         - "127.0.0.1:8084:8081"
     mailpit:
       ports: !override
         - "127.0.0.1:8026:8025"
   ```

   mailpit 无 profile、宿主端口写死 8025，不重映射则 worktree `up -d` 直接端口冲突；
   observability profile（prometheus 9090 / grafana 3001）若启用，同理需一并重映射。

2. 启动（cwd 必须是该 worktree 根目录；`NGINX_PORT` 同时驱动 nginx 宿主端口与
   后端 `S3_PUBLIC_ENDPOINT`，必须一起改为不冲突端口）：

   ```bash
   NGINX_PORT=8889 docker compose -p hotspot-<worktree标识> \
     -f docker-compose.yml -f docker-compose.dev.yml \
     -f .workwork/docker-compose.worktree.yml up -d
   ```

   访问入口：http://localhost:8889；后端直连 127.0.0.1:8083、Postgres 5433、
   Redis 6380、SeaweedFS 8334。主实例（8888/8081/5432/6379/8333/8025）不受影响。

3. 清理该 worktree 环境时同样带 `-p` 与 override（`-v` 只删除该项目独立 volume）：

   ```bash
   NGINX_PORT=8889 docker compose -p hotspot-<worktree标识> \
     -f docker-compose.yml -f docker-compose.dev.yml \
     -f .workwork/docker-compose.worktree.yml down -v
   ```

worktree 合并完成后，先清理其 compose 资源，再删除 worktree：

```bash
# 1. 停止并删除该 worktree 的容器、网络与数据卷（-v 删除 postgres_data 等 volume，仅该 worktree 独立数据，可安全删除）
docker compose -f docker-compose.yml -f docker-compose.dev.yml down -v

# 2. 删除 worktree 与分支（git 侧流程见全局 Git 准则）
git worktree remove .agents/worktrees/<分支名>
git branch -d <分支名>
```

> 目录名同名冲突时禁止使用上面的默认清理命令（它作用于主实例项目，`-v` 会删除主实例
> 数据卷）；改用上文第 3 步的独立项目命令。


## worktree 重映射端口下跑 E2E 集成测试（NGINX_PORT 契约）

- 媒体两个 E2E 用例（TestMedia_E2E_PresignUploadComplete / Batch）的客户端入口
  origin **跟随 NGINX_PORT 环境变量**（默认 8888，见 backend-go/test/integration
  `docker_test.go` 的 `mediaPresignClientOrigin`；origin 不能固定 8888——那样会把 PUT 打进默认端口
  那套栈，complete_upload 在本栈查不到对象报 10400；origin 必须跟随 `NGINX_PORT`）。
- 重映射起栈（NGINX_PORT=8889 docker compose up …）后跑测试带**同名变量**即可，
  无需再 -skip：
  ```bash
  NGINX_PORT=8889 BACKEND_URL=http://localhost:8084 \
  POSTGRES_DSN="postgres://postgres:<PASSWORD>@127.0.0.1:5433/hotspot_test?sslmode=disable" \
  go test -count=1 ./test/integration/   # cwd = backend-go；PASSWORD 从 worktree 自己的 .env 取，勿回显
  ```
- 真库 IT（internal/**/*_it_test.go，testdb.Open 读 POSTGRES_DSN）跑在同一
  hotspot_test 库上：库内有 E2E 累积数据，**IT 断言不能用绝对总数**，要用
  「播种前基线 + 增量」口径（参考 admin/repo_postgres_stats_it_test.go）。

## worktree 内跑 Go 工具链（直接跑，含 pre-commit 门禁）

`~/Library/Caches/go-build`、`~/go`（整棵：`pkg/mod`、`pkg/sumdb`、`bin`）、
`~/Library/Application Support/go` 在 DSH 沙盒下已由 sandbox-extra-roots 插件放行（其他 harness 按其自身沙盒配置放行），worktree 内
`go build/vet/test`（含 `.husky/pre-commit` 钩子触发的门禁）直接跑即可，**不要 `export GOCACHE/GOMODCACHE`**。
若报 EPERM，把报错目录加进当前 harness 的沙盒放行配置（DSH 的写法见 `sandbox-adaptation` skill）。

- 旧 worktree 里若残留 `.workwork/` 下的 Go 模组缓存，删除目录被挡时：
  `chmod -R u+w .agents/worktrees/<分支名> && rm -rf .agents/worktrees/<分支名>`
  （Go 模块缓存文件 0444 只读；`git worktree list` 已注销、仅剩目录时无需再跑 `git worktree remove`）。


当 Worktree 分支代码完成验证并合并到 `main` 分支后，如果主开发环境容器正在运行（`http://localhost:8888`）：
- **必须主动帮开发者重启受影响的主容器**，避免因 Vite dev 进程缓存或静态代理未刷新导致开发者看不到最新效果：
  ```bash
  # 前端改动
  docker compose -f docker-compose.yml -f docker-compose.dev.yml restart frontend nginx
  # 后端改动（或全栈改动）
  docker compose -f docker-compose.yml -f docker-compose.dev.yml restart backend frontend nginx
  ```
- 重启后需通过 `docker compose ps` 确认容器恢复 `healthy` 状态，确保开发者刷新浏览器即可直接看到最新效果。

### 单文件 bind mount 编辑后：restart 不够，必须 force-recreate

编辑已被单文件 bind mount 进容器的配置（如 `docker/nginx.dev.conf`）后，文件 inode 变化，
容器内挂载点悬空（`docker exec <容器> nginx -t` 报 open failed）——**`docker compose restart nginx`
不会重做挂载**，必须：

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --force-recreate nginx
```

重建后 `nginx -t` 与 `docker compose ps` healthy 再验。**判据**：改配置后
`docker exec <容器> nginx -t` 报 open failed 或修改不生效，即为挂载悬空（`restart` 不重做挂载）。


## worktree 内跑鸿蒙 hvigor（直接跑，DSH 沙盒环境）

`~/.hvigor`、`~/.ohpm`、`~/.npm` 在 DSH 沙盒下已由 sandbox-extra-roots 插件放行（其他 harness 按其自身沙盒配置放行），worktree 内
hvigorw 构建（含 `.husky/pre-commit` 钩子触发的 harmonyapp 门禁）直接跑即可，
**不要 `export HVIGOR_USER_HOME`/`npm_config_cache` 重定向**。若报 EPERM，把报错目录
加进当前 harness 的沙盒放行配置（DSH 的写法见 `sandbox-adaptation` skill）。

- `JAVA_HOME` / `DEVECO_SDK_HOME` / `PATH` 按 `harmonyapp/AGENTS.md`「构建 & 测试」节照常设置
  （那是工具链路径，不是沙盒重定向）。
- worktree 清理时 `.workwork/` 随目录一并删除，无残留。

## worktree 内的**后端**改动无法用主环境验证

dev 的 backend 容器把**主工作树**目录挂进容器（`docker inspect hotspot-backend-1` 可见
`/Users/<me>/work/hotspot/backend-go -> /src`）+ `air` 热重载。因此：

- **本流程要求本机 OrbStack（手动开启）**：bind mount 的源是本机主工作树绝对路径；远程 WSL daemon 上该路径不存在，容器里没有源码可看。走远程栈要先把代码同步到 WSL 并在 WSL 内起 compose（见文首「环境前提」）。
- 在 `.agents/worktrees/<分支名>/backend-go` 里改了代码、`docker compose up -d --build backend` 甚至重启容器，
  **容器里跑的仍是主工作树的旧代码**——接口行为完全不变，很容易误判"改动没生效/逻辑写错"；
- 正确顺序：**先让后端改动经 PR 合入 `main`**，再在本地主工作树 `git pull --ff-only`，主环境容器热重载后
  再 `docker compose restart backend nginx` 并验证（重建容器后 nginx 上游 DNS 可能过期，502 时一并重启 nginx）；
- 或者在本 worktree 起独立 compose（见上文端口重映射），但注意 dev 端口会与主环境冲突；
- 判断"容器看的是哪份源码"：`docker inspect <backend container> --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{"\n"}}{{end}}'`。

## 媒体对象缺失（图片 403/404）的判定与修复

dev 环境若 SeaweedFS 数据卷被重建、而 Postgres 仍引用旧 storage key，会表现为三端图片全部加载失败
（首页空白渐变、聊天「图片加载失败」）。

- **判定**（宿主）：取一张瞬间图的 presigned URL，
  `curl -s -o /dev/null -w '%{http_code}' "<url>"` 返回 404（签名有效但对象不存在）；
  头像代理 `curl -sL -o /dev/null -w '%{http_code}' "http://localhost:8888/public/v1/media/avatars/<file_id>"`
  返回 404。注意 URL 需按 JSON 解析后使用，直接 grep 会把 `\u0026` 当字面量导致误判 403。
- **修复**：仓库根执行 `./scripts/seed-dev.sh`（默认 `--if-missing`）。数据库行已存在时它仍会重传
  38 个 seed 媒体对象，且不删除业务数据；只有 `--reset` 才会清空 seed 数据重建。
- **验证**：同一 presigned URL 变为 200、seed 头像代理 200；重启 App 后 seed 内容图片恢复。
- **局限**：手工上传对象（`published/...` 或非 seed 前缀）丢失后不会恢复，只能重新上传；
  对应卡片会保留失败占位。
