package com.hotspot.app.ui.screens

import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Place
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.hotspot.app.AppContainer
import com.hotspot.app.R
import com.hotspot.app.data.api.ApiResult
import com.hotspot.app.data.model.GroupItem
import com.hotspot.app.data.model.MomentItem
import com.hotspot.app.data.model.Relationship
import com.hotspot.app.data.model.UserItem
import com.hotspot.app.ui.components.Avatar
import com.hotspot.app.ui.components.Badge
import com.hotspot.app.ui.components.BadgeTone
import com.hotspot.app.ui.components.ButtonSize
import com.hotspot.app.ui.components.ButtonVariant
import com.hotspot.app.ui.components.ErrorState
import com.hotspot.app.ui.components.InlineLoading
import com.hotspot.app.ui.components.ListEnd
import com.hotspot.app.ui.components.ListRow
import com.hotspot.app.ui.components.LoadingState
import com.hotspot.app.ui.components.ReportDialog
import com.hotspot.app.ui.components.SystemButton
import com.hotspot.app.ui.components.SystemCard
import com.hotspot.app.ui.components.SystemInput
import com.hotspot.app.ui.components.rememberBottomBandHeight
import com.hotspot.app.ui.theme.AppShapes
import com.hotspot.app.ui.theme.Dimens
import com.hotspot.app.ui.theme.HotSpotTextStyles
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Spacing
import com.hotspot.app.util.MediaUrls
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

private const val SITE_BASE_URL = "https://chaoset.com"

/**
 * 他人主页（设计稿 87:5163）：返回 + 右侧玻璃胶囊（分享资料 / 更多）浮层；
 * 资料卡（头像 + 昵称 + 在线徽章 + @句柄 + 简介 + 位置/标签 + 瞬间/粉丝/关注 + 关注/私信）
 * + 「最近瞬间」带图画廊（文字瞬间不计入，翻页接 users/fetch_moments）。
 * 更多菜单：设置备注（仅已关注）/ 屏蔽与解除 / 举报用户，行为对齐 Web users/[userId]。
 */
