// P27 战斗规则：镜潮海 / 熔潮海沟 / 8 新武器 / 6 被动 / 12 进化 / 12 敌人 / 4 精英 / 2 Boss / 8 遗物 / 4 契约 / 6 异象 / 6 词缀。
import { CONFIG } from '../../../js/config.js';
import { Game } from '../../../js/game.js';
import { ContractGame, Contracts } from '../../../js/contracts.js';
import { FishSchool } from '../../../js/fish.js';
import { BiomeBoss } from '../../../js/biomeBoss.js';
import { RunEvents } from '../../../js/runEvents.js';
import { WEAPON_ORDER } from '../../../js/codexdata.js';
import { p25Damage, p25Discover } from './p25game.js';
import { p25NearestFish, p25Ring, p25ModeId, p25GameState } from './p25core.js';
import {
  P27_WEAPONS, P27_PASSIVES, P27_EVOS, P27_MIRROR_ENEMIES, P27_EMBER_ENEMIES, P27_ELITES, P27_ELITE_DEFS,
  P27_ITEMS, P27_CONTRACTS, P27_CONTRACT_DEFS, P27_AFFIXES, P27_ANOMALIES, P27_ANOMALY_DEFS, P27_EVO_DEFS,
  P27_DATA, P27_ENEMY_DEFS, P27_RELIC_DEFS, EV_STARTS,
} from './p27data.js';
import { p27RegionOf } from './p27core.js';
import { P27_ART } from './p27art.js';

const TAU = Math.PI * 2;
const hyp = Math.hypot;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
const STORE = new WeakMap();
const FS_GAME = new WeakMap();
const ENEMY_ALL = [...P27_MIRROR_ENEMIES, ...P27_EMBER_ENEMIES];
const EVO_BY_CARD_P27 = {};
for (const e of P27_EVO_DEFS) EVO_BY_CARD_P27[e.cardId] = e;

function stOf(g) {
  let s = STORE.get(g);
  if (!s) { s = {}; STORE.set(g, s); }
  return s;
}
function wl(p, id) { return (p && p.weapons && (p.weapons[id] | 0)) || 0; }
function relic(p, id) { return !!(p && p.p27Relics && p.p27Relics[id]); }
function contract(g, id) { try { const c = g.contracts || g.contractBoard; return !!(c && c.accepted && c.accepted.has(id)); } catch (e) { return false; } }
function evolved(p, weapon) { return p && p.p27Evolved && p.p27Evolved[weapon]; }
function packOf(g) { const s = stOf(g); return s.region || null; }
function mapSize(g) {
  const m = g && g.mapGen && g.mapGen.map;
  return { w: (m && m.width) || 2400, h: (m && m.height) || 1600 };
}
function shipOf(g, p) { return (p && p.ship) || (g.players && g.players[0] && g.players[0].ship); }
function aliveFish(g) {
  const fs = (g.fishSchool && g.fishSchool.fishes) || [];
  return fs.filter((f) => f && !f.dead && !f.boss);
}
function nearestFish(g, x, y, range, filter) {
  const r2 = range * range; let best = null, bd = r2;
  for (const f of (g.fishSchool && g.fishSchool.fishes) || []) {
    if (!f || f.dead || f.boss) continue;
    if (f.p27Hidden) continue;
    if (filter && !filter(f)) continue;
    const d = dist2(x, y, f.x, f.y);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}
function fishInRadius(g, x, y, r, cb) {
  const r2 = r * r; const out = [];
  for (const f of (g.fishSchool && g.fishSchool.fishes) || []) {
    if (f && !f.dead && !f.boss && dist2(x, y, f.x, f.y) <= r2) { out.push(f); cb && cb(f); }
  }
  return out;
}
function p27Sfx(g, name) { try { g.sound && g.sound.play && g.sound.play(name); } catch (e) {  } }
function banner(g, text, color = '#ffe0a0') { try { g.hud && g.hud.onEvent && g.hud.onEvent({ type: 'banner', text, color, long: true }); } catch (e) {  } }
function noteP27Err(g, e) {
  if (typeof window !== 'undefined' && !window.__P27_ERR) window.__P27_ERR = String((e && e.stack) || e);
}

// ── 区域生态对象 ──
function buildEnv(g, region) {
  const { w, h } = mapSize(g);
  const cx = w * 0.5, cy = h * 0.5;
  const env = { region, t: 0, bands: [], reefs: [], vents: [], oils: [], steams: [] };
  if (region === 'mirror') {
    env.bands = [
      { cx: cx - w * 0.23, cy, half: 34, ang: 0.18, amp: w * 0.05, spd: 0.32, ph: 0.2, x: cx - w * 0.23, y: cy },
      { cx: cx + w * 0.24, cy: cy + 30, half: 34, ang: Math.PI - 0.22, amp: w * 0.045, spd: 0.26, ph: 2.1, x: cx + w * 0.24, y: cy + 30 },
    ];
    env.reefs = [
      { x: cx - w * 0.31, y: cy - h * 0.24, r: 46 }, { x: cx + w * 0.29, y: cy - h * 0.26, r: 46 },
      { x: cx - w * 0.28, y: cy + h * 0.25, r: 46 }, { x: cx + w * 0.32, y: cy + h * 0.23, r: 46 },
    ];
  } else if (region === 'ember') {
    env.vents = [
      { x: cx - w * 0.26, y: cy - h * 0.22, r: 46, timer: 2.2, phase: 0.2, state: 'idle', t: 0 },
      { x: cx + w * 0.24, y: cy - h * 0.24, r: 46, timer: 4.0, phase: 1.7, state: 'idle', t: 0 },
      { x: cx - w * 0.23, y: cy + h * 0.24, r: 46, timer: 5.4, phase: 3.1, state: 'idle', t: 0 },
      { x: cx + w * 0.28, y: cy + h * 0.22, r: 46, timer: 6.6, phase: 4.4, state: 'idle', t: 0 },
    ];
    env.oils = [
      { x: cx - w * 0.17, y: cy - h * 0.1, r: 64 }, { x: cx + w * 0.16, y: cy + h * 0.12, r: 68 },
      { x: cx + w * 0.08, y: cy - h * 0.26, r: 56 }, { x: cx - w * 0.09, y: cy + h * 0.27, r: 58 },
    ];
    // 熔潮海沟不再铺满屏的大雾团：蒸汽只在喷口预警/喷发时局部出现；迷雾只留给技能/特定事件
    env.steams = [];
  }
  return env;
}

// ── 运行初始化 ──
function initP27Run(g) {
  const region = p27RegionOf(g);
  g._p27Region = region;
  if (region === 'mirror' || region === 'ember') {
    const p25st = p25GameState(g);
    if (!p25st.discQueued) p25st.discQueued = {};
    if (!p25st.discQueued.map_guixu) {
      p25st.discQueued.map_guixu = 1;
      p25st.discQueue = (p25st.discQueue || []).filter((d) => d && d.key !== 'map_guixu');
      if (region === 'mirror') p25Discover(g, 'map_mirror', 'map', '镜潮海 · 另一艘船', '海面平得没有一道浪，船底却多出一艘倒着的船。镜面潮带会复制齐射，折光礁会把弹道折回去。', '先绕开折光礁，穿过镜面潮带前留好走位', { blocking: true, art: 'bossMirrormother' });
      else p25Discover(g, 'map_ember', 'map', '熔潮海沟 · 海在烧', '海底裂开火脉，油池漂在暗水上，熔潮喷口会先预热再喷发。', '先看喷口预热圈再走位，引怪踩油池点火', { blocking: true, art: 'bossEmberwhale' });
    }
  }
  const s = {
    g, region, t: 0, lastT: 0, kills: 0, eliteKills: 0, burnKills: 0, runKey: (g.runSerial | 0) + ':' + region,
    firstKillT: null, firstUpgradeT: null, firstEvoT: null, picks: 0, evoDone: [], choices: 0,
    zones: [], bolts: [], enemyBolts: [], beams: [], blades: [], delayed: [], mirrors: [], trails: [],
    floats: [], flashes: [], lanterns: new Map(), cannonCd: new Map(), bandCharge: new Map(), dashPrev: new Map(), dashTrail: new Map(),
    env: buildEnv(g, region), contractTimers: {}, echoCd: 0, echoWarn: 0, bossSkillT: 0, anomalyT: 1.5, anomalyTick: 0,
    forgeT: 0, lowMoonT: 0, modeT: 0, eliteSpawnT: 20, summons: 0, seenFish: {},
  };
  STORE.set(g, s);
  for (const p of g.players || []) {
    if (!p || !p.ship) continue;
    p.p27Relics = p.p27Relics || {};
    p.p27Evolved = p.p27Evolved || {};
    p.p27 = { dashMirror: 0 };
    // 新船自带初始武器
    const sid = p.ship.shipId || '';
    if (sid === 'ship_mirror') p.weapons.mirrorcannon = Math.max(1, wl(p, 'mirrorcannon'));
    if (sid === 'ship_ember') p.weapons.moltencannon = Math.max(1, wl(p, 'moltencannon'));
    if (p.nextXp) p.xp = Math.max(p.xp || 0, p.nextXp - 10);
    p.xp = p.xp || 0;
  }
  // P27.2-01 生存基线：新图开局船体 +15% 并回满（每局只生效一次；bare_hull 等模式规则仍在其后覆盖）
  if (region === 'mirror' || region === 'ember') {
    const bk = 'p27Buff:' + (g.runSerial | 0) + ':' + region;
    if (g._p27BuffKey !== bk) {
      g._p27BuffKey = bk;
      for (const pp of g.players || []) { const sh = pp && pp.ship; if (sh && sh.maxHp) { sh.maxHp = Math.round(sh.maxHp * 1.15); sh.hp = sh.maxHp; } }
    }
  }
  // 模式差异（9 模式各自规则）
  applyModeStart(g, s);
  // 开场 1.2 秒在船附近安排 2 条敌鱼，保证 0–3 秒见敌、1 秒内首次开火
  try {
    const fs = g.fishSchool; const p0 = g.players && g.players[0]; const s0 = p0 && p0.ship;
    if (fs && s0 && ENEMY_ALL.length) {
      const pool = region === 'ember' ? P27_EMBER_ENEMIES : (region === 'mirror' ? P27_MIRROR_ENEMIES : ENEMY_ALL);
      for (let i = 0; i < 2; i++) {
        const a = -Math.PI / 2 + (i ? 0.7 : -0.6);
        const f = spawnPackFish(g, pool[i % pool.length], s0.x + Math.cos(a) * 180, s0.y + Math.sin(a) * 180, 1, 0.75);
        if (f) { f.p27Spawned = 1; }
      }
    }
  } catch (e) {  }
  if (typeof window !== 'undefined') { window.__P27_LAST = { region, startedAt: Date.now() }; }
  return s;
}
function applyModeStart(g, st) {
  const mode = String(p25ModeId(g) || (g.mode && g.mode.id) || 'solo');
  st.mode = mode;
  const p0 = g.players && g.players[0]; const s = p0 && p0.ship;
  if (!s) return;
  if (mode.includes('no_supply')) { st.noRelicDrop = true; p0.p27ModeDmg = 1.25; }
  if (mode.includes('bare_hull')) { s.maxHp = Math.max(20, Math.round(s.maxHp * 0.55)); s.hp = Math.min(s.hp, s.maxHp); p0.p27ModeDmg = 1.3; }
  if (mode === 'endless') { st.endless = true; p0.p27ModeXp = 1.12; }
  if (mode === 'daily_tide') { p0.p27ModeXp = 1.2; st.forceAnomaly = true; }
  if (mode === 'boss_rush') { st.eliteSpawnT = 8; st.bossRush = true; }
  if (mode === 'expedition') { p0.p27ModePick = 1.18; }
  if (mode === 'coop' || mode === 'coop_kraken') { s.p27CoopWard = 1; }
  if (mode === 'solo') { st.solo = true; }
}

function spawnPackFish(g, kind, x, y, stage = 1, hpMul = 1, affix = null) {
  const fs = g && g.fishSchool;
  if (!fs || !fs._makeKind) return null;
  try {
    const f = fs._makeKind(x, y, kind, stage, hpMul, affix);
    if (f && Array.isArray(fs.fishes) && !fs.fishes.includes(f)) fs.fishes.push(f);
    return f || null;
  } catch (e) { noteP27Err(g, e); return null; }
}

// ── 伤害/击杀 ──
function p27Damage(g, p, f, dmg, src, opts = {}) {
  if (!f || f.dead) return false;
  const st = stOf(g);
  let d = dmg;
  if (p && p.ship && !f.boss) {
    // 易伤/增伤
    if (f.p27MarkT > 0) d *= 1.12;
    if (f.p27BurnT > 0 && relic(p, 'emberHeart')) d *= 1.25;
    if (f.p27BurnT > 0 && contract(g, 'emberPact')) d *= 1.12;
    if (p.p27ShardBoost) d *= 1.25;
    if (p.p27ModeDmg) d *= p.p27ModeDmg;
    if (st.region === 'mirror' && (src === 'p27Mirror' || src.startsWith('p27') === false)) {
      // 镜光炮/折光矛在镜潮海更亮：+10% 作为海图增益
      if (src === 'mirrorcannon' || src === 'refractlance' || src === 'evoMirrorcannon' || src === 'evoRefractlance') d *= 1.1;
    }
  }
  // 镜甲/护盾
  if (!opts.ignoreShield) {
    if (f.p27Ward > 0) { f.p27Ward--; f.p27WardFlash = 0.4; p25Ring(g, f.x, f.y, 38, '#cfe8ff', 0.3); p27Sfx(g, 'p27_mirror'); return false; }
    if ((f.p27Shield | 0) > 0) {
      f.p27Shield--; p25Ring(g, f.x, f.y, 42, '#bfe8ff', 0.32); p27Sfx(g, 'p27_mirror');
      if (f.p27Shield === 0) { f.p27ExposedT = 2.5; }
      d *= 0.25;
    }
  }
  if (f.p27Hidden) d *= 0.35;
  const wasBurning = f.p27BurnT > 0;
  const killed = p25Damage(g, p, f, Math.max(1, Math.round(d)), src, opts);
  if (killed) p27OnKill(g, p, f, src, wasBurning, opts);
  else if (!opts.noOnHit) p27OnHit(g, p, f, src, d);
  return killed;
}
function p27ApplyBurn(g, p, f, dps, dur = 3.2) {
  if (!f || f.dead) return;
  const st = stOf(g);
  let mult = 1;
  if (p) { mult += wl(p, 'heatCore') * 0.2; if (contract(g, 'emberPact')) mult *= 1.3; }
  f.p27BurnT = Math.max(f.p27BurnT || 0, dur);
  f.p27BurnDps = Math.max(f.p27BurnDps || 0, dps * mult);
  f.p27BurnOwner = p && p.id;
}
function p27Mark(g, p, f, dur = 3.2) { if (f && !f.dead) f.p27MarkT = Math.max(f.p27MarkT || 0, dur); }
function p27OnHit(g, p, f, src, dmg) {
  const st = stOf(g);
  // P27.1-02 新武器命中表现：按弹种出碎镜片 / 火星，不刷屏
  try { p27Sfx(g, 'p27_hit'); } catch (e) {  }
  try {
    const ss = String(src || '');
    st.pops = st.pops || [];
    if (st.pops.length < 90) st.pops.push({ x: f.x + (Math.random() - 0.5) * 14, y: f.y + (Math.random() - 0.5) * 14, born: st.t || 0, kind: /molten|ember|oil|steam|fire|burn/i.test(ss) ? 'spark' : 'shard', hot: /molten|ember|oil|steam|fire|burn/i.test(ss), src: ss });
  } catch (e) {  }
  if (src === 'steamcloud' || src === 'evoSteamcloud') revealFish(g, f, 3.2);
  if (f.kind === 'echoFish' && !f.p27EchoSched) {
    f.p27EchoSched = 1;
    st.zones.push({ type: 'echoWarn', x: f.x, y: f.y, r: 62, t: 1.35, max: 1.35, harmless: false, dmg: 6, color: '#c8c0ff' });
  }
  if (f.affix === 'p27Reflect' && !(f.p27ReflectCd > 0)) {
    f.p27ReflectCd = 2.4;
    const s = shipOf(g, p);
    if (s) { const a = Math.atan2(s.y - f.y, s.x - f.x); ebolt(g, f.x, f.y, a, 150, 5, '#bfe8ff', 5); }
  }
  if (f.kind === 'twinEcho' && !f.p27Enraged && f.p27Twin && !f.p27Twin.dead && Math.random() < 0.15) { /* touch only */ }
  // 镜印：镜像系武器命中后留下镜印（碎镜额外伤害）
  if (['mirrorcannon', 'mirrorblade', 'refractlance', 'twincase', 'evoMirrorcannon', 'evoMirrorblade', 'evoRefractlance', 'evoTwincase', 'p27Mirror'].includes(src)) p27Mark(g, p, f, 3.2);
}
function p27OnKill(g, p, f, src, wasBurning, opts = {}) {
  const st = stOf(g);
  if (!st || f._p27Killed) return; f._p27Killed = 1;
  st.kills++; if (st.firstKillT == null) st.firstKillT = st.t;
  // P27.1-02 死亡表现：死亡碎镜 / 余烬爆散（只做短促 0.42s 动画，不震屏）
  try { p27Sfx(g, 'p27_kill'); } catch (e) {  }
  try {
    const ss = String(src || ''); const hotK = /molten|ember|oil|steam|fire|burn|forge/i.test(ss) || f.p27BurnT > 0;
    st.pops = st.pops || [];
    if (st.pops.length < 90) st.pops.push({ x: f.x, y: f.y, born: st.t || 0, kind: 'burst', hot: hotK, big: !!f.boss, src: ss, seed: Math.random() * 6.28 });
  } catch (e) {  }
  st.seenFish[f.kind] = 1;
  const s = p && p.ship;
  const srcStr = String(src || '');
  const burning = wasBurning || f.p27BurnT > 0 || /fire|molten|ember|burn|oil|forge/i.test(srcStr);
  if (burning || f.p27BurnT > 0) st.burnKills++;
  if (f.p27Elite) {
    st.eliteKills++; st.eliteSeen = st.eliteSeen || {}; st.eliteSeen[f.p27Elite] = 1;
    p25Ring(g, f.x, f.y, 96, '#ffd98e', 0.7, { width: 3 });
    p27Sfx(g, 'p27_evo');
    banner(g, `精英击破 · ${P27_ELITE_DEFS[f.p27Elite].name}`, '#ffe0a0');
  }
  // P27.2-01 生存手段：每 12 次击杀回 8% 最大船体，击破精英回 14%（头顶出现绿环提示，不弹窗）
  try {
    if (s && s.hp > 0 && s.hp < s.maxHp) {
      let hk = 0;
      if (f.p27Elite) hk = 0.14;
      else if (st.kills % 12 === 0) hk = 0.08;
      if (hk > 0) {
        const amt = Math.max(1, Math.round(s.maxHp * hk));
        s.hp = Math.min(s.maxHp, s.hp + amt);
        st.floats.push({ x: s.x, y: s.y, t: 0.35, max: 0.35, color: '#8fe6b0' });
        p27Sfx(g, 'p27_lamp');
      }
    }
  } catch (e) {  }
  // 点燃击杀回血
  if (burning && p) {
    let heal = 0;
    if (wl(p, 'ashBell') > 0) heal += 0.008 * wl(p, 'ashBell');
    if (contract(g, 'ashOath')) heal += 0.012;
    if (heal > 0 && s && s.hp > 0) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * heal);
  }
  // 点燃击杀爆炸
  if (burning) {
    let rad = 36; if (relic(p, 'emberHeart')) rad *= 1.3;
    let dmg = 14; if (contract(g, 'emberPact')) dmg *= 1.3;
    p25Ring(g, f.x, f.y, rad, '#ffb060', 0.35);
    fishInRadius(g, f.x, f.y, rad, (o) => { if (o !== f) p27Damage(g, p, o, dmg, 'p27BurnKill', { noOnHit: true }); });
    igniteOilsAt(g, p, f.x, f.y, rad * 0.9, 'burnKill');
    p27Sfx(g, 'p27_boom');
  }
  // 敌人死亡效果
  if (f.kind === 'oilSac') addOil(g, p, f.x, f.y, 58, 5.5, 'oilSac');
  else if (f.kind === 'fuseEel') {
    p25Ring(g, f.x, f.y, 72, '#ffd060', 0.4); p27Sfx(g, 'p27_boom');
    fishInRadius(g, f.x, f.y, 72, (o) => { if (o !== f) p27Damage(g, p, o, 20, 'fuseEel'); });
    igniteOilsAt(g, p, f.x, f.y, 110, 'fuse');
  } else if (f.kind === 'lavaShell' || f.kind === 'slagRoller') {
    addOil(g, p, f.x, f.y, 42, 2.2, 'slag'); // 会作为火源，实际是熔渣火池
    // 标记成已点燃的熔渣
    const z = st.zones[st.zones.length - 1]; if (z) { z.type = 'fire'; z.harmless = true; z.dmg = 9; z.color = '#ff9050'; z.t = 2.2; }
  }
  if (f.affix === 'p27Split' && !f.p27IsClone && !opts.noSplit) {
    const fs = g.fishSchool;
    for (let i = 0; i < 2; i++) {
      try {
        const c = spawnPackFish(g, f.kind, f.x + rnd(26), f.y + rnd(26), 1, 0.32);
        if (c) { c.p27IsClone = 1; c.p27SplitDone = 1; c.p27Summon = 1; }
      } catch (e) {  }
    }
    p25Ring(g, f.x, f.y, 40, '#c8b8ff', 0.35);
  }
  if (f.affix === 'p27Delay' || f.p27Elite === 'mirrorPriest') {
    st.zones.push({ type: 'delayBoom', x: f.x, y: f.y, r: 54, t: 1.2, max: 1.2, harmless: false, dmg: 9, color: '#ffd8a0' });
  }
  if (f.affix === 'p27Ignite' || f.kind === 'fuseEel' || f.p27Elite === 'forgeWarden') igniteOilsAt(g, p, f.x, f.y, 130, 'affix');
  if (f.kind === 'twinEcho' && f.p27Twin && !f.p27Twin.dead) { f.p27Twin.p27Enraged = 1; f.p27Twin.speedK = (f.p27Twin.speedK || 1) * 1.35; p25Ring(g, f.p27Twin.x, f.p27Twin.y, 40, '#b8d8ff', 0.4); }
  // 遗物/契约击杀回声
  if (p && s) {
    const echoChance = (relic(p, 'echoPearl') ? 0.28 : 0) + (contract(g, 'echoDebt') ? 0.35 : 0);
    if (echoChance > 0 && Math.random() < echoChance) {
      const ex = clamp(2 * s.x - f.x, 20, mapSize(g).w - 20), ey = clamp(2 * s.y - f.y, 20, mapSize(g).h - 20);
      p25Ring(g, ex, ey, 48, '#cfe0ff', 0.45);
      fishInRadius(g, ex, ey, 48, (o) => p27Damage(g, p, o, relic(p, 'echoPearl') ? 22 : 18, 'p27Echo', { noOnHit: true }));
    }
    if (p.p27Lamp && p.p27Lamp.t > 0 && (src === 'emberlamp' || src === 'evoEmberlamp')) {
      let add = 1.5 + (relic(p, 'twinTideFlag') ? 0 : 0) + (contract(g, 'ashOath') ? 1 : 0);
      p.p27Lamp.t = Math.min(18, p.p27Lamp.t + add);
    }
  }
}

