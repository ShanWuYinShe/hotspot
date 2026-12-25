#!/usr/bin/env bash
# Android 端走查前置检查：设备必须具备可用网络。
#
# 根因（C119 实测）：测试真机 Wi-Fi 关闭 + 无 SIM 卡 + 无默认路由时，
# Coil 2.7 的 NetworkObserver 判定离线后**不发起任何图片请求** → 头像 / 封面
# 全部渲染首字占位回退（首页瞬间卡走文字优先海报）；而 API 请求照常成功（走
# 127.0.0.1 回环 + adb reverse，不依赖设备网络），于是「接口通 ≠ 图片通」，
# 实拍无法证明真实图片渲染。
#
# 用法：scripts/check-android-device-network.sh [serial]
# 退出码：0 = 有可用网络（可做含图片的走查）
#         2 = 设备无可用网络（必须先连 Wi-Fi / 移动数据）
#         3 = 环境问题（找不到 adb / 无在线设备）
set -uo pipefail

ADB="${ADB:-$HOME/Library/Android/sdk/platform-tools/adb}"
SERIAL="${1:-}"

if [ ! -x "$ADB" ]; then
  echo "找不到 adb：${ADB}（可用 ADB=/path/to/adb 覆盖）" >&2
  exit 3
fi

if [ -z "$SERIAL" ]; then
  SERIAL=$("$ADB" devices | grep -w device | grep -v "^List" | head -1 | cut -f1)
fi
if [ -z "$SERIAL" ]; then
  echo "没有在线设备（adb devices）" >&2
  exit 3
fi

echo "设备：$SERIAL"
DEFAULT_NET=$("$ADB" -s "$SERIAL" shell dumpsys connectivity 2>/dev/null | grep -m1 "Active default network" | cut -d: -f2- | tr -d "[:space:]")
WIFI_STATE=$("$ADB" -s "$SERIAL" shell dumpsys wifi 2>/dev/null | grep -m1 "Wi-Fi is" | sed "s/^ *//")
DEFAULT_ROUTE=$("$ADB" -s "$SERIAL" shell ip route 2>/dev/null | grep -m1 default || true)

echo "Active default network: ${DEFAULT_NET:-none}"
echo "Wi-Fi: ${WIFI_STATE:-unknown}"
echo "默认路由: ${DEFAULT_ROUTE:-none}"

if [ -z "$DEFAULT_NET" ] || [ "$DEFAULT_NET" = "none" ]; then
  echo "判定：设备无可用网络 → Coil 离线不发图请求，头像 / 封面只会是首字占位回退，实拍不能证明真实图片渲染。" >&2
  echo "处置：adb shell svc wifi enable（已保存网络会自动重连）或恢复移动数据；走查规程见 skill hotspot-android-device-verify。" >&2
  exit 2
fi

echo "判定：设备具备可用网络，可进行含图片的端上走查"
exit 0
