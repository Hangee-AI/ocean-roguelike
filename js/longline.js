// 长线内容接入层：用 Game 子类挂载图鉴/成就/挑战/无尽，不直接改 game.js 与界面文件。
// 说明：menu.js / hud.js / result.js 正由另一条线修改，这里只调用它们已有的公开方法
// （hud.onEvent / result.flashNotice / menu.modes 数据），不覆盖它们的渲染与布局。
import { Game } from './game.js';
import { CONFIG } from './config.js';
import { Archive } from './archive.js';
import { Career } from './career.js';
import { evaluate, namesOf } from './achievements.js';
import { CHALLENGES, CHALLENGE_ORDER, challengeOfMode, ChallengeMode } from './challenges.js';
import { ENDLESS, EndlessMode } from './endless.js';
import { BiomeBoss } from './biomeBoss.js';
import { BIOME_BOSSES } from './content.js';
import { mulberry32, hashSeed } from './rng.js';
import {
  BOSS_RUSH, DAILY_TIDE, BossRushMode, DailyTideMode,
  dailyTidePlan, tideDayKey, tideSeed, tideTodaySummary, tideHasDay, recordTideResult,
} from './trials.js';
import { runMasteryXp, masteryLevelForXp, masteryState, shipMasteryDef } from './mastery.js';
import { tideMods, tideRewardText } from './tide.js';
import { ContractBoard } from './contracts.js';

// 结算页待落库快照：App 在结算页被系统杀掉时，下次启动补记，避免成绩丢失。
// 落库前先删 key（至多一次），保证不会重复结算。
const PENDING_KEY = 'nuchaogufan_pending_v1';
const PENDING_CLAIM_KEY = 'nuchaogufan_pending_claim_v1';
const PENDING_VERSION = 1;

function parseStored(raw) {
  let v = raw;
  for (let i = 0; i < 2 && typeof v === 'string'; i++) {
    if (!v) return null;
    try { v = JSON.parse(v); } catch (e) { return null; }
  }
  return v && typeof v === 'object' ? v : null;
}

function savePending(data) {
  try { tt.setStorageSync(PENDING_KEY, JSON.stringify(data)); } catch (e) { /* 存储失败不阻断结算 */ }
}

function takePending() {
  try {
    const data = parseStored(tt.getStorageSync(PENDING_KEY));
    tt.removeStorageSync(PENDING_KEY);
    return data;
  } catch (e) { return null; }
}

function clearPending() {
  try { tt.removeStorageSync(PENDING_KEY); } catch (e) { /* 忽略 */ }
}

// 认领标记：防止“结算页被另一个实例补结算”后，原实例再次落库导致重复结算
function markClaim(id) {
  if (!id) return;
  try { tt.setStorageSync(PENDING_CLAIM_KEY, JSON.stringify({ id, at: Date.now() })); } catch (e) { /* 忽略 */ }
}

function readClaim() {
  try {
    const v = parseStored(tt.getStorageSync(PENDING_CLAIM_KEY));
    return v && typeof v.id === 'string' ? v.id : '';
  } catch (e) { return ''; }
}

export class LonglineGame extends Game {
  constructor(canvas, systemInfo) {
    super(canvas, systemInfo);
    this.archive = new Archive();
    // 供界面线读取的只读入口：图鉴/成就/进度都从这里取，避免再开一份存档
    this.longline = { archive: this.archive, version: 1 };
    this._llRun = null;
    this._llPending = null;
    this._pendingId = null;
    this._llNoItems = false;
    this._llChallenge = null;
    this._llEndless = { limit: ENDLESS.baseDuration, stage: 0 };
    this._b1 = null;
    this._installModes();
    this._recoverPending();
    // 启动自愈：career 只是 archive 的派生视图，若上次结算有过写失败/漂移，这里以 archive 重算。
    try { Career.reconcile(); } catch (e) { /* 自愈失败不阻断启动 */ }
    this._syncSaveNotices();
  }

