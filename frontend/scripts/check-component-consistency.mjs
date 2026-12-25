#!/usr/bin/env node
// UI 一致性检查（2026-10-29）：同类型 UI 必须走同一原语/同一类契约。
// 目标：任何「搜索/单行输入/多行文本/下拉/复选/文件上传」在所有页面视觉与行为一致；
// 新页面若绕过原语（裸 input/textarea/select、手写 .input-surface、覆盖原语几何），
// 本检查在 bun run check（及 CI frontend job）阶段直接失败。
//
// 例外必须登记在 scripts/ui-consistency-allowlist.json（rule + file + reason），
// 不允许用 ignore 注释绕过；allowlist 变更需在 docs/frontend-ui-audit.md 记录理由。
//
// 说明：这是源码级契约检查（jsdom 无法验证跨页视觉一致），规则与 docs/ui-components.md
// 「同类型一致性契约」一一对应。

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');
const ALLOWLIST_PATH = join(ROOT, 'scripts', 'ui-consistency-allowlist.json');

const PRIMITIVES = {
	search: new Set(['src/components/forms/SearchInput.svelte']),
	input: new Set(['src/components/forms/Input.svelte']),
	textarea: new Set(['src/components/forms/Textarea.svelte']),
	select: new Set(['src/components/forms/Select.svelte']),
	checkbox: new Set(['src/components/forms/Checkbox.svelte']),
	imagePicker: new Set(['src/components/forms/ImagePicker.svelte']),
	tabBar: new Set(['src/components/navigation/TabBar.svelte'])
};
const ALL_PRIMITIVES = new Set(Object.values(PRIMITIVES).flatMap((s) => Array.from(s)));

const RULES = {
	'raw-search': '搜索字段必须使用 forms/SearchInput（禁止裸 input/textarea + 搜索语义）',
	'search-override': 'SearchInput 不允许调用方覆盖 padding/圆角/字号/投影（几何由原语唯一决定）',
	'search-aria': 'SearchInput 必须传 ariaLabel（按页面语义命名）',
	'raw-input': '单行输入必须使用 forms/Input（聊天/评论输入条等已登记例外）',
	'raw-textarea': '多行文本必须使用 forms/Textarea（聊天气泡内联编辑已登记例外）',
	'raw-select': '下拉选择必须使用 forms/Select（field/ghost 两种变体）',
	'raw-checkbox': '复选框必须使用 forms/Checkbox',
	'raw-file-input': '文件上传必须走 forms/ImagePicker（头像/封面徽标已登记例外）',
	'input-surface-outside': '.input-surface 只能由输入族原语消费，页面不得手写输入表面',
	'tab-role-outside': 'Tab 必须使用 navigation/TabBar（页面不得自绘 role=tab/tablist）',
	'raw-badge': '徽章/标签必须使用 data-display/Badge（压图角标用 .media-badge，未读数用 UnreadBadge）',
	'button-radius-override': 'Button 不允许调用方覆盖圆角（派 A 固定 rounded-md；派 B 用 FollowButton/chip）',
	'untiered-radius': '圆角只允许登记档位（禁止 rounded-2xl/3xl 等未注册档）',
	'handwritten-cta': '实底 accent 胶囊 CTA 必须用 Button（禁止手写 <button> 拼语言）',
	'raw-avatar-img': '头像必须使用 shared/Avatar（裸 <img rounded-full> 会丢占位/兜底/渐显）',
	'sheet-radius-override': 'Dialog 圆角由组件档位决定（浮层卡片用 floating，禁止调用方覆盖 rounded-*）',
	'page-title-size': '页头标题走默认档 xl(20px，三端统一)；页面级禁止再传 titleSize="2xl"(24px)',
	'empty-state-icon-size': 'EmptyState 自定义图标：非 bare 32px（size-8）/ bare 24px（size-6），与默认 Inbox/鸿蒙 ICON_SIZE_MD=24 对齐',
	'empty-state-icon-tone': 'EmptyState bare 自定义图标必须 text-text-secondary + opacity-50（对齐鸿蒙 textSecondary / OPACITY.MUTED=0.5）',
	'empty-state-spacing': 'EmptyState 非 bare 纵向节奏：砖→标题 12 / 标题→描述 4 / 描述→extra 12 / 底部 action 16；bare 保留 gap-3',
	'load-error-state': 'LoadError 必须独立对齐 ErrorState（64px 危险软底砖 + 32px 警示图标 + 标题/描述/重试），禁止回退 EmptyState bare',
	'list-end-spacing': 'ListEnd 收尾提示：11px text-xs + text-secondary 居中，上下留白 16（py-4），禁止旧 py-6（上下 24）',
	'inline-loading-pagination': '分页行内加载 InlineLoading inline 变体：横向 16 环 + 11 文案 + gap 8 + 上下 16（总高 48）；「加载更多…」「加载更早消息…」调用必须带 inline 且无 py-* 覆盖',
	'inline-loading-page': '页面级加载默认档 InlineLoading：24 环（spinner size-6）+ 11 文案（text-xs）+ gap 12（gap-3）+ py-20（Web 平台呼吸约定）；禁止旧 28 环 size-7 / 12 文案 text-sm',
	'button-size-geometry': 'Button 尺寸档对齐端上 SystemButton：SM 32/12、MD 42/14、LG 48/14（h-8/h-10.5/h-12 + text-sm/text-md），禁止旧 md h-10/lg h-11 与 12 字号',
	'input-field-geometry': 'Input 族内距/字号对齐端上 SystemInput：表单 43 高 14 字号横 12（Input/Select 默认 px-3 py-2.5）、Textarea 内距 12/6（px-3 py-1.5）、SearchInput 胶囊横 14（px-3.5 py-2）；禁止旧 px-4 py-2.5 / px-3.5 py-3',
	'toggle-thumb-geometry': 'Toggle 滑块内距对齐鸿蒙 SystemToggle：50×28 轨道 + 22 滑块 + 边距 3 对称（on 左 25 / off 左 3；compact 48×28 → 23 / 3），禁止旧 on 23 / off 2（0.125rem）',
	'badge-status-geometry': 'Badge 尺寸档/状态药丸（C71 防漂移）：sm 20/10/8、md 24/11/10、status 20/11/10（胶囊 + 11 Medium + leading-none 水平垂直居中）、author 28×16；禁止 status 回退 10 字号 / 横 8',
	'skeleton-list-geometry': '列表骨架 SkeletonList 几何同源（C72）：文本列条间距 8（gap-2）、主条 14·55%、次条 11·35%、条圆角 12（rounded-sm）、前导圆 36/40/44/48（默认 40）；禁止条间距回退 4（gap-1）',
	'unread-badge-geometry': '未读数字徽章 UnreadBadge（C73 防漂移）：h-5 / min-w-5 / px-2 / text-xxs（10）/ font-semibold（600）/ rounded-full / leading-none / tabular-nums，max=99 截断；禁止回退 font-medium / min-w-4 / px-1.5',
	'segmented-tab-geometry': '分段控制器 SegmentedTabs 几何（C74 防漂移）：TabBar segmented 容器 grid h-[34px] grid-flow-col auto-cols-fr gap-1（选项间距 4）+ h 34 胶囊轨道；✓ 图标 size-3.5（14×14）至少 14px；禁止间距回退 gap-0.5 与 ✓ 缩到 size-3',
	'tab-count-badge-geometry': '筛选 tab 计数胶囊（C75 防漂移）：TabBar text 变体计数 span 为 h-4 / min-w-6 / px-2 / text-[10px] / leading-4 / font-normal（10px Regular 400）/ rounded-full / bg-accent-default / text-text-on-accent 居中；禁止回退 px-1.5（横 6）或缺 font-normal',
	'action-icon-badge-anchor': '页头/导航图标按钮未读徽标（C76 防漂移）：ActionIconButton badge>0 时右上角悬挂 UnreadBadge（20 高/min20/横8/10px Semibold 600）并锚定 absolute -right-1 -top-1 z-1（外扩 4）；禁止改用 8px 纯色圆点或改锚点档',
	'online-dot-scale': '在线状态点档位（C77 防漂移）：OnlineDot sizeMap 固定三档 sm 8 / md 10 / lg 12，会话页头用 sm、身份卡用 lg + 内缩 4（bottom-1 right-1）；禁止按头像尺寸自适应（如 avatarSize*0.28）',
	'card-skeleton-geometry': '卡墙骨架与内容同构（C79 防漂移 · C80/C81 同步）：SkeletonFeed namecard 变体为 UserCard 同构（头像 size-12(48) / 昵称 h-3 w-[55%] / 副标题 h-2.5 w-[35%] / 关注胶囊 h-8(32) / 顶栏 h-5 徽章）；「附近的人」须用 variant=namecard，禁止用 portrait 整卡图片位',
	'user-card-geometry': '名片卡 UserCard 几何（C80 防漂移，对齐 Figma 附近的人卡 1299:3188）：1x1 档头像 48（size={48}）/ 昵称 12px Bold（text-sm font-bold）/ 副标题 10px（text-xxs）/ 顶栏徽章 sm 20 高 / 距离 text-xxs 10；禁止回退头像 56、昵称 text-base(16)、副标题 text-xs(11)',
	'follow-pill-height': '关注胶囊 32 高（C81 防漂移，对齐 Figma 人卡 70×32 / 群组卡 48×32 / 关系行 81×32）：Web FollowButton pill 档高度由 Button sm 的 h-8 承担（禁改 pill 的 px-3.5 py-1.5 使高度漂移），骨架胶囊条 h-8 w-14；Android Dimens.followPill=32.dp；鸿蒙 COMPONENT.FOLLOW_PILL_HEIGHT=32',
	'join-pill-height': '加入胶囊 32 高（C83 防漂移，对齐 Figma 群组卡加入钮 48×32）：Web JoinButton 须走 Button size="sm"（h-8 = 32）+ shape="pill"，禁改 h-7/h-9 覆盖；Android Dimens.joinPill=32.dp 且群组卡加入钮用之；鸿蒙加入 pill 高度由 COMPONENT.BUTTON_HEIGHT_SM(32) 承担',
	'moment-chip-height': '瞬间卡角标胶囊状态双轨（C84 防漂移，对齐 Figma 实测 20/21）：压图形态走 .media-badge（固定 20 高、无描边）；文字卡形态走 .chip-outline（固定 21 高 = 3+15+3、带 1px 描边）；禁止 MomentCard 用 py-0.5 自适应高度（会随继承行高漂移）',
	'hub-row-geometry': '附近枢纽「附近的人」行式条（C85 防漂移 · Web 侧为锁稿型：现状已对齐 Figma 移动端行式条 44 头像 / 12·500 昵称 / 11px 副行 / 70×32 关注胶囊）：移动端必须走 NearbyHubSections 的 rows 分支（useRows）且 EntityRow 用非 card 档（头像 44）；禁止把枢纽预览改成 columns=2 双列卡片（头像会变 48）',
	'conversation-row-type': '消息列表会话行字重档位（C86 防漂移 · Web 侧锁稿型：ChatListItem 现状已对齐 Figma 会话行 canonical 昵称 14px / 时间 11px / 末条 12px）：ChatListItem 须保留 size={compact ? 40 : 44}、昵称 text-md、时间 text-xs、末条 text-sm；Android 会话行未读昵称 600（SemiBold）/ 时间 11sp Normal；鸿蒙会话行时间显式 WEIGHT.REGULAR',
	'messages-auth-single': '桌面消息页未登录态只保留一处登录提示（C88 防漂移）：未登录时右侧会话详情列不得渲染（MessagesDesktop 的会话列容器须位于 {#if !data.needsAuth} 守卫内），左列同时放开固定 320 宽独占画布；登录提示只在 ChatListBody 一处（title="登录后查看消息"），MessagesDesktop 不得再出现 NeedsAuthNotice',
	'conversation-avatar-type': '消息列表会话行头像按行类型分轨（C87 防漂移 · canonical = 移动/平板画板：私聊 44 圆 / 群聊 44 圆角方 r12 + 16 群聊徽标）：ChatListItem.svelte 须保留 size={compact ? 40 : 44}、shape={isGroup ? rounded : circle} 与 GroupChatBadge；Android 会话行头像须用 Dimens.avatarConversation（44，不复用 avatarSm 40）且群聊走 AppShapes.iconTile',
	'avatar-ring-track': '头像描边按版式分轨（C90 防漂移，对齐 Figma 枢纽）：行式条 44 头像带 1px accent-border-soft（Web Avatar ring / Android Avatar ring / 鸿蒙 SystemAvatar ring）；名片卡 48 头像无描边（Web EntityRow tone=card 不带 ring、UserCard 1x1/2x1 无 accent 环；鸿蒙 accentBorderSoft 6 模式对齐 Web --cst-accent-border-soft）'
};

