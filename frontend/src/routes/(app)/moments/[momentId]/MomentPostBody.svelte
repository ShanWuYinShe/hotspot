<script lang="ts">
	import { goto } from '$app/navigation';
	import { MapPin, Heart, MessageCircle, Bookmark, Image as ImageIcon } from '@lucide/svelte';
	import Avatar from '@/components/shared/Avatar.svelte';
	import Badge from '@/components/data-display/Badge.svelte';
	import EmptyState from '@/components/data-display/EmptyState.svelte';
	import SectionHead from '@/components/home/SectionHead.svelte';
	import InfiniteSentinel from '@/components/list/InfiniteSentinel.svelte';
	import ListEnd from '@/components/data-display/ListEnd.svelte';
	import ImageViewer from '@/components/overlays/ImageViewer.svelte';
	import { fadeImage, presetImageUrl, presetSrcSet } from '@/lib/images';
	import { countPop, enterOnce, popOn } from '@/lib/motion';
	// 点击驱动的 pop 计数（仅点击处理器递增；liked/saved 初始同步不播）
	let likePop = $state(0);
	let savePop = $state(0);
	let commentPops = $state<Record<string, number>>({});
	import { ROUTES } from '@/lib/routes';
	import FallbackImage from '@/components/data-display/FallbackImage.svelte';
	import { platform } from '@/stores/platform.svelte';
	import { auth } from '@/stores/auth.svelte';

	// 动态详情内容体：作者/正文/图片（单图按原比例、多图网格）/操作条/评论区。
	// 评论输入器统一由页面 footer 的常驻贴底栏承载（全端同形态），本组件只负责内容体与评论区骨架。
	// 页面私有组件（colocate），由 moments/[momentId]/+page.svelte 渲染。
	//
	// R13 视觉改版口径（对齐 MomentCard 已升级语言）：
	// - 作者行 昵称 14px semibold、头像 44/36、位置+时间 11px 次级；正文 14px/1.75 阅读行高；
	// - 标签回归标准胶囊（h-6，无描边无投影，避免「底色+描边+投影」三层堆叠）；
	// - 操作行图标 18 + 计数 12px tabular，点赞态用 accent（与卡片一致，不再用 danger 红）；
	// - 评论行昵称 14 semibold / 正文 14 / 时间 11；
	// - 评论区「方案 B」（设计稿 748:48）：楼中楼去掉灰底卡片/描边/内距（回复块与主评论文字列
	//   同轴 x=48），回复头像 20 + 头像右 8px 内容列（回复头/正文/动作 x=28）；主评论头像底中心
	//   到首条回复头像左缘画 1.25px/0.35 建筑导引线（纯静态 CSS 装饰，随主评论行高自适应）；
	//   动作行 点赞组 14+4+11 Medium、与「回复」间距 16、整行 44px 有效热区；作者徽章 28×16/r4/10px；
	// - 评论区分区标题改用全站 SectionHead 原语，空态走 EmptyState（裸图标 28）。

	export interface MomentComment {
		/** 真实 comment_id（reactions/set target_id 用） */
		id: string;
		userId: string;
		user: string;
		avatar: string;
		text: string;
		time: string;
		likes: number;
		liked: boolean;
		/** 软删除占位（comments/delete：content 清空，展示「该评论已删除」） */
		isDeleted: boolean;
		/** 一级回复（spec: 两级评论模型；fetch 顶层列表的 top_replies 预览） */
		replies: MomentComment[];
		/** 回复总数（comments/fetch 的 replies_count；> replies.length 表示预览被截断） */
		repliesCount: number;
	}

	export interface MomentData {
		id: string;
		/** 作者 user_id（spec: UserInfo.user_id），用于作者卡跳转。 */
		authorId: string;
		user: string;
		avatar: string;
		location: string;
		/** 全部图片 URL（无图为空数组；首图兼作单图封面） */
		images: string[];
		/** 每张图片原始宽高（spec MediaAsset.width/height）：用于图片加载前按比例占位。
		 *  缺省 null 时不写 width/height 属性（浏览器自然行为）。 */
		imageSizes?: Array<{ width: number | null; height: number | null }>;
		content: string;
		time: string;
		likes: number;
		tag: string;
		comments: MomentComment[];
	}

	let {
		moment,
		comments,
		commentCount,
		hasMoreComments,
		loadingMoreComments,
		liked,
		saved,
		newCommentId = null,
		newReplyId = null,
		onToggleLike,
		onToggleSave,
		onCommentClick,
		onReply,
		onExpandReplies,
		onToggleCommentLike,
		onReportComment,
		onDeleteComment,
		onLoadMoreComments
	}: {
		moment: MomentData;
		comments: MomentComment[];
		commentCount: number;
		/** 评论 cursor 分页：还有下一页（null cursor 时不渲染加载更多） */
		hasMoreComments: boolean;
		loadingMoreComments: boolean;
		liked: boolean;
		saved: boolean;
		/** 本次新增的评论/回复 id：仅它们播放 160ms 进场；初始加载/缓存不播 */
		newCommentId?: string | null;
		newReplyId?: string | null;
		onToggleLike: () => void;
		onToggleSave: () => void;
		/** 操作条评论计数点击：滚动到评论区并聚焦输入栏 */
		onCommentClick: () => void;
		/** 评论区"回复"点击：携带目标评论 ID，页面聚焦输入栏并 @ 对方（提交带 parent_id） */
		onReply: (user: string, commentId: string) => void;
		/** 「查看全部回复」点击：页面拉取 fetch_replies 全量并回填 */
		onExpandReplies: (commentId: string) => void | Promise<void>;
		/** 评论点赞切换（reactions/set target_type='comment'） */
		onToggleCommentLike: (commentId: string) => void;
		/** 评论举报（reports/create target_type='comment'） */
		onReportComment: (commentId: string) => void;
		/** 删除自己的评论（comments/delete，作者本人；页面负责确认层） */
		onDeleteComment: (commentId: string) => void;
		onLoadMoreComments: () => void;
	} = $props();

	// 大图查看器状态
	let viewerOpen = $state(false);
	let viewerIndex = $state(0);

	const cover = $derived(moment.images[0] ?? '');
	// 画廊主图索引（多图时由底部缩略图导航切换；点击主图进入全屏查看器）
	let imageIndex = $state(0);
	const currentImage = $derived(moment.images[imageIndex] ?? cover);
	const currentSize = $derived(moment.imageSizes?.[imageIndex] ?? null);

	// P0-2: 双层画廊交叉淡入（保留旧图直到新图加载完成，消除切图时的灰底闪烁与背景瞬变）
	let outgoingImage = $state<string | null>(null);
	let outgoingSize = $state<{ width: number | null; height: number | null } | null>(null);
	let outgoingBackdrop = $state<string | null>(null);
	let incomingReady = $state(true);
	let crossfadeTimer: ReturnType<typeof setTimeout> | null = null;

	function switchImage(index: number) {
		if (index === imageIndex) return;
		if (crossfadeTimer) {
			clearTimeout(crossfadeTimer);
			crossfadeTimer = null;
		}
		imageFailed = false;
		outgoingImage = currentImage;
		outgoingSize = currentSize;
		outgoingBackdrop = presetImageUrl(currentImage, 'cover', 800);
		incomingReady = false;
		imageIndex = index;

		// 300ms 安全兜底（弱网/离线时优雅回退，不阻断交互）
		crossfadeTimer = setTimeout(() => {
			incomingReady = true;
			outgoingImage = null;
			outgoingBackdrop = null;
		}, 300);
	}

	function onIncomingReady() {
		incomingReady = true;
		if (crossfadeTimer) clearTimeout(crossfadeTimer);
		crossfadeTimer = setTimeout(() => {
			outgoingImage = null;
			outgoingBackdrop = null;
		}, 140);
	}

	/** 画廊图片加载失败兜底：改由状态驱动隐藏破图图标——不再命令式追加 opacity-0：
	 *  Tailwind 生成顺序里 opacity-100 排在 opacity-0 之后，两个类同挂时 opacity-100
	 *  恒胜出，破图照样裸露（2026-12 实测复现：dev 媒体对象缺失时详情页顶部破图）。
	 *  img 仍留在 DOM 且 opacity-0：保留 width/height 比例占位（避免容器高度塌陷成
	 *  「一长条」后「共 N 张」角标错位）与 alt 文本可访问性；可见层改由 cardFallback
	 *  降级面承接（与 MediaCard / 鸿蒙同口径）。 */
	let imageFailed = $state(false);

	function onGalleryImageError() {
		imageFailed = true;
	}
	// moment.likes 由父页维护（服务端快照 + 本页乐观增量，已含本人状态），
	// 这里不能再按 liked 叠加——否则刷新后计数双倍。
	const likeCount = $derived(moment.likes);
	const isDesktop = $derived(platform.platform === 'desktop');
