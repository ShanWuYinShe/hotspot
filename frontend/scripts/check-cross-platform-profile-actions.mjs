#!/usr/bin/env node
/**
 * 跨端「他人主页动作行宽度断点」校验（C126）
 *
 * 规则（docs/design-system.md §20.66「平板及以上视口，他人主页动作行收为内容宽」）：
 *   他人主页的两枚动作（私信 / 关注·已关注）：
 *   - 窄屏（视口 < 600）：手机范式「两枚各占一半」，保留；
 *   - 宽屏（视口 ≥ 600）：收为内容宽并排（gap 8、靠左），不再被均分拉宽。
 *
 * 断点 600 = Web Tailwind `sm`（frontend/src/styles/tailwind.css 的 --breakpoint-sm: 600px），
 * 与 Android sw600dp / 鸿蒙 isTablet(≥600vp) 的平板阈值同源 → 三端必须同值。
 *
 * canonical（Figma 画布 fileKey jI4ZLOpzPKSomGkedXrVFI）：
 *   - 平板他人主页板 1302:10045：私信 82×42 @x48 / 已关注 96×42 @x138（gap 8、靠左）
 *   - 移动他人主页板 1299:4095：159 / 159（手机范式：两枚各半）
 *   - 桌面他人主页板 1303:19111：82×42 / 96×42，gap 8，右对齐（≥1024 才右对齐）
 *
 * 口径说明：各端字体度量不同（Web px / Android dp / 鸿蒙 vp），内容宽按各自度量自然得出，
 * 故门禁校验「断点同值 + 行为（内容宽 / 各半）+ 布局写法」，不跨端比像素。
 *
 * 用法：node scripts/check-cross-platform-profile-actions.mjs（由 `bun run check:theme` 串联）
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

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
/** 剥注释：只看代码，避免注释里的类名造成假阳性。 */
function codeOnly(text) {
	return text
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/(^|[\s(])\/\/[^\n]*/g, '$1');
}
/** 作用域提取：提取成功才继续，失败记问题（防止改名后断言静默放行）。 */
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

// ────────────────────────────────────────────────────────────────────────────
// 1) Web（canonical）：sm(600px) 以上收为内容宽并排；移动端各半保留
// ────────────────────────────────────────────────────────────────────────────
const tailwindCss = readFileSync(join(frontendRoot, 'src/styles/tailwind.css'), 'utf8');
const webBreakpoint = Number((tailwindCss.match(/--breakpoint-sm:\s*([0-9]+)px/) || [])[1]);
if (webBreakpoint !== 600) {
	fail(
		`Web Tailwind sm 断点应为 600px（C126 canonical：他人主页动作行内容宽起点），实际 ${Number.isFinite(webBreakpoint) ? webBreakpoint : '缺失'} —— 改 sm 断点须同步三端常量`
	);
}

const webProfile = readFileSync(
	join(frontendRoot, 'src/routes/(app)/users/[userId]/+page.svelte'),
	'utf8'
);
expectOccurrences(
	'Web 他人主页两枚动作：窄屏各半（flex-1）+ sm 断点以上内容宽（sm:flex-none）',
	webProfile,
	'hit-slop-44 flex-1 gap-1.5 sm:flex-none',
	4
);
mustExclude(
	'Web 他人主页动作：不得出现 sm:flex-1（sm 断点以上不再均分拉宽）',
	codeOnly(webProfile),
	'sm:flex-1'
);

const identityHero = readFileSync(
	join(frontendRoot, 'src/components/profile/IdentityHero.svelte'),
	'utf8'
);
mustInclude(
	'Web 他人主页动作行容器：gap 8（gap-2）+ lg 以上右对齐、其余靠左',
	identityHero,
	'flex flex-wrap items-center gap-2 lg:justify-end'
);

