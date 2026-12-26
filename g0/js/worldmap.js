

import {
  WORLD, REGION_ORDER, REGIONS, CLUES, CLUE_ORDER, STORY, storyForRegion, clueForRegion,
} from './worlddata.js';
import { TIDE_TIERS, clampTide, tideTierInfo, tideDiffText } from './tide.js';
import { COLOR as C, FONT, TYPE, SPACE, RADIUS, alpha } from './design/tokens.js';
import {
  PaperCard, InkCard, PrimaryButton, SecondaryButton, cutPath, seal, brassNail, Bar, hit as inkHit,
} from './design/components.js';
import { SPECTACLES } from './spectacles.js';


const ANOMALY_POOL_NAMES = ['逆潮', '雷暴', '血月', '鱼汛', '沉雾', '金潮'];

function snapText(ctx, text, x, y, maxW) {
  const sx = Math.round(x), sy = Math.round(y);
  if (maxW === undefined) ctx.fillText(text, sx, sy);
  else ctx.fillText(text, sx, sy, maxW);
}

function clipText(ctx, text, x, y, maxW) {
  const s = String(text == null ? '' : text);
  if (ctx.measureText(s).width <= maxW) { snapText(ctx, s, x, y); return; }
  let out = s;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1);
  snapText(ctx, `${out}…`, x, y);
}