</script>

<!-- 评论区操作条/评论行共用的轻量动作按钮语言（图标 18 + 12px tabular 计数） -->
{#snippet countText(value: number)}
	<span class="text-sm font-medium tabular-nums">{value}</span>
{/snippet}

<!-- 统一度极高的沉浸式画卷流，消除碎片化盒子嵌套与底色割裂 -->
<article class="flex flex-col flex-1 min-h-full overflow-hidden rounded-none sm:rounded-lg bg-surface-island p-0 sm:p-5 md:p-7 shadow-none sm:shadow-xs">
	<!-- 1. 画廊 hero（单图：整幅展陈；多图：主图 + 底部缩略图导航）
	     设计：主图**宽度始终撑满内容卡（w-full），高度按图片自身比例（h-auto）**，因此
	     任何分辨率下图片盒子比例恒等于图片宽高比、左右不出现任何留白/模糊铺底（2026-10-29
	     用户反馈「任何时候都不应该让图片出现两遍空白」）。不再用 max-h 压缩高度——高图
	     只是更高、由页面滚动承载，绝不为适配视口把盒子压成异形。ambient matte 仅保留为
	     图片加载失败时的兜底底色。多图：主图 + 横向缩略图条画廊导航（点击缩略图内联切换
	     主图，点击主图进全屏查看器），右下角页码 N / M。 -->
	{#if cover}
		<div class="pb-5">
			<!-- 图片区：移动端通栏满宽直角铺满（0 边距）；平板/桌面出血到卡片边缘并保留顶部圆角 -->
			<div class="relative overflow-hidden sm:-mx-5 sm:-mt-5 md:-mx-7 md:-mt-7">
				<div class="relative overflow-hidden rounded-none sm:rounded-t-lg bg-surface-subtle">
					<!-- 移动端顶部渐变暗影层（Scrim）：确保顶部浮动白标头/白按钮在任意明亮天空图下均具备超高辨识度与现代沉浸感 -->
					<div class="pointer-events-none absolute inset-x-0 top-0 h-28 z-10 sm:hidden" style="background:var(--cst-surface-card-scrim-top);"></div>
					{#if outgoingBackdrop}
						<img
							src={outgoingBackdrop}
							alt=""
							aria-hidden="true"
							class="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-soft transition-opacity duration-rapid ease-standard {incomingReady ? 'opacity-0' : 'opacity-soft'}"
							style="filter:blur(var(--cst-blur-lg));"
						/>
					{/if}
					<img
						data-gallery-backdrop
						src={presetImageUrl(currentImage, 'cover', 800)}
						alt=""
						aria-hidden="true"
						loading="lazy"
						decoding="async"
						class="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover transition-opacity duration-rapid ease-standard {imageFailed ? 'opacity-0' : incomingReady ? 'opacity-soft' : 'opacity-0'}"
						style="filter:blur(var(--cst-blur-lg));"
					/>
					<div class="pointer-events-none absolute inset-0" style="background:var(--cst-surface-media-scrim-card);"></div>
					{#if imageFailed}
						<!-- 图片加载失败：可见层改由 cardFallback 降级面 + Photo 水印承接（与 MediaCard /
						     鸿蒙 CardFallbackBackground 同口径）；主图与 ambient matte 同时隐藏，
						     不再露出浏览器原生破图图标与 alt 文本。 -->
						<div class="surface-card-fallback absolute inset-0 flex items-center justify-center">
							<ImageIcon class="size-10 text-accent-default opacity-watermark" strokeWidth={1.5} aria-hidden="true" />
						</div>
					{/if}
					<button
						type="button"
						class="relative z-10 block w-full cursor-zoom-in focus-ring"
						aria-label="查看大图"
						onclick={() => {
							viewerIndex = imageIndex;
							viewerOpen = true;
						}}
					>
						{#if outgoingImage}
							<img
								data-gallery-outgoing
								src={presetImageUrl(outgoingImage, 'cover', 1600)}
								srcset={presetSrcSet(outgoingImage, 'cover')}
								sizes="(min-width: 768px) 50.75rem, 100vw"
								alt=""
								aria-hidden="true"
								width={outgoingSize?.width ?? undefined}
								height={outgoingSize?.height ?? undefined}
								decoding="async"
								class="pointer-events-none absolute inset-0 block h-full w-full object-contain transition-opacity duration-rapid ease-standard {incomingReady ? 'opacity-0' : 'opacity-100'}"
							/>
						{/if}
						<img
							data-gallery-image
							src={presetImageUrl(currentImage, 'cover', 1600)}
							srcset={presetSrcSet(currentImage, 'cover')}
							sizes="(min-width: 768px) 50.75rem, 100vw"
							alt="动态图片"
							width={currentSize?.width ?? undefined}
							height={currentSize?.height ?? undefined}
							loading={imageIndex === 0 ? 'eager' : 'lazy'}
							fetchpriority={imageIndex === 0 ? 'high' : 'auto'}
							decoding="async"
							class="media-grade block h-auto w-full object-contain transition-opacity duration-rapid ease-standard {imageFailed ? 'opacity-0' : incomingReady ? 'opacity-100' : 'opacity-0'}"
							onload={() => onIncomingReady()}
							onerror={() => {
								onGalleryImageError();
								onIncomingReady();
							}}
						/>
					</button>
					{#if moment.images.length > 1}
						<span class="media-badge pointer-events-none absolute bottom-3 right-3 z-2 shadow-xs" aria-hidden="true">
							{imageIndex + 1} / {moment.images.length}
						</span>
					{/if}
				</div>
			</div>
			{#if moment.images.length > 1}
				<!-- 画廊缩略图导航：点击内联切换主图（不打开全屏）；选中态 accent 描边 + 全不透明，
				     其余降透明度保持层次；窄屏横向滚动。 -->
				<!-- -mx-1/px-1/py-1：给选中态 ring（画在按钮边界外 2px）留出绘制空间，
				     否则会被 overflow-x-auto 在左右/上下边缘裁掉一部分（2026-10-30 用户反馈）。 -->
				<div class="mt-3 flex items-center gap-2 overflow-x-auto px-4 sm:px-1 sm:-mx-1 py-1" role="group" aria-label="图片缩略图">
					{#each moment.images as img, i (img + i)}
						<button
							type="button"
							aria-pressed={i === imageIndex}
							aria-label={`第 ${i + 1} 张图片`}
							class="relative size-14 shrink-0 overflow-hidden rounded-md transition-[opacity,transform,box-shadow] duration-standard ease-standard focus-ring active:scale-95 {i === imageIndex
								? 'opacity-100 ring-2 ring-accent-default shadow-raised-sm'
								: 'opacity-dim hover:opacity-100'}"
							onclick={() => switchImage(i)}
						>
							<FallbackImage
								src={img}
								alt=""
								preset="thumb"
								width={200}
								class="size-full"
							/>
						</button>
					{/each}
				</div>
			{/if}
		</div>
	{:else if !moment.content && moment.location}
		<div class="relative mb-5 mx-4 sm:mx-0 flex h-cover-height-lg flex-col items-center justify-center gap-2 overflow-hidden rounded-lg bg-accent-soft/30">
			<MapPin size={28} class="text-accent-default" strokeWidth={1.5} />
			<span class="text-xs text-text-secondary">来自 {moment.location} 的瞬间</span>
		</div>
	{/if}


	<!-- 2. 作者 Header：头像（桌面 44 / 移动 36）+ 昵称 14 semibold + 位置·时间 11 次级 -->
	<header class="flex items-center justify-between gap-3 pb-4 px-4 sm:px-0 {cover ? '' : 'pt-2 sm:pt-0'}">
		<div class="flex min-w-0 items-center gap-3">
			<button
				type="button"
				class="hover-btn hit-slop shrink-0 cursor-pointer overflow-hidden rounded-full p-0 focus-ring {isDesktop ? 'size-11' : 'size-9'}"
				aria-label={`查看${moment.user}的个人主页`}
				onclick={() => { if (moment.authorId) void goto(ROUTES.user(moment.authorId)); }}
			>
				<Avatar src={moment.avatar} name={moment.user} size={isDesktop ? 'lg' : 'md'} />
			</button>
			<div class="min-w-0 flex-1">
				<button
					type="button"
					class="link-btn hit-slop-44 -my-2 block truncate rounded-sm py-2 text-left text-md font-semibold text-text-primary hover:text-accent-default focus-ring"
					onclick={() => { if (moment.authorId) void goto(ROUTES.user(moment.authorId)); }}
				>
					{moment.user}
				</button>
				<div class="mt-0.5 flex items-center gap-1.5 text-sm text-text-secondary">
					{#if moment.location}
						<span class="flex min-w-0 items-center gap-1 font-medium text-accent-default">
							<MapPin class="size-3.5 shrink-0" strokeWidth={1.75} />
							<span class="truncate">{moment.location}</span>
						</span>
						<span class="opacity-muted" aria-hidden="true">·</span>
					{/if}
					<span class="shrink-0 tabular-nums">{moment.time}</span>
				</div>
			</div>
		</div>
	</header>

	<!-- 3. 正文叙述：14px / 1.75 阅读行高（与卡片 12px 摘要拉开层级） -->
	{#if moment.content}
		<p class="select-text whitespace-pre-wrap break-words pb-3 text-md font-normal leading-copy tracking-normal text-text-primary px-4 sm:px-0">
			{moment.content}
		</p>
	{/if}

	<!-- 4. 话题标签：标准胶囊档（h-6 + leading-none），只保留一层 accent 淡底 -->
	{#if moment.tag}
		<div class="pb-4 px-4 sm:px-0">
			<Badge size="md" tone="accent">#{moment.tag}</Badge>
		</div>
	{/if}

	<!-- 5. 交互动作条：所有端都在内容内展示（2026-10-29 移除移动端底部独立动作条，避免与输入器叠成两条横杠） -->
	<div class="flex items-center justify-between py-3 px-4 sm:px-0">
			<div class="flex items-center gap-6">
				<button
					type="button"
					class="hover-action hit-slop-44 flex items-center gap-1.5 py-1 focus-ring transition-colors {liked ? 'text-accent-default' : 'text-text-secondary hover:text-text-primary'}"
					aria-label={liked ? '取消点赞' : '点赞'}
					aria-pressed={liked}
					onclick={() => {
						if (!liked) likePop += 1;
						onToggleLike();
					}}
				>
					<span class="inline-flex" use:popOn={likePop}>
						<Heart class="size-4.5" strokeWidth={1.75} fill={liked ? 'currentColor' : 'none'} />
					</span>
					<span use:countPop={likePop} class="text-sm font-medium tabular-nums">{likeCount}</span>
				</button>
				<button
					type="button"
					class="hover-action hit-slop-44 flex items-center gap-1.5 py-1 text-text-secondary transition-colors hover:text-text-primary focus-ring"
					aria-label="查看评论"
					onclick={onCommentClick}
				>
					<MessageCircle class="size-4.5" strokeWidth={1.75} />
					{@render countText(commentCount)}
				</button>
			</div>
			<div class="flex items-center gap-4">
				<button
					type="button"
					class="hover-action hit-slop-44 flex items-center gap-1.5 py-1 focus-ring transition-colors {saved ? 'text-accent-default' : 'text-text-secondary hover:text-text-primary'}"
					aria-label={saved ? '取消收藏' : '收藏'}
					aria-pressed={saved}
					onclick={() => {
						if (!saved) savePop += 1;
						onToggleSave();
					}}
				>
					<span class="inline-flex" use:popOn={savePop}>
						<Bookmark class="size-4.5" strokeWidth={1.75} fill={saved ? 'currentColor' : 'none'} />
					</span>
				</button>
			</div>
		</div>

	<!-- 6. 评论讨论区：与动作条之间用一条内容分隔发丝线（非卡片边界），自然在画卷内延展 -->
	<section class="mt-2 flex-1 border-t border-border-subtle/40 pt-6 px-4 sm:px-0" id="moment-comments">
		<SectionHead title="评论讨论" count={commentCount} />
		{#if comments.length === 0}
			<div class="py-4">
				<EmptyState bare title="还没有评论" description="来说点什么吧，成为第一个评论的人。">
					{#snippet icon()}
						<MessageCircle class="size-6 text-text-secondary opacity-50" strokeWidth={1.5} />
					{/snippet}
				</EmptyState>
			</div>
		{/if}
		<div class="flex flex-col divide-y divide-border-subtle/30">
			{#each comments as c (c.id)}
				<div class="py-4 first:pt-0 last:pb-0" use:enterOnce={c.id === newCommentId}>
					<div class="flex gap-3">
						<div class="relative shrink-0">
							{#if c.replies.length > 0}
								<!-- 楼中楼建筑导引线（方案 B）：从主评论头像底部中心 (x=18) 垂直下探，
								     以圆角 sm 档（12px）圆弧右转、收敛于首条回复头像左缘左侧 6px（x=42）。
								     1.25px 描边 / 0.35 透明度 / text-secondary；纯静态装饰（无动效，
								     reduced-motion 天然无影响），不参与读屏与命中测试。
								     -bottom = 回复块 mt-3.5（0.875rem）+ 回复头像半高（0.625rem）：末端始终
								     落在首条回复头像的垂直中心，主评论正文换行时随行高自然拉长（与端上实测同口径）。 -->
								<div
									data-thread-line
									class="pointer-events-none absolute left-[1.125rem] top-[2.625rem] -bottom-[1.5rem] w-[1.5rem] rounded-bl-sm border-b-[1.25px] border-l-[1.25px] border-text-secondary opacity-35"
									aria-hidden="true"
								></div>
							{/if}
							<button
								type="button"
								class="hover-btn hit-slop-44 rounded-full focus-ring"
								aria-label={`查看${c.user}的个人主页`}
								onclick={() => { if (c.userId) void goto(ROUTES.user(c.userId)); }}
							>
								<Avatar src={c.avatar} name={c.user} size="md" />
							</button>
						</div>
						<div class="min-w-0 flex-1">
							<div class="flex items-center justify-between gap-2">
								<div class="flex items-center gap-1.5 min-w-0">
									<button
										type="button"
										class="link-btn hit-slop-44 truncate rounded-sm py-1 text-left text-sm font-semibold text-text-primary hover:text-accent-default focus-ring transition-colors"
										onclick={() => { if (c.userId) void goto(ROUTES.user(c.userId)); }}
									>{c.user}</button>
									{#if c.userId && c.userId === moment.authorId}
										<!-- 作者微徽章 28×16 / r4 / 10px（与昵称间距 6px） -->
										<Badge tone="accent" size="author">作者</Badge>
									{/if}
								</div>
								<span class="shrink-0 text-xs tabular-nums text-text-secondary">{c.time}</span>
							</div>
							{#if c.isDeleted}
								<p class="mt-1 text-sm italic leading-relaxed text-text-secondary">该评论已删除</p>
							{:else}
								<p class="mt-1.5 break-words text-sm leading-relaxed text-text-primary">{c.text}</p>
								<!-- 动作行（设计稿 top=54 / 行高 15）：点赞组 = 心形 14 + 间距 4 + 计数 11px Medium；
								     点赞组与「回复」间距 16；整行垂直居中。h-[18px]（18px）+ hit-slop-44 = 44px 有效热区，
								     去掉旧的 -my-2/py-2 垂直偏移 hack（不靠负边距撑热区）。 -->
								<div class="mt-1 flex items-center gap-4">
									<button
										type="button"
										class="hover-action hit-slop-44 flex h-[18px] items-center gap-1 leading-none focus-ring transition-colors {c.liked ? 'text-accent-default' : 'text-text-secondary hover:text-text-primary'}"
										aria-label={c.liked ? '取消点赞评论' : '点赞评论'}
										aria-pressed={c.liked}
										onclick={() => {
											if (!c.liked) commentPops = { ...commentPops, [c.id]: (commentPops[c.id] ?? 0) + 1 };
											onToggleCommentLike(c.id);
										}}
									>
										<span class="inline-flex" use:popOn={commentPops[c.id] ?? 0}>
											<Heart class="size-4" strokeWidth={1.5} fill={c.liked ? 'currentColor' : 'none'} />
										</span>
										<span use:countPop={commentPops[c.id] ?? 0} class="text-xs font-medium tabular-nums">{c.likes}</span>
									</button>
									<button
										type="button"
										class="hover-action hit-slop-44 flex h-[18px] items-center text-xs font-medium leading-none text-text-secondary transition-colors hover:text-text-primary focus-ring"
										onclick={() => onReply(c.user, c.id)}
									>回复</button>
									{#if c.userId && c.userId === auth.user?.user_id}
										<button
											type="button"
											class="hover-action hit-slop-44 flex h-[18px] items-center text-xs leading-none text-text-secondary transition-colors hover:text-status-danger focus-ring"
											aria-label="删除我的评论"
											onclick={() => onDeleteComment(c.id)}
										>删除</button>
									{:else if c.userId && c.userId !== auth.user?.user_id}
										<button
											type="button"
											class="hover-action desktop-reveal hit-slop-44 flex h-[18px] items-center text-xs leading-none text-text-secondary transition-colors hover:text-status-danger focus-ring"
											aria-label={`举报 ${c.user} 的评论`}
											onclick={() => onReportComment(c.id)}
										>举报</button>
									{/if}
								</div>
							{/if}
						</div>
					</div>
					{#if c.replies.length > 0}
						<!-- 楼中楼回复区（方案 B）：去掉灰底卡片/描边/内距改透明，回复块与主评论文字列同轴（x=48）；
						     回复头像 20 + 头像右 8px 内容列 → 回复头/正文/回复动作统一 x=28。 -->
						<div class="mt-3.5 flex flex-col gap-2.5 pl-12">
							{#each c.replies as r (r.id)}
								<div class="flex items-start gap-2" use:enterOnce={r.id === newReplyId}>
									<button
										type="button"
										class="hover-btn hit-slop-44 shrink-0 rounded-full focus-ring"
										aria-label={`查看${r.user}的个人主页`}
										onclick={() => { if (r.userId) void goto(ROUTES.user(r.userId)); }}
									>
										<Avatar src={r.avatar} name={r.user} size="xs" />
									</button>
									<div class="min-w-0 flex-1">
										<div class="flex items-center justify-between gap-2">
											<div class="flex min-w-0 items-center gap-2">
												<!-- 昵称 + 作者微徽章（间距 6px）为一组，与「回复/@对方」组间 8px -->
												<div class="flex min-w-0 items-center gap-1.5">
													<button
														type="button"
														class="link-btn hit-slop-44 truncate rounded-sm py-0.5 text-left text-xs font-semibold text-text-primary hover:text-accent-default focus-ring transition-colors"
														onclick={() => { if (r.userId) void goto(ROUTES.user(r.userId)); }}
													>{r.user}</button>
													{#if r.userId && r.userId === moment.authorId}
														<Badge tone="accent" size="author">作者</Badge>
													{/if}
												</div>
												{#if !r.isDeleted}
													<span class="shrink-0 text-xxs text-text-secondary">回复</span>
													<span class="shrink-0 text-xxs font-medium text-text-secondary">@{c.user}</span>
												{/if}
											</div>
											<span class="shrink-0 text-xxs tabular-nums text-text-secondary">{r.time}</span>
										</div>
										{#if r.isDeleted}
											<p class="mt-1 text-xs italic leading-relaxed text-text-secondary">该评论已删除</p>
										{:else}
											<p class="mt-1 break-words text-xs leading-relaxed text-text-primary">{r.text}</p>
											<div class="mt-1.5 flex items-center gap-3">
												<button
													type="button"
													class="hover-action hit-slop-44 flex h-[18px] items-center text-xs font-medium leading-none text-text-secondary transition-colors hover:text-text-primary focus-ring"
													onclick={() => onReply(r.user, c.id)}
												>回复</button>
											</div>
										{/if}
									</div>
								</div>
							{/each}
							{#if c.repliesCount > c.replies.length}
								<button
									type="button"
									class="link-btn self-start pl-7 text-xs font-medium text-accent-default hover:underline focus-ring"
									onclick={() => onExpandReplies(c.id)}
								>查看全部 {c.repliesCount} 条回复</button>
							{/if}
						</div>
					{/if}
				</div>
			{/each}
		</div>
		{#if hasMoreComments}
			<!-- 滚到评论区底部自动加载更多评论，不再需要手动点按钮 -->
			<div class="mt-4">
				<InfiniteSentinel
					hasMore={hasMoreComments}
					loading={loadingMoreComments}
					onLoadMore={onLoadMoreComments}
				/>
			</div>
		{:else if comments.length > 0}
			<div class="mt-4">
				<ListEnd />
			</div>
		{/if}
	</section>
</article>

<ImageViewer bind:open={viewerOpen} images={moment.images.map((url) => ({ url, alt: '动态图片' }))} bind:index={viewerIndex} />