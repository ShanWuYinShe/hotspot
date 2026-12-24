package com.hotspot.app.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import androidx.compose.foundation.clickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Icon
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.ui.text.font.FontWeight
import com.hotspot.app.ui.theme.AppShapes
import com.hotspot.app.ui.theme.Dimens
import androidx.compose.ui.unit.dp
import com.hotspot.app.AppContainer
import com.hotspot.app.data.api.ApiResult
import com.hotspot.app.data.model.AdminAuditLogItem
import com.hotspot.app.ui.components.ButtonSize
import com.hotspot.app.ui.components.ButtonVariant
import com.hotspot.app.ui.components.EmptyState
import com.hotspot.app.ui.components.ErrorState
import com.hotspot.app.ui.components.ListEnd
import com.hotspot.app.ui.components.ListGroup
import com.hotspot.app.ui.components.LoadingState
import com.hotspot.app.ui.components.PageHeader
import com.hotspot.app.ui.components.SearchInput
import com.hotspot.app.ui.components.SystemButton
import com.hotspot.app.ui.components.TabPills
import com.hotspot.app.ui.components.rememberBottomBandHeight
import com.hotspot.app.ui.theme.HotSpotTextStyles
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Spacing
import com.hotspot.app.util.TimeFormat
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.temporal.ChronoUnit
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import android.widget.Toast

/**
 * 管理后台 · 审计日志（仅平台管理员，admin.audit.read）：
 * 按目标类型筛选 + 搜索操作者/动作/对象/详情；审计契约无 keyword 参数，
 * 搜索时先自动加载完全部分页（最多 10 页）再本地筛选。
 */