function loadAllowlist() {
	try {
		const raw = JSON.parse(readFileSync(ALLOWLIST_PATH, 'utf8'));
		return Array.isArray(raw) ? raw : [];
	} catch {
		return [];
	}
}
const allowlist = loadAllowlist();
const isAllowed = (rule, file) =>
	allowlist.some((e) => e.rule === rule && (e.file === file || (e.glob && file.startsWith(e.glob.replace(/\*$/, '')))));

function walk(dir, out = []) {
	for (const name of readdirSync(dir)) {
		const full = join(dir, name);
		const st = statSync(full);
		if (st.isDirectory()) {
			// 测试文件里的 "input-surface" 是断言字符串而非样式消费，不纳入一致性扫描
			if (name === '__tests__') continue;
			walk(full, out);
		} else if (/\.(svelte|ts)$/.test(name)) out.push(full);
	}
	return out;
}

/** 把内容替换为等长空格（保留换行，行号不变），用于屏蔽注释/脚本块。 */
function mask(text, pattern) {
	return text.replace(pattern, (m) => m.replace(/[^\n]/g, ' '));
}

/** 屏蔽 HTML 注释 + <script> 块（标签规则用；类名规则仍扫描脚本里的字符串常量）。 */
function maskForMarkup(text) {
	let out = mask(text, /<!--[\s\S]*?-->/g);
	out = mask(out, /<script[^>]*>[\s\S]*?<\/script>/g);
	out = mask(out, /<style[^>]*>[\s\S]*?<\/style>/g);
	return out;
}

/** 从 index 开始找到标签结束的 '>'（跳过引号字符串与 {} 表达式内的箭头 '>'）。 */
function readTag(text, start) {
	let quote = null;
	let brace = 0;
	for (let i = start; i < text.length; i++) {
		const ch = text[i];
		if (quote) {
			if (ch === quote) quote = null;
			continue;
		}
		if (ch === '"' || ch === "'" || ch === '\u0060') {
			quote = ch;
			continue;
		}
		if (ch === '{') {
			brace++;
			continue;
		}
		if (ch === '}') {
			if (brace > 0) brace--;
			continue;
		}
		if (ch === '>' && brace === 0) return text.slice(start, i + 1);
	}
	return text.slice(start, Math.min(text.length, start + 400));
}

/** 粗略提取标签的 class 属性 tokens（支持 class="..." / class={...}）。 */
function classTokens(tag) {
	const m = tag.match(/\bclass=(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/);
	if (!m) return [];
	const raw = m[1] ?? m[2] ?? m[3] ?? '';
	return raw.split(/\s+/).filter(Boolean);
}

/** 常见 HTML/SVG 标签：EmptyState icon snippet 内只校验组件图标标签。 */
const HTML_TAGS = new Set([
	'a', 'abbr', 'article', 'aside', 'b', 'blockquote', 'br', 'button', 'canvas', 'circle', 'code',
	'defs', 'div', 'em', 'footer', 'form', 'g', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr',
	'i', 'img', 'input', 'label', 'li', 'line', 'main', 'nav', 'ol', 'p', 'path', 'polygon',
	'polyline', 'pre', 'rect', 'section', 'small', 'span', 'strong', 'svg', 'table', 'tbody', 'td',
	'text', 'th', 'thead', 'tr', 'ul', 'use'
]);

/** 去掉标签里的引号字符串，避免属性值中的词干扰布尔属性判定。 */
function stripQuotedValues(tag) {
	return tag.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/'(?:[^'\\]|\\.)*'/g, "''");
}

/** 标签是否带某布尔/赋值属性（支持 bare / bare={...}，忽略引号内文本与 bare={false}）。 */
function hasProp(tag, name) {
	const stripped = stripQuotedValues(tag);
	if (!new RegExp('\\s' + name + '(?=\\s|=|/?>)').test(stripped)) return false;
	if (new RegExp('\\s' + name + '\\s*=\\s*\\{\\s*false\\s*\\}').test(stripped)) return false;
	return true;
}

