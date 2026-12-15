// ============================================================================
// audit-copy-leak.js —— QA / 测试残留文案门禁（只读）
//
// 覆盖内容层缺陷：设计稿中出现 QA 测试账号、测试群名、夜巡/巡检草稿、重复字符垃圾文案等
// 非产品级残留（公开页与后台列表都在内）。修复方向：按 docs/design-system.md 的品牌口吻
// 替换为 seed 人格/正常中文文案，而不是保留测试数据。
//
// 只读；返回值 { summary, violations, pass }，violations 为空即通过。
// ============================================================================
var LEAK_PATTERNS = [
  /测试账号/,
  /审查群/,
  /复测群/,
  /层级验证群/,
  /切换语义/,
  /大傻的是/,
  /夜巡/,
  /巡夜/,
  /深夜巡检/,
  /我我我/,
  /^1231232$/
];
var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var violations = [];
var st = { pages: 0, screens: 0, texts: 0 };
for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  st.pages++;
  var tops = page.children.filter(function (c) { return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION'; });
  for (var fi = 0; fi < tops.length; fi++) {
    var fr = tops[fi]; st.screens++;
    var screenName = String(fr.name || '');
    (function walk(n) {
      var kids = n.children; if (!kids) return;
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        if (k.type === 'TEXT' && k.visible !== false) {
          var s = String(k.characters || '').trim();
          if (s) {
            st.texts++;
            for (var li = 0; li < LEAK_PATTERNS.length; li++) {
              if (LEAK_PATTERNS[li].test(s)) {
                violations.push({ rule: 'qa-copy-leak', page: page.name, screen: screenName, nodeId: k.id, text: s.slice(0, 28) });
                break;
              }
            }
          }
        }
        if (k.children) walk(k);
      }
    })(fr);
  }
}
return {
  summary: { pages: st.pages, screens: st.screens, texts: st.texts, violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 60)
};
