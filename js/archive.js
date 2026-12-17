// 长线档案存档：图鉴解锁计数 + 成就 + 挑战记录。
// v2 起同时作为「生涯战绩」的唯一事实源：runs/wins/bestKills/bestScore/bestTime/bossKills
// 六个累计字段只以本档为准；career.js 降级为派生视图（另存死因/最近局等展示字段）。
import {
  readStored, backupCorruptSave, isFutureSave, parseSaveRaw, reportSaveNotice,
} from './storage.js';
import {
  FISH_ORDER, BOSS_ORDER, WEAPON_ORDER, PASSIVE_ORDER, EVOLUTIONS, ITEM_ORDER, MAP_ORDER, progressOf,
  RETIRED_WEAPON_ORDER, RETIRED_EVOLUTION_NAMES,
  RETIRED_PASSIVE_ORDER, RETIRED_ITEM_ORDER,
} from './codexdata.js';
import { SHIP_MASTERY, runMasteryXp, masteryLevelForXp } from './mastery.js';

const KEY = 'nuchaogufan_archive_v1';
const CAREER_KEY = 'nuchaogufan_career_v1';
const CAREER_LEGACY_KEY = 'ocean_career_v1';
const CAREER_MAX_VERSION = 5; // 与 career.js 的 SAVE_VERSION 对齐；更高版本视为未来档，不迁
const SAVE_VERSION = 2;       // v2: 合并生涯六项累计，archive 为事实源
const EVO_NAMES = EVOLUTIONS.map((e) => e.name);
// 退役武器/进化的记录仍允许留在档里：主收录按 WEAPON_ORDER / EVOLUTIONS 计，
// 退役条目只在图鉴「旧船坞 / 已退役」里展示，不参与总进度。
const ALLOWED = {
  fish: FISH_ORDER,
  bosses: BOSS_ORDER,
  weapons: [...WEAPON_ORDER, ...PASSIVE_ORDER, ...RETIRED_WEAPON_ORDER, ...RETIRED_PASSIVE_ORDER],
  evolutions: [...EVO_NAMES, ...RETIRED_EVOLUTION_NAMES],
  items: [...ITEM_ORDER, ...RETIRED_ITEM_ORDER],
  maps: MAP_ORDER,
};

// 三层终局的独立记录（只加字段，不动旧字段；旧档读入时自动补零）
function blankEndgame() {
  return {
    abyss: { runs: 0, clears: 0, bestScore: 0, bestTime: 0, bestKills: 0 },
    eye: { runs: 0, clears: 0, bestScore: 0, bestTime: 0, bestKills: 0 },
    eyeUnlocked: false,
  };
}

function normalizeEndgame(src) {
  const out = blankEndgame();
  if (!src || typeof src !== 'object') return out;
  for (const key of ['abyss', 'eye']) {
    const r = src[key] && typeof src[key] === 'object' ? src[key] : {};
    out[key] = {
      runs: clampCount(r.runs),
      clears: Math.min(clampCount(r.runs), clampCount(r.clears)),
      bestScore: clampCount(r.bestScore),
      bestTime: Math.max(0, Math.min(99999, Number(r.bestTime) || 0)),
      bestKills: clampCount(r.bestKills),
    };
  }
  out.eyeUnlocked = !!src.eyeUnlocked || out.eye.clears > 0;
  return out;
}

function blank() {
  return {
    v: SAVE_VERSION,
    runs: 0,
    wins: 0,
    bestKills: 0,
    bestScore: 0,
    bestTime: 0,
    bossKills: 0,
    fish: {},
    bosses: {},
    weapons: {},
    evolutions: {},
    items: {},
    maps: {},
    ach: {},
    challenge: {},
    // P18-B5：向后兼容的加字段（老档缺省即空，不改变 v2 结构）
    mastery: {},       // shipId -> 累计熟练经验
    tide: {},          // mapStyle -> [平潮通关, 涨潮通关, 怒潮通关]
    contracts: 0,      // 累计完成深海契约次数
    endgame: blankEndgame(),
    updatedAt: 0,
  };
}

const SHIP_IDS = Object.keys(SHIP_MASTERY);

function clampCount(v) {
  const n = v | 0;
  return Math.max(0, Math.min(999999, n));
}

const FUTURE_TEXT = '长线存档来自更高版本，已只读保护，不会覆盖原档';
const CORRUPT_TEXT = '长线存档损坏，原档已备份，进度按可读部分恢复';

