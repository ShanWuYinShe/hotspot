// GroupChatView 视图层契约测试：群信息/历史渲染、输入发送、返回按钮。
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import GroupChatView from '../GroupChatView.svelte';

const mocks = vi.hoisted(() => ({
	authUser: { user_id: 'me', nickname: '我' },
	isOnline: vi.fn(() => false),
	getGroupDetail: vi.fn(),
	getGroupMessages: vi.fn(),
	getGroupMembers: vi.fn(() => Promise.resolve({ code: 0, data: { items: [{ user: { user_id: 'user_2', nickname: '阿禾' } }, { user: { user_id: 'user_3', nickname: '野原' } }], next_cursor: null } })),
	sendGroupMessage: vi.fn(),
	markGroupRead: vi.fn(),
	joinGroup: vi.fn(),
	wsClient: {
		isConnected: false,
		sendGroupTyping: vi.fn(),
		on: () => () => {},
		off: () => {},
		setSubscriptions: () => {},
		onStatusChange: vi.fn(() => () => {})
	}
}));

vi.mock('@/stores/auth.svelte', () => ({
	auth: {
		get user() {
			return mocks.authUser;
		}
	}
}));
vi.mock('@/stores/presence.svelte', () => ({
	presence: { isOnline: mocks.isOnline },
	watchPresence: () => () => {}
}));
vi.mock('@/api', () => ({
	getGroupDetail: mocks.getGroupDetail,
	getGroupMessages: mocks.getGroupMessages,
	getGroupMembers: mocks.getGroupMembers,
	joinGroup: mocks.joinGroup,
	sendGroupMessage: mocks.sendGroupMessage,
	markGroupRead: mocks.markGroupRead
}));
vi.mock('@/lib/ws/client', () => ({
	wsClient: mocks.wsClient,
	WS_GROUP_MESSAGE_EVENT: 'test:group-new',
	WS_GROUP_MESSAGE_UPDATE_EVENT: 'test:group-update'
}));

const DETAIL = {
	code: 0,
	data: {
		group: { group_id: 'group_1', name: '测试群', avatar_url: '', members_count: 5 },
		online_members_count: 2,
		tags: ['摄影'],
		description: '测试群描述',
		location: { location_name: '', distance: 0 },
		my_state: { is_joined: true }
	}
};

const HISTORY = {
	code: 0,
	data: {
		items: [
			{
				message_id: 'gm1',
				type: 'text',
				content: '欢迎入群',
				sender: { user_id: 'user_lumos', nickname: '鹿鸣', avatar_url: '' },
				sent_at: '2026-08-09T09:00:00Z'
			}
		],
		next_cursor: null
	}
};

beforeAll(() => {
	// jsdom 未实现 Element.scrollTo（useChat 滚动到底部使用）
	Object.defineProperty(Element.prototype, 'scrollTo', { value: vi.fn(), configurable: true });
});

function renderGroup(onBack = vi.fn()) {
	return render(GroupChatView, {
		props: { groupId: 'group_1', showBackButton: true, onBack }
	});
}

