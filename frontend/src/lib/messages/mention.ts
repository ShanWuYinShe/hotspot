export type MentionCandidate = { id: string; name: string };

/** @ 提及候选：排除自己，昵称为空回退 user_id（与 Android/Harmony 口径一致）。 */
export function selectMentionCandidates(
	items: { user: { user_id: string; nickname?: string | null } }[],
	meId: string
): MentionCandidate[] {
	return (items ?? [])
		.filter((m) => m.user.user_id !== meId)
		.map((m) => ({
			id: m.user.user_id,
			name: m.user.nickname || m.user.user_id
		}));
}
