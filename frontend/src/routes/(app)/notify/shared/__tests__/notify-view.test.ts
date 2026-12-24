// C110：通知文案与发送者映射契约测试（共享模块 notify-view.ts）。
// 依据：spec/api_spec_notify.md 的 NotifyPayload 联合体 + Figma 画布 1299:3575/3577/3578（发送者名 + 动作文案同行、时间第二行）。
import { describe, it, expect } from 'vitest';
import { notifyActorOf, notifyPhraseOf } from '../notify-view';
import type { NotifyPayload } from '@/api/types';

const payload = (over: Partial<NotifyPayload> = {}): NotifyPayload =>
	({ type: 'new_follower', ...over } as NotifyPayload);

describe('notifyPhraseOf', () => {
	// 契约里 mentioned 只有 actor + target_type + comment_preview，**没有 message 字段**：
	// 旧实现落到 else 分支取 payload.message → 该类型通知行文案空白。
	it('mentioned 按 target_type 给文案（旧实现为空串）', () => {
		expect(notifyPhraseOf('mentioned', payload({ type: 'mentioned', target_type: 'comment' }))).toBe(
			'在评论中提到了你'
		);
		expect(notifyPhraseOf('mentioned', payload({ type: 'mentioned', target_type: 'moment' }))).toBe(
			'在动态中提到了你'
		);
	});

	it('关注 / 互关 / 反应 与画布口径一致', () => {
		expect(notifyPhraseOf('new_follower', payload({ type: 'new_follower' }))).toBe('关注了你');
		expect(notifyPhraseOf('mutual_follow', payload({ type: 'mutual_follow' }))).toBe('和你互相关注了');
		expect(notifyPhraseOf('reaction_added', payload({ type: 'reaction_added', emoji: '❤️' }))).toBe(
			'做出了反应 ❤️'
		);
	});

	it('评论类带预览文案', () => {
		expect(
			notifyPhraseOf(
				'moment_commented',
				payload({ type: 'moment_commented', comment_preview: '光影真的好，求机位！' })
			)
		).toBe('光影真的好，求机位！');
		expect(notifyPhraseOf('moment_commented', payload({ type: 'moment_commented' }))).toBe(
			'评论了你的动态'
		);
		expect(
			notifyPhraseOf(
				'comment_reply',
				payload({ type: 'comment_reply', reply_content_preview: '云龙湖北岸那个木栈道。' })
			)
		).toBe('回复了你的评论：云龙湖北岸那个木栈道。');
	});

	it('群相关带群名', () => {
		expect(
			notifyPhraseOf('group_invite_received', payload({ type: 'group_invite_received', group_name: '黄楼夜读角' }))
		).toBe('邀请你加入 黄楼夜读角');
		expect(
			notifyPhraseOf(
				'group_application_received',
				payload({ type: 'group_application_received', group_name: '黄楼夜读角' })
			)
		).toBe('申请加入「黄楼夜读角」，去群管理处理');
		expect(
			notifyPhraseOf(
				'group_application_accepted',
				payload({ type: 'group_application_accepted', group_name: '黄楼夜读角' })
			)
		).toBe('你加入「黄楼夜读角」的申请已通过');
		expect(
			notifyPhraseOf(
				'group_application_rejected',
				payload({ type: 'group_application_rejected', group_name: '黄楼夜读角' })
			)
		).toBe('管理员 拒绝了你的「黄楼夜读角」入群申请');
		expect(
			notifyPhraseOf(
				'group_mentioned',
				payload({ type: 'group_mentioned', group_name: '黄楼夜读角', content_preview: '今晚来吗' })
			)
		).toBe('在「黄楼夜读角」群聊中 @ 了你：今晚来吗');
	});

	it('举报类带处理说明', () => {
		expect(notifyPhraseOf('report_resolved', payload({ type: 'report_resolved' }))).toBe(
			'你举报的内容已处理'
		);
		expect(
			notifyPhraseOf('report_resolved', payload({ type: 'report_resolved', note: '经复核无违规' }))
		).toBe('你举报的内容已处理：经复核无违规');
		expect(notifyPhraseOf('report_dismissed', payload({ type: 'report_dismissed' }))).toBe(
			'你的举报未通过审核'
		);
	});

	it('附近带距离后缀（≤1000m 走米，否则 km）', () => {
		expect(
			notifyPhraseOf('nearby_new_moment', payload({ type: 'nearby_new_moment', distance: 800 }))
		).toBe('在附近发布了新瞬间（800m）');
		expect(
			notifyPhraseOf('nearby_new_moment', payload({ type: 'nearby_new_moment', distance: 1500 }))
		).toBe('在附近发布了新瞬间（1.5km）');
	});

	it('系统公告取 payload.title', () => {
		expect(
			notifyPhraseOf('system_announcement', payload({ type: 'system_announcement', title: '社区公约更新提醒' }))
		).toBe('社区公约更新提醒');
	});
});

describe('notifyActorOf', () => {
	it('发送者取值链：actor → user → applicant → rejected_by', () => {
		const user = { user_id: 'u1', nickname: '林一', avatar_url: 'a1' };
		expect(notifyActorOf(payload({ type: 'new_follower', actor: user })).name).toBe('林一');
		expect(notifyActorOf(payload({ type: 'mentioned', user })).name).toBe('林一');
		expect(notifyActorOf(payload({ type: 'group_application_received', applicant: user })).name).toBe('林一');
		expect(notifyActorOf(payload({ type: 'group_application_rejected', rejected_by: user })).name).toBe('林一');
	});

	it('契约中无 actor 的通知返回空名（不渲染占位名）', () => {
		expect(notifyActorOf(payload({ type: 'report_resolved' })).name).toBe('');
		expect(notifyActorOf(payload({ type: 'group_application_accepted' })).name).toBe('');
		expect(notifyActorOf(payload({ type: 'system_announcement' })).name).toBe('');
	});
});
