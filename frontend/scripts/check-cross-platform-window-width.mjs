#!/usr/bin/env node
/**
 * 跨端「窗口宽口径」校验（C131）
 *
 * 规则（docs/design-system.md §20.69「三端判宽必须用窗口宽」）：
 *   - Web：视口宽（window.innerWidth）—— 视口即窗口 ✓
 *   - Android：窗口宽（LocalWindowInfo.current.containerDpSize.width，dp 语义）
 *     不得用 LocalConfiguration.screenWidthDp（那是**整屏**宽：分屏 / 自由窗口 /
 *     折叠展开时窗口比整屏窄，会把窄窗口误判成宽屏档）
 *   - 鸿蒙：窗口宽 vp（AppStorage 'currentWidthVp'，由 EntryAbility 写入）
 *     页面层用 @StorageProp('currentWidthVp') 读取（端上探针实测读数 = 707 ✓，
 *     与 AppStorage 直读一致），不得退化为「断点桶」判定
 *
 * 语义阈值（画布 canonical：Web isWide 960 / desktop 1024）：三端同值，锁死防漂移。
 *   - 鸿蒙 WIDE_MIN_VP = 960（内容双栏 / master-detail）
 *   - 鸿蒙 DESKTOP_MIN_VP = 1024（桌面 chrome 顶栏 + 侧栏）
 *   - 断点桶下界（getBreakpointVp）：sm 320 / md 600 / lg 840 / xl 1200 / xxl 1600
 *
 * 断言计数口径（沿用 C128/C129 的机器化自报）：脚本运行时对每条实际执行的断言计数
 * （mustInclude / mustExclude / expectOccurrences / mustMatch / mustIncludeFile 各 +1），
 * 末尾与 docs/design-system.md §20.69 的唯一登记比对，不一致即红。
 *
 * 用法：node scripts/check-cross-platform-window-width.mjs（由 bun run check:theme 串联）
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const frontendRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repoRoot = dirname(frontendRoot);
const harmonyRoot = join(repoRoot, 'harmonyapp/entry/src/main/ets');
const androidRoot = join(repoRoot, 'androidapp/app/src/main/java');

const problems = [];
let assertionCount = 0;

function fail(message) {
	problems.push(message);
}
function mustInclude(label, text, needle) {
	assertionCount += 1;
	if (!text.includes(needle)) fail(`${label}：缺少 ${JSON.stringify(needle)}`);
}
function mustExclude(label, text, needle) {
	assertionCount += 1;
	if (text.includes(needle)) fail(`${label}：不应出现 ${JSON.stringify(needle)}`);
}
function expectOccurrences(label, text, needle, expected) {
	assertionCount += 1;
	const count = text.split(needle).length - 1;
	if (count !== expected) {
		fail(`${label}：期望 ${expected} 处，实际 ${count} 处（${JSON.stringify(needle)}）`);
	}
}
function mustMatch(label, text, regex) {
	assertionCount += 1;
	if (!regex.test(text)) fail(`${label}：不满足 ${JSON.stringify(regex.source)}`);
}
function mustIncludeFile(label, path, needle) {
	assertionCount += 1;
	let text;
	try {
		text = readFileSync(path, 'utf8');
	} catch (error) {
		fail(`${label}：文件不存在（${path}）—— 断言不可信，请同步更新门禁清单`);
		return;
	}
	if (!text.includes(needle)) fail(`${label}：缺少 ${JSON.stringify(needle)}`);
}

/** 剥注释：只看代码，避免注释里的类名造成假阳性。 */
function codeOnly(text) {
	return text
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/(^|[\s(])\/\/[^\n]*/g, '$1');
}

/** 递归收集指定扩展名的源文件（按字典序，保证断言可复算）。 */
function collectSources(root, ext) {
	const out = [];
	const walk = (dir) => {
		for (const entry of readdirSync(dir).sort()) {
			const full = join(dir, entry);
			const st = statSync(full);
			if (st.isDirectory()) {
				walk(full);
			} else if (entry.endsWith(ext)) {
				out.push(full);
			}
		}
	};
	walk(root);
	return out;
}

