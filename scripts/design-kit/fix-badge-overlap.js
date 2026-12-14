// ============================================================================
// fix-badge-overlap.js —— 修复「计数徽章压住标签文字」
//
// 缺陷：通知中心筛选栏「全部」标签的计数徽章压住「部」字（移动/平板/桌面三端同款，
//       实测重叠 7.2px）。
//
// 成因：画板由 Web DOM 抓取生成（scripts/design-kit/extract-dom.js:76 只收集元素的
//       直接子文本节点），「标签 + 徽章」的 <button> 被整体记成一个文本节点，
//       矩形宽度含徽章 span（46.4px）；该矩形再按 CENTER 对齐渲染，
//       24px 的字形被推到框中央（27.2~51.2），正好压在徽章（44~67.5）上。
//       实现侧是流式布局（标签 + 4px gap + 徽章），实际渲染不压字。
//
// 修法：把徽章底还原到抓取原位（徽章原位相对真实字形 16~40 定位，本就正确），
//       并把标签的 textAlignHorizontal 由 CENTER 改为 LEFT，使字形回到框左缘，
//       与徽章留出 4px 间隙 —— 与 Web/Android/鸿蒙三端实现一致。
//
// 注意（首版脚本的 bug，勿重犯）：字形右缘的绝对坐标不可重复叠加文本自身的 x 偏移。
//   正确：glyphRightAbs = absX(text) + (text.width + glyphWidth) / 2   （CENTER 对齐）
//   错误：absX(text) + (text.x + (text.width + gw) / 2)  ← 多加了一次 text.x，
//         会让徽章右移量偏大（移动端 +16px、平板端 +24px、桌面端 +284px）。
//
// 幂等：徽章位置与对齐方式按目标值判定，已达目标则跳过（action = already-correct）。
// 用法：
//   node scripts/design-kit/figma-bridge.mjs eval -f scripts/design-kit/fix-badge-overlap.js
//   figma-mcp use <fileKey> scripts/design-kit/fix-badge-overlap.js "修正徽章压字"
// ============================================================================
var TARGETS = [
  { end: '移动端', textId: '1299:3531', badgeId: '1299:3532', numId: '1299:3533', badgeX: 44 },
  { end: '平板端', textId: '1302:9338', badgeId: '1302:9339', numId: '1302:9340', badgeX: 52 },
  { end: '桌面端', textId: '1303:17851', badgeId: '1303:17852', numId: '1303:17853', badgeX: 312 }
];

// 字体安全预加载：改 textAlignHorizontal / fontName 会触发排版重算，
// 未加载字体会抛 "Cannot write to node with unloaded font" 致命异常。
await figma.loadFontAsync({ family: 'Noto Sans SC', style: 'Regular' });
await figma.loadFontAsync({ family: 'Noto Sans SC', style: 'Medium' });
await figma.loadFontAsync({ family: 'Noto Sans SC', style: 'Bold' });

// 文本节点实际字形宽度：CJK 按字号、拉丁按 0.55 字号
function glyphWidth(text, fontSize) {
  var w = 0;
  for (var i = 0; i < text.length; i++) {
    w += text.charCodeAt(i) > 0x2e80 ? fontSize : fontSize * 0.55;
  }
  return w;
}

var results = [];
for (var i = 0; i < TARGETS.length; i++) {
  var tg = TARGETS[i];
  var rec = { end: tg.end, textId: tg.textId, badgeId: tg.badgeId, action: 'skip' };
  var t = await figma.getNodeByIdAsync(tg.textId);
  var b = await figma.getNodeByIdAsync(tg.badgeId);
  var num = await figma.getNodeByIdAsync(tg.numId);
  if (!t || !b || !num) { rec.action = 'missing'; results.push(rec); continue; }

  var chars = String(t.characters || '').trim();
  var fs = typeof t.fontSize === 'number' ? t.fontSize : 12;
  var gw = glyphWidth(chars, fs);

  rec.before = {
    text: chars,
    fontSize: fs,
    align: t.textAlignHorizontal,
    textBoxX: Math.round(t.x * 10) / 10,
    textBoxW: Math.round(t.width * 10) / 10,
    badgeX: Math.round(b.x * 10) / 10,
    badgeW: Math.round(b.width * 10) / 10,
    numX: Math.round(num.x * 10) / 10,
    numW: Math.round(num.width * 10) / 10
  };

  var changed = [];

  // ① 徽章底还原到抓取原位（它相对真实字形定位，本就正确）
  if (Math.abs(b.x - tg.badgeX) > 0.5) {
    b.x = tg.badgeX;
    changed.push('badge');
  }
  // ② 徽章内数字在徽章底内水平居中
  var wantNumX = b.x + (b.width - num.width) / 2;
  if (Math.abs(num.x - wantNumX) > 0.2) {
    num.x = wantNumX;
    changed.push('num');
  }
  // ③ 标签字形回到框左缘（CENTER -> LEFT）
  if (t.textAlignHorizontal !== 'LEFT') {
    var fn = t.fontName;
    if (fn && fn.family !== 'Noto Sans SC') {
      t.fontName = { family: 'Noto Sans SC', style: 'Medium' };
      changed.push('font');
    }
    t.textAlignHorizontal = 'LEFT';
    changed.push('align');
  }

  // 读回核算：LEFT 对齐时字形左缘 = 框左缘
  var gx0 = t.x;
  var gx1 = gx0 + gw;
  rec.after = {
    align: t.textAlignHorizontal,
    textBoxX: Math.round(t.x * 10) / 10,
    badgeX: Math.round(b.x * 10) / 10,
    numX: Math.round(num.x * 10) / 10,
    glyphLeft: Math.round(gx0 * 10) / 10,
    glyphRight: Math.round(gx1 * 10) / 10,
    gap: Math.round((b.x - gx1) * 10) / 10,
    overlap: Math.round((gx1 - b.x) * 10) / 10,
    numCenterOffset: Math.round(((num.x + num.width / 2) - (b.x + b.width / 2)) * 100) / 100
  };
  rec.action = changed.length ? ('changed:' + changed.join(',')) : 'already-correct';
  results.push(rec);
}
return { results: results };
