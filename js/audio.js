// 音效与音乐：纯程序化 WebAudio 合成，不依赖任何音频素材（无外部版权来源）
//
// P18-C2 架构（分层混音 + 淡入淡出 + 限幅 + 静音/音量记忆 + 切场景不爆音 + 降级）：
//   destination ← 限幅器(compressor/limiter) ← master(总音量/淡入淡出/静音)
//     ├─ bgmGain     ── 分层 BGM（menu/calm/rise/clash/boss/danger/result）
//     ├─ ambientGain ── 环境层（五海域各自的低频海鸣 + 海面底噪 + 风暴 + 远处钟声/地貌纹理）
//     ├─ combatGain  ── 战斗 SFX（武器/命中/受击/升级/进化/Boss/事件）
//     └─ uiGain      ── UI SFX（点击/确认/返回/契约/双人提示）
//
// 记忆：音量与静音状态由 js/settings.js 持久化（master/music/sfxVolume + music/sfx 开关），
// Game 通过 _applyAudioSettings() 推给 Sound；Sound 本身不直接读写存储，便于无头测试。
// 淡入淡出：setTheme 交叉淡化、总线切换 setTargetAtTime、suspend/resume 先压后挂、fadeIn/fadeOut。
// 降级：low 档 / prefers-reduced-motion 自动收紧声部预算、关闭声像、减少分层与高频噪声。
// 素材来源：全部为代码内合成（自制），不加载任何外部音频文件，主包音频资源 0 KB。

const VERSION = 'P18-C2';

const PENTA = [0, 3, 5, 7, 10, 12, 15, 17];

// P18-C1：15 把武器 + 撞击的命中音色（与 js/feedback.js 的 HIT_PROFILES 一一对应；
// 键名与 P18-C2 的 HIT_VOICES 保持一致，合入时可直接对齐）。
const HIT_VOICES = {
  cannon: { f: 520, wave: 'triangle', dur: 0.05, noise: 2200, filter: 'highpass', q: 0.8 },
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
  storm: { f: 160, wave: 'sawtooth', dur: 0.12, noise: 1500, filter: 'bandpass', q: 1.3 },
  ram: { f: 125, wave: 'square', dur: 0.08, noise: 500, filter: 'lowpass', q: 0.6 },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a || 1), 0, 1);
  return t * t * (3 - 2 * t);
};
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const semiToHz = (root, semi) => root * Math.pow(2, semi / 12);

function hashStr(s) {
  let h = 5381;
  const str = String(s || '');
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h >>> 0;
}

