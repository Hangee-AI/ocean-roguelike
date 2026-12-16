#!/usr/bin/env node
// P18-B2R 校验：3 类新增事件 + 15 条海域变体都能被事件系统读入、三个选项都能停圈读条并结算。
// 用法：node docs/handoff/P18-B2R/artifacts/verify_p18b2r_events.mjs
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const load = (p) => import(pathToFileURL(join(ROOT, p)).href);
const { RUN_EVENTS, runEventVariant } = await load('js/content.js');
const { RunEvents } = await load('js/runEvents.js');

const NEW_KINDS = ['tideBell', 'wreckCache', 'fogLamp'];
const BIOMES = ['reef', 'ice', 'graveyard', 'trench', 'village'];
const DIGITS = /[0-9０-９]/;
const PROMISES = /永久|必定|保证|必得|%|％|秒/;
const failures = [];
const rows = [];

const len = (s) => [...String(s || '')].length;
const fail = (msg) => failures.push(msg);

if (RUN_EVENTS.kinds.length !== 8) fail(`kinds 应为 8 类，实际 ${RUN_EVENTS.kinds.length}`);
for (const k of NEW_KINDS) {
  if (!RUN_EVENTS.kinds.includes(k)) fail(`kinds 缺少 ${k}`);
  if (!RUN_EVENTS.defs[k]) fail(`defs 缺少 ${k}`);
}

function stubMap(biome) {
  return {
    biome, width: 2400, height: 1800,
    center: { x: 1200, y: 900 }, midR: 520,
    spawns: [], rocks: [], chest: null, landmarks: [],
    fx: {
      gardens: [], wrecks: [], huts: [], rim: [],
      trench: { x: 1200, y: 900 },
    },
  };
}

function stubGame() {
  const ship = {
    x: 1200, y: 900, hp: 100, maxHp: 100, vx: 0, vy: 0,
    angle: 0, invincible: 0, playerId: 0,
  };
  const p = { id: 0, ship, wreck: false, weapons: {} };
  const fish = [];
  return {
    hud: { score: 0, onEvent() {} },
    players: [p], p: null,
    fishSchool: {
      fishes: fish, projectiles: [],
      _makeKind: (x, y, kind) => ({ x, y, kind, hp: 5, dead: false }),
    },
    itemNodes: [], events: [], eventScore: 0,
    camera: { x: 0, y: 0, viewW: 960, viewH: 540, addShake() {} },
    sound: { play() {} },
  };
}

let variantsOk = 0;
let optionsOk = 0;
let readOk = 0;

