#!/usr/bin/env node
// P18-D3 包体审计：按 project.config.json 的 packOptions.ignore 实算主包，
// 输出文件明细 / 体积构成 / Top 文件 / gzip 估算 / 未用素材 / 分包候选评估。
// 只读仓库文件，不修改任何游戏内容；产物只写调用方指定的 --json / --out 路径。
//
// 用法：
//   node tools/pack-audit.mjs                         # 控制台摘要
//   node tools/pack-audit.mjs --json docs/性能/P18-D3/evidence/pack-audit.json
//   node tools/pack-audit.mjs --list                  # 打印主包全部文件
//   node tools/pack-audit.mjs --split-preview         # 校验分包候选（不改文件）
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name, def = '') => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def;
};
const has = (name) => argv.includes(name);
const maxMb = Number(opt('--max-mb', '4')) || 4;
const rootDir = resolve(opt('--root', ROOT));

const config = JSON.parse(readFileSync(join(rootDir, 'project.config.json'), 'utf8'));
const gameJson = JSON.parse(readFileSync(join(rootDir, 'game.json'), 'utf8'));
const rules = ((config.packOptions && config.packOptions.ignore) || []).map((r) => ({
  type: r.type,
  value: String(r.value || '').replace(/\\/g, '/'),
}));
const subpackages = Array.isArray(gameJson.subpackages) ? gameJson.subpackages : [];

function matches(rel, isDir, ruleset) {
  for (const r of ruleset) {
    if (r.type === 'folder' && (rel === r.value || rel.startsWith(`${r.value}/`))) return true;
    if (r.type === 'file' && !isDir && rel === r.value) return true;
    if (r.type === 'suffix' && !isDir && rel.endsWith(r.value)) return true;
  }
  return false;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    if (name === '.git' || name === 'node_modules') continue;
    const abs = join(dir, name);
    const rel = relative(rootDir, abs).split(sep).join('/');
    const st = statSync(abs);
    if (st.isDirectory()) {
      if (matches(rel, true, rules)) continue;
      walk(abs, out);
    } else if (!matches(rel, false, rules)) {
      out.push({ rel, size: st.size });
    }
  }
  return out;
}

const allPacked = walk(rootDir);
const subOf = (rel) => subpackages.find((s) => rel === String(s.root).replace(/\/$/, '') || rel.startsWith(`${String(s.root).replace(/\/$/, '')}/`));
const mainFiles = allPacked.filter((f) => !subOf(f.rel));
const subFiles = allPacked.filter((f) => !!subOf(f.rel));

const mb = (v) => +(v / 1024 / 1024).toFixed(3);
const extOf = (rel) => extname(rel).toLowerCase() || '(none)';
function summarize(files) {
  const bytes = files.reduce((s, f) => s + f.size, 0);
  const byExt = {};
  for (const f of files) {
    const e = extOf(f.rel);
    (byExt[e] ||= { count: 0, size: 0 }).count++;
    byExt[e].size += f.size;
  }
  return { count: files.length, bytes, mb: mb(bytes), byExt };
}

const ALLOWED_TOP = new Set(['js', 'assets']);
const ALLOWED_ROOT_FILES = new Set(['game.js', 'game.json', 'project.config.json', 'package.json']);
const violations = [];
for (const f of mainFiles) {
  const parts = f.rel.split('/');
  const ok = parts.length === 1 ? ALLOWED_ROOT_FILES.has(parts[0]) : ALLOWED_TOP.has(parts[0]);
  if (!ok) violations.push(`非运行时文件进入主包：${f.rel}`);
}
for (const f of allPacked) {
  if (subOf(f.rel) && !f.rel.startsWith('assets/')) {
    violations.push(`分包内出现非资源文件：${f.rel}`);
  }
}

// 源码引用审计：收集 js/**/*.js + game.js 的文本，按文件名/相对路径判断素材是否被引用
function walkJs(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) walkJs(abs, out);
    else if (name.endsWith('.js')) out.push(abs);
  }
  return out;
}
const jsFiles = [join(rootDir, 'game.js'), ...walkJs(join(rootDir, 'js')),
  ...(existsSync(join(rootDir, 'assets/art/code')) ? walkJs(join(rootDir, 'assets/art/code')) : [])];
const jsText = Object.fromEntries(jsFiles.map((p) => [relative(rootDir, p).split(sep).join('/'), readFileSync(p, 'utf8')]));
const manifestRefs = ['assets/p20/manifest.json', 'tools/fonts/fonts.manifest.json']
  .map((rel) => { try { return readFileSync(join(rootDir, rel), 'utf8'); } catch { return ''; } }).join('\n');
const allText = Object.entries(jsText).map(([p, t]) => `${p}\n${t}`).join('\n') + '\n' + manifestRefs;
const LICENSE_OR_NOTICE = new Set(['assets/fonts/OFL.txt', 'js/pixelfx/LICENSE', 'js/pixelfx/NOTICE.txt']);
const previewText = (() => { try { return readFileSync(join(rootDir, 'preview.html'), 'utf8'); } catch { return ''; } })();

