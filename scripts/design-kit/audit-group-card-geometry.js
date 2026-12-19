// ============================================================================
// audit-group-card-geometry.js —— 「附近的群组」名片卡几何巡检（只读）
//
// 规则 group-card-geometry（C83）：
//   Figma 三端「附近的群组」画板（02 移动 1299:2850 / 03 平板 1302:8335 / 04 桌面 1303:16748）
//   里的名片卡是三端实现的 canonical（C83 已按此收敛代码侧），此处把它锁成画布门禁，防止稿漂移：
//     加入胶囊 高 32 / 圆角 FULL / 文字 11px·500
//     分类胶囊 高 20 / 圆角 FULL / 文字 10px·500
//     首字圆 64×64 / 圆角 FULL（首字 30px）
//     群名 14px·500 · 成员/距离 meta 11px·400
//   识别：以「高 32 + 宽 44~52 + 圆角 FULL 的胶囊」为加入钮锚点，向上取最近的
//   分类胶囊 / 首字圆 / 14px 群名 / 11px meta。
//   断言范围：只针对**高度 / 圆角 / 字号字重**。分类胶囊实测 40 宽、加入钮实测 48 宽随文案长度变化，
//   属内容驱动 → 宽度不作断言（登记在基线注释里）。识别锚点会用到宽度带（加入钮 44~52 / 分类胶囊 24~90）
//   过滤同画板里的其它 32 高 / 20 高元素——宽度带只用于**定位**，不构成宽度约束。
//   每端至少识别 4 张卡，避免「识别逻辑失效 → 空扫描通过」。
//
//   实测基线（2026-12-20）：移动 4 / 平板 4 / 桌面 4 张卡全部符合，0 违规。
// ============================================================================
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const violations = [];
let reasonsCount = 0;
let cards = 0;
const perScreen = {};
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'group-card-geometry', ...payload, reasons });
  reasonsCount += reasons.length;
};

for (const page of pages) {
  const pname = String(page.name || '');
  if (pname.indexOf('01 ') === 0) continue;
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const frame of (page.children || [])) {
    if (frame.type !== 'FRAME' || String(frame.name || '').indexOf('附近群组') !== 0) continue;
    const nodes = [];
    const walk = (n) => { nodes.push(n); for (const k of (n.children || [])) walk(k); };
    walk(frame);
    const vis = nodes.filter((n) => n.visible !== false && n.absoluteBoundingBox);
    const rects = vis.filter((n) => n.type === 'RECTANGLE' || n.type === 'FRAME');
    const texts = vis.filter((n) => n.type === 'TEXT');
    const btns = rects.filter((n) => Math.abs(n.absoluteBoundingBox.height - 32) <= 1.2
      && n.absoluteBoundingBox.width >= 44 && n.absoluteBoundingBox.width <= 52
      && (n.cornerRadius || 0) >= 999);
    let screenCards = 0;
    for (const btn of btns) {
      const bb = btn.absoluteBoundingBox;
      const label = texts.find((t) => /加入/.test(String(t.characters || ''))
        && Math.abs(t.absoluteBoundingBox.y + t.absoluteBoundingBox.height / 2 - (bb.y + bb.height / 2)) < 5
        && t.absoluteBoundingBox.x >= bb.x - 1 && t.absoluteBoundingBox.x + t.absoluteBoundingBox.width <= bb.x + bb.width + 1);
      if (!label) continue;
      screenCards++;
      cards++;
      const above = (arr) => arr.filter((n) => n.absoluteBoundingBox.y + n.absoluteBoundingBox.height <= bb.y + 2)
        .sort((a, b) => Math.abs(a.absoluteBoundingBox.y - bb.y) - Math.abs(b.absoluteBoundingBox.y - bb.y))[0];
      const chip = above(rects.filter((n) => Math.abs(n.absoluteBoundingBox.height - 20) <= 1.2
        && (n.cornerRadius || 0) >= 999 && n.absoluteBoundingBox.width >= 24 && n.absoluteBoundingBox.width <= 90));
      const avatar = above(rects.filter((n) => Math.abs(n.absoluteBoundingBox.width - 64) <= 1
        && Math.abs(n.absoluteBoundingBox.height - 64) <= 1 && (n.cornerRadius || 0) >= 999));
      const name = above(texts.filter((t) => t.fontSize === 14 && t.fontWeight === 500));
      // meta（成员「2 人」+ 距离「0m」）：位于群名下方、加入钮上方的同排文本。
      // 以群名底部为上界、按钮顶部为下界做区间定位（meta 与按钮之间是左对齐的，
      // 不能按 x 贴近按钮来取，否则只命中一条）。
      const metaTop = name ? name.absoluteBoundingBox.y + name.absoluteBoundingBox.height - 2 : bb.y - 60;
      const metas = texts.filter((t) => t.fontSize === 11 && t.fontWeight === 400
        && t.absoluteBoundingBox.y >= metaTop
        && t.absoluteBoundingBox.y + t.absoluteBoundingBox.height <= bb.y + 2);
      const reasons = [];
      if (Math.abs(bb.height - 32) > 1) reasons.push('加入胶囊高 ' + Math.round(bb.height * 10) / 10 + '（应为 32）');
      if (Math.abs(label.fontSize - 11) > 0.1) reasons.push('加入钮文字 ' + label.fontSize + 'px（应为 11）');
      if (Math.abs(label.fontWeight - 500) > 0.5) reasons.push('加入钮字重 ' + label.fontWeight + '（应为 500）');
      if (!chip) reasons.push('未找到 20 高分类胶囊');
      else {
        const chipLabel = texts.find((t) => t.absoluteBoundingBox.y >= chip.absoluteBoundingBox.y - 1
          && t.absoluteBoundingBox.y + t.absoluteBoundingBox.height <= chip.absoluteBoundingBox.y + chip.absoluteBoundingBox.height + 1
          && t.absoluteBoundingBox.x >= chip.absoluteBoundingBox.x - 1
          && t.absoluteBoundingBox.x + t.absoluteBoundingBox.width <= chip.absoluteBoundingBox.x + chip.absoluteBoundingBox.width + 1);
        if (!chipLabel) reasons.push('分类胶囊内未找到文字');
        else {
          if (Math.abs(chipLabel.fontSize - 10) > 0.1) reasons.push('分类胶囊文字 ' + chipLabel.fontSize + 'px（应为 10）');
          if (Math.abs(chipLabel.fontWeight - 500) > 0.5) reasons.push('分类胶囊字重 ' + chipLabel.fontWeight + '（应为 500）');
        }
      }
      if (!avatar) reasons.push('未找到 64×64 首字圆');
      if (!name) reasons.push('未找到 14px·500 群名');
      if (metas.length < 2) reasons.push('meta（成员/距离）11px·400 仅找到 ' + metas.length + ' 条（应为 2）');
      addViolation({ page: pname, where: String(frame.name || ''), btnId: btn.id }, reasons);
    }
    perScreen[pname.slice(0, 2) + ' · ' + String(frame.name || '')] = screenCards;
    if (screenCards < 4) {
      addViolation({ page: pname, where: String(frame.name || '') }, ['识别到的群组卡数 ' + screenCards + ' < 4（识别逻辑可能失效，需同步门禁）']);
    }
  }
}
return {
  pass: violations.length === 0,
  summary: { cards, violations: violations.length, reasons: reasonsCount, pass: violations.length === 0, perScreen },
  violations: violations.slice(0, 30)
};
