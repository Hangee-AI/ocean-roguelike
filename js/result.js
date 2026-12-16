// 撤离结算（§3：结算分数/晒构筑 → 永久成长）
// 只负责展示与命中：分数、遗物、构筑由 game 传入；落库/复活由 game 决定
import { Career } from './career.js';
import { CONFIG } from './config.js';
import { RETIRED_WEAPONS } from './codexdata.js';
import { theme, themeRadius } from './theme.js';
import { MOTION, E1, drawPanel, drawCard, drawButton, drawTag, drawBar, drawDivider } from './ui.js';

// 主题色：按当前主题实时解析（设置里切主题后无需重建页面）
const T = new Proxy({}, { get: (_, key) => theme()[key] });

// 小号 UI 文字吸附整像素：坐标带 .5/.56 小数时，12px 级非加粗文字会被抗锯齿
// 拆成两层错位边缘（实机看像重影）。这里统一在绘制时取整，不改布局与字号。
function _snapText(ctx, text, x, y, maxW) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  if (maxW === undefined) ctx.fillText(text, sx, sy);
  else ctx.fillText(text, sx, sy, maxW);
}

function _mkCanvas(w, h) {
  let c = null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) { /* ignore */ }
  if (!c && typeof document !== 'undefined') c = document.createElement('canvas');
  if (!c) return null;
  c.width = Math.max(1, Math.floor(w));
  c.height = Math.max(1, Math.floor(h));
  return c;
}

// 图标单色材质：彩色素材浸成同一档灰绿，只留明暗（美术宪法 §5）
const _ICON_CACHE = new WeakMap();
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
  g.globalAlpha = 0.82;
  g.fillStyle = color;
  g.fillRect(0, 0, cw, ch);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  if (m.size > 32) m.clear();
  m.set(key, c);
  return c;
}


