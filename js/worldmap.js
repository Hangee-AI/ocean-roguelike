// 大世界海图：迷雾三态 + 三类线索 + 区域详情 + 快速视图。
// 只负责绘制与命中，不改局内玩法；启航/存档由 worldgame.js 接管。
// 配色沿用已统一的「深海黑青 + 铜绿高亮」，不引入新色。
import {
  WORLD, WORLD_SIZE, REGIONS, REGION_ORDER, CLUES, CLUE_ORDER, STATE_TEXT,
  STORY, storyForRegion,
} from './worlddata.js';
import { hashSeed, mulberry32, valueNoise1D } from './rng.js';
import { TIDE_TIERS, clampTide, tideTierInfo, tideDiffText, tideRewardText } from './tide.js';

const FONT = "Georgia, 'Songti SC', 'Microsoft YaHei', serif";
const C = {
  bg0: '#04100f', bg1: '#071c1e', bg2: '#031014',
  panel: 'rgba(8,20,18,0.97)', panelHi: 'rgba(12,28,24,0.97)',
  row: 'rgba(6,16,14,0.86)', rowHi: 'rgba(12,28,24,0.9)',
  ink: '#d6e2dc', soft: '#b9c9c2', dim: 'rgba(160,178,170,0.82)',
  faint: 'rgba(118,134,127,0.55)', accent: '#6faf98', accentHi: '#8cc9b2',
  hi: '#d8c7a4', line: 'rgba(150,180,168,0.32)', lineHi: 'rgba(111,175,152,0.55)',
  danger: '#b4655a', inkOnAccent: '#0b1a16', fog: 'rgba(2,7,8,0.9)',
};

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

// 小号 UI 文字吸附整像素：避免 10~12px 文字落在半像素上产生重影
function snapText(ctx, text, x, y, maxW) {
  const sx = Math.round(x);
  const sy = Math.round(y);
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

function stars(n) {
  return '★'.repeat(Math.max(1, Math.min(5, n | 0)));
}

const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeInOut = (t) => { const u = clamp01(t); return u * u * (3 - 2 * u); };
const quadAt = (a, c, b, t) => {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  };
};

// 旧海图的纸纹采样：一次生成，后面按地图尺寸缩放，避免每帧重算。
function makeGrain() {
  const rnd = mulberry32(0x6f1c2a37);
  const fibers = [];
  const specks = [];
  const stains = [];
  for (let i = 0; i < 190; i++) {
    fibers.push({
      x: rnd(), y: rnd(), len: 0.015 + rnd() * 0.07,
      a: 0.018 + rnd() * 0.035, w: 0.4 + rnd() * 0.8,
    });
  }
  for (let i = 0; i < 300; i++) {
    specks.push({ x: rnd(), y: rnd(), r: 0.35 + rnd() * 1.15, a: 0.018 + rnd() * 0.05 });
  }
  for (let i = 0; i < 9; i++) {
    stains.push({ x: rnd(), y: rnd(), r: 0.04 + rnd() * 0.13, a: 0.018 + rnd() * 0.03 });
  }
  return { fibers, specks, stains };
}

function inRect(x, y, r, tol = 0) {
  return !!r && x >= r.x - tol && x <= r.x + r.w + tol && y >= r.y - tol && y <= r.y + r.h + tol;
}

export class WorldMap {
  constructor(save) {
    this.save = save;
    this.mode = 'story';           // story | quick（竞技场未开放，不进入入口列表）
    this.sel = null;
    this.time = 0;
    this.vw = 0; this.vh = 0; this.w = 0; this.h = 0;
    this.safe = { top: 0, left: 0, right: 0, bottom: 0 };
    this.regionRects = {};
    this.clueRects = {};
    this.tabs = [];
    this.quickRows = [];
    this.launchRect = null;
    this.randomRect = null;
    this.backRect = null;
    this.tideRects = [];          // P18-B5：海图详情里的三档潮汐切换
    this.tideBlock = null;
    this._fit = { scale: 0.2, ox: 0, oy: 0 };
    this.storyCard = null;     // 剧情卡：引子 / 首通线索 / 结局
    this.storyRect = null;
    this.storyBtn = null;
    this._grain = makeGrain();
    this.voyage = null;        // 启航短动画：船沿航线移动到目标区域，再真正开局
    this.selectRecommended();
  }

