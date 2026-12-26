




import {
  readStored, writeStored, backupCorruptSave, isFutureSave, parseSaveRaw, reportSaveNotice,
} from './storage.js';
import { loadArchiveData, isArchiveFuture } from './archive.js';

const KEY = 'nuchaogufan_career_v1';
const LEGACY_KEY = 'ocean_career_v1'; 
const SAVE_VERSION = 6;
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
    streak: 0,     
    bestStreak: 0, 
    recent: [],    
    seenW: [],     
    seenE: [],     
    seenAll: false, 
    updatedAt: 0,
  };
}

function clampCount(v) {
  const n = v | 0;
  return Math.max(0, Math.min(999999, n));
}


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
    // v6：最近对局摘要新增船/武器/进化/遗物/事件字段；v5 及更早缺省为空，不丢旧数据。
    const strList = (v, max, n) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x)
      .map((x) => x.slice(0, 24)).slice(0, n) : []);
    c.recent = Array.isArray(d.recent) ? d.recent.slice(0, RECENT_MAX).map((r) => ({
      w: r && r.w ? 1 : 0,
      k: Math.max(0, (r && r.k) | 0),
      s: Math.max(0, (r && r.s) | 0),
      t: Math.max(0, Math.round((Number(r && r.t) || 0) * 10) / 10),
      c: String((r && r.c) || 'unknown').slice(0, 16),
      sh: String((r && r.sh) || '').slice(0, 16),
      wp: strList(r && r.wp, 24, 4),
      ev: strList(r && r.ev, 24, 3),
      rl: Math.max(0, (r && r.rl) | 0),
      bk: Math.max(0, (r && r.bk) | 0),
      ex: String((r && r.ex) || '').slice(0, 32),
    })) : [];
    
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
    
    return blank();
  }
}

function write(c) {
  
  if (isFutureSave(KEY, SAVE_VERSION)) {
    reportSaveNotice(KEY, 'future', FUTURE_TEXT);
    return false;
  }
  return writeStored(KEY, { ...c, v: SAVE_VERSION });
}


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
  
  static load() {
    return Career.derive(null);
  }

  static derive(archiveData) {
    const c = readLocal();
    applyArchive(c, archiveData || loadArchiveData());
    return c;
  }

  
  
  static record(run = {}) {
    const future = isArchiveFuture();
    const arc = loadArchiveData();
    const c = readLocal();
    const win = !!run.win;
    const t = Math.round((Number(run.time) || 0) * 10) / 10;
    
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
      sh: String(run.ship || '').slice(0, 16),
      wp: Array.isArray(run.weapons) ? run.weapons.filter((x) => typeof x === 'string').map((x) => x.slice(0, 24)).slice(0, 4) : [],
      ev: Array.isArray(run.evos) ? run.evos.filter((x) => typeof x === 'string').map((x) => x.slice(0, 24)).slice(0, 3) : [],
      rl: Math.max(0, run.relics | 0),
      bk: Math.max(0, run.bossKills | 0),
      ex: String(run.event || '').slice(0, 32),
    });
    c.recent = c.recent.slice(0, RECENT_MAX);
    c.updatedAt = Date.now();
    write(c);
    return c;
  }

  
  
  static markSeen(weapons = {}, evoNames = [], out = null) {
    const c = readLocal();
    if (!isArchiveFuture()) applyArchive(c, loadArchiveData());
    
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

  
  static assertConsistent(tag = '结算后') {
    try {
      if (isArchiveFuture()) return true; 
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

  
  static reconcile() {
    try {
      if (isArchiveFuture()) return false; 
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
