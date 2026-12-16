// 生涯战绩（发售路线图 §3：局外补「图鉴/战绩」页）
// 事实源：js/archive.js。runs/wins/bestKills/bestScore/bestTime/bossKills 六项累计
// 只以 archive 为准；本档降级为派生视图，仅保留 archive 未覆盖的展示字段
// （死因 / 最近 5 局 / 连胜 / 连击 / 峰值 DPS / 图鉴解锁态）。
// 存档版本号保持 5：字段结构未变，旧包回滚时仍能读取扩展字段。
import {
  readStored, backupCorruptSave, isFutureSave, parseSaveRaw, reportSaveNotice,
} from './storage.js';
import { loadArchiveData, isArchiveFuture } from './archive.js';

const KEY = 'nuchaogufan_career_v1';
const LEGACY_KEY = 'ocean_career_v1'; // 改名前的旧键：只读迁移，保留一个版本
const SAVE_VERSION = 5;
const RECENT_MAX = 5;
const FUTURE_TEXT = '生涯存档来自更高版本，已只读保护，不会覆盖原档';
const CORRUPT_TEXT = '生涯存档损坏，原档已备份，扩展战绩按可读部分恢复';

function blank() {
  return {
    v: SAVE_VERSION,
    runs: 0,
    wins: 0,
    bestKills: 0,
    bestScore: 0,
    bestTime: 0,
    bestCombo: 0,
    bestDps: 0,
    deathsByCause: {},
    bossKills: 0,
    streak: 0,     // 当前连续成功撤离次数
    bestStreak: 0, // 历史最长连胜
    recent: [],    // 最近 5 局速览：{ w, k, s, t, c }
    seenW: [],     // 图鉴已见过的武器/被动 id（路线图 §3 图鉴解锁态）
    seenE: [],     // 已见过的进化形态名
    seenAll: false, // v3 旧档迁移：有航次但无追踪数据时视为全解锁，避免老玩家被清零
    updatedAt: 0,
  };
}

function clampCount(v) {
  const n = v | 0;
  return Math.max(0, Math.min(999999, n));
}

// 本地只读扩展字段；六项累计稍后由 applyArchive 覆盖成事实源的值。
function readLocal() {
  try {
    const raw = readStored(KEY, LEGACY_KEY);
    const p = parseSaveRaw(raw);
    if (p.bad) {
      backupCorruptSave(KEY, raw);
      reportSaveNotice(KEY, 'corrupt', CORRUPT_TEXT);
      return blank();
    }
    if (p.empty) return blank();
    const d = p.data;
    if ((d.v | 0) > SAVE_VERSION) {
      reportSaveNotice(KEY, 'future', FUTURE_TEXT);
      return blank();
    }
    const c = blank();
    c.runs = clampCount(d.runs);
    c.wins = Math.min(c.runs, clampCount(d.wins));
    c.bestKills = clampCount(d.bestKills);
    c.bestScore = clampCount(d.bestScore);
    c.bestTime = Math.max(0, Number(d.bestTime) || 0);
    c.bestCombo = clampCount(d.bestCombo);
    c.bestDps = Math.max(0, Number(d.bestDps) || 0);
    c.bossKills = clampCount(d.bossKills);
    c.streak = Math.max(0, Math.min(c.runs, d.streak | 0));
    c.bestStreak = Math.max(c.streak, Math.min(c.runs, d.bestStreak | 0));
    c.recent = Array.isArray(d.recent) ? d.recent.slice(0, RECENT_MAX).map((r) => ({
      w: r && r.w ? 1 : 0,
      k: Math.max(0, (r && r.k) | 0),
      s: Math.max(0, (r && r.s) | 0),
      t: Math.max(0, Math.round((Number(r && r.t) || 0) * 10) / 10),
      c: String((r && r.c) || 'unknown').slice(0, 16),
    })) : [];
    // 图鉴解锁态（v4）：旧档有航次但没追踪过，视为全解锁，避免老玩家进度被清零
    c.seenAll = !!d.seenAll || (((d.v | 0) < 4) && c.runs > 0);
    c.seenW = Array.isArray(d.seenW)
      ? d.seenW.filter((s) => typeof s === 'string').map((s) => s.slice(0, 24)).slice(0, 64) : [];
    c.seenE = Array.isArray(d.seenE)
      ? d.seenE.filter((s) => typeof s === 'string').map((s) => s.slice(0, 24)).slice(0, 40) : [];
    c.updatedAt = Math.max(0, d.updatedAt | 0);
    const src = d.deathsByCause && typeof d.deathsByCause === 'object' ? d.deathsByCause : {};
    for (const k of Object.keys(src)) {
      const n = src[k] | 0;
      if (n > 0) c.deathsByCause[String(k).slice(0, 16)] = n;
    }
    return c;
  } catch (e) {
    // 无存档/损坏：按空档处理，不影响本局
    return blank();
  }
}

