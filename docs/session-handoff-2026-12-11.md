# 会话交接文档（2026-12-11）

> 面向「换一台机器 / 换一个会话继续」的接手人。读完这一篇即可接上。
> 本会话主线：把 UI 从「干净可用」推向**精致、细腻、有设计感、艺术感、高级感**（体系级精修四杠杆），
> 顺带修掉一批真缺陷（含一处基础设施级缺陷）。

## 一、一句话现状

**UI 体系级精修四根杠杆（L1 影像调色 / L2 材质三档 / L3 压图文字系统 / L4 字阶与动效）已全部合并**，
远程正主栈 7 容器 healthy、媒体恢复、三个浏览器门禁全绿；
**唯一在途**：PR #687（压图实底柔化）CI 跑完后合并即可；
**唯一等人操作**：Figma 桌面端开一次插件刷新设计稿（链路已备好，见第七节）。

## 二、环境事实（最容易踩的一节）

### 2.1 Docker 只能跑远程 Windows/WSL，本机 OrbStack 禁用

- **正主 dev 栈 = 远程 WSL**：`ssh dsh-wsl` → `/home/liyou/work/hotspot`，7 容器 healthy。
- 本机 OrbStack **已停用**（`win-status` → `local_orbstack=stopped`）；**不要用本机 docker**（用户明确要求）。
- Mac 侧 `8888/8025/5432/8081/8333/6379` 由 `win-hotspot-tunnel`（launchd `com.chaoset.hotspot-tunnel`）转发到远程栈 →
  所以浏览器仍打 `http://localhost:8888`，但**背后是远程栈**。
- 远程跑 compose 必须带 bind mount 在远端执行：
  `ssh dsh-wsl 'cd /home/liyou/work/hotspot && docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d'`。
- 远程仓库同步：`ssh dsh-wsl 'cd /home/liyou/work/hotspot && git pull --ff-only origin main'`（远程不是 worktree，直接 pull 即可）。
- 本机 compose 与隧道都占 8888 → **起本地栈前先 `win-hotspot-tunnel stop`**；本机栈已停，无需处理。

### 2.2 浏览器自动化（agent-browser）

- 统一走 `agent-browser`（`~/.agents/bin/agent-browser`），会话名按任务隔离，用完 `ab close`。
- **必须加代理绕过参数**（本机系统代理会把 localhost 也代理掉 → 页面打不开、ERR_CONNECTION_CLOSED）：
  `export AGENT_BROWSER_ARGS="--disable-blink-features=AutomationControlled --proxy-bypass-list=localhost;127.0.0.1"`。
- **脚本里不要调 `ensure_login`**：它内部等 `networkidle`，而页面有 WebSocket → 永久挂住（表现为脚本无任何输出）。
  owner profile 登录态本来就跨会话共享，公开页直接开即可。
- 复杂探针写成独立 `.js` 文件后 `ab eval --stdin < file`（内联 JS 的引号转义极易踩坑）。

## 三、本会话合并的 PR（全部 CI 9/9）

| PR | 主题 | 关键结论 |
|---|---|---|
| #677 | 图片加载失败不再裸露原生破图图标 | 新增 `FallbackImage` 原语；根因是 **Tailwind 同属性工具类按样式表顺序决胜**（`opacity-100` 恒压 `opacity-0`），命令式追加 opacity 等于没做 |
| #678 | 对象存储挂具名卷 + CI 持久卷校验门禁 | compose 的 seaweedfs **从未挂载已声明的 `seaweedfs_data`** → `/data` 落匿名卷 → 容器重建即丢全部媒体对象；新增 `scripts/check-compose-persistence.sh` 两条不变量 |
| #679 | 部署侧一次性旧卷→具名卷迁移脚本 | 切卷前必须迁移，否则线上媒体全部失联（新卷连 bucket 都没有，用户上传直接失败） |
| #681 | 线上巡检补「数据卷持久化断言」 | health-check.sh 2.6：容器在跑但数据在匿名卷 = 数据随时会没，这类状态此前无人看守 |
| #682 | L1 影像统一调色（Photo grade） | 三主题×明暗各一档 `--cst-media-grade-filter`；`.media-grade` 只作用在 `<img>`（容器加 filter 会连压图文字一起变换，毁掉已验证的对比度） |
| #683 | L2 材质三档 | 四个浮层原语此前用 `bg-surface-primary` → 暗色下与画布**同色**，浮层只剩阴影在区分；新增 `--cst-surface-panel/raised` + 顶边内高光（面板 #121622 → ≈#282C38） |
| #685 | L3 压图文字系统 + 可测量门禁 | 新增 `bun run audit:overlay`；修掉移动端小卡标题**压在明亮照片上 1.22:1（不可读）** → 贴合内容实底后 18.71:1 |
| #686 | L4 字阶光学分档 + 交互幅度收敛 | 新增 `tracking-display`（大标题字距 -0.3px→-0.6px）；hover 幅度 1.20/1.18/1.10 三档收敛为两族 token（动作族 1.15 与鸿蒙 pop 同幅）；卡片抬升三主题统一 1px |
| #687 | 压图实底柔化 | **在途**：实底 alpha 0.95/0.96→0.86、渐隐区 28→44px，亮色主题不再读成纯黑字幕条；可读性仍 ≥15:1 |

