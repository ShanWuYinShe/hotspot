// ============================================================================
// audit-hub-row-geometry.js —— 「附近的人」枢纽预览几何巡检（只读）
//
// 规则 hub-row-geometry（C85）：
//   Figma「附近枢纽」画板（02 移动 1299:3348 / 03 平板 1302:9084 / 04 桌面 1303:17522）
//   里的「附近的人」预览有**两种版式**，二者并存是设计意图（按端空间分轨），都要锁住：
//     行式条轨（移动端）：头像 44×44（带 1px 描边）· 昵称 12px/500 · 距离 11px/400 ·
//       关注胶囊 70×32（文字 11px/500 + 箭头）
//     名片卡轨（平板/桌面）：头像 48×48 · 昵称 12px/700 · 副标题 10px/400 ·
//       关注胶囊 70×32（文字 11px/500）
//   识别：以「70×32 圆角胶囊」为锚点，**按同排头像直径分轨**（44 → 行式条 / 48 → 名片卡），
//   不依赖画板分区结构（移动端的「附近的人」区块与上方另一个区块版式不同，按容器找会串轨）；
//   头像只取 RECTANGLE（行式条里 44 的 RECTANGLE 与首字 FRAME 同位置重叠，取 FRAME 会双计）。
//   文案取同一行左侧（x < 胶囊 x）且纵向与胶囊重叠的文本，按档位匹配。
//   容差 ±0.5；每端每轨至少 4 个，防「空扫描通过」。
//
//   实测基线（2026-12-20）：移动行式条 4 行 / 平板名片卡 4 张 / 桌面名片卡 4 张，0 违规。
// ============================================================================
const pages = figma.root.children.filter((p) => p.type === 'PAGE');
// C90：行式条头像 1px 描边必须绑定 accent-border-soft 变量（Figma 1299:3391 / 3403 / 3415 / 3427 = VariableID:5:81）
let accentBorderSoftVarId = '';
try {
  const vars = await figma.variables.getLocalVariablesAsync('COLOR');
  const v = (vars || []).find((x) => x.name === 'accent-border-soft');
  accentBorderSoftVarId = v ? v.id : '';
} catch (_e) {}
const violations = [];
let reasonsCount = 0;
const counts = { row: 0, card: 0 };
const perScreen = {};
const addViolation = (payload, reasons) => {
  if (!reasons.length) return;
  violations.push({ rule: 'hub-row-geometry', ...payload, reasons });
  reasonsCount += reasons.length;
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

for (const page of pages) {
  const pname = String(page.name || '');
  if (pname.indexOf('01 ') === 0) continue;
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const frame of (page.children || [])) {
    if (frame.type !== 'FRAME' || String(frame.name || '').indexOf('附近枢纽') !== 0) continue;
    const nodes = [];
    const walk = (n) => { nodes.push(n); for (const k of (n.children || [])) walk(k); };
    walk(frame);
    const vis = nodes.filter((n) => n.visible !== false && n.absoluteBoundingBox);
    const texts = vis.filter((n) => n.type === 'TEXT');
    const pills = vis.filter((n) => (n.type === 'RECTANGLE' || n.type === 'FRAME')
      && near(n.absoluteBoundingBox.height, 32, 1.2)
      && near(n.absoluteBoundingBox.width, 70, 1.5)
      && (n.cornerRadius || 0) >= 999);
    const avatars = vis.filter((n) => n.type === 'RECTANGLE'
      && (n.cornerRadius || 0) >= 999
      && (near(n.absoluteBoundingBox.width, 44, 1) || near(n.absoluteBoundingBox.width, 48, 1))
      && near(n.absoluteBoundingBox.height, n.absoluteBoundingBox.width, 1));

    let rowN = 0, cardN = 0;
    for (const pill of pills) {
      const pb = pill.absoluteBoundingBox;
      const label = texts.find((t) => /关注/.test(String(t.characters || ''))
        && near(t.absoluteBoundingBox.y + t.absoluteBoundingBox.height / 2, pb.y + pb.height / 2, 5)
        && t.absoluteBoundingBox.x >= pb.x - 1 && t.absoluteBoundingBox.x + t.absoluteBoundingBox.width <= pb.x + pb.width + 1);
      if (!label) continue;
      const mid = pb.y + pb.height / 2;
      // 两种版式的头像位置不同：行式条 = 胶囊**左侧同排**（44）；名片卡 = 胶囊**上方同列**（48）
      const avRow = avatars.find((a) => {
        const ab = a.absoluteBoundingBox;
        return near(ab.width, 44, 1) && ab.x + ab.width / 2 < pb.x && Math.abs(ab.y + ab.height / 2 - mid) <= 40;
      });
      const avCard = avatars.find((a) => {
        const ab = a.absoluteBoundingBox;
        return near(ab.width, 48, 1) && ab.y + ab.height <= pb.y + 2
          && Math.abs(ab.x + ab.width / 2 - (pb.x + pb.width / 2)) <= 60;
      });
      const avatar = avRow || avCard;
      if (!avatar) continue;
      const track = avRow ? 'row' : 'card';
      if (track === 'row') { rowN++; counts.row++; } else { cardN++; counts.card++; }
      const rowTexts = track === 'row'
        ? texts.filter((t) => {
            const tb = t.absoluteBoundingBox;
            return tb.x + tb.width / 2 < pb.x && tb.y <= mid + 16 && tb.y + tb.height >= mid - 34;
          })
        : texts.filter((t) => {
            const tb = t.absoluteBoundingBox;
            const ab = avatar.absoluteBoundingBox;
            return tb.x + tb.width / 2 >= ab.x - 8 && tb.x + tb.width / 2 <= pb.x + pb.width
              && tb.y >= ab.y + ab.height - 4 && tb.y + tb.height <= pb.y + 4;
          });
      const reasons = [];
      if (!near(pb.height, 32, 0.5)) reasons.push('关注胶囊高 ' + Math.round(pb.height * 100) / 100 + '（应为 32）');
      if (Math.abs(label.fontSize - 11) > 0.1) reasons.push('关注文字 ' + label.fontSize + 'px（应为 11）');
      if (Math.abs(label.fontWeight - 500) > 0.5) reasons.push('关注字重 ' + label.fontWeight + '（应为 500）');
      if (track === 'row') {
        // C90：行式条 44 头像 = 1px accent-border-soft 描边（Figma 1299:3391 / 3403 / 3415 / 3427，VariableID:5:81）
        const rowStrokes = (avatar.strokes || []).filter((s) => s.visible !== false);
        if (rowStrokes.length !== 1) reasons.push('行式条头像须有 1px 描边（当前 ' + rowStrokes.length + ' 条）');
        if (Math.abs((avatar.strokeWeight || 0) - 1) > 0.01) reasons.push('行式条头像描边宽须 1（当前 ' + avatar.strokeWeight + '）');
        const avBv = avatar.boundVariables && avatar.boundVariables.strokes && avatar.boundVariables.strokes[0];
        if (!accentBorderSoftVarId) reasons.push('画布未找到 accent-border-soft 颜色变量（无法校验描边绑定）');
        else if (!avBv || avBv.id !== accentBorderSoftVarId) reasons.push('行式条头像描边须绑定 accent-border-soft 变量');
        const name = rowTexts.find((t) => t.fontSize === 12 && t.fontWeight === 500);
        const dist = rowTexts.find((t) => t.fontSize === 11 && t.fontWeight === 400);
        if (!name) reasons.push('未找到 12px·500 昵称');
        if (!dist) reasons.push('未找到 11px·400 距离');
      } else {
        // C90：名片卡 48 头像无描边（Figma 1299:3196 / 1302:9132 / 1303:17615）
        const cardStrokes = (avatar.strokes || []).filter((s) => s.visible !== false);
        if (cardStrokes.length > 0) reasons.push('名片卡 48 头像不得有描边（当前 ' + cardStrokes.length + ' 条）');
        const name = rowTexts.find((t) => t.fontSize === 12 && t.fontWeight === 700);
        const sub = rowTexts.find((t) => t.fontSize === 10 && t.fontWeight === 400);
        if (!name) reasons.push('未找到 12px·700 昵称');
        if (!sub) reasons.push('未找到 10px·400 副标题');
      }
      addViolation({ page: pname, where: String(frame.name || ''), pillId: pill.id, track }, reasons);
    }
    perScreen[pname.slice(0, 2) + ' · ' + String(frame.name || '').slice(0, 12)] = { row: rowN, card: cardN };
    const isMobile = pname.indexOf('02 ') === 0;
    if (isMobile && rowN < 4) addViolation({ page: pname, where: String(frame.name || '') }, ['移动端行式条数 ' + rowN + ' < 4（识别逻辑可能失效）']);
    if (!isMobile && cardN < 4) addViolation({ page: pname, where: String(frame.name || '') }, ['该端名片卡数 ' + cardN + ' < 4（识别逻辑可能失效）']);
  }
}
return {
  pass: violations.length === 0,
  summary: { counts, violations: violations.length, reasons: reasonsCount, pass: violations.length === 0, perScreen },
  violations: violations.slice(0, 30)
};