function write(c) {
  // 更高版本的生涯档只读保护：回滚包不覆盖新版本写入的扩展字段。
  if (isFutureSave(KEY, SAVE_VERSION)) {
    reportSaveNotice(KEY, 'future', FUTURE_TEXT);
    return false;
  }
  try { tt.setStorageSync(KEY, JSON.stringify({ ...c, v: SAVE_VERSION })); return true; } catch (e) { return false; }
}

// 把事实源（archive）的六项累计覆盖到派生视图上。
function applyArchive(c, arc) {
  const runs = Math.max(0, arc.runs | 0);
  c.runs = runs;
  c.wins = Math.max(0, Math.min(runs, arc.wins | 0));
  c.bestKills = Math.max(0, arc.bestKills | 0);
  c.bestScore = Math.max(0, arc.bestScore | 0);
  c.bestTime = Math.max(0, Number(arc.bestTime) || 0);
  c.bossKills = Math.max(0, arc.bossKills | 0);
}

function expected(arc) {
  const runs = Math.max(0, arc.runs | 0);
  return {
    runs,
    wins: Math.max(0, Math.min(runs, arc.wins | 0)),
    bestKills: Math.max(0, arc.bestKills | 0),
    bestScore: Math.max(0, arc.bestScore | 0),
    bestTime: Math.round(Math.max(0, Number(arc.bestTime) || 0) * 10) / 10,
    bossKills: Math.max(0, arc.bossKills | 0),
  };
}

// 两处应有的值是否一致；不一致时返回可读差异清单。
function counterDiffs(c, arc) {
  const want = expected(arc);
  const out = [];
  for (const k of Object.keys(want)) {
    const got = k === 'bestTime'
      ? Math.round((Number(c[k]) || 0) * 10) / 10
      : Math.max(0, c[k] | 0);
    if (got !== want[k]) out.push(`${k} ${got}→${want[k]}`);
  }
  return out;
}

export class Career {
  // 派生视图：六项来自 archive，扩展字段来自本档。
  static load() {
    return Career.derive(null);
  }

  static derive(archiveData) {
    const c = readLocal();
    applyArchive(c, archiveData || loadArchiveData());
    return c;
  }

