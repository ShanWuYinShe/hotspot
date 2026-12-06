package com.hotspot.app.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** 底部阻断带最小高度：与 Dock 面板底部留白同口径（Web/鸿蒙 max(12px, 安全区)）。 */
private val MinBottomBandHeight = 12.dp

/**
 * 底部阻断带高度 = max(系统导航栏/手势安全区, 12dp)。
 * 无 Dock 页面的滚动内容底部净空取该值，保证末行能完整滚到带上方；
 * 有 Dock 页面该高度正好落在 Dock 面板下方的安全区留白内，不与面板点击区重叠。
 */
@Composable
fun rememberBottomBandHeight(): Dp {
    val navigationBar = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    return if (navigationBar > MinBottomBandHeight) navigationBar else MinBottomBandHeight
}

/**
 * 透明、全宽、贴屏幕底部的阻断带：吞掉落在带内的所有触摸事件，
 * 防止贴底内容（列表末行、边角操作区）误触；本身不绘制、不提供点击语义。
 */
@Composable
fun BottomTouchBlocker(modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(rememberBottomBandHeight())
            .pointerInput(Unit) {
                awaitPointerEventScope {
                    while (true) {
                        val event = awaitPointerEvent()
                        event.changes.forEach { it.consume() }
                    }
                }
            },
    )
}
