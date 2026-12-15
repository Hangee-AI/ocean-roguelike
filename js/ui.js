// 统一面板视觉规范：圆角 / 描边 / 阴影三档，所有全屏面板与卡片共用。
// 阴影用「偏移暗底」而不是 canvas shadowBlur：DPR3 下也不会掉帧。
// 交互节奏统一口径：按下/关闭走 fast，面板开合走 panel，整页切换走 page。
// 任何新面板都从这里取时长，避免"有的地方丝滑有的地方硬切"。
export const MOTION = {
  fast: 0.12,
  panel: 0.2,
  page: 0.36,
  easeOut(k) {
    const x = Math.max(0, Math.min(1, k));
    return 1 - (1 - x) * (1 - x) * (1 - x);
  },
};

export const UI = {
  radius: { panel: 12, card: 8, pill: 7 },
  line: { panel: 1.2, card: 1 },
  fill: { panel: 'rgba(10,24,30,0.97)', card: 'rgba(6,16,22,0.85)' },
  stroke: { panel: 'rgba(216,185,120,0.5)', card: 'rgba(120,160,170,0.28)' },
  shadow: { alpha: 0.28, oy: 4 },
  overlay: 'rgba(2,8,12,0.88)',
};

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 画一块规范面板：可选卡片档、阴影开关
export function panel(ctx, x, y, w, h, opts = {}) {
  const r = opts.r == null ? UI.radius.panel : opts.r;
  const fill = opts.fill || UI.fill.panel;
  const stroke = opts.stroke || UI.stroke.panel;
  const line = opts.line == null ? UI.line.panel : opts.line;
  if (opts.shadow) {
    ctx.fillStyle = `rgba(0,0,0,${UI.shadow.alpha})`;
    roundRect(ctx, x, y + UI.shadow.oy, w, h, r);
    ctx.fill();
  }
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = line;
  ctx.stroke();
}