// 读取旧 career 档（含改名前的 ocean_* 键），只用于一次性迁移。
function readCareerForMigration() {
  try {
    const raw = readStored(CAREER_KEY, CAREER_LEGACY_KEY);
    const p = parseSaveRaw(raw);
    if (p.empty || p.bad) return null;
    if ((p.data.v | 0) > CAREER_MAX_VERSION) return null;
    return p.data;
  } catch (e) {
    return null;
  }
}

// 旧档迁移：两套都有值时取并集、按更大值优先，绝不把更高的旧记录冲掉。
// 只合并六项累计；死因/最近局等 career 独有字段仍留在 career 档，不迁不删。
function mergeCareerCounters(c) {
  const d = readCareerForMigration();
  if (!d) return;
  const runs = clampCount(d.runs);
  const wins = Math.min(runs, clampCount(d.wins));
  c.runs = Math.max(c.runs, runs);
  c.wins = Math.max(c.wins, wins);
  c.bestKills = Math.max(c.bestKills, clampCount(d.bestKills));
  c.bestScore = Math.max(c.bestScore, clampCount(d.bestScore));
  c.bestTime = Math.max(c.bestTime, Math.max(0, Math.min(99999, Number(d.bestTime) || 0)));
  c.bossKills = Math.max(c.bossKills, clampCount(d.bossKills));
  if (c.wins > c.runs) c.wins = c.runs;
}

function normalize(d) {
  const c = blank();
  if (!d) return c;
  c.runs = clampCount(d.runs);
  c.wins = Math.min(c.runs, clampCount(d.wins));
  c.bestKills = clampCount(d.bestKills);
  c.bestScore = clampCount(d.bestScore);
  c.bestTime = Math.max(0, Math.min(99999, Number(d.bestTime) || 0));
  c.bossKills = clampCount(d.bossKills);
  for (const bucket of Object.keys(ALLOWED)) {
    const src = d[bucket] && typeof d[bucket] === 'object' ? d[bucket] : {};
    const allow = new Set(ALLOWED[bucket]);
    for (const k of Object.keys(src)) {
      if (!allow.has(k)) continue;
      const n = clampCount(src[k]);
      if (n > 0) c[bucket][k] = n;
    }
  }
  const ach = d.ach && typeof d.ach === 'object' ? d.ach : {};
  for (const id of Object.keys(ach)) {
    const v = ach[id];
    if (!v || typeof id !== 'string') continue;
    c.ach[id.slice(0, 24)] = {
      at: Math.max(0, Number(v.at) || 0),
      run: clampCount(v.run),
    };
  }
  const ch = d.challenge && typeof d.challenge === 'object' ? d.challenge : {};
  for (const id of Object.keys(ch)) {
    const v = ch[id];
    if (!v || typeof id !== 'string') continue;
    c.challenge[id.slice(0, 24)] = {
      clears: clampCount(v.clears),
      runs: clampCount(v.runs),
      bestTime: Math.max(0, Math.min(99999, Number(v.bestTime) || 0)),
      bestKills: clampCount(v.bestKills),
    };
  }
  const ms = d.mastery && typeof d.mastery === 'object' ? d.mastery : {};
  for (const id of SHIP_IDS) {
    if (ms[id] === undefined) continue;
    const n = clampCount(ms[id]);
    if (n > 0) c.mastery[id] = n;
  }
  const td = d.tide && typeof d.tide === 'object' ? d.tide : {};
  for (const id of MAP_ORDER) {
    const arr = td[id];
    if (!Array.isArray(arr)) continue;
    c.tide[id] = [0, 1, 2].map((i) => clampCount(arr[i]));
  }
  c.contracts = clampCount(d.contracts);
  c.endgame = normalizeEndgame(d.endgame);
  c.updatedAt = Math.max(0, Number(d.updatedAt) || 0);
  return c;
}

function read() {
  try {
    const raw = readStored(KEY, '');
    const p = parseSaveRaw(raw);
    if (p.bad) {
      // 损坏档：先把原始值备份，再做迁移修复；原档不受损，损坏后可追溯。
      backupCorruptSave(KEY, raw);
      reportSaveNotice(KEY, 'corrupt', CORRUPT_TEXT);
    }
    const d = p.data;
    // 未来版本（降级/回滚）：按空档运行，但只读锁定，绝不覆盖磁盘上的新版本档案。
    if (d && (d.v | 0) > SAVE_VERSION) {
      reportSaveNotice(KEY, 'future', FUTURE_TEXT);
      return blank();
    }
    const c = normalize(d);
    // 旧档/首次启动：把 career 的六项累计并进 archive，并写 v2 标记，之后不再重复迁移。
    if (!d || (d.v | 0) < SAVE_VERSION) {
      mergeCareerCounters(c);
      c.v = SAVE_VERSION;
      write(c);
    }
    return c;
  } catch (e) {
    return blank();
  }
}

