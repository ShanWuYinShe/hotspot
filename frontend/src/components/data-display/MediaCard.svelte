<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Image as ImageIcon } from '@lucide/svelte';
	import { cn } from '@/lib/utils';
	import { presetImageUrl, presetSrcSet } from '@/lib/images';
	import { cardPress } from '@/lib/motion';

	// ═══ MediaCard ═══
	// 全站通用的图片/视频/封面优先卡片设计系统原语（Image-first / Media Card）。
	// 特性：
	//   1. 纵排（默认）：图片 object-cover 铺满整卡，信息以渐变遮罩 + 覆盖层呈现；
	//   2. 横排（horizontal）：左侧 40% 图片，右侧实底信息面板；
	//   3. 零成本降级：无图时优雅渲染 accent 渐变底 + 低透明度品牌/分类水印；
	//   4. 交互层级：整卡点击走 data-cover 按钮，内部操作按钮自动抬升(z-20)可点；
	//   5. 性能引擎：启用 content-visibility 离屏计算跳过，纯 GPU Compositor 变换。

	let {
		imageSrc,
		imageAlt = '',
		priority = false,
		sizes = '(min-width: 1024px) 25vw, (min-width: 640px) 40vw, 50vw',
		onClick,
		onImageError,
		placeholder,
		watermark,
		hideWatermark = false,
		footer,
		children,
		class: className = '',
		horizontal = false,
		virtualize = true,
		topScrim = false
	}: {
		imageSrc: string;
		imageAlt?: string;
		/** 首屏图：eager + fetchpriority=high */
		priority?: boolean;
		/** 响应式 sizes */
		sizes?: string;
		onClick?: () => void;
		onImageError?: () => void;
		/** 无图时的占位内容 */
		placeholder?: Snippet;
		/** 无图/加载失败时的卡面水印：默认 Photo 图标（accent 8%）；传 snippet 自定义 */
		watermark?: Snippet;
		/** 关闭卡面水印：纯文字卡用（正文即视觉，压字水印会被判为「灰影费眼」） */
		hideWatermark?: boolean;
		/** footer 内容：onImage=true 表示有图；horizontal=false 时才走压图白字 */
		footer?: Snippet<[{ onImage: boolean; horizontal: boolean }]>;
		children?: Snippet;
		class?: string;
		/** 横排变体：图片占左侧 40%，footer 变右侧内容面板 */
		horizontal?: boolean;
		/** 是否启用浏览器原生 content-visibility 离屏渲染跳过（默认 true，极大减少长列表渲染负担） */
		virtualize?: boolean;
		/** 顶部局部遮罩（h-14）：仅顶部压图作者行（头像+白字昵称）需要；其余卡片不铺。 */
		topScrim?: boolean;
	} = $props();

	const imageBox = $derived(
		horizontal ? 'absolute left-0 top-0 h-full w-2/5' : 'absolute left-0 top-0 h-full w-full'
	);

	let imageLoaded = $state(false);
	let imageFailed = $state(false);
	let imgEl = $state<HTMLImageElement | null>(null);
	const hasImage = $derived(Boolean(imageSrc) && !imageFailed);

	// 缓存命中时图片可能在 onload 绑定前就已 complete（profile 页二次进入实测
	// 图片 opacity 恒 0、只剩渐变底）。挂载后主动检查 complete/naturalWidth，
	// 与 onload 共同保证首帧可见。
	$effect(() => {
		void imageSrc;
		imageFailed = false;
		imageLoaded = Boolean(imgEl?.complete && imgEl.naturalWidth > 0);
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<article
	class={cn(
		// 统一卡片轮廓：图片卡/无图卡共用 1px 强调描边，周边相邻卡片视觉边界一致
		'card-hover isolate group relative h-full w-full overflow-hidden rounded-lg bg-surface-island shadow-xs ring-1 ring-border-strong',
		'[&_button:not([data-cover])]:pointer-events-auto [&_a]:pointer-events-auto',
		onClick &&
			'[&_button:not([data-cover])]:relative [&_button:not([data-cover])]:z-20 [&_a]:relative [&_a]:z-20',
		className
	)}
	style={virtualize ? 'content-visibility: auto; contain-intrinsic-size: auto 300px;' : undefined}
	use:cardPress
	onclick={(e) => {
		if (!onClick) return;
		const target = e.target as HTMLElement | null;
		if (target?.closest('button:not([data-cover]), a[href], input, textarea, select, [role="menuitem"]')) return;
		if (target?.closest('[data-cover]')) return;
		onClick();
	}}
>
	{#if hasImage}
		{#if !imageLoaded}
			<div class="surface-card-fallback media-placeholder--pulse pointer-events-none {imageBox}" aria-hidden="true"></div>
		{/if}
		<img
			bind:this={imgEl}
			src={presetImageUrl(imageSrc, 'card', priority ? 900 : 800)}
			srcset={presetSrcSet(imageSrc, 'card')}
			{sizes}
			alt={imageAlt}
			loading={priority ? 'eager' : 'lazy'}
			fetchpriority={priority ? 'high' : 'auto'}
			decoding="async"
			class="pointer-events-none select-none image-hover-frame__image media-grade {imageBox} object-cover transition-opacity duration-standard {imageLoaded ? 'opacity-100' : 'opacity-0'}"
			onload={() => (imageLoaded = true)}
			onerror={() => {
				imageFailed = true;
				onImageError?.();
			}}
		/>
		<!-- 遮罩跟随「有图」而不是「图已加载」：加载中占位底（surface-card-fallback 渐变）
		     此刻就代替图片承托压图文字，若等图加载完才铺遮罩，加载期白字会直接压在浅色
		     渐变上（浅色主题对比度 ≈1.1:1，不可读）。遮罩只做「有图时的压暗」，
		     无图/加载失败态不铺遮罩、走主题文字色。 -->
		{#if hasImage}
			{#if !horizontal}
				<!-- 顶部默认不铺全宽遮罩：角标/徽章（media-badge）自带深色强底；只有
				     HomeFeedItem 这类顶部压图作者行需要 h-14 局部遮罩（topScrim）。
				     底部压图渐变不再用固定高度遮罩（h-[36%]）：小卡（移动端 174×232）上
				     标题正好落在遮罩顶缘 —— 那里渐变已接近透明，实测对比度仅 1.2:1（不可读）。
				     改由 footer 容器自带「贴合内容」的渐变（见下），标题永远落在实底区。 -->
				{#if topScrim}
					<div class="pointer-events-none absolute inset-x-0 top-0 h-14" style="background:var(--cst-surface-card-scrim-top);"></div>
				{/if}
				<!-- 照片底缘渐隐（画面层）：压图文字的可读性由 footer 自带的贴合式实底承担
				     （见下），两者并存 —— 固定遮罩只负责让照片底部自然沉下去。 -->
				<div class="pointer-events-none absolute inset-x-0 bottom-0 h-[36%]" style="background:var(--cst-surface-card-scrim-bottom);"></div>
			{:else}
				<div class="pointer-events-none {imageBox}" style="background:var(--cst-surface-media-scrim-card);"></div>
			{/if}
		{/if}
	{:else}
		<!-- 无图/加载失败卡：降级面（cardFallback 三段渐变，与鸿蒙 CardFallbackBackground 同口径）；
		     轮廓由 MediaCard 根的 ring 统一承担，内层不再重复描边。
		     水印三态：默认 Photo 图标（accent 8%）/ 自定义 snippet / 显式 null 关闭
		     （纯文字卡关闭——正文即视觉，压字水印会被用户判为「灰影费眼」）。 -->
		<div class="surface-card-fallback pointer-events-none {imageBox} flex flex-col items-center justify-center">
			{#if hideWatermark}
				<!-- 纯文字卡：不叠水印，正文直接落在降级面上 -->
			{:else if watermark}
				<div
					class="absolute inset-0 flex items-center justify-center text-accent-default opacity-watermark"
					aria-hidden="true"
				>
					{@render watermark()}
				</div>
			{:else}
				<!-- 未传水印：默认 Photo 图标（accent 8%），提示「此处本应有图」 -->
				<ImageIcon class="size-10 text-accent-default opacity-watermark" strokeWidth={1.5} aria-hidden="true" />
			{/if}
			{#if placeholder}
				<div class="absolute inset-0 flex items-center justify-center">{@render placeholder()}</div>
			{/if}
		</div>
	{/if}
	{#if children}
		<div class="pointer-events-none" data-card-children>
			{@render children()}
		</div>
	{/if}
	{#if footer}
		{#if horizontal}
			<div
				class="pointer-events-none absolute inset-y-0 right-0 left-2/5 flex flex-col justify-center border-l border-border-card-menu bg-surface-card-menu"
				data-card-footer
			>
				{@render footer({ onImage: hasImage, horizontal })}
			</div>
		{:else}
			<!-- 贴合内容的压图底：实底覆盖文字区，顶部 28px 渐隐区落在 padding 里。
			     好处：卡片尺寸/文案行数变化时标题始终在实底上（小卡与大卡通吃）。
			     仅在**有图**时铺（无图卡的正文是深色，压深底会读不出来）。 -->
			<div
				class="pointer-events-none absolute inset-x-0 bottom-0 {hasImage ? 'pt-7' : ''}"
				style={hasImage
					? 'background: linear-gradient(to top, var(--cst-surface-card-scrim-base) 0, var(--cst-surface-card-scrim-base) calc(100% - 28px), transparent 100%);'
					: undefined}
				data-card-footer
			>
				{@render footer({ onImage: hasImage, horizontal })}
			</div>
		{/if}
	{/if}
	{#if onClick}
		<button
			type="button"
			class="absolute inset-0 z-10 cursor-pointer focus-ring"
			style="transform: none !important;"
			data-cover
			aria-label={imageAlt || undefined}
			onclick={onClick}
		></button>
	{/if}
</article>
