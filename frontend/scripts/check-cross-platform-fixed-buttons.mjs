#!/usr/bin/env node
/**
 * 跨端「固定规格控件不被均分 / 通栏拉宽」校验（C125）
 *
 * 规则（docs/design-system.md §20.65「固定规格控件宽度由内容决定，不随容器均分」）：
 *   固定规格交互控件（动作按钮 / 胶囊 / chip / 加载更多）的宽度由其内容决定，
 *   不得用 flex-1 / fillMaxWidth / fullWidth / w-full 把它均分或铺满容器；
 *   容器型控制条（灵动岛展开中枢、聊天动作面板）宽度 = 内容宽 + 内距。
 *
 * 例外清单（登记在册，不得一刀切 —— 全出血媒体、表单单枚主 CTA、弹层动作项等见 §20.65）：
 *   - 群卡片封面 / 群详情封面：全出血（沉浸式），宽度由内容决定但必须顶到屏幕边缘；
 *   - 表单单枚主 CTA（登录 / 注册 / 保存 / 发布 / 注销）：通栏；
 *   - 弹层动作项（sheet 内每行一个动作）：通栏；
 *   - 移动端他人主页两枚动作：各占一半（手机范式，sm 断点以上才收为内容宽）。
 *
 * canonical（Figma 画布 fileKey jI4ZLOpzPKSomGkedXrVFI）：
 *   - 桌面他人主页动作行 1303:19111：私信 82×42 / 已关注 96×42，gap 8，右对齐（内容宽并排）
 *   - 平板画板 1302:10045：82×42 / 96×42，gap 8（内容宽，靠左；C126 按 834 实测回写）
 *   - 移动画板 1299:4095：159 / 159（手机范式：两枚各半）
 *   - 群组卡「加入」1299:3013：48×32，右对齐
 *
 * 用法：node scripts/check-cross-platform-fixed-buttons.mjs（由 `bun run check:theme` 串联）
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const frontendRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repoRoot = dirname(frontendRoot);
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
function expectOccurrences(label, text, needle, expected) {
	const count = text.split(needle).length - 1;
	if (count !== expected) {
		fail(`${label}：期望 ${expected} 处，实际 ${count} 处（${JSON.stringify(needle)}）`);
	}
}
/** 剥注释：类断言只看代码，避免注释里出现的类名造成假阳性。 */
function codeOnly(text) {
	return text
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/(^|[\s(])\/\/[^\n]*/g, '$1');
}
/** 作用域提取：提取成功才继续，失败记问题（防止函数 / builder 改名后断言静默放行）。 */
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

// canonical 几何（画布实测）
const CANONICAL_JOIN_WIDTH = 48; // 画布 1299:3013 群组卡「加入」48×32
const CANONICAL_JOIN_HEIGHT = 32;

// ────────────────────────────────────────────────────────────────────────────
// 1) Web：他人主页动作行（桌面 = 内容宽并排右对齐；移动 = 各半保留）
// ────────────────────────────────────────────────────────────────────────────
const identityHero = readFileSync(
	join(frontendRoot, 'src/components/profile/IdentityHero.svelte'),
	'utf8'
);
mustInclude(
	'Web 他人主页动作行：桌面（lg）改为内容宽并排右对齐',
	identityHero,
	'lg:justify-end'
);
mustExclude(
	'Web 他人主页动作行：不再 lg:flex-col 竖排铺满（桌面改并排）',
	codeOnly(identityHero),
	'lg:flex-col'
);
mustExclude(
	'Web 他人主页动作行：不再 lg:items-stretch 强制拉伸子项',
	codeOnly(identityHero),
	'lg:items-stretch'
);
mustExclude(
	'Web 他人主页动作行：不再 lg:[&>*]:w-full 把每个动作拉成整行宽',
	codeOnly(identityHero),
	'lg:[&>*]:w-full'
);

const profilePage = readFileSync(
	join(frontendRoot, 'src/routes/(app)/users/[userId]/+page.svelte'),
	'utf8'
);
expectOccurrences(
	'Web 他人主页两枚动作：移动端各半（flex-1）+ sm 断点以上内容宽（sm:flex-none）',
	profilePage,
	'hit-slop-44 flex-1 gap-1.5 sm:flex-none',
	4
);
mustExclude(
	'Web 他人主页动作：不得出现 sm:flex-1（sm 断点以上不再均分拉宽）',
	codeOnly(profilePage),
	'sm:flex-1'
);

