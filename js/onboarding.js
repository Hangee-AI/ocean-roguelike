// 首局轻引导 + 新手护航（P18-C3）：
// 第一次进局的前 60 秒只给 3 条不打断操作的提示：移动 / 开火 / 选卡。
// 每条只出现一次，逐条写入本地存档；顶部提示条带「跳过」按钮，可一键跳过全部引导；不新增模态。
// 是否真正启用护航由入口层传入（玩家主动点开始才算），避免无头模拟/自动化被改数值。
import { readStored } from './storage.js';

const KEY = 'nuchaogufan_run_tips_v5';
const LEGACY_KEYS = ['nuchaogufan_run_tips_v4', 'nuchaogufan_run_tips_v3', 'nuchaogufan_run_tips_v2'];
// 三条引导：移动（2s）/ 开火（8s）/ 选卡（20s；若先升级则在升级面板提示里出现一次）
const ORDER = ['move', 'fire', 'choice'];

const TEXTS = {
  move: {
    at: 1.6,
    text: '移动 · 按住屏幕拖动，帆船跟着手指走',
    color: '#9fe8d8', long: true,
  },
  fire: {
    at: 8,
    text: '开火 · 侧舷自动开炮，冲刺 1.2 秒无敌',
    color: '#ffe0a0', long: true,
  },
  choice: {
    at: 20,
    text: '选卡 · 升级点一张，连选 2 张定构筑',
    color: '#9fe8ff', long: true,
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

// 读取逐条已看状态：新档优先；旧版只有“看过引导”标记，视为全部看过。
function readSeen() {
  try {
    const raw = readStored(KEY, LEGACY_KEYS[0]);
    if (raw) {
      let d = null;
      try { d = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { d = null; }
      if (d && typeof d === 'object' && (d.v === 5 || d.v === 4) && d.seen && typeof d.seen === 'object') {
        const out = {};
        for (const k of ORDER) if (d.seen[k]) out[k] = 1;
        if (d.skipped) out._skipped = 1;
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
    this.skipped = false;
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
    this.skipped = !!this._seen._skipped;
    this.active = this.novice && !this.skipped && ORDER.some((k) => !this._seen[k]);
    this.tips = [];
    for (const k of ORDER) {
      if (!this.active || this._seen[k]) continue;
      const t = TEXTS[k];
      this.tips.push({ key: k, at: t.at, text: t.text, color: t.color, long: !!t.long });
    }
  }

  _mark(key) {
    if (!key || this._seen[key]) return;
    this._seen[key] = 1;
    try {
      tt.setStorageSync(KEY, JSON.stringify({ v: 5, seen: this._seen, skipped: !!this._seen._skipped }));
    } catch (e) { /* 无存储环境下不记录，至少本局不再重复 */ }
  }

  // 一键跳过：三条全部记为已看，后续不再出现
  skipAll() {
    for (const k of ORDER) this._seen[k] = 1;
    this._seen._skipped = 1;
    this.skipped = true;
    this.active = false;
    this.tips = [];
    try {
      tt.setStorageSync(KEY, JSON.stringify({ v: 5, seen: this._seen, skipped: true }));
    } catch (e) { /* 无存储环境下本局跳过即可 */ }
  }

  // 开局 4 秒引入：首局把“去哪儿、为什么”接在氛围文案后面；只接线一次。
  introLine(base = '') {
    const b = base || '';
    if (!this.novice || this._seen.intro) return b;
    this._seen.intro = 1;
    try {
      tt.setStorageSync(KEY, JSON.stringify({ v: 5, seen: this._seen, skipped: !!this._seen._skipped }));
    } catch (e) { /* ignore */ }
    return b ? `${b} ${this.goal}` : this.goal;
  }

  // 非时间触发：只有「选卡」会借升级面板 hint 提前出现一次；冲刺/事件不再额外弹提示
  guide(key) {
    if (!this.novice || this.skipped) return null;
    const k = key === 'levelup' ? 'choice' : key;
    if (!ORDER.includes(k) || this._seen[k]) return null;
    const t = TEXTS[k];
    if (!t) return null;
    this._mark(k);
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
