#!/usr/bin/env node
// 发布门禁总入口：一条命令跑完可复跑的检查，任一失败即非 0 退出。
//   npm run release:check          # 语法 + 模拟器重编译 + 文案 + server 测试 + 打包裁剪
//   npm run release:check:ci       # 无 IDE 环境：跳过模拟器，标注“未验证模拟器”
//   node tools/release-check.mjs --skip-sim
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const skipSim = argv.includes('--skip-sim');
const results = [];
const skipped = [];

function runStep(name, args, cwd = ROOT, timeout = 300000) {
  const r = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout });
  const out = `${r.stdout || ''}${r.stderr || ''}`.trim();
  const ok = r.status === 0;
  results.push({ name, ok });
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}`);
  if (!ok) console.log(out.slice(0, 4000));
  return ok;
}

// 1. 语法 /（可选）模拟器重编译 / 真实打包
const gateArgs = ['tools/build-gate.mjs'];
if (skipSim) gateArgs.push('--skip-sim');
runStep(skipSim ? '语法门禁（模拟器跳过）' : '语法 + 模拟器重编译', gateArgs);

// 2. 文案数值门禁
runStep('文案数值门禁', ['tools/check_text_values.mjs']);

// 3. server 测试
const testDir = join(ROOT, 'server', 'test');
const tests = readdirSync(testDir).filter((f) => f.endsWith('.test.mjs')).map((f) => `test/${f}`);
runStep('server 测试', ['--test', ...tests], join(ROOT, 'server'), 180000);

// 4. 发布包裁剪与体积
runStep('打包裁剪门禁', ['server/package-check.mjs']);

// 5. 降级/注入断言：没有真实 AppID/域名时也必须行为可预期
async function assertions() {
  const checks = [];
  const assert = (ok, msg) => { checks.push({ ok, msg }); };
  try {
    const { resolveNetEndpoint } = await import(pathToFileURL(join(ROOT, 'js/net/endpoint.js')).href);
    const oldEnv = globalThis.__NET_ENV;
    const oldUrl = globalThis.__NET_URL;
    delete globalThis.__NET_URL;
    globalThis.__NET_ENV = 'production';
    assert(resolveNetEndpoint({ search: '' }).url === '', '生产环境未注入地址时必须返回空串，不能回退本机地址');
    globalThis.__NET_ENV = 'development';
    assert(resolveNetEndpoint({ search: '' }).url === '', '开发环境未注入地址时也不得内置本机默认地址');
    globalThis.__NET_URL = 'wss://example.invalid/ws';
    assert(resolveNetEndpoint({ search: '' }).url === 'wss://example.invalid/ws', '注入 __NET_URL 时应使用注入地址');
    if (oldEnv === undefined) delete globalThis.__NET_ENV; else globalThis.__NET_ENV = oldEnv;
    if (oldUrl === undefined) delete globalThis.__NET_URL; else globalThis.__NET_URL = oldUrl;

    const { Ads } = await import(pathToFileURL(join(ROOT, 'js/ads.js')).href);
    const ads = new Ads();
    assert(ads.configured === false && ads.available === false, 'unitId 为空时广告必须灰显（available=false）');
    assert(ads.reason === 'unconfigured', 'unitId 为空时 reason=unconfigured');

    const { Telemetry } = await import(pathToFileURL(join(ROOT, 'js/telemetry.js')).href);
    const tlm = new Telemetry({ endpoint: '' });
    assert(tlm.debug().remote === false, 'endpoint 为空时埋点必须降级为本地队列（remote=false）');
    tlm.setEnabled(false);
  } catch (err) {
    checks.push({ ok: false, msg: `断言异常：${err && err.message || err}` });
  }
  const bad = checks.filter((c) => !c.ok);
  for (const c of bad) console.log(`[FAIL] ${c.msg}`);
  results.push({ name: '降级/注入断言', ok: bad.length === 0 });
  console.log(`${bad.length ? '[FAIL]' : '[PASS]'} 降级/注入断言（${checks.length} 项）`);
}
await assertions();

if (skipSim) skipped.push('模拟器重编译与 console 扫描（--skip-sim）');

const failed = results.filter((r) => !r.ok);
console.log('');
if (failed.length) {
  console.error(`RELEASE CHECK: FAIL（${failed.length}/${results.length} 失败）`);
  process.exit(1);
}
console.log(`RELEASE CHECK: PASS（${results.length} 项）`);
if (skipped.length) console.log(`未验证项：${skipped.join('；')}`);
