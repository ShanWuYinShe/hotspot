---
name: hotspot-harmony-device-verify
description: hotspot 鸿蒙端实测流程（真机优先、模拟器兜底）：设备选择判据（hdc 目标/签名 profile/AGC Map Kit）、项目事实与测试账号造数、反向转发环境准备、hdc + uitest 走查流程（登录/断言/截图/锚点/密度标定）、安全键盘与 stale 坐标坑、报错排障。触发：需要验证鸿蒙端某页面在不同角色下的 UI；在鸿蒙真机或模拟器上跑 harmonyapp 走查或截图；hdc 连设备、uitest dumpLayout/click/fling；排查「个人中心/管理入口为何不显示」；本地 dev 环境造测试账号或附近群组数据。
---

# hotspot 鸿蒙端实测流程（真机优先 + 模拟器兜底；hdc + uitest）

> 通用 hdc 行为见用户级 skill `harmony-device-debug`；本文件只记 hotspot 项目专属事实与实测流程。**环境类结论必须附验证方式（命令/取数口径）+ 复现步骤，沿用前先证伪一次**（项目 AGENTS.md「环境类结论必须可复现」）。

## 设备选择（真机优先，模拟器兜底）

先枚举已连接设备，优先用「符合条件的真机」；没有合格真机才用模拟器。通用发现流程（无线调试 `tconn`、状态文件、
僵尸条目清场）见用户级 skill `harmony-device-debug`，本节只写 hotspot 的判据。

```bash
HDC=/Applications/DevEco-Studio.app/Contents/sdk/default/openharmony/toolchains/hdc
$HDC list targets -v
# 真机候选：状态 Connected，且地址不是 127.0.0.1:5555（本机 DevEco 模拟器实例地址）
# 模拟器还可按型号判定：param get const.product.model 返回 emulator 即模拟器（真机返回具体型号）
$HDC -t <target> shell param get const.product.model
# 真机无线调试地址形如 <手机IP>:<端口>：hdc tconn <IP>:<端口> 后用 list targets -v 复核 Connected
```

- **签名**：真机必须装 signed HAP，且调试签名 profile 覆盖该设备 UDID；profile 未覆盖/签名不一致会安装失败
  （`install sign info inconsistent` / `no signature file`），需在 DevEco 重新生成含该 UDID 的调试 profile。
  签名材料在 `~/.ohos/config/`、单机有效，见 `harmonyapp/AGENTS.md`「调试签名（本机绑定）」；**模拟器能装未签名包的经验不能套到真机**。
- **系统版本**：设备 API/系统版本/ABI 按用户级 skill `harmony-device-debug` 第一节现查，与
  `harmonyapp/build-profile.json5` 的 `compatibleSdkVersion` 比对（值现查：`grep -n '"compatibleSdkVersion"' harmonyapp/build-profile.json5`）；
  走查记录与 PR 证据写设备型号（`param get const.product.model`）+ 系统版本 + target。
- **形态/能力**：普通页面走查手机真机即可；**地图验收的前提是装 signed HAP 且 AGC Map Kit 已开通**（证书/Profile 须在开通后生成，见本文件「Map Kit 地图验收」）——模拟器装 signed HAP 实测可让 Map Kit `permission is granted: true` 并正常渲染（未签名包才失败），有真机时优先真机，但不把模拟器判死；相机/图库/系统分享/定位/输入法等真实硬件项优先真机。
- **真机优势（对照本文件已有的模拟器限制）**：输入法可注入中文（`uitest uiInput text`；模拟器会先弹小艺输入法首次配置 Sheet）；
  系统地理编码与地点搜索可用（模拟器在**系统定位开关关闭**时锚点名恒「未知位置」、地点搜索恒「未找到该地点」；打开定位开关并注入 GPS 后模拟器反向地理编码实测可用，见「环境准备」定位一节）；
  系统分享有可用目标（模拟器返回 `16000019`，见「陷阱与纪律」）；真实定位/电量/相机等硬件可用。
- 选中后所有命令固定 `-t <target>`（下文 `hdc` 在真机/多设备场景一律补 `-t <target>`）。
- 数据安全：不擅自卸载/清数据/改系统设置；用户日常机涉及这些操作前先征得同意。
- 无合格真机 → 用本文件「环境准备」的模拟器实例兜底（实例名 `ls ~/.Huawei/Emulator/deployed` 现查），
  并写明原因（未连接 / 未授权 / 版本不符 / 签名未绑定 / 需隔离数据）。**本文件的坐标、密度标定、权限弹窗与模拟器专属坑均为模拟器基线**，
  真机必须重新 `dumpLayout` 标定，模拟器结论不得当作真机结论（反之亦然）。

## 项目事实（唯一维护处）

| 项 | 值 |
|---|---|
| bundleName | `com.lsyb.social` |
| 入口 Ability | `EntryAbility` |
| 应用日志域 | `A0FF` 前缀（`grep A0FF` 抓 app 日志） |
| 模拟器调试后端地址 | `http://127.0.0.1:8888`（hdc rport 反向转发） |
| 后端 dev 网关 | 宿主 `http://127.0.0.1:8888`（nginx） |
| 测试库 | postgres 容器 `hotspot-postgres-1`，库 `hotspot`，用户 `postgres` |

**调试后端地址**：debug 构建按设备类型选：模拟器 `http://10.0.2.2:8888`，真机 `http://<宿主局域网 IP>:8888`（见 `AppConstants.ets` 的 `DEV_SERVER`；宿主 IP 用 `ipconfig getifaddr en0` 现查）。模拟器还需额外设置 `hdc -t <target> rport tcp:8888 tcp:8888`（target 用 `hdc list targets -v` 现查）：动态封面是后端**持久化 S3 预签名 URL**（本地签发 host 为 `127.0.0.1:8888`，签名含 host），不能改写成 `10.0.2.2`，所以图片走 rport 回宿主；否则 nginx 对封面返回 **403 SignatureDoesNotMatch**、页面显示占位（头像走请求时动态签名，不受影响）。判据：`docker logs hotspot-nginx-1 | grep '/s3/'` 封面响应 200；页面封面不再长期占位。模拟器重启后转发条目不自动恢复，装机前先设好并以 `hdc fport ls` 出现 `[Reverse]` 为准。

