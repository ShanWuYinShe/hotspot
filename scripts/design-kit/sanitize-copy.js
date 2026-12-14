// ============================================================================
// sanitize-copy.js —— 设计稿文案无菌化（按内容匹配，幂等）
//
// 用途：清除评审稿里不该出现的内容 —— 双重反斜杠转义、QA 走查残留、游客随机码。
// 依据：项目 skill §7「数据无菌化：严禁遗留随机哈希、开发种子脏数据」。
//
// 实测：108 屏 5153 个文本节点中，转义泄漏 151 处 + QA 残留 116 处（共 267 处）。
// 幂等：按当前文案内容匹配替换，重复执行不会二次改动。
//
// 用法：
//   node scripts/design-kit/figma-bridge.mjs eval -f scripts/design-kit/sanitize-copy.js
//   figma-mcp use <fileKey> scripts/design-kit/sanitize-copy.js "文案无菌化"
// ============================================================================
await figma.loadFontAsync({ family: 'Noto Sans SC', style: 'Regular' });
await figma.loadFontAsync({ family: 'Noto Sans SC', style: 'Medium' });
await figma.loadFontAsync({ family: 'Noto Sans SC', style: 'Bold' });

// 双重反斜杠（设计稿里 \_ 直接印在画布上）
var BS2 = String.fromCharCode(92) + String.fromCharCode(92);

var NAMES = ['小满', '阿榆', '南风', '苇岸', '阿禾', '砚秋', '长川', '麦冬', '青柠', '木樨', '薄暮', '舟迟'];

// 定点替换（原文 → 产品化文案）
var RULES = [
  { from: '走查君', to: '林一' },
  { from: 'qa@hotspot.local', to: 'hello@hotspot.io' },
  { from: 'group_qa_switch2', to: 'group_film_walk' },
  { from: '分享测试群', to: '周末扫街组' },
  { from: '巡检测试群', to: '晨跑打卡组' },
  { from: 'R29 拒绝测试群', to: '旧城漫步小组' },
  { from: 'R48 邀请测试群', to: '暗房共学小组' },
  { from: '建群端上验证完成，清理测试群', to: '重复群组，合并处理' },
  { from: '端上验证完成，清理测试群', to: '重复群组，合并处理' }
];

var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var stat = { screens: 0, texts: 0, escape: 0, rule: 0, guest: 0, failed: [] };
var idx = 0;

for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  var tops = page.children.filter(function (c) {
    return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION';
  });
  for (var fi = 0; fi < tops.length; fi++) {
    var fr = tops[fi];
    stat.screens++;
    (function walk(node) {
      var kids = node.children;
      if (!kids) return;
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        if (k.type === 'TEXT') {
          var s = String(k.characters || '');
          if (!s.trim()) continue;
          stat.texts++;
          var next = s;
          // ① 转义：\_ → _
          if (next.indexOf(BS2) >= 0) next = next.split(BS2).join('');
          // ② 定点替换
          for (var r = 0; r < RULES.length; r++) {
            if (next.indexOf(RULES[r].from) >= 0) next = next.split(RULES[r].from).join(RULES[r].to);
          }
          // ③ 游客随机码 → 昵称池
          if (next.indexOf('游客·') >= 0) {
            var nm = NAMES[idx % NAMES.length];
            idx++;
            next = next.split('游客·' + next.split('游客·')[1].split(/[\s·]/)[0]).join(nm);
            if (next.indexOf('游客·') >= 0) next = next.replace(/游客·\S{1,6}/g, nm);
          }
          if (next === s) continue;
          try {
            k.characters = next;
            if (s.indexOf(BS2) >= 0) stat.escape++;
            else if (s.indexOf('游客·') >= 0) stat.guest++;
            else stat.rule++;
          } catch (e) {
            if (stat.failed.length < 6) stat.failed.push(k.id + ':' + String(e && e.message || e).slice(0, 36));
          }
        } else if (k.type === 'FRAME' || k.type === 'GROUP' ||
                   k.type === 'COMPONENT' || k.type === 'INSTANCE') {
          walk(k);
        }
      }
    })(fr);
  }
}
return { stat: stat };
