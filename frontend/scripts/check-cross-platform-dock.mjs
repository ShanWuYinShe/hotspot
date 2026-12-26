#!/usr/bin/env node
/**
 * 跨端 Dock（底部悬浮导航）几何校验（C123）
 *
 * 规则（docs/design-system.md §20.63「固定规格控件宽度由内容决定」）：
 *   固定规格交互控件（按钮 / 胶囊 / chip / 导航槽 / 工具条项）的宽度由其内容决定，
 *   不得随屏幕分辨率拉长；容器型导航条的宽度 = 内容宽 + 内距。
 *   窄屏时允许整体收缩（保证可读与可点），宽屏/平板时不得再拉长。
 *
 *   canonical（画布 Figma「Navigation/Dock」组件 360×60）：
 *     面板 360 = 面板内距 6×2 + 导航槽位 73×4 + FAB 块 56
 *     槽位 73 = (360 − 12 − 56) ÷ 4   ← 菜单节度，三端同值
 *
 * 用法：node scripts/check-cross-platform-dock.mjs（由 `bun run check:theme` 串联）
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const frontendRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repoRoot = dirname(frontendRoot);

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
/**
 * 剥注释：排除类断言只看代码，避免注释里出现的类名/常量名造成假阳性
 * （如「此前 max-w-lg 512px」这类说明文字不应被判成代码回退）。
 */
function codeOnly(text) {
	return text
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/(^|[\s(])\/\/[^\n]*/g, '$1');
}
/** 作用域提取：提取成功才继续，失败记问题（防止函数/builder 改名后断言静默放行）。 */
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

const CANONICAL_PANEL = 360;
const CANONICAL_SLOT = 73;
const CANONICAL_FAB_BLOCK = 56;
const CANONICAL_PANEL_PADDING = 6;

// ────────────────────────────────────────────────────────────────────────────
// 1) Web：面板宽度封顶到内容宽 token + 槽位等分已封顶面板
// ────────────────────────────────────────────────────────────────────────────
const layoutCss = readFileSync(join(frontendRoot, 'src/styles/theme/layout.css'), 'utf8');
const tokenMatch = layoutCss.match(/--cst-tablet-dock-max:\s*([0-9.]+)rem/);
if (!tokenMatch) {
	fail('Web layout.css：缺少 --cst-tablet-dock-max token（Dock 面板宽度上限）');
}
const webPanelPx = tokenMatch ? Math.round(parseFloat(tokenMatch[1]) * 16) : 0;
if (webPanelPx !== CANONICAL_PANEL) {
	fail(`Web --cst-tablet-dock-max 应为 ${CANONICAL_PANEL}px（22.5rem，画布 Navigation/Dock 组件口径），实际 ${webPanelPx}px`);
}

const WEB_DOCKS = [
	['Web 平板端 Dock', 'src/components/layout/tablet/TabletLayout.svelte'],
	['Web 移动竖屏 Dock', 'src/components/layout/mobile/MobilePortrait.svelte'],
	['Web 移动横屏 Dock', 'src/components/layout/mobile/MobileLandscape.svelte']
];
for (const [label, rel] of WEB_DOCKS) {
	const src = readFileSync(join(frontendRoot, rel), 'utf8');
	mustInclude(`${label}：面板宽度封顶到内容宽 token（--cst-tablet-dock-max）`, src, 'max-w-[var(--cst-tablet-dock-max)]');
	mustExclude(`${label}：不再用 max-w-lg（512px）自由上限`, codeOnly(src), 'max-w-lg');
	mustExclude(`${label}：不再用 max-w-md（448px）自由上限`, codeOnly(src), 'max-w-md');
	mustInclude(`${label}：FAB 块左右各 4px（48 圆钮 → 56 块）`, src, 'shrink-0 px-1');
	mustInclude(`${label}：中心 FAB 为 48 圆钮`, src, 'size-12');
}
const webNavTab = readFileSync(join(frontendRoot, 'src/components/layout/mobile/NavTab.svelte'), 'utf8');
mustInclude('Web Dock 导航槽位等分「已封顶的面板宽」（flex-1 + min-w-0）', webNavTab, 'flex h-full flex-1 min-w-0');

