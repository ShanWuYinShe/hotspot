package com.hotspot.app.ui.screens

import android.widget.Toast
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.hotspot.app.AppContainer
import com.hotspot.app.data.api.ApiResult
import com.hotspot.app.data.model.AdminOperatorItem
import com.hotspot.app.data.model.AdminPermissionItem
import com.hotspot.app.data.model.AdminRoleItem
import com.hotspot.app.data.model.AdminUserItem
import com.hotspot.app.ui.components.Avatar
import com.hotspot.app.ui.components.Badge
import com.hotspot.app.ui.components.BadgeSize
import com.hotspot.app.ui.components.BadgeTone
import com.hotspot.app.ui.components.ButtonSize
import com.hotspot.app.ui.components.ButtonVariant
import com.hotspot.app.ui.components.EmptyState
import com.hotspot.app.ui.components.ErrorState
import com.hotspot.app.ui.components.ListEnd
import com.hotspot.app.ui.components.ListGroup
import com.hotspot.app.ui.components.LoadingState
import com.hotspot.app.ui.components.PageHeader
import com.hotspot.app.ui.components.SystemButton
import com.hotspot.app.ui.components.SystemInput
import com.hotspot.app.ui.components.TabPills
import com.hotspot.app.ui.components.rememberBottomBandHeight
import com.hotspot.app.ui.theme.Dimens
import com.hotspot.app.ui.theme.HotSpotTextStyles
import com.hotspot.app.ui.theme.HotSpotTheme
import com.hotspot.app.ui.theme.Spacing
import com.hotspot.app.ui.theme.hotSpotSwitchColors
import com.hotspot.app.util.TimeFormat
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * 管理后台 · 权限与角色（仅平台管理员 RBAC manage）：平台管理员列表、角色定义与权限字典。
 * 当前为只读视图；授权/撤销管理员（rbac/admins/award|revoke）待后续接入。
 */
