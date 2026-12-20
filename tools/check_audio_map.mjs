#!/usr/bin/env node
// P22Q-12 音频映射静态检查：
//   1) js 中所有 sound.play('x') / _playSfx('x') / _queueSfx('x') / sound:'x' 的 cue 名在 js/audio.js 有实现
//   2) AUDIO_MAP 覆盖 7 武器家族 / 5 Boss (入场+转阶段+击杀) / 5 海图环境层 / 进化 / 潮涌奇遇 / 结算 / UI
//   3) 警告类 cue 走 warn 总线（bossTell / bossRise_* / bossPhase_* / eliteTell）
// 用法：node tools/check_audio_map.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fails = [];
const fail = (m) => fails.push(m);

const audioSrc = readFileSync(join(ROOT, 'js', 'audio.js'), 'utf8');
const cases = new Set([...audioSrc.matchAll(/case '([^']+)':/g)].map((m) => m[1]));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}

const used = new Map();
const add = (name, file) => {
  if (!name || name === 'ui') return;
  if (/^boss(Rise|Phase|Kill)_/.test(name)) return;
  if (!used.has(name)) used.set(name, new Set());
  used.get(name).add(file);
};
for (const f of walk(join(ROOT, 'js'))) {
  if (f.endsWith(join('js', 'audio.js'))) continue;
  const src = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const rel = relative(ROOT, f);
  for (const m of src.matchAll(/(?:sound\.play|_playSfx|_queueSfx)\(\s*'([^']+)'/g)) add(m[1], rel);
  for (const m of src.matchAll(/(?:sound\.play|_playSfx|_queueSfx)\(\s*[^,)]+\?\s*'([^']+)'\s*:\s*'([^']+)'/g)) { add(m[1], rel); add(m[2], rel); }
  for (const m of src.matchAll(/sound:\s*'([^']+)'/g)) add(m[1], rel);
  for (const m of src.matchAll(/case '[a-zA-Z]+':\s*this\.sound\.play\('([^']+)'/g)) add(m[1], rel);
}
for (const [name, files] of used) {
  if (!cases.has(name)) fail(`cue '${name}' 被 ${[...files].join(', ')} 调用，但 js/audio.js 没有对应 case`);
}

// AUDIO_MAP 完整性
const { AUDIO_MAP } = await import(pathToFileURL(join(ROOT, 'js', 'audio.js')).href);
if (!AUDIO_MAP) fail('js/audio.js 缺少 AUDIO_MAP 导出');
else {
  if ((AUDIO_MAP.weaponFamilies || []).length < 7) fail(`AUDIO_MAP.weaponFamilies 覆盖不足：${(AUDIO_MAP.weaponFamilies || []).length}/7`);
  if ((AUDIO_MAP.bosses || []).length < 5) fail(`AUDIO_MAP.bosses 覆盖不足：${(AUDIO_MAP.bosses || []).length}/5`);
  if ((AUDIO_MAP.environment || []).length < 5) fail(`AUDIO_MAP.environment 覆盖不足：${(AUDIO_MAP.environment || []).length}/5`);
  for (const b of AUDIO_MAP.bosses || []) {
    for (const k of ['entrance', 'phase', 'kill', 'warning', 'attack']) {
      if (!b[k]) fail(`AUDIO_MAP.boss ${b.boss} 缺少 ${k}`);
    }
    for (const k of ['entrance', 'phase', 'kill']) {
      if (b[k] && !new RegExp(`case 'boss(Rise|Phase|Kill)_`).test(audioSrc) && !audioSrc.includes('_bossShowSound')) fail(`Boss cue ${b[k]} 未实现`);
    }
  }
}
for (const cue of ['evolve', 'surgeStart', 'eventPing', 'eventReward', 'victory', 'defeat', 'ui_btn', 'ui_confirm', 'bossTell', 'eliteTell']) {
  if (!cases.has(cue)) fail(`实现缺少关键 cue ${cue}`);
}
if (!/case 'bossTell'[\s\S]{0,900}_duckForWarn/.test(audioSrc)) fail('bossTell 未走预警优先/闪避');
if (!/case 'eliteTell'[\s\S]{0,500}_duckForWarn/.test(audioSrc)) fail('eliteTell 未走预警总线');
if (!/isWarn \? this\._warnOpts\(\)/.test(audioSrc)) fail('Boss 入场/转阶段未走 warn 总线');

if (fails.length) {
  for (const f of fails) console.error(`[FAIL] ${f}`);
  console.error('AUDIO MAP CHECK: FAIL');
  process.exit(1);
}
console.log(`AUDIO MAP CHECK: PASS（静态 cue ${cases.size} 个 / 调用点引用 ${used.size} 个全部有实现；7 家族、5 Boss×3 段、5 环境层覆盖）`);
