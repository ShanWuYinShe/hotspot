#!/usr/bin/env bash
# HotSpot 压图文字对比度门禁（真实照片 + 遮罩合成后实测，低于阈值即失败）。
#
# 为什么需要：axe 的 color-contrast 规则合成不了「图片 + 兄弟遮罩」，压图文字长期是盲区
#（docs/frontend-ui-audit.md Round 19：「媒体压字层豁免(color-contrast): 0 节点」）。
# 本脚本按真实渲染链路复算：照片像素（object-fit 映射）→ 逐层叠加遮罩渐变 → 与文字色算对比度。
#
# 前置：dev 环境已启动且已执行 ./scripts/seed-dev.sh；已安装 agent-browser。
# 登录：QA_LOGIN_ID（默认 qa@hotspot.local）/ QA_PASSWORD（默认 Qa12345678）真实登录，见 qa-common.sh。
#
# 用法：
#   bun run audit:overlay
#   bun run audit:overlay -- --base http://localhost:8898 --limit 3
#   bun run audit:overlay -- --pages /,/groups/group_seed_1
# 参数：--base <url> --session <name> --pages <csv> --limit <n> --help
# 阈值：普通文字 ≥4.5:1；大字号（≥24px，或 ≥18.66px 且 ≥700 字重）≥3:1（WCAG 2.2 SC 1.4.3）。
# 输出：<仓库根>/.workwork/browser-check/overlay-<时间戳>/（report.jsonl + summary.txt + raw/）
# 退出码：存在低于阈值的压图文字、页面加载失败 → 1。

set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/lib/qa-common.sh"
find_ab
find_node

BASE="${OVERLAY_BASE:-http://localhost:8888}"
SESSION="${OVERLAY_SESSION:-hotspot-audit-overlay-$$}"
LIMIT=0
PAGES_CSV=""
while [ $# -gt 0 ]; do
  case "$1" in
    --base) BASE="${2:-$BASE}"; shift ;;
    --session) SESSION="${2:-$SESSION}"; shift ;;
    --pages) PAGES_CSV="${2:-$PAGES_CSV}"; shift ;;
    --limit) LIMIT="${2:-0}"; shift ;;
    --help|-h) sed -n '2,18p' "$0" | sed 's/^# *//'; exit 0 ;;
    *) echo "未知参数: $1（--help 查看用法）"; exit 2 ;;
  esac
  shift
done

require_backend


OUT="$(make_out_dir overlay)"
: > "$OUT/raw/overlay.jsonl"

