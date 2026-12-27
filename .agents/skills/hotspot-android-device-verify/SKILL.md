---
name: hotspot-android-device-verify
description: hotspot Android 端实测流程（真机优先、模拟器兜底）：设备选择判据、Windows 原生 AVD（win-adb）启动、adb reverse 联调（含平台限定的 10.0.2.2 可达判据）、登录与页面走查（uiautomator dump + input + screencap）、走查前置网络检查（设备无网络 → Coil 不发图 → 头像/封面只呈现首字占位）、造数与清理。触发：需要在 Android 真机/模拟器上安装运行 hotspot Android 客户端并截图走查；验证 androidapp 某页面 UI（首页/详情/评论/我的/设置）；排查模拟器网络不通、请求超时、登录失败；排查真机图片不加载、头像只显示首字占位（先查设备网络）；需要端上复现设计稿契约。
---

# hotspot Android 端实测（真机优先 + 模拟器兜底；emulator + adb + uiautomator）

> 通用 adb/emulator/JDWP 行为见用户级 skill `android-emulator-debug`；本文件只记 hotspot 项目专属事实与实测流程。
> **环境类结论必须附验证方式（命令/取数口径）+ 复现步骤，沿用前先证伪一次**（项目 AGENTS.md「环境类结论必须可复现」）。

## 设备选择（真机优先，模拟器兜底）

先枚举已连接设备，优先用「符合条件的真机」；没有合格真机才用模拟器。通用枚举与授权流程见用户级 skill
`android-emulator-debug`（`unauthorized`/`offline` 不算设备，真机授权要在设备屏幕上点「允许 USB 调试」），
本节只写 hotspot 的判据与命令。

```bash
ADB="$HOME/Library/Android/sdk/platform-tools/adb"
$ADB devices -l     # 真机候选：状态 device 且 serial 不以 emulator- 开头；多设备时所有命令固定 -s <serial>
SERIAL=<serial>
$ADB -s "$SERIAL" shell getprop ro.build.version.sdk     # 需 ≥ minSdk（现查 androidapp/app/build.gradle.kts）
$ADB -s "$SERIAL" shell getprop ro.product.cpu.abilist   # ABI 清单（与 APK 的 native-code 比对）
$ADB -s "$SERIAL" shell getprop ro.product.model         # 型号（走查记录/PR 证据必须写）
$ADB -s "$SERIAL" shell getprop ro.build.version.release # 系统版本（与型号一起记录）
```

- 形态/能力按本次目标判断：普通页面 UI 走查手机真机即可；相机/相册/系统分享/定位/传感器等需真实硬件的项优先真机。
- APK **含** native 库：`libandroidx.graphics.path.so`（AndroidX `androidx.graphics:graphics-path` 依赖带入），
  覆盖 `arm64-v8a`/`armeabi-v7a`/`x86`/`x86_64`（`aapt2 dump badging <apk> | grep native-code` 现查）；
  **源码无 `abiFilters`/NDK 声明、`app/src` 无 `.so` 不代表 APK 无 native 库**。常见真机 ABI 不构成门槛，
  新增 native 依赖后按 APK 的 `native-code` 与设备 `ro.product.cpu.abilist` 比对。
- 数据安全：不擅自卸载/清数据/改系统设置；用户日常机涉及这些操作前先征得同意。
- 无合格真机 → 用下文 `HotSpotPhone` AVD 兜底，并在走查记录/PR 写明原因（未连接 / 未授权 / API 不符 / 形态不符 / 需隔离数据）。
- **本文件的 1080×2400 布局坐标、`10.0.2.2` 可达判据、AVD 设备档经验均为模拟器基线**（连接超时的结论仅适用于 macOS 本机 AVD，Windows 原生 AVD 未复核、按「网络联调」现测）；真机分辨率/密度/系统版本不同，
  坐标必须重新 `uiautomator dump` 标定，模拟器结论不得当作真机结论（反之亦然）。
- 后文所有 `adb` 命令按设备替换前缀：真机/多设备一律 `$ADB -s "$SERIAL"`；Windows AVD 一律 `~/.local/bin/win-adb -s emulator-5554`（**不能省成 Mac adb**，两边 adb server 不互通）。

## 项目事实（唯一维护处）

