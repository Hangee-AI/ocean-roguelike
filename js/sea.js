// 海面波场（设计文档 §6.1：五层正弦波叠加）
// 职责：玩法层波高/梯度查询（浪推船、鱼半没水、船体横摇）
// 渲染：由 seagl.js 的 fragment shader 接管（同一套波参数，GPU 逐像素）
// 海底/水体透明度：由 seabed.js 提供纹理，GL 采样
import { CONFIG } from './config.js';

const TWO_PI = Math.PI * 2;

export class Sea {
  constructor(mapGen) {
    this.mapGen = mapGen;
    this.layers = CONFIG.sea.layers;
    this.ampSum = this.layers.reduce((s, l) => s + l.amp, 0);
    this.time = 0;
    // 浪档倍率（§6.2）：1=平静；随压力曲线升到风暴巨浪，平滑过渡
    this.surge = 1;
    this.gust = 0;          // 阵风强度 0..1（缓慢起伏，叠加在 surge 上）
    this.windAngle = CONFIG.sea.wind.baseAngle;
    this.windDir = { x: Math.cos(this.windAngle), y: Math.sin(this.windAngle) };
    this._rot = [];         // 每帧按风向旋转后的波参数缓存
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

  // 风场：风向缓慢偏摆 + 阵风周期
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
      this._rot[i] = {
        amp: W.amp * amp,
        kx: W.kx0 * c - W.ky0 * s,
        ky: W.kx0 * s + W.ky0 * c,
        tw: W.tw,
      };
    }
  }

  // 波高场：归一化 [-surge, surge]（平静时与旧版一致）
  heightAt(x, y, t = this.time) {
    let h = 0;
    const surge = this.surge;
    for (const w of this._rot) {
      h += w.amp * surge * Math.sin(x * w.kx + y * w.ky + t * w.tw);
    }
    return h / this.ampSum;
  }

  // 波高梯度（解析求导；浪推方向=下坡方向，§6.2）
  gradientAt(x, y, t = this.time) {
    let gx = 0, gy = 0;
    const surge = this.surge;
    for (const w of this._rot) {
      const c = w.amp * surge * Math.cos(x * w.kx + y * w.ky + t * w.tw);
      gx += c * w.kx;
      gy += c * w.ky;
    }
    return { gx: gx / this.ampSum, gy: gy / this.ampSum };
  }

  // 洋流：沿航道线段的最短投影，返回速度向量（px/s）
  currentAt(x, y) {
    const lanes = (this.mapGen && this.mapGen.map && this.mapGen.map.currents) || [];
    if (!lanes.length) return { x: 0, y: 0, k: 0 };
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
      // 中心最强、边缘平滑收束；两端也有淡出，避免航道端口"撞墙"
      const edge = 1 - d / w;
      const ends = Math.min(1, Math.min(t, 1 - t) * 5 + 0.25);
      const k = edge * edge * ends * (L.strength || 1);
      const inv = 1 / Math.sqrt(len2);
      vx += dx * inv * k;
      vy += dy * inv * k;
      kk = Math.max(kk, k);
    }
    const max = 150 * scale;
    const m = Math.hypot(vx, vy);
    if (m > max && m > 0) { vx = vx / m * max; vy = vy / m * max; }
    return { x: vx, y: vy, k: kk };
  }

  update(dt) {
    this.time += dt;
    this._refreshWind(this.time);
  }
}
