// ============================================================================
// audit-design-consistency.js —— 设计一致性门禁（只读）
//
// 覆盖四类「不成体系」的问题（形状类缺陷由 audit-figma-design / audit-*-over-text 管）：
//   C1 字号刻度 font-off-scale      字号不在设计刻度上 → 违规
//   C2 头像离群 avatar-diameter-outlier  圆形头像直径在本端出现 ≤2 次 → 警告
//   C3 圆角离群 radius-off-scale    矩形圆角不在圆角刻度上（圆形按半径≈半宽排除）→ 警告
//   C4 页头标题 title-size-mixed    同端内页头标题字号与本端众数不一致 → 警告
//   C5 最小字号 font-too-small       文本字号 < 10px（= 全站最小字号 --text-xxs）→ 违规
//   C6 头像首字 avatar-initial-too-small  圆形头像内首字 < 14px（三端可读下限）→ 违规
//   C7 头像首字混档 avatar-initial-size-mixed  同一可见外径头像出现多种首字字号 → 警告
//   C8 头像内底错径 avatar-inner-base-mismatch  头像实心内底直径 ≠ 内容框直径 → 违规
//   C9 头像首字比例 avatar-initial-off-ratio  首字 ≠ max(14, floor(0.42 x 可见外径)) → 违规
//   C10/C11 UI 描边刻度 stroke-{width,opacity}-off-scale  描边宽/透明度不在刻度 → 违规
//   C12/C13 投影刻度 shadow-{geometry,alpha}-off-scale  投影几何/透明度不在刻度 → 违规
//   C14 行高档位 line-height-off-scale  行高不在「上下文+字号」已知档 → 违规
//   C15 字重档位 font-weight-off-scale  字重不在实现侧刻度 → 违规
//   C16 字距档位 letter-spacing-off-scale  字距 em 不在刻度 → 违规
//   C17 描边方盒内容贴边 box-content-touching-border  四边描边方盒（r<=4）内文字距盒边 ≤2px → 违规
//   C18 图标尺寸刻度 icon-size-off-scale  纯矢量图标框边长不在三端图标刻度 → 违规
//   C19 图标框带实底 icon-frame-solid-fill  纯矢量图标框带 SOLID 底填充（SVG 导入残留白底/水印白块）→ 违规
//   C20 容器底盖内容 bg-covers-earlier-text  后序圆角实底矩形压住其内前序文字（z 序错位）→ 违规
//   C21 透明度刻度 opacity-off-scale  节点 opacity 不在实现侧透明度档（含动画中间帧残影）→ 违规
//   C22 页头标题被形状遮挡 header-title-occluded  顶部字号>=18 标题被后序圆角实底形状覆盖 >20% → 违规
//   C23 同坐标重复头像帧 duplicate-avatar-frame  同父下同坐标出现 ≥2 个含 IMAGE 的头像 FRAME → 违规
//   C24 实底文字对比度 text-contrast-low  不透明文字压不透明 SOLID 实底 < AA（大号 3 其余 4.5）→ 违规
//   C25 中文字族缺失 cjk-font-missing  含 CJK 字符的文本字族非 Noto Sans SC → 违规
//
// 头像直径口径：一律用**可见外径**（36 外圈 + 34 内底 + 34 内容框= box-sizing 内区，非独立档位；
//   内容框外若有同心 +2 描边环，可见外径 = 内容框 + 2）。阈值取自 audit/design-system 实测口径。
// ============================================================================
var FONT_SCALE = [10, 11, 12, 14, 15, 16, 18, 20, 24, 30, 32, 36];
// C24 WCAG AA：普通 4.5；大号（>=24px 或 >=18px 粗体）3
var CONTRAST_NORMAL = 4.5;
var CONTRAST_LARGE = 3.0;
var RADIUS_SCALE = [0, 2, 4, 6, 8, 10, 12, 16, 20, 24, 28];
// 头像直径统计带：20~96（16~18 为状态点/图标，不算头像；此前 28~64 会漏掉 xs/sm 档）
var AVATAR_MIN = 20, AVATAR_MAX = 96;
// 全站最小字号 10px（= 前端 --text-xxs / 鸿蒙 FONT.SIZE.XS2）
var MIN_FONT_PX = 10;
// 头像首字可读下限 14px（= 鸿蒙 FONT.SIZE.MD / Android titleMedium；见 check-cross-platform-avatar.mjs）
var AVATAR_INITIAL_MIN_PX = 14;
// 头像首字比例：首字 = max(下限 14, 直径 x 0.42)（与三端实现同口径）
var AVATAR_INITIAL_RATIO = 0.42;
// 头像外圈探测容差：同心 +2 视为「描边环」，可见外径 = 内容框 + 2
var AVATAR_RING_DELTA = 2;
var AVATAR_CENTER_TOL = 1.5;
// UI 描边宽度刻度（对齐前端 --cst-border-width-{hairline,regular,strong,heavy} = 1/1.5/2/3px）
// 只管 UI 描边框（RECTANGLE/FRAME/ELLIPSE）；VECTOR 是图标矢量描边，随图标缩放，不属此刻度
var STROKE_WIDTH_SCALE = [1, 1.5, 2, 3];
// 1px UI 描边的**已知**透明度档位（实现侧 4 个描边色 token + 设计稿既有的轻量描边表达）。
// 设计稿用「accent 蓝 × 低透明度」表达极轻边界/徽标底，与实现侧用色 token 表达层级是两种写法；
// 本轮不动画布收敛（已记为已知例外），门禁只拦**新增**的刻度外透明度。
var STROKE_OPACITY_KNOWN = [0.05, 0.06, 0.07, 0.08, 0.14, 0.16, 0.18, 0.22, 0.24, 0.25, 0.28, 0.32, 1];

