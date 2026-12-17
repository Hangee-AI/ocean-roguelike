// 升级三选一（局内构筑的核心决策点）
// 卡片数据由 game 生成，本模块只负责布局、命中与绘制
import { CONFIG } from './config.js';
import { FEEL } from './content.js';
import { SPACE, TYPE, snap, setFont, fillText, wrapLines, drawParagraph } from './typography.js';
import { theme, themeRadius } from './theme.js';
import { MOTION, E1, drawButton, drawTag } from './ui.js';
// 窄卡用图鉴层维护的短句版：长句在 110px 卡宽下会被切成碎行
import {
  WEAPON_LORE_SHORT, PASSIVE_LORE_SHORT, WEAPON_DESC, WEAPON_COST,
  P18_NEW, p18BadgeActive, p18CardIsNew,
} from './codexdata.js';
import { RunEvents } from './runEvents.js';

// ── P19-02：新档前三局「每次三选至少 1 张 P18 新武器卡」＋首局新事件曝光 ──
// 本轮文件边界只允许改 levelup/menu/codexdata/hud，因此把保障挂在选卡面板入口与事件计划器外壳，
// 不改 config/game 的数值与发牌概率：只替换一张既有非进化卡，不强制玩家选择。
// 存档不可用（如 648 无头仿真壳）时关闭保障，保证既有平衡口径不被扰动。
const P18_NEW_WEAPON_TAG = { trawl: '拖曳', depthcharge: '远投', whaleoil: '喷油' };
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
  return W.desc || '升级';
}

// 主题色：按当前主题实时解析（设置里切主题后无需重建页面）
const T = new Proxy({}, { get: (_, key) => theme()[key] });

// 单色图标材质（美术宪法 §5）：按图源+尺寸+颜色缓存，离屏着色一次
const _ICON_CACHE = new WeakMap();
function _mkCanvas(w, h) {
  let c = null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) { /* ignore */ }
  if (!c && typeof document !== 'undefined') c = document.createElement('canvas');
  if (!c) return null;
  c.width = Math.max(1, Math.floor(w));
  c.height = Math.max(1, Math.floor(h));
  return c;
}
function _tintIcon(img, w, h, color) {
  if (!img) return null;
  const cw = Math.max(1, Math.round(w)), ch = Math.max(1, Math.round(h));
  let m = _ICON_CACHE.get(img);
  if (!m) { m = new Map(); _ICON_CACHE.set(img, m); }
  const key = `${cw}x${ch}|${color}`;
  let c = m.get(key);
  if (c) return c;
  c = _mkCanvas(cw, ch);
  if (!c) return null;
  const g = c.getContext('2d');
  if (!g) return null;
  g.clearRect(0, 0, cw, ch);
  g.drawImage(img, 0, 0, cw, ch);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.86;
  g.fillStyle = color;
  g.fillRect(0, 0, cw, ch);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  if (m.size > 48) m.clear();
  m.set(key, c);
  return c;
}


// 进化协同表：武器 → 需要的被动与形态名（与 设计文档 §5.2 / config.evolution 对齐）。
// 卡片上把「进化线」讲清楚，解决玩家不知道该先点哪张的决策成本（发售路线图 §0 协同提示）。
const EVO_CHAIN = {
  broadside: { name: '连环炮阵', withId: 'sail', withName: '风帆' },
  lightning: { name: '风暴之心', withId: 'compass', withName: '罗盘' },
  lantern: { name: '深渊诱灯', withId: 'net', withName: '渔网' },
  dolphin: { name: '鲸群', withId: 'school', withName: '群游本能' },
  whirlpool: { name: '深渊潮汐', withId: 'tide', withName: '潮汐共鸣' },
  charge: { name: '破城冲角', withId: 'ram', withName: '撞角' },
  frost: { name: '深渊寒潮', withId: 'tide', withName: '潮汐共鸣' },
  tentacle: { name: '深渊触须', withId: 'school', withName: '群游本能' },
  mine: { name: '深渊雷区', branchName: '迎潮猎雷', withId: 'tide', withName: '潮汐共鸣' },
  beacon: { name: '焚天灯塔', withId: 'compass', withName: '罗盘' },
  ballista: { name: '鲸骨巨弩', branchName: '猎首重弩', withId: 'keel', withName: '破浪龙骨' },
  whalesong: { name: '深渊鲸歌', branchName: '引潮鲸歌', withId: 'school', withName: '群游本能' },
  trawl: { name: '深渊拖网', withId: 'tide', withName: '潮汐共鸣' },
  depthcharge: { name: '连环震爆', withId: 'keel', withName: '破浪龙骨' },
  whaleoil: { name: '燃海鲸油', withId: 'net', withName: '渔网' },
};