@Composable
fun UserProfileScreen(
    userId: String,
    onBack: () -> Unit,
    onOpenMoment: (String) -> Unit,
    onOpenMessage: (String, String) -> Unit,
    onOpenGroup: (String) -> Unit,
) {
    val colors = HotSpotTheme.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()

    var user by remember { mutableStateOf<UserItem?>(null) }
    var relation by remember { mutableStateOf<Relationship?>(null) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var following by remember { mutableStateOf(false) }
    var blocked by remember { mutableStateOf(false) }
    var followBusy by remember { mutableStateOf(false) }
    var remark by remember { mutableStateOf<String?>(null) }
    var remarkDraft by remember { mutableStateOf("") }
    var menuOpen by remember { mutableStateOf(false) }
    var showRemark by remember { mutableStateOf(false) }
    var remarkSaving by remember { mutableStateOf(false) }
    var showBlockConfirm by remember { mutableStateOf(false) }
    var showReport by remember { mutableStateOf(false) }
    var reportSubmitting by remember { mutableStateOf(false) }

    val gallery = remember { mutableStateListOf<MomentItem>() }
    var groups by remember { mutableStateOf<List<GroupItem>>(emptyList()) }
    var reactedMoments by remember { mutableStateOf<List<MomentItem>>(emptyList()) }
    // 隐私位（10200 privacy_setting = 对方未公开）：显式提示，不把「未公开」渲染成空列表
    var groupsHidden by remember { mutableStateOf(false) }
    var reactedHidden by remember { mutableStateOf(false) }
    var nextCursor by remember { mutableStateOf<String?>(null) }
    var loadingMore by remember { mutableStateOf(false) }
    var endReached by remember { mutableStateOf(false) }

    suspend fun load(initial: Boolean) {
        if (initial) {
            loading = true
            error = null
        }
        when (val result = AppContainer.profileRepository.openUserDoor(userId, includeRecentMoments = true)) {
            is ApiResult.Ok -> {
                user = result.data.user
                relation = result.data.user.relation
                following = result.data.user.relation?.isFollowing == true
                blocked = result.data.user.relation?.isBlocked == true
                val page = result.data.recentMoments
                gallery.clear()
                gallery.addAll(page?.items.orEmpty().filter { it.images.isNotEmpty() })
                nextCursor = page?.nextCursor
                endReached = page?.nextCursor == null
                groupsHidden = false
                reactedHidden = false
                groups = when (val groupResult = AppContainer.profileRepository.userGroups(userId)) {
                    is ApiResult.Ok -> groupResult.data.items
                    is ApiResult.Err -> {
                        groupsHidden = isPrivacyDenied(groupResult.error)
                        emptyList()
                    }
                }
                reactedMoments = when (val reactedResult = AppContainer.profileRepository.userReactedMoments(userId)) {
                    is ApiResult.Ok -> reactedResult.data.items.filter { it.images.isNotEmpty() }
                    is ApiResult.Err -> {
                        reactedHidden = isPrivacyDenied(reactedResult.error)
                        emptyList()
                    }
                }
                loading = false
            }
            is ApiResult.Err -> {
                loading = false
                error = if (result.error is com.hotspot.app.data.api.ApiError.Business && (result.error as com.hotspot.app.data.api.ApiError.Business).code == 10300) {
                    "该用户不存在或已隐藏资料"
                } else {
                    result.error.userMessage
                }
            }
        }
    }

    suspend fun loadMore() {
        val cursor = nextCursor ?: return
        if (loadingMore || endReached) return
        loadingMore = true
        when (val result = AppContainer.profileRepository.userMoments(userId, cursor)) {
            is ApiResult.Ok -> {
                gallery.addAll(result.data.items.filter { it.images.isNotEmpty() })
                nextCursor = result.data.nextCursor
                endReached = result.data.nextCursor == null
            }
            is ApiResult.Err -> Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
        }
        loadingMore = false
    }

    LaunchedEffect(userId) { load(initial = true) }

    // 画廊到底自动翻页（image-only 过滤后条目变少，提前两行触发）
    val shouldLoadMore by remember(gallery.size, endReached, loadingMore) {
        derivedStateOf {
            val info = listState.layoutInfo
            val last = info.visibleItemsInfo.lastOrNull()?.index ?: 0
            last >= info.totalItemsCount - 3 && nextCursor != null && !endReached && !loadingMore
        }
    }
    LaunchedEffect(shouldLoadMore, gallery.size) {
        if (shouldLoadMore) loadMore()
    }

    Box(Modifier.fillMaxSize()) {
        when {
            loading -> LoadingState(message = "正在加载用户主页…")
            error != null -> ErrorState(message = error ?: "加载失败", onRetry = { scope.launch { load(initial = true) } })
            user != null -> {
                val data = user!!
                LazyColumn(
                    state = listState,
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(
                        start = Spacing.lg,
                        end = Spacing.lg,
                        top = 56.dp,
                        bottom = rememberBottomBandHeight(),
                    ),
                ) {
                    item {
                        ProfileCard(
                            user = data,
                            following = following,
                            blocked = blocked,
                            followBusy = followBusy,
                            remark = remark,
                            onToggleFollow = {
                                if (followBusy || blocked) return@ProfileCard
                                val target = !following
                                following = target
                                followBusy = true
                                scope.launch {
                                    when (val result = AppContainer.profileRepository.setFollow(userId, target)) {
                                        is ApiResult.Ok -> Toast.makeText(
                                            context,
                                            if (target) "已关注" else "已取消关注",
                                            Toast.LENGTH_SHORT,
                                        ).show()
                                        is ApiResult.Err -> {
                                            following = !target
                                            Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
                                        }
                                    }
                                    followBusy = false
                                }
                            },
                            onMessage = {
                                if (!blocked) onOpenMessage(userId, data.user.nickname) else Toast.makeText(context, "已屏蔽该用户，无法私信", Toast.LENGTH_SHORT).show()
                            },
                        )
                    }
                    item {
                        Spacer(Modifier.height(Spacing.xl))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                painter = painterResource(R.drawable.ic_action_gallery),
                                contentDescription = null,
                                modifier = Modifier.size(Dimens.iconSm),
                                tint = colors.textPrimary,
                            )
                            Spacer(Modifier.width(Spacing.sm))
                            Text(
                                text = "最近瞬间",
                                style = MaterialTheme.typography.bodyLarge,
                                fontWeight = FontWeight.SemiBold,
                                color = colors.textPrimary,
                            )
                            Spacer(Modifier.width(Spacing.sm))
                            Text(
                                text = gallery.size.toString(),
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.textSecondary,
                            )
                        }
                        Spacer(Modifier.height(Spacing.sm))
                    }
                    if (gallery.isEmpty()) {
                        item { GalleryEmpty() }
                    } else {
                        items((gallery.size + 1) / 2) { rowIndex ->
                            Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                                for (column in 0..1) {
                                    val index = rowIndex * 2 + column
                                    if (index < gallery.size) {
                                        GalleryTile(
                                            moment = gallery[index],
                                            modifier = Modifier.weight(1f),
                                            onClick = { onOpenMoment(gallery[index].momentId) },
                                        )
                                    } else {
                                        Spacer(Modifier.weight(1f))
                                    }
                                }
                            }
                            Spacer(Modifier.height(Spacing.sm))
                        }
                    }
                    if (groups.isNotEmpty()) {
                        item {
                            Spacer(Modifier.height(Spacing.xl))
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    painter = painterResource(R.drawable.ic_badge_group),
                                    contentDescription = null,
                                    modifier = Modifier.size(Dimens.iconSm),
                                    tint = colors.textPrimary,
                                )
                                Spacer(Modifier.width(Spacing.sm))
                                Text(
                                    text = "群组",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = colors.textPrimary,
                                )
                                Spacer(Modifier.width(Spacing.sm))
                                Text(
                                    text = groups.size.toString(),
                                    style = HotSpotTextStyles.numeric,
                                    color = colors.textSecondary,
                                )
                            }
                            Spacer(Modifier.height(Spacing.sm))
                        }
                        items(groups.take(5), key = { "group-" + it.group.groupId }) { group: GroupItem ->
                            ListRow(
                                title = group.group.name.ifBlank { "未命名群组" },
                                subtitle = group.group.membersCount.toString() + " 成员",
                                titleStyle = MaterialTheme.typography.titleSmall,
                                leading = {
                                    Avatar(
                                        name = group.group.name,
                                        imageUrl = group.group.avatarUrl,
                                        // C127：画布该位群头像 = 36×36 圆形（移动 1299:4172 / 平板 1302:10115，r=9999），
                                        // 与 Web（size-9 rounded-full 36px）同值同形；「群头像 12 圆角方」族不适用于本行
                                        size = Dimens.avatarGroupRow,
                                        shape = CircleShape,
                                    )
                                },
                                onClick = { onOpenGroup(group.group.groupId) },
                            )
                        }
                    }
                    if (groupsHidden) {
                        item { CollectionNote("对方未公开群组列表。") }
                    }
                    if (reactedMoments.isNotEmpty()) {
                        item {
                            Spacer(Modifier.height(Spacing.xl))
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    painter = painterResource(R.drawable.ic_heart),
                                    contentDescription = null,
                                    modifier = Modifier.size(Dimens.iconSm),
                                    tint = colors.textPrimary,
                                )
                                Spacer(Modifier.width(Spacing.sm))
                                Text(
                                    text = "反应过的瞬间",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = colors.textPrimary,
                                )
                                Spacer(Modifier.width(Spacing.sm))
                                Text(
                                    text = reactedMoments.size.toString(),
                                    style = HotSpotTextStyles.numeric,
                                    color = colors.textSecondary,
                                )
                            }
                            Spacer(Modifier.height(Spacing.sm))
                        }
                        items((reactedMoments.take(4).size + 1) / 2) { rowIndex ->
                            Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                                for (column in 0..1) {
                                    val index = rowIndex * 2 + column
                                    val reacted = reactedMoments.getOrNull(index)
                                    if (reacted != null) {
                                        GalleryTile(
                                            moment = reacted,
                                            modifier = Modifier.weight(1f),
                                            onClick = { onOpenMoment(reacted.momentId) },
                                        )
                                    } else {
                                        Spacer(Modifier.weight(1f))
                                    }
                                }
                            }
                            Spacer(Modifier.height(Spacing.sm))
                        }
                    }
                    if (reactedHidden) {
                        item { CollectionNote("对方未公开反应记录。") }
                    }
                    item {
                        when {
                            loadingMore -> InlineLoading()
                            endReached && gallery.isNotEmpty() -> ListEnd()
                            else -> Box(Modifier.height(1.dp))
                        }
                    }
                }
            }
        }

        // 顶部浮层工具（对齐设计稿：返回玻璃圆钮 + 右侧分享/更多玻璃胶囊）
        Row(
            modifier = Modifier
                .align(Alignment.TopStart)
                .fillMaxWidth()
                .padding(horizontal = Spacing.lg, vertical = Spacing.sm),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            GlassCircleButton(iconRes = null, contentDescription = "返回", onClick = onBack, back = true)
            Spacer(Modifier.weight(1f))
            Row(
                modifier = Modifier
                    .clip(AppShapes.pill)
                    .background(colors.island)
                    .border(1.dp, colors.borderSubtle, AppShapes.pill)
                    .padding(horizontal = Spacing.xs, vertical = 2.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                GlassIconButton(iconRes = R.drawable.ic_action_share, contentDescription = "分享资料") {
                    shareProfile(context, scope, user?.user?.nickname.orEmpty(), userId)
                }
                Box {
                    GlassIconButton(iconRes = R.drawable.ic_action_more, contentDescription = "更多操作") {
                        menuOpen = true
                    }
                    DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                        DropdownMenuItem(
                            text = { Text(if (following) "设置备注" else "设置备注（关注后可设）") },
                            leadingIcon = {
                                Icon(
                                    painter = painterResource(R.drawable.ic_edit),
                                    contentDescription = null,
                                    modifier = Modifier.size(Dimens.iconXs),
                                    tint = colors.textSecondary,
                                )
                            },
                            enabled = following && !blocked,
                            onClick = {
                                menuOpen = false
                                remarkDraft = remark.orEmpty()
                                showRemark = true
                            },
                        )
                        DropdownMenuItem(
                            text = {
                                Text(
                                    text = if (blocked) "解除屏蔽" else "屏蔽用户",
                                    color = colors.danger,
                                )
                            },
                            leadingIcon = {
                                Icon(
                                    painter = painterResource(R.drawable.ic_block),
                                    contentDescription = null,
                                    modifier = Modifier.size(Dimens.iconXs),
                                    tint = colors.danger,
                                )
                            },
                            onClick = {
                                menuOpen = false
                                showBlockConfirm = true
                            },
                        )
                        DropdownMenuItem(
                            text = { Text("举报用户") },
                            leadingIcon = {
                                Icon(
                                    painter = painterResource(R.drawable.ic_flag),
                                    contentDescription = null,
                                    modifier = Modifier.size(Dimens.iconXs),
                                    tint = colors.textSecondary,
                                )
                            },
                            onClick = {
                                menuOpen = false
                                showReport = true
                            },
                        )
                    }
                }
            }
        }
    }

    if (showRemark) {
        AlertDialog(
            onDismissRequest = { showRemark = false },
            title = { Text("设置备注") },
            text = {
                Column {
                    SystemInput(
                        value = remarkDraft,
                        onValueChange = { remarkDraft = it.take(20) },
                        placeholder = "给 TA 一个备注名（≤20 字）",
                        singleLine = true,
                    )
                    if (!following) {
                        Spacer(Modifier.height(Spacing.xs))
                        Text(
                            text = "关注对方后可设备注",
                            // C95：备注提示 11/400（对齐 Web UserOverlays text-xs / 鸿蒙 XS）
                            style = HotSpotTextStyles.caption,
                            color = colors.textSecondary,
                        )
                    }
                }
            },
            confirmButton = {
                SystemButton(
                    text = if (remarkSaving) "保存中…" else "保存",
                    onClick = {
                        if (remarkSaving) return@SystemButton
                        remarkSaving = true
                        scope.launch {
                            when (val result = AppContainer.profileRepository.setRemark(userId, remarkDraft.trim())) {
                                is ApiResult.Ok -> {
                                    remark = remarkDraft.trim().ifBlank { null }
                                    showRemark = false
                                    Toast.makeText(context, "备注已保存", Toast.LENGTH_SHORT).show()
                                }
                                is ApiResult.Err -> Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
                            }
                            remarkSaving = false
                        }
                    },
                    variant = ButtonVariant.PRIMARY,
                    size = ButtonSize.SM,
                    enabled = following && !remarkSaving,
                )
            },
            dismissButton = {
                SystemButton(text = "取消", onClick = { showRemark = false }, variant = ButtonVariant.SECONDARY, size = ButtonSize.SM)
            },
        )
    }

    if (showBlockConfirm) {
        AlertDialog(
            onDismissRequest = { showBlockConfirm = false },
            title = { Text(if (blocked) "解除屏蔽？" else "屏蔽该用户？") },
            text = {
                Text(
                    if (blocked) "解除后可以重新关注对方并接收其动态。" else "屏蔽后将无法收到对方消息与动态，且自动取消关注。",
                )
            },
            confirmButton = {
                SystemButton(
                    text = if (blocked) "解除屏蔽" else "屏蔽",
                    onClick = {
                        showBlockConfirm = false
                        val target = !blocked
                        scope.launch {
                            when (val result = AppContainer.profileRepository.setBlock(userId, target)) {
                                is ApiResult.Ok -> {
                                    blocked = target
                                    if (target) following = false
                                    Toast.makeText(
                                        context,
                                        if (target) "已屏蔽" else "已解除屏蔽",
                                        Toast.LENGTH_SHORT,
                                    ).show()
                                }
                                is ApiResult.Err -> Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
                            }
                        }
                    },
                    variant = if (blocked) ButtonVariant.PRIMARY else ButtonVariant.DANGER,
                    size = ButtonSize.SM,
                )
            },
            dismissButton = {
                SystemButton(text = "取消", onClick = { showBlockConfirm = false }, variant = ButtonVariant.SECONDARY, size = ButtonSize.SM)
            },
        )
    }

    if (showReport) {
        ReportDialog(
            title = "举报用户",
            submitting = reportSubmitting,
            onDismiss = { if (!reportSubmitting) showReport = false },
            onSubmit = { reason ->
                if (reportSubmitting) return@ReportDialog
                reportSubmitting = true
                scope.launch {
                    when (
                        val result = AppContainer.reportsRepository.create(
                            targetType = "user",
                            targetId = userId,
                            reason = reason,
                        )
                    ) {
                        is ApiResult.Ok -> {
                            showReport = false
                            Toast.makeText(
                                context,
                                if (result.data.isDuplicate) "已提交过举报，等待处理" else "举报已提交",
                                Toast.LENGTH_SHORT,
                            ).show()
                        }
                        is ApiResult.Err -> Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
                    }
                    reportSubmitting = false
                }
            },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalComposeUiApi::class)
@Composable
private fun ProfileCard(
    user: UserItem,
    following: Boolean,
    blocked: Boolean,
    followBusy: Boolean,
    remark: String?,
    onToggleFollow: () -> Unit,
    onMessage: () -> Unit,
) {
    val colors = HotSpotTheme.colors
    val stats = user.stats
    SystemCard(contentPadding = PaddingValues(Spacing.lg)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(name = user.user.nickname, imageUrl = user.user.avatarUrl, size = 64.dp)
            Spacer(Modifier.width(Spacing.md))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = remark?.takeIf { it.isNotBlank() } ?: user.user.nickname.ifBlank { "匿名用户" },
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    val presence = user.presenceStatus
                    if (presence != null) {
                        Spacer(Modifier.width(Spacing.sm))
                        Badge(
                            text = if (presence == "online") "在线" else "离线",
                            tone = if (presence == "online") BadgeTone.ONLINE else BadgeTone.NEUTRAL,
                        )
                    }
                }
                Text(
                    text = "@" + handleOf(user.user.userId),
                    // C95：@句柄 11/400（Figma 他人主页 1299:4095 / 平板 1302:10045 / 桌面 1303:19111）
                    style = HotSpotTextStyles.caption,
                    color = colors.textSecondary,
                )
            }
        }
        val bio = user.bio
        if (!bio.isNullOrBlank()) {
            Spacer(Modifier.height(Spacing.sm2))
            Text(
                text = bio,
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
            )
        }
        if (user.location?.locationName != null || user.tags.isNotEmpty()) {
            Spacer(Modifier.height(Spacing.sm2))
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(Spacing.sm),
                verticalArrangement = Arrangement.spacedBy(Spacing.xs),
            ) {
                val locationName = user.location?.locationName
                if (!locationName.isNullOrBlank()) {
                    Row(
                        modifier = Modifier
                            .clip(AppShapes.pill)
                            .background(colors.subtle)
                            .padding(horizontal = Spacing.sm, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Place,
                            contentDescription = null,
                            modifier = Modifier.size(Dimens.icon2xs),
                            tint = colors.textSecondary,
                        )
                        Spacer(Modifier.width(2.dp))
                        Text(
                            text = locationName,
                            // C95：位置 11/400（Figma 他人主页 11/400）
                            style = HotSpotTextStyles.caption,
                            color = colors.textSecondary,
                        )
                    }
                }
                user.tags.take(4).forEach { tag ->
                    Box(
                        modifier = Modifier
                            .clip(AppShapes.pill)
                            .background(colors.accentSoftBg)
                            .padding(horizontal = Spacing.sm, vertical = 3.dp),
                    ) {
                        Text(
                            text = "#" + tag,
                            style = MaterialTheme.typography.labelSmall,
                            color = colors.textAccentOnSoft,
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(Spacing.lg))
        Row(Modifier.fillMaxWidth()) {
            StatColumn(value = stats?.momentsCount ?: 0, label = "瞬间", modifier = Modifier.weight(1f))
            StatColumn(value = stats?.followersCount ?: 0, label = "粉丝", modifier = Modifier.weight(1f))
            StatColumn(value = stats?.followingCount ?: 0, label = "关注", modifier = Modifier.weight(1f))
        }
        Spacer(Modifier.height(Spacing.lg))
        // C126：宽屏（视口 ≥600dp）两枚动作收为内容宽并排（对齐画布平板板 1302:10045 的 82×42 / 96×42
        // 与 Web Tailwind sm(600px) 断点）；窄屏保留手机范式「各占一半」（Web 移动板 1299:4095 = 159/159）。
        // C131：按**窗口宽**判定宽窄档，不再用 LocalConfiguration.screenWidthDp（那是整屏宽：
        // 分屏 / 自由窗口 / 折叠展开时窗口比整屏窄，会把窄窗口误判成宽屏档而拉宽动作行）。
        // LocalWindowInfo.current.containerDpSize 是**窗口容器**宽（Dp 语义，`.value` 取整为 dp 整数），
        // 与 Web 视口宽 / 鸿蒙窗口宽同口径。
        val contentWidthActions =
            LocalWindowInfo.current.containerDpSize.width.value >= Dimens.profileActionContentMinDp
        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            // C129：动作顺序与主次档对齐 Web / 鸿蒙 / 画布（平板他人主页板 1302:10045 =
            // 私信 82×42 @x48 / 已关注 96×42 @x138 → 私信在前）：
            // 已关注态「私信」在前且为主操作；未关注态「关注」在前为主操作。
            // 此前 Android 恒「关注在前、双方都安静档」，与 Web / 鸿蒙在**已关注态**不一致。
            if (following) {
                ProfileMessageAction(
                    primary = true,
                    blocked = blocked,
                    contentWidthActions = contentWidthActions,
                    onClick = onMessage,
                )
                ProfileFollowAction(
                    following = following,
                    blocked = blocked,
                    followBusy = followBusy,
                    contentWidthActions = contentWidthActions,
                    onClick = onToggleFollow,
                )
            } else {
                ProfileFollowAction(
                    following = following,
                    blocked = blocked,
                    followBusy = followBusy,
                    contentWidthActions = contentWidthActions,
                    onClick = onToggleFollow,
                )
                ProfileMessageAction(
                    primary = false,
                    blocked = blocked,
                    contentWidthActions = contentWidthActions,
                    onClick = onMessage,
                )
            }
        }
        if (blocked) {
            Spacer(Modifier.height(Spacing.xs))
            Text(
                text = "你已屏蔽此用户；关注和私信已停用。",
                // C95：屏蔽提示 11/400（平台次级提示口径）
                style = HotSpotTextStyles.caption,
                color = colors.textSecondary,
            )
        }
    }
}

