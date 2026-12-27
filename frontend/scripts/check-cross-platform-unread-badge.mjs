#!/usr/bin/env node
/**
 * 跨端「Dock 消息角标未读口径」校验（C138）
 *
 * 规则（docs/design-system.md §20.72「Dock 消息角标未读口径收敛」）：
 *   「消息」入口（私聊 + 群聊会话）的角标 = 聊天未读（私聊 + 群聊会话未读之和）；
 *   通知未读（notify_total）只服务通知铃铛，不得进 Dock / 桌面侧栏「消息」角标：
 *   - Web：Dock 消息项取 unread.chat（= private + group），铃铛取 unread.notify；
 *   - Android：Dock 取 system/bootstrap 的 unread_summary（private + group）；
 *   - 鸿蒙：Dock 与桌面侧栏「消息」角标取 KEY_CHAT_UNREAD_COUNT（聊天未读），
 *     铃铛仍取通知未读；服务端真相源 = system/bootstrap 的 unread_summary。
 *
 * 用法：node scripts/check-cross-platform-unread-badge.mjs
 *      （由 `bun run check:theme` 串联；--root=<dir> 可指定仓库根）
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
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
const webStorePath = join(frontendRoot, 'src/stores/unread.svelte.ts');
const webDockPath = join(frontendRoot, 'src/components/layout/mobile/MobilePortrait.svelte');
const webBellPath = join(frontendRoot, 'src/components/home/mobile/HomeMobile.svelte');
const webDesktopPath = join(frontendRoot, 'src/components/layout/desktop/DesktopLayout.svelte');
const androidNavPath = join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/BottomNav.kt');
const androidRepoPath = join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/data/repo/Repositories.kt');
const androidModelPath = join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/data/model/Models.kt');
const harmonyStatePath = join(harmonyRoot, 'core/state/GlobalStateManager.ets');
const harmonyPhonePath = join(harmonyRoot, 'components/layout/PhoneLayout.ets');
const harmonyDesktopPath = join(harmonyRoot, 'components/layout/DesktopLayout.ets');
const harmonyIndexPath = join(harmonyRoot, 'features/main/pages/Index.ets');
const harmonyHomePath = join(harmonyRoot, 'features/home/pages/HomePage.ets');
const harmonyApiPath = join(harmonyRoot, 'core/api/ApiClient.ets');
const harmonyEndpointsPath = join(harmonyRoot, 'core/config/ApiEndpoints.ets');
const harmonyTypesPath = join(harmonyRoot, 'core/types/api/response.ets');
const harmonySyncPath = join(harmonyRoot, 'core/state/MessageSyncManager.ets');
const harmonyMsgPath = join(harmonyRoot, 'features/messages/pages/MessagePage.ets');

const webStore = readFileSync(webStorePath, 'utf8');
const webDock = readFileSync(webDockPath, 'utf8');
const webBell = readFileSync(webBellPath, 'utf8');
const webDesktop = readFileSync(webDesktopPath, 'utf8');
const androidNav = readFileSync(androidNavPath, 'utf8');
const androidRepo = readFileSync(androidRepoPath, 'utf8');
const androidModel = readFileSync(androidModelPath, 'utf8');
const harmonyState = readFileSync(harmonyStatePath, 'utf8');
const harmonyPhone = readFileSync(harmonyPhonePath, 'utf8');
const harmonyDesktop = readFileSync(harmonyDesktopPath, 'utf8');
const harmonyIndex = readFileSync(harmonyIndexPath, 'utf8');
const harmonyHome = readFileSync(harmonyHomePath, 'utf8');
const harmonyApi = readFileSync(harmonyApiPath, 'utf8');
const harmonyEndpoints = readFileSync(harmonyEndpointsPath, 'utf8');
const harmonyTypes = readFileSync(harmonyTypesPath, 'utf8');
const harmonySync = readFileSync(harmonySyncPath, 'utf8');
const harmonyMsg = readFileSync(harmonyMsgPath, 'utf8');

// ── C145：Web 未读角标宿主白名单（源码实测 == 白名单，不多不少） ─────────────
// 相对 frontend/src 的路径。
const CANONICAL_BADGE_HOSTS = [
	'components/messages/ChatListItem.svelte',
	'components/layout/mobile/NavTab.svelte',
	'components/layout/desktop/SidebarNavItem.svelte',
	'components/navigation/ActionIconButton.svelte',
	'routes/(app)/map/shared/MapFilterMenu.svelte'
];

/** 遍历 frontend/src 下所有 .svelte 文件（相对路径，正斜杠）。 */
function walkSvelte(dir, root, out = []) {
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) {
			walkSvelte(full, root, out);
		} else if (entry.endsWith('.svelte')) {
			out.push(full.slice(root.length + 1).split('\\').join('/'));
		}
	}
	return out;
}