// ────────────────────────────────────────────────────────────────────────────
// 2) Android：面板封顶 + FAB 块定宽 + 槽位等分 + 面板居中
// ────────────────────────────────────────────────────────────────────────────
const dimens = readFileSync(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Dimens.kt'),
	'utf8'
);
const androidPanel = Number((dimens.match(/val dockPanelWidth = ([0-9.]+)\.dp/) || [])[1]);
const androidSlot = Number((dimens.match(/val dockSlotWidth = ([0-9.]+)\.dp/) || [])[1]);
const androidFabBlock = Number((dimens.match(/val dockFabBlockWidth = ([0-9.]+)\.dp/) || [])[1]);
if (androidPanel !== CANONICAL_PANEL) {
	fail(`Android Dimens.dockPanelWidth 应为 ${CANONICAL_PANEL}dp，实际 ${Number.isFinite(androidPanel) ? androidPanel : '缺失'}`);
}
if (androidSlot !== CANONICAL_SLOT) {
	fail(`Android Dimens.dockSlotWidth 应为 ${CANONICAL_SLOT}dp，实际 ${Number.isFinite(androidSlot) ? androidSlot : '缺失'}`);
}
if (androidFabBlock !== CANONICAL_FAB_BLOCK) {
	fail(`Android Dimens.dockFabBlockWidth 应为 ${CANONICAL_FAB_BLOCK}dp，实际 ${Number.isFinite(androidFabBlock) ? androidFabBlock : '缺失'}`);
}
const bottomNav = readFileSync(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/BottomNav.kt'),
	'utf8'
);
mustInclude('Android Dock 面板宽度封顶（widthIn max = 内容宽）', bottomNav, '.widthIn(max = Dimens.dockPanelWidth)');
mustInclude('Android Dock 面板在屏宽方向居中', bottomNav, 'contentAlignment = Alignment.Center');
mustInclude('Android Dock FAB 块定宽 56dp', bottomNav, 'Modifier.width(Dimens.dockFabBlockWidth)');
mustInclude('Android Dock 导航槽位等分已封顶面板', bottomNav, 'Modifier.weight(1f)');
mustExclude('Android Dock 不再用 Arrangement.SpaceEvenly 把固定规格图标摊到整屏宽', bottomNav, 'Arrangement.SpaceEvenly');
const androidDockRow = extractScope(
	'Android Dock Row 作用域',
	bottomNav,
	'Row(\n            modifier = Modifier',
	'verticalAlignment = Alignment.CenterVertically'
);
mustExclude('Android Dock 面板行不再 fillMaxWidth 摊到整屏宽', codeOnly(androidDockRow), 'fillMaxWidth()');