/**
 * C129：他人主页「关注 / 已关注 / 已屏蔽」动作。
 *
 * 主次档：已关注态 = 安静档（对齐 Web `variant="soft"` / 鸿蒙 surface 档），
 * 未关注态 = 主操作（对齐 Web `variant="primary"` / 鸿蒙 primary 档）。
 */
@Composable
private fun RowScope.ProfileFollowAction(
    following: Boolean,
    blocked: Boolean,
    followBusy: Boolean,
    contentWidthActions: Boolean,
    onClick: () -> Unit,
) {
    SystemButton(
        text = when {
            blocked -> "已屏蔽"
            following -> "已关注"
            else -> "关注"
        },
        onClick = onClick,
        variant = if (following) ButtonVariant.SECONDARY else ButtonVariant.PRIMARY,
        size = ButtonSize.MD,
        enabled = !blocked && !followBusy,
        loading = followBusy,
        modifier = if (contentWidthActions) Modifier else Modifier.weight(1f),
        fillMaxWidth = !contentWidthActions,
    )
}

/**
 * C129：他人主页「私信」动作。
 *
 * 已关注态 = 主操作（对齐 Web `variant="primary"` / 鸿蒙 primary 档），此时图标随主档取
 * onAccent 色；未关注态 = 安静档，图标取主文字色。
 */
