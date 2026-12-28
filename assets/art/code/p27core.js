// P27 子包核心：美术注入、音频合成、新船渲染、海图/Boss 生态映射、全解锁试玩入口。
import { CONFIG } from '../../../js/config.js';
import { Images } from '../../../js/images.js';
import { Sound } from '../../../js/audio.js';
import { Ship } from '../../../js/ship.js';
import { Menu } from '../../../js/menu.js';
import { WorldSave } from '../../../js/worldsave.js';
import { MapGen } from '../../../js/mapgen.js';
import { readStored } from '../../../js/storage.js';
import { P27_ART } from './p27art.js';
import { P27_REGIONS, P27_SHIPS } from './p27data.js';

const TAU = Math.PI * 2;

export function p27RegionOf(g) {
  if (!g) return null;
  let r = g._p27Region || g._worldRegion;
  if (r && P27_REGIONS.includes(r)) return r;
  try {
    const b = g.fishSchool && g.fishSchool.biome;
    if (b === 'mirror' || b === 'ember') return b;
    const mb = g.mapGen && g.mapGen.map && g.mapGen.map.p27Style;
    if (mb === 'mirror' || mb === 'ember') return mb;
  } catch (e) {  }
  return null;
}

// ── P27 成品 PNG 资源表（分包 assets/art/p27）：新船、新敌鱼、精英、Boss、环境物件 ──
// P27 成品 PNG 资源表（分包 assets/art/p27）：显式路径，便于包体引用审计
const P27_PNG = {};
P27_PNG['p24Ship_mirrorship_s1'] = 'assets/art/p27/ship/ship_mirrorship_s1.png';
P27_PNG['p24Ship_mirrorship_s2'] = 'assets/art/p27/ship/ship_mirrorship_s2.png';
P27_PNG['p24Ship_mirrorship_s3'] = 'assets/art/p27/ship/ship_mirrorship_s3.png';
P27_PNG['p24Ship_embership_s1'] = 'assets/art/p27/ship/ship_embership_s1.png';
P27_PNG['p24Ship_embership_s2'] = 'assets/art/p27/ship/ship_embership_s2.png';
P27_PNG['p24Ship_embership_s3'] = 'assets/art/p27/ship/ship_embership_s3.png';
P27_PNG['p27ShipTop_sail'] = 'assets/art/p27/ship_top/ship_sail_top_s1.png';
P27_PNG['p27ShipTop_ram'] = 'assets/art/p27/ship_top/ship_ram_top_s1.png';
P27_PNG['p27ShipTop_lantern'] = 'assets/art/p27/ship_top/ship_lantern_top_s1.png';
P27_PNG['p27ShipTop_icebreaker'] = 'assets/art/p27/ship_top/ship_icebreaker_top_s1.png';
P27_PNG['p27ShipTop_fisher'] = 'assets/art/p27/ship_top/ship_fisher_top_s1.png';
P27_PNG['p27ShipTop_mirrorship'] = 'assets/art/p27/ship_top/ship_mirrorship_top_s1.png';
P27_PNG['p27ShipTop_embership'] = 'assets/art/p27/ship_top/ship_embership_top_s1.png';
P27_PNG['p27ShipTop_tidesong'] = 'assets/art/p25/ship/ship_tidesong_s1.png';
P27_PNG['p27ShipTop_whalebone'] = 'assets/art/p25/ship/ship_whalebone_s1.png';
P27_PNG['p27Fish_twinEcho'] = 'assets/art/p27/enemy/twinEcho.png';
P27_PNG['p27Fish_prismRay'] = 'assets/art/p27/enemy/prismRay.png';
P27_PNG['p27Fish_mirrorShell'] = 'assets/art/p27/enemy/mirrorShell.png';
P27_PNG['p27Fish_echoFish'] = 'assets/art/p27/enemy/echoFish.png';
P27_PNG['p27Fish_zoneAnchor'] = 'assets/art/p27/enemy/zoneAnchor.png';
P27_PNG['p27Fish_mirrorDart'] = 'assets/art/p27/enemy/mirrorDart.png';
P27_PNG['p27Fish_oilSac'] = 'assets/art/p27/enemy/oilSac.png';
P27_PNG['p27Fish_lavaShell'] = 'assets/art/p27/enemy/lavaShell.png';
P27_PNG['p27Fish_steamWisp'] = 'assets/art/p27/enemy/steamWisp.png';
P27_PNG['p27Fish_ventGuard'] = 'assets/art/p27/enemy/ventGuard.png';
P27_PNG['p27Fish_fuseEel'] = 'assets/art/p27/enemy/fuseEel.png';
P27_PNG['p27Fish_slagRoller'] = 'assets/art/p27/enemy/slagRoller.png';
P27_PNG['p27Elite_mirrorPriest'] = 'assets/art/p27/enemy/mirrorPriest.png';
P27_PNG['p27Elite_mirrorHunter'] = 'assets/art/p27/enemy/mirrorHunter.png';
P27_PNG['p27Elite_forgeWarden'] = 'assets/art/p27/enemy/forgeWarden.png';
P27_PNG['p27Elite_emberRay'] = 'assets/art/p27/enemy/emberRay.png';
P27_PNG['p24Boss_mirror'] = 'assets/art/p27/boss/boss_mirror.png';
P27_PNG['p24Boss_mirror_p2'] = 'assets/art/p27/boss/boss_mirror.png';
P27_PNG['p24Boss_ember'] = 'assets/art/p27/boss/boss_ember.png';
P27_PNG['p24Boss_ember_p2'] = 'assets/art/p27/boss/boss_ember.png';
P27_PNG['p27Env_reef'] = 'assets/art/p27/enemy/reefCrystal.png';
P27_PNG['p27Env_vent'] = 'assets/art/p27/env/env_vent.png';
P27_PNG['p27Env_oil'] = 'assets/art/p27/env/env_oil.png';
P27_PNG['p27Env_steam'] = 'assets/art/p27/env/env_steam.png';
P27_PNG['mirrorcannon'] = 'assets/art/p27/icon/mirrorcannon.png';
P27_PNG['mirrorblade'] = 'assets/art/p27/icon/mirrorblade.png';
P27_PNG['refractlance'] = 'assets/art/p27/icon/refractlance.png';
P27_PNG['twincase'] = 'assets/art/p27/icon/twincase.png';
P27_PNG['moltencannon'] = 'assets/art/p27/icon/moltencannon.png';
P27_PNG['oilbag'] = 'assets/art/p27/icon/oilbag.png';
P27_PNG['steamcloud'] = 'assets/art/p27/icon/steamcloud.png';
P27_PNG['emberlamp'] = 'assets/art/p27/icon/emberlamp.png';
P27_PNG['mirrorShard'] = 'assets/art/p27/icon/mirrorShard.png';
P27_PNG['echoPearl'] = 'assets/art/p27/icon/echoPearl.png';
P27_PNG['refractedLens'] = 'assets/art/p27/icon/refractedLens.png';
P27_PNG['twinTideFlag'] = 'assets/art/p27/icon/twinTideFlag.png';
P27_PNG['oilGourd'] = 'assets/art/p27/icon/oilGourd.png';
P27_PNG['emberHeart'] = 'assets/art/p27/icon/emberHeart.png';
P27_PNG['steamJar'] = 'assets/art/p27/icon/steamJar.png';
P27_PNG['forgeBellows'] = 'assets/art/p27/icon/forgeBellows.png';
P27_PNG['evo_mirrorcannon'] = 'assets/art/p27/icon/evo_mirrorcannon.png';
P27_PNG['evo_mirrorblade'] = 'assets/art/p27/icon/evo_mirrorblade.png';
P27_PNG['evo_refractlance'] = 'assets/art/p27/icon/evo_refractlance.png';
P27_PNG['evo_twincase'] = 'assets/art/p27/icon/evo_twincase.png';
P27_PNG['evo_moltencannon'] = 'assets/art/p27/icon/evo_moltencannon.png';
P27_PNG['evo_oilbag'] = 'assets/art/p27/icon/evo_oilbag.png';
P27_PNG['evo_steamcloud'] = 'assets/art/p27/icon/evo_steamcloud.png';
P27_PNG['evo_emberlamp'] = 'assets/art/p27/icon/evo_emberlamp.png';
P27_PNG['evo_branchLightning'] = 'assets/art/p27/icon/evo_branchLightning.png';
P27_PNG['evo_branchFrost'] = 'assets/art/p27/icon/evo_branchFrost.png';
P27_PNG['evo_branchWhaleoil'] = 'assets/art/p27/icon/evo_branchWhaleoil.png';
P27_PNG['evo_branchFrostlance'] = 'assets/art/p27/icon/evo_branchFrostlance.png';
const P27_PNG_IDS = Object.keys(P27_PNG);