## 系统权限弹窗（模拟器，会阻断 uitest）

模拟器上的定位/通知等**系统权限弹窗不属于应用窗口**，`uitest uiInput click` / `uinput -T -c` 都点不中。定位权限还可能在触发 `getCurrentLocation` 时反复弹出，必须用 `atm` 在端上直接授权（仅 debug HAP token 可修改）：

```bash
HDC=$(command -v hdc || echo /Applications/DevEco-Studio.app/Contents/sdk/default/openharmony/toolchains/hdc)
TARGET=$($HDC list targets 2>/dev/null | head -1)   # 目标以 hdc list targets -v 为准，例 127.0.0.1:5555
TOKEN=$($HDC -t "$TARGET" shell "bm dump -n com.lsyb.social" | grep -m1 'accessTokenId:' | sed 's/[^0-9]//g')
$HDC -t "$TARGET" shell "atm perm -g -i $TOKEN -p ohos.permission.LOCATION"
$HDC -t "$TARGET" shell "atm perm -g -i $TOKEN -p ohos.permission.APPROXIMATELY_LOCATION"
$HDC -t "$TARGET" shell aa force-stop com.lsyb.social
$HDC -t "$TARGET" shell aa start -b com.lsyb.social -a EntryAbility
```

判据：重启后进入附近不再弹「允许 HotSpot 访问你的位置」，且 `atm perm` 输出 `Success`。重装 HAP 后 token 会变，需重新取 token 再授权。

- **宿主侧窗口（系统图库 / 相机 / 文件选择器 / 授权弹窗）需点宿主机窗口**：模拟器窗口本身是宿主机上的原生应用窗口，这些面板不在设备应用窗口内，`uitest uiInput click` 会静默点空（面板还有自己的缩放偏差，坐标不能沿用设备截图）。DSH 会话用 CUA 点（走用户级 `cua-desktop-control` skill：`getApp` 选模拟器 → `getWindows` 找面板窗口 → 优先按 AX 元素点击，取不到语义再按该窗口**最新截图**的像素坐标点）；其他 harness 无 CUA 工具时，用其自身桌面控制能力按同样原则操作（先 AX 后像素、坐标取该窗口最新截图），无可用工具时请用户手动点该面板。设备内页面仍用 hdc uitest。权限弹窗能用 `atm` 免交互时优先 `atm`（上一条）。

## 测试账号与造数（本地 dev 库）

| 登录名 | 密码 | 角色 | user_id |
|---|---|---|---|
| `uitest_a` | `UiTest#12345` | 正式用户（normal，非管理员） | `user_4541afca9608ded2a7517066` |
| `uitest_admin` | `UiTest#12345` | 平台管理员（admin_users + grant_all_permissions） | `user_c8b03b846f825cdd6d9f8317` |
| （app 内「快速体验」） | — | 游客 temp | 每次新建 |

管理员权限服务端自查（验证角色数据是否就绪）：

```bash
API=http://127.0.0.1:8888
TOKEN=$(curl -s -X POST "$API/public/v1/auth/signin" -H 'Content-Type: application/json' \
  -d '{"login_id":"uitest_admin","password":"UiTest#12345","client_type":"app","device_id":"probe-1"}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["access_token"])')
curl -s -X POST "$API/admin/api/v1/rbac/me" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{}'
# 管理员 → {"code":0,"data":{"permissions":["*"],...}}
# 非管理员 → {"code":10200,"message":"非平台管理员"}
```

附近群组进群：附近页「附近群组」横滑卡默认只露出 R29；先 `dumpLayout` 取群名 bounds，再按同一 y 行从右往左 `swipe` 可依次露出 R28、R21（R21 为公开群，可直接加入），点卡片进详情 →「加入群组」→「打开群聊」。群卡点击必须用 dump 取到的卡片 bounds，按截图上目测坐标会点空。

端上聊天页造数（无需 QA 登录）：从 app 偏好读当前访客 `current_user_id`（`/data/app/el2/100/base/com.lsyb.social/haps/entry/preferences/geotalk`），用 QA API token 调 `POST /api/v1/private_messages/send` 发给该 user_id（必带 UUID 格式 `Idempotency-Key`）；app 消息列表经 WS 实时出现会话，点开即可验收 ChatPage。**空时间字段坑**：后端 null 时间可能下发空串，客户端判断 `recalled_at`/`edited_at` 必须按「非空字符串」而不是「!== null/undefined」，否则所有历史消息会显示「消息已撤回 / 已编辑」。

造新账号：正式用户走 `POST /public/v1/auth/register`（用户名型，`verification_code: null`，必带 `Idempotency-Key`）；授予管理员需 SQL 直插（`ADMIN_BOOTSTRAP_USER_ID` 只在库中无管理员时生效）：

```sql
INSERT INTO admin_users (user_id, grant_all_permissions) VALUES ('<user_id>', TRUE)
ON CONFLICT (user_id) DO UPDATE SET grant_all_permissions = TRUE, revoked_at = NULL;
```

**无定位也能造出「附近群组」验证数据**：app 的 `browse_anchor` 为 (0,0) 时启动即被丢弃（日志「持久化浏览锚点无效(如 (0,0))，丢弃」），回退 `currentLocation`；模拟器定位关闭 → reference_point 为 null。而 `groups/search` **不走**第 3 级默认位置兜底（实测无 reference_point 时返回 0 条），需命中第 2 级：`POST /api/v1/users/update_location`（仅 `/api/v1` 登录请求命中本环）。

