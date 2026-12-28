
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17];

export const UI_SFX = Object.freeze({
  button: 'ui_btn',
  toggle: 'ui_toggle',
  confirm: 'ui_confirm',
  cancel: 'ui_cancel',
  error: 'ui_error',
  primary: 'ui_primary',
});
export const UI_SFX_SPEC = Object.freeze({ wave: 'sine', gain: 0.026 });

const BIOMES = ['reef', 'ice', 'village', 'graveyard', 'trench'];
const BOSS_KEYS = ['reef', 'ice', 'village', 'graveyard', 'trench'];

const HIT_VOICES = {
  cannon: { f: 392, wave: 'triangle', dur: 0.055, noise: 900, filter: 'bandpass', q: 1.2 },
  lightning: { f: 1500, wave: 'sawtooth', dur: 0.07, noise: 3400, filter: 'highpass', q: 0.7 },
  fire: { f: 360, wave: 'sawtooth', dur: 0.08, noise: 1100, filter: 'bandpass', q: 1.2 },
  dolphin: { f: 980, wave: 'sine', dur: 0.06, noise: 2600, filter: 'highpass', q: 0.8 },
  vortex: { f: 210, wave: 'sine', dur: 0.10, noise: 520, filter: 'lowpass', q: 0.9 },
  charge: { f: 170, wave: 'triangle', dur: 0.09, noise: 900, filter: 'lowpass', q: 0.7 },
  frost: { f: 1900, wave: 'sine', dur: 0.06, noise: 3900, filter: 'highpass', q: 0.8 },
  mine: { f: 110, wave: 'sine', dur: 0.12, noise: 420, filter: 'lowpass', q: 0.6 },
  beacon: { f: 740, wave: 'triangle', dur: 0.06, noise: 2400, filter: 'bandpass', q: 1.4 },
  harpoon: { f: 310, wave: 'square', dur: 0.07, noise: 1700, filter: 'bandpass', q: 1.6 },
  sonic: { f: 250, wave: 'sine', dur: 0.12, noise: 850, filter: 'lowpass', q: 0.8 },
  tentacle: { f: 430, wave: 'triangle', dur: 0.06, noise: 2300, filter: 'bandpass', q: 1.1 },
  trawl: { f: 290, wave: 'triangle', dur: 0.07, noise: 1400, filter: 'bandpass', q: 1.3 },
  depth: { f: 150, wave: 'sine', dur: 0.14, noise: 380, filter: 'lowpass', q: 0.6 },
  oilspray: { f: 190, wave: 'sine', dur: 0.10, noise: 700, filter: 'lowpass', q: 0.9 },
  cleaver: { f: 240, wave: 'square', dur: 0.09, noise: 1200, filter: 'bandpass', q: 1.5 },
  tether: { f: 330, wave: 'triangle', dur: 0.08, noise: 900, filter: 'bandpass', q: 1.3 },
  ricochet: { f: 880, wave: 'triangle', dur: 0.06, noise: 2600, filter: 'highpass', q: 1.1 },
  storm: { f: 160, wave: 'sawtooth', dur: 0.12, noise: 1500, filter: 'bandpass', q: 1.3 },
  ram: { f: 125, wave: 'square', dur: 0.08, noise: 500, filter: 'lowpass', q: 0.6 },
  cannonBranch: { f: 240, wave: 'triangle', dur: 0.1, noise: 720, filter: 'lowpass', q: 0.9 },
  chargeBranch: { f: 240, wave: 'triangle', dur: 0.10, noise: 1100, filter: 'bandpass', q: 1.0 },
  beaconBranch: { f: 880, wave: 'triangle', dur: 0.06, noise: 2800, filter: 'bandpass', q: 1.6 },
  dolphinBranch: { f: 1160, wave: 'sine', dur: 0.06, noise: 3100, filter: 'highpass', q: 0.8 },
  hullRam: { f: 140, wave: 'square', dur: 0.09, noise: 620, filter: 'lowpass', q: 0.6 },
  hullLaunch: { f: 330, wave: 'triangle', dur: 0.09, noise: 1400, filter: 'bandpass', q: 1.0 },
  hullCounter: { f: 185, wave: 'sawtooth', dur: 0.11, noise: 760, filter: 'bandpass', q: 1.2 },
  hullHook: { f: 420, wave: 'square', dur: 0.08, noise: 1500, filter: 'bandpass', q: 1.6 },
  hullAnchor: { f: 96, wave: 'sine', dur: 0.14, noise: 300, filter: 'lowpass', q: 0.6 },
};

const FAMILY_VOICES = {
  broadside: { f: 392, wave: 'triangle', dur: 0.06, noise: 900, filter: 'bandpass', q: 1.2, gain: 1.0 },
  ram: { f: 128, wave: 'square', dur: 0.12, noise: 520, filter: 'lowpass', q: 0.65, gain: 1.15 },
  area: { f: 780, wave: 'sine', dur: 0.08, noise: 2400, filter: 'bandpass', q: 1.5, gain: 0.85 },
  control: { f: 340, wave: 'triangle', dur: 0.1, noise: 980, filter: 'bandpass', q: 1.8, gain: 0.9 },
  chain: { f: 1480, wave: 'sawtooth', dur: 0.075, noise: 3600, filter: 'highpass', q: 0.7, gain: 0.95 },
  summon: { f: 980, wave: 'sine', dur: 0.09, noise: 2500, filter: 'highpass', q: 0.8, gain: 0.9 },
  lightCannon: { f: 392, wave: 'triangle', dur: 0.06, noise: 900, filter: 'bandpass', q: 1.2, gain: 0.95 },
  heavyCannon: { f: 240, wave: 'triangle', dur: 0.1, noise: 720, filter: 'lowpass', q: 0.9, gain: 1.05 },
};

const FAMILY_OF_SRC = {
  cannon: 'lightCannon', cannonBranch: 'heavyCannon', harpoon: 'heavyCannon', harpoonBranch: 'heavyCannon',
  charge: 'ram', chargeBranch: 'ram', cleaver: 'ram', ram: 'ram',
  hullRam: 'ram', hullLaunch: 'ram', hullCounter: 'ram',
  tether: 'control', trawl: 'control', vortex: 'control', sonic: 'control',
  hullHook: 'control', hullAnchor: 'control',
  lightning: 'chain', ricochet: 'chain',
  dolphin: 'summon', dolphinBranch: 'summon', tentacle: 'summon',
  fire: 'area', frost: 'area', mine: 'area', beacon: 'area', beaconBranch: 'area',
  depth: 'area', oilspray: 'area', storm: 'area',
};

const BOSS_ROOT = { reef: 196, ice: 294, village: 174, graveyard: 110, trench: 74 };
const BOSS_WARN = {
  reef: { root: 196, wave: 'triangle', noise: 980, ntype: 'bandpass', sweep: 2400 },
  ice: { root: 294, wave: 'sine', noise: 3200, ntype: 'bandpass', sweep: 4600 },
  village: { root: 174, wave: 'sawtooth', noise: 780, ntype: 'bandpass', sweep: 1800 },
  graveyard: { root: 110, wave: 'square', noise: 620, ntype: 'bandpass', sweep: 1400 },
  trench: { root: 74, wave: 'sawtooth', noise: 260, ntype: 'bandpass', sweep: 900 },
};

const ENV_DEFS = {
  reef: {
    name: '珊瑚礁湖', root: 196,
    layers: [
      { f: 196, type: 'sine', g: 0.55 },
      { f: 392, type: 'triangle', g: 0.52, detune: 5 },
      { noise: 1800, type: 'bandpass', q: 2.0, g: 0.75 },
    ],
  },
  ice: {
    name: '冰裂海峡', root: 740,
    layers: [
      { f: 740, type: 'sine', g: 0.44 },
      { f: 1110, type: 'sine', g: 0.28 },
      { noise: 3600, type: 'highpass', q: 0.7, g: 0.34 },
    ],
  },
  village: {
    name: '渔村浅滩', root: 147,
    layers: [
      { f: 147, type: 'triangle', g: 0.55 },
      { f: 220, type: 'triangle', g: 0.46 },
      { noise: 700, type: 'lowpass', q: 0.9, g: 0.48 },
    ],
  },
  graveyard: {
    name: '沉船墓场', root: 62,
    layers: [
      { f: 61.7, type: 'sawtooth', g: 0.42 },
      { f: 123, type: 'sawtooth', g: 0.38 },
      { noise: 240, type: 'bandpass', q: 1.4, g: 0.52 },
    ],
  },
  trench: {
    name: '深渊裂谷', root: 37,
    layers: [
      { f: 36.7, type: 'sine', g: 0.62 },
      { f: 49, type: 'sawtooth', g: 0.28 },
      { noise: 90, type: 'lowpass', q: 0.8, g: 0.44 },
    ],
  },
};

export const AUDIO_MAP = Object.freeze({
  schema: 'p22q-12-audio-map-v1',
  weaponFamilies: [
    {
      family: 'lightCannon', label: '轻炮', weapons: ['broadside'], launch: ['cannon'], hit: ['hit:src=cannon'],
      timbre: '高频短促炮口 + 快速收束',
    },
    {
      family: 'heavyCannon', label: '重炮', weapons: ['broadside(裂浪重炮)', 'ballista', 'frostlance'], launch: ['heavyCannon', 'cannonBranch', 'ballistaShot', 'frostLance'], hit: ['hit:src=cannonBranch', 'hit:src=harpoon', 'hit:src=frostlance', 'ballistaHit'],
      timbre: '低频长尾炮身 + 金属机括',
    },
    {
      family: 'ram', label: '撞角', weapons: ['charge', 'cleaver'], launch: ['charge', 'chargeBranch', 'cleaver', 'hullRam'], hit: ['hit:src=charge', 'hit:src=cleaver', 'rammerCrash'],
      timbre: '上升气流 + 低频木壳闷撞',
    },
    {
      family: 'area', label: '区域', weapons: ['whirlpool', 'frost', 'lantern', 'mine', 'depthcharge', 'whaleoil', 'beacon'], launch: ['vortexCast', 'frostPulse', 'lanternWave', 'mineThrow', 'mineBoom', 'depthDrop', 'depthBoom', 'oilSpray', 'beaconPulse'], hit: ['hit:src=vortex', 'hit:src=frost', 'hit:src=fire', 'hit:src=mine', 'hit:src=depth', 'hit:src=oilspray', 'hit:src=beacon'],
      timbre: '水涡、冰晶、火焰、深爆、油雾、光束各自独立',
    },
    {
      family: 'summon', label: '召唤', weapons: ['dolphin', 'tentacle', 'whalesong'], launch: ['dolphinLaunch', 'tentacleLash', 'sonicWave'], hit: ['hit:src=dolphin', 'hit:src=tentacle', 'hit:src=sonic', 'hit:src=dolphinBranch'],
      timbre: '海豚哨啸、触手拍水、鲸歌低频共鸣',
    },
    {
      family: 'control', label: '控制/拖拽', weapons: ['tether', 'trawl', 'net', 'tidestele'], launch: ['tetherBind', 'tetherSlam', 'tetherSnap', 'net', 'trawlSnag', 'steleDrop', 'steleSeal'], hit: ['hit:src=tether', 'hit:src=trawl', 'hit:src=tidestele'],
      timbre: '绞盘棘轮 + 绳索张紧 + 拖网摩擦',
    },
    {
      family: 'chain', label: '连锁/清群', weapons: ['lightning', 'ricochet'], launch: ['lightningCast', 'ricochetThrow', 'ricochetHit', 'markBurst'], hit: ['hit:src=lightning', 'hit:src=ricochet'],
      timbre: '高频电弧 + 金属弹射回响',
    },
  ],
  bosses: BOSS_KEYS.map((k) => ({
    boss: k,
    entrance: `bossRise_${k}`,
    phase: `bossPhase_${k}`,
    kill: `bossKill_${k}`,
    warning: 'bossTell',
    attack: 'bossSweep',
    summon: 'bossSummon',
  })),
  evolutions: ['evolve', 'evolveSting'],
  surgeAndEvents: ['surgeStart', 'surgeEnd', 'eventPing', 'eventChoice', 'eventReward', 'eventHazard', 'spectacle'],
  result: ['victory', 'defeat', 'resultWin', 'resultFail'],
  ui: ['ui_btn', 'ui_toggle', 'ui_confirm', 'ui_cancel', 'ui_error', 'ui_primary', 'cardFlip', 'cardStamp', 'cardDeny'],
  environment: BIOMES.map((b) => ({ biome: b, name: ENV_DEFS[b].name, layer: `env:${b}`, rootHz: ENV_DEFS[b].root })),
  enemies: ['eliteSpawn', 'eliteTell', 'eliteSplit', 'pufferBoom', 'eelZap', 'sharkBreach', 'rammerRush', 'rammerCrash', 'pufferDefuse'],
  mixing: {
    buses: ['master', 'music', 'sfx', 'warn'],
    warningPriority: 'bossTell / bossRise_* / bossPhase_* / eliteTell 走 warn 总线并短暂压低 sfxGain',
    limiter: 'DynamicsCompressor threshold=-18dB ratio=10',
  },
});

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a || 1), 0, 1);
  return t * t * (3 - 2 * t);
};
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const semiToHz = (root, semi) => root * Math.pow(2, semi / 12);

