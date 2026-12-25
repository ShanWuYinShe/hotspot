package com.hotspot.app.ui.screens

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.Icon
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.hotspot.app.AppContainer
import com.hotspot.app.R
import com.hotspot.app.data.api.ApiResult
import com.hotspot.app.data.model.GroupItem
import com.hotspot.app.data.model.MomentItem
import com.hotspot.app.data.model.Page
import com.hotspot.app.data.model.UserItem
import com.hotspot.app.data.repo.SearchSuggestion
import com.hotspot.app.ui.components.Avatar
import com.hotspot.app.ui.components.Badge
import com.hotspot.app.ui.components.BadgeTone
import com.hotspot.app.ui.components.EmptyState
import com.hotspot.app.ui.components.EmptyStateIconTone
import com.hotspot.app.ui.components.ErrorState
import com.hotspot.app.ui.components.ListGroup
import com.hotspot.app.ui.components.ListRow
import com.hotspot.app.ui.components.MomentCard
import com.hotspot.app.ui.components.LoadingState
import com.hotspot.app.ui.components.PageHeader
import com.hotspot.app.ui.components.rememberBottomBandHeight
import com.hotspot.app.ui.components.SystemInput
import com.hotspot.app.ui.components.TabPills
import com.hotspot.app.ui.theme.AppShapes
import com.hotspot.app.ui.theme.Dimens
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Spacing
import com.hotspot.app.util.TimeFormat
import com.hotspot.app.util.formatDistanceShort
import com.hotspot.app.util.collectDiscoveryTopics
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val SEARCH_TABS = listOf("用户", "瞬间", "群组")

/**
 * 全局搜索：用户 / 瞬间 / 群组各自独立分页（后端不提供聚合端点，客户端拼装）。
 * 首版只取第一页；关键字为空时展示最近搜索与输入引导。
 */
