// 潮汐契约：局内一次「要不要接」的赌注，不是数值 buff 换皮。
// 只新增本文件 + root game.js 一处入口接线；不改 js/game.js 战斗逻辑、不动 levelup.js、不改 UI 布局。
// 三契约：重潮（敌强换遗物/卡质）、静海（封炮换静默结算）、献祭（船体/补给换不可逆进化）。
import { WorldGame } from './worldgame.js';
import { CONFIG } from './config.js';
import { WEAPON_DESC, WEAPON_COST, MAP_ORDER, MAPS } from './codexdata.js';
import { theme } from './theme.js';
import { readStored } from './storage.js';
import { mulberry32, hashSeed } from './rng.js';

const STORE_KEY = 'nuchaogufan_contracts_v1';
const STORE_VERSION = 1;
const DECISION_TIME = 5;      // 卡面停留/犹豫时间；超时视为拒绝，不扣任何东西
const CALM_INTERVAL = 10;     // 静海结算：每存活 10 秒
const CALM_RELIC_STEP = 4;    // 每 10 秒 +4 遗物
const CALM_WIN_MUL = 1.5;     // 撤离成功再 ×1.5
const HEAVY_RELIC_MUL = 1.35; // 重潮：遗物结算 +35%
const SAC_HULL_CUT = 0.25;    // 献祭：最大船体 -25%
const SAC_NO_ITEM_CUT = 0.10; // 无补给可献时再扣 10% 最大船体

// 契约定义：卡面文案 = 一句话规则 + 代价 + 收益；出现时机与概率都在数据里，文案/报告/校验同源。
export const CONTRACT_ORDER = ['heavyTide', 'calmSea', 'sacrifice'];
export const CONTRACTS = {
  heavyTide: {
    id: 'heavyTide',
    name: '重潮契约',
    short: '重潮',
    tag: '险中求利',
    color: '#d8a36a',
    rule: '接下重潮：整局敌群更密、更凶，换来遗物与卡质提升。',
    cost: '代价：敌群刷新 +28%、同屏上限约 +15%、速度 +10%、伤害 +12%，整局不退潮。',
    benefit: '收益：遗物结算 +35%；升级三选一优先补新武器/高质卡。',
    refuse: '拒绝：潮水照旧，不扣遗物、不扣船体。',
    offerAt: 55,
    chance: 0.80,
    codex: {
      hint: '在航行中遇到一次重潮契约',
      mechanic: '代价：敌群更密更凶 · 收益：遗物 +35% / 升级卡质提升',
      bio: '潮水压上来时不退，才会把海底的东西翻上甲板；只是下一次浪，也更高。',
    },
    effect: { spawn: 1.28, cap: 1.15, speed: 1.10, dmg: 1.12, relicMul: HEAVY_RELIC_MUL },
  },
  calmSea: {
    id: 'calmSea',
    name: '静海契约',
    short: '静海',
    tag: '封炮换粮',
    color: '#7fb8c8',
    rule: '封炮静海：本局所有主动武器停火，敌群变稀变慢；撑得越久，结算遗物越多。',
    cost: '代价：主动武器停火，放弃自动火力与击杀成长。',
    benefit: `收益：敌群刷新 -35%、同屏上限约 -25%、速度/伤害 -15%；每存活 ${CALM_INTERVAL} 秒 +${CALM_RELIC_STEP} 遗物，撤离成功再 ×${CALM_WIN_MUL}。`,
    refuse: '拒绝：炮口照常，不扣遗物、不扣船体。',
    offerAt: 70,
    chance: 0.80,
    codex: {
      hint: '在航行中遇到一次静海契约',
      mechanic: `代价：武器停火 · 收益：敌群变稀 / 每 ${CALM_INTERVAL} 秒 +${CALM_RELIC_STEP} 遗物`,
      bio: '海面真静下来时，连炮声都显得多余；不还手的人，才有资格把潮水带回去。',
    },
    effect: { spawn: 0.65, cap: 0.75, speed: 0.85, dmg: 0.85, weaponRate: 0, interval: CALM_INTERVAL, relicStep: CALM_RELIC_STEP, winMul: CALM_WIN_MUL },
  },
  sacrifice: {
    id: 'sacrifice',
    name: '献祭契约',
    short: '献祭',
    tag: '断腕换形',
    color: '#c07a86',
    rule: '黑潮献祭：以船体与补给为祭，立刻换来一次不可撤销的形态质变。',
    cost: '代价：最大船体 -25%，并失去 1 件已有补给（无补给则再扣 10% 最大船体），不可撤销。',
    benefit: '收益：舷侧火炮立刻进化为「连环炮阵」，不可退回。',
    refuse: '拒绝：船体与补给原样保留，不扣任何东西。',
    offerAt: 35,
    chance: 0.80,
    codex: {
      hint: '在航行中遇到一次献祭契约',
      mechanic: '代价：最大船体 -25% / 失去 1 件补给 · 收益：舷炮立刻进化',
      bio: '黑潮不收钱，只收船的一截龙骨和一件补给；换来的形态，写进船身就擦不掉。',
    },
    effect: { hullCut: SAC_HULL_CUT, noItemCut: SAC_NO_ITEM_CUT, evolve: 'broadside' },
  },
};

// 出现时机与概率统一挂到 trigger，报告/校验/卡面都读同一份数据。
for (const id of CONTRACT_ORDER) {
  const d = CONTRACTS[id];
  d.trigger = {
    at: d.offerAt,
    chance: d.chance,
    perRun: 1,
    timing: `局内第 ${d.offerAt} 秒 · 出现率 ${Math.round(d.chance * 100)}%`,
  };
}

