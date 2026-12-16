#!/usr/bin/env node
// 发布包裁剪门禁（对应《部署手册》§9）：按 project.config.json 的 packOptions.ignore 实算。
// 校验 server/、tools/、js.bak/、开发页、文档等不会进入小游戏包，并输出体积。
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

function fail(msg) {
  console.log(`[FAIL] ${msg}`);
  process.exitCode = 1;
}

const config = JSON.parse(readFileSync(join(ROOT, 'project.config.json'), 'utf8'));
const rules = ((config.packOptions && config.packOptions.ignore) || []).map((r) => {
  const type = r.type;
  const raw = String(r.value || '');
  return { type, value: type === 'regexp' ? raw : raw.replace(/\\/g, '/') };
});

function ignored(rel, isDir) {
  for (const r of rules) {
    if (r.type === 'folder' && (rel === r.value || rel.startsWith(`${r.value}/`))) return true;
    if (r.type === 'file' && !isDir && rel === r.value) return true;
    if (r.type === 'suffix' && !isDir && rel.endsWith(r.value)) return true;
    if (r.type === 'prefix' && rel.startsWith(r.value)) return true;
    if (r.type === 'regexp') {
      try { if (new RegExp(r.value).test(rel)) return true; } catch (e) { /* 无效正则按未命中处理 */ }
    }
  }
  return false;
}

// 必须排除项：缺一条就说明配置被改坏了
const required = [
  ['folder', '.git'], ['file', '.git'], ['file', '.gitignore'], ['regexp', '^\\..*'],
  ['folder', '.venv'], ['folder', 'node_modules'],
  ['folder', 'server'], ['folder', 'tools'], ['folder', 'docs'], ['folder', '_sim'],
  ['folder', 'ma'], ['folder', 'js.bak-20261202'], ['folder', '.shots'], ['folder', 'log'],
  ['file', 'preview.html'], ['file', '_sim_harness.html'], ['file', 'blockers.json'],
  ['suffix', '.md'],
];
for (const [type, value] of required) {
  if (!rules.some((r) => r.type === type && r.value === value)) {
    fail(`project.config.json 缺少 ignore：${type} ${value}`);
  }
}

// 忽略规则回归：根目录点文件/点目录、依赖、测试夹具与开发文档必须被忽略，运行时代码必须保留。
const regression = [
  ['.gitignore', false, true], ['.env', false, true], ['.DS_Store', false, true],
  ['.vscode/settings.json', false, true], ['.venv/bin/python', false, true],
  ['node_modules/pkg/index.js', false, true], ['server/test/pvp.test.mjs', false, true],
  ['tools/regress/run.py', false, true], ['docs/制作手册.md', false, true],
  ['_sim_harness.html', false, true], ['preview.html', false, true], ['blockers.json', false, true],
  ['js/game.js', false, false], ['assets/keyart.jpg', false, false],
  ['game.js', false, false], ['game.json', false, false], ['project.config.json', false, false],
];
for (const [rel, isDir, shouldIgnore] of regression) {
  if (ignored(rel, isDir) !== shouldIgnore) {
    fail(`打包忽略回归失败：${rel} 应${shouldIgnore ? '被忽略' : '保留'}`);
  }
}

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

// 双保险：即使 ignore 写错，也绝不能把敏感/开发文件算进包
const forbidden = /^(server|tools|docs|_sim|ma|js\.bak-20261202|\.shots|log|node_modules)\/|^(net-dev\.html|preview\.html|_sim_harness\.html|menu-concepts\.html|blockers\.json|js\/net\/dev-page\.js)$/;
for (const f of files) {
  if (f.rel.split('/').some((seg) => seg.startsWith('.'))) fail(`发布包混入点文件/点目录：${f.rel}`);
}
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

// 发布包内容扫描（P0-2）：不许出现本机地址 / 明文 ws / 开发端口。
// 只扫真正进小游戏包的文件；server/、tools/、docs/、preview.html 等不打包，不参与。
const TEXT_EXT = new Set(['', '.js', '.mjs', '.cjs', '.json', '.html', '.htm', '.css', '.txt', '.svg']);
const LOCAL_ADDR_RE = /(?:127(?:\.\d{1,3}){3}|localhost|\[::1\]|0\.0\.0\.0|\bws:\/\/|:(?:8787)\b)/i;
const localHits = [];
for (const f of files) {
  if (!TEXT_EXT.has(extname(f.rel).toLowerCase())) continue;
  const lines = readFileSync(join(ROOT, f.rel), 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    if (LOCAL_ADDR_RE.test(line)) localHits.push(`${f.rel}:${i + 1}: ${line.trim().slice(0, 120)}`);
  });
}
if (localHits.length) {
  fail(`发布包出现本机地址/明文 ws/开发端口（${localHits.length} 处）：\n  ${localHits.join('\n  ')}`);
}

const total = files.reduce((s, f) => s + f.size, 0);
const byExt = new Map();
for (const f of files) {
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

console.log(`发布包：${files.length} 文件 · ${mb(total)} MB（上限 ${maxMb.toFixed(2)} MB）`);
console.log(`体积构成：${top}`);
if (total > maxMb * 1024 * 1024) {
  fail(`主包 ${mb(total)} MB 超过上限 ${maxMb.toFixed(2)} MB`);
}

if (process.exitCode) {
  console.error('PACK CHECK: FAIL');
} else {
  console.log('PACK CHECK: PASS（docs/、.shots/、_sim/、tools/、server/、js.bak/、开发页与中间件均已排除）');
}
