<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { platform } from '@/stores/platform.svelte';
	import { auth } from '@/stores/auth.svelte';
	import { admin, ensureAdminLoaded, hasAdminPermission } from '@/stores/admin.svelte';
	import { adminListReports } from '@/api';
	import PageHeader from '@/components/layout/page/PageHeader.svelte';
	import Button from '@/components/ui/button.svelte';
	import StandardPageLayout from '@/components/layout/page/StandardPageLayout.svelte';
	import TabBar from '@/components/navigation/TabBar.svelte';
	import InlineLoading from '@/components/data-display/InlineLoading.svelte';
	import EmptyState from '@/components/data-display/EmptyState.svelte';
	import NeedsAuthNotice from '@/components/auth/NeedsAuthNotice.svelte';
	import { Shield } from '@lucide/svelte';
	import { ROUTES } from '@/lib/routes';
	import { smartBack } from '@/lib/smart-back';

	// 平台管理后台布局（/admin）：统一守卫（登录 → rbac/me 权限）+ 模块导航。
	// 非平台管理员（10200 not_admin）在此收敛为无权限空态，模块页不再各自判 admin。
	// 入口：桌面侧栏条件区块（对齐鸿蒙端 AdminOverviewPage「桌面侧边栏可进入」的预期）。

	let { children }: { children: Snippet } = $props();

	const device = $derived(platform.platform);

	$effect(() => {
		if (auth.status === 'authenticated') ensureAdminLoaded();
	});

	// 举报 Tab 计数（第二轮审查 r89：切换子页不丢待办感知）：与概览卡同源 reports/fetch total
	let pendingReports = $state<number | null>(null);
	$effect(() => {
		if (auth.status !== 'authenticated' || !admin.isAdmin || !hasAdminPermission('admin.reports.read')) return;
		void adminListReports({ status: 'pending', target_type: null, pagination: { limit: 1 } })
			.then((res) => {
				if (res.code === 0 && res.data) pendingReports = res.data.total;
			})
			.catch(() => {});
	});

	const MODULES = [
		{ id: 'overview', label: '概览', href: ROUTES.admin },
		{ id: 'stats', label: '地理统计', href: `${ROUTES.admin}/stats` },
		{ id: 'users', label: '用户', href: `${ROUTES.admin}/users` },
		{ id: 'groups', label: '群组', href: `${ROUTES.admin}/groups` },
		{ id: 'reports', label: '举报', href: `${ROUTES.admin}/reports` },
		{ id: 'tags', label: '标签', href: `${ROUTES.admin}/tags` },
		{ id: 'announcements', label: '公告', href: `${ROUTES.admin}/announcements` },
		{ id: 'rbac', label: '角色权限', href: `${ROUTES.admin}/rbac` },
		{ id: 'audit', label: '审计日志', href: `${ROUTES.admin}/audit` },
		{ id: 'config', label: '系统配置', href: `${ROUTES.admin}/config` },
		{ id: 'traffic', label: '流量统计', href: `${ROUTES.admin}/traffic` }
	];

	const pathname = $derived(page.url.pathname);
	// 按 URL 第二段精确匹配模块，避免 /admin/users 被 /admin 前缀误命中为「概览」
	const activeId = $derived((pathname.split('/').filter(Boolean)[1] ?? 'overview') || 'overview');

	// 页头 h1 用模块名（概览仍是「管理后台」）：读屏/路由焦点播报依赖 h1，
	// 10 个子页若共用「管理后台」则每次切页都播报同一标题、无法区分所在模块。
	// 取名与各页 <title> 保持同一套术语。
	const MODULE_HEADINGS: Record<string, string> = {
		overview: '管理后台',
		stats: '地理统计',
		traffic: '流量统计',
		users: '用户管理',
		groups: '群组管理',
		reports: '举报裁决',
		tags: '标签管理',
		announcements: '系统公告',
		rbac: '角色权限',
		audit: '审计日志',
		config: '系统配置'
	};
	const pageTitle = $derived(MODULE_HEADINGS[activeId] ?? '管理后台');

	// 无权限（未登录/校验中/非管理员）时不得渲染「平台管理」语境与后台工具：
	// 头部标题回落到中性「管理后台」，meta 说明当前门槛；模块导航/返回概览仅管理员可见。
	// 修复点：此前非管理员打开 /admin/xxx 仍显示 island「用户管理 / 平台管理」+「返回概览」，
	// 与正文「无访问权限」空态自相矛盾。
	const adminAccess = $derived(auth.status === 'authenticated' && admin.loaded && admin.isAdmin);
	const headerTitle = $derived(adminAccess ? pageTitle : '管理后台');
	const headerMeta = $derived(
		adminAccess
			? '平台管理'
			: auth.status !== 'authenticated'
				? '需要登录'
				: !admin.loaded
					? '权限校验中'
					: '需要管理员权限'
	);