// ────────────────────────────────────────────────────────────────────────────
// 2) Android：视口 ≥600dp 收为内容宽并排；窄屏各半保留
// ────────────────────────────────────────────────────────────────────────────
const dimens = readFileSync(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Dimens.kt'),
	'utf8'
);
const androidBreakpoint = Number((dimens.match(/val profileActionContentMinDp = ([0-9]+)/) || [])[1]);
if (androidBreakpoint !== webBreakpoint) {
	fail(
		`Android Dimens.profileActionContentMinDp 应与 Web sm 断点同值（${webBreakpoint}），实际 ${Number.isFinite(androidBreakpoint) ? androidBreakpoint : '缺失'} —— 三端断点漂移即 CI 红`
	);
}

const androidProfile = readFileSync(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/UserProfileScreen.kt'),
	'utf8'
);
// C129：两枚动作已抽为 RowScope 扩展函数（ProfileFollowAction / ProfileMessageAction），
// 作用域随之扩到 StatColumn 之前，保证「宽窄档位」断言仍覆盖到真实的两枚动作。
const androidScope = extractScope(
	'Android ProfileCard + 两枚动作作用域',
	androidProfile,
	'private fun ProfileCard(',
	'private fun StatColumn('
);
mustInclude(
	'Android 他人主页动作行：按窗口宽（containerDpSize）判定内容宽',
	androidScope,
	'LocalWindowInfo.current.containerDpSize.width.value >= Dimens.profileActionContentMinDp'
);
expectOccurrences(
	'Android 他人主页两枚动作：宽屏不设权重（内容宽）、窄屏各占一半',
	androidScope,
	'modifier = if (contentWidthActions) Modifier else Modifier.weight(1f)',
	2
);
expectOccurrences(
	'Android 他人主页两枚动作：宽屏不铺满容器、窄屏填满各自半槽',
	androidScope,
	'fillMaxWidth = !contentWidthActions',
	2
);

// ────────────────────────────────────────────────────────────────────────────
// 2.5) C129：动作顺序与主次档三端统一（画布平板他人主页板 1302:10045 =
// 私信 82×42 @x48 / 已关注 96×42 @x138 → **私信在前**）
// ────────────────────────────────────────────────────────────────────────────
// 口径：已关注态「私信」为主操作且排在「已关注」之前；未关注态「关注」在前为主操作。
// 此前 Android 恒「关注在前、双方都安静档」，与 Web / 鸿蒙在已关注态不一致。
const androidActionRow = extractScope(
	'Android 他人主页动作行（C129 顺序分支）',
	androidScope,
	'// C129：动作顺序与主次档对齐',
	'if (blocked) {'
);
const androidFollowingBranch = extractScope(
	'Android 已关注态分支',
	androidActionRow,
	'if (following) {',
	'} else {'
);
const androidMsgIdx = androidFollowingBranch.indexOf('ProfileMessageAction(');
const androidFollowIdx = androidFollowingBranch.indexOf('ProfileFollowAction(');
if (!(androidMsgIdx >= 0 && androidFollowIdx >= 0 && androidMsgIdx < androidFollowIdx)) {
	fail(
		'Android 他人主页已关注态：私信须排在「已关注」之前（对齐 Web / 鸿蒙 / 画布 1302:10045）'
	);
}
mustInclude(
	'Android 他人主页「私信」动作：主次档随关注态切换（已关注=主操作 / 未关注=安静档）',
	androidScope,
	'variant = if (primary) ButtonVariant.PRIMARY else ButtonVariant.SECONDARY'
);
mustInclude(
	'Android 他人主页「私信」图标色随主档切换（主操作取 onAccent / 安静档取主文字色）',
	androidScope,
	'tint = if (primary) colors.textOnAccent else colors.textPrimary'
);

const webFollowedBranch = extractScope(
	'Web 已关注态分支',
	webProfile,
	'{#if page.followed}',
	'{:else}'
);
const webMsgIdx = webFollowedBranch.indexOf('私信');
const webFollowIdx = webFollowedBranch.indexOf('已关注');
if (!(webMsgIdx >= 0 && webFollowIdx >= 0 && webMsgIdx < webFollowIdx)) {
	fail('Web 他人主页已关注态：私信须排在「已关注」之前（画布 1302:10045 canonical）');
}

