// ============================================================================
// 通用 Design Kit — Figma 插件运行时（由 build-figma-plugin.mjs 打包进 code.js）
// 依赖全局 SPEC：{ meta, config, variables, svgDict, imageDict, gradientDict, shadowDict, screens }
// ============================================================================
var CONFIG = (typeof SPEC !== 'undefined' && SPEC.config) || {};
var BRAND_NAME = CONFIG.brandName || 'HotSpot';
var COLLECTION_NAME = CONFIG.collectionName || 'HotSpot Tokens';
var FAMILY_LATIN = CONFIG.latinFont || 'Inter';
// 插件沙盒（云端 use_figma / 本地插件运行时）加载不到系统字体 PingFang SC，
// CJK 统一用可加载且与设计稿其它中文一致的 Noto Sans SC（或经 SPEC.config.cjkFont 自定义）
var FAMILY_CJK = CONFIG.cjkFont || 'Noto Sans SC';

var _fontsLoaded = {};
var _varMap = null;
var _collection = null;
var _modeIds = {};

function log(msg) {
  try { figma.notify(msg); } catch (e) {}
}

function hexToRgb(hex) {
  if (!hex || hex.charAt(0) !== '#') return { r: 0, g: 0, b: 0 };
  return {
    r: parseInt(hex.slice(1, 3), 16) / 255,
    g: parseInt(hex.slice(3, 5), 16) / 255,
    b: parseInt(hex.slice(5, 7), 16) / 255
  };
}

function parseColorValue(value) {
  var parts = String(value).split('|');
  var c = hexToRgb(parts[0]);
  var a = parts.length > 1 ? parseFloat(parts[1]) : 1;
  return { r: c.r, g: c.g, b: c.b, a: isNaN(a) ? 1 : a };
}

function getOrCreateCollection() {
  try {
    var collections = figma.variables.getLocalVariableCollections();
    for (var i = 0; i < collections.length; i++) if (collections[i].name === COLLECTION_NAME) return collections[i];
    return figma.variables.createVariableCollection(COLLECTION_NAME);
  } catch (e) {
    console.warn('getOrCreateCollection failed:', e);
    return null;
  }
}

function ensureModes() {
  _collection = getOrCreateCollection();
  if (!_collection) return;
  var modes = SPEC.meta.modes;
  var existing = {};
  for (var i = 0; i < _collection.modes.length; i++) existing[_collection.modes[i].name] = _collection.modes[i].modeId;
  var firstMode = _collection.modes[0];
  if (firstMode && !existing[modes[0]]) {
    try {
      _collection.renameMode(firstMode.modeId, modes[0]);
      existing[modes[0]] = firstMode.modeId;
    } catch (e) {}
  }
  for (var j = 0; j < modes.length; j++) {
    var mName = modes[j];
    if (!existing[mName]) {
      try {
        existing[mName] = _collection.addMode(mName);
      } catch (err) {
        // Plan limit: Free/Drafts allows 1 mode, Student/Pro allows 4 modes, Org allows 40.
        console.warn('Mode limit reached for ' + mName + ':', err && err.message ? err.message : err);
      }
    }
    if (existing[mName]) {
      _modeIds[mName] = existing[mName];
    }
  }
}

function ensureVariables() {
  if (!_collection) return;
  var all = [];
  try { all = figma.variables.getLocalVariables('COLOR'); } catch (e) {}
  var byName = {};
  for (var i = 0; i < all.length; i++) {
    if (all[i].variableCollectionId === _collection.id) byName[all[i].name] = all[i];
  }
  _varMap = {};
  for (var k = 0; k < SPEC.variables.length; k++) {
    var def = SPEC.variables[k];
    var variable = byName[def.name];
    if (!variable) {
      try {
        variable = figma.variables.createVariable(def.name, _collection, 'COLOR');
      } catch (e) {
        continue;
      }
    }
    for (var m = 0; m < SPEC.meta.modes.length; m++) {
      var mode = SPEC.meta.modes[m];
      var mId = _modeIds[mode];
      if (!mId) continue;
      var value = def.values[mode];
      if (value === undefined) continue;
      try {
        variable.setValueForMode(mId, parseColorValue(value));
      } catch (e) {}
    }
    _varMap[def.name] = variable;
  }
  // 中性徽标底 token（设计系统原缺，见 docs/figma-change-log.md 对应节）：#888888 原为
  // svgColorHex 兜底色、只出现在 BadgeBg 底并按已知例外保留未绑定；SPEC.variables 无此名，
  // 故在此按模式补建并写入 _varMap。取值：vibrant-light 原样 #888888；三个 dark 模式
  // 统一提亮冷灰蓝 #9aa3ad（与 vibrant-dark 次级文字 #a3b1c4 同色相、深底可见，且深于
  // forest/inkwash-dark 的浅色次级文字）；forest/inkwash 浅色模式用 #8d8f88（分别与
  // forest 次级文字 #354b3d 的绿灰、inkwash 次级文字 #5d594f 的暖灰同色相去饱和）。
  // normalizeUnboundColors 的近色映射 '#888888'→'surface-badge-neutral' 与其本地变量
  // 回查据此绑定，画布侧后续运行同一映射即可绑到本变量。
  var badgeVariable = byName['surface-badge-neutral'];
  if (!badgeVariable) {
    try {
      badgeVariable = figma.variables.createVariable('surface-badge-neutral', _collection, 'COLOR');
    } catch (e) {
      badgeVariable = null;
    }
  }
  if (badgeVariable) {
    for (var bm = 0; bm < SPEC.meta.modes.length; bm++) {
      var bMode = SPEC.meta.modes[bm];
      var bModeId = _modeIds[bMode];
      if (!bModeId) continue;
      var bHex;
      if (bMode === 'vibrant-light') bHex = '#888888';
      else if (/-dark$/.test(bMode)) bHex = '#9aa3ad';
      else if (bMode.indexOf('forest-') === 0 || bMode.indexOf('inkwash-') === 0) bHex = '#8d8f88';
      else bHex = '#888888';
      try {
        badgeVariable.setValueForMode(bModeId, parseColorValue(bHex));
      } catch (e) {}
    }
    _varMap['surface-badge-neutral'] = badgeVariable;
  }
}

function tokenColor(name, alpha) {
  var a = alpha === undefined ? 1 : alpha;
  if (name && name.charAt(0) === '#') return { color: hexToRgb(name), variable: null, alpha: a };
  var variable = _varMap ? _varMap[name] : null;
  var hex = (SPEC.tokenColors && SPEC.tokenColors[name]) || (SPEC.fallbacks && SPEC.fallbacks[name]) || '#888888';
  var rgb = hexToRgb(hex);
  if (!variable) {
    return { color: { r: rgb.r, g: rgb.g, b: rgb.b }, variable: null, alpha: a };
  }
  return { color: { r: rgb.r, g: rgb.g, b: rgb.b }, variable: variable, alpha: a };
}

function solidPaint(name, alpha) {
  var rec = tokenColor(name, alpha);
  var paint = { type: 'SOLID', color: rec.color, opacity: rec.alpha };
  if (rec.variable) {
    try { paint = figma.variables.setBoundVariableForPaint(paint, 'color', rec.variable); } catch (e) {}
  }
  return paint;
}

function gradientTransformForAngle(angle) {
  var rad = (angle || 180) * Math.PI / 180;
  var cos = Math.cos(rad);
  var sin = Math.sin(rad);
  return [
    [cos, sin, 0.5 - 0.5 * cos - 0.5 * sin],
    [-sin, cos, 0.5 + 0.5 * sin - 0.5 * cos]
  ];
}

function gradientPaint(grad) {
  var stops = [];
  for (var i = 0; i < grad.stops.length; i++) {
    var s = grad.stops[i];
    var rec = tokenColor(s.c, s.a);
    stops.push({ position: s.p, color: { r: rec.color.r, g: rec.color.g, b: rec.color.b, a: rec.alpha } });
  }
  if (grad.type === 'radial') {
    return { type: 'GRADIENT_RADIAL', gradientTransform: [[1, 0, 0], [0, 1, 0]], gradientStops: stops };
  }
  return { type: 'GRADIENT_LINEAR', gradientTransform: gradientTransformForAngle(grad.angle), gradientStops: stops };
}

function fillsFor(n) {
  var fills = [];
  if (n.f) fills.push(solidPaint(n.f, n.fa));
  if (n.g !== undefined && SPEC.gradientDict[n.g]) fills.push(gradientPaint(SPEC.gradientDict[n.g]));
  return fills;
}

function effectsFor(shadowId) {
  var effects = [];
  if (shadowId === undefined) return effects;
  var list = SPEC.shadowDict[shadowId];
  if (!list) return effects;
  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    var rec = tokenColor(s.c, s.a);
    effects.push({
      type: 'DROP_SHADOW',
      color: { r: rec.color.r, g: rec.color.g, b: rec.color.b, a: rec.alpha },
      offset: { x: s.x, y: s.y },
      radius: s.blur,
      spread: s.spread,
      visible: true,
      blendMode: 'NORMAL'
    });
  }
  return effects;
}

function applyCommon(node, n) {
  var fills = fillsFor(n);
  node.fills = fills;
  if (n.bd) {
    node.strokes = [solidPaint(n.bd[1], n.bd[2])];
    node.strokeWeight = n.bd[0];
    try { node.strokeAlign = 'INSIDE'; } catch (e) {}
    // 单边边框（如 Web border-t）：把未出现的边 stroke 权重置 0，避免整圈画成四边描边
    // —— 否则 border-t 的容器会变成闭合盒，贴边内容看起来「顶着边框」（如管理后台-举报页脚）。
    if (n.bs && String(n.bs).length < 4) {
      try {
        var bs = String(n.bs);
        node.strokeTopWeight = bs.indexOf('t') >= 0 ? n.bd[0] : 0;
        node.strokeRightWeight = bs.indexOf('r') >= 0 ? n.bd[0] : 0;
        node.strokeBottomWeight = bs.indexOf('b') >= 0 ? n.bd[0] : 0;
        node.strokeLeftWeight = bs.indexOf('l') >= 0 ? n.bd[0] : 0;
      } catch (e) {}
    }
  }
  if (n.sh !== undefined) node.effects = effectsFor(n.sh);
  if (n.o !== undefined) node.opacity = n.o;
}

function weightStyle(weight, family) {
  if (weight >= 700) return 'Bold';
  // Noto Sans SC 没有 SemiBold，600 档退到 Medium；其它字族保持 SemiBold
  if (weight >= 600) return family === 'Noto Sans SC' ? 'Medium' : 'SemiBold';
  if (weight >= 500) return 'Medium';
  return 'Regular';
}

async function loadFont(family, style) {
  var key = family + '|' + style;
  if (_fontsLoaded[key]) return _fontsLoaded[key];

  // 1. Try requested font
  try {
    await figma.loadFontAsync({ family: family, style: style });
    _fontsLoaded[key] = { family: family, style: style };
    return _fontsLoaded[key];
  } catch (e1) {}

  // 2. Fallback to Regular style of same family
  if (style !== 'Regular') {
    try {
      await figma.loadFontAsync({ family: family, style: 'Regular' });
      _fontsLoaded[key] = { family: family, style: 'Regular' };
      return _fontsLoaded[key];
    } catch (e2) {}
  }

  // 3. Fallback to Inter Regular (guaranteed in Figma)
  try {
    await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
    _fontsLoaded[key] = { family: 'Inter', style: 'Regular' };
    return _fontsLoaded[key];
  } catch (e3) {}

  // 4. Fallback to Roboto Regular
  try {
    await figma.loadFontAsync({ family: 'Roboto', style: 'Regular' });
    _fontsLoaded[key] = { family: 'Roboto', style: 'Regular' };
    return _fontsLoaded[key];
  } catch (e4) {}

  return { family: 'Inter', style: 'Regular' };
}

async function safeSetCurrentPage(page) {
  if (!page) return;
  try {
    if (typeof figma.setCurrentPageAsync === 'function') {
      await figma.setCurrentPageAsync(page);
    } else {
      figma.currentPage = page;
    }
  } catch (e) {
    try { figma.currentPage = page; } catch (err) {}
  }
}

function getOrCreatePage(name) {
  var pages = figma.root.children;
  for (var i = 0; i < pages.length; i++) if (pages[i].name === name) return pages[i];
  // If the sole existing page is empty and named default, rename and reuse it
  if (pages.length === 1 && (pages[0].name === 'Page 1' || pages[0].name === '页面 1') && pages[0].children.length === 0) {
    pages[0].name = name;
    return pages[0];
  }
  try {
    var page = figma.createPage();
    page.name = name;
    return page;
  } catch (e) {
    // If plan limits (e.g. 3-page limit on Free plan) block new page creation, fallback to current page
    console.warn('Cannot create page ' + name + ' (plan limit):', e.message);
    return figma.currentPage || pages[0];
  }
}

async function clearPage(page) {
  if (!page) return;
  try {
    if (typeof page.loadAsync === 'function') {
      await page.loadAsync();
    }
  } catch (e) {}
  var children = page.children ? page.children.slice() : [];
  for (var i = 0; i < children.length; i++) {
    try { children[i].remove(); } catch (e) {}
  }
}

function addSwatch(parent, x, y, name, colorName, size) {
  var rect = figma.createRectangle();
  rect.x = x; rect.y = y;
  rect.resize(size, size);
  rect.cornerRadius = 8;
  rect.fills = [solidPaint(colorName, 1)];
  parent.appendChild(rect);
  return rect;
}

// ---------- 文本与节点 ----------
async function addText(parent, opts) {
  var family = (opts.cjk || /[\u4e00-\u9fff]/.test(String(opts.text))) ? FAMILY_CJK : FAMILY_LATIN;
  var font = await loadFont(family, weightStyle(opts.weight || 400, family));
  var text = figma.createText();
  parent.appendChild(text);
  text.fontName = font;
  text.fontSize = opts.size || 14;
  text.characters = String(opts.text);
  if (opts.lineHeight) text.lineHeight = { unit: 'PIXELS', value: opts.lineHeight };
  if (opts.letterSpacing) text.letterSpacing = { unit: 'PIXELS', value: opts.letterSpacing };
  if (opts.align === 'center') text.textAlignHorizontal = 'CENTER';
  else if (opts.align === 'right') text.textAlignHorizontal = 'RIGHT';

  var isMultiLine = (opts.text && opts.text.indexOf('\n') !== -1) || (opts.h && opts.h > (opts.size || 14) * 2.2);

  if (!isMultiLine) {
    // 单行文本/短文本/数字徽标/按钮标签：启用完全自适应，杜绝排版引擎导致的异常折行与基线漂移
    text.textAutoResize = 'WIDTH_AND_HEIGHT';
    if (opts.align === 'center' && opts.w > text.width) {
      text.x = opts.x + (opts.w - text.width) / 2;
    } else {
      text.x = opts.x;
    }
    if (opts.h && opts.h > text.height && (opts.align === 'center' || opts.isBadge)) {
      text.y = opts.y + (opts.h - text.height) / 2;
    } else {
      text.y = opts.y;
    }
  } else {
    // 多行段落：宽度限制在安全边界内，高度自适应换行
    text.textAutoResize = 'HEIGHT';
    // 页面级多行文案（如设计规范页的动效说明）没有父容器宽度约束：默认按 1600 版心，
    // 否则环境默认 390 会让 x 偏右的段落可用宽度被压到 24px、整段变成竖排单字。
    var parentDefaultW = (parent && parent.type === 'PAGE') ? 1600 : 390;
    var maxAllowedW = Math.max(24, (opts.parentW || parentDefaultW) - opts.x - 16);
    var finalW = Math.min(Math.max(1, opts.w), maxAllowedW);
    text.resize(finalW, Math.max(1, opts.h));
    text.x = opts.x;
    text.y = opts.y;
  }
  if (opts.color) {
    var paint = solidPaint(opts.color, opts.alpha === undefined ? 1 : opts.alpha);
    text.fills = [paint];
  }
  if (opts.opacity !== undefined) text.opacity = opts.opacity;
  return text;
}

var B64CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function b64ToBytes(b64) {
  var clean = String(b64).replace(/[^A-Za-z0-9+/=]/g, '');
  var len = clean.length;
  var bytes = [];
  var i = 0;
  while (i < len) {
    var c1 = B64CHARS.indexOf(clean.charAt(i++));
    var c2 = B64CHARS.indexOf(clean.charAt(i++));
    var c3 = B64CHARS.indexOf(clean.charAt(i++));
    var c4 = B64CHARS.indexOf(clean.charAt(i++));
    var n1 = (c1 << 2) | (c2 >> 4);
    var n2 = ((c2 & 15) << 4) | (c3 >> 2);
    var n3 = ((c3 & 3) << 6) | c4;
    bytes.push(n1 & 255);
    if (c3 !== -1 && c3 !== 64) bytes.push(n2 & 255);
    if (c4 !== -1 && c4 !== 64) bytes.push(n3 & 255);
  }
  return new Uint8Array(bytes);
}

function applyRadius(node, radius) {
  if (!radius) return;
  if (typeof radius === 'number') {
    node.cornerRadius = radius;
    return;
  }
  if (Array.isArray(radius)) {
    if (radius.length === 1) {
      node.cornerRadius = radius[0];
      return;
    }
    var tl = radius[0] || 0;
    var tr = radius[1] !== undefined ? radius[1] : tl;
    var br = radius[2] !== undefined ? radius[2] : tl;
    var bl = radius[3] !== undefined ? radius[3] : tr;
    if (tl === tr && tr === br && br === bl) {
      node.cornerRadius = tl;
    } else {
      try {
        node.topLeftRadius = tl;
        node.topRightRadius = tr;
        node.bottomRightRadius = br;
        node.bottomLeftRadius = bl;
      } catch (e) {
        node.cornerRadius = tl;
      }
    }
  }
}

function createClipFrame(parent, cl, cache) {
  var key = cl.join(',');
  if (cache[key]) return cache[key];
  var frame = figma.createFrame();
  parent.appendChild(frame);
  frame.x = cl[0]; frame.y = cl[1];
  frame.resize(cl[2], cl[3]);
  frame.fills = [];
  frame.clipsContent = true;
  if (cl[4] || cl[5] || cl[6] || cl[7]) {
    applyRadius(frame, [cl[4] || 0, cl[5] || 0, cl[6] || 0, cl[7] || 0]);
  }
  cache[key] = frame;
  return frame;
}

function svgColorHex(name) {
  if (!name) return null;
  if (name.charAt(0) === '#') return name;
  var hex = SPEC.tokenColors && SPEC.tokenColors[name];
  return hex || null;
}

function bindVectorColors(node, tokenName, alpha) {
  if (!tokenName || tokenName.charAt(0) === '#') return;
  var variable = _varMap ? _varMap[tokenName] : null;
  if (!variable) return;
  var all = node.findAll(function () { return true; });
  for (var i = 0; i < all.length; i++) {
    var child = all[i];
    if (child.fills && child.fills.length) {
      var nextFills = [];
      for (var f = 0; f < child.fills.length; f++) {
        var paint = child.fills[f];
        if (paint.type === 'SOLID') {
          try { paint = figma.variables.setBoundVariableForPaint(paint, 'color', variable); } catch (e) {}
        }
        nextFills.push(paint);
      }
      child.fills = nextFills;
    }
    if (child.strokes && child.strokes.length) {
      var nextStrokes = [];
      for (var s = 0; s < child.strokes.length; s++) {
        var stroke = child.strokes[s];
        if (stroke.type === 'SOLID') {
          try { stroke = figma.variables.setBoundVariableForPaint(stroke, 'color', variable); } catch (e) {}
        }
        nextStrokes.push(stroke);
      }
      child.strokes = nextStrokes;
    }
  }
}

async function addNode(parent, n, clipCache, screen) {
  var target = parent;
  var tx = n.x;
  var ty = n.y;
  if (n.cl) {
    var wrap = createClipFrame(parent, n.cl, clipCache);
    target = wrap;
    tx = n.x - n.cl[0];
    ty = n.y - n.cl[1];
  }
  if (n.t === 'r') {
    var rect = figma.createRectangle();
    target.appendChild(rect);
    rect.resize(n.w, n.h);
    rect.x = tx; rect.y = ty;
    if (n.r) applyRadius(rect, n.r);
    applyCommon(rect, n);
    // 节点级显式变量模式（C44 设置页主题预览色点：展示其它主题时固定目标档，不随当前模式漂移）
    if (n.vm) {
      try { rect.setExplicitVariableModeForCollection(_collection, _modeIds[n.vm]); } catch (e) {}
    }
    return;
  }
  if (n.t === 't') {
    var isBadge = !!(n.f || n.g !== undefined || n.bd);
    if (isBadge) {
      var bgRect = figma.createRectangle();
      target.appendChild(bgRect);
      bgRect.name = 'BadgeBg';
      bgRect.resize(Math.max(1, n.w), Math.max(1, n.h));
      bgRect.x = tx; bgRect.y = ty;
      if (n.r) applyRadius(bgRect, n.r);
      applyCommon(bgRect, n);
    }
    var renderX = tx;
    var renderW = n.w;
    var textAlign = n.al || (isBadge ? 'center' : 'left');

    // 针对未被组件排布器捕获但仍有同行紧邻图标的后备避让
    if (!n._reconciled && screen && screen.nodes) {
      for (var ni = 0; ni < screen.nodes.length; ni++) {
        var other = screen.nodes[ni];
        if (other !== n && other.t === 'v' && Math.abs(other.x - n.x) < 4 && Math.abs(other.y - n.y) < 6) {
          var shift = (other.w || 16) + 5;
          renderX += shift;
          renderW = Math.max(1, renderW - shift);
          textAlign = 'left';
          break;
        }
      }
    }

    await addText(target, {
      x: renderX, y: ty, w: renderW, h: n.h, text: n.tx, size: n.s, weight: n.fw,
      lineHeight: n.lh || undefined, letterSpacing: n.ls || undefined,
      align: textAlign, color: n.c, alpha: n.ca, cjk: !!n.cj, opacity: n.o,
      isBadge: isBadge,
      parentW: screen ? screen.w : 390
    });
    return;
  }
  if (n.t === 'i') {
    var image = SPEC.imageDict[n.im];
    var box = figma.createRectangle();
    target.appendChild(box);
    box.resize(n.w, n.h);
    box.x = tx; box.y = ty;
    if (n.r) applyRadius(box, n.r);
    if (image && image.data) {
      try {
        var raw = String(image.data).split(',');
        var bytes = b64ToBytes(raw[raw.length - 1]);
        var figmaImage = figma.createImage(bytes);
        box.fills = [{ type: 'IMAGE', imageHash: figmaImage.hash, scaleMode: n.fit === 'contain' ? 'FIT' : 'FILL' }];
      } catch (e) {
        box.fills = [solidPaint('surface-subtle', 1)];
      }
    } else {
      box.fills = [solidPaint('surface-subtle', 1)];
    }
    if (n.o !== undefined) box.opacity = n.o;
    return;
  }
  if (n.t === 'v') {
    var svg = SPEC.svgDict[n.sv];
    if (!svg) return;
    var hex = svgColorHex(n.c) || '#888888';
    var prepared = svg.split('currentColor').join(hex);
    var vector;
    try { vector = figma.createNodeFromSvg(prepared); } catch (e) { return; }
    target.appendChild(vector);
    vector.resize(Math.max(1, n.w), Math.max(1, n.h));
    vector.x = tx; vector.y = ty;
    if (n.c) bindVectorColors(vector, n.c, n.ca === undefined ? 1 : n.ca);
    // 应用 CSS opacity：extract-dom 为任何元素记录了 opacity（如 opacity-watermark 0.08 /
    // opacity-emphasis 0.8 / opacity-subtle 0.4）；text/image/rect 都应用了 n.o，唯独 svg 图标漏了——
    // 导致画布上水印图标、已读双勾、淡色空态图标全部以 100% 不透明度渲染。
    if (n.o !== undefined) vector.opacity = n.o;
    return;
  }
  if (n.t === 'c') {
    var placeholder = figma.createRectangle();
    target.appendChild(placeholder);
    placeholder.resize(n.w, n.h);
    placeholder.x = tx; placeholder.y = ty;
    placeholder.fills = [solidPaint('surface-subtle', 1)];
    if (n.r) applyRadius(placeholder, n.r);
    return;
  }
}

