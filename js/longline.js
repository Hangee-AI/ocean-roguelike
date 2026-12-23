


import { Game } from './game.js';
import { CONFIG } from './config.js';
import { Archive } from './archive.js';
import { Career } from './career.js';
import { evaluate, namesOf } from './achievements.js';
import { CHALLENGES, CHALLENGE_ORDER, challengeOfMode, ChallengeMode } from './challenges.js';
import { ENDLESS, EndlessMode, ENDLESS_MODS, endlessModAt, endlessBossAt } from './endless.js';
import { BiomeBoss } from './biomeBoss.js';
import { BIOME_BOSSES } from './content.js';
import { mulberry32, hashSeed } from './rng.js';
import {
  BOSS_RUSH, DAILY_TIDE, BossRushMode, DailyTideMode,
  dailyTidePlan, tideDayKey, tideSeed, tideTodaySummary, tideHasDay, recordTideResult,
  bossRushSummary, recordBossRushResult, bossRushGrade, readBossPhase,
} from './trials.js';
import { runMasteryXp, masteryLevelForXp, masteryState, shipMasteryDef } from './mastery.js';
import { tideMods, tideRewardText } from './tide.js';
import { ContractBoard } from './contracts.js';
import {
  ENDGAME, endgameLayer, endgameCostText, endgameRewardText, endgameBriefText, segmentReward, EndgameMode,
} from './endgame.js';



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
  try { tt.setStorageSync(PENDING_KEY, JSON.stringify(data)); } catch (e) {  }
}

function takePending() {
  try {
    const data = parseStored(tt.getStorageSync(PENDING_KEY));
    tt.removeStorageSync(PENDING_KEY);
    return data;
  } catch (e) { return null; }
}

function clearPending() {
  try { tt.removeStorageSync(PENDING_KEY); } catch (e) {  }
}


