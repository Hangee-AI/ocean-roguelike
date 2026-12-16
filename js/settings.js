// 玩家设置：震动 / 色盲友好配色 / 文字大小 / 高对比文字 / 画面质量 / 降低震动 / 降低特效 / 战斗反馈调节 / 音频音量
// 存储不可用时使用默认值；设置对象由 Game 持有，HUD 直接读取，改完立即生效。
import { readStored } from './storage.js';
import { CONFIG } from './config.js';
const SKEY = 'nuchaogufan_settings_v1';
const LEGACY_SKEY = 'ocean_settings_v1'; // 改名前的旧键：只读迁移，保留一个版本

export const TEXT_SIZES = [
  { v: 1, label: '标准' },
  { v: 1.15, label: '大' },
  { v: 1.3, label: '特大' },
];

// 画面质量档：auto 跟随入口设备分级；其余三档显式覆盖（特效/粒子/震动/分辨率一并生效）。
export const QUALITIES = [
  { v: 'auto', label: '自动' },
  { v: 'high', label: '高' },
  { v: 'mid', label: '中' },
  { v: 'low', label: '低' },
];
// P18-C1 战斗反馈选项：每项都有标准/降低/关闭（伤害数字为 标准/精简/关闭）
export const FEEDBACK_OPTIONS = {
  shake: [{ v: 'std', label: '标准' }, { v: 'low', label: '减弱' }, { v: 'off', label: '关闭' }],
  hitstop: [{ v: 'std', label: '标准' }, { v: 'low', label: '减弱' }, { v: 'off', label: '关闭' }],
  flash: [{ v: 'std', label: '标准' }, { v: 'low', label: '减弱' }, { v: 'off', label: '关闭' }],
  dmgNum: [{ v: 'full', label: '标准' }, { v: 'lite', label: '精简' }, { v: 'off', label: '关闭' }],
  knock: [{ v: 'std', label: '标准' }, { v: 'low', label: '减弱' }, { v: 'off', label: '关闭' }],
  fx: [{ v: 'auto', label: '自动' }, { v: 'high', label: '高' }, { v: 'mid', label: '中' }, { v: 'low', label: '低' }],
};
const FB_KEYS = ['shake', 'hitstop', 'flash', 'dmgNum', 'knock', 'fx'];
const FB_DEFAULT = { shake: 'std', hitstop: 'std', flash: 'std', dmgNum: 'full', knock: 'std', fx: 'auto' };
const FB_SCALE = { std: 1, low: 0.35, off: 0 };
function reducedScale(key, fallback) {
  const r = (CONFIG.feedback && CONFIG.feedback.reduced) || {};
  const v = Number(r[key]);
  return Number.isFinite(v) ? v : fallback;
}

// 音量档位（0 即静音）；默认值不在档位上时标签按区间就近显示
export const VOLUME_STEPS = [0, 0.25, 0.5, 0.75, 1];
const VOLUME_DEFAULTS = { masterVolume: 0.8, musicVolume: 0.8, sfxVolume: 0.85 };

// 色盲友好：避开红/绿对立，改用蓝/橙/黄；普通模式保留原暖色
const PALETTE_NORMAL = {
  hit0: 'rgba(216,199,164,0.9)', hit1: '#d8c7a4', hit2: '#e2ece7',
  kill: '#d6e2dc', elite: '#d8c7a4', danger: '#b4655a', safe: '#6faf98',
};
// 色弱友好：避开红/绿对立，改用亮白/旧纸铜/铜绿三档，仍落在 E1 色板内
const PALETTE_CB = {
  hit0: '#e2ece7', hit1: '#d8c7a4', hit2: '#e2ece7',
  kill: '#e2ece7', elite: '#d8c7a4', danger: '#b4655a', safe: '#8fc4b0',
};

const clamp01 = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
};

export class Settings {
  constructor() {
    this.data = {
      vibrate: true, colorblind: false, highContrast: false, textScale: 1, music: true, sfx: true,
      quality: 'auto', reduceShake: false, reduceFx: false, controlScheme: 'streamlined',
      ...FB_DEFAULT,
      ...VOLUME_DEFAULTS,
    };
    this._subs = [];
    try {
      const s = readStored(SKEY, LEGACY_SKEY);
      const obj = typeof s === 'string' ? JSON.parse(s) : s;
      if (obj && typeof obj === 'object') Object.assign(this.data, obj);
    } catch (e) { /* 存储不可用则用默认值 */ }
    if (!TEXT_SIZES.some((t) => t.v === this.data.textScale)) this.data.textScale = 1;
    if (!QUALITIES.some((q) => q.v === this.data.quality)) this.data.quality = 'auto';
    this.data.reduceShake = !!this.data.reduceShake;
    this.data.reduceFx = !!this.data.reduceFx;
    this.data.highContrast = !!this.data.highContrast;
    if (this.data.controlScheme !== 'legacy' && this.data.controlScheme !== 'streamlined') {
      this.data.controlScheme = 'streamlined';
    }
    // 旧档缺新字段 / 非法值：回落到默认
    for (const k of FB_KEYS) {
      const list = FEEDBACK_OPTIONS[k];
      if (!list.some((o) => o.v === this.data[k])) this.data[k] = FB_DEFAULT[k];
    }
    // 预览/验收 A/B 对照：?controls=legacy 强制旧操作（A），?controls=streamlined 强制新操作（B）。
    // 仅本次会话生效，不写回存档，避免验收脚本污染玩家设置。
    try {
      if (typeof location !== 'undefined' && location.search) {
        const q = new URLSearchParams(location.search).get('controls');
        if (q === 'legacy' || q === 'a' || q === 'A') this.data.controlScheme = 'legacy';
        else if (q === 'streamlined' || q === 'new' || q === 'b' || q === 'B') this.data.controlScheme = 'streamlined';
      }
    } catch (e) { /* 无 location 环境：沿用默认 */ }

    for (const k of ['masterVolume', 'musicVolume', 'sfxVolume']) {
      this.data[k] = Number.isFinite(Number(this.data[k]))
        ? clamp01(this.data[k]) : VOLUME_DEFAULTS[k];
    }
  }