// ────────────────────────────────────────────────────────────────────────────
// 2) Web：桌面岛动作 / 通知中心 / 聊天动作面板 = 内容宽；岛标准底栏唯一
// ────────────────────────────────────────────────────────────────────────────
const messagesDesktop = readFileSync(
	join(frontendRoot, 'src/routes/(app)/messages/desktop/MessagesDesktop.svelte'),
	'utf8'
);
expectOccurrences('Web 桌面消息岛：两枚动作按钮为内容宽', messagesDesktop, 'class="hit-slop h-8"', 2);
mustExclude(
	'Web 桌面消息岛：动作按钮不再 flex-1 均分拉宽',
	codeOnly(messagesDesktop),
	'flex-1 hit-slop h-8'
);
mustExclude(
	'Web 桌面消息岛：页面级重复「Esc 收起」底栏已删（标准底栏在 IslandCapsule）',
	messagesDesktop,
	'收起'
);

const locationPanel = readFileSync(
	join(frontendRoot, 'src/routes/(app)/map/desktop/LocationDesktopPanel.svelte'),
	'utf8'
);
expectOccurrences('Web 桌面地图岛：两枚动作按钮为内容宽', locationPanel, 'class="hit-slop h-8"', 2);
mustExclude(
	'Web 桌面地图岛：动作按钮不再 flex-1 均分拉宽',
	codeOnly(locationPanel),
	'flex-1 hit-slop h-8'
);
mustExclude(
	'Web 桌面地图岛：页面级重复「Esc 收起」底栏已删（标准底栏在 IslandCapsule）',
	locationPanel,
	'收起'
);
mustExclude(
	'Web 桌面地图岛：页面级重复「返回上一页」底栏已删',
	locationPanel,
	'返回上一页'
);

const notifyPage = readFileSync(join(frontendRoot, 'src/routes/(app)/notify/+page.svelte'), 'utf8');
expectOccurrences('Web 通知中心：「全部标为已读」为内容宽', notifyPage, 'class="hit-slop h-8"', 1);
mustExclude(
	'Web 通知中心：「全部标为已读」不再 flex-1 均分拉宽',
	codeOnly(notifyPage),
	'flex-1 hit-slop h-8'
);

const chatInputBar = readFileSync(
	join(frontendRoot, 'src/components/messages/ChatInputBar.svelte'),
	'utf8'
);
mustInclude(
	'Web 聊天动作面板：容器宽度 = 内容宽（w-fit）',
	chatInputBar,
	'w-fit'
);
expectOccurrences(
	'Web 聊天动作面板：三枚动作按钮不再 flex-1 均分拉宽',
	chatInputBar,
	'class="hover-btn flex min-h-11 items-center justify-center gap-2 rounded-md px-3 text-sm text-text-primary transition-colors duration-standard focus-ring disabled:opacity-50"',
	3
);
mustExclude(
	'Web 聊天动作面板：不再用 flex-1 把三枚动作摊满面板宽',
	codeOnly(chatInputBar),
	'min-h-11 flex-1 items-center'
);

const islandCapsule = readFileSync(
	join(frontendRoot, 'src/components/layout/page/IslandCapsule.svelte'),
	'utf8'
);
mustInclude(
	'Web 灵动岛：标准底栏仍在（Esc 收起）——重复底栏删除后不得误删标准底栏',
	islandCapsule,
	'<span>收起</span>'
);
mustInclude(
	'Web 灵动岛：标准底栏 Esc 键位仍在',
	islandCapsule,
	'>Esc</kbd>'
);
mustInclude(
	'Web 灵动岛：标准底栏「平滑回顶」仍在',
	islandCapsule,
	'平滑回顶'
);

// ────────────────────────────────────────────────────────────────────────────
// 3) Android：群组卡「加入」胶囊 48×32 右对齐；通知中心「加载更多」内容宽居中
// ────────────────────────────────────────────────────────────────────────────
const nearbyCards = readFileSync(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/NearbyCards.kt'),
	'utf8'
);
const androidGroupCard = extractScope(
	'Android NearbyGroupCard 作用域',
	nearbyCards,
	'fun NearbyGroupCard(',
	'fun NearbyGroupListCard('
);
mustInclude(
	'Android 群组卡「加入」胶囊右对齐（画布 1299:3013）',
	androidGroupCard,
	'.align(Alignment.End)'
);
mustInclude(
	`Android 群组卡「加入」胶囊宽 ${CANONICAL_JOIN_WIDTH}（画布 48×32）`,
	androidGroupCard,
	`.width(${CANONICAL_JOIN_WIDTH}.dp)`
);
mustInclude(
	`Android 群组卡「加入」胶囊高 ${CANONICAL_JOIN_HEIGHT}（Dimens.joinPill）`,
	androidGroupCard,
	'.height(Dimens.joinPill)'
);
const androidFillCount = androidGroupCard.split('fillMaxWidth()').length - 1;
if (androidFillCount !== 1) {
	fail(
		`Android 群组卡内 fillMaxWidth 应恰好 1 处（群封面媒体框，全出血例外），实际 ${androidFillCount} 处 —— 「加入」胶囊不得再通栏铺满卡片`
	);
}

