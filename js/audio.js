// 音效与音乐：纯程序化 WebAudio 合成，不依赖任何音频素材（无外部版权来源）
//
// 结构：
//   master(限幅) ─┬─ musicGain ─┬─ 分层 BGM（menu/calm/rise/clash/boss/danger/result）
//                 │              └─ 环境层（低频海鸣 + 风暴底噪 + 远处钟声）
//                 └─ sfxGain ─── 一次性音效（全部带随机音高/力度/声像微差）
//
// BGM 不是一条循环：同一张 16 步网格上，按局势实时给各层加权。
//   calm   建设期：慢速长音 + 稀疏五声钟声
//   rise   压力上升：八分贝斯脉冲 + 琶音，随怪物密度加密
//   clash  决战：太鼓底鼓、军鼓、踩镲、低音铜管与二度不和谐长音
//   boss   BOSS 在场：心跳、金属脉冲、三全音嗡鸣；BOSS 残血心跳更快
//   danger 低血量：更暗的二度长音与警示钟
//   menu / result：独立的菜单与结算段落（胜利/失败两套和声）
//
// 移动端：声部分音乐/音效两条预算；低端机降采样底噪、减少分层与声像、收紧限频。
// 前后台：suspend()/resume() 由 Game 的 onHide/onShow 调用，后台不排新声部也不白耗电。
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17];     // 小调五声（钟声/拾取）