| 项 | 值 |
|---|---|
| applicationId / 入口 Activity | `com.hotspot.app` / `.MainActivity` |
| 调试后端 | dev compose 网关 `http://127.0.0.1:8888`（nginx；Mac 侧由 `win-hotspot-tunnel` 转发到 WSL 栈，无隧道则无 8888） |
| 端内基址 | 默认 `http://10.0.2.2:8888`（QEMU 模拟器语义，Windows AVD 指向 Windows 宿主）；联调固定用 `adb reverse` + `-PHOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888` 覆盖构建（真机/模拟器同一套） |
| 走查账号 | `qa@hotspot.local` / `Qa12345678`（seed 普通用户；`moment_seed_01` 自带评论供评论区走查） |
| 造数 | 主库；用 `client_type=web` 身份 curl 造评论，避免影响设备内的 App 会话 |
| 截图 / dump 落盘 | `.workwork/android-verify/`（任务收尾删除） |
| AVD（无合格真机时的兜底） | Windows 原生 AVD `HotSpotPhone`（**`pixel_2` 设备档**，1080×2400/420dpi，API 36 x86_64；无挖孔），Mac 侧统一用 `~/.local/bin/win-adb` 操作 |

## 环境准备（模拟器兜底路径：Windows 原生 AVD）

本机 Mac 不再跑 Android 模拟器：AVD 在 Windows（`<HOST_IP>`），SDK 在
`C:\Users\liyou\dsh\android`，Mac 侧经 `win-adb`（SSH 隧道 `127.0.0.1:15037` → Windows `5037`）操作。
本机 `adb`（`$HOME/Library/Android/sdk/platform-tools/adb`）只留给 Mac 真机，**不要**对 Windows AVD 用本机 adb。

### 启动与等待 boot（仅在无合格真机时）

```bash
# Windows 计划任务启动（interactive 模式，断开 SSH 也不停；要求 liyou 保持 Windows 登录）
ssh liyou@<HOST_IP> 'schtasks /Run /TN AndroidEmulatorHotSpotPhone'

~/.local/bin/win-adb devices -l
~/.local/bin/win-adb -s emulator-5554 shell getprop sys.boot_completed   # 轮询到 1 即 boot 完成
```

- 无人登录 Windows 时任务不会真正拉起模拟器；先让用户登录或手动运行该计划任务。
- AVD 规格（`pixel_2`、1080×2400/420dpi、API 36 x86_64）以 Windows 侧 `config.ini` 为准；改 `hw.lcd.*`
  后必须重启模拟器，旧实例未退会拿不到 AVD 锁。
- **设备档不要用 `pixel_7`**：其挖孔 cutout 会让系统把状态栏高度报成 136px（52dp），而 `-no-window` 又不渲染
  可见挖孔——截图会表现为「顶部安全区过大」的假象（App 本身是按系统 inset 布局的）。判据：
  `~/.local/bin/win-adb -s emulator-5554 shell dumpsys window | grep "type=statusBars frame"` 应为
  `[0,0][1080,63]`（24dp）；若为 136 则 AVD 档位不对。
- Windows 侧同一时间只跑一个 Android AVD；用
  `ssh liyou@<HOST_IP> 'schtasks /Query /FO CSV | findstr /I AndroidEmulator'` 确认是否已有实例；
  内存按 Windows 15.9GB 与 AVD 2048（`hw.ramSize=2048`，2GB）计（另见 `android-emulator-debug` skill）。

#### Windows AVD 的三个环境坑（2026-12-27 实测，均可复现）

1. **`win-adb` 需要 `WIN_HOST`**：其余 `win-*` 脚本（`win-docker` / `win-harmony` / `win-status`）都带默认值
   （`liyou@192.168.2.3`），唯独 `win-adb` 的 `HOST=${WIN_HOST:-}` 为空 → 直接报「未设置 WIN_HOST」。
   用法：`export WIN_HOST=liyou@192.168.2.3`（地址见 `~/work/dogod/notes/remote-host-address.md`，本地不入库）。
2. **模拟器默认路由缺失 → Android 判定离线**：Windows AVD 起后 `ip route` 只有 `10.0.2.0/24 dev eth0`（**无 default 路由**），
   此时 `dumpsys connectivity | grep 'Active default network'` = **`none`**，而 10.0.2.2 仍可 ping
   → **「能 ping 通 ≠ Android 认为有网」**。后果按硬前置：Coil 的 `NetworkObserver` 判定离线时**不发任何图片请求**，
   头像 / 封面只渲染首字占位 → 实拍无效。修法（需 root）：
   ```bash
   ~/.local/bin/win-adb -s emulator-5554 root
   ~/.local/bin/win-adb -s emulator-5554 shell 'ip route add default via 10.0.2.2 dev eth0'
   ~/.local/bin/win-adb -s emulator-5554 shell 'dumpsys connectivity | grep "Active default network"'  # 期望 100
   ```