  // 启动补结算：上一次在结算页退出/被杀时留下的快照，按至多一次补记
  _recoverPending() {
    const d = takePending();
    if (!d || d.v !== PENDING_VERSION || !d.pending) return;
    // 先认领：若原实例还活着并尝试结算，会看到该标记而跳过，避免同一局记两次
    markClaim(typeof d.id === 'string' ? d.id : '');
    const p = d.pending;
    try {
      const relics = Math.max(0, Math.min(999999, p.relics | 0));
      if (relics) this.meta.addRelics(relics);
      Career.record({
        win: !!p.win, kills: p.kills | 0, score: p.score | 0,
        time: Number(p.time) || 0, causeKey: p.causeKey || 'unknown',
        bossKills: p.bossKills | 0, comboBest: p.comboBest | 0,
        dpsPeak: Number(p.dpsPeak) || 0,
      });
      const run = d.run && typeof d.run === 'object' ? d.run : null;
      if (run) {
        const fishKinds = new Set(Array.isArray(run.fishKinds) ? run.fishKinds : []);
        const itemKinds = new Set(Array.isArray(run.itemKinds) ? run.itemKinds : []);
        this.archive.record({
          win: !!run.win, kills: run.kills | 0, score: run.score | 0,
          time: Number(run.time) || 0, bossKills: run.bossKills | 0,
          bossType: run.bossType || null, mapStyle: run.mapStyle || '',
          fishKinds, weapons: run.weapons || {},
          evoNames: Array.isArray(run.evoNames) ? run.evoNames : [],
          itemKinds, itemsUsed: run.itemsUsed | 0,
          evolutions: run.evolutions | 0, endless: !!run.endless,
          achIds: Array.isArray(run.achIds) ? run.achIds : [],
          challengeId: run.challengeId || null,
          shipId: run.shipId || '',
          tideTier: run.tideTier | 0,
          contractsDone: run.contractsDone | 0,
          masteryXp: run.masteryXp | 0,
        });
        // 结算页通常负责解锁武器/进化图鉴；补结算路径也要补上
        Career.markSeen(run.weapons || {}, Array.isArray(run.evoNames) ? run.evoNames : []);
      } else {
        // 双人/联机快照没有长线 run：只补 archive 的生涯摘要，保持与 career 同源
        this.archive.record({
          win: !!p.win, kills: p.kills | 0, score: p.score | 0,
          time: Number(p.time) || 0, bossKills: p.bossKills | 0,
        });
      }
      if (d.solo && !(run && run.b1)) {
        this.lb.submit(d.seed || this.seed, {
          score: p.score | 0, kills: p.kills | 0,
          level: p.level | 0, time: Number(p.time) || 0,
        });
      }
      if (run && run.b1 === 'daily_tide' && run.tide) {
        try { recordTideResult(run.tide); } catch (e) { /* 补记失败不影响启动 */ }
      }
      // 菜单在 super() 里已加载过旧档，补结算后同步刷新首页生涯/图鉴数据
      if (this.menu) {
        try { this.menu.career = Career.load(); } catch (e) { /* 忽略 */ }
        try { if (this.menu.archive) this.menu.archive.reload(); } catch (e) { /* 忽略 */ }
      }
    } catch (e) { /* 补结算失败不阻断启动 */ }
  }

  // 模式选择器直接读 menu.modes：追加即可被现有 chip 循环选中，无需改界面布局。
  _installModes() {
    const modes = this.menu && this.menu.modes;
    if (!Array.isArray(modes)) return;
    const add = (m) => { if (!modes.some((x) => x.id === m.id)) modes.push(m); };
    add({ id: BOSS_RUSH.id, name: BOSS_RUSH.name, desc: BOSS_RUSH.desc, locked: false, icon: 'mode_boss_rush', difficulty: BOSS_RUSH.difficulty });
    add({ id: DAILY_TIDE.id, name: DAILY_TIDE.name, desc: DAILY_TIDE.desc, locked: false, icon: 'mode_daily_tide', difficulty: DAILY_TIDE.difficulty });
    add({ id: ENDLESS.id, name: ENDLESS.name, desc: ENDLESS.desc, locked: false, icon: 'mode_endless', cover: 'coverEndless', difficulty: '进阶' });
    for (const key of CHALLENGE_ORDER) {
      const c = CHALLENGES[key];
      add({
        id: c.id, name: c.name, desc: c.desc, locked: false,
        icon: key === 'bare_hull' ? 'mode_bare_hull' : 'mode_no_supply',
        cover: key === 'bare_hull' ? 'coverBareHull' : 'coverNoSupply',
        difficulty: key === 'bare_hull' ? '极难' : '困难',
      });
    }
    if (this.menu) {
      this.menu.trials = {
        dailyTide: () => tideTodaySummary(),
        bossRush: BOSS_RUSH,
        dailyInfo: DAILY_TIDE,
      };
    }
  }

  // 每日潮汐：开跑前强制用当日种子重烘（通常首启种子就是当天，不会触发重烘）
  startRun() {
    const id = this._modeId();
    if (id === DAILY_TIDE.id) {
      const seed = tideSeed();
      if (this.seed !== seed) {
        this.seed = seed;
        if (this._worldReady || this._bake) {
          this._worldReady = false;
          this._bake = null;
          this._initWorld();
          this._worldReady = true;
        }
      }
    }
    super.startRun();
  }

  _modeId() {
    const m = this.menu && this.menu.modes && this.menu.modes[this.menu.selectedMode];
    return (m && m.id) || 'solo';
  }

  _banner(text, color = '#ffd98e', long = false) {
    if (!this.hud || !this.hud.onEvent) return;
    this.hud.onEvent({ type: 'banner', text, color, long });
  }

