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
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** 底部安全区下限（手机）：系统 inset 更小时仍保留的呼吸高度（设计口径 34）。 */
private val BottomSafeFloorPhone = 34.dp
/** 底部安全区下限（平板）：系统 inset 更小时仍保留的呼吸高度（设计口径 20）。 */
private val BottomSafeFloorTablet = 20.dp

/**
 * 底部安全区下限（唯一来源，Dock 与阻断带共用）：手机 34 / 平板 20。
 * 设备形态沿用 MainActivity 既有判定：smallestScreenWidthDp < 600 为手机，否则平板/折叠屏。
 * 系统 inset 更大时由调用方取 max，本值只是下限，不写死安全区高度。
 */
@Composable
fun rememberBottomSafeFloor(): Dp {
    val smallestWidthDp = LocalConfiguration.current.smallestScreenWidthDp
    return if (smallestWidthDp >= 600) BottomSafeFloorTablet else BottomSafeFloorPhone
}

/**
 * 底部阻断带高度 = max(系统导航栏 inset, 设备下限)。
 * 无 Dock 页面的滚动内容底部净空取该值，保证末行能完整滚到带上方；
 * 有 Dock 页面该高度正好落在 Dock 面板下方的安全区留白内，不与面板点击区重叠。
 */
@Composable
fun rememberBottomBandHeight(): Dp {
    val navigationBar = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    val floor = rememberBottomSafeFloor()
    return if (navigationBar > floor) navigationBar else floor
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
