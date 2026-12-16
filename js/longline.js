// 长线内容接入层：用 Game 子类挂载图鉴/成就/挑战/无尽，不直接改 game.js 与界面文件。
// 说明：menu.js / hud.js / result.js 正由另一条线修改，这里只调用它们已有的公开方法
// （hud.onEvent / result.flashNotice / menu.modes 数据），不覆盖它们的渲染与布局。
import { Game } from './game.js';
import { Archive } from './archive.js';
import { Career } from './career.js';
import { evaluate, namesOf } from './achievements.js';
import { CHALLENGES, CHALLENGE_ORDER, challengeOfMode, ChallengeMode } from './challenges.js';
import { ENDLESS, EndlessMode } from './endless.js';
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
      if (d.solo) {
        this.lb.submit(d.seed || this.seed, {
          score: p.score | 0, kills: p.kills | 0,
          level: p.level | 0, time: Number(p.time) || 0,
        });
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
    const ch = challengeOfMode(id);
    if (id === ENDLESS.id) {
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

  _evolve(player = this.players[0], kind = 'broadside') {
    const r = super._evolve(player, kind);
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
    if (this._tideMods && this._worldRegion && this._tideMods.tier > 0) {
      ex.phase = `${ex.phase} · ${this._tideMods.name}`;
    }
    return ex;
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
    const rank = super._settleRun();
    const run = this._llPending;
    this._llPending = null;
    this._pendingId = null;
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
