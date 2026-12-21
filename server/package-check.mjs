#!/usr/bin/env node
// 发布包裁剪门禁（对应《部署手册》§9）：按 project.config.json 的 packOptions.ignore 实算。
// 校验 server/、tools/、js.bak/、开发页、文档、根点文件等不会进入小游戏包，并输出体积。
// 用法：
//   npm run pack:check
//   node package-check.mjs --max-mb 3.2
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const maxMbArg = (() => {
  const i = argv.indexOf('--max-mb');
  return i >= 0 ? Number(argv[i + 1]) : 4;
})();
const maxMb = Number.isFinite(maxMbArg) && maxMbArg > 0 ? maxMbArg : 4;

let failCount = 0;
function fail(msg) {
  failCount++;
  if (failCount <= 30) console.log(`[FAIL] ${msg}`);
  if (failCount === 31) console.log('[FAIL] ... 其余失败项已省略');
  process.exitCode = 1;
}

const config = JSON.parse(readFileSync(join(ROOT, 'project.config.json'), 'utf8'));
const gameJson = JSON.parse(readFileSync(join(ROOT, 'game.json'), 'utf8'));
const subRoots = (Array.isArray(gameJson.subpackages) ? gameJson.subpackages : [])
  .map((s) => String((s && s.root) || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''))
  .filter(Boolean);
const inSub = (rel) => subRoots.some((r) => rel === r || rel.startsWith(`${r}/`));
const rules = ((config.packOptions && config.packOptions.ignore) || []).map((r) => ({
  type: r.type,
  // regexp 保留原始转义；其余路径规则统一为正斜杠
  value: r.type === 'regexp' ? String(r.value || '') : String(r.value || '').replace(/\\/g, '/'),
}));
for (const r of rules) {
  if (r.type === 'regexp') {
    try { r.re = new RegExp(r.value); } catch (e) { fail(`ignore regexp 无法编译：${r.value}（${e.message}）`); }
  }
}

function ignored(rel, isDir) {
  for (const r of rules) {
    if (r.type === 'folder' && (rel === r.value || rel.startsWith(`${r.value}/`))) return true;
    if (r.type === 'file' && !isDir && rel === r.value) return true;
    if (r.type === 'suffix' && !isDir && rel.endsWith(r.value)) return true;
    if (r.type === 'prefix' && rel.startsWith(r.value)) return true;
    if (r.type === 'regexp' && r.re && r.re.test(rel)) return true;
  }
  return false;
}

// 必须排除项：缺一条就说明配置被改坏了
const required = [
  ['folder', '.git'], ['file', '.git'], ['regexp', '^\\..*'], ['file', '.gitignore'],
  ['folder', '.venv'], ['folder', 'node_modules'],
  ['folder', 'server'], ['folder', 'tools'], ['folder', 'docs'], ['folder', '_sim'],
  ['folder', 'ma'], ['folder', 'js.bak-20261202'], ['folder', '.shots'], ['folder', 'log'],
  ['folder', 'logs'], ['folder', 'test-results'], ['folder', 'playwright-report'],
  ['file', 'preview.html'], ['file', '_sim_harness.html'], ['file', 'blockers.json'],
  ['suffix', '.md'],
];
for (const [type, value] of required) {
  if (!rules.some((r) => r.type === type && r.value === value)) {
    fail(`project.config.json 缺少 ignore：${type} ${value}`);
  }
}

// 忽略规则回归：根点文件/依赖/开发目录必须排除，运行时文件必须保留
const regression = [
  ['.gitignore', false, true], ['.env', false, true], ['.DS_Store', false, true],
  ['.vscode', true, true], ['.idea', true, true], ['.venv', true, true],
  ['node_modules', true, true], ['server', true, true], ['tools', true, true],
  ['docs', true, true], ['_sim', true, true], ['_sim_harness.html', false, true],
  ['preview.html', false, true], ['blockers.json', false, true], ['README.md', false, true],
  ['logs', true, true], ['test-results', true, true], ['playwright-report', true, true],
  ['js/game.js', false, false], ['game.js', false, false], ['game.json', false, false],
  ['project.config.json', false, false], ['package.json', false, false],
  ['assets/sprites/ship.png', false, false],
];
let regressionFailed = 0;
for (const [rel, isDir, expectIgnored] of regression) {
  if (ignored(rel, isDir) !== expectIgnored) {
    regressionFailed++;
    fail(`ignore 回归：${rel}${isDir ? '/' : ''} 应${expectIgnored ? '被忽略' : '保留'}，实际${expectIgnored ? '未忽略' : '被忽略'}`);
  }
}
if (!regressionFailed) console.log(`忽略规则回归：${regression.length}/${regression.length} 通过（根点文件/依赖/开发目录排除，运行时文件保留）`);

