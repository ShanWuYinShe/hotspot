package com.hotspot.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.ui.platform.LocalContext
import com.hotspot.app.AppContainer
import com.hotspot.app.data.api.ApiResult
import com.hotspot.app.data.model.GroupInviteItem
import com.hotspot.app.data.model.NotifyItem
import com.hotspot.app.data.model.SystemAnnouncementItem
import com.hotspot.app.ui.components.Avatar
import com.hotspot.app.ui.components.Badge
import com.hotspot.app.ui.components.BadgeTone
import com.hotspot.app.ui.components.ButtonSize
import com.hotspot.app.ui.components.ButtonVariant
import com.hotspot.app.ui.components.EmptyStateIconTone
import com.hotspot.app.ui.components.EmptyState
import com.hotspot.app.ui.components.ErrorState
import com.hotspot.app.ui.components.InlineLoading
import com.hotspot.app.ui.components.ListEnd
import com.hotspot.app.ui.components.ListGroup
import com.hotspot.app.ui.components.LoadingState
import com.hotspot.app.ui.components.PageHeader
import com.hotspot.app.ui.components.SearchInput
import com.hotspot.app.ui.components.SystemCard
import com.hotspot.app.ui.components.TabPills
import com.hotspot.app.util.filterNotifyItems
import com.hotspot.app.ui.components.SystemButton
import com.hotspot.app.ui.components.rememberBottomBandHeight
import androidx.compose.material3.Icon
import androidx.compose.ui.res.painterResource
import com.hotspot.app.R
import com.hotspot.app.ui.theme.AppShapes
import com.hotspot.app.ui.theme.Dimens
import com.hotspot.app.ui.theme.HotSpotColors
import com.hotspot.app.ui.theme.HotSpotTextStyles
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Spacing
import com.hotspot.app.ui.theme.Tokens
import com.hotspot.app.util.TimeFormat
import java.util.Locale
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * 通知中心：列表 + 未读标记 + 全部已读。
 * payload 是多态 JSON（spec/api_spec_notify.md），首版按类型映射标题并从 payload 抽取预览文本。
 */