async function addStatusBar(frame, isDark) {
  var bar = figma.createFrame();
  bar.name = 'System / Status Bar (iOS)';
  bar.resize(390, 44);
  bar.x = 0; bar.y = 0;
  bar.fills = [];
  frame.appendChild(bar);

  var timeText = figma.createText();
  var font = await loadFont(FAMILY_LATIN, 'Bold');
  timeText.fontName = font;
  timeText.fontSize = 15;
  timeText.characters = '9:41';
  timeText.textAutoResize = 'WIDTH_AND_HEIGHT';
  timeText.x = 28; timeText.y = 12;
  timeText.fills = [solidPaint(isDark ? 'content-inverse' : 'text-primary', 1)];
  bar.appendChild(timeText);

  var iconGroup = figma.createFrame();
  iconGroup.name = 'Status Icons';
  iconGroup.resize(68, 14);
  iconGroup.x = 390 - 28 - 68; iconGroup.y = 15;
  iconGroup.fills = [];
  bar.appendChild(iconGroup);

  var iconColor = solidPaint(isDark ? 'content-inverse' : 'text-primary', 1);

  for (var b = 0; b < 4; b++) {
    var barH = 4 + b * 2.5;
    var cBar = figma.createRectangle();
    cBar.resize(3, barH);
    cBar.x = b * 4.5;
    cBar.y = 12 - barH;
    cBar.cornerRadius = 1;
    cBar.fills = [iconColor];
    iconGroup.appendChild(cBar);
  }

  var battBody = figma.createRectangle();
  battBody.resize(22, 11);
  battBody.x = 42; battBody.y = 1.5;
  battBody.cornerRadius = 3;
  battBody.strokes = [iconColor];
  battBody.strokeWeight = 1;
  battBody.fills = [];
  iconGroup.appendChild(battBody);

  var battFill = figma.createRectangle();
  battFill.resize(16, 7);
  battFill.x = 44; battFill.y = 3.5;
  battFill.cornerRadius = 1.5;
  battFill.fills = [iconColor];
  iconGroup.appendChild(battFill);

  var battCap = figma.createRectangle();
  battCap.resize(1.5, 4);
  battCap.x = 65; battCap.y = 5;
  battCap.cornerRadius = 1;
  battCap.fills = [iconColor];
  iconGroup.appendChild(battCap);

  return bar;
}

function addHomeIndicator(frame, isDark) {
  var home = figma.createFrame();
  home.name = 'System / Home Indicator (iOS)';
  home.resize(390, 34);
  home.x = 0; home.y = 810;
  home.fills = [];
  frame.appendChild(home);

  var bar = figma.createRectangle();
  bar.resize(134, 5);
  bar.cornerRadius = 2.5;
  bar.x = (390 - 134) / 2;
  bar.y = 20;
  bar.fills = [solidPaint(isDark ? 'content-inverse' : 'text-primary', isDark ? 0.8 : 0.85)];
  home.appendChild(bar);
  return home;
}

function getNodeLayerWeight(node, screenW, screenH) {
  var explicitZ = node.z || 0;
  if (explicitZ > 0) return explicitZ;

  var x = node.x || 0;
  var y = node.y || 0;
  var w = node.w || 0;
  var h = node.h || 0;

  // 1. 顶部悬浮操作栏（返回圆形按钮、关闭按钮、右上角药丸按钮）：置顶 (权重 50)
  if (y <= 50 && w <= 48 && h <= 48) {
    return 50;
  }
  if (y <= 50 && x >= (screenW - 100) && w <= 96) {
    return 50;
  }

  // 2. 底部悬浮栏（TabBar、评论输入框）：置顶 (权重 40)
  if (y >= (screenH - 100) && (w >= screenW * 0.7 || node.tx === '写下你的评论...')) {
    return 40;
  }
  // 底部栏内的元素：权重 45
  if (y >= (screenH - 95)) {
    return 45;
  }

  // 3. 顶部大图 / 封面图 / 全屏背景：沉底 (权重 -10 / -20)，绝不遮挡 Header 和操作浮层
  if ((node.t === 'i' || node.im !== undefined || node.t === 'c') && (w >= screenW * 0.8 && y <= 50)) {
    return -10;
  }
  if (node.t === 'r' && w >= screenW * 0.9 && h >= screenH * 0.8) {
    return -20;
  }

  return 0;
}

function reconcileScreenNodes(nodes, screen) {
  if (!nodes || !nodes.length) return nodes;
  var screenW = screen.w || 390;
  var screenH = screen.h || 844;

  // 1. 识别顶栏灵动岛（PageIsland / DynamicIsland）容器
  var islandBg = null;
  for (var i = 0; i < nodes.length; i++) {
    var n = nodes[i];
    if (n.t === 'r' && n.y <= 40 && n.h >= 30 && n.h <= 48 && n.w >= 180 && n.w <= 550 && n.r) {
      if (Math.abs((n.x + n.w / 2) - screenW / 2) < 220) {
        islandBg = n;
        break;
      }
    }
  }

  // 2. 识别所有复合按钮与操作胶囊（无论是灵动岛内、卡片内还是页面上）
  for (var i = 0; i < nodes.length; i++) {
    var bg = nodes[i];
    if (bg.t === 'r' && bg.w >= 36 && bg.w <= 280 && bg.h >= 20 && bg.h <= 54 && (bg.f || bg.bd) && bg.r) {
      var isInsideIsland = islandBg && (bg.x >= islandBg.x - 4 && bg.x + bg.w <= islandBg.x + islandBg.w + 4 && bg.y >= islandBg.y - 4 && bg.y + bg.h <= islandBg.y + islandBg.h + 4);

      // A. 灵动岛内部按钮微调（如“返回概览”等次级操作按钮）：
      // 灵动岛自身高 34~36px，内部按钮高度规范应为 26px，上下留 4~5px 呼吸边距，圆角强制 pill
      if (isInsideIsland && bg.h >= 28) {
        bg.h = 26;
        bg.y = islandBg.y + (islandBg.h - bg.h) / 2;
        bg.r = [9999, 9999, 9999, 9999];
      }

      // 寻找落在该按钮内部的子元素：矢量图标 (v) 与文本 (t)
      var childIcons = [];
      var childTexts = [];
      for (var j = 0; j < nodes.length; j++) {
        var child = nodes[j];
        if (child === bg) continue;
        if (child.x >= bg.x - 4 && child.x + child.w <= bg.x + bg.w + 6 &&
            child.y >= bg.y - 4 && child.y + child.h <= bg.y + bg.h + 6) {
          if (child.t === 'v' && child.w <= 24 && child.h <= 24) {
            childIcons.push(child);
          } else if (child.t === 't' && child.tx) {
            childTexts.push(child);
          }
        }
      }

      // B. 图文混排按钮排布（彻底根治“图标和文字重叠”，如“编辑资料”、“设置”、“关注”等）：
      if (childIcons.length === 1 && childTexts.length === 1) {
        var icon = childIcons[0];
        var text = childTexts[0];
        var charCount = String(text.tx).trim().length;
        var approxTextW = text.w || (charCount * (text.s || 12) * 1.05);
        if (text.cj && text.s) approxTextW = Math.max(approxTextW, charCount * text.s);

        var iconW = icon.w || 14;
        var gap = 5;
        var contentW = iconW + gap + approxTextW;

        var startX = bg.x + Math.max(4, (bg.w - contentW) / 2);
        icon.x = startX;
        icon.y = bg.y + (bg.h - icon.h) / 2;

        text.x = startX + iconW + gap;
        text.y = bg.y + (bg.h - text.h) / 2;
        text.al = 'left';
        text._reconciled = true;
      } else if (childIcons.length === 0 && childTexts.length === 1) {
        // C. 纯文本微胶囊按钮（如“返回概览”）：
        var text = childTexts[0];
        text.y = bg.y + (bg.h - text.h) / 2;
        text.al = 'center';
      }
    }
  }

  // 3. 全局 Badge / 状态标签的“语义色纠偏”与“严格几何居中”
  for (var k = 0; k < nodes.length; k++) {
    var node = nodes[k];
    if (node.t === 't' && node.tx) {
      var tx = String(node.tx).trim();
      var isSingleShort = tx.length <= 8 && tx.indexOf('\n') === -1;
      var isBadge = (node.f && node.r && node.w <= 90 && node.h <= 30);

      if (!isBadge && isSingleShort && node.w <= 90 && node.h <= 30) {
        for (var b = 0; b < nodes.length; b++) {
          var rect = nodes[b];
          if (rect.t === 'r' && rect.r && Math.abs(rect.x - node.x) < 8 && Math.abs(rect.y - node.y) < 8 &&
              rect.w <= 100 && rect.h <= 32) {
            node.x = rect.x + (rect.w - node.w) / 2;
            node.y = rect.y + (rect.h - node.h) / 2;
            node.al = 'center';
            node._reconciled = true;
            break;
          }
        }
      }

      if (isBadge) {
        if (tx === '正常' || tx === '在线' || tx === '互相关注' || tx === '已认证' || tx === '已解决' || tx === '已开通') {
          if (node.f === 'surface-subtle' || !node.f || node.f.indexOf('subtle') >= 0) {
            node.f = 'status-online-bg';
            node.c = 'text-status-online-on-soft';
            node.fa = 1;
          }
        } else if (tx === '已封禁' || tx === '封禁' || tx === '已屏蔽' || tx === '严重' || tx === '失败') {
          node.f = 'danger-bg';
          node.c = 'text-status-danger-on-soft';
          node.fa = 1;
        } else if (tx.indexOf('待') >= 0 || tx === '中等' || tx === '审核中') {
          node.f = 'status-warning-bg';
          node.c = 'text-status-warning-on-soft';
          node.fa = 1;
        }
        node.al = 'center';
      }

      // 4. 数字徽标与断行防挤压（举一反三，如“举报 16”、“消息 99+”）
      if (/\d+/.test(tx) && tx.length <= 12 && tx.indexOf('\n') === -1) {
        var minRequiredW = (tx.length * (node.s || 12) * 1.15) + 12;
        if (node.w < minRequiredW) {
          node.w = minRequiredW;
        }
      }
    }
  }

  return nodes;
}

async function buildScreen(parent, screen, x, y) {
  var inset = SAFE_TOP[screen.device] || 0;
  var frame = figma.createFrame();
  parent.appendChild(frame);
  frame.name = screen.title + '  ·  ' + screen.route;
  frame.x = x; frame.y = y;
  frame.resize(screen.w, screen.h + inset);
  frame.clipsContent = true;
  frame.fills = [solidPaint('surface-page', 1)];
  var clipCache = {};

  // 全局复合组件与排版协调优化（按钮图文排布、灵动岛微胶囊尺寸、Badge 语义色与居中）
  var reconciledNodes = reconcileScreenNodes((screen.nodes || []).slice(), screen);

  // 智能深度排序：底层大图/背景优先绘制，内容居中，返回按钮、TabBar、悬浮栏最后置顶绘制！
  var sortedNodes = reconciledNodes.sort(function (a, b) {
    var wa = getNodeLayerWeight(a, screen.w, screen.h);
    var wb = getNodeLayerWeight(b, screen.w, screen.h);
    return wa - wb;
  });

  for (var i = 0; i < sortedNodes.length; i++) {
    await addNode(frame, sortedNodes[i], clipCache, screen);
    if (i % 120 === 119) await new Promise(function (r) { setTimeout(r, 0); });
  }

  // 移动端挂载系统 Safe Area 视觉标杆（遵循准则 §7 去系统化与无菌化，严禁侵入 9:41 状态栏，仅保留底部 Home Indicator）
  if (screen.device === 'mobile') {
    var isDarkHeader = false;
    for (var n = 0; n < sortedNodes.length; n++) {
      var item = sortedNodes[n];
      if ((item.t === 'i' || item.im !== undefined) && item.y <= 10 && item.h >= 200) {
        isDarkHeader = true;
        break;
      }
    }
    await addHomeIndicator(frame, isDarkHeader);
  }

  try { if (inset > 0) applySafeTopInset(frame, screen.w, screen.h, inset); } catch (e) {}
  try { filterDebugText(frame); } catch (e) {}
  try { await centerBoxedLabels(frame); } catch (e) {}
  try { await alignRowLabels(frame); } catch (e) {}
  try { centerNarrowPillClusters(frame); } catch (e) {}
  try { lowerHeaderBackdrops(frame); } catch (e) {}
  try { clampPillsInsideCards(frame); } catch (e) {}
  try { centerIconTextGroups(frame); } catch (e) {}
  try { normalizeRowTextInset(frame); } catch (e) {}
  try { insetBoxedText(frame); } catch (e) {}
  try { await centerAvatarInitials(frame); } catch (e) {}
  try { alignHeaderAxis(frame); } catch (e) {}
  try { alignNavItems(frame); } catch (e) {}
  try { alignRowBaselines(frame); } catch (e) {}
  try { normalizeUnboundColors(frame); } catch (e) {}
  try { applySafeBottomInset(frame, screen.device); } catch (e) {}
  try { normalizeCardTextInsets(frame); } catch (e) {}
  try { await clampCardText(frame); } catch (e) {}
  try { insetCornerText(frame); } catch (e) {}
  try { solidifyTranslucentPills(frame); } catch (e) {}
  try { await alignAdminTableRows(frame); } catch (e) {}
  try { await unifyRowVa(frame); } catch (e) {}
  try { alignBrandRow(frame, screen.device); } catch (e) {}
  return frame;
}

// 容器内文字左内缩：表格单元格/表单行里，抓取到的文字盒常常贴住同高背景矩形的左缘（L≈0），
// 视觉上是文字顶着卡片/行边。左对齐且字形还放得下时，右移 10px；固定宽文本框同步收窄 20px。
function insetBoxedText(root) {
  var texts = [];
  try { texts = root.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false && n.height >= 10 && n.height <= 60 && String(n.characters || '').indexOf('\n') < 0 && n.textAlignHorizontal !== 'CENTER' && n.textAlignHorizontal !== 'RIGHT'; }); } catch (e) { return; }
  for (var i = 0; i < texts.length; i++) {
    var t = texts[i];
    var par = t.parent;
    if (!par || !par.children) continue;
    var rb = null;
    try { rb = t.absoluteRenderBounds; } catch (e) {}
    var glyphW = rb ? rb.width : t.width;
    for (var k = 0; k < par.children.length; k++) {
      var s = par.children[k];
      if (s === t || s.type !== 'RECTANGLE' || s.visible === false) continue;
      if (typeof s.width !== 'number' || typeof s.height !== 'number') continue;
      if (Math.abs(s.height - t.height) > 2) continue;
      var leftGap = t.x - s.x;
      if (leftGap > 6 || leftGap < -1) continue;
      if (t.y < s.y - 2 || t.y + t.height > s.y + s.height + 2) continue;
      if (s.width > 640) continue;
      if (glyphW > s.width - 24) continue;
      try {
        t.x = t.x + 10;
        if (t.textAutoResize === 'NONE' && t.width > s.width - 12) t.resize(Math.max(20, s.width - 20), t.height);
      } catch (e) {}
      break;
    }
  }
}
// 胶囊内缩：抓取到的圆角胶囊偶尔会越过卡片右缘 1~5px（DOM 盒与卡宽测量差），
// 视觉上是标签压出卡片外。这里把它推回卡片内缘 8px，并同步平移胶囊里的文字。
function clampPillsInsideCards(root) {
  var pills = [];
  try { pills = root.findAll(function (n) { return n.type === 'RECTANGLE' && n.visible !== false && typeof n.cornerRadius === 'number' && n.cornerRadius >= 8 && n.height >= 16 && n.height <= 44 && n.width >= 24 && n.width <= 260; }); } catch (e) { return; }
  for (var i = 0; i < pills.length; i++) {
    var p = pills[i];
    var card = p.parent;
    var guard = 0;
    while (card && card.type !== 'PAGE' && guard < 4) {
      if (card.type === 'FRAME' && card.width >= p.width + 40 && card.height >= p.height + 20) break;
      card = card.parent; guard++;
    }
    if (!card || card.type === 'PAGE' || typeof card.width !== 'number') continue;
    var limit = card.width - 8;
    var right = p.x + p.width;
    var delta = right - limit;
    if (delta <= 0.5 || delta > 40) continue;
    try {
      var kids = card.children || [];
      var box = { l: p.x, r: p.x + p.width, t: p.y, b: p.y + p.height };
      p.x = p.x - delta;
      for (var k = 0; k < kids.length; k++) {
        var t = kids[k];
        if (t.type !== 'TEXT' || t.visible === false) continue;
        var cx = t.x + t.width / 2, cy = t.y + t.height / 2;
        if (cx < box.l - 2 || cx > box.r + 2 || cy < box.t - 2 || cy > box.b + 2) continue;
        t.x = t.x - delta;
      }
    } catch (e) {}
  }
}
// 顶部整幅实底矩形沉底：抓取顺序会把页头背景/氛围底排到文字之后，导出时把品牌字、
// 分段控件、页标题整片盖住（首页 HotSpot + 为你推荐/正在关注 就是这么消失的）。
// 规则：宽≈画板宽、y<220、高 40~320、不透明纯色、且几何上盖住更早的文字/图标 → 移到最底层。
function lowerHeaderBackdrops(frame) {
  var kids = frame.children ? frame.children.slice() : [];
  for (var i = 0; i < kids.length; i++) {
    var r = kids[i];
    if (r.type !== 'RECTANGLE' || r.visible === false) continue;
    if (typeof r.width !== 'number' || r.width < frame.width - 2) continue;
    if (typeof r.y !== 'number' || r.y < 0 || r.y > 220 || r.height > 320 || r.height < 40) continue;
    var fl = (r.fills || [])[0];
    if (!fl || fl.type !== 'SOLID' || (fl.opacity !== undefined && fl.opacity < 0.95)) continue;
    var covers = false;
    for (var j = 0; j < i; j++) {
      var c = kids[j];
      if (c.type !== 'TEXT' && c.type !== 'FRAME' && c.type !== 'VECTOR') continue;
      var cy = c.y + c.height / 2, cx = c.x + c.width / 2;
      if (cy < r.y || cy > r.y + r.height || cx < r.x || cx > r.x + r.width) continue;
      covers = true; break;
    }
    if (covers) { try { frame.insertChild(0, r); } catch (e) {} }
  }
}
// 顶部安全区：设计稿规范画板 = 抓取视口高度 + 状态栏 inset（移动 47 / 平板 24），
// 内容整体下移、状态栏区由页面背景铺满，避免标题压进系统状态栏。
var SAFE_TOP = { mobile: 47, tablet: 24, desktop: 0 };

function applySafeTopInset(frame, w, srcH, inset) {
  var kids = frame.children.slice();
  for (var i = 0; i < kids.length; i++) {
    var c = kids[i];
    var isFullBleed = Math.abs(c.x) < 2 && Math.abs(c.y) < 2 &&
      c.width >= w - 2 && c.height >= srcH - 2;
    if (isFullBleed) {
      try { c.resize(w, srcH + inset); } catch (e) {}
      c.y = 0;
    } else {
      c.y = c.y + inset;
    }
  }
}

// 同行标签垂直对齐：同一行里只要有一个标签已经是 CENTER（或带胶囊底），其余等高标签也置 CENTER。
// 场景：「发布 / 喜欢 / 收藏」这类筛选行，只有激活项有胶囊底，非激活项若保持 TOP 就会高出 5~6px。
async function alignRowLabels(frame) {
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false && n.height >= 18 && n.height <= 44; }); } catch (e) { return; }
  if (!texts.length) return;
  var rows = [];
  for (var i = 0; i < texts.length; i++) {
    var t = texts[i];
    if (String(t.characters || '').indexOf('\n') >= 0) continue;
    var cy = t.y + t.height / 2;
    var row = null;
    for (var r = 0; r < rows.length; r++) if (Math.abs(rows[r].cy - cy) <= 2 && Math.abs(rows[r].h - t.height) <= 2) { row = rows[r]; break; }
    if (!row) { row = { cy: cy, h: t.height, items: [] }; rows.push(row); }
    row.items.push(t);
  }
  for (var q = 0; q < rows.length; q++) {
    var items = rows[q].items;
    if (items.length < 2) continue;
    var hasCenter = false;
    for (var c = 0; c < items.length; c++) if (items[c].textAlignVertical === 'CENTER') hasCenter = true;
    if (!hasCenter) continue;
    for (var d = 0; d < items.length; d++) {
      if (items[d].textAlignVertical === 'CENTER') continue;
      try { if (items[d].fontName && typeof items[d].fontName === 'object') { await figma.loadFontAsync(items[d].fontName); } items[d].textAlignVertical = 'CENTER'; } catch (e) { try { items[d].textAlignVertical = 'CENTER'; } catch (e2) {} }
    }
  }
}

// 胶囊内「标签 + 计数」整体居中：窄胶囊（≤140）里有多段文字时，按**字形联合包围盒**中心对齐胶囊中心。
// 关键：文字盒通常比字形宽（例如「发布」盒 66、字形 21），用盒中心算会得出「已居中」的假象，
// 实际是标签居中、数字被甩到右边，整体偏右 5px 左右——必须用 absoluteRenderBounds 取字形。
function centerNarrowPillClusters(frame) {
  var pills = [];
  try { pills = frame.findAll(function (n) { return n.type === 'RECTANGLE' && n.visible !== false && typeof n.cornerRadius === 'number' && n.cornerRadius >= 10 && n.height >= 18 && n.height <= 44 && n.width >= 40 && n.width <= 140; }); } catch (e) { return; }
  if (!pills.length) return;
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { return; }
  // 字形盒只算一次（每屏上千个文本，按胶囊逐个算会退化成 O(胶囊×文本) 的渲染查询）
  var boxes = [];
  for (var i = 0; i < texts.length; i++) {
    var t = texts[i];
    var g = null;
    try { var rb = t.absoluteRenderBounds; if (rb && rb.width > 0) g = { x: rb.x, y: rb.y, w: rb.width, h: rb.height }; } catch (e) {}
    if (!g) { var ab = t.absoluteBoundingBox; if (ab) g = { x: ab.x, y: ab.y, w: ab.width, h: ab.height }; }
    if (g) boxes.push({ t: t, g: g });
  }
  for (var pi = 0; pi < pills.length; pi++) {
    var p = pills[pi];
    var pb = null;
    try { pb = p.absoluteBoundingBox; } catch (e) {}
    if (!pb) continue;
    var inside = [];
    for (var bi = 0; bi < boxes.length; bi++) {
      var b = boxes[bi].g;
      var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (cx < pb.x - 2 || cx > pb.x + pb.width + 2 || cy < pb.y - 2 || cy > pb.y + pb.height + 2) continue;
      if (b.h > pb.height || b.w > pb.width * 0.95) continue;
      inside.push(boxes[bi]);
    }
    if (inside.length < 2) continue;
    var minX = Infinity, maxX = -Infinity;
    for (var k = 0; k < inside.length; k++) { minX = Math.min(minX, inside[k].g.x); maxX = Math.max(maxX, inside[k].g.x + inside[k].g.w); }
    if (maxX - minX > pb.width * 0.9) continue;
    var delta = (minX + maxX) / 2 - (pb.x + pb.width / 2);
    if (Math.abs(delta) <= 1) continue;
    for (var m = 0; m < inside.length; m++) { try { inside[m].t.x = inside[m].t.x - delta; } catch (e) {} }
  }
}

// 行内标签垂直居中：浏览器用 line-height 让字形在胶囊/单元格里天然居中；
// Figma 文本默认 TOP 对齐，直接画出来会顶在上沿（「发布 / 喜欢 / 收藏」筛选胶囊、
// 后台表格表头「标题 / 级别」这类 18~44 高的行内标签最明显）。
async function centerBoxedLabels(frame) {
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { return; }
  for (var i = 0; i < texts.length; i++) {
    var t = texts[i];
    if (t.textAlignVertical === 'CENTER') continue;
    if (t.height < 18 || t.height > 44) continue;
    if (String(t.characters || '').indexOf('\n') >= 0) continue;
    var parent = t.parent;
    if (!parent || !parent.children) continue;
    var kids = parent.children;
    var coveredByImage = false;
    for (var k = 0; k < kids.length; k++) {
      var kk = kids[k];
      if (kk === t || kk.type !== 'RECTANGLE') continue;
      var hasImg = false;
      var kf = kk.fills || [];
      for (var fi = 0; fi < kf.length; fi++) if (kf[fi].type === 'IMAGE') hasImg = true;
      if (!hasImg) continue;
      if (kk.x <= t.x + 1 && kk.y <= t.y + 1 && kk.x + kk.width >= t.x + t.width - 1 && kk.y + kk.height >= t.y + t.height - 1) { coveredByImage = true; break; }
    }
    if (coveredByImage) continue;
    for (var j = 0; j < kids.length; j++) {
      var s = kids[j];
      if (s === t || s.type !== 'RECTANGLE') continue;
      if (s.height < 18 || s.height > 44) continue;
      if (Math.abs(s.height - t.height) > 2) continue;
      if (String(t.characters || "").length <= 2 && s.width <= s.height + 8) continue;
      if (t.x < s.x - 2 || t.x + t.width > s.x + s.width + 2) continue;
      if (t.y < s.y - 2 || t.y + t.height > s.y + s.height + 2) continue;
      try { if (t.fontName && typeof t.fontName === 'object') { await figma.loadFontAsync(t.fontName); } t.textAlignVertical = 'CENTER'; } catch (err) { try { t.textAlignVertical = 'CENTER'; } catch (e2) {} }
      break;
    }
  }
}

