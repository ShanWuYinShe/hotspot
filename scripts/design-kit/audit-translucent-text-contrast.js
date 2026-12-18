// ============================================================================
// audit-translucent-text-contrast.js —— 半透明次级文字对比度巡检（只读）
//
// 规则 translucent-text-contrast：
//   绑定 HotSpot Tokens `text-secondary` 变量的可见 TEXT（有效不透明度 <1），
//   叠在下方实底/渐变合成底上时，对比度必须满足 WCAG AA（<18/粗体 4.5:1，大字 3:1）。
//   - 只检查屏内可见文字（文字中心落在屏幕及祖先 clipsContent 裁切区交集内）；
//   - 排除纯装饰分隔标点（`·` / `/` / `|` / `•` / 破折号）；
//   - 背景按绘制序由底到顶合成 SOLID 层与 GRADIENT_LINEAR 层（含 stop alpha）；遇 IMAGE 层跳过（无法判定）。
//
// 实测背景（2026-12-19）：侧栏分组标签（发现/个人中心）/列表收尾「没有更多了」/
//   编辑资料计数 (3/5)/首页无图降级卡地点元信息 共 4 类低透明信息文本在浅色/暗色屏上
//   2.67~4.44:1（86 条违例）；全量消除 opacity 后 ≥4.90:1（vibrant light 降级卡起点最低）。
// ============================================================================
const vars = await figma.variables.getLocalVariablesAsync('COLOR');
const secondary = vars.find((v) => v.name === 'text-secondary');
if (!secondary) return { pass: false, error: '缺少变量 text-secondary', violations: [] };
const secId = secondary.id;

const pages = figma.root.children.filter((p) => p.type === 'PAGE' && String(p.name || '').indexOf('01 ') !== 0);
const violations = [];
let screens = 0, translucentTexts = 0, evaluated = 0;

function later(a, b) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  const n = Math.min(pa.length, pb.length);
  for (let i = 0; i < n; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i];
  return pa.length > pb.length;
}
function lum(rgb) {
  const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}
