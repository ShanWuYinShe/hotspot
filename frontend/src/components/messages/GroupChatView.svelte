<script lang="ts">
	import { goto } from '$app/navigation';
	import { ROUTES } from '@/lib/routes';
	import { ArrowLeft } from '@lucide/svelte';
	import Avatar from '@/components/shared/Avatar.svelte';
	import GroupChatBadge from './GroupChatBadge.svelte';
	import ChatMessageList from '@/components/messages/ChatMessageList.svelte';
	import ChatInputBar from '@/components/messages/ChatInputBar.svelte';
	import { selectMentionCandidates } from '@/lib/messages/mention';
	import ChatColumn from '@/components/messages/ChatColumn.svelte';
	import ActionIconButton from '@/components/navigation/ActionIconButton.svelte';
	import NeedsAuthNotice from '@/components/auth/NeedsAuthNotice.svelte';
	import ReportDialog from '@/components/overlays/ReportDialog.svelte';
	import ImageViewer from '@/components/overlays/ImageViewer.svelte';
	import { auth } from '@/stores/auth.svelte';
	import { getGroupDetail, getGroupMessages, getGroupMembers, joinGroup, sendGroupMessage, markGroupRead, recallGroupMessage, recallGroupMessageAsAdmin, updateGroupMessage } from '@/api';
	import EmptyState from '@/components/data-display/EmptyState.svelte';
	import Button from '@/components/ui/button.svelte';
	import { Users } from '@lucide/svelte';
	import { WS_GROUP_MESSAGE_EVENT, WS_GROUP_MESSAGE_UPDATE_EVENT, wsClient } from '@/lib/ws/client';
	import type { UserInfo } from '@/lib/ws/types';
	import { useChat, formatTime, createTypingIndicator, inRecallWindow, type ChatMessage } from '@/lib/chat.svelte';
	import { mapChatMediaFields } from '@/lib/chat-media';
	import { buildReplyPreview, markRecalledReplies } from '@/lib/chat-reply';
	import { chatDraftKey } from '@/lib/chat-draft';

	// 服务端推送版输入状态（spec GroupTypingPayload，types.ts 未单独导出）。
	interface GroupTypingPayload {
		group_id: string;
		actor: UserInfo;
		is_typing: boolean;
	}

	// GroupChatView — 群聊窗口（spec: 以 group_id 寻址）。
	// 历史来自 group_messages/fetch;发送走 group_messages/send。
	// 消息方向由 sender.user_id 与当前用户比较得出;共享状态机由 useChat 工厂承载;
	// 消息区与输入栏由 ChatMessageList/ChatInputBar 共享组件渲染。

	let {
		groupId,
		showBackButton = false,
		onBack,
		compact = false
	}: {
		/** The group's id (spec: group_id). */
		groupId: string;
		showBackButton?: boolean;
		onBack?: () => void;
		compact?: boolean; // for desktop split-pane (smaller header)
	} = $props();

	let groupName = $state('');
	let groupAvatar = $state('');
	let membersCount = $state<number | null>(null);

	const meId = $derived(auth.user?.user_id ?? '__me__');
	let myRole = $state<'owner' | 'admin' | 'member'>('member');
	// 10100（未登录/会话失效）是正常业务态：给登录引导而非死胡同重试（对齐 notify/me）。
	let needsAuth = $state(false);

	// 群信息：失败静默，标题回退"群聊"。加入成功后需重取成员数/角色，故抽成函数。
	async function refreshGroupInfo(): Promise<void> {
		const gid = groupId;
		if (!gid) return;
		const res = await getGroupDetail(gid).catch(() => null);
		if (!res || res.code !== 0 || !res.data) return;
		const d = res.data;
		groupName = d.group.name;
		groupAvatar = d.group.avatar_url ?? '';
		membersCount = d.group.members_count ?? null;
		myRole = d.viewer_state?.role ?? 'member';
	}

	$effect(() => {
		const gid = groupId;
		if (!gid) return;
		let cancelled = false;
		void refreshGroupInfo().then(() => {
			if (cancelled) return;
		});
		return () => {
			cancelled = true;
		};
	});

	// @ 提及候选（spec api_spec_chat.md:135 → group_messages/send 的 mentions）：取群成员首屏
	// （limit 100 = 分页上限）；失败静默——提及浮层是增强，不应影响聊天主流程。
	let mentionCandidates = $state<{ id: string; name: string }[]>([]);
	$effect(() => {
		const gid = groupId;
		if (!gid) return;
		let cancelled = false;
		getGroupMembers(gid, { limit: 100 })
			.then((res) => {
				if (cancelled || res.code !== 0 || !res.data) return;
				mentionCandidates = selectMentionCandidates(res.data.items ?? [], meId);
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	});

	// 群聊历史加载的权限类失败文案：非群成员直链（10200 + forbidden_reason）时不能
	// 笼统写「网络失败」，否则用户会在「已加载空会话/重试」之间反复打转。
	let loadErrorText = $state('消息加载失败，请检查网络后重试');
	// 非群成员直链：给出「加入群组」引导（direct 直接入群 / approval 转为待审核态），
	// 而不是只让用户对着错误文案点「重试」；加入后自动重拉历史与群信息。
	let notMember = $state(false);
	let joinPending = $state(false);
	let joining = $state(false);
	let joinError = $state('');

	async function handleJoinGroup(): Promise<void> {
		if (joining) return;
		joining = true;
		joinError = '';
		try {
			const res = await joinGroup(groupId);
			if (res.code !== 0 || !res.data) {
				joinError = res.message || '加入群组失败，请稍后重试';
				return;
			}
			if (res.data.status === 'pending_approval') {
				joinPending = true;
				return;
			}
			notMember = false;
			joinPending = false;
			await refreshGroupInfo();
			await chat.reload();
		} catch {
			joinError = '加入群组失败，请检查网络后重试';
		} finally {
			joining = false;
		}
	}

	const chat = useChat({
		targetId: () => groupId,
		draftKey: () => chatDraftKey('group', groupId),
		loadHistory: async (cursor) => {
			const res = await getGroupMessages({ group_id: groupId, pagination: { limit: 50, cursor } }).catch(
				() => null
			);
			if (res?.code === 10100) {
				// 未登录：给登录引导而非死胡同重试
				needsAuth = true;
				return null;
			}
			needsAuth = false;
			notMember = false;
			if (res && res.code !== 0) {
				const reason = (res.data as { forbidden_reason?: string } | undefined)?.forbidden_reason;
				notMember = res.code === 10200 && reason === 'not_group_member';
				loadErrorText = notMember
					? '你还不是这个群组的成员，加入后才能查看群消息'
					: res.code === 10200
						? '你没有权限查看这个群组的消息'
						: (res.message || '消息加载失败，请检查网络后重试');
				return null;
			}
			loadErrorText = '消息加载失败，请检查网络后重试';
			if (!res || res.code !== 0 || !res.data) return null;
			const items = res.data.items;
			const mapped: ChatMessage[] = items.map((m) => ({
				id: m.message_id,
				text: m.recalled_at ? '消息已撤回' : (m.content ?? ''),
				...mapChatMediaFields(m.type, m.media, Boolean(m.recalled_at)),
				recalled: Boolean(m.recalled_at),
				editedAt: m.edited_at,
				sent: m.sender.user_id === meId,
				time: formatTime(m.sent_at),
				sentAt: m.sent_at,
				senderName: m.sender?.nickname ?? '',
				reactions: m.reactions ?? [],
				replyTo: buildReplyPreview(m.reply_to)
			}));
			// 被引用消息若已撤回，引用预览统一显示「消息已撤回」
			return { messages: markRecalledReplies(mapped), next_cursor: res.data.next_cursor ?? null };
		},
		markRead: () => {
			// spec: group_messages/mark_read (scope='group') 标记该群全部已读;幂等语义,失败静默。
			void markGroupRead({ scope: 'group', group_id: groupId }).catch(() => {});
		},
		sendMessage: async (text, mentions, replyToId) => {
			// mentions 仅非空时下发（spec: 未传字段保持语义；空数组会显式表达「无提及」）
			const res = await sendGroupMessage({
				group_id: groupId,
				type: 'text',
				content: text,
				...(mentions?.length ? { mentions } : {}),
				...(replyToId ? { reply_to_message_id: replyToId } : {})
			});
			if (res.code === 0) return { code: 0, message_id: res.data?.message_id };
			// 后端 message 已是面向用户的 curated 文案（如禁言/封禁原因），优先直显。
			return { code: res.code, error: res.message || '消息发送失败' };
		},
		sendImage: async (fileId) => {
			const res = await sendGroupMessage({ group_id: groupId, type: 'image', file_id: fileId });
			if (res.code === 0) return { code: 0, message_id: res.data?.message_id };
			return { code: res.code, error: res.message || '图片发送失败' };
		},
		sendVideo: async (fileId) => {
			const res = await sendGroupMessage({ group_id: groupId, type: 'video', file_id: fileId });
			if (res.code === 0) return { code: 0, message_id: res.data?.message_id };
			return { code: res.code, error: res.message || '视频发送失败' };
		},
		sendFile: async (fileId) => {
			const res = await sendGroupMessage({ group_id: groupId, type: 'file', file_id: fileId });
			if (res.code === 0) return { code: 0, message_id: res.data?.message_id };
			return { code: res.code, error: res.message || '文件发送失败' };
		},
		sendAudio: async (fileId) => {
			const res = await sendGroupMessage({ group_id: groupId, type: 'audio', file_id: fileId });
			if (res.code === 0) return { code: 0, message_id: res.data?.message_id };
			return { code: res.code, error: res.message || '语音发送失败' };
		},
		sendTypingSignal: (isTyping) => {
			// 未连接静默丢弃。
			if (!groupId || !wsClient.isConnected) return;
			wsClient.sendGroupTyping(groupId, isTyping);
		},
		wsNewMessageEvent: WS_GROUP_MESSAGE_EVENT,
		wsMessageUpdateEvent: WS_GROUP_MESSAGE_UPDATE_EVENT,
		wsNewMessage: (e) => {
			const payload = (e as CustomEvent<{
				message_id: string;
				group_id: string;
				sender: UserInfo;
				type: string;
				content?: string;
				sent_at: string;
			}>).detail;
			if (!payload || payload.group_id !== groupId) return null;
			const id = payload.message_id ?? '';
			if (!id) return null;
			// 按 message_id 去重：乐观追加已替换为真实 id，自己发送的推送自然跳过。
			const sent = payload.sender?.user_id === meId;
			// markRead 延后（Round 10）：由 useChat 在「近底部/用户回底」时统一补标，
			// 上滑读历史时收到的新消息不再被立即标记已读。
			void sent;
			// sentAt 供 useChat 按服务端时间保持正序（resume 回放/实时交错不乱序）
			const media = (payload as { media?: { url?: string } }).media;
			return {
				id,
				text: payload.type === 'image' ? '' : (payload.content ?? ''),
				...mapChatMediaFields(payload.type, media),
				replyTo: buildReplyPreview((payload as { reply_to?: unknown }).reply_to as never),
				sent,
				time: formatTime(payload.sent_at),
				sentAt: payload.sent_at,
				senderName: payload.sender?.nickname ?? ''
			};
		},
		wsMessageUpdate: (e) => {
			const detail = (e as CustomEvent<{
				type: 'edited' | 'recalled' | 'read_count';
				payload: { message_id: string; group_id: string; content?: string };
			}>).detail;
			if (!detail?.payload || detail.payload.group_id !== groupId) return null;
			const id = detail.payload.message_id ?? '';
			if (detail.type === 'edited') return { type: 'edited', id, content: detail.payload.content };
			if (detail.type === 'recalled') return { type: 'recalled', id };
			// 'read_count'：本地无已读数展示字段，忽略
			return null;
		},
		recallMessage: async (id) => {
			// 视角分离（spec: api_spec_chat.md / api_spec_group.md）：
			// 撤回自己的消息走 group_messages/recall（仅作者，时间窗内）；
			// 群主/群管理员撤回他人消息走 groups/admin/messages/recall（守卫子树，无时间窗）。
			const msg = chat.messages.find((m) => m.id === id);
			if (!msg) return { code: 1, error: '消息不存在' };
			const res = msg.sent
				? await recallGroupMessage({ message_id: id })
				: await recallGroupMessageAsAdmin({ group_id: groupId, message_id: id });
			return { code: res.code, error: res.code !== 0 ? '撤回失败' : undefined };
		},
		updateMessage: async (id, content) => {
			const res = await updateGroupMessage({ message_id: id, content });
			return { code: res.code, error: res.code !== 0 ? '编辑失败' : undefined };
		}
	});
	// 撤回时间窗仅作者适用（spec message_recall_window_seconds，取自 client_config.limits，兜底 120s）；
	// 群主/群管理员无时间窗。
	const canRecallMessage = (msg: ChatMessage) =>
		(msg.sent && inRecallWindow(msg.sentAt)) || myRole === 'admin' || myRole === 'owner';

	// 最后一条非本人消息，供屏幕阅读器 aria-live 播报（只播文本，避免整表重读）
	const lastIncoming = $derived([...chat.messages].reverse().find((m) => !m.sent));

	// --- typing 接收：仅处理本群（payload.group_id === gid）推送。 ---
	const typing = createTypingIndicator();

	$effect(() => {
		const gid = groupId;
		if (!gid) return;

		const off = wsClient.on('GroupTyping', (payload) => {
			// ws/types 中 GroupTyping 为宽松 Record，按 spec 形状收窄读取。
			const p = payload as unknown as GroupTypingPayload;
			if (!p || p.group_id !== gid) return;
			typing.notify(p.is_typing, p.is_typing ? (p.actor?.nickname ?? '') : '');
		});
		return () => {
			off();
			typing.reset();
		};
	});

	// 收到消息的举报（reports/create target_type='message'）
	let reportMessageId = $state<string | null>(null);
	// 图片消息查看大图（与鸿蒙 PhotoPreview / Android FullscreenImageViewer 对齐）
	let viewerOpen = $state(false);
	let viewerUrl = $state('');
	const openImageViewer = (url: string) => {
		viewerUrl = url;
		viewerOpen = true;
	};
</script>

<div class="flex min-h-0 flex-col h-full {compact ? 'bg-surface-island' : 'bg-surface-page'}">
	<p class="sr-only" aria-live="polite">{lastIncoming ? `新消息：${lastIncoming.text}` : ''}</p>
	<!-- Header -->
	<!-- 与全站一致的表面：桌面/平板分栏用内容软岛，移动全屏用画布色；
	     头部层级（R13）：返回（移动）→ 群头像+群名/成员数（唯一群信息入口，可点进群详情） -->
	<div class="shrink-0 bg-transparent {compact ? 'h-15' : 'h-16'}">
		<!-- 头部内容经 ChatColumn 与消息列/输入栏同轴（R16，此前缺 lg:max-w-5xl 导致宽屏群名错位） -->
		<ChatColumn class="flex h-full items-center gap-2 px-4">
		{#if showBackButton}
			<div class="pointer-events-auto flex items-center rounded-full border border-border-default/60 bg-surface-primary/85 text-text-primary p-0.5 shadow-raised-sm backdrop-blur-md shrink-0">
				<ActionIconButton
					icon={ArrowLeft}
					label="返回"
					onClick={onBack}
					size={42}
					iconSize={20}
					variant="ghost"
					tone="current"
					class="shrink-0"
				/>
			</div>
		{/if}

		<!-- 头像 + 名称/状态：点击进入群详情（移动端群聊页的管理/公告入口） -->
		<button
			type="button"
			class="avatar-entry hit-slop-y hover-bg focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-md text-left"
			onclick={() => void goto(ROUTES.group(groupId))}
			aria-label={`查看群「${groupName || '群聊'}」详情`}
			title="群信息"
		>
			<Avatar
				src={groupAvatar}
				name={groupName}
				decorative
				size={compact ? 36 : 40}
				shape="rounded"
				class="border-regular border-border-default shadow-raised-sm"
			>
				{#snippet badge()}
					<GroupChatBadge size={18} />
				{/snippet}
			</Avatar>

			<!-- Name + status -->
			<div class="flex-1 min-w-0">
				<!-- 群名：移动端独立页 = 页面唯一 h1；桌面/宽平板分栏（compact）时页面已有
				     「消息」PageHeader h1，降为 h2，避免一页两个 h1。
				     font-normal 抵消 base h1 的 medium 字重，保持与原 p 一致的视觉。 -->
				<svelte:element
					this={compact ? 'h2' : 'h1'}
					class="truncate font-semibold text-text-primary {compact ? 'text-lg' : 'text-xl'}"
				>
					{groupName || '群聊'}
				</svelte:element>
				<p class="mt-0.5 text-xs {typing.active ? 'text-accent-default' : 'text-text-secondary'}">
					{#if typing.active}
						{typing.actorName || '有人'}正在输入…
					{:else if membersCount != null}
						{membersCount} 位成员
					{:else}
						群聊
					{/if}
				</p>
			</div>
		</button>

		</ChatColumn>
	</div>

	{#if needsAuth}
		<!-- 未登录：登录引导（替代死胡同重试；输入栏一并隐藏，匿名不可发送） -->
		<div class="flex flex-1 items-center justify-center">
			<NeedsAuthNotice spotlight title="登录后查看" description="登录后即可查看和参与群聊" />
		</div>
	{:else if notMember}
		<!-- 非群成员直链：给出加入引导（而非只让用户点「重试」） -->
		<div class="flex flex-1 items-center justify-center px-6">
			<EmptyState
				title={joinPending ? '已提交加入申请' : '你还不是这个群组的成员'}
				description={joinPending
					? '管理员审核通过后即可查看和参与群聊。'
					: '加入群组后即可查看和参与群聊。'}
			>
				{#snippet icon()}
					<Users class="size-7" strokeWidth={1.75} />
				{/snippet}
				{#snippet action()}
					<div class="flex flex-col items-center gap-2">
						{#if joinPending}
							<Button variant="soft" size="md" onclick={() => void chat.reload()}>重新检查</Button>
						{:else}
							<Button variant="primary" size="md" disabled={joining} onclick={() => void handleJoinGroup()}>
								{joining ? '加入中…' : '加入群组'}
							</Button>
						{/if}
						{#if joinError}
							<p class="text-xs text-status-danger" role="alert">{joinError}</p>
						{/if}
					</div>
				{/snippet}
			</EmptyState>
		</div>
	{:else}
		<!-- Messages -->
		<ChatMessageList
			{chat}
			canRecall={canRecallMessage}
			showSenderNames
			onReport={(id) => (reportMessageId = id)}
			onImageClick={openImageViewer}
			errorText={loadErrorText}
		/>

		<!-- Input bar -->
		<ChatInputBar {chat} {mentionCandidates} />
	{/if}
</div>

<ImageViewer
	bind:open={viewerOpen}
	images={viewerUrl ? [{ url: viewerUrl, alt: '聊天图片' }] : []}
/>

<ReportDialog
	open={reportMessageId !== null}
	targetType="message"
	targetId={reportMessageId ?? ''}
	targetLabel="这条消息"
	onClose={() => (reportMessageId = null)}
/>