function wrapText(ctx, text, maxW, maxLines = 3) {
  const chars = String(text == null ? '' : text);
  const lines = [];
  let line = '';
  for (const ch of chars) {
    if (ch === '\n') { lines.push(line); line = ''; continue; }
    const test = line + ch;
    if (line && ctx.measureText(test).width > maxW) { lines.push(line); line = ch; }
    else line = test;
    if (lines.length >= maxLines) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

function inRect(x, y, r, tol = 0) {
  return !!r && x >= r.x - tol && x <= r.x + r.w + tol && y >= r.y - tol && y <= r.y + r.h + tol;
}

const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeInOut = (t) => { const u = clamp01(t); return u * u * (3 - 2 * u); };

export class WorldMap {
  constructor(save, images = null) {
    this.save = save;
    this.images = images;
    this.mode = 'story';
    this.sel = null;
    this.time = 0;
    this.vw = 0; this.vh = 0; this.w = 0; this.h = 0;
    this.safe = { top: 0, left: 0, right: 0, bottom: 0 };
    this.regionRects = {};
    this.clueRects = {};
    this.routeCards = [];
    this.tabs = [];
    this.quickRows = [];
    this.randomRect = null;
    this.launchRect = null;
    this.backRect = null;
    this.tideRects = [];
    this.tideBlock = null;
    this.notice = null;
    this.storyCard = null;
    this.storyRect = null;
    this.storyBtn = null;
    this.voyage = null;
    this._p20Warm = false;
    this._paperT = 0;
    this.selectRecommended();
  }

  _ensureArts() {
    if (this._p20Warm || !this.images || !this.images.ensureP20Group) return;
    this._p20Warm = true;
    try { this.images.ensureP20Group(['maps', 'anomalies']); } catch (e) {  }
  }

  _atlasFrame(ctx, id, x, y, w, h, opts = {}) {
    const atlas = this.images && this.images.p20;
    if (!atlas || typeof atlas.drawFrame !== 'function') return false;
    try { return atlas.drawFrame(ctx, id, x, y, w, h, opts); } catch (e) { return false; }
  }

  openStory(id, opts = {}) {
    const node = STORY[id];
    if (!node) return false;
    const mode = opts.mode || 'info';
    this.storyCard = {
      ...node,
      mode,
      footer: mode === 'launch' ? (node.footer || '启航') : (node.kind === 'clear' ? node.footer : '继续'),
      ending: !!node.ending,
      regionId: opts.regionId || node.region,
      quick: !!opts.quick,
    };
    this._layout();
    return true;
  }

  storyOpen() { return !!this.storyCard; }

  _closeStory(mark = true) {
    const card = this.storyCard;
    this.storyCard = null;
    if (card && mark && this.save && this.save.markStory) {
      if (this.save.markStory(card.id) && this.save.save) this.save.save();
    }
    this._layout();
    return card;
  }

  sync(save) {
    if (save) this.save = save;
    const s = this.sel;
    if (s && s.type === 'region' && !this.save.region(s.id)) this.selectRecommended();
    if (s && s.type === 'clue' && !CLUES[s.id]) this.selectRecommended();
  }

  selectRecommended() {
    const rec = this.save && this.save.recommended ? this.save.recommended() : null;
    this.sel = rec ? { type: rec.type, id: rec.id } : { type: 'region', id: REGION_ORDER[0] };
  }

  selectRegion(id) {
    if (!REGION_ORDER.includes(id)) return;
    this.sel = { type: 'region', id };
  }

  setViewport(vw, vh, safe) {
    this.vw = Math.max(1, vw);
    this.vh = Math.max(1, vh);
    const s = safe || this.safe || {};
    this.safe = s;
    this.w = Math.max(300, vw - (s.left || 0) - (s.right || 0));
    this.h = Math.max(260, vh - (s.top || 0) - (s.bottom || 0));
    this._layout();
  }

  update(dt) {
    this.time += dt;
    if (this.notice) {
      this.notice.t -= dt;
      if (this.notice.t <= 0) this.notice = null;
    }
    if (this.voyage) {
      this.voyage.t += dt;
      if (this.voyage.t >= this.voyage.dur) {
        const cb = this.voyage.cb;
        this.voyage = null;
        if (typeof cb === 'function') cb();
      }
    }
  }

  beginVoyage(toId, cb) {
    if (this.voyage) return false;
    const card = this.routeCards.find((c) => c.id === toId);
    if (!card) return false;
    const to = { x: card.x + card.w / 2, y: card.y + card.h / 2 };
    const from = { x: this.mapRect.x + 28, y: this.mapRect.y + this.mapRect.h - 28 };
    const dx = to.x - from.x, dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const bow = Math.min(64, len * 0.18) * ((toId.length & 1) ? 1 : -1);
    const ctrl = { x: (from.x + to.x) / 2 - (dy / len) * bow, y: (from.y + to.y) / 2 + (dx / len) * bow };
    this.voyage = { toId, from, to, ctrl, t: 0, dur: 0.8, cb: cb || null };
    this.sel = { type: 'region', id: toId };
    this._layout();
    return true;
  }

  _say(text) {
    if (!text) return;
    this.notice = { text: String(text), t: 2.6, age: 0 };
  }

  _spectacleOf(id) {
    const r = REGIONS[id];
    return (r && SPECTACLES[r.bossId]) || null;
  }

  _anomalyPoolText() {
    return ANOMALY_POOL_NAMES.join(' / ');
  }

  _regionStatus(id) {
    const st = (this.save && this.save.region(id)) || { state: 'unknown', progress: 0, cleared: false };
    const quick = this.mode === 'quick';
    const max = WORLD.surveyMax;
    const prog = Math.max(0, Math.min(max, st.progress | 0));
    const located = st.state !== 'unknown';
    const launchableQuick = st.state === 'surveyed';
    const launchableStory = located && this.save.isLaunchable(id);
    const unlocked = quick ? launchableQuick : launchableStory;
    let condition = '';
    let progressText = `${prog}/${max}`;
    let bar = prog / max;
    let clue = null;
    if (quick) {
      if (!unlocked) {
        condition = '先在剧情航路完成初次测绘';
      } else {
        condition = '已测绘 · 可快速启航';
      }
    } else if (st.state === 'unknown') {
      clue = clueForRegion(id);
      if (clue) {
        const cp = this.save.clueProgress ? this.save.clueProgress(clue.id) : 0;
        condition = `追查线索「${clue.title}」定位`;
        progressText = `${cp}/${clue.total}`;
        bar = clue.total ? cp / clue.total : 0;
      } else {
        condition = '先完成前置航线定位';
      }
    } else if (!launchableStory) {
      const prev = this.save.prevOf ? this.save.prevOf(id) : null;
      const pst = prev && this.save.region ? this.save.region(prev) : null;
      const done = pst && pst.cleared ? 1 : 0;
      condition = `先通关「${prev ? REGIONS[prev].name : '前置海图'}」`;
      progressText = `${done}/1`;
      bar = done;
    } else {
      condition = st.cleared ? '已通关 · 可反复启航' : (st.state === 'surveyed' ? '已测绘 · 可反复启航' : '已定位 · 可启航');
    }
    const stateWord = quick
      ? (unlocked ? '可快航' : '未测绘')
      : (st.state === 'unknown' ? '未定位' : st.cleared ? '已通关' : (st.state === 'surveyed' ? '已测绘' : (unlocked ? '可启航' : '未解锁')));
    return { id, st, stState: st.state, quick, prog, max, unlocked, condition, progressText, bar, clue, stateWord };
  }

  
  _layout() {
    const w = this.w, h = this.h;
    const portrait = w < h * 1.05;
    this.portrait = portrait;
    const pad = portrait ? 12 : 16;
    this.pad = pad;
    const topH = portrait ? 108 : 74;
    this.topH = topH;
    this.topRect = { x: 0, y: 0, w, h: topH };
    this.backRect = portrait
      ? { x: w - pad - 96, y: 6, w: 96, h: 42 }
      : { x: w - pad - 108, y: 15, w: 108, h: 44 };

    if (portrait) {
      const tw = (w - pad * 2 - 8) / 2;
      this.tabs = [
        { id: 'story', label: '剧情航路', x: pad, y: 58, w: tw, h: 44 },
        { id: 'quick', label: '快速航行', x: pad + tw + 8, y: 58, w: tw, h: 44 },
      ];
    } else {
      const tw = 104;
      const tx = pad + 232;
      this.tabs = [
        { id: 'story', label: '剧情航路', x: tx, y: 15, w: tw, h: 44 },
        { id: 'quick', label: '快速航行', x: tx + tw + 8, y: 15, w: tw, h: 44 },
      ];
    }

    if (portrait) {
      const mapH = Math.max(236, Math.min(360, h * 0.40));
      this.mapRect = { x: pad, y: topH + 8, w: w - pad * 2, h: mapH };
      const py = this.mapRect.y + this.mapRect.h + 8;
      this.panelRect = { x: pad, y: py, w: w - pad * 2, h: Math.max(150, h - py - pad - 34) };
    } else {
      const panelW = Math.min(400, Math.max(300, w * 0.32));
      this.mapRect = { x: pad, y: topH + 8, w: w - panelW - pad * 2 - 10, h: h - topH - 8 - pad - 38 };
      this.panelRect = { x: pad + this.mapRect.w + 10, y: this.mapRect.y, w: panelW, h: this.mapRect.h };
    }
    this.objective = { x: pad, y: h - 28, w: w - pad * 2, h: 22 };

    this._layoutRouteCards();
    this._layoutDetailButtons();
    this._layoutStory();
  }

  _layoutRouteCards() {
    const mr = this.mapRect;
    const pad = 10;
    const captionH = 26;
    const bottomReserve = 46;
    const area = { x: mr.x + pad, y: mr.y + captionH, w: mr.w - pad * 2, h: mr.h - captionH - pad - bottomReserve };
    const cards = [];
    if (this.portrait) {
      const gap = 8;
      const cols = 2;
      const cw = (area.w - gap) / cols;
      const ch = (area.h - gap * 2) / 3;
      REGION_ORDER.forEach((id, i) => {
        const row = Math.floor(i / cols), col = i % cols;
        const x = row === 2 ? area.x + (area.w - cw) / 2 : area.x + col * (cw + gap);
        cards.push({ id, x, y: area.y + row * (ch + gap), w: cw, h: ch });
      });
    } else if (area.w >= 700) {
      const gap = 10;
      const cw = (area.w - gap * 4) / 5;
      const ch = Math.min(168, area.h - 24);
      REGION_ORDER.forEach((id, i) => {
        const wave = (i % 2 ? 10 : -10);
        cards.push({ id, x: area.x + i * (cw + gap), y: area.y + (area.h - ch) / 2 + wave, w: cw, h: ch });
      });
    } else {
      const gap = 8;
      const cols = 3;
      const cw = (area.w - gap * 2) / cols;
      const ch = (area.h - gap) / 2;
      REGION_ORDER.forEach((id, i) => {
        const row = Math.floor(i / cols), col = i % cols;
        const count = row === 0 ? 3 : 2;
        const total = count * cw + (count - 1) * gap;
        const sx = area.x + (area.w - total) / 2;
        cards.push({ id, x: sx + col * (cw + gap), y: area.y + row * (ch + gap), w: cw, h: ch });
      });
    }
    this.routeCards = cards;
    this.regionRects = {};
    for (const c of cards) this.regionRects[c.id] = { x: c.x, y: c.y, w: c.w, h: c.h };
    this.quickRows = cards.slice();
    this.clueRects = {};
  }

  _selectedRegionId() {
    if (!this.sel) return null;
    if (this.sel.type === 'region') return this.sel.id;
    if (this.sel.type === 'clue' && CLUES[this.sel.id]) return CLUES[this.sel.id].leads;
    return null;
  }

  _layoutDetailButtons() {
    const p = this.panelRect;
    this.launchRect = null;
    this.tideRects = [];
    this.tideBlock = null;
    this.randomRect = null;
    const selRegion = this.sel && this.sel.type === 'region' ? this.sel.id : null;
    if (selRegion) {
      const st = this._regionStatus(selRegion);
      if (st.unlocked) {
        this.launchRect = { x: p.x + 12, y: p.y + p.h - 56, w: p.w - 24, h: 46 };
      }
    }
    if (this.mode === 'quick') {
      const mr = this.mapRect;
      const rw = 100;
      const rx = this.portrait ? mr.x + 42 : mr.x + (mr.w - rw) / 2;
      this.randomRect = { x: rx, y: mr.y + mr.h - 38, w: rw, h: 28 };
    }
    if (selRegion && this.save) {
      const st = this._regionStatus(selRegion);
      const visible = st.unlocked;
      if (visible) {
        const gap = 8;
        const bw = (p.w - 24 - gap * 2) / 3;
        const bh = 36;
        const baseY = (this.launchRect ? this.launchRect.y : p.y + p.h - 8) - 8 - bh;
        const labelY = baseY - (this.portrait ? 15 : 18);
        this.tideBlock = { x: p.x + 12, y: labelY, w: p.w - 24, h: baseY + bh - labelY };
        for (let i = 0; i < 3; i++) {
          this.tideRects.push({ x: p.x + 12 + i * (bw + gap), y: baseY, w: bw, h: bh, tier: i });
        }
      }
    }
  }

  _layoutStory() {
    this.storyRect = null;
    this.storyBtn = null;
    if (!this.storyCard) return;
    const w = this.w, h = this.h;
    const cw = Math.min(this.portrait ? w - 28 : 600, Math.max(280, w - 40));
    const ch = Math.min(this.portrait ? 340 : 350, Math.max(240, h - 52));
    const cx = (w - cw) / 2;
    const cy = Math.max(14, (h - ch) / 2 - 6);
    this.storyRect = { x: cx, y: cy, w: cw, h: ch };
    this.storyBtn = { x: cx + cw - 124, y: cy + ch - 58, w: 108, h: 44 };
  }

  
  onTap(x, y) {
    if (this.storyCard) {
      if (this.storyBtn && inkHit(this.storyBtn, x, y, 0, 44)) {
        const card = this._closeStory(true);
        if (card && card.mode === 'launch') {
          return { type: 'launch', regionId: card.regionId, quick: !!card.quick };
        }
      }
      return null;
    }
    if (this.voyage) return null;
    if (inRect(x, y, this.backRect)) return { type: 'back' };
    for (const t of this.tabs) {
      if (inkHit(t, x, y, 0, 44)) {
        this.mode = t.id;
        if (this.mode === 'quick') {
          const surveyed = this.save ? this.save.surveyedRegions() : [];
          const keep = this.sel && this.sel.type === 'region' && surveyed.includes(this.sel.id);
          if (!keep) this.sel = surveyed.length ? { type: 'region', id: surveyed[0] } : { type: 'region', id: REGION_ORDER[0] };
        } else if (this.mode === 'story') {
          this.selectRecommended();
        }
        this._layout();
        return null;
      }
    }
    for (const tr of this.tideRects || []) {
      if (inkHit(tr, x, y, 0, 44)) {
        const id = this._selectedRegionId();
        if (id && this.save && this.save.setTide) {
          this.save.setTide(id, clampTide(tr.tier));
          if (this.save.save) this.save.save();
          const ti = TIDE_TIERS[clampTide(tr.tier)];
          this._say(`潮汐已切到「${ti.name} ${ti.tag}」`);
        }
        return null;
      }
    }

    
    for (const card of this.routeCards) {
      if (!inkHit(card, x, y, 0, 44)) continue;
      this.selectRegion(card.id);
      this._layout();
      const st = this._regionStatus(card.id);
      const r = REGIONS[card.id];
      if (!st.unlocked) {
        this._say(`未解锁 · ${r.name} · ${st.condition} · 进度 ${st.progressText}`);
      } else if (this.launchRect) {
        this._say(`已选 · ${r.name} · ${st.condition} · 点击下方启航`);
      } else {
        this._say(`${r.name} · ${st.condition}`);
      }
      return null;
    }

    if (this.mode === 'quick' && this.randomRect && inkHit(this.randomRect, x, y, 0, 44)) {
      const surveyed = this.save.surveyedRegions();
      if (surveyed.length) {
        const id = surveyed[Math.floor(Math.random() * surveyed.length)];
        this.selectRegion(id);
        this._layout();
        return { type: 'launch', regionId: id, quick: true };
      }
      this._say('还没有已测绘海图，先在剧情航路完成一次初次测绘');
      return null;
    }

    if (this.launchRect && inkHit(this.launchRect, x, y, 0, 44)) {
      if (this.sel && this.sel.type === 'region') {
        const st = this._regionStatus(this.sel.id);
        if (!st.unlocked) {
          this._say(`未解锁 · ${REGIONS[this.sel.id].name} · ${st.condition}`);
          return null;
        }
        return { type: 'launch', regionId: this.sel.id, quick: this.mode === 'quick' };
      }
    }
    
    if (inRect(x, y, this.panelRect)) {
      const id = this._selectedRegionId();
      if (id) {
        const st = this._regionStatus(id);
        if (!st.unlocked) this._say(`未解锁 · ${st.condition} · 进度 ${st.progressText}`);
      }
    }
    return null;
  }

  
  render(ctx) {
    const w = this.w, h = this.h;
    if (!w || !h) return;
    this._ensureArts();
    
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, C.ink); g.addColorStop(0.55, C.ink2); g.addColorStop(1, C.inkWash);
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = alpha(C.wave, 0.07 - i * 0.018);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 18) {
        const y = h * (0.62 + i * 0.1) + Math.sin(x * 0.012 + this.time * 0.5 + i) * 7;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    this._renderTop(ctx);
    this._renderRouteBoard(ctx);
    this._renderDetail(ctx);
    this._renderObjective(ctx);
    if (this.notice) this._renderNotice(ctx);
    if (this.storyCard) this._renderStoryCard(ctx);
    ctx.restore();
  }

  _renderTop(ctx) {
    const w = this.w, topH = this.topH, pad = this.pad;
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, 0, topH);
    g.addColorStop(0, alpha(C.inkWash, 0.98));
    g.addColorStop(1, alpha(C.ink2, 0.86));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, topH);
    ctx.fillStyle = alpha(C.brass, 0.35);
    ctx.fillRect(0, topH - 1, w, 1);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.bone;
    ctx.font = `bold ${this.portrait ? 19 : 23}px ${FONT.display}`;
    snapText(ctx, '海图 · 航路图', pad + 2, this.portrait ? 32 : 42);
    ctx.fillStyle = alpha(C.brass, 0.78);
    ctx.font = `10px ${FONT.body}`;
    if (!this.portrait) {
      snapText(ctx, '五片海 · 一条航路 · 奇观与异象', pad + 2, 58);
    }

    // 长夜灯下 · 字幕式页签：无底框，选中 = 亮字 + 暖色灯线
    for (const t of this.tabs) {
      const active = this.mode === t.id;
      const press = this.pressed === t.id;
      if (active) {
        const tg = ctx.createLinearGradient(t.x, 0, t.x + t.w, 0);
        tg.addColorStop(0, alpha(C.brass, 0.16)); tg.addColorStop(1, alpha(C.brass, 0.02));
        ctx.fillStyle = tg;
        ctx.fillRect(t.x, t.y, t.w, t.h);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? C.bone : (press ? C.brassHi : alpha(C.boneDim, 0.68));
      ctx.font = `${active ? '600 ' : ''}${this.portrait ? 13 : 14}px ${active ? FONT.display : FONT.body}`;
      snapText(ctx, t.label, t.x + t.w / 2, t.y + t.h / 2 + 1);
      if (active) {
        ctx.fillStyle = C.brassHi;
        ctx.fillRect(t.x + 8, t.y + t.h - 2, t.w - 16, 2);
      }
    }

    SecondaryButton(ctx, this.backRect, {
      label: '收帆回港', tone: 'dark', size: 12,
      state: this.pressed === 'back' ? 'pressed' : 'default', arrow: false, cut: 7,
    });
    ctx.restore();
  }

  _drawRouteLines(ctx, cards) {
    if (cards.length < 2) return;
    for (let i = 0; i < cards.length - 1; i++) {
      const a = cards[i], b = cards[i + 1];
      const ax = a.x + a.w / 2, ay = a.y + a.h * 0.55;
      const bx = b.x + b.w / 2, by = b.y + b.h * 0.55;
      const mx = (ax + bx) / 2, my = (ay + by) / 2 + ((i % 2) ? 18 : -18);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = alpha(C.brass, 0.36);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([2, 7]);
      ctx.lineDashOffset = -this.time * 8;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(mx, my, bx, by);
      ctx.stroke();
      ctx.setLineDash([]);
      
      const p = {
        x: 0.25 * ax + 0.5 * mx + 0.25 * bx,
        y: 0.25 * ay + 0.5 * my + 0.25 * by,
      };
      const ang = Math.atan2(by - ay, bx - ax);
      ctx.strokeStyle = alpha(C.cinnabar, 0.62);
      ctx.lineWidth = 1.4;
      const ex = bx + (a.x - b.x) * 0.08;
      const ey = by + (a.y - b.y) * 0.06;
      ctx.beginPath();
      ctx.moveTo(ex + Math.cos(ang + 2.5) * 6, ey + Math.sin(ang + 2.5) * 6);
      ctx.lineTo(ex, ey);
      ctx.lineTo(ex + Math.cos(ang - 2.5) * 6, ey + Math.sin(ang - 2.5) * 6);
      ctx.stroke();
      void p;
      ctx.restore();
    }
  }

  _renderRouteBoard(ctx) {
    const mr = this.mapRect;
    // 长夜灯下 · 海图：无卡片无切角，只有一层深潭水色 + 极淡的冷色经纬虚线
    ctx.save();
    const mg = ctx.createLinearGradient(0, mr.y, 0, mr.y + mr.h);
    mg.addColorStop(0, alpha(C.ink2, 0.0));
    mg.addColorStop(0.5, alpha(C.ink2, 0.34));
    mg.addColorStop(1, alpha(C.inkWash, 0.36));
    ctx.fillStyle = mg;
    ctx.fillRect(mr.x, mr.y, mr.w, mr.h);
    ctx.beginPath(); ctx.rect(mr.x, mr.y, mr.w, mr.h); ctx.clip();
    ctx.strokeStyle = alpha(C.wave, 0.085);
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 7]);
    for (let x = mr.x + 32; x < mr.x + mr.w; x += 56) {
      ctx.beginPath(); ctx.moveTo(x, mr.y); ctx.lineTo(x, mr.y + mr.h); ctx.stroke();
    }
    for (let y = mr.y + 28; y < mr.y + mr.h; y += 48) {
      ctx.beginPath(); ctx.moveTo(mr.x, y); ctx.lineTo(mr.x + mr.w, y); ctx.stroke();
    }
    ctx.setLineDash([]);
    
    this._drawRouteLines(ctx, this.routeCards);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `bold 10px ${FONT.body}`;
    const cap = this.mode === 'story' ? '五片海 · 航路选择（点选查看 / 未解锁显示条件与进度）' : '快速航行 · 仅已测绘海图可直启';
    clipText(ctx, cap, mr.x + 14, mr.y + 18, mr.w - 170);

    
    this._drawCompass(ctx, mr);

    for (const card of this.routeCards) this._drawRouteCard(ctx, card);
    if (this.voyage) this._drawVoyage(ctx);
    ctx.restore();

    if (this.mode === 'quick' && this.randomRect) {
      SecondaryButton(ctx, this.randomRect, {
        label: '随机启航', tone: 'dark', size: 11, arrow: false, cut: 6,
        state: this.pressed === 'random' ? 'pressed' : 'default',
      });
    }
  }

  _drawCompass(ctx, mr) {
    const cx = mr.x + 26, cy = mr.y + mr.h - 23;
    ctx.save();
    ctx.strokeStyle = alpha(C.paperInk, 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, 11, 0, TAU); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 15); ctx.lineTo(cx, cy + 15);
    ctx.moveTo(cx - 15, cy); ctx.lineTo(cx + 15, cy);
    ctx.stroke();
    ctx.fillStyle = alpha(C.cinnabar, 0.82);
    ctx.beginPath(); ctx.moveTo(cx, cy - 14); ctx.lineTo(cx - 3, cy - 6); ctx.lineTo(cx + 3, cy - 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `8px ${FONT.body}`;
    ctx.textAlign = 'center';
    snapText(ctx, '北', cx, cy - 18);
    ctx.restore();
  }

  _drawRouteCard(ctx, card) {
    const id = card.id;
    const r = REGIONS[id];
    const status = this._regionStatus(id);
    const spec = this._spectacleOf(id);
    const selected = this._selectedRegionId() === id && this.sel && this.sel.type === 'region';
    const press = this.pressed === `route_${id}`;
    const compact = card.h < 96;
    const tiny = card.w < 124;
    const x = card.x, y = card.y + (press ? 1 : 0), w = card.w, h = card.h;

    // 长夜灯下 · 航路节点：无框无切角；选中 = 左缘朱红 + 暖线，未解锁 = 压暗
    ctx.save();
    ctx.fillStyle = selected ? alpha(C.tide, 0.86) : (status.unlocked ? alpha(C.ink2, 0.6) : alpha(C.inkWash, 0.5));
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = selected ? alpha(C.cinnabar, 0.95) : (status.unlocked ? alpha(C.brass, 0.62) : alpha(C.cinnabar, 0.38));
    ctx.fillRect(x, y + 5, 2, Math.max(6, h - 10));
    const nl = ctx.createLinearGradient(x, 0, x + w, 0);
    nl.addColorStop(0, alpha(selected ? C.brassHi : C.brass, selected ? 0.66 : 0.30));
    nl.addColorStop(0.7, alpha(C.brass, 0.12));
    nl.addColorStop(1, alpha(C.brass, 0));
    ctx.fillStyle = nl;
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.restore();
    if (selected) {
      
      seal(ctx, x + w - (compact ? 14 : 16), y + (compact ? 14 : 16), compact ? 20 : 24, '启', { alpha: 0.95, rotate: -0.04 });
    }
    const pad = tiny ? 6 : 8;
    const badge = compact ? Math.min(24, h - pad * 2 - 4, w * 0.28) : Math.min(38, h - pad * 2, w * 0.28);
    const bx = x + pad, by = y + pad;
    let drew = false;
    if (badge >= 16) {
      drew = this._atlasFrame(ctx, `maps/map_${id}_badge`, bx, by, badge, badge, { alpha: status.unlocked ? 1 : 0.62 });
    }
    if (!drew) {
      cutPath(ctx, { x: bx, y: by, w: badge, h: badge }, 4);
      ctx.fillStyle = alpha(C.tide, 0.92);
      ctx.fill();
      ctx.strokeStyle = alpha(C.brass, 0.7);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = C.bone;
      ctx.font = `bold ${Math.max(9, badge * 0.46)}px ${FONT.display}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      snapText(ctx, r.glyph, bx + badge / 2, by + badge / 2 + 1);
    }
    const tx = bx + badge + (tiny ? 5 : 7);
    const maxW = x + w - pad - tx - (selected ? 12 : 0);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = status.unlocked ? C.paperInk : alpha(C.paperInk, 0.68);
    ctx.font = `bold ${compact ? (tiny ? 10 : 11) : (tiny ? 11 : 13)}px ${FONT.display}`;
    clipText(ctx, r.name, tx, y + pad + (compact ? 11 : 15), Math.max(28, maxW));

    if (compact) {
      const tinyH = h < 64;
      const wonderY = y + pad + Math.max(tinyH ? 21 : 24, (badge >= 16 ? badge : 0) + 11);
      ctx.fillStyle = C.brassDeep;
      ctx.font = `${tinyH ? 8 : 9}px ${FONT.body}`;
      if (spec) clipText(ctx, `奇观 · ${spec.name}`, x + pad, wonderY, w - pad * 2);
      if (tinyH) {
        ctx.fillStyle = status.unlocked ? C.paperInkSoft : C.cinnabarDim;
        ctx.font = `8px ${FONT.body}`;
        const line = status.unlocked ? `${status.stateWord} · 首通 ${r.blueprint.name}` : `${status.condition} ${status.progressText}`;
        clipText(ctx, line, x + pad, y + h - pad - 1, w - pad * 2 - (selected ? 12 : 0));
      } else {
        if (h >= 74) {
          ctx.fillStyle = status.unlocked ? C.paperInkSoft : C.cinnabarDim;
          ctx.font = `9px ${FONT.body}`;
          clipText(ctx, `${status.stateWord} · 测绘 ${status.prog}/${status.max}`, x + pad, wonderY + 14, w - pad * 2 - (selected ? 12 : 0));
        }
        ctx.fillStyle = status.unlocked ? C.paperInkSoft : C.cinnabarDim;
        ctx.font = `9px ${FONT.body}`;
        const line = status.unlocked ? `首通 ${r.blueprint.name}` : `${status.condition} ${status.progressText}`;
        clipText(ctx, line, x + pad, y + h - pad - 2, w - pad * 2 - (selected ? 12 : 0));
      }
      return;
    }

    ctx.fillStyle = alpha(C.brass, 0.9);
    ctx.font = `10px ${FONT.body}`;
    clipText(ctx, '★'.repeat(r.danger), tx, y + pad + 29, Math.max(20, maxW));

    
    const lineY = y + pad + Math.max(44, (badge >= 16 ? badge : 0) + 13);
    if (spec && lineY < y + h - 8) {
      ctx.fillStyle = alpha(C.cinnabarHi, 0.86);
      ctx.font = `bold 9px ${FONT.body}`;
      clipText(ctx, `奇观 · ${spec.name}`, x + pad, lineY, w - pad * 2);
    }
    const stY = y + h - pad - 16;
    ctx.fillStyle = status.unlocked ? alpha(C.brass, 0.9) : alpha(C.cinnabarHi, 0.8);
    ctx.font = `bold 9px ${FONT.body}`;
    clipText(ctx, `${status.stateWord} · 测绘 ${status.prog}/${status.max}`, x + pad, stY, w - pad * 2 - (selected ? 18 : 0));
    ctx.fillStyle = status.unlocked ? C.paperInkSoft : C.cinnabarDim;
    ctx.font = `9px ${FONT.body}`;
    clipText(ctx, status.unlocked ? `首通 ${r.blueprint.name}` : `${status.condition} ${status.progressText}`,
      x + pad, y + h - pad - 2, w - pad * 2 - (selected ? 18 : 0));
  }

  _drawVoyage(ctx) {
    const v = this.voyage;
    if (!v) return;
    const u = easeInOut(clamp01(v.t / v.dur));
    const q = (t) => {
      const k = 1 - t;
      return {
        x: k * k * v.from.x + 2 * k * t * v.ctrl.x + t * t * v.to.x,
        y: k * k * v.from.y + 2 * k * t * v.ctrl.y + t * t * v.to.y,
      };
    };
    const p = q(u);
    const p0 = q(Math.max(0, u - 0.03));
    const ang = Math.atan2(p.y - p0.y, p.x - p0.x);
    ctx.save();
    ctx.strokeStyle = alpha(C.paperInk, 0.45);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const pt = q(u * (i / 24));
      if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.translate(p.x, p.y);
    ctx.rotate(ang + Math.PI / 2);
    ctx.fillStyle = C.cinnabar;
    ctx.strokeStyle = C.paperInk;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -9); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _renderDetail(ctx) {
    const p = this.panelRect;
    PaperCard(ctx, p, { fill: alpha(C.ink2, 0.42) });
    const compact = this.portrait ? p.h < 300 : p.h < 360;
    const pad = compact ? 12 : 16;
    const left = p.x + pad, right = p.x + p.w - pad;
    let y = p.y + (compact ? 24 : 30);
    const clipBottom = this.tideBlock
      ? this.tideBlock.y - 4
      : (this.launchRect ? this.launchRect.y - 8 : p.y + p.h - 12);
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x + 2, p.y + 2, p.w - 4, Math.max(0, clipBottom - p.y - 2));
    ctx.clip();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    if (!this.sel) {
      ctx.fillStyle = C.paperInkSoft;
      ctx.font = `12px ${FONT.body}`;
      snapText(ctx, '选择一张航路卡查看海图详情。', left, y + 8);
      ctx.restore();
      return;
    }
    if (this.sel.type === 'clue') {
      this._renderClueDetail(ctx, p, left, right, y);
      ctx.restore();
      return;
    }
    const id = this.sel.id;
    const r = REGIONS[id];
    const st = this._regionStatus(id);
    if (!r || !st.st) { ctx.restore(); return; }
    const spec = this._spectacleOf(id);
    const idx = REGION_ORDER.indexOf(id) + 1;

    ctx.fillStyle = C.brassDeep;
    ctx.font = `bold 10px ${FONT.body}`;
    snapText(ctx, st.quick ? '快 速 启 航' : `海 图 · ${String(idx).padStart(2, '0')}`, left, y);
    y += compact ? 20 : 24;
    ctx.fillStyle = C.paperInk;
    ctx.font = `bold ${compact ? 19 : 23}px ${FONT.display}`;
    clipText(ctx, r.name, left, y, p.w - pad * 2 - 54);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.cinnabarDim;
    ctx.font = `12px ${FONT.body}`;
    snapText(ctx, '★'.repeat(r.danger), right, y);
    ctx.textAlign = 'left';
    y += compact ? 17 : 20;

    
    ctx.fillStyle = st.unlocked ? C.paperInk : C.cinnabarDim;
    ctx.font = `bold 11px ${FONT.body}`;
    clipText(ctx, st.unlocked ? st.condition : `${st.stateWord} · ${st.condition}`, left, y, p.w - pad * 2);
    y += compact ? 16 : 19;
    const barW = right - left - 48;
    Bar(ctx, { x: left, y: y - 5, w: Math.max(30, barW), h: 8 }, {
      value: st.bar, tone: 'paper', danger: !st.unlocked, ticks: 3, frameWidth: 1.1,
      fill: st.unlocked ? C.wave : C.cinnabar,
    });
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `bold 10px ${FONT.data}`;
    ctx.textAlign = 'right';
    snapText(ctx, st.progressText, right, y);
    ctx.textAlign = 'left';
    y += compact ? 18 : 22;

    
    if (r.rule) {
      ctx.fillStyle = C.brassDeep;
      ctx.font = `bold 10px ${FONT.body}`;
      const head = '规则';
      snapText(ctx, head, left, y);
      ctx.fillStyle = C.paperInk;
      ctx.font = `10px ${FONT.body}`;
      const hw = ctx.measureText(head).width;
      clipText(ctx, r.rule, left + hw + 8, y, right - left - hw - 8);
      y += compact ? 16 : 18;
    }
    
    if (spec) {
      ctx.fillStyle = C.cinnabarDim;
      ctx.font = `bold 10px ${FONT.body}`;
      const head = `奇观 · ${spec.name}`;
      snapText(ctx, head, left, y);
      ctx.fillStyle = C.paperInkSoft;
      ctx.font = `10px ${FONT.body}`;
      clipText(ctx, spec.rule || '', left + ctx.measureText(head).width + 8, y, right - left - ctx.measureText(head).width - 8);
      y += compact ? 16 : 18;
    }
    
    ctx.fillStyle = C.brassDeep;
    ctx.font = `bold 10px ${FONT.body}`;
    snapText(ctx, '异象池', left, y);
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `10px ${FONT.body}`;
    clipText(ctx, this._anomalyPoolText(), left + 42, y, right - left - 42);
    y += compact ? 15 : 17;

    if (st.unlocked) {
      const gotBp = this.save.hasBlueprint && this.save.hasBlueprint(r.blueprint.id);
      const bpLine = st.quick
        ? `快速带回：遗物按 ${Math.round(WORLD.quickRelicRate * 100)}% 结算 · 不给图纸`
        : `首次奖励：${gotBp ? '已领' : ''}${r.blueprint.name}${r.blueprint.short ? `（${r.blueprint.short}）` : ''} · 首通遗物 ${r.relics[0]}–${r.relics[1]}`;
      ctx.fillStyle = C.paperInk;
      ctx.font = `11px ${FONT.body}`;
      clipText(ctx, bpLine, left, y, p.w - pad * 2);
      y += compact ? 15 : 17;
      ctx.fillStyle = C.paperInkSoft;
      ctx.font = `10px ${FONT.body}`;
      if (!compact && !st.quick) {
        clipText(ctx, `巨兽：${r.boss} · 遗物 ${r.relics[0]}–${r.relics[1]} · 修正：${r.mods.join(' / ')}`, left, y, p.w - pad * 2);
        y += 15;
      }
      if (!compact) {
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `11px ${FONT.body}`;
        const descLines = wrapText(ctx, st.quick
          ? '直接进入标准幸存者局：3 分钟、自动开火、升级三选一、割草 + 巨兽。'
          : r.desc, p.w - pad * 2, 3);
        for (const ln of descLines) {
          if (y > clipBottom - 10) break;
          snapText(ctx, ln, left, y);
          y += 16;
        }
      }
    } else {
      
      ctx.fillStyle = C.cinnabarDim;
      ctx.font = `bold 11px ${FONT.body}`;
      const lines = wrapText(ctx, `解锁条件：${st.condition}（进度 ${st.progressText}）`, p.w - pad * 2, 2);
      for (const ln of lines) {
        if (y > clipBottom - 10) break;
        snapText(ctx, ln, left, y);
        y += 15;
      }
      if (st.clue && !compact && y < clipBottom - 20) {
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `10px ${FONT.body}`;
        for (const ln of wrapText(ctx, `${st.clue.typeName}：${st.clue.text}`, p.w - pad * 2, 2)) {
          if (y > clipBottom - 8) break;
          snapText(ctx, ln, left, y);
          y += 15;
        }
      }
      if (y < clipBottom - 8) {
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `10px ${FONT.body}`;
        clipText(ctx, st.stState === 'unknown' ? '线索在归航结算时推进；点其他航路卡可比较' : '满足条件后此卡可启航', left, y + 2, p.w - pad * 2);
      }
    }
    ctx.restore();

    
    if (this.tideBlock && this.tideRects.length) {
      const tb = this.tideBlock;
      const curTier = (this.save && this.save.tideTier && this.save.tideTier(id)) || 0;
      const info = tideTierInfo(curTier);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = C.brassDeep;
      ctx.font = `bold 10px ${FONT.body}`;
      const head = `潮汐 · ${info.name}（${info.tag}）`;
      snapText(ctx, head, tb.x, tb.y + 7);
      ctx.fillStyle = curTier === 2 ? C.cinnabarDim : C.paperInkSoft;
      ctx.font = `9px ${FONT.body}`;
      const headW = ctx.measureText(head).width;
      clipText(ctx, tideDiffText(id, curTier), tb.x + headW + 8, tb.y + 7, tb.w - headW - 8);
      for (const tr of this.tideRects) {
        const on = tr.tier === curTier;
        const ti = TIDE_TIERS[tr.tier];
        PaperCard(ctx, tr, {
          cut: 6, active: on, fill: on ? (tr.tier === 2 ? alpha(C.cinnabar, 0.18) : C.paperHi) : C.paper,
          stroke: on ? (tr.tier === 2 ? C.cinnabar : C.brassDeep) : alpha(C.paperShadow, 0.9),
          grainLines: 2, stains: 0, nails: false, shadow: !on,
          lineWidth: on ? 1.5 : 1,
        });
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = on ? (tr.tier === 2 ? C.cinnabarDim : C.paperInk) : C.paperInkSoft;
        ctx.font = `${on ? 'bold ' : ''}11px ${FONT.body}`;
        snapText(ctx, `${ti.name} ${ti.tag}`, tr.x + tr.w / 2, tr.y + tr.h / 2 + 1, tr.w - 6);
      }
    }
    if (this.launchRect) {
      const b = this.launchRect;
      PrimaryButton(ctx, b, {
        label: st.quick ? `快速启航 · 3:00 · ${Math.round(WORLD.quickRelicRate * 100)}% 遗物` : '启航 · 3:00 标准幸存者局',
        icon: 'anchor', arrow: true, cut: 8,
        labelSize: this.portrait ? 13 : 14,
        state: this.pressed === 'launch' ? 'pressed' : 'default',
      });
    } else if (this.sel && this.sel.type === 'region' && !st.unlocked) {
      
      const lr = { x: p.x + 12, y: p.y + p.h - 56, w: p.w - 24, h: 46 };
      SecondaryButton(ctx, lr, {
        label: `未解锁 · ${st.condition}`, tone: 'dark', size: 11, arrow: false, cut: 8,
        state: 'disabled',
      });
    }
  }

  _renderClueDetail(ctx, p, left, right, y) {
    const clue = CLUES[this.sel.id];
    if (!clue) return;
    ctx.fillStyle = C.brassDeep;
    ctx.font = `bold 10px ${FONT.body}`;
    snapText(ctx, '航 海 手 记 · 线 索', left, y);
    y += 22;
    ctx.fillStyle = C.paperInk;
    ctx.font = `bold 19px ${FONT.display}`;
    clipText(ctx, clue.title, left, y, p.w - 60);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.cinnabarDim;
    ctx.font = `bold 12px ${FONT.body}`;
    snapText(ctx, clue.typeName, right, y);
    ctx.textAlign = 'left';
    y += 18;
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `10px ${FONT.body}`;
    clipText(ctx, clue.source, left, y, p.w - 30);
    y += 16;
    const leads = REGIONS[clue.leads];
    ctx.fillStyle = C.brassDeep;
    ctx.font = `bold 10px ${FONT.body}`;
    clipText(ctx, `指向：${leads ? leads.name : ''}`, left, y, p.w - 80);
    const prog = this.save && this.save.clueProgress ? this.save.clueProgress(clue.id) : 0;
    ctx.textAlign = 'right';
    snapText(ctx, `${prog}/${clue.total}`, right, y);
    ctx.textAlign = 'left';
    y += 16;
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `11px ${FONT.body}`;
    for (const ln of wrapText(ctx, clue.text, p.w - 28, 4)) {
      snapText(ctx, ln, left, y);
      y += 16;
    }
  }

  _renderObjective(ctx) {
    const o = this.objective;
    PaperCard(ctx, { x: o.x, y: o.y - 6, w: o.w, h: o.h + 8 }, {
      cut: 6, fill: C.paper, stroke: alpha(C.paperShadow, 0.9),
      grainLines: 3, stains: 0, nails: false, shadow: false,
    });
    let text = '';
    if (this.mode === 'quick') text = '快速航行不推进探索 · 只带回遗物';
    else if (this.save.isEnding && this.save.isEnding()) text = '航线已收束 · 五片海自由探索（图纸加成仍生效）';
    else {
      const rec = this.save.recommended ? this.save.recommended() : null;
      if (rec && rec.type === 'clue' && CLUES[rec.id]) text = `当前目标：追查「${CLUES[rec.id].title}」，定位${REGIONS[CLUES[rec.id].leads].name}`;
      else if (rec && REGIONS[rec.regionId]) text = `当前目标：完成${REGIONS[rec.regionId].name}的初次测绘`;
      else text = '当前目标：五区已测绘，自由探索';
    }
    const stat = this.portrait
      ? `测绘 ${this.save.surveyTotal()}/15 · 图纸 ${this.save.blueprintCount()}`
      : `测绘 ${this.save.surveyTotal()}/15 · 线索 ${this.save.clueResolvedCount()}/${CLUE_ORDER.length} · 图纸 ${this.save.blueprintCount()}/5`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = `10px ${FONT.body}`;
    const statW = ctx.measureText(stat).width;
    ctx.fillStyle = C.paperInkSoft;
    snapText(ctx, stat, o.x + o.w - 10, o.y + o.h / 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = C.paperInk;
    ctx.font = `11px ${FONT.body}`;
    clipText(ctx, text, o.x + 10, o.y + o.h / 2 + 1, o.w - statW - 28);
  }

  _renderNotice(ctx) {
    const n = this.notice;
    if (!n) return;
    const al = Math.min(1, Math.max(0, n.t / 0.28));
    ctx.save();
    ctx.globalAlpha = al;
    ctx.font = `bold 11px ${FONT.body}`;
    const txt = n.text;
    const maxW = Math.min(this.w - 32, 520);
    let shown = txt;
    while (shown.length > 2 && ctx.measureText(shown).width > maxW - 28) shown = shown.slice(0, -1);
    if (shown !== txt) shown = `${shown}…`;
    const tw = Math.min(maxW, Math.ceil(ctx.measureText(shown).width) + 28);
    const x = (this.w - tw) / 2;
    const y = this.mapRect.y + 10;
    PaperCard(ctx, { x, y, w: tw, h: 30 }, {
      cut: 6, fill: C.paperHi, stroke: alpha(C.cinnabar, 0.75), grainLines: 2, stains: 0, nails: false, shadow: true,
    });
    ctx.fillStyle = C.cinnabar;
    ctx.beginPath(); ctx.arc(x + 12, y + 15, 2.6, 0, TAU); ctx.fill();
    ctx.fillStyle = C.paperInk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    snapText(ctx, shown, x + 20, y + 16, tw - 28);
    ctx.restore();
  }

  _renderStoryCard(ctx) {
    const card = this.storyCard;
    const r = this.storyRect;
    if (!card || !r) return;
    ctx.save();
    ctx.fillStyle = alpha(C.inkWash, 0.82);
    ctx.fillRect(0, 0, this.w, this.h);
    PaperCard(ctx, r, {
      cut: 10, fill: C.paperHi, stroke: alpha(C.paperShadow, 0.95),
      innerLine: true, grainLines: 12, stains: 2, nails: true, shadow: true,
    });
    
    ctx.fillStyle = alpha(C.cinnabar, 0.35);
    ctx.fillRect(r.x + 16, r.y + 18, 1, r.h - 36);

    if (card.ending) {
      seal(ctx, r.x + r.w - 28, r.y + 30, 26, '终', { alpha: 0.95 });
    } else {
      seal(ctx, r.x + r.w - 26, r.y + 28, 22, card.kind === 'clear' ? '记' : '引', { alpha: 0.9 });
    }

    const pad = 24;
    const left = r.x + pad;
    let y = r.y + 32;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.brassDeep;
    ctx.font = `bold 10px ${FONT.body}`;
    const kindLabel = card.ending ? '结局 · 航线尽头' : (card.kind === 'clear' ? '线索' : '引子');
    clipText(ctx, `剧情 · ${kindLabel} · ${REGIONS[card.region] ? REGIONS[card.region].name : ''}`, left, y, r.w - 90);
    y += 26;
    ctx.fillStyle = C.paperInk;
    ctx.font = `bold ${this.portrait ? 19 : 21}px ${FONT.display}`;
    clipText(ctx, card.title, left, y, r.w - pad - 50);
    y += 12;
    ctx.fillStyle = alpha(C.paperShadow, 0.75);
    ctx.fillRect(left, y, r.w - pad * 2, 1);
    y += 22;
    ctx.fillStyle = C.paperInk;
    ctx.font = `${this.portrait ? 12 : 13}px ${FONT.body}`;
    for (const ln of card.lines || []) {
      for (const s of wrapText(ctx, ln, r.w - pad * 2, 4)) {
        if (y > this.storyBtn.y - 8) break;
        snapText(ctx, s, left, y);
        y += this.portrait ? 19 : 20;
      }
      y += 6;
    }
    const b = this.storyBtn;
    PrimaryButton(ctx, b, {
      label: card.footer || '继续',
      size: 14, icon: card.mode === 'launch' ? 'anchor' : undefined,
      arrow: true, cut: 8,
      state: this.pressed === 'story' ? 'pressed' : 'default',
      labelSize: 13,
    });
    ctx.restore();
  }
}