</script>

<StandardPageLayout contentMaxWidth="var(--cst-content-breath)" contentClassName="pt-4 pb-6 max-sm:pb-[max(12px,env(safe-area-inset-bottom,12px))]">
	{#snippet header()}
		<!-- 岛 meta 收短为「平台管理」：完整 subtitle 含括号说明，进岛后会把 448px 岛挤满被截断；
		     模块名已在 title，meta 只承担「这块是后台」的语境。 -->
		<PageHeader
			variant="integrated"
			maxWidth="var(--cst-content-breath)"
			title={headerTitle}
			subtitle={headerMeta}
			islandMeta={headerMeta}
			titleSize={device === 'desktop' ? 'xl' : '2xl'}
			onBack={() => smartBack()}
		>
			{#snippet islandIcon()}
				<Shield class="size-3.5 text-accent-default" strokeWidth={1.75} />
			{/snippet}
			{#snippet islandTrailing()}
				<!-- 岛内行动区（≤2 控件）：子模块滚动后给「返回概览」出口，概览页不重复提供 -->
				{#if adminAccess && activeId !== 'overview'}
					<Button type="button" variant="soft" size="sm" shape="pill" class="h-6.5 px-2.5 text-xs" onclick={() => void goto(ROUTES.admin)}>
						返回概览
					</Button>
				{/if}
			{/snippet}
			{#snippet islandExpanded()}
				<!-- 桌面岛面板是模块导航的唯一常驻入口：10 项一屏放不下 → 面板内两行网格（5×2）。
				     不用 below 默认展开片段：它会与 IslandCapsule 外壳的统一 footer 重复一份控制条。 -->
				{#if adminAccess}
					<div class="flex flex-col gap-2.5">
						<div class="flex items-center justify-between text-xs">
							<span class="font-medium text-text-primary">管理模块</span>
							<span class="text-xxs text-text-secondary">共 {MODULES.length} 个模块</span>
						</div>
						<TabBar
							items={MODULES.map((m) => ({ id: m.id, label: m.label, count: m.id === 'reports' && pendingReports ? pendingReports : undefined }))}
							value={activeId}
							onChange={(id) => {
								const target = MODULES.find((m) => m.id === id);
								if (target && target.href !== pathname) void goto(target.href);
							}}
							class="flex-wrap gap-1.5"
						/>
					</div>
				{/if}
			{/snippet}
			{#snippet below()}
				{#if adminAccess}
					<div class="mt-3" role="group" aria-label="管理模块导航">
						<TabBar
							items={MODULES.map((m) => ({ id: m.id, label: m.label, count: m.id === 'reports' && pendingReports ? pendingReports : undefined }))}
							value={activeId}
							onChange={(id) => {
								const target = MODULES.find((m) => m.id === id);
								if (target && target.href !== pathname) void goto(target.href);
							}}
							class="flex-wrap gap-1.5"
						/>
					</div>
				{/if}
			{/snippet}
		</PageHeader>
	{/snippet}

	{#if auth.status === 'loading'}
		<InlineLoading label="加载登录状态…" />
	{:else if auth.status !== 'authenticated'}
		<!-- 访客态：统一 NeedsAuthNotice（R13 访客引导面板），admin 语境下不堆价值点，只说明门槛 -->
		<NeedsAuthNotice
			title="登录后访问"
			description="平台管理后台仅对平台管理员开放。登录后若无权限，请联系超级管理员授予角色。"
			secondaryLabel="返回首页"
		/>
	{:else if !admin.loaded}
		<InlineLoading label="校验平台管理员权限…" />
	{:else if !admin.isAdmin}
		<!-- 平台级无权限空态：图标软底 + spotlight，交代「为什么看不到」与下一步动作 -->
		<EmptyState
			pageCentered
			title="无访问权限"
			description="当前账号不是平台管理员。如需管理权限，请联系超级管理员授予角色。"
			iconTone="accent"
			spotlight
		>
			{#snippet icon()}
				<Shield class="size-8" strokeWidth={1.5} />
			{/snippet}
		</EmptyState>
	{:else}
		{@render children()}
	{/if}
</StandardPageLayout>
