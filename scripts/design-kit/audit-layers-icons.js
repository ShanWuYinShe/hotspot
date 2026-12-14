// ============================================================================
// audit-layers-icons.js —— 图层层级与图标一致性巡检（只读）
//
// D1 z-order-occlusion：顶部浮动操作（页头返回/动作胶囊，y<140）被「更晚绘制」的
//    全出血媒体（宽 ≥ 0.9W、高 ≥ 0.45H、顶边 ≤ 40）遮挡 → 违规
// D2 icon-size-outlier：IMAGE-SVG 图标尺寸在本端出现 ≤2 次 → 警告（近邻双轨）
// D3 generic-name：带子节点或面积较大的图层仍是 Rectangle/Frame/BadgeBg 之类的自动名 → 警告
// ============================================================================
function round1(v) { return Math.round(v * 10) / 10; }
function walkAll(node, out, ox, oy) {
  var kids = node.children;
  if (!kids) return out;
  for (var i = 0; i < kids.length; i++) {
    var k = kids[i];
    var ax = ox + (k.x || 0), ay = oy + (k.y || 0);
    out.push({ n: k, ax: ax, ay: ay, idx: i, depth: 0 });
    if (k.type === 'FRAME' || k.type === 'GROUP' || k.type === 'COMPONENT' || k.type === 'INSTANCE') {
      walkAll(k, out, ax, ay);
    }
  }
  return out;
}

var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var violations = [], warnings = [];
var stats = { pages: 0, screens: 0, icons: 0, genericNames: 0 };
var genericSamples = [];

for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  stats.pages++;
  var tops = page.children.filter(function (c) {
    return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION';
  });
  var pageIconDiam = {};

  for (var fi = 0; fi < tops.length; fi++) {
    var fr = tops[fi];
    stats.screens++;
    var W = fr.width, H = fr.height;
    var kids = fr.children || [];

    // D1：只在画板直接子级判定（浮动操作与全出血媒体通常都在这一层）
    var mediaBottomIdx = -1, mediaId = '';
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      var isMedia = (k.type === 'RECTANGLE' || k.type === 'FRAME') &&
                    k.width >= W * 0.9 && k.height >= H * 0.45 && (k.y || 0) <= 40;
      if (isMedia && i > mediaBottomIdx) { mediaBottomIdx = i; mediaId = k.id + '/' + String(k.name || '').slice(0, 12); }
    }
    if (mediaBottomIdx >= 0) {
      for (var j = 0; j < kids.length; j++) {
        var c = kids[j];
        if (c.type !== 'FRAME' && c.type !== 'RECTANGLE') continue;
        var cy = c.y || 0, cx = c.x || 0;
        if (cy > 140) continue;                       // 只看页头带
        if (c.width >= W * 0.9) continue;             // 全宽背景/大图不算操作控件
        if (c.width < 20 || c.width > 200) continue;
        if (c.height < 20 || c.height > 80) continue;
        if (j < mediaBottomIdx) {
          violations.push({
            rule: 'z-order-occlusion', page: page.name, screen: fr.name,
            control: c.id + '/' + String(c.name || '').slice(0, 14), controlIdx: j,
            media: mediaId, mediaIdx: mediaBottomIdx,
            hint: '顶部浮动操作在图层树中的索引小于全出血媒体，会被媒体盖住；应把操作控件提到媒体之后'
          });
        }
      }
    }

    // D2 / D3
    var all = walkAll(fr, [], 0, 0);
    for (var ai = 0; ai < all.length; ai++) {
      var it = all[ai];
      var n = it.n;
      if (n.type === 'IMAGE-SVG') {
        stats.icons++;
        var d = Math.round(n.width);
        pageIconDiam[d] = (pageIconDiam[d] || 0) + 1;
      }
      var nm = String(n.name || '');
      if (/^(Rectangle|Frame|BadgeBg|Group|Line|Vector|Ellipse)$/.test(nm)) {
        var hasKids = n.children && n.children.length > 0;
        var big = (n.width || 0) * (n.height || 0) > 8000;
        if (hasKids || big) {
          stats.genericNames++;
          if (genericSamples.length < 6) genericSamples.push(n.id + '/' + nm + ' ' + Math.round(n.width) + 'x' + Math.round(n.height));
          if (false) {
            warnings.push({
              rule: 'generic-name', page: page.name, screen: fr.name, nodeId: n.id,
              name: nm, w: Math.round(n.width), h: Math.round(n.height),
              hint: '语义容器/较大图层仍用自动名；建议改成语义名（如 品牌标志 / 搜索胶囊）便于维护'
            });
          }
        }
      }
    }
  }

  // 图标近邻双轨：本端出现 ≤2 次且与常用档相距 ≤2px
  for (var dk in pageIconDiam) {
    var dv = parseInt(dk, 10);
    if (pageIconDiam[dk] > 2) continue;
    var near = false;
    for (var dk2 in pageIconDiam) {
      var dv2 = parseInt(dk2, 10);
      if (dv2 !== dv && pageIconDiam[dk2] > 2 && Math.abs(dv2 - dv) <= 2) near = true;
    }
    if (near) {
      warnings.push({
        rule: 'icon-size-outlier', page: page.name, iconSize: dv, count: pageIconDiam[dk],
        hint: '图标尺寸在本端仅出现 ' + pageIconDiam[dk] + ' 次且与常用档相距 ≤2px，属近邻双轨'
      });
    }
  }
}

if (stats.genericNames > 0) {
  warnings.push({
    rule: 'generic-name', count: stats.genericNames, samples: genericSamples,
    hint: '图层仍用自动名（Rectangle / Frame / BadgeBg 等）：DOM 抓取稿的固有现象，建议对关键语义容器（品牌区、搜索胶囊、卡片容器）补语义名，便于维护与二次编辑'
  });
}

var byRule = { violations: {}, warnings: {} };
for (var vi = 0; vi < violations.length; vi++) byRule.violations[violations[vi].rule] = (byRule.violations[violations[vi].rule] || 0) + 1;
for (var wi = 0; wi < warnings.length; wi++) byRule.warnings[warnings[wi].rule] = (byRule.warnings[warnings[wi].rule] || 0) + 1;

return {
  summary: { pages: stats.pages, screens: stats.screens, icons: stats.icons, genericNames: stats.genericNames,
             violations: violations.length, warnings: warnings.length,
             pass: violations.length === 0, byRule: byRule },
  violations: violations.slice(0, 20),
  warnings: warnings.slice(0, 20)
};