// 供 career.js 等只读派生使用：读取时顺带完成一次性迁移。
export function loadArchiveData() {
  return read();
}

// 未来版本档案（用户从新版本回滚）不可读，也不能拿空档去覆盖 career。
export function isArchiveFuture() {
  return isFutureSave(KEY, SAVE_VERSION);
}

function write(c) {
  // 写前再查磁盘版本：即使本实例启动时读到旧档，也不能在另一个实例写入新版本后把它覆盖掉。
  if (isFutureSave(KEY, SAVE_VERSION)) {
    reportSaveNotice(KEY, 'future', FUTURE_TEXT);
    return false;
  }
  try {
    tt.setStorageSync(KEY, JSON.stringify({ ...c, v: SAVE_VERSION }));
    return true;
  } catch (e) { return false; }
}

function seenSet(bucket) {
  const out = new Set();
  for (const k of Object.keys(bucket || {})) if ((bucket[k] | 0) > 0) out.add(k);
  return out;
}

// 只接受白名单 key，防止坏档/旧档把随机字符串写进来
function bump(bucket, key, allow) {
  if (!key || !allow || !allow.has(key)) return;
  bucket[key] = (bucket[key] | 0) + 1;
}

export class Archive {
  constructor() {
    this.data = read();
  }

  reload() { this.data = read(); return this.data; }
  save() { write(this.data); }
  hasAch(id) { return !!this.data.ach[id]; }
  achList() { return Object.keys(this.data.ach); }
  challenge(id) { return this.data.challenge[id] || null; }
  progress() { return progressOf(this.data); }

  // 本局是否已经记录了某个图鉴条目（供未解锁渲染/提示用）
  unlocked(bucket, id) { return ((this.data[bucket] || {})[id] | 0) > 0; }

  // 结算时统一落库：图鉴、成就、挑战、生涯摘要。
  // run = { win, kills, score, time, bossKills, bossType, mapStyle,
  //         fishKinds:Set, weapons:Object, evoNames:[], itemKinds:Set, achIds:[],
  //         challengeId, endlessStage }
  record(run = {}) {
    // 未来版本档案只读保护：整笔落库跳过，绝不用空档覆盖新版本数据。
    if (isArchiveFuture()) {
      reportSaveNotice(KEY, 'future', FUTURE_TEXT);
      return {};
    }
    // 多开/连续结算：先合并磁盘上的最新档案，避免 B 实例用旧快照覆盖 A 已写入的进度
    this.data = read();
    if (isArchiveFuture()) return {};
    const d = this.data;
    const before = {};
    for (const b of Object.keys(ALLOWED)) before[b] = seenSet(d[b]);

    d.runs += 1;
    if (run.win) d.wins += 1;
    d.bestKills = Math.max(d.bestKills, run.kills | 0);
    d.bestScore = Math.max(d.bestScore, run.score | 0);
    d.bestTime = Math.max(d.bestTime, Math.round((Number(run.time) || 0) * 10) / 10);
    d.bossKills += Math.max(0, run.bossKills | 0);

    const fishAllow = new Set(FISH_ORDER);
    for (const k of run.fishKinds || []) bump(d.fish, k, fishAllow);

    const bossAllow = new Set(BOSS_ORDER);
    if (run.bossType) bump(d.bosses, run.bossType, bossAllow);

    const wAllow = new Set(ALLOWED.weapons);
    for (const id of Object.keys(run.weapons || {})) {
      if ((run.weapons[id] | 0) > 0) bump(d.weapons, id, wAllow);
    }

    const eAllow = new Set(EVO_NAMES);
    for (const name of run.evoNames || []) bump(d.evolutions, name, eAllow);

    const iAllow = new Set(ITEM_ORDER);
    for (const id of run.itemKinds || []) bump(d.items, id, iAllow);

    const mAllow = new Set(MAP_ORDER);
    if (run.mapStyle) bump(d.maps, run.mapStyle, mAllow);

    for (const id of run.achIds || []) {
      if (typeof id !== 'string' || !id) continue;
      if (!d.ach[id]) d.ach[id] = { at: Date.now(), run: d.runs };
    }