// 构筑展示顺序与缩写（15 武器 + 9 被动）
const BUILD_LABEL = [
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

// 结算「最佳武器」显示名：武器优先，没有武器时回退被动。
// 旧档遗留的退役 id 走 CONFIG.weapons 兜底，不报错、不空白。
const WEAPON_NAME = {
  broadside: '舷炮', sail: '风帆', lightning: '引雷桅',
  lantern: '灯笼', dolphin: '鲸群', whirlpool: '唤潮螺', charge: '冲角',
  frost: '寒潮', tentacle: '触须', mine: '水雷', beacon: '灯塔',
  ballista: '巨弩', whalesong: '鲸歌',
  trawl: '拖网', depthcharge: '深弹', whaleoil: '喷筒',
};
const PASSIVE_NAME = {
  compass: '罗盘', ram: '撞角强化', net: '渔网', school: '群游', tide: '潮汐',
  keel: '龙骨', loader: '装填', draught: '吃水线',
  ember: '余烬引线', undertow: '暗流锚', barnacle: '藤壶敷甲',
};

export class Result {
  constructor(w, h, images) {
    this.w = w;
    this.h = h;
    this.images = images; // 生成图标（撤离灯塔）
    this.active = false;
    this.stats = null;
    this.time = 0;
    this.shownScore = 0;   // 分数滚动（结算手感）
    this.grade = 'C';
    this.gradeK = 0;       // 评级盖章动画
    this.buttons = [];
    this.notice = '';          // 结算页临时提示（禁用按钮/分享失败的即时反馈）
    this._noticeT = 0;
    this._noticeAge = 0;
    this.newBest = false;      // 本局刷新个人最高分
    this.newBestKills = false;
    this.newBestTime = false;
    this.codexNew = 0;         // 本局新增的图鉴解锁条数（路线图 §3 图鉴页）
    this._delta = null;        // 与历史最佳的差值（仅单人）
    this._mvp = -1;            // 双人击杀最高者（并列/0 杀不给）
    this._hasPrev = false;
    this._dailyHit = null;     // “今日目标”领取热区（只有可领取时存在）
    this._layout();
  }

  // 下一评级门槛（§3 结算分数）：给玩家一个短期目标；S 级不再提示
  _gradeGoal(s) {
    if (!s || s.pvp) return null;
    const score = s.score || 0;
    if (score < 1800) return { grade: 'B', need: 1800 - score };
    if (score < 3200) return { grade: 'A', need: 3200 - score };
    if (score < 4800) return { grade: 'S', need: 4800 - score };
    return null;
  }

  // 航海评级：按分数分档（文档未给评级，按 §3 结算分数与既有计分权重推定 S/A/B/C）
  _gradeOf(s) {
    if (s.pvp) return s.pvp.winner === 0 ? 'S' : s.pvp.winner === 1 ? 'B' : 'C';
    const score = s.score || 0;
    if (score >= 4800) return 'S';
    if (score >= 3200) return 'A';
    if (score >= 1800) return 'B';
    return 'C';
  }

  // 底部安全区：按钮自底部锚定，避免被 iPhone 横屏 Home Indicator 压住
  _safeBottom() {
    try {
      const forced = globalThis.__SAFE_AREA;
      if (forced && typeof forced.bottom === 'number') {
        return Math.max(0, Math.min(Math.round(forced.bottom), Math.round(this.h * 0.18)));
      }
      const info = tt.getSystemInfoSync();
      const sa = info && info.safeArea;
      if (sa && typeof sa.bottom === 'number' && info.screenHeight) {
        const v = Math.round(info.screenHeight - sa.bottom);
        return Math.max(0, Math.min(v, Math.round(this.h * 0.18)));
      }
    } catch (e) { /* ignore */ }
    return 0;
  }

  _layout() {
    const w = this.w, h = this.h;
    const sb = this._safeBottom();
    const coop = !!(this.stats && this.stats.players);
    // 短屏（h < 430）压缩布局：《发售路线图》§4 机型适配（逻辑分辨率固定、按机型降档）
    // 按钮改为自底部锚定，保证 360 高度下主操作与分享入口都不出界。
    const compact = h < 430;
    const bw = compact ? 132 : (w < 360 ? 140 : 152), bh = compact ? 36 : 44, gap = compact ? 12 : (w < 360 ? 12 : 16);
    const x0 = (w - (bw * 2 + gap)) / 2;
    const adH = compact ? 26 : 34;
    const adW = compact ? 150 : 176;
    const adGap = compact ? 10 : 12;
    // 广告未配置 / 已翻倍：整块不建按钮，避免灰按钮和“广告未配置”占用视线
    const adsOk = !!(this.stats && this.stats.adAvailable);
    const doubled = !!(this.stats && this.stats.doubled);
    const adsVisible = adsOk && !doubled;
    let adY, mainY;
    if (compact) {
      mainY = h - 64 - sb;
      adY = mainY - adH - 6;
    } else {
      // 常规屏：整体上提 12px，给底部「分享/录屏」与种子行留出安全边距
      adY = h * 0.5 + (coop ? 126 : 130);
      // 广告行不可见时，主按钮直接补上这块空间，不留空洞
      mainY = adsVisible ? adY + adH + 10 : adY;
    }
    this._adY = adY;
    this._adH = adH;
    this.buttons = [];
    // 广告行：复活（仅沉船）/ 遗物翻倍（§10）
    const canRevive = !!(this.stats && this.stats.canRevive);
    if (adsVisible) {
      if (canRevive) {
        const rx = w / 2 - adW - adGap / 2;
        this.buttons.push({ id: 'revive', label: '借风复活', x: rx, y: adY, w: adW, h: adH, ad: true });
        this.buttons.push({ id: 'double', label: '遗物翻倍', x: rx + adW + adGap, y: adY, w: adW, h: adH, ad: true });
      } else {
        this.buttons.push({ id: 'double', label: '借风 · 遗物翻倍', x: w / 2 - 110, y: adY, w: 220, h: adH, ad: true });
      }
    }
    const online = !!(this.stats && this.stats.online);
    const canRematch = online && !!(this.stats && this.stats.canRematch);
    const againLabel = (this.stats && this.stats.againLabel)
      ? this.stats.againLabel
      : (!online ? '再闯一潮' : canRematch ? '同房重开' : '等待房主重开');
    // 三层终局：可选下潜时主行扩成三列（终局主动作 + 再闯 + 回港），沿用同一按钮样式
    const egNext = !!(this.stats && this.stats.endgame && this.stats.endgame.next);
    const cols = egNext ? 3 : 2;
    const bwUse = egNext ? Math.floor((Math.min(w - 16, 470) - gap * 2) / 3) : bw;
    const xStart = egNext ? (w - (bwUse * cols + gap * (cols - 1))) / 2 : x0;
    let bx = xStart;
    if (egNext) {
      const nl = this.stats.endgame.next;
      this.buttons.push({
        id: 'endgame', label: nl.btnLabel || '继续下潜', x: bx, y: mainY, w: bwUse, h: bh, primary: true,
      });
      bx += bwUse + gap;
    }
    // 主次分明：有终局下潜时把主行动让给下潜；否则再闯一潮实心主行动
    this.buttons.push({
      id: 'again', label: againLabel, x: bx, y: mainY, w: bwUse, h: bh,
      primary: !egNext, secondary: egNext, disabled: online && !canRematch,
    });
    bx += bwUse + gap;
    // 世界航次：结算页已给出“下一步”，按钮直接写回海图，而不是含糊的“收帆回港”
    const menuLabel = egNext
      ? (this.stats && this.stats.nextStep ? '回海图' : '收帆回港')
      : (this.stats && this.stats.nextStep ? '回海图 · 下一步' : '收帆回港');
    this.buttons.push({ id: 'menu', label: menuLabel, x: bx, y: mainY, w: bwUse, h: bh, secondary: true });

    // 失败入口：分享战绩 / 分享刚录下的高光（能力缺失时对应按钮不出现）
    // 分享战绩/录屏：单人局胜负都可晒构筑（路线图 §3「结算分数/晒构筑」）
    const shareable = !online && !(this.stats && this.stats.players);
    if (shareable) {
      const extras = [];
      if (this.stats && this.stats.canShare) extras.push({ id: 'share', label: '留下航记' });
      if (this.stats && this.stats.canRecord) extras.push({ id: 'record', label: '录下这一潮' });
      // 分享/录屏降为文字按钮，不再与主行动抢按钮高度
      const ew = compact ? 84 : 92, eg = compact ? 18 : 24, eh = compact ? 22 : 26;
      const total = extras.length * ew + Math.max(0, extras.length - 1) * eg;
      const ey = compact ? h - 26 - sb : mainY + bh + 14;
      const ex = (w - total) / 2;
      extras.forEach((b, i) => this.buttons.push({
        id: b.id, label: b.label, x: ex + i * (ew + eg), y: ey, w: ew, h: eh, mini: true, text: true,
      }));
    }
  }

  open(stats) {
    // 空数据保护：结算数据未就绪时直接关闭，避免构造/进局阶段抛错
    if (!stats) { this.close(); return; }
    this.active = true;
    this.stats = stats;
    this.time = 0;
    this.notice = '';
    this._noticeT = 0;
    this._noticeAge = 0;
    this._noticeQuiet = false;
    this.shownScore = 0;
    this.grade = this._gradeOf(stats);
    this.gradeK = 0;
    // 图鉴解锁：把本局持有过的武器/被动与进化形态写入生涯档（只扩展字段，不动结算落库）
    const seenW = {};
    const seenE = [];
    if (stats.players) {
      for (const p of stats.players) {
        for (const id of Object.keys(p.weapons || {})) if ((p.weapons[id] | 0) > 0) seenW[id] = 1;
        for (const n of p.evoNames || []) if (n) seenE.push(n);
      }
    } else {
      for (const id of Object.keys(stats.weapons || {})) if ((stats.weapons[id] | 0) > 0) seenW[id] = 1;
      for (const n of stats.evoNames || []) if (n) seenE.push(n);
    }
    const added = {};
    this.codexNew = Career.markSeen(seenW, seenE, added);
    // 解锁名称：只展示武器/被动全名与进化名，最多两项，超出用“等 N 项”
    this._codexNames = [];
    for (const id of added.weapons || []) {
      const nm = (CONFIG.weapons[id] || {}).name;
      if (nm) this._codexNames.push(nm);
    }
    for (const n of added.evolutions || []) this._codexNames.push(n);
    // 新纪录判定：读的是本局落库前的生涯数据（Career.record 在离开结算时才写）
    const c = Career.load();
    // 双人团队合计（§9.2）：副标题改为团队战果，避免只看到两张个人行
    this._teamLine = '';
    if (stats.players) {
      const n = stats.players.length;
      const kills = stats.players.reduce((a, p) => a + (p.kills || 0), 0);
      const lv = stats.players.reduce((a, p) => a + (p.level || 0), 0);
      const alive = stats.players.filter((p) => !p.wreck).length;
      let tb = null;
      for (const p of stats.players) {
        const b = this._bestWeapon(p.weapons);
        if (b && (!tb || b.lv > tb.lv)) tb = b;
      }
      this._teamLine = `团队击杀 ${kills} · 合计 Lv ${lv} · ${alive}/${n} 幸存${tb ? ` · 最佳 ${tb.name} ${tb.lv}` : ''}`;
    }
    // 首次撤离：旧档 0 胜时给一个里程碑文案（不影响落库）
    // 终局第 2/3 层是独立记录：最高分/杀/时长与自身档案比，不覆盖普通局纪录
    const egScope = stats.endgame && stats.endgame.layer >= 2 ? stats.endgame : null;
    const prevBest = egScope ? (egScope.best || {}) : c;
    this._firstWin = !egScope && !!(stats.win && !stats.players && !stats.online && c.wins === 0);
    this._hasPrev = egScope
      ? (egScope.priorRuns | 0) > 0
      : (c.runs > 0 && !stats.players && !stats.online);
    this.newBest = this._hasPrev && (stats.score || 0) > (prevBest.bestScore || 0);
    this.newBestKills = this._hasPrev && (stats.kills || 0) > (prevBest.bestKills || 0);
    this.newBestTime = this._hasPrev && (stats.time || 0) > (prevBest.bestTime || 0);
    this.newBestCombo = !egScope && this._hasPrev && (stats.comboBest || 0) > (c.bestCombo || 0);
    this.newBestDps = !egScope && this._hasPrev && (stats.dpsPeak || 0) > (c.bestDps || 0);
    this._delta = this._hasPrev ? {
      score: (stats.score || 0) - (prevBest.bestScore || 0),
      kills: (stats.kills || 0) - (prevBest.bestKills || 0),
      time: (stats.time || 0) - (prevBest.bestTime || 0),
    } : null;
    // 双人 MVP：击杀独高者；并列或 0 杀不评（避免强行分高下，符合 §9.2 合作基调）
    this._mvp = -1;
    if (stats.players && stats.players.length > 1) {
      let bi = -1, bk = -1, tie = false;
      stats.players.forEach((p, i) => {
        const k = p.kills || 0;
        if (k > bk) { bk = k; bi = i; tie = false; } else if (k === bk) tie = true;
      });
      if (!tie && bk > 0) this._mvp = bi;
    }
    this._highlight = this._buildHighlight(stats);
    this._layout();
  }

  // 最高等级武器（武器优先；没有武器时回退被动），供单人高光与双人团队行复用
  _bestWeapon(wv) {
    let best = null;
    for (const id of Object.keys(wv || {})) {
      const lv = wv[id] | 0;
      if (lv <= 0) continue;
      // 被动走下面的回退循环；退役武器不在名单里时用 config 显示名兜底
      if (!WEAPON_NAME[id] && PASSIVE_NAME[id]) continue;
      const name = WEAPON_NAME[id] || (CONFIG.weapons[id] || {}).name || (RETIRED_WEAPONS[id] || {}).name || id;
      if (!best || lv > best.lv) best = { name, lv };
    }
    if (!best) {
      for (const id of Object.keys(PASSIVE_NAME)) {
        const lv = (wv || {})[id] | 0;
        if (lv > 0 && (!best || lv > best.lv)) best = { name: PASSIVE_NAME[id], lv };
      }
    }
    return best;
  }

  // 本局高光：最佳武器 + 2 条最能代表这局的战绩（只用 stats 既有字段，不向玩法层要新数据）
  _buildHighlight(s) {
    if (!s || s.players || s.pvp || s.online) return null;
    const wv = s.weapons || {};
    const best = this._bestWeapon(wv);
    const tags = [];
    if ((s.comboBest || 0) >= 5) tags.push(`最高连杀 ×${s.comboBest}`);
    const luckN = ((s.luck && s.luck.legendary) || 0) + ((s.luck && s.luck.epicChest) || 0);
    if (luckN > 0) tags.push(`本局好运 ×${luckN}`);
    if (s.bossRelics > 0) tags.push('斩杀巨兽');
    const full = Object.keys(WEAPON_NAME).filter((id) => (wv[id] | 0) >= 5).length;
    if (full > 0) tags.push(`满级武器 ${full}`);
    const time = s.time || 0;
    if (time >= 20) tags.push(`每分钟击杀 ${Math.round((s.kills || 0) / (time / 60))}`);
    if ((s.evoNames || []).length > 0) tags.push(`进化 ${s.evoNames.length}`);
    if (!best && !tags.length) return null;
    return { best, tags: tags.slice(0, 3) };
  }

  // 翻倍成功后局部刷新（不重开面板，保留计时与动画）
  refresh(stats) {
    this.stats = stats;
    this._highlight = this._buildHighlight(stats);
    this._layout();
  }

  close() {
    this.active = false;
    this.stats = null;
    this.notice = '';
    this._noticeT = 0;
    this._noticeAge = 0;
    this._noticeQuiet = false;
    this._dailyHit = null;
  }

  // 临时提示：替代遗物行的位置显示，不新增一行挤压短屏按钮布局
  // quiet=true 用于“首通/图纸/线索”这类长信息：只做一行细字，不抢标题焦点
  flashNotice(text, dur = 2.2, quiet = false) {
    this.notice = text || '';
    this._noticeT = this.notice ? dur : 0;
    this._noticeAge = 0;
    this._noticeQuiet = !!quiet && !!this.notice;
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;
    this._noticeAge += dt;
    if (this._noticeT > 0) {
      this._noticeT = Math.max(0, this._noticeT - dt);
      if (this._noticeT === 0) this.notice = '';
    }
    // 分数 0.9 秒滚到目标；评级盖章在 0.45 秒后弹出
    if (this.stats) {
      const target = this.stats.score || 0;
      this.shownScore += (target - this.shownScore) * Math.min(1, dt * 5.2);
      if (Math.abs(target - this.shownScore) < 1) this.shownScore = target;
    }
    this.gradeK = Math.max(0, Math.min(1, (this.time - 0.45) / 0.28));
  }

  onTap(x, y) {
    if (!this.active) return null;
    // 今日目标领取热区优先：它在遗物行上，不与底部按钮重叠
    const dh = this._dailyHit;
    if (dh && x >= dh.x && x <= dh.x + dh.w && y >= dh.y && y <= dh.y + dh.h) return 'daily-claim';
    for (const b of this.buttons) {
      // 手机热区补足到 44：广告行向上扩、分享行向下扩、主按钮上下各补 2px，
      // 三排之间仍保留 2~6px 间隔，不会互相抢点击。
      let t = b.y, bb = b.y + b.h;
      if (b.ad) t -= Math.max(0, (44 - b.h) / 2);
      else if (b.mini) bb += Math.max(0, (44 - b.h) / 2);
      else {
        const p = Math.max(0, (44 - b.h) / 2);
        t -= p; bb += p;
      }
      if (x >= b.x && x <= b.x + b.w && y >= t && y <= bb) {
        // 禁用按钮也要给出可区分的返回值：交给 game 提示原因，避免“点了没反应”
        if (b.disabled) {
          if (b.ad) return 'disabled-ad';
          if (b.id === 'again') return 'disabled-again';
          return 'disabled';
        }
        return b.id;
      }
    }
    return null;
  }

  render(ctx) {
    const T = theme();
    if (!this.active || !this.stats) return;
    this._dailyHit = null;
    const s = this.stats;
    const w = this.w, h = this.h;
    const t = this.time;
    const appear = MOTION.easeOut(t / MOTION.panel);
    const coop = !!s.players;
    // 短屏压缩（《发售路线图》§4 机型适配）：h < 430 收紧纵向节奏，h < 392 构筑改单行文本
    const compact = h < 430;
    const tiny = h < 392;
    // “下一步”放在页面上缘需要给标题留出空间；失败死因卡占住顶部时不叠放，改在下方显示
    const b1 = s.b1 || null;
    const hasCauseCard = !s.win && !s.players && !!s.tip;
    const showNextTop = !!s.nextStep && !b1 && h >= 540 && !hasCauseCard;
    const showB1Top = !!b1 && h >= 540 && !hasCauseCard && w >= 480;
    // 胜利页把顶部题记整体下移，留出安全边距并提到正文档字号
    const wideWin = !compact && !s.players && s.win;
    // 三层终局：结算页分层标识 + 可选的下一层入口（沿用现有卡片/按钮样式）
    const eg = s.endgame || null;
    const egNext = !!(eg && eg.next);
    const egTop = !!(eg && h >= 540 && !hasCauseCard && !s.nextStep && (egNext || eg.layer >= 2));
    const egInline = !!(eg && !egTop && (egNext || eg.preserved || eg.loot));

    ctx.save();
    // 战斗层压暗：结算页文字正后方不再透出船体/鱼群。
    // 深色主题再加一层中央阅读带，主体元素落到 95% 遮盖；浅色主题本身已接近实底。
    ctx.globalAlpha = appear;
    ctx.fillStyle = E1.darkA(0.93);
    ctx.fillRect(0, 0, w, h);
    // E1：单一扁平层级，不做放射光/渐变面；胜败只靠标题与一枚铜绿/危险色细边区分
    ctx.fillStyle = s.win ? E1.accentA(0.55) : E1.dangerA(0.55);
    ctx.fillRect(w / 2 - 28, h * 0.5 - (compact ? 128 : 140), 56, 2);

    // 结算叙事：页面上缘的「航海记」题记，绑定本局海图与死因。
    // 独立于中部的复盘行 / 死因卡，避免两套文案互相覆盖。
    if (!b1 && s.narrative && s.narrative.text) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (compact && hasCauseCard) {
        // 短屏失败：死因卡与标题之间只剩一行高度，收成单行题记
        ctx.globalAlpha = appear * 0.78;
        ctx.fillStyle = 'rgba(222,194,184,0.9)';
        ctx.font = `11px ${T.font}`;
        const one = `${s.narrative.map || ''} · ${s.narrative.text}`;
        _snapText(ctx, this._clipText(ctx, one, w - 24), w / 2, h * 0.5 - 65);
      } else {
        // 胜利页整体下移；失败保留死因卡下方的位置
        const ny = wideWin ? 48 : (compact ? 14 : (hasCauseCard ? 112 : 40));
        ctx.globalAlpha = appear;
        ctx.fillStyle = wideWin ? T.accent : T.sub;
        ctx.font = `bold ${wideWin ? 12 : 11}px ${T.font}`;
        _snapText(ctx, `航 海 记 · ${s.narrative.map || ''}`, w / 2, ny);
        ctx.fillStyle = wideWin ? T.inkSoft : (s.win ? T.inkSoft : 'rgba(222,194,184,0.9)');
        ctx.font = `${wideWin ? 13 : 11}px ${T.font}`;
        _snapText(ctx, this._clipText(ctx, s.narrative.text, w - 64), w / 2, ny + (wideWin ? 21 : 16));
      }
      ctx.restore();
    }

    // 下一步（世界航次）：哪片海亮了、图纸下次启航怎么生效——不是只给分数。
    // 高屏放在页面上缘；短屏空间不够，改在下方高光行单独一行显示（见下）。
    if (showNextTop && !egTop) {
      const ns = s.nextStep;
      const cardW = Math.min(w - 120, 640);
      // 窄竖屏放不下“图纸效果”长句：只留标题，细节交给下方「本局收获」细字
      const showBody = !!ns.short && cardW >= 360;
      const cardH = showBody ? 40 : 34;
      const cardX = w / 2 - cardW / 2;
      const cardY = 84;
      ctx.save();
      ctx.globalAlpha = appear * 0.92;
      drawCard(ctx, cardX, cardY, cardW, cardH, { active: true });
      ctx.fillStyle = E1.accent;
      ctx.fillRect(cardX + 1, cardY + 7, 2, cardH - 14);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = appear;
      ctx.fillStyle = T.accent;
      ctx.font = `bold 13px ${T.font}`;
      _snapText(ctx, this._clipText(ctx, ns.title, cardW - 28), w / 2, cardY + (showBody ? 13 : 17));
      if (showBody) {
        ctx.globalAlpha = appear;
        ctx.fillStyle = T.inkSoft;
        ctx.font = `12px ${T.font}`;
        _snapText(ctx, this._clipText(ctx, ns.short, cardW - 28), w / 2, cardY + 28);
      }
      ctx.restore();
    }

    // P18-B1：海王试炼 / 每日潮汐 的模式信息卡（独立结算说明）
    if (showB1Top) {
      const cardW = Math.min(w - 120, 640);
      const showBody = !!b1.short && cardW >= 360;
      const cardH = showBody ? 40 : 34;
      const cardX = w / 2 - cardW / 2;
      const cardY = 84;
      ctx.save();
      ctx.globalAlpha = appear * 0.92;
      drawCard(ctx, cardX, cardY, cardW, cardH, { active: true });
      ctx.fillStyle = E1.accent;
      ctx.fillRect(cardX + 1, cardY + 7, 2, cardH - 14);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = appear;
      ctx.fillStyle = T.accent;
      ctx.font = `bold 13px ${T.font}`;
      _snapText(ctx, this._clipText(ctx, b1.title, cardW - 28), w / 2, cardY + (showBody ? 13 : 17));
      if (showBody) {
        ctx.globalAlpha = appear;
        ctx.fillStyle = T.inkSoft;
        ctx.font = `12px ${T.font}`;
        _snapText(ctx, this._clipText(ctx, b1.short, cardW - 28), w / 2, cardY + 28);
      }
      ctx.restore();
    }

    // 三层终局卡片：顶栏给出当前层与可选加码的代价/回报（读得清再决定）
    if (egTop) {
      const cardW = Math.min(w - 40, 640);
      const cardH = egNext ? 58 : 40;
      const cardX = w / 2 - cardW / 2;
      const cardY = 76;
      ctx.save();
      ctx.globalAlpha = appear * 0.94;
      drawCard(ctx, cardX, cardY, cardW, cardH, { active: egNext });
      ctx.fillStyle = E1.accent;
      ctx.fillRect(cardX + 1, cardY + 7, 2, cardH - 14);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = appear;
      ctx.fillStyle = T.accent;
      ctx.font = `bold 12px ${T.font}`;
      const head = egNext
        ? `终局 · ${eg.full} → ${eg.next.name}`
        : `终局 · ${eg.full}${eg.clear ? ' · 已渡' : ' · 止步'}`;
      _snapText(ctx, this._clipText(ctx, head, cardW - 28), w / 2, cardY + 14);
      if (egNext) {
        const fs = w < 380 ? 10 : 11;
        ctx.fillStyle = T.inkSoft;
        ctx.font = `${fs}px ${T.font}`;
        _snapText(ctx, this._clipText(ctx, `代价：${eg.next.cost}`, cardW - 28), w / 2, cardY + 31);
        ctx.fillStyle = T.accent;
        ctx.font = `bold ${fs}px ${T.font}`;
        _snapText(ctx, this._clipText(ctx, `回报：${eg.next.reward}`, cardW - 28), w / 2, cardY + 46);
      } else {
        ctx.fillStyle = T.inkSoft;
        ctx.font = `11px ${T.font}`;
        const note = [eg.preserved, eg.loot].filter(Boolean).join(' · ');
        _snapText(ctx, this._clipText(ctx, note, cardW - 28), w / 2, cardY + 29);
      }
      ctx.restore();
    }

    // 本海域 BOSS 特写：胜利或死于 BOSS 时，在右侧压一张半透明立绘
    if (s.bossId && ((s.win && s.bossKilled) || s.causeKey === 'boss')) {
      const cap = { reef: 'Reef', ice: 'Ice', village: 'Village', graveyard: 'Graveyard', trench: 'Trench' }[s.bossId];
      const pic = cap && this.images && this.images.get(`boss${cap}Close`);
      if (pic) {
        // 176px 立绘按 88px（1/2）绘制，避免大屏把半透明 BOSS 拉糊
        const sz = Math.min(compact ? 88 : 148, w * 0.2, 88);
        const px = w - sz - (compact ? 10 : 22);
        const py = h * 0.5 - (compact ? 150 : 190);
        ctx.save();
        ctx.globalAlpha = appear * (s.win ? 0.42 : 0.3);
        ctx.drawImage(pic, px, py, sz, sz);
        ctx.restore();
      }
    }

    // 标题
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = s.win ? E1.bright : E1.danger;
    ctx.font = `bold 34px ${T.font}`;
    const pvpTitle = s.online
      ? (s.win ? '对 局 胜 利' : (s.pvp ? '对 局 失 利' : '团 队 沉 没'))
      : s.pvp && (s.pvp.winner === 0 ? 'P1 胜 利' : s.pvp.winner === 1 ? 'P2 胜 利' : '同 归 于 尽');
    const mainTitle = (b1 && b1.headline) ? b1.headline : (pvpTitle || (eg && eg.resultTitle) || (s.win ? '撤 离 成 功' : (s.players ? '双 船 沉 没' : '船 沉 了')));
    _snapText(ctx, mainTitle, w / 2, h * 0.5 - (compact ? 106 : 116));

    ctx.fillStyle = E1.note;
    ctx.font = `13px ${T.font}`;
    const subLine = s.online
      ? (s.win ? '联机对局结束 · 带回本次战果' : '联机对局结束 · 下一次会更稳')
      : (b1 && b1.sub)
        ? b1.sub
        : ((eg && eg.subtitle) || this._teamLine || (s.win
          ? (this._firstWin ? '首次成功撤离 · 构筑已带回港口' : '你把构筑带回了港口')
          : '差一点就能把构筑带回家'));
    _snapText(ctx, this._clipText(ctx, subLine, w - 40), w / 2, h * 0.5 - (compact ? 76 : 84));

    // 评分（滚动计数）
    const scoreText = `${Math.round(this.shownScore)}`;
    const scoreY = h * 0.5 - (compact ? 42 : 54);
    ctx.fillStyle = E1.bright;
    ctx.font = `bold 34px ${T.font}`;
    _snapText(ctx, scoreText, w / 2, scoreY);

    // 新纪录：分数右侧小金牌，给「这一局比之前都强」一个即时反馈
    if (this.newBest) {
      const sw = ctx.measureText(scoreText).width;
      const bx = w / 2 + sw / 2 + 10, by = scoreY - 10;
      drawTag(ctx, '新纪录', bx, by - 1, { size: 10, tone: 'accent' });
    }
    // 航海评级：独立一行放在分数正下方，不再跨区压住右上数字
    if (this.gradeK > 0 && !s.pvp) {
      const goal = this._gradeGoal(s);
      // 徽章已经显示评级字母，旁边只补“距下一档还差多少”，不再重复 C/B/A
      const label = goal
        ? `距 ${goal.grade} 级还差 ${goal.need} 分`
        : '已达本档最高评级';
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `11px ${T.font}`;
      const tw = ctx.measureText(label).width;
      const badge = 22;
      const total = badge + 8 + tw;
      const bx = w / 2 - total / 2;
      const by = h * 0.5 - (compact ? 22 : 25);
      ctx.globalAlpha = this.gradeK;
      const sc = 0.7 + this.gradeK * 0.3;
      ctx.translate(bx + badge / 2, by);
      ctx.scale(sc, sc);
      ctx.strokeStyle = this.grade === 'S' ? E1.paperA(0.85) : this.grade === 'A' ? E1.accentA(0.7) : E1.line;
      ctx.lineWidth = 1;
      this._round(ctx, -badge / 2, -badge / 2, badge, badge, 2);
      ctx.stroke();
      ctx.fillStyle = this.grade === 'S' ? E1.paper : this.grade === 'A' ? E1.accentHi : E1.inkSoft;
      ctx.font = `bold 13px ${T.font}`;
      ctx.textAlign = 'center';
      _snapText(ctx, this.grade, 0, 1);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = this.gradeK;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = T.sub;
      ctx.font = `11px ${T.font}`;
      _snapText(ctx, label, bx + badge + 8, by);
      ctx.restore();
    }

    // 四项统计：统一网格。标签在上、数值在下，四列同字号、同基线。
    const statList = [
      ['击杀', `${s.kills}`],
      ['等级', `Lv ${s.level}`],
      ['存活', `${s.time.toFixed(1)}s`],
      ['连杀', `×${s.comboBest || 0}`],
    ];
    if (compact) {
      const colW = Math.min(104, (w - 24) / 4);
      const sx = w / 2 - colW * 1.5;
      statList.forEach((it, i) => {
        const cx = sx + i * colW;
        ctx.fillStyle = T.sub;
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, it[0], cx, h * 0.5 + 16);
        ctx.fillStyle = T.ink;
        ctx.font = `bold 15px ${T.font}`;
        _snapText(ctx, it[1], cx, h * 0.5 + 2);
      });
    } else {
      const gridW = Math.min(w - 160, 520);
      const cellW = gridW / 4;
      const gridX = w / 2 - gridW / 2;
      const gridTop = h * 0.5 - 8;
      ctx.strokeStyle = T.lineA(0.16);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gridX, gridTop);
      ctx.lineTo(gridX + gridW, gridTop);
      ctx.stroke();
      statList.forEach((it, i) => {
        const cx = gridX + cellW * (i + 0.5);
        if (i > 0) {
          ctx.strokeStyle = T.lineA(0.12);
          ctx.beginPath();
          ctx.moveTo(gridX + cellW * i, gridTop + 6);
          ctx.lineTo(gridX + cellW * i, gridTop + 34);
          ctx.stroke();
        }
        ctx.fillStyle = T.sub;
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, it[0], cx, gridTop + 12);
        ctx.fillStyle = T.ink;
        ctx.font = `bold 16px ${T.font}`;
        _snapText(ctx, it[1], cx, gridTop + 30);
      });
    }

    // 统计下方的一行：优先“本局收获”细字（首通/图纸/哪片海亮了），其次短屏下一步，
    // 再次失败复盘/本局高光。只占一行，不与构筑图标抢位置。
    const noteY = h * 0.5 + (compact ? 34 : 46);
    const quiet = !!(this._noticeQuiet && this.notice);
    const inlineNext = !!(s.nextStep && !showNextTop && !egInline);
    // 解锁/收获细字进场：0.2s 自下浮入，退出仍按剩余时间淡出
    const noteIn = MOTION.easeOut(Math.min(1, (this._noticeAge || 0) / MOTION.panel));
    if (b1 && !showB1Top) {
      ctx.textAlign = 'center';
      ctx.fillStyle = T.inkSoft;
      ctx.font = `bold 11px ${T.font}`;
      _snapText(ctx, this._clipText(ctx, b1.short || b1.title || '', w - 40), w / 2, noteY);
    } else if (quiet && !inlineNext && !egInline) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, this._noticeT / 0.35) * noteIn;
      ctx.fillStyle = T.sub;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, this._clipText(ctx, this.notice, w - 56), w / 2, noteY + (1 - noteIn) * 6);
      ctx.restore();
    } else if (egInline) {
      const line = egNext
        ? (w < 480 ? (eg.next.brief || `${eg.next.name}：${eg.next.cost} → ${eg.next.reward}`)
          : `可选 ${eg.next.full}：${eg.next.cost} → ${eg.next.reward}`)
        : [`终局 · ${eg.full}${eg.clear ? ' 已渡' : ' 止步'}`, eg.preserved, eg.loot].filter(Boolean).join(' · ');
      ctx.textAlign = 'center';
      ctx.fillStyle = egNext ? T.accent : T.inkSoft;
      ctx.font = `bold ${w < 480 ? 10 : 11}px ${T.font}`;
      _snapText(ctx, this._clipText(ctx, line, w - 40), w / 2, noteY);
    } else if (inlineNext) {
      ctx.textAlign = 'center';
      ctx.fillStyle = T.inkSoft;
      ctx.font = `bold 11px ${T.font}`;
      // 短屏只放“去哪”这一句，细节留给海图与上方细字，避免长句横穿统计网格
      const nextLine = s.nextStep.title || s.nextStep.short;
      _snapText(ctx, this._clipText(ctx, nextLine, w - 40), w / 2, noteY);
    } else if (!s.players && !s.win && s.nearMiss) {
      const nm = s.nearMiss;
      const bits = [];
      if (nm.hpGap != null) bits.push(`差 ${nm.hpGap} 血`);
      if (nm.evoGap) {
        bits.push(nm.evoGap.ready ? `${nm.evoGap.name}进化已就绪` : `差约 ${nm.evoGap.seconds} 秒进化`);
      }
      if (s.nextTip) bits.push(String(s.nextTip).replace(/^下局：/, ''));
      if (bits.length) {
        ctx.textAlign = 'center';
        ctx.fillStyle = T.inkSoft;
        ctx.font = `bold 11px ${T.font}`;
        _snapText(ctx, this._clipText(ctx, `复盘 · ${bits.join(' · ')}`, w - 40), w / 2, noteY);
      }
    } else if (!s.players && this._highlight) {
      // 本局高光（单人/非联机）：最佳武器 + 两条战绩，补足结算信息密度
      const bits = [];
      if (this._highlight.best) bits.push(`最佳武器 ${this._highlight.best.name} Lv${this._highlight.best.lv}`);
      for (const t of this._highlight.tags) bits.push(t);
      ctx.textAlign = 'center';
      ctx.fillStyle = T.inkSoft;
      ctx.font = `bold 11px ${T.font}`;
      _snapText(ctx, this._clipText(ctx, `本局最佳 · ${bits.join(' · ')}`, w - 40), w / 2, noteY);
    }

    // 构筑（晒构筑）；双人分别展示，避免团队结算吞掉个人 Build
    if (s.players) {
      s.players.forEach((p, i) => {
        const parts = BUILD_LABEL.filter(([id]) => (p.weapons[id] || 0) > 0)
          .map(([id, label]) => `${label}${p.weapons[id]}`);
        if (p.evolved) parts.push(`★${p.evoNames && p.evoNames.length ? p.evoNames.join('/') : '进化'}`);
        parts.push(p.wreck ? '残骸' : '幸存');
        const bw = this._bestWeapon(p.weapons);
        const bestTag = bw ? ` · 最佳 ${bw.name}${bw.lv}` : '';
        const line = `${i === this._mvp ? 'MVP · ' : ''}P${i + 1} Lv${p.level || 0} · 击杀 ${p.kills || 0}${bestTag} · ${parts.join(' · ')}`;
        ctx.fillStyle = i === this._mvp || i === 0 ? T.ink : T.sub;
        ctx.font = `bold 10px ${T.font}`;
        _snapText(ctx, this._clipText(ctx, line, w - 40), w / 2, h * 0.5 + 34 + i * 17);
      });
    } else {
      const wv = s.weapons;
      const owned = BUILD_LABEL.map(([id]) => id).filter((id) => (wv[id] || 0) > 0);
      if (tiny) {
        // 极短屏：构筑改为单行文本，避免图标行与广告/按钮区相撞
        const parts = BUILD_LABEL.filter(([id]) => (wv[id] || 0) > 0)
          .map(([id, label]) => `${label}${wv[id]}`);
        if (s.evolved) parts.push(`★${s.evoNames && s.evoNames.length ? s.evoNames.join('/') : '进化'}`);
        ctx.textAlign = 'center';
        ctx.fillStyle = T.sub;
        ctx.font = `bold 10px ${T.font}`;
        _snapText(ctx, this._clipText(ctx, `构筑 ${parts.join(' ')}`, w - 36), w / 2, h * 0.5 + 52);
      } else {
        // 构筑图标行（晒构筑）：图标 + 等级，满级金边，进化后加 ★
        const cw2 = compact ? 30 : 34, gap2 = compact ? 6 : 7;
        const total = owned.length * cw2 + Math.max(0, owned.length - 1) * gap2;
        let cx = w / 2 - total / 2;
        const cy = h * 0.5 + (compact ? 42 : 62);
        for (const id of owned) {
          const lv = wv[id];
          const gold = lv >= 5;
          ctx.fillStyle = E1.bg2;
          this._round(ctx, cx, cy, cw2, 26, 2);
          ctx.fill();
          ctx.strokeStyle = gold ? E1.paperA(0.8) : E1.line;
          ctx.lineWidth = 1;
          this._round(ctx, cx, cy, cw2, 26, 2);
          ctx.stroke();
          const img = this.images && this.images.get(id);
          if (img) {
            const sz = compact ? 16 : 18;
            const sprite = _tintIcon(img, sz, sz, E1.inkSoft);
            if (sprite) {
              ctx.save();
              ctx.globalAlpha = 0.8;
              ctx.drawImage(sprite, cx + (compact ? 6 : 8), cy + 4, sz, sz);
              ctx.restore();
            }
          } else {
            // 无素材图时退回构筑缩写，避免新武器在结算构筑栏只剩一个空框
            const gl = BUILD_LABEL.find(([bid]) => bid === id);
            ctx.fillStyle = '#c2d0c9';
            ctx.font = `bold 11px ${T.font}`;
            ctx.textAlign = 'center';
            _snapText(ctx, gl ? gl[1] : id.slice(0, 1), cx + cw2 / 2, cy + 17);
          }
          ctx.fillStyle = gold ? T.accent : T.sub;
          ctx.font = `bold 10px ${T.font}`;
          ctx.textAlign = 'right';
          _snapText(ctx, `${lv}`, cx + cw2 - 3, cy + 23);
          cx += cw2 + gap2;
        }
        if (s.evolved) {
          ctx.textAlign = 'center';
          ctx.fillStyle = T.accentA(0.95);
          ctx.font = `bold 12px ${T.font}`;
          _snapText(ctx, `★ ${(s.evoNames && s.evoNames.length ? s.evoNames.join(' / ') : '进化')}`, w / 2, cy + (compact ? 34 : 44));
        }
        ctx.textAlign = 'center';
      }
    }

    // 遗物（含 BOSS 斩杀奖励；翻倍后标记 ×2）
    // 短屏把今日榜名次并进同一行，省掉第二行高度
    // 短屏按钮按安全区上移时，遗物行同步上移，避免与广告按钮叠字
    const relicY = compact
      ? h * 0.5 + (coop ? 72 : (tiny ? 74 : (s.evolved ? 96 : 84))) - this._safeBottom()
      : h * 0.5 + (coop ? 84 : (s.evolved ? 118 : 108));
    const bossTag = s.bossRelics > 0 ? `（含巨兽 +${s.bossRelics}）` : '';
    // 榜单信息并入遗物行：避免单独一行贴到广告按钮，窄屏也少一行
    const lbTag = s.lb && !coop
      ? (s.lb.rank ? ` · 本机今日第${s.lb.rank}` : (s.lb.best ? ` · 本机今日最佳 ${s.lb.best.score}` : ''))
      : '';
    const codexNames = this._codexNames || [];
    const codexTag = this.codexNew > 0
      ? (w < 480
        ? ` · 图鉴 +${this.codexNew}`
        : ` · 图鉴解锁 +${this.codexNew}${codexNames.length ? `（${codexNames.slice(0, 2).join(' / ')}${codexNames.length > 2 ? ` 等${codexNames.length}项` : ''}）` : ''}`)
      : '';
    ctx.fillStyle = s.relics > 0 ? E1.accentHi : E1.note;
    ctx.font = `12px ${T.font}`;
    // 今日目标：有可领取时占用遗物行（整行可点），否则并进遗物行做轻量进度展示
    const dly = s.daily;
    const onlinePvp = !!(s.online && s.pvp);
    let dailyTag = '';
    let dailyClaim = '';
    if (dly) {
      if (dly.claimable) dailyClaim = `今日目标 ${dly.done}/${dly.total} 达成 · 点此领取 +${dly.reward} 遗物`;
      else if (dly.done > 0) dailyTag = `今日目标 ${dly.done}/${dly.total}${dly.done >= dly.total ? ' 已领取' : ''}`;
    }
    // 优先级：遗物 → 今日目标 → 图鉴 → 今日榜。窄屏把图鉴/榜单折到第二行，
    // 不再用省略号吃掉「图鉴解锁」里的具体物品名。
    let relicMain = `打捞遗物 +${s.relics}${s.doubled ? ' ×2' : ''}${bossTag}（累计 ${s.totalRelics}）`;
    if (dailyTag) relicMain += ` · ${dailyTag}`;
    let relicSub = `${codexTag}${lbTag}`.replace(/^ · /, '');
    const splitRelic = (compact || tiny || w < 380) && relicSub;
    let relicText = this._clipText(ctx, splitRelic ? relicMain : (relicMain + (relicSub ? ` · ${relicSub}` : '')), w - 40);
    if (splitRelic) relicSub = this._clipText(ctx, relicSub, w - 40);
    if (onlinePvp) {
      // 联机 PvP 不显示单机遗物/图鉴/今日榜，只给权威比分
      ctx.fillStyle = T.inkSoft;
      ctx.font = `bold 12px ${T.font}`;
      const p = s.pvp;
      const line = `比分 ${p.selfName || '我方'} ${p.selfScore || 0} : ${p.enemyScore || 0} ${p.enemyName || '对手'}`;
      _snapText(ctx, this._clipText(ctx, line, w - 40), w / 2, relicY);
    } else if (this.notice && !this._noticeQuiet) {
      // 禁用/分享反馈复用遗物行：不挤占短屏的按钮区，提示自动淡出
      const prevA = ctx.globalAlpha;
      ctx.globalAlpha = prevA * Math.min(1, this._noticeT / 0.35) * noteIn;
      ctx.fillStyle = T.hi;
      ctx.font = `bold 12px ${T.font}`;
      _snapText(ctx, this._clipText(ctx, this.notice, w - 56), w / 2, relicY + (1 - noteIn) * 6);
      ctx.globalAlpha = prevA;
    } else if (dailyClaim) {
      ctx.fillStyle = T.hi;
      ctx.font = `bold 12px ${T.font}`;
      const shown = this._clipText(ctx, dailyClaim, w - 40);
      _snapText(ctx, shown, w / 2, relicY);
      const tw = Math.min(ctx.measureText(shown).width, w - 40);
      this._dailyHit = { x: w / 2 - tw / 2 - 10, y: relicY - 30, w: tw + 20, h: 44 };
    } else {
      _snapText(ctx, relicText, w / 2, relicY);
      if (splitRelic) {
        ctx.font = `10px ${T.font}`;
        ctx.fillStyle = T.dim;
        _snapText(ctx, relicSub, w / 2, relicY + 15);
      }
    }

    // 按钮（广告行：复活/翻倍；主行：再来/回海图；分享/录屏：文字）
    for (const b of this.buttons) {
      const disabled = !!b.disabled;
      // 分享/录屏降为文字按钮：不画底板，不与主行动抢视觉
      if (b.text) {
        ctx.fillStyle = disabled ? T.faint : T.sub;
        ctx.font = `12px ${T.font}`;
        _snapText(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
        continue;
      }
      const style = disabled ? 'disabled' : b.ad ? 'ad' : b.primary ? 'primary' : b.secondary ? 'secondary' : 'ghost';
      drawButton(ctx, b, b.label, {
        style,
        size: b.mini ? 12 : (compact ? 14 : 15),
        font: T.font,
        disabled,
      });
    }

    // 失败复盘：按死因给一句具体建议（河豚/灯鮟鱇/母巢召唤物各有独立文案）
    if (!s.win && !s.players && s.tip) this._renderCauseCard(ctx, s, w);

    // 种子行只在没有底部分享/录屏按钮时显示，避免与其重叠
    const hasMini = this.buttons.some((b) => b.mini);
    if (!compact && !hasMini) {
      ctx.fillStyle = E1.dim;
      ctx.font = `11px ${T.font}`;
      _snapText(ctx, `种子 ${s.seed} · 遗物回港后可在船坞钉进龙骨`, w / 2, h - 14);
    }
    // 品牌角标：底部分享按钮占位时种子行会隐藏，名字单独留在左下角
    ctx.textAlign = 'left';
    ctx.fillStyle = E1.dim;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, '怒潮孤帆', 14, h - 12);
    ctx.restore();
  }

  // 死因卡片：把已有的 causeKey / cause / tip 做成「图标 + 死因 + 建议」一屏可读的卡片
  // 需求来源：设计文档 §8 死因分类 + 发售路线图 §6 P3「新手引导」；不新增文案，只重排既有信息
  _causeMeta(key) {
    // 死因不再一因一色：统一压成低饱和玫瑰木，只保留 BOSS 一档危险色（美术宪法 §1）
    switch (key) {
      case 'shark': return { glyph: '鲨', color: E1.note, img: 'cause_shark' };
      case 'puffer': return { glyph: '豚', color: E1.note, img: 'cause_puffer' };
      case 'angler': return { glyph: '鮟', color: E1.note, img: 'cause_angler' };
      case 'summon': return { glyph: '巢', color: E1.note, img: 'cause_summon' };
      case 'fish': return { glyph: '群', color: E1.note, img: 'cause_fish' };
      case 'cannon': return { glyph: '炮', color: E1.note, img: 'cause_cannon' };
      case 'storm': return { glyph: '风', color: E1.note, img: 'cause_storm' };
      case 'surge': return { glyph: '涌', color: E1.note, img: 'cause_surge' };
      case 'corrosion': return { glyph: '蚀', color: E1.note, img: 'cause_corrosion' };
      case 'tentacle': return { glyph: '须', color: E1.note, img: 'cause_tentacle' };
      case 'elite': return { glyph: '精', color: E1.note, img: 'cause_fish' };
      case 'boss': return { glyph: '兽', color: E1.danger, img: 'cause_boss' };
      default: return { glyph: '沉', color: E1.note };
    }
  }

  _clipText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  _renderCauseCard(ctx, s, w) {
    const T = theme();
    const meta = this._causeMeta(s.causeKey);
    const compact = this.h < 430;
    const cw = Math.min(w - 36, 520);
    const ch = compact ? 54 : 58;
    const x = w / 2 - cw / 2;
    const y = compact ? 6 : 44; // 避开手机顶部安全区/刘海，同时不与标题区重叠
    ctx.save();
    // 底板 + 死因色描边
    drawCard(ctx, x, y, cw, ch, { active: s.causeKey === 'boss' });
    ctx.fillStyle = meta.color;
    ctx.fillRect(x + 1, y + 10, 3, ch - 20);
    // 死因图腾：单色剪影
    const ix = x + 14, iy = y + 12, is = 28;
    ctx.fillStyle = E1.bg2;
    this._round(ctx, ix, iy, is, is, 2);
    ctx.fill();
    ctx.strokeStyle = E1.line;
    ctx.lineWidth = 1;
    this._round(ctx, ix, iy, is, is, 2);
    ctx.stroke();
    const causeImg = meta.img && this.images && this.images.get(meta.img);
    if (causeImg) {
      const sprite = _tintIcon(causeImg, is, is, E1.inkSoft);
      ctx.save();
      this._round(ctx, ix, iy, is, is, 8);
      ctx.clip();
      if (sprite) {
        ctx.globalAlpha = 0.78;
        ctx.drawImage(sprite, ix, iy, is, is);
      }
      ctx.restore();
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = meta.color;
      ctx.font = `bold 17px ${T.font}`;
      _snapText(ctx, meta.glyph, ix + is / 2, iy + is / 2 + 1);
    }
    // 文案：沉船原因 / 具体死因 / 建议
    ctx.textAlign = 'left';
    ctx.fillStyle = E1.note;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, '沉 船 原 因', x + 60, y + 16);
    ctx.fillStyle = E1.paper;
    ctx.font = `bold 14px ${T.font}`;
    _snapText(ctx, s.cause || '船体耗尽', x + 60, y + 33);
    ctx.fillStyle = E1.inkSoft;
    ctx.font = `11px ${T.font}`;
    _snapText(ctx, this._clipText(ctx, s.tip, cw - 76), x + 60, y + 49);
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