@Composable
fun SearchScreen(
    onBack: () -> Unit,
    onOpenGroup: (String) -> Unit,
    onOpenGroups: () -> Unit,
    onOpenUsers: () -> Unit,
    onOpenUser: (String) -> Unit,
    onOpenMoment: (String) -> Unit,
) {
    val colors = HotSpotTheme.colors
    val context = LocalContext.current
    val keyboard = LocalSoftwareKeyboardController.current
    val prefs = remember { context.getSharedPreferences("search_history", Context.MODE_PRIVATE) }
    var recent by remember {
        mutableStateOf(
            prefs.getString("queries", "").orEmpty().split('\n').map { it.trim() }.filter { it.isNotBlank() },
        )
    }
    var query by remember { mutableStateOf("") }
    var submitted by remember { mutableStateOf("") }
    var tagFilter by remember { mutableStateOf<String?>(null) }
    var tabIndex by remember { mutableIntStateOf(0) }
    var suggestions by remember { mutableStateOf<List<SearchSuggestion>>(emptyList()) }
    var discoveryTopics by remember { mutableStateOf<List<String>>(emptyList()) }
    var hotMoments by remember { mutableStateOf<List<MomentItem>>(emptyList()) }
    var hotGroups by remember { mutableStateOf<List<GroupItem>>(emptyList()) }
    var hotUsers by remember { mutableStateOf<List<UserItem>>(emptyList()) }

    LaunchedEffect(Unit) {
        when (val result = AppContainer.feedRepository.recommended(null)) {
            is ApiResult.Ok -> {
                val items = result.data.items
                hotMoments = items.take(4)
                discoveryTopics = collectDiscoveryTopics(items.map { it.tags })
            }
            is ApiResult.Err -> Unit
        }
        when (val result = AppContainer.nearbyRepository.nearbyPeople(
            cursor = null,
            tag = null,
            sortBy = "distance",
            referencePoint = AppContainer.defaultLocation()?.point,
        )) {
            is ApiResult.Ok -> {
                val myId = AppContainer.tokenStore.session.value?.userId
                hotUsers = result.data.items.filter { it.user.userId != myId }.take(3)
            }
            is ApiResult.Err -> Unit
        }
        when (val result = AppContainer.nearbyRepository.nearbyGroups(
            cursor = null,
            sortBy = "popular",
            referencePoint = AppContainer.defaultLocation()?.point,
        )) {
            is ApiResult.Ok -> hotGroups = result.data.items.take(3)
            is ApiResult.Err -> Unit
        }
    }

    fun rememberSearch(value: String) {
        val term = value.trim()
        if (term.isBlank()) return
        tagFilter = null
        recent = (listOf(term) + recent.filterNot { it == term }).take(5)
        prefs.edit().putString("queries", recent.joinToString("\n")).apply()
        query = term
        submitted = term
    }

    val pickTopic: (String) -> Unit = { topic ->
        rememberSearch(topic)
        query = topic
        submitted = topic
        tagFilter = topic
        tabIndex = 1
        keyboard?.hide()
    }


    LaunchedEffect(query) {
        val prefix = query.trim()
        if (prefix.isBlank()) {
            suggestions = emptyList()
            return@LaunchedEffect
        }
        delay(300)
        val point = AppContainer.defaultLocation()?.point
        when (val result = AppContainer.feedRepository.suggest(prefix, point)) {
            is ApiResult.Ok -> suggestions = result.data
            is ApiResult.Err -> suggestions = emptyList()
        }
    }

    Column(Modifier.fillMaxSize()) {
        PageHeader(title = "搜索", onBack = onBack)
        Column(Modifier.padding(horizontal = Spacing.lg)) {
            SystemInput(
                value = query,
                onValueChange = {
                    query = it
                    tagFilter = null
                    if (it.isBlank()) submitted = ""
                },
                placeholder = "搜索用户 / 瞬间 / 群组",
                label = "关键字",
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { rememberSearch(query) }),
                modifier = Modifier.fillMaxWidth(),
                trailing = if (query.isBlank()) {
                    null
                } else {
                    {
                        Box(
                            modifier = Modifier
                                .size(Dimens.minTouchTarget)
                                .clip(CircleShape)
                                .clickable {
                                    query = ""
                                    tagFilter = null
                                    submitted = ""
                                }
                                .semantics { contentDescription = "清空搜索" },
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_close),
                                contentDescription = null,
                                modifier = Modifier.size(Dimens.iconXs),
                                tint = colors.textSecondary,
                            )
                        }
                    }
                },
            )
            if (query.isBlank() && recent.isNotEmpty()) {
                Spacer(Modifier.height(Spacing.sm))
                DiscoverySectionHead(
                    icon = painterResource(R.drawable.ic_discovery_clock),
                    title = "最近搜索",
                    action = "清除",
                    onAction = {
                        recent = emptyList()
                        prefs.edit().remove("queries").apply()
                    },
                )
                Spacer(Modifier.height(Spacing.xs))
                ListGroup {
                    recent.forEach { term ->
                        ListRow(
                            title = term,
                            leading = {
                                Icon(
                                    painter = painterResource(R.drawable.ic_discovery_clock),
                                    contentDescription = null,
                                    tint = colors.textSecondary,
                                    modifier = Modifier.size(Dimens.iconXs),
                                )
                            },
                            trailing = {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                                    contentDescription = null,
                                    tint = colors.textSecondary,
                                    modifier = Modifier.size(Dimens.iconXs),
                                )
                            },
                            onClick = { rememberSearch(term) },
                        )
                    }
                }
            }
            if (query.isNotBlank() && query.trim() != submitted && suggestions.isNotEmpty()) {
                Spacer(Modifier.height(Spacing.sm))
                ListGroup {
                    suggestions.take(5).forEach { suggestion ->
                        ListRow(
                            title = suggestion.title,
                            subtitle = suggestion.subtitle.ifBlank { suggestion.type },
                            leading = {
                                Avatar(
                                    name = suggestion.title,
                                    imageUrl = suggestion.avatarUrl,
                                    size = Dimens.avatarSm,
                                    shape = AppShapes.iconTile,
                                )
                            },
                            trailing = { Badge(text = suggestion.type, tone = BadgeTone.NEUTRAL) },
                            onClick = {
                                if (suggestion.type == "标签") {
                                    // 标签没有详情页：回填关键词并切到瞬间结果，用 moments/search 的 tag 模式检索。
                                    rememberSearch(suggestion.id)
                                    tagFilter = suggestion.id
                                    tabIndex = 1
                                    keyboard?.hide()
                                } else {
                                    rememberSearch(query)
                                    when (suggestion.type) {
                                        "用户" -> onOpenUser(suggestion.id)
                                        "群组" -> onOpenGroup(suggestion.id)
                                        "瞬间" -> onOpenMoment(suggestion.id)
                                    }
                                }
                            },
                        )
                    }
                }
            }
            Spacer(Modifier.height(Spacing.md))
            if (query.isNotBlank()) {
                TabPills(
                    options = SEARCH_TABS,
                    selectedIndex = tabIndex,
                    onSelected = { tabIndex = it },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
        if (query.isBlank()) {
            SearchDiscovery(
                topics = discoveryTopics,
                users = hotUsers,
                moments = hotMoments,
                groups = hotGroups,
                onTopic = { topic ->
                    rememberSearch(topic)
                    tagFilter = topic
                    tabIndex = 1
                    keyboard?.hide()
                },
                onOpenUser = onOpenUser,
                onOpenMoment = onOpenMoment,
                onOpenGroup = onOpenGroup,
                onSeeAllGroups = onOpenGroups,
                onSeeAllUsers = onOpenUsers,
            )
        } else when (tabIndex) {
            0 -> UserResults(query = submitted, topics = discoveryTopics, onPickTopic = pickTopic, onOpenUser = onOpenUser)
            1 -> MomentResults(query = submitted, tag = tagFilter, topics = discoveryTopics, onPickTopic = pickTopic, onOpenMoment = onOpenMoment)
            else -> GroupResults(query = submitted, topics = discoveryTopics, onPickTopic = pickTopic, onOpenGroup = onOpenGroup)
        }
    }
}

