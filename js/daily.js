// 每日目标（回访钩子）：今日三局 / 击杀数 / 单局进化，进度本地保存、达成后可领取少量遗物。
// 只在本地存档上追加字段，不改船坞/生涯/结算的既有落库逻辑，也不影响任何局内数值。
import {
  readStored, backupCorruptSave, isFutureSave, parseSaveRaw, reportSaveNotice,
} from './storage.js';

const KEY = 'nuchaogufan_daily_v1';
const LEGACY_KEY = 'ocean_daily_v1'; // 改名前的旧键：只读迁移
const SAVE_VERSION = 1;
const FUTURE_TEXT = '每日目标存档来自更高版本，已只读保护';
const CORRUPT_TEXT = '每日目标存档损坏，原档已备份，今日进度已重置';

// 三条轻量目标：完成难度低、跨局累积，给“今天再来几局”一个具体理由。
export const DAILY_GOALS = [
  { id: 'runs', label: '今日完成 3 局', target: 3, reward: 15 },
  { id: 'kills', label: '今日击杀 60 条', target: 60, reward: 20 },
  { id: 'evolve', label: '单局进化 1 次', target: 1, reward: 20 },
];

function dayKey(d = new Date()) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

function blank(day) {
  return { v: SAVE_VERSION, day, runs: 0, kills: 0, evolve: 0, claimed: {}, updatedAt: 0 };
}

function clampInt(v, max) {
  return Math.max(0, Math.min(max, Number(v) || 0));
}

export class Daily {
  constructor() {
    this.goals = DAILY_GOALS;
    this.state = this._load();
  }

  _load() {
    const today = dayKey();
    this._locked = false;
    try {
      const raw = readStored(KEY, LEGACY_KEY);
      const p = parseSaveRaw(raw);
      if (p.bad) {
        backupCorruptSave(KEY, raw);
        reportSaveNotice(KEY, 'corrupt', CORRUPT_TEXT);
        return blank(today);
      }
      if (p.empty) return blank(today);
      const d = p.data;
      if ((d.v | 0) > SAVE_VERSION) {
        this._locked = true;
        reportSaveNotice(KEY, 'future', FUTURE_TEXT);
        return blank(today);
      }
      if (d.day !== today) return blank(today);
      const claimed = {};
      const src = d.claimed && typeof d.claimed === 'object' ? d.claimed : {};
      for (const id of Object.keys(src)) if (src[id]) claimed[String(id).slice(0, 16)] = 1;
      return {
        v: SAVE_VERSION,
        day: today,
        runs: clampInt(d.runs, 9999),
        kills: clampInt(d.kills, 999999),
        evolve: clampInt(d.evolve, 99),
        claimed,
        updatedAt: clampInt(d.updatedAt, Number.MAX_SAFE_INTEGER),
      };
    } catch (e) {
      // 无存档/损坏：按今日新档处理
      return blank(today);
    }
  }

  _save() {
    if (this._locked || isFutureSave(KEY, SAVE_VERSION)) {
      if (isFutureSave(KEY, SAVE_VERSION)) reportSaveNotice(KEY, 'future', FUTURE_TEXT);
      return false;
    }
    try { tt.setStorageSync(KEY, JSON.stringify(this.state)); return true; } catch (e) { return false; }
  }

  // 跨天自动清零（App 常驻过夜也能正确重置）
  resetIfNewDay() {
    const today = dayKey();
    if (this.state.day === today) return false;
    this.state = blank(today);
    this._save();
    return true;
  }

  progress(goal) {
    if (goal.id === 'runs') return { cur: this.state.runs, target: goal.target };
    if (goal.id === 'kills') return { cur: this.state.kills, target: goal.target };
    return { cur: this.state.evolve, target: goal.target };
  }

  isDone(goal) {
    return this.progress(goal).cur >= goal.target;
  }

  // 一局真正结束（沉船/撤离）后记一次：局数、累计击杀、本局进化次数取历史最大。
  noteRunEnd({ kills = 0, evolutions = 0 } = {}) {
    this.state = this._load(); // 多开：先合并其他实例写入的今日进度
    this.resetIfNewDay();
    this.state.runs += 1;
    this.state.kills += clampInt(kills, 999999);
    this.state.evolve = Math.max(this.state.evolve, clampInt(evolutions, 99));
    this.state.updatedAt = Date.now();
    this._save();
    return this.summary();
  }

  // 汇总给结算页/HUD：done=已完成条数，claimable=有已达成未领取
  summary() {
    this.resetIfNewDay();
    const items = this.goals.map((g) => {
      const pr = this.progress(g);
      const done = pr.cur >= g.target;
      return {
        id: g.id, label: g.label, cur: pr.cur, target: g.target,
        done, claimed: !!this.state.claimed[g.id], reward: g.reward,
      };
    });
    const done = items.filter((it) => it.done).length;
    const claimableItems = items.filter((it) => it.done && !it.claimed);
    return {
      day: this.state.day,
      done,
      total: items.length,
      claimable: claimableItems.length > 0,
      claimableCount: claimableItems.length,
      reward: claimableItems.reduce((n, it) => n + it.reward, 0),
      items,
    };
  }

  // 领取所有已达成未领取的目标，返回遗物总数；没有可领取时返回 null。
  claimAll() {
    this.state = this._load(); // 多开：先同步领取状态，防止两个实例重复领取
    this.resetIfNewDay();
    const ready = this.goals.filter((g) => this.isDone(g) && !this.state.claimed[g.id]);
    if (!ready.length) return null;
    let relics = 0;
    const ids = [];
    for (const g of ready) {
      this.state.claimed[g.id] = 1;
      relics += g.reward;
      ids.push(g.id);
    }
    this.state.updatedAt = Date.now();
    this._save();
    return { relics, ids };
  }
}