// ────────────────────────────────────────────────────────────────────────────
// 3) 鸿蒙：面板封顶 + FAB 块容器 + 槽位等分 + 不用 SpaceAround
// ────────────────────────────────────────────────────────────────────────────
const designConstants = readFileSync(
	join(repoRoot, 'harmonyapp/entry/src/main/ets/constants/DesignConstants.ets'),
	'utf8'
);
const harmonyPanel = Number((designConstants.match(/DOCK_PANEL_MAX_WIDTH: ([0-9.]+)/) || [])[1]);
const harmonySlot = Number((designConstants.match(/DOCK_SLOT_WIDTH: ([0-9.]+)/) || [])[1]);
const harmonyFabBlock = Number((designConstants.match(/DOCK_FAB_BLOCK_WIDTH: ([0-9.]+)/) || [])[1]);
if (harmonyPanel !== CANONICAL_PANEL) {
	fail(`鸿蒙 LAYOUT.DOCK_PANEL_MAX_WIDTH 应为 ${CANONICAL_PANEL}vp，实际 ${Number.isFinite(harmonyPanel) ? harmonyPanel : '缺失'}`);
}
if (harmonySlot !== CANONICAL_SLOT) {
	fail(`鸿蒙 LAYOUT.DOCK_SLOT_WIDTH 应为 ${CANONICAL_SLOT}vp，实际 ${Number.isFinite(harmonySlot) ? harmonySlot : '缺失'}`);
}
if (harmonyFabBlock !== CANONICAL_FAB_BLOCK) {
	fail(`鸿蒙 LAYOUT.DOCK_FAB_BLOCK_WIDTH 应为 ${CANONICAL_FAB_BLOCK}vp，实际 ${Number.isFinite(harmonyFabBlock) ? harmonyFabBlock : '缺失'}`);
}
mustExclude('鸿蒙 旧 TABLET_NAV_MAX_WIDTH（680vp 平板上限）已废止', designConstants, 'TABLET_NAV_MAX_WIDTH');
mustExclude('鸿蒙 旧 MOBILE_DOCK_MAX_WIDTH（448vp 手机上限）已废止', designConstants, 'MOBILE_DOCK_MAX_WIDTH');
const phoneLayout = readFileSync(
	join(repoRoot, 'harmonyapp/entry/src/main/ets/components/layout/PhoneLayout.ets'),
	'utf8'
);
expectOccurrences(
	'鸿蒙 手机/平板 Dock 面板宽度封顶到内容宽',
	phoneLayout,
	'maxWidth: DesignConstants.LAYOUT.DOCK_PANEL_MAX_WIDTH',
	2
);
mustExclude('鸿蒙 Dock 不再用 FlexAlign.SpaceAround 把固定规格图标摊开', codeOnly(phoneLayout), 'FlexAlign.SpaceAround');
mustInclude('鸿蒙 FAB 块 56vp 容器（48 圆钮 + 左右各 4）', phoneLayout, '.width(DesignConstants.LAYOUT.DOCK_FAB_BLOCK_WIDTH)');
const harmonyFabBlockScope = extractScope(
	'鸿蒙 FloatingFabBlock builder 作用域',
	phoneLayout,
	'@Builder FloatingFabBlock()',
	'@Builder FloatingFab()'
);
mustInclude('鸿蒙 FloatingFabBlock 容器宽度取 DOCK_FAB_BLOCK_WIDTH', harmonyFabBlockScope, 'DOCK_FAB_BLOCK_WIDTH');
const harmonyTabletItem = extractScope(
	'鸿蒙 FloatingTabItem builder 作用域',
	phoneLayout,
	'@Builder FloatingTabItem(index: number)',
	'@Builder FloatingFabBlock()'
);
mustInclude('鸿蒙 平板 Dock 槽位等分已封顶面板（layoutWeight(1)）', harmonyTabletItem, '.layoutWeight(1)');
mustExclude('鸿蒙 平板 Dock 槽位不再固定 LABEL_WIDTH（会被 SpaceAround 甩开）', codeOnly(harmonyTabletItem), 'LABEL_WIDTH');
const harmonyMobileItem = extractScope(
	'鸿蒙 MobileDockItem builder 作用域',
	phoneLayout,
	'@Builder MobileDockItem(index: number)',
	'@Builder FloatingFabBlock()'
);
mustInclude('鸿蒙 手机 Dock 槽位等分已封顶面板（layoutWeight(1)）', harmonyMobileItem, '.layoutWeight(1)');

// ────────────────────────────────────────────────────────────────────────────
// 4) 跨端一致性：canonical 由内容推导，三端必须同值
// ────────────────────────────────────────────────────────────────────────────
const derivedSlot = (CANONICAL_PANEL - CANONICAL_PANEL_PADDING * 2 - CANONICAL_FAB_BLOCK) / 4;
if (derivedSlot !== CANONICAL_SLOT) {
	fail(`canonical 推导不自洽：(${CANONICAL_PANEL} − ${CANONICAL_PANEL_PADDING * 2} − ${CANONICAL_FAB_BLOCK}) ÷ 4 = ${derivedSlot}，应为 ${CANONICAL_SLOT}`);
}
if (!(webPanelPx === androidPanel && androidPanel === harmonyPanel)) {
	fail(`三端 Dock 面板宽不一致：Web ${webPanelPx}px / Android ${androidPanel}dp / 鸿蒙 ${harmonyPanel}vp`);
}
if (!(derivedSlot === androidSlot && androidSlot === harmonySlot)) {
	fail(`三端 Dock 槽位节度不一致：推导 ${derivedSlot} / Android ${androidSlot}dp / 鸿蒙 ${harmonySlot}vp`);
}
if (!(androidFabBlock === harmonyFabBlock)) {
	fail(`三端 Dock FAB 块宽不一致：Android ${androidFabBlock}dp / 鸿蒙 ${harmonyFabBlock}vp`);
}

// ────────────────────────────────────────────────────────────────────────────
// 5) C124：Dock 图标 / 角标 / 选中态规格（图标恒 24、角标外挂零重叠、选中不放大）
// ────────────────────────────────────────────────────────────────────────────
const CANONICAL_ICON = 24;
const CANONICAL_BADGE = 16;
const CANONICAL_BADGE_MAX = 24;
const CANONICAL_BADGE_GAP = 2;

