// ============================================================================
// chip-over-text 巡检（只读，独立脚本）
//
// 检测：计数/角标胶囊压在正文文字上（badge-overlap-text 只覆盖 ≤6 字的短标签，
//       长正文被长度上限挡掉，故单列一条）。
// 实测：桌面端消息列表 / 群聊会话 / 私聊会话三屏，表情计数胶囊（23.5×20 @x488.5）
//       压住正文「就是这家，抹茶千层很推荐。」（346~502）13.5px。
//
// 口径：
//   胶囊 = RECTANGLE，圆角 ≥6、宽 14~40、高 14~28
//   正文 = 同父级 TEXT，字数 3~24、字号 9~18，且**不落在胶囊底内**（落在内的是胶囊自己的数字）
//   折行保护：估算字形宽 > 文本框宽 + 2 时跳过（折行的文字无法定位墨迹右端，避免误报）
//   同行 = 纵向重叠 ≥ 50%；水平重叠 > 1px 即违规
// 返回值：{ summary, violations }
// ============================================================================
function round1(v) { return Math.round(v * 10) / 10; }

var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var violations = [];
var stats = { pages: 0, screens: 0, chips: 0, texts: 0 };

for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  stats.pages++;
  var tops = page.children.filter(function (c) {
    return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION';
  });
  for (var fi = 0; fi < tops.length; fi++) {
    var fr = tops[fi];
    stats.screens++;
    var hits = [];
    (function walk(node) {
      var kids = node.children;
      if (!kids || !kids.length) return;
      var chips = [];
      for (var i = 0; i < kids.length; i++) {
        var bn = kids[i];
        if (bn.type !== 'RECTANGLE' || bn.visible === false) continue;
        if (typeof bn.cornerRadius !== 'number' || bn.cornerRadius < 6) continue;
        if (bn.width < 14 || bn.width > 40 || bn.height < 14 || bn.height > 28) continue;
        chips.push(bn);
      }
      stats.chips += chips.length;
      for (var bi = 0; bi < chips.length; bi++) {
        var bb = chips[bi];
        for (var tj = 0; tj < kids.length; tj++) {
          var bt = kids[tj];
          if (bt.type !== 'TEXT' || bt.visible === false) continue;
          var chars = String(bt.characters || '').trim();
          if (chars.length < 3 || chars.length > 24) continue;
          var fs = typeof bt.fontSize === 'number' ? bt.fontSize : 0;
          if (fs < 9 || fs > 18) continue;
          stats.texts++;
          // 文本落在胶囊底内 = 胶囊自己的数字，跳过
          if (bb.x - 1 <= bt.x && bt.x + bt.width <= bb.x + bb.width + 1 &&
              bb.y - 1 <= bt.y && bt.y + bt.height <= bb.y + bb.height + 1) continue;
          var gw = 0;
          for (var c = 0; c < chars.length; c++) gw += chars.charCodeAt(c) > 0x2e80 ? fs : fs * 0.55;
          // 折行保护
          if (gw > bt.width + 2) continue;
          var gx0 = bt.x;
          if (bt.textAlignHorizontal === 'CENTER') gx0 = bt.x + (bt.width - gw) / 2;
          else if (bt.textAlignHorizontal === 'RIGHT') gx0 = bt.x + bt.width - gw;
          var gx1 = gx0 + gw;
          var ov = Math.min(bb.y + bb.height, bt.y + bt.height) - Math.max(bb.y, bt.y);
          if (ov < Math.min(bb.height, bt.height) * 0.5) continue;
          var over = Math.min(gx1, bb.x + bb.width) - Math.max(gx0, bb.x);
          if (over <= 1) continue;
          hits.push(chars.slice(0, 10) + '|字形' + round1(gx0) + '~' + round1(gx1) +
            '|胶囊' + bb.id + '@x' + round1(bb.x) + 'w' + round1(bb.width) +
            '|压' + round1(over) + 'px');
        }
      }
      for (var k = 0; k < kids.length; k++) {
        if (kids[k].type === 'FRAME' || kids[k].type === 'GROUP' ||
            kids[k].type === 'COMPONENT' || kids[k].type === 'INSTANCE') walk(kids[k]);
      }
    })(fr);
    if (hits.length) {
      violations.push({
        rule: 'chip-over-text', page: page.name, screen: fr.name, count: hits.length,
        samples: hits.slice(0, 4),
        hint: '计数/角标胶囊压住了正文：胶囊左缘应移到文字实际字形右缘之外（间隙 ≥ 4px），或把胶囊移到正文下方单独一行'
      });
    }
  }
}
return { summary: { pages: stats.pages, screens: stats.screens, chips: stats.chips, texts: stats.texts, violations: violations.length, pass: violations.length === 0 }, violations: violations };
