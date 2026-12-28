// P25「归墟与舰装」核心模块：只通过公开导出与原型包装接入，不把任何新 JS 放进主包 js/。
import { CONFIG } from '../../../js/config.js';
import { Game } from '../../../js/game.js';
import { Menu } from '../../../js/menu.js';
import { Ship } from '../../../js/ship.js';
import { Images } from '../../../js/images.js';
import { Sound } from '../../../js/audio.js';
import { WorldSave } from '../../../js/worldsave.js';
import { ContractGame, ContractBoard } from '../../../js/contracts.js';
import { BiomeBoss } from '../../../js/biomeBoss.js';
import { RunEvents } from '../../../js/runEvents.js';
import { FISH_ORDER, BOSS_ORDER, EVOLUTIONS, EVO_BY_CARD, EVO_BY_WEAPON, EVO_STATES, MAP_ORDER, MAPS, WEAPON_ORDER, ITEM_ORDER, PASSIVE_ORDER, HULL_MODS } from '../../../js/codexdata.js';
import { REGION_ORDER, REGIONS, CLUE_ORDER } from '../../../js/worlddata.js';
import { CONTRACTS, CONTRACT_ORDER } from '../../../js/contracts.js';
import { ACHIEVEMENTS, namesOf as achNames } from '../../../js/achievements.js';
import { RUN_EVENTS, BIOME_BOSSES } from '../../../js/content.js';
import { readStored, writeStored } from '../../../js/storage.js';
import { COLOR as C, FONT } from '../../../js/design/tokens.js';
import { InkCard } from '../../../js/design/components.js';
import {
  P25_ITEMS, P25_ENEMIES, P25_AFFIXES, P25_CONTRACTS, P25_WEAPONS, P25_EVOS, P25_SHIPS,
  P25_REFITS, P25_REFIT_ORDER, P25_DATA, p25RefitUnlock, P25_NEW_ACH,
} from './p25data.js';

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a = 1, b) => (b == null ? Math.random() * a : a + Math.random() * (b - a));
const hyp = Math.hypot;
const REFIT_KEY = 'p25_refits_v1';
const PROG_KEY = 'p25_progress_v1';
const EXP_KEY = 'p25_expedition_v1';
export const P25_EXP_MAPS = ['abyss', 'vortex', 'guixu'];
export const P25_VERSION = '1.0.0';

function readJson(key, fallback) {
  try { const raw = readStored(key, ''); if (!raw) return fallback; const d = JSON.parse(raw); return d && typeof d === 'object' ? d : fallback; } catch (e) { return fallback; }
}
function writeJson(key, val) {
  try { writeStored(key, JSON.stringify(val)); return true; } catch (e) { return false; }
}

// ── 进度（只用既有对局存档 + 本地轻量记录，不引入新货币）──
export function p25Progress(menuOrGame) {
  const menu = menuOrGame && menuOrGame.menu ? menuOrGame.menu : menuOrGame;
  const st = readJson(PROG_KEY, { clears: 0, winTide: 0, winWhale: 0, runs: 0, wins: 0 });
  let arcClears = 0, arcWins = 0;
  try {
    const arc = (menu && menu.archive && menu.archive.data) || {};
    const maps = arc.maps || {};
    for (const id of ['lagoon', 'strait', 'isles', 'abyss', 'vortex', 'guixu']) arcClears += maps[id] | 0;
    arcWins = Math.max(arc.wins | 0, 0);
    if (menu && menu.career) arcWins = Math.max(arcWins, menu.career.wins | 0);
  } catch (e) {  }
  const clears = Math.max((st.clears | 0) + (st.baseClears | 0), arcClears);
  return { ...st, clears, arcWins, allWins: Math.max(arcWins, st.wins | 0) };
}
export function p25NoteProgress({ clear = false, win = false, shipId = '', stage = '' } = {}) {
  const st = readJson(PROG_KEY, { clears: 0, winTide: 0, winWhale: 0, runs: 0, wins: 0 });
  if (clear) st.clears = (st.clears | 0) + 1;
  if (win) st.wins = (st.wins | 0) + 1;
  if (shipId === 'ship_tidesong' && win) st.winTide = (st.winTide | 0) + 1;
  if (shipId === 'ship_whalebone' && win) st.winWhale = (st.winWhale | 0) + 1;
  if (stage) st['last_' + stage] = Date.now();
  writeJson(PROG_KEY, st);
  return p25Progress();
}
export function p25ShipOwned(id, menuOrGame) {
  if (id === 'ship_tidesong') return p25Progress(menuOrGame).allWins >= 1;
  if (id === 'ship_whalebone') return p25Progress(menuOrGame).allWins >= 2;
  return true;
}
export function p25ShipUnlock(id) {
  return id === 'ship_tidesong' ? { condition: '累计胜利 1 次', key: 1, name: '潮鸣号' } : { condition: '累计胜利 2 次', key: 2, name: '鲸骨号' };
}

// ── 舰装装备状态（每船 2 通用 + 1 专属；本地持久化）──
export function p25RefitsStore() { return readJson(REFIT_KEY, {}); }
export function p25Equipped(shipId) {
  const st = p25RefitsStore();
  const arr = Array.isArray(st[shipId]) ? st[shipId].filter((id) => P25_REFITS[id]) : [];
  const out = arr.slice(0, 3);
  // 校验专属槽
  const ex = out.find((id) => P25_REFITS[id].slot !== 'general');
  const okEx = ex && P25_REFITS[ex].slot === shipId ? ex : null;
  const gens = out.filter((id) => P25_REFITS[id].slot === 'general').slice(0, 2);
  return okEx ? [...gens, okEx] : gens;
}
export function p25ToggleRefit(shipId, refitId, gameOrMenu) {
  const def = P25_REFITS[refitId];
  if (!def) return { ok: false, msg: '未知舰装' };
  if (def.slot !== 'general' && def.slot !== shipId) return { ok: false, msg: '专属舰装只能装在对应船型' };
  const prog = p25Progress(gameOrMenu);
  const un = p25RefitUnlock(refitId, prog);
  if (!un.ok) return { ok: false, msg: `未解锁 · ${un.text}` };
  const st = p25RefitsStore();
  let arr = p25Equipped(shipId);
  if (arr.includes(refitId)) { arr = arr.filter((x) => x !== refitId); }
  else {
    const sameType = arr.filter((id) => (P25_REFITS[id].slot === 'general') === (def.slot === 'general'));
    if (def.slot === 'general' && sameType.length >= 2) return { ok: false, msg: '通用槽已满（2/2）· 先卸下一件' };
    if (def.slot !== 'general' && sameType.length >= 1) return { ok: false, msg: '专属槽已满（1/1）· 先卸下专属舰装' };
    arr.push(refitId);
  }
  st[shipId] = arr; writeJson(REFIT_KEY, st);
  return { ok: true, msg: arr.includes(refitId) ? `已装备 · ${def.name}` : `已卸下 · ${def.name}`, equipped: arr };
}

// ── 图片预载：全部 P25 素材放 assets/art/p25，沿用子包即时下载链路 ──
const P25_IMG = {
    cleaver: 'assets/art/p25/icons/cleaver.png',
    depthcharge: 'assets/art/p25/icons/depthcharge.png',
    evo_cleaver: 'assets/art/p25/icons/evo_cleaver.png',
    evo_depthcharge: 'assets/art/p25/icons/evo_depthcharge.png',
    evo_ricochet: 'assets/art/p25/icons/evo_ricochet.png',
    evo_tether: 'assets/art/p25/icons/evo_tether.png',
    evo_tidebrand: 'assets/art/p25/icons/evo_tidebrand.png',
    evo_tidehook: 'assets/art/p25/icons/evo_tidehook.png',
    evo_trawl: 'assets/art/p25/icons/evo_trawl.png',
    evo_whaleoil: 'assets/art/p25/icons/evo_whaleoil.png',
    hull_anchor: 'assets/art/p25/icons/hull_anchor.png',
    hull_counter: 'assets/art/p25/icons/hull_counter.png',
    hull_gate: 'assets/art/p25/icons/hull_gate.png',
    hull_hook: 'assets/art/p25/icons/hull_hook.png',
    hull_launch: 'assets/art/p25/icons/hull_launch.png',
    hull_ram: 'assets/art/p25/icons/hull_ram.png',
    hull_sail: 'assets/art/p25/icons/hull_sail.png',
    hull_wake: 'assets/art/p25/icons/hull_wake.png',
    ricochet: 'assets/art/p25/icons/ricochet.png',
    tether: 'assets/art/p25/icons/tether.png',
    tidebrand: 'assets/art/p25/icons/tidebrand.png',
    tidehook: 'assets/art/p25/icons/tidehook.png',
    trawl: 'assets/art/p25/icons/trawl.png',
    whaleoil: 'assets/art/p25/icons/whaleoil.png',
    abyssLantern: 'assets/art/p25/items/abyssLantern.png',
    boneTrap: 'assets/art/p25/items/boneTrap.png',
    chainHook: 'assets/art/p25/items/chainHook.png',
    echoBell: 'assets/art/p25/items/echoBell.png',
    frostPearl: 'assets/art/p25/items/frostPearl.png',
    inkCloud: 'assets/art/p25/items/inkCloud.png',
    mirrorTide: 'assets/art/p25/items/mirrorTide.png',
    starCompass: 'assets/art/p25/items/starCompass.png',
    tideCrown: 'assets/art/p25/items/tideCrown.png',
    whalesiphon: 'assets/art/p25/items/whalesiphon.png',
    refit_barnaclePlating: 'assets/art/p25/refit/barnaclePlating.png',
    refit_echoShell: 'assets/art/p25/refit/echoShell.png',
    refit_fisherNet: 'assets/art/p25/refit/fisherNet.png',
    refit_foamAnchor: 'assets/art/p25/refit/foamAnchor.png',
    refit_graveBell: 'assets/art/p25/refit/graveBell.png',
    refit_icebreakerKeel: 'assets/art/p25/refit/icebreakerKeel.png',
    refit_lanternMirror: 'assets/art/p25/refit/lanternMirror.png',
    refit_moonChart: 'assets/art/p25/refit/moonChart.png',
    refit_oilCask: 'assets/art/p25/refit/oilCask.png',
    refit_ramHorn: 'assets/art/p25/refit/ramHorn.png',
    refit_sailWake: 'assets/art/p25/refit/sailWake.png',
    refit_tideCompass: 'assets/art/p25/refit/tideCompass.png',
    refit_tidesongBell: 'assets/art/p25/refit/tidesongBell.png',
    refit_trailLantern: 'assets/art/p25/refit/trailLantern.png',
    refit_whaleboneSpine: 'assets/art/p25/refit/whaleboneSpine.png',
    fishMirrorJelly: 'assets/art/p25/enemy/mirrorJelly.png',
    fishAnchorCrab: 'assets/art/p25/enemy/anchorCrab.png',
    fishChoirEel: 'assets/art/p25/enemy/choirEel.png',
    fishVoidCod: 'assets/art/p25/enemy/voidCod.png',
    mapGuixu: 'assets/art/p25/boss/mapGuixu.png',
    bossAbysseye: 'assets/art/p25/boss/boss_yuan_p1.png',
    bossAbysseye_p2: 'assets/art/p25/boss/boss_yuan_p2.png',
    p24Boss_abysseye: 'assets/art/p25/boss/boss_yuan_p1.png',
    p24Boss_abysseye_p2: 'assets/art/p25/boss/boss_yuan_p2.png',
    p24Ship_tidesong_s1: 'assets/art/p25/ship/ship_tidesong_s1.png',
    p24Ship_tidesong_s2: 'assets/art/p25/ship/ship_tidesong_s2.png',
    p24Ship_tidesong_s3: 'assets/art/p25/ship/ship_tidesong_s3.png',
    p24Ship_whalebone_s1: 'assets/art/p25/ship/ship_whalebone_s1.png',
    p24Ship_whalebone_s2: 'assets/art/p25/ship/ship_whalebone_s2.png',
    p24Ship_whalebone_s3: 'assets/art/p25/ship/ship_whalebone_s3.png',
};
export function p25ImagesReady(images) {
  if (!images || !images._imgs) return 0;
  let n = 0; for (const id of Object.keys(P25_IMG)) { const im = images._imgs[id]; if (im && im.__ready) n++; }
  return n;
}
let _p25ArtKick = false;
function installImages() {
  const origAll = Images.prototype.loadAll;
  Images.prototype.loadAll = function tiledLoadAll() {
    const r = origAll.apply(this, arguments);
    const kick = () => {
      try {
        const p = this.ensureArtPackage ? this.ensureArtPackage() : Promise.resolve(true);
        Promise.resolve(p).then(() => {
          for (const [id, src] of Object.entries(P25_IMG)) {
            if (!this._imgs[id] || !this._imgs[id].__ready) {
              try { delete this._imgs[id]; } catch (e) {  }
              this.load(id, src);
            }
          }
        });
      } catch (e) {  }
    };
    if (typeof setTimeout === 'function') setTimeout(kick, 60); else kick();
    _p25ArtKick = true;
    return r;
  };
}

