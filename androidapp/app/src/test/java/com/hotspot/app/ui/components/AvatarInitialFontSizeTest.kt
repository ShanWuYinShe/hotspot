package com.hotspot.app.ui.components

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * 头像占位首字字号口径（sp）：直径 × 0.42，下限 14sp。
 *
 * 与前端 shared/Avatar.svelte、鸿蒙 SystemAvatar（max(FONT.SIZE.MD, size × ICON_GLYPH_RATIO)）、
 * 设计稿（88px 圆内 36px）同口径；跨端一致性由 frontend/scripts/check-cross-platform-avatar.mjs
 * 强制，本测试锁住安卓侧的取值（token 由 Web CSS 生成，改口径需三端同步）。
 */
class AvatarInitialFontSizeTest {

    @Test
    fun `小头像不低于 14sp 下限`() {
        assertEquals(14f, avatarInitialFontSizeSp(22f), 0.001f)
        assertEquals(14f, avatarInitialFontSizeSp(32f), 0.001f)
        assertEquals(14f, avatarInitialFontSizeSp(33f), 0.001f)
    }

    @Test
    fun `大头像按 0_42 比例放大`() {
        assertEquals(16.8f, avatarInitialFontSizeSp(40f), 0.001f)
        assertEquals(20.16f, avatarInitialFontSizeSp(48f), 0.001f)
        assertEquals(33.6f, avatarInitialFontSizeSp(80f), 0.001f)
    }

    @Test
    fun `直径未指定时回落到下限`() {
        assertEquals(14f, avatarInitialFontSizeSp(Float.NaN), 0.001f)
    }
}