export class Sound {
  constructor(opts = {}) {
    this.tier = opts.tier === 'low' || opts.tier === 'mid' ? opts.tier : 'high';
    this.low = this.tier === 'low';
    this.mid = this.tier === 'mid';
    this.offline = !!opts.offline;
    this._injectedCtx = opts.ctx || null;
    this._noAmbient = opts.ambient === false;

    this.ok = false;
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.warnGain = null;
    this.ambGain = null;
    this.stormGain = null;
    this.comp = null;
    this.masterBase = this.low ? 0.82 : this.mid ? 0.90 : 0.98;
    this.masterVol = 1;

    this.t = 0;
    this.storm = 0;
    this.bellT = 3;
    this.theme = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.musicVol = 1;
    this.sfxVol = 1;
    this.masterVol = 1;
    this.sceneK = 1;
    this._scene = 'menu';
    this._biome = opts.biome && BIOMES.includes(opts.biome) ? opts.biome : null;

    this._noiseBuf = null;
    this._canPan = false;
    this._bgPaused = false;
    this._last = {};
    this._xpChain = 0;
    this._xpChainT = -9;
    this._warnDuck = 0;
    this._warnDuckOn = false;

    this._maxMusic = this.low ? 10 : this.mid ? 16 : 26;
    this._maxSfx = this.low ? 8 : this.mid ? 14 : 22;
    this._maxWarn = this.low ? 4 : 8;
    this._voices = { music: [], sfx: [], warn: [] };

    this._mix = { menu: 0, calm: 0, rise: 0, clash: 0, boss: 0, boss2: 0, danger: 0, result: 0 };
    this._intensity = 0.08;
    this._density = 0;
    this._bossMix = 0;
    this._boss2 = 0;
    this._bossHp = 1;
    this._dangerMix = 0;
    this._win = false;
    this._sceneDuck = 1;
    this._envMix = { reef: 0, ice: 0, village: 0, graveyard: 0, trench: 0 };
    this._env = null;
    this._envCueT = 3.5;

    this.musicStep = 0;
    this._musicT = 0.05;
    this._stepDur = 0.24;
    this._hbT = 0;
    this._bar = 0;

    try {
      this.ctx = this._injectedCtx || this._createContext();
      if (!this.ctx) return;
      this._buildGraph();
      this._buildNoise();
      if (!this._noAmbient) this._buildAmbient();
      this.ok = true;
    } catch (e) {
      this.error = String((e && e.message) || e || '');
      this.ok = false;
    }
  }

  _createContext() {
    try {
      if (typeof tt !== 'undefined') {
        if (typeof tt.createWebAudioContext === 'function') {
          const a = tt.createWebAudioContext();
          if (a) return a;
        }
        if (typeof tt.getAudioContext === 'function') {
          const b = tt.getAudioContext();
          if (b) return b;
        }
      }
    } catch (e) {  }
    try {
      const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (AC) return new AC();
    } catch (e) {  }
    return null;
  }

