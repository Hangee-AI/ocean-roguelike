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
const P27_PNG = {};
for (const k of ['mirrorship', 'embership']) for (const st of [1, 2, 3]) P27_PNG[`p24Ship_${k}_s${st}`] = `assets/art/p27/ship/ship_${k}_s${st}.png`;
for (const id of ['twinEcho', 'prismRay', 'mirrorShell', 'echoFish', 'zoneAnchor', 'mirrorDart', 'oilSac', 'lavaShell', 'steamWisp', 'ventGuard', 'fuseEel', 'slagRoller']) P27_PNG[`p27Fish_${id}`] = `assets/art/p27/enemy/${id}.png`;
for (const id of ['mirrorPriest', 'mirrorHunter', 'forgeWarden', 'emberRay']) P27_PNG[`p27Elite_${id}`] = `assets/art/p27/enemy/${id}.png`;
P27_PNG.p24Boss_mirror = 'assets/art/p27/boss/boss_mirror.png';
P27_PNG.p24Boss_mirror_p2 = 'assets/art/p27/boss/boss_mirror.png';
P27_PNG.p24Boss_ember = 'assets/art/p27/boss/boss_ember.png';
P27_PNG.p24Boss_ember_p2 = 'assets/art/p27/boss/boss_ember.png';
P27_PNG.p27Env_reef = 'assets/art/p27/enemy/reefCrystal.png';
P27_PNG.p27Env_vent = 'assets/art/p27/env/env_vent.png';
P27_PNG.p27Env_oil = 'assets/art/p27/env/env_oil.png';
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
const P27_SFX = {
  p27_mirror: { throttle: 0.07, play: (s) => { synthTone(s, { f: 520, f2: 880, dur: 0.14, type: 'sine', vol: 0.13, lp: 2200 }); synthTone(s, { f: 1040, f2: 1320, dur: 0.10, type: 'triangle', vol: 0.05, delay: 0.03, lp: 2600 }); } },
  p27_blade: { throttle: 0.08, play: (s) => { synthTone(s, { f: 280, f2: 170, dur: 0.2, type: 'triangle', vol: 0.12, lp: 1500 }); } },
  p27_lance: { throttle: 0.08, play: (s) => { synthTone(s, { f: 740, f2: 1240, dur: 0.12, type: 'sine', vol: 0.10, lp: 2400 }); } },
  p27_fire: { throttle: 0.08, play: (s) => { synthTone(s, { f: 120, f2: 62, dur: 0.26, type: 'sawtooth', vol: 0.11, lp: 520 }); synthTone(s, { f: 190, f2: 90, dur: 0.2, type: 'triangle', vol: 0.07, delay: 0.02, lp: 700 }); } },
  p27_oil: { throttle: 0.1, play: (s) => { synthTone(s, { f: 90, f2: 55, dur: 0.22, type: 'sine', vol: 0.13, lp: 400 }); } },
  p27_boom: { throttle: 0.09, play: (s) => { synthTone(s, { f: 86, f2: 38, dur: 0.4, type: 'sawtooth', vol: 0.16, lp: 380 }); synthTone(s, { f: 140, f2: 60, dur: 0.3, type: 'triangle', vol: 0.09, lp: 600 }); } },
  p27_steam: { throttle: 0.12, play: (s) => { synthTone(s, { f: 260, f2: 180, dur: 0.32, type: 'sine', vol: 0.08, lp: 900 }); } },
  p27_lamp: { throttle: 0.08, play: (s) => { synthTone(s, { f: 620, f2: 480, dur: 0.16, type: 'triangle', vol: 0.08, lp: 1800 }); } },
  p27_elite: { throttle: 0.15, play: (s) => { synthTone(s, { f: 170, f2: 120, dur: 0.34, type: 'sawtooth', vol: 0.13, lp: 620 }); } },
  p27_boss: { throttle: 0.2, play: (s) => { synthTone(s, { f: 72, f2: 48, dur: 0.55, type: 'sawtooth', vol: 0.16, lp: 320 }); synthTone(s, { f: 116, f2: 70, dur: 0.42, type: 'triangle', vol: 0.1, delay: 0.05, lp: 500 }); } },
  p27_evo: { throttle: 0.2, play: (s) => { synthTone(s, { f: 420, f2: 840, dur: 0.3, type: 'sine', vol: 0.12, lp: 2200 }); synthTone(s, { f: 630, f2: 1260, dur: 0.28, type: 'triangle', vol: 0.07, delay: 0.08, lp: 2400 }); } },
  p27_hurt: { throttle: 0.14, play: (s) => { synthTone(s, { f: 110, f2: 70, dur: 0.2, type: 'sine', vol: 0.12, lp: 380 }); } },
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
    m._shipRosterCache = null; m._shipRoster = null;
    if (m._shipListCache) m._shipListCache = null;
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
    const s = p27ShipLabel(this.shipId);
    if (s) return s.kind;
    return this.shipType || 'sail';
  };
  const origRender = Ship.prototype.render;
  Ship.prototype.render = function p27ShipRender(ctx, cam, time = 0, images = null, rig = null) {
    const s = p27ShipLabel(this.shipId);
    if (!s) return origRender.apply(this, arguments);
    const st = Math.max(1, Math.min(3, this.stage | 0 || 1));
    let im = images && images.get && images.get(`p24Ship_${s.kind}_s${st}`);
    if (!im) im = P27_ART.build(`p24Ship_${s.kind}_s${st}`);
    if (!im || !im.width) return origRender.apply(this, arguments);
    const px = this.x - cam.x + (this.renderOffX || 0), py = this.y - cam.y + (this.heave || 0);
    ctx.save(); ctx.translate(px, py);
    if (this.hitShake > 0) ctx.translate(Math.sin(time * 40) * 1.6 * this.hitShake, 0);
    ctx.rotate(this.angle + Math.PI / 2);
    const sz = 144 * (this.stageScale || 1);
    ctx.globalAlpha = this.cloaked ? 0.55 : 1;
    if (this.invincible > 0) ctx.globalAlpha *= 0.72 + 0.28 * Math.abs(Math.sin(time * 18));
    ctx.drawImage(im, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
    return true;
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
