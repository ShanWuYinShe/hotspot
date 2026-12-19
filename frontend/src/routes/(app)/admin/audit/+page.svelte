<script lang="ts">
	import { adminListAuditLogs } from '@/api';
	import type { AuditAction, AuditLogItem, AuditTargetType } from '@/api/types';
	import { hasAdminPermission } from '@/stores/admin.svelte';
	import { ScrollText } from '@lucide/svelte';
	import EmptyState from '@/components/data-display/EmptyState.svelte';
	import AdminListView from '../shared/AdminListView.svelte';
	import Input from '@/components/forms/Input.svelte';
	import Select from '@/components/forms/Select.svelte';
	import Button from '@/components/ui/button.svelte';
	import { createAdminList } from '../shared/admin-list.svelte';
	import {
		TABLE_WRAP, TABLE, TH, TH_SECONDARY, TH_TABLET_HIDDEN, TR, TD, TD_SECONDARY, TD_TABLET_HIDDEN
	} from '../shared/table';
	import { AUDIT_ACTION_LABELS, AUDIT_TARGET_LABELS } from '../shared/labels';
	import * as Dialog from '@/components/ui/dialog';
	import { goto } from '$app/navigation';
	import { scrollFade } from '@/lib/scroll-fade';
	import { copyText } from '@/lib/clipboard';
	import { showToast } from '@/stores/toast.svelte';
	import { formatDateTime } from '@/lib/utils';

	// 审计日志：动作/目标类型过滤；ip_address 仅 admin.audit.read_ip 权限可见（不足为 null）。
	// R13：动作/目标列改中文标签（英文枚举键保留在 title 与详情弹层），筛选控件与其余模块统一；
	// 筛选条件按「动作+目标 / 操作者 / 时间范围」三组收拢，移动端仍为两列网格。

	const canRead = $derived(hasAdminPermission('admin.audit.read'));
	const canReadIp = $derived(hasAdminPermission('admin.audit.read_ip'));
	// 目标对象直达：审计排查后常需回到用户/群组管理处置，权限不足则不展示跳转入口。
	const canReadUsers = $derived(hasAdminPermission('admin.users.read'));
	const canReadGroups = $derived(hasAdminPermission('admin.groups.read'));

	// 动作筛选下拉：全部 + 按 labels 的顺序（与审计日志动作全集一致）
	const ACTIONS: { value: '' | AuditAction; label: string }[] = [
		{ value: '', label: '全部动作' },
		...Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => ({ value: value as AuditAction, label }))
	];
	const TARGET_TYPES = [
		{ value: '', label: '全部目标' },
		...Object.entries(AUDIT_TARGET_LABELS).map(([value, label]) => ({ value, label }))
	];
	let action = $state('');
	let targetType = $state('');
	// 操作者/时间范围筛选（r59：时效追溯与安全排查高频;spec FetchAuditLogsRequest 全量支持）
	let operatorId = $state('');
	// 详情全文弹层（r59：详情列截断生硬→点击展开完整内容）
	let detailTarget = $state<AuditLogItem | null>(null);
	let startDate = $state('');
	let endDate = $state('');

	const hasFilter = $derived(Boolean(action || targetType || operatorId || startDate || endDate));
	const clearFilters = () => {
		action = '';
		targetType = '';
		operatorId = '';
		startDate = '';
		endDate = '';
	};

	const toIso = (d: string, endOfDay: boolean): string | null => {
		if (!d) return null;
		const dt = new Date(endOfDay ? `${d}T23:59:59` : `${d}T00:00:00`);
		return isNaN(dt.getTime()) ? null : dt.toISOString();
	};

	const list = createAdminList<AuditLogItem>(
		(cursor, limit) =>
			adminListAuditLogs({
				action: (action || null) as AuditAction | null,
				target_type: (targetType || null) as AuditTargetType | null,
				operator_id: operatorId.trim() || null,
				start_time: toIso(startDate, false),
				end_time: toIso(endDate, true),
				pagination: { limit, cursor }
			}),
		() => `${action}|${targetType}|${operatorId}|${startDate}|${endDate}`
	);

	// 审计日志 ID 复制：排障/回传时避免手抄 36 位 audit_<uuid>（对齐 Android 审计详情）。
	const copyLogId = async (logId: string): Promise<void> => {
		if (!logId) {
			showToast('日志 ID 为空，无法复制', 'danger');
			return;
		}
		const copied = await copyText(logId);
		showToast(copied ? '已复制日志 ID' : '复制失败，请手动选择复制', copied ? 'success' : 'danger');
	};

	const detailsText = (d: unknown): string => {
		if (!d || typeof d !== 'object') return '—';
		const { type, ...rest } = d as Record<string, unknown> & { type: string };
		const parts = Object.entries(rest)
			.filter(([, v]) => v !== null && v !== undefined)
			.map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
		return `${type}${parts.length ? ' · ' + parts.join(' · ') : ''}`;
	};
</script>

<svelte:head>
	<title>审计日志 · HotSpot</title>