// Web：图标 24 + 选中不放大 + 角标外挂零重叠
mustInclude('Web Dock 导航图标边长 24（三端统一）', webNavTab, 'iconSize = 24');
mustExclude('Web Dock 选中图标不再 scale-110 放大（与角标糊成一团）', codeOnly(webNavTab), 'scale-110');
mustInclude('Web Dock 角标外挂图标右缘外侧（left-full + ml-0.5，与图标主体零重叠）', webNavTab, 'absolute left-full top-0 ml-0.5');
mustInclude('Web Dock 角标使用 dock 档小胶囊（16 高 / 限宽 24）', webNavTab, 'size="dock"');
mustInclude('Web Dock 选中描边 2.25 / 未选 2（描边加粗，不放大）', webNavTab, 'strokeWidth={isActive ? 2.25 : 2}');
mustInclude('Web Dock 槽位内节奏 gap 5（图标—标签—指示条）', webNavTab, 'gap-1.25');
const unreadBadge = readFileSync(join(frontendRoot, 'src/components/shared/UnreadBadge.svelte'), 'utf8');
mustInclude('Web 未读角标 dock 档：h-4 min-w-4 max-w-6 px-1（16 高，99+ 限宽 24）', unreadBadge, "'h-4 min-w-4 max-w-6 items-center justify-center rounded-full px-1 text-xxs font-semibold leading-none tabular-nums'");
for (const [label, rel] of WEB_DOCKS) {
	const src = readFileSync(join(frontendRoot, rel), 'utf8');
	mustInclude(`${label}：导航图标 24`, src, 'iconSize={24}');
	mustExclude(`${label}：不再用 iconSize={25}`, codeOnly(src), 'iconSize={25}');
	mustInclude(`${label}：中心 FAB 的加号 20（与 24 图标协调）`, src, '<Plus class="size-5 text-text-on-accent"');
}