```bash
# 1) 给走查账号注入位置（服务端默认位置：35.154922, 112.682524「南天门」）
curl -s -X POST "$API/api/v1/users/update_location" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"location":{"point":{"latitude":35.154922,"longitude":112.682524},"location_name":"南天门"}}'
# 2) 用另一账号在该坐标建群（Idempotency-Key 见 spec/api_spec_base.md「幂等性（契约级）」：32-64 字符、[a-zA-Z0-9-_]，推荐 {client_id}-{timestamp_ms}-{random}（非强制），同一次重试须复用同一 key）
#    → 之后 app（登录同账号、无锚点）的附近群组即可看到这些群，距离 0m
```

本地库有两个走查群：**走查群A-改前**（`group_553935e9eada256e4091f266`）、**走查群B-改后**（`group_2fa2449f039e11f8845d5e80`，群名即上述标识），均为 `uitest_admin` 所有、`direct` 入群、位于默认位置；uitest_a 未加入，可直接用于「加入态刷新」的端上复核。

## 环境准备（模拟器兜底路径：实例、反向转发与恢复）

> 鸿蒙模拟器当前只有本机 macOS DevEco 模拟器这条可用路径；Windows 端待用户重启/登录并准备实例镜像后再启用。
> `Emulator` 不在 PATH，先 `export EMULATOR=/Applications/DevEco-Studio.app/Contents/tools/emulator/Emulator`（下文 `$EMULATOR` 指它）。

### 1) 启动模拟器（无合格真机时；沙盒内直接直启）

`~/.Huawei/Emulator/deployed`（实例镜像，含 `*.qcow2`/`ram.bin`）按当前 harness 的沙盒目录放行配置处理（DSH 的放行清单见 `sandbox-adaptation`），沙盒内直接 `"$EMULATOR" -start <实例名>` 即可（实例名用 `ls ~/.Huawei/Emulator/deployed` 现查；就绪判据以 `hdc list targets -v` 出现 `Connected` 为准，不固定等待时间）。**不要把实例克隆到 `.workwork/` 或改 `config.ini` 重定向路径**。

- `-stop` 可能 hang，清场用 `pkill -9 -f "$EMULATOR"`。
- 只读系统镜像在 `~/Library/Huawei/Sdk/system-image/...`，读不受限，无需搬运。
- 若报 `EPERM ... Operation not permitted`（注意是 **EPERM 而非 EACCES**，属沙盒拒绝签名）：把报错路径加进当前 harness 的沙盒放行配置（DSH 的 `extraWritableRoots` 写法见 `dsh-environment` skill；`sandbox-adaptation` 仅 DSH 加载），热生效后重试；配置不可用或仍失败时，按全局流程对单条命令申请更宽松权限（由用户审批），不要自行放宽沙盒。
- **实例目录 EPERM 的具体形态**（实例名用 `ls ~/.Huawei/Emulator/deployed` 现查，下面以 Pura 90 Pro 为例）：`"$EMULATOR" -start "Pura 90 Pro"` 报 `Error opening logfile /Users/<me>/.Huawei/Emulator/deployed/Pura 90 Pro/Log//qemu.log: Operation not permitted` 且**进程直接没起来**（`pgrep -f "$EMULATOR"` 为空）——但 hdc 可能仍留 `127.0.0.1:5555 Offline` 僵尸条目，别把它当「模拟器在启动中」等下去。实测实例目录 `touch` 也是 EPERM（沙盒拒绝签名，不是文件权限问题）；解法同上（把实例目录加进 `extraWritableRoots`）。

### 1b) 折叠形态、实例稳定性与定位开关（模拟器）

- **折叠形态**：`"$EMULATOR" -instance "<实例名>" -foldedState open|close`。合法值按机型：WideFold（Mate X7）仅 `open | close`；Pura X Max / Foldable `open | half-open | close`；TripleFold `single | double | triple | …`。其它取值报 `Scenario simulation failed: Incorrect folding state: <值>, device type: foldable`（`folded` / `FOLDED` / `Expanded` 均无效）。取值清单现查：`strings /Applications/DevEco-Studio.app/Contents/tools/emulator/Emulator | grep -i fold`。Mate X7 折到 `close` 后外屏 1080×2444（密度 3.125，44vp 热区 = 138px），截图尺寸用 `sips -g pixelWidth -g pixelHeight` 复核。
- **实例稳定性**：Pura 90 Pro 实例启动约 150–180s 后 SceneBoard 崩溃循环并触发内核 panic（实例 `Log/Emulator.log` 有 `SceneBoard exits 4times in 240000ms`，`Log/kernel.log` 有 `Kernel panic - sysrq triggered crash`、`free mem is too low, remain ~49x M`；所有实例 `hw.ramSize=2048`），表现为 hdc 短暂 `Connected` 后反复 `Offline`。判据：`grep -i "SceneBoard exits\|Kernel panic" ~/.Huawei/Emulator/deployed/<实例>/Log/kernel.log`。遇到即换实例（本机 Mate X7 实例可稳定启动，约 1 分钟连上）。
- **定位开关（默认关闭，会卡住附近 / 发布定位链路）**：不打开时日志为 `LocationUtil: 获取当前位置失败: {"code":3301100,"message":"BussinessError 3301100: The location switch is off."}`，附近页请求不带 `reference_point`（走服务端回退），「附近瞬间 → 查看全部」需 >3 条才出现、可能因此不可达。打开方式：下拉右侧控制中心 → 「位置」磁贴（dump 里文本「位置」，可点容器 id 含 `transition_toggleloc`，坐标按 `uitest dumpLayout` 现取，不要写死）。权限授予：`atm perm -g -i <tokenId> -p ohos.permission.APPROXIMATELY_LOCATION` / `ohos.permission.LOCATION`（tokenId 取 `bm dump -n <bundleName>` 的 `accessTokenId`；仅 debug hap 可改）。GPS 注入：`"$EMULATOR" -instance "<实例名>" -gps -latitude <lat> -longitude <lon>`。**注意**：应用拿到定位后会 `ApiClient.updateLocation` 改写该账号在 dev 库 `users` 行的 `latitude/longitude/location_name/s2_cell_id`——走查前 `select row_to_json(u) from users where user_id='…'` 备份该行，结束后恢复（不擅自留改用户数据）。

### 2) 反向转发（rport）与热启动残留

