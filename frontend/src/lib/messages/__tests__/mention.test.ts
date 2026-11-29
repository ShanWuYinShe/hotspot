import { describe, expect, it } from 'vitest';
import { selectMentionCandidates } from '../mention';

describe('selectMentionCandidates', () => {
	it('排除自己，昵称为空回退 user_id', () => {
		const candidates = selectMentionCandidates(
			[
				{ user: { user_id: 'me', nickname: '鹿鸣' } },
				{ user: { user_id: 'u2', nickname: '阿禾' } },
				{ user: { user_id: 'u3', nickname: '' } }
			],
			'me'
		);
		expect(candidates).toEqual([
			{ id: 'u2', name: '阿禾' },
			{ id: 'u3', name: 'u3' }
		]);
	});
});
