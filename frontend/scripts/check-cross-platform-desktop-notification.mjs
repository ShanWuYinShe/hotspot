#!/usr/bin/env node
/**
 * 跨端「桌面形态通知入口」校验（C141）
 *
 * 规则（docs/design-system.md §20.75「桌面形态通知入口对齐」）：
 *   桌面形态（≥1024vp）下通知只有一个入口 —— **顶栏铃铛 + 通知未读徽标**：
 *   - Web（基准端）：顶栏 ActionIconButton `badge={unread.notify}`，侧栏只给「消息」带角标；
 *   - 鸿蒙：桌面顶栏铃铛 + SystemBadge 徽标（数据源 = 通知未读总数，与手机端铃铛同源）；
 *   - 侧栏**不再**重复出现「通知」项（Web 桌面侧栏也没有，画布桌面顶栏 canonical 有铃铛）。
 *   - 页面级铃铛（首页页头 / 个人中心页头）在桌面形态下**隐藏**（桌面 chrome 已给入口，
 *     再挂一枚会同屏重复 —— 平板桌面形态实测顶栏 + 页头两枚铃铛）；手机 / 平板保留。
 *   - 桌面 chrome（顶栏 + 侧栏）整体避让系统状态栏，顶栏铃铛不得落在状态栏带内。
 *
 * 用法：node scripts/check-cross-platform-desktop-notification.mjs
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
const webDesktopPath = join(frontendRoot, 'src/components/layout/desktop/DesktopLayout.svelte');
const harmonyDesktopPath = join(harmonyRoot, 'components/layout/DesktopLayout.ets');
const harmonyNavPath = join(harmonyRoot, 'constants/AppNavigation.ets');
const harmonyHomePath = join(harmonyRoot, 'features/home/pages/HomePage.ets');
const harmonyProfilePath = join(harmonyRoot, 'features/me/pages/ProfilePage.ets');

const webDesktop = readFileSync(webDesktopPath, 'utf8');
const harmonyDesktop = readFileSync(harmonyDesktopPath, 'utf8');
const harmonyNav = readFileSync(harmonyNavPath, 'utf8');
const harmonyHome = readFileSync(harmonyHomePath, 'utf8');
const harmonyProfile = readFileSync(harmonyProfilePath, 'utf8');

// ── 1) Web（基准端）：顶栏铃铛带通知未读徽标，侧栏只有「消息」带角标 ──────
mustInclude('Web 桌面顶栏铃铛徽标取通知未读', webDesktop, 'badge={unread.notify}');
mustInclude('Web 桌面顶栏铃铛入口存在', webDesktop, 'label="通知"');
mustInclude('Web 桌面侧栏只有「消息」带角标（聊天未读）', webDesktop, "badge={item.id === 'messages' ? unread.chat : 0}");
const webPersonalScope = extractScope('Web 桌面侧栏个人组', webDesktop, 'const PERSONAL_NAV: NavItem[] = [', '];');
mustExclude('Web 桌面侧栏不应出现通知项', webPersonalScope, "'通知'");

// ── 2) 鸿蒙：桌面顶栏铃铛 + 通知未读徽标 ──────────────────────────────────
const harmonyTopBarScope = extractScope('鸿蒙桌面顶栏', harmonyDesktop, '@Builder\n  TopBar() {', '// ==================== 侧边栏');
mustInclude('鸿蒙桌面顶栏有通知铃铛', harmonyTopBarScope, 'icon: AppIcon.NOTIFICATION');
mustInclude('鸿蒙桌面铃铛徽标取通知未读总数', harmonyTopBarScope, 'SystemBadge({ count: this.unreadCount.total_unread_count })');
mustInclude('鸿蒙桌面铃铛徽标右上外扩 4（C76 canonical）', harmonyTopBarScope, '.offset({ x: 4, y: -4 })');
mustInclude('鸿蒙桌面铃铛数据源为通知未读（与手机端同源）', harmonyDesktop, '@StorageLink(KEY_UNREAD_COUNT) unreadCount: UnreadCount');
mustInclude('鸿蒙桌面铃铛点击打开通知中心', harmonyTopBarScope, 'this.showNotificationCenter = true');
const idxDesktopAdd = harmonyTopBarScope.indexOf('icon: AppIcon.ADD');
const idxDesktopBell = harmonyTopBarScope.indexOf('icon: AppIcon.NOTIFICATION');
const idxDesktopPalette = harmonyTopBarScope.indexOf('icon: AppIcon.PALETTE');
assertThat(
	'鸿蒙桌面顶栏铃铛位于「发布」与「主题」之间（对齐 web 桌面顶栏工具簇顺序）',
	idxDesktopAdd >= 0 && idxDesktopBell > idxDesktopAdd && idxDesktopPalette > idxDesktopBell,
	`发布 @${idxDesktopAdd} / 铃铛 @${idxDesktopBell} / 主题 @${idxDesktopPalette}`
);

// ── 2b) 鸿蒙：桌面形态页面级铃铛隐藏（通知入口唯一，不与顶栏重复） ──────────
const harmonyHomeHeaderScope = extractScope('鸿蒙首页页头', harmonyHome, 'private buildStickyHeader() {', '// ==================== 地图卡片');
mustInclude('鸿蒙首页页头铃铛受桌面 chrome 守卫', harmonyHomeHeaderScope, 'if (!useSidebarChrome(this.currentBreakpoint, this.currentWidthVp)) {');
mustInclude('鸿蒙首页页头读窗口宽（桌面判定口径）', harmonyHome, "@StorageProp('currentWidthVp') currentWidthVp: number = 0;");
const idxHomeGuard = harmonyHomeHeaderScope.indexOf('if (!useSidebarChrome(this.currentBreakpoint, this.currentWidthVp)) {');
const idxHomeBell = harmonyHomeHeaderScope.indexOf('icon: AppIcon.NOTIFICATION');
assertThat(
	'鸿蒙首页页头铃铛守卫在铃铛之前（仅桌面隐藏，手机/平板保留）',
	idxHomeGuard >= 0 && idxHomeBell > idxHomeGuard,
	`守卫 @${idxHomeGuard} / 铃铛 @${idxHomeBell}`
);

const harmonyProfileHeaderScope = extractScope('鸿蒙个人中心页头', harmonyProfile, 'private buildSelfPageHeader() {', 'private buildGuestView() {');
mustInclude('鸿蒙个人中心页头铃铛受桌面 chrome 守卫', harmonyProfileHeaderScope, 'if (!useSidebarChrome(this.currentBreakpoint, this.currentWidthVp)) {');
mustInclude('鸿蒙个人中心页头读窗口宽（桌面判定口径）', harmonyProfile, "@StorageProp('currentWidthVp') currentWidthVp: number = 0;");
const idxProfileGuard = harmonyProfileHeaderScope.indexOf('if (!useSidebarChrome(this.currentBreakpoint, this.currentWidthVp)) {');
const idxProfileBell = harmonyProfileHeaderScope.indexOf('icon: AppIcon.NOTIFICATION');
assertThat(
	'鸿蒙个人中心页头铃铛守卫在铃铛之前（仅桌面隐藏，手机/平板保留）',
	idxProfileGuard >= 0 && idxProfileBell > idxProfileGuard,
	`守卫 @${idxProfileGuard} / 铃铛 @${idxProfileBell}`
);

// ── 2c) 鸿蒙：桌面 chrome 避让系统状态栏（顶栏铃铛不得落在状态栏带内） ──────
mustInclude('鸿蒙桌面顶栏读状态栏安全区', harmonyDesktop, "@StorageLink('safeAreaTop') safeAreaTop: number = 0;");
// C142 起 DesktopLayout 里有两处 safeAreaTop 内缩（桌面画布 + 通知中心 overlay），
// 本断言必须锚在**画布**那一处：按出现顺序取首个并要求它落在通知中心 overlay 之前，
// 否则删掉画布内缩会被 overlay 的那一处顶掉（断言失效、C142 引入的回归将漏检）。
const idxDesktopCanvasInset = harmonyDesktop.indexOf('.padding({ top: this.safeAreaTop })');
const idxDesktopOverlay = harmonyDesktop.indexOf('// 通知中心 overlay');
assertThat(
	'鸿蒙桌面画布整体避让系统状态栏（锚在画布 Column，而非通知中心 overlay）',
	idxDesktopCanvasInset >= 0 && idxDesktopCanvasInset < idxDesktopOverlay,
	`画布内缩 @${idxDesktopCanvasInset} / 通知中心 overlay 起点 @${idxDesktopOverlay}`
);

// ── 3) 鸿蒙：桌面侧栏不再有通知项（与 Web 侧栏 / 画布一致） ────────────────
const harmonyPersonalScope = extractScope('鸿蒙桌面侧栏个人组', harmonyNav, 'export const DESKTOP_PERSONAL_NAV: AppNavItem[] = [', '];');
mustExclude('鸿蒙桌面侧栏不应再有通知项', harmonyPersonalScope, "label: '通知'");
mustInclude('鸿蒙桌面侧栏仍保留消息入口', harmonyPersonalScope, "label: '消息'");
mustExclude('鸿蒙导航角标口径不得再出现 notifications', harmonyNav, "'notifications'");

// ── 4) 侧栏「消息」角标口径不回归（聊天未读，非通知未读） ──────────────────
mustInclude('鸿蒙桌面侧栏消息角标仍取聊天未读', harmonyDesktop, "if (item.badge === 'messages') {");
mustInclude('鸿蒙桌面侧栏消息角标数据源为 chatUnreadCount', harmonyDesktop, 'return this.chatUnreadCount;');

// ── 5) 手机端铃铛不回归 ──────────────────────────────────────────────────
mustInclude('鸿蒙手机首页铃铛仍在', harmonyHome, 'icon: AppIcon.NOTIFICATION');
mustInclude('鸿蒙手机首页铃铛徽标仍取通知未读', harmonyHome, 'SystemBadge({ count: this.unreadCount.total_unread_count })');

// ── 6) 门禁自检：断言总数与文档登记一致 ─────────────────────────────────────
// 断言总数 = 本脚本内的真实断言调用点（五类：mustInclude / mustExclude /
// assertThat / extractScope / fail），减去 5 个函数定义 + 5 个内部报告调用
// （mustInclude 1、mustExclude 1、assertThat 1、extractScope 2）。
// 本自检块用 problems.push 直接登记问题，不经过失败报告函数，避免自检自身
// 被计入断言调用点、导致计数与文档登记互相追逐。
const selfSource = readFileSync(fileURLToPath(import.meta.url), 'utf8');
const assertionCallSites = (
	selfSource.match(/\b(?:mustInclude|mustExclude|assertThat|extractScope|fail)\s*\(/g) || []
).length;
const assertionTotal = assertionCallSites - 10;
const ledger = readFileSync(join(repoRoot, 'docs/design-system.md'), 'utf8');
const docPatterns = ledger.match(/桌面通知入口门禁断言 \*\*\d+ 条\*\*/g) || [];
if (docPatterns.length !== 1 || docPatterns[0] !== `桌面通知入口门禁断言 **${assertionTotal} 条**`) {
	problems.push(
		`门禁断言数与 docs/design-system.md §20.75 登记不一致：脚本自报 ${assertionTotal} 条，` +
			`文档须且仅须登记一处「桌面通知入口门禁断言 **${assertionTotal} 条**」（实际出现 ${docPatterns.length} 处）`
	);
}

// ── 7) 汇总 ────────────────────────────────────────────────────────────────
if (problems.length > 0) {
	console.error('桌面形态通知入口未按 C141 口径对齐（漂移即 CI 红）：');
	for (const p of problems) console.error('  - ' + p);
	console.error(
		'修正方向：桌面形态的通知入口只有一个 —— 顶栏铃铛 + 通知未读徽标' +
			'（Web 顶栏 unread.notify / 鸿蒙 SystemBadge 通知未读）；桌面侧栏只保留与 Web 一致的导航项' +
			'（消息角标取聊天未读，不放通知未读）。'
	);
	process.exit(1);
}
console.log(
	`桌面形态通知入口三端一致 OK（断言 ${assertionTotal} 条）：` +
		`通知入口 = 顶栏铃铛 + 通知未读徽标（Web unread.notify ↔ 鸿蒙 SystemBadge 通知未读），` +
		`桌面侧栏只留「消息」角标（聊天未读）。`
);