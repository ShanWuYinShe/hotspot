// ============================================================================
// normalize-type-scale.js —— 字号吸附到设计刻度（幂等，带溢出保护）
//
// 背景：审计发现 299 个文本节点的字号不在刻度上，而是 4 组缩放残留：
//   1.007×（15.1）、1.01×（10.1 / 20.2）、1.028×（18.5 / 37）、1.05×（16.8 / 8.4 / 33.6）
//   —— 部分画板按缩放后的尺寸生成，未回正。
//
// 做法：字号落在「刻度值 ±5%」内时吸附到该刻度；吸附后若字形宽超出文本框则跳过。
//   刻度 = [8,10,11,12,14,15,16,18,20,24,30,32,36]（设计稿实际在用的整数档）
//
// 坑：直接写 fontSize 会抛 "Cannot write to node with unloaded font"，
//     必须逐节点 loadFontAsync(node.fontName)（画板里 Noto Sans SC 与 Inter 混排）。
//
// 用法：
//   node scripts/design-kit/figma-bridge.mjs eval -f scripts/design-kit/normalize-type-scale.js
//   figma-mcp use <fileKey> scripts/design-kit/normalize-type-scale.js "字号吸附刻度"
// ============================================================================
var TOL = 0.05;
var SCALE = [8, 10, 11, 12, 14, 15, 16, 18, 20, 24, 30, 32, 36];

function glyphW(t, fs) {
  var w = 0;
  for (var i = 0; i < t.length; i++) w += t.charCodeAt(i) > 0x2e80 ? fs : fs * 0.55;
  return w;
}
function snap(fs) {
  var best = null, bestD = 1e9;
  for (var i = 0; i < SCALE.length; i++) {
    var d = Math.abs(fs - SCALE[i]);
    if (d <= SCALE[i] * TOL && d < bestD) { bestD = d; best = SCALE[i]; }
  }
  return best;
}
function isOnScale(fs) {
  for (var i = 0; i < SCALE.length; i++) if (Math.abs(fs - SCALE[i]) < 0.01) return true;
  return false;
}

var pages = figma.root.children.filter(function (p) {
  return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0;
});
var stat = { screens: 0, texts: 0, offScale: 0, applied: 0, skippedOverflow: 0, fontErr: 0 };
var perTarget = {}, errs = [];

for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  var tops = page.children.filter(function (c) {
    return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION';
  });
  for (var fi = 0; fi < tops.length; fi++) {
    stat.screens++;
    var list = [];
    (function walk(node) {
      var kids = node.children;
      if (!kids) return;
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        if (k.type === 'TEXT') {
          var s = String(k.characters || '');
          if (!s.trim()) continue;
          stat.texts++;
          var fs = typeof k.fontSize === 'number' ? k.fontSize : null;
          if (fs === null || isOnScale(fs)) continue;
          stat.offScale++;
          list.push(k);
        } else if (k.type === 'FRAME' || k.type === 'GROUP' ||
                   k.type === 'COMPONENT' || k.type === 'INSTANCE') {
          walk(k);
        }
      }
    })(tops[fi]);

    for (var li = 0; li < list.length; li++) {
      var n = list[li];
      var fs0 = n.fontSize;
      var target = snap(fs0);
      if (target === null) continue;
      if (glyphW(String(n.characters || '').trim(), target) > n.width + 2) {
        stat.skippedOverflow++;
        continue;
      }
      // 逐节点加载自身字体后再写 fontSize
      try {
        var fn = n.fontName;
        if (fn && fn !== figma.mixed) {
          await figma.loadFontAsync(fn);
        } else if (fn === figma.mixed) {
          await figma.loadFontAsync({ family: 'Noto Sans SC', style: 'Regular' });
          await figma.loadFontAsync({ family: 'Noto Sans SC', style: 'Medium' });
          await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
        }
      } catch (e1) {
        stat.fontErr++;
        if (errs.length < 5) errs.push(n.id + ' load:' + String(e1 && e1.message || e1).slice(0, 30));
        continue;
      }
      try {
        n.fontSize = target;
        stat.applied++;
        var key = fs0 + '→' + target;
        perTarget[key] = (perTarget[key] || 0) + 1;
      } catch (e2) {
        stat.fontErr++;
        if (errs.length < 5) errs.push(n.id + ' set:' + String(e2 && e2.message || e2).slice(0, 30));
      }
    }
  }
}
return { stat: stat, perTarget: perTarget, errs: errs };
