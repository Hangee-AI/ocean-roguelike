// 主菜单动态壁纸：分层视差背景（远云/体积光 → 海面波线 → 近景剪影/浪花）
// 主题：A=冷深海电影感；B=手绘航海图；C=扁平潮汐渐变
// 主题由 theme.js 统一管理，切主题时自动重建静态层；逐帧只做 drawImage 与少量波线。
import { getThemeId } from './theme.js';
import { COLOR as C, alpha as tokAlpha } from './design/tokens.js';
const DPR_MAX = 2;

function makeCanvas(w, h) {
  let c = null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) { /* ignore */ }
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
    // 性能分级：low 只保留最省的层，mid 减半，high 完整；默认按素材档推断
    const t = opts.tier || (images && images.low ? 'low' : 'high');
    this.tier = t === 'low' || t === 'mid' ? t : 'high';
    this.quality = this.tier === 'low' ? 0 : this.tier === 'mid' ? 1 : 2;
    this.w = 0;
    this.h = 0;
    this.static = null;
    this.cloud = null;
    this.scrim = null;   // 压暗 + 暗角预烘焙，逐帧只 drawImage
    this.glow = null;    // 水面光斑贴图
    this.beam = null;    // 体积光贴图
    this._artAt = -1;    // keyart 首次就绪时间，用于淡入
    this.stats = { n: 0, total: 0, max: 0, samples: [] };
  }

  resize(w, h) {
    this.w = Math.max(1, Math.round(w));
    this.h = Math.max(1, Math.round(h));
    this.static = null;
    this.cloud = null;
    this.scrim = null;
    this._inkSea = null;
    if (this.theme === 'B') this.static = this._buildPaper();
    if (this.theme === 'A') this.cloud = this._buildCloud();
  }

  // 设置里切换画面质量后即时生效：只重建受档位影响的预烘焙层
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
  }

  resetStats() {
    this.stats = { n: 0, total: 0, max: 0, samples: [] };
  }

  draw(ctx, w, h, t) {
    const t0 = now();
    // P20「墨海手记」：主菜单背景统一为风暴墨海手绘海面（不再按旧主题切三套）
    if (w !== this.w || h !== this.h) this.resize(w, h);
    this._drawA(ctx, w, h, t || 0);
    const ms = now() - t0;
    const s = this.stats;
    s.n++;
    s.total += ms;
    if (ms > s.max) s.max = ms;
    s.samples.push(ms);
    if (s.samples.length > 240) s.samples.shift();
  }

  // ── 墨海手记：风暴墨海 + 手绘浪线 + 黄铜月轮 + 旧纸颗粒 ──
  // 静态层预烘焙（渐变/月轮/纸纹），逐帧只画 3 层动态浪线与雨丝。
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
    // 海雾与天光：单主光来自左上
    const glow = g.createRadialGradient(w * 0.20, h * 0.30, 0, w * 0.20, h * 0.30, Math.max(w, h) * 0.55);
    glow.addColorStop(0, tokAlpha(C.wave, 0.14));
    glow.addColorStop(0.45, tokAlpha(C.tide, 0.08));
    glow.addColorStop(1, tokAlpha(C.ink, 0));
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    // 黄铜月轮：手记里的罗盘月，外圈刻度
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
    // 远处海平线：雾带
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
    // 远帆剪影：墨色小船，提示「孤帆」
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
    // 近景礁石/浪脊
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
    // 旧纸颗粒 + 暗角
    const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.78);
    vg.addColorStop(0, tokAlpha(C.inkWash, 0));
    vg.addColorStop(1, tokAlpha(C.inkWash, 0.62));
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
    // 纸纹：低对比横线
    for (let i = 0; i < 34; i++) {
      const y = (i / 34) * h + Math.sin(i * 7.1) * 3;
      g.fillStyle = i % 3 === 0 ? tokAlpha(C.bone, 0.028) : tokAlpha(C.inkWash, 0.05);
      g.fillRect(0, y, w, 1);
    }
    return c;
  }

  // P21-11 主视觉：keyart 的船/风暴/灯塔为主画面，叠加低频镜头漂移、浪线、灯焰、
  // 灯塔扫光、鱼群与雨丝；全部为绘制层，不改变任何菜单逻辑。
  _heroRect(art, w, h, t, portrait) {
    const aw = art.width || art.naturalWidth || 1024;
    const ah = art.height || art.naturalHeight || 439;
    const zoom = 1.04 + 0.018 * Math.sin(t * 0.11);
    if (!portrait) {
      // 横屏：满高铺满（不留黑边），以孤帆为焦点裁切；灯塔由右上补一座远塔与扫光
      const scale = Math.max(w / aw, h / ah) * zoom;
      const dw = aw * scale, dh = ah * scale;
      let dx = w * 0.25 - 0.25 * dw;
      dx = Math.min(0, Math.max(w - dw, dx)) + Math.sin(t * 0.07) * w * 0.012;
      const dy = (h - dh) / 2 + Math.cos(t * 0.06) * h * 0.006;
      return { dx, dy, dw, dh, sx: 0, sy: 0, sw: aw, sh: ah };
    }
    // 竖屏：以源图 x≈0.25 的船为视觉中心裁切，船体占主画面中段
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
    // 墨海底色：keyart 上下/两侧都与这层渐变无缝接边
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
    // 灯塔扫光：从右上灯塔向海面摆动的极淡暖光锥；裁切/竖屏时在画外位置补一座远塔剪影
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
      // 灯光晕（小面积，遵循唯一主光）
      const hg = ctx.createRadialGradient(bx0, by0, 0, bx0, by0, Math.min(w, h) * 0.10);
      hg.addColorStop(0, tokAlpha(C.brassHi, 0.28 * fl));
      hg.addColorStop(1, tokAlpha(C.brass, 0));
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(bx0, by0, Math.min(w, h) * 0.10, 0, Math.PI * 2); ctx.fill();
    }

    // 船尾提灯：暖芯呼吸，对应主视觉里的灯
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

    // 海雾带：缓慢横移，把天际线晕开
    for (let i = 0; i < 2; i++) {
      const fy = h * (0.47 + i * 0.08);
      const fx = ((t * (6 + i * 4) + i * w * 0.5) % (w + 260)) - 130;
      const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, w * 0.34);
      fg.addColorStop(0, tokAlpha(C.wave, 0.055 - i * 0.015));
      fg.addColorStop(1, tokAlpha(C.wave, 0));
      ctx.fillStyle = fg;
      ctx.fillRect(0, fy - h * 0.09, w, h * 0.18);
    }

    // 动态手绘浪线：三条，低频起伏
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
      // 浪尖白沫点
      if (q > 0) {
        ctx.fillStyle = tokAlpha(C.bone, 0.15);
        for (let x = 40; x < w; x += 120 + l * 40) {
          const px = x + Math.sin(t * speed + x) * 16;
          const py = baseY + Math.sin(px * freq + t * speed + l * 1.9) * amp - 4;
          ctx.fillRect(Math.round(px), Math.round(py), 8, 1);
        }
      }
    }
    // 鱼群剪影：贴近水面的慢速游群，首屏 3 秒内可见
    if (q > 0) this._school(ctx, ((t * 14) % (w + 320)) - 160, h * 0.70, 11, 1.4, t, tokAlpha(C.bone, 0.11));
    // 斜雨丝：少量，不抢 UI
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
    // 底部海雾压暗 + 暗角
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

  // ── current：保持现有主视觉，叠加低对比动效 ──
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

    // 体积光：三条极淡斜光缓慢漂移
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

    // 海面波光：三条低频波线
    for (let i = 0; i < 3; i++) {
      const y = h * (0.74 + i * 0.075);
      this._wave(ctx, w, y, 3 + i * 1.5, 90 + i * 30, i * 1.9, 0.35 + i * 0.08, t,
        tokAlpha(C.bone, 0.1 - i * 0.02), 1);
    }

    // 远景鱼群剪影：最慢层
    this._school(ctx, ((t * 8) % (w + 260)) - 130, h * 0.30, 9, 1.5, t, tokAlpha(C.bone, 0.10));

    // 压暗 + 暗角（沿用原菜单参数）
    const k = art ? 0.66 : 1;
    const g2 = ctx.createLinearGradient(0, 0, w * 0.75, 0);
    g2.addColorStop(0, tokAlpha(C.inkWash, 0.84 * k));
    g2.addColorStop(0.55, tokAlpha(C.inkWash, 0.50 * k));
    g2.addColorStop(1, tokAlpha(C.inkWash, 0.14 * k));
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);
    this._vignette(ctx, w, h, tokAlpha(C.inkWash, 0.55));
  }

  // ── A：冷深海电影感（keyart 主视觉 + 缓慢视差 / 水波 / 光斑）──
  _drawA(ctx, w, h, t) {
    const q = this.quality;
    const art = this.images && this.images.get('keyart');

    if (art) {
      // 首次就绪后在 0.7s 内淡入，避免加载完成瞬间硬切
      if (this._artAt < 0) this._artAt = t;
      const fade = Math.min(1, Math.max(0, (t - this._artAt) / 0.7));
      this._keyart(ctx, art, w, h, t, fade);
    } else {
      // 素材未就绪：保留原深海渐变 + 云层，先有画面再等主视觉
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

    // 体积光：2 道（低端档关闭），冷青光柱缓慢摆动
    const beams = q === 0 ? 0 : q === 1 ? 1 : 2;
    if (beams > 0) this._beams(ctx, w, h, t, beams);

    // 水面光斑：低端档关闭，中端 1 个，高端 3 个
    const glints = q === 0 ? 0 : q === 1 ? 1 : 3;
    if (glints > 0) this._glints(ctx, w, h, t, glints);

    // 海面波线：越低档越少、采样越稀
    const waves = q === 0 ? 2 : q === 1 ? 3 : 4;
    const step = q === 0 ? 14 : 8;
    for (let i = 0; i < waves; i++) {
      const y = h * (0.63 + i * 0.08);
      this._wave(ctx, w, y, 3 + i * 1.8, 110 + i * 30, i * 1.5, 0.36 + i * 0.1, t,
        tokAlpha(C.waveHi, 0.15 - i * 0.025), q === 0 ? 1.4 : 1.2, step);
    }

    // 近景浪花点：只在高端档保留
    if (q === 2) this._foam(ctx, w, h * 0.92, 20, t, tokAlpha(C.bone, 0.22));
    // P21-11 动态层：鱼群剪影 + 斜雨丝（P19 暗黑电影感主视觉上的低频动效）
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

    // 压暗 + 暗角：预烘焙，逐帧一次 drawImage（含海平线雾带）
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

  // keyart 是 20:9 宽幅画：船（主视觉）在源图 x≈0.25 / y≈0.60，并不在几何中心。
  // 若直接按几何中心 cover，16:10 下船会被挤到约 18% 宽处、左舷还会被裁掉，
  // 观感就是“画面偏左下”。这里按主体焦点算裁剪锚点，并夹在 [0, 1-可见比例] 内，
  // 保证主体尽量居中、四边始终由画面覆盖（不露底）。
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
    // 焦点裁剪 + 缓慢漂移；漂移量并入夹取，避免把图推出画面露出底色
    const ax = clamp(FOCUS_X - fracX / 2 + Math.sin(t * 0.035) * 0.012, maxX);
    const ay = clamp(FOCUS_Y - fracY / 2 + Math.cos(t * 0.028) * 0.008, maxY);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(art, -ax * dw, -ay * dh, dw, dh);
    ctx.restore();
  }

  // 体积光柱：预烘焙贴图，逐帧只做缩放/位移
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

  // 水面光斑：软圆贴图横向慢移 + 呼吸，模拟月光/灯火的碎光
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

  // ── 静态层：A 的压暗 + 暗角 + 海平线雾带 ──
  _buildScrim(w, h) {
    const c = makeCanvas(w, h);
    if (!c) return null;
    const g = c.getContext('2d');
    const lg = g.createLinearGradient(0, 0, w * 0.75, 0);
    lg.addColorStop(0, tokAlpha(C.inkWash, 0.52));
    lg.addColorStop(0.55, tokAlpha(C.inkWash, 0.31));
    lg.addColorStop(1, tokAlpha(C.inkWash, 0.084));
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);

    // 海平线雾带：压住主视觉的地平线，菜单文字不打架
    const hz = h * 0.56;
    const hg = g.createLinearGradient(0, hz - 16, 0, hz + 16);
    hg.addColorStop(0, tokAlpha(C.waveHi, 0));
    hg.addColorStop(0.5, tokAlpha(C.waveHi, 0.10));
    hg.addColorStop(1, tokAlpha(C.waveHi, 0));
    g.fillStyle = hg;
    g.fillRect(0, hz - 16, w, 32);

    // 底部压暗：页脚/提示行可读
    const bg = g.createLinearGradient(0, h * 0.82, 0, h);
    bg.addColorStop(0, tokAlpha(C.inkWash, 0));
    bg.addColorStop(1, tokAlpha(C.inkWash, 0.30));
    g.fillStyle = bg;
    g.fillRect(0, h * 0.82, w, h * 0.18);

    const vg = g.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vg.addColorStop(0, tokAlpha(C.inkWash, 0));
    vg.addColorStop(1, tokAlpha(C.inkWash, 0.58));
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
    // 左右边缘淡出，避免出现生硬的直边光柱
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

  // ── B：手绘航海图 ──
  _drawB(ctx, w, h, t) {
    if (this.static) ctx.drawImage(this.static, 0, 0, w, h);
    else {
      ctx.fillStyle = C.paper;
      ctx.fillRect(0, 0, w, h);
    }

    // 手绘墨线海浪：两组横移（视差 1.0 / 1.4）
    for (let i = 0; i < 4; i++) {
      const y = h * (0.66 + i * 0.08);
      this._wave(ctx, w, y, 2.5 + i, 46 + i * 14, i * 2.2, 0.28 + i * 0.06, t,
        tokAlpha(C.tide, 0.30 - i * 0.05), 1);
    }
    // 小帆船剪影漂移（近景）：贴近下缘，避开提示与页脚
    const bx = ((t * 10) % (w + 180)) - 120;
    this._boat(ctx, bx, h * 0.86, 1.0, tokAlpha(C.ink3, 0.55));

    // 纸面浮尘/纤维：轻漂移
    ctx.save();
    ctx.fillStyle = tokAlpha(C.brassDim, 0.18);
    for (let i = 0; i < 18; i++) {
      const x = ((i * 137 + t * (4 + (i % 3) * 3)) % (w + 20)) - 10;
      const y = (i * 53) % h;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
    ctx.restore();

    // 暖棕暗角
    this._vignette(ctx, w, h, tokAlpha(C.ink2, 0.34));
  }

  // ── C：干净扁平潮汐渐变 ──
  _drawC(ctx, w, h, t) {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, C.paperHi);
    sky.addColorStop(1, C.paperHi);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.62);

    // 太阳：柔光圆
    const sunX = w * 0.22, sunY = h * 0.30, R = Math.min(w, h) * 0.13;
    const sg = ctx.createRadialGradient(sunX, sunY, R * 0.2, sunX, sunY, R * 2.1);
    sg.addColorStop(0, tokAlpha(C.bone, 0.95));
    sg.addColorStop(0.35, tokAlpha(C.bone, 0.45));
    sg.addColorStop(1, tokAlpha(C.bone, 0));
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h * 0.62);

    // 海面：三条扁平色带，正弦边界缓慢横移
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

    // 极简鱼群
    this._school(ctx, ((t * 12) % (w + 220)) - 110, h * 0.52, 7, 1.2, t, tokAlpha(C.bone, 0.55));

    // 波浪白线
    for (let i = 0; i < 2; i++) {
      this._wave(ctx, w, h * (0.70 + i * 0.13), 2 + i, 80, i * 3, 0.22 + i * 0.05, t,
        tokAlpha(C.bone, 0.35), 1.4);
    }
  }

  // ── 静态层：A 的云 ──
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

  // ── 静态层：B 的羊皮纸 + 墨线海岸 ──
  _buildPaper() {
    const w = this.w, h = this.h;
    const c = makeCanvas(w, h);
    if (!c) return null;
    const g = c.getContext('2d');
    g.fillStyle = C.paper;
    g.fillRect(0, 0, w, h);
    // 纸纹斑点（确定性伪随机）
    let seed = 20261202;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 900; i++) {
      const x = rnd() * w, y = rnd() * h;
      g.fillStyle = tokAlpha(C.brassDim, 0.025 + rnd() * 0.05);
      g.fillRect(x, y, rnd() < 0.8 ? 1 : 2, 1);
    }
    // 茶渍
    for (let i = 0; i < 3; i++) {
      const x = rnd() * w, y = rnd() * h, r = 60 + rnd() * 160;
      const rg = g.createRadialGradient(x, y, r * 0.2, x, y, r);
      rg.addColorStop(0, tokAlpha(C.brassDim, 0.05));
      rg.addColorStop(1, tokAlpha(C.brassDim, 0));
      g.fillStyle = rg;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // 墨线海岸：左下角岛屿 + 等高线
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
    // 右上罗盘玫瑰（淡）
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

  // ── 小部件 ──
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
