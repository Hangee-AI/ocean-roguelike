// 升级三选一（局内构筑的核心决策点）
// 卡片数据由 game 生成，本模块只负责布局、命中与绘制
import { CONFIG } from './config.js';
import { FEEL } from './content.js';
import { SPACE, TYPE, snap, setFont, fillText, wrapLines, drawParagraph } from './typography.js';
import { theme, themeRadius } from './theme.js';
import { MOTION } from './ui.js';
// 窄卡用图鉴层维护的短句版：长句在 110px 卡宽下会被切成碎行
import { WEAPON_LORE_SHORT, PASSIVE_LORE_SHORT } from './codexdata.js';

// 主题色：按当前主题实时解析（设置里切主题后无需重建页面）
const T = new Proxy({}, { get: (_, key) => theme()[key] });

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
  mine: { name: '深渊雷区', withId: 'tide', withName: '潮汐共鸣' },
  beacon: { name: '焚天灯塔', withId: 'compass', withName: '罗盘' },
  ballista: { name: '鲸骨巨弩', withId: 'keel', withName: '破浪龙骨' },
  whalesong: { name: '深渊鲸歌', withId: 'school', withName: '群游本能' },
};

// 当前构筑摘要用的缩写（与 hud.js 的构筑条一致：同一件武器在两处用同一个字）
const BUILD_GLYPH = [
  ['broadside', '炮'], ['sail', '帆'], ['lightning', '雷'],
  ['lantern', '灯'], ['dolphin', '豚'], ['whirlpool', '涡'],
  ['charge', '冲'], ['frost', '霜'],
  ['tentacle', '须'], ['mine', '炸'], ['beacon', '塔'], ['ballista', '弩'],
  ['whalesong', '歌'], ['compass', '罗'], ['ram', '角'],
  ['net', '网'], ['school', '群'], ['tide', '潮'], ['keel', '骨'],
  ['loader', '填'], ['draught', '吃'],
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
    this._layout();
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
      const rowH = Math.max(104, Math.min(132, Math.floor(room / rows)));
      const block = headerH + blockGap + rowH * rows + rowGap * (rows - 1)
        + bottomGap + this._rerollBtn.h + noticeH;
      const top = Math.max(SPACE.xs, snap((h - block) / 2));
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
    this.choices = Array.isArray(choices) ? choices : [];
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
    this.choices = Array.isArray(choices) ? choices : [];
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

  // 卡片分类 → 配色（武器/被动/召唤/进化/补给）
  _cat(ch) {
    const passive = ['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'draught'];
    const summon = ['dolphin', 'tentacle'];
    if (ch.evolve) {
      return { tag: '进 化', bg0: 'rgba(60,44,18,0.97)', bg1: 'rgba(24,16,6,0.98)', band: 'rgba(255,214,120,0.42)', line: 'rgba(255,214,120,0.95)', halo: 'rgba(255,214,120,0.14)', title: '#ffe6ac' };
    }
    if (ch.filler || String(ch.id).indexOf('repair') === 0) {
      return { tag: '补 给', bg0: 'rgba(14,36,28,0.96)', bg1: 'rgba(8,18,14,0.97)', band: 'rgba(120,220,160,0.30)', line: 'rgba(140,224,168,0.55)', halo: 'rgba(140,224,168,0.10)', title: '#dff5e6' };
    }
    if (passive.includes(ch.id)) {
      return { tag: '被 动', bg0: 'rgba(16,28,38,0.96)', bg1: 'rgba(8,16,22,0.97)', band: 'rgba(130,160,190,0.28)', line: 'rgba(160,190,215,0.5)', halo: 'rgba(160,190,215,0.09)', title: '#e2ecf2' };
    }
    if (summon.includes(ch.id)) {
      return { tag: '召 唤', bg0: 'rgba(30,22,40,0.96)', bg1: 'rgba(14,10,22,0.97)', band: 'rgba(180,150,230,0.30)', line: 'rgba(190,165,235,0.55)', halo: 'rgba(190,165,235,0.10)', title: '#ece4f8' };
    }
    return { tag: '武 器', bg0: 'rgba(10,30,34,0.96)', bg1: 'rgba(6,14,18,0.97)', band: 'rgba(96,200,196,0.30)', line: 'rgba(127,216,208,0.55)', halo: 'rgba(127,216,208,0.10)', title: '#e6f4f4' };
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
        text: `由 ${base} 进化 · 需 武器Lv${need.w}+被动Lv${need.p} · 条件已满足`,
        ready: true,
        oneAway: false,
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
      if (cur >= need.w && partner >= need.p) return { text: `可进化 · ${chain.name} · 条件已满足`, ready: true, oneAway: false };
      if (next >= need.w && partner >= need.p) {
        return { text: `差 1 张 · 进化就绪 · ${chain.name}`, ready: true, oneAway: true };
      }
      // 始终写出目标形态名、所需等级与当前进度：玩家能据此判断这张卡通向什么
      return {
        text: `进化 → ${chain.name} · 武器 ${Math.min(next, need.w)}/${need.w} · ${chain.withName} ${Math.min(partner, need.p)}/${need.p}`,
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
      const names = ranked.slice(0, 2).map((r) => EVO_CHAIN[r.k].name).join(' / ');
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
    if (ch.evolve) {
      const base = (CONFIG.weapons[ch.kind] || {}).name || ch.kind;
      return `由${base}进化·条件已满足`;
    }
    if (syn.evolved) return '已进化·形态质变';
    if (syn.oneAway) {
      const tail = (parts[2] || parts[1] || '').split(' / ')[0].replace(/ 等\d+条$/, '');
      return `差1张·${tail}`;
    }
    if (parts[0] && parts[0].indexOf('进化 → ') === 0) {
      const name = parts[0].slice(6).trim();
      const prog = parts[1] ? parts[1].replace(/^武器\s*/, '').split(' / ')[0] : '';
      return prog ? `进化·${name} ${prog}` : `进化·${name}`;
    }
    const tail = (parts[1] || '').split(' / ')[0].replace(/ 等\d+条$/, '').replace(/^→/, '');
    return tail ? `进化·${tail}` : syn.text;
  }

  _drawCard(ctx, c, ch, appear, i, t, fadeMul = 1) {
    const cat = this._cat(ch);
    const S = this._slots;
    if (S.stacked) {
      this._drawCardStacked(ctx, c, ch, appear, i, t, fadeMul);
      return;
    }
    const oy = (1 - appear) * 18;
    const x = c.x, y = c.y + oy, cw = c.w, chh = c.h;
    const cx = x + cw / 2;
    ctx.save();
    ctx.globalAlpha = appear * fadeMul;
    // 卡底
    const g = ctx.createLinearGradient(0, y, 0, y + chh);
    g.addColorStop(0, cat.bg0);
    g.addColorStop(1, cat.bg1);
    this._round(ctx, x, y, cw, chh, 12);
    ctx.fillStyle = g;
    ctx.fill();
    // 进化卡：外发光
    if (ch.evolve) {
      ctx.save();
      ctx.globalAlpha = appear * fadeMul * (0.14 + 0.06 * Math.sin(t * 3));
      ctx.strokeStyle = cat.line;
      ctx.lineWidth = 12;
      this._round(ctx, x, y, cw, chh, 12);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = cat.line;
    ctx.lineWidth = ch.evolve ? 2 : 1.2;
    this._round(ctx, x, y, cw, chh, 12);
    ctx.stroke();

    // 顶部分类色带
    ctx.save();
    this._round(ctx, x, y, cw, chh, 12);
    ctx.clip();
    ctx.fillStyle = cat.band;
    ctx.fillRect(x, y, cw, S.band);
    ctx.restore();
    const bandBase = y + S.band / 2 + 3;
    fillText(ctx, cat.tag, cx, bandBase, { size: TYPE.tiny, weight: 'bold', color: 'rgba(8,16,20,0.92)', align: 'center' });
    // 稀有度角标（右上）：让"这张卡值不值得拿"一眼可读
    const rar = this._rarity(ch);
    const syn0 = this._synergy(ch);
    fillText(ctx, rar.label, x + cw - 10, bandBase, { size: TYPE.caption, weight: 'bold', color: rar.color, align: 'right' });
    // 进化临门：只留一圈低频呼吸边框；"差 1 张"由下方协同条统一说明，不再角落重复一次
    if (syn0 && syn0.oneAway) {
      ctx.save();
      ctx.globalAlpha = appear * fadeMul * (0.3 + 0.18 * Math.sin(t * 3.2));
      ctx.strokeStyle = 'rgba(142,232,224,0.95)';
      ctx.lineWidth = 1.6;
      this._round(ctx, x + 1, y + 1, cw - 2, chh - 2, 11);
      ctx.stroke();
      ctx.restore();
    }

    // 图标 + 光晕（整数基线，避免小号描述文字在 .5 像素上出现重影）
    const iy = snap(y + S.iconY);
    if (ch.evolve) {
      // 进化卡：图标背后缓慢旋转的金色放射线（定格感）
      ctx.save();
      ctx.translate(cx, iy);
      ctx.rotate(t * 0.5);
      ctx.globalAlpha = appear * fadeMul * 0.42;
      ctx.strokeStyle = '#ffd98e';
      ctx.lineWidth = 1.2;
      for (let r = 0; r < 10; r++) {
        const a = (r / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * S.iconSize * 0.6, Math.sin(a) * S.iconSize * 0.6);
        ctx.lineTo(Math.cos(a) * S.iconSize * 0.82, Math.sin(a) * S.iconSize * 0.82);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle = cat.halo;
    ctx.beginPath();
    ctx.arc(cx, iy, S.iconSize * 0.54, 0, Math.PI * 2);
    ctx.fill();
    // 稀有度边框：普通/稀有/史诗/传说，直接叠在图标外圈
    const rarityImg = {
      传说: 'rarity_legendary', 史诗: 'rarity_epic', 稀有: 'rarity_rare', 普通: 'rarity_common',
    }[rar.label];
    const frame = rarityImg && this.images && this.images.get(rarityImg);
    if (frame) {
      // 框再大就会压到标题基线：窄卡图标 40px、标题仅 24px 余量，框收到 1.1x 才不顶字
      const fs = S.iconSize * (S.tight ? 1.1 : this._compact ? 1.34 : 1.4);
      ctx.save();
      ctx.globalAlpha = appear * fadeMul * (rar.label === '普通' ? 0.7 : 0.92);
      ctx.drawImage(frame, cx - fs / 2, iy - fs / 2, fs, fs);
      ctx.restore();
    }
    const iconKind = ch.icon || (ch.evolve ? 'evolve' : ch.kind);
    this._icon(ctx, iconKind, cx, iy, S.iconSize);
    // 进化承接：右下角叠原武器小徽标，玩家一眼看出从哪件升上来
    if (ch.evolve && ch.icon && ch.icon.indexOf('evo_') === 0) {
      this._lineageBadge(ctx, ch.icon.slice(4), cx, iy, S.iconSize, appear);
    }

    // 标题：统一 alphabetic 基线，跨卡水平对齐；「获得」只是状态词，去掉后不再横向压字
    const titleText = this._cardTitle(ch, S.tight);
    fillText(ctx, titleText, cx, y + S.titleY, {
      size: S.tight ? 14 : TYPE.cardTitle, weight: 'bold', color: cat.title, align: 'center', maxW: cw - S.padX * 2,
    });

    // 描述：左对齐 + 续行同左缘；窄卡换短句，正文不低于 11px、行高不低于 15px
    const desc = this._cardDesc(ch, S.shortCopy);
    const descSize = S.tight ? TYPE.small : (this._compact ? TYPE.small : TYPE.body);
    // wrapLines 不设字体：先按正文字号量宽，否则会沿用标题字号把短句提前折断
    setFont(ctx, descSize);
    const lines = wrapLines(ctx, desc, cw - S.padX * 2, 2);
    drawParagraph(ctx, lines, x + S.padX, y + S.descY, S.descLH, {
      size: descSize,
      color: 'rgba(176,204,210,0.86)',
      maxW: cw - S.padX * 2,
    });

    // 进化协同提示（发售路线图 §0：协同提示）
    const syn = this._synergy(ch);
    if (syn) {
      const synText = this._synText(syn, ch, S.tight);
      const py = y + S.synY;
      ctx.save();
      ctx.globalAlpha = appear * fadeMul * (syn.ready ? 0.95 : 0.72);
      ctx.fillStyle = syn.ready ? 'rgba(60,44,18,0.72)' : 'rgba(10,24,30,0.55)';
      this._round(ctx, x + S.padX, py, cw - S.padX * 2, S.synH, 7);
      ctx.fill();
      if (syn.ready) {
        ctx.strokeStyle = 'rgba(255,214,120,0.55)';
        ctx.lineWidth = 1;
        this._round(ctx, x + S.padX, py, cw - S.padX * 2, S.synH, 7);
        ctx.stroke();
      }
      fillText(ctx, synText, cx, py + S.synH / 2 + 4, {
        size: 11, weight: syn.ready ? 'bold' : '',
        color: syn.ready ? '#ffe0a0' : 'rgba(150,205,210,0.85)',
        align: 'center', maxW: cw - S.padX * 2 - 12,
      });
      ctx.restore();
    }

    // 底部分隔 + 等级
    ctx.strokeStyle = 'rgba(140,180,190,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + S.padX, y + S.dividerY);
    ctx.lineTo(x + cw - S.padX, y + S.dividerY);
    ctx.stroke();
    fillText(ctx, ch.level, cx, y + S.levelY, {
      size: TYPE.small, weight: 'bold',
      color: ch.evolve ? '#ffd98e' : 'rgba(190,214,220,0.82)',
      align: 'center', tabular: true, maxW: cw - S.padX * 2,
    });
    ctx.restore();
  }

  // 竖屏窄机：图标在左、文案在右的三行堆叠卡；
  // 整张卡都在 onTap 的命中矩形里，点图标/留白/协同条都能选中。
  _drawCardStacked(ctx, c, ch, appear, i, t, fadeMul = 1) {
    const S = this._slots;
    const cat = this._cat(ch);
    const oy = (1 - appear) * 18;
    const x = c.x, y = c.y + oy, cw = c.w, chh = c.h;
    const padX = S.padX;
    ctx.save();
    ctx.globalAlpha = appear * fadeMul;
    const g = ctx.createLinearGradient(0, y, 0, y + chh);
    g.addColorStop(0, cat.bg0);
    g.addColorStop(1, cat.bg1);
    this._round(ctx, x, y, cw, chh, 12);
    ctx.fillStyle = g;
    ctx.fill();
    if (ch.evolve) {
      ctx.save();
      ctx.globalAlpha = appear * fadeMul * (0.14 + 0.06 * Math.sin(t * 3));
      ctx.strokeStyle = cat.line;
      ctx.lineWidth = 12;
      this._round(ctx, x, y, cw, chh, 12);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = cat.line;
    ctx.lineWidth = ch.evolve ? 2 : 1.2;
    this._round(ctx, x, y, cw, chh, 12);
    ctx.stroke();

    // 顶部分类色带：标签靠左、稀有度靠右，中间留白给窄机
    ctx.save();
    this._round(ctx, x, y, cw, chh, 12);
    ctx.clip();
    ctx.fillStyle = cat.band;
    ctx.fillRect(x, y, cw, S.band);
    ctx.restore();
    const bandBase = y + S.band / 2 + 3;
    fillText(ctx, cat.tag, x + padX, bandBase, {
      size: TYPE.tiny, weight: 'bold', color: 'rgba(8,16,20,0.92)',
    });
    const rar = this._rarity(ch);
    const syn0 = this._synergy(ch);
    fillText(ctx, rar.label, x + cw - padX, bandBase, {
      size: TYPE.caption, weight: 'bold', color: rar.color, align: 'right',
    });
    if (syn0 && syn0.oneAway) {
      ctx.save();
      ctx.globalAlpha = appear * fadeMul * (0.3 + 0.18 * Math.sin(t * 3.2));
      ctx.strokeStyle = 'rgba(142,232,224,0.95)';
      ctx.lineWidth = 1.6;
      this._round(ctx, x + 1, y + 1, cw - 2, chh - 2, 11);
      ctx.stroke();
      ctx.restore();
    }

    // 左侧图标（含稀有度外框与进化放射线），纵向在色带以下居中
    const iconCX = x + padX + S.iconSize / 2;
    const iconCY = y + S.band + (chh - S.band) / 2;
    if (ch.evolve) {
      ctx.save();
      ctx.translate(iconCX, iconCY);
      ctx.rotate(t * 0.5);
      ctx.globalAlpha = appear * fadeMul * 0.42;
      ctx.strokeStyle = '#ffd98e';
      ctx.lineWidth = 1.2;
      for (let r = 0; r < 10; r++) {
        const a = (r / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * S.iconSize * 0.6, Math.sin(a) * S.iconSize * 0.6);
        ctx.lineTo(Math.cos(a) * S.iconSize * 0.82, Math.sin(a) * S.iconSize * 0.82);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle = cat.halo;
    ctx.beginPath();
    ctx.arc(iconCX, iconCY, S.iconSize * 0.54, 0, Math.PI * 2);
    ctx.fill();
    const rarityImg = {
      传说: 'rarity_legendary', 史诗: 'rarity_epic', 稀有: 'rarity_rare', 普通: 'rarity_common',
    }[rar.label];
    const frame = rarityImg && this.images && this.images.get(rarityImg);
    if (frame) {
      const fs = S.iconSize * 1.35;
      ctx.save();
      ctx.globalAlpha = appear * fadeMul * (rar.label === '普通' ? 0.7 : 0.92);
      ctx.drawImage(frame, iconCX - fs / 2, iconCY - fs / 2, fs, fs);
      ctx.restore();
    }
    const iconKind = ch.icon || (ch.evolve ? 'evolve' : ch.kind);
    this._icon(ctx, iconKind, iconCX, iconCY, S.iconSize);
    if (ch.evolve && ch.icon && ch.icon.indexOf('evo_') === 0) {
      this._lineageBadge(ctx, ch.icon.slice(4), iconCX, iconCY, S.iconSize, appear);
    }

    // 右侧文案：标题和等级同一基线，等级先量宽，标题让位
    const tx = x + padX + S.iconSize + S.textGap;
    const textW = x + cw - padX - tx;
    const levelColor = ch.evolve ? '#ffd98e' : 'rgba(190,214,220,0.82)';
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
      size: TYPE.body, color: 'rgba(176,204,210,0.86)', maxW: textW,
    });
    const syn = this._synergy(ch);
    if (syn) {
      const py = y + S.synY;
      ctx.save();
      ctx.globalAlpha = appear * fadeMul * (syn.ready ? 0.95 : 0.72);
      ctx.fillStyle = syn.ready ? 'rgba(60,44,18,0.72)' : 'rgba(10,24,30,0.55)';
      this._round(ctx, tx, py, textW, S.synH, 7);
      ctx.fill();
      if (syn.ready) {
        ctx.strokeStyle = 'rgba(255,214,120,0.55)';
        ctx.lineWidth = 1;
        this._round(ctx, tx, py, textW, S.synH, 7);
        ctx.stroke();
      }
      fillText(ctx, this._synText(syn, ch, true), tx + textW / 2, py + S.synH / 2 + 4, {
        size: 11, weight: syn.ready ? 'bold' : '',
        color: syn.ready ? '#ffe0a0' : 'rgba(150,205,210,0.85)',
        align: 'center', maxW: textW - 12,
      });
      ctx.restore();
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
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, w, h);
    ctx.fillRect(0, 0, w, h);
    // 中心提亮，把视线拉到卡片上
    const bg = ctx.createRadialGradient(w / 2, h * 0.5, 40, w / 2, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, T.accentA(0.10));
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const hd = this._header;
    const titleBase = hd.y + (this._compact ? 32 : 40);
    const subBase = titleBase + (this._compact ? 18 : 20);
    const chipY = subBase + (this._compact ? 10 : 14);

    // 标题块固定在卡片上方：卡片起点 = 标题块底部 + 间距，副标题不会被压住
    fillText(ctx, 'T I D E   G A T E', w / 2, hd.y + (this._compact ? 9 : 10), {
      size: TYPE.tiny, weight: 'bold', color: T.accentA(0.66), align: 'center',
    });
    fillText(ctx, this.playerId === null ? '潮 流 闸 口' : `P${this.playerId + 1} · 潮 流 闸 口`, w / 2, titleBase, {
      size: TYPE.title, weight: 'bold', color: T.ink, align: 'center',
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
      size: TYPE.body, color: this.hint ? T.accentA(0.92) : ((wFull || pFull) ? T.accentA(0.82) : T.dim),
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
          ctx.fillStyle = T.row;
          ctx.fillRect(bx, by, chipW, chipH);
          ctx.strokeStyle = lv >= 5 ? T.accentA(0.5) : 'rgba(127,216,208,0.3)';
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, chipW - 1, chipH - 1);
          fillText(ctx, `${glyph}${lv}`, bx + chipW / 2, by + 13, {
            size: TYPE.tiny, weight: 'bold', align: 'center', tabular: true, maxW: chipW - 4,
            color: lv >= 5 ? T.hi : 'rgba(212,236,240,0.92)',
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
        ctx.globalAlpha = closeK * 0.66;
        ctx.fillStyle = 'rgba(6,14,18,0.72)';
        this._round(ctx, c.x, c.y + oy, c.w, c.h, 12);
        ctx.fill();
        ctx.globalAlpha = closeK;
        ctx.strokeStyle = '#ffe6ac';
        ctx.lineWidth = 2;
        this._round(ctx, c.x, c.y + oy + 1, c.w, c.h - 2, 12);
        ctx.stroke();
        fillText(ctx, '已 选', c.x + c.w / 2, c.y + oy + c.h / 2 + 5, {
          size: TYPE.subtitle, weight: 'bold', color: '#ffe6ac', align: 'center',
        });
        ctx.restore();
      }
      // 最后点下的卡：关闭淡出时再叠一层暖色 + 粗描边 + 外发光
      if (this._closing > 0 && this._picked === i) {
        const c = this.cards[i];
        const oy = (1 - appear) * 18;
        ctx.save();
        ctx.globalAlpha = closeK * 0.9;
        ctx.fillStyle = 'rgba(255,230,172,0.16)';
        this._round(ctx, c.x, c.y + oy, c.w, c.h, 12);
        ctx.fill();
        ctx.globalAlpha = closeK;
        ctx.strokeStyle = '#ffe6ac';
        ctx.lineWidth = 3;
        this._round(ctx, c.x, c.y + oy, c.w, c.h, 12);
        ctx.stroke();
        ctx.globalAlpha = closeK * 0.32;
        ctx.lineWidth = 8;
        this._round(ctx, c.x, c.y + oy, c.w, c.h, 12);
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
    ctx.fillStyle = usable ? T.panelHi : T.row;
    this._round(ctx, rb.x, rb.y, rb.w, rb.h, 9);
    ctx.fill();
    ctx.strokeStyle = usable ? T.accentA(0.7) : T.lineA(0.32);
    ctx.lineWidth = usable ? 1.4 : 1;
    this._round(ctx, rb.x, rb.y, rb.w, rb.h, 9);
    ctx.stroke();
    fillText(ctx, label, rb.x + rb.w / 2, rb.y + rb.h / 2 + 4, {
      size: TYPE.label, weight: 'bold', color: usable ? T.ink : T.faint, align: 'center',
    });
    ctx.restore();

    // 重抽不可用时的点击回执：按钮下方一行暖红小字，1.8s 后自动消失
    if (this.notice) {
      fillText(ctx, this.notice, rb.x + rb.w / 2, rb.y + rb.h + 14, {
        size: TYPE.tiny, color: T.dangerA(0.92), align: 'center',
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
    ctx.strokeStyle = 'rgba(255,215,140,0.78)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx - r - 5.5, by - r * 0.55);
    ctx.lineTo(bx - r - 1.5, by);
    ctx.lineTo(bx - r - 5.5, by + r * 0.55);
    ctx.stroke();
    // 原武器徽标
    ctx.fillStyle = 'rgba(8,18,22,0.94)';
    ctx.beginPath();
    ctx.arc(bx, by, r + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,140,0.92)';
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

  _icon(ctx, kind, x, y, size = 42) {
    const img = this.images && this.images.get(kind);
    const s = size;
    if (img) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, x - s / 2, y - s / 2 - 2, s, s);
      ctx.restore();
      return;
    }
    // 进化图未就绪：先用原武器图标/矢量兜底，避免卡面出现空光圈
    if (kind.indexOf('evo_') === 0) {
      this._icon(ctx, kind.slice(4), x, y, size);
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 42, s / 42);
    ctx.strokeStyle = '#cfe6ea';
    ctx.fillStyle = '#cfe6ea';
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
    } else if (kind === 'anchor') {
      ctx.beginPath();
      ctx.arc(0, 2, 10, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(0, 2);
      ctx.stroke();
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
    } else if (kind === 'harpoon') {
      // 鱼叉：杆 + 倒钩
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
