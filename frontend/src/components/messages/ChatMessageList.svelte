<script lang="ts">
	import { ArrowDown, MessageCircle } from '@lucide/svelte';
	import { fly } from 'svelte/transition';
	import { contentFade, motionDuration } from '@/lib/motion';
	import EmptyState from '@/components/data-display/EmptyState.svelte';
	import LoadError from '@/components/data-display/LoadError.svelte';
	import InlineLoading from '@/components/data-display/InlineLoading.svelte';
	import ListEnd from '@/components/data-display/ListEnd.svelte';
	import ChatColumn from '@/components/messages/ChatColumn.svelte';
	import MessageBubble from '@/components/messages/MessageBubble.svelte';
	import ChatDatePill from '@/components/messages/ChatDatePill.svelte';
	import { inRecallWindow, type ChatController, type ChatMessage } from '@/lib/chat.svelte';
	import { prefersReducedMotion } from '@/lib/motion';
	import { tick } from 'svelte';

	// ChatMessageList —— 私聊/群聊共享的消息区（加载/错误/空态 + 日期分组气泡）。
	// 视图差异仅 canRecall 判定（群聊管理员可撤回他人消息），由 props 注入。

	// 消息列宽度与页头/输入栏同轴：统一由 ChatColumn 提供（禁止本文件再写 max-w-*）。

	let {
		chat,
		canRecall,
		showSenderNames = false,
		onReport,
		onImageClick,
		errorText = '消息加载失败，请检查网络后重试'
	}: {
		chat: ChatController;
		canRecall: (msg: ChatMessage) => boolean;
		/** 群聊= true：incoming 气泡上方显示发送者昵称 */
		showSenderNames?: boolean;
		/** 收到消息的举报入口（reports/create target_type='message'）；缺省不渲染 */
		onReport?: (messageId: string) => void;
		/** 图片消息点击（聊天页打开 ImageViewer）；缺省时图片不可点 */
		onImageClick?: (url: string) => void;
		/** 加载失败文案；群聊可注入「未加入该群」等权限语义（默认网络失败） */
		errorText?: string;
	} = $props();

	// 「没有更多了」只在真正有意义时出现（R16 降噪）：
	// 首屏一次就返回全部消息（next_cursor=null）说明这个会话从未分页，顶部再写一句
	// 「没有更多了」只是噪声（用户实测「很怪」）；只有历史确实翻过页、翻到耗尽后，
	// 收尾提示才有信息量。切换会话（loading / messages 清空）时重置。
	let everPaginated = $state(false);

	/** 点消息区空白/气泡时收起移动端软键盘（按钮/链接等可交互元素不处理，避免抢事件）。 */
	function dismissKeyboardOnBlankTap(event: PointerEvent) {
		const target = event.target as HTMLElement | null;
		if (target?.closest('button, a, input, textarea, select, [contenteditable="true"], [role="button"]')) return;
		const active = document.activeElement as HTMLElement | null;
		if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) active.blur();
	}
	$effect(() => {
		if (chat.loading || chat.messages.length === 0) everPaginated = false;
		else if (chat.hasMore) everPaginated = true;
	});

	// 渲染守卫（审计 P1-3）：后端/历史数据里存在 content 为空串的消息，直接渲染会得到一个
	// 只剩时间戳的「空气泡」，看起来像渲染失败。保留撤回消息（渲染为「消息已撤回」）与
	// 文本为空但带图片 URL 的图片消息（imageUrl 存在时由 MessageBubble 渲染图片），
	// 其余 text 为空白的不生成气泡；空出来的日期分节一并收起，避免出现只有日期标签的孤儿分节。
	// 只影响渲染层：分页/未读/已读回执仍由 chat controller 维护。
	const visibleGroups = $derived(
		chat.dateGroups
			.map((group) => ({
				...group,
				messages: group.messages.filter(
					(msg) =>
						msg.recalled ||
						(msg.text ?? '').trim().length > 0 ||
						Boolean(msg.imageUrl || msg.videoUrl || msg.audioUrl || msg.fileUrl)
				)
			}))
			.filter((group) => group.messages.length > 0)
	);

	// 入场语义（P1-2）：整列/每条气泡的静态 animate-fade-in 会让人一进会话就播 N 条淡入
	// （30 条历史 = 30 个动画），且历史上不该有入场。这里只给「实时到达」的那一条播一次
	// enterOnce：首屏/切会话的历史消息整体登记、不播；会话切换由 chat.loading 的
	// true→false 批次识别（加载中重置基线）。reduced-motion 由 enterOnce 内部跳过。
	let knownIds = new Set<string>();
	let initDone = false;
	let wasLoading = false;
	let freshId = $state('');
	$effect(() => {
		const loading = chat.loading;
		const ids = visibleGroups.flatMap((group) => group.messages.map((msg) => msg.id));
		if (!initDone) {
			if (loading) return; // 首屏加载中：等历史到达后整体登记
			knownIds = new Set(ids);
			initDone = true;
			wasLoading = false;
			return;
		}
		if (loading) {
			knownIds = new Set(ids);
			wasLoading = true;
			freshId = '';
			return;
		}
		if (wasLoading) {
			knownIds = new Set(ids);
			wasLoading = false;
			freshId = '';
			return;
		}
		const added = ids.filter((id) => !knownIds.has(id));
		knownIds = new Set(ids);
		if (added.length > 0) freshId = added[added.length - 1];
	});
	// 引用块跳转（Round 51）：气泡根节点带 data-message-id，滚到视口中央并短暂高亮；
	// 目标不在当前已加载分页时给出可读提示（历史在服务端，需要上滑分页后再试）。
	let jumpError = $state('');
	let jumpErrorTimer: ReturnType<typeof setTimeout> | null = null;
	// 自动补拉达到单次上限仍没命中时记住目标 id：toast 升级为「继续加载」入口，
	// 由用户决定是否再补 10 页（超长历史不无限拉取，避免一次点击拉几百页）。
	let jumpMoreId = $state('');
	function findByMessageId(id: string): HTMLElement | null {
		return document.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(id)}"]`);
	}

	/**
	 * 跳转到引用目标：目标可能在更早的分页里——先最多自动补拉 10 页（每页 50），
	 * 命中后滚到视口中央并高亮；仍找不到再提示（避免用户手动翻几十页）。
	 */
	let jumping = $state(false);
	async function jumpToMessage(id: string, extraPages = 0) {
		if (jumping) return;
		jumping = true;
		jumpMoreId = '';
		try {
			let el = findByMessageId(id);
			let pages = 0;
			const maxPages = 10 + extraPages;
			while (!el && chat.hasMore && pages < maxPages) {
				await chat.loadMore();
				await tick();
				el = findByMessageId(id);
				pages += 1;
			}
			if (!el) {
				if (jumpErrorTimer) clearTimeout(jumpErrorTimer);
				if (chat.hasMore) {
					jumpMoreId = id;
					jumpError = '目标消息在更早的分页里';
				} else {
					jumpMoreId = '';
					jumpError = '没找到原消息，可能已被删除或不在当前会话';
					jumpErrorTimer = setTimeout(() => (jumpError = ''), 2600);
				}
				return;
			}
			jumpMoreId = '';
			// 远距离（>2 屏）跳转用 instant：跨分页补拉后 smooth 动画会与列表锚定互相打断，
			// 导致目标停在视口外；近距离仍用 smooth 保留过渡感。
			const viewport = chat.scrollEl?.getBoundingClientRect();
			const targetRect = el.getBoundingClientRect();
			const far = viewport ? Math.abs(targetRect.top - viewport.top) > viewport.height * 2 : false;
			const behavior: ScrollBehavior = far || prefersReducedMotion() ? 'auto' : 'smooth';
			// 分页补拉后列表的滚动锚定 effect 可能在本帧末尾回写 scrollTop，单次 scrollIntoView
			// 会被覆盖；下一帧再补一次，保证目标最终落在视口中央。
			el.scrollIntoView({ block: 'center', behavior });
			requestAnimationFrame(() => el.scrollIntoView({ block: 'center', behavior }));
			el.classList.add('chat-jump-flash');
			setTimeout(() => el.classList.remove('chat-jump-flash'), 1600);
		} finally {
			jumping = false;
		}
	}

	/** 用户确认继续：再补 10 页（重复点击可继续），命中后滚动并高亮。 */
	function continueJump() {
		const id = jumpMoreId;
		if (!id) return;
		jumpMoreId = '';
		jumpError = '';
		void jumpToMessage(id, 10);
	}

