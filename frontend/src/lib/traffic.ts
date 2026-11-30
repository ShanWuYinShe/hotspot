// 匿名流量上报：每次路由切换 POST 一次 pathname（spec api_spec_public.md「流量采集」）。
// 失败静默：统计是旁路能力，不影响页面。

import { getApiBaseUrl } from '@/api/core';

const VISITOR_KEY = 'hs_traffic_vid';
const SKIP_PREFIXES = ['/api/', '/public/', '/_app/'];
let lastPath = '';
let lastAt = 0;

function visitorId(): string {
	try {
		const existing = localStorage.getItem(VISITOR_KEY);
		if (existing && existing.length >= 8) return existing;
		const id =
			typeof crypto !== 'undefined' && 'randomUUID' in crypto
				? crypto.randomUUID()
				: `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
		localStorage.setItem(VISITOR_KEY, id);
		return id;
	} catch {
		return '';
	}
}

export function trackPageView(pathname: string): void {
	if (typeof window === 'undefined' || !pathname) return;
	if (SKIP_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return;
	const now = Date.now();
	if (pathname === lastPath && now - lastAt < 1000) return;
	lastPath = pathname;
	lastAt = now;
	const id = visitorId();
	if (!id) return;
	void fetch(`${getApiBaseUrl()}/public/v1/traffic/collect`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ visitor_id: id, path: pathname, referrer: document.referrer }),
		credentials: 'same-origin',
		keepalive: true
	}).catch(() => {});
}
