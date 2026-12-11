// 汇总压图文字对比度实测结果，低于阈值即 exit 1（门禁）。
// 用法：node scripts/lib/overlay-contrast-summary.mjs <输出目录> [--required a,b,c]
//
// Round 23 增补：按策展目标（data-overlay-text 的 id）分别统计覆盖与最小值，
// 并用 --required 断言「每一类策展面都真的被测到」——
// 单页零命中曾被视为「无压图文字」而放行，实测是种子数据/结构变更导致探针空转（假绿）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.argv[2];
if (!OUT) {
  console.error('用法：node overlay-contrast-summary.mjs <输出目录> [--required a,b,c]');
  process.exit(2);
}
const reqIdx = process.argv.indexOf('--required');
const REQUIRED = reqIdx >= 0 && process.argv[reqIdx + 1]
  ? process.argv[reqIdx + 1].split(',').map((s) => s.trim()).filter(Boolean)
  : [];

const raw = join(OUT, 'raw', 'overlay.jsonl');
let lines = [];
try { lines = readFileSync(raw, 'utf8').split('\n').filter(Boolean); } catch (e) {
  console.error('✗ 读不到实测结果：' + raw);
  process.exit(1);
}

function coerce(v) {
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return null; }
}

const violations = [];
let measured = 0;
let errors = 0;
const pages = [];
const byTarget = new Map(); // target -> { count, min, worst }

for (const line of lines) {
  let row;
  try { row = JSON.parse(line); } catch (e) { continue; }
  if (row.error) { errors++; pages.push({ route: row.route, vp: row.viewport, error: row.error, count: 0, min: null }); continue; }
  const result = coerce(row.probe) || {};
  if (result.error) {
    errors++;
    pages.push({ route: row.route, vp: row.viewport, error: 'probe:' + result.error, count: 0, min: null });
    continue;
  }
  const items = Array.isArray(result.items) ? result.items : [];
  let pageMin = null;
  let pageWorst = null;
  for (const it of items) {
    measured++;
    const target = it.target || 'unknown';
    const agg = byTarget.get(target) || { count: 0, min: null, worst: null };
    agg.count++;
    if (agg.min === null || it.min < agg.min) { agg.min = it.min; agg.worst = it.label; }
    byTarget.set(target, agg);
    if (pageMin === null || it.min < pageMin) { pageMin = it.min; pageWorst = it; }
    if (it.min < it.threshold) {
      violations.push({ route: row.route, vp: row.viewport, label: it.label, min: it.min, threshold: it.threshold, fontSize: it.fontSize, fontWeight: it.fontWeight });
    }
  }
  pages.push({ route: row.route, vp: row.viewport, count: items.length, min: pageMin, worst: pageWorst ? pageWorst.label : null, threshold: pageWorst ? pageWorst.threshold : null });
}

console.log('HotSpot 压图文字对比度审计（真实照片 + 遮罩合成）');
console.log('页面数: ' + pages.length + ' / 实测压图文字: ' + measured + ' 处 / 页面加载失败: ' + errors);
console.log('');
for (const p of pages) {
  if (p.error) { console.log('  ✗ ' + p.route + ' (' + p.vp + ') 加载失败: ' + p.error); continue; }
  if (!p.count) { console.log('  · ' + p.route + ' (' + p.vp + ') 无可测压图文字'); continue; }
  console.log('  ' + (p.min >= p.threshold ? '✓' : '✗') + ' ' + p.route + ' (' + p.vp + ') ' + p.count + ' 处，最小 ' + p.min + ':1（阈值 ' + p.threshold + ':1） ' + (p.worst || ''));
}
console.log('');
console.log('按策展面：');
const targets = Array.from(byTarget.keys()).sort();
for (const t of targets) {
  const a = byTarget.get(t);
  console.log('  ' + t.padEnd(20) + ' ' + String(a.count).padStart(3) + ' 处，最小 ' + a.min + ':1');
}
const missing = REQUIRED.filter((t) => !byTarget.has(t));
if (missing.length) {
  console.log('');
  console.log('未被测得（探针空转或页面未覆盖，不能视为通过）：');
  for (const m of missing) console.log('  ✗ ' + m);
}
console.log('');
if (violations.length) {
  console.log('低于阈值（普通文字 ≥4.5:1 / 大字号 ≥3:1）：');
  for (const v of violations) {
    console.log('  ✗ ' + v.route + ' (' + v.vp + ') 「' + v.label + '」 ' + v.min + ':1 < ' + v.threshold + ':1  [' + v.fontSize + ' ' + v.fontWeight + ']');
  }
  console.log('');
}
if (errors) { console.log('结果: FAIL（页面加载/探针失败 ' + errors + ' 处）'); process.exit(1); }
if (!measured) {
  console.log('结果: FAIL（一处压图文字都没测到 —— 探针没生效，不能据此判通过）');
  process.exit(1);
}
if (missing.length) {
  console.log('结果: FAIL（' + missing.length + ' 类策展面未测得：' + missing.join(', ') + '）');
  process.exit(1);
}
if (violations.length) { console.log('结果: FAIL（' + violations.length + ' 处压图文字低于阈值）'); process.exit(1); }
console.log('结果: PASS（' + targets.length + ' 类策展面 / ' + measured + ' 处实测）');
process.exit(0);