- 热启动快照（`isHotBoot=true`）会带回上次会话的 8888 反向转发：`hdc rport tcp:8888 tcp:8888` → `[Fail]TCP Port listen failed at 8888`；`hdc shell "netstat -tlnp | grep 8888"` → `127.0.0.1:8888 LISTEN`（占用者是 `hdcd`）。该残留监听**不再转发**：app 打 127.0.0.1:8888 会 15s 超时（hilog 里 `tcpConnE:115`、`lastRecvE:0`）。
- **解法（实测）**：`hdc shell reboot` → 等 `Connected`（约 42s）→ 再 `rport tcp:8888 tcp:8888` 即 OK（冷启动清掉残留套接字）。别用 `rport tcp:8899 tcp:8888` 绕——当前 App 的 `DEV_SERVER` 已按设备选择（`AppConstants.ets:12`：模拟器 `10.0.2.2:8888`、真机局域网 IP）；rport 仍用于动态封面的 `127.0.0.1:8888` S3 预签名 URL（见本节开头 :51），不是 API 请求路径。`server_base_url` 偏好**没有 UI 写入入口**、shell 非 root 改不了 app 沙箱内的 preferences 文件（属主是 app uid，权限 660）。
- 连通性判据（设备内无 curl）：app 起来后 `hdc shell "hilog -x | grep A0FF08 | grep -E '响应 code|请求成功'"` 出现 `响应 code=0 (55ms)` 即通。

### 3) 仍连不上 dev 后端时（现象与排查顺序）

现象：App 停在「加载中…」或各页报「加载…失败」，而宿主 `docker compose ps` 全 healthy、`curl localhost:8888/healthz` 正常。原因通常不在后端：

- App 的开发接口常量按设备选择（`constants/AppConstants.ets:12`：模拟器 `10.0.2.2:8888`、真机局域网 IP）；当前值以该文件为准。旧构建若仍是 `127.0.0.1:8888`，模拟器里的 `127.0.0.1` 指模拟器自身，rport 失效时请求就会超时。
- 排查顺序：先 `ping 10.0.2.2`（通=模拟器网络没问题）→ 再 `hdc fport ls`/`netstat` 看 rport → 再核对常量值 → 最后才怀疑后端。
- **可用做法**：当前分支已按设备选择 `10.0.2.2:8888`（模拟器内 `ping 10.0.2.2` 通），无需再手改；若仍是旧常量，先更新到按设备选择，不要提交临时改码。API 仍超时则按本节顺序查 rport 与封面 URL 的 host。

### 4) 重启后 Asset Store 故障（认证全挂、游客不受影响）

- 症状：app 读 token 报 `TokenAssetStore: Failed to get asset geotalk_current_access: Error: The file operation failed.`（区别于正常的 `The asset is not found.`）；更强形态是 `The cryptography operation failed.`。
- 影响面：**所有需认证的请求全线 `code=10100`**——登录本身可能成功（`signin` 367ms ✓），但随后 `getToken()` 读不到 Asset 而 401 → 管理入口不渲染、需登录的页面拿不到数据。**游客态流程不受影响**（走 public 端点）。
- 排查：`hilog -x | grep -iE 'TokenAssetStore|rbac|code=10100'`——看到 `TokenAssetStore … not found/cryptography` 紧接 `响应 code=10100` 即可判定是 Asset 故障，不是账号权限或后端问题（同一账号 `curl /admin/api/v1/rbac/me` 返回 `permissions:["*"]` ✓）。
- 轻形态（`file operation failed`）：`hdc uninstall com.lsyb.social` + 重装后恢复正常（错误回到 `not found` 常态）。强形态（`cryptography operation failed`）：重装/重启均不恢复，按下面的修法处理。
- **修法**：`bm clean -n com.lsyb.social -d`（清 app 数据）不解决（登录后紧跟的认证请求仍 `code=10100`）；需更换实例的系统状态：`pkill -9 -f "$EMULATOR"` → 新建一个模拟器实例（Device Manager，旧实例保留；或备份后重置实例快照）→ `"$EMULATOR" -start <实例名>` → `hdc shell reboot` 后重设 rport。**判据**：TokenAssetStore 无报错、登录后认证请求全部 `code=0` 即修复。**根因**：坏的是**实例的系统状态**（Asset/HUKS 层），与 app 数据无关，也不是「模拟器不支持」。

### 5) 登录态可直接看文件

`/data/app/el2/100/base/com.lsyb.social/haps/entry/preferences/geotalk` 是明文 XML（`auth_accounts` / `current_user_id` / `server_base_url`，shell 用户可读）。

## 走查流程（已验证）

