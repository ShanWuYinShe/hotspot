<script lang="ts">
	import { CheckCheck, MoreHorizontal, Check, Flag, Paperclip } from '@lucide/svelte';
	import { formatFileSize } from '@/lib/chat-media';
	import { probeAudioDuration } from '@/lib/audio-duration';
	import * as DropdownMenu from '@/components/ui/dropdown-menu';
	import { enterOnce } from '@/lib/motion';
	import type { Reaction } from '@/api/types';
	import { hasMyReaction, resolveReactionEmojis } from '@/lib/message-reactions';

	// MessageBubble — 聊天气泡单元（私聊 ChatView / 群聊 GroupChatView 共用）。
	// 发送方向由 sent 决定；recalled 渲染为中性斜体「消息已撤回」；自己发出的非撤回消息
	// 可挂载 ⋮ 菜单（撤回/编辑，按 canRecall/canEdit 动态显示）；编辑为内联 textarea 态。
	// 收到的消息（!sent）可挂载 ⋮ 菜单「举报」（canReport，reports/create target_type='message'）。
	//
	// R16 排版重做：正文 14px（text-md）+ leading-chat（1.43，design-system 聊天气泡专档）；
	// 气泡内距 12/6（px-3 py-1.5），避免短消息出现大面积空高；时间戳 11px（xs）、群聊发送者名 12px（sm）；圆角统一 rounded-md（16）——
	// 旧实现 [md sm md md] 把 12px 缺口放在上方靠发送者一侧，观感碎且方向反直觉。
	// 对比度：自己气泡上的正文/时间戳一律 full on-accent（旧 opacity-soft 0.7 实测 3.97:1 不达标）；
	// 撤回消息改用中性气泡底色，避免 accent 底色上的低对比斜体。

	let {
		text,
		imageUrl = '',
		videoUrl = '',
		audioUrl = '',
		fileUrl = '',
		fileName = '',
		fileSize = 0,
		replyTo = null,
		sent,
		time,
		senderName = '',
		showCheck = false,
		messageId = '',
		/** 本次「实时到达」的新消息才播一次入场（历史/首屏不播；由 ChatMessageList 判定） */
		enter = false,
		recalled = false,
		editedAt = '',
		canRecall = false,
		canEdit = false,
		canReport = false,
		onRecall,
		onEdit,
		onReport,
		onReply,
		onJumpToReply,
		onImageClick,
		reactions = [],
		emojis = resolveReactionEmojis(),
		onReact
	}: {
		text: string;
		/** 图片消息读 URL：存在时渲染图片（圆角、按比例），时间/已读沉到图下，不套气泡底色 */
		imageUrl?: string;
		videoUrl?: string;
		audioUrl?: string;
		fileUrl?: string;
		fileName?: string;
		fileSize?: number;
		sent: boolean;
		time: string;
		senderName?: string;
		showCheck?: boolean;
		messageId?: string;
		enter?: boolean;
		recalled?: boolean;
		editedAt?: string;
		canRecall?: boolean;
		canEdit?: boolean;
		/** 引用回复的原文预览（服务端 reply_to 归一） */
		replyTo?: { id: string; senderName: string; preview: string } | null;
		/** 回复入口（menu ⋮ → 回复）；缺省不渲染 */
		onReply?: () => void;
		/** 点击引用块跳回原消息；缺省时引用块不可点 */
		onJumpToReply?: (id: string) => void;
		/** 收到的消息可举报（own messages 服务端 10400，不展示入口） */
		canReport?: boolean;
		onRecall?: (id: string) => void;
		onEdit?: (id: string, content: string) => void;
		onReport?: (id: string) => void;
		/** 图片消息点击查看大图（聊天页接入 ImageViewer；未注入时图片不可点） */
		onImageClick?: (url: string) => void;
		/** 表情反应（spec types.md → Reaction[]）；为空时不渲染反应条 */
		reactions?: Reaction[];
		/** 可投递的 emoji 白名单（spec limits.reaction_emojis，默认值与服务端默认一致） */
		emojis?: string[];
		/** 表情反应切换；未注入时不显示表情入口（W05 消息点赞） */
		onReact?: (emoji: string, active: boolean) => void;
	} = $props();

	// 任一媒体字段存在即为媒体气泡（去掉文本内边距；此前只认 image，视频/语音/文件会渲染成空泡）
	const hasMedia = $derived(Boolean(imageUrl || videoUrl || audioUrl || fileUrl));

	let menuEl = $state<HTMLElement | null>(null);
	let menuOpen = $state(false);
	/** 媒体加载失败（对象过期/被清理时兜底为可重试占位）。 */
	let imageError = $state(false);
	let videoError = $state(false);
	let audioError = $state(false);
	// 切换消息/URL 时重置失败态（组件按 key 复用，不重置会沿用上一条的失败标记）。
	$effect(() => {
		const _urls = [imageUrl, videoUrl, audioUrl];
		imageError = false;
		videoError = false;
		audioError = false;
	});
	let editing = $state(false);
	let draft = $state('');

	// $derived：keyed each 复用实例时 props（recalled/canRecall/canEdit）会变化，需响应式重算
	const hasMenu = $derived(
		!recalled && (Boolean(onReact) || (sent && (canRecall || canEdit)) || (!sent && canReport))
	);

	// 反应条只展示计数 > 0 的项（本地增量合并后可能出现 0 计数，避免渲染空胶囊）
	const reactionList = $derived((reactions ?? []).filter((r) => r.count > 0));

	// 气泡外皮：撤回 = 中性底（两个方向统一，低对比问题归零）；
	// 自己 = accent 实底（无投影，实底自带层级）；对方 = 白色气泡 + 极轻投影
	// （forest/inkwash 的聊天画布与白卡几乎同亮度，只靠投影区分，不能去掉）。
	const bubbleClass = $derived(
		recalled
			? 'bg-surface-subtle'
			: sent
				? 'bg-accent-default'
				: 'bg-surface-primary shadow-xs'
	);

	const startEdit = () => {
		draft = text;
		editing = true;
		menuOpen = false;
	};
	const confirmEdit = () => {
		const next = draft.trim();
		if (next && onEdit) onEdit(messageId, next);
		editing = false;
	};
	const handleRecall = () => {
		menuOpen = false;
		onRecall?.(messageId);
	};
	const handleReport = () => {
		menuOpen = false;
		onReport?.(messageId);
	};