// ── 音频：P25 16 个新音效 + 2 首氛围乐句全部用 WebAudio 合成，不新增音频文件 ──
export const P25_SFX = [
  'p25_hookCast', 'p25_hookLand', 'p25_vortexPulse', 'p25_vortexBurst', 'p25_brandFire', 'p25_brandHit', 'p25_brandMark', 'p25_execute',
  'p25_bell', 'p25_shipShield', 'p25_whaleVolley', 'p25_whaleHit', 'p25_refitPulse', 'p25_contractAccept', 'p25_contractReject', 'p25_discover',
];
export const P25_MUSIC = ['p25_music_guixu', 'p25_music_expedition'];
// 音色设计原则：低频为主、无锯齿/方波高频、起音柔和、长衰减；让“归墟”像深海压力而不是电子噪声。
const P25_SFX_GRAPH = {
  p25_hookCast: { throttle: 0.12, seq: [[130, 0.18, 'triangle', 0.085, 0, { slide: 0.72, attack: 0.012 }], [260, 0.14, 'triangle', 0.055, 0.01, { slide: 0.66, attack: 0.008 }], [420, 0.1, 'sine', 0.032, 0.02, { slide: 0.7 }]], noise: { dur: 0.16, gain: 0.055, freq: 720, type: 'bandpass', sweep: 1500, q: 1.0 } },
  p25_hookLand: { throttle: 0.09, seq: [[150, 0.16, 'triangle', 0.085, 0, { slide: 0.58, attack: 0.004 }], [92, 0.24, 'sine', 0.075, 0, { slide: 0.5 }], [240, 0.1, 'triangle', 0.03, 0.005, { slide: 0.66 }]], noise: { dur: 0.12, gain: 0.05, freq: 780, type: 'bandpass', sweep: 240, q: 1.0 } },
  p25_vortexPulse: { throttle: 0.25, seq: [[55, 0.55, 'sine', 0.05, 0, { attack: 0.16 }], [82.4, 0.45, 'sine', 0.02, 0.05, { attack: 0.14 }]], noise: { dur: 0.45, gain: 0.011, freq: 170, sweep: 90 } },
  p25_vortexBurst: { throttle: 0.2, seq: [[78, 0.5, 'sine', 0.095, 0, { slide: 0.42 }], [116, 0.34, 'triangle', 0.032, 0.01, { slide: 0.55 }], [164.8, 0.6, 'sine', 0.012, 0.06, { attack: 0.03 }]], noise: { dur: 0.42, gain: 0.045, freq: 260, sweep: 70 } },
  p25_brandFire: { throttle: 0.1, seq: [[260, 0.09, 'triangle', 0.075, 0, { slide: 0.6, attack: 0.003 }], [150, 0.11, 'sine', 0.06, 0.004, { slide: 0.68 }], [540, 0.045, 'triangle', 0.03, 0, { slide: 0.78 }]], noise: { dur: 0.075, gain: 0.05, freq: 1500, type: 'bandpass', sweep: 520, q: 1.0 } },
  p25_brandHit: { throttle: 0.09, seq: [[168, 0.08, 'triangle', 0.065, 0, { slide: 0.62, attack: 0.003 }], [110, 0.1, 'sine', 0.06, 0, { slide: 0.55 }], [330, 0.04, 'triangle', 0.024, 0, { slide: 0.75 }]], noise: { dur: 0.065, gain: 0.04, freq: 1050, type: 'bandpass', sweep: 360, q: 0.9 } },
  p25_brandMark: { throttle: 0.12, seq: [[293.66, 0.42, 'sine', 0.036, 0, { attack: 0.03 }], [440, 0.3, 'sine', 0.015, 0.03, { attack: 0.04 }], [146.83, 0.36, 'triangle', 0.022, 0, { attack: 0.04 }]] },
  p25_execute: { throttle: 0.14, seq: [[165, 0.28, 'triangle', 0.11, 0, { slide: 0.55, attack: 0.004 }], [82, 0.55, 'sine', 0.125, 0, { slide: 0.38 }], [247, 0.4, 'sine', 0.024, 0.01, { attack: 0.03 }]], noise: { dur: 0.3, gain: 0.07, freq: 800, type: 'bandpass', sweep: 180, q: 0.8 } },
  p25_bell: { throttle: 0.35, seq: [[146.83, 1.9, 'sine', 0.048, 0, { attack: 0.015 }], [147.7, 1.7, 'sine', 0.018, 0.004, { attack: 0.02 }], [220, 1.35, 'sine', 0.018, 0.02, { attack: 0.02 }], [293.7, 0.9, 'sine', 0.007, 0.03, { attack: 0.02 }]], noise: { dur: 0.5, gain: 0.006, freq: 420, sweep: 160 } },
  p25_shipShield: { throttle: 0.22, seq: [[98, 0.5, 'triangle', 0.028, 0, { attack: 0.07 }], [146.8, 0.46, 'sine', 0.017, 0.03, { attack: 0.08 }], [65, 0.25, 'sine', 0.028, 0, { attack: 0.03 }]], noise: { dur: 0.35, gain: 0.009, freq: 300, sweep: 180 } },
  p25_whaleVolley: { throttle: 0.2, seq: [[96, 0.36, 'triangle', 0.085, 0, { slide: 0.72, attack: 0.03 }], [145, 0.34, 'triangle', 0.045, 0.02, { slide: 0.66, attack: 0.05 }], [72, 0.45, 'sine', 0.07, 0, { slide: 1.3, attack: 0.06 }]], noise: { dur: 0.26, gain: 0.032, freq: 520, type: 'bandpass', sweep: 240, q: 0.9 } },
  p25_whaleHit: { throttle: 0.11, seq: [[132, 0.12, 'triangle', 0.075, 0, { slide: 0.62, attack: 0.004 }], [82, 0.22, 'sine', 0.085, 0, { slide: 0.58 }], [220, 0.08, 'triangle', 0.03, 0.005, { slide: 0.72 }]], noise: { dur: 0.09, gain: 0.055, freq: 920, type: 'bandpass', sweep: 300, q: 0.9 } },
  p25_refitPulse: { throttle: 0.1, seq: [[65, 0.2, 'sine', 0.024, 0, { slide: 0.8 }], [196, 0.32, 'sine', 0.018, 0.02, { attack: 0.04 }], [293.66, 0.36, 'sine', 0.011, 0.05, { attack: 0.05 }]] },
  p25_contractAccept: { throttle: 0.2, seq: [[110, 0.6, 'triangle', 0.026, 0, { attack: 0.04 }], [164.8, 0.9, 'sine', 0.035, 0.02, { attack: 0.03 }], [246.9, 0.7, 'sine', 0.014, 0.06, { attack: 0.05 }]] },
  p25_contractReject: { throttle: 0.18, seq: [[110, 0.2, 'triangle', 0.03, 0, { slide: 0.76 }], [65, 0.24, 'sine', 0.028, 0.05, { slide: 0.85 }]] },
  p25_discover: { throttle: 0.3, seq: [[164.8, 0.7, 'sine', 0.02, 0, { attack: 0.09 }], [220, 0.55, 'sine', 0.016, 0.05, { attack: 0.08 }], [329.6, 0.45, 'sine', 0.008, 0.1, { attack: 0.1 }], [110, 0.8, 'triangle', 0.015, 0, { attack: 0.12 }]] },
};
// 打击反馈专用：低中频拳感（128~190Hz） + 短促中频瞬态（380Hz/带通噪声），保证笔记本/手机小喇叭也能听到“打到肉”的反馈。
const HIT_IMPACTS = {
  normal: { throttle: 0.055, seq: [
    [190, 0.075, 'triangle', 0.18, 0, { slide: 0.62, attack: 0.004 }],
    [128, 0.10, 'sine', 0.22, 0, { slide: 0.55, attack: 0.003 }],
    [380, 0.035, 'triangle', 0.07, 0, { slide: 0.8 }],
  ], noise: { dur: 0.055, gain: 0.11, freq: 1400, type: 'bandpass', sweep: 420, q: 0.9 } },
  heavy: { throttle: 0.07, seq: [
    [150, 0.12, 'triangle', 0.23, 0, { slide: 0.55, attack: 0.004 }],
    [92, 0.16, 'sine', 0.26, 0, { slide: 0.5, attack: 0.004 }],
    [300, 0.05, 'triangle', 0.09, 0, { slide: 0.72 }],
  ], noise: { dur: 0.09, gain: 0.13, freq: 1000, type: 'bandpass', sweep: 260, q: 0.8 } },
  kill: { throttle: 0.065, seq: [
    [160, 0.10, 'triangle', 0.19, 0, { slide: 0.55, attack: 0.004 }],
    [96, 0.14, 'sine', 0.22, 0, { slide: 0.5, attack: 0.004 }],
    [520, 0.07, 'sine', 0.05, 0.01, { slide: 0.8 }],
  ], noise: { dur: 0.08, gain: 0.12, freq: 1100, type: 'bandpass', sweep: 300, q: 0.9 } },
};
// 两首深海氛围乐句：超低频持续音 + 缓慢心跳/龙骨脉冲 + 远钟，不用高频琶音。
const P25_PHRASES = {
  p25_music_guixu: {
    gap: 8.6,
    seq: [
      [36.71, 12.0, 'sine', 0.04, 0, { attack: 2.6 }],
      [55.0, 10.5, 'triangle', 0.02, 0.1, { attack: 2.8 }],
      [73.42, 9.0, 'sine', 0.016, 0.6, { attack: 2.2 }],
      [110.0, 7.0, 'sine', 0.008, 1.6, { attack: 3.0 }],
      [146.83, 5.4, 'sine', 0.018, 2.2, { attack: 0.5 }],
      [220.0, 4.0, 'sine', 0.011, 2.7, { attack: 0.7 }],
      [293.66, 3.2, 'sine', 0.007, 3.0, { attack: 0.9 }],
      [64.0, 0.3, 'sine', 0.045, 4.1, { slide: 0.55, attack: 0.02 }],
      [57.0, 0.28, 'sine', 0.03, 4.52, { slide: 0.6, attack: 0.02 }],
      [64.0, 0.3, 'sine', 0.036, 6.9, { slide: 0.55, attack: 0.02 }],
      [57.0, 0.28, 'sine', 0.024, 7.3, { slide: 0.6, attack: 0.02 }],
    ],
    noise: { dur: 7.2, gain: 0.015, freq: 85, type: 'lowpass', sweep: 48, delay: 0.3 },
  },
  p25_music_expedition: {
    gap: 7.4,
    seq: [
      [43.65, 11.0, 'sine', 0.04, 0, { attack: 2.0 }],
      [65.41, 9.6, 'triangle', 0.02, 0.12, { attack: 2.3 }],
      [87.31, 8.2, 'sine', 0.013, 0.8, { attack: 2.0 }],
      [98.0, 6.2, 'triangle', 0.013, 1.4, { attack: 2.6 }],
      [130.81, 4.8, 'sine', 0.013, 2.0, { attack: 1.8 }],
      [196.0, 3.6, 'sine', 0.007, 2.4, { attack: 1.6 }],
      [68.0, 0.55, 'sine', 0.052, 2.4, { slide: 0.45, attack: 0.025 }],
      [58.0, 0.42, 'sine', 0.034, 4.3, { slide: 0.55, attack: 0.025 }],
      [68.0, 0.55, 'sine', 0.042, 5.9, { slide: 0.45, attack: 0.025 }],
    ],
    noise: { dur: 6.4, gain: 0.013, freq: 95, type: 'lowpass', sweep: 52, delay: 0.2 },
  },
};
function p25SynthGraph(s, graph, isMusic, priority = false) {
  if (!s || !s.ok || !s.ctx || !s._tone) return false;
  if (s._bgPaused) return false;
  if (isMusic) { if (!s.musicOn) return false; }
  else if (!s.sfxOn || s.sfxVol <= 0.001) return false;
  try {
    // priority=true：打击冲击声不占用 sfx 声部配额，避免低画质 8 声部时被其他音效挤掉（用户反馈命中没声音）
    const base = isMusic ? { bus: s.musicGain } : (priority ? { bus: s.sfxGain } : { track: 'sfx' });
    for (const e of graph.seq || []) {
      const f = e[0], d = e[1], ty = e[2], g = e[3], del = e[4] || 0, extra = e[5] || {};
      s._tone(f, ty, d, g, { ...base, ...extra, delay: del });
    }
    if (graph.noise && s._noise) {
      const n = graph.noise;
      s._noise(n.dur, n.gain, n.freq, n.type || 'lowpass', { ...base, delay: n.delay || 0, sweep: n.sweep, q: n.q });
    }
    return true;
  } catch (e) { return false; }
}
function p25PlayPhrase(s, name) {
  const ph = P25_PHRASES[name]; if (!ph) return false;
  return p25SynthGraph(s, ph, true);
}
// P25 覆盖全局音频：新音效/音乐使用上述暗海合成；主混音加高频搁架衰减，压掉刺耳噪声；保护性节流防止叠音吵。
function installAudio() {
  const orig = Sound.prototype.play;
  const origUpdate = Sound.prototype.update;
  const GLOBAL_GAP = { hit: 0.09, kill: 0.08, xp: 0.06, ballistaHit: 0.1, ricochetHit: 0.09 };
  function p25EnsureTone(s) {
    if (!s || s._p25Tone || !s.ctx || !s.sfxGain || !s.master) return;
    try {
      const hs = s.ctx.createBiquadFilter();
      hs.type = 'highshelf'; hs.frequency.value = 3000; hs.gain.value = -6.5;
      s.sfxGain.disconnect(); s.sfxGain.connect(hs); hs.connect(s.master);
      s._p25Tone = hs;
    } catch (e) {  }
  }
  Sound.prototype.play = function p25Play(name, opts = {}) {
    if (this && this.ok) p25EnsureTone(this);
    // 打击音效回归：基础武器/旧武器的 hit 事件此前只剩 17ms 的极轻噪声，实战几乎听不见。
    // 这里统一替换为低中频“打到肉”的冲击声（普通/重击两档），每次命中都清晰可闻但不刺耳。
    if (name === 'hit') {
      if (!this.ok || this._bgPaused || !this.sfxOn || this.sfxVol <= 0.001) return;
      const o = opts || {};
      const heavy = o.target === 'boss' || o.target === 'elite' || !!o.crit;
      const key = heavy ? 'heavy' : 'normal';
      const graph = HIT_IMPACTS[key];
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      const last = this._p25ImpactLast || (this._p25ImpactLast = {});
      if (last[key] != null && now - last[key] < graph.throttle) return;
      last[key] = now;
      const played = p25SynthGraph(this, graph, false, true);
      if (played) { this._p25HitSfx = (this._p25HitSfx || 0) + 1; this._p25LastCue = { name: 'p25_impact_' + key, at: Date.now() }; }
      return;
    }
    if (name === 'kill') {
      if (!this.ok || this._bgPaused || !this.sfxOn || this.sfxVol <= 0.001) return;
      const graph = HIT_IMPACTS.kill;
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      const last = this._p25ImpactLast || (this._p25ImpactLast = {});
      if (last.kill != null && now - last.kill < graph.throttle) return;
      last.kill = now;
      const played = p25SynthGraph(this, graph, false, true);
      if (played) { this._p25KillSfx = (this._p25KillSfx || 0) + 1; this._p25LastCue = { name: 'p25_impact_kill', at: Date.now() }; }
      return;
    }
    if (typeof name === 'string' && name.indexOf('p25_') === 0) {
      if (P25_PHRASES[name]) {
        if (!this.ok || this._bgPaused || !this.musicOn) return;
        this._p25Music = name; this._p25MusicT = P25_PHRASES[name].gap;
        p25PlayPhrase(this, name);
        return;
      }
      const graph = P25_SFX_GRAPH[name];
      if (graph) {
        if (!this.ok || this._bgPaused || !this.sfxOn || this.sfxVol <= 0.001) return;
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
        const last = this._p25SfxLast || (this._p25SfxLast = {});
        if (last[name] != null && now - last[name] < (graph.throttle || 0.08)) return;
        last[name] = now;
        p25SynthGraph(this, graph, false);
        this._p25LastCue = { name, at: Date.now() };
        return;
      }
    }
    try {
      if (typeof name === 'string' && GLOBAL_GAP[name] && this.ok) {
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
        const gl = this._p25GlobalLast || (this._p25GlobalLast = {});
        if (gl[name] != null && now - gl[name] < GLOBAL_GAP[name]) return;
        gl[name] = now;
      }
    } catch (e) {  }
    return orig.apply(this, arguments);
  };
  Sound.prototype.update = function p25SoundUpdate(dt, state) {
    const r = origUpdate.apply(this, arguments);
    try {
      const inGame = state && (state.scene || 'game') === 'game';
      const tgt = this._p25Music ? (inGame ? 0.46 : 0.72) : 1;
      const k = Math.min(1, (dt || 0.016) * 1.6);
      this._p25MusicDuck = (this._p25MusicDuck == null ? 1 : this._p25MusicDuck) + (tgt - this._p25MusicDuck) * k;
      if (this._p25MusicDuck < 0.999) {
        for (const key in this._layer || {}) {
          try { if (this._layer[key]) this._layer[key].gain.value *= this._p25MusicDuck; } catch (e) {  }
        }
        try { if (this.stormGain) this.stormGain.gain.value *= 0.55 + 0.45 * this._p25MusicDuck; } catch (e) {  }
        try { if (this.ambGain) this.ambGain.gain.value *= 0.8 + 0.2 * this._p25MusicDuck; } catch (e) {  }
      }
    } catch (e) {  }
    return r;
  };
}
export function p25AudioUpdate(game, dt) {
  const s = game && game.sound; if (!s || !s.ok) return;
  const style = (game.mapGen && game.mapGen.map && game.mapGen.map.styleId) || game._worldStyle || '';
  const modeId = p25ModeId(game);
  const want = (modeId === 'expedition' || game._p25Exp || modeId === 'coop_kraken') ? 'p25_music_expedition'
    : (style === 'guixu' ? 'p25_music_guixu' : null);
  if (s._p25Music !== want) { s._p25Music = want; s._p25MusicT = 0.8; }
  if (!want) return;
  if (!s.musicOn || s._bgPaused) return;
  s._p25MusicT = (s._p25MusicT || 0) - (dt || 0);
  if (s._p25MusicT <= 0) {
    s._p25MusicT = P25_PHRASES[want].gap;
    p25PlayPhrase(s, want);
  }
}
// ── 存档/海图/船坞解锁 ──
function ensureGuixuRegion(ws) {
  try {
    const d = ws.data;
    if (!d.regions) d.regions = {};
    if (!d.regions.guixu) d.regions.guixu = { state: 'unknown', progress: 0, cleared: false, boss: false, firstClear: false, clears: 0 };
    const g = d.regions.guixu;
    let any = false;
    for (const id of ['lagoon', 'strait', 'abyss', 'vortex', 'isles']) {
      const r = d.regions[id];
      if (r && r.cleared) { any = true; break; }
    }
    if (any && g.state === 'unknown') g.state = 'located';
  } catch (e) {  }
}
// 屏幕稳定：用户反馈命中时屏幕一抽一抽（相机抖动/冲击/缩放脉冲叠加）。P25 全程关闭相机抖动与 punch，
// 打击反馈只落在敌人闪白、局部命中环、伤害数字与冲击音上，画面不抽动。
function installStableCamera() {
  if (Game.prototype._p25StableCam) return;
  Game.prototype._p25StableCam = true;
  const calm = (cam) => {
    if (!cam) return;
    cam.shake = 0; cam.kickX = 0; cam.kickY = 0; cam.punchK = 0;
  };
  const origUpdate = Game.prototype.update;
  Game.prototype.update = function p25StableCamUpdate(dt) {
    const r = origUpdate.apply(this, arguments);
    const cam = this.camera;
    if (cam) {
      if (!cam._p25Calm) {
        cam._p25Calm = true;
        cam.addShake = function () { return this; };
        cam.addKick = function () { return this; };
        cam.punch = function () { return this; };
      }
      calm(cam);
    }
    return r;
  };
}
function installWorldSave() {
  const origReload = WorldSave.prototype.reload;
  WorldSave.prototype.reload = function p25Reload() {
    const r = origReload.apply(this, arguments);
    ensureGuixuRegion(this);
    return r;
  };
  const origLaunch = WorldSave.prototype.isLaunchable;
  WorldSave.prototype.isLaunchable = function p25Launchable(id) {
    ensureGuixuRegion(this);
    if (id === 'guixu') {
      const r = this.region('guixu');
      if (!r || r.state === 'unknown') return false;
      for (const k of ['lagoon', 'strait', 'abyss', 'vortex', 'isles']) { const o = this.region(k); if (o && o.cleared) return true; }
      return origLaunch.call(this, id);
    }
    return origLaunch.call(this, id);
  };
}
function installMenuAndShips() {
  Ship.prototype._shipKind = function p25ShipKind() {
    if (this.shipId === 'ship_tidesong') return 'tidesong';
    if (this.shipId === 'ship_whalebone') return 'whalebone';
    return this.shipType || 'sail';
  };
  const origShipRender = Ship.prototype.render;
  Ship.prototype.render = function p25ShipRender(ctx, cam, time = 0, images = null, rig = null) {
    const sid = this.shipId;
    if (sid !== 'ship_tidesong' && sid !== 'ship_whalebone') return origShipRender.apply(this, arguments);
    const key = sid === 'ship_tidesong' ? 'tidesong' : 'whalebone';
    const topIm = images && images.get && images.get(`p27ShipTop_${key}`);
    if (topIm && topIm.width) return origShipRender.apply(this, arguments);
    const im = images && images.get && images.get(`p24Ship_${key}_s${Math.max(1, Math.min(3, this.stage | 0 || 1))}`);
    if (!im || !im.width) return origShipRender.apply(this, arguments);
    const px = this.x - cam.x + (this.renderOffX || 0), py = this.y - cam.y + (this.heave || 0);
    ctx.save();
    ctx.translate(px, py);
    if (this.hitShake > 0) ctx.translate(Math.sin(time * 40) * 2.2 * this.hitShake, 0);
    ctx.rotate(this.angle + Math.PI / 2);
    const stv = Math.max(1, Math.min(3, this.stage | 0 || 1));
    const sz = 146 * (0.92 + 0.10 * (stv - 1));
    ctx.globalAlpha = this.cloaked ? 0.55 : 1;
    if (this.invincible > 0) ctx.globalAlpha *= 0.72 + 0.28 * Math.abs(Math.sin(time * 18));
    ctx.drawImage(im, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
    return true;
  };
  const origRoster = Menu.prototype._buildShipRoster;
  Menu.prototype._buildShipRoster = function p25Roster() {
    const list = origRoster.apply(this, arguments);
    for (const s of list) {
      if (s.id === 'ship_tidesong' || s.id === 'ship_whalebone') {
        s.owned = p25ShipOwned(s.id, this); s.selectable = s.owned;
        s.unlock = p25ShipUnlock(s.id).condition;
      }
    }
    return list;
  };
  const origUnlockInfo = Menu.prototype._shipUnlockInfo;
  Menu.prototype._shipUnlockInfo = function p25UnlockInfo(ship) {
    if (ship && (ship.id === 'ship_tidesong' || ship.id === 'ship_whalebone')) {
      const u = p25ShipUnlock(ship.id); const pr = p25Progress(this);
      return { condition: u.condition, progress: `${pr.allWins}/${u.key} 胜`, owned: pr.allWins >= u.key };
    }
    return origUnlockInfo.apply(this, arguments);
  };
  // 安装两艘新船后刷新已构造的菜单对象（若菜单已存在）
  const origOpenPrep = Menu.prototype.openPrep;
  Menu.prototype.openPrep = function p25OpenPrep() {
    try {
      if (this.modes && !this.modes.some((m) => m.id === 'expedition')) this.modes.push({ id: 'expedition', name: '远征 · 三图连航', desc: '三张海图连成一夜 · 营地补给与存档', locked: false, difficulty: '远征' }, { id: 'coop_kraken', name: '双人海王试炼', desc: '双人同屏 · 六王连战', locked: false, difficulty: '合作' });
      if (this.ships && this.ships.length < CONFIG.ships.length) {
        this.ships = CONFIG.ships.map((s) => ({ id: s.id, name: s.name, desc: s.desc, feature: s.feature || s.desc, locked: false, art: s.art || 'shipMainHull', mark: s.mark || s.id, blueprint: s.blueprint || null }));
      }
      this._shipRosterCache = null;
    } catch (e) {  }
    return origOpenPrep.apply(this, arguments);
  };
  const origInstall = ContractGame.prototype._installModes;
  ContractGame.prototype._installModes = function p25InstallModes() {
    const r = origInstall.apply(this, arguments);
    const modes = this.menu && this.menu.modes; if (!Array.isArray(modes)) return r;
    const add = (m) => { if (!modes.some((x) => x.id === m.id)) modes.push(m); };
    add({ id: 'expedition', name: '远征 · 三图连航', desc: '三图连航 · 营地补给与存档', locked: false, difficulty: '远征' });
    add({ id: 'coop_kraken', name: '双人海王试炼', desc: '双人同屏 · 六王连战', locked: false, difficulty: '合作' });
    return r;
  };
  // ── 模式面板：B「长夜灯下」大卡滑动窗口（不再密铺原小字列表） ──
  function p25RoundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y); ctx.closePath();
  }
  function p25ClipText(ctx, text, maxW) {
    let t = String(text == null ? '' : text);
    if (maxW <= 8) return '';
    if (ctx.measureText(t).width <= maxW) return t;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }
  function p25ModeEmblem(ctx, id, cx, cy, s, hot) {
    const key = String(id || '');
    ctx.save();
    const r = s * 0.46;
    const g = ctx.createRadialGradient(cx, cy - s * 0.1, 2, cx, cy, r);
    g.addColorStop(0, hot ? 'rgba(52,70,78,0.98)' : 'rgba(34,48,58,0.98)');
    g.addColorStop(1, 'rgba(7,13,20,0.98)');
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TWO_PI); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 1.4; ctx.strokeStyle = hot ? 'rgba(240,202,138,0.95)' : 'rgba(206,172,116,0.5)'; ctx.stroke();
    ctx.translate(cx, cy); const u = s / 64; ctx.scale(u, u);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const col = hot ? '#f4d9a3' : '#d9b77e';
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.4;
    ctx.shadowColor = 'rgba(232,186,112,0.38)'; ctx.shadowBlur = 5;
    if (key.includes('no_supply')) {
      ctx.beginPath(); ctx.rect(-14, -9, 28, 23); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-14, -9); ctx.lineTo(14, 14); ctx.moveTo(14, -9); ctx.lineTo(-14, 14); ctx.stroke();
      ctx.strokeStyle = '#e58c70'; ctx.beginPath(); ctx.moveTo(-21, -20); ctx.lineTo(21, 20); ctx.stroke();
    } else if (key.includes('bare_hull')) {
      ctx.beginPath(); ctx.moveTo(-15, -13); ctx.lineTo(0, -19); ctx.lineTo(15, -13); ctx.lineTo(13, 6); ctx.quadraticCurveTo(0, 20, -13, 6); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3, -17); ctx.lineTo(-3, -4); ctx.lineTo(4, 1); ctx.lineTo(-2, 11); ctx.stroke();
    } else if (key === 'boss_rush') {
      ctx.beginPath(); ctx.moveTo(-13, -14); ctx.lineTo(-9, -23); ctx.lineTo(-4, -17); ctx.lineTo(0, -25); ctx.lineTo(4, -17); ctx.lineTo(9, -23); ctx.lineTo(13, -14); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 2, 11.5, 0, TWO_PI); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-5, 11); ctx.lineTo(-5, 16); ctx.moveTo(0, 11); ctx.lineTo(0, 17); ctx.moveTo(5, 11); ctx.lineTo(5, 16); ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(8,15,22,1)';
      ctx.beginPath(); ctx.arc(-4.4, 0, 2.4, 0, TWO_PI); ctx.fill(); ctx.beginPath(); ctx.arc(4.4, 0, 2.4, 0, TWO_PI); ctx.fill();
    } else if (key === 'daily_tide') {
      ctx.beginPath(); ctx.arc(0, -7, 12, 0.55, Math.PI * 2 - 0.55 + Math.PI * 0.0, false); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-19, 15); ctx.quadraticCurveTo(-12, 10, -5, 15); ctx.quadraticCurveTo(2, 20, 9, 15); ctx.quadraticCurveTo(14, 11, 19, 15); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-14, 22); ctx.quadraticCurveTo(-8, 18, -2, 22); ctx.quadraticCurveTo(4, 26, 10, 22); ctx.stroke();
    } else if (key === 'endless') {
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.bezierCurveTo(-8, -10, -22, -8, -20, 3);
      ctx.bezierCurveTo(-18, 13, -7, 10, 0, 2);
      ctx.bezierCurveTo(7, -6, 18, -9, 20, 1);
      ctx.bezierCurveTo(22, 12, 8, 13, 0, 2);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 2, 2.2, 0, TWO_PI); ctx.fill();
    } else if (key === 'expedition') {
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(-14, 10); ctx.quadraticCurveTo(-3, -18, 0, -9); ctx.quadraticCurveTo(7, -12, 13, 7); ctx.stroke();
      ctx.setLineDash([]);
      for (const [nx, ny, nr] of [[-14, 10, 3.6], [0, -10, 4.2], [13, 7, 3.6]]) { ctx.beginPath(); ctx.arc(nx, ny, nr, 0, TWO_PI); ctx.fill(); }
      ctx.beginPath(); ctx.moveTo(13, 7); ctx.lineTo(8, 6); ctx.moveTo(13, 7); ctx.lineTo(11, 2); ctx.stroke();
    } else if (key === 'coop_kraken') {
      ctx.beginPath(); ctx.moveTo(-11, -16); ctx.lineTo(-7, -24); ctx.lineTo(-2, -19); ctx.lineTo(0, -26); ctx.lineTo(2, -19); ctx.lineTo(7, -24); ctx.lineTo(11, -16); ctx.closePath(); ctx.fill();
      for (const ox of [-11, 0, 11]) {
        ctx.beginPath(); ctx.moveTo(ox, -11); ctx.quadraticCurveTo(ox - 4, 3, ox + 1, 9); ctx.quadraticCurveTo(ox + 5, 15, ox - 1, 20); ctx.quadraticCurveTo(ox - 7, 24, ox - 9, 18); ctx.stroke();
      }
    } else if (key === 'coop') {
      ctx.beginPath(); ctx.moveTo(-12, -12); ctx.lineTo(-6, 6); ctx.lineTo(-19, 6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(10, -16); ctx.lineTo(18, 6); ctx.lineTo(2, 6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-21, 11); ctx.quadraticCurveTo(0, 18, 21, 11); ctx.lineTo(16, 19); ctx.quadraticCurveTo(0, 24, -16, 19); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-18, -2); ctx.quadraticCurveTo(0, 5, 18, -2); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(-17, 11); ctx.quadraticCurveTo(0, 18, 17, 11); ctx.lineTo(13, 18); ctx.quadraticCurveTo(0, 23, -13, 18); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 11); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(2, -18); ctx.lineTo(15, 4); ctx.lineTo(2, 4); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-2, -12); ctx.lineTo(-12, 4); ctx.lineTo(-2, 4); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-21, 24); ctx.quadraticCurveTo(-14, 20, -7, 24); ctx.quadraticCurveTo(0, 28, 7, 24); ctx.quadraticCurveTo(14, 20, 21, 24); ctx.stroke();
    }
    ctx.restore();
  }
  function p25ModeRuleOf(menu, m) {
    if (!m) return '';
    if (m.id === 'expedition') return '三图连航 · 营地三选一补给 · 每段可存档续航';
    if (m.id === 'coop_kraken') return '双人同屏 · 六王连战 · 斩后回血并三选一强化';
    try { return (menu && typeof menu._modeRuleFoot === 'function' && menu._modeRuleFoot(m)) || ''; } catch (e) { return ''; }
  }
  function p25EnsureP25Modes(m) {
    if (!m || !Array.isArray(m.modes)) return;
    const add = (x) => { if (!m.modes.some((y) => y.id === x.id)) m.modes.push(x); };
    add({ id: 'expedition', name: '远征 · 三图连航', desc: '三图连航 · 营地补给与存档', locked: false, difficulty: '远征' });
    add({ id: 'coop_kraken', name: '双人海王试炼', desc: '双人同屏 · 六王连战', locked: false, difficulty: '合作' });
  }
  function p25ModeItemsOf(m) {
    p25EnsureP25Modes(m);
    const items = [{ i: -1, m: m._storyModeItem() }];
    for (const v of m._visibleModes()) items.push({ i: v.i, m: v.m });
    return items;
  }
  function p25ModeTapAt(m, x, y) {
    const p = m._modePanel; if (!p) return null;
    const close = m._modeClose;
    if (close && x >= close.x - 6 && x <= close.x + close.w + 6 && y >= close.y - 6 && y <= close.y + close.h + 6) {
      m.showModes = false; m._modesFromPrep = false; return null;
    }
    const inPanel = x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
    if (!inPanel) { m.showModes = false; m._modesFromPrep = false; return null; }
    const items = m._p25AllItems || [];
    let selIdx = items.findIndex((it) => it.i === m.selectedMode); if (selIdx < 0) selIdx = 0;
    const go = m._p25ModeGo;
    const launch = (it) => {
      if (!it || !it.m) return null;
      if (it.m.locked) { m._unlockToast = { text: `未解锁 · ${it.m.name}`, t: 2.8, age: 0 }; return null; }
      m.selectedMode = it.i; m._normalizeMode();
      m.showModes = false;
      if (m._modesFromPrep) { m._modesFromPrep = false; return null; }
      m.openPrep({ from: 'mode' });
      return null;
    };
    if (go && hitRect(go, x, y)) return launch(items[selIdx]);
    const v = m._modeView;
    const sb = m._p25ScrollBar;
    if (sb && x >= sb.x - 12 && x <= sb.x + sb.w + 14 && y >= sb.y && y <= sb.y + sb.h) {
      const t = clamp((y - sb.y - sb.thumbH / 2) / Math.max(1, sb.h - sb.thumbH), 0, 1);
      m._modeScroll = Math.round(t * m._modeScrollMax); m._layoutModes(); return null;
    }
    if (v && x >= v.x && x <= v.x + v.w + 6 && y >= v.y && y <= v.y + v.h) {
      const rows = m._modeRows || [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]; const cy = Math.max(r.y, v.y), ch = Math.min(r.y + r.h, v.y + v.h);
        if (y < cy || y > ch || x < r.x || x > r.x + r.w) continue;
        const it = items[i]; if (!it || !it.m) continue;
        if (it.m.locked) { m._unlockToast = { text: `未解锁 · ${it.m.name}`, t: 2.8, age: 0 }; return null; }
        const already = m.selectedMode === it.i;
        m.selectedMode = it.i; m._normalizeMode();
        if (already) return launch(it);
        if (r.y < v.y) m._modeScroll = clamp(m._modeScroll + (r.y - v.y - 6), 0, m._modeScrollMax);
        else if (r.y + r.h > v.y + v.h) m._modeScroll = clamp(m._modeScroll + (r.y + r.h - (v.y + v.h) + 6), 0, m._modeScrollMax);
        m._layoutModes();
        return null;
      }
    }
    return null;
  }
  const origLayoutModes = Menu.prototype._layoutModes;
  Menu.prototype._layoutModes = function p25LayoutModes() {
    const items = p25ModeItemsOf(this);
    this._p25AllItems = items;
    this._p25ModeCustom = true;
    const w = this.w, h = this.h, portrait = w < 700 || this._portrait;
    const compact = h < 560;
    const pw = Math.min(w - 20, portrait ? Math.min(520, w - 12) : 760);
    const ph = Math.min(h - 16, portrait ? 840 : 668);
    const px = (w - pw) / 2, py = (h - ph) / 2;
    const pad = portrait ? 20 : 28;
    const headH = compact ? 84 : (portrait ? 116 : 120);
    const footH = compact ? 70 : (portrait ? 114 : 102);
    this._modeHeadH = headH;
    this._modePanel = { x: px, y: py, w: pw, h: ph };
    this._modeClose = { x: px + pw - 62, y: py + 16, w: 42, h: 42 };
    const viewTop = py + headH;
    const footTop = py + ph - footH;
    const viewH = Math.max(96, footTop - viewTop - 10);
    const viewX = px + pad, viewW = pw - pad * 2 - 14;
    const cardH = compact ? 94 : (portrait ? 122 : 118);
    const gap = compact ? 10 : 12;
    const step = cardH + gap;
    const totalH = items.length * step - gap;
    const maxScroll = Math.max(0, totalH - viewH);
    const scroll = clamp(this._modeScroll | 0, 0, maxScroll);
    this._modeScroll = scroll; this._modeScrollMax = maxScroll; this._modeRowH = step;
    this._modeCardH = cardH;
    this._modeView = { x: viewX, y: viewTop, w: viewW, h: viewH };
    const rows = new Array(items.length);
    for (let i = 0; i < items.length; i++) rows[i] = { x: viewX, y: viewTop + i * step - scroll, w: viewW, h: cardH };
    this._modeRows = rows;
    this._modeFoot = { x: viewX, y: footTop, w: viewW, h: footH - 8 };
    const bw = portrait ? 142 : 176, bh = compact ? 40 : 48;
    this._p25ModeGo = { x: px + pw - pad - bw, y: footTop + (footH - bh) / 2 + (compact ? 4 : 2), w: bw, h: bh };
    const trackH = viewH - 4;
    const thumbH = Math.max(30, Math.round(trackH * viewH / Math.max(1, totalH)));
    const thumbY = maxScroll > 0 ? 2 + (trackH - thumbH) * (scroll / maxScroll) : 2;
    this._p25ScrollBar = { x: px + pw - 10, y: viewTop, w: 4, h: trackH, thumbY, thumbH };
  };
  const origModeTap = Menu.prototype._modeTap;
  Menu.prototype._modeTap = function p25ModeTap(x, y) {
    if (!this._p25ModeCustom) return typeof origModeTap === 'function' ? origModeTap.apply(this, arguments) : null;
    // 指针事件流（含拖动判定）由 pointerup 统一处理，避免拖卡误触点击
    if (performance.now() - (this._p25PointerSeen || 0) < 500) return null;
    return p25ModeTapAt(this, x, y);
  };
  // 鼠标/触摸拖动滑动 + 滚轮 + 点选/双击/启航
  if (typeof window !== 'undefined' && window.addEventListener) {
    let p25ModeDrag = null;
    const toGame = (g, e) => {
      const cv = g && g.canvas; if (!cv || !cv.getBoundingClientRect) return null;
      const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return null;
      return { x: (e.clientX - r.left) / r.width * (g.viewW || cv.width), y: (e.clientY - r.top) / r.height * (g.viewH || cv.height) };
    };
    const activeModeView = (e) => {
      const g = window.__game, m = g && g.menu;
      const hub = window.__P25 && window.__P25.ui && window.__P25.ui.state && window.__P25.ui.state.hub && window.__P25.ui.state.hub.open;
      if (hub || !m || !m.showModes || !m._p25ModeCustom) return null;
      const pt = toGame(g, e); if (!pt) return null;
      return { g, m, pt };
    };
    window.addEventListener('pointerdown', (e) => {
      try {
        const a = activeModeView(e); if (!a) return;
        const m = a.m, pt = a.pt, v = m._modeView;
        if (!v || pt.x < v.x - 12 || pt.x > m._modePanel.x + m._modePanel.w || pt.y < v.y - 4 || pt.y > v.y + v.h + 4) return;
        p25ModeDrag = { m, pid: e.pointerId, y0: pt.y, s0: m._modeScroll, moved: false, lastPt: pt };
        m._p25PointerSeen = performance.now();
        try { if (a.g.canvas && a.g.canvas.style) a.g.canvas.style.touchAction = 'none'; } catch (err) {  }
      } catch (err) {  }
    }, { passive: true });
    window.addEventListener('pointermove', (e) => {
      try {
        if (!p25ModeDrag || e.pointerId !== p25ModeDrag.pid) return;
        const g = window.__game, m = p25ModeDrag.m;
        if (!m || !m.showModes) { p25ModeDrag = null; return; }
        const pt = toGame(g, e); if (!pt) return;
        p25ModeDrag.lastPt = pt;
        const dy = p25ModeDrag.y0 - pt.y;
        if (!p25ModeDrag.moved && Math.abs(dy) > 6) p25ModeDrag.moved = true;
        if (p25ModeDrag.moved) {
          m._modeScroll = clamp(Math.round(p25ModeDrag.s0 + dy), 0, m._modeScrollMax);
          m._p25PointerSeen = performance.now();
          m._layoutModes();
          if (e.cancelable) e.preventDefault();
        }
      } catch (err) {  }
    }, { passive: false });
    const endDrag = (e) => {
      try {
        if (!p25ModeDrag || (e && e.pointerId != null && e.pointerId !== p25ModeDrag.pid)) return;
        const d = p25ModeDrag; p25ModeDrag = null;
        const m = d.m; if (!m) return;
        m._p25PointerSeen = performance.now();
        if (d.moved) { m._p25ModeDragSuppress = performance.now() + 320; return; }
        if (e && e.type === 'pointercancel') return;
        const pt = d.lastPt; if (pt) p25ModeTapAt(m, pt.x, pt.y);
      } catch (err) {  }
    };
    window.addEventListener('pointerup', endDrag, { passive: true });
    window.addEventListener('pointercancel', endDrag, { passive: true });
    window.addEventListener('wheel', (e) => {
      try {
        const g = window.__game; const m = g && g.menu;
        const hubOpen = window.__P25 && window.__P25.ui && window.__P25.ui.state && window.__P25.ui.state.hub && window.__P25.ui.state.hub.open;
        if (hubOpen || !m || !m.showModes || !m._p25ModeCustom || !m._modeScrollMax) return;
        const raw = Math.abs(e.deltaY) < 40 ? e.deltaY : Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120);
        const next = clamp(Math.round((m._modeScroll | 0) + raw), 0, m._modeScrollMax);
        if (next !== m._modeScroll) { m._modeScroll = next; m._layoutModes(); if (e.preventDefault) e.preventDefault(); }
      } catch (err) {  }
    }, { passive: false });
  }
  const origRenderModes = Menu.prototype._renderModes;
  Menu.prototype._renderModes = function p25RenderModes(ctx) {
    if (!this._p25ModeCustom || !this._p25AllItems) return origRenderModes.apply(this, arguments);
    const w = this.w, h = this.h;
    const p = this._modePanel; if (!p) return;
    const items = this._p25AllItems;
    const portrait = w < 700 || this._portrait;
    const compact = h < 560;
    const pad = portrait ? 20 : 28;
    const v = this._modeView;
    const headH = this._modeHeadH || 120;
    ctx.save();
    ctx.fillStyle = 'rgba(3,7,12,0.84)'; ctx.fillRect(0, 0, w, h);
    InkCard(ctx, p, { cut: 14, fill: C.ink2, stroke: 'rgba(214,176,110,0.58)', innerLine: true, nails: true });
    // 标题区
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(226,180,106,0.9)';
    ctx.font = `700 ${compact ? 9 : 10.5}px ${FONT.body}`;
    ctx.fillText('选 择 航 程', p.x + pad, p.y + (compact ? 22 : 30));
    ctx.fillStyle = '#efe4cf';
    ctx.font = `700 ${compact ? 24 : (portrait ? 28 : 31)}px ${FONT.display}`;
    ctx.fillText('选择航程', p.x + pad, p.y + (compact ? 50 : 64));
    ctx.fillStyle = 'rgba(214,204,184,0.72)';
    ctx.font = `${compact ? 9.5 : 11.5}px ${FONT.body}`;
    ctx.fillText('点卡片展开 · 再次点击或按右下角启航 · 滚轮 / 拖动滑动', p.x + pad, p.y + (compact ? 69 : 89));
    // 标题右：页码与关闭
    const visRows = (this._modeRows || []).filter((r) => r.y + r.h > v.y && r.y < v.y + v.h);
    const firstIdx = visRows.length ? Math.max(0, (this._modeRows || []).indexOf(visRows[0])) : 0;
    const lastIdx = visRows.length ? (this._modeRows || []).indexOf(visRows[visRows.length - 1]) : 0;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(226,180,106,0.82)';
    ctx.font = `600 ${compact ? 9.5 : 11}px ${FONT.body}`;
    ctx.fillText(`${firstIdx + 1}–${lastIdx + 1} / 共 ${items.length} 项`, p.x + p.w - pad - (compact ? 42 : 48), p.y + (compact ? 30 : 36));
    const cl = this._modeClose;
    ctx.save();
    ctx.strokeStyle = 'rgba(226,196,140,0.85)'; ctx.lineWidth = 1.4; ctx.fillStyle = 'rgba(10,18,26,0.85)';
    ctx.beginPath(); ctx.arc(cl.x + cl.w / 2, cl.y + cl.h / 2, Math.min(cl.w, cl.h) / 2 - 1, 0, TWO_PI); ctx.fill(); ctx.stroke();
    const cx = cl.x + cl.w / 2, cy = cl.y + cl.h / 2, xr = 7;
    ctx.beginPath(); ctx.moveTo(cx - xr, cy - xr); ctx.lineTo(cx + xr, cy + xr); ctx.moveTo(cx + xr, cy - xr); ctx.lineTo(cx - xr, cy + xr); ctx.stroke();
    ctx.restore();
    // 顶部分隔线
    ctx.strokeStyle = 'rgba(214,176,110,0.2)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(p.x + pad, v.y - 10); ctx.lineTo(p.x + p.w - pad, v.y - 10); ctx.stroke();
    // 卡片视口
    ctx.save();
    ctx.beginPath(); ctx.rect(v.x - 4, v.y, v.w + 12, v.h); ctx.clip();
    for (let i = 0; i < items.length; i++) {
      const r = this._modeRows[i]; if (!r) continue;
      if (r.y + r.h < v.y - 6 || r.y > v.y + v.h + 6) continue;
      const it = items[i], m = it.m || {};
      const cur = it.i === this.selectedMode;
      const card = { x: r.x, y: r.y, w: r.w, h: r.h };
      // 卡片底
      const grad = ctx.createLinearGradient(card.x, card.y, card.x + card.w, card.y + card.h);
      grad.addColorStop(0, cur ? 'rgba(34,52,62,0.98)' : 'rgba(15,25,35,0.97)');
      grad.addColorStop(1, cur ? 'rgba(18,30,40,0.98)' : 'rgba(9,16,24,0.97)');
      p25RoundRect(ctx, card.x, card.y, card.w, card.h, 10);
      ctx.fillStyle = grad; ctx.fill();
      ctx.lineWidth = cur ? 2 : 1.1;
      ctx.strokeStyle = cur ? 'rgba(232,186,112,0.95)' : 'rgba(130,165,182,0.32)';
      ctx.stroke();
      if (cur) {
        ctx.save(); p25RoundRect(ctx, card.x, card.y, card.w, card.h, 10); ctx.clip();
        ctx.fillStyle = 'rgba(232,186,112,0.95)'; ctx.fillRect(card.x, card.y, 4, card.h);
        ctx.restore();
      }
      const ic = compact ? 50 : (portrait ? 60 : 66);
      const ix = card.x + (compact ? 12 : 18), iy = card.y + (card.h - ic) / 2;
      try { p25ModeEmblem(ctx, m.id, ix + ic / 2, iy + ic / 2, ic, cur); } catch (e) {  }
      const textX = ix + ic + (compact ? 14 : 20);
      // 难度标签
      const diff = m.difficulty || '标准';
      ctx.font = `700 ${compact ? 9 : 10.5}px ${FONT.body}`;
      const tw = Math.ceil(ctx.measureText(diff).width) + 16;
      const tagX = card.x + card.w - 16 - tw, tagY = card.y + (compact ? 10 : 14), tagH = compact ? 19 : 22;
      const diffColor = (diff === '极难' || diff === '困难') ? '#e28b6b' : (diff === '合作' ? '#8fc0d2' : '#e3b56d');
      p25RoundRect(ctx, tagX, tagY, tw, tagH, 5);
      ctx.fillStyle = 'rgba(8,14,20,0.78)'; ctx.fill();
      ctx.strokeStyle = diffColor.replace(')', ',0.55)').replace('rgb', 'rgba');
      ctx.strokeStyle = diffColor; ctx.globalAlpha = 0.55; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = diffColor; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${compact ? 9 : 10}px ${FONT.body}`;
      ctx.fillText(diff, tagX + tw / 2, tagY + tagH / 2 + 0.5);
      // 名称
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = cur ? '#fff2d8' : '#ebe2d0';
      ctx.font = `700 ${compact ? 18 : (portrait ? 21 : 23)}px ${FONT.display}`;
      const nameY = card.y + (compact ? 30 : 39);
      ctx.fillText(p25ClipText(ctx, m.name || '', card.x + card.w - 16 - tw - 12 - textX), textX, nameY);
      // 描述
      ctx.fillStyle = 'rgba(212,216,210,0.8)';
      ctx.font = `${compact ? 9.5 : 11.5}px ${FONT.body}`;
      const descY = nameY + (compact ? 17 : 21);
      const descTxt = m.desc || p25ModeRuleOf(this, m);
      ctx.fillText(p25ClipText(ctx, descTxt, card.x + card.w - 20 - textX), textX, descY);
      // 记录 / 解锁条件
      let best = ''; let cond = '';
      try { best = this._modeBestText(m) || ''; } catch (e) { best = ''; }
      try { cond = typeof this._modeCondText === 'function' ? (this._modeCondText(m) || '') : ''; } catch (e) { cond = ''; }
      ctx.fillStyle = cur ? 'rgba(238,206,150,0.92)' : 'rgba(158,174,178,0.72)';
      ctx.font = `${compact ? 9 : 10.5}px ${FONT.body}`;
      const metaY = descY + (compact ? 16 : 20);
      const metaTxt = best && cond ? `${best} · ${cond}` : (best || cond);
      ctx.fillText(p25ClipText(ctx, metaTxt, card.x + card.w - 20 - textX), textX, metaY);
    }
    ctx.restore();
    // 滚动条
    const sb = this._p25ScrollBar;
    if (sb) {
      p25RoundRect(ctx, sb.x, sb.y, sb.w, sb.h, 2); ctx.fillStyle = 'rgba(150,172,182,0.2)'; ctx.fill();
      if (this._modeScrollMax > 0) { p25RoundRect(ctx, sb.x, sb.y + sb.thumbY, sb.w, sb.thumbH, 2); ctx.fillStyle = 'rgba(232,186,112,0.9)'; ctx.fill(); }
    }
    // 底栏：当前选中条目摘要 + 启航按钮
    const footTop = p.y + p.h - (compact ? 70 : (portrait ? 114 : 102));
    ctx.strokeStyle = 'rgba(214,176,110,0.24)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(p.x + pad, footTop); ctx.lineTo(p.x + p.w - pad, footTop); ctx.stroke();
    let selIdx = items.findIndex((it) => it.i === this.selectedMode); if (selIdx < 0) selIdx = 0;
    const selM = (items[selIdx] && items[selIdx].m) || {};
    const go = this._p25ModeGo;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f0dfbd';
    ctx.font = `700 ${compact ? 14 : (portrait ? 17 : 19)}px ${FONT.display}`;
    const footTextW = (go ? go.x : p.x + p.w - pad) - (p.x + pad) - 14;
    const nameBase = footTop + (compact ? 26 : 34);
    ctx.fillText(p25ClipText(ctx, selM.name || '单人清图', footTextW), p.x + pad, nameBase);
    ctx.fillStyle = 'rgba(198,204,196,0.75)';
    ctx.font = `${compact ? 9.5 : 11.5}px ${FONT.body}`;
    const footRule = p25ModeRuleOf(this, selM);
    ctx.fillText(p25ClipText(ctx, footRule, footTextW), p.x + pad, nameBase + (compact ? 17 : 23));
    if (go) {
      const gg = ctx.createLinearGradient(go.x, go.y, go.x + go.w, go.y + go.h);
      gg.addColorStop(0, '#ecc684'); gg.addColorStop(1, '#c9924f');
      p25RoundRect(ctx, go.x, go.y, go.w, go.h, 8); ctx.fillStyle = gg; ctx.fill();
      ctx.strokeStyle = 'rgba(255,236,200,0.55)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#101c26'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${compact ? 14 : 16}px ${FONT.display}`;
      ctx.fillText(this._modesFromPrep ? '选用航程 →' : '启航 →', go.x + go.w / 2, go.y + go.h / 2 + 1);
    }
    ctx.restore();
  };
  // 模式行图标：给 expedition / coop_kraken 补一个简洁符号
  const origIcon = Menu.prototype._modeIcon;
  if (typeof origIcon === 'function') {
    Menu.prototype._modeIcon = function p25ModeIcon(ctx, id, cx, cy, s, color) {
      if (id === 'expedition' || id === 'coop_kraken') {
        ctx.save(); ctx.strokeStyle = color || '#e8d8b8'; ctx.fillStyle = color || '#e8d8b8'; ctx.lineWidth = Math.max(1.4, s * 0.08);
        const r = s * 0.36;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, TWO_PI); ctx.stroke();
        if (id === 'expedition') { for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * TWO_PI / 3; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, s * 0.08, 0, TWO_PI); ctx.fill(); } }
        else { ctx.beginPath(); ctx.moveTo(cx - r * 0.5, cy + r * 0.4); ctx.lineTo(cx, cy - r * 0.55); ctx.lineTo(cx + r * 0.5, cy + r * 0.4); ctx.stroke(); }
        ctx.restore(); return;
      }
      return origIcon.apply(this, arguments);
    };
  }
}
function hitRect(r, x, y) { return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

// ── 战斗状态辅助 ──
export function p25GameState(g) {
  if (!g._p25s) g._p25s = { t: 0, seen: {}, tips: [], rings: [], zones: [], bolts: [], waves: [], discQueue: [], discQueued: {}, discActive: null, injSeq: 0, hits: 0, kills: 0, perf: { frames: 0, sumDt: 0, peaks: [] } };
  return g._p25s;
}
function mapStyleOf(g) { return (g.mapGen && g.mapGen.map && g.mapGen.map.styleId) || g._worldStyle || (g.mode && g.mode.id === 'coop_kraken' ? 'guixu' : 'lagoon'); }
export function p25ModeId(g) {
  if (g._p25ModeOverride) return g._p25ModeOverride;
  const mm = g.menu && g.menu.modes && g.menu.modes[g.menu.selectedMode];
  if (mm && mm.id) return mm.id;
  const m = g.mode && g.mode.id;
  if (m) return m;
  return 'solo';
}
function spawnDamage(g, p, f, dmg, src, opts = {}) {
  if (!f || f.dead) return false;
  let mult = 1;
  if (opts.execute && f.hp / Math.max(1, f.maxHp || f.hp) <= 0.35) mult *= 99;
  if (f.p25MarkT > 0) mult *= opts.markedMul || 1.25;
  if (f.p25MirrorCharges > 0) { mult *= 0.65; }
  let real = Math.max(1, Math.round(dmg * mult));
  f.hp -= real; f.hitFlash = 1;
  if (!opts.silent) g._p25s.hits = (g._p25s.hits || 0) + 1;
  const ev = g.events || (g.events = []);
  if (f.hp <= 0) {
    f.dead = true;
    ev.push({ type: 'kill', x: f.x, y: f.y, score: 1, playerId: p.id, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: real, src: src || 'p25' });
    g._p25s.kills = (g._p25s.kills || 0) + 1;
    p25OnFishKilled(g, p, f);
    return true;
  }
  ev.push({ type: 'hit', x: f.x, y: f.y, damage: real, src: src || 'p25', playerId: p.id });
  return false;
}
export function p25NearestFish(g, x, y, range) {
  const fs = g.fishSchool && g.fishSchool.fishes; if (!fs) return null;
  let best = null, bd = range || 1e9;
  for (const f of fs) { if (!f || f.dead || f.spawnGrace > 0) continue; const d = hyp(f.x - x, f.y - y); if (d < bd) { bd = d; best = f; } }
  return best;
}
function fishInRadius(g, x, y, r, fn) {
  const fs = g.fishSchool && g.fishSchool.fishes; if (!fs) return;
  const r2 = r * r;
  for (const f of fs) {
    if (!f || f.dead || f.spawnGrace > 0) continue;
    const dx = f.x - x, dy = f.y - y; if (dx * dx + dy * dy <= r2 + (f.r || 14) * (f.r || 14)) fn(f, dx, dy);
  }
}

// 新 10 遗物效果（在 _useItem 后由原函数/包装调用；每次拾取触发一次）
export function p25UseItem(g, p, kind, item) {
  if (!P25_ITEMS.includes(kind)) return false;
  const s = p.ship; const sx = s.x, sy = s.y;
  const st = p25GameState(g);
  if (!st.rings) st.rings = []; if (!st.zones) st.zones = [];
  switch (kind) {
    case 'abyssLantern': // 归墟灯：灯域 +30%，8 秒内灼烧近身敌鱼
      p.p25LightBoost = { t: 8, r: 1.3 }; p25PulseDamage(g, p, 150, 28, { slow: 0.7, color: '#ffd98e', src: 'abyssLantern' });
      p.p25Floater && p.p25Floater('归墟灯 · 灯域扩张'); break;
    case 'chainHook': // 连锁锚镖：朝最近 3 条鱼各射一锚，命中牵引
      { const fs = (g.fishSchool && g.fishSchool.fishes) || [];
        const sorted = fs.filter((f) => f && !f.dead).sort((a, b) => hyp(a.x - sx, a.y - sy) - hyp(b.x - sx, b.y - sy)).slice(0, 3);
        for (const f of sorted) { if (!f.p25Anchors) f.p25Anchors = []; f.p25Anchors.push({ x: sx, y: sy, t: 1.6 }); spawnDamage(g, p, f, 26, 'chainHook'); }
        p25PulseDamage(g, p, 110, 12, { color: '#9fd8ea', src: 'chainHook' });
      } break;
    case 'mirrorTide': // 镜潮盘：复制下一次命中为小范围镜像波
      p.p25MirrorTide = { charges: 4, t: 10 }; break;
    case 'whalesiphon': // 鲸息囊：回复 18% 最大船体，周围鱼减速
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.18);
      fishInRadius(g, sx, sy, 170, (f) => { f.slowT = Math.max(f.slowT || 0, 2.0); f.p25SiphonT = 2.0; });
      p25Ring(g, sx, sy, 170, '#9fd8ea', 0.9); break;
    case 'inkCloud': // 墨潮囊：墨云致盲——范围内敌鱼失去索敌并大幅减速
      fishInRadius(g, sx, sy, 165, (f) => { f.slowT = Math.max(f.slowT || 0, 2.4); f.p25InkBlind = 2.4; spawnDamage(g, p, f, 16, 'inkCloud'); });
      p25Ring(g, sx, sy, 165, '#46506e', 1.1); break;
    case 'boneTrap': // 骨刺陷阱：在船后布置 3 个骨刺圈
      for (let i = 0; i < 3; i++) { const a = s.angle + Math.PI + (i - 1) * 0.55; p25AddZone(g, p, { type: 'bone', x: sx + Math.cos(a) * 80, y: sy + Math.sin(a) * 80, r: 54, t: 8, tick: 0.5, dmg: 14, color: '#e0d8b8' }); }
      break;
    case 'starCompass': // 星痕罗盘：锁定最近 BOSS/精英，8 秒内对其伤害 +30%
      { const fs = (g.fishSchool && g.fishSchool.fishes) || [];
        const tgt = fs.filter((f) => f && !f.dead).sort((a, b) => ((b.elite || b.boss ? 1000 : 0) - (a.elite || a.boss ? 1000 : 0)) || (hyp(a.x - sx, a.y - sy) - hyp(b.x - sx, b.y - sy)))[0];
        if (tgt) { tgt.p25StarMark = 8; p.weapons.compass = Math.max(p.weapons.compass || 0, 1); }
        if (g.boss && g.boss.active) g.boss.p25StarMark = 8;
      } break;
    case 'tideCrown': // 潮汐王冠：最大船体 +8%，并获得 6 秒护盾
      s.maxHp = Math.round(s.maxHp * 1.08); s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.08); s.invincible = Math.max(s.invincible || 0, 1.2);
      p.p25CrownT = 6; p25PulseDamage(g, p, 120, 22, { color: '#8fe8ff', src: 'tideCrown' }); break;
    case 'frostPearl': // 霜珠：冻结 110 范围内敌鱼 2.2 秒（BOSS 改为减速 45%）
      fishInRadius(g, sx, sy, 130, (f) => { if (f.boss) { f.slowT = Math.max(f.slowT || 0, 3); } else { f.freezeT = Math.max(f.freezeT || 0, 2.2); f.slowT = Math.max(f.slowT || 0, 2.2); } spawnDamage(g, p, f, 18, 'frostPearl'); });
      p25Ring(g, sx, sy, 130, '#a8e6ff', 1.0); break;
    case 'echoBell': // 回声螺：释放 2 次延迟回声圈
      p25AddZone(g, p, { type: 'echo', x: sx, y: sy, r: 140, t: 1.8, tick: 0.9, dmg: 26, color: '#ffd98e' });
      p25AddZone(g, p, { type: 'echo', x: sx, y: sy, r: 180, t: 3.0, tick: 0.9, dmg: 30, color: '#ffd98e' }); break;
    default: return false;
  }
  g.sound && g.sound.play && g.sound.play('p25_refitPulse');
  try { g.audio && g.audio.play && g.audio.play('item'); } catch (e) {  }
  return true;
}
export function p25PulseDamage(g, p, radius, dmg, opts = {}) {
  const s = p.ship; const color = opts.color || '#ffd98e';
  fishInRadius(g, s.x, s.y, radius, (f) => {
    spawnDamage(g, p, f, dmg, opts.src || 'p25Pulse');
    if (opts.slow) f.slowT = Math.max(f.slowT || 0, opts.slow);
    if (opts.knock) { const m = hyp(f.x - s.x, f.y - s.y) || 1; f.kx = (f.kx || 0) + (f.x - s.x) / m * opts.knock; f.ky = (f.ky || 0) + (f.y - s.y) / m * opts.knock; }
  });
  p25Ring(g, s.x, s.y, radius, color, 0.55);
}
const _p25Rings = [];
export function p25Ring(g, x, y, r, color = '#ffd98e', life = 0.5, extra = {}) {
  const st = p25GameState(g);
  if (!st.rings) st.rings = [];
  if (st.rings.length > 42) st.rings.shift();
  st.rings.push({ x, y, r0: extra.inner || r * 0.35, r1: r, color, t: 0, life, width: extra.width || 2.2, fill: extra.fill || 0 });
}
export function p25AddZone(g, p, z) {
  const st = p25GameState(g);
  if (!st.zones) st.zones = [];
  if (st.zones.length > 28) st.zones.shift();
  st.zones.push({ tickT: 0, pid: p.id, ...z });
}
function p25OnFishKilled(g, p, f) {
  if (f.kind === 'voidCod') { p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * 0.025); }
  if (f.p25Heart) {
    p25Ring(g, f.x, f.y, 95, '#6fc8d8', 0.6);
    fishInRadius(g, f.x, f.y, 95, (o) => { if (o !== f) { o.p25HasteT = 2.4; spawnDamage(g, p, o, 10, 'tideHeart'); } });
  }
  if (f.p25SplitDone == null && f.p25Mimic) { f.p25SplitDone = 1; }
}

