


const TIER = { low: 0, mid: 1, high: 2 };

function makeCanvas(w, h) {
  let c = null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) {  }
  if (!c && typeof document !== 'undefined') c = document.createElement('canvas');
  if (!c) return null;
  c.width = Math.max(1, Math.floor(w));
  c.height = Math.max(1, Math.floor(h));
  return c;
}

export class PostFX {
  constructor(tier = 'high') {
    this.tier = TIER[tier] === undefined ? 2 : TIER[tier];
    this.w = 0;
    this.h = 0;
    this.grade = null;
    this.haze = null;
    this.focus = null;
  }

  setTier(tier) {
    const v = typeof tier === 'number'
      ? Math.max(0, Math.min(2, tier | 0))
      : (TIER[tier] === undefined ? 2 : TIER[tier]);
    if (v === this.tier) return;
    this.tier = v;
    this.grade = null;
    this.haze = null;
    this.focus = null;
  }

  
  pulse() {}

  update() {}

  _resize(w, h) {
    this.w = Math.max(1, Math.round(w));
    this.h = Math.max(1, Math.round(h));
    this.grade = null;
    this.haze = null;
  }

  _build() {
    const w = this.w, h = this.h;
    const c = makeCanvas(w, h);
    if (!c) return;
    const g = c.getContext('2d');
    
    const top = g.createLinearGradient(0, 0, 0, h * 0.55);
    top.addColorStop(0, 'rgba(30,72,86,0.10)');
    top.addColorStop(0.6, 'rgba(26,62,74,0.03)');
    top.addColorStop(1, 'rgba(26,62,74,0)');
    g.fillStyle = top;
    g.fillRect(0, 0, w, h * 0.55);
    
    const bot = g.createLinearGradient(0, h, 0, h * 0.42);
    bot.addColorStop(0, 'rgba(2,12,14,0.12)');
    bot.addColorStop(1, 'rgba(2,12,14,0)');
    g.fillStyle = bot;
    g.fillRect(0, h * 0.42, w, h * 0.58);
    
    const warm = g.createRadialGradient(w * 0.18, h * 0.12, 10, w * 0.18, h * 0.12, Math.max(w, h) * 0.62);
    warm.addColorStop(0, 'rgba(216,199,164,0.06)');
    warm.addColorStop(1, 'rgba(216,199,164,0)');
    g.fillStyle = warm;
    g.fillRect(0, 0, w, h);
    this.grade = c;

    
    const hz = makeCanvas(w, h);
    if (!hz) return;
    const hg = hz.getContext('2d');
    let seed = 0x51A7E2;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    
    const bd = hg.createLinearGradient(0, h, 0, h * 0.45);
    bd.addColorStop(0, 'rgba(0,8,10,0.20)');
    bd.addColorStop(0.55, 'rgba(0,8,10,0.07)');
    bd.addColorStop(1, 'rgba(0,8,10,0)');
    hg.fillStyle = bd;
    hg.fillRect(0, h * 0.45, w, h * 0.55);
    
    const blots = 5;
    for (let i = 0; i < blots; i++) {
      const bx = rnd() * w, by = rnd() * h;
      const br = Math.max(w, h) * (0.22 + rnd() * 0.26);
      const warmBlot = i % 2 === 0;
      const bg = hg.createRadialGradient(bx, by, br * 0.1, bx, by, br);
      bg.addColorStop(0, warmBlot ? 'rgba(216,199,164,0.035)' : 'rgba(10,34,32,0.05)');
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      hg.fillStyle = bg;
      hg.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    
    hg.fillStyle = 'rgba(12,34,36,0.045)';
    hg.fillRect(0, 0, w, h);
    
    const fibers = Math.min(1200, Math.floor(w * h / 2200));
    for (let i = 0; i < fibers; i++) {
      const x = rnd() * w, y = rnd() * h;
      const len = 2 + rnd() * 10;
      const a = 0.012 + rnd() * 0.035;
      hg.strokeStyle = `rgba(234,217,184,${a.toFixed(3)})`;
      hg.lineWidth = 1;
      hg.beginPath();
      hg.moveTo(x, y);
      hg.lineTo(x + len, y + (rnd() - 0.5) * 1.6);
      hg.stroke();
    }
    
    const n = Math.min(2600, Math.floor(w * h / 900));
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() * h;
      const a = 0.015 + rnd() * 0.035;
      hg.fillStyle = rnd() < 0.55 ? `rgba(190,220,212,${a.toFixed(3)})` : `rgba(0,8,10,${a.toFixed(3)})`;
      hg.fillRect(x, y, 1, 1);
    }
    
    const edge = Math.max(14, Math.min(w, h) * 0.06);
    const edgeGrads = [
      [0, 0, 0, edge, 0, 0, w, edge],
      [0, h, 0, h - edge, 0, h - edge, w, edge],
      [0, 0, edge, 0, 0, 0, edge, h],
      [w, 0, w - edge, 0, w - edge, 0, edge, h],
    ];
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of edgeGrads) {
      const lg = hg.createLinearGradient(x0, y0, x1, y1);
      lg.addColorStop(0, 'rgba(4,16,14,0.28)');
      lg.addColorStop(1, 'rgba(4,16,14,0)');
      hg.fillStyle = lg;
      hg.fillRect(rx, ry, rw, rh);
    }
    this.haze = hz;

    
    
