import { COLOR as C, alpha } from './design/tokens.js';
import { WARN } from './artstyle.js';

const TAU = Math.PI * 2;

export const SEMANTICS = {
  friendly: {
    key: 'friendly', label: '我方弹幕', color: '#FFF6E4', accent: '#F0C36A',
    shape: '亮色长箭头 + 菱形核心', outline: '#06161B 1.5px', flash: '无',
    second: '高亮实心箭头，与敌方圆形/带刺轮廓明显不同',
  },
  enemy: {
    key: 'enemy', label: '敌方弹幕', color: '#E26A56', accent: '#FFE8DC',
    shape: '暗色圆核 + 四向刺 + 外环脉冲', outline: '#06161B 2px + #E26A56 亮环', flash: '2.6Hz 外环脉冲',
    second: '深色圆核+亮红描边+四向短刺/尖刺墨弹，灰度下仍为环状暗核',
  },
  pickup: {
    key: 'pickup', label: '可拾取', color: '#6FBDB1', accent: '#F0C36A',
    shape: '菱形 + 呼吸环 + 菱形光点', outline: '#06161B 1.6px', flash: '2.6Hz 呼吸',
    second: '菱形+外圈呼吸环，尺寸大于弹幕',
  },
  danger: {
    key: 'danger', label: '危险区', color: WARN.danger, accent: WARN.hatch,
    shape: '红底 + 斜线阴影 + 流动虚线边 + 内收刻度', outline: '#041013 圆角粗边 + 虚线', flash: '4.4Hz 呼吸',
    second: '斜线 hatch 填充 + 虚线边框，不依赖色相',
  },
  shield: {
    key: 'shield', label: '护盾/护免', color: '#F0C36A', accent: '#FFF6E4',
    shape: '双实线弧 + 刻度 + 旋转虚线环', outline: '#06161B 粗底', flash: '呼吸弧光',
    second: '双弧+刻度；与危险区的斜线填充相反',
  },
  heal: {
    key: 'heal', label: '治疗', color: '#8FE8A8', accent: '#D8FFE0',
    shape: '十字 + 上升十字粒子', outline: '#06161B 1.4px', flash: '上升循环',
    second: '十字形符号，不与弹幕混淆',
  },
  bossWarn: {
    key: 'bossWarn', label: 'Boss 预警', color: '#FF9A82', accent: WARN.hatch,
    shape: '双线边框 + 斜线阴影 + 方向楔形 + 文字条', outline: '#041013 粗底 + 亮边', flash: '脉冲 + 倒计时条',
    second: '斜线填充 + 双线边缘 + 屏幕边缘方向箭头 + 招式文字',
  },
};

export function lumOf(hex) {
  const h = String(hex || '#000').replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(n.slice(0, 2), 16) / 255;
  const g = parseInt(n.slice(2, 4), 16) / 255;
  const b = parseInt(n.slice(4, 6), 16) / 255;
  const f = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return +(0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)).toFixed(4);
}

export function contrastOf(a, b) {
  const la = lumOf(a), lb = lumOf(b);
  return +((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)).toFixed(2);
}

export function semanticSummary() {
  return Object.values(SEMANTICS).map((s) => ({
    key: s.key, label: s.label, color: s.color, accent: s.accent,
    shape: s.shape, outline: s.outline, flash: s.flash, second: s.second,
    luminance: lumOf(s.color),
  }));
}

export function drawPickupRing(ctx, x, y, r, t, color = SEMANTICS.pickup.color) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
  ctx.save();
  ctx.globalAlpha *= 0.55 + 0.25 * pulse;
  ctx.strokeStyle = alpha(C.ink, 0.75);
  ctx.lineWidth = 3.2;
  ctx.setLineDash([5, 4]);
  ctx.lineDashOffset = -t * 16;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.78 + t * 0.4;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    ctx.beginPath();
    ctx.moveTo(px, py - 2.4); ctx.lineTo(px + 2.4, py); ctx.lineTo(px, py + 2.4); ctx.lineTo(px - 2.4, py);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawShieldRing(ctx, x, y, r, t, opts = {}) {
  const col = opts.color || SEMANTICS.shield.color;
  const hi = opts.accent || SEMANTICS.shield.accent;
  const a = opts.alpha == null ? 0.85 : opts.alpha;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.strokeStyle = alpha(C.inkWash, 0.82);
  ctx.lineWidth = 5.2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = alpha(hi, 0.75);
  ctx.lineWidth = 1.1;
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -t * 22;
  ctx.beginPath(); ctx.arc(x, y, r - 5, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 8; i++) {
    const an = i * Math.PI / 4 + t * 0.35;
    ctx.strokeStyle = hi;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(an) * (r - 2), y + Math.sin(an) * (r - 2));
    ctx.lineTo(x + Math.cos(an) * (r + 4), y + Math.sin(an) * (r + 4));
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHealPlus(ctx, x, y, t, scale = 1, color = SEMANTICS.heal.color) {
  const s = 5.2 * scale;
  ctx.save();
  ctx.globalAlpha *= 0.9;
  ctx.strokeStyle = alpha(C.inkWash, 0.78);
  ctx.lineWidth = 4.2 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - s, y); ctx.lineTo(x + s, y);
  ctx.moveTo(x, y - s); ctx.lineTo(x, y + s);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2 * scale;
  ctx.beginPath();
  ctx.moveTo(x - s, y); ctx.lineTo(x + s, y);
  ctx.moveTo(x, y - s); ctx.lineTo(x, y + s);
  ctx.stroke();
  ctx.restore();
}

export function drawThreatWarning(ctx, x, y, r, t, opts = {}) {
  const col = opts.color || SEMANTICS.danger.color;
  const hatch = opts.hatch || SEMANTICS.danger.accent;
  const pulse = 0.5 + 0.5 * Math.sin(t * (opts.rate || 8));
  ctx.save();
  ctx.globalAlpha *= opts.alpha == null ? 0.88 : opts.alpha;
  ctx.strokeStyle = alpha(C.inkWash, 0.85);
  ctx.lineWidth = 4.2;
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -t * 26;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.0;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha *= 0.55 + 0.35 * pulse;
  ctx.strokeStyle = hatch;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + t * 0.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 5), y + Math.sin(a) * (r - 5));
    ctx.lineTo(x + Math.cos(a) * (r + 3), y + Math.sin(a) * (r + 3));
    ctx.stroke();
  }
  if (opts.marker !== false) {
    const my = y - r - 10;
    ctx.globalAlpha = 1;
    ctx.fillStyle = col;
    ctx.strokeStyle = alpha(C.inkWash, 0.9);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, my - 8); ctx.lineTo(x + 8, my + 6); ctx.lineTo(x - 8, my + 6);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.bone;
    ctx.fillRect(x - 1.1, my - 3, 2.2, 5);
    ctx.fillRect(x - 1.1, my + 3, 2.2, 2);
  }
  ctx.restore();
}

export function drawOffscreenCue(ctx, x, y, ang, opts = {}) {
  const col = opts.color || SEMANTICS.bossWarn.color;
  const pulse = 0.6 + 0.4 * Math.sin((opts.t || 0) * 10 + (opts.phase || 0));
  const sc = opts.scale || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.globalAlpha *= 0.8 + 0.2 * pulse;
  ctx.fillStyle = col;
  ctx.strokeStyle = alpha(C.inkWash, 0.9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16 * sc, 0);
  ctx.lineTo(-3 * sc, -10 * sc);
  ctx.lineTo(-3 * sc, 10 * sc);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.globalAlpha *= 0.8;
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 15 * sc, -0.95, 0.95);
  ctx.stroke();
  ctx.restore();
}