  // run: { win, kills, score, time, causeKey, bossKills, comboBest, dpsPeak }
  // 六项累计以 archive 当前值为基线 + 本局，保证与 archive.record 写出的结果一致。
  static record(run = {}) {
    const future = isArchiveFuture();
    const arc = loadArchiveData();
    const c = readLocal();
    const win = !!run.win;
    const t = Math.round((Number(run.time) || 0) * 10) / 10;
    // 未来版本档案不可读时只记扩展字段，不用空档覆盖六项累计。
    if (!future) {
      const runs = Math.max(0, arc.runs | 0) + 1;
      c.runs = runs;
      c.wins = Math.min(runs, Math.max(0, arc.wins | 0) + (win ? 1 : 0));
      c.bestKills = Math.max(Math.max(0, arc.bestKills | 0), run.kills | 0);
      c.bestScore = Math.max(Math.max(0, arc.bestScore | 0), run.score | 0);
      c.bestTime = Math.max(Math.max(0, Number(arc.bestTime) || 0), t);
      c.bossKills = Math.max(0, arc.bossKills | 0) + Math.max(0, run.bossKills | 0);
    }
    c.bestCombo = Math.max(c.bestCombo, run.comboBest | 0);
    c.bestDps = Math.max(c.bestDps, Number(run.dpsPeak) || 0);
    if (win) {
      c.streak += 1;
      c.bestStreak = Math.max(c.bestStreak, c.streak);
    } else {
      c.streak = 0;
    }
    if (!win) {
      const k = String(run.causeKey || 'unknown').slice(0, 16);
      c.deathsByCause[k] = (c.deathsByCause[k] | 0) + 1;
    }
    c.recent.unshift({
      w: win ? 1 : 0,
      k: Math.max(0, run.kills | 0),
      s: Math.max(0, run.score | 0),
      t: Math.max(0, t),
      c: String(run.causeKey || (win ? 'win' : 'unknown')).slice(0, 16),
    });
    c.recent = c.recent.slice(0, RECENT_MAX);
    c.updatedAt = Date.now();
    write(c);
    return c;
  }

  // 图鉴解锁（路线图 §3 / §6 P3）：结算时把本局持有过的武器/被动与进化形态记入，
  // 返回本次新增条数；只写存档，不改结算/遗物落库时机。
  static markSeen(weapons = {}, evoNames = [], out = null) {
    const c = readLocal();
    if (!isArchiveFuture()) applyArchive(c, loadArchiveData());
    // v3 旧档迁移为全解锁：不再补录、不返回“新解锁”，避免老玩家结算被误报 +N
    if (c.seenAll) {
      if (out) { out.weapons = []; out.evolutions = []; }
      return 0;
    }
    let added = 0;
    const addedW = [], addedE = [];
    const haveW = new Set(c.seenW);
    for (const id of Object.keys(weapons || {})) {
      if (((weapons[id] | 0) > 0) && !haveW.has(id)) { haveW.add(id); added++; addedW.push(id); }
    }
    const haveE = new Set(c.seenE);
    for (const name of evoNames || []) {
      if (name && !haveE.has(name)) { haveE.add(name); added++; addedE.push(name); }
    }
    if (out) { out.weapons = addedW; out.evolutions = addedE; }
    if (added > 0) {
      c.seenW = [...haveW].slice(0, 64);
      c.seenE = [...haveE].slice(0, 40);
      c.updatedAt = Date.now();
      write(c);
    }
    return added;
  }

  // 运行期断言：结算落库后两处应有的值必须一致；不一致只打日志，交给下次启动自愈。
  static assertConsistent(tag = '结算后') {
    try {
      if (isArchiveFuture()) return true; // 未来档不可读：不误报，也不降级
      const diffs = counterDiffs(readLocal(), loadArchiveData());
      if (diffs.length) {
        console.warn(`[career] ${tag}与事实源 archive 不一致（下次启动按 archive 自愈）：${diffs.join('；')}`);
        return false;
      }
      return true;
    } catch (e) {
      return true;
    }
  }

  // 启动自愈：以 archive 为准重算 career 六项累计，扩展字段原样保留。
  static reconcile() {
    try {
      if (isArchiveFuture()) return false; // 未来档不可读：保留 career 原值，等新版本处理
      const arc = loadArchiveData();
      const c = readLocal();
      const diffs = counterDiffs(c, arc);
      if (!diffs.length) return false;
      console.warn(`[career] 按事实源 archive 自愈生涯档：${diffs.join('；')}`);
      applyArchive(c, arc);
      c.updatedAt = Date.now();
      write(c);
      return true;
    } catch (e) {
      return false;
    }
  }

  static reset() {
    write(blank());
  }
}