// ---- 成组居中与内距归一（R1/R2/R3，规则见 .workwork/review/fix-rules-r1.md）----
// 字形盒：absoluteRenderBounds 优先，缺失时用 absoluteBoundingBox。调用方须缓存结果，
// 禁止在容器循环里重复取 absoluteRenderBounds（108 板重建曾因此耗时 1 小时）。
function glyphBoxOf(t) {
  try { var rb = t.absoluteRenderBounds; if (rb && rb.width > 0) return { x: rb.x, y: rb.y, w: rb.width, h: rb.height }; } catch (e) {}
  try { var ab = t.absoluteBoundingBox; if (ab) return { x: ab.x, y: ab.y, w: ab.width, h: ab.height }; } catch (e) {}
  return null;
}
function absBoxOf(n) {
  try { var ab = n.absoluteBoundingBox; if (ab) return { x: ab.x, y: ab.y, w: ab.width, h: ab.height }; } catch (e) {}
  return null;
}

// R1 图标+文字成组居中：圆角矩形容器（cornerRadius≥6，宽 40~420，高 24~60）内恰有
// 1 个小图标（FRAME/VECTOR，宽高≤24，中心落在容器里）+ 1 段单行文字（高 10~30）时，
// 按「图标左右缘与文字字形左右缘」的组包围盒中心对齐容器中心；组内间隙 <4 时先把
// 文字右移到图标右缘 +6 再重算。容器本身不动；分段轨道（宽>140 且 ≥2 段文字）与
// 头像首字（R3）跳过。
function centerIconTextGroups(frame) {
  var containers = [];
  try { containers = frame.findAll(function (n) { return n.type === 'RECTANGLE' && n.visible !== false && typeof n.cornerRadius === 'number' && n.cornerRadius >= 6 && n.width >= 40 && n.width <= 420 && n.height >= 24 && n.height <= 60; }); } catch (e) { return; }
  if (!containers.length) return;
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { return; }
  var textBoxes = [];
  for (var i = 0; i < texts.length; i++) { var g = glyphBoxOf(texts[i]); if (g) textBoxes.push({ t: texts[i], g: g }); }
  var icons = [];
  try { icons = frame.findAll(function (n) { return (n.type === 'FRAME' || n.type === 'VECTOR') && n.visible !== false && typeof n.width === 'number' && n.width <= 24 && typeof n.height === 'number' && n.height <= 24; }); } catch (e) { return; }
  var iconBoxes = [];
  for (var j = 0; j < icons.length; j++) { var ib = absBoxOf(icons[j]); if (ib) iconBoxes.push({ n: icons[j], g: ib }); }
  for (var ci = 0; ci < containers.length; ci++) {
    var c = containers[ci];
    var cb = absBoxOf(c);
    if (!cb) continue;
    var insideTexts = [];
    for (var ti = 0; ti < textBoxes.length; ti++) {
      var tb = textBoxes[ti], tg = tb.g, t = tb.t;
      if (t.height < 10 || t.height > 30) continue;
      if (String(t.characters || '').indexOf('\n') >= 0) continue;
      if (tg.w > cb.w * 0.95) continue;
      var tcx = tg.x + tg.w / 2, tcy = tg.y + tg.h / 2;
      if (tcx < cb.x || tcx > cb.x + cb.w || tcy < cb.y || tcy > cb.y + cb.h) continue;
      insideTexts.push(tb);
    }
    if (cb.w > 140 && insideTexts.length >= 2) continue;
    if (insideTexts.length !== 1) continue;
    var insideIcons = [];
    for (var ii = 0; ii < iconBoxes.length; ii++) {
      var ig = iconBoxes[ii].g;
      var icx = ig.x + ig.w / 2, icy = ig.y + ig.h / 2;
      if (icx < cb.x || icx > cb.x + cb.w || icy < cb.y || icy > cb.y + cb.h) continue;
      insideIcons.push(iconBoxes[ii]);
    }
    if (insideIcons.length !== 1) continue;
    var txt = insideTexts[0].t, tg2 = insideTexts[0].g;
    if (String(txt.characters || '').length <= 2 && Math.abs(cb.w - cb.h) <= 4) continue;
    var iconBox = insideIcons[0].g;
    if (tg2.x - (iconBox.x + iconBox.w) < 4) {
      var shift = (iconBox.x + iconBox.w + 6) - tg2.x;
      try { txt.x = txt.x + shift; tg2.x = tg2.x + shift; } catch (e) { continue; }
    }
    var groupL = Math.min(iconBox.x, tg2.x), groupR = Math.max(iconBox.x + iconBox.w, tg2.x + tg2.w);
    var delta = (groupL + groupR) / 2 - (cb.x + cb.w / 2);
    if (Math.abs(delta) <= 1) continue;
    try { insideIcons[0].n.x = insideIcons[0].n.x - delta; } catch (e) {}
    try { txt.x = txt.x - delta; } catch (e) {}
  }
}

// R2 行文字内距统一 16px：左对齐单行文字（高 10~60）与同父级等高矩形（高度差≤2）左缘重合
// （间距 ∈ [-1,14]）且字形放得下（字形宽 ≤ 矩形宽 −40）时，右移到距矩形左缘 16px；
// 固定宽文本框同步收窄 Δx（收窄后须 ≥20）。口径依据：真实实现后台表 px-4 = 16px，
// 设计稿旧值 10px 落后于实现，设计稿改齐 16px（见 docs/figma-change-log.md「成组居中与内距归一」）。
function normalizeRowTextInset(frame) {
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false && n.height >= 10 && n.height <= 60 && String(n.characters || '').indexOf('\n') < 0 && n.textAlignHorizontal !== 'CENTER' && n.textAlignHorizontal !== 'RIGHT'; }); } catch (e) { return; }
  if (!texts.length) return;
  var boxes = [];
  for (var i = 0; i < texts.length; i++) { var g = glyphBoxOf(texts[i]); if (g) boxes.push({ t: texts[i], g: g }); }
  for (var bi = 0; bi < boxes.length; bi++) {
    var t = boxes[bi].t, tg = boxes[bi].g;
    var par = t.parent;
    if (!par || !par.children) continue;
    for (var k = 0; k < par.children.length; k++) {
      var s = par.children[k];
      if (s === t || s.type !== 'RECTANGLE' || s.visible === false) continue;
      if (typeof s.width !== 'number' || typeof s.height !== 'number') continue;
      if (Math.abs(s.height - t.height) > 2) continue;
      var sb = absBoxOf(s);
      if (!sb) continue;
      var gap = tg.x - sb.x;
      if (gap < -1 || gap > 14) continue;
      var cy = tg.y + tg.h / 2;
      if (cy < sb.y - 2 || cy > sb.y + sb.h + 2) continue;
      if (tg.w > sb.w - 40) continue;
      var dx = 16 - gap;
      if (dx <= 0.5) continue;
      var fixed = t.textAutoResize === 'NONE';
      if (fixed && t.width - dx < 20) continue;
      try {
        var oldW = t.width;
        t.x = t.x + dx;
        if (fixed) t.resize(Math.max(20, oldW - dx), t.height);
      } catch (e) {}
      break;
    }
  }
}

// R3 头像首字居中：正方形头像容器（FRAME/ELLIPSE，边长 24~80）内含单个 ≤2 字文字时，
// 置 textAlignVertical=CENTER（写前 loadFontAsync，失败也尝试直接写入），水平方向字形中心
// 与容器中心偏差 >2 时平移文字。文字被同父图片覆盖 ≥80% 时跳过（压图头像字不居中）。
async function centerAvatarInitials(frame) {
  var containers = [];
  try { containers = frame.findAll(function (n) { return (n.type === 'FRAME' || n.type === 'ELLIPSE') && n.visible !== false && typeof n.width === 'number' && n.width >= 24 && n.width <= 80 && typeof n.height === 'number' && Math.abs(n.width - n.height) <= 2; }); } catch (e) { return; }
  if (!containers.length) return;
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { return; }
  var boxes = [];
  for (var i = 0; i < texts.length; i++) { var g = glyphBoxOf(texts[i]); if (g) boxes.push({ t: texts[i], g: g }); }
  for (var ci = 0; ci < containers.length; ci++) {
    var cb = absBoxOf(containers[ci]);
    if (!cb) continue;
    var inside = [];
    for (var bi = 0; bi < boxes.length; bi++) {
      var t = boxes[bi].t, tg = boxes[bi].g;
      var chars = String(t.characters || '');
      if (!chars || chars.length > 2) continue;
      var tcx = tg.x + tg.w / 2, tcy = tg.y + tg.h / 2;
      if (tcx < cb.x || tcx > cb.x + cb.w || tcy < cb.y || tcy > cb.y + cb.h) continue;
      inside.push(boxes[bi]);
    }
    if (inside.length !== 1) continue;
    var txt = inside[0].t, tg2 = inside[0].g;
    var par = txt.parent;
    var covered = false;
    if (par && par.children) {
      for (var k = 0; k < par.children.length && !covered; k++) {
        var s = par.children[k];
        if (s === txt || s.type !== 'RECTANGLE' || s.visible === false) continue;
        var hasImg = false;
        var sf = s.fills || [];
        for (var fi = 0; fi < sf.length; fi++) if (sf[fi].type === 'IMAGE') hasImg = true;
        if (!hasImg) continue;
        var sb = absBoxOf(s);
        if (!sb) continue;
        var ox = Math.max(0, Math.min(tg2.x + tg2.w, sb.x + sb.w) - Math.max(tg2.x, sb.x));
        var oy = Math.max(0, Math.min(tg2.y + tg2.h, sb.y + sb.h) - Math.max(tg2.y, sb.y));
        if (tg2.w * tg2.h > 0 && (ox * oy) / (tg2.w * tg2.h) >= 0.8) covered = true;
      }
    }
    if (covered) continue;
    try { if (txt.fontName && typeof txt.fontName === 'object') { await figma.loadFontAsync(txt.fontName); } txt.textAlignVertical = 'CENTER'; } catch (e) { try { txt.textAlignVertical = 'CENTER'; } catch (e2) {} }
    var dx = (tg2.x + tg2.w / 2) - (cb.x + cb.w / 2);
    if (Math.abs(dx) > 2) { try { txt.x = txt.x - dx; } catch (e) {} }
  }
}

// ---- 页头/导航/行基线对齐（R4/R5/R6，规则见 .workwork/review/fix-rules-r2.md）----
// 字形盒每屏只取一次：三个 pass 共用 axisGlyphData 缓存（按 frame.id 失效，入口遍历
// 一次文本与图标并各取一次盒）；任一 pass 平移节点时同步更新缓存盒，后续 pass 读到
// 的仍是当前绝对位置，避免在容器循环里重复取 absoluteRenderBounds（108 板重建曾因此耗时 1 小时）。
var _axisGlyphCache = null;
function axisGlyphData(frame) {
  if (_axisGlyphCache && _axisGlyphCache.frameId === frame.id) return _axisGlyphCache;
  var textNodes = [];
  try { textNodes = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) {}
  var texts = [];
  for (var i = 0; i < textNodes.length; i++) { var g = glyphBoxOf(textNodes[i]); if (g) texts.push({ t: textNodes[i], g: g }); }
  var iconNodes = [];
  try { iconNodes = frame.findAll(function (n) { return (n.type === 'FRAME' || n.type === 'VECTOR') && n.visible !== false && typeof n.width === 'number' && n.width <= 24 && typeof n.height === 'number' && n.height <= 24; }); } catch (e) {}
  var icons = [];
  for (var j = 0; j < iconNodes.length; j++) { var ib = absBoxOf(iconNodes[j]); if (ib) icons.push({ n: iconNodes[j], g: ib }); }
  _axisGlyphCache = { frameId: frame.id, texts: texts, icons: icons };
  return _axisGlyphCache;
}
function axisMedian(values) {
  var s = values.slice().sort(function (a, b) { return a - b; });
  var m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// R4 页头标题与返回/动作按钮同轴（对应巡检 header-center）：页头区域（相对画板顶
// y<160）左上角的圆形按钮（FRAME/ELLIPSE，或圆角≥10 的矩形；边长 30~54、宽高差≤6）
// 与标题文字（节点高 20~40、单行）——单行时标题字形中心 y 对齐按钮中心 y，两行块
// （标题下相邻小字行：字号<标题−3、|Δx|≤36、距标题字形顶 ≤44）时整块中心对齐；
// 偏差 >2 才平移标题（两行一起移），按钮不动、标题横向不动（居中页与左对齐页均不改 x）。
function alignHeaderAxis(frame) {
  var fb = absBoxOf(frame);
  if (!fb) return;
  var buttons = [];
  try { buttons = frame.findAll(function (n) {
    if (n.visible === false) return false;
    if (n.type !== 'FRAME' && n.type !== 'ELLIPSE' && n.type !== 'RECTANGLE') return false;
    if (typeof n.width !== 'number' || typeof n.height !== 'number') return false;
    if (n.width < 30 || n.width > 54 || n.height < 30 || n.height > 54) return false;
    if (Math.abs(n.width - n.height) > 6) return false;
    if (n.type === 'RECTANGLE' && !(typeof n.cornerRadius === 'number' && n.cornerRadius >= 10)) return false;
    return true;
  }); } catch (e) { return; }
  var btnBox = null;
  for (var i = 0; i < buttons.length; i++) {
    var bb = absBoxOf(buttons[i]);
    if (!bb) continue;
    var rx = bb.x - fb.x;
    var rcy = (bb.y + bb.h / 2) - fb.y;
    if (rx < -2 || rx > 90 || rcy < 0 || rcy >= 160) continue;
    if (!btnBox || rx < btnBox.x - fb.x) btnBox = bb;
  }
  if (!btnBox) return;
  var data = axisGlyphData(frame);
  var title = null;
  for (var ti = 0; ti < data.texts.length; ti++) {
    var t = data.texts[ti].t, tg = data.texts[ti].g;
    if (t.height < 20 || t.height > 40) continue;
    if (!String(t.characters || '').trim() || String(t.characters || '').indexOf('\n') >= 0) continue;
    var tcy = (tg.y + tg.h / 2) - fb.y;
    if (tcy < 0 || tcy >= 160) continue;
    if (tg.x <= btnBox.x + btnBox.w - 6) continue;
    var fs = typeof t.fontSize === 'number' ? t.fontSize : 0;
    if (!title || fs > title.fs || (fs === title.fs && tg.y < title.g.y)) title = { t: t, g: tg, fs: fs };
  }
  if (!title) return;
  var sub = null;
  for (var si = 0; si < data.texts.length; si++) {
    var c2 = data.texts[si];
    if (c2.t === title.t) continue;
    if (String(c2.t.characters || '').indexOf('\n') >= 0) continue;
    var fs2 = typeof c2.t.fontSize === 'number' ? c2.t.fontSize : 0;
    if (title.fs && fs2 >= title.fs - 3) continue;
    if (Math.abs(c2.g.x - title.g.x) > 36) continue;
    var dy = c2.g.y - title.g.y;
    if (dy <= 0 || dy > 44) continue;
    sub = c2; break;
  }
  var btnCy = btnBox.y + btnBox.h / 2;
  var delta = sub
    ? (title.g.y + sub.g.y + sub.g.h) / 2 - btnCy
    : (title.g.y + title.g.h / 2) - btnCy;
  if (Math.abs(delta) <= 2 || Math.abs(delta) > 40) return;
  try { title.t.y = title.t.y - delta; title.g.y = title.g.y - delta; } catch (e) {}
  if (sub) { try { sub.t.y = sub.t.y - delta; sub.g.y = sub.g.y - delta; } catch (e) {} }
}

// R5 导航项同基准（对应巡检 nav-item-indent）：同一条线上 ≥3 个「图标+文字」项
// （图标 FRAME/VECTOR 边长≤24，文字字形高 10~20、单行，图标贴在文字左侧同行）成组；
// 组内图标左缘、文字字形左缘各自与组内中位数偏差 >2 的项才平移（图标与文字各按自身
// 基准回位），胶囊底/指示条/Dock 底不动。组只按文字左缘聚类（距组首项 ≤48，图标不
// 参与聚类——侧栏激活项图标可右移 50、文字右移 37，仍同组按各自中位数回位），再按
// 纵向行距 >68 切分小节，页头品牌区（相对画板顶 y<64）不入组；只有 2 项、
// 或组包围盒中心与画板中心偏差 ≤2（整体对称居中）的组跳过。
function alignNavItems(frame) {
  var fb = absBoxOf(frame);
  if (!fb) return;
  var data = axisGlyphData(frame);
  var cands = [];
  for (var i = 0; i < data.texts.length; i++) {
    var t = data.texts[i].t, g = data.texts[i].g;
    if (t.height < 10 || t.height > 30) continue;
    if (g.h < 10 || g.h > 20) continue;
    var chars = String(t.characters || '');
    if (!chars.trim() || chars.indexOf('\n') >= 0) continue;
    var cy = g.y + g.h / 2;
    if (cy - fb.y < 64) continue;
    cands.push({ t: t, g: g, cy: cy });
  }
  if (!cands.length) return;
  var poss = [];
  for (var ci = 0; ci < cands.length; ci++) {
    for (var ii = 0; ii < data.icons.length; ii++) {
      var ig = data.icons[ii].g;
      if (Math.abs((ig.y + ig.h / 2) - cands[ci].cy) > 10) continue;
      var gap = cands[ci].g.x - (ig.x + ig.w);
      if (gap < -2 || gap > 60) continue;
      poss.push({ ci: ci, ii: ii, gap: gap });
    }
  }
  poss.sort(function (a, b) { return a.gap - b.gap; });
  var usedText = [], usedIcon = [];
  var pairs = [];
  for (var pi = 0; pi < poss.length; pi++) {
    if (usedText[poss[pi].ci] || usedIcon[poss[pi].ii]) continue;
    usedText[poss[pi].ci] = true; usedIcon[poss[pi].ii] = true;
    pairs.push({ text: cands[poss[pi].ci], icon: data.icons[poss[pi].ii] });
  }
  if (pairs.length < 3) return;
  pairs.sort(function (a, b) { return a.text.g.x - b.text.g.x; });
  var groups = [];
  var cur = null;
  for (var gi = 0; gi < pairs.length; gi++) {
    var p = pairs[gi];
    if (!cur || Math.abs(p.text.g.x - cur[0].text.g.x) > 48) { cur = []; groups.push(cur); }
    cur.push(p);
  }
  for (var gj = 0; gj < groups.length; gj++) {
    var grp = groups[gj].slice().sort(function (a, b) { return a.text.cy - b.text.cy; });
    var subs = [];
    var scur = null;
    for (var sj = 0; sj < grp.length; sj++) {
      if (!scur || grp[sj].text.cy - scur[scur.length - 1].text.cy > 68) { scur = []; subs.push(scur); }
      scur.push(grp[sj]);
    }
    for (var sk = 0; sk < subs.length; sk++) {
      var sub2 = subs[sk];
      if (sub2.length < 3) continue;
      var minX = Infinity, maxX = -Infinity, iconXs = [], textXs = [];
      for (var m = 0; m < sub2.length; m++) {
        minX = Math.min(minX, sub2[m].icon.g.x);
        maxX = Math.max(maxX, sub2[m].text.g.x + sub2[m].text.g.w);
        iconXs.push(sub2[m].icon.g.x); textXs.push(sub2[m].text.g.x);
      }
      if (Math.abs((minX + maxX) / 2 - (fb.x + fb.w / 2)) <= 2) continue;
      var medIcon = axisMedian(iconXs), medText = axisMedian(textXs);
      for (var n = 0; n < sub2.length; n++) {
        var dxI = sub2[n].icon.g.x - medIcon;
        if (Math.abs(dxI) > 2 && Math.abs(dxI) <= 60) { try { sub2[n].icon.n.x = sub2[n].icon.n.x - dxI; sub2[n].icon.g.x = sub2[n].icon.g.x - dxI; } catch (e) {} }
        var dxT = sub2[n].text.g.x - medText;
        if (Math.abs(dxT) > 2 && Math.abs(dxT) <= 60) { try { sub2[n].text.t.x = sub2[n].text.t.x - dxT; sub2[n].text.g.x = sub2[n].text.g.x - dxT; } catch (e) {} }
      }
    }
  }
}

// R6 同行标签基线一致（对应巡检 tab-row-baseline）：同一 y 带（字形中心差 ≤4）内
// ≥3 段单行文字（节点高 10~30）为一行，各段字形底边与行中位数偏差 >2 时平移文字
// y 回位（偏差 ≤8 才移，胶囊底不动，胶囊内文字与相邻文字共用同一基线）；纯数字
// 单段（如徽标「6」）不参与行基线（成组时归 R1）。
function alignRowBaselines(frame) {
  var data = axisGlyphData(frame);
  var cands = [];
  for (var i = 0; i < data.texts.length; i++) {
    var t = data.texts[i].t, g = data.texts[i].g;
    if (t.height < 10 || t.height > 30) continue;
    var chars = String(t.characters || '').trim();
    if (!chars || chars.indexOf('\n') >= 0) continue;
    if (/^\d[\d.,]*\s*[+%‰]?$/.test(chars)) continue;
    cands.push({ t: t, g: g, cy: g.y + g.h / 2 });
  }
  if (cands.length < 3) return;
  cands.sort(function (a, b) { return a.cy - b.cy || a.g.x - b.g.x; });
  var rows = [];
  var cur = null;
  for (var ri = 0; ri < cands.length; ri++) {
    if (!cur || Math.abs(cands[ri].cy - cur[0].cy) > 4) { cur = []; rows.push(cur); }
    cur.push(cands[ri]);
  }
  for (var qi = 0; qi < rows.length; qi++) {
    var row = rows[qi];
    if (row.length < 3) continue;
    var bottoms = [];
    for (var bi = 0; bi < row.length; bi++) bottoms.push(row[bi].g.y + row[bi].g.h);
    var med = axisMedian(bottoms);
    for (var mi = 0; mi < row.length; mi++) {
      var dy = med - (row[mi].g.y + row[mi].g.h);
      if (Math.abs(dy) <= 2 || Math.abs(dy) > 8) continue;
      try { row[mi].t.y = row[mi].t.y + dy; row[mi].g.y = row[mi].g.y + dy; } catch (e) {}
    }
  }
}

// R7 未绑定颜色治理（口径见 docs/figma-change-log.md「未绑定颜色治理」一节）：
// A. 图标 FRAME 白底：SVG 导入残留的纯白底（clipsContent、恰 1 个未绑定 SOLID 白填充、
//    含 VECTOR/FRAME 子节点）——宽高均 ≤32 的小图标白底是残留，清掉不改变图标渲染；
//    宽高均 >32 且 ≤64 的大白底（36×48 地图选点针、40×40 群组图标）是视觉组成部分，
//    改为绑定 surface-primary（颜色不变），禁止清空破图；
// B. 其余未绑定 SOLID 填充：与 SPEC.tokenColors 某值逐位相同（#rrggbb 精确相等，按
//    round(c*255) 转 hex，与巡检 hardcoded-color 同口径）才绑定对应变量并回写 fills；
//    无精确匹配时查 NEAR_COLOR_MAP 近色映射（绑定后保留原 fill 的 opacity），表外色
//    （如 #4c82f7 等单例）一律不动，只计入返回 stats 的 unmatched。同一 hex 对应多个
//    token 时按 tokenColors 顺序取第一个（确定性口径）。
//    strokes（描边）同口径处理：精确匹配绑定、否则查 NEAR_COLOR_MAP，保留 opacity，计入
//    stats.strokesBound；R7-A 白底仅针对 fills。函数定义在顶层，
//    不嵌入任何函数体（上一轮 pass 误嵌导致空转的坑不得重演）。
// R7-B 近色映射（与画布侧同口径）：#c31e4b 与 status-danger #c81e4e ΔE 极小（BadgeBg），绑定后保留原 opacity。
// #888888 是 svgColorHex 兜底色（BadgeBg 底，非文字；绑 text-secondary 会变深灰蓝、语义错配）：
// 现由 ensureVariables 补建中性徽标底 token surface-badge-neutral（vibrant-light #888888，
// 其余模式同色相略调，见该处注释），故入本表绑定到该变量，不再按已知例外保留未绑定。
// #245bb6（后台激活态描边色）→ border-default #2c5eb1，Δ 很小，同为近色映射（fills/strokes 同表）。
// #3060af（BadgeBg 描边，34 处）、#3161b6（Rectangle 描边，33 处）→ border-default，同为近色。
var NEAR_COLOR_MAP = {
  '#c31e4b': 'status-danger',
  '#888888': 'surface-badge-neutral',
  '#245bb6': 'border-default',
  '#3060af': 'border-default',
  '#3161b6': 'border-default'
};

function normalizeUnboundColors(frame) {
  var stats = { cleared: 0, bound: 0, strokesBound: 0, unmatched: {} };
  if (!frame) return stats;

  function paintHex(c) {
    if (!c) return null;
    function h(v) {
      var s = Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16);
      return s.length < 2 ? '0' + s : s;
    }
    return '#' + h(c.r) + h(c.g) + h(c.b);
  }
  function isUnboundSolid(p) {
    if (!p || p.type !== 'SOLID' || !p.color) return false;
    try { return !(p.boundVariables && p.boundVariables.color && p.boundVariables.color.id); } catch (e) { return false; }
  }

  // hex(#rrggbb，精确值) → token 名（同 hex 多 token 取第一个，保持确定性）
  var byHex = {};
  var tokenColors = (typeof SPEC !== 'undefined' && SPEC.tokenColors) || {};
  var tokenNames = Object.keys(tokenColors);
  for (var ti = 0; ti < tokenNames.length; ti++) {
    var rawHex = String(tokenColors[tokenNames[ti]] || '').toLowerCase();
    var hexKey = rawHex.charAt(0) === '#' ? rawHex : '#' + rawHex;
    if (hexKey.length !== 7 || isNaN(parseInt(hexKey.slice(1), 16))) continue;
    if (!byHex[hexKey]) byHex[hexKey] = tokenNames[ti];
  }

  // 变量按 token 名取：优先 _varMap（ensureVariables 已建），缺失时兜底查本地 COLOR 变量
  var localVars = null;
  function variableFor(name) {
    if (_varMap && _varMap[name]) return _varMap[name];
    if (!localVars) {
      try { localVars = figma.variables.getLocalVariables('COLOR') || []; } catch (e) { localVars = []; }
    }
    for (var vi = 0; vi < localVars.length; vi++) {
      if (_collection && localVars[vi].variableCollectionId !== _collection.id) continue;
      if (localVars[vi].name === name) return localVars[vi];
    }
    return null;
  }

  var nodes = [frame];
  try {
    var all = frame.findAll(function () { return true; });
    for (var ai = 0; ai < all.length; ai++) nodes.push(all[ai]);
  } catch (e) {}

  for (var i = 0; i < nodes.length; i++) {
    var node = nodes[i];
    try {
      var fills = node.fills;
      var strokesList = node.strokes;
      if ((!fills || !fills.length) && (!strokesList || !strokesList.length)) continue;
      if (!fills || !fills.length) fills = [];
      if (!strokesList || !strokesList.length) strokesList = [];

      // R7-B（strokes）：未绑定 SOLID 描边同口径——精确匹配 token 绑定，否则查 NEAR_COLOR_MAP；保留原 opacity
      var nextStrokes = null;
      var pendingStrokesBound = 0;
      for (var sti = 0; sti < strokesList.length; sti++) {
        var strokePaint = strokesList[sti];
        if (!isUnboundSolid(strokePaint)) continue;
        var strokeHexValue = paintHex(strokePaint.color);
        var strokeTokenName = strokeHexValue ? byHex[strokeHexValue] : null;
        var strokeNearTokenName = (!strokeTokenName && strokeHexValue) ? NEAR_COLOR_MAP[strokeHexValue] : null;
        var strokeVariable = strokeTokenName ? variableFor(strokeTokenName) : (strokeNearTokenName ? variableFor(strokeNearTokenName) : null);
        if ((!strokeTokenName && !strokeNearTokenName) || !strokeVariable) {
          if (strokeHexValue) stats.unmatched[strokeHexValue] = (stats.unmatched[strokeHexValue] || 0) + 1;
          continue;
        }
        try {
          var boundStrokePaint = figma.variables.setBoundVariableForPaint(strokePaint, 'color', strokeVariable);
          if (typeof strokePaint.opacity === 'number') boundStrokePaint.opacity = strokePaint.opacity;
          if (!nextStrokes) nextStrokes = strokesList.slice();
          nextStrokes[sti] = boundStrokePaint;
          pendingStrokesBound++;
        } catch (e) {
          if (strokeHexValue) stats.unmatched[strokeHexValue] = (stats.unmatched[strokeHexValue] || 0) + 1;
        }
      }
      if (nextStrokes) {
        try { node.strokes = nextStrokes; stats.strokesBound += pendingStrokesBound; } catch (e) {}
      }

      // R7-A：图标 FRAME 白底 —— ≤32 清空（残留底）；>32 且 ≤64 绑定 surface-primary（视觉组成部分，禁清空）。
      // 例外：带 CSS 透明度（node.opacity < 1，如水印 opacity-watermark 0.08）的大图标框，白底是
      // createNodeFromSvg 的导入残留而非视觉组成部分 —— 必须清空，否则会变成「白块 + 实心图标」压住正文
      // （实测 MediaCard 无图水印 40×40 Photo 图标叠在群名上）。
      var isWhiteIconFrame = node.type === 'FRAME' && node.clipsContent === true &&
        typeof node.width === 'number' && typeof node.height === 'number' &&
        fills.length === 1 && isUnboundSolid(fills[0]) && paintHex(fills[0].color) === '#ffffff';
      if (isWhiteIconFrame && node.children && node.children.length > 0) {
        var hasVectorChild = false;
        for (var ci = 0; ci < node.children.length; ci++) {
          if (node.children[ci].type === 'VECTOR' || node.children[ci].type === 'FRAME') { hasVectorChild = true; break; }
        }
        if (hasVectorChild && node.width <= 32 && node.height <= 32) {
          try { node.fills = []; stats.cleared++; } catch (e) {}
          continue;
        }
        if (hasVectorChild && node.width > 32 && node.width <= 64 && node.height > 32 && node.height <= 64) {
          if (typeof node.opacity === 'number' && node.opacity < 1) {
            try { node.fills = []; stats.cleared++; } catch (e) {}
            continue;
          }
          var surfacePrimaryVar = variableFor('surface-primary');
          if (surfacePrimaryVar) {
            try {
              node.fills = [figma.variables.setBoundVariableForPaint(fills[0], 'color', surfacePrimaryVar)];
              stats.bound++;
            } catch (e) {}
            continue;
          }
        }
      }

      // R7-B：其余未绑定 SOLID 填充，精确匹配 token 才绑定回写
      var nextFills = null;
      var pendingBound = 0;
      for (var fi = 0; fi < fills.length; fi++) {
        var paint = fills[fi];
        if (!isUnboundSolid(paint)) continue;
        var paintHexValue = paintHex(paint.color);
        var tokenName = paintHexValue ? byHex[paintHexValue] : null;
        var nearTokenName = (!tokenName && paintHexValue) ? NEAR_COLOR_MAP[paintHexValue] : null;
        var variable = tokenName ? variableFor(tokenName) : (nearTokenName ? variableFor(nearTokenName) : null);
        if ((!tokenName && !nearTokenName) || !variable) {
          if (paintHexValue) stats.unmatched[paintHexValue] = (stats.unmatched[paintHexValue] || 0) + 1;
          continue;
        }
        try {
          var boundPaint = figma.variables.setBoundVariableForPaint(paint, 'color', variable);
          if (nearTokenName && typeof paint.opacity === 'number') boundPaint.opacity = paint.opacity;
          if (!nextFills) nextFills = fills.slice();
          nextFills[fi] = boundPaint;
          pendingBound++;
        } catch (e) {
          if (paintHexValue) stats.unmatched[paintHexValue] = (stats.unmatched[paintHexValue] || 0) + 1;
        }
      }
      if (nextFills) {
        try { node.fills = nextFills; stats.bound += pendingBound; } catch (e) {}
      }
    } catch (e) {}
  }
  return stats;
}