// 代码实测的角标宿主集合：凡是 import UnreadBadge 的 .svelte 都算一个宿主。
// 匹配**任何**指向该组件的 import 写法（'@/components/shared/UnreadBadge.svelte' 或
// 相对路径 '../../shared/UnreadBadge.svelte'）——eslint 不约束 import 别名
// （无 no-restricted-imports 路径规则），若只认别名写法，改用相对路径的新宿主
// 就会绕��白名单检查。宁可多认，不可漏认。
const badgeHostFiles = walkSvelte(join(frontendRoot, 'src'), join(frontendRoot, 'src'))
	.filter((rel) =>
		/from\s+['"][^'"]*shared\/UnreadBadge\.svelte['"]/.test(
			readFileSync(join(frontendRoot, 'src', rel), 'utf8')
		)
	)
	.sort();
const badgeHostSet = new Set(badgeHostFiles);
const missingHosts = CANONICAL_BADGE_HOSTS.filter((rel) => !badgeHostSet.has(rel));
const extraHosts = badgeHostFiles.filter((rel) => !CANONICAL_BADGE_HOSTS.includes(rel));

// ── 1) Web（基准端）：Dock 消息角标 = 聊天未读，铃铛 = 通知未读 ─────────────
mustInclude('Web store 聊天未读 = 私聊 + 群聊', webStore, 'chatUnread = Math.max(0, s.private_chat_unread_count + s.group_chat_unread_count);');
mustInclude('Web store 通知未读取 notify_total', webStore, 'notifyUnread = Math.max(0, s.notify_total);');
mustInclude('Web Dock 消息角标取聊天未读', webDock, 'count={unread.chat}');
mustExclude('Web Dock 消息角标不得取通知未读', webDock, 'count={unread.notify}');
mustExclude('Web Dock 消息角标不得取通知 + 聊天合计', webDock, 'count={unread.total}');
mustInclude('Web 铃铛取通知未读', webBell, 'badge={unread.notify}');
mustExclude('Web 铃铛不得取聊天未读', webBell, 'badge={unread.chat}');
mustInclude('Web 桌面侧栏「消息」角标取聊天未读', webDesktop, "badge={item.id === 'messages' ? unread.chat : 0}");
mustInclude('Web 桌面顶栏铃铛取通知未读', webDesktop, 'badge={unread.notify}');
mustExclude('Web 桌面顶栏铃铛不得取聊天未读', webDesktop, 'badge={unread.chat}');

// ── 2) Android：Dock 消息角标 = bootstrap 聊天未读 ─────────────────────────
mustInclude('Android Dock 取 bootstrap 聊天未读', androidNav, 'AppContainer.systemRepository.bootstrapChatUnread()');
mustInclude('Android Dock 消费 bootstrap 结果', androidNav, 'is ApiResult.Ok -> chatUnread = result.data');
mustExclude('Android Dock 不得取通知未读汇总', androidNav, 'unreadSummary()');
mustExclude('Android Dock 不得取通知未读模型', androidNav, 'UnreadSummary.serializer()');
mustInclude('Android 数据源为 system/bootstrap', androidRepo, 'ApiEndpoint.SYSTEM_BOOTSTRAP');
mustInclude('Android 取 unreadSummary.chatUnreadCount', androidRepo, 'result.data.unreadSummary?.chatUnreadCount ?: 0');
mustInclude('Android bootstrap 请求带 client_type=app', androidRepo, 'put("client_type", JsonPrimitive("app"))');
mustInclude('Android 聊天未读合计 = 私聊 + 群聊', androidModel, 'val chatUnreadCount: Int get() = privateChatUnreadCount + groupChatUnreadCount');
mustInclude('Android 映射私聊未读字段', androidModel, '@SerialName("private_chat_unread_count") val privateChatUnreadCount: Int = 0');
mustInclude('Android 映射群聊未读字段', androidModel, '@SerialName("group_chat_unread_count") val groupChatUnreadCount: Int = 0');