  // 每局新建 HUD：挂一个只读事件观察器，把击杀种类/BOSS 记进本局摘要。
  _hookHud() {
    if (!this.hud || this.hud._llHook) return;
    const orig = this.hud.onEvent.bind(this.hud);
    this.hud._llHook = orig;
    this.hud.onEvent = (e) => {
      try {
        const run = this._llRun;
        if (run && e) {
          if (e.type === 'kill' && e.kind) run.fishKinds.add(e.kind);
          if (e.type === 'bossKill') run.bossType = (this.boss && this.boss.type) || 'beast';
        }
      } catch (err) { /* 观察失败不影响 HUD */ }
      return orig(e);
    };
  }

  // P18-B5：本船熟练度等级（读 archive；老档无字段时恒 1 级，规则零回退）
  _shipMasteryLevel(shipId) {
    try { return this.archive && this.archive.masteryLevel ? this.archive.masteryLevel(shipId) : 1; }
    catch (e) { return 1; }
  }

  // P18-B5：当前海图/潮位的难度配置；非世界启航（菜单直开模式）返回 null 保持原样
  _getTideMods() {
    if (!this._worldRegion) return null;
    const style = (this.mapGen && this.mapGen.map && this.mapGen.map.styleId) || this._worldStyle || 'lagoon';
    return tideMods(style, this._worldTide | 0);
  }

  _makeContracts() {
    if (!this._worldRegion || !this._tideMods) return null;
    const map = this.mapGen && this.mapGen.map;
    if (!map) return null;
    return new ContractBoard(map, this.seed, this._tideMods, { force: !!this._forceContract });
  }

  _resetRun() {
    const id = this._modeId();
    super._resetRun();
    const base = this.mode; // createMode 对未知 id 返回 SoloMode，正好作为组合底座
    this._llRun = {
      itemsUsed: 0,
      itemKinds: new Set(),
      itemUsedKinds: new Set(),
      evolutions: 0,
      fishKinds: new Set(),
      bossType: null,
      contracts: this.contracts ? this.contracts.done : 0,
      mapStyle: (this.mapGen && this.mapGen.map && this.mapGen.map.styleId) || '',
    };
    this._llPending = null;
    this._pendingId = null;
    this._llNoItems = false;
    this._llChallenge = null;
    this._b1 = null;
    const ch = challengeOfMode(id);
    if (id === BOSS_RUSH.id) {
      this.mode = new BossRushMode(base);
      this._b1 = {
        id: 'boss_rush', order: BOSS_RUSH.order.slice(), round: 0, cleared: 0,
        phase: 'intro', t: 0, spawnDelay: 0, introOpened: false,
        winT: 0, win: false, failReason: null,
      };
      this._llNoItems = true;
      if (Array.isArray(this.itemNodes)) this.itemNodes.length = 0;
      if (this.mapGen && this.mapGen.map) this.mapGen.map.itemNodes = this.itemNodes;
      // 独立规则：轻量伴随鱼群（武器有目标/击杀给经验）＋不刷道具波/地图事件/鲨鱼/腐蚀/风暴缩圈/3:00 撤离
      if (this.fishSchool) {
        if (Array.isArray(this.fishSchool.fishes) && this.fishSchool.fishes.length > 8) {
          this.fishSchool.fishes.length = 8;
        }
      }
      this._openingCard = true;
      this._bossWarned = true;
      // 预置第一王骨架（不激活），等开场整备后开场即战
      this._prepareRushBoss(0);
      // 试炼独立规则：跳过海图引入/新手护航
      this._cine = null;
      this.onboarding.active = false;
      this.onboarding.novice = false;
      this._runTips = [];
      if (this.hud) this.hud.intro = null;
      this._banner('海王试炼 · 五王连战｜每斩一王回复 30% 船体并选 1 张卡；失败可重来', '#ffd98e', true);
    } else if (id === DAILY_TIDE.id) {
      const plan = dailyTidePlan(tideDayKey());
      this.mode = new DailyTideMode(base, plan);
      this._b1 = { id: 'daily_tide', day: plan.day, plan, firstRun: null, win: false };
      if (this.fishSchool) this.fishSchool.affixOverride = plan.affix;
      if (plan.bonusPicks > 0) {
        for (const p of this.players) if (p && !p.wreck) p.pendingLevels += plan.bonusPicks;
      }
      if (this.boss) this.boss.trial = true;
      this._cine = null;
      this.onboarding.active = false;
      this.onboarding.novice = false;
      this._runTips = [];
      if (this.hud) this.hud.intro = null;
      this._banner(`每日潮汐 · 今日种子 ${plan.seed}｜词缀「${plan.affixName}」｜契约 ${plan.contractText}`, '#8fd6e8', true);
    } else if (id === ENDLESS.id) {
      this.mode = new EndlessMode(base);
      this._llEndless = { limit: ENDLESS.baseDuration, stage: 0 };
      this._banner('无尽航行 · 3:00 后继续，海况逐段恶化', '#ffb08a', true);
    } else if (ch) {
      this.mode = new ChallengeMode(base, ch);
      this._llChallenge = ch;
      if (ch.noItems) {
        this._llNoItems = true;
        if (Array.isArray(this.itemNodes)) this.itemNodes.length = 0;
      }
      if (ch.startHp && ch.startHp < 1) {
        for (const p of this.players) {
          if (p && p.ship) p.ship.hp = Math.max(1, p.ship.maxHp * ch.startHp);
        }
      }
      this._banner(`${ch.name} · ${ch.rule}`, '#ffd98e', true);
    }
    this._hookHud();
  }