@Composable
fun AdminAuditScreen(
    onBack: () -> Unit,
    onOpenUser: (String) -> Unit,
    onOpenGroup: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val colors = HotSpotTheme.colors
    var query by remember { mutableStateOf("") }
    var targetIndex by remember { mutableIntStateOf(0) }
    var items by remember { mutableStateOf<List<AdminAuditLogItem>>(emptyList()) }
    var cursor by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(true) }
    var loadingMore by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var reloadKey by remember { mutableIntStateOf(0) }
    var searchItems by remember { mutableStateOf<List<AdminAuditLogItem>>(emptyList()) }
    var searchLoaded by remember { mutableIntStateOf(0) }
    var searchLoading by remember { mutableStateOf(false) }
    var searchError by remember { mutableStateOf<String?>(null) }
    var searchReloadKey by remember { mutableIntStateOf(0) }
    var actionFilter by remember { mutableStateOf<String?>(null) }
    var showActionSheet by remember { mutableStateOf(false) }
    var rangeIndex by remember { mutableIntStateOf(0) }
    var customStartMillis by remember { mutableStateOf<Long?>(null) }
    var customEndMillis by remember { mutableStateOf<Long?>(null) }
    var showStartPicker by remember { mutableStateOf(false) }
    var showEndPicker by remember { mutableStateOf(false) }
    var detailItem by remember { mutableStateOf<AdminAuditLogItem?>(null) }
    val searching = query.isNotBlank()
    val shownItems = if (searching) searchItems else items
    val targetType = TARGET_TYPES[targetIndex].second
    // 时间范围预设：审计契约用 UTC ISO 的 start_time/end_time，这里只传下界。
    // 必须 remember：Instant.now() 每次组合都会变，直接作为 LaunchedEffect key 会导致请求完成后
    // 触发重组 → key 变化 → 再次请求的无限重拉；按选择项缓存，只在用户切换范围时重算。
    val startTime = remember(rangeIndex, customStartMillis) {
        when (rangeIndex) {
            1 -> Instant.now().minus(7, ChronoUnit.DAYS).toString()
            2 -> Instant.now().minus(30, ChronoUnit.DAYS).toString()
            3 -> customStartMillis?.let(::localStartIso)
            else -> null
        }
    }
    val endTime = remember(rangeIndex, customEndMillis) {
        if (rangeIndex == 3) customEndMillis?.let(::localEndIso) else null
    }

    LaunchedEffect(targetType, actionFilter, startTime, endTime, reloadKey) {
        loading = true
        error = null
        // 条件变化即清空旧结果：避免筛选期间短暂展示上一条件的行，也避免新请求失败时
        // 因 items 非空而吞掉错误态。
        items = emptyList()
        cursor = null
        when (val result = AppContainer.adminRepository.fetchAuditLogs(action = actionFilter, targetType = targetType, startTime = startTime, endTime = endTime)) {
            is ApiResult.Ok -> {
                items = result.data.items
                cursor = result.data.nextCursor
            }
            is ApiResult.Err -> error = result.error.userMessage
        }
        loading = false
    }

    // 搜索：契约无 keyword，自动加载完全部分页后本地匹配操作者/动作/对象/详情。
    LaunchedEffect(query, targetType, actionFilter, startTime, endTime, searchReloadKey) {
        val q = query.trim()
        if (q.isEmpty()) {
            searchItems = emptyList()
            searchLoaded = 0
            searchLoading = false
            searchError = null
            return@LaunchedEffect
        }
        // 防抖前就进入加载态并清空上次结果：否则首个关键词的 350ms 内会先闪出
        // 「没有匹配的审计日志」空态，或继续展示旧关键词的匹配结果。
        searchLoading = true
        searchError = null
        searchItems = emptyList()
        searchLoaded = 0
        delay(350)
        val all = mutableListOf<AdminAuditLogItem>()
        var next: String? = null
        for (page in 0 until 10) {
            when (val result = AppContainer.adminRepository.fetchAuditLogs(action = actionFilter, targetType = targetType, startTime = startTime, endTime = endTime, cursor = next)) {
                is ApiResult.Ok -> {
                    all += result.data.items
                    next = result.data.nextCursor
                }
                is ApiResult.Err -> {
                    searchError = result.error.userMessage
                    next = null
                    break
                }
            }
            if (next == null) break
        }
        searchLoaded = all.size
        searchItems = all.filter { auditMatches(it, q) }
        searchLoading = false
    }

    fun loadMore() {
        val next = cursor ?: return
        if (loadingMore || loading || searching) return
        loadingMore = true
        scope.launch {
            // 翻页必须复用当前筛选条件（动作/时间窗）：cursor 只记录排序位置，不含过滤条件，
            // 否则第 2 页起会混入其它动作或时间段的日志。
            val result = AppContainer.adminRepository.fetchAuditLogs(
                action = actionFilter,
                targetType = targetType,
                startTime = startTime,
                endTime = endTime,
                cursor = next,
            )
            when (result) {
                is ApiResult.Ok -> {
                    items = (items + result.data.items).distinctBy { it.logId }
                    cursor = result.data.nextCursor
                }
                is ApiResult.Err -> Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
            }
            loadingMore = false
        }
    }

    Column(Modifier.fillMaxSize()) {
        PageHeader(title = "审计日志", subtitle = "平台操作留痕", onBack = onBack)
        Column(Modifier.padding(horizontal = Spacing.lg)) {
            SearchInput(value = query, onValueChange = { query = it }, placeholder = "搜索操作者 / 动作 / 对象…")
            Spacer(Modifier.height(Spacing.sm2))
            TabPills(
                options = TARGET_TYPES.map { it.first },
                selectedIndex = targetIndex,
                onSelected = { targetIndex = it },
            )
            Spacer(Modifier.height(Spacing.sm))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = "时间",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.textSecondary,
                    modifier = Modifier.width(40.dp),
                )
                TabPills(
                    options = listOf("全部", "近 7 天", "近 30 天", "自定义"),
                    selectedIndex = rangeIndex,
                    onSelected = {
                        rangeIndex = it
                        if (it == 3 && customStartMillis == null) showStartPicker = true
                    },
                )
            }
            if (rangeIndex == 3) {
                Spacer(Modifier.height(Spacing.sm))
                Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                    SystemButton(
                        text = customStartMillis?.let { localDateLabel(it) } ?: "开始日期",
                        onClick = { showStartPicker = true },
                        variant = ButtonVariant.SECONDARY,
                        size = ButtonSize.SM,
                    )
                    SystemButton(
                        text = customEndMillis?.let { localDateLabel(it) } ?: "结束日期",
                        onClick = { showEndPicker = true },
                        variant = ButtonVariant.SECONDARY,
                        size = ButtonSize.SM,
                    )
                }
            }
            Spacer(Modifier.height(Spacing.sm))
            SystemButton(
                text = "动作：" + (actionFilter?.let { AUDIT_ACTION_LABELS[it] } ?: "全部"),
                onClick = { showActionSheet = true },
                variant = ButtonVariant.SECONDARY,
                size = ButtonSize.SM,
            )
            if (searching && !searchLoading && searchError == null) {
                Spacer(Modifier.height(Spacing.sm))
                Text(
                    text = "已加载 " + searchLoaded + " 条 · 匹配 " + searchItems.size + " 条",
                    // C99：动态搜索汇总 11/400（Android-only，按平台 helper 口径）
                    style = HotSpotTextStyles.caption,
                    color = colors.textSecondary,
                )
            }
            Spacer(Modifier.height(Spacing.sm))
        }
        when {
            loading && items.isEmpty() && !searching -> LoadingState(message = "正在加载审计日志…")
            searchLoading && searchItems.isEmpty() -> LoadingState(message = "正在搜索审计日志…")
            searchError != null -> ErrorState(message = searchError ?: "搜索失败", onRetry = { searchReloadKey += 1 })
            error != null && items.isEmpty() && !searching -> ErrorState(message = error ?: "加载失败", onRetry = { reloadKey += 1 })
            shownItems.isEmpty() -> EmptyState(
                title = if (searching) "没有匹配的审计日志" else "暂无审计日志",
                description = if (searching) "换个操作者/动作/对象关键词试试，或清空搜索词。" else "平台管理操作会在这里留痕。",
            )
            else -> LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(
                    start = Spacing.lg,
                    end = Spacing.lg,
                    top = Spacing.sm,
                    bottom = rememberBottomBandHeight(),
                ),
            ) {
                item {
                    ListGroup {
                        shownItems.forEachIndexed { index, item ->
                            AuditRow(item = item, onClick = { detailItem = item })
                            if (index != shownItems.lastIndex) HorizontalDivider(color = colors.borderSubtle)
                        }
                    }
                }
                if (!searching && cursor != null) {
                    item {
                        Box(Modifier.padding(vertical = Spacing.lg)) {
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
                } else {
                    item { Box(Modifier.padding(vertical = Spacing.lg)) { ListEnd() } }
                }
            }
        }
    }

    if (showStartPicker) {
        val pickerState = rememberDatePickerState(initialSelectedDateMillis = customStartMillis)
        DatePickerDialog(
            onDismissRequest = { showStartPicker = false },
            confirmButton = {
                TextButton(onClick = {
                    customStartMillis = pickerState.selectedDateMillis
                    showStartPicker = false
                    if (customStartMillis != null && customEndMillis == null) showEndPicker = true
                }) { Text("确定") }
            },
            dismissButton = {
                TextButton(onClick = {
                    showStartPicker = false
                    if (customStartMillis == null) rangeIndex = 0
                }) { Text("取消") }
            },
        ) {
            DatePicker(state = pickerState)
        }
    }

    if (showEndPicker) {
        val pickerState = rememberDatePickerState(initialSelectedDateMillis = customEndMillis ?: customStartMillis)
        DatePickerDialog(
            onDismissRequest = { showEndPicker = false },
            confirmButton = {
                TextButton(onClick = {
                    customEndMillis = pickerState.selectedDateMillis
                    showEndPicker = false
                }) { Text("确定") }
            },
            dismissButton = {
                TextButton(onClick = { showEndPicker = false }) { Text("取消") }
            },
        ) {
            DatePicker(state = pickerState)
        }
    }

    detailItem?.let { item ->
        AuditDetailDialog(
            item = item,
            onDismiss = { detailItem = null },
            onOpenUser = onOpenUser,
            onOpenGroup = onOpenGroup,
        )
    }

    if (showActionSheet) {
        AuditActionSheet(
            selected = actionFilter,
            onSelect = {
                actionFilter = it
                showActionSheet = false
            },
            onDismiss = { showActionSheet = false },
        )
    }
}