@Composable
private fun UserResults(query: String, topics: List<String>, onPickTopic: (String) -> Unit, onOpenUser: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val state = rememberSingleLoadState<UserItem>()
    var retryKey by remember { mutableIntStateOf(0) }
    LaunchedEffect(query, retryKey) {
        if (query.isBlank()) {
            state.load { ApiResult.Ok(emptyList()) }
        } else {
            state.load {
                when (val result = AppContainer.searchRepository.searchUsers(query, null)) {
                    is ApiResult.Ok -> ApiResult.Ok(result.data.items)
                    is ApiResult.Err -> result
                }
            }
        }
    }
    SearchResultContainer(
        query = query,
        loading = state.loading,
        error = state.error,
        empty = state.items.isEmpty(),
        emptyTitle = "没有找到“" + query + "”",
        topics = topics,
        onPickTopic = onPickTopic,
        onRetry = { retryKey++ },
    ) {
        ListGroup {
            state.items.forEach { user ->
                ListRow(
                    title = user.user.nickname.ifBlank { "匿名用户" },
                    subtitle = user.bio ?: "",
                    leading = {
                        Avatar(
                            name = user.user.nickname,
                            imageUrl = user.user.avatarUrl,
                            size = com.hotspot.app.ui.theme.Dimens.avatarSm,
                        )
                    },
                    trailing = {
                        if (user.relation?.isFollowing == true) {
                            Badge(text = "已关注", tone = BadgeTone.ACCENT)
                        }
                    },
                    onClick = { onOpenUser(user.user.userId) },
                )
            }
        }
    }
}

