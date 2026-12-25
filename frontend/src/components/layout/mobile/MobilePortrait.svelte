<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { ArrowLeft, Home, Plus, X, MessageCircle, CircleUser, Compass } from '@lucide/svelte';
	import { cn } from '@/lib/utils';
	import { composer, openComposer, closeComposer, toggleComposer } from '@/stores/composer.svelte';
	import { unread } from '@/stores/unread.svelte';
	import CreateSheet from '@/components/overlays/CreateSheet.svelte';
	import * as Dialog from '@/components/ui/dialog';
	
	import NavTab from '@/components/layout/mobile/NavTab.svelte';
	import RoutedContentViewport from '@/components/layout/page/RoutedContentViewport.svelte';
	import AmbientBackdrop from '@/components/layout/ambient/AmbientBackdrop.svelte';
	import { ROUTES, isPrimaryRouteActive, isSubPagePath } from '@/lib/routes';

	// MobilePortrait — 移动竖屏壳：状态栏 + 内容区 + 底部 4 Tab 导航（中央 FAB + 发布 Sheet）。
	// 仅移动 portrait 分支使用（MainLayout 分派）。
	// Tab 对齐鸿蒙端 PhoneLayout 五 slot：首页 / 附近 / 发布FAB / 消息 / 我的。
	// 「附近」为一级 Tab，落点为 /nearby 枢纽页（2026-10-19 IA 调整：人/瞬间/群组
	// 三段分区 + Hero 统计，各段「查看全部」进三个独立叶子页；枢纽用分区而非段位胶囊，
	// 避免与叶子页自带筛选胶囊叠成双 pill 行）。地理轴内容只归「附近」，首页为热门发现轴。

	let { children }: { children: Snippet } = $props();

	const NAV_ITEMS: { path: string; icon: typeof Home; label: string }[] = [
		{ path: ROUTES.home, icon: Home, label: '首页' },
		{ path: ROUTES.nearby, icon: Compass, label: '附近' },
		{ path: ROUTES.messages, icon: MessageCircle, label: '消息' },
		{ path: ROUTES.me, icon: CircleUser, label: '我的' }
	];

	const pathname = $derived(page.url.pathname);
	const isSubPage = $derived(isSubPagePath(pathname));

	// FAB 视觉与主题融合：采用纯净高级物理悬浮投影（shadow-raised-lg），
	// 避免彩色发光光晕带来的屏幕偏色与漏光塑料感。

	// 单手边缘轻扫返回手势（Swipe-to-Go-Back）——解救单手大屏握持痛点
	let touchStartX = 0;
	let touchStartY = 0;
	let swipeDistance = $state(0);
	let isEdgeSwiping = $state(false);

	// iOS Safari 自带系统级边缘滑动手势（Interactive Pop），两层同启会导致松手时 double history.back。
	// 仅在非 iOS 触控环境提供自定义手势返回胶囊与 history.back 触发。
	const isIOS = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);

	function handleTouchStart(e: TouchEvent) {
		if (isIOS || !isSubPage || e.touches.length !== 1) return;
		const touch = e.touches[0];
		if (!touch) return;
		if (touch.clientX <= 32) {
			touchStartX = touch.clientX;
			touchStartY = touch.clientY;
			isEdgeSwiping = true;
			swipeDistance = 0;
		}
	}

	function handleTouchMove(e: TouchEvent) {
		if (!isEdgeSwiping || e.touches.length !== 1) return;
		const touch = e.touches[0];
		if (!touch) return;
		const dx = touch.clientX - touchStartX;
		const dy = touch.clientY - touchStartY;
		// 垂直滚动倾向明显时取消边缘滑动手势
		if (Math.abs(dy) > Math.abs(dx) * 1.2 && dx < 20) {
			isEdgeSwiping = false;
			swipeDistance = 0;
			return;
		}
		if (dx > 0) {
			swipeDistance = Math.min(dx, 120);
		}
	}

	function handleTouchEnd() {
		if (isEdgeSwiping && swipeDistance >= 60) {
			history.back();
		}
		isEdgeSwiping = false;
		swipeDistance = 0;
	}
</script>

<svelte:window
	ontouchstart={handleTouchStart}
	ontouchmove={handleTouchMove}
	ontouchend={handleTouchEnd}
	ontouchcancel={handleTouchEnd}
/>

<div
	class="bg-surface-page min-h-dvh w-full flex justify-center items-start font-sans transition-colors duration-gentle"
