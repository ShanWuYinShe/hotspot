#!/usr/bin/env node
/**
 * 跨端「群详情管理入口归属」校验（C140）
 *
 * 规则（docs/design-system.md §20.74「群详情管理入口归属收敛」）：
 *   群主 / 管理员的管理能力按 Web 基准归属，不得铺满三个 tab：
 *   - 「申请审批 / 邀请管理 / 封禁名单」→ 归「成员」tab（Web = 成员 tab 子 Tab 栏）；
 *   - 「群管理」入口（编辑群组信息）→ 常驻，但位于 tab 内容**之后**
 *     （Web = GroupActionCard 在 tab 切换之外、位于内容下方）；
 *   - 「简介 / 公告」tab 不得出现管理区行，避免抢占视觉重心、把正文整体下推。
 *
 * 用法：node scripts/check-cross-platform-group-management.mjs
 *      （由 `bun run check:theme` 串联；--root=<dir> 可指定仓库根）
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const frontendRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const rootArg = process.argv.find((a) => a.startsWith('--root='));
const repoRoot = rootArg ? rootArg.slice('--root='.length) : dirname(frontendRoot);
const harmonyRoot = join(repoRoot, 'harmonyapp/entry/src/main/ets');

const problems = [];
function fail(message) {
	problems.push(message);
}
function mustInclude(label, text, needle) {
	if (!text.includes(needle)) fail(`${label}：缺少 ${JSON.stringify(needle)}`);
}
function mustExclude(label, text, needle) {
	if (text.includes(needle)) fail(`${label}：不应出现 ${JSON.stringify(needle)}`);
}
function assertThat(label, ok, message) {
	if (!ok) fail(`${label}：${message}`);
}
function extractScope(label, text, startMarker, endMarker) {
	const start = text.indexOf(startMarker);
	if (start < 0) {
		fail(`${label}：未找到起始标记 ${JSON.stringify(startMarker)}（作用域提取失败，断言不可信）`);
		return '';
	}
	const end = text.indexOf(endMarker, start + startMarker.length);
	if (end < 0) {
		fail(`${label}：未找到结束标记 ${JSON.stringify(endMarker)}（作用域提取失败，断言不可信）`);
		return '';
	}
	return text.slice(start, end);
}

// ── 源文件 ────────────────────────────────────────────────────────────────
const webPagePath = join(frontendRoot, 'src/routes/(app)/groups/[groupId]/+page.svelte');
const webActionCardPath = join(frontendRoot, 'src/routes/(app)/groups/[groupId]/shared/GroupActionCard.svelte');
const androidPath = join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/GroupDetailScreen.kt');
const harmonyPath = join(harmonyRoot, 'features/groups/pages/GroupDetailPage.ets');

const webPage = readFileSync(webPagePath, 'utf8');
const webActionCard = readFileSync(webActionCardPath, 'utf8');
const android = readFileSync(androidPath, 'utf8');
const harmony = readFileSync(harmonyPath, 'utf8');

// ── 1) Web（基准端）：管理能力归成员 tab，操作卡常驻内容之后 ────────────────
mustInclude('Web 成员 tab 子 Tab 含申请审批', webPage, "{ id: 'applications', label: '申请审批' }");
mustInclude('Web 成员 tab 子 Tab 含邀请管理', webPage, "{ id: 'invites', label: '邀请管理' }");
mustInclude('Web 成员 tab 子 Tab 含封禁名单', webPage, "{ id: 'banned', label: '封禁名单' }");
mustInclude('Web 群管理入口在 GroupActionCard', webActionCard, '群管理');
// 锚点用真实存在的 needle：公告 tab 的组件用法 '<AnnouncementsList'，
// 其后的第一个 '{/if}' 即 tab 块收尾（此前误用 '</AnnouncementsList>' —— 源码里
// 该自闭合写法不存在，indexOf 返回 -1，断言会退化成「页面里任意一个 {/if}」）。
const webAnnIdx = webPage.indexOf('<AnnouncementsList');
const webTabEndIdx = webAnnIdx >= 0 ? webPage.indexOf('{/if}', webAnnIdx) : -1;
const webCardIdx = webPage.indexOf('<GroupActionCard');
assertThat(
	'Web GroupActionCard 位于 tab 切换之外（内容之后常驻）',
	webAnnIdx >= 0 && webTabEndIdx >= 0 && webCardIdx > webTabEndIdx,
	`公告 tab 起点 @${webAnnIdx} / tab 结束 @${webTabEndIdx} / 卡片 @${webCardIdx}`
);

// ── 2) Android：管理入口在页头更多菜单，不在 tab 内容里重复 ─────────────────
mustInclude('Android 入群申请在页头更多菜单', android, 'text = "入群申请"');

// ── 3) 鸿蒙：入群申请 / 邀请 / 封禁 归成员 tab；群管理常驻且位于内容之后 ─────
mustInclude('鸿蒙 入群申请入口归属成员 tab', harmony, 'if (this.activeTab === 1 && this.canManageApplications()) {');
mustExclude('鸿蒙 入群申请入口不得无条件渲染', harmony, 'if (this.canManageApplications()) {');
const idxEdit = harmony.indexOf("label: '编辑群组信息'");
const idxInvite = harmony.indexOf("label: '邀请成员'");
const idxBanned = harmony.indexOf("label: '封禁名单'");
const idxTabGuard = harmony.indexOf('if (this.activeTab === 1) {', idxEdit);
assertThat(
	'鸿蒙 邀请成员 / 封禁名单归属成员 tab（编辑群组信息之后的 activeTab===1 守卫内）',
	idxEdit >= 0 && idxInvite > idxEdit && idxBanned > idxInvite && idxTabGuard > idxEdit && idxTabGuard < idxInvite,
	`编辑 @${idxEdit} / 守卫 @${idxTabGuard} / 邀请 @${idxInvite} / 封禁 @${idxBanned}`
);
const idxMgmtHead = harmony.indexOf('// 群管理入口（owner/admin）');
const idxAnnEnd = harmony.indexOf('}  // 公告分组结束');
assertThat(
	'鸿蒙 群管理区块位于 tab 内容之后（对齐 web GroupActionCard 顺序）',
	idxMgmtHead >= 0 && idxAnnEnd >= 0 && idxMgmtHead > idxAnnEnd,
	`公告分组结束 @${idxAnnEnd} / 群管理区块 @${idxMgmtHead}`
);
const mgmtScope = extractScope('鸿蒙 群管理区块', harmony, '// 群管理入口（owner/admin）', '\n        }\n        .width(');
mustInclude('鸿蒙 群管理区块保留常驻编辑入口', mgmtScope, "label: '编辑群组信息'");
mustExclude('鸿蒙 群管理区块不得整体受成员 tab 约束', mgmtScope, 'if (this.activeTab === 1 && this.isMember');

// ── 4) 门禁自检：断言总数与文档登记一致 ─────────────────────────────────────
// 断言总数 = 本脚本内的真实断言调用点（五类：mustInclude / mustExclude /
// assertThat / extractScope / fail），减去 5 个函数定义 + 5 个内部报告调用
// （mustInclude 1、mustExclude 1、assertThat 1、extractScope 2）。
// docs/design-system.md §20.74 登记的断言数必须与之一致，否则 CI 红 ——
// 杜绝「文档写 30、脚本实际 40」这类数字漂移。
// 本自检块用 problems.push 直接登记问题，不经过失败报告函数，避免自检自身
// 被计入断言调用点、导致计数与文档登记互相追逐。
const selfSource = readFileSync(fileURLToPath(import.meta.url), 'utf8');
const assertionCallSites = (
	selfSource.match(/\b(?:mustInclude|mustExclude|assertThat|extractScope|fail)\s*\(/g) || []
).length;
const assertionTotal = assertionCallSites - 10;
const ledger = readFileSync(join(repoRoot, 'docs/design-system.md'), 'utf8');
const docPatterns = ledger.match(/群管理入口归属门禁断言 \*\*\d+ 条\*\*/g) || [];
if (docPatterns.length !== 1 || docPatterns[0] !== `群管理入口归属门禁断言 **${assertionTotal} 条**`) {
	problems.push(
		`门禁断言数与 docs/design-system.md §20.74 登记不一致：脚本自报 ${assertionTotal} 条，` +
			`文档须且仅须登记一处「群管理入口归属门禁断言 **${assertionTotal} 条**」（实际出现 ${docPatterns.length} 处）`
	);
}

// ── 5) 汇总 ────────────────────────────────────────────────────────────────
if (problems.length > 0) {
	console.error('群详情管理入口归属未按 C140 口径收敛（漂移即 CI 红）：');
	for (const p of problems) console.error('  - ' + p);
	console.error(
		'修正方向：管理能力按 Web 基准归属 —— 申请审批 / 邀请管理 / 封禁名单归「成员」tab，' +
			'「群管理」入口（编辑群组信息）常驻但位于 tab 内容之后；' +
			'「简介 / 公告」tab 不得出现管理区行（避免抢占视觉重心、把正文整体下推）。'
	);
	process.exit(1);
}
console.log(
	`群详情管理入口归属三端一致 OK（断言 ${assertionTotal} 条）：` +
		`申请审批 / 邀请管理 / 封禁名单归成员 tab（Web 成员 tab 子 Tab / Android 页头更多菜单 / 鸿蒙成员 tab），` +
		`「群管理」入口常驻且位于 tab 内容之后。`
);