function markClaim(id) {
  if (!id) return;
  try { tt.setStorageSync(PENDING_CLAIM_KEY, JSON.stringify({ id, at: Date.now() })); } catch (e) {  }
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
    
    this.longline = { archive: this.archive, version: 1 };
    this._llRun = null;
    this._llPending = null;
    this._pendingId = null;
    this._llNoItems = false;
    this._llChallenge = null;
    this._llEndless = { limit: ENDLESS.baseDuration, stage: 0 };
    this._b1 = null;
    
    this._eg = null;
    this._installModes();
    this._recoverPending();
    
    try { Career.reconcile(); } catch (e) {  }
    this._syncSaveNotices();
  }

  
  _recoverPending() {
    const d = takePending();
    if (!d || d.v !== PENDING_VERSION || !d.pending) return;
    
    markClaim(typeof d.id === 'string' ? d.id : '');
    const p = d.pending;
    try {
      const run = d.run && typeof d.run === 'object' ? d.run : null;
      const egLayer = Math.max(0, (run && run.endgameLayer | 0) || (p.endgame && p.endgame.layer | 0) || 0);
      const relics = Math.max(0, Math.min(999999, p.relics | 0));
      if (relics) this.meta.addRelics(relics);
      if (egLayer >= 2) {
        
        let achIds = run && Array.isArray(run.achIds) ? run.achIds.slice() : [];
        if (!achIds.length) {
          try {
            this.archive.reload();
            const ev = evaluate({
              win: !!(run ? run.win : p.win),
              kills: (run ? run.kills : p.kills) | 0,
              time: Number((run ? run.time : p.time)) || 0,
              endgameLayer: egLayer,
            }, this.archive);
            for (const id of ev) if (!achIds.includes(id)) achIds.push(id);
          } catch (e) {  }
        }
        this.archive.recordEndgame(egLayer, {
          win: !!(run ? run.win : p.win),
          kills: (run ? run.kills : p.kills) | 0,
          score: (run ? run.score : p.score) | 0,
          time: Number(run ? run.time : p.time) || 0,
          bossKills: (run ? run.bossKills : p.bossKills) | 0,
          achIds,
        });
        if (this.menu) {
          try { this.menu.archive.reload(); } catch (e) {  }
        }
        return;
      }
      Career.record({
        win: !!p.win, kills: p.kills | 0, score: p.score | 0,
        time: Number(p.time) || 0, causeKey: p.causeKey || 'unknown',
        bossKills: p.bossKills | 0, comboBest: p.comboBest | 0,
        dpsPeak: Number(p.dpsPeak) || 0,
      });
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
        
        Career.markSeen(run.weapons || {}, Array.isArray(run.evoNames) ? run.evoNames : []);
      } else {
        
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
        try { recordTideResult(run.tide); } catch (e) {  }
      }
      if (run && run.b1 === 'boss_rush' && run.bossRush) {
        try { recordBossRushResult(run.bossRush); } catch (e) {  }
      }
      
      if (this.menu) {
        try { this.menu.career = Career.load(); } catch (e) {  }
        try { if (this.menu.archive) this.menu.archive.reload(); } catch (e) {  }
      }
    } catch (e) {  }
  }

  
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
        bossRushSummary: () => bossRushSummary(),
        bossRush: BOSS_RUSH,
        dailyInfo: DAILY_TIDE,
      };
    }
  }

  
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
      } catch (err) {  }
      return orig(e);
    };
  }

  
  _shipMasteryLevel(shipId) {
    try { return this.archive && this.archive.masteryLevel ? this.archive.masteryLevel(shipId) : 1; }
    catch (e) { return 1; }
  }

  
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
    const base = this.mode; 
    this._llRun = {
      itemsUsed: 0,
      itemKinds: new Set(),
      itemUsedKinds: new Set(),
      evolutions: 0,
      fishKinds: new Set(),
      bossType: null,
      contracts: this.contractBoard ? this.contractBoard.done : 0,
      mapStyle: (this.mapGen && this.mapGen.map && this.mapGen.map.styleId) || '',
    };
    this._llPending = null;
    this._pendingId = null;
    this._llNoItems = false;
    this._llChallenge = null;
    this._b1 = null;
    this._eg = {
      layer: 1,
      startT: 0, startKills: 0, startLevel: 1, startEvo: 0, startBoss: 0, startEventScore: 0, startCombo: 0,
      deadline: null,
      baseMode: null,
    };
    const ch = challengeOfMode(id);
    if (id === BOSS_RUSH.id || id === 'coop_kraken') {
      this.mode = new BossRushMode(base);
      this._b1 = {
        id: 'boss_rush',
        order: id === 'coop_kraken' ? [...BOSS_RUSH.order, 'abysseye'] : BOSS_RUSH.order.slice(),
        names: id === 'coop_kraken' ? [...BOSS_RUSH.orderNames, '渊眼·归墟之瞳'] : BOSS_RUSH.orderNames.slice(),
        round: 0, cleared: 0,
        phase: 'intro', t: 0, spawnDelay: 0, introOpened: false,
        winT: 0, win: false, failReason: null,
        failBoss: null, failMove: null, startedAt: 0,
        bosses: [], current: null, boons: 0,
        damageTaken: 0, lastHp: this.players[0] ? this.players[0].ship.hp : 0,
      };
      this._llNoItems = true;
      if (Array.isArray(this.itemNodes)) this.itemNodes.length = 0;
      if (this.mapGen && this.mapGen.map) this.mapGen.map.itemNodes = this.itemNodes;
      
      if (this.fishSchool) {
        if (Array.isArray(this.fishSchool.fishes) && this.fishSchool.fishes.length > 8) {
          this.fishSchool.fishes.length = 8;
        }
      }
      this._openingCard = true;
      this._bossWarned = true;
      
      this._prepareRushBoss(0);
      
      this._cine = null;
      this.onboarding.active = false;
      this.onboarding.novice = false;
      this._runTips = [];
      if (this.hud) this.hud.intro = null;
      this._banner(id === 'coop_kraken' ? '双人海王试炼 · 六王连战｜两位船长轮流选牌、可互相救援｜斩后回血并三选一强化' : '海王试炼 · 五王连战｜珊瑚礁母→冰海巨鲸→焚村海妖→沉船缝合怪→裂谷之喉｜每斩一王回血 30% 并三选一强化｜船沉/遁走即中断', '#ffd98e', true);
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
      this._banner(`每日潮汐 · 今日种子 ${plan.seed}｜词缀「${plan.affixText || plan.affixName}」｜契约 ${plan.contractText}｜${plan.rewardText || '今日首次计遗物'}`, '#8fd6e8', true);
    } else if (id === ENDLESS.id) {
      this.mode = new EndlessMode(base);
      this._llEndless = { limit: ENDLESS.baseDuration, stage: 0 };
      this._banner('无尽航行 · 3:00 后继续，每段轮换海况（鱼汛/重浪/疾流/精英潮/静潮）', '#ffb08a', true);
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

  
  _spawnItemWave() {
    if (this._llNoItems) return;
    return super._spawnItemWave();
  }

  _chestLoot(chest) {
    if (!this._llNoItems) return super._chestLoot(chest);
    const n = this.itemNodes.length;
    super._chestLoot(chest);
    this.itemNodes.length = n; 
  }

  _dropEliteLoot(x, y) {
    if (this._llNoItems) return;
    return super._dropEliteLoot(x, y);
  }

  hudExtra(player) {
    const ex = super.hudExtra(player);
    if (this.mode && this.mode.id === ENDLESS.id) {
      
      ex.evacuating = false;
      ex.remain = Math.max(0, this._llEndless.limit - this.director.time);
      ex.endless = this._llEndless.stage > 0;
      ex.endlessNext = ex.remain;
      const mod = endlessModAt(this._llEndless.stage);
      ex.endlessMod = mod ? { name: mod.name, rule: mod.rule } : null;
      ex.phase = this._llEndless.stage > 0
        ? `无尽 ${this._llEndless.stage}${mod ? ` · ${mod.name}` : ''}`
        : ex.phase;
    }
    const b = this._b1;
    if (b && b.id === 'boss_rush') {
      const total = b.order.length;
      ex.evacuating = false;
      ex.phase = b.phase === 'win' ? `海王试炼 ${total}/${total}` : `海王试炼 ${Math.min(total, b.cleared + 1)}/${total}`;
      const type = b.order[Math.min(total - 1, b.cleared)];
      const def = BIOME_BOSSES[type];
      const curRec = b.current;
      ex.b1 = {
        kind: 'boss_rush',
        hudLine: b.phase === 'win'
          ? `${total >= 6 ? '六王' : '五王'}已斩 · 试炼通过`
          : `已斩 ${b.cleared}/${total} · ${def ? def.name : ''}${curRec && curRec.phaseMax >= 2 ? ' · 二阶段' : ''}`,
        route: b.names || [],
        cleared: b.cleared | 0,
        phase: curRec ? curRec.phaseMax : 1,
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
    
    if (this._eg && this._eg.layer >= 2) {
      const cfg = endgameLayer(this._eg.layer);
      ex.evacuating = true;
      ex.remain = Math.max(0, (this._eg.deadline || 0) - this.director.time);
      ex.endless = false;
      ex.endgame = { layer: this._eg.layer, name: cfg.name, short: cfg.short || cfg.name.slice(0, 2) };
      ex.phase = cfg.phase || cfg.name;
    }
    return ex;
  }

  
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

  _brBossMeta(type, moveKey) {
    const def = BIOME_BOSSES[type] || {};
    const mv = moveKey && def.moves ? def.moves[moveKey] : null;
    return {
      name: def.name || type,
      moveName: mv ? mv.name : (moveKey || ''),
      moveTip: mv ? mv.tip : '',
    };
  }

  _brStartBossRecord(round) {
    const b = this._b1;
    if (!b) return;
    const type = b.order[Math.min(b.order.length - 1, Math.max(0, round))];
    const def = BIOME_BOSSES[type] || {};
    const p = this.players[0];
    const cur = {
      index: round, type, name: def.name || type,
      startT: this.director ? this.director.time : 0,
      hpStart: p && p.ship ? p.ship.hp : 0,
      hpEnd: p && p.ship ? p.ship.hp : 0,
      phaseMax: 1, phase2At: null, phase2Name: '', phase2Move: '',
      lastMove: null, lastMoveName: '', lastTip: '', lastState: 'rise',
      cleared: false, endT: null,
    };
    b.bosses[round] = cur;
    b.current = cur;
    b.lastHp = p && p.ship ? p.ship.hp : 0;
    return cur;
  }

  
  _brSyncBossPhase(e = null) {
    const b = this._b1;
    if (!b || b.id !== 'boss_rush' || !b.current) return;
    const cur = b.current;
    const p = this.players[0];
    if (p && p.ship) {
      if (b.lastHp > p.ship.hp) b.damageTaken = (b.damageTaken || 0) + (b.lastHp - p.ship.hp);
      b.lastHp = p.ship.hp;
      cur.hpEnd = p.ship.hp;
    }
    if (e && e.type === 'bossRage') {
      cur.phaseMax = 2;
      if (cur.phase2At == null) cur.phase2At = this.director ? this.director.time : 0;
      cur.phase2Name = e.phaseName || '狂潮相位';
      const meta = this._brBossMeta(cur.type, e.newMove || null);
      cur.phase2Move = meta.moveName || e.newMoveName || '';
      if (meta.moveTip) cur.lastTip = meta.moveTip;
      return;
    }
    if (e && e.type === 'bossRise') {
      if (e.phase != null) cur.phaseMax = Math.max(cur.phaseMax, Math.min(2, e.phase | 0));
      return;
    }
    const st = readBossPhase(this.boss);
    if (st.phase >= 2 && cur.phaseMax < 2) {
      cur.phaseMax = 2;
      if (cur.phase2At == null) cur.phase2At = this.director ? this.director.time : 0;
      cur.phase2Name = st.phaseName || '狂潮相位';
    }
    if (st.state) cur.lastState = st.state;
    if (st.move) {
      const meta = this._brBossMeta(cur.type, st.move);
      cur.lastMove = st.move;
      cur.lastMoveName = meta.moveName || st.move;
      if (meta.moveTip) cur.lastTip = meta.moveTip;
    }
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
    if (b.startedAt <= 0) b.startedAt = this.director ? this.director.time : 0;
    this._brStartBossRecord(b.round);
    this._brSyncBossPhase();
  }

  _b1OnEvent(e) {
    const b = this._b1;
    if (!b || b.id !== 'boss_rush' || !e) return;
    if (e.type === 'bossRage' || e.type === 'bossRise') { this._brSyncBossPhase(e); return; }
    if (e.type !== 'bossKill' || b.phase !== 'fight') return;
    const cur = b.current;
    if (cur) {
      cur.cleared = true;
      cur.endT = this.director ? this.director.time : 0;
      cur.hpEnd = this.players[0] && this.players[0].ship ? this.players[0].ship.hp : cur.hpEnd;
      this._brSyncBossPhase();
    }
    b.cleared = Math.min(b.order.length, b.cleared + 1);
    if (b.cleared >= b.order.length) {
      b.phase = 'win';
      b.win = true;
      b.winT = 1.2;
      this._banner(b.order.length >= 6 ? '六王已斩 · 海王试炼通过' : '五王已斩 · 海王试炼通过', '#ffd98e', true);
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
    b.boons = Math.min(b.order.length - 1, (b.boons || 0) + 1);
    const nextDef = BIOME_BOSSES[b.order[b.round + 1]] || {};
    const nodeText = `第 ${b.cleared} 王已斩 · 回血 ${Math.round(BOSS_RUSH.heal * 100)}% · 三选一强化（选 1 项）`
      + (nextDef.name ? `｜下一王：${nextDef.name}` : '');
    this._banner(nodeText, '#9fe8cf', true);
    if (p && p.pendingLevels > 0 && this.levelup && !this.levelup.active) {
      this._openChoices(p, { hint: `海王试炼 · 第 ${b.cleared} 王补给 · 三选一强化` });
    }
  }

  _updateB1(dt) {
    const b = this._b1;
    if (!b || this.scene !== 'game' || this.finished) return;
    if (b.id !== 'boss_rush') return;
    const p = this.players[0];
    if (p && p.ship && b.lastHp != null) {
      if (b.lastHp > p.ship.hp) b.damageTaken = (b.damageTaken || 0) + (b.lastHp - p.ship.hp);
      b.lastHp = p.ship.hp;
    }
    if (b.phase === 'intro') {
      b.t += dt;
      if (!b.introOpened && b.t >= 0.35) {
        if (p && !p.wreck) {
          p.level += 1;
          p.nextXp = this._xpForLevel(p.level);
          p.pendingLevels += BOSS_RUSH.openPicks;
          if (this.levelup && !this.levelup.active) {
            this._openChoices(p, {
              hint: '海王试炼 · 出征整备（选 1 项）',
            });
          }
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
      this._brSyncBossPhase();
      if (this.boss && this.boss.done && !this.boss.killed && this.boss.state !== 'dead') {
        const cur = b.current;
        b.failBoss = cur ? { index: cur.index, type: cur.type, name: cur.name, phaseMax: cur.phaseMax, moveName: cur.lastMoveName } : null;
        b.failMove = cur && cur.lastMoveName ? cur.lastMoveName : '';
        b.failReason = `海王「${this.boss.bossName}」遁走 · 试炼中断`;
        this._finishRun(false);
      } else if (p && p.ship && p.ship.hp <= 0) {
        const cur = b.current;
        b.failBoss = cur ? { index: cur.index, type: cur.type, name: cur.name, phaseMax: cur.phaseMax, moveName: cur.lastMoveName } : null;
        b.failMove = cur && cur.lastMoveName ? cur.lastMoveName : '';
        b.failReason = `船体耗尽 · 止步第 ${(cur ? cur.index + 1 : b.cleared + 1)} 王「${cur ? cur.name : ''}」${cur && cur.phaseMax >= 2 ? '二阶段' : '一阶段'}`;
        this._finishRun(false);
      }
    } else if (b.phase === 'node') {
      if (this.levelup && this.levelup.active) return;
      if (this.boss && this.boss.active) {
        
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
      
      shipId: (p.ship && p.ship.shipId) || '',
      tideTier: this._worldRegion ? (this._worldTide | 0) : 0,
      contractsDone: this._llRun ? (this._llRun.contracts | 0) : 0,
      masteryMul: this._tideMods ? this._tideMods.masteryMul : 1,
      noteIds: this._story && this._story.notes ? Array.from(this._story.notes) : [],
    };
  }

  _finishRun(win) {
    if (this.finished) return;
    
    if (win && this._eg && this._eg.layer >= 2 && this._eg.deadline != null
      && this.director.time < this._eg.deadline - 0.001) {
      return;
    }
    
    if (win && this.mode && this.mode.id === ENDLESS.id) {
      const t = this.director.time;
      if (t < this._llEndless.limit - 0.001) return; 
      this._llEndless.stage += 1;
      this._llEndless.limit += ENDLESS.segment;
      const mod = endlessModAt(this._llEndless.stage);
      const nextBoss = endlessBossAt(this._llEndless.stage);
      const bossName = (BIOME_BOSSES[nextBoss] || {}).name || nextBoss;
      this._banner(
        `无尽 ${this._llEndless.stage} 段 · ${mod ? `${mod.name}｜${mod.rule}` : '海况轮换'} · 海兽轮换：${bossName}`,
        '#ffb08a', true
      );
      if (this.vfx && this.vfx.shock) this.vfx.shock(this.ship.x, this.ship.y, 220, null, 0.6);
      return;
    }
    
    if (this.online || this.players.length > 1) {
      super._finishRun(win);
      this._savePendingRun();
      return;
    }
    const layer = this._eg ? this._eg.layer : 1;
    if (layer >= 2) {
      
      super._finishRun(win);
      const run = this._llPending;
      let achIds = [];
      try { this.archive.reload(); } catch (e) {  }
      if (run) {
        try { achIds = evaluate(run, this.archive); } catch (e) { achIds = []; }
        run.achIds = achIds;
      }
      if (achIds.length) {
        const names = namesOf(achIds);
        const text = `成就达成 · ${names.slice(0, 2).join(' / ')}${names.length > 2 ? ` 等 ${names.length} 项` : ''}`;
        if (this.result && this.result.flashNotice) this.result.flashNotice(text, 2.6);
      } else if (this.result && this.result.flashNotice && run && run.lootText) {
        try { this.result.flashNotice(run.lootText, 3.2, true); } catch (e) {  }
      }
      this._savePendingRun();
      return;
    }
    if (this._b1 && this._b1.id === 'boss_rush') {
      if (win) this._b1.win = true;
      if (!win && !this._b1.failBoss) {
        const cur = this._b1.current;
        const p0 = this.players[0];
        if (cur) {
          cur.hpEnd = p0 && p0.ship ? p0.ship.hp : cur.hpEnd;
          this._brSyncBossPhase();
        }
        this._b1.failBoss = cur ? {
          index: cur.index, type: cur.type, name: cur.name,
          phaseMax: cur.phaseMax, moveName: cur.lastMoveName,
        } : null;
        this._b1.failMove = cur && cur.lastMoveName ? cur.lastMoveName : '';
        this._b1.failReason = this._b1.failReason || `船体耗尽 · 止步第 ${cur ? cur.index + 1 : this._b1.cleared + 1} 王「${cur ? cur.name : ''}」${cur && cur.phaseMax >= 2 ? '二阶段' : '一阶段'}`;
      }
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
    run.endgameLayer = this._playersCfgSolo() ? 1 : 0;
    
    try { this.archive.reload(); } catch (e) {  }
    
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
      const total = b1.order.length;
      const time = this.director ? this.director.time : 0;
      const score = Math.round(
        (this.director.totalKills || 0) * sc.kill +
        totalLevels * sc.level +
        time * sc.second +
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
      
      const player = this.players[0] || {};
      const evoN = this._evolvedCount ? this._evolvedCount(player) : evolved;
      const maxHp = player.ship ? player.ship.maxHp : 1;
      const hpPct = win && player.ship ? Math.max(0, Math.min(1, player.ship.hp / Math.max(1, maxHp))) : 0;
      const gradeInfo = bossRushGrade({ win, cleared, total, time, hpPct, evolutions: evoN });
      const phase2ByBoss = {};
      const bossTimes = {};
      let phase2Cleared = 0;
      for (const rec of b1.bosses || []) {
        if (!rec) continue;
        if (rec.phaseMax >= 2) phase2ByBoss[rec.type] = true;
        if (rec.cleared && rec.endT != null) {
          bossTimes[rec.type] = Math.max(0, +(rec.endT - rec.startT).toFixed(1));
          if (rec.phaseMax >= 2) phase2Cleared++;
        }
      }
      const failIdx = b1.failBoss && b1.failBoss.index != null
        ? b1.failBoss.index : Math.min(total - 1, Math.max(0, cleared));
      const failRec = (b1.bosses || [])[failIdx] || b1.current || null;
      const failDef = BIOME_BOSSES[b1.order[Math.min(total - 1, Math.max(0, failIdx))]] || {};
      const failName = (b1.failBoss && b1.failBoss.name) || (failRec && failRec.name) || failDef.name || '海王';
      const failPhase = (failRec && failRec.phaseMax) || (b1.failBoss && b1.failBoss.phaseMax) || 1;
      const moveName = (failRec && failRec.lastMoveName) || (b1.failBoss && b1.failBoss.moveName) || '';
      const moveTip = (failRec && failRec.lastTip) || '';
      const fled = /遁走/.test(b1.failReason || '');
      let why, gapTxt, nextTxt;
      if (win) {
        why = `为什么能过：五王皆斩 · 用时 ${time.toFixed(1)}s · 余血 ${Math.round(hpPct * 100)}% · 二阶段应对 ${phase2Cleared}/${total} 王`;
        gapTxt = evoN <= 0
          ? '差在哪：零进化通关，评分没吃满；下次补 1 条进化可冲更高档'
          : `差在哪：评级 ${gradeInfo.grade}（${gradeInfo.reasons.join(' / ')}）`;
        if (gradeInfo.grade === 'S') {
          nextTxt = '下次试什么：保住余血与二阶段走位，继续压更短用时';
        } else if (evoN <= 0) {
          nextTxt = '下次试什么：补 1 条进化（主武器 Lv2 + 配套被动 Lv1）即可把评级推到更高档';
        } else if (time > 100) {
          nextTxt = '下次试什么：把用时压到 100s 内即可升一档评级';
        } else if (hpPct < 0.7) {
          nextTxt = '下次试什么：把余血稳在 70% 以上即可升一档评级';
        } else {
          nextTxt = '下次试什么：补进化或压更短用时，继续冲 S 级';
        }
      } else {
        why = `为什么死：${fled ? '海王遁走' : '船体耗尽'} · 止步第 ${failIdx + 1} 王「${failName}」${failPhase >= 2 ? '二阶段' : '一阶段'}${moveName ? `【${moveName}】` : ''} · 用时 ${time.toFixed(1)}s`;
        const gapBits = [`已斩 ${cleared}/${total} 王`, `本局进化 ${evoN} 个`, `见二阶段 ${Object.keys(phase2ByBoss).length}/${total} 王`];
        if (evoN <= 0) gapBits.push('构筑尚未进化');
        else if (failPhase < 2) gapBits.push('倒在一阶段：输出/走位窗口没抓住');
        else gapBits.push('倒在二阶段：承伤过高');
        gapTxt = `差在哪：${gapBits.join(' · ')}`;
        const nextBits = [];
        if (moveTip) nextBits.push(moveTip);
        else if (fled) nextBits.push('盯住力竭窗口贴近输出，别让一轮空转');
        else nextBits.push('预警圈/线亮起先横切，留无敌或冲刺顶二阶段首招');
        if (evoN <= 0) nextBits.push('出征整备优先武器 Lv2 + 配套被动 Lv1，在第 2 王前完成 1 次进化');
        else nextBits.push('王与王之间三选一优先补主武器配套被动/升级，别贪新卡');
        if (!fled && cleared >= 2) nextBits.push('已斩王数接近通关，下局沿用这套构筑再打一次');
        nextTxt = `下次试试：${nextBits.join('；')}`;
      }
      const review = { why, gap: gapTxt, next: nextTxt };
      const summary = bossRushSummary();
      p.cause = win ? undefined : why.replace(/^为什么死：/, '');
      p.causeKey = win ? undefined : 'boss';
      p.tip = win ? undefined : nextTxt.replace(/^下次试试：/, '');
      p.nextTip = win ? '' : nextTxt;
      b1.review = review;
      b1.grade = gradeInfo.grade;
      b1.gradePoints = gradeInfo.points;
      b1.gradeReasons = gradeInfo.reasons;
      b1.finalRelics = relics;
      b1.finalScore = score;
      b1.finalTime = +time.toFixed(1);
      b1.finalHpPct = Math.round(hpPct * 100);
      b1.finalEvo = evoN;
      b1.phase2ByBoss = phase2ByBoss;
      b1.bossTimes = bossTimes;
      b1.newBest = score > (summary.bestScore || 0);
      b1.summaryBefore = summary;
      b1.win = !!win;
      run.bossRush = {
        win: !!win, cleared, total, score, grade: gradeInfo.grade,
        time: +time.toFixed(1), hpPct: Math.round(hpPct * 100), evolutions: evoN,
        phase2ByBoss, bossTimes,
      };
      if (this.result && this.result.active) {
        try { this.result.refresh(this._resultStats()); } catch (e) {  }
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
        try { this.result.refresh(this._resultStats()); } catch (e) {  }
        if (!first && this.result.flashNotice) {
          try { this.result.flashNotice('今日首次结果已记录 · 重玩练习不计遗物奖励', 4, true); } catch (e) {  }
        }
      }
    }
    
    const tm = this._tideMods;
    if (this._pending && tm && tm.tier > 0) {
      this._pending.relics = Math.max(0, Math.round((this._pending.relics | 0) * tm.relicMul));
      this._pending.score = Math.max(0, Math.round((this._pending.score | 0) * tm.scoreMul));
      if (this.result && this.result.active && this.result.refresh) {
        try { this.result.refresh(this._resultStats()); } catch (e) {  }
      }
      if (this.result && this.result.flashNotice) {
        try { this.result.flashNotice(`${tm.name}回报 · ${tideRewardText(tm.tier)}`, 5, true); } catch (e) {  }
      }
    }
    if (this._pending) {
      run.score = this._pending.score | 0;
      run.time = Number(this._pending.time) || 0;
    }
    run.win = !!win;
    this._llPending = run;
    if (this.result && this.result.flashNotice) {
      if (achIds.length) {
        const names = namesOf(achIds);
        const text = `成就达成 · ${names.slice(0, 2).join(' / ')}${names.length > 2 ? ` 等 ${names.length} 项` : ''}`;
        this.result.flashNotice(text, 2.6);
      }
      
      if (run.shipId && run.masteryLevelAfter > run.masteryLevelBefore) {
        const afterXp = (this.archive.masteryXp ? this.archive.masteryXp(run.shipId) : 0) + run.masteryXp;
        const st = masteryState(run.shipId, afterXp);
        const def = shipMasteryDef(run.shipId);
        const got = st.curRewards.slice(-1)[0] || '';
        const nextTxt = st.maxed ? '已满级' : `下一级 Lv${st.nextLevel}「${st.nextName}」给：${st.nextRewardText}`;
        const txt = `熟练度提升 · ${def.name} Lv${st.level}「${st.curName}」· 得${got} · ${nextTxt}`;
        this.result.flashNotice(txt, 4.2);
        if (this.sound) { try { this.sound.play('levelup'); } catch (e) {  } }
      }
    }
    this._savePendingRun();
  }

  
  _onPendingReady() {
    const p = this._pending;
    if (!p || !this._eg) return;
    const layer = this._eg.layer || 1;
    if (layer <= 1) {
      
      if (this._playersCfgSolo()) p.endgame = { layer: 1 };
      return;
    }
    const cfg = endgameLayer(layer);
    const eg = this._eg;
    const player = this.players[0];
    const evoNow = this._evolvedCount(player);
    const dKills = Math.max(0, this.director.totalKills - eg.startKills);
    const dTime = Math.max(0, this.director.time - eg.startT);
    const dLevels = Math.max(0, (player.level || 1) - eg.startLevel);
    const dEvo = Math.max(0, evoNow - eg.startEvo);
    const dBoss = Math.max(0, (this.bossKilled ? 1 : 0) - eg.startBoss);
    const dEventScore = Math.max(0, (this.eventScore || 0) - eg.startEventScore);
    const seg = segmentReward({
      kills: dKills, time: dTime, levels: dLevels, evos: dEvo,
      bossKills: dBoss, eventScore: dEventScore, win: !!p.win,
    }, layer);
    
    let rare = { kinds: [], overflow: 0, overflowRelics: 0 };
    if (p.win && cfg.rareItems) rare = this._applyRareReward(player, cfg.rareItems);
    const relics = Math.max(0, seg.relics + (rare.overflowRelics || 0));
    const lootBits = [];
    if (rare.kinds && rare.kinds.length) lootBits.push(`战利品 ${rare.kinds.join('/')}`);
    if (rare.overflow) lootBits.push(`补给已满 · 折算 +${rare.overflowRelics} 遗物`);
    const lootText = lootBits.join(' · ');

    
    p.kills = dKills;
    p.time = dTime;
    p.score = seg.score;
    p.relics = relics;
    p.level = player.level;
    p.bossKills = dBoss;
    p.bossRelics = dBoss > 0 ? CONFIG.boss.relics : 0;
    p.comboBest = Math.max(0, ((this.hud && this.hud.comboBest) || 0) - (eg.startCombo || 0));
    p.narrative = null;
    p.canRevive = false;
    p.doubled = false;
    p.endgame = {
      layer,
      win: !!p.win,
      rareKinds: rare.kinds || [],
      overflowRelics: rare.overflowRelics || 0,
      lootText,
      segment: true,
    };
    const map = this.mapGen && this.mapGen.map;
    this._llPending = {
      win: !!p.win,
      kills: dKills,
      time: dTime,
      score: seg.score,
      relics,
      bossKills: dBoss,
      bossType: this.boss ? this.boss.type : null,
      mapStyle: map ? map.styleId : '',
      fishKinds: this._llRun ? this._llRun.fishKinds : new Set(),
      weapons: player.weapons ? { ...player.weapons } : {},
      evoNames: this._evolveNames ? this._evolveNames(player) : [],
      itemKinds: this._llRun ? this._llRun.itemKinds : new Set(),
      itemsUsed: this._llRun ? this._llRun.itemsUsed : 0,
      evolutions: dEvo,
      endless: false,
      challengeId: null,
      endgameLayer: layer,
      lootText,
      noteIds: this._story && this._story.notes ? Array.from(this._story.notes) : [],
      achIds: [],
    };
  }

  
  _applyRareReward(player, n) {
    const names = { ghost: '幽灵帆', raft: '救生筏', stasis: '静滞网' };
    const maxCarry = (CONFIG.items && CONFIG.items.maxCarry) || 2;
    const kinds = [];
    let overflow = 0;
    for (let i = 0; i < (n | 0); i++) {
      const kind = ENDGAME.rarePool[i % ENDGAME.rarePool.length];
      if (kind === 'ghost') {
        if (!player.ghost) { player.ghost = true; kinds.push(names.ghost); }
        else overflow++;
      } else {
        if (!Array.isArray(player.items)) player.items = [];
        if (player.items.length < maxCarry) { player.items.push(kind); kinds.push(names[kind] || kind); }
        else overflow++;
      }
    }
    return { kinds, overflow, overflowRelics: overflow * (ENDGAME.rareOverflowRelics || 0) };
  }

  _playersCfgSolo() {
    if (this.players.length !== 1 || this.online || this.onlineSession) return false;
    if (this._llChallenge) return false;
    if (!this.mode || this.mode.id !== 'solo') return false;
    return true;
  }

  _canEnterNextLayer(layer, p) {
    if (!p || !this._eg) return false;
    if (layer === 1) {
      if (!p.endgame || (p.endgame.layer | 0) !== 1) return false;
      return this._playersCfgSolo();
    }
    if (layer === 2) {
      if (!p.endgame || (p.endgame.layer | 0) !== 2) return false;
      return !!p.win;
    }
    return false;
  }

  
  _buildEndgameView() {
    const p = this._pending;
    if (!p || !p.endgame) return null;
    const layer = p.endgame.layer | 0 || 1;
    const cfg = endgameLayer(layer);
    const win = !!p.win;
    const canNext = this._canEnterNextLayer(layer, p);
    const nextLayer = canNext ? layer + 1 : 0;
    const ncfg = nextLayer ? endgameLayer(nextLayer) : null;
    const egData = (this.archive && this.archive.data && this.archive.data.endgame) || {};
    const rec = layer === 3 ? (egData.eye || {}) : layer === 2 ? (egData.abyss || {}) : {};
    let resultTitle = null;
    let subtitle = '';
    let preserved = '';
    if (layer === 1) {
      subtitle = '第一层 潮底 · 代价3:00 · 回报遗物与记录';
    } else if (layer === 2) {
      resultTitle = win ? '深 渊 已 渡' : '深 渊 止 步';
      preserved = '第 1 层 潮底 已计入';
      subtitle = win ? '第二层 深渊续行 · 已渡 · 第1层已计入' : '第二层 深渊续行 · 止步 · 第1层已计入';
    } else {
      
      resultTitle = win ? '海 眼 已 平' : '海 眼 吞 没';
      preserved = '第 1–2 层已保留';
      subtitle = win ? '第三层 海眼 · 已平 · 独立记录' : '第三层 海眼 · 止步 · 独立记录';
    }
    const lootText = p.endgame.lootText || '';
    return {
      layer,
      key: cfg.id,
      name: cfg.name,
      full: cfg.full,
      clear: win,
      resultTitle,
      subtitle,
      preserved,
      loot: lootText,
      costText: endgameCostText(layer),
      rewardText: endgameRewardText(layer),
      priorRuns: rec.runs | 0,
      best: {
        bestScore: rec.bestScore | 0,
        bestKills: rec.bestKills | 0,
        bestTime: Number(rec.bestTime) || 0,
        bestCombo: 0,
        bestDps: 0,
      },
      next: ncfg ? {
        layer: nextLayer,
        key: ncfg.id,
        name: ncfg.name,
        full: ncfg.full,
        cost: endgameCostText(nextLayer),
        reward: endgameRewardText(nextLayer),
        brief: endgameBriefText(nextLayer),
        btnLabel: ncfg.btnLabel || '继续下潜',
      } : null,
    };
  }

  
  _enterEndgameNext() {
    const p = this._pending;
    if (!this.result || !this.result.active || !p || !this._eg) return false;
    const layer = this._eg.layer || 1;
    if (!this._canEnterNextLayer(layer, p)) return false;
    const target = layer + 1;
    const cfg = endgameLayer(target);
    if (cfg.relicCost) {
      p.relics = Math.max(0, Math.round((p.relics | 0) * (1 - cfg.relicCost)));
    }
    
    try { this._settleRun(); } catch (e) {  }
    this._beginEndgameLayer(target);
    return true;
  }

  _safeEndgamePoint(avoid) {
    const map = this.mapGen && this.mapGen.map;
    if (!map) return { x: 0, y: 0 };
    const center = this.storm
      ? { x: this.storm.cx, y: this.storm.cy }
      : { x: map.center.x, y: map.center.y };
    const maxR = this.storm ? Math.max(90, (this.stormRadius ? this.stormRadius() : 430) * 0.55) : 240;
    const rocks = (map.rocks || []).filter((r) => r && !r.sunk);
    const freeAt = (x, y) => {
      if (x < 90 || y < 90 || x > map.width - 90 || y > map.height - 90) return false;
      for (const r of rocks) {
        const rr = (r.r || 0) + 34;
        if ((x - r.x) ** 2 + (y - r.y) ** 2 < rr * rr) return false;
      }
      if (avoid && Math.hypot(x - avoid.x, y - avoid.y) < 220) return false;
      return true;
    };
    const radii = [Math.min(maxR, 220), Math.min(maxR, 150), Math.min(maxR, 90)];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      for (const rad of radii) {
        const x = center.x + Math.cos(a) * rad;
        const y = center.y + Math.sin(a) * rad;
        if (freeAt(x, y)) return { x, y };
      }
    }
    const sp = map.spawns && map.spawns[0];
    if (sp && freeAt(sp.x, sp.y)) return { x: sp.x, y: sp.y };
    return { x: center.x, y: center.y };
  }

  
  _beginEndgameLayer(target) {
    const cfg = endgameLayer(target);
    const player = this.players && this.players[0];
    if (!player) return;
    const prevBase = this.mode && this.mode.base ? this.mode.base : (this._eg && this._eg.baseMode) || this.mode;
    const baseMode = prevBase && prevBase.base ? prevBase.base : prevBase;
    const ship = player.ship;
    const oldMax = ship.maxHp || CONFIG.ship.hp;
    const oldHp = Math.max(0, ship.hp || 0);
    const newMax = Math.max(20, Math.round(oldMax * (1 - (cfg.hpCost || 0))));
    const hpKeep = Math.min(oldHp, newMax);
    ship.maxHp = newMax;
    ship.hp = Math.max(1, Math.min(newMax, Math.max(Math.round(newMax * (cfg.reviveHp || 0.6)), hpKeep)));
    ship.vx = 0; ship.vy = 0;
    ship.poison = 0; ship.shock = 0;
    ship.invincible = Math.max(ship.invincible || 0, 2.5);
    ship.cloaked = false; ship.airborne = 0; ship.ramming = 0;
    if (typeof ship.jumpCharge === 'number') ship.jumpCharge = 0;
    player.wreck = false; player._sinkFx = false; player._fatalGap = null; player.rescueProgress = 0;
    player.usedLastStand = false; player.lastStandT = 0;
    player.lastCause = null; player.lastKind = null; player.lastSummoned = false;
    player.lastMoveName = null; player.lastBossMove = null; player.lastBossType = null; player.lastEliteAffix = null;
    player.itemCd = 0;
    if (player.buffs) {
      for (const id of ['sail', 'powder', 'recon', 'light', 'cloak', 'raft', 'sonar']) player.buffs[id] = 0;
    }
    this.lastCause = null; this.lastMoveName = null; this.lastBossMove = null;
    this.lastBossType = null; this.lastEliteAffix = null;

    const map = this.mapGen && this.mapGen.map;
    const bossAnchor = map ? {
      x: this.storm ? this.storm.cx : map.center.x,
      y: this.storm ? this.storm.cy : map.center.y,
    } : { x: 0, y: 0 };
    if (target >= 3) this.bossKilled = false;
    const avoid = target >= 3
      ? bossAnchor
      : (this.boss && this.boss.active ? { x: this.boss.x, y: this.boss.y } : null);
    const pt = this._safeEndgamePoint(avoid);
    ship.x = pt.x; ship.y = pt.y;

    this.mode = new EndgameMode(baseMode, cfg, target);
    const mapStyle = map ? map.styleId : '';
    this._llRun = {
      itemsUsed: 0, itemKinds: new Set(), itemUsedKinds: new Set(),
      evolutions: 0, fishKinds: new Set(), bossType: null, mapStyle,
    };
    this._eg = {
      layer: target,
      startT: this.director.time,
      startKills: this.director.totalKills,
      startLevel: player.level || 1,
      startEvo: this._evolvedCount(player),
      startBoss: target >= 3 ? 0 : (this.bossKilled ? 1 : 0),
      startEventScore: this.eventScore || 0,
      startCombo: (this.hud && this.hud.comboBest) || 0,
      deadline: this.director.time + cfg.duration,
      baseMode,
    };

    
    if (this.vfx) this.vfx.clear();
    if (this.fx) this.fx.clear();
    if (this.events) this.events.length = 0;

    
    if (cfg.boss && this.boss) {
      try {
        this.boss._events = this.events;
        this.boss.trial = true;
        this.boss.done = false;
        this.boss.killed = false;
        this.boss.active = false;
        this.boss.spawn(bossAnchor);
        const mul = cfg.bossHpMul || 1;
        if (mul !== 1) {
          this.boss.maxHp = Math.round(this.boss.maxHp * mul);
          this.boss.hp = this.boss.maxHp;
        }
      } catch (e) {  }
    }

    this._pending = null;
    this._llPending = null;
    this._pendingId = null;
    this.finished = false;
    this.hitstop = 0; this.slowmo = 0; this.fade = 0.45;
    this.evacuating = false;
    this._openingCard = true;
    this._sfxQueue = null;
    this._lastResultNotice = '';
    if (this.levelup) this.levelup.close();
    this.result.close();
    this.scene = 'game';
    this.input.enabled = true;
    this.input.reset();
    if (this.camera) {
      this.camera.x = ship.x - this.camera.viewW / 2;
      this.camera.y = ship.y - this.camera.viewH / 2;
      if (this.camera._clamp) this.camera._clamp();
      if (this.camera.addShake) this.camera.addShake(4);
    }

    
    if (cfg.supply && typeof this._spawnItemWave === 'function') {
      try { this._spawnItemWave(); } catch (e) {  }
    }
    if (!this._llNoItems && Array.isArray(this.itemNodes)) {
      this.itemNodes.push({ x: ship.x + 46, y: ship.y + 22, kind: 'repair', taken: false });
      if (map) map.itemNodes = this.itemNodes;
    }

    const text = target === 2
      ? `深渊续行 · 撑过 ${cfg.duration} 秒 · 船体上限 -${Math.round((cfg.hpCost || 0) * 100)}%`
      : `海眼开启 · 撑过 ${cfg.duration} 秒 · ${this.boss ? `${this.boss.bossName}再度上涌` : '极限挑战'}`;
    this._banner(text, target === 2 ? '#ffb08a' : '#e0b0ff', true);
    try {
      this.telemetry.event('endgame_enter', {
        layer: target, hp: Math.round(ship.hp), maxHp: ship.maxHp,
        kills: this.director.totalKills, time: +this.director.time.toFixed(1),
      });
    } catch (e) {  }
  }

  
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
        endgame: p.endgame ? { layer: p.endgame.layer | 0, lootText: p.endgame.lootText || '' } : null,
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
        bossRush: run.bossRush || null,
        shipId: run.shipId || '',
        tideTier: run.tideTier | 0,
        contractsDone: run.contractsDone | 0,
        masteryXp: run.masteryXp | 0,
        masteryMul: run.masteryMul || 1,
        masteryLevelBefore: run.masteryLevelBefore | 0,
        masteryLevelAfter: run.masteryLevelAfter | 0,
        endgameLayer: run.endgameLayer | 0,
        lootText: run.lootText || '',
      } : null,
    };
    savePending(data);
  }

  
  _onPendingChanged() {
    this._savePendingRun();
  }

  _revive() {
    const r = super._revive();
    this._llPending = null; 
    clearPending();
    return r;
  }

  _nextUnlockHint() {
    const ups = (CONFIG.meta && CONFIG.meta.upgrades) || {};
    const meta = this.meta;
    if (!meta || typeof meta.level !== 'function') return '';
    const rows = Object.keys(ups).map((id) => ({ id, ...ups[id], lv: meta.level(id) }));
    const locked = rows.filter((r) => r.lv < r.max && (String(r.id).endsWith('Unlock') || r.id === 'hull' || r.id === 'sail'));
    if (!locked.length) return '';
    const costOf = (r) => (Array.isArray(r.cost) ? (r.cost[r.lv] || 0) : 0);
    const afford = locked.filter((r) => (meta.relics || 0) >= costOf(r));
    const pick = afford[0] || locked.slice().sort((a, b) => costOf(a) - costOf(b))[0];
    const need = Math.max(0, costOf(pick) - (meta.relics || 0));
    return need > 0 ? `船坞「${pick.name}」还差 ${need} 遗物` : `船坞已可解锁「${pick.name}」`;
  }

  _modeNextStep() {
    const modeId = (this.mode && this.mode.id) || 'solo';
    if (modeId === ENDLESS.id) {
      const st = (this._llEndless && this._llEndless.stage) || 0;
      const nextMod = endlessModAt(st + 1);
      const nextBoss = endlessBossAt(st + 1);
      const bossName = (BIOME_BOSSES[nextBoss] || {}).name || nextBoss;
      return { title: `下一局试什么 · 无尽第 ${st + 1} 段「${nextMod ? nextMod.name : '轮换'}」：${nextMod ? nextMod.rule : '换海况'}（海兽 ${bossName}）` };
    }
    if (modeId === DAILY_TIDE.id && this._b1 && this._b1.plan) {
      const plan = this._b1.plan;
      const sum = tideTodaySummary(this._b1.day);
      return { title: `下一局试什么 · 今日同种子再战：${plan.contractText}｜词缀「${plan.affixName}」${sum.best ? `（今日最佳 ${sum.best.score}）` : ''}` };
    }
    if (this._llChallenge) {
      const ch = this._llChallenge;
      return { title: ch.key === 'no_supply'
        ? '下一局试什么 · 断粮航线没有补给：优先舷炮装填/撞角/寒潮，少拿依赖道具的组合'
        : '下一局试什么 · 残躯试航先保船体：寒潮/修理包/救生筏，再谈输出' };
    }
    if (modeId === 'coop') {
      return { title: '下一局试什么 · 两船贴近同时冲刺展开潮汐弦，或分头清两侧鱼群' };
    }
    if (modeId === 'solo') {
      const hint = this._nextUnlockHint();
      return { title: `下一局试什么 · 换一艘船或一条流派再开一局${hint ? `；${hint}` : ''}` };
    }
    return null;
  }

  _pauseTap(x, y) {
    const b = this._pauseBtns;
    if (b) {
      const hit = (r) => {
        if (!r) return false;
        const hw = Math.max(r.w, 44), hh = Math.max(r.h, 44);
        const hx = r.x - (hw - r.w) / 2, hy = r.y - (hh - r.h) / 2;
        return x >= hx && x <= hx + hw && y >= hy && y <= hy + hh;
      };
      if (hit(b.menu) && this.scene === 'game' && !this.finished) {
        const keep = this.mode && this.mode.id === ENDLESS.id;
        const b1 = this._b1 && (this._b1.id === DAILY_TIDE.id || this._b1.id === BOSS_RUSH.id);
        if (keep || b1) {
          try {
            this._finishRun(false);
            this._settleRun();
          } catch (e) {  }
        }
      }
    }
    return super._pauseTap(x, y);
  }

  _resultStats(opts = {}) {
    const s = super._resultStats(opts);
    if (!s) return s;
    const b = this._b1;
    if (b && b.id === 'boss_rush') {
      const total = b.order.length;
      const cleared = Math.min(total, b.cleared | 0);
      const grade = b.grade || 'C';
      const review = b.review || null;
      const sum = bossRushSummary();
      const bestScore = Math.max(sum.bestScore || 0, b.finalScore || 0);
      const bestGrade = (b.finalScore || 0) > (sum.bestScore || 0) ? grade : (sum.bestGrade || grade);
      const failIdx = b.failBoss && b.failBoss.index != null ? b.failBoss.index : Math.min(total - 1, cleared);
      const failName = (b.failBoss && b.failBoss.name) || (b.names && b.names[failIdx]) || '';
      s.lb = null;
      s.canRevive = false;
      s.daily = null;
      s.againLabel = '再战一轮';
      s.b1 = {
        kind: 'boss_rush',
        grade,
        review,
        headline: s.win ? '试炼通过' : '试炼中断',
        sub: s.win
          ? `五王皆斩 · 评级 ${grade} · 用时 ${b.finalTime != null ? b.finalTime : (s.time || 0)}s · 余血 ${b.finalHpPct != null ? b.finalHpPct : 0}%`
          : ((b.failReason || '').includes('止步第')
            ? `${b.failReason} · 评级 ${grade}`
            : `止步第 ${failIdx + 1} 王「${failName}」· ${b.failReason || '船体耗尽'} · 评级 ${grade}`),
        title: `海王试炼 · 击破 ${cleared}/${total} · 评级 ${grade}`,
        short: `海王试炼 · 评级 ${grade}${b.newBest ? ' · 新纪录' : ''} · 本地最佳 ${bestScore} 分（${bestGrade}）`,
        lines: review ? [review.why, review.gap, review.next] : [
          `击破 ${cleared}/${total} 王 · 评级 ${grade}`,
          `每斩回血 ${Math.round(BOSS_RUSH.heal * 100)}% · 三选一强化 ${Math.min(cleared, total - 1)} 次`,
          '五王二阶段可读 · 失败可「再战一轮」',
        ],
        summary: { ...sum, bestScore, bestGrade, bestCleared: Math.max(sum.bestCleared || 0, cleared) },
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
        sub: `今日种子 ${plan.seed} · 词缀「${plan.affixText || plan.affixName}」`,
        title: `每日潮汐 · 今日种子 ${plan.seed}`,
        short: first
          ? `首次结果已记录 · 契约 ${plan.contractNames.join('/')} · 今日重玩不计奖励`
          : `今日已挑战 · 本次为练习不计奖励 · 今日最佳 ${sum.best ? sum.best.score : 0}`,
        lines: [
          `种子 ${plan.seed} · 词缀「${plan.affixText || plan.affixName}」`,
          `契约 ${plan.contractText}`,
          plan.rewardText || '今日首次结果已记录（重玩不计奖励）',
          first ? '今日首次结果已记录（重玩不计奖励）' : `今日已挑战 · 最佳 ${sum.best ? sum.best.score : 0}`,
        ],
      };
    }
    if (s && this._pending && this._pending.endgame) {
      const eg = this._buildEndgameView();
      if (eg) s.endgame = eg;
    }
    if (s && !(b && b.id === 'boss_rush')) {
      const ns = this._modeNextStep();
      if (ns) s.nextStep = ns;
    }
    return s;
  }

  _settleRun() {
    
    const claimed = !!this._pendingId && readClaim() === this._pendingId;
    if (claimed) {
      clearPending();
      this._pending = null;
      this._llPending = null;
      this._pendingId = null;
      
      try { this.meta._load(); } catch (e) {  }
      try { this.archive.reload(); } catch (e) {  }
      try { this.lb._load(); } catch (e) {  }
      if (this.menu) {
        try { this.menu.career = Career.load(); } catch (e) {  }
        try { if (this.menu.archive) this.menu.archive.reload(); } catch (e) {  }
      }
      return null;
    }
    
    clearPending();
    const pending = this._pending;
    const eg = pending && pending.endgame;
    if (eg && (eg.layer | 0) >= 2) {
      
      const run = this._llPending;
      this._pending = null;
      this._llPending = null;
      this._pendingId = null;
      try {
        const relics = Math.max(0, Math.min(999999, pending.relics | 0));
        if (relics) this.meta.addRelics(relics);
        this.archive.recordEndgame(eg.layer | 0, {
          win: !!pending.win,
          kills: pending.kills | 0,
          score: pending.score | 0,
          time: Number(pending.time) || 0,
          bossKills: pending.bossKills | 0,
          achIds: run && Array.isArray(run.achIds) ? run.achIds : [],
        });
      } catch (e) {  }
      if (this.menu) {
        try { this.menu.career = Career.load(); } catch (e) {  }
        try { if (this.menu.archive) this.menu.archive.reload(); } catch (e) {  }
      }
      return null;
    }
    const b1 = this._b1;
    const pendingRun = this._llPending;
    const rank = super._settleRun();
    const run = this._llPending || pendingRun;
    this._llPending = null;
    this._pendingId = null;
    if (b1 && b1.id === 'boss_rush' && run && run.bossRush) {
      try { recordBossRushResult(run.bossRush); } catch (e) {  }
    }
    if (b1 && b1.id === 'daily_tide' && pending) {
      try {
        recordTideResult({
          day: b1.day, win: !!pending.win, score: pending.score | 0,
          time: Number(pending.time) || 0, relics: pending.relics | 0,
          bossKills: pending.bossKills | 0,
        });
      } catch (e) {  }
    }
    if (run) {
      try { this.archive.record(run); } catch (e) {  }
    } else if (pending) {
      
      try {
        this.archive.record({
          win: !!pending.win, kills: pending.kills | 0, score: pending.score | 0,
          time: Number(pending.time) || 0, bossKills: pending.bossKills | 0,
        });
      } catch (e) {  }
    }
    
    try { Career.assertConsistent('结算后'); } catch (e) {  }
    
    if (this.menu) {
      try { if (this.menu.archive) this.menu.archive.reload(); } catch (e) {  }
    }
    return rank;
  }
}
