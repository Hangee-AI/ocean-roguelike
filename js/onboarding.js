


import { readStored } from './storage.js';

const KEY = 'nuchaogufan_run_tips_v4';
const LEGACY_KEYS = ['nuchaogufan_run_tips_v3', 'nuchaogufan_run_tips_v2'];

const ORDER = ['control', 'target', 'levelup'];

const TEXTS = {
  control: {
    at: 3,
    text: '拖动转向 · 侧舷自动开炮；右下冲撞 0.28 秒免伤 · 大招 1.2 秒无敌',
    color: '#9fe8d8', long: true,
  },
  target: {
    
    at: 8,
    text: '前 30 秒目标 · 活着并升到 3 级：打鱼捡荧光，撑到 2:50 撤离',
    color: '#ffe0a0', long: true,
  },
  levelup: {
    text: '首次经验升级 · 三选一单选一张：先定这局的构筑方向',
    color: '#ffd98e', long: true,
  },
};

export const NOVICE_RUNS = 3;      
export const NOVICE_SECONDS = 40;  
export const NOVICE_RELIEF = 0.25; 

function allSeen() {
  const out = {};
  for (const k of ORDER) out[k] = 1;
  return out;
}


function readSeen() {
  try {
    const raw = readStored(KEY, LEGACY_KEYS[0]);
    if (raw) {
      let d = null;
      try { d = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { d = null; }
      if (d && typeof d === 'object' && d.v === 4 && d.seen && typeof d.seen === 'object') {
        const out = {};
        for (const k of ORDER) if (d.seen[k]) out[k] = 1;
        return out;
      }
    }
    for (const k of LEGACY_KEYS) {
      const v = tt.getStorageSync(k);
      if (v !== '' && v !== undefined && v !== null) return allSeen();
    }
  } catch (e) {  }
  return {};
}

export class Onboarding {
  constructor() {
    this.active = false;
    this.novice = false;
    this.firstRun = false;
    this.goal = '';
    this.tips = [];
    this._seen = {};
    this._lastAt = -99;
    this._closeCallDone = false;
  }

  
  
  begin(careerRuns = 0, novice = false, goal = '') {
    this.novice = !!novice && careerRuns < NOVICE_RUNS;
    this.firstRun = this.novice && careerRuns < 1;
    this.goal = goal || '活到 2:50 撤离，把这一潮带回来的东西带回港';
    this._seen = readSeen();
    this._lastAt = -99;
    this._closeCallDone = false;
    this.active = this.novice && ORDER.some((k) => !this._seen[k]);
    this.tips = [];
    if (this.active && !this._seen.control) {
      const t = TEXTS.control;
      this.tips.push({ key: 'control', at: t.at, text: t.text, color: t.color, long: !!t.long });
    }
    if (this.active && !this._seen.target) {
      const t = TEXTS.target;
      
      const text = this.goal ? `${this.goal} · 撑到 2:50 撤离` : t.text;
      this.tips.push({ key: 'target', at: t.at, text, color: t.color, long: !!t.long });
    }
  }

  _mark(key) {
    if (!key || this._seen[key]) return;
    this._seen[key] = 1;
    try {
      tt.setStorageSync(KEY, JSON.stringify({ v: 4, seen: this._seen }));
    } catch (e) {  }
  }

  
  introLine(base = '') {
    return base || '';
  }

  
  guide(key) {
    if (!this.novice || this._seen[key]) return null;
    const t = TEXTS[key];
    if (!t) return null;
    this._mark(key);
    return t;
  }

  
  poll(t) {
    if (!this.active) return null;
    for (const tip of this.tips) {
      if (this._seen[tip.key]) continue;
      if (t < tip.at) continue;
      if (this._lastAt >= 0 && t - this._lastAt < 2.4) return null;
      this._mark(tip.key);
      this._lastAt = t;
      return tip;
    }
    return null;
  }

  
  damageRelief(t) {
    return this.novice && t < NOVICE_SECONDS ? NOVICE_RELIEF : 0;
  }

  
  closeCall(p) {
    if (!this.firstRun || this._closeCallDone) return false;
    if (!p || !p.ship) return false;
    const hp = p.ship.hp || 0;
    if (hp <= 0 || hp > p.ship.maxHp * 0.3) return false;
    this._closeCallDone = true;
    return true;
  }
}
