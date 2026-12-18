// 玩家设置：震动 / 色盲友好配色 / 文字大小 / 画面质量 / 降低震动 / 降低特效 / 战斗反馈调节
// 存储不可用时使用默认值；设置对象由 Game 持有，HUD 直接读取，改完立即生效。
import { readStored } from './storage.js';
import { CONFIG } from './config.js';
import { COLOR as C, alpha } from './design/tokens.js';
const SKEY = 'nuchaogufan_settings_v1';
const LEGACY_SKEY = 'ocean_settings_v1'; // 改名前的旧键：只读迁移，保留一个版本

export const TEXT_SIZES = [
  { v: 1, label: '标准' },
  { v: 1.15, label: '大' },
  { v: 1.3, label: '特大' },
];

// P20-09 音量档：音乐/音效各自四档（静音/低/中/高）；UI 五类短音效跟随音效音量档
export const VOLUMES = [
  { v: 0, label: '静音', gain: 0 },
  { v: 1, label: '低', gain: 0.35 },
  { v: 2, label: '中', gain: 0.68 },
  { v: 3, label: '高', gain: 1 },
];
function volumeOf(level) {
  const list = VOLUMES;
  const v = list.find((x) => x.v === (level | 0));
  return v || list[list.length - 1];
}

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

// 色盲友好：避开红/绿对立，改用蓝/橙/黄；普通模式保留原暖色
// 墨海手记：伤害/击杀/危险/安全全部走令牌，不再使用旧铜绿/散色
const PALETTE_NORMAL = {
  hit0: alpha(C.brass, 0.9), hit1: C.brassHi, hit2: C.bone,
  kill: C.bone, elite: C.brass, danger: C.cinnabar, safe: C.brassHi,
};
// 色弱友好：避开红/绿对立，改用骨白/黄铜/朱砂高亮三档 + 形状冗余
const PALETTE_CB = {
  hit0: C.bone, hit1: C.brassHi, hit2: C.bone,
  kill: C.bone, elite: C.brassHi, danger: C.cinnabarHi, safe: C.waveHi,
};

export class Settings {
  constructor() {
    this.data = {
      vibrate: true, colorblind: false, textScale: 1, music: true, sfx: true,
      musicVol: 3, sfxVol: 3,
      quality: 'auto', reduceShake: false, reduceFx: false, controlScheme: 'streamlined',
      ...FB_DEFAULT,
    };
    this._subs = [];
    try {
      const s = readStored(SKEY, LEGACY_SKEY);
      const obj = typeof s === 'string' ? JSON.parse(s) : s;
      if (obj && typeof obj === 'object') {
        const hasMV = obj.musicVol != null, hasSV = obj.sfxVol != null;
        Object.assign(this.data, obj);
        // 旧档只有 music/sfx 布尔：迁移为音量档（true→高，false→静音）
        if (!hasMV) this.data.musicVol = obj.music === false ? 0 : 3;
        if (!hasSV) this.data.sfxVol = obj.sfx === false ? 0 : 3;
      }
    } catch (e) { /* 存储不可用则用默认值 */ }
    if (!TEXT_SIZES.some((t) => t.v === this.data.textScale)) this.data.textScale = 1;
    if (!QUALITIES.some((q) => q.v === this.data.quality)) this.data.quality = 'auto';
    // 旧档只有 music/sfx 布尔：迁移为音量档（true→高，false→静音）
    if (!VOLUMES.some((v) => v.v === this.data.musicVol)) {
      this.data.musicVol = this.data.music === false ? 0 : 3;
    }
    if (!VOLUMES.some((v) => v.v === this.data.sfxVol)) {
      this.data.sfxVol = this.data.sfx === false ? 0 : 3;
    }
    this.data.music = this.data.musicVol > 0;
    this.data.sfx = this.data.sfxVol > 0;
    this.data.reduceShake = !!this.data.reduceShake;
    this.data.reduceFx = !!this.data.reduceFx;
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
  }

  get vibrate() { return !!this.data.vibrate; }
  get colorblind() { return !!this.data.colorblind; }
  get textScale() { return this.data.textScale || 1; }
  get music() { return this.data.musicVol > 0; }
  get sfx() { return this.data.sfxVol > 0; }
  get musicVolume() { return volumeOf(this.data.musicVol).gain; }
  get sfxVolume() { return volumeOf(this.data.sfxVol).gain; }
  volumeLabel(kind) { return volumeOf(this.data[kind + 'Vol']).label; }
  cycleVolume(kind) {
    if (kind !== 'music' && kind !== 'sfx') return null;
    const key = kind + 'Vol';
    const cur = this.data[key] | 0;
    const i = VOLUMES.findIndex((v) => v.v === cur);
    const next = VOLUMES[(i + 1) % VOLUMES.length];
    this.data[key] = next.v;
    this.data[kind] = next.v > 0;
    this.save();
    return next;
  }
  get quality() { return this.data.quality || 'auto'; }
  get reduceShake() { return !!this.data.reduceShake; }
  get reduceFx() { return !!this.data.reduceFx; }
  // P19-04：「减少动效」沿用视觉显示里的「降低特效」（也兼容显式 reduceMotion 字段）
  get reduceMotion() { return !!(this.data.reduceFx || this.data.reduceMotion || this.data.reduceShake); }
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

  // 设置变更订阅：Game 用来即时应用音乐/音效/反馈开关
  subscribe(fn) {
    if (typeof fn === 'function') this._subs.push(fn);
    return () => {
      const i = this._subs.indexOf(fn);
      if (i >= 0) this._subs.splice(i, 1);
    };
  }

  set(key, value) {
    if (key === 'music' || key === 'sfx') {
      const vol = value ? (this.data[key + 'Vol'] > 0 ? this.data[key + 'Vol'] : 3) : 0;
      this.data[key + 'Vol'] = vol;
      this.data[key] = vol > 0;
      this.save();
      return !!this.data[key];
    }
    if (key === 'musicVol' || key === 'sfxVol') {
      const v = VOLUMES.some((x) => x.v === (value | 0)) ? (value | 0) : 3;
      this.data[key] = v;
      this.data[key === 'musicVol' ? 'music' : 'sfx'] = v > 0;
      this.save();
      return v;
    }
    this.data[key] = value;
    this.save();
    return value;
  }

  toggle(key) {
    return this.set(key, !this.data[key]);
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
