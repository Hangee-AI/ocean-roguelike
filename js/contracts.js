


import { WorldGame } from './worldgame.js';
import { CONFIG } from './config.js';
import { WEAPON_DESC, WEAPON_COST, MAP_ORDER, MAPS } from './codexdata.js';
import { theme } from './theme.js';
import { readStored } from './storage.js';
import { mulberry32, hashSeed } from './rng.js';
import { COLOR as C, alpha as tokAlpha, FONT, TYPE } from './design/tokens.js';
import { PrimaryButton, SecondaryButton, PaperCard } from './design/components.js';
import { CardFrame } from './design/card.js';

const STORE_KEY = 'nuchaogufan_contracts_v1';
const STORE_VERSION = 1;
const CC = CONFIG.contracts || {};
const DRAFT_TIME = CC.draftSeconds || 8;
const DECISION_TIME = 5;
const HEAVY = CC.heavyTide || { spawn: 1.28, cap: 1.15, speed: 1.10, dmg: 1.12, relicMul: 1.35 };
const CALM = CC.calmSea || { spawn: 0.65, cap: 0.75, speed: 0.85, dmg: 0.85, weaponRate: 0, interval: 12, relicStep: 4, winMul: 1.5 };
const SAC = CC.sacrifice || { hullCut: 0.25, noItemCut: 0.10, evolve: 'broadside', supplyDebt: 1 };
const LEAK = CC.leakTide || {};
const BOUNTY = CC.bountyTide || {};
const LOOT = CC.lootTide || {};
const RIPEN = CC.ripenTide || {};
const SQUALL = CC.squallTide || {};
const CALM_INTERVAL = CALM.interval || 12;
const CALM_RELIC_STEP = CALM.relicStep || 4;
const CALM_WIN_MUL = CALM.winMul || 1.5;
const HEAVY_RELIC_MUL = HEAVY.relicMul || 1.35;
const SAC_HULL_CUT = SAC.hullCut || 0.25;
const SAC_NO_ITEM_CUT = SAC.noItemCut || 0.10;
const LOOT_SUPPLY = ['sail', 'vortex', 'powder', 'horn', 'recon', 'light', 'cloak', 'stasis', 'tar', 'bell', 'grapple', 'moor'];

export const CONTRACT_ORDER = ['heavyTide', 'calmSea', 'sacrifice', 'leakTide', 'bountyTide', 'lootTide', 'ripenTide', 'squallTide'];
export const CONTRACTS = {
  heavyTide: {
    id: 'heavyTide',
    name: '重潮契约',
    short: '重潮',
    tag: '险中求利',
    rarity: 'epic',
    starter: true,
    unlockAtRuns: 0,
    color: '#d8a36a',
    rule: '接下重潮：整局敌群更密、更凶，换来遗物与卡质提升。',
    ruleShort: '敌群更密更凶，换来遗物与卡质提升。',
    risk: '贪浪过头，船先被鱼群压沉。',
    openHint: '浪更高，甲板上的货也更厚。',
    hudShort: '敌密 · 遗物多',
    recall: '重潮：整局浪更急，遗物多收三成半。',
    icon: 'contract_heavyTide',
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
    effect: HEAVY,
  },
  calmSea: {
    id: 'calmSea',
    name: '静海契约',
    short: '静海',
    tag: '封炮换粮',
    rarity: 'rare',
    starter: true,
    unlockAtRuns: 0,
    color: '#7fb8c8',
    rule: '封炮静海：本局所有主动武器停火，敌群变稀变慢；撑得越久，结算遗物越多。',
    ruleShort: '主动武器停火，敌群变稀；撑久给遗物。',
    risk: '炮口哑了一整局，只能靠走位和船。',
    openHint: '封上炮口，听海替你算账。',
    hudShort: '封炮 · 撑久给遗物',
    recall: '静海：炮口封了一局，撑到撤离多领一份。',
    icon: 'contract_calmSea',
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
    effect: CALM,
  },
  sacrifice: {
    id: 'sacrifice',
    name: '献祭契约',
    short: '献祭',
    tag: '断腕换形',
    rarity: 'legendary',
    starter: true,
    unlockAtRuns: 0,
    color: '#c07a86',
    rule: '黑潮献祭：以船体与补给为祭，立刻换来一次不可撤销的形态质变。',
    ruleShort: '献出船体与补给，换一次舷炮进化。',
    risk: '船体短一截，补给少一件，退不回去。',
    openHint: '先疼一下，换炮口连成墙。',
    hudShort: '船短 · 舷炮已进化',
    recall: '献祭：船体 {maxHpBefore}→{maxHpAfter}，舷炮已进化。',
    icon: 'contract_sacrifice',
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
    effect: SAC,
  },
  leakTide: {
    id: 'leakTide',
    name: '残船契约',
    short: '残船',
    tag: '破釜沉舟',
    rarity: 'epic',
    starter: false,
    unlockAtRuns: 1,
    color: '#b87a6a',
    rule: '残船契约：船体不自修；船越残，火力航速越猛。',
    ruleShort: '船体不自修；船越残，火力航速越猛。',
    risk: '没得回血，挨一下少一下。',
    openHint: '别修了，趁船还浮着多打几炮。',
    hudShort: '不能修 · 残血更猛',
    recall: '残船：船一直漏，血越薄，炮越响。',
    icon: 'contract_leakTide',
    cost: '代价：船体自修、船体修补与修理/救生筏回血失效；道具池替换修船补给。',
    benefit: '收益：按已失船体比例提高伤害与航速。',
    refuse: '拒绝：船体与补给原样保留，不扣任何东西。',
    offerAt: 55,
    chance: 0.80,
    codex: {
      hint: '在开局三选一选中一次残船契约',
      mechanic: '代价：不能回血 · 收益：残血增伤增速',
      bio: '船壳一路漏水，炮手却把炮口压得更低——趁还浮着，再多打一炮。',
    },
    effect: LEAK,
  },
  bountyTide: {
    id: 'bountyTide',
    name: '悬赏契约',
    short: '悬赏',
    tag: '只打大货',
    rarity: 'epic',
    starter: false,
    unlockAtRuns: 2,
    color: '#c9a86a',
    rule: '悬赏契约：精英变多，杂鱼不值钱；斩精英掉遗物。',
    ruleShort: '精英变多，杂鱼不值钱；斩精英掉遗物。',
    risk: '清群变慢，杂鱼围上来只能硬躲。',
    openHint: '别追小虾，盯住带环的大鱼。',
    hudShort: '只斩精英掉遗物',
    recall: '悬赏：只认大货，斩了 {eliteKills} 条精英。',
    icon: 'contract_bountyTide',
    cost: '代价：普通鱼权重、经验与遗物收益下降。',
    benefit: '收益：精英权重与经验提升，击破精英结算遗物并提高补给掉落。',
    refuse: '拒绝：鱼群与奖励原样保留，不扣任何东西。',
    offerAt: 55,
    chance: 0.80,
    codex: {
      hint: '在开局三选一选中一次悬赏契约',
      mechanic: '代价：杂鱼不值钱 · 收益：精英变多并掉遗物',
      bio: '小虾再密也填不满舱底；赏牌只钉在大货身上，斩一条才记一笔。',
    },
    effect: BOUNTY,
  },
  lootTide: {
    id: 'lootTide',
    name: '贪潮契约',
    short: '贪潮',
    tag: '开箱招鱼',
    rarity: 'rare',
    starter: false,
    unlockAtRuns: 3,
    color: '#cfa25e',
    rule: '贪潮契约：货箱更多；开箱招鱼，开得多结算多。',
    ruleShort: '货箱更多；开箱招鱼，开得多结算多。',
    risk: '贪一箱，就可能被鱼围死。',
    openHint: '箱子多了，伸手前先看水纹。',
    hudShort: '开箱招鱼 · 多开多得',
    recall: '贪潮：开了 {lootOpened} 只箱，招来的鱼也记在账上。',
    icon: 'contract_lootTide',
    cost: '代价：开货箱会招来一小队伏兵，残血贪箱容易被围。',
    benefit: '收益：场上多出货箱，开箱给补给并累计结算遗物。',
    refuse: '拒绝：货箱与奖励原样保留，不扣任何东西。',
    offerAt: 55,
    chance: 0.80,
    codex: {
      hint: '在开局三选一选中一次贪潮契约',
      mechanic: '代价：开箱招伏兵 · 收益：多箱多补给 / 结算遗物',
      bio: '旧木箱半开着，箱缝里探出一截鱼鳍；手伸得越快，水面下的东西来得越早。',
    },
    effect: LOOT,
  },
  ripenTide: {
    id: 'ripenTide',
    name: '速成契约',
    short: '速成',
    tag: '少槽快进',
    rarity: 'rare',
    starter: false,
    unlockAtRuns: 4,
    color: '#9fb8a8',
    rule: '速成契约：进化免配套被动；代价是少一格被动槽。',
    ruleShort: '进化免配套被动；代价是少一格被动槽。',
    risk: '少一格被动，身板与续航都更薄。',
    openHint: '不等配套了，先让武器熟起来。',
    hudShort: '进化免被动 · 少槽',
    recall: '速成：进化没等配套被动，代价是少一格被动。',
    icon: 'contract_ripenTide',
    cost: '代价：被动槽少一格，身板与续航更薄。',
    benefit: '收益：所有进化只看武器等级，不再要求配套被动。',
    refuse: '拒绝：槽位与进化条件原样保留，不扣任何东西。',
    offerAt: 55,
    chance: 0.80,
    codex: {
      hint: '在开局三选一选中一次速成契约',
      mechanic: '代价：被动槽 -1 · 收益：进化免配套被动',
      bio: '不等配套被动凑齐，先让武器自己熟起来；代价是舱里少一格放别人的位置。',
    },
    effect: RIPEN,
  },
  squallTide: {
    id: 'squallTide',
    name: '赶潮契约',
    short: '赶潮',
    tag: '提前收网',
    rarity: 'epic',
    starter: false,
    unlockAtRuns: 5,
    color: '#8fa8c8',
    rule: '赶潮契约：风暴提前合拢；圈内更肥，圈外更险。',
    ruleShort: '风暴提前合拢；圈内更肥，圈外更险。',
    risk: '慢一步，就被风暴关在圈外。',
    openHint: '浪要收口，先把船往圈心挪。',
    hudShort: '风暴提前 · 圈内更肥',
    recall: '赶潮：风暴早收口，圈里的分更肥。',
    icon: 'contract_squallTide',
    cost: '代价：风暴提前来袭并缩小，圈外持续掉血。',
    benefit: '收益：风暴圈内击杀额外得分，圈内结算遗物提升。',
    refuse: '拒绝：风暴节奏原样保留，不扣任何东西。',
    offerAt: 55,
    chance: 0.80,
    codex: {
      hint: '在开局三选一选中一次赶潮契约',
      mechanic: '代价：风暴提前缩小 · 收益：圈内击杀与结算更肥',
      bio: '风暴不等人收帆，圈心只留一小块水面；早一步挪进去的，才能把分带出来。',
    },
    effect: SQUALL,
  },
};


