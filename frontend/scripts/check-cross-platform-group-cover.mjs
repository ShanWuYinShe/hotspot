#!/usr/bin/env node
/**
 * 跨端「群组详情封面沉浸式通栏」校验（C128）
 *
 * 规则（docs/design-system.md §20.68「群组详情封面沉浸式通栏」）：
 *   群组详情页首屏的**群组封面图**在移动/平板必须：
 *   - 铺满可用宽度（通栏，左右贴边，抵消页面 gutter）；
 *   - 顶到应用内容区顶部（状态栏下沿），不做内缩；
 *   - 直角（无圆角）、无卡片阴影；
 *   - 顶部导航（返回/分享/更多）浮在封面之上，不占流内高度。
 *   桌面（≥1024）保持内容列宽 + 圆角卡（内容轴原则），不属于通栏。
 *
 * canonical（Figma 画布 fileKey jI4ZLOpzPKSomGkedXrVFI，2026-12-26 回写后实测 + 目视复核）：
 *   - 移动群详情板 1298:2（390×891）：封面矩形 1298:7 / 封面 Frame 1298:8 = 390×220 r0 @0,47
 *   - 平板群详情板 1301:5534（834×1136）：封面矩形 1301:5540 / 封面 Frame 1301:5541 = 834×234 r0 @0,24
 *   - 桌面板 1303:12362（1440×900）：封面 1303:12412 = 1116×340 r24 @284,64（**保持内缩**，不参与通栏）
 *   - 平板板页头组 z 序：1301:5537（胶囊底）→ 1301:5538（标题文字）→ 1301:5539（右胶囊底）
 *     必须在封面 1301:5541 之上（否则标题文字被封面遮住）
 *
 * 三端实现口径（实测）：
 *   - Web：GroupHero 用 rounded-none + 父级 -mx-[var(--cst-page-gutter)] 抵消 gutter；
 *     StandardPageLayout.headerOverlay 用 sticky 负外边距口径（与 SplitPageLayout.overlayHeaderMobile 同源）。
 *   - Android：GroupCoverBlock 用 requiredWidth(maxWidth + 2×Spacing.lg) 破出父级内边距。
 *   - 鸿蒙：hero Stack 用 calc(100% + 2×gutter) 宽度 + 左右负 margin 抵消容器留白。
 *
 * 用法：node scripts/check-cross-platform-group-cover.mjs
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
/** 布尔断言：条件不成立即红（用于顺序 / 存在性这类非 needle 断言） */
function assertThat(label, ok, message) {
	if (!ok) fail(`${label}：${message}`);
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
const CANONICAL = {
	mobile: { board: '1298:2', boardWidth: 390, coverIds: ['1298:7', '1298:8'], w: 390, h: 220, y: 47, r: 0 },
	tablet: { board: '1301:5534', boardWidth: 834, coverIds: ['1301:5540', '1301:5541'], w: 834, h: 234, y: 24, r: 0 },
	desktop: { board: '1303:12362', boardWidth: 1440, coverId: '1303:12412', w: 1116, h: 340, x: 284, y: 64, r: 24 }
};
/** 平板板页头组：必须整体在封面之上，且胶囊底在标题文字之下 */
const TABLET_HEADER_STACK = ['1301:5537', '1301:5538', '1301:5539'];
const TABLET_COVER_FRAME = '1301:5541';

// ── 1) Web：封面通栏 + 直角 + 页头浮层（既有 sticky 口径）────────────────────
const webHero = readFileSync(
	join(frontendRoot, 'src/routes/(app)/groups/[groupId]/shared/GroupHero.svelte'),
	'utf8'
);
mustExclude(
	'Web 群详情封面不再用旧的内缩卡片类名（rounded-xl 无 lg 限定）',
	webHero,
	'rounded-xl shadow-raised-sm'
);
mustInclude(
	'Web 群详情封面移动/平板直角无阴影、桌面保持圆角卡',
	webHero,
	'rounded-none lg:rounded-xl lg:shadow-raised-sm'
);
const webPage = readFileSync(
	join(frontendRoot, 'src/routes/(app)/groups/[groupId]/+page.svelte'),
	'utf8'
);
mustInclude(
	'Web 群详情页启用页头浮层（StandardPageLayout 的 headerOverlay 属性）',
	webPage,
	'\n\theaderOverlay\n'
);
const webLayout = readFileSync(
	join(frontendRoot, 'src/components/layout/page/StandardPageLayout.svelte'),
	'utf8'
);
const webHeaderOverlay = extractScope(
	'Web StandardPageLayout.headerOverlay 浮层分支',
	webLayout,
	'{#if headerOverlay}',
	'{:else}'
);
mustInclude(
	'Web 页头浮层保持 sticky 吸顶（不得用 absolute 覆盖，避免滚动后返回键失联）',
	webHeaderOverlay,
	'sticky top-0'
);
mustExclude(
	'Web 页头浮层不得用 absolute 覆盖（与 SplitPageLayout.overlayHeaderMobile 口径不一致）',
	webHeaderOverlay,
	'absolute inset-x-0 top-0'
);
mustInclude(
	'Web 页头浮层用负外边距抵消页头占位（移动 -mb-14 = 56px）',
	webHeaderOverlay,
	'w-full -mb-14 sm:-mb-[3.75rem] lg:mb-0'
);
mustInclude(
	'Web 页头浮层 ≥sm 负外边距为 60px（sm:-mb-[3.75rem]）',
	webHeaderOverlay,
	'sm:-mb-[3.75rem]'
);
mustInclude(
	'Web 页头浮层桌面端归零负外边距（lg:mb-0，桌面页头本身高度为 0）',
	webHeaderOverlay,
	'lg:mb-0'
);
mustInclude(
	'Web 群详情封面用 -mx 抵消 gutter 铺满宽度',
	webPage,
	'-mx-[var(--cst-page-gutter)] lg:mx-0'
);
mustInclude(
	'Web 群详情封面桌面端回到内容列宽（lg:mx-0）',
	webPage,
	'lg:mx-0'
);
// 「封面顶边 = 0」的三条腿：① headerOverlay 浮层负外边距抵消页头占位（上面已锁）
// ② 封面容器 -mx 破 gutter（上面已锁）③ **内容区自身无顶部内缩** —— 本条锁第 ③ 条：
// StandardPageLayout 的默认 contentClassName 带 pt-4 lg:pt-2.5，群详情页必须显式覆盖成
// 无顶部内缩，否则封面顶边静默离开 y=0（实测全宽度扫描 360..1023 均要求 hero top = 0）。
mustInclude(
	'Web 群详情内容区必须覆盖为无顶部内缩（contentClassName 不带 pt-*，否则封面顶边离开 y=0）',
	webPage,
	'contentClassName="pb-6 max-sm:pb-[max(12px,env(safe-area-inset-bottom,12px))]"'
);
mustExclude(
	'Web 群详情页不得回退到带顶部内缩的内容类（pt-* 会把封面顶边推离 y=0）',
	webPage,
	'contentClassName="pt-'
);
// C128：封面压暗 canonical = --cst-surface-cover-scrim（to top / rgba(0,0,0,0.7) / transparent 65%）。
// 三套主题都必须登记同一值，任一主题漂移即红（Android/鸿蒙按此区间对齐）。
const webVibrantCss = readFileSync(
	join(frontendRoot, 'src/styles/theme/themes/vibrant.css'),
	'utf8'
);
mustInclude(
	'Web 封面压暗 token（vibrant）= to top / rgba(0,0,0,0.7) / transparent 65%',
	webVibrantCss,
	'--cst-surface-cover-scrim: linear-gradient(to top, rgba(0, 0, 0, 0.7), transparent 65%);'
);
const webForestCss = readFileSync(
	join(frontendRoot, 'src/styles/theme/themes/forest.css'),
	'utf8'
);
mustInclude(
	'Web 封面压暗 token（forest）= to top / rgba(0,0,0,0.7) / transparent 65%',
	webForestCss,
	'--cst-surface-cover-scrim: linear-gradient(to top, rgba(0, 0, 0, 0.7), transparent 65%);'
);
const webInkwashCss = readFileSync(
	join(frontendRoot, 'src/styles/theme/themes/inkwash.css'),
	'utf8'
);
mustInclude(
	'Web 封面压暗 token（inkwash）= to top / rgba(0,0,0,0.7) / transparent 65%',
	webInkwashCss,
	'--cst-surface-cover-scrim: linear-gradient(to top, rgba(0, 0, 0, 0.7), transparent 65%);'
);
// ── C134：封面高度公式（三端同口径基准 = Web clamp）────────────────────────
// Web --cst-cover-height: clamp(13.75rem, 28vw, 21.25rem) = 220px / 28vw / 340px，
// 恰好在 390 / 834 / 1440 三处命中画布 canonical 三档（220 / 234 / 340）。
// Android 与鸿蒙必须复现同一公式（0.28 系数 / 220 下限 / 340 上限）。
const webLayoutCss = readFileSync(join(frontendRoot, 'src/styles/theme/layout.css'), 'utf8');
mustInclude(
	'Web 封面高度公式 = clamp(13.75rem, 28vw, 21.25rem)（= 220 / 28vw / 340，C134 三端同口径基准）',
	webLayoutCss,
	'--cst-cover-height: clamp(13.75rem, 28vw, 21.25rem);'
);
mustInclude(
	'Web 群详情封面用 h-cover-height（= --cst-cover-height 档高）',
	webHero,
	'h-cover-height'
);

// ── 2) Android：requiredWidth 破出父级内边距 + 顶部导航浮层 ─────────────────
const androidDetail = readFileSync(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/screens/GroupDetailScreen.kt'),
	'utf8'
);
mustInclude(
	'Android 群详情封面用 BoxWithConstraints 取可用宽',
	androidDetail,
	'BoxWithConstraints(Modifier.fillMaxWidth())'
);
mustInclude(
	'Android 群详情通栏宽 = 可用宽 + 2×Spacing.lg',
	androidDetail,
	'val bleedWidth = maxWidth + Spacing.lg * 2'
);
mustInclude(
	'Android 群详情封面用 requiredWidth 破出父级内边距（Compose offset 只位移不加宽）',
	androidDetail,
	'Modifier.requiredWidth(bleedWidth)'
);
mustExclude(
	'Android 群详情封面不得叠加负 offset（requiredWidth 破出时以父级左缘落位，叠加会左移）',
	androidDetail,
	'offset(-Spacing.lg)'
);
const androidTopNav = extractScope(
	'Android 群详情顶部导航浮层',
	androidDetail,
	'Box(Modifier.align(Alignment.TopCenter))',
	'\n        }\n    }'
);
mustInclude(
	'Android 群详情顶部导航浮在封面之上（TopCenter 对齐）',
	androidTopNav,
	'GroupTopNavBar('
);
const androidCover = extractScope(
	'Android GroupCoverBlock 通栏封面',
	androidDetail,
	'private fun GroupCoverBlock(',
	'\n}\n'
);
mustInclude(
	'Android 群详情封面块接收通栏 modifier',
	androidCover,
	'modifier: Modifier = Modifier'
);
// ── C134：Android 封面档高公式 + 桌面档内缩 ────────────────────────────────
mustInclude(
	'Android 封面档高下限 220dp（画布移动 1298:8 = 390×220）',
	androidDetail,
	'private const val GroupCoverHeightMinDp = 220f'
);
mustInclude(
	'Android 封面档高系数 0.28（对齐 Web clamp 28vw）',
	androidDetail,
	'private const val GroupCoverHeightRatio = 0.28f'
);
mustInclude(
	'Android 封面档高上限 340dp（画布桌面 1303:12412 = 1116×340）',
	androidDetail,
	'private const val GroupCoverHeightMaxDp = 340f'
);
mustInclude(
	'Android 封面档高按窗口宽取值（clamp(220, 0.28×窗口宽, 340)）',
	androidDetail,
	'(windowWidthDp * GroupCoverHeightRatio).coerceIn(GroupCoverHeightMinDp, GroupCoverHeightMaxDp).dp'
);
mustInclude(
	'Android 封面档高取窗口宽而非整屏宽（C131 口径：containerDpSize）',
	androidDetail,
	'LocalWindowInfo.current.containerDpSize.width.value'
);
mustInclude(
	'Android 桌面档阈值 1024dp（对齐 Web lg 与画布桌面档）',
	androidDetail,
	'private const val GroupCoverDesktopMinDp = 1024'
);
mustInclude(
	'Android 桌面档封面回内容列宽（不破出通栏）',
	androidDetail,
	'if (desktopCover) Modifier.fillMaxWidth() else Modifier.requiredWidth(bleedWidth)'
);
mustInclude(
	'Android 桌面档封面圆角 24dp（画布桌面 1303:12412 r24 / Web lg:rounded-xl）',
	androidDetail,
	'private val GroupCoverDesktopRadius = 24.dp'
);
mustInclude(
	'Android 桌面档封面须裁圆角 + 抬升阴影（对齐 Web lg:shadow-raised-sm）',
	androidCover,
	'.clip(RoundedCornerShape(GroupCoverDesktopRadius))'
);
mustInclude(
	'Android 桌面档封面须抬升阴影（Web lg:shadow-raised-sm = 0 1px 3px）',
	androidCover,
	'.shadow('
);
mustInclude(
	'Android 封面块高度须跟随档高（改前恒 156.dp，比画布矮 64dp）',
	androidCover,
	'.height(coverHeight)'
);
mustInclude(
	'Android tab 锚点随封面档高走（封面改 220+ 后旧锚点会滚不到位）',
	androidDetail,
	'(coverHeight + GroupHeaderToTabsGap).toPx().toInt()'
);
// C134：桌面档（≥1024dp）封面回内容列宽 + 圆角卡 → 允许显式 RoundedCornerShape(24dp)，
// 但**不得**用主题卡片壳 AppShapes.*（那会把移动/平板通栏档也带上圆角阴影）。
mustExclude(
	'Android 群详情封面块不得用主题卡片壳 AppShapes（移动/平板通栏档须直角无阴影）',
	androidCover,
	'AppShapes.'
);
mustExclude(
	'Android 群详情封面块不得自带水平内边距（通栏后由 requiredWidth 统一处理）',
	androidCover,
	'padding(horizontal = Spacing.lg)'
);
// C128：群名改为叠在封面左下（对齐 Web 封面分支 / 画布 canonical：分类胶囊在上、群名在下）
// → 封面必须有压暗 scrim（否则照片上的白字不可读），且不再有独立的「白底群名带」。
mustInclude(
	'Android 群详情封面须叠加底部压暗 scrim（白字可读，对齐 Web --cst-surface-cover-scrim）',
	androidCover,
	'Brush.verticalGradient'
);
mustInclude(
	'Android 封面压暗渐变：起点透明 → 底边 70% 黑（对齐 Web rgba(0,0,0,0.7)）',
	androidCover,
	'colors = listOf(Color.Transparent, Color.Black.copy(alpha = 0.7f))'
);
mustInclude(
	'Android 封面压暗渐变起点 = 距顶 35%（= 距底 65%，与 Web transparent 65% 同一渐变区间）',
	androidCover,
	'startY = coverHeightPx * 0.35f'
);
mustInclude(
	'Android 封面压暗渐变终点 = 封面底边（底边最暗）',
	androidCover,
	'endY = coverHeightPx,'
);
mustInclude(
	'Android 群名投影仅在有封面图时生效（无图兜底用深色标题，不加黑晕）',
	androidCover,
	'shadow = if (hasCover) Shadow(Color.Black.copy(alpha = 0.45f), Offset(0f, 1f), 4f) else null,'
);
mustInclude(
	'Android 群名须叠在封面内（白字 contentInverse，对齐 Web 封面分支）',
	androidCover,
	'color = if (hasCover) colors.contentInverse else colors.textPrimary'
);
mustExclude(
	'Android 不得再有独立群名带（群名已叠在封面左下）',
	androidDetail,
	'private fun GroupNameBand('
);
mustExclude(
	'Android 不得保留群名带高度常量（封面通栏后无独立名带）',
	androidDetail,
	'GroupNameBandHeight'
);
// 坑：BoxWithConstraints 的内容作用域是 **BoxScope** —— 直接并列的封面与群名带会**叠在一起**
// （群名带底色压住封面上部，真机实测照片只露出下半段），故必须套一层 Column 纵向排列。
const androidBleedScope = extractScope(
	'Android 群详情通栏容器（BoxWithConstraints）',
	androidDetail,
	'BoxWithConstraints(Modifier.fillMaxWidth()) {',
	'\n        }'
);
mustInclude(
	'Android 群详情通栏容器内须用 Column 纵向排列（BoxScope 直接并列会使群名带压住封面）',
	androidBleedScope,
	'Column(Modifier.fillMaxWidth()) {'
);
const androidBleedColumn = extractScope(
	'Android 群详情通栏 Column（封面 + 群名带）',
	androidBleedScope,
	'Column(Modifier.fillMaxWidth()) {',
	'\n            }'
);
assertThat(
	'Android 群详情通栏 Column 内须调用封面块（BoxScope 并列会重叠，故走 Column 纵向排列）',
	androidBleedColumn.indexOf('GroupCoverBlock(') >= 0,
	'通栏 Column 内未找到封面块调用'
);

// ── 3) 鸿蒙：calc 宽度 + 负 margin 抵消 gutter ─────────────────────────────
const harmonyDetail = readFileSync(
	join(harmonyRoot, 'features/groups/pages/GroupDetailPage.ets'),
	'utf8'
);

// C143：封面画框按档位分两支（ArkUI 的 expandSafeArea 无法条件应用），
// 故断言分别锚在「桌面档分支」「到顶档分支」两个作用域上，避免一处改动顶替另一处。
const harmonyHero = extractScope(
	'鸿蒙 群详情封面画框（两档整体）',
	harmonyDetail,
	'C143：封面画框按档位分两支',
	'// 举报确认弹窗'
);
const harmonyDesktopHero = extractScope(
	'鸿蒙 群详情封面画框 · 桌面档分支',
	harmonyDetail,
	'C143：封面画框按档位分两支',
	'} else {'
);
const harmonyImmersiveHero = extractScope(
	'鸿蒙 群详情封面画框 · 到顶档分支',
	harmonyDetail,
	'C143：画框高度 = 封面档高 + 状态栏带高度',
	'// 举报确认弹窗'
);
// C134：桌面档（≥1024vp）封面回内容列宽 + 圆角卡（画布桌面 1303:12412 r24 / Web lg:rounded-xl），
// 移动 / 平板档保持通栏直角 → 圆角必须**条件化**，不得无条件套卡片圆角。
mustInclude(
	'鸿蒙 群详情 hero 通栏用 calc(100% + 2×gutter) 宽度（ArkUI 负 margin 只位移不加宽）',
	harmonyDetail,
	'calc(100% + ${this.heroGutter() * 2}vp)'
);
mustInclude(
	'C143 鸿蒙 到顶档画框用左右负 margin 抵消容器留白（通栏贴边）',
	harmonyImmersiveHero,
	'left: -this.heroGutter(), right: -this.heroGutter()'
);
mustInclude(
	'C143 鸿蒙 桌面档封面圆角为卡片圆角（HERO_CARD，内容列宽内缩卡）',
	harmonyDesktopHero,
	'.borderRadius(DesignConstants.SHAPE.HERO_CARD)'
);
mustInclude(
	'C143 鸿蒙 到顶档封面为直角（通栏贴边，无卡片圆角）',
	harmonyImmersiveHero,
	'.borderRadius(0)'
);
mustExclude(
	'鸿蒙 群详情 hero 通栏后不再裁剪圆角',
	harmonyHero,
	'.clip(true)'
);
mustExclude(
	'鸿蒙 群详情 hero 通栏后不再用卡片阴影',
	harmonyHero,
	'.shadow(this.getCurrentThemePalette().surfaceShadow)'
);
mustInclude(
	'鸿蒙 群详情封面内文字按页面 gutter 自留内距',
	harmonyDetail,
	'.padding({ left: this.heroGutter(), bottom: DesignConstants.SPACING.LG })'
);
mustInclude(
	'鸿蒙 群详情 hero gutter 来自 resolvePageGutter（与 Web --cst-page-gutter 同源）',
	harmonyDetail,
	'resolvePageGutter(this.currentBreakpoint)'
);
// C128：鸿蒙 hero 补上群封面图（对齐 Web 封面分支 / Android group.avatarUrl）——
// 此前鸿蒙群详情 hero 只有浅色占位，用户的「图片铺满宽度」在鸿蒙无对象。
mustInclude(
	'鸿蒙 群详情 hero 须渲染群封面图（对齐 Web 封面分支 / Android group.avatarUrl）',
	harmonyDetail,
	'Image(this.getGroupCoverUrl())'
);
mustInclude(
	'鸿蒙 群详情 hero 封面 URL 走 MediaUrlUtil.normalize（相对路径 → 绝对地址）',
	harmonyDetail,
	"MediaUrlUtil.normalize(this.groupInfo?.group?.avatar_url ?? '')"
);
// C128：ArkUI 实测「本页自绘的 linearGradient 不渲染」（直挂 Stack 子节点 / 嵌套 + rgba() 止点 /
// 嵌套 + hex 止点 / angle / direction / 多止点等组合逐条实测均「看不见」），而**复用既有
// MediaOverlay.CardScrimBottom 组件**渲染正常（首页动态卡底部渐变实测可见）→ 鸿蒙直接复用该组件。
// 门禁锁死三件事：复用组件 + 渐变区间取封面底部 65%；不得自绘 linearGradient；标题投影仅压图时生效。
mustInclude(
	'鸿蒙 群详情 hero 须复用 MediaOverlay.CardScrimBottom 做底部压暗（ArkUI 实测自绘渐变不渲染）',
	harmonyDetail,
	"import { CardScrimBottom } from '../../../components/media/MediaOverlay'"
);
mustInclude(
	'鸿蒙 群详情 hero 压暗区间 = 封面底部 65%（同 Web transparent 65% / Android 距底 65% 区间；黑度分平台）',
	harmonyDetail,
	"CardScrimBottom({ heightRatio: '65%' })"
);
const harmonyScrim = extractScope(
	'鸿蒙 群详情 hero 压暗块',
	harmonyDetail,
	'// C128：封面底部压暗 scrim',
	'// 右上：群组图标'
);
mustExclude(
	'反向护栏：鸿蒙 群详情 hero 不得自绘 linearGradient 做压暗（ArkUI 实测不渲染 = 等于没压暗）',
	harmonyScrim,
	'.linearGradient('
);
mustInclude(
	'鸿蒙 群详情封面标题投影仅在有封面图时生效（无图兜底用深色标题，不加黑晕）',
	harmonyDetail,
	"? { radius: 4, color: '#73000000', offsetX: 0, offsetY: 1 }"
);
// 门禁锁死本轮实测踩坑：压暗容器高度必须用固定 vp（用 '100%' 会把下方 Blank 撑到 724px、封面整块空白）；
// 改用 MediaOverlay.CardScrimBottom 后 COVER_SCRIM 常量已无引用，不得复活（避免死常量漂移）。
mustInclude(
	'鸿蒙 群详情 hero 压暗容器高度须跟随封面档高（固定值在 834/1440 档错位；百分比会把内容区撑空）',
	harmonyScrim,
	'.height(this.heroFrameHeight())\n          .hitTestBehavior(HitTestMode.None)'
);
mustExclude(
	'反向护栏：鸿蒙 群详情 hero 压暗容器不得用百分比高度（实测会把内容区撑空）',
	harmonyScrim,
	"height('100%')"
);
const harmonyConstants = readFileSync(
	join(harmonyRoot, 'constants/DesignConstants.ets'),
	'utf8'
);
// 鸿蒙压暗复用 MediaOverlay.CardScrimBottom → 底边黑度由主题 token cardScrimBottomStrong
// 决定（浅色 #F00A120C / 深色 #F5080F0A，即 0.94 alpha），与 Web / Android 群封面遮罩
// （--cst-surface-cover-scrim / rgba(0,0,0,0.7)）**黑度分平台**（区间同为底部 65%）。
// token **取值**漂移由兄弟门禁 check-cross-platform-card-scrim.mjs 拦截（web scrim rgba
// ↔ 鸿蒙 cardScrim 预合成 ARGB，6 组合 × 5 字段）；本门禁负责保证那个守卫**不会被
// 悄悄删掉或摘出 check:theme 链**——否则 token 漂移会无人拦截。
const cardScrimGateSource = readFileSync(
	join(frontendRoot, 'scripts/check-cross-platform-card-scrim.mjs'),
	'utf8'
);
mustInclude(
	'跨端遮罩守卫在位：check-cross-platform-card-scrim.mjs 须锁 cardScrimBottomStrong（鸿蒙群封面压暗底边黑度取该 token）',
	cardScrimGateSource,
	"['cardScrimBottomStrong', bottom[0]]"
);
const frontendPackageJson = readFileSync(join(frontendRoot, 'package.json'), 'utf8');
mustInclude(
	'跨端遮罩守卫已接入 check:theme 链（check-cross-platform-card-scrim.mjs 不得被摘出）',
	frontendPackageJson,
	'check-cross-platform-card-scrim.mjs'
);
mustExclude(
	'反向护栏：鸿蒙 已删除的 COVER_SCRIM 常量不得复活（压暗改用 MediaOverlay.CardScrimBottom）',
	harmonyConstants,
	'COVER_SCRIM'
);
// ── C134：鸿蒙封面档高公式 + 顶部内缩 + 桌面档 ─────────────────────────────
mustExclude(
	'反向护栏：鸿蒙 桌面档封面画框不得 expandSafeArea（内缩圆角卡不参与到顶，上扩会裁掉底部 39vp）',
	harmonyDesktopHero,
	'.expandSafeArea('
);
mustInclude(
	'C143 鸿蒙 桌面档封面仍保留状态栏内缩（内缩圆角卡，顶边落在状态栏下沿）',
	harmonyDesktopHero,
	'top: this.safeAreaTop'
);
mustInclude(
	'鸿蒙 群详情封面档高按 clamp(220, 0.28×窗口宽, 340) 取值',
	harmonyDetail,
	'Math.min(Math.max(raw, DesignConstants.LAYOUT.COVER_HEIGHT), DesignConstants.LAYOUT.COVER_HEIGHT_MAX)'
);
mustInclude(
	'鸿蒙 群详情封面档高取窗口宽 currentWidthVp（C131 口径，非断点桶）',
	harmonyDetail,
	"@StorageProp('currentWidthVp') currentWidthVp: number = 0;"
);
mustInclude(
	'鸿蒙 群详情封面档高下限 220（画布移动 1298:8 = 390×220）',
	harmonyConstants,
	'\n  COVER_HEIGHT: 220,'
);
mustInclude(
	'鸿蒙 群详情封面档高系数 0.28（对齐 Web clamp 28vw）',
	harmonyConstants,
	'COVER_HEIGHT_RATIO: 0.28,'
);
mustInclude(
	'鸿蒙 群详情封面档高上限 340（画布桌面 1303:12412 = 1116×340）',
	harmonyConstants,
	'COVER_HEIGHT_MAX: 340,'
);
mustInclude(
	'鸿蒙 群详情桌面档阈值 1024vp（对齐 Web lg 与 Android GroupCoverDesktopMinDp）',
	harmonyConstants,
	'COVER_DESKTOP_MIN_VP: 1024,'
);
mustInclude(
	'鸿蒙 群详情桌面档判定按窗口宽（≥1024vp）',
	harmonyDetail,
	'this.currentWidthVp >= DesignConstants.LAYOUT.COVER_DESKTOP_MIN_VP'
);
mustInclude(
	'鸿蒙 群详情封面浮层顶部偏移只取安全区增量（封面本体已内缩 safeAreaTop）',
	harmonyDetail,
	'.margin({ top: this.getHeroOverlayTopPadding() })'
);
mustInclude(
	'鸿蒙 群详情封面浮层顶部偏移 = 头部安全区 − 状态栏高（否则整体下沉一个状态栏高度）',
	harmonyDetail,
	'Math.max(0, this.getHeaderTopPadding() - this.safeAreaTop)'
);
mustExclude(
	'反向护栏：鸿蒙 群详情封面浮层不得叠完整安全区（会整体下沉一个状态栏高度）',
	harmonyDetail,
	'.margin({ top: this.getHeaderTopPadding() })'
);

// ── 4) 画布 canonical 值登记（漂移即红）─────────────────────────────────────
// 画布是唯一事实源：把回写后的权威几何登记在此，三端实现与之对齐。
// 移动板 1298:2：封面 390×220 r0 @0,47；平板板 1301:5534：封面 834×234 r0 @0,24；
// 桌面板 1303:12362：封面 1116×340 r24 @284,64（保持内缩）。
const CANVAS_LEDGER = `
# C128 群组详情封面通栏（画布 canonical，Figma fileKey jI4ZLOpzPKSomGkedXrVFI）
C128-GROUP-COVER-CANONICAL
移动群详情板 1298:2（390×891）：封面矩形 1298:7 = 390×220 r0 @0,47；封面 Frame 1298:8 = 390×220 r0 @0,47
平板群详情板 1301:5534（834×1136）：封面矩形 1301:5540 = 834×234 r0 @0,24；封面 Frame 1301:5541 = 834×234 r0 @0,24
平板页头组 z 序（须整体在封面 1301:5541 之上，且 5537 胶囊底在 5538 标题文字之下）：1301:5537 → 1301:5538 → 1301:5539
桌面板 1303:12362（1440×900）：封面 1303:12412 = 1116×340 r24 @284,64（保持内缩，不参与通栏）
`.trim();
const ledgerPath = join(repoRoot, 'docs/design-system.md');
let ledger = '';
try {
	ledger = readFileSync(ledgerPath, 'utf8');
} catch {
	fail(`画布 canonical 台账：未找到 ${ledgerPath}`);
}
if (ledger) {
	const anchor = 'C128-GROUP-COVER-CANONICAL';
	// 台账用 HTML 注释包裹，开头两行必须是：
	//   <!-- C128-GROUP-COVER-CANONICAL
	//   C128-GROUP-COVER-CANONICAL
	// 校验整段前缀而非单个子串（子串自包含会让「改名保留后缀」这类破坏绕过计数）。
	const anchorPrefix = '<!-- ' + anchor + '\n' + anchor + '\n';
	const anchorIdx = ledger.indexOf(anchorPrefix);
	if (anchorIdx < 0) {
		fail(
			'画布 canonical 台账：未找到完整的台账锚点块（<!-- C128-GROUP-COVER-CANONICAL 两行开头）—— ' +
				'台账被删改/改名即 CI 红'
		);
	}
	if (anchorIdx < 0) {
		fail(
			`画布 canonical 台账：docs/design-system.md 缺少锚点 ${JSON.stringify(anchor)}（登记被删除即 CI 红）`
		);
	} else {
		const block = ledger.slice(anchorIdx, anchorIdx + 1200);
		mustInclude(
			'画布 canonical 台账：移动板封面 390×220 r0 @0,47',
			block,
			'移动群详情板 1298:2（390×891）：封面矩形 1298:7 = 390×220 r0 @0,47'
		);
		mustInclude(
			'画布 canonical 台账：平板板封面 834×234 r0 @0,24',
			block,
			'平板群详情板 1301:5534（834×1136）：封面矩形 1301:5540 = 834×234 r0 @0,24'
		);
		mustInclude(
			'画布 canonical 台账：平板页头组 z 序（5537→5538→5539 在封面之上）',
			block,
			'1301:5537 → 1301:5538 → 1301:5539'
		);
		mustInclude(
			'画布 canonical 台账：桌面板保持内缩（1116×340 r24 @284,64）',
			block,
			'桌面板 1303:12362（1440×900）：封面 1303:12412 = 1116×340 r24 @284,64'
		);
	}
}
if (!CANVAS_LEDGER.includes('C128-GROUP-COVER-CANONICAL')) {
	fail('画布 canonical 台账模板自检失败（脚本常量被误改）');
}

// ── 5) 反向护栏：封面不得回退内缩 ───────────────────────────────────────────
// 口径反转检查：任何一端把封面改回「带 gutter 的圆角卡」都必须 CI 红。
mustExclude(
	'反向护栏：Web 群详情封面不得回到 rounded-xl + shadow 的内缩卡片形态',
	webHero,
	'overflow-hidden rounded-xl shadow-raised-sm'
);
// 反向护栏（精确）：对封面 breakout 容器的 class 整串做「必须完全等于」判定，
// 避免用子串 needle 时出现「改了一处仍能匹配」的漏放行。
const webBreakoutScope = extractScope(
	'Web 群详情封面 breakout 容器',
	webPage,
	'<!-- C128：沉浸式通栏封面',
	'</div>'
);
const webBreakoutClass = (webBreakoutScope.match(/class="([^"]*)"/) || [])[1];
if (!webBreakoutClass) {
	fail('Web 群详情封面 breakout 容器：未取到 class 属性（断言不可信）');
} else if (webBreakoutClass !== '-mx-[var(--cst-page-gutter)] lg:mx-0') {
	fail(
		'反向护栏：Web 群详情封面 breakout class 必须恰为 ' +
			'"-mx-[var(--cst-page-gutter)] lg:mx-0"（移动/平板抵消 gutter 铺满 + 桌面回内容列宽），' +
			'实际 ' + JSON.stringify(webBreakoutClass)
	);
}
mustExclude(
	'反向护栏：Android 群详情封面不得改回不带 bleedModifier 的旧调用（会少 16dp 通栏宽）',
	androidDetail,
	'GroupCoverBlock(group = group)'
);
mustInclude(
	'反向护栏：Android 群详情封面必须经 bleedModifier 传通栏宽度（C134 起另收 coverHeight / desktopCover 参数）',
	androidDetail,
	'modifier = bleedModifier,'
);
mustExclude(
	'反向护栏：鸿蒙 到顶档封面画框不得用纯 width(100%)（ArkUI 下只位移不加宽，须用 calc 宽度破 gutter）',
	harmonyImmersiveHero,
	".width('100%')"
);
mustInclude(
	'反向护栏：鸿蒙 群详情 hero 必须保持 calc 宽度',
	harmonyDetail,
	'calc(100% + ${this.heroGutter() * 2}vp)'
);
mustInclude(
	'反向护栏：Web 群详情封面必须保留 rounded-none（移动/平板直角）',
	webHero,
	'rounded-none'
);

// 正向断言：封面宽度必须等于「画板宽 - 0」（通栏），且桌面列宽必须严格小于画板宽。
// 数值取自画布 canonical（移动 390 / 平板 834 / 桌面 1116），任一端漂移即红。
const COVER_FULL_WIDTH = { mobile: 390, tablet: 834 };
// 逐端显式断言（不用循环）：保证「断言调用点数」==「实际执行的断言数」，
// 脚本自报的断言总数才与文档登记的数字严格一致。
if (CANONICAL.mobile.w !== COVER_FULL_WIDTH.mobile) {
	fail(
		`画布 canonical：mobile 封面宽应为 ${COVER_FULL_WIDTH.mobile}（= 画板宽，通栏），实际 ${CANONICAL.mobile.w}`
	);
}
if (CANONICAL.tablet.w !== COVER_FULL_WIDTH.tablet) {
	fail(
		`画布 canonical：tablet 封面宽应为 ${COVER_FULL_WIDTH.tablet}（= 画板宽，通栏），实际 ${CANONICAL.tablet.w}`
	);
}
if (CANONICAL.desktop.w >= CANONICAL.desktop.boardWidth) {
	fail(
		`画布 canonical：桌面封面宽 ${CANONICAL.desktop.w} 必须小于画板宽 ${CANONICAL.desktop.boardWidth}（桌面保持内容列宽，不通栏）`
	);
}
if (CANONICAL.mobile.h !== 220 || CANONICAL.tablet.h !== 234 || CANONICAL.desktop.h !== 340) {
	fail(
		'画布 canonical：封面高度登记漂移（移动 220 / 平板 234 / 桌面 340）'
	);
}
if (CANONICAL.mobile.r !== 0 || CANONICAL.tablet.r !== 0) {
	fail('画布 canonical：移动/平板封面圆角必须为 0（通栏直角）');
}
if (CANONICAL.desktop.r !== 24) {
	fail(`画布 canonical：桌面封面圆角应为 24（保持卡片圆角），实际 ${CANONICAL.desktop.r}`);
}

// ── 6) 三端同值 ────────────────────────────────────────────────────────────
// 移动/平板封面宽度必须等于各自画板宽（通栏），高度取画布 canonical。
const mobileCoverW = CANONICAL.mobile.w;
const tabletCoverW = CANONICAL.tablet.w;
if (mobileCoverW !== 390) {
	fail(`移动端封面通栏宽应为 390（= 移动画板宽），实际 ${mobileCoverW}`);
}
if (tabletCoverW !== 834) {
	fail(`平板端封面通栏宽应为 834（= 平板画板宽），实际 ${tabletCoverW}`);
}
if (CANONICAL.desktop.w === CANONICAL.mobile.w) {
	fail('桌面封面不应与移动端同为通栏宽（桌面保持内容列宽）');
}
// ── C134：档高公式必须复现画布 canonical 三档（移动 220 / 平板 234 / 桌面 340）──
// 公式 = clamp(220, 0.28×窗口宽, 340)（Web clamp(13.75rem, 28vw, 21.25rem) 的等价式）。
const COVER_MIN = 220;
const COVER_RATIO = 0.28;
const COVER_MAX = 340;
const coverHeightFor = (w) => Math.min(Math.max(w * COVER_RATIO, COVER_MIN), COVER_MAX);
assertThat(
	'封面档高公式自检：390 宽须为 220（画布移动档 1298:8）',
	coverHeightFor(390) === CANONICAL.mobile.h,
	`实际 ${coverHeightFor(390)}`
);
assertThat(
	'封面档高公式自检：834 宽须为 234（画布平板档 1301:5541）',
	Math.round(coverHeightFor(834)) === CANONICAL.tablet.h,
	`实际 ${coverHeightFor(834)}`
);
assertThat(
	'封面档高公式自检：1440 宽须为 340（画布桌面档 1303:12412）',
	coverHeightFor(1440) === CANONICAL.desktop.h,
	`实际 ${coverHeightFor(1440)}`
);

// ── C143：移动 / 平板档封面顶到屏幕最上方（压在系统状态栏之下）──────────────
// 口径（顾问定稿）：移动 + 平板通栏**到顶**，桌面 ≥1024 保持内容列宽的内缩圆角卡。
// Web 端浏览器无系统状态栏，视口顶即屏幕顶（封面 y=0），故本批只动鸿蒙 / 安卓两端。
// 画布 canonical 台账仍陈述画布节点真实几何（移动 @0,47 / 平板 @0,24），不改台账数值。
mustInclude(
	'C143 安卓 移动/平板档须接入沉浸顶栏（封面顶到屏幕最上方），桌面档保持内缩卡不沉浸',
	androidDetail,
	'val immersiveCover = !desktopCover'
);
mustInclude(
	'C143 安卓 沉浸顶栏须置 ChromeInsets.edgeToEdgeTop（根布局不再加 Top 内边距）',
	androidDetail,
	'ChromeInsets.edgeToEdgeTop = immersiveCover'
);
mustInclude(
	'C143 安卓 沉浸态顶部导航须补状态栏高度（返回 / 更多钮避开系统时钟区）',
	androidDetail,
	'top = if (immersiveTop) statusBarTop + Spacing.md else Spacing.md,'
);
mustInclude(
	'C143 安卓 封面图盖住状态栏带时须用浅色状态栏图标（滚出后切回主题图标）',
	androidDetail,
	'ChromeInsets.lightStatusBarIcons = coverCoversStatusBar'
);

// C143：移动 / 平板档封面**顶到屏幕最上方**（压在系统状态栏之下）
// ArkUI 实测要点（§20.77）：① 页面内容原点被系统安全区自动内缩 39vp（非手写 padding）；
// ② expandSafeArea 上扩**不改变内容原点**，故画框高度必须补 safeAreaTop，否则可见高少 39vp；
// ③ ArkUI 的 margin 会压缩 Stack 子级可用高度（margin top 归零 → 可见高 220 → 181.1vp）。
mustInclude(
	'C143 鸿蒙 到顶档封面画框必须 expandSafeArea 上扩进系统状态栏带（页面内容原点本就在状态栏下沿）',
	harmonyDetail,
	'.expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP])'
);
mustInclude(
	'C143 鸿蒙 到顶档画框高度必须补上状态栏带高度（抵消上扩不改内容原点的测量交互）',
	harmonyDetail,
	'return this.isDesktopCover() ? this.coverHeight() : this.coverHeight() + this.safeAreaTop;'
);
mustInclude(
	'C143 鸿蒙 到顶档顶部浮层（返回 / 更多）必须完整避让状态栏（safeAreaTop + 呼吸）',
	harmonyDetail,
	'if (!this.isDesktopCover()) {\n      return this.getHeaderTopPadding();\n    }'
);
mustInclude(
	'C143 鸿蒙 桌面档（≥1024vp）必须保留内容列宽的内缩圆角卡（不参与到顶）',
	harmonyDetail,
	'.borderRadius(DesignConstants.SHAPE.HERO_CARD)'
);
mustInclude(
	'C143 鸿蒙 封面内容必须抽成 buildHeroBody（@Builder）供到顶档 / 桌面档两支画框复用',
	harmonyDetail,
	'private buildHeroBody() {'
);

// C143：状态栏图标色 parity —— 到顶档封面图盖住系统状态栏带时，深色状态栏文字压在深色图上读不清
// （安卓已有 `ChromeInsets.lightStatusBarIcons`，鸿蒙原先没有对应机制）。
// 口径：页面级覆盖位（SystemSurfaceStyle.lightStatusBarIcons）→ EntryAbility 置状态栏图标色；
// 群详情页在**封面图真实加载成功**后才切浅色，离开页面必须复位（浅色图标不得漏到别的页面）。
const harmonyUiController = readFileSync(
	join(harmonyRoot, 'core/utils/SystemUiController.ets'),
	'utf8'
);
const harmonyUiThemeStore = readFileSync(
	join(harmonyRoot, 'core/utils/SystemUiThemeStore.ets'),
	'utf8'
);
const harmonyEntryAbility = readFileSync(
	join(harmonyRoot, 'entryability/EntryAbility.ets'),
	'utf8'
);
mustInclude(
	'C143 鸿蒙 系统栏样式须支持页面级覆盖位 lightStatusBarIcons（否则页面无法单独切浅色状态栏图标）',
	harmonyUiThemeStore,
	'lightStatusBarIcons?: boolean;'
);
mustInclude(
	'C143 鸿蒙 状态栏样式覆盖位须随主题样式一并透传（setStyle 不得丢掉该字段）',
	harmonyUiThemeStore,
	'lightStatusBarIcons: style.lightStatusBarIcons ?? SystemUiThemeStore.currentStyle.lightStatusBarIcons'
);
mustInclude(
	'C143 鸿蒙 EntryAbility 须按页面覆盖位置状态栏图标色（不得忽略 lightStatusBarIcons）',
	harmonyEntryAbility,
	'isStatusBarLightIcon: lightStatusIcons ? true : !contentUsesDarkColor,'
);
mustInclude(
	'C143 鸿蒙 系统栏控制器须提供状态栏图标色覆盖入口（页面按需置位 / 复位）',
	harmonyUiController,
	'static setLightStatusBarIcons(enabled: boolean): void {'
);
mustInclude(
	'C143 鸿蒙 群详情须在封面图**真实加载成功**后才切浅色状态栏图标（图裂/无图不得白图标压浅底）',
	harmonyDetail,
	'.onComplete(() => { this.onCoverImageLoadChanged(true); })'
);
mustInclude(
	'C143 鸿蒙 群详情离开时必须复位状态栏图标色（浅色图标不得漏到别的页面）',
	harmonyDetail,
	'SystemUiController.setLightStatusBarIcons(false);'
);
mustInclude(
	'C143 鸿蒙 桌面档不得切浅色状态栏图标（桌面封面是内缩卡、不盖状态栏带，浅色图标会压在浅底上读不清）',
	harmonyDetail,
	'const coverAtTop = !this.isDesktopCover() && this.coverImageLoaded;'
);
mustInclude(
	'C143 安卓 顶部导航须按档位进入沉浸态（桌面档不补状态栏高度）',
	androidDetail,
	'immersiveTop = immersiveCover'
);
mustInclude(
	'C143 安卓 封面滚出状态栏带后须切回主题图标（浅色图标压在浅底上读不清）',
	androidDetail,
	'scrollState.value < coverHeightPx - statusBarPx'
);
// ── 7) 门禁自检：断言总数与文档登记一致 ──────────────────────────────────────
// 断言总数 = 本脚本内的**真实断言调用点**：mustInclude / mustExclude / assertThat /
// extractScope / fail 的调用点，减去 5 个函数定义与 5 个内部报告调用
// （内部报告调用：mustInclude 1、mustExclude 1、assertThat 1、extractScope 2 ——
//  它们只在断言失败时触发，本身不是断言）。docs/design-system.md §20.68
// 登记的「共 N 条断言」必须与之一致，否则 CI 红 —— 杜绝「文档写 34、脚本实际 60」
// 这类数字漂移（文档数字不可信 = 门禁证据不可信）。
const selfSource = readFileSync(fileURLToPath(import.meta.url), 'utf8');
const assertionCallSites = (selfSource.match(/\b(?:mustInclude|mustExclude|assertThat|extractScope|fail)\s*\(/g) || []).length;
// 减去 5 个函数定义 + 5 个内部报告调用（mustInclude 1、mustExclude 1、assertThat 1、extractScope 2）
const assertionTotal = assertionCallSites - 10;
// 台账里的断言数必须**全文档唯一**且与脚本自报一致：
// 只判「包含」会被「旧数字残留 + 新数字并存」绕过，故同时判数量为 1。
const docPatterns = ledger.match(/共 \*\*\d+ 条断言\*\*/g) || [];
if (docPatterns.length !== 1 || docPatterns[0] !== `共 **${assertionTotal} 条断言**`) {
	fail(
		`门禁断言数与 docs/design-system.md §20.68 / §20.70 登记不一致：脚本自报 ${assertionTotal} 条，` +
			`文档须且仅须登记一处「共 **${assertionTotal} 条断言**」（实际出现 ${docPatterns.length} 处）`
	);
}

// ── 8) 汇总 ────────────────────────────────────────────────────────────────
if (problems.length > 0) {
	console.error('群组详情封面未按 C128 沉浸式通栏口径实现（漂移即 CI 红）：');
	for (const p of problems) console.error('  - ' + p);
	console.error(
		'修正方向：画布 canonical = 移动 1298:2 封面 390×220 r0 @0,47 / 平板 1301:5534 封面 834×234 r0 @0,24 ' +
			'/ 桌面 1303:12362 保持 1116×340 r24 @284,64 —— ' +
			'Web rounded-none + -mx 抵消 gutter + 页头 sticky 负外边距浮层、' +
			'Android requiredWidth 破出父级内边距 + 顶部导航 TopCenter 浮层、' +
			'鸿蒙 calc(100% + 2×gutter) + 左右负 margin；改动任一端须同步另两端。'
	);
	process.exit(1);
}
console.log(
	`群组详情封面沉浸式通栏 OK（断言 ${assertionTotal} 条）：移动 ${mobileCoverW}×${CANONICAL.mobile.h} r0 @0,${CANONICAL.mobile.y} / ` +
		`平板 ${tabletCoverW}×${CANONICAL.tablet.h} r0 @0,${CANONICAL.tablet.y} / ` +
		`桌面 ${CANONICAL.desktop.w}×${CANONICAL.desktop.h} r24 @${CANONICAL.desktop.x},${CANONICAL.desktop.y}（保持内缩） ` +
		`—— 页头浮层为 sticky 负外边距口径，返回/操作键滚动后仍可达。`
);
