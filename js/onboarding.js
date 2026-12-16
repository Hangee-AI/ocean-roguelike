// 首局轻引导 + 新手护航：前 3 局给 5 处“恰好一次”的不打断提示，逐条写入本地存档，
// 重复进入/切换标签页不会重播；老版本看过旧引导的玩家直接视为全部看过。
// 是否真正启用护航由入口层传入（玩家主动点开始才算），避免无头模拟/自动化被改数值。
import { readStored } from './storage.js';

const KEY = 'nuchaogufan_run_tips_v4';
const LEGACY_KEYS = ['nuchaogufan_run_tips_v3', 'nuchaogufan_run_tips_v2'];
// 五处引导：开局引入 / 前 30 秒目标 / 第一次升级 / 第一次冲刺或蓄力 / 第一个事件
const ORDER = ['intro', 'control', 'target', 'levelup', 'dash', 'event'];

const TEXTS = {
  control: {
    at: 3,
    text: '按住屏幕任意处拖动 = 摇杆 · 侧舷自动开炮，转向扫过鱼群',
    color: '#9fe8d8', long: true,
  },
  target: {
    // P18-A2：目标提示前置到 10 秒内（原 18s），让新玩家首屏就知道「活下来 + 升 3 级 + 2:50 撤离」
    at: 8,
    text: '前 30 秒目标 · 活着并升到 3 级：打鱼捡荧光，撑到 2:50 撤离',
    color: '#ffe0a0', long: true,
  },
  levelup: {
    text: '首次经验升级 · 同一面板连选 2 张：先定这局的构筑方向',
    color: '#ffd98e', long: true,
  },
  dash: {
    text: '第一次冲刺/穿甲 · 冲刺键 0.28 秒免伤；穿甲炮蓄满沿船头发射；大招贴身清场 + 1.2 秒无敌',
    color: '#9fe8ff', long: true,
  },
  event: {
    text: '第一次事件 · 停进光圈，看完收益再决定要不要拿',
    color: '#9fe8cf', long: false,
  },
};

export const NOVICE_RUNS = 3;      // 前 3 局算新手
export const NOVICE_SECONDS = 40;  // 开局 40 秒内受伤更轻
export const NOVICE_RELIEF = 0.25; // 非致命伤害返还 25%

function allSeen() {
  const out = {};
  for (const k of ORDER) out[k] = 1;
  return out;
}

// 读取逐条已看状态：新档优先；旧版只有“1”标记，视为全部看过。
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
  } catch (e) { /* 存储不可用：按未看过处理 */ }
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

  // careerRuns：进入本局前已完成过的局数；novice：入口层确认是“玩家主动开始”的新手局
  // goal：这一局“去哪儿、为什么”，并进开局 4 秒引入，不额外叠横幅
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
      this.tips.push({ key: 'target', at: t.at, text: t.text, color: t.color, long: !!t.long });
    }
  }

  _mark(key) {
    if (!key || this._seen[key]) return;
    this._seen[key] = 1;
    try {
      tt.setStorageSync(KEY, JSON.stringify({ v: 4, seen: this._seen }));
    } catch (e) { /* 无存储环境下不记录，至少本局不再重复 */ }
  }

  // 开局 4 秒引入：首局把“去哪儿、为什么”接在氛围文案后面；只接线一次。
  introLine(base = '') {
    const b = base || '';
    if (!this.novice || this._seen.intro) return b;
    this._mark('intro');
    return b ? `${b} ${this.goal}` : this.goal;
  }

  // 非时间触发的提示（升级面板 / 冲刺蓄力 / 第一个事件）：取一次即写档
  guide(key) {
    if (!this.novice || this._seen[key]) return null;
    const t = TEXTS[key];
    if (!t) return null;
    this._mark(key);
    return t;
  }

  // 每帧取一条到点的提示；暂停后补发时至少间隔 2.4 秒，避免同一帧叠掉前一条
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

  // 前 40 秒的受伤返还比例；不在新手保护期返回 0
  damageRelief(t) {
    return this.novice && t < NOVICE_SECONDS ? NOVICE_RELIEF : 0;
  }

  // 首局“死里逃生”：血量第一次掉到 30% 以下时触发一次，由 game 负责加无敌与横幅。
  closeCall(p) {
    if (!this.firstRun || this._closeCallDone) return false;
    if (!p || !p.ship) return false;
    const hp = p.ship.hp || 0;
    if (hp <= 0 || hp > p.ship.maxHp * 0.3) return false;
    this._closeCallDone = true;
    return true;
  }
}
