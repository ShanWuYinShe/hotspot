<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Image as ImageIcon } from '@lucide/svelte';
	import { cn } from '@/lib/utils';
	import { presetImageUrl, presetSrcSet, type ImagePresetName } from '@/lib/images';

	// FallbackImage — 用户内容图片的统一降级原语（MediaCard 的轻量版）。
	//
	// 契约：
	//   1. 加载失败绝不露出浏览器原生破图图标（破图符号 + alt 文本裸露在页面上）；
	//   2. 失败态落到「降级面」：默认 cardFallback 三段渐变 + Photo 图标水印
	//      （与 MediaCard / 鸿蒙 CardFallbackBackground 同口径）；传 fallback 片段
	//      则由调用方自定义降级内容（头像位/图标位用图标，语义更准）。
	//   3. 不透明度只由状态派生（loaded ? 'opacity-100' : 'opacity-0'），禁止命令式
	//      追加同属性工具类——Tailwind 生成顺序里 opacity-100 排在 opacity-0 之后，
	//      两个类同时挂在元素上时 opacity-100 恒胜出，兜底等于没做
	//      （2026-12 实测：瞬间详情画廊破图裸露即此因）。
	//   4. 图片失败后元素仍留在 DOM 且 opacity-0：保留占位尺寸（不塌陷）与
	//      alt 文本的可访问性，同时视觉上不可见。

	let {
		src,
		alt = '',
		class: className = '',
		imgClass = '',
		preset = undefined,
		width = undefined,
		sizes = undefined,
		loading = 'lazy',
		priority = false,
		fallback = undefined
	}: {
		/** 图片 URL（空串视为无图）。 */
		src: string;
		/** 替代文本；装饰性图片传空串。 */
		alt?: string;
		/** 外层容器类（默认相对定位 + 铺满父级）。 */
		class?: string;
		/** img 自身附加类（如 object-contain）。 */
		imgClass?: string;
		/** 图片预设档（走 lib/images 的 URL/srcset 口径）；不传则原样使用 src。 */
		preset?: ImagePresetName;
		/** preset 档的主图宽度。 */
		width?: number;
		/** 响应式 sizes。 */
		sizes?: string;
		loading?: 'lazy' | 'eager';
		/** 首屏图：eager + fetchpriority=high。 */
		priority?: boolean;
		/** 失败时的自定义降级内容（替换默认渐变 + 水印）。 */
		fallback?: Snippet;
	} = $props();

	let loaded = $state(false);
	let failed = $state(false);

	// src 变化（换图/换用户）后重置状态，否则永远停在失败态。
	$effect(() => {
		void src;
		loaded = false;
		failed = false;
	});

	const resolvedSrc = $derived(preset && src ? presetImageUrl(src, preset, width) : src);
	const resolvedSrcSet = $derived(preset && src ? presetSrcSet(src, preset) : undefined);
</script>

<div class={cn('relative h-full w-full overflow-hidden bg-surface-subtle', className)} data-fallback-image>
	<!-- 降级面：加载中先铺底（避免白/黑闪块），失败后展示降级内容 -->
	<div class="absolute inset-0 flex items-center justify-center" aria-hidden="true">
		{#if failed}
			{#if fallback}
				{@render fallback()}
			{:else}
				<div class="surface-card-fallback absolute inset-0 flex items-center justify-center">
					<ImageIcon
						class="size-8 text-accent-default opacity-watermark"
						strokeWidth={1.5}
						aria-hidden="true"
					/>
				</div>
			{/if}
		{:else}
			<div class="surface-card-fallback absolute inset-0"></div>
		{/if}
	</div>
	{#if resolvedSrc}
		<!-- src 为空时不渲染 img：空 src 会被浏览器解析成当前页 URL，白白发一次请求，
		     且 alt 文本会占位。降级面照常呈现。 -->
		<img
			src={resolvedSrc}
			srcset={resolvedSrcSet}
			{sizes}
			{alt}
			{loading}
			fetchpriority={priority ? 'high' : 'auto'}
			decoding="async"
			class={cn(
				'absolute inset-0 h-full w-full object-cover transition-opacity duration-standard',
				loaded ? 'opacity-100' : 'opacity-0',
				imgClass
			)}
			onload={() => (loaded = true)}
			onerror={() => {
				loaded = false;
				failed = true;
			}}
		/>
	{/if}
</div>