// ---- 底部安全区与卡片文字收尾（R8~R11，规则见 .workwork/review/fix-rules-r4.md）----
// 坐标一律算绝对坐标，文字字形优先 absoluteRenderBounds（glyphBoxOf/absBoxOf），与巡检
// safe-area-bottom / card-text-overflow / card-text-edge / pill-bg-translucent 同口径。
// 四个函数全部定义在顶层，不嵌入任何函数体（上一轮 pass 误嵌导致空转的坑不得重演），
// 在 buildScreen 与保留态画板两条路径各以独立 try/catch 调用。
function bottomInsetFor(device) { return device === 'mobile' ? 34 : (device === 'tablet' ? 20 : 0); }

// R8 吸底安全区：底部 Dock 整体（含条内图标/文字/角标）上移到安全区之上
// （移动 34px / 平板 20px，desktop 不生效）；聊天输入条只上移条内内容
// （胶囊/图标/占位文字，与底栏同行者一并移），全宽底栏本身保持贴底。
// Dock 识别与巡检同口径：浮动条宽 ≥ 画板宽 0.9 且底边在画板底部 80px 内，或
// 宽 ≥0.45 且条内含底部导航文字（首页/附近/消息/我的，平板居中 Dock 兜底）；
// 名称含 nav-bar/底栏/TabBar/Dock 者亦认。Home Indicator 与全屏背景不动。
function applySafeBottomInset(frame, device) {
  var stats = { inset: 0, bars: 0, moved: 0, inputs: 0 };
  var inset = bottomInsetFor(device);
  if (!frame || !inset || !frame.children || !frame.children.length) return stats;
  stats.inset = inset;
  var frameW = frame.width, frameH = frame.height;
  if (!(frameW > 0) || !(frameH > 0)) return stats;
  var frameAbs = absBoxOf(frame);
  if (!frameAbs) return stats;
  var movedIds = {};
  function relBox(n) {
    if (!n || typeof n.x !== 'number' || typeof n.y !== 'number' || typeof n.width !== 'number' || typeof n.height !== 'number') return null;
    return { x: n.x, y: n.y, w: n.width, h: n.height, right: n.x + n.width, bottom: n.y + n.height };
  }
  function moveNode(n, dy) {
    if (!n || movedIds[n.id]) return false;
    try { n.y = n.y - dy; movedIds[n.id] = true; return true; } catch (e) { return false; }
  }
  // 上移 bar 及其内（中心落在 bar 内）的同级元素；includeBar=false 时 bar 本身不动（输入条底栏）
  function moveGroup(bar, barBox, dy, includeBar) {
    var count = 0;
    var kids = frame.children.slice();
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (k === bar && !includeBar) continue;
      if (k.name && String(k.name).indexOf('Home Indicator') >= 0) continue;
      var kb = relBox(k);
      if (!kb) continue;
      if (kb.w >= frameW * 0.95 && kb.h > 200) continue;
      if (k !== bar) {
        var cx = kb.x + kb.w / 2, cy = kb.y + kb.h / 2;
        if (cx < barBox.x - 2 || cx > barBox.right + 2 || cy < barBox.y - 2 || cy > barBox.bottom + 2) continue;
      }
      if (moveNode(k, dy)) count++;
    }
    return count;
  }
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { texts = []; }
  var navCenters = [];
  var navLabelSet = { '首页': 1, '附近': 1, '消息': 1, '我的': 1 };
  for (var ni = 0; ni < texts.length; ni++) {
    if (!navLabelSet[String(texts[ni].characters || '').trim()]) continue;
    var ng = glyphBoxOf(texts[ni]) || absBoxOf(texts[ni]);
    if (!ng) continue;
    var ncy = ng.y + ng.h - frameAbs.y;
    if (ncy < frameH - 140) continue;
    navCenters.push({ x: ng.x + ng.w / 2 - frameAbs.x, y: ng.y + ng.h / 2 - frameAbs.y });
  }
  function containsNavLabel(kb) {
    for (var ci2 = 0; ci2 < navCenters.length; ci2++) {
      var c = navCenters[ci2];
      if (c.x >= kb.x - 4 && c.x <= kb.right + 4 && c.y >= kb.y - 4 && c.y <= kb.bottom + 4) return true;
    }
    return false;
  }
  var kidsAll = frame.children.slice();
  for (var ki = 0; ki < kidsAll.length; ki++) {
    var kid = kidsAll[ki];
    if (kid.visible === false || movedIds[kid.id]) continue;
    var kb2 = relBox(kid);
    if (!kb2 || kb2.h < 28 || kb2.h > 120) continue;
    var bottomGap = frameH - kb2.bottom;
    var kidName = String(kid.name || '');
    var namedDock = /nav-bar|tab-bar|TabBar|dock|底栏|底部导航/i.test(kidName) && bottomGap <= 180;
    var floatingDock = kb2.w >= frameW * 0.9 && kb2.w < frameW - 4 && bottomGap <= 80 && bottomGap >= -2;
    var anchoredDock = kb2.w >= frameW * 0.45 && kb2.h >= 40 && bottomGap <= 90 && bottomGap >= -2 && containsNavLabel(kb2);
    if (!namedDock && !floatingDock && !anchoredDock) continue;
    if (bottomGap >= inset - 1) continue;
    stats.bars++;
    stats.moved += moveGroup(kid, kb2, inset - bottomGap, true);
  }
  // 聊天输入条：占位文字底边进入安全区时，条内内容整体上移差额，底栏保持贴底
  for (var ti2 = 0; ti2 < texts.length; ti2++) {
    var tt = texts[ti2];
    if (!/写下你的评论|发消息|回复 @/.test(String(tt.characters || ''))) continue;
    var tg = glyphBoxOf(tt) || absBoxOf(tt);
    if (!tg) continue;
    var relBottom = tg.y + tg.h - frameAbs.y;
    var excess = relBottom - (frameH - inset);
    if (excess <= 2) continue;
    if (movedIds[tt.id]) continue;
    var top = tt;
    while (top.parent && top.parent !== frame) top = top.parent;
    if (top !== tt && top.parent === frame) {
      if (moveNode(top, excess)) stats.inputs++;
      continue;
    }
    var tcx = tg.x + tg.w / 2 - frameAbs.x, tcy = tg.y + tg.h / 2 - frameAbs.y;
    var outerBar = null, outerBox = null, pill = null, pillBox = null;
    for (var cj = 0; cj < kidsAll.length; cj++) {
      var cand = kidsAll[cj];
      if (cand === tt || cand.visible === false) continue;
      var cb3 = relBox(cand);
      if (!cb3) continue;
      if (frameH - cb3.bottom > 80) continue;
      if (tcx < cb3.x - 2 || tcx > cb3.right + 2 || tcy < cb3.y - 2 || tcy > cb3.bottom + 2) continue;
      if (cb3.w >= frameW * 0.5 && (!outerBox || cb3.w > outerBox.w)) { outerBar = cand; outerBox = cb3; }
      if (cb3.w >= 80 && cb3.h >= 28 && cb3.h <= 60 && (!pillBox || cb3.w < pillBox.w)) { pill = cand; pillBox = cb3; }
    }
    if (outerBar && outerBox && outerBox.w >= frameW * 0.9) {
      // 全宽底栏保持贴底：只上移条内内容（胶囊、圆钮、占位文字）
      stats.moved += moveGroup(outerBar, outerBox, excess, false);
      stats.inputs++;
    } else if (pill && pillBox) {
      // 无全宽底栏（浮动输入胶囊）：胶囊与其内元素、以及同行圆钮一起上移
      stats.moved += moveGroup(pill, pillBox, excess, true);
      for (var rk = 0; rk < kidsAll.length; rk++) {
        var sib = kidsAll[rk];
        if (movedIds[sib.id] || sib.name && String(sib.name).indexOf('Home Indicator') >= 0) continue;
        var sb = relBox(sib);
        if (!sb || frameH - sb.bottom > 80) continue;
        var scy = sb.y + sb.h / 2;
        if (scy < pillBox.y - 6 || scy > pillBox.bottom + 6) continue;
        if (moveNode(sib, excess)) stats.moved++;
      }
      stats.inputs++;
    } else if (moveNode(tt, excess)) {
      stats.inputs++;
    }
  }
  return stats;
}

// R9 卡片文案溢出：卡片（RECTANGLE 圆角 ≥16、宽 200~460、高 ≥80）内 LEFT 对齐的
// 含中文长句正文，字形渲染右缘超出卡片可用宽（卡片宽 - 32）或超出自身文本框时：
// 先 textAutoResize='HEIGHT' 且文本框宽设为卡片宽 - 32（多行换行）；仍溢出再
// textAutoResize='TRUNCATE' + textTruncation='ENDING'（Figma 现用 API 名，textTruncate 已不存在）。不动卡片其它元素位置。
async function clampCardText(frame) {
  var stats = { hits: 0, wrapped: 0, truncated: 0 };
  if (!frame) return stats;
  var cards = [];
  try { cards = frame.findAll(function (n) { return n.type === 'RECTANGLE' && n.visible !== false && typeof n.cornerRadius === 'number' && n.cornerRadius >= 16 && n.width >= 200 && n.width <= 460 && n.height >= 80; }); } catch (e) { return stats; }
  if (!cards.length) return stats;
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { return stats; }
  var done = {};
  for (var ci = 0; ci < cards.length; ci++) {
    var card = cards[ci];
    var cb = absBoxOf(card);
    if (!cb) continue;
    var usableRight = cb.x + cb.w - 16;
    var usableW = cb.w - 32;
    if (usableW < 40) continue;
    for (var ti = 0; ti < texts.length; ti++) {
      var t = texts[ti];
      if (done[t.id]) continue;
      var chars = String(t.characters || '');
      if (chars.trim().length < 10) continue;
      if (!/[\u4e00-\u9fff]/.test(chars)) continue;
      if (t.textAlignHorizontal && t.textAlignHorizontal !== 'LEFT') continue;
      var g = glyphBoxOf(t);
      if (!g) continue;
      var cx = g.x + g.w / 2, cy = g.y + g.h / 2;
      if (cx < cb.x + 4 || cx > cb.x + cb.w - 2 || cy < cb.y - 1 || cy > cb.y + cb.h) continue;
      var tb = absBoxOf(t);
      var overCard = (g.x + g.w) > usableRight + 2;
      var overBox = tb ? ((g.x + g.w) > (tb.x + tb.w) + 2) : false;
      if (!overCard && !overBox) continue;
      done[t.id] = true;
      stats.hits++;
      try { if (t.fontName && typeof t.fontName === 'object') await figma.loadFontAsync(t.fontName); } catch (e) {}
      try { t.textAutoResize = 'HEIGHT'; } catch (e) {}
      try { t.resize(usableW, t.height); } catch (e) { try { t.width = usableW; } catch (e2) {} }
      var g2 = glyphBoxOf(t);
      var tb2 = absBoxOf(t);
      var stillOver = g2 ? ((g2.x + g2.w) > usableRight + 2 || (tb2 ? (g2.x + g2.w) > (tb2.x + tb2.w) + 2 : false)) : false;
      if (!stillOver) { stats.wrapped++; continue; }
      try { t.textAutoResize = 'TRUNCATE'; t.textTruncation = 'ENDING'; stats.truncated++; } catch (e) {}
    }
  }
  return stats;
}

// R10 卡片右上角文字贴边：卡片顶部 40px 带内、非胶囊内的纯文字，字形右内距
// （卡片右缘 - 字形右缘）<10 时左移至 10px；同卡片多段同样统一到 10px。
function insetCornerText(frame) {
  var stats = { hits: 0, moved: 0 };
  if (!frame) return stats;
  var cards = [];
  try { cards = frame.findAll(function (n) { return n.type === 'RECTANGLE' && n.visible !== false && typeof n.cornerRadius === 'number' && n.cornerRadius >= 16 && n.width >= 200 && n.width <= 460 && n.height >= 80; }); } catch (e) { return stats; }
  if (!cards.length) return stats;
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { return stats; }
  var textBoxes = [];
  for (var bi = 0; bi < texts.length; bi++) { var bg2 = glyphBoxOf(texts[bi]); if (bg2) textBoxes.push({ t: texts[bi], g: bg2 }); }
  var chipBoxes = [];
  try {
    var chipRects = frame.findAll(function (n) { return n.type === 'RECTANGLE' && n.visible !== false && typeof n.cornerRadius === 'number' && n.cornerRadius >= 6 && n.height >= 16 && n.height <= 40 && n.width >= 24 && n.width <= 220; });
    for (var pi2 = 0; pi2 < chipRects.length; pi2++) { var pb2 = absBoxOf(chipRects[pi2]); if (pb2) chipBoxes.push(pb2); }
  } catch (e) {}
  var done = {};
  for (var ci = 0; ci < cards.length; ci++) {
    var card = cards[ci];
    var cb = absBoxOf(card);
    if (!cb) continue;
    for (var ti = 0; ti < textBoxes.length; ti++) {
      var entry = textBoxes[ti];
      var t = entry.t, g = entry.g;
      if (done[t.id]) continue;
      if (!String(t.characters || '').trim()) continue;
      var relTop = g.y - cb.y;
      if (relTop < -1 || relTop > 40) continue;
      var cx = g.x + g.w / 2, cy = g.y + g.h / 2;
      if (cx < cb.x + 4 || cx > cb.x + cb.w - 2 || cy < cb.y - 1 || cy > cb.y + cb.h) continue;
      if (g.w > cb.w - 32) continue;
      var rightGap = (cb.x + cb.w) - (g.x + g.w);
      if (rightGap >= 10) continue;
      var insideChip = false;
      for (var cj2 = 0; cj2 < chipBoxes.length; cj2++) {
        var ch = chipBoxes[cj2];
        if (cx >= ch.x - 2 && cx <= ch.x + ch.w + 2 && cy >= ch.y - 2 && cy <= ch.y + ch.h + 2) { insideChip = true; break; }
      }
      if (insideChip) continue;
      done[t.id] = true;
      stats.hits++;
      try { t.x = t.x - (10 - rightGap); entry.g = { x: g.x - (10 - rightGap), y: g.y, w: g.w, h: g.h }; stats.moved++; } catch (e) {}
    }
  }
  return stats;
}

// ---- 全量重叠扫描收尾（规则见 .workwork/review/ovl-全量重叠扫描.md #1/#2/#5）----
// 坐标一律算绝对坐标，文字字形优先 absoluteRenderBounds（glyphBoxOf/absBoxOf），与扫描口径一致。
// 两个函数全部定义在顶层，不嵌入任何函数体，在 buildScreen 与保留态画板两条路径各以独立 try/catch 调用。

// 评论栏 QA 残留清理（扫描 #5，口径放宽）：仅删同时满足以下全部条件的 TEXT——字符匹配
// /模拟走查|R4 走查|走查|QA 测试|调试残留/、trim 后 ≤40 字、字形顶位于画板底部 160px 内
// 或父级链命名为评论/输入/回复区域（名称含 评论/输入/回复/comment/input/reply），
// 且为非中文正文样式（字号 ≤12 且颜色为次级文字色 text-secondary，绑定变量名或精确色值
// 任一命中）——长句「R4 走查：模拟用户发的瞬间…」由 >12 字放宽到 ≤40 字后可删（旧 ≤12 字漏网）；
// 字号 >12 或主色等正文样式即使含关键词也保留，防误删真实评论正文。旧「字形中心落入底部
// 输入条容器」几何兜底已并入底部 160px/父级链两条位置判据，不再单独保留。
function filterDebugText(frame) {
  var stats = { hits: 0, deleted: 0 };
  if (!frame || typeof frame.findAll !== 'function') return stats;
  var frameAbs = absBoxOf(frame);
  if (!frameAbs) return stats;
  var frameH = frame.height;
  if (!(frameH > 0)) return stats;
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { return stats; }
  if (!texts.length) return stats;
  var debugRe = /模拟走查|R4 走查|走查|QA 测试|调试残留/;
  // 次级文字色集合：text-secondary 各模式值（SPEC.variables）+ tokenColors 兜底值，精确色匹配用
  var secondaryHexes = {};
  try {
    var specVars = (typeof SPEC !== 'undefined' && SPEC.variables) || [];
    for (var sv = 0; sv < specVars.length; sv++) {
      if (specVars[sv].name !== 'text-secondary') continue;
      for (var mk in specVars[sv].values) secondaryHexes[String(specVars[sv].values[mk]).toLowerCase()] = true;
    }
    var tcSec = (typeof SPEC !== 'undefined' && SPEC.tokenColors && SPEC.tokenColors['text-secondary']) || '';
    if (tcSec) secondaryHexes[String(tcSec).toLowerCase()] = true;
  } catch (e) {}
  // 变量 id → 变量名（优先 _varMap，缺失时查本集合本地 COLOR 变量，与 normalizeUnboundColors 同口径）
  var varNameById = {};
  try {
    if (_varMap) for (var vn2 in _varMap) { var vv2 = _varMap[vn2]; if (vv2 && vv2.id) varNameById[vv2.id] = vn2; }
    var locals2 = figma.variables.getLocalVariables('COLOR') || [];
    for (var li2 = 0; li2 < locals2.length; li2++) {
      if (_collection && locals2[li2].variableCollectionId !== _collection.id) continue;
      if (locals2[li2].id) varNameById[locals2[li2].id] = locals2[li2].name;
    }
  } catch (e) {}
  function paintHexOf(c) {
    if (!c) return null;
    function h2(v) { var s = Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16); return s.length < 2 ? '0' + s : s; }
    return '#' + h2(c.r) + h2(c.g) + h2(c.b);
  }
  function isSecondarySmallText(t) {
    if (typeof t.fontSize !== 'number' || t.fontSize > 12) return false;
    var fills = t.fills || [];
    for (var fi2 = 0; fi2 < fills.length; fi2++) {
      var fp2 = fills[fi2];
      if (!fp2 || fp2.type !== 'SOLID') continue;
      var boundName2 = null;
      try { if (fp2.boundVariables && fp2.boundVariables.color && fp2.boundVariables.color.id) boundName2 = varNameById[fp2.boundVariables.color.id] || null; } catch (e) { boundName2 = null; }
      if (boundName2) { if (boundName2 === 'text-secondary') return true; continue; }
      var hx2 = paintHexOf(fp2.color);
      if (hx2 && secondaryHexes[hx2]) return true;
    }
    return false;
  }
  for (var i = 0; i < texts.length; i++) {
    var t = texts[i];
    var chars = String(t.characters || '').trim();
    if (!chars || chars.length > 40) continue;
    if (!debugRe.test(chars)) continue;
    if (!isSecondarySmallText(t)) continue;
    var g = glyphBoxOf(t) || absBoxOf(t);
    if (!g) continue;
    var relTop = g.y - frameAbs.y;
    var inBottom = relTop >= frameH - 160;
    var inInputRegion = false;
    var anc = t.parent;
    while (anc && anc !== frame) {
      if (/评论|输入|回复|comment|input|reply/i.test(String(anc.name || ''))) { inInputRegion = true; break; }
      anc = anc.parent;
    }
    if (!inBottom && !inInputRegion) continue;
    stats.hits++;
    try { t.remove(); stats.deleted++; } catch (e) {}
  }
  return stats;
}

