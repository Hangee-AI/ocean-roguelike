


import { getThemeId } from './theme.js';
import { COLOR as C, alpha as tokAlpha } from './design/tokens.js';
import { MENU_BG_MANIFEST } from './menubgmanifest.js';
const DPR_MAX = 2;

// P24 主菜单轮换背景：美术线 docs/P24/bg/manifest.json 全分支未找到，
// 先用视觉线已生成的 4 张 1280×720 暗黑海面运行时图；每张另备 960×540 低档图。
// 后续交付可注入 globalThis.__P24_MENU_BG_MANIFEST__ 或调用 setManifest()（hi/lo/layers 均兼容）。
const MENU_BG_HOLD = 10;
const MENU_BG_FADE = 1.8;
const MENU_BG_DEFAULT = MENU_BG_MANIFEST;

function clampNum(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smooth01(v) {
  const k = clampNum(v, 0, 1);
  return k * k * (3 - 2 * k);
}

function pickSrc(entry, low) {
  if (!entry) return null;
  if (typeof entry === 'string') return entry;
  const keys = low
    ? ['lo', 'low', 'sd', 'small', '960', '844', '1280']
    : ['hi', 'high', 'hd', 'large', '1920', '1080', '1280'];
  for (const k of keys) {
    if (typeof entry[k] === 'string' && entry[k]) return entry[k];
  }
  const res = entry.resolutions || entry.res;
  if (res && typeof res === 'object') {
    for (const k of keys) {
      if (typeof res[k] === 'string' && res[k]) return res[k];
    }
    const vals = Object.keys(res).sort((a, b) => Number(a) - Number(b))
      .map((k) => res[k]).filter((v) => typeof v === 'string' && v);
    if (vals.length) return low ? vals[0] : vals[vals.length - 1];
  }
  for (const k of ['src', 'file', 'path', 'image']) {
    if (typeof entry[k] === 'string' && entry[k]) return entry[k];
  }
  return null;
}

function normalizeScene(sc, idx) {
  if (!sc) return null;
  if (typeof sc === 'string') {
    return {
      id: `scene${idx}`, label: `scene${idx}`, entry: sc, layers: null,
      focus: { x: 0.5, y: 0.5 }, lamp: null, lamps: null, beam: null, fog: true, near: true,
    };
  }
  if (typeof sc !== 'object') return null;
  const id = String(sc.id || sc.scene || sc.sceneId || `scene${idx}`);
  const rawLayers = Array.isArray(sc.layers) ? sc.layers : null;
  const layers = rawLayers && rawLayers.length ? rawLayers.map((l, li) => {
    const name = String(l.id || l.name || l.role || `layer${li}`);
    return {
      id: name,
      depth: Number.isFinite(+l.depth) ? +l.depth : (li === 0 ? 0.3 : li === 1 ? 0.62 : 0.95),
      parallax: l.parallax !== false,
      fog: l.fog === true || /fog|mist|cloud/i.test(name),
      light: l.light === true || /lamp|light|glow/i.test(name),
      entry: l,
    };
  }) : null;
  return {
    id,
    label: sc.label || sc.title || id,
    entry: sc,
    layers,
    focus: sc.focus && Number.isFinite(+sc.focus.x) ? { x: +sc.focus.x, y: +sc.focus.y } : { x: 0.5, y: 0.5 },
    lamp: sc.lamp || null,
    lamps: Array.isArray(sc.lamps) ? sc.lamps : null,
    beam: sc.beam || null,
    fog: sc.fog !== false,
    near: sc.near !== false,
  };
}

function normalizeManifest(m) {
  if (!m) return null;
  const raw = Array.isArray(m) ? m : (m.scenes || m.items || m.backgrounds || []);
  if (!Array.isArray(raw)) return null;
  const scenes = raw.map(normalizeScene).filter(Boolean);
  if (!scenes.length) return null;
  const rot = (!Array.isArray(m) && m.rotation) || {};
  const hold = clampNum(Number.isFinite(+rot.hold) ? +rot.hold : MENU_BG_HOLD, 8, 12);
  const fade = clampNum(Number.isFinite(+rot.fade) ? +rot.fade : MENU_BG_FADE, 0.6, 4);
  return { version: m.version || 'custom', hold, fade, scenes };
}

function makeCanvas(w, h) {
  let c = null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) {  }
  if (!c && typeof document !== 'undefined') c = document.createElement('canvas');
  if (!c) return null;
  c.width = Math.max(1, Math.floor(w));
  c.height = Math.max(1, Math.floor(h));
  return c;
}

function now() {
  return (globalThis.performance && performance.now) ? performance.now() : Date.now();
}

export function resolveMenuTheme() {
  return getThemeId();
}

export class MenuBackdrop {
  constructor(images, theme, opts = {}) {
    this.images = images || null;
    this.theme = theme || getThemeId();
    this.settings = opts.settings || null;
    
    const t = opts.tier || (images && images.low ? 'low' : 'high');
    this.tier = t === 'low' || t === 'mid' ? t : 'high';
    this.quality = this.tier === 'low' ? 0 : this.tier === 'mid' ? 1 : 2;
    this.w = 0;
    this.h = 0;
    this.static = null;
    this.cloud = null;
    this.scrim = null;   
    this.glow = null;    
    this.beam = null;    
    this._artAt = -1;    
    this._clock = 0;
    this._lastT = null;
    this.paused = false;
    this._fogStrips = null;
    this._cache = new Map();
    this._lastSceneIndex = 0;
    this._frameLayers = { far: { dx: 0, dy: 0, zoom: 1 }, mid: { dx: 0, travel: 0, speed: 0 }, near: { dx: 0, travel: 0, speed: 0 }, light: { breath: 0, lamps: 0 } };
    const extManifest = opts.manifest || (typeof globalThis !== 'undefined' && globalThis.__P24_MENU_BG_MANIFEST__) || null;
    const man = normalizeManifest(extManifest || MENU_BG_DEFAULT);
    this._scenes = man ? man.scenes : null;
    this._rotation = { hold: man ? man.hold : MENU_BG_HOLD, fade: man ? man.fade : MENU_BG_FADE };
    this._artPkgReady = !(this.images && typeof this.images.ensureArtPackage === 'function');
    this.debugState = {
      version: man ? man.version : MENU_BG_DEFAULT.version,
      tier: this.tier, quality: this.quality, paused: false, reducedMotion: false, parallax: true,
      rotation: { hold: this._rotation.hold, fade: this._rotation.fade, cycle: this._rotation.hold * (this._scenes ? this._scenes.length : 0), sceneCount: this._scenes ? this._scenes.length : 0 },
      scene: { from: 0, to: 0, index: 0, id: this._scenes && this._scenes[0] ? this._scenes[0].id : 'keyart', rem: 0, fadeProgress: 0, transitioning: false, fadeAlpha: 1 },
      layers: this._frameLayers,
      memory: { residentScenes: 0, residentImages: 0, cache: [] },
      artReady: this._artPkgReady,
    };
    this.stats = { n: 0, total: 0, max: 0, samples: [] };
    if (this._scenes && this._scenes.length) {
      if (this.images && typeof this.images.ensureArtPackage === 'function') {
        this.images.ensureArtPackage().then((ok) => {
          this._artPkgReady = !!ok;
          this._resetSceneCache();
          this._prefetch(0);
        }).catch(() => {
          this._artPkgReady = true;
          this._prefetch(0);
        });
      } else {
        this._prefetch(0);
      }
    }
  }

  resize(w, h) {
    this.w = Math.max(1, Math.round(w));
    this.h = Math.max(1, Math.round(h));
    this.static = null;
    this.cloud = null;
    this.scrim = null;
    this._inkSea = null;
    this._fogStrips = null;
    if (this.theme === 'B') this.static = this._buildPaper();
    if (this.theme === 'A') this.cloud = this._buildCloud();
  }

  
  setTier(tier) {
    const t = tier === 'low' || tier === 'mid' ? tier : 'high';
    if (t === this.tier) return;
    this.tier = t;
    this.quality = t === 'low' ? 0 : t === 'mid' ? 1 : 2;
    this.static = null;
    this.cloud = null;
    this.scrim = null;
    this.glow = null;
    this.beam = null;
    this._fogStrips = null;
    this._resetSceneCache();
    if (this._artPkgReady && this._scenes && this._scenes.length) this._prefetch(this._lastSceneIndex);
  }