// 图鉴对得上：把三张契约挂进 08 海图页（复用现有海图卡片，不新增页签/不改布局）。
// codexdata/archive 的 MAP_ORDER 是同一引用，Archive 白名单同步认这三个键。
function installCodex() {
  for (const id of CONTRACT_ORDER) {
    const def = CONTRACTS[id];
    if (!MAPS[id]) {
      MAPS[id] = {
        name: def.name,
        biome: '契约',
        img: '',
        hint: def.codex.hint,
        bio: def.codex.bio,
        intro: def.rule,
        win: '',
        lose: '',
        mechanic: def.codex.mechanic,
      };
    }
    if (!MAP_ORDER.includes(id)) MAP_ORDER.push(id);
  }
}
installCodex();

function clampCount(v) {
  const n = v | 0;
  return Math.max(0, Math.min(999999, n));
}

function readStore() {
  const blank = {
    v: STORE_VERSION,
    contract: {},
    runs: 0,
    last: null,
    history: [],
  };
  for (const id of CONTRACT_ORDER) blank.contract[id] = { offered: 0, accepted: 0, rejected: 0 };
  try {
    const raw = readStored(STORE_KEY, '');
    if (!raw) return blank;
    const d = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!d || typeof d !== 'object' || (d.v | 0) > STORE_VERSION) return blank;
    const src = d.contract && typeof d.contract === 'object' ? d.contract : {};
    for (const id of CONTRACT_ORDER) {
      const c = src[id] || {};
      blank.contract[id] = {
        offered: clampCount(c.offered),
        accepted: clampCount(c.accepted),
        rejected: clampCount(c.rejected),
      };
    }
    blank.runs = clampCount(d.runs);
    if (d.last && typeof d.last === 'object') {
      blank.last = {
        decisions: Array.isArray(d.last.decisions) ? d.last.decisions.slice(0, 6) : [],
        accepted: Array.isArray(d.last.accepted) ? d.last.accepted.slice(0, 3) : [],
        rejected: Array.isArray(d.last.rejected) ? d.last.rejected.slice(0, 3) : [],
        win: !!d.last.win,
        at: Math.max(0, Number(d.last.at) || 0),
      };
    }
    blank.history = Array.isArray(d.history) ? d.history.slice(-12).map((x) => ({
      seed: String((x && x.seed) || '').slice(0, 24),
      win: !!(x && x.win),
      decisions: Array.isArray(x && x.decisions) ? x.decisions.slice(0, 6) : [],
      at: Math.max(0, Number(x && x.at) || 0),
    })) : [];
    return blank;
  } catch (e) {
    return blank;
  }
}

function writeStore(data) {
  try { tt.setStorageSync(STORE_KEY, JSON.stringify(data)); } catch (e) { /* 存储失败不影响本局 */ }
}