function contrast(a, b) {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function rgbOf(f) { return [f.color.r * 255, f.color.g * 255, f.color.b * 255]; }
function alphaOf(f, n) {
  const fa = f.opacity === undefined ? 1 : f.opacity;
  const na = typeof n.opacity === 'number' ? n.opacity : 1;
  const ca = f.color && f.color.a !== undefined ? f.color.a : 1;
  return fa * na * ca;
}
function gradStops(f) {
  return (f.gradientStops || []).map((st) => [st.color.r * 255, st.color.g * 255, st.color.b * 255, st.color.a === undefined ? 1 : st.color.a]);
}
function evalGrad(stops) {
  let sa = 0, r = 0, g = 0, b = 0;
  for (const st of stops) { const a = st[3]; sa += a; r += st[0] * a; g += st[1] * a; b += st[2] * a; }
  if (sa <= 0) return { rgb: [0, 0, 0], a: 0 };
  return { rgb: [r / sa, g / sa, b / sa], a: sa / stops.length };
}
function hex(rgb) { return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }

for (const page of pages) {
  await figma.setCurrentPageAsync(page);
  await page.loadAsync();
  for (const screen of page.children) {
    if (!['FRAME', 'COMPONENT', 'SECTION'].includes(screen.type)) continue;
    const s = screen.absoluteBoundingBox;
    if (!s) continue;
    screens++;
    const layers = [], texts = [];
    const sf = Array.isArray(screen.fills) && screen.fills[0];
    if (sf) {
      if (sf.type === 'SOLID') layers.push({ kind: 'S', order: '-1', x: 0, y: 0, w: s.width, h: s.height, rgb: rgbOf(sf), a: alphaOf(sf, screen) });
      else if (sf.type === 'GRADIENT_LINEAR') layers.push({ kind: 'G', order: '-1', x: 0, y: 0, w: s.width, h: s.height, stops: gradStops(sf), a: 1 });
      else if (sf.type === 'IMAGE') layers.push({ kind: 'I', order: '-1', x: 0, y: 0, w: s.width, h: s.height });
    }
    function walk(n, order, clip) {
      if (n.visible === false) return;
      const b = n.absoluteBoundingBox;
      let nextClip = clip;
      if (b) {
        const rx = b.x - s.x, ry = b.y - s.y, w = b.width, h = b.height;
        if (rx + w > 0 && rx < s.width && ry + h > 0 && ry < s.height) {
          // TEXT 的字形填充不是矩形背景层，不计入合成底（只取容器/形状填充）
          const fills = n.type === 'TEXT' ? [] : (Array.isArray(n.fills) ? n.fills : []);
          for (const f of fills) {
            if (!f || f.visible === false) continue;
            if (f.type === 'SOLID') {
              const a = alphaOf(f, n);
              if (a > 0.02 && w >= 4 && h >= 2) layers.push({ kind: 'S', order, x: rx, y: ry, w, h, rgb: rgbOf(f), a, src: n.id });
            } else if (f.type === 'GRADIENT_LINEAR') {
              const stops = gradStops(f);
              if (stops.length) layers.push({ kind: 'G', order, x: rx, y: ry, w, h, stops, a: 1, src: n.id });
            } else if (f.type === 'IMAGE') {
              layers.push({ kind: 'I', order, x: rx, y: ry, w, h, src: n.id });
            }
          }
          if (n.type === 'TEXT') {
            const f = fills[0];
            const txt = String(n.characters || '').trim();
            if (txt && f && f.type === 'SOLID' && f.visible !== false) {
              const bv = f.boundVariables && f.boundVariables.color ? f.boundVariables.color.id : null;
              const a = alphaOf(f, n);
              if (bv === secId && a > 0.02 && a < 0.995) {
                texts.push({ id: n.id, order, txt, fs: n.fontSize, bold: n.fontName && /Bold|Semi|Demi/.test(String(n.fontName.style || '')), rgb: rgbOf(f), a, x: rx, y: ry, w, h, clip: nextClip });
              }
            }
          }
        }
        if (n.clipsContent === true) {
          const cx0 = Math.max(nextClip.x0, rx), cy0 = Math.max(nextClip.y0, ry);
          const cx1 = Math.min(nextClip.x1, rx + w), cy1 = Math.min(nextClip.y1, ry + h);
          if (cx1 > cx0 && cy1 > cy0) nextClip = { x0: cx0, y0: cy0, x1: cx1, y1: cy1 };
        }
      }
      const kids = n.children || [];
      for (let i = 0; i < kids.length; i++) walk(kids[i], order + '.' + i, nextClip);
    }
    screen.children.forEach((k, i) => walk(k, String(i), { x0: 0, y0: 0, x1: s.width, y1: s.height }));
    for (const t of texts) {
      const isSep = /^[·\/\|•—–-]+$/.test(t.txt);
      if (isSep) continue;
      translucentTexts++;
      const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
      if (!(cx >= t.clip.x0 && cx <= t.clip.x1 && cy >= t.clip.y0 && cy <= t.clip.y1)) continue;
      const covering = layers.filter((l) => (l.order === '-1' || later(t.order, l.order)) && cx >= l.x && cx <= l.x + l.w && cy >= l.y && cy <= l.y + l.h);
      if (!covering.length) continue;
      covering.sort((a, b) => { if (a.order === '-1') return -1; if (b.order === '-1') return 1; return later(a.order, b.order) ? 1 : -1; });
      let bg = null, unknown = false;
      for (const l of covering) {
        if (l.kind === 'I') { unknown = true; break; }
        let col, a;
        if (l.kind === 'S') { col = l.rgb; a = l.a; } else { const g = evalGrad(l.stops); col = g.rgb; a = g.a; }
        if (!bg) bg = col.slice();
        else bg = bg.map((c, i) => col[i] * a + c * (1 - a));
      }
      if (unknown || !bg) continue;
      evaluated++;
      const fg = t.rgb.map((c, i) => c * t.a + bg[i] * (1 - t.a));
      const ratio = contrast(fg, bg);
      const need = (t.fs >= 24 || (t.fs >= 18 && t.bold)) ? 3 : 4.5;
      if (ratio < need - 0.01) {
        violations.push({
          rule: 'translucent-text-contrast', page: page.name, screen: screen.name, screenId: screen.id,
          nodeId: t.id, text: t.txt.slice(0, 20), fontSize: Math.round((t.fs || 0) * 10) / 10, alpha: Math.round(t.a * 100) / 100,
          contrast: Math.round(ratio * 100) / 100, required: need, fg: hex(fg), bg: hex(bg),
          hint: '半透明次级文字对比度 ' + (Math.round(ratio * 100) / 100) + ':1 < ' + need + '（应改用不透明 text-secondary 或提高不透明度）'
        });
      }
    }
  }
}
return {
  pass: violations.length === 0,
  summary: { pages: pages.length, screens, translucentTexts, evaluated, violations: violations.length, pass: violations.length === 0 },
  violations: violations.slice(0, 200)
};