@Composable
fun NotifyScreen(
    onBack: () -> Unit,
    onOpenUser: (String) -> Unit,
    onOpenMoment: (String) -> Unit,
    onOpenMomentComment: (String, String) -> Unit,
    onOpenGroup: (String) -> Unit,
    onOpenGroupChat: (String) -> Unit,
    onOpenReports: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var items by remember { mutableStateOf<List<NotifyItem>>(emptyList()) }
    var announcements by remember { mutableStateOf<List<SystemAnnouncementItem>>(emptyList()) }
    // C112：待处理入群邀请（画布 1299:3541-3555）。邀请从通知流里提出来单列一组，
    // 对齐 Web InvitesPendingCard / 鸿蒙 buildNotificationListEntries 的 'invites' 分组。
    var invites by remember { mutableStateOf<List<GroupInviteItem>>(emptyList()) }
    var inviteBusyId by remember { mutableStateOf<String?>(null) }
    // (filterId, 文案) 顺序与 Web FILTER_TABS 一致
    val notifyTabs: List<Pair<String, String>> = listOf(
        "all" to "全部",
        "unread" to "未读",
        "reaction" to "点赞",
        "follow" to "关注",
        "comment" to "评论",
        "nearby" to "附近",
        "announcement" to "公告",
    )
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var marking by remember { mutableStateOf(false) }
    var retryKey by remember { mutableIntStateOf(0) }
    var query by remember { mutableStateOf("") }
    var cursor by remember { mutableStateOf<String?>(null) }
    var loadingMore by remember { mutableStateOf(false) }
    var searchLoadingAll by remember { mutableStateOf(false) }
    var categoryLoadingAll by remember { mutableStateOf(false) }
    // 服务端未读总数：首屏只加载 30 条，不能用已加载条目数代替。
    var unreadTotal by remember { mutableIntStateOf(0) }
    // 分类档对齐 Web /notify FILTER_TABS（全部/未读/点赞/关注/评论/附近）：
    // 「未读」走服务端 is_read=false；其余分类语义映射后本地过滤，
    // 但必须先把分页补齐，否则更早的分类通知会因不在首屏而被误判为空。
    var filterId by remember { mutableStateOf("all") }
    val unreadOnly = filterId == "unread"

    suspend fun load() {
        loading = items.isEmpty()
        error = null
        when (val result = AppContainer.notifyRepository.fetch(null, if (unreadOnly) false else null)) {
            is ApiResult.Ok -> {
                items = result.data.items
                cursor = result.data.nextCursor
            }
            is ApiResult.Err -> error = result.error.userMessage
        }
        when (val summary = AppContainer.notifyRepository.unreadSummary()) {
            is ApiResult.Ok -> unreadTotal = summary.data.total
            is ApiResult.Err -> Unit
        }
        loading = false
    }

    LaunchedEffect(retryKey, unreadOnly) {
        // 筛选条件变化时重置分页，交给服务端按 is_read 返回，避免只在已加载页内过滤。
        items = emptyList()
        cursor = null
        load()
    }

    LaunchedEffect(retryKey) {
        when (val result = AppContainer.systemRepository.announcements()) {
            is ApiResult.Ok -> announcements = result.data
            is ApiResult.Err -> Unit
        }
    }

    // C113：待处理入群邀请。加载失败必须可见 —— 通知行无行内接受 / 拒绝（动作只在卡片上），
    // 静默失败会让用户误以为没有待处理邀请（Web / 鸿蒙同口径）。
    LaunchedEffect(retryKey) {
        when (val result = AppContainer.groupRepository.receivedInvites()) {
            is ApiResult.Ok -> invites = result.data.items
            is ApiResult.Err -> Toast.makeText(context, "入群邀请加载失败，请稍后重试", Toast.LENGTH_SHORT).show()
        }
    }

    fun loadMore() {
        val next = cursor ?: return
        if (loadingMore || loading) return
        loadingMore = true
        scope.launch {
            when (val result = AppContainer.notifyRepository.fetch(next, if (unreadOnly) false else null)) {
                is ApiResult.Ok -> {
                    items = (items + result.data.items).distinctBy { it.notifyId }
                    cursor = result.data.nextCursor
                }
                is ApiResult.Err -> Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
            }
            loadingMore = false
        }
    }

    // C112：处理入群邀请（接受 / 拒绝）。成功后从邀请分组与通知流里同时移除该邀请
    // （Web removeInvite 同口径：invites 与 notifies 按 invite_id 一起清）。
    fun respondInvite(invite: GroupInviteItem, accept: Boolean) {
        if (inviteBusyId != null) return
        scope.launch {
            inviteBusyId = invite.inviteId
            val result = if (accept) {
                AppContainer.groupRepository.acceptInvite(invite.inviteId)
            } else {
                AppContainer.groupRepository.rejectInvite(invite.inviteId)
            }
            when (result) {
                is ApiResult.Ok -> {
                    invites = invites.filterNot { it.inviteId == invite.inviteId }
                    // C113：把对应邀请通知标记已读（鸿蒙 / Web 同口径）——
                    // 否则重新进入通知中心该行会回到「新消息」，而行内无接受 / 拒绝
                    //（画布 1299:3615-3618 行内无按钮），变成没有操作入口的死端通知。
                    val inviteNotices = items.filter { payloadString(it, "invite_id") == invite.inviteId }
                    items = items.filterNot { payloadString(it, "invite_id") == invite.inviteId }
                    // 同一次邀请可能有多条通知行（邀请被重复创建时服务端各推一条），必须全部落已读。
                    val unreadNotices = inviteNotices.filter { !it.isRead }
                    if (unreadNotices.isNotEmpty()) {
                        unreadNotices.forEach { AppContainer.notifyRepository.markRead(it.notifyId) }
                        unreadTotal = (unreadTotal - unreadNotices.size).coerceAtLeast(0)
                    }
                    Toast.makeText(
                        context,
                        if (accept) "已加入群组" else "已拒绝邀请",
                        Toast.LENGTH_SHORT,
                    ).show()
                }
                is ApiResult.Err ->
                    Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
            }
            inviteBusyId = null
        }
    }

    // 通知契约没有关键词参数：搜索时先加载完分页（最多 10 页），再本地筛选。
    // 把 loading 纳入 key：首屏未加载完时输入关键词不会漏掉「加载完成后再补全分页」。
    LaunchedEffect(query, retryKey, loading) {
        if (query.isBlank()) {
            // 搜索中被清空时 effect 会被取消，这里复位，避免底部一直显示「正在加载」。
            searchLoadingAll = false
            return@LaunchedEffect
        }
        if (loading) return@LaunchedEffect
        var next: String? = cursor ?: return@LaunchedEffect
        searchLoadingAll = true
        var pages = 0
        while (next != null && pages < 10) {
            when (val result = AppContainer.notifyRepository.fetch(next, if (unreadOnly) false else null)) {
                is ApiResult.Ok -> {
                    items = (items + result.data.items).distinctBy { it.notifyId }
                    cursor = result.data.nextCursor
                    next = result.data.nextCursor
                }
                is ApiResult.Err -> break
            }
            pages += 1
        }
        searchLoadingAll = false
    }

    // 分类档（点赞/关注/评论/附近）可能落在后续分页：切档时补全剩余分页再本地过滤。
    LaunchedEffect(filterId, retryKey, loading) {
        val isCategory = filterId != "all" && filterId != "unread" && filterId != "announcement"
        if (!isCategory || loading) {
            categoryLoadingAll = false
            return@LaunchedEffect
        }
        var next: String? = cursor ?: return@LaunchedEffect
        categoryLoadingAll = true
        var pages = 0
        while (next != null && pages < 10) {
            when (val result = AppContainer.notifyRepository.fetch(next, if (unreadOnly) false else null)) {
                is ApiResult.Ok -> {
                    items = (items + result.data.items).distinctBy { it.notifyId }
                    cursor = result.data.nextCursor
                    next = result.data.nextCursor
                }
                is ApiResult.Err -> break
            }
            pages += 1
        }
        categoryLoadingAll = false
    }

    val filteredItems = remember(items, query, filterId) { filterNotifyItems(items, query, filterId) }
    val tabUnread = unreadTotal
    val colors = HotSpotTheme.colors

    /** 点击通知：先标记已读，再按 payload 跳到对应页面（无可跳转目标时只标已读）。 */
    fun openNotification(item: NotifyItem) {
        if (!item.isRead) {
            scope.launch {
                when (val result = AppContainer.notifyRepository.markRead(item.notifyId)) {
                    // 只更新本地已读态：重新拉首屏会丢掉分页/搜索已加载的条目。
                    is ApiResult.Ok -> {
                        items = if (unreadOnly) {
                            items.filterNot { it.notifyId == item.notifyId }
                        } else {
                            items.map { if (it.notifyId == item.notifyId) it.copy(isRead = true) else it }
                        }
                        unreadTotal = (unreadTotal - 1).coerceAtLeast(0)
                    }
                    is ApiResult.Err -> Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
                }
            }
        }
        val payload = item.payload as? JsonObject ?: return
        fun field(key: String): String? = payload[key]?.jsonPrimitive?.contentOrNull
        when (item.type) {
            "new_follower", "mutual_follow" -> {
                val userId = payload["actor"]?.jsonObject?.get("user_id")?.jsonPrimitive?.contentOrNull
                if (!userId.isNullOrBlank()) onOpenUser(userId)
            }
            "moment_commented", "comment_reply", "mentioned" -> {
                val momentId = field("moment_id")
                val commentId = field("comment_id") ?: field("reply_id")
                if (!momentId.isNullOrBlank()) {
                    if (!commentId.isNullOrBlank()) onOpenMomentComment(momentId, commentId) else onOpenMoment(momentId)
                }
            }
            "nearby_new_moment" -> field("moment_id")?.let(onOpenMoment)
            "group_mentioned" -> field("group_id")?.let(onOpenGroupChat)
            "group_invite_received",
            "group_application_received",
            "group_application_accepted",
            "group_application_rejected",
            -> field("group_id")?.let(onOpenGroup)
            "report_resolved", "report_dismissed" -> onOpenReports()
            "reaction_added" -> if (field("target_type") == "moment") field("target_id")?.let(onOpenMoment)
        }
    }

    Column(Modifier.fillMaxSize()) {
        PageHeader(
            title = "通知",
            onBack = onBack,
            actions = {
                val unreadCount = unreadTotal
                if (unreadCount > 0) {
                    SystemButton(
                        text = if (marking) "处理中…" else "全部已读",
                        onClick = {
                            if (marking) return@SystemButton
                            scope.launch {
                                marking = true
                                when (val result = AppContainer.notifyRepository.markAllRead()) {
                                    // 只更新本地已读态，保留已加载的分页与搜索结果。
                                    is ApiResult.Ok -> {
                                        items = items.map { it.copy(isRead = true) }
                                        unreadTotal = 0
                                    }
                                    is ApiResult.Err -> Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
                                }
                                marking = false
                            }
                        },
                        variant = ButtonVariant.SOFT,
                        size = ButtonSize.SM,
                    )
                }
            },
        )
        Column(Modifier.padding(horizontal = Spacing.lg)) {
            SearchInput(
                value = query,
                onValueChange = { query = it },
                placeholder = if (filterId == "announcement") "搜索公告标题 / 内容…" else "搜索通知内容 / 用户 ID / 类型…",
            )
            Spacer(Modifier.height(Spacing.sm))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(Spacing.lg),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                notifyTabs.forEach { (id, label) ->
                    val selected = id == filterId
                    Column(
                        modifier = Modifier
                            .heightIn(min = 44.dp)
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null,
                            ) { filterId = id }
                            .padding(vertical = Spacing.xs),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(Spacing.xs),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = label,
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                                color = if (selected) colors.textPrimary else colors.textSecondary,
                            )
                            if (id == "all" && tabUnread > 0) {
                                // C75：筛选 tab 计数胶囊对齐 Figma 6 个 BadgeBg（24×16 / 胶囊 / accent 实底 / 10sp Regular 400 行高 16 / 横 8 居中）
                                Box(
                                    modifier = Modifier
                                        .height(16.dp)
                                        .defaultMinSize(minWidth = 24.dp)
                                        .clip(CircleShape)
                                        .background(colors.accent)
                                        .padding(horizontal = Spacing.sm),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text(
                                        text = tabUnread.toString(),
                                        style = TextStyle(
                                            fontSize = Tokens.FontSize.xxs.sp,
                                            lineHeight = 16.sp,
                                            fontWeight = FontWeight.Normal,
                                        ),
                                        color = colors.textOnAccent,
                                        maxLines = 1,
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.height(3.dp))
                        Box(
                            modifier = Modifier
                                .width(if (selected) 20.dp else 0.dp)
                                .height(2.dp)
                                .clip(RoundedCornerShape(1.dp))
                                .background(if (selected) colors.accent else androidx.compose.ui.graphics.Color.Transparent),
                        )
                    }
                }
            }
            Spacer(Modifier.height(Spacing.sm))
        }
        when {
            filterId == "announcement" -> {
                val keyword = query.trim()
                val visibleAnnouncements = if (keyword.isBlank()) announcements else announcements.filter {
                    it.title.contains(keyword, ignoreCase = true) || it.content.contains(keyword, ignoreCase = true)
                }
                if (visibleAnnouncements.isEmpty()) {
                    EmptyState(
                        title = if (keyword.isBlank()) "暂无平台公告" else "没有匹配的公告",
                        description = if (keyword.isBlank()) "平台更新与规则调整会在这里发布。" else "换个公告标题/内容关键词试试，或清空搜索词。",
                        icon = Icons.Filled.Notifications,
                        iconTone = EmptyStateIconTone.ACCENT_SOFT,
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(
                            start = Spacing.lg,
                            end = Spacing.lg,
                            top = Spacing.sm,
                            bottom = rememberBottomBandHeight(),
                        ),
                    ) {
                        item { AnnouncementsSection(visibleAnnouncements, showFooter = false) }
                    }
                }
            }
            loading -> LoadingState(message = "正在加载通知…")
            error != null && items.isEmpty() -> ErrorState(
                message = error ?: "加载失败",
                onRetry = { retryKey++ },
            )
            // C112：有待处理入群邀请时不算空态（邀请分组仍要可见，对齐 Web InvitesPendingCard 常驻）
            items.isEmpty() && invites.isEmpty() -> EmptyState(
                title = "暂无通知",
                description = "收到的点赞、评论与关注会出现在这里。",
                icon = Icons.Filled.Notifications,
                iconTone = EmptyStateIconTone.ACCENT_SOFT,
            )
            (searchLoadingAll || categoryLoadingAll) && filteredItems.isEmpty() -> LoadingState(message = "正在加载通知…")
            filteredItems.isEmpty() && invites.isEmpty() -> EmptyState(
                icon = Icons.Filled.Notifications,
                iconTone = EmptyStateIconTone.ACCENT_SOFT,
                title = when {
                    unreadOnly && query.isBlank() -> "没有未读通知"
                    filterId != "all" && query.isBlank() -> "该分类下暂无通知"
                    else -> "没有匹配的通知"
                },
                description = when {
                    unreadOnly && query.isBlank() -> "所有通知都已读完，新的互动会第一时间出现在这里。"
                    filterId != "all" && query.isBlank() -> "换个分类看看，或去附近逛逛。"
                    else -> "换个通知内容/用户 ID/类型关键词试试，或清空搜索词。"
                },
            )
            else -> LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(
                    start = Spacing.lg,
                    end = Spacing.lg,
                    top = Spacing.sm,
                    bottom = rememberBottomBandHeight(),
                ),
                verticalArrangement = Arrangement.spacedBy(Spacing.sm),
            ) {
                val unreadItems = filteredItems.filter { !it.isRead }
                val readItems = filteredItems.filter { it.isRead }
                // C112：入群邀请分组置于「新消息」之前（画布 1299:3541-3555；公告档只显示公告）
                if (invites.isNotEmpty() && filterId != "announcement") {
                    item { NotifyGroupHeader("入群邀请", invites.size, showBell = false) }
                    items(invites, key = { "inv-" + it.inviteId }) { invite ->
                        InviteCard(
                            invite = invite,
                            busy = inviteBusyId == invite.inviteId,
                            onAccept = { respondInvite(invite, true) },
                            onReject = { respondInvite(invite, false) },
                        )
                    }
                }
                if (unreadItems.isNotEmpty()) {
                    item { NotifyGroupHeader("新消息", unreadItems.size, showBell = true) }
                    items(unreadItems, key = { "u-" + it.notifyId }) { item ->
                        NotificationRow(item, onClick = { openNotification(item) })
                    }
                }
                if (readItems.isNotEmpty()) {
                    item { NotifyGroupHeader("已读", readItems.size, showBell = false) }
                    items(readItems, key = { "r-" + it.notifyId }) { item ->
                        NotificationRow(item, onClick = { openNotification(item) })
                    }
                }
                if (searchLoadingAll) {
                    item { InlineLoading(text = "正在加载全部通知用于搜索…") }
                } else if (query.isBlank() && cursor == null && filteredItems.isNotEmpty()) {
                    item { ListEnd() }
                } else if (query.isBlank() && cursor != null) {
                    item {
                        Box(
                            Modifier.fillMaxWidth().padding(vertical = Spacing.lg),
                            contentAlignment = Alignment.Center,
                        ) {
                            SystemButton(
                                text = if (loadingMore) "加载中…" else "加载更多",
                                onClick = { loadMore() },
                                variant = ButtonVariant.SECONDARY,
                                size = ButtonSize.SM,
                                enabled = !loadingMore,
                                loading = loadingMore,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NotificationRow(item: NotifyItem, onClick: () -> Unit) {
    val colors = HotSpotTheme.colors
    val actor = actorObject(item)
    val actorName = actor?.get("nickname")?.jsonPrimitive?.contentOrNull.orEmpty()
    val actorAvatar = actor?.get("avatar_url")?.jsonPrimitive?.contentOrNull
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(androidx.compose.foundation.shape.RoundedCornerShape(16.dp))
            .background(if (item.isRead) colors.surface else colors.accentSoftBg)
            .clickable(onClick = onClick)
            .padding(horizontal = Spacing.lg, vertical = Spacing.md2),
        verticalAlignment = Alignment.Top,
    ) {
        Box {
            if (actorName.isNotBlank()) {
                Avatar(
                    name = actorName,
                    imageUrl = actorAvatar,
                    size = 40.dp,
                )
                val badgeRes = when {
                    item.type.contains("reaction") || item.type.contains("like") -> R.drawable.ic_heart
                    item.type.contains("comment") || item.type.contains("reply") || item.type.contains("mention") -> R.drawable.ic_nav_messages
                    item.type.contains("follow") -> R.drawable.ic_row_following
                    item.type.contains("group") -> R.drawable.ic_discovery_users
                    else -> null
                }
                if (badgeRes != null) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .size(16.dp)
                            .clip(CircleShape)
                            .background(colors.surface)
                            .padding(2.dp)
                            .clip(CircleShape)
                            .background(colors.accent),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            painter = painterResource(badgeRes),
                            contentDescription = null,
                            modifier = Modifier.size(9.dp),
                            tint = colors.textOnAccent,
                        )
                    }
                }
            } else {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(androidx.compose.foundation.shape.RoundedCornerShape(12.dp))
                        .background(colors.accentSoftBg),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Filled.Notifications,
                        contentDescription = null,
                        modifier = Modifier.size(20.dp),
                        tint = colors.textAccentOnSoft,
                    )
                }
            }
            if (!item.isRead) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .size(10.dp)
                        .clip(CircleShape)
                        .background(colors.accent),
                )
            }
        }
        Spacer(Modifier.width(Spacing.md))
        Column(Modifier.weight(1f)) {
            // C110：通知行结构对齐 Figma 画布 1299:3575-3578 —— 第一行「发送者名 12/500 + 动作文案 12/400」同行，
            // 第二行「时间 11/400」左对齐（画布两行同起点 x=1070、y 9561/9562 同行 + 9580 换行）；
            // Web NotifyRow / 鸿蒙 NotificationCenter 同口径，Android 原为「类型短语 + 时间右对齐 / actor：preview 副行」。
            Text(
                text = notifyHeadline(item, colors),
                style = MaterialTheme.typography.titleSmall,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(2.dp))
            Text(
                text = notifyTimeText(item.createdAt),
                // C91：11/400（Figma 通知中心通知时间 11/400；Web NotifyRow text-xs）
                style = HotSpotTextStyles.caption,
                color = colors.textSecondary,
            )
        }
    }
}