for (const biome of BIOMES) {
  for (const kind of NEW_KINDS) {
    const variant = runEventVariant(kind, biome);
    if (!variant) { fail(`${kind}/${biome}: runEventVariant 读不到`); continue; }
    if (variant.id !== `${kind}/${biome}`) fail(`${kind}/${biome}: id=${variant.id}`);
    if (!variant.trigger || variant.trigger.biome !== biome || variant.trigger.kind !== kind) {
      fail(`${kind}/${biome}: trigger 不匹配`);
    }
    const hintLen = len(variant.hint);
    if (hintLen > 14) fail(`${kind}/${biome}: hint ${hintLen} 字 > 14`);
    for (const field of ['name', 'hint', 'appear', 'timeoutLine']) {
      const t = String(variant[field] || '');
      if (!t) fail(`${kind}/${biome}: 缺少 ${field}`);
      if (DIGITS.test(t)) fail(`${kind}/${biome}.${field}: 含阿拉伯数字`);
      if (PROMISES.test(t)) fail(`${kind}/${biome}.${field}: 含承诺/数值词`);
    }
    const opts = variant.options || [];
    if (opts.length < 2 || opts.length > 3) fail(`${kind}/${biome}: options ${opts.length} 个，应为 2–3`);
    const keys = new Set();
    let realChoices = 0;
    for (const o of opts) {
      if (!o.key || !o.label || !o.brief || !o.line) fail(`${kind}/${biome}: 选项字段缺失 ${o.key}`);
      if (keys.has(o.key)) fail(`${kind}/${biome}: 选项键重复 ${o.key}`);
      keys.add(o.key);
      if (!Array.isArray(o.at)) fail(`${kind}/${biome}.${o.key}: 缺少选项圈位置 at`);
      for (const field of ['label', 'brief', 'line']) {
        const t = String(o[field] || '');
        if (DIGITS.test(t)) fail(`${kind}/${biome}.${o.key}.${field}: 含阿拉伯数字`);
        if (PROMISES.test(t)) fail(`${kind}/${biome}.${o.key}.${field}: 含承诺/数值词`);
      }
      const hasGain = o.gain && (o.gain.score || o.gain.items || o.gain.heal);
      const hasCost = o.cost && (o.cost.shipDamage || o.cost.ambush || o.cost.delayedAmbush || o.cost.pullTrench);
      const hasFx = o.effect && (o.effect.pushFish || o.effect.lure);
      if (hasGain && (hasCost || hasFx)) realChoices++;
      if (!o.key.match(/leave|cutRope|backOff/) && !(hasGain && (hasCost || hasFx))) {
        fail(`${kind}/${biome}.${o.key}: 缺少明确代价或收益`);
      }
    }
    if (realChoices < 2) fail(`${kind}/${biome}: 带代价与收益的选项不足 2 个`);
    variantsOk++;

    // 真实事件系统读入 + 每个选项停圈读条结算
    for (const o of opts) {
      const map = stubMap(biome);
      const game = stubGame();
      const re = new RunEvents(map, () => 0.37, 'high', null);
      re._spawn({ kind, spot: { x: 1200, y: 900 } }, game);
      const ev = re.list[re.list.length - 1];
      if (!ev || ev.def.name !== variant.name || ev.choice !== variant.options) {
        fail(`${kind}/${biome}.${o.key}: 事件系统未读到海域变体`);
        continue;
      }
      readOk++;
      const pos = re._optionPositions(ev, game.camera).find((x) => x.opt.key === o.key);
      if (!pos) { fail(`${kind}/${biome}.${o.key}: 选项圈位置缺失`); continue; }
      const ship = game.players[0].ship;
      ship.x = pos.x; ship.y = pos.y;
      const before = {
        score: game.hud.score,
        items: game.itemNodes.length,
        hp: ship.hp,
        fish: game.fishSchool.fishes.length,
        echoes: re._echoes.length,
      };
      for (let i = 0; i < 3; i++) re._updateChoice(ev, 0.5, game);
      if (!ev.used) { fail(`${kind}/${biome}.${o.key}: 停圈读条未结算`); continue; }
      const changed = game.hud.score !== before.score
        || game.itemNodes.length !== before.items
        || ship.hp !== before.hp
        || game.fishSchool.fishes.length !== before.fish
        || re._echoes.length !== before.echoes
        || ev.persist === true;
      if (changed) optionsOk++;
      else if (!/leave|cutRope|backOff/.test(o.key)) fail(`${kind}/${biome}.${o.key}: 结算没有任何变化`);
      if (/leave|cutRope|backOff/.test(o.key) && changed) fail(`${kind}/${biome}.${o.key}: 跳过项不应有收益或代价`);
    }
    rows.push({
      id: variant.id, biome, kind, name: variant.name,
      hint: variant.hint, hintLen, options: opts.map((o) => o.key),
    });
  }
}

if (variantsOk !== 15) fail(`15 条变体只读到 ${variantsOk} 条`);
if (readOk !== 45) fail(`45 个选项只读入 ${readOk} 个`);
if (optionsOk < 30) fail(`有效结算选项只有 ${optionsOk} 个（应 ≥30）`);

console.log(JSON.stringify({ kinds: RUN_EVENTS.kinds, variants: variantsOk, optionsRead: readOk, optionsApplied: optionsOk, failures, rows }, null, 2));
if (failures.length) {
  console.error(`FAIL ${failures.length} 项`);
  for (const m of failures) console.error(' - ' + m);
  process.exit(1);
}
console.error(`PASS 变体 ${variantsOk}/15 · 选项读入 ${readOk}/45 · 有效结算 ${optionsOk}/45`);
