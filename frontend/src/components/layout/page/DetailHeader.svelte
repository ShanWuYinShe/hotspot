<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { ArrowLeft } from '@lucide/svelte';
	import { smartBack } from '@/lib/smart-back';
	import ContentColumn from './ContentColumn.svelte';
	import ActionIconButton from '@/components/navigation/ActionIconButton.svelte';
	import Avatar from '@/components/shared/Avatar.svelte';
	import { cn } from '@/lib/utils';
	import { platform } from '@/stores/platform.svelte';
	import { headerIsland, type IslandToken } from '@/stores/header-island.svelte';
	import { islandRectOf, type IslandRect } from '@/lib/island-morph';
	import { subscribeHandoff } from '@/lib/island-handoff';

	export interface AuthorInfo {
		id?: string;
		name: string;
		avatar?: string | null;
		location?: string | null;
		time?: string | null;
		role?: string;
	}

	let {
		onBack = () => smartBack(),
		backLabel = '返回',
		category = '',
		entityName = '',
		author,
		trailing,
		onAuthorClick,
		scrollThreshold = 48,
		maxWidth,
		class: className = '',
		contentClassName = ''
	}: {
		onBack?: () => void;
		backLabel?: string;
		category?: string;
		entityName?: string;
		author?: AuthorInfo;
		trailing?: Snippet;
		onAuthorClick?: () => void;
		scrollThreshold?: number;
		maxWidth?: number | string;
		class?: string;
		contentClassName?: string;
	} = $props();

	let scrolled = $state(false);
	let hidden = $state(false);
	/** 交接是否已基本落位（达到滚动阈值）：决定移动/平板页内工具行是否 aria-hidden / inert。 */
	let islandSettled = $state(false);
	/** 桌面端交接的锚点快照：左侧工具行（返回 + 面包屑）在吸顶容器里位置稳定。 */
	let islandSource: IslandRect | null = null;
	// 详情页的桌面岛：注册即常驻（滚动不再控制岛显隐），token 保证路由切换不串台。
	const islandToken: IslandToken = Symbol('detail-header-island');

	// 监听滚动与方向（向上微划滑入 / 向下深划避让 / 顶部常驻）
	function headerScroll(node: HTMLElement) {
		let scroller: HTMLElement | null = node.parentElement;
		while (scroller) {
			const st = getComputedStyle(scroller);
			if (/(auto|scroll)/.test(st.overflowY)) break;
			scroller = scroller.parentElement;
		}
		if (!scroller) scroller = document.getElementById('main-content');
		if (!scroller) return;
		const target = scroller;
		let raf = 0;
		let lastScrollTop = 0;

		const captureSource = (): IslandRect | null => {
			const targetEl = node.querySelector<HTMLElement>('[data-detail-header-left]');
			if (!targetEl) return null;
			return islandRectOf(targetEl);
		};

		const apply = () => {
			raf = 0;
			const current = target.scrollTop;
			const uiScale = Math.max(1, platform.uiScale);

			// 未发生收缩前抓取准确未变形锚点
			if (current < 16 * uiScale || !islandSource) {
				const fresh = captureSource();
				if (fresh) islandSource = fresh;
			}

			const isScrolled = current > scrollThreshold * uiScale;
			scrolled = isScrolled;
			islandSettled = isScrolled;

			// 标头吸顶逻辑：滚动离开首屏后保持优雅吸顶且常驻，不自动避让。
			hidden = false;

			lastScrollTop = Math.max(0, current);

			// 桌面端：交接帧只供页面侧断言/退场（岛本体常驻，不在阈值处做飞行/显隐）
			if (platform.platform !== 'desktop') return;
			headerIsland.setHandoff(
				islandToken,
				isScrolled ? 1 : 0,
				islandSource
			);
		};

		const onScroll = () => {
			if (raf) return;
			raf = requestAnimationFrame(apply);
		};
		const onResize = () => {
			islandSource = null;
			apply();
		};
		target.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener('resize', onResize);
		apply();
		return {
			destroy() {
				target.removeEventListener('scroll', onScroll);
				window.removeEventListener('resize', onResize);
				if (raf) cancelAnimationFrame(raf);
			}
		};
	}

	// ── 桌面端：页面锚点岛（顶栏中央）────────────────────────────────
	// 详情页身份（作者/群/用户）由桌面端常驻顶栏岛承担；移动/平板在滚动过阈值后显示页内吸顶胶囊。

	const effectiveAuthor = $derived(
		author
			? {
					...author,
					role: author.role ?? (category === '社群' ? '社群' : category === '用户' ? '用户' : '作者')
				}
			: undefined
	);

	$effect(() => {
		if (platform.platform !== 'desktop') return;
		headerIsland.register(
			islandToken,
			untrack(() => ({
				title: author?.name || entityName || category || '详情',
				meta: '',
				author: effectiveAuthor,
				onBack,
				backLabel,
				onAuthorClick,
				trailing
			}))
		);
		return () => headerIsland.release(islandToken);
	});

	$effect(() => {
		if (platform.platform !== 'desktop') return;
		headerIsland.update(islandToken, {
			title: author?.name || entityName || category || '详情',
			meta: '',
			author: effectiveAuthor,
			onBack,
			backLabel,
			onAuthorClick,
			trailing
		});
	});

	// 把交接帧映射成少量响应式状态（岛常驻，这里只驱动页内工具行状态）。
	$effect(() => {
		if (platform.platform !== 'desktop') return;
		return subscribeHandoff((frame) => {
			const settled = frame.p > 0.55;
			if (settled !== islandSettled) islandSettled = settled;
		});
	});
</script>