/** 通知时间：与公告卡一致，M月D日 HH:mm（今天/昨天走 dateLabel 文案）。 */
private fun notifyTimeText(iso: String): String =
    listOf(TimeFormat.dateLabel(iso), TimeFormat.clock(iso))
        .filter { it.isNotBlank() }
        .joinToString(" ")

private fun payloadObject(item: NotifyItem): JsonObject? = try {
    item.payload as? JsonObject
} catch (_: Exception) {
    null
}

private fun payloadString(item: NotifyItem, key: String): String? = try {
    payloadObject(item)?.get(key)?.jsonPrimitive?.contentOrNull
} catch (_: Exception) {
    null
}

/** 通知发送者对象：契约 payload 的 actor → user → applicant → rejected_by 取值链（对齐 Web useNotifyData 的 actor ?? applicant 与鸿蒙 getActorName）。 */
private fun actorObject(item: NotifyItem): JsonObject? {
    val payload = payloadObject(item) ?: return null
    return (payload["actor"] as? JsonObject)
        ?: (payload["user"] as? JsonObject)
        ?: (payload["applicant"] as? JsonObject)
        ?: (payload["rejected_by"] as? JsonObject)
}

/** 嵌套取值：payload.<key1>.<key2>（逐层取字符串，缺任一层返回 null）。 */
private fun payloadStringPath(item: NotifyItem, vararg keys: String): String? {
    var cursor: JsonElement? = payloadObject(item) ?: return null
    for (key in keys) {
        cursor = (cursor as? JsonObject)?.get(key) ?: return null
    }
    return (cursor as? JsonPrimitive)?.contentOrNull
}

