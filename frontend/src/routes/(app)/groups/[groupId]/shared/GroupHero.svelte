<script lang="ts">
	import { Users } from '@lucide/svelte';
	import Badge from '@/components/data-display/Badge.svelte';
	import { fadeImage, presetImageUrl, presetSrcSet } from '@/lib/images';

	let { detail }: {
		detail: {
			name: string;
			banner?: string;
			category?: string;
		};
	} = $props();
</script>

{#if detail.banner}
	<!-- C128：沉浸式通栏封面 —— 移动/平板铺满宽度（父级 -mx 抵消 gutter）且顶到屏幕最上方，
	     直角无卡片阴影；桌面（≥1024）保持内容列宽 + 圆角卡不变。 -->
	<div class="media-placeholder relative h-cover-height overflow-hidden rounded-none lg:rounded-xl lg:shadow-raised-sm">
		<img
			src={presetImageUrl(detail.banner, 'cover', 1600)}
			srcset={presetSrcSet(detail.banner, 'cover')}
			sizes="(min-width: 1024px) 56.25rem, 100vw"
			alt={`${detail.name} 的群组封面`}
			loading="eager"
			fetchpriority="high"
			decoding="async"
			class="media-grade h-full w-full object-cover"
			use:fadeImage
		/>
		<div class="absolute inset-0" style="background:var(--cst-surface-cover-scrim);"></div>
		<div class="absolute bottom-5 left-5 right-5">
			{#if detail.category}
				<span class="media-badge">
					{detail.category}
				</span>
			{/if}
			<!-- 页面唯一 h1 由 DetailHeader 承担；群名视觉标题降为 h2，避免 h1=2 -->
			<h2 data-overlay-text="group-cover-title" class="mt-2.5 text-2xl md:text-3xl font-bold tracking-display text-content-inverse drop-shadow-sm">{detail.name}</h2>
		</div>
	</div>
{:else}
	<div class="relative h-cover-height overflow-hidden rounded-none bg-surface-island p-6 flex flex-col justify-between lg:rounded-xl lg:shadow-raised-sm">
		<div class="pointer-events-none absolute -right-16 -top-16 size-72 rounded-full bg-accent-soft/50 blur-3xl" aria-hidden="true"></div>
		<div class="pointer-events-none absolute -left-10 -bottom-10 size-48 rounded-full bg-surface-subtle blur-2xl" aria-hidden="true"></div>

		<div class="relative z-10 flex items-center justify-between">
			{#if detail.category}
				<Badge tone="accent" size="md">{detail.category}</Badge>
			{:else}
				<Badge tone="neutral" size="md">群组主页</Badge>
			{/if}
			<div class="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-text-accent-on-soft shadow-raised-sm">
				<Users size={22} strokeWidth={1.75} />
			</div>
		</div>

		<div class="relative z-10">
			<h2 class="text-2xl md:text-3xl font-bold tracking-display text-text-primary">{detail.name}</h2>
		</div>
	</div>
{/if}
