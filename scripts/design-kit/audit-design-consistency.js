// ============================================================================
// audit-design-consistency.js —— 设计一致性门禁（只读）
//
// 覆盖四类「不成体系」的问题（形状类缺陷由 audit-figma-design / audit-*-over-text 管）：
//   C1 字号 / C2 头像离群(警告) / C3 圆角离群(警告) / C4 页头标题混档(警告) / C5 最小字号(<10) / C6 头像首字(<14)
//   C7 首字混档(警告) / C8 头像内底错径 / C9 首字比例 / C10-C11 描边宽/透明度 / C12-C13 投影几何/透明度
//   C14 行高 / C15 字重 / C16 字距 / C17 描边盒内容贴边 / C18 图标尺寸 / C19 图标框带实底 / C20 容器底盖内容
//   C21 透明度 / C22 标题被遮挡 / C23 重复头像帧 / C24 实底文字对比度 / C25 中文字族 / C26 文本溢出承托盒
//   C27 可见空卡片 / C28 分节标题被卡片遮挡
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
// 头像首字下限 14px（三端一致）
var AVATAR_INITIAL_MIN_PX = 14;
// 头像首字比例：首字 = max(下限 14, 直径 x 0.42)（与三端实现同口径）
var AVATAR_INITIAL_RATIO = 0.42;
// 头像外圈探测容差：同心 +2 视为「描边环」，可见外径 = 内容框 + 2
var AVATAR_RING_DELTA = 2;
var AVATAR_CENTER_TOL = 1.5;
// UI 描边宽度刻度 1/1.5/2/3（VECTOR 图标描边不属此列）
var STROKE_WIDTH_SCALE = [1, 1.5, 2, 3];
// 1px UI 描边已知透明度档（既有例外冻结，只拦新增刻度外值）
var STROKE_OPACITY_KNOWN = [0.05, 0.06, 0.07, 0.08, 0.14, 0.16, 0.18, 0.22, 0.24, 0.25, 0.28, 0.32, 1];