/** 通知发送者名（无发送者返回空串：不渲染占位名，对齐契约中 report_* / group_application_accepted / system_announcement 无 actor 的形态）。 */
private fun notifyActorName(item: NotifyItem): String =
    payloadStringPath(item, "actor", "nickname")
        ?: payloadStringPath(item, "user", "nickname")
        ?: payloadStringPath(item, "applicant", "nickname")
        ?: payloadStringPath(item, "rejected_by", "nickname")
        ?: ""

/**
 * 通知行首行文案：发送者名 12/500（未读 600）+ 动作文案 12/400 同行。
 * 对齐 Figma 画布 1299:3575（动作文案 12/400）/ 1299:3577（发送者名 12/500）、
 * Web NotifyRow（actor span + text）与鸿蒙 NotificationCenter（Span(actor) + Span(' ' + 短语)）。
 */
private fun notifyHeadline(item: NotifyItem, colors: HotSpotColors): AnnotatedString {
    val actor = notifyActorName(item)
    val phrase = notifyPhrase(item)
    return buildAnnotatedString {
        if (actor.isNotBlank()) {
            withStyle(
                SpanStyle(
                    fontWeight = if (item.isRead) FontWeight.Medium else FontWeight.SemiBold,
                    color = if (item.isRead) colors.textSecondary else colors.textPrimary,
                )
            ) { append(actor) }
            if (phrase.isNotBlank()) append(' ')
        }
        if (phrase.isNotBlank()) {
            withStyle(SpanStyle(color = colors.textPrimary)) { append(phrase) }
        }
    }
}