const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const rel = abs.slice(ROOT.length + 1).split(sep).join('/');
    const st = statSync(abs);
    if (st.isDirectory()) {
      if (ignored(rel, true)) continue;
      walk(abs);
    } else if (!ignored(rel, false)) {
      files.push({ rel, size: st.size });
    }
  }
}
walk(ROOT);

// 双保险：即使 ignore 写错，也绝不能把敏感/开发文件/根点文件算进包
const forbidden = /^(server|tools|docs|_sim|ma|js\.bak-20261202|\.shots|log|logs|node_modules|test-results|playwright-report)\/|^(net-dev\.html|preview\.html|_sim_harness\.html|menu-concepts\.html|blockers\.json|js\/net\/dev-page\.js)$|(?:^|\/)\.[^/]+/;
for (const f of files) {
  if (forbidden.test(f.rel)) fail(`发布包混入禁止文件：${f.rel}`);
}

// 白名单：只允许运行时真正需要的文件。工程根之外的中间件（如 C:\ma）不在打包根内；
// 若被复制/链接进工程根，下面的白名单会直接判失败。
const ALLOWED_TOP = new Set(['js', 'assets']);
const ALLOWED_ROOT_FILES = new Set(['game.js', 'game.json', 'project.config.json', 'package.json']);
for (const f of files) {
  const parts = f.rel.split('/');
  const ok = parts.length === 1 ? ALLOWED_ROOT_FILES.has(parts[0]) : ALLOWED_TOP.has(parts[0]);
  if (!ok) fail(`发布包混入非运行时文件：${f.rel}`);
}

const mainFiles = files.filter((f) => !inSub(f.rel));
const subFiles = files.filter((f) => inSub(f.rel));
const total = mainFiles.reduce((s, f) => s + f.size, 0);
const subTotal = subFiles.reduce((s, f) => s + f.size, 0);
const byExt = new Map();
for (const f of mainFiles) {
  const ext = extname(f.rel).toLowerCase() || '(none)';
  const cur = byExt.get(ext) || { count: 0, size: 0 };
  cur.count++;
  cur.size += f.size;
  byExt.set(ext, cur);
}
const mb = (v) => (v / 1024 / 1024).toFixed(2);
const top = [...byExt.entries()]
  .sort((a, b) => b[1].size - a[1].size)
  .slice(0, 5)
  .map(([ext, v]) => `${ext} ${mb(v.size)}MB/${v.count}`)
  .join('  ');

console.log(`发布包：${mainFiles.length} 文件 · ${mb(total)} MB（主包，上限 ${maxMb.toFixed(2)} MB）`);
console.log(`主包精确字节：${total} / ${Math.round(maxMb * 1024 * 1024)}（余量 ${Math.round(maxMb * 1024 * 1024) - total} B）`);
console.log(`体积构成：${top}`);
if (subRoots.length) {
  for (const f of subFiles) {
    if (!f.rel.startsWith('assets/')) fail(`分包内出现非资源文件：${f.rel}`);
  }
  console.log(`分包：${subFiles.length} 文件 · ${mb(subTotal)} MB（${subRoots.join(', ')}，独立/按需加载）`);
  if (subTotal > 20 * 1024 * 1024) fail(`分包合计 ${mb(subTotal)} MB 超过上限 20.00 MB`);
}
if (total > maxMb * 1024 * 1024) {
  fail(`主包 ${mb(total)} MB 超过上限 ${maxMb.toFixed(2)} MB`);
}

if (process.exitCode) {
  console.error('PACK CHECK: FAIL');
} else {
  console.log('PACK CHECK: PASS（根点文件、docs/、.shots/、_sim/、tools/、server/、js.bak/、开发页与中间件均已排除）');
}
