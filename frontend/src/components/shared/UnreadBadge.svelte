<script lang="ts">
	// UnreadBadge — 全局未读数气泡（导航图标/侧栏项/底部 Tab 消费）。
	// 契约：紧凑型徽标（AGENTS.md「徽标与标签」）inline-flex items-center
	// justify-center leading-none + h-5 px-2 + text-xxs；计数 99+ 截断，
	// tabular-nums 防数字跳动，max 99 后不再增长宽度。
	// 颜色走 accent 实底（对齐 ChatListItem 未读徽章既有视觉：bg-accent-default
	// + text-text-on-accent）。
	// C124：新增 dock 档（16 高小胶囊）——Dock 图标右缘外挂、与图标主体零重叠，
	// 宽度上限 max-w-6（24），保证「99+」不越出 73 槽位、不压相邻槽位图标。

	let {
		count,
		max = 99,
		/** accent = 深色实底（默认）；inverse = 选中/深底行上反色（消息列表选中态） */
		variant = 'accent',
		/** default = 20 高常规徽标；dock = 16 高小胶囊（Dock 图标右缘外挂） */
		size = 'default'
	}: { count: number; max?: number; variant?: 'accent' | 'inverse'; size?: 'default' | 'dock' } = $props();

	const display = $derived(count > max ? `${max}+` : String(count));
	const tone = $derived(
		variant === 'inverse' ? 'bg-text-on-accent text-accent-default' : 'bg-accent-default text-text-on-accent'
	);
	// 尺寸档整串（C73 canonical default 档逐字保持不变——ActionIconButton 契约测试按
	// 连续子串断言，拆成子串拼接会打断连续性；dock 档同结构换 16 高 / 限宽 24 / 横 4）。
	const sizeClass = $derived(
		size === 'dock'
			? 'h-4 min-w-4 max-w-6 items-center justify-center rounded-full px-1 text-xxs font-semibold leading-none tabular-nums'
			: 'h-5 min-w-5 items-center justify-center rounded-full px-2 text-xxs font-semibold leading-none tabular-nums'
	);
</script>

{#if count > 0}
	<span
		class="inline-flex {sizeClass} {tone}"
		>{display}</span
	>
{/if}