// ────────────────────────────────────────────────────────────────────────────
// 3) 鸿蒙：视口 ≥600vp 收为内容宽并排；窄屏各半保留
// ────────────────────────────────────────────────────────────────────────────
const harmonyConstants = readFileSync(join(harmonyRoot, 'constants/DesignConstants.ets'), 'utf8');
const harmonyBreakpoint = Number(
	(harmonyConstants.match(/PROFILE_ACTION_CONTENT_MIN_VP: ([0-9.]+)/) || [])[1]
);
if (harmonyBreakpoint !== webBreakpoint) {
	fail(
		`鸿蒙 LAYOUT.PROFILE_ACTION_CONTENT_MIN_VP 应与 Web sm 断点同值（${webBreakpoint}），实际 ${Number.isFinite(harmonyBreakpoint) ? harmonyBreakpoint : '缺失'} —— 三端断点漂移即 CI 红`
	);
}

const harmonyProfile = readFileSync(
	join(harmonyRoot, 'features/me/components/ExternalProfileView.ets'),
	'utf8'
);
mustInclude(
	'鸿蒙 他人主页动作行：按视口宽判定内容宽（≥600vp）',
	harmonyProfile,
	'this.viewportWidthVp >= DesignConstants.LAYOUT.PROFILE_ACTION_CONTENT_MIN_VP'
);
expectOccurrences(
	'鸿蒙 他人主页动作按钮：fullWidth 随断点切换（宽屏内容宽 / 窄屏填满半槽）；私信 1 处 + 关注/已关注 2 处',
	harmonyProfile,
	'fullWidth: !this.isWideActionRow()',
	3
);

mustInclude(
	'鸿蒙 他人主页动作行：宽屏判定必须写成方法（ArkTS @Component 结构体不支持 get 访问器 → 静默 undefined）',
	harmonyProfile,
	'private isWideActionRow(): boolean'
);
mustExclude(
	'鸿蒙 他人主页动作行：不得用 private get 访问器（ArkTS @Component 结构体下求值为 undefined）',
	codeOnly(harmonyProfile),
	'private get isWideActionRow'
);

const harmonyActionScope = extractScope(
	'鸿蒙 他人主页动作行作用域',
	harmonyProfile,
	'// 动作行对齐 web：',
	'.onAreaChange(() => {'
);
mustInclude(
	'鸿蒙 动作行：两枚动作以 Row 包裹（ArkUI Row 主轴按内容宽排布）',
	harmonyActionScope,
	'this.buildMessageAction('
);
expectOccurrences(
	'鸿蒙 动作行：两枚动作各一个 Row 包裹（已关注/未关注两态共 4 处）',
	harmonyActionScope,
	'Row() {',
	4
);
expectOccurrences(
	'鸿蒙 动作行：宽窄差异只落在「动作列宽」一个属性上（layoutWeight 0=内容宽 / 1=各占一半）',
	harmonyActionScope,
	'.layoutWeight(this.isWideActionRow() ? 0 : 1)',
	4
);
mustExclude(
	'鸿蒙 动作行：不得用 Column 包裹动作（ArkUI Column 默认撑满父宽 → 会被均分拉宽）',
	codeOnly(harmonyActionScope),
	'Column() {'
);
// C129：鸿蒙已关注态同样「私信在前 + 主操作」（对齐 Web / 画布）
const harmonyFollowingBranch = extractScope(
	'鸿蒙 已关注态分支',
	harmonyProfile,
	'if (this.isFollowing) {\n          Row() {',
	'} else {'
);
const harmonyMsgIdx = harmonyFollowingBranch.indexOf("this.buildMessageAction('primary')");
const harmonyFollowIdx = harmonyFollowingBranch.indexOf("this.buildFollowAction('surface')");
if (!(harmonyMsgIdx >= 0 && harmonyFollowIdx >= 0 && harmonyMsgIdx < harmonyFollowIdx)) {
	fail('鸿蒙 他人主页已关注态：私信须排在「已关注」之前（对齐 Web / 画布 1302:10045）');
}

