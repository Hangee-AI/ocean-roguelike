// P27 子包核心：美术注入、音频合成、新船渲染、海图/Boss 生态映射、全解锁试玩入口。
import { CONFIG } from '../../../js/config.js';
import { Images } from '../../../js/images.js';
import { Sound } from '../../../js/audio.js';
import { Ship } from '../../../js/ship.js';
import { Menu } from '../../../js/menu.js';
import { WorldSave } from '../../../js/worldsave.js';
import { MapGen } from '../../../js/mapgen.js';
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

// ── 图像：所有 P27 资产由 Canvas 矢量现画，挂到 Images.get 回退；有同名真图时真图优先 ──
function installArt() {
  const origGet = Images.prototype.get;
  Images.prototype.get = function p27Get(id) {
    const hit = origGet.call(this, id);
    if (hit) return hit;
    // 新船用成品立绘（与旧船同精度同视角）；未加载完成时返回 null 等待真图，不缓存矢量占位
    if (/^p24Ship_(mirrorship|embership)_s[123]$/.test(id)) return null;
    try {
      const c = P27_ART.build(id);
      if (c && c.width) { c.__ready = true; this._imgs[id] = c; return c; }
    } catch (e) {  }
    return null;
  };
  const origLoadAll = Images.prototype.loadAll;
  Images.prototype.loadAll = function p27LoadAll() {
    const r = origLoadAll.apply(this, arguments);
    // 新船成品立绘三阶全部走真图
    for (const k of ['mirrorship', 'embership']) for (const st of [1, 2, 3]) {
      try { this.load(`p24Ship_${k}_s${st}`, `assets/art/p27/ship/ship_${k}_s${st}.png`); } catch (e) {  }
    }
    // 预热最常用的 P27 矢量图像，避免首帧缺图
    for (const id of ['p27Fish_twinEcho', 'p27Fish_oilSac', 'mapMirror', 'mapEmber', 'mirrorcannon', 'moltencannon']) {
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

// ── 新船渲染 + 船坞/模式全解锁试玩 ──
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
      for (const s of list) {
        if (s && P27_SHIPS.includes(s.id)) { s.owned = true; s.selectable = true; s.unlock = '试玩全解锁'; s.unlockInfo = { owned: true, condition: '试玩全解锁', progress: '' }; }
      }
      // P27-05：9 艘船全部可自选，不再因旧进度锁死
      for (const s of list) { if (s) { s.owned = true; s.selectable = true; if (s.unlock === '未解锁') s.unlock = '试玩全解锁'; } }
    } catch (e) {  }
    return list;
  };
  const origUnlock = Menu.prototype._shipUnlockInfo;
  Menu.prototype._shipUnlockInfo = function p27Unlock(ship) {
    if (ship && P27_SHIPS.includes(ship.id)) return { owned: true, unlocked: true, condition: '试玩全解锁', progress: '已拥有' };
    try { const r = origUnlock.apply(this, arguments); if (r) return { ...r, owned: true, unlocked: true, condition: r.condition || '试玩全解锁' }; return r; } catch (e) { return { owned: true, unlocked: true, condition: '试玩全解锁', progress: '' }; }
  };
  if (Menu.prototype._modeEntryState) {
    const origMode = Menu.prototype._modeEntryState;
    Menu.prototype._modeEntryState = function p27ModeState(id) {
      let r = null;
      try { r = origMode.apply(this, arguments); } catch (e) {  }
      return { ...(r || {}), unlocked: true, locked: false, condition: r && r.condition || '试玩全解锁' };
    };
  }
}

// ── 存档：8 海全开 + 入口 ──
export function p27EnsureRegions(ws) {
  try {
    const d = ws && ws.data; if (!d) return;
    if (!d.regions) d.regions = {};
    for (const id of P27_REGIONS) {
      if (!d.regions[id]) d.regions[id] = { state: 'located', progress: 0, cleared: false, boss: false, firstClear: false, clears: 0 };
      else {
        if (d.regions[id].state === 'unknown') d.regions[id].state = 'located';
        if (d.regions[id].state === 'hidden') d.regions[id].state = 'located';
      }
    }
    // 既有 6 海也全部可进入（试玩全解锁）
    for (const id of ['lagoon', 'strait', 'abyss', 'vortex', 'isles', 'guixu']) {
      if (!d.regions[id]) d.regions[id] = { state: 'located', progress: 0, cleared: false, boss: false, firstClear: false, clears: 0 };
      else if (d.regions[id].state === 'unknown' || d.regions[id].state === 'hidden') d.regions[id].state = 'located';
    }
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
    let r = origRegion.call(this, id);
    if (P27_REGIONS.includes(id)) {
      p27EnsureRegions(this);
      r = this.data && this.data.regions ? this.data.regions[id] : r;
      if (r && r.state === 'unknown') r.state = 'located';
    }
    return r;
  };
  const origLaunch = WorldSave.prototype.isLaunchable;
  WorldSave.prototype.isLaunchable = function p27Launchable(id) {
    if (P27_REGIONS.includes(id) || ['lagoon', 'strait', 'abyss', 'vortex', 'isles', 'guixu'].includes(id)) {
      p27EnsureRegions(this);
      return true;
    }
    return origLaunch.apply(this, arguments);
  };
}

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