// 投影（elevation）刻度：对齐前端 --shadow-raised-{sm,md,lg} 与 --shadow-glow-sm
//   raised-sm = 0 1px 3px、raised-md = 0 2px 8px、raised-lg = 0 6px 16px、glow-sm = 0 1px 2px
// key = 'blur|offsetX,offsetY'（Figma radius=CSS blur，offset=CSS 偏移）
var SHADOW_SCALE = {
  '3|0,1': 'raised-sm',
  '8|0,2': 'raised-md',
  '16|0,6': 'raised-lg',
  '2|0,1': 'glow-sm'
};
// 投影透明度已知档位（CSS rgba 里的 alpha）：对齐 --cst-elevation-shadow-dark(0.08) / glow 体系(0.05~0.32)
var SHADOW_ALPHA_KNOWN = [0.03, 0.05, 0.08, 0.12, 0.14, 0.15, 0.18, 0.22, 0.26, 0.28, 0.32, 1];
// 行高（leading）已知档位：按字号给出该字号在设计稿中实际使用的行高集合。
// 判据来源：前端 Tailwind v4 默认行高（鸿蒙 DesignConstants.textLineHeight 注释已逐档列出实测值：
//   10x1.5=15 / 11x1.3333=14.67 / 12x1.4286=17.14 / 14x1.5=21 / 16x1.5556=24.89 / 20x1.4=28 / 24x1.3333=32 / 30x1.2=36），
// 加上单行文本的 leading-none(=字号) 与头像框内单字按框尺寸等比缩放的取值。
// 门禁只拦**新增**的刻度外行高；既有取值冻结为已知档位。
var LINE_HEIGHT_KNOWN = {
  10: [10, 13.3, 13.8, 14.3, 15, 15.1, 16, 17],
  11: [11, 12.7, 14.7, 15.1, 17.9, 18.7, 20],
  12: [16.5, 17.1, 18, 19.5, 24],
  14: [17.5, 20, 21, 24.5],
  15: [22.7],
  16: [25.2, 26],
  18: [22.5, 24.8, 27.7, 28],
  20: [20, 24, 28, 30.2],
  24: [24, 32],
  30: [36],
  32: [50.4],
  36: [45]
};
// 头像框内单字的行高：按「框尺寸 + 字号」建立期望表。
// 头像里的单字是**视觉占位**（一个字的姓名首字），行高随框尺寸等比缩放（如 20px 框 14px 字 → lh 12.6；
// 24px 框 → 15.1；48px 框 20px 字 → 30.2），与普通文本的默认行高体系无关，故单独判定。
var AVATAR_LINE_HEIGHT_KNOWN = {
  '20|14': [12.6],
  '24|14': [15.1],
  '34|15': [22.7],
  '36|15': [22.7, 25.2],
  '44|18': [25.2, 27.7],
  '48|20': [30.2],
  '72|30': [45.4],
  '88|36': [55.4]
};
// 字重刻度：Figma fontStyle → 数值字重。
// 判据来源（三端共同存在的档位）：
//   鸿蒙 DesignConstants.FONT.WEIGHT：REGULAR 400 / MEDIUM 500 / SEMIBOLD 600 / BOLD 700；
//   前端 --cst-font-weight-{normal 400, medium 500}。
// **只登记实现侧确实存在的档位** —— Light/Thin/Black 等在两端都不存在，
// 登记进白名单会让规则对这类新问题漏判（初版就踩了这个坑：误把 Light 当合规档）。
var FONT_WEIGHT_SCALE = {
  'Regular': 400,
  'Medium': 500,
  'Semi Bold': 600, 'Demi Bold': 600,
  'Bold': 700
};
// 字距刻度（em）：前端自定义 5 档 + Tailwind v4 默认档（项目未覆写 tracking-* 默认值）。
//   自定义：eyebrow 0.14 / label 0.12 / field 0.08 / title -0.01 / display -0.02
//   Tailwind 默认：tight -0.025 / wide 0.025 / wider 0.05
// 画布用 PIXELS 记录字距，判定时按「像素值 ÷ 字号」换算 em 后比对。
var TRACKING_SCALE_EM = [
  -0.025, -0.02, -0.01, 0, 0.025, 0.05, 0.08, 0.12, 0.14
];
// 图标尺寸刻度：对齐三端图标档（鸿蒙 ICON_SIZE_2XS 14 / XS 16 / MEDIA_ACTION 18 / SM 20 / SM_PLUS 22 /
// MD 24 / LG 32 / EMPTY 48；安卓 icon2xs 14 / iconXs 16 / iconSm 20 / iconMd 24 / iconLg 32 / iconEmpty 48）。
// 已知档位/例外（冻结现状，**不宣称全部合规**）：
//   · 12 微档：设计稿既有 126 处（角标/选中勾/内联 chevron 等，来自 Web size-3）。
//     文档 §12.2 的严格口径是「只有压图/状态角标与分段选中勾允许 12」——这批既有 12 未逐一按语境收窄，
//     本轮只登记为已知档位；后续如需收紧，另立「12 仅限角标/勾」的上下文规则；
//   · 25 Dock 图标：Web NavTab 的显式口径（iconSize=25，「移动/平板统一基准 25px」）；
//   · 28 状态图标（STATUS_ICON_SIZE）、38 品牌图标（BRAND_ICON_SIZE）；
//   · 40 水印/装饰大图标（Web `size-10`：MediaCard / MomentPostBody 无图 Photo 水印，配 opacity-watermark 0.08）。
// 只判「纯矢量图标框」：正方形、无填充/描边、圆角<=4，且子树仅 VECTOR/LINE/BOOLEAN 与嵌套 FRAME/GROUP ——
// 按钮/头像/徽标容器、图文合成框与非方形图标（如地图图钉 36×48）不在此列。
var ICON_SIZE_SCALE = [12, 14, 16, 18, 20, 22, 24, 25, 28, 32, 38, 40, 48];
// 节点透明度刻度：实现侧透明度档（前端 --cst-opacity-* → themes palette-opacity-*：
// none 0 / faint .30 / subtle .40 / muted .50 / dim .60 / soft .70 / emphasis .80 / tap .84 /
// hover .90 / full 1 / active .13 / glow .95，另加 --cst-opacity-watermark .08）。
// 允许容差 ±0.006（Figma 存 0.079999998 这类浮点）；刻度外值多为动画中间帧被抓到的残影（如 .radar-ping 尾帧 0.01）。
var OPACITY_SCALE = [0, 0.08, 0.13, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.84, 0.9, 0.95, 1];
// 场景专属投影（实现侧有对应 token，只是**不属于 raised/glow 通用刻度**）——登记为已知例外，不算缺陷：
//   4|0,1 a0.26 + 1|0,0.5 a0.14  22x22 圆形光晕（配置/设置页状态点）
//   2|0,1 a0.12 / a0.08           50x28 徽标胶囊轻投影（配置/设置页）
//   14|0,4 a0.14                  地图选点 44x44 图钉卡
//   40|0,-8 a0.18 + 0|0,-2 a0.18  地图选点侧向浮层（对齐 --cst-elevation-side-sheet）
//   20|0,6 a0.22                  编辑资料 80x80 大圆角卡
//   3|0,-1 a0.03                  编辑资料 390x67 横向条
// 门禁只拦**新增**的刻度外几何，既有不改（与描边维度的处理原则一致）。
var SHADOW_GEOMETRY_KNOWN = [
  '4|0,1', '1|0,0.5', '2|0,1', '14|0,4', '40|0,-8', '0|0,-2', '20|0,6', '3|0,-1', '0|0,1'
];