for (const id of CONTRACT_ORDER) {
  const d = CONTRACTS[id];
  d.trigger = {
    at: d.offerAt,
    chance: d.chance,
    perRun: 1,
    timing: d.starter ? '开局三选一 · 始终可选' : `完成 ${d.unlockAtRuns} 局后解锁 · 开局三选一`,
  };
}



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

function cleanDraft(x) {
  if (!x || typeof x !== 'object') return null;
  const offered = Array.isArray(x.offered)
    ? x.offered.filter((id) => CONTRACT_ORDER.includes(id)).slice(0, 3)
    : [];
  const picked = CONTRACT_ORDER.includes(x.picked) ? x.picked : null;
  return {
    seed: String(x.seed || '').slice(0, 24),
    runIndex: clampCount(x.runIndex),
    offered,
    picked,
    skipped: !!x.skipped,
    seconds: Math.max(0, Math.min(999, Number(x.seconds) || 0)),
    reason: String(x.reason || '').slice(0, 16),
    shipId: String(x.shipId || '').slice(0, 24),
    biome: String(x.biome || '').slice(0, 16),
    win: !!x.win,
    at: Math.max(0, Number(x.at) || 0),
  };
}

function readStore() {
  const blank = {
    v: STORE_VERSION,
    contract: {},
    runs: 0,
    last: null,
    history: [],
    drafts: [],
  };
  for (const id of CONTRACT_ORDER) blank.contract[id] = { offered: 0, accepted: 0, rejected: 0, picked: 0 };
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
        picked: clampCount(c.picked),
      };
    }
    blank.runs = clampCount(d.runs);
    if (d.last && typeof d.last === 'object') {
      blank.last = {
        decisions: Array.isArray(d.last.decisions) ? d.last.decisions.slice(0, 6) : [],
        accepted: Array.isArray(d.last.accepted) ? d.last.accepted.slice(0, 3) : [],
        rejected: Array.isArray(d.last.rejected) ? d.last.rejected.slice(0, 3) : [],
        picked: CONTRACT_ORDER.includes(d.last.picked) ? d.last.picked : null,
        skipped: !!d.last.skipped,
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
    blank.drafts = Array.isArray(d.drafts) ? d.drafts.slice(-20).map(cleanDraft).filter(Boolean) : [];
    return blank;
  } catch (e) {
    return blank;
  }
}

