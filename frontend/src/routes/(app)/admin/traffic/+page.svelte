<script lang="ts">
	import { adminStatsTraffic } from '@/api';
	import type { AdminTrafficStatsResponse } from '@/api/types';
	import { hasAdminPermission } from '@/stores/admin.svelte';
	import { platform } from '@/stores/platform.svelte';
	import { Activity, Eye, TrendingUp, Users } from '@lucide/svelte';
	import EmptyState from '@/components/data-display/EmptyState.svelte';
	import InlineLoading from '@/components/data-display/InlineLoading.svelte';
	import LoadError from '@/components/data-display/LoadError.svelte';
	import MetricRow from '@/components/data-display/MetricRow.svelte';
	import SectionHead from '@/components/home/SectionHead.svelte';
	import TabBar from '@/components/navigation/TabBar.svelte';
	import { TABLE_WRAP, TABLE, TH, TH_NUM, TR, TD, TD_NUM } from '../shared/table';

	// 流量统计：分时段 PV/UV + 热门页面（spec api_spec_admin.md「流量统计」）。
	// 采集来自 Web 匿名上报（/public/v1/traffic/collect），管理端只看聚合快照。
	const canRead = $derived(hasAdminPermission('admin.stats.read'));
	const device = $derived(platform.platform);

	const RANGES = [
		{ id: '24h' as const, label: '24 小时' },
		{ id: '7d' as const, label: '近 7 天' },
		{ id: '30d' as const, label: '近 30 天' }
	];

	let range = $state<'24h' | '7d' | '30d'>('24h');
	let data = $state<AdminTrafficStatsResponse | null>(null);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let reloadKey = $state(0);

	$effect(() => {
		void range;
		void reloadKey;
		let cancelled = false;
		loading = true;
		error = null;
		void adminStatsTraffic({ range })
			.then((res) => {
				if (cancelled) return;
				if (res.code === 0 && res.data) {
					data = res.data;
				} else {
					data = null;
					error = res.message ?? '加载失败';
				}
			})
			.catch(() => {
				if (!cancelled) {
					data = null;
					error = '网络错误，请稍后重试';
				}
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});
		return () => {
			cancelled = true;
		};
	});

	const fmt = (n: number): string => n.toLocaleString('zh-CN');
	const perVisitor = $derived.by(() => {
		if (!data || data.totals.uv === 0) return '—';
		return (data.totals.pv / data.totals.uv).toFixed(1);
	});
	const maxPV = $derived(Math.max(1, ...(data?.series ?? []).map((p) => p.pv)));
	const labelStep = $derived.by(() => {
		const n = data?.series.length ?? 0;
		if (n <= 10) return 1;
		return Math.ceil(n / (device === 'mobile' ? 6 : 16));
	});
	const bucketLabel = (iso: string): string => {
		const d = new Date(iso);
		const parts = new Intl.DateTimeFormat('zh-CN', {
			timeZone: 'Asia/Shanghai',
			month: 'numeric',
			day: 'numeric',
			hour: data?.bucket === 'hour' ? '2-digit' : undefined,
			hour12: false
		}).formatToParts(d);
		const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
		return data?.bucket === 'hour' ? `${get('month')}/${get('day')} ${get('hour')}:00` : `${get('month')}/${get('day')}`;
	};
</script>

<svelte:head>
	<title>流量统计 · HotSpot</title>
</svelte:head>

