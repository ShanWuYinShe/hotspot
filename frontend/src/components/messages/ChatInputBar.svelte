<script lang="ts">
	import { FileText, Image as ImageIcon, Mic, Plus, Send, X } from '@lucide/svelte';
	import ChatColumn from '@/components/messages/ChatColumn.svelte';
	import Button from '@/components/ui/button.svelte';
	import { uploadMediaFile } from '@/lib/upload';
	import { chatUploadPlanOfFile, normalizeChatUploadFile } from '@/lib/chat-media';
	import { canRecordAudio, formatRecordDuration, startAudioRecording, type AudioRecording } from '@/lib/chat-recorder';
	import type { ChatController } from '@/lib/chat.svelte';
import { previewOfMessage } from '@/lib/chat-reply';

	// ChatInputBar —— 私聊/群聊共享的输入栏（发送错误提示 + 输入框 + 发送钮）。
	// @ 提及（全站复审 s2-08）：仅群聊传入 mentionCandidates 时启用——输入 `@` 触发
	// 成员选择浮层，选中后插入 `@昵称 ` 并在发送时把对应 user_id 透传给
	// group_messages/send 的 mentions（spec api_spec_chat.md:135，最多 20 个）。
	// 私聊不传该 prop → 行为与之前完全一致。
	//
	// R16 内容轴：输入条整条铺满面板宽度（发丝线也是功能线，整条横贯），内部内容与
	// 消息列共用 ChatColumn —— 旧实现 max-w-3xl 居中，比消息列窄 128px（1920）/26px（1440），
	// 左缘错位是「消息页很怪」的主因之一。
	let {
		chat,
		mentionCandidates
	}: { chat: ChatController; showEmojiButton?: boolean; mentionCandidates?: { id: string; name: string }[] } =
		$props();

	/** 浮层开启时的查询词（`@` 之后、光标之前的片段）；null = 未开启 */
	let mentionQuery = $state<string | null>(null);
	let mentionIndex = $state(0);
	let inputEl = $state<HTMLInputElement | null>(null);
	/** 图片入口：隐藏 file input + 上传态（上传中禁用发送与再次选图） */
	let imageFileEl = $state<HTMLInputElement | null>(null);
	let fileEl = $state<HTMLInputElement | null>(null);
	let imageUploading = $state(false);
	let imageError = $state('');
	/** 输入栏动作折叠：默认只露「更多」+ 输入 + 发送，需要时展开语音/图片/文件，选完自动收起。 */
	let actionsOpen = $state(false);
	let actionsRoot = $state<HTMLDivElement | null>(null);
	const canRecord = canRecordAudio();
	const hasMediaEntry = $derived(Boolean(chat.sendImage || chat.sendVideo));
	const hasFileEntry = $derived(Boolean(chat.sendFile));
	const hasVoiceEntry = $derived(Boolean(chat.sendAudio && canRecord));
	const hasHiddenActions = $derived(hasVoiceEntry || hasMediaEntry || hasFileEntry);
	const mediaAccept = $derived(chat.sendVideo ? 'image/*,video/*' : 'image/*');
	// 展开时点空白/按 Esc 收起（按钮在输入栏内，避免遮挡消息区）。
	$effect(() => {
		if (!actionsOpen) return;
		const onPointerDown = (e: PointerEvent) => {
			if (actionsRoot && !actionsRoot.contains(e.target as Node)) actionsOpen = false;
		};
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') actionsOpen = false;
		};
		document.addEventListener('pointerdown', onPointerDown);
		document.addEventListener('keydown', onKeyDown);
		return () => {
			document.removeEventListener('pointerdown', onPointerDown);
			document.removeEventListener('keydown', onKeyDown);
		};
	});
	/** 录音态：录音中显示计时条，点击发送=停止并上传 chat_audio */
	let recording = $state<AudioRecording | null>(null);
	let recordElapsed = $state(0);
	let recordBusy = $state(false);
	let recordTimer: ReturnType<typeof setInterval> | null = null;

	const clearRecordTimer = () => {
		if (recordTimer !== null) {
			clearInterval(recordTimer);
			recordTimer = null;
		}
	};

	const startRecording = async () => {
		if (recording || recordBusy || imageUploading) return;
		recordBusy = true;
		imageError = '';
		try {
			recording = await startAudioRecording();
			recordElapsed = 0;
			const startedAt = Date.now();
			clearRecordTimer();
			recordTimer = setInterval(() => {
				recordElapsed = Date.now() - startedAt;
			}, 250);
		} catch (err) {
			imageError = err instanceof Error ? err.message : '无法开始录音，请检查麦克风权限';
		} finally {
			recordBusy = false;
		}
	};

	const stopRecording = async () => {
		const active = recording;
		if (!active) return;
		recording = null;
		clearRecordTimer();
		recordBusy = true;
		try {
			const file = await active.stop();
			const previewUrl = URL.createObjectURL(file);
			const fileId = await uploadMediaFile(file, 'chat_audio');
			await chat.handleSendAudio(fileId, previewUrl);
		} catch (err) {
			imageError = err instanceof Error ? err.message : '语音发送失败，请重试';
		} finally {
			recordBusy = false;
			recordElapsed = 0;
		}
	};

	const cancelRecording = () => {
		recording?.cancel();
		recording = null;
		clearRecordTimer();
		recordElapsed = 0;
	};

	$effect(() => () => {
		clearRecordTimer();
		recording?.cancel();
	});

	const pickImage = () => {
		if ((!chat.sendImage && !chat.sendVideo) || imageUploading) return;
		actionsOpen = false;
		imageError = '';
		imageFileEl?.click();
	};

	const pickFile = () => {
		if (!chat.sendFile || imageUploading) return;
		actionsOpen = false;
		imageError = '';
		fileEl?.click();
	};

	const handleImagePicked = async (event: Event) => {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		// 允许重复选择同一文件（否则 change 不再触发）
		input.value = '';
		if (!file) return;
		const plan = chatUploadPlanOfFile(file);
		const supported = plan.kind === 'image' ? chat.sendImage : plan.kind === 'video' ? chat.sendVideo : plan.kind === 'audio' ? chat.sendAudio : chat.sendFile;
		if (!supported) {
			imageError =
				plan.kind === 'image' ? '当前会话不支持发送图片' : plan.kind === 'video' ? '当前会话不支持发送视频' : plan.kind === 'audio' ? '当前会话不支持发送语音' : '当前会话不支持发送文件';
			return;
		}
		if (file.size > plan.maxBytes) {
			imageError = `文件不能超过 ${Math.round(plan.maxBytes / (1024 * 1024))}MB`;
			return;
		}
		const previewUrl = URL.createObjectURL(file);
		imageUploading = true;
		imageError = '';
		try {
			// 音频 MIME 浏览器常报 audio/x-m4a / audio/mp4，契约只收 mpeg/aac/ogg，这里先归一
			const uploadFile = plan.kind === 'audio' ? normalizeChatUploadFile(file) : file;
			const fileId = await uploadMediaFile(uploadFile, plan.category);
			if (plan.kind === 'video') {
				await chat.handleSendVideo(fileId, previewUrl);
			} else if (plan.kind === 'audio') {
				await chat.handleSendAudio(fileId, previewUrl);
			} else if (plan.kind === 'file') {
				await chat.handleSendFile(fileId, file.name, file.size, previewUrl);
			} else {
				await chat.handleSendImage(fileId, previewUrl);
			}
			imageFileEl?.blur();
		} catch (err) {
			imageError =
				err instanceof Error
					? err.message
					: plan.kind === 'video' ? '视频发送失败，请重试' : plan.kind === 'audio' ? '语音发送失败，请重试' : plan.kind === 'file' ? '文件发送失败，请重试' : '图片发送失败，请重试';
		} finally {
			imageUploading = false;
		}
	};

	const MENTION_MAX = 6; // 浮层最多展示条数（spec 上限 20 指发送的 mentions）
	const mentionList = $derived(
		mentionQuery === null || !mentionCandidates?.length
			? []
			: mentionCandidates
					.filter((m) => {
						const q = mentionQuery!.toLowerCase();
						return m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q);
					})
					.slice(0, MENTION_MAX)
	);
	let inputFocused = $state(false);
	const mentionOpen = $derived(mentionQuery !== null && mentionList.length > 0 && inputFocused);

	/** 从光标前的文本判断是否处于 `@查询` 状态 */
	const syncMentionQuery = () => {
		if (!mentionCandidates?.length) return;
		const el = inputEl;
		const caret = el?.selectionStart ?? chat.inputVal.length;
		const re = /(?:^|\s)@([^\s@]*)$/;
		let m = re.exec(chat.inputVal.slice(0, caret));
		// 兜底：程序化赋值（jsdom 测试/粘贴）时光标常停在 0，此时按整串尾部判定
		if (!m && caret === 0 && chat.inputVal.length > 0) m = re.exec(chat.inputVal);
		mentionQuery = m ? m[1] : null;
		mentionIndex = 0;
	};

	const applyMention = (name: string) => {
		const el = inputEl;
		const caret = el?.selectionStart || (mentionQuery !== null ? chat.inputVal.length : 0);
		const before = chat.inputVal.slice(0, caret);
		const after = chat.inputVal.slice(caret);
		const replaced = before.replace(/(^|\s)@([^\s@]*)$/, (_all, sp: string) => `${sp}@${name} `);
		chat.inputVal = replaced + after;
		mentionQuery = null;
		// 光标落在插入片段之后
		queueMicrotask(() => {
			const pos = replaced.length;
			el?.focus();
			el?.setSelectionRange(pos, pos);
		});
	};

	/** 发送时把文本里仍存在的 @昵称 映射回 user_id（编辑后已删除的不再计入） */
	const collectMentions = (text: string): string[] => {
		if (!mentionCandidates?.length || !text.includes('@')) return [];
		const ids = mentionCandidates.filter((m) => text.includes(`@${m.name}`)).map((m) => m.id);
		return [...new Set(ids)].slice(0, 20);
	};

	const send = () => {
		mentionQuery = null;
		void chat.handleSend(collectMentions(chat.inputVal.trim()) ?? undefined);
	};