@Composable
private fun MomentResults(query: String, tag: String?, topics: List<String>, onPickTopic: (String) -> Unit, onOpenMoment: (String) -> Unit) {
    val state = rememberSingleLoadState<MomentItem>()
    var retryKey by remember { mutableIntStateOf(0) }
    LaunchedEffect(query, tag, retryKey) {
        if (query.isBlank() && tag.isNullOrBlank()) {
            state.load { ApiResult.Ok(emptyList()) }
        } else {
            state.load {
                when (val result = AppContainer.searchRepository.searchMoments(
                    keyword = if (tag.isNullOrBlank()) query else "",
                    cursor = null,
                    tag = tag,
                )) {
                    is ApiResult.Ok -> ApiResult.Ok(result.data.items)
                    is ApiResult.Err -> result
                }
            }
        }
    }
    SearchResultContainer(
        query = query,
        loading = state.loading,
        error = state.error,
        empty = state.items.isEmpty(),
        emptyTitle = "没有找到“" + query + "”",
        topics = topics,
        onPickTopic = onPickTopic,
        onRetry = { retryKey++ },
    ) {
        ListGroup {
            state.items.forEach { moment ->
                ListRow(
                    title = moment.description.ifBlank { "无描述" },
                    subtitle = TimeFormat.relative(moment.createdAt),
                    leading = {
                        Avatar(
                            name = moment.user.nickname,
                            imageUrl = moment.images.firstOrNull()?.url ?: moment.user.avatarUrl,
                            size = com.hotspot.app.ui.theme.Dimens.avatarSm,
                            // C118：瞬间封面缩略图圆角取**圆角档** 12（AppShapes.iconTile = r.sm）；Web 同上下文为 40px 缩略图 + rounded-sm（--radius-sm = 12px）
                            shape = AppShapes.iconTile,
                        )
                    },
                    onClick = { onOpenMoment(moment.momentId) },
                )
            }
        }
    }
}

