// InvitesPendingCard 契约测试：入群邀请卡片（C113 起，接受/拒绝只出现在卡片上）。
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import InvitesPendingCard from '../InvitesPendingCard.svelte';

const invite = {
	invite_id: 'invite_1',
	group: { group_id: 'g1', name: '黄楼夜读角', avatar_url: '', members_count: 12 },
	inviter: { user_id: 'u1', nickname: '青砚', avatar_url: '' },
	message: null,
	status: 'pending',
	created_at: '2026-12-07T07:00:00Z',
	expires_at: null
} as never;

describe('InvitesPendingCard', () => {
	it('渲染群名与「邀请人 邀请你 · 时间」副行', () => {
		render(InvitesPendingCard, {
			props: { invites: [invite], invitePending: new Set<string>(), onAccept: () => {}, onReject: () => {} }
		});
		expect(screen.getByText('黄楼夜读角')).toBeTruthy();
		expect(screen.getByText(/青砚 邀请你 ·/)).toBeTruthy();
	});

	it('接受/拒绝按钮在卡片上并回调 invite_id', async () => {
		const onAccept = vi.fn();
		const onReject = vi.fn();
		render(InvitesPendingCard, {
			props: { invites: [invite], invitePending: new Set<string>(), onAccept, onReject }
		});
		await fireEvent.click(screen.getByText('接受'));
		expect(onAccept).toHaveBeenCalledWith('invite_1');
		await fireEvent.click(screen.getByText('拒绝'));
		expect(onReject).toHaveBeenCalledWith('invite_1');
	});
});