  // 打开剧情卡；mode='launch' 时点「继续」会直接返回启航动作。
  openStory(id, opts = {}) {
    const node = STORY[id];
    if (!node) return false;
    const mode = opts.mode || 'info';
    this.storyCard = {
      ...node,
      mode,
      // 启航卡沿用「启航」；自动补看的引子用「继续」，避免误以为点一下就进局。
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
    if (!REGIONS[id]) return;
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
    if (this.voyage) {
      this.voyage.t += dt;
      if (this.voyage.t >= this.voyage.dur) {
        const cb = this.voyage.cb;
        this.voyage = null;
        if (typeof cb === 'function') cb();
      }
    }
  }

  // 启航短动画：从上一区（或出港口）沿一条弯航线驶向目标区域。
  // 返回 true 表示已接管这次启航，调用方等动画结束再开局。
  beginVoyage(toId, cb) {
    if (this.voyage) return false;
    const to = REGIONS[toId];
    if (!to) return false;
    const mr = this.mapRect;
    const toP = this._posOf(toId);
    let from = null;
    const prevId = this.save && this.save.prevOf ? this.save.prevOf(toId) : null;
    if (prevId && this.save.isLocated(prevId)) from = this._posOf(prevId);
    if (!from) from = { x: mr.x + 26, y: mr.y + mr.h - 26 }; // 出港口
    const dx = toP.x - from.x;
    const dy = toP.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const bow = Math.min(74, len * 0.16) * ((hashSeed(toId) & 1) ? 1 : -1);
    const ctrl = {
      x: (from.x + toP.x) / 2 - (dy / len) * bow,
      y: (from.y + toP.y) / 2 + (dx / len) * bow,
    };
    this.voyage = { toId, from, to: toP, ctrl, t: 0, dur: 0.95, cb: cb || null };
    this.sel = { type: 'region', id: toId };
    this._layout();
    return true;
  }

  // ── 布局 ──
  _layout() {
    const w = this.w, h = this.h;
    const portrait = w < h * 1.06;
    this.portrait = portrait;
    const pad = portrait ? 10 : 16;
    const topH = portrait ? 92 : 72;
    this.pad = pad;
    this.topH = topH;
    this.topRect = { x: 0, y: 0, w, h: topH };
    this.backRect = { x: w - pad - (portrait ? 78 : 104), y: portrait ? 12 : 20, w: portrait ? 78 : 104, h: 32 };

    const tabY = portrait ? 52 : 19;
    const tabH = portrait ? 30 : 34;
    const tabW = portrait ? (w - pad * 2 - 8) / 2 : 96;
    const tabX = portrait ? pad : pad + 176;
    // 只保留已开放的两个入口；竞技场等未实现模式不渲染，也不显示「锁」。
    this.tabs = ['story', 'quick'].map((id, i) => ({
      id,
      label: id === 'story' ? '剧情' : '快速',
      x: tabX + i * (tabW + 8),
      y: tabY, w: tabW, h: tabH,
    }));

    if (portrait) {
      // 短屏（320×568）把地图压矮一点，给详情卡留出完整内容高度，避免压到目标栏
      const mapH = h < 640 ? Math.max(150, Math.min(220, h * 0.30)) : Math.max(178, Math.min(300, h * 0.40));
      this.mapRect = { x: pad, y: topH + 4, w: w - pad * 2, h: mapH };
      const py = this.mapRect.y + this.mapRect.h + 8;
      this.panelRect = { x: pad, y: py, w: w - pad * 2, h: Math.max(150, h - py - pad - 34) };
    } else {
      const panelW = Math.min(390, Math.max(300, w * 0.30));
      this.mapRect = { x: pad, y: topH + 4, w: w - panelW - pad * 2 - 10, h: h - topH - 4 - 46 };
      this.panelRect = { x: pad + this.mapRect.w + 10, y: this.mapRect.y, w: panelW, h: this.mapRect.h };
    }
    this.objective = { x: pad, y: h - 30, w: w - pad * 2, h: 22 };

    const mr = this.mapRect;
    const scale = Math.max(0.06, Math.min((mr.w - 36) / WORLD_SIZE.w, (mr.h - 36) / WORLD_SIZE.h));
    this._fit = {
      scale,
      ox: mr.x + (mr.w - WORLD_SIZE.w * scale) / 2,
      oy: mr.y + (mr.h - WORLD_SIZE.h * scale) / 2,
    };

    this.regionRects = {};
    for (const id of REGION_ORDER) {
      const p = this._posOf(id);
      this.regionRects[id] = { x: p.x - 30, y: p.y - 30, w: 60, h: 60 };
    }
    this.clueRects = {};
    for (const id of CLUE_ORDER) {
      const p = this._cluePosOf(id);
      this.clueRects[id] = { x: p.x - 22, y: p.y - 22, w: 44, h: 44 };
    }

    // 快速模式行与随机按钮
    this.quickRows = [];
    this.randomRect = null;
    if (this.mode === 'quick') {
      const surveyed = this.save ? this.save.surveyedRegions() : [];
      const x = mr.x + 14, y0 = mr.y + 58, rowW = mr.w - 28, rowH = 46, gap = 8;
      surveyed.forEach((id, i) => {
        this.quickRows.push({ id, x, y: y0 + i * (rowH + gap), w: rowW, h: rowH });
      });
      const by = mr.y + mr.h - 54;
      this.randomRect = { x: x, y: by, w: rowW, h: 40 };
    }

    // 详情面板底部主按钮
    this.launchRect = null;
    const p = this.panelRect;
    if (this.mode === 'story' && this.sel && this.sel.type === 'region') {
      const r = this.save && this.save.region(this.sel.id);
      if (r && r.state !== 'unknown' && this.save.isLaunchable(this.sel.id)) {
        this.launchRect = { x: p.x + 16, y: p.y + p.h - 58, w: p.w - 32, h: 42 };
      }
    } else if (this.mode === 'quick' && this.sel && this.sel.type === 'region') {
      const r = this.save && this.save.region(this.sel.id);
      if (r && r.state === 'surveyed') this.launchRect = { x: p.x + 16, y: p.y + p.h - 58, w: p.w - 32, h: 42 };
    }
    // P18-B5：已定位区域的潮汐三档切换（位于启航按钮上方；绘制与点击共用这套坐标）
    this.tideRects = [];
    this.tideBlock = null;
    if (this.sel && this.sel.type === 'region' && this.save) {
      const sr = this.save.region(this.sel.id);
      const visible = sr && sr.state !== 'unknown' && (!this.launchRect || sr.state === 'surveyed' || this.save.isLaunchable(this.sel.id));
      if (visible) {
        const gap = this.portrait ? 8 : 10;
        const bw = (p.w - 32 - gap * 2) / 3;
        const bh = this.portrait ? 22 : 28;
        const rowY = (this.launchRect ? this.launchRect.y : p.y + p.h - 8) - (this.portrait ? 6 : 8) - bh;
        const labelY = rowY - (this.portrait ? 16 : 20);
        this.tideBlock = { x: p.x + 16, y: labelY, w: p.w - 32, h: rowY + bh - labelY };
        for (let i = 0; i < 3; i++) {
          this.tideRects.push({ x: p.x + 16 + i * (bw + gap), y: rowY, w: bw, h: bh, tier: i });
        }
      }
    }
    this._layoutStory();
  }

  // 剧情卡几何：横屏居中 600×约 300；竖屏贴满安全宽度。
  _layoutStory() {
    this.storyRect = null;
    this.storyBtn = null;
    if (!this.storyCard) return;
    const w = this.w, h = this.h;
    const cw = Math.min(this.portrait ? w - 32 : 600, Math.max(280, w - 40));
    const ch = Math.min(this.portrait ? 300 : 320, Math.max(220, h - 60));
    const cx = (w - cw) / 2;
    const cy = Math.max(16, (h - ch) / 2 - 8);
    this.storyRect = { x: cx, y: cy, w: cw, h: ch };
    this.storyBtn = { x: cx + cw - 124, y: cy + ch - 44, w: 100, h: 30 };
  }

  _posOf(id) {
    const r = REGIONS[id];
    const f = this._fit;
    return { x: f.ox + (r ? r.x : 0) * f.scale, y: f.oy + (r ? r.y : 0) * f.scale };
  }

  _cluePosOf(id) {
    const c = CLUES[id];
    const r = c ? REGIONS[c.leads] : null;
    const f = this._fit;
    return {
      x: f.ox + ((r ? r.x : 0) + (c ? c.dx : 0)) * f.scale,
      y: f.oy + ((r ? r.y : 0) + (c ? c.dy : 0)) * f.scale,
    };
  }

  // ── 旧海图质感 ──
  // 纸纹/污渍/纤维/折痕/图框都是静态的，按尺寸缓存到离屏画布；只保留扫光动画。
  _drawChartPaper(ctx, mr) {
    const tr = ctx.getTransform ? ctx.getTransform() : null;
    const scale = Math.max(1, Math.min(2, tr && Math.abs(tr.a) > 0 ? Math.abs(tr.a) : 1));
    const key = `${mr.x.toFixed(1)}|${mr.y.toFixed(1)}|${mr.w.toFixed(1)}|${mr.h.toFixed(1)}|${scale}`;
    if (this._paperKey !== key) {
      this._paperKey = key;
      this._paperCache = this._buildPaperCache(mr, scale);
    }
    if (this._paperCache) ctx.drawImage(this._paperCache, mr.x, mr.y, mr.w, mr.h);
    else this._drawPaperStatic(ctx, mr);

    // 缓慢扫过的翻页高光（很淡，只给"纸在动"的感觉）
    ctx.save();
    rrect(ctx, mr.x + 2, mr.y + 2, mr.w - 4, mr.h - 4, 7);
    ctx.clip();
    const sx = mr.x - 90 + ((this.time * 26) % (mr.w + 180));
    const sg = ctx.createLinearGradient(sx, 0, sx + 120, 0);
    sg.addColorStop(0, 'rgba(216,199,164,0)');
    sg.addColorStop(0.5, 'rgba(216,199,164,0.025)');
    sg.addColorStop(1, 'rgba(216,199,164,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx, mr.y, 120, mr.h);
    ctx.restore();
  }

  _buildPaperCache(mr, scale) {
    let cv = null;
    try {
      if (typeof tt !== 'undefined' && tt.createCanvas) cv = tt.createCanvas();
      else if (typeof document !== 'undefined') cv = document.createElement('canvas');
    } catch (e) {
      return null;
    }
    if (!cv) return null;
    cv.width = Math.max(1, Math.ceil(mr.w * scale));
    cv.height = Math.max(1, Math.ceil(mr.h * scale));
    const c = cv.getContext && cv.getContext('2d');
    if (!c) return null;
    c.setTransform(scale, 0, 0, scale, -mr.x * scale, -mr.y * scale);
    this._drawPaperStatic(c, mr);
    return cv;
  }

  _drawPaperStatic(ctx, mr) {
    const g = this._grain || makeGrain();
    ctx.save();
    rrect(ctx, mr.x + 2, mr.y + 2, mr.w - 4, mr.h - 4, 7);
    ctx.clip();

    // 退色的铜绿渍与晒痕（仍只用现有配色）
    for (const s of g.stains) {
      const cx = mr.x + s.x * mr.w;
      const cy = mr.y + s.y * mr.h;
      const rr = s.r * Math.min(mr.w, mr.h) * 2.1;
      const rg = ctx.createRadialGradient(cx, cy, rr * 0.1, cx, cy, rr);
      rg.addColorStop(0, `rgba(111,175,152,${s.a})`);
      rg.addColorStop(0.6, `rgba(216,199,164,${s.a * 0.55})`);
      rg.addColorStop(1, 'rgba(2,7,8,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.fill();
    }

    // 纸纤维
    ctx.lineCap = 'round';
    for (const f of g.fibers) {
      const x = mr.x + f.x * mr.w;
      const y = mr.y + f.y * mr.h;
      ctx.strokeStyle = `rgba(185,201,194,${f.a})`;
      ctx.lineWidth = f.w;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + f.len * mr.w, y + (f.len * mr.w) * 0.03); ctx.stroke();
    }
    // 旧纸颗粒
    for (const s of g.specks) {
      ctx.fillStyle = `rgba(216,199,164,${s.a})`;
      ctx.beginPath();
      ctx.arc(mr.x + s.x * mr.w, mr.y + s.y * mr.h, s.r, 0, TAU);
      ctx.fill();
    }

    // 折痕：一竖一横，像一张被反复折起又摊开的海图
    const fx = mr.x + mr.w * 0.38;
    const fy = mr.y + mr.h * 0.62;
    const vg = ctx.createLinearGradient(fx - 9, 0, fx + 9, 0);
    vg.addColorStop(0, 'rgba(2,7,8,0)');
    vg.addColorStop(0.45, 'rgba(2,7,8,0.30)');
    vg.addColorStop(0.52, 'rgba(216,199,164,0.045)');
    vg.addColorStop(1, 'rgba(2,7,8,0)');
    ctx.fillStyle = vg;
    ctx.fillRect(fx - 9, mr.y, 18, mr.h);
    const hg = ctx.createLinearGradient(0, fy - 7, 0, fy + 7);
    hg.addColorStop(0, 'rgba(2,7,8,0)');
    hg.addColorStop(0.48, 'rgba(2,7,8,0.24)');
    hg.addColorStop(0.55, 'rgba(216,199,164,0.035)');
    hg.addColorStop(1, 'rgba(2,7,8,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(mr.x, fy - 7, mr.w, 14);

    // 四角旧痕与双层图框
    const vg2 = ctx.createRadialGradient(
      mr.x + mr.w * 0.5, mr.y + mr.h * 0.5, Math.min(mr.w, mr.h) * 0.25,
      mr.x + mr.w * 0.5, mr.y + mr.h * 0.5, Math.max(mr.w, mr.h) * 0.72,
    );
    vg2.addColorStop(0, 'rgba(2,7,8,0)');
    vg2.addColorStop(1, 'rgba(2,7,8,0.34)');
    ctx.fillStyle = vg2;
    ctx.fillRect(mr.x, mr.y, mr.w, mr.h);

    ctx.strokeStyle = 'rgba(150,180,168,0.26)';
    ctx.lineWidth = 1;
    rrect(ctx, mr.x + 7, mr.y + 7, mr.w - 14, mr.h - 14, 5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(111,175,152,0.14)';
    rrect(ctx, mr.x + 11, mr.y + 11, mr.w - 22, mr.h - 22, 4);
    ctx.stroke();
    // 图框四角的小刻度
    const tick = 7;
    ctx.strokeStyle = 'rgba(216,199,164,0.30)';
    for (const [cx, cy, sx2, sy2] of [
      [mr.x + 7, mr.y + 7, 1, 1], [mr.x + mr.w - 7, mr.y + 7, -1, 1],
      [mr.x + 7, mr.y + mr.h - 7, 1, -1], [mr.x + mr.w - 7, mr.y + mr.h - 7, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx2 * tick, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy2 * tick);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 手绘航线：暗色压底 + 铜绿虚线 + 方向刻度；通往迷雾的一段渐隐。
  _drawRoutes(ctx) {
    for (let i = 0; i < REGION_ORDER.length - 1; i++) {
      const a = this._posOf(REGION_ORDER[i]);
      const b = this._posOf(REGION_ORDER[i + 1]);
      const known = this.save.isLocated(REGION_ORDER[i]) && this.save.isLocated(REGION_ORDER[i + 1]);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const bow = Math.min(30, len * 0.13) * ((hashSeed(REGION_ORDER[i]) & 1) ? 1 : -1);
      const ctrl = {
        x: (a.x + b.x) / 2 - (dy / len) * bow,
        y: (a.y + b.y) / 2 + (dx / len) * bow,
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = known ? 'rgba(2,7,8,0.55)' : 'rgba(2,7,8,0.34)';
      ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(ctrl.x, ctrl.y, b.x, b.y); ctx.stroke();

      ctx.strokeStyle = known ? 'rgba(111,175,152,0.10)' : 'rgba(150,180,168,0.05)';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(ctrl.x, ctrl.y, b.x, b.y); ctx.stroke();

      const lg = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      lg.addColorStop(0, known ? 'rgba(111,175,152,0.55)' : 'rgba(150,180,168,0.16)');
      lg.addColorStop(1, known ? 'rgba(111,175,152,0.32)' : 'rgba(150,180,168,0.02)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([5, 8]);
      ctx.lineDashOffset = -this.time * 10;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(ctrl.x, ctrl.y, b.x, b.y); ctx.stroke();
      ctx.setLineDash([]);

      // 方向刻度：沿弧线放两个小斜杠，读起来像手绘航向
      for (const t of [0.36, 0.68]) {
        const p = quadAt(a, ctrl, b, t);
        const p2 = quadAt(a, ctrl, b, t + 0.01);
        const ang = Math.atan2(p2.y - p.y, p2.x - p.x);
        ctx.strokeStyle = known ? 'rgba(111,175,152,0.42)' : 'rgba(150,180,168,0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(ang + 0.9) * 3.5, p.y + Math.sin(ang + 0.9) * 3.5);
        ctx.lineTo(p.x + Math.cos(ang - 0.9) * 3.5, p.y + Math.sin(ang - 0.9) * 3.5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 雾：中心黑、边缘撕纸/絮状，带一层很淡的铜绿纸边。
  _drawFog(ctx, id, p, rr) {
    const seed = hashSeed(id);
    ctx.save();
    const fg = ctx.createRadialGradient(p.x, p.y, rr * 0.12, p.x, p.y, rr);
    fg.addColorStop(0, 'rgba(2,7,8,0.95)');
    fg.addColorStop(0.58, 'rgba(2,8,9,0.82)');
    fg.addColorStop(0.86, 'rgba(2,8,9,0.42)');
    fg.addColorStop(1, 'rgba(2,8,9,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.fill();

    // 边缘絮团：不是一刀切的圆，而是被潮气咬过的毛边
    const n = 46;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const noise = valueNoise1D(i * 0.53 + (seed % 71), seed);
      const rad = rr * (0.86 + noise * 0.16) + Math.sin(a * 3 + seed) * rr * 0.03;
      const cx = p.x + Math.cos(a) * rad;
      const cy = p.y + Math.sin(a) * rad;
      const lr = rr * (0.028 + noise * 0.055);
      ctx.fillStyle = `rgba(2,7,8,${0.08 + noise * 0.16})`;
      ctx.beginPath(); ctx.arc(cx, cy, lr, 0, TAU); ctx.fill();
      if (i % 6 === 0) {
        ctx.fillStyle = `rgba(111,175,152,${0.018 + noise * 0.035})`;
        ctx.beginPath(); ctx.arc(cx + lr * 0.4, cy - lr * 0.3, lr * 0.55, 0, TAU); ctx.fill();
      }
    }
    // 雾里的细颗粒
    for (let i = 0; i < 26; i++) {
      const noise = valueNoise1D(i * 1.7 + (seed % 37), seed + 9);
      const a = noise * TAU;
      const rad = rr * (0.18 + valueNoise1D(i * 0.9, seed + 5) * 0.72);
      ctx.fillStyle = `rgba(150,180,168,${0.03 + noise * 0.05})`;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * rad, p.y + Math.sin(a) * rad, 0.6 + noise * 1.2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // 已测绘区域的手绘笔触：多重不规则环 + 斜向排线。
  _drawBrush(ctx, id, p, rad) {
    const seed = hashSeed(id);
    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, rad * 1.55, 0, TAU); ctx.clip();

    // 斜向排线
    for (let k = 0; k < 18; k++) {
      const off = -rad * 1.7 + k * rad * 0.2;
      const noise = valueNoise1D(k * 0.7 + seed, seed + 3);
      ctx.strokeStyle = `rgba(111,175,152,${0.028 + noise * 0.045})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(p.x + off - rad * 0.7, p.y - rad * 1.7);
      ctx.lineTo(p.x + off + rad * 1.2, p.y + rad * 1.7);
      ctx.stroke();
    }

    // 手绘轮廓：三遍不同抖动的环，像笔尖来回描过
    for (let pass = 0; pass < 3; pass++) {
      ctx.beginPath();
      for (let i = 0; i <= 52; i++) {
        const a = (i / 52) * TAU;
        const noise = valueNoise1D(i * 0.47 + pass * 11 + (seed % 43), seed + pass * 19);
        const r = rad * (1.34 + (noise - 0.5) * 0.30);
        const x = p.x + Math.cos(a) * r;
        const y = p.y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(111,175,152,${0.20 - pass * 0.05})`;
      ctx.lineWidth = pass === 0 ? 1.5 : 0.7;
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawDock(ctx, mr) {
    const x = mr.x + 26;
    const y = mr.y + mr.h - 26;
    ctx.save();
    ctx.strokeStyle = 'rgba(216,199,164,0.46)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 11, y + 8); ctx.lineTo(x + 11, y + 8);
    ctx.moveTo(x - 5, y + 8); ctx.lineTo(x - 5, y + 13);
    ctx.moveTo(x + 4, y + 8); ctx.lineTo(x + 4, y + 13);
    ctx.stroke();
    ctx.fillStyle = C.hi;
    ctx.beginPath();
    ctx.moveTo(x - 7, y + 1); ctx.lineTo(x + 7, y + 1);
    ctx.lineTo(x + 3, y + 7); ctx.lineTo(x - 3, y + 7);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(216,199,164,0.7)';
    ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(x, y - 7); ctx.stroke();
    ctx.fillStyle = C.faint;
    ctx.font = `9px ${FONT}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    snapText(ctx, '出港', x + 14, y + 4);
    ctx.restore();
  }

  // 启航：船从上一区/出港口沿弧线移到目标，尾部带航迹；不是瞬移。
  _drawVoyage(ctx) {
    const v = this.voyage;
    if (!v) return;
    const raw = clamp01(v.t / v.dur);
    const u = easeInOut(raw);
    const p = quadAt(v.from, v.ctrl, v.to, u);
    const p0 = quadAt(v.from, v.ctrl, v.to, Math.max(0, u - 0.02));
    const ang = Math.atan2(p.y - p0.y, p.x - p0.x);

    ctx.save();
    // 整条航线
    ctx.strokeStyle = 'rgba(111,175,152,0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(v.from.x, v.from.y); ctx.quadraticCurveTo(v.ctrl.x, v.ctrl.y, v.to.x, v.to.y); ctx.stroke();

    // 已走过的航迹
    ctx.strokeStyle = 'rgba(216,199,164,0.52)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 5]);
    ctx.lineDashOffset = -this.time * 20;
    ctx.beginPath();
    ctx.moveTo(v.from.x, v.from.y);
    const steps = 26;
    for (let i = 1; i <= steps; i++) {
      const q = quadAt(v.from, v.ctrl, v.to, u * (i / steps));
      ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // 尾迹
    for (let k = 1; k <= 4; k++) {
      const qu = Math.max(0, u - k * 0.028);
      const w = quadAt(v.from, v.ctrl, v.to, qu);
      ctx.fillStyle = `rgba(216,199,164,${0.20 - k * 0.04})`;
      ctx.beginPath(); ctx.arc(w.x, w.y, 2.2 - k * 0.3, 0, TAU); ctx.fill();
    }

    // 目标呼吸圈
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 9);
    ctx.strokeStyle = `rgba(111,175,152,${0.18 + pulse * 0.25})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(v.to.x, v.to.y, 16 + pulse * 4, 0, TAU); ctx.stroke();

    // 船：沿切线方向
    ctx.translate(p.x, p.y);
    ctx.rotate(ang + Math.PI / 2);
    ctx.fillStyle = C.hi;
    ctx.strokeStyle = C.accentHi;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(5, 5); ctx.lineTo(0, 2); ctx.lineTo(-5, 5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();

    // 标签
    const label = `启航 · ${REGIONS[v.toId] ? REGIONS[v.toId].name : ''}`;
    ctx.save();
    ctx.font = `bold 10px ${FONT}`;
    const tw = ctx.measureText(label).width + 16;
    const lx = Math.max(this.mapRect.x + tw / 2 + 4, Math.min(this.mapRect.x + this.mapRect.w - tw / 2 - 4, p.x));
    const ly = Math.max(this.mapRect.y + 18, p.y - 20);
    rrect(ctx, lx - tw / 2, ly - 9, tw, 18, 5);
    ctx.fillStyle = 'rgba(4,16,15,0.88)';
    ctx.fill();
    ctx.strokeStyle = C.lineHi;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    snapText(ctx, label, lx, ly + 1);
    ctx.restore();
  }

  // ── 交互 ──
  onTap(x, y) {
    // 剧情卡是模态：只认卡内按钮，避免误触到底下的海图。
    if (this.storyCard) {
      if (this.storyBtn && inRect(x, y, this.storyBtn, 8)) {
        const card = this._closeStory(true);
        if (card && card.mode === 'launch') {
          return { type: 'launch', regionId: card.regionId, quick: !!card.quick };
        }
      }
      return null;
    }
    // 启航动画期间锁住海图，避免中途再点出第二艘船。
    if (this.voyage) return null;
    if (inRect(x, y, this.backRect)) return { type: 'back' };
    for (const t of this.tabs) {
      if (inRect(x, y, t)) {
        this.mode = t.id;
        if (this.mode === 'quick') {
          const surveyed = this.save ? this.save.surveyedRegions() : [];
          const keep = this.sel && this.sel.type === 'region' && surveyed.includes(this.sel.id);
          if (!keep) this.sel = surveyed.length ? { type: 'region', id: surveyed[0] } : null;
        } else if (this.mode === 'story') {
          this.selectRecommended();
          if (this.sel && this.sel.type === 'region' && this.save.stateOf(this.sel.id) === 'unknown') {
            const c = CLUE_ORDER.find((k) => CLUES[k].leads === this.sel.id);
            if (c) this.sel = { type: 'clue', id: c };
          }
        }
        this._layout();
        return null;
      }
    }

    // P18-B5：潮汐难度三档切换（已定位区域在详情面板内直接切）
    for (const tr of this.tideRects || []) {
      if (inRect(x, y, tr, 4)) {
        if (this.sel && this.sel.type === 'region' && this.save && this.save.setTide) {
          this.save.setTide(this.sel.id, clampTide(tr.tier));
          if (this.save.save) this.save.save();
        }
        return null;
      }
    }

    if (this.mode === 'story') {
      // 先判线索，再判节点：线索可能压在雾里
      for (const id of CLUE_ORDER) {
        const target = CLUES[id].leads;
        if (this.save.isLocated(target)) continue;
        if (inRect(x, y, this.clueRects[id], 5)) {
          this.sel = { type: 'clue', id };
          this._layout();
          return null;
        }
      }
      for (const id of REGION_ORDER) {
        if (!this.save.isLocated(id)) continue;
        if (inRect(x, y, this.regionRects[id], 8)) {
          this.sel = { type: 'region', id };
          this._layout();
          return null;
        }
      }
    } else if (this.mode === 'quick') {
      if (this.randomRect && inRect(x, y, this.randomRect)) {
        const surveyed = this.save.surveyedRegions();
        if (surveyed.length) {
          const id = surveyed[Math.floor(Math.random() * surveyed.length)];
          this.selectRegion(id);
          this._layout();
          return { type: 'launch', regionId: id, quick: true };
        }
        return null;
      }
      for (const r of this.quickRows) {
        if (inRect(x, y, r)) { this.selectRegion(r.id); this._layout(); return null; }
      }
    }

    if (this.launchRect && inRect(x, y, this.launchRect)) {
      if (this.sel && this.sel.type === 'region') {
        return { type: 'launch', regionId: this.sel.id, quick: this.mode === 'quick' };
      }
    }
    return null;
  }

  // ── 绘制 ──
  render(ctx) {
    const w = this.w, h = this.h;
    if (!w || !h) return;
    // 底色
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, C.bg0); g.addColorStop(0.55, C.bg1); g.addColorStop(1, C.bg2);
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = `rgba(111,175,152,${0.05 - i * 0.012})`;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const y = h * (0.55 + i * 0.1) + Math.sin(x * 0.012 + this.time * 0.5 + i) * 7;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    this._renderTop(ctx);
    if (this.mode === 'story') this._renderStoryMap(ctx);
    else this._renderQuick(ctx);
    this._renderDetail(ctx);
    this._renderObjective(ctx);
    if (this.storyCard) this._renderStoryCard(ctx);
    ctx.restore();
  }

  // 剧情卡：引子 / 首通线索；不弹在局内，只在世界层出现。
  _renderStoryCard(ctx) {
    const card = this.storyCard;
    const r = this.storyRect;
    if (!card || !r) return;
    ctx.save();
    ctx.fillStyle = 'rgba(2,7,8,0.74)';
    ctx.fillRect(0, 0, this.w, this.h);
    rrect(ctx, r.x, r.y, r.w, r.h, 9);
    ctx.fillStyle = C.panelHi;
    ctx.fill();
    ctx.strokeStyle = C.lineHi;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 日志页的内框与左侧装订线：线索/结局卡都像从航海日志里翻开的一页
    ctx.strokeStyle = 'rgba(150,180,168,0.22)';
    ctx.lineWidth = 1;
    rrect(ctx, r.x + 9, r.y + 9, r.w - 18, r.h - 18, 6);
    ctx.stroke();
    ctx.fillStyle = 'rgba(180,101,90,0.30)';
    ctx.fillRect(r.x + 15, r.y + 18, 1, r.h - 36);

    if (card.ending) {
      // 结局卡：双线框 + 铜绿印章，给一个明确的收束节点
      ctx.strokeStyle = 'rgba(111,175,152,0.55)';
      ctx.lineWidth = 1.4;
      rrect(ctx, r.x + 4, r.y + 4, r.w - 8, r.h - 8, 10);
      ctx.stroke();
      const sx = r.x + r.w - 40, sy = r.y + 34;
      ctx.save();
      ctx.strokeStyle = 'rgba(111,175,152,0.70)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(sx, sy, 15, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(sx, sy, 11.5, 0, TAU); ctx.stroke();
      ctx.fillStyle = C.accentHi;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      snapText(ctx, '终', sx, sy + 1);
      ctx.restore();
    }

    const pad = 22;
    const left = r.x + pad, right = r.x + r.w - pad;
    let y = r.y + 34;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.hi;
    ctx.font = `bold 10px ${FONT}`;
    const kindLabel = card.ending ? '结局 · 航线尽头' : (card.kind === 'clear' ? '线索' : '引子');
    snapText(ctx, `剧情 · ${kindLabel} · ${REGIONS[card.region] ? REGIONS[card.region].name : ''}`, left, y);
    y += 26;
    ctx.fillStyle = C.ink;
    ctx.font = `bold ${this.portrait ? 18 : 20}px ${FONT}`;
    snapText(ctx, card.title, left, y);
    y += 12;
    ctx.fillStyle = C.line;
    ctx.fillRect(left, y, r.w - pad * 2, 1);
    y += 22;

    ctx.fillStyle = C.soft;
    ctx.font = `${this.portrait ? 12 : 13}px ${FONT}`;
    for (const ln of card.lines || []) {
      const lines = wrapText(ctx, ln, r.w - pad * 2, 4);
      for (const s of lines) {
        if (y > this.storyBtn.y - 8) break;
        snapText(ctx, s, left, y);
        y += this.portrait ? 19 : 20;
      }
      y += 6;
    }

    const b = this.storyBtn;
    rrect(ctx, b.x, b.y, b.w, b.h, 6);
    const lg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
    lg.addColorStop(0, '#6faf98'); lg.addColorStop(1, '#4f8a76');
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.fillStyle = C.inkOnAccent;
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    snapText(ctx, card.footer || '继续', b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.restore();
  }

  // 「下一步」指引：只标在推荐且未通关的节点/线索上，玩家不用自己猜。
  _drawNextTag(ctx, x, y, text) {
    ctx.save();
    ctx.font = `bold 10px ${FONT}`;
    const tw = ctx.measureText(text).width + 12;
    const mr = this.mapRect;
    const cx = Math.max(mr.x + tw / 2 + 4, Math.min(mr.x + mr.w - tw / 2 - 4, x));
    const cy = Math.max(mr.y + 14, y);
    rrect(ctx, cx - tw / 2, cy - 8, tw, 16, 4);
    ctx.fillStyle = 'rgba(111,175,152,0.94)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy + 8);
    ctx.lineTo(cx + 4, cy + 8);
    ctx.lineTo(cx, cy + 13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = C.inkOnAccent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    snapText(ctx, text, cx, cy + 1);
    ctx.restore();
  }

  _renderTop(ctx) {
    const w = this.w, topH = this.topH, pad = this.pad;
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, 0, topH);
    g.addColorStop(0, 'rgba(6,18,16,0.98)');
    g.addColorStop(1, 'rgba(5,14,13,0.86)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, topH);
    ctx.fillStyle = C.line;
    ctx.fillRect(0, topH - 1, w, 1);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.ink;
    ctx.font = `bold ${this.portrait ? 17 : 22}px ${FONT}`;
    snapText(ctx, '大世界 · 旧海图', pad + 2, this.portrait ? 30 : 38);
    ctx.font = `10px ${FONT}`;
    ctx.fillStyle = C.faint;
    snapText(ctx, this.mode === 'story' ? 'STORY CHART · 一张正在翻开的旧海图' : 'QUICK SAIL · 不推进探索', pad + 2, this.portrait ? 44 : 54);

    for (const t of this.tabs) {
      const active = this.mode === t.id;
      rrect(ctx, t.x, t.y, t.w, t.h, 6);
      ctx.fillStyle = active ? 'rgba(111,175,152,0.16)' : 'rgba(6,16,14,0.7)';
      ctx.fill();
      ctx.strokeStyle = active ? C.lineHi : C.line;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? C.ink : C.dim;
      ctx.font = `bold ${this.portrait ? 12 : 13}px ${FONT}`;
      snapText(ctx, t.label, t.x + t.w / 2, t.y + t.h / 2 + 1);
    }

    rrect(ctx, this.backRect.x, this.backRect.y, this.backRect.w, this.backRect.h, 6);
    ctx.fillStyle = 'rgba(6,16,14,0.7)';
    ctx.fill();
    ctx.strokeStyle = C.line;
    ctx.stroke();
    ctx.fillStyle = C.dim;
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'center';
    snapText(ctx, '收帆回港', this.backRect.x + this.backRect.w / 2, this.backRect.y + this.backRect.h / 2 + 1);
    ctx.restore();
  }

  _panelFrame(ctx, r) {
    rrect(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  _renderStoryMap(ctx) {
    const mr = this.mapRect;
    this._panelFrame(ctx, mr);
    ctx.save();
    rrect(ctx, mr.x + 2, mr.y + 2, mr.w - 4, mr.h - 4, 7);
    ctx.clip();

    const g = ctx.createLinearGradient(mr.x, mr.y, mr.x, mr.y + mr.h);
    g.addColorStop(0, '#061a1b');
    g.addColorStop(0.6, '#051416');
    g.addColorStop(1, '#030d10');
    ctx.fillStyle = g;
    ctx.fillRect(mr.x, mr.y, mr.w, mr.h);
    this._drawChartPaper(ctx, mr);

    const f = this._fit;
    // 经纬网格
    ctx.strokeStyle = 'rgba(111,175,152,0.07)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD_SIZE.w; x += 512) {
      const px = f.ox + x * f.scale;
      ctx.beginPath(); ctx.moveTo(px, mr.y); ctx.lineTo(px, mr.y + mr.h); ctx.stroke();
    }
    for (let y = 0; y <= WORLD_SIZE.h; y += 512) {
      const py = f.oy + y * f.scale;
      ctx.beginPath(); ctx.moveTo(mr.x, py); ctx.lineTo(mr.x + mr.w, py); ctx.stroke();
    }

    // 航线（世界层的视觉连接，不是传送门）：手绘弧线 + 方向刻度
    this._drawRoutes(ctx);

    // 未定位区域的雾团：中心仍黑，边缘做成有厚度的撕纸/絮状雾
    for (const id of REGION_ORDER) {
      if (this.save.isLocated(id)) continue;
      const p = this._posOf(id);
      const rr = (REGIONS[id].radius || 420) * f.scale * 1.5;
      this._drawFog(ctx, id, p, rr);
    }

    // 推荐目标高亮
    const rec = WORLD.storyHighlight && this.save.recommended ? this.save.recommended() : null;
    if (rec && rec.type === 'region' && this.save.isLocated(rec.id)) {
      const p = this._posOf(rec.id);
      const k = 0.5 + 0.5 * Math.sin(this.time * 2.2);
      ctx.strokeStyle = `rgba(111,175,152,${0.18 + k * 0.22})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 28 + k * 5, 0, Math.PI * 2); ctx.stroke();
    }

    // 已知区域节点
    for (const id of REGION_ORDER) {
      if (!this.save.isLocated(id)) continue;
      this._drawRegionNode(ctx, id, rec);
    }

    // 线索（只指向还没定位的区域）
    for (const id of CLUE_ORDER) {
      if (this.save.isLocated(CLUES[id].leads)) continue;
      this._drawClue(ctx, id, rec);
    }

    // 「下一步」指引：推荐区域/线索上直接写出来，避免玩家在海图上猜。
    if (rec && rec.type === 'region' && this.save.isLocated(rec.regionId)) {
      const st = this.save.region(rec.regionId);
      if (st && !st.cleared) {
        const p = this._posOf(rec.regionId);
        const rad = st.state === 'surveyed' ? 15 : 13;
        this._drawNextTag(ctx, p.x, p.y - rad - 30, '下一步');
      }
    } else if (rec && rec.type === 'clue' && !this.save.isLocated(CLUES[rec.id].leads)) {
      const p = this._cluePosOf(rec.id);
      this._drawNextTag(ctx, p.x, p.y - 28, '下一步 · 追查');
    }

    // 出港口：启航动画从这里（或上一区）出发
    this._drawDock(ctx, mr);

    // 结局标记：收束后在海图角落盖一个「终」印
    if (this.save.isEnding && this.save.isEnding()) {
      const p = this._posOf('isles');
      ctx.save();
      ctx.strokeStyle = 'rgba(111,175,152,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x, p.y - 34, 11, 0, TAU); ctx.stroke();
      ctx.fillStyle = C.accentHi;
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      snapText(ctx, '终', p.x, p.y - 33);
      ctx.restore();
    }

    this._drawCompass(ctx, mr);
    if (this.voyage) this._drawVoyage(ctx);
    ctx.restore();
  }

  _drawRegionNode(ctx, id, rec) {
    const r = REGIONS[id];
    const st = this.save.region(id);
    const p = this._posOf(id);
    const selected = this.sel && this.sel.type === 'region' && this.sel.id === id;
    const surveyed = st.state === 'surveyed';
    const rad = surveyed ? 15 : 13;

    // 已测绘：先铺一层手绘笔触，让节点像被人在图上圈过
    if (surveyed) this._drawBrush(ctx, id, p, rad);

    if (selected) {
      ctx.strokeStyle = 'rgba(216,199,164,0.55)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(p.x, p.y, rad + 9, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.beginPath();
    ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
    ctx.fillStyle = surveyed ? 'rgba(111,175,152,0.22)' : 'rgba(8,20,18,0.95)';
    ctx.fill();
    ctx.strokeStyle = surveyed ? C.accentHi : C.lineHi;
    ctx.lineWidth = surveyed ? 2 : 1.4;
    ctx.stroke();

    // 测绘进度环 0~3
    const prog = Math.max(0, Math.min(WORLD.surveyMax, st.progress | 0));
    if (prog > 0) {
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad + 4, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * prog) / WORLD.surveyMax);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = surveyed ? C.ink : C.soft;
    ctx.font = `bold ${rad >= 15 ? 12 : 11}px ${FONT}`;
    snapText(ctx, r.glyph, p.x, p.y + 1);

    ctx.textBaseline = 'alphabetic';
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillStyle = surveyed ? C.ink : C.soft;
    clipText(ctx, r.name, p.x, p.y + rad + 17, 96);
    ctx.font = `10px ${FONT}`;
    ctx.fillStyle = st.cleared ? C.accentHi : C.dim;
    const locked = st.state !== 'unknown' && !this.save.isLaunchable(id);
    const word = st.cleared ? '已通关' : (surveyed ? '已测绘' : (locked ? '未解锁' : '可启航'));
    snapText(ctx, word, p.x, p.y + rad + 30);
    ctx.fillStyle = C.hi;
    ctx.font = `9px ${FONT}`;
    snapText(ctx, stars(r.danger), p.x, p.y - rad - 8);
    if (r.id === 'isles') {
      ctx.fillStyle = 'rgba(216,199,164,0.72)';
      ctx.font = `9px ${FONT}`;
      snapText(ctx, '航线终点', p.x, p.y + rad + 43);
    }
  }

  _drawClue(ctx, id, rec) {
    const clue = CLUES[id];
    const p = this._cluePosOf(id);
    const selected = this.sel && this.sel.type === 'clue' && this.sel.id === id;
    const highlight = rec && rec.type === 'clue' && rec.id === id;
    const k = 0.5 + 0.5 * Math.sin(this.time * 2.4 + p.x * 0.01);
    const prog = this.save.clueProgress ? this.save.clueProgress(id) : 0;

    ctx.save();
    if (highlight) {
      ctx.strokeStyle = `rgba(111,175,152,${0.16 + k * 0.2})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, 18 + k * 4, 0, Math.PI * 2); ctx.stroke();
    }
    if (selected) {
      ctx.strokeStyle = 'rgba(216,199,164,0.5)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(p.x, p.y, 23, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    if (clue.type === 'lighthouse') {
      // 灯塔：底座 + 旋转光束
      ctx.fillStyle = 'rgba(8,20,18,0.95)';
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x - 6, p.y + 9); ctx.lineTo(p.x - 4, p.y - 8);
      ctx.lineTo(p.x + 4, p.y - 8); ctx.lineTo(p.x + 6, p.y + 9);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      const a = this.time * 1.4;
      ctx.strokeStyle = `rgba(111,175,152,${0.2 + k * 0.18})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 8);
      ctx.lineTo(p.x + Math.cos(a) * 30, p.y - 8 + Math.sin(a) * 30);
      ctx.stroke();
    } else if (clue.type === 'fragment') {
      ctx.translate(p.x, p.y);
      ctx.rotate(-0.18);
      ctx.fillStyle = 'rgba(216,199,164,0.14)';
      ctx.strokeStyle = C.hi;
      ctx.lineWidth = 1.2;
      rrect(ctx, -9, -9, 18, 18, 2);
      ctx.fill(); ctx.stroke();
      ctx.rotate(0.18);
      ctx.fillStyle = C.hi;
      ctx.font = `bold 10px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      snapText(ctx, '图', 0, 1);
    } else {
      // 传闻：气泡 + 方向弧
      ctx.fillStyle = 'rgba(8,20,18,0.95)';
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.accentHi;
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      snapText(ctx, '谣', p.x, p.y + 1);
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = selected ? C.ink : C.dim;
    ctx.font = `10px ${FONT}`;
    const label = clue.type === 'fragment' ? `${clue.title} ${prog}/${clue.total}` : clue.title;
    const lw = Math.min(108, ctx.measureText(label).width + 2);
    let lx = p.x + 15;
    if (lx + lw > this.mapRect.x + this.mapRect.w - 8) lx = p.x - 15 - lw;
    clipText(ctx, label, lx, p.y - 3, 108);
    ctx.restore();
  }

  _drawCompass(ctx, mr) {
    const cx = mr.x + mr.w - 34, cy = mr.y + 34;
    ctx.save();
    ctx.strokeStyle = 'rgba(111,175,152,0.30)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 20); ctx.lineTo(cx, cy + 20);
    ctx.moveTo(cx - 20, cy); ctx.lineTo(cx + 20, cy);
    ctx.stroke();
    ctx.fillStyle = C.accent;
    ctx.beginPath(); ctx.moveTo(cx, cy - 19); ctx.lineTo(cx - 3, cy - 8); ctx.lineTo(cx + 3, cy - 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.faint;
    ctx.font = `9px ${FONT}`;
    ctx.textAlign = 'center';
    snapText(ctx, '北', cx, cy - 24);
    ctx.restore();
  }

  _renderQuick(ctx) {
    const mr = this.mapRect;
    this._panelFrame(ctx, mr);
    const pad = 14;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.ink;
    ctx.font = `bold 16px ${FONT}`;
    snapText(ctx, '快速航行 · 已测绘区域', mr.x + pad, mr.y + 28);
    ctx.fillStyle = C.faint;
    ctx.font = `10px ${FONT}`;
    snapText(ctx, '跳过海图与迷雾；不产图纸/线索/测绘度，只带回 60% 遗物。', mr.x + pad, mr.y + 44);

    if (!this.quickRows.length) {
      ctx.fillStyle = C.dim;
      ctx.font = `12px ${FONT}`;
      snapText(ctx, '还没有已测绘区域。先回剧情模式完成一次初次测绘。', mr.x + pad, mr.y + 86);
    }
    for (const row of this.quickRows) {
      const r = REGIONS[row.id];
      const st = this.save.region(row.id);
      const on = this.sel && this.sel.type === 'region' && this.sel.id === row.id;
      rrect(ctx, row.x, row.y, row.w, row.h, 6);
      ctx.fillStyle = on ? C.rowHi : C.row;
      ctx.fill();
      ctx.strokeStyle = on ? C.lineHi : C.line;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = C.ink;
      ctx.font = `bold 13px ${FONT}`;
      snapText(ctx, r.name, row.x + 14, row.y + 18);
      ctx.fillStyle = C.hi;
      ctx.font = `10px ${FONT}`;
      snapText(ctx, stars(r.danger), row.x + 14, row.y + 34);
      ctx.fillStyle = C.accentHi;
      ctx.font = `10px ${FONT}`;
      snapText(ctx, `测绘 ${st.progress}/${WORLD.surveyMax}`, row.x + row.w - 84, row.y + 18);
      ctx.fillStyle = C.faint;
      snapText(ctx, r.boss, row.x + row.w - 84, row.y + 34);
    }

    if (this.randomRect) {
      const b = this.randomRect;
      rrect(ctx, b.x, b.y, b.w, b.h, 6);
      ctx.fillStyle = 'rgba(111,175,152,0.12)';
      ctx.fill();
      ctx.strokeStyle = C.lineHi;
      ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = C.ink;
      ctx.font = `bold 13px ${FONT}`;
      snapText(ctx, '随机启航 · 3:00', b.x + b.w / 2, b.y + b.h / 2 + 1);
    }
  }

  _renderDetail(ctx) {
    const p = this.panelRect;
    this._panelFrame(ctx, p);
    // 短屏紧凑排版：只留区域名/危险/状态/进度/产出/BOSS/修正，内容裁到启航按钮上方
    const compact = this.portrait && p.h < 300;
    const pad = compact ? 12 : 16;
    const left = p.x + pad, right = p.x + p.w - pad;
    let y = p.y + (compact ? 22 : 26);
    const clipBottom = this.launchRect
      ? (this.tideBlock ? this.tideBlock.y - 4 : this.launchRect.y - 6)
      : (this.tideBlock ? this.tideBlock.y - 4 : p.y + p.h - 8);
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x + 1, p.y + 1, p.w - 2, Math.max(0, clipBottom - p.y - 1));
    ctx.clip();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    if (!this.sel) {
      ctx.fillStyle = C.dim;
      ctx.font = `12px ${FONT}`;
      snapText(ctx, '选择一处区域或线索查看详情。', left, y + 8);
      ctx.restore();
      return;
    }

    if (this.sel.type === 'clue') {
      this._renderClueDetail(ctx, p, left, right, y);
      ctx.restore();
      return;
    }

    const r = REGIONS[this.sel.id];
    const st = this.save.region(this.sel.id);
    if (!r || !st) { ctx.restore(); return; }
    const quick = this.mode === 'quick';

    ctx.fillStyle = C.hi;
    ctx.font = `bold 10px ${FONT}`;
    snapText(ctx, quick ? 'Q U I C K  S A I L' : `R E G I O N · ${String(REGION_ORDER.indexOf(r.id) + 1).padStart(2, '0')}`, left, y);
    y += compact ? 21 : 25;
    ctx.fillStyle = C.ink;
    ctx.font = `bold ${compact ? 19 : 22}px ${FONT}`;
    snapText(ctx, r.name, left, y);
    ctx.fillStyle = C.hi;
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'right';
    snapText(ctx, stars(r.danger), right, y);
    ctx.textAlign = 'left';
    y += compact ? 19 : 22;

    ctx.fillStyle = st.cleared ? C.accentHi : (st.state === 'surveyed' ? C.accentHi : C.dim);
    ctx.font = `11px ${FONT}`;
    const locked = st.state !== 'unknown' && !this.save.isLaunchable(r.id);
    const stateWord = st.state === 'unknown' ? '未定位 · 迷雾中' : st.cleared ? '已测绘 · 已通关' : st.state === 'surveyed' ? '已测绘 · 可反复启航' : locked ? '已定位 · 未解锁' : '已定位 · 可启航';
    snapText(ctx, stateWord, left, y);
    y += compact ? 17 : 20;

    // 测绘进度
    const prog = Math.max(0, Math.min(WORLD.surveyMax, st.progress | 0));
    ctx.fillStyle = C.dim;
    ctx.font = `11px ${FONT}`;
    snapText(ctx, '测绘进度', left, y);
    const bx = left + 62, bw = right - bx - 34;
    rrect(ctx, bx, y - 8, bw, 7, 3.5);
    ctx.fillStyle = 'rgba(150,180,168,0.16)';
    ctx.fill();
    if (prog > 0) {
      rrect(ctx, bx, y - 8, Math.max(6, bw * prog / WORLD.surveyMax), 7, 3.5);
      ctx.fillStyle = C.accent;
      ctx.fill();
    }
    ctx.fillStyle = C.soft;
    ctx.font = `10px ${FONT}`;
    snapText(ctx, `${prog}/${WORLD.surveyMax}`, right - 28, y);
    y += compact ? 20 : 24;

    if (st.state === 'unknown') {
      ctx.fillStyle = C.danger;
      ctx.font = `bold 12px ${FONT}`;
      snapText(ctx, '迷雾未散 · 先追查线索定位', left, y + 6);
      y += 30;
      ctx.fillStyle = C.dim;
      ctx.font = `12px ${FONT}`;
      for (const ln of wrapText(ctx, r.desc, p.w - pad * 2, compact ? 2 : 4)) { snapText(ctx, ln, left, y); y += 18; }
      ctx.restore();
      return;
    }

    // 产出与修正
    y += compact ? 2 : 6;
    ctx.fillStyle = C.hi;
    ctx.font = `bold 10px ${FONT}`;
    snapText(ctx, quick ? '本次带回（快速）' : '本次可能带回', left, y);
    y += compact ? 15 : 18;
    ctx.fillStyle = C.soft;
    ctx.font = `11px ${FONT}`;
    snapText(ctx, quick ? `遗物按 ${Math.round(WORLD.quickRelicRate * 100)}% 结算` : `遗物 ${r.relics[0]}–${r.relics[1]}`, left, y);
    y += compact ? 15 : 17;
    const gotBp = this.save.hasBlueprint && this.save.hasBlueprint(r.blueprint.id);
    const shipBp = r.blueprint.kind === 'ship';
    ctx.fillStyle = gotBp ? C.accentHi : C.dim;
    const bpLine = quick
      ? '不给图纸 · 不推进测绘'
      : `${gotBp ? '已获得图纸' : '首通图纸'}：${r.blueprint.name}${r.blueprint.short ? `（${r.blueprint.short}）` : ''}${shipBp ? ' · 船型页设为在用生效' : ''}`;
    clipText(ctx, bpLine, left, y, p.w - pad * 2);
    y += compact ? 15 : 17;
    if (!quick && !this.portrait && r.blueprint.effect) {
      ctx.fillStyle = gotBp ? C.accentHi : C.faint;
      ctx.font = `10px ${FONT}`;
      clipText(ctx, `效果：${r.blueprint.effect}`, left, y, p.w - pad * 2);
      y += 15;
    }
    if (!quick) {
      snapText(ctx, `BOSS：${r.boss}`, left, y);
      y += compact ? 15 : 17;
    }
    clipText(ctx, `区域修正：${r.mods.join(' · ')}`, left, y, p.w - pad * 2);
    y += compact ? 16 : 22;

    if (!compact) {
      // 传闻 / 日志：已读剧情节点直接标在区域详情里
      const story = quick ? null : storyForRegion(r.id, 'intro');
      const storyRead = !!(story && this.save.hasStory && this.save.hasStory(story.id));
      const logLabel = quick
        ? '快速模式不推进探索'
        : story ? `剧情 · ${story.title} · ${storyRead ? '已读' : '未读'}` : '航海日志';
      ctx.fillStyle = story ? (storyRead ? C.faint : C.accentHi) : C.faint;
      ctx.font = `10px ${FONT}`;
      clipText(ctx, logLabel, left, y, p.w - pad * 2);
      y += 16;
      ctx.fillStyle = C.dim;
      ctx.font = `12px ${FONT}`;
      const descLines = wrapText(ctx, quick ? '直接进入标准幸存者局：3 分钟、自动开火、升级三选一、割草 + BOSS。' : r.desc, p.w - pad * 2, 4);
      for (const ln of descLines) { snapText(ctx, ln, left, y); y += 18; }
    }

    // 锁定原因（默认不锁；保留强制顺序的展示位）
    if (!quick && !this.save.isLaunchable(r.id)) {
      ctx.fillStyle = C.danger;
      ctx.font = `bold 11px ${FONT}`;
      const prev = this.save.prevOf(r.id);
      snapText(ctx, `锁定：先完成${prev ? REGIONS[prev].name : '前置区域'}`, left, p.y + p.h - 70);
    }

    // 启航按钮（画在裁剪区之外，按钮本身不被裁）
    ctx.restore();
    // P18-B5：潮汐档位开关 + 当前档差异说明（始终在裁剪区外，保证看得见）
    if (this.tideBlock && this.tideRects.length) {
      const tb = this.tideBlock;
      const curTier = (this.save && this.save.tideTier && this.save.tideTier(r.id)) || 0;
      const info = tideTierInfo(curTier);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = C.hi;
      ctx.font = `bold 10px ${FONT}`;
      const head = `潮汐 · ${info.name}（${info.tag}）`;
      snapText(ctx, head, tb.x, tb.y + 7);
      ctx.fillStyle = curTier === 2 ? C.danger : (curTier === 1 ? C.hi : C.dim);
      ctx.font = `8px ${FONT}`;
      const headW = ctx.measureText(head).width;
      clipText(ctx, `${tideDiffText(r.id, curTier)}`, tb.x + headW + 8, tb.y + 7, tb.w - headW - 8);
      for (const tr of this.tideRects) {
        const tier = tr.tier;
        const on = tier === curTier;
        const ti = TIDE_TIERS[tier];
        rrect(ctx, tr.x, tr.y, tr.w, tr.h, 5);
        ctx.fillStyle = on ? (tier === 2 ? 'rgba(180,101,90,0.22)' : 'rgba(111,175,152,0.20)') : C.row;
        ctx.fill();
        ctx.strokeStyle = on ? (tier === 2 ? C.danger : C.lineHi) : C.line;
        ctx.lineWidth = on ? 1.5 : 1;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = on ? C.ink : C.dim;
        ctx.font = `${on ? 'bold ' : ''}11px ${FONT}`;
        snapText(ctx, `${ti.name} ${ti.tag}`, tr.x + tr.w / 2, tr.y + tr.h / 2 + 1);
      }
    }
    if (this.launchRect) {
      const b = this.launchRect;
      rrect(ctx, b.x, b.y, b.w, b.h, 6);
      const lg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      lg.addColorStop(0, '#6faf98'); lg.addColorStop(1, '#4f8a76');
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.fillStyle = C.inkOnAccent;
      ctx.font = `bold 14px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      snapText(ctx, quick ? `快速启航 · 3:00 · ${Math.round(WORLD.quickRelicRate * 100)}% 遗物` : '启航 · 3:00 标准幸存者局', b.x + b.w / 2, b.y + b.h / 2 + 1);
      ctx.textAlign = 'left';
    }
  }

  _renderClueDetail(ctx, p) {
    const clue = CLUES[this.sel.id];
    if (!clue) return;
    // 线索卡：一张夹在航海日志里的纸页——纸纹、装订线、胶带、类型印章。
    const card = { x: p.x + 8, y: p.y + 8, w: p.w - 16, h: p.h - 16 };
    const left = card.x + 40;
    const right = card.x + card.w - 14;
    const bag = this._grain || makeGrain();
    ctx.save();
    rrect(ctx, card.x, card.y, card.w, card.h, 4);
    ctx.clip();
    const pg = ctx.createLinearGradient(0, card.y, 0, card.y + card.h);
    pg.addColorStop(0, 'rgba(12,28,24,0.98)');
    pg.addColorStop(0.6, 'rgba(8,20,18,0.98)');
    pg.addColorStop(1, 'rgba(6,16,14,0.99)');
    ctx.fillStyle = pg;
    ctx.fillRect(card.x, card.y, card.w, card.h);
    // 纸纤维
    ctx.lineCap = 'round';
    for (const f of bag.fibers) {
      const fx = card.x + f.x * card.w;
      const fy = card.y + f.y * card.h;
      ctx.strokeStyle = `rgba(185,201,194,${f.a * 0.9})`;
      ctx.lineWidth = f.w * 0.8;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + f.len * card.w, fy); ctx.stroke();
    }
    // 装订线
    ctx.fillStyle = 'rgba(180,101,90,0.28)';
    ctx.fillRect(card.x + 32, card.y + 10, 1, card.h - 20);
    // 胶带：斜贴在左上角
    ctx.save();
    ctx.translate(card.x + 18, card.y + 9);
    ctx.rotate(-0.32);
    ctx.fillStyle = 'rgba(216,199,164,0.16)';
    ctx.fillRect(-13, -6, 26, 12);
    ctx.strokeStyle = 'rgba(216,199,164,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-13, -6, 26, 12);
    ctx.restore();
    // 底部撕口
    ctx.fillStyle = C.panel;
    for (let i = 0; i < 16; i++) {
      const tw = card.w / 16;
      const x0 = card.x + i * tw;
      ctx.beginPath();
      ctx.moveTo(x0, card.y + card.h);
      ctx.lineTo(x0 + tw * 0.5, card.y + card.h - 4 - (i % 3) * 2);
      ctx.lineTo(x0 + tw, card.y + card.h);
      ctx.closePath(); ctx.fill();
    }

    let yy = card.y + 26;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.hi;
    ctx.font = `bold 9px ${FONT}`;
    const pageNo = String(CLUE_ORDER.indexOf(clue.id) + 1).padStart(2, '0');
    snapText(ctx, `航海日志 · 线索页 ${pageNo}`, left, yy);
    // 类型印章
    const stamp = clue.type === 'fragment' ? '图' : clue.type === 'lighthouse' ? '灯' : '谣';
    const sx = right - 22, sy = card.y + 14;
    rrect(ctx, sx, sy, 22, 22, 3);
    ctx.fillStyle = 'rgba(111,175,152,0.10)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(111,175,152,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = C.accentHi;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    snapText(ctx, stamp, sx + 11, sy + 12);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

    yy += 26;
    ctx.fillStyle = C.ink;
    ctx.font = `bold 18px ${FONT}`;
    clipText(ctx, clue.title, left, yy, right - left);
    yy += 20;
    ctx.fillStyle = C.dim;
    ctx.font = `10px ${FONT}`;
    clipText(ctx, clue.source, left, yy, right - left);
    yy += 18;
    ctx.fillStyle = C.accentHi;
    ctx.font = `bold 10px ${FONT}`;
    clipText(ctx, `指向：${REGIONS[clue.leads].name} · ${stars(REGIONS[clue.leads].danger)}`, left, yy, right - left);
    yy += 18;
    ctx.fillStyle = C.hi;
    ctx.font = `9px ${FONT}`;
    const prog = this.save.clueProgress(clue.id);
    clipText(ctx, clue.hint || '', left, yy, right - left - 30);
    ctx.textAlign = 'right';
    snapText(ctx, `${prog}/${clue.total}`, right, yy);
    ctx.textAlign = 'left';
    yy += 18;
    ctx.strokeStyle = 'rgba(150,180,168,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(left, yy - 8); ctx.lineTo(right, yy - 8); ctx.stroke();
    ctx.fillStyle = C.soft;
    ctx.font = `11px ${FONT}`;
    for (const ln of wrapText(ctx, clue.text, right - left, 5)) {
      if (yy > card.y + card.h - 34) break;
      snapText(ctx, ln, left, yy); yy += 17;
    }
    ctx.fillStyle = C.faint;
    ctx.font = `9px ${FONT}`;
    for (const ln of wrapText(ctx, '线索不靠随机：首通必定位下一区；异常缺片时，连续 2 次返航后第 3 次补齐。', right - left, 2)) {
      if (yy > card.y + card.h - 14) break;
      snapText(ctx, ln, left, yy); yy += 14;
    }
    ctx.restore();

    // 纸页外框与右上角回形针
    rrect(ctx, card.x, card.y, card.w, card.h, 4);
    ctx.strokeStyle = C.lineHi;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(216,199,164,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(card.x + card.w - 20, card.y + 20, 5, -1.2, 1.8);
    ctx.stroke();
  }

  _renderObjective(ctx) {
    const o = this.objective;
    rrect(ctx, o.x, o.y - 6, o.w, o.h + 8, 5);
    ctx.fillStyle = 'rgba(6,16,14,0.72)';
    ctx.fill();
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1;
    ctx.stroke();

    let text = '';
    if (this.mode === 'quick') text = '快速航行不推进探索 · 只带回遗物';
    else if (this.save.isEnding && this.save.isEnding()) {
      text = '航线已收束 · 五片海自由探索（图纸加成仍生效）';
    } else {
      const rec = this.save.recommended ? this.save.recommended() : null;
      if (rec && rec.type === 'clue' && CLUES[rec.id]) {
        text = `当前目标：追查「${CLUES[rec.id].title}」，定位${REGIONS[CLUES[rec.id].leads].name}`;
      } else if (rec && REGIONS[rec.regionId]) {
        text = `当前目标：完成${REGIONS[rec.regionId].name}的初次测绘`;
      } else text = '当前目标：五区已测绘，自由探索';
    }

    const stat = this.portrait
      ? `测绘 ${this.save.surveyTotal()}/15 · 图纸 ${this.save.blueprintCount()}`
      : `测绘 ${this.save.surveyTotal()}/15 · 线索 ${this.save.clueResolvedCount()}/${CLUE_ORDER.length} · 图纸 ${this.save.blueprintCount()}/5`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = `10px ${FONT}`;
    const statW = ctx.measureText(stat).width;
    ctx.fillStyle = C.faint;
    snapText(ctx, stat, o.x + o.w - 10, o.y + o.h / 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = C.soft;
    ctx.font = `11px ${FONT}`;
    clipText(ctx, text, o.x + 10, o.y + o.h / 2 + 1, o.w - statW - 28);
  }
}