  setPaused(paused) {
    const p = !!paused;
    if (p === this.paused) return;
    this.paused = p;
    if (!p) this._lastT = null;
  }

  setManifest(manifest) {
    const man = normalizeManifest(manifest);
    if (!man) return false;
    this._rotation = { hold: man.hold, fade: man.fade };
    this._scenes = man.scenes;
    this._resetSceneCache();
    if (this._artPkgReady) this._prefetch(0);
    return true;
  }

  resetStats() {
    this.stats = { n: 0, total: 0, max: 0, samples: [] };
  }

  _tickClock(rawT) {
    if (this.paused) return this._clock;
    if (this._lastT == null) {
      this._clock = rawT;
      this._lastT = rawT;
      return this._clock;
    }
    const dt = rawT - this._lastT;
    if (dt < -0.5 || dt > 0.5) this._clock = rawT;
    else if (dt > 0) this._clock += dt;
    this._lastT = rawT;
    return this._clock;
  }

  _reducedMotion() {
    try {
      if (typeof matchMedia === 'function') {
        if (!this._motionQuery) this._motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
        if (this._motionQuery && this._motionQuery.matches) return true;
      }
    } catch (e) {  }
    const s = this.settings;
    return !!(s && (s.reduceMotion || (s.reduceFx && s.reduceShake)));
  }

  _sceneSrc(rec) {
    const low = this.quality === 0 || !!(this.images && this.images.low);
    return pickSrc(rec.scene.entry, low);
  }

  _loadImg(src, ok, fail) {
    let img = null;
    try {
      if (typeof tt !== 'undefined' && tt.createImage) img = tt.createImage();
      else if (typeof Image !== 'undefined') img = new Image();
    } catch (e) { img = null; }
    if (!img) { if (fail) fail(); return null; }
    let done = false;
    img.onload = () => {
      if (done) return;
      done = true;
      try { img.__ready = true; } catch (e) {  }
      if (ok) ok(img);
    };
    img.onerror = () => {
      if (done) return;
      done = true;
      if (fail) fail();
    };
    try { img.src = src; } catch (e) { done = true; if (fail) fail(); }
    return img;
  }

  _startLoad(rec) {
    rec.started = true;
    if (rec.scene.layers && rec.scene.layers.length) {
      const layers = rec.scene.layers.map((layer, li) => ({
        layer, src: pickSrc(layer.entry, this.quality === 0 || !!(this.images && this.images.low)),
        img: null, ready: false, failed: false, idx: li,
      }));
      rec.layers = layers;
      let need = 0, done = 0;
      const check = () => {
        if (done >= need) rec.ready = layers.some((lr) => lr.ready);
      };
      for (const lr of layers) {
        if (!lr.src) { lr.failed = true; continue; }
        need++;
        lr.img = this._loadImg(lr.src, (img) => {
          lr.img = img; lr.ready = true; done++; check();
        }, () => {
          lr.failed = true; done++; check();
        });
      }
      if (!need) rec.failed = true;
      return;
    }
    if (!rec.src) { rec.failed = true; return; }
    rec.img = this._loadImg(rec.src, (img) => {
      rec.img = img; rec.ready = true;
    }, () => {
      rec.failed = true;
    });
  }

  _ensureScene(idx) {
    if (!this._scenes || !this._scenes.length) return null;
    const n = this._scenes.length;
    const i = ((idx % n) + n) % n;
    const scene = this._scenes[i];
    let rec = this._cache.get(i);
    if (rec) {
      const want = pickSrc(scene.entry, this.quality === 0 || !!(this.images && this.images.low));
      if (!rec.failed && (!want || rec.src === want)) return rec;
      this._disposeRec(rec);
      this._cache.delete(i);
    }
    rec = { index: i, scene, src: pickSrc(scene.entry, this.quality === 0 || !!(this.images && this.images.low)), img: null, layers: null, ready: false, failed: false, started: false };
    this._cache.set(i, rec);
    if (this._artPkgReady) this._startLoad(rec);
    return rec;
  }

  _prefetch(idx) {
    if (!this._artPkgReady || !this._scenes || !this._scenes.length) return;
    this._ensureScene(idx);
  }

  _disposeImg(img) {
    if (!img) return;
    try { img.onload = null; img.onerror = null; } catch (e) {  }
    try { if ('src' in img) img.src = ''; } catch (e) {  }
  }

  _disposeRec(rec) {
    if (!rec) return;
    if (rec.img) this._disposeImg(rec.img);
    if (rec.layers) for (const lr of rec.layers) this._disposeImg(lr.img);
    rec.img = null; rec.layers = null; rec.ready = false; rec.started = false;
  }

  _resetSceneCache() {
    for (const rec of this._cache.values()) this._disposeRec(rec);
    this._cache.clear();
  }

  _trimCache(keep) {
    for (const [k, rec] of [...this._cache.entries()]) {
      if (keep.has(k)) continue;
      this._disposeRec(rec);
      this._cache.delete(k);
    }
  }

  _residentScenes() {
    let n = 0;
    for (const rec of this._cache.values()) if (rec.ready) n++;
    return n;
  }

  _residentImages() {
    let n = 0;
    for (const rec of this._cache.values()) {
      if (rec.img && rec.ready) n++;
      if (rec.layers) for (const lr of rec.layers) if (lr.ready) n++;
    }
    return n;
  }

  _scenePlan(ct) {
    const n = this._scenes ? this._scenes.length : 0;
    if (!n) return { from: 0, to: 0, idx: 0, rem: 0, fadeProgress: 0, alpha: 1, transitioning: false };
    const hold = this._rotation.hold;
    const fade = Math.min(this._rotation.fade, hold * 0.8);
    const total = n * hold;
    let x = ct % total;
    if (x < 0) x += total;
    const idx = Math.floor(x / hold) % n;
    const rem = x - Math.floor(x / hold) * hold;
    if (ct > 0 && rem < fade) {
      const from = (idx - 1 + n) % n;
      const k = clampNum(rem / fade, 0, 1);
      return { from, to: idx, idx, rem, fadeProgress: k, alpha: smooth01(k), transitioning: true };
    }
    return { from: idx, to: idx, idx, rem, fadeProgress: 0, alpha: 1, transitioning: false };
  }

  _updateDebug(plan, rawT, ct, parallax, reduced) {
    const fl = this._frameLayers;
    const sc = this._scenes || [];
    this.debugState = {
      version: this._rotation ? MENU_BG_DEFAULT.version : MENU_BG_DEFAULT.version,
      ts: +rawT.toFixed(3), clock: +ct.toFixed(3), tier: this.tier, quality: this.quality,
      paused: this.paused, reducedMotion: reduced, parallax: !!parallax,
      rotation: {
        hold: this._rotation.hold, fade: this._rotation.fade,
        cycle: this._rotation.hold * sc.length, sceneCount: sc.length,
      },
      scene: {
        from: plan.from, to: plan.to, index: plan.to,
        id: sc[plan.to] ? sc[plan.to].id : 'keyart',
        rem: +plan.rem.toFixed(3), fadeProgress: +plan.fadeProgress.toFixed(3),
        transitioning: !!plan.transitioning, fadeAlpha: +plan.alpha.toFixed(3),
      },
      layers: {
        far: { dx: +fl.far.dx.toFixed(2), dy: +fl.far.dy.toFixed(2), zoom: +fl.far.zoom.toFixed(4) },
        mid: { dx: +(fl.mid.dx || 0).toFixed(2), travel: +(fl.mid.travel || 0).toFixed(2), speed: +(fl.mid.speed || 0).toFixed(2) },
        near: { dx: +(fl.near.dx || 0).toFixed(2), travel: +(fl.near.travel || 0).toFixed(2), speed: +(fl.near.speed || 0).toFixed(2) },
        light: { breath: +fl.light.breath.toFixed(3), lamps: fl.light.lamps | 0 },
      },
      memory: { residentScenes: this._residentScenes(), residentImages: this._residentImages(), cache: [...this._cache.keys()] },
      artReady: this._artPkgReady,
    };
  }

  getDebugState() {
    return this.debugState;
  }

