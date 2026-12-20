// ============================================================================
// audit-moment-chip-geometry.js —— 瞬间卡角标胶囊「状态双轨」巡检（只读）
//
// 规则 moment-chip-geometry（C84）：
//   Figma 画布里瞬间卡的日期/分类角标存在**两类**，二者并存是设计意图而非缺陷：
//     压图轨（media badge，覆盖在封面图上）：高 20、无描边、填色为压图遮罩
//       —— 实测 1299:3138（20 高，strokes=[]）
//     描边轨（文字卡内的浅底描边 chip）：高 21、带 1px 描边
//       —— 实测 1299:3142 / 1299:3146（21 高，strokeWeight=1）
//   三端实现按同一双轨收敛：压图 20（Web .media-badge 20px ↔ Android MediaBadge 20dp
//   ↔ 鸿蒙 COMPONENT.MEDIA_BADGE_HEIGHT 20）；描边 21（Web .chip-outline 21px
//   ↔ 鸿蒙 COMPONENT.OUTLINE_CHIP_HEIGHT 21）。
//
//   本门禁把双轨锁成画布契约：压图 20 高且**不得有描边**；描边 21 高且**必须有 1px 描边**。
//   容差 ±0.5（不能用 ±1.2 —— 21 会被判成 20 通过，等于没锁）。
//   识别：以「\d+月\d+日」日期文本为锚点，向上取最近的圆角胶囊宿主（高 19~22、r≥999）。
//   每端至少识别 8 个胶囊，避免「识别逻辑失效 → 空扫描通过」。
//
//   实测基线（2026-12-20）：移动 13 / 平板 14 / 桌面 13 个胶囊全部符合，0 违规。
// ============================================================================
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
const TARGET_SCREENS = ['我的瞬间', '附近瞬间', '他人主页'];
const violations = [];
let reasonsCount = 0;
let chips = 0;
const perScreen = {};
const perTrack = { cover: 0, outline: 0 };
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'moment-chip-geometry', ...payload, reasons });
  reasonsCount += reasons.length;
};

for (const page of pages) {
  const pname = String(page.name || '');
  if (pname.indexOf('01 ') === 0) continue;
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const frame of (page.children || [])) {
    if (frame.type !== 'FRAME') continue;
    const fname = String(frame.name || '');
    if (!TARGET_SCREENS.some((s) => fname.indexOf(s) === 0)) continue;
    const nodes = [];
    const walk = (n) => { nodes.push(n); for (const k of (n.children || [])) walk(k); };
    walk(frame);
    const vis = nodes.filter((n) => n.visible !== false && n.absoluteBoundingBox);
    const texts = vis.filter((n) => n.type === 'TEXT');
    const hosts = vis.filter((n) => (n.type === 'RECTANGLE' || n.type === 'FRAME')
      && n.absoluteBoundingBox.height >= 18 && n.absoluteBoundingBox.height <= 23
      && (n.cornerRadius || 0) >= 999);
    let screenChips = 0;
    for (const t of texts) {
      if (!/\d+月\d+日/.test(String(t.characters || ''))) continue;
      const tb = t.absoluteBoundingBox;
      const host = hosts.find((h) => {
        const hb = h.absoluteBoundingBox;
        return hb.x <= tb.x + 1 && hb.x + hb.width >= tb.x + tb.width - 1
          && hb.y <= tb.y + 2 && hb.y + hb.height >= tb.y + tb.height - 2;
      });
      if (!host) continue;
      screenChips++;
      chips++;
      const hb = host.absoluteBoundingBox;
      const hasStroke = Array.isArray(host.strokes) && host.strokes.length > 0;
      const reasons = [];
      if (!hasStroke) {
        perTrack.cover++;
        if (Math.abs(hb.height - 20) > 0.5) reasons.push('压图角标高 ' + Math.round(hb.height * 100) / 100 + '（应为 20）');
      } else {
        perTrack.outline++;
        if (Math.abs(hb.height - 21) > 0.5) reasons.push('描边 chip 高 ' + Math.round(hb.height * 100) / 100 + '（应为 21）');
        const sw = host.strokeWeight;
        if (typeof sw === 'number' && Math.abs(sw - 1) > 0.1) reasons.push('描边 chip 描边宽 ' + sw + '（应为 1）');
      }
      if (Math.abs(t.fontSize - 10) > 0.1) reasons.push('角标文字 ' + t.fontSize + 'px（应为 10）');
      if (Math.abs(t.fontWeight - 500) > 0.5) reasons.push('角标字重 ' + t.fontWeight + '（应为 500）');
      addViolation({ page: pname, where: String(fname || ''), chipId: host.id, track: hasStroke ? 'outline' : 'cover' }, reasons);
    }
    const key = pname.slice(0, 2) + ' · ' + fname.slice(0, 12);
    perScreen[key] = (perScreen[key] || 0) + screenChips;
  }
}
const endCount = {};
for (const page of pages) {
  const pname = String(page.name || '');
  if (pname.indexOf('01 ') === 0) continue;
  const key = pname.slice(0, 2);
  let n = 0;
  for (const k of Object.keys(perScreen)) if (k.indexOf(key + ' ') === 0) n += perScreen[k];
  endCount[key] = n;
}
for (const key of Object.keys(endCount)) {
  if (endCount[key] < 8) {
    addViolation({ page: key }, ['该端识别到的角标胶囊数 ' + endCount[key] + ' < 8（识别逻辑可能失效，需同步门禁）']);
  }
}
return {
  pass: violations.length === 0,
  summary: { chips, violations: violations.length, reasons: reasonsCount, pass: violations.length === 0, perScreen, perTrack, endCount },
  violations: violations.slice(0, 30)
};