const assetFiles = [];
(function walkAssets(dir) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) walkAssets(abs);
    else assetFiles.push(relative(rootDir, abs).split(sep).join('/'));
  }
})(join(rootDir, 'assets'));

const unusedInPack = [];
const excludedAssets = [];
for (const rel of assetFiles) {
  const name = rel.split('/').pop();
  const inJs = allText.includes(rel) || allText.includes(name);
  const inPreview = previewText.includes(rel);
  if (matches(rel, false, rules)) {
    excludedAssets.push({ rel, size: statSync(join(rootDir, rel)).size, reason: inPreview && !inJs ? '仅开发预览页引用' : (inJs ? '已排除（业务配置）' : '已排除（未引用）') });
  } else if (!inJs && !LICENSE_OR_NOTICE.has(rel) && !rel.startsWith('assets/art/licenses/')) {
    unusedInPack.push({ rel, size: statSync(join(rootDir, rel)).size });
  }
}

// 分包候选：把非战斗重图（codex/covers/boss）移入一个纯资源分包。
// 校验这些文件全部由 images.js 的 LAZY_SPRITES 懒加载，且不混入首屏 SPRITES/ICONS。
function parseImagesSets() {
  const src = jsText['js/images.js'] || '';
  const grabTable = (name) => {
    const i = src.indexOf(`const ${name} =`);
    if (i < 0) return [];
    const j = src.indexOf('};', i);
    const block = src.slice(i, j);
    return [...block.matchAll(/([A-Za-z0-9_$]+)\s*:\s*'((?:assets\/)[^']+)'/g)].map((m) => ({ id: m[1], path: m[2] }));
  };
  const lazyBlock = (() => {
    const i = src.indexOf('const LAZY_SPRITES');
    if (i < 0) return '';
    const j = src.indexOf(']);', i);
    return src.slice(i, j);
  })();
  const lazy = new Set([...lazyBlock.matchAll(/['"]([A-Za-z0-9_$]+)['"]/g)].map((m) => m[1]));
  const sprites = grabTable('SPRITES');
  const icons = grabTable('ICONS');
  // 首屏同步加载 = SPRITES 中不在 LAZY_SPRITES 的条目（loadAll 立即 load）；
  // 其余（LAZY_SPRITES 非战斗重图 + ICONS 菜单空闲/首次使用分批预热）都属于可延后加载。
  const eager = sprites.filter((e) => !lazy.has(e.id)).map((e) => e.path);
  const lazyPaths = new Set([...sprites, ...icons].filter((e) => !eager.includes(e.path)).map((e) => e.path));
  return { eager, lazyPaths, lazy: [...lazy] };
}
const sets = parseImagesSets();
// P24 起，assets/art 分包资源还通过 p24art.js 的运行贴图表、menubgmanifest.js 背景表与 images.js 的
// P20/P24_RUNTIME_SPRITES 按需加载（不写进 SPRITES/ICONS 字面量）；这些引用同样属于懒加载，纳入校验。
for (const rel of ['js/p24art.js', 'js/menubgmanifest.js', 'js/images.js']) {
  const txt = jsText[rel] || '';
  for (const m of txt.matchAll(/['"](assets\/art\/[^'"]+)['"]/g)) {
    if (!sets.eager.includes(m[1])) sets.lazyPaths.add(m[1]);
  }
}
const SPLIT_ROOTS = ['assets/art/'];
const splitFiles = allPacked.filter((f) => SPLIT_ROOTS.some((p) => f.rel.startsWith(p)));
const splitMain = allPacked.filter((f) => !splitFiles.includes(f));
const splitIssues = [];
for (const f of splitFiles) {
  // 许可文本随包分发（非图片、不参与渲染）；p20 atlas 图集由 p20atlas.js 读取 manifest 后按需加载；
  // P25 分包代码与素材整体在 assets/art 分包，由 game.js 动态 import p25.js 后按需加载：
  //   assets/art/code/p25*.js（P25 逻辑）与 assets/art/p25/*（P25 贴图，运行时由 p25*.js 引用），不属于首屏包。
  const p25Dynamic = /assets\/art\/code\/p25\.js/.test(jsText['game.js'] || '');
  const p25Refs = p25Dynamic && (f.rel.startsWith('assets/art/code/p25') || f.rel.startsWith('assets/art/p25/'));
  // P26 整页 UI 同样在 assets/art 分包，根 game.js 动态 import p26.js → p26ui.js，不占首屏包。
  const p26Dynamic = /assets\/art\/code\/p26\.js/.test(jsText['game.js'] || '');
  const p26Refs = p26Dynamic && f.rel.startsWith('assets/art/code/p26');
  const p27Dynamic = /assets\/art\/code\/p27\.js/.test(jsText['game.js'] || '');
  // P27 分包代码与素材整体在 assets/art 分包，由 game.js 动态 import p27.js 后按需加载。
  const p27Refs = p27Dynamic && (f.rel.startsWith('assets/art/code/p27') || f.rel.startsWith('assets/art/p27/'));
  const lazyByDesign = f.rel.startsWith('assets/art/licenses/') || f.rel.startsWith('assets/art/p20/atlas/') || p25Refs || p26Refs || p27Refs;
  if (!sets.lazyPaths.has(f.rel) && !lazyByDesign) splitIssues.push(`分包候选未被 LAZY_SPRITES 懒加载：${f.rel}`);
  if (sets.eager.includes(f.rel)) splitIssues.push(`分包候选出现在首屏加载表：${f.rel}`);
}
const split = {
  roots: SPLIT_ROOTS,
  subpackage: summarize(splitFiles),
  mainAfter: summarize(splitMain),
  mainAfterMb: mb(summarize(splitMain).bytes),
  lazyOnly: splitIssues.length === 0,
  issues: splitIssues,
  targetOk: summarize(splitMain).bytes <= 3.2 * 1024 * 1024,
};

const main = summarize(mainFiles);
const gzipBytes = mainFiles.reduce((s, f) => {
  try { return s + gzipSync(readFileSync(join(rootDir, f.rel)), { level: 6 }).length; } catch { return s; }
}, 0);
const top = [...mainFiles].sort((a, b) => b.size - a.size).slice(0, 15).map((f) => ({
  rel: f.rel, size: f.size, kb: +(f.size / 1024).toFixed(1),
}));
const result = {
  schema: 'p18-d3-pack-audit-v1',
  root: rootDir,
  maxMb,
  limitBytes: Math.floor(maxMb * 1024 * 1024),
  main: {
    ...main,
    gzipBytes,
    gzipMb: mb(gzipBytes),
    headroomBytes: Math.floor(maxMb * 1024 * 1024) - main.bytes,
    headroomMb: mb(Math.floor(maxMb * 1024 * 1024) - main.bytes),
    pctOfLimit: +((main.bytes / (maxMb * 1024 * 1024)) * 100).toFixed(2),
  },
  subpackagesDeclared: subpackages,
  subpackages: summarize(subFiles),
  breakdown: Object.entries(main.byExt).sort((a, b) => b[1].size - a[1].size)
    .map(([ext, v]) => ({ ext, count: v.count, size: v.size, mb: mb(v.size) })),
  top,
  excludedAssets,
  unusedInPack,
  splitPreview: split,
  violations,
  files: mainFiles,
};

// 将发布包真实文件（按 packOptions.ignore 实算结果）落到空目录，供 pass-2 用发布产物实跑冒烟。
// 默认不复制 preview.html（它被 ignore，不进发布包）；仅 --with-preview 时作为测试垫片附加。
if (opt('--stage')) {
  const dest = resolve(opt('--stage'));
  if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  for (const f of allPacked) {
    const to = join(dest, f.rel);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(rootDir, f.rel), to);
  }
  if (has('--with-preview')) copyFileSync(join(rootDir, 'preview.html'), join(dest, 'preview.html'));
  // 审计清单写在 stage 目录之外，保证 stage 内只有真实发布文件（+可选测试垫片 preview.html）
  writeFileSync(`${dest}.manifest.json`, JSON.stringify({
    schema: 'p18-d3-pack-stage-v1',
    source: rootDir,
    main: { count: mainFiles.length, bytes: main.bytes },
    subpackages: subFiles.length,
    files: allPacked.map((f) => f.rel),
    withPreview: has('--with-preview'),
  }, null, 2));
  console.log(`staged ${allPacked.length} files → ${dest}${has('--with-preview') ? ' (+preview.html 测试垫片)' : ''}；清单 ${dest}.manifest.json`);
}

if (has('--list')) {
  for (const f of mainFiles) console.log(`${String(f.size).padStart(9)}  ${f.rel}`);
}
if (has('--json') || opt('--out')) {
  const p = resolve(opt('--json') || opt('--out'));
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify(result, null, 2));
  console.log(`wrote ${p}`);
}
if (!has('--quiet')) {
  console.log(`主包：${main.count} 文件 · ${main.mb} MB（上限 ${maxMb.toFixed(2)} MB，占比 ${result.main.pctOfLimit}%，余量 ${result.main.headroomMb} MB，gzip 估算 ${result.main.gzipMb} MB）`);
  console.log('体积构成：' + result.breakdown.map((b) => `${b.ext} ${b.mb}MB/${b.count}`).join('  '));
  console.log('Top 文件：' + top.slice(0, 8).map((t) => `${t.rel} ${t.kb}KB`).join('  '));
  console.log(`未用素材混入主包：${unusedInPack.length}；已排除敏感/开发文件：${violations.length === 0 ? 'OK' : violations.join('; ')}`);
  console.log(`分包候选（${SPLIT_ROOTS.join(' / ')}）：主包 → ${split.mainAfter.mb} MB，分包 ${split.subpackage.mb} MB，全部懒加载=${split.lazyOnly}，≤3.2MB=${split.targetOk}`);
  if (split.issues.length) console.log('  ' + split.issues.join('\n  '));
}
if (violations.length || unusedInPack.length || main.bytes > maxMb * 1024 * 1024) {
  console.error('PACK AUDIT: FAIL');
  process.exitCode = 1;
} else {
  console.log('PACK AUDIT: PASS');
}
