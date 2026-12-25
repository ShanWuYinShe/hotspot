package com.hotspot.app.ui.theme

import androidx.compose.ui.unit.dp

/**
 * 间距刻度：对齐 design-system §5（4px 网格 + 微步，不强制收敛）。
 * 页面只消费这些档位，禁止在组件里写裸 dp 间距字面量。
 */
object Spacing {
    val half = 2.dp
    val three = 3.dp
    val xs = 4.dp
    val sm2 = 6.dp
    val sm = 8.dp
    val md2 = 10.dp
    val md = 12.dp
    val md3 = 14.dp
    val lg = 16.dp
    val lgPlus = 18.dp
    val lg2 = 20.dp
    val xl = 24.dp
    val xxl = 32.dp
}

/**
 * 透明度基线（design-system §11 鸿蒙 OPACITY 的平台等价档；前端无 0.38 档，
 * 该值只用于 disabled 的可辨性，不用于装饰）。
 */
object OpacityTokens {
    const val DISABLED = 0.38f
}

/**
 * 组件与布局尺寸：对齐 docs/design-system.md §12.2 与 Figma 设计规范页（421:8）组件库规格。
 * 这些是布局几何（非主题风格），不随主题变化。
 */
object Dimens {
    // 页面
    val pageGutter = Spacing.lg // 移动端 16
    val pageTopGap = Spacing.lg
    val sectionGap = Spacing.xl // 24
    val sectionInnerGap = Spacing.md // 12

    // 触控
    val minTouchTarget = 44.dp // mobile-ui-conventions：有效热区 ≥44dp

    // 按钮档位（Figma 组件库：SM32 / MD42 / LG48）
    val buttonSm = 32.dp
    val buttonMd = 42.dp
    val buttonLg = 48.dp

    // 输入
    val inputHeight = 43.dp // 表单输入（16 圆角）
    val searchInputHeight = 39.dp // 搜索胶囊（39 高）

    // 徽章 / Tab / 列表 / 导航
    val badgeSm = 20.dp
    val badgeMd = 24.dp
    /** 关注胶囊高 32（C81，对齐 Figma 附近的人卡 70×32 / 群组卡 48×32 / 关系行 81×32） */
    val followPill = 32.dp
    /** 加入胶囊高 32（C83，对齐 Figma 附近群组卡加入钮 48×32；与关注胶囊同高、不同语义） */
    val joinPill = 32.dp
    /**
     * 他人主页动作行的「内容宽」断点（C126）：600dp —— 视口宽度 ≥ 此值时两枚动作收为内容宽并排（gap 8、靠左）。
     * 口径 = Web Tailwind `sm`(600px) 断点（frontend/src/styles/tailwind.css 的 --breakpoint-sm: 600px），
     * 与 Android sw600dp 平板阈值同源；canonical 画布平板板 1302:10045 = 私信 82×42 / 已关注 96×42。
     * 窄屏保留手机范式「两枚各占一半」，不改动。
     */
    val profileActionContentMinDp = 600
    val tabBar = 34.dp // 分段轨道高；选中块填满轨道（三端统一，鸿蒙 SEGMENTED_TRACK_HEIGHT / Web TabBar segmented 同值）
    val listRow = 64.dp
    val bottomNavHeight = 60.dp // 悬浮 Dock 面板高（三端统一，对齐设计稿「底部导航」522:2 面板高）
    /**
     * 悬浮 Dock 面板宽度上限（C123）：360dp —— 宽度由内容决定而非屏幕宽。
     * 口径 = 画布 Figma「Navigation/Dock」组件 360×60；构成：面板内距 6×2 + 导航槽位 73×4 + FAB 块 56。
     * 平板上不再把 Dock 摊到整屏宽（此前 834dp 屏上岛体 ≈806dp、每槽 161dp）。
     */
    val dockPanelWidth = 360.dp
    /** 单个导航槽位节度（C123）：73dp = (360 − 12 − 56) ÷ 4；窄屏等分收缩，宽屏不长。 */
    val dockSlotWidth = 73.dp
    /** FAB 块宽（C123）：56dp = 48 圆钮 + 左右各 4；与 Web px-1 / 鸿蒙 4vp 同口径。 */
    val dockFabBlockWidth = 56.dp
    val backButton = 42.dp
    val iconButton = 36.dp
    val brandLogo = 26.dp // 首页品牌行 Logo 边长（三端同值：鸿蒙 COMPONENT.BRAND_LOGO_SIZE）

    // 图标（独立刻度，与字号解耦）
    val icon2xs = 14.dp
    val iconXs = 16.dp
    val iconSm = 20.dp
    val iconMd = 24.dp
    val iconLg = 32.dp
    val iconEmpty = 48.dp

    // 头像
    val avatarXxs = 22.dp
    val avatarXs = 32.dp
    val avatarSm = 40.dp
    val avatarMd = 48.dp
    /** 附近枢纽「附近的人」行式条头像 44（C85：对齐 Figma 移动端枢纽行式条 44×44；名片卡仍用 avatarMd 48） */
    val avatarRow = 44.dp
    /** 消息列表会话行头像 44（C87：对齐 Figma 消息列表会话行 44×44 —— 私聊圆形 / 群聊圆角方 r12 + 群聊徽标） */
    val avatarConversation = 44.dp
    /** 他人主页「群组」分区行内群头像 36（C127：对齐画布 移动 1299:4172 / 平板 1302:10115 = 36×36 圆形 r9999 + Web UserCollections size-9 rounded-full 36px） */
    val avatarGroupRow = 36.dp
    val avatarLg = 80.dp
}