const dimens = readFileSync(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Dimens.kt'),
	'utf8'
);
const joinPill = Number((dimens.match(/val joinPill = ([0-9.]+)\.dp/) || [])[1]);
if (joinPill !== CANONICAL_JOIN_HEIGHT) {
	fail(`Android Dimens.joinPill 应为 ${CANONICAL_JOIN_HEIGHT}dp（画布 48×32），实际 ${Number.isFinite(joinPill) ? joinPill : '缺失'}`);
}

const notifyScreen = readFileSync(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/NotifyScreen.kt'),
	'utf8'
);
const androidLoadMore = extractScope(
	'Android 通知中心「加载更多」作用域',
	notifyScreen,
	'} else if (query.isBlank() && cursor != null) {',
	'SystemButton('
);
mustInclude(
	'Android 通知中心「加载更多」：按钮内容宽居中（对齐 Web LoadMoreButton 容器 flex justify-center）',
	androidLoadMore,
	'contentAlignment = Alignment.Center'
);

// ────────────────────────────────────────────────────────────────────────────
// 4) 鸿蒙：群管理三动作 / 举报分页「加载更多」不再通栏；群卡加入 pill 内容宽
// ────────────────────────────────────────────────────────────────────────────
const harmonyGroupDetail = readFileSync(
	join(harmonyRoot, 'features/groups/pages/GroupDetailPage.ets'),
	'utf8'
);
const harmonyGroupAdmin = extractScope(
	'鸿蒙群管理动作区作用域',
	harmonyGroupDetail,
	'// 群管理入口',
	'.padding(DesignConstants.SPACING.LG)'
);
mustExclude(
	'鸿蒙群管理三动作（编辑群组信息 / 邀请成员 / 封禁名单）：不再 fullWidth 通栏',
	codeOnly(harmonyGroupAdmin),
	'fullWidth: true'
);
mustInclude(
	'鸿蒙群管理三动作仍在（删除只针对 fullWidth，不得误删动作本身）',
	harmonyGroupAdmin,
	'label:'
);
expectOccurrences(
	'鸿蒙群管理区保留三枚动作按钮',
	harmonyGroupAdmin,
	'SystemButton({',
	3
);

const harmonyReports = readFileSync(
	join(harmonyRoot, 'features/me/pages/MyReportsPage.ets'),
	'utf8'
);
const harmonyLoadMore = extractScope(
	'鸿蒙举报分页「加载更多」作用域',
	harmonyReports,
	"label: '加载更多'",
	'.margin({ top: DesignConstants.SPACING.LG })'
);
mustExclude(
	'鸿蒙举报分页「加载更多」：不再 fullWidth 通栏（对齐 Web LoadMoreButton 内容宽居中）',
	codeOnly(harmonyLoadMore),
	'fullWidth: true'
);

const harmonyGroupCard = readFileSync(
	join(harmonyRoot, 'features/groups/components/GroupCard.ets'),
	'utf8'
);
mustInclude(
	'鸿蒙群组卡「加入」pill：内容宽（fillWidth:false），不随卡片拉伸',
	harmonyGroupCard,
	'fillWidth: false'
);
mustExclude(
	'鸿蒙群组卡「加入」pill：不得 fillWidth:true 铺满卡片',
	codeOnly(harmonyGroupCard),
	'fillWidth: true'
);

const harmonyDesignConstants = readFileSync(join(harmonyRoot, 'constants/DesignConstants.ets'), 'utf8');
const harmonyBtnSm = Number((harmonyDesignConstants.match(/BUTTON_HEIGHT_SM: ([0-9.]+)/) || [])[1]);
if (harmonyBtnSm !== CANONICAL_JOIN_HEIGHT) {
	fail(
		`鸿蒙 COMPONENT.BUTTON_HEIGHT_SM 应为 ${CANONICAL_JOIN_HEIGHT}vp（画布 48×32 的高度档），实际 ${Number.isFinite(harmonyBtnSm) ? harmonyBtnSm : '缺失'}`
	);
}

