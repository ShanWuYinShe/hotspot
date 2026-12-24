package com.hotspot.app.util

import com.hotspot.app.BuildConfig
import java.net.URI
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

/**
 * 媒体 URL 归一：spec 允许 *_url 返回绝对 URL，或站内相对路径（如 /public/v1/media/avatars/<id>）。
 * 相对路径按「当前 API origin」拼接（BuildConfig.API_BASE_URL 只含 origin，不含 /api/v1 段）。
 */
object MediaUrls {
    fun absolute(url: String?): String? {
        if (url.isNullOrBlank()) return null
        if (url.startsWith("http://") || url.startsWith("https://")) return url
        return if (url.startsWith("/")) BuildConfig.API_BASE_URL + url else BuildConfig.API_BASE_URL + "/" + url
    }
}

/** 时间展示：API 统一返回 UTC ISO 8601；列表展示相对时间，详情展示本地时间。 */
object TimeFormat {
    private val formatter = DateTimeFormatter.ofPattern("MM-dd HH:mm").withZone(ZoneId.systemDefault())
    private val clockFormatter = DateTimeFormatter.ofPattern("HH:mm").withZone(ZoneId.systemDefault())
    private val dateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(ZoneId.systemDefault())

    fun relative(iso: String?): String {
        val instant = parse(iso) ?: return ""
        val now = Instant.now()
        val minutes = ChronoUnit.MINUTES.between(instant, now)
        return when {
            minutes < 1 -> "刚刚"
            minutes < 60 -> minutes.toString() + " 分钟前"
            minutes < 60 * 24 -> (minutes / 60).toString() + " 小时前"
            minutes < 60 * 24 * 7 -> (minutes / (60 * 24)).toString() + " 天前"
            else -> formatter.format(instant)
        }
    }


    /**
     * 信息流卡片相对时间（对齐 Web HomeFeedItem relativeTime：
     * 今天/分钟/小时 → 天前（≤7）→ N周前，与设计稿卡内「2周前」口径一致）。
     */
    fun feedRelative(iso: String?): String {
        val instant = parse(iso) ?: return ""
        val now = Instant.now()
        val minutes = ChronoUnit.MINUTES.between(instant, now)
        return when {
            minutes < 1 -> "刚刚"
            minutes < 60 -> minutes.toString() + "分钟前"
            minutes < 60 * 24 -> (minutes / 60).toString() + "小时前"
            else -> {
                val days = ChronoUnit.DAYS.between(instant.atZone(ZoneId.systemDefault()).toLocalDate(), now.atZone(ZoneId.systemDefault()).toLocalDate())
                when {
                    days <= 1 -> "今天"
                    days <= 7 -> days.toString() + "天前"
                    else -> (days / 7).toString() + "周前"
                }
            }
        }
    }


    /** 聊天气泡时间：HH:mm（对齐 Web formatTime / 鸿蒙 formatMessageTime）。 */
    fun clock(iso: String?): String {
        val instant = parse(iso) ?: return ""
        return clockFormatter.format(instant)
    }


    /** 本地日期 key（yyyy-MM-dd），用于消息日期分组（对齐 Web groupMessagesByDay / 鸿蒙 getLocalDayKey）。 */
    fun dayKey(iso: String?): String {
        val instant = parse(iso) ?: return ""
        return instant.atZone(ZoneId.systemDefault()).toLocalDate().toString()
    }

    /** 日期分隔标签：今天 / 昨天 / M月D日 / YYYY年M月D日（对齐 Web formatDateLabel）。 */
    fun dateLabel(iso: String?): String {
        val instant = parse(iso) ?: return ""
        val zone = ZoneId.systemDefault()
        val date = instant.atZone(zone).toLocalDate()
        val today = java.time.LocalDate.now(zone)
        return when {
            date.isEqual(today) -> "今天"
            date.isEqual(today.minusDays(1)) -> "昨天"
            date.year == today.year -> "${date.monthValue}月${date.dayOfMonth}日"
            else -> "${date.year}年${date.monthValue}月${date.dayOfMonth}日"
        }
    }

    /** 会话列表时间：今天 HH:mm / 昨天 / M月D日 / YYYY年M月D日（对齐 Web formatChatListTime）。 */
    fun chatList(iso: String?): String {
        val instant = parse(iso) ?: return ""
        val zone = ZoneId.systemDefault()
        val date = instant.atZone(zone).toLocalDate()
        val today = java.time.LocalDate.now(zone)
        val dayDiff = ChronoUnit.DAYS.between(date, today)
        return when {
            dayDiff == 0L -> clock(iso)
            dayDiff == 1L -> "昨天"
            date.year == today.year -> "${date.monthValue}月${date.dayOfMonth}日"
            else -> "${date.year}年${date.monthValue}月${date.dayOfMonth}日"
        }
    }

    fun absolute(iso: String?): String {
        val instant = parse(iso) ?: return ""
        return formatter.format(instant)
    }

    /** 完整日期时间（yyyy-MM-dd HH:mm）：审计日志行/详情（对齐 Web formatDateTime / Figma 审计 12/400）。 */
    fun dateTime(iso: String?): String {
        val instant = parse(iso) ?: return ""
        return dateTimeFormatter.format(instant)
    }

    private fun parse(iso: String?): Instant? {
        if (iso.isNullOrBlank()) return null
        return try {
            Instant.parse(iso)
        } catch (_: Exception) {
            try {
                java.time.OffsetDateTime.parse(iso).toInstant()
            } catch (_: Exception) {
                null
            }
        }
    }
}

/**
 * 群详情指标「距你」：distance 由后端基于浏览锚点计算，客户端只做单位格式化
 * （<1km 用 m、否则 km 保留一位小数，设计稿 87:1696 的「426m」样式）。
 */
fun formatDistanceShort(meters: Double?): String? = when {
    meters == null || meters.isNaN() || meters < 0 -> null
    meters < 1000 -> meters.toInt().toString() + "m"
    else -> String.format(java.util.Locale.US, "%.1fkm", meters / 1000)
}

/** 群成员角色文案（spec → GroupRole）：owner→群主 / admin→管理员 / member 不显示徽章。 */
fun groupRoleLabel(role: String?): String? = when (role) {
    "owner" -> "群主"
    "admin" -> "管理员"
    else -> null
}

/** 群公告管理权限（owner/admin；服务端 10200 仍是最终兜底）。 */
fun canManageGroupAnnouncements(role: String?): Boolean = role == "owner" || role == "admin"

/** 主机名展示（设置页 About 用；URL 非法时原样返回）。 */
fun originLabel(baseUrl: String): String = try {
    URI(baseUrl).host ?: baseUrl
} catch (_: Exception) {
    baseUrl
}