// 卡片文字内距归一（扫描 #1/#2）：卡片（RECTANGLE 圆角 ≥16、宽 160~460、高 ≥80，
// 与 clampCardText/insetCornerText 同口径）内的 LEFT 对齐文字（字形优先
// absoluteRenderBounds）：左内距（字形左 − 卡片左）<12 时右移归一到 16px；
// 右内距（卡片右 − 字形右）<10 且该文字为同父最右元素时左移归一到 10px——
// 「同父最右」指同父级可见兄弟中无纵向重叠且紧贴或位于该文字右侧 8px 内的节点
// （卡片本体与包住文字中心的背景/容器兄弟除外）。字形宽 > 卡片宽−32、字形中心
// 落在胶囊底（圆角 ≥6、高 16~40、宽 24~220 的 RECTANGLE）内的文字跳过；
// 内距已负向越出卡缘 8px 以上者疑误配，同样跳过。
function normalizeCardTextInsets(frame) {
  var stats = { hits: 0, moved: 0, leftMoved: 0, rightMoved: 0 };
  if (!frame) return stats;
  var cards = [];
  try { cards = frame.findAll(function (n) { return n.type === 'RECTANGLE' && n.visible !== false && typeof n.cornerRadius === 'number' && n.cornerRadius >= 16 && n.width >= 160 && n.width <= 460 && n.height >= 80; }); } catch (e) { return stats; }
  if (!cards.length) return stats;
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { return stats; }
  var textBoxes = [];
  for (var bi = 0; bi < texts.length; bi++) { var bg = glyphBoxOf(texts[bi]); if (bg) textBoxes.push({ t: texts[bi], g: bg }); }
  var chipBoxes = [];
  try {
    var chipRects = frame.findAll(function (n) { return n.type === 'RECTANGLE' && n.visible !== false && typeof n.cornerRadius === 'number' && n.cornerRadius >= 6 && n.height >= 16 && n.height <= 40 && n.width >= 24 && n.width <= 220; });
    for (var pi = 0; pi < chipRects.length; pi++) { var pb = absBoxOf(chipRects[pi]); if (pb) chipBoxes.push(pb); }
  } catch (e) {}
  var done = {};
  for (var ci = 0; ci < cards.length; ci++) {
    var card = cards[ci];
    var cb = absBoxOf(card);
    if (!cb) continue;
    for (var ti = 0; ti < textBoxes.length; ti++) {
      var entry = textBoxes[ti];
      var t = entry.t, g = entry.g;
      if (done[t.id]) continue;
      if (!String(t.characters || '').trim()) continue;
      if (t.textAlignHorizontal && t.textAlignHorizontal !== 'LEFT') continue;
      if (g.w > cb.w - 32) continue;
      var cx = g.x + g.w / 2, cy = g.y + g.h / 2;
      if (cx < cb.x + 4 || cx > cb.x + cb.w - 2 || cy < cb.y - 1 || cy > cb.y + cb.h) continue;
      var leftGap = g.x - cb.x;
      var rightGap = (cb.x + cb.w) - (g.x + g.w);
      var wantLeft = leftGap < 12 && leftGap >= -8;
      var wantRight = rightGap < 10 && rightGap >= -8;
      if (!wantLeft && !wantRight) continue;
      var insideChip = false;
      for (var cj = 0; cj < chipBoxes.length; cj++) {
        var ch = chipBoxes[cj];
        if (cx >= ch.x - 2 && cx <= ch.x + ch.w + 2 && cy >= ch.y - 2 && cy <= ch.y + ch.h + 2) { insideChip = true; break; }
      }
      if (insideChip) continue;
      if (wantRight) {
        var blocked = false;
        var par = t.parent;
        var sibs = (par && par.children) ? par.children : [];
        var textRight = g.x + g.w;
        for (var si = 0; si < sibs.length; si++) {
          var sib = sibs[si];
          if (!sib || sib === t || sib === card || sib.visible === false) continue;
          var sb = (sib.type === 'TEXT') ? (glyphBoxOf(sib) || absBoxOf(sib)) : absBoxOf(sib);
          if (!sb) continue;
          if (cx >= sb.x && cx <= sb.x + sb.w && cy >= sb.y && cy <= sb.y + sb.h && sb.w >= g.w && sb.h >= g.h) continue;
          var vOverlap = sb.y < g.y + g.h && sb.y + sb.h > g.y;
          if (!vOverlap) continue;
          if (sb.x >= textRight - 1 && sb.x <= textRight + 8) { blocked = true; break; }
          if (sb.x >= textRight - 1 && sb.x + sb.w > textRight + 1) { blocked = true; break; }
        }
        if (blocked) wantRight = false;
      }
      if (wantLeft && t.textAutoResize === 'NONE' && typeof t.width === 'number' && t.width - (16 - leftGap) < 20) wantLeft = false;
      if (!wantLeft && !wantRight) continue;
      var dx = 0;
      if (wantLeft) dx += 16 - leftGap;
      if (wantRight) dx -= 10 - rightGap;
      if (Math.abs(dx) <= 0.5) continue;
      done[t.id] = true;
      stats.hits++;
      try {
        t.x = t.x + dx;
        entry.g = { x: g.x + dx, y: g.y, w: g.w, h: g.h };
        stats.moved++;
        if (wantLeft) stats.leftMoved++;
        if (wantRight) stats.rightMoved++;
      } catch (e) {}
    }
  }
  return stats;
}

