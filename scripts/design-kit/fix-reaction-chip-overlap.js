// 修复：桌面端消息页「表情计数胶囊压住正文」
// 现象：正文右缘 502、胶囊左缘 488.5 → 重叠 13.5px，蓝色胶囊盖住「推荐」。
// 修法：胶囊与计数整体右移到正文右缘 + 4px，计数在胶囊内居中。
var GAP = 4;
var TARGETS = [
  { screen: '消息列表', pill: '1303:16424', num: '1303:16425', text: '1303:16423' },
  { screen: '群聊会话', pill: '1303:15948', num: '1303:15949', text: '1303:15947' },
  { screen: '私聊会话', pill: '1303:16192', num: '1303:16193', text: '1303:16191' }
];
function glyphW(t, fs) {
  var w = 0;
  for (var i = 0; i < t.length; i++) w += t.charCodeAt(i) > 0x2e80 ? fs : fs * 0.55;
  return w;
}
var out = [];
for (var i = 0; i < TARGETS.length; i++) {
  var tg = TARGETS[i];
  var p = await figma.getNodeByIdAsync(tg.pill);
  var n = await figma.getNodeByIdAsync(tg.num);
  var t = await figma.getNodeByIdAsync(tg.text);
  if (!p || !n || !t) { out.push({ screen: tg.screen, action: 'missing' }); continue; }
  var s = String(t.characters || '').trim();
  var fs = typeof t.fontSize === 'number' ? t.fontSize : 12;
  var gw = Math.min(glyphW(s, fs), t.width);      // 折行时以框宽为界
  var gx1 = t.x + (t.textAlignHorizontal === 'CENTER' ? (t.width + gw) / 2 : gw);
  var delta = (gx1 + GAP) - p.x;
  var rec = { screen: tg.screen, text: s.slice(0, 12), before: { pillX: Math.round(p.x * 10) / 10, glyphRight: Math.round(gx1 * 10) / 10, overlap: Math.round((gx1 - p.x) * 10) / 10 } };
  if (Math.abs(delta) < 0.5) { rec.action = 'already-ok'; out.push(rec); continue; }
  p.x = p.x + delta;
  n.x = p.x + (p.width - n.width) / 2;
  rec.action = 'moved';
  rec.delta = Math.round(delta * 10) / 10;
  rec.after = { pillX: Math.round(p.x * 10) / 10, gap: Math.round((p.x - gx1) * 10) / 10 };
  out.push(rec);
}
return { results: out };