@Composable
fun AdminRbacScreen(onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val colors = HotSpotTheme.colors
    var tabIndex by remember { mutableIntStateOf(0) }
    var admins by remember { mutableStateOf<List<AdminOperatorItem>>(emptyList()) }
    var adminCursor by remember { mutableStateOf<String?>(null) }
    var roles by remember { mutableStateOf<List<AdminRoleItem>>(emptyList()) }
    var permissions by remember { mutableStateOf<List<AdminPermissionItem>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var loadingMore by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var reloadKey by remember { mutableIntStateOf(0) }
    var awardOpen by remember { mutableStateOf(false) }
    var awardQuery by remember { mutableStateOf("") }
    var awardSearching by remember { mutableStateOf(false) }
    var awardResults by remember { mutableStateOf<List<AdminUserItem>>(emptyList()) }
    var awardSelected by remember { mutableStateOf<AdminUserItem?>(null) }
    var awardAll by remember { mutableStateOf(false) }
    var awardRoleIds by remember { mutableStateOf(setOf<String>()) }
    var awardSaving by remember { mutableStateOf(false) }
    var revokeTarget by remember { mutableStateOf<AdminOperatorItem?>(null) }
    var revoking by remember { mutableStateOf(false) }
    var roleEditorOpen by remember { mutableStateOf(false) }
    var editingRole by remember { mutableStateOf<AdminRoleItem?>(null) }
    var roleName by remember { mutableStateOf("") }
    var roleDescription by remember { mutableStateOf("") }
    var rolePermissionKeys by remember { mutableStateOf(setOf<String>()) }
    var roleSaving by remember { mutableStateOf(false) }
    var deleteRoleTarget by remember { mutableStateOf<AdminRoleItem?>(null) }
    var deletingRole by remember { mutableStateOf(false) }

    LaunchedEffect(reloadKey) {
        loading = true
        error = null
        val rolesResult = AppContainer.adminRepository.fetchRoles()
        val permissionsResult = AppContainer.adminRepository.fetchPermissions()
        val adminsResult = AppContainer.adminRepository.fetchAdmins(null)
        val failure = listOfNotNull(
            (rolesResult as? ApiResult.Err)?.error?.userMessage,
            (permissionsResult as? ApiResult.Err)?.error?.userMessage,
            (adminsResult as? ApiResult.Err)?.error?.userMessage,
        ).firstOrNull()
        if (failure != null) {
            error = failure
        } else {
            roles = (rolesResult as ApiResult.Ok).data.items
            permissions = (permissionsResult as ApiResult.Ok).data.items
            val page = (adminsResult as ApiResult.Ok).data
            admins = page.items
            adminCursor = page.nextCursor
        }
        loading = false
    }

    LaunchedEffect(awardQuery, awardOpen) {
        if (!awardOpen) return@LaunchedEffect
        if (awardQuery.isBlank()) {
            awardResults = emptyList()
            return@LaunchedEffect
        }
        delay(350)
        awardSearching = true
        when (val result = AppContainer.adminRepository.searchUsers(awardQuery, null, null)) {
            is ApiResult.Ok -> awardResults = result.data.items.take(6)
            is ApiResult.Err -> awardResults = emptyList()
        }
        awardSearching = false
    }

    fun loadMoreAdmins() {
        val next = adminCursor ?: return
        if (loadingMore) return
        loadingMore = true
        scope.launch {
            when (val result = AppContainer.adminRepository.fetchAdmins(next)) {
                is ApiResult.Ok -> {
                    admins = (admins + result.data.items).distinctBy { it.user.userId }
                    adminCursor = result.data.nextCursor
                }
                is ApiResult.Err -> Unit
            }
            loadingMore = false
        }
    }

    Column(Modifier.fillMaxSize()) {
        PageHeader(
            title = "权限与角色",
            subtitle = "平台管理员",
            onBack = onBack,
            actions = {
                if (tabIndex == 1) {
                    SystemButton(
                        text = "新建角色",
                        onClick = {
                            editingRole = null
                            roleName = ""
                            roleDescription = ""
                            rolePermissionKeys = emptySet()
                            roleEditorOpen = true
                        },
                        variant = ButtonVariant.PRIMARY,
                        size = ButtonSize.SM,
                    )
                    Spacer(Modifier.width(Spacing.sm))
                }
                if (tabIndex == 0) {
                    SystemButton(
                        text = "授权",
                        onClick = {
                            awardQuery = ""
                            awardResults = emptyList()
                            awardSelected = null
                            awardAll = false
                            awardRoleIds = emptySet()
                            awardOpen = true
                        },
                        variant = ButtonVariant.PRIMARY,
                        size = ButtonSize.SM,
                    )
                    Spacer(Modifier.width(Spacing.sm))
                }
                SystemButton(
                    text = "刷新",
                    onClick = { reloadKey += 1 },
                    variant = ButtonVariant.SECONDARY,
                    size = ButtonSize.SM,
                    enabled = !loading,
                )
            },
        )
        Column(Modifier.padding(horizontal = Spacing.lg)) {
            TabPills(
                options = listOf("管理员", "角色", "权限"),
                selectedIndex = tabIndex,
                onSelected = { tabIndex = it },
            )
            Spacer(Modifier.height(Spacing.sm))
        }
        when {
            loading && admins.isEmpty() && roles.isEmpty() -> LoadingState(message = "正在加载权限配置…")
            error != null && admins.isEmpty() -> ErrorState(message = error ?: "加载失败", onRetry = { reloadKey += 1 })
            tabIndex == 0 -> {
                if (admins.isEmpty()) {
                    EmptyState(title = "暂无平台管理员", description = "授权后管理员会出现在这里。")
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
                        item {
                            ListGroup {
                                admins.forEachIndexed { index, item ->
                                    AdminRow(
                                        item = item,
                                        onRevoke = if (item.permissions.contains("*")) null else {
                                            { revokeTarget = item }
                                        },
                                    )
                                    if (index != admins.lastIndex) {
                                        HorizontalDivider(color = colors.borderSubtle)
                                    }
                                }
                            }
                        }
                        if (adminCursor != null) {
                            item {
                                Box(Modifier.padding(vertical = Spacing.lg)) {
                                    SystemButton(
                                        text = if (loadingMore) "加载中…" else "加载更多",
                                        onClick = { loadMoreAdmins() },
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
            tabIndex == 1 -> {
                if (roles.isEmpty()) {
                    EmptyState(title = "暂无角色", description = "服务端尚未配置 RBAC 角色。")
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
                        item {
                            ListGroup {
                                roles.forEachIndexed { index, role ->
                                    RoleRow(
                                        role = role,
                                        onEdit = {
                                            editingRole = role
                                            roleName = role.name
                                            roleDescription = role.description.orEmpty()
                                            rolePermissionKeys = role.permissions.toSet()
                                            roleEditorOpen = true
                                        },
                                        onDelete = { deleteRoleTarget = role },
                                    )
                                    if (index != roles.lastIndex) {
                                        HorizontalDivider(color = colors.borderSubtle)
                                    }
                                }
                            }
                        }
                        item { Box(Modifier.padding(vertical = Spacing.lg)) { ListEnd() } }
                    }
                }
            }
            else -> {
                if (permissions.isEmpty()) {
                    EmptyState(title = "暂无权限项", description = "服务端尚未返回权限字典。")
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
                        item {
                            ListGroup {
                                permissions.forEachIndexed { index, permission ->
                                    PermissionRow(permission)
                                    if (index != permissions.lastIndex) {
                                        HorizontalDivider(color = colors.borderSubtle)
                                    }
                                }
                            }
                        }
                        item { Box(Modifier.padding(vertical = Spacing.lg)) { ListEnd() } }
                    }
                }
            }
        }
    }
    if (awardOpen) {
        AlertDialog(
            onDismissRequest = { if (!awardSaving) awardOpen = false },
            title = { Text("授权平台管理员") },
            text = {
                Column {
                    SystemInput(
                        value = awardQuery,
                        onValueChange = { awardQuery = it },
                        label = "搜索用户昵称",
                        placeholder = "输入昵称，例如 Mika…",
                        enabled = !awardSaving,
                    )
                    if (awardSelected != null) {
                        Spacer(Modifier.height(Spacing.xs))
                        Text(
                            text = "已选：" + (awardSelected?.user?.nickname ?: "") +
                                "（" + (awardSelected?.user?.userId ?: "") + "）",
                            // C100：Android-only 对话框选中态 meta 11/400（按平台 secondary 口径）
                            style = HotSpotTextStyles.caption,
                            color = colors.accent,
                        )
                    }
                    if (awardSearching) {
                        Spacer(Modifier.height(Spacing.xs))
                        Text("搜索中…", style = HotSpotTextStyles.caption, color = colors.textSecondary)
                    } else if (awardResults.isNotEmpty()) {
                        Spacer(Modifier.height(Spacing.xs))
                        awardResults.forEach { candidate ->
                            Row(
                                Modifier
                                    .fillMaxWidth()
                                    .clickable(enabled = !awardSaving) {
                                        awardSelected = candidate
                                        awardResults = emptyList()
                                        awardQuery = candidate.user.nickname
                                    }
                                    .padding(vertical = Spacing.xs),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = candidate.user.nickname.ifBlank { candidate.user.userId },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textPrimary,
                                    modifier = Modifier.weight(1f),
                                )
                                Text(
                                    text = candidate.user.userId,
                                    style = HotSpotTextStyles.caption,
                                    color = colors.textSecondary,
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(Spacing.sm))
                    Text("角色", style = MaterialTheme.typography.titleSmall, color = colors.textPrimary)
                    roles.forEach { role ->
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clickable(enabled = !awardAll && !awardSaving) {
                                    awardRoleIds = if (role.roleId in awardRoleIds) {
                                        awardRoleIds - role.roleId
                                    } else {
                                        awardRoleIds + role.roleId
                                    }
                                }
                                .padding(vertical = Spacing.xs),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Checkbox(
                                checked = role.roleId in awardRoleIds,
                                onCheckedChange = null,
                                enabled = !awardAll && !awardSaving,
                            )
                            Text(
                                text = role.name + "（" + role.permissions.size + " 项权限）",
                                style = MaterialTheme.typography.bodySmall,
                                color = if (awardAll) colors.textSecondary else colors.textPrimary,
                            )
                        }
                    }
                    Row(
                        Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "授予全部权限（仅 superadmin 可执行）",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                            modifier = Modifier.weight(1f),
                        )
                        Switch(
                            checked = awardAll,
                            onCheckedChange = { awardAll = it },
                            enabled = !awardSaving,
                            colors = hotSpotSwitchColors(),
                        )
                    }
                }
            },
            confirmButton = {
                SystemButton(
                    text = if (awardSaving) "授权中…" else "授权",
                    onClick = {
                        if (awardSaving) return@SystemButton
                        val target = awardSelected
                        if (target == null) {
                            Toast.makeText(context, "请先选择用户", Toast.LENGTH_SHORT).show()
                            return@SystemButton
                        }
                        if (!awardAll && awardRoleIds.isEmpty()) {
                            Toast.makeText(context, "请选择角色或授予全部权限", Toast.LENGTH_SHORT).show()
                            return@SystemButton
                        }
                        awardSaving = true
                        scope.launch {
                            when (val result = AppContainer.adminRepository.awardAdmin(
                                userId = target.user.userId,
                                awardAllPermissions = awardAll,
                                roleIds = awardRoleIds.toList(),
                            )) {
                                is ApiResult.Ok -> {
                                    awardOpen = false
                                    reloadKey += 1
                                    Toast.makeText(context, "管理员已授权", Toast.LENGTH_SHORT).show()
                                }
                                is ApiResult.Err -> Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
                            }
                            awardSaving = false
                        }
                    },
                    variant = ButtonVariant.PRIMARY,
                    size = ButtonSize.SM,
                    enabled = !awardSaving,
                )
            },
            dismissButton = {
                SystemButton(
                    text = "取消",
                    onClick = { awardOpen = false },
                    variant = ButtonVariant.SECONDARY,
                    size = ButtonSize.SM,
                    enabled = !awardSaving,
                )
            },
        )
    }

    revokeTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { if (!revoking) revokeTarget = null },
            title = { Text("撤销管理员") },
            text = {
                Text(
                    text = "撤销「" + (target.user.nickname.ifBlank { target.user.userId }) +
                        "」的平台管理员权限？撤销后该用户立即失去管理后台访问。",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.textSecondary,
                )
            },
            confirmButton = {
                SystemButton(
                    text = if (revoking) "撤销中…" else "撤销",
                    onClick = {
                        if (revoking) return@SystemButton
                        revoking = true
                        scope.launch {
                            when (val result = AppContainer.adminRepository.revokeAdmin(target.user.userId)) {
                                is ApiResult.Ok -> {
                                    revokeTarget = null
                                    reloadKey += 1
                                    Toast.makeText(context, "已撤销管理员", Toast.LENGTH_SHORT).show()
                                }
                                is ApiResult.Err -> Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
                            }
                            revoking = false
                        }
                    },
                    variant = ButtonVariant.DANGER,
                    size = ButtonSize.SM,
                    enabled = !revoking,
                )
            },
            dismissButton = {
                SystemButton(
                    text = "取消",
                    onClick = { revokeTarget = null },
                    variant = ButtonVariant.SECONDARY,
                    size = ButtonSize.SM,
                    enabled = !revoking,
                )
            },
        )
    }
    if (roleEditorOpen) {
        AlertDialog(
            onDismissRequest = { if (!roleSaving) roleEditorOpen = false },
            title = { Text(if (editingRole == null) "新建角色" else "编辑角色") },
            text = {
                Column(
                    Modifier
                        .heightIn(max = 420.dp)
                        .verticalScroll(rememberScrollState()),
                ) {
                    SystemInput(
                        value = roleName,
                        onValueChange = { roleName = it },
                        label = "角色名称",
                        placeholder = "例如：内容审核员…",
                        enabled = !roleSaving,
                    )
                    Spacer(Modifier.height(Spacing.sm))
                    SystemInput(
                        value = roleDescription,
                        onValueChange = { roleDescription = it },
                        label = "描述（可选）",
                        placeholder = "这个角色负责哪些工作…",
                        enabled = !roleSaving,
                    )
                    Spacer(Modifier.height(Spacing.sm))
                    Text(
                        text = "权限（" + rolePermissionKeys.size + " 项已选）",
                        style = MaterialTheme.typography.titleSmall,
                        color = colors.textPrimary,
                    )
                    permissions.forEach { permission ->
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clickable(enabled = !roleSaving) {
                                    rolePermissionKeys = if (permission.key in rolePermissionKeys) {
                                        rolePermissionKeys - permission.key
                                    } else {
                                        rolePermissionKeys + permission.key
                                    }
                                }
                                .padding(vertical = Spacing.xs),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Checkbox(
                                checked = permission.key in rolePermissionKeys,
                                onCheckedChange = null,
                                enabled = !roleSaving,
                            )
                            Column(Modifier.weight(1f)) {
                                Text(
                                    text = permission.key,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textPrimary,
                                )
                                Text(
                                    text = permission.description,
                                    // C100：10/400（对齐 Web 权限描述 text-xxs）
                                    style = HotSpotTextStyles.micro,
                                    color = colors.textSecondary,
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = {
                SystemButton(
                    text = if (roleSaving) "保存中…" else "保存",
                    onClick = {
                        if (roleSaving) return@SystemButton
                        if (roleName.isBlank()) {
                            Toast.makeText(context, "角色名称不能为空", Toast.LENGTH_SHORT).show()
                            return@SystemButton
                        }
                        roleSaving = true
                        scope.launch {
                            val target = editingRole
                            if (target == null) {
                                when (val created = AppContainer.adminRepository.createRole(
                                    name = roleName.trim(),
                                    description = roleDescription.trim().ifBlank { null },
                                )) {
                                    is ApiResult.Ok -> {
                                        if (rolePermissionKeys.isNotEmpty()) {
                                            val permResult = AppContainer.adminRepository.setRolePermissions(
                                                created.data.roleId,
                                                rolePermissionKeys.toList(),
                                            )
                                            if (permResult is ApiResult.Err) {
                                                Toast.makeText(context, permResult.error.userMessage, Toast.LENGTH_SHORT).show()
                                            }
                                        }
                                        roleEditorOpen = false
                                        reloadKey += 1
                                        Toast.makeText(context, "角色已创建", Toast.LENGTH_SHORT).show()
                                    }
                                    is ApiResult.Err -> Toast.makeText(context, created.error.userMessage, Toast.LENGTH_SHORT).show()
                                }
                            } else {
                                when (val updated = AppContainer.adminRepository.updateRole(
                                    roleId = target.roleId,
                                    name = roleName.trim(),
                                    description = roleDescription.trim().ifBlank { null },
                                    clearDescription = roleDescription.isBlank() && !target.description.isNullOrBlank(),
                                )) {
                                    is ApiResult.Ok -> {
                                        val permResult = AppContainer.adminRepository.setRolePermissions(
                                            target.roleId,
                                            rolePermissionKeys.toList(),
                                        )
                                        if (permResult is ApiResult.Err) {
                                            Toast.makeText(context, permResult.error.userMessage, Toast.LENGTH_SHORT).show()
                                        }
                                        roleEditorOpen = false
                                        reloadKey += 1
                                        Toast.makeText(context, "角色已更新", Toast.LENGTH_SHORT).show()
                                    }
                                    is ApiResult.Err -> Toast.makeText(context, updated.error.userMessage, Toast.LENGTH_SHORT).show()
                                }
                            }
                            roleSaving = false
                        }
                    },
                    variant = ButtonVariant.PRIMARY,
                    size = ButtonSize.SM,
                    enabled = !roleSaving,
                )
            },
            dismissButton = {
                SystemButton(
                    text = "取消",
                    onClick = { roleEditorOpen = false },
                    variant = ButtonVariant.SECONDARY,
                    size = ButtonSize.SM,
                    enabled = !roleSaving,
                )
            },
        )
    }

    deleteRoleTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { if (!deletingRole) deleteRoleTarget = null },
            title = { Text("删除角色") },
            text = {
                Text(
                    text = "删除角色「" + target.name + "」？仍被管理员引用的角色无法删除。",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.textSecondary,
                )
            },
            confirmButton = {
                SystemButton(
                    text = if (deletingRole) "删除中…" else "删除",
                    onClick = {
                        if (deletingRole) return@SystemButton
                        deletingRole = true
                        scope.launch {
                            when (val result = AppContainer.adminRepository.deleteRole(target.roleId)) {
                                is ApiResult.Ok -> {
                                    deleteRoleTarget = null
                                    reloadKey += 1
                                    Toast.makeText(context, "角色已删除", Toast.LENGTH_SHORT).show()
                                }
                                is ApiResult.Err -> Toast.makeText(context, result.error.userMessage, Toast.LENGTH_SHORT).show()
                            }
                            deletingRole = false
                        }
                    },
                    variant = ButtonVariant.DANGER,
                    size = ButtonSize.SM,
                    enabled = !deletingRole,
                )
            },
            dismissButton = {
                SystemButton(
                    text = "取消",
                    onClick = { deleteRoleTarget = null },
                    variant = ButtonVariant.SECONDARY,
                    size = ButtonSize.SM,
                    enabled = !deletingRole,
                )
            },
        )
    }
}

@Composable
private fun AdminRow(
    item: AdminOperatorItem,
    onRevoke: (() -> Unit)? = null,
) {
    val colors = HotSpotTheme.colors
    val hasAll = item.permissions.contains("*")
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = Spacing.sm, vertical = Spacing.sm2), // 外层 ListGroup 8 + 内层 8 = 16
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Avatar(name = item.user.nickname, imageUrl = item.user.avatarUrl, size = Dimens.avatarSm)
        Spacer(Modifier.width(Spacing.sm2))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = item.user.nickname.ifBlank { item.user.userId },
                    // C105：管理员昵称 12/400（Figma 平台管理员列表 12/400 / Web 表格 text-sm）
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                Spacer(Modifier.width(Spacing.xs))
                if (hasAll) {
                    Badge(
                        text = "superadmin",
                        // C105：权限徽标 10/500 accent 胶囊（Figma superadmin 药丸 / Web Badge tone=accent）
                        tone = BadgeTone.ACCENT,
                        size = BadgeSize.SM,
                    )
                } else {
                    Badge(
                        text = item.permissions.size.toString() + " 项",
                        tone = BadgeTone.NEUTRAL,
                        size = BadgeSize.SM,
                    )
                }
            }
            Text(
                text = if (item.roles.isEmpty()) "—" else item.roles.joinToString("、") { it.name },
                // C105：角色列 12/400（Figma 角色 12/400 / Web 表格 text-sm；无角色显示 —）
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = "最近授权 " + TimeFormat.relative(item.grantedAt),
                // C100：Android 卡片附加 meta 11/400（Web 表格授权时间 12/400 登记适配）
                style = HotSpotTextStyles.caption,
                color = colors.textSecondary,
            )
        }
        if (onRevoke != null) {
            SystemButton(
                text = "撤销",
                onClick = onRevoke,
                variant = ButtonVariant.SECONDARY,
                size = ButtonSize.SM,
            )
        }
    }
}

@Composable
private fun RoleRow(
    role: AdminRoleItem,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
) {
    val colors = HotSpotTheme.colors
    Column(Modifier.fillMaxWidth().padding(horizontal = Spacing.sm, vertical = Spacing.sm2)) { // 外层 ListGroup 8 + 内层 8 = 16
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = role.name,
                // C105：角色名 12/400（Figma 角色权限画板 12/400 / Web 表格 text-sm）
                style = MaterialTheme.typography.bodyMedium,
                color = colors.textPrimary,
                modifier = Modifier.weight(1f),
            )
            Badge(
                text = role.permissions.size.toString() + " 项",
                // C105：角色权限数 10/500 neutral 胶囊（Figma 7 项 / Web Badge 默认 sm）
                tone = BadgeTone.NEUTRAL,
                size = BadgeSize.SM,
            )
        }
        role.description?.takeIf { it.isNotBlank() }?.let {
            Text(
                text = it,
                style = MaterialTheme.typography.bodySmall,
                color = colors.textSecondary,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Spacer(Modifier.height(Spacing.xs))
        Text(
            text = if (role.permissions.isEmpty()) "无权限" else role.permissions.joinToString("、"),
            // C100：Android 追加权限键列表 meta 11/400（Web 列表不展示权限键列）
            style = HotSpotTextStyles.caption,
            color = colors.textSecondary,
            maxLines = 3,
            overflow = TextOverflow.Ellipsis,
        )
        Spacer(Modifier.height(Spacing.xs))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = androidx.compose.foundation.layout.Arrangement.End) {
            SystemButton(
                text = "编辑",
                onClick = onEdit,
                variant = ButtonVariant.SECONDARY,
                size = ButtonSize.SM,
            )
            Spacer(Modifier.width(Spacing.xs))
            SystemButton(
                text = "删除",
                onClick = onDelete,
                variant = ButtonVariant.SECONDARY,
                size = ButtonSize.SM,
            )
        }
    }
}

@Composable
private fun PermissionRow(permission: AdminPermissionItem) {
    val colors = HotSpotTheme.colors
    Column(Modifier.fillMaxWidth().padding(horizontal = Spacing.sm, vertical = Spacing.sm2)) { // 外层 ListGroup 8 + 内层 8 = 16
        Text(
            text = permission.key,
            style = MaterialTheme.typography.bodyLarge,
            color = colors.textPrimary,
        )
        Text(
            text = permission.description,
            style = MaterialTheme.typography.bodySmall,
            color = colors.textSecondary,
        )
    }
}