// ── 区域油/火/蒸气/潮带 ──
function addOil(g, p, x, y, r, t = 6, src = 'oilbag') {
  const st = stOf(g);
  if (st.zones.length > 46) st.zones.shift();
  let rr = r;
  if (p) { rr *= 1 + wl(p, 'oilTouch') * 0.15; if (relic(p, 'oilGourd')) rr *= 1.15; if (contract(g, 'emberPact')) rr *= 1.15; }
  if (relic(p, 'oilGourd')) t += 2;
  st.zones.push({ type: 'oil', x, y, r: rr, t, max: t, tickT: 0, dmg: 4, harmless: true, color: '#c8a050', src, pid: p && p.id });
}
function addFire(g, p, x, y, r, t = 2.6, dmg = 7, harmless = false, src = 'fire') {
  const st = stOf(g);
  if (st.zones.length > 46) st.zones.shift();
  let rr = r, dd = dmg, tt = t;
  if (p) { if (wl(p, 'oilTouch') > 0) rr *= 1 + wl(p, 'oilTouch') * 0.05; if (relic(p, 'oilGourd')) rr *= 1.12; if (contract(g, 'emberPact')) dd *= 1.3; }
  st.zones.push({ type: 'fire', x, y, r: rr, t: tt, max: tt, tickT: 0, dmg: dd, harmless, color: '#ff9a50', src, pid: p && p.id });
  igniteOilsAt(g, p, x, y, rr + 8, src);
}
function igniteOilsAt(g, p, x, y, radius, src = 'fire') {
  const st = stOf(g);
  for (const z of st.zones) {
    if (z.type !== 'oil' || z.ignited) continue;
    if (dist2(x, y, z.x, z.y) <= (radius + z.r) * (radius + z.r)) igniteOil(g, p, z, src);
  }
  // 场景浮油
  if (st.env && st.env.oils) {
    for (const o of st.env.oils) {
      if (o.ignited) continue;
      if (dist2(x, y, o.x, o.y) <= (radius + o.r) * (radius + o.r)) igniteEnvOil(g, p, o, src);
    }
  }
}
function igniteOil(g, p, z, src) {
  if (!z || z.ignited) return; z.ignited = 1; z.dead = 1;
  const st = stOf(g);
  let r = z.r * 0.8, dmg = 44;
  if (p) { dmg *= 1 + wl(p, 'oilTouch') * 0.2; if (relic(p, 'oilGourd')) r *= 1.35; if (contract(g, 'emberPact')) { dmg *= 1.3; r *= 1.12; } }
  p25Ring(g, z.x, z.y, r, '#ffb060', 0.55, { width: 3 }); p27Sfx(g, 'p27_boom');
  fishInRadius(g, z.x, z.y, r, (f) => { p27Damage(g, p, f, dmg, 'p27OilBoom', { noOnHit: true }); p27ApplyBurn(g, p, f, 7, 2.5); });
  addFire(g, p, z.x, z.y, r * 0.78, 2.6, 7, true, 'oilBoom');
  // 连爆链
  for (const o of st.zones) if (o !== z && o.type === 'oil' && !o.ignited && dist2(z.x, z.y, o.x, o.y) <= (r + o.r) * (r + o.r)) o.chain = (o.chain || 0) + 1;
}
function igniteEnvOil(g, p, o, src) {
  if (!o || o.ignited) return; o.ignited = 1; o.igniteT = 0.35;
}
function revealFish(g, f, dur = 3) {
  if (!f) return;
  f.p27Hidden = 0; f.p27RevealT = Math.max(f.p27RevealT || 0, dur);
}

// ── 敌方弹幕 ──
function ebolt(g, x, y, ang, speed, dmg, color = '#ffb070', size = 6) {
  const st = stOf(g);
  if (st.enemyBolts.length > 140) st.enemyBolts.shift();
  st.enemyBolts.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, dmg, t: 4.5, color, size, reflected: 0 });
}
function hurtShip(g, p, dmg, src = 'enemy') {
  const s = p && p.ship; if (!s || s.hp <= 0) return;
  if ((s.invincible || 0) > 0) return;
  let d0 = dmg, inv = 0.45;
  try { const s0 = stOf(g); if (s0 && (s0.region === 'mirror' || s0.region === 'ember')) { d0 = dmg * 0.85; inv = 0.65; } } catch (e) {  }
  const d = Math.max(1, Math.round(d0 * (CONFIG.ship.dmgTaken || 1)));
  s.hp = Math.max(0, s.hp - d);
  s.invincible = Math.max(s.invincible || 0, inv);
  s.hitFlash = 0.5;
  p27Sfx(g, 'p27_hurt');
  p25Ring(g, s.x, s.y, 36, '#ff8060', 0.25);
  const st = stOf(g); st.hurtT = 0.25;
  try { g.events && g.events.push({ type: 'playerHit', x: s.x, y: s.y, damage: d, src }); } catch (e) {  }
}

// ── 玩家武器 tick ──
function dmgMul(g, p, weapon) {
  let m = 1;
  if (!p) return m;
  if (p.p27ShardBoost) m *= 1.25;
  if (p.p27ModeDmg) m *= p.p27ModeDmg;
  if (P27_WEAPONS.includes(weapon)) m *= 1.15;
  const ev = evolved(p, weapon);
  if (ev === 'evolveMirrorcannon' && weapon === 'mirrorcannon') m *= 1.15;
  if (relic(p, 'refractedLens') && (weapon === 'mirrorcannon' || weapon === 'refractlance')) m *= 1.22;
  return m;
}
function fireMirrorCannon(g, p, lv, opts = {}) {
  const s = p.ship; const D = P27_DATA.weapons.mirrorcannon; const cfg = CONFIG.weapons.mirrorcannon;
  const st = stOf(g);
  const target = nearestFish(g, s.x, s.y, cfg.range[Math.min(4, lv - 1)] + 40);
  if (!target) return false;
  const ev = evolved(p, 'mirrorcannon') === 'evolveMirrorcannon';
  let mult = 1 + wl(p, 'mirrorRes') * 0.2 + (contract(g, 'mirrorPact') ? 0.4 : 0);
  if (ev) mult *= 1.15;
  if (relic(p, 'refractedLens')) mult *= 1.22;
  const dmg = cfg.damage[Math.min(4, lv - 1)] * mult * (p.p27ModeDmg || 1);
  const ox = s.x, oy = s.y;
  const ang = Math.atan2(target.y - s.y, target.x - s.x);
  // 首发直线弹
  pbolt(g, p, s.x + Math.cos(ang) * 20, s.y + Math.sin(ang) * 20, ang, 520, dmg, 'mirrorcannon', '#cfe8ff', 1);
  p27Sfx(g, 'p27_mirror');
  // 延迟镜像复现，位置按施放时的 0.6s 后船位作镜面对称
  const delay = opts.delay != null ? opts.delay : 0.6;
  const count = ev ? 2 : 1;
  const repDmg = dmg * (0.7 + wl(p, 'mirrorRes') * 0.08) * (relic(p, 'twinTideFlag') ? 1.45 : 1) * (contract(g, 'mirrorPact') ? 1.4 : 1);
  for (let k = 0; k < count; k++) {
    st.delayed.push({ t: delay + k * 0.12, fn: () => {
      const s2 = p.ship; if (!s2 || s2.hp <= 0) return;
      // 对称位置 = 当前船位 + (当前船位 - 开火位置)（走位会改变复现位置）
      const mx = s2.x + (s2.x - ox) + (k ? (k % 2 ? 26 : -26) : 0), my = s2.y + (s2.y - oy) + (k ? (k % 2 ? -18 : 18) : 0);
      const tg = nearestFish(g, mx, my, 430) || target;
      const aa = Math.atan2(tg.y - my, tg.x - mx);
      pbolt(g, p, mx, my, aa, 560, repDmg, ev ? 'evoMirrorcannon' : 'p27Mirror', '#dceeff', 1, { mirror: true });
      p25Ring(g, mx, my, 34, '#dceeff', 0.32);
      if (ev && tg && !tg.dead) { p27Damage(g, p, tg, repDmg * 0.25, 'p27Mirror', { noOnHit: true }); p27Sfx(g, 'p27_mirror'); }
    } });
  }
  return true;
}
function fireMirrorBlade(g, p, lv) {
  const s = p.ship; const cfg = CONFIG.weapons.mirrorblade; const st = stOf(g);
  const target = nearestFish(g, s.x, s.y, cfg.range[Math.min(4, lv - 1)] + 40);
  if (!target) return false;
  const ev = evolved(p, 'mirrorblade') === 'evolveMirrorblade';
  const n = 1 + (wl(p, 'twinEcho') >= 2 ? 1 : 0) + (ev ? 1 : 0);
  const baseAng = Math.atan2(target.y - s.y, target.x - s.x);
  const dmg = cfg.damage[Math.min(4, lv - 1)] * (p.p27ModeDmg || 1) * (1 + wl(p, 'twinEcho') * 0.1);
  for (let k = 0; k < n; k++) {
    const a = baseAng + (k - (n - 1) / 2) * 0.38 + (k % 2 ? 0.14 : -0.14);
    st.blades.push({ x: s.x, y: s.y, ox: s.x, oy: s.y, ang: a, dist: 0, range: cfg.range[Math.min(4, lv - 1)], phase: 0, speed: 500, dmg, backSpeed: 560, hitOut: new Set(), hitIn: new Set(), life: 2.4, pid: p.id, p, evo: ev, color: '#cfe4ff' });
  }
  p27Sfx(g, 'p27_blade');
  return true;
}
function fireRefractLance(g, p, lv) {
  const s = p.ship; const cfg = CONFIG.weapons.refractlance; const st = stOf(g); const { w, h } = mapSize(g);
  const target = nearestFish(g, s.x, s.y, cfg.range[Math.min(4, lv - 1)] + 20);
  if (!target) return false;
  const ev = evolved(p, 'refractlance') === 'evolveRefractlance';
  let bounces = 3 + (wl(p, 'refractFocus') >= 2 ? 1 : 0) + (relic(p, 'refractedLens') ? 1 : 0) + (ev ? 2 : 0);
  const beams = ev ? 2 : 1;
  const baseAng = Math.atan2(target.y - s.y, target.x - s.x);
  const dmg = cfg.damage[Math.min(4, lv - 1)] * (1 + wl(p, 'refractFocus') * 0.15) * (relic(p, 'refractedLens') ? 1.22 : 1) * (p.p27ModeDmg || 1);
  for (let b = 0; b < beams; b++) {
    let x = s.x, y = s.y, ang = baseAng + (b ? 0.2 : -0.05), len = 0;
    const pts = [[x, y]]; const hits = new Set(); let fold = 0; let foldMul = 1;
    for (let seg = 0; seg < 40; seg++) {
      const dx = Math.cos(ang), dy = Math.sin(ang);
      let tmax = 1e9, nx = 0, ny = 0;
      if (dx > 1e-4) { const t = (w - 14 - x) / dx; if (t < tmax) { tmax = t; nx = -1; ny = 0; } }
      if (dx < -1e-4) { const t = (14 - x) / dx; if (t < tmax) { tmax = t; nx = 1; ny = 0; } }
      if (dy > 1e-4) { const t = (h - 14 - y) / dy; if (t < tmax) { tmax = t; nx = 0; ny = -1; } }
      if (dy < -1e-4) { const t = (14 - y) / dy; if (t < tmax) { tmax = t; nx = 0; ny = 1; } }
      const ex = x + dx * tmax, ey = y + dy * tmax;
      pts.push([ex, ey]);
      // 沿线段命中
      const segLen = hyp(ex - x, ey - y);
      const steps = Math.max(2, Math.ceil(segLen / 22));
      for (let i = 1; i <= steps; i++) {
        const px = x + (ex - x) * i / steps, py = y + (ey - y) * i / steps;
        fishInRadius(g, px, py, 24, (f) => {
          if (hits.has(f)) return; hits.add(f);
          p27Damage(g, p, f, dmg * foldMul, ev ? 'evoRefractlance' : 'refractlance');
          addMarkFx(g, f.x, f.y, '#cfe8ff');
        });
      }
      x = ex; y = ey; len += segLen;
      if (bounces-- <= 0) break;
      fold++; foldMul *= 1.25;
      if (nx) ang = Math.PI - ang; else ang = -ang;
      // 模拟不完美：加一点偏移避免完全重合
      ang += b * 0.03 + seg * 0.004;
    }
    st.beams.push({ pts, t: 0.4, max: 0.4, color: ev ? '#e8f6ff' : '#bfe4ff', width: ev ? 4.5 : 3.2 });
  }
  p27Sfx(g, 'p27_lance');
  return true;
}
function fireTwinCase(g, p, lv) {
  const s = p.ship; const cfg = CONFIG.weapons.twincase; const st = stOf(g);
  const target = nearestFish(g, s.x, s.y, cfg.range[Math.min(4, lv - 1)] + 40);
  if (!target) return false;
  const ev = evolved(p, 'twincase') === 'evolveTwincase';
  const baseDmg = cfg.damage[Math.min(4, lv - 1)] * (1 + wl(p, 'twinEcho') * 0.1) * (p.p27ModeDmg || 1);
  const ang = Math.atan2(target.y - s.y, target.x - s.x);
  const nx = -Math.sin(ang), ny = Math.cos(ang);
  const count = ev ? 4 : 2;
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const off = (28 + (i > 1 ? 22 : 0)) * side;
    const bx = s.x + nx * off, by = s.y + ny * off;
    pbolt(g, p, bx, by, ang + side * 0.08 + (i > 1 ? side * 0.2 : 0), 500, baseDmg, ev ? 'evoTwincase' : 'twincase', '#e0d8ff', 1);
    p25Ring(g, bx, by, 16, '#e0d8ff', 0.18);
  }
  if (ev) {
    // 两匣之间连成切割镜线
    const ax = s.x + nx * -34, ay = s.y + ny * -34, bx = s.x + nx * 34, by = s.y + ny * 34;
    st.beams.push({ pts: [[ax, ay], [bx, by]], t: 0.3, max: 0.3, color: '#f0e8ff', width: 3 });
    for (let i = 0; i <= 4; i++) { const px = ax + (bx - ax) * i / 4, py = ay + (by - ay) * i / 4; fishInRadius(g, px, py, 30, (f) => p27Damage(g, p, f, baseDmg * 0.6, 'evoTwincase')); }
  }
  p27Sfx(g, 'p27_lance');
  return true;
}
function fireMolten(g, p, lv) {
  const s = p.ship; const cfg = CONFIG.weapons.moltencannon; const st = stOf(g);
  const target = nearestFish(g, s.x, s.y, cfg.range[Math.min(4, lv - 1)] + 80);
  if (!target) return false;
  const ev = evolved(p, 'moltencannon') === 'evolveMoltencannon';
  const baseAng = Math.atan2(target.y - s.y, target.x - s.x) - Math.PI / 2; // 船头朝向 = angle; 简化用目标方向
  const ang = Math.atan2(target.y - s.y, target.x - s.x);
  const len = (ev ? 300 : 210) + lv * 8;
  const n = ev ? 3 : 1;
  const dmg = cfg.damage[Math.min(4, lv - 1)] * (p.p27ModeDmg || 1);
  for (let k = 0; k < n; k++) {
    const a = ang + (k - (n - 1) / 2) * 0.34;
    for (let i = 1; i <= 6; i++) {
      const px = s.x + Math.cos(a) * len * i / 6, py = s.y + Math.sin(a) * len * i / 6;
      st.zones.push({ type: 'molten', x: px, y: py, r: ev ? 30 : 26, t: 2.6, max: 2.6, tickT: i * 0.02, dmg: 7, harmless: true, color: '#ff9a50', src: 'moltencannon', pid: p.id });
      fishInRadius(g, px, py, ev ? 30 : 26, (f) => { p27ApplyBurn(g, p, f, 6, 3); if (i === 3) p27Damage(g, p, f, dmg, ev ? 'evoMoltencannon' : 'moltencannon'); });
    }
  }
  p25Ring(g, s.x + Math.cos(ang) * 60, s.y + Math.sin(ang) * 60, 40, '#ff9a50', 0.35);
  p27Sfx(g, 'p27_fire');
  igniteOilsAt(g, p, s.x + Math.cos(ang) * len * 0.5, s.y + Math.sin(ang) * len * 0.5, len * 0.55, 'molten');
  return true;
}
function fireOilBag(g, p, lv) {
  const cfg = CONFIG.weapons.oilbag; const s = p.ship; const st = stOf(g);
  const target = nearestFish(g, s.x, s.y, cfg.range[Math.min(4, lv - 1)] + 120);
  if (!target) return false;
  const ev = evolved(p, 'oilbag') === 'evolveOilbag';
  const n = ev ? 2 : 1;
  const dmg = cfg.damage[Math.min(4, lv - 1)] * (p.p27ModeDmg || 1);
  for (let k = 0; k < n; k++) {
    const tx = clamp(target.x + (k ? 56 : -20) + rnd(20), 40, mapSize(g).w - 40), ty = clamp(target.y + (k ? -30 : 14) + rnd(20), 40, mapSize(g).h - 40);
    st.delayed.push({ t: 0.42 + k * 0.14, fn: () => {
      addOil(g, p, tx, ty, 58, 6.2, 'oilbag');
      p25Ring(g, tx, ty, 58, '#c8a050', 0.35);
      p27Sfx(g, 'p27_oil');
      // 油囊直接砸中
      fishInRadius(g, tx, ty, 54, (f) => p27Damage(g, p, f, dmg, ev ? 'evoOilbag' : 'oilbag'));
      igniteOilsAt(g, p, tx, ty, 10, 'oilBagHit'); // 若落点已有火则引爆
    } });
  }
  return true;
}
function fireSteamCloud(g, p, lv) {
  const s = p.ship; const cfg = CONFIG.weapons.steamcloud; const st = stOf(g);
  const ev = evolved(p, 'steamcloud') === 'evolveSteamcloud';
  const r = (ev ? 120 : 86) + lv * 4;
  const slow = 0.4 + wl(p, 'heatCore') * 0.1;
  const dur = 2.8 + (relic(p, 'steamJar') ? 1.5 : 0);
  st.zones.push({ type: 'steam', x: s.x, y: s.y, r, t: dur, max: dur, tickT: 0.25, dmg: 0, harmless: true, slow, follow: ev, color: '#cfe4de', src: ev ? 'evoSteamcloud' : 'steamcloud', pid: p.id });
  fishInRadius(g, s.x, s.y, r, (f) => { revealFish(g, f, 2.5); p27Damage(g, p, f, cfg.damage[Math.min(4, lv - 1)] * 0.6, ev ? 'evoSteamcloud' : 'steamcloud', { noOnHit: true }); });
  if (relic(p, 'steamJar') && s.hp > 0) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.015);
  p25Ring(g, s.x, s.y, r, '#cfe4de', 0.5);
  p27Sfx(g, 'p27_steam');
  return true;
}
function fireEmberLamp(g, p, lv) {
  const cfg = CONFIG.weapons.emberlamp; const s = p.ship; const st = stOf(g);
  const ev = evolved(p, 'emberlamp') === 'evolveEmberlamp';
  if (!p.p27Lamp || p.p27Lamp.t <= 0) {
    const dur = (ev ? 16 : 8) + wl(p, 'ashBell') * 1 + (contract(g, 'ashOath') ? 2 : 0) + (relic(p, 'twinTideFlag') ? 0 : 0);
    p.p27Lamp = { t: dur, max: dur };
  }
  const target = nearestFish(g, s.x, s.y, cfg.range[Math.min(4, lv - 1)] + 80);
  if (!target) return false;
  const dmg = cfg.damage[Math.min(4, lv - 1)] * (p.p27ModeDmg || 1);
  const n = ev ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const tx = target.x + (k ? 30 : -14), ty = target.y + (k ? -22 : 16);
    st.zones.push({ type: 'emberHit', x: tx, y: ty, r: ev ? 42 : 28, t: 0.28, max: 0.28, tickT: 0, dmg, harmless: true, color: '#ffd080', src: ev ? 'evoEmberlamp' : 'emberlamp', pid: p.id, p });
  }
  p27Sfx(g, 'p27_lamp');
  return true;
}
function pbolt(g, p, x, y, ang, speed, dmg, src, color = '#cfe8ff', pierce = 1, opts = {}) {
  const st = stOf(g);
  if (st.bolts.length > 120) st.bolts.shift();
  st.bolts.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, dmg, src, color, pierce, hit: new Set(), t: 1.8, pid: p && p.id, p, size: opts.size || 5, mirror: !!opts.mirror, mark: !!opts.mark });
}
function addMarkFx(g, x, y, color) {
  const st = stOf(g); if (st.floats.length > 40) st.floats.shift();
  st.floats.push({ x, y, t: 0.28, max: 0.28, color });
}