mustExclude(
	'鸿蒙 动作行：不得把宽窄写成两棵 if/else 树（ArkUI @Reusable 结构切换会串位 → 图标互换）',
	codeOnly(harmonyProfile),
	'if (this.isWideActionRow())'
);
mustInclude(
	'鸿蒙 动作行：靠左并排（justifyContent Start）',
	harmonyActionScope,
	'.justifyContent(FlexAlign.Start)'
);

// 宽度来源：窗口几何为准（px2vp），AppStorage 仅作首帧同步种子
mustInclude(
	'鸿蒙 视口宽来源：取窗口 windowRect 宽（px2vp），与 EntryAbility 断点链路同口径',
	codeOnly(harmonyProfile),
	'window.getLastWindow('
);
mustInclude(
	'鸿蒙 视口宽来源：首帧用 AppStorage 窗口宽铺种子（避免先窄屏后宽屏跳变）',
	codeOnly(harmonyProfile),
	"this.viewportWidthVp = AppStorage.get<number>('currentWidthVp') ?? 0;"
);

// ── 门禁自检：断言总数与文档登记一致（沿用 C128 §20.68 的机器化口径）──────────
// 断言总数 = 本脚本内的真实断言调用点（五类：mustInclude / mustExclude /
// expectOccurrences / extractScope / fail）减去 5 个函数定义 + 5 个内部报告调用
// （mustInclude 1、mustExclude 1、expectOccurrences 1、extractScope 2）。
// docs/design-system.md §20.66 登记的断言数必须与之一致，否则 CI 红 ——
// 杜绝「文档写 32、脚本实际 40」这类数字漂移。
// 本自检块用 problems.push 直接登记问题（不经过失败报告函数），避免自检自身
// 被计入断言调用点、导致计数与文档登记互相追逐。
const selfSource = readFileSync(fileURLToPath(import.meta.url), 'utf8');
const assertionCallSites = (
	selfSource.match(/\b(?:mustInclude|mustExclude|expectOccurrences|extractScope|fail)\s*\(/g) || []
).length;
const assertionTotal = assertionCallSites - 10;
const ledger = readFileSync(join(repoRoot, 'docs/design-system.md'), 'utf8');
const docPatterns = ledger.match(/他人主页动作行门禁断言 \*\*\d+ 条\*\*/g) || [];
if (docPatterns.length !== 1 || docPatterns[0] !== `他人主页动作行门禁断言 **${assertionTotal} 条**`) {
	problems.push(
		`门禁断言数与 docs/design-system.md §20.66 登记不一致：脚本自报 ${assertionTotal} 条，` +
			`文档须且仅须登记一处「他人主页动作行门禁断言 **${assertionTotal} 条**」（实际出现 ${docPatterns.length} 处）`
	);
}

if (problems.length > 0) {
	console.error('他人主页动作行宽度断点漂移（漂移即 CI 红）：');
	for (const p of problems) console.error(`  - ${p}`);
	console.error(
		'修正方向：断点 600（= Web Tailwind sm）三端同值；窄屏两枚各占一半，宽屏收为内容宽并排（gap 8、靠左）；' +
			'鸿蒙宽屏分支不得用 Column 包裹动作，也不得设 layoutWeight。'
	);
	process.exit(1);
}
console.log(
	`跨端他人主页动作行断点一致 OK（断言 ${assertionTotal} 条）：Web sm(600px) 以上内容宽并排、窄屏各半；` +
		`Android Dimens.profileActionContentMinDp = ${androidBreakpoint}dp；` +
		`鸿蒙 LAYOUT.PROFILE_ACTION_CONTENT_MIN_VP = ${harmonyBreakpoint}vp；` +
		'鸿蒙动作行单树实现（宽窄只差 layoutWeight 0/1，无 Column 包裹、无 if/else 双树），宽屏内容宽靠左、窄屏各占一半。'
);