1. **连接**：先按「设备选择」定目标（真机优先）；`hdc list targets -v` 出现 `Connected`，后续所有命令固定 `-t <target>`（目标地址以该命令输出为准）。
2. **冷启动**：`aa force-stop com.lsyb.social` → `aa start -b com.lsyb.social -a EntryAbility`。
3. **登录**：可从「消息」Tab 的登录提示进入（角色行刷新由 auth 事件驱动，与挂载顺序无关）；坐标一律 `dumpLayout` 取 bounds 后点击，模拟器基线见 `references/coords-baselines.md`（真机坐标需重新标定）。
4. **进个人中心**：点底部「我的」Tab，然后 `uitest uiInput fling 628 2150 628 900 3500` 滚到动作行。
5. **断言**：`uitest dumpLayout -p /data/local/tmp/ui.json` 后逐节点取 text，判断「升级为完整账号」/「管理员工具台」/「设置」/「退出登录」是否存在。
6. **截图**：`snapshot_display -f /data/local/tmp/x.jpeg` → `hdc shell "cat …" > local.jpeg`（`hdc file recv` 会 hang，见下）。
7. **设置浏览锚点**：首页空态点「设置浏览位置」进地图选择器后——
   - 放锚点用 `uitest uiInput longClick <x> <y>`（长按放置；单击无效，双击是地图缩放），长按即写 `anchor_history` 偏好并触发逆地理解析；再点「设为浏览锚点」确认。**锚点模式确认后不关页**（toast「浏览锚点已设置」），需自己返回首页——切 Tab 前注意先返回，否则 Tab 点击落空；
   - 模拟器**系统地理编码无数据**：地点搜索（geocodeMultiple 走系统 geocoder）对任何关键词都返回「未找到该地点」，且锚点名只会是「未知位置」——这是模拟器环境限制，真机不受影响；历史锚点持久化在偏好文件 `anchor_history`；
   - **地图画布在模拟器空白是服务权限问题，不是渲染/模拟器问题**：地图页（附近 → 右上地图）只有顶栏/缩放/底部选点面板，画布灰白。取证命令：`hdc shell hilog -x | grep OHMapSDK`，命中 `The app does not have map permission` / `checkMapPermission:false` 即 Map Kit 未开通（AGC 侧需按调试证书指纹开通 Map Kit 服务）；与模拟器无关，真机同样会空白。此时不要继续按「marker 偏移」排查——marker 用 `iconKey` + 经纬度投影，画布不渲染就看不到任何 marker。
   - 快速体验游客的**会话 token 持久化在 Asset Store**，冷启动由 `Index.validateSessionOnColdStart` 校验并恢复 profile；判断是否有会话必须用 `HttpUtil.getToken()`（Asset）；Preferences 的 `access_token` 不参与会话判断（恒为空，会让 UI 显示未登录而 WebSocket 仍带旧 token）。**重置登录态**：`bm clean` 不清 Asset Store 里的 token，需 `hdc uninstall com.lsyb.social` 后重装；登录页邮箱/密码为自定义安全输入，`uitest uiInput inputText` 不写入，QA/管理员登录需人工输入。锚点与 AppStorage 瞬态仍可能冷启动清空，重装(-r)保留偏好但锚点需重设；暗色等偏好（`dark_mode_preference`）在 `geotalk` 偏好文件中持久化。
8. **密度/尺寸标定**：密度随实例/分辨率变化，先 `uitest dumpLayout` 取屏幕像素宽，再按设计 vp 宽反推（Pura 90 Pro 为 3.5）；dump bounds 换算 vp 用实测密度，不要想当然用 3.25/3.917（密度误算会误判骨架卡/空态过大）。

## 聊天与氛围画布回归清单

改动聊天交互（图片点按/长按、回底按钮、overlay 挂载）或页面容器/氛围画布后，按此清单端上过一遍（坐标以 `dumpLayout` 为准，基线见 `references/coords-baselines.md`）：

1. **造一条「仍在撤回窗口内」的图片消息**（图片点按/长按回归需要 `hasActions=true`；窗口 300s）：

   ```bash
   FILE=$(docker exec hotspot-postgres-1 psql -U postgres -d hotspot -t -A -c "select file_id from private_messages where type='image' order by sent_at desc limit 1;" | tr -d '\r')
   TOKEN=$(curl -s -X POST http://localhost:8888/public/v1/auth/signin -H 'Content-Type: application/json' \
     -d '{"login_id":"qa@hotspot.local","password":"Qa12345678","client_type":"app","device_id":"harmony-regression"}' \
     | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["access_token"])')
   curl -s -X POST http://localhost:8888/api/v1/private_messages/send -H "Authorization: Bearer $TOKEN" \
     -H 'Content-Type: application/json' -H "Idempotency-Key: $(uuidgen | tr A-Z a-z)" \
     -d "{\"target_user_id\":\"user_seed_sophia\",\"type\":\"image\",\"content\":null,\"file_id\":\"$FILE\",\"share_code\":null,\"reply_to_message_id\":null}"
   ```

   `Idempotency-Key` 必须是 UUID（否则 22000 格式非法）；复用既有 `chat_image` file_id 发消息是合法契约用法。

2. **图片交互**：冷启 → 消息 Tab → 点最新会话进聊天 → `dumpLayout` 取最新 `Image`（宽度 > 200 的才是气泡图）bounds：
   - 点按中心 → 应打开 PhotoPreviewPage（`1 / 1` + 关闭钮）；Back 返回；
   - 对同一图片 `uitest uiInput longClick <x> <y>` → 应弹「消息操作」（撤回/关闭）；
   - 预览页刚打开 1–2s 黑屏属图片加载中，等 2s 后再截图判定。

3. **回底按钮**：复用同一 API 发 15 条文本（内容带统一前缀便于清理）→ 冷启进聊天 → `uitest uiInput fling 1100 600 1100 1600 40`（手指向下滑 = 看更早消息）→ 右下出现回底圆钮（Stack bounds 约 `[2010,2229][2160,2379]`，以 dump 为准）→ 点击应回到最新消息、按钮隐藏。

4. **氛围画布**：依次点四个 Tab（我的/消息/附近/首页）截图，各页首屏应正常且有氛围层；PSS 采样：

   ```bash
   PID=$(hdc shell pidof com.lsyb.social | tr -d '\r')
   hdc shell "hidumper --mem $PID" | grep -m1 Total
   ```

   要复核实例数时，可临时在 `AmbientBackdrop` 的 `aboutToAppear/aboutToDisappear` 里 `console.info` 计数，`hdc shell 'hilog -x | grep "\[ambient\]"'` 观察后移除，见 `hotspot-harmony-ui/references/layout-pitfalls.md`。

5. **清理**：删除测试消息（按统一前缀或 `sent_at` 条件），`aa force-stop`，结束模拟器与 hdc。

**坑**：聊天页键盘打开时点底部 Tab 会落空（点击被输入区/键盘吃掉）——先按 Back 收起键盘或退出聊天，再切 Tab；切 Tab 后要确认页面真的切换（截图），不要只看点击命令返回成功。

## 登录/切号后的角色行刷新（与挂载顺序无关）