// ────────────────────────────────────────────────────────────────────────────
// 5) 鸿蒙 fullWidth 白名单：逐文件登记，超出白名单的新增即红
// ────────────────────────────────────────────────────────────────────────────
const HARMONY_FULLWIDTH_WHITELIST = {
	// C135：群公告发布入口由「标题下方整行 fullWidth 胶囊」改为「标题行右侧安静小按钮」
	// → 本文件 fullWidth:true 由 11 处减为 10 处（整行按钮下线）
	'features/groups/pages/GroupDetailPage.ets': 10,
	'features/chat/components/MessageActionsSheet.ets': 6,
	'features/chat/components/ChatActionsSheet.ets': 5,
	'features/auth/pages/LoginPage.ets': 3,
	'features/me/pages/ProfileEditPage.ets': 2,
	'features/me/components/ProfileRemarkSheet.ets': 2,
	'features/me/components/ProfileIdentityCard.ets': 2,
	'features/me/components/ProfileGuestView.ets': 2,
	'components/SystemDialog.ets': 2,
	'features/settings/pages/SafetySettingsPage.ets': 1,
	'features/moments/pages/CreateMomentPage.ets': 1,
	'features/groups/pages/CreateGroupPage.ets': 1
};
function walkEts(dir, out = []) {
	for (const name of readdirSync(dir)) {
		const full = join(dir, name);
		if (statSync(full).isDirectory()) walkEts(full, out);
		else if (name.endsWith('.ets')) out.push(full);
	}
	return out;
}
const harmonyFullWidthTotal = {};
for (const file of walkEts(harmonyRoot)) {
	const rel = relative(harmonyRoot, file);
	const count = codeOnly(readFileSync(file, 'utf8')).split('fullWidth: true').length - 1;
	if (count > 0) harmonyFullWidthTotal[rel] = count;
}
for (const [rel, count] of Object.entries(harmonyFullWidthTotal)) {
	const expected = HARMONY_FULLWIDTH_WHITELIST[rel];
	if (expected === undefined) {
		fail(
			`鸿蒙 ${rel} 出现 ${count} 处 fullWidth:true，未在 §20.65 例外白名单登记 —— 先判定它属于「全出血媒体 / 表单单枚主 CTA / 弹层动作项」哪一类，再登记；不允许默认通栏`
		);
	} else if (expected !== count) {
		fail(
			`鸿蒙 ${rel} 的 fullWidth:true 处数应为 ${expected}（§20.65 白名单），实际 ${count} —— 增删都要同步白名单`
		);
	}
}
for (const [rel, expected] of Object.entries(HARMONY_FULLWIDTH_WHITELIST)) {
	const actual = harmonyFullWidthTotal[rel];
	if (actual === undefined) {
		fail(`鸿蒙 ${rel} 的 fullWidth:true 处数应为 ${expected}，实际 0 —— 白名单登记项被删除`);
	}
}
const harmonyFullWidthSum = Object.values(harmonyFullWidthTotal).reduce((a, b) => a + b, 0);
const whitelistSum = Object.values(HARMONY_FULLWIDTH_WHITELIST).reduce((a, b) => a + b, 0);
if (harmonyFullWidthSum !== whitelistSum) {
	fail(
		`鸿蒙 fullWidth:true 合计应为 ${whitelistSum} 处，实际 ${harmonyFullWidthSum} 处 —— 白名单与实现漂移`
	);
}

if (problems.length > 0) {
	console.error('固定规格控件被均分 / 通栏拉宽，或三端规格漂移（漂移即 CI 红）：');
	for (const p of problems) console.error(`  - ${p}`);
	console.error(
		'修正方向：固定规格控件宽度由内容决定（画布 1299:3013 群组卡「加入」48×32；桌面他人主页动作 82×42 / 96×42 并排右对齐）；' +
			'禁止 flex-1 / fillMaxWidth / fullWidth / w-full 摊到整容器宽；' +
			'确属全出血媒体、表单单枚主 CTA、弹层动作项的，先在 §20.65 例外清单登记再实现。'
	);
	process.exit(1);
}
console.log(
	'跨端固定规格控件宽度由内容决定 OK：Web 他人主页桌面动作内容宽并排右对齐（移动各半保留）、' +
		'桌面消息/地图岛与通知中心/聊天动作面板不再被均分、岛标准底栏唯一；' +
		`Android 群组卡「加入」${CANONICAL_JOIN_WIDTH}×${CANONICAL_JOIN_HEIGHT} 右对齐、通知中心加载更多内容宽居中；` +
		'鸿蒙群管理三动作与举报分页不再通栏、群卡加入 pill 内容宽；' +
		`鸿蒙 fullWidth 白名单 ${whitelistSum} 处与实现一致。`
);