/** 通知动作文案：逐条对齐 spec/api_spec_notify.md 的 NotifyPayload 与 Web useNotifyData.svelte.ts / 鸿蒙 buildNotificationMessage。 */
private fun notifyPhrase(item: NotifyItem): String {
    val groupName = payloadString(item, "group_name") ?: "群组"
    return when (item.type) {
        "moment_commented" -> payloadString(item, "comment_preview") ?: "评论了你的动态"
        "comment_reply" -> "回复了你的评论：" + (payloadString(item, "reply_content_preview") ?: "")
        "new_follower" -> "关注了你"
        "mutual_follow" -> "和你互相关注了"
        "group_invite_received" -> "邀请你加入 $groupName"
        "group_application_received" -> "申请加入「$groupName」，去群管理处理"
        "group_application_accepted" -> "你加入「$groupName」的申请已通过"
        "group_application_rejected" ->
            (payloadStringPath(item, "rejected_by", "nickname") ?: "管理员") + " 拒绝了你的「$groupName」入群申请"
        "reaction_added" -> "做出了反应 " + (payloadString(item, "emoji") ?: "")
        "group_mentioned" ->
            "在「$groupName」群聊中 @ 了你" + (payloadString(item, "content_preview")?.let { "：$it" } ?: "")
        "report_resolved" -> "你举报的内容已处理" + (payloadString(item, "note")?.let { "：$it" } ?: "")
        "report_dismissed" -> "你的举报未通过审核" + (payloadString(item, "note")?.let { "：$it" } ?: "")
        "nearby_new_moment" -> "在附近发布了新瞬间" + notifyDistanceSuffix(item)
        "system_announcement" -> payloadString(item, "title") ?: "系统公告"
        "mentioned" ->
            if (payloadString(item, "target_type") == "comment") "在评论中提到了你" else "在动态中提到了你"
        else -> payloadString(item, "message") ?: ""
    }
}