describe('GroupChatView', () => {
	beforeEach(() => {
		mocks.getGroupDetail.mockReset().mockResolvedValue(DETAIL);
		mocks.getGroupMessages.mockReset().mockResolvedValue(HISTORY);
		mocks.sendGroupMessage.mockReset().mockResolvedValue({ code: 0, data: { message_id: 'gm2' } });
		mocks.markGroupRead.mockReset().mockResolvedValue({ code: 0 });
		mocks.joinGroup.mockReset().mockResolvedValue({ code: 0, data: { status: 'joined', application_id: null } });
	});

	it('渲染群名与历史消息并标记已读', async () => {
		renderGroup();
		await waitFor(() => {
			expect(screen.getAllByText('测试群').length).toBeGreaterThan(0);
			expect(screen.getAllByText('欢迎入群').length).toBeGreaterThan(0);
			expect(mocks.markGroupRead).toHaveBeenCalled();
		});
	});

	it('输入并按回车发送群消息', async () => {
		renderGroup();
		const input = screen.getByLabelText('消息输入框');
		await fireEvent.input(input, { target: { value: '大家好' } });
		await fireEvent.keyDown(input, { key: 'Enter' });
		await waitFor(() => {
			expect(mocks.sendGroupMessage).toHaveBeenCalledWith({
				group_id: 'group_1',
				type: 'text',
				content: '大家好'
			});
			expect(screen.getAllByText('大家好').length).toBeGreaterThan(0);
		});
	});

	// 回归守卫（全站复审 s2-08）：群聊 @ 提及 —— 输入 `@` 触发成员浮层，选中后发送
	// 必须在 group_messages/send 上带 mentions（spec api_spec_chat.md:135）。
	it('输入 @ 选中成员后发送携带 mentions', async () => {
		renderGroup();
		// 等群成员加载完成（提及候选来自 getGroupMembers 的异步返回）
		await waitFor(() => expect(mocks.getGroupMembers).toHaveBeenCalled());
		const input = screen.getByLabelText('消息输入框') as HTMLInputElement;
		// 真实使用里输入前必然聚焦；提及浮层仅在聚焦时展示（jsdom 不会自动聚焦）
		await fireEvent.focus(input);
		// 模拟真实键入：先落值再把光标放到末尾（jsdom 不会随程序化赋值移动光标）
		input.value = '@';
		input.setSelectionRange(1, 1);
		await fireEvent.input(input);
		// 浮层出现并列出成员
		const listbox = await screen.findByRole('listbox', { name: '提及群成员' });
		expect(listbox).toBeTruthy();
		expect(screen.getByText('阿禾')).toBeTruthy();

		// 选中第一个候选 → 输入框插入 `@阿禾 `
		await fireEvent.mouseDown(screen.getByText('阿禾'));
		expect(input.value).toBe('@阿禾 ');

		// 补正文后回车发送
		await fireEvent.input(input, { target: { value: '@阿禾 看这个' } });
		await fireEvent.keyDown(input, { key: 'Enter' });
		await waitFor(() => {
			expect(mocks.sendGroupMessage).toHaveBeenCalledWith(
				expect.objectContaining({ group_id: 'group_1', content: '@阿禾 看这个', mentions: ['user_2'] })
			);
		});
	});

	it('返回按钮触发 onBack', async () => {
		const onBack = vi.fn();
		renderGroup(onBack);
		await fireEvent.click(screen.getByRole('button', { name: '返回' }));
		expect(onBack).toHaveBeenCalledTimes(1);
	});

	it('10100 未登录时显示登录引导而非错误重试', async () => {
		mocks.getGroupMessages.mockResolvedValue({ code: 10100, message: 'Access Token 无效或过期' });
		renderGroup();
		await waitFor(() => {
			expect(screen.getByText('登录 / 注册')).toBeTruthy();
		});
		// 死胡同重试与输入栏一并隐藏（R13 NeedsAuthNotice 主 CTA 文案为「登录 / 注册」）
		expect(screen.queryByText('重试')).toBeNull();
		expect(screen.queryByLabelText('消息输入框')).toBeNull();
	});

	it('10200 not_group_member 时显示加入群组引导而非网络失败', async () => {
		mocks.getGroupMessages.mockResolvedValue({
			code: 10200,
			message: 'forbidden',
			data: { forbidden_reason: 'not_group_member' }
		});
		renderGroup();
		await waitFor(() => {
			expect(screen.getByText('你还不是这个群组的成员')).toBeTruthy();
			expect(screen.getByRole('button', { name: '加入群组' })).toBeTruthy();
		});
		expect(screen.queryByText('消息加载失败，请检查网络后重试')).toBeNull();
		// 未入群时输入栏不渲染（避免对不可发送的群聊展示输入框）
		expect(screen.queryByLabelText('消息输入框')).toBeNull();
	});

	it('direct 群点击加入成功后重拉历史并显示消息', async () => {
		mocks.getGroupMessages
			.mockResolvedValueOnce({
				code: 10200,
				message: 'forbidden',
				data: { forbidden_reason: 'not_group_member' }
			})
			.mockResolvedValue(HISTORY);
		renderGroup();
		await fireEvent.click(await screen.findByRole('button', { name: '加入群组' }));
		await waitFor(() => {
			expect(mocks.joinGroup).toHaveBeenCalledWith('group_1');
			expect(screen.getAllByText('欢迎入群').length).toBeGreaterThan(0);
		});
		expect(screen.queryByText('你还不是这个群组的成员')).toBeNull();
	});

	it('approval 群点击加入后显示待审核态', async () => {
		mocks.getGroupMessages.mockResolvedValue({
			code: 10200,
			message: 'forbidden',
			data: { forbidden_reason: 'not_group_member' }
		});
		mocks.joinGroup.mockResolvedValue({ code: 0, data: { status: 'pending_approval', application_id: 'app_1' } });
		renderGroup();
		await fireEvent.click(await screen.findByRole('button', { name: '加入群组' }));
		await waitFor(() => {
			expect(screen.getByText('已提交加入申请')).toBeTruthy();
			expect(screen.getByRole('button', { name: '重新检查' })).toBeTruthy();
		});
	});
	// R16 内容轴契约：此前群聊头部只有 max-w-3xl（缺 lg:max-w-5xl），宽屏群名/成员数与
	// 消息列错位 128-256px；现在统一由 ChatColumn 提供宽度。
	it('页头/消息列/输入栏共用同一内容轴（3 个 ChatColumn）', () => {
		const { container } = renderGroup();
		expect(container.querySelectorAll('[data-chat-column]').length).toBe(3);
	});

	// 群聊/私聊类型区分：群聊头部头像右下角带类型角标（私聊头部为在线点）。
	it('群聊头部渲染群聊类型角标', async () => {
		const { container } = renderGroup();
		await waitFor(() => {
			expect(screen.getAllByText('测试群').length).toBeGreaterThan(0);
		});
		expect(container.querySelector('[data-group-chat-badge]')).toBeTruthy();
	});
});

	// #263 接线：群聊图片消息点击 → ImageViewer 打开
	it('点击群聊图片消息打开大图查看器', async () => {
		mocks.getGroupMessages.mockResolvedValue({
			code: 0,
			data: {
				items: [
					{
						message_id: 'gm-img',
						type: 'image',
						content: '',
						media: { url: 'https://cdn.example.com/g.jpg' },
						sender: { user_id: 'user_2', nickname: '阿禾', avatar_url: '' },
						sent_at: '2026-08-09T10:00:00Z'
					}
				],
				next_cursor: null
			}
		});
		renderGroup();
		const button = await screen.findByRole('button', { name: '查看大图' });
		await fireEvent.click(button);
		await waitFor(() => {
			expect(document.querySelector('[role="dialog"]')).not.toBeNull();
		});
	});
