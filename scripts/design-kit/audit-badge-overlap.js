// ============================================================================
// badge-overlap-text 巡检（只读，独立脚本）
// 用途：检测「计数徽章压住标签文字」——筛选/分类 Tab 行里「标签 + 计数徽章」，
//       生成端按标签文本框宽度定位徽章，而文本框比实际字形宽（CENTER 对齐时字形居中），
//       徽章左缘落进字形区间、压住末字。
// 实测：通知中心「全部」+「6」压住「部」字 7.2px，移动/平板/桌面三端同款。
// 根因：设计稿画板由 Web DOM 抓取生成（scripts/design-kit/extract-dom.js:76 只收集元素的
//       直接子文本节点），所以「标签 + 计数徽章」的 <button> 整体被记成一个文本节点，
//       矩形宽度含徽章 span（46.4px）；该矩形再被 CENTER 对齐渲染，字形（24px）居中于
//       框内，徽章（x=44）便落进字形区间（27.2~51.2）——视觉上徽章压住「部」字。
//       实现侧（Web flex gap-1 / Android Row spacedBy / 鸿蒙 Row 间距）都是流式排列，
//       实际渲染不压字，故这是设计稿与其来源 DOM 之间的口径缺陷。
// 修法（设计稿侧）：把徽章底与标签文本拆成同级节点、徽章左缘移到字形右缘之外（间隙 ≥ 4px）；
//       或在抓取阶段对「文本 + 徽章」的复合元素改用 Range 量字形宽度而非元素盒宽。
// 口径：徽章底 = RECTANGLE 圆角 ≥6、14~40 宽、14~28 高；标签 = 同父级 TEXT、字号 9~16、
//       字形宽按 CJK=字号、拉丁=0.55 字号估算；同行 = 纵向重叠 ≥50%；重叠 >1px 即违规。
// 返回值：{ summary, violations }
// ============================================================================
var LIMIT = 2.0;

function round1(v) { return Math.round(v * 10) / 10; }

var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var violations = [];
var stats = { pages: 0, screens: 0, badges: 0, labels: 0 };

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
      var badges = [];
      for (var i = 0; i < kids.length; i++) {
        var bn = kids[i];
        if (bn.type !== 'RECTANGLE' || bn.visible === false) continue;
        if (typeof bn.cornerRadius !== 'number' || bn.cornerRadius < 6) continue;
        if (bn.width < 14 || bn.width > 40 || bn.height < 14 || bn.height > 28) continue;
        badges.push(bn);
      }
      stats.badges += badges.length;
      for (var bi = 0; bi < badges.length; bi++) {
        var bb = badges[bi];
        for (var tj = 0; tj < kids.length; tj++) {
          var bt = kids[tj];
          if (bt.type !== 'TEXT' || bt.visible === false) continue;
          var chars = String(bt.characters || '').trim();
          if (!chars || chars.length > 6) continue;
          var fs = typeof bt.fontSize === 'number' ? bt.fontSize : 0;
          if (fs < 9 || fs > 16) continue;
          stats.labels++;
          var gw = 0;
          for (var c = 0; c < chars.length; c++) gw += chars.charCodeAt(c) > 0x2e80 ? fs : fs * 0.55;
          var gx0 = bt.x;
          if (bt.textAlignHorizontal === 'CENTER') gx0 = bt.x + (bt.width - gw) / 2;
          else if (bt.textAlignHorizontal === 'RIGHT') gx0 = bt.x + bt.width - gw;
          var gx1 = gx0 + gw;
          var ov = Math.min(bb.y + bb.height, bt.y + bt.height) - Math.max(bb.y, bt.y);
          if (ov < Math.min(bb.height, bt.height) * 0.5) continue;
          if (gx0 - 2 <= (bb.x + bb.width / 2) && (bb.x + bb.width / 2) <= gx1 + 2) continue;
          var over = Math.min(gx1, bb.x + bb.width) - Math.max(gx0, bb.x);
          if (over <= 1) continue;
          hits.push(chars.slice(0, 8) + '|字形' + round1(gx0) + '~' + round1(gx1) +
            '|徽章' + bb.id + '@x' + round1(bb.x) + 'w' + round1(bb.width) +
            '|压' + round1(over) + 'px');
        }
      }
      for (var k = 0; k < kids.length; k++) {
        if (kids[k].type === 'FRAME' || kids[k].type === 'GROUP' || kids[k].type === 'COMPONENT' || kids[k].type === 'INSTANCE') {
          walk(kids[k]);
        }
      }
    })(fr);
    if (hits.length) {
      violations.push({ rule: 'badge-overlap-text', page: page.name, screen: fr.name, count: hits.length, samples: hits.slice(0, 4),
        hint: '计数徽章压住了标签文字：徽章左缘应移到标签实际字形右缘之外（间隙 >= 4px）；文本框宽于字形（CENTER 对齐）时按字形右缘计算' });
    }
  }
}
return { summary: { pages: stats.pages, screens: stats.screens, badges: stats.badges, labels: stats.labels, violations: violations.length, pass: violations.length === 0 }, violations: violations };