// ── 3) 鸿蒙：聊天未读独立键 + Dock / 侧栏换源 ───────────────────────────────
mustInclude('鸿蒙 聊天未读独立存储键', harmonyState, "export const KEY_CHAT_UNREAD_COUNT = 'chatUnreadCount';");
mustInclude('鸿蒙 聊天未读写入方法', harmonyState, 'updateChatUnreadCount(count: number): void {');
mustInclude('鸿蒙 聊天未读读取方法', harmonyState, 'getChatUnreadCount(): number {');
mustExclude('鸿蒙 不得残留从未被读取的死字段', harmonyState, 'private_chat_count');
mustExclude('鸿蒙 不得残留从未被读取的死字段', harmonyState, 'group_chat_count');
mustInclude('鸿蒙 Index 绑定聊天未读', harmonyIndex, '@StorageLink(KEY_CHAT_UNREAD_COUNT) chatUnreadCount: number = 0;');
mustInclude('鸿蒙 Index 向手机布局传聊天未读', harmonyIndex, 'chatUnreadCount: this.chatUnreadCount,');
mustInclude('鸿蒙 Index 向桌面布局传聊天未读', harmonyIndex, 'chatUnreadCount: this.chatUnreadCount,');
mustExclude('鸿蒙 Index 不得再把通知未读当角标下发', harmonyIndex, 'unreadCount: this.unreadCount.total_unread_count');
mustInclude('鸿蒙 手机 Dock 角标取聊天未读', harmonyPhone, 'if (index === 3 && this.chatUnreadCount > 0) {');
mustInclude('鸿蒙 手机 Dock 角标数值取聊天未读', harmonyPhone, "SystemBadge({ count: this.chatUnreadCount, badgeSize: 'dock' })");
mustExclude('鸿蒙 手机 Dock 角标不得取通知未读', harmonyPhone, 'this.unreadCount');
mustInclude('鸿蒙 桌面侧栏「消息」角标取聊天未读', harmonyDesktop, 'return this.chatUnreadCount;');
// 文件级只断言「侧栏角标渲染的就是 badgeCount 的返回值」；「消息」角标取什么数
// 由下方 badgeCount 作用域断言锁定。C141 起桌面顶栏铃铛合法读取通知未读
// （this.unreadCount），文件级禁词会误报，故不再做全文件禁词。
mustInclude('鸿蒙 桌面侧栏角标渲染走 badgeCount', harmonyDesktop, 'SystemBadge({ count: this.badgeCount(item) })');
mustInclude('鸿蒙 铃铛仍取通知未读', harmonyHome, 'SystemBadge({ count: this.unreadCount.total_unread_count })');

// 作用域：桌面侧栏 badgeCount 函数体（「消息」项角标取数）
const harmonyBadgeScope = extractScope(
	'鸿蒙 桌面侧栏 badgeCount',
	harmonyDesktop,
	'private badgeCount(item: AppNavItem): number {',
	'private handleNavClick(item: AppNavItem): void {'
);
mustInclude('鸿蒙 侧栏「消息」角标取聊天未读（作用域内）', harmonyBadgeScope, 'return this.chatUnreadCount;');
mustExclude('鸿蒙 侧栏「消息」角标不得取通知未读（作用域内）', harmonyBadgeScope, 'this.unreadCount');

// 作用域：手机 Dock 消息项（TabBarBuilder 内的角标块）
const harmonyDockScope = extractScope(
	'鸿蒙 手机 Dock 消息项',
	harmonyPhone,
	'// 消息 tab（index 3）未读角标',
	'Text(TAB_ITEMS[index].label)'
);
mustInclude('鸿蒙 手机 Dock 角标数值取聊天未读（作用域内）', harmonyDockScope, 'SystemBadge({ count: this.chatUnreadCount');
mustExclude('鸿蒙 手机 Dock 角标不得取通知未读（作用域内）', harmonyDockScope, 'this.unreadCount');

// ── 4) 鸿蒙服务端真相源 = system/bootstrap 的 unread_summary ─────────────────
mustInclude('鸿蒙 bootstrap 端点常量', harmonyEndpoints, "readonly BOOTSTRAP: string = '/api/v1/system/bootstrap';");
mustInclude('鸿蒙 bootstrap 取数方法', harmonyApi, 'static async getBootstrap(): Promise<ApiResponse<BootstrapData>> {');
mustInclude('鸿蒙 bootstrap 请求体带 client_type', harmonyApi, "client_type: 'app'");
mustInclude('鸿蒙 bootstrap 响应含未读摘要', harmonyTypes, 'unread_summary?: BootstrapUnreadSummary;');
mustInclude('鸿蒙 未读摘要含私聊未读', harmonyTypes, 'private_chat_unread_count: number;');
mustInclude('鸿蒙 未读摘要含群聊未读', harmonyTypes, 'group_chat_unread_count: number;');

