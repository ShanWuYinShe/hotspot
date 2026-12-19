// Button 契约测试：变体/尺寸类、loading 状态、aria-busy、事件透传。
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import Button from '../button.svelte';

const label = (() => '保存') as never;

describe('Button', () => {
	it('默认渲染 primary md 按钮（42 高 / 14 字号，C68）', () => {
		const { container } = render(Button, { props: { children: label } });
		const btn = container.querySelector('button') as HTMLButtonElement;
		expect(btn).not.toBeNull();
		expect(btn.className).toContain('bg-accent-default');
		expect(btn.className).toContain('text-text-on-accent');
		expect(btn.className).toContain('h-10.5');
		expect(btn.className).toContain('text-md');
		expect(btn.className).not.toContain('h-10 ');
		expect(btn.type).toBe('button');
	});

	it('size 档位对齐端上 SystemButton：sm 32/12 · md 42/14 · lg 48/14', () => {
		const sm = render(Button, { props: { children: label, size: 'sm' } }).container.querySelector('button') as HTMLButtonElement;
		expect(sm.className).toContain('h-8');
		expect(sm.className).toContain('text-sm');
		const md = render(Button, { props: { children: label, size: 'md' } }).container.querySelector('button') as HTMLButtonElement;
		expect(md.className).toContain('h-10.5');
		expect(md.className).toContain('text-md');
		const lg = render(Button, { props: { children: label, size: 'lg' } }).container.querySelector('button') as HTMLButtonElement;
		expect(lg.className).toContain('h-12');
		expect(lg.className).toContain('text-md');
	});

	it('loading 时设置 aria-busy 并禁用交互', () => {
		const { container } = render(Button, { props: { children: label, loading: true } });
		const btn = container.querySelector('button') as HTMLButtonElement;
		expect(btn.getAttribute('aria-busy')).toBe('true');
		expect(btn.className).toContain('pointer-events-none');
	});

	it('danger 变体使用状态色与 on-accent 文字 token（danger 实底统一白字，随明暗翻转）', () => {
		const { container } = render(Button, { props: { children: label, variant: 'danger' } });
		const btn = container.querySelector('button') as HTMLButtonElement;
		expect(btn.className).toContain('bg-status-danger');
		expect(btn.className).toContain('text-text-on-accent');
	});

	it('点击触发事件并透传原生属性', async () => {
		const onClick = vi.fn();
		const { container } = render(Button, {
			props: { children: label, onclick: onClick, 'aria-label': '保存设置' }
		});
		const btn = container.querySelector('button') as HTMLButtonElement;
		expect(btn.getAttribute('aria-label')).toBe('保存设置');
		await fireEvent.click(btn);
		expect(onClick).toHaveBeenCalledTimes(1);
	});
});