// 当前构筑摘要用的缩写（与 hud.js 的构筑条一致：同一件武器在两处用同一个字）
const BUILD_GLYPH = [
  ['broadside', '炮'], ['sail', '帆'], ['lightning', '雷'],
  ['lantern', '灯'], ['dolphin', '豚'], ['whirlpool', '涡'],
  ['charge', '冲'], ['frost', '霜'],
  ['tentacle', '须'], ['mine', '炸'], ['beacon', '塔'], ['ballista', '弩'],
  ['whalesong', '歌'], ['trawl', '拖'], ['depthcharge', '弹'], ['whaleoil', '油'],
  ['compass', '罗'], ['ram', '角'],
  ['net', '网'], ['school', '群'], ['tide', '潮'], ['keel', '骨'],
  ['loader', '填'], ['draught', '吃'], ['ember', '烬'], ['undertow', '流'], ['barnacle', '藤'],
  ['attrSpeed', '速'], ['attrTurn', '舵'], ['attrReload', '填'],
  ['attrRange', '程'], ['attrHull', '体'],
];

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
    // 单面板双选：picksRequired 为本级需选张数，picksLeft 为剩余张数。
    // 同一面板内重复点击已选卡不消耗次数；选满后才关闭面板。
    this.picksRequired = 1;
    this.picksLeft = 0;
    this.pickedSet = new Set();
    this.pickedList = [];
    this._p18InjectSeq = 0;
    this._layout();
  }

  // P19-02 新档前三局保障：三选里没有 P18 新武器卡时，用一张合法新武器卡替换一张「非构筑可推进」的卡。
  // 「构筑可推进」判定与 game.js 的可达性保底口径对齐（已有武器升级 / 已锚定进化线缺件 / 修理 / 进化），
  // 避免把既有保底卡挤掉；只保证「露出」，不自动替玩家选，也不改其他卡概率/权重。
  _p18EnsureNewWeapon(choices, weapons, evolved = null) {
    if (!p18BadgeActive() || !p18StorageOk() || p18RunCount() >= 3) return choices;
    if (!Array.isArray(choices) || !choices.length || !weapons) return choices;
    if (choices.some((c) => c && !c.evolve && P18_NEW.weapons.includes(c.kind || c.id))) return choices;
    const BF = CONFIG.buildFocus || {};
    const passiveSet = new Set(BF.passives || []);
    const slots = (BF.slots && BF.slots.weapons) || 4;
    let ownedActive = 0;
    for (const id of Object.keys(CONFIG.weapons || {})) {
      if (!passiveSet.has(id) && (weapons[id] | 0) > 0) ownedActive++;
    }
    const taken = new Set(choices.map((c) => c && c.id).filter(Boolean));
    const legal = P18_NEW.weapons.filter((id) => {
      const W = CONFIG.weapons[id];
      if (!W) return false;
      const lv = weapons[id] | 0;
      if (lv >= (W.maxLevel || 5)) return false;
      if (taken.has(id)) return false;
      return lv > 0 || ownedActive < slots;
    });
    if (!legal.length) return choices;
    const id = legal[(this._p18InjectSeq++) % legal.length];
    const W = CONFIG.weapons[id];
    const lv = weapons[id] | 0;
    const card = {
      kind: id, id,
      title: lv === 0 ? `获得 ${W.name}` : W.name,
      desc: lv === 0
        ? `${WEAPON_DESC[id]} ${WEAPON_COST[id]}`
        : p18WeaponUpgradeDesc(id, lv, W),
      level: lv === 0 ? `新武器 · ${P18_NEW_WEAPON_TAG[id] || '新增'}` : `Lv${lv} → Lv${lv + 1}`,
      rarity: 'newWeapon',
      p18New: true,
    };
    const isRelevant = (c) => {
      if (!c) return true;
      if (c.evolve) return true;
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
    let ri = -1;
    for (let i = choices.length - 1; i >= 0; i--) {
      const c = choices[i];
      if (!c || c.id === id) continue;
      if (isRelevant(c)) continue;
      ri = i;
      break;
    }
    if (ri < 0) return choices;
    const out = choices.slice();
    out[ri] = card;
    return out;
  }

  // 三张卡共用同一栅格与同一组内容槽：卡高、页脚基线、描述左缘都由 slots 决定
  _layout() {
    const w = this.w, h = this.h;
    // 竖屏窄机（≤390）三列会把卡压到 ~110px，正文只能 7~8px：
    // 改成上下堆叠、整卡可点；更宽的机型继续多列。
    const stacked = w <= 390;
    const compact = h < 620;
    // 实际可选卡数量（不足 3 张时按实际张数排版，补位后通常为 2~3）
    const cardN = Math.max(1, Math.min(3, (this.choices && this.choices.length) || 3));
    const headerH = compact ? 78 : 100;
    const blockGap = compact ? 10 : 14;
    const bottomGap = compact ? 10 : 16;
    const noticeH = 14; // 重抽不可用的回执行始终预留，避免贴底被裁
    const gap = compact ? SPACE.sm : SPACE.md;
    this._mode = stacked ? 'stacked' : 'columns';
    this._compact = compact;

    const headerMetrics = (top) => {
      const titleBase = top + (compact ? 32 : 40);
      const subBase = titleBase + (compact ? 18 : 20);
      return {
        compact,
        header: {
          ...this._header, top,
          captionY: top + (compact ? 9 : 10),
          titleY: titleBase, subY: subBase, chipY: subBase + (compact ? 10 : 14),
        },
        cards: this.cards.map((c) => ({ ...c })),
        slots: { ...this._slots },
        reroll: { ...this._rerollBtn },
      };
    };

    if (stacked) {
      const side = SPACE.sm;
      const cw = snap(w - side * 2);
      const rowGap = compact ? 8 : 10;
      const rows = cardN;
      const room = h - SPACE.xs * 2 - headerH - blockGap - rowGap * (rows - 1)
        - bottomGap - this._rerollBtn.h - noticeH;
      const rowH = Math.max(100, Math.min(compact ? 118 : 132, Math.floor(room / rows)));
      const block = headerH + blockGap + rowH * rows + rowGap * (rows - 1)
        + bottomGap + this._rerollBtn.h + noticeH;
      const top = Math.max(16, snap((h - block) / 2));
      const x0 = snap((w - cw) / 2);
      const cardsY = top + headerH + blockGap;
      const slots = {
        stacked: true,
        tight: false,
        shortCopy: true,
        band: 18,
        padX: SPACE.sm,
        iconSize: 46,
        textGap: 10,
        titleY: 46,
        descY: 66,
        descLH: 16,
        synY: rowH - 30,
        synH: 20,
        h: rowH,
      };
      this._slots = slots;
      this.cards = Array.from({ length: rows }, (_, i) => ({
        x: x0, y: cardsY + i * (rowH + rowGap), w: cw, h: rowH,
      }));
      this._header = { x: x0, y: top, w: cw, h: headerH, gap: rowGap };
      this._rerollBtn.x = snap(w / 2 - this._rerollBtn.w / 2);
      this._rerollBtn.y = cardsY + rowH * rows + rowGap * (rows - 1) + bottomGap;
      this.metrics = headerMetrics(top);
      return;
    }

    // 多列：边距随宽度收窄，卡宽按剩余空间均分，所有卡完整落在屏内
    const side = w < 480 ? SPACE.sm : SPACE.lg;
    const cols = cardN;
    const cw = snap(Math.max(92, Math.min(compact ? 232 : 280, (w - side * 2 - gap * (cols - 1)) / cols)));
    // tight：卡宽 <160 时标题收小、正文 11px；shortCopy：<210 时改用短句
    const tight = cw < 160;
    const shortCopy = cw < 210;
    const slots = tight
      ? { band: 20, iconSize: 40, iconY: 44, titleY: 88, descY: 104, descLH: 15, synY: 125, synH: 18, dividerY: 146, levelY: 162, h: 176, tight: true, shortCopy }
      : compact
        ? { band: 20, iconSize: 34, iconY: 44, titleY: 82, descY: 100, descLH: 15, synY: 120, synH: 18, dividerY: 142, levelY: 158, h: 170, tight: false, shortCopy }
        : { band: 24, iconSize: 48, iconY: 64, titleY: 118, descY: 135, descLH: 16, synY: 160, synH: 20, dividerY: 184, levelY: 200, h: 212, tight: false, shortCopy };
    slots.padX = tight ? SPACE.xs : compact ? SPACE.sm : SPACE.md;
    const block = headerH + blockGap + slots.h + bottomGap + this._rerollBtn.h + noticeH;
    const top = Math.max(SPACE.xs, snap((h - block) / 2));
    const total = cw * cols + gap * (cols - 1);
    const x0 = snap((w - total) / 2);
    const cardsY = top + headerH + blockGap;
    this._slots = slots;
    this.cards = Array.from({ length: cols }, (_, i) => ({ x: x0 + i * (cw + gap), y: cardsY, w: cw, h: slots.h }));
    this._header = { x: x0, y: top, w: total, h: headerH, gap };
    this._rerollBtn.x = snap(w / 2 - this._rerollBtn.w / 2);
    this._rerollBtn.y = cardsY + slots.h + bottomGap;
    this.metrics = headerMetrics(top);
  }

  // reroll：{free, ad, used} 由 game 维护（每局 1 次免费，之后看广告）
  // weapons：当前武器等级表，用于显示「武器 Lv2 + 被动 Lv1 → 进化」的进度
  // opts.picks：本次面板需完成的选卡次数（默认取 CONFIG.progression.picksPerLevel）
  // opts.evolved：{武器 id: 是否已进化}，卡面据此显示关系
  open(choices, playerId = null, reroll = null, weapons = null, hint = null, opts = {}) {
    this.active = true;
    // B1-2/A2：6 秒开局补给与首次自然升级区分抬头（不改变 A1 的单面板双选）
    this.kind = (opts && opts.kind) || 'level';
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
    this.eyebrow = null;
    this.title = null;
    this.notice = null;
    this.noticeT = 0;
    this.picksRequired = 1;
    this.picksLeft = 0;
    this.pickedSet = new Set();
    this.pickedList = [];
    this.reroll = { free: false, ad: false, used: true };
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;
    if (this.gate > 0) this.gate = Math.max(0, this.gate - dt);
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
    if (x >= rb.x && x <= rb.x + rb.w && y >= rb.y - rpad && y <= rb.y + rb.h + rpad) {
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
      const oy = (1 - this._appear(i)) * 18;
      if (x >= c.x && x <= c.x + c.w && y >= c.y + oy && y <= c.y + oy + c.h) {
        if (this.pickedSet.has(i) || ch.picked) {
          this.notice = '这张已选过 · 换个方向';
          this.noticeT = 1.6;
          return -1;
        }
        return i;
      }
    }
    return -1;
  }

  // 卡片分类：E1 只给标签与描边层级，不做彩色卡底
  _cat(ch) {
    const passive = ['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'draught', 'ember', 'undertow', 'barnacle'];
    const summon = ['dolphin', 'tentacle'];
    if (ch.evolve) {
      return { tag: '进 化', tone: 'paper', bg: E1.panelHi, band: E1.paperA(0.20), line: E1.paperA(0.82), halo: E1.paperA(0.10), title: E1.paper };
    }
    if (ch.filler || String(ch.id).indexOf('repair') === 0) {
      return { tag: '补 给', tone: 'accent', bg: E1.panel, band: E1.accentA(0.10), line: E1.accentA(0.34), halo: E1.accentA(0.06), title: E1.inkSoft };
    }
    if (passive.includes(ch.id)) {
      return { tag: '被 动', tone: 'dim', bg: E1.bg2, band: 'rgba(160,178,170,0.12)', line: E1.lineStrong, halo: 'rgba(160,178,170,0.06)', title: E1.ink };
    }
    if (summon.includes(ch.id)) {
      return { tag: '召 唤', tone: 'accent', bg: E1.panel, band: E1.accentA(0.14), line: E1.accentA(0.48), halo: E1.accentA(0.10), title: E1.bright };
    }
    return { tag: '武 器', tone: 'accent', bg: E1.panel, band: E1.accentA(0.16), line: E1.accentA(0.52), halo: E1.accentA(0.08), title: E1.bright };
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
    if (ch.evolve) {
      const base = (CONFIG.weapons[ch.kind] || {}).name || ch.kind;
      const need = this._need(ch.kind);
      return {
        text: ch.branch
          ? `由 ${base} 分支进化 · 与主进化二选一 · 需 武器Lv${need.w}+被动Lv${need.p} · 条件已满足`
          : `由 ${base} 进化 · 需 武器Lv${need.w}+被动Lv${need.p} · 条件已满足`,
        ready: true,
        oneAway: false,
        branch: !!ch.branch,
      };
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
    // 无进化线的纯属性被动（舷炮装填/吃水线改装）：直说与进化的关系，不留空
    return { text: '无进化线 · 纯属性加成', ready: false, oneAway: false, noEvo: true };
  }

  // 稀有度角标（《发售路线图》§0 升级/技能：稀有度）：
  // 进化卡=传说；新武器=史诗；进化临门/配套被动=稀有；数值升级=普通。只影响标签，不改卡池概率。
  _rarity(ch) {
    if (ch.evolve) return FEEL.rarity.evolve;
    if (ch.filler || String(ch.id).indexOf('repair') === 0) return FEEL.rarity.numeric;
    const syn = this._synergy(ch);
    if (syn && syn.oneAway) return FEEL.rarity.synergy;
    if (ch.rarity === 'newWeapon') return FEEL.rarity.newWeapon;
    if (ch.rarity === 'synergy') return FEEL.rarity.synergy;
    return FEEL.rarity.numeric;
  }

  // P19-02：P18 新武器/新进化卡在顶栏居中挂一枚不遮挡的「新」标记（只在本版本显示）
  _p18Badge(ctx, ch, x, y, cw, band) {
    if (!p18BadgeActive() || !p18CardIsNew(ch)) return;
    drawTag(ctx, '新', x + cw / 2, y + Math.max(2, (band - 12) / 2), {
      size: 8, tone: 'paper', padX: 3, h: 12, align: 'center',
    });
  }

  // 窄卡标题去掉空格（「进化 · 深渊潮汐」→「进化·深渊潮汐」），15px 内不压字
  _cardTitle(ch, tight) {
    const text = String(ch.title || '').replace(/^获得\s*/, '');
    return tight ? text.replace(/\s*·\s*/g, '·') : text;
  }

  // 窄卡只放"这件东西做什么"的短句；宽卡保留完整描述（含数值）
  _cardDesc(ch, short) {
    if (!short) return ch.desc;
    if (ch.evolve) {
      // 进化卡没有短句字段：取 desc 的第一分句，避免整句被切成碎行
      return String(ch.desc || '').split(/[；;，,]/)[0].trim() || ch.level || '形态质变';
    }
    const id = ch.kind || ch.id;
    return WEAPON_LORE_SHORT[id] || PASSIVE_LORE_SHORT[id]
      || ((ch.filler || String(ch.id).indexOf('repair') === 0)
        ? String(ch.desc || '').split(' · ')[0] : ch.desc);
  }

  // 窄卡的协同条只保留结论：差1张/进化 + 形态名，去掉中间解释词
  _synText(syn, ch, compact) {
    if (!compact) return syn.text;
    if (syn.noEvo) return syn.text;
    const parts = syn.text.split(' · ');
    const clean = (s) => String(s || '').replace(/（.*?）/g, '').replace(/ 等\d+条$/, '').replace(/\s*\/\s*/g, '/').replace(/^→/, '');
    if (ch.evolve) {
      const base = (CONFIG.weapons[ch.kind] || {}).name || ch.kind;
      return ch.branch ? `由${base}分支进化·二选一` : `由${base}进化·条件已满足`;
    }
    if (syn.evolved) return '已进化·形态质变';
    if (syn.oneAway) {
      const tail = clean(parts[2] || parts[1]);
      return `差1张·${tail}`;
    }
    if (parts[0] && parts[0].indexOf('进化 → ') === 0) {
      const name = clean(parts[0].slice(6).trim());
      const prog = parts[1] ? parts[1].replace(/^武器\s*/, '').split(' / ')[0] : '';
      return prog ? `进化·${name} ${prog}` : `进化·${name}`;
    }
    const tail = clean((parts[1] || '').split(' / ')[0]);
    return tail ? `进化·${tail}` : syn.text;
  }

  _drawCard(ctx, c, ch, appear, i, t, fadeMul = 1) {
    const S = this._slots;
    if (S.stacked) {
      this._drawCardStacked(ctx, c, ch, appear, i, t, fadeMul);
      return;
    }
    const cat = this._cat(ch);
    const oy = (1 - appear) * 12;
    const x = c.x, y = c.y + oy, cw = c.w, chh = c.h;
    const cx = x + cw / 2;
    ctx.save();
    ctx.globalAlpha = appear * fadeMul;
    // 扁卡底：实底 + 1px 暗边 + 偏移 2px 暗底，无渐变/发光
    this._round(ctx, x, y + 2, cw, chh, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.46)';
    ctx.fill();
    this._round(ctx, x, y, cw, chh, 2);
    ctx.fillStyle = cat.bg;
    ctx.fill();
    ctx.fillStyle = 'rgba(143,196,176,0.18)';
    ctx.fillRect(x + 2, y + 0.5, cw - 4, 1);
    // 顶部分类色带
    ctx.save();
    this._round(ctx, x, y, cw, chh, 2);
    ctx.clip();
    ctx.fillStyle = cat.band;
    ctx.fillRect(x, y, cw, S.band);
    ctx.restore();
    this._round(ctx, x + 0.5, y + 0.5, cw - 1, chh - 1, 2);
    ctx.strokeStyle = cat.line;
    ctx.lineWidth = ch.evolve ? 1.5 : 1;
    ctx.stroke();

    const bandBase = y + S.band / 2 + 3;
    fillText(ctx, cat.tag, x + S.padX, bandBase, { size: TYPE.tiny, weight: 'bold', color: cat.title });
    // 稀有度角标（右上）
    const rar = this._rarity(ch);
    const syn0 = this._synergy(ch);
    const rarTone = rar.label === '传说' ? E1.paper : rar.label === '普通' ? E1.dim : E1.accentHi;
    fillText(ctx, rar.label, x + cw - S.padX, bandBase, { size: TYPE.caption, weight: 'bold', color: rarTone, align: 'right' });
    this._p18Badge(ctx, ch, x, y, cw, S.band);
    // 进化临门：只剩一圈不抢眼的旧纸铜细边
    if (syn0 && syn0.oneAway) {
      ctx.strokeStyle = E1.paperA(0.72);
      ctx.lineWidth = 1.2;
      this._round(ctx, x + 2, y + 2, cw - 4, chh - 4, 2);
      ctx.stroke();
    }

    // 图标：单色剪影 + 极简圆环（不使用彩色稀有度画框）
    const iy = snap(y + S.iconY);
    ctx.fillStyle = cat.halo;
    ctx.beginPath();
    ctx.arc(cx, iy, S.iconSize * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ch.evolve ? E1.paperA(0.55) : E1.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, iy, S.iconSize * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    const iconKind = ch.icon || (ch.evolve ? 'evolve' : ch.kind);
    this._icon(ctx, iconKind, cx, iy, S.iconSize, ch.evolve ? E1.paper : E1.inkSoft);
    if (ch.evolve && ch.icon && ch.icon.indexOf('evo_') === 0) {
      this._lineageBadge(ctx, ch.icon.slice(4), cx, iy, S.iconSize, appear);
    }

    const titleText = this._cardTitle(ch, S.tight);
    fillText(ctx, titleText, cx, y + S.titleY, {
      size: S.tight ? 14 : TYPE.cardTitle, weight: 'bold', color: cat.title, align: 'center', maxW: cw - S.padX * 2,
    });

    const desc = this._cardDesc(ch, S.shortCopy);
    const descSize = S.tight ? TYPE.small : (this._compact ? TYPE.small : TYPE.body);
    setFont(ctx, descSize);
    const lines = wrapLines(ctx, desc, cw - S.padX * 2, 2);
    drawParagraph(ctx, lines, x + S.padX, y + S.descY, S.descLH, {
      size: descSize,
      color: E1.inkSoft,
      maxW: cw - S.padX * 2,
    });

    // 进化协同提示
    const syn = this._synergy(ch);
    if (syn) {
      const synText = this._synText(syn, ch, S.tight);
      const py = y + S.synY;
      this._round(ctx, x + S.padX, py, cw - S.padX * 2, S.synH, 2);
      ctx.fillStyle = syn.ready ? E1.paperA(0.10) : E1.bg;
      ctx.fill();
      ctx.strokeStyle = syn.ready ? E1.paperA(0.42) : E1.line;
      ctx.lineWidth = 1;
      ctx.stroke();
      fillText(ctx, synText, cx, py + S.synH / 2 + 4, {
        size: 11, weight: syn.ready ? 'bold' : '',
        color: syn.ready ? E1.paper : E1.note,
        align: 'center', maxW: cw - S.padX * 2 - 8,
      });
    }

    // 底部分隔 + 等级
    ctx.fillStyle = E1.line;
    ctx.fillRect(x + S.padX, y + S.dividerY, cw - S.padX * 2, 1);
    fillText(ctx, ch.level, cx, y + S.levelY, {
      size: TYPE.small, weight: 'bold',
      color: ch.evolve ? E1.paper : E1.note,
      align: 'center', tabular: true, maxW: cw - S.padX * 2,
    });
    ctx.restore();
  }

  // 竖屏窄机：图标在左、文案在右的三行堆叠卡（E1 扁平）
  _drawCardStacked(ctx, c, ch, appear, i, t, fadeMul = 1) {
    const S = this._slots;
    const cat = this._cat(ch);
    const oy = (1 - appear) * 12;
    const x = c.x, y = c.y + oy, cw = c.w, chh = c.h;
    const padX = S.padX;
    ctx.save();
    ctx.globalAlpha = appear * fadeMul;
    this._round(ctx, x, y + 2, cw, chh, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.46)';
    ctx.fill();
    this._round(ctx, x, y, cw, chh, 2);
    ctx.fillStyle = cat.bg;
    ctx.fill();
    ctx.fillStyle = E1.accent;
    ctx.fillRect(x + 1, y + Math.min(8, chh * 0.18), 2, chh - Math.min(16, chh * 0.36));
    ctx.save();
    this._round(ctx, x, y, cw, chh, 2);
    ctx.clip();
    ctx.fillStyle = cat.band;
    ctx.fillRect(x, y, cw, S.band);
    ctx.restore();
    this._round(ctx, x + 0.5, y + 0.5, cw - 1, chh - 1, 2);
    ctx.strokeStyle = cat.line;
    ctx.lineWidth = ch.evolve ? 1.5 : 1;
    ctx.stroke();

    const bandBase = y + S.band / 2 + 3;
    fillText(ctx, cat.tag, x + padX, bandBase, { size: TYPE.tiny, weight: 'bold', color: cat.title });
    const rar = this._rarity(ch);
    const syn0 = this._synergy(ch);
    const rarTone = rar.label === '传说' ? E1.paper : rar.label === '普通' ? E1.dim : E1.accentHi;
    fillText(ctx, rar.label, x + cw - padX, bandBase, { size: TYPE.caption, weight: 'bold', color: rarTone, align: 'right' });
    this._p18Badge(ctx, ch, x, y, cw, S.band);
    if (syn0 && syn0.oneAway) {
      ctx.strokeStyle = E1.paperA(0.72);
      ctx.lineWidth = 1.2;
      this._round(ctx, x + 2, y + 2, cw - 4, chh - 4, 2);
      ctx.stroke();
    }

    const iconCX = x + padX + S.iconSize / 2;
    const iconCY = y + S.band + (chh - S.band) / 2;
    ctx.fillStyle = cat.halo;
    ctx.beginPath();
    ctx.arc(iconCX, iconCY, S.iconSize * 0.54, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ch.evolve ? E1.paperA(0.55) : E1.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(iconCX, iconCY, S.iconSize * 0.54, 0, Math.PI * 2);
    ctx.stroke();
    const iconKind = ch.icon || (ch.evolve ? 'evolve' : ch.kind);
    this._icon(ctx, iconKind, iconCX, iconCY, S.iconSize, ch.evolve ? E1.paper : E1.inkSoft);
    if (ch.evolve && ch.icon && ch.icon.indexOf('evo_') === 0) {
      this._lineageBadge(ctx, ch.icon.slice(4), iconCX, iconCY, S.iconSize, appear);
    }

    const tx = x + padX + S.iconSize + S.textGap;
    const textW = x + cw - padX - tx;
    const levelColor = ch.evolve ? E1.paper : E1.note;
    fillText(ctx, ch.level, x + cw - padX, y + S.titleY, {
      size: TYPE.small, weight: 'bold', align: 'right', tabular: true, color: levelColor,
    });
    setFont(ctx, TYPE.small, 'bold');
    const lw = ctx.measureText(String(ch.level)).width;
    fillText(ctx, this._cardTitle(ch, false), tx, y + S.titleY, {
      size: S.tight ? 15 : 16, weight: 'bold', color: cat.title,
      maxW: Math.max(40, textW - lw - 8),
    });
    const desc = this._cardDesc(ch, true);
    setFont(ctx, TYPE.body);
    drawParagraph(ctx, wrapLines(ctx, desc, textW, 2), tx, y + S.descY, S.descLH, {
      size: TYPE.body, color: E1.inkSoft, maxW: textW,
    });
    const syn = this._synergy(ch);
    if (syn) {
      const py = y + S.synY;
      this._round(ctx, tx, py, textW, S.synH, 2);
      ctx.fillStyle = syn.ready ? E1.paperA(0.10) : E1.bg;
      ctx.fill();
      ctx.strokeStyle = syn.ready ? E1.paperA(0.42) : E1.line;
      ctx.lineWidth = 1;
      ctx.stroke();
      fillText(ctx, this._synText(syn, ch, true), tx + textW / 2, py + S.synH / 2 + 4, {
        size: 11, weight: syn.ready ? 'bold' : '',
        color: syn.ready ? E1.paper : E1.note,
        align: 'center', maxW: textW - 8,
      });
    }
    ctx.restore();
  }

  render(ctx) {
    const fading = this.isFading();
    if (!this.active && !fading) return;
    const w = this.w, h = this.h;
    const t = this.time;
    // 选中后 0.12s 淡出：世界继续跑，只有面板退场，避免"点完瞬间硬切"
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const closeK = fading ? Math.max(0, 1 - (now - this._closeAt) / (MOTION.fast * 1000)) : 1;

    ctx.save();
    ctx.globalAlpha = closeK;
    // 暂停态要彻底盖住背后 HUD：单层 scrim 还有 7~10% 透出，窄机会看到被裁的血条/巡逻条。
    // 叠两层等价于 ~99% 不透明，同时保留主题色，不另造一块死黑。
    ctx.fillStyle = E1.darkA(0.93);
    ctx.fillRect(0, 0, w, h);
    ctx.fillRect(0, 0, w, h);
    // E1 扁平：不叠径向光晕，阅读由卡片自身层级承担

    const hd = this._header;
    const titleBase = hd.y + (this._compact ? 32 : 40);
    const subBase = titleBase + (this._compact ? 18 : 20);
    const chipY = subBase + (this._compact ? 10 : 14);

    // 标题块固定在卡片上方：卡片起点 = 标题块底部 + 间距，副标题不会被压住
    fillText(ctx, this.eyebrow || 'T I D E   G A T E', w / 2, hd.y + (this._compact ? 9 : 10), {
      size: TYPE.tiny, weight: 'bold', color: E1.accentA(0.85), align: 'center',
    });
    fillText(ctx, this.title || (this.playerId === null ? '潮 流 闸 口' : `P${this.playerId + 1} · 潮 流 闸 口`), w / 2, titleBase, {
      size: TYPE.title, weight: 'bold', color: E1.bright, align: 'center',
    });
    // 槽位满后卡池只剩升级/另一类新卡/补给（game._rollChoices 里过滤），
    // 但玩家看不到这条规则，会以为"新武器怎么不出了"。直接把槽位状态写在副标题上。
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
    // 事件/进化等池外途径可能让持有数超过上限，直接显示 "5/4" 会让玩家以为出错。
    // 显示钳到上限，仍用真实持有数判定是否已满。
    const wShown = Math.min(activeN, SL.weapons), pShown = Math.min(passiveN, SL.passives);
    const pickN = this.pickedSet ? this.pickedSet.size : 0;
    const pickTag = this.picksRequired > 1 ? `双选 ${pickN}/${this.picksRequired}` : '单选';
    const slotHint = wFull && pFull
      ? `${pickTag} · 槽位已满 ${wShown}/${SL.weapons} · ${pShown}/${SL.passives}，只出升级与补给`
      : wFull
        ? `${pickTag} · 武器槽 ${wShown}/${SL.weapons} 已满，只出升级与被动`
        : pFull
          ? `${pickTag} · 被动槽 ${pShown}/${SL.passives} 已满，只出升级与武器`
          : `${pickTag} · 武器 ${wShown}/${SL.weapons} · 被动 ${pShown}/${SL.passives}`;
    const subText = this.hint ? `${this.hint} · ${pickTag}` : slotHint;
    fillText(ctx, subText, w / 2, subBase, {
      size: TYPE.body, color: this.hint ? E1.accentHi : ((wFull || pFull) ? E1.accent : E1.note),
      align: 'center', maxW: w - SPACE.xxl * 2,
    });

    // 当前构筑摘要：三选一时 HUD 被压暗，玩家看不到已拿到的武器/被动，
    // 卡片上的「进化 x/y」就失去参照。这里按构筑条缩写列出等级，决策有上下文。
    if (this.weapons) {
      const owned = BUILD_GLYPH.filter(([id]) => (this.weapons[id] | 0) > 0);
      if (owned.length) {
        const by = chipY;
        const gapChip = SPACE.xxs;
        const chipW = 30;
        const chipH = 18;
        const label = '当前构筑';
        const maxChips = Math.max(1, Math.min(10, Math.floor((w * 0.62 - 64) / (chipW + gapChip))));
        const shown = owned.slice(0, maxChips);
        const more = owned.length > shown.length;
        setFont(ctx, TYPE.caption);
        const lw = ctx.measureText(label).width;
        const totalW = lw + SPACE.xs + shown.length * chipW + Math.max(0, shown.length - 1) * gapChip + (more ? 16 : 0);
        let bx = snap((w - totalW) / 2);
        fillText(ctx, label, bx, by + 13, { size: TYPE.caption, color: T.dim });
        bx = snap(bx + lw + SPACE.xs);
        for (const [id, glyph] of shown) {
          const lv = this.weapons[id] | 0;
          ctx.fillStyle = E1.bg2;
          ctx.fillRect(bx, by, chipW, chipH);
          ctx.strokeStyle = lv >= 5 ? E1.accentA(0.62) : E1.line;
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, chipW - 1, chipH - 1);
          fillText(ctx, `${glyph}${lv}`, bx + chipW / 2, by + 13, {
            size: TYPE.tiny, weight: 'bold', align: 'center', tabular: true, maxW: chipW - 4,
            color: lv >= 5 ? E1.paper : E1.ink,
          });
          bx += chipW + gapChip;
        }
        if (more) {
          fillText(ctx, `+${owned.length - shown.length}`, bx, by + 13, { size: TYPE.caption, color: T.dim });
        }
      }
    }

    for (let i = 0; i < this.cards.length; i++) {
      const ch = this.choices[i];
      if (!ch) continue;
      const appear = this._appear(i);
      this._drawCard(ctx, this.cards[i], ch, appear, i, t, closeK);
      // 同面板第一张选定后：打暗并压「已选」章，剩余卡仍可点，不重开面板
      if (this.pickedSet.has(i)) {
        const c = this.cards[i];
        const oy = (1 - appear) * 18;
        ctx.save();
        ctx.globalAlpha = closeK * 0.74;
        ctx.fillStyle = E1.bg;
        this._round(ctx, c.x, c.y + oy, c.w, c.h, 2);
        ctx.fill();
        ctx.globalAlpha = closeK;
        ctx.strokeStyle = E1.paper;
        ctx.lineWidth = 1.5;
        this._round(ctx, c.x + 0.5, c.y + oy + 0.5, c.w - 1, c.h - 1, 2);
        ctx.stroke();
        fillText(ctx, '已 选', c.x + c.w / 2, c.y + oy + c.h / 2 + 5, {
          size: TYPE.subtitle, weight: 'bold', color: E1.paper, align: 'center',
        });
        ctx.restore();
      }
      // 最后点下的卡：关闭淡出时再叠一层暖色 + 粗描边 + 外发光
      if (this._closing > 0 && this._picked === i) {
        const c = this.cards[i];
        const oy = (1 - appear) * 18;
        ctx.save();
        ctx.globalAlpha = closeK * 0.9;
        ctx.fillStyle = E1.paperA(0.12);
        this._round(ctx, c.x, c.y + oy, c.w, c.h, 2);
        ctx.fill();
        ctx.globalAlpha = closeK;
        ctx.strokeStyle = E1.paper;
        ctx.lineWidth = 2;
        this._round(ctx, c.x + 0.5, c.y + oy + 0.5, c.w - 1, c.h - 1, 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 重抽（§10 刷新技能）：每局 1 次免费；之后看广告；广告不可用则灰显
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
    ctx.save();
    this._round(ctx, rb.x, rb.y + 2, rb.w, rb.h, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fill();
    this._round(ctx, rb.x, rb.y, rb.w, rb.h, 2);
    ctx.fillStyle = usable ? E1.panelHi : E1.bg2;
    ctx.fill();
    ctx.strokeStyle = usable ? E1.accentA(0.68) : E1.line;
    ctx.lineWidth = 1;
    ctx.stroke();
    if (usable) {
      ctx.fillStyle = E1.accent;
      ctx.fillRect(rb.x + 1, rb.y + 8, 2, rb.h - 16);
    }
    fillText(ctx, label, rb.x + rb.w / 2, rb.y + rb.h / 2 + 4, {
      size: TYPE.label, weight: 'bold', color: usable ? E1.ink : E1.dim, align: 'center', maxW: rb.w - 12,
    });
    ctx.restore();

    // 重抽不可用时的点击回执：按钮下方一行暖红小字，1.8s 后自动消失
    if (this.notice) {
      fillText(ctx, this.notice, rb.x + rb.w / 2, rb.y + rb.h + 14, {
        size: TYPE.tiny, color: E1.danger, align: 'center',
      });
    }
    ctx.restore();
  }

  // 进化承接徽标：主图标右上侧挂原武器小徽标，避免遮挡进化形态本身
  _lineageBadge(ctx, baseKind, x, y, size, appear) {
    const r = Math.max(7, size * 0.19);
    const bx = x + size * 0.62;
    const by = y + size * 0.30;
    ctx.save();
    ctx.globalAlpha = appear * 0.96;
    // 指向主图标的承接箭头
    ctx.strokeStyle = E1.paperA(0.78);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx - r - 5.5, by - r * 0.55);
    ctx.lineTo(bx - r - 1.5, by);
    ctx.lineTo(bx - r - 5.5, by + r * 0.55);
    ctx.stroke();
    // 原武器徽标
    ctx.fillStyle = E1.bg;
    ctx.beginPath();
    ctx.arc(bx, by, r + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = E1.paperA(0.9);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(bx, by, r + 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.clip();
    this._icon(ctx, baseKind, bx, by + 1, r * 1.75);
    ctx.restore();
    ctx.restore();
  }

  _icon(ctx, kind, x, y, size = 42, color = E1.inkSoft) {
    const img = this.images && this.images.get(kind);
    const s = size;
    if (img) {
      const sprite = _tintIcon(img, s, s, color);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = 0.9;
      if (sprite) ctx.drawImage(sprite, x - s / 2, y - s / 2 - 2, s, s);
      else ctx.drawImage(img, x - s / 2, y - s / 2 - 2, s, s);
      ctx.restore();
      return;
    }
    // 进化图未就绪：先用原武器图标/矢量兜底，避免卡面出现空光圈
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
    if (kind === 'broadside') {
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
    } else if (kind === 'draught') {
      // 吃水线改装：船体 + 水线
      ctx.beginPath();
      ctx.moveTo(-12, -2);
      ctx.lineTo(9, -2);
      ctx.lineTo(13, 4);
      ctx.lineTo(-14, 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = -12; x <= 12; x += 4) {
        const y = 8 + Math.sin(x * 0.5) * 1.6;
        if (x === -12) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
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
    } else if (kind === 'attrSpeed' || kind === 'attrTurn' || kind === 'attrReload'
      || kind === 'attrRange' || kind === 'attrHull') {
      // 基础属性：船体轮廓 + 向上箭头（与武器卡的"新增装备"区分）
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7, -1);
      ctx.lineTo(3, -1);
      ctx.lineTo(3, 8);
      ctx.lineTo(-3, 8);
      ctx.lineTo(-3, -1);
      ctx.lineTo(-7, -1);
      ctx.closePath();
      ctx.fill();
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