function round1(v) { return Math.round(v * 10) / 10; }
function srgbLin(v) { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
function contrastRatio(a, b) {
  var x = 0.2126 * srgbLin(a[0]) + 0.7152 * srgbLin(a[1]) + 0.0722 * srgbLin(a[2]);
  var y = 0.2126 * srgbLin(b[0]) + 0.7152 * srgbLin(b[1]) + 0.0722 * srgbLin(b[2]);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function hex2(a) { var h = function (v) { var s = Math.round(v).toString(16); return s.length < 2 ? '0' + s : s; }; return h(a[0]) + h(a[1]) + h(a[2]); }
function inScale(v, arr) {
  for (var i = 0; i < arr.length; i++) if (Math.abs(v - arr[i]) < 0.01) return true;
  return false;
}
// 圆形判定：全圆角哨兵值（cornerRadius >= 100，常见 9999）或「圆角 ≈ 半边长」的等效写法
// 页头标题基线：integrated 内容内页头的路由清单
// （与 frontend 中 PageHeader variant="integrated" 的页面逐条对齐，2026-12-15 实测）
var INTEGRATED_ROUTES = [
  '/nearby', '/nearby/groups', '/nearby/moments', '/nearby/people',
  '/me/moments', '/me/groups', '/me/shares', '/me/relationships', '/me/reports', '/me/edit',
  '/settings', '/search', '/admin'
  // 注：/me 按设备分派 —— 移动端渲染 ProfileMobile（default 变体，20px），
  // 平板/桌面渲染 ProfilePage（integrated 变体，但平板及以上基线同为 20px），
  // 因此 /me 三端基线都是 20，不列入本清单。
];
// 路由提取：屏名形如「名称  ·  /path」；深色对照稿为「名称  ·  /path  ·  inkwash-dark」，
// 故按「以 / 开头的片段」取路由，避免把模式后缀当成路由。
function routeOf(screenName) {
  var m = String(screenName).match(/\/[^\s·]*/);
  return m ? m[0] : '';
}
function isIntegratedRoute(route) {
  if (!route) return false;
  for (var i = 0; i < INTEGRATED_ROUTES.length; i++) {
    var r = INTEGRATED_ROUTES[i];
    if (route === r || route.indexOf(r + '/') === 0) return true;
  }
  return false;
}

// 标题文案与屏名的相关性判定
function isTitleLike(text, seg) {
  var t = text.trim();
  if (!t || !seg) return false;
  // 单字文本（如头像首字「个」）不参与包含判定，否则会把头像首字误判成标题
  if (t.length >= 2 && (t.indexOf(seg) >= 0 || seg.indexOf(t) >= 0)) return true;
  var words = seg.split(/[-・\s\/]+/).filter(function (w) { return w.length >= 2; });
  for (var i = 0; i < words.length; i++) {
    if (t.indexOf(words[i]) >= 0) return true;
  }
  return false;
}
function isCircleShape(n) {
  if (n.type !== 'RECTANGLE' && n.type !== 'FRAME' && n.type !== 'ELLIPSE') return false;
  if (typeof n.cornerRadius !== 'number') return false;
  if (n.width < 8 || n.height < 8) return false;
  if (Math.abs(n.width - n.height) >= 2) return false;
  return n.cornerRadius >= 100 || Math.abs(n.cornerRadius * 2 - Math.min(n.width, n.height)) <= 2;
}
function isCircle(n) {
  return isCircleShape(n) && n.width >= AVATAR_MIN && n.width <= AVATAR_MAX;
}
// UI 描边框判定：只有矩形类节点（RECTANGLE/FRAME/ELLIPSE/COMPONENT/INSTANCE）承载 UI 描边刻度。
// VECTOR / LINE 是图标矢量描边 —— 随图标缩放（Figma 会把 1.5px 描边按比例缩放成 0.83~2.5px 等），
// 不属于 UI 描边刻度；若把 VECTOR 计入，会得到 19 个「散值」的假象。
function isUIStrokeShape(n) {
  return n.type === 'RECTANGLE' || n.type === 'FRAME' || n.type === 'ELLIPSE' ||
         n.type === 'COMPONENT' || n.type === 'INSTANCE';
}
// C18 纯矢量图标框判定：正方形小框、无填充/描边、圆角<=4，子树只含矢量图元。
function hasOnlyGlyphVectors(node, st) {
  var kids = node.children || [];
  for (var i = 0; i < kids.length; i++) {
    var k = kids[i];
    if (k.type === 'VECTOR' || k.type === 'BOOLEAN_OPERATION' || k.type === 'LINE') { st.vector = true; continue; }
    if (k.type === 'FRAME' || k.type === 'GROUP') { hasOnlyGlyphVectors(k, st); continue; }
    st.other = true;
  }
}
function isIconGlyphFrame(n) {
  if (n.type !== 'FRAME' && n.type !== 'INSTANCE' && n.type !== 'COMPONENT') return false;
  var w = n.width || 0, h = n.height || 0;
  if (w < 8 || h < 8 || Math.max(w, h) > 64) return false;
  if (Math.abs(w - h) > 0.75) return false;
  if ((n.fills || []).length > 0 || (n.strokes || []).length > 0) return false;
  var rad = typeof n.cornerRadius === 'number' ? n.cornerRadius : 0;
  if (rad > 4) return false;
  var st = { vector: false, other: false };
  hasOnlyGlyphVectors(n, st);
  return st.vector && !st.other;
}
// C19 带实底的纯矢量图标框：同 C18 口径（正方形 8..64、圆角<=4、子树仅矢量），但允许/要求有 SOLID 填充、无描边。
// 典型缺陷：SVG 图标导入残留的 0xffffff 方底（createNodeFromSvg 默认 fill；可能 visible=false 仍是残留），
// 或 MediaCard 无图水印的 40×40 白底 Photo 图标 —— 正常图标应为透明底 + 仅描边/路径。
// 填充不计可见性（隐藏的残留底也要清掉，免得后续误开）。非方形图标（地图图钉 36×48，白底是设计本体）不在此列。
function isFilledIconGlyphFrame(n) {
  if (n.type !== 'FRAME' && n.type !== 'INSTANCE' && n.type !== 'COMPONENT') return false;
  var w = n.width || 0, h = n.height || 0;
  if (w < 8 || h < 8 || Math.max(w, h) > 64) return false;
  if (Math.abs(w - h) > 0.75) return false;
  if ((n.strokes || []).length > 0) return false;
  var rad = typeof n.cornerRadius === 'number' ? n.cornerRadius : 0;
  if (rad > 4) return false;
  var solid = false;
  var fs = n.fills || [];
  for (var i = 0; i < fs.length; i++) { if (fs[i].type === 'SOLID') { solid = true; break; } }
  if (!solid) return false;
  var st = { vector: false, other: false };
  hasOnlyGlyphVectors(n, st);
  return st.vector && !st.other;
}
// 真头像 = 圆内含首字占位文本节点。
// 画布直遍历实测：全稿 985 个圆形节点里只有 260 个圆内含首字（真头像），
// 8 个含图片/大图位，其余 717 个是状态点/装饰环/纯底色圆 —— 把它们当头像计会污染直径档位判断。
function isAvatarCircle(n) {
  if (!isCircle(n)) return false;
  var kids = n.children;
  if (!kids) return false;
  for (var i = 0; i < kids.length; i++) {
    var c = kids[i];
    if (c.type === 'TEXT' && String(c.characters || '').trim()) return true;
  }
  return false;
}

var pages = figma.root.children.filter(function (p) { return p.type === 'PAGE' && p.name.indexOf('01 ') !== 0; });
var violations = [], warnings = [];
var stats = { pages: 0, screens: 0, texts: 0, circles: 0, rects: 0, icons: 0, contrastChecked: 0 };

for (var pi = 0; pi < pages.length; pi++) {
  var page = pages[pi];
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  stats.pages++;
  var tops = page.children.filter(function (c) {
    return c.type === 'FRAME' || c.type === 'COMPONENT' || c.type === 'SECTION';
  });
  var pageDiam = {};
  var pageTitles = [];
  var pageCircles = [];
  var pageRadiusBad = [];
  var pageInitial = {};

  for (var fi = 0; fi < tops.length; fi++) {
    var fr = tops[fi];
    stats.screens++;
    var screenName = String(fr.name || '');
    var seg = screenName.split('·')[0].trim();

    // 本屏所有圆形节点（含无内容的实心底/描边环），用于探测头像的可见外径
    var screenCircles = [];
    (function collectCircles(node, ox, oy) {
      var kids = node.children;
      if (!kids) return;
      for (var ci = 0; ci < kids.length; ci++) {
        var k = kids[ci];
        var ax = ox + (k.x || 0), ay = oy + (k.y || 0);
        if (isCircleShape(k) && k.width <= 200) {
          screenCircles.push({
            node: k, d: Math.round(k.width), cx: ax + k.width / 2, cy: ay + k.height / 2,
            solid: (k.fills || []).length > 0 && k.fills[0].type === 'SOLID',
            stroke: (k.strokes || []).length > 0
          });
        }
        if (k.type === 'FRAME' || k.type === 'GROUP' || k.type === 'COMPONENT' || k.type === 'INSTANCE') {
          collectCircles(k, ax, ay);
        }
      }
    })(fr, 0, 0);

    // C24：按绘制顺序累积本屏实底形状（先放屏幕底），文字对比度只看它之前绘制的形状
    var contrastShapes = [];
    var fs0 = fr.fills || [];
    if (fs0.length && fs0[0].visible !== false && fs0[0].type === 'SOLID' && fs0[0].color) {
      var fa0 = (fs0[0].opacity === undefined ? 1 : fs0[0].opacity) * (typeof fr.opacity === 'number' ? fr.opacity : 1);
      contrastShapes.push({ id: fr.id, x: 0, y: 0, w: fr.width || 0, h: fr.height || 0, rgb: [fs0[0].color.r, fs0[0].color.g, fs0[0].color.b], a: fa0, opaque: fa0 >= 0.99 });
    }

    (function scan(node, ox, oy, clip) {
      var kids = node.children;
      if (!kids) return;
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        var ax = ox + (k.x || 0), ay = oy + (k.y || 0);
        var kwv = k.width || 0, khv = k.height || 0;
        // C24：记录之前绘制的形状填充（须与祖先裁切框求交，防溢出裁切容器的子形状假性遮挡）
        if (k.visible !== false && k.type !== 'TEXT' && k.type !== 'VECTOR' && k.type !== 'LINE' && k.type !== 'GROUP' && k.type !== 'BOOLEAN_OPERATION') {
          var kfs = k.fills || [];
          if (kfs.length && kfs[0].visible !== false) {
            var kf0 = kfs[0];
            var vx0 = clip ? Math.max(ax, clip.x0) : ax, vy0 = clip ? Math.max(ay, clip.y0) : ay;
            var vx1 = clip ? Math.min(ax + kwv, clip.x1) : ax + kwv, vy1 = clip ? Math.min(ay + khv, clip.y1) : ay + khv;
            if (vx1 > vx0 && vy1 > vy0) {
              if (kf0.type === 'SOLID' && kf0.color) {
                var ka = (kf0.opacity === undefined ? 1 : kf0.opacity) * (typeof k.opacity === 'number' ? k.opacity : 1);
                if (ka > 0.01) contrastShapes.push({ id: k.id, x: vx0, y: vy0, w: vx1 - vx0, h: vy1 - vy0, rgb: [kf0.color.r, kf0.color.g, kf0.color.b], a: ka, opaque: ka >= 0.99 });
              } else if (kf0.type === 'IMAGE' || kf0.type.indexOf('GRADIENT') === 0) contrastShapes.push({ id: k.id, x: vx0, y: vy0, w: vx1 - vx0, h: vy1 - vy0, unknown: true });
            }
          }
        }
        if (k.type === 'TEXT') {
          var s = String(k.characters || '');
          if (s.trim()) {
            stats.texts++;
            var fs = typeof k.fontSize === 'number' ? k.fontSize : null;
            // C25 中文字族：含 CJK 字符的文本必须用 Noto Sans SC（Inter 等拉丁字族缺中文字形）
            if (/[\u4e00-\u9fff]/.test(s)) {
              var fam0 = k.fontName && k.fontName.family ? String(k.fontName.family) : '';
              if (fam0 !== 'Noto Sans SC') violations.push({ rule: 'cjk-font-missing', page: page.name, screen: screenName, nodeId: k.id, fontFamily: fam0, text: s.slice(0, 14), hint: '中文须用 Noto Sans SC（当前 ' + (fam0 || '?') + '）' });
            }
            // C24 实底文字对比度：仅当文字不透明 SOLID 且紧邻承托为单个不透明 SOLID 实底时量（tint/图/渐变跳过）
            if (k.visible !== false) {
              var tfills = k.fills || [];
              var tf0 = tfills.length ? tfills[0] : null;
              var tAl = tf0 && tf0.type === 'SOLID' && tf0.visible !== false && tf0.color ? (tf0.opacity === undefined ? 1 : tf0.opacity) * (typeof k.opacity === 'number' ? k.opacity : 1) : 0;
              if (tAl >= 0.99) {
                var tvx0 = clip ? Math.max(ax, clip.x0) : ax, tvy0 = clip ? Math.max(ay, clip.y0) : ay;
                var tvx1 = clip ? Math.min(ax + kwv, clip.x1) : ax + kwv, tvy1 = clip ? Math.min(ay + khv, clip.y1) : ay + khv;
                var tw0 = tvx1 - tvx0, th0 = tvy1 - tvy0, tcx = tvx0 + tw0 / 2, tcy = tvy0 + th0 / 2;
                for (var csi = contrastShapes.length - 1; csi >= 0 && tw0 > 0 && th0 > 0; csi--) {
                  var sh = contrastShapes[csi];
                  if (sh.unknown) break;
                  var inC = tcx >= sh.x && tcx <= sh.x + sh.w && tcy >= sh.y && tcy <= sh.y + sh.h;
                  var ovW = Math.max(0, Math.min(tvx1, sh.x + sh.w) - Math.max(tvx0, sh.x));
                  var ovH = Math.max(0, Math.min(tvy1, sh.y + sh.h) - Math.max(tvy0, sh.y));
                  if (!inC && (tw0 * th0 <= 0 || (ovW * ovH) / (tw0 * th0) < 0.6)) continue;
                  if (!sh.opaque) break;
                  var fgRgb = [tf0.color.r * 255, tf0.color.g * 255, tf0.color.b * 255];
                  var bgRgb = [sh.rgb[0] * 255, sh.rgb[1] * 255, sh.rgb[2] * 255];
                  var crv = contrastRatio(fgRgb, bgRgb);
                  var fst0 = k.fontName && k.fontName.style ? String(k.fontName.style) : '';
                  var needCr = fs !== null && (fs >= 24 || (fs >= 18 && /Bold|Semi|Demi/.test(fst0))) ? CONTRAST_LARGE : CONTRAST_NORMAL;
                  stats.contrastChecked++;
                  if (crv < needCr) {
                    violations.push({ rule: 'text-contrast-low', page: page.name, screen: screenName, nodeId: k.id,
                      fontSize: fs, text: s.slice(0, 14), contrast: Math.round(crv * 100) / 100, required: needCr,
                      fg: '#' + hex2(fgRgb), bg: '#' + hex2(bgRgb), bgShapeId: sh.id,
                      hint: '文字「' + s.slice(0, 10) + '」压实底对比度 ' + Math.round(crv * 100) / 100 + ':1 < ' + needCr + ':1；实底反白字应绑 text-on-accent / text-on-status（禁用 content-inverse）' });
                  }
                  break;
                }
              }
            }
            // C5 最小字号：低于全站最小字号（10px）不可读
            if (fs !== null && fs < MIN_FONT_PX - 0.01) {
              violations.push({
                rule: 'font-too-small', page: page.name, screen: screenName, nodeId: k.id,
                fontSize: round1(fs), text: s.slice(0, 14),
                hint: '字号低于全站最小字号 10px（--text-xxs / 鸿蒙 FONT.SIZE.XS2），不可读'
              });
            }
            if (fs !== null && !inScale(fs, FONT_SCALE)) {
              violations.push({
                rule: 'font-off-scale', page: page.name, screen: screenName, nodeId: k.id,
                fontSize: round1(fs), text: s.slice(0, 14),
                hint: '字号不在设计刻度（10/11/12/14/15/16/18/20/24/30/32/36）上，多为缩放残留'
              });
            }
            // C15 字重档位：字重必须在刻度内（对齐鸿蒙 FONT.WEIGHT / 前端 --cst-font-weight-*）
            var fstyle = k.fontName && k.fontName.style ? String(k.fontName.style) : '';
            if (fstyle && !FONT_WEIGHT_SCALE[fstyle]) {
              violations.push({
                rule: 'font-weight-off-scale', page: page.name, screen: screenName, nodeId: k.id,
                fontStyle: fstyle, fontSize: fs, text: s.slice(0, 14),
                hint: '字重档位不在刻度（Regular 400 / Medium 500 / Semi Bold 600 / Bold 700）上'
              });
            }
            // C16 字距档位：像素字距 ÷ 字号 换算 em 后须落在已知档位内
            var lsp = k.letterSpacing;
            if (lsp && typeof lsp === 'object' && typeof lsp.value === 'number' && lsp.value !== 0
                && fs !== null && fs > 0) {
              var em = lsp.value / fs;
              var trkOk = false;
              for (var ti = 0; ti < TRACKING_SCALE_EM.length; ti++) {
                if (Math.abs(em - TRACKING_SCALE_EM[ti]) < 0.003) { trkOk = true; break; }
              }
              if (!trkOk) {
                violations.push({
                  rule: 'letter-spacing-off-scale', page: page.name, screen: screenName, nodeId: k.id,
                  fontSize: fs, letterSpacingPx: round1(lsp.value), em: Math.round(em * 10000) / 10000,
                  text: s.slice(0, 14),
                  hint: '字距换算 em 后不在刻度（' + TRACKING_SCALE_EM.join('/') + '）上；新增字距应复用前端 tracking-* 档位'
                });
              }
            }
            // C14 行高档位：行高必须落在该字号的已知档位集合内
            // （Tailwind v4 默认行高 + 单行 leading-none + 头像框内等比缩放，见 LINE_HEIGHT_KNOWN 注释）
            var lh = k.lineHeight;
            if (fs !== null && lh && typeof lh === 'object' && lh.unit !== 'AUTO' && typeof lh.value === 'number' && lh.value > 0) {
              var lhv = Math.round(lh.value * 100) / 100;
              // 头像框内单字按「框尺寸+字号」判定；其余文本按字号判定
              var par = k.parent;
              var inAvatarBox = (par && par.type === 'FRAME' && typeof par.cornerRadius === 'number' && par.cornerRadius >= 100
                                 && par.width >= 18 && par.width <= 100 && Math.abs(par.width - par.height) < 1);
              var known = null, ctx = '';
              if (inAvatarBox) {
                var bkey = Math.round(par.width) + '|' + fs;
                known = AVATAR_LINE_HEIGHT_KNOWN[bkey];
                ctx = '头像框 ' + Math.round(par.width) + 'px 内 ' + fs + 'px 字';
              } else {
                known = LINE_HEIGHT_KNOWN[fs];
                ctx = '字号 ' + fs + 'px';
              }
              var lhOk = false;
              if (known) {
                for (var lhi = 0; lhi < known.length; lhi++) {
                  if (Math.abs(lhv - known[lhi]) < 0.06) { lhOk = true; break; }
                }
              }
              if (!lhOk) {
                violations.push({
                  rule: 'line-height-off-scale', page: page.name, screen: screenName, nodeId: k.id,
                  fontSize: fs, lineHeight: lhv, text: s.slice(0, 14),
                  known: known || [],
                  hint: known
                    ? (ctx + ' 的行高 ' + lhv + ' 不在已知档位（' + known.join('/') + '）上')
                    : (ctx + ' 尚无已知行高档位，请先确认设计取值再落稿')
                });
              }
            }
            // 页头标题：绝对 y < 160、字号 ≥15、文案与屏名首段相关
            // 相关判定：① 直接包含 / 被包含；② 屏名按「- / · 空格」分词后，
            // 任一 ≥2 字的词出现在标题里（如「管理后台-公告」↔「系统公告」）——
            // 只按整串匹配会漏掉后台这批标题，标题统一类改动就守不住。
            if (ay < 160 && fs && fs >= 15 && seg && isTitleLike(s, seg)) {
              pageTitles.push({ fs: fs, text: s.slice(0, 10), nodeId: k.id, screen: screenName, ay: round1(ay) });
            }
          }
        }
        // C10/C11 UI 描边刻度（独立分支，不参与下方 else-if 链：
        // 带描边的圆（头像外圈等）必须继续走 isCircle 分支，否则会漏掉档位统计与首字检查）
        if (isUIStrokeShape(k)) {
          // C12 投影刻度：真实模糊投影须落在实现侧 elevation 刻度上。
          // 两类**豁免**（不是缺陷，勿误判）：
          //   ① 空投影槽：radius=0 / offset=0 / alpha=0 —— 三端共通的「扁平化归零占位」
          //      （鸿蒙 DesignConstants.SHADOW.* 全为 radius:0 + #00000000，语义一致）；
          //   ② 零模糊扩距（radius=0 且 spread>0）：设计稿用「零模糊 + 扩距」模拟描边/外扩，
          //      CSS box-shadow 无 spread 概念，稿↔端本就无一一对应。
          var fx = k.effects || [];
          for (var shi = 0; shi < fx.length; shi++) {
            var se = fx[shi];
            if (se.type !== 'DROP_SHADOW') continue;
            if (se.visible === false) continue;
            // radius/spread/offset 可能是 Figma 的 mixed 符号（多值混合），此时无法判定刻度 → 跳过
            if (typeof se.radius !== 'number' || typeof se.spread !== 'number') continue;
            if (se.offset && (typeof se.offset.x !== 'number' || typeof se.offset.y !== 'number')) continue;
            var sAlpha = se.color && typeof se.color.a === 'number' ? se.color.a : 1;
            var sRadius = Math.round(se.radius * 100) / 100;
            var sSpread = Math.round(se.spread * 100) / 100;
            var sOx = se.offset ? Math.round(se.offset.x * 100) / 100 : 0;
            var sOy = se.offset ? Math.round(se.offset.y * 100) / 100 : 0;
            if (sAlpha === 0 && sRadius === 0 && sOx === 0 && sOy === 0 && sSpread === 0) continue;  // ① 空槽
            if (sRadius === 0) continue;                                                        // ② 零模糊扩距
            var sKey = sRadius + '|' + sOx + ',' + sOy;
            if (!SHADOW_SCALE[sKey] && SHADOW_GEOMETRY_KNOWN.indexOf(sKey) < 0) {
              violations.push({
                rule: 'shadow-geometry-off-scale', page: page.name, screen: screenName, nodeId: k.id,
                blur: sRadius, offsetX: sOx, offsetY: sOy, alpha: round1(sAlpha), type: k.type,
                name: String(k.name || '').slice(0, 20),
                hint: '投影几何不在刻度（raised-sm 0/1/3、raised-md 0/2/8、raised-lg 0/6/16、glow-sm 0/1/2）上'
              });
            }
            if (!inScale(Math.round(sAlpha * 100) / 100, SHADOW_ALPHA_KNOWN)) {
              violations.push({
                rule: 'shadow-alpha-off-scale', page: page.name, screen: screenName, nodeId: k.id,
                blur: sRadius, offsetX: sOx, offsetY: sOy, alpha: round1(sAlpha), type: k.type,
                name: String(k.name || '').slice(0, 20),
                hint: '投影透明度不在已知档位（' + SHADOW_ALPHA_KNOWN.join('/') + '）上'
              });
            }
          }
        }
        if (isUIStrokeShape(k)) {
          // 宽度须在 1/1.5/2/3 刻度内；1px 描边透明度须为已知档位
          var strokes = k.strokes || [];
          if (strokes.length && strokes[0].type === 'SOLID' && typeof k.strokeWeight === 'number') {
            var sw = Math.round(k.strokeWeight * 100) / 100;
            if (!inScale(sw, STROKE_WIDTH_SCALE)) {
              violations.push({
                rule: 'stroke-width-off-scale', page: page.name, screen: screenName, nodeId: k.id,
                strokeWidth: sw, type: k.type, name: String(k.name || '').slice(0, 20),
                hint: 'UI 描边宽度不在刻度（1/1.5/2/3px，对齐 --cst-border-width-*）上'
              });
            }
            if (Math.abs(sw - 1) < 0.01) {
              var sop = strokes[0].opacity === undefined ? 1 : Math.round(strokes[0].opacity * 100) / 100;
              if (!inScale(sop, STROKE_OPACITY_KNOWN)) {
                violations.push({
                  rule: 'stroke-opacity-off-scale', page: page.name, screen: screenName, nodeId: k.id,
                  strokeOpacity: sop, type: k.type, name: String(k.name || '').slice(0, 20),
                  hint: '1px UI 描边透明度不在已知档位（' + STROKE_OPACITY_KNOWN.join('/') +
                        '）上；新增描边应复用实现侧描边色 token，不要另起透明度'
                });
              }
            }
          }
        }
        if (isCircle(k)) {
          var d = Math.round(k.width);
          stats.circles++;
          // 只有「圆内含首字」的真头像计入直径档位（装饰圆/状态点不参与）
          if (isAvatarCircle(k)) {
            // 可见外径：内容框外若存在同心 +2 的描边环，则外径 = 内容框 + 2
            // （34 内容框 + 36 描边环 = 36px 头像的 box-sizing 内区，见文件头口径说明）
            var tier = d;
            var cx = ax + k.width / 2, cy = ay + k.height / 2;
            for (var ri = 0; ri < screenCircles.length; ri++) {
              var rc = screenCircles[ri];
              if (rc.node.id === k.id) continue;
              if (rc.d !== d + AVATAR_RING_DELTA) continue;
              if (Math.abs(rc.cx - cx) > AVATAR_CENTER_TOL) continue;
              if (Math.abs(rc.cy - cy) > AVATAR_CENTER_TOL) continue;
              if (!rc.stroke) continue;         // 只认描边环（实心底不算外径）
              tier = rc.d;
              break;
            }
            pageDiam[tier] = (pageDiam[tier] || 0) + 1;
            pageCircles.push({ nodeId: k.id, d: tier, screen: screenName });
            // C8 实心内底必须与内容框同径（不同径 = 内容框溢出内底，画布破版）
            for (var bi = 0; bi < screenCircles.length; bi++) {
              var bc = screenCircles[bi];
              if (bc.node.id === k.id || !bc.solid) continue;
              if (Math.abs(bc.cx - cx) > AVATAR_CENTER_TOL) continue;
              if (Math.abs(bc.cy - cy) > AVATAR_CENTER_TOL) continue;
              if (bc.d === d) continue;
              violations.push({
                rule: 'avatar-inner-base-mismatch', page: page.name, screen: screenName, nodeId: k.id,
                contentDiameter: d, baseDiameter: bc.d, baseNodeId: bc.node.id,
                hint: '头像实心内底直径(' + bc.d + ') ≠ 内容框直径(' + d + ')：内容框会溢出内底，需二者同径同位'
              });
            }
            // C6/C7/C9 头像首字：可读下限、同外径一致性、与外径比例
            if (k.children) {
              for (var ci2 = 0; ci2 < k.children.length; ci2++) {
                var ct = k.children[ci2];
                if (ct.type !== 'TEXT') continue;
                var cfs = typeof ct.fontSize === 'number' ? ct.fontSize : null;
                if (cfs === null) continue;
                var cstr = String(ct.characters || '');
                if (!cstr.trim()) continue;
                if (cfs < AVATAR_INITIAL_MIN_PX - 0.01) {
                  violations.push({
                    rule: 'avatar-initial-too-small', page: page.name, screen: screenName, nodeId: ct.id,
                    diameter: tier, fontSize: round1(cfs), text: cstr.slice(0, 8),
                    hint: '头像首字低于 14px 可读下限（鸿蒙 FONT.SIZE.MD / Android titleMedium 同口径）'
                  });
                }
                // C9 首字必须 = max(下限, floor(0.42 x 可见外径))
                var expectFs = Math.max(AVATAR_INITIAL_MIN_PX, Math.floor(AVATAR_INITIAL_RATIO * tier + 0.001));
                if (Math.abs(cfs - expectFs) > 0.01) {
                  violations.push({
                    rule: 'avatar-initial-off-ratio', page: page.name, screen: screenName, nodeId: ct.id,
                    diameter: tier, fontSize: round1(cfs), expected: expectFs, text: cstr.slice(0, 8),
                    hint: '头像首字应为 max(14, floor(0.42 x ' + tier + ')) = ' + expectFs + 'px，当前 ' + round1(cfs) + 'px'
                  });
                }
                if (!pageInitial[tier]) pageInitial[tier] = [];
                pageInitial[tier].push({ fs: round1(cfs), nodeId: ct.id, screen: screenName, text: cstr.slice(0, 8) });
              }
            }
          }
        }
        if (k.type === 'RECTANGLE' && typeof k.cornerRadius === 'number' && k.cornerRadius >= 4) {
          stats.rects++;
          var r = k.cornerRadius;
          // r >= 100 是全圆角胶囊/圆形哨兵值（9999），不算圆角刻度问题
          var isPill = r >= 100;
          // 细条（进度条/分割条）：半径 ≈ 高度一半属圆头正确写法，不算离群
          var isThinBar = k.height <= 8 && Math.abs(r * 2 - k.height) <= 1;
          var looksCircle = isPill || isThinBar || Math.abs(r * 2 - Math.min(k.width, k.height)) <= 2;
          if (!looksCircle && !inScale(r, RADIUS_SCALE)) {
            pageRadiusBad.push({
              rule: 'radius-off-scale', page: page.name, screen: screenName, nodeId: k.id,
              radius: round1(r), w: Math.round(k.width), h: Math.round(k.height),
              hint: '圆角不在刻度（4/6/8/10/12/16/20/24/28）上'
            });
          }
        }
        // C18 图标尺寸刻度：纯矢量图标框的边长须落在三端图标刻度上（见 ICON_SIZE_SCALE 注释）。
        if (isIconGlyphFrame(k)) {
          stats.icons++;
          var iconSize = round1(k.width);
          if (!inScale(iconSize, ICON_SIZE_SCALE) || !inScale(round1(k.height), ICON_SIZE_SCALE)) {
            violations.push({
              rule: 'icon-size-off-scale', page: page.name, screen: screenName, nodeId: k.id,
              width: iconSize, height: round1(k.height),
              hint: '图标边长 ' + iconSize + 'px 不在图标刻度（' + ICON_SIZE_SCALE.join('/') + '）上；' +
                    '元信息图标应 >=14、角标/勾用 12（见 design-system §12.2 最小可见档 14）'
            });
          }
        }
        // C21 节点透明度刻度：opacity 须落在实现侧透明度档（见 OPACITY_SCALE）。
        if (typeof k.opacity === 'number' && k.opacity < 0.999) {
          var oq = Math.round(k.opacity * 1000) / 1000;
          var opOk = false;
          for (var oi = 0; oi < OPACITY_SCALE.length; oi++) { if (Math.abs(oq - OPACITY_SCALE[oi]) < 0.006) { opOk = true; break; } }
          if (!opOk) {
            violations.push({
              rule: 'opacity-off-scale', page: page.name, screen: screenName, nodeId: k.id,
              opacity: oq, type: k.type, name: String(k.name || '').slice(0, 18),
              hint: '节点 opacity ' + oq + ' 不在透明度刻度（' + OPACITY_SCALE.join('/') + '）上；多为动画中间帧残影，应移除或吸附到 token 档位'
            });
          }
        }
        // C19 图标框带实底：纯矢量图标框带 SOLID 填充（SVG 导入残留白底 / 水印白块）→ 违规。
        if (isFilledIconGlyphFrame(k)) {
          violations.push({
            rule: 'icon-frame-solid-fill', page: page.name, screen: screenName, nodeId: k.id,
            width: round1(k.width), height: round1(k.height), opacity: round1(k.opacity),
            hint: '纯矢量图标框带 SOLID 底填充（多为 SVG 导入残留白底；水印/透明图标应清空填充并用节点 opacity，' +
                  '不要留白块压正文）'
          });
        }
        if (k.type === 'FRAME' || k.type === 'GROUP' || k.type === 'COMPONENT' || k.type === 'INSTANCE') {
          var kClip = clip;
          if (k.clipsContent === true) {
            var cx0 = clip ? Math.max(clip.x0, ax) : ax, cy0 = clip ? Math.max(clip.y0, ay) : ay;
            var cx1 = clip ? Math.min(clip.x1, ax + kwv) : ax + kwv, cy1 = clip ? Math.min(clip.y1, ay + khv) : ay + khv;
            kClip = { x0: cx0, y0: cy0, x1: cx1, y1: cy1 };
          }
          scan(k, ax, ay, kClip);
        }
      }
    })(fr, 0, 0, null);

    // C17 描边方盒内文字贴边：四边都有边框的方角盒（r<=4）内，左/右对齐文字距盒边 <=2px → 违规。
    // 根因类：Web 的 border-t（仅上边框）被设计包管线画成整圈四边描边，容器里的左对齐文字
    // 与右对齐按钮看起来「顶在边框上」（如管理后台-举报页脚）。胶囊/圆角盒（r>4）不属此类。
    (function checkBoxContentTouching() {
      var texts = [];
      (function collectTexts(node, ox, oy) {
        var kids = node.children;
        if (!kids) return;
        for (var i = 0; i < kids.length; i++) {
          var k = kids[i];
          var ax = ox + (k.x || 0), ay = oy + (k.y || 0);
          if (k.type === 'TEXT' && String(k.characters || '').trim()) {
            texts.push({ x: ax, y: ay, w: k.width, h: k.height, align: k.textAlignHorizontal, t: String(k.characters || '').trim().slice(0, 14) });
          }
          if (k.type === 'FRAME' || k.type === 'GROUP' || k.type === 'COMPONENT' || k.type === 'INSTANCE') collectTexts(k, ax, ay);
        }
      })(fr, 0, 0);
      (function walkBoxes(node, ox, oy) {
        var kids = node.children;
        if (!kids) return;
        for (var i = 0; i < kids.length; i++) {
          var k = kids[i];
          var ax = ox + (k.x || 0), ay = oy + (k.y || 0);
          if (k.type === 'RECTANGLE' && (k.strokes || []).length && typeof k.cornerRadius === 'number' && k.cornerRadius <= 4
              && (k.strokeTopWeight || 0) > 0 && (k.strokeRightWeight || 0) > 0
              && (k.strokeBottomWeight || 0) > 0 && (k.strokeLeftWeight || 0) > 0) {
            for (var ti = 0; ti < texts.length; ti++) {
              var tx = texts[ti];
              var cx = tx.x + tx.w / 2, cy = tx.y + tx.h / 2;
              if (cx < ax || cx > ax + k.width || cy < ay || cy > ay + k.height) continue;
              var gapL = tx.x - ax, gapR = (ax + k.width) - (tx.x + tx.w);
              if (tx.align !== 'CENTER' && (gapL <= 2 || gapR <= 2)) {
                violations.push({
                  rule: 'box-content-touching-border', page: page.name, screen: screenName, nodeId: k.id,
                  boxW: Math.round(k.width), boxH: Math.round(k.height), text: tx.t,
                  gapL: round1(gapL), gapR: round1(gapR),
                  hint: '四边描边方盒内的文字距盒边 ≤2px（内容顶着边框）；应改为仅上边框（Web border-t）或给盒加内距'
                });
                break;
              }
            }
          }
          if (k.type === 'FRAME' || k.type === 'GROUP' || k.type === 'COMPONENT' || k.type === 'INSTANCE') walkBoxes(k, ax, ay);
        }
      })(fr, 0, 0);
    })();

    // C20 容器底盖内容：后序圆角实底矩形压住其内前序文字 → 违规。
    // 根因类：extract-dom 的 z-index 未沿子树继承 + build-design-spec 按 z 升序重排，
    // 使 z-50 灵动岛外壳、z-10/z-20 按钮的「背景节点」被排到自己的子内容（z=0）之后并盖住内容
    // （实测：桌面端 36 屏灵动岛标题/控件被白胶囊盖住；关系页「发消息」按钮变空白灰胶囊）。
    // 判定对象只取两类容器底，避免误伤滚动吸底/头像等其它叠加：
    //   ① 顶栏胶囊：宽 250..460、高 30..44、圆角>=16、绝对 y<=30（桌面 PageIsland）
    //   ② 小胶囊/按钮：宽 40..200、高 14..44、圆角>=8、宽高比>=1.5（Button / 已关注 chip 等）
    // 被盖文字要求 len>=2、中心点落在矩形内、且在同父节点 children 中位于矩形之前。
    (function checkBgCoversText() {
      function isCandRect(k, ay) {
        if (k.type !== 'RECTANGLE' || (k.fills || []).length !== 1 || k.fills[0].type !== 'SOLID') return false;
        var op = k.fills[0].opacity === undefined ? 1 : k.fills[0].opacity;
        var nop = typeof k.opacity === 'number' ? k.opacity : 1;
        if (op * nop < 0.15) return false;
        var w = k.width || 0, h = k.height || 0;
        if (w < 40 || h < 14) return false;
        var rad = typeof k.cornerRadius === 'number' ? k.cornerRadius : 0;
        if (rad < 8) return false;
        if (w >= 250 && w <= 460 && h >= 30 && h <= 44 && rad >= 16 && ay <= 30) return true;
        if (w >= 40 && w <= 200 && h >= 14 && h <= 44 && w >= h * 1.5) return true;
        return false;
      }
      var seenBg = {};
      (function walkSiblings(node, ox, oy) {
        var kids = node.children || [];
        for (var i = 0; i < kids.length; i++) {
          var T = kids[i];
          var tstr = T.type === 'TEXT' ? String(T.characters || '').trim() : '';
          if (tstr.length < 2) continue;
          var tx = ox + (T.x || 0), ty = oy + (T.y || 0);
          var cx = tx + T.width / 2, cy = ty + T.height / 2;
          for (var j = i + 1; j < kids.length; j++) {
            var B = kids[j];
            var by = oy + (B.y || 0);
            if (!isCandRect(B, by)) continue;
            var bx = ox + (B.x || 0), bw = B.width, bh = B.height;
            if (cx > bx && cx < bx + bw && cy > by && cy < by + bh) {
              if (!seenBg[B.id]) {
                seenBg[B.id] = true;
                violations.push({
                  rule: 'bg-covers-earlier-text', page: page.name, screen: screenName, nodeId: B.id,
                  text: tstr.slice(0, 14), textNodeId: T.id,
                  rectW: Math.round(bw), rectH: Math.round(bh), radius: round1(B.cornerRadius),
                  hint: '圆角实底矩形（' + Math.round(bw) + '×' + Math.round(bh) + '）在 z 序上位于其内文字「' + tstr.slice(0, 10) +
                        '」之后并把文字盖住；该底应排在内容之前（z-index 须沿子树继承，勿让容器底分离到子内容之后）'
                });
              }
              break;
            }
          }
        }
        for (var q = 0; q < kids.length; q++) {
          var k = kids[q];
          if (k.type === 'FRAME' || k.type === 'GROUP' || k.type === 'COMPONENT' || k.type === 'INSTANCE') walkSiblings(k, ox + (k.x || 0), oy + (k.y || 0));
        }
      })(fr, 0, 0);
    })();

    // C22 页头标题被形状遮挡：屏幕顶部（绝对中心 y<=130）字号>=18 的标题文字，被后序圆角实底形状
    // （RECTANGLE、单个 SOLID 填充、有效不透明度>=0.5、圆角>=8、非全屏背景）覆盖 >20% 面积 → 违规。
    // 实测：群聊会话移动端顶部被一条部分滚出视口的发出消息气泡（蓝色 206×50）盖住群名「回龙窝胶片会」。
    // 这是「滚动容器裁切丢失」的可见症状之一；本规则先兜住顶部标题可读性。
    (function checkHeaderOccluded() {
      (function walkSiblings(node, ox, oy) {
        var kids = node.children || [];
        for (var i = 0; i < kids.length; i++) {
          var T = kids[i];
          if (T.type !== 'TEXT') continue;
          var tstr = String(T.characters || '').trim();
          if (!tstr) continue;
          var fs = typeof T.fontSize === 'number' ? T.fontSize : 0;
          if (fs < 18) continue;
          var tx = ox + (T.x || 0), ty = oy + (T.y || 0);
          var tw = T.width || 0, th = T.height || 0;
          if (ty + th / 2 > 130) continue;
          for (var j = i + 1; j < kids.length; j++) {
            var B = kids[j];
            if (B.type !== 'RECTANGLE') continue;
            if ((B.fills || []).length !== 1 || B.fills[0].type !== 'SOLID') continue;
            var op = (B.fills[0].opacity === undefined ? 1 : B.fills[0].opacity) * (typeof B.opacity === 'number' ? B.opacity : 1);
            if (op < 0.5) continue;
            var rad = typeof B.cornerRadius === 'number' ? B.cornerRadius : 0;
            if (rad < 8) continue;
            var bx = ox + (B.x || 0), by = oy + (B.y || 0), bw = B.width || 0, bh = B.height || 0;
            if (bw >= (fr.width || 0) - 4 && bh >= (fr.height || 0) - 4) continue; // 全屏背景不算遮挡
            var ix = Math.max(0, Math.min(tx + tw, bx + bw) - Math.max(tx, bx));
            var iy = Math.max(0, Math.min(ty + th, by + bh) - Math.max(ty, by));
            var ta = tw * th;
            if (ta > 0 && ix * iy > 0.2 * ta) {
              violations.push({
                rule: 'header-title-occluded', page: page.name, screen: screenName, nodeId: B.id,
                text: tstr.slice(0, 14), textNodeId: T.id, fontSize: round1(fs),
                rectW: Math.round(bw), rectH: Math.round(bh), coverage: Math.round(ix * iy / ta * 100) / 100,
                hint: '顶部标题「' + tstr.slice(0, 10) + '」被后序实底形状（' + Math.round(bw) + '×' + Math.round(bh) +
                      '，' + Math.round(op * 100) + '%）遮盖 —— 清理该覆盖形状，或把它裁切到不遮挡标题的位置'
              });
              break;
            }
          }
        }
        for (var q = 0; q < kids.length; q++) {
          var k = kids[q];
          if (k.type === 'FRAME' || k.type === 'GROUP' || k.type === 'COMPONENT' || k.type === 'INSTANCE') walkSiblings(k, ox + (k.x || 0), oy + (k.y || 0));
        }
      })(fr, 0, 0);
    })();

    // C23 同坐标重复头像帧：同一父节点下出现 ≥2 个位置重合（|dx|<=1 且 |dy|<=1）、边长 16..60 的
    // FRAME/INSTANCE，且都含 IMAGE 填充子节点（头像图像层）→ 违规（每个重复组报后续节点）。
    // 实测：瞬间详情桌面端吸底评论条处，滚动内容里的评论头像帧被重复生成并排在白条之后，戳出白条 8px。
    (function checkDuplicateAvatars() {
      function hasImageChild(n) {
        var ks = n.children || [];
        for (var i = 0; i < ks.length; i++) {
          var k = ks[i];
          if (k.type === 'RECTANGLE') {
            var fs = k.fills || [];
            for (var fi = 0; fi < fs.length; fi++) if (fs[fi].type === 'IMAGE') return true;
          }
          if ((k.type === 'FRAME' || k.type === 'GROUP' || k.type === 'INSTANCE') && hasImageChild(k)) return true;
        }
        return false;
      }
      (function walkSiblings(node, ox, oy) {
        var kids = node.children || [];
        for (var i = 0; i < kids.length; i++) {
          var A = kids[i];
          if (A.type !== 'FRAME' && A.type !== 'INSTANCE') continue;
          var aw = A.width || 0, ah = A.height || 0;
          if (aw < 16 || ah < 16 || aw > 60 || ah > 60) continue;
          if (!hasImageChild(A)) continue;
          var ax = ox + (A.x || 0), ay = oy + (A.y || 0);
          for (var j = i + 1; j < kids.length; j++) {
            var B = kids[j];
            if (B.type !== 'FRAME' && B.type !== 'INSTANCE') continue;
            var bw = B.width || 0, bh = B.height || 0;
            if (bw < 16 || bh < 16 || bw > 60 || bh > 60) continue;
            if (!hasImageChild(B)) continue;
            var bx = ox + (B.x || 0), by = oy + (B.y || 0);
            if (Math.abs(ax - bx) <= 1 && Math.abs(ay - by) <= 1) {
              violations.push({
                rule: 'duplicate-avatar-frame', page: page.name, screen: screenName, nodeId: B.id,
                firstNodeId: A.id, x: round1(bx), y: round1(by), w: Math.round(bw), h: Math.round(bh),
                hint: '同一坐标出现重复头像帧（' + A.id + ' 与 ' + B.id + '）；常为滚动内容头像被重复生成并盖到吸底栏上，应删除重复残片'
              });
            }
          }
        }
        for (var q = 0; q < kids.length; q++) {
          var k = kids[q];
          if (k.type === 'FRAME' || k.type === 'GROUP' || k.type === 'COMPONENT' || k.type === 'INSTANCE') walkSiblings(k, ox + (k.x || 0), oy + (k.y || 0));
        }
      })(fr, 0, 0);
    })();
  }

  for (var wi2 = 0; wi2 < pageRadiusBad.length; wi2++) warnings.push(pageRadiusBad[wi2]);

  // C7 同一可见外径的头像出现多种首字字号 → 警告（列出非众数的那部分）
  for (var dkey in pageInitial) {
    var list = pageInitial[dkey];
    if (list.length < 2) continue;
    var fcount = {};
    for (var fi3 = 0; fi3 < list.length; fi3++) fcount[list[fi3].fs] = (fcount[list[fi3].fs] || 0) + 1;
    var modeFs = null, modeN = 0;
    for (var k2 in fcount) if (fcount[k2] > modeN) { modeN = fcount[k2]; modeFs = parseFloat(k2); }
    for (var li = 0; li < list.length; li++) {
      if (Math.abs(list[li].fs - modeFs) > 0.01) {
        warnings.push({
          rule: 'avatar-initial-size-mixed', page: page.name, screen: list[li].screen,
          nodeId: list[li].nodeId, diameter: parseInt(dkey, 10), fontSize: list[li].fs,
          modeFontSize: modeFs, text: list[li].text,
          hint: '同一可见外径 ' + dkey + 'px 的头像首字有多种字号（众数 ' + modeFs + '）；建议统一到 max(14, 外径×0.42) 档位值'
        });
      }
    }
  }

  // 近邻双轨：同端内两个都常用（各 >2 个真头像）且**可见外径**相差 ≤2px —— 真双轨。
  // 只报一次（按档位对），避免同档几十个节点刷屏。
  // 注意：口径为可见外径，故「34 内容框 + 36 描边环」不再被误判成 34/36 双轨。
  var diamKeys = [];
  for (var pk in pageDiam) diamKeys.push(parseInt(pk, 10));
  diamKeys.sort(function (a, b) { return a - b; });
  for (var di = 0; di + 1 < diamKeys.length; di++) {
    var d1 = diamKeys[di], d2 = diamKeys[di + 1];
    if (d2 - d1 > 2) continue;
    if (pageDiam[d1] <= 2 || pageDiam[d2] <= 2) continue;
    warnings.push({
      rule: 'avatar-diameter-near-neighbor', page: page.name, screen: '(本端整体)',
      nodeId: '', diameter: d1, diameter2: d2,
      count1: pageDiam[d1], count2: pageDiam[d2],
      hint: '同端内 ' + d1 + 'px 与 ' + d2 + 'px 两档真头像都常用（可见外径相差仅 ' + (d2 - d1) + 'px）；建议并为一档'
    });
  }

  for (var ci = 0; ci < pageCircles.length; ci++) {
    var c = pageCircles[ci];
    // 只报「稀少且与常用档相邻（≤2px）」的直径：
    // 64/88 这类单例角色（个人主页大头像）是设计意图，不应报警
    var nearCommon = false;
    for (var dk in pageDiam) {
      if (parseInt(dk, 10) !== c.d && pageDiam[dk] > 2 && Math.abs(parseInt(dk, 10) - c.d) <= 2) nearCommon = true;
    }
    if ((pageDiam[c.d] || 0) <= 2 && nearCommon) {
      warnings.push({
        rule: 'avatar-diameter-outlier', page: page.name, screen: c.screen, nodeId: c.nodeId,
        diameter: c.d, sameSizeInPage: pageDiam[c.d],
        hint: '该可见外径在本端仅出现 ≤2 次，属近邻双轨或漏改值；建议并入相邻档位'
      });
    }
  }

  // 页头标题基线（两种形态，别混为一谈）：
  //   · integrated 内容内页头（hub/列表页）：移动端紧凑档 18、平板及以上 20 ——
  //     PageHeader 的 variant="integrated" 标题**不随 titleSize 变**（见 PageHeader.test.ts），
  //     页面清单与 frontend 里 variant="integrated" 的用法逐条对齐；
  //   · 其余页面（default / floating 变体）：20px（三端统一基线）。
  for (var pt = 0; pt < pageTitles.length; pt++) {
    var route = routeOf(pageTitles[pt].screen);
    var integrated = isIntegratedRoute(route);
    var expectFs = integrated && String(page.name).slice(0, 2) === '02' ? 18 : 20;
    if (Math.abs(pageTitles[pt].fs - expectFs) > 0.01) {
      violations.push({
        rule: 'title-size-off-baseline', page: page.name, screen: pageTitles[pt].screen,
        nodeId: pageTitles[pt].nodeId, fontSize: round1(pageTitles[pt].fs),
        expected: expectFs, text: pageTitles[pt].text, route: route,
        hint: (integrated ? 'integrated 内容内页头（移动端紧凑档）应为 18px' : '页头标题应为 20px（三端统一）') +
          '，当前 ' + round1(pageTitles[pt].fs)
      });
    }
  }

  // 同变体内比较众数：integrated（内容内页头）与 default（大标题页）是两种形态，
  // 混在一起比会得到「混档」假象（移动端 integrated=18 与 default=20 本就不同）。
  var groups = {};
  for (var gi = 0; gi < pageTitles.length; gi++) {
    var gkey = isIntegratedRoute(routeOf(pageTitles[gi].screen)) ? 'integrated' : 'default';
    if (!groups[gkey]) groups[gkey] = [];
    groups[gkey].push(pageTitles[gi]);
  }
  for (var gk in groups) {
    var list2 = groups[gk];
    if (list2.length <= 3) continue;
    var fcount2 = {};
    for (var fi4 = 0; fi4 < list2.length; fi4++) fcount2[list2[fi4].fs] = (fcount2[list2[fi4].fs] || 0) + 1;
    var modeFs2 = null, modeN2 = 0;
    for (var key2 in fcount2) if (fcount2[key2] > modeN2) { modeN2 = fcount2[key2]; modeFs2 = parseFloat(key2); }
    for (var tj2 = 0; tj2 < list2.length; tj2++) {
      if (Math.abs(list2[tj2].fs - modeFs2) > 0.01) {
        warnings.push({
          rule: 'title-size-mixed', page: page.name, screen: list2[tj2].screen,
          nodeId: list2[tj2].nodeId, fontSize: round1(list2[tj2].fs),
          modeFontSize: modeFs2, variant: gk, text: list2[tj2].text,
          hint: '本端 ' + gk + ' 页头标题众数为 ' + modeFs2 + '，该屏为 ' + round1(list2[tj2].fs)
        });
      }
    }
  }
}

var byRule = { violations: {}, warnings: {} };
for (var vi = 0; vi < violations.length; vi++) byRule.violations[violations[vi].rule] = (byRule.violations[violations[vi].rule] || 0) + 1;
for (var wj = 0; wj < warnings.length; wj++) byRule.warnings[warnings[wj].rule] = (byRule.warnings[warnings[wj].rule] || 0) + 1;

// 报告裁剪：按规则分组，每条规则最多留 5 个样本，避免单一规则刷屏淹没其它规则
function sampleByRule(list, perRule) {
  var seen = {}, out = [];
  for (var i = 0; i < list.length; i++) {
    var r = list[i].rule || 'unknown';
    seen[r] = (seen[r] || 0) + 1;
    if (seen[r] <= perRule) out.push(list[i]);
  }
  return out;
}

return {
  summary: { pages: stats.pages, screens: stats.screens, texts: stats.texts, circles: stats.circles, rects: stats.rects, icons: stats.icons, contrastChecked: stats.contrastChecked,
             violations: violations.length, warnings: warnings.length,
             pass: violations.length === 0, byRule: byRule },
  violations: sampleByRule(violations, 10),
  warnings: sampleByRule(warnings, 5)
};