// Android：图标恒 24（不再选中放大）+ 角标外挂 + 标签 12sp + 与 Web/鸿蒙 parity
mustExclude('Android Dock 选中图标不再 scale(1.1f) 放大', codeOnly(bottomNav), '.scale(if (selected) 1.1f else 1f)');
mustInclude('Android Dock 图标取 Dimens.iconMd（24dp）', bottomNav, 'Modifier.size(Dimens.iconMd)');
mustInclude('Android Dock 消息 tab 挂未读角标（与 Web/鸿蒙 parity）', bottomNav, 'badgeCount = if (item.route == Routes.MESSAGES) chatUnread else 0');
mustInclude('Android Dock 角标用 DOCK 档（16 高）', bottomNav, 'size = BadgeSize.DOCK');
mustInclude('Android Dock 角标外挂图标右缘外侧（offset = 图标 24dp + 2dp）', bottomNav, '.offset(x = Dimens.iconMd + DockBadgeGap)');
mustInclude('Android Dock 角标与图标右缘间距 2dp（零重叠）', bottomNav, 'private val DockBadgeGap = 2.dp');
mustInclude('Android Dock 标签字号 12（对齐 Web text-xs / 鸿蒙 FONT.SIZE.SM）', bottomNav, 'fontSize = Tokens.FontSize.sm.sp');
const badgeKt = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/Badge.kt'), 'utf8');
mustInclude('Android Badge 新增 DOCK 档（16 高 / 横 4 / 10 字）', badgeKt, 'DOCK(16.dp, Spacing.xs,');
const endpointsKt = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/data/api/Endpoints.kt'), 'utf8');
mustInclude('Android 角标数据源走 spec system/bootstrap（unread_summary）', endpointsKt, 'SYSTEM_BOOTSTRAP');
const reposKt = readFileSync(join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/data/repo/Repositories.kt'), 'utf8');
mustInclude('Android 仓库提供 bootstrapChatUnread（私聊 + 群聊未读）', reposKt, 'suspend fun bootstrapChatUnread()');

// 鸿蒙：图标不放大 + 角标外挂零重叠 + 标签 12
mustExclude('鸿蒙 Dock 选中图标不再 scale 1.1 放大', codeOnly(phoneLayout), '{ x: 1.1, y: 1.1 }');
expectOccurrences('鸿蒙 Dock 角标改用 dock 档（16 高小胶囊）', phoneLayout, "SystemBadge({ count: this.chatUnreadCount, badgeSize: 'dock' })", 3);
expectOccurrences('鸿蒙 Dock 角标按图标右缘外挂（position x = 图标 24 + 间距 2）', phoneLayout, '.position({ x: DesignConstants.COMPONENT.ICON_SIZE_MD + DesignConstants.LAYOUT.DOCK_BADGE_GAP, y: 0 })', 3);
expectOccurrences('鸿蒙 Dock 图标与角标改 TopStart 叠放（角标显式定位，不再压图标）', phoneLayout, 'Stack({ alignContent: Alignment.TopStart })', 3);
const harmonyBadge = readFileSync(join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemBadge.ets'), 'utf8');
mustInclude('鸿蒙 SystemBadge 支持 dock 档（16 高小胶囊）', harmonyBadge, "badgeSize === 'dock'");

// 跨端一致性：图标边长与角标规格三端同值
const webIcon = Number((webNavTab.match(/iconSize = ([0-9.]+)/) || [])[1]);
const androidIcon = Number((dimens.match(/val iconMd = ([0-9.]+)\.dp/) || [])[1]);
const harmonyIcon = Number((designConstants.match(/ICON_SIZE_MD: ([0-9.]+)/) || [])[1]);
if (!(webIcon === androidIcon && androidIcon === harmonyIcon && webIcon === CANONICAL_ICON)) {
	fail(`三端 Dock 图标边长不一致：Web ${webIcon}px / Android ${androidIcon}dp / 鸿蒙 ${harmonyIcon}vp（canonical ${CANONICAL_ICON}）`);
}
const harmonyBadgeH = Number((designConstants.match(/DOCK_BADGE_HEIGHT: ([0-9.]+)/) || [])[1]);
const harmonyBadgeMax = Number((designConstants.match(/DOCK_BADGE_MAX_WIDTH: ([0-9.]+)/) || [])[1]);
const harmonyBadgeGap = Number((designConstants.match(/DOCK_BADGE_GAP: ([0-9.]+)/) || [])[1]);
const androidBadgeH = Number((badgeKt.match(/DOCK\(([0-9.]+)\.dp/) || [])[1]);
if (!(harmonyBadgeH === androidBadgeH && harmonyBadgeH === CANONICAL_BADGE)) {
	fail(`三端 Dock 角标高度不一致：Android ${androidBadgeH}dp / 鸿蒙 ${harmonyBadgeH}vp（canonical ${CANONICAL_BADGE}）`);
}
if (harmonyBadgeMax !== CANONICAL_BADGE_MAX) {
	fail(`鸿蒙 DOCK_BADGE_MAX_WIDTH 应为 ${CANONICAL_BADGE_MAX}（99+ 限宽，不越 73 槽位），实际 ${harmonyBadgeMax}`);
}
if (harmonyBadgeGap !== CANONICAL_BADGE_GAP) {
	fail(`鸿蒙 DOCK_BADGE_GAP 应为 ${CANONICAL_BADGE_GAP}（角标与图标零重叠），实际 ${harmonyBadgeGap}`);
}
if (problems.length > 0) {
	console.error('Dock 宽度未按内容决定 / 图标角标规格漂移 / 三端刻度不一致（漂移即 CI 红）：');
	for (const p of problems) console.error(`  - ${p}`);
	console.error(
		'修正方向：面板宽 = 内容宽（画布 Navigation/Dock 组件 ' + CANONICAL_PANEL + '×60 = 内距 ' + CANONICAL_PANEL_PADDING + '×2 + 槽位 ' + CANONICAL_SLOT + '×4 + FAB 块 ' + CANONICAL_FAB_BLOCK + '）；禁止 w-full/fillMaxWidth/SpaceEvenly 把固定规格控件摊到整屏宽。'
	);
	process.exit(1);
}
console.log(
	'跨端 Dock 几何与图标角标一致 OK：面板宽 ' + CANONICAL_PANEL + '（Web px / Android dp / 鸿蒙 vp）+ 槽位节度 ' + CANONICAL_SLOT + ' + FAB 块 ' + CANONICAL_FAB_BLOCK + '（面板内距 ' + CANONICAL_PANEL_PADDING + '×2），宽度由内容决定、不随分辨率拉长；图标恒 ' + CANONICAL_ICON + '、角标 ' + CANONICAL_BADGE + ' 高外挂零重叠、选中不放大。'
);
