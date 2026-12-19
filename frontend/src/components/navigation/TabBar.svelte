<script lang="ts">
	import type { Component } from 'svelte';
	import { Check } from '@lucide/svelte';
	import { cn } from '@/lib/utils';
	import { scrollFade } from '@/lib/scroll-fade';

	// TabBar — 胶囊分类/分段 Tab 栏（对齐鸿蒙 TabsPillGroup 分段式视觉，全站统一）。
// 选中态语言：pills 筛选胶囊用 accent-soft 淡底 + accent 字（弱高亮，亮 accent 实底
// 收给主按钮，避免筛选态与主操作抢焦点——Gemini UI 审查 r07/r11-r19 多轮共识）；
// segmented 分段控制器保持 accent 实底浮起胶囊（系统级分段，区别于内容筛选）。
	// 支持两种形态（对齐鸿蒙 TabsPillGroup）：
	// - variant="pills"（默认，流式胶囊导航）：透明容器，横向滚动，选项带 gap-1.5 安全呼吸间距，杜绝贴边粘连。
	// - variant="segmented"（系统级分段控制器）：surface-subtle 浅色底轨容器 + ring-1 ring-border-default，
	//   轨道高 34（h-[34px]，三端统一：Android Dimens.tabBar / 鸿蒙 SEGMENTED_TRACK_HEIGHT 同值），
	//   **不留内距**——选项填满轨道内高，按钮与外框只隔一层发丝描边；
	//   选项等宽网格（grid grid-flow-col auto-cols-fr gap-1），激活项 accent 实底。
	// - variant="underline"（页级信息流切换，2026-10-20 新增）：**全宽、无轨道、无图标**，
	//   选项等分列，激活项 = 主文字色 + 底部 2px accent 滑动下划线（transition 位移，不重排）。
	//   用于首页「关注/发现」这类"页级两态切换"：浮动胶囊在窄屏上视觉过重、且与页头留白打架。
	// 底部边界线由上下文提供（PageHeader below 场景由 header 底线承担，
	// 正文场景由调用方外层 border-b 承担），避免与 header 形成双线。
	// 用 data-tab-bar 标记，全局 button:hover 规则据此排除（导航 Tab 不应触发实色按压填充），
	// 改用极轻背景 + 胶囊圆角的 subtle hover（见 utilities.css 的 .tab-item 规则）。

	export type TabItem = { id: string; label: string; count?: number; icon?: Component;
		/** 主题/色板选择器用：标签前的色点（值来自 THEME_OPTIONS.swatch）。 */
		swatch?: string };

	let {
		items,
		value,
		onChange,
		variant = 'pills',
		activeTone = 'soft',
		size = 'sm',
		disabled = false,
		class: className = ''
	}: {
		items: TabItem[];
		value: string;
		onChange: (id: string) => void;
		variant?: 'pills' | 'segmented' | 'underline' | 'text';
		/** pills 选中底色：soft（默认 accent-soft）/ solid（accent 实底 + 反色字，用于附近筛选）。 */
		activeTone?: 'soft' | 'solid';
		size?: 'sm' | 'md';
		/** 整体禁用（如「可见性探测中」：选择器可读但不可改）。 */
		disabled?: boolean;
		class?: string;
	} = $props();

	const activePillCls = $derived(
		activeTone === 'solid'
			? 'font-semibold bg-accent-default text-text-on-accent'
			: 'font-semibold bg-accent-soft text-text-accent-on-soft'
	);

	// 横向滚动渐隐提示（全站复审 C1）：机制与判定收敛在 lib/scroll-fade.ts，
	// 表格容器等其它横滚区共用同一 action（一个交互意图只允许一种实现）。
</script>