// 作用域：getBootstrap 方法体（聊天未读真相源的取数端点）
const harmonyBootstrapScope = extractScope(
	'鸿蒙 getBootstrap 方法体',
	harmonyApi,
	'static async getBootstrap(): Promise<ApiResponse<BootstrapData>> {',
	'\n  }'
);
mustInclude('鸿蒙 getBootstrap 命中 system/bootstrap 端点（作用域内）', harmonyBootstrapScope, 'ApiEndpoints.SYSTEM.BOOTSTRAP');
mustExclude('鸿蒙 getBootstrap 不得改取其它端点（作用域内）', harmonyBootstrapScope, 'ApiEndpoints.SYSTEM.HEALTH');
mustInclude('鸿蒙 校准方法', harmonySync, 'async syncChatUnreadCount(): Promise<void> {');
mustInclude('鸿蒙 校准取私聊未读', harmonySync, 'summary.private_chat_unread_count');
mustInclude('鸿蒙 校准取群聊未读', harmonySync, 'summary.group_chat_unread_count');
mustInclude('鸿蒙 新消息增量 +1', harmonySync, 'private incrementChatUnread(senderId: string): void {');
mustInclude('鸿蒙 私聊增量接入', harmonySync, 'this.incrementChatUnread(senderId);');
mustInclude('鸿蒙 群聊增量接入', harmonySync, "this.incrementChatUnread(payload.sender?.user_id ?? '');");
mustInclude('鸿蒙 会话列表回写真相', harmonyMsg, 'GlobalStateManager.getInstance().updateChatUnreadCount(this.getTotalUnread());');

// 作用域：私聊 / 群聊会话拉取方法（失败必须与「成功但空列表」区分，否则回写会把角标清零）
const harmonyPrivateLoader = extractScope(
	'鸿蒙 loadPrivateChats',
	harmonyMsg,
	'private async loadPrivateChats(cursor?: string): Promise<ChatItem[] | null> {',
	'private async loadGroupChats('
);
mustInclude('鸿蒙 私聊拉取方法返回可空（失败与空列表区分）', harmonyPrivateLoader, 'Promise<ChatItem[] | null> {');
mustInclude(
	'鸿蒙 私聊拉取异常路径返回 null（失败时不得回写 0）',
	harmonyMsg,
	"hilog.error(DOMAIN_NUMBER, TAG, '加载私聊失败');\n      return null;"
);
mustExclude(
	'鸿蒙 私聊拉取异常路径不得返回空数组（否则回写把角标清零）',
	harmonyMsg,
	"hilog.error(DOMAIN_NUMBER, TAG, '加载私聊失败');\n      return [];"
);
const harmonyGroupLoader = extractScope(
	'鸿蒙 loadGroupChats',
	harmonyMsg,
	'private async loadGroupChats(cursor?: string): Promise<ChatItem[] | null> {',
	'private async loadMore('
);
mustInclude('鸿蒙 群聊拉取方法返回可空（失败与空列表区分）', harmonyGroupLoader, 'Promise<ChatItem[] | null> {');
mustInclude(
	'鸿蒙 群聊拉取异常路径返回 null（失败时不得回写 0）',
	harmonyMsg,
	"hilog.error(DOMAIN_NUMBER, TAG, '加载群聊失败');\n      return null;"
);
mustExclude(
	'鸿蒙 群聊拉取异常路径不得返回空数组（否则回写把角标清零）',
	harmonyMsg,
	"hilog.error(DOMAIN_NUMBER, TAG, '加载群聊失败');\n      return [];"
);
mustInclude(
	'鸿蒙 聊天未读回写受两侧拉取成功约束',
	harmonyMsg,
	'if (privateOk && groupOk) {\n        GlobalStateManager.getInstance().updateChatUnreadCount(this.getTotalUnread());\n      }'
);

