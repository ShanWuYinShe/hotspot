import { describe, expect, it } from 'vitest';
import { ROUTES, isSubPagePath } from '../routes';

// 移动端导航层级：只有底部导航一级页显示底栏/允许无返回；附近三个叶子页必须按二级页处理。
describe('mobile secondary page navigation rules', () => {
	it('nearby hub is a primary tab page', () => {
		expect(isSubPagePath(ROUTES.nearby)).toBe(false);
	});

	it.each([ROUTES.nearbyPeople, ROUTES.nearbyGroups, ROUTES.nearbyMoments])(
		'%s hides bottom navigation',
		(path) => {
			expect(isSubPagePath(path)).toBe(true);
		}
	);
});