</svelte:head>

{#if !canRead}
	<EmptyState pageCentered title="无访问权限" description="需要 admin.audit.read 权限" iconTone="accent">
		{#snippet icon()}<ScrollText class="size-8" strokeWidth={1.5} />{/snippet}
	</EmptyState>
{:else}
	<div class="flex flex-col gap-4">
		<!-- 筛选区：移动端两列网格（原为 5 个控件竖向堆叠，实测 241px，把表格推到 y=389，
		     2026-10-29 输入统一 text-md 后控件高度 +3~5px，仍保留网格以免首屏被控件占满）；
		     首屏只剩半张表；全站复审 S4-09）。网格化后同屏可见的控件数不变，仅省竖向空间。
		     日期两件套用 sm:contents 在桌面端还原为父级 flex 的普通子项。 -->
		<div class="grid grid-cols-2 gap-2.5 sm:flex sm:flex-row sm:flex-wrap sm:items-center">
			<Select value={action} onChange={(v) => (action = v)} ariaLabel="动作" density="compact" class="w-full sm:w-auto">
				{#each ACTIONS as a (a.value)}
					<option value={a.value}>{a.label}</option>
				{/each}
			</Select>
			<Select value={targetType} onChange={(v) => (targetType = v)} ariaLabel="目标类型" density="compact" class="w-full sm:w-auto">
				{#each TARGET_TYPES as t (t.value)}
					<option value={t.value}>{t.label}</option>
				{/each}
			</Select>
			<Input
				value={operatorId}
				onChange={(v) => (operatorId = v)}
				placeholder="操作者 user_id…"
				ariaLabel="操作者 ID"
				density="compact"
				class="col-span-2 w-full sm:col-span-1 sm:w-56"
			/>
			<div class="col-span-2 flex items-center gap-2 sm:contents">
				<Input
					value={startDate}
					onChange={(v) => (startDate = v)}
					type="date"
					ariaLabel="开始日期"
					density="compact"
					class="min-w-0 flex-1 sm:flex-none"
				/>
				<span class="shrink-0 text-xxs text-text-secondary sm:self-center">至</span>
				<Input
					value={endDate}
					onChange={(v) => (endDate = v)}
					type="date"
					ariaLabel="结束日期"
					density="compact"
					class="min-w-0 flex-1 sm:flex-none"
				/>
			</div>
			{#if !canReadIp}
				<span class="col-span-2 text-xxs text-text-secondary sm:self-center">IP 字段需 admin.audit.read_ip 权限</span>
			{/if}
			{#if hasFilter}
				<!-- 文字链（内联链接属登记触控例外）；避免伪元素热区覆盖相邻日期输入 -->
				<button type="button" class="link-btn col-span-2 self-center text-xs focus-ring sm:col-span-1" onclick={clearFilters}>清除筛选</button>
			{/if}
		</div>

		<AdminListView
			loading={list.loading}
			error={list.error}
			count={list.count}
			hasMore={list.hasMore}
			loadingMore={list.loadingMore}
			onReload={list.reload}
			onLoadMore={list.loadMore}
			loadingLabel="加载审计日志…"
			emptyTitle="没有匹配的日志"
			emptyDescription="调整动作、操作者或时间范围后再试。"
			emptyIcon={ScrollText}
		>

			<div class={TABLE_WRAP} use:scrollFade>
				<!-- ≥2xl 收紧非首列单元格横向内边距（px-4→px-2），让 8 列（含 IP/设备辅助列）
				     在内容上限 ~1224px 内完整放下，避免宽屏还要横向滚动；首列保持 px-4 的 16px（#7 首列内距判据）。 -->
				<table class={`${TABLE} 2xl:[&_th:not(:first-child)]:px-2 2xl:[&_td:not(:first-child)]:px-2`}>
					<thead>
						<tr>
							<th scope="col" class={TH}>时间</th>
							<th scope="col" class={TH}>操作者</th>
							<th scope="col" class={TH}>动作</th>
							<th scope="col" class={TH}>目标</th>
							<th scope="col" class={TH_TABLET_HIDDEN}>详情</th>
							<!-- IP / 设备属排障辅助列：1536 及以下折叠进「详情」弹层（2xl 展开时 8 列实测
							     1337px > 容器 1268px，仍会横溢），1728 以上恢复常驻列 -->
							<th scope="col" class={`${TH_SECONDARY} max-[1728px]:hidden`}>IP 位置</th>
							{#if canReadIp}<th scope="col" class={`${TH_SECONDARY} max-[1728px]:hidden`}>IP 地址</th>{/if}
							<th scope="col" class={`${TH_SECONDARY} max-[1728px]:hidden`}>设备</th>
						</tr>
					</thead>
					<tbody>
						{#each list.items as log (log.log_id)}
							<tr class={TR}>
								<td class={TD}>{formatDateTime(log.created_at)}</td>
								<td class={TD}>
									{#if log.operator}
										<!-- 点击操作者=按其 user_id 筛选（r59 关联追溯） -->
										<button
											type="button"
											class="link-btn hit-slop-44 py-0.5 focus-ring text-xs"
											title="筛选该操作者的日志"
											onclick={() => (operatorId = log.operator.user_id)}
										>
											{log.operator.nickname}
										</button>
									{:else}
										—
									{/if}
								</td>
								<td class={TD}>
									<!-- 动作列中文优先（英文枚举键保留在 title 供技术核对） -->
									<span class="text-sm text-text-primary" title={log.action}>
										{AUDIT_ACTION_LABELS[log.action] ?? log.action}
									</span>
								</td>
								<td class={TD}>
									<span class="text-xs text-text-secondary">{AUDIT_TARGET_LABELS[log.target_type] ?? log.target_type}</span>
									{#if log.target_name}<span class="ml-1">{log.target_name}</span>{:else}<span class="ml-1 font-mono text-xs text-text-secondary">{log.target_id}</span>{/if}
								</td>
								<td class={TD_TABLET_HIDDEN}>
									<!-- 截断 + 点击弹窗看全文（r59：生硬截断→可展开） -->
									<button
										type="button"
										class="link-btn hit-slop-44 max-w-72 truncate py-0.5 text-left focus-ring"
										title={detailsText(log.details)}
										onclick={() => (detailTarget = log)}
									>
										{detailsText(log.details)}
									</button>
								</td>
								<td class={`${TD_SECONDARY} max-[1728px]:hidden`}>{log.ip_location ?? '—'}</td>
								{#if canReadIp}<td class={`${TD_SECONDARY} max-[1728px]:hidden`}>{log.ip_address ?? '—'}</td>{/if}
								<td class={`${TD_SECONDARY} max-[1728px]:hidden`}>{log.device_summary ?? '—'}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</AdminListView>
	</div>
{/if}

<!-- 详情全文弹层（r59：详情列截断→点击展开完整内容） -->
<Dialog.Root
	open={detailTarget !== null}
	onOpenChange={(next) => (next ? undefined : (detailTarget = null))}
>
	<Dialog.Content class="max-w-120 p-0" aria-label="审计详情">
		<div class="px-5 pt-6 pb-5">
			<Dialog.Title class="text-lg font-semibold tracking-title text-text-primary">
				{detailTarget ? `${AUDIT_ACTION_LABELS[detailTarget.action] ?? detailTarget.action} · ${formatDateTime(detailTarget.created_at)}` : ''}
			</Dialog.Title>
			{#if detailTarget?.operator}
				<p class="mt-1 text-xs text-text-secondary">操作者：{detailTarget.operator.nickname}（{detailTarget.operator.user_id}）</p>
			{/if}
			<!-- 窄桌面（≤1440）折叠进本弹层的排障字段 -->
			<div class="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
				<p class="flex gap-2">
					<span class="shrink-0 text-text-secondary">IP 位置</span>
					<span class="min-w-0 text-text-primary">{detailTarget?.ip_location ?? '—'}</span>
				</p>
				<p class="flex gap-2">
					<span class="shrink-0 text-text-secondary">设备</span>
					<span class="min-w-0 text-text-primary">{detailTarget?.device_summary ?? '—'}</span>
				</p>
				{#if canReadIp}
					<p class="flex gap-2">
						<span class="shrink-0 text-text-secondary">IP 地址</span>
						<span class="min-w-0 font-mono text-text-primary">{detailTarget?.ip_address ?? '—'}</span>
					</p>
				{/if}
			</div>
			<pre class="mt-4 max-h-96 overflow-auto rounded-md bg-surface-subtle p-3 font-mono text-xxs leading-relaxed whitespace-pre-wrap break-all text-text-secondary">{detailTarget ? JSON.stringify(detailTarget.details, null, 2) : ''}</pre>
		</div>
		<div class="flex justify-end gap-2 border-t border-border-default px-5 py-3">
			<Button type="button" variant="secondary" size="md" onclick={() => void copyLogId(detailTarget?.log_id ?? '')}>复制日志 ID</Button>
			{#if detailTarget?.target_type === 'user' && detailTarget.target_id && canReadUsers}
				<Button
					type="button"
					variant="secondary"
					size="md"
					onclick={() => {
						const target = detailTarget;
						if (target) void goto('/admin/users?q=' + encodeURIComponent(target.target_id) + '&field=user_id');
					}}>查看用户</Button
				>
			{/if}
			{#if detailTarget?.target_type === 'group' && detailTarget.target_id && canReadGroups}
				<Button
					type="button"
					variant="secondary"
					size="md"
					onclick={() => {
						const target = detailTarget;
						// 群组管理仅支持按名称搜索：优先用审计目标名称，缺失时退回 ID（可能查不到，属预期）
						if (target) void goto('/admin/groups?q=' + encodeURIComponent(target.target_name || target.target_id));
					}}>查看群组</Button
				>
			{/if}
			<Button type="button" variant="secondary" size="md" onclick={() => (detailTarget = null)}>关闭</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>
