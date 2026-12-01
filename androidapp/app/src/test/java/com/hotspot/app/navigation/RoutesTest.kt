package com.hotspot.app.navigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RoutesTest {
    @Test
    fun `only primary tabs show bottom navigation`() {
        assertEquals(Routes.tabRoutes, Routes.bottomBarRoutes)
        assertTrue(Routes.bottomBarRoutes.contains(Routes.NEARBY))
        assertFalse(Routes.bottomBarRoutes.contains(Routes.NEARBY_PEOPLE))
        assertFalse(Routes.bottomBarRoutes.contains(Routes.NEARBY_GROUPS))
        assertFalse(Routes.bottomBarRoutes.contains(Routes.NEARBY_MOMENTS))
    }
}
