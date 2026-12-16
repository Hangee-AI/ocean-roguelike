// 玩家设置：震动 / 色盲友好配色 / 文字大小 / 画面质量 / 降低震动 / 降低特效
// 存储不可用时使用默认值；设置对象由 Game 持有，HUD 直接读取，改完立即生效。
import { readStored } from './storage.js';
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

export class Settings {
  constructor() {
    this.data = {
      vibrate: true, colorblind: false, textScale: 1, music: true, sfx: true,
      quality: 'auto', reduceShake: false, reduceFx: false, controlScheme: 'streamlined',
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
    if (this.data.controlScheme !== 'legacy' && this.data.controlScheme !== 'streamlined') {
      this.data.controlScheme = 'streamlined';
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
  get music() { return !!this.data.music; }
  get sfx() { return !!this.data.sfx; }
  get quality() { return this.data.quality || 'auto'; }
  get reduceShake() { return !!this.data.reduceShake; }
  get reduceFx() { return !!this.data.reduceFx; }
  get controlScheme() { return this.data.controlScheme === 'legacy' ? 'legacy' : 'streamlined'; }
  get legacyControls() { return this.controlScheme === 'legacy'; }

  // 设置变更订阅：Game 用来即时应用音乐/音效/画面档位开关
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