// ── 5) 三端同值自检：聊天未读口径都是「私聊 + 群聊」 ──────────────────────────
const webChatExpr = /private_chat_unread_count \+ s\.group_chat_unread_count/.test(webStore);
const androidChatExpr = /privateChatUnreadCount \+ groupChatUnreadCount/.test(androidModel);
const harmonyChatExpr = /summary\.private_chat_unread_count\)[\s\S]{0,120}summary\.group_chat_unread_count/.test(harmonySync);
assertThat(
	'三端聊天未读口径一致（私聊 + 群聊）',
	webChatExpr && androidChatExpr && harmonyChatExpr,
	`Web ${webChatExpr} / Android ${androidChatExpr} / 鸿蒙 ${harmonyChatExpr}`
);
assertThat(
	'通知未读不参与「消息」角标（三端一致）',
	!webDock.includes('count={unread.notify}') &&
		!androidNav.includes('unreadSummary()') &&
		!harmonyPhone.includes('this.unreadCount') &&
		// 鸿蒙桌面：只看侧栏 badgeCount 作用域（C141 起桌面顶栏铃铛合法读取通知未读）
		!harmonyBadgeScope.includes('this.unreadCount'),
	'Web Dock / Android Dock / 鸿蒙 Dock 与桌面侧栏 badgeCount 均不得出现通知未读来源'
);

// ── 6) C145：角标宿主白名单 —— 新增未读角标宿主必须显式评审（防「角标压图标」复发） ──
// 背景：C124 已把 Dock 角标改成「图标右缘外挂 +2px、与图标主体零重叠」（三端同值）。
// 但 Web 侧曾残留一个「角标锚在图标右上角内侧」的宿主（RailIcon，absolute -right-2
// -top-1.5），它从未被任何布局渲染（死代码），而两份设计文档却把它列为 canonical
// 消费方 —— 即「代码里根本不存在的组件被文档登记为规范」。C145 起：
//   1) 死代码清除；文档消费方列表与代码实测集合逐项对齐（门禁反查）；
//   2) 角标宿主集合 == 白名单（不多不少）：新增宿主必须同时进白名单与文档，
//      避免「又来一个压住图标的角标」无人评审就合入。
assertThat(
	'Web 不得复现死代码 RailIcon（角标锚在图标右上角内侧，且从未被任何布局渲染）',
	!existsSync(join(frontendRoot, 'src/components/layout/mobile/RailIcon.svelte')),
	'frontend/src/components/layout/mobile/RailIcon.svelte 不得存在（死代码；其 -right-2 -top-1.5 锚点违反 C124 零重叠）'
);
assertThat(
	'Web 未读角标宿主集合 == canonical 白名单（新增宿主必须显式评审）',
	missingHosts.length === 0 && extraHosts.length === 0,
	`白名单缺失（代码里没有）: ${missingHosts.join(' / ') || '无'}；白名单外多出（代码里多出）: ${extraHosts.join(' / ') || '无'}；实测 ${badgeHostFiles.length} 个宿主`
);

// 每个宿主的「已批准渲染形态」：正例断言，形态被改写即红。
const webActionIconButton = readFileSync(
	join(frontendRoot, 'src/components/navigation/ActionIconButton.svelte'),
	'utf8'
);
mustInclude(
	'Web 顶栏铃铛角标锚点 = 右上外扩 4（C76 canonical，三端一致；当前唯一与图标有重叠的角标，改动须先过顾问）',
	webActionIconButton,
	'absolute -right-1 -top-1'
);
const webSidebarNavItem = readFileSync(
	join(frontendRoot, 'src/components/layout/desktop/SidebarNavItem.svelte'),
	'utf8'
);
mustInclude(
	'Web 桌面侧栏徽标为行尾独立列（ml-auto mr-2.5，不压图标）',
	webSidebarNavItem,
	'<span class="ml-auto mr-2.5">'
);
const webChatListItem = readFileSync(
	join(frontendRoot, 'src/components/messages/ChatListItem.svelte'),
	'utf8'
);
mustInclude(
	'Web 会话行徽标为行内元素（无绝对定位包裹，不压图标）',
	webChatListItem,
	"<UnreadBadge count={chat.unread} variant={isSelected ? 'inverse' : 'accent'} />"
);
const webMapFilterMenu = readFileSync(
	join(frontendRoot, 'src/routes/(app)/map/shared/MapFilterMenu.svelte'),
	'utf8'
);
mustInclude(
	'Web 地图筛选菜单计数徽标为行内元素（无绝对定位包裹，不压图标）',
	webMapFilterMenu,
	"<UnreadBadge count={activeFilters.size} variant={open ? 'inverse' : 'accent'} />"
);

