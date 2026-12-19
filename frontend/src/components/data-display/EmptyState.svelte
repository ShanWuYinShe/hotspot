<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Inbox } from '@lucide/svelte';
	import { cn } from '@/lib/utils';
	import { centerOnPage } from '@/lib/actions/center-on-page';

	// EmptyState — 空列表唯一状态原语。bare / 非 bare 两态契约保持不变。
	//
	// 视觉契约（C60 对齐三端 / design-system §21.7）：
	// - 非 bare：64px 图标砖（neutral = surface-subtle 20px 圆角软底 / accent = accent-soft 圆形软底），
	//   默认 32px Inbox 线框图标；标题 14px semibold、描述 12px 次级、限宽可读；
	//   内部纵向节奏：砖→标题 12 / 标题→描述 4 / 描述→extra 12 / 底部 action 16（C63 对齐 Figma/Android/鸿蒙）；
	//   整块 py-20 保持页面级呼吸。
	// - bare：无图标砖紧凑空态；图标由 icon snippet 传 24px（class="size-6 text-text-secondary opacity-50"，对齐鸿蒙 ICON_SIZE_MD=24 / OPACITY.MUTED=0.5，C62），标题 text-primary。
	// - 新增 extra snippet（标题/描述之后、动作之前）：承载价值点列表、建议 chips 等内容。
	// - spotlight：超大空态（整页/整块内容区、访客引导）可选装饰层——中心光晕 +
	//   内外双环 + 四向星点；恒 aria-hidden / pointer-events-none / 无动画，
	//   色值全部走 --cst-ambient-* token（三主题 × 明暗自适应），不用 CSS filter /
	//   SVG-only 技巧，鸿蒙端可用径向渐变 + 圆描边 + 圆点原样镜像（几何参数见 report）。
	//   小面板空态不要开 spotlight（留白本身已足够，堆装饰反而吵）。
	let {
		icon,
		title,
		description,
		action,
		extra,
		bare = false,
		iconSize = 64,
		iconTone = 'neutral',
		spotlight = false,
		pageCentered = false,
		class: className = ''
	}: {
		icon?: Snippet;
		title: string;
		description?: string;
		action?: Snippet;
		/** 标题/描述之后、动作之前的补充内容（价值点、建议 chips 等）。 */
		extra?: Snippet;
		/** bare：无图标砖紧凑空态（图标由 icon snippet 传 24px：class="size-6 text-text-secondary opacity-50"；文本直接渲染）。 */
		bare?: boolean;
		/** 非 bare 图标圆形软底尺寸（px）。 */
		iconSize?: number;
		/** 图标砖色调：neutral（中性软底）/ accent（accent 淡底，用于整页级空态）。 */
		iconTone?: 'neutral' | 'accent';
		/** 场景化空态装饰层：仅超大空态使用（跨端 spec 见 report「跨端同步说明」）。 */
		spotlight?: boolean;
		/** 桌面端页面级空态：水平中心对齐整页（视口）中心，与顶部灵动岛同轴；分栏/面板内空态不要开启。 */
		pageCentered?: boolean;
		class?: string;
	} = $props();

	const iconTileCls = $derived(
		iconTone === 'accent'
			? 'rounded-full bg-accent-soft text-text-accent-on-soft'
			: 'rounded-lg bg-surface-subtle text-text-secondary'
	);
</script>

{#snippet spotlightLayer()}
	<div aria-hidden="true" data-empty-spotlight class="empty-spotlight">
		<div class="empty-spotlight__glow"></div>
	</div>
{/snippet}

<div class={cn('empty-state-enter flex flex-col items-center justify-center gap-3 py-20', spotlight && 'relative isolate', className)}>
	{#if spotlight}
		{@render spotlightLayer()}
	{/if}
	<div class={cn('flex w-full flex-col items-center', bare && 'gap-3')} use:centerOnPage={pageCentered}>
	{#if bare}
		{#if icon}
			{@render icon()}
		{/if}
		<p class="text-sm font-medium text-text-primary">{title}</p>
		{#if description}
			<p class="max-w-xs text-center text-sm leading-relaxed text-text-secondary">{description}</p>
		{/if}
		{#if extra}
			{@render extra()}
		{/if}
		{#if action}
			{@render action()}
		{/if}
	{:else}
		<div
			class={cn('flex items-center justify-center shadow-raised-sm', iconTileCls)}
			style="width:{iconSize / 16}rem;height:{iconSize / 16}rem;"
		>
			{#if icon}
				{@render icon()}
			{:else}
				<!-- 默认图标：多数调用方只传标题，此前会退化成纯文字空态；
				     有图标的空态更容易被识别为"这里本来就没有内容"而不是"加载失败"。 -->
				<Inbox class="size-8" strokeWidth={1.5} />
			{/if}
		</div>
		<p class="mt-3 text-md font-semibold text-text-primary">{title}</p>
		{#if description}
			<p class="mt-1 max-w-xs text-center text-sm leading-relaxed text-text-secondary">{description}</p>
		{/if}
		{#if extra}
			<div class="mt-3 flex w-full flex-col items-center gap-3 empty:hidden">{@render extra()}</div>
		{/if}
		{#if action}
			<div class="mt-4 flex w-full flex-col items-center gap-3 empty:hidden">{@render action()}</div>
		{/if}
	{/if}
	</div>
</div>