/** 附近距离后缀：≤1000m 走米、否则走 km（对齐 Web useNotifyData 的距离口径）。 */
private fun notifyDistanceSuffix(item: NotifyItem): String {
    val meters = payloadObject(item)?.get("distance")?.jsonPrimitive?.doubleOrNull ?: return ""
    return if (meters <= 1000) {
        "（" + notifyMetersLabel(meters) + "m）"
    } else {
        "（" + String.format(Locale.US, "%.1f", meters / 1000) + "km）"
    }
}

/**
 * 米制标签：整米输出整数、非整米保留原值（与 Web useNotifyData 的 `（${dist}m）` 口径一致；
 * C111 之前 Android 一律取整，与 Web 的原值在小数米时不一致）。
 */
private fun notifyMetersLabel(meters: Double): String =
    if (meters % 1.0 == 0.0) meters.toLong().toString() else meters.toString()
@Composable
private fun NotifyGroupHeader(title: String, count: Int, showBell: Boolean) {
    val colors = HotSpotTheme.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        if (showBell) {
            Icon(
                imageVector = Icons.Filled.Notifications,
                contentDescription = null,
                modifier = Modifier.size(Dimens.iconXs),
                // C91：分组小标图标次色（对齐 Web SectionHead / 鸿蒙 buildGroupHeader textSecondary）
                tint = colors.textSecondary,
            )
            Spacer(Modifier.width(Spacing.sm))
        }
        Text(
            text = title,
            // C91：10/500 + 1.4 字距（Figma 通知中心「新消息/入群邀请」10/500 次色；Web SectionHead eyebrow / 鸿蒙 buildGroupHeader）
            style = HotSpotTextStyles.eyebrow,
            color = colors.textSecondary,
        )
        Spacer(Modifier.width(Spacing.sm))
        Text(
            text = count.toString(),
            style = MaterialTheme.typography.labelSmall,
            color = colors.textSecondary,
        )
    }
}

