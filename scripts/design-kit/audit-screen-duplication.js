// ============================================================================
// audit-screen-duplication.js —— 画布「一屏一稿」巡检（只读）
//
// 规则 screen-duplication（C78）：
//   Figma 的变量模式是「集合级全局」的：同一时刻整份文件只渲染一种模式，
//   因此深色渲染应通过切换 HotSpot Tokens 的模式实现（108 屏 × 6 模式），
//   而不是在 02/03/04 页另存「同路由的深色克隆画板」——那是重复稿，
//   会让文件体积翻倍、且与浅色稿产生分叉（改一处漏一处）。
//
//   本门禁断言：
//   - 02/03/04 页内不得存在名字含 dark 的画板（深色对照稿克隆）
//     （01 设计规范页的 mode/*-dark 模式卡是内容，不在本规则范围）；
//   - 同一页内不得出现同一路由（· /path）的第二个画板（同名不同路由不算重复）。
//
//   实测基线（2026-12-19）：删除 9 个深色克隆后 108 屏 0 违规；
//   恢复深色克隆只需跑 scripts/design-kit/restore-dark-reference-frames.js（幂等、可逆）。
// ============================================================================
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const routeOf = (name) => {
  const s = String(name || '');
  const m = s.match(/·\s*(\/[^·]*)/);
  return m ? m[1].trim() : null;
};
const violations = [];
let reasonsCount = 0;
let screens = 0;
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'screen-duplication', ...payload, reasons });
  reasonsCount += reasons.length;
};
for (const page of pages) {
  const pname = String(page.name || '');
  if (pname.indexOf('01 ') === 0) continue;
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  const frames = (page.children || []).filter((n) => n.type === 'FRAME');
  screens += frames.length;
  const routeSeen = new Map();
  for (const f of frames) {
    const name = String(f.name || '');
    const reasons = [];
    if (/dark/i.test(name)) {
      reasons.push('存在深色克隆画板「' + name + '」（应切模式换肤，不另存重复稿）');
    }
    const route = routeOf(name);
    if (route) {
      if (routeSeen.has(route)) {
        reasons.push('路由 ' + route + ' 在本页出现第二个画板（与「' + routeSeen.get(route) + '」重复）');
      } else {
        routeSeen.set(route, name);
      }
    }
    addViolation({ page: pname, where: name, id: f.id }, reasons);
  }
}
return {
  pass: violations.length === 0,
  summary: { screens, violations: violations.length, reasons: reasonsCount, pass: violations.length === 0 },
  violations: violations.slice(0, 30)
};