/** 取 <EmptyState> 的 icon snippet 内容与在 markup 中的绝对起点。 */
function readIconSnippet(markup, afterOpenTag) {
	if (markup.slice(afterOpenTag - 2, afterOpenTag) === '/>') return null;
	const close = markup.indexOf('</EmptyState>', afterOpenTag);
	if (close === -1) return null;
	const block = markup.slice(afterOpenTag, close);
	const open = /\{#snippet\s+icon\s*\([^)]*\)\s*\}/.exec(block);
	if (!open) return null;
	const bodyStart = open.index + open[0].length;
	const tokenRe = /\{(\/?)snippet\b/g;
	tokenRe.lastIndex = bodyStart;
	let depth = 1;
	let token;
	while ((token = tokenRe.exec(block))) {
		depth += token[1] === '/' ? -1 : 1;
		if (depth === 0) {
			return { body: block.slice(bodyStart, token.index), offset: afterOpenTag + bodyStart };
		}
	}
	return null;
}

function lineOf(text, index) {
	let line = 1;
	for (let i = 0; i < index && i < text.length; i++) if (text[i] === '\n') line++;
	return line;
}

const violations = [];
function report(rule, file, line, detail) {
	violations.push({ rule, file, line, detail });
}

const files = walk(SRC);
for (const abs of files) {
	const file = relative(ROOT, abs).split(sep).join('/');
	const text = readFileSync(abs, 'utf8');
	const markup = file.endsWith('.svelte') ? maskForMarkup(text) : text;

	// ── 搜索语义的裸控件（R1） ──
	if (!PRIMITIVES.search.has(file) && file.endsWith('.svelte') && !isAllowed('raw-search', file)) {
		const re = /<(input|textarea)\b/g;
		let m;
		while ((m = re.exec(markup))) {
			const tag = readTag(markup, m.index);
			if (/placeholder[^>]*(搜索|[Ss]earch)|aria-label[^>]*(搜索|[Ss]earch)/.test(tag)) {
				report('raw-search', file, lineOf(markup, m.index), '搜索语义控件必须用 SearchInput');
			}
		}
	}

	// ── SearchInput 几何覆盖 / 缺 ariaLabel（R2/R3） ──
	if (file.endsWith('.svelte')) {
		const re = /<SearchInput\b/g;
		let m;
		while ((m = re.exec(markup))) {
			const tag = readTag(markup, m.index);
			if (/(^|\s)(px-|py-|pt-|pb-|pl-|pr-|text-(xs|sm|md|lg|xl)|rounded-|shadow-)/.test(tag)) {
				report('search-override', file, lineOf(markup, m.index), tag.replace(/\s+/g, ' ').slice(0, 160));
			}
			if (!/\bariaLabel=/.test(tag)) {
				report('search-aria', file, lineOf(markup, m.index), '缺少 ariaLabel');
			}
		}
	}

	// ── 裸 textarea/select/checkbox/file（R4–R8） ──
	if (file.endsWith('.svelte')) {
		const checkTag = (pattern, primitiveSet, rule, extra) => {
			const re = new RegExp(pattern, 'g');
			let m;
			while ((m = re.exec(markup))) {
				if (primitiveSet.has(file)) continue;
				if (isAllowed(rule, file)) continue;
				const tag = readTag(markup, m.index);
				report(rule, file, lineOf(markup, m.index), extra ? extra + ': ' + tag.replace(/\s+/g, ' ').slice(0, 140) : tag.replace(/\s+/g, ' ').slice(0, 140));
			}
		};
		checkTag('<textarea\\b', PRIMITIVES.textarea, 'raw-textarea');
		checkTag('<select\\b', PRIMITIVES.select, 'raw-select');
		checkTag('<input\\b[^>]*\\btype="checkbox"', PRIMITIVES.checkbox, 'raw-checkbox');
		checkTag('<input\\b[^>]*\\btype="file"', PRIMITIVES.imagePicker, 'raw-file-input');

		// 裸 input（排除 checkbox/file 已由上面规则覆盖；primitive 内部放行）
		const inputAllowed = new Set([...PRIMITIVES.search, ...PRIMITIVES.input, ...PRIMITIVES.checkbox, ...PRIMITIVES.imagePicker]);
		const ire = /<input\b/g;
		let im;
		while ((im = ire.exec(markup))) {
			if (inputAllowed.has(file) || isAllowed('raw-input', file)) continue;
			const tag = readTag(markup, im.index);
			if (/\btype="(checkbox|file)"/.test(tag)) continue;
			report('raw-input', file, lineOf(markup, im.index), tag.replace(/\s+/g, ' ').slice(0, 140));
		}
	}

	// ── .input-surface 只能由输入族原语消费（R9；脚本里的类常量也算消费） ──
	if (!ALL_PRIMITIVES.has(file) && !isAllowed('input-surface-outside', file)) {
		const re = /(^|[^.\w-])input-surface\b/g;
		let m;
		while ((m = re.exec(text))) {
			report('input-surface-outside', file, lineOf(text, m.index), '页面不得手写输入表面类');
		}
	}

	// ── role=tab/tablist 只能由 TabBar 提供（R10） ──
	if (!PRIMITIVES.tabBar.has(file) && file.endsWith('.svelte') && !isAllowed('tab-role-outside', file)) {
		const re = /<[a-zA-Z][^>]*\brole="tab(list)?"/g;
		let m;
		while ((m = re.exec(markup))) report('tab-role-outside', file, lineOf(markup, m.index), '页面自绘 Tab');
	}

	// ── 非输入族同类型规则（R11–R16）：徽章/按钮圆角/未注册圆角/手写 CTA/裸头像/弹层圆角 ──
	if (file.endsWith('.svelte')) {
		const BADGE_PRIMITIVES = new Set([
			'src/components/data-display/Badge.svelte',
			'src/components/shared/UnreadBadge.svelte',
			'src/components/forms/TagPill.svelte',
			...PRIMITIVES.tabBar
		]);

		// R11 徽章：旧 .badge 类或手写「inline-flex + h-5/6 + rounded-full + px-」小胶囊
		if (!BADGE_PRIMITIVES.has(file) && !isAllowed('raw-badge', file)) {
			const re = /<(span|div|p)\b/g;
			let m;
			while ((m = re.exec(markup))) {
				const tag = readTag(markup, m.index);
				const tokens = classTokens(tag);
				if (tokens.includes('badge')) {
					report('raw-badge', file, lineOf(markup, m.index), '旧 .badge 类 → data-display/Badge');
					continue;
				}
				if (tokens.includes('media-badge') || tokens.includes('media-badge--icon')) continue;
				const pill =
					tokens.includes('inline-flex') &&
					tokens.includes('rounded-full') &&
					(tokens.includes('h-5') || tokens.includes('h-6')) &&
					tokens.some((t) => /^px-/.test(t));
				if (pill) {
					report('raw-badge', file, lineOf(markup, m.index), '手写徽章 → data-display/Badge（压图用 .media-badge）');
				}
			}
		}

		// R12 Button 圆角覆盖（派 A 固定 rounded-md）
		if (!isAllowed('button-radius-override', file)) {
			const re = /<Button\b/g;
			let m;
			while ((m = re.exec(markup))) {
				const tag = readTag(markup, m.index);
				const overridden = classTokens(tag).some((t) => /^rounded-(full|sm|lg|xl)$/.test(t));
				if (overridden) report('button-radius-override', file, lineOf(markup, m.index), tag.replace(/\s+/g, ' ').slice(0, 120));
			}
		}

		// R13 未注册圆角档（rounded-2xl/3xl）
		if (!isAllowed('untiered-radius', file)) {
			const re = /rounded-(2xl|3xl)\b/g;
			let m;
			while ((m = re.exec(text))) {
				const start = text.lastIndexOf('\n', m.index) + 1;
				const lineText = text.slice(start, text.indexOf('\n', m.index) === -1 ? text.length : text.indexOf('\n', m.index)).trim();
				if (lineText.startsWith('//') || lineText.startsWith('*') || lineText.startsWith('/*') || lineText.startsWith('<!--')) continue;
				report('untiered-radius', file, lineOf(text, m.index), lineText.slice(0, 120));
			}
		}

	// ── 页头标题档位（三端统一 20）：页面级禁止再传 titleSize="2xl"（24px）──
	// 依据：docs/figma-design-audit.md §9 第 1 步（默认档 xl=20；integrated 内容内页头
	// 另有紧凑档 18 的有意契约，由 PageHeader 内部写死，不在页面级暴露）。
	if (file.endsWith('.svelte') && !isAllowed('page-title-size', file)) {
		const noComment = mask(text, /<!--[\s\S]*?-->/g);
		const re = /titleSize\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/g;
		let m;
		while ((m = re.exec(noComment))) {
			const raw = m[1] ?? m[2] ?? m[3] ?? '';
			if (raw.includes('2xl')) {
				report('page-title-size', file, lineOf(noComment, m.index), 'titleSize 含 2xl(24px)：' + raw.replace(/\s+/g, ' ').slice(0, 100));
			}
		}
	}
	// PageHeader 默认档必须是 xl（20px）——三端统一的页头标题基线
	if (file === 'src/components/layout/page/PageHeader.svelte') {
		const dm = text.match(/titleSize\s*=\s*'([^']*)'/);
		if (!dm || dm[1] !== 'xl') {
			report('page-title-size', file, lineOf(text, Math.max(0, text.indexOf('titleSize'))), 'PageHeader 默认 titleSize 必须是 xl（20px），当前 ' + (dm ? dm[1] : '未找到'));
		}
	}

		// R14 手写实底 accent 胶囊 CTA（应走 Button；派 B chip 请用 FollowButton/TagPill）
		if (!isAllowed('handwritten-cta', file)) {
			const re = /<button\b/g;
			let m;
			while ((m = re.exec(markup))) {
				const tag = readTag(markup, m.index);
				const tokens = classTokens(tag);
				const cta =
					tokens.includes('bg-accent-default') &&
					tokens.includes('rounded-full') &&
					tokens.some((t) => /^px-/.test(t));
	
			if (cta) report('handwritten-cta', file, lineOf(markup, m.index), tag.replace(/\s+/g, ' ').slice(0, 120));
			}
		}

		// R15 裸头像 img（必须在 Avatar 内）
		if (file !== 'src/components/shared/Avatar.svelte' && !isAllowed('raw-avatar-img', file)) {
			const re = /<img\b/g;
			let m;
			while ((m = re.exec(markup))) {
				const tag = readTag(markup, m.index);
				const tokens = classTokens(tag);
				// 品牌 logo（alt 含 HotSpot/Logo）是品牌标记，不是用户头像，排除
				if (/\bHotSpot\b|\bLogo\b/.test(tag)) continue;
				const avatarish =
					tokens.includes('rounded-full') &&
					tokens.some((t) => /^(size-|w-\d|h-\d)/.test(t));
				if (avatarish) report('raw-avatar-img', file, lineOf(markup, m.index), tag.replace(/\s+/g, ' ').slice(0, 120));
			}
		}

		// R16 Dialog 圆角覆盖（浮层卡片用 floating，不手写 rounded-*）
		if (!isAllowed('sheet-radius-override', file)) {
			const re = /<Dialog\.Content\b/g;
			let m;
			while ((m = re.exec(markup))) {
				const tag = readTag(markup, m.index);
				const overridden = classTokens(tag).some((t) => /^rounded-(sm|md|lg|xl|2xl)$/.test(t));
				if (overridden) report('sheet-radius-override', file, lineOf(markup, m.index), tag.replace(/\s+/g, ' ').slice(0, 120));
			}
		}

		// R17 EmptyState 自定义图标尺寸：非 bare 32px（size-8）/ bare 24px（size-6），对齐默认 Inbox 与鸿蒙 ICON_SIZE_MD=24（C61/C62）
		if (!isAllowed('empty-state-icon-size', file)) {
			const re = /<EmptyState\b/g;
			let m;
			while ((m = re.exec(markup))) {
				const tag = readTag(markup, m.index);
				const bare = hasProp(tag, 'bare');
				const snippet = readIconSnippet(markup, m.index + tag.length);
				if (!snippet) continue;
				const sizeClass = bare ? 'size-6' : 'size-8';
				const branch = bare ? 'bare' : '非 bare';
				if (/<svelte:component\b|\{@render\b/.test(snippet.body)) {
					report(
						'empty-state-icon-size',
						file,
						lineOf(markup, snippet.offset),
						branch + ' EmptyState 图标 snippet 不支持动态组件/@render，请直接内联图标组件并传 class="' + sizeClass + '"'
					);
					continue;
				}
				const iconRe = /<([A-Za-z][A-Za-z0-9_.:-]*)\b/g;
				let im;
				while ((im = iconRe.exec(snippet.body))) {
					const name = im[1];
					if (HTML_TAGS.has(name.toLowerCase()) || name.includes(':')) continue;
					const iconTag = readTag(snippet.body, im.index);
					if (/\{\.\.\./.test(iconTag)) {
						report(
							'empty-state-icon-size',
							file,
							lineOf(markup, snippet.offset + im.index),
							branch + ' EmptyState 图标不接受属性展开（{...props}），请显式写 class="' + sizeClass + '" 与 strokeWidth'
						);
						continue;
					}
					const tokens = classTokens(iconTag);
					if (!tokens.includes(sizeClass) || /\ssize\s*=/.test(iconTag)) {
						report(
							'empty-state-icon-size',
							file,
							lineOf(markup, snippet.offset + im.index),
							branch + ' EmptyState 图标必须仅用 class="' + sizeClass + '"（' + (bare ? '24px' : '32px') + '）：' + iconTag.replace(/\s+/g, ' ').slice(0, 120)
						);
					}
				}
			}
		}

		// R24 Button 尺寸档对齐端上 SystemButton：SM 32/12、MD 42/14、LG 48/14（C68）
		if (file === 'src/components/ui/button.svelte' && !isAllowed('button-size-geometry', file)) {
			const requiredInSource = [
				["sm: 'h-8 px-3 text-sm'", 'SM 需 h-8 px-3 text-sm（32 高 / 12 字号）'],
				["md: 'h-10.5 px-4 text-md'", 'MD 需 h-10.5 px-4 text-md（42 高 / 14 字号）'],
				["lg: 'h-12 px-5 text-md'", 'LG 需 h-12 px-5 text-md（48 高 / 14 字号）']
			];
			const forbiddenInSource = [
				["md: 'h-10 px-4 text-sm'", '禁止旧 MD 档 h-10（40）+ text-sm（12），对齐 42 / 14'],
				["lg: 'h-11 px-5 text-sm'", '禁止旧 LG 档 h-11（44）+ text-sm（12），对齐 48 / 14']
			];
			for (const [needle, msg] of requiredInSource) {
				if (!text.includes(needle)) report('button-size-geometry', file, 1, msg);
			}
			for (const [needle, msg] of forbiddenInSource) {
				if (text.includes(needle)) report('button-size-geometry', file, lineOf(text, text.indexOf(needle)), msg);
			}
		}

		// R30 分段控制器 SegmentedTabs：轨道选项间距 4（gap-1）/ ✓ 14×14（size-3.5）/ 轨道 34（C74 防漂移锁）
		if (file === 'src/components/navigation/TabBar.svelte' && !isAllowed('segmented-tab-geometry', file)) {
			const requiredInMarkup = [
				['grid h-[34px] grid-flow-col auto-cols-fr gap-1 rounded-full bg-surface-subtle ring-1 ring-border-default/70', 'segmented 轨道需 h 34 + 选项间距 4（gap-1，对齐 Figma 7 屏 / Android / 鸿蒙）'],
				['absolute right-3 top-1/2 size-3.5 -translate-y-1/2', 'segmented ✓ 图标需 size-3.5（14×14，对齐 Figma 14×14 / Android Dimens.icon2xs / 鸿蒙 ICON_SIZE_2XS）']
			];
			const forbiddenInMarkup = [
				['grid-flow-col auto-cols-fr gap-0.5', '禁止 segmented 选项间距回退 2（gap-0.5），保持 gap-1 4'],
				['top-1/2 size-3 -translate-y-1/2', '禁止 segmented ✓ 缩到 12（size-3），保持 14（size-3.5）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('segmented-tab-geometry', file, 1, msg);
			for (const [needle, msg] of forbiddenInMarkup) if (markup.includes(needle)) report('segmented-tab-geometry', file, lineOf(markup, markup.indexOf(needle)), msg);
		}

		// R31 筛选 tab 计数胶囊（text 变体）：16 高 / min-w 24 / 横 8 / 10px Regular 400 / 行高 16 / 胶囊 / accent 实底（C75 防漂移锁）
		if (file === 'src/components/navigation/TabBar.svelte' && !isAllowed('tab-count-badge-geometry', file)) {
			const requiredInMarkup = [
				['inline-flex h-4 min-w-6 items-center justify-center rounded-full bg-accent-default px-2 text-[10px] leading-4 font-normal text-text-on-accent', '筛选 tab 计数胶囊需 16 高 / min-w 24 / 横 8 / 10px Regular 400 / 行高 16 / 居中（对齐 Figma 6 个 BadgeBg 与端上）']
			];
			const forbiddenInMarkup = [
				['rounded-full bg-accent-default px-1.5 text-[10px] leading-4', '禁止计数胶囊回退横 6（px-1.5）且缺 min-w 24 / font-normal']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('tab-count-badge-geometry', file, 1, msg);
			for (const [needle, msg] of forbiddenInMarkup) if (markup.includes(needle)) report('tab-count-badge-geometry', file, lineOf(markup, markup.indexOf(needle)), msg);
		}

		// R34 卡墙骨架与内容同构：namecard 变体几何 + 页面调用点（C79 防漂移锁）
		if (file === 'src/components/data-display/SkeletonFeed.svelte' && !isAllowed('card-skeleton-geometry', file)) {
			const requiredInMarkup = [
				['size-12 shrink-0 rounded-full', 'namecard 骨架头像块需 48（size-12），与 UserCard 头像 48 同构（C80）'],
				['h-3 w-[55%]', 'namecard 骨架昵称条需 12 高（h-3）· 55% 宽（C80）'],
				['h-2.5 w-[35%]', 'namecard 骨架副标题条需 10 高（h-2.5）· 35% 宽（C80）'],
				['h-8 w-14', 'namecard 骨架关注胶囊需 32 高（h-8），与 UserCard 关注钮（FollowButton pill → Button sm h-8）同构（C81）'],
				['h-5 w-11', 'namecard 骨架顶栏徽章条需 20 高（h-5）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('card-skeleton-geometry', file, 1, msg);
		}
		if (file === 'src/routes/(app)/nearby/people/+page.svelte' && !isAllowed('card-skeleton-geometry', file)) {
			if (!markup.includes('variant="namecard"')) report('card-skeleton-geometry', file, 1, '「附近的人」骨架须用 namecard（与 UserCard 同构）');
			if (markup.includes('variant="portrait"')) report('card-skeleton-geometry', file, lineOf(markup, markup.indexOf('variant="portrait"')), '「附近的人」骨架禁止用 portrait 整卡图片位（与内容不同构，加载完成跳变）');
		}

		// R35 名片卡 UserCard 1x1 几何：头像 48 / 昵称 12 Bold / 副标题 10（C80 防漂移锁）
		if (file === 'src/components/data-display/UserCard.svelte' && !isAllowed('user-card-geometry', file)) {
			const requiredInMarkup = [
				['size={48}', '名片卡 1x1 档头像需 48（对齐 Figma 1299:3196）'],
				['truncate text-sm font-bold text-text-primary group-hover:text-accent-default transition-colors">', '名片卡 1x1 昵称需 12px Bold（对齐 Figma 1299:3200：12 / 700）'],
				['mt-0.5 text-xxs text-text-secondary', '名片卡副标题需 10px（对齐 Figma 1299:3201：10 / 400）']
			];
			const forbiddenInMarkup = [
				['size={56}', '禁止名片卡头像回退 56（保持 48）'],
				['truncate text-base font-bold', '禁止昵称回退 16px（text-base），保持 12px（text-sm）'],
				['mt-0.5 text-xs text-text-secondary', '禁止副标题回退 11px（text-xs），保持 10px（text-xxs）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('user-card-geometry', file, 1, msg);
			for (const [needle, msg] of forbiddenInMarkup) if (markup.includes(needle)) report('user-card-geometry', file, lineOf(markup, markup.indexOf(needle)), msg);
		}

		// R37 加入胶囊 32 高：JoinButton 走 Button sm + shape=pill（C83 防漂移锁）
		if (file === 'src/components/ui/JoinButton.svelte' && !isAllowed('join-pill-height', file)) {
			const requiredInMarkup = [
				['size="sm"', 'JoinButton 须走 Button size="sm"（h-8 = 32 高，对齐 Figma 群组卡加入钮 48×32）'],
				['shape="pill"', 'JoinButton 须为胶囊形（shape="pill"）']
			];
			const forbiddenInMarkup = [
				['h-7', '禁止 JoinButton 把高度压回 28（h-7），保持 32（Button sm h-8）'],
				['h-9', '禁止 JoinButton 把高度抬到 36（h-9），保持 32（Button sm h-8）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('join-pill-height', file, 1, msg);
			for (const [needle, msg] of forbiddenInMarkup) if (markup.includes(needle)) report('join-pill-height', file, lineOf(markup, markup.indexOf(needle)), msg);
		}

		// R38 瞬间卡角标胶囊状态双轨：压图 .media-badge(20) / 文字卡 .chip-outline(21)（C84 防漂移锁）
		if (file === 'src/components/moments/MomentCard.svelte' && !isAllowed('moment-chip-height', file)) {
			const requiredInMarkup = [
				['media-badge', '压图形态须走 .media-badge（固定 20 高）'],
				['chip-outline', '文字卡形态须走 .chip-outline（固定 21 高）']
			];
			const forbiddenInMarkup = [
				['py-0.5', '禁止用 py-0.5 自适应角标高度（随继承行高漂移，须走 .chip-outline 固定高）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('moment-chip-height', file, 1, msg);
			for (const [needle, msg] of forbiddenInMarkup) if (markup.includes(needle)) report('moment-chip-height', file, lineOf(markup, markup.indexOf(needle)), msg);
		}

		// R39 角标胶囊双轨的固定高落在 CSS 类上：.media-badge 20 高 / .chip-outline 21 高
		if (file === 'src/styles/theme/utilities.css' && !isAllowed('moment-chip-height', file)) {
			const css = markup;
			const mediaBadge = /\.media-badge\s*\{([\s\S]*?)\}/.exec(css);
			if (!mediaBadge) report('moment-chip-height', file, 1, '未找到 .media-badge 定义（压图角标 20 高）');
			else if (!/height:\s*20px/.test(mediaBadge[1])) report('moment-chip-height', file, 1, '.media-badge 高度须固定 20px');
			const chipOutline = /\.chip-outline\s*\{([\s\S]*?)\}/.exec(css);
			if (!chipOutline) report('moment-chip-height', file, 1, '未找到 .chip-outline 定义（文字卡角标 21 高）');
			else if (!/height:\s*21px/.test(chipOutline[1])) report('moment-chip-height', file, 1, '.chip-outline 高度须固定 21px');
		}

		// R39 附近枢纽「附近的人」行式条（Web 锁稿型 · C85 防漂移锁）
		if (file === 'src/routes/(app)/nearby/shared/NearbyHubSections.svelte' && !isAllowed('hub-row-geometry', file)) {
			// 注意：.svelte 的 <script> 块会被 maskForMarkup 整块掩码 → 只断言模板区可见的标记。
			const requiredInMarkup = [
				['NearbyUserRows', '移动端枢纽「附近的人」必须走 NearbyUserRows 行式条（头像 44 档）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('hub-row-geometry', file, 1, msg);
		}
		if (file === 'src/components/home/NearbyUserRows.svelte' && !isAllowed('hub-row-geometry', file)) {
			const requiredInMarkup = [
				['text-xs', '行式条副行（#标签 · 距离）须 11px（text-xs，对齐 Figma 11px/400）'],
				['EntityRow', '行式条须走 EntityRow（非 card 档 → 头像 44）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('hub-row-geometry', file, 1, msg);
		}
		if (file === 'src/components/list/EntityRow.svelte' && !isAllowed('hub-row-geometry', file)) {
			const requiredInMarkup = [
				["size={tone === 'card' ? 48 : 44}", 'EntityRow 头像档须保留（card 48 / 非 card 44，行式条走 44）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('hub-row-geometry', file, 1, msg);
		}

		// R40 消息列表会话行字重档位（Web 锁稿型 · C86 防漂移锁）
		if (file === 'src/components/messages/ChatListItem.svelte' && !isAllowed('conversation-row-type', file)) {
			const requiredInMarkup = [
				['size={compact ? 40 : 44}', '会话行头像档须保留（常规 44 / 桌面分栏 compact 40）'],
				['text-md', '会话行昵称须 14px（text-md）'],
				['text-xs', '会话行时间须 11px（text-xs）'],
				['text-sm', '会话行末条须 12px（text-sm）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('conversation-row-type', file, 1, msg);
		}

		// R42 桌面消息页未登录态只保留一处登录提示（C88 防漂移锁）
		if (file === 'src/routes/(app)/messages/desktop/MessagesDesktop.svelte' && !isAllowed('messages-auth-single', file)) {
			const rightCol = 'min-w-0 flex-1 overflow-hidden bg-surface-page/40';
			if (!markup.includes(rightCol)) report('messages-auth-single', file, 1, '未找到会话详情列容器（会话列结构变了）');
			else {
				const rightIdx = markup.indexOf(rightCol);
				const guardIdx = markup.lastIndexOf('{#if !data.needsAuth}', rightIdx);
				// 邻近检查：守卫必须**紧邻**右列（中间不得夹别的内容块）——
				// 只查「存在某个守卫」会被页面里更早的同名守卫（如「最近」小节）蒙混通过。
				if (guardIdx < 0 || markup.slice(guardIdx, rightIdx).trim().length > 200) report('messages-auth-single', file, 1, '会话详情列未被紧邻的 {#if !data.needsAuth} 守卫 —— 未登录时会与列表列形成第二处空态');
			}
			if (markup.includes('NeedsAuthNotice')) report('messages-auth-single', file, 1, 'MessagesDesktop 不得再渲染登录提示（应只在 ChatListBody 一处）');
		}
		if (file === 'src/routes/(app)/messages/shared/ChatListBody.svelte' && !isAllowed('messages-auth-single', file)) {
			if (!markup.includes('title="登录后查看消息"')) report('messages-auth-single', file, 1, '未登录提示标题缺失（唯一一处登录提示的锚点）');
			// 用**独特类串**判定居中容器（'items-center justify-center px-6' 只可能出现在未登录空态容器里），
			// 避免页面上别处的 'items-center justify-center' 把这条蒙混通过。
			if (!markup.includes('items-center justify-center px-6')) report('messages-auth-single', file, 1, '未登录空态须独占画布并居中（缺 flex-1 items-center justify-center 容器）');
		}
		// R43 会话行头像按行类型分轨（Web 锁稿型 · C87 防漂移锁）
		if (file === 'src/components/messages/ChatListItem.svelte' && !isAllowed('conversation-avatar-type', file)) {
			const requiredInMarkup = [
				['size={compact ? 40 : 44}', '会话行头像档须保留（常规 44 / 桌面分栏 compact 40）'],
				["shape={isGroup ? 'rounded' : 'circle'}", '群聊头像须为方形（rounded），私聊为圆形'],
				['GroupChatBadge', '群聊行须渲染群聊徽标']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('conversation-avatar-type', file, 1, msg);
		}

		// R44 头像描边按版式分轨（C90 防漂移锁 · Web 侧）
		if (file === 'src/components/shared/Avatar.svelte' && !isAllowed('avatar-ring-track', file)) {
			if (!text.includes('var(--cst-accent-border-soft)')) report('avatar-ring-track', file, 1, 'Avatar ring 描边须沿用 --cst-accent-border-soft（对齐 Figma accent-border-soft）');
		}
		if (file === 'src/components/list/EntityRow.svelte' && !isAllowed('avatar-ring-track', file)) {
			const requiredInMarkup = [
				["ring={tone !== 'card'}", 'EntityRow 头像描边环只作用于 row 档（44）；card 档（48 名片卡）须无描边（对齐 Figma 1299:3196 / 1303:17615）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('avatar-ring-track', file, 1, msg);
		}
		if (file === 'src/components/data-display/UserCard.svelte' && !isAllowed('avatar-ring-track', file)) {
			if (markup.includes('ring-accent-default/20')) report('avatar-ring-track', file, 1, 'UserCard 1x1 头像须去除 accent 描边环（Figma 48 名片卡无描边）');
			const cardRings = (text.match(/ring-2 ring-accent-default\/30/g) || []).length;
			if (cardRings !== 1) report('avatar-ring-track', file, 1, 'UserCard 2x1 头像须去除 accent 描边环（仅 2x2 无 Figma 对应画板的变体保留 1 处）');
		}

		// R36 关注胶囊 32 高：FollowButton pill 契约 + 骨架胶囊条（C81 防漂移锁）
		if (file === 'src/components/ui/FollowButton.svelte' && !isAllowed('follow-pill-height', file)) {
			const requiredInMarkup = [
				["size === 'pill' ? 'px-3.5 py-1.5 text-xs'", 'FollowButton pill 档须保留 px-3.5 py-1.5 text-xs（高度由 Button sm 的 h-8 = 32 承担）'],
				["size === 'block' ? 'lg' : 'sm'", 'FollowButton 非 block 档须走 Button sm（h-8 = 32 高，关注胶囊 32 的来源）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('follow-pill-height', file, 1, msg);
		}

		// R33 在线状态点档位：固定三档 8/10/12，禁自适应（C77 防漂移锁）
		if (file === 'src/components/data-display/OnlineDot.svelte' && !isAllowed('online-dot-scale', file)) {
			const requiredInSource = [
				['const sizeMap = { sm: 8, md: 10, lg: 12 } as const;', '在线点档位必须固定三档 sm 8 / md 10 / lg 12（对齐端上 ONLINE_DOT_SM/MD/LG）']
			];
			const forbiddenInSource = [
				['* 0.28', '禁止按头像尺寸自适应在线点（引入未登记的第四档，对齐端上固定档）']
			];
			for (const [needle, msg] of requiredInSource) if (!text.includes(needle)) report('online-dot-scale', file, 1, msg);
			for (const [needle, msg] of forbiddenInSource) if (text.includes(needle)) report('online-dot-scale', file, lineOf(text, text.indexOf(needle)), msg);
		}

		// R32 页头/导航图标按钮未读徽标：UnreadBadge + 右上角外扩 4（absolute -right-1 -top-1 z-1）（C76 防漂移锁）
		if (file === 'src/components/navigation/ActionIconButton.svelte' && !isAllowed('action-icon-badge-anchor', file)) {
			const requiredInMarkup = [
				['absolute -right-1 -top-1 z-1', '未读徽标锚点需右上角外扩 4（absolute -right-1 -top-1 z-1，对齐 Figma 页头铃铛徽标）'],
				['<UnreadBadge count={badge} />', '未读徽标必须复用 shared/UnreadBadge（20 高/min 20/横 8/10px Semibold 600）']
			];
			const forbiddenInMarkup = [
				['absolute -right-0.5 -top-0.5', '禁止锚点回退外扩 2（-right-0.5 -top-0.5），保持外扩 4'],
				['size-2 rounded-full bg-danger', '禁止未读徽标改用 8px 纯色圆点（UnreadBadge 数字徽章才是规范）']
			];
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('action-icon-badge-anchor', file, 1, msg);
			for (const [needle, msg] of forbiddenInMarkup) if (markup.includes(needle)) report('action-icon-badge-anchor', file, lineOf(markup, markup.indexOf(needle)), msg);
		}

		// R29 未读数字徽章 UnreadBadge：20 高 / min 20 / 横 8 / 10px Semibold 600 / 胶囊 / leading-none / tabular-nums（C73 防漂移锁）
		if (file === 'src/components/shared/UnreadBadge.svelte' && !isAllowed('unread-badge-geometry', file)) {
			const requiredInSource = [
				['max = 99', '计数 99+ 截断（max 默认 99）'],
				['count > max ?', '超过 max 显示 max+'],
				['String(count)', '未超限显示原数字'],
				["'h-5 min-w-5 items-center justify-center rounded-full px-2 text-xxs font-semibold leading-none tabular-nums'", '未读徽章 default 档整串需 20 高 / min-w 20 / 横 8 / 10px Semibold 600 / 胶囊 / 居中 / leading-none / tabular-nums（C73 canonical 逐字不改，ActionIconButton 契约测试按连续子串断言）'],
				["'h-4 min-w-4 max-w-6 items-center justify-center rounded-full px-1 text-xxs font-semibold leading-none tabular-nums'", '未读徽章 dock 档整串需 16 高 / min-w 16 / 限宽 24 / 横 4 / 10px Semibold 600（C124）']
			];
			const requiredInMarkup = [
				['inline-flex {sizeClass} {tone}', '未读徽章需 inline-flex + 尺寸档整串 + 色调类（C73 canonical / C124 dock 档，对齐端上 UnreadBadge）'],
			];
			const forbiddenInMarkup = [
				['font-medium', '禁止回退 500 字重（font-medium），对齐 Semibold 600'],
				['min-w-4', '禁止回退 min-w 16，保持 min-w 20'],
				['px-1.5', '禁止回退横 6（px-1.5），对齐 px-2 横 8']
			];
			for (const [needle, msg] of requiredInSource) if (!text.includes(needle)) report('unread-badge-geometry', file, 1, msg);
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('unread-badge-geometry', file, 1, msg);
			for (const [needle, msg] of forbiddenInMarkup) if (markup.includes(needle)) report('unread-badge-geometry', file, lineOf(markup, markup.indexOf(needle)), msg);
		}

		// R28 列表骨架 SkeletonList 几何同源：条间距 8（gap-2）/ 主条 14·55% / 次条 11·35% / 圆角 12 / 前导 36/40/44/48（C72 防漂移锁）
		if (file === 'src/components/data-display/SkeletonList.svelte' && !isAllowed('skeleton-list-geometry', file)) {
			const requiredInSource = [
				['leading?: 36 | 40 | 44 | 48', '前导圆档位需 36/40/44/48（对齐端上 AVATAR_SIZE 档）'],
				['leading = 40', '默认前导圆 40（对齐鸿蒙 AVATAR_SIZE.SMALL）']
			];
			const requiredInMarkup = [
				['flex min-w-0 flex-1 flex-col gap-2', '文本列条间距需 8（gap-2，对齐鸿蒙 ListSkeleton 条间距 8）'],
				['style="height: 0.875rem; width: 55%;"', '主条需高 14（0.875rem）/ 宽 55%'],
				['style="height: 0.6875rem; width: 35%;"', '次条需高 11（0.6875rem）/ 宽 35%（对齐文档 14·55% + 11·35%）'],
				['rounded-sm', '条圆角 12（rounded-sm = RADIUS.SM）']
			];
			const forbiddenInMarkup = [
				['gap-1', '禁止文本列条间距回退 4（gap-1），对齐 8']
			];
			for (const [needle, msg] of requiredInSource) if (!text.includes(needle)) report('skeleton-list-geometry', file, 1, msg);
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('skeleton-list-geometry', file, 1, msg);
			for (const [needle, msg] of forbiddenInMarkup) if (markup.includes(needle)) report('skeleton-list-geometry', file, lineOf(markup, markup.indexOf(needle)), msg);
		}

		// R27 Badge 尺寸档/状态药丸：sm 20/10/8、md 24/11/10、status 20/11/10（胶囊 + 11 Medium）、author 28×16（C71 防漂移锁）
		if (file === 'src/components/data-display/Badge.svelte' && !isAllowed('badge-status-geometry', file)) {
			const requiredInSource = [
				["status: 'h-5 px-2.5 text-xs'", 'status 状态药丸需 h-5 px-2.5 text-xs（20 高 / 横 10 / 11 字号，对齐 Figma 39 状态药丸与鸿蒙 MyReportsPage）'],
				["sm: 'h-5 px-2 text-xxs'", 'sm 紧凑标签需保留 h-5 px-2 text-xxs（20 高 / 横 8 / 10 字号）'],
				["md: 'h-6 px-2.5 text-xs'", 'md 标准徽章需保留 h-6 px-2.5 text-xs（24 高 / 横 10 / 11 字号）'],
				["author: 'h-4 px-1 rounded-[4px] text-xxs'", 'author 微徽章需保留 28×16（h-4 px-1 r4 10px）']
			];
			const requiredInMarkup = [
				['whitespace-nowrap rounded-full font-medium', '徽章根需保留胶囊 + Medium 字重（rounded-full font-medium）'],
				['leading-none', '徽章行高需 leading-none（单行居中）']
			];
			const forbiddenInSource = [
				["status: 'h-5 px-2 text-xxs'", '禁止 status 状态药丸回退 sm 档（10 字号 / 横 8），对齐 11 字号 / 横 10']
			];
			for (const [needle, msg] of requiredInSource) if (!text.includes(needle)) report('badge-status-geometry', file, 1, msg);
			for (const [needle, msg] of requiredInMarkup) if (!markup.includes(needle)) report('badge-status-geometry', file, 1, msg);
			for (const [needle, msg] of forbiddenInSource) if (text.includes(needle)) report('badge-status-geometry', file, lineOf(text, text.indexOf(needle)), msg);
		}

		// R26 Toggle 滑块内距对齐鸿蒙 SystemToggle：轨道 50×28（compact 48×28）+ 滑块 22 + 边距 3 对称（C70）
		if (file === 'src/components/forms/Toggle.svelte' && !isAllowed('toggle-thumb-geometry', file)) {
			if (!text.includes('const thumbOffset = $derived(compact ? 23 : 25);')) {
				report('toggle-thumb-geometry', file, 1, '滑块 on 态左距需 width - 22 - 3（normal 50→25 / compact 48→23，右侧留 3 对称）');
			}
			if (!text.includes('left:{on ? thumbOffset / 16 : 0.1875}rem')) {
				report('toggle-thumb-geometry', file, 1, 'off 态左距需 3px（0.1875rem，与上下 3px 对称）');
			}
			if (text.includes('0.125}rem')) {
				report('toggle-thumb-geometry', file, lineOf(text, text.indexOf('0.125}rem')), '禁止旧 off 左距 0.125rem（2px），对齐 3px');
			}
			if (text.includes('compact ? 22 : 23')) {
				report('toggle-thumb-geometry', file, lineOf(text, text.indexOf('compact ? 22 : 23')), '禁止旧紧凑档 22 / 标准档 23（on 右距 5/4 不对称）');
			}
		}

		// R25 Input 族内距/字号对齐端上 SystemInput：表单横 12（Input/Select 默认 px-3 py-2.5）、Textarea 内距 12/6（px-3 py-1.5）、SearchInput 胶囊横 14（px-3.5 py-2）（C69）
		if (!isAllowed('input-field-geometry', file)) {
			if (file === 'src/components/forms/Input.svelte' || file === 'src/components/forms/Select.svelte') {
				if (!text.includes(": 'px-3 py-2.5'")) {
					report('input-field-geometry', file, 1, '表单字段（43 高）横向内距需 12（shellPadding 默认 px-3 py-2.5，对齐 Android/鸿蒙 SystemInput / Figma Input 左内距 12）');
				}
				if (text.includes("'px-4 py-2.5'")) {
					report('input-field-geometry', file, lineOf(text, text.indexOf("'px-4 py-2.5'")), '禁止旧 px-4 py-2.5（横 16），对齐横 12');
				}
			}
			if (file === 'src/components/forms/Textarea.svelte') {
				if (!markup.includes('rounded-md input-surface px-3 py-1.5')) {
					report('input-field-geometry', file, 1, 'Textarea 壳需 px-3 py-1.5（横 12 纵 6，对齐 Android/鸿蒙 SystemTextArea）');
				}
				if (markup.includes('px-3.5 py-3')) {
					report('input-field-geometry', file, lineOf(markup, markup.indexOf('px-3.5 py-3')), '禁止旧 px-3.5 py-3（横 14 纵 12），对齐横 12 纵 6');
				}
			}
			if (file === 'src/components/forms/SearchInput.svelte') {
				if (!markup.includes('rounded-full input-surface px-3.5 py-2')) {
					report('input-field-geometry', file, 1, 'SearchInput 胶囊壳需保留 px-3.5 py-2（横 14，对齐 Android Spacing.md3 / 鸿蒙 SPACING.MD3）');
				}
			}
		}

		// R22 分页行内加载 InlineLoading inline 变体：横向 16 环 + 11 文案 + gap 8 + 上下 16（总高 48），对齐 Android InlineLoading / 鸿蒙 LoadingMoreIndicator（C66）
		if (!isAllowed('inline-loading-pagination', file)) {
			if (file === 'src/components/data-display/InlineLoading.svelte') {
				const requiredInSource = [
					['inline = false', '需保留 inline 布尔 prop（默认 false，向后兼容页面级/弹层用法）'],
					['inline?: boolean', '需声明 inline?: boolean 类型']
				];
				const requiredInMarkup = [
					['flex items-center justify-center', '根需 flex 居中横向/纵向共用壳'],
					['flex-row gap-2 py-4', 'inline 需横向 gap 8 + 上下留白 16（flex-row gap-2 py-4）'],
					['flex-col gap-2 py-6', 'compact 弹层档需保留 flex-col gap-2 py-6'],
					['flex-col gap-3 py-20', '页面级默认档需保留 flex-col gap-3 py-20'],
					['spinner size-4', 'inline 需 16px 旋转环（spinner size-4）'],
					['spinner size-5', 'compact 需保留 20px 旋转环（spinner size-5）'],
					['role="status"', '需保留 role=status 播报语义'],
					['aria-label={label}', '需保留 aria-label={label}']
				];
				for (const [needle, msg] of requiredInSource) {
					if (!text.includes(needle)) report('inline-loading-pagination', file, 1, msg);
				}
				for (const [needle, msg] of requiredInMarkup) {
					if (!markup.includes(needle)) report('inline-loading-pagination', file, 1, msg);
				}
			} else if (file.endsWith('.svelte')) {
				const re = /<InlineLoading\b/g;
				let m;
				while ((m = re.exec(markup))) {
					const tag = readTag(markup, m.index);
					if (!/加载更多…|加载更早消息…/.test(tag)) continue;
					const line = lineOf(markup, m.index);
					if (!hasProp(tag, 'inline')) {
						report('inline-loading-pagination', file, line, '分页加载（加载更多…/加载更早消息…）必须传 inline（对齐 Android/鸿蒙 16 环 + 11 文 + 上下 16）');
					}
					if (/\bpy-[0-9]/.test(tag)) {
						report('inline-loading-pagination', file, line, '分页 InlineLoading 不得用 py-* 覆盖上下 16 留白');
					}
				}
			}
		}

		// R23 页面级加载默认档 InlineLoading：24 环（size-6）+ 11 文案（text-xs）+ gap 12（gap-3）+ py-20（Web 平台约定），禁止旧 28 环 / 12 文案（C67）
		if (file === 'src/components/data-display/InlineLoading.svelte' && !isAllowed('inline-loading-page', file)) {
			const requiredInMarkup = [
				['flex-col gap-3 py-20', '默认档需保留 flex-col gap-3 py-20（Web 页面级呼吸约定）'],
				['spinner size-6', '默认档需 24px 旋转环（spinner size-6，对齐 Android LoadingState / 鸿蒙 SystemLoadingView）'],
				['text-text-secondary text-xs', '所有档位文案统一 11px text-xs text-text-secondary']
			];
			for (const [needle, msg] of requiredInMarkup) {
				if (!markup.includes(needle)) report('inline-loading-page', file, 1, msg);
			}
			if (/\bspinner size-7\b/.test(markup)) {
				report('inline-loading-page', file, lineOf(markup, markup.indexOf('spinner size-7')), '禁止保留旧 28px 旋转环（spinner size-7），对齐 24px');
			}
			if (/\btext-sm\b/.test(markup)) {
				report('inline-loading-page', file, lineOf(markup, markup.indexOf('text-sm')), '禁止保留旧 12px 文案（text-sm），统一 11px text-xs');
			}
		}

		// R21 ListEnd 收尾提示：11px/15 行高 text-xs + text-secondary 水平居中，上下留白 16（py-4），禁止旧 py-6（上下 24）留白（C65）
		if (file === 'src/components/data-display/ListEnd.svelte' && !isAllowed('list-end-spacing', file)) {
			const requiredInSource = [['没有更多了', '需默认文案「没有更多了」']];
			const requiredInMarkup = [
				['py-4', '需上下留白 16（py-4，对齐 Android/鸿蒙 ListEnd 上下 16）'],
				['text-center', '需水平居中（text-center）'],
				['text-xs', '需 11px 辅助字号（text-xs）'],
				['text-text-secondary', '需次要文字色 text-text-secondary']
			];
			for (const [needle, msg] of requiredInSource) {
				if (!text.includes(needle)) report('list-end-spacing', file, 1, msg);
			}
			for (const [needle, msg] of requiredInMarkup) {
				if (!markup.includes(needle)) report('list-end-spacing', file, 1, msg);
			}
			if (/\bpy-6\b/.test(markup)) {
				report('list-end-spacing', file, lineOf(markup, Math.max(0, markup.indexOf('py-6'))), '禁止保留旧 py-6（上下 24）留白，对齐 Android/鸿蒙 上下 16');
			}
		}

		// R20 LoadError 独立对齐 ErrorState：64px r20 危险软底砖 bg-danger-bg + 32px TriangleAlert text-text-status-danger-on-soft（淡底 on-soft 档）+ 标题/描述/重试，禁止回退 EmptyState bare（C64）
		if (file === 'src/components/data-display/LoadError.svelte' && !isAllowed('load-error-state', file)) {
			const requiredInSource = [
				["import { TriangleAlert } from '@lucide/svelte'", '需引入 TriangleAlert 警示图标'],
				['onRetry', '需保留 onRetry 回调']
			];
			const requiredInMarkup = [
				['size-16', '需 64px 危险软底砖（size-16）'],
				['rounded-lg', '需 20px 圆角（rounded-lg）'],
				['bg-danger-bg', '需危险色软底 token bg-danger-bg'],
				['text-text-status-danger-on-soft', '需危险色图标 on-soft 档 text-text-status-danger-on-soft（淡底对比度门禁）'],
				['size-8', '需 32px 警示图标（size-8）'],
				['mt-3 text-sm font-medium text-text-primary', '标题需 mt-3（砖→标题 12）'],
				['mt-1 max-w-xs text-center text-sm leading-relaxed text-text-secondary', '描述需 mt-1（标题→描述 4）'],
				['mt-4 hit-slop', '重试按钮需 mt-4 hit-slop（动作 16）'],
				['加载失败', '需固定标题「加载失败」'],
				['重试', '需重试按钮文案']
			];
			for (const [needle, msg] of requiredInSource) {
				if (!text.includes(needle)) report('load-error-state', file, 1, msg);
			}
			for (const [needle, msg] of requiredInMarkup) {
				// 标记层检查（屏蔽注释/script）：注释里提到类名不能替代实现，回退旧类必须命中
				if (!markup.includes(needle)) report('load-error-state', file, 1, msg);
			}
			if (/\bEmptyState\b/.test(markup)) {
				report('load-error-state', file, lineOf(markup, Math.max(0, markup.indexOf('EmptyState'))), 'LoadError 不得回退 EmptyState bare（失败态独立 ErrorState 形态）');
			}
		}

		// R19 EmptyState 非 bare 纵向节奏：砖→标题 12 / 标题→描述 4 / 描述→extra 12 / 底部 action 16；bare 保留 gap-3（C63）
		if (file === 'src/components/data-display/EmptyState.svelte' && !isAllowed('empty-state-spacing', file)) {
			if (text.includes('class="flex w-full flex-col items-center gap-3"')) {
				report('empty-state-spacing', file, lineOf(text, text.indexOf('class="flex w-full flex-col items-center gap-3"')), '内层容器仍统一 gap-3，非 bare 纵向节奏会被叠加');
			}
			const required = [
				["bare && 'gap-3'", '内层容器仅 bare 保留 gap-3（非 bare 用显式节奏）'],
				['mt-3 text-md font-semibold text-text-primary', '非 bare 标题需 mt-3（砖→标题 12px）'],
				['mt-1 max-w-xs text-center text-sm leading-relaxed text-text-secondary', '非 bare 描述需 mt-1（标题→描述 4px）'],
				['mt-3 flex w-full flex-col items-center gap-3 empty:hidden', '非 bare extra 槽需 mt-3（描述→extra 12px）'],
				['mt-4 flex w-full flex-col items-center gap-3 empty:hidden', '非 bare action 槽需 mt-4（底部 action 16px）']
			];
			for (const [needle, msg] of required) {
				if (!text.includes(needle)) report('empty-state-spacing', file, 1, msg);
			}
		}

		// R18 bare EmptyState 图标色调/透明度：text-text-secondary + opacity-50，对齐鸿蒙 textSecondary / OPACITY.MUTED=0.5（C62）
		if (!isAllowed('empty-state-icon-tone', file)) {
			const re = /<EmptyState\b/g;
			let m;
			while ((m = re.exec(markup))) {
				const tag = readTag(markup, m.index);
				if (!hasProp(tag, 'bare')) continue;
				const snippet = readIconSnippet(markup, m.index + tag.length);
				if (!snippet) continue;
				if (/<svelte:component\b|\{@render\b/.test(snippet.body)) {
					report(
						'empty-state-icon-tone',
						file,
						lineOf(markup, snippet.offset),
						'bare EmptyState 图标 snippet 不支持动态组件/@render，请直接内联图标组件并传 class="size-6 text-text-secondary opacity-50"'
					);
					continue;
				}
				const iconRe = /<([A-Za-z][A-Za-z0-9_.:-]*)\b/g;
				let im;
				while ((im = iconRe.exec(snippet.body))) {
					const name = im[1];
					if (HTML_TAGS.has(name.toLowerCase()) || name.includes(':')) continue;
					const iconTag = readTag(snippet.body, im.index);
					const tokens = classTokens(iconTag);
					const colorTokens = tokens.filter((t) => /^text-(text-|status-|accent-|content-)/.test(t));
					const opacityTokens = tokens.filter((t) => t.startsWith('opacity-'));
					const okTone =
						colorTokens.length === 1 &&
						colorTokens[0] === 'text-text-secondary' &&
						opacityTokens.length === 1 &&
						opacityTokens[0] === 'opacity-50';
					if (!okTone) {
						report(
							'empty-state-icon-tone',
							file,
							lineOf(markup, snippet.offset + im.index),
							'bare EmptyState 图标 class 必须且仅含 text-text-secondary + opacity-50（不可混叠其他颜色/透明度类）：' + iconTag.replace(/\s+/g, ' ').slice(0, 120)
						);
					}
				}
			}
		}
	}
}

if (violations.length === 0) {
	console.log('UI 一致性 OK：输入族 + 徽章/按钮圆角/头像/弹层/页头标题档位等 ' + Object.keys(RULES).length + ' 条同类型原语约束全部满足（扫描 ' + files.length + ' 文件）。');
	process.exit(0);
}

const byRule = new Map();
for (const v of violations) {
	if (!byRule.has(v.rule)) byRule.set(v.rule, []);
	byRule.get(v.rule).push(v);
}
console.error('UI 一致性检查失败：同类型组件必须走同一原语（详见 docs/ui-components.md「同类型一致性契约」）。');
for (const [rule, items] of byRule) {
	console.error('');
	console.error('[' + rule + '] ' + RULES[rule] + ' —— ' + items.length + ' 处');
	for (const v of items.slice(0, 40)) console.error('  ' + v.file + ':' + v.line + '  ' + v.detail);
	if (items.length > 40) console.error('  ... 其余 ' + (items.length - 40) + ' 处省略');
}
console.error('');
console.error('修复：迁移到对应 forms 原语；合理例外登记 scripts/ui-consistency-allowlist.json（rule+file+reason）。');
process.exit(1);