/**
 * 入群邀请卡（C112：对齐画布 1299:3548-3555 与 Web InvitesPendingCard 移动端）：
 * 圆角头像 44 + 群名 12/500 + 「邀请人 邀请你 · 时间」11/400 + 右端竖排 接受/拒绝。
 */
@Composable
private fun InviteCard(
    invite: GroupInviteItem,
    busy: Boolean,
    onAccept: () -> Unit,
    onReject: () -> Unit,
) {
    val colors = HotSpotTheme.colors
    val groupName = invite.group.name.ifBlank { "未命名群组" }
    val inviterName = invite.inviter.nickname.ifBlank { "群主" }
    // C113：卡片内距对齐 Web InvitesPendingCard（px-3 py-3.5 = 横 12 / 纵 14）与鸿蒙 C113 同口径
    SystemCard(contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = Spacing.md, vertical = Spacing.md3)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(
                name = groupName,
                imageUrl = invite.group.avatarUrl,
                // C112：44dp 圆角方形头像（Web Avatar lg=44 rounded，圆角 = 44×0.28 ≈ 12）；
                // C116：改引**圆角档** AppShapes.iconTile = r.sm = 12dp（值不变；此前误引间距 token Spacing.md）
                size = Dimens.avatarRow,
                shape = AppShapes.iconTile,
            )
            Column(
                // C113：头像↔文案、文案↔按钮的间距统一 14（Web gap-x-3.5 / 鸿蒙 Row space MD3）
                modifier = Modifier
                    .weight(1f)
                    .padding(start = Spacing.md3, end = Spacing.md3),
            ) {
                Text(
                    text = groupName,
                    // C112：画布 1299:3550 群名 12/500（titleSmall = 12sp/500）
                    style = MaterialTheme.typography.titleSmall,
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = inviterName + " 邀请你 · " + notifyTimeText(invite.createdAt),
                    // C112：画布 1299:3551「青砚 邀请你 · 12月7日 07:00」11/400（bodySmall = 11sp/400）
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.textSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Column(
                horizontalAlignment = Alignment.End,
                verticalArrangement = Arrangement.spacedBy(Spacing.sm2),
            ) {
                SystemButton(
                    text = "接受",
                    onClick = onAccept,
                    variant = ButtonVariant.PRIMARY,
                    size = ButtonSize.SM,
                    enabled = !busy,
                )
                SystemButton(
                    text = "拒绝",
                    onClick = onReject,
                    variant = ButtonVariant.SOFT,
                    size = ButtonSize.SM,
                    enabled = !busy,
                )
            }
        }
    }
}

