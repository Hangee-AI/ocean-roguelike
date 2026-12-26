

import { Career } from './career.js';
import { CONFIG } from './config.js';
import { RETIRED_WEAPONS } from './codexdata.js';
import { theme, themeRadius } from './theme.js';
import { MOTION } from './ui.js';
import { COLOR as C, FONT, TYPE, SPACE, RADIUS, alpha as tokAlpha } from './design/tokens.js';
import {
  PaperCard, InkCard, PrimaryButton, SecondaryButton, cutPath as inkCut,
  brassNail, brassTicks, seal as inkSeal, hit as inkHit,
} from './design/components.js';
import { drawIcon as drawSvgIcon, hasSvgIcon } from './design/icons.js';
import { transitionAlpha } from './transition.js';


const T = new Proxy({}, { get: (_, key) => theme()[key] });



function _snapText(ctx, text, x, y, maxW) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  if (maxW === undefined) ctx.fillText(text, sx, sy);
  else ctx.fillText(text, sx, sy, maxW);
}

function _mkCanvas(w, h) {
  let c = null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) {  }
  if (!c && typeof document !== 'undefined') c = document.createElement('canvas');
  if (!c) return null;
  c.width = Math.max(1, Math.floor(w));
  c.height = Math.max(1, Math.floor(h));
  return c;
}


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



const BUILD_LABEL = [
  ['broadside', '炮'], ['sail', '帆'], ['lightning', '雷'],
  ['lantern', '灯'], ['dolphin', '豚'], ['whirlpool', '涡'],
  ['charge', '冲'], ['frost', '霜'],
  ['tentacle', '须'], ['mine', '炸'], ['beacon', '塔'], ['ballista', '弩'],
  ['whalesong', '歌'], ['trawl', '拖'], ['depthcharge', '弹'], ['whaleoil', '油'],
  ['cleaver', '斧'], ['tether', '索'], ['ricochet', '刃'], ['frostlance', '铳'], ['tidestele', '碑'],
  ['compass', '罗'], ['ram', '角'],
  ['net', '网'], ['school', '群'], ['tide', '潮'], ['keel', '骨'],
  ['loader', '填'], ['ember', '烬'], ['undertow', '流'], ['barnacle', '藤'],
];



const WEAPON_NAME = {
  broadside: '舷炮', sail: '风帆', lightning: '引雷桅',
  lantern: '灯笼', dolphin: '海豚', whirlpool: '唤潮螺', charge: '冲角',
  frost: '寒潮', tentacle: '触须', mine: '水雷', beacon: '灯塔',
  ballista: '巨弩', whalesong: '鲸歌',
  trawl: '拖网', depthcharge: '深弹', whaleoil: '喷筒',
  cleaver: '斩浪斧', tether: '缚潮索', ricochet: '回潮刃',
  frostlance: '霜铳', tidestele: '镇潮碑',
};
const PASSIVE_NAME = {
  compass: '罗盘', ram: '撞角强化', net: '渔网', school: '群游', tide: '潮汐',
  keel: '龙骨', loader: '装填',
  ember: '余烬引线', undertow: '暗流锚', barnacle: '藤壶敷甲',
};