  _hintCombo(p, kind) {
    if (kind && this._llRun) this._llRun.itemKinds.add(kind);
    return super._hintCombo(p, kind);
  }

  _updateItems(dt) {
    const before = this.players.map((p) => !!(p && p.ghost));
    super._updateItems(dt);
    if (!this._llRun) return;
    this.players.forEach((p, i) => {
      if (p && p.ghost && !before[i]) this._llRun.itemKinds.add('ghost');
    });
  }

  _useItem(p, idx = 0) {
    const before = p && Array.isArray(p.items) ? p.items.length : 0;
    const kind = p && Array.isArray(p.items) && p.items.length
      ? p.items[Math.min(Math.max(idx, 0), p.items.length - 1)] : null;
    super._useItem(p, idx);
    if (this._llRun && p && Array.isArray(p.items) && p.items.length < before) {
      this._llRun.itemsUsed += before - p.items.length;
      if (kind) this._llRun.itemUsedKinds.add(kind);
    }
  }

  _evolve(player = this.players[0], kind = 'broadside', variant = 'base') {
    const r = super._evolve(player, kind, variant);
    if (this._llRun) this._llRun.evolutions += 1;
    return r;
  }

  // 断粮航线：不刷新道具波、宝箱只给经验、精英不掉补给
  _spawnItemWave() {
    if (this._llNoItems) return;
    return super._spawnItemWave();
  }

  _chestLoot(chest) {
    if (!this._llNoItems) return super._chestLoot(chest);
    const n = this.itemNodes.length;
    super._chestLoot(chest);
    this.itemNodes.length = n; // 只保留经验球，不掉道具
  }

  _dropEliteLoot(x, y) {
    if (this._llNoItems) return;
    return super._dropEliteLoot(x, y);
  }

  hudExtra(player) {
    const ex = super.hudExtra(player);
    if (this.mode && this.mode.id === ENDLESS.id) {
      // 无尽模式没有"撤离倒计时"：HUD 改为显示距离下一段的剩余时间
      ex.evacuating = false;
      ex.remain = Math.max(0, this._llEndless.limit - this.director.time);
      ex.endless = this._llEndless.stage > 0;
      ex.endlessNext = ex.remain;
      ex.phase = this._llEndless.stage > 0 ? `无尽 ${this._llEndless.stage}` : ex.phase;
    }
    const b = this._b1;
    if (b && b.id === 'boss_rush') {
      const total = b.order.length;
      ex.evacuating = false;
      ex.phase = b.phase === 'win' ? `海王试炼 ${total}/${total}` : `海王试炼 ${Math.min(total, b.cleared + 1)}/${total}`;
      const type = b.order[Math.min(total - 1, b.cleared)];
      const def = BIOME_BOSSES[type];
      ex.b1 = {
        kind: 'boss_rush',
        hudLine: b.phase === 'win' ? '五王已斩' : `已斩 ${b.cleared}/${total} · ${def ? def.name : ''}`,
      };
      ex.endless = false;
    } else if (b && b.id === 'daily_tide' && b.plan) {
      ex.b1 = {
        kind: 'daily_tide',
        hudLine: `种子 ${b.plan.seed} · ${b.plan.contractNames.join('/')}`,
      };
    }
    if (this._tideMods && this._worldRegion && this._tideMods.tier > 0) {
      ex.phase = `${ex.phase} · ${this._tideMods.name}`;
    }
    return ex;
  }

  // ── P18-B1：海王试炼 / 每日潮汐 运行时 ──
  _prepareRushBoss(round) {
    const order = (this._b1 && this._b1.order) || BOSS_RUSH.order;
    const type = order[Math.min(order.length - 1, Math.max(0, round))];
    const boss = new BiomeBoss(
      this.mapGen.map,
      mulberry32(hashSeed(this.seed + '::boss::r' + round)),
      type,
      { trial: true }
    );
    boss.tier = this.renderTier;
    boss.active = false;
    this.boss = boss;
    this._bossSeg = null;
    this.bossKilled = false;
  }

