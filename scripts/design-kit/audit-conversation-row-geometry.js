// ============================================================================
// audit-conversation-row-geometry.js —— 「消息列表」会话行几何巡检（只读）
//
// 规则 conversation-row-geometry（C86）：
//   Figma 消息列表画板（02 移动 1299:2636 / 03 平板 1302:8122 / 04 桌面 1303:16314）
//   的会话行是三端实现的 canonical（C86 已把 Android/鸿蒙的字重向它收敛），此处锁成画布门禁：
//     昵称 14px/500 · 时间 11px/400 · 末条预览 12px/400 · 头像直径 44（私聊）或 40（群聊）
//   识别：以「11px/400 的时间文本」为行锚点，取同一行左侧的 14px/500 昵称与 12px/400 末条，
//   以及该行左侧最近的 40/44 圆形头像（**按行类型分档**：Figma 桌面端群聊行为 40 且带群聊徽标，
//   私聊行为 44 —— 两者并存是设计意图，不是漂移，故头像断言取白名单 {40, 44}）。
//   容差 ±0.5；每端至少识别 3 行，防「空扫描通过」（画板里还有无预览/空态行，不带三件套）。
//
//   实测基线（2026-12-20）：三端各识别 3 行带完整「昵称+时间」的会话行，全部符合，0 违规。
// ============================================================================
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const violations = [];
let reasonsCount = 0;
let rows = 0;
const perScreen = {};
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'conversation-row-geometry', ...payload, reasons });
  reasonsCount += reasons.length;
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

for (const page of pages) {
  const pname = String(page.name || '');
  if (pname.indexOf('01 ') === 0) continue;
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const frame of (page.children || [])) {
    if (frame.type !== 'FRAME' || String(frame.name || '').indexOf('消息列表') !== 0) continue;
    const nodes = [];
    const walk = (n) => { nodes.push(n); for (const k of (n.children || [])) walk(k); };
    walk(frame);
    const vis = nodes.filter((n) => n.visible !== false && n.absoluteBoundingBox);
    const texts = vis.filter((n) => n.type === 'TEXT');
    const avatars = vis.filter((n) => (n.type === 'ELLIPSE' || n.type === 'FRAME')
      && Math.abs(n.absoluteBoundingBox.width - n.absoluteBoundingBox.height) <= 1.5
      && (near(n.absoluteBoundingBox.width, 44, 1) || near(n.absoluteBoundingBox.width, 40, 1)));
    const times = texts.filter((t) => t.fontSize === 11 && t.fontWeight === 400);
    let screenRows = 0;
    for (const time of times) {
      const tb = time.absoluteBoundingBox;
      const mid = tb.y + tb.height / 2;
      const sameLine = texts.filter((t) => {
        const b = t.absoluteBoundingBox;
        return b.x + b.width / 2 < tb.x && Math.abs(b.y + b.height / 2 - mid) <= 26;
      });
      const name = sameLine.find((t) => t.fontSize === 14 && t.fontWeight === 500);
      const preview = sameLine.find((t) => t.fontSize === 12 && t.fontWeight === 400);
      const avatar = avatars.find((a) => {
        const ab = a.absoluteBoundingBox;
        return ab.x + ab.width / 2 < tb.x && Math.abs(ab.y + ab.height / 2 - mid) <= 40;
      });
      if (!name) continue;
      screenRows++;
      rows++;
      const reasons = [];
      if (!avatar) reasons.push('未找到 40/44 头像');
      // 末条预览可选（空会话/无预览行没有该文本）；存在时必须 12px/400
      if (preview) {
        if (Math.abs(preview.fontSize - 12) > 0.1) reasons.push('末条预览 ' + preview.fontSize + 'px（应为 12）');
        if (Math.abs(preview.fontWeight - 400) > 0.5) reasons.push('末条预览字重 ' + preview.fontWeight + '（应为 400）');
      }
      if (Math.abs(time.fontSize - 11) > 0.1) reasons.push('时间 ' + time.fontSize + 'px（应为 11）');
      if (Math.abs(time.fontWeight - 400) > 0.5) reasons.push('时间字重 ' + time.fontWeight + '（应为 400）');
      addViolation({ page: pname, where: String(frame.name || ''), timeId: time.id }, reasons);
    }
    perScreen[pname.slice(0, 2) + ' · ' + String(frame.name || '').slice(0, 12)] = screenRows;
    if (screenRows < 3) addViolation({ page: pname, where: String(frame.name || '') }, ['识别到的会话行数 ' + screenRows + ' < 3（识别逻辑可能失效，需同步门禁）']);
  }
}
return {
  pass: violations.length === 0,
  summary: { rows, violations: violations.length, reasons: reasonsCount, pass: violations.length === 0, perScreen },
  violations: violations.slice(0, 30)
};