@Composable
private fun GroupResults(
    query: String,
    topics: List<String>,
    onPickTopic: (String) -> Unit,
    onOpenGroup: (String) -> Unit,
) {
    val state = rememberSingleLoadState<GroupItem>()
    var retryKey by remember { mutableIntStateOf(0) }
    LaunchedEffect(query, retryKey) {
        if (query.isBlank()) {
            state.load { ApiResult.Ok(emptyList()) }
        } else {
            state.load {
                when (val result = AppContainer.searchRepository.searchGroups(query, null)) {
                    is ApiResult.Ok -> ApiResult.Ok(result.data.items)
                    is ApiResult.Err -> result
                }
            }
        }
    }
    SearchResultContainer(
        query = query,
        loading = state.loading,
        error = state.error,
        empty = state.items.isEmpty(),
        emptyTitle = "没有找到“" + query + "”",
        topics = topics,
        onPickTopic = onPickTopic,
        onRetry = { retryKey++ },
    ) {
        ListGroup {
            state.items.forEach { group ->
                ListRow(
                    title = group.group.name.ifBlank { "未命名群组" },
                    subtitle = group.group.membersCount.toString() + " 位成员",
                    leading = {
                        // C116：群头像圆角取**圆角档** 12（AppShapes.iconTile = r.sm = 12dp）——对齐鸿蒙 SearchPage 群结果行
                        // 44vp 'square'（RADIUS.SM=12vp）与 Web 群结果行 44 档 rounded（0.28×44=12px）
                        Avatar(
                            name = group.group.name,
                            imageUrl = group.group.avatarUrl,
                            size = com.hotspot.app.ui.theme.Dimens.avatarSm,
                            shape = AppShapes.iconTile,
                        )
                    },
                    onClick = { onOpenGroup(group.group.groupId) },
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SearchResultContainer(
    query: String,
    loading: Boolean,
    error: String?,
    empty: Boolean,
    emptyTitle: String,
    topics: List<String>,
    onPickTopic: (String) -> Unit,
    onRetry: () -> Unit,
    content: @Composable () -> Unit,
) {
    val colors = HotSpotTheme.colors
    when {
        query.isBlank() -> EmptyState(
            title = "输入关键字开始搜索",
            description = "支持昵称、简介、瞬间描述与群组名称",
        )
        loading -> LoadingState()
        error != null -> ErrorState(message = error, onRetry = onRetry)
        empty -> {
            val chips: (@Composable () -> Unit)? = if (topics.isEmpty()) null else {
                {
                    FlowRow(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(Spacing.sm, Alignment.CenterHorizontally),
                        verticalArrangement = Arrangement.spacedBy(Spacing.sm),
                    ) {
                        topics.take(6).forEach { topic ->
                            Text(
                                text = "#" + topic,
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.textPrimary,
                                modifier = Modifier
                                    .clip(AppShapes.pill)
                                    .background(colors.subtle)
                                    .clickable { onPickTopic(topic) }
                                    .padding(horizontal = Spacing.md, vertical = Spacing.xs),
                            )
                        }
                    }
                }
            }
            EmptyState(
                title = emptyTitle,
                description = "换个关键词再试试。",
                iconTone = EmptyStateIconTone.ACCENT_SOFT,
                iconContent = {
                    Icon(
                        painter = painterResource(R.drawable.ic_search),
                        contentDescription = null,
                        tint = HotSpotTheme.colors.accent,
                        modifier = Modifier.size(Dimens.iconLg),
                    )
                },
                extra = chips,
            )
        }
        else -> Column(Modifier.padding(horizontal = Spacing.lg)) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = rememberBottomBandHeight()),
            ) {
                item { content() }
            }
        }
    }
}

/** 发现态区块标题：16dp 图标 + 标题 + 可选动作（对齐设计稿 SectionHeader 与 Web SearchDiscovery）。 */
@Composable
private fun DiscoverySectionHead(
    icon: Painter,
    title: String,
    modifier: Modifier = Modifier,
    action: String? = null,
    onAction: (() -> Unit)? = null,
) {
    val colors = HotSpotTheme.colors
    Row(
        modifier = modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            painter = icon,
            contentDescription = null,
            tint = colors.textSecondary,
            modifier = Modifier.size(Dimens.iconXs),
        )
        Spacer(Modifier.size(Spacing.sm))
        Text(
            text = title,
            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
            color = colors.textPrimary,
            modifier = Modifier.weight(1f),
        )
        if (action != null && onAction != null) {
            Row(
                modifier = Modifier
                    .clip(AppShapes.pill)
                    .clickable(onClick = onAction)
                    .padding(horizontal = Spacing.sm, vertical = Spacing.xs),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = action,
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.accent,
                )
                Spacer(Modifier.size(2.dp))
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                    contentDescription = null,
                    tint = colors.accent,
                    modifier = Modifier.size(Dimens.icon2xs),
                )
            }
        }
    }
}

