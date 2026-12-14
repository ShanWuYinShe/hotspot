// 跨端页头标题字号校验（Web ↔ 鸿蒙 ↔ Android）：三端统一 20px
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const frontendRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repoRoot = dirname(frontendRoot);

const EXPECT_TITLE_PX = 20;
const problems = [];
const fail = (m) => problems.push(m);
function read(path, label) {
	try {
		return readFileSync(path, 'utf8');
	} catch {
		fail('缺少文件：' + label + '（' + path + '）');
		return '';
	}
}

// ── Web：PageHeader 默认档必须是 xl(20)，页面级不得再传 2xl(24) ──
const webHeader = read(
	join(frontendRoot, 'src/components/layout/page/PageHeader.svelte'),
	'frontend/.../PageHeader.svelte'
);
const webDefault = webHeader.match(/titleSize\s*=\s*'([^']*)'/);
if (!webDefault) fail('PageHeader.svelte 未找到 titleSize 默认值');
else if (webDefault[1] !== 'xl') {
	fail('Web 页头标题默认档必须是 xl(' + EXPECT_TITLE_PX + 'px)，当前 ' + webDefault[1]);
}

// ── 鸿蒙：SystemPageHeader 默认 XL(20)，页面级不得再传 XXL(24) ──
const harmonyHeader = read(
	join(repoRoot, 'harmonyapp/entry/src/main/ets/components/SystemPageHeader.ets'),
	'harmonyapp/.../SystemPageHeader.ets'
);
const harmonyDefault = harmonyHeader.match(/@Prop\s+titleSize:\s*number\s*=\s*DesignConstants\.FONT\.SIZE\.([A-Z0-9_]+)/);
if (!harmonyDefault) fail('SystemPageHeader.ets 未找到 titleSize 默认档');
else if (harmonyDefault[1] !== 'XL') {
	fail('鸿蒙页头标题默认档必须是 FONT.SIZE.XL(' + EXPECT_TITLE_PX + 'px)，当前 ' + harmonyDefault[1]);
}

// ── 鸿蒙页面级：不得再传 XXL(24)/XXXL(30) 档 ──
// （顶级 Tab 页此前统一传 XXL(24) 以对齐旧版 Web 的 device-based 口径，2026-12-15 起三端统一 20）
{
	const { readdirSync, statSync } = await import('node:fs');
	const HARMONY_ETS = join(repoRoot, 'harmonyapp/entry/src/main/ets');
	const scan = (dir, out = []) => {
		for (const name of readdirSync(dir)) {
			const full = join(dir, name);
			if (statSync(full).isDirectory()) scan(full, out);
			else if (name.endsWith('.ets')) out.push(full);
		}
		return out;
	};
	for (const abs of scan(HARMONY_ETS)) {
		const rel = abs.slice(repoRoot.length + 1);
		const text = readFileSync(abs, 'utf8');
		const re = /titleSize\s*:\s*DesignConstants\.FONT\.SIZE\.([A-Z0-9_]+)/g;
		let m;
		while ((m = re.exec(text))) {
			if (m[1] !== 'XL') {
				const line = text.slice(0, m.index).split(String.fromCharCode(10)).length;
				fail(rel + ':' + line + ' 页头 titleSize 传 FONT.SIZE.' + m[1] + '：页面级只允许 XL(' + EXPECT_TITLE_PX + 'px)');
			}
		}
	}
}

// ── Android：PageHeader 用 titleLarge（= fs.xl = 20px）──
const androidHeader = read(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/components/PageHeader.kt'),
	'androidapp/.../PageHeader.kt'
);
if (!/MaterialTheme\.typography\.titleLarge/.test(androidHeader)) {
	fail('Android PageHeader 未使用 titleLarge（= fs.xl = 20px）');
}
const typeKt = read(
	join(repoRoot, 'androidapp/app/src/main/java/com/hotspot/app/ui/theme/Type.kt'),
	'androidapp/.../Type.kt'
);
const titleLarge = typeKt.match(/titleLarge\s*=\s*style\(fs\.(\w+)/);
if (!titleLarge) fail('Type.kt 未找到 titleLarge 的字号档');
else if (titleLarge[1] !== 'xl') {
	fail('Android titleLarge 必须绑定 fs.xl(' + EXPECT_TITLE_PX + 'px)，当前 fs.' + titleLarge[1]);
}

if (problems.length > 0) {
	console.error('页头标题字号三端不一致（漂移即 CI 红）：');
	for (const p of problems) console.error('  - ' + p);
	console.error(
		'修正方向：三端页头标题统一 20px（Web PageHeader 默认 xl / 鸿蒙 SystemPageHeader 默认 FONT.SIZE.XL / ' +
			'Android titleLarge=fs.xl）；页面级不得再传 24px 档。依据：docs/figma-design-audit.md §9 第 1 步与 §10.6。'
	);
	process.exit(1);
}
console.log(
	'页头标题字号三端一致 OK：统一 ' +
		EXPECT_TITLE_PX +
		'px（Web PageHeader 默认 xl / 鸿蒙 SystemPageHeader 默认 FONT.SIZE.XL / Android titleLarge=fs.xl）。'
);
