// 像素特效层（pixelfx，MIT）：把代码生成的像素特效合成到离屏小画布，再贴到主画面
// 选型只保留「水花 / 泡沫 / 命中 / 爆炸 / 烟」五类，关灯（light:0），只留形体与碎屑，不回到发光圈。
// 性能：每类特效共用一张离屏画布与帧缓冲；按 low/mid/high 控制内部分辨率、播放数量、重绘帧率与生成间隔。
import { createFrame, clearFrame, createFx, composite } from './pixelfx/core/index.js';
import * as splashMod from './pixelfx/fx/water/splash.js';
import * as ripplesMod from './pixelfx/fx/water/ripples.js';
import * as hitSparkMod from './pixelfx/fx/impacts/hit-spark.js';
import * as explosionMod from './pixelfx/fx/explosions/small-explosion.js';
import * as smokeMod from './pixelfx/fx/explosions/smoke-bomb.js';

const MODS = {
  splash: splashMod,
  ripples: ripplesMod,
  hitSpark: hitSparkMod,
  explosion: explosionMod,
  smoke: smokeMod,
};

// 世界像素倍率 / 自动停播时长 / 同 id 最小生成间隔(ms)
const CFG = {
  splash: { world: 1.15, life: 1.9, gap: 110, fps: 30 },
  ripples: { world: 1.35, life: 1.1, gap: 60, fps: 24 },
  hitSpark: { world: 1.05, life: 0.45, gap: 70, fps: 30 },
  explosion: { world: 0.8, life: 2.0, gap: 240, fps: 20 },
  smoke: { world: 0.9, life: 2.4, gap: 200, fps: 20 },
};

// 满了先挤掉优先级最低的：爆炸/烟不被水面涟漪挤掉
const PRI = { ripples: 0, hitSpark: 1, splash: 2, smoke: 2, explosion: 3 };

// P20-08：像素特效统一到「墨海/潮青 + 灯金/骨白」六色令牌（不出现纯白，不再另起色相）
const WATER_PAL = ['#06161B', '#0C2A2A', '#123B3B', '#1F5852', '#2E766C', '#4A9E93', '#8FC4B4', '#F0E6D2'];
const HIT_PAL = ['#06161B', '#123B3B', '#2E766C', '#4A9E93', '#8FC4B4', '#D9C08A', '#F0E6D2'];
const SMOKE_PAL = ['#06161B', '#0E1F21', '#183033', '#253F42', '#365256', '#4C696C', '#6E8786'];
const SMOKE_CAN = ['#1C1410', '#2A1E14', '#3A2A1C', '#4A3420', '#6A4C2C'];

// 每类特效的调色与附加参数（light 关闭，烟团的紫味改成船炮的灰）
const OPT = {
  splash: { palette: WATER_PAL, stone: false },
  ripples: { palette: WATER_PAL },
  hitSpark: { palette: HIT_PAL },
  explosion: { stone: '#1E4A48' },
  smoke: { palette: SMOKE_PAL, canister: SMOKE_CAN },
};

const QC = [
  // low：只留水面与命中，内部半分辨率，3 个同屏；爆炸/烟直接不生成
  { max: 3, fps: 18, r: 0.5, gapMul: 1.8, allow: { splash: 1, ripples: 1, hitSpark: 1 } },
  // mid：全类型可用，0.65 分辨率，6 个同屏
  { max: 6, fps: 22, r: 0.65, gapMul: 1.25, allow: { splash: 1, ripples: 1, hitSpark: 1, explosion: 1, smoke: 1 } },
  // high：全开，1:1 渲染，9 个同屏
  { max: 9, fps: 28, r: 1, gapMul: 1, allow: { splash: 1, ripples: 1, hitSpark: 1, explosion: 1, smoke: 1 } },
];

function nowMs() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}