  draw(ctx, w, h, t) {
    const t0 = now();
    
    if (w !== this.w || h !== this.h) this.resize(w, h);
    const rawT = t || 0;
    const ct = this._tickClock(rawT);
    this._drawA(ctx, w, h, ct, rawT);
    const ms = now() - t0;
    const s = this.stats;
    s.n++;
    s.total += ms;
    if (ms > s.max) s.max = ms;
    s.samples.push(ms);
    if (s.samples.length > 240) s.samples.shift();
  }

  
  
  _buildInkSea(w, h) {
    const c = makeCanvas(w, h);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, C.inkWash);
    sky.addColorStop(0.42, C.ink);
    sky.addColorStop(0.72, C.ink3);
    sky.addColorStop(1, C.tide);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const hz = h * 0.58;
    
    const glow = g.createRadialGradient(w * 0.20, h * 0.30, 0, w * 0.20, h * 0.30, Math.max(w, h) * 0.55);
    glow.addColorStop(0, tokAlpha(C.wave, 0.14));
    glow.addColorStop(0.45, tokAlpha(C.tide, 0.08));
    glow.addColorStop(1, tokAlpha(C.ink, 0));
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    
    const mx = w * 0.79, my = h * (h < 520 ? 0.25 : 0.22);
    const mr = Math.min(w, h) * (h < 520 ? 0.085 : 0.105);
    const mh = g.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 2.6);
    mh.addColorStop(0, tokAlpha(C.brass, 0.20));
    mh.addColorStop(0.35, tokAlpha(C.brass, 0.07));
    mh.addColorStop(1, tokAlpha(C.brass, 0));
    g.fillStyle = mh;
    g.beginPath(); g.arc(mx, my, mr * 2.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.brass;
    g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fill();
    g.fillStyle = tokAlpha(C.bone, 0.16);
    g.beginPath(); g.arc(mx - mr * 0.22, my - mr * 0.24, mr * 0.62, 0, Math.PI * 2); g.fill();
    g.strokeStyle = tokAlpha(C.brass, 0.42);
    g.lineWidth = 1;
    g.beginPath(); g.arc(mx, my, mr * 1.32, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r1 = mr * 1.32, r2 = mr * (i % 4 === 0 ? 1.52 : 1.42);
      g.beginPath();
      g.moveTo(mx + Math.cos(a) * r1, my + Math.sin(a) * r1);
      g.lineTo(mx + Math.cos(a) * r2, my + Math.sin(a) * r2);
      g.stroke();
    }
    
    const fog = g.createLinearGradient(0, hz - 36, 0, hz + 44);
    fog.addColorStop(0, tokAlpha(C.wave, 0));
    fog.addColorStop(0.55, tokAlpha(C.wave, 0.12));
    fog.addColorStop(1, tokAlpha(C.ink, 0));
    g.fillStyle = fog;
    g.fillRect(0, hz - 36, w, 80);
    g.strokeStyle = tokAlpha(C.bone, 0.16);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, Math.round(hz) + 0.5);
    g.lineTo(w, Math.round(hz) + 0.5);
    g.stroke();
    
    const sx = w * 0.64, sy = hz - 6;
    const ss = Math.min(w, h) * 0.075;
    g.save();
    g.translate(sx, sy);
    g.fillStyle = tokAlpha(C.ink, 0.92);
    g.beginPath();
    g.moveTo(-ss * 0.95, -ss * 0.06);
    g.quadraticCurveTo(0, ss * 0.26, ss * 0.95, -ss * 0.06);
    g.lineTo(ss * 0.62, ss * 0.20);
    g.lineTo(-ss * 0.62, ss * 0.20);
    g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(0, -ss * 1.15);
    g.quadraticCurveTo(ss * 0.68, -ss * 0.40, ss * 0.42, -ss * 0.10);
    g.lineTo(0, -ss * 0.10);
    g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(-ss * 0.08, -ss * 0.95);
    g.quadraticCurveTo(-ss * 0.56, -ss * 0.34, -ss * 0.36, -ss * 0.10);
    g.lineTo(-ss * 0.08, -ss * 0.10);
    g.closePath(); g.fill();
    g.restore();
    
    g.fillStyle = tokAlpha(C.inkWash, 0.82);
    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(0, h * 0.90);
    for (let i = 0; i <= 8; i++) {
      const x = (w * i) / 8;
      const y = h * (0.90 + Math.sin(i * 1.7 + 0.6) * 0.035);
      g.quadraticCurveTo(x - w / 16, y - h * 0.025, x, y);
    }
    g.lineTo(w, h);
    g.closePath(); g.fill();
    
    const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.78);
    vg.addColorStop(0, tokAlpha(C.inkWash, 0));
    vg.addColorStop(1, tokAlpha(C.inkWash, 0.62));
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
    
    for (let i = 0; i < 34; i++) {
      const y = (i / 34) * h + Math.sin(i * 7.1) * 3;
      g.fillStyle = i % 3 === 0 ? tokAlpha(C.bone, 0.028) : tokAlpha(C.inkWash, 0.05);
      g.fillRect(0, y, w, 1);
    }
    return c;
  }

  
  
  _heroRect(art, w, h, t, portrait) {
    const aw = art.width || art.naturalWidth || 1024;
    const ah = art.height || art.naturalHeight || 439;
    const zoom = 1.04 + 0.018 * Math.sin(t * 0.11);
    if (!portrait) {
      
      const scale = Math.max(w / aw, h / ah) * zoom;
      const dw = aw * scale, dh = ah * scale;
      let dx = w * 0.25 - 0.25 * dw;
      dx = Math.min(0, Math.max(w - dw, dx)) + Math.sin(t * 0.07) * w * 0.012;
      const dy = (h - dh) / 2 + Math.cos(t * 0.06) * h * 0.006;
      return { dx, dy, dw, dh, sx: 0, sy: 0, sw: aw, sh: ah };
    }
    
    const scale = Math.max(w / (aw * 0.46), (h * 0.68) / ah) * zoom;
    const dw = aw * scale, dh = ah * scale;
    let dx = w * 0.5 - 0.25 * dw;
    dx = Math.min(0, Math.max(w - dw, dx)) + Math.sin(t * 0.09) * w * 0.01;
    const dy = h * 0.12 + Math.cos(t * 0.07) * h * 0.008;
    return { dx, dy, dw, dh, sx: 0, sy: 0, sw: aw, sh: ah };
  }

  _drawInkSea(ctx, w, h, t) {
    const q = this.quality;
    const art = this.images && this.images.get('keyart');
    const portrait = h > w * 1.12;
    
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, C.inkWash);
    bg.addColorStop(0.42, C.ink);
    bg.addColorStop(0.72, C.ink3);
    bg.addColorStop(1, C.tide);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    let hero = null;
    if (art) {
      if (this._artAt < 0) this._artAt = t;
      const fade = Math.min(1, Math.max(0, (t - this._artAt) / 0.6));
      if (fade > 0) {
        hero = this._heroRect(art, w, h, t, portrait);
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.drawImage(art, hero.sx, hero.sy, hero.sw, hero.sh, hero.dx, hero.dy, hero.dw, hero.dh);
        ctx.restore();
      }
    } else {
      if (!this._inkSea) this._inkSea = this._buildInkSea(w, h);
      if (this._inkSea) ctx.drawImage(this._inkSea, 0, 0, w, h);
    }

    const hz = h * 0.58;
    const lx = hero ? hero.dx + hero.dw * 0.20 : w * 0.22;
    const ly = hero ? hero.dy + hero.dh * 0.755 : h * 0.60;
    const beaconX = hero ? hero.dx + hero.dw * 0.895 : w * 0.88;
    const beaconY = hero ? hero.dy + hero.dh * 0.09 : h * 0.16;

    ctx.save();
    
    const sweep = Math.sin(t * 0.22) * 0.16;
    const beamLen = Math.max(w, h) * 0.85;
    const ang = Math.PI * 0.82 + sweep;
    const artBeaconVisible = !!hero && beaconX > w * 0.72 && beaconX < w + 20;
    const bx0 = artBeaconVisible ? beaconX : (hero ? w * 0.86 : w * 0.88);
    const by0 = artBeaconVisible ? beaconY : (hero ? (portrait ? h * 0.205 : h * 0.16) : h * 0.16);
    if (!artBeaconVisible) {
      const s = Math.min(w, h) * 0.075;
      ctx.save();
      ctx.fillStyle = tokAlpha(C.inkWash, 0.88);
      ctx.beginPath();
      ctx.moveTo(bx0 - s * 0.34, by0 + s * 1.5);
      ctx.lineTo(bx0 - s * 0.2, by0 - s * 1.0);
      ctx.lineTo(bx0 + s * 0.2, by0 - s * 1.0);
      ctx.lineTo(bx0 + s * 0.36, by0 + s * 1.5);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(bx0 - s * 0.32, by0 - s * 1.3, s * 0.64, s * 0.32);
      ctx.fillStyle = tokAlpha(C.brassHi, 0.92);
      ctx.beginPath(); ctx.arc(bx0, by0 - s * 0.72, Math.max(2.2, s * 0.12), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = tokAlpha(C.inkWash, 0.85);
      ctx.beginPath();
      ctx.ellipse(bx0, by0 + s * 1.5, s * 1.3, s * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (q > 0) {
      const bgd = ctx.createLinearGradient(bx0, by0, bx0 + Math.cos(ang) * beamLen, by0 + Math.sin(ang) * beamLen);
      const fl = 0.75 + 0.25 * Math.sin(t * 3.1);
      bgd.addColorStop(0, tokAlpha(C.brassHi, 0.17 * fl));
      bgd.addColorStop(0.35, tokAlpha(C.brass, 0.07 * fl));
      bgd.addColorStop(1, tokAlpha(C.brass, 0));
      ctx.fillStyle = bgd;
      const spread = 0.075;
      ctx.beginPath();
      ctx.moveTo(bx0, by0);
      ctx.lineTo(bx0 + Math.cos(ang - spread) * beamLen, by0 + Math.sin(ang - spread) * beamLen);
      ctx.lineTo(bx0 + Math.cos(ang + spread) * beamLen, by0 + Math.sin(ang + spread) * beamLen);
      ctx.closePath();
      ctx.fill();
      
      const hg = ctx.createRadialGradient(bx0, by0, 0, bx0, by0, Math.min(w, h) * 0.10);
      hg.addColorStop(0, tokAlpha(C.brassHi, 0.28 * fl));
      hg.addColorStop(1, tokAlpha(C.brass, 0));
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(bx0, by0, Math.min(w, h) * 0.10, 0, Math.PI * 2); ctx.fill();
    }

    
    if (hero && lx > -60 && lx < w + 60 && ly > -60 && ly < h + 60) {
      const fl = 0.72 + 0.28 * Math.sin(t * 2.7) + 0.08 * Math.sin(t * 6.1);
      const lr = Math.min(w, h) * 0.085;
      const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
      lg.addColorStop(0, tokAlpha(C.brassHi, 0.42 * fl));
      lg.addColorStop(0.35, tokAlpha(C.brass, 0.16 * fl));
      lg.addColorStop(1, tokAlpha(C.brass, 0));
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(lx, ly, lr, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }

    
    for (let i = 0; i < 2; i++) {
      const fy = h * (0.47 + i * 0.08);
      const fx = ((t * (6 + i * 4) + i * w * 0.5) % (w + 260)) - 130;
      const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, w * 0.34);
      fg.addColorStop(0, tokAlpha(C.wave, 0.055 - i * 0.015));
      fg.addColorStop(1, tokAlpha(C.wave, 0));
      ctx.fillStyle = fg;
      ctx.fillRect(0, fy - h * 0.09, w, h * 0.18);
    }

    
    const layers = q === 0 ? 1 : q === 1 ? 2 : 3;
    ctx.lineCap = 'round';
    for (let l = 0; l < layers; l++) {
      const baseY = h * (0.66 + l * 0.10);
      const amp = h * (0.012 + l * 0.006);
      const freq = 0.010 + l * 0.004;
      const speed = 0.25 + l * 0.18;
      ctx.strokeStyle = l === 0 ? tokAlpha(C.wave, 0.26) : l === 1 ? tokAlpha(C.boneDim, 0.18) : tokAlpha(C.bone, 0.11);
      ctx.lineWidth = l === 0 ? 1.4 : 1.1;
      ctx.beginPath();
      const step = q === 0 ? 18 : 10;
      for (let x = -20; x <= w + 20; x += step) {
        const y = baseY + Math.sin(x * freq + t * speed + l * 1.9) * amp + Math.sin(x * freq * 2.3 - t * speed * 0.6) * amp * 0.42;
        if (x <= -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      
      if (q > 0) {
        ctx.fillStyle = tokAlpha(C.bone, 0.15);
        for (let x = 40; x < w; x += 120 + l * 40) {
          const px = x + Math.sin(t * speed + x) * 16;
          const py = baseY + Math.sin(px * freq + t * speed + l * 1.9) * amp - 4;
          ctx.fillRect(Math.round(px), Math.round(py), 8, 1);
        }
      }
    }
    
    if (q > 0) this._school(ctx, ((t * 14) % (w + 320)) - 160, h * 0.70, 11, 1.4, t, tokAlpha(C.bone, 0.11));
    
    if (q > 0) {
      ctx.strokeStyle = tokAlpha(C.boneDim, 0.12);
      ctx.lineWidth = 1;
      const n = q === 1 ? 7 : 14;
      for (let i = 0; i < n; i++) {
        const rx = ((i * 173 + t * (38 + i % 3 * 9)) % (w + 80)) - 40;
        const ry = ((i * 97 + t * (72 + i % 4 * 12)) % (h * 0.86)) - 20;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 12, ry + 34);
        ctx.stroke();
      }
    }
    
    const btm = ctx.createLinearGradient(0, h * 0.70, 0, h);
    btm.addColorStop(0, tokAlpha(C.inkWash, 0));
    btm.addColorStop(1, tokAlpha(C.inkWash, 0.62));
    ctx.fillStyle = btm;
    ctx.fillRect(0, h * 0.70, w, h * 0.30);
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.78);
    vg.addColorStop(0, tokAlpha(C.inkWash, 0));
    vg.addColorStop(1, tokAlpha(C.inkWash, 0.58));
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  
  _drawCurrent(ctx, w, h, t) {
    const art = this.images && this.images.get('keyart');
    if (art) {
      const zoom = 1.02 + 0.02 * Math.sin(t * 0.06);
      const s = Math.max(w / art.width, h / art.height) * zoom;
      const dw = art.width * s, dh = art.height * s;
      ctx.drawImage(art, (w - dw) / 2, (h - dh) / 2, dw, dh);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, C.ink);
      g.addColorStop(0.6, C.ink2);
      g.addColorStop(1, C.ink);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const x = w * (0.2 + i * 0.28) + Math.sin(t * 0.07 + i * 1.7) * w * 0.02;
      const g = ctx.createLinearGradient(x, 0, x + h * 0.4, h);
      g.addColorStop(0, tokAlpha(C.waveHi, 0.055));
      g.addColorStop(1, tokAlpha(C.waveHi, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + w * 0.05, 0);
      ctx.lineTo(x + w * 0.16, h);
      ctx.lineTo(x + w * 0.11, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    
    for (let i = 0; i < 3; i++) {
      const y = h * (0.74 + i * 0.075);
      this._wave(ctx, w, y, 3 + i * 1.5, 90 + i * 30, i * 1.9, 0.35 + i * 0.08, t,
        tokAlpha(C.bone, 0.1 - i * 0.02), 1);
    }

    
    this._school(ctx, ((t * 8) % (w + 260)) - 130, h * 0.30, 9, 1.5, t, tokAlpha(C.bone, 0.10));

    
    const k = art ? 0.66 : 1;
    const g2 = ctx.createLinearGradient(0, 0, w * 0.75, 0);
    g2.addColorStop(0, tokAlpha(C.inkWash, 0.84 * k));
    g2.addColorStop(0.55, tokAlpha(C.inkWash, 0.50 * k));
    g2.addColorStop(1, tokAlpha(C.inkWash, 0.14 * k));
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);
    this._vignette(ctx, w, h, tokAlpha(C.inkWash, 0.55));
  }

  
  _drawA(ctx, w, h, t, rawT) {
    if (this._scenes && this._scenes.length) {
      this._drawRotating(ctx, w, h, t, rawT == null ? t : rawT);
      return;
    }
    this._drawKeyartA(ctx, w, h, t, rawT == null ? t : rawT);
  }

  _drawRotating(ctx, w, h, ct, rawT) {
    if (this._artAt < 0) this._artAt = rawT;
    const reduced = this._reducedMotion();
    const parallax = !reduced && this.quality > 0;
    const n = this._scenes.length;
    const base = this.quality === 0 || !!(this.images && this.images.low);
    this._frameLayers = { far: { dx: 0, dy: 0, zoom: 1 }, mid: { dx: 0, travel: 0, speed: 0 }, near: { dx: 0, travel: 0, speed: 0 }, light: { breath: 0, lamps: 0 }, layers: null };

    const plan = reduced
      ? { from: 0, to: 0, idx: 0, rem: 0, fadeProgress: 0, alpha: 1, transitioning: false }
      : this._scenePlan(ct);
    this._lastSceneIndex = plan.to;
    const recFrom = this._ensureScene(plan.from);
    const recTo = plan.transitioning ? this._ensureScene(plan.to) : recFrom;
    let pre = -1;
    if (!reduced && !plan.transitioning && plan.rem >= this._rotation.hold - 2.0) {
      pre = (plan.to + 1) % n;
      this._ensureScene(pre);
    }
    const keep = new Set([plan.from, plan.to]);
    if (reduced) keep.add(0);
    if (pre >= 0) keep.add(pre);
    this._trimCache(keep);

    const fromReady = !!(recFrom && recFrom.ready);
    const toReady = !!(recTo && recTo.ready);
    const fromRec = reduced ? this._ensureScene(0) : recFrom;
    const fadeIn = reduced ? 1 : (rawT > 1.5 ? 1 : Math.min(1, Math.max(0, (rawT - (this._artAt < 0 ? rawT : this._artAt)) / 0.6)));

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, C.inkWash);
    bg.addColorStop(0.5, C.ink);
    bg.addColorStop(1, C.inkWash);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    let fallback = false;
    if (reduced) {
      const rec0 = fromRec;
      if (rec0 && rec0.ready) {
        ctx.save();
        ctx.globalAlpha = 1;
        this._drawSceneContent(ctx, rec0, w, h, 0, false, 0);
        ctx.restore();
      } else {
        fallback = true;
      }
    } else if (fromReady) {
      ctx.save();
      ctx.globalAlpha = fadeIn;
      this._drawSceneContent(ctx, recFrom, w, h, ct, parallax, plan.from);
      ctx.restore();
      if (plan.transitioning && toReady && plan.alpha > 0) {
        ctx.save();
        ctx.globalAlpha = fadeIn * plan.alpha;
        this._drawSceneContent(ctx, recTo, w, h, ct, parallax, plan.to);
        ctx.restore();
      }
    } else if (toReady) {
      ctx.save();
      ctx.globalAlpha = fadeIn;
      this._drawSceneContent(ctx, recTo, w, h, ct, parallax, plan.to);
      ctx.restore();
    } else {
      fallback = true;
    }

    if (fallback) {
      this._drawKeyartA(ctx, w, h, ct, rawT);
    } else {
      if (!this.scrim) this.scrim = this._buildScrim(w, h);
      if (this.scrim) {
        ctx.drawImage(this.scrim, 0, 0, w, h);
      } else {
        const g2 = ctx.createLinearGradient(0, 0, w * 0.75, 0);
        g2.addColorStop(0, tokAlpha(C.inkWash, 0.56));
        g2.addColorStop(0.55, tokAlpha(C.inkWash, 0.34));
        g2.addColorStop(1, tokAlpha(C.inkWash, 0.10));
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, w, h);
        this._vignette(ctx, w, h, tokAlpha(C.inkWash, 0.62));
      }
    }
    this._updateDebug(plan, rawT, ct, parallax, reduced);
  }

  _drawSceneContent(ctx, rec, w, h, t, parallax, idx) {
    if (!rec) return false;
    const sc = rec.scene;
    let drew = false;
    if (rec.layers && rec.layers.length) {
      drew = this._drawLayeredScene(ctx, rec, w, h, t, parallax, idx);
    } else if (rec.img && rec.ready) {
      this._drawFlatSceneImage(ctx, rec.img, sc, w, h, t, parallax, idx);
      drew = true;
    }
    if (!drew) return false;
    const hasFogLayer = !!(rec.layers && rec.layers.some((lr) => lr.ready && lr.layer.fog));
    const hasLightLayer = !!(rec.layers && rec.layers.some((lr) => lr.ready && lr.layer.light));
    if (parallax && sc.fog !== false && !hasFogLayer) this._drawFog(ctx, w, h, t, idx);
    if (parallax && !sc.layers && sc.near !== false) this._drawNear(ctx, w, h, t, idx);
    if (!hasLightLayer) this._drawLamps(ctx, sc, w, h, t, parallax, idx);
    return true;
  }

  _drawFlatSceneImage(ctx, img, sc, w, h, t, parallax, idx) {
    const iw = img.width || img.naturalWidth || 1280;
    const ih = img.height || img.naturalHeight || 720;
    const phase = idx * 1.73 + 0.35;
    const ampX = w * 0.0135, ampY = h * 0.0095;
    let dx = 0, dy = 0, zoom = 1.045;
    if (parallax) {
      dx = Math.sin(t * 0.16 + phase) * ampX;
      dy = Math.cos(t * 0.12 + phase * 1.31) * ampY;
      zoom = 1.065 + 0.015 * Math.sin(t * 0.05 + phase);
    }
    const s = Math.max(w / iw, h / ih) * zoom;
    const dw = iw * s, dh = ih * s;
    const fx = sc.focus ? clampNum(+sc.focus.x || 0.5, 0, 1) : 0.5;
    const fy = sc.focus ? clampNum(+sc.focus.y || 0.5, 0, 1) : 0.5;
    let x = (w - dw) / 2 - (fx - 0.5) * (dw - w) + dx;
    let y = (h - dh) / 2 - (fy - 0.5) * (dh - h) + dy;
    x = Math.min(0, Math.max(w - dw, x));
    y = Math.min(0, Math.max(h - dh, y));
    ctx.drawImage(img, x, y, dw, dh);
    this._frameLayers.far = { dx, dy, zoom };
  }

  _drawLayeredScene(ctx, rec, w, h, t, parallax, idx) {
    let drew = false;
    const metrics = [];
    const basePhase = idx * 1.37;
    for (const lr of rec.layers) {
      if (!lr.ready || !lr.img) continue;
      const layer = lr.layer;
      const iw = lr.img.width || lr.img.naturalWidth || 1280;
      const ih = lr.img.height || lr.img.naturalHeight || 720;
      const depth = clampNum(Number.isFinite(layer.depth) ? layer.depth : 0.5, 0, 2);
      let dx = 0, dy = 0, zoom = 1.04;
      if (parallax && layer.parallax !== false) {
        const phase = basePhase + lr.idx * 0.91;
        dx = Math.sin(t * 0.16 + phase) * w * 0.0135 * depth;
        dy = Math.cos(t * 0.12 + phase * 1.3) * h * 0.0095 * depth;
        if (layer.fog) dx += ((t * 14 * (h / 720) * Math.max(0.6, depth)) % (w + 240));
        zoom = 1.05 + 0.012 * Math.sin(t * 0.05 + phase);
      }
      const e = layer.entry || {};
      const hasRect = Number.isFinite(+e.w) && Number.isFinite(+e.h);
      if (hasRect) {
        const rx = (+(e.x != null ? e.x : 0)) * w + dx;
        const ry = (+(e.y != null ? e.y : 0)) * h + dy;
        ctx.drawImage(lr.img, rx, ry, (+e.w) * w, (+e.h) * h);
      } else {
        const s = Math.max(w / iw, h / ih) * zoom;
        const dw = iw * s, dh = ih * s;
        ctx.drawImage(lr.img, (w - dw) / 2 + dx, (h - dh) / 2 + dy, dw, dh);
      }
      metrics.push({ id: layer.id, depth, dx: +dx.toFixed(2), dy: +dy.toFixed(2) });
      if (!drew) this._frameLayers.far = { dx, dy, zoom };
      drew = true;
    }
    this._frameLayers.layers = metrics;
    return drew;
  }

  _buildFogStrip(seed, alphaScale) {
    const cw = 512, ch = 160;
    const c = makeCanvas(cw, ch);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    let s = seed >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 11; i++) {
      const x = rnd() * cw;
      const y = (0.24 + rnd() * 0.52) * ch;
      const r = (0.14 + rnd() * 0.16) * cw;
      const a0 = (0.12 + rnd() * 0.08) * alphaScale;
      const a1 = (0.04 + rnd() * 0.03) * alphaScale;
      const col = i % 3 === 0 ? C.waveHi : C.wave;
      for (const ox of [-cw, 0, cw]) {
        const xx = x + ox;
        const gg = g.createRadialGradient(xx, y, 0, xx, y, r);
        gg.addColorStop(0, tokAlpha(col, a0));
        gg.addColorStop(0.55, tokAlpha(col, a1));
        gg.addColorStop(1, tokAlpha(col, 0));
        g.fillStyle = gg;
        g.fillRect(xx - r, y - r, r * 2, r * 2);
      }
    }
    return c;
  }

  _buildFogStrips() {
    return {
      a: this._buildFogStrip(11, 0.95),
      b: this._buildFogStrip(29, 0.72),
    };
  }

  _tileFog(ctx, tile, w, h, y, bandH, off) {
    if (!tile) return;
    const aspect = tile.height / Math.max(1, tile.width);
    const drawH = Math.max(80, bandH);
    const drawW = Math.max(360, drawH / aspect);
    const ox = ((off % drawW) + drawW) % drawW;
    const yy = y - drawH * 0.5;
    for (let x = -ox; x < w; x += drawW) ctx.drawImage(tile, x, yy, drawW, drawH);
  }

  _drawFog(ctx, w, h, t, idx) {
    if (!this._fogStrips) this._fogStrips = this._buildFogStrips();
    if (!this._fogStrips) return;
    const scale = h / 720;
    const speed = 14 * scale;
    const travel = t * speed;
    const off1 = travel + idx * 143;
    const off2 = travel * 1.55 + idx * 211;
    ctx.save();
    ctx.globalAlpha = this.quality === 1 ? 0.42 : 0.54;
    this._tileFog(ctx, this._fogStrips.a, w, h, h * 0.31, h * 0.34, off1);
    this._tileFog(ctx, this._fogStrips.b, w, h, h * 0.51, h * 0.28, off2);
    ctx.restore();
    this._frameLayers.mid = {
      dx: +(((off1 % Math.max(1, w)) + Math.max(1, w)) % Math.max(1, w)).toFixed(2),
      travel: +travel.toFixed(2),
      speed: +speed.toFixed(2),
      speed2: +(speed * 1.55).toFixed(2),
    };
  }

  _drawNear(ctx, w, h, t, idx) {
    if (this.quality <= 0) return;
    const scale = h / 720;
    const speed = 34 * scale;
    const travel = t * speed;
    const step = this.quality === 1 ? 14 : 8;
    const waves = this.quality === 1 ? 2 : 3;
    for (let i = 0; i < waves; i++) {
      const y = h * (0.745 + i * 0.07);
      this._wave(ctx, w, y, 3 + i * 1.5, 92 + i * 26, i * 1.7 + idx * 0.8, 0.34 + i * 0.08, t,
        tokAlpha(C.waveHi, 0.16 - i * 0.035), i === 0 ? 1.35 : 1.05, step);
    }
    const n = this.quality === 1 ? 10 : 20;
    ctx.save();
    ctx.fillStyle = tokAlpha(C.bone, 0.16);
    for (let i = 0; i < n; i++) {
      const sp = 0.72 + (i % 3) * 0.18;
      const x = ((i * 151 + travel * sp) % (w + 40)) - 20;
      const y = h * (0.90 + ((i * 13) % 7) * 0.008) + Math.sin(i * 1.7 + t * 0.9) * 3;
      ctx.fillRect(Math.round(x), Math.round(y), 2, 1.5);
    }
    ctx.restore();
    if (this.quality >= 1) this._school(ctx, ((t * 16) % (w + 320)) - 160, h * 0.78, 8, 1.1, t, tokAlpha(C.bone, 0.07));
    this._frameLayers.near = {
      dx: +((travel % Math.max(1, w))).toFixed(2),
      travel: +travel.toFixed(2),
      speed: +speed.toFixed(2),
    };
  }

  _drawLamps(ctx, sc, w, h, t, parallax, idx) {
    const lamps = sc.lamps ? sc.lamps : (sc.lamp ? [sc.lamp] : []);
    if (!lamps.length) {
      this._frameLayers.light = { breath: 0, lamps: 0 };
      return;
    }
    let lastBreath = 0;
    for (const l of lamps) {
      if (!l) continue;
      const x = (+l.x || 0) * w, y = (+l.y || 0) * h;
      if (x < -w * 0.12 || x > w * 1.12 || y < -h * 0.12 || y > h * 1.12) continue;
      const baseR = (+l.r || 0.085) * Math.min(w, h);
      const phase = (+l.x || 0) * 5 + (+l.y || 0) * 3;
      const breath = parallax ? (0.74 + 0.26 * Math.sin(t * 1.45 + phase)) : 0.72;
      const pulse = parallax ? (1 + 0.08 * Math.sin(t * 1.45 + phase + 0.55)) : 1;
      const r = baseR * 2.75 * pulse;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, tokAlpha(C.brassHi, 0.34 * breath));
      g.addColorStop(0.26, tokAlpha(C.brass, 0.17 * breath));
      g.addColorStop(0.6, tokAlpha(C.brassDim, 0.065 * breath));
      g.addColorStop(1, tokAlpha(C.brass, 0));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      const cr = baseR * (0.34 + (parallax ? 0.05 * Math.sin(t * 2.1 + phase) : 0));
      const cg = ctx.createRadialGradient(x, y, 0, x, y, cr);
      cg.addColorStop(0, tokAlpha(C.white, 0.26 * breath));
      cg.addColorStop(1, tokAlpha(C.brassHi, 0));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(x, y, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      lastBreath = breath;
    }
    if (sc.beam && parallax && this.quality > 0) {
      const b = sc.beam;
      const bx = (+b.x || 0.85) * w, by = (+b.y || 0.35) * h;
      const ang = (+b.ang || Math.PI * 0.86) + Math.sin(t * 0.22 + idx) * 0.10;
      const len = (+b.len || 0.7) * Math.max(w, h);
      const fl = 0.75 + 0.25 * Math.sin(t * 1.9 + idx);
      const bg = ctx.createLinearGradient(bx, by, bx + Math.cos(ang) * len, by + Math.sin(ang) * len);
      bg.addColorStop(0, tokAlpha(C.brassHi, 0.10 * fl));
      bg.addColorStop(0.4, tokAlpha(C.brass, 0.035 * fl));
      bg.addColorStop(1, tokAlpha(C.brass, 0));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = bg;
      const spread = 0.055;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(ang - spread) * len, by + Math.sin(ang - spread) * len);
      ctx.lineTo(bx + Math.cos(ang + spread) * len, by + Math.sin(ang + spread) * len);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    this._frameLayers.light = { breath: +lastBreath.toFixed(3), lamps: lamps.length };
  }

  _drawKeyartA(ctx, w, h, t, rawT) {
    const q = this.quality;
    const art = this.images && this.images.get('keyart');

    if (art) {
      if (this._artAt < 0) this._artAt = rawT;
      const fade = Math.min(1, Math.max(0, (rawT - this._artAt) / 0.7));
      this._keyart(ctx, art, w, h, t, fade);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, C.inkWash);
      g.addColorStop(0.45, C.ink3);
      g.addColorStop(0.75, C.ink2);
      g.addColorStop(1, C.inkWash);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      if (this.cloud) {
        const cw = this.cloud.width;
        const ox = ((t * 4) % cw);
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.drawImage(this.cloud, -ox, 0, cw, this.cloud.height);
        ctx.drawImage(this.cloud, cw - ox, 0, cw, this.cloud.height);
        ctx.restore();
      }
    }

    const beams = q === 0 ? 0 : q === 1 ? 1 : 2;
    if (beams > 0) this._beams(ctx, w, h, t, beams);

    const glints = q === 0 ? 0 : q === 1 ? 1 : 3;
    if (glints > 0) this._glints(ctx, w, h, t, glints);

    const waves = q === 0 ? 2 : q === 1 ? 3 : 4;
    const step = q === 0 ? 14 : 8;
    for (let i = 0; i < waves; i++) {
      const y = h * (0.63 + i * 0.08);
      this._wave(ctx, w, y, 3 + i * 1.8, 110 + i * 30, i * 1.5, 0.36 + i * 0.1, t,
        tokAlpha(C.waveHi, 0.15 - i * 0.025), q === 0 ? 1.4 : 1.2, step);
    }

    if (q === 2) this._foam(ctx, w, h * 0.92, 20, t, tokAlpha(C.bone, 0.22));
    if (q > 0) {
      this._school(ctx, ((t * 12) % (w + 300)) - 150, h * 0.70, 10, 1.4, t, tokAlpha(C.bone, 0.10));
      ctx.save();
      ctx.strokeStyle = tokAlpha(C.bone, 0.11);
      ctx.lineWidth = 1;
      const rn = q === 1 ? 6 : 12;
      for (let i = 0; i < rn; i++) {
        const rx = ((i * 163 + t * (34 + (i % 3) * 8)) % (w + 80)) - 40;
        const ry = ((i * 91 + t * (66 + (i % 4) * 11)) % (h * 0.86)) - 20;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 11, ry + 30);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!this.scrim) this.scrim = this._buildScrim(w, h);
    if (this.scrim) {
      ctx.drawImage(this.scrim, 0, 0, w, h);
    } else {
      const g2 = ctx.createLinearGradient(0, 0, w * 0.75, 0);
      g2.addColorStop(0, tokAlpha(C.inkWash, 0.52));
      g2.addColorStop(0.55, tokAlpha(C.inkWash, 0.31));
      g2.addColorStop(1, tokAlpha(C.inkWash, 0.084));
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);
      this._vignette(ctx, w, h, tokAlpha(C.inkWash, 0.6));
    }
  }

  
  
  
  
  _keyart(ctx, art, w, h, t, alpha) {
    const FOCUS_X = 0.25;
    const FOCUS_Y = 0.60;
    const zoom = 1.055 + 0.012 * Math.sin(t * 0.045);
    const s = Math.max(w / art.width, h / art.height) * zoom;
    const dw = art.width * s, dh = art.height * s;
    const fracX = w / dw, fracY = h / dh;
    const maxX = Math.max(0, 1 - fracX);
    const maxY = Math.max(0, 1 - fracY);
    const clamp = (v, max) => Math.max(0, Math.min(max, v));
    
    const ax = clamp(FOCUS_X - fracX / 2 + Math.sin(t * 0.035) * 0.012, maxX);
    const ay = clamp(FOCUS_Y - fracY / 2 + Math.cos(t * 0.028) * 0.008, maxY);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(art, -ax * dw, -ay * dh, dw, dh);
    ctx.restore();
  }

  
  _beams(ctx, w, h, t, n) {
    if (!this.beam) this.beam = this._buildBeam();
    if (!this.beam) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const x = w * (0.36 + i * 0.34) + Math.sin(t * 0.08 + i * 2.1) * w * 0.02;
      ctx.globalAlpha = 0.34 + 0.08 * Math.sin(t * 0.5 + i);
      ctx.drawImage(this.beam, x - w * 0.07, -h * 0.04, w * 0.14, h * 0.92);
    }
    ctx.restore();
  }

  
  _glints(ctx, w, h, t, n) {
    if (!this.glow) this.glow = this._buildGlow();
    if (!this.glow) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const x = ((i * 0.37 * w + t * (5 + i * 3)) % (w + 140)) - 70;
      const y = h * (0.71 + (i % 3) * 0.072) + Math.sin(t * 0.6 + i * 2.3) * 7;
      const r = 20 + i * 9;
      ctx.globalAlpha = 0.12 + 0.045 * Math.sin(t * 0.8 + i);
      ctx.drawImage(this.glow, x - r, y - r * 0.42, r * 2, r * 0.84);
    }
    ctx.restore();
  }

  
  _buildScrim(w, h) {
    const c = makeCanvas(w, h);
    if (!c) return null;
    const g = c.getContext('2d');
    // 保持暗黑基调：整体压一层墨青，再叠加左侧/顶部暗角给骨白标题让位
    g.fillStyle = tokAlpha(C.inkWash, 0.18);
    g.fillRect(0, 0, w, h);

    const tg = g.createLinearGradient(0, 0, 0, h * 0.42);
    tg.addColorStop(0, tokAlpha(C.inkWash, 0.34));
    tg.addColorStop(1, tokAlpha(C.inkWash, 0));
    g.fillStyle = tg;
    g.fillRect(0, 0, w, h * 0.42);

    const lg = g.createLinearGradient(0, 0, w * 0.78, 0);
    lg.addColorStop(0, tokAlpha(C.inkWash, 0.62));
    lg.addColorStop(0.55, tokAlpha(C.inkWash, 0.37));
    lg.addColorStop(1, tokAlpha(C.inkWash, 0.12));
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);

    const hz = h * 0.56;
    const hg = g.createLinearGradient(0, hz - 16, 0, hz + 16);
    hg.addColorStop(0, tokAlpha(C.waveHi, 0));
    hg.addColorStop(0.5, tokAlpha(C.waveHi, 0.09));
    hg.addColorStop(1, tokAlpha(C.waveHi, 0));
    g.fillStyle = hg;
    g.fillRect(0, hz - 16, w, 32);

    const bg = g.createLinearGradient(0, h * 0.80, 0, h);
    bg.addColorStop(0, tokAlpha(C.inkWash, 0));
    bg.addColorStop(1, tokAlpha(C.inkWash, 0.34));
    g.fillStyle = bg;
    g.fillRect(0, h * 0.80, w, h * 0.20);

    const vg = g.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vg.addColorStop(0, tokAlpha(C.inkWash, 0));
    vg.addColorStop(1, tokAlpha(C.inkWash, 0.60));
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
    return c;
  }

  _buildGlow() {
    const size = 64;
    const c = makeCanvas(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    rg.addColorStop(0, tokAlpha(C.bone, 0.85));
    rg.addColorStop(0.35, tokAlpha(C.waveHi, 0.32));
    rg.addColorStop(1, tokAlpha(C.waveHi, 0));
    g.fillStyle = rg;
    g.fillRect(0, 0, size, size);
    return c;
  }

  _buildBeam() {
    const bw = 160, bh = 640;
    const c = makeCanvas(bw, bh);
    if (!c) return null;
    const g = c.getContext('2d');
    g.beginPath();
    g.moveTo(bw * 0.40, 0);
    g.lineTo(bw * 0.60, 0);
    g.lineTo(bw, bh);
    g.lineTo(0, bh);
    g.closePath();
    const lg = g.createLinearGradient(0, 0, 0, bh);
    lg.addColorStop(0, tokAlpha(C.waveHi, 0.26));
    lg.addColorStop(0.55, tokAlpha(C.waveHi, 0.10));
    lg.addColorStop(1, tokAlpha(C.waveHi, 0));
    g.fillStyle = lg;
    g.fill();
    
    g.globalCompositeOperation = 'destination-in';
    const hg = g.createLinearGradient(0, 0, bw, 0);
    hg.addColorStop(0, tokAlpha(C.inkWash, 0));
    hg.addColorStop(0.3, tokAlpha(C.inkWash, 0.9));
    hg.addColorStop(0.7, tokAlpha(C.inkWash, 0.9));
    hg.addColorStop(1, tokAlpha(C.inkWash, 0));
    g.fillStyle = hg;
    g.fillRect(0, 0, bw, bh);
    g.globalCompositeOperation = 'source-over';
    return c;
  }

  
  _drawB(ctx, w, h, t) {
    if (this.static) ctx.drawImage(this.static, 0, 0, w, h);
    else {
      ctx.fillStyle = C.paper;
      ctx.fillRect(0, 0, w, h);
    }

    
    for (let i = 0; i < 4; i++) {
      const y = h * (0.66 + i * 0.08);
      this._wave(ctx, w, y, 2.5 + i, 46 + i * 14, i * 2.2, 0.28 + i * 0.06, t,
        tokAlpha(C.tide, 0.30 - i * 0.05), 1);
    }
    
    const bx = ((t * 10) % (w + 180)) - 120;
    this._boat(ctx, bx, h * 0.86, 1.0, tokAlpha(C.ink3, 0.55));

    
    ctx.save();
    ctx.fillStyle = tokAlpha(C.brassDim, 0.18);
    for (let i = 0; i < 18; i++) {
      const x = ((i * 137 + t * (4 + (i % 3) * 3)) % (w + 20)) - 10;
      const y = (i * 53) % h;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
    ctx.restore();

    
    this._vignette(ctx, w, h, tokAlpha(C.ink2, 0.34));
  }

  
  _drawC(ctx, w, h, t) {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, C.paperHi);
    sky.addColorStop(1, C.paperHi);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.62);

    
    const sunX = w * 0.22, sunY = h * 0.30, R = Math.min(w, h) * 0.13;
    const sg = ctx.createRadialGradient(sunX, sunY, R * 0.2, sunX, sunY, R * 2.1);
    sg.addColorStop(0, tokAlpha(C.bone, 0.95));
    sg.addColorStop(0.35, tokAlpha(C.bone, 0.45));
    sg.addColorStop(1, tokAlpha(C.bone, 0));
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h * 0.62);

    
    const bands = [
      [C.waveHi, C.waveHi, h * 0.62, 8, 0.10],
      [C.wave, C.wave, h * 0.74, 6, 0.14],
      [C.wave, C.waveDim, h * 0.86, 5, 0.18],
    ];
    for (let b = 0; b < bands.length; b++) {
      const [c0, c1, top, amp, sp] = bands[b];
      const bg = ctx.createLinearGradient(0, top, 0, h);
      bg.addColorStop(0, c0);
      bg.addColorStop(1, c1);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(0, top + Math.sin(t * sp) * amp);
      for (let x = 0; x <= w; x += 10) {
        ctx.lineTo(x, top + Math.sin(x / 90 + t * sp + b) * amp + Math.sin(x / 37 + t * sp * 1.4) * amp * 0.4);
      }
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
    }

    
    this._school(ctx, ((t * 12) % (w + 220)) - 110, h * 0.52, 7, 1.2, t, tokAlpha(C.bone, 0.55));

    
    for (let i = 0; i < 2; i++) {
      this._wave(ctx, w, h * (0.70 + i * 0.13), 2 + i, 80, i * 3, 0.22 + i * 0.05, t,
        tokAlpha(C.bone, 0.35), 1.4);
    }
  }

  
  _buildCloud() {
    const cw = 640, ch = 220;
    const c = makeCanvas(cw, ch);
    if (!c) return null;
    const g = c.getContext('2d');
    const puffs = [
      [0.12, 0.55, 0.16, 0.10], [0.28, 0.42, 0.13, 0.08], [0.45, 0.6, 0.18, 0.11],
      [0.63, 0.38, 0.14, 0.09], [0.8, 0.55, 0.17, 0.10], [0.94, 0.45, 0.12, 0.08],
    ];
    for (const [px, py, rx, ry] of puffs) {
      const x = px * cw, y = py * ch;
      const gg = g.createRadialGradient(x, y, 1, x, y, rx * cw);
      gg.addColorStop(0, tokAlpha(C.waveHi, 0.30));
      gg.addColorStop(0.55, tokAlpha(C.waveHi, 0.14));
      gg.addColorStop(1, tokAlpha(C.wave, 0));
      g.fillStyle = gg;
      g.save();
      g.translate(x, y);
      g.scale(1, (ry * ch) / (rx * cw));
      g.beginPath();
      g.arc(0, 0, rx * cw, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    return c;
  }

  
  _buildPaper() {
    const w = this.w, h = this.h;
    const c = makeCanvas(w, h);
    if (!c) return null;
    const g = c.getContext('2d');
    g.fillStyle = C.paper;
    g.fillRect(0, 0, w, h);
    
    let seed = 20261202;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 900; i++) {
      const x = rnd() * w, y = rnd() * h;
      g.fillStyle = tokAlpha(C.brassDim, 0.025 + rnd() * 0.05);
      g.fillRect(x, y, rnd() < 0.8 ? 1 : 2, 1);
    }
    
    for (let i = 0; i < 3; i++) {
      const x = rnd() * w, y = rnd() * h, r = 60 + rnd() * 160;
      const rg = g.createRadialGradient(x, y, r * 0.2, x, y, r);
      rg.addColorStop(0, tokAlpha(C.brassDim, 0.05));
      rg.addColorStop(1, tokAlpha(C.brassDim, 0));
      g.fillStyle = rg;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    
    g.strokeStyle = tokAlpha(C.tide, 0.32);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-10, h * 0.72);
    g.bezierCurveTo(w * 0.12, h * 0.62, w * 0.22, h * 0.78, w * 0.34, h * 0.70);
    g.bezierCurveTo(w * 0.42, h * 0.65, w * 0.45, h * 0.82, w * 0.54, h * 0.86);
    g.stroke();
    g.strokeStyle = tokAlpha(C.tide, 0.18);
    g.beginPath();
    g.moveTo(-10, h * 0.78);
    g.bezierCurveTo(w * 0.14, h * 0.70, w * 0.26, h * 0.86, w * 0.4, h * 0.78);
    g.bezierCurveTo(w * 0.5, h * 0.73, w * 0.56, h * 0.9, w * 0.66, h * 0.94);
    g.stroke();
    
    g.save();
    g.translate(w * 0.90, h * 0.16);
    g.strokeStyle = tokAlpha(C.brassDim, 0.22);
    g.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * (i % 2 ? 12 : 22), Math.sin(a) * (i % 2 ? 12 : 22));
      g.stroke();
    }
    g.beginPath();
    g.arc(0, 0, 26, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    return c;
  }

  
  _wave(ctx, w, y, amp, len, phase, speed, t, color, lw, step = 8) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let x = 0; x <= w; x += step) {
      const yy = y + Math.sin(x / len + t * speed + phase) * amp
        + Math.sin(x / (len * 0.37) + t * speed * 1.6 + phase) * amp * 0.35;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
    ctx.restore();
  }

  _school(ctx, x0, y0, n, s, t, color) {
    ctx.save();
    ctx.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * 16 * s + Math.sin(t * 0.6 + i) * 4;
      const y = y0 + Math.sin(t * 0.8 + i * 0.7) * 7 + (i % 3) * 4 * s;
      const fs = s * (0.75 + ((i * 7) % 5) * 0.1);
      ctx.beginPath();
      ctx.moveTo(x - 8 * fs, y);
      ctx.quadraticCurveTo(x, y - 4 * fs, x + 7 * fs, y);
      ctx.quadraticCurveTo(x, y + 4 * fs, x - 8 * fs, y);
      ctx.closePath();
      ctx.moveTo(x + 7 * fs, y);
      ctx.lineTo(x + 13 * fs, y - 3 * fs);
      ctx.lineTo(x + 13 * fs, y + 3 * fs);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _wreck(ctx, x, y, s, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.translate(x, y + Math.sin(x * 0.01) * 2);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(-46, 0);
    ctx.lineTo(44, 0);
    ctx.lineTo(34, 14);
    ctx.lineTo(-36, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-18, -36, 2.5, 36);
    ctx.fillRect(6, -28, 2, 28);
    ctx.beginPath();
    ctx.moveTo(-16, -34);
    ctx.lineTo(-2, -26);
    ctx.lineTo(-16, -18);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _boat(ctx, x, y, s, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.translate(x, y + Math.sin(x * 0.02) * 3);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(18, 0);
    ctx.lineTo(12, 7);
    ctx.lineTo(-14, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-1, -22, 1.6, 22);
    ctx.beginPath();
    ctx.moveTo(1, -21);
    ctx.lineTo(14, -4);
    ctx.lineTo(1, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _foam(ctx, w, y, n, t, color) {
    ctx.save();
    ctx.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const x = ((i * 97 + t * (6 + (i % 4) * 4)) % (w + 30)) - 15;
      const yy = y + Math.sin(i * 1.7 + t * 0.9) * 8;
      ctx.fillRect(x, yy, 2, 1.5);
    }
    ctx.restore();
  }

  _vignette(ctx, w, h, color) {
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vg.addColorStop(0, tokAlpha(C.inkWash, 0));
    vg.addColorStop(1, color);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }
}
