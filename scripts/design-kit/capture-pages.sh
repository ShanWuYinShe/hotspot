#!/bin/bash
# 重新捕获 Web 端 390×844 页面截图到 .workwork/design-kit/pages。
# 前置：docker compose 本地环境已启动（http://localhost:8888），浏览器已有登录态（QA/管理员）。
# 登录态存放在 --profile 指定的持久 profile（默认 ~/.agent-browser/profiles/main，可用 CAPTURE_PROFILE 覆盖）。
# 用法：bash scripts/design-kit/capture-pages.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/.workwork/design-kit/pages"
mkdir -p "$OUT"

AB_BIN="${AB:-${AGENT_BROWSER_BIN:-agent-browser}}"
SESSION="${CAPTURE_SESSION:-hotspot-capture-pages-$$}"
PROFILE="${CAPTURE_PROFILE:-$HOME/.agent-browser/profiles/main}"
ab() { "$AB_BIN" --profile "$PROFILE" --session "$SESSION" "$@"; }
cleanup() { ab close >/dev/null 2>&1 || true; }
trap cleanup EXIT

ab open http://localhost:8888 >/dev/null 2>&1
ab set viewport 390 844 >/dev/null 2>&1
ab set media light >/dev/null 2>&1
ab wait 1200 >/dev/null 2>&1

capture() {
  local route="$1"
  local name="$2"
  ab open "http://localhost:8888$route" >/dev/null 2>&1
  ab wait 1400 >/dev/null 2>&1
  ab screenshot "$OUT/web-$name.png" >/dev/null 2>&1
  echo "captured web-$name.png"
}

capture / home
capture /nearby nearby
capture /nearby/people nearby-people
capture /nearby/moments nearby-moments
capture /nearby/groups nearby-groups
capture /messages messages
capture /notify notify
capture /me me
capture /settings settings
capture /search search
capture /me/edit me-edit
capture /me/relationships relationships
capture /me/moments my-moments
capture /me/groups my-groups
capture /me/reports my-reports
capture /map map
capture /groups/group_seed_1 group-detail
capture /moments/moment_seed_01 moment-detail
capture /users/user_seed_lumos user-profile
capture /admin admin

cleanup
trap - EXIT
echo "done: $(ls -1 "$OUT" | grep -c '^web-') web screenshots"