export class FxLayer {
  constructor() {
    this.items = [];
    this.sheets = [];           // 旧序列帧接口（仅本地 preview.html 的对照截图使用）
    this._maxSheets = 16;
    this.targets = new Map();   // id -> 共享的帧缓冲/离屏画布
    this._canvases = new Map(); // 兼容调试面板：id -> canvas
    this._last = {};
    this._disabled = false;
    this.quality = 2;
    this.qc = QC[2];
    this.camX = 0;
    this.camY = 0;
    this.viewW = 1280;
    this.viewH = 800;
    this.stats = { live: 0, dropped: 0 };
  }

  setQuality(q) {
    q = Math.max(0, Math.min(2, q | 0));
    if (q === this.quality) return;
    this.quality = q;
    this.qc = QC[q];
    // 内部分辨率变了，旧缓冲失效；已播特效直接收掉，避免尺寸错配
    this.items.length = 0;
    this.targets.clear();
    this._canvases.clear();
  }

  // 同类特效共用一张目标画布：帧缓冲 × 同屏数量不再线性膨胀
  _target(id, meta, r) {
    const old = this.targets.get(id);
    if (old && old.r === r) return old;
    try {
      const w = Math.max(1, Math.ceil(meta.size[0] * r));
      const h = Math.max(1, Math.ceil(meta.size[1] * r));
      const cv = tt.createCanvas();
      cv.width = w;
      cv.height = h;
      const ctx2d = cv.getContext('2d');
      const t = {
        r, w, h, cv, ctx2d,
        frame: createFrame(w, h),
        img: ctx2d.createImageData(w, h),
        metaW: meta.size[0], metaH: meta.size[1],
        originX: meta.origin[0], originY: meta.origin[1],
        owner: null, step: -1,
      };
      this.targets.set(id, t);
      this._canvases.set(id, cv);
      return t;
    } catch (e) {
      return null;
    }
  }

  spawn(id, x, y, o = {}) {
    if (this._disabled) return;
    const mod = MODS[id], cfg = CFG[id], qc = this.qc;
    if (!mod || !qc.allow[id]) return;
    const now = nowMs();
    const last = this._last[id];
    if (last != null && now - last < cfg.gap * qc.gapMul) return;
    // 高频白色命中火花单独封顶：同屏最多 2 个，避免多段伤害把中心刷成一片白
    if (id === 'hitSpark') {
      let n = 0;
      for (let i = 0; i < this.items.length; i++) if (this.items[i].id === 'hitSpark') n++;
      if (n >= 2) { this.stats.dropped++; return; }
    }
    if (this.items.length >= qc.max) {
      // 满了先挤掉优先级最低的（同类优先），保住新爆点
      let idx = -1, low = 99;
      for (let i = 0; i < this.items.length; i++) {
        const p = PRI[this.items[i].id] ?? 0;
        if (p < low) { low = p; idx = i; }
      }
      if (idx < 0 || (PRI[id] ?? 0) < low) { this.stats.dropped++; return; }
      this.items.splice(idx, 1);
    }
    const meta = mod.meta || {};
    if (!meta.size || !meta.origin) return;
    const t = this._target(id, meta, qc.r);
    if (!t) { this._disabled = true; return; }
    let fx;
    try {
      const opts = {
        x: meta.origin[0] * qc.r,
        y: meta.origin[1] * qc.r,
        scale: qc.r,
        angle: o.angle || 0,
        flip: !!o.flip,
        light: 0,
        seed: o.seed == null ? (Math.random() * 1e6) | 0 : o.seed,
        ...OPT[id],
      };
      if (o.palette) opts.palette = o.palette;
      if (o.stone != null) opts.stone = o.stone;
      fx = createFx(mod, opts);
    } catch (e) {
      this._disabled = true;
      this.items.length = 0;
      return;
    }
    this._last[id] = now;
    this.items.push({
      id,
      fx,
      t,
      x, y,
      world: cfg.world * (o.world || 1),
      life: o.life || cfg.life,
      stopped: false,
      step: -1,
    });
    this.stats.live = this.items.length;
  }