// ── 图像：有成品 PNG 的走真图；其余 P27 图标/海图由 Canvas 矢量现画并挂到 Images.get 回退 ──
function installArt() {
  const origGet = Images.prototype.get;
  Images.prototype.get = function p27Get(id) {
    const hit = origGet.call(this, id);
    if (hit) return hit;
    // 有成品 PNG 的资源（新船/新敌鱼/精英/Boss/环境物件）：按需加载并返回 null 等待真图，绝不缓存矢量占位
    const png = P27_PNG[id];
    if (png) {
      this._p27LoadSet = this._p27LoadSet || {};
      if (!this._p27LoadSet[id]) { this._p27LoadSet[id] = 1; try { this.load(id, png); } catch (e) {  } }
      return null;
    }
    try {
      const c = P27_ART.build(id);
      if (c && c.width) { c.__ready = true; this._imgs[id] = c; return c; }
    } catch (e) {  }
    return null;
  };
  const origLoadAll = Images.prototype.loadAll;
  Images.prototype.loadAll = function p27LoadAll() {
    const r = origLoadAll.apply(this, arguments);
    // 预热全部 P27 成品 PNG（分包内，按需加载）
    this._p27LoadSet = this._p27LoadSet || {};
    for (const id of P27_PNG_IDS) {
      try { if (!this._imgs[id]) { this._p27LoadSet[id] = 1; this.load(id, P27_PNG[id]); } } catch (e) {  }
    }
    // 预热最常用的 P27 矢量图像，避免首帧缺图
    for (const id of ['mapMirror', 'mapEmber', 'mirrorcannon', 'moltencannon']) {
      try { if (!this._imgs[id]) { const c = P27_ART.build(id); if (c) { c.__ready = true; this._imgs[id] = c; } } } catch (e) {  }
    }
    return r;
  };
}

