#!/usr/bin/env node
// P20-10 性能/降级守卫（Node 零依赖）：
//   1) 全屏模糊/多层叠加入口 BackdropFX：low ≤1 层且无模糊，mid ≤2 层且无模糊，reduceFx 强制 low
//   2) js 源码里不允许在 postfx.js 之外手写全屏 ctx.filter='blur(...)'（防止新 UI 绕过降级）
// 用法：npm run check:p20-guards
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const failures = [];
const fail = (m) => failures.push(m);

function fakeCtx() {
  const grad = { addColorStop() {} };
  return {
    save() {}, restore() {}, fillRect() {},
    createLinearGradient() { return grad; },
    drawImage() {},
  };
}

const mod = await import(pathToFileURL(join(ROOT, 'js', 'postfx.js')).href);
const { BACKDROP_TIERS, BackdropFX, resolveBackdropTier } = mod;
if (!BACKDROP_TIERS || !BackdropFX) fail('js/postfx.js 缺少 BACKDROP_TIERS/BackdropFX 导出');
else {
  if (!(BACKDROP_TIERS.low.maxLayers <= 1 && BACKDROP_TIERS.low.blur === false)) fail('BACKDROP_TIERS.low 必须 ≤1 层且无模糊');
  if (!(BACKDROP_TIERS.mid.maxLayers <= 2 && BACKDROP_TIERS.mid.blur === false)) fail('BACKDROP_TIERS.mid 必须 ≤2 层且无模糊');
  if (resolveBackdropTier('high', { reduceFx: true }) !== 'low') fail('reduceFx 必须把 high 降到 low');
  const low = new BackdropFX('low');
  const sLow = low.draw(fakeCtx(), 0, 0, 320, 180);
  if (!(sLow.layers <= 1 && sLow.blur === false)) fail(`low 实际 layers=${sLow.layers} blur=${sLow.blur}`);
  const mid = new BackdropFX('mid');
  const sMid = mid.draw(fakeCtx(), 0, 0, 320, 180);
  if (!(sMid.layers <= 2 && sMid.blur === false)) fail(`mid 实际 layers=${sMid.layers} blur=${sMid.blur}`);
  const high = new BackdropFX('high');
  const sHigh = high.draw(fakeCtx(), 0, 0, 320, 180);
  // Node 无 canvas：prepare 不会成功，high 必须安全回退到 ≤2 层且无模糊
  if (!(sHigh.layers <= 2 && sHigh.blur === false)) fail(`high 无快照/无 filter 时应回退 ≤2 层无模糊，实际 layers=${sHigh.layers} blur=${sHigh.blur}`);
  console.log(`[PASS] BackdropFX 降级：low=${sLow.layers}层/${sLow.blur ? '模糊' : '无模糊'} mid=${sMid.layers}层 high回退=${sHigh.layers}层`);
}

// 静态扫描：js/**/*.js 中除 postfx.js 外不得出现 ctx.filter = 'blur...' / filter = `blur
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}
const hits = [];
for (const f of walk(join(ROOT, 'js'))) {
  const rel = relative(ROOT, f).split(sep).join('/');
  if (rel === 'js/postfx.js') continue;
  const src = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  if (/\.filter\s*=\s*['"`][^'"`]*\bblur\s*\(/.test(src)) hits.push(rel);
}
if (hits.length) fail(`postfx.js 之外出现未走降级的全屏模糊：${hits.join(', ')}`);
else console.log('[PASS] 全屏模糊只在 js/postfx.js 的 BackdropFX 内（受画质档约束）');

// 字体/图集产物存在性（内容校验分别由 check:fonts / assets:check 负责）
for (const rel of [
  'assets/fonts/night-wenkai-title.woff2', 'assets/fonts/night-misans-body.woff2', 'assets/fonts/night-cinzel-numerals.woff2',
  'assets/p20/manifest.json',
]) {
  try { if (!statSync(join(ROOT, rel)).isFile()) fail(`缺少 ${rel}`); } catch { fail(`缺少 ${rel}`); }
}
if (!failures.some((f) => f.includes('缺少 assets/'))) console.log('[PASS] 字体/图集产物存在（Night WenKai / Night MiSans / Cinzel + P20 图集）');

if (failures.length) {
  for (const f of failures) console.error(`[FAIL] ${f}`);
  console.error('P20 GUARDS: FAIL');
  process.exit(1);
}
console.log('P20 GUARDS: PASS');
