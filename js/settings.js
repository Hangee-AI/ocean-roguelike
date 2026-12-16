// 玩家设置：震动 / 色盲友好配色 / 文字大小 / 战斗反馈调节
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
const PALETTE_NORMAL = {
  hit0: 'rgba(255,200,140,0.9)', hit1: '#ffc07a', hit2: '#ffe1a0',
  kill: '#cfeef2', elite: '#ffd98e', danger: '#ff7a6a', safe: '#9fe8cf',
};
const PALETTE_CB = {
  hit0: '#bcd7ff', hit1: '#ffb000', hit2: '#4fc3ff',
  kill: '#d7f0ff', elite: '#ffe066', danger: '#ff8c42', safe: '#4fa3ff',
};

export class Settings {
  constructor() {
    this.data = {
      vibrate: true, colorblind: false, textScale: 1, music: true, sfx: true,
      ...FB_DEFAULT,
    };
    this._subs = [];
    try {
      const s = readStored(SKEY, LEGACY_SKEY);
      const obj = typeof s === 'string' ? JSON.parse(s) : s;
      if (obj && typeof obj === 'object') Object.assign(this.data, obj);
    } catch (e) { /* 存储不可用则用默认值 */ }
    if (!TEXT_SIZES.some((t) => t.v === this.data.textScale)) this.data.textScale = 1;
    // 旧档缺新字段 / 非法值：回落到默认
    for (const k of FB_KEYS) {
      const list = FEEDBACK_OPTIONS[k];
      if (!list.some((o) => o.v === this.data[k])) this.data[k] = FB_DEFAULT[k];
    }
  }

  get vibrate() { return !!this.data.vibrate; }
  get colorblind() { return !!this.data.colorblind; }
  get textScale() { return this.data.textScale || 1; }
  get music() { return !!this.data.music; }
  get sfx() { return !!this.data.sfx; }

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
    this.data.textScale = next.v;
    this.save();
    return next;
  }

  textLabel() {
    const t = TEXT_SIZES.find((x) => x.v === this.data.textScale);
    return t ? t.label : '标准';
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
