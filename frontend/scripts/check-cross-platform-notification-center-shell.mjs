#!/usr/bin/env node
/**
 * 跨端「通知中心外壳」校验（C142）
 *
 * 规则（docs/design-system.md §20.76「通知中心外壳：状态栏避让 + 返回键消费」）：
 *   通知中心在鸿蒙端是覆盖在根页面上的 **overlay**（不是 NavDestination），因此：
 *   1) **状态栏避让**：overlay 的页头（返回钮 / 「通知」标题 / 「全部已读」）必须整体
 *      下移 safeAreaTop，否则返回钮会被系统时钟白气泡完全遮住（既不可见也不可点）；
 *      桌面（≥1024vp）overlay、平板宽屏（≥960vp 右侧滑出面板）、手机窄屏（<960vp 全屏模态）
 *      三个分支都必须避让。
 *   2) **返回键消费**：overlay 打开时系统返回键关闭 overlay 并留在应用内；overlay 未打开时
 *      交回默认路由（栈内页回退、根页退出应用）。
 *   3) **退后台关闭**：应用退到后台时关闭 overlay，恢复前台后不应仍是打开态。
 *
 * Web（基准端）对照：通知板是 **路由页** /notify（浏览器返回由路由栈天然消费），
 * 画布桌面通知板 1303:17797 同为壳内页面；鸿蒙是全屏 overlay —— 该差异如实登记，不做 parity 声明。
 *
 * 用法：node scripts/check-cross-platform-notification-center-shell.mjs
 *      （由 `bun run check:theme` 串联；--root=<dir> 可指定仓库根）
 */
import { readFileSync, existsSync } from 'node:fs';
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
const webNotifyPagePath = join(frontendRoot, 'src/routes/(app)/notify/+page.svelte');
const harmonyDesktopPath = join(harmonyRoot, 'components/layout/DesktopLayout.ets');
const harmonyPhonePath = join(harmonyRoot, 'components/layout/PhoneLayout.ets');
const harmonyIndexPath = join(harmonyRoot, 'features/main/pages/Index.ets');
const harmonyCenterPath = join(harmonyRoot, 'components/NotificationCenter.ets');

const webDesktop = readFileSync(webDesktopPath, 'utf8');
const harmonyDesktop = readFileSync(harmonyDesktopPath, 'utf8');
const harmonyPhone = readFileSync(harmonyPhonePath, 'utf8');
const harmonyIndex = readFileSync(harmonyIndexPath, 'utf8');
const harmonyCenter = readFileSync(harmonyCenterPath, 'utf8');

// ── 1) Web（基准端）：通知板是路由页，返回键由路由栈天然消费 ────────────────
mustInclude('Web 桌面顶栏铃铛跳转通知路由', webDesktop, "onClick={() => guardNav('查看通知', ROUTES.notify)}");
assertThat(
	'Web 通知板仍是壳内路由页（画布桌面通知板 1303:17797 同为壳内页面）',
	existsSync(webNotifyPagePath),
	`未找到 ${webNotifyPagePath}`
);

// ── 2) 鸿蒙桌面 overlay：避让系统状态栏 ───────────────────────────────────
mustInclude('鸿蒙桌面壳层读状态栏安全区', harmonyDesktop, "@StorageLink('safeAreaTop') safeAreaTop: number = 0;");
const desktopOverlayScope = extractScope(
	'鸿蒙桌面通知中心 overlay',
	harmonyDesktop,
	'// 通知中心 overlay（遮罩淡入淡出，避免 if 硬切闪现）',
	'// 性能详情 overlay'
);
mustInclude('鸿蒙桌面通知中心 overlay 避让状态栏', desktopOverlayScope, '.padding({ top: this.safeAreaTop })');
mustInclude('鸿蒙桌面通知中心 overlay 仍是全屏覆盖层', desktopOverlayScope, 'NotificationCenter({ onClose:');
mustInclude('鸿蒙桌面通知中心 overlay 关闭回调写回状态', desktopOverlayScope, 'this.showNotificationCenter = false;');

// ── 3) 鸿蒙 PhoneLayout：窄屏与宽屏两个分支都必须避让状态栏 ─────────────────
mustInclude('鸿蒙手机壳层读状态栏安全区', harmonyPhone, '@Prop safeAreaTop: number = 0;');
const phoneWideScope = extractScope(
	'鸿蒙手机宽屏通知侧栏',
	harmonyPhone,
	'isWideForm(this.currentBreakpoint, this.currentWidthVp)',
	'} else {'
);
mustInclude('鸿蒙手机宽屏通知侧栏避让状态栏', phoneWideScope, '.padding({ top: this.safeAreaTop })');
mustInclude('鸿蒙手机宽屏通知侧栏仍是右侧滑出卡片', phoneWideScope, '.width(DesignConstants.LAYOUT.HOME_COLUMN_WIDTH)');
mustInclude('鸿蒙手机宽屏通知侧栏仍承载通知中心', phoneWideScope, 'NotificationCenter({ onClose:');
const phoneNarrowScope = extractScope(
	'鸿蒙手机窄屏通知全屏模态',
	harmonyPhone,
	'} else {\n          Stack() {',
	'// 性能详情 overlay（模态，保留在叠加层）'
);
mustInclude('鸿蒙手机窄屏通知全屏模态避让状态栏', phoneNarrowScope, '.padding({ top: this.safeAreaTop })');
mustInclude(
	'鸿蒙手机窄屏通知全屏模态保留避让口径注释',
	phoneNarrowScope,
	'// 全屏通知面板避让状态栏：否则页头（标题/返回钮）画进系统时钟区域'
);

