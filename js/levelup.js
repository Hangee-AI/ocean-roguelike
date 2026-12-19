// 升级三选一（局内构筑的核心决策点）
// 卡片数据由 game 生成，本模块只负责布局、命中与绘制
import { CONFIG } from './config.js';
import { FEEL } from './content.js';
import { SPACE, TYPE, snap, setFont, fillText, wrapLines, drawParagraph } from './typography.js';
import { theme, themeRadius } from './theme.js';
import { MOTION, E1, drawButton, drawTag } from './ui.js';
import { COLOR as C, alpha as tokAlpha } from './design/tokens.js';
import { SecondaryButton, seal as inkSeal, cutPath as inkCut } from './design/components.js';
import { drawIcon as drawSvgIcon, hasSvgIcon, iconSlotInfo } from './design/icons.js';
import { CardFrame, CARD_SPEC, normalizeCardName } from './design/card.js';
import { cardRule, cardVerb } from './cards3.js';
// 窄卡用图鉴层维护的短句版：长句在 110px 卡宽下会被切成碎行
import {
  WEAPON_LORE_SHORT, PASSIVE_LORE_SHORT, WEAPON_DESC, WEAPON_COST,
  P18_NEW, p18BadgeActive, p18CardIsNew, EVO_CHAINS,
} from './codexdata.js';
import { RunEvents } from './runEvents.js';

// ── P19-02：新档前三局「每次三选至少 1 张 P18 新武器卡」＋首局新事件曝光 ──
// 本轮文件边界只允许改 levelup/menu/codexdata/hud，因此把保障挂在选卡面板入口与事件计划器外壳，
// 不改 config/game 的数值与发牌概率：只替换一张既有非进化卡，不强制玩家选择。
// 存档不可用（如 648 无头仿真壳）时关闭保障，保证既有平衡口径不被扰动。
const P18_NEW_WEAPON_TAG = {
  trawl: '拖曳', depthcharge: '远投', whaleoil: '喷油',
  cleaver: '蓄势', tether: '拖拽', ricochet: '连锁',
};
// P21-05：新档前三局优先保底露出三把 P21 新武器（在既有 P18 三把之前轮换）
const P18_NEW_WEAPON_PRIORITY = ['cleaver', 'tether', 'ricochet'];
const P18_NEW_EVENT_KINDS = P18_NEW.events.slice();
const P18_RUN_EVENT_KINDS = ['driftChest', 'altar', 'merchant', 'stormEye', 'survivor', 'tideBell', 'wreckCache', 'fogLamp'];
let _p18StorageProbe = null;