    if (run.challengeId) {
      const c = d.challenge[run.challengeId] || { clears: 0, runs: 0, bestTime: 0, bestKills: 0 };
      c.runs += 1;
      if (run.win) c.clears += 1;
      c.bestTime = Math.max(c.bestTime, Math.round((Number(run.time) || 0) * 10) / 10);
      c.bestKills = Math.max(c.bestKills, run.kills | 0);
      d.challenge[run.challengeId] = c;
    }

    // P18-B5：本船熟练度经验（只认合法船型；累计经验决定等级）
    let masteryGain = null;
    if (typeof run.shipId === 'string' && SHIP_IDS.includes(run.shipId)) {
      const before = d.mastery[run.shipId] | 0;
      const gain = Math.max(0, Math.round(Number(run.masteryXp) || runMasteryXp(run)));
      const after = Math.min(999999, before + gain);
      d.mastery[run.shipId] = after;
      masteryGain = {
        shipId: run.shipId, before, after, gain,
        levelBefore: masteryLevelForXp(run.shipId, before),
        levelAfter: masteryLevelForXp(run.shipId, after),
      };
    }
    // 潮汐难度通关计数（每图 3 档；只在胜利撤离时记）与契约累计
    if (run.win && typeof run.mapStyle === 'string' && MAP_ORDER.includes(run.mapStyle)) {
      const tier = Math.max(0, Math.min(2, run.tideTier | 0));
      const arr = Array.isArray(d.tide[run.mapStyle]) ? d.tide[run.mapStyle] : [0, 0, 0];
      arr[tier] = clampCount((arr[tier] | 0) + 1);
      d.tide[run.mapStyle] = arr;
    }
    const contractsDone = Math.max(0, run.contractsDone | 0);
    if (contractsDone > 0) d.contracts = clampCount(d.contracts + contractsDone);

    d.updatedAt = Date.now();
    write(d);

    const gained = {};
    for (const b of Object.keys(ALLOWED)) {
      const now = seenSet(d[b]);
      gained[b] = [...now].filter((k) => !before[b].has(k));
    }
    if (masteryGain) gained.mastery = masteryGain;
    return gained;
  }

  // 只读查询：某船熟练经验 / 状态
  masteryXp(shipId) { return this.data.mastery[shipId] | 0; }
  masteryLevel(shipId) { return masteryLevelForXp(shipId, this.masteryXp(shipId)); }
  tideClears(mapStyle, tier) {
    const a = this.data.tide[mapStyle];
    if (!Array.isArray(a)) return 0;
    return a[Math.max(0, Math.min(2, tier | 0))] | 0;
  }

  // 终局第二/三层独立落库：不碰普通局的 runs/wins/生涯最高，只写 endgame 档案与成就。
  // run = { win, kills, score, time, bossKills, achIds }
  recordEndgame(layer = 2, run = {}) {
    if (isArchiveFuture()) {
      reportSaveNotice(KEY, 'future', FUTURE_TEXT);
      return {};
    }
    this.data = read();
    if (isArchiveFuture()) return {};
    const d = this.data;
    if (!d.endgame || typeof d.endgame !== 'object') d.endgame = blankEndgame();
    const key = layer >= 3 ? 'eye' : 'abyss';
    const rec = d.endgame[key] || { runs: 0, clears: 0, bestScore: 0, bestTime: 0, bestKills: 0 };
    rec.runs = clampCount((rec.runs | 0) + 1);
    if (run.win) rec.clears = Math.min(rec.runs, clampCount((rec.clears | 0) + 1));
    rec.bestScore = Math.max(clampCount(rec.bestScore), clampCount(run.score));
    rec.bestTime = Math.max(
      Math.max(0, Math.min(99999, Number(rec.bestTime) || 0)),
      Math.max(0, Math.min(99999, Math.round((Number(run.time) || 0) * 10) / 10)),
    );
    rec.bestKills = Math.max(clampCount(rec.bestKills), clampCount(run.kills));
    d.endgame[key] = rec;
    if (key === 'abyss' && run.win) d.endgame.eyeUnlocked = true;

    // 成就与其它档案一样由结算统一落库，避免重复解锁
    for (const id of run.achIds || []) {
      if (typeof id !== 'string' || !id) continue;
      if (!d.ach[id]) d.ach[id] = { at: Date.now(), run: d.runs | 0 };
    }
    d.updatedAt = Date.now();
    write(d);
    return { layer: layer >= 3 ? 3 : 2, record: { ...rec } };
  }

  endgameRecord(layer = 2) {
    const eg = this.data && this.data.endgame;
    if (!eg) return null;
    return (layer >= 3 ? eg.eye : eg.abyss) || null;
  }
}