// ── 音频：无高频刺耳、低中频冲击；海域/战斗环境乐 ──
function synthTone(s, { f = 220, f2 = null, dur = 0.15, type = 'sine', vol = 0.12, delay = 0.0, out = null, lp = 1400 } = {}) {
  try {
    if (!s || !s.ctx || !s.sfxGain) return;
    const ctx = s.ctx, t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(); const g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(f, t0);
    if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.025, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = osc;
    if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; osc.connect(fl); node = fl; }
    node.connect(g); g.connect(out || s.sfxGain);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  } catch (e) {  }
}
function synthNoise(s, { dur = 0.08, vol = 0.08, delay = 0.0, lp = 600, hp = 0, bp = 0, q = 0.9 } = {}) {
  try {
    if (!s || !s.ctx || !s.sfxGain) return;
    const ctx = s.ctx, t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * Math.max(0.02, dur)));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) { const env = 1 - i / len; d[i] = (Math.random() * 2 - 1) * env * env; }
    const src = ctx.createBufferSource(); src.buffer = buf;
    let node = src;
    if (bp) { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = bp; f.Q.value = q; node.connect(f); node = f; }
    if (hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; node.connect(f); node = f; }
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; node.connect(f); node = f; }
    const g = ctx.createGain(); g.gain.setValueAtTime(Math.max(0.0002, vol), t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    node.connect(g); g.connect(s.sfxGain);
    src.start(t0); src.stop(t0 + dur + 0.02);
  } catch (e) {  }
}
const P27_SFX = {
  // 2026-12-26 重做：去掉尖细高频，改成低中频木头/水/火质感；命中与击杀分开
  p27_mirror: { throttle: 0.09, play: (s) => { synthTone(s, { f: 262, f2: 196, dur: 0.15, type: 'sine', vol: 0.09, lp: 900 }); synthTone(s, { f: 392, f2: 294, dur: 0.08, type: 'triangle', vol: 0.035, delay: 0.015, lp: 1200 }); } },
  p27_blade: { throttle: 0.1, play: (s) => { synthNoise(s, { dur: 0.1, vol: 0.065, bp: 520, lp: 1400, q: 0.8 }); synthTone(s, { f: 170, f2: 110, dur: 0.12, type: 'sine', vol: 0.07, lp: 480 }); } },
  p27_lance: { throttle: 0.1, play: (s) => { synthTone(s, { f: 370, f2: 262, dur: 0.14, type: 'sine', vol: 0.075, lp: 900 }); synthNoise(s, { dur: 0.07, vol: 0.032, bp: 780, lp: 1400 }); } },
  p27_fire: { throttle: 0.1, play: (s) => { synthTone(s, { f: 74, f2: 42, dur: 0.22, type: 'sine', vol: 0.14, lp: 260 }); synthNoise(s, { dur: 0.16, vol: 0.1, lp: 340 }); synthTone(s, { f: 128, f2: 72, dur: 0.18, type: 'triangle', vol: 0.045, lp: 420 }); } },
  p27_oil: { throttle: 0.12, play: (s) => { synthTone(s, { f: 64, f2: 40, dur: 0.2, type: 'sine', vol: 0.12, lp: 220 }); synthNoise(s, { dur: 0.12, vol: 0.06, lp: 260 }); } },
  p27_boom: { throttle: 0.12, play: (s) => { synthTone(s, { f: 58, f2: 30, dur: 0.34, type: 'sine', vol: 0.17, lp: 240 }); synthNoise(s, { dur: 0.28, vol: 0.12, lp: 460 }); synthTone(s, { f: 100, f2: 50, dur: 0.24, type: 'triangle', vol: 0.06, lp: 360 }); } },
  p27_steam: { throttle: 0.14, play: (s) => { synthNoise(s, { dur: 0.26, vol: 0.05, bp: 380, lp: 900, q: 0.7 }); synthTone(s, { f: 180, f2: 124, dur: 0.22, type: 'sine', vol: 0.045, lp: 600 }); } },
  p27_lamp: { throttle: 0.1, play: (s) => { synthTone(s, { f: 294, f2: 220, dur: 0.14, type: 'sine', vol: 0.07, lp: 800 }); synthTone(s, { f: 440, f2: 330, dur: 0.09, type: 'triangle', vol: 0.028, delay: 0.02, lp: 1100 }); } },
  p27_elite: { throttle: 0.18, play: (s) => { synthTone(s, { f: 98, f2: 64, dur: 0.3, type: 'sine', vol: 0.14, lp: 300 }); synthNoise(s, { dur: 0.18, vol: 0.06, lp: 320 }); } },
  p27_boss: { throttle: 0.22, play: (s) => { synthTone(s, { f: 52, f2: 32, dur: 0.5, type: 'sine', vol: 0.18, lp: 200 }); synthTone(s, { f: 86, f2: 48, dur: 0.4, type: 'triangle', vol: 0.09, delay: 0.04, lp: 320 }); synthNoise(s, { dur: 0.35, vol: 0.08, lp: 220 }); } },
  p27_evo: { throttle: 0.22, play: (s) => { synthTone(s, { f: 196, f2: 220, dur: 0.3, type: 'sine', vol: 0.085, lp: 900 }); synthTone(s, { f: 294, f2: 330, dur: 0.28, type: 'sine', vol: 0.042, delay: 0.08, lp: 1000 }); } },
  p27_hurt: { throttle: 0.16, play: (s) => { synthTone(s, { f: 86, f2: 52, dur: 0.18, type: 'sine', vol: 0.12, lp: 260 }); synthNoise(s, { dur: 0.1, vol: 0.04, lp: 240 }); } },
  p27_hit: { throttle: 0.07, play: (s) => { synthNoise(s, { dur: 0.045, vol: 0.032, lp: 480 }); synthTone(s, { f: 122, f2: 84, dur: 0.07, type: 'sine', vol: 0.045, lp: 360 }); } },
  p27_kill: { throttle: 0.09, play: (s) => { synthTone(s, { f: 92, f2: 48, dur: 0.18, type: 'sine', vol: 0.09, lp: 300 }); synthNoise(s, { dur: 0.12, vol: 0.05, lp: 420 }); } },
};
const P27_MUSIC_NOTES = {
  mirror: [196, 246.94, 293.66, 369.99, 440, 369.99, 293.66, 246.94],
  ember: [164.81, 196, 246.94, 293.66, 329.63, 293.66, 246.94, 196],
};
function installAudio() {
  const origPlay = Sound.prototype.play;
  Sound.prototype.play = function p27Play(name, opts = {}) {
    if (typeof name === 'string' && name.indexOf('p27_') === 0) {
      const cue = P27_SFX[name];
      if (!cue) return;
      if (!this.ok || this._bgPaused || !this.sfxOn || this.sfxVol <= 0.001) return;
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      const last = this._p27SfxLast || (this._p27SfxLast = {});
      if (last[name] != null && now - last[name] < cue.throttle) return;
      last[name] = now;
      cue.play(this);
      this._p27LastCue = { name, at: Date.now() };
      return;
    }
    return origPlay.apply(this, arguments);
  };
  const origUpdate = Sound.prototype.update;
  Sound.prototype.update = function p27SoundUpdate(dt, state) {
    const r = origUpdate.apply(this, arguments);
    try {
      const g = (typeof window !== 'undefined' && window.__game) || null;
      const region = p27RegionOf(g);
      const inGame = state && (state.scene || 'game') === 'game';
      if (region && inGame && this.ok && this.musicOn && !this._bgPaused) {
        this._p27MusicT = (this._p27MusicT || 0) - (dt || 0);
        if (this._p27MusicT <= 0) {
          this._p27MusicT = 2.8;
          const seq = P27_MUSIC_NOTES[region];
          const base = region === 'mirror' ? 0.035 : 0.042;
          for (let i = 0; i < 4; i++) {
            synthTone(this, { f: seq[(this._p27Step || 0) % seq.length + i] * (i % 2 ? 0.5 : 1), dur: 1.1, type: 'sine', vol: base, delay: i * 0.42, out: this.musicGain, lp: 700 });
          }
          this._p27Step = ((this._p27Step || 0) + 2) % seq.length;
        }
      }
    } catch (e) {  }
    return r;
  };
}