// ── 敌人行为与状态 ──
function tickFishStatus(g, p, f, dt) {
  const st = stOf(g); const s = p && p.ship;
  if (f.p27MarkT > 0) f.p27MarkT -= dt;
  if (f.p27ExposedT > 0) f.p27ExposedT -= dt;
  if (f.p27ReflectCd > 0) f.p27ReflectCd -= dt;
  if (f.p27RevealT > 0) { f.p27RevealT -= dt; if (f.p27RevealT <= 0 && f.kind === 'steamWisp') f.p27Hidden = 1; }
  if (f.p27CastCd > 0) f.p27CastCd -= dt;
  if (f.p27CastT > 0) { f.p27CastT -= dt; if (f.p27CastT <= 0) resolveEnemyCast(g, p, f); }
  if (f.p27DashCd > 0) f.p27DashCd -= dt;
  // 灼烧
  if (f.p27BurnT > 0) {
    f.p27BurnT -= dt;
    f.p27BurnTick = (f.p27BurnTick || 0) + dt;
    if (f.p27BurnTick >= 0.5) {
      const owner = (g.players || []).find((q) => q && q.id === f.p27BurnOwner) || p;
      const dd = (f.p27BurnDps || 6) * 0.5 * (relic(owner, 'emberHeart') ? 1.25 : 1);
      p27Damage(g, owner, f, dd, 'p27Burn', { ignoreShield: true, noOnHit: true });
    }
  }
  if (!f || f.dead) return;
  // 词缀专属
  if (f.affix === 'p27Berserk' && !f.p27Berserk && f.hp < (f.maxHp || f.hp) * 0.5) {
    f.p27Berserk = 1; f.speedK = (f.speedK || 1) * 1.5; p25Ring(g, f.x, f.y, 46, '#ff7060', 0.4);
    if (s) { const a = Math.atan2(s.y - f.y, s.x - f.x); for (let i = -1; i <= 1; i++) ebolt(g, f.x, f.y, a + i * 0.26, 170, 6, '#ff8060', 6); }
  }
  // 精英/敌人主动行为
  const kind = f.kind;
  const elite = f.p27Elite;
  if (elite === 'mirrorPriest') {
    f.p27CastCd = (f.p27CastCd == null ? 1.8 : f.p27CastCd) - dt;
    if (f.p27CastCd <= 0 && f.p27CastT <= 0 && s) { f.p27CastCd = 5.2; f.p27CastT = 0.9; f.p27CastType = 'priest'; f.p27CastAngle = Math.atan2(s.y - f.y, s.x - f.x); }
  } else if (elite === 'mirrorHunter') {
    f.p27CastCd = (f.p27CastCd == null ? 1.4 : f.p27CastCd) - dt;
    if (f.p27CastCd <= 0 && f.p27CastT <= 0 && s) { f.p27CastCd = 3.6; f.p27CastT = 0.55; f.p27CastType = 'hunter'; f.p27CastAngle = Math.atan2(s.y - f.y, s.x - f.x); }
  } else if (elite === 'forgeWarden') {
    f.p27CastCd = (f.p27CastCd == null ? 2.2 : f.p27CastCd) - dt;
    if (f.p27CastCd <= 0 && f.p27CastT <= 0 && s) { f.p27CastCd = 4.8; f.p27CastT = 1.2; f.p27CastType = 'warden'; f.p27CastX = s.x; f.p27CastY = s.y; f.p27CastAngle = 0; }
  } else if (elite === 'emberRay') {
    f.p27CastCd = (f.p27CastCd == null ? 1.2 : f.p27CastCd) - dt;
    if (f.p27CastCd <= 0 && f.p27CastT <= 0 && s) { f.p27CastCd = 3.0; f.p27CastT = 0.5; f.p27CastType = 'emberRay'; f.p27CastAngle = Math.atan2(s.y - f.y, s.x - f.x); }
  } else if (kind === 'prismRay') {
    if (f.p27CastCd <= 0 && f.p27CastT <= 0 && s && dist2(f.x, f.y, s.x, s.y) < 420 * 420) { f.p27CastCd = 4.2 + Math.random() * 1.2; f.p27CastT = 0.75; f.p27CastType = 'prism'; f.p27CastAngle = Math.atan2(s.y - f.y, s.x - f.x); }
  } else if (kind === 'zoneAnchor') {
    if (f.p27CastCd <= 0 && s && dist2(f.x, f.y, s.x, s.y) < 430 * 430) {
      f.p27CastCd = 4.6 + Math.random();
      const tx = clamp(2 * f.x - s.x, 30, mapSize(g).w - 30), ty = clamp(2 * f.y - s.y, 30, mapSize(g).h - 30);
      st.zones.push({ type: 'danger', x: tx, y: ty, r: 58, t: 3.4, max: 3.4, tickT: 0, dmg: 6, harmless: false, slow: 0.35, color: '#a8b8f0', src: 'zoneAnchor' });
      p25Ring(g, tx, ty, 58, '#a8b8f0', 0.4);
    }
  } else if (kind === 'mirrorDart') {
    if (f.p27CastCd <= 0 && f.p27CastT <= 0 && s && dist2(f.x, f.y, s.x, s.y) < 380 * 380) { f.p27CastCd = 3.5; f.p27CastT = 0.65; f.p27CastType = 'dart'; f.p27CastAngle = Math.atan2(s.y - f.y, s.x - f.x); }
  } else if (kind === 'steamWisp') {
    f.p27HideCd = (f.p27HideCd == null ? 3 : f.p27HideCd) - dt;
    if (f.p27HideCd <= 0) { f.p27HideCd = 4.2; f.p27Hidden = f.p27Hidden ? 0 : 1; }
    if (f.p27Hidden && st.region !== 'ember' && Math.random() < dt * 0.1) revealFish(g, f, 2);
  } else if (kind === 'ventGuard') {
    if (f.p27CastCd <= 0 && f.p27CastT <= 0 && s && dist2(f.x, f.y, s.x, s.y) < 400 * 400) {
      f.p27CastCd = 5.2;
      st.zones.push({ type: 'ventWarn', x: s.x, y: s.y, r: 58, t: 1.3, max: 1.3, harmless: false, dmg: 9, color: '#ffb060' });
    }
  } else if (kind === 'slagRoller') {
    if (f.p27CastCd <= 0 && f.p27CastT <= 0 && s && dist2(f.x, f.y, s.x, s.y) < 360 * 360) { f.p27CastCd = 4.0; f.p27CastT = 0.6; f.p27CastType = 'roller'; f.p27CastAngle = Math.atan2(s.y - f.y, s.x - f.x); }
  } else if (kind === 'echoFish') {
    // 回声鱼：受击触发，其它时间贴近
  } else if (kind === 'oilSac') {
    // 受到火焰伤害立即引燃周围油池
    if (f.p27BurnT > 0 && !f.p27OilBoom) { f.p27OilBoom = 1; igniteOilsAt(g, p, f.x, f.y, 90, 'oilSacBurn'); }
  } else if (kind === 'lavaShell') {
    f.p27AuraT = (f.p27AuraT || 0) - dt;
    if (f.p27AuraT <= 0 && s && dist2(f.x, f.y, s.x, s.y) < 70 * 70) { f.p27AuraT = 1.2; hurtShip(g, p, 5, 'lavaAura'); addFire(g, p, f.x, f.y, 28, 1.2, 5, false, 'lavaShell'); }
  }
  // 精英不脱战：离船超过 500 像素时向船靠拢
  if (f.p27Elite && s && !f.p27DashT) {
    const dx = s.x - f.x, dy = s.y - f.y, dd = hyp(dx, dy);
    if (dd > 480) { const pull = Math.min(dd - 420, 130) * dt * 2.2; f.x += dx / dd * pull; f.y += dy / dd * pull; }
  }
  // 冲刺/位移行为（在基础移动后叠加）
  if (f.p27DashT > 0) {
    f.p27DashT -= dt;
    f.x = clamp(f.x + Math.cos(f.p27DashA) * 440 * dt, 14, mapSize(g).w - 14);
    f.y = clamp(f.y + Math.sin(f.p27DashA) * 440 * dt, 14, mapSize(g).h - 14);
    if (f.p27DashA != null && Math.random() < dt * 7) addFire(g, p, f.x, f.y, 20, 0.9, 4, false, 'dashTrail');
  }
}
function resolveEnemyCast(g, p, f) {
  const st = stOf(g); const s = p && p.ship;
  const t = f.p27CastType; const a = f.p27CastAngle || 0;
  if (t === 'prism') {
    // 直射 + 镜像反射各一发
    ebolt(g, f.x, f.y, a, 190, 6, '#b0e8ff', 6);
    if (s) {
      const mx = s.x + (s.x - f.x) * 0.7, my = s.y + (s.y - f.y) * 0.7;
      ebolt(g, mx, my, a + Math.PI, 175, 5, '#cfe8ff', 5);
      p25Ring(g, mx, my, 24, '#b0e8ff', 0.25);
    }
    p27Sfx(g, 'p27_lance');
  } else if (t === 'dart' || t === 'hunter' || t === 'emberRay') {
    f.p27DashT = t === 'hunter' ? 0.52 : (t === 'emberRay' ? 0.7 : 0.42);
    f.p27DashA = a;
    const mk = t === 'hunter' ? 'mirror_dash' : (t === 'emberRay' ? 'fire' : 'mirror');
    p25Ring(g, f.x, f.y, 34, t === 'emberRay' ? '#ff9050' : '#bfe0ff', 0.28);
    p27Sfx(g, t === 'emberRay' ? 'p27_fire' : 'p27_blade');
  } else if (t === 'roller') {
    f.p27DashT = 0.62; f.p27DashA = a;
    p25Ring(g, f.x, f.y, 34, '#ff8848', 0.3);
  } else if (t === 'priest') {
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 5; i++) { const aa = a + (i - 2) * 0.28 + (ring ? 0.14 : 0); ebolt(g, f.x, f.y, aa, 175 + ring * 25, 7, '#d8e0ff', 7); }
    p25Ring(g, f.x, f.y, 52, '#d8e0ff', 0.4); p27Sfx(g, 'p27_elite');
  } else if (t === 'warden') {
    st.zones.push({ type: 'ventWarn', x: f.p27CastX || f.x, y: f.p27CastY || f.y, r: 74, t: 0.55, max: 0.55, harmless: false, dmg: 10, color: '#ff9858' });
    igniteOilsAt(g, p, f.x, f.y, 150, 'warden'); p27Sfx(g, 'p27_fire');
  }
}

// ── 环境 tick ──
function tickEnv(g, dt) {
  const st = stOf(g); const env = st.env; if (!env || !env.region) return;
  const p0 = g.players && g.players[0]; const s = p0 && p0.ship;
  env.t += dt;
  if (env.region === 'mirror') {
    for (const b of env.bands) {
      b.x = b.cx + Math.sin(env.t * b.spd + b.ph) * b.amp;
      b.y = b.cy + Math.cos(env.t * b.spd * 0.7 + b.ph) * 26;
    }
    if (!s) return;
    for (const b of env.bands) {
      const nx = Math.cos(b.ang), ny = Math.sin(b.ang);
      const sd = (s.x - b.x) * nx + (s.y - b.y) * ny;
      const inBand = Math.abs(sd) < b.half;
      const key = b === env.bands[0] ? 'in0' : 'in1';
      const was = p0.p27BandState && p0.p27BandState[key];
      if (inBand && !was) {
        st.bandCharge.set(p0.id, (st.bandCharge.get(p0.id) || 0) + 1 + (wl(p0, 'mirrorRes') >= 2 ? 1 : 0));
        st.bandCharge.set(p0.id + ':band', b);
        p25Ring(g, s.x, s.y, 44, '#dceeff', 0.45); p27Sfx(g, 'p27_mirror');
        banner(g, '镜面潮带 · 下一轮齐射将在对称位置复现', '#cfe8ff');
      }
      p0.p27BandState = p0.p27BandState || {}; p0.p27BandState[key] = inBand;
    }
    // 折光礁：靠近受伤；子弹/爆炸命中会反射
    for (const rf of env.reefs) {
      if (s && dist2(s.x, s.y, rf.x, rf.y) < (rf.r + 18) * (rf.r + 18)) {
        rf.hitT = (rf.hitT || 0) - dt;
        if (rf.hitT <= 0) { rf.hitT = 1.0; hurtShip(g, p0, 4, 'foldReef'); }
      }
    }
  } else if (env.region === 'ember') {
    if (s) {
      // 蒸汽柱：移动雾团
      for (const sm of env.steams) { sm.x = sm.cx + Math.sin(env.t * sm.spd + sm.ph) * sm.ampX; sm.y = sm.cy + Math.cos(env.t * sm.spd * 0.8 + sm.ph) * sm.ampY; }
    }
    // 喷口预热→喷发
    const boss = g.boss && g.boss.active ? g.boss : null;
    const heatAll = !!(boss && boss.type === 'ember' && boss.tide);
    for (const v of env.vents) {
      v.timer -= dt * (heatAll ? 1.35 : 1);
      if (v.state === 'idle' && v.timer <= 0) { v.state = 'warn'; v.t = 1.6; v.timer = 9.5 + Math.random() * 2.2; p25Ring(g, v.x, v.y, v.r, '#ffb060', 0.5); p27Sfx(g, 'p27_fire'); }
      else if (v.state === 'warn') {
        v.t -= dt; if (v.t <= 0) {
          v.state = 'erupt'; v.t = 0.75;
          p25Ring(g, v.x, v.y, v.r * 1.15, '#ff7a40', 0.5, { width: 3 }); p27Sfx(g, 'p27_boom');
          fishInRadius(g, v.x, v.y, v.r, (f) => { p27Damage(g, p0, f, 18, 'vent'); p27ApplyBurn(g, p0, f, 8, 3); });
          if (s && dist2(s.x, s.y, v.x, v.y) < (v.r + 16) * (v.r + 16)) hurtShip(g, p0, 7, 'vent');
          igniteOilsAt(g, p0, v.x, v.y, v.r + 30, 'vent');
        }
      } else if (v.state === 'erupt') { v.t -= dt; if (v.t <= 0) v.state = 'idle'; }
    }
    // 场景浮油
    for (const o of env.oils) {
      if (o.ignited) {
        o.igniteT -= dt;
        if (o.igniteT <= 0 && !o.boomed) {
          o.boomed = 1; p25Ring(g, o.x, o.y, o.r, '#ffb060', 0.5, { width: 3 }); p27Sfx(g, 'p27_boom');
          fishInRadius(g, o.x, o.y, o.r, (f) => { p27Damage(g, p0, f, 30, 'envOil'); p27ApplyBurn(g, p0, f, 8, 3); });
          if (s && dist2(s.x, s.y, o.x, o.y) < (o.r + 12) * (o.r + 12)) hurtShip(g, p0, 6, 'envOil');
          addFire(g, p0, o.x, o.y, o.r * 0.9, 3.2, 8, false, 'envOil');
        }
      } else if (s && dist2(s.x, s.y, o.x, o.y) < o.r * o.r) {
        s.p27OilSlow = 1;
      }
    }
    // 蒸汽柱：减速玩家；隐藏其中敌人；给敌人减伤/视野遮挡
    if (s) {
      let inSteam = false;
      for (const sm of env.steams) {
        if (dist2(s.x, s.y, sm.x, sm.y) < sm.r * sm.r) { inSteam = true; break; }
      }
      if (inSteam) { s.p27InSteam = 1; s.slowT = Math.max(s.slowT || 0, 0.1); } else s.p27InSteam = 0;
    }
  }
}