  _spawnRushBossNow() {
    const b = this._b1;
    if (!b || b.id !== 'boss_rush') return;
    const type = b.order[Math.min(b.order.length - 1, b.round)];
    const boss = new BiomeBoss(
      this.mapGen.map,
      mulberry32(hashSeed(this.seed + '::boss::r' + b.round)),
      type,
      { trial: true }
    );
    boss.tier = this.renderTier;
    boss._events = this.events;
    const c = this.mapGen.map.center;
    boss.spawn({ x: c.x, y: c.y });
    this.boss = boss;
    this._bossSeg = null;
    this._bossWarned = true;
    b.phase = 'fight';
  }

  _b1OnEvent(e) {
    const b = this._b1;
    if (!b || b.id !== 'boss_rush') return;
    if (!e || e.type !== 'bossKill' || b.phase !== 'fight') return;
    b.cleared = Math.min(b.order.length, b.cleared + 1);
    if (b.cleared >= b.order.length) {
      b.phase = 'win';
      b.win = true;
      b.winT = 1.2;
      this._banner('五王已斩 · 海王试炼通过', '#ffd98e', true);
      return;
    }
    const p = this.players[0];
    if (p && p.ship && !p.wreck) {
      p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * BOSS_RUSH.heal);
      p.ship.poison = 0;
      p.ship.shock = 0;
      p.level += 1;
      p.nextXp = this._xpForLevel(p.level);
      p.pendingLevels += BOSS_RUSH.nodePicks;
    }
    b.phase = 'node';
    this._banner(`第 ${b.cleared} 王已斩 · 潮汐补给：船体 +${Math.round(BOSS_RUSH.heal * 100)}% · 选 1 张卡`, '#9fe8cf', true);
    if (p && p.pendingLevels > 0 && this.levelup && !this.levelup.active) {
      this._openChoices(p, { hint: '海王试炼 · 潮汐补给' });
    }
  }

  _updateB1(dt) {
    const b = this._b1;
    if (!b || this.scene !== 'game' || this.finished) return;
    if (b.id !== 'boss_rush') return;
    if (b.phase === 'intro') {
      b.t += dt;
      if (!b.introOpened && b.t >= 0.35) {
        const p = this.players[0];
        if (p && !p.wreck) {
          p.level += 1;
          p.nextXp = this._xpForLevel(p.level);
          p.pendingLevels += BOSS_RUSH.openPicks;
          if (this.levelup && !this.levelup.active) this._openChoices(p, { hint: '海王试炼 · 出征整备' });
        }
        b.introOpened = true;
      }
      if (b.introOpened && !(this.levelup && this.levelup.active)) {
        b.phase = 'spawn';
        b.spawnDelay = 0.55;
      }
    } else if (b.phase === 'spawn') {
      if (this.levelup && this.levelup.active) return;
      b.spawnDelay -= dt;
      if (b.spawnDelay <= 0) this._spawnRushBossNow();
    } else if (b.phase === 'fight') {
      if (this.boss && this.boss.done && !this.boss.killed && this.boss.state !== 'dead') {
        b.failReason = `海王「${this.boss.bossName}」遁走 · 试炼中断`;
        this._finishRun(false);
      }
    } else if (b.phase === 'node') {
      if (this.levelup && this.levelup.active) return;
      if (this.boss && this.boss.active) {
        // 缩短死亡演出，重开/进下一王更快
        if (this.boss.timer > 0.35) this.boss.timer = 0.35;
      }
      if (!this.boss || !this.boss.active) {
        b.round += 1;
        if (b.round >= b.order.length) {
          b.phase = 'win';
          b.win = true;
          b.winT = 0.6;
        } else {
          b.phase = 'spawn';
          b.spawnDelay = 0.55;
        }
      }
    } else if (b.phase === 'win') {
      b.winT -= dt;
      if (b.winT <= 0) this._finishRun(true);
    }
  }

  update(dt) {
    super.update(dt);
    this._updateB1(dt);
  }

  _captureRun() {
    const p = this.players[0] || {};
    const map = this.mapGen && this.mapGen.map;
    const itemKinds = new Set();
    if (this._llRun) {
      for (const k of this._llRun.itemKinds) itemKinds.add(k);
      for (const k of this._llRun.itemUsedKinds) itemKinds.add(k);
    }
    return {
      win: false,
      kills: this.director ? this.director.totalKills : 0,
      time: this.director ? this.director.time : 0,
      score: this._pending ? this._pending.score : 0,
      bossKills: this.bossKilled ? 1 : 0,
      bossType: this.bossKilled && this.boss ? this.boss.type : null,
      mapStyle: map ? map.styleId : '',
      fishKinds: this._llRun ? this._llRun.fishKinds : new Set(),
      weapons: p.weapons ? { ...p.weapons } : {},
      evoNames: this._evolveNames ? this._evolveNames(p) : [],
      itemKinds,
      itemsUsed: this._llRun ? this._llRun.itemsUsed : 0,
      evolutions: this._llRun ? this._llRun.evolutions : 0,
      endless: !!(this.mode && this.mode.id === ENDLESS.id),
      challengeId: this._llChallenge ? this._llChallenge.id : null,
      // P18-B5：本船 / 潮汐难度 / 契约（存档向后兼容：缺字段即默认）
      shipId: (p.ship && p.ship.shipId) || '',
      tideTier: this._worldRegion ? (this._worldTide | 0) : 0,
      contractsDone: this._llRun ? (this._llRun.contracts | 0) : 0,
      masteryMul: this._tideMods ? this._tideMods.masteryMul : 1,
    };
  }

  _finishRun(win) {
    if (this.finished) return;
    // 无尽：3:00 的"超时胜利"改为延长一段，而不是结算
    if (win && this.mode && this.mode.id === ENDLESS.id) {
      const t = this.director.time;
      if (t < this._llEndless.limit - 0.001) return; // 已经延长过，忽略每帧重复的 timeout 调用
      this._llEndless.stage += 1;
      this._llEndless.limit += ENDLESS.segment;
      this._banner(`无尽 ${this._llEndless.stage} 段 · 海况恶化，继续航行`, '#ffb08a', true);
      if (this.vfx && this.vfx.shock) this.vfx.shock(this.ship.x, this.ship.y, 220, null, 0.6);
      return;
    }
    // 联机/双人不在本长线内容范围：保持原结算，不做图鉴/成就落库
    if (this.online || this.players.length > 1) {
      super._finishRun(win);
      this._savePendingRun();
      return;
    }
    const run = this._captureRun();
    run.win = !!win;
    if (this._b1 && this._b1.id === 'boss_rush') {
      run.bossKills = this._b1.cleared | 0;
      run.b1 = 'boss_rush';
    } else if (this._b1 && this._b1.id === 'daily_tide') {
      run.b1 = 'daily_tide';
      run.tideDay = this._b1.day;
    }
    // 多开：成就判定前先合并磁盘档案，避免用旧快照漏判
    try { this.archive.reload(); } catch (e) { /* 读档失败按内存档判定 */ }
    // 熟练度经验先按「这艘船 + 潮位倍率」算好，供成就判定看升级后等级
    run.masteryXp = runMasteryXp(run);
    if (run.shipId) {
      const beforeXp = this.archive.masteryXp ? this.archive.masteryXp(run.shipId) : 0;
      run.masteryLevelBefore = masteryLevelForXp(run.shipId, beforeXp);
      run.masteryLevelAfter = masteryLevelForXp(run.shipId, beforeXp + run.masteryXp);
    }
    let achIds = [];
    try { achIds = evaluate(run, this.archive); } catch (e) { achIds = []; }
    run.achIds = achIds;
    super._finishRun(win);
    const b1 = this._b1;
    if (this._pending && b1 && b1.id === 'boss_rush') {
      const p = this._pending;
      const sc = CONFIG.meta.score;
      const totalLevels = this.players.reduce((sum, q) => sum + q.level, 0);
      const evolved = this.players.reduce((sum, q) => sum + this._evolvedCount(q), 0);
      const cleared = Math.min(b1.order.length, b1.cleared | 0);
      const score = Math.round(
        (this.director.totalKills || 0) * sc.kill +
        totalLevels * sc.level +
        this.director.time * sc.second +
        evolved * sc.evolve +
        cleared * BOSS_RUSH.perBossScore +
        (win ? BOSS_RUSH.winScore : 0) +
        (this.eventScore || 0)
      );
      const relics = cleared * BOSS_RUSH.perBossRelics + (win ? BOSS_RUSH.winRelics : 0);
      p.score = score;
      p.relics = relics;
      p.bossKills = cleared;
      p.bossRelics = cleared * BOSS_RUSH.perBossRelics;
      p.canRevive = false;
      if (b1.failReason) {
        p.cause = b1.failReason;
        p.causeKey = 'boss';
        p.tip = '海王遁走也会中断试炼：盯住力竭窗口贴近输出，别让一轮空转。';
      }
      b1.finalRelics = relics;
      b1.finalScore = score;
      b1.win = !!win;
      if (this.result && this.result.active) {
        try { this.result.refresh(this._resultStats()); } catch (e) { /* 展示失败不影响结算 */ }
      }
    } else if (this._pending && b1 && b1.id === 'daily_tide' && b1.plan) {
      const p = this._pending;
      const first = !tideHasDay(b1.day);
      b1.firstRun = first;
      p.relics = first ? Math.round((p.relics || 0) * (b1.plan.relicMul || 1)) : 0;
      p.canRevive = false;
      b1.finalRelics = p.relics;
      b1.win = !!win;
      run.tide = {
        day: b1.day, win: !!win, score: p.score | 0, time: Number(p.time) || 0,
        relics: p.relics | 0, bossKills: p.bossKills | 0,
      };
      if (this.result && this.result.active) {
        try { this.result.refresh(this._resultStats()); } catch (e) { /* ignore */ }
        if (!first && this.result.flashNotice) {
          try { this.result.flashNotice('今日首次结果已记录 · 重玩练习不计遗物奖励', 4, true); } catch (e) { /* ignore */ }
        }
      }
    }
    // 高难潮位回报：结算遗物/分数按档位放大（平潮 ×1 = 基线不变）
    const tm = this._tideMods;
    if (this._pending && tm && tm.tier > 0) {
      this._pending.relics = Math.max(0, Math.round((this._pending.relics | 0) * tm.relicMul));
      this._pending.score = Math.max(0, Math.round((this._pending.score | 0) * tm.scoreMul));
      if (this.result && this.result.active && this.result.refresh) {
        try { this.result.refresh(this._resultStats()); } catch (e) { /* 展示失败不影响落库 */ }
      }
      if (this.result && this.result.flashNotice) {
        try { this.result.flashNotice(`${tm.name}回报 · ${tideRewardText(tm.tier)}`, 5, true); } catch (e) { /* ignore */ }
      }
    }
    if (this._pending) {
      run.score = this._pending.score | 0;
      run.time = Number(this._pending.time) || run.time;
    }
    run.win = !!win;
    this._llPending = run;
    if (this.result && this.result.flashNotice) {
      if (achIds.length) {
        const names = namesOf(achIds);
        const text = `成就达成 · ${names.slice(0, 2).join(' / ')}${names.length > 2 ? ` 等 ${names.length} 项` : ''}`;
        this.result.flashNotice(text, 2.6);
      }
      // 熟练度升级回执：告诉玩家升到几级、拿到什么
      if (run.shipId && run.masteryLevelAfter > run.masteryLevelBefore) {
        const st = masteryState(run.shipId, (this.archive.masteryXp ? this.archive.masteryXp(run.shipId) : 0) + run.masteryXp);
        const def = shipMasteryDef(run.shipId);
        const txt = `熟练度提升 · ${def.name} Lv${run.masteryLevelAfter}「${st.curName}」· ${st.curRewards.slice(-1)[0] || ''}`;
        this.result.flashNotice(txt, 3.2);
      }
    }
    this._savePendingRun();
  }

  // 把结算页待落库数据写盘：App 若在结算页被杀，下次启动补记（至多一次）
  _savePendingRun() {
    const p = this._pending;
    if (!p) return;
    if (!this._pendingId) this._pendingId = `r${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const run = this._llPending;
    const data = {
      v: PENDING_VERSION,
      id: this._pendingId,
      at: Date.now(),
      seed: this.seed,
      solo: this.players.length === 1 && !this.online,
      pending: {
        win: !!p.win, score: p.score | 0, relics: p.relics | 0,
        kills: p.kills | 0, time: Number(p.time) || 0, level: p.level | 0,
        bossKills: p.bossKills | 0, causeKey: p.causeKey || '',
        comboBest: p.comboBest | 0, dpsPeak: Number(p.dpsPeak) || 0,
        doubled: !!p.doubled,
      },
      run: run ? {
        win: !!run.win, kills: run.kills | 0, score: run.score | 0,
        time: Number(run.time) || 0, bossKills: run.bossKills | 0,
        bossType: run.bossType || null, mapStyle: run.mapStyle || '',
        fishKinds: [...(run.fishKinds || [])],
        weapons: { ...(run.weapons || {}) },
        evoNames: [...(run.evoNames || [])],
        itemKinds: [...(run.itemKinds || [])],
        itemsUsed: run.itemsUsed | 0, evolutions: run.evolutions | 0,
        endless: !!run.endless,
        achIds: [...(run.achIds || [])],
        challengeId: run.challengeId || null,
        b1: run.b1 || null,
        tide: run.tide || null,
        shipId: run.shipId || '',
        tideTier: run.tideTier | 0,
        contractsDone: run.contractsDone | 0,
        masteryXp: run.masteryXp | 0,
        masteryMul: run.masteryMul || 1,
        masteryLevelBefore: run.masteryLevelBefore | 0,
        masteryLevelAfter: run.masteryLevelAfter | 0,
      } : null,
    };
    savePending(data);
  }

  // 翻倍等结算数据变化时，同步更新待落库快照
  _onPendingChanged() {
    this._savePendingRun();
  }

  _revive() {
    const r = super._revive();
    this._llPending = null; // 复活后本局继续，不把半局写进档案
    clearPending();
    return r;
  }

  _resultStats(opts = {}) {
    const s = super._resultStats(opts);
    if (!s) return s;
    const b = this._b1;
    if (b && b.id === 'boss_rush') {
      const total = b.order.length;
      const cleared = Math.min(total, b.cleared | 0);
      s.lb = null;
      s.canRevive = false;
      s.daily = null;
      s.againLabel = '再战一轮';
      s.b1 = {
        kind: 'boss_rush',
        headline: s.win ? '试炼通过' : '试炼中断',
        sub: s.win ? '五王皆斩 · 海王试炼完成' : `击破 ${cleared}/${total} 王${b.failReason ? ' · 海王遁走' : ' · 船体耗尽'}`,
        title: `海王试炼 · 击破 ${cleared}/${total}`,
        short: s.win
          ? `五王皆斩 · 每斩回血 30% + 选卡 · 试炼奖励 +${b.finalRelics || 0} 遗物`
          : `已斩 ${cleared}/${total} · 补给节点 ${cleared} 次 · 点「再战一轮」从第 1 王重来`,
        lines: [`击破 ${cleared}/${total} 王`, `每斩回血 ${Math.round(BOSS_RUSH.heal * 100)}% · 选卡节点 ${Math.min(cleared, total - 1)} 次`, '狂潮相位生效 · 失败可原模式重来'],
      };
    } else if (b && b.id === 'daily_tide' && b.plan) {
      const plan = b.plan;
      const sum = tideTodaySummary(b.day);
      const first = b.firstRun !== false;
      s.lb = null;
      s.canRevive = false;
      s.againLabel = '再跑今日潮';
      s.b1 = {
        kind: 'daily_tide',
        headline: s.win ? '潮汐完成' : '潮汐中断',
        sub: `今日种子 ${plan.seed} · 词缀「${plan.affixName}」`,
        title: `每日潮汐 · 今日种子 ${plan.seed}`,
        short: first
          ? `首次结果已记录 · 契约 ${plan.contractNames.join('/')} · 今日重玩不计奖励`
          : `今日已挑战 · 本次为练习不计奖励 · 今日最佳 ${sum.best ? sum.best.score : 0}`,
        lines: [
          `种子 ${plan.seed} · 词缀「${plan.affixName}」`,
          `契约 ${plan.contractText}`,
          first ? '今日首次结果已记录（重玩不计奖励）' : `今日已挑战 · 最佳 ${sum.best ? sum.best.score : 0}`,
        ],
      };
    }
    return s;
  }

  _settleRun() {
    // 已被其他实例补结算：只清掉本实例的待结算态，不再重复落库
    const claimed = !!this._pendingId && readClaim() === this._pendingId;
    if (claimed) {
      clearPending();
      this._pending = null;
      this._llPending = null;
      this._pendingId = null;
      // 另一个实例已落库：把本实例的内存态同步到磁盘，避免菜单继续显示旧数值
      try { this.meta._load(); } catch (e) { /* 忽略 */ }
      try { this.archive.reload(); } catch (e) { /* 忽略 */ }
      try { this.lb._load(); } catch (e) { /* 忽略 */ }
      if (this.menu) {
        try { this.menu.career = Career.load(); } catch (e) { /* 忽略 */ }
        try { if (this.menu.archive) this.menu.archive.reload(); } catch (e) { /* 忽略 */ }
      }
      return null;
    }
    // 先删快照再落库：中途被杀最多丢这一次补偿，不会在下次启动重复结算
    clearPending();
    const pending = this._pending;
    const b1 = this._b1;
    const rank = super._settleRun();
    const run = this._llPending;
    this._llPending = null;
    this._pendingId = null;
    if (b1 && b1.id === 'daily_tide' && pending) {
      try {
        recordTideResult({
          day: b1.day, win: !!pending.win, score: pending.score | 0,
          time: Number(pending.time) || 0, relics: pending.relics | 0,
          bossKills: pending.bossKills | 0,
        });
      } catch (e) { /* 记录失败不影响结算 */ }
    }
    if (run) {
      try { this.archive.record(run); } catch (e) { /* 存档失败不影响结算 */ }
    } else if (pending) {
      // 联机/双人：不进图鉴落库，但生涯摘要仍以 archive 为事实源，避免只有 career 有数
      try {
        this.archive.record({
          win: !!pending.win, kills: pending.kills | 0, score: pending.score | 0,
          time: Number(pending.time) || 0, bossKills: pending.bossKills | 0,
        });
      } catch (e) { /* 存档失败不影响结算 */ }
    }
    // 运行期断言：两处六项累计必须一致；不一致只告警，下次启动由 Career.reconcile 自愈。
    try { Career.assertConsistent('结算后'); } catch (e) { /* 断言失败不影响结算 */ }
    // 菜单上的熟练度/下一步解锁读取最新落库结果
    if (this.menu) {
      try { if (this.menu.archive) this.menu.archive.reload(); } catch (e) { /* 忽略 */ }
    }
    return rank;
  }
}