- `ProfilePage.aboutToAppear()` 时 `interactionEventHub.on('auth_user_changed', ...)` → 后台 `refreshAdminPrivileges()`（不阻塞 UI，结果经 `@State` 自动刷新）；`aboutToDisappear()` 注销监听。登出时先同步 `hasAdminPrivileges=false` 再走异步事件，避免登出瞬间残留上一账号的管理员行。
- 登录与「我的」Tab 挂载顺序无关：冷启 → 消息 → 登录 → 我的、或先点「我的」再从页内登录入口登录，两种路径都应得到正确角色行。
- 若管理员行不出现：先看请求有没有发（`hilog -r` 清缓冲 → 后台 `hdc shell hilog > log.txt` → 操作 → `grep -E 'rbac|ProfilePage' log.txt`），再核对服务端 `POST /admin/api/v1/rbac/me` 返回——`10200` 是「非平台管理员」业务终态（AdminOverviewPage 已与网络错误分开展示），不是 bug。

## 角色 → 动作行预期

| 角色 | 升级为完整账号 | 管理员工具台 | 设置 | 退出登录 |
|---|---|---|---|---|
| 匿名 | —（整页 LoginPromptView） | — | — | — |
| 游客 temp | ✅ | ❌ | ✅ | ✅ |
| 正式 normal | ❌ | ❌ | ✅ | ✅ |
| 管理员 | ❌ | ✅ | ✅ | ✅ |

动作行顺序：升级行在最前（仅 temp），然后 更新位置 → 设置 → [管理员工具台] → 退出登录。管理员行点击落到「管理后台」概览页（`PageNames.ADMIN_OVERVIEW`）。

## 登录流程（坐标、安全键盘与「串位」根因）

**实测可用（模拟器基线：分辨率 1256×2760、Pura 90 Pro 实例；真机分辨率/密度不同，坐标必须重新 dump 标定）**（坐标随构建会变，一律以 dump 为准，基线见 `references/coords-baselines.md`）：

1. 冷启后停在首页 → 点底部「消息」`(877, 2599)`；
2. 游客态消息页点 **「登录 / 注册」**（实测中心 `(628, 1279)`——注意不要用 `text.includes("登录")` 匹配，会命中页面文案「消息功能需要登录」而点到非按钮文字上）；
3. 登录页两个输入框按 dump 实时坐标；提交按钮文本为 **「登录」**（同页还有 tab「登录/注册」与「访客」，按坐标或出现顺序区分）；
4. 点「我的」`(1127, 2599)`，确认角色行符合预期（动作行刷新由 auth 事件驱动，不依赖挂载顺序）。

**安全键盘坑**：密码框会弹出**安全键盘**（dump 里出现「安全键盘」节点），它盖住两个输入框——这就是「两次文本拼进同一字段」的常见原因（第二次点击落在安全键盘上，焦点没变）。

**首次使用小艺输入法的向导坑**：模拟器首次聚焦输入框时弹的是**输入法首次配置 Sheet**（隐私声明 → 中文键盘布局 → 完成），不是键盘；此阶段输入命令全部被拦截，表现为「点了输入框、输入无效」。该 Sheet 属于应用窗口，uitest dumpLayout 能看到 `同意 / 同意基本模式 / 下一步 / 完成` 等 clickable 节点，按 dump 坐标走完向导再输入。向导流程可能连续出现多屏甚至重复（隐私 → 布局 → 完成 → 隐私再次弹出），未走完前不要把输入失败判成 app bug。**自动走完**：循环 `uitest dumpLayout` → 解析文本为「同意 / 下一步 / 完成」的 clickable 节点 → 取 bounds 中心点击，直到无候选（实测会重复 2 轮）；不要用固定坐标，按钮位置随屏不同。


**实测可用的登录输入流程**：

1. 点账号框 → 用 `uitest uiInput inputText <x> <y> 'uitest_admin'` 输入 → **`uitest uiInput keyEvent Back` 一次**（此时 IME 打开，Back 只关键盘 ✓）→ dump 校验仍在登录页 ✓；
2. 点密码框 → `inputText 'UiTest#12345'`（会切安全键盘）→ **`keyEvent Back` 一次**关安全键盘 → dump 校验仍在登录页 ✓ 且「安全键盘」节点消失 ✓；
3. 此时 dump 能看到两个字段分别持有 `uitest_admin` 与 `*************` ✓（值已正确分离），再点「登录」。

**提交按钮的正确点法**：登录表单默认在**折叠线以下**，dump 只含可见节点，所以要先 `fling` 往上滚一次，再从 dump 里按特征找按钮（`clickable=true` + `w>600` + `h>120` + `cy>1200`）；实测按钮 `(628,2442)`，点它确实触发提交。

**「账号/密码串位」的根因 = 自动化 stale 坐标（不是 app bug）**：`uitest uiInput inputText <x> <y> <text>` 会**先按 (x,y) 点一下**再输入；键盘弹出后窗口上移，原先的输入框 y 坐标此时落在**键盘按键**上——那一下会先敲进一个字符，再输入文本（实测会出现 `tUiTest#12345`，多出的 `t` 就是落点处键盘键）。

- **复现实验**：密码框输入 `abc`（3 字符）→ dump 显示 `****`（4 个）；先点输入框、**重新 dump 取键盘弹出后的实时坐标**再 inputText，`abc` → `***`（正好 3 个）。
- **正确用法（已跑通）**：点输入框 → dump 取**当前**输入框坐标 → `inputText` 用该坐标 → `Back` 收键盘。每次键盘开合后窗口坐标都会变，**不能复用键盘前的坐标**。
- **纪律**：任何「输入串位 / 多字符 / 少字符」的端上现象，先用「输入 N 字符 → dump 看长度/掩码位数」做自证；长度不对先查坐标与键盘，再考虑 app 缺陷。
- `keyEvent Back` 只有在 **IME/安全键盘打开时**才安全（只关键盘）；键盘未开时它等于导航后退，连按两次会退出应用。每次 Back 后都要 dump 校验页面没变。

## Map Kit 地图验收（模拟器/真机）

地图画布空白时，**先看 hilog 再归因**：

```bash
hdc -t <target> shell hilog -x | grep -iE 'OHMapSDK|map permission'
```

关键行：