    const R = Math.max(w, h) * 2;
    const fc = makeCanvas(R, R);
    if (fc) {
      const fg = fc.getContext('2d');
      const grd = fg.createRadialGradient(R / 2, R / 2, R * 0.18, R / 2, R / 2, R / 2);
      grd.addColorStop(0, 'rgba(0,0,0,0)');
      grd.addColorStop(0.50, 'rgba(0,6,8,0)');
      grd.addColorStop(0.75, 'rgba(0,6,8,0.09)');
      grd.addColorStop(1, 'rgba(0,6,8,0.26)');
      fg.fillStyle = grd;
      fg.fillRect(0, 0, R, R);
      this.focus = fc;
      this.focusR = R;
    }
  }

  render(ctx, w, h, opts = {}) {
    if (this.tier <= 0) return;
    if (w !== this.w || h !== this.h) this._resize(w, h);
    if (!this.grade) this._build();
    if (!this.grade) return;
    const menu = !!opts.menu;
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = menu ? 0.14 : (this.tier >= 2 ? 0.24 : 0.18);
    ctx.drawImage(this.grade, 0, 0, w, h);
    ctx.restore();
    
    if (!menu && this.haze && this.tier >= 1) {
      ctx.save();
      ctx.globalAlpha = this.tier >= 2 ? 1 : 0.65;
      ctx.drawImage(this.haze, 0, 0, w, h);
      ctx.restore();
    }
    
    if (!menu && this.focus && this.focusR && this.tier >= 2 && opts.focus) {
      const fx = opts.focus.x, fy = opts.focus.y;
      const r = this.focusR;
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.drawImage(this.focus, fx - r / 2, fy - r / 2, r, r);
      ctx.restore();
    }
  }
}







export const BACKDROP_TIERS = Object.freeze({
  low: Object.freeze({ level: 0, maxLayers: 1, blur: false, label: '低' }),
  mid: Object.freeze({ level: 1, maxLayers: 2, blur: false, label: '中' }),
  high: Object.freeze({ level: 2, maxLayers: 3, blur: true, label: '高' }),
});

function normalizeBackdropTier(tier) {
  if (typeof tier === 'number') return tier <= 0 ? 'low' : tier === 1 ? 'mid' : 'high';
  const t = String(tier || '').toLowerCase();
  return t === 'low' || t === 'mid' || t === 'high' ? t : 'high';
}

