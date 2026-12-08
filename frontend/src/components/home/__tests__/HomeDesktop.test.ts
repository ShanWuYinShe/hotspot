// HomeDesktop 契约测试：桌面首页信息流的卡片尺寸必须恒定。
//
// 回归防线（2026-12-08）：旧实现在「仅 1 条动态」时另走 max-w-md(448px) 分支，
// 卡片被放大；第二条动态到达后切回自适应网格，轨道宽缩到密排宽度
// （1280 视口 301px / 1440 视口 380px）→ 整卡宽度跳变。
// 现在 1 条与多条都走 AdaptiveCardGrid（layout skill「数据量自适应」：稀疏时
// 整行居中、轨道宽 = 密排轨道宽，不放大）。
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/svelte';
import HomeDesktop from '../desktop/HomeDesktop.svelte';
import type { HomeFeedData } from '../shared/home-feed-data.svelte';

const moment = (id: string) =>
	({
		moment_id: id,
		description: '只有一条动态时的卡片尺寸',
		images: [],
		user: { user_id: 'u1', nickname: '鹿鸣', avatar_url: null },
		created_at: '2026-12-08T01:00:00Z',
		location: { location_name: '云龙湖', latitude: 35.1, longitude: 112.6 }
	}) as never;

function fakeData(items: unknown[]): HomeFeedData {
	return {
		activeTab: 'discover',
		currentItems: items,
		currentLoading: false,
		currentError: '',
		loading: false,
		loadingMore: false,
		hasMore: false,
		loadMore: () => {},
		reload: () => {},
		setTab: () => {},
		activeNeighbors: [],
		railNearbyMoments: [],
		trendingTopics: []
	} as unknown as HomeFeedData;
}

function feedGrid(container: HTMLElement): HTMLElement | null {
	return container.querySelector<HTMLElement>('[style*="grid-template-columns"]');
}

describe('HomeDesktop 信息流网格', () => {
	it('仅 1 条动态时也走自适应网格（孤卡不放大，无 max-w-md 分支）', () => {
		const { container } = render(HomeDesktop, { props: { data: fakeData([moment('m1')]) } });
		const grid = feedGrid(container);
		expect(grid).not.toBeNull();
		// 卡片必须在自适应网格容器内（而不是另起一个 max-w-md 包裹层）
		expect(grid?.querySelector('article')).not.toBeNull();
		// 不得存在「孤卡放大」包裹层
		expect(container.querySelector('.max-w-md')).toBeNull();
	});

	it('多条动态与单条动态走同一网格容器（卡片尺寸恒定，只改排列）', () => {
		const single = render(HomeDesktop, { props: { data: fakeData([moment('m1')]) } });
		const multi = render(HomeDesktop, { props: { data: fakeData([moment('m1'), moment('m2')]) } });
		const singleGrid = feedGrid(single.container);
		const multiGrid = feedGrid(multi.container);
		expect(singleGrid?.className).toBe(multiGrid?.className);
		// 两者都不出现孤卡放大分支
		expect(single.container.querySelector('.max-w-md')).toBeNull();
		expect(multi.container.querySelector('.max-w-md')).toBeNull();
	});
});