- `OHMapSDK_PermissionChecker: permission is granted: false` + `OHMapSDK_Mapview: The app does not have map permission` → 身份/权限校验失败；
- `onMapLoadedCallBack.status unpdate` → 地图已加载成功。

**首要排查：装的是不是「已签名 HAP」**。clean 构建产物有两个包：

- `entry/build/default/outputs/default/entry-default-signed.hap`（带签名，真机/地图必须用这个）；
- `entry-default-unsigned.hap`；`entry-default.hap` 在 clean 构建后可能是 unsigned 副本。

模拟器**接受未签名包**（普通页面都能跑），但 Map Kit 身份校验会失败（`permission is granted: false`，瓦片请求 `no map permission`）；改装 signed HAP 后同一模拟器立即 `permission is granted: true`、地图正常渲染。真机则直接拒装 unsigned（`error: no signature file`），签名不一致时 `install sign info inconsistent`，需先 `uninstall` 再装 signed。

**AGC 前置条件**：地图服务需在 AGC 开通，且证书/Profile 必须在开通后生成（先签名后开通会一直白屏）；开通后生效可能需要等待（官方 FAQ 称最长 24 小时）。真机已验证：signed HAP + 已开通服务 → 瓦片正常。

**marker 锚定验收（对照「marker 固定在屏幕中心 / 缩放漂移」类 bug）**：

1. 地图页点「将地图中心设为浏览锚点」→ 锚点 pin 出现在地图中心；
2. 平移地图 → pin 必须随地图移动（若始终钉在屏幕中心即为 bug）；
3. 点 `+`/`-` 缩放 → pin 必须绑定同一地理要素（相对路名/POI 不漂移）。

App 端 marker 由 `@kit.MapKit` 的 `MapMarker(latitude, longitude)` 渲染，天然按地理坐标锚定；Web 端对应回归测试：

```bash
cd frontend && bunx vitest run src/components/map/__tests__
```

（含 `MapCanvas.zoom-anchor` / `wheel` / `pinch` / 投影与 GCJ 纠偏；项数以该 vitest 输出的 Tests 行现取，不写死。）

**真机无线调试**：`hdc tconn <手机IP>:<端口>` 后 `hdc list targets -v` 应出现 `<IP>:<端口> TCP Connected`；安装/截图/uitest 均用 `hdc -t <IP>:<端口>`。真机有可用输入法，`uitest uiInput text` 可正常注入中文（模拟器首次输入会弹小艺输入法隐私弹窗，可能反复出现）。

## 陷阱与纪律

### 走查铁律：截图与 dumpLayout 必须**同一次调用**获取

用截图目测判断布局位置时极易与 dumpLayout 的坐标不一致——两次命令之间页面可能仍在滚动/重排（尤其刚 fling 过或有入场动画）。反例：动态详情长文「行高没生效」、首页空态卡片「偏上」、消息页「最近」标签 x 值这类误判，根因都是截图与 dump 处于不同滚动位置。

**正确做法**：把 dumpLayout 与 snapshot_display 放进**同一条 shell 命令**，且**先 dump 后截图**（两者之间不插入任何滚动/点击）：

```bash
hdc shell uitest dumpLayout -p /data/local/tmp/x.json
hdc shell "cat /data/local/tmp/x.json" > /tmp/x.json
hdc shell snapshot_display -f /data/local/tmp/y.jpeg
hdc shell "cat /data/local/tmp/y.jpeg" > shot.jpeg
```

**判定位置类问题只信 dumpLayout 的坐标**（布局树真值），截图只用于看观感（层级/密度/配色）；两者冲突时以 dumpLayout 为准。

### 其他实测坑

- **`hdc file recv` 从模拟器拉文件会 hang 到超时**（exit=124）→ 改用 `hdc shell "cat /data/local/tmp/x.jpg" > local.jpg`（字节一致）。
- **滚轮/拖拽不滚动 ArkUI 列表**：`uinput -M -s`、`uinput -M -g` 实测无效，`uinput -T -g` 报「wrong number of parameters」；滚动一律 `uitest uiInput fling`。
- **软键盘弹出后原坐标失效**（窗口上移）：先收键盘或重新 dumpLayout。
- **`uitest uiInput click` 坐标越界会静默点空**（不报错），必须用 bounds 中心点。
- **临时账号 token 时效短**：「快速体验」的临时账号 token 约 30 分钟内失效；跨轮走查（间隔 >30min）后应用回到「个人中心需要登录」态，需重新 快速体验 → 开始体验。走查批次尽量在同一时效窗口内完成；「开始体验」按钮坐标每次以 dump 定位（弹层出现位置稳定在 y≈2358，但勿硬编码——在 2255 会点空）。
- **首启会弹定位权限框**：文本「允许"GeoTalk"访问你的位置？」，「仅使用期间允许」中心 ≈ `(628,1964)`（bounds `[432,1931][824,1997]`）。不处理会挡住所有页面断言（dump 只有弹窗节点）；授权后不影响后续 Tab 走查（模拟器定位本身仍不可用）。
- **偶发「整页空白」= 应用瞬时坏状态，不是模拟器限制**：恢复手段 `aa force-stop` → `aa start` 冷启。**反模式**：只用 `dumpLayout`（无障碍树）判空、不截图——页面可能「页头渲染正常、内容区全空」，dump 里同样有文本，只看节点数会把坏页面误判成正常页。**判断页面是否正常一律用 `snapshot_display` 截图复核**。
- **页面只渲染页头、内容区全空 → 先查 ArkUI 裸 `{ }` 块**：块内 `.layoutWeight(1)` 不生效 → 容器高度塌陷 → 内部 WaterFlow/List 高度为 0。修法/判定见 skill `hotspot-harmony-ui`「审计基线与布局陷阱（指针）」列出的 ArkUI 陷阱明细（dump 节点数：本例页头 10 → 正常时 52）。
- **系统分享面板在模拟器上必然失败（不是 bug）**：分享按钮走 SystemShareService.shareText → context.startAbility（action=ohos.want.action.sendData, type=text/plain），模拟器未安装任何可处理 share 的应用，返回 code:16000019（No matching ability is found），系统弹出「暂无可用打开方式」对话框。验证：点分享后执行 hdc shell hilog -x 并 grep SystemShareService/ShareActionHelper，应见「分享失败: {code:16000019}」；真机有微信/备忘录等目标时正常出系统面板。走查分享时不要据此判页面 bug，记录为环境限制即可。
- **常见无害日志**：`智能服务初始化失败 … 15100003` 每 10s 重试、定位恒失败 `3301100 The location switch is off`——属模拟器环境常态，与页面渲染无因果关系。
- **纪律**：**只有 dump 确认当前是推入页（有返回入口）时才按 `keyEvent Back`**——在「点了没反应」的页面（如游客态通知）按 Back 等于退到上一页/退出应用，实测直接退回桌面（随后所有点击都落在桌面上）。