function rrect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function wrapText(ctx, text, maxW, maxLines = 4) {
  const chars = Array.from(String(text || ''));
  const lines = [];
  let line = '';
  for (const ch of chars) {
    if (ch === '\n') { lines.push(line); line = ''; continue; }
    const test = line + ch;
    if (line && ctx.measureText(test).width > maxW) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
    if (lines.length >= maxLines) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && chars.length > lines.join('').length) {
    let last = lines[lines.length - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last}…`;
  }
  return lines;
}

export class Contracts {
  constructor(game) {
    this.game = game;
    this.store = readStore();
    this.runSerial = 0;
    this.t = 0;
    this.lastDirTime = 0;
    this.plans = [];
    this.offers = {};
    this.accepted = new Set();
    this.rejected = new Set();
    this.activeOffer = null;
    this.decisions = [];
    this.newCodex = new Set();
    this.cardBoosts = 0;
    this.sacrifice = null;
    this.offerLayout = null;
    this._rng = mulberry32(1);
    this._summaryCache = null;
  }

  resetRun() {
    const g = this.game;
    this.runSerial += 1;
    this.t = 0;
    this.lastDirTime = 0;
    this.offers = {};
    this.accepted = new Set();
    this.rejected = new Set();
    this.activeOffer = null;
    this.decisions = [];
    this.newCodex = new Set();
    this.cardBoosts = 0;
    this.sacrifice = null;
    this.offerLayout = null;
    this._summaryCache = null;
    this._finishBefore = null;
    const seed = `${g.seed || 'seed'}::contracts::${this.runSerial}`;
    this._rng = mulberry32(hashSeed(seed));
    this.plans = CONTRACT_ORDER
      .map((id) => ({ id, def: CONTRACTS[id], roll: this._rng(), offered: false, at: CONTRACTS[id].offerAt }))
      .sort((a, b) => a.at - b.at);
    this._wrapWeapons();
    this._wrapMode();
  }

  eligible(id) {
    const g = this.game;
    if (!g || g.online || !g.players || g.players.length !== 1) return false;
    // P18-INT2 接线：B1 海王试炼/每日潮汐是独立规则（每日自带契约池），不叠 A6 潮汐契约卡
    if (g._b1) return false;
    if (this.accepted.has(id) || this.offers[id]) return false;
    if (id === 'sacrifice') {
      const p = g.players[0];
      return !!(p && p.ship && p.cannon && !p.cannon.evolved && p.ship.maxHp > 1);
    }
    return true;
  }

  // 武器实例包一层射速倍率：静海契约（rate=0）时武器停火，不碰 weapons.js 数值。
  _wrapWeapons() {
    const g = this.game;
    const keys = ['cannon', 'lightning', 'lantern', 'dolphin', 'whirlpool', 'charge', 'frost', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong'];
    for (const p of g.players || []) {
      if (!p) continue;
      for (const key of keys) {
        const comp = p[key];
        if (!comp || typeof comp.update !== 'function' || comp._contractWrapped) continue;
        const orig = comp.update;
        comp.update = function updateWithContract(dt, ...args) {
          const rate = g.contracts ? g.contracts.weaponRate() : 1;
          if (!(rate > 0)) return undefined;
          return orig.call(this, dt * rate, ...args);
        };
        comp._contractWrapped = true;
      }
    }
  }

  // 模式压力倍率包一层：重潮/静海不改 config，只在 tunePhase 出口乘契约倍率。
  _wrapMode() {
    const g = this.game;
    const mode = g.mode;
    if (!mode || typeof mode.tunePhase !== 'function' || mode._contractWrapped) return;
    const orig = mode.tunePhase.bind(mode);
    mode.tunePhase = (phase) => (g.contracts ? g.contracts.tunePhase(orig(phase)) : orig(phase));
    mode._contractWrapped = true;
  }

  weaponRate() {
    return this.accepted.has('calmSea') ? 0 : 1;
  }

  tunePhase(out) {
    if (!out) return out;
    let spawnRate = out.spawnRate;
    let cap = out.cap;
    let speedMul = out.speedMul;
    let dmgMul = out.dmgMul;
    if (this.accepted.has('heavyTide')) {
      const e = CONTRACTS.heavyTide.effect;
      spawnRate *= e.spawn;
      cap *= e.cap;
      speedMul *= e.speed;
      dmgMul *= e.dmg;
    }
    if (this.accepted.has('calmSea')) {
      const e = CONTRACTS.calmSea.effect;
      spawnRate *= e.spawn;
      cap *= e.cap;
      speedMul *= e.speed;
      dmgMul *= e.dmg;
    }
    return {
      ...out,
      spawnRate,
      cap: Math.max(6, Math.round(cap)),
      speedMul,
      dmgMul,
    };
  }

  isBlocking() {
    const g = this.game;
    if (!this.activeOffer) return false;
    if (!g || g.scene !== 'game' || g.finished) {
      this.activeOffer = null;
      return false;
    }
    if (g.levelup && g.levelup.active) return false;
    return true;
  }

  updateOffer(dt) {
    const o = this.activeOffer;
    if (!o) return;
    o.t += dt;
    if (o.t >= DECISION_TIME) {
      this.resolve(o.id, false, 'timeout');
    }
  }

  // 每帧在 super.update 之后调用：用导演时钟推进契约计时（升级/顿帧暂停时不计）。
  // 与 B2R runEvents 同帧到点：super.update 先落事件，再由这里开契约卡；契约卡绘制在
  // 世界/事件圈之上，且下一帧 ContractGame.update 因 isBlocking() 直接返回（事件计时冻结），
  // 因此同一帧出现时**契约先弹**，契约解决后事件圈原样继续。
  afterUpdate() {
    const g = this.game;
    if (!g || g.scene !== 'game' || g.finished || g.online || g.players.length !== 1) return;
    const now = g.director ? g.director.time : 0;
    const delta = Math.max(0, Math.min(0.25, now - this.lastDirTime));
    this.lastDirTime = now;
    this.t += delta;
    if (this.activeOffer) return;
    if (g.levelup && g.levelup.active) return;
    if (g.players[0] && (g.players[0].wreck || g.players[0].ship.hp <= 0)) return;
    for (const plan of this.plans) {
      if (plan.offered || this.t < plan.at) continue;
      plan.offered = true;
      if (plan.roll >= plan.def.chance) continue;
      if (!this.eligible(plan.id)) continue;
      this.openOffer(plan.id);
      break;
    }
  }

  openOffer(id) {
    const def = CONTRACTS[id];
    if (!def) return false;
    this.activeOffer = { id, def, t: 0, duration: DECISION_TIME };
    this.offers[id] = 'pending';
    this.store.contract[id].offered = clampCount((this.store.contract[id].offered | 0) + 1);
    writeStore(this.store);
    if (this.game.sound && this.game.sound.play) {
      try { this.game.sound.play('ui'); } catch (e) { /* 忽略音效失败 */ }
    }
    return true;
  }

  onOfferTap(x, y, primary = true) {
    const o = this.activeOffer;
    if (!o) return false;
    if (!primary) return true;
    this._layoutCard();
    const l = this.offerLayout;
    if (l && l.accept && x >= l.accept.x && x <= l.accept.x + l.accept.w && y >= l.accept.y && y <= l.accept.y + l.accept.h) {
      this.resolve(o.id, true, 'tap');
    } else if (l && l.reject && x >= l.reject.x && x <= l.reject.x + l.reject.w && y >= l.reject.y && y <= l.reject.y + l.reject.h) {
      this.resolve(o.id, false, 'tap');
    }
    return true; // 契约面板是模态：吞掉其他点击，避免误触局内操作
  }

  resolve(id, accept, reason = 'tap') {
    const def = CONTRACTS[id];
    const o = this.activeOffer;
    if (!def || !o || o.id !== id) return false;
    this.activeOffer = null;
    this.offerLayout = null;
    const g = this.game;
    let detail = null;
    if (accept) {
      if (id === 'heavyTide') {
        this.accepted.add(id);
        this.offers[id] = 'accepted';
        detail = { type: 'heavyTide' };
      } else if (id === 'calmSea') {
        this.accepted.add(id);
        this.offers[id] = 'accepted';
        detail = { type: 'calmSea' };
      } else if (id === 'sacrifice') {
        detail = this._applySacrifice();
        if (detail) {
          this.accepted.add(id);
          this.offers[id] = 'accepted';
        }
      }
      if (!detail) return false; // 不满足条件就不成交、也不扣东西
      this.store.contract[id].accepted = clampCount((this.store.contract[id].accepted | 0) + 1);
    } else {
      this.offers[id] = 'rejected';
      this.rejected.add(id);
      this.store.contract[id].rejected = clampCount((this.store.contract[id].rejected | 0) + 1);
    }
    this.decisions.push({ id, accept: !!accept, at: Number(this.t.toFixed(2)), reason, detail });
    writeStore(this.store);
    this._unlockCodex(id);
    this._banner(
      accept
        ? `契约成立 · ${def.name}｜${def.short}生效`
        : `已拒绝 · ${def.name}｜不扣任何东西`,
      accept ? def.color : 'rgba(200,220,224,0.86)',
      true
    );
    if (g.sound && g.sound.play) {
      try { g.sound.play(accept ? 'item' : 'ui'); } catch (e) { /* 忽略 */ }
    }
    return true;
  }

  _applySacrifice() {
    const g = this.game;
    const p = g.players && g.players[0];
    if (!p || !p.ship || !p.cannon || p.cannon.evolved) return null;
    const ship = p.ship;
    const beforeMax = ship.maxHp;
    const beforeHp = ship.hp;
    const cut = Math.max(1, Math.round(beforeMax * SAC_HULL_CUT));
    ship.maxHp = Math.max(1, beforeMax - cut);
    ship.hp = Math.max(1, Math.min(ship.hp, ship.maxHp));
    let item = null;
    if (Array.isArray(p.items) && p.items.length) {
      item = p.items.pop() || null;
    } else {
      const extra = Math.max(1, Math.round(ship.maxHp * SAC_NO_ITEM_CUT));
      ship.maxHp = Math.max(1, ship.maxHp - extra);
      ship.hp = Math.max(1, Math.min(ship.hp, ship.maxHp));
    }
    g._evolve(p, 'broadside');
    this.sacrifice = {
      maxHpBefore: Math.round(beforeMax),
      maxHpAfter: Math.round(ship.maxHp),
      hpBefore: Math.round(beforeHp),
      hpAfter: Math.round(ship.hp),
      itemLost: item,
      extraHullCut: item ? 0 : SAC_NO_ITEM_CUT,
      evolved: 'broadside',
    };
    return this.sacrifice;
  }

  _unlockCodex(id) {
    const g = this.game;
    if (!id || !MAPS[id]) return;
    const arc = g.archive;
    if (arc && arc.data) {
      if (!arc.data.maps || typeof arc.data.maps !== 'object') arc.data.maps = {};
      if (!((arc.data.maps[id] | 0) > 0)) this.newCodex.add(id);
      arc.data.maps[id] = Math.max(1, (arc.data.maps[id] | 0) + 1);
      try { if (arc.save) arc.save(); } catch (e) { /* 落库失败不影响本局 */ }
      if (g.menu && g.menu.archive && g.menu.archive !== arc) {
        try { g.menu.archive.reload(); } catch (e) { /* ignore */ }
      }
    }
  }

  _banner(text, color, long = true) {
    const g = this.game;
    if (g && g.hud && g.hud.onEvent) {
      try { g.hud.onEvent({ type: 'banner', text, color, long }); } catch (e) { /* ignore */ }
    }
  }

  // 重潮契约的卡质提升：升级三选一若全是普通卡，补一张可实战的新武器/高质卡。
  afterChoices(p) {
    if (!this.accepted.has('heavyTide')) return;
    const g = this.game;
    const lv = g.levelup;
    if (!lv || !lv.active || !Array.isArray(lv.choices) || !lv.choices.length) return;
    const choices = lv.choices;
    const isHigh = (c) => !!(c && (c.evolve || c.rarity === 'newWeapon' || c.oneAway));
    if (choices.some(isHigh)) return;
    const card = this._pickHighCard(p, choices);
    if (!card) return;
    let idx = choices.findIndex((c) => c && c.id === 'repair');
    if (idx < 0) idx = choices.length - 1;
    choices[idx] = card;
    try { g._markChoices(p, choices); } catch (e) { /* 标记失败沿用原卡 */ }
    this.cardBoosts += 1;
  }

  _pickHighCard(p, choices) {
    const W = CONFIG.weapons || {};
    const BF = CONFIG.buildFocus || {};
    const passiveSet = new Set(BF.passives || []);
    const slots = BF.slots || { weapons: 4, passives: 3 };
    const w = (p && p.weapons) || {};
    const taken = new Set((choices || []).map((c) => c && c.id).filter(Boolean));
    let ownedActive = 0;
    for (const id of Object.keys(W)) if (!passiveSet.has(id) && (w[id] | 0) > 0) ownedActive++;
    if (ownedActive < (slots.weapons || 4)) {
      for (const id of Object.keys(W)) {
        if (passiveSet.has(id) || taken.has(id)) continue;
        if ((w[id] | 0) > 0) continue;
        if (typeof W[id].maxLevel === 'number' && 0 >= W[id].maxLevel) continue;
        const name = W[id].name || id;
        const desc = WEAPON_DESC[id] ? `${WEAPON_DESC[id]} ${WEAPON_COST[id] || ''}`.trim() : (W[id].desc || '');
        return { kind: id, id, title: `获得 ${name}`, desc, level: '新武器 · 契约保底' };
      }
    }
    // 武器槽满：补一张未满级的被动/已有武器升级，仍高于普通修理卡
    for (const id of Object.keys(W)) {
      if (taken.has(id)) continue;
      if ((w[id] | 0) >= (W[id].maxLevel || 0)) continue;
      const lv = (w[id] | 0);
      if (lv <= 0 && passiveSet.has(id)) continue;
      return {
        kind: id, id,
        title: lv === 0 ? `获得 ${W[id].name || id}` : (W[id].name || id),
        desc: lv === 0 ? (WEAPON_DESC[id] || W[id].desc || '') : (W[id].desc || '升级'),
        level: lv === 0 ? '新武器' : `Lv${lv} → Lv${lv + 1}`,
      };
    }
    return null;
  }

  // 结算：把契约收益写回待结算数据；拒绝/未遇不产生任何扣项。
  onFinishRun(win) {
    const g = this.game;
    const p = g._pending;
    if (!p) return;
    const before = { relics: p.relics | 0, score: p.score | 0 };
    this._finishBefore = before;
    let relics = p.relics | 0;
    let score = p.score | 0;
    const time = Number(p.time) || 0;
    const calmTicks = Math.floor(Math.max(0, time) / CALM_INTERVAL);
    const calmBonus = this.accepted.has('calmSea') ? calmTicks * CALM_RELIC_STEP : 0;
    if (this.accepted.has('calmSea')) {
      relics = Math.round((relics + calmBonus) * (win ? CALM_WIN_MUL : 1));
    }
    if (this.accepted.has('heavyTide')) {
      relics = Math.round(relics * HEAVY_RELIC_MUL);
    }
    p.relics = Math.max(0, relics);
    p.score = Math.max(0, score);
    p.contract = this.summary(win, { before, calmTicks, calmBonus });
    p.contractLog = this.decisions.map((d) => ({ id: d.id, accept: d.accept, reason: d.reason }));
    // 结算页图鉴解锁数：把本局首次收录的契约算进去
    if (g.result && this.newCodex.size) {
      const names = [...this.newCodex].map((id) => CONTRACTS[id] ? CONTRACTS[id].name : id);
      g.result.codexNew = (g.result.codexNew || 0) + names.length;
      if (Array.isArray(g.result._codexNames)) g.result._codexNames = [...names, ...g.result._codexNames];
    }
    // 落库/待结算快照同步
    if (typeof g._onPendingChanged === 'function') {
      try { g._onPendingChanged(); } catch (e) { /* ignore */ }
    }
    this._recordStoreFinish(win);
    if (g.result && g.result.active) {
      try { g.result.refresh(g._resultStats()); } catch (e) { /* ignore */ }
    }
  }

  _recordStoreFinish(win) {
    const g = this.game;
    const decisions = this.decisions.map((d) => ({ id: d.id, accept: d.accept, reason: d.reason }));
    const accepted = decisions.filter((d) => d.accept).map((d) => d.id);
    const rejected = decisions.filter((d) => !d.accept).map((d) => d.id);
    this.store.runs = clampCount((this.store.runs | 0) + 1);
    this.store.last = { decisions, accepted, rejected, win: !!win, at: Date.now() };
    this.store.history = [...(this.store.history || []).slice(-11), {
      seed: String(g.seed || '').slice(0, 24),
      win: !!win,
      decisions,
      at: Date.now(),
    }];
    writeStore(this.store);
    this._summaryCache = this.store.last;
  }

  summary(win, extra = {}) {
    const p = this.game && this.game._pending;
    const time = p ? (Number(p.time) || 0) : 0;
    const calmTicks = Number.isFinite(extra.calmTicks)
      ? extra.calmTicks
      : Math.floor(Math.max(0, time) / CALM_INTERVAL);
    const calmBonus = Number.isFinite(extra.calmBonus)
      ? extra.calmBonus
      : (this.accepted.has('calmSea') ? calmTicks * CALM_RELIC_STEP : 0);
    const accepted = [...this.accepted].map((id) => CONTRACTS[id]);
    const rejected = this.decisions.filter((d) => !d.accept).map((d) => CONTRACTS[d.id]);
    const bits = [];
    if (this.accepted.has('heavyTide')) bits.push(`重潮：遗物 +35%`);
    if (this.accepted.has('calmSea')) bits.push(`静海：结算 +${calmBonus} 遗物${win ? ' ×1.5' : ''}`);
    if (this.accepted.has('sacrifice')) {
      const s = this.sacrifice;
      bits.push(`献祭：船体 ${s ? `${s.maxHpBefore}→${s.maxHpAfter}` : '已扣'} · 舷炮已进化`);
    }
    const rejectedNames = rejected.map((d) => d.short).join('/');
    let title = '潮汐契约';
    if (accepted.length) title = `潮汐契约 · ${accepted.map((d) => d.short).join('/')}`;
    else if (rejected.length) title = '潮汐契约 · 已拒绝（不扣东西）';
    else title = '潮汐契约 · 本局未遇';
    let short = '';
    if (bits.length) short = bits.join(' · ');
    else if (rejected.length) short = `拒绝 ${rejectedNames} · 遗物与船体原样`;
    else short = '本局没有遇到潮汐契约';
    const beforeRelics = extra.before ? extra.before.relics : (this._finishBefore ? this._finishBefore.relics : null);
    return {
      win: !!win,
      title,
      short,
      accepted: accepted.map((d) => d.id),
      rejected: rejected.map((d) => d.id),
      decisions: this.decisions.map((d) => ({ id: d.id, accept: d.accept, reason: d.reason })),
      bonus: {
        calmTicks,
        calmBonus,
        heavyRelicMul: this.accepted.has('heavyTide') ? HEAVY_RELIC_MUL : 1,
        relicsBefore: beforeRelics,
        relicsAfter: p ? (p.relics | 0) : null,
      },
      sacrifice: this.sacrifice,
    };
  }

  resultCard(win) {
    if (!this.decisions.length && !this.accepted.size) return null;
    const s = this.summary(win);
    return { title: s.title, short: s.short, lines: [s.short] };
  }

  // 供结算覆盖/校验读取的当前局摘要（字段与图鉴/结算同源）。
  snapshot() {
    return {
      t: Number(this.t.toFixed(2)),
      plans: this.plans.map((p) => ({ id: p.id, at: p.at, chance: p.def.chance, roll: Number(p.roll.toFixed(3)), offered: p.offered })),
      offers: { ...this.offers },
      accepted: [...this.accepted],
      rejected: [...this.rejected],
      decisions: this.decisions.map((d) => ({ ...d })),
      activeOffer: this.activeOffer ? { id: this.activeOffer.id, t: Number(this.activeOffer.t.toFixed(2)) } : null,
      calmTicks: Math.floor(Math.max(0, (this.game && this.game._pending ? Number(this.game._pending.time) || 0 : 0)) / CALM_INTERVAL),
      cardBoosts: this.cardBoosts,
      sacrifice: this.sacrifice ? { ...this.sacrifice } : null,
      store: JSON.parse(JSON.stringify(this.store)),
    };
  }

  // ── 绘制：契约卡（沿用现有主题面板/按钮色，不动任何既有 UI 布局） ──
  _layoutCard() {
    const g = this.game;
    const w = g.viewW || 960;
    const h = g.viewH || 540;
    const cw = Math.min(560, Math.max(280, w - (w < 480 ? 24 : 40)));
    const ch = Math.min(h - 32, 372);
    const cx = Math.round((w - cw) / 2);
    const cy = Math.round(Math.max(16, (h - ch) / 2 - 4));
    const pad = w < 480 ? 18 : 22;
    const btnH = 42;
    const btnY = cy + ch - btnH - pad;
    const gap = 12;
    const bw = Math.max(104, (cw - pad * 2 - gap) / 2);
    const reject = { x: cx + pad, y: btnY, w: bw, h: btnH };
    const accept = { x: cx + cw - pad - bw, y: btnY, w: bw, h: btnH };
    this.offerLayout = { x: cx, y: cy, w: cw, h: ch, pad, reject, accept, btnY };
    return this.offerLayout;
  }

  renderOffer(ctx) {
    const o = this.activeOffer;
    if (!o) return;
    const g = this.game;
    const T = theme();
    const l = this._layoutCard();
    const def = o.def;
    const w = g.viewW || 960, h = g.viewH || 540;
    ctx.save();
    // 模态压暗：与升级三选一/结算同系深色遮罩
    ctx.fillStyle = T.scrim || 'rgba(3,9,9,0.90)';
    ctx.fillRect(0, 0, w, h);
    // 卡片
    rrect(ctx, l.x, l.y, l.w, l.h, 12);
    ctx.fillStyle = T.panel || 'rgba(8,20,18,0.97)';
    ctx.fill();
    ctx.strokeStyle = def.color || T.accent || '#6faf98';
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.globalAlpha = 1;
    // 内框线
    ctx.strokeStyle = T.line || 'rgba(150,180,168,0.32)';
    ctx.lineWidth = 1;
    rrect(ctx, l.x + 8, l.y + 8, l.w - 16, l.h - 16, 8);
    ctx.stroke();

    const left = l.x + l.pad;
    const maxW = l.w - l.pad * 2;
    let y = l.y + 36;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.accent || '#6faf98';
    ctx.font = `bold 11px ${T.font || 'sans-serif'}`;
    ctx.fillText(`潮 汐 契 约 · ${def.tag || ''}`, left, y);
    y += 28;
    ctx.fillStyle = T.ink || '#d6e2dc';
    ctx.font = `bold ${l.w < 360 ? 20 : 24}px ${T.font || 'sans-serif'}`;
    ctx.fillText(def.name, left, y);
    y += 10;
    ctx.strokeStyle = T.line || 'rgba(150,180,168,0.32)';
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left + maxW, y);
    ctx.stroke();
    y += 24;

    const block = (label, text, color) => {
      ctx.fillStyle = color;
      ctx.font = `bold 11px ${T.font || 'sans-serif'}`;
      ctx.fillText(label, left, y);
      y += 16;
      ctx.fillStyle = T.inkSoft || T.ink || '#b9c9c2';
      ctx.font = `${l.w < 400 ? 12 : 13}px ${T.font || 'sans-serif'}`;
      const lines = wrapText(ctx, text, maxW, 2);
      for (const ln of lines) {
        ctx.fillText(ln, left, y);
        y += l.w < 400 ? 17 : 19;
      }
      y += 8;
    };
    block('规 则', def.rule, T.ink || '#d6e2dc');
    block('代 价', def.cost, T.danger || '#b4655a');
    block('收 益', def.benefit, T.success || '#7fb39e');

    // 拒绝提示：不选/超时也不扣
    const secLeft = Math.max(0, Math.ceil(DECISION_TIME - o.t));
    ctx.fillStyle = T.dim || 'rgba(160,178,170,0.88)';
    ctx.font = `${l.w < 400 ? 10 : 11}px ${T.font || 'sans-serif'}`;
    ctx.fillText(`${def.refuse}　不选则 ${secLeft} 秒后自动拒绝`, left, l.btnY - 12);

    // 按钮：拒绝（描边） / 接受（实心主题色）
    const btn = (b, label, primary, color) => {
      rrect(ctx, b.x, b.y, b.w, b.h, 8);
      ctx.fillStyle = primary ? (T.primary || '#2c4a41') : (T.btnBg || 'rgba(6,16,14,0.64)');
      ctx.fill();
      ctx.strokeStyle = primary ? (T.primaryLine || 'rgba(140,180,164,0.42)') : (T.line || 'rgba(150,180,168,0.32)');
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = primary ? (T.primaryInk || '#e6f0eb') : (T.btnInk || '#c9d8d1');
      ctx.font = `bold 14px ${T.font || 'sans-serif'}`;
      ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    };
    btn(l.reject, '拒绝 · 不扣东西', false, def.color);
    btn(l.accept, '接受契约', true, def.color);
    ctx.restore();
  }

  // 世界海图上的契约印章：与结算/图鉴同名同源
  drawMapStamp(ctx, wm) {
    const mr = wm && wm.mapRect;
    if (!mr || mr.w < 220) return;
    const T = theme();
    const counts = this.store.contract || {};
    const got = CONTRACT_ORDER.filter((id) => (counts[id] && (counts[id].offered | 0) > 0)).length;
    const x = mr.x + mr.w - 156;
    const y = mr.y + mr.h - 54;
    ctx.save();
    rrect(ctx, x, y, 144, 42, 7);
    ctx.fillStyle = T.panel || 'rgba(8,20,18,0.97)';
    ctx.globalAlpha = 0.88;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = T.line || 'rgba(150,180,168,0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.accent || '#6faf98';
    ctx.font = `bold 10px ${T.font || 'sans-serif'}`;
    ctx.fillText(`潮汐契约 · 已遇 ${got}/3`, x + 10, y + 16);
    ctx.fillStyle = T.dim || 'rgba(160,178,170,0.88)';
    ctx.font = `9px ${T.font || 'sans-serif'}`;
    const last = this.store.last;
    let line = '尚未遇到契约';
    if (last && Array.isArray(last.decisions) && last.decisions.length) {
      const parts = last.decisions.map((d) => `${CONTRACTS[d.id] ? CONTRACTS[d.id].short : d.id}${d.accept ? '✓' : '×'}`);
      line = `上局：${parts.join(' ')}`;
    }
    ctx.fillText(line, x + 10, y + 31, 124);
    ctx.restore();
  }

  disposeRun() {
    this.activeOffer = null;
    this.offerLayout = null;
  }
}

// 入口接线：只替换 root game.js 的 WorldGame 导入一行；其余逻辑全在本文件。
export class ContractGame extends WorldGame {
  constructor(canvas, systemInfo) {
    super(canvas, systemInfo);
    this.tideContracts = new Contracts(this);
    // 输入只多一层：契约卡打开时只处理接受/拒绝；其余场景原样回落到世界层/Game。
    const baseTap = this.input.onTap;
    this.input.onTap = (x, y, primary = true) => {
      if (this.tideContracts && this.tideContracts.activeOffer) {
        return this.tideContracts.onOfferTap(x, y, primary);
      }
      return baseTap(x, y, primary);
    };
    // 海图上的契约印章：包一层 world.render，不动 worldmap.js 布局。
    if (this.world && typeof this.world.render === 'function') {
      const orig = this.world.render.bind(this.world);
      this.world.render = (ctx) => {
        orig(ctx);
        try { this.tideContracts.drawMapStamp(ctx, this.world); } catch (e) { /* ignore */ }
      };
    }
  }

  _resetRun() {
    super._resetRun();
    if (this.tideContracts) this.tideContracts.resetRun();
  }

  update(dt) {
    const c = this.tideContracts;
    if (c && c.isBlocking()) {
      c.updateOffer(dt);
      return;
    }
    super.update(dt);
    if (c) c.afterUpdate(dt);
  }

  _openChoices(player = this.players[0], opts = {}) {
    super._openChoices(player, opts);
    if (this.tideContracts) this.tideContracts.afterChoices(player);
  }

  _finishRun(win) {
    if (this.finished) return;
    if (this.tideContracts) this.tideContracts.disposeRun();
    super._finishRun(win);
    if (this.tideContracts) this.tideContracts.onFinishRun(!!win);
  }

  _resultStats(opts = {}) {
    const s = super._resultStats(opts);
    if (!s || !this.tideContracts) return s;
    const cs = this.tideContracts.resultCard(!!s.win);
    if (cs) {
      s.contract = this.tideContracts.summary(!!s.win);
      if (!s.nextStep) {
        s.nextStep = cs;
      } else {
        s.nextStep = {
          ...s.nextStep,
          short: `${s.nextStep.short ? `${s.nextStep.short} · ` : ''}${cs.short}`,
          lines: [...(s.nextStep.lines || []), ...(cs.lines || [])],
        };
      }
    }
    return s;
  }

  render() {
    super.render();
    if (this.tideContracts && this.tideContracts.activeOffer) {
      this.tideContracts.renderOffer(this.ctx);
    }
  }
}

export default ContractGame;

// 深海契约（P18-B5）：可选的风险/回报事件，出现率由海图潮汐档位决定（平潮 25% / 涨潮 55% / 怒潮 85%）。
// 契约不是强制规则：不签就完全没有负担；签约付一点船体，换分数与补给（断粮航线只换分数）。
export const CONTRACT_DEF = {
  id: 'contract',
  name: '深海契约',
  hint: '停船签约 · 付一点船体换补给与分数',
  color: '#e6c27a',
  radius: 74,
  hold: 1.15,
  spawnAt: 24,
  life: 86,
};

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class ContractBoard {
  constructor(map, seed, mods = null, opts = {}) {
    this.map = map;
    this.mods = mods || { contractChance: 0, reward: { contractScore: 120, contractItems: 1, contractHeal: 0.08, contractCost: 0.08 } };
    this.rng = mulberry32(hashSeed(`${seed || ''}::contracts`));
    this.t = 0;
    this.done = 0;
    this.declined = 0;
    this.offer = null;
    this.spawnAt = CONTRACT_DEF.spawnAt + this.rng() * 8;
    const chance = opts.force ? 1 : Math.max(0, Math.min(1, Number(this.mods.contractChance) || 0));
    this.rolled = this.rng();
    this.willOffer = this.rolled < chance;
    this.doneOffer = false;
    this._placed = false;
  }

  _place() {
    const m = this.map;
    const sp = (m.spawns && m.spawns[0]) || { x: m.center.x, y: m.center.y };
    let best = { x: m.center.x, y: m.center.y };
    for (let i = 0; i < 24; i++) {
      const a = this.rng() * TWO_PI;
      const d = 300 + this.rng() * 260;
      const x = clamp(sp.x + Math.cos(a) * d, 120, m.width - 120);
      const y = clamp(sp.y + Math.sin(a) * d, 120, m.height - 120);
      best = { x, y };
      let ok = true;
      for (const r of m.rocks || []) {
        if (r.sunk) continue;
        if (Math.hypot(x - r.x, y - r.y) < (r.r || 0) + 70) { ok = false; break; }
      }
      if (ok) break;
    }
    this.offer = {
      x: best.x, y: best.y,
      age: 0, hold: 0, used: false, dead: false,
      phase: this.rng() * TWO_PI,
    };
  }

  update(dt, game) {
    this.t += dt;
    if (game) {
      if (game._llRun) game._llRun.contracts = this.done;
      if (game._contracts === undefined) game._contracts = this.done;
    }
    if (!this.offer && this.willOffer && this.t >= this.spawnAt) {
      this._place();
      if (this.offer && game && game.hud && game.hud.onEvent) {
        game.hud.onEvent({
          type: 'banner',
          text: `深海契约浮现 · 停船签约（船体 −${Math.round((this.mods.reward.contractCost || 0.08) * 100)}% 换分数与补给）`,
          color: CONTRACT_DEF.color,
          long: true,
        });
      }
    }
    const ev = this.offer;
    if (!ev) return;
    if (ev.used) {
      ev.age += dt;
      if (ev.age > CONTRACT_DEF.life + 2) { ev.dead = true; this.offer = null; this.doneOffer = true; }
      return;
    }
    ev.age += dt;
    if (ev.age > CONTRACT_DEF.life) {
      ev.dead = true;
      this.offer = null;
      this.declined++;
      this.doneOffer = true;
      if (game && game.hud && game.hud.onEvent) {
        game.hud.onEvent({ type: 'banner', text: '深海契约沉回海底 · 未签约', color: '#8b9a94' });
      }
      return;
    }
    if (!game) return;
    let near = null, nd = Infinity;
    for (const p of game.players || []) {
      if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
      const d = Math.hypot(p.ship.x - ev.x, p.ship.y - ev.y);
      if (d <= CONTRACT_DEF.radius + 18 && d < nd) { nd = d; near = p; }
    }
    if (!near) { ev.hold = Math.max(0, ev.hold - dt * 1.6); return; }
    ev.hold = Math.min(CONTRACT_DEF.hold, ev.hold + dt);
    if (ev.hold < CONTRACT_DEF.hold) return;
    this._sign(ev, near, game);
  }

  _sign(ev, p, game) {
    ev.used = true;
    ev.age = 0;
    this.done += 1;
    const R = this.mods.reward || {};
    const s = p.ship;
    const cost = Math.max(0, Number(R.contractCost) || 0.08);
    if (s.hp > 1) s.hp = Math.max(1, s.hp - s.maxHp * cost);
    const heal = Math.max(0, Number(R.contractHeal) || 0);
    if (heal > 0) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * heal);
    const score = Math.max(0, R.contractScore | 0);
    if (game.hud) game.hud.score += score;
    game.eventScore = (game.eventScore || 0) + score;
    let dropped = 0;
    const wantItems = Math.max(0, R.contractItems | 0);
    if (!game._llNoItems && wantItems > 0 && Array.isArray(game.itemNodes)) {
      const kinds = ['repair', 'powder', 'sail', 'ghost', 'vortex', 'horn', 'stasis', 'sonar'];
      for (let i = 0; i < wantItems; i++) {
        const a = this.rng() * TWO_PI;
        const d = 34 + this.rng() * 44;
        game.itemNodes.push({
          x: clamp(ev.x + Math.cos(a) * d, 40, this.map.width - 40),
          y: clamp(ev.y + Math.sin(a) * d, 40, this.map.height - 40),
          kind: kinds[(this.done + i) % kinds.length], taken: false, fromEvent: 'contract',
        });
        dropped++;
      }
    } else {
      // 断粮航线：不给补给，改为折算分数，签约不亏
      game.hud.score += score;
      game.eventScore = (game.eventScore || 0) + score;
    }
    if (game._llRun) game._llRun.contracts = this.done;
    game._contracts = this.done;
    if (game.hud && game.hud.onEvent) {
      game.hud.onEvent({
        type: 'banner',
        text: `深海契约已签 · +${score} 分${dropped ? ` · 补给 ×${dropped}` : ''}`,
        color: CONTRACT_DEF.color,
        long: true,
      });
    }
    if (game.sound) game.sound.play('item');
    if (game.events) game.events.push({ type: 'contractSign', x: ev.x, y: ev.y, playerId: p.id });
  }

  render(ctx, cam, time = 0) {
    const ev = this.offer;
    if (!ev) return;
    const x = ev.x - cam.x, y = ev.y - cam.y;
    if (x < -160 || x > cam.viewW + 160 || y < -160 || y > cam.viewH + 160) return;
    const d = CONTRACT_DEF;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + ev.phase);
    ctx.save();
    ctx.globalAlpha = ev.used ? Math.max(0, 1 - ev.age / 1.4) : 1;
    ctx.translate(x, y);
    // 契约圈
    ctx.globalAlpha *= 0.30 + 0.10 * pulse;
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([9, 8]);
    ctx.beginPath(); ctx.arc(0, 0, d.radius, 0, TWO_PI); ctx.stroke();
    ctx.setLineDash([]);
    // 契印：菱形石板 + 中央金线
    ctx.globalAlpha = ev.used ? 0.35 : 0.95;
    ctx.rotate(time * 0.12 + ev.phase * 0.05);
    ctx.fillStyle = 'rgba(18,26,22,0.88)';
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(22, 0); ctx.lineTo(0, 26); ctx.lineTo(-22, 0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.rotate(-(time * 0.12 + ev.phase * 0.05));
    ctx.strokeStyle = '#ffe6a8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -13); ctx.lineTo(0, 13);
    ctx.moveTo(-9, 0); ctx.lineTo(9, 0);
    ctx.stroke();
    // 读条环
    if (!ev.used && ev.hold > 0.02) {
      const k = Math.min(1, ev.hold / d.hold);
      ctx.strokeStyle = '#ffe6a8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius + 12, -Math.PI / 2, -Math.PI / 2 + TWO_PI * k);
      ctx.stroke();
    }
    // 名称
    if (!ev.used) {
      ctx.rotate(-0);
      ctx.font = 'bold 12px "Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = d.name;
      const w = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(4,10,14,0.78)';
      ctx.fillRect(-w / 2, -d.radius - 30, w, 19);
      ctx.fillStyle = d.color;
      ctx.fillText(label, 0, -d.radius - 20);
    }
    ctx.restore();
  }
}
