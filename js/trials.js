// P18-B1：海王试炼（Boss Rush）＋ 每日潮汐（Daily Tide）规则与状态
// 约束：不新增货币；奖励只用既有遗物/图鉴；不改全局难度曲线（只在模式内叠加倍率）。
import { CONFIG } from './config.js';

const KEY = 'nuchaogufan_tide_v1';
const SAVE_VERSION = 1;
const KEEP_DAYS = 60;

export const BOSS_RUSH = {
  id: 'boss_rush',
  name: '海王试炼',
  desc: '五王连战 · 斩后三选一强化 · 本地评级',
  difficulty: '试炼',
  order: ['reef', 'ice', 'village', 'graveyard', 'trench'],
  orderNames: ['珊瑚礁母', '冰海巨鲸', '焚村海妖', '沉船缝合怪', '裂谷之喉'],
  heal: 0.30,          // 每斩一王回复 30% 最大船体
  openPicks: 1,        // 开战整备：P21-01 v1.1 起与主线一致，三选一只拿 1 张
  nodePicks: 1,        // 斩王节点：三选一强化（选 1 张卡，P21-01 单选口径）
  perBossRelics: 20,   // 每斩一王：20 遗物
  winRelics: 40,       // 五王全斩：额外 40 遗物
  perBossScore: 800,   // 每斩一王：800 分
  winScore: 1000,      // 五王全斩：1000 分
  rules: [
    '五王按序连战：珊瑚礁母 → 冰海巨鲸 → 焚村海妖 → 沉船缝合怪 → 裂谷之喉',
    '每斩一王：回复 30% 船体并在三选一强化/改造中选 1 项',
    '无道具、无撤离倒计时；船体耗尽或海王遁走即试炼中断',
    '按击破数、用时、余血、进化评 S/A/B/C；最佳记录保存在本地',
  ],
  rulesShort: '五王连战 · 斩后回血并三选一强化 · 本地分数/评级',
};

export const DAILY_TIDE = {
  id: 'daily_tide',
  name: '每日潮汐',
  desc: '今日固定种子 · 同潮竞速',
  difficulty: '每日',
};

// 每日契约池：同一天所有玩家抽到同一套（由日期哈希决定，不读存档/不读网络）
const CONTRACT_POOL = [
  { id: 'surge', name: '怒潮', desc: '敌群刷新 +12%', spawnMul: 1.12 },
  { id: 'swift', name: '疾流', desc: '敌群移速 +6%', speedMul: 1.06 },
  { id: 'brutal', name: '重浪', desc: '敌群伤害 +10%', dmgMul: 1.10 },
  { id: 'greed', name: '丰潮', desc: '遗物 +20% · 刷新 +6%', spawnMul: 1.06, relicMul: 1.20 },
  { id: 'calm', name: '静潮', desc: '开局多选 1 张 · 伤害 +5%', dmgMul: 1.05, bonusPicks: 1 },
  { id: 'dense', name: '密雾', desc: '同屏上限 +12% · 移速 +4%', capMul: 1.12, speedMul: 1.04 },
];

function pad2(n) { return String(n).padStart(2, '0'); }

// 测试/复现用的日期覆盖：globalThis.__TIDE_DAY = 'YYYYMMDD'（不进启动参数，避免线上被改）
export function tideDayKey(date = new Date()) {
  try {
    const forced = globalThis && globalThis.__TIDE_DAY;
    if (typeof forced === 'string' && /^\d{8}$/.test(forced)) return forced;
  } catch (e) { /* ignore */ }
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
}

export function tideSeed(date = new Date()) {
  return tideDayKey(date);
}

