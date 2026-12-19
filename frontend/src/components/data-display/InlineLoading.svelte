<script lang="ts">
	// InlineLoading —— 列表/内容区加载态（spinner + 文案），收敛各页手写的
	// 「spinner + 加载xxx…」样板；与 EmptyState/LoadError 同为三态标配组件。
	// 列表容器内自动包 role=listitem（axe aria-required-children，status 语义
	// 保留在内层），裸用（网格/独立内容区）不包裹。
	// inline 分页行内档（C66）：横向 16px 环 + 11px/≈14.7 次要文案 + gap 8 + 上下留白 16
	// （总高 48），对齐 Android States.kt InlineLoading 与鸿蒙 EmptyState.ets LoadingMoreIndicator；
	// 仅用于分页「加载更多… / 加载更早消息…」；页面级默认（28 环 + 12 文案 + py-20）与
	// compact 弹层档（20 环 + 11 文案 + py-6）保留不变。
	import { cn } from '@/lib/utils';
	import { isInListContext } from '@/components/list/context';
	let {
		label = '加载中…',
		compact = false,
		inline = false,
		class: cls = ''
	}: {
		label?: string;
		/** 紧凑档：嵌在小卡片/弹层内时使用（spinner 20 + py-6 + 11px 文案）。 */
		compact?: boolean;
		/** 分页行内档：横向 16 环 + 11px 文案 + gap 8 + 上下 16（对齐 Android/鸿蒙分页加载）。 */
		inline?: boolean;
		class?: string;
	} = $props();

	const inList = isInListContext();
</script>

{#if inList}
	<div role="listitem">
		{@render loading()}
	</div>
{:else}
	{@render loading()}
{/if}

{#snippet loading()}
	<div
		class={cn(
			'flex items-center justify-center',
			inline ? 'flex-row gap-2 py-4' : compact ? 'flex-col gap-2 py-6' : 'flex-col gap-3 py-20',
			cls
		)}
		role="status"
		aria-label={label}
	>
		<div class={inline ? 'spinner size-4' : compact ? 'spinner size-5' : 'spinner size-7'}></div>
		<p class={inline || compact ? 'text-text-secondary text-xs' : 'text-text-secondary text-sm'}>{label}</p>
	</div>
{/snippet}