  // 兼容本地 preview.html 的旧序列帧对照截图；正式包里这些图片已被排除，取不到图就静默跳过
  spawnSheet(img, cfg, x, y, opts = {}) {
    if (!img || !(img.naturalWidth || img.width)) return;
    if (this.sheets.length >= this._maxSheets) this.sheets.shift();
    const fps = (cfg && cfg.fps) || 30;
    const maxFrames = Math.min((cfg && cfg.maxFrames) || 12, (cfg && cfg.frames) || 12);
    this.sheets.push({
      img, cfg, x, y,
      angle: opts.angle || 0,
      scale: opts.scale || (cfg && cfg.scale) || 1,
      fps, maxFrames, t: 0, life: maxFrames / fps,
    });
  }

  clear() {
    this.items.length = 0;
    this.sheets.length = 0;
    this.stats.live = 0;
  }

  update(dt) {
    if (this._disabled) return;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.fx.update(dt);
      if (!it.stopped && it.fx.t >= it.life) {
        it.fx.stop();
        it.stopped = true;
      }
      if (it.fx.done()) this.items.splice(i, 1);
    }
    for (let i = this.sheets.length - 1; i >= 0; i--) {
      this.sheets[i].t += dt;
      if (this.sheets[i].t >= this.sheets[i].life) this.sheets.splice(i, 1);
    }
    this.stats.live = this.items.length;
  }

  render(ctx, cam) {
    if (this._disabled || (this.items.length === 0 && this.sheets.length === 0)) return;
    this.camX = cam.x;
    this.camY = cam.y;
    this.viewW = cam.viewW || this.viewW;
    this.viewH = cam.viewH || this.viewH;
    const vw = this.viewW, vh = this.viewH;
    // 序列帧先画，垫在像素特效与粒子下面（仅本地 preview 用到）
    for (const s of this.sheets) {
      const c = s.cfg || {};
      const cols = c.cols || 1;
      const rows = Math.ceil((c.frames || 1) / cols);
      const cw = (s.img.naturalWidth || s.img.width) / cols;
      const ch = (s.img.naturalHeight || s.img.height) / rows;
      const fi = Math.min(s.maxFrames - 1, Math.floor(s.t * s.fps));
      const sx = (fi % cols) * cw;
      const sy = Math.floor(fi / cols) * ch;
      const dw = cw * s.scale, dh = ch * s.scale;
      ctx.save();
      ctx.translate(s.x - cam.x, s.y - cam.y);
      if (s.angle) ctx.rotate(s.angle);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(s.img, sx, sy, cw, ch, -dw * 0.5, -dh * 0.5, dw, dh);
      ctx.restore();
    }
    const fps = this.qc.fps;
    for (const it of this.items) {
      const sx = it.x - cam.x, sy = it.y - cam.y;
      // 视野外只推进时间、不重绘
      if (sx < -320 || sy < -320 || sx > vw + 320 || sy > vh + 320) continue;
      const t = it.t;
      const step = Math.floor(it.fx.t * Math.min(fps, CFG[it.id].fps || fps));
      // 同类共用画布：只有画布当前归自己且帧号一致才复用，否则重绘，避免贴到别人的帧
      if (t.owner !== it || t.step !== step) {
        t.owner = it;
        t.step = step;
        try {
          clearFrame(t.frame);
          it.fx.draw(t.frame, 'back');
          it.fx.draw(t.frame, 'front');
          composite(t.frame, t.img.data, null);
          t.ctx2d.putImageData(t.img, 0, 0);
        } catch (e) {
          this._disabled = true;
          this.items.length = 0;
          return;
        }
      }
      const dw = t.metaW * it.world;
      const dh = t.metaH * it.world;
      const dx = sx - t.originX * it.world;
      const dy = sy - t.originY * it.world;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(t.cv, dx, dy, dw, dh);
      ctx.restore();
    }
  }
}