function dayHash(day) {
  let h = 2166136261;
  const s = String(day || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// 当日固定计划：种子 + 2 条契约 + 1 个精英词缀（全部由日期确定）
export function dailyTidePlan(day = tideDayKey()) {
  const d = /^\d{8}$/.test(String(day)) ? String(day) : tideDayKey();
  const h = dayHash(d);
  const n = CONTRACT_POOL.length;
  const i1 = h % n;
  const i2 = (i1 + 1 + (Math.floor(h / n) % (n - 1))) % n;
  const contracts = i1 === i2 ? [CONTRACT_POOL[i1]] : [CONTRACT_POOL[i1], CONTRACT_POOL[i2]];
  const affixes = Object.keys((CONFIG.fish && CONFIG.fish.affixes) || {});
  const affix = affixes.length ? affixes[h % affixes.length] : null;
  const affixMeta = affix ? CONFIG.fish.affixes[affix] : null;
  let spawnMul = 1, capMul = 1, speedMul = 1, dmgMul = 1, relicMul = 1, bonusPicks = 0;
  for (const c of contracts) {
    spawnMul *= c.spawnMul || 1;
    capMul *= c.capMul || 1;
    speedMul *= c.speedMul || 1;
    dmgMul *= c.dmgMul || 1;
    relicMul *= c.relicMul || 1;
    bonusPicks += c.bonusPicks || 0;
  }
  return {
    day: d,
    seed: d,
    contracts,
    contractNames: contracts.map((c) => c.name),
    contractText: contracts.map((c) => `${c.name}（${c.desc}）`).join(' · '),
    affix,
    affixName: affixMeta ? affixMeta.name : '无',
    spawnMul, capMul, speedMul, dmgMul, relicMul, bonusPicks,
  };
}

// ── 每日潮汐记录：每个日期只记当日首次完整结果，重玩不计奖励（防改时间刷奖励） ──
function parseStored(raw) {
  let v = raw;
  for (let i = 0; i < 2 && typeof v === 'string'; i++) {
    if (!v) return null;
    try { v = JSON.parse(v); } catch (e) { return null; }
  }
  return v && typeof v === 'object' ? v : null;
}

function blank() {
  return { v: SAVE_VERSION, days: {}, updatedAt: 0 };
}

function loadState() {
  try {
    const raw = tt.getStorageSync(KEY);
    const d = parseStored(raw);
    if (!d || typeof d !== 'object' || (d.v | 0) > SAVE_VERSION) return blank();
    const days = {};
    if (d.days && typeof d.days === 'object') {
      for (const k of Object.keys(d.days)) {
        if (!/^\d{8}$/.test(k)) continue;
        const r = d.days[k];
        if (!r || typeof r !== 'object') continue;
        const first = r.first && typeof r.first === 'object' ? r.first : null;
        days[k] = {
          day: k,
          seed: String(r.seed || k).slice(0, 16),
          attempts: Math.max(1, Math.min(999, r.attempts | 0)),
          first: first ? {
            win: !!first.win, score: Math.max(0, first.score | 0),
            time: Math.max(0, Number(first.time) || 0),
            relics: Math.max(0, first.relics | 0),
            bossKills: Math.max(0, first.bossKills | 0),
            at: Math.max(0, first.at | 0),
          } : null,
          best: r.best && typeof r.best === 'object' ? {
            score: Math.max(0, r.best.score | 0),
            time: Math.max(0, Number(r.best.time) || 0),
          } : null,
        };
      }
    }
    return { v: SAVE_VERSION, days, updatedAt: Math.max(0, d.updatedAt | 0) };
  } catch (e) {
    return blank();
  }
}

function saveState(st) {
  try {
    // 只保留最近 KEEP_DAYS 天，避免存档无限增长
    const keys = Object.keys(st.days).sort();
    while (keys.length > KEEP_DAYS) {
      const k = keys.shift();
      delete st.days[k];
    }
    st.updatedAt = Date.now();
    tt.setStorageSync(KEY, JSON.stringify(st));
  } catch (e) { /* 存储失败不影响本局 */ }
}

export function tideHasDay(day = tideDayKey()) {
  const st = loadState();
  const r = st.days[day];
  return !!(r && r.first);
}

// 今日入口展示：种子、已挑战状态、今日首次结果、最佳
export function tideTodaySummary(day = tideDayKey()) {
  const plan = dailyTidePlan(day);
  const st = loadState();
  const rec = st.days[day] || null;
  return {
    day,
    seed: plan.seed,
    plan,
    challenged: !!(rec && rec.first),
    first: rec && rec.first ? rec.first : null,
    attempts: rec ? rec.attempts : 0,
    best: rec && rec.best ? rec.best : (rec && rec.first ? { score: rec.first.score, time: rec.first.time } : null),
  };
}

// 记录一次完整结果：同一天只写第一次结果，后续只累计次数/刷新最佳（不改首次结果）
export function recordTideResult(res) {
  const day = String(res && res.day || tideDayKey());
  if (!/^\d{8}$/.test(day)) return null;
  const st = loadState();
  const rec = st.days[day] || { day, seed: day, attempts: 0, first: null, best: null };
  const first = !rec.first;
  if (first) {
    rec.first = {
      win: !!res.win,
      score: Math.max(0, Math.round(res.score || 0)),
      time: Math.max(0, Number(res.time) || 0),
      relics: Math.max(0, res.relics | 0),
      bossKills: Math.max(0, res.bossKills | 0),
      at: Date.now(),
    };
  }
  rec.attempts += 1;
  const score = Math.max(0, Math.round(res.score || 0));
  if (!rec.best || score > rec.best.score) {
    rec.best = { score, time: Math.max(0, Number(res.time) || 0) };
  }
  st.days[day] = rec;
  saveState(st);
  return { first, rec };
}

// ── P21-09：海王试炼本地成绩 / 评级 / Boss 阶段读取 ─────────────────
// 本地存储（不依赖服务器、不加货币）：记录最佳分数/评级/击破数与每王二阶段经历。
const BR_KEY = 'nuchaogufan_bossrush_v1';
const BR_VERSION = 1;
const GRADE_RANK = { S: 4, A: 3, B: 2, C: 1 };

function brBlank() {
  return { v: BR_VERSION, runs: 0, wins: 0, bestScore: 0, bestGrade: '', bestCleared: 0, bestTime: 0, bestHpPct: 0, perBoss: {}, last: null, updatedAt: 0 };
}

function brLoad() {
  try {
    const d = parseStored(tt.getStorageSync(BR_KEY));
    if (!d || typeof d !== 'object' || (d.v | 0) > BR_VERSION) return brBlank();
    const perBoss = {};
    if (d.perBoss && typeof d.perBoss === 'object') {
      for (const k of BOSS_RUSH.order) {
        const r = d.perBoss[k];
        if (r && typeof r === 'object') {
          perBoss[k] = {
            clears: Math.max(0, r.clears | 0),
            phase2: Math.max(0, r.phase2 | 0),
            bestTime: Math.max(0, Number(r.bestTime) || 0),
          };
        }
      }
    }
    return {
      v: BR_VERSION,
      runs: Math.max(0, d.runs | 0),
      wins: Math.max(0, d.wins | 0),
      bestScore: Math.max(0, d.bestScore | 0),
      bestGrade: typeof d.bestGrade === 'string' ? d.bestGrade : '',
      bestCleared: Math.max(0, d.bestCleared | 0),
      bestTime: Math.max(0, Number(d.bestTime) || 0),
      bestHpPct: Math.max(0, Math.min(100, Math.round(Number(d.bestHpPct) || 0))),
      perBoss,
      last: d.last && typeof d.last === 'object' ? d.last : null,
      updatedAt: Math.max(0, d.updatedAt | 0),
    };
  } catch (e) { return brBlank(); }
}

function brSave(st) {
  try {
    st.updatedAt = Date.now();
    tt.setStorageSync(BR_KEY, JSON.stringify(st));
  } catch (e) { /* 存储失败不影响本局 */ }
}

export function bossRushSummary() {
  return brLoad();
}

// 评级：S/A/B/C（通关与未通关都可评；失败最高 C；S 需通关且快/稳/有构筑）
export function bossRushGrade(res = {}) {
  const total = Math.max(1, res.total | 0 || BOSS_RUSH.order.length);
  const cleared = Math.max(0, Math.min(total, res.cleared | 0));
  const win = !!res.win;
  const time = Math.max(0, Number(res.time) || 0);
  const hpPct = Math.max(0, Math.min(1, Number(res.hpPct) || 0));
  const evo = Math.max(0, res.evolutions | 0);
  let pts = cleared * 0.75;
  if (win) {
    pts += 1.0;
    if (time <= 75) pts += 1.5;
    else if (time <= 100) pts += 1.0;
    else if (time <= 130) pts += 0.5;
    if (hpPct >= 0.7) pts += 1.0;
    else if (hpPct >= 0.4) pts += 0.5;
  }
  pts += Math.min(2, evo) * 0.5;
  let grade = 'C';
  if (win && pts >= 7.5) grade = 'S';
  else if (pts >= 5.5) grade = 'A';
  else if (pts >= 4.0) grade = 'B';
  const reasons = [];
  if (win) {
    reasons.push(time <= 100 ? `用时 ${time.toFixed(1)}s（≤100s）` : `用时 ${time.toFixed(1)}s`);
    reasons.push(`余血 ${Math.round(hpPct * 100)}%`);
    reasons.push(`进化 ${evo} 个`);
  } else {
    reasons.push(`击破 ${cleared}/${total} 王`);
    reasons.push(`进化 ${evo} 个`);
  }
  return { grade, points: Math.round(pts * 10) / 10, reasons };
}

export function recordBossRushResult(res = {}) {
  if (!res || !res.total) return null;
  const st = brLoad();
  const win = !!res.win;
  const cleared = Math.max(0, Math.min(res.total | 0, res.cleared | 0));
  const score = Math.max(0, Math.round(res.score || 0));
  const grade = String(res.grade || 'C');
  const time = Math.max(0, Number(res.time) || 0);
  const hpPct = Math.max(0, Math.min(100, Math.round(Number(res.hpPct) || 0)));
  st.runs += 1;
  if (win) st.wins += 1;
  st.bestCleared = Math.max(st.bestCleared, cleared);
  if (win && (st.bestTime <= 0 || time < st.bestTime)) st.bestTime = Math.round(time * 10) / 10;
  const betterGrade = (GRADE_RANK[grade] || 0) > (GRADE_RANK[st.bestGrade] || 0);
  if (score > st.bestScore || (score === st.bestScore && betterGrade)) {
    st.bestScore = score;
    st.bestGrade = grade;
    st.bestHpPct = hpPct;
  }
  if (!st.bestGrade || betterGrade) st.bestGrade = grade;
  const p2 = res.phase2ByBoss && typeof res.phase2ByBoss === 'object' ? res.phase2ByBoss : {};
  for (let i = 0; i < BOSS_RUSH.order.length; i++) {
    const key = BOSS_RUSH.order[i];
    if (!st.perBoss[key]) st.perBoss[key] = { clears: 0, phase2: 0, bestTime: 0 };
    const rec = st.perBoss[key];
    if (i < cleared) {
      rec.clears += 1;
      const bt = Number(res.bossTimes && res.bossTimes[key]) || 0;
      if (bt > 0 && (rec.bestTime <= 0 || bt < rec.bestTime)) rec.bestTime = Math.round(bt * 10) / 10;
    }
    if (p2[key]) rec.phase2 += 1;
  }
  st.last = { win, cleared, score, grade, time: Math.round(time * 10) / 10, hpPct, at: Date.now() };
  brSave(st);
  return st;
}

// P21-07 接口：只读 Boss 的阶段状态，不修改 Boss 文件。
// 兼容约定：boss.phase / boss.phaseIndex / boss.stage（数值）；退化读 enraged / tide（二阶段标记）。
export function readBossPhase(boss) {
  if (!boss) return { phase: 1, phaseName: '', enraged: false, tide: false, state: 'idle', move: null, cycle: 0, tideReason: '' };
  let phase = 1;
  if (typeof boss.phase === 'number' && Number.isFinite(boss.phase)) phase = boss.phase >= 2 ? 2 : 1;
  else if (typeof boss.phaseIndex === 'number' && Number.isFinite(boss.phaseIndex)) phase = boss.phaseIndex >= 2 ? 2 : 1;
  else if (typeof boss.stage === 'number' && Number.isFinite(boss.stage)) phase = boss.stage >= 2 ? 2 : 1;
  else if (boss.tide || boss.enraged) phase = 2;
  if (boss.tide || boss.enraged) phase = Math.max(phase, 2);
  const move = boss.attack || boss.curMove || boss.move || null;
  return {
    phase,
    phaseName: phase >= 2 ? ((boss.def && boss.def.tide && boss.def.tide.name) || '狂潮相位') : '第一阶段',
    enraged: !!boss.enraged,
    tide: !!boss.tide,
    state: boss.state || 'idle',
    move: move ? String(move) : null,
    cycle: Math.max(0, boss.cycleIdx | 0),
    tideReason: boss.tideReason || '',
  };
}

// ── 模式插件：只改本模式内节奏，不碰全局配置 ──
export class BossRushMode {
  constructor(base) {
    this.base = base;
    this.id = BOSS_RUSH.id;
    this.name = BOSS_RUSH.name;
    this.noMapEvents = true;
    this.noRunEvents = true;
    this.noShark = true;
    this.noAttrition = true;
    this.noEvac = true;
    this.noTimeout = true;
    this.noBiome = true;
    this.noLeaderboard = true;
  }

  spawns(map) { return this.base.spawns(map); }
  // 试炼场只保留少量伴随鱼群：武器/构筑有目标、击杀给经验，但压力远低于普通局
  tunePhase(phase) {
    const b = this.base.tunePhase(phase);
    return {
      spawnRate: b.spawnRate * 0.55,
      cap: Math.max(4, Math.min(10, Math.round(b.cap * 0.5))),
      speedMul: b.speedMul,
      dmgMul: b.dmgMul,
    };
  }
  beforeUpdate(dt, game) { this.base.beforeUpdate(dt, game); }
  syncWrecks(game) { this.base.syncWrecks(game); }
  cameraTarget(game) { return this.base.cameraTarget(game); }
  isDefeated(game) { return this.base.isDefeated(game); }
  timeoutAt() { return null; }
  renderWorld(ctx, game) { this.base.renderWorld(ctx, game); }
  renderUI(game) { this.base.renderUI(game); }
  onEvent(e, game) { if (game && game._b1OnEvent) game._b1OnEvent(e); }
}

export class DailyTideMode {
  constructor(base, plan) {
    this.base = base;
    this.plan = plan;
    this.id = DAILY_TIDE.id;
    this.name = DAILY_TIDE.name;
    this.noLeaderboard = true;
  }

  spawns(map) { return this.base.spawns(map); }

  tunePhase(phase) {
    const b = this.base.tunePhase(phase);
    const p = this.plan || {};
    return {
      spawnRate: b.spawnRate * (p.spawnMul || 1),
      cap: Math.max(6, Math.round(b.cap * (p.capMul || 1))),
      speedMul: b.speedMul * (p.speedMul || 1),
      dmgMul: b.dmgMul * (p.dmgMul || 1),
    };
  }

  beforeUpdate(dt, game) { this.base.beforeUpdate(dt, game); }
  syncWrecks(game) { this.base.syncWrecks(game); }
  cameraTarget(game) { return this.base.cameraTarget(game); }
  isDefeated(game) { return this.base.isDefeated(game); }
  renderWorld(ctx, game) { this.base.renderWorld(ctx, game); }
  renderUI(game) { this.base.renderUI(game); }
  onEvent(e, game) { if (game && game._b1OnEvent) game._b1OnEvent(e); }
}