// 船体新规则 + 舰装效果 + 遗物/区域持续效果：每帧在 Game.update 之后调用
export function p25UpdatePlayer(g, p, dt) {
  const s = p.ship; if (!s) return;
  const st = p25GameState(g);
  if (!st.rings) st.rings = [];
  if (!st.zones) st.zones = [];
  if (!st.bolts) st.bolts = [];
  if (!st.pulses) st.pulses = [];
  if (!p.p25) p.p25 = { t: 0, bellT: 0, volT: 0, trail: [], oilT: 0, bellCd: 0, echoT: 0, foamCd: 0, hookT: 0, whist: 0 };
  const ps = p.p25;
  ps.t += dt;
  const equipped = p.p25Refits || [];
  const has = (id) => equipped.includes(id);
  const hpr = s.hp / Math.max(1, s.maxHp);
  // 词缀/敌人状态：减速、锚链、热潮、镜面、霜环
  const fs = (g.fishSchool && g.fishSchool.fishes) || [];
  // 更新敌人自定义状态
  for (const f of fs) {
    if (!f || f.dead) continue;
    if (f.p25Anchors && f.p25Anchors.length) {
      for (let i = f.p25Anchors.length - 1; i >= 0; i--) {
        const a = f.p25Anchors[i]; a.t -= dt;
        if (a.t <= 0) { f.p25Anchors.splice(i, 1); continue; }
        const dx = a.x - f.x, dy = a.y - f.y, d = hyp(dx, dy) || 1;
        if (d > 44) { const sp = Math.min(d, 220 * dt); f.x += dx / d * sp; f.y += dy / d * sp; }
      }
    }
    if (f.p25MarkT > 0) f.p25MarkT -= dt;
    if (f.p25StarMark > 0) f.p25StarMark -= dt;
    if (f.p25MirrorCharges > 0) f.p25MirrorT = (f.p25MirrorT || 0) - dt;
    if (f.p25FrostCd > 0) f.p25FrostCd -= dt;
    if (f.p25FrostCd <= 0 && f.p25FrostPulse) { const px = f.p25LastHitX, py = f.p25LastHitY; }
    if (f.p25Mimic && !f.p25Revealed) { /* 拟态保持普通外观，受击时 reveal */ }
    if (f.p25InkBlind > 0) f.p25InkBlind -= dt;
    if (f.p25HasteT > 0) f.p25HasteT -= dt;
    if (f.freezeT > 0) { f.freezeT -= dt; f.slowT = Math.max(f.slowT || 0, 0.2); f.frozen = f.freezeT > 0 ? 1 : 0; } else if (f.frozen) { f.frozen = 0; }
    if (f.p25ZapT > 0) { f.p25ZapT -= dt; if (f.p25ZapT <= 0) { p25Ring(g, f.x, f.y, 86, '#ffe066', 0.3); } }
  }
  // 角色：潮鸣号 / 鲸骨号 船规
  if (s.shipId === 'ship_tidesong') {
    ps.bellT += dt;
    if (ps.bellT >= 10) {
      ps.bellT = 0;
      p25Ring(g, s.x, s.y, 130, '#9fd8ea', 0.7);
      fishInRadius(g, s.x, s.y, 130, (f) => { const dx = s.x - f.x, dy = s.y - f.y, d = hyp(dx, dy) || 1; const k = Math.min(1, 120 * dt * 2.2); f.x += dx / d * Math.min(d, 70); f.y += dy / d * Math.min(d, 70); spawnDamage(g, p, f, 10, 'tidesong_bell'); });
      s.invincible = Math.max(s.invincible || 0, 0.75); p.p25ShieldT = 0.75;
      g.sound && g.sound.play && g.sound.play('p25_bell');
      p25AddZone(g, p, { type: 'shield', x: s.x, y: s.y, r: 34, t: 0.75, follow: true, color: '#9fd8ea' });
    }
  } else if (s.shipId === 'ship_whalebone') {
    ps.volT += dt;
    if (ps.volT >= 8) {
      ps.volT = 0; p25Ring(g, s.x, s.y, 60, '#e0d8b8', 0.3);
      for (let i = -1; i <= 1; i++) p25AddBolt(g, p, s.angle + i * 0.14, 24, 1, '#e0d8b8', 'whalebone');
      g.sound && g.sound.play && g.sound.play('p25_whaleVolley');
    }
  }
  // 舰装效果
  const trail = ps.trail;
  for (let i = trail.length - 1; i >= 0; i--) { trail[i].t -= dt; if (trail[i].t <= 0) trail.splice(i, 1); }
  if (has('trailLantern') && ps.t % 0.2 < dt) {
    trail.push({ x: s.x, y: s.y, t: 3, r: 30 });
    if (trail.length > 16) trail.shift();
  }
  if (has('trailLantern')) {
    for (const tr of trail) fishInRadius(g, tr.x, tr.y, tr.r + 16, (f) => spawnDamage(g, p, f, 8 * dt, 'trailLantern', { silent: true }));
  }
  if (has('graveBell')) {
    ps.bellCd = Math.max(0, ps.bellCd - dt);
    if (hpr < 0.35 && ps.bellCd <= 0) {
      ps.bellCd = 40; g.sound && g.sound.play && g.sound.play('p25_bell'); p25Ring(g, s.x, s.y, 150, '#ffd98e', 0.8);
      fishInRadius(g, s.x, s.y, 150, (f) => { const dx = f.x - s.x, dy = f.y - s.y, d = hyp(dx, dy) || 1; f.kx = (f.kx || 0) + dx / d * 160; f.ky = (f.ky || 0) + dy / d * 160; f.fearT = 2.2; spawnDamage(g, p, f, 24, 'graveBell'); });
    }
  }
  if (has('oilCask')) {
    ps.oilT += dt;
    if (ps.oilT >= 11) { ps.oilT = 0; p25AddZone(g, p, { type: 'oil', x: s.x - Math.cos(s.angle) * 46, y: s.y - Math.sin(s.angle) * 46, r: 58, t: 5, tick: 0.5, dmg: 5, slow: 0.35, color: '#5d6b52' }); }
  }
  if (has('foamAnchor')) {
    ps.foamCd = Math.max(0, ps.foamCd - dt);
    if (ps.foamCd <= 0) {
      let hit = false;
      fishInRadius(g, s.x, s.y, 58, (f) => {
        if (f.spawnGrace > 0) return; hit = true;
        const dx = f.x - s.x, dy = f.y - s.y, d = hyp(dx, dy) || 1; f.kx = (f.kx || 0) + dx / d * 150; f.ky = (f.ky || 0) + dy / d * 150;
        spawnDamage(g, p, f, has('ramHorn') ? 18 : 14, 'foamAnchor');
      });
      if (hit) { ps.foamCd = has('icebreakerKeel') ? 1.2 : 1.6; p25Ring(g, s.x, s.y, 62, '#cfe8ee', 0.25); }
    }
  }
  if (has('echoShell')) {
    ps.echoT += dt;
    if (ps.echoT >= 8.5) { ps.echoT = 0; p25PulseDamage(g, p, 105, 20, { slow: 0.25, color: '#b8d8e8', src: 'echoShell' }); g.sound && g.sound.play && g.sound.play('p25_refitPulse'); }
  }
  if (has('lanternMirror')) {
    ps.lampT = (ps.lampT || 0) + dt;
    if (ps.lampT >= 6) { ps.lampT = 0; p25PulseDamage(g, p, 118, 16, { slow: 0.3, color: '#ffd98e', src: 'lanternMirror' }); }
  }
  if (has('fisherNet')) {
    ps.netT = (ps.netT || 0) + dt;
    if (ps.netT >= 12) { ps.netT = 0; const nx = s.x + Math.cos(s.angle) * 74, ny = s.y + Math.sin(s.angle) * 74; p25Ring(g, nx, ny, 95, '#b8d0c8', 0.6); fishInRadius(g, nx, ny, 95, (f) => { if (!f.boss) f.freezeT = Math.max(f.freezeT || 0, 2); spawnDamage(g, p, f, 12, 'fisherNet'); }); }
  }
  if (has('tidesongBell')) {
    ps.tdBellT = (ps.tdBellT || 0) + dt;
    if (ps.tdBellT >= 9) { ps.tdBellT = 0; g.sound && g.sound.play && g.sound.play('p25_bell'); p25Ring(g, s.x, s.y, 125, '#9fd8ea', 0.7); fishInRadius(g, s.x, s.y, 125, (f) => { const dx = s.x - f.x, dy = s.y - f.y, d = hyp(dx, dy) || 1; f.x += dx / d * Math.min(d, 85); f.y += dy / d * Math.min(d, 85); spawnDamage(g, p, f, 14, 'tidesongBell'); }); s.invincible = Math.max(s.invincible || 0, 0.75); p.p25ShieldT = 0.75; }
  }
  if (has('whaleboneSpine')) {
    ps.wbT = (ps.wbT || 0) + dt;
    if (ps.wbT >= 7) { ps.wbT = 0; g.sound && g.sound.play && g.sound.play('p25_whaleVolley'); for (let i = -1; i <= 1; i++) p25AddBolt(g, p, s.angle + i * 0.12, 24, 1, '#e8dcc0', 'whaleboneSpine'); }
  }
  // 潮汐契约持续效应
  const board = (g.contracts || g.contractBoard); const acc = board && board.accepted;
  if (acc && acc.size) {
    ps.contractT = (ps.contractT || 0) + dt;
    if (acc.has('tideTax') && ps.contractT >= 22) { ps.contractT = 0; const cut = s.maxHp * 0.04; if (s.hp > 1) s.hp = Math.max(1, s.hp - cut); p25Ring(g, s.x, s.y, 70, '#7fc8d8', 0.5); }
    if (acc.has('saltPact') && ps.contractT >= 18) { ps.contractT = 0; s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.03); }
  }
  // 玩家自身计时状态
  if (p.p25LightBoost) { p.p25LightBoost.t -= dt; if (p.p25LightBoost.t <= 0) p.p25LightBoost = null; }
  if (p.p25MirrorTide) { p.p25MirrorTide.t -= dt; if (p.p25MirrorTide.t <= 0) p.p25MirrorTide = null; }
  if (p.p25CrownT > 0) { p.p25CrownT -= dt; s.invincible = Math.max(s.invincible || 0, 0.1); }
  if (p.p25ShieldT > 0) p.p25ShieldT -= dt;
  // 新武器组件 tick
  if (p.tidehook && p.tidehook.update) p.tidehook.update(dt);
  if (p.tidebrand && p.tidebrand.update) p.tidebrand.update(dt);
  // P25 周期区域伤害
  for (let i = st.zones.length - 1; i >= 0; i--) {
    const z = st.zones[i]; z.t -= dt;
    if (z.follow) { z.x = s.x; z.y = s.y; }
    z.tickT -= dt;
    if (z.tickT <= 0) {
      z.tickT = z.tick || 0.6;
      if (z.type === 'oil') fishInRadius(g, z.x, z.y, z.r, (f) => { f.slowT = Math.max(f.slowT || 0, 0.6); if (f.p25OilSlow !== z) { f.p25OilSlow = z; } spawnDamage(g, p, f, z.dmg || 5, 'oilCask'); });
      else if (z.type === 'bone') { p25Ring(g, z.x, z.y, z.r, z.color, 0.3); fishInRadius(g, z.x, z.y, z.r, (f) => spawnDamage(g, p, f, z.dmg || 14, 'boneTrap')); }
      else if (z.type === 'echo') { p25Ring(g, z.x, z.y, z.r, z.color, 0.5); fishInRadius(g, z.x, z.y, z.r, (f) => spawnDamage(g, p, f, z.dmg || 26, 'echoBell')); }
      else if (z.type === 'vortex') {
        p25Ring(g, z.x, z.y, z.r, z.color || '#93b8ff', 0.4, { width: 2.4 });
        fishInRadius(g, z.x, z.y, z.r, (f) => { const dx = z.x - f.x, dy = z.y - f.y, d = hyp(dx, dy) || 1; f.x += dx / d * Math.min(d, z.pull || 30); f.y += dy / d * Math.min(d, z.pull || 30); spawnDamage(g, p, f, z.dmg || 8, 'tidehook'); });
        if (z.evolved) for (const f of fs) if (f && !f.dead && hyp(f.x - z.x, f.y - z.y) < z.r) f.p25MarkT = Math.max(f.p25MarkT || 0, 2);
      } else if (z.type === 'vortexBurst') {
        p25Ring(g, z.x, z.y, z.r, '#93b8ff', 0.55, { width: 3 }); fishInRadius(g, z.x, z.y, z.r, (f) => spawnDamage(g, p, f, z.dmg || 26, 'evolveTidehook'));
      }
    }
    if (z.t <= 0) {
      if (z.type === 'vortex' && z.evolved) {
        for (let k = 0; k < 6; k++) p25AddBolt(g, p, k * TWO_PI / 6 + 0.3, 28, 1, '#93b8ff', 'evolveTidehook', z.x, z.y);
        p25Ring(g, z.x, z.y, 100, '#93b8ff', 0.7); g.sound && g.sound.play && g.sound.play('p25_vortexBurst');
      }
      st.zones.splice(i, 1);
    }
  }
  // 区域音效节奏
  if (acc && acc.has('twinMoon')) { /* xp handled in _gainXp wrapper */ }
  if (acc && acc.has('blindOath')) { /* spawn/speed handled in tunePhase wrapper */ }
}
// 投射物（骨矢、潮刃、镜像波）统一由 p25UpdateProjectiles 推进
export function p25AddBolt(g, p, ang, dmg, pierce = 1, color = '#e8dcc0', src = 'bolt', x, y) {
  const st = p25GameState(g); if (!st.bolts) st.bolts = [];
  const s = p.ship;
  st.bolts.push({ x: x == null ? s.x + Math.cos(ang) * 22 : x, y: y == null ? s.y + Math.sin(ang) * 22 : y, vx: Math.cos(ang) * 560, vy: Math.sin(ang) * 560, dmg, pierce, color, src, pid: p.id, t: 1.4, hit: [] });
}
function p25UpdateProjectiles(g, p, dt) {
  const st = p25GameState(g); if (!st.bolts) st.bolts = [];
  for (let i = st.bolts.length - 1; i >= 0; i--) {
    const b = st.bolts[i]; b.t -= dt; if (b.t <= 0) { st.bolts.splice(i, 1); continue; }
    const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
    let hit = false;
    fishInRadius(g, nx, ny, 22, (f) => {
      if (hit && b.pierce <= 0) return; if (b.hit.includes(f)) return;
      b.hit.push(f); spawnDamage(g, p, f, b.dmg, b.src); b.pierce--;
      if (b.pierce < 0) hit = true;
    });
    if (hit) { p25Ring(g, nx, ny, 26, b.color, 0.2); st.bolts.splice(i, 1); continue; }
    b.x = nx; b.y = ny;
    if (b.x < 0 || b.y < 0 || b.x > g.mapGen.map.width || b.y > g.mapGen.map.height) st.bolts.splice(i, 1);
  }
}
export function p25UpdateZonesAndFx(g, dt) {
  const st = p25GameState(g);
  if (!st.rings) st.rings = [];
  for (let i = st.rings.length - 1; i >= 0; i--) { st.rings[i].t += dt; if (st.rings[i].t >= st.rings[i].life) st.rings.splice(i, 1); }
  // 非玩家投影（镜像波）
  if (st.waves && st.waves.length) {
    for (let i = st.waves.length - 1; i >= 0; i--) { const w = st.waves[i]; w.t += dt; if (w.t >= w.life) st.waves.splice(i, 1); }
  }
}
// 遗物镜像潮：每次玩家新武器命中时复制一圈小镜像波
export function p25OnHitExtra(g, p, x, y) {
  if (p.p25MirrorTide && p.p25MirrorTide.charges > 0) {
    p.p25MirrorTide.charges--; const st = p25GameState(g); if (!st.waves) st.waves = [];
    st.waves.push({ x, y, r0: 10, r1: 60, t: 0, life: 0.35, color: '#c8e0ff' });
    fishInRadius(g, x, y, 58, (f) => spawnDamage(g, p, f, 14, 'mirrorTide'));
  }
}

export const P25_HIT_IMPACTS = HIT_IMPACTS;
export { P25_IMG, ensureGuixuRegion, installImages, installAudio, installStableCamera, installWorldSave, installMenuAndShips, hitRect, mapStyleOf, readJson, writeJson, REFIT_KEY, PROG_KEY, EXP_KEY };