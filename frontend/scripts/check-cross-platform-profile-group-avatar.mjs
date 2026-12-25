#!/usr/bin/env node
/**
 * 跨端「他人主页『群组』分区行内群头像」校验（C127）
 *
 * 规则（docs/design-system.md §20.67「他人主页群组行群头像三端一致」）：
 *   他人主页「群组」分区内每一行的**群头像**三端必须同值同形：
 *   - 直径 36（Web px / Android dp / 鸿蒙 vp 同值）；
 *   - 形状：圆形（circle），不是「群头像 12 圆角方」族；
 *   - 行左内边距 12（画布：行底板左缘 + 12 = 头像左缘）。
 *
 * canonical（Figma 画布 fileKey jI4ZLOpzPKSomGkedXrVFI，2026-12-26 实测 + 目视复核）：
 *   - 移动他人主页板 1299:4095：群组行底板 1299:4163 = 358×52 r16 @988,11987；群头像 1299:4172 = 36×36 r9999 @1000,11995
 *   - 平板他人主页板 1302:10045：群组行底板 1302:10113 = 786×52 r16 @954,22105；群头像 1302:10115 = 36×36 r9999 @966,22113
 *   - Web 实测（dev 栈 390 / 834 视口）：行 358×52 / 786×52，群头像 36×36、border-radius 9999px、x = 行左缘 + 12
 *
 * 例外（不要外推）：「群头像 12 圆角方」族（群卡 / 群聊页头 / 搜索群行 / 我的群组行）
 *   与本行**不同上下文**，本门禁只锁「他人主页群组行」这一处。
 *
 * 用法：node scripts/check-cross-platform-profile-group-avatar.mjs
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

// ── canonical ───────────────────────────────────────────────────────────────
const CANONICAL_PX = 36;
const CANONICAL_ROW_PADDING_PX = 12;

// ── 1) Web（canonical 实现）：size-9 = 36px + rounded-full 圆形 + 行内距 px-3 ──
const tailwindCss = readFileSync(join(frontendRoot, 'src/styles/tailwind.css'), 'utf8');
const spacingMatch = tailwindCss.match(/--spacing:\s*([\d.]+)rem/);
const spacingPx = spacingMatch ? Number(spacingMatch[1]) * 16 : 4;

const webCollections = readFileSync(
	join(frontendRoot, 'src/routes/(app)/users/[userId]/shared/UserCollections.svelte'),
	'utf8'
);
const webGroupList = extractScope(
	'Web 他人主页群组列表',
	webCollections,
	'<ul class="grid gap-2">',
	'</ul>'
);
mustInclude(
	'Web 他人主页群组行群头像 = 36px 圆形（size-9 + rounded-full）',
	webGroupList,
	'flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-subtle'
);
mustInclude(
	'Web 他人主页群组行行内距 12（px-3），群头像贴行左缘 +12',
	webGroupList,
	'hover-btn flex items-center gap-3 rounded-md bg-surface-primary px-3 py-2 shadow-xs'
);
const webSizeNum = Number((webGroupList.match(/flex size-(\d+) shrink-0/) || [])[1]);
const webSizePx = Number.isFinite(webSizeNum) ? webSizeNum * spacingPx : NaN;
if (webSizePx !== CANONICAL_PX) {
	fail(
		`Web 他人主页群组行群头像直径应为 ${CANONICAL_PX}px（size-9），实际 ${webSizePx}px（size-${webSizeNum} × ${spacingPx}px）`
	);
}

// ── 2) Android：Dimens.avatarGroupRow = 36dp + 调用点用该档 + 圆形 ──────────
const dimens = readFileSync(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Dimens.kt'),
	'utf8'
);
mustInclude('Android 新增他人主页群组行头像档', dimens, 'val avatarGroupRow = 36.dp');
const androidSize = Number((dimens.match(/val avatarGroupRow = (\d+)\.dp/) || [])[1]);
if (androidSize !== CANONICAL_PX) {
	fail(`Android Dimens.avatarGroupRow 应为 ${CANONICAL_PX}dp，实际 ${androidSize}dp —— 与画布/Web 漂移即 CI 红`);
}

const androidProfile = readFileSync(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/UserProfileScreen.kt'),
	'utf8'
);
const androidGroupRow = extractScope(
	'Android 他人主页群组行',
	androidProfile,
	'items(groups.take(5)',
	'onClick = { onOpenGroup('
);
mustInclude(
	'Android 他人主页群组行群头像用 36dp 档',
	androidGroupRow,
	'size = Dimens.avatarGroupRow,'
);
mustInclude(
	'Android 他人主页群组行群头像为圆形（CircleShape）',
	androidGroupRow,
	'shape = CircleShape,'
);
mustExclude(
	'Android 他人主页群组行群头像不再用「群头像 12 圆角方」族',
	androidGroupRow,
	'shape = AppShapes.iconTile,'
);
mustExclude(
	'Android 他人主页群组行群头像不再用 40dp 档',
	androidGroupRow,
	'size = Dimens.avatarSm,'
);

// ── 3) 鸿蒙：AVATAR_SIZE.GROUP_ROW = 36 + 调用点引用该档 + 圆形 ─────────────
const designConstants = readFileSync(
	join(harmonyRoot, 'constants/DesignConstants.ets'),
	'utf8'
);
const arkSizesIface = extractScope(
	'鸿蒙 AvatarSizes 接口',
	designConstants,
	'export interface AvatarSizes {',
	'\n}'
);
mustInclude('鸿蒙 AvatarSizes 接口新增 GROUP_ROW 档', arkSizesIface, 'GROUP_ROW: number;');
const arkSizesConst = extractScope(
	'鸿蒙 AVATAR_SIZE 常量',
	designConstants,
	'AVATAR_SIZE: {',
	'\n  },'
);
mustInclude('鸿蒙 AVATAR_SIZE.GROUP_ROW = 36', arkSizesConst, 'GROUP_ROW: 36,');
const arkSize = Number((arkSizesConst.match(/GROUP_ROW:\s*(\d+)/) || [])[1]);
if (arkSize !== CANONICAL_PX) {
	fail(`鸿蒙 AVATAR_SIZE.GROUP_ROW 应为 ${CANONICAL_PX}vp，实际 ${arkSize}vp —— 与画布/Web 漂移即 CI 红`);
}

const harmonyExternal = readFileSync(
	join(harmonyRoot, 'features/me/components/ExternalProfileView.ets'),
	'utf8'
);
const harmonyGroupRow = extractScope(
	'鸿蒙 他人主页群组行',
	harmonyExternal,
	'ForEach(this.groups, (group: GroupItem) => {',
	'}, (group: GroupItem)'
);
mustInclude(
	'鸿蒙 他人主页群组行群头像用 36vp 档',
	harmonyGroupRow,
	'avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.GROUP_ROW,'
);
mustInclude(
	'鸿蒙 他人主页群组行群头像为圆形',
	harmonyGroupRow,
	"shape: 'circle'"
);
mustExclude(
	'鸿蒙 他人主页群组行群头像不再用 44vp 档',
	harmonyGroupRow,
	'AVATAR_SIZE.SMALL_PLUS'
);

// ── 4) 三端同值 ────────────────────────────────────────────────────────────
if ([webSizePx, androidSize, arkSize].some((v) => v !== webSizePx)) {
	fail(
		`三端群头像直径不同值：Web ${webSizePx}px / Android ${androidSize}dp / 鸿蒙 ${arkSize}vp —— 必须同为 ${CANONICAL_PX}`
	);
}

// ── 5) 汇总 ────────────────────────────────────────────────────────────────
if (problems.length > 0) {
	console.error('他人主页群组行群头像三端不一致（漂移即 CI 红）：');
	for (const p of problems) console.error('  - ' + p);
	console.error(
		'修正方向：画布 canonical = 36×36 圆形（移动 1299:4172 / 平板 1302:10115，r9999）—— ' +
			'Web size-9 + rounded-full、Android Dimens.avatarGroupRow(36dp) + CircleShape、' +
			'鸿蒙 AVATAR_SIZE.GROUP_ROW(36vp) + shape circle；改动任一端须同步另两端。'
	);
	process.exit(1);
}
console.log(
	`他人主页群组行群头像三端一致 OK：${CANONICAL_PX}×${CANONICAL_PX} 圆形 —— ` +
		`Web size-9 = ${webSizePx}px / Android Dimens.avatarGroupRow = ${androidSize}dp / 鸿蒙 AVATAR_SIZE.GROUP_ROW = ${arkSize}vp ` +
		`（画布 1299:4172 / 1302:10115 r9999，行左内边距 ${CANONICAL_ROW_PADDING_PX}px）。`
);