// ── 每帧玩家更新 ──
function tickPlayer(g, p, dt) {
  const s = p && p.ship; if (!s || s.hp <= 0) return;
  const st = stOf(g); const region = st.region;
  // 阻力/状态清理
  if (!s.p27InSteam) { /* slow cleared by base */ }
  // 冲刺检测：结束后触发船规 + 镜像遗物
  const dashing = (p.actions && (p.actions.dashT > 0 || p.actions.dashing)) || (s.dashT > 0) || (s.dashing > 0);
  const prevDash = st.dashPrev.get(p.id) || false;
  if (dashing) {
    if (!st.dashTrail.has(p.id)) st.dashTrail.set(p.id, []);
    const tr = st.dashTrail.get(p.id); tr.push({ x: s.x, y: s.y });
    if (tr.length > 24) tr.shift();
  }
  if (prevDash && !dashing) {
    // 冲刺结束
    if (s.shipId === 'ship_mirror' || relic(p, 'mirrorShard')) {
      const dur = 2.5 + (relic(p, 'twinTideFlag') ? 0.8 : 0) + (contract(g, 'mirrorPact') ? 1 : 0) + (s.shipId === 'ship_mirror' ? (s.ruleCfg && s.ruleCfg.mirrorTime || 2.5) - 2.5 : 0);
      st.mirrors.push({ x: s.x, y: s.y, t: dur, max: dur, used: false, pid: p.id, p });
      p.p27MirrorShot = true;
      p25Ring(g, s.x, s.y, 40, '#cfe8ff', 0.45); p27Sfx(g, 'p27_mirror');
    }
    if (s.shipId === 'ship_ember') {
      const tr = st.dashTrail.get(p.id) || [];
      for (const pt of tr) addOil(g, p, pt.x, pt.y, 22, 2.5, 'slag');
      for (const z of st.zones.slice(-tr.length)) if (z.type === 'oil' && z.src === 'slag') { z.type = 'fire'; z.harmless = true; z.dmg = 8; z.color = '#ff8a48'; z.t = 2.5; }
      for (const f of aliveFish(g)) if (dist2(f.x, f.y, s.x, s.y) < 80 * 80) p27ApplyBurn(g, p, f, 7, 3);
      p25Ring(g, s.x, s.y, 54, '#ff9850', 0.4); p27Sfx(g, 'p27_fire');
    }
    st.dashTrail.set(p.id, []);
  }
  st.dashPrev.set(p.id, dashing);
  // 基础舷炮齐射检测：镜面潮带 / 照影号镜像复现
  try {
    const cd = p.cannon && p.cannon.cd;
    const prev = st.cannonCd.get(p.id);
    if ((p.weapons.broadside | 0) > 0 && typeof cd === 'number' && prev != null && cd - prev > 0.35 && cd > 0.4) {
      const lvB = Math.max(1, p.weapons.broadside | 0);
      const bcfg = CONFIG.weapons.broadside;
      const bdmg = ((bcfg && bcfg.damage && bcfg.damage[Math.min(bcfg.damage.length - 1, lvB - 1)]) || 14);
      const charge = st.bandCharge.get(p.id) || 0;
      if (charge > 0) {
        st.bandCharge.set(p.id, charge - 1);
        const band = st.bandCharge.get(p.id + ':band');
        const tg = nearestFish(g, s.x, s.y, 430);
        if (tg) {
          let src;
          if (band) { const nx = Math.cos(band.ang), ny = Math.sin(band.ang); const sd = (s.x - band.x) * nx + (s.y - band.y) * ny; src = [s.x - 2 * sd * nx, s.y - 2 * sd * ny]; }
          else src = [s.x, s.y];
          const aa = Math.atan2(tg.y - src[1], tg.x - src[0]);
          pbolt(g, p, src[0], src[1], aa, 560, bdmg * 0.6, 'p27Mirror', '#cfe8ff', 2, { mirror: true });
          p25Ring(g, src[0], src[1], 34, '#dceeff', 0.35);
        }
      }
      if (st.mirrors.some((m) => m.pid === p.id && !m.used)) {
        for (const m of st.mirrors) {
          if (m.pid !== p.id || m.used) continue;
          m.used = true;
          const tg = nearestFish(g, m.x, m.y, 430) || nearestFish(g, s.x, s.y, 430);
          if (tg) {
            const aa = Math.atan2(tg.y - m.y, tg.x - m.x);
            const mul = (s.shipId === 'ship_mirror' ? (s.ruleCfg && s.ruleCfg.mirrorMul || 0.5) : 0.6) * (relic(p, 'twinTideFlag') ? 1.45 : 1) * (contract(g, 'mirrorPact') ? 1.4 : 1);
            pbolt(g, p, m.x, m.y, aa, 560, bdmg * mul, 'p27Mirror', '#dceeff', 2, { mirror: true });
            p25Ring(g, m.x, m.y, 46, '#e8f4ff', 0.4); p27Sfx(g, 'p27_mirror');
          }
        }
      }
    }
    st.cannonCd.set(p.id, cd);
  } catch (e) {  }

  // 8 把 P27 武器 tick
  const cd = p.p27Cd || (p.p27Cd = {});
  for (const id of P27_WEAPONS) {
    const lv = wl(p, id); if (lv <= 0) continue;
    cd[id] = (cd[id] || 0) - dt;
    if (cd[id] > 0) continue;
    const cfg = CONFIG.weapons[id];
    const itv = cfg.interval[Math.min(4, lv - 1)];
    let fired = false;
    if (id === 'mirrorcannon') fired = fireMirrorCannon(g, p, lv);
    else if (id === 'mirrorblade') fired = fireMirrorBlade(g, p, lv);
    else if (id === 'refractlance') fired = fireRefractLance(g, p, lv);
    else if (id === 'twincase') fired = fireTwinCase(g, p, lv);
    else if (id === 'moltencannon') fired = fireMolten(g, p, lv);
    else if (id === 'oilbag') fired = fireOilBag(g, p, lv);
    else if (id === 'steamcloud') fired = fireSteamCloud(g, p, lv);
    else if (id === 'emberlamp') fired = fireEmberLamp(g, p, lv);
    cd[id] = fired ? itv : 0.12;
  }
  // 烬星灯持续时间
  if (p.p27Lamp && p.p27Lamp.t > 0) p.p27Lamp.t -= dt;

  // 4 条既有武器支线进化：各自独立机制
  if (evolved(p, 'lightning') === 'branchLightning') {
    cd.branchLightning = (cd.branchLightning || 0) - dt;
    if (cd.branchLightning <= 0) {
      const tg = nearestFish(g, s.x, s.y, 320);
      if (tg) {
        cd.branchLightning = 2.7;
        st.zones.push({ type: 'thunder', x: tg.x, y: tg.y, r: 58, t: 2.0, max: 2.0, tickT: 0, dmg: 16, harmless: true, color: '#b8e0ff', src: 'branchLightning', pid: p.id });
        p25Ring(g, tg.x, tg.y, 58, '#b8e0ff', 0.4); p27Sfx(g, 'p27_lance');
      } else cd.branchLightning = 0.2;
    }
  }
  if (evolved(p, 'frost') === 'branchFrost') {
    cd.branchFrost = (cd.branchFrost || 0) - dt;
    if (cd.branchFrost <= 0) {
      cd.branchFrost = 4.3;
      st.zones.push({ type: 'iceRing', x: s.x, y: s.y, r: 92, t: 2.2, max: 2.2, tickT: 0, dmg: 8, harmless: true, slow: 0.6, color: '#c0ecff', src: 'branchFrost', pid: p.id });
      p25Ring(g, s.x, s.y, 92, '#c0ecff', 0.5); p27Sfx(g, 'p27_lance');
    }
  }
  if (evolved(p, 'whaleoil') === 'branchWhaleoil') {
    cd.branchWhaleoil = (cd.branchWhaleoil || 0) - dt;
    if (cd.branchWhaleoil <= 0) {
      const tg = nearestFish(g, s.x, s.y, 360);
      if (tg) {
        cd.branchWhaleoil = 3.0;
        addOil(g, p, tg.x, tg.y, 54, 4.8, 'branchWhaleoil');
        addFire(g, p, tg.x, tg.y, 40, 1.8, 10, true, 'branchWhaleoil');
      } else cd.branchWhaleoil = 0.2;
    }
  }
  if (evolved(p, 'frostlance') === 'branchFrostlance') {
    cd.branchFrostlance = (cd.branchFrostlance || 0) - dt;
    if (cd.branchFrostlance <= 0) {
      const tg = nearestFish(g, s.x, s.y, 430);
      if (tg) {
        cd.branchFrostlance = 2.4;
        const ang = Math.atan2(tg.y - s.y, tg.x - s.x);
        const nn = P27NearestEdgeLen(g, s.x, s.y, ang, 14);
        const ex = s.x + Math.cos(ang) * nn, ey = s.y + Math.sin(ang) * nn;
        const pts = [[s.x, s.y], [ex, ey]];
        for (let i = 0; i <= 8; i++) { const px = s.x + (ex - s.x) * i / 8, py = s.y + (ey - s.y) * i / 8; fishInRadius(g, px, py, 22, (f) => p27Damage(g, p, f, 20, 'branchFrostlance')); }
        st.beams.push({ pts, t: 0.42, max: 0.42, color: '#e0f0ff', width: 4 });
        p25Ring(g, ex, ey, 38, '#d0e8ff', 0.4);
        // 折返段：原地折回
        const ang2 = Math.atan2(s.y - ey, s.x - ex);
        for (let i = 0; i <= 8; i++) { const px = ex + (s.x - ex) * i / 8, py = ey + (s.y - ey) * i / 8; fishInRadius(g, px, py, 22, (f) => p27Damage(g, p, f, 14, 'branchFrostlance')); if (i % 2 === 0) addOil(g, p, px, py, 20, 2.0, 'iceTrail'); }
        for (const z of st.zones.slice(-8)) if (z.src === 'iceTrail' && z.type === 'oil') { z.type = 'iceRing'; z.slow = 0.4; z.dmg = 4; z.t = 2.0; }
        p27Sfx(g, 'p27_lance');
      } else cd.branchFrostlance = 0.2;
    }
  }

  // 遗物：风箱
  if (relic(p, 'forgeBellows')) {
    st.forgeT += dt;
    if (st.forgeT >= 9) {
      st.forgeT = 0;
      const tg = nearestFish(g, s.x, s.y, 380) || nearestFish(g, s.x, s.y, 500);
      if (tg) {
        p25Ring(g, tg.x, tg.y, 56, '#ff9a50', 0.5, { width: 3 }); p27Sfx(g, 'p27_boom');
        fishInRadius(g, tg.x, tg.y, 56, (f) => { p27Damage(g, p, f, 30, 'forgeBellows'); p27ApplyBurn(g, p, f, 8, 3); });
        igniteOilsAt(g, p, tg.x, tg.y, 80, 'forge');
      }
    }
  }
  // 契约：回声债定时弹
  if (contract(g, 'echoDebt')) {
    st.echoCd += dt;
    if (st.echoCd >= 18) {
      st.echoCd = 0;
      st.zones.push({ type: 'echoWarn', x: s.x + 60, y: s.y, r: 54, t: 1.2, max: 1.2, harmless: false, dmg: 10, color: '#c8c0ff' });
    }
  }
}
function P27NearestEdgeLen(g, x, y, ang, pad = 14) {
  const { w, h } = mapSize(g); const dx = Math.cos(ang), dy = Math.sin(ang); let t = 1e9;
  if (dx > 1e-4) t = Math.min(t, (w - pad - x) / dx); if (dx < -1e-4) t = Math.min(t, (pad - x) / dx);
  if (dy > 1e-4) t = Math.min(t, (h - pad - y) / dy); if (dy < -1e-4) t = Math.min(t, (pad - y) / dy);
  return Math.max(10, t);
}

