// JoinButton 契约测试：加入/已加入形态与切换回调。
// 双态样式已类化（inline background 会压制 hover 反馈），断言走类名。
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import JoinButton from '@/components/ui/JoinButton.svelte';

describe('JoinButton', () => {
	it('未加入时渲染「加入」与 Tonal 安静档（surface-accent，对齐 FollowButton 未关注态）', () => {
		const { container } = render(JoinButton, {
			props: { group: { joined: false } as never, onToggle: () => {} }
		});
		expect(screen.getByRole('button', { name: '加入' })).toBeTruthy();
		const cls = (container.querySelector('button') as HTMLElement).className;
		expect(cls).toContain('bg-accent-bg');
		expect(cls).toContain('text-text-accent-on-soft');
		expect(cls).not.toContain('bg-accent-default');
		expect((container.querySelector('button') as HTMLElement).getAttribute('aria-pressed')).toBe('false');
	});

	// 压图形态例外：半透明 Tonal 底压照片对比度不可控，未加入仍走 accent 实底
	//（design-system §17.2「未加入主按钮可用 accent 实底 + text-on-accent」）。
	it('压图（onMedia）未加入仍用 accent 实底 + on-accent 字', () => {
		const { container } = render(JoinButton, {
			props: { group: { joined: false } as never, onMedia: true, onToggle: () => {} }
		});
		const cls = (container.querySelector('button') as HTMLElement).className;
		expect(cls).toContain('bg-accent-default');
		expect(cls).toContain('text-text-on-accent');
	});

	it('已加入时渲染「已加入」与 soft 软填类（R13 次级动作无描边）', () => {
		const { container } = render(JoinButton, {
			props: { group: { joined: true } as never, onToggle: () => {} }
		});
		expect(screen.getByRole('button', { name: /已加入/ })).toBeTruthy();
		const joinedCls = (container.querySelector('button') as HTMLElement).className;
		expect(joinedCls).toContain('bg-surface-subtle/60');
		expect(joinedCls).not.toContain('border-border-strong');
		expect((container.querySelector('button') as HTMLElement).getAttribute('aria-pressed')).toBe('true');
	});

	it('点击触发 onToggle', async () => {
		const onToggle = vi.fn();
		render(JoinButton, {
			props: { group: { joined: false } as never, onToggle }
		});
		await fireEvent.click(screen.getByRole('button'));
		expect(onToggle).toHaveBeenCalledTimes(1);
	});

	// 需审核群申请 pending 时不得冒充「已加入」（对齐群详情页三态语义）。
	it('待审时渲染「审核中 · 点击取消」与 soft 软填类，不显示已加入', () => {
		const { container } = render(JoinButton, {
			props: { group: { joined: false } as never, pendingApproval: true, onToggle: () => {} }
		});
		expect(screen.getByRole('button', { name: /审核中 · 点击取消/ })).toBeTruthy();
		expect(screen.queryByRole('button', { name: /已加入/ })).toBeNull();
		expect((container.querySelector('button') as HTMLElement).className).toContain('bg-surface-subtle/60');
		expect((container.querySelector('button') as HTMLElement).getAttribute('aria-pressed')).toBe('false');
	});

	it('待审时点击仍触发 onToggle（由页面分流为取消申请）', async () => {
		const onToggle = vi.fn();
		render(JoinButton, {
			props: { group: { joined: false } as never, pendingApproval: true, onToggle }
		});
		await fireEvent.click(screen.getByRole('button'));
		expect(onToggle).toHaveBeenCalledTimes(1);
	});
});