</script>

<div
	class="group flex flex-col {sent ? 'items-end' : 'items-start'}"
	data-message-id={messageId}
	use:enterOnce={enter}
>
	{#if !sent && senderName}
		<p class="mb-1 px-1 text-sm font-medium text-text-secondary">{senderName}</p>
	{/if}
	{#if replyTo && !recalled}
		<!-- 引用原文：小号次色条，贴在气泡上方（自己/对方同款，避免在 accent 底上叠低对比文字） -->
		{#if onJumpToReply}
			<button
				type="button"
				class="mb-1 min-h-[24px] max-w-chat-bubble rounded-sm bg-surface-subtle/60 px-2 py-1 text-left text-xs text-text-secondary hover:bg-surface-subtle focus-ring"
				aria-label={`跳转到引用消息：${replyTo.preview}`}
				onclick={() => onJumpToReply?.(replyTo.id)}
			>
				<span class="font-medium text-text-primary">{replyTo.senderName || '消息'}</span>
				<span class="ml-1">{replyTo.preview}</span>
			</button>
		{:else}
			<div
				class="mb-1 max-w-chat-bubble rounded-sm bg-surface-subtle/60 px-2 py-1 text-xs text-text-secondary"
				aria-label="引用消息"
			>
				<span class="font-medium text-text-primary">{replyTo.senderName || '消息'}</span>
				<span class="ml-1">{replyTo.preview}</span>
			</div>
		{/if}
	{/if}
	<div class="relative max-w-chat-bubble rounded-md {hasMedia && !recalled ? '' : 'px-3 py-1.5 ' + bubbleClass}">
		{#if videoUrl && !recalled}
			<!-- 视频消息（对齐 Android 播放器：原生 controls，不自动播放） -->
			{#if videoError}
				<button
					type="button"
					class="flex h-40 w-56 flex-col items-center justify-center gap-1 rounded-md bg-surface-subtle/60 px-3 text-center text-xs text-text-secondary"
					aria-label="视频加载失败，点击重试"
					onclick={() => (videoError = false)}
				>
					<span class="text-sm text-text-primary">视频加载失败</span>
					<span>点击重试</span>
				</button>
			{:else}
				<video
					src={videoUrl}
					controls
					preload="metadata"
					aria-label="视频消息"
					class="max-h-[320px] w-auto max-w-full rounded-md bg-black object-contain"
					onerror={() => (videoError = true)}
				>
					<!-- 用户上传视频无字幕轨：保留空 captions 轨满足 a11y 规则，读屏走 aria-label -->
					<track kind="captions" />
				</video>
			{/if}
			<p class="mt-1 flex items-center gap-0.75 text-xs leading-none tabular-nums {sent ? 'justify-end' : 'justify-start'} text-text-secondary">
				{time}
			</p>
		{:else if audioUrl && !recalled}
			{#if audioError}
				<button
					type="button"
					class="flex h-11 w-56 max-w-full items-center justify-center gap-2 rounded-full bg-surface-subtle/60 px-3 text-xs text-text-secondary"
					aria-label="语音加载失败，点击重试"
					onclick={() => (audioError = false)}
				>
					<span class="text-text-primary">语音加载失败</span>
					<span>点击重试</span>
				</button>
			{:else}
				<audio
					src={audioUrl}
					controls
					preload="metadata"
					aria-label="语音消息"
					class="w-56 max-w-full"
					onerror={() => (audioError = true)}
					use:probeAudioDuration
				></audio>
			{/if}
			<p class="mt-1 flex items-center gap-0.75 text-xs leading-none tabular-nums {sent ? 'justify-end' : 'justify-start'} text-text-secondary">
				{time}
			</p>
		{:else if fileUrl && !recalled}
			<a
				href={fileUrl}
				download={fileName}
				target="_blank"
				rel="noopener"
				class="inline-flex max-w-[220px] min-w-0 items-center gap-2 rounded-md bg-surface-subtle px-3 py-2 text-sm text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-accent-default"
			>
				<Paperclip class="size-4 shrink-0 text-text-secondary" strokeWidth={1.75} />
				<span class="min-w-0 flex flex-col gap-0.5">
					<span class="truncate">{fileName || '附件'}</span>
					{#if formatFileSize(fileSize)}
						<span class="text-xs text-text-secondary">{formatFileSize(fileSize)}</span>
					{/if}
				</span>
			</a>
			<p class="mt-1 flex items-center gap-0.75 text-xs leading-none tabular-nums {sent ? 'justify-end' : 'justify-start'} text-text-secondary">
				{time}
			</p>
		{:else if imageUrl && !recalled}
			<!-- 图片消息：不套气泡（与鸿蒙端一致），圆角图 + 图下时间/已读；按钮承载键盘可达的「查看大图」 -->
			<button
				type="button"
				class="block max-w-full cursor-zoom-in rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent-default"
				aria-label={imageError ? '图片加载失败，点击重试' : '查看大图'}
				onclick={() => (imageError ? (imageError = false) : onImageClick?.(imageUrl))}
			>
				{#if imageError}
					<div
						class="flex h-40 w-56 flex-col items-center justify-center gap-1 rounded-md bg-surface-subtle/60 px-3 text-center text-xs text-text-secondary"
						role="status"
					>
						<span class="text-sm text-text-primary">图片加载失败</span>
						<span>点击重试</span>
					</div>
				{:else}
					<img
						src={imageUrl}
						alt="图片消息"
						loading="lazy"
						decoding="async"
						class="max-h-[320px] w-auto max-w-full rounded-md bg-surface-subtle object-contain"
						onerror={() => (imageError = true)}
					/>
				{/if}
			</button>
			<p class="mt-1 flex items-center gap-0.75 text-xs leading-none tabular-nums {sent ? 'justify-end' : 'justify-start'} text-text-secondary">
				{time}
				{#if editedAt}
					<span>· 已编辑</span>
				{/if}
				{#if sent && showCheck}
					<CheckCheck class="size-3.5 opacity-emphasis" strokeWidth={2} />
				{/if}
			</p>
		{:else if editing}
			<div class="flex flex-col gap-1.5">
				<textarea
					bind:value={draft}
					rows="2"
					aria-label="编辑消息内容"
					onkeydown={(e) => {
						// Esc 取消编辑（与「取消」按钮等价），Enter 不提交以支持多行换行
						if (e.key === 'Escape') {
							e.preventDefault();
							editing = false;
						}
					}}
					class="w-full resize-none rounded-sm bg-surface-primary px-2 py-1 text-md text-text-primary outline-none focus-ring"
				></textarea>
				<div class="flex items-center justify-end gap-2">
					<button
						type="button"
						onclick={() => (editing = false)}
						class="link-btn text-xs text-text-secondary hover:text-accent-default outline-none focus-visible:ring-2 focus-visible:ring-accent-default"
					>取消</button>
					<button
						type="button"
						onclick={confirmEdit}
						disabled={!draft.trim()}
						class="hover-btn flex items-center gap-0.5 rounded-full px-2.5 py-1 text-xs text-text-on-accent outline-none focus-visible:ring-2 focus-visible:ring-accent-default disabled:cursor-not-allowed disabled:opacity-faint enabled:bg-accent-default enabled:shadow-raised-sm enabled:hover:shadow-raised-md"
					>
						<Check size={12} strokeWidth={2} />完成
					</button>
				</div>
			</div>
		{:else}
			<p
				class="text-md leading-chat {recalled
					? 'italic text-text-secondary'
					: sent
						? 'text-text-on-accent'
						: 'text-text-primary'}"
			>
				{recalled ? '消息已撤回' : text}
			</p>
			<!-- 时间戳：气泡内右下/左下元信息，11px（xs 档）与正文拉开一档；
			     颜色不叠 opacity（实底上会跌破 4.5:1），靠字号/字重区分主次 -->
			<p
				class="mt-1 flex items-center gap-0.75 text-xs leading-none tabular-nums {recalled
					? 'justify-start text-text-secondary'
					: sent
						? 'justify-end text-text-on-accent'
						: 'justify-start text-text-secondary'}"
			>
				{time}
				{#if editedAt && !recalled}
					<span>· 已编辑</span>
				{/if}
				{#if sent && showCheck && !recalled}
					<CheckCheck class="size-3.5 opacity-emphasis" strokeWidth={2} />
				{/if}
			</p>
		{/if}
			<!-- 消息操作入口：绝对定位到气泡内侧（sent=左侧 / received=右侧），不占文档流。
			     旧实现把 ⋯ 放在气泡下方，隐藏态仍占 36px 高——短会话底对齐后会把最后一条消息
			     顶高一大截（实测底部多出 ~40px 空隙）。桌面仅 hover 显现，触屏常显。 -->
			{#if hasMenu && !editing}
				<DropdownMenu.Root bind:open={menuOpen}>
					<div bind:this={menuEl} class="absolute top-1/2 flex -translate-y-1/2 items-center {sent ? 'right-full mr-1' : 'left-full ml-1'}">
						<button
							type="button"
							onclick={() => (menuOpen = !menuOpen)}
							class="desktop-reveal hit-slop hover-btn scale-btn flex h-9 w-9 items-center justify-center rounded-full text-text-secondary outline-none hover:bg-interactive-hover focus-visible:ring-2 focus-visible:ring-accent-default"
							aria-label="消息操作"
							aria-expanded={menuOpen}
						>
							<MoreHorizontal size={16} strokeWidth={2} />
						</button>
					</div>
					<DropdownMenu.Content customAnchor={menuEl}>
						{#if onReact && emojis.length > 0}
							<div class="flex items-center gap-0.5 border-b border-border-subtle px-1.5 py-1" role="group" aria-label="表情反应">
								{#each emojis as emoji (emoji)}
									<button
										type="button"
										class="flex h-7 w-7 items-center justify-center rounded-sm text-md outline-none hover:bg-interactive-hover focus-visible:ring-2 focus-visible:ring-accent-default"
										aria-label={'反应 ' + emoji}
										onclick={() => {
											menuOpen = false;
											onReact?.(emoji, !hasMyReaction(reactions, emoji));
										}}
									>{emoji}</button>
								{/each}
							</div>
						{/if}
						{#if onReply}
							<DropdownMenu.Item onSelect={() => { menuOpen = false; onReply?.(); }}>回复</DropdownMenu.Item>
						{/if}
						{#if canEdit}
							<DropdownMenu.Item onSelect={startEdit}>编辑</DropdownMenu.Item>
						{/if}
						{#if canRecall}
							<!-- 危险操作：hover/键盘高亮走 danger 淡底档（与普通项 accent-soft 区分） -->
							<DropdownMenu.Item class="text-status-danger hover:text-text-status-danger-on-soft data-[highlighted]:text-text-status-danger-on-soft hover:bg-danger-bg data-[highlighted]:bg-danger-bg" onSelect={handleRecall}>撤回</DropdownMenu.Item>
						{/if}
						{#if canReport}
							<DropdownMenu.Item class="text-status-danger hover:text-text-status-danger-on-soft data-[highlighted]:text-text-status-danger-on-soft hover:bg-danger-bg data-[highlighted]:bg-danger-bg" onSelect={handleReport}>
								<Flag class="size-3.5" strokeWidth={1.75} />
								举报
							</DropdownMenu.Item>
						{/if}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/if}
		</div>
		{#if reactionList.length > 0 && !recalled}
			<div class="mt-1 flex flex-wrap gap-1 {sent ? 'justify-end' : 'justify-start'}" data-message-reactions>
				{#each reactionList as r (r.emoji)}
					<button
						type="button"
						class="flex h-6 items-center gap-1 rounded-full border px-2 text-xs tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-default {r.reacted_by_me
							? 'border-accent-border bg-accent-soft text-text-accent-on-soft'
							: 'border-border-subtle bg-surface-primary text-text-secondary hover:bg-interactive-hover'}"
						aria-label="表情反应 {r.emoji}，{r.count} 个"
						aria-pressed={r.reacted_by_me}
						onclick={() => onReact?.(r.emoji, !r.reacted_by_me)}
					>
						<span>{r.emoji}</span><span>{r.count}</span>
					</button>
				{/each}
			</div>
		{/if}
	</div>