>
	<div
		class={cn('bg-surface-page text-text-primary flex flex-col h-dvh w-full', 'transition-colors duration-gentle overflow-hidden relative')}
	>
		{#if isEdgeSwiping && swipeDistance > 15}
			<div
				class="pointer-events-none fixed left-0 top-1/2 -translate-y-1/2 z-[var(--cst-z-toast)] flex items-center gap-1.5 rounded-r-full bg-surface-primary/95 px-2.5 py-3 shadow-raised-lg border-y border-r border-border-default transition-all duration-rapid"
				style={`transform: translate3d(${Math.min(swipeDistance * 0.35, 20)}px, -50%, 0); opacity: ${Math.min(swipeDistance / 40, 1)};`}
			>
				<ArrowLeft class="size-4 text-accent-default" strokeWidth={2} />
				{#if swipeDistance >= 60}
					<span class="text-xs font-medium text-text-primary pr-1">松开返回</span>
				{/if}
			</div>
		{/if}

		<div class="relative isolate flex-1 min-h-0 overflow-hidden">
			<!-- 氛围画布固定在外壳内容区（不随路由滚动） -->
			<AmbientBackdrop />
			<RoutedContentViewport contentClassName={!isSubPage ? 'pb-36' : ''}>{@render children()}</RoutedContentViewport>

			<!-- 底部阻断带（所有移动页生效，含无 Dock 的推入式页面）：透明、全宽、贴屏幕底，
			     高度 = max(系统手势/导航安全区, 12)——正好覆盖 Dock 面板下方的安全区条，以及
			     无 Dock 页面滚动到尽头时的底部留白。pointer-events-auto 吞掉该区域的点击与
			     触摸，防止在屏幕最下沿误触被半遮挡的内容（内容仍可从透明带下透出）。
			     放在内容层（isolate）内部的 DOM 末尾：普通内容（z-auto）被它盖住，页面自带
			     吸底栏（z-sticky / z-10）与外壳 Dock（本容器之后渲染）仍在它之上、可正常点击。 -->
			<div
				data-mobile-bottom-band
				aria-hidden="true"
				class="pointer-events-auto fixed bottom-0 inset-x-0 h-[max(12px,env(safe-area-inset-bottom,12px))] z-[var(--cst-z-fixed)]"
			></div>
		</div>

		{#if !isSubPage}
			<nav
				aria-label="主导航"
				class="fixed bottom-0 inset-x-0 z-[var(--cst-z-fixed)] pointer-events-none flex justify-center px-3.5 pb-[max(var(--cst-bottom-nav-pad-bottom),env(safe-area-inset-bottom))]"
			>
				<!-- 悬浮 Dock 面板：三端统一规格（鸿蒙 PhoneLayout / Android BottomNav 同口径）——
				     圆角矩形 20（与内容卡同档）、面板高 60、左右缩 14、底部 max(--cst-bottom-nav-pad-bottom=34, 安全区)。
				     面板宽度上限 = --cst-tablet-dock-max（360px，画布 Navigation/Dock 组件口径）：
				     宽度由内容决定，窄屏收缩、宽屏不长（槽位节度 73 见 NavTab）。 -->
				<div
					class="pointer-events-auto flex items-center justify-center w-full max-w-[var(--cst-tablet-dock-max)] rounded-lg border border-border-default/70 bg-surface-island/95 px-1.5 h-[60px] shadow-raised-lg backdrop-blur-xl"
				>
					<!-- Slot 1: 首页 -->
					<NavTab
						label={NAV_ITEMS[0].label}
						isActive={isPrimaryRouteActive(pathname, NAV_ITEMS[0].path)}
						onClick={() => goto(NAV_ITEMS[0].path)}
						Icon={NAV_ITEMS[0].icon}
						iconSize={25}
					/>

					<!-- Slot 2: 附近 -->
					<NavTab
						label={NAV_ITEMS[1].label}
						isActive={isPrimaryRouteActive(pathname, NAV_ITEMS[1].path)}
						onClick={() => goto(NAV_ITEMS[1].path)}
						Icon={NAV_ITEMS[1].icon}
						iconSize={25}
					/>

					<!-- Slot 3: Centre FAB (发布) -->
					<div class="flex items-center justify-center shrink-0 px-1">
						<button
							type="button"
							class="hover-btn scale-btn flex items-center justify-center rounded-full focus-ring select-none size-12 shadow-[0_4px_16px_var(--cst-shadow-accent-soft)] active:scale-95 transition-all duration-rapid"
							style="background:{composer.composerOpen ? 'var(--cst-text-secondary)' : 'var(--cst-accent-default)'};"
							onclick={toggleComposer}
							aria-label={composer.composerOpen ? '关闭' : '发布'}
						>
							{#if composer.composerOpen}
								<X class="size-5 text-text-on-accent" strokeWidth={2.25} />
							{:else}
								<Plus class="size-5.5 text-text-on-accent" strokeWidth={2.25} />
							{/if}
						</button>
					</div>

					<!-- Slot 4: 消息 -->
					<NavTab
						label={NAV_ITEMS[2].label}
						isActive={isPrimaryRouteActive(pathname, NAV_ITEMS[2].path)}
						onClick={() => goto(NAV_ITEMS[2].path)}
						Icon={NAV_ITEMS[2].icon}
						iconSize={25}
						count={unread.chat}
					/>

					<!-- Slot 5: 我的 -->
					<NavTab
						label={NAV_ITEMS[3].label}
						isActive={isPrimaryRouteActive(pathname, NAV_ITEMS[3].path)}
						onClick={() => goto(NAV_ITEMS[3].path)}
						Icon={NAV_ITEMS[3].icon}
						iconSize={25}
					/>
				</div>
			</nav>
		{/if}

		<Dialog.Root open={composer.composerOpen} onOpenChange={(next) => (next ? openComposer() : closeComposer())}>
			<Dialog.Content side="bottom" class="overflow-hidden" style="height:var(--cst-sheet-height-2xl);">
				<CreateSheet onClose={closeComposer} />
			</Dialog.Content>
		</Dialog.Root>
	</div>
</div>