## 走查脚本（避免每次从零写，坑已内置）

`scripts/walk.py`（本 skill 目录下）提供最小工具集：`dump()/nodes()/texts()/find()/inputs()/buttons()/tap()/input_text()/fling()/back()/snapshot()`，可直接 import 复用；也可命令行快速点击：

```bash
python3 ~/work/hotspot/.agents/skills/hotspot-harmony-device-verify/scripts/walk.py 附近
```

脚本注释里固化了本文所有坑（坐标取自 dump、每步校验、Back 只在键盘打开时按、安全键盘、按钮在折叠线下先 fling）。

## 免登录可达页面与顶栏坐标

顶栏动作按钮坐标、免登录与需登录页面清单见 `references/coords-baselines.md`。游客态「通知」点之无反应；首页没有「地图/选点」入口（见 `references/coords-baselines.md`），不要当走查项。

## references

- `references/coords-baselines.md`：登录/顶栏/定位弹窗实测坐标、免登录与需登录页面清单、换算基线。

## 真机接入补充（BRA-AL00 / API 26 实测）

- **图片必须 rport**：真机 API 走宿主局域网 IP，但封面/媒体是后端持久化的 S3 预签名 URL，host 恒为
  `127.0.0.1:8888`。未执行 `hdc -t <target> rport tcp:8888 tcp:8888` 时 feed/搜索封面全部空白；
  转发后恢复。判据：`hdc -t <target> fport ls` 出现 `tcp:8888 tcp:8888 [Reverse]`；
  转发不随设备重启恢复，装机/重连后先补。
- **`uitest screenCap` 输出 PNG**：即使文件名写 `.jpeg`，实际字节是 PNG；按扩展名读取会被图片工具拒绝，
  `cp xx.jpeg xx.png` 后再查看/上传。
- **密码框的系统「密码保险箱」**：真机点密码框可能弹出系统密码保险箱/生物识别安全层
  （dump 可见「密码保险箱」「未识别成功」，该窗口受保护、截图全黑），此时 `uitest uiInput text` 写不进去。
  邮箱/账号字段可直接用 `uitest uiInput text` 注入；密码需人工在设备上输入，或先关闭密码保险箱自动填充。

- **真机与宿主同网段但 LAN 直连可能被 AP 隔离挡住**：实测设备 `192.168.3.90`、宿主 `192.168.3.200` ——
  ping 不通，且**后端日志里没有设备发来的请求**（app 日志只见「HTTP请求」发出）。此时只能走 hdc `rport`（USB 隧道）。
- **设备侧 8888 被占用时 rport 会失败**（报「8888 端口监听失败」）→ 换设备侧端口：
  `hdc -t <target> rport tcp:18888 tcp:8888`（返回 `Forwardport result:OK`），
  并把 `AppConstants` 的 `DEV_SERVER` / `DEV_WEB_SERVER` 临时指向 `http://127.0.0.1:18888` 重建 HAP 安装
  （**临时改码，勿提交**）。判据：`hilog -x | grep A0FF` 出现 `HTTP请求: POST …/auth/guest` 且后端日志有对应 200。
- **`uitest dumpLayout` 的 JSON 文本在 `attributes.text`**（不是节点顶层 `text`）；按顶层解析会得到 0 个文本节点，
  误判成「页面空白 / 系统弹窗挡住」。逐节点取 `attributes.text` 才对。
- **真机上 `hdc file recv` 可用且快**（实测 34ms / 9.1MB/s）；`hdc shell cat` 拉 JPEG 会**截断**
  （`image file is truncated (46 bytes not processed)`）→ 真机图片一律 `file recv`（模拟器相反：file recv 会 hang、用 cat）。

## 媒体（封面/头像）加载不出来：先查端口转发，不是网络也不是 Coil（2026-12-27 实测）

**症状**：模拟器上首页信息流、群组封面**只出首字占位 / 浅色底**，真实图片一张不出；同账号在
Web / 安卓模拟器上正常。**API 请求照常成功** —— 这是「接口通 ≠ 图片通」，别误判为客户端渲染缺陷。

**根因**：**模拟器没有到本机 dev 栈的端口转发**。`hdc -t <target> fport ls` 返回 `[Empty]` →
模拟器内 `127.0.0.1:8888` 指向模拟器自身，不是宿主机的 dev 网关；而**媒体 URL 由后端按请求来源
下发为回环地址** → 设备侧取不到媒体。

**修复（一条命令）**：

```bash
hdc -t <target> rport tcp:8888 tcp:8888    # 设备 8888 → 宿主 8888
hdc -t <target> fport ls                    # 期望：tcp:8888 tcp:8888  [Reverse]
```

注意 `fport` 与 `rport` 的方向相反：`fport localnode remotenode` 是「本地监听 → 远端设备」，
本机 8888 已被 dev 网关占用时会报 `TCP Port listen failed at 8888`；**要的是「设备 → 宿主」，用 `rport`**。
修复后同一台模拟器的真实图片立即恢复。

安卓侧是同一问题的另一半：用 `adb reverse tcp:8888 tcp:8888`（Mac adb 真机 / `win-adb` 模拟器通用）。
**两端都不配转发都会退化成「图片全挂而 API 照通」**，排查时先看转发表，再谈网络。