// ── 投射物/区域/延迟事件推进 ──
function tickProjectiles(g, p, dt) {
  const st = stOf(g); const s = p && p.ship; if (!s) return;
  const env = st.env;
  // 玩家子弹
  for (let i = st.bolts.length - 1; i >= 0; i--) {
    const b = st.bolts[i]; b.t -= dt; if (b.t <= 0) { st.bolts.splice(i, 1); continue; }
    const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
    let dead = false;
    fishInRadius(g, nx, ny, 22, (f) => {
      if (dead || b.hit.has(f)) return;
      b.hit.add(f); const killed = p27Damage(g, b.p || p, f, b.dmg, b.src);
      if (b.mark) p27Mark(g, b.p || p, f, 3.4);
      if (killed) addMarkFx(g, nx, ny, b.color);
      b.pierce--; if (b.pierce < 0) dead = true;
    });
    // 折光礁反射玩家子弹一次
    if (!dead && env && env.region === 'mirror') {
      for (const rf of env.reefs) {
        if (b.hit.has(rf)) continue;
        if (dist2(nx, ny, rf.x, rf.y) < (rf.r + 8) * (rf.r + 8)) {
          b.hit.add(rf);
          const aa = Math.atan2(ny - rf.y, nx - rf.x);
          const sp = hyp(b.vx, b.vy) || 500; b.vx = Math.cos(aa) * sp; b.vy = Math.sin(aa) * sp;
          p25Ring(g, nx, ny, 30, '#cfe8ff', 0.25); p27Sfx(g, 'p27_mirror');
          break;
        }
      }
    }
    b.x = nx; b.y = ny;
    if (dead) st.bolts.splice(i, 1);
  }
  // 回旋刃
  for (let i = st.blades.length - 1; i >= 0; i--) {
    const b = st.blades[i]; b.life -= dt; if (b.life <= 0) { st.blades.splice(i, 1); continue; }
    if (b.phase === 0) {
      const nx = b.x + Math.cos(b.ang) * b.speed * dt, ny = b.y + Math.sin(b.ang) * b.speed * dt;
      b.x = nx; b.y = ny; b.dist += b.speed * dt;
      fishInRadius(g, nx, ny, 26, (f) => { if (!b.hitOut.has(f)) { b.hitOut.add(f); p27Damage(g, b.p || p, f, b.dmg, b.evo ? 'evoMirrorblade' : 'mirrorblade'); p27Mark(g, b.p || p, f, 3); } });
      if (b.dist >= b.range) b.phase = 1;
    } else {
      const curS = b.p && b.p.ship ? b.p.ship : s;
      const dx = curS.x - b.x, dy = curS.y - b.y, d = hyp(dx, dy) || 1;
      b.x += dx / d * b.backSpeed * dt; b.y += dy / d * b.backSpeed * dt;
      fishInRadius(g, b.x, b.y, 26, (f) => {
        if (!b.hitIn.has(f)) {
          b.hitIn.add(f); p27Damage(g, b.p || p, f, b.dmg * 0.8, b.evo ? 'evoMirrorblade' : 'mirrorblade');
          if (b.hitOut.has(f)) {
            // 往返命中 → 镜爆
            const rad = 42 * (1 + wl(b.p || p, 'twinEcho') * 0.15) * (b.evo ? 1.6 : 1);
            p25Ring(g, f.x, f.y, rad, '#dceeff', 0.4, { width: 3 }); p27Sfx(g, 'p27_mirror');
            fishInRadius(g, f.x, f.y, rad, (o) => { if (o !== f) p27Damage(g, b.p || p, o, 24 * (b.evo ? 1.4 : 1), b.evo ? 'evoMirrorblade' : 'mirrorblade'); });
            if (b.evo) st.zones.push({ type: 'mirrorCrack', x: f.x, y: f.y, r: rad * 0.8, t: 1.8, max: 1.8, tickT: 0, dmg: 6, harmless: true, color: '#dceeff', src: 'evoMirrorblade', pid: p.id });
          }
        }
      });
      if (d < 28 || b.life <= 0) st.blades.splice(i, 1);
    }
  }
  // 敌方弹幕
  for (let i = st.enemyBolts.length - 1; i >= 0; i--) {
    const b = st.enemyBolts[i]; b.t -= dt; if (b.t <= 0) { st.enemyBolts.splice(i, 1); continue; }
    let sp = hyp(b.vx, b.vy) || 1;
    // 镜面潮带反射一次敌弹
    if (!b.reflected && env && env.region === 'mirror') {
      for (const band of env.bands) {
        const nx = Math.cos(band.ang), ny = Math.sin(band.ang);
        const sd = (b.x - band.x) * nx + (b.y - band.y) * ny;
        if (Math.abs(sd) < band.half) {
          const vn = b.vx * nx + b.vy * ny; b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; b.reflected = 1;
          b.color = '#dceeff'; p25Ring(g, b.x, b.y, 24, '#dceeff', 0.25); p27Sfx(g, 'p27_mirror'); break;
        }
      }
    }
    // 蒸气减速
    for (const z of st.zones) if (z.type === 'steam' && dist2(b.x, b.y, z.x, z.y) < z.r * z.r) { b.vx *= (1 - Math.min(0.8, dt * 2.5)); b.vy *= (1 - Math.min(0.8, dt * 2.5)); break; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (s && s.hp > 0 && dist2(b.x, b.y, s.x, s.y) < (20 + (b.size || 6)) * (20 + (b.size || 6))) {
      hurtShip(g, p, b.dmg, 'enemyBolt'); st.enemyBolts.splice(i, 1);
    }
  }
}
function tickZones(g, p, dt) {
  const st = stOf(g); const s = p && p.ship;
  for (let i = st.zones.length - 1; i >= 0; i--) {
    const z = st.zones[i]; z.t -= dt;
    if (z.follow && s) { z.x = s.x; z.y = s.y; }
    if (z.chain > 0 && z.type === 'oil' && !z.ignited) {
      const nearest = st.zones.find((o) => o !== z && o.type === 'oil' && !o.ignited);
      if (nearest && dist2(z.x, z.y, nearest.x, nearest.y) < 160 * 160) igniteOil(g, p, z, 'chain');
      z.chain = 0;
    }
    if (z.dead) { st.zones.splice(i, 1); continue; }
    if (z.t <= 0) {
      // 到期触发
      if (z.type === 'ventWarn') {
        p25Ring(g, z.x, z.y, z.r, '#ff9a50', 0.45, { width: 3 }); p27Sfx(g, 'p27_boom');
        if (s && dist2(s.x, s.y, z.x, z.y) < (z.r + 12) * (z.r + 12)) hurtShip(g, p, z.dmg || 9, 'ventWarn');
        fishInRadius(g, z.x, z.y, z.r, (f) => { p27Damage(g, p, f, 14, 'vent'); p27ApplyBurn(g, p, f, 6, 2.5); });
        igniteOilsAt(g, p, z.x, z.y, z.r + 20, 'vent');
      } else if (z.type === 'delayBoom' || z.type === 'echoWarn') {
        p25Ring(g, z.x, z.y, z.r, z.color || '#ffd8a0', 0.45, { width: 3 }); p27Sfx(g, 'p27_boom');
        if (s && dist2(s.x, s.y, z.x, z.y) < (z.r + 10) * (z.r + 10)) hurtShip(g, p, z.dmg || 8, z.type);
        if (z.type === 'echoWarn') fishInRadius(g, z.x, z.y, z.r, (f) => p27Damage(g, p, f, 10, 'echo')); else fishInRadius(g, z.x, z.y, 32, (f) => p27Damage(g, p, f, 12, 'p27Delay'));
      } else if (z.type === 'fallWarn') {
        if (z.kind === 'emberRain') { addFire(g, p, z.x, z.y, z.r, 3.2, 9, false, 'emberRain'); }
        else { st.zones.push({ type: 'shard', x: z.x, y: z.y, r: z.r, t: 3.4, max: 3.4, tickT: 0, dmg: 4, harmless: false, color: '#d0e8ff', src: 'mirrorRain' }); }
        p25Ring(g, z.x, z.y, z.r, z.color || '#ffd8a0', 0.45, { width: 3 }); p27Sfx(g, 'p27_boom');
      } else if (z.type === 'emberHit') {
        p25Ring(g, z.x, z.y, z.r, '#ffd080', 0.3);
        fishInRadius(g, z.x, z.y, z.r, (f) => { p27Damage(g, z.p || p, f, z.dmg || 15, z.src || 'emberlamp'); p27ApplyBurn(g, z.p || p, f, 7, 2.6); });
        if (evolved(p, 'emberlamp') === 'evolveEmberlamp') addFire(g, z.p || p, z.x, z.y, z.r * 0.75, 1.4, 6, true, 'emberHit');
      } else if (z.type === 'thunder') {
        p25Ring(g, z.x, z.y, z.r, '#b8e0ff', 0.45, { width: 3 }); p27Sfx(g, 'p27_lance');
        fishInRadius(g, z.x, z.y, z.r, (f) => { p27Damage(g, p, f, z.dmg || 16, 'branchLightning'); p27Damage(g, p, f, 8, 'branchLightning'); });
      }
      st.zones.splice(i, 1); continue;
    }
    // 持续效果
    z.tickT -= dt;
    if (z.tickT <= 0) {
      const tick = z.interval || 0.5; z.tickT = tick;
      if (z.type === 'molten') {
        fishInRadius(g, z.x, z.y, z.r, (f) => { p27ApplyBurn(g, p, f, Math.max(5, z.dmg || 6), 2.4); });
        igniteOilsAt(g, p, z.x, z.y, z.r, 'molten');
      } else if (z.type === 'fire') {
        p25Ring(g, z.x, z.y, z.r * 0.76, z.color || '#ff9a50', 0.3, { width: 1.6 });
        fishInRadius(g, z.x, z.y, z.r, (f) => { p27Damage(g, p, f, z.dmg || 7, 'p27Fire', { noOnHit: true }); if (Math.random() < 0.5) p27ApplyBurn(g, p, f, 5, 2); });
        igniteOilsAt(g, p, z.x, z.y, z.r, 'fire');
        if (!z.harmless && s && dist2(s.x, s.y, z.x, z.y) < (z.r + 10) * (z.r + 10)) hurtShip(g, p, Math.max(2, (z.dmg || 6) * 0.5), 'fireZone');
      } else if (z.type === 'oil') {
        fishInRadius(g, z.x, z.y, z.r, (f) => { f.slowT = Math.max(f.slowT || 0, 0.5); if (f.kind === 'oilSac') igniteOil(g, p, z, 'oilSacInOil'); });
      } else if (z.type === 'steam') {
        fishInRadius(g, z.x, z.y, z.r, (f) => { f.slowT = Math.max(f.slowT || 0, 0.35); revealFish(g, f, 1.0); p27Damage(g, p, f, (z.dmg || 2) * 0.5, z.src || 'steamcloud', { noOnHit: true }); });
        // 雾中敌人受到火伤加成：由 p27Damage emberHeart? 这里直接打标记
      } else if (z.type === 'shard') {
        if (s && dist2(s.x, s.y, z.x, z.y) < (z.r + 12) * (z.r + 12)) { p.p27ShardBoost = 1; hurtShip(g, p, z.dmg || 3, 'shard'); }
        fishInRadius(g, z.x, z.y, z.r, (f) => p27Damage(g, p, f, 6, 'mirrorRain', { noOnHit: true }));
      } else if (z.type === 'fog') {
        if (s && dist2(s.x, s.y, z.x, z.y) < z.r * z.r) s.slowT = Math.max(s.slowT || 0, 0.12);
        fishInRadius(g, z.x, z.y, z.r, (f) => { f.slowT = Math.max(f.slowT || 0, 0.3); f.p27FogExposed = 1; });
      } else if (z.type === 'iceRing') {
        fishInRadius(g, z.x, z.y, z.r, (f) => { f.slowT = Math.max(f.slowT || 0, z.slow || 0.5); p27Damage(g, p, f, z.dmg || 4, z.src || 'branchFrost', { noOnHit: true }); });
      } else if (z.type === 'mirrorCrack') {
        fishInRadius(g, z.x, z.y, z.r, (f) => p27Damage(g, p, f, z.dmg || 6, 'evoMirrorblade', { noOnHit: true }));
      } else if (z.type === 'danger') {
        if (s && dist2(s.x, s.y, z.x, z.y) < z.r * z.r) { s.slowT = Math.max(s.slowT || 0, 0.15); hurtShip(g, p, z.dmg || 3, 'danger'); }
      }
    }
  }
  // 镜面潮带 / 区域泛光：清 shard boost
  if (p) p.p27ShardBoost = 0;
  // 延迟事件
  for (let i = st.delayed.length - 1; i >= 0; i--) {
    const d = st.delayed[i]; d.t -= dt;
    if (d.t <= 0) { st.delayed.splice(i, 1); try { d.fn(); } catch (e) { noteP27Err(g, e); } }
  }
  // 镜子寿命
  for (let i = st.mirrors.length - 1; i >= 0; i--) { st.mirrors[i].t -= dt; if (st.mirrors[i].t <= 0) st.mirrors.splice(i, 1); }
  // 浮动特效
  for (let i = st.floats.length - 1; i >= 0; i--) { st.floats[i].t -= dt; if (st.floats[i].t <= 0) st.floats.splice(i, 1); }
  for (let i = st.beams.length - 1; i >= 0; i--) { st.beams[i].t -= dt; if (st.beams[i].t <= 0) st.beams.splice(i, 1); }
}

// ── 异象 ──
function tickAnomaly(g, p, dt) {
  const st = stOf(g); const s = p && p.ship;
  const ano = g.anomaly && g.anomaly.id;
  const mine = P27_ANOMALIES.includes(ano);
  if (!mine) return;
  st.anomalyT -= dt;
  if (ano === 'lowMoon') { st.lowMoonT = 2; }
  if (st.anomalyT > 0) return;
  const { w, h } = mapSize(g);
  if (ano === 'mirrorRain') {
    st.anomalyT = 2.6;
    for (let i = 0; i < 3; i++) { const x = clamp(s.x + rnd(170), 40, w - 40), y = clamp(s.y + rnd(140), 40, h - 40); st.zones.push({ type: 'fallWarn', kind: 'shard', x, y, r: 54, t: 1.1, max: 1.1, harmless: false, color: '#d0e8ff' }); }
  } else if (ano === 'emberRain') {
    st.anomalyT = 2.8;
    for (let i = 0; i < 3; i++) { const x = clamp(s.x + rnd(190), 40, w - 40), y = clamp(s.y + rnd(150), 40, h - 40); st.zones.push({ type: 'fallWarn', kind: 'emberRain', x, y, r: 58, t: 1.2, max: 1.2, harmless: false, color: '#ff9050' }); }
  } else if (ano === 'oilTide') {
    st.anomalyT = 5.2;
    const x = clamp(s.x + rnd(180), 50, w - 50), y = clamp(s.y + rnd(150), 50, h - 50);
    addOil(g, null, x, y, 62, 6.2, 'anomalyOil');
  } else if (ano === 'steamWall') {
    st.anomalyT = 7.5;
    st.zones.push({ type: 'fog', x: clamp(s.x + 120, 80, w - 80), y: s.y, r: 110, t: 6.5, max: 6.5, tickT: 0.5, dmg: 0, harmless: true, vx: -18, color: '#c8d8d8', src: 'steamWall' });
  }
  if (ano === 'twinMirror' && s) {
    // 敌人成双：每 9 秒复制一条普通敌鱼
    st.anomalyT = 9;
    const f = aliveFish(g).find((q) => !q.p27IsClone);
    if (f && g.fishSchool) { const c = spawnPackFish(g, f.kind, f.x + 36, f.y + rnd(20), 1, 0.6); if (c) { c.p27IsClone = 1; c.p27Summon = 1; } }
  }
}

// ── Boss 附加机制 ──
function tickBoss(g, p, dt) {
  const st = stOf(g); const s = p && p.ship;
  const boss = g.boss;
  if (!boss || !boss.active || !s) return;
  const type = boss.type;
  if (type !== 'mirror' && type !== 'ember') return;
  st.bossSkillT -= dt;
  // 镜像 Boss：真假镜像 + 对称弹幕；二阶段镜面分裂
  if (type === 'mirror') {
    if (boss.state === 'telegraph') {
      // 对称补充弹：每 0.7s 一对
      boss._p27T = (boss._p27T || 0) - dt;
      if (boss._p27T <= 0) {
        boss._p27T = 0.85;
        const a = boss.aim || 0;
        ebolt(g, boss.x, boss.y, a + 0.42, 175, 6, '#cfe8ff', 6);
        ebolt(g, boss.x, boss.y, a - 0.42, 175, 6, '#cfe8ff', 6);
      }
    }
    if (boss.tide) {
      if (st.bossSkillT <= 0) {
        st.bossSkillT = 3.2;
        const a = boss.aim || 0;
        for (const off of [0.55, 1.02, 2.12, 2.6]) ebolt(g, boss.x, boss.y, a + off, 190, 6, '#e0ecff', 6);
        st.zones.push({ type: 'danger', x: clamp(2 * s.x - boss.x, 30, mapSize(g).w - 30), y: clamp(2 * s.y - boss.y, 30, mapSize(g).h - 30), r: 52, t: 2.6, max: 2.6, tickT: 0, dmg: 4, harmless: false, slow: 0.2, color: '#cfe8ff' });
      }
    }
  }
  // 熔心鲸：二阶段全场升温；持续留油迹；下潜破水
  if (type === 'ember') {
    if (boss.tide) {
      if (st.bossSkillT <= 0) {
        st.bossSkillT = 5.0;
        // 在船附近生成油迹与延迟喷发
        addOil(g, p, s.x + rnd(60), s.y + rnd(60), 54, 3.2, 'bossOil');
        st.zones.push({ type: 'ventWarn', x: clamp(s.x + rnd(80), 30, mapSize(g).w - 30), y: clamp(s.y + rnd(80), 30, mapSize(g).h - 30), r: 62, t: 1.4, max: 1.4, harmless: false, dmg: 7, color: '#ff9858' });
      }
    } else {
      boss._p27T = (boss._p27T || 0) - dt;
      if (boss._p27T <= 0) { boss._p27T = 1.0; addOil(g, p, boss.x + rnd(30), boss.y + rnd(30), 46, 3.0, 'bossOil'); }
    }
  }
}

// ── 主后更新 ──
function p27AfterUpdate(g, dt) {
  if (g.paused || (g.result && g.result.active)) return;
  const p25s = g._p25s;
  if (p25s && (p25s.camp || (p25s.discActive && p25s.discActive.blocking))) return;
  try { if (g.fishSchool) FS_GAME.set(g.fishSchool, g); } catch (e) {  }
  let st = STORE.get(g);
  if (!st || !st.env || st.runKey !== ((g.runSerial | 0) + ':' + p27RegionOf(g))) { st = initP27Run(g); }
  st.t += dt;
  const dirT = g.director ? g.director.time : st.t;
  if (dirT + 0.75 < st.lastT) { st = initP27Run(g); }
  st.lastT = dirT;
  if (!g.players || !g.players.length) return;
  const p0 = g.players[0]; const s0 = p0 && p0.ship;
  // 升级次数按“开启一次算一次”计；10 秒内必出第一次选择
  const lvNow = !!(g.levelup && g.levelup.active);
  if (lvNow && !st.lvSeen) { st.lvSeen = true; st.picks = (st.picks || 0) + 1; st.paceT = 14; if (st.firstUpgradeT == null) st.firstUpgradeT = st.t; }
  if (!lvNow) st.lvSeen = false;
  if (st.firstUpgradeT == null && st.t > 8.8 && p0 && p0.level === 1 && !lvNow && !g.paused) {
    try { g._gainXp(p0, Math.max(1, p0.nextXp - p0.xp + 1)); } catch (e) {  }
  }
  // 选卡节奏保底：整局至少 8 次；55 秒后若还没进化，每 14 秒补一次升级，保证进化落在 60–100 秒窗口
  const evoPace = st.t >= 60 && !(st.evoDone && st.evoDone.length) && (st.picks || 0) < 11 && st.t < 130;
  if (!lvNow && p0 && p0.ship && p0.ship.hp > 0 && ((st.t < 165 && (st.picks || 0) < 8) || evoPace)) {
    st.paceT = st.paceT == null ? 14 : st.paceT - dt;
    if (st.paceT <= 0) {
      st.paceT = evoPace ? 14 : 18;
      try { const need = Math.max(1, (p0.nextXp || 10) - (p0.xp || 0) + 1); g._gainXp(p0, Math.min(80, need)); } catch (e) {  }
    }
  }
  // 模式：无尽/每日/挑战等动态规则
  for (const p of g.players) {
    if (!p || !p.ship) continue;
    tickPlayer(g, p, dt);
  }
  tickEnv(g, dt);
  // 鱼状态与行为
  for (const f of ((g.fishSchool && g.fishSchool.fishes) || []).slice()) {
    if (!f || f.dead) continue;
    if (f.p27Elite && g.images && !f._p27EliteImg) { try { f._p27EliteImg = g.images.get('p27Elite_' + f.p27Elite) || null; } catch (e) {  } }
    // 第一帧配对/初始化
    if (!f.p27Init) {
      f.p27Init = 1; st.seenFish[f.kind] = 1;
      if (f.kind === 'mirrorShell') f.p27Shield = 2;
      if (f.kind === 'steamWisp') f.p27Hidden = 1;
      if (f.kind === 'twinEcho' && !f.p27Twin && !f.p27Clone) {
        f.p27PairDone = 1;
        try {
          const c = spawnPackFish(g, 'twinEcho', f.x + 44, f.y - 18, 1, 0.9);
          if (c) { c.p27Clone = 1; c.p27Twin = f; f.p27Twin = c; c.p27Init = 1; if (c.kind === 'mirrorShell') c.p27Shield = 2; }
        } catch (e) {  }
      }
      if (f.affix === 'p27Ward') f.p27Ward = 1;
      if (contract(g, 'mirrorPact') || contract(g, 'ashOath')) f.speedK = (f.speedK || 1) * (contract(g, 'mirrorPact') ? 1.12 : 1) * (contract(g, 'ashOath') ? 1.15 : 1);
      if (contract(g, 'ashOath')) f.speedK = (f.speedK || 1) * 1.0;
      if (st.region === 'mirror' && (f.p27Shield || 0) < 2 && f.kind === 'mirrorShell') f.p27Shield = 2;
    }
    // 蒸汽柱隐藏敌人
    if (st.env && st.env.region === 'ember' && st.env.steams && f.kind === 'steamWisp') {
      for (const sm of st.env.steams) if (dist2(f.x, f.y, sm.x, sm.y) < sm.r * sm.r) { f.p27Hidden = 1; break; }
    }
    tickFishStatus(g, p0, f, dt);
  }
  // Pack 密度保底：每 0.9 秒补到 16–28 条，前 30 秒不空走，3 分钟有足够击杀与 8–10 次选择
  st.spawnT = (st.spawnT == null ? 0.3 : st.spawnT) - dt;
  if (st.region && st.spawnT <= 0 && g.fishSchool && g.fishSchool._makeKind && s0 && s0.hp > 0) {
    st.spawnT = 0.9;
    const alive = aliveFish(g).length;
    const cap = 16 + Math.min(12, Math.floor(st.t / 12));
    if (alive < cap) {
      const pool = st.region === 'ember' ? P27_EMBER_ENEMIES : P27_MIRROR_ENEMIES;
      const n = Math.min(3, cap - alive);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, rr = 260 + Math.random() * 220;
        const fx = clamp(s0.x + Math.cos(a) * rr, 40, mapSize(g).w - 40), fy = clamp(s0.y + Math.sin(a) * rr, 40, mapSize(g).h - 40);
        const nf = spawnPackFish(g, pool[(Math.random() * pool.length) | 0], fx, fy, 1, 1); if (nf) { nf.p27Summon = 1; nf.spawnTell = 0.45; }
      }
    }
  }
  tickProjectiles(g, p0, dt);
  tickZones(g, p0, dt);
  tickAnomaly(g, p0, dt);
  tickBoss(g, p0, dt);
  // 模式专属：无尽加速、首领 rush 提前
  if (st.endless) { st.modeT += dt; if (st.modeT > 20) { st.modeT = 0; for (let i = 0; i < 2; i++) { spawnPackFish(g, ENEMY_ALL[(Math.random() * ENEMY_ALL.length) | 0], s0.x + rnd(400), s0.y + rnd(300), 1, 1); } } }
  if (st.bossRush) { st.eliteSpawnT -= dt; if (st.eliteSpawnT <= 0) { st.eliteSpawnT = 12; spawnElite(g, p0, null); } }
  else if (st.region && st.t > st.eliteSpawnT) {
    st.eliteSpawnT = st.t + 14 + Math.random() * 8;
    if (!aliveFish(g).some((f) => f.p27Elite)) spawnElite(g, p0, null);
  }
  // 低月视野（供渲染读取）
  if (g.anomaly && g.anomaly.id === 'lowMoon') st.lowMoonT = 2;
  // 海王击杀记录/成就
  if (g.boss && g.boss.killed && !st.bossKilled) {
    st.bossKilled = true; st.bossKillT = st.t;
    p25Ring(g, g.boss.x, g.boss.y, 140, '#ffe0a0', 0.9, { width: 4 });
    banner(g, `海王击破 · ${g.boss.bossName || g.boss.name || '海王'}`, '#ffe0a0');
    unlockP27Ach(g, p0, 'win');
    p27Sfx(g, 'p27_evo');
  }
  // 记录第一进化
  if (p0 && p0.p27Evolved && Object.keys(p0.p27Evolved).length && st.firstEvoT == null) st.firstEvoT = st.t;
  // 调试统计
  g._p27Stats = { region: st.region, t: +st.t.toFixed(1), kills: st.kills, firstKillT: st.firstKillT, firstUpgradeT: st.firstUpgradeT, firstEvoT: st.firstEvoT, eliteKills: st.eliteKills, burnKills: st.burnKills, mode: st.mode };
}

