// 屏幕空间后处理：只保留极轻的色彩分级，不做轮廓光、不做全屏色脉冲、不做泛光。
// 暗角由 HUD 自己负责；这里只压一点冷暖关系，让海面暗部/船体暖部不糊成一片。
// 性能：静态层在 resize 时预烘焙，逐帧只 1 次 drawImage；low 档完全关闭。
const TIER = { low: 0, mid: 1, high: 2 };

function makeCanvas(w, h) {
  let c = null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) { /* ignore */ }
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

  // 兼容旧调用：不再触发全屏色脉冲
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
    // 冷暗部 / 暖高光：只做很轻的上下分离，中心保持透明，不整体染色
    const top = g.createLinearGradient(0, 0, 0, h * 0.55);
    top.addColorStop(0, 'rgba(30,72,86,0.10)');
    top.addColorStop(0.6, 'rgba(26,62,74,0.03)');
    top.addColorStop(1, 'rgba(26,62,74,0)');
    g.fillStyle = top;
    g.fillRect(0, 0, w, h * 0.55);
    // 下缘压暗（冷色），避免暖色分级把低饱和海面染成泥绿
    const bot = g.createLinearGradient(0, h, 0, h * 0.42);
    bot.addColorStop(0, 'rgba(2,12,14,0.12)');
    bot.addColorStop(1, 'rgba(2,12,14,0)');
    g.fillStyle = bot;
    g.fillRect(0, h * 0.42, w, h * 0.58);
    this.grade = c;

    // 水下雾 + 细颗粒：统一全屏质感，压掉平涂"塑料感"（低透明、静态烘焙）
    const hz = makeCanvas(w, h);
    if (!hz) return;
    const hg = hz.getContext('2d');
    // 底部压暗角：近亮远暗，画面下缘更沉
    const bd = hg.createLinearGradient(0, h, 0, h * 0.45);
    bd.addColorStop(0, 'rgba(0,8,10,0.20)');
    bd.addColorStop(0.55, 'rgba(0,8,10,0.07)');
    bd.addColorStop(1, 'rgba(0,8,10,0)');
    hg.fillStyle = bd;
    hg.fillRect(0, h * 0.45, w, h * 0.55);
    // 极轻水下雾：整体一层冷青灰，降低平涂的"干净塑料"反光
    hg.fillStyle = 'rgba(12,34,36,0.045)';
    hg.fillRect(0, 0, w, h);
    // 细颗粒：1px 深浅点，低频闪烁交给引擎的水面纹理，这里只做静态底噪
    const n = Math.min(2600, Math.floor(w * h / 900));
    for (let i = 0; i < n; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      const a = 0.015 + Math.random() * 0.035;
      hg.fillStyle = Math.random() < 0.55 ? `rgba(190,220,212,${a})` : `rgba(0,8,10,${a})`;
      hg.fillRect(x, y, 1, 1);
    }
    this.haze = hz;

    // 径向聚焦：中心透明、边缘冷暗，以船为中心叠加 → 视线集中、画面有景深。
    // 预烘焙成一张正方形 canvas，每帧只 drawImage（不每帧建渐变，避免 GC）。
    const R = Math.max(w, h) * 2;
    const fc = makeCanvas(R, R);
    if (fc) {
      const fg = fc.getContext('2d');
      const grd = fg.createRadialGradient(R / 2, R / 2, R * 0.18, R / 2, R / 2, R / 2);
      grd.addColorStop(0, 'rgba(0,0,0,0)');
      grd.addColorStop(0.50, 'rgba(0,6,8,0)');
      grd.addColorStop(0.75, 'rgba(0,6,8,0.08)');
      grd.addColorStop(1, 'rgba(0,6,8,0.22)');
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
    // 水下雾/颗粒：只压局内画面，菜单保留干净底
    if (!menu && this.haze && this.tier >= 1) {
      ctx.save();
      ctx.globalAlpha = this.tier >= 2 ? 1 : 0.65;
      ctx.drawImage(this.haze, 0, 0, w, h);
      ctx.restore();
    }
    // 径向聚焦：以船为中心把视野外圈压暗，产生景深与视线引导（high 档，局内）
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