<header
	use:headerScroll
	class={cn(
		'sticky top-0 z-[var(--cst-z-sticky)] w-full select-none pointer-events-none bg-transparent py-2 sm:py-2.5 lg:py-0 lg:h-0 lg:overflow-hidden',
		hidden ? '-translate-y-full opacity-0' : 'translate-y-0 opacity-100',
		className
	)}
>
	<ContentColumn {maxWidth} class={cn(contentClassName, 'lg:h-0')}>
		<h1 class="sr-only">{entityName || category || '详情'}</h1>
		<!-- 初始工具行与收敛态胶囊：滚动过阈值时工具行平滑淡出（移动/平板）；桌面端整条页头隐藏、由常驻岛承担身份 -->
		<div class="relative h-10 lg:hidden">
			<!-- ══ 初始态：两侧角落悬浮透亮光斑胶囊（返回 + 桌面实体面包屑 / 操作区）══ -->
			<!-- 桌面端由顶栏灵动岛常驻呈现完整身份与操作，内页隐藏重复浮层 -->
			<div
				data-detail-header-anchor
				aria-hidden={islandSettled ? 'true' : undefined}
				inert={islandSettled}
				class="absolute inset-0 flex items-center justify-between gap-2 transition-[opacity,transform] duration-snappy ease-standard {islandSettled
					? 'pointer-events-none -translate-y-1 opacity-0'
					: 'pointer-events-auto translate-y-0 opacity-100'}"
			>
					<!-- 左侧：返回按键 + 桌面实体面包屑 -->
					<div
						data-detail-header-left
						data-island-handoff={islandSettled ? 'true' : undefined}
						class="pointer-events-auto flex items-center transition-[opacity,transform] duration-snappy rounded-full border border-border-default/60 bg-surface-primary/85 text-text-primary p-0.5 shadow-raised-sm backdrop-blur-md"
					>
						<ActionIconButton
							icon={ArrowLeft}
							label={backLabel}
							onClick={onBack}
							variant="ghost"
							tone="current"
							size={36}
							iconSize={20}
							class="shrink-0"
						/>

						{#if (category || entityName)}
							<div
								data-breadcrumb
								class="hidden sm:flex items-center gap-1.5 pl-0.5 pr-3 text-xs font-medium text-text-secondary animate-in fade-in duration-snappy"
							>
								{#if category}
									<span>{category}</span>
									{#if entityName}
										<span class="opacity-subtle">/</span>
									{/if}
								{/if}
								{#if entityName}
									<span class="max-w-[12.5rem] truncate text-text-primary font-semibold">{entityName}</span>
								{/if}
							</div>
						{/if}
					</div>

					<!-- 右侧：操作区（分享 / 更多等） -->
					{#if trailing}
						<div
							data-detail-header-right
							class="pointer-events-auto flex items-center gap-3 transition-[opacity,transform] duration-snappy rounded-full border border-border-default/60 bg-surface-primary/85 text-text-primary p-0.5 shadow-raised-sm backdrop-blur-md"
						>
							{@render trailing()}
						</div>
					{:else}
						<span class="size-9 shrink-0" aria-hidden="true"></span>
					{/if}
				</div>

				<!-- ══ 收敛态：居中灵动胶囊（移动/平板在页面内吸顶；桌面端由顶栏岛接手，lg:hidden）══
				     仅在滚动过阈值后挂载（移动端入场走短促 fade+zoom；桌面端不渲染，避免与顶栏岛重复）。 -->
				{#if scrolled}
				<div
					data-detail-header-island
					class="pointer-events-auto absolute inset-0 mx-auto flex h-full items-center justify-between gap-2 sm:gap-3 rounded-full border border-border-default/40 bg-surface-primary/90 px-2.5 text-text-primary shadow-raised-md animate-in fade-in zoom-in-95 duration-snappy max-w-[92%] sm:max-w-xl lg:hidden"
					style="contain: layout paint;"
				>
					<!-- 左侧：返回按钮 -->
					<ActionIconButton
						icon={ArrowLeft}
						label={backLabel}
						onClick={onBack}
						variant="ghost"
						tone="muted"
						size={32}
						iconSize={20}
						class="shrink-0"
					/>

					<div class="h-4 w-px bg-border-default/40 shrink-0" aria-hidden="true"></div>

					<!-- 中间：作者微名片 / 详情标题 -->
					<div
						data-detail-header-center
						class="flex min-w-0 flex-1 items-center justify-center overflow-hidden"
					>
						{#if author}
							<button
								type="button"
								class="hover-btn focus-ring flex min-w-0 max-w-full items-center gap-2 rounded-full px-2 py-0.5 text-left"
								onclick={() => onAuthorClick?.()}
								aria-label="查看 {author.name} 的资料"
							>
								<Avatar src={author.avatar} name={author.name} size={22} class="shrink-0" />
								<div class="flex min-w-0 flex-col justify-center">
									<span class="truncate text-xs font-semibold text-text-primary leading-tight">
										{author.name}
									</span>
									{#if author.location || author.time}
										<span class="truncate text-xxs text-text-secondary leading-tight">
											{[author.location, author.time].filter(Boolean).join(' · ')}
										</span>
									{/if}
								</div>
							</button>
						{:else}
							<span class="truncate text-xs font-semibold text-text-primary px-1">
								{entityName || category || '详情'}
							</span>
						{/if}
					</div>

					{#if trailing}
						<div class="h-4 w-px bg-border-default/40 shrink-0" aria-hidden="true"></div>
						<!-- 右侧：操作区（分享 / 更多 / 互动等） -->
						<div data-detail-header-right class="flex items-center gap-0.5 sm:gap-1 shrink-0">
							{@render trailing()}
						</div>
					{/if}
				</div>
				{/if}
			</div>
		</ContentColumn>
</header>