@Composable
private fun RowScope.ProfileMessageAction(
    primary: Boolean,
    blocked: Boolean,
    contentWidthActions: Boolean,
    onClick: () -> Unit,
) {
    val colors = HotSpotTheme.colors
    SystemButton(
        text = "私信",
        onClick = onClick,
        variant = if (primary) ButtonVariant.PRIMARY else ButtonVariant.SECONDARY,
        size = ButtonSize.MD,
        leadingIcon = {
            Icon(
                painter = painterResource(R.drawable.ic_nav_messages),
                contentDescription = null,
                modifier = Modifier.size(Dimens.iconXs),
                tint = if (primary) colors.textOnAccent else colors.textPrimary,
            )
        },
        enabled = !blocked,
        modifier = if (contentWidthActions) Modifier else Modifier.weight(1f),
        fillMaxWidth = !contentWidthActions,
    )
}

@Composable
private fun StatColumn(value: Int, label: String, modifier: Modifier = Modifier) {
    val colors = HotSpotTheme.colors
    Column(modifier = modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            text = value.toString(),
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.SemiBold,
            color = colors.textPrimary,
        )
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = colors.textSecondary,
        )
    }
}

@Composable
private fun GalleryTile(moment: MomentItem, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val colors = HotSpotTheme.colors
    val imageUrl = MediaUrls.absolute(moment.images.firstOrNull()?.url)
    Box(
        modifier = modifier
            .aspectRatio(1f)
            .clip(RoundedCornerShape(14.dp))
            .background(colors.subtle)
            .clickable(onClick = onClick),
    ) {
        AsyncImage(
            model = imageUrl,
            contentDescription = moment.description.ifBlank { "瞬间图片" },
            modifier = Modifier.fillMaxSize(),
            contentScale = ContentScale.Crop,
        )
    }
}