export function resolveBackdropTier(renderTier, settings) {
  if (settings && settings.reduceFx) return 'low';
  const t = normalizeBackdropTier(renderTier);
  return t === 'low' ? 'low' : t;
}

export class BackdropFX {
  constructor(tier = 'high') {
    this.tier = 'high';
    this.def = BACKDROP_TIERS.high;
    this._blurCanvas = null;
    this._blurCtx = null;
    this._key = '';
    this._filterSupported = null;
    this._blurActive = false;
    this.stats = { tier: 'high', layers: 0, blur: false, cached: false };
    this.setTier(tier);
  }

  setTier(tier) {
    const t = normalizeBackdropTier(tier);
    if (t === this.tier && this.def === BACKDROP_TIERS[t]) return;
    this.tier = t;
    this.def = BACKDROP_TIERS[t];
    this._invalidate();
  }

  _invalidate() {
    this._key = '';
    this._blurCanvas = null;
    this._blurCtx = null;
    this._blurActive = false;
  }

  _canFilter() {
    if (this._filterSupported !== null) return this._filterSupported;
    try {
      const c = makeCanvas(4, 4);
      const g = c && c.getContext('2d');
      if (!g) { this._filterSupported = false; return false; }
      g.filter = 'blur(1px)';
      this._filterSupported = g.filter === 'blur(1px)';
    } catch (e) { this._filterSupported = false; }
    return this._filterSupported;
  }

  
  
  prepare(snapshot, w, h, key = '') {
    if (this.def.level < 2 || !snapshot || !this._canFilter()) {
      this._blurActive = false;
      return false;
    }
    const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
    const cacheKey = `${W}x${H}|${key}`;
    if (this._blurCanvas && this._key === cacheKey) return true;
    const qw = Math.max(1, Math.ceil(W / 4)), qh = Math.max(1, Math.ceil(H / 4));
    if (!this._blurCanvas) this._blurCanvas = makeCanvas(qw, qh);
    else if (this._blurCanvas.width !== qw || this._blurCanvas.height !== qh) {
      this._blurCanvas.width = qw; this._blurCanvas.height = qh;
    }
    if (!this._blurCanvas) { this._blurActive = false; return false; }
    const g = this._blurCanvas.getContext('2d');
    if (!g) { this._blurActive = false; return false; }
    try {
      g.clearRect(0, 0, qw, qh);
      g.filter = 'blur(2px)';
      g.drawImage(snapshot, 0, 0, qw, qh);
      g.filter = 'none';
      this._key = cacheKey;
      this._blurActive = true;
      return true;
    } catch (e) {
      this._blurActive = false;
      return false;
    }
  }

  
  draw(ctx, x, y, w, h, opts = {}) {
    const lvl = this.def.level;
    let layers = 0;
    let blur = false;
    const alpha = opts.alpha == null ? 1 : Math.max(0, Math.min(1, opts.alpha));
    ctx.save();
    ctx.globalAlpha *= alpha;
    
    ctx.fillStyle = opts.scrim || 'rgba(4,16,19,0.72)';
    ctx.fillRect(x, y, w, h);
    layers++;
    
    if (lvl >= 1) {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, opts.top || 'rgba(4,16,19,0.18)');
      g.addColorStop(0.55, 'rgba(4,16,19,0)');
      g.addColorStop(1, opts.bottom || 'rgba(0,6,8,0.34)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      layers++;
    }
    
    if (lvl >= 2 && this._blurActive && this._blurCanvas) {
      try {
        ctx.save();
        ctx.globalAlpha *= opts.blurAlpha == null ? 0.55 : opts.blurAlpha;
        ctx.drawImage(this._blurCanvas, x, y, w, h);
        ctx.restore();
        layers++;
        blur = true;
      } catch (e) {  }
    }
    ctx.restore();
    this.stats = { tier: this.tier, layers, blur, cached: !!this._key };
    return this.stats;
  }
}