// ── 解锁节奏（P27.1-04）：默认按存档局数推进；全解锁只认独立测试开关 ?p27=all / ?unlock=all ──
const P27_ALL_MAPS = ['lagoon', 'strait', 'isles', 'abyss', 'vortex', 'guixu', 'mirror', 'ember'];
const P27_ALL_SHIPS = ['sail', 'ram', 'lantern', 'ship_icebreaker', 'ship_fisher', 'ship_tidesong', 'ship_whalebone', 'ship_mirror', 'ship_ember'];
const P27_EARLY_MODES = ['solo', 'coop', 'endless', 'boss_rush'];
export function p27TestAll() {
  try {
    if (typeof window === 'undefined') return false;
    if (/[?&](p27=all|unlock=all)(&|$)/.test(window.location.search || '')) return true;
    if (window.sessionStorage && window.sessionStorage.getItem('p27_test_all') === '1') return true;
  } catch (e) {  }
  return false;
}
export function p27RunsDone() {
  try {
    const raw = readStored('nuchaogufan_archive_v1', '');
    if (!raw) return 0;
    const d = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Math.max(0, (d && d.runs) | 0);
  } catch (e) { return 0; }
}
export function p27UnlockPlan(runs = p27RunsDone()) {
  const testAll = p27TestAll();
  if (testAll) return { runs, testAll, maps: [...P27_ALL_MAPS], ships: [...P27_ALL_SHIPS], modes: 'all' };
  const maps = runs >= 9 ? P27_ALL_MAPS.slice(0, 8)
    : runs >= 6 ? ['lagoon', 'mirror', 'ember', 'strait', 'isles', 'abyss', 'vortex']
    : runs >= 3 ? ['lagoon', 'mirror', 'ember', 'strait', 'isles']
    : ['lagoon', 'mirror', 'ember'];
  const ships = runs >= 7 ? P27_ALL_SHIPS.slice(0, 9)
    : runs >= 5 ? ['sail', 'ship_mirror', 'ship_ember', 'ram', 'lantern', 'ship_icebreaker', 'ship_fisher']
    : runs >= 3 ? ['sail', 'ship_mirror', 'ship_ember', 'ram', 'lantern', 'ship_icebreaker']
    : ['sail', 'ship_mirror', 'ship_ember'];
  return { runs, testAll, maps, ships, modes: runs >= 3 ? 'all' : P27_EARLY_MODES.slice(0, 4) };
}
function p27ShipHint(id) {
  if (id === 'ship_fisher') return '完成 5 局后解锁';
  if (id === 'ship_tidesong' || id === 'ship_whalebone') return '完成 7 局后解锁';
  return '完成 3 局后解锁';
}
export function p27RefreshMenuCaches() {
  try {
    const g = typeof window !== 'undefined' ? window.__game : null;
    const m = g && g.menu; if (!m) return;
    m._shipRosterCache = null;
    // 修复：早先误把原型方法 _shipRoster 覆盖成 null，导致船坞 roster 为空（0 船 / 01 / 00）
    try { if (Object.prototype.hasOwnProperty.call(m, '_shipRoster') && m._shipRoster == null) delete m._shipRoster; } catch (e2) {  }
  } catch (e) {  }
}

