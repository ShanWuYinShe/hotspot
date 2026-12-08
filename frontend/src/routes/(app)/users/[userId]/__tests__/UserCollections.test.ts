// UserCollections 契约测试：群头像 / 反应卡图片加载失败时落到降级内容，
// 不露浏览器原生破图图标（2026-12 实测：dev 媒体对象缺失时列表出现破图方块）。
import { describe, it, expect } from 'vitest';
import { render, fireEvent } from '@testing-library/svelte';
import UserCollections from '../shared/UserCollections.svelte';

const props = {
	groups: [
		{
			group: {
				group_id: 'group_1',
				name: '分享测试群',
				avatar_url: 'https://example.com/group.jpg',
				members_count: 1
			}
		}
	],
	reactedMoments: [
		{
			moment_id: 'moment_1',
			description: '云龙湖的落日',
			images: [{ url: 'https://example.com/moment.jpg' }],
			created_at: '2026-12-07T08:59:00Z'
		}
	],
	groupsHidden: false,
	reactedHidden: false,
	loading: false,
	userName: '鹿鸣'
};

describe('UserCollections 图片降级', () => {
	it('群头像加载失败 → 展示群图标（与「无头像」态一致）', async () => {
		const { container } = render(UserCollections, { props: props as never });
		const img = container.querySelector('img') as HTMLImageElement;
		expect(img).toBeTruthy();
		await fireEvent.error(img);
		expect(img.className.split(/\s+/)).toContain('opacity-0');
		expect(img.className.split(/\s+/)).not.toContain('opacity-100');
		expect(container.querySelector('[data-fallback-image] .lucide-users')).not.toBeNull();
	});

	it('反应卡缩略图加载失败 → 展示心形图标（与「无图」态一致）', async () => {
		const { container } = render(UserCollections, { props: props as never });
		const imgs = Array.from(container.querySelectorAll('img'));
		const thumb = imgs[imgs.length - 1] as HTMLImageElement;
		await fireEvent.error(thumb);
		expect(thumb.className.split(/\s+/)).toContain('opacity-0');
		expect(container.querySelector('[data-fallback-image] .lucide-heart')).not.toBeNull();
	});

	it('无图分支仍渲染降级内容（不渲染 img）', () => {
		const noImage = {
			...props,
			groups: [{ group: { group_id: 'g1', name: '无头像群', avatar_url: null, members_count: 1 } }],
			reactedMoments: [{ moment_id: 'm2', description: '文字瞬间', images: [], created_at: '2026-12-07T08:59:00Z' }]
		};
		const { container } = render(UserCollections, { props: noImage as never });
		expect(container.querySelector('img')).toBeNull();
		expect(container.querySelector('.lucide-users')).not.toBeNull();
		expect(container.querySelector('.lucide-heart')).not.toBeNull();
	});
});