3. **`adb root` 会重启 adbd 并清空 `adb reverse`**：root 之前设好的反向转发全部失效，必须**在 root 之后重设**，
   否则 App 报「网络连接失败」（截图表现是首页空态 + 重试按钮，**不是真断网**，别误判为客户端缺陷）。
   正确顺序：`adb root` → 加 default 路由 → `adb reverse tcp:8888 tcp:8888` → 再启动 App。

#### 输入法：整串 `input text` 会丢字符

`adb shell input text 'qa@hotspot.local'` 实测得到 `qa@hotst.lol`（丢字符）/ `qahotpo.local`（丢 `@`）——
分多次调用会各自新建 adb 连接、与 Compose 文本框抢输入。**可靠写法：单次 adb 会话内逐字符输入**：

```bash
~/.local/bin/win-adb -s emulator-5554 shell 'for c in q a @ h o t s p o t . l o c a l; do input text "$c"; sleep 0.25; done'
```

## 网络联调（真机走 Mac adb；Windows AVD 走 win-adb）

**平台限定**：`10.0.2.2` 连接超时是 **macOS 本机 AVD**（API 36 arm64）的基线，不是通用结论；模拟器已默认迁
Windows 原生 AVD，该结论未在 Windows AVD 上复核，**不要断言必超时**。Windows AVD 现测命令：

```bash
~/.local/bin/win-adb -s emulator-5554 shell 'nc -z -w 3 10.0.2.2 8888; echo $?'
~/.local/bin/win-adb -s emulator-5554 reverse tcp:8888 tcp:8888
```

无论哪一端，**shell 连通性都不能作为端内可达判据**：端内可达看 `docker logs --since 60s hotspot-nginx-1 |
grep -E 'POST /(public|api)/v1'` 是否出现请求 + 截图是否出现真实数据（首页信息流、详情评论列表）。macOS AVD
基线复现：默认基址构建安装 → 登录页提交 → nginx 无访问日志。

### 走查前置：设备必须具备可用网络（否则图片实拍无效）

**判据**：`adb -s <SERIAL> shell dumpsys connectivity | grep "Active default network"` **不得为 `none`**；
或直接跑前置脚本（无网络 exit 2 / 有网络 exit 0 / 环境问题 exit 3）：

```bash
scripts/check-android-device-network.sh <SERIAL>
```

**为什么是硬前置**：Coil 2.7 的 `NetworkObserver` 在设备判定离线时**不发起任何图片请求** → 头像 / 封面
只会渲染「首字占位」回退（首页瞬间卡走文字优先海报），实拍**不能**证明真实图片渲染；而 API 请求照常
成功（走 `127.0.0.1` 回环 + adb reverse，不依赖设备网络），于是「接口通 ≠ 图片通」，极易误判成渲染缺陷。

**症状对照**：设备无网络 → 远程 nginx 访问日志中该设备的媒体路径请求数恒为 **0**（同期 API 请求正常）；
恢复网络后同一页面 3 分钟内出现 17 次（封面 200 / 头像 200 / `/public/v1/media/avatars/...` 302）。
实测真机 YAL-AL50（`WQCDU20414003234`）根因 = Wi-Fi 关闭 + 无 SIM 卡 + 无默认路由。

**处置**：`adb shell svc wifi enable`（已保存网络会自动重连）→ `wlan0 inet 192.168.0.104/24`、
`Active default network: 100` → 图片正常加载；或恢复移动数据。USB 直连且不联 Wi-Fi 的真机尤其容易踩。
联调固定走反向转发：

```bash
# 真机（Mac adb）：设备重启/重连、adb server 重启后需重设
$ADB -s "$SERIAL" reverse tcp:8888 tcp:8888
# Windows 原生 AVD
~/.local/bin/win-adb -s emulator-5554 reverse tcp:8888 tcp:8888

cd androidapp
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" \
ANDROID_HOME="$HOME/Library/Android/sdk" \
./gradlew --no-daemon assembleDebug testDebugUnitTest \
  -PHOTSPOT_DEBUG_BASE_URL=http://127.0.0.1:8888

# 安装/拉起：真机用 "$ADB -s $SERIAL"，Windows AVD 用 ~/.local/bin/win-adb -s emulator-5554
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am force-stop com.hotspot.app
adb shell am start -W -n com.hotspot.app/.MainActivity
```

## 安装、拉活、截图