</script>

<!-- 输入条：整条铺满聊天面板（发丝线是登记的功能线，不是页面框），
     内部内容经 ChatColumn 与消息列同轴；背景透明，继承桌面软岛/移动画布，工具栏与内容连成一体 -->
<div
	class="shrink-0 border-t border-border-subtle bg-transparent"
	style="padding-bottom:max(var(--cst-bottom-nav-pad-bottom), env(safe-area-inset-bottom));"
>
	<ChatColumn class="px-4 pt-2.5">
		{#if chat.failedSend}
			<div class="flex items-center justify-between gap-2 pb-1.5">
				<p class="text-status-danger text-xs">{chat.failedSend.error}</p>
				<button
					type="button"
					class="shrink-0 text-xs text-status-danger underline underline-offset-2 focus-ring disabled:opacity-50"
					disabled={chat.sending}
					onclick={() => void chat.retrySend()}>重试</button
				>
			</div>
		{:else if chat.sendError}
			<p class="pb-1.5 text-status-danger text-xs">{chat.sendError}</p>
		{/if}
		{#if imageError}
			<p class="pb-1.5 text-status-danger text-xs">{imageError}</p>
		{/if}
		{#if chat.replyingTo}
			<!-- 引用回复：显示原消息发送者与预览，× 取消（发送后由控制器清空） -->
			<div class="mb-1.5 flex items-center gap-2 rounded-md bg-surface-subtle/60 px-2.5 py-1.5 text-xs text-text-secondary">
				<span class="shrink-0 font-medium text-text-primary">回复 {chat.replyingTo.senderName || '消息'}</span>
				<span class="min-w-0 truncate">{previewOfMessage(chat.replyingTo)}</span>
				<button
					type="button"
					class="ml-auto flex size-6 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-interactive-hover focus-ring"
					aria-label="取消回复"
					onclick={() => chat.cancelReply()}
				>
					<X class="size-3.5" strokeWidth={2} />
				</button>
			</div>
		{/if}
		{#if recording}
			<!-- 录音态：计时 + 取消 + 发送（停止并上传 chat_audio，契约白名单含 audio/webm） -->
			<div
				class="mb-1.5 flex items-center gap-3 rounded-md bg-accent-soft px-3 py-2 text-sm text-text-accent-on-soft"
				role="status"
				aria-live="polite"
			>
				<span class="size-2 animate-pulse rounded-full bg-status-danger" aria-hidden="true"></span>
				<span class="tabular-nums">录音中 {formatRecordDuration(recordElapsed)}</span>
				<button
					type="button"
					class="link-btn ml-auto focus-ring"
					onclick={cancelRecording}>取消</button
				>
				<Button
					type="button"
					size="sm"
					variant="primary"
					shape="pill"
					loading={recordBusy}
					onclick={() => void stopRecording()}>
					<Send class="size-3.5" strokeWidth={2} />发送
				</Button>
			</div>
		{/if}
		<!-- 输入栏动作折叠：默认只露「更多」主按钮；语音/图片/文件收进展开面板，选完或点空白/Esc 自动收起 -->
		<div class="flex flex-col gap-2" bind:this={actionsRoot}>
			{#if actionsOpen && hasHiddenActions}
				<div
					id="chat-actions-panel"
					role="group"
					aria-label="更多操作"
					class="flex gap-2 rounded-lg border border-border-default bg-surface-primary p-2 shadow-raised-md"
				>
					{#if hasVoiceEntry}
						<button
							type="button"
							class="hover-btn flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md px-3 text-sm text-text-primary transition-colors duration-standard focus-ring disabled:opacity-50"
							onclick={() => {
								actionsOpen = false;
								void startRecording();
							}}
							disabled={recordBusy || Boolean(recording) || imageUploading || chat.sending}
							aria-label="录制语音"
							aria-busy={recordBusy || undefined}
						>
							<Mic class="size-4 shrink-0 text-text-secondary" strokeWidth={2} />语音
						</button>
					{/if}
					{#if hasMediaEntry}
						<button
							type="button"
							class="hover-btn flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md px-3 text-sm text-text-primary transition-colors duration-standard focus-ring disabled:opacity-50"
							onclick={pickImage}
							disabled={imageUploading || chat.sending}
							aria-label={chat.sendVideo ? '发送图片或视频' : '发送图片'}
							aria-busy={imageUploading || undefined}
						>
							{#if imageUploading}
								<span class="spinner size-4" aria-hidden="true"></span>
							{:else}
								<ImageIcon class="size-4 shrink-0 text-text-secondary" strokeWidth={2} />
							{/if}
							{chat.sendVideo ? '图片 / 视频' : '图片'}
						</button>
					{/if}
					{#if hasFileEntry}
						<button
							type="button"
							class="hover-btn flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md px-3 text-sm text-text-primary transition-colors duration-standard focus-ring disabled:opacity-50"
							onclick={pickFile}
							disabled={imageUploading || chat.sending}
							aria-label="发送文件"
						>
							<FileText class="size-4 shrink-0 text-text-secondary" strokeWidth={2} />文件
						</button>
					{/if}
				</div>
			{/if}
			<div class="flex items-center gap-2.5">
				{#if hasHiddenActions}
					<button
						type="button"
						class="hover-btn hit-slop scale-btn flex size-10 shrink-0 items-center justify-center rounded-full border border-border-default bg-surface-primary text-text-secondary shadow-raised-sm transition-colors duration-standard focus-ring disabled:opacity-50"
						onclick={() => (actionsOpen = !actionsOpen)}
						aria-label={actionsOpen ? '收起更多操作' : '更多操作'}
						aria-expanded={actionsOpen}
						aria-controls={actionsOpen ? 'chat-actions-panel' : undefined}
						aria-busy={imageUploading || undefined}
					>
						{#if imageUploading}
							<span class="spinner size-4" aria-hidden="true"></span>
						{:else}
							<Plus
								class="size-4 transition-transform duration-standard {actionsOpen ? 'rotate-45' : ''}"
								strokeWidth={2}
							/>
						{/if}
					</button>
					<!-- 媒体入口：图片 chat_image / 视频 chat_video 上传 → type=image/video 消息 -->
					<input
						bind:this={imageFileEl}
						type="file"
						accept={mediaAccept}
						class="hidden"
						aria-hidden="true"
						tabindex="-1"
						onchange={handleImagePicked}
					/>
					{#if hasFileEntry}
						<!-- 文件入口：任意文件走 chat_file；同一处理器按 MIME 路由 -->
						<input
							bind:this={fileEl}
							type="file"
							class="hidden"
							aria-hidden="true"
							tabindex="-1"
							onchange={handleImagePicked}
						/>
					{/if}
				{/if}
				<div class="relative flex h-11 flex-1 items-center rounded-md input-surface px-3.5">
				{#if mentionOpen}
					<!-- 提及选择浮层：贴在输入框上方（输入栏在底部），键盘 ↑↓ 选择、Enter 确认、Esc 关闭 -->
					<div
						class="absolute bottom-full left-0 right-0 mb-2 max-h-56 overflow-y-auto rounded-lg border border-border-default bg-surface-primary p-1 shadow-raised-md"
						id="mention-listbox"
						role="listbox"
						aria-label="提及群成员"
					>
						{#each mentionList as m, i (m.id)}
							<button
								type="button"
								id={`mention-opt-${m.id}`}
								role="option"
								aria-selected={i === mentionIndex}
								class="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm focus-ring {i ===
								mentionIndex
									? 'bg-accent-soft text-text-accent-on-soft'
									: 'text-text-primary hover:bg-interactive-hover'}"
								onmousedown={(e) => {
									e.preventDefault(); // 别让输入框失焦
									applyMention(m.name);
								}}
							>
								<span class="truncate">{m.name}</span>
								<span class="ml-auto shrink-0 font-mono text-xxs text-text-secondary">{m.id}</span>
							</button>
						{/each}
					</div>
				{/if}
				<input
					type="text"
					aria-label="消息输入框"
					role="combobox"
					aria-expanded={mentionOpen}
					aria-controls={mentionOpen ? 'mention-listbox' : undefined}
					aria-activedescendant={mentionOpen ? `mention-opt-${mentionList[mentionIndex]?.id}` : undefined}
					aria-autocomplete="list"
					bind:this={inputEl}
					bind:value={chat.inputVal}
					onfocus={() => {
						inputFocused = true;
						// 草稿以 @ 结尾时，聚焦后再弹出候选（进入会话时不自动弹）
						syncMentionQuery();
					}}
					onblur={() => {
						inputFocused = false;
					}}
					oninput={(e) => {
						chat.handleInputChange(e);
						syncMentionQuery();
					}}
					onkeydown={(e) => {
						if (mentionOpen) {
							if (e.key === 'ArrowDown') {
								e.preventDefault();
								mentionIndex = (mentionIndex + 1) % mentionList.length;
								return;
							}
							if (e.key === 'ArrowUp') {
								e.preventDefault();
								mentionIndex = (mentionIndex - 1 + mentionList.length) % mentionList.length;
								return;
							}
							if (e.key === 'Enter' && !e.isComposing) {
								e.preventDefault();
								applyMention(mentionList[mentionIndex].name);
								return;
							}
							if (e.key === 'Escape') {
								e.preventDefault();
								mentionQuery = null;
								return;
							}
						}
						// IME 组合中的回车是选词确认，不能当发送（中文输入法致命）
						if (e.key === 'Enter' && !e.isComposing) send();
					}}
					placeholder="发消息…"
					class="flex-1 bg-transparent text-text-primary text-md"
				/>
			</div>

			<button
				type="button"
				class="hover-btn hit-slop scale-btn flex size-10 shrink-0 items-center justify-center rounded-full border transition-colors duration-standard focus-ring
					{chat.inputVal.trim() && !chat.sending
					? 'border-transparent bg-accent-default text-text-on-accent shadow-raised-sm'
					: 'border-border-default bg-surface-primary text-text-secondary shadow-raised-sm'}
					{chat.sending ? 'pointer-events-none opacity-soft' : ''}"
				onclick={send}
				aria-label="发送"
				aria-busy={chat.sending || undefined}
				disabled={!chat.inputVal.trim() || chat.sending}
			>
				{#if chat.sending}
					<span class="spinner size-4" aria-hidden="true"></span>
				{:else}
					<Send class="size-4 translate-x-px {chat.inputVal.trim() ? '' : 'text-text-secondary'}" strokeWidth={2} />
				{/if}
			</button>
			</div>
		</div>
	</ChatColumn>
</div>