function writeStore(data) {
  try { tt.setStorageSync(STORE_KEY, JSON.stringify(data)); } catch (e) {  }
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
    this.activeDraft = false;
    this.draft = null;
    this.lastDraftLayouts = null;
    this.decisions = [];
    this.newCodex = new Set();
    this.cardBoosts = 0;
    this.sacrifice = null;
    this.offerLayout = null;
    this.bountyKills = 0;
    this.lootOpened = 0;
    this.ambushes = [];
    this.squallKills = 0;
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
    this.activeDraft = false;
    this.draft = null;
    this.lastDraftLayouts = null;
    this.decisions = [];
    this.newCodex = new Set();
    this.cardBoosts = 0;
    this.sacrifice = null;
    this.offerLayout = null;
    this.bountyKills = 0;
    this.lootOpened = 0;
    this.ambushes = [];
    this.squallKills = 0;
    this._summaryCache = null;
    this._finishBefore = null;
    this._itemSwapped = false;
    const seed = `${g.seed || 'seed'}::contracts::${this.runSerial}`;
    this._rng = mulberry32(hashSeed(seed));
    this.plans = [];
    if (g.mapGen && g.mapGen.map) g.lootChests = [];
    this._wrapWeapons();
    this._wrapMode();
    if (this.canOpenDraft()) this._openDraft();
  }

  _storeRow(id) {
    if (!this.store.contract) this.store.contract = {};
    if (!this.store.contract[id]) this.store.contract[id] = { offered: 0, accepted: 0, rejected: 0, picked: 0 };
    return this.store.contract[id];
  }

  _draftEligible(id) {
    if (id === 'sacrifice') {
      const p = this.game.players && this.game.players[0];
      return !!(p && p.ship && p.cannon && !p.cannon.evolved && p.ship.maxHp > 1);
    }
    return !!CONTRACTS[id];
  }

  canOpenDraft() {
    const g = this.game;
    if (!g || g.finished || g._noContractDraft) return false;
    if (g.online || !g.players || g.players.length !== 1) return false;
    if (g._b1) return false;
    const mid = (g.mode && g.mode.id) || '';
    if (mid === 'boss_rush' || mid === 'daily_tide' || mid === 'coop' || mid === 'race') return false;
    if (g._eg && (g._eg.layer | 0) >= 2) return false;
    return true;
  }

  _openDraft() {
    const g = this.game;
    const runs = this.store.runs | 0;
    const pool = CONTRACT_ORDER.filter((id) => (CONTRACTS[id].unlockAtRuns || 0) <= runs && this._draftEligible(id));
    let offered = pool.slice();
    if (offered.length > 3) {
      const arr = offered.slice();
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(this._rng() * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      offered = arr.slice(0, 3).sort((a, b) => CONTRACT_ORDER.indexOf(a) - CONTRACT_ORDER.indexOf(b));
    }
    this.draft = {
      offered,
      picked: null,
      skipped: false,
      openedAt: 0,
      elapsed: 0,
      seconds: 0,
      reason: '',
      unlockedAtStart: runs,
    };
    this.activeDraft = offered.length > 0;
    if (!this.activeDraft) return;
    for (const id of offered) {
      this.offers[id] = 'pending';
      const row = this._storeRow(id);
      row.offered = clampCount((row.offered | 0) + 1);
    }
    writeStore(this.store);
    if (g.sound && g.sound.play) { try { g.sound.play('ui'); } catch (e) {  } }
  }

  eligible(id) {
    const g = this.game;
    if (!g || g.online || !g.players || g.players.length !== 1) return false;
    if (g._b1) return false;
    if (this.accepted.has(id) || this.offers[id]) return false;
    return this._draftEligible(id);
  }

  _wrapWeapons() {
    const g = this.game;
    const keys = ['cannon', 'lightning', 'lantern', 'dolphin', 'whirlpool', 'charge', 'frost', 'tentacle',
      'mine', 'beacon', 'ballista', 'whalesong', 'trawl', 'depthcharge', 'whaleoil', 'cleaver', 'tether', 'ricochet'];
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
    if (!g || g.scene !== 'game' || g.finished) {
      this.activeDraft = false;
      this.activeOffer = null;
      return false;
    }
    if (this.activeDraft || this.activeOffer) return true;
    return false;
  }

  updateOffer(dt) {
    const o = this.activeOffer;
    if (!o) return;
    o.t += dt;
    if (o.t >= DECISION_TIME) this.resolve(o.id, false, 'timeout');
  }

  updateDraft(dt) {
    if (!this.activeDraft || !this.draft) return;
    this.draft.elapsed = (this.draft.elapsed || 0) + dt;
    if (this.draft.elapsed >= DRAFT_TIME) this.skipDraft('timeout');
  }

  afterUpdate(dt) {
    const g = this.game;
    if (!g || g.scene !== 'game' || g.finished || g.online || g.players.length !== 1) return;
    const now = g.director ? g.director.time : 0;
    const delta = Math.max(0, Math.min(0.25, now - this.lastDirTime));
    this.lastDirTime = now;
    this.t += delta;
    if (this.activeDraft || this.activeOffer) return;
    if (g.levelup && g.levelup.active) return;
    const p = g.players[0];
    if (p && (p.wreck || p.ship.hp <= 0)) return;
    if (this.accepted.has('leakTide')) this._updateLeakTide(p);
    if (this.accepted.has('lootTide')) this._updateLoot(dt || delta);
  }

  onDraftTap(x, y, primary = true) {
    if (!this.activeDraft) return false;
    if (!primary) return true;
    const l = this.lastDraftLayouts;
    if (l) {
      for (const c of l.cards || []) {
        if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
          this.pickDraft(c.id);
          return true;
        }
      }
      const b = l.skip;
      if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        this.skipDraft('tap');
        return true;
      }
    }
    return true;
  }

  pickDraft(id) {
    if (!this.activeDraft || !this.draft) return false;
    const offered = this.draft.offered || [];
    const def = CONTRACTS[id];
    if (!offered.includes(id) || !def) return false;
    const detail = this._applyContract(id, true);
    if (!detail) return false;
    this.accepted.add(id);
    this.offers[id] = 'accepted';
    const row = this._storeRow(id);
    row.accepted = clampCount((row.accepted | 0) + 1);
    row.picked = clampCount((row.picked | 0) + 1);
    for (const oid of offered) {
      if (oid === id) continue;
      const o = this._storeRow(oid);
      o.rejected = clampCount((o.rejected | 0) + 1);
    }
    this.draft.picked = id;
    this.draft.skipped = false;
    this.draft.seconds = Number((this.draft.elapsed || 0).toFixed(2));
    this.draft.reason = 'tap';
    this.activeDraft = false;
    this.decisions.push({ id, accept: true, at: Number(this.t.toFixed(2)), reason: 'tap', detail });
    for (const oid of offered) this._unlockCodex(oid);
    this._recordDraft(false);
    writeStore(this.store);
    this._banner(`契约成立 · ${def.name}｜${def.tag}`, def.color, true);
    if (this.game.sound && this.game.sound.play) {
      try { this.game.sound.play('item'); } catch (e) {  }
    }
    return true;
  }

  skipDraft(reason = 'tap', opts = {}) {
    if (!this.activeDraft || !this.draft) return false;
    const offered = this.draft.offered || [];
    for (const oid of offered) {
      this.offers[oid] = 'rejected';
      this.rejected.add(oid);
      const row = this._storeRow(oid);
      row.rejected = clampCount((row.rejected | 0) + 1);
    }
    this.draft.picked = null;
    this.draft.skipped = true;
    this.draft.seconds = Number((this.draft.elapsed || 0).toFixed(2));
    this.draft.reason = reason;
    this.activeDraft = false;
    for (const oid of offered) this._unlockCodex(oid);
    this._recordDraft(false);
    writeStore(this.store);
    if (!opts.silent) this._banner('没签契约 · 本局照常出海', 'rgba(200,220,224,0.86)', true);
    if (this.game.sound && this.game.sound.play) {
      try { this.game.sound.play('ui'); } catch (e) {  }
    }
    return true;
  }

  _recordDraft(win) {
    const g = this.game;
    const d = this.draft;
    if (!d) return;
    const p = g.players && g.players[0];
    const map = g.mapGen && g.mapGen.map;
    const entry = {
      seed: String(g.seed || '').slice(0, 24),
      runIndex: this.store.runs | 0,
      offered: (d.offered || []).slice(0, 3),
      picked: d.picked || null,
      skipped: !!d.skipped,
      seconds: Math.max(0, Math.min(999, Number(d.seconds) || 0)),
      reason: d.reason || '',
      shipId: String((p && p.ship && p.ship.shipId) || '').slice(0, 24),
      biome: String((map && map.styleId) || '').slice(0, 16),
      win: !!win,
      at: Date.now(),
    };
    this.store.drafts = [...(this.store.drafts || []).slice(-19), entry];
  }

  _applyContract(id, atStart = false) {
    const g = this.game;
    const p = g.players && g.players[0];
    if (!p) return null;
    if (id === 'sacrifice') return this._applySacrifice(atStart);
    this.accepted.add(id);
    this.offers[id] = 'accepted';
    if (id === 'leakTide') {
      p._noHeal = true;
      if (p.ship) p.ship.noHeal = true;
      const swap = LEAK.itemSwap || {};
      if (Array.isArray(p.items)) p.items = p.items.map((k) => swap[k] || k);
      let si = 0;
      for (const n of g.itemNodes || []) {
        if (!n || n.taken || !swap[n.kind]) continue;
        n.kind = swap[n.kind] || (LEAK.itemSwapPool || ['powder', 'sail', 'tar', 'ghost'])[(si++) % 4];
      }
      this._updateLeakTide(p);
    } else if (id === 'bountyTide') {
      this.bountyKills = 0;
      if (g.fishSchool) {
        g.fishSchool.contractWeights = {
          elite: BOUNTY.eliteWeight || 2.6,
          normal: BOUNTY.normalWeight || 0.7,
        };
      }
    } else if (id === 'lootTide') {
      this._spawnLootChests();
    } else if (id === 'squallTide') {
      this.squallKills = 0;
    }
    return { type: id };
  }

  mapItemKind(kind) {
    if (!this.accepted.has('leakTide')) return kind;
    const swap = LEAK.itemSwap || {};
    return swap[kind] || kind;
  }

  _updateLeakTide(p) {
    if (!p || !p.ship) return;
    const hp = Math.max(0, p.ship.hp || 0);
    const max = Math.max(1, p.ship.maxHp || 1);
    const miss = Math.max(0, Math.min(1, 1 - hp / max));
    const dm = Math.min(LEAK.dmgMax || 0.18, miss * 10 * (LEAK.dmgPer10 || 0.018));
    const sm = Math.min(LEAK.speedMax || 0.08, miss * 10 * (LEAK.speedPer10 || 0.008));
    p._contractDmgMul = 1 + dm;
    p.contractSpeedMul = 1 + sm;
    p.ship.contractDmgMul = 1 + dm;
    if (p.ship.statusMods) p.ship.statusMods.contractDmgMul = 1 + dm;
  }

  _spawnLootChests() {
    const g = this.game;
    const map = g.mapGen && g.mapGen.map;
    if (!map) return;
    const count = Math.max(0, LOOT.extraChests | 0);
    const sp = (map.spawns && map.spawns[0]) || { x: map.center.x, y: map.center.y };
    const chest = map.chest || { x: map.center.x, y: map.center.y };
    g.lootChests = [];
    const blockedAt = (x, y, pad) => {
      for (const r of map.rocks || []) {
        if (!r || r.sunk) continue;
        const rr = (r.r || 0) + pad;
        if ((x - r.x) * (x - r.x) + (y - r.y) * (y - r.y) < rr * rr) return true;
      }
      for (const n of g.itemNodes || []) {
        if (!n || n.taken) continue;
        if ((x - n.x) * (x - n.x) + (y - n.y) * (y - n.y) < 90 * 90) return true;
      }
      return false;
    };
    for (let i = 0; i < count; i++) {
      let best = null, fallback = null;
      for (let k = 0; k < 36; k++) {
        const a = this._rng() * Math.PI * 2;
        const d = 260 + this._rng() * Math.min(420, Math.max(220, Math.min(map.width, map.height) * 0.32));
        const x = Math.max(140, Math.min(map.width - 140, map.center.x + Math.cos(a) * d));
        const y = Math.max(140, Math.min(map.height - 140, map.center.y + Math.sin(a) * d));
        if (Math.hypot(x - sp.x, y - sp.y) < 300) continue;
        if (Math.hypot(x - chest.x, y - chest.y) < 240) continue;
        if (Math.hypot(x - map.center.x, y - map.center.y) > Math.max(map.width, map.height) * 0.44) continue;
        if (!fallback) fallback = { x, y };
        if (blockedAt(x, y, 44)) continue;
        best = { x, y };
        break;
      }
      const spot = best || fallback;
      if (spot) g.lootChests.push({ x: spot.x, y: spot.y, opened: false, phase: this._rng() * 6.28 });
    }
  }

  _updateLoot(dt) {
    const g = this.game;
    const cfg = LOOT;
    for (const c of g.lootChests || []) {
      if (c.opened) continue;
      for (const p of g.players || []) {
        if (!p || p.wreck || !p.ship) continue;
        if (Math.hypot(p.ship.x - c.x, p.ship.y - c.y) <= 48) {
          this._openLootChest(c, p);
          break;
        }
      }
    }
    for (let i = this.ambushes.length - 1; i >= 0; i--) {
      const a = this.ambushes[i];
      a.t -= dt;
      if (a.t <= 0) {
        this._spawnLootAmbush(a);
        this.ambushes.splice(i, 1);
      }
    }
  }

  _openLootChest(c, p) {
    const g = this.game;
    const map = g.mapGen && g.mapGen.map;
    if (!map) return;
    c.opened = true;
    this.lootOpened += 1;
    const kind = LOOT_SUPPLY[Math.floor(this._rng() * LOOT_SUPPLY.length) % LOOT_SUPPLY.length];
    const a = this._rng() * Math.PI * 2;
    g.itemNodes.push({
      x: Math.max(40, Math.min(map.width - 40, c.x + Math.cos(a) * 46)),
      y: Math.max(40, Math.min(map.height - 40, c.y + Math.sin(a) * 46)),
      kind, taken: false, fromLoot: true,
    });
    this.ambushes.push({ x: c.x, y: c.y, t: LOOT.warnTime || 1.6, phase: c.phase || 0 });
    if (g.vfx && g.vfx.shock) g.vfx.shock(c.x, c.y, 66, '#ffe08a', 0.45);
    this._banner('贪潮货箱 · 开箱招鱼', '#cfa25e', false);
    if (g.sound && g.sound.play) { try { g.sound.play('item'); } catch (e) {  } }
  }

  _spawnLootAmbush(a) {
    const g = this.game;
    const fs = g.fishSchool;
    const map = g.mapGen && g.mapGen.map;
    if (!fs || !map || typeof fs._makeKind !== 'function') return;
    const stage = Math.max(0, CONFIG.pressure.indexOf(g.director && g.director.phase));
    const min = LOOT.guardMin || 2, max = Math.max(min, LOOT.guardMax || 4);
    const n = Math.round(min + this._rng() * (max - min)) + (stage >= 2 ? 1 : 0);
    const kinds = ['herring', 'puffer', 'eel', 'common'];
    for (let i = 0; i < n; i++) {
      const ang = this._rng() * Math.PI * 2;
      const d = 36 + this._rng() * 44;
      const x = Math.max(40, Math.min(map.width - 40, a.x + Math.cos(ang) * d));
      const y = Math.max(40, Math.min(map.height - 40, a.y + Math.sin(ang) * d));
      const f = fs._makeKind(x, y, kinds[i % kinds.length], stage);
      f.fromLoot = true;
      fs.fishes.push(f);
    }
    if (g.vfx && g.vfx.shock) g.vfx.shock(a.x, a.y, 92, '#ff9a6a', 0.55);
    g.events.push({ type: 'lootAmbush', x: a.x, y: a.y, count: n });
  }

  openOffer(id) {
    const def = CONTRACTS[id];
    if (!def) return false;
    this.activeOffer = { id, def, t: 0, duration: DECISION_TIME };
    this.offers[id] = 'pending';
    const row = this._storeRow(id);
    row.offered = clampCount((row.offered | 0) + 1);
    writeStore(this.store);
    if (this.game.sound && this.game.sound.play) {
      try { this.game.sound.play('ui'); } catch (e) {  }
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
    return true; 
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
      detail = this._applyContract(id, false);
      if (!detail) return false;
      this.accepted.add(id);
      this.offers[id] = 'accepted';
      const row = this._storeRow(id);
      row.accepted = clampCount((row.accepted | 0) + 1);
    } else {
      this.offers[id] = 'rejected';
      this.rejected.add(id);
      const row = this._storeRow(id);
      row.rejected = clampCount((row.rejected | 0) + 1);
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
      try { g.sound.play(accept ? 'item' : 'ui'); } catch (e) {  }
    }
    return true;
  }

  _applySacrifice(atStart = false) {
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
    let debt = 0;
    if (Array.isArray(p.items) && p.items.length) {
      item = p.items.pop() || null;
    } else if (atStart) {
      debt = Math.max(1, SAC.supplyDebt || 1);
      p._supplyDebt = (p._supplyDebt || 0) + debt;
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
      extraHullCut: (!item && !atStart) ? SAC_NO_ITEM_CUT : 0,
      supplyDebt: debt,
      evolved: 'broadside',
    };
    return this.sacrifice;
  }

  _unlockCodex(id) {
    const g = this.game;
    if (!id || !MAPS[id]) return;
    const arc = g.archive;
    if (arc && arc.data) {
      try { if (arc.reload) arc.reload(); } catch (e) {  }
      if (!arc.data.maps || typeof arc.data.maps !== 'object') arc.data.maps = {};
      if (!((arc.data.maps[id] | 0) > 0)) this.newCodex.add(id);
      arc.data.maps[id] = Math.max(1, (arc.data.maps[id] | 0) + 1);
      try { if (arc.save) arc.save(); } catch (e) {  }
      if (g.menu && g.menu.archive && g.menu.archive !== arc) {
        try { g.menu.archive.reload(); } catch (e) {  }
      }
    }
  }

  _banner(text, color, long = true) {
    const g = this.game;
    if (g && g.hud && g.hud.onEvent) {
      try { g.hud.onEvent({ type: 'banner', text, color, long }); } catch (e) {  }
    }
  }

  
  afterChoices(p) {
    if (!this.accepted.has('heavyTide')) return;
    const g = this.game;
    const lv = g.levelup;
    if (!lv || !lv.active || !Array.isArray(lv.choices) || !lv.choices.length) return;
    const choices = lv.choices;
    const isHigh = (c) => !!(c && (c.evolve || c.hullmod || c.rarity === 'newWeapon' || c.oneAway));
    if (choices.some(isHigh)) return;
    const card = this._pickHighCard(p, choices);
    if (!card) return;
    let idx = choices.findIndex((c) => c && c.id === 'repair');
    if (idx < 0) idx = choices.length - 1;
    choices[idx] = card;
    try { g._markChoices(p, choices); } catch (e) {  }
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

  
  onFinishRun(win) {
    const g = this.game;
    const p = g._pending;
    if (!p) return;
    const before = { relics: p.relics | 0, score: p.score | 0 };
    this._finishBefore = before;
    let relics = p.relics | 0;
    let score = p.score | 0;
    const time = Number(p.time) || 0;
    const totalKills = g.director ? (g.director.totalKills | 0) : 0;
    const calmTicks = Math.floor(Math.max(0, time) / CALM_INTERVAL);
    const calmBonus = this.accepted.has('calmSea') ? calmTicks * CALM_RELIC_STEP : 0;
    if (this.accepted.has('calmSea')) {
      relics = Math.round((relics + calmBonus) * (win ? CALM_WIN_MUL : 1));
    }
    if (this.accepted.has('heavyTide')) {
      relics = Math.round(relics * HEAVY_RELIC_MUL);
    }
    if (this.accepted.has('bountyTide')) {
      const desired = this.bountyKills * (BOUNTY.eliteRelic || 3);
      const base = totalKills * (CONFIG.meta.relicPerKill || 1);
      relics = Math.max(0, relics - base + desired);
    }
    if (this.accepted.has('lootTide')) {
      const counted = Math.min(this.lootOpened | 0, LOOT.maxCounted || 6);
      relics += counted * (LOOT.relicPerChest || 2);
    }
    if (this.accepted.has('squallTide')) {
      score += (this.squallKills | 0) * (SQUALL.insideKillScore || 2);
      if (this.squallKills > 0) relics = Math.round(relics * (SQUALL.insideRelicMul || 1.2));
    }
    p.relics = Math.max(0, Math.round(relics));
    p.score = Math.max(0, Math.round(score));
    p.contract = this.summary(win, { before, calmTicks, calmBonus, totalKills });
    p.contractLog = this.decisions.map((d) => ({ id: d.id, accept: d.accept, reason: d.reason }));
    if (g.result && this.newCodex.size) {
      const names = [...this.newCodex].map((id) => CONTRACTS[id] ? CONTRACTS[id].name : id);
      g.result.codexNew = (g.result.codexNew || 0) + names.length;
      if (Array.isArray(g.result._codexNames)) g.result._codexNames = [...names, ...g.result._codexNames];
    }
    if (typeof g._onPendingChanged === 'function') {
      try { g._onPendingChanged(); } catch (e) {  }
    }
    this._recordStoreFinish(win);
    if (g.result && g.result.active) {
      try { g.result.refresh(g._resultStats()); } catch (e) {  }
    }
  }

  _recordStoreFinish(win) {
    const g = this.game;
    const standard = !g._b1 && !g.online && g.players && g.players.length === 1;
    if (!standard) return;
    const decisions = this.decisions.map((d) => ({ id: d.id, accept: d.accept, reason: d.reason }));
    const accepted = decisions.filter((d) => d.accept).map((d) => d.id);
    const rejected = [...this.rejected].filter((id) => CONTRACTS[id]);
    const picked = this.draft && this.draft.picked ? this.draft.picked : (accepted[0] || null);
    const skipped = !!(this.draft && this.draft.skipped);
    this.store.runs = clampCount((this.store.runs | 0) + 1);
    this.store.last = { decisions, accepted, rejected, picked, skipped, win: !!win, at: Date.now() };
    this.store.history = [...(this.store.history || []).slice(-11), {
      seed: String(g.seed || '').slice(0, 24),
      win: !!win,
      decisions,
      at: Date.now(),
    }];
    if (this.store.drafts && this.store.drafts.length) {
      const last = this.store.drafts[this.store.drafts.length - 1];
      if (last) last.win = !!win;
    }
    writeStore(this.store);
    this._summaryCache = this.store.last;
  }

  _recallText(id, extra = {}) {
    const def = CONTRACTS[id];
    if (!def) return '';
    if (id === 'sacrifice') {
      const s = this.sacrifice;
      return String(def.recall || '').replace('{maxHpBefore}', s ? String(s.maxHpBefore) : '已扣').replace('{maxHpAfter}', s ? String(s.maxHpAfter) : '已扣');
    }
    if (id === 'bountyTide') return String(def.recall || '').replace('{eliteKills}', String(this.bountyKills | 0));
    if (id === 'lootTide') return String(def.recall || '').replace('{lootOpened}', String(this.lootOpened | 0));
    return String(def.recall || '');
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
    const accepted = CONTRACT_ORDER.filter((id) => this.accepted.has(id)).map((id) => CONTRACTS[id]);
    const rejected = [...this.rejected].map((id) => CONTRACTS[id]).filter(Boolean);
    const recallParts = accepted.map((d) => this._recallText(d.id, extra)).filter(Boolean);
    const recall = recallParts.join(' · ') || '没签契约 · 本局照常出海';
    const rejectedNames = rejected.map((d) => d.short).join('/');
    let title = '潮汐契约';
    if (accepted.length) title = `潮汐契约 · ${accepted.map((d) => d.short).join('/')}`;
    else if (rejected.length) title = '潮汐契约 · 本局未签';
    else title = '潮汐契约 · 本局未签';
    let short = recall;
    if (!short && rejected.length) short = `没签契约 · 本局照常出海`;
    else if (!short) short = '没签契约 · 本局照常出海';
    const beforeRelics = extra.before ? extra.before.relics : (this._finishBefore ? this._finishBefore.relics : null);
    return {
      win: !!win,
      title,
      short,
      recall,
      accepted: accepted.map((d) => d.id),
      rejected: rejected.map((d) => d.id),
      decisions: this.decisions.map((d) => ({ id: d.id, accept: d.accept, reason: d.reason })),
      draft: this.draft ? {
        offered: (this.draft.offered || []).slice(),
        picked: this.draft.picked || null,
        skipped: !!this.draft.skipped,
        seconds: Number((this.draft.seconds || 0).toFixed(2)),
        reason: this.draft.reason || '',
        unlockedAtStart: this.draft.unlockedAtStart | 0,
      } : null,
      bonus: {
        calmTicks,
        calmBonus,
        heavyRelicMul: this.accepted.has('heavyTide') ? HEAVY_RELIC_MUL : 1,
        bountyKills: this.bountyKills | 0,
        lootOpened: this.lootOpened | 0,
        squallKills: this.squallKills | 0,
        relicsBefore: beforeRelics,
        relicsAfter: p ? (p.relics | 0) : null,
      },
      sacrifice: this.sacrifice,
    };
  }

  resultCard(win) {
    if (!this.decisions.length && !this.accepted.size && !this.draft) return null;
    const s = this.summary(win);
    return { title: s.title, short: s.short, lines: [s.short] };
  }

  
  snapshot() {
    const d = this.draft;
    return {
      t: Number(this.t.toFixed(2)),
      plans: this.plans.map((p) => ({ id: p.id, at: p.at, chance: p.def.chance, roll: Number(p.roll.toFixed(3)), offered: p.offered })),
      offers: { ...this.offers },
      accepted: [...this.accepted],
      rejected: [...this.rejected],
      decisions: this.decisions.map((d) => ({ ...d })),
      activeOffer: this.activeOffer ? { id: this.activeOffer.id, t: Number(this.activeOffer.t.toFixed(2)) } : null,
      activeDraft: !!this.activeDraft,
      draft: d ? {
        offered: (d.offered || []).slice(),
        picked: d.picked || null,
        skipped: !!d.skipped,
        seconds: Number((d.seconds || 0).toFixed(2)),
        elapsed: Number((d.elapsed || 0).toFixed(2)),
        reason: d.reason || '',
        unlockedAtStart: d.unlockedAtStart | 0,
      } : null,
      calmTicks: Math.floor(Math.max(0, (this.game && this.game._pending ? Number(this.game._pending.time) || 0 : 0)) / CALM_INTERVAL),
      cardBoosts: this.cardBoosts,
      bountyKills: this.bountyKills | 0,
      lootOpened: this.lootOpened | 0,
      squallKills: this.squallKills | 0,
      lootChests: (this.game && this.game.lootChests ? this.game.lootChests.length : 0),
      sacrifice: this.sacrifice ? { ...this.sacrifice } : null,
      store: JSON.parse(JSON.stringify(this.store)),
    };
  }

  hudBadge() {
    const id = CONTRACT_ORDER.find((k) => this.accepted.has(k));
    if (!id) return null;
    const d = CONTRACTS[id];
    return { id, short: d.short, hudShort: d.hudShort || d.short, color: d.color || C.brassHi, name: d.name };
  }

  passiveSlots(base) {
    const n = Math.max(1, base | 0);
    if (!this.accepted.has('ripenTide')) return n;
    return Math.max(RIPEN.minPassives || 1, n + (RIPEN.passiveSlotDelta == null ? -1 : RIPEN.passiveSlotDelta));
  }

  evoPassiveNeed(base) {
    const n = Math.max(0, base | 0);
    if (!this.accepted.has('ripenTide')) return n;
    return Math.min(n, RIPEN.passiveNeed == null ? 0 : RIPEN.passiveNeed);
  }

  runParam(key, base) {
    if (!this.accepted.has('squallTide')) return base;
    const v = SQUALL[key];
    return v == null ? base : v;
  }

  onKillEvent(e, g) {
    if (!e) return;
    if (this.accepted.has('bountyTide')) {
      const base = Math.max(0, Number(e.xp) || 1);
      const k = e.kind === 'elite' ? (BOUNTY.eliteXpMul || 1.75) : (BOUNTY.normalXpMul || 0.65);
      e.xp = base * k;
    }
    if (this.accepted.has('squallTide') && g && g.storm) {
      const r = g.stormRadius ? g.stormRadius() : 0;
      const dx = (Number(e.x) || 0) - g.storm.cx;
      const dy = (Number(e.y) || 0) - g.storm.cy;
      if (dx * dx + dy * dy <= r * r) this.squallKills += 1;
    }
  }

  onEliteKill() {
    if (this.accepted.has('bountyTide')) this.bountyKills += 1;
  }

  eliteDropChance(base) {
    return this.accepted.has('bountyTide') ? (BOUNTY.eliteDropChance || 0.65) : base;
  }

  renderWorld(ctx, cam, g) {
    if (!this.accepted.has('lootTide') || !g || !cam) return;
    const t = g.sea ? g.sea.time : 0;
    const vw = cam.viewW || 960, vh = cam.viewH || 540;
    for (const c of g.lootChests || []) {
      if (c.opened) continue;
      const x = c.x - cam.x, y = c.y - cam.y;
      if (x < -60 || x > vw + 60 || y < -60 || y > vh + 60) continue;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6 + (c.phase || 0));
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = 0.30 + 0.16 * pulse;
      ctx.strokeStyle = '#cfa25e';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, 0, 26 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.94;
      ctx.fillStyle = 'rgba(6,22,27,0.84)';
      ctx.strokeStyle = '#ffd98e';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.rect(-13, -8, 26, 18); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -8, 7, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#ffd98e';
      ctx.fillRect(-2, -2, 4, 5);
      ctx.restore();
    }
    for (const a of this.ambushes) {
      const x = a.x - cam.x, y = a.y - cam.y;
      const k = Math.max(0, Math.min(1, 1 - a.t / (LOOT.warnTime || 1.6)));
      ctx.save();
      ctx.globalAlpha = 0.28 + 0.58 * k;
      ctx.strokeStyle = '#ff9a6a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, 26 + k * 56, (26 + k * 56) * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  
  _layoutCard() {
    const g = this.game;
    const w = g.viewW || 960;
    const h = g.viewH || 540;
    const cw = Math.min(600, Math.max(288, w - (w < 480 ? 24 : 48)));
    const ch = Math.min(h - 28, 404);
    const cx = Math.round((w - cw) / 2);
    const cy = Math.round(Math.max(16, (h - ch) / 2));
    const pad = w < 480 ? 16 : 22;
    const btnH = 44;
    const btnY = cy + ch - btnH - pad;
    const gap = 12;
    const bw = Math.max(104, (cw - pad * 2 - gap) / 2);
    const reject = { x: cx + pad, y: btnY, w: bw, h: btnH };
    const accept = { x: cx + cw - pad - bw, y: btnY, w: bw, h: btnH };
    this.offerLayout = { x: cx, y: cy, w: cw, h: ch, pad, reject, accept, btnY };
    return this.offerLayout;
  }

  _offerView(o, secLeft) {
    const def = o.def;
    const e = def.effect || {};
    const pct = (v) => `${Math.round(Math.abs(v) * 100)}%`;
    let cost = '';
    let benefit = '';
    if (o.id === 'heavyTide') {
      cost = `刷新+${pct((e.spawn || 1.28) - 1)} 伤害+${pct((e.dmg || 1.12) - 1)}`;
      benefit = `遗物+${pct((e.relicMul || 1.35) - 1)}`;
    } else if (o.id === 'calmSea') {
      cost = `武器停火 敌群-${pct(1 - (e.spawn || 0.65))}`;
      benefit = `每${e.interval || CALM_INTERVAL}秒+${e.relicStep || CALM_RELIC_STEP}遗物`;
    } else {
      cost = `船体-${pct(SAC_HULL_CUT)} 失1补给`;
      benefit = '舷炮立刻进化';
    }
    return {
      id: o.id,
      kind: 'contract',
      rarity: o.id === 'sacrifice' ? 'legendary' : (o.id === 'heavyTide' ? 'epic' : 'rare'),
      name: def.name,
      rule: def.rule,
      evo: `不选自动拒绝 · 剩 ${secLeft} 秒`,
      evoTone: secLeft <= 2 ? 'ready' : '',
      icon: `contract_${o.id}`,
      monogram: Array.from(String(def.name || '契'))[0],
      footer: `代价 ${cost} ｜ 收益 ${benefit}`,
      p18New: false,
    };
  }

  renderOffer(ctx) {
    const o = this.activeOffer;
    if (!o) return;
    const g = this.game;
    const l = this._layoutCard();
    const w = g.viewW || 960, h = g.viewH || 540;
    const secLeft = Math.max(0, Math.ceil(DECISION_TIME - o.t));
    ctx.save();
    
    const topClear = w < 520 ? 94 : 62;
    const sg = ctx.createLinearGradient(0, 0, 0, h);
    const k1 = Math.min(0.98, topClear / Math.max(1, h));
    const k2 = Math.min(1, (topClear + 34) / Math.max(1, h));
    sg.addColorStop(0, tokAlpha(C.inkWash, 0));
    sg.addColorStop(k1, tokAlpha(C.inkWash, 0));
    sg.addColorStop(k2, tokAlpha(C.inkWash, 0.92));
    sg.addColorStop(1, tokAlpha(C.inkWash, 0.92));
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);

    const btnReserve = l.h - (l.btnY - l.y) + 8;
    const view = this._offerView(o, secLeft);
    const appear = Math.max(0, Math.min(1, (o.t || 0) / 0.2 + (o.t > 0 ? 0.5 : 0)));
    const gImages = this.game && this.game.images;
    if (gImages && gImages.ensureP20Group) {
      if (!this._p20CardReq) this._p20CardReq = new Set();
      if (!this._p20CardReq.has(view.rarity)) {
        this._p20CardReq.add(view.rarity);
        gImages.ensureP20Group(`card_${view.rarity}`);
      }
    }
    const cardLayout = CardFrame(ctx, { x: l.x, y: l.y, w: l.w, h: l.h }, view, {
      layout: 'column',
      state: 'default',
      appear: o.t < 0.12 ? Math.min(1, 0.5 + o.t / 0.24) : 1,
      bottomReserve: btnReserve,
      monogram: view.monogram,
      footerH: 30,
      atlas: gImages && gImages.p20,
    });
    this.lastCardSpec = { view, violations: cardLayout.violations || [], layout: cardLayout };
    
    SecondaryButton(ctx, l.reject, {
      label: '拒绝 · 不扣东西', tone: 'paper', size: 13, arrow: false,
    });
    PrimaryButton(ctx, l.accept, {
      label: '接受契约', size: 14, arrow: false, compact: true,
    });
    ctx.restore();
  }

  _layoutDraft() {
    const g = this.game;
    const w = g.viewW || 960;
    const h = g.viewH || 540;
    const portrait = w <= 520 || h > w;
    const offered = (this.draft && this.draft.offered) || [];
    const cards = [];
    let skip;
    if (portrait) {
      const side = w < 360 ? 8 : 12;
      const cw = Math.max(160, w - side * 2);
      const headerH = 74;
      const btnH = 40;
      const cardGap = 6;
      const bottomGap = 20;
      const avail = h - headerH - bottomGap - btnH - 12;
      const rowH = Math.max(102, Math.min(168, Math.floor((avail - cardGap * 2) / 3)));
      const blockH = headerH + rowH * 3 + cardGap * 2 + bottomGap + btnH;
      const top = Math.max(4, Math.round((h - blockH) / 2));
      const x0 = Math.round((w - cw) / 2);
      const cardsY = top + headerH;
      for (let i = 0; i < offered.length; i++) {
        cards.push({ id: offered[i], x: x0, y: cardsY + i * (rowH + cardGap), w: cw, h: rowH });
      }
      skip = { x: Math.round(w / 2 - Math.min(220, cw) / 2), y: cardsY + rowH * 3 + cardGap * 2 + bottomGap, w: Math.min(220, cw), h: btnH };
      this.lastDraftLayouts = { portrait: true, header: { x: x0, y: top, w: cw, h: headerH }, cards, skip };
      return this.lastDraftLayouts;
    }
    const side = w < 700 ? 10 : 24;
    const gap = w < 700 ? 8 : 14;
    const headerH = 68;
    const btnH = 42;
    const bottomGap = 8;
    const cw = Math.min(340, Math.max(150, (w - side * 2 - gap * 2) / 3));
    const totalW = cw * 3 + gap * 2;
    const x0 = Math.round((w - totalW) / 2);
    const cardH = Math.max(250, Math.min(470, h - headerH - bottomGap - btnH - 20));
    const blockH = headerH + cardH + bottomGap + btnH;
    const top = Math.max(6, Math.round((h - blockH) / 2));
    const cardsY = top + headerH;
    for (let i = 0; i < offered.length; i++) {
      cards.push({ id: offered[i], x: x0 + i * (cw + gap), y: cardsY, w: cw, h: cardH });
    }
    skip = { x: Math.round(w / 2 - Math.min(220, cw) / 2), y: cardsY + cardH + bottomGap, w: Math.min(220, cw), h: btnH };
    this.lastDraftLayouts = { portrait: false, header: { x: x0, y: top, w: totalW, h: headerH }, cards, skip };
    return this.lastDraftLayouts;
  }

  renderDraft(ctx) {
    if (!this.activeDraft || !this.draft) return;
    const g = this.game;
    const w = g.viewW || 960, h = g.viewH || 540;
    const l = this._layoutDraft();
    const d = this.draft;
    const sec = Math.max(0, Math.ceil(DRAFT_TIME - (d.elapsed || 0)));
    const hd = l.header;
    ctx.save();
    const sg = ctx.createLinearGradient(0, 0, 0, h);
    sg.addColorStop(0, tokAlpha(C.inkWash, 0.90));
    sg.addColorStop(0.45, tokAlpha(C.inkWash, 0.86));
    sg.addColorStop(1, tokAlpha(C.inkWash, 0.94));
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.bone;
    ctx.font = `bold ${l.portrait ? 17 : 18}px ${FONT.display}`;
    ctx.fillText('潮汐契约 · 选一张带上船', hd.x + hd.w / 2, hd.y + 22);
    ctx.fillStyle = tokAlpha(C.bone, 0.78);
    ctx.font = `${l.portrait ? 11 : 12}px ${FONT.body}`;
    ctx.fillText('本局只签一张；不选不扣东西', hd.x + hd.w / 2, hd.y + 44);
    ctx.fillStyle = C.brassHi;
    ctx.font = `bold ${l.portrait ? 11 : 12}px ${FONT.body}`;
    if (l.portrait) {
      ctx.fillText(`剩 ${sec} 秒 · 超时本局不签`, hd.x + hd.w / 2, hd.y + 62);
    } else {
      ctx.textAlign = 'right';
      ctx.fillText(`剩 ${sec} 秒 · 超时本局不签`, hd.x + hd.w - 4, hd.y + 24);
      ctx.textAlign = 'center';
    }
    const gImages = g.images;
    const violations = [];
    for (const c of l.cards) {
      const def = CONTRACTS[c.id];
      if (!def) continue;
      const narrow = l.portrait && c.w < 340;
      const view = {
        id: c.id,
        kind: 'contract',
        rarity: def.rarity || 'rare',
        name: def.name,
        rule: def.ruleShort || def.rule,
        evo: narrow ? def.risk : `风险 · ${def.risk}`,
        evoTone: '',
        icon: def.icon || `contract_${c.id}`,
        monogram: Array.from(String(def.name || '契'))[0],
        footer: def.openHint || '',
        p18New: false,
      };
      if (gImages && gImages.ensureP20Group) {
        if (!this._p20CardReq) this._p20CardReq = new Set();
        if (!this._p20CardReq.has(view.rarity)) {
          this._p20CardReq.add(view.rarity);
          gImages.ensureP20Group(`card_${view.rarity}`);
        }
      }
      const res = CardFrame(ctx, { x: c.x, y: c.y, w: c.w, h: c.h }, view, {
        layout: l.portrait ? 'row' : 'column',
        state: 'default',
        appear: 1,
        monogram: view.monogram,
        footerH: l.portrait ? 32 : 44,
        atlas: gImages && gImages.p20,
      });
      if (res.violations && res.violations.length) violations.push({ id: c.id, violations: res.violations });
      if (!l.portrait) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = tokAlpha(C.paperInkSoft, 0.9);
        ctx.font = `bold 9px ${FONT.body}`;
        ctx.fillText('签下 · 本局生效', c.x + c.w / 2, c.y + c.h - 9);
        ctx.restore();
      }
    }
    this.lastDraftSpec = { violations, cards: l.cards.map((c) => ({ id: c.id, x: c.x, y: c.y, w: c.w, h: c.h })) };
    if (l.portrait) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = tokAlpha(C.bone, 0.78);
      ctx.font = `10px ${FONT.body}`;
      ctx.fillText('点选卡片即签下 · 本局生效', w / 2, l.skip.y - 8);
    }
    SecondaryButton(ctx, l.skip, {
      label: '不签 · 直接出海', tone: 'paper', size: 13, arrow: false,
    });
    ctx.restore();
  }

  drawMapStamp(ctx, wm) {
    const mr = wm && wm.mapRect;
    if (!mr || mr.w < 220) return;
    const counts = this.store.contract || {};
    const got = CONTRACT_ORDER.filter((id) => (counts[id] && (counts[id].offered | 0) > 0)).length;
    const x = mr.x + mr.w - 152;
    const y = mr.y + mr.h - 43;
    ctx.save();
    PaperCard(ctx, { x, y, w: 140, h: 34 }, {
      cut: 6, fill: C.paperHi, stroke: tokAlpha(C.cinnabar, 0.55), grainLines: 2, stains: 0, nails: false, shadow: false,
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.cinnabarDim;
    ctx.font = `bold 10px ${FONT.display}`;
    ctx.fillText(`潮汐契约 · 已遇 ${got}/8`, x + 10, y + 14);
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `9px ${FONT.body}`;
    const last = this.store.last;
    let line = '尚未遇到契约';
    if (last && last.picked && CONTRACTS[last.picked]) {
      line = `上局：${CONTRACTS[last.picked].short}✓`;
    } else if (last && last.skipped) {
      line = '上局：未签契约';
    } else if (last && Array.isArray(last.decisions) && last.decisions.length) {
      const parts = last.decisions.filter((d) => d && CONTRACTS[d.id])
        .map((d) => `${CONTRACTS[d.id].short}${d.accept ? '✓' : '×'}`);
      if (parts.length) line = `上局：${parts.join(' ')}`;
    }
    ctx.fillText(line, x + 10, y + 27, 122);
    ctx.restore();
  }

  disposeRun() {
    this.activeOffer = null;
    this.activeDraft = false;
    this.offerLayout = null;
    this.lastDraftLayouts = null;
  }
}


export class ContractGame extends WorldGame {
  constructor(canvas, systemInfo) {
    super(canvas, systemInfo);
    this.contracts = new Contracts(this);
    
    const baseTap = this.input.onTap;
    this.input.onTap = (x, y, primary = true) => {
      if (this.contracts && this.contracts.activeDraft) {
        return this.contracts.onDraftTap(x, y, primary);
      }
      if (this.contracts && this.contracts.activeOffer) {
        return this.contracts.onOfferTap(x, y, primary);
      }
      return baseTap(x, y, primary);
    };
    
    if (this.world && typeof this.world.render === 'function') {
      const orig = this.world.render.bind(this.world);
      this.world.render = (ctx) => {
        orig(ctx);
        try { this.contracts.drawMapStamp(ctx, this.world); } catch (e) {  }
      };
    }
  }

  startOnline() {
    const hasRoom = !!(this.menu && this.menu.net && this.menu.net.room);
    if (!hasRoom) return super.startOnline();
    this._noContractDraft = true;
    const out = super.startOnline();
    if (!this._pendingStart) this._noContractDraft = false;
    return out;
  }

  _resetRun() {
    super._resetRun();
    if (this.contracts) this.contracts.resetRun();
    this._noContractDraft = false;
  }

  update(dt) {
    const c = this.contracts;
    if (c && c.isBlocking()) {
      if (c.activeDraft) c.updateDraft(dt);
      else c.updateOffer(dt);
      return;
    }
    super.update(dt);
    if (c) c.afterUpdate(dt);
  }

  hudExtra(player) {
    const ex = super.hudExtra(player);
    if (ex && this.contracts) {
      ex.contract = this.contracts.hudBadge();
      ex.stormAt = this.contracts.runParam('stormAt', CONFIG.run.stormAt || 160);
    }
    return ex;
  }

  _openChoices(player = this.players[0], opts = {}) {
    super._openChoices(player, opts);
    if (this.contracts) this.contracts.afterChoices(player);
  }

  _finishRun(win) {
    if (this.finished) return;
    if (this.contracts) this.contracts.disposeRun();
    super._finishRun(win);
    if (this.contracts) this.contracts.onFinishRun(!!win);
  }

  _resultStats(opts = {}) {
    const s = super._resultStats(opts);
    if (!s || !this.contracts) return s;
    if (this.contracts.resultCard(!!s.win)) s.contract = this.contracts.summary(!!s.win);
    return s;
  }

  render() {
    super.render();
    if (this.contracts && this.contracts.activeDraft) {
      this.contracts.renderDraft(this.ctx);
    } else if (this.contracts && this.contracts.activeOffer) {
      this.contracts.renderOffer(this.ctx);
    }
  }
}

export default ContractGame;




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
      const kinds = ['repair', 'powder', 'sail', 'ghost', 'vortex', 'horn', 'stasis', 'recon'];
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
    
    ctx.globalAlpha *= 0.30 + 0.10 * pulse;
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([9, 8]);
    ctx.beginPath(); ctx.arc(0, 0, d.radius, 0, TWO_PI); ctx.stroke();
    ctx.setLineDash([]);
    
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
    
    if (!ev.used && ev.hold > 0.02) {
      const k = Math.min(1, ev.hold / d.hold);
      ctx.strokeStyle = '#ffe6a8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius + 12, -Math.PI / 2, -Math.PI / 2 + TWO_PI * k);
      ctx.stroke();
    }
    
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