/** 空查询发现态：最近搜索之外的热门话题 / 人物推荐 / 热门动态（对齐 Web SearchDiscovery 与设计稿）。 */
@Composable
private fun SearchDiscovery(
    topics: List<String>,
    users: List<UserItem>,
    groups: List<GroupItem>,
    moments: List<MomentItem>,
    onTopic: (String) -> Unit,
    onOpenUser: (String) -> Unit,
    onOpenMoment: (String) -> Unit,
    onOpenGroup: (String) -> Unit,
    onSeeAllGroups: () -> Unit,
    onSeeAllUsers: () -> Unit,
) {
    val colors = HotSpotTheme.colors
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = Spacing.lg),
    ) {
        if (topics.isNotEmpty()) {
            DiscoverySectionHead(
                icon = painterResource(R.drawable.ic_discovery_flame),
                title = "热门话题",
                modifier = Modifier.padding(top = Spacing.sm),
            )
            Spacer(Modifier.height(Spacing.xs))
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(Spacing.sm),
            ) {
                topics.forEach { topic ->
                    Text(
                        text = topic,
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textPrimary,
                        modifier = Modifier
                            .clip(AppShapes.pill)
                            .background(colors.subtle)
                            .clickable { onTopic(topic) }
                            .padding(horizontal = Spacing.md, vertical = Spacing.xs),
                    )
                }
            }
        }
        if (users.isNotEmpty()) {
            Spacer(Modifier.height(Spacing.md))
            DiscoverySectionHead(
                icon = painterResource(R.drawable.ic_discovery_users),
                title = "人物推荐",
                action = "查看全部",
                onAction = onSeeAllUsers,
            )
            Spacer(Modifier.height(Spacing.xs))
            ListGroup {
                users.forEach { user ->
                    val tag = user.tags.firstOrNull()?.trim().orEmpty()
                    val distance = formatDistanceShort(user.location?.distance).orEmpty()
                    val meta = listOfNotNull(
                        tag.takeIf { it.isNotEmpty() }?.let { "#" + it },
                        distance.takeIf { it.isNotEmpty() },
                    ).joinToString(" · ")
                    ListRow(
                        title = user.user.nickname.ifBlank { "匿名用户" },
                        subtitle = meta,
                        leading = {
                            Box {
                                Avatar(
                                    name = user.user.nickname,
                                    imageUrl = user.user.avatarUrl,
                                    size = Dimens.avatarSm,
                                )
                                if (user.presenceStatus == "online") {
                                    Box(
                                        modifier = Modifier
                                            .size(10.dp)
                                            .clip(CircleShape)
                                            .background(colors.online)
                                            .border(2.dp, colors.surface, CircleShape)
                                            .align(Alignment.BottomEnd),
                                    )
                                }
                            }
                        },
                        trailing = {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                                contentDescription = null,
                                tint = colors.textSecondary,
                                modifier = Modifier.size(Dimens.iconSm),
                            )
                        },
                        onClick = { onOpenUser(user.user.userId) },
                    )
                }
            }
        }
        if (groups.isNotEmpty()) {
            Spacer(Modifier.height(Spacing.md))
            DiscoverySectionHead(
                icon = painterResource(R.drawable.ic_discovery_users_round),
                title = "推荐群组",
                action = "查看全部",
                onAction = onSeeAllGroups,
            )
            Spacer(Modifier.height(Spacing.xs))
            ListGroup {
                groups.forEach { item ->
                    val meta = listOfNotNull(
                        item.tags.firstOrNull()?.takeIf { it.isNotBlank() }?.let { "#" + it },
                        item.group.membersCount.takeIf { it > 0 }?.let { it.toString() + " 成员" },
                    ).joinToString(" · ")
                    ListRow(
                        title = item.group.name.ifBlank { "未命名群组" },
                        subtitle = meta,
                        leading = {
                            // C116：群头像圆角取**圆角档** 12（AppShapes.iconTile = r.sm = 12dp）——对齐 Web 推荐群组行 44 档
                            // rounded（0.28×44=12px）；C121：鸿蒙「发现态群行」已由 'circle' 收敛为 'square'（RADIUS.SM = 12vp），三端同上下文统一为 12 圆角方
                            Avatar(
                                name = item.group.name.ifBlank { "群" },
                                imageUrl = item.group.avatarUrl,
                                size = Dimens.avatarSm,
                                shape = AppShapes.iconTile,
                            )
                        },
                        trailing = {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                                contentDescription = null,
                                tint = colors.textSecondary,
                                modifier = Modifier.size(Dimens.iconSm),
                            )
                        },
                        onClick = { onOpenGroup(item.group.groupId) },
                    )
                }
            }
        }
        if (moments.isNotEmpty()) {
            Spacer(Modifier.height(Spacing.md))
            DiscoverySectionHead(
                icon = painterResource(R.drawable.ic_discovery_trending_up),
                title = "热门动态",
            )
            Spacer(Modifier.height(Spacing.xs))
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
                moments.take(3).forEach { moment ->
                    MomentCard(
                        moment = moment,
                        onClick = { onOpenMoment(moment.momentId) },
                        onAuthorClick = { onOpenUser(moment.user.userId) },
                        likedByMe = moment.reactions.any { it.reactedByMe },
                    )
                }
            }
        }
        Spacer(Modifier.height(rememberBottomBandHeight()))
    }
}