// 文档 ↔ 代码：canonical 消费方列表必须与白名单逐项一致（代码—文档双向对齐）。
const badgeLedger = readFileSync(join(repoRoot, 'docs/design-system.md'), 'utf8');
const badgeHostBaseNames = CANONICAL_BADGE_HOSTS.map((rel) =>
	rel.split('/').pop().replace(/\.svelte$/, '')
);
const badgeCanonicalMatch = badgeLedger.match(
	/canonical = Web `shared\/UnreadBadge\.svelte`（[\s\S]*?；消费 ([A-Za-z]+(?: \/ [A-Za-z]+)*)/
);
const docConsumers = badgeCanonicalMatch ? badgeCanonicalMatch[1].split(' / ') : [];
const badgeCanonicalRegion = badgeCanonicalMatch ? badgeCanonicalMatch[0] : '';
assertThat(
	'设计文档 §20.11 的 canonical 消费方列表 == 代码实测宿主白名单',
	docConsumers.length === badgeHostBaseNames.length &&
		badgeHostBaseNames.every((name) => docConsumers.includes(name)),
	`文档登记 ${docConsumers.join(' / ') || '（未解析到）'}；代码实测 ${badgeHostBaseNames.join(' / ')}`
);
// §20.11 的 canonical 句单独判定：§20.79 本身要如实记载 RailIcon 的历史，
// 故不能对整份文档做禁词（只能禁「canonical 消费方列表里出现 RailIcon」）。
assertThat(
	'设计文档 §20.11 的 canonical 消费方列表不得含死代码 RailIcon',
	!badgeCanonicalRegion.includes('RailIcon'),
	`§20.11 canonical 句：${badgeCanonicalRegion || '（未解析到）'}`
);
mustExclude('Figma 设计审计不得再把死代码 RailIcon 登记为 canonical 消费方', readFileSync(join(repoRoot, 'docs/figma-design-audit.md'), 'utf8'), 'RailIcon');

// ── 7) 门禁自检：断言总数与文档登记一致 ─────────────────────────────────────
// 断言总数 = 本脚本内的真实断言调用点（五类：mustInclude / mustExclude /
// assertThat / extractScope / fail），减去 5 个函数定义 + 5 个内部报告调用
// （mustInclude 1、mustExclude 1、assertThat 1、extractScope 2）。
// docs/design-system.md §20.72 登记的断言数必须与之一致，否则 CI 红 ——
// 杜绝「文档写 30、脚本实际 40」这类数字漂移。
// 本自检块用 problems.push 直接登记问题，不经过失败报告函数，避免自检自身
// 被计入断言调用点、导致计数与文档登记互相追逐。
const selfSource = readFileSync(fileURLToPath(import.meta.url), 'utf8');
const assertionCallSites = (
	selfSource.match(/\b(?:mustInclude|mustExclude|assertThat|extractScope|fail)\s*\(/g) || []
).length;
const assertionTotal = assertionCallSites - 10;
const ledger = readFileSync(join(repoRoot, 'docs/design-system.md'), 'utf8');
const docPatterns = ledger.match(/未读角标口径门禁断言 \*\*\d+ 条\*\*/g) || [];
if (docPatterns.length !== 1 || docPatterns[0] !== `未读角标口径门禁断言 **${assertionTotal} 条**`) {
	problems.push(
		`门禁断言数与 docs/design-system.md §20.72 登记不一致：脚本自报 ${assertionTotal} 条，` +
			`文档须且仅须登记一处「未读角标口径门禁断言 **${assertionTotal} 条**」（实际出现 ${docPatterns.length} 处）`
	);
}

// ── 8) 汇总 ────────────────────────────────────────────────────────────────
if (problems.length > 0) {
	console.error('Dock 消息角标未读口径未按 C138 收敛（漂移即 CI 红）：');
	for (const p of problems) console.error('  - ' + p);
	console.error(
		'修正方向：「消息」入口（私聊 + 群聊会话）角标一律取聊天未读 = 私聊未读 + 群聊未读，' +
			'服务端真相源为 system/bootstrap 的 unread_summary；通知未读只服务通知铃铛，' +
			'不得进 Dock / 桌面侧栏「消息」角标（Web unread.chat / Android bootstrapChatUnread / 鸿蒙 KEY_CHAT_UNREAD_COUNT）。'
	);
	process.exit(1);
}
console.log(
	`Dock 消息角标未读口径三端一致 OK（断言 ${assertionTotal} 条）：` +
		`「消息」角标 = 私聊 + 群聊会话未读（Web unread.chat / Android bootstrapChatUnread / 鸿蒙 KEY_CHAT_UNREAD_COUNT），` +
		`通知未读只服务铃铛。`
);