// ── Web：视口宽（不动，仅锁住来源，避免被改成别的宽度）──────────────────────
const webPlatform = readFileSync(join(frontendRoot, 'src/stores/platform.svelte.ts'), 'utf8');
mustInclude(
	'Web 视口宽来源：platform store 仍取 window.innerWidth',
	webPlatform,
	'const w = window.innerWidth;'
);
const webTailwind = readFileSync(join(frontendRoot, 'src/styles/tailwind.css'), 'utf8');
mustInclude('Web sm 断点 = 600px（与 Android 600dp / 鸿蒙 600vp 同值）', webTailwind, '--breakpoint-sm: 600px;');

// ── Android：窗口宽（containerDpSize），不得再用整屏宽 ─────────────────────
const androidProfile = readFileSync(
	join(androidRoot, 'com/hotspot/app/ui/screens/UserProfileScreen.kt'),
	'utf8'
);
mustExclude(
	'Android 他人主页动作行：不得使用 LocalConfiguration.screenWidthDp（整屏宽）',
	codeOnly(androidProfile),
	'LocalConfiguration.current.screenWidthDp'
);
mustInclude(
	'Android 他人主页动作行：按窗口宽（containerDpSize）判定内容宽',
	androidProfile,
	'LocalWindowInfo.current.containerDpSize.width.value >= Dimens.profileActionContentMinDp'
);
mustMatch(
	'Android：LocalWindowInfo 属 @ExperimentalComposeUiApi，必须显式 OptIn（不限定注解书写顺序）',
	androidProfile,
	/@OptIn\([^)]*ExperimentalComposeUiApi[^)]*\)/
);
const androidDimens = readFileSync(
	join(androidRoot, 'com/hotspot/app/ui/theme/Dimens.kt'),
	'utf8'
);
mustInclude('Android 宽屏动作阈值 = 600dp（与 Web sm / 鸿蒙同值）', androidDimens, 'val profileActionContentMinDp = 600');
const androidAll = codeOnly(
	collectSources(androidRoot, '.kt')
		.map((f) => readFileSync(f, 'utf8'))
		.join('\n')
);
expectOccurrences(
	'Android 全仓：不得再出现 screenWidthDp（整屏宽判宽）',
	androidAll,
	'screenWidthDp',
	0
);

// ── 鸿蒙：窗口宽 vp + 语义阈值锁定 + 静默降级可观测 ───────────────────────
const harmonyBreakpoint = readFileSync(join(harmonyRoot, 'core/responsive/Breakpoint.ets'), 'utf8');
mustInclude('鸿蒙 宽屏语义阈值 = 960vp（对齐 Web isWide 960）', harmonyBreakpoint, 'export const WIDE_MIN_VP: number = 960;');
mustInclude('鸿蒙 桌面语义阈值 = 1024vp（对齐 Web desktop 1024）', harmonyBreakpoint, 'export const DESKTOP_MIN_VP: number = 1024;');
expectOccurrences('鸿蒙 断点桶下界 lg = 840', harmonyBreakpoint, "case 'lg': return 840;", 1);
expectOccurrences('鸿蒙 断点桶下界 md = 600', harmonyBreakpoint, "case 'md': return 600;", 1);
expectOccurrences('鸿蒙 断点桶下界 sm = 320', harmonyBreakpoint, "case 'sm': return 320;", 1);
expectOccurrences('鸿蒙 断点桶下界 xl = 1200', harmonyBreakpoint, "case 'xl': return 1200;", 1);
expectOccurrences('鸿蒙 断点桶下界 xxl = 1600', harmonyBreakpoint, "case 'xxl': return 1600;", 1);

const harmonyConstants = readFileSync(join(harmonyRoot, 'constants/DesignConstants.ets'), 'utf8');
mustInclude(
	'鸿蒙 他人主页动作行宽屏阈值 = 600vp（与 Web sm 600px / Android 600dp 同值）',
	harmonyConstants,
	'PROFILE_ACTION_CONTENT_MIN_VP: 600,'
);

