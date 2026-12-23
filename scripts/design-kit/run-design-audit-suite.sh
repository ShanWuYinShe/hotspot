#!/bin/bash
# ============================================================================
# run-design-audit-suite.sh —— 设计稿门禁一键复跑（只读）
#
# 依次跑四十三条只读门禁并汇总结果；远程写通道按会话限次，脚本会先建新会话。
# 用法：bash scripts/design-kit/run-design-audit-suite.sh <fileKey>
# 对照基线见 docs/figma-design-audit.md 「八、回归基线」。
# ============================================================================
set -u
KEY="${1:-}"
if [ -z "$KEY" ]; then echo "用法: $0 <fileKey>"; exit 1; fi
FMC="${FIGMA_MCP_BIN:-$HOME/.agents/bin/figma-mcp}"
DESC='对 HotSpot 设计稿跑四十三条一致性/几何/文案/对比度/变量/控件门禁做回归复核（徽章压字、胶囊压正文、设计一致性、图层遮挡、压图实底贴合、QA 残留文案、列表孤立头像行、裁切文本残片、输入栏空白头像、文本墨迹重叠、文本墨迹紧贴、角标胶囊压字、吸底输入栏越界内容、accent 淡底 on-soft 合成底对比度、status 淡底 on-soft 合成底对比度、屏顶文字被后绘圆角实底贴靠覆盖、text-secondary 半透明信息文字对比度、同排标签/内联文字垂直基线、Figma 颜色变量与代码 token 全量一致性、纯色画笔未绑定变量、设置页主题预览胶囊口径、弹层/次级按钮/Toast/Dock 表面绑定、输入框四态表面/描边绑定、按钮族（primary/secondary/soft/ghost/danger）底色与文案绑定、Card/Feed 卡面与占位绑定、开关轨道/滑块绑定、分段控件选中态与轨道几何、状态徽章绑定与字重、空态规范组件绑定与几何、错误态规范组件绑定与几何、列表收尾绑定与几何、按钮尺寸/字号/胶囊几何、输入框字号/左内距/垂直居中几何、未读数字徽章几何、筛选 tab 计数胶囊几何、头像角标在线状态点几何、画板重复稿巡检、附近的人名片卡几何巡检、附近群组卡几何巡检、瞬间卡角标胶囊状态双轨巡检、附近枢纽「附近的人」预览几何巡检、消息列表会话行几何巡检、消息列表会话行头像分轨巡检），只读不改画布。产出面：终端报告。'

python3 -c "
import json, sys
json.dump({'fileKey': sys.argv[1], 'description': '''$DESC'''}, open('/tmp/cs_suite.json','w'), ensure_ascii=False)
" "$KEY"

SID=""
for i in 1 2 3 4 5; do
  cs=$("$FMC" call create_session /tmp/cs_suite.json 2>&1)
  SID=$(printf '%s' "$cs" | python3 -c "
import json,sys
try: print(json.loads(sys.stdin.read()).get('sessionId',''))
except Exception: print('')
")
  [ -n "$SID" ] && break
  echo "  session retry $i"; sleep 40
done
if [ -z "$SID" ]; then echo "无法建立会话，检查凭据或稍后重试"; exit 2; fi
echo "session: $SID"

FAIL=0
run() {
  local name=$1 file=$2
  python3 -c "
import json, sys
code = open(sys.argv[1], encoding='utf-8').read()
json.dump({'fileKey': sys.argv[2], 'sessionId': sys.argv[3], 'code': code, 'description': '回归基线：' + sys.argv[4]}, open('/tmp/suite_args.json','w'), ensure_ascii=False)
" "$file" "$KEY" "$SID" "$name"
  # 单条门禁超时 420s：最慢的几条（全量扫描 108 屏）在 MCP 通道变慢时易被 250s 掐断，
  # 而一次超时会连带终止整个会话、使其后所有门禁误报失败（C82 实测）
  out=$(timeout 420 "$FMC" call use_figma /tmp/suite_args.json 2>&1)
  line=$(printf '%s' "$out" | head -c 400)
  echo "--- $name ---"
  echo "  $line"
  printf '%s' "$out" | grep -q '"pass":true' || FAIL=$((FAIL+1))
}
run badge       scripts/design-kit/audit-badge-overlap.js
run chip        scripts/design-kit/audit-chip-over-text.js
run consistency scripts/design-kit/audit-design-consistency.js
run layers      scripts/design-kit/audit-layers-icons.js
run scrim       scripts/design-kit/audit-scrim-fit.js
run copy        scripts/design-kit/audit-copy-leak.js
run orphan      scripts/design-kit/audit-orphan-avatar.js
run sliver      scripts/design-kit/audit-clip-sliver.js
run blankavatar scripts/design-kit/audit-blank-input-avatar.js
run textoverlap scripts/design-kit/audit-text-overlap.js
run texttouch   scripts/design-kit/audit-text-touch.js
run badgecover  scripts/design-kit/audit-badge-covers-text.js
run dockoverflow scripts/design-kit/audit-dock-overflow.js
run accenttint  scripts/design-kit/audit-accent-tint-contrast.js
run statustint  scripts/design-kit/audit-status-tint-contrast.js
run toptexttouch scripts/design-kit/audit-top-text-touch.js
run translucenttext scripts/design-kit/audit-translucent-text-contrast.js
run inlinetext  scripts/design-kit/audit-inline-text-baseline.js
run tokenparity scripts/design-kit/audit-token-variable-parity.js
run unboundcolor scripts/design-kit/audit-unbound-color.js
run previewpill scripts/design-kit/audit-preview-pill-style.js
run sheetsecondary scripts/design-kit/audit-sheet-secondary-bindings.js
run inputstate  scripts/design-kit/audit-input-state-bindings.js
run onaccent    scripts/design-kit/audit-on-accent-button-bindings.js
run cardfeed    scripts/design-kit/audit-card-surface-bindings.js
run switchtoggle scripts/design-kit/audit-switch-toggle-bindings.js
run segmented   scripts/design-kit/audit-segmented-selection.js
run badgebind   scripts/design-kit/audit-badge-bindings.js
run emptystate  scripts/design-kit/audit-empty-state-bindings.js
run errorstate  scripts/design-kit/audit-error-state-bindings.js
run listend     scripts/design-kit/audit-list-end-bindings.js
run buttongeom  scripts/design-kit/audit-button-geometry.js
run inputgeom   scripts/design-kit/audit-input-geometry.js
run unreadbadge scripts/design-kit/audit-unread-badge-geometry.js
run tabcount    scripts/design-kit/audit-tab-count-badge.js
run onlinedot   scripts/design-kit/audit-online-dot-geometry.js
run screendup   scripts/design-kit/audit-screen-duplication.js
run nearbycard  scripts/design-kit/audit-nearby-card-geometry.js
run groupcard   scripts/design-kit/audit-group-card-geometry.js
run momentchip  scripts/design-kit/audit-moment-chip-geometry.js
run hubrow      scripts/design-kit/audit-hub-row-geometry.js
run convrow     scripts/design-kit/audit-conversation-row-geometry.js
run convavatar  scripts/design-kit/audit-conversation-avatar-geometry.js

echo
if [ "$FAIL" -eq 0 ]; then echo "全部通过（新增违规应为 0）"; else echo "有 $FAIL 条门禁未通过"; fi
exit $FAIL
