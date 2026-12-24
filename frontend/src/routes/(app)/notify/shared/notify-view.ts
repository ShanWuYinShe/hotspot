import type { NotifyPayload, NotifyType } from '@/api/types';

/**
 * 通知发送者：契约 payload 的 actor → user → applicant → rejected_by 取值链
 * （spec/api_spec_notify.md：group_application_received 的发送者是 applicant；
 * group_application_rejected 不暴露审批者身份，rejected_by 仅作兼容兜底）。
 * 无发送者返回空名（不渲染占位名）——契约中 report_resolved / report_dismissed /
 * group_application_accepted / system_announcement 都没有 actor。
 */
export function notifyActorOf(payload?: NotifyPayload): {
	id: string;
	name: string;
	avatar: string;
} {
	const source = payload?.actor ?? payload?.user ?? payload?.applicant ?? payload?.rejected_by;
	return {
		id: String(source?.user_id ?? ''),
		name: source?.nickname ?? '',
		avatar: source?.avatar_url ?? ''
	};
}

/**
 * 通知动作文案：逐条对齐 spec/api_spec_notify.md 的 NotifyPayload，
 * 并与鸿蒙 NotificationCenter.buildNotificationMessage、Android NotifyScreen.notifyPhrase 同口径。
 * 注意：契约里 mentioned 只有 actor + target_type + comment_preview，**没有 message 字段**，
 * 因此必须走本函数的分支（旧实现落到 else 取 payload.message → 通知行文案空白）。
 */
export function notifyPhraseOf(type: NotifyType | string, payload?: NotifyPayload): string {
	const groupName = payload?.group_name ?? '群组';
	switch (type) {
		case 'moment_commented':
			return payload?.comment_preview ?? '评论了你的动态';
		case 'comment_reply':
			return `回复了你的评论：${payload?.reply_content_preview ?? ''}`;
		case 'new_follower':
			return '关注了你';
		case 'mutual_follow':
			return '和你互相关注了';
		case 'group_invite_received':
			return `邀请你加入 ${groupName}`;
		case 'group_application_received':
			return `申请加入「${groupName}」，去群管理处理`;
		case 'group_application_accepted':
			return `你加入「${groupName}」的申请已通过`;
		case 'group_application_rejected':
			return `${payload?.rejected_by?.nickname ?? '管理员'} 拒绝了你的「${groupName}」入群申请`;
		case 'reaction_added':
			return `做出了反应 ${payload?.emoji ?? ''}`;
		case 'group_mentioned':
			return `在「${groupName}」群聊中 @ 了你${payload?.content_preview ? `：${payload.content_preview}` : ''}`;
		case 'report_resolved':
			return `你举报的内容已处理${payload?.note ? `：${payload.note}` : ''}`;
		case 'report_dismissed':
			return `你的举报未通过审核${payload?.note ? `：${payload.note}` : ''}`;
		case 'nearby_new_moment': {
			const dist = typeof payload?.distance === 'number' ? payload.distance : null;
			const distText =
				dist === null ? '' : dist <= 1000 ? `（${dist}m）` : `（${(dist / 1000).toFixed(1)}km）`;
			return `在附近发布了新瞬间${distText}`;
		}
		case 'system_announcement':
			return payload?.title ?? '系统公告';
		case 'mentioned':
			return payload?.target_type === 'comment' ? '在评论中提到了你' : '在动态中提到了你';
		default:
			return payload?.message ?? '';
	}
}
