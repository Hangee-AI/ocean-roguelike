




export class P20Atlas {
  constructor(opts = {}) {
    this.manifest = null;
    this.manifestUrl = opts.manifestUrl || 'assets/p20/manifest.json';
    this._images = new Map();
    this._loading = new Map();
    this._failed = new Set();
    this._createImage = opts.createImage || (() => {
      try { if (typeof tt !== 'undefined' && tt.createImage) return tt.createImage(); } catch (e) {  }
      if (typeof Image !== 'undefined') return new Image();
      return null;
    });
  }

  
  async load(manifest) {
    if (manifest) {
      this.manifest = manifest;
      return manifest;
    }
    if (this.manifest) return this.manifest;
    if (typeof fetch !== 'function') throw new Error('当前环境没有 fetch，请传入 manifest 对象');
    const res = await fetch(this.manifestUrl);
    if (!res.ok) throw new Error(`manifest 加载失败：${res.status}`);
    this.manifest = await res.json();
    return this.manifest;
  }

  
  preload(groups = null) {
    if (!this.manifest) return Promise.resolve(false);
    const names = groups || Object.keys(this.manifest.atlases || {});
    return Promise.all(names.map((g) => this._loadAtlas(g))).then((r) => r.every(Boolean));
  }

  
  ensureGroup(group) {
    if (!this.manifest) return Promise.resolve(false);
    return this._loadAtlas(group);
  }

  _loadAtlas(group) {
    const info = this.manifest && this.manifest.atlases && this.manifest.atlases[group];
    if (!info) return Promise.resolve(false);
    if (this._images.has(group)) return Promise.resolve(true);
    if (this._failed.has(group)) return Promise.resolve(false);
    if (this._loading.has(group)) return this._loading.get(group);
    const p = new Promise((resolve) => {
      const img = this._createImage();
      if (!img) { resolve(false); return; }
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        if (ok) { try { img.__ready = true; } catch (e) {  } this._images.set(group, img); }
        else this._failed.add(group);
        resolve(ok);
      };
      img.onload = () => finish(true);
      img.onerror = () => finish(false);
      try {
        img.src = info.file;
      } catch (e) {
        finish(false);
        return;
      }
      if (img.complete && img.naturalWidth) finish(true);
      else if (img.__ready) finish(true);
    });
    this._loading.set(group, p);
    return p;
  }

  frame(id) {
    return (this.manifest && this.manifest.frames && this.manifest.frames[id]) || null;
  }

  image(group) {
    return this._images.get(group) || null;
  }

  
  drawFrame(ctx, id, x, y, w, h, opts = {}) {
    const f = this.frame(id);
    if (!f) return false;
    const img = this.image(f.atlas);
    if (!img) {
      if (opts.lazy !== false) this._loadAtlas(f.atlas);
      return false;
    }
    const sx = opts.sx == null ? f.x : f.x + opts.sx;
    const sy = opts.sy == null ? f.y : f.y + opts.sy;
    const sw = opts.sw == null ? f.w : opts.sw;
    const sh = opts.sh == null ? f.h : opts.sh;
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
    try { ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h); } catch (e) { ctx.restore(); return false; }
    ctx.restore();
    return true;
  }

  
  draw9Slice(ctx, id, x, y, w, h, opts = {}) {
    const ns = this.manifest && this.manifest.nineSlice && this.manifest.nineSlice[id];
    const f = this.frame(id);
    if (!ns || !f) return false;
    const img = this.image(f.atlas);
    if (!img) {
      if (opts.lazy !== false) this._loadAtlas(f.atlas);
      return false;
    }
    const [l, t, r, b] = ns.insets;
    const okW = Math.max(ns.minWidth, w);
    const okH = Math.max(ns.minHeight, h);
    const scale = Math.max(0, Math.min(opts.scale == null ? 1 : opts.scale, 1));
    const dl = l * scale, dt = t * scale, dr = r * scale, db = b * scale;
    const sx = f.x, sy = f.y, sw = f.w, sh = f.h;
    const cw = sw - l - r, ch = sh - t - b;
    const dw = Math.max(0, okW - dl - dr), dh = Math.max(0, okH - dt - db);
    const draws = [
      
      [sx, sy, l, t, x, y, dl, dt],
      [sx + sw - r, sy, r, t, x + okW - dr, y, dr, dt],
      [sx, sy + sh - b, l, b, x, y + okH - db, dl, db],
      [sx + sw - r, sy + sh - b, r, b, x + okW - dr, y + okH - db, dr, db],
      
      [sx + l, sy, cw, t, x + dl, y, dw, dt],
      [sx + l, sy + sh - b, cw, b, x + dl, y + okH - db, dw, db],
      [sx, sy + t, l, ch, x, y + dt, dl, dh],
      [sx + sw - r, sy + t, r, ch, x + okW - dr, y + dt, dr, dh],
      
      [sx + l, sy + t, cw, ch, x + dl, y + dt, dw, dh],
    ];
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
    try {
      for (const [sx1, sy1, sw1, sh1, dx, dy, dw1, dh1] of draws) {
        if (sw1 > 0 && sh1 > 0 && dw1 > 0 && dh1 > 0) ctx.drawImage(img, sx1, sy1, sw1, sh1, dx, dy, dw1, dh1);
      }
    } catch (e) { ctx.restore(); return false; }
    ctx.restore();
    return true;
  }
}


export const p20Atlas = new P20Atlas();

export async function loadP20Atlas(manifest) {
  await p20Atlas.load(manifest);
  await p20Atlas.preload();
  return p20Atlas;
}
