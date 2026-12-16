// 玩家设置：震动 / 色盲友好配色 / 文字大小 / 音频（静音与音量）
// 存储不可用时使用默认值；设置对象由 Game 持有，HUD 直接读取，改完立即生效。
import { readStored } from './storage.js';
const SKEY = 'nuchaogufan_settings_v1';
const LEGACY_SKEY = 'ocean_settings_v1'; // 改名前的旧键：只读迁移，保留一个版本

export const TEXT_SIZES = [
  { v: 1, label: '标准' },
  { v: 1.15, label: '大' },
  { v: 1.3, label: '特大' },
];

// 音量档位（0 即静音）；默认值不在档位上时标签按区间就近显示
export const VOLUME_STEPS = [0, 0.25, 0.5, 0.75, 1];
const VOLUME_DEFAULTS = { masterVolume: 0.8, musicVolume: 0.8, sfxVolume: 0.85 };

// 色盲友好：避开红/绿对立，改用蓝/橙/黄；普通模式保留原暖色
const PALETTE_NORMAL = {
  hit0: 'rgba(255,200,140,0.9)', hit1: '#ffc07a', hit2: '#ffe1a0',
  kill: '#cfeef2', elite: '#ffd98e', danger: '#ff7a6a', safe: '#9fe8cf',
};
const PALETTE_CB = {
  hit0: '#bcd7ff', hit1: '#ffb000', hit2: '#4fc3ff',
  kill: '#d7f0ff', elite: '#ffe066', danger: '#ff8c42', safe: '#4fa3ff',
};

const clamp01 = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
};

export class Settings {
  constructor() {
    this.data = {
      vibrate: true, colorblind: false, textScale: 1,
      music: true, sfx: true,
      ...VOLUME_DEFAULTS,
    };
    this._subs = [];
    try {
      const s = readStored(SKEY, LEGACY_SKEY);
      const obj = typeof s === 'string' ? JSON.parse(s) : s;
      if (obj && typeof obj === 'object') Object.assign(this.data, obj);
    } catch (e) { /* 存储不可用则用默认值 */ }
    if (!TEXT_SIZES.some((t) => t.v === this.data.textScale)) this.data.textScale = 1;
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
  get masterVolume() { return clamp01(this.data.masterVolume); }
  get musicVolume() { return clamp01(this.data.musicVolume); }
  get sfxVolume() { return clamp01(this.data.sfxVolume); }

  // 设置变更订阅：Game 用来即时应用音乐/音效开关与音量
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