{#if !canRead}
	<EmptyState pageCentered title="无访问权限" description="需要 admin.stats.read 权限" iconTone="accent">
		{#snippet icon()}<Activity class="size-7" strokeWidth={1.5} />{/snippet}
	</EmptyState>
{:else}
	<div class="flex w-full flex-col gap-6">
		<section aria-label="时间范围" class="flex flex-col gap-3">
			<SectionHead title="网站流量" subtitle="匿名聚合 · 不关联账号身份" icon={Activity} />
			<TabBar items={RANGES} value={range} onChange={(id) => (range = id as typeof range)} class="flex-wrap gap-1.5" />
		</section>

		{#if error}
			<LoadError message={error} onRetry={() => (reloadKey += 1)} />
		{:else if loading && !data}
			<InlineLoading label="统计中…" />
		{:else if data}
			<section aria-label="流量指标" class="flex flex-col gap-3">
				<div class="rounded-lg bg-surface-island p-4 shadow-xs">
					<MetricRow
						variant="strip"
						items={[
							{ label: '浏览量 PV', value: fmt(data.totals.pv), tone: 'accent' },
							{ label: '访客 UV', value: fmt(data.totals.uv) },
							{ label: '人均浏览', value: perVisitor }
						]}
					/>
				</div>
			</section>

			<section aria-label="流量趋势" class="flex flex-col gap-3">
				<SectionHead title={data.bucket === 'hour' ? '按小时' : '按天'} subtitle="PV / UV 分时段" icon={TrendingUp} />
				<div class="rounded-lg bg-surface-island p-4 shadow-xs">
					{#if data.totals.pv === 0}
						<p class="py-8 text-center text-xs text-text-secondary">该时段暂无流量</p>
					{:else}
						<div class="mb-3 flex items-center gap-4 text-xxs text-text-secondary">
							<span class="flex items-center gap-1"><span class="size-2 rounded-sm bg-accent-default"></span>PV</span>
							<span class="flex items-center gap-1"><span class="size-2 rounded-sm bg-text-secondary"></span>UV</span>
						</div>
						<div class="mx-auto flex w-full items-end gap-1" role="img" aria-label="流量柱状图" style="max-width: min(100%, calc({data.series.length} * var(--cst-chart-band-step)));">
							{#each data.series as p, i (p.bucket)}
								{@const hPV = Math.round((p.pv / maxPV) * 100)}
								{@const hUV = Math.round((p.uv / maxPV) * 100)}
								<div class="min-w-0 flex-1 flex flex-col items-center gap-1">
									<div class="flex w-full items-end justify-center gap-0.5" style="height: var(--cst-chart-plot-height);">
										{#if p.pv > 0}
											<div class="w-1/2 max-w-3 rounded-t-sm bg-accent-default" style="height: {Math.max(4, hPV)}%;" title="{bucketLabel(p.bucket)}：PV {p.pv}"></div>
										{:else}
											<div class="h-0.5 w-1/2 max-w-3 rounded-full bg-border-strong" aria-hidden="true"></div>
										{/if}
										{#if p.uv > 0}
											<div class="w-1/2 max-w-3 rounded-t-sm bg-text-secondary" style="height: {Math.max(4, hUV)}%;" title="{bucketLabel(p.bucket)}：UV {p.uv}"></div>
										{:else}
											<div class="h-0.5 w-1/2 max-w-3 rounded-full bg-border-strong" aria-hidden="true"></div>
										{/if}
									</div>
									{#if i % labelStep === 0}
										<span class="text-xxs text-text-secondary">{bucketLabel(p.bucket)}</span>
									{:else}
										<span class="invisible text-xxs" aria-hidden="true">·</span>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
				</div>
			</section>

			<section aria-label="热门页面" class="flex flex-col gap-3">
				<SectionHead title="热门页面" subtitle="按浏览量排序 · Top 10" icon={Eye} />
				{#if data.top_pages.length === 0}
					<p class="rounded-lg bg-surface-island p-6 text-center text-xs text-text-secondary shadow-xs">该时段暂无页面访问</p>
				{:else}
					<div class={TABLE_WRAP}>
						<table class={TABLE}>
							<thead>
								<tr>
									<th class={TH}>页面</th>
									<th class={TH_NUM}>PV</th>
									<th class={TH_NUM}>UV</th>
								</tr>
							</thead>
							<tbody>
								{#each data.top_pages as page (page.path)}
									<tr class={TR}>
										<td class={TD}><span class="truncate">{page.path}</span></td>
										<td class={TD_NUM}>{fmt(page.pv)}</td>
										<td class={TD_NUM}>{fmt(page.uv)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</section>
		{/if}
	</div>
{/if}