/** 审计详情：列表只展示摘要，点击行查看全量字段（含 details / IP / 设备 / 日志 ID）。 */
@Composable
private fun AuditDetailDialog(
    item: AdminAuditLogItem,
    onDismiss: () -> Unit,
    onOpenUser: (String) -> Unit,
    onOpenGroup: (String) -> Unit,
) {
    val colors = HotSpotTheme.colors
    val context = LocalContext.current
    val actionLabel = AUDIT_ACTION_LABELS[item.action] ?: item.action.ifBlank { "—" }
    val targetLabel = AUDIT_TARGET_LABELS[item.targetType] ?: item.targetType.ifBlank { "—" }
    val target = item.targetName?.takeIf { it.isNotBlank() } ?: item.targetId
    val detailLines = formatAuditDetailsLines(item.details)
    val jumpName = item.targetName?.takeIf { it.isNotBlank() } ?: item.targetId
    val jumpAction: (() -> Unit)? = when (item.targetType) {
        "user" -> if (jumpName.isNotBlank()) ({ onOpenUser(jumpName) }) else null
        "group" -> if (jumpName.isNotBlank()) ({ onOpenGroup(jumpName) }) else null
        else -> null
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(text = actionLabel) },
        text = {
            Column(Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState())) {
                DetailLine("操作者", item.operator.nickname.ifBlank { "系统" } + "（" + item.operator.userId + "）")
                DetailLine("对象", targetLabel + "：" + target)
                DetailLine("时间", TimeFormat.dateTime(item.createdAt))
                DetailLine("IP 归属", item.ipLocation ?: "—")
                DetailLine("IP 地址", item.ipAddress ?: "无权限 / 未记录")
                DetailLine("设备", item.deviceSummary ?: "—")
                if (detailLines.isNotEmpty()) {
                    Spacer(Modifier.height(Spacing.sm))
                    Text(
                        text = "详情",
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.textSecondary,
                    )
                    detailLines.forEach { (label, value) ->
                        Text(
                            text = label + "：" + value,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textPrimary,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                    }
                }
                Spacer(Modifier.height(Spacing.sm))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "日志 ID：" + item.logId,
                        // C99：对话框日志 ID meta 11/400（Android-only 对话框，按平台 secondary meta）
                        style = HotSpotTextStyles.caption,
                        color = colors.textSecondary,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(
                        onClick = {
                            val clipboard = context.getSystemService(ClipboardManager::class.java)
                            clipboard?.setPrimaryClip(ClipData.newPlainText("审计日志 ID", item.logId))
                            Toast.makeText(context, "日志 ID 已复制", Toast.LENGTH_SHORT).show()
                        },
                    ) {
                        Text(text = "复制", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        },
        confirmButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                jumpAction?.let { jump ->
                    SystemButton(
                        text = if (item.targetType == "user") "查看用户" else "查看群组",
                        onClick = {
                            onDismiss()
                            jump()
                        },
                        variant = ButtonVariant.PRIMARY,
                        size = ButtonSize.SM,
                    )
                }
                SystemButton(
                    text = "关闭",
                    onClick = onDismiss,
                    variant = ButtonVariant.SECONDARY,
                    size = ButtonSize.SM,
                )
            }
        },
    )
}

