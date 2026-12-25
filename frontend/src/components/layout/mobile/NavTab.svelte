<script lang="ts">
	import type { Component } from 'svelte';
	import { cn } from '@/lib/utils';
	import UnreadBadge from '@/components/shared/UnreadBadge.svelte';

	// 移动/平板底部悬浮孤岛导航项（Floating Dock Tab）：
	// - flex-1 等分「已被内容封顶」的 Dock 面板宽度：面板宽度上限 360px（--cst-tablet-dock-max），
	//   内含 4 个导航槽位 + FAB 块 56 → 每槽位 73px（= (360 − 面板内距 12 − 56) ÷ 4，与画布
	//   Navigation/Dock 组件、鸿蒙/Android 刻度一致）。槽位节度固定，不随屏幕变宽而拉长；
	//   窄屏时面板整体收缩，槽位等分缩小（min-w-0 允许压缩，不换行、不裁字）。
	//   实测槽位宽：320px 视口 56px / 360px 视口 66px / 390px 及以上 73px（触控热区恒 ≥44px）。
	// - 高度填满 Dock 面板内高（面板 60 = 描边 1 + 内距 6 + 内容 58），
	//   本身不再加纵向内距——三端统一规格：面板高度由容器固定，图标 + 文字 + 指示条整体垂直居中
	//   （C124 节奏：上 6 + 图标 24 + 5 + 标签 12 + 5 + 指示条 3 + 下 6 = 60）
	// - 触控热区充实稳健（触控高度 ≥44px）
	// - 纯净优雅的 Content-First 选中态：
	//   * 废除沉重方正的背景方块/圆圈贴片，保持悬浮 Dock 通透呼吸感
	//   * 选中项图标与文字统一为高凝聚力品牌主色 text-accent-default
	//   * C124：取消 scale-110 放大——选中只靠「主色 + 描边 2.25 加粗 + 指示条」表达；
	//     图标尺寸三端恒定 24（Android Dimens.iconMd / 鸿蒙 ICON_SIZE_MD），选中不再忽大忽小
	//   * 底部精致水平微胶囊指示条（h-0.75 w-3.5 rounded-full bg-accent-default），切换时平滑淡入展开
	// - count：可选未读数气泡，C124 改为 16 高小胶囊「外挂图标右缘外侧」——与图标主体零重叠，
	//   宽度上限 24（「99+」不越 73 槽位）

	let {
		label,
		isActive,
		onClick,
		Icon,
		iconSize = 24,
		count = 0
	}: {
		label: string;
		isActive: boolean;
		onClick: () => void;
		Icon: Component;
		/** 图标尺寸 px（三端统一基准 24px/dp/vp，Android Dimens.iconMd / 鸿蒙 ICON_SIZE_MD） */
		iconSize?: number;
		count?: number;
	} = $props();
</script>

<button
	type="button"
	class="nav-tab group relative flex h-full flex-1 min-w-0 items-center justify-center select-none focus-ring transition-transform active:scale-95 duration-rapid"
	aria-label={label}
	aria-current={isActive ? 'page' : undefined}
	onclick={onClick}
>
	<div
		class="relative flex flex-col items-center justify-center gap-1.25 rounded-xl px-2 sm:px-3 transition-colors duration-standard hover:bg-surface-primary/40"
	>
		<!-- 图标区 -->
		<span class="relative flex items-center justify-center">
			<Icon
				style="width:{iconSize / 16}rem;height:{iconSize / 16}rem;"
				class={cn(
					'transition-all duration-snappy',
					isActive
						? 'scale-100 text-accent-default'
						: 'scale-100 text-text-secondary group-hover:text-text-primary'
				)}
				strokeWidth={isActive ? 2.25 : 2}
			/>
			{#if count > 0}
				<!-- C124：角标外挂图标右缘外侧（left-full + ml-0.5），与图标主体零重叠 -->
				<span class="absolute left-full top-0 ml-0.5">
					<UnreadBadge {count} size="dock" />
				</span>
			{/if}
		</span>

		<!-- 文字区 -->
		<span
			class={cn(
				'text-xs leading-none tracking-tight transition-colors duration-standard',
				isActive
					? 'font-semibold text-accent-default'
					: 'font-medium text-text-secondary group-hover:text-text-primary'
			)}
		>
			{label}
		</span>

		<!-- 底部精致微胶囊指示条（占位防抖动，选中时平滑呼吸展开） -->
		<span
			data-nav-indicator
			class={cn(
				'h-0.75 w-3.5 rounded-full bg-accent-default shadow-[0_1px_4px_var(--cst-shadow-accent-soft)] transition-all duration-snappy',
				isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-50 pointer-events-none'
			)}
			aria-hidden="true"
		></span>
	</div>
</button>
