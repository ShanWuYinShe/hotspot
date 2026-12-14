#!/usr/bin/env node
/**
 * 跨端头像首字（占位首字母）字号校验：Web ↔ 鸿蒙 ↔ Android
 *
 * 口径（三端必须一致，漂移即 CI 红）：
 *   1. 比例：首字字号 = 头像直径 × 0.42
 *   2. 下限：不得低于 14px（小头像不缩到不可读）——
 *      鸿蒙 FONT.SIZE.MD、Android titleMedium 均为 14；
 *      Web 此前无下限，xs(20) 档渲染 8.4px（低于全站最小字号 --text-xxs 10px）。
 *
 * 用法：node frontend/scripts/check-cross-platform-avatar.mjs
 * 由 `bun run check:theme` 串联（见 frontend/package.json）。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const frontendRoot = dirname(dirname(fileURLToPath(import.meta.url)));
// --root=<dir> 指定仓库根（便于在别的 worktree / 主树上验证门禁会红）
const rootArg = process.argv.find((a) => a.startsWith('--root='));
const repoRoot = rootArg ? rootArg.slice('--root='.length) : dirname(frontendRoot);

const problems = [];
const fail = (m) => problems.push(m);

function read(path, label) {
	try {
		return readFileSync(path, 'utf8');
	} catch {
		fail('缺少文件：' + label + '（' + path + '）');
		return '';
	}
}

// ── 期望值（唯一真值：三端共同下限 14px / 比例 0.42） ──
const EXPECT_FLOOR_PX = 14;
const EXPECT_RATIO = 0.42;

// ── 1. Web：CSS token ────────────────────────────────────────────────
const sharedCss = read(
	join(repoRoot, 'frontend/src/styles/theme/shared.css'),
	'frontend/src/styles/theme/shared.css'
);
const floorMatch = sharedCss.match(/--cst-avatar-initial-min:\s*([\d.]+)(px|rem)/);
const ratioMatch = sharedCss.match(/--cst-avatar-initial-ratio:\s*([\d.]+)/);
if (!floorMatch) fail('shared.css 缺少 --cst-avatar-initial-min（头像首字字号下限）');
if (!ratioMatch) fail('shared.css 缺少 --cst-avatar-initial-ratio（头像首字直径比）');

let webFloorPx = null;
if (floorMatch) {
	webFloorPx = floorMatch[2] === 'rem' ? Number(floorMatch[1]) * 16 : Number(floorMatch[1]);
	if (webFloorPx !== EXPECT_FLOOR_PX) {
		fail(
			'头像首字下限漂移：Web --cst-avatar-initial-min = ' +
				webFloorPx +
				'px，应为 ' +
				EXPECT_FLOOR_PX +
				'px（对齐鸿蒙 FONT.SIZE.MD / Android titleMedium）'
		);
	}
}
let webRatio = null;
if (ratioMatch) {
	webRatio = Number(ratioMatch[1]);
	if (webRatio !== EXPECT_RATIO) {
		fail('头像首字比例漂移：Web --cst-avatar-initial-ratio = ' + webRatio + '，应为 ' + EXPECT_RATIO);
	}
}

// ── 2. Web：组件必须真正用上 token（防止改了 token 却没接到渲染路径） ──
const avatarSvelte = read(
	join(repoRoot, 'frontend/src/components/shared/Avatar.svelte'),
	'frontend/src/components/shared/Avatar.svelte'
);
if (!/max\(\s*var\(--cst-avatar-initial-min\)/.test(avatarSvelte)) {
	fail('Avatar.svelte 首字字号未使用 max(var(--cst-avatar-initial-min), …) 下限');
}
if (!/var\(--cst-avatar-initial-ratio\)/.test(avatarSvelte)) {
	fail('Avatar.svelte 首字字号未使用 var(--cst-avatar-initial-ratio) 比例');
}

// ── 3. 鸿蒙：FONT.SIZE.MD 下限 + ICON_GLYPH_RATIO 比例 + 组件接线 ──
const designConstants = read(
	join(repoRoot, 'harmonyapp/entry/src/main/ets/constants/DesignConstants.ets'),
	'harmonyapp/.../DesignConstants.ets'
);
const mdMatch = designConstants.match(/SIZE:\s*\{([\s\S]*?)\n  \}/);
let arkFloor = null;
if (mdMatch) {
	const md = mdMatch[1].match(/\bMD:\s*([\d.]+)/);
	if (md) arkFloor = Number(md[1]);
}
const igMatch = designConstants.match(/ICON_GLYPH_RATIO:\s*([\d.]+)/);
let arkRatio = igMatch ? Number(igMatch[1]) : null;

if (arkFloor === null) fail('DesignConstants.ets 未找到 FONT.SIZE.MD（头像首字下限档）');
else if (arkFloor !== EXPECT_FLOOR_PX) {
	fail('头像首字下限漂移：鸿蒙 FONT.SIZE.MD = ' + arkFloor + '，应为 ' + EXPECT_FLOOR_PX);
}
if (arkRatio === null) fail('DesignConstants.ets 未找到 COMPONENT.ICON_GLYPH_RATIO');
else if (arkRatio !== EXPECT_RATIO) {
	fail('头像首字比例漂移：鸿蒙 ICON_GLYPH_RATIO = ' + arkRatio + '，应为 ' + EXPECT_RATIO);
}

const systemAvatar = read(
	join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemAvatar.ets'),
	'harmonyapp/.../SystemAvatar.ets'
);
if (!/Math\.max\(\s*DesignConstants\.FONT\.SIZE\.MD\s*,/.test(systemAvatar)) {
	fail('SystemAvatar.ets 首字字号未使用 Math.max(DesignConstants.FONT.SIZE.MD, …) 下限');
}
if (!/DesignConstants\.COMPONENT\.ICON_GLYPH_RATIO/.test(systemAvatar)) {
	fail('SystemAvatar.ets 首字字号未使用 DesignConstants.COMPONENT.ICON_GLYPH_RATIO 比例');
}

// ── 4. Android：Tokens.Avatar（由 Web CSS --cst-avatar-initial-* 生成）────
// 首字 = max(initialMin, 直径 × initialRatio)：与 Web / 鸿蒙同口径，
// 大头像随直径放大、小头像不缩到不可读（此前固定 titleMedium 14sp 不缩放，是三端唯一破口）。
const tokensKt = read(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Tokens.kt'),
	'androidapp/.../Tokens.kt'
);
const avatarKtBlock = tokensKt.match(/object Avatar \{([\s\S]*?)\n {4}\}/);
let androidFloor = null;
let androidRatio = null;
if (!avatarKtBlock) {
	fail('Tokens.kt 缺少 object Avatar（头像占位首字 token）');
} else {
	const ktMin = avatarKtBlock[1].match(/initialMin: Float = ([\d.]+)f/);
	const ktRatio = avatarKtBlock[1].match(/initialRatio: Float = ([\d.]+)f/);
	if (!ktMin) fail('Tokens.kt Avatar 缺少 initialMin');
	else androidFloor = Number(ktMin[1]);
	if (!ktRatio) fail('Tokens.kt Avatar 缺少 initialRatio');
	else androidRatio = Number(ktRatio[1]);
	if (androidFloor !== null && androidFloor !== EXPECT_FLOOR_PX) {
		fail('头像首字下限漂移：Android Avatar.initialMin = ' + androidFloor + '，应为 ' + EXPECT_FLOOR_PX);
	}
	if (androidRatio !== null && androidRatio !== EXPECT_RATIO) {
		fail('头像首字比例漂移：Android Avatar.initialRatio = ' + androidRatio + '，应为 ' + EXPECT_RATIO);
	}
}
const typeKt = read(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Type.kt'),
	'androidapp/.../Type.kt'
);
if (!/titleMedium\s*=\s*style\(fs\.md\b/.test(typeKt)) {
	fail('Type.kt 的 titleMedium 未绑定 fs.md（Android 头像首字档）');
}
const androidAvatar = read(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/Avatar.kt'),
	'androidapp/.../Avatar.kt'
);
if (!/MaterialTheme\.typography\.titleMedium/.test(androidAvatar)) {
	fail('Avatar.kt 首字未使用 MaterialTheme.typography.titleMedium 样式');
}
if (!/Tokens\.Avatar\.initialMin/.test(androidAvatar)) {
	fail('Avatar.kt 首字未使用生成的 Tokens.Avatar.initialMin 下限');
}
if (!/Tokens\.Avatar\.initialRatio/.test(androidAvatar)) {
	fail('Avatar.kt 首字未使用生成的 Tokens.Avatar.initialRatio 比例');
}
if (!/max\(/.test(androidAvatar)) {
	fail('Avatar.kt 首字字号未套用下限（缺少 max(...)）');
}
if (!/[\w.]+\s*\*\s*Tokens\.Avatar\.initialRatio/.test(androidAvatar)) {
	fail('Avatar.kt 首字字号未按头像直径缩放（缺少「直径 × Tokens.Avatar.initialRatio」）');
}

// ── 5. 汇总 ──
if (problems.length > 0) {
	console.error('头像首字字号三端不一致（漂移即 CI 红）：');
	for (const p of problems) console.error('  - ' + p);
	console.error(
		'修正方向：下限与比例三端同源（Web --cst-avatar-initial-min/ratio、' +
			'鸿蒙 FONT.SIZE.MD / COMPONENT.ICON_GLYPH_RATIO、Android Tokens.Avatar.initialMin/initialRatio）；' +
			'改动任一端后同步另两端。'
	);
	process.exit(1);
}
console.log(
	'头像首字字号三端一致 OK：下限 ' +
		EXPECT_FLOOR_PX +
		'px（Web --cst-avatar-initial-min = ' +
		webFloorPx +
		'px / 鸿蒙 FONT.SIZE.MD = ' +
		arkFloor +
		' / Android Tokens.Avatar.initialMin = ' +
		androidFloor +
		'），比例 ' +
		EXPECT_RATIO +
		'（Web = ' +
		webRatio +
		' / 鸿蒙 ICON_GLYPH_RATIO = ' +
		arkRatio +
		' / Android Tokens.Avatar.initialRatio = ' +
		androidRatio +
		'）。'
);