@Composable
private fun DetailLine(label: String, value: String) {
    // 单行 KV 行显式垂直居中（原默认 Top）；纵距改走 Spacing.half token（同值 2dp）
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = Spacing.half),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = HotSpotTheme.colors.textSecondary,
            modifier = Modifier.width(72.dp),
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall,
            color = HotSpotTheme.colors.textPrimary,
            modifier = Modifier.weight(1f),
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AuditActionSheet(
    selected: String?,
    onSelect: (String?) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = HotSpotTheme.colors
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = colors.panel,
        shape = AppShapes.sheet,
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(start = Spacing.lg, end = Spacing.lg, bottom = Spacing.lg),
        ) {
            Text(
                text = "按动作筛选",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold,
                color = colors.textPrimary,
                modifier = Modifier.padding(vertical = Spacing.sm),
            )
            val options = listOf<Pair<String?, String>>(null to "全部动作") +
                AUDIT_ACTION_LABELS.entries.map { it.key to it.value }
            options.forEachIndexed { index, (value, label) ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = Dimens.minTouchTarget)
                        .clickable { onSelect(value) }
                        .padding(horizontal = Spacing.xs, vertical = Spacing.md),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.bodyLarge,
                        color = if (value == selected) colors.accent else colors.textPrimary,
                        modifier = Modifier.weight(1f),
                    )
                    if (value == selected) {
                        Icon(
                            imageVector = Icons.Filled.Check,
                            contentDescription = "已选",
                            tint = colors.accent,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
                if (index != options.lastIndex) HorizontalDivider(color = colors.borderSubtle)
            }
        }
    }
}

