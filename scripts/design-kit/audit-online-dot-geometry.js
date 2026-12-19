// ============================================================================
// audit-online-dot-geometry.js —— 头像角标在线状态点几何巡检（只读）
//
// 规则 online-dot-geometry（C77）：
//   - 画布头像角标在线点只允许两档：10×10 与 12×12（status-online 实心、无描边）；
//     6×6 为列表内联状态点（在线/分组标签），不属于头像角标，不在本规则范围。
//   - 角标点须与头像圆形重叠（贴角或内缩），且不得压住可见文字墨迹。
//   实测基线（2026-12-19）：移动端头像角标 6 个（消息列表 12×2 + 10×2、搜索 10、他人主页 12），
//   全部落在 {10, 12} 且不压字 → 0 违规；本门禁防回归。
// ============================================================================
const colorVars = await figma.variables.getLocalVariablesAsync('COLOR');
const varNameById = {};
for (const v of colorVars) varNameById[v.id] = v.name;
const boundVar = (paint) => {
  try {
    const id = paint && paint.boundVariables && paint.boundVariables.color && paint.boundVariables.color.id;
    return id ? varNameById[id] || id : null;
  } catch (e) { return null; }
};
const firstSolidVar = (n) => {
  const f = (n.fills || []).filter((p) => p && p.visible !== false && p.type === 'SOLID');
  return f.length ? boundVar(f[0]) : null;
};
const isVisible = (n) => n.visible !== false;
const bb = (n) => n.absoluteBoundingBox;
const overlap = (a, b) => {
  const x = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return x * y;
};
const ALLOWED = [10, 12];
const violations = [];
let reasonsCount = 0;
let dots = 0;
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'online-dot-geometry', ...payload, reasons });
  reasonsCount += reasons.length;
};
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
for (const page of pages) {
  const pname = String(page.name || '');
  if (pname.indexOf('01 ') === 0) continue;
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const top of (page.children || [])) {
    const screen = String(top.name || '');
    const nodes = [];
    const walk = (n) => { nodes.push(n); for (const k of (n.children || [])) walk(k); };
    walk(top);
    const texts = nodes.filter((n) => isVisible(n) && n.type === 'TEXT' && bb(n));
    const avatars = nodes.filter((n) => isVisible(n) && bb(n) && ['ELLIPSE', 'FRAME'].includes(n.type) && bb(n).width >= 18 && bb(n).width <= 90 && Math.abs(bb(n).width - bb(n).height) <= 2);
    for (const n of nodes) {
      if (!isVisible(n) || !bb(n)) continue;
      if (n.type !== 'ELLIPSE' && n.type !== 'RECTANGLE') continue;
      const b = bb(n);
      if (b.width < 8 || b.width > 14) continue;
      if (Math.abs(b.width - b.height) > 1) continue;
      if (firstSolidVar(n) !== 'status-online') continue;
      // 头像角标：与某个头像圆形重叠面积 ≥ 圆点面积的 40%
      const dotArea = b.width * b.height;
      const onAvatar = avatars.filter((a) => overlap(bb(a), b) / dotArea >= 0.4);
      if (!onAvatar.length) continue;
      dots++;
      const reasons = [];
      const size = Math.round(b.width * 10) / 10;
      if (!ALLOWED.some((s) => Math.abs(s - size) <= 0.6)) reasons.push('尺寸 ' + size + '（头像角标在线点只允许 ' + ALLOWED.join(' / ') + '）');
      // 压字判定只算头像之外的文字：头像内的首字母在圆点之下（角标贴角），不算压字
      const pressed = texts.filter((t) => {
        const tb = bb(t);
        const insideAvatar = onAvatar.some((a) => {
          const ab = bb(a);
          return tb.x >= ab.x - 1 && tb.y >= ab.y - 1 && tb.x + tb.width <= ab.x + ab.width + 1 && tb.y + tb.height <= ab.y + ab.height + 1;
        });
        if (insideAvatar) return false;
        const area = Math.max(1, tb.width * tb.height);
        return overlap(tb, b) / area > 0.05;
      });
      if (pressed.length) reasons.push('压住可见文字「' + pressed.slice(0, 2).map((t) => String(t.characters || '').trim()).join('、') + '」');
      addViolation({ page: pname, where: screen, dotId: n.id, size }, reasons);
    }
  }
}
return {
  pass: violations.length === 0,
  summary: { dots, violations: violations.length, reasons: reasonsCount, pass: violations.length === 0 },
  violations: violations.slice(0, 30)
};
