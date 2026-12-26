

import { CONFIG } from './config.js';
import { FEEL } from './content.js';
import { setFont } from './typography.js';
import { theme } from './theme.js';
import { MOTION } from './ui.js';
import { COLOR as C } from './design/tokens.js';
import { cutPath as inkCut } from './design/components.js';
import { iconSlotInfo } from './design/icons.js';
import { normalizeCardName } from './design/card.js';
import {
  drawCardV2, drawLevelupBackdropV2, drawLevelupHeaderV2, drawLevelupFooterV2, drawScrollFade,
} from './design/cardv2.js';
import { cardRule, cardVerb } from './cards3.js';

import {
  WEAPON_LORE_SHORT, PASSIVE_LORE_SHORT, WEAPON_DESC, WEAPON_COST,
  P18_NEW, p18BadgeActive, p18CardIsNew, EVO_CHAINS, EVOLUTIONS, EVO_BY_WEAPON, cardDirectionOf,
} from './codexdata.js';
import { RunEvents } from './runEvents.js';





const P18_NEW_WEAPON_TAG = {
  trawl: '船尾拖网', depthcharge: '远距爆炸', whaleoil: '喷油减速',
  cleaver: '近战横扫', tether: '钩索拉敌', ricochet: '弹射爆炸',
  frostlance: '直线贯穿', tidestele: '范围减速',
};

const P18_NEW_WEAPON_PRIORITY = ['cleaver', 'tether', 'ricochet', 'frostlance', 'tidestele'];
const P18_NEW_EVENT_KINDS = P18_NEW.events.slice();
const P18_RUN_EVENT_KINDS = ['driftChest', 'altar', 'merchant', 'stormEye', 'survivor', 'tideBell', 'wreckCache', 'fogLamp'];
let _p18StorageProbe = null;

function p18StorageOk() {
  if (_p18StorageProbe !== null) return _p18StorageProbe;
  try {
    const k = 'nuchaogufan_p19_probe';
    tt.setStorageSync(k, '1');
    const ok = String(tt.getStorageSync(k)) === '1';
    try { tt.removeStorageSync(k); } catch (e) {  }
    _p18StorageProbe = ok;
  } catch (e) { _p18StorageProbe = false; }
  return _p18StorageProbe;
}

function parseStoredJson(raw) {
  let v = raw;
  for (let i = 0; i < 2 && typeof v === 'string'; i++) {
    if (!v) return null;
    try { v = JSON.parse(v); } catch (e) { return null; }
  }
  return v && typeof v === 'object' ? v : null;
}

function p18RunCount() {
  if (!p18StorageOk()) return 999;
  try {
    const a = parseStoredJson(tt.getStorageSync('nuchaogufan_archive_v1'));
    const c = parseStoredJson(tt.getStorageSync('nuchaogufan_career_v1'));
    return Math.max(Number(a && a.runs) || 0, Number(c && c.runs) || 0);
  } catch (e) { return 999; }
}


(function installP18FirstRunEventGuard() {
  try {
    const proto = RunEvents && RunEvents.prototype;
    if (!proto || typeof proto._makePlan !== 'function' || proto.__p19EventGuard) return;
    const orig = proto._makePlan;
    proto._makePlan = function patchedMakePlan() {
      const plan = orig.apply(this, arguments);
      try {
        if (p18BadgeActive() && p18StorageOk() && p18RunCount() === 0 && Array.isArray(plan)) {
          
          const idx = plan.findIndex((p) => p && P18_RUN_EVENT_KINDS.includes(p.kind) && !P18_NEW_EVENT_KINDS.includes(p.kind));
          if (idx >= 0) {
            const firstRunSlot = plan.findIndex((p) => p && P18_RUN_EVENT_KINDS.includes(p.kind));
            if (idx === firstRunSlot) {
              const fresh = P18_NEW_EVENT_KINDS.filter((k) => !plan.some((p) => p && p.kind === k));
              const pool = fresh.length ? fresh : P18_NEW_EVENT_KINDS;
              let r = 0;
              try { r = typeof this.rand === 'function' ? this.rand() : 0; } catch (e) { r = 0; }
              const pick = pool[Math.abs(Math.floor(r * pool.length)) % pool.length];
              plan[idx] = Object.assign({}, plan[idx], { kind: pick });
            }
          }
        }
      } catch (e) {  }
      return plan;
    };
    proto.__p19EventGuard = true;
  } catch (e) {  }
})();

function p18WeaponUpgradeDesc(id, lv, W) {
  if (id === 'trawl') return `网长 ${W.length[lv]} · 伤害 ${W.damage[lv]}`;
  if (id === 'depthcharge') return `爆炸 ${W.damage[lv]} · 范围 ${W.radius[lv]}`;
  if (id === 'whaleoil') return `射程 ${W.range[lv]} · 油池 ${W.slickTime[lv]}s`;
  if (id === 'cleaver') return `横扫 ${W.damage[lv]} · 射程 ${W.range[lv]}`;
  if (id === 'tether') return `系留 ${W.hold[lv]}s · 拖撞 ${W.slam[lv]}`;
  if (id === 'ricochet') return `弹射 ${W.bounces[lv]} · 潮爆 ${W.burstDmg[lv]}`;
  if (id === 'frostlance') return `贯穿 ${W.pierce[lv]} · 伤害 ${W.damage[lv]}`;
  if (id === 'tidestele') return `碑圈 ${W.radius[lv]} · 碎碑 ${W.sealDmg[lv]}`;
  return W.desc || '升级';
}


const T = new Proxy({}, { get: (_, key) => theme()[key] });


const EVO_CHAIN = EVO_CHAINS;





const WEAPON_CARD_RULE = {
  broadside: '向左右两舷同时开炮，攻击船身两侧的敌人。',
  lightning: '落雷劈最近的敌人，并在周围敌人之间连锁。',
  lantern: '点亮船周吸引敌人靠近，并持续灼烧范围内的敌人。',
  dolphin: '放出海豚追击最近的敌人并撕咬。',
  whirlpool: '在敌人最密处生成漩涡，把周围的鱼往中心拖。',
  charge: '船头向前突进，撞开沿途敌人并造成伤害。',
  frost: '降低船边水温，持续减速并伤害靠近的敌人。',
  mine: '在船尾丢下水雷，敌人撞上就爆炸。',
  beacon: '发射一道旋转光柱，扫到的敌人受到灼烧。',
  ballista: '向船头前方发射重弩，贯穿一列敌人并破甲。',
  whalesong: '从船底发出声波，震开周围敌人并拆除河豚引信。',
  tentacle: '触手抽打贴近船身的敌人。',
  trawl: '拖网跟在船尾网住鱼群，网里够多时收拢拉向网心。',
  depthcharge: '向船头前方最密的敌群投深水炸弹，延迟后范围爆炸。',
  whaleoil: '向船头前方喷鲸油，减速油里的敌人；升级后油膜会被点燃。',
  cleaver: '横扫船头前方的敌人；冲刺后追加一次回斩。',
  tether: '甩出钩索把敌人拉到船前；被钩住的敌人更易受伤。',
  ricochet: '掷出回旋刃在敌人间弹射；被标记的敌人死亡时爆炸。',
  frostlance: '向船头前方发射冰铳，贯穿一条直线上的敌人并减速。',
  tidestele: '在船头砸下镇潮碑：范围内敌人减速，碑碎时短暂冻结。',
};