下文 `adb` 按设备替换前缀：真机 `$ADB -s "$SERIAL"`，Windows AVD `~/.local/bin/win-adb -s emulator-5554`。

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -W -n com.hotspot.app/.MainActivity
adb exec-out screencap -p > "$PWD/.../shot.png"        # 用绝对路径，避免落到奇怪 cwd
adb shell uiautomator dump /sdcard/ui.xml && adb pull /sdcard/ui.xml /tmp/ui.xml
```

## 走查流程（登录 → 页面）

1. **登录**：`uiautomator dump` 取 `EditText` bounds → `input tap` 聚焦 → `input text`；
   逐框「点 → 输 → `input keyevent 4` 收键盘」再点下一个框（键盘弹起会移动控件，沿用旧坐标会点到上一个框）。
   提交按钮取 dump 中 `text="登录"` 且 y 最大者的中心点；点击后等 10s 再截图（成功进首页，失败在按钮下方出红字错误）。
2. **底部导航**：坐标一律从 dump 取——模拟器基线里底部 tab 行在 `y≈2285`（1080×2400），拍脑袋用内容区坐标会点进卡片；真机按自己的 dump 坐标。
3. **页面入口**：首页卡片按文本定位（如「云龙湖的落日把水面染成金色」）取节点 bounds 中心点击；
   详情页滚到评论区：`adb shell input swipe 540 2000 540 800 300`。
4. **断言以截图为准**：方案 B 评论区的导引线、作者微徽章、回复头「回复 @昵称」、docked 输入条与键盘避让
   都要截图确认；dump 只能证明存在节点，页头正常而内容区空时 dump 也会显示文本。

## 造数（主库，不 reset seed）

```bash
BASE=http://localhost:8888
# 用 web 身份登录，避免挤掉模拟器内的 App 会话
curl -s -c /tmp/c.txt -X POST "$BASE/public/v1/auth/signin" -H 'Content-Type: application/json' \
  -d '{"login_id":"qa@hotspot.local","password":"Qa12345678","client_type":"web","device_id":null}'
curl -s -b /tmp/c.txt -X POST "$BASE/api/v1/comments/create" -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $(uuidgen | tr 'A-Z' 'a-z')" \
  -d '{"moment_id":"moment_seed_01","content":"端上验证评论","parent_id":null,"mentions":[]}'
```

## 清理（收尾必做）

```bash
# Windows 原生 AVD：必须用 Windows adb 停止（Mac adb 的 emu kill 因 console token 不一致会失败）
ssh liyou@<HOST_IP> '"C:\Users\liyou\dsh\android\sdk\platform-tools\adb.exe" -s emulator-5554 emu kill'
~/.local/bin/win-adb -s emulator-5554 reverse --remove-all
$ADB -s "$SERIAL" reverse --remove-all         # 真机（仅真机走查时执行）：清反向转发
pgrep -fl 'GradleDaemon|KotlinCompileDaemon'   # 应为空（构建一律 --no-daemon）
rm -rf .workwork/android-verify                # 截图 / 布局 dump 属中间产物
```

真机走查的截图/布局 dump 与模拟器不同尺寸，断言以该设备截图为准；真机不执行 `emu kill`。

## 聊天输入框点击：底部导航区坐标陷阱

聊天页输入栏紧贴系统导航区，`uiautomator dump` 的 `EditText` 边界常落在屏幕最底部
（例如 1080×2340 设备上为 `[204,2179][840,2232]`）。此时：

- `adb shell input tap` 落在该框下部（y≈2225）可能被系统手势导航区吞掉，表现为「点了输入框但不聚焦、键盘不弹」，
  **不是客户端 bug**；
- 先确认前台是 hotspot 且处于聊天页：`dumpsys window | grep mCurrentFocus` 应为
  `com.hotspot.app/.MainActivity`；坐标走查期间 `keyevent 4` 多次容易退到桌面/短信等系统应用，
  在错误 App 上点击会得到完全无关的 `EditText`（曾出现 `com.android.mms`），据此判断「输入框坏了」是误判；
- 可靠做法：按 dump 边界取**顶部 10–20px** 点击（如 y≈2185），或先点输入框再用
  `uiautomator dump` 查该 `EditText` 的 `focused` 属性；
- IME 是否弹出以 `dumpsys input_method | grep mInputShown` 为准；焦点与 IME 可见性可能短暂不同步；
- 用 `input text` 前先确认输入框已聚焦，否则字符会进入其它应用（例如系统短信搜索框）。