配套文档：`docs/ui-elevation-plan.md`（四杠杆总方案）、`docs/frontend-ui-audit.md`（Round 17~22 巡检结论）。

## 四、体系级精修四杠杆的当前形态

| 杠杆 | 落地内容 | 状态 |
|---|---|---|
| L1 影像调色 | 三主题×明暗 `--cst-media-grade-filter`；vibrant 暖调 / forest 冷偏 / inkwash 近单色（照片读成「印在纸上」） | ✅ #682 |
| L2 材质三档 | `--cst-surface-panel/raised`（浮层独立成档）+ `--cst-surface-panel-highlight`（顶边 1px 内高光）+ `.surface-panel-sheen` | ✅ #683 |
| L3 压图文字系统 | footer 贴合式实底（`--cst-surface-card-scrim-base`）+ `bun run audit:overlay` 门禁 | ✅ #685（柔化 #687 在途） |
| L4 字阶与动效 | `tracking-display`；`--cst-hover/press-scale-{action,control}`；`--cst-hover-lift` 三主题统一 1px | ✅ #686 |

## 五、门禁现状（远程正主栈实测）

```bash
cd /Users/liyou/work/hotspot/frontend
bun run check        # 0 error（主题一致性/跨端色值/类名/刻度/氛围/遮罩/水印/Android token 全绿）
bun run test         # 167 文件 / 1028 用例全过
bun run audit:ui     # 聚合：browser-qa + a11y + touch + overlay + keyboard + permission
bun run audit:a11y   # 39/39 页 PASS，serious/critical 0
bun run audit:touch  # 39 页 PASS（969 元素，无未登记离群）
bun run audit:overlay# PASS（14 页 / 42 处压图文字实测，最小 4.36:1）
```

> 注意：这些浏览器门禁是**本地门禁**（CI 无浏览器），必须在 dev 环境跑完后才可信。

## 六、本会话踩过的坑（省得再踩一遍）

1. **gh 附件路径必须逐字一致**：PR 正文写 `./x.png` 而 `--attach` 传 `/tmp/.../x.png` → gh 不替换 →
   GitHub 上全是破图（已把 #682/#683/#685 修好，并把规则写进 `AGENTS.md`）。
   建 PR 后自检：`gh pr view <n> --json body --jq .body | grep -cE '\]\(\./'` 应为 0。
2. **门禁必须区分「没测到」与「没有违规」**：探针超时无输出被兜底成空数组 → 报「0 处违规 = PASS」的假绿。
   现在探针无输出/报错一律判 FAIL，「一处都没测到」也判 FAIL（`browser-overlay-contrast.sh` 里已固化）。
3. **浏览器探针的性能**：逐候选新建 canvas + 密集 `getImageData` 会把 eval 拖到超时。
   做法：同一张图只画一次（按图缓存）、每候选 ≤120 采样点、只看自身承载文字的元素。
4. **Tailwind 同属性工具类不能同挂**：`opacity-100` 与 `opacity-0` 同时在一个元素上时，按样式表生成顺序 `opacity-100` 恒胜出。
   不透明度一律由状态派生，别命令式追加类。
5. **移动端小卡**（174×232）：固定高度底部遮罩 `h-[36%]` 的**顶缘**渐变近乎透明 → 标题直接压照片（1.22:1）。
   改成贴合内容的实底（随内容高度走）才根治。