const harmonyEntry = readFileSync(join(harmonyRoot, 'entryability/EntryAbility.ets'), 'utf8');
mustInclude(
	'鸿蒙 窗口宽写入 AppStorage（currentWidthVp）',
	harmonyEntry,
	"AppStorage.setOrCreate<number>('currentWidthVp', widthVp);"
);
mustInclude(
	'鸿蒙 窗口宽无效时必须告警（不得静默 return → 悄悄回退断点桶）',
	harmonyEntry,
	'窗口宽无效'
);

const harmonyWidthFiles = [
	'components/PageShellContainer.ets',
	'components/SystemPageHeader.ets',
	'components/layout/PhoneLayout.ets',
	'features/main/pages/Index.ets',
	'features/me/pages/ProfilePage.ets',
	'features/messages/pages/MessagePage.ets',
	'features/moments/pages/MomentsFeedPage.ets',
	'features/nearby/pages/NearbyUsersListPage.ets',
	'features/groups/pages/NearbyGroupsListPage.ets',
	'features/search/pages/SearchPage.ets',
	'features/groups/pages/GroupDetailPage.ets',
	'features/home/pages/HomePage.ets'
];
for (const rel of harmonyWidthFiles) {
	mustIncludeFile(
		`鸿蒙 页面层窗口宽读取（${rel}）`,
		join(harmonyRoot, rel),
		"@StorageProp('currentWidthVp')"
	);
}
const harmonyAll = codeOnly(
	collectSources(harmonyRoot, '.ets')
		.map((f) => readFileSync(f, 'utf8'))
		.join('\n')
);
expectOccurrences(
	'鸿蒙 全仓：页面层窗口宽读取点恒为 12 处（新增/删除都要同步门禁清单；C134 群详情封面 +1、C141 首页页头桌面判定 +1）',
	harmonyAll,
	"@StorageProp('currentWidthVp')",
	12
);
const harmonyProfileView = readFileSync(
	join(harmonyRoot, 'features/me/components/ExternalProfileView.ets'),
	'utf8'
);
mustInclude(
	'鸿蒙 他人主页首帧直读窗口宽（AppStorage.get，探针实证可直读）',
	harmonyProfileView,
	"this.viewportWidthVp = AppStorage.get<number>('currentWidthVp') ?? 0;"
);

// ── 门禁自检：断言总数与文档登记一致（沿用 C128/C129 的机器化口径）──────────
const assertionTotal = assertionCount;
const ledger = readFileSync(join(repoRoot, 'docs/design-system.md'), 'utf8');
const docPatterns = ledger.match(/窗口宽口径门禁断言 \*\*\d+ 条\*\*/g) || [];
if (docPatterns.length !== 1 || docPatterns[0] !== `窗口宽口径门禁断言 **${assertionTotal} 条**`) {
	problems.push(
		`门禁断言数与 docs/design-system.md §20.69 登记不一致：脚本自报 ${assertionTotal} 条，` +
			`文档须且仅须登记一处「窗口宽口径门禁断言 **${assertionTotal} 条**」（实际出现 ${docPatterns.length} 处）`
	);
}

if (problems.length > 0) {
	console.error('跨端窗口宽口径漂移（漂移即 CI 红）：');
	for (const p of problems) console.error(`  - ${p}`);
	console.error(
		'修正方向：判宽一律用**窗口宽**（Web 视口 / Android containerDpSize / 鸿蒙 currentWidthVp），' +
			'不得用整屏宽（screenWidthDp）或断点桶代替精确宽度；语义阈值 960 / 1024 三端同值。'
	);
	process.exit(1);
}
console.log(
	`跨端窗口宽口径一致 OK（断言 ${assertionTotal} 条）：Web 视口宽 / Android LocalWindowInfo.containerDpSize / ` +
		'鸿蒙 AppStorage currentWidthVp；语义阈值 960 / 1024 三端同值；鸿蒙页面层 12 处读取点已锁。'
);