// ── 4) 鸿蒙根页：返回键消费 + 退后台关闭 ──────────────────────────────────
const backScope = extractScope(
	'鸿蒙根页返回键处理',
	harmonyIndex,
	'onBackPress(): boolean {',
	'onPageHide(): void {'
);
mustInclude('鸿蒙返回键在路由栈有页面时交回默认路由', backScope, 'this.navPathStack.size() > 0');
const idxStackGuard = backScope.indexOf('this.navPathStack.size() > 0');
const idxOverlayGuard = backScope.indexOf('if (this.showNotificationCenter)');
assertThat(
	'鸿蒙返回键先判路由栈再判 overlay（不吞掉栈内页面的返回键）',
	idxStackGuard >= 0 && idxOverlayGuard > idxStackGuard,
	`路由栈守卫 @${idxStackGuard} / overlay 守卫 @${idxOverlayGuard}`
);
mustInclude('鸿蒙返回键关闭通知中心', backScope, 'this.showNotificationCenter = false;');
mustInclude('鸿蒙返回键关闭性能详情层', backScope, 'this.showPerformanceDetails = false;');
mustInclude('鸿蒙返回键被 overlay 消费', backScope, 'return true;');
mustInclude('鸿蒙返回键在无 overlay 时交回默认路由', backScope, 'return false;');
const hideScope = extractScope(
	'鸿蒙根页退后台处理',
	harmonyIndex,
	'onPageHide(): void {',
	'private onPendingShareCodeChanged(): void {'
);
mustInclude('鸿蒙退后台关闭通知中心', hideScope, 'this.showNotificationCenter = false;');
mustInclude('鸿蒙退后台关闭性能详情层', hideScope, 'this.showPerformanceDetails = false;');
mustInclude('鸿蒙根页仍保留切前台校准', harmonyIndex, 'onPageShow(): void {');

// ── 5) 通知中心组件本体不回归（返回钮 / 标题 / 全部已读）──────────────────
mustInclude('鸿蒙通知中心返回钮仍是 SurfaceIconButton', harmonyCenter, 'SurfaceIconButton({');
mustInclude('鸿蒙通知中心返回钮图标仍是 BACK', harmonyCenter, 'icon: AppIcon.BACK,');
mustInclude('鸿蒙通知中心标题仍是「通知」', harmonyCenter, "Text('通知')");
mustInclude('鸿蒙通知中心仍有「全部已读」动作', harmonyCenter, "label: '全部已读',");

// ── 6) 门禁自检：断言总数与文档登记一致 ─────────────────────────────────────
// 断言总数 = 本脚本内的真实断言调用点（mustInclude / assertThat / extractScope / fail），
// 减去 4 个函数定义 + 4 个内部报告调用（mustInclude 1、assertThat 1、extractScope 2、
// 以及 extractScope 内的 fail 调用 2 —— 已在上述 4 个内部调用中计）。
// 本自检块用 problems.push 直接登记问题，不经过失败报告函数，避免自检自身
// 被计入断言调用点、导致计数与文档登记互相追逐。
const selfSource = readFileSync(fileURLToPath(import.meta.url), 'utf8');
const assertionCallSites = (
	selfSource.match(/\b(?:mustInclude|assertThat|extractScope|fail)\s*\(/g) || []
).length;
const assertionTotal = assertionCallSites - 8;
const ledger = readFileSync(join(repoRoot, 'docs/design-system.md'), 'utf8');
const docPatterns = ledger.match(/通知中心外壳门禁断言 \*\*\d+ 条\*\*/g) || [];
if (docPatterns.length !== 1 || docPatterns[0] !== `通知中心外壳门禁断言 **${assertionTotal} 条**`) {
	problems.push(
		`门禁断言数与 docs/design-system.md §20.76 登记不一致：脚本自报 ${assertionTotal} 条，` +
			`文档须且仅须登记一处「通知中心外壳门禁断言 **${assertionTotal} 条**」（实际出现 ${docPatterns.length} 处）`
	);
}
mustInclude('设计系统已登记画布差异（桌面通知板为壳内页面）', ledger, '画布桌面通知板是壳内页面');

// ── 7) 汇总 ────────────────────────────────────────────────────────────────
if (problems.length > 0) {
	console.error('通知中心外壳未按 C142 口径对齐（漂移即 CI 红）：');
	for (const p of problems) console.error('  - ' + p);
	console.error(
		'修正方向：通知中心 overlay 必须（1）整体避让状态栏 safeAreaTop（桌面 / 宽屏侧栏 / 窄屏全屏三分支）；' +
			'（2）在根页 onBackPress 中消费系统返回键并关闭 overlay；' +
			'（3）在 onPageHide 中关闭 overlay，恢复前台不得仍是打开态。'
	);
	process.exit(1);
}
console.log(
	`通知中心外壳三端一致 OK（断言 ${assertionTotal} 条）：` +
		`overlay 页头避让状态栏（桌面 / 宽屏侧栏 / 窄屏全屏）、返回键消费关闭 overlay、退后台关闭 overlay。`
);