const PASSIVE_IDS = new Set(['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'ember', 'undertow', 'barnacle']);
const SUMMON_IDS = new Set(['dolphin', 'tentacle']);

// P24-CARDUI v2：一句话规则只写行为不写数值；数值统一进下方「旧→新」chips。
const CARD_V2_RULE = {
  ...WEAPON_CARD_RULE,
  sail: '提高船速，冲刺回转更快。',
  compass: '扩大落雷的连锁范围。',
  ram: '撞击敌人时造成额外伤害和击退，并让敌人变湿。',
  net: '减速踩到油污或着火的敌人，并提高燃烧伤害。',
  school: '提高召唤物伤害，命中时让敌人变湿。',
  tide: '增强漩涡、寒潮和湿身效果。',
  keel: '提高冲撞伤害和对冻结敌人的伤害。',
  loader: '舷炮每击沉敌人，就缩短下一轮装填时间。',
  ember: '着火的敌人会点燃附近的敌人。',
  undertow: '冲刺落点留下暗流，把周围敌人往中心拖。',
  barnacle: '撞上船的敌人会被减速并承受更多伤害。',
  repair: '立刻回复船体，并清除中毒和感电。',
  repair2: '回复少量船体，并短暂无敌。',
  repair3: '回复少量船体，并立刻刷新冲刺。',
};

const CARD_V2_EVO_RULE = {
  evolveBroadside: '每舷扇形连发，炮弹点燃敌人和油污，引发范围爆燃。',
  evolveBroadsideBranch: '只向敌人多的一侧发射穿透重炮，命中后震湿并点燃。',
  evolveWhirlpool: '漩涡不再消失，持续打湿并聚拢周围的敌人。',
  evolveLightning: '落雷数量增加并自动追击敌人；感电的敌人会额外传导。',
  evolveFrost: '寒潮范围更大，被水打湿的敌人更快冻结。',
  evolveTentacle: '增加一条触手，伤害更高，并把敌人拖向船底。',
  evolveMine: '水雷会连环爆炸，船尾留下一条可被引爆的油路。',
  evolveMineBranch: '把水雷投到船头最密的敌群，爆炸后震湿、减速并留油。',
  evolveBeacon: '两道光束交叉扫射，持续灼烧被照到的敌人。',
  evolveBeaconBranch: '光柱只照最密的一团敌人，更远更痛，但背面照不到。',
  evolveCharge: '冲撞后自动调头再撞一次，能碾碎被冻结的敌人。',
  evolveChargeBranch: '撞到敌人后沿来路回旋，再冲一遍。',
  evolveDolphin: '海豚数量增加，一起追击附近的敌人。',
  evolveDolphinBranch: '海豚改为沿船头方向直线穿刺敌人。',
  evolveBallista: '船首重弩一次扇形射出多支，穿透更多敌人。',
  evolveBallistaBranch: '只发射一发重弩，穿透并钉住最强的目标。',
  evolveWhalesong: '声波把附近的普通敌人吸向中心，集中清理。',
  evolveWhalesongBranch: '声波把普通敌人拉到船边，方便炮火集火。',
  evolveTrawl: '网口扩大到船身两侧，网住的敌人被拖向网心。',
  evolveDepthcharge: '连续投下两枚深弹，造成两次大范围爆炸。',
  evolveWhaleoil: '喷油距离更远，留下两片油膜，遇到火会引爆。',
  evolveCleaver: '斧势蓄满时扫出一圈，劈开前方所有敌人。',
  evolveTether: '两条钩索绕船收紧，把钩住的敌人撞在一起。',
  evolveRicochet: '双刃交替弹射，给更多敌人挂上标记并点燃油污。',
  evolveLantern: '灯的范围和灼烧伤害提高，内圈持续吸引敌人。',
  evolveFrostlance: '冰铳贯穿整列敌人，命中点爆开冰圈并减速周围。',
  evolveTidestele: '船头左右各落一块碑，范围更大，碎碑时冻结周围敌人。',
};

const CARD_V2_ICON = {
  broadside: 'p24Card_icon_broadside',
  evo_broadside: 'p24Card_icon_evo_chain_battery',
  evo_broadside_branch: 'p24Card_icon_broadside',
  whirlpool: 'p24Card_icon_whirlpool',
  evo_whirlpool: 'p24Card_icon_evo_abyss_tide',
  ballista: 'p24Card_icon_ballista',
  evo_ballista_branch: 'p24Card_icon_evo_headhunter_ballista',
  frostlance: 'p24Card_icon_frostlance',
  evo_frostlance: 'p24Card_icon_evo_frostlance',
  tidestele: 'p24Card_icon_tidestele',
  evo_tidestele: 'p24Card_icon_evo_tidestele',
  lantern: 'p24Card_icon_lantern',
  evo_lantern: 'p24Card_icon_evo_lantern',
};

export class LevelUp {
  constructor(w, h, images) {
    this.w = w;
    this.h = h;
    this.images = images; 

    this.active = false;
    this.choices = [];
    this.playerId = null;
    this.weapons = null; 
    this.evolved = null; 
    this.hint = null;    
    this.time = 0;
    this.gate = 0;   
    this._picked = -1;   
    this._closing = 0;   
    this.cards = [];
    this.reroll = { free: false, ad: false, used: true }; 
    this.notice = null;   
    this.noticeT = 0;
    this._rerollBtn = { x: 0, y: 0, w: 160, h: 34 };
    this._skipBtn = { x: 0, y: 0, w: 74, h: 34 };
    this._footer = { x: 0, y: 0, w: 0, h: 48 };
    this._scroll = null;
    this._scrollBase = 0;
    this._hover = -1;
    this._hoverAt = 0;
    this._rawDown = false;
    this._drag = null;
    this._pendingTap = null;
    this._suppressTapUntil = 0;
    this._pickedAt = 0;
    this._motionQuery = null;
    this.reduceMotion = false;
    this._chromeMeta = {};
    this._bgCache = null;
    this.dpr = 1;
    
    
    this.picksRequired = 1;
    this.picksLeft = 0;
    this.pickedSet = new Set();
    this.pickedList = [];
    this._p18InjectSeq = 0;
    
    this._press = { idx: -1, t: 0 };
    this._deny = { idx: -1, t: 0 };
    this._stamps = new Map();
    this.lastCardLayouts = [];
    this.cardSpec = { checked: 0, violations: [] };
    this.sound = null;
    this.colorblind = false;
    this.hideReroll = false;
    this._layout();
  }

  _isReduced() {
    if (this.reduceMotion) return true;
    try {
      if (!this._motionQuery && typeof matchMedia === 'function') {
        this._motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
      }
      return !!(this._motionQuery && this._motionQuery.matches);
    } catch (e) { return false; }
  }

  
  
  
  _p18EnsureNewWeapon(choices, weapons, evolved = null) {
    
    if (Array.isArray(choices) && choices.some((c) => c && c.encounter)) return choices;
    if (!p18BadgeActive() || !p18StorageOk() || p18RunCount() >= 3) return choices;
    if (!Array.isArray(choices) || !choices.length || !weapons) return choices;
    const BF = CONFIG.buildFocus || {};
    const passiveSet = new Set(BF.passives || []);
    const slots = (BF.slots && BF.slots.weapons) || 4;
    let ownedActive = 0;
    for (const id of Object.keys(CONFIG.weapons || {})) {
      if (!passiveSet.has(id) && (weapons[id] | 0) > 0) ownedActive++;
    }
    const taken = new Set(choices.map((c) => c && c.id).filter(Boolean));
    const legalPool = P18_NEW_WEAPON_PRIORITY.concat(P18_NEW.weapons.filter((id) => !P18_NEW_WEAPON_PRIORITY.includes(id)));
    const legal = legalPool.filter((id) => {
      const W = CONFIG.weapons[id];
      if (!W) return false;
      const lv = weapons[id] | 0;
      if (lv >= (W.maxLevel || 5)) return false;
      if (taken.has(id)) return false;
      return lv > 0 || ownedActive < slots;
    });
    if (!legal.length) return choices;
    const nextId = legal[this._p18InjectSeq % legal.length];
    if (choices.some((c) => c && !c.evolve && (c.kind || c.id) === nextId)) {
      this._p18InjectSeq++;
      return choices;
    }
    const id = legal[(this._p18InjectSeq++) % legal.length];
    const W = CONFIG.weapons[id];
    const lv = weapons[id] | 0;
    const rule = cardRule(id, Math.min(W.maxLevel || 5, lv + 1), CONFIG.weapons);
    const card = {
      kind: id, id,
      title: lv === 0 ? `获得 ${W.name}` : W.name,
      desc: rule || (lv === 0
        ? `${WEAPON_DESC[id]} ${WEAPON_COST[id]}`
        : p18WeaponUpgradeDesc(id, lv, W)),
      rule,
      verb: cardVerb(id),
      level: lv === 0 ? `新武器 · ${P18_NEW_WEAPON_TAG[id] || '新增'}` : `Lv${lv} → Lv${lv + 1}`,
      rarity: 'newWeapon',
      p18New: true,
    };
    const isRelevant = (c) => {
      if (!c) return true;
      if (c.evolve) return true;
      if (c.hullmod) return true;
      if (c.filler || String(c.id).indexOf('repair') === 0) return true;
      const wid = c.kind || c.id;
      if ((weapons[wid] | 0) > 0) return true; 
      if (passiveSet.has(wid)) {
        for (const k of Object.keys(EVO_CHAIN)) {
          if (EVO_CHAIN[k].withId === wid && (weapons[k] | 0) > 0 && !(evolved && evolved[k])) return true;
        }
        return false;
      }
      const chain = EVO_CHAIN[wid];
      if (chain && (weapons[chain.withId] | 0) > 0 && !(evolved && evolved[wid])) return true;
      return false;
    };
    const slotsOut = [];
    for (let i = choices.length - 1; i >= 0; i--) {
      const c = choices[i];
      if (!c || c.id === id) continue;
      if (isRelevant(c)) continue;
      slotsOut.push(i);
    }
    
    const verbOf = (c) => (c && (c.verb || (c.evolve ? '进化' : '强化'))) || '强化';
    let pickIdx = -1;
    if (slotsOut.length) {
      pickIdx = slotsOut[0];
      if (choices.length >= 2) {
        for (const i of slotsOut) {
          const trial = choices.slice();
          trial[i] = card;
          const vs = new Set(trial.filter(Boolean).map(verbOf));
          if (vs.size >= 2) { pickIdx = i; break; }
        }
        const trial0 = choices.slice(); trial0[pickIdx] = card;
        if (new Set(trial0.filter(Boolean).map(verbOf)).size < 2) return choices;
      }
    }
    
    if (pickIdx < 0) {
      for (let i = choices.length - 1; i >= 0; i--) {
        const c = choices[i];
        if (!c || c.id === id || c.evolve || c.hullmod) continue;
        const trial = choices.slice(); trial[i] = card;
        if (choices.length < 2 || new Set(trial.filter(Boolean).map(verbOf)).size >= 2) { pickIdx = i; break; }
      }
      if (pickIdx < 0) {
        for (let i = choices.length - 1; i >= 0; i--) {
          const c = choices[i];
          if (!c || c.id === id || c.evolve || c.hullmod) continue;
          pickIdx = i; break;
        }
      }
    }
    if (pickIdx < 0) return choices;
    const out = choices.slice();
    out[pickIdx] = card;
    // P22-Q05：新档新武器优先不得破坏“至少两张不同方向决策”，也不覆盖进化分叉面板
    if (out.some((c) => c && c.evolve)) return choices;
    const dirs = new Set(out.filter(Boolean).map((c) => cardDirectionOf(c)));
    if (dirs.size < 2) return choices;
    return out;
  }

  
  
  _layout() {
    const w = this.w, h = this.h;
    const cardN = Math.max(1, Math.min(3, (this.choices && this.choices.length) || 3));
    // P24-CARDUI v2：844×390 等短屏走单列 scroll-snap；1280/960 走三列等高。
    const scrollMode = (w <= 430) || (w >= 600 && h < 480);
    const tier = scrollMode ? 'sm' : (w >= 1100 ? 'lg' : 'md');
    this._mode = scrollMode ? 'scroll' : 'columns';
    this._tier = tier;
    this._compact = tier !== 'lg';
    this._short = scrollMode;

    if (scrollMode) {
      const padX = w <= 430 ? 22 : 44;
      const scrollTop = 48;
      const footerH = 46;
      const footerBottom = 10;
      const footerY = h - footerBottom - footerH;
      const scrollRect = { x: padX, y: scrollTop, w: Math.max(120, w - padX * 2), h: Math.max(120, footerY - 8 - scrollTop) };
      const cardW = scrollRect.w;
      const cardH = 216;
      const gap = 8;
      const contentH = cardN * cardH + (cardN - 1) * gap;
      const maxScroll = scrollRect.h >= contentH ? 0 : Math.max(0, contentH - cardH);
      const snaps = Array.from({ length: cardN }, (_, i) => Math.min(maxScroll, i * (cardH + gap)));
      this._scroll = {
        y: 0, target: 0, max: maxScroll, snaps, idx: 0, view: scrollRect,
        cardH, gap, baseY: scrollRect.y, dragging: false,
      };
      this._scrollBase = scrollRect.y;
      this.cards = Array.from({ length: cardN }, (_, i) => ({
        x: scrollRect.x, y: scrollRect.y + i * (cardH + gap), w: cardW, h: cardH,
      }));
      this._header = { x: padX, y: 13, w: w - padX * 2, h: 28, gap: 8 };
      this._footer = { x: padX, y: footerY, w: w - padX * 2, h: footerH };
      const btnH = 36;
      const btnY = footerY + Math.round((footerH - btnH) / 2);
      this._rerollBtn = { x: padX + 9, y: btnY, w: 104, h: btnH };
      this._skipBtn = { x: this._rerollBtn.x + this._rerollBtn.w + 6, y: btnY, w: 64, h: btnH };
      this._slots = { stacked: false, row: false, h: cardH, scroll: true };
      this.metrics = {
        compact: true,
        header: { ...this._header, top: 13 },
        cards: this.cards.map((c) => ({ ...c })),
        slots: { ...this._slots },
        reroll: { ...this._rerollBtn },
        skip: { ...this._skipBtn },
        footer: { ...this._footer },
      };
      return;
    }

    const padX = tier === 'lg' ? 40 : 24;
    const headTop = tier === 'lg' ? 26 : 18;
    const headH = tier === 'lg' ? 62 : 50;
    const gap = tier === 'lg' ? 20 : 14;
    const footerH = tier === 'lg' ? 48 : 42;
    const footerBottom = tier === 'lg' ? 30 : 22;
    const cardsTop = tier === 'lg' ? 108 : 82;
    const cardsBottom = footerBottom + footerH + (tier === 'lg' ? 10 : 8);
    const cardH = Math.max(180, h - cardsTop - cardsBottom);
    const totalW = w - padX * 2;
    const cardW = (totalW - gap * (cardN - 1)) / cardN;
    const footerY = h - footerBottom - footerH;
    this._header = { x: padX, y: headTop, w: totalW, h: headH, gap };
    this._footer = { x: padX, y: footerY, w: totalW, h: footerH };
    this.cards = Array.from({ length: cardN }, (_, i) => ({
      x: padX + i * (cardW + gap), y: cardsTop, w: cardW, h: cardH,
    }));
    this._scroll = null;
    this._scrollBase = cardsTop;
    const btnH = tier === 'lg' ? 36 : 32;
    const btnY = footerY + Math.round((footerH - btnH) / 2);
    this._rerollBtn = { x: padX + 12, y: btnY, w: tier === 'lg' ? 176 : 118, h: btnH };
    this._skipBtn = { x: this._rerollBtn.x + this._rerollBtn.w + 8, y: btnY, w: tier === 'lg' ? 74 : 64, h: btnH };
    this._slots = { stacked: false, row: false, h: cardH };
    this.metrics = {
      compact: tier !== 'lg',
      header: { ...this._header, top: headTop },
      cards: this.cards.map((c) => ({ ...c })),
      slots: { ...this._slots },
      reroll: { ...this._rerollBtn },
      skip: { ...this._skipBtn },
      footer: { ...this._footer },
    };
  }

  
  
  
  
  open(choices, playerId = null, reroll = null, weapons = null, hint = null, opts = {}) {
    this.active = true;
    
    this.kind = (opts && opts.kind) || 'level';
    this.hideReroll = !!(opts && opts.hideReroll);
    this.eyebrow = (opts && opts.eyebrow) || null;
    this.title = (opts && opts.title) || null;
    this.choices = this._p18EnsureNewWeapon(Array.isArray(choices) ? choices : [], weapons, (opts && opts.evolved) || this.evolved || null);
    this.playerId = playerId;
    this.weapons = weapons;
    this.evolved = (opts && opts.evolved) || null;
    this.hint = hint || null;
    this.time = 0;
    this._chromeMeta = (opts && opts.meta) || {};
    
    this.gate = MOTION.fast;
    this._picked = -1;
    this._closing = 0;
    this._pickedAt = 0;
    this._hover = -1;
    this._rawDown = false;
    this._drag = null;
    this._pendingTap = null;
    this._suppressTapUntil = 0;
    this.notice = null;
    this.noticeT = 0;
    this._press = { idx: -1, t: 0 };
    this._deny = { idx: -1, t: 0 };
    this._stamps = new Map();
    this.lastCardLayouts = [];
    this.cardSpec = { checked: 0, violations: [] };
    if (reroll) this.reroll = reroll;
    const per = (CONFIG.progression && CONFIG.progression.picksPerLevel) || 1;
    const want = opts && opts.picks != null ? Number(opts.picks) : per;
    
    this.picksRequired = Math.max(1, Math.min(Number.isFinite(want) ? want : per, Math.max(1, this.choices.length)));
    this.picksLeft = this.picksRequired;
    this.pickedSet = new Set();
    this.pickedList = [];
    for (const c of this.choices) if (c) delete c.picked;
    this._layout();
  }

  
  setChoices(choices) {
    if (!this.active) return false;
    this.choices = this._p18EnsureNewWeapon(Array.isArray(choices) ? choices : [], this.weapons, this.evolved || null);
    this.pickedSet = new Set();
    this.pickedList = [];
    this.picksLeft = this.picksRequired;
    this._picked = -1;
    this._pickedAt = 0;
    this._hover = -1;
    this._rawDown = false;
    this._drag = null;
    this._pendingTap = null;
    this._suppressTapUntil = 0;
    this.notice = null;
    this.noticeT = 0;
    this._press = { idx: -1, t: 0 };
    this._deny = { idx: -1, t: 0 };
    this._stamps = new Map();
    this.lastCardLayouts = [];
    this.cardSpec = { checked: 0, violations: [] };
    this.time = 0;
    this.gate = MOTION.fast;
    for (const c of this.choices) if (c) delete c.picked;
    this._layout();
    return true;
  }

  
  canSelect(idx) {
    return this.active && this.picksLeft > 0 && idx >= 0 && idx < this.choices.length
      && !!this.choices[idx] && !this.pickedSet.has(idx);
  }

  isPicked(idx) {
    return this.pickedSet.has(idx);
  }

  
  markPicked(idx) {
    if (!this.canSelect(idx)) return false;
    const ch = this.choices[idx];
    if (!ch) return false;
    this.pickedSet.add(idx);
    this.pickedList.push(idx);
    ch.picked = true;
    this._picked = idx;
    this._pickedAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    this._press = { idx: -1, t: 0 };
    this._pendingTap = null;
    this._stamps.set(idx, 0);
    this.picksLeft = Math.max(0, this.picksLeft - 1);
    this.notice = null;
    this.noticeT = 0;
    return true;
  }

  close() {
    
    
    if (this.active && this.picksLeft <= 0 && this.pickedList.length >= this.picksRequired) {
      this.active = false;
      // P24-CARDUI：确认择牌 / 离场 200ms（不延长世界逻辑停顿：active 立即为 false）
      this._closing = 0.2;
      this._closeAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (!this._pickedAt) this._pickedAt = this._closeAt;
      this.gate = 0;
      this._hover = -1;
      this._drag = null;
      this._pendingTap = null;
      this.time = Math.max(this.time, MOTION.panel + 0.06);
      return;
    }
    this._hardClose();
  }

  
  isFading() {
    if (this._closing <= 0) return false;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (now - this._closeAt >= this._closing * 1000) {
      this._hardClose();
      return false;
    }
    return true;
  }

  _hardClose() {
    this.active = false;
    this._closing = 0;
    this._closeAt = 0;
    this._picked = -1;
    this.choices = [];
    this.playerId = null;
    this.weapons = null;
    this.evolved = null;
    this.hint = null;
    this.kind = 'level';
    this.hideReroll = false;
    this.eyebrow = null;
    this.title = null;
    this.notice = null;
    this.noticeT = 0;
    this.picksRequired = 1;
    this.picksLeft = 0;
    this.pickedSet = new Set();
    this.pickedList = [];
    this.reroll = { free: false, ad: false, used: true };
    this._press = { idx: -1, t: 0 };
    this._deny = { idx: -1, t: 0 };
    this._stamps = new Map();
    this._hover = -1;
    this._rawDown = false;
    this._drag = null;
    this._pendingTap = null;
    this._suppressTapUntil = 0;
    this._pickedAt = 0;
    this.lastCardLayouts = [];
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;
    if (this.gate > 0) this.gate = Math.max(0, this.gate - dt);
    if (this._press.t > 0) {
      this._press.t = Math.max(0, this._press.t - dt);
      if (this._press.t <= 0) this._press.idx = -1;
    }
    if (this._deny.t > 0) {
      this._deny.t = Math.max(0, this._deny.t - dt);
      if (this._deny.t <= 0) this._deny.idx = -1;
    }
    for (const [idx, t] of this._stamps) {
      const nt = t + dt / 0.22;
      if (nt >= 1) this._stamps.delete(idx);
      else this._stamps.set(idx, nt);
    }
    if (this.noticeT > 0) {
      this.noticeT = Math.max(0, this.noticeT - dt);
      if (this.noticeT <= 0) this.notice = null;
    }
    const sc = this._scroll;
    if (sc && !sc.dragging) {
      const diff = sc.target - sc.y;
      if (Math.abs(diff) > 0.2) {
        sc.y += diff * Math.min(1, dt * 16);
        if (Math.abs(sc.target - sc.y) < 0.5) sc.y = sc.target;
        this._syncScrollCards();
      }
    }
  }

  
  _appear(i) {
    if (this._isReduced()) return 1;
    const x = Math.max(0, Math.min(1, (this.time - i * 0.06) / 0.26));
    return 1 - Math.pow(1 - x, 3);
  }

  _syncScrollCards() {
    const sc = this._scroll;
    if (!sc) return;
    for (let i = 0; i < this.cards.length; i++) {
      this.cards[i].x = sc.view.x;
      this.cards[i].y = sc.view.y + i * (sc.cardH + sc.gap) - sc.y;
      this.cards[i].w = sc.view.w;
      this.cards[i].h = sc.cardH;
    }
    sc.idx = Math.max(0, Math.min(this.cards.length - 1, Math.round(sc.y / (sc.cardH + sc.gap))));
  }

  _scrollSnapTo(idx) {
    const sc = this._scroll;
    if (!sc) return;
    const i = Math.max(0, Math.min(sc.snaps.length - 1, idx | 0));
    sc.idx = i;
    sc.target = sc.snaps[i] || 0;
    if (this._isReduced()) { sc.y = sc.target; this._syncScrollCards(); }
  }

  setScrollIndex(idx) {
    const sc = this._scroll;
    if (!sc) return;
    const i = Math.max(0, Math.min(sc.snaps.length - 1, idx | 0));
    sc.idx = i;
    sc.y = sc.snaps[i] || 0;
    sc.target = sc.y;
    sc.dragging = false;
    this._syncScrollCards();
  }

  scrollToCard(idx) { this.setScrollIndex(idx); }

  _cardAtPoint(x, y) {
    for (let i = 0; i < this.cards.length; i++) {
      if (!this.choices[i]) continue;
      const c = this.cards[i];
      if (x < c.x || x > c.x + c.w) continue;
      if (this._mode === 'scroll' && this._scroll) {
        const v = this._scroll.view;
        const top = Math.max(c.y, v.y);
        const bot = Math.min(c.y + c.h, v.y + v.h);
        if (y < top || y > bot) continue;
      } else if (y < c.y || y > c.y + c.h) continue;
      return i;
    }
    return -1;
  }

  _updateHover(x, y) {
    let idx = -1;
    if (this._cardAtPoint(x, y) >= 0) {
      idx = this._cardAtPoint(x, y);
      if (!this.canSelect(idx) || this._cardState(idx) === 'locked' || this._cardState(idx) === 'evolved') idx = -1;
    }
    if (idx !== this._hover) {
      this._hover = idx;
      this._hoverAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    }
  }

  onRawStart(x, y, id = 0) {
    this._rawDown = true;
    if (!this.active || this._mode !== 'scroll' || !this._scroll) return;
    const v = this._scroll.view;
    if (x >= v.x - 6 && x <= v.x + v.w + 6 && y >= v.y && y <= v.y + v.h) {
      this._drag = { startY: y, startScroll: this._scroll.y, lastY: y, moved: false };
      this._pendingTap = null;
      this._scroll.dragging = true;
    }
  }

  onRawMove(x, y, id = 0) {
    if (!this.active) return;
    const d = this._drag;
    if (d && this._scroll) {
      const dy = y - d.startY;
      if (Math.abs(dy) > 6) d.moved = true;
      if (d.moved) {
        d.lastY = y;
        const sc = this._scroll;
        sc.y = Math.max(0, Math.min(sc.max, d.startScroll - dy));
        sc.target = sc.y;
        sc.dragging = true;
        this._syncScrollCards();
        this._hover = -1;
        return;
      }
    }
    this._updateHover(x, y);
  }

  onRawEnd(x, y, id = 0) {
    this._rawDown = false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let picked = -1;
    const d = this._drag;
    this._drag = null;
    if (d) {
      if (d.moved) {
        if (this._scroll) {
          this._scroll.dragging = false;
          const sc = this._scroll;
          const idx = Math.max(0, Math.min(sc.snaps.length - 1, Math.round(sc.y / (sc.cardH + sc.gap))));
          this._scrollSnapTo(idx);
        }
        this._suppressTapUntil = now + 80;
        this._pendingTap = null;
      } else if (this._pendingTap && this.active) {
        const pt = this._pendingTap;
        this._pendingTap = null;
        if (now >= this._suppressTapUntil) {
          this._press = { idx: pt.idx, t: 0.1 };
          picked = pt.idx;
        }
      }
    } else if (this._pendingTap && this.active) {
      const pt = this._pendingTap;
      this._pendingTap = null;
      if (now >= this._suppressTapUntil) {
        this._press = { idx: pt.idx, t: 0.1 };
        picked = pt.idx;
      }
    }
    if (this._scroll && !d) this._scroll.dragging = false;
    return picked;
  }

  _hitBtn(b, x, y) {
    if (!b) return false;
    const padY = Math.max(0, (44 - b.h) / 2);
    const padX = Math.max(0, (44 - b.w) / 2);
    return x >= b.x - padX && x <= b.x + b.w + padX && y >= b.y - padY && y <= b.y + b.h + padY;
  }

  onTap(x, y) {
    if (!this.active) return -1;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now < this._suppressTapUntil) return -1;
    if (this.gate > 0) return -1;
    const rb = this._rerollBtn;
    if (!this.hideReroll && this._hitBtn(rb, x, y)) {
      const r = this.reroll;
      if (this.picksLeft < this.picksRequired) {
        this.notice = '已选 1 张 · 本面板不能重抽';
        this.noticeT = 1.8;
        return -1;
      }
      if (!r.used && (r.free || r.ad)) return 'reroll';
      this.notice = r.used ? '本局已重抽 · 不能再换' : '此刻不能重抽 · 继续航行';
      this.noticeT = 1.8;
      return -1;
    }
    if (!this.hideReroll && this.kind !== 'encounter' && this.kind !== 'pity' && this._hitBtn(this._skipBtn, x, y)) {
      if (this.picksLeft < this.picksRequired) {
        this.notice = '已选 1 张 · 本面板不能跳过';
        this.noticeT = 1.8;
        return -1;
      }
      return 'skip';
    }
    const i = this._cardAtPoint(x, y);
    if (i >= 0) {
      const ch = this.choices[i];
      if (this.pickedSet.has(i) || ch.picked) {
        this.notice = '这张已选过 · 换个方向';
        this.noticeT = 1.6;
        this._deny = { idx: i, t: 0.18 };
        if (this.sound) this.sound.play('cardDeny');
        return -1;
      }
      const st = this._cardState(i);
      if (st === 'locked' || st === 'evolved') {
        this.notice = st === 'locked' ? '未满足进化条件' : '已进化 · 形态质变';
        this.noticeT = 1.6;
        this._deny = { idx: i, t: 0.18 };
        if (this.sound) this.sound.play('cardDeny');
        return -1;
      }
      if (this._mode === 'scroll' && this._rawDown) {
        this._pendingTap = { idx: i, at: now };
        return -1;
      }
      this._press = { idx: i, t: 0.1 };
      return i;
    }
    return -1;
  }

  
  _kindOf(ch) {
    if (ch.encounter) return 'encounter';
    if (ch.evolve) return 'evolve';
    if (ch.hullmod) return 'hullmod';
    if (ch.filler || String(ch.id || '').indexOf('repair') === 0) return 'item';
    if (PASSIVE_IDS.has(ch.id) || PASSIVE_IDS.has(ch.kind)) return 'passive';
    if (SUMMON_IDS.has(ch.id) || SUMMON_IDS.has(ch.kind)) return 'summon';
    return 'weapon';
  }

  _rarityKey(ch) {
    const lbl = this._rarity(ch).label;
    if (lbl === '传说') return 'legendary';
    if (lbl === '史诗') return 'epic';
    if (lbl === '稀有') return 'rare';
    return 'common';
  }

  
  _ruleFor(ch, kind) {
    const id = ch.kind || ch.id || '';
    
    if (ch.pity) return String(ch.rule || ch.desc || '1:20 保底 · 形态质变');
    if (ch.rule && String(ch.rule).trim()) return String(ch.rule).trim();
    if (kind === 'evolve') {
      return String(ch.desc || '').split(/[；;，,]/)[0].trim() || '形态质变';
    }
    if (kind === 'hullmod') {
      return String(ch.desc || '船体改造').trim();
    }
    if (kind === 'item') {
      return String(ch.desc || '').split(/[；;，,]/)[0].trim() || '恢复船体';
    }
    const short = WEAPON_LORE_SHORT[id] || PASSIVE_LORE_SHORT[id] || '';
    let d = String(ch.desc || '');
    if (short && d.indexOf(`${short} · `) === 0) d = d.slice(short.length + 3);
    const isNew = /^获得/.test(String(ch.title || '')) || /^新武器/.test(String(ch.level || ''));
    if (WEAPON_CARD_RULE[id] && (isNew || d.indexOf('。') >= 0 || d.length > 26)) {
      return WEAPON_CARD_RULE[id];
    }
    return d || WEAPON_CARD_RULE[id] || short || '效果见规则';
  }

  _forkText(id) {
    const chain = EVO_CHAIN[id];
    if (!chain) return '';
    return chain.branchName ? `${chain.name}/${chain.branchName}` : chain.name;
  }

  
  _evoHintFor(ch, kind) {
    if (kind === 'encounter') return { text: '奇遇 · 后果不同 · 只拿 1 个', tone: 'oneAway' };
    if (ch.evolve) {
      const base = (CONFIG.weapons[ch.kind] || {}).name || ch.kind || '';
      if (ch.pity) {
        const fork = this._forkText(ch.kind);
        return { text: `1:20 保底·${fork ? `分叉 ${fork}` : `${base}进化`}`, tone: 'ready' };
      }
      const fork = this._forkText(ch.kind);
      return {
        text: fork ? `分叉：${fork}` : `由${base}进化`,
        tone: 'ready',
      };
    }
    if (kind === 'hullmod') return { text: '船体改造 · 常驻', tone: 'ready' };
    if (kind === 'item') return { text: '补给·不进进化', tone: '' };
    const id = ch.kind || ch.id;
    const w = this.weapons;
    if (this.evolved && this.evolved[id]) {
      const chain = EVO_CHAIN[id];
      return { text: `已进化·${chain ? (chain.branchName || chain.name) : '形态质变'}`, tone: 'evolved' };
    }
    const chain = EVO_CHAIN[id];
    if (chain) {
      const target = this._forkText(id);
      if (!w) return { text: `→${target}`, tone: '' };
      const need = this._need(id);
      const max = (CONFIG.weapons[id] || {}).maxLevel || 5;
      const cur = w[id] || 0;
      const next = Math.min(max, cur + 1);
      const partner = w[chain.withId] || 0;
      if (cur >= need.w && partner >= need.p) return { text: chain.branchName ? `可进化·分叉 ${target}` : `可进化→${target}`, tone: 'ready' };
      if (next >= need.w && partner >= need.p) return { text: chain.branchName ? `差1张·分叉 ${target}` : `差1张→${target}`, tone: 'oneAway' };
      return {
        text: `→${target} ${Math.min(next, need.w)}/${need.w}·${Math.min(partner, need.p)}/${need.p}`,
        tone: '',
      };
    }
    const partnerIds = Object.keys(EVO_CHAIN)
      .filter((k) => EVO_CHAIN[k].withId === id && !(this.evolved && this.evolved[k]));
    if (partnerIds.length) {
      const ranked = partnerIds.map((k) => {
        const need = this._need(k);
        const partnerLv = w ? (w[k] || 0) : 0;
        const selfNext = w ? Math.min((CONFIG.weapons[id] || {}).maxLevel || 3, (w[id] || 0) + 1) : 0;
        return {
          k,
          owned: partnerLv > 0,
          ready: !!w && partnerLv >= need.w && selfNext >= need.p,
        };
      }).sort((a, b) => (b.owned - a.owned) || (b.ready - a.ready));
      const top = ranked[0];
      const c0 = EVO_CHAIN[top.k];
      const nm = c0.branchName ? `${c0.name}/${c0.branchName}` : c0.name;
      const more = ranked.length > 1 ? ` +${ranked.length - 1}` : '';
      return {
        text: `${top.ready ? '就绪' : '推进'}→${nm}${more}`,
        tone: top.ready ? 'oneAway' : '',
      };
    }
    return { text: '无进化线', tone: '' };
  }

  _cardView(ch) {
    const kind = this._kindOf(ch);
    const rarity = this._rarityKey(ch);
    const name = normalizeCardName(ch.title || CONFIG.weapons[ch.kind || ch.id]?.name || ch.id || '');
    const rule = this._ruleFor(ch, kind);
    const evo = this._evoHintFor(ch, kind);
    const icon = ch.icon || (ch.evolve && ch.kind ? `evo_${ch.kind}` : (ch.kind || ch.id));
    const baseId = kind === 'evolve' ? (String(ch.icon || '').indexOf('evo_') === 0 ? String(ch.icon).slice(4) : (ch.kind || '')) : '';
    return {
      id: ch.id || ch.kind,
      kind,
      rarity,
      name,
      rule,
      evo: evo.text,
      evoTone: evo.tone,
      icon,
      baseId,
      baseName: baseId ? ((CONFIG.weapons[baseId] || {}).name || baseId) : '',
      footer: ch.level || '',
      p18New: !!(p18BadgeActive() && p18CardIsNew(ch)),
    };
  }

  _evoEntryFor(ch) {
    if (!ch) return null;
    if (ch.id) {
      const hit = EVOLUTIONS.find((e) => e.cardId === ch.id);
      if (hit) return hit;
    }
    if (ch.evoName) {
      const hit = EVOLUTIONS.find((e) => e.name === ch.evoName);
      if (hit) return hit;
    }
    if (ch.evolve && ch.kind) {
      const list = EVO_BY_WEAPON[ch.kind] || [];
      return list.find((e) => !!e.branch === !!ch.branch) || list[0] || null;
    }
    return null;
  }

  _evoWeaponId(ch) {
    if (!ch) return '';
    const evo = this._evoEntryFor(ch);
    if (evo && evo.weapon) return evo.weapon;
    if (ch.kind && ch.kind !== 'evolve') return ch.kind;
    if (ch.evoVariant && ch.kind && ch.kind !== 'evolve') return ch.kind;
    return '';
  }

  _evolvedCard(ch) {
    if (!ch) return false;
    if (ch.evolved === true) return true;
    if (!ch.evolve) return false;
    if (!this.evolved) return false;
    return !!this.evolved[this._evoWeaponId(ch)];
  }

  _lockedCard(ch) {
    if (!ch) return false;
    if (ch.locked === true) return true;
    if (!ch.evolve || ch.pity) return false;
    if (!this.weapons) return false;
    const weaponId = this._evoWeaponId(ch);
    if (!weaponId) return false;
    const need = this._need(weaponId);
    const curW = this.weapons[weaponId] | 0;
    const evo = this._evoEntryFor(ch);
    const partnerId = evo ? evo.passive : ((EVO_CHAIN[weaponId] || {}).withId);
    const curP = partnerId ? (this.weapons[partnerId] | 0) : 0;
    return curW < need.w || curP < need.p;
  }

  _cardState(i) {
    const ch = this.choices[i];
    if (!ch) return 'disabled';
    if (this.pickedSet.has(i)) return 'selected';
    if (this._press && this._press.idx === i && this._press.t > 0) return 'pressed';
    if (this.picksLeft <= 0 || ch.picked) return 'unpicked';
    if (this._evolvedCard(ch)) return 'evolved';
    if (!this.canSelect(i)) return 'unpicked';
    if (this._lockedCard(ch)) return 'locked';
    if (this._hover === i) return 'hover';
    return 'available';
  }

  _stripNums(s) {
    let out = String(s == null ? '' : s).trim();
    if (!out) return '';
    out = out.replace(/[：:]\s*[·；;].*$/, '').replace(/[0-9]+(?:\.[0-9]+)?(?:%|\/[^\s·；;，,]+)?\s*(?:秒|s|发|级|个|只|条|次|点)?/g, '');
    out = out.replace(/[（(]\s*[）)]/g, '').replace(/\s*·\s*·\s*/g, ' · ').replace(/[·；;，,]\s*$/g, '').replace(/\s+/g, ' ').trim();
    return out;
  }

  _plainRuleFor(ch, kind) {
    if (ch.evolve) {
      const evo = this._evoEntryFor(ch);
      const cid = (evo && evo.cardId) || (String(ch.id || '').indexOf('pityEvolve:') === 0 ? '' : ch.id);
      if (cid && CARD_V2_EVO_RULE[cid]) return CARD_V2_EVO_RULE[cid];
      const d = String(ch.desc || ch.rule || '').trim();
      const stripped = this._stripNums(d);
      if (stripped && stripped.length >= 4) return stripped;
      if (evo && evo.lore) return evo.lore;
      return '改变攻击方式，整体变强。';
    }
    const id = ch.kind || ch.id || '';
    if (CARD_V2_RULE[id]) return CARD_V2_RULE[id];
    if (WEAPON_CARD_RULE[id]) return WEAPON_CARD_RULE[id];
    if (kind === 'hullmod') return this._stripNums(ch.desc || ch.rule || '船体改造') || '船体改造 · 常驻';
    if (kind === 'encounter') return this._stripNums(ch.desc || ch.rule || ch.title || '奇遇选项 · 后果不同') || '奇遇选项 · 后果不同';
    if (kind === 'item') return CARD_V2_RULE[id] || this._stripNums((ch.rule || ch.desc || '修补船体')) || '立刻生效';
    const raw = String(ch.rule || ch.desc || '').trim();
    return this._stripNums(raw) || WEAPON_LORE_SHORT[id] || PASSIVE_LORE_SHORT[id] || '效果见规则';
  }

  _fmtNum(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return String(v);
    return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
  }

  _textChips(text) {
    const segs = String(text || '').split(/[·；;]/).map((s) => s.trim()).filter(Boolean);
    const out = [];
    for (const seg of segs) {
      const parts = [];
      const re = /([0-9]+(?:\.[0-9]+)?(?:%|\/[^\s·；;，,]+)?(?:\s*(?:秒|s|发|条|个|只|次|点))?|×[0-9.]+|→)/g;
      let last = 0, m;
      while ((m = re.exec(seg))) {
        if (m.index > last) parts.push({ t: seg.slice(last, m.index) });
        parts.push({ t: m[0], hi: true });
        last = re.lastIndex;
      }
      if (last < seg.length) parts.push({ t: seg.slice(last) });
      if (!parts.length) parts.push({ t: seg });
      out.push({ parts });
      if (out.length >= 4) break;
    }
    return out;
  }

  _deltaChipsFor(ch, kind) {
    const mk = (label, hi, unit = '') => ({
      parts: [{ t: `${label} ` }, { t: String(hi), hi: true }, ...(unit ? [{ t: unit }] : [])],
    });
    const mkPair = (label, before, after, unit = '') => ({
      parts: [{ t: `${label} ` }, { t: `${this._fmtNum(before)}→${this._fmtNum(after)}`, hi: true }, ...(unit ? [{ t: unit }] : [])],
    });
    if (ch.evolve) {
      const evo = this._evoEntryFor(ch);
      const cid = (evo && evo.cardId) || ch.id || '';
      const E = CONFIG.evolution || {};
      if (cid === 'evolveBroadside') {
        const W = CONFIG.weapons.broadside || {};
        const cur = Math.max(1, Math.min(W.maxLevel || 5, (this.weapons && this.weapons.broadside) || 1));
        const shotsNow = (W.shots && W.shots[cur - 1]) || 0;
        const fan = E.fan != null ? E.fan : 5;
        return [
          mkPair('每舷', shotsNow || fan, fan, ' 发'),
          mk('附燃', `${this._fmtNum(E.burnDps)}/秒 × ${this._fmtNum(E.burnTime)}s`),
          mk('爆燃半径', this._fmtNum(E.burnRadius)),
          mk('扇形', fan, ' 连发'),
        ];
      }
      if (cid === 'evolveBroadsideBranch') {
        return [
          mk('每舷', this._fmtNum(E.evoBroadsideBranchShots || 5), ' 发'),
          mk('伤害', `×${this._fmtNum(E.evoBroadsideBranchDmg || 1.15)}`),
          mk('穿透', this._fmtNum(E.evoBroadsideBranchPierce || 4)),
          mk('射速', `×${this._fmtNum(E.evoBroadsideBranchIntervalMul || 1.22)}（更慢）`),
        ];
      }
      if (cid === 'evolveWhirlpool') {
        return [
          mk('漩涡', `+${this._fmtNum(E.evoWhirlPools || 1)}`),
          mk('半径', `×${this._fmtNum(E.evoWhirlRadius || 1.18)}`),
          mk('拉力', `×${this._fmtNum(E.evoWhirlPull || 1.35)}`),
          mk('持续打湿', '接雷 / 冰'),
        ];
      }
      const desc = (evo && evo.desc) || ch.desc || '';
      const chips = this._textChips(desc);
      if (chips.length) return chips;
      return this._textChips(ch.rule || '形态质变');
    }
    const id = ch.kind || ch.id || '';
    const W = CONFIG.weapons && CONFIG.weapons[id];
    if (W) {
      const cur = this.weapons ? (this.weapons[id] | 0) : 0;
      const maxLv = W.maxLevel || 5;
      const curLv = cur > 0 ? Math.min(maxLv, cur) : 0;
      const nextLv = Math.min(maxLv, (curLv || 0) + 1);
      const i0 = Math.max(0, (curLv || 1) - 1);
      const i1 = Math.max(0, nextLv - 1);
      const order = id === 'broadside'
        ? ['shots', 'damage', 'interval', 'radius']
        : ['damage', 'radius', 'interval', 'maxPools', 'shots', 'count', 'length', 'extra', 'burn', 'pierce', 'range', 'hold', 'slam'];
      const labels = {
        shots: '每舷', damage: '伤害', radius: '半径', interval: '间隔', maxPools: '涡数',
        count: '数量', length: '长度', extra: '连锁 +', burn: '灼烧', pierce: '穿透',
        range: '射程', hold: '系留', slam: '拖撞', speed: '速度', width: '网宽',
      };
      const units = { interval: 's', burn: '/跳', shots: ' 发', count: ' 个' };
      const out = [];
      for (const f of order) {
        const arr = W[f];
        if (!Array.isArray(arr) || !arr.length) continue;
        const v0 = arr[Math.min(arr.length - 1, i0)];
        const v1 = arr[Math.min(arr.length - 1, i1)];
        if (v0 == null || v1 == null) continue;
        const label = labels[f] || f;
        const unit = units[f] || '';
        if (curLv > 0) {
          if (Number(v0) !== Number(v1)) out.push(mkPair(label, v0, v1, unit));
        } else {
          out.push(mk(label, this._fmtNum(v1), unit));
        }
        if (out.length >= 4) break;
      }
      if (out.length) return out;
    }
    if (kind === 'item' || ch.filler || String(ch.id || '').indexOf('repair') === 0) {
      const chips = this._textChips(ch.rule || ch.desc || '');
      if (chips.length) return chips;
    }
    const fromRule = this._textChips(cardRule(id, Math.min((W && W.maxLevel) || 5, ((this.weapons && this.weapons[id]) | 0) + 1 || 1), CONFIG.weapons));
    if (fromRule.length) return fromRule;
    return this._textChips(ch.rule || ch.desc || '');
  }

  _iconPlanFor(ch, baseView) {
    let key = ch && ch.icon ? String(ch.icon)
      : (ch && ch.evolve && ch.kind ? `evo_${ch.kind}${ch.branch ? '_branch' : ''}` : String((ch && (ch.kind || ch.id)) || ''));
    if (ch && ch.evolve && ch.branch && key.indexOf('_branch') < 0 && key.indexOf('evo_') === 0) key += '_branch';
    const ids = [];
    const push = (v) => { if (v && !ids.includes(v)) ids.push(v); };
    if (CARD_V2_ICON[key]) push(CARD_V2_ICON[key]);
    if (key.indexOf('evo_') === 0) {
      push(key);
      const noEvo = key.slice(4);
      push(noEvo);
      if (CARD_V2_ICON[noEvo]) push(CARD_V2_ICON[noEvo]);
      if (baseView && baseView.baseId && CARD_V2_ICON[baseView.baseId]) push(CARD_V2_ICON[baseView.baseId]);
    } else {
      push(key);
      if (CARD_V2_ICON[key]) push(CARD_V2_ICON[key]);
    }
    if (!ids.length) push(key || 'broadside');
    return ids;
  }

  _pathFor(ch, kind, state, name) {
    const wName = (id) => (CONFIG.weapons && CONFIG.weapons[id] && CONFIG.weapons[id].name) || id || '';
    const W = this.weapons;
    if (kind === 'encounter') {
      return {
        title: '奇遇', branch: false, tone: '',
        nodes: [{ text: '潮汐岔路', tone: 'done' }, { text: name || '择一而行', tone: 'next' }],
        note: '奇遇 · 后果不同 · 只拿 1 个',
      };
    }
    if (kind === 'hullmod') {
      return {
        title: '船体改造', branch: false, tone: '',
        nodes: [{ text: name || '船体改造', tone: 'done' }, { text: '本局常驻', tone: 'next' }],
        note: '船体改造 · 常驻生效 · 不进进化',
      };
    }
    if (kind === 'item') {
      return {
        title: '补给', branch: false, tone: '',
        nodes: [{ text: name || '补给', tone: 'done' }, { text: '立刻生效', tone: 'next' }],
        note: '补给 · 不进进化',
      };
    }
    if (ch.evolve) {
      const evo = this._evoEntryFor(ch);
      const weaponId = this._evoWeaponId(ch);
      const need = this._need(weaponId);
      const partnerId = evo ? evo.passive : ((EVO_CHAIN[weaponId] || {}).withId);
      const wN = wName(weaponId);
      const pN = wName(partnerId) || ((EVO_CHAIN[weaponId] || {}).withName) || '';
      const curW = W ? (W[weaponId] | 0) : need.w;
      const curP = W && partnerId ? (W[partnerId] | 0) : need.p;
      const met = curW >= need.w && curP >= need.p;
      const target = (evo && evo.name) || ch.evoName
        || ((EVO_CHAIN[weaponId] || {}).branchName && ch.branch ? EVO_CHAIN[weaponId].branchName : (EVO_CHAIN[weaponId] || {}).name) || '形态质变';
      const isBranch = !!(ch.branch || (evo && evo.branch));
      const nodes = [
        { text: `${wN} Lv${need.w}${pN ? ` + ${pN} Lv${need.p}` : ''}`, tone: met ? 'done' : '' },
        { text: target, tone: 'next' },
      ];
      const list = EVO_BY_WEAPON[weaponId] || [];
      const other = list.find((e) => e.name !== target);
      let note;
      if (state === 'evolved') note = '已进化 · 形态质变';
      else if (ch.pity) note = isBranch && other ? `1:20 保底 · 与 ${other.name} 二选一` : '1:20 保底 · 自选形态质变';
      else if (!met) note = `未解锁 · 当前 ${Math.min(curW, need.w)}/${need.w}${pN ? ` · ${pN} ${Math.min(curP, need.p)}/${need.p}` : ''}`;
      else if (isBranch && other) note = `与 ${other.name} 二选一 · 条件已满足`;
      else if (other) note = `分支：${other.name} 二选一 · 条件已满足`;
      else note = '条件已满足';
      return { title: isBranch ? '进化路径 · 分支' : '进化路径', branch: isBranch, nodes, note, tone: met ? 'ready' : '' };
    }
    const id = ch.kind || ch.id || '';
    const chain = EVO_CHAIN[id];
    if (chain && !(this.evolved && this.evolved[id])) {
      const need = this._need(id);
      const cur = W ? (W[id] | 0) : 0;
      const partner = chain.withId;
      const pLv = W && partner ? (W[partner] | 0) : 0;
      const target = chain.branchName ? `${chain.name} / ${chain.branchName}` : chain.name;
      const nodes = [{ text: `${wName(id)} Lv${cur || 1}`, tone: 'done' }, { text: target, tone: 'next' }];
      let note;
      if (!W) note = `需 ${wName(id)} Lv${need.w} + ${wName(partner)} Lv${need.p}`;
      else if (cur >= need.w && pLv >= need.p) note = '条件已满足 · 可进化';
      else if (cur + 1 >= need.w && pLv >= need.p) note = `差 1 张 · ${wName(partner)} Lv${need.p} 已满足`;
      else note = `需 ${wName(id)} Lv${need.w} + ${wName(partner)} Lv${need.p} · 当前 ${cur}/${need.w}`;
      return { title: chain.branchName ? '进化路径 · 分支' : '进化路径', branch: !!chain.branchName, nodes, note, tone: (cur >= need.w && pLv >= need.p) ? 'ready' : '' };
    }
    const partnerKeys = Object.keys(EVO_CHAIN).filter((k) => EVO_CHAIN[k].withId === id && !(this.evolved && this.evolved[k]));
    if (partnerKeys.length) {
      const ranked = partnerKeys.map((k) => ({ k, owned: !!(W && (W[k] | 0) > 0) }))
        .sort((a, b) => (b.owned ? 1 : 0) - (a.owned ? 1 : 0));
      const top = ranked[0];
      const chain2 = EVO_CHAIN[top.k];
      const need = this._need(top.k);
      const target = chain2.branchName ? `${chain2.name} / ${chain2.branchName}` : chain2.name;
      const nodes = [{ text: `${wName(top.k)} Lv${need.w} + ${wName(id)} Lv${need.p}`, tone: 'done' }, { text: target, tone: 'next' }];
      const curN = W ? (W[id] | 0) : 0;
      return {
        title: chain2.branchName ? '进化路径 · 分支' : '进化路径',
        branch: !!chain2.branchName, nodes, tone: '',
        note: `需 ${wName(top.k)} Lv${need.w} + ${wName(id)} Lv${need.p} · 当前 ${curN}/${need.p}`,
      };
    }
    return {
      title: '进化路径', branch: false, tone: '',
      nodes: [{ text: `${name || wName(id)} Lv${(W && W[id] | 0) || 1}`, tone: 'done' }, { text: kind === 'passive' ? '独立机制' : '升满即成型', tone: 'next' }],
      note: kind === 'passive' ? '无进化线 · 独立机制被动' : '无进化线 · 升满即成型',
    };
  }

  _cardV2View(ch) {
    const base = this._cardView(ch);
    const kind = base.kind;
    const id = ch.kind || ch.id || '';
    const evoEntry = this._evoEntryFor(ch);
    const isEvolve = !!ch.evolve;
    let name = base.name;
    if (isEvolve && ch.evoName) name = ch.evoName;
    if (isEvolve && evoEntry) name = evoEntry.name;
    if (String(ch.title || '').indexOf('保底进化 · ') === 0) name = String(ch.title).slice('保底进化 · '.length);
    name = normalizeCardName(name);
    const evolved = this._evolvedCard(ch);
    const locked = this._lockedCard(ch);
    const stateGuess = evolved ? 'evolved' : (locked ? 'locked' : 'available');
    const rule = this._plainRuleFor(ch, kind);
    const wName = (k) => (CONFIG.weapons && CONFIG.weapons[k] && CONFIG.weapons[k].name) || k || '';
    const W = this.weapons;
    let levelText = ch.level || '';
    let lineage = '';
    if (isEvolve) {
      const weaponId = this._evoWeaponId(ch);
      const curLv = W ? (W[weaponId] | 0) : 0;
      const evo = evoEntry;
      const partner = evo ? evo.passive : ((EVO_CHAIN[weaponId] || {}).withId);
      const isBranch = !!(ch.branch || (evo && evo.branch));
      levelText = ch.pity ? '1:20 保底' : (isBranch ? `Lv${curLv || 1} → 分支` : `Lv${curLv || 1} → 质变`);
      const need = this._need(weaponId);
      const met = W ? ((W[weaponId] | 0) >= need.w && (W[partner] | 0) >= need.p) : true;
      lineage = `${wName(weaponId)}${partner ? ` × ${wName(partner)}` : ''} · ${met ? '已满足' : '未满足'}`;
    } else if (kind === 'weapon' || kind === 'summon' || kind === 'passive') {
      const cur = W ? (W[id] | 0) : 0;
      if (!levelText || levelText === '消耗品') levelText = cur > 0 ? `Lv${cur} → Lv${cur + 1}` : '新武器';
      lineage = cur > 0 ? `${name} Lv${cur} → Lv${cur + 1} · 升级` : `${name} · 新武器`;
    } else if (kind === 'item') {
      levelText = '消耗品';
      lineage = '补给 · 立刻生效';
    } else if (kind === 'hullmod') {
      levelText = '船体改造';
      lineage = '船体改造 · 常驻生效';
    } else if (kind === 'encounter') {
      levelText = '择一';
      lineage = '奇遇 · 后果不同';
    }
    const direction = cardDirectionOf(ch);
    const tags = [];
    if (kind === 'evolve') {
      const isBranch = !!(ch.branch || (evoEntry && evoEntry.branch));
      tags.push({ t: isBranch ? '分支进化' : '进化', cls: isBranch ? 'verm' : 'amber' });
      tags.push({ t: ch.pity ? '保底' : (isBranch ? '破甲' : '形态质变'), cls: 'bone' });
    } else if (kind === 'hullmod') {
      tags.push({ t: '船体改造', cls: 'amber' }); tags.push({ t: '常驻', cls: 'bone' });
    } else if (kind === 'encounter') {
      tags.push({ t: '奇遇', cls: 'verm' }); tags.push({ t: '择一', cls: 'bone' });
    } else if (kind === 'item') {
      tags.push({ t: '补给', cls: 'teal' }); tags.push({ t: direction === '奇遇' ? '生存' : direction, cls: 'bone' });
    } else if (kind === 'passive') {
      tags.push({ t: '被动升级', cls: 'teal' }); tags.push({ t: direction, cls: 'bone' });
    } else if (kind === 'summon') {
      tags.push({ t: '召唤', cls: 'teal' }); tags.push({ t: direction, cls: 'bone' });
    } else {
      tags.push({ t: '武器升级', cls: 'teal' }); tags.push({ t: direction, cls: 'bone' });
    }
    const path = this._pathFor(ch, kind, stateGuess, name);
    const deltas = this._deltaChipsFor(ch, kind);
    const iconIds = this._iconPlanFor(ch, base);
    return {
      ...base,
      id: base.id || id,
      kind,
      kindKey: kind,
      rarity: base.rarity,
      name,
      levelText,
      lineage,
      rule,
      tags,
      path,
      deltas,
      iconIds,
      fallbackKey: base.icon || id,
      cta: '选择此牌',
      p18New: base.p18New,
    };
  }

  _chromeData() {
    const BF = CONFIG.buildFocus || {};
    const passiveSet = new Set(BF.passives || []);
    const SL = BF.slots || { weapons: 4, passives: 3 };
    let activeN = 0, passiveN = 0;
    if (this.weapons) {
      for (const k of Object.keys(this.weapons)) {
        if ((this.weapons[k] | 0) <= 0) continue;
        if (passiveSet.has(k)) passiveN++; else activeN++;
      }
    }
    const wShown = Math.min(activeN, SL.weapons), pShown = Math.min(passiveN, SL.passives);
    const meta = this._chromeMeta || {};
    const total = meta.totalTime || (CONFIG.run && CONFIG.run.duration) || 180;
    const fmtTime = (s) => {
      const v = Math.max(0, Number(s) || 0);
      return `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`;
    };
    const level = meta.level != null ? meta.level : null;
    const time = meta.time != null ? meta.time : null;
    const title = this.title ? String(this.title)
      : (this.playerId === null ? '潮流闸口' : `P${this.playerId + 1} · 潮流闸口`);
    const kicker = this.hint || this.eyebrow || (this.kind === 'encounter' ? '奇 遇 · 择 一' : '潮 流 闸 口 · 择 卡');
    const subtitle = `单张择牌 · 三选一${level != null ? ` · 第 ${level} 次择牌` : ''}${time != null ? ` · ${fmtTime(time)} / ${fmtTime(total)}` : ''}`;
    const pills = [];
    if (meta.shipName) pills.push({ t: `${meta.shipName}${meta.stage ? ` · 第 ${meta.stage} 阶` : ''}`, hideShort: true });
    if (level != null) pills.push({ t: `Lv ${level}`, hideShort: true });
    pills.push({ t: `武器 ${wShown}/${SL.weapons} · 被动 ${pShown}/${SL.passives}` });
    if (this.kind === 'pity' || (meta.pity && meta.pity > 0)) pills.push({ t: '1:20 保底已启用', amber: true });
    else pills.push({ t: '三选一', amber: true });
    const build = [];
    if (this.weapons) {
      const ids = Object.keys(this.weapons).filter((k) => (this.weapons[k] | 0) > 0);
      const ordered = ids.sort((a, b) => {
        const pa = passiveSet.has(a) ? 1 : 0, pb = passiveSet.has(b) ? 1 : 0;
        if (pa !== pb) return pa - pb;
        return (this.weapons[b] | 0) - (this.weapons[a] | 0);
      });
      for (const k of ordered) {
        const bv = { id: k, kind: k, name: (CONFIG.weapons[k] || {}).name || k };
        const base = this._cardView(bv);
        build.push({ id: k, name: (CONFIG.weapons[k] || {}).name || k, lv: this.weapons[k] | 0, iconId: this._iconPlanFor(bv, base)[0] });
      }
    }
    return { title, kicker, subtitle, pills, build, level, time };
  }

  
  _need(id) {
    const evo = CONFIG.evolution || {};
    if (id === 'broadside') return { w: evo.broadsideLv || 3, p: evo.sailLv || 1 };
    return { w: evo.weaponLv || 2, p: evo.passiveLv || 1 };
  }

  
  
  _synergy(ch) {
    if (ch.encounter) return { text: `奇遇 · ${ch.tag || '后果不同'} · 只选 1 个`, ready: false, oneAway: false, noEvo: true };
    if (ch.evolve) {
      const base = (CONFIG.weapons[ch.kind] || {}).name || ch.kind;
      const need = this._need(ch.kind);
      const fork = this._forkText(ch.kind);
      if (ch.pity) {
        return {
          text: `1:20 保底 · 自选${fork || base}形态质变 · 条件已豁免`,
          ready: true, oneAway: false, branch: !!ch.branch, pity: true,
        };
      }
      return {
        text: fork
          ? `分叉：${fork}（二选一） · 由 ${base} 进化 · 需 武器Lv${need.w}+被动Lv${need.p} · 条件已满足`
          : `由 ${base} 进化 · 需 武器Lv${need.w}+被动Lv${need.p} · 条件已满足`,
        ready: true,
        oneAway: false,
        branch: !!ch.branch,
      };
    }
    if (ch.hullmod) {
      return { text: '船体改造 · 常驻生效 · 不进进化', ready: false, oneAway: false, noEvo: true };
    }
    const w = this.weapons;
    if (!w) return null;
    const id = ch.kind || ch.id;
    if (ch.filler || String(ch.id).indexOf('repair') === 0) {
      return { text: '补给 · 不进进化', ready: false, oneAway: false, noEvo: true };
    }
    const chain = EVO_CHAIN[id];
    if (chain) {
      if (this.evolved && this.evolved[id]) {
        return { text: '已进化 · 形态质变', ready: true, oneAway: false, evolved: true };
      }
      const max = (CONFIG.weapons[id] || {}).maxLevel || 5;
      const cur = w[id] || 0;
      const next = Math.min(max, cur + 1);
      const partner = w[chain.withId] || 0;
      const need = this._need(id);
      const target = chain.branchName ? `${chain.name} / ${chain.branchName}` : chain.name;
      if (cur >= need.w && partner >= need.p) {
        return {
          text: chain.branchName
            ? `可进化 · ${target}（二选一） · 条件已满足`
            : `可进化 · ${chain.name} · 条件已满足`,
          ready: true, oneAway: false,
        };
      }
      if (next >= need.w && partner >= need.p) {
        return { text: `差 1 张 · 进化就绪 · ${target}`, ready: true, oneAway: true };
      }
      
      return {
        text: `进化 → ${target} · 武器 ${Math.min(next, need.w)}/${need.w} · ${chain.withName} ${Math.min(partner, need.p)}/${need.p}`,
        ready: false,
        oneAway: false,
      };
    }
    const partnerIds = Object.keys(EVO_CHAIN)
      .filter((k) => EVO_CHAIN[k].withId === id && !(this.evolved && this.evolved[k]));
    if (partnerIds.length) {
      const max = (CONFIG.weapons[id] || {}).maxLevel || 3;
      const next = Math.min(max, (w[id] || 0) + 1);
      
      const ranked = partnerIds.map((k) => {
        const need = this._need(k);
        return { k, owned: (w[k] || 0) > 0, ready: (w[k] || 0) >= need.w && next >= need.p };
      }).sort((a, b) => (b.owned - a.owned) || (b.ready - a.ready));
      const labelOf = (k) => {
        const c = EVO_CHAIN[k];
        return c.branchName ? `${c.name}/${c.branchName}` : c.name;
      };
      const names = ranked.slice(0, 2).map((r) => labelOf(r.k)).join(' / ');
      const more = ranked.length > 2 ? ` 等${ranked.length}条` : '';
      const ready = ranked.some((r) => r.ready);
      const needP = this._need(ranked[0].k).p;
      return {
        text: ready
          ? `差 1 张 · 补被动到Lv${needP} 即进化 · ${names}${more}`
          : `推进进化 · ${names}${more} · 需 被动Lv${needP}`,
        ready,
        oneAway: ready,
      };
    }
    
    const passiveSet = new Set((CONFIG.buildFocus && CONFIG.buildFocus.passives) || []);
    const isPassive = passiveSet.has(ch.kind || ch.id);
    return {
      text: isPassive ? '无进化线 · 独立机制被动' : '无进化线 · 升满即成型',
      ready: false, oneAway: false, noEvo: true,
    };
  }

  
  
  _rarity(ch) {
    if (ch.encounter) return FEEL.rarity.newWeapon;
    if (ch.evolve) return FEEL.rarity.evolve;
    if (ch.hullmod) return FEEL.rarity.hullmod || FEEL.rarity.newWeapon;
    if (ch.filler || String(ch.id).indexOf('repair') === 0) return FEEL.rarity.numeric;
    const syn = this._synergy(ch);
    if (syn && syn.oneAway) return FEEL.rarity.synergy;
    if (ch.rarity === 'newWeapon') return FEEL.rarity.newWeapon;
    if (ch.rarity === 'synergy') return FEEL.rarity.synergy;
    return FEEL.rarity.numeric;
  }

  
  
  _drawCard(ctx, c, ch, appear, i, t, fadeMul = 1) {
    const view = this._cardV2View(ch);
    const state = this._cardState(i);
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const selElapsed = this._pickedAt ? Math.max(0, now - this._pickedAt) : 9999;
    const selectedK = Math.min(1, selElapsed / 140);
    const unpickedK = Math.min(1, selElapsed / 120);
    const hoverK = state === 'hover' ? Math.min(1, Math.max(0, (now - (this._hoverAt || 0)) / 150)) : 0;
    const layout = drawCardV2(ctx, c, view, {
      state,
      tier: this._tier || 'md',
      appear,
      alpha: fadeMul,
      selectedK,
      unpickedK,
      hoverK,
      reduceMotion: this._isReduced(),
      getImage: (id) => (this.images && this.images.get ? this.images.get(id) : null),
    });
    if (!this.lastCardLayouts[i]) this.lastCardLayouts[i] = {};
    this.lastCardLayouts[i] = Object.assign(this.lastCardLayouts[i], layout, {
      state,
      stateKey: state,
      selected: this.pickedSet.has(i),
      disabled: !this.canSelect(i),
      cardRect: { x: c.x, y: c.y, w: c.w, h: c.h },
      neverStamps: false,
    });
    if (layout.violations && layout.violations.length) {
      for (const v of layout.violations) {
        this.cardSpec.violations.push({ card: view.id, name: view.name, ...v });
      }
    }
    this.cardSpec.checked++;
  }

  
  _backdropCanvas(shortBg, bgImg) {
    const dpr = Math.max(1, Math.min(2, Number(this.dpr) || 1));
    const key = `${this.w}x${this.h}:${dpr}:${shortBg ? 1 : 0}:${bgImg && bgImg.__ready !== false ? 1 : 0}`;
    if (this._bgCache && this._bgCache.key === key) return this._bgCache.canvas;
    let canvas = null;
    try {
      if (typeof tt !== 'undefined' && tt.createCanvas) canvas = tt.createCanvas();
      else if (typeof document !== 'undefined' && document.createElement) canvas = document.createElement('canvas');
    } catch (e) { canvas = null; }
    if (!canvas) return null;
    canvas.width = Math.max(1, Math.round(this.w * dpr));
    canvas.height = Math.max(1, Math.round(this.h * dpr));
    let c2 = null;
    try { c2 = canvas.getContext('2d'); } catch (e) { c2 = null; }
    if (!c2) return null;
    c2.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawLevelupBackdropV2(c2, this.w, this.h, { bgImg, time: 0, reduceMotion: true });
    this._bgCache = { key, canvas };
    return canvas;
  }

  renderBackdrop(ctx) {
    const fading = !this.active && this._closing > 0;
    if (!this.active && !fading) return;
    const w = this.w, h = this.h;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const closeK = fading ? Math.max(0, 1 - (now - this._closeAt) / (this._closing * 1000)) : 1;
    const shortBg = this._mode === 'scroll' && this.w <= 900 && this.h <= 420;
    const bgImg = this.images && this.images.get
      ? this.images.get(shortBg ? 'p24LevelupBgShort' : 'p24LevelupBg')
      : null;
    ctx.save();
    ctx.globalAlpha = closeK;
    const cache = this._backdropCanvas(shortBg, bgImg);
    if (cache) {
      try { ctx.drawImage(cache, 0, 0, w, h); } catch (e) {
        drawLevelupBackdropV2(ctx, w, h, { bgImg, time: this.time, reduceMotion: this._isReduced() });
      }
    } else {
      drawLevelupBackdropV2(ctx, w, h, { bgImg, time: this.time, reduceMotion: this._isReduced() });
    }
    ctx.restore();
  }

  render(ctx, opts = {}) {
    const fading = !this.active && this._closing > 0;
    if (!this.active && !fading) return;
    if (opts.backdrop !== false) this.renderBackdrop(ctx);
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const elapsed = fading ? Math.max(0, now - this._closeAt) : 0;
    const closeK = fading
      ? (elapsed < 70 ? 1 : Math.max(0, 1 - (elapsed - 70) / Math.max(1, this._closing * 1000 - 70)))
      : 1;

    ctx.save();
    ctx.globalAlpha = closeK;

    const data = this._chromeData();
    const tier = this._tier || 'md';
    const reduced = this._isReduced();
    const sc = this._scroll;
    const canScroll = !!(sc && sc.max > 0);
    drawLevelupHeaderV2(ctx, this._header, {
      ...data, tier,
      hint: canScroll ? '滑动看 3 张牌' : '',
      titleW: (() => { setFont(ctx, tier === 'sm' ? 19 : (tier === 'lg' ? 34 : 27), 'bold'); return ctx.measureText(data.title || '潮流闸口').width; })(),
    });

    this.cardSpec = { checked: 0, violations: [] };
    this.lastCardLayouts = [];
    const clipScroll = this._mode === 'scroll' && sc;
    if (clipScroll) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(sc.view.x, sc.view.y, sc.view.w, sc.view.h);
      ctx.clip();
    }
    for (let i = 0; i < this.cards.length; i++) {
      const ch = this.choices[i];
      if (!ch) continue;
      const c = this.cards[i];
      if (clipScroll && (c.y + c.h < sc.view.y - 2 || c.y > sc.view.y + sc.view.h + 2)) continue;
      const appear = this._appear(i);
      this._drawCard(ctx, c, ch, appear, i, this.time, 1);
    }
    if (clipScroll) {
      ctx.restore();
      drawScrollFade(ctx, sc.view);
    }

    if (!this.hideReroll) {
      const r = this.reroll || {};
      const pickLocked = this.picksLeft < this.picksRequired;
      const usable = !pickLocked && !r.used && (r.free || r.ad);
      const tiny = tier === 'sm';
      const rbLabel = pickLocked ? '已选 1 张'
        : r.used ? '本局已重抽'
          : r.free ? '重抽 1 次'
            : r.ad ? '重抽 · 广告' : '重抽 · 不可用';
      const rbNote = tier === 'lg' && usable && r.free ? '（保底不重置）' : '';
      const skipDisabled = pickLocked || this.kind === 'pity' || this.kind === 'encounter';
      const page = sc ? (Math.max(0, Math.min(this.cards.length - 1, sc.idx | 0)) + 1) : 1;
      const totalCards = Math.max(1, this.cards.length);
      drawLevelupFooterV2(ctx, { rect: this._footer }, {
        tier,
        reroll: { ...this._rerollBtn, label: rbLabel, note: rbNote, disabled: !usable },
        skip: { ...this._skipBtn, label: '跳过', disabled: skipDisabled },
        build: data.build,
        getImage: (id) => (this.images && this.images.get ? this.images.get(id) : null),
        hint: tiny ? '' : '点击卡牌即择定 · 重抽不重置保底',
        scrollHint: canScroll ? '滑动看 3 张牌' : '',
        dots: totalCards,
        page,
        pager: `${page} / ${totalCards}`,
        notice: this.notice,
      });
    }
    ctx.restore();
  }

  
  iconAsset() {
    return iconSlotInfo();
  }
}