  get vibrate() { return !!this.data.vibrate; }
  get colorblind() { return !!this.data.colorblind; }
  get textScale() { return this.data.textScale || 1; }
  get music() { return !!this.data.music; }
  get sfx() { return !!this.data.sfx; }
  get quality() { return this.data.quality || 'auto'; }
  get reduceShake() { return !!this.data.reduceShake; }
  get reduceFx() { return !!this.data.reduceFx; }
  get highContrast() { return !!this.data.highContrast; }
  get controlScheme() { return this.data.controlScheme === 'legacy' ? 'legacy' : 'streamlined'; }
  get legacyControls() { return this.controlScheme === 'legacy'; }

  // 战斗反馈档位（读写都走这几个入口，避免散落魔法值）
  get shakeMode() { return this._fb('shake'); }
  get hitstopMode() { return this._fb('hitstop'); }
  get flashMode() { return this._fb('flash'); }
  get dmgNumMode() { return this._fb('dmgNum'); }
  get knockMode() { return this._fb('knock'); }
  get fxPref() { return this._fb('fx'); }
  _fb(k) {
    const v = this.data[k];
    return FEEDBACK_OPTIONS[k].some((o) => o.v === v) ? v : FB_DEFAULT[k];
  }
  _scale(mode, reducedKey) {
    if (mode === 'low') return reducedScale(reducedKey, 0.35);
    return FB_SCALE[mode] ?? 1;
  }
  get shakeScale() { return this._scale(this.shakeMode, 'shakeScale'); }
  get hitstopScale() { return this._scale(this.hitstopMode, 'hitstopScale'); }
  get flashScale() { return this._scale(this.flashMode, 'flashScale'); }
  get knockScale() { return this._scale(this.knockMode, 'knockScale'); }

  optionLabel(key) {
    const v = this._fb(key);
    const opt = (FEEDBACK_OPTIONS[key] || []).find((o) => o.v === v);
    return opt ? opt.label : '标准';
  }

  cycleOption(key) {
    const list = FEEDBACK_OPTIONS[key];
    if (!list) return null;
    const cur = this._fb(key);
    const i = list.findIndex((o) => o.v === cur);
    const next = list[(i + 1) % list.length];
    this.data[key] = next.v;
    this.save();
    return next;
  }

  feedbackSummary() {
    const modes = [this.shakeMode, this.hitstopMode, this.flashMode, this.dmgNumMode, this.knockMode];
    if (modes.every((m) => m === 'std' || m === 'full') && this.fxPref === 'auto') return '标准';
    if (this.shakeMode === 'off' && this.hitstopMode === 'off' && this.flashMode === 'off'
      && this.dmgNumMode === 'off' && this.knockMode === 'off') return '精简';
    return '自定义';
  }

  get masterVolume() { return clamp01(this.data.masterVolume); }
  get musicVolume() { return clamp01(this.data.musicVolume); }
  get sfxVolume() { return clamp01(this.data.sfxVolume); }

  // 设置变更订阅：Game 用来即时应用音乐/音效/反馈开关
  subscribe(fn) {
    if (typeof fn === 'function') this._subs.push(fn);
    return () => {
      const i = this._subs.indexOf(fn);
      if (i >= 0) this._subs.splice(i, 1);
    };
  }

  set(key, value) {
    if (key === 'masterVolume' || key === 'musicVolume' || key === 'sfxVolume') value = clamp01(value);
    this.data[key] = value;
    this.save();
    return value;
  }

  toggle(key) {
    return this.set(key, !this.data[key]);
  }

  // 音量档位循环：0 → 25% → 50% → 75% → 100% → 0
  cycleVolume(key) {
    if (key !== 'masterVolume' && key !== 'musicVolume' && key !== 'sfxVolume') return 1;
    const cur = clamp01(this.data[key]);
    const next = VOLUME_STEPS.find((v) => v > cur + 0.005);
    this.data[key] = next === undefined ? 0 : next;
    this.save();
    return this.data[key];
  }

  volumeLabel(key) {
    const v = clamp01(this.data[key]);
    if (v <= 0.001) return '静音';
    if (v <= 0.3) return '低';
    if (v <= 0.6) return '中';
    if (v <= 0.85) return '高';
    return '满';
  }

  cycleText() {
    const i = TEXT_SIZES.findIndex((t) => t.v === this.data.textScale);
    const next = TEXT_SIZES[(i + 1) % TEXT_SIZES.length];
    return this.set('textScale', next.v);
  }

  textLabel() {
    const t = TEXT_SIZES.find((x) => x.v === this.data.textScale);
    return t ? t.label : '标准';
  }

  cycleQuality() {
    const i = QUALITIES.findIndex((q) => q.v === this.data.quality);
    const next = QUALITIES[(i + 1) % QUALITIES.length];
    return this.set('quality', next.v);
  }

  qualityLabel() {
    const q = QUALITIES.find((x) => x.v === this.data.quality);
    return q ? q.label : '自动';
  }

  palette() {
    return this.data.colorblind ? PALETTE_CB : PALETTE_NORMAL;
  }

  save() {
    try { tt.setStorageSync(SKEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
    for (const fn of this._subs) {
      try { fn(this); } catch (e) { /* 单个订阅异常不影响其他 */ }
    }
  }
}