// ── 精英生成 ──
function spawnElite(g, p, id) {
  const st = stOf(g); const region = st.region;
  const pool = region === 'ember' ? ['forgeWarden', 'emberRay'] : ['mirrorPriest', 'mirrorHunter'];
  const eid = id || (region ? pool[(Math.random() * pool.length) | 0] : P27_ELITES[(Math.random() * P27_ELITES.length) | 0]);
  const def = P27_ELITE_DEFS[eid]; if (!def || !g.fishSchool) return null;
  const s = p && p.ship; const w = mapSize(g);
  const x = clamp((s ? s.x : w.w / 2) + rnd(260), 80, w.w - 80), y = clamp((s ? s.y : w.h / 2) + rnd(220), 80, w.h - 80);
  try {
    const f = spawnPackFish(g, def.base, x, y, 1, 1);
    if (!f) return null;
    f.p27Elite = eid; f.hp = Math.round(f.hp * def.hpMul); f.maxHp = f.hp; f.radius = (f.radius || 20) * 1.22; f.xp = 10;
    if (def.base === 'prismRay') f.p27Shield = 2;
    if (def.base === 'mirrorDart') f.speedK = (f.speedK || 1) * 1.12;
    if (def.base === 'ventGuard') f.p27EliteWard = 2;
    p25Ring(g, x, y, 64, def.color || '#ffd8a0', 0.6, { width: 3 });
    p27Sfx(g, 'p27_elite');
    banner(g, `精英来袭 · ${def.name}（${def.role}）`, def.color || '#ffd8a0');
    return f;
  } catch (e) { noteP27Err(g, e); return null; }
}

// ── 选卡注入与拾取 ──
function activeCount(p) {
  const passive = new Set(CONFIG.buildFocus.passives || []);
  return WEAPON_ORDER.filter((id) => !passive.has(id) && wl(p, id) > 0).length;
}
function passiveCount(p) { return (CONFIG.buildFocus.passives || []).filter((id) => wl(p, id) > 0).length; }
function evoReady(p, wid) { return wl(p, wid) >= 2 && P27_PASSIVES.some((q) => wl(p, q) > 0); }
function p27EvoEligible(p, e) {
  if (!p || evolved(p, e.weapon)) return false;
  return wl(p, e.weapon) >= 3 && wl(p, e.passive) >= 1;
}
function injectP27Choices(g, p) {
  const lv = g.levelup; if (!lv || !lv.active || !Array.isArray(lv.choices) || lv.choices.length < 2) return;
  const st = stOf(g); st.choices = (st.choices || 0) + 1;
  if (lv.choices.some((c) => c && c.p27)) return;
  const region = st.region;
  const SL = CONFIG.buildFocus.slots || { weapons: 4, passives: 3 };
  const cands = [];
  // 1) 可进化优先（60–100 秒窗口才开放进化，避免开局 20 秒就进完）
  for (const e of P27_EVO_DEFS) {
    if (st.t < 60) break;
    if (!p27EvoEligible(p, e)) continue;
    if (lv.choices.some((c) => c && c.id === e.cardId)) continue;
    cands.push({ kind: e.cardId, id: e.cardId, evolve: true, p27: true, title: `进化 · ${e.name}`, desc: e.desc, level: e.branch ? '支线进化' : '进化', icon: e.icon, lore: e.lore, weight: 100 });
  }
  // 2) 已有 P27 武器升级 / 被动
  for (const id of P27_WEAPONS) {
    const cur = wl(p, id); const d = P27_DATA.weapons[id];
    if (cur > 0 && cur < 5 && !lv.choices.some((c) => c && (c.id === id || c.kind === id))) cands.push({ kind: id, id, p27: true, title: d.name, desc: `Lv${cur} → Lv${cur + 1} · ${d.short}`, level: `Lv${cur} → Lv${cur + 1}`, icon: d.icon, weight: evoReady(p, id) ? 40 : 32 });
  }
  // 3) 新武器（按当前海域主题优先）
  const theme = region === 'ember' ? P27_WEAPONS.slice(4) : (region === 'mirror' ? P27_WEAPONS.slice(0, 4) : P27_WEAPONS);
  const owned = P27_WEAPONS.filter((id) => wl(p, id) > 0);
  const order = [...theme, ...P27_WEAPONS.filter((id) => !theme.includes(id))];
  // P27.3-03：本海域的第三/第四把新武器（折光矛/双镜匣 或 蒸云铃/烬星灯）在已有首把 P27 武器后优先作为候选，第三流派可在单局内成型
  const branchIds = region === 'ember' ? ['steamcloud', 'emberlamp'] : ['refractlance', 'twincase'];
  const hasBranch = owned.some((id) => branchIds.includes(id));
  for (const id of order) {
    if (wl(p, id) > 0) continue;
    if (activeCount(p) >= (SL.weapons || 4)) break;
    if (lv.choices.some((c) => c && (c.id === id || c.kind === id))) continue;
    const d = P27_DATA.weapons[id];
    const isBranch = branchIds.includes(id);
    cands.push({ kind: id, id, p27: true, title: `获得 ${d.name}`, desc: d.short + ' · ' + d.cost, level: '新武器 · ' + (P27_WEAPONS.indexOf(id) < 4 ? '镜潮' : '熔潮'), icon: d.icon, weight: (isBranch && owned.length > 0 && !hasBranch) ? 34 : 20 });
  }
  // 4) 被动：P27.3-03 任意已拥有且 Lv2 的 P27 武器都可补对应协同被动，折光矛/双镜匣/蒸云铃/烬星灯流派可达（不再只锁首张被动）
  if (passiveCount(p) < (SL.passives || 3)) {
    for (const id of P27_PASSIVES) {
      const cur = wl(p, id); if (cur >= 3) continue;
      if (cur > 0) continue;
      if (!owned.length) continue;
      const evoDef = P27_EVO_DEFS.find((e) => !e.branch && e.passive === id);
      if (!evoDef || wl(p, evoDef.weapon) < 2) continue;
      if (lv.choices.some((c) => c && (c.id === id || c.kind === id))) continue;
      const d = P27_DATA.passives[id];
      cands.push({ kind: id, id, p27: true, title: `获得 ${d.name}`, desc: d.desc, level: '协同被动', icon: id, weight: 60 });
    }
  }
  if (!cands.length) return;
  cands.sort((a, b) => (b.weight || 1) - (a.weight || 1));
  const topEvo = !!cands[0].evolve;
  // 前 4 次必出 P27 卡；可进化时必出进化；其余 70% 概率（保证 P27 内容真实可达且不淹没旧卡）
  if (!topEvo && st.choices > 4 && Math.random() > 0.7) return;
  const card = { ...cands[0], p27: true };
  let idx = lv.choices.findIndex((c) => c && (c.filler || String(c.id || '').indexOf('repair') === 0));
  if (idx < 0) idx = Math.max(0, lv.choices.length - 2);
  // 不与 P25 注入槽冲突
  if (lv.choices[idx] && lv.choices[idx].p25) idx = Math.max(0, idx - 1);
  card.replaced = lv.choices[idx] ? lv.choices[idx].id : null;
  lv.choices[idx] = card;
  try { g._markChoices(p, lv.choices); } catch (e) {  }
}
function applyP27Pick(g, p, ch) {
  const id = String(ch.id || '');
  const st = stOf(g);
  if (P27_WEAPONS.includes(id)) {
    const cur = wl(p, id);
    p.weapons[id] = Math.min(5, cur + 1);
    p.p27Cd = p.p27Cd || {}; p.p27Cd[id] = 0;
    if (cur === 0) { banner(g, `获得新武器 · ${P27_DATA.weapons[id].name} Lv1`, '#d8e8ff'); p27Sfx(g, 'p27_mirror'); }
    else { banner(g, `${P27_DATA.weapons[id].name} → Lv${p.weapons[id]}`, '#cfe0f0'); }
    return true;
  }
  if (P27_PASSIVES.includes(id)) {
    const cur = wl(p, id); p.weapons[id] = Math.min(3, cur + 1);
    banner(g, `${cur ? '被动升级' : '获得被动'} · ${P27_DATA.passives[id].name} Lv${p.weapons[id]}`, '#cfe0f0');
    p27Sfx(g, 'p27_mirror');
    return true;
  }
  if (P27_EVOS.includes(id)) {
    const e = EVO_BY_CARD_P27[id]; if (!e) return false;
    p.p27Evolved = p.p27Evolved || {};
    if (p.p27Evolved[e.weapon]) return false;
    p.p27Evolved[e.weapon] = id;
    if (st.evoDone && !st.evoDone.includes(id)) st.evoDone.push(id);
    if (st.firstEvoT == null) st.firstEvoT = st.t;
    if (e.branch) {
      try { if (g._evolve) g._evolve(p, e.weapon, 'branch'); } catch (err) { /* 备用：P27 规则照常运行 */ }
    } else {
      p.weapons[e.weapon] = 5;
      try {
        if (g.vfx && g.vfx.levelUp && p.ship) g.vfx.levelUp(p.ship.x, p.ship.y, e.weapon);
        if (g.vfx && g.vfx.shock && p.ship) g.vfx.shock(p.ship.x, p.ship.y, 110, null, 0.7);
      } catch (err) {  }
    }
    banner(g, `进化 · ${e.name}｜${e.desc}`, e.color || '#ffe0a0');
    p27Sfx(g, 'p27_evo');
    p25Ring(g, p.ship.x, p.ship.y, 100, e.color || '#ffe0a0', 0.7, { width: 3 });
    unlockP27Ach(g, p, 'evo:' + e.weapon + ':' + id);
    return true;
  }
  return false;
}
function p27PickWrapper(origPick) {
  return function p27Pick(idx) {
    const lv = this.levelup;
    if (!lv || !lv.active || !Array.isArray(lv.choices)) return origPick.apply(this, arguments);
    const ch = lv.choices[idx]; if (!ch || !ch.p27) return origPick.apply(this, arguments);
    const p = this.players[lv.playerId ?? 0] || this.players[0];
    if (!p) return origPick.apply(this, arguments);
    const saved = ch;
    // 用无害维修占位卡走完原选卡流程（扣 pendingLevels、关面板、连抽）
    const dummy = { id: 'repair', kind: 'repair', filler: true, title: '潮涌馈赠', desc: '', level: '' };
    lv.choices[idx] = dummy;
    let r = false;
    try { r = origPick.call(this, idx); } catch (e) { noteP27Err(this, e); }
    finally { lv.choices[idx] = saved; }
    if (r) {
      try { applyP27Pick(this, p, saved); } catch (e) { noteP27Err(this, e); }
      if (this._p27RefreshChoices) { try { this._p27RefreshChoices(); } catch (e) {  } }
    }
    return r;
  };
}

// ── 契约 resolve / 遗物 use / 事件链 / 图鉴 / 成就 ──
function installContracts() {
  const origResolve = Contracts.prototype.resolve;
  Contracts.prototype.resolve = function p27Resolve(id, accept, reason) {
    if (!P27_CONTRACTS.includes(id)) return origResolve.apply(this, arguments);
    const def = P27_CONTRACT_DEFS[id]; const o = this.activeOffer;
    if (!def || !o || o.id !== id) return false;
    this.activeOffer = null; this.offerLayout = null;
    const g = this.game;
    this.store = this.store || { contract: {} }; if (!this.store.contract[id]) this.store.contract[id] = { offered: 0, accepted: 0, rejected: 0 };
    if (accept) {
      this.accepted.add(id); this.offers[id] = 'accepted';
      this.store.contract[id].accepted = (this.store.contract[id].accepted | 0) + 1;
      if (id === 'emberPact') {
        const p = g && g.players && g.players[0]; const s = p && p.ship;
        if (s) { s.maxHp = Math.max(10, Math.round(s.maxHp * 0.92)); s.hp = Math.min(s.hp, s.maxHp); }
      }
      if (id === 'ashOath') { const st = stOf(g); st.eliteSpawnT = Math.min(st.eliteSpawnT || 20, 12); }
      const st = stOf(g); st.contract = st.contract || {}; st.contract[id] = 1;
    } else { this.offers[id] = 'rejected'; this.rejected = this.rejected || new Set(); this.rejected.add(id); this.store.contract[id].rejected = (this.store.contract[id].rejected | 0) + 1; }
    this.offers = this.offers || {}; this.accepted = this.accepted || new Set(); this.decisions = this.decisions || []; this.store.contract = this.store.contract || {}; this.store.contract[id] = this.store.contract[id] || { offered: 0, accepted: 0, rejected: 0 }; this.store.contract[id].offered = Math.max(1, this.store.contract[id].offered | 0);
    this.decisions.push({ id, accept: !!accept, at: Number((this.t || 0).toFixed(2)), reason: reason || 'tap' });
    try { this._unlockCodex && this._unlockCodex(id); } catch (e) {  }
    if (this.store) { try { this.constructor._writeStore ? this.constructor._writeStore(this.store) : null; } catch (e) {  } }
    try { const st = stOf(g); st.contractSeen = st.contractSeen || {}; st.contractSeen[id] = accept ? 'accepted' : 'rejected'; if (g && g.archive && g.archive.data) { g.archive.data.maps = g.archive.data.maps || {}; g.archive.data.maps[id] = 1; g.archive.save && g.archive.save(); } } catch (e) {  }
    if (accept) { banner(g, `契约成立 · ${def.name}｜${def.benefit} ${def.cost}`, def.color || '#ffe0a0'); p27Sfx(g, 'p27_evo'); }
    else banner(g, `已拒绝 · ${def.name}`, 'rgba(200,220,224,0.86)');
    try { g && g.sound && g.sound.play && g.sound.play(accept ? 'item' : 'ui'); } catch (e) {  }
    return true;
  };
}
function installItems() {
  const origUse = Game.prototype._useItem;
  Game.prototype._useItem = function p27UseItem(p, idx = 0) {
    let used = null;
    if (p && Array.isArray(p.items)) {
      const before = p.items.slice();
      const origSplice = p.items.splice.bind(p.items);
      p.items.splice = (...a) => { const out = origSplice(...a); if (out && out.length && P27_ITEMS.includes(out[0])) used = out[0]; return out; };
      try {
        const r = origUse.apply(this, arguments);
        if (used) applyP27Relic(this, p, used);
        return r;
      } finally { p.items.splice = origSplice; }
    }
    return origUse.apply(this, arguments);
  };
}
function applyP27Relic(g, p, id) {
  p.p27Relics = p.p27Relics || {}; p.p27Relics[id] = true;
  const d = P27_RELIC_DEFS_SAFE(id);
  banner(g, `遗物 · ${d.name}｜${d.rule}`, '#ffe0a0');
  p27Sfx(g, 'p27_evo');
  try { if (g.archive && g.archive.data) { g.archive.data.items = g.archive.data.items || {}; g.archive.data.items[id] = 1; g.archive.save && g.archive.save(); } } catch (e) {  }
}
function P27_RELIC_DEFS_SAFE(id) { return P27_RELIC_DEFS[id] || { name: id, rule: '' }; }
function installEvents() {
  const origPlan = RunEvents.prototype._makePlan;
  RunEvents.prototype._makePlan = function p27Plan() {
    const plans = origPlan.apply(this, arguments);
    if (Array.isArray(plans) && plans.length >= 5) {
      // 用 P27 四条新链替换前四个槽（保留 P25 在末尾三槽的注入）
      for (let i = 0; i < Math.min(4, plans.length - 3); i++) {
        if (!EV_STARTS[i]) continue;
        const old = plans[i] || {};
        const baseT = Math.max(38, Number(old.time) || (42 + i * 26));
        plans[i] = { kind: EV_STARTS[i], time: baseT + (i === 0 ? 0 : 2), spot: old.spot || this._spot() };
      }
      plans.sort((a, b) => (a.time || 0) - (b.time || 0));
    }
    return plans;
  };
  const origApply = RunEvents.prototype._applyChoiceOption;
  RunEvents.prototype._applyChoiceOption = function p27Apply(ev, hit, game) {
    const opt = hit && hit.opt;
    const r = origApply.apply(this, arguments);
    if (opt && opt.chainDone && ['mirrorFleet', 'mirrorLamp', 'forgeWreck', 'whaleMarket'].includes(opt.chainDone)) {
      if (game) { const st = stOf(game); st.chains = st.chains || []; if (!st.chains.includes(opt.chainDone)) st.chains.push(opt.chainDone); }
    }
    return r;
  };
}
function unlockP27Ach(g, p, key) {
  try {
    const arc = g && (g.archive || g.menu && g.menu.archive);
    if (!arc) return;
    const ids = [];
    const add = (id, cond) => { if (cond) ids.push(id); };
    const region = stOf(g).region;
    if (key === 'win') {
      add('p27_mirror_clear', region === 'mirror'); add('p27_ember_clear', region === 'ember');
      add('p27_mirrorboss', region === 'mirror'); add('p27_emberboss', region === 'ember');
      const sid = p && p.ship && p.ship.shipId;
      add('p27_ship_mirror_win', sid === 'ship_mirror'); add('p27_ship_ember_win', sid === 'ship_ember');
    }
    if (key && key.startsWith('evo:')) {
      const [, weapon, id] = key.split(':');
      const map = { evolveMirrorcannon: 'p27_evo_mirrorcannon', evolveMirrorblade: 'p27_evo_mirrorblade', evolveRefractlance: 'p27_evo_refractlance', evolveTwincase: 'p27_evo_twincase', evolveMoltencannon: 'p27_evo_moltencannon', evolveOilbag: 'p27_evo_oilbag', evolveSteamcloud: 'p27_evo_steamcloud', evolveEmberlamp: 'p27_evo_emberlamp', branchLightning: 'p27_evo_branch_lightning', branchFrost: 'p27_evo_branch_frost', branchWhaleoil: 'p27_evo_branch_whaleoil', branchFrostlance: 'p27_evo_branch_frostlance' };
      add(map[id], !!map[id]);
    }
    if (key === 'elite') { const seen = stOf(g).eliteSeen || {}; add('p27_elite_hunter', P27_ELITES.every((e) => seen[e])); }
    if (key === 'regions') { const ws = g.worldSave || (g.menu && g.menu.world); if (ws && ws.data && ws.data.regions) add('p27_all_regions_visit', ['lagoon', 'strait', 'abyss', 'vortex', 'isles', 'guixu', 'mirror', 'ember'].every((k) => ws.data.regions[k] && ws.data.regions[k].state && ws.data.regions[k].state !== 'unknown')); }
    if (!ids.length) return;
    arc.data = arc.data || {}; arc.data.ach = arc.data.ach || {};
    for (const id of ids) {
      if (arc.data.ach[id]) continue;
      arc.data.ach[id] = 1;
      try { g.hud && g.hud.onEvent && g.hud.onEvent({ type: 'banner', text: `成就达成 · ${id}`, color: '#ffe0a0' }); } catch (e) {  }
    }
    if (arc.save) arc.save();
  } catch (e) {  }
}

