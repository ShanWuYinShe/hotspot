<script lang="ts">
	import { TriangleAlert } from '@lucide/svelte';
	import Button from '@/components/ui/button.svelte';
	import { cn } from '@/lib/utils';

	// LoadError — 加载失败独立状态（对齐 ErrorState / Android/Harmony，C64）：
	// 64px 20 圆角危险色软底砖（bg-danger-bg）+ 32px 警示图标（TriangleAlert, text-text-status-danger-on-soft）
	// + 标题「加载失败」12 medium 主文字 + 描述 12 次级 + 重试（secondary sm，hit-slop）。
	// 间距：砖→标题 12 / 标题→描述 4 / 描述→按钮 16。失败态不得静默转空态，
	// 也不得回退 EmptyState bare；Web 保留 shadow-raised-sm（§8.4 surfaceShadow 语言）与 py-20 页面级呼吸。

	let {
		message = '加载失败，请稍后重试',
		onRetry,
		class: className = ''
	}: {
		message?: string;
		onRetry?: () => void;
		/** 透传根容器（如聊天全高容器传 `h-full`、弹层紧凑场景传 `py-8`）。 */
		class?: string;
	} = $props();
</script>

<div class={cn('empty-state-enter flex flex-col items-center justify-center py-20', className)}>
	<div class="flex size-16 items-center justify-center rounded-lg bg-danger-bg text-text-status-danger-on-soft shadow-raised-sm">
		<TriangleAlert class="size-8" strokeWidth={1.5} aria-hidden="true" />
	</div>
	<p class="mt-3 text-sm font-medium text-text-primary">加载失败</p>
	<p class="mt-1 max-w-xs text-center text-sm leading-relaxed text-text-secondary">{message}</p>
	{#if onRetry}
		<Button type="button" variant="secondary" size="sm" class="mt-4 hit-slop" onclick={onRetry}>重试</Button>
	{/if}
</div>
