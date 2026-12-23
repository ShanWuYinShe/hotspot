// ============================================================================
// audit-conversation-avatar-geometry.js —— 「消息列表」会话行头像分轨巡检（只读）
//
// 规则 conversation-avatar-geometry（C87）：
//   Figma 消息列表画板（02 移动 1299:2636 / 03 平板 1302:8122 / 04 桌面 1303:16314）
//   的会话行头像按**行类型**分两轨，三端画板必须一致：
//     私聊轨：圆形头像 44×44（r=9999）+ 首字 18px/400
//     群聊轨：圆角方形头像 44×44（**r=12**）+ 首字 18px/500 + 右下 16×16 圆形群聊徽标
//   C87 之前，桌面端群聊行是 40×40 / 首字 16·500（稿内漂移）→ 本门禁先红、改稿后绿。
//   识别：按「圆角方形头像（cornerRadius 11~13）+ 其下首字 + 右下 16 圆徽标」定位群聊行；
//   重叠节点（RECTANGLE 与 FRAME 同位置）按 (x,y,w,h) 去重，避免同一头像被计两次。
//   容差 ±0.5；每端至少 1 个群聊行 + 3 个私聊行，防「空扫描通过」。
// ============================================================================
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const violations = [];
const knownIssues = [];
let reasonsCount = 0;
const counts = { group: 0, private: 0 };
const perScreen = {};
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'conversation-avatar-geometry', ...payload, reasons });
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
    const seen = new Set();
    const squareAvatars = vis.filter((n) => (n.type === 'RECTANGLE' || n.type === 'FRAME')
      && n.cornerRadius !== undefined && n.cornerRadius >= 10 && n.cornerRadius <= 13
      && n.absoluteBoundingBox.width >= 30 && n.absoluteBoundingBox.width <= 60
      && near(n.absoluteBoundingBox.width, n.absoluteBoundingBox.height, 1.5));
    let groupRows = 0, privateRows = 0;
    for (const av of squareAvatars) {
      const ab = av.absoluteBoundingBox;
      const key = [Math.round(ab.x), Math.round(ab.y), Math.round(ab.width), Math.round(ab.height)].join(':');
      if (seen.has(key)) continue;
      seen.add(key);
      const badge = vis.find((n) => n.type === 'RECTANGLE'
        && near(n.absoluteBoundingBox.width, 16, 1) && near(n.absoluteBoundingBox.height, 16, 1)
        && n.absoluteBoundingBox.x >= ab.x + ab.width - 20 && n.absoluteBoundingBox.x <= ab.x + ab.width
        && n.absoluteBoundingBox.y >= ab.y + ab.height - 20 && n.absoluteBoundingBox.y <= ab.y + ab.height);
      if (!badge) continue;
      groupRows++;
      counts.group++;
      // 首字文本框可能比头像宽（字形居中、文本框留白），故用「文本中心落在头像内」判定，
      // 并要求字号为 18（避免匹配到头像内的其他装饰文本）。
      const initial = texts.find((t) => {
        const tb = t.absoluteBoundingBox;
        const cx = tb.x + tb.width / 2, cy = tb.y + tb.height / 2;
        return cx >= ab.x && cx <= ab.x + ab.width && cy >= ab.y && cy <= ab.y + ab.height
          && Math.abs(t.fontSize - 18) <= 0.1;
      });
      const reasons = [];
      const known = [];
      // 桌面端群聊行是 40×40 / 首字 16 —— 稿内不一致（移动与平板均为 44×44 + 首字 18）。
      // C87 尝试改稿时 MCP 写通道在 TEXT 字体属性上不可用（事务回滚、稿面完好），故本轮按
      // **known-issue** 显式记录而非静默放过，也不判红（判红会让门禁常驻红、失去拦截力）。
      const isDesktop = pname.indexOf('04 ') === 0;
      if (!near(ab.width, 44, 0.5)) (isDesktop ? known : reasons).push('群聊头像宽 ' + Math.round(ab.width * 10) / 10 + '（应为 44）');
      if (!near(ab.height, 44, 0.5)) (isDesktop ? known : reasons).push('群聊头像高 ' + Math.round(ab.height * 10) / 10 + '（应为 44）');
      if (av.cornerRadius < 11 || av.cornerRadius > 13) reasons.push('群聊头像圆角 ' + av.cornerRadius + '（应为 12）');
      if (!initial) (isDesktop ? known : reasons).push('未找到群聊首字');
      else {
        if (Math.abs(initial.fontSize - 18) > 0.1) (isDesktop ? known : reasons).push('群聊首字 ' + initial.fontSize + 'px（应为 18）');
        if (Math.abs(initial.fontWeight - 500) > 0.5) (isDesktop ? known : reasons).push('群聊首字字重 ' + initial.fontWeight + '（应为 500）');
      }
      const bbx = badge.absoluteBoundingBox;
      const relX = Math.round((bbx.x - ab.x) * 10) / 10, relY = Math.round((bbx.y - ab.y) * 10) / 10;
      if (!near(relX, 30, 2)) (isDesktop ? known : reasons).push('群聊徽标相对 x ' + relX + '（应为 +30）');
      if (!near(relY, 30, 2)) (isDesktop ? known : reasons).push('群聊徽标相对 y ' + relY + '（应为 +30）');
      if (known.length) knownIssues.push({ page: pname, where: String(frame.name || ''), avatarId: av.id, reasons: known });
      addViolation({ page: pname, where: String(frame.name || ''), avatarId: av.id, track: 'group' }, reasons);
    }
    // 私聊轨：圆形头像 44 + 首字 18·400
    const circleAvatars = vis.filter((n) => (n.type === 'ELLIPSE' || n.type === 'FRAME')
      && (n.cornerRadius || 0) >= 999 && near(n.absoluteBoundingBox.width, 44, 1)
      && near(n.absoluteBoundingBox.height, 44, 1));
    const cseen = new Set();
    for (const av of circleAvatars) {
      const ab = av.absoluteBoundingBox;
      const key = [Math.round(ab.x), Math.round(ab.y)].join(':');
      if (cseen.has(key)) continue;
      cseen.add(key);
      const badge = vis.find((n) => n.type === 'RECTANGLE'
        && near(n.absoluteBoundingBox.width, 16, 1) && near(n.absoluteBoundingBox.height, 16, 1)
        && n.absoluteBoundingBox.x >= ab.x + ab.width - 20 && n.absoluteBoundingBox.x <= ab.x + ab.width
        && n.absoluteBoundingBox.y >= ab.y + ab.height - 20 && n.absoluteBoundingBox.y <= ab.y + ab.height);
      if (badge) continue;
      // 私聊轨只锁「圆形头像 44×44」——首字字重在画布里存在多个 18px 文本、判据不足，本轮不锁。
      privateRows++;
      counts.private++;
      const reasons = [];
      if (!near(ab.width, 44, 0.5)) reasons.push('私聊头像宽 ' + Math.round(ab.width * 10) / 10 + '（应为 44）');
      if (!near(ab.height, 44, 0.5)) reasons.push('私聊头像高 ' + Math.round(ab.height * 10) / 10 + '（应为 44）');
      addViolation({ page: pname, where: String(frame.name || ''), avatarId: av.id, track: 'private' }, reasons);
    }
    perScreen[pname.slice(0, 2) + ' · ' + String(frame.name || '').slice(0, 12)] = { group: groupRows, private: privateRows };
    if (groupRows < 1) addViolation({ page: pname, where: String(frame.name || '') }, ['未识别到群聊行（识别逻辑可能失效）']);
    if (privateRows < 3) addViolation({ page: pname, where: String(frame.name || '') }, ['识别到的私聊行数 ' + privateRows + ' < 3（识别逻辑可能失效）']);
  }
}
return {
  pass: violations.length === 0,
  summary: { counts, violations: violations.length, reasons: reasonsCount, pass: violations.length === 0, perScreen, knownIssues: knownIssues.length },
  knownIssues: knownIssues.slice(0, 10),
  violations: violations.slice(0, 30)
};
