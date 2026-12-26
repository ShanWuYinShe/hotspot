#!/usr/bin/env node
/**
 * 抓取 HotSpot 前端页面在设计所需的结构数据（DOM 盒模型 + 计算样式 + 内联 SVG + 图片 URL）。
 * 输出：.workwork/design-kit/spec/raw/<device>/<screen>.json（不进 Git）。
 *
 * 用法：
 *   node scripts/design-kit/capture-screens.mjs                 # 抓全部（公开页 -> 管理员登录 -> 应用页）
 *   node scripts/design-kit/capture-screens.mjs --device mobile # 只抓某端
 *   node scripts/design-kit/capture-screens.mjs --only home,settings
 *   node scripts/design-kit/capture-screens.mjs --force        # 覆盖已存在
 * 前置：dev compose 已启动（http://localhost:8888），agent-browser 可用。
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, '.workwork', 'design-kit', 'spec', 'raw');
const SHOTS = join(ROOT, '.workwork', 'design-kit', 'shots');
const EXTRACT = join(ROOT, 'scripts', 'design-kit', 'extract-dom.js');
const BASE = process.env.CAPTURE_BASE || 'http://localhost:8888';
const AB = process.env.AGENT_BROWSER_BIN || process.env.AB || 'agent-browser';
const SESSION = process.env.CAPTURE_SESSION || `hotspot-capture-screens-${process.pid}-${Date.now()}`;

const DEVICES = [
  { id: 'mobile', width: 390, height: 844, scale: 2 },
  { id: 'tablet', width: 834, height: 1112, scale: 2 },
  { id: 'desktop', width: 1440, height: 900, scale: 1 }
];

const PUBLIC_ROUTES = [
  { id: 'login', path: '/login', title: '登录' },
  { id: 'register', path: '/register', title: '注册' },
  { id: 'share-user', path: '/share/3TU34P738C5W', title: '分享落地页（用户）' },
  { id: 'share-moment', path: '/share/U4L98K5YFDNT', title: '分享落地页（瞬间）' }
];

const APP_ROUTES = [
  { id: 'home', path: '/', title: '首页信息流' },
  { id: 'nearby', path: '/nearby', title: '附近枢纽' },
  { id: 'nearby-people', path: '/nearby/people', title: '附近的人' },
  { id: 'nearby-groups', path: '/nearby/groups', title: '附近群组' },
  { id: 'nearby-moments', path: '/nearby/moments', title: '附近瞬间' },
  { id: 'messages', path: '/messages', title: '消息列表' },
  { id: 'messages-peer', path: '/messages/user_seed_sophia', title: '私聊会话' },
  { id: 'messages-group', path: '/messages/group/group_seed_1', title: '群聊会话' },
  { id: 'notify', path: '/notify', title: '通知中心' },
  { id: 'search', path: '/search', title: '搜索' },
  { id: 'me', path: '/me', title: '个人中心' },
  { id: 'me-edit', path: '/me/edit', title: '编辑资料' },
  { id: 'me-relationships', path: '/me/relationships', title: '关系' },
  { id: 'me-moments', path: '/me/moments', title: '我的瞬间' },
  { id: 'me-groups', path: '/me/groups', title: '我的群组' },
  { id: 'me-reports', path: '/me/reports', title: '我的举报' },
  { id: 'me-shares', path: '/me/shares', title: '我的分享' },
  { id: 'settings', path: '/settings', title: '设置' },
  { id: 'map', path: '/map', title: '地图选点' },
  { id: 'group-detail', path: '/groups/group_seed_1', title: '群详情' },
  { id: 'moment-detail', path: '/moments/moment_seed_01', title: '瞬间详情' },
  { id: 'user-profile', path: '/users/user_seed_sophia', title: '他人主页' },
];
// 管理后台需要管理员权限，单独用管理员账号抓；用户侧页面用普通种子账号（qa），
// 否则消息列表/私聊/群聊/群详情等依赖「我参与的会话」的页面会掉进空态，设计稿失真。
const ADMIN_ROUTES = [
  { id: 'admin', path: '/admin', title: '管理后台概览' },
  { id: 'admin-announcements', path: '/admin/announcements', title: '管理后台-公告' },
  { id: 'admin-audit', path: '/admin/audit', title: '管理后台-审计' },
  { id: 'admin-config', path: '/admin/config', title: '管理后台-配置' },
  { id: 'admin-groups', path: '/admin/groups', title: '管理后台-群组' },
  { id: 'admin-rbac', path: '/admin/rbac', title: '管理后台-权限' },
  { id: 'admin-reports', path: '/admin/reports', title: '管理后台-举报' },
  { id: 'admin-stats', path: '/admin/stats', title: '管理后台-统计' },
  { id: 'admin-tags', path: '/admin/tags', title: '管理后台-标签' },
  { id: 'admin-users', path: '/admin/users', title: '管理后台-用户' }
];

const args = process.argv.slice(2);
const flag = (name) => args.includes('--' + name);
const value = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; };
const only = value('only', '').split(',').filter(Boolean);
const deviceFilter = value('device', '').split(',').filter(Boolean);
const force = flag('force');
const noShots = flag('no-shots');

function run(binArgs, input, timeout = 90000) {
  const res = spawnSync(AB, ['--session', SESSION, ...binArgs], { encoding: 'utf8', input, timeout, maxBuffer: 64 * 1024 * 1024 });
  if (res.error) throw res.error;
  return { code: res.status, stdout: res.stdout || '', stderr: res.stderr || '' };
}
const ab = (argv, input) => run(argv, input);
function ok(r) { return r.code === 0; }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function cleanup() {
  try {
    ab(['close']);
  } catch {}
}

function log(...a) { console.log(new Date().toISOString().slice(11, 19), ...a); }

function setViewport(device) {
  const r = ab(['set', 'viewport', String(device.width), String(device.height), String(device.scale)]);
  if (!ok(r)) throw new Error('set viewport failed: ' + r.stderr);
}

function evalScript(script) {
  const r = ab(['eval', '--stdin'], script);
  if (!ok(r)) throw new Error('eval failed: ' + (r.stderr || r.stdout).slice(0, 600));
  let text = r.stdout.trim();
  let v;
  try { v = JSON.parse(text); } catch (e) { throw new Error('eval output not JSON: ' + text.slice(0, 300)); }
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} }
  return v;
}

const READY_SCRIPT = `(() => {
  const main = document.querySelector('#main-content');
  const txt = (main ? main.innerText : document.body.innerText) || '';
  const skeleton = document.querySelectorAll('[aria-busy="true"], .skeleton, [data-skeleton]').length;
  const broken = /加载失败|HTTP 50\d|网络异常/.test(txt);
  const pending = [...document.images].filter((i) => !i.complete || !i.naturalWidth).length;
  return JSON.stringify({ len: txt.trim().length, skeleton, broken, pending, path: location.pathname, title: document.title });
})()`;

async function waitReady(route, timeoutMs = 7000) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < timeoutMs) {
    await sleep(500);
    try { last = evalScript(READY_SCRIPT); } catch (e) { continue; }
    if (last.len > 70 && !last.broken && !last.pending) return last;
  }
  return last || { len: 0, broken: true };
}

function ensureTheme() {
  const script = `(() => { localStorage.setItem('appTheme','vibrant'); localStorage.setItem('colorScheme','light'); document.documentElement.className='vibrant'; return 'ok'; })()`;
  try { evalScript(script); } catch (e) {}
}

const ACCOUNTS = {
  user: {
    loginId: process.env.SEED_QA_LOGIN || 'qa@hotspot.local',
    password: process.env.SEED_QA_PASSWORD || 'Qa12345678'
  },
  admin: {
    loginId: process.env.SEED_ADMIN_LOGIN || 'admin@hotspot.local',
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin12345678'
  }
};

async function login(kind = 'admin') {
  const account = ACCOUNTS[kind];
  log('login as ' + kind + ' (' + account.loginId + ')');
  ab(['cookies', 'clear']);
  ab(['open', BASE + '/login']);
  // 先等登录表单真正渲染出来（切换账号时页面可能还在跑旧的 session 刷新），
  // 否则 fill 会落空、Enter 提交不到表单，表现为「停在 /login、后端无 login 请求」。
  const waitStart = Date.now();
  let formReady = false;
  while (Date.now() - waitStart < 20000) {
    await sleep(400);
    try {
      const j = evalScript(`(() => JSON.stringify({ has: !!document.querySelector('#auth-field-loginId'), path: location.pathname }))()`);
      if (j.has) { formReady = true; break; }
    } catch (e) {}
  }
  if (!formReady) throw new Error('login form not rendered, current url: ' + ab(['get', 'url']).stdout.trim());

  // 表单存在 ≠ 已 hydrate：SSR 先出表单，Svelte 的 submit 处理要等水合完成。
  // 水合前后的点击都会「成功」（返回 Done），但只有水合后才会真正 POST /auth/login。
  for (let attempt = 1; attempt <= 3; attempt++) {
    ab(['fill', '#auth-field-loginId', account.loginId]);
    ab(['fill', '#auth-field-password', account.password]);
    // 直接触发原生 submit：agent-browser 的坐标点击在未激活窗口/浮层下可能被吞，
    // requestSubmit 会走浏览器原生提交路径，等价于用户点「登录」。
    evalScript(`(() => { const form = document.querySelector('form'); if (!form) return JSON.stringify({ ok: false }); if (typeof form.requestSubmit === 'function') form.requestSubmit(); else form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); return JSON.stringify({ ok: true }); })()`);
    const start = Date.now();
    while (Date.now() - start < 8000) {
      await sleep(500);
      try {
        const j = evalScript(`(() => JSON.stringify({ path: location.pathname, txt: document.body.innerText.slice(0, 200) }))()`);
        if (j.path !== '/login' && !j.txt.includes('登录后')) return true;
      } catch (e) {}
    }
    log('login retry ' + attempt + '/' + 3 + ' (' + kind + ')');
    await sleep(1200);
  }
  throw new Error('login did not leave /login, current url: ' + ab(['get', 'url']).stdout.trim());
}

async function captureRoute(device, route) {
  const file = join(OUT, device.id, route.id + '.json');
  if (!force && existsSync(file)) { log('skip', device.id, route.id); return; }
  ab(['open', BASE + route.path]);
  const ready = await waitReady(route);
  if (ready.broken) log('WARN content may be broken:', device.id, route.id);
  try {
    evalScript(`(() => { const m = document.querySelector('#main-content'); if (m) m.scrollTop = 0; window.scrollTo(0, 0); return 'ok'; })()`);
  } catch (e) {}
  await sleep(350);
  const raw = evalScript(readFileSync(EXTRACT, 'utf8'));
  raw.meta = { route: route.path, id: route.id, title: route.title, device: device.id, capturedAt: new Date().toISOString(), pageTitle: ready.title, readyLen: ready.len };
  mkdirSync(join(OUT, device.id), { recursive: true });
  writeFileSync(file, JSON.stringify(raw));
  if (!noShots) {
    mkdirSync(join(SHOTS, device.id), { recursive: true });
    ab(['screenshot', join(SHOTS, device.id, route.id + '.png')]);
  }
  log('captured', device.id, route.id, 'nodes=' + raw.nodes.length);
}

async function main() {
  try {
    const devices = DEVICES.filter((d) => !deviceFilter.length || deviceFilter.includes(d.id));
    const pub = only.length ? PUBLIC_ROUTES.filter((r) => only.includes(r.id)) : PUBLIC_ROUTES;
    const app = only.length ? APP_ROUTES.filter((r) => only.includes(r.id)) : APP_ROUTES;
    const admin = only.length ? ADMIN_ROUTES.filter((r) => only.includes(r.id)) : ADMIN_ROUTES;
    for (const device of devices) {
      setViewport(device);
      if (pub.length) {
        ab(['cookies', 'clear']);
        ab(['open', BASE + '/login']);
        await sleep(1200);
        ensureTheme();
        for (const route of pub) await captureRoute(device, route);
      }
      if (app.length) {
        await login('user');
        ensureTheme();
        for (const route of app) await captureRoute(device, route);
      }
      if (admin.length) {
        await login('admin');
        ensureTheme();
        for (const route of admin) await captureRoute(device, route);
      }
    }
    log('done');
  } finally {
    cleanup();
  }
}

main().catch((e) => { console.error('CAPTURE FAILED:', e.message); process.exit(1); });