// P20-09 UI 五类短音效统一入口（按钮/切换/确认/取消/错误）
export const UI_SFX = Object.freeze({
  button: 'ui_btn',
  toggle: 'ui_toggle',
  confirm: 'ui_confirm',
  cancel: 'ui_cancel',
  error: 'ui_error',
});
export const UI_SFX_SPEC = Object.freeze({ wave: 'triangle', gain: 0.036 });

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
  cleaver: { f: 240, wave: 'square', dur: 0.09, noise: 1200, filter: 'bandpass', q: 1.5 },
  tether: { f: 330, wave: 'triangle', dur: 0.08, noise: 900, filter: 'bandpass', q: 1.3 },
  ricochet: { f: 880, wave: 'triangle', dur: 0.06, noise: 2600, filter: 'highpass', q: 1.1 },
  storm: { f: 160, wave: 'sawtooth', dur: 0.12, noise: 1500, filter: 'bandpass', q: 1.3 },
  ram: { f: 125, wave: 'square', dur: 0.08, noise: 500, filter: 'lowpass', q: 0.6 },
  cannonBranch: { f: 210, wave: 'triangle', dur: 0.11, noise: 1700, filter: 'bandpass', q: 1.4 },
  chargeBranch: { f: 240, wave: 'triangle', dur: 0.10, noise: 1100, filter: 'bandpass', q: 1.0 },
  beaconBranch: { f: 880, wave: 'triangle', dur: 0.06, noise: 2800, filter: 'bandpass', q: 1.6 },
  dolphinBranch: { f: 1160, wave: 'sine', dur: 0.06, noise: 3100, filter: 'highpass', q: 0.8 },
  hullRam: { f: 140, wave: 'square', dur: 0.09, noise: 620, filter: 'lowpass', q: 0.6 },
  hullLaunch: { f: 330, wave: 'triangle', dur: 0.09, noise: 1400, filter: 'bandpass', q: 1.0 },
  hullCounter: { f: 185, wave: 'sawtooth', dur: 0.11, noise: 760, filter: 'bandpass', q: 1.2 },
  hullHook: { f: 420, wave: 'square', dur: 0.08, noise: 1500, filter: 'bandpass', q: 1.6 },
  hullAnchor: { f: 96, wave: 'sine', dur: 0.14, noise: 300, filter: 'lowpass', q: 0.6 },
};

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

    this.ok = false;
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.ambGain = null;
    this.stormGain = null;
    this.comp = null;

    this.t = 0;
    this.storm = 0;          // 0..1.2 风暴/压迫强度（Game 每帧写入）
    this.bellT = 3;          // 远处钟声计时（Game 重开时重置）
    this.theme = null;       // 'menu' | 'game' | 'boss' | 'result'
    this.musicOn = true;
    this.sfxOn = true;
    this.musicVol = 1;
    this.sfxVol = 1;
    this.sceneK = 1;         // 场景整体压低（升级暂停时用）

    this._noiseBuf = null;
    this._canPan = false;
    this._bgPaused = false;
    this._last = {};         // 各音效限频时间戳
    this._xpChain = 0;
    this._xpChainT = -9;

    // 声部预算：音乐与音效分开计，低端机收得很紧
    this._maxMusic = this.low ? 10 : this.mid ? 16 : 26;
    this._maxSfx = this.low ? 8 : this.mid ? 14 : 22;
    this._voices = { music: [], sfx: [] };

    // 动态混音状态
    this._mix = { menu: 0, calm: 0, rise: 0, clash: 0, boss: 0, danger: 0, result: 0 };
    this._intensity = 0.08;
    this._density = 0;
    this._bossMix = 0;
    this._bossHp = 1;
    this._dangerMix = 0;
    this._win = false;
    this._sceneDuck = 1;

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
      this.ok = true;
    } catch (e) {
      this.ok = false;
    }
  }

  // 抖音小游戏优先用自己的 WebAudio 上下文；浏览器/调试探针回退标准 AudioContext
  _createContext() {
    try {
      if (typeof tt !== 'undefined') {
        if (typeof tt.createWebAudioContext === 'function') return tt.createWebAudioContext();
        if (typeof tt.getAudioContext === 'function') return tt.getAudioContext();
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

  // 总线：master → 限幅 → 输出；音乐/音效/环境各自独立，可单独静音
  _buildGraph() {
    const ctx = this.ctx;
    let out = ctx.destination;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const c = ctx.createDynamicsCompressor();
      c.threshold.value = -16;
      c.knee.value = 10;
      c.ratio.value = 8;
      c.attack.value = 0.003;
      c.release.value = 0.25;
      c.connect(ctx.destination);
      this.comp = c;
      out = c;
    }
    this.master = this._gain(this.low ? 0.46 : 0.54, out);
    this.musicGain = this._gain(1, this.master);
    this.sfxGain = this._gain(1, this.master);
    this._canPan = !this.low && typeof ctx.createStereoPanner === 'function';

    // BGM 分层总线：每层固定音色，运行时只调层增益做交叉淡化
    this._layer = {};
    for (const name of ['menu', 'calm', 'rise', 'clash', 'boss', 'danger', 'result']) {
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

  // 环境层：低频海鸣 + 一层海水底噪；风暴时底噪更响、更闷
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
    osc(55, 'sine', 0.55);                 // A1
    if (!this.low) osc(82.4, 'triangle', 0.35); // E2，五度叠出"空"感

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
  }

  // 首次触摸恢复被浏览器挂起的音频（后台期间不抢回）
  unlock() {
    if (!this.ok || this._bgPaused) return;
    try {
      if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
    } catch (e) { /* 静默 */ }
  }

  // 切后台：挂起上下文，停止所有持续音与调度，回前台再恢复
  suspend() {
    if (!this.ok) return;
    this._bgPaused = true;
    try {
      const st = this.ctx.state;
      if ((!st || st === 'running') && this.ctx.suspend) this.ctx.suspend();
    } catch (e) { /* 静默 */ }
  }

  resume() {
    if (!this.ok) return;
    this._bgPaused = false;
    try {
      if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
    } catch (e) { /* 静默 */ }
    this._musicT = 0.06;
    this._hbT = 0;
    // 挂起期间 currentTime 停走，回收一次已过期的声部名额
    this._pruneVoices('music');
    this._pruneVoices('sfx');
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
  }

  // 切 BGM 主题：淡出旧序列、淡入新序列，不硬切
  setTheme(name) {
    if (!this.ok || this.theme === name) return;
    if (name !== 'menu' && name !== 'game' && name !== 'boss' && name !== 'result') return;
    this.theme = name;
    this.musicStep = 0;
    this._musicT = 0.04;
  }

  setMusicOn(on) {
    this.musicOn = !!on;
    this._ramp(this.musicGain, on ? this.musicVol : 0, 0.08);
  }

  setSfxOn(on) {
    this.sfxOn = !!on;
    this._ramp(this.sfxGain, on ? this.sfxVol : 0, 0.06);
  }

  // P20-09 音量档：0..1，由设置页四档映射；UI 五类短音效同走 sfxGain
  setMusicVolume(v) {
    const k = Math.max(0, Math.min(1, Number(v) || 0));
    this.musicVol = k;
    this._ramp(this.musicGain, this.musicOn ? k : 0, 0.08);
  }

  setSfxVolume(v) {
    const k = Math.max(0, Math.min(1, Number(v) || 0));
    this.sfxVol = k;
    this._ramp(this.sfxGain, this.sfxOn ? k : 0, 0.06);
  }

  _ramp(node, target, time) {
    if (!node) return;
    try {
      const g = node.gain;
      if (g.setTargetAtTime) g.setTargetAtTime(target, this.ctx.currentTime, time);
      else g.value = target;
    } catch (e) { /* 静默 */ }
  }

  // ── 动态混音 + 调度 ─────────────────────────────────────────────────────
  // state: { scene, storm, boss, density(0..1), hp(0..1), t(秒), bossHp, win }
  update(dt, state = {}) {
    if (!this.ok) return;
    this.t += dt;

    const scene = state.scene || 'game';
    const running = !this.ctx.state || this.ctx.state === 'running';

    // 场景整体压低：菜单更轻、升级暂停更闷、结算稍收
    const duckTarget = scene === 'menu' ? 0.72 : scene === 'levelup' ? 0.4
      : scene === 'result' ? 0.85 : 1;
    this._sceneDuck += (duckTarget - this._sceneDuck) * Math.min(1, dt * 3.2);

    // 风暴/压迫环境层
    const want = Math.max(0, Math.min(1, state.storm || 0)) + (state.boss ? 0.3 : 0);
    this.storm += (Math.min(1.2, want) - this.storm) * Math.min(1, dt * 0.7);
    this.stormGain.gain.value = (0.01 + this.storm * 0.052) * this._sceneDuck;
    this.ambGain.gain.value = (0.024 + this.storm * 0.012) * (0.75 + this._sceneDuck * 0.25);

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
    for (const k in this._mix) {
      this._mix[k] += (tgt[k] - this._mix[k]) * Math.min(1, dt * 2.0);
      this._layer[k].gain.value = this._mix[k] * this._sceneDuck;
    }

    if (!running || this._bgPaused) return;
    if (!this.musicOn) { this._musicT = 0.12; return; }

    // 钟声：平时稀疏，风暴里更密；接在环境总线上，受音乐开关控制
    this.bellT -= dt;
    if (this.bellT <= 0) {
      this.bellT = 8.5 - this.storm * 4.5 + Math.random() * 4;
      this._bell();
    }

    // 心跳：BOSS 层或低血量层驱动；残血越狠跳得越快
    const heart = Math.max(this._mix.boss, this._mix.danger);
    if (heart > 0.12) {
      this._hbT -= dt;
      if (this._hbT <= 0) {
        this._heartbeat(clamp(heart, 0.15, 1));
        // BOSS 残血时心跳再快一档，给"快斩掉了"的推进感
        const urgency = this._bossMix * (1 - this._bossHp) * 0.28;
        this._hbT = Math.max(0.42, 1.25 - heart * 0.55 - urgency);
      }
    } else {
      this._hbT = 0.45;
    }

    // BGM 网格：越紧张 BPM 越高；BOSS 再抬一档
    let bpm = 62;
    if (this.theme === 'menu') bpm = 56;
    else if (this.theme === 'result') bpm = this._win ? 56 : 50;
    else bpm = 64 + this._intensity * 42 + this._bossMix * 10;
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

  // 建设期/压力/决战三层在同一网格上叠，按权重取舍
  _runStep(step, bar) {
    const L = this._layer;
    const density = this._density;
    const calm = this._mix.calm;
    const rise = this._mix.rise;
    const clash = this._mix.clash;
    const boss = this._mix.boss;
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
        // 小二度长音：只在决战层出现，制造"绷紧"的压迫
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
    // 胜利用大三和弦（皮卡第三度收束），失败回到小调下行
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
    const max = kind === 'music' ? this._maxMusic : this._maxSfx;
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
    const bus = o.bus || this.sfxGain;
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

  // P19-07 五海域 BOSS 三段（入场/二阶段/击杀）专属音色：
  // 同一套合成器，按海域换音区/材质，按段落换长度与走向；低端机自动少一层。
  _bossShowSound(name) {
    const m = /^boss(Rise|Phase|Kill)_(reef|ice|village|graveyard|trench)$/.exec(name);
    if (!m) return;
    if (!this._can(name, 0.32)) return;
    const seg = m[1];
    const type = m[2];
    const sfx = { track: 'sfx' };
    const low = this.low;
    // 五海域音色基底：不同根音 + 波形 + 噪声频段，听得出是哪片海
    const base = {
      reef: { root: 74, wave: 'triangle', hi: 392, noise: 420, ntype: 'bandpass', nsweep: 720, slide: seg === 'Rise' ? 1.18 : seg === 'Phase' ? 1.42 : 0.86 },
      ice: { root: 196, wave: 'sine', hi: 1174, noise: 3400, ntype: 'highpass', nsweep: 5200, slide: seg === 'Rise' ? 1.25 : seg === 'Phase' ? 1.55 : 0.7 },
      village: { root: 110, wave: 'sawtooth', hi: 330, noise: 900, ntype: 'bandpass', nsweep: 220, slide: seg === 'Rise' ? 1.3 : seg === 'Phase' ? 1.5 : 0.75 },
      graveyard: { root: 55, wave: 'square', hi: 185, noise: 1600, ntype: 'bandpass', nsweep: 380, slide: seg === 'Rise' ? 1.15 : seg === 'Phase' ? 1.36 : 0.8 },
      trench: { root: 42, wave: 'sawtooth', hi: 126, noise: 160, ntype: 'lowpass', nsweep: 760, slide: seg === 'Rise' ? 1.32 : seg === 'Phase' ? 1.65 : 0.6 },
    }[type];
    if (!base) return;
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

  // P20-09 统一 UI 音色：同一波形/同一峰值增益/同一短包络
  _uiTone(freq, dur, sfx) {
    this._tone(freq, UI_SFX_SPEC.wave, dur, UI_SFX_SPEC.gain, { ...sfx, attack: 0.004 });
  }

  // 探针/报告读取：五类 UI 音效与当前音量档
  uiSfxInfo() {
    return {
      classes: { ...UI_SFX },
      spec: { ...UI_SFX_SPEC },
      sfxOn: this.sfxOn,
      sfxVol: this.sfxVol,
      musicVol: this.musicVol,
    };
  }

  // ── 音效 ──────────────────────────────────────────────────────────────
  // opts: { src, damage, evo } 只影响音色/力度，不改变玩法
  play(name, opts = {}) {
    if (!this.ok || this._bgPaused || !this.sfxOn || this.sfxVol <= 0.001) return;
    if (/^boss(Rise|Phase|Kill)_/.test(name)) { this._bossShowSound(name); return; }
    const sfx = { track: 'sfx' };
    switch (name) {
      case 'cannon': {
        if (!this._can('cannon', 0.055)) return;
        const f = 92 * rnd(0.95, 1.05);
        this._tone(f, 'sine', 0.16, 0.085 * rnd(0.92, 1.06), { ...sfx, slide: 0.42 });
        this._noise(0.13, 0.085 * rnd(0.9, 1.08), 900, 'lowpass', { ...sfx, sweep: 240, q: 0.7 });
        if (!this.low) {
          this._noise(0.035, 0.04, 3200, 'highpass', sfx);
          this._tone(f * 2.1, 'triangle', 0.06, 0.022, sfx);
        }
        break;
      }
      case 'hit': {
        if (!this._can('hit', 0.045)) return;
        const src = opts.src || 'cannon';
        const v = HIT_VOICES[src];
        if (v) {
          this._noise(v.dur, 0.038 * rnd(0.85, 1.1), v.noise * rnd(0.85, 1.2), v.filter,
            { ...sfx, q: v.q || 0.8 });
          if (!this.low) this._tone(v.f * rnd(0.9, 1.1), v.wave, v.dur, 0.016, { ...sfx, slide: 0.7 });
        } else {
          // 未知 src：确定性回退（新内容合入前也不静音）
          const low = src === 'sonic' || src === 'depth' || src === 'oilspray';
          this._noise(0.05, 0.038 * rnd(0.85, 1.1), 1600 * rnd(0.85, 1.2),
            low ? 'lowpass' : 'highpass', { ...sfx, q: 0.8 });
          if (!this.low) this._tone(rnd(480, 920), 'triangle', 0.05, 0.016, { ...sfx, slide: 0.7 });
        }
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
      case 'cleaver': {
        // 斩浪斧：短促破浪 + 斧刃风声
        if (!this._can('cleaver', 0.12)) return;
        this._noise(0.16, 0.034, 900, 'bandpass', { ...sfx, sweep: 300, q: 1.6 });
        this._tone(210, 'square', 0.1, 0.022, { ...sfx, slide: 0.62 });
        break;
      }
      case 'tether': {
        // 缚潮索：链索甩出 + 绞盘回弹
        if (!this._can('tether', 0.14)) return;
        this._tone(360, 'triangle', 0.16, 0.018, { ...sfx, slide: 1.45 });
        this._noise(0.14, 0.022, 1300, 'bandpass', { ...sfx, sweep: 220, q: 1.3 });
        break;
      }
      case 'ricochet': {
        // 回潮刃：旋刃出鞘
        if (!this._can('ricochet', 0.12)) return;
        this._tone(720, 'triangle', 0.14, 0.018, { ...sfx, slide: 1.35 });
        this._noise(0.1, 0.02, 2400, 'highpass', { ...sfx, sweep: 4200 });
        break;
      }
      case 'markBurst': {
        // 潮爆：水爆闷响 + 短环声
        if (!this._can('markBurst', 0.12)) return;
        this._tone(96, 'sine', 0.22, 0.05, { ...sfx, slide: 0.6 });
        this._noise(0.2, 0.035, 620, 'lowpass', { ...sfx, sweep: 180 });
        if (!this.low) this._tone(520, 'triangle', 0.07, 0.012, { ...sfx, slide: 0.7 });
        break;
      }
      case 'kill': {
        if (!this._can('kill', 0.06)) return;
        const f = semiToHz(440, pick(PENTA)) * rnd(0.97, 1.03);
        this._tone(f, 'triangle', 0.09, 0.028 * rnd(0.85, 1.1), { ...sfx, slide: 0.66 });
        if (!this.low) this._noise(0.045, 0.022, 2000, 'highpass', sfx);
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
        if (!this.low) this._tone(f * 2, 'sine', 0.05, 0.008, sfx);
        break;
      }
      case 'item': {
        if (!this._can('item', 0.1)) return;
        const f = 520 * rnd(0.95, 1.07);
        this._tone(f, 'sine', 0.18, 0.045, { ...sfx, slide: 1.6 });
        this._tone(f * 1.5, 'sine', 0.24, 0.03, { ...sfx, delay: 0.05, slide: 1.35 });
        if (!this.low) this._noise(0.2, 0.018, 2600, 'highpass', { ...sfx, sweep: 4200 });
        break;
      }
      case 'hurt': {
        if (!this._can('hurt', 0.16)) return;
        const f = 160 * rnd(0.9, 1.1);
        const dmgK = clamp((opts.damage || 6) / 12, 0.6, 1.4);
        this._tone(f, 'sawtooth', 0.3, 0.09 * dmgK, { ...sfx, slide: 0.42 });
        this._noise(0.22, 0.06 * dmgK, 380, 'lowpass', { ...sfx, sweep: 150 });
        if (!this.low) this._tone(f * 1.5, 'triangle', 0.12, 0.025, sfx);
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
        const br = !!opts.branch;
        this._tone(br ? 146 : 110, 'sawtooth', 0.85, 0.055, { ...sfx, slide: br ? 2.0 : 2.4 });
        this._tone(br ? 293 : 220, 'triangle', 0.9, 0.045, { ...sfx, slide: br ? 1.8 : 2.0, delay: 0.03 });
        this._noise(0.85, 0.06, br ? 980 : 700, 'bandpass', { ...sfx, sweep: br ? 3400 : 2800, q: 2 });
        this._tone(br ? 1174 : 880, 'sine', 0.75, 0.022, { ...sfx, delay: 0.18, slide: 1.5 });
        if (br) this._tone(587, 'triangle', 0.6, 0.03, { ...sfx, delay: 0.12, slide: 1.4 });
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
      case 'dolphinLaunch': {
        if (!this._can('dolphinLaunch', 0.12)) return;
        this._tone(760, 'sine', 0.12, 0.022, { ...sfx, slide: 1.5 });
        this._noise(0.1, 0.025, 2400, 'highpass', { ...sfx, sweep: 1200 });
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
        this._tone(72, 'sawtooth', 0.9, 0.1, { ...sfx, slide: 1.5 });
        this._noise(0.9, 0.08, 900, 'bandpass', { ...sfx, sweep: 2600, q: 2 });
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
        this._tone(55, 'sine', 2.2, 0.05, {...sfx, slide: 0.7 });
        break;
      }
      case 'spectacle': {
        // P19-05 五海奇观：每种海图一条独立音色，起势/高峰/命中分层
        if (!this._can('spectacle', 0.26)) return;
        const b = opts.biome || 'reef';
        const phase = opts.phase || 'start';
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
          // village：暖灯铃声
          if (phase === 'peak') {
            const notes = [0, 4, 7, 12];
            notes.forEach((semi, i) => {
              this._tone(semiToHz(392, semi), 'sine', 0.55, 0.032, { ...sfx, delay: i * 0.09, slide: 1.08 });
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
        // P21-08 潮涌触发：上行潮音 + 浪头噪声；低端只留两音，仍是可辨的状态音
        if (!this._can('surgeStart', 0.12)) return;
        this._tone(196, 'triangle', 0.34, 0.062, { ...sfx, slide: 1.5 });
        this._noise(0.42, 0.05, 820, 'bandpass', { ...sfx, sweep: 2400, q: 1.1 });
        if (!this.low) {
          this._tone(294, 'sine', 0.42, 0.04, { ...sfx, delay: 0.05, slide: 1.38 });
          this._tone(392, 'triangle', 0.32, 0.028, { ...sfx, delay: 0.1, slide: 1.25 });
        }
        break;
      }
      case 'surgeEnd': {
        // 退潮：短促下行，提示强化结束（不抢击杀/进化音）
        if (!this._can('surgeEnd', 0.12)) return;
        this._tone(262, 'sine', 0.26, 0.034, { ...sfx, slide: 0.62 });
        this._noise(0.22, 0.02, 1400, 'lowpass', { ...sfx, sweep: 520 });
        break;
      }
      case 'cardFlip': {
        // 卡牌翻开：短促纸页摩擦 + 上行轻音，不抢升级主音
        if (!this._can('cardFlip', 0.06)) return;
        this._noise(0.09, 0.030, 1600, 'bandpass', { ...sfx, sweep: 2800, q: 1.2 });
        this._tone(560, 'triangle', 0.07, 0.020, { ...sfx, slide: 1.35 });
        break;
      }
      case 'cardStamp': {
        // 盖章落定：低频轻闷落 + 高频纸面回弹
        if (!this._can('cardStamp', 0.05)) return;
        this._tone(126, 'sine', 0.11, 0.055, { ...sfx, slide: 0.62 });
        this._noise(0.06, 0.038, 760, 'lowpass', { ...sfx, sweep: 320 });
        this._tone(880, 'triangle', 0.08, 0.016, { ...sfx, delay: 0.02 });
        break;
      }
      case 'cardDeny': {
        // 已选/不可用：与「错误」类 UI 音效同一音色/同一音量（P20-09）
        if (!this._can('cardDeny', 0.08)) return;
        this._uiTone(240, 0.075, sfx);
        this._uiTone(190, 0.085, { ...sfx, delay: 0.06 });
        break;
      }
      // P20-09 五类 UI 短音效：统一三角波 + 同一峰值增益（0.036），只以音高/两音走向区分；
      // 全部走 sfxGain，跟随设置里的音效音量档；无 WebAudio 上下文时 play 入口已静默降级。
      case 'ui':
      case 'ui_btn': {
        if (!this._can('ui_btn', 0.03)) return;
        this._uiTone(520, 0.055, sfx);
        break;
      }
      case 'ui_toggle': {
        if (!this._can('ui_toggle', 0.03)) return;
        this._uiTone(660, 0.05, sfx);
        break;
      }
      case 'ui_confirm': {
        if (!this._can('ui_confirm', 0.05)) return;
        this._uiTone(620, 0.06, sfx);
        this._uiTone(830, 0.07, { ...sfx, delay: 0.055 });
        break;
      }
      case 'ui_cancel': {
        if (!this._can('ui_cancel', 0.05)) return;
        this._uiTone(480, 0.06, sfx);
        this._uiTone(360, 0.07, { ...sfx, delay: 0.05 });
        break;
      }
      case 'ui_error': {
        if (!this._can('ui_error', 0.08)) return;
        this._uiTone(240, 0.075, sfx);
        this._uiTone(190, 0.085, { ...sfx, delay: 0.06 });
        break;
      }
      default:
        break;
    }
  }
}