ab() { "$AB_BIN" --session "$SESSION" "$@"; }
cleanup() { ab close >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "HotSpot 压图文字对比度审计（真实照片 + 遮罩合成）"
echo "BASE=$BASE SESSION=$SESSION"
echo "输出：$OUT"

ensure_login
echo "SCAN_LOGGED_IN=$SCAN_LOGGED_IN"

# 固定浏览锚点到 dev 种子城市（徐州·回龙窝，见 backend-go/internal/seed/specs_groups.go）。
# 附近页的群组卡/群组轮播只有「带封面图的群」才渲染压图文字；默认锚点来自上一个会话
# 写在 localStorage 的 hotspot_last_location（实测是济源，5km 内只有无封面的走查测试群），
# 不固定锚点则 group-name / carousel-group-name 在门禁里结构性不可测（探针 skip=no-image）。
ab eval "localStorage.setItem('hotspot_last_location', JSON.stringify({lat:34.2578,lng:117.1817,name:'回龙窝'}))" >/dev/null 2>&1

# 压图文字主要出现在：信息流整卡、附近枢纽（群组轮播）、附近群组、附近瞬间、群组封面、瞬间详情、个人页画廊
# Round 23 起按承载元素的 data-overlay-text 策展（见 scripts/lib/overlay-contrast-scan.js），
# 页单必须覆盖到每一类策展面，否则 REQUIRED 覆盖校验会判 FAIL。
if [ -n "$PAGES_CSV" ]; then
  IFS=',' read -r -a PAGES <<< "$PAGES_CSV"
else
  PAGES=("/" "/nearby" "/nearby/moments" "/nearby/groups" "/me/moments" "/groups/group_seed_1" "/groups/group_97f0dbb8e57e69bd6ccf1cbe" "/moments/moment_seed_01" "/users/user_seed_lumos")
fi
if [ "$LIMIT" -gt 0 ]; then
  PAGES=("${PAGES[@]:0:$LIMIT}")
fi

VIEWPORTS=("1440 900 desktop" "390 844 mobile")
idx=0
total=$(( ${#PAGES[@]} * ${#VIEWPORTS[@]} ))
for route in "${PAGES[@]}"; do
  for vp in "${VIEWPORTS[@]}"; do
    set -- $vp
    vw=$1; vh=$2; vname=$3
    idx=$((idx + 1))
    echo "[$idx/$total] $vname ${vw}x${vh} $route"
    ab set viewport "$vw" "$vh" >/dev/null 2>&1
    if ! ab open "$BASE$route" >/dev/null 2>&1; then
      printf '{"route":"%s","viewport":"%s","error":"open-fail"}\n' "$route" "$vname" >> "$OUT/raw/overlay.jsonl"
      continue
    fi
    ab wait 1200 >/dev/null 2>&1
    # 懒加载预热：本应用的路由滚动 owner 是内容列元素而不是 window，window.scrollTo 对只读 body 无效，
    # 折叠区图片不会加载 → 压图文字被探针记成 skip=no-image（假阴性）。见 lib/overlay-lazy-warmup.js。
    warm="$(cat "$SCRIPT_DIR/lib/overlay-lazy-warmup.js" | ab eval --stdin 2>/dev/null | tail -1)"
    if [ -z "$warm" ] || [ "$warm" = "null" ]; then
      printf '{"route":"%s","viewport":"%s","error":"warmup-no-output"}\n' "$route" "$vname" >> "$OUT/raw/overlay.jsonl"
      continue
    fi
    printf '{"route":"%s","viewport":"%s","warmup":%s}\n' "$route" "$vname" "$warm" >> "$OUT/raw/warmup.jsonl"
    ab wait 600 >/dev/null 2>&1
    items_raw="$(cat "$SCRIPT_DIR/lib/overlay-contrast-scan.js" | ab eval --stdin 2>/dev/null | tail -1)"
    if [ -z "$items_raw" ] || [ "$items_raw" = "null" ]; then
      # 探针无输出 = 执行失败（超时/异常）。必须显式记为 error，
      # 不能兜底成空数组 —— 那会让「没测到」被读成「没有违规」（假绿）。
      printf '{"route":"%s","viewport":"%s","error":"probe-no-output"}\n' "$route" "$vname" >> "$OUT/raw/overlay.jsonl"
      continue
    fi
    # agent-browser 的 eval 结果是「JSON 字符串」，按项目既有约定放进字符串字段，
    # 由汇总脚本 coerce 再解析（与 touch 门禁同口径）。
    printf '{"route":"%s","viewport":"%s","probe":%s}\n' "$route" "$vname" "$items_raw" >> "$OUT/raw/overlay.jsonl"
  done
done

# 覆盖校验：策展面必须每一类都真的测到（「没测到」与「没有违规」必须区分开）。
# 群组卡与群组轮播依赖「种子群有封面图 + 浏览锚点在种子城市」，两者都由上面固定锚点 + seed-dev 保证；
# 横排档（inset-y-0 right-0 left-2/5）的文字在右侧实底面板上，探针按 outside-photo 跳过，属预期。
REQUIRED="feed-title,feed-author,feed-author-meta,moment-title,moment-author,group-name,carousel-group-name,group-cover-title"
"$RUNNER" "$SCRIPT_DIR/lib/overlay-contrast-summary.mjs" "$OUT" --required "$REQUIRED"
RC=$?
echo "完成：$OUT"
exit "$RC"
