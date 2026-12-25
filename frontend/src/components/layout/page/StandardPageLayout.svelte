<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '@/lib/utils';
	import ContentColumn from './ContentColumn.svelte';

	// 布局组件（layout/page）。
	// StandardPageLayout — 三端共用的标准路由页面结构：
	// header（可选，与正文共用同一 ContentColumn gutter）+ 正文。
	// 对齐 Figma Make layout/page/StandardPageLayout 契约：
	// 页面不得自行组合 PageHeader/ContentColumn/页面级滚动/页面级横向 padding，
	// 一律把 header 传给本组件、正文放在 children。
	//
	// ┌──────────────── 路由页面 ──────────────────────────┐
	// │ header（sticky 可选，gutter 与正文对齐）              │
	// │ ┌──────── ContentColumn ────────┐                  │
	// │ │ 正文                          │                  │
	// │ └───────────────────────────────┘                  │
	// └────────────────────────────────────────────────────┘
	// 设备范围：桌面、平板和手机通用。

	let {
		header,
		children,
		contentClassName = 'pt-4 lg:pt-2.5 pb-6 max-sm:pb-[max(12px,env(safe-area-inset-bottom,12px))]',
		contentMaxWidth,
		/** 页头浮层：用于「首屏是通栏大图、返回/操作控件浮在图上」的沉浸式页（C128 群组详情封面）。
		 * 口径与 SplitPageLayout.overlayHeaderMobile 一致：页头保持 sticky 吸顶，
		 * 用负外边距抵消其占位高度，让首屏通栏图直抵视口顶端（移动/平板生效；
		 * 桌面页头高度本就是 0，不参与）。默认关闭，行为不变。 */
		headerOverlay = false
	}: {
		header?: Snippet;
		children: Snippet;
		contentClassName?: string;
		contentMaxWidth?: number | string;
		headerOverlay?: boolean;
	} = $props();
</script>

<section data-standard-page-layout class="flex min-h-full w-full flex-col">
	{#if header}
		{#if headerOverlay}
			<!-- 浮层页头：与 SplitPageLayout.overlayHeaderMobile 同口径 —— sticky 吸顶 +
			     负外边距抵消页头占位，使首屏通栏图直抵视口顶端、返回/操作胶囊浮在图上。
			     -mb-14 对应移动端页头高 56px（py-2 ×2 + h-10），-mb-[3.75rem] 对应 ≥sm 的 60px；
			     lg 以上页头自身高度为 0，不做抵消。 -->
			<div
				class="sticky top-0 z-[var(--cst-z-sticky)] shrink-0 w-full -mb-14 sm:-mb-[3.75rem] lg:mb-0 pointer-events-none"
			>
				{@render header()}
			</div>
		{:else}
			{@render header()}
		{/if}
	{/if}
	<!-- flex flex-col + ContentColumn flex-1：正文列至少撑满视口剩余高度。
		 页面总高不变（section 本就 min-h-full），但让需要「贯穿到底」的分栏
		 分割线等布局在短内容页成立（如首页桌面双列的 border-r）。
		 header 为 sticky flex 子项，行为不变。 -->
	<ContentColumn maxWidth={contentMaxWidth} class={cn(contentClassName, 'flex-1')}>
		{@render children()}
	</ContentColumn>
</section>