6. **暗色主题浮层与画布同色**：`bg-surface-primary` 在暗色下 = 画布色，浮层只剩阴影在区分。
7. **媒体对象会随容器重建全丢**：compose 声明了具名卷却没挂载 → 匿名卷 → 重建即丢（#678 已修）。
8. **本机 OrbStack 隧道抢 8888**：起本机栈前先停隧道；本机 docker 整体不要用。
9. `ensure_login` 会因 `networkidle`（页面有 WebSocket）永久挂住 → 脚本里别调。

## 七、待办（按优先级）

### 7.1 需要人操作：Figma 稿件同步

设计稿**由代码生成**（`scripts/design-kit/*` 流水线），本地步骤都已完成，只差最后一步在 Figma 桌面端刷新画板。

```bash
node scripts/design-kit/capture-tokens.mjs        # 抓 6 主题模式 token 运行时值
node scripts/design-kit/capture-screens.mjs        # 抓页面盒模型/文字/图片/阴影
node scripts/design-kit/build-design-spec.mjs     # 生成设计规格（.workwork，不入库）
node scripts/design-kit/build-figma-plugin.mjs    # 打包 Figma 插件
# 然后：在 Figma 桌面端运行「Figma Local Bridge / 设计规范」插件刷新画板
# 最后：docs/figma-change-log.md 记录本次同步
```

### 7.2 合并 PR #687

CI 全绿后：`gh pr merge 687 --rebase --delete-branch` → 主工作树 `git pull --ff-only` →
远程 `ssh dsh-wsl 'cd /home/liyou/work/hotspot && git pull --ff-only origin main'`（前端 dev 容器热更新即可生效）。

### 7.3 可选的后续方向

- **页面级艺术指导**：四杠杆已给全站打好底，可挑首页 / 群组页 / 个人主页做单页艺术指导（注意别风格漂移）。
- **扩大 overlay 门禁覆盖面**：目前策展面是「整卡标题 / 整卡顶部作者行 / 群组封面标题」三处，
  瞬间详情移动端浮层标题、右栏缩略图标签、通知缩略图等尚未纳入。
- **移动端信息流孤卡满宽 → 2 列重排**（移动 2 列轨道仅 171px，孤卡缩到该宽会读成残缺）——**待产品取舍**。
- **鸿蒙真机像素验收**：本机缺 `.p12` 签名材料，只能走到 `PackageHap`，真机验收受阻。
- **Android/鸿蒙侧的影像调色**：Web 已实现滤镜调色，Android 需 `RenderEffect/ColorMatrix`、鸿蒙需镜像常量（后续项）。

## 八、关键文件索引

| 文件 | 作用 |
|---|---|
| `docs/ui-elevation-plan.md` | 四杠杆总方案（现状诊断 + 每项验收 + Figma 链路 + 跨端节奏） |
| `docs/frontend-ui-audit.md` | Round 17~22 巡检结论（破图、卷持久化、压图对比度矩阵、跨主题复核） |
| `docs/backup-restore.md` | 媒体卷备份/恢复 + 陈旧 master 元数据排障口径 |
| `docs/release-runbook.md` | 部署流程（含对象存储卷迁移步骤） |
| `frontend/src/components/data-display/FallbackImage.svelte` | 用户内容图片统一降级原语 |
| `frontend/src/components/data-display/MediaCard.svelte` | 整卡图片卡（贴合式压图实底在 footer 上） |
| `frontend/src/styles/theme/themes/*.css` | 三主题×明暗的全部视觉 token（含 media-grade / surface-panel / scrim-base / hover-lift / 动效幅度） |
| `frontend/scripts/browser-overlay-contrast.sh` | 压图文字对比度门禁（`bun run audit:overlay`） |
| `frontend/scripts/lib/overlay-contrast-scan.js` | 该门禁的浏览器侧探针（按真实绘制顺序合成背景） |
| `frontend/scripts/check-compose-persistence.sh` | compose 持久卷两条不变量校验（CI Infra job 调用） |
| `scripts/migrate-seaweedfs-volume.sh` | 对象存储旧卷→具名卷一次性迁移（服务器侧执行） |

## 九、接手前的最小检查

```bash
cd /Users/liyou/work/hotspot && git pull --ff-only && git log --oneline -3
~/.agents/bin/win-status | grep -E 'local_orbstack|remote hotspot'   # 本机 Docker 应为 stopped
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8888/healthz   # 期望 200（远程栈）
gh pr list --state open                                                    # 期望只有 #687
```