@Composable
private fun GalleryEmpty() {
    val colors = HotSpotTheme.colors
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = Spacing.xxl),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            modifier = Modifier
                .size(48.dp)
                .clip(CircleShape)
                .background(colors.subtle),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                painter = painterResource(R.drawable.ic_action_gallery),
                contentDescription = null,
                modifier = Modifier.size(Dimens.iconSm),
                tint = colors.textSecondary,
            )
        }
        Spacer(Modifier.height(Spacing.md))
        Text(
            text = "还没有带图瞬间",
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.Medium,
            color = colors.textPrimary,
        )
        Spacer(Modifier.height(Spacing.xs))
        Text(
            text = "带图瞬间会展示在这里；文字瞬间暂不计入画廊。",
            // C95：空态说明 12/400（对齐 Web EmptyState text-sm / 鸿蒙 ExternalProfileView SM；Figma 无空态样本）
            style = MaterialTheme.typography.bodyMedium,
            color = colors.textSecondary,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun GlassCircleButton(
    iconRes: Int?,
    contentDescription: String,
    onClick: () -> Unit,
    back: Boolean = false,
) {
    val colors = HotSpotTheme.colors
    // 42 视觉圆钮 + 44 触控热区（mobile-ui-conventions：纯图标控件热区 ≥44dp）。
    Box(
        modifier = Modifier
            .size(Dimens.minTouchTarget)
            .clip(CircleShape)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            modifier = Modifier
                .size(Dimens.backButton)
                .shadow(1.dp, CircleShape, ambientColor = colors.shadowDark, spotColor = colors.shadowDark)
                .clip(CircleShape)
                .background(colors.island),
            contentAlignment = Alignment.Center,
        ) {
            if (back) {
                Icon(
                    imageVector = Icons.Filled.ArrowBack,
                    contentDescription = contentDescription,
                    modifier = Modifier.size(Dimens.iconSm),
                    tint = colors.textPrimary,
                )
            } else if (iconRes != null) {
                Icon(
                    painter = painterResource(iconRes),
                    contentDescription = contentDescription,
                    modifier = Modifier.size(Dimens.iconSm),
                    tint = colors.textPrimary,
                )
            }
        }
    }
}