// ── 新船渲染 + 船坞/模式解锁节奏 ──
function p27ShipLabel(shipId) {
  if (shipId === 'ship_mirror') return { kind: 'mirrorship', name: '照影号' };
  if (shipId === 'ship_ember') return { kind: 'embership', name: '铸潮号' };
  return null;
}
function installShipsAndUnlock() {
  Ship.prototype._shipKind = function p27ShipKind() {
    const id = this.shipId || '';
    if (id === 'ship_icebreaker') return 'icebreaker';
    if (id === 'ship_fisher') return 'fisher';
    if (id === 'ship_tidesong') return 'tidesong';
    if (id === 'ship_whalebone') return 'whalebone';
    const s = p27ShipLabel(id);
    if (s) return s.kind;
    return this.shipType || 'sail';
  };
  const origRender = Ship.prototype.render;
  Ship.prototype.render = function p27ShipRender(ctx, cam, time = 0, images = null, rig = null) {
    const s = p27ShipLabel(this.shipId);
    if (!s) return origRender.apply(this, arguments);
    const im = images && images.get && images.get(`p27ShipTop_${s.kind}`);
    if (!im || !im.width) return origRender.apply(this, arguments);
    const px = this.x - cam.x + (this.renderOffX || 0), py = this.y - cam.y + (this.heave || 0);
    ctx.save(); ctx.translate(px, py);
    if (this.hitShake > 0) ctx.translate(Math.sin(time * 40) * 1.6 * this.hitShake, 0);
    ctx.rotate(this.angle + Math.PI / 2);
    const stv = Math.max(1, Math.min(3, this.stage | 0 || 1));
    const sz = 146 * (0.92 + 0.10 * (stv - 1));
    ctx.globalAlpha = this.cloaked ? 0.55 : 1;
    if (this.invincible > 0) ctx.globalAlpha *= 0.72 + 0.28 * Math.abs(Math.sin(time * 18));
    ctx.drawImage(im, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
    return true;
  };

  const origShipDefOwned = Menu.prototype._shipDefOwned;
  Menu.prototype._shipDefOwned = function p27ShipDefOwned(s) {
    try { if (s && p27TestAll() && p27UnlockPlan().ships.includes(s.id)) return true; } catch (e) {  }
    return origShipDefOwned.apply(this, arguments);
  };
  const origRoster = Menu.prototype._buildShipRoster;
  Menu.prototype._buildShipRoster = function p27Roster() {
    const list = origRoster.apply(this, arguments);
    try {
      const plan = p27UnlockPlan();
      const allow = new Set(plan.ships);
      for (const s of list) {
        if (!s) continue;
        s.owned = allow.has(s.id);
        s.selectable = s.owned;
        s.unlock = s.owned ? (plan.testAll ? '试玩全解锁' : '已解锁') : p27ShipHint(s.id);
        s.unlockInfo = { owned: s.owned, unlocked: s.owned, condition: s.unlock, progress: s.owned ? '已解锁' : '' };
      }
    } catch (e) {  }
    return list;
  };
  const origUnlock = Menu.prototype._shipUnlockInfo;
  Menu.prototype._shipUnlockInfo = function p27Unlock(ship) {
    try {
      const plan = p27UnlockPlan();
      const id = ship && ship.id;
      if (id && plan.ships.includes(id)) return { owned: true, unlocked: true, condition: plan.testAll ? '试玩全解锁' : '已解锁', progress: '已解锁' };
      return { owned: false, unlocked: false, condition: p27ShipHint(id), progress: '未解锁', ratio: 0 };
    } catch (e) { return origUnlock.apply(this, arguments); }
  };
  if (Menu.prototype._modeEntryState) {
    const origMode = Menu.prototype._modeEntryState;
    Menu.prototype._modeEntryState = function p27ModeState(id) {
      let r = null;
      try { r = origMode.apply(this, arguments); } catch (e) {  }
      try {
        const plan = p27UnlockPlan();
        if (plan.modes === 'all' || plan.modes.includes(id)) {
          if (id === 'daily_tide' && r && r.unlocked === false) return r; // 每日潮汛保留自身时间门
          return { ...(r || {}), unlocked: true, locked: false, condition: r && r.condition || (plan.testAll ? '试玩全解锁' : '默认开放') };
        }
        return { ...(r || {}), unlocked: false, locked: true, condition: '完成 3 局后解锁', progress: `${plan.runs}/3` };
      } catch (e) { return r; }
    };
  }
  p27RefreshMenuCaches();
}

// ── 存档：按局数解锁海域（默认不是全解锁）──
export function p27EnsureRegions(ws) {
  try {
    const d = ws && ws.data; if (!d) return;
    if (!d.regions) d.regions = {};
    const plan = p27UnlockPlan();
    let changed = false;
    for (const id of plan.maps) {
      if (!d.regions[id]) { d.regions[id] = { state: 'located', progress: 0, cleared: false, boss: false, firstClear: false, clears: 0 }; changed = true; }
      else if (d.regions[id].state === 'unknown' || d.regions[id].state === 'hidden') { d.regions[id].state = 'located'; changed = true; }
    }
    // 不降级旧存档已解锁的海域；只补本阶段应开放的海域
    if (changed && ws.save) ws.save();
  } catch (e) {  }
}
function installWorldSave() {
  const origReload = WorldSave.prototype.reload;
  WorldSave.prototype.reload = function p27Reload() {
    const r = origReload.apply(this, arguments);
    p27EnsureRegions(this);
    return r;
  };
  const origRegion = WorldSave.prototype.region;
  WorldSave.prototype.region = function p27Region(id) {
    p27EnsureRegions(this);
    return origRegion.call(this, id);
  };
  const origLaunch = WorldSave.prototype.isLaunchable;
  WorldSave.prototype.isLaunchable = function p27Launchable(id) {
    p27EnsureRegions(this);
    const r = origRegion.call(this, id);
    if (!r || r.state === 'unknown') return false;
    if (P27_REGIONS.includes(id) || P27_ALL_MAPS.includes(id)) {
      return p27UnlockPlan().maps.includes(id);
    }
    return origLaunch.apply(this, arguments);
  };
}

// ── 地图生成：mirror 用 guixu 地貌换镜面生态；ember 用 vortex 地貌换熔潮生态 ──
// ── 地图生成：mirror 用 guixu 地貌换镜面生态；ember 用 vortex 地貌换熔潮生态 ──
function installMapGen() {
  const origGen = MapGen.prototype._generate;
  MapGen.prototype._generate = function p27Generate(seedText, forced = null) {
    const want = forced || this.forcedTpl || null;
    let f = forced;
    if (want === 'mirror') f = 'guixu';
    else if (want === 'ember') f = 'vortex';
    const m = origGen.call(this, seedText, f);
    if (m && (want === 'mirror' || want === 'ember')) {
      // 渲染与旧地貌保持兼容（styleId 用底图），生态/Boss 用 P27 专属 biome，另记 p27Style 供规则读取
      m.p27Style = want;
      m.biome = want;
      m.styleId = f;
    }
    return m;
  };
}

export function installP27Core() {
  if (typeof window !== 'undefined' && window.__P27_CORE_INSTALLED) return;
  if (typeof window !== 'undefined') window.__P27_CORE_INSTALLED = true;
  installArt();
  installAudio();
  installShipsAndUnlock();
  installWorldSave();
  installMapGen();
}