export class Result {
  constructor(w, h, images) {
    this.w = w;
    this.h = h;
    this.images = images; 
    this.active = false;
    this.stats = null;
    this.time = 0;
    this.shownScore = 0;   
    this.grade = 'C';
    this.gradeK = 0;       
    this.buttons = [];
    this.notice = '';          
    this._noticeT = 0;
    this._noticeAge = 0;
    this.newBest = false;      
    this.newBestKills = false;
    this.newBestTime = false;
    this.codexNew = 0;         
    this._delta = null;        
    this._mvp = -1;            
    this._hasPrev = false;
    this._dailyHit = null;     
    this.appearDur = 0.36;     
    this.colorblind = false;
    this._sheet = null;
    this._layout();
  }

  
  _gradeGoal(s) {
    if (!s || s.pvp) return null;
    if (s.b1 && s.b1.grade) return null; 
    const score = s.score || 0;
    if (score < 1800) return { grade: 'B', need: 1800 - score };
    if (score < 3200) return { grade: 'A', need: 3200 - score };
    if (score < 4800) return { grade: 'S', need: 4800 - score };
    return null;
  }

  
  _gradeOf(s) {
    if (s.pvp) return s.pvp.winner === 0 ? 'S' : s.pvp.winner === 1 ? 'B' : 'C';
    if (s.b1 && s.b1.grade) return s.b1.grade;
    const score = s.score || 0;
    if (score >= 4800) return 'S';
    if (score >= 3200) return 'A';
    if (score >= 1800) return 'B';
    return 'C';
  }

  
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
    } catch (e) {  }
    return 0;
  }

  _layout() {
    const w = this.w, h = this.h;
    const sb = this._safeBottom();
    const portrait = w < 520;
    const compact = h < 430;
    const pad = portrait ? (w < 350 ? 12 : 16) : (compact ? 14 : 22);
    let sx, sy, sw, sh;
    if (portrait) { sx = 10; sy = 10; sw = w - 20; sh = h - 20; }
    else { sw = Math.min(w - 32, 820); sh = Math.min(h - 24, 620); sx = (w - sw) / 2; sy = (h - sh) / 2; }
    const sheet = { x: sx, y: sy, w: sw, h: sh, pad, portrait, compact };
    this._sheet = sheet;
    const btnH = compact ? 36 : (portrait ? 48 : 46);
    const gap = 12;
    const btnW = compact ? 132 : (portrait ? Math.min(150, Math.floor((sw - pad * 2 - gap) / 2)) : 170);
    const safeBottom = Math.min(sb, portrait ? 20 : 12);
    const btnY = sy + sh - pad - btnH - safeBottom;
    const rowW = btnW * 2 + gap;
    const bx0 = w / 2 - rowW / 2;
    this.buttons = [];
    
    
    const mainPad = Math.max(0, (44 - btnH) / 2);
    let auxCursor = btnY - mainPad - 1;
    let auxVisualTop = null;
    const placeAuxRow = (h) => {
      const hitH = Math.max(44, h);
      const hitTop = auxCursor - hitH;
      const vy = hitTop + (hitH - h) / 2;
      auxCursor = hitTop - 1;
      if (auxVisualTop == null || vy < auxVisualTop) auxVisualTop = vy;
      return { hitTop, hitH, vy };
    };
    const auxHit = (x, w, row) => ({ x, y: row.hitTop, w, h: row.hitH });
    const online = !!(this.stats && this.stats.online);
    const simpleSolo = !!(this.stats && !this.stats.players && !this.stats.pvp && !online && !this.stats.b1);
    const canRematch = online && !!(this.stats && this.stats.canRematch);
    const egNext = !!(this.stats && this.stats.endgame && this.stats.endgame.next);
    if (egNext) {
      const nl = this.stats.endgame.next;
      const ew = Math.min(portrait ? sw - pad * 2 : 260, 280);
      const eh = compact ? 26 : 30;
      const row = placeAuxRow(eh);
      const ex = w / 2 - ew / 2;
      this.buttons.push({
        id: 'endgame', label: nl.btnLabel || '继续下潜',
        x: ex, y: row.vy, w: ew, h: eh, aux: true, hit: auxHit(ex, ew, row),
      });
    }
    const adsOk = !!(this.stats && this.stats.adAvailable);
    const doubled = !!(this.stats && this.stats.doubled);
    const adsVisible = adsOk && !doubled && !simpleSolo;
    const adH = compact ? 26 : 32;
    const adW = compact ? 150 : 176;
    const adGap = 10;
    if (adsVisible) {
      const canRevive = !!(this.stats && this.stats.canRevive);
      const row = placeAuxRow(adH);
      if (canRevive) {
        const rx = w / 2 - adW - adGap / 2;
        this.buttons.push({ id: 'revive', label: '借风复活', x: rx, y: row.vy, w: adW, h: adH, ad: true, aux: true, hit: auxHit(rx, adW, row) });
        this.buttons.push({ id: 'double', label: '遗物翻倍', x: rx + adW + adGap, y: row.vy, w: adW, h: adH, ad: true, aux: true, hit: auxHit(rx + adW + adGap, adW, row) });
      } else {
        this.buttons.push({ id: 'double', label: '借风 · 遗物翻倍', x: w / 2 - 110, y: row.vy, w: 220, h: adH, ad: true, aux: true, hit: auxHit(w / 2 - 110, 220, row) });
      }
    }
    const shareable = !online && !(this.stats && this.stats.players) && !simpleSolo;
    if (shareable) {
      const extras = [];
      if (this.stats && this.stats.canShare) extras.push({ id: 'share', label: '留下航记' });
      if (this.stats && this.stats.canRecord) extras.push({ id: 'record', label: '录下这一潮' });
      if (extras.length) {
        const ew = compact ? 84 : 92, eg = compact ? 18 : 24, eh = compact ? 22 : 26;
        const total = extras.length * ew + Math.max(0, extras.length - 1) * eg;
        const row = placeAuxRow(eh);
        const ex = (w - total) / 2;
        extras.forEach((b, i) => {
          const bx = ex + i * (ew + eg);
          this.buttons.push({
            id: b.id, label: b.label, x: bx, y: row.vy, w: ew, h: eh, mini: true, text: true, aux: true,
            hit: auxHit(bx, ew, row),
          });
        });
      }
    }
    this._auxTop = auxVisualTop != null ? auxVisualTop : (btnY - 8);
    
    const mainHitH = Math.max(44, btnH);
    const mainHitY = btnY - (mainHitH - btnH) / 2;
    this.buttons.push({
      id: 'again',
      label: online ? (canRematch ? '同房重开' : '等待房主重开') : ((this.stats && this.stats.againLabel) || '再来一局'),
      x: bx0, y: btnY, w: btnW, h: btnH,
      primary: true, disabled: online && !canRematch,
      hit: { x: bx0, y: mainHitY, w: btnW, h: mainHitH },
    });
    this.buttons.push({
      id: 'menu', label: '回船坞', x: bx0 + btnW + gap, y: btnY, w: btnW, h: btnH, secondary: true,
      hit: { x: bx0 + btnW + gap, y: mainHitY, w: btnW, h: mainHitH },
    });
    
    const order = { revive: 0, double: 0, endgame: 1, again: 2, menu: 3, share: 4, record: 4 };
    this.buttons.sort((a, b) => (order[a.id] ?? 9) - (order[b.id] ?? 9));
    this._mainRow = { x: bx0, y: btnY, w: rowW, h: btnH, gap, btnW };
  }

  open(stats) {
    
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
    
    this._codexNames = [];
    for (const id of added.weapons || []) {
      const nm = (CONFIG.weapons[id] || {}).name;
      if (nm) this._codexNames.push(nm);
    }
    for (const n of added.evolutions || []) this._codexNames.push(n);
    
    const c = Career.load();
    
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

  
  _bestWeapon(wv) {
    let best = null;
    for (const id of Object.keys(wv || {})) {
      const lv = wv[id] | 0;
      if (lv <= 0) continue;
      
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

  
  _buildLine(s) {
    const wv = (s && s.weapons) || {};
    const parts = [];
    const seen = new Set();
    for (const [id, label] of BUILD_LABEL) {
      const lv = wv[id] | 0;
      if (lv <= 0) continue;
      seen.add(id);
      parts.push(`${label}${lv >= 5 ? '★' : ''}${lv}`);
    }
    for (const id of Object.keys(wv)) {
      const lv = wv[id] | 0;
      if (lv <= 0 || seen.has(id)) continue;
      const nm = WEAPON_NAME[id] || PASSIVE_NAME[id] || (CONFIG.weapons[id] && CONFIG.weapons[id].name) || id;
      parts.push(`${nm}${lv >= 5 ? '★' : ''}${lv}`);
    }
    const evo = (s && s.evoList && s.evoList.length)
      ? s.evoList.map((e) => e && e.name).filter(Boolean)
      : ((s && s.evoNames) || []).filter(Boolean);
    if (evo.length) parts.push(`进化 ${evo.join('/')}`);
    return parts.join(' · ');
  }

  _simpleSummary(s) {
    if (!s) return { cause: '', highlight: '', build: '', next: '' };
    const evo = (s.evoNames || []).filter(Boolean);
    const bits = [];
    const h = this._highlight;
    if (h && h.best) bits.push(`最佳 ${h.best.name} Lv${h.best.lv}`);
    if ((s.comboBest || 0) >= 5) bits.push(`连杀 ×${s.comboBest}`);
    if (evo.length) bits.push(`进化 ${evo[0]}`);
    if (s.kills != null) bits.push(`击杀 ${s.kills}`);
    if (s.bossKilled) bits.push('斩杀巨兽');
    const highlight = bits.slice(0, 3).join(' · ') || '把构筑稳住带回港口';
    const cause = s.win
      ? (s.bossKilled ? '撤离成功 · 斩杀巨兽' : '撤离成功 · 撑到撤离')
      : (s.cause || '船体耗尽');
    const next = String(s.nextTip || '').replace(/^下局：/, '')
      || (s.win ? '换个流派或换艘船，再冲更高分' : '先保船体，再围绕主武器凑进化');
    const build = this._buildLine(s) || '开场舷炮';
    const voyage = [
      s.relics != null ? `遗物 +${s.relics | 0}（累计 ${s.totalRelics | 0}）` : '',
      s.narrative && s.narrative.name ? `手记《${s.narrative.name}》` : '',
      s.anomaly && s.anomaly.name ? `异象 ${s.anomaly.name}` : '',
      s.spectacle && s.spectacle.name ? `奇观 ${s.spectacle.name}` : '',
      s.dpsPeak > 0 ? `峰值 DPS ${Math.round(s.dpsPeak)}` : '',
    ].filter(Boolean).join(' · ');
    return { cause, highlight, build, next, voyage };
  }

  _renderSimpleSummary(ctx, s, x, y, w, opts = {}) {
    const sum = this._simpleSummary(s);
    const rows = [
      [s.win ? '战果' : '死因', sum.cause],
      ['亮点', sum.highlight],
      ['构筑', sum.build],
    ];
    if (s.shipRuleLine) rows.push(['船规', s.shipRuleLine]);
    if (sum.voyage) rows.push(['航迹', sum.voyage]);
    rows.push(['下局', sum.next]);
    const fs = opts.portrait ? 13 : 14;
    const rowH = opts.compact ? 28 : 34;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    for (let i = 0; i < rows.length; i++) {
      const ry = y + i * rowH;
      if (i > 0) {
        ctx.fillStyle = tokAlpha(C.paperShadow, 0.42);
        ctx.fillRect(Math.round(x), Math.round(ry - 6), Math.round(w), 1);
      }
      ctx.fillStyle = i === 0 && !s.win ? C.cinnabar : C.cinnabarDim;
      ctx.font = `bold 11px ${FONT.body}`;
      ctx.fillText(rows[i][0], Math.round(x), Math.round(ry + 15));
      ctx.fillStyle = C.paperInk;
      ctx.font = `bold ${fs}px ${FONT.body}`;
      ctx.fillText(this._clipText(ctx, rows[i][1], Math.max(80, w - 40)), Math.round(x + 38), Math.round(ry + 15));
    }
    return y + rows.length * rowH + 4;
  }

  refresh(stats) {
    this.stats = stats;
    this.grade = this._gradeOf(stats);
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
    
    if (this.stats) {
      const target = this.stats.score || 0;
      const dur = (MOTION && MOTION.count) || 0.9;
      const k = Math.max(0, Math.min(1, (this.time - 0.12) / dur));
      const shown = target * MOTION.easeOut(k);
      this.shownScore = k >= 1 ? target : shown;
    }
    this.gradeK = Math.max(0, Math.min(1, (this.time - 0.45) / 0.28));
  }

  onTap(x, y) {
    if (!this.active) return null;
    
    const dh = this._dailyHit;
    if (dh && x >= dh.x && x <= dh.x + dh.w && y >= dh.y && y <= dh.y + dh.h) return 'daily-claim';
    for (const b of this.buttons) {
      const h = b.hit || { x: b.x, y: b.y, w: b.w, h: b.h };
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
        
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


  
  _wrapText(ctx, text, maxW, maxLines = 2) {
    const chars = Array.from(String(text || ''));
    const lines = [];
    let cur = '';
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (cur && ctx.measureText(cur + ch).width > maxW) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines - 1) {
          let rest = chars.slice(i).join('');
          while (rest.length > 1 && ctx.measureText(rest + '…').width > maxW) rest = rest.slice(0, -1);
          lines.push(rest + '…');
          return lines;
        }
      } else cur += ch;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  // 长夜灯下 · 无框标签：暗雾底 + 左灯线 + 底部渐隐线（不再切角、不再描边、不钉铆钉）
  _paperTag(ctx, x, y, w, h, opts = {}) {
    const accent = (typeof opts.accent === 'string' && opts.accent.charAt(0) === '#') ? opts.accent : C.brass;
    ctx.save();
    ctx.fillStyle = tokAlpha(C.ink, 0.62);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y + Math.min(3, h * 0.22), 2, Math.max(2, h - Math.min(6, h * 0.44)));
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, tokAlpha(accent, 0.5));
    g.addColorStop(1, tokAlpha(accent, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.restore();
  }

  _drawIcon(ctx, id, cx, cy, size, color) {
    if (!id) return false;
    if (hasSvgIcon(id) && drawSvgIcon(ctx, id, cx, cy, size, color, { strokeWidth: 1.6 })) return true;
    if (String(id).indexOf('evo_') === 0) {
      const base = String(id).slice(4);
      if (hasSvgIcon(base) && drawSvgIcon(ctx, base, cx, cy, size, color, { strokeWidth: 1.6 })) return true;
    }
    const img = this.images && this.images.get ? this.images.get(id) : null;
    if (img) {
      const sp = _tintIcon(img, size, size, color);
      if (sp) {
        ctx.drawImage(sp, Math.round(cx - size / 2), Math.round(cy - size / 2), size, size);
        return true;
      }
    }
    return false;
  }

  _chipText(ctx, text, x, y, w, h, opts = {}) {
    this._paperTag(ctx, x, y, w, h, {
      fill: opts.fill || C.paperHi,
      stroke: opts.stroke || tokAlpha(C.paperShadow, 0.95),
      accent: opts.accent || null,
      ticks: !!opts.ticks,
    });
    ctx.save();
    ctx.fillStyle = opts.color || C.paperInk;
    ctx.font = `${opts.bold === false ? '' : 'bold '}${opts.size || 11}px ${opts.font || FONT.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text), Math.round(x + w / 2 + 3), Math.round(y + h / 2 + 1), Math.max(20, w - 12));
    ctx.restore();
  }

  render(ctx) {
    if (!this.active || !this.stats) return;
    const s = this.stats;
    const w = this.w, h = this.h;
    const t = this.time;
    const sheet = this._sheet || { x: 10, y: 10, w: w - 20, h: h - 20, pad: 16, portrait: w < 520, compact: h < 430 };
    const pad = sheet.pad;
    const portrait = sheet.portrait;
    const compact = sheet.compact;
    const innerX = sheet.x + pad;
    const innerW = sheet.w - pad * 2;
    const k = Math.max(0, Math.min(1, t / Math.max(0.001, this.appearDur || 0.36)));
    const appear = MOTION.easeOut(k);
    this._dailyHit = null;

    
    ctx.save();
    ctx.fillStyle = tokAlpha(C.inkWash, 0.93);
    ctx.fillRect(0, 0, w, h);
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.78);
    vg.addColorStop(0, tokAlpha(C.ink, 0));
    vg.addColorStop(1, tokAlpha(C.inkWash, 0.78));
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = appear;

    
    PaperCard(ctx, sheet, { cut: 12, nails: true, innerLine: true, fill: C.paper });
    brassTicks(ctx, sheet.x + 20, sheet.y + sheet.h - 10, sheet.w - 40, Math.max(8, Math.min(16, Math.floor(sheet.w / 48))), {
      dir: 'up', len: 3, alpha: 0.45,
    });

    
    const b1 = s.b1 || null;
    const eg = s.endgame || null;
    const egNext = !!(eg && eg.next);
    const coop = !!s.players;
    const pvpTitle = s.online
      ? (s.win ? '对 局 胜 利' : (s.pvp ? '对 局 失 利' : '团 队 沉 没'))
      : s.pvp && (s.pvp.winner === 0 ? 'P1 胜 利' : s.pvp.winner === 1 ? 'P2 胜 利' : '同 归 于 尽');
    const mainTitle = (b1 && b1.headline) ? b1.headline : (pvpTitle || (eg && eg.resultTitle) || (s.win ? '撤 离 成 功' : (s.players ? '双 船 沉 没' : '船 沉 了')));
    const subLine = s.online
      ? (s.win ? '联机对局结束 · 带回本次战果' : '联机对局结束 · 下一次会更稳')
      : (b1 && b1.sub)
        ? b1.sub
        : ((eg && eg.subtitle) || this._teamLine || (s.win
          ? (this._firstWin ? '首次成功撤离 · 构筑已带回港口' : '你把构筑带回了港口')
          : '差一点就能把构筑带回家'));
    const mapName = (s.narrative && s.narrative.map) || '';
    let y = sheet.y + pad;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = tokAlpha(C.cinnabarDim, 0.9);
    ctx.font = `bold 10px ${FONT.body}`;
    ctx.fillText(`航 海 手 记${mapName ? ` · ${mapName}` : ''}`, Math.round(innerX), Math.round(y + 10));
    y += portrait ? 20 : 18;
    const sealSize = portrait ? 46 : 50;
    const titleMaxW = innerW - (s.pvp ? 0 : sealSize + 18);
    ctx.fillStyle = s.win || b1 || eg ? C.paperInk : C.cinnabar;
    ctx.font = `bold ${portrait ? 28 : (compact ? 26 : 32)}px ${FONT.display}`;
    ctx.fillText(this._clipText(ctx, mainTitle, titleMaxW), Math.round(innerX), Math.round(y + (portrait ? 30 : 30)));
    y += portrait ? 40 : 38;
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `${portrait ? 12 : 13}px ${FONT.body}`;
    const subLines = this._wrapText(ctx, subLine, innerW - (portrait ? 0 : 10), 2);
    for (const ln of subLines) {
      ctx.fillText(ln, Math.round(innerX), Math.round(y + 10));
      y += 17;
    }
    
    if (this.gradeK > 0 && !s.pvp) {
      const sc = 0.72 + this.gradeK * 0.28;
      ctx.save();
      ctx.globalAlpha = appear * this.gradeK;
      ctx.translate(sheet.x + sheet.w - pad - sealSize / 2, sheet.y + pad + sealSize / 2 + 4);
      ctx.scale(sc, sc);
      inkSeal(ctx, 0, 0, sealSize, this.grade, {
        alpha: 0.94,
        color: this.grade === 'S' ? C.brass : C.cinnabar,
        ink: this.grade === 'S' ? C.ink : C.paper,
      });
      ctx.restore();
    }
    const simpleSolo = !s.players && !s.pvp && !s.online && !s.b1;
    if (simpleSolo) {
      y = this._renderSimpleSummary(ctx, s, innerX, y, innerW, { compact, portrait });
    }
    const hasCause = !simpleSolo && !s.win && !s.players && !!(s.tip || s.cause);
    
    if (!simpleSolo && !b1 && s.narrative && s.narrative.text && (portrait || !hasCause)) {
      ctx.fillStyle = C.paperInkSoft;
      ctx.font = `11px ${FONT.body}`;
      const nl = this._wrapText(ctx, s.narrative.text, innerW, 2);
      for (const ln of nl) {
        ctx.fillText(ln, Math.round(innerX), Math.round(y + 8));
        y += 15;
      }
    }
    y += 4;
    
    const infoLines = [];
    if (b1 && (b1.short || b1.title)) infoLines.push(b1.short || b1.title);
    if (b1 && Array.isArray(b1.lines)) {
      for (const ln of b1.lines) if (ln) infoLines.push(String(ln));
    }
    if (s.nextStep && (s.nextStep.title || s.nextStep.short)) infoLines.push(s.nextStep.title || s.nextStep.short);
    infoLines.forEach((info, idx) => {
      const reviewLine = !!(b1 && idx >= 1 && Array.isArray(b1.lines) && idx <= b1.lines.length);
      ctx.fillStyle = reviewLine ? C.paperInk : C.paperInkSoft;
      ctx.font = `${reviewLine ? '' : 'bold '}${reviewLine ? 10 : 11}px ${FONT.body}`;
      const il = this._wrapText(ctx, info, innerW, 2);
      for (const ln of il) { ctx.fillText(ln, Math.round(innerX), Math.round(y + (reviewLine ? 9 : 10))); y += reviewLine ? 13 : 15; }
      y += 2;
    });

    
    const scoreText = `${Math.round(this.shownScore)}`;
    ctx.fillStyle = C.paperInk;
    ctx.font = `bold ${portrait ? 34 : 36}px ${FONT.data}`;
    ctx.fillText(scoreText, Math.round(innerX), Math.round(y + 30));
    const sw2 = ctx.measureText(scoreText).width;
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `bold 11px ${FONT.body}`;
    ctx.fillText('分', Math.round(innerX + sw2 + 6), Math.round(y + 29));
    if (this.newBest) {
      this._paperTag(ctx, innerX + sw2 + 26, y + 8, 46, 18, { fill: C.paperHi, stroke: tokAlpha(C.cinnabar, 0.85), accent: C.cinnabar });
      ctx.fillStyle = C.cinnabar;
      ctx.font = `bold 10px ${FONT.body}`;
      ctx.textAlign = 'center';
      ctx.fillText('新纪录', Math.round(innerX + sw2 + 52), Math.round(y + 18));
      ctx.textAlign = 'left';
    }
    const goal = this._gradeGoal(s);
    if (goal && this.gradeK > 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = C.paperInkSoft;
      ctx.font = `11px ${FONT.body}`;
      ctx.fillText(`距 ${goal.grade} 级还差 ${goal.need} 分`, Math.round(innerX + innerW), Math.round(y + 26));
      ctx.textAlign = 'left';
    }
    y += portrait ? 46 : (compact ? 32 : 34);

    
    if (hasCause) {
      y = this._renderCauseCard(ctx, s, innerX, y, innerW, { compact: compact || !portrait, portrait });
    }

    
    if (!simpleSolo) {
    const statList = [
      ['击杀', `${s.kills}`],
      ['等级', `Lv ${s.level}`],
      ['存活', `${s.time.toFixed(1)}s`],
      ['连杀', `×${s.comboBest || 0}`],
    ];
    const statH = compact ? 38 : (portrait ? 52 : 40);
    const cellW = innerW / 4;
    ctx.save();
    ctx.fillStyle = tokAlpha(C.paperShadow, 0.55);
    ctx.fillRect(Math.round(innerX), Math.round(y), Math.round(innerW), 1);
    statList.forEach((it, i) => {
      const cx = innerX + cellW * (i + 0.5);
      if (i > 0) {
        ctx.fillStyle = tokAlpha(C.paperShadow, 0.42);
        ctx.fillRect(Math.round(innerX + cellW * i), Math.round(y + 8), 1, statH - 18);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = C.paperInkSoft;
      ctx.font = `bold 10px ${FONT.body}`;
      ctx.fillText(it[0], Math.round(cx), Math.round(y + 18));
      ctx.fillStyle = C.paperInk;
      ctx.font = `bold ${portrait ? 17 : 18}px ${FONT.data}`;
      ctx.fillText(it[1], Math.round(cx), Math.round(y + 40), cellW - 8);
    });
    brassTicks(ctx, innerX + 10, y + statH - 2, innerW - 20, Math.max(8, Math.min(14, Math.floor(innerW / 54))), {
      dir: 'up', len: 2.8, alpha: 0.42,
    });
    ctx.restore();
    y += statH + 8;
    }

    
    if (!simpleSolo && !s.players && !s.win) {
      const bits = [];
      if (s.nearMiss) {
        if (s.nearMiss.hpGap != null) bits.push(`差 ${s.nearMiss.hpGap} 血`);
        if (s.nearMiss.evoGap) {
          const egp = s.nearMiss.evoGap;
          bits.push(egp.ready ? `${egp.name}进化已就绪` : `差约 ${egp.seconds} 秒进化`);
        }
      }
      if (s.nextTip) bits.push(String(s.nextTip).replace(/^下局：/, ''));
      if (bits.length) {
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `bold 11px ${FONT.body}`;
        const ln = this._wrapText(ctx, `复盘 · ${bits.join(' · ')}`, innerW, 2);
        for (const l of ln) { ctx.fillText(l, Math.round(innerX), Math.round(y + 9)); y += 13; }
        y += 2;
      }
    }

    
    if (s.players) {
      s.players.forEach((pl, i) => {
        const parts = BUILD_LABEL.filter(([id]) => (pl.weapons[id] || 0) > 0)
          .map(([id, label]) => `${label}${pl.weapons[id]}`);
        if (pl.evolved) parts.push(`★${pl.evoNames && pl.evoNames.length ? pl.evoNames.join('/') : '进化'}`);
        parts.push(pl.wreck ? '残骸' : '幸存');
        const bw2 = this._bestWeapon(pl.weapons);
        const bestTag = bw2 ? ` · 最佳 ${bw2.name}${bw2.lv}` : '';
        const line = `${i === this._mvp ? 'MVP · ' : ''}P${i + 1} Lv${pl.level || 0} · 击杀 ${pl.kills || 0}${bestTag} · ${parts.join(' · ')}`;
        ctx.fillStyle = i === this._mvp || i === 0 ? C.paperInk : C.paperInkSoft;
        ctx.font = `bold 10px ${FONT.body}`;
        ctx.fillText(this._clipText(ctx, line, innerW), Math.round(innerX), Math.round(y + 10));
        y += 14;
      });
      y += 2;
    }

    
    const footerTop = Math.min((this._auxTop != null ? this._auxTop : (this._mainRow ? this._mainRow.y : sheet.y + sheet.h - pad - 48)) - 8, sheet.y + sheet.h - pad - 4);
    const avail = Math.max(64, footerTop - y);
    const hlH = Math.min(portrait ? 172 : 168, avail - (s.relics != null ? (portrait ? 26 : 20) : 4));
    if (!simpleSolo && hlH > 56) {
      const hlY = y;
      inkCut(ctx, { x: innerX, y: hlY, w: innerW, h: hlH }, 6);
      ctx.fillStyle = tokAlpha(C.paperHi, 0.72);
      ctx.fill();
      ctx.strokeStyle = tokAlpha(C.paperShadow, 0.9);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = C.cinnabar;
      ctx.fillRect(innerX + 1.5, hlY + 7, 2.5, hlH - 14);
      brassTicks(ctx, innerX + 12, hlY + hlH - 2, innerW - 24, Math.max(6, Math.min(14, Math.floor(innerW / 54))), {
        dir: 'up', len: 2.4, alpha: 0.38,
      });
      let hy = hlY + 8;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = tokAlpha(C.cinnabarDim, 0.9);
      ctx.font = `bold 10px ${FONT.body}`;
      ctx.fillText('本 局 航 迹', Math.round(innerX + 12), Math.round(hy + 8));
      hy += 15;
      const maxY = hlY + hlH - 8;

      
      const evoList = Array.isArray(s.evoList) ? s.evoList : [];
      if (evoList.length || (s.evoNames && s.evoNames.length)) {
        const items = evoList.length ? evoList
          : (s.evoNames || []).map((nm) => ({ id: '', name: nm }));
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `bold 9px ${FONT.body}`;
        ctx.fillText('进化武器', Math.round(innerX + 12), Math.round(hy + 8));
        hy += 12;
        const iconS = portrait ? 24 : 24;
        const rowH = iconS + 4;
        let ix = innerX + 12;
        const maxX = innerX + innerW - 12;
        for (const evo of items) {
          const nm = evo.name || '进化';
          ctx.font = `bold ${portrait ? 11 : 12}px ${FONT.body}`;
          const tw = ctx.measureText(nm).width;
          const itemW = iconS + 6 + Math.min(tw, 74) + 14;
          if (ix + itemW > maxX && ix > innerX + 12) { ix = innerX + 12; hy += rowH; }
          if (hy + rowH > maxY) break;
          this._paperTag(ctx, ix, hy, iconS + 4, iconS + 4, { fill: C.paper, stroke: tokAlpha(C.brassDim, 0.85), accent: C.cinnabar });
          const drawn = this._drawIcon(ctx, evo.id || '', ix + (iconS + 4) / 2, hy + (iconS + 4) / 2, iconS - 4, C.paperInk);
          if (!drawn) {
            ctx.fillStyle = C.cinnabar;
            ctx.font = `bold ${Math.round(iconS * 0.55)}px ${FONT.display}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(Array.from(nm)[0] || '进', Math.round(ix + (iconS + 4) / 2), Math.round(hy + (iconS + 4) / 2 + 1));
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
          }
          ctx.fillStyle = C.paperInk;
          ctx.font = `bold ${portrait ? 11 : 12}px ${FONT.body}`;
          ctx.fillText(nm, Math.round(ix + iconS + 8), Math.round(hy + (iconS + 4) / 2 + 4), Math.max(40, maxX - ix - iconS - 8));
          ix += itemW;
        }
        hy += rowH + 2;
      }

      
      const badges = [];
      if (s.bossKilled) badges.push({ label: `斩杀巨兽 · ${s.bossName || '终局海兽'}`, accent: C.cinnabar, glyph: '兽' });
      if (s.anomaly && s.anomaly.name) badges.push({ label: `异象 · ${s.anomaly.name}`, accent: C.brassDim });
      if (s.spectacle && s.spectacle.fired) {
        badges.push({ label: `奇观 · ${s.spectacle.name}${s.spectacle.activated ? ' · 已触发' : ''}`, accent: C.brass });
      }
      if (badges.length) {
        let bx = innerX + 12;
        const maxX = innerX + innerW - 12;
        const bh = 20;
        for (const bd of badges) {
          ctx.font = `bold 10px ${FONT.body}`;
          const tw = ctx.measureText(bd.label).width;
          const bw = Math.min(maxX - innerX - 24, tw + 26 + ((bd.icon || bd.glyph) ? 14 : 0));
          if (bx + bw > maxX && bx > innerX + 12) { bx = innerX + 12; hy += bh + 4; }
          if (hy + bh > maxY) break;
          this._paperTag(ctx, bx, hy, bw, bh, { fill: C.paperHi, stroke: tokAlpha(C.paperShadow, 0.95), accent: bd.accent });
          let tx = bx + 12;
          if (bd.glyph) {
            inkSeal(ctx, bx + 12, hy + bh / 2, 15, bd.glyph, { color: C.cinnabar, ink: C.bone, alpha: 0.95, rotate: -0.04 });
            tx = bx + 21;
          } else if (bd.icon) {
            if (this._drawIcon(ctx, bd.icon, bx + 12, hy + bh / 2, 13, C.paperInk)) tx = bx + 20;
          }
          ctx.fillStyle = C.paperInk;
          ctx.font = `bold 10px ${FONT.body}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(bd.label, Math.round(tx), Math.round(hy + bh / 2 + 1), Math.max(20, bx + bw - tx - 8));
          bx += bw + 6;
        }
        hy += bh + 6;
      }

      
      const wv = s.weapons || {};
      const owned = BUILD_LABEL.map(([id]) => id).filter((id) => (wv[id] || 0) > 0);
      if (owned.length && hy + 34 <= maxY) {
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `bold 9px ${FONT.body}`;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText('构筑', Math.round(innerX + 12), Math.round(hy + 9));
        let bx = innerX + 42;
        const cw2 = compact ? 26 : 28, gap2 = 5;
        const maxX = innerX + innerW - 12;
        for (const id of owned) {
          if (bx + cw2 > maxX) break;
          const lv = wv[id] | 0;
          const gold = lv >= 5;
          this._paperTag(ctx, bx, hy, cw2, 26, {
            fill: gold ? C.paperHi : C.paper,
            stroke: gold ? tokAlpha(C.cinnabar, 0.85) : tokAlpha(C.brassDim, 0.8),
            accent: gold ? C.cinnabar : null,
          });
          const drawn = this._drawIcon(ctx, id, bx + cw2 / 2, hy + 12, 16, C.paperInk);
          if (!drawn) {
            const gl = BUILD_LABEL.find(([bid]) => bid === id);
            ctx.fillStyle = C.paperInk;
            ctx.font = `bold 11px ${FONT.body}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(gl ? gl[1] : id.slice(0, 1), bx + cw2 / 2, hy + 12);
          }
          ctx.fillStyle = gold ? C.cinnabar : C.paperInkSoft;
          ctx.font = `bold 9px ${FONT.data}`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(String(lv), bx + cw2 - 3, hy + 24);
          bx += cw2 + gap2;
        }
        hy += 32;
      }
    }
    y = simpleSolo ? y : Math.min(footerTop, y + hlH + 8);

    
    const bossTag = s.bossRelics > 0 ? `（含巨兽 +${s.bossRelics}）` : '';
    const lbTag = s.lb && !coop
      ? (s.lb.rank ? ` · 本机今日第${s.lb.rank}` : (s.lb.best ? ` · 本机今日最佳 ${s.lb.best.score}` : ''))
      : '';
    const codexNames = this._codexNames || [];
    const codexTag = this.codexNew > 0
      ? (w < 480
        ? ` · 图鉴 +${this.codexNew}`
        : ` · 图鉴解锁 +${this.codexNew}${codexNames.length ? `（${codexNames.slice(0, 2).join(' / ')}${codexNames.length > 2 ? ` 等${codexNames.length}项` : ''}）` : ''}`)
      : '';
    const dly = s.daily;
    let dailyTag = '';
    let dailyClaim = '';
    if (dly) {
      if (dly.claimable) dailyClaim = `今日目标 ${dly.done}/${dly.total} 达成 · 点此领取 +${dly.reward} 遗物`;
      else if (dly.done > 0) dailyTag = `今日目标 ${dly.done}/${dly.total}${dly.done >= dly.total ? ' 已领取' : ''}`;
    }
    let relicMain = `打捞遗物 +${s.relics}${s.doubled ? ' ×2' : ''}${bossTag}（累计 ${s.totalRelics}）`;
    if (dailyTag) relicMain += ` · ${dailyTag}`;
    let relicSub = `${codexTag}${lbTag}`.replace(/^ · /, '');
    const noticeHere = !!(this.notice && !this._noticeQuiet && !s.online);
    if (y + 16 <= sheet.y + sheet.h - pad - 44) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `12px ${FONT.body}`;
      if (noticeHere) {
        ctx.fillStyle = C.cinnabar;
        ctx.fillText(this._clipText(ctx, this.notice, innerW), Math.round(innerX), Math.round(y + 13));
      } else if (dailyClaim) {
        ctx.fillStyle = C.cinnabar;
        const shown = this._clipText(ctx, dailyClaim, innerW);
        ctx.fillText(shown, Math.round(innerX), Math.round(y + 13));
        const tw = Math.min(ctx.measureText(shown).width, innerW);
        this._dailyHit = { x: innerX - 6, y: y - 8, w: tw + 12, h: 44 };
      } else if (s.online && s.pvp) {
        const p = s.pvp;
        ctx.fillStyle = C.paperInk;
        ctx.font = `bold 12px ${FONT.body}`;
        ctx.fillText(this._clipText(ctx, `比分 ${p.selfName || '我方'} ${p.selfScore || 0} : ${p.enemyScore || 0} ${p.enemyName || '对手'}`, innerW), Math.round(innerX), Math.round(y + 13));
      } else {
        ctx.fillStyle = s.relics > 0 ? C.cinnabarDim : C.paperInkSoft;
        const line = this._clipText(ctx, relicMain + (relicSub ? ` · ${relicSub}` : ''), innerW);
        ctx.fillText(line, Math.round(innerX), Math.round(y + 13));
      }
    }

    
    for (const b of this.buttons) {
      if (b.id === 'again' || b.id === 'menu') continue;
      if (b.text) {
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `11px ${FONT.body}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.label, Math.round(b.x + b.w / 2), Math.round(b.y + b.h / 2 + 1));
        continue;
      }
      const accent = b.id === 'endgame' ? C.cinnabar : (b.id === 'revive' ? C.brass : C.brassDim);
      this._chipText(ctx, b.label, b.x, b.y, b.w, b.h, {
        fill: b.id === 'endgame' ? C.paperHi : C.paper,
        stroke: tokAlpha(b.id === 'endgame' ? C.cinnabar : C.brassDim, 0.85),
        accent,
        color: b.id === 'endgame' ? C.cinnabar : C.paperInk,
        size: b.aux ? 11 : 12,
        ticks: b.id === 'endgame',
      });
    }
    for (const b of this.buttons) {
      if (b.id !== 'again' && b.id !== 'menu') continue;
      const disabled = !!b.disabled;
      if (b.primary) {
        PrimaryButton(ctx, b, {
          label: b.label,
          state: disabled ? 'disabled' : 'default',
          labelSize: compact ? 14 : (portrait ? 16 : 15),
          arrow: false,
        });
      } else {
        SecondaryButton(ctx, b, {
          label: b.label,
          tone: 'paper',
          state: disabled ? 'disabled' : 'default',
          size: compact ? 13 : (portrait ? 15 : 14),
          borderAlpha: 0.82,
        });
      }
    }

    ctx.restore();

    
    const veil = transitionAlpha(k);
    if (veil > 0.002) {
      ctx.save();
      ctx.fillStyle = tokAlpha(C.inkWash, Math.min(0.96, veil));
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  
  _causeMeta(key) {
    switch (key) {
      case 'shark': return { glyph: '鲨', color: C.paperInkSoft, img: 'cause_shark' };
      case 'puffer': return { glyph: '豚', color: C.paperInkSoft, img: 'cause_puffer' };
      case 'angler': return { glyph: '鮟', color: C.paperInkSoft, img: 'cause_angler' };
      case 'summon': return { glyph: '巢', color: C.paperInkSoft, img: 'cause_summon' };
      case 'fish': return { glyph: '群', color: C.paperInkSoft, img: 'cause_fish' };
      case 'cannon': return { glyph: '炮', color: C.paperInkSoft, img: 'cause_cannon' };
      case 'storm': return { glyph: '风', color: C.paperInkSoft, img: 'cause_storm' };
      case 'surge': return { glyph: '涌', color: C.paperInkSoft, img: 'cause_surge' };
      case 'corrosion': return { glyph: '蚀', color: C.paperInkSoft, img: 'cause_corrosion' };
      case 'tentacle': return { glyph: '须', color: C.paperInkSoft, img: 'cause_tentacle' };
      case 'elite': return { glyph: '精', color: C.paperInkSoft, img: 'cause_fish' };
      case 'boss': return { glyph: '兽', color: C.cinnabar, img: 'cause_boss' };
      default: return { glyph: '沉', color: C.paperInkSoft };
    }
  }

  _clipText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  _renderCauseCard(ctx, s, x, y, w, opts = {}) {
    const meta = this._causeMeta(s.causeKey);
    const compact = !!opts.compact;
    const portrait = !!opts.portrait;
    const is = compact ? 24 : 28;
    ctx.save();
    ctx.font = `11px ${FONT.body}`;
    const tipLines = this._wrapText(ctx, s.tip || '', w - is - 34, 2);
    const ch = Math.max(compact ? 44 : 54, (compact ? 28 : 34) + tipLines.length * 14);
    this._paperTag(ctx, x, y, w, ch, {
      fill: C.paperHi,
      stroke: s.causeKey === 'boss' ? tokAlpha(C.cinnabar, 0.9) : tokAlpha(C.paperShadow, 0.95),
      accent: s.causeKey === 'boss' ? C.cinnabar : C.brassDim,
    });
    const ix = x + 12, iy = y + (ch - is) / 2;
    inkCut(ctx, { x: ix, y: iy, w: is, h: is }, 4);
    ctx.fillStyle = C.paper;
    ctx.fill();
    ctx.strokeStyle = tokAlpha(C.brassDim, 0.8);
    ctx.lineWidth = 1;
    ctx.stroke();
    const img = meta.img && this.images && this.images.get ? this.images.get(meta.img) : null;
    if (img) {
      const sp = _tintIcon(img, is - 4, is - 4, C.paperInk);
      if (sp) ctx.drawImage(sp, ix + 2, iy + 2, is - 4, is - 4);
      else {
        ctx.fillStyle = meta.color;
        ctx.font = `bold 15px ${FONT.display}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(meta.glyph, ix + is / 2, iy + is / 2 + 1);
      }
    } else {
      ctx.fillStyle = meta.color;
      ctx.font = `bold 15px ${FONT.display}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(meta.glyph, ix + is / 2, iy + is / 2 + 1);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `bold 9px ${FONT.body}`;
    ctx.fillText('沉 船 原 因', Math.round(ix + is + 10), Math.round(y + (compact ? 13 : 16)));
    ctx.fillStyle = s.causeKey === 'boss' ? C.cinnabar : C.paperInk;
    ctx.font = `bold ${portrait ? 13 : 14}px ${FONT.display}`;
    ctx.fillText(this._clipText(ctx, s.cause || '船体耗尽', w - is - 34), Math.round(ix + is + 10), Math.round(y + (compact ? 28 : 32)));
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `11px ${FONT.body}`;
    tipLines.forEach((ln, i) => ctx.fillText(ln, Math.round(ix + is + 10), Math.round(y + (compact ? 42 : 47) + i * 14)));
    ctx.restore();
    return y + ch + 8;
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