{#if variant === 'underline'}
	<!-- 页级信息流切换：全宽、无轨道、无图标；下划线随激活项滑动（transform，不触发布局） -->
	<div data-tab-bar class="relative flex w-full items-stretch {className}">
		{#each items as tab}
			{@const isActive = value === tab.id}
			<button
				type="button"
				disabled={disabled}
				onclick={() => onChange(tab.id)}
				aria-pressed={isActive}
				data-active={isActive ? 'true' : undefined}
				class="tab-item focus-ring flex flex-1 items-center justify-center py-2.5 text-md transition-colors duration-standard disabled:cursor-not-allowed disabled:opacity-dim {isActive
					? 'font-semibold text-text-primary'
					: 'font-normal text-text-secondary hover:text-text-primary'}"
			>
				{tab.label}
			</button>
		{/each}
		<!-- 滑动下划线：宽度 = 1/n，位移 = 激活索引 × 100% -->
		<span
			aria-hidden="true"
			class="pointer-events-none absolute bottom-0 left-0 h-0.5 bg-accent-default transition-transform duration-standard ease-standard"
			style="width:{100 / Math.max(1, items.length)}%;transform:translateX({Math.max(0, items.findIndex((t) => t.id === value)) * 100}%)"
		></span>
	</div>
{:else if variant === 'segmented'}
	<div
		data-tab-bar
		class={cn('grid h-[34px] grid-flow-col auto-cols-fr gap-1 rounded-full bg-surface-subtle ring-1 ring-border-default/70', className)}
	>
		{#each items as tab}
			{@const isActive = value === tab.id}
			<!-- 语义与 pills 一致用 aria-pressed（内容筛选器，非 ARIA tabs 模式——
			     本组件无 tabpanel 关联与方向键导航，role=tab 是残缺实现） -->
			<button
				type="button"
				disabled={disabled}
				onclick={() => onChange(tab.id)}
				aria-pressed={isActive}
				data-active={isActive ? 'true' : undefined}
				class="tab-item hit-slop-y-44 relative flex h-full min-w-11 items-center justify-center gap-1.5 rounded-full px-3 focus-ring transition-[background-color,color,box-shadow] duration-standard disabled:cursor-not-allowed disabled:opacity-dim {size === 'md'
					? 'text-sm'
					: 'text-xs'} {isActive
					? 'font-semibold bg-accent-default text-text-on-accent shadow-raised-sm'
					: 'font-normal text-text-secondary hover:text-text-primary'}"
			>
				{#if tab.swatch && !isActive}
					<!-- 主题色板点：让用户在选择前就看到各主题的主色（全站复审 s3 P2-5：
					     THEME_OPTIONS 提供了 swatch，此前页面未消费）。
					     选中项不再显示色点：实底 accent 与自身 swatch 同色会"消失"，
					     且选中态已由 ✓ + 实底 + semibold 三重表达。 -->
					<span
						class="size-3 shrink-0 rounded-full ring-1 ring-border-default"
						style="background:{tab.swatch};"
						aria-hidden="true"
					></span>
				{:else if tab.icon}
					<tab.icon class="{size === 'md' ? 'size-4' : 'size-3.5'} shrink-0" strokeWidth={isActive ? 2 : 1.5} />
				{/if}
				<!-- 文字必须整词不裁切：选项宽度由内容决定 -->
				<span class="whitespace-nowrap">{tab.label}</span>
				{#if isActive}
					<!-- 不依赖颜色的选中态：✓ + semibold（色弱/色盲/灰度下仍可辨）。
					     ✓ 绝对定位悬于段尾、不参与行内布局：标签恒在段内居中，
					     切换激活段时标签不跳移（行内排版会把标签挤左 10px）。 -->
					<Check
						class="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2"
						strokeWidth={2.5}
						aria-hidden="true"
					/>
				{/if}
				{#if tab.count !== undefined}
					<!-- 计数继承选项文字色：旧实现叠 opacity-emphasis(0.8) 使未激活计数
					     只有 3.60:1（10px 小字需 4.5），去掉折半后同色达 5.2:1 -->
					<span class="text-xxs shrink-0 whitespace-nowrap min-w-[14px] text-center inline-block">{tab.count}</span>
				{/if}
			</button>
		{/each}
	</div>
{:else if variant === 'text'}
	<div
		data-tab-bar
		use:scrollFade
		class="no-scrollbar flex items-center gap-4 overflow-x-auto py-1 {className}"
	>
		{#each items as tab}
			{@const isActive = value === tab.id}
			<!-- text 变体：底部下划线 absolute 悬于按钮下缘、不占布局高，文字在按钮内垂直居中（旧 pb-1.5 占位会把文字上移 3px） -->
			<button
				type="button"
				disabled={disabled}
				onclick={() => onChange(tab.id)}
				aria-pressed={isActive}
				class="tab-filter-item hit-slop-y-44 relative flex min-h-[27px] shrink-0 items-center gap-1 text-sm focus-ring transition-colors duration-standard disabled:cursor-not-allowed disabled:opacity-dim {isActive
					? 'font-semibold text-text-primary'
					: 'font-normal text-text-secondary hover:text-text-primary'}"
			>
				{tab.label}
				{#if tab.count !== undefined}
					<!-- C75：筛选 tab 计数胶囊对齐 Figma 6 个 BadgeBg（24×16 / 胶囊 / accent 实底 / 10px Regular 400 行高 16 / 横 8 居中 / 与标签间距 4） -->
					<span class="inline-flex h-4 min-w-6 items-center justify-center rounded-full bg-accent-default px-2 text-[10px] leading-4 font-normal text-text-on-accent">{tab.count}</span>
				{/if}
				{#if isActive}
					<span class="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-accent-default" aria-hidden="true"></span>
				{/if}
			</button>
		{/each}
	</div>
{:else}
	<div
		data-tab-bar
		use:scrollFade
		class="no-scrollbar flex items-center gap-1.5 overflow-x-auto py-1 {className}"
	>
		{#each items as tab}
			{@const isActive = value === tab.id}
			<button
				type="button"
				disabled={disabled}
				onclick={() => onChange(tab.id)}
				aria-pressed={isActive}
				class="tab-item hit-slop-y-44 flex min-w-11 shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs focus-ring transition-[background-color,color,box-shadow] duration-standard disabled:cursor-not-allowed disabled:opacity-dim {isActive
					? activePillCls
					: 'font-normal text-text-secondary hover:text-text-primary'}"
			>
				{#if tab.icon}
					<tab.icon class="size-3.5" strokeWidth={isActive ? 2 : 1.5} />
				{/if}
				{tab.label}
				{#if tab.count !== undefined}
					<!-- 计数继承选项文字色（同 segmented 档：不叠 opacity 折半，保证 ≥4.5:1） -->
					<span class="text-xxs shrink-0 whitespace-nowrap min-w-[14px] text-center inline-block">{tab.count}</span>
				{/if}
			</button>
		{/each}
	</div>
{/if}