#!/usr/bin/env node
/**
 * 跨端「群公告发布入口收敛」校验（C135）
 *
 * 规则（docs/design-system.md §20.71「群公告发布入口收敛」）：
 *   群组详情「群公告」区段的发布入口三端必须同形：
 *   - 位置：区段标题行右侧（与标题 + 计数同一行），不是标题下方的整行按钮；
 *   - 文案：三端统一「发公告」；
 *   - 形态：安静档软填小按钮（Web soft / Android SOFT / 鸿蒙 surface），不是主操作档；
 *   - 尺寸：SM 档（32 高 / 12 字号，三端同值）；
 *   - 图标：按钮不带前置图标（原生端图标集无 megaphone，硬凑即「Web 喇叭 + 原生铃铛」两套图标）；
 *   - 空态：标题统一「暂无公告」，说明两档（管理者 / 其他）。
 *
 * 用法：node scripts/check-cross-platform-group-announcement.mjs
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
const webPath = join(frontendRoot, 'src/routes/(app)/groups/[groupId]/shared/AnnouncementsList.svelte');
const webButtonPath = join(frontendRoot, 'src/components/ui/button.svelte');
const webThemePath = join(frontendRoot, 'src/styles/theme/theme-registry.css');
const androidPath = join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/GroupDetailScreen.kt');
const androidDimensPath = join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Dimens.kt');
const androidTokensPath = join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Tokens.kt');
const harmonyPath = join(harmonyRoot, 'features/groups/pages/GroupDetailPage.ets');
const harmonyConstantsPath = join(harmonyRoot, 'constants/DesignConstants.ets');

const web = readFileSync(webPath, 'utf8');
const webButton = readFileSync(webButtonPath, 'utf8');
const webTheme = readFileSync(webThemePath, 'utf8');
const android = readFileSync(androidPath, 'utf8');
const androidDimens = readFileSync(androidDimensPath, 'utf8');
const androidTokens = readFileSync(androidTokensPath, 'utf8');
const harmony = readFileSync(harmonyPath, 'utf8');
const harmonyConstants = readFileSync(harmonyConstantsPath, 'utf8');

// ── 1) Web：标题行右侧的安静档「发公告」按钮 ──────────────────────────────
// 作用域：标题行容器（SectionHead + 按钮同一行）
const webRow = extractScope(
	'Web 群公告标题行',
	web,
	'<div class="flex items-end justify-between gap-3">',
	'</div>'
);
mustInclude('Web 区段标题带计数', webRow, 'SectionHead title="群公告" count={announcements.length}');
mustInclude('Web 发布入口文案为「发公告」', webRow, '发公告');
mustInclude('Web 发布入口为安静档（soft）', webRow, 'variant="soft"');
mustInclude('Web 发布入口为 SM 档', webRow, 'size="sm"');
mustExclude('Web 发布入口不得是主操作档', webRow, 'variant="primary"');
mustExclude('Web 发布入口不带前置图标', webRow, '<Megaphone');
mustInclude('Web 空态标题统一「暂无公告」', web, 'title="暂无公告"');
mustInclude('Web 空态说明（管理者档）', web, '发布第一条群公告，让成员第一时间看到最新安排。');
mustInclude('Web 空态说明（其他档）', web, '群主发布公告后会出现在这里。');
mustInclude('Web 空态保留喇叭装饰图标', web, 'Megaphone class="size-6');
assertThat(
	'Web 发布入口与区段标题同行',
	webRow.includes('SectionHead title="群公告"') && webRow.includes('variant="soft"'),
	'标题行容器内须同时含 SectionHead 与发布按钮'
);

// ── 2) Android：标题行动作槽 + 安静档「发公告」 ───────────────────────────
// 作用域：公告 tab 函数体
const androidTab = extractScope(
	'Android 群公告 tab',
	android,
	'private fun GroupAnnouncementsTab(',
	'private fun AnnouncementCard('
);
mustExclude('Android 不得残留整行发布按钮文案', androidTab, 'text = "发布公告"');
mustExclude('Android 不得残留整行按钮铺满', androidTab, 'fillMaxWidth = true');
mustExclude('Android 发布入口不得是主操作档', androidTab, 'variant = ButtonVariant.PRIMARY');
mustInclude('Android 标题组件支持行内动作槽', android, 'actionSlot: (@Composable () -> Unit)? = null');
mustInclude('Android 标题组件优先渲染动作槽', android, 'if (actionSlot != null) {');
mustInclude('Android 标题组件调用动作槽', android, 'actionSlot()');
mustInclude('Android 公告 tab 由标题行承载发布入口', androidTab, 'actionSlot = {');
mustInclude('Android 发布入口文案为「发公告」', androidTab, 'text = "发公告"');
mustInclude('Android 发布入口为安静档（SOFT）', androidTab, 'variant = ButtonVariant.SOFT');
mustInclude('Android 发布入口为 SM 档', androidTab, 'size = ButtonSize.SM');
mustInclude('Android 空态标题统一「暂无公告」', androidTab, 'title = "暂无公告"');
mustInclude('Android 空态说明（管理者档）', androidTab, '发布第一条群公告，让成员第一时间看到最新安排。');
mustInclude('Android 空态说明（其他档）', androidTab, '群主发布公告后会出现在这里。');
mustExclude('Android 旧空态标题已下线', android, '"还没有群公告"');
mustExclude('Android 旧空态说明（管理者档）已下线', android, '"点击上方按钮发布第一条公告"');
mustExclude('Android 旧空态说明（其他档）已下线', android, '"群主发布公告后会显示在这里"');
const androidHeadingIdx = androidTab.indexOf('GroupSectionHeading(');
const androidSlotIdx = androidTab.indexOf('actionSlot = {');
assertThat(
	'Android 发布入口位于区段标题行的动作槽内',
	androidHeadingIdx >= 0 && androidSlotIdx > androidHeadingIdx,
	`标题调用 @${androidHeadingIdx} / 动作槽 @${androidSlotIdx}`
);

// ── 3) 鸿蒙：标题行右侧的安静档「发公告」 ─────────────────────────────────
// 作用域：公告 tab 的标题行（含计数与发布入口）
const harmonyTitle = extractScope(
	'鸿蒙 群公告标题行',
	harmony,
	"Text('群公告')",
	'if (this.announcements.length === 0) {'
);
mustExclude('鸿蒙 不得残留整行发布按钮文案', harmony, "label: '发布新公告'");
mustExclude('鸿蒙 发布入口不得用 accent 变体', harmonyTitle, "variant: 'surface-accent'");
mustExclude('鸿蒙 发布入口不得整行铺满', harmonyTitle, 'fullWidth: true');
mustInclude('鸿蒙 发布入口文案为「发公告」', harmonyTitle, "label: '发公告'");
mustInclude('鸿蒙 发布入口为安静档（surface）', harmonyTitle, "variant: 'surface'");
mustInclude('鸿蒙 发布入口为 SM 档', harmonyTitle, "buttonSize: 'small'");
mustInclude('鸿蒙 标题行用 Blank 把发布入口推到右侧', harmonyTitle, 'Blank()');
mustInclude('鸿蒙 空态说明（管理者档）', harmony, '发布第一条群公告，让成员第一时间看到最新安排。');
mustInclude('鸿蒙 空态说明（其他档）', harmony, '群主发布公告后会出现在这里。');
mustInclude('鸿蒙 空态按管理权限分档', harmony, 'message: this.canManageAnnouncements()');
const harmonyBlankIdx = harmonyTitle.indexOf('Blank()');
const harmonyLabelIdx = harmonyTitle.indexOf("label: '发公告'");
assertThat(
	'鸿蒙 发布入口位于标题行右侧（Blank 之后）',
	harmonyBlankIdx >= 0 && harmonyLabelIdx > harmonyBlankIdx,
	`Blank @${harmonyBlankIdx} / 按钮 @${harmonyLabelIdx}`
);

// ── 4) 三端同值自检（文案 / 形态 / SM 档几何） ────────────────────────────
const webLabel = (webRow.match(/^\s*(发公告)\s*$/m) || [])[1] || '';
const androidLabel = (androidTab.match(/text = "(发公告)"/) || [])[1] || '';
const harmonyLabel = (harmonyTitle.match(/label: '(发公告)'/) || [])[1] || '';
assertThat(
	'三端发布入口文案一致',
	webLabel !== '' && webLabel === androidLabel && androidLabel === harmonyLabel,
	`Web ${webLabel} / Android ${androidLabel} / 鸿蒙 ${harmonyLabel}`
);
const webQuiet = webRow.includes('variant="soft"');
const androidQuiet = androidTab.includes('variant = ButtonVariant.SOFT');
const harmonyQuiet = harmonyTitle.includes("variant: 'surface'");
assertThat(
	'三端发布入口同属安静档',
	webQuiet && androidQuiet && harmonyQuiet,
	`Web soft=${webQuiet} / Android SOFT=${androidQuiet} / 鸿蒙 surface=${harmonyQuiet}`
);
const webSmRow = (webButton.match(/sm: '([^']+)'/) || [])[1] || '';
const webSmH = Number((webSmRow.match(/h-([\d.]+)/) || [])[1]) * 4; // Tailwind h-N = N/4 rem
const webFontPx = Number((webTheme.match(/--text-sm: ([\d.]+)rem/) || [])[1]) * 16;
const androidSmH = Number((androidDimens.match(/val buttonSm = ([\d.]+)\.dp/) || [])[1]);
const androidFontPx = Number((androidTokens.match(/const val sm: Float = ([\d.]+)f \/\/ --text-sm/) || [])[1]);
const harmonySmH = Number((harmonyConstants.match(/BUTTON_HEIGHT_SM: (\d+)/) || [])[1]);
const harmonyFontPx = Number((harmonyConstants.match(/XS: (\d+),\s*\n\s*SM: (\d+),/) || [])[2]);
assertThat(
	'三端 SM 档按钮高度一致（32）',
	webSmH === 32 && webSmH === androidSmH && androidSmH === harmonySmH,
	`Web ${webSmH}px（${webSmRow}）/ Android ${androidSmH}dp / 鸿蒙 ${harmonySmH}vp`
);
assertThat(
	'三端 SM 档按钮字号一致（12）',
	webFontPx === 12 && webFontPx === androidFontPx && androidFontPx === harmonyFontPx,
	`Web ${webFontPx}px / Android ${androidFontPx}sp / 鸿蒙 ${harmonyFontPx}vp`
);

// ── 5) 门禁自检：断言总数与文档登记一致 ─────────────────────────────────────
// 断言总数 = 本脚本内的真实断言调用点（五类：mustInclude / mustExclude /
// assertThat / extractScope / fail），减去 5 个函数定义 + 5 个内部报告调用
// （mustInclude 1、mustExclude 1、assertThat 1、extractScope 2）。
// docs/design-system.md §20.71 登记的断言数必须与之一致，否则 CI 红 ——
// 杜绝「文档写 30、脚本实际 40」这类数字漂移。
// 本自检块用 problems.push 直接登记问题，不经过失败报告函数，避免自检自身
// 被计入断言调用点、导致计数与文档登记互相追逐。
const selfSource = readFileSync(fileURLToPath(import.meta.url), 'utf8');
const assertionCallSites = (
	selfSource.match(/\b(?:mustInclude|mustExclude|assertThat|extractScope|fail)\s*\(/g) || []
).length;
const assertionTotal = assertionCallSites - 10;
const ledger = readFileSync(join(repoRoot, 'docs/design-system.md'), 'utf8');
const docPatterns = ledger.match(/群公告发布入口门禁断言 \*\*\d+ 条\*\*/g) || [];
if (docPatterns.length !== 1 || docPatterns[0] !== `群公告发布入口门禁断言 **${assertionTotal} 条**`) {
	problems.push(
		`门禁断言数与 docs/design-system.md §20.71 登记不一致：脚本自报 ${assertionTotal} 条，` +
			`文档须且仅须登记一处「群公告发布入口门禁断言 **${assertionTotal} 条**」（实际出现 ${docPatterns.length} 处）`
	);
}

// ── 6) 汇总 ────────────────────────────────────────────────────────────────
if (problems.length > 0) {
	console.error('群公告发布入口未按 C135 口径收敛（漂移即 CI 红）：');
	for (const p of problems) console.error('  - ' + p);
	console.error(
		'修正方向：发布入口 = 群公告区段标题行右侧的安静档小按钮，三端统一「发公告」（32 高 / 12 字号 / 无图标）；' +
			'不得回退为标题下方的整行主操作按钮（Web soft / Android SOFT / 鸿蒙 surface）；' +
			'空态标题统一「暂无公告」，说明两档（管理者「发布第一条群公告，让成员第一时间看到最新安排。」/ ' +
			'其他「群主发布公告后会出现在这里。」）。'
	);
	process.exit(1);
}
console.log(
	`群公告发布入口三端收敛 OK（断言 ${assertionTotal} 条）：标题行右侧安静档「发公告」` +
		`（Web soft / Android SOFT / 鸿蒙 surface，SM 档 32 高 · 12 字号，无前置图标）` +
		`；空态统一「暂无公告」+ 说明两档。`
);