@Composable
private fun AuditRow(item: AdminAuditLogItem, onClick: () -> Unit) {
    val colors = HotSpotTheme.colors
    val actionLabel = AUDIT_ACTION_LABELS[item.action] ?: item.action.ifBlank { "—" }
    val targetLabel = AUDIT_TARGET_LABELS[item.targetType] ?: item.targetType.ifBlank { "—" }
    Column(
        Modifier
            .fillMaxWidth()
            .clickable { onClick() }
            .padding(horizontal = Spacing.sm, vertical = Spacing.sm2), // 外层 ListGroup 8 + 内层 8 = 16
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = actionLabel,
                style = MaterialTheme.typography.bodyLarge,
                color = colors.textPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            Spacer(Modifier.width(Spacing.sm))
            Text(text = targetLabel, style = MaterialTheme.typography.labelSmall, color = colors.accent)
        }
        Spacer(Modifier.height(2.dp))
        // C104：操作者 11/500 + 时间 12/400 拆行，时间为完整日期（Figma 审计 12/400 / Web formatDateTime）
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = item.operator.nickname.ifBlank { "系统" },
                style = MaterialTheme.typography.labelSmall,
                color = colors.textSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = " · " + TimeFormat.dateTime(item.createdAt),
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
            )
        }
        val target = item.targetName?.takeIf { it.isNotBlank() } ?: item.targetId
        if (target.isNotBlank()) {
            Text(
                text = targetLabel + "：" + target,
                style = HotSpotTextStyles.caption,
                color = colors.textSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        val detail = formatAuditDetails(item.details)
        if (detail.isNotBlank()) {
            Text(
                text = detail,
                style = HotSpotTextStyles.caption,
                color = colors.textSecondary,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
        val network = listOfNotNull(
            item.ipLocation?.takeIf { it.isNotBlank() }?.let { "归属 " + it },
            item.ipAddress?.takeIf { it.isNotBlank() },
            item.deviceSummary?.takeIf { it.isNotBlank() },
        ).joinToString(" · ")
        if (network.isNotBlank()) {
            Text(
                text = network,
                style = HotSpotTextStyles.caption,
                color = colors.textSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

private fun auditMatches(item: AdminAuditLogItem, q: String): Boolean {
    val hay = listOf(
        item.operator.nickname,
        item.operator.userId,
        item.action,
        AUDIT_ACTION_LABELS[item.action] ?: "",
        item.targetType,
        AUDIT_TARGET_LABELS[item.targetType] ?: "",
        item.targetId,
        item.targetName ?: "",
        formatAuditDetails(item.details),
        item.ipLocation ?: "",
        item.ipAddress ?: "",
        item.deviceSummary ?: "",
    ).joinToString(" ").lowercase()
    return hay.contains(q.lowercase())
}

private fun formatAuditDetails(details: JsonElement?): String {
    if (details == null || details is kotlinx.serialization.json.JsonNull) return ""
    return when (details) {
        is JsonObject -> details.entries
            .filter { it.key != "type" } // type 恒等于 action，列表行已有动作中文名，不重复展示
            .joinToString(" · ") { (k, v) -> k + ": " + formatJsonValue(v) }
        else -> formatJsonValue(details)
    }
}

private fun formatAuditDetailsLines(details: JsonElement?): List<Pair<String, String>> {
    if (details !is JsonObject) return emptyList()
    return details.entries
        .filter { it.key != "type" }
        .map { (key, value) -> (AUDIT_DETAIL_LABELS[key] ?: key) to formatJsonValue(value) }
}

private fun formatJsonValue(value: JsonElement): String = when (value) {
    is JsonPrimitive -> value.content
    is JsonArray -> value.joinToString(", ") { formatJsonValue(it) }
    is JsonObject -> value.entries.joinToString(", ") { (k, v) -> k + ": " + formatJsonValue(v) }
    else -> value.toString()
}

/** 日期选择器返回 UTC 零点毫秒；转换为本地时区当日起点/终点（审计 start/end 为闭区间）。 */
private fun localStartIso(millis: Long): String =
    Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate()
        .atStartOfDay(ZoneId.systemDefault()).toInstant().toString()

private fun localEndIso(millis: Long): String =
    Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate()
        // end_time 是闭区间，取当日最后一微秒（Postgres 时间精度），避免漏掉当天最后 1 秒内的日志。
        .atTime(23, 59, 59, 999_999_000).atZone(ZoneId.systemDefault()).toInstant().toString()

private fun localDateLabel(millis: Long): String =
    Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate()
        .format(java.time.format.DateTimeFormatter.ofPattern("MM-dd"))

private val TARGET_TYPES = listOf(
    "全部" to null,
    "用户" to "user",
    "群组" to "group",
    "公告" to "announcement",
    "角色" to "role",
    "管理员" to "admin",
    "举报" to "report",
    "标签" to "tag",
    "配置" to "config",
)

private val AUDIT_DETAIL_LABELS = mapOf(
    "reason" to "原因",
    "duration_days" to "封禁天数",
    "duration_minutes" to "禁言分钟",
    "title" to "标题",
    "changed_fields" to "变更字段",
    "role_name" to "角色",
    "permissions" to "权限",
    "added_permissions" to "新增权限",
    "removed_permissions" to "移除权限",
    "target_user_id" to "目标用户",
    "role_ids" to "角色 ID",
    "award_all_permissions" to "授予全部权限",
    "report_id" to "举报 ID",
    "action" to "处理动作",
    "note" to "备注",
    "name" to "名称",
    "active" to "启用",
    "config_key" to "配置键",
    "old_value" to "旧值",
    "new_value" to "新值",
    "group_id" to "群组 ID",
)

private val AUDIT_TARGET_LABELS = mapOf(
    "user" to "用户",
    "group" to "群组",
    "announcement" to "公告",
    "role" to "角色",
    "admin" to "管理员",
    "report" to "举报",
    "tag" to "标签",
    "config" to "配置",
)

private val AUDIT_ACTION_LABELS = mapOf(
    "user.ban" to "封禁用户",
    "user.unban" to "解封用户",
    "group.dismiss" to "解散群组",
    "group.member_mute" to "禁言成员",
    "group.member_ban" to "封禁成员",
    "group.member_remove" to "移除成员",
    "announcement.create" to "发布公告",
    "announcement.update" to "更新公告",
    "announcement.delete" to "删除公告",
    "role.create" to "创建角色",
    "role.update" to "更新角色",
    "role.delete" to "删除角色",
    "role.set_permissions" to "设置角色权限",
    "admin.award" to "授权管理员",
    "admin.revoke" to "撤销管理员",
    "report.judge" to "裁决举报",
    "tag.set_ban" to "标签屏蔽",
    "config.update" to "更新配置",
)