// ── 鱼群生成拦截：海域内只出本 Pack 的 6 种敌鱼 + P25 概率不抢生态 ──
function installFish() {
  // 精英成品立绘覆盖：p27Elite_<id> 真图绘制（未加载完成前退回矢量，不空帧）
  const _origDrawFishArt = FishSchool.prototype._drawFishArt;
  if (_origDrawFishArt) FishSchool.prototype._drawFishArt = function p27DrawFishArt(ctx, f, r, art, look) {
    if (f && f.p27Elite) {
      let im = f._p27EliteImg || null;
      if (!im) { try { im = P27_ART.build('p27Elite_' + f.p27Elite); } catch (e) {  } }
      if (im && im.width) {
        ctx.save(); try { const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.6); gr.addColorStop(0, 'rgba(255,220,160,0.24)'); gr.addColorStop(1, 'rgba(255,220,160,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, r * 2.6, 0, TAU); ctx.fill(); } catch (e) {  }
        try { ctx.filter = 'brightness(1.45) contrast(1.08)'; } catch (e) {  }
        const res = _origDrawFishArt.call(this, ctx, f, r, im, { span: 6.4, accent: '#ffd8a0', pose: 'heavy' });
        ctx.restore(); return res;
      }
    } else if (f && f.p27) {
      // 新敌鱼成品立绘：底部加一圈极淡的冷/暖色微光 + 适度提亮，暗海里能一眼看清轮廓
      ctx.save(); try { const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.4); gr.addColorStop(0, 'rgba(170,220,240,0.16)'); gr.addColorStop(1, 'rgba(170,220,240,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, r * 2.4, 0, TAU); ctx.fill(); } catch (e) {  }
      try { ctx.filter = 'brightness(1.55) contrast(1.1)'; } catch (e) {  }
      const res = _origDrawFishArt.apply(this, arguments);
      ctx.restore(); return res;
    }
    return _origDrawFishArt.apply(this, arguments);
  };
  const origMake = FishSchool.prototype._makeKind;
  FishSchool.prototype._makeKind = function p27MakeKind(x, y, forceKind, stage, hpMul = 1, forceAffix = null) {
    const region = this.biome === 'mirror' ? 'mirror' : (this.biome === 'ember' ? 'ember' : null);
    if (region) {
      const pool = region === 'mirror' ? P27_MIRROR_ENEMIES : P27_EMBER_ENEMIES;
      // P27 新海域只出本 Pack 的 6 种敌鱼，旧鱼/旧精英不再混入；保留宝箱鱼等活动实体
      const keepSpecial = forceKind && ['treasure', 'treasureShip', 'goldfish', 'golden', 'narwhal', 'merchant'].includes(forceKind);
      if (!forceKind || (!ENEMY_ALL.includes(forceKind) && !keepSpecial)) {
        forceKind = pool[(Math.random() * pool.length) | 0];
        forceAffix = null;
      }
    }
    const f = origMake.call(this, x, y, forceKind, stage, hpMul, forceAffix);
    if (f && forceKind && ENEMY_ALL.includes(forceKind)) {
      f.p27 = forceKind;
      if (!f.kind || f.kind !== forceKind) f.kind = forceKind;
      // 用 P27 的基础属性覆盖（P25 的旧鱼配置不会被误套）
      const d = P27_ENEMY_DEFS[forceKind];
      if (d) {
        const c = CONFIG.fish.kinds[forceKind];
        const baseHp = 16 * (c ? c.hp : 1) * hpMul * (1 + Math.max(0, stage - 1) * 0.35);
        f.hp = Math.round(baseHp); f.maxHp = f.hp; f.radius = 17 * (c ? c.radius : 1);
        f.xp = c ? c.xp : 3;
      }
      return f;
    }
    return f;
  };
}

// 基础武器/环境造成的击杀也要进入 P27 的击杀统计与击杀效果
function installFishKillSync() {
  const origFishUpdate = FishSchool.prototype.update;
  FishSchool.prototype.update = function p27FishUpdate(dt) {
    const g = FS_GAME.get(this) || this.gameRef;
    const active = g && g._p27Region && STORE.get(g) && STORE.get(g).region;
    const before = active && this.fishes ? this.fishes.slice() : null;
    const r = origFishUpdate.apply(this, arguments);
    if (before) {
      try {
        const p0 = g.players && g.players[0];
        for (const f of before) {
          if (!f || f._p27Killed || !(f.dead || f.hp <= 0)) continue;
          p27OnKill(g, p0, f, 'base', (f.p27BurnT || 0) > 0, { noSplit: false });
        }
      } catch (e) { noteP27Err(g, e); }
    }
    return r;
  };
}

// ── 渲染叠加层（在 Game.render 内、P26 UI 之前） ──
function drawOverlay(g) {
  if (g.scene !== 'game' || !g.ctx || !g.camera) return;
  const st = STORE.get(g); if (!st || !st.env) return;
  const ctx = g.ctx; const cam = g.camera;
  const sx = (x) => x - cam.x, sy = (y) => y - cam.y;
  const t = st.t;
  ctx.save();
  // ── 两张新海图专属场景底色：镜潮海=冷银月光，熔潮海沟=玄武岩暗底+地火余温（不是雾） ──
  try {
    const vw = g.viewW, vh = g.viewH;
    if (st.env.region === 'mirror') {
      const gr = ctx.createLinearGradient(0, 0, 0, vh);
      gr.addColorStop(0, 'rgba(158,210,244,0.17)'); gr.addColorStop(0.42, 'rgba(70,126,168,0.06)'); gr.addColorStop(1, 'rgba(4,10,18,0.20)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, vw, vh);
      // 斜向月光水纹（细线，低透明）
      ctx.save(); ctx.globalAlpha = 0.16; ctx.strokeStyle = '#cfe8ff'; ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) { const yy = vh * (0.16 + i * 0.19) + Math.sin(t * 0.35 + i) * 6; ctx.beginPath(); ctx.moveTo(vw * 0.08 + i * 20, yy); ctx.lineTo(vw * 0.92 - i * 18, yy + 14); ctx.stroke(); }
      ctx.restore();
    } else if (st.env.region === 'ember') {
      const gr = ctx.createLinearGradient(0, 0, 0, vh);
      gr.addColorStop(0, 'rgba(34,15,13,0.38)'); gr.addColorStop(0.5, 'rgba(14,9,12,0.20)'); gr.addColorStop(1, 'rgba(148,52,18,0.34)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, vw, vh);
    }
  } catch (e) {  }
  // 低月视野：四周渐暗，中央仍亮
  if (g.anomaly && g.anomaly.id === 'lowMoon') {
    try {
      const gr = ctx.createRadialGradient(g.viewW / 2, g.viewH / 2, Math.min(g.viewW, g.viewH) * 0.28, g.viewW / 2, g.viewH / 2, Math.max(g.viewW, g.viewH) * 0.62);
      gr.addColorStop(0, 'rgba(4,8,14,0)'); gr.addColorStop(0.65, 'rgba(4,8,14,0.34)'); gr.addColorStop(1, 'rgba(4,8,14,0.68)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, g.viewW, g.viewH);
    } catch (e) {  }
  }
  // 镜面潮带：机制保留（反射/复现），但不再画铺满屏的巨型白带，只画局部细边线+窄光带
  if (st.env.region === 'mirror') {
    for (const b of st.env.bands) {
      const nx = -Math.sin(b.ang), ny = Math.cos(b.ang);
      const L = 190, dx = Math.cos(b.ang), dy = Math.sin(b.ang);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sx(b.x - nx * b.half - dx * L), sy(b.y - ny * b.half - dy * L));
      ctx.lineTo(sx(b.x - nx * b.half + dx * L), sy(b.y - ny * b.half + dy * L));
      ctx.lineTo(sx(b.x + nx * b.half + dx * L), sy(b.y + ny * b.half + dy * L));
      ctx.lineTo(sx(b.x + nx * b.half - dx * L), sy(b.y + ny * b.half - dy * L));
      ctx.closePath();
      ctx.fillStyle = 'rgba(170,220,250,0.055)'; ctx.fill();
      ctx.strokeStyle = 'rgba(190,225,245,0.32)'; ctx.lineWidth = 1.2; ctx.setLineDash([10, 7]); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(200,232,250,0.14)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(sx(b.x - dx * L * 0.9), sy(b.y - dy * L * 0.9)); ctx.lineTo(sx(b.x + dx * L * 0.9), sy(b.y + dy * L * 0.9)); ctx.stroke();
      ctx.restore();
    }
    const reefImg = g.images && g.images.get('p27Env_reef');
    for (const rf of st.env.reefs) {
      const x = sx(rf.x), y = sy(rf.y), r = rf.r;
      ctx.save(); ctx.translate(x, y);
      if (reefImg && reefImg.width) {
        const sz = r * 2.5; ctx.globalAlpha = 0.92; ctx.rotate(Math.sin(t * 0.6 + rf.x * 0.01) * 0.04);
        ctx.drawImage(reefImg, -sz / 2, -sz / 2, sz, sz);
        ctx.globalAlpha = 0.35; ctx.strokeStyle = 'rgba(200,236,255,0.8)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, TAU); ctx.stroke();
      } else {
        ctx.rotate(Math.PI / 4 + Math.sin(t * 0.8) * 0.04);
        ctx.fillStyle = 'rgba(150,205,240,0.14)'; ctx.fillRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
        ctx.strokeStyle = 'rgba(215,242,255,0.75)'; ctx.lineWidth = 2.2; ctx.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
      }
      ctx.restore();
    }
  }
  // 熔潮海沟环境
  if (st.env.region === 'ember') {
    const oilEnvImg = g.images && g.images.get('p27Env_oil');
    for (const o of st.env.oils) {
      const x = sx(o.x), y = sy(o.y);
      if (oilEnvImg && oilEnvImg.width) {
        ctx.save(); ctx.globalAlpha = o.ignited ? 0.55 : 0.92;
        ctx.drawImage(oilEnvImg, x - o.r * 1.35, y - o.r * 0.78, o.r * 2.7, o.r * 1.56);
        ctx.restore();
      }
      ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.55);
      ctx.beginPath(); ctx.arc(0, 0, o.r, 0, TAU);
      if (o.ignited) { try { const gr = ctx.createRadialGradient(0, 0, 2, 0, 0, o.r * 1.2); gr.addColorStop(0, 'rgba(255,200,110,0.75)'); gr.addColorStop(0.5, 'rgba(255,110,50,0.45)'); gr.addColorStop(1, 'rgba(255,80,30,0)'); ctx.fillStyle = gr; ctx.fill(); } catch (e) {  } }
      else if (!(oilEnvImg && oilEnvImg.width)) { ctx.fillStyle = 'rgba(12,10,8,0.68)'; ctx.fill(); ctx.strokeStyle = 'rgba(200,160,80,0.45)'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore();
    }
    const ventEnvImg = g.images && g.images.get('p27Env_vent');
    for (const v of st.env.vents) {
      const x = sx(v.x), y = sy(v.y);
      if (ventEnvImg && ventEnvImg.width) {
        const sz = v.r * 2.35; ctx.save(); ctx.globalAlpha = v.state === 'erupt' ? 0.9 : 0.82;
        ctx.drawImage(ventEnvImg, x - sz / 2, y - sz / 2, sz, sz); ctx.restore();
      }
      if (v.state === 'warn') {
        const k = clamp(v.t / 1.35, 0, 1);
        // 喷口预警才冒局部蒸汽柱（成品 PNG，小范围，不铺全屏）
        const steamImg = g.images && g.images.get('p27Env_steam');
        if (steamImg && steamImg.width) {
          const sw = v.r * (2.3 + 0.7 * k), sh = sw * 1.5;
          ctx.save(); ctx.globalAlpha = 0.32 + 0.42 * k;
          ctx.drawImage(steamImg, x - sw / 2, y - v.r * 0.35 - sh, sw, sh);
          ctx.restore();
        } else {
          try { const sx0 = x, sy0 = y - v.r * 0.5, rr0 = v.r * (0.55 + 0.35 * k); const sg = ctx.createRadialGradient(sx0, sy0, 1, sx0, sy0, rr0); sg.addColorStop(0, 'rgba(220,232,226,0.22)'); sg.addColorStop(1, 'rgba(220,232,226,0)'); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx0, sy0, rr0, 0, TAU); ctx.fill(); } catch (e) {  }
        }
        ctx.beginPath(); ctx.arc(x, y, v.r, 0, TAU); ctx.fillStyle = `rgba(255,120,60,${0.1 + 0.18 * (1 - k)})`; ctx.fill();
        ctx.strokeStyle = '#ffb060'; ctx.lineWidth = 2.6; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, v.r * (0.2 + 0.8 * (1 - k)), 0, TAU); ctx.strokeStyle = 'rgba(255,220,150,0.8)'; ctx.lineWidth = 1.8; ctx.stroke();
      } else if (v.state === 'erupt') {
        const steamImg = g.images && g.images.get('p27Env_steam');
        if (steamImg && steamImg.width) {
          const sw = v.r * 3.5, sh = sw * 1.5;
          ctx.save(); ctx.globalAlpha = 0.78;
          ctx.drawImage(steamImg, x - sw / 2, y - v.r * 0.45 - sh, sw, sh);
          ctx.restore();
        }
        try { const gr = ctx.createRadialGradient(x, y, 2, x, y, v.r * 1.15); gr.addColorStop(0, 'rgba(255,240,190,0.85)'); gr.addColorStop(0.45, 'rgba(255,140,60,0.55)'); gr.addColorStop(1, 'rgba(255,80,30,0)'); ctx.fillStyle = gr; } catch (e) {  }
        ctx.beginPath(); ctx.arc(x, y, v.r * 1.15, 0, TAU); ctx.fill();
      } else if (!(ventEnvImg && ventEnvImg.width)) {
        ctx.beginPath(); ctx.arc(x, y, v.r * 0.55, 0, TAU); ctx.fillStyle = 'rgba(30,16,12,0.7)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,140,70,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
    for (const sm of st.env.steams) {
      const x = sx(sm.x), y = sy(sm.y);
      try { const gr = ctx.createRadialGradient(x, y, 4, x, y, sm.r); gr.addColorStop(0, 'rgba(220,236,232,0.30)'); gr.addColorStop(0.6, 'rgba(200,225,220,0.14)'); gr.addColorStop(1, 'rgba(200,225,220,0)'); ctx.fillStyle = gr; } catch (e) {  }
      ctx.beginPath(); ctx.arc(x, y, sm.r, 0, TAU); ctx.fill();
    }
  }
  // 通用 zones
  for (const z of st.zones) {
    const x = sx(z.x), y = sy(z.y), k = clamp(z.t / (z.max || 1), 0, 1);
    ctx.save();
    if (z.type === 'oil') {
      ctx.translate(x, y); ctx.scale(1, 0.58); ctx.beginPath(); ctx.arc(0, 0, z.r, 0, TAU); ctx.fillStyle = 'rgba(10,9,7,0.72)'; ctx.fill(); ctx.strokeStyle = '#c8a050'; ctx.globalAlpha = 0.55 + 0.3 * k; ctx.lineWidth = 2.2; ctx.stroke();
    } else if (z.type === 'fire' || z.type === 'molten') {
      ctx.beginPath(); ctx.arc(x, y, z.r * (0.72 + 0.28 * k), 0, TAU);
      try { const gr = ctx.createRadialGradient(x, y, 2, x, y, z.r); gr.addColorStop(0, z.type === 'molten' ? 'rgba(255,210,130,0.72)' : 'rgba(255,190,100,0.62)'); gr.addColorStop(0.55, 'rgba(255,100,44,0.36)'); gr.addColorStop(1, 'rgba(255,80,30,0)'); ctx.fillStyle = gr; } catch (e) {  }
      ctx.fill(); ctx.strokeStyle = z.color || '#ff9a50'; ctx.globalAlpha = 0.65; ctx.lineWidth = 1.8; ctx.stroke();
    } else if (z.type === 'steam' || z.type === 'fog') {
      try { const gr = ctx.createRadialGradient(x, y, 4, x, y, z.r); gr.addColorStop(0, 'rgba(214,232,226,0.17)'); gr.addColorStop(0.65, 'rgba(196,220,214,0.08)'); gr.addColorStop(1, 'rgba(196,220,214,0)'); ctx.fillStyle = gr; } catch (e) {  }
      ctx.beginPath(); ctx.arc(x, y, z.r, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(214,234,228,0.42)'; ctx.lineWidth = 1.4; ctx.setLineDash([5, 7]); ctx.stroke(); ctx.setLineDash([]);
    } else if (z.type === 'mirrorCrack' || z.type === 'iceRing' || z.type === 'shard') {
      ctx.beginPath(); ctx.arc(x, y, z.r, 0, TAU); ctx.strokeStyle = z.color || '#cfe8ff'; ctx.globalAlpha = 0.45 + 0.35 * k; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = 'rgba(200,232,255,0.09)'; ctx.fill();
    } else if (z.type === 'ventWarn' || z.type === 'fallWarn' || z.type === 'delayBoom' || z.type === 'echoWarn' || z.type === 'danger') {
      ctx.beginPath(); ctx.arc(x, y, z.r, 0, TAU); ctx.fillStyle = `rgba(255,150,90,${0.08 + 0.12 * (1 - k)})`; ctx.fill();
      ctx.strokeStyle = z.color || '#ffb060'; ctx.lineWidth = 2.4; ctx.setLineDash(z.type === 'danger' ? [4, 5] : []); ctx.stroke(); ctx.setLineDash([]);
      if (z.max) { ctx.beginPath(); ctx.arc(x, y, z.r * (0.25 + 0.75 * (1 - k)), 0, TAU); ctx.strokeStyle = 'rgba(255,225,170,0.75)'; ctx.lineWidth = 1.6; ctx.stroke(); }
    } else {
      ctx.beginPath(); ctx.arc(x, y, z.r, 0, TAU); ctx.strokeStyle = z.color || '#cfe8ff'; ctx.globalAlpha = 0.55; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  }
  // 镜子（照影号 / 遗物）
  for (const m of st.mirrors) {
    const x = sx(m.x), y = sy(m.y);
    ctx.save(); ctx.globalAlpha = 0.62 + 0.2 * Math.sin(t * 6);
    ctx.beginPath(); ctx.ellipse(x, y, 34, 24, 0, 0, TAU); ctx.fillStyle = 'rgba(160,214,248,0.2)'; ctx.fill(); ctx.strokeStyle = m.used ? 'rgba(180,220,245,0.45)' : '#e0f2ff'; ctx.lineWidth = 2.6; ctx.stroke();
    const img = (g.images && g.images.get('p24Ship_mirrorship_s1')) || P27_ART.build('p24Ship_mirrorship_s1');
    if (img) { ctx.globalAlpha *= 0.55; ctx.drawImage(img, x - 28, y - 28, 56, 56); }
    ctx.restore();
  }
  // 光束
  for (const b of st.beams) {
    const a = clamp(b.t / (b.max || 0.4), 0, 1);
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = b.color || '#cfe8ff'; ctx.lineWidth = b.width || 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); b.pts.forEach((p, i) => { if (i === 0) ctx.moveTo(sx(p[0]), sy(p[1])); else ctx.lineTo(sx(p[0]), sy(p[1])); }); ctx.stroke();
    ctx.globalAlpha = a * 0.4; ctx.lineWidth = (b.width || 3) * 2.2; ctx.stroke();
    ctx.restore();
  }
  // 回旋刃（新武器：镜刃，带残影）
  for (const b of st.blades) {
    const x = sx(b.x), y = sy(b.y);
    const ang = Math.atan2(b.y - b.oy || 0, b.x - b.ox || 0);
    ctx.save(); ctx.globalAlpha *= 0.35; ctx.strokeStyle = b.color || '#cfe4ff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(ang) * 26, y - Math.sin(ang) * 26); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 14 + b.ang);
    ctx.shadowColor = '#bfe2ff'; ctx.shadowBlur = 10;
    ctx.fillStyle = b.evo ? '#ffffff' : '#d8ecff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(9, 0); ctx.lineTo(0, 17); ctx.lineTo(-9, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // P27.1-02 命中 / 死亡碎屑（0.42s，无震屏）
  {
    const pops = st.pops || [];
    for (let i = pops.length - 1; i >= 0; i--) {
      const q = pops[i]; const age = t - q.born;
      if (age > 0.5) { pops.splice(i, 1); continue; }
      const k = age / 0.42; const alpha = Math.max(0, 1 - k); const px = sx(q.x), py = sy(q.y);
      ctx.save(); ctx.globalAlpha *= alpha;
      if (q.kind === 'burst') {
        const n = q.big ? 14 : 7; const dist = (q.big ? 74 : 34) * age * 3.2; const col = q.hot ? '#ffb45a' : '#cfeaff';
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2;
        for (let j = 0; j < n; j++) {
          const a = (j / n) * TAU + (q.seed || 0); const x1 = px + Math.cos(a) * dist, y1 = py + Math.sin(a) * dist;
          if (q.hot) { ctx.beginPath(); ctx.arc(x1, y1, 3.2 * alpha + 1, 0, TAU); ctx.fill(); }
          else { ctx.beginPath(); ctx.moveTo(px + Math.cos(a) * dist * 0.55, py + Math.sin(a) * dist * 0.55); ctx.lineTo(x1 + Math.cos(a) * 8, y1 + Math.sin(a) * 8); ctx.stroke(); }
        }
      } else {
        const col = q.hot ? '#ffc070' : '#d8eeff'; const a = (q.seed || 0.8) * 4.2 + (q.src ? q.src.length : 2);
        const dx = Math.cos(a) * (q.kind === 'spark' ? 18 : 13) * k, dy = Math.sin(a) * 16 * k - (q.hot ? 10 * k : 0);
        ctx.strokeStyle = col; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + dx, py + dy + (q.hot ? 0 : 4)); ctx.stroke();
      }
      ctx.restore();
    }
  }
  // 玩家子弹（P27 新武器弹体：镜光炮碎镜弹 / 熔火炮余烬弹 / 镜像复现弹）
  for (const b of st.bolts) {
    const x = sx(b.x), y = sy(b.y); const ang = Math.atan2(b.vy || 0, b.vx || 1);
    const src = String(b.src || ''); const hot = /molten|ember|oil|fire/i.test(src);
    ctx.save(); ctx.translate(x, y);
    if (hot) {
      try { const gr = ctx.createRadialGradient(0, 0, 1, 0, 0, 14); gr.addColorStop(0, 'rgba(255,240,190,0.95)'); gr.addColorStop(0.4, 'rgba(255,150,60,0.7)'); gr.addColorStop(1, 'rgba(255,90,30,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill(); } catch (e) {  }
      ctx.globalAlpha *= 0.5; ctx.strokeStyle = '#ff9a4a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-Math.cos(ang) * 10, -Math.sin(ang) * 10); ctx.lineTo(-Math.cos(ang) * 30, -Math.sin(ang) * 30); ctx.stroke();
      ctx.globalAlpha = 1; ctx.fillStyle = '#ffe8b8'; ctx.beginPath(); ctx.arc(0, 0, (b.size || 5) + 1.5, 0, TAU); ctx.fill();
    } else {
      ctx.rotate(ang);
      ctx.globalAlpha *= 0.45; ctx.strokeStyle = b.color || '#cfe8ff'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-24 - (b.mirror ? 6 : 0), 0); ctx.stroke();
      ctx.globalAlpha = 1; ctx.shadowColor = '#cfe8ff'; ctx.shadowBlur = 8;
      const L = (b.size || 5) * (b.mirror ? 3.6 : 2.9);
      ctx.fillStyle = b.mirror ? '#eaf6ff' : (b.color || '#cfe8ff');
      ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(0, -4.6); ctx.lineTo(-L * 0.45, 0); ctx.lineTo(0, 4.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(2, 0, 1.6, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // 敌方弹幕
  for (const b of st.enemyBolts) {
    const x = sx(b.x), y = sy(b.y); const r = b.size || 6;
    ctx.save(); ctx.fillStyle = b.color || '#ffb070'; ctx.globalAlpha = 0.88;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,220,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  }
  // 敌方前摇（dash/roll 虚线）
  for (const f of ((g.fishSchool && g.fishSchool.fishes) || [])) {
    if (!f || f.dead) continue;
    if (f.p27CastT > 0 && (f.p27CastType === 'dart' || f.p27CastType === 'hunter' || f.p27CastType === 'roller' || f.p27CastType === 'emberRay')) {
      const x = sx(f.x), y = sy(f.y); const a = f.p27CastAngle || 0; const len = f.p27CastType === 'roller' || f.p27CastType === 'emberRay' ? 250 : 210;
      ctx.save(); ctx.strokeStyle = f.p27CastType === 'dart' || f.p27CastType === 'hunter' ? '#cfe8ff' : '#ff9850'; ctx.lineWidth = 2; ctx.setLineDash([7, 6]); ctx.globalAlpha = 0.75;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke(); ctx.restore();
    }
    if (f.p27Elite) {
      const x = sx(f.x), y = sy(f.y); const def = P27_ELITE_DEFS[f.p27Elite]; if (!def) continue;
      ctx.save(); ctx.strokeStyle = def.color || '#ffd8a0'; ctx.lineWidth = 2.2; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(x, y, (f.radius || 20) + 11 + Math.sin(t * 4) * 2, 0, TAU); ctx.stroke();
      // 精英名牌
      ctx.font = '600 11px "Noto Serif SC", serif'; ctx.textAlign = 'center'; ctx.fillStyle = def.color || '#ffd8a0';
      ctx.fillText(`精英 · ${def.name}`, x, y - (f.radius || 20) - 18);
      ctx.restore();
    }
    if (f.p27Hidden) {
      const x = sx(f.x), y = sy(f.y);
      ctx.save(); ctx.globalAlpha = 0.45; ctx.strokeStyle = '#d8e8e4'; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(x, y, 22, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#d8e8e4'; ctx.beginPath(); ctx.arc(x - 6, y - 2, 2.2, 0, TAU); ctx.arc(x + 6, y - 2, 2.2, 0, TAU); ctx.fill(); ctx.restore();
    }
    if ((f.p27Shield | 0) > 0) {
      const x = sx(f.x), y = sy(f.y); ctx.save(); ctx.strokeStyle = 'rgba(190,234,255,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, (f.radius || 20) + 6, 0, TAU); ctx.stroke(); ctx.restore();
    }
    if (f.affix && f.affix.startsWith('p27') && !f.p27Elite) {
      const x = sx(f.x), y = sy(f.y); ctx.save(); ctx.strokeStyle = P27_AFFIX_COLOR[f.affix] || '#ffd8a0'; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.6; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.arc(x, y, (f.radius || 20) + 7, 0, TAU); ctx.stroke(); ctx.restore();
    }
    if (f.p27MarkT > 0) {
      const x = sx(f.x), y = sy(f.y); ctx.save(); ctx.strokeStyle = 'rgba(220,242,255,0.75)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x, y, (f.radius || 20) + 13, 0, TAU); ctx.stroke(); ctx.restore();
    }
  }
  // Boss 真假镜像/火焰提示
  const boss = g.boss;
  if (boss && boss.active && (boss.type === 'mirror' || boss.type === 'ember')) {
    const x = sx(boss.x), y = sy(boss.y);
    if (boss.type === 'mirror') {
      ctx.save(); ctx.globalAlpha = 0.26 + 0.1 * Math.sin(t * 3);
      for (const [ox, oy] of [[-74, 8], [74, -8]]) { const img = (g.images && g.images.get(boss.tide ? 'p24Boss_mirror_p2' : 'p24Boss_mirror')) || P27_ART.build(boss.tide ? 'p24Boss_mirror_p2' : 'p24Boss_mirror'); if (img) ctx.drawImage(img, x + ox - 60, y + oy - 60, 120, 120); ctx.strokeStyle = '#dceeff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + ox, y + oy, 50, 0, TAU); ctx.stroke(); }
      ctx.restore();
    } else if (boss.tide) {
      ctx.save(); ctx.fillStyle = 'rgba(255,130,60,0.10)'; ctx.fillRect(0, 0, g.viewW, g.viewH);
      try { const gr = ctx.createRadialGradient(g.viewW / 2, g.viewH / 2, 10, g.viewW / 2, g.viewH / 2, Math.max(g.viewW, g.viewH) * 0.75); gr.addColorStop(0, 'rgba(255,120,50,0)'); gr.addColorStop(1, 'rgba(255,90,36,0.26)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, g.viewW, g.viewH); } catch (e) {  }
      ctx.restore();
    }
  }
  // 玩家状态环：镜面潮带蓄能
  for (const p of g.players || []) {
    if (!p || !p.ship) continue;
    const s = p.ship; const x = sx(s.x), y = sy(s.y);
    if ((st.bandCharge.get(p.id) | 0) > 0) { ctx.save(); ctx.strokeStyle = '#dceeff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.65 + 0.25 * Math.sin(t * 5); ctx.beginPath(); ctx.arc(x, y, 34, 0, TAU); ctx.stroke(); ctx.restore(); }
    if (p.p27Lamp && p.p27Lamp.t > 0) {
      const lx = x + 28, ly = y - 26 + Math.sin(t * 3) * 4;
      ctx.save(); ctx.fillStyle = 'rgba(255,180,90,0.25)'; ctx.beginPath(); ctx.arc(lx, ly, 18, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffd080'; ctx.beginPath(); ctx.arc(lx, ly, 6, 0, TAU); ctx.fill(); ctx.restore();
    }
  }
  // 浮印
  for (const f of st.floats) { const a = clamp(f.t / f.max, 0, 1); ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = f.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), 10 + (1 - a) * 16, 0, TAU); ctx.stroke(); ctx.restore(); }
  ctx.restore();
}
const P27_AFFIX_COLOR = { p27Ward: '#b8dcff', p27Split: '#c8b8ff', p27Delay: '#ffd8a0', p27Reflect: '#a8e8ff', p27Ignite: '#ff9860', p27Berserk: '#ff7060' };

// ── 安装所有包装 ──
export function installP27Game() {
  if (typeof window !== 'undefined' && window.__P27_GAME_INSTALLED) return;
  if (typeof window !== 'undefined') window.__P27_GAME_INSTALLED = true;
  const origStart = Game.prototype.startRun;
  Game.prototype.startRun = function p27StartRun() {
    const r = origStart.apply(this, arguments);
    try { initP27Run(this); } catch (e) { noteP27Err(this, e); }
    return r;
  };
  const origUpdate = Game.prototype.update;
  Game.prototype.update = function p27Update(dt) {
    // P27 W0：旧 P25「初见」阻塞大卡改为 3 秒自动淡出，不挡开局
    try { const d = this._p25s && this._p25s.discActive; if (d && d.blocking) { d.blocking = false; d.life = 3.2; d.t = 0; } } catch (e) {  }
    const r = origUpdate.apply(this, arguments);
    try { if (this.scene === 'game' && !this.online && this.players && this.players.length) p27AfterUpdate(this, dt); } catch (e) { noteP27Err(this, e); }
    return r;
  };
  const origGainXp = Game.prototype._gainXp;
  if (origGainXp) {
    Game.prototype._gainXp = function p27GainXp(p, n) {
      let nn = n;
      try { if (this.scene === 'game' && !this.online && STORE.get(this) && STORE.get(this).region) nn = Math.max(1, Math.round((n || 0) * 1.35)); } catch (e) {  }
      return origGainXp.call(this, p, nn, ...Array.prototype.slice.call(arguments, 2));
    };
  }
  const origOpen = Game.prototype._openChoices;
  Game.prototype._openChoices = function p27Open(player, opts) {
    const p = player || (this.players && this.players[0]);
    const r = origOpen.apply(this, arguments);
    if (p && !this.online) { try { injectP27Choices(this, p); } catch (e) { noteP27Err(this, e); } }
    return r;
  };
  Game.prototype._pickChoice = p27PickWrapper(Game.prototype._pickChoice);
  // P27.3-02：P27 进化与旧进化共用 _evolvedCount/_evolveNames 单源，结算构筑/亮点/nextTip 自动带 P27 进化名
  const P27_EVO_NAME = {};
  for (const e of P27_EVO_DEFS) P27_EVO_NAME[e.cardId] = e.name;
  const origEvCount = Game.prototype._evolvedCount;
  Game.prototype._evolvedCount = function p27EvCount(p) {
    let n = origEvCount ? origEvCount.call(this, p) : 0;
    if (p && p.p27Evolved) for (const k of Object.keys(p.p27Evolved)) { if (p.p27Evolved[k]) n++; }
    return n;
  };
  const origEvNames = Game.prototype._evolveNames;
  Game.prototype._evolveNames = function p27EvNames(p) {
    const out = (origEvNames ? origEvNames.call(this, p) : []).slice();
    if (p && p.p27Evolved) for (const k of Object.keys(p.p27Evolved)) {
      const nm = P27_EVO_NAME[p.p27Evolved[k]];
      if (nm && !out.includes(nm)) out.push(nm);
    }
    return out;
  };
  // P27.3-02：已经到 Boss 阶段（无论是否已进化）不再给“1:20 前完成进化”的过时建议
  const origWinNextTip = Game.prototype._winNextTip;
  Game.prototype._winNextTip = function p27WinNextTip() {
    const p = this.players && this.players[0];
    const evoN = p && this._evolvedCount ? this._evolvedCount(p) : 0;
    const bossAt = (CONFIG.boss && CONFIG.boss.at) || 140;
    const bossStage = !!(this.bossKilled || (this.boss && (this.boss.active || this.boss.killed || this.boss.done || this.boss.left))
      || (this.director && this.director.time >= bossAt));
    if (!evoN && bossStage) return '下局：围绕一件主武器升满并凑齐被动，赶在巨兽上涌前完成进化';
    return origWinNextTip ? origWinNextTip.call(this) : '';
  };
  // P27.3-02：P27 胜利结算战绩文案在统计源（_pending / result.stats）就写对，不依赖渲染层兜底
  const origFinishRun = Game.prototype._finishRun;
  if (origFinishRun) Game.prototype._finishRun = function p27FinishRun(win) {
    const r = origFinishRun.apply(this, arguments);
    try {
      const pd = this._pending; const bid = this.boss && this.boss.type;
      if (pd && !pd.win && !this.bossKilled && this.director && this.director.time >= (CONFIG.run && CONFIG.run.duration || 180) - 0.05 && !(this.mode && (this.mode.noTimeout || this.mode.id === 'endless'))) {
        const bn = (this.boss && this.boss.bossName) || '终局海兽';
        pd.cause = `未斩终局海兽「${bn}」，航程撑满被风暴吞没。`;
        pd.causeKey = 'storm';
        if (this.result && this.result.stats) { this.result.stats.cause = pd.cause; this.result.stats.causeKey = pd.causeKey; }
      }
      if (pd && pd.win && (bid === 'mirror' || bid === 'ember')) {
        const bn = (this.boss && this.boss.bossName) || '终局海兽';
        const rn = bid === 'mirror' ? '镜潮海' : '熔潮海沟';
        pd.cause = this.bossKilled ? `击退终局海兽「${bn}」，这一片海重新亮起，满载归港。` : `未斩终局海兽「${bn}」，${rn}航程撑满，带着满船遗物归港。`;
        pd.causeKey = this.bossKilled ? 'bossKill' : 'voyage';
        if (this.result && this.result.stats) { this.result.stats.cause = pd.cause; this.result.stats.causeKey = pd.causeKey; }
      }
    } catch (e) {  }
    return r;
  };
  installItems();
  installContracts();
  installEvents();
  installFish();
  installFishKillSync();
  const origFinish = ContractGame.prototype._finishRun;
  ContractGame.prototype._finishRun = function p27Finish(win) {
    const p0 = this.players && this.players[0];
    try {
      const st = stOf(this); st.finished = true; st.win = !!win;
      if (p0) p0._p27Win = !!win;
      if (win) { unlockP27Ach(this, p0, 'win'); unlockP27Ach(this, p0, 'regions'); }
      if (st.eliteKills) unlockP27Ach(this, p0, 'elite');
    } catch (e) { noteP27Err(this, e); }
    return origFinish.apply(this, arguments);
  };
  const origRender = Game.prototype.render;
  Game.prototype.render = function p27Render() {
    const r = origRender.apply(this, arguments);
    try { drawOverlay(this); } catch (e) { noteP27Err(this, e); }
    return r;
  };
}

// ── 外部调试口（不参与正常流程） ──
export const P27_DEBUG = {
  initP27Run,
  spawnElite: (g, id) => spawnElite(g, g && g.players && g.players[0], id),
  giveWeapon: (g, p, id, lv = 1) => { p = p || (g.players && g.players[0]); if (!p) return; p.weapons[id] = lv; p.p27Evolved = p.p27Evolved || {}; p.p27Cd = p.p27Cd || {}; },
  evolve: (g, p, cardId) => { p = p || (g.players && g.players[0]); return applyP27Pick(g, p, { p27: true, id: cardId, evolve: true }); },
  ignite: (g, p, x, y) => igniteOilsAt(g, p || (g.players && g.players[0]), x, y, 999, 'debug'),
  stats: (g) => (STORE.get(g) ? { ...g._p27Stats } : null),
  state: (g) => STORE.get(g),
  spawnFish: (g, kind, x, y) => { const p = g.players && g.players[0]; const s = p && p.ship; return spawnPackFish(g, kind, x == null ? s.x + 140 : x, y == null ? s.y : y, 1, 1); },
  cast: (g, which) => { const p = g.players && g.players[0]; if (!p) return false; if (which === 'mirrorcannon') return fireMirrorCannon(g, p, wl(p, 'mirrorcannon') || 1); if (which === 'mirrorblade') return fireMirrorBlade(g, p, wl(p, 'mirrorblade') || 1); if (which === 'refractlance') return fireRefractLance(g, p, wl(p, 'refractlance') || 1); if (which === 'twincase') return fireTwinCase(g, p, wl(p, 'twincase') || 1); if (which === 'moltencannon') return fireMolten(g, p, wl(p, 'moltencannon') || 1); if (which === 'oilbag') return fireOilBag(g, p, wl(p, 'oilbag') || 1); if (which === 'steamcloud') return fireSteamCloud(g, p, wl(p, 'steamcloud') || 1); if (which === 'emberlamp') return fireEmberLamp(g, p, wl(p, 'emberlamp') || 1); return false; },
};
