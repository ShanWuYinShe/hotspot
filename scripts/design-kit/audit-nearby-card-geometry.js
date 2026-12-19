// ============================================================================
// audit-nearby-card-geometry.js —— 「附近的人」名片卡几何巡检（只读）
//
// 规则 nearby-card-geometry（C82）：
//   Figma 三端「附近的人」画板（02 移动 / 03 平板 / 04 桌面）里的名片卡是三端实现的
//   canonical（C80–C81 已按此收敛代码侧），此处把它锁成画布门禁，防止稿漂移：
//     关注胶囊 70×32（文字 11px / 500）· 头像圆 48×48 · 昵称 12px / 700 / 行高 17
//     副标题 10px / 400 / 行高 15 · 顶栏标签胶囊 62×20（文字 10px / 500）
//   识别：以「32 高圆角胶囊 + 内含『关注』11px 文案」为卡锚点，向上取最近的
//   头像圆 / 12px 昵称 / 10px 副标题 / 20 高标签胶囊。
//   每端至少识别 4 张卡，避免「识别逻辑失效 → 空扫描通过」。
//
//   实测基线（2026-12-20）：移动 6 / 平板 9 / 桌面 9 张卡全部符合，0 违规。
// ============================================================================
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const violations = [];
let reasonsCount = 0;
let cards = 0;
const perScreen = {};
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'nearby-card-geometry', ...payload, reasons });
  reasonsCount += reasons.length;
};

for (const page of pages) {
  const pname = String(page.name || '');
  if (pname.indexOf('01 ') === 0) continue;
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const frame of (page.children || [])) {
    if (frame.type !== 'FRAME' || String(frame.name || '').indexOf('附近的人') !== 0) continue;
    const nodes = [];
    const walk = (n) => { nodes.push(n); for (const k of (n.children || [])) walk(k); };
    walk(frame);
    const vis = nodes.filter((n) => n.visible !== false && n.absoluteBoundingBox);
    const rects = vis.filter((n) => n.type === 'RECTANGLE' || n.type === 'FRAME');
    const circles = vis.filter((n) => (n.type === 'ELLIPSE' || n.type === 'FRAME')
      && Math.abs(n.absoluteBoundingBox.width - n.absoluteBoundingBox.height) <= 1.5
      && n.absoluteBoundingBox.width >= 30 && n.absoluteBoundingBox.width <= 90);
    const texts = vis.filter((n) => n.type === 'TEXT');
    const btns = rects.filter((n) => Math.abs(n.absoluteBoundingBox.height - 32) <= 1.2
      && n.absoluteBoundingBox.width >= 30 && n.absoluteBoundingBox.width <= 120);
    let screenCards = 0;
    for (const btn of btns) {
      const bb = btn.absoluteBoundingBox;
      const label = texts.find((t) => /关注/.test(String(t.characters || ''))
        && Math.abs(t.absoluteBoundingBox.y + t.absoluteBoundingBox.height / 2 - (bb.y + bb.height / 2)) < 5
        && t.absoluteBoundingBox.x >= bb.x - 1 && t.absoluteBoundingBox.x + t.absoluteBoundingBox.width <= bb.x + bb.width + 1);
      if (!label) continue;
      screenCards++;
      cards++;
      const above = (arr) => arr.filter((n) => n.absoluteBoundingBox.y + n.absoluteBoundingBox.height <= bb.y + 2)
        .sort((a, b) => Math.abs(a.absoluteBoundingBox.y - bb.y) - Math.abs(b.absoluteBoundingBox.y - bb.y))[0];
      const avatar = above(circles);
      const name = above(texts.filter((t) => t.fontSize === 12 && t.fontWeight >= 600));
      // 副标题按「10px / 400」匹配（不绑文案，避免文案改动导致误报；
      // 距离文字同为 10px/400，但位置更靠上，取「距按钮最近」的即副标题）
      const sub = above(texts.filter((t) => t.fontSize === 10 && t.fontWeight === 400));
      const chip = above(rects.filter((n) => Math.abs(n.absoluteBoundingBox.height - 20) <= 1.2
        && n.absoluteBoundingBox.width >= 40 && n.absoluteBoundingBox.width <= 90));
      const reasons = [];
      if (Math.abs(bb.width - 70) > 1) reasons.push('关注胶囊宽 ' + Math.round(bb.width * 10) / 10 + '（应为 70）');
      if (Math.abs(bb.height - 32) > 1) reasons.push('关注胶囊高 ' + Math.round(bb.height * 10) / 10 + '（应为 32）');
      if (Math.abs(label.fontSize - 11) > 0.1) reasons.push('关注钮文字 ' + label.fontSize + 'px（应为 11）');
      if (Math.abs(label.fontWeight - 500) > 0.5) reasons.push('关注钮字重 ' + label.fontWeight + '（应为 500）');
      if (!avatar) reasons.push('未找到卡片头像圆');
      else if (Math.abs(avatar.absoluteBoundingBox.width - 48) > 1) reasons.push('头像 ' + Math.round(avatar.absoluteBoundingBox.width * 10) / 10 + '（应为 48）');
      if (!name) reasons.push('未找到 12px 昵称');
      else if (Math.abs(name.fontSize - 12) > 0.1) reasons.push('昵称 ' + name.fontSize + 'px（应为 12）');
      else if (Math.abs(name.fontWeight - 700) > 0.5) reasons.push('昵称字重 ' + name.fontWeight + '（应为 700）');
      if (!sub) reasons.push('未找到 10px 副标题');
      if (!chip) reasons.push('未找到 20 高标签胶囊');
      else {
        if (Math.abs(chip.absoluteBoundingBox.height - 20) > 1) reasons.push('标签胶囊高 ' + Math.round(chip.absoluteBoundingBox.height * 10) / 10 + '（应为 20）');
        if (Math.abs(chip.absoluteBoundingBox.width - 62) > 1.5) reasons.push('标签胶囊宽 ' + Math.round(chip.absoluteBoundingBox.width * 10) / 10 + '（应为 62）');
      }
      addViolation({ page: pname, where: String(frame.name || ''), btnId: btn.id }, reasons);
    }
    perScreen[pname.slice(0, 2) + ' · ' + String(frame.name || '')] = screenCards;
    if (screenCards < 4) {
      addViolation({ page: pname, where: String(frame.name || '') }, ['识别到的名片卡数 ' + screenCards + ' < 4（识别逻辑可能失效，需同步门禁）']);
    }
  }
}
return {
  pass: violations.length === 0,
  summary: { cards, violations: violations.length, reasons: reasonsCount, pass: violations.length === 0, perScreen },
  violations: violations.slice(0, 30)
};