function detectReducedMotion(forced) {
  if (typeof forced === 'boolean') return forced;
  try {
    if (typeof globalThis !== 'undefined' && typeof globalThis.matchMedia === 'function') {
      return !!globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
  } catch (e) { /* 无 matchMedia 环境按默认处理 */ }
  return false;
}

// ── 五张海图的声音身份：调式/主音/环境底噪/地貌纹理都不同 ───────────────
// 对应 MAP_ORDER: lagoon(珊瑚礁湖) / strait(冰裂海峡) / isles(渔村浅滩) /
//                abyss(沉船墓场) / vortex(深渊裂谷)
export const MAP_PROFILES = {
  lagoon: {
    name: '珊瑚礁湖', root: 220, scale: [0, 2, 4, 7, 9, 12],
    drone: [55, 82.4], cutoff: 520, sea: 0.020, bellGap: 8.5, bpm: 0,
  },
  strait: {
    name: '冰裂海峡', root: 233.08, scale: [0, 2, 3, 7, 10, 12],
    drone: [49, 73.42], cutoff: 760, sea: 0.030, bellGap: 6.8, bpm: 4,
  },
  isles: {
    name: '渔村浅滩', root: 196, scale: [0, 2, 4, 7, 9, 12],
    drone: [65.41, 98], cutoff: 430, sea: 0.018, bellGap: 9.5, bpm: -4,
  },
  abyss: {
    name: '沉船墓场', root: 110, scale: [0, 1, 5, 7, 8, 12],
    drone: [41.2, 61.74], cutoff: 260, sea: 0.024, bellGap: 12.5, bpm: -10,
  },
  vortex: {
    name: '深渊裂谷', root: 207.65, scale: [0, 1, 6, 7, 11, 12],
    drone: [36.71, 55], cutoff: 340, sea: 0.034, bellGap: 7.4, bpm: 8,
  },
};

export const WEAPON_VOICES = {
  broadside: { freq: 92, wave: 'sine', slide: 0.42, noise: 900, dur: 0.16, gap: 0.055 },
  lightning: { freq: 1320, wave: 'sawtooth', slide: 0.35, noise: 3600, dur: 0.24, gap: 0.12 },
  lantern: { freq: 330, wave: 'sine', slide: 1.04, noise: 1600, dur: 0.22, gap: 0.16 },
  dolphin: { freq: 920, wave: 'sine', slide: 1.65, noise: 2600, dur: 0.10, gap: 0.08 },
  whirlpool: { freq: 74, wave: 'sine', slide: 0.72, noise: 520, dur: 0.48, gap: 0.22 },
  charge: { freq: 150, wave: 'sawtooth', slide: 0.62, noise: 1400, dur: 0.34, gap: 0.18 },
  frost: { freq: 1760, wave: 'sine', slide: 0.86, noise: 4200, dur: 0.18, gap: 0.14 },
  mine: { freq: 620, wave: 'square', slide: 0.55, noise: 480, dur: 0.14, gap: 0.12 },
  beacon: { freq: 440, wave: 'triangle', slide: 1.32, noise: 2200, dur: 0.30, gap: 0.16 },
  ballista: { freq: 138, wave: 'sawtooth', slide: 0.46, noise: 1200, dur: 0.20, gap: 0.14 },
  whalesong: { freq: 110, wave: 'sine', slide: 1.8, noise: 700, dur: 0.60, gap: 0.24 },
  tentacle: { freq: 300, wave: 'triangle', slide: 0.58, noise: 2400, dur: 0.13, gap: 0.10 },
};

export const EVOLUTION_VOICES = {
  broadside: { root: 0, chord: [0, 4, 7, 12], wave: 'sawtooth' },
  lightning: { root: 2, chord: [0, 3, 7, 10], wave: 'triangle' },
  lantern: { root: -3, chord: [0, 5, 9, 12], wave: 'sine' },
  dolphin: { root: 4, chord: [0, 4, 9, 14], wave: 'triangle' },
  whirlpool: { root: -5, chord: [0, 3, 7, 10], wave: 'sawtooth' },
  charge: { root: -7, chord: [0, 5, 7, 12], wave: 'sawtooth' },
  frost: { root: 5, chord: [0, 2, 7, 12], wave: 'sine' },
  mine: { root: -2, chord: [0, 1, 7, 12], wave: 'square' },
  beacon: { root: 7, chord: [0, 4, 7, 11], wave: 'triangle' },
  ballista: { root: -4, chord: [0, 5, 7, 10], wave: 'sawtooth' },
  whalesong: { root: -9, chord: [0, 3, 7, 14], wave: 'sine' },
  tentacle: { root: 1, chord: [0, 3, 8, 12], wave: 'triangle' },
};


const UI_SFX = new Set([
  'ui', 'uiConfirm', 'uiBack', 'uiTab', 'uiError',
  'contractAccept', 'contractReject', 'coopLink', 'coopRevive',
]);

const BASE_SFX = [
  'cannon', 'hit', 'kill', 'xp', 'item', 'hurt', 'levelup', 'evolve', 'jump',
  'bossRise', 'bossSweep', 'bossRage', 'bossSummon', 'bossDead', 'victory', 'defeat', 'ui',
];

const NEW_SFX = [
  'uiConfirm', 'uiBack', 'uiTab', 'uiError',
  'weapon',
  'wLightning', 'wLantern', 'wDolphin', 'wWhirlpool', 'wCharge', 'wFrost',
  'wMine', 'wBeacon', 'wBallista', 'wWhalesong', 'wTentacle',
  'mineBoom', 'pierce', 'pufferBoom', 'pufferDefuse', 'lurePulse', 'eelZap', 'poison',
  'eliteSpawn', 'eliteSplit', 'sharkBreach', 'rescue', 'armorBrace',
  'ultimate', 'lastStand', 'wreck',
  'bossWarn', 'bossWarnRage', 'bossPhase',
  'contractAccept', 'contractReject', 'coopLink', 'coopRevive', 'stormThunder',
];

const EVO_SFX = Object.keys(EVOLUTION_VOICES).map((id) => `evo:${id}`);

export const AUDIO_META = {
  version: VERSION,
  source: 'procedural-webaudio-self-authored',
  assetsKb: 0,
  buses: ['master', 'bgm', 'ambient', 'combat', 'ui'],
  maps: Object.keys(MAP_PROFILES),
  weapons: Object.keys(WEAPON_VOICES),
  evolutions: Object.keys(EVOLUTION_VOICES),
  baseSfx: BASE_SFX,
  newSfx: NEW_SFX,
  evolutionSfx: EVO_SFX,
  allSfx: [...BASE_SFX, ...NEW_SFX, ...EVO_SFX],
};

export class Sound {
  constructor(opts = {}) {
    this.tier = opts.tier === 'low' || opts.tier === 'mid' ? opts.tier : 'high';
    this.low = this.tier === 'low';
    this.mid = this.tier === 'mid';
    this.reducedMotion = detectReducedMotion(opts.reducedMotion);
    this.simple = this.low || this.reducedMotion;

    this.ok = false;
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.ambientGain = null;
    this.combatGain = null;
    this.uiGain = null;
    // 兼容旧字段名（外部只读别名）
    this.musicGain = null;
    this.sfxGain = null;
    this.ambGain = null;
    this.stormGain = null;
    this.comp = null;

    this._vol = { master: 0.8, music: 0.8, sfx: 0.85, ambient: 0.75, ui: 0.85 };
    if (opts.volumes && typeof opts.volumes === 'object') this._sanitizeVolumes(opts.volumes);
    this.muted = !!opts.muted;
    this._masterFade = 1;

    this.t = 0;
    this.storm = 0;          // 0..1.2 风暴/压迫强度（Game 每帧写入）
    this.bellT = 3;          // 远处钟声计时（Game 重开时重置）
    this.theme = null;       // 'menu' | 'game' | 'boss' | 'result'
    this.musicOn = true;
    this.sfxOn = true;
    this.sceneK = 1;         // 场景整体压低（升级暂停时用）

    this._noiseBuf = null;
    this._canPan = false;
    this._bgPaused = false;
    this._suspendTimer = null;
    this._last = {};         // 各音效限频时间戳
    this._xpChain = 0;
    this._xpChainT = -9;
    this._warnT = 0;
    this._mixRate = 2.0;

    this._map = MAP_PROFILES[opts.map] ? opts.map : 'lagoon';
    this._mapAmbient = {};
    this._ambT = 4;

    // 声部预算：音乐/战斗/UI 分开计；low 与 reduced-motion 收紧
    this._applyVoiceBudget();
    this._voices = { music: [], sfx: [], ui: [] };

    // 动态混音状态
    this._mix = { menu: 0, calm: 0, rise: 0, clash: 0, boss: 0, danger: 0, result: 0 };
    this._intensity = 0.08;
    this._density = 0;
    this._bossMix = 0;
    this._bossHp = 1;
    this._dangerMix = 0;
    this._win = false;
    this._sceneDuck = 1;
    this._busTargets = { master: 0, bgm: 0, ambient: 0, combat: 0, ui: 0 };
    this.stats = { plays: 0, byName: {}, byBus: { combat: 0, ui: 0 } };

    // 音乐调度
    this.musicStep = 0;
    this._musicT = 0.05;
    this._stepDur = 0.24;
    this._hbT = 0;
    this._bar = 0;

    try {
      this.ctx = this._createContext();
      if (!this.ctx) return;
      this._buildGraph();
      this._buildNoise();
      this._buildAmbient();
      this._buildMapAmbient(this._map);
      this._applyMapAmbient(0);
      this.ok = true;
      this._applyBusGains(0);
      this._bindMotionQuery();
    } catch (e) {
      this.ok = false;
    }
  }

  get map() { return this._map; }

  _sanitizeVolumes(src) {
    for (const k of ['master', 'music', 'sfx', 'ambient', 'ui']) {
      if (src[k] !== undefined) {
        const v = Number(src[k]);
        if (Number.isFinite(v)) this._vol[k] = clamp(v, 0, 1);
      }
    }
  }

  _applyVoiceBudget() {
    if (this.simple) {
      this._maxMusic = 8;
      this._maxSfx = 8;
      this._maxUi = 4;
    } else if (this.mid) {
      this._maxMusic = 14;
      this._maxSfx = 14;
      this._maxUi = 6;
    } else {
      this._maxMusic = 22;
      this._maxSfx = 20;
      this._maxUi = 8;
    }
  }

  _bindMotionQuery() {
    if (typeof globalThis === 'undefined' || typeof globalThis.matchMedia !== 'function') return;
    if (this._motionHandler) return;
    try {
      const mq = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq && typeof mq.addEventListener === 'function') {
        this._motionHandler = (e) => this.setReducedMotion(!!(e && e.matches));
        mq.addEventListener('change', this._motionHandler);
      }
    } catch (e) { /* 忽略 */ }
  }

  // 抖音小游戏优先用自己的 WebAudio 上下文；浏览器/调试探针回退标准 AudioContext
  // 注意：探针/垫片里 createWebAudioContext 可能返回 null，必须判空后继续回退
  _createContext() {
    try {
      if (typeof tt !== 'undefined') {
        if (typeof tt.createWebAudioContext === 'function') {
          const c = tt.createWebAudioContext();
          if (c) return c;
        }
        if (typeof tt.getAudioContext === 'function') {
          const c = tt.getAudioContext();
          if (c) return c;
        }
      }
    } catch (e) { /* 继续回退 */ }
    try {
      const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (AC) return new AC();
    } catch (e) { /* 静默 */ }
    return null;
  }

  _gain(v, dest) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    if (dest) g.connect(dest);
    return g;
  }

  // 总线：四条分总线 → master → 限幅 → 输出；任何总线单独静音都不影响玩法
  _buildGraph() {
    const ctx = this.ctx;
    let out = ctx.destination;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const c = ctx.createDynamicsCompressor();
      c.threshold.value = -12;
      c.knee.value = 8;
      c.ratio.value = 12;
      c.attack.value = 0.003;
      c.release.value = 0.22;
      c.connect(ctx.destination);
      this.comp = c;
      out = c;
    }
    this.master = this._gain(0.75, out);
    this.bgmGain = this._gain(1, this.master);
    this.ambientGain = this._gain(1, this.master);
    this.combatGain = this._gain(1, this.master);
    this.uiGain = this._gain(1, this.master);
    this.musicGain = this.bgmGain;
    this.sfxGain = this.combatGain;
    this.ambGain = this.ambientGain;
    this._canPan = !this.simple && typeof ctx.createStereoPanner === 'function';

    // BGM 分层总线：每层固定音色，运行时只调层增益做交叉淡化
    this._layer = {};
    for (const name of ['menu', 'calm', 'rise', 'clash', 'boss', 'danger', 'result']) {
      this._layer[name] = this._gain(0, this.bgmGain);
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

  // 风暴底噪归环境总线；常规海鸣/地貌纹理由 _buildMapAmbient 按海图创建
  _buildAmbient() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 480;
    this.stormGain = this._gain(0, this.ambientGain);
    src.connect(lp);
    lp.connect(this.stormGain);
    src.start();
  }

  // 每张海图一套独立环境层：持续低鸣 + 海面底噪（按需创建，切图交叉淡化）
  _buildMapAmbient(id) {
    if (!this.ctx || !this._noiseBuf) return null;
    if (this._mapAmbient[id]) return this._mapAmbient[id];
    const p = MAP_PROFILES[id] || MAP_PROFILES.lagoon;
    const ctx = this.ctx;
    const root = this._gain(0, this.ambientGain);
    const nodes = [];
    const addOsc = (freq, type, amp) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = this._gain(amp, root);
      o.connect(g);
      o.start();
      nodes.push(o);
    };
    addOsc(p.drone[0], 'sine', 0.5);
    if (!this.simple) addOsc(p.drone[1], 'triangle', 0.32);
    if (!this.reducedMotion) {
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuf;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = p.cutoff;
      lp.Q.value = 0.6;
      const ng = this._gain(p.sea * (this.low ? 0.8 : 1), root);
      src.connect(lp);
      lp.connect(ng);
      src.start();
      nodes.push(src);
    }
    this._mapAmbient[id] = { gain: root, nodes, profile: p };
    return this._mapAmbient[id];
  }

  _applyMapAmbient(fade = 0.8) {
    for (const id in this._mapAmbient) {
      const m = this._mapAmbient[id];
      if (!m || !m.gain) continue;
      const target = id === this._map ? (this.simple ? 0.8 : 1) : 0;
      this._ramp(m.gain, target, fade);
    }
  }

  _profile() {
    return MAP_PROFILES[this._map] || MAP_PROFILES.lagoon;
  }

  // 首次触摸恢复被浏览器挂起的音频（后台期间不抢回）
  unlock() {
    if (!this.ok || this._bgPaused) return;
    try {
      if (this.ctx.state === 'suspended' && this.ctx.resume) {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (e) { /* 静默 */ }
  }

  // 切后台：先快速淡出再挂起上下文，回前台淡入（避免硬切爆音）
  suspend(fadeSec = 0.06) {
    if (!this.ok) return;
    this._bgPaused = true;
    try {
      const st = this.ctx.state;
      if ((!st || st === 'running') && this.ctx.suspend) {
        this._applyBusGains(Math.max(0.01, fadeSec));
        if (this._suspendTimer) clearTimeout(this._suspendTimer);
        this._suspendTimer = setTimeout(() => {
          this._suspendTimer = null;
          if (!this._bgPaused || !this.ctx || !this.ctx.suspend) return;
          try {
            if (this.ctx.state === 'running') {
              const p = this.ctx.suspend();
              if (p && typeof p.catch === 'function') p.catch(() => {});
            }
          } catch (e) { /* 静默 */ }
        }, Math.ceil(fadeSec * 1000) + 30);
      }
    } catch (e) { /* 静默 */ }
  }

  resume() {
    if (!this.ok) return;
    this._bgPaused = false;
    if (this._suspendTimer) {
      clearTimeout(this._suspendTimer);
      this._suspendTimer = null;
    }
    try {
      if (this.ctx.state === 'suspended' && this.ctx.resume) {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (e) { /* 静默 */ }
    this._applyBusGains(0.18);
    this._musicT = 0.06;
    this._hbT = 0;
    this._pruneVoices('music');
    this._pruneVoices('sfx');
    this._pruneVoices('ui');
  }

  // 场景/音量淡入淡出（0=静音，1=当前设置音量）
  fadeOut(sec = 0.25) {
    this._masterFade = 0;
    this._applyBusGains(sec);
  }

  fadeIn(sec = 0.35) {
    this._masterFade = 1;
    this._applyBusGains(sec);
  }

  fadeMaster(target, sec = 0.3) {
    this._masterFade = clamp(Number(target) || 0, 0, 1);
    this._applyBusGains(sec);
  }

  // 切换海图：BGM 调式/主音在 _runStep 自动跟随，环境层交叉淡化
  setMap(id) {
    if (!MAP_PROFILES[id] || id === this._map) return;
    this._map = id;
    if (!this.ok) return;
    this._buildMapAmbient(id);
    this._applyMapAmbient(0.8);
  }

  setReducedMotion(on) {
    const v = !!on;
    if (this.reducedMotion === v) return;
    this.reducedMotion = v;
    this.simple = this.low || this.reducedMotion;
    this._applyVoiceBudget();
    if (this.ok) {
      this._canPan = !this.simple && typeof this.ctx.createStereoPanner === 'function';
      this._applyBusGains(0.12);
    }
  }

  // 新一局复位：上一局残血/BOSS 的强度不要带进开场静海
  resetRun() {
    this.storm = 0;
    this.bellT = 1.5;
    this._intensity = 0.08;
    this._density = 0;
    this._bossMix = 0;
    this._bossHp = 1;
    this._dangerMix = 0;
    this._xpChain = 0;
    this._xpChainT = -9;
    this._warnT = 0;
    this._ambT = Math.max(3, (this._profile().bellGap || 8) * 0.4);
    if (this.ok) this._applyBusGains(0.15);
  }

  // 切 BGM 主题：分层交叉淡化（不硬切）；fadeSec 只影响混合速率
  setTheme(name, fadeSec = 0.35) {
    if (!this.ok || this.theme === name) return;
    if (name !== 'menu' && name !== 'game' && name !== 'boss' && name !== 'result') return;
    this.theme = name;
    this.musicStep = 0;
    this._musicT = 0.04;
    this._mixRate = 3 / Math.max(0.15, fadeSec);
  }

  setMusicOn(on) {
    this.musicOn = !!on;
    this._applyBusGains(0.16);
  }

  setSfxOn(on) {
    this.sfxOn = !!on;
    this._applyBusGains(0.12);
  }

  setMasterVolume(v) {
    const n = Number(v);
    if (Number.isFinite(n)) this._vol.master = clamp(n, 0, 1);
    this._applyBusGains(0.12);
  }

  setMusicVolume(v) {
    const n = Number(v);
    if (Number.isFinite(n)) this._vol.music = clamp(n, 0, 1);
    this._applyBusGains(0.12);
  }

  setSfxVolume(v) {
    const n = Number(v);
    if (Number.isFinite(n)) this._vol.sfx = clamp(n, 0, 1);
    this._applyBusGains(0.12);
  }

  setAmbientVolume(v) {
    const n = Number(v);
    if (Number.isFinite(n)) this._vol.ambient = clamp(n, 0, 1);
    this._applyBusGains(0.12);
  }

  setUiVolume(v) {
    const n = Number(v);
    if (Number.isFinite(n)) this._vol.ui = clamp(n, 0, 1);
    this._applyBusGains(0.12);
  }

  setVolumes(o = {}) {
    this._sanitizeVolumes(o);
    this._applyBusGains(0.12);
  }

  setMuted(on) {
    this.muted = !!on;
    this._applyBusGains(0.12);
  }

  _ramp(node, target, time = 0.1) {
    if (!node || !node.gain) return;
    try {
      const g = node.gain;
      const t = this.ctx ? this.ctx.currentTime : 0;
      if (time <= 0 || !g.setTargetAtTime) g.value = target;
      else g.setTargetAtTime(target, t, Math.max(0.005, time / 3));
    } catch (e) { /* 静默 */ }
  }

  _applyBusGains(fade = 0.12) {
    if (!this.ok) return;
    const v = this._vol;
    const warnDuck = this._warnT > 0 ? 0.55 : 1;
    const masterFade = (this._bgPaused || this.muted) ? 0 : this._masterFade;
    const master = masterFade * clamp(v.master, 0, 1) * 0.75;
    const musicOn = this.musicOn ? 1 : 0;
    const sfxOn = this.sfxOn ? 1 : 0;
    const bgm = musicOn * clamp(v.music, 0, 1) * (warnDuck < 1 ? 0.78 : 1);
    const ambient = musicOn * clamp(v.music, 0, 1) * clamp(v.ambient, 0, 1) * (warnDuck < 1 ? 0.85 : 1);
    const combat = sfxOn * clamp(v.sfx, 0, 1) * warnDuck;
    const ui = sfxOn * clamp(v.sfx, 0, 1) * clamp(v.ui, 0, 1);
    this._busTargets = { master, bgm, ambient, combat, ui };
    this._ramp(this.master, master, fade);
    this._ramp(this.bgmGain, bgm, fade);
    this._ramp(this.ambientGain, ambient, fade);
    this._ramp(this.combatGain, combat, fade);
    this._ramp(this.uiGain, ui, fade);
  }

  info() {
    return {
      version: VERSION,
      ok: this.ok,
      tier: this.tier,
      low: this.low,
      reducedMotion: this.reducedMotion,
      simple: this.simple,
      theme: this.theme,
      map: this._map,
      buses: {
        master: !!this.master,
        bgm: !!this.bgmGain,
        ambient: !!this.ambientGain,
        combat: !!this.combatGain,
        ui: !!this.uiGain,
      },
      limiter: !!this.comp,
      volumes: { ...this._vol },
      busTargets: { ...this._busTargets },
      muted: this.muted,
      musicOn: this.musicOn,
      sfxOn: this.sfxOn,
      max: { music: this._maxMusic, sfx: this._maxSfx, ui: this._maxUi },
      canPan: this._canPan,
      mapProfiles: Object.keys(this._mapAmbient),
      stats: {
        plays: this.stats.plays,
        byName: { ...this.stats.byName },
        byBus: { ...this.stats.byBus },
      },
    };
  }

  // ── 动态混音 + 调度 ─────────────────────────────────────────────────────
  // state: { scene, storm, boss, density(0..1), hp(0..1), t(秒), bossHp, win, map }
  update(dt, state = {}) {
    if (!this.ok) return;
    this.t += dt;

    if (state.map && MAP_PROFILES[state.map] && state.map !== this._map) this.setMap(state.map);

    const scene = state.scene || 'game';
    const running = !this.ctx.state || this.ctx.state === 'running';

    // 预警闪避：Boss 预警期间压战斗/音乐，结束后恢复
    if (this._warnT > 0) {
      this._warnT = Math.max(0, this._warnT - dt);
      if (this._warnT === 0) this._applyBusGains(0.22);
    }

    // 场景整体压低：菜单更轻、升级暂停更闷、结算稍收
    const duckTarget = scene === 'menu' ? 0.72 : scene === 'levelup' ? 0.4
      : scene === 'result' ? 0.85 : 1;
    this._sceneDuck += (duckTarget - this._sceneDuck) * Math.min(1, dt * 3.2);

    // 风暴/压迫环境层（低配/减弱动态时压低）
    const want = Math.max(0, Math.min(1, state.storm || 0)) + (state.boss ? 0.3 : 0);
    this.storm += (Math.min(1.2, want) - this.storm) * Math.min(1, dt * 0.7);
    const stormK = this.simple ? 0.6 : 1;
    this.stormGain.gain.value = (0.012 + this.storm * 0.062 * stormK) * this._sceneDuck;
    const ambRoot = this._mapAmbient[this._map];
    if (ambRoot && ambRoot.gain) {
      const ambTarget = (this.simple ? 0.8 : 1) * (1 + this.storm * 0.08) * this._sceneDuck;
      this._ramp(ambRoot.gain, ambTarget, 0.25);
    }

    // 局势强度：剩余血量 / 怪物密度 / 局内时间 / BOSS 四条输入
    if (scene === 'game') {
      const timeK = clamp((state.t || 0) / 180, 0, 1);
      const density = clamp(state.density || 0, 0, 1);
      const hp = state.hp == null ? 1 : clamp(state.hp, 0, 1);
      const bossOn = state.boss ? 1 : 0;
      const bossHp = state.bossHp == null ? 1 : clamp(state.bossHp, 0, 1);
      this._density += (density - this._density) * Math.min(1, dt * 2.2);
      this._bossMix += (bossOn - this._bossMix) * Math.min(1, dt * 2.4);
      this._bossHp += (bossHp - this._bossHp) * Math.min(1, dt * 1.6);
      // 低血量：从 55% 开始缓慢加压，35% 以下明显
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
      this._dangerMix += (0 - this._dangerMix) * Math.min(1, dt * 1.5);
    } else if (scene === 'result') {
      this._win = !!state.win;
      this._bossMix += (0 - this._bossMix) * Math.min(1, dt * 1.5);
      this._dangerMix += (0 - this._dangerMix) * Math.min(1, dt * 1.5);
    }

    // 分层权重
    const I = this._intensity;
    const tgt = { menu: 0, calm: 0, rise: 0, clash: 0, boss: 0, danger: 0, result: 0 };
    if (scene === 'menu') {
      tgt.menu = 1;
    } else if (scene === 'result') {
      tgt.result = 1;
    } else {
      tgt.calm = 1 - smooth(0.18, 0.62, I);
      tgt.rise = smooth(0.13, 0.46, I) * (1 - smooth(0.8, 1.05, I) * 0.65);
      tgt.clash = smooth(0.56, 0.94, I);
      tgt.boss = this._bossMix;
      tgt.danger = this._dangerMix;
    }
    const rate = Math.min(1, dt * this._mixRate);
    for (const k in this._mix) {
      this._mix[k] += (tgt[k] - this._mix[k]) * rate;
      const lv = this._mix[k] * this._sceneDuck;
      if (this._layer[k] && Number.isFinite(lv)) this._layer[k].gain.value = lv;
    }

    if (!running || this._bgPaused) return;
    if (!this.musicOn || this._vol.music <= 0 || this.muted) { this._musicT = 0.12; return; }

    // 钟声：平时稀疏，风暴里更密；接在环境总线上，受音乐开关控制
    this.bellT -= dt;
    if (this.bellT <= 0) {
      const prof = this._profile();
      this.bellT = (prof.bellGap || 8.5) - this.storm * 3 + Math.random() * 4;
      if (!this.reducedMotion) this._bell();
    }

    // 地貌环境纹理：每张图独立音色，低频/减弱动态时跳过
    this._ambT -= dt;
    if (this._ambT <= 0) {
      const prof = this._profile();
      this._ambT = (prof.bellGap || 8) * 0.65 + Math.random() * 4;
      if (!this.simple && !this.reducedMotion) this._mapTexture();
    }

    // 心跳：BOSS 层或低血量层驱动；残血越狠跳得越快
    const heart = Math.max(this._mix.boss, this._mix.danger);
    if (heart > 0.12) {
      this._hbT -= dt;
      if (this._hbT <= 0) {
        this._heartbeat(clamp(heart, 0.15, 1) * (this.simple ? 0.7 : 1));
        // BOSS 残血时心跳再快一档，给"快斩掉了"的推进感
        const urgency = this._bossMix * (1 - this._bossHp) * 0.28;
        this._hbT = Math.max(0.42, 1.25 - heart * 0.55 - urgency);
      }
    } else {
      this._hbT = 0.45;
    }

    // BGM 网格：越紧张 BPM 越高；BOSS 再抬一档；海图有各自基准速度
    const prof = this._profile();
    let bpm = 62 + (prof.bpm || 0);
    if (this.theme === 'menu') bpm = 56;
    else if (this.theme === 'result') bpm = this._win ? 56 : 50;
    else bpm = 64 + (prof.bpm || 0) + this._intensity * 42 + this._bossMix * 10;
    this._stepDur = clamp(60 / bpm / 4, 0.052, 0.24);

    this._musicT -= dt;
    let guard = 0;
    while (this._musicT <= 0 && guard++ < 3) {
      this._musicStep();
      this._musicT += this._stepDur;
    }
  }

  _musicStep() {
    const step = this.musicStep++ & 15;
    const bar = Math.floor(this.musicStep / 16);
    if (this.theme === 'result') this._resultStep(step, bar);
    else if (this.theme === 'menu') this._menuStep(step, bar);
    else this._runStep(step, bar);
  }

  // 建设期/压力/决战三层在同一网格上叠，按权重取舍；主音/调式随海图变化
  _runStep(step, bar) {
    const L = this._layer;
    const density = this._density;
    const calm = this._mix.calm;
    const rise = this._mix.rise;
    const clash = this._mix.clash;
    const boss = this._mix.boss;
    const danger = this._mix.danger;
    const prof = this._profile();
    const root = prof.root;
    const scale = prof.scale;

    if (calm > 0.05) {
      if (step % 8 === 0) {
        this._tone(root * 0.5, 'sine', 3.6, 0.013 * calm, { bus: L.calm, track: 'music', attack: 0.7 });
        this._tone(root * 0.75, 'sine', 3.2, 0.008 * calm, { bus: L.calm, track: 'music', attack: 0.8 });
      }
      if ((step === 2 || step === 10) && Math.random() < 0.55) {
        const semi = pick(scale);
        this._tone(semiToHz(root, semi), 'sine', 2.4, 0.011 * calm, { bus: L.calm, track: 'music' });
      }
    }

    if (rise > 0.08) {
      if (step % 2 === 0) {
        const semi = step % 4 === 0 ? scale[0] : scale[1];
        this._tone(semiToHz(root * 0.25, semi), 'triangle', 0.18, 0.017 * rise, { bus: L.rise, track: 'music' });
      }
      if (step % 2 === 0 && Math.random() < 0.5 + density * 0.28) {
        const semi = pick(scale);
        this._tone(semiToHz(root * 0.5, semi), 'triangle', 0.12, 0.008 * rise, {
          bus: L.rise, track: 'music', pan: rnd(-0.35, 0.35),
        });
      }
      if (step === 0 && bar % 2 === 0 && !this.simple && !this.reducedMotion) {
        this._noise(1.6, 0.0055 * rise, prof.cutoff, 'bandpass', {
          bus: L.rise, track: 'music', sweep: prof.cutoff + 1200, q: 1.4,
        });
      }
    }

    if (clash > 0.06) {
      if (step % 4 === 0 || (step === 14 && Math.random() < 0.22)) this._kick(0.042 * clash);
      if (step === 4 || step === 12) this._snare(0.032 * clash);
      else if (!this.simple && step % 4 === 2 && Math.random() < 0.12 + density * 0.2) {
        this._snare(0.016 * clash);
      }
      if (!this.simple && !this.reducedMotion && Math.random() < 0.22 + density * 0.3) {
        this._noise(0.03, 0.0045 * clash, 6500, 'highpass', {
          bus: L.clash, track: 'music', pan: rnd(-0.5, 0.5),
        });
      }
      if (step === 0 || step === 8) {
        this._tone(root * 0.25, 'sawtooth', 0.36, 0.011 * clash, { bus: L.clash, track: 'music', attack: 0.03 });
        this._tone(root * 0.375, 'sawtooth', 0.34, 0.007 * clash, { bus: L.clash, track: 'music', attack: 0.03, detune: 6 });
      }
      if (step === 0 && bar % 2 === 0) {
        // 小二度长音：只在决战层出现，制造"绷紧"的压迫
        this._tone(root * 0.5, 'sine', 2.4, 0.011 * clash, { bus: L.clash, track: 'music', attack: 1.1 });
        this._tone(root * 0.5 * 1.059, 'sine', 2.4, 0.009 * clash, { bus: L.clash, track: 'music', attack: 1.2 });
      }
    }

    if (boss > 0.12) {
      if (step % 4 === 2) {
        this._noise(0.1, 0.014 * boss, 880, 'bandpass', { bus: L.boss, track: 'music', q: 2.2 });
      }
      if (step === 0 && bar % 2 === 1) {
        this._tone(root * 0.25, 'sawtooth', 1.8, 0.011 * boss, { bus: L.boss, track: 'music', attack: 0.6 });
        this._tone(root * 0.25 * 1.06, 'sawtooth', 1.8, 0.007 * boss, { bus: L.boss, track: 'music', attack: 0.7 });
      }
      if (step === 6 && Math.random() < 0.5) {
        this._tone(root * 4, 'sine', 0.6, 0.007 * boss, { bus: L.boss, track: 'music', slide: 0.96 });
      }
    }

    if (danger > 0.12 && step === 0 && bar % 2 === 0) {
      this._tone(root * 0.5, 'sine', 2.2, 0.009 * danger, { bus: L.danger, track: 'music', attack: 0.9 });
      this._tone(root * 0.5 * 0.945, 'sine', 2.2, 0.007 * danger, { bus: L.danger, track: 'music', attack: 1.0 });
    }
  }

  _mapTexture() {
    const bus = this.ambientGain;
    const o = { bus, track: 'music' };
    const id = this._map;
    if (id === 'lagoon') {
      this._noise(0.5, 0.008, 520, 'bandpass', { ...o, sweep: 1400, q: 1.6 });
      this._tone(1320, 'sine', 0.16, 0.006, { ...o, slide: 1.3 });
    } else if (id === 'strait') {
      this._noise(0.14, 0.010, 2400, 'highpass', { ...o, sweep: 4200 });
      this._tone(1560, 'triangle', 0.12, 0.005, { ...o, slide: 0.72 });
    } else if (id === 'isles') {
      this._tone(130, 'sawtooth', 0.22, 0.006, { ...o, slide: 0.86 });
      this._noise(0.3, 0.006, 420, 'lowpass', { ...o, sweep: 780 });
    } else if (id === 'abyss') {
      this._tone(82, 'sine', 1.8, 0.009, { ...o, slide: 0.82, attack: 0.4 });
      this._tone(41, 'sine', 1.6, 0.005, { ...o, slide: 0.9, attack: 0.5 });
    } else {
      this._noise(1.4, 0.011, 280, 'bandpass', { ...o, sweep: 1100, q: 1.2 });
      this._tone(110, 'sawtooth', 0.8, 0.005, { ...o, slide: 1.4, attack: 0.2 });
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
    const prof = this._profile();
    const root = prof.root;
    if (step === 0 || step === 8) {
      this._tone(root * 0.5, 'sine', 4.2, 0.012, { bus: L, track: 'music', attack: 0.9 });
      this._tone(root * 0.75, 'sine', 3.8, 0.008, { bus: L, track: 'music', attack: 1.0 });
    }
    if (step === 0) {
      this._tone(root * 0.25, 'triangle', 3.6, 0.009, { bus: L, track: 'music', attack: 0.8 });
    }
    if ((step === 2 || step === 6 || step === 10 || step === 14) && Math.random() < 0.58) {
      const semi = pick(prof.scale);
      this._tone(semiToHz(root, semi), 'sine', 2.8, 0.013, { bus: L, track: 'music' });
    }
    if (step === 0 && bar % 3 === 0 && !this.simple) {
      this._noise(2.4, 0.004, prof.cutoff, 'bandpass', { bus: L, track: 'music', sweep: prof.cutoff + 380, q: 1.1 });
    }
  }

  _resultStep(step, bar) {
    const L = this._layer.result;
    const win = this._win;
    const prof = this._profile();
    const root = prof.root;
    // 胜利用大三和弦（皮卡第三度收束），失败回到小调下行
    const chords = win
      ? [[0, 4, 7, 12], [-3, 1, 4, 9], [-5, 0, 4, 7], [0, 4, 7, 12]]
      : [[0, 3, 7, 12], [-2, 2, 5, 10], [-4, 1, 5, 8], [-5, 0, 3, 7]];
    const chord = chords[bar % chords.length];
    if (step === 0) {
      for (const semi of chord) {
        this._tone(semiToHz(root * 0.5, semi), 'sine', 5.2, 0.011, { bus: L, track: 'music', attack: 1.0 });
      }
      this._tone(semiToHz(root * 0.25, chord[0]), 'triangle', 4.8, 0.009, { bus: L, track: 'music', attack: 0.9 });
    }
    if (step === 4 || step === 8 || step === 12) {
      if (Math.random() < 0.7) {
        const mel = win ? [12, 16, 19, 24, 27] : [12, 10, 7, 5, 3, 0];
        const semi = pick(mel);
        this._tone(semiToHz(root * 0.5, semi), 'sine', 2.4, 0.014, { bus: L, track: 'music' });
      }
    }
    if (win && step === 0 && bar === 0 && !this.simple) {
      this._noise(1.2, 0.006, 2600, 'highpass', { bus: L, track: 'music', sweep: 5200 });
    }
  }

  _bell() {
    const prof = this._profile();
    const f = semiToHz(prof.root, pick(prof.scale));
    this._tone(f, 'sine', 3.2, 0.026, { bus: this.ambientGain, track: 'music' });
    this._tone(f * 2, 'sine', 2.2, 0.012, { bus: this.ambientGain, track: 'music', delay: 0.05 });
  }

  // ── 声部预算 ──────────────────────────────────────────────────────────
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
    const max = kind === 'music' ? this._maxMusic : kind === 'ui' ? this._maxUi : this._maxSfx;
    return arr.length < max;
  }

  _trackVoice(kind, dur) {
    const arr = this._voices[kind];
    if (!arr) return;
    arr.push(this.ctx.currentTime + dur + 0.06);
  }

  _can(key, gap) {
    const g = (this.low || this.reducedMotion) ? gap * 1.35 : gap;
    const now = this.t;
    if ((this._last[key] || -99) + g > now) return false;
    this._last[key] = now;
    return true;
  }

  // ── 合成基元 ──────────────────────────────────────────────────────────
  // o: { delay, slide, attack, hold, detune, pan, bus, track }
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
      const peak = Math.max(0.0002, gain);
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

  // o: { delay, sweep, q, pan, bus, track, offset }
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
      g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      this._connect(g, o);
      // 随机起点：同一条底噪不会每次听起来完全一样；
      // 超过底噪长度的事件（上涌/风暴）用循环，避免尾段被硬切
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
    const bus = o.bus || this.combatGain || this.sfxGain;
    if (o.pan && this._canPan) {
      try {
        const p = this.ctx.createStereoPanner();
        p.pan.value = clamp(o.pan, -1, 1);
        g.connect(p);
        p.connect(bus);
        return;
      } catch (e) { /* 回退直连 */ }
    }
    g.connect(bus);
  }

  _combat() { return { track: 'sfx', bus: this.combatGain }; }
  _ui() { return { track: 'ui', bus: this.uiGain }; }

  // ── 武器/进化音色解析（新武器 ID 自动获得确定性音色，不依赖硬编码） ──
  weaponVoice(id) {
    if (WEAPON_VOICES[id]) return { ...WEAPON_VOICES[id], id };
    const h = hashStr(id);
    return {
      id,
      freq: 180 + (h % 520),
      wave: ['sawtooth', 'triangle', 'square', 'sine'][h % 4],
      slide: 0.45 + ((h >>> 3) % 60) / 100,
      noise: 500 + ((h >>> 6) % 2400),
      dur: 0.16 + ((h >>> 9) % 12) / 100,
      gap: 0.09,
    };
  }

  evolutionVoice(id) {
    if (EVOLUTION_VOICES[id]) return { ...EVOLUTION_VOICES[id], id };
    const h = hashStr(id);
    return {
      id,
      root: (h % 13) - 6,
      chord: [0, 3 + (h % 5), 7, 12 + (h % 5)],
      wave: ['sawtooth', 'triangle', 'sine'][h % 3],
    };
  }

  // ── 音效 ──────────────────────────────────────────────────────────────
  // opts: { src, weapon, kind, damage, ... } 只影响音色/力度，不改变玩法
  play(name, opts = {}) {
    if (!this.ok || this._bgPaused || !this.sfxOn || this.muted || this._vol.sfx <= 0) return;
    if (String(name || '').startsWith('evo:')) {
      if (!this._can('evolve', 0.05)) return;
      this._recordPlay(name, 'combat');
      this._playEvolve(name.slice(4), this._combat());
      return;
    }
    const isUi = UI_SFX.has(name);
    const busName = isUi ? 'ui' : 'combat';
    const sfx = isUi ? this._ui() : this._combat();
    this._recordPlay(name, busName);

    switch (name) {
      case 'cannon': {
        this._cannonSfx(sfx);
        break;
      }
      case 'weapon': {
        this._playWeapon(opts.weapon || opts.src || 'broadside', sfx);
        break;
      }
      case 'hit': {
        if (!this._can('hit', 0.045)) return;
        this._playHit(opts.src || 'cannon', sfx);
        break;
      }
      case 'net': {
        // 拖网兜到鱼：湿绳绷紧 + 短促拍水，区别于炮火命中
        if (!this._can('net', 0.14)) return;
        this._noise(0.16, 0.032, 520, 'bandpass', { ...sfx, sweep: 260, q: 1.5 });
        this._tone(148, 'triangle', 0.12, 0.02, { ...sfx, slide: 0.68 });
        break;
      }
      case 'depthDrop': {
        // 深弹抛飞：下滑哨音 + 风声，提示落点要来了
        if (!this._can('depthDrop', 0.18)) return;
        this._tone(640, 'sine', 0.42, 0.016, { ...sfx, slide: 0.32 });
        this._noise(0.32, 0.02, 720, 'bandpass', { ...sfx, sweep: 260, q: 1.2 });
        break;
      }
      case 'depthBoom': {
        // 深弹落海：低频闷爆 + 迟半拍的水幕，和水雷小爆点完全不同的体量
        if (!this._can('depthBoom', 0.22)) return;
        this._tone(46, 'sine', 0.62, 0.12, { ...sfx, slide: 0.55 });
        this._tone(72, 'triangle', 0.36, 0.06, { ...sfx, slide: 0.7 });
        this._noise(0.55, 0.11, 150, 'lowpass', { ...sfx, sweep: 55 });
        this._noise(0.42, 0.05, 1800, 'highpass', { ...sfx, delay: 0.04, sweep: 900 });
        break;
      }
      case 'oil': {
        // 鲸油喷出：湿润挤压声 + 下行油滴，低闷不亮
        if (!this._can('oil', 0.16)) return;
        this._noise(0.22, 0.036, 420, 'bandpass', { ...sfx, sweep: 180, q: 1.4 });
        this._tone(190, 'sine', 0.14, 0.02, { ...sfx, slide: 0.6 });
        break;
      }
      case 'kill': {
        if (!this._can('kill', 0.06)) return;
        this._playKill(opts.src, sfx);
        break;
      }
      case 'xp': {
        if (!this._can('xp', 0.04)) return;
        // 连续拾取：音高沿五声阶梯上行，最多抬 5 格，停顿后回落
        if (this.t - this._xpChainT < 0.55) this._xpChain = Math.min(6, this._xpChain + 1);
        else this._xpChain = 0;
        this._xpChainT = this.t;
        const semi = PENTA[this._xpChain % PENTA.length] + 12;
        const f = semiToHz(440, semi) * rnd(0.99, 1.01);
        this._tone(f, 'sine', 0.08, 0.026 * rnd(0.9, 1.06), { ...sfx, slide: 1.06 });
        if (!this.simple) this._tone(f * 2, 'sine', 0.05, 0.008, sfx);
        break;
      }
      case 'item': {
        if (!this._can('item', 0.1)) return;
        const f = 520 * rnd(0.95, 1.07);
        this._tone(f, 'sine', 0.18, 0.045, { ...sfx, slide: 1.6 });
        this._tone(f * 1.5, 'sine', 0.24, 0.03, { ...sfx, delay: 0.05, slide: 1.35 });
        if (!this.simple) this._noise(0.2, 0.018, 2600, 'highpass', { ...sfx, sweep: 4200 });
        break;
      }
      case 'hurt': {
        if (!this._can('hurt', 0.16)) return;
        const f = 160 * rnd(0.9, 1.1);
        const dmgK = clamp((opts.damage || 6) / 12, 0.6, 1.4);
        this._tone(f, 'sawtooth', 0.3, 0.09 * dmgK, { ...sfx, slide: 0.42 });
        this._noise(0.22, 0.06 * dmgK, 380, 'lowpass', { ...sfx, sweep: 150 });
        if (!this.simple) this._tone(f * 1.5, 'triangle', 0.12, 0.025, sfx);
        break;
      }
      case 'levelup': {
        const f = 523.25;
        this._tone(f, 'triangle', 0.18, 0.05, sfx);
        this._tone(f * 1.25, 'triangle', 0.2, 0.05, { ...sfx, delay: 0.08 });
        this._tone(f * 1.5, 'triangle', 0.34, 0.055, { ...sfx, delay: 0.16 });
        this._tone(f * 2, 'sine', 0.5, 0.035, { ...sfx, delay: 0.24 });
        this._noise(0.4, 0.012, 3200, 'highpass', { ...sfx, sweep: 6000 });
        break;
      }
      case 'evolve': {
        if (!this._can('evolve', 0.4)) return;
        this._playEvolve(opts.weapon || opts.kind || opts.src || 'broadside', sfx);
        break;
      }
      case 'jump': {
        if (!this._can('jump', 0.35)) return;
        this._noise(0.45, 0.08, 1400, 'bandpass', { ...sfx, sweep: 500, q: 1.1 });
        this._tone(300, 'sine', 0.4, 0.04, { ...sfx, slide: 1.8 });
        break;
      }
      case 'bossRise': {
        this._tone(48, 'sawtooth', 1.8, 0.11, { ...sfx, slide: 1.25 });
        this._noise(1.8, 0.09, 180, 'lowpass', { ...sfx, sweep: 420 });
        this._tone(96, 'triangle', 1.4, 0.035, { ...sfx, delay: 0.35, slide: 0.8 });
        break;
      }
      case 'bossTell': {
        // 高危招式前摇：上行气鸣 + 短促金属预警，和命中声（bossSweep）区分
        if (!this._can('bossTell', 0.28)) return;
        this._tone(196, 'triangle', 0.55, 0.05, { ...sfx, slide: 1.9 });
        this._tone(392, 'sine', 0.42, 0.03, { ...sfx, delay: 0.05, slide: 1.5 });
        this._noise(0.34, 0.035, 900, 'bandpass', { ...sfx, sweep: 2600, q: 1.8 });
        break;
      }
      case 'bossSweep': {
        if (!this._can('bossSweep', 0.4)) return;
        this._noise(0.4, 0.13, 700, 'bandpass', { ...sfx, sweep: 260, q: 1.4 });
        this._tone(110, 'sawtooth', 0.34, 0.04, { ...sfx, slide: 0.6 });
        break;
      }
      case 'bossRage': {
        this._playBossRage(sfx);
        break;
      }
      case 'bossSummon': {
        if (!this._can('bossSummon', 0.25)) return;
        this._noise(0.3, 0.035, 500, 'bandpass', { ...sfx, sweep: 1600, q: 1.6 });
        break;
      }
      case 'bossDead': {
        this._tone(180, 'sawtooth', 1.4, 0.12, { ...sfx, slide: 0.3 });
        this._noise(1.2, 0.11, 300, 'lowpass', { ...sfx, sweep: 90 });
        this._tone(880, 'sine', 1.0, 0.025, { ...sfx, delay: 0.35, slide: 1.6 });
        break;
      }
      case 'victory': {
        const notes = [0, 4, 7, 12, 16, 19];
        notes.forEach((semi, i) => {
          this._tone(semiToHz(261.63, semi), 'triangle', 0.5, 0.045, { ...sfx, delay: i * 0.09 });
        });
        this._noise(0.8, 0.02, 3000, 'highpass', { ...sfx, sweep: 7000 });
        break;
      }
      case 'defeat': {
        const notes = [12, 10, 7, 3, 0, -5];
        notes.forEach((semi, i) => {
          this._tone(semiToHz(220, semi), 'triangle', 0.7, 0.04, { ...sfx, delay: i * 0.14 });
        });
        this._tone(55, 'sine', 2.2, 0.05, { ...sfx, slide: 0.7 });
        break;
      }
      case 'ui': {
        this._tone(520, 'square', 0.05, 0.022, sfx);
        break;
      }
      case 'uiConfirm': {
        if (!this._can('uiConfirm', 0.06)) return;
        this._tone(620, 'triangle', 0.07, 0.026, sfx);
        this._tone(930, 'triangle', 0.10, 0.022, { ...sfx, delay: 0.05 });
        break;
      }
      case 'uiBack': {
        if (!this._can('uiBack', 0.06)) return;
        this._tone(430, 'triangle', 0.07, 0.022, { ...sfx, slide: 0.82 });
        break;
      }
      case 'uiTab': {
        if (!this._can('uiTab', 0.05)) return;
        this._tone(760, 'sine', 0.045, 0.018, sfx);
        break;
      }
      case 'uiError': {
        if (!this._can('uiError', 0.12)) return;
        this._tone(180, 'square', 0.12, 0.026, { ...sfx, slide: 0.9 });
        this._tone(150, 'square', 0.14, 0.02, { ...sfx, delay: 0.1 });
        break;
      }
      case 'wLightning': this._sfxWeaponKey('lightning', sfx); break;
      case 'wLantern': this._sfxWeaponKey('lantern', sfx); break;
      case 'wDolphin': this._sfxWeaponKey('dolphin', sfx); break;
      case 'wWhirlpool': this._sfxWeaponKey('whirlpool', sfx); break;
      case 'wCharge': this._sfxWeaponKey('charge', sfx); break;
      case 'wFrost': this._sfxWeaponKey('frost', sfx); break;
      case 'wMine': this._sfxWeaponKey('mine', sfx); break;
      case 'wBeacon': this._sfxWeaponKey('beacon', sfx); break;
      case 'wBallista': this._sfxWeaponKey('ballista', sfx); break;
      case 'wWhalesong': this._sfxWeaponKey('whalesong', sfx); break;
      case 'wTentacle': this._sfxWeaponKey('tentacle', sfx); break;
      case 'mineBoom': {
        if (!this._can('mineBoom', 0.09)) return;
        this._noise(0.34, 0.11, 900, 'lowpass', { ...sfx, sweep: 130, q: 0.8 });
        this._tone(86, 'sine', 0.28, 0.075, { ...sfx, slide: 0.36 });
        if (!this.simple) this._noise(0.08, 0.035, 2800, 'highpass', sfx);
        break;
      }
      case 'pierce': {
        if (!this._can('pierce', 0.08)) return;
        this._noise(0.09, 0.05, 2400, 'bandpass', { ...sfx, sweep: 1200, q: 2.0 });
        this._tone(340, 'square', 0.09, 0.032, { ...sfx, slide: 0.55 });
        break;
      }
      case 'pufferBoom': {
        if (!this._can('pufferBoom', 0.12)) return;
        this._noise(0.32, 0.10, 760, 'lowpass', { ...sfx, sweep: 180 });
        this._tone(70, 'sine', 0.3, 0.06, { ...sfx, slide: 0.42 });
        break;
      }
      case 'pufferDefuse': {
        if (!this._can('pufferDefuse', 0.12)) return;
        this._noise(0.22, 0.03, 1600, 'highpass', { ...sfx, sweep: 3800 });
        this._tone(520, 'sine', 0.16, 0.022, { ...sfx, slide: 0.6 });
        break;
      }
      case 'lurePulse': {
        if (!this._can('lurePulse', 0.16)) return;
        this._tone(440, 'sine', 0.28, 0.022, { ...sfx, slide: 1.18 });
        this._noise(0.24, 0.012, 1800, 'bandpass', { ...sfx, sweep: 2600, q: 1.5 });
        break;
      }
      case 'eelZap': {
        if (!this._can('eelZap', 0.1)) return;
        this._noise(0.16, 0.045, 3200, 'highpass', { ...sfx, sweep: 5200 });
        this._tone(240, 'sawtooth', 0.14, 0.028, { ...sfx, slide: 2.2 });
        break;
      }
      case 'poison': {
        if (!this._can('poison', 0.16)) return;
        this._noise(0.3, 0.03, 520, 'bandpass', { ...sfx, sweep: 300, q: 1.8 });
        this._tone(190, 'sine', 0.22, 0.022, { ...sfx, slide: 0.7 });
        break;
      }
      case 'eliteSpawn': {
        this._tone(147, 'sawtooth', 0.5, 0.035, { ...sfx, slide: 1.15 });
        this._noise(0.45, 0.035, 700, 'bandpass', { ...sfx, sweep: 1900, q: 1.7 });
        break;
      }
      case 'eliteSplit': {
        if (!this._can('eliteSplit', 0.1)) return;
        this._noise(0.16, 0.028, 1400, 'bandpass', { ...sfx, sweep: 2600, q: 1.6 });
        this._tone(660, 'triangle', 0.1, 0.022, { ...sfx, slide: 1.5 });
        break;
      }
      case 'sharkBreach': {
        if (!this._can('sharkBreach', 0.35)) return;
        this._noise(0.5, 0.06, 900, 'bandpass', { ...sfx, sweep: 260, q: 1.1 });
        this._tone(62, 'sine', 0.5, 0.045, { ...sfx, slide: 0.6 });
        break;
      }
      case 'rescue': {
        if (!this._can('rescue', 0.3)) return;
        [0, 4, 7, 12].forEach((s, i) => this._tone(semiToHz(392, s), 'triangle', 0.34, 0.028, { ...sfx, delay: i * 0.07 }));
        break;
      }
      case 'armorBrace': {
        if (!this._can('armorBrace', 0.2)) return;
        this._tone(220, 'square', 0.1, 0.024, { ...sfx, slide: 0.9 });
        this._noise(0.12, 0.026, 1900, 'bandpass', { ...sfx, q: 2.2 });
        break;
      }
      case 'ultimate': {
        this._tone(110, 'sawtooth', 0.7, 0.055, { ...sfx, slide: 2.2 });
        this._noise(0.6, 0.06, 700, 'bandpass', { ...sfx, sweep: 3200, q: 1.5 });
        this._tone(660, 'sine', 0.5, 0.025, { ...sfx, delay: 0.12, slide: 1.4 });
        break;
      }
      case 'lastStand': {
        this._tone(73, 'sawtooth', 0.9, 0.06, { ...sfx, slide: 0.8 });
        this._tone(146, 'triangle', 0.7, 0.035, { ...sfx, delay: 0.08 });
        break;
      }
      case 'wreck': {
        this._noise(0.7, 0.06, 520, 'lowpass', { ...sfx, sweep: 120 });
        this._tone(90, 'sine', 0.7, 0.045, { ...sfx, slide: 0.4 });
        break;
      }
      case 'bossWarn': {
        if (!this._can('bossWarn', 0.45)) return;
        this._warnT = 0.32;
        this._applyBusGains(0.04);
        this._tone(220, 'sawtooth', 0.16, 0.055, { ...sfx, slide: 1.5 });
        this._tone(330, 'square', 0.14, 0.035, { ...sfx, delay: 0.13 });
        this._noise(0.12, 0.028, 1300, 'bandpass', { ...sfx, sweep: 2100, q: 2.4 });
        break;
      }
      case 'bossWarnRage': {
        if (!this._can('bossWarnRage', 0.5)) return;
        this._warnT = 0.45;
        this._applyBusGains(0.04);
        this._tone(164, 'sawtooth', 0.2, 0.06, { ...sfx, slide: 1.35 });
        this._tone(247, 'square', 0.18, 0.04, { ...sfx, delay: 0.16 });
        this._noise(0.16, 0.035, 900, 'bandpass', { ...sfx, sweep: 1800, q: 2.2 });
        break;
      }
      case 'bossPhase': {
        this._tone(98, 'sine', 1.2, 0.07, { ...sfx, slide: 0.72 });
        this._tone(196, 'triangle', 0.9, 0.03, { ...sfx, delay: 0.05 });
        break;
      }
      case 'contractAccept': {
        if (!this._can('contractAccept', 0.12)) return;
        this._tone(392, 'triangle', 0.14, 0.03, sfx);
        this._tone(523.25, 'triangle', 0.2, 0.028, { ...sfx, delay: 0.08 });
        break;
      }
      case 'contractReject': {
        if (!this._can('contractReject', 0.12)) return;
        this._tone(196, 'square', 0.14, 0.024, { ...sfx, slide: 0.84 });
        break;
      }
      case 'coopLink': {
        if (!this._can('coopLink', 0.14)) return;
        this._tone(440, 'sine', 0.16, 0.024, sfx);
        this._tone(660, 'sine', 0.18, 0.022, { ...sfx, delay: 0.1 });
        break;
      }
      case 'coopRevive': {
        if (!this._can('coopRevive', 0.3)) return;
        [0, 5, 9, 12].forEach((s, i) => this._tone(semiToHz(330, s), 'triangle', 0.4, 0.025, { ...sfx, delay: i * 0.08 }));
        break;
      }
      case 'stormThunder': {
        if (!this._can('stormThunder', 0.8)) return;
        this._noise(1.4, 0.06, 320, 'lowpass', { ...sfx, sweep: 80 });
        this._tone(48, 'sine', 1.2, 0.04, { ...sfx, slide: 0.7 });
        break;
      }
      default:
        break;
    }
  }

  _recordPlay(name, bus) {
    this.stats.plays++;
    this.stats.byName[name] = (this.stats.byName[name] || 0) + 1;
    this.stats.byBus[bus] = (this.stats.byBus[bus] || 0) + 1;
  }

  _cannonSfx(sfx) {
    if (!this._can('cannon', 0.055)) return;
    const f = 92 * rnd(0.95, 1.05);
    this._tone(f, 'sine', 0.16, 0.085 * rnd(0.92, 1.06), { ...sfx, slide: 0.42 });
    this._noise(0.13, 0.085 * rnd(0.9, 1.08), 900, 'lowpass', { ...sfx, sweep: 240, q: 0.7 });
    if (!this.simple) {
      this._noise(0.035, 0.04, 3200, 'highpass', sfx);
      this._tone(f * 2.1, 'triangle', 0.06, 0.022, sfx);
    }
  }

  _playWeapon(id, sfx) {
    const v = this.weaponVoice(id);
    if (!this._can('weapon:' + id, v.gap)) return;
    if (id === 'broadside') { this._cannonSfx(sfx); return; }
    if (id === 'lightning') {
      this._noise(0.18, 0.06, 4200, 'highpass', { ...sfx, sweep: 1400 });
      this._tone(880, 'sawtooth', 0.22, 0.04, { ...sfx, slide: 0.35 });
      this._tone(1180, 'triangle', 0.18, 0.025, { ...sfx, delay: 0.04, slide: 0.5 });
      return;
    }
    if (id === 'lantern') {
      this._tone(330, 'sine', 0.24, 0.026, { ...sfx, attack: 0.04, slide: 1.05 });
      this._tone(495, 'sine', 0.28, 0.016, { ...sfx, delay: 0.04, attack: 0.05 });
      this._noise(0.18, 0.012, 1200, 'bandpass', { ...sfx, sweep: 1900, q: 1.4 });
      return;
    }
    if (id === 'dolphin') {
      this._tone(920, 'sine', 0.08, 0.028, { ...sfx, slide: 1.75 });
      this._tone(1180, 'sine', 0.07, 0.022, { ...sfx, delay: 0.07, slide: 1.5 });
      this._noise(0.05, 0.012, 3200, 'highpass', sfx);
      return;
    }
    if (id === 'whirlpool') {
      this._noise(0.5, 0.03, 380, 'bandpass', { ...sfx, sweep: 1350, q: 1.8 });
      this._tone(74, 'sine', 0.5, 0.03, { ...sfx, slide: 0.72, attack: 0.1 });
      return;
    }
    if (id === 'charge') {
      this._noise(0.3, 0.065, 1600, 'bandpass', { ...sfx, sweep: 380, q: 1.0 });
      this._tone(150, 'sawtooth', 0.32, 0.035, { ...sfx, slide: 0.62 });
      return;
    }
    if (id === 'frost') {
      this._tone(1760, 'sine', 0.16, 0.024, { ...sfx, slide: 0.86 });
      this._tone(2340, 'triangle', 0.1, 0.014, { ...sfx, delay: 0.04 });
      this._noise(0.14, 0.014, 4600, 'highpass', { ...sfx, sweep: 2800 });
      return;
    }
    if (id === 'mine') {
      this._tone(620, 'square', 0.06, 0.026, { ...sfx, slide: 0.6 });
      this._noise(0.1, 0.018, 480, 'lowpass', sfx);
      return;
    }
    if (id === 'beacon') {
      this._tone(440, 'triangle', 0.3, 0.024, { ...sfx, slide: 1.32, attack: 0.08 });
      this._noise(0.28, 0.012, 1800, 'bandpass', { ...sfx, sweep: 2900, q: 1.6 });
      return;
    }
    if (id === 'ballista') {
      this._noise(0.12, 0.05, 1300, 'bandpass', { ...sfx, sweep: 520, q: 1.2 });
      this._tone(138, 'sawtooth', 0.18, 0.04, { ...sfx, slide: 0.46 });
      this._tone(520, 'triangle', 0.12, 0.015, { ...sfx, delay: 0.03, slide: 0.8 });
      return;
    }
    if (id === 'whalesong') {
      this._tone(110, 'sine', 0.6, 0.045, { ...sfx, slide: 1.8, attack: 0.12 });
      this._tone(165, 'sine', 0.5, 0.022, { ...sfx, delay: 0.08, slide: 1.5, attack: 0.1 });
      this._noise(0.45, 0.014, 700, 'lowpass', { ...sfx, sweep: 1600 });
      return;
    }
    if (id === 'tentacle') {
      this._noise(0.11, 0.04, 2400, 'bandpass', { ...sfx, sweep: 480, q: 1.8 });
      this._tone(300, 'triangle', 0.11, 0.03, { ...sfx, slide: 0.58 });
      return;
    }
    // 新武器（A3/A4 后续接入）自动走确定性音色
    const f = v.freq * rnd(0.97, 1.03);
    this._tone(f, v.wave, v.dur, 0.045, { ...sfx, slide: v.slide });
    this._noise(v.dur * 0.9, 0.035, v.noise, 'bandpass', { ...sfx, sweep: v.noise * 0.5, q: 1.4 });
  }

  _sfxWeaponKey(id, sfx) {
    this._playWeapon(id, sfx);
  }

  _playHit(src, sfx) {
    let v = HIT_VOICES[src];
    if (!v) {
      const h = hashStr(src);
      v = {
        f: 240 + (h % 900), wave: ['triangle', 'sine', 'sawtooth', 'square'][h % 4],
        dur: 0.05 + ((h >>> 4) % 5) / 100,
        noise: 800 + ((h >>> 7) % 3000), filter: 'bandpass', q: 1.2,
      };
    }
    const fm = 1 + ((src && src.length) ? (hashStr(src) % 17) - 8 : 0) / 200;
    const base = v.noise * rnd(0.88, 1.14);
    this._noise(v.dur, 0.038 * rnd(0.85, 1.1), base, v.filter, { ...sfx, q: v.q || 0.8 });
    if (!this.simple) {
      this._tone(v.f * fm * rnd(0.95, 1.05), v.wave, v.dur * 1.05, 0.017, { ...sfx, slide: 0.7 });
    }
  }

  _playKill(src, sfx) {
    const h = src ? hashStr(src) : 0;
    const semi = PENTA[(h + ((Math.random() * PENTA.length) | 0)) % PENTA.length];
    const f = semiToHz(440 + (h % 120), semi) * rnd(0.97, 1.03);
    this._tone(f, 'triangle', 0.09, 0.028 * rnd(0.85, 1.1), { ...sfx, slide: 0.66 });
    if (!this.simple) this._noise(0.045, 0.022, 2000, 'highpass', sfx);
  }

  _playEvolve(id, sfx) {
    const v = this.evolutionVoice(id);
    const base = 110 * Math.pow(2, (v.root || 0) / 12);
    this._tone(base, v.wave, 0.9, 0.055, { ...sfx, slide: 2.4 });
    this._tone(base * 2, 'triangle', 1.0, 0.04, { ...sfx, slide: 2.0, delay: 0.03 });
    this._noise(0.9, 0.055, 700, 'bandpass', { ...sfx, sweep: 2800, q: 2 });
    (v.chord || [0, 4, 7]).slice(0, 4).forEach((s, i) => {
      this._tone(semiToHz(base * 2, s), v.wave === 'sawtooth' ? 'triangle' : v.wave, 0.5, 0.026,
        { ...sfx, delay: 0.18 + i * 0.06, slide: 1.2 });
    });
  }

  _playBossRage(sfx) {
    this._tone(72, 'sawtooth', 0.9, 0.1, { ...sfx, slide: 1.5 });
    this._noise(0.9, 0.08, 900, 'bandpass', { ...sfx, sweep: 2600, q: 2 });
    this._tone(144, 'square', 0.6, 0.03, { ...sfx, delay: 0.12, slide: 0.8 });
  }
}
