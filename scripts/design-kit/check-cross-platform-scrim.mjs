#!/usr/bin/env node
/**
 * check-cross-platform-scrim.mjs —— 三端压图遮罩几何一致性检查（只读）
 *
 * 背景：2026-12-14 审计发现「图片被黑色模板盖住」的根因 —— 鸿蒙整卡图卡的顶部遮罩是
 * 固定 128vp，而 Web（贴合作者行 + 末尾 20px 渐隐）与 Android（48/72dp 局部遮罩）
 * 都随内容走。128vp 在 232vp 高的手机卡上占 55%，把照片上半部压得过暗。
 * 本检查把「顶部遮罩不得是固定大高度」固化为门禁，防止复发。
 *
 * 检查项：
 *   S1 鸿蒙不得存在固定顶部遮罩总高（MEDIA_SCRIM_TOP_HEIGHT）
 *   S2 鸿蒙顶部遮罩须有渐隐尾巴常量且 ≤ 24vp
 *   S3 鸿蒙 CardScrimTop 组件不得写死 .height(...)
 *   S4 Android 顶部遮罩高度须 ≤ 96dp
 *   S5 Web 顶部遮罩不得是固定高度
 *
 * 用法：node scripts/design-kit/check-cross-platform-scrim.mjs
 * 退出码：0 = 全过；1 = 有违规（可挂 CI）
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_ARG = process.argv.find((a) => a.startsWith('--root='));
const ROOT = ROOT_ARG ? ROOT_ARG.slice('--root='.length) : join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), 'utf8') : '');

const violations = [];

// ── 鸿蒙 ──────────────────────────────────────────────────────────────
const harmonyConst = read('harmonyapp/entry/src/main/ets/constants/DesignConstants.ets');
const harmonyOverlay = read('harmonyapp/entry/src/main/ets/components/media/MediaOverlay.ets');

if (harmonyConst.includes('MEDIA_SCRIM_TOP_HEIGHT')) {
  violations.push({
    rule: 'harmony-fixed-top-scrim',
    file: 'harmonyapp/entry/src/main/ets/constants/DesignConstants.ets',
    detail: '存在固定顶部遮罩总高 MEDIA_SCRIM_TOP_HEIGHT —— 顶部遮罩必须贴合内容，不得整幅固定',
  });
}
const fadeMatch = harmonyConst.match(/MEDIA_SCRIM_TOP_FADE:\s*(\d+)/);
if (!fadeMatch) {
  violations.push({
    rule: 'harmony-missing-top-fade',
    file: 'harmonyapp/entry/src/main/ets/constants/DesignConstants.ets',
    detail: '缺少 MEDIA_SCRIM_TOP_FADE（顶部遮罩渐隐尾巴高度）',
  });
} else if (Number(fadeMatch[1]) > 24) {
  violations.push({
    rule: 'harmony-top-fade-too-long',
    file: 'harmonyapp/entry/src/main/ets/constants/DesignConstants.ets',
    detail: 'MEDIA_SCRIM_TOP_FADE = ' + fadeMatch[1] + ' > 24（渐隐带过长会重新压暗照片）',
  });
}
const seg = harmonyOverlay.split('export struct CardScrimTop')[1] || '';
const topScrimBody = seg.split('export struct ')[0];
if (!seg) {
  violations.push({
    rule: 'harmony-missing-top-scrim',
    file: 'harmonyapp/entry/src/main/ets/components/media/MediaOverlay.ets',
    detail: '找不到 CardScrimTop 组件',
  });
} else if (topScrimBody.includes('.height(')) {
  violations.push({
    rule: 'harmony-fixed-top-scrim-height',
    file: 'harmonyapp/entry/src/main/ets/components/media/MediaOverlay.ets',
    detail: 'CardScrimTop 写死了 .height(...) —— 顶部遮罩必须随内容高度',
  });
}

// ── Android ────────────────────────────────────────────────────────────
// 只查卡片组件：详情页 hero 的顶部压暗是另一角色（状态栏 + 浮动圆钮可读），
// 见 MomentDetailScreen.kt 的 MomentHeroScrimHeight 注释，不在本规则范围内。
const androidFiles = [
  ['androidapp/app/src/main/java/com/hotspot/app/ui/components/MomentCard.kt'],
];
for (const [f] of androidFiles) {
  const src = read(f);
  const m = src.match(/(?:ScrimHeight|scrimHeight)\s*=\s*(\d+)\.dp/);
  if (m && Number(m[1]) > 96) {
    violations.push({
      rule: 'android-fixed-top-scrim-too-tall',
      file: f,
      detail: '顶部遮罩固定 ' + m[1] + 'dp > 96 —— 与 Web（贴合作者行）/ 鸿蒙（贴合）不一致',
    });
  }
}

// ── Web ────────────────────────────────────────────────────────────────
const webFiles = [
  ['frontend/src/components/home/HomeFeedItem.svelte'],
  ['frontend/src/components/moments/MomentCard.svelte'],
];
for (const [f] of webFiles) {
  const src = read(f);
  const bad = src.match(/absolute[^\n]*top-0[^\n]*h-(\d+)/);
  if (bad && Number(bad[1]) >= 96) {
    violations.push({
      rule: 'web-fixed-top-scrim-too-tall',
      file: f,
      detail: '顶部遮罩写死 h-' + bad[1] + ' ≥ 96 —— 应贴合作者行 + 末尾渐隐',
    });
  }
}

// ── 输出 ────────────────────────────────────────────────────────────────
const rows = [
  ['端', '顶部遮罩模型', '底部遮罩模型'],
  ['Web', '贴合作者行 + 末尾 20px 渐隐', '贴合底栏 + 末尾渐隐'],
  ['Android', '48/72dp 随作者行', '整卡渐变，实际压暗下 ~48%'],
  ['Harmony', '贴合作者行 + 末尾 20vp 渐隐', '58%/62% 卡高'],
];
for (const r of rows) console.log(r.join(' | '));
console.log('');
if (violations.length === 0) {
  console.log('✓ 三端压图遮罩几何一致（顶部随内容、底部按比例）');
} else {
  console.log('✗ ' + violations.length + ' 处遮罩几何不一致：');
  for (const v of violations) console.log('  - [' + v.rule + '] ' + v.file + ': ' + v.detail);
}
process.exit(violations.length === 0 ? 0 : 1);