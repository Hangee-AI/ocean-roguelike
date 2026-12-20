



import { CONFIG } from './config.js';

const TWO_PI = Math.PI * 2;

export class Sea {
  constructor(mapGen) {
    this.mapGen = mapGen;
    this.layers = CONFIG.sea.layers;
    this.ampSum = this.layers.reduce((s, l) => s + l.amp, 0);
    this.time = 0;
    
    this.surge = 1;
    this.gust = 0;          
    this.windAngle = CONFIG.sea.wind.baseAngle;
    this.windDir = { x: Math.cos(this.windAngle), y: Math.sin(this.windAngle) };
    this._rot = [];         
    this._gradOut = { gx: 0, gy: 0 };
    this._curOut = { x: 0, y: 0, k: 0 };
    this._waves = this.layers.map((l) => {
      const k = TWO_PI / l.wavelength;
      return {
        amp: l.amp, kx0: l.dirX * k, ky0: l.dirY * k,
        tw: l.speed * k,
      };
    });
    this._refreshWind(0);
  }

  setSurge(target, dt = 0.016) {
    const k = 1 - Math.exp(-CONFIG.sea.surgeRate * dt);
    this.surge += (target - this.surge) * k;
  }

  
  _refreshWind(t) {
    const w = CONFIG.sea.wind;
    this.windAngle = w.baseAngle + Math.sin(t * TWO_PI / w.veerPeriod) * w.veerAmp
      + Math.sin(t * TWO_PI / (w.veerPeriod * 2.37) + 1.7) * w.veerAmp * 0.35;
    this.windDir.x = Math.cos(this.windAngle);
    this.windDir.y = Math.sin(this.windAngle);
    this.gust = Math.max(0, Math.sin(t * TWO_PI / w.gustPeriod)
      * 0.65 + Math.sin(t * TWO_PI / (w.gustPeriod * 0.53) + 2.1) * 0.35);
    const da = this.windAngle - w.baseAngle;
    const c = Math.cos(da), s = Math.sin(da);
    const amp = 1 + this.gust * w.gustAmp;
    for (let i = 0; i < this._waves.length; i++) {
      const W = this._waves[i];
      let r = this._rot[i];
      if (!r) { r = this._rot[i] = { amp: 0, kx: 0, ky: 0, tw: 0 }; }
      r.amp = W.amp * amp;
      r.kx = W.kx0 * c - W.ky0 * s;
      r.ky = W.kx0 * s + W.ky0 * c;
      r.tw = W.tw;
    }
  }

  
  heightAt(x, y, t = this.time) {
    let h = 0;
    const surge = this.surge;
    for (const w of this._rot) {
      h += w.amp * surge * Math.sin(x * w.kx + y * w.ky + t * w.tw);
    }
    return h / this.ampSum;
  }

  
  gradientAt(x, y, t = this.time, out = null) {
    let gx = 0, gy = 0;
    const surge = this.surge;
    for (const w of this._rot) {
      const c = w.amp * surge * Math.cos(x * w.kx + y * w.ky + t * w.tw);
      gx += c * w.kx;
      gy += c * w.ky;
    }
    const o = out || this._gradOut;
    o.gx = gx / this.ampSum;
    o.gy = gy / this.ampSum;
    return o;
  }

  
  currentAt(x, y, out = null) {
    const o = out || this._curOut;
    const lanes = (this.mapGen && this.mapGen.map && this.mapGen.map.currents) || [];
    if (!lanes.length) { o.x = 0; o.y = 0; o.k = 0; return o; }
    const scale = CONFIG.sea.current.pushScale;
    let vx = 0, vy = 0, kk = 0;
    for (const L of lanes) {
      const dx = L.bx - L.ax, dy = L.by - L.ay;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((x - L.ax) * dx + (y - L.ay) * dy) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = L.ax + dx * t, py = L.ay + dy * t;
      const d = Math.hypot(x - px, y - py);
      const w = L.width * CONFIG.sea.current.widthScale;
      if (d >= w) continue;
      
      const edge = 1 - d / w;
      const ends = Math.min(1, Math.min(t, 1 - t) * 5 + 0.25);
      const k = edge * edge * ends * (L.strength || 1);
      const inv = 1 / Math.sqrt(len2);
      vx += dx * inv * k;
      vy += dy * inv * k;
      kk = Math.max(kk, k);
    }
    const boost = (this.mapGen && this.mapGen.map && this.mapGen.map._currentBoost) || 1;
    vx *= boost; vy *= boost; kk = Math.min(1, kk * boost);
    const max = 150 * scale;
    const m = Math.hypot(vx, vy);
    if (m > max && m > 0) { vx = vx / m * max; vy = vy / m * max; }
    o.x = vx; o.y = vy; o.k = kk;
    return o;
  }

  update(dt) {
    this.time += dt;
    this._refreshWind(this.time);
  }
}