// 投影刻度：raised-sm/md/lg + glow-sm；key = 'blur|offsetX,offsetY'
var SHADOW_SCALE = {
  '3|0,1': 'raised-sm',
  '8|0,2': 'raised-md',
  '16|0,6': 'raised-lg',
  '2|0,1': 'glow-sm'
};
// 投影透明度已知档（elevation/glow 体系）
var SHADOW_ALPHA_KNOWN = [0.03, 0.05, 0.08, 0.12, 0.14, 0.15, 0.18, 0.22, 0.26, 0.28, 0.32, 1];
// 行高已知档：Tailwind v4 默认行高 + 单行 leading-none + 头像内单字等比缩放；只拦新增刻度外值。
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
// 头像内单字按「框尺寸|字号」等比行高（视觉占位，与正文行高体系解耦）。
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
// 字重刻度：Regular/Medium/SemiBold/Bold（不登记 Light/Black）
var FONT_WEIGHT_SCALE = {
  'Regular': 400,
  'Medium': 500,
  'Semi Bold': 600, 'Demi Bold': 600,
  'Bold': 700
};
// 字距刻度 em：前端自定义 eyebrow .14/label .12/field .08/title -.01/display -.02 + Tailwind tight/wider 档。
var TRACKING_SCALE_EM = [
  -0.025, -0.02, -0.01, 0, 0.025, 0.05, 0.08, 0.12, 0.14
];
// 图标尺寸刻度 14..48 + 已知档（12/25/28/38/40）；只判纯矢量图标框（详见 audit §4.12）
var ICON_SIZE_SCALE = [12, 14, 16, 18, 20, 22, 24, 25, 28, 32, 38, 40, 48];
// 节点透明度刻度：--cst-opacity-* + watermark .08（容差 ±0.006）
var OPACITY_SCALE = [0, 0.08, 0.13, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.84, 0.9, 0.95, 1];
// 场景专属投影（有对应 token、非通用刻度）登记为已知例外：状态点光晕/徽标轻投影/地图图钉/侧向浮层/编辑资料大卡。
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
// 圆形判定：cornerRadius>=100 或 ≈ 半边长；integrated 页头路由清单（与 frontend 对齐）
var INTEGRATED_ROUTES = [
  '/nearby', '/nearby/groups', '/nearby/moments', '/nearby/people',
  '/me/moments', '/me/groups', '/me/shares', '/me/relationships', '/me/reports', '/me/edit',
  '/settings', '/search', '/admin'
  // /me 三端基线均为 20，不列入本清单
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
// UI 描边框只算 RECTANGLE/FRAME/ELLIPSE/COMPONENT/INSTANCE（VECTOR 随图标缩放不算）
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
// C19 带实底图标框：同 C18 口径但带 SOLID 填充（SVG 残留白底/水印白块，不计 visible）；非方形图钉豁免。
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
// 真头像 = 圆内含首字占位文本（状态点/装饰环不计，避免污染直径档位）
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
    var frAbs = null;
    try { var fbb = fr.absoluteBoundingBox; if (fbb) frAbs = { x: fbb.x, y: fbb.y }; } catch (e0) {}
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
                if (ka > 0.01) contrastShapes.push({ id: k.id, x: vx0, y: vy0, w: vx1 - vx0, h: vy1 - vy0, rgb: [kf0.color.r, kf0.color.g, kf0.color.b], a: ka, opaque: ka >= 0.99, rad: typeof k.cornerRadius === 'number' ? k.cornerRadius : 0 });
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
            // C26 文本溢出：字形墨迹不得超出紧邻下方圆角承托形状边界 >2px
            if (k.visible !== false && frAbs) {
              var rb = null;
              try { rb = k.absoluteRenderBounds; } catch (e1) {}
              var tx0 = rb && rb.width > 0 ? rb.x - frAbs.x : ax, ty0 = rb && rb.height > 0 ? rb.y - frAbs.y : ay;
              var tx1 = tx0 + (rb && rb.width > 0 ? rb.width : kwv), ty1 = ty0 + (rb && rb.height > 0 ? rb.height : khv);
              if (clip) { tx0 = Math.max(tx0, clip.x0); ty0 = Math.max(ty0, clip.y0); tx1 = Math.min(tx1, clip.x1); ty1 = Math.min(ty1, clip.y1); }
              if (tx1 > tx0 && ty1 > ty0) {
                var ocx = tx0 + (tx1 - tx0) / 2, ocy = ty0 + (ty1 - ty0) / 2;
                for (var oxi = contrastShapes.length - 1; oxi >= 0; oxi--) {
                  var osh = contrastShapes[oxi];
                  if (osh.w >= (fr.width || 0) - 4 && osh.h >= (fr.height || 0) - 4) continue;
                  if (!(osh.rad >= 4)) continue;
                  var oin = ocx >= osh.x && ocx <= osh.x + osh.w && ocy >= osh.y && ocy <= osh.y + osh.h;
                  var oovW = Math.max(0, Math.min(tx1, osh.x + osh.w) - Math.max(tx0, osh.x));
                  var oovH = Math.max(0, Math.min(ty1, osh.y + osh.h) - Math.max(ty0, osh.y));
                  var oov = (tx1 - tx0) * (ty1 - ty0) > 0 ? (oovW * oovH) / ((tx1 - tx0) * (ty1 - ty0)) : 0;
                  if (!oin && oov < 0.6) continue;
                  if (osh.unknown) break;
                  var oL = osh.x - tx0, oR = tx1 - (osh.x + osh.w), oT = osh.y - ty0, oB = ty1 - (osh.y + osh.h);
                  var oM = Math.max(oL, oR, oT, oB);
                  if (oM > 2) violations.push({ rule: 'text-overflows-backplate', page: page.name, screen: screenName, nodeId: k.id,
                    text: s.slice(0, 14), overflowPx: Math.round(oM * 10) / 10, side: oM === oR ? 'right' : oM === oL ? 'left' : oM === oB ? 'bottom' : 'top',
                    ink: [Math.round(tx0), Math.round(ty0), Math.round(tx1), Math.round(ty1)], backplateId: osh.id, backplate: [Math.round(osh.x), Math.round(osh.y), Math.round(osh.x + osh.w), Math.round(osh.y + osh.h)],
                    hint: '字形超出承托 ' + Math.round(oM * 10) / 10 + 'px；应约束宽度并截断' });
                  break;
                }
              }
            }
            // C24 实底文字对比度：仅量不透明文字 × 单个不透明 SOLID 实底（tint/图/渐变跳过）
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
                  var inC = tcx >= sh.x && tcx <= sh.x + sh.w && tcy >= sh.y && tcy <= sh.y + sh.h;
                  var ovW = Math.max(0, Math.min(tvx1, sh.x + sh.w) - Math.max(tvx0, sh.x));
                  var ovH = Math.max(0, Math.min(tvy1, sh.y + sh.h) - Math.max(tvy0, sh.y));
                  if (!inC && (tw0 * th0 <= 0 || (ovW * ovH) / (tw0 * th0) < 0.6)) continue;
                  if (sh.unknown || !sh.opaque) break;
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
                      hint: '实底对比度 ' + Math.round(crv * 100) / 100 + ':1 < ' + needCr });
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
                hint: '字号 < 10px 最小字号'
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
                  hint: '字距 em 不在刻度（' + TRACKING_SCALE_EM.join('/') + '）'
                });
              }
            }
            // C14 行高档位：行高须在该字号已知档内（见 LINE_HEIGHT_KNOWN）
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
            // 页头标题：y<160 字号>=15 且文案与屏名首段相关（含分词任一词命中）
            if (ay < 160 && fs && fs >= 15 && seg && isTitleLike(s, seg)) {
              pageTitles.push({ fs: fs, text: s.slice(0, 10), nodeId: k.id, screen: screenName, ay: round1(ay) });
            }
          }
        }
        // C10/C11 UI 描边刻度（独立分支：带描边圆仍走 isCircle 分支）
        if (isUIStrokeShape(k)) {
          // C12 投影刻度：豁免空投影槽（全 0）与零模糊扩距（radius=0 & spread>0，模拟描边）
          var fx = k.effects || [];
          for (var shi = 0; shi < fx.length; shi++) {
            var se = fx[shi];
            if (se.type !== 'DROP_SHADOW') continue;
            if (se.visible === false) continue;
            // radius/spread/offset 可能是 mixed 符号，无法判定刻度时跳过 → 跳过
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
                hint: '投影几何不在刻度（raised-sm/md/lg、glow-sm）'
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
                hint: 'UI 描边宽度不在刻度（1/1.5/2/3）'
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
            // 可见外径：存在同心 +2 描边环时 = 内容框 + 2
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
                hint: '头像内底(' + bc.d + ') ≠ 内容框(' + d + ')'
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
                    hint: '头像首字 < 14px 可读下限'
                  });
                }
                // C9 首字必须 = max(下限, floor(0.42 x 可见外径))
                var expectFs = Math.max(AVATAR_INITIAL_MIN_PX, Math.floor(AVATAR_INITIAL_RATIO * tier + 0.001));
                if (Math.abs(cfs - expectFs) > 0.01) {
                  violations.push({
                    rule: 'avatar-initial-off-ratio', page: page.name, screen: screenName, nodeId: ct.id,
                    diameter: tier, fontSize: round1(cfs), expected: expectFs, text: cstr.slice(0, 8),
                    hint: '头像首字应为 ' + expectFs + 'px（当前 ' + round1(cfs) + 'px）'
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
              hint: '圆角不在刻度（4..28）'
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
              hint: 'opacity ' + oq + ' 不在透明度刻度（' + OPACITY_SCALE.join('/') + '）上'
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

    // C17 描边方盒内容贴边：四边描边方角盒（r<=4）内文字距盒边 <=2px
    // C27 可见空卡片：屏内圆角 SOLID 卡片（r>=12、140..500×120..420、op>=0.5）无文字/图片
    (function checkEmptyCard() {
      var cs = [], ts = [], is = [];
      (function wE(n, ox, oy) {
        var ks = n.children; if (!ks) return;
        for (var i = 0; i < ks.length; i++) {
          var k = ks[i], ax = ox + (k.x || 0), ay = oy + (k.y || 0), w = k.width || 0, h = k.height || 0;
          if (k.visible !== false) {
            if (k.type === 'TEXT' && String(k.characters || '').trim()) ts.push([ax, ay, w, h]);
            else if (k.fills && k.fills.length && k.fills[0].visible !== false) {
              var f = k.fills[0];
              if (f.type === 'IMAGE' || f.type.indexOf('GRADIENT') === 0) { if (!(w >= (fr.width || 0) - 4 && h >= (fr.height || 0) - 4)) is.push([ax, ay, w, h]); }
              else if (f.type === 'SOLID' && f.color) {
                var rr = typeof k.cornerRadius === 'number' ? k.cornerRadius : 0, op = (f.opacity === undefined ? 1 : f.opacity) * (typeof k.opacity === 'number' ? k.opacity : 1);
                if (rr >= 12 && w >= 140 && w <= 500 && h >= 120 && h <= 420 && op >= 0.5 && ax >= -1 && ay >= -1 && ax + w <= (fr.width || 0) + 1 && ay + h <= (fr.height || 0) + 1) cs.push([k.id, ax, ay, w, h]);
              }
            }
          }
          if (k.children) wE(k, ax, ay);
        }
      })(fr, 0, 0);
      for (var ci = 0; ci < cs.length; ci++) {
        var c = cs[ci], ratio = c[3] / c[4]; if (ratio > 2.2 || ratio < 0.45) continue;
        var has = false;
        for (var ti = 0; ti < ts.length && !has; ti++) { var t = ts[ti]; if (t[0] + t[2] / 2 >= c[1] && t[0] + t[2] / 2 <= c[1] + c[3] && t[1] + t[3] / 2 >= c[2] && t[1] + t[3] / 2 <= c[2] + c[4]) has = true; }
        for (var ii = 0; ii < is.length && !has; ii++) { var im = is[ii]; var ix = Math.max(0, Math.min(c[1] + c[3], im[0] + im[2]) - Math.max(c[1], im[0])); var iy = Math.max(0, Math.min(c[2] + c[4], im[1] + im[3]) - Math.max(c[2], im[1])); if (ix * iy > 0.25 * c[3] * c[4]) has = true; }
        if (!has) violations.push({ rule: 'empty-card-visible', page: page.name, screen: screenName, nodeId: c[0], hint: '可见圆角卡片无文字/图片；应补内容或删除并同步计数' });
      }
    })();

    // C28 分节标题被圆角卡片行内覆盖 >20%
    (function checkSectionHeadingCovered() {
      var hs = [], ts = [], seq = 0;
      (function wC(n, ox, oy) {
        var ks = n.children; if (!ks) return;
        for (var i = 0; i < ks.length; i++) {
          var k = ks[i], ax = ox + (k.x || 0), ay = oy + (k.y || 0), w = k.width || 0, h = k.height || 0, sq = seq++;
          if (k.visible !== false) {
            if (k.type === 'TEXT' && String(k.characters || '').trim()) {
              var fs = typeof k.fontSize === 'number' ? k.fontSize : 0;
              if (fs >= 14 && fs <= 20) ts.push({ seq: sq, id: k.id, ch: String(k.characters).slice(0, 12), x: ax, y: ay, w: w, h: h });
            } else if ((k.type === 'RECTANGLE' || k.type === 'FRAME' || k.type === 'INSTANCE' || k.type === 'COMPONENT') && k.fills && k.fills.length && k.fills[0].visible !== false && k.fills[0].type === 'SOLID' && k.fills[0].color) {
              var r = typeof k.cornerRadius === 'number' ? k.cornerRadius : 0, op = (k.fills[0].opacity === undefined ? 1 : k.fills[0].opacity) * (typeof k.opacity === 'number' ? k.opacity : 1);
              if (r >= 12 && w >= 120 && h >= 100 && op >= 0.5 && !(w >= (fr.width || 0) - 4 && h >= (fr.height || 0) - 4)) hs.push({ seq: sq, id: k.id, x: ax, y: ay, w: w, h: h });
            }
          }
          if (k.children) wC(k, ax, ay);
        }
      })(fr, 0, 0);
      for (var ti = 0; ti < ts.length; ti++) {
        var t = ts[ti], ta = t.w * t.h; if (ta <= 0) continue;
        for (var si = 0; si < hs.length; si++) {
          var s = hs[si]; if (s.seq <= t.seq || !(s.y > t.y + 2 && s.y < t.y + t.h - 2)) continue;
          var ix = Math.max(0, Math.min(t.x + t.w, s.x + s.w) - Math.max(t.x, s.x)), iy = Math.min(t.y + t.h, s.y + s.h) - s.y;
          if (ix * iy > 0.2 * ta) {
            violations.push({ rule: 'section-heading-occluded', page: page.name, screen: screenName, nodeId: t.id, text: t.ch, cardId: s.id, hint: '分节标题被卡片遮挡；修正纵向排布' });
            break;
          }
        }
      }
    })();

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

    // C20 容器底盖内容：后序圆角实底矩形盖住同父前序文字（len>=2 中心落入）→ 违规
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

    // C22 页头标题被遮挡：顶部 y<=130、字号>=18 标题被后序圆角实底形状（不透明>=0.5 r>=8 非全屏）覆盖 >20%。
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

    // C23 同坐标重复头像帧：同父同坐标(±1)、边长 16..60、均含 IMAGE 的 FRAME 对 → 违规（报后序节点）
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
                hint: '同坐标重复头像帧（' + A.id + '/' + B.id + '）；应删除后序残片'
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
          hint: dkey + 'px 头像首字混档（众数 ' + modeFs + '）；统一到 max(14, 外径×0.42)'
        });
      }
    }
  }

  // 近邻双轨：两端各 >2 真头像且可见外径差 ≤2px，按档位对只报一次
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
      hint: '两档真头像都常用（' + d1 + '/' + d2 + '）；建议并为一档'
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

  // 页头标题基线：integrated 内容内页头移动 18/平板+ 20（不随 titleSize 变）；其余 20px。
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

  // 同变体内比较众数（integrated=18 与 default=20 本就是两种形态）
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
