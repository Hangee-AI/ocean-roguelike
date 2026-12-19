#!/usr/bin/env node
// P21-13 玩家可见 UI 清洁门禁：禁止英文开发痕迹/旧提示/版本号串回潮；校验组件库接入关键界面。
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const JS = join(ROOT, 'js');
const FORBIDDEN = [
  'ENTER THE SEA', 'DEEP SEA ROGUELIKE', 'D R Y D O C K', 'H U L L  G A L L E R Y',
  'C H O O S E  V O Y A G E', 'T I D E   G A T E', 'O P E N I N G   S U P P L Y',
  'D A I L Y  S E E D', 'N E T W O R K  ·', 'A R C H I V E  ·', 'S Y S T E M  ·',
  'D E P T H  ·', 'L E G A L  ·', 'F I E L D  M A N U A L', 'Q U I C K  S A I L',
  'H A I  T U', 'GAME OVER', 'PLACEHOLDER', 'LOREM IPSUM', 'COMING SOON',
  'v${CONFIG.telemetry.version}',
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}

const files = walk(JS);
const hits = [];
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const token of FORBIDDEN) {
    if (src.includes(token)) hits.push(`${relative(ROOT, f)} 含玩家可见英文/开发痕迹：「${token}」`);
  }
}

// 关键界面必须接入统一令牌与组件库（P20/P21 组件层）
const SCREENS = [
  'menu.js', 'worldmap.js', 'levelup.js', 'result.js', 'contracts.js', 'hud.js', 'uikit.js',
];
const missing = [];
for (const name of SCREENS) {
  const p = join(JS, name);
  const src = readFileSync(p, 'utf8');
  const usesTokens = /design\/tokens\.js/.test(src);
  const usesComponents = /design\/components\.js/.test(src) || /\.\/ui\.js/.test(src);
  if (!usesTokens) missing.push(`${name}: 未引用 design/tokens.js`);
  if (!usesComponents) missing.push(`${name}: 未引用 design/components.js`);
  if (usesTokens && !/COLOR as C|theme\(\)/.test(src)) missing.push(`${name}: 未使用统一色板`);
}
const comps = readFileSync(join(JS, 'design/components.js'), 'utf8');
const KIT = ['PrimaryButton', 'SecondaryButton', 'IconButton', 'PaperCard', 'InkCard',
  'Tabs', 'Bar', 'Modal', 'Toast', 'ListRow', 'IconBadge'];
for (const fn of KIT) {
  if (!new RegExp(`export function ${fn}\\b`).test(comps)) missing.push(`design/components.js 缺少组件 ${fn}`);
}

for (const h of hits) console.error(`[FAIL] ${h}`);
for (const m of missing) console.error(`[FAIL] ${m}`);
if (hits.length || missing.length) {
  console.error(`UI CLEAN CHECK: FAIL（${hits.length + missing.length} 项）`);
  process.exit(1);
}
console.log(`玩家可见英文/开发痕迹扫描：${files.length} 个 JS，命中 0`);
console.log(`组件库接入：${SCREENS.length} 个关键界面全部接入 tokens + components；组件 ${KIT.length}/${KIT.length}（${KIT.join(' / ')}）`);
console.log('UI CLEAN CHECK: PASS');
