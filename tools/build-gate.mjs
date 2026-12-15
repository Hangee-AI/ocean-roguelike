#!/usr/bin/env node
// 发布门禁：每次改动后必须跑一次，任何一步失败立即以非 0 退出。
//   node tools/build-gate.mjs                 # 语法检查 + 模拟器完整重编译
//   node tools/build-gate.mjs --window-id 14  # 跳过窗口发现，直接指定窗口
//   node tools/build-gate.mjs --pack          # 额外跑一次真实打包（需要有效 AppID）
//
// 说明：simulator-compile 返回 ok:true 只代表「已触发」，所以本脚本会继续读模拟器
// console，出现语法/编译类错误即判失败。
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def;
};
const client = opt('--client', 'trae');
const wantPack = argv.includes('--pack');
const skipSim = argv.includes('--skip-sim');
let failed = false;

function fail(msg) {
  failed = true;
  console.error(`[FAIL] ${msg}`);
}

function walkJs(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkJs(p, out);
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}

function run(cmd, args, timeout = 180000) {
  return spawnSync(cmd, args, { encoding: 'utf8', timeout, shell: true });
}

const files = [join(root, 'game.js'), ...walkJs(join(root, 'js'))];

// ① 每个打包内 JS 按 ES Module 做一次语法解析（可捕获半截文件/漏括号）
for (const f of files) {
  const r = spawnSync(process.execPath, ['--input-type=module', '--check'], {
    input: readFileSync(f, 'utf8'), encoding: 'utf8',
  });
  if (r.status !== 0) fail(`语法解析失败 ${relative(root, f)}\n${(r.stderr || '').trim()}`);
}
console.log(`[1/4] 语法解析 ${files.length} 个文件 ${failed ? '失败' : '通过'}`);

// ② 模块图（AC-GATE-07）：本地相对 import 的目标必须存在，防止 biomegold.js 缺失那类 S0
function localImports(file) {
  const src = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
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
  return specs;
}
let importCount = 0;
const missing = [];
for (const f of files) {
  for (const spec of localImports(f)) {
    if (!spec.startsWith('.')) continue; // 只查包内相对路径；裸模块名不进小程序包
    importCount++;
    const base = join(dirname(f), spec);
    const candidates = [base, `${base}.js`, join(base, 'index.js')];
    const hit = candidates.some((p) => {
      try { return statSync(p).isFile(); } catch { return false; }
    });
    if (!hit) missing.push(`${relative(root, f)} -> ${spec}`);
  }
}
if (missing.length) fail(`模块图缺失 ${missing.length} 处：\n${missing.join('\n')}`);
console.log(`[2/4] 模块图 ${files.length} 个文件 / ${importCount} 条本地 import，缺失 ${missing.length}`);

// ② 完整重编译（要求 IDE 已打开项目窗口）；干净环境可传 --skip-sim 只跑语法
let windowId = opt('--window-id', '');
if (skipSim) {
  console.log('[3/4] 重编译 SKIPPED（--skip-sim，模拟器未验证）');
  console.log('[4/4] console 扫描 SKIPPED（--skip-sim）');
} else if (!windowId) {
  const w = run('douyinide', ['-c', client, 'get-project-windows-info']);
  try {
    const j = JSON.parse(w.stdout);
    const hit = (j.codeWindows || []).find(
      (x) => (x.project?.uri?.fsPath || '').toLowerCase() === root.toLowerCase()
    );
    if (hit) windowId = String(hit.id);
  } catch { /* 留给下面的报错 */ }
}
if (!skipSim) {
  if (!windowId) {
    fail('找不到项目窗口：先在 IDE 打开该项目，或传 --window-id');
  } else {
    const c = run('douyinide', ['-c', client, 'simulator-compile', '--window-id', windowId]);
    let ok = false;
    try { ok = JSON.parse(c.stdout).ok === true; } catch { ok = false; }
    if (!ok) fail(`simulator-compile 未返回 ok:true\n${(c.stdout || c.stderr || '').trim()}`);
    console.log(`[3/4] 重编译 window=${windowId} ${ok ? '已触发' : '失败'}`);

    // ok:true 只代表已触发；读一次 console，拦语法/编译错误
    const m = run('douyinide', ['-c', client, 'miniapp-get-console-messages', '--window-id', windowId]);
    const bad = /Unexpected token|SyntaxError|Parse error|Module build failed|Compile ?Error|编译失败/i;
    if (m.status === 0 && bad.test(m.stdout)) {
      fail(`模拟器 console 出现编译错误\n${m.stdout.trim().slice(0, 2000)}`);
    }
    console.log('[4/4] console 错误扫描完成');
  }
}

// ③ 真实打包（上传链路同款；AppID 就绪前会被服务端拦下）
if (wantPack) {
  const p = run('douyinide', ['create-preview-qrcode', '--path', root, '--disable-cache'], 300000);
  const out = `${p.stdout || ''}${p.stderr || ''}`;
  if (/appid not valid/i.test(out)) {
    console.error('[BLOCKED] 真实打包被占位 AppID 拦下（appid not valid）；AppID 就绪后重跑本命令');
    process.exit(2);
  }
  if (p.status !== 0 || /"ok"\s*:\s*false/.test(out)) fail(`真实打包失败\n${out.trim().slice(0, 2000)}`);
  else console.log('[pack] 真实打包通过');
}

if (failed) {
  console.error('BUILD GATE: FAIL');
  process.exit(1);
}
console.log('BUILD GATE: PASS');