</script>

<ChatColumn class="relative flex min-h-0 flex-1 flex-col">
	<!-- 消息区是独立滚动容器（Round 10：分页 prepend 保视口） -->
	<!-- 容器保留唯一一条入场淡入（contentFade：仅「显示过加载态 → 内容到达」时播 110ms，
	     首屏缓存命中/无加载态不播）；气泡自身不再单独入场。 -->
	<div
		bind:this={chat.scrollEl}
		onscroll={chat.handleScroll}
		onpointerdown={dismissKeyboardOnBlankTap}
		use:contentFade={chat.loading}
		class="min-h-0 flex-1 overflow-y-auto no-scrollbar"
		style="overscroll-behavior:contain;"
	>
		{#if chat.loading}
			<!-- 加载态统一 InlineLoading（全站三态标配，不再自绘 spinner） -->
			<InlineLoading label="加载消息…" class="h-full justify-center" />
		{:else if chat.loadError}
			<!-- 错误态统一 LoadError（与全站一致），不再各页手搓文案 + 按钮 -->
			<LoadError message={errorText} onRetry={() => void chat.reload()} class="h-full" />
		{:else if visibleGroups.length === 0}
			<!-- 空会话（含「全部消息内容为空」的脏数据场景）：统一 EmptyState 空态 -->
			<EmptyState class="h-full" title="还没有消息" description="打个招呼，开始这段对话吧" bare>
				{#snippet icon()}
					<!-- bare 空态裸图标 24px + text-secondary + opacity-50（对齐鸿蒙 ICON_SIZE_MD=24 / OPACITY.MUTED=0.5，style skill 已登记口径） -->
					<MessageCircle class="size-6 text-text-secondary opacity-50" strokeWidth={1.5} aria-hidden="true" />
				{/snippet}
			</EmptyState>
		{:else}
			<!-- 短会话底对齐（R16）：消息贴住输入条、空白留在上方（Telegram/iMessage/WhatsApp 同款），
			     消除「消息挤在顶部、下方一大片空场」的断裂感；内容超过一屏时 min-h-full 自然失效、正常滚动。
			     上方 pt-3 / 下方 pb-4 是滚动到顶/底时的呼吸余量。 -->
			<div class="flex min-h-full flex-col justify-end gap-2 px-4 pb-4 pt-3">
				{#if chat.loadingMoreFailed}
					<!-- 分页失败可见化（layout 第 6 条）：轻量重试入口，不遮蔽已加载消息 -->
					<div class="flex items-center justify-center gap-2 py-3 text-sm text-text-secondary">
						<span>更早的消息加载失败</span>
						<button type="button" class="link-btn" onclick={() => void chat.loadMore()}>重试</button>
					</div>
				{:else if chat.loadingMore}
					<InlineLoading label="加载更早消息…" class="py-3" />
				{:else if !chat.hasMore && everPaginated}
					<!-- 历史耗尽：ListEnd 收尾（layout 第 6 条），区分「已到顶」与「卡住」 -->
					<ListEnd />
				{/if}
				{#each visibleGroups as group, gi (group.label)}
					<!-- 每个日期分节：中性日期标签 + 气泡组；分节之间比组内多一档留白（12+8） -->
					<div class="flex flex-col gap-2 {gi > 0 ? 'mt-2' : ''}">
						<ChatDatePill label={group.label} />
						{#each group.messages as msg (msg.id)}
							<MessageBubble
								text={msg.text}
								imageUrl={msg.imageUrl}
								videoUrl={msg.videoUrl}
								audioUrl={msg.audioUrl}
								fileUrl={msg.fileUrl}
								fileName={msg.fileName}
								fileSize={msg.fileSize}
								replyTo={msg.replyTo}
								onReply={() => chat.startReply(msg)}
								onJumpToReply={jumpToMessage}
								sent={msg.sent}
								time={msg.time}
								senderName={showSenderNames ? msg.senderName : ''}
								showCheck={msg.id === chat.lastSentId}
								messageId={msg.id}
								enter={msg.id === freshId}
								recalled={msg.recalled}
								editedAt={msg.editedAt}
								canRecall={canRecall(msg)}
								canEdit={msg.sent && !msg.imageUrl && !msg.videoUrl && !msg.audioUrl && !msg.fileUrl}
								canReport={!msg.sent && Boolean(onReport)}
								onRecall={(id) => void chat.handleRecall(id)}
								onEdit={(id, content) => void chat.handleEdit(id, content)}
								onReport={(id) => onReport?.(id)}
								onImageClick={onImageClick}
								reactions={msg.reactions}
								onReact={(emoji, active) => void chat.react(msg.id, emoji, active)}
							/>
						{/each}
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<!-- 回到底部（Round 10）：上滑超过 200px 才出现；无新消息时只有箭头，
	     有新消息时显示「N 条新消息」。点击滚底 + 清计数 + 恢复自动滚动。 -->
	{#if jumpError && jumpMoreId}
		<div
			class="absolute bottom-16 left-1/2 z-[var(--cst-z-sticky)] flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border-default bg-surface-primary py-1 pr-1 pl-3 text-xs text-text-primary shadow-raised-md"
			role="status"
		>
			<span>{jumpError}</span>
			<button
				type="button"
				class="rounded-full px-2 py-1 font-medium text-accent-default focus-ring disabled:opacity-60"
				disabled={jumping}
				onclick={() => continueJump()}
			>
				{jumping ? '加载中…' : '继续加载'}
			</button>
			<button
				type="button"
				class="rounded-full px-2 py-1 text-text-secondary focus-ring"
				aria-label="关闭提示"
				onclick={() => {
					jumpMoreId = '';
					jumpError = '';
				}}
			>
				关闭
			</button>
		</div>
	{:else if jumpError}
		<p
			class="pointer-events-none absolute bottom-16 left-1/2 z-[var(--cst-z-sticky)] -translate-x-1/2 rounded-full border border-border-default bg-surface-primary px-3 py-1.5 text-xs text-text-primary shadow-raised-md"
			role="status"
		>
			{jumpError}
		</p>
	{/if}
	{#if chat.showScrollDown && !chat.loading}
		<button
			type="button"
			aria-label={chat.newMessageCount > 0
				? `回到底部，${chat.newMessageCount > 99 ? '99+' : chat.newMessageCount} 条新消息`
				: '回到底部'}
			title="回到底部"
			onclick={() => chat.scrollToBottom()}
			in:fly={{ y: 8, duration: motionDuration(150) }}
			out:fly={{ y: 8, duration: motionDuration(150) }}
			class="absolute right-14 bottom-3 z-[var(--cst-z-sticky)] flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-border-default bg-surface-primary/95 px-3 text-xs font-medium text-text-primary shadow-raised-md backdrop-blur-sm focus-ring"
		>
			<ArrowDown class="size-4 shrink-0" strokeWidth={2} />
			{#if chat.newMessageCount > 0}
				<span aria-live="polite">{chat.newMessageCount > 99 ? '99+' : chat.newMessageCount} 条新消息</span>
			{/if}
		</button>
	{/if}
</ChatColumn>

<style>
	/* 跳转命中高亮：2px accent 外描边淡出，不改变布局 */
	:global(.chat-jump-flash) {
		outline: 2px solid var(--color-accent-default);
		outline-offset: 2px;
		border-radius: 18px;
		animation: chat-jump-pulse 1.6s ease-out;
	}

	@keyframes chat-jump-pulse {
		0% {
			outline-color: var(--color-accent-default);
		}
		100% {
			outline-color: transparent;
		}
	}
</style>