  _gain(v, dest) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    if (dest) g.connect(dest);
    return g;
  }

  _buildGraph() {
    const ctx = this.ctx;
    let out = ctx.destination;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const c = ctx.createDynamicsCompressor();
      c.threshold.value = -18;
      c.knee.value = 12;
      c.ratio.value = 10;
      c.attack.value = 0.003;
      c.release.value = 0.24;
      c.connect(ctx.destination);
      this.comp = c;
      out = c;
    }
    this.master = this._gain(this.masterBase * this.masterVol, out);
    this.musicGain = this._gain(1, this.master);
    this.sfxGain = this._gain(1, this.master);
    this.warnGain = this._gain(1, this.master);
    this._canPan = !this.low && typeof ctx.createStereoPanner === 'function';

    this._layer = {};
    for (const name of ['menu', 'calm', 'rise', 'clash', 'boss', 'boss2', 'danger', 'result']) {
      this._layer[name] = this._gain(0, this.musicGain);
    }
  }

  _buildNoise() {
    const secs = this.low ? 1 : 2;
    const len = Math.floor(this.ctx.sampleRate * secs);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
  }

  _buildAmbient() {
    const ctx = this.ctx;
    this.ambGain = this._gain(0.026, this.musicGain);

    const osc = (freq, type, amp) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = this._gain(amp, this.ambGain);
      o.connect(g);
      o.start();
    };
    osc(55, 'sine', 0.55);
    if (!this.low) osc(82.4, 'triangle', 0.35);

    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    this.stormGain = this._gain(0, this.musicGain);
    src.connect(lp);
    lp.connect(this.stormGain);
    src.start();

    this._env = {};
    for (const key of BIOMES) this._env[key] = this._gain(0, this.ambGain);
    for (const key of BIOMES) {
      const def = ENV_DEFS[key];
      const n = this.low ? 1 : def.layers.length;
      for (let i = 0; i < n; i++) {
        const L = def.layers[i];
        if (L.f) {
          const o = ctx.createOscillator();
          o.type = L.type;
          o.frequency.value = L.f;
          if (L.detune && o.detune) o.detune.value = L.detune;
          const g = this._gain(L.g, this._env[key]);
          o.connect(g);
          o.start();
        } else if (L.noise && this._noiseBuf) {
          const ns = ctx.createBufferSource();
          ns.buffer = this._noiseBuf;
          ns.loop = true;
          const f = ctx.createBiquadFilter();
          f.type = L.type;
          f.frequency.value = L.noise;
          if (L.q) f.Q.value = L.q;
          const g = this._gain(L.g, this._env[key]);
          ns.connect(f);
          f.connect(g);
          ns.start();
        }
      }
    }
  }

  unlock() {
    if (!this.ok || this._bgPaused) return;
    try {
      if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
    } catch (e) {  }
  }

  suspend() {
    if (!this.ok) return;
    this._bgPaused = true;
    try {
      const st = this.ctx.state;
      if ((!st || st === 'running') && this.ctx.suspend) this.ctx.suspend();
    } catch (e) {  }
  }

  resume() {
    if (!this.ok) return;
    this._bgPaused = false;
    try {
      if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
    } catch (e) {  }
    this._musicT = 0.06;
    this._hbT = 0;
    this._pruneVoices('music');
    this._pruneVoices('sfx');
    this._pruneVoices('warn');
    this._applySfxGain(this.sfxOn ? this.sfxVol : 0, 0.06);
    this._ramp(this.musicGain, this.musicOn ? this.musicVol : 0, 0.08);
  }

  resetRun() {
    this.storm = 0;
    this.bellT = 1.5;
    this._intensity = 0.08;
    this._density = 0;
    this._bossMix = 0;
    this._boss2 = 0;
    this._bossHp = 1;
    this._dangerMix = 0;
    this._xpChain = 0;
    this._xpChainT = -9;
    this._warnDuck = 0;
    this._warnDuckOn = false;
    this._envCueT = 3.5;
  }

  setTheme(name) {
    if (!this.ok || this.theme === name) return;
    if (name !== 'menu' && name !== 'game' && name !== 'boss' && name !== 'result') return;
    const prev = this.theme;
    this.theme = name;
    if (!prev || name === 'menu' || (name === 'result' && prev !== 'result')) {
      this.musicStep = 0;
      this._musicT = 0.04;
    }
  }

  setBiome(b) {
    if (!this.ok || !BIOMES.includes(b)) return;
    this._biome = b;
  }

  setMasterVolume(v) {
    const k = Math.max(0, Math.min(1, Number(v) || 0));
    this.masterVol = k;
    this._ramp(this.master, this.masterBase * k, 0.06);
  }

  _applySfxGain(base, time = 0.06) {
    const duck = this._warnDuckOn ? 0.42 : 1;
    // 关键总线直接赋值：静音/预警闪避必须精确且不被浏览器音频图空闲时跳过
    try { if (this.sfxGain) this.sfxGain.gain.value = base * duck; } catch (e) {  }
    try { if (this.warnGain) this.warnGain.gain.value = base; } catch (e) {  }
  }

  setMusicOn(on) {
    this.musicOn = !!on;
    this._ramp(this.musicGain, on ? this.musicVol : 0, 0.08);
  }

  setSfxOn(on) {
    this.sfxOn = !!on;
    this._applySfxGain(on ? this.sfxVol : 0, 0.06);
  }

  setMusicVolume(v) {
    const k = Math.max(0, Math.min(1, Number(v) || 0));
    this.musicVol = k;
    this._ramp(this.musicGain, this.musicOn ? k : 0, 0.08);
  }

  setSfxVolume(v) {
    const k = Math.max(0, Math.min(1, Number(v) || 0));
    this.sfxVol = k;
    this._applySfxGain(this.sfxOn ? k : 0, 0.06);
  }

  _ramp(node, target, time) {
    if (!node) return;
    try {
      const g = node.gain;
      const now = this.ctx.currentTime;
      const t = Math.max(0.008, time || 0.06);
      if (g.cancelScheduledValues) g.cancelScheduledValues(now);
      if (g.setTargetAtTime) g.setTargetAtTime(target, now, t);
      else g.value = target;
    } catch (e) {  }
  }

  _duckForWarn(sec = 0.55) {
    if (!this.ok) return;
    this._warnDuck = Math.max(this._warnDuck || 0, sec);
    if (!this._warnDuckOn) {
      this._warnDuckOn = true;
      const base = this.sfxOn ? this.sfxVol : 0;
      try { if (this.sfxGain) this.sfxGain.gain.value = base * 0.42; } catch (e) {  }
      this._ramp(this.musicGain, (this.musicOn ? this.musicVol : 0) * 0.82, 0.05);
    }
  }

  update(dt, state = {}) {
    if (!this.ok) return;
    this.t += dt;
    const scene = state.scene || 'game';
    this._scene = scene;
    if (state.biome) this.setBiome(state.biome);

    if (this._warnDuck > 0) {
      this._warnDuck = Math.max(0, this._warnDuck - dt);
      if (this._warnDuck <= 0 && this._warnDuckOn) {
        this._warnDuckOn = false;
        this._applySfxGain(this.sfxOn ? this.sfxVol : 0, 0.12);
        this._ramp(this.musicGain, this.musicOn ? this.musicVol : 0, 0.15);
      }
    }

    const running = !this.ctx.state || this.ctx.state === 'running';

    const duckTarget = scene === 'menu' ? 0.72 : scene === 'levelup' ? 0.4
      : scene === 'paused' ? 0.22 : scene === 'result' ? 0.85 : 1;
    this._sceneDuck += (duckTarget - this._sceneDuck) * Math.min(1, dt * 3.2);

    const want = Math.max(0, Math.min(1, state.storm || 0)) + (state.boss ? 0.3 : 0);
    this.storm += (Math.min(1.2, want) - this.storm) * Math.min(1, dt * 0.7);

    if (this.stormGain) this.stormGain.gain.value = (0.01 + this.storm * 0.052) * this._sceneDuck;
    if (this.ambGain) this.ambGain.gain.value = (0.024 + this.storm * 0.012) * (0.75 + this._sceneDuck * 0.25);
    if (this._env) {
      for (const key of BIOMES) {
        const target = this._biome === key ? 1 : 0;
        this._envMix[key] += (target - this._envMix[key]) * Math.min(1, dt * (this._biome === key ? 1.1 : 0.9));
        try { this._env[key].gain.value = this._envMix[key]; } catch (e) {  }
      }
    }

    if (scene === 'game') {
      const timeK = clamp((state.t || 0) / 180, 0, 1);
      const density = clamp(state.density || 0, 0, 1);
      const hp = state.hp == null ? 1 : clamp(state.hp, 0, 1);
      const bossOn = state.boss ? 1 : 0;
      const bossHp = state.bossHp == null ? 1 : clamp(state.bossHp, 0, 1);
      const bossP2 = state.bossPhase != null ? (state.bossPhase >= 2 ? 1 : 0) : (bossHp <= 0.5 ? 1 : 0);
      this._density += (density - this._density) * Math.min(1, dt * 2.2);
      this._bossMix += (bossOn - this._bossMix) * Math.min(1, dt * 2.4);
      this._boss2 += (bossP2 - this._boss2) * Math.min(1, dt * 2.6);
      this._bossHp += (bossHp - this._bossHp) * Math.min(1, dt * 1.6);
      const dangerTarget = smooth(0.55, 0.12, hp);
      this._dangerMix += (dangerTarget - this._dangerMix) * Math.min(1, dt * 1.8);
      const target = clamp(
        0.1 + timeK * 0.36 + this._density * 0.3 + (1 - hp) * 0.2 +
        this._bossMix * (0.42 + (1 - this._bossHp) * 0.16),
        0, 1.3
      );
      this._intensity += (target - this._intensity) * Math.min(1, dt * 1.5);
    } else if (scene === 'menu') {
      this._intensity += (0.05 - this._intensity) * Math.min(1, dt * 1.2);
      this._bossMix += (0 - this._bossMix) * Math.min(1, dt * 1.5);
      this._boss2 += (0 - this._boss2) * Math.min(1, dt * 1.5);
      this._dangerMix += (0 - this._dangerMix) * Math.min(1, dt * 1.5);
    } else if (scene === 'result') {
      this._win = !!state.win;
      this._bossMix += (0 - this._bossMix) * Math.min(1, dt * 1.5);
      this._boss2 += (0 - this._boss2) * Math.min(1, dt * 1.5);
      this._dangerMix += (0 - this._dangerMix) * Math.min(1, dt * 1.5);
    }

    const I = this._intensity;
    const tgt = { menu: 0, calm: 0, rise: 0, clash: 0, boss: 0, boss2: 0, danger: 0, result: 0 };
    if (scene === 'menu') {
      tgt.menu = 1;
    } else if (scene === 'result') {
      tgt.result = 1;
    } else {
      tgt.calm = 1 - smooth(0.18, 0.62, I);
      tgt.rise = smooth(0.13, 0.46, I) * (1 - smooth(0.8, 1.05, I) * 0.65);
      tgt.clash = smooth(0.56, 0.94, I);
      tgt.boss = this._bossMix;
      tgt.boss2 = this._bossMix * this._boss2;
      tgt.danger = this._dangerMix;
    }
    for (const k in this._mix) {
      this._mix[k] += (tgt[k] - this._mix[k]) * Math.min(1, dt * 2.0);
      try { this._layer[k].gain.value = this._mix[k] * this._sceneDuck; } catch (e) {  }
    }

    if (!running || this._bgPaused) return;
    if (!this.musicOn) { this._musicT = 0.12; return; }

    this._updateEnv(dt);

    this.bellT -= dt;
    if (this.bellT <= 0) {
      this.bellT = 8.5 - this.storm * 4.5 + Math.random() * 4;
      this._bell();
    }

    const heart = Math.max(this._mix.boss, this._mix.danger);
    if (heart > 0.12) {
      this._hbT -= dt;
      if (this._hbT <= 0) {
        this._heartbeat(clamp(heart, 0.15, 1));
        const urgency = this._bossMix * (1 - this._bossHp) * 0.28;
        this._hbT = Math.max(0.42, 1.25 - heart * 0.55 - urgency);
      }
    } else {
      this._hbT = 0.45;
    }

    let bpm = 62;
    if (this.theme === 'menu') bpm = 56;
    else if (this.theme === 'result') bpm = this._win ? 56 : 50;
    else bpm = 64 + this._intensity * 42 + this._bossMix * 10 + this._boss2 * 6;
    this._stepDur = clamp(60 / bpm / 4, 0.052, 0.24);

    this._musicT -= dt;
    let guard = 0;
    while (this._musicT <= 0 && guard++ < 3) {
      this._musicStep();
      this._musicT += this._stepDur;
    }
  }

  _updateEnv(dt) {
    if (!this._env || !this._biome) return;
    this._envCueT -= dt;
    if (this._envCueT > 0) return;
    this._envCueT = (this.low ? 7.5 : 4.2) + Math.random() * 2.4;
    this._playEnvCue(this._biome);
  }

  _playEnvCue(b) {
    if (!this._env || !BIOMES.includes(b)) return;
    const bus = this._env[b];
    if (b === 'reef') {
      const f = pick([392, 440, 523]);
      this._tone(f, 'sine', 0.18, 0.022, { bus, track: 'music', slide: 1.35 });
      this._tone(f * 1.5, 'sine', 0.14, 0.012, { bus, track: 'music', delay: 0.07 });
    } else if (b === 'ice') {
      this._tone(1174, 'sine', 0.32, 0.014, { bus, track: 'music', slide: 0.92 });
      this._tone(1760, 'sine', 0.24, 0.008, { bus, track: 'music', delay: 0.08 });
    } else if (b === 'village') {
      this._tone(262, 'triangle', 0.42, 0.022, { bus, track: 'music' });
      this._tone(392, 'triangle', 0.36, 0.013, { bus, track: 'music', delay: 0.12 });
    } else if (b === 'graveyard') {
      this._noise(0.16, 0.026, 520, 'bandpass', { bus, track: 'music', q: 1.6, sweep: 280 });
      this._tone(73.4, 'triangle', 0.46, 0.03, { bus, track: 'music', slide: 0.94 });
    } else {
      this._tone(32, 'sine', 0.65, 0.05, { bus, track: 'music', slide: 0.86 });
      this._noise(0.44, 0.022, 130, 'lowpass', { bus, track: 'music', sweep: 70 });
    }
  }

  _musicStep() {
    const step = this.musicStep++ & 15;
    const bar = Math.floor(this.musicStep / 16);
    if (this.theme === 'result') this._resultStep(step, bar);
    else if (this.theme === 'menu') this._menuStep(step, bar);
    else this._runStep(step, bar);
  }

  _runStep(step, bar) {
    const L = this._layer;
    const density = this._density;
    const calm = this._mix.calm;
    const rise = this._mix.rise;
    const clash = this._mix.clash;
    const boss = this._mix.boss;
    const boss2 = this._mix.boss2 || 0;
    const danger = this._mix.danger;

    if (calm > 0.05) {
      if (step % 8 === 0) {
        this._tone(110, 'sine', 3.6, 0.013 * calm, { bus: L.calm, track: 'music', attack: 0.7 });
        this._tone(164.8, 'sine', 3.2, 0.008 * calm, { bus: L.calm, track: 'music', attack: 0.8 });
      }
      if ((step === 2 || step === 10) && Math.random() < 0.55) {
        const semi = pick(PENTA);
        this._tone(semiToHz(220, semi), 'sine', 2.4, 0.011 * calm, { bus: L.calm, track: 'music' });
      }
    }

    if (rise > 0.08) {
      if (step % 2 === 0) {
        const semi = step % 4 === 0 ? 0 : 3;
        this._tone(semiToHz(55, semi), 'triangle', 0.18, 0.017 * rise, { bus: L.rise, track: 'music' });
      }
      if (step % 2 === 0 && Math.random() < 0.5 + density * 0.28) {
        const semi = pick([0, 3, 7, 10, 12, 15]);
        this._tone(semiToHz(110, semi), 'triangle', 0.12, 0.008 * rise, {
          bus: L.rise, track: 'music', pan: rnd(-0.35, 0.35),
        });
      }
      if (step === 0 && bar % 2 === 0 && !this.low) {
        this._noise(1.6, 0.0055 * rise, 480, 'bandpass', {
          bus: L.rise, track: 'music', sweep: 1900, q: 1.4,
        });
      }
    }

    if (clash > 0.06) {
      if (step % 4 === 0 || (step === 14 && Math.random() < 0.22)) this._kick(0.042 * clash);
      if (step === 4 || step === 12) this._snare(0.032 * clash);
      else if (!this.low && step % 4 === 2 && Math.random() < 0.12 + density * 0.2) {
        this._snare(0.016 * clash);
      }
      if (!this.low && Math.random() < 0.22 + density * 0.3) {
        this._noise(0.03, 0.0045 * clash, 6500, 'highpass', {
          bus: L.clash, track: 'music', pan: rnd(-0.5, 0.5),
        });
      }
      if (step === 0 || step === 8) {
        this._tone(55, 'sawtooth', 0.36, 0.011 * clash, { bus: L.clash, track: 'music', attack: 0.03 });
        this._tone(82.5, 'sawtooth', 0.34, 0.007 * clash, { bus: L.clash, track: 'music', attack: 0.03, detune: 6 });
      }
      if (step === 0 && bar % 2 === 0) {
        this._tone(110, 'sine', 2.4, 0.011 * clash, { bus: L.clash, track: 'music', attack: 1.1 });
        this._tone(116.5, 'sine', 2.4, 0.009 * clash, { bus: L.clash, track: 'music', attack: 1.2 });
      }
    }

    if (boss > 0.12) {
      if (step % 4 === 2) {
        this._noise(0.1, 0.014 * boss, 880, 'bandpass', { bus: L.boss, track: 'music', q: 2.2 });
      }
      if (step === 0 && bar % 2 === 1) {
        this._tone(55, 'sawtooth', 1.8, 0.011 * boss, { bus: L.boss, track: 'music', attack: 0.6 });
        this._tone(58.3, 'sawtooth', 1.8, 0.007 * boss, { bus: L.boss, track: 'music', attack: 0.7 });
      }
      if (step === 6 && Math.random() < 0.5) {
        this._tone(880, 'sine', 0.6, 0.007 * boss, { bus: L.boss, track: 'music', slide: 0.96 });
      }
    }

    if (boss2 > 0.12) {
      if (step % 4 === 0) {
        this._tone(116, 'sine', 0.14, 0.046 * boss2, { bus: L.boss2, track: 'music', slide: 0.42 });
        this._noise(0.05, 0.02 * boss2, 170, 'lowpass', { bus: L.boss2, track: 'music' });
      }
      if (step === 2 || step === 10) {
        this._tone(73.4, 'sawtooth', 0.8, 0.017 * boss2, { bus: L.boss2, track: 'music', attack: 0.05 });
      }
      if (step === 4 || step === 12) {
        this._noise(0.16, 0.026 * boss2, 260, 'bandpass', { bus: L.boss2, track: 'music', q: 1.6, sweep: 190 });
      }
      if (step % 8 === 6) {
        this._tone(932, 'square', 0.11, 0.008 * boss2, { bus: L.boss2, track: 'music', slide: 0.85 });
      }
      if (!this.low && step === 14) {
        this._tone(146.8, 'triangle', 0.3, 0.012 * boss2, { bus: L.boss2, track: 'music', slide: 1.18 });
      }
    }

    if (danger > 0.12 && step === 0 && bar % 2 === 0) {
      this._tone(110, 'sine', 2.2, 0.009 * danger, { bus: L.danger, track: 'music', attack: 0.9 });
      this._tone(104, 'sine', 2.2, 0.007 * danger, { bus: L.danger, track: 'music', attack: 1.0 });
    }
  }

  _kick(gain) {
    const bus = this._layer.clash;
    this._tone(118, 'sine', 0.17, gain, { bus, track: 'music', slide: 0.38 });
    this._noise(0.06, gain * 0.45, 180, 'lowpass', { bus, track: 'music' });
  }

  _snare(gain) {
    const bus = this._layer.clash;
    this._noise(0.09, gain, 1800, 'bandpass', { bus, track: 'music', q: 1.2 });
    this._tone(190, 'triangle', 0.07, gain * 0.45, { bus, track: 'music' });
  }

  _heartbeat(k) {
    const bus = this._bossMix > 0.5 ? this._layer.boss : this._layer.danger;
    this._tone(64, 'sine', 0.2, 0.05 * k, { bus, track: 'music', slide: 0.55 });
    this._tone(58, 'sine', 0.2, 0.035 * k, { bus, track: 'music', slide: 0.6, delay: 0.19 });
  }

  _menuStep(step, bar) {
    const L = this._layer.menu;
    if (step === 0 || step === 8) {
      this._tone(110, 'sine', 4.2, 0.012, { bus: L, track: 'music', attack: 0.9 });
      this._tone(164.8, 'sine', 3.8, 0.008, { bus: L, track: 'music', attack: 1.0 });
    }
    if (step === 0) {
      this._tone(55, 'triangle', 3.6, 0.009, { bus: L, track: 'music', attack: 0.8 });
    }
    if ((step === 2 || step === 6 || step === 10 || step === 14) && Math.random() < 0.58) {
      const semi = pick(PENTA) + 12;
      this._tone(semiToHz(110, semi), 'sine', 2.8, 0.013, { bus: L, track: 'music' });
    }
    if (step === 0 && bar % 3 === 0) {
      this._noise(2.4, 0.004, 520, 'bandpass', { bus: L, track: 'music', sweep: 900, q: 1.1 });
    }
  }

  _resultStep(step, bar) {
    const L = this._layer.result;
    const win = this._win;
    const chords = win
      ? [[0, 4, 7, 12], [-3, 1, 4, 9], [-5, 0, 4, 7], [0, 4, 7, 12]]
      : [[0, 3, 7, 12], [-2, 2, 5, 10], [-4, 1, 5, 8], [-5, 0, 3, 7]];
    const chord = chords[bar % chords.length];
    if (step === 0) {
      for (const semi of chord) {
        this._tone(semiToHz(110, semi), 'sine', 5.2, 0.011, { bus: L, track: 'music', attack: 1.0 });
      }
      this._tone(semiToHz(55, chord[0]), 'triangle', 4.8, 0.009, { bus: L, track: 'music', attack: 0.9 });
    }
    if (step === 4 || step === 8 || step === 12) {
      if (Math.random() < 0.7) {
        const mel = win ? [12, 16, 19, 24, 27] : [12, 10, 7, 5, 3, 0];
        const semi = pick(mel);
        this._tone(semiToHz(110, semi), 'sine', 2.4, 0.014, { bus: L, track: 'music' });
      }
    }
    if (win && step === 0 && bar === 0) {
      this._noise(1.2, 0.006, 2600, 'highpass', { bus: L, track: 'music', sweep: 5200 });
    }
  }

  _bell() {
    const f = semiToHz(220, pick(PENTA));
    this._tone(f, 'sine', 3.2, 0.026, { bus: this.ambGain, track: 'music' });
    this._tone(f * 2, 'sine', 2.2, 0.012, { bus: this.ambGain, track: 'music', delay: 0.05 });
  }

  _pruneVoices(kind) {
    const arr = this._voices[kind];
    if (!arr) return;
    const now = this.ctx ? this.ctx.currentTime : 0;
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i] <= now) arr.splice(i, 1);
    }
  }

  _hasVoice(kind) {
    const arr = this._voices[kind];
    if (!arr) return false;
    this._pruneVoices(kind);
    const max = kind === 'music' ? this._maxMusic : kind === 'warn' ? this._maxWarn : this._maxSfx;
    return arr.length < max;
  }

  _trackVoice(kind, dur) {
    const arr = this._voices[kind];
    if (!arr) return;
    arr.push(this.ctx.currentTime + dur + 0.06);
  }

  _can(key, gap) {
    const g = this.low ? gap * 1.35 : gap;
    const now = this.t;
    if ((this._last[key] || -99) + g > now) return false;
    this._last[key] = now;
    return true;
  }

  _tone(freq, type, dur, gain, o = {}) {
    if (!this.ok) return null;
    if (o.track && !this._hasVoice(o.track)) return null;
    try {
      const ctx = this.ctx;
      const t0 = ctx.currentTime + (o.delay || 0);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const f0 = Math.max(20, freq);
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t0);
      if (o.slide) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, f0 * o.slide), t0 + dur);
      }
      if (o.detune) osc.detune.setValueAtTime(o.detune, t0);
      const peak = Math.max(0.0002, Math.min(0.5, gain));
      const atk = Math.max(0.004, Math.min(o.attack || 0.01, dur * 0.6));
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + atk);
      if (o.hold) g.gain.setValueAtTime(peak, t0 + Math.min(o.hold, dur * 0.85));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      this._connect(g, o);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
      if (o.track) this._trackVoice(o.track, (o.delay || 0) + dur);
      return osc;
    } catch (e) { return null; }
  }

  _noise(dur, gain, freq, type = 'lowpass', o = {}) {
    if (!this.ok || !this._noiseBuf) return null;
    if (o.track && !this._hasVoice(o.track)) return null;
    try {
      const ctx = this.ctx;
      const t0 = ctx.currentTime + (o.delay || 0);
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (o.sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.sweep), t0 + dur);
      if (o.q) f.Q.value = o.q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, Math.min(0.5, gain)), t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      this._connect(g, o);
      const bufDur = this._noiseBuf.duration;
      const looping = dur > bufDur - 0.05;
      src.loop = looping;
      const maxOff = Math.max(0, (looping ? bufDur : bufDur - dur) - 0.02);
      const off = o.offset != null ? clamp(o.offset, 0, maxOff) : Math.random() * maxOff;
      src.start(t0, off);
      src.stop(t0 + dur + 0.03);
      if (o.track) this._trackVoice(o.track, (o.delay || 0) + dur);
      return src;
    } catch (e) { return null; }
  }

  _connect(g, o) {
    const bus = o.bus || (o.warn ? this.warnGain : this.sfxGain);
    if (o.pan && this._canPan) {
      try {
        const p = this.ctx.createStereoPanner();
        p.pan.value = clamp(o.pan, -1, 1);
        g.connect(p);
        p.connect(bus);
        return;
      } catch (e) {  }
    }
    g.connect(bus);
  }

  _warnOpts(extra = {}) {
    return { track: 'warn', warn: true, ...extra };
  }

  _bossShowSound(name) {
    const m = /^boss(Rise|Phase|Kill)_(reef|ice|village|graveyard|trench)$/.exec(name);
    if (!m) return;
    if (!this._can(name, 0.32)) return;
    const seg = m[1];
    const type = m[2];
    const isWarn = seg !== 'Kill';
    const sfx = isWarn ? this._warnOpts() : { track: 'sfx' };
    const low = this.low;
    const base = {
      reef: { root: 74, wave: 'triangle', hi: 392, noise: 420, ntype: 'bandpass', nsweep: 720, slide: seg === 'Rise' ? 1.18 : seg === 'Phase' ? 1.42 : 0.86 },
      ice: { root: 196, wave: 'sine', hi: 1174, noise: 3400, ntype: 'highpass', nsweep: 5200, slide: seg === 'Rise' ? 1.25 : seg === 'Phase' ? 1.55 : 0.7 },
      village: { root: 110, wave: 'sawtooth', hi: 330, noise: 900, ntype: 'bandpass', nsweep: 220, slide: seg === 'Rise' ? 1.3 : seg === 'Phase' ? 1.5 : 0.75 },
      graveyard: { root: 55, wave: 'square', hi: 185, noise: 1600, ntype: 'bandpass', nsweep: 380, slide: seg === 'Rise' ? 1.15 : seg === 'Phase' ? 1.36 : 0.8 },
      trench: { root: 42, wave: 'sawtooth', hi: 126, noise: 160, ntype: 'lowpass', nsweep: 760, slide: seg === 'Rise' ? 1.32 : seg === 'Phase' ? 1.65 : 0.6 },
    }[type];
    if (!base) return;
    if (isWarn) this._duckForWarn(seg === 'Phase' ? 0.85 : 0.7);
    if (seg === 'Rise') {
      const dur = 1.8;
      this._tone(base.root, base.wave, dur, 0.105, { ...sfx, slide: base.slide });
      this._noise(dur * 0.9, 0.085, base.noise, base.ntype, { ...sfx, sweep: base.nsweep });
      if (!low) {
        this._tone(base.root * 2, 'triangle', 1.2, 0.04, { ...sfx, delay: 0.22, slide: 0.86 });
        this._tone(base.hi, 'sine', 0.7, 0.026, { ...sfx, delay: 0.42, slide: 1.04 });
      }
    } else if (seg === 'Phase') {
      const dur = 1.05;
      this._tone(base.root * 1.5, base.wave, dur * 0.8, 0.10, { ...sfx, slide: base.slide });
      this._tone(base.root * 2.25, 'triangle', dur * 0.6, 0.045, { ...sfx, delay: 0.12, slide: 1.48 });
      this._noise(dur * 0.85, 0.075, base.noise * 1.5, base.ntype, { ...sfx, sweep: base.nsweep * 1.3, q: 1.6 });
      if (!low) this._tone(base.hi * 1.5, 'sine', 0.55, 0.03, { ...sfx, delay: 0.28, slide: 1.3 });
    } else {
      const dur = 1.55;
      this._tone(base.root * 0.75, 'sine', dur, 0.12, { ...sfx, slide: 0.52 });
      this._tone(base.root, base.wave, dur * 0.72, 0.08, { ...sfx, slide: 0.62 });
      this._noise(dur * 0.85, 0.10, base.noise, base.ntype, { ...sfx, sweep: base.nsweep * 0.4 });
      if (!low) {
        this._tone(base.hi, 'sine', 0.85, 0.032, { ...sfx, delay: 0.28, slide: 1.32 });
        this._tone(base.hi * 1.5, 'triangle', 0.75, 0.024, { ...sfx, delay: 0.42, slide: 1.18 });
      }
    }
  }

  _uiTone(freq, dur, sfx) {
    this._tone(freq, UI_SFX_SPEC.wave, dur, UI_SFX_SPEC.gain, { ...sfx, attack: 0.004 });
  }

  uiSfxInfo() {
    return {
      classes: { ...UI_SFX },
      spec: { ...UI_SFX_SPEC },
      sfxOn: this.sfxOn,
      sfxVol: this.sfxVol,
      musicVol: this.musicVol,
      masterVol: this.masterVol,
    };
  }

  mixState() {
    return {
      theme: this.theme,
      scene: this._scene,
      biome: this._biome,
      mix: { ...this._mix },
      envMix: { ...this._envMix },
      warningDuck: { t: +this._warnDuck.toFixed(3), active: this._warnDuckOn },
      musicStep: this.musicStep,
    };
  }

  audioState() {
    const gv = (n) => {
      if (!n) return null;
      try { return +Number(n.gain.value).toFixed(4); } catch (e) { return null; }
    };
    return {
      ok: this.ok,
      tier: this.tier,
      ctxState: this.ctx ? this.ctx.state : '',
      theme: this.theme,
      scene: this._scene,
      biome: this._biome,
      paused: this._bgPaused,
      musicOn: this.musicOn,
      sfxOn: this.sfxOn,
      masterVol: this.masterVol,
      musicVol: this.musicVol,
      sfxVol: this.sfxVol,
      gains: {
        master: gv(this.master), music: gv(this.musicGain), sfx: gv(this.sfxGain),
        warn: gv(this.warnGain), amb: gv(this.ambGain), storm: gv(this.stormGain),
      },
      warningDuckOn: this._warnDuckOn,
      mix: { ...this._mix },
      layerGains: Object.fromEntries(Object.keys(this._layer || {}).map((k) => {
        try { return [k, +Number(this._layer[k].gain.value).toFixed(4)]; } catch (e) { return [k, null]; }
      })),
      envMix: { ...this._envMix },
    };
  }

  play(name, opts = {}) {
    if (!this.ok || this._bgPaused || !this.sfxOn || this.sfxVol <= 0.001) return;
    if (/^boss(Rise|Phase|Kill)_/.test(name)) { this._bossShowSound(name); return; }
    const sfx = { track: 'sfx' };
    switch (name) {
      case 'cannon':
      case 'heavyCannon':
      case 'cannonBranch': {
        // 新战斗音色「湿润炮口」：低频圆润下潜 + 三角铜管中频 + 低通海雾，不使用方波/尖高频。
        const heavy = name !== 'cannon' || !!opts.branch || !!opts.heavy;
        const pan = rnd(-0.07, 0.07);
        if (heavy) {
          if (!this._can('heavyCannon', 0.11)) return;
          this._tone(62 * rnd(0.95, 1.05), 'sine', 0.24, 0.06, { ...sfx, slide: 0.48, attack: 0.006, pan });
          this._tone(168 * rnd(0.96, 1.04), 'triangle', 0.125, 0.016, { ...sfx, slide: 0.62, attack: 0.006, pan });
          this._noise(0.22, 0.034, 520, 'lowpass', { ...sfx, sweep: 150, q: 0.7, pan });
          if (!this.low) this._noise(0.05, 0.008, 1350, 'bandpass', { ...sfx, delay: 0.005, sweep: 700, q: 1.3, pan });
        } else {
          if (!this._can('cannon', 0.095)) return;
          const f = 104 * rnd(0.95, 1.05);
          this._tone(f, 'sine', 0.15, 0.048, { ...sfx, slide: 0.5, attack: 0.005, pan });
          this._tone(f * 2.23, 'triangle', 0.075, 0.013, { ...sfx, slide: 0.64, attack: 0.005, pan });
          this._noise(0.135, 0.024, 760, 'lowpass', { ...sfx, sweep: 230, q: 0.7, pan });
          if (!this.low) this._noise(0.032, 0.0055, 1500, 'bandpass', { ...sfx, delay: 0.004, sweep: 800, q: 1.2, pan });
        }
        break;
      }
      case 'hit': {
        // 长夜灯下 · 命中音收敛：由「高频噪声爆点」改为克制的闷木/绒布敲击——
        // 更短的衰减、更低的能量、更宽的节流间隔；让炮口/雷击/撞角等主音色占节奏位，
        // 命中只在耳侧留一个轻轻的"答"，不再盖住 BGM 与发射节奏。
        if (!this._can('hit', 0.09)) return;
        const src = opts.src || 'cannon';
        const target = opts.target || '';
        if (target === 'boss') {
          this._tone(72, 'sine', 0.15, 0.048, { ...sfx, slide: 0.58 });
          this._noise(0.12, 0.032, 380, 'lowpass', { ...sfx, q: 0.7 });
          break;
        }
        if (target === 'elite') {
          this._noise(0.085, 0.030, 1100, 'bandpass', { ...sfx, q: 1.8, sweep: 760 });
          this._tone(420, 'triangle', 0.07, 0.011, { ...sfx, slide: 0.7 });
          break;
        }
        const fam = FAMILY_VOICES[opts.family] || FAMILY_VOICES[FAMILY_OF_SRC[src]];
        const v = (opts.family && FAMILY_VOICES[opts.family]) || HIT_VOICES[src] || fam;
        const fk = opts.family === 'chain' || src === 'lightning' || src === 'ricochet' ? 1.25 : 1;
        if (v) {
          const g = v.gain || 1;
          const dur = Math.min(0.05, Math.max(0.036, v.dur * 0.72));
          const nf = v.filter === 'bandpass' ? (v.noise || 900) : (v.noise || 1400) * 0.55;
          this._noise(dur, 0.011 * g * fk * rnd(0.86, 1.08), nf * rnd(0.9, 1.14), v.filter === 'bandpass' ? 'bandpass' : 'lowpass',
            { ...sfx, q: Math.max(1.1, (v.q || 0.8) + 0.35) });
          if (!this.low) this._tone(Math.min(520, v.f * 0.62) * rnd(0.94, 1.06), 'triangle', 0.05, 0.009 * g * fk, { ...sfx, slide: 0.72 });
        } else {
          this._noise(0.036, 0.011 * rnd(0.86, 1.08), 820 * rnd(0.9, 1.15), 'bandpass', { ...sfx, sweep: 460, q: 1.25 });
          if (!this.low) this._tone(rnd(300, 420), 'triangle', 0.05, 0.009, { ...sfx, slide: 0.72 });
        }
        break;
      }
      case 'charge':
      case 'chargeBranch': {
        if (!this._can('charge', 0.12)) return;
        const branch = name === 'chargeBranch';
        if (opts.back) {
          this._noise(0.2, 0.035, 520, 'bandpass', { ...sfx, sweep: 240, q: 1.2 });
          this._tone(110, 'triangle', 0.18, 0.03, { ...sfx, slide: 0.7 });
        } else {
          this._tone(150, 'sawtooth', 0.24, 0.06, { ...sfx, slide: branch ? 2.1 : 1.8 });
          this._noise(0.24, 0.065, 620, 'bandpass', { ...sfx, sweep: branch ? 2600 : 1900, q: 1.3 });
          this._tone(86, 'triangle', 0.12, 0.05, { ...sfx, delay: 0.05, slide: 0.6 });
          if (!this.low) this._tone(branch ? 360 : 300, 'square', 0.15, 0.022, { ...sfx, delay: 0.02, slide: branch ? 1.9 : 1.5 });
          if (branch) this._noise(0.14, 0.03, 1200, 'bandpass', { ...sfx, delay: 0.06, q: 2.4, sweep: 3200 });
        }
        break;
      }
      case 'ballistaShot': {
        if (!this._can('ballistaShot', 0.16)) return;
        this._tone(opts.hunt ? 260 : 330, 'triangle', 0.18, 0.06, { ...sfx, slide: 0.46 });
        this._noise(0.15, 0.05, 1500, 'bandpass', { ...sfx, sweep: 520, q: 1.7 });
        if (!this.low) {
          this._tone(740, 'square', 0.07, 0.016, { ...sfx, delay: 0.01, slide: 0.78 });
          this._noise(0.09, 0.025, 2800, 'highpass', { ...sfx, delay: 0.02 });
        }
        break;
      }
      case 'ballistaHit': {
        if (!this._can('ballistaHit', 0.1)) return;
        this._tone(290, 'triangle', 0.07, 0.015, { ...sfx, slide: 0.62 });
        this._noise(0.06, 0.017, 1350, 'bandpass', { ...sfx, q: 1.8 });
        break;
      }
      case 'lightningCast':
      case 'lightning': {
        if (!this._can('lightningCast', 0.14)) return;
        this._noise(0.13, 0.05, 3200, 'highpass', { ...sfx, sweep: 1600, q: 0.7 });
        this._tone(1480, 'sawtooth', 0.12, 0.038, { ...sfx, slide: 0.6 });
        this._tone(74, 'sine', 0.14, 0.045, { ...sfx, slide: 0.5 });
        if (!this.low) this._noise(0.06, 0.022, 5200, 'highpass', { ...sfx, delay: 0.04, sweep: 2800 });
        break;
      }
      case 'vortexCast': {
        if (!this._can('vortexCast', 0.2)) return;
        this._tone(420, 'sine', 0.42, 0.05, { ...sfx, slide: 0.32 });
        this._noise(0.38, 0.04, 700, 'bandpass', { ...sfx, sweep: 190, q: 1.4 });
        if (!this.low) this._tone(630, 'triangle', 0.3, 0.018, { ...sfx, delay: 0.06, slide: 0.42 });
        break;
      }
      case 'frostPulse': {
        if (!this._can('frostPulse', 0.32)) return;
        this._tone(1760, 'sine', 0.2, 0.022, { ...sfx, slide: 0.86 });
        this._tone(2350, 'sine', 0.16, 0.012, { ...sfx, delay: 0.03, slide: 0.9 });
        this._noise(0.22, 0.025, 4200, 'highpass', { ...sfx, sweep: 2600 });
        break;
      }
      case 'lanternWave': {
        if (!this._can('lanternWave', 0.4)) return;
        this._tone(392, 'triangle', 0.24, 0.028, { ...sfx, slide: 1.04 });
        this._tone(523, 'sine', 0.2, 0.016, { ...sfx, delay: 0.05, slide: 1.02 });
        this._noise(0.22, 0.014, 1200, 'lowpass', { ...sfx, sweep: 700 });
        break;
      }
      case 'beaconPulse': {
        if (!this._can('beaconPulse', 0.3)) return;
        this._tone(880, 'triangle', 0.16, 0.022, { ...sfx, slide: 1.02 });
        this._tone(1320, 'sine', 0.14, 0.012, { ...sfx, delay: 0.04 });
        break;
      }
      case 'mineThrow': {
        if (!this._can('mineThrow', 0.14)) return;
        this._tone(880, 'sine', 0.16, 0.026, { ...sfx, slide: 0.38 });
        this._noise(0.12, 0.018, 1400, 'bandpass', { ...sfx, sweep: 700, q: 1.1 });
        break;
      }
      case 'mineBoom': {
        if (!this._can('mineBoom', 0.16)) return;
        this._tone(68, 'sine', 0.34, 0.1, { ...sfx, slide: 0.5 });
        this._noise(0.3, 0.08, 420, 'lowpass', { ...sfx, sweep: 140, q: 0.8 });
        this._tone(320, 'square', 0.08, 0.02, { ...sfx, delay: 0.01, slide: 0.62 });
        if (opts.branch && !this.low) this._tone(980, 'triangle', 0.1, 0.014, { ...sfx, delay: 0.08, slide: 0.7 });
        break;
      }
      case 'tether':
      case 'tetherBind': {
        if (!this._can('tetherBind', 0.14)) return;
        this._tone(340, 'triangle', 0.17, 0.03, { ...sfx, slide: 1.55 });
        this._noise(0.15, 0.03, 980, 'bandpass', { ...sfx, sweep: 220, q: 1.8 });
        break;
      }
      case 'tetherSlam': {
        if (!this._can('tetherSlam', 0.16)) return;
        this._tone(118, 'triangle', 0.24, 0.07, { ...sfx, slide: 0.52 });
        this._noise(0.22, 0.05, 620, 'bandpass', { ...sfx, sweep: 210, q: 1.3 });
        if (!this.low) this._tone(1240, 'sine', 0.1, 0.014, { ...sfx, delay: 0.02, slide: 0.7 });
        break;
      }
      case 'tetherSnap': {
        if (!this._can('tetherSnap', 0.14)) return;
        this._noise(0.09, 0.045, 2800, 'highpass', { ...sfx, sweep: 4200 });
        this._tone(660, 'triangle', 0.1, 0.024, { ...sfx, slide: 0.35 });
        break;
      }
      case 'net':
      case 'trawlSnag': {
        if (!this._can('net', 0.14)) return;
        this._noise(0.16, 0.032, 520, 'bandpass', { ...sfx, sweep: 260, q: 1.5 });
        this._tone(148, 'triangle', 0.12, 0.02, { ...sfx, slide: 0.68 });
        if (name === 'trawlSnag' && !this.low) this._noise(0.2, 0.02, 300, 'lowpass', { ...sfx, delay: 0.04, sweep: 620 });
        break;
      }
      case 'depthDrop':
      case 'depthLaunch': {
        if (!this._can('depthDrop', 0.18)) return;
        this._tone(640, 'sine', 0.42, 0.016, { ...sfx, slide: 0.32 });
        this._noise(0.32, 0.02, 720, 'bandpass', { ...sfx, sweep: 260, q: 1.2 });
        break;
      }
      case 'depthBoom': {
        if (!this._can('depthBoom', 0.22)) return;
        this._tone(46, 'sine', 0.62, 0.12, { ...sfx, slide: 0.55 });
        this._tone(72, 'triangle', 0.36, 0.06, { ...sfx, slide: 0.7 });
        this._noise(0.55, 0.11, 150, 'lowpass', { ...sfx, sweep: 55 });
        this._noise(0.42, 0.05, 1800, 'highpass', { ...sfx, delay: 0.04, sweep: 900 });
        break;
      }
      case 'oil':
      case 'oilSpray': {
        if (!this._can('oil', 0.16)) return;
        this._noise(0.22, 0.036, 420, 'bandpass', { ...sfx, sweep: 180, q: 1.4 });
        this._tone(190, 'sine', 0.14, 0.02, { ...sfx, slide: 0.6 });
        break;
      }
      case 'cleaver':
      case 'cleaverSlash': {
        if (!this._can('cleaver', 0.12)) return;
        this._noise(0.16, 0.034, 900, 'bandpass', { ...sfx, sweep: 300, q: 1.6 });
        this._tone(210, 'square', 0.1, 0.022, { ...sfx, slide: 0.62 });
        if (opts.heavy && !this.low) this._tone(96, 'sine', 0.18, 0.04, { ...sfx, delay: 0.01, slide: 0.58 });
        break;
      }
      case 'ricochet':
      case 'ricochetThrow': {
        if (!this._can('ricochetThrow', 0.12)) return;
        this._tone(720, 'triangle', 0.14, 0.022, { ...sfx, slide: 1.42 });
        this._noise(0.1, 0.022, 2400, 'highpass', { ...sfx, sweep: 4200 });
        break;
      }
      case 'ricochetHit': {
        if (!this._can('ricochetHit', 0.07)) return;
        this._tone(1180, 'triangle', 0.09, 0.018, { ...sfx, slide: 1.12 });
        this._noise(0.06, 0.016, 3200, 'highpass', { ...sfx, sweep: 1800 });
        break;
      }
      case 'markBurst': {
        if (!this._can('markBurst', 0.12)) return;
        this._tone(96, 'sine', 0.22, 0.05, { ...sfx, slide: 0.6 });
        this._noise(0.2, 0.035, 620, 'lowpass', { ...sfx, sweep: 180 });
        if (!this.low) this._tone(520, 'triangle', 0.07, 0.012, { ...sfx, slide: 0.7 });
        break;
      }
      case 'dolphinLaunch': {
        if (!this._can('dolphinLaunch', 0.12)) return;
        this._tone(760, 'sine', 0.12, 0.022, { ...sfx, slide: 1.55 });
        this._noise(0.1, 0.025, 2400, 'highpass', { ...sfx, sweep: 1200 });
        break;
      }
      case 'tentacleLash': {
        if (!this._can('tentacleLash', 0.22)) return;
        this._noise(0.18, 0.04, 420, 'bandpass', { ...sfx, sweep: 1150, q: 1.25 });
        this._tone(168, 'sine', 0.16, 0.036, { ...sfx, slide: 0.62 });
        if (!this.low) this._tone(320, 'triangle', 0.1, 0.016, { ...sfx, delay: 0.02, slide: 0.58 });
        break;
      }
      case 'sonicWave': {
        if (!this._can('sonicWave', 0.4)) return;
        this._tone(248, 'sine', 0.72, 0.05, { ...sfx, slide: 1.35, attack: 0.08 });
        this._tone(186, 'sine', 0.68, 0.03, { ...sfx, delay: 0.04, slide: 1.42, attack: 0.1 });
        if (!this.low) this._noise(0.55, 0.015, 600, 'lowpass', { ...sfx, sweep: 1200 });
        break;
      }
      case 'jump':
      case 'jumpSlam': {
        if (!this._can('jump', 0.35)) return;
        this._noise(0.45, 0.08, 1400, 'bandpass', { ...sfx, sweep: 500, q: 1.1 });
        this._tone(300, 'sine', 0.4, 0.04, { ...sfx, slide: 1.8 });
        break;
      }
      case 'ultimate': {
        if (!this._can('ultimate', 0.5)) return;
        // 新「潮涌低鸣」：全低频与正弦泛音，不用锯齿波与尖扫频。
        this._tone(66, 'sine', 0.62, 0.058, { ...sfx, slide: 0.46, attack: 0.02 });
        this._tone(132, 'triangle', 0.44, 0.018, { ...sfx, slide: 0.6, delay: 0.02, attack: 0.02 });
        this._noise(0.46, 0.032, 420, 'lowpass', { ...sfx, sweep: 90, q: 0.6 });
        if (!this.low) this._tone(392, 'sine', 0.38, 0.012, { ...sfx, delay: 0.06, slide: 1.5, attack: 0.02 });
        break;
      }
      case 'kill': {
        if (!this._can('kill', 0.085)) return;
        // 新「沉木落水」：低鼓 + 短促中频 + 滤过噪声，不再用刺耳高频爆点。
        const f = semiToHz(330, pick(PENTA)) * rnd(0.97, 1.03);
        this._tone(f * 0.55, 'sine', 0.1, 0.03 * rnd(0.88, 1.08), { ...sfx, slide: 0.62, attack: 0.004 });
        this._tone(f, 'triangle', 0.075, 0.011, { ...sfx, slide: 0.74, delay: 0.008 });
        this._noise(0.06, 0.012, 760, 'lowpass', { ...sfx, sweep: 300, q: 0.8 });
        break;
      }
      case 'xp': {
        // 拾取经验：低中频木鱼/水滴，去掉高频二次泛音，连吃也不会刺耳。
        if (!this._can('xp', 0.055)) return;
        if (this.t - this._xpChainT < 0.55) this._xpChain = Math.min(4, this._xpChain + 1);
        else this._xpChain = 0;
        this._xpChainT = this.t;
        const semi = [0, 2, 4, 7, 9][this._xpChain % 5];
        const f = semiToHz(196, semi) * rnd(0.99, 1.01);
        this._tone(f, 'sine', 0.11, 0.03 * rnd(0.92, 1.05), { ...sfx, slide: 0.94, attack: 0.006 });
        this._tone(f * 1.5, 'sine', 0.07, 0.008, { ...sfx, delay: 0.012, slide: 0.96 });
        break;
      }
      case 'item': {
        // 拾取物品：柔和木琴双音（低中频圆润下落，无上滑尖鸣、无高频噪声）
        if (!this._can('item', 0.12)) return;
        const f = 220 * rnd(0.97, 1.03);
        this._tone(f, 'triangle', 0.2, 0.04, { ...sfx, slide: 0.97, attack: 0.006 });
        this._tone(f * 1.5, 'sine', 0.24, 0.026, { ...sfx, delay: 0.07, slide: 0.96, attack: 0.01 });
        this._noise(0.08, 0.006, 520, 'lowpass', { ...sfx, q: 0.7 });
        break;
      }
      case 'hurt': {
        if (!this._can('hurt', 0.16)) return;
        const f = 118 * rnd(0.9, 1.1);
        const dmgK = clamp((opts.damage || 6) / 12, 0.6, 1.4);
        this._tone(f, 'sine', 0.2, 0.05 * dmgK, { ...sfx, slide: 0.55, attack: 0.005 });
        this._tone(f * 1.7, 'triangle', 0.11, 0.012 * dmgK, { ...sfx, slide: 0.72, attack: 0.005 });
        this._noise(0.16, 0.022 * dmgK, 420, 'lowpass', { ...sfx, sweep: 150 });
        break;
      }
      case 'levelup': {
        // 温暖的低声木管和弦，去掉刺耳的高频扫噪。
        const f = 261.63;
        this._tone(f, 'sine', 0.24, 0.04, { ...sfx, attack: 0.008 });
        this._tone(f * 1.25, 'triangle', 0.26, 0.026, { ...sfx, delay: 0.06, attack: 0.008 });
        this._tone(f * 1.5, 'sine', 0.32, 0.022, { ...sfx, delay: 0.12, attack: 0.008 });
        this._tone(f * 2, 'sine', 0.46, 0.014, { ...sfx, delay: 0.2, attack: 0.01 });
        this._noise(0.32, 0.008, 900, 'lowpass', { ...sfx, sweep: 500, q: 0.7 });
        break;
      }
      case 'evolve':
      case 'evolveSting': {
        if (!this._can('evolve', 0.4)) return;
        const br = !!opts.branch;
        const kind = opts.weapon || opts.kind || '';
        const famKey = opts.family || FAMILY_OF_SRC[kind === 'broadside' ? (br ? 'cannonBranch' : 'cannon') : kind] || '';
        const rootMap = { lightCannon: 110, heavyCannon: 98, ram: 82, area: 123.5, summon: 146.8, control: 130.8, chain: 164.8 };
        const root = rootMap[famKey] || 110;
        this._tone(br ? root * 1.5 : root, 'triangle', 0.85, 0.045, { ...sfx, slide: br ? 1.7 : 1.9, attack: 0.015 });
        this._tone(br ? root * 2.667 : root * 2, 'sine', 0.9, 0.028, { ...sfx, slide: br ? 1.55 : 1.7, delay: 0.03, attack: 0.015 });
        this._noise(0.75, 0.032, br ? 760 : 560, 'lowpass', { ...sfx, sweep: br ? 1500 : 1200, q: 0.8 });
        this._tone(br ? 784 : 659, 'sine', 0.62, 0.012, { ...sfx, delay: 0.18, slide: 1.3, attack: 0.02 });
        if (br) {
          this._tone(587, 'triangle', 0.6, 0.03, { ...sfx, delay: 0.12, slide: 1.4 });
          this._tone(root * 4, 'triangle', 0.5, 0.02, { ...sfx, delay: 0.26, slide: 1.3 });
        }
        break;
      }
      case 'hullmod': {
        if (!this._can('hullmod', 0.2)) return;
        this._noise(0.16, 0.05, 900, 'bandpass', { ...sfx, sweep: 1600, q: 1.3 });
        this._tone(392, 'triangle', 0.22, 0.04, { ...sfx, slide: 1.3 });
        this._tone(587, 'sine', 0.26, 0.03, { ...sfx, delay: 0.06, slide: 1.2 });
        break;
      }
      case 'hullPulse': {
        if (!this._can('hullPulse', 0.18)) return;
        const k = opts.kind || 'launch';
        if (k === 'anchor') {
          this._tone(84, 'sine', 0.26, 0.055, { ...sfx, slide: 0.7 });
          this._noise(0.24, 0.04, 380, 'lowpass', { ...sfx, sweep: 150 });
        } else if (k === 'counter') {
          this._tone(210, 'sawtooth', 0.18, 0.04, { ...sfx, slide: 0.6 });
          this._noise(0.18, 0.04, 1100, 'bandpass', { ...sfx, sweep: 420, q: 1.4 });
        } else {
          this._noise(0.16, 0.04, 1500, 'bandpass', { ...sfx, sweep: 700, q: 1.1 });
          this._tone(330, 'triangle', 0.16, 0.03, { ...sfx, slide: 0.8 });
        }
        break;
      }
      case 'pufferBoom': {
        if (!this._can('pufferBoom', 0.16)) return;
        this._tone(88, 'sine', 0.3, 0.075, { ...sfx, slide: 0.5 });
        this._noise(0.28, 0.06, 520, 'lowpass', { ...sfx, sweep: 130, q: 0.8 });
        if (!this.low) this._noise(0.16, 0.022, 2600, 'highpass', { ...sfx, delay: 0.03, sweep: 1400 });
        break;
      }
      case 'pufferDefuse': {
        if (!this._can('pufferDefuse', 0.16)) return;
        this._noise(0.18, 0.026, 1800, 'bandpass', { ...sfx, sweep: 420, q: 1.2 });
        this._tone(620, 'sine', 0.12, 0.018, { ...sfx, slide: 0.55 });
        break;
      }
      case 'eelZap': {
        if (!this._can('eelZap', 0.12)) return;
        this._noise(0.11, 0.04, 3000, 'highpass', { ...sfx, sweep: 5200 });
        this._tone(1240, 'sawtooth', 0.1, 0.028, { ...sfx, slide: 0.42 });
        break;
      }
      case 'sharkBreach': {
        if (!this._can('sharkBreach', 0.3)) return;
        this._noise(0.42, 0.075, 900, 'bandpass', { ...sfx, sweep: 280, q: 1.0 });
        this._tone(68, 'triangle', 0.4, 0.05, { ...sfx, slide: 0.65 });
        break;
      }
      case 'rammerRush': {
        if (!this._can('rammerRush', 0.24)) return;
        this._tone(110, 'sawtooth', 0.28, 0.04, { ...sfx, slide: 2.2 });
        this._noise(0.26, 0.045, 500, 'bandpass', { ...sfx, sweep: 1500, q: 1.2 });
        break;
      }
      case 'rammerCrash': {
        if (!this._can('rammerCrash', 0.18)) return;
        this._tone(104, 'square', 0.14, 0.055, { ...sfx, slide: 0.55 });
        this._noise(0.16, 0.055, 720, 'bandpass', { ...sfx, sweep: 260, q: 1.4 });
        break;
      }
      case 'eliteSpawn': {
        if (!this._can('eliteSpawn', 0.35)) return;
        this._duckForWarn(0.32);
        const w = this._warnOpts();
        this._tone(146.8, 'triangle', 0.5, 0.05, { ...w, slide: 1.25 });
        this._tone(220, 'sine', 0.55, 0.028, { ...w, delay: 0.05, slide: 1.2 });
        this._noise(0.4, 0.02, 2400, 'highpass', { ...w, sweep: 4200 });
        break;
      }
      case 'eliteTell': {
        if (!this._can('eliteTell', 0.22)) return;
        this._duckForWarn(0.36);
        const w = this._warnOpts();
        this._tone(880, 'square', 0.11, 0.036, { ...w, slide: 1.03 });
        this._tone(1174.7, 'triangle', 0.12, 0.03, { ...w, delay: 0.11 });
        this._noise(0.18, 0.022, 3000, 'highpass', { ...w, delay: 0.04, sweep: 4800 });
        break;
      }
      case 'eliteSplit': {
        if (!this._can('eliteSplit', 0.2)) return;
        this._tone(740, 'triangle', 0.09, 0.028, { ...sfx, slide: 0.55 });
        this._noise(0.12, 0.03, 2200, 'bandpass', { ...sfx, sweep: 5200, q: 1.4 });
        break;
      }
      case 'bossTell':
      case 'bossTelegraph': {
        if (!this._can('bossTell', 0.28)) return;
        const type = BOSS_WARN[opts.bossType] ? opts.bossType : (this._biome && BOSS_WARN[this._biome] ? this._biome : 'reef');
        const w = BOSS_WARN[type];
        const p2 = (opts.phase || 1) >= 2;
        this._duckForWarn(p2 ? 0.65 : 0.5);
        const o = this._warnOpts();
        this._tone(w.root, w.wave, 0.55, 0.055, { ...o, slide: p2 ? 2.35 : 1.9 });
        this._tone(w.root * 2, 'sine', 0.42, 0.03, { ...o, delay: 0.05, slide: p2 ? 1.85 : 1.5 });
        this._noise(0.34, 0.04, w.noise, w.ntype, { ...o, sweep: w.sweep, q: 1.8 });
        if (p2) this._tone(w.root * 1.414, 'square', 0.4, 0.024, { ...o, delay: 0.12, slide: 1.8 });
        break;
      }
      case 'bossSweep': {
        if (!this._can('bossSweep', 0.4)) return;
        const type = BOSS_KEYS.includes(opts.bossType) ? opts.bossType : (this._biome || 'reef');
        const root = BOSS_ROOT[type] || 110;
        this._noise(0.4, 0.11, 700 + root * 2, 'bandpass', { ...sfx, sweep: 260, q: 1.4 });
        this._tone(root, 'sawtooth', 0.34, 0.04, { ...sfx, slide: 0.6 });
        if (type === 'ice' && !this.low) this._tone(1760, 'sine', 0.2, 0.016, { ...sfx, slide: 0.7 });
        else if (type === 'village' && !this.low) this._noise(0.25, 0.03, 1600, 'highpass', { ...sfx, sweep: 3800 });
        else if (type === 'graveyard' && !this.low) this._tone(root * 3, 'square', 0.18, 0.012, { ...sfx, slide: 0.8 });
        else if (type === 'trench' && !this.low) this._tone(38, 'sine', 0.5, 0.05, { ...sfx, slide: 0.8 });
        break;
      }
      case 'bossSummon': {
        if (!this._can('bossSummon', 0.25)) return;
        this._noise(0.3, 0.035, 500, 'bandpass', { ...sfx, sweep: 1600, q: 1.6 });
        this._tone(98, 'sine', 0.28, 0.03, { ...sfx, slide: 1.4 });
        break;
      }
      case 'bossRise': {
        this._duckForWarn(0.7);
        const o = this._warnOpts();
        this._tone(48, 'sawtooth', 1.8, 0.11, { ...o, slide: 1.25 });
        this._noise(1.8, 0.09, 180, 'lowpass', { ...o, sweep: 420 });
        this._tone(96, 'triangle', 1.4, 0.035, { ...o, delay: 0.35, slide: 0.8 });
        break;
      }
      case 'bossRage': {
        this._duckForWarn(0.6);
        const o = this._warnOpts();
        this._tone(72, 'sawtooth', 0.9, 0.1, { ...o, slide: 1.5 });
        this._noise(0.9, 0.08, 900, 'bandpass', { ...o, sweep: 2600, q: 2 });
        break;
      }
      case 'bossDead': {
        this._tone(180, 'sawtooth', 1.4, 0.12, { ...sfx, slide: 0.3 });
        this._noise(1.2, 0.11, 300, 'lowpass', { ...sfx, sweep: 90 });
        this._tone(880, 'sine', 1.0, 0.025, { ...sfx, delay: 0.35, slide: 1.6 });
        break;
      }
      case 'victory':
      case 'resultWin': {
        const notes = [0, 4, 7, 12, 16, 19];
        notes.forEach((s, i) => {
          this._tone(semiToHz(261.63, s), 'triangle', 0.62, 0.045, { ...sfx, delay: i * 0.09 });
        });
        this._tone(130.81, 'sine', 1.6, 0.04, { ...sfx, delay: 0.1, attack: 0.08 });
        this._noise(0.85, 0.02, 3000, 'highpass', { ...sfx, sweep: 7000 });
        break;
      }
      case 'defeat':
      case 'resultFail': {
        const notes = [12, 10, 7, 3, 0, -5];
        notes.forEach((s, i) => {
          this._tone(semiToHz(220, s), 'triangle', 0.74, 0.04, { ...sfx, delay: i * 0.14 });
        });
        this._tone(55, 'sine', 2.2, 0.05, { ...sfx, slide: 0.7 });
        this._tone(41.2, 'sawtooth', 1.8, 0.025, { ...sfx, delay: 0.1, slide: 0.65, attack: 0.2 });
        break;
      }
      case 'eventPing': {
        if (!this._can('eventPing', 0.18)) return;
        this._tone(523, 'sine', 0.22, 0.028, { ...sfx, slide: 1.02 });
        this._tone(659, 'sine', 0.24, 0.02, { ...sfx, delay: 0.08, slide: 1.02 });
        break;
      }
      case 'eventChoice': {
        if (!this._can('eventChoice', 0.12)) return;
        this._tone(440, 'triangle', 0.14, 0.03, sfx);
        this._tone(554, 'triangle', 0.18, 0.026, { ...sfx, delay: 0.07 });
        break;
      }
      case 'eventReward': {
        if (!this._can('eventReward', 0.18)) return;
        [262, 330, 392].forEach((f, i) => this._tone(f, 'sine', 0.3, 0.03, { ...sfx, delay: i * 0.075, attack: 0.01 }));
        this._noise(0.16, 0.008, 700, 'lowpass', { ...sfx, q: 0.7 });
        break;
      }
      case 'eventHazard': {
        if (!this._can('eventHazard', 0.35)) return;
        this._tone(110, 'sawtooth', 0.34, 0.045, { ...sfx, slide: 0.86 });
        this._tone(130.8, 'sawtooth', 0.34, 0.03, { ...sfx, delay: 0.12, slide: 0.9 });
        this._noise(0.3, 0.025, 480, 'bandpass', { ...sfx, sweep: 220, q: 1.4 });
        break;
      }
      case 'spectacle': {
        if (!this._can('spectacle', 0.26)) return;
        const b = opts.biome || 'reef';
        const phase = opts.phase || 'start';
        if (phase === 'peak') this._duckForWarn(0.2);
        if (b === 'reef') {
          if (phase === 'peak') {
            this._tone(220, 'triangle', 0.9, 0.05, { ...sfx, slide: 1.5 });
            this._tone(330, 'sine', 0.8, 0.035, { ...sfx, delay: 0.06, slide: 1.3 });
            this._tone(495, 'sine', 0.7, 0.025, { ...sfx, delay: 0.12, slide: 1.2 });
            this._noise(0.55, 0.02, 3200, 'highpass', { ...sfx, sweep: 5200 });
          } else {
            this._tone(392, 'sine', 0.5, 0.028, { ...sfx, slide: 1.4 });
            this._tone(523, 'triangle', 0.55, 0.02, { ...sfx, delay: 0.1, slide: 1.35 });
            this._noise(0.4, 0.014, 2400, 'highpass', { ...sfx, sweep: 4200 });
          }
        } else if (b === 'ice') {
          if (phase === 'hit') {
            this._noise(0.22, 0.08, 2600, 'highpass', { ...sfx, sweep: 900 });
            this._tone(120, 'triangle', 0.22, 0.05, { ...sfx, slide: 0.55 });
          } else if (phase === 'peak') {
            this._noise(0.7, 0.09, 900, 'bandpass', { ...sfx, sweep: 220, q: 1.4 });
            this._tone(52, 'sine', 0.75, 0.11, { ...sfx, slide: 0.55 });
            this._tone(880, 'sine', 0.28, 0.018, { ...sfx, delay: 0.04, slide: 1.7 });
          } else {
            this._noise(0.35, 0.045, 1800, 'highpass', { ...sfx, sweep: 900 });
            this._tone(98, 'triangle', 0.4, 0.04, { ...sfx, slide: 1.4 });
          }
        } else if (b === 'graveyard') {
          if (phase === 'hit') {
            this._tone(74, 'sawtooth', 0.28, 0.075, { ...sfx, slide: 0.6 });
            this._noise(0.3, 0.07, 420, 'lowpass', { ...sfx, sweep: 160 });
          } else if (phase === 'peak') {
            this._tone(49, 'sawtooth', 0.8, 0.095, { ...sfx, slide: 0.72 });
            this._noise(0.55, 0.085, 320, 'lowpass', { ...sfx, sweep: 110 });
            this._tone(196, 'sine', 0.55, 0.024, { ...sfx, delay: 0.12, slide: 0.8 });
          } else {
            this._tone(98, 'sine', 0.9, 0.04, { ...sfx, slide: 0.92 });
            this._tone(147, 'triangle', 0.8, 0.02, { ...sfx, delay: 0.5, slide: 0.95 });
            this._noise(0.5, 0.02, 520, 'bandpass', { ...sfx, sweep: 300, q: 1.2 });
          }
        } else if (b === 'trench') {
          if (phase === 'hit') {
            this._noise(0.32, 0.07, 1100, 'bandpass', { ...sfx, sweep: 2200, q: 1.5 });
            this._tone(88, 'sine', 0.3, 0.055, { ...sfx, slide: 1.2 });
          } else if (phase === 'peak') {
            this._noise(0.85, 0.075, 280, 'bandpass', { ...sfx, sweep: 1500, q: 1.2 });
            this._tone(42, 'sine', 0.9, 0.11, { ...sfx, slide: 0.7 });
            this._tone(72, 'triangle', 0.65, 0.04, { ...sfx, delay: 0.1, slide: 1.3 });
          } else {
            this._tone(46, 'sawtooth', 0.7, 0.045, { ...sfx, slide: 0.85 });
            this._noise(0.55, 0.035, 220, 'lowpass', { ...sfx, sweep: 120 });
          }
        } else {
          if (phase === 'peak') {
            const notes = [0, 4, 7, 12];
            notes.forEach((s, i) => {
              this._tone(semiToHz(392, s), 'sine', 0.55, 0.032, { ...sfx, delay: i * 0.09, slide: 1.08 });
            });
            this._noise(0.6, 0.016, 3600, 'highpass', { ...sfx, sweep: 5200 });
          } else {
            this._tone(523, 'sine', 0.42, 0.03, { ...sfx, slide: 1.12 });
            this._tone(659, 'sine', 0.5, 0.024, { ...sfx, delay: 0.12, slide: 1.1 });
            this._noise(0.38, 0.012, 3000, 'highpass', { ...sfx, sweep: 4400 });
          }
        }
        break;
      }
      case 'surgeStart': {
        if (!this._can('surgeStart', 0.12)) return;
        this._tone(196, 'triangle', 0.34, 0.062, { ...sfx, slide: 1.5 });
        this._tone(294, 'sine', 0.42, 0.04, { ...sfx, delay: 0.05, slide: 1.38 });
        this._noise(0.42, 0.05, 820, 'bandpass', { ...sfx, sweep: 2400, q: 1.1 });
        if (!this.low) this._tone(392, 'triangle', 0.32, 0.028, { ...sfx, delay: 0.1, slide: 1.25 });
        break;
      }
      case 'surgeEnd': {
        if (!this._can('surgeEnd', 0.12)) return;
        this._tone(262, 'sine', 0.26, 0.034, { ...sfx, slide: 0.62 });
        this._noise(0.22, 0.02, 1400, 'lowpass', { ...sfx, sweep: 520 });
        break;
      }
      case 'cardFlip': {
        if (!this._can('cardFlip', 0.06)) return;
        this._noise(0.09, 0.03, 1600, 'bandpass', { ...sfx, sweep: 2800, q: 1.2 });
        this._tone(560, 'triangle', 0.07, 0.02, { ...sfx, slide: 1.35 });
        break;
      }
      case 'cardStamp': {
        if (!this._can('cardStamp', 0.05)) return;
        this._tone(126, 'sine', 0.11, 0.055, { ...sfx, slide: 0.62 });
        this._noise(0.06, 0.038, 760, 'lowpass', { ...sfx, sweep: 320 });
        this._tone(880, 'triangle', 0.08, 0.016, { ...sfx, delay: 0.02 });
        break;
      }
      case 'cardDeny': {
        if (!this._can('cardDeny', 0.08)) return;
        this._uiTone(240, 0.075, sfx);
        this._uiTone(190, 0.085, { ...sfx, delay: 0.06 });
        break;
      }
      case 'ui':
      case 'ui_btn': {
        if (!this._can('ui_btn', 0.03)) return;
        this._uiTone(392, 0.055, sfx);
        break;
      }
      case 'ui_toggle': {
        if (!this._can('ui_toggle', 0.03)) return;
        this._uiTone(440, 0.055, sfx);
        break;
      }
      case 'ui_confirm': {
        if (!this._can('ui_confirm', 0.05)) return;
        this._uiTone(392, 0.065, sfx);
        this._uiTone(523, 0.08, { ...sfx, delay: 0.055 });
        break;
      }
      case 'ui_primary': {
        if (!this._can('ui_primary', 0.06)) return;
        this._uiTone(330, 0.075, sfx);
        this._uiTone(440, 0.085, { ...sfx, delay: 0.05 });
        this._uiTone(587, 0.13, { ...sfx, delay: 0.1 });
        break;
      }
      case 'ui_cancel': {
        if (!this._can('ui_cancel', 0.05)) return;
        this._uiTone(330, 0.065, sfx);
        this._uiTone(262, 0.075, { ...sfx, delay: 0.05 });
        break;
      }
      case 'ui_error': {
        if (!this._can('ui_error', 0.08)) return;
        this._uiTone(240, 0.075, sfx);
        this._uiTone(190, 0.085, { ...sfx, delay: 0.06 });
        break;
      }
      case 'frostLance': {
        // P24-20：霜铳——高频冰裂起手 + 短促中频收束，不抢命中节拍
        if (!this._can('frostLance', 0.14)) return;
        this._tone(520, 'triangle', 0.13, 0.028, { ...sfx, slide: 1.65 });
        this._noise(0.12, 0.028, 1900, 'bandpass', { ...sfx, sweep: 4200, q: 1.8 });
        if (opts.evolved && !this.low) this._tone(880, 'sine', 0.16, 0.016, { ...sfx, delay: 0.03, slide: 0.72 });
        break;
      }
      case 'steleDrop': {
        // P24-20：镇潮碑落水——低闷落石 + 细碎水纹
        if (!this._can('steleDrop', 0.2)) return;
        this._tone(86, 'sine', 0.24, 0.055, { ...sfx, slide: 0.58 });
        this._noise(0.2, 0.03, 360, 'bandpass', { ...sfx, sweep: 180, q: 1.35 });
        if (!this.low) this._tone(640, 'sine', 0.18, 0.012, { ...sfx, delay: 0.05, slide: 0.82 });
        break;
      }
      case 'steleSeal': {
        // P24-20：碎碑镇潮——一记闷震，随后冰晶散开
        if (!this._can('steleSeal', 0.22)) return;
        this._tone(62, 'sine', 0.34, 0.075, { ...sfx, slide: 0.5 });
        this._noise(0.28, 0.05, 240, 'lowpass', { ...sfx, sweep: 90 });
        this._tone(980, 'triangle', 0.16, 0.016, { ...sfx, delay: 0.04, slide: 1.45 });
        break;
      }
      default:
        break;
    }
  }
}