@Composable
private fun AnnouncementsSection(announcements: List<SystemAnnouncementItem>, showFooter: Boolean) {
    Column {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(
                painter = painterResource(R.drawable.ic_megaphone),
                contentDescription = null,
                modifier = Modifier.size(Dimens.iconXs),
                // C91：分组小标图标次色（对齐 Web SectionHead / 鸿蒙 buildGroupHeader textSecondary）
                tint = HotSpotTheme.colors.textSecondary,
            )
            Spacer(Modifier.width(Spacing.sm))
            Text(
                text = "平台公告",
                // C91：10/500 + 1.4 字距（Web SectionHead variant=eyebrow / 鸿蒙 buildGroupHeader 分组小标，对齐通知分组口径）
                style = HotSpotTextStyles.eyebrow,
                color = HotSpotTheme.colors.textSecondary,
            )
            Spacer(Modifier.width(Spacing.sm))
            Text(
                text = announcements.size.toString(),
                style = MaterialTheme.typography.labelSmall,
                color = HotSpotTheme.colors.textSecondary,
            )
        }
        Spacer(Modifier.height(Spacing.sm))
        announcements.take(3).forEach { announcement ->
            AnnouncementCard(announcement)
            Spacer(Modifier.height(Spacing.sm))
        }
        if (showFooter) ListEnd()
    }
}

@Composable
private fun AnnouncementCard(announcement: SystemAnnouncementItem) {
    val colors = HotSpotTheme.colors
    val context = LocalContext.current
    // C113：action_url 白名单（对齐 Web AnnouncementCards.safeUrl）：仅 http(s) 可外跳，
    // javascript:/data: 等一律降级为纯文本，防注入式跳转（鸿蒙本批同步补白名单）。
    val actionUrl = announcement.actionUrl?.trim().orEmpty()
    val safeActionUrl = if (actionUrl.startsWith("http://", ignoreCase = true) || actionUrl.startsWith("https://", ignoreCase = true)) actionUrl else ""
    fun openAction() {
        if (safeActionUrl.isBlank()) return
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(safeActionUrl)))
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(context, "无法打开链接", Toast.LENGTH_SHORT).show()
        }
    }
    val tone = when (announcement.severity) {
        "warning" -> BadgeTone.WARNING
        "error" -> BadgeTone.DANGER
        else -> BadgeTone.ACCENT
    }
    val label = when (announcement.severity) {
        "warning" -> "警告"
        "error" -> "重要"
        else -> "通知"
    }
    SystemCard(
        contentPadding = androidx.compose.foundation.layout.PaddingValues(Spacing.lg),
        modifier = if (safeActionUrl.isNotBlank()) Modifier.clickable { openAction() } else Modifier,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Badge(text = label, tone = tone)
            Spacer(Modifier.width(Spacing.sm))
            Text(
                text = announcement.title,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = colors.textPrimary,
                modifier = Modifier.weight(1f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            val time = notifyTimeText(announcement.createdAt)
            if (time.isNotBlank()) {
                Spacer(Modifier.width(Spacing.sm))
                Text(
                    text = time,
                    // C91：10/400（Web AnnouncementCards text-xxs / 鸿蒙 NotificationCenter XS2）
                    style = HotSpotTextStyles.micro,
                    color = colors.textSecondary,
                    maxLines = 1,
                )
            }
        }
        Spacer(Modifier.height(Spacing.xs))
        Text(
            text = announcement.content,
            style = MaterialTheme.typography.bodySmall,
            color = colors.textSecondary,
            maxLines = 3,
            overflow = TextOverflow.Ellipsis,
        )
        if (safeActionUrl.isNotBlank()) {
            Spacer(Modifier.height(Spacing.sm))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End,
            ) {
                SystemButton(
                    text = "查看详情",
                    onClick = { openAction() },
                    variant = ButtonVariant.SOFT,
                    size = ButtonSize.SM,
                )
            }
        }
    }
}
