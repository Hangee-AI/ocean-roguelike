// 每日种子排行榜（§7.1 / §11 第六步）：同一天所有人同一张图，比分数
// 纯本地存储（tt storage），按种子各存 top5；只做"晒分数"的低成本运营玩法
import {
  readStored, backupCorruptSave, isFutureSave, parseSaveRaw, reportSaveNotice,
} from './storage.js';
const KEY = 'nuchaogufan_lb_v1';
const LEGACY_KEY = 'ocean_lb_v1'; // 改名前的旧键：只读迁移，保留一个版本
const SAVE_VERSION = 1;
const TOP_N = 5;
const FUTURE_TEXT = '排行榜存档来自更高版本，已只读保护';
const CORRUPT_TEXT = '排行榜存档损坏，原档已备份，已回落到空榜';

export class Leaderboard {
  constructor() {
    this.data = {};
    this._load();
  }

  _load() {
    this.data = {};
    this._locked = false;
    try {
      const raw = readStored(KEY, LEGACY_KEY);
      const p = parseSaveRaw(raw);
      if (p.bad) {
        backupCorruptSave(KEY, raw);
        reportSaveNotice(KEY, 'corrupt', CORRUPT_TEXT);
        return;
      }
      if (p.empty) return;
      const d = p.data;
      if ((d.v | 0) > SAVE_VERSION) {
        this._locked = true;
        reportSaveNotice(KEY, 'future', FUTURE_TEXT);
        return;
      }
      if (d.scores && typeof d.scores === 'object' && !Array.isArray(d.scores)) this.data = d.scores;
    } catch (e) {
      // 无存档/损坏：按空榜处理
    }
  }

  _save() {
    if (this._locked || isFutureSave(KEY, SAVE_VERSION)) {
      if (isFutureSave(KEY, SAVE_VERSION)) reportSaveNotice(KEY, 'future', FUTURE_TEXT);
      return false;
    }
    try {
      tt.setStorageSync(KEY, JSON.stringify({ v: SAVE_VERSION, scores: this.data }));
      return true;
    } catch (e) {
      // 存储失败不影响本局
      return false;
    }
  }

  _list(seed) {
    const arr = this.data[seed];
    return Array.isArray(arr) ? arr : [];
  }

  top(seed, n = TOP_N) {
    return this._list(seed).slice(0, n);
  }

  best(seed) {
    const arr = this._list(seed);
    return arr.length ? arr[0] : null;
  }

  // 只看名次不落库：用于结算面板即时展示（复活/放弃结算都还没定）
  previewRank(seed, score) {
    const arr = this._list(seed);
    let rank = 1;
    for (const e of arr) if (e.score >= score) rank++;
    const priorBest = arr.length ? arr[0] : null;
    const best = !priorBest || score > priorBest.score ? { score: Math.max(0, Math.round(score)) } : priorBest;
    return { rank: rank <= TOP_N ? rank : null, best };
  }

  // 落库：返回 {rank, best}；名次超出 top5 返回 rank=null
  submit(seed, entry) {
    this._load(); // 多开：先合并其他实例刚写入的榜单，避免旧快照覆盖
    const arr = this._list(seed);
    const rec = {
      score: Math.max(0, Math.round(entry.score || 0)),
      kills: Math.max(0, entry.kills | 0),
      level: Math.max(1, entry.level | 0),
      time: Math.round((entry.time || 0) * 10) / 10,
      date: entry.date || todayStamp(),
    };
    arr.push(rec);
    arr.sort((a, b) => b.score - a.score);
    const kept = arr.slice(0, TOP_N);
    this.data[seed] = kept;
    this._save();
    const rank = kept.indexOf(rec) + 1;
    return { rank: rank > 0 ? rank : null, best: kept[0] || null, entry: rec };
  }
}

function todayStamp() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}
