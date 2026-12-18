#!/usr/bin/env node
// P18-D4 死系统 / 死配置 / 死资源 可复跑审计。
// 检查三件事：
//   1) 运行时入口 game.js 的模块图：所有 js/**/*.js 必须可达（无孤儿模块）；
//   2) 已清理的旧系统/配置/资源：文件已删、运行时代码不再引用、CONFIG/导出已移除；
//   3) 打包裁剪配置里的 file 规则必须指向真实存在的文件（不留下永远不触发的旧条目）。
// 用法：node tools/dead_audit.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const fail = (msg) => failures.push(msg);
const ok = (msg) => console.log(`[PASS] ${msg}`);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

// 1) 可达性：从 game.js 出发，所有运行时模块都应可达
const modules = [join(ROOT, 'js'), ...walk(join(ROOT, 'js'))];
const relModules = new Set();
for (const f of modules.slice(1)) relModules.add(relative(ROOT, f).split('\\').join('/'));
const importsOf = (file) => {
  const src = stripComments(readFileSync(file, 'utf8'));
  const specs = [];
  const res = [
    /\bimport\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bexport\s+[^'"]*?\s+from\s+['"]([^'"]+)['"]/g,
  ];
  for (const re of res) {
    let m;
    while ((m = re.exec(src))) specs.push(m[1]);
  }
  return specs.filter((x) => x.startsWith('.'));
};
const reach = new Set();
const visit = (rel) => {
  if (reach.has(rel)) return;
  if (rel !== 'game.js' && !relModules.has(rel)) return;
  reach.add(rel);
  const abs = join(ROOT, rel);
  for (const spec of importsOf(abs)) {
    let target = resolve(dirname(abs), spec);
    if (!target.endsWith('.js')) target += '.js';
    const tr = relative(ROOT, target).split('\\').join('/');
    visit(tr);
  }
};
visit('game.js');
const orphans = [...relModules].filter((f) => !reach.has(f));
if (orphans.length) fail(`存在不可达运行时模块：${orphans.join(', ')}`);
else ok(`模块可达性：${relModules.size} 个 js 模块全部从 game.js 可达`);

// 2) 已删除的旧系统模块 / 资源
const removedFiles = [
  'js/anchor.js',
  'js/boot.js',
  'js/net/index.js',
  'js/net/dev-page.js',
  'js/pvp/render.js',
  'assets/sprites/ship_main_hull_rim.png',
  'assets/sprites/ship_ram_hull_rim.png',
  'assets/sprites/ship_lantern_hull_rim.png',
  'assets/sprites/ship_art_rim.png',
  // P20-10 旧素材清理：退役进化卡面（P19-10 起不再有卡片使用）与未使用稀有度边框
  'assets/icons/evo_harpoon.png',
  'assets/icons/evo_lantern.png',
  'assets/icons/evo_dolphin.png',
  'assets/icons/evo_seagull.png',
  'assets/icons/evo_thunderhead.png',
  'assets/icons/evo_charge.png',
  'assets/icons/evo_vortexAnchor.png',
  'assets/icons/rarity_common.png',
  'assets/icons/rarity_rare.png',
  'assets/icons/rarity_epic.png',
  'assets/icons/rarity_legendary.png',
];
for (const rel of removedFiles) {
  if (existsSync(join(ROOT, rel))) fail(`应已删除但仍存在：${rel}`);
}
ok(`已删除旧文件：${removedFiles.length} 项均不存在`);

const runtimeFiles = [join(ROOT, 'game.js'), ...modules.slice(1), join(ROOT, 'project.config.json')];
const forbiddenRefs = [
  { re: /['"][^'"]*\/anchor\.js['"]/, label: 'js/anchor.js 引用' },
  { re: /['"][^'"]*\/boot\.js['"]/, label: 'js/boot.js 引用' },
  { re: /['"][^'"]*\/net\/index\.js['"]/, label: 'js/net/index.js 引用' },
  { re: /['"][^'"]*\/pvp\/render\.js['"]/, label: 'js/pvp/render.js 引用' },
  { re: /['"][^'"]*\/net\/dev-page\.js['"]/, label: 'js/net/dev-page.js 引用' },
  { re: /ship_(?:main|ram|lantern)_hull_rim\.png|ship_art_rim\.png/, label: '_rim 资源引用' },
  { re: /\bLEGACY_BOSS\b/, label: 'LEGACY_BOSS 导出引用' },
  { re: /\bCONFIG\.water\b/, label: 'CONFIG.water 引用' },
];
for (const { re, label } of forbiddenRefs) {
  const hits = [];
  for (const f of runtimeFiles) {
    const src = f.endsWith('.json') ? readFileSync(f, 'utf8') : stripComments(readFileSync(f, 'utf8'));
    if (re.test(src)) hits.push(relative(ROOT, f));
  }
  if (hits.length) fail(`${label} 仍出现在：${hits.join(', ')}`);
}
ok('运行时代码/打包配置不再引用已清理的旧模块、旧资源、旧配置');

// 3) 已移除的配置项/导出确实不存在
const { CONFIG } = await import(pathToFileURL(join(ROOT, 'js/config.js')).href);
const deadConfig = [
  ['water', CONFIG.water],
  ['sea.pixelScale', CONFIG.sea.pixelScale],
  ['sea.specPower', CONFIG.sea.specPower],
  ['sea.specStrength', CONFIG.sea.specStrength],
  ['sea.transColor', CONFIG.sea.transColor],
  ['sea.foamCrest', CONFIG.sea.foamCrest],
  ['sea.foamMax', CONFIG.sea.foamMax],
  ['depth.shallowColor', CONFIG.depth.shallowColor],
  ['depth.midColor', CONFIG.depth.midColor],
  ['depth.deepColor', CONFIG.depth.deepColor],
  ['seabed.rockPatches', CONFIG.seabed.rockPatches],
];
for (const [path, val] of deadConfig) {
  if (val !== undefined) fail(`死配置仍存在：CONFIG.${path}`);
}
const content = await import(pathToFileURL(join(ROOT, 'js/content.js')).href);
if ('LEGACY_BOSS' in content) fail('死导出仍存在：js/content.js LEGACY_BOSS');
ok(`死配置/死导出已移除：${deadConfig.length + 1} 项`);

// 4) packOptions.ignore 的 file 规则不得指向不存在的文件
const pack = JSON.parse(readFileSync(join(ROOT, 'project.config.json'), 'utf8'));
const ignore = (pack.packOptions && pack.packOptions.ignore) || [];
const stale = ignore.filter((r) => r.type === 'file' && !existsSync(join(ROOT, r.value))).map((r) => r.value);
if (stale.length) fail(`packOptions.ignore 存在指向缺失文件的死条目：${stale.join(', ')}`);
else ok(`packOptions.ignore file 条目均指向存在文件（${ignore.filter((r) => r.type === 'file').length} 条）`);

// 5) 有意保留的旧版兼容（不是死代码）：仅打印，供报告对照
console.log('[INFO] 有意保留的兼容项：ocean_* 旧存储键只读迁移、退役武器/进化图鉴记录、preview.html 的 fx 序列帧对照资源（仅开发预览，不进包）');

if (failures.length) {
  for (const f of failures) console.error(`[FAIL] ${f}`);
  console.error(`DEAD AUDIT: FAIL（${failures.length} 项）`);
  process.exit(1);
}
console.log('DEAD AUDIT: PASS');