@Composable
private fun GlassIconButton(iconRes: Int, contentDescription: String, onClick: () -> Unit) {
    val colors = HotSpotTheme.colors
    Box(
        modifier = Modifier
            .size(Dimens.minTouchTarget)
            .clip(CircleShape)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            painter = painterResource(iconRes),
            contentDescription = contentDescription,
            modifier = Modifier.size(Dimens.iconSm),
            tint = colors.textPrimary,
        )
    }
}

private fun handleOf(userId: String): String {
    var handle = userId
    if (handle.startsWith("user_seed_")) handle = handle.removePrefix("user_seed_")
    else if (handle.startsWith("user_")) handle = handle.removePrefix("user_")
    return handle.ifBlank { "user" }
}

/** 分享资料：优先 share/create 生成可撤销分享码，失败/匿名场景降级为原始主页链接。 */
private fun shareProfile(context: Context, scope: CoroutineScope, nickname: String, userId: String) {
    scope.launch {
        val fallbackUrl = SITE_BASE_URL + "/users/" + userId
        val url = when (val result = AppContainer.profileRepository.createUserShare(userId)) {
            is ApiResult.Ok -> result.data.shareCode.takeIf { it.isNotBlank() }
                ?.let { SITE_BASE_URL + "/share/" + it }
                ?: fallbackUrl
            is ApiResult.Err -> fallbackUrl
        }
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, nickname.ifBlank { "HotSpot 用户" } + "的主页")
            putExtra(Intent.EXTRA_TEXT, "「" + nickname.ifBlank { "HotSpot 用户" } + "」的主页：" + url)
        }
        context.startActivity(Intent.createChooser(intent, "分享资料"))
    }
}


/** 10200 privacy_setting：对方未公开该集合（与 Web/Harmony 同口径）。 */
private fun isPrivacyDenied(error: com.hotspot.app.data.api.ApiError): Boolean =
    error is com.hotspot.app.data.api.ApiError.Business && error.code == 10200

@Composable
private fun CollectionNote(text: String) {
    val colors = HotSpotTheme.colors
    Text(
        text = text,
        style = MaterialTheme.typography.bodySmall,
        color = colors.textSecondary,
        modifier = Modifier
            .fillMaxWidth()
            .clip(AppShapes.card)
            .padding(horizontal = Spacing.lg, vertical = Spacing.sm)
            .background(colors.subtle),
    )
}
