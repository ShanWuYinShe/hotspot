// ============================================================================
// restore-dark-reference-frames.js —— 重建「深色对照稿」克隆画板（幂等，可逆）
//
// 背景：Figma 的变量模式是「集合级全局」的，同一时刻整份文件只能渲染一种模式；
// 要让浅色稿与深色稿并排对照，只能复制画板并给克隆根节点设「节点级显式变量模式」
// （setExplicitVariableModeForCollection）。这套克隆是显式的对照稿，不是重复的正文稿。
//
// 用法（远程 MCP 写通道）：
//   python3 .workwork/review/figma_call2.py '重建深色对照稿' scripts/design-kit/restore-dark-reference-frames.js
//
// 幂等：目标名已存在则跳过（不会产生第二份）。删除对照稿后跑本脚本即可 1:1 复原。
// 覆盖：9 个克隆（首页信息流 / 瞬间详情 / 通知中心 × 移动 / 平板 / 桌面），
//      模式统一 inkwash-dark（与既有克隆一致）；01 规范页 3 张 mode 模式卡是内容，不在此清单。
// ============================================================================
const TARGET_MODE = 'inkwash-dark';
const COLLECTION_NAME = 'HotSpot Tokens';
// [页面名, 浅色原屏 id, 克隆名, x, y]
const MANIFEST = [
  ['02 · 移动端 Mobile', '1298:114', '首页信息流  ·  /  ·  inkwash-dark', 1482, 3033],
  ['02 · 移动端 Mobile', '1299:2750', '瞬间详情  ·  /moments/moment_seed_01  ·  inkwash-dark', 1482, 8088],
  ['02 · 移动端 Mobile', '1299:3520', '通知中心  ·  /notify  ·  inkwash-dark', 1482, 9099],
  ['03 · 平板端 Tablet', '1301:5646', '首页信息流  ·  /  ·  inkwash-dark', 1884, 6280],
  ['03 · 平板端 Tablet', '1302:8233', '瞬间详情  ·  /moments/moment_seed_01  ·  inkwash-dark', 1884, 15072],
  ['03 · 平板端 Tablet', '1302:9328', '通知中心  ·  /notify  ·  inkwash-dark', 1884, 17584],
  ['04 · 桌面端 Desktop', '1303:12567', '首页信息流  ·  /  ·  inkwash-dark', 1560, 11220],
  ['04 · 桌面端 Desktop', '1303:16508', '瞬间详情  ·  /moments/moment_seed_01  ·  inkwash-dark', 1560, 24480],
  ['04 · 桌面端 Desktop', '1303:17797', '通知中心  ·  /notify  ·  inkwash-dark', 1560, 29580]
];

const cols = await figma.variables.getLocalVariableCollectionsAsync();
const col = cols.find((c) => c.name === COLLECTION_NAME);
if (!col) return { pass: false, error: '未找到变量集合 ' + COLLECTION_NAME };
const mode = (col.modes || []).find((m) => m.name === TARGET_MODE);
if (!mode) return { pass: false, error: '未找到模式 ' + TARGET_MODE };

const created = [];
const skipped = [];
for (const [pageName, sourceId, cloneName, x, y] of MANIFEST) {
  const page = figma.root.children.find((p) => String(p.name || '') === pageName);
  if (!page) { skipped.push({ cloneName, reason: '未找到页面 ' + pageName }); continue; }
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  const existing = (page.children || []).find((n) => n.type === 'FRAME' && String(n.name || '') === cloneName);
  if (existing) { skipped.push({ cloneName, reason: '已存在', id: existing.id }); continue; }
  const source = await figma.getNodeByIdAsync(sourceId);
  if (!source) { skipped.push({ cloneName, reason: '未找到原屏 ' + sourceId }); continue; }
  const clone = source.clone();
  page.appendChild(clone);
  clone.name = cloneName;
  clone.x = x;
  clone.y = y;
  try { clone.setExplicitVariableModeForCollection(col.id, mode.modeId); }
  catch (e) { skipped.push({ cloneName, reason: '设置显式模式失败：' + e }); continue; }
  created.push({ cloneName, id: clone.id, page: pageName, x: clone.x, y: clone.y });
}
return {
  pass: true,
  summary: { created: created.length, skipped: skipped.length, mode: TARGET_MODE },
  created,
  skipped
};