function p18StorageOk() {
  if (_p18StorageProbe !== null) return _p18StorageProbe;
  try {
    const k = 'nuchaogufan_p19_probe';
    tt.setStorageSync(k, '1');
    const ok = String(tt.getStorageSync(k)) === '1';
    try { tt.removeStorageSync(k); } catch (e) { /* ignore */ }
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

// 首局事件保障：首局的三条事件计划至少含 1 条 P18 新事件（潮钟/沉船暗格/雾中浮灯）。
(function installP18FirstRunEventGuard() {
  try {
    const proto = RunEvents && RunEvents.prototype;
    if (!proto || typeof proto._makePlan !== 'function' || proto.__p19EventGuard) return;
    const orig = proto._makePlan;
    proto._makePlan = function patchedMakePlan() {
      const plan = orig.apply(this, arguments);
      try {
        if (p18BadgeActive() && p18StorageOk() && p18RunCount() === 0 && Array.isArray(plan)) {
          // 新档第一局：最早一条通用事件位必须是 P18 新事件（0:34 浮出，玩家能实际遇到）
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
      } catch (e) { /* 保障失败不阻断正常事件计划 */ }
      return plan;
    };
    proto.__p19EventGuard = true;
  } catch (e) { /* ignore */ }
})();

function p18WeaponUpgradeDesc(id, lv, W) {
  if (id === 'trawl') return `网长 ${W.length[lv]} · 伤害 ${W.damage[lv]}`;
  if (id === 'depthcharge') return `爆炸 ${W.damage[lv]} · 范围 ${W.radius[lv]}`;
  if (id === 'whaleoil') return `射程 ${W.range[lv]} · 油池 ${W.slickTime[lv]}s`;
  if (id === 'cleaver') return `横扫 ${W.damage[lv]} · 射程 ${W.range[lv]}`;
  if (id === 'tether') return `系留 ${W.hold[lv]}s · 拖撞 ${W.slam[lv]}`;
  if (id === 'ricochet') return `弹射 ${W.bounces[lv]} · 潮爆 ${W.burstDmg[lv]}`;
  return W.desc || '升级';
}

// 主题色：按当前主题实时解析（设置里切主题后无需重建页面）
const T = new Proxy({}, { get: (_, key) => theme()[key] });

// 进化协同表：由 codexdata.EVOLUTIONS 单源派生（P21-02：禁止再手写第二张关系表）。
const EVO_CHAIN = EVO_CHAINS;

// 当前构筑摘要用的缩写（与 hud.js 的构筑条一致：同一件武器在两处用同一个字）
const BUILD_GLYPH = [
  ['broadside', '炮'], ['sail', '帆'], ['lightning', '雷'],
  ['lantern', '灯'], ['dolphin', '豚'], ['whirlpool', '涡'],
  ['charge', '冲'], ['frost', '霜'],
  ['tentacle', '须'], ['mine', '炸'], ['beacon', '塔'], ['ballista', '弩'],
  ['whalesong', '歌'], ['trawl', '拖'], ['depthcharge', '弹'], ['whaleoil', '油'],
  ['cleaver', '斧'], ['tether', '索'], ['ricochet', '刃'],
  ['compass', '罗'], ['ram', '角'],
  ['net', '网'], ['school', '群'], ['tide', '潮'], ['keel', '骨'],
  ['loader', '填'], ['ember', '烬'], ['undertow', '流'], ['barnacle', '藤'],
];

// P20-04 卡面信息规范：一句规则（新武器/新召唤避免长段图鉴文案；升级卡用 config 实时数值）
// 名称 ≤6 字、规则 ≤2 行、进化提示 1 行，全部由 CardFrame 实测约束，超限必须改写而不是缩字号。
const WEAPON_CARD_RULE = {
  broadside: '两舷齐射·炮口贴浪线',
  lightning: '引雷点杀·水面导电',
  lantern: '诱鱼灼烧·灯域点亮',
  dolphin: '海豚补刀·追最近鱼',
  whirlpool: '最密处聚怪·船底生涡',
  charge: '突进撞开·冲出一道缺口',
  frost: '船周减速·薄霜冻慢来敌',
  mine: '船尾布雷·追兵撞上即爆',
  beacon: '光柱扫射·沿线灼烧',
  ballista: '船头破甲·重弩钻透硬壳',
  whalesong: '推场解引信·鲸歌震开鱼群',
  tentacle: '触手近防·贴船先挨一鞭',
  trawl: '船尾拖网·一路兜住身后鱼',
  depthcharge: '远投震爆·落远处最密鱼群',
  whaleoil: '喷油待燃·泼油让鱼变慢',
  cleaver: '蓄势横扫·冲刺追加回斩',
  tether: '甩索钩鱼·拖着鱼撞鱼',
  ricochet: '弹射烙印·带印死亡引爆',
};

const PASSIVE_IDS = new Set(['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'ember', 'undertow', 'barnacle']);
const SUMMON_IDS = new Set(['dolphin', 'tentacle']);

export class LevelUp {
  constructor(w, h, images) {
    this.w = w;
    this.h = h;
    this.images = images; // 生成图标；未就绪时退回简笔

    this.active = false;
    this.choices = [];
    this.playerId = null;
    this.weapons = null; // 当前武器等级（由 game 传入，用于卡片上的进化进度）
    this.evolved = null; // 已进化标记（由 game 传入，避免卡面把已进化写成可进化）
    this.hint = null;    // 新手首升提示：替换一次副标题，之后恢复常规文案
    this.time = 0;
    this.gate = 0;   // 打开后的短暂输入屏蔽：防连点/误触在卡片入场瞬间连选两级
    this._picked = -1;   // 最近点中的卡：关闭时给选中的卡一帧确认高亮
    this._closing = 0;   // >0 时面板淡出（期间世界继续，不阻塞下一帧输入）
    this.cards = [];
    this.reroll = { free: false, ad: false, used: true }; // 重抽（§10 刷新技能挂点）
    this.notice = null;   // 重抽不可用/重复点击时的回执
    this.noticeT = 0;
    this._rerollBtn = { x: 0, y: 0, w: 160, h: 34 };
    // 单选面板：picksRequired=1、picksLeft 为剩余张数（P21-01 v1.1 已删除同等级选两次）。
    // 同一面板内重复点击已选卡不消耗次数；选满后才关闭面板。
    this.picksRequired = 1;
    this.picksLeft = 0;
    this.pickedSet = new Set();
    this.pickedList = [];
    this._p18InjectSeq = 0;
    // P20-04：按下态 / 盖章动效 / 规范检查报告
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

  // P19-02 新档前三局保障：三选里没有 P18 新武器卡时，用一张合法新武器卡替换一张「非构筑可推进」的卡。
  // 「构筑可推进」判定与 game.js 的可达性保底口径对齐（已有武器升级 / 已锚定进化线缺件 / 修理 / 进化），
  // 避免把既有保底卡挤掉；只保证「露出」，不自动替玩家选，也不改其他卡概率/权重。
  _p18EnsureNewWeapon(choices, weapons, evolved = null) {
    // P21-01 v1.1：奇遇面板的 2–3 个后果选项不是卡池，不做新武器替换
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
      if ((weapons[wid] | 0) > 0) return true; // 已持有升级卡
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
    // P21-01：替换后仍须保证三选里至少两张动词不同（不因旧曝光守卫破坏卡池 3.0 约束）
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
    // P21-05：新档前三局若三张都已能推进构筑，仍腾出一张非进化卡露出新武器，避免三把新武器在首小时看不到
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
    return out;
  }

  // 三选布局：三张卡共用一个栅格；页眉只留标题 + 一行「单选 / 当前构筑 / 槽位」；
  // 顶部保留战斗状态条（HUD / Boss 预警）不被遮；卡片、重抽钮、回执全部落在屏内且互不遮挡。
  _layout() {
    const w = this.w, h = this.h;
    // 竖屏窄机（≤390）三列会把每张卡压到 ~110px：改用行式整卡（图标左/文案右），更宽的机型多列
    const stacked = w <= 390;
    const compact = h < 620;
    const cardN = Math.max(1, Math.min(3, (this.choices && this.choices.length) || 3));
    const headerH = compact ? 64 : 76;
    this._mode = stacked ? 'stacked' : 'columns';
    this._compact = compact;

    const headerMetrics = (top) => {
      const titleBase = top + (compact ? 31 : 37);
      const rowY = top + (compact ? 48 : 56);
      return {
        compact,
        header: {
          ...this._header, top,
          captionY: top + (compact ? 8 : 10),
          titleY: titleBase,
          rowY,
        },
        cards: this.cards.map((c) => ({ ...c })),
        slots: { ...this._slots },
        reroll: { ...this._rerollBtn },
      };
    };

    if (stacked) {
      const side = SPACE.xs;
      const cw = snap(w - side * 2);
      const rowGap = 8;
      const rows = cardN;
      const headerTop = 100; // 顶部让出紧凑战斗状态条（血条/时间）+ Boss 预警横幅
      const bottomGap = 8;
      const blockGap = 8;
      const noticeH = 14;
      const room = h - headerTop - headerH - blockGap - rowGap * (rows - 1)
        - bottomGap - this._rerollBtn.h - noticeH - 8;
      const rowH = Math.max(126, Math.min(168, Math.floor(room / rows)));
      const block = headerH + blockGap + rowH * rows + rowGap * (rows - 1)
        + bottomGap + this._rerollBtn.h + noticeH;
      const top = Math.max(headerTop, snap((h - block) / 2));
      const x0 = snap((w - cw) / 2);
      const cardsY = top + headerH + blockGap;
      this._slots = { stacked: true, row: true, h: rowH };
      this.cards = Array.from({ length: rows }, (_, i) => ({
        x: x0, y: cardsY + i * (rowH + rowGap), w: cw, h: rowH,
      }));
      this._header = { x: x0, y: top, w: cw, h: headerH, gap: rowGap };
      this._rerollBtn.x = snap(w / 2 - this._rerollBtn.w / 2);
      this._rerollBtn.y = cardsY + rowH * rows + rowGap * (rows - 1) + bottomGap;
      this.metrics = headerMetrics(top);
      return;
    }

    // 多列：三张等宽卡 + 同一内容槽；卡高尽量吃满但不压页眉/重抽/回执
    const side = w < 480 ? SPACE.sm : SPACE.lg;
    const cols = cardN;
    const gap = compact ? SPACE.sm : SPACE.md;
    const cw = snap(Math.max(96, Math.min(280, (w - side * 2 - gap * (cols - 1)) / cols)));
    const headerTop = compact ? 66 : 80;
    const blockGap = compact ? 10 : 14;
    const bottomGap = compact ? 8 : 12;
    const noticeH = 14;
    const availH = h - headerTop - headerH - blockGap - bottomGap - this._rerollBtn.h - noticeH - 8;
    const cardH = Math.max(216, Math.min(390, availH));
    const block = headerH + blockGap + cardH + bottomGap + this._rerollBtn.h + noticeH;
    const top = Math.max(headerTop, snap((h - block) / 2));
    const total = cw * cols + gap * (cols - 1);
    const x0 = snap((w - total) / 2);
    const cardsY = top + headerH + blockGap;
    this._slots = { stacked: false, row: false, h: cardH };
    this.cards = Array.from({ length: cols }, (_, i) => ({ x: x0 + i * (cw + gap), y: cardsY, w: cw, h: cardH }));
    this._header = { x: x0, y: top, w: total, h: headerH, gap };
    this._rerollBtn.x = snap(w / 2 - this._rerollBtn.w / 2);
    this._rerollBtn.y = cardsY + cardH + bottomGap;
    this.metrics = headerMetrics(top);
  }

  // reroll：{free, ad, used} 由 game 维护（每局 1 次免费，之后看广告）
  // weapons：当前武器等级表，用于显示「武器 Lv2 + 被动 Lv1 → 进化」的进度
  // opts.picks：本次面板需完成的选卡次数（默认取 CONFIG.progression.picksPerLevel）
  // opts.evolved：{武器 id: 是否已进化}，卡面据此显示关系
  open(choices, playerId = null, reroll = null, weapons = null, hint = null, opts = {}) {
    this.active = true;
    // B1-2/A2：6 秒开局补给与首次自然升级区分抬头（P21-01 v1.1：每次升级单选 1 张 / 奇遇独立卡面）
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
    // 只挡一帧多一点的误触；卡片入场动画允许在点击时继续，不再让玩家干等 0.25s
    this.gate = MOTION.fast;
    this._picked = -1;
    this._closing = 0;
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
    // 兜底：面板需求不能超过当前实际卡数，避免缺卡时无法完成选择
    this.picksRequired = Math.max(1, Math.min(Number.isFinite(want) ? want : per, Math.max(1, this.choices.length)));
    this.picksLeft = this.picksRequired;
    this.pickedSet = new Set();
    this.pickedList = [];
    for (const c of this.choices) if (c) delete c.picked;
    this._layout();
  }

  // 重抽只替换同一面板里的卡，不关闭/重开面板，也不改变本级的选卡次数
  setChoices(choices) {
    if (!this.active) return false;
    this.choices = this._p18EnsureNewWeapon(Array.isArray(choices) ? choices : [], this.weapons, this.evolved || null);
    this.pickedSet = new Set();
    this.pickedList = [];
    this.picksLeft = this.picksRequired;
    this._picked = -1;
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

  // 面板内是否还能选这张卡（未选过且还有次数）
  canSelect(idx) {
    return this.active && this.picksLeft > 0 && idx >= 0 && idx < this.choices.length
      && !!this.choices[idx] && !this.pickedSet.has(idx);
  }

  isPicked(idx) {
    return this.pickedSet.has(idx);
  }

  // 记一张已选卡：仅消耗一次选择次数，不关闭面板
  markPicked(idx) {
    if (!this.canSelect(idx)) return false;
    const ch = this.choices[idx];
    if (!ch) return false;
    this.pickedSet.add(idx);
    this.pickedList.push(idx);
    ch.picked = true;
    this._picked = idx;
    this._stamps.set(idx, 0);
    this.picksLeft = Math.max(0, this.picksLeft - 1);
    this.notice = null;
    this.noticeT = 0;
    return true;
  }

  close() {
    // 两张都选完后让面板淡出 0.12s 再消失；世界立即恢复，不把玩家锁在暂停里。
    // 未选满（结束/回菜单/重开）立即硬关，避免残留遮罩或选中状态。
    if (this.active && this.picksLeft <= 0 && this.pickedList.length >= this.picksRequired) {
      this.active = false;
      this._closing = MOTION.fast;
      this._closeAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      this.gate = 0;
      // 若玩家在入场动画还没播完就点中，先让卡片落到最终位再淡出，避免"半截卡"闪一下
      this.time = Math.max(this.time, MOTION.panel + 0.06);
      return;
    }
    this._hardClose();
  }

  // 供 game.render 判断：关闭动画期间仍要把这一层画出来
  isFading() {
    if (this._closing <= 0) return false;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (now - this._closeAt >= MOTION.fast * 1000) {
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
  }

  // 卡片入场：0.2s ease-out，间隔 0.03s；绘制与命中必须用同一个偏移
  _appear(i) {
    return MOTION.easeOut((this.time - i * 0.03) / MOTION.panel);
  }

  onTap(x, y) {
    if (!this.active) return -1;
    // 入场保护：连升时下一组卡片刚展开，上一轮的连点不能直接替玩家再选一张
    if (this.gate > 0) return -1;
    const rb = this._rerollBtn;
    // 重抽按钮视觉高 34，命中区补足到 44（上下各 5px），避免手机上点不中
    const rpad = Math.max(0, (44 - rb.h) / 2);
    if (!this.hideReroll && x >= rb.x && x <= rb.x + rb.w && y >= rb.y - rpad && y <= rb.y + rb.h + rpad) {
      const r = this.reroll;
      if (this.picksLeft < this.picksRequired) {
        this.notice = '已选 1 张 · 本面板不能重抽';
        this.noticeT = 1.8;
        return -1;
      }
      if (!r.used && (r.free || r.ad)) return 'reroll';
      // 不可用时给回执：按钮虽已灰显，玩家仍会点，这里明确说明为什么没换
      this.notice = r.used ? '本局已重抽 · 不能再换' : '广告未配置 · 无法重抽';
      this.noticeT = 1.8;
      return -1;
    }
    for (let i = 0; i < this.cards.length; i++) {
      const ch = this.choices[i];
      if (!ch) continue;
      const c = this.cards[i];
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
        if (this.pickedSet.has(i) || ch.picked) {
          this.notice = '这张已选过 · 换个方向';
          this.noticeT = 1.6;
          this._deny = { idx: i, t: 0.18 };
          if (this.sound) this.sound.play('cardDeny');
          return -1;
        }
        // 按下态：保留一小段按压反馈，随后由选中/盖章态接管
        this._press = { idx: i, t: 0.1 };
        return i;
      }
    }
    return -1;
  }

  // 统一卡种：武器 / 被动 / 召唤 / 补给（道具）/ 进化；契约由 contracts.js 复用同一 CardFrame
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

  // 一句规则（≤2 行）：升级卡读 config 实时数值；新武器/新召唤用短规则表，避免长段图鉴文案
  _ruleFor(ch, kind) {
    const id = ch.kind || ch.id || '';
    // P21-01 卡池 3.0：卡面优先显示“动词开头的一句话规则”（拿它以后我要做什么）
    if (ch.pity) return String(ch.rule || '1:20 保底：自选形态质变');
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

  // 进化路径（1 行）：只保留结论/进度，固定 11px 不缩字号、不换行
  _evoHintFor(ch, kind) {
    if (kind === 'encounter') return { text: '奇遇 · 后果不同 · 只拿 1 个', tone: 'oneAway' };
    if (ch.evolve) {
      const base = (CONFIG.weapons[ch.kind] || {}).name || ch.kind || '';
      if (ch.pity) return { text: `1:20 保底·自选${base}进化`, tone: 'ready' };
      const pair = EVO_CHAIN[ch.kind] && EVO_CHAIN[ch.kind].branchName;
      return {
        text: ch.branch ? `由${base}分支·二选一` : (pair ? `由${base}·二选一` : `由${base}进化`),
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
      const target = chain.branchName || chain.name;
      if (!w) return { text: `→${target}`, tone: '' };
      const need = this._need(id);
      const max = (CONFIG.weapons[id] || {}).maxLevel || 5;
      const cur = w[id] || 0;
      const next = Math.min(max, cur + 1);
      const partner = w[chain.withId] || 0;
      if (cur >= need.w && partner >= need.p) return { text: `可进化→${target}`, tone: 'ready' };
      if (next >= need.w && partner >= need.p) return { text: `差1张→${target}`, tone: 'oneAway' };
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
      const nm = c0.branchName || c0.name;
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

  _cardState(i) {
    if (this._press && this._press.idx === i && this._press.t > 0) return 'pressed';
    if (this.pickedSet.has(i)) return 'selected';
    if (this.picksLeft <= 0) return 'disabled';
    const ch = this.choices[i];
    if (ch && ch.picked) return 'disabled';
    return 'default';
  }

  // 进化门槛以 config.evolution 为准（武器 Lv2 + 配套被动 Lv1；舷炮为 Lv3 + 风帆 Lv1）
  _need(id) {
    const evo = CONFIG.evolution || {};
    if (id === 'broadside') return { w: evo.broadsideLv || 3, p: evo.sailLv || 1 };
    return { w: evo.weaponLv || 2, p: evo.passiveLv || 1 };
  }

  // 进化协同提示：武器卡显示「离进化还差多少 / 对应被动」，被动卡显示它能推进哪条进化线。
  // 未满足条件时只写真实进度与可达条件，绝不写"死路/锁定"。
  _synergy(ch) {
    if (ch.encounter) return { text: `奇遇 · ${ch.tag || '后果不同'} · 只选 1 个`, ready: false, oneAway: false, noEvo: true };
    if (ch.evolve) {
      const base = (CONFIG.weapons[ch.kind] || {}).name || ch.kind;
      const need = this._need(ch.kind);
      if (ch.pity) {
        return {
          text: `1:20 保底 · 自选${base}形态质变 · 条件已豁免`,
          ready: true, oneAway: false, branch: !!ch.branch, pity: true,
        };
      }
      const pair = EVO_CHAIN[ch.kind] && EVO_CHAIN[ch.kind].branchName;
      return {
        text: ch.branch
          ? `由 ${base} 分支进化 · 与主进化二选一 · 需 武器Lv${need.w}+被动Lv${need.p} · 条件已满足`
          : (pair
            ? `由 ${base} 进化 · 与分支二选一 · 需 武器Lv${need.w}+被动Lv${need.p} · 条件已满足`
            : `由 ${base} 进化 · 需 武器Lv${need.w}+被动Lv${need.p} · 条件已满足`),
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
      // 始终写出目标形态名、所需等级与当前进度：玩家能据此判断这张卡通向什么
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
      // 优先展示玩家已持有/已就绪的那几条进化线，避免只看到前两条固定名字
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
    // 无进化线的卡：武器/被动都明确写“不进进化”，不留空、不写死路
    const passiveSet = new Set((CONFIG.buildFocus && CONFIG.buildFocus.passives) || []);
    const isPassive = passiveSet.has(ch.kind || ch.id);
    return {
      text: isPassive ? '无进化线 · 独立机制被动' : '无进化线 · 升满即成型',
      ready: false, oneAway: false, noEvo: true,
    };
  }

  // 稀有度角标（《发售路线图》§0 升级/技能：稀有度）：
  // 进化卡=传说；新武器=史诗；进化临门/配套被动=稀有；数值升级=普通。只影响标签，不改卡池概率。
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

  // P20-04：统一卡框绘制（CardFrame）+ 翻牌入场 + 选中/按下/禁用三态 + 盖章动效。
  // 规范实测结果写入 this.cardSpec，超限只记违规（不改字号）；探针据此断言 0 违规。
  _drawCard(ctx, c, ch, appear, i, t, fadeMul = 1) {
    const view = this._cardView(ch);
    const state = this._cardState(i);
    const stampK = this._stamps.has(i) ? this._stamps.get(i) : (this.pickedSet.has(i) ? 1 : 0);
    // 卡框按稀有度懒加载：只预取本帧实际出现的稀有度图集
    if (this.images && this.images.ensureP20Group) {
      if (!this._p20CardReq) this._p20CardReq = new Set();
      if (!this._p20CardReq.has(view.rarity)) {
        this._p20CardReq.add(view.rarity);
        this.images.ensureP20Group(`card_${view.rarity}`);
      }
    }
    const layout = CardFrame(ctx, c, view, {
      layout: this._slots.row ? 'row' : 'column',
      dark: true, // P21-01 v1.1：升级/奇遇面板回暗黑电影感，不使用米白纸卡
      state,
      appear,
      alpha: fadeMul,
      stamp: stampK,
      stampText: '已选',
      colorblind: this.colorblind,
      p18New: view.p18New,
      atlas: this.images && this.images.p20,
      iconFallback: (c2, kind, x, y, size, color) => {
        this._icon(c2, kind, x, y, size, color);
        return true;
      },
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

  // 墨海遮罩独立一层：由 game.render 画在 HUD / Boss 预警之下，不遮战斗状态
  renderBackdrop(ctx) {
    const fading = this.isFading();
    if (!this.active && !fading) return;
    const w = this.w, h = this.h;
    const t = this.time;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const closeK = fading ? Math.max(0, 1 - (now - this._closeAt) / (MOTION.fast * 1000)) : 1;
    ctx.save();
    ctx.globalAlpha = closeK;
    // 墨海遮罩：实墨底 + 单主光暗角；顶部留出较浅的 HUD 安全带
    const topBand = this._compact ? 58 : 68;
    ctx.fillStyle = tokAlpha(C.inkWash, 0.90);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = tokAlpha(C.inkWash, 0.55);
    ctx.fillRect(0, 0, w, topBand);
    const vg = ctx.createRadialGradient(w / 2, h * 0.42, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.78);
    vg.addColorStop(0, tokAlpha(C.tide, 0.16));
    vg.addColorStop(1, tokAlpha(C.inkWash, 0.72));
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = tokAlpha(C.wave, 0.10);
    ctx.lineWidth = 1;
    for (let l = 0; l < 2; l++) {
      const y0 = h * (0.10 + l * 0.82);
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const yy = y0 + Math.sin(x * 0.018 + l * 1.7 + t * 0.2) * 5;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  render(ctx, opts = {}) {
    const fading = this.isFading();
    if (!this.active && !fading) return;
    if (opts.backdrop !== false) this.renderBackdrop(ctx);
    const w = this.w, h = this.h;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const closeK = fading ? Math.max(0, 1 - (now - this._closeAt) / (MOTION.fast * 1000)) : 1;

    ctx.save();
    ctx.globalAlpha = closeK;

    // 暂停态纸签：选牌期间世界暂停，左上角明确标出状态
    ctx.save();
    inkCut(ctx, { x: 12, y: 12, w: 48, h: 20 }, 4);
    ctx.fillStyle = tokAlpha(C.ink2, 0.92);
    ctx.fill();
    ctx.strokeStyle = tokAlpha(C.brass, 0.78);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = C.cinnabarHi;
    ctx.fillRect(14, 16, 2, 12);
    ctx.fillStyle = C.bone;
    ctx.font = `bold 11px ${T.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('暂 停', 39, 23);
    ctx.restore();

    const hd = this._header;
    const compact = this._compact;
    const titleBase = hd.y + (compact ? 31 : 37);
    const rowY = hd.y + (compact ? 48 : 56);
    const rowH = 20;

    // 页眉第 1 行：小眉 + 标题（提示只做一行小眉，不铺大段说明）
    fillText(ctx, this.hint || this.eyebrow || '潮 流 闸 口 · 择 卡', w / 2, hd.y + (compact ? 8 : 10), {
      size: TYPE.tiny, weight: 'bold', color: this.hint ? C.brassHi : tokAlpha(C.brass, 0.9), align: 'center',
    });
    const titleText = this.title || (this.playerId === null ? '潮 流 闸 口' : `P${this.playerId + 1} · 潮 流 闸 口`);
    fillText(ctx, titleText, w / 2, titleBase, {
      size: TYPE.title, weight: 'bold', color: C.bone, align: 'center',
    });
    setFont(ctx, TYPE.title, 'bold');
    const titleW = ctx.measureText(titleText).width;
    const sealX = w / 2 + titleW / 2 + 22;
    if (sealX + 14 < w - 8) inkSeal(ctx, sealX, titleBase - 10, 26, '择', { alpha: 0.9 });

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
    const wFull = activeN >= SL.weapons, pFull = passiveN >= SL.passives;
    const wShown = Math.min(activeN, SL.weapons), pShown = Math.min(passiveN, SL.passives);
    const pickN = this.pickedSet ? this.pickedSet.size : 0;
    // P21-01 v1.1：界面不再出现「双选」字样；升级/奇遇均为单选 1 张
    const pickTag = this.kind === 'encounter' ? '奇遇 · 选 1' : '单选';

    // 页眉第 2 行（唯一一行）：单选/奇遇标 + 当前构筑 + 槽位，全部短标签，不换行长词
    const rowX0 = hd.x;
    const rowX1 = hd.x + hd.w;
    const rowMid = rowY + rowH / 2;
    // 左：单选/奇遇进度墨牌
    setFont(ctx, TYPE.small, 'bold');
    const pickW = Math.ceil(ctx.measureText(pickTag).width) + 16;
    inkCut(ctx, { x: rowX0, y: rowY, w: pickW, h: rowH }, 4);
    ctx.fillStyle = C.ink2;
    ctx.fill();
    ctx.strokeStyle = tokAlpha(C.brass, 0.72);
    ctx.lineWidth = 1;
    ctx.stroke();
    fillText(ctx, pickTag, rowX0 + pickW / 2, rowMid + 4, {
      size: TYPE.small, weight: 'bold', color: C.brassHi, align: 'center', tabular: true,
    });

    // 右：武器/被动槽位
    const slotText = `武 ${wShown}/${SL.weapons} · 被 ${pShown}/${SL.passives}`;
    setFont(ctx, TYPE.caption);
    const slotW = Math.ceil(ctx.measureText(slotText).width);
    fillText(ctx, slotText, rowX1, rowMid + 4, {
      size: TYPE.caption, weight: (wFull || pFull) ? 'bold' : '', align: 'right',
      color: (wFull || pFull) ? C.brassHi : C.boneDim,
    });

    // 中：当前构筑（紧凑小方章）；空间不足时只保留能放下的数量 +N
    const gapRow = SPACE.xs;
    const midX0 = rowX0 + pickW + gapRow;
    const midX1 = rowX1 - slotW - gapRow;
    const midW = Math.max(0, midX1 - midX0);
    this.headerLayout = {
      row: { x: rowX0, y: rowY, w: rowX1 - rowX0, h: rowH },
      progress: { x: rowX0, y: rowY, w: pickW, h: rowH },
      slots: { x: rowX1 - slotW, y: rowY, w: slotW, h: rowH },
      build: { x: midX0, y: rowY, w: midW, h: rowH },
    };
    if (this.weapons && midW >= 44) {
      const owned = BUILD_GLYPH.filter(([id]) => (this.weapons[id] | 0) > 0);
      const label = '构筑';
      setFont(ctx, TYPE.caption);
      const lw = Math.ceil(ctx.measureText(label).width);
      if (owned.length) {
        const chipW = 26, chipH = 18, gapChip = 4;
        const remain = midW - lw - gapRow;
        const maxChips = Math.max(0, Math.floor((remain + gapChip) / (chipW + gapChip)));
        if (maxChips > 0) {
          const shown = owned.slice(0, maxChips);
          const more = owned.length - shown.length;
          let bx = midX0;
          fillText(ctx, label, bx, rowMid + 4, { size: TYPE.caption, color: C.boneFaint });
          bx += lw + gapRow;
          for (const [id, glyph] of shown) {
            const lv = this.weapons[id] | 0;
            inkCut(ctx, { x: bx, y: rowY + 1, w: chipW, h: chipH }, 3);
            ctx.fillStyle = C.ink2;
            ctx.fill();
            ctx.strokeStyle = lv >= 5 ? tokAlpha(C.brassHi, 0.85) : tokAlpha(C.brass, 0.45);
            ctx.lineWidth = 1;
            ctx.stroke();
            fillText(ctx, `${glyph}${lv}`, bx + chipW / 2, rowMid + 2, {
              size: TYPE.caption, weight: 'bold', align: 'center', tabular: true,
              color: lv >= 5 ? C.brassHi : C.bone,
            });
            bx += chipW + gapChip;
          }
          if (more > 0) {
            fillText(ctx, `+${more}`, bx + 2, rowMid + 4, { size: TYPE.tiny, color: C.boneFaint });
          }
        } else {
          fillText(ctx, `构筑 ${owned.length} 件`, midX0, rowMid + 4, { size: TYPE.caption, color: C.boneFaint });
        }
      } else {
        fillText(ctx, '构筑 · 空', midX0, rowMid + 4, { size: TYPE.caption, color: C.boneFaint });
      }
    }

    // 三张卡：无遮挡；卡面规范实测
    this.cardSpec = { checked: 0, violations: [] };
    this.lastCardLayouts = [];
    for (let i = 0; i < this.cards.length; i++) {
      const ch = this.choices[i];
      if (!ch) continue;
      const appear = this._appear(i);
      this._drawCard(ctx, this.cards[i], ch, appear, i, this.time, closeK);
      if (this._closing > 0 && this._picked === i) {
        const c = this.cards[i];
        ctx.save();
        ctx.globalAlpha = closeK * 0.9;
        ctx.strokeStyle = C.cinnabar;
        ctx.lineWidth = 2.4;
        inkCut(ctx, { x: c.x, y: c.y, w: c.w, h: c.h }, 10);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 重抽：次级按钮（纸墨描边，不用黄铜实底）；奇遇面板不提供重抽
    if (!this.hideReroll) {
      const r = this.reroll;
      const rb = this._rerollBtn;
      const pickLocked = this.picksLeft < this.picksRequired;
      const pickedN = this.pickedSet ? this.pickedSet.size : 0;
      const usable = !pickLocked && !r.used && (r.free || r.ad);
      const label = pickLocked ? `已选 ${pickedN} 张 · 不可重抽`
        : r.used ? '本局已重抽'
        : r.free ? '重 抽 · 免 费 1 次'
        : r.ad ? '重 抽 · 看广告'
        : '重抽 · 广告未配置';
      SecondaryButton(ctx, rb, {
        label, tone: 'dark', disabled: !usable, size: 13,
        borderAlpha: usable ? 0.72 : 0.28,
      });

      if (this.notice) {
        fillText(ctx, this.notice, rb.x + rb.w / 2, rb.y + rb.h + 14, {
          size: TYPE.tiny, color: C.cinnabarHi, align: 'center',
        });
      }
    }
    ctx.restore();
  }

  // 供探针/自检读取：图标位接入状态（P20-06 未到先用 P20-01 六图标）
  iconAsset() {
    return iconSlotInfo();
  }

  // 进化承接徽标：主图标右上侧挂原武器小方章（木刻线描，不用圆团）
  _lineageBadge(ctx, baseKind, x, y, size, appear) {
    const r = Math.max(8, size * 0.21);
    const bx = x + size * 0.66;
    const by = y + size * 0.28;
    ctx.save();
    ctx.globalAlpha = appear * 0.96;
    ctx.strokeStyle = tokAlpha(C.cinnabar, 0.75);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx - r - 5, by - r * 0.5);
    ctx.lineTo(bx - r - 1.5, by);
    ctx.lineTo(bx - r - 5, by + r * 0.5);
    ctx.stroke();
    inkCut(ctx, { x: bx - r, y: by - r, w: r * 2, h: r * 2 }, 3);
    ctx.fillStyle = C.paperHi;
    ctx.fill();
    ctx.strokeStyle = C.cinnabar;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    this._icon(ctx, baseKind, bx, by, r * 1.6, C.paperInk);
    ctx.restore();
  }

  _icon(ctx, kind, x, y, size = 42, color = E1.inkSoft) {
    const s = size;
    // P21-02：分支进化图标 = 原武器图标 + 右上分叉刻记（与主进化卡面区分）
    if (typeof kind === 'string' && kind.endsWith('_branch')) {
      this._icon(ctx, kind.slice(0, -7), x, y, s * 0.88, color);
      const bx = x + s * 0.34, by = y - s * 0.34, k = s * 0.13;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.4, s * 0.065);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - k, by + k); ctx.lineTo(bx, by); ctx.lineTo(bx - k, by - k);
      ctx.moveTo(bx, by); ctx.lineTo(bx + k, by);
      ctx.stroke();
      ctx.restore();
      return;
    }
    // P20：6 个木刻/铜版画 SVG 图标（2 武器 + 2 被动 + 2 进化）优先于旧位图
    if (hasSvgIcon(kind) && drawSvgIcon(ctx, kind, x, y, s, color, { strokeWidth: 1.6 })) return;
    if (kind.indexOf('evo_') === 0 && hasSvgIcon(kind.slice(4)) && drawSvgIcon(ctx, kind.slice(4), x, y, s, color, { strokeWidth: 1.6 })) return;
    // 进化图统一回落到原武器的木刻/线描矢量（不用旧位图圆团）
    if (kind.indexOf('evo_') === 0) {
      this._icon(ctx, kind.slice(4), x, y, size, color);
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 42, s / 42);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.2;
    if (kind === 'hull_ram') {
      // 破浪撞艏：船首犁形撞角
      ctx.beginPath();
      ctx.moveTo(-11, 8); ctx.lineTo(0, -14); ctx.lineTo(11, 8);
      ctx.quadraticCurveTo(0, 2, -11, 8); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 4); ctx.stroke();
    } else if (kind === 'hull_hook') {
      // 倒钩拖索：绞盘 + 倒钩
      ctx.beginPath(); ctx.arc(-7, -7, 5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-3, -3); ctx.quadraticCurveTo(6, 2, 5, 11); ctx.stroke();
      ctx.beginPath(); ctx.arc(5, 10, 5, -0.3, Math.PI * 0.9); ctx.stroke();
    } else if (kind === 'hull_launch') {
      // 弹射甲板：跳板 + 弹起箭头
      ctx.beginPath(); ctx.moveTo(-12, 9); ctx.lineTo(9, 3); ctx.lineTo(12, 9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(2, 1); ctx.lineTo(9, -11); ctx.lineTo(14, -3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9, -11); ctx.lineTo(15, -10); ctx.stroke();
    } else if (kind === 'hull_sail') {
      // 冲阵折帆：折帆 + 两道风线
      ctx.beginPath(); ctx.moveTo(-2, -12); ctx.lineTo(9, 4); ctx.lineTo(-4, 4); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-12, -4); ctx.lineTo(-4, -4); ctx.moveTo(-13, 3); ctx.lineTo(-5, 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, 12); ctx.stroke();
    } else if (kind === 'hull_counter') {
      // 反震护舷：齿板 + 外震弧
      ctx.beginPath(); ctx.moveTo(-6, -12); ctx.lineTo(-6, 12); ctx.lineTo(-1, 12); ctx.lineTo(-1, -12); ctx.closePath(); ctx.stroke();
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(-6, i * 7); ctx.lineTo(-13, i * 7 - 2); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, 0, 12, -0.6, 0.6); ctx.stroke();
    } else if (kind === 'hull_gate') {
      // 冲阵炮闸：炮门 + 联动链
      ctx.beginPath(); ctx.rect(-11, -4, 11, 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(13, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(12, 0, 3.4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-11, 5); ctx.lineTo(-3, 11); ctx.stroke();
    } else if (kind === 'hull_wake') {
      // 潮痕舵：舵叶 + 尾后潮纹
      ctx.beginPath(); ctx.moveTo(-4, -12); ctx.lineTo(4, -6); ctx.lineTo(4, 4); ctx.lineTo(-4, 10); ctx.closePath(); ctx.stroke();
      for (let i = 0; i < 2; i++) {
        ctx.beginPath(); ctx.arc(3, -1, 7 + i * 4, -0.9, 0.9); ctx.stroke();
      }
    } else if (kind === 'hull_anchor') {
      // 落锚定波：锚 + 定波环
      ctx.beginPath(); ctx.arc(0, -10, 3, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(0, 10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-7, -3); ctx.lineTo(7, -3); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 5, 9, 0.25, Math.PI - 0.25); ctx.stroke();
    } else if (kind === 'broadside') {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 7, 8);
        ctx.lineTo(i * 7, -6);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-13, 8);
      ctx.lineTo(13, 8);
      ctx.stroke();
    } else if (kind === 'anchor' || kind === 'moor') {
      ctx.beginPath();
      ctx.arc(0, 2, 10, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(0, 2);
      ctx.stroke();
      if (kind === 'moor') {
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0.2, Math.PI * 0.9);
        ctx.stroke();
      }
    } else if (kind === 'sail') {
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(11, 9);
      ctx.lineTo(-6, 9);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'lightning') {
      // 闪电折线
      ctx.beginPath();
      ctx.moveTo(3, -13);
      ctx.lineTo(-7, 1);
      ctx.lineTo(-1, 1);
      ctx.lineTo(-4, 13);
      ctx.lineTo(8, -2);
      ctx.lineTo(2, -2);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'harpoon' || kind === 'grapple') {
      // 鱼叉：[杆 + 倒钩]；拖钩索多一道回卷弧
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(0, -8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(-6, -5);
      ctx.lineTo(6, -5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-6, 9);
      ctx.lineTo(6, 9);
      ctx.stroke();
      if (kind === 'grapple') {
        ctx.beginPath();
        ctx.arc(7, 10, 7, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
    } else if (kind === 'tar') {
      // 焦油罐：罐体 + 滴落
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(-8, -4, 16, 15);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5, -4);
      ctx.lineTo(-3, -11);
      ctx.lineTo(3, -11);
      ctx.lineTo(5, -4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 5, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'bell') {
      // 声饵铃：铃身 + 声波弧
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.quadraticCurveTo(10, -8, 9, 6);
      ctx.lineTo(-9, 6);
      ctx.quadraticCurveTo(-10, -8, 0, -12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2;
      for (let i = 1; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(0, 1, 10 + i * 4, -0.7, 0.7);
        ctx.stroke();
      }
    } else if (kind === 'ember') {
      // 余烬引线：火苗 + 引线
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.quadraticCurveTo(9, -1, 4, 9);
      ctx.quadraticCurveTo(0, 4, -4, 9);
      ctx.quadraticCurveTo(-9, -1, 0, -12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-11, 10);
      ctx.quadraticCurveTo(0, 14, 11, 10);
      ctx.stroke();
    } else if (kind === 'undertow') {
      // 暗流锚：三道回流旋臂
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const a0 = i * 2.09;
        ctx.beginPath();
        ctx.arc(0, 0, 11, a0, a0 + 1.35);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'barnacle') {
      // 藤壶敷甲：三层壳弧
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2.2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(i * 7, 5, 6, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
      }
    } else if (kind === 'lantern') {
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5, -10);
      ctx.quadraticCurveTo(0, -16, 5, -10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 8.5);
      ctx.lineTo(0, 13);
      ctx.stroke();
    } else if (kind === 'compass') {
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(4.5, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-4.5, 6);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'ram') {
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(9, 6);
      ctx.lineTo(0, 2);
      ctx.lineTo(-9, 6);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'dolphin') {
      // 海豚：身体 + 背鳍 + 尾鳍
      ctx.beginPath();
      ctx.ellipse(0, 1, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-2, -4);
      ctx.lineTo(2, -12);
      ctx.lineTo(5, -4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(-16, -5);
      ctx.lineTo(-13, 4);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'whirlpool') {
      // 漩涡：三条旋臂
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const a0 = i * 2.1;
        ctx.beginPath();
        for (let s = 0; s <= 8; s++) {
          const r = 3 + s * 1.4;
          const a = a0 + s * 0.36;
          const x = Math.cos(a) * r, y = Math.sin(a) * r;
          if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (kind === 'charge') {
      // 突进冲角：向前箭头
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(8, 1);
      ctx.lineTo(2, 0);
      ctx.lineTo(2, 11);
      ctx.lineTo(-2, 11);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-8, 1);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'thunderhead') {
      // 雷暴云：乌云 + 闪电
      ctx.beginPath();
      ctx.ellipse(0, -4, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(3, -1);
      ctx.lineTo(-4, 7);
      ctx.lineTo(0, 7);
      ctx.lineTo(-2, 13);
      ctx.lineTo(6, 4);
      ctx.lineTo(1, 4);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'seagull') {
      // 海鸥：双翼
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.quadraticCurveTo(-8, -8, -16, -2);
      ctx.quadraticCurveTo(-8, 1, 0, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.quadraticCurveTo(8, -8, 16, -2);
      ctx.quadraticCurveTo(8, 1, 0, 2);
      ctx.fill();
    } else if (kind === 'school') {
      // 群游本能：三条小鱼
      for (let i = -1; i <= 1; i++) {
        const y = i * 6;
        ctx.beginPath();
        ctx.ellipse(i * 2, y, 5, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(i * 2 - 6, y);
        ctx.lineTo(i * 2 - 10, y - 3);
        ctx.lineTo(i * 2 - 10, y + 3);
        ctx.closePath();
        ctx.fill();
      }
    } else if (kind === 'tide') {
      // 潮汐共鸣：三层波浪
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        for (let x = -12; x <= 12; x += 4) {
          const y = i * 6 + Math.sin(x * 0.45) * 2.2;
          if (x === -12) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (kind === 'keel') {
      // 破浪龙骨：船底 V 形龙骨
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(7, 6);
      ctx.lineTo(0, 1);
      ctx.lineTo(-7, 6);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-10, 10);
      ctx.lineTo(10, 10);
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (kind === 'net') {
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 5, -11);
        ctx.lineTo(i * 5, 11);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-11, i * 5);
        ctx.lineTo(11, i * 5);
        ctx.stroke();
      }
    } else if (kind === 'frost') {
      // 寒潮领域：六角雪花
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
        ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
        ctx.lineTo(Math.cos(a + 0.5) * 11, Math.sin(a + 0.5) * 11);
        ctx.stroke();
      }
    } else if (kind === 'tentacle') {
      // 章鱼幼体：卷曲触手 + 吸盘
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, 12);
      ctx.quadraticCurveTo(14, 8, 6, -10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(6, -11, 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'loader') {
      // 舷炮装填：炮弹 + 循环箭头
      ctx.beginPath();
      ctx.arc(-2, 3, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 11, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(10, -9);
      ctx.lineTo(12, -2);
      ctx.lineTo(5, -4);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'mine') {
      // 水雷：带刺铁球 + 锚链
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -1, 8, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 7.4, -1 + Math.sin(a) * 7.4);
        ctx.lineTo(Math.cos(a) * 13, -1 + Math.sin(a) * 13);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.lineTo(0, 14);
      ctx.stroke();
    } else if (kind === 'beacon') {
      // 灯塔浮标：提灯 + 灯芯 + 底座
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, -7);
      ctx.lineTo(6, -7);
      ctx.lineTo(8, 7);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-7, -7);
      ctx.lineTo(0, -14);
      ctx.lineTo(7, -7);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-11, 10);
      ctx.lineTo(11, 10);
      ctx.stroke();
    } else if (kind === 'ballista') {
      // 船弩：弩臂 + 弩箭
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-14, 5);
      ctx.quadraticCurveTo(0, -9, 14, 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(0, 11);
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, 4);
      ctx.lineTo(10, 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(4, 9);
      ctx.lineTo(14, -3);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(14, -3);
      ctx.lineTo(10, -2);
      ctx.lineTo(13, 2);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'whalesong') {
      // 鲸歌：鲸影 + 声波弧
      ctx.beginPath();
      ctx.ellipse(-2, 2, 8, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-9, 2);
      ctx.lineTo(-15, -3);
      ctx.lineTo(-14, 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1.8;
      for (let i = 1; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(4, 1, 4 + i * 4, -0.7, 0.7);
        ctx.stroke();
      }
    } else if (kind === 'trawl') {
      // 拖网：张开的网口 + 网眼
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, -10);
      ctx.lineTo(12, -4);
      ctx.lineTo(12, 9);
      ctx.lineTo(-12, 4);
      ctx.closePath();
      ctx.stroke();
      ctx.lineWidth = 1.2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 6, -11);
        ctx.lineTo(i * 6, 11);
        ctx.stroke();
      }
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-12, i * 5);
        ctx.lineTo(12, i * 5 - 3);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(12, -3, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'depthcharge') {
      // 深水炸弹：圆弹体 + 引信 + 落水弧
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 1, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(2, -13);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(3, -14, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-11, 12);
      ctx.quadraticCurveTo(0, 8, 11, 12);
      ctx.stroke();
    } else if (kind === 'whaleoil') {
      // 鲸油喷筒：喷筒 + 油滴
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-10, 8);
      ctx.lineTo(2, 2);
      ctx.lineTo(6, 9);
      ctx.lineTo(-6, 14);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, -1, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(13, -4);
      ctx.quadraticCurveTo(15, 3, 12, 5);
      ctx.quadraticCurveTo(10, 2, 13, -4);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'vortexAnchor') {
      // 漩涡锚：锚身 + 旋臂
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -11, 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, 4);
      ctx.lineTo(8, 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 6, 7, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, 11 + i * 3, -0.9, 0.5);
        ctx.stroke();
      }
    } else {
      ctx.fillRect(-3, -11, 6, 22);
      ctx.fillRect(-11, -3, 22, 6);
    }
    ctx.restore();
  }

  _round(ctx, x, y, w, h, r) {
    r = themeRadius(r);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