// R11 半透明胶囊底（口径已改）：不再把半透明做成不透明——那会破坏图上玻璃徽标的设计
// 语言，且落地未绑定色还会引入 hardcoded-color。RECTANGLE（cornerRadius ≥6、高 16~28、
// 宽 24~220）SOLID 填充 opacity 在 0.3~0.8 且内含反白文字（字面亮度 >0.75，父级/子级
// 候选与巡检同口径）时：已绑定变量且变量名匹配 /scrim|overlay/（玻璃/遮罩 token）→ 跳过，
// 半透明即设计意图；其余已绑变量同样不改绑；未绑定者 → 绑定 surface-media-scrim-strong
// 并保留原 paint.opacity（如 0.549），不改不透明、不写死颜色；目标变量不存在时原样跳过
// （本轮不走「绑定后仍不可读 → 落不透明」的极端路径）。白字保持不动。
function solidifyTranslucentPills(frame) {
  var stats = { hits: 0, skippedBound: 0, bound: 0, unmatched: 0 };
  if (!frame) return stats;
  var pills = [];
  try { pills = frame.findAll(function (n) { return n.type === 'RECTANGLE' && n.visible !== false && typeof n.cornerRadius === 'number' && n.cornerRadius >= 6 && n.height >= 16 && n.height <= 28 && n.width >= 24 && n.width <= 220; }); } catch (e) { return stats; }
  if (!pills.length) return stats;
  var texts = [];
  try { texts = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { texts = []; }
  var textBoxes = [];
  for (var bi = 0; bi < texts.length; bi++) {
    var tg2 = glyphBoxOf(texts[bi]) || absBoxOf(texts[bi]);
    var tf = (texts[bi].fills || [])[0];
    var lum = (tf && tf.type === 'SOLID' && tf.color) ? (0.2126 * tf.color.r + 0.7152 * tf.color.g + 0.0722 * tf.color.b) : null;
    if (tg2) textBoxes.push({ t: texts[bi], g: tg2, lum: lum });
  }
  // 变量索引只建一次：目标变量 surface-media-scrim-strong + 已绑变量 id → 变量名映射
  // （优先 _varMap，缺失时查本集合本地 COLOR 变量，与 normalizeUnboundColors 同口径）
  var varIndex = null;
  function ensureVarIndex() {
    if (varIndex) return varIndex;
    varIndex = { target: null, nameById: {} };
    if (_varMap) {
      for (var vn in _varMap) { var vv = _varMap[vn]; if (vv && vv.id) varIndex.nameById[vv.id] = vn; }
      if (_varMap['surface-media-scrim-strong']) varIndex.target = _varMap['surface-media-scrim-strong'];
    }
    try {
      var locals = figma.variables.getLocalVariables('COLOR') || [];
      for (var vi = 0; vi < locals.length; vi++) {
        if (_collection && locals[vi].variableCollectionId !== _collection.id) continue;
        if (locals[vi].id) varIndex.nameById[locals[vi].id] = locals[vi].name;
        if (!varIndex.target && locals[vi].name === 'surface-media-scrim-strong') varIndex.target = locals[vi];
      }
    } catch (e) {}
    return varIndex;
  }
  for (var pi = 0; pi < pills.length; pi++) {
    var pill = pills[pi];
    var fills = pill.fills || [];
    var fillIdx = -1;
    for (var fi = 0; fi < fills.length; fi++) {
      var fp = fills[fi];
      if (fp && fp.type === 'SOLID' && typeof fp.opacity === 'number' && fp.opacity >= 0.3 && fp.opacity <= 0.8) { fillIdx = fi; break; }
    }
    if (fillIdx < 0) continue;
    var pb = absBoxOf(pill);
    if (!pb) continue;
    var hasLightText = false;
    for (var ti = 0; ti < textBoxes.length; ti++) {
      var entry = textBoxes[ti];
      if (entry.lum === null || entry.lum <= 0.75) continue;
      var hostMatch = !!(pill.parent && entry.t.parent && entry.t.parent.id === pill.parent.id);
      var childMatch = entry.t.parent === pill;
      if (!hostMatch && !childMatch) continue;
      var g = entry.g;
      var cx = g.x + g.w / 2, cy = g.y + g.h / 2;
      if (cx < pb.x - 2 || cx > pb.x + pb.w + 2 || cy < pb.y - 2 || cy > pb.y + pb.h + 2) continue;
      hasLightText = true; break;
    }
    if (!hasLightText) continue;
    stats.hits++;
    var paint = fills[fillIdx];
    var boundId = null;
    try { if (paint.boundVariables && paint.boundVariables.color) boundId = paint.boundVariables.color.id || null; } catch (e) {}
    var varIdx = ensureVarIndex();
    if (boundId) {
      var boundName = varIdx.nameById[boundId] || '';
      if (/scrim|overlay/.test(boundName)) { stats.skippedBound++; continue; }
      stats.skippedBound++;
      continue;
    }
    var variable = varIdx.target;
    if (!variable) { stats.unmatched++; continue; }
    try {
      var nextPaint = figma.variables.setBoundVariableForPaint(paint, 'color', variable);
      try { nextPaint.opacity = paint.opacity; } catch (e) {}
      var nextFills = fills.slice();
      nextFills[fillIdx] = nextPaint;
      pill.fills = nextFills;
      stats.bound++;
    } catch (e) { stats.unmatched++; }
  }
  return stats;
}

// ---- 管理后台表格对齐（生成器侧；用户反馈：同一行内文字与级别徽标垂直中心不一致、首列文字贴卡片左边缘）----
// 坐标一律算绝对坐标，文字字形优先 absoluteRenderBounds（glyphBoxOf/absBoxOf），与既有 pass 同口径。
// 函数定义在顶层，不嵌入任何函数体（上一轮 pass 误嵌导致空转的坑不得重演）；
// 在 buildScreen 与保留态画板两条路径各以独立 try/catch 调用（置于 solidifyTranslucentPills 之后，两路径最后一条）。
// 识别与阈值：
//  - 表格卡片：RECTANGLE 圆角 ≥16、宽 ≥280、高 ≥120（不设宽上限，桌面后台表可宽于既有卡片 pass 的 460 上限）；
//    文本/胶囊归属最小包含卡片，内外层卡不双重处理，未识别为表格的卡片不动；
//  - 表头：卡片内单行 plain 文字中同字号（|Δfs| ≤0.5）、同一 y 带（字形中心距组首 ≤8）、左缘横跨 ≥40 的一群 ≥2 段，
//    取段数最多（并列取最靠上）的一群为表头；表头下方（字形中心 y > 表头字形底 −2）为数据区；
//    数据区须至少 1 行且（≥2 行或某行 ≥2 单元格）才按表格处理；
//  - 行带：优先行背景（宽 ≥卡片宽×0.6、高 24~90、顶不高于表头字形底 −4），其次水平分隔线（高 ≤3、宽 ≥卡片宽×0.5）
//    切分表头底至卡片底的区间（末带下界按分隔带典型行高中位数钳制，防卡底留白拉偏中心），
//    行背景/分隔线未覆盖的单元格补聚类（按中心 y 排序、与当前行均值中心距 ≥24 新起一行，行带为单元格节点盒并集）；
//  - 垂直：每行（含表头行）plain 文字置 textAlignVertical='CENTER'，固定框高文本框再把框高设为行高
//    （自动框高文本如 WIDTH_AND_HEIGHT 框高由内容决定，靠 CENTER + 残余中心差校正平移保证字形中心对齐行带中心）；
//    胶囊（圆角 ≥6 的 rect + 内含文字，高 16~44、宽 24~260）整体平移，
//    内文框高与胶囊高差 ≤2 时顺带置 CENTER（不改框高，胶囊已整体平移，两者同心）；
//  - 列对齐与内距：单元格左缘（plain 用字形左缘、胶囊用 rect 左缘）与表头左缘相差 ≤8 者归该列，
//    列左缘统一到表头左缘；首列左缘距卡片左 <16（且 ≥−8）时整列右移补齐到 16，
//    末列右缘距卡片右 <16（且 ≥−8）时整列左移补齐到 16，与真实实现后台表 px-4（16px）一致；
//    中间列内距平移不越过相邻列边缘；CENTER/RIGHT 水平对齐的 plain 文字只做垂直对齐、不参与列/内距平移；
//  - 幂等：字形中心差 ≤1、列左缘差 ≤1、左右内距已 ≥16 时不重复改动；
//    stats 记 tables/rows（含表头行）/cells（含表头，胶囊按 1 个计）/moved（实际改框或平移的单元格数）。
async function alignAdminTableRows(frame) {
  var stats = { tables: 0, rows: 0, cells: 0, moved: 0 };
  if (!frame || typeof frame.findAll !== 'function') return stats;
  var textNodes = [];
  try { textNodes = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { return stats; }
  var texts = [];
  for (var i0 = 0; i0 < textNodes.length; i0++) {
    var tn0 = textNodes[i0];
    var tg0 = glyphBoxOf(tn0);
    if (!tg0) continue;
    var tb0 = absBoxOf(tn0);
    texts.push({ t: tn0, g: tg0, tb: tb0 || { x: tg0.x, y: tg0.y, w: tg0.w, h: tg0.h } });
  }
  if (!texts.length) return stats;
  var rectNodes = [];
  try { rectNodes = frame.findAll(function (n) { return n.type === 'RECTANGLE' && n.visible !== false; }); } catch (e) { rectNodes = []; }
  var rects = [];
  for (var ri0 = 0; ri0 < rectNodes.length; ri0++) {
    var rb0 = absBoxOf(rectNodes[ri0]);
    if (!rb0) continue;
    rects.push({ n: rectNodes[ri0], b: rb0 });
  }
  var cards = [];
  for (var ci0 = 0; ci0 < rects.length; ci0++) {
    var cn0 = rects[ci0].n, cb0 = rects[ci0].b;
    if (!(typeof cn0.cornerRadius === 'number' && cn0.cornerRadius >= 16)) continue;
    if (cb0.w < 280 || cb0.h < 120) continue;
    cards.push({ n: cn0, b: cb0, area: cb0.w * cb0.h });
  }
  if (!cards.length) return stats;
  cards.sort(function (a, b) { return a.area - b.area; });
  function smallestCardAt(cx, cy) {
    for (var k = 0; k < cards.length; k++) {
      var b = cards[k].b;
      if (cx >= b.x + 2 && cx <= b.x + b.w - 2 && cy >= b.y - 1 && cy <= b.y + b.h) return cards[k];
    }
    return null;
  }
  var loadedFonts = {};
  async function prepCenter(t) {
    try {
      var fn = t.fontName;
      if (fn && typeof fn === 'object') {
        var key = String(fn.family || '') + '|' + String(fn.style || '');
        if (!loadedFonts[key]) { await figma.loadFontAsync(fn); loadedFonts[key] = true; }
      }
    } catch (e) {}
    try { t.textAlignVertical = 'CENTER'; } catch (e) {}
  }
  function isDescendantOf(t, anc) {
    var p = t.parent;
    var guard = 0;
    while (p && guard < 8) { if (p === anc) return true; p = p.parent; guard++; }
    return false;
  }
  function shiftEntryX(e, dx) { e.g.x += dx; e.tb.x += dx; }
  function shiftEntryY(e, dy) { e.g.y += dy; e.tb.y += dy; }
  async function applyTextCell(cell, rowCenter, rowH) {
    var e = cell.e, t = e.t;
    var dx = cell.dx || 0;
    if (t.textAlignHorizontal === 'CENTER' || t.textAlignHorizontal === 'RIGHT') dx = 0;
    var dyNow = rowCenter - (e.g.y + e.g.h / 2);
    var needVa = t.textAlignVertical !== 'CENTER';
    var hNow = (typeof t.height === 'number') ? t.height : e.tb.h;
    var needH = Math.abs(hNow - rowH) > 1;
    var autoH = !!(t.textAutoResize && t.textAutoResize !== 'NONE');
    if (Math.abs(dyNow) <= 1 && !needVa && dx === 0 && (!needH || autoH)) return false;
    var moved = false;
    if (dx !== 0) {
      try { t.x = t.x + dx; shiftEntryX(e, dx); moved = true; } catch (err) {}
    }
    if (needVa) {
      await prepCenter(t);
      if (t.textAlignVertical === 'CENTER') moved = true;
    }
    if (needH && !autoH) {
      var hBefore = (typeof t.height === 'number') ? t.height : hNow;
      try {
        if (typeof t.width === 'number') t.resize(t.width, rowH);
        else t.height = rowH;
      } catch (err) {
        try { t.height = rowH; } catch (err2) {}
      }
      if (typeof t.height === 'number' && Math.abs(t.height - hBefore) > 0.5) moved = true;
    }
    var g2 = glyphBoxOf(t);
    if (g2) {
      e.g = g2;
      var tb2 = absBoxOf(t);
      if (tb2) e.tb = tb2;
      var dy2 = rowCenter - (g2.y + g2.h / 2);
      if (Math.abs(dy2) > 1) {
        try { t.y = t.y + dy2; e.g.y += dy2; e.tb.y += dy2; moved = true; } catch (err) {}
      }
    } else if (Math.abs(dyNow) > 1) {
      try { t.y = t.y + dyNow; shiftEntryY(e, dyNow); moved = true; } catch (err) {}
    }
    return moved;
  }
  async function applyCapCell(cell, rowCenter) {
    var cap = cell.cap, rectE = cap.rect, rn = rectE.n, b = rectE.b;
    var dx = cell.dx || 0;
    var moved = false;
    for (var k = 0; k < cap.inner.length; k++) {
      var ie = cap.inner[k], it = ie.t;
      var ih = (typeof it.height === 'number') ? it.height : ie.tb.h;
      if (it.textAlignVertical === 'CENTER') continue;
      if (!(typeof rn.height === 'number') || Math.abs(ih - rn.height) > 2) continue;
      await prepCenter(it);
      if (it.textAlignVertical === 'CENTER') {
        moved = true;
        var ig = glyphBoxOf(it);
        if (ig) { ie.g = ig; var itb = absBoxOf(it); if (itb) ie.tb = itb; }
      }
    }
    var dy = rowCenter - (b.y + b.h / 2);
    var moveDx = dx, moveDy = Math.abs(dy) > 1 ? dy : 0;
    if (moveDx !== 0 || moveDy !== 0) {
      var ok = false;
      try { rn.x = rn.x + moveDx; rn.y = rn.y + moveDy; ok = true; } catch (err) {}
      if (ok) {
        b.x += moveDx; b.y += moveDy;
        for (var m = 0; m < cap.inner.length; m++) {
          var me = cap.inner[m], mt = me.t;
          if (!isDescendantOf(mt, rn)) {
            try { mt.x = mt.x + moveDx; mt.y = mt.y + moveDy; } catch (err) {}
          }
          me.g.x += moveDx; me.g.y += moveDy; me.tb.x += moveDx; me.tb.y += moveDy;
        }
        moved = true;
      }
    }
    return moved;
  }

  for (var cix = 0; cix < cards.length; cix++) {
    var card = cards[cix], cb = card.b;
    // 本卡单行文字（节点高 8~60、无换行、非空，字形中心在卡内且归属为本卡）
    var myTexts = [];
    for (var ti = 0; ti < texts.length; ti++) {
      var te = texts[ti], tt = te.t;
      var chars = String(tt.characters || '');
      if (!chars.trim() || chars.indexOf('\n') >= 0) continue;
      if (!(typeof tt.height === 'number') || tt.height < 8 || tt.height > 60) continue;
      var tcx = te.g.x + te.g.w / 2, tcy = te.g.y + te.g.h / 2;
      if (tcx < cb.x + 2 || tcx > cb.x + cb.w - 2 || tcy < cb.y - 1 || tcy > cb.y + cb.h) continue;
      if (smallestCardAt(tcx, tcy) !== card) continue;
      myTexts.push(te);
    }
    if (myTexts.length < 3) continue;
    // 本卡矩形（中心在卡内、归属本卡、非卡本体）
    var myRects = [];
    for (var rj = 0; rj < rects.length; rj++) {
      var re = rects[rj];
      if (re.n === card.n) continue;
      var rcx = re.b.x + re.b.w / 2, rcy = re.b.y + re.b.h / 2;
      if (rcx < cb.x + 2 || rcx > cb.x + cb.w - 2 || rcy < cb.y - 1 || rcy > cb.y + cb.h) continue;
      if (smallestCardAt(rcx, rcy) !== card) continue;
      myRects.push(re);
    }
    // 胶囊：圆角 rect + 内含单行文字（小面积优先认领内文，防嵌套双计）
    var capCands = [];
    for (var pj = 0; pj < myRects.length; pj++) {
      var pr = myRects[pj], pn = pr.n;
      if (!(typeof pn.cornerRadius === 'number' && pn.cornerRadius >= 6)) continue;
      if (pr.b.h < 16 || pr.b.h > 44 || pr.b.w < 24 || pr.b.w > 260) continue;
      capCands.push(pr);
    }
    capCands.sort(function (a, b) { return (a.b.w * a.b.h) - (b.b.w * b.b.h); });
    var claimed = {};
    var capsules = [];
    var capsuleRectIds = {};
    for (var pk = 0; pk < capCands.length; pk++) {
      var pc = capCands[pk];
      var inner = [];
      for (var pt = 0; pt < myTexts.length; pt++) {
        var pe = myTexts[pt];
        if (claimed[pe.t.id]) continue;
        var pcx = pe.g.x + pe.g.w / 2, pcy = pe.g.y + pe.g.h / 2;
        if (pcx < pc.b.x - 2 || pcx > pc.b.x + pc.b.w + 2 || pcy < pc.b.y - 2 || pcy > pc.b.y + pc.b.h + 2) continue;
        inner.push(pe);
      }
      if (!inner.length) continue;
      for (var pq = 0; pq < inner.length; pq++) claimed[inner[pq].t.id] = true;
      capsuleRectIds[pc.n.id] = true;
      capsules.push({ rect: pc, inner: inner });
    }
    var plain = [];
    for (var pp = 0; pp < myTexts.length; pp++) if (!claimed[myTexts[pp].t.id]) plain.push(myTexts[pp]);
    if (plain.length < 2) continue;
    // 表头：同字号、同一 y 带、左缘横跨 ≥40 的 ≥2 段群，取段数最多（并列取最靠上）
    var hCands = [];
    for (var hi = 0; hi < plain.length; hi++) {
      var he = plain[hi];
      if (!(typeof he.t.fontSize === 'number')) continue;
      hCands.push(he);
    }
    if (hCands.length < 2) continue;
    hCands.sort(function (a, b) { return (a.g.y + a.g.h / 2) - (b.g.y + b.g.h / 2) || a.g.x - b.g.x; });
    var hGroups = [];
    for (var hg = 0; hg < hCands.length; hg++) {
      var hc = hCands[hg], hcy = hc.g.y + hc.g.h / 2;
      var grp = hGroups.length ? hGroups[hGroups.length - 1] : null;
      if (!grp || Math.abs(hc.t.fontSize - grp.fs) > 0.5 || hcy - grp.firstCy > 8) {
        grp = { fs: hc.t.fontSize, firstCy: hcy, items: [] };
        hGroups.push(grp);
      }
      grp.items.push(hc);
    }
    var header = null;
    for (var hh = 0; hh < hGroups.length; hh++) {
      var hg2 = hGroups[hh];
      if (hg2.items.length < 2) continue;
      var mn = Infinity, mx = -Infinity;
      for (var hx = 0; hx < hg2.items.length; hx++) { mn = Math.min(mn, hg2.items[hx].g.x); mx = Math.max(mx, hg2.items[hx].g.x); }
      if (mx - mn < 40) continue;
      if (!header || hg2.items.length > header.items.length) header = hg2;
    }
    if (!header) continue;
    var headerIds = {};
    var headerGlyphBottom = -Infinity, headerTop = Infinity, headerBottom = -Infinity;
    for (var hd = 0; hd < header.items.length; hd++) {
      var hde = header.items[hd];
      headerIds[hde.t.id] = true;
      headerGlyphBottom = Math.max(headerGlyphBottom, hde.g.y + hde.g.h);
      headerTop = Math.min(headerTop, hde.tb.y);
      headerBottom = Math.max(headerBottom, hde.tb.y + hde.tb.h);
    }
    // 数据单元格：plain 文字 + 胶囊（中心 y 在表头字形底之下）
    var dataCells = [];
    for (var dp = 0; dp < plain.length; dp++) {
      var dpe = plain[dp];
      if (headerIds[dpe.t.id]) continue;
      if (dpe.g.y + dpe.g.h / 2 <= headerGlyphBottom - 2) continue;
      dataCells.push({ kind: 'text', e: dpe, cy: dpe.g.y + dpe.g.h / 2, left: dpe.g.x, right: dpe.g.x + dpe.g.w, top: dpe.tb.y, bottom: dpe.tb.y + dpe.tb.h, col: -1, dx: 0 });
    }
    for (var dc = 0; dc < capsules.length; dc++) {
      var dcap = capsules[dc], dcb = dcap.rect.b;
      var dccy = dcb.y + dcb.h / 2;
      if (dccy <= headerGlyphBottom - 2) continue;
      dataCells.push({ kind: 'cap', cap: dcap, cy: dccy, left: dcb.x, right: dcb.x + dcb.w, top: dcb.y, bottom: dcb.y + dcb.h, col: -1, dx: 0 });
    }
    if (dataCells.length < 2) continue;
    // 行带：行背景 > 分隔线切分 > 聚类（未覆盖单元格补聚类）
    var rowBgs = [];
    for (var rb2 = 0; rb2 < myRects.length; rb2++) {
      var rbg = myRects[rb2];
      if (capsuleRectIds[rbg.n.id]) continue;
      if (rbg.b.w < cb.w * 0.6 || rbg.b.h < 24 || rbg.b.h > 90) continue;
      if (rbg.b.y < headerGlyphBottom - 4) continue;
      if (rbg.b.x < cb.x - 2 || rbg.b.x + rbg.b.w > cb.x + cb.w + 2) continue;
      rowBgs.push(rbg.b);
    }
    rowBgs.sort(function (a, b) { return a.y - b.y; });
    var divYs = [];
    for (var dv = 0; dv < myRects.length; dv++) {
      var dvr = myRects[dv];
      if (dvr.b.h > 3 || dvr.b.w < cb.w * 0.5) continue;
      var dcy = dvr.b.y + dvr.b.h / 2;
      if (dcy <= headerGlyphBottom || dcy >= cb.y + cb.h) continue;
      divYs.push(dcy);
    }
    divYs.sort(function (a, b) { return a - b; });
    var clusterRows = function (cells) {
      var sorted = cells.slice().sort(function (a, b) { return a.cy - b.cy || a.left - b.left; });
      var out = [];
      for (var q = 0; q < sorted.length; q++) {
        var cell = sorted[q];
        var row = out.length ? out[out.length - 1] : null;
        if (!row || cell.cy - row.meanCy >= 24) {
          row = { cells: [], meanCy: cell.cy, sumCy: 0, top: cell.top, bottom: cell.bottom };
          out.push(row);
        }
        row.cells.push(cell);
        row.sumCy += cell.cy;
        row.meanCy = row.sumCy / row.cells.length;
        row.top = Math.min(row.top, cell.top);
        row.bottom = Math.max(row.bottom, cell.bottom);
      }
      return out;
    };
    var dataRows = [];
    if (rowBgs.length) {
      var unassigned = [];
      for (var bs = 0; bs < dataCells.length; bs++) {
        var bcell = dataCells[bs], hit = null;
        for (var bb2 = 0; bb2 < rowBgs.length; bb2++) {
          if (bcell.cy >= rowBgs[bb2].y - 2 && bcell.cy <= rowBgs[bb2].y + rowBgs[bb2].h + 2) { hit = rowBgs[bb2]; break; }
        }
        if (hit) {
          var brow = null;
          for (var br = 0; br < dataRows.length; br++) if (dataRows[br].bg === hit) { brow = dataRows[br]; break; }
          if (!brow) { brow = { cells: [], bg: hit, top: hit.y, bottom: hit.y + hit.h }; dataRows.push(brow); }
          brow.cells.push(bcell);
        } else unassigned.push(bcell);
      }
      var leftCluster = clusterRows(unassigned);
      for (var lc = 0; lc < leftCluster.length; lc++) dataRows.push(leftCluster[lc]);
    } else if (divYs.length) {
      var bounds = [headerGlyphBottom].concat(divYs);
      bounds.push(cb.y + cb.h);
      // 末带下界钳制：卡底可能含留白，按已定分隔带典型行高（中位数）收尾防中心拉偏
      if (bounds.length > 2) {
        var bandHs = [];
        for (var bh = 0; bh + 1 < bounds.length - 1; bh++) bandHs.push(bounds[bh + 1] - bounds[bh]);
        bandHs.sort(function (a, b) { return a - b; });
        var medH = bandHs[Math.floor(bandHs.length / 2)];
        var lastTop = bounds[bounds.length - 2];
        bounds[bounds.length - 1] = Math.min(bounds[bounds.length - 1], lastTop + medH);
      }
      for (var bw = 0; bw + 1 < bounds.length; bw++) dataRows.push({ cells: [], top: bounds[bw], bottom: bounds[bw + 1] });
      var divLeft = [];
      for (var dc3 = 0; dc3 < dataCells.length; dc3++) {
        var dcell3 = dataCells[dc3], placed = false;
        for (var bw2 = 0; bw2 < dataRows.length; bw2++) {
          if (dcell3.cy >= dataRows[bw2].top - 2 && dcell3.cy <= dataRows[bw2].bottom + 2) { dataRows[bw2].cells.push(dcell3); placed = true; break; }
        }
        if (!placed) divLeft.push(dcell3);
      }
      var divCluster = clusterRows(divLeft);
      for (var dv2 = 0; dv2 < divCluster.length; dv2++) dataRows.push(divCluster[dv2]);
    } else {
      dataRows = clusterRows(dataCells);
    }
    var normRows = [];
    for (var nr = 0; nr < dataRows.length; nr++) {
      if (dataRows[nr].cells.length && dataRows[nr].bottom > dataRows[nr].top) normRows.push(dataRows[nr]);
    }
    normRows.sort(function (a, b) { return a.top - b.top; });
    dataRows = normRows;
    var anyMulti = false;
    for (var gm = 0; gm < dataRows.length; gm++) if (dataRows[gm].cells.length >= 2) anyMulti = true;
    if (!dataRows.length || !(dataRows.length >= 2 || anyMulti)) continue;
    // 列归属与左右内距：左缘与表头左缘差 ≤8 入列；首末列不足 16 整列补齐（钳制防撞邻列）
    var sortedHeader = header.items.slice().sort(function (a, b) { return a.g.x - b.g.x; });
    var anchors = [];
    var headerCells = [];
    for (var hc2 = 0; hc2 < sortedHeader.length; hc2++) {
      var sce = sortedHeader[hc2];
      anchors.push(sce.g.x);
      headerCells.push({ kind: 'text', e: sce, left: sce.g.x, right: sce.g.x + sce.g.w, col: hc2, dx: 0 });
    }
    for (var ac = 0; ac < dataCells.length; ac++) {
      var acc = dataCells[ac], bestCol = -1, bestDiff = Infinity;
      for (var an = 0; an < anchors.length; an++) {
        var ad = Math.abs(acc.left - anchors[an]);
        if (ad <= 8 && ad < bestDiff) { bestDiff = ad; bestCol = an; }
      }
      acc.col = bestCol;
    }
    var colEdge = function (colIdx, wantLeft) {
      var v = wantLeft ? Infinity : -Infinity;
      var hcell = headerCells[colIdx];
      v = wantLeft ? Math.min(v, hcell.left) : Math.max(v, hcell.right);
      for (var q2 = 0; q2 < dataCells.length; q2++) {
        if (dataCells[q2].col !== colIdx) continue;
        v = wantLeft ? Math.min(v, dataCells[q2].left) : Math.max(v, dataCells[q2].right);
      }
      return v;
    };
    var padDx = [];
    for (var pd = 0; pd < anchors.length; pd++) padDx.push(0);
    (function () {
      var leftEdge = colEdge(0, true);
      var gapL = leftEdge - cb.x;
      if (gapL >= 16 || gapL < -8) return;
      var want = 16 - gapL;
      if (anchors.length > 1) want = Math.min(want, colEdge(1, true) - leftEdge);
      if (want > 0) padDx[0] = want;
    })();
    (function () {
      var lastIdx = anchors.length - 1;
      if (lastIdx <= 0) return;
      var rightEdge = colEdge(lastIdx, false);
      var gapR = (cb.x + cb.w) - rightEdge;
      if (gapR >= 16 || gapR < -8) return;
      var want = -(16 - gapR);
      want = Math.max(want, colEdge(lastIdx - 1, false) - colEdge(lastIdx, true));
      if (want < 0) padDx[lastIdx] = want;
    })();
    for (var hx2 = 0; hx2 < headerCells.length; hx2++) {
      var hdx = padDx[headerCells[hx2].col];
      headerCells[hx2].dx = Math.abs(hdx) <= 1 ? 0 : hdx;
    }
    for (var dx2 = 0; dx2 < dataCells.length; dx2++) {
      var dcc = dataCells[dx2];
      var colDx = dcc.col >= 0 ? anchors[dcc.col] - dcc.left : 0;
      if (Math.abs(colDx) > 60) colDx = 0;
      var totDx = colDx + (dcc.col >= 0 ? padDx[dcc.col] : 0);
      dcc.dx = Math.abs(totDx) <= 1 ? 0 : totDx;
    }
    // 识别为表格且门槛已过后才写节点：表头行 + 数据行依次对齐
    stats.tables++;
    var allRows = [{ cells: headerCells, top: headerTop, bottom: headerBottom }];
    for (var ar = 0; ar < dataRows.length; ar++) allRows.push(dataRows[ar]);
    for (var aw = 0; aw < allRows.length; aw++) {
      var arow = allRows[aw];
      var rowCenter = (arow.top + arow.bottom) / 2;
      var rowH = arow.bottom - arow.top;
      stats.rows++;
      for (var ac2 = 0; ac2 < arow.cells.length; ac2++) {
        var acell = arow.cells[ac2];
        stats.cells++;
        var did = acell.kind === 'cap' ? await applyCapCell(acell, rowCenter) : await applyTextCell(acell, rowCenter, rowH);
        if (did) stats.moved++;
      }
    }
  }
  return stats;
}

// ---- 同行垂直对齐统一（遗留项：同一行内多段单行文字 textAlignVertical 混用时字形中心漂移）----
// 坐标一律算绝对坐标，文字字形优先 absoluteRenderBounds（glyphBoxOf/absBoxOf），与既有 pass 同口径。
// 函数定义在顶层，不嵌入任何函数体，在 buildScreen 与保留态画板两条路径各以独立 try/catch 调用
// （置于 alignAdminTableRows 之后）。识别与处理：
//  - 同一行：可见单行文字（高 8~60、无换行、非空）按字形中心 y 聚类，中心距组首 ≤8px 为同带；
//  - 行带证据：组内 ≥2 段文字中心落在同一行背景内（有填充 RECTANGLE、高 20~64、宽 ≥120、
//    横跨覆盖组字形范围），或 ≥2 段文字中心分别落在胶囊底内（圆角 ≥6、高 16~44、宽 24~260、
//    有填充 RECTANGLE），行带优先行背景框、次之胶囊底并集框；无上述证据的同带组不动；
//  - 组内 ≥2 段且 textAlignVertical 混用（取值不止一种，缺省按 TOP 计）才处理：逐段置 CENTER，
//    固定框高文本（textAutoResize 为 NONE 或缺省）再把框高设为行带高；自动框高文本框高由内容
//    决定、设高会被吞，仅置 CENTER（与 alignAdminTableRows 同口径）；最后按字形中心残差平移，
//    使字形中心与行带中心差 ≤2px；
//  - 幂等：组内 textAlignVertical 已统一（全同）整组不动；组内单段已 CENTER、框高已等于行带高
//    且字形中心差 ≤2 时该段不动。stats 记 rows（实际处理的行带组数）/texts（组内段数）/moved。
async function unifyRowVa(frame) {
  var stats = { rows: 0, texts: 0, moved: 0 };
  if (!frame || typeof frame.findAll !== 'function') return stats;
  var textNodes = [];
  try { textNodes = frame.findAll(function (n) { return n.type === 'TEXT' && n.visible !== false; }); } catch (e) { return stats; }
  var items = [];
  for (var i0 = 0; i0 < textNodes.length; i0++) {
    var tn0 = textNodes[i0];
    var chars0 = String(tn0.characters || '');
    if (!chars0.trim() || chars0.indexOf('\n') >= 0) continue;
    if (typeof tn0.height !== 'number' || tn0.height < 8 || tn0.height > 60) continue;
    var tg0 = glyphBoxOf(tn0);
    if (!tg0) continue;
    var tb0 = absBoxOf(tn0);
    items.push({ t: tn0, g: tg0, tb: tb0 || { x: tg0.x, y: tg0.y, w: tg0.w, h: tg0.h } });
  }
  if (items.length < 2) return stats;
  var rects = [];
  try {
    var rectNodes = frame.findAll(function (n) { return n.type === 'RECTANGLE' && n.visible !== false && n.fills && n.fills.length; });
    for (var ri0 = 0; ri0 < rectNodes.length; ri0++) {
      var rb0 = absBoxOf(rectNodes[ri0]);
      if (!rb0) continue;
      rects.push({ n: rectNodes[ri0], b: rb0 });
    }
  } catch (e) { rects = []; }
  if (!rects.length) return stats;
  var capsules = [];
  var rowBgs = [];
  for (var rj = 0; rj < rects.length; rj++) {
    var rn = rects[rj].n, rbb = rects[rj].b;
    var isCapsule = typeof rn.cornerRadius === 'number' && rn.cornerRadius >= 6 && rbb.h >= 16 && rbb.h <= 44 && rbb.w >= 24 && rbb.w <= 260;
    if (isCapsule) capsules.push(rects[rj]);
    else if (rbb.h >= 20 && rbb.h <= 64 && rbb.w >= 120) rowBgs.push(rects[rj]);
  }
  if (!capsules.length && !rowBgs.length) return stats;
  function centerInBox(cx, cy, b, pad) {
    return cx >= b.x - pad && cx <= b.x + b.w + pad && cy >= b.y - pad && cy <= b.y + b.h + pad;
  }
  var loadedFonts = {};
  async function prepCenter(t) {
    try {
      var fn = t.fontName;
      if (fn && typeof fn === 'object' && fn.family && fn.style) {
        var key = String(fn.family) + '|' + String(fn.style);
        if (!loadedFonts[key]) { await figma.loadFontAsync(fn); loadedFonts[key] = true; }
      }
    } catch (e) {}
    try { t.textAlignVertical = 'CENTER'; } catch (e) {}
  }
  var sorted = items.slice().sort(function (a, b) { return (a.g.y + a.g.h / 2) - (b.g.y + b.g.h / 2) || a.g.x - b.g.x; });
  var groups = [];
  for (var gi = 0; gi < sorted.length; gi++) {
    var it0 = sorted[gi], cy0 = it0.g.y + it0.g.h / 2;
    var grp0 = groups.length ? groups[groups.length - 1] : null;
    if (!grp0 || cy0 - grp0.firstCy > 8) {
      grp0 = { firstCy: cy0, items: [] };
      groups.push(grp0);
    }
    grp0.items.push(it0);
  }
  for (var gj = 0; gj < groups.length; gj++) {
    var grp = groups[gj];
    if (grp.items.length < 2) continue;
    var vaSeen = {};
    for (var vj = 0; vj < grp.items.length; vj++) vaSeen[grp.items[vj].t.textAlignVertical || 'TOP'] = true;
    if (Object.keys(vaSeen).length < 2) continue;
    var minX = Infinity, maxRight = -Infinity;
    for (var mj = 0; mj < grp.items.length; mj++) {
      minX = Math.min(minX, grp.items[mj].g.x);
      maxRight = Math.max(maxRight, grp.items[mj].g.x + grp.items[mj].g.w);
    }
    var band = null;
    var bestArea = Infinity;
    for (var bj = 0; bj < rowBgs.length; bj++) {
      var rbg = rowBgs[bj].b;
      if (rbg.x > minX + 4 || rbg.x + rbg.w < maxRight - 4) continue;
      var insideCount = 0;
      for (var ij = 0; ij < grp.items.length; ij++) {
        var ie2 = grp.items[ij];
        if (centerInBox(ie2.g.x + ie2.g.w / 2, ie2.g.y + ie2.g.h / 2, rbg, 2)) insideCount++;
      }
      if (insideCount < 2) continue;
      var area2 = rbg.w * rbg.h;
      if (area2 < bestArea) { bestArea = area2; band = rbg; }
    }
    if (!band) {
      var capUnion = null;
      var capCovered = 0;
      for (var cj = 0; cj < grp.items.length; cj++) {
        var ce = grp.items[cj];
        var ccx = ce.g.x + ce.g.w / 2, ccy = ce.g.y + ce.g.h / 2;
        var bestCap = null;
        for (var ck = 0; ck < capsules.length; ck++) {
          var cpb = capsules[ck].b;
          if (!centerInBox(ccx, ccy, cpb, 2)) continue;
          if (!bestCap || cpb.w * cpb.h < bestCap.w * bestCap.h) bestCap = cpb;
        }
        if (!bestCap) continue;
        capCovered++;
        if (!capUnion) capUnion = { x: bestCap.x, y: bestCap.y, w: bestCap.w, h: bestCap.h };
        else {
          var ux2 = Math.min(capUnion.x, bestCap.x), uy2 = Math.min(capUnion.y, bestCap.y);
          var ur2 = Math.max(capUnion.x + capUnion.w, bestCap.x + bestCap.w), ub2 = Math.max(capUnion.y + capUnion.h, bestCap.y + bestCap.h);
          capUnion = { x: ux2, y: uy2, w: ur2 - ux2, h: ub2 - uy2 };
        }
      }
      if (capCovered >= 2) band = capUnion;
    }
    if (!band) continue;
    var bandCenter = band.y + band.h / 2;
    var bandH = band.h;
    stats.rows++;
    for (var tj = 0; tj < grp.items.length; tj++) {
      var entry = grp.items[tj], t = entry.t;
      stats.texts++;
      var gNow = glyphBoxOf(t) || entry.g;
      var centerDiff = bandCenter - (gNow.y + gNow.h / 2);
      var autoH = !!(t.textAutoResize && t.textAutoResize !== 'NONE');
      var hNow = (typeof t.height === 'number') ? t.height : entry.tb.h;
      var needVa = t.textAlignVertical !== 'CENTER';
      var needH = !autoH && Math.abs(hNow - bandH) > 1;
      if (!needVa && !needH && Math.abs(centerDiff) <= 2) continue;
      var moved = false;
      if (needVa) {
        await prepCenter(t);
        if (t.textAlignVertical === 'CENTER') moved = true;
      }
      if (needH) {
        var hBefore = hNow;
        try {
          if (typeof t.width === 'number') t.resize(t.width, bandH);
          else t.height = bandH;
        } catch (err) {
          try { t.height = bandH; } catch (err2) {}
        }
        if (typeof t.height === 'number' && Math.abs(t.height - hBefore) > 0.5) moved = true;
      }
      var g2 = glyphBoxOf(t) || gNow;
      var dy = bandCenter - (g2.y + g2.h / 2);
      if (Math.abs(dy) > 2) {
        try { t.y = t.y + dy; moved = true; } catch (err) {}
      }
      if (moved) stats.moved++;
    }
  }
  return stats;
}

// ---- 桌面品牌胶囊行对齐（仅桌面端；实现口径见 DesktopLayout 顶部品牌钮）----
// 坐标一律算绝对坐标（absBoxOf/glyphBoxOf）。函数定义在顶层，不嵌入任何函数体；
// buildScreen 与保留态画板两条路径各以独立 try/catch 调用（device 非 desktop 直接跳过）。
// 识别：左上角圆角 ≥24、149×38 左右（宽 124~174、高 30~46）的品牌胶囊
// （RECTANGLE 底或有填充的 FRAME，相对画板左上 80px 内），且胶囊几何内含 HotSpot 文字
// （BRAND_NAME）；多候选按相对位置最靠左上取一。其内元素按几何包含（不限父子）识别：
// Logo 为 24×24 左右（±3）非文字节点中位于品牌文字左侧者，折叠图标为品牌文字右侧的
// 14×14 左右（±2）节点（桌面实现为 26px 钮框内居中的 14 图标，优先取 14 档），无 14 档时
// 取 26×26 左右（±2）框体。按实现口径只动 x：Logo 左缘 = 胶囊左 + 13，品牌文字字形左缘
// = 胶囊左 + 45（胶囊绝对 x=20 时即绝对 65），折叠图标右缘距胶囊右内距 14（14 档图标
// 绝对 x 约 140）；任一偏差 >1px 才移动，≤1px 不动（幂等）。
// stats 记 capsules（实际处理的胶囊数）、moved 与 logoMoved/textMoved/iconMoved。
function alignBrandRow(frame, device) {
  var stats = { capsules: 0, moved: 0, logoMoved: 0, textMoved: 0, iconMoved: 0 };
  if (!frame || device !== 'desktop' || typeof frame.findAll !== 'function') return stats;
  var frameAbs = absBoxOf(frame);
  if (!frameAbs) return stats;
  function depthOf(n) {
    var d = 0, p = n && n.parent;
    while (p && p !== frame && d < 20) { d++; p = p.parent; }
    return d;
  }
  function isAncestorOf(anc, n) {
    var p = n && n.parent;
    while (p) { if (p === anc) return true; p = p.parent; }
    return false;
  }
  function centerIn(b, box, pad) {
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    return cx >= box.x - pad && cx <= box.x + box.w + pad && cy >= box.y - pad && cy <= box.y + box.h + pad;
  }
  var all = [];
  try { all = frame.findAll(function () { return true; }); } catch (e) { return stats; }
  if (!all.length) return stats;
  var brandTexts = [];
  for (var bi = 0; bi < all.length; bi++) {
    var bn = all[bi];
    if (bn.type !== 'TEXT' || bn.visible === false) continue;
    if (String(bn.characters || '').trim() !== BRAND_NAME) continue;
    var bg2 = glyphBoxOf(bn) || absBoxOf(bn);
    if (bg2) brandTexts.push({ t: bn, g: bg2 });
  }
  if (!brandTexts.length) return stats;
  var caps = [];
  for (var ci = 0; ci < all.length; ci++) {
    var cn = all[ci];
    if (cn.visible === false) continue;
    if (cn.type !== 'RECTANGLE' && cn.type !== 'FRAME') continue;
    if (typeof cn.cornerRadius !== 'number' || cn.cornerRadius < 24) continue;
    if (typeof cn.width !== 'number' || typeof cn.height !== 'number') continue;
    if (cn.width < 124 || cn.width > 174 || cn.height < 30 || cn.height > 46) continue;
    if (cn.type === 'FRAME' && !(cn.fills && cn.fills.length)) continue;
    var cb = absBoxOf(cn);
    if (!cb) continue;
    var relX = cb.x - frameAbs.x, relY = cb.y - frameAbs.y;
    if (relX < 0 || relY < 0 || relX > 80 || relY > 80) continue;
    var hit = null;
    for (var hi = 0; hi < brandTexts.length; hi++) if (centerIn(brandTexts[hi].g, cb, 4)) { hit = brandTexts[hi]; break; }
    if (!hit) continue;
    caps.push({ n: cn, b: cb, relX: relX, relY: relY, brand: hit });
  }
  if (!caps.length) return stats;
  caps.sort(function (a, b) { return (a.relY - b.relY) || (a.relX - b.relX); });
  var cap = caps[0], cb2 = cap.b, brand = cap.brand;
  stats.capsules++;
  function insideList() {
    var out = [];
    for (var ii = 0; ii < all.length; ii++) {
      var nn = all[ii];
      if (nn === cap.n || nn.visible === false) continue;
      var bb3 = absBoxOf(nn);
      if (!bb3 || !centerIn(bb3, cb2, 2)) continue;
      out.push({ n: nn, b: bb3, depth: depthOf(nn) });
    }
    return out;
  }
  var inside = insideList();
  // Logo：24×24 左右非文字节点，取品牌文字左侧、最靠左者（同 x 取浅层，避开内嵌子形）
  var logos = [];
  for (var li3 = 0; li3 < inside.length; li3++) {
    var le = inside[li3];
    if (le.n.type === 'TEXT') continue;
    if (Math.abs(le.b.w - 24) > 3 || Math.abs(le.b.h - 24) > 3) continue;
    if (le.b.x >= brand.g.x) continue;
    if (isAncestorOf(le.n, brand.t)) continue;
    logos.push(le);
  }
  logos.sort(function (a, b) { return (a.b.x - b.b.x) || (a.depth - b.depth); });
  var logo = logos.length ? logos[0] : null;
  if (logo) {
    var ldx = (cb2.x + 13) - logo.b.x;
    if (Math.abs(ldx) > 1) {
      try { logo.n.x = logo.n.x + ldx; stats.logoMoved++; stats.moved++; } catch (e) {}
    }
  }
  // 品牌文字：字形左缘对齐胶囊左 + 45
  var tdx = (cb2.x + 45) - brand.g.x;
  if (Math.abs(tdx) > 1) {
    try { brand.t.x = brand.t.x + tdx; stats.textMoved++; stats.moved++; } catch (e) {}
  }
  // 折叠图标：品牌文字右侧 14×14 左右优先（26 框内图标），无则 26×26 框体；右内距 14
  function iconCandidates(size, tol) {
    var out = [];
    for (var ki = 0; ki < inside.length; ki++) {
      var ke = inside[ki];
      if (ke.n.type === 'TEXT') continue;
      if (logo && ke.n === logo.n) continue;
      if (logo && isAncestorOf(logo.n, ke.n)) continue;
      if (Math.abs(ke.b.w - size) > tol || Math.abs(ke.b.h - size) > tol) continue;
      if (ke.b.x + ke.b.w / 2 <= brand.g.x) continue;
      out.push(ke);
    }
    out.sort(function (a, b) { return (a.depth - b.depth) || (a.b.x - b.b.x); });
    return out;
  }
  var icons14 = iconCandidates(14, 2);
  var icon = icons14.length ? icons14[0] : null;
  if (!icon) {
    var icons26 = iconCandidates(26, 2);
    if (icons26.length) icon = icons26[0];
  }
  if (icon) {
    var idx2 = (cb2.x + cb2.w - 14) - (icon.b.x + icon.b.w);
    if (Math.abs(idx2) > 1) {
      try { icon.n.x = icon.n.x + idx2; stats.iconMoved++; stats.moved++; } catch (e) {}
    }
  }
  return stats;
}
function isCustomizedFrame(node) {
  if (!node) return false;
  var name = node.name || '';
  if (name.indexOf('首页信息流') >= 0) return true;
  try {
    if (typeof node.findAll === 'function') {
      var custom = node.findAll(function (child) {
        var cid = child.id || '';
        var cname = child.name || '';
        if (cid.indexOf('25:') === 0) return true;
        if (cname.indexOf('独立滚动区域') >= 0 ||
            cname.indexOf('保留原有卡片') >= 0 ||
            cname.indexOf('信息流卡片') >= 0 ||
            cname.indexOf('Auto Layout') >= 0) {
          return true;
        }
        return false;
      });
      if (custom && custom.length > 0) return true;
    }
  } catch (e) {}
  return false;
}

async function buildScreensPage(page, device) {
  await safeSetCurrentPage(page);
  try {
    if (typeof page.loadAsync === 'function') {
      await page.loadAsync();
    }
  } catch (e) {}

  var screens = SPEC.screens.filter(function (s) { return s.device === device; });
  var columns = device === 'desktop' ? 1 : device === 'tablet' ? 2 : 3;
  var gapX = device === 'desktop' ? 80 : 96;
  var gapY = 120;
  var startX = 0;
  var startY = 0;
  var rowH = 0;

  var existingChildren = page.children ? page.children.slice() : [];
  var existingMap = {};
  for (var k = 0; k < existingChildren.length; k++) {
    var child = existingChildren[k];
    var cname = child.name || '';
    var title = cname.split('  ·  ')[0].trim();
    if (title) existingMap[title] = child;
    existingMap[cname] = child;
  }

  var preserved = 0;
  var updated = 0;

  for (var i = 0; i < screens.length; i++) {
    var col = i % columns;
    var row = Math.floor(i / columns);
    var screen = screens[i];
    var x = startX + col * (screen.w + gapX);
    var y = startY + row * (rowH + gapY);
    if (col === 0) rowH = screen.h + (SAFE_TOP[device] || 0);

    var existing = existingMap[screen.title] || existingMap[screen.title + '  ·  ' + screen.route];
    if (existing && isCustomizedFrame(existing)) {
      preserved++;
      // 对保留的自定义画板（如「首页信息流」）执行微创优化与安全区注入：
      try {
        // 1. 开启滚动容器剪裁，杜绝卡片底部从 TabBar 漏出
        if (typeof existing.findAll === 'function') {
          var scrollAreas = existing.findAll(function (c) {
            return (c.id && c.id.indexOf('25:') === 0) || (c.name && c.name.indexOf('独立滚动区域') >= 0);
          });
          for (var sa = 0; sa < scrollAreas.length; sa++) {
            scrollAreas[sa].clipsContent = true;
          }

          // 2. 修复已有 TabBar 导航文字压在图标上的历史重叠
          var tabTexts = existing.findAll(function (c) {
            return c.type === 'TEXT' && (c.name === '首页' || c.name === '附近' || c.name === '消息' || c.name === '我的');
          });
          for (var ti = 0; ti < tabTexts.length; ti++) {
            var tt = tabTexts[ti];
            if (tt.y < 42) tt.y = 42;
          }
        }

        // 3. 清理历史遗留系统状态栏并按需补齐底部手势条（遵循准则 §7 去系统化）
        var hasHome = false;
        if (existing.children) {
          for (var ci = existing.children.length - 1; ci >= 0; ci--) {
            var ch = existing.children[ci];
            if (ch.name && (ch.name.indexOf('Status Bar') >= 0 || ch.name === '9:41')) {
              try { ch.remove(); } catch (e) {}
            }
            if (ch.name && ch.name.indexOf('Home Indicator') >= 0) hasHome = true;
          }
        }
        if (!hasHome && screen.device === 'mobile') {
          await addHomeIndicator(existing, false);
        }

        // 4. 顶部状态栏安全区：画板扩高到「视口高 + inset」，内容整体下移
        var insetP = SAFE_TOP[screen.device] || 0;
        var targetH = screen.h + insetP;
        if (Math.abs(existing.height - targetH) > 1) {
          var oldH = existing.height;
          existing.resize(existing.width, targetH);
          if (targetH > oldH) { try { applySafeTopInset(existing, screen.w, oldH, targetH - oldH); } catch (e) {} }
        }
        try { filterDebugText(existing); } catch (e) {}
        try { await centerBoxedLabels(existing); } catch (e) {}
        try { await alignRowLabels(existing); } catch (e) {}
        try { centerNarrowPillClusters(existing); } catch (e) {}
        try { lowerHeaderBackdrops(existing); } catch (e) {}
        try { clampPillsInsideCards(existing); } catch (e) {}
        try { centerIconTextGroups(existing); } catch (e) {}
        try { normalizeRowTextInset(existing); } catch (e) {}
        try { insetBoxedText(existing); } catch (e) {}
        try { await centerAvatarInitials(existing); } catch (e) {}
        try { alignHeaderAxis(existing); } catch (e) {}
        try { alignNavItems(existing); } catch (e) {}
        try { alignRowBaselines(existing); } catch (e) {}
        try { normalizeUnboundColors(existing); } catch (e) {}
        try { applySafeBottomInset(existing, screen.device); } catch (e) {}
        try { normalizeCardTextInsets(existing); } catch (e) {}
        try { await clampCardText(existing); } catch (e) {}
        try { insetCornerText(existing); } catch (e) {}
        try { solidifyTranslucentPills(existing); } catch (e) {}
        try { await alignAdminTableRows(existing); } catch (e) {}
        try { await unifyRowVa(existing); } catch (e) {}
        try { alignBrandRow(existing, screen.device); } catch (e) {}
      } catch (e) {}
      continue;
    }

    if (existing) {
      try { existing.remove(); } catch (e) {}
    }

    await buildScreen(page, screen, x, y);
    updated++;
    if (i % 2 === 1) await new Promise(function (r) { setTimeout(r, 0); });
  }

  if (preserved > 0) {
    try {
      figma.notify('HotSpot：' + page.name + '（' + updated + ' 个画板修复刷新，' + preserved + ' 个自定义画板已保留）');
    } catch (e) {}
  }
}

// ---------- 设计规范页 ----------
function simpleRect(parent, x, y, w, h, fill, radius, border, strokeWeight) {
  var rect = figma.createRectangle();
  parent.appendChild(rect);
  rect.x = x; rect.y = y;
  rect.resize(w, h);
  if (radius) applyRadius(rect, radius);
  rect.fills = fill ? [solidPaint(fill, 1)] : [];
  if (border) {
    rect.strokes = [solidPaint(border, 1)];
    rect.strokeWeight = strokeWeight || 1;
    try { rect.strokeAlign = 'INSIDE'; } catch (e) {}
  }
  return rect;
}

async function sectionTitle(parent, x, y, text) {
  return addText(parent, { x: x, y: y, w: 1600, h: 40, text: text, size: 30, weight: 700, color: 'text-primary' });
}

async function buildModePanel(parent, x, y, mode) {
  var panel = figma.createFrame();
  parent.appendChild(panel);
  panel.name = 'mode/' + mode;
  panel.x = x; panel.y = y;
  panel.resize(250, 210);
  panel.cornerRadius = 16;
  panel.fills = [solidPaint('surface-primary', 1)];
  try { panel.setExplicitVariableModeForCollection(_collection, _modeIds[mode]); } catch (e) {}
  await addText(panel, { x: 14, y: 12, w: 220, h: 20, text: mode.replace('-', ' · '), size: 13, weight: 600, color: 'text-primary' });
  var keys = ['surface-page', 'surface-primary', 'text-primary', 'accent-default', 'status-online', 'status-danger'];
  for (var i = 0; i < keys.length; i++) {
    var sx = 14 + (i % 3) * 72;
    var sy = 44 + Math.floor(i / 3) * 78;
    simpleRect(panel, sx, sy, 60, 40, keys[i], 10);
    await addText(panel, { x: sx, y: sy + 44, w: 70, h: 14, text: keys[i], size: 9, weight: 400, color: 'text-secondary' });
  }
  return panel;
}

async function buildDesignSystemPage(page) {
  await safeSetCurrentPage(page);
  var existingChildren = page.children ? page.children.slice() : [];
  var hasCustom = false;
  for (var c = 0; c < existingChildren.length; c++) {
    if (isCustomizedFrame(existingChildren[c])) { hasCustom = true; break; }
  }
  if (!hasCustom) {
    await clearPage(page);
  }
  var y = 0;
  await addText(page, { x: 0, y: 0, w: 1800, h: 64, text: 'HotSpot 设计规范 · Design System', size: 44, weight: 700, color: 'text-primary' });
  await addText(page, { x: 0, y: 64, w: 1800, h: 28, text: '由前端代码 token 与实时页面结构生成；主题/明暗通过 Figma Variables 的 6 个模式切换。', size: 14, weight: 400, color: 'text-secondary' });
  y = 130;
  await sectionTitle(page, 0, y, '主题 × 明暗（6 模式）');
  y += 50;
  for (var mi = 0; mi < SPEC.meta.modes.length; mi++) await buildModePanel(page, mi * 280, y, SPEC.meta.modes[mi]);
  y += 250;
  await sectionTitle(page, 0, y, '语义色 Semantic Colors');
  y += 50;
  var colorVars = [];
  for (var vi = 0; vi < SPEC.variables.length; vi++) {
    var name = SPEC.variables[vi].name;
    if (name.indexOf('palette-') !== 0) colorVars.push(name);
  }
  var perRow = 6, cellW = 250, cellH = 62;
  for (var ci = 0; ci < colorVars.length; ci++) {
    var cx = (ci % perRow) * cellW;
    var cy = y + Math.floor(ci / perRow) * cellH;
    simpleRect(page, cx, cy, 56, 44, colorVars[ci], 10);
    await addText(page, { x: cx + 66, y: cy + 4, w: 180, h: 16, text: colorVars[ci], size: 11, weight: 600, color: 'text-primary' });
    await addText(page, { x: cx + 66, y: cy + 22, w: 180, h: 16, text: (SPEC.tokenColors[colorVars[ci]] || ''), size: 10, weight: 400, color: 'text-secondary' });
  }
  y += Math.ceil(colorVars.length / perRow) * cellH + 50;
  await sectionTitle(page, 0, y, '字号 Typography');
  y += 50;
  var sizes = [10, 11, 12, 14, 18, 20, 24, 30, 36];
  for (var si = 0; si < sizes.length; si++) await addText(page, { x: 0, y: y + si * 46, w: 700, h: 40, text: 'HotSpot 城市此刻 / ' + sizes[si] + 'px', size: sizes[si], weight: si > 5 ? 700 : 500, color: 'text-primary' });
  y += sizes.length * 46 + 40;
  await sectionTitle(page, 0, y, '圆角 Radius');
  y += 50;
  var radii = [12, 16, 20, 24, 28];
  for (var r2 = 0; r2 < radii.length; r2++) {
    simpleRect(page, r2 * 120, y, 90, 72, 'accent-soft', radii[r2], 'accent-border');
    await addText(page, { x: r2 * 120, y: y + 80, w: 100, h: 16, text: 'radius ' + radii[r2], size: 11, weight: 500, color: 'text-secondary' });
  }
  y += 130;
  y = await buildMotionSection(page, y);
  y += 60;
  await sectionTitle(page, 0, y, '组件 Components');
  y += 50;
  await buildComponents(page, y);
}

async function buildMotionSection(page, startY) {
  var y = startY;
  await sectionTitle(page, 0, y, '动效规范与节奏 Motion & Rhythm');
  y += 44;
  await addText(page, {
    x: 0,
    y: y,
    w: 1600,
    h: 24,
    text: '基于 HotSpot 全端动效契约（Web + HarmonyOS ArkUI）：统一时间刻度标尺、物理缓动曲线与无障碍降级规范。',
    size: 13,
    weight: 400,
    color: 'text-secondary'
  });
  y += 48;

  var leftX = 0;
  var rightX = 820;
  var topY = y;

  // 1. 时间刻度标尺 (Duration Scale) - 左列 (x: 0, w: 780)
  await addText(page, { x: leftX, y: topY, w: 500, h: 26, text: '时间刻度标尺 Duration Tokens', size: 18, weight: 700, color: 'text-primary' });
  await addText(page, { x: leftX, y: topY + 28, w: 700, h: 18, text: '全端统一 10 档时间节奏（CSS: --cst-motion-*  ·  JS: MOTION.*  ·  ArkUI: MotionUtil）', size: 11, weight: 400, color: 'text-secondary' });

  var motionTokens = [
    { token: 'instant', ms: 100, desc: '按压微触觉：按钮点按 (active:scale-0.98)、列表项轻量按压' },
    { token: 'contentFade', ms: 110, desc: '平滑内容过渡：骨架屏到真实内容淡入、分类筛选切换' },
    { token: 'enter', ms: 120, desc: '页面进场路由：客户端页面平移淡入 (opacity 0.6→1, y 2px→0)' },
    { token: 'rapid / exit', ms: 150, desc: '快速退场与状态消失：Toast 移除、空态入场、轻量淡出' },
    { token: 'snappy', ms: 180, desc: '敏捷交互操作：Tab 指示滑块切换、Toggle 开关切态' },
    { token: 'standard / pop', ms: 220, desc: '标准交互与状态反馈：点赞/收藏弹跳 (pop)、卡片悬停浮起' },
    { token: 'relaxed', ms: 260, desc: '舒缓结构展开：底部抽屉 (BottomSheet) 自底滑出、模态浮现' },
    { token: 'spring', ms: 300, desc: '物理弹性回弹：弹性超调 (overshoot) 动画、拖拽回正' },
    { token: 'slow', ms: 400, desc: '大结构变形：展开折叠复杂容器、大卡片转场展开' },
    { token: 'skeleton', ms: 1500, desc: '骨架流光循环：加载骨架屏 shimmer 呼吸周期 (4.5s 停在静态)' }
  ];

  var barStartY = topY + 56;
  var maxMs = 400;
  for (var i = 0; i < motionTokens.length; i++) {
    var item = motionTokens[i];
    var rowY = barStartY + i * 50;
    simpleRect(page, leftX, rowY, 780, 42, 'surface-subtle', 10);
    var barW = Math.max(36, Math.min(240, Math.round((Math.min(item.ms, maxMs) / maxMs) * 210) + 30));
    simpleRect(page, leftX + 6, rowY + 6, barW, 30, 'accent-soft-bg', 8, 'accent-border');
    await addText(page, { x: leftX + 16, y: rowY + 13, w: 90, h: 16, text: item.ms + 'ms', size: 12, weight: 700, color: 'text-on-accent' });
    await addText(page, { x: leftX + 260, y: rowY + 7, w: 200, h: 16, text: '--cst-motion-' + item.token, size: 12, weight: 600, color: 'text-primary' });
    await addText(page, { x: leftX + 260, y: rowY + 23, w: 500, h: 14, text: item.desc, size: 10, weight: 400, color: 'text-secondary' });
  }
  var leftH = barStartY + motionTokens.length * 50 - topY;

  // 2. 物理缓动曲线 (Easing Curves) - 右列 (x: 820, w: 780)
  await addText(page, { x: rightX, y: topY, w: 500, h: 26, text: '物理缓动曲线 Easing Curves', size: 18, weight: 700, color: 'text-primary' });
  await addText(page, { x: rightX, y: topY + 28, w: 700, h: 18, text: '统一采用物理拟真贝塞尔曲线，禁止组件内联手写魔法数字', size: 11, weight: 400, color: 'text-secondary' });

  // Card 1: Standard
  var c1Y = topY + 56;
  simpleRect(page, rightX, c1Y, 780, 240, 'surface-primary', 16, 'border-default');
  await addText(page, { x: rightX + 24, y: c1Y + 20, w: 450, h: 22, text: '平滑减速入场 · Standard Curve', size: 15, weight: 700, color: 'text-primary' });
  await addText(page, { x: rightX + 24, y: c1Y + 46, w: 500, h: 18, text: 'cubic-bezier(0.22, 1, 0.36, 1)  ·  --cst-ease-standard', size: 12, weight: 600, color: 'accent-default' });
  await addText(page, { x: rightX + 24, y: c1Y + 74, w: 460, h: 64, text: '全端通用的物理平滑曲线。用于页面进场、卡片悬停抬升、底部抽屉滑出等一切位移与淡入交互。\n初始启动轻盈无突兀感，末段柔和减速入泊，完全消除硬停冲击感。', size: 11, weight: 400, color: 'text-secondary' });

  // Standard 曲线预览图
  simpleRect(page, rightX + 510, c1Y + 24, 240, 190, 'surface-subtle', 12, 'border-subtle');
  simpleRect(page, rightX + 530, c1Y + 170, 200, 2, 'border-default');
  simpleRect(page, rightX + 530, c1Y + 50, 2, 120, 'border-default');
  var standardPts = [0, 0.38, 0.65, 0.82, 0.91, 0.96, 0.98, 0.99, 1.0, 1.0];
  for (var p = 0; p < standardPts.length - 1; p++) {
    var px1 = rightX + 530 + p * 22;
    var py1 = c1Y + 170 - standardPts[p] * 105;
    var px2 = rightX + 530 + (p + 1) * 22;
    var py2 = c1Y + 170 - standardPts[p + 1] * 105;
    simpleRect(page, px1, Math.min(py1, py2), 22, Math.max(3, Math.abs(py1 - py2) + 2), 'accent-default', 1);
  }
  await addText(page, { x: rightX + 530, y: c1Y + 174, w: 200, h: 16, text: '0% → 100% 柔和平滑减速', size: 10, weight: 500, align: 'center', color: 'text-secondary' });

  // Card 2: Bounce
  var c2Y = c1Y + 260;
  simpleRect(page, rightX, c2Y, 780, 240, 'surface-primary', 16, 'border-default');
  await addText(page, { x: rightX + 24, y: c2Y + 20, w: 450, h: 22, text: '弹性超调回弹 · Bounce Curve (Overshoot)', size: 15, weight: 700, color: 'text-primary' });
  await addText(page, { x: rightX + 24, y: c2Y + 46, w: 500, h: 18, text: 'cubic-bezier(0.34, 1.56, 0.64, 1)  ·  --cst-ease-bounce', size: 12, weight: 600, color: 'accent-default' });
  await addText(page, { x: rightX + 24, y: c2Y + 74, w: 460, h: 64, text: '带有物理超调回弹的弹性曲线。专用于点赞 pop 放大、开关 Toggle 滑块吸附、悬浮按钮 (FAB) 弹出。\n其最高点冲出标准终态 ~18%（Overshoot），随后自然被弹簧拉回，富有动态生命力。', size: 11, weight: 400, color: 'text-secondary' });

  // Bounce 曲线预览图
  simpleRect(page, rightX + 510, c2Y + 24, 240, 190, 'surface-subtle', 12, 'border-subtle');
  simpleRect(page, rightX + 530, c2Y + 170, 200, 2, 'border-default');
  simpleRect(page, rightX + 530, c2Y + 50, 2, 120, 'border-default');
  simpleRect(page, rightX + 530, c2Y + 80, 200, 1, 'accent-border');
  var bouncePts = [0, 0.42, 0.88, 1.14, 1.18, 1.12, 1.05, 1.01, 1.0, 1.0];
  for (var bp = 0; bp < bouncePts.length - 1; bp++) {
    var bpx1 = rightX + 530 + bp * 22;
    var bpy1 = c2Y + 170 - bouncePts[bp] * 76;
    var bpx2 = rightX + 530 + (bp + 1) * 22;
    var bpy2 = c2Y + 170 - bouncePts[bp + 1] * 76;
    simpleRect(page, bpx1, Math.min(bpy1, bpy2), 22, Math.max(3, Math.abs(bpy1 - bpy2) + 2), 'status-warning', 1);
  }
  await addText(page, { x: rightX + 530, y: c2Y + 174, w: 200, h: 16, text: '过冲 +18% 物理回弹', size: 10, weight: 500, align: 'center', color: 'text-secondary' });

  y = topY + Math.max(leftH, 530) + 60;

  // 3. 核心交互动效模式 (Core Interactive Motion Patterns) - 6 张卡片
  await addText(page, { x: 0, y: y, w: 800, h: 26, text: '核心交互动效模式 Interactive Patterns', size: 18, weight: 700, color: 'text-primary' });
  await addText(page, { x: 0, y: y + 28, w: 1000, h: 18, text: '展示 6 组核心交互的起止状态、时间节奏与物理补间逻辑', size: 11, weight: 400, color: 'text-secondary' });
  y += 56;

  var patterns = [
    {
      title: '1. 按压触觉微缩放 Button Tap Press',
      timing: '100ms instant · ease-out',
      code: 'active:scale-[0.98] · pressScale',
      desc: '按下时等比内缩 2%，松手瞬时回正；禁止改变实际布局尺寸，保证点击手感稳健无错位。',
      renderMini: async function(p, bx, by) {
        simpleRect(p, bx + 24, by + 16, 110, 36, 'accent-default', 18);
        await addText(p, { x: bx + 24, y: by + 26, w: 110, h: 16, text: 'Normal 100%', size: 11, weight: 600, align: 'center', color: 'text-on-accent' });
        await addText(p, { x: bx + 144, y: by + 24, w: 30, h: 20, text: '→', size: 16, weight: 700, align: 'center', color: 'text-secondary' });
        simpleRect(p, bx + 184, by + 18, 106, 32, 'accent-default', 16);
        await addText(p, { x: bx + 184, y: by + 26, w: 106, h: 16, text: 'Pressed 98%', size: 11, weight: 600, align: 'center', color: 'text-on-accent' });
      }
    },
    {
      title: '2. 弹簧开关与滑块 Toggle Switch',
      timing: '180ms snappy · --cst-ease-bounce',
      code: 'translateX(22px) · overshoot bounce',
      desc: '开关激活时滑块横移并在泊位产生微弹回弹；背景底色同时由中性灰向 accent 品牌色平滑过渡。',
      renderMini: async function(p, bx, by) {
        simpleRect(p, bx + 36, by + 18, 52, 32, 'surface-toggle-off', 16, 'border-default');
        var thumb1 = figma.createEllipse(); p.appendChild(thumb1); thumb1.x = bx + 40; thumb1.y = by + 22; thumb1.resize(24, 24); thumb1.fills = [solidPaint('surface-toggle-thumb', 1)];
        await addText(p, { x: bx + 116, y: by + 24, w: 30, h: 20, text: '→', size: 16, weight: 700, align: 'center', color: 'text-secondary' });
        simpleRect(p, bx + 176, by + 18, 52, 32, 'accent-default', 16);
        var thumb2 = figma.createEllipse(); p.appendChild(thumb2); thumb2.x = bx + 200; thumb2.y = by + 22; thumb2.resize(24, 24); thumb2.fills = [solidPaint('surface-toggle-thumb', 1)];
      }
    },
    {
      title: '3. 分段选项指示器 Tabs Indicator',
      timing: '180ms snappy · --cst-ease-standard',
      code: 'transform: translateX(...) · pill slider',
      desc: '选项卡激活底胶囊平滑滑移至新激活项；文字颜色在滑移过程中平滑互换，无视觉闪烁。',
      renderMini: async function(p, bx, by) {
        simpleRect(p, bx + 16, by + 18, 270, 32, 'surface-subtle', 16);
        simpleRect(p, bx + 20, by + 21, 84, 26, 'accent-default', 13);
        await addText(p, { x: bx + 20, y: by + 26, w: 84, h: 16, text: '全部', size: 11, weight: 600, align: 'center', color: 'text-on-accent' });
        await addText(p, { x: bx + 108, y: by + 26, w: 84, h: 16, text: '附近', size: 11, weight: 500, align: 'center', color: 'text-secondary' });
        await addText(p, { x: bx + 196, y: by + 26, w: 84, h: 16, text: '关注', size: 11, weight: 500, align: 'center', color: 'text-secondary' });
      }
    },
    {
      title: '4. 状态激活弹跳 State Pop (点赞/收藏)',
      timing: '220ms standard · --cst-ease-bounce',
      code: 'scale(1) → scale(1.18) → scale(1)',
      desc: '状态由未激活变为激活时播放两段超调弹跳；仅在点击时触发一次，数据同步或初次加载不播。',
      renderMini: async function(p, bx, by) {
        simpleRect(p, bx + 50, by + 20, 30, 30, 'surface-subtle', 15, 'border-default');
        await addText(p, { x: bx + 50, y: by + 24, w: 30, h: 22, text: '♡', size: 18, weight: 700, align: 'center', color: 'text-secondary' });
        await addText(p, { x: bx + 120, y: by + 24, w: 30, h: 20, text: '→', size: 16, weight: 700, align: 'center', color: 'text-secondary' });
        simpleRect(p, bx + 180, by + 16, 38, 38, 'status-danger-bg', 19);
        await addText(p, { x: bx + 180, y: by + 22, w: 38, h: 26, text: '♥', size: 22, weight: 700, align: 'center', color: 'status-danger' });
      }
    },
    {
      title: '5. 卡片桌面悬浮微抬升 Card Hover Lift',
      timing: '220ms standard · --cst-ease-standard',
      code: 'translateY(-2px) + shadow-raised-md',
      desc: '鼠标悬停在内容卡片上时，卡片上浮 2px 并投下柔和中档阴影；指针离开平滑复位，提供触手可及的深度反馈。',
      renderMini: async function(p, bx, by) {
        simpleRect(p, bx + 24, by + 20, 110, 36, 'surface-primary', 10, 'border-default');
        await addText(p, { x: bx + 24, y: by + 30, w: 110, h: 16, text: 'Default (y=0)', size: 10, weight: 500, align: 'center', color: 'text-secondary' });
        await addText(p, { x: bx + 144, y: by + 26, w: 30, h: 20, text: '→', size: 16, weight: 700, align: 'center', color: 'text-secondary' });
        simpleRect(p, bx + 184, by + 16, 110, 36, 'surface-primary', 10, 'accent-border');
        await addText(p, { x: bx + 184, y: by + 26, w: 110, h: 16, text: 'Lifted (y=-2px)', size: 10, weight: 600, align: 'center', color: 'accent-default' });
      }
    },
    {
      title: '6. 底部抽屉滑出 Bottom Sheet Transition',
      timing: '260ms relaxed · --cst-ease-standard',
      code: 'translateY(100% → 0%) + scrim fade',
      desc: '抽屉自视口底部顺滑升起，半透明遮罩同步淡入；关闭时反向滑出视口，手势拖拽具备物理阻尼。',
      renderMini: async function(p, bx, by) {
        simpleRect(p, bx + 70, by + 12, 160, 52, 'surface-subtle', [14, 14, 0, 0], 'border-default');
        simpleRect(p, bx + 130, by + 18, 40, 4, 'border-default', 2);
        await addText(p, { x: bx + 70, y: by + 30, w: 160, h: 18, text: 'BottomSheet 260ms', size: 11, weight: 600, align: 'center', color: 'text-primary' });
      }
    }
  ];

  var patCols = 3, patW = 510, patH = 220;
  for (var pi = 0; pi < patterns.length; pi++) {
    var pItem = patterns[pi];
    var col = pi % patCols;
    var row = Math.floor(pi / patCols);
    var px = col * (patW + 35);
    var py = y + row * (patH + 25);

    simpleRect(page, px, py, patW, patH, 'surface-primary', 16, 'border-default');
    await addText(page, { x: px + 20, y: py + 16, w: patW - 40, h: 20, text: pItem.title, size: 13, weight: 700, color: 'text-primary' });
    await addText(page, { x: px + 20, y: py + 38, w: patW - 40, h: 16, text: pItem.timing + '  ·  ' + pItem.code, size: 11, weight: 600, color: 'accent-default' });
    await addText(page, { x: px + 20, y: py + 58, w: patW - 40, h: 42, text: pItem.desc, size: 11, weight: 400, color: 'text-secondary' });

    simpleRect(page, px + 20, py + 112, patW - 40, 84, 'surface-subtle', 10);
    await pItem.renderMini(page, px + 20, py + 112);
  }

  y += Math.ceil(patterns.length / patCols) * (patH + 25) + 36;

  // 4. 无障碍与减弱动态规范 Accessibility & Reduced Motion
  simpleRect(page, 0, y, 1600, 115, 'surface-island', 16, 'border-default');
  await addText(page, { x: 24, y: y + 16, w: 1550, h: 22, text: '无障碍与减弱动态契约 · Accessibility & Reduced Motion (prefers-reduced-motion: reduce)', size: 14, weight: 700, color: 'text-primary' });
  await addText(page, {
    x: 24,
    y: y + 42,
    w: 1550,
    h: 56,
    text: '当系统偏好或无障碍设置开启「减少动态」时，全端严格执行以下契约：\n1. 位移 (translateY)、几何缩放 (scale) 与装饰性脉冲 (pulse) 强制置 0（duration = 0ms），直接以终态形态呈现，杜绝视觉晃动；\n2. 仅保留轻量淡入 (opacity fade) 或瞬时直出；骨架屏停留在静态微灰填充；\n3. Web 端由 lib/motion.ts 的 prefersReducedMotion() 统一守卫，HarmonyOS 端由 MotionUtil.ets 统一拦截。',
    size: 11,
    weight: 400,
    color: 'text-secondary'
  });

  y += 140;
  return y;
}

async function makeComponent(parent, name, w, h, x, y) {
  var comp = figma.createComponent();
  parent.appendChild(comp);
  comp.name = name;
  comp.resize(w, h);
  comp.x = x; comp.y = y;
  comp.fills = [];
  return comp;
}

async function buildComponents(page, startY) {
  var y = startY;
  var tones = [
    ['primary', 'accent-default', 'text-on-accent', null],
    ['secondary', 'surface-primary', 'text-primary', 'border-default'],
    ['soft', 'surface-subtle', 'text-primary', null],
    ['ghost', null, 'text-primary', null],
    ['danger', 'status-danger', 'text-on-accent', null]
  ];
  var sizes = [['SM', 32, 12], ['MD', 42, 14], ['LG', 48, 14]];
  for (var ti = 0; ti < tones.length; ti++) {
    for (var sz = 0; sz < sizes.length; sz++) {
      var t = tones[ti], s = sizes[sz];
      var comp = await makeComponent(page, 'Button/' + t[0] + '/' + s[0], 130, s[1], ti * 150, y + sz * 60);
      simpleRect(comp, 0, 0, 130, s[1], t[1], 999, t[3]);
      await addText(comp, { x: 0, y: (s[1] - 18) / 2, w: 130, h: 18, text: '按钮 Button', size: s[2], weight: 600, align: 'center', color: t[2] });
    }
  }
  y += 200;
  // C52：四态表面/描边对齐三端实现 —— 常态 field-bg/field-border 1px；focus/error 2px 单层边界；disabled 底 field-bg-disabled（= surface-subtle）/ border-subtle 1px
  var states = [
    ['default', 'field-bg', 'field-border', 1, '输入内容'],
    ['focus', 'field-bg', 'accent-default', 2, '聚焦状态'],
    ['error', 'field-bg', 'status-danger', 2, '格式不正确'],
    ['disabled', 'field-bg-disabled', 'border-subtle', 1, '不可编辑']
  ];
  for (var ii = 0; ii < states.length; ii++) {
    var inp = await makeComponent(page, 'Input/' + states[ii][0], 220, 43, ii * 240, y);
    simpleRect(inp, 0, 0, 220, 43, states[ii][1], 16, states[ii][2], states[ii][3]);
    await addText(inp, { x: 14, y: 12, w: 190, h: 20, text: states[ii][4], size: 13, weight: 400, color: 'text-secondary' });
  }
  y += 90;
  var badges = [['accent', 'accent-soft-bg', 'text-accent-on-soft'], ['online', 'status-online-bg', 'text-status-online-on-soft'], ['warning', 'status-warning-bg', 'text-status-warning-on-soft'], ['danger', 'status-danger-bg', 'text-status-danger-on-soft']];
  for (var bi = 0; bi < badges.length; bi++) {
    var badge = await makeComponent(page, 'Badge/' + badges[bi][0], 88, 24, bi * 110, y);
    simpleRect(badge, 0, 0, 88, 24, badges[bi][1], 999);
    await addText(badge, { x: 0, y: 4, w: 88, h: 16, text: badges[bi][0], size: 11, weight: 500, align: 'center', color: badges[bi][2] });
  }
  y += 60;
  var tabs = await makeComponent(page, 'Tabs/Pills', 300, 34, 0, y);
  simpleRect(tabs, 0, 0, 300, 34, 'surface-subtle', 17);
  // C58：segmented 选中块填满轨道高（3 等分 gap 4 → 97.33×34 r17），选中项加右侧 ✓（gap 4）
  simpleRect(tabs, 0, 0, 97.33, 34, 'accent-default', 17);
  await addText(tabs, { x: 28.67, y: 10.5, w: 22, h: 16, text: '全部', size: 11, weight: 600, color: 'text-on-accent' });
  await addText(tabs, { x: 139, y: 10.5, w: 22, h: 16, text: '附近', size: 11, weight: 400, color: 'text-secondary' });
  await addText(tabs, { x: 240.33, y: 10.5, w: 22, h: 16, text: '关注', size: 11, weight: 400, color: 'text-secondary' });
  try {
    var checkIcon = figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14"><path d="M 11.667 3.5 L 5.25 9.917 L 2.33 7" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    tabs.appendChild(checkIcon);
    checkIcon.name = 'Check';
    checkIcon.x = 54.67; checkIcon.y = 10; checkIcon.resize(14, 14);
    if (checkIcon.children && checkIcon.children[0]) {
      checkIcon.children[0].strokes = [solidPaint('text-on-accent', 1)];
      checkIcon.children[0].strokeWeight = 2.5;
      checkIcon.children[0].strokeCap = 'ROUND';
      checkIcon.children[0].strokeJoin = 'ROUND';
    }
  } catch (e) {}
  var underline = await makeComponent(page, 'Tabs/Underline', 260, 36, 320, y);
  await addText(underline, { x: 0, y: 8, w: 60, h: 20, text: '简介', size: 13, weight: 600, color: 'text-primary' });
  simpleRect(underline, 0, 32, 60, 2, 'accent-default', 1);
  await addText(underline, { x: 80, y: 8, w: 60, h: 20, text: '成员', size: 13, weight: 400, color: 'text-secondary' });
  await addText(underline, { x: 160, y: 8, w: 60, h: 20, text: '公告', size: 13, weight: 400, color: 'text-secondary' });
  y += 60;
  var row = await makeComponent(page, 'List/Row', 360, 64, 0, y);
  simpleRect(row, 0, 0, 360, 64, 'surface-island', 16);
  var avatar = figma.createEllipse(); row.appendChild(avatar);
  avatar.x = 12; avatar.y = 12; avatar.resize(40, 40);
  avatar.fills = [solidPaint('accent-soft', 1)];
  await addText(row, { x: 64, y: 10, w: 240, h: 20, text: '鹿鸣', size: 14, weight: 600, color: 'text-primary' });
  await addText(row, { x: 64, y: 32, w: 240, h: 18, text: '云龙湖东岸 · 2 周前', size: 11, weight: 400, color: 'text-secondary' });
  y += 90;
  var card = await makeComponent(page, 'Card/Feed', 240, 300, 0, y);
  simpleRect(card, 0, 0, 240, 300, 'surface-island', 20);
  simpleRect(card, 0, 0, 240, 220, 'surface-subtle', 20);
  await addText(card, { x: 14, y: 232, w: 210, h: 20, text: '云龙湖的落日把水面染成金色', size: 14, weight: 600, color: 'text-primary' });
  await addText(card, { x: 14, y: 260, w: 210, h: 18, text: '#云龙湖 · 云龙湖东岸', size: 11, weight: 400, color: 'text-secondary' });
  y += 330;
  var dock = await makeComponent(page, 'Navigation/Dock', 360, 60, 0, y);
  simpleRect(dock, 0, 0, 360, 60, 'surface-island', 20, 'border-default');
  var labels = ['首页', '附近', '发布', '消息', '我的'];
  for (var di = 0; di < labels.length; di++) {
    var dx = 24 + di * 74;
    if (di === 2) {
      var fab = figma.createEllipse(); dock.appendChild(fab);
      fab.x = dx; fab.y = 6; fab.resize(48, 48);
      fab.fills = [solidPaint('accent-default', 1)];
      await addText(dock, { x: dx, y: 18, w: 48, h: 24, text: '+', size: 20, weight: 400, align: 'center', color: 'text-on-accent' });
    } else {
      await addText(dock, { x: dx, y: 22, w: 40, h: 16, text: labels[di], size: 10, weight: 500, align: 'center', color: di === 0 ? 'accent-default' : 'text-secondary' });
    }
  }
  simpleRect(dock, 37, 46, 14, 3, 'accent-default', 999);
  y += 110;
  var sheet = await makeComponent(page, 'Sheet/Bottom', 360, 220, 0, y);
  simpleRect(sheet, 0, 0, 360, 220, 'surface-panel', [28, 28, 0, 0]);
  simpleRect(sheet, 160, 10, 40, 4, 'border-default', 2);
  await addText(sheet, { x: 20, y: 30, w: 300, h: 24, text: '封禁并移出', size: 18, weight: 700, color: 'text-primary' });
  await addText(sheet, { x: 20, y: 62, w: 320, h: 42, text: '确定将该用户封禁并移出群组？封禁后对方将无法再加入。', size: 12, weight: 400, color: 'text-secondary' });
  simpleRect(sheet, 20, 160, 150, 42, 'surface-subtle', 999);
  await addText(sheet, { x: 20, y: 172, w: 150, h: 18, text: '取消', size: 13, weight: 600, align: 'center', color: 'text-primary' });
  simpleRect(sheet, 190, 160, 150, 42, 'status-danger', 999);
  await addText(sheet, { x: 190, y: 172, w: 150, h: 18, text: '封禁并移出', size: 13, weight: 600, align: 'center', color: 'text-on-status' });
  y += 260;
  var toast = await makeComponent(page, 'Toast', 320, 48, 0, y);
  simpleRect(toast, 0, 0, 320, 48, 'surface-panel', 16, 'border-default');
  await addText(toast, { x: 16, y: 14, w: 288, h: 20, text: '「用户管理」请在 Web 管理后台完成', size: 12, weight: 400, color: 'text-primary' });
  y += 80;
  // C60：Empty State 240×182（内边距横 24 / 纵 32，间距 12/4）：64 r20 软底砖 + 32 Inbox 线框图标 + 14/12 文案
  var empty = await makeComponent(page, 'Empty State', 240, 182, 0, y);
  var emptyTile = figma.createFrame(); empty.appendChild(emptyTile);
  emptyTile.name = 'EmptyTile'; emptyTile.x = 88; emptyTile.y = 32; emptyTile.resize(64, 64);
  emptyTile.cornerRadius = 20; emptyTile.clipsContent = false;
  emptyTile.fills = [solidPaint('surface-subtle', 1)]; emptyTile.strokes = [];
  try {
    var emptyIcon = figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path></svg>');
    emptyTile.appendChild(emptyIcon);
    emptyIcon.name = 'EmptyIcon'; emptyIcon.x = 16; emptyIcon.y = 16; emptyIcon.resize(32, 32); emptyIcon.fills = [];
    var emptyVecs = emptyIcon.children || [];
    for (var evi = 0; evi < emptyVecs.length; evi++) {
      if (emptyVecs[evi].type !== 'VECTOR') continue;
      emptyVecs[evi].strokes = [solidPaint('text-secondary', 1)];
      emptyVecs[evi].strokeWeight = 1.5;
      emptyVecs[evi].strokeCap = 'ROUND';
      emptyVecs[evi].strokeJoin = 'ROUND';
    }
  } catch (e) {}
  await addText(empty, { x: 24, y: 108, w: 192, h: 21, text: '暂无内容', size: 14, weight: 600, align: 'center', color: 'text-primary', lineHeight: 21 });
  await addText(empty, { x: 24, y: 133, w: 192, h: 17, text: '换个筛选条件试试', size: 12, weight: 400, align: 'center', color: 'text-secondary', lineHeight: 17 });
  // C64：Error State 240×226（左 24 / 右 24 / 上 32 / 下 32）：64 r20 status-danger-bg 砖 + 32 警示线框（text-status-danger-on-soft 1.5 ROUND）+ 12/17 标题 + 12/17 描述 + 130×32 次按钮
  var errorState = await makeComponent(page, 'Error State', 240, 226, 280, y);
  var errorTile = figma.createFrame(); errorState.appendChild(errorTile);
  errorTile.name = 'ErrorTile'; errorTile.x = 88; errorTile.y = 32; errorTile.resize(64, 64);
  errorTile.cornerRadius = 20; errorTile.clipsContent = false;
  errorTile.fills = [solidPaint('status-danger-bg', 1)]; errorTile.strokes = [];
  try {
    var errorIcon = figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>');
    errorTile.appendChild(errorIcon);
    errorIcon.name = 'ErrorIcon'; errorIcon.x = 16; errorIcon.y = 16; errorIcon.resize(32, 32); errorIcon.fills = [];
    var errorVecs = errorIcon.children || [];
    for (var evi = 0; evi < errorVecs.length; evi++) {
      if (errorVecs[evi].type !== 'VECTOR') continue;
      errorVecs[evi].strokes = [solidPaint('text-status-danger-on-soft', 1)];
      errorVecs[evi].strokeWeight = 1.5;
      errorVecs[evi].strokeCap = 'ROUND';
      errorVecs[evi].strokeJoin = 'ROUND';
    }
  } catch (e) {}
  await addText(errorState, { x: 24, y: 108, w: 192, h: 17, text: '加载失败', size: 12, weight: 500, align: 'center', color: 'text-primary', lineHeight: 17 });
  await addText(errorState, { x: 24, y: 129, w: 192, h: 17, text: '请检查网络后重试', size: 12, weight: 400, align: 'center', color: 'text-secondary', lineHeight: 17 });
  simpleRect(errorState, 55, 162, 130, 32, 'surface-primary', 999, 'border-default');
  await addText(errorState, { x: 55, y: 171, w: 130, h: 14, text: '重试', size: 12, weight: 500, align: 'center', color: 'text-primary', lineHeight: 14 });
  // C65：List End 240×47（左右 24 / 上下 16）：11px / 行高 15 Regular text-secondary 水平垂直居中
  var listEnd = await makeComponent(page, 'List End', 240, 47, 560, y);
  var listEndText = await addText(listEnd, { x: 24, y: 16, w: 192, h: 15, text: '没有更多了', size: 11, weight: 400, align: 'center', color: 'text-secondary', lineHeight: 15 });
  listEndText.name = 'ListEndText';
  listEndText.textAutoResize = 'NONE';
  listEndText.resize(192, 15);
  listEndText.x = 24; listEndText.y = 16;
  listEndText.textAlignHorizontal = 'CENTER';
  listEndText.textAlignVertical = 'CENTER';
}

// ---------- 入口 ----------
(function () {
  (async function () {
    var started = Date.now();
    try {
      ensureModes();
      ensureVariables();
      log('HotSpot：token 变量已就绪（' + SPEC.variables.length + ' 个 × ' + SPEC.meta.modes.length + ' 模式）');
      await buildDesignSystemPage(getOrCreatePage('01 · 设计规范 Design System'));
      log('设计规范页已生成');
      var labels = { mobile: '02 · 移动端 Mobile', tablet: '03 · 平板端 Tablet', desktop: '04 · 桌面端 Desktop' };
      var devices = SPEC.meta.devices;
      for (var di = 0; di < devices.length; di++) {
        var device = devices[di];
        var page = getOrCreatePage(labels[device] || device);
        await buildScreensPage(page, device);
        await safeSetCurrentPage(page);
        log('HotSpot：' + labels[device] + ' 已生成');
        await new Promise(function (r) { setTimeout(r, 0); });
      }
      log('HotSpot：全部页面生成完成，用时 ' + Math.round((Date.now() - started) / 1000) + 's');

      // 在 Figma 的 Version History（版本历史）中留下明确的里程碑检查点，记录本次自动变更与修复内容
      try {
        if (typeof figma.saveVersionHistoryAsync === 'function') {
          var now = new Date();
          var timeStr = (now.getMonth() + 1) + '月' + now.getDate() + '日 ' +
                        String(now.getHours()).padStart(2, '0') + ':' +
                        String(now.getMinutes()).padStart(2, '0');
          var commitTag = SPEC.meta && SPEC.meta.commit ? SPEC.meta.commit : 'dev';
          var versionTitle = (SPEC.meta && SPEC.meta.versionTitle) ||
            ('细节精修版 · 设计稿同步 (' + commitTag + ' · ' + timeStr + ')');
          var versionDesc = (SPEC.meta && SPEC.meta.versionDesc) ||
            ('【HotSpot Design Kit 自动同步】\n\n' +
             '• 页面与画板：同步 ' + (SPEC.meta && SPEC.meta.screenCount ? SPEC.meta.screenCount : 105) + ' 个应用画板与设计规范页；\n' +
             '• 设计 Token：同步 ' + (SPEC.variables ? SPEC.variables.length : 127) + ' 个颜色变量（跨 ' + (SPEC.meta && SPEC.meta.modes ? SPEC.meta.modes.length : 6) + ' 个模式）；\n' +
             '• 基础字族与排版：Noto Sans SC 中文支持与自适应排版；\n' +
             '• 源码版本：commit ' + commitTag + '，构建于 ' + ((SPEC.meta && SPEC.meta.builtAt) || timeStr) + '。');

          await figma.saveVersionHistoryAsync(versionTitle, versionDesc);
          log('HotSpot：已成功在 Figma 版本历史记录中保存里程碑「' + versionTitle + '」');
          figma.notify('HotSpot：已在版本历史中创建里程碑「' + versionTitle + '」', { timeout: 6000 });
        }
      } catch (vhErr) {
        console.warn('saveVersionHistoryAsync skipped or failed:', vhErr && vhErr.message ? vhErr.message : vhErr);
      }
    } catch (e) {
      var errMsg = e && e.message ? e.message : String(e);
      figma.notify('HotSpot 设计稿生成异常：' + errMsg, { error: true, timeout: 30000 });
      try { console.error('HOTSPOT-PLUGIN-ERROR', e && e.stack ? e.stack : e); } catch (err) {}
      return;
    }
    figma.closePlugin();
  })();
})();
