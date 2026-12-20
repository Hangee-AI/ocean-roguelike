





import { COLOR as C, alpha, FONT } from './tokens.js';
import { cutPath } from './components.js';
import { SEMANTICS } from '../readability.js';

const TAU = Math.PI * 2;

function diamond(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.moveTo(x, y - ry);
  ctx.lineTo(x + rx, y);
  ctx.lineTo(x, y + ry);
  ctx.lineTo(x - rx, y);
  ctx.closePath();
}

function star4(ctx, x, y, ro, ri) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 4;
    const r = i % 2 === 0 ? ro : ri;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}



export function xpMarker(ctx, x, y, base = 5.2, opts = {}) {
  const gold = !!opts.gold;
  const fade = opts.fade == null ? 1 : Math.max(0, Math.min(1, opts.fade));
  const pulse = opts.pulse == null ? 1 : opts.pulse;
  const R = base * (gold ? 1.35 : 1) * pulse;
  const col = gold ? C.brassHi : C.waveHi;
  const core = C.bone;
  ctx.save();
  ctx.globalAlpha *= fade;
  
  star4(ctx, x, y, R * 1.32, R * 0.42);
  ctx.fillStyle = alpha(C.shadow, 0.72);
  ctx.fill();
  
  star4(ctx, x, y, R * 1.16, R * 0.34);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.strokeStyle = alpha(C.ink, 0.9);
  ctx.lineWidth = 1.35;
  ctx.lineJoin = 'round';
  ctx.stroke();
  
  diamond(ctx, x, y, R * 0.46, R * 0.46);
  ctx.fillStyle = core;
  ctx.fill();
  ctx.strokeStyle = alpha(C.ink, 0.82);
  ctx.lineWidth = 1;
  ctx.stroke();
  
  if (gold) {
    ctx.strokeStyle = alpha(C.ink, 0.78);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const x0 = x + Math.cos(a) * R * 0.98, y0 = y + Math.sin(a) * R * 0.98;
      const x1 = x + Math.cos(a) * R * 1.25, y1 = y + Math.sin(a) * R * 1.25;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }
  ctx.restore();
}



export function itemToken(ctx, x, y, size, opts = {}) {
  const t = opts.t || 0;
  const col = opts.color || C.brassHi;
  const s = size;
  const half = s / 2;
  const bob = opts.bob || 0;
  const cy = y + bob;
  ctx.save();
  ctx.globalAlpha *= opts.alpha == null ? 1 : opts.alpha;
  
  ctx.save();
  ctx.translate(x, y + 14);
  ctx.scale(1, 0.34);
  diamond(ctx, 0, 0, half * 1.05, half * 1.05);
  ctx.fillStyle = alpha(C.shadow, 0.35);
  ctx.fill();
  ctx.restore();
  
  const cut = Math.max(4, s * 0.16);
  cutPath(ctx, { x: x - half, y: cy - half, w: s, h: s }, cut);
  ctx.fillStyle = C.ink2;
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  
  cutPath(ctx, { x: x - half + 4, y: cy - half + 4, w: s - 8, h: s - 8 }, Math.max(2, cut - 2));
  ctx.fillStyle = C.paper;
  ctx.fill();
  ctx.strokeStyle = alpha(C.paperShadow, 0.95);
  ctx.lineWidth = 1;
  ctx.stroke();
  
  ctx.strokeStyle = alpha(C.brassHi, 0.92);
  ctx.lineWidth = 1.4;
  const L = s * 0.16;
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const px = x + sx * (half - 1.5), py = cy + sy * (half - 1.5);
    ctx.beginPath();
    ctx.moveTo(px - sx * L, py);
    ctx.lineTo(px, py);
    ctx.lineTo(px, py - sy * L);
    ctx.stroke();
  }
  
  ctx.beginPath();
  ctx.moveTo(x - s * 0.16, cy + half - 1);
  ctx.lineTo(x, cy + half + s * 0.2);
  ctx.lineTo(x + s * 0.16, cy + half - 1);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
  ctx.strokeStyle = alpha(C.ink, 0.82);
  ctx.lineWidth = 1.1;
  ctx.stroke();
  
  const rot = t * 0.9 + (opts.phase || 0);
  ctx.strokeStyle = alpha(col, 0.85);
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    const a = rot + i * Math.PI / 2;
    const r0 = half + 4, r1 = half + (i % 2 ? 7 : 9);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(x + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.restore();
  return { x: x - half + 6, y: cy - half + 6, w: s - 12, h: s - 12 };
}



export function playerBullet(ctx, x, y, angle, opts = {}) {
  const r = opts.r || 7;
  const heavy = !!opts.heavy;
  const len = r * (heavy ? 3.4 : 2.35);
  const w = r * (heavy ? 1.35 : 1.05);
  const sem = SEMANTICS.friendly;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  
  ctx.globalAlpha *= 0.72;
  ctx.strokeStyle = heavy ? '#BFE8FF' : sem.accent;
  ctx.lineWidth = heavy ? 2.2 : 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-len - r * (heavy ? 2.6 : 1.5), -w * 0.34);
  ctx.lineTo(-len * 0.55, -w * 0.14);
  ctx.moveTo(-len - r * (heavy ? 2.2 : 1.1), w * 0.34);
  ctx.lineTo(-len * 0.55, w * 0.14);
  ctx.stroke();
  
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(len * 0.96, 0);
  ctx.lineTo(-len * 0.38, -w * 1.06);
  ctx.lineTo(-len * 0.64, 0);
  ctx.lineTo(-len * 0.38, w * 1.06);
  ctx.closePath();
  ctx.fillStyle = alpha(C.shadow, 0.9);
  ctx.fill();
  
  ctx.fillStyle = heavy ? '#EAFBFF' : (opts.evolved ? sem.accent : sem.color);
  ctx.beginPath();
  ctx.moveTo(len * 0.86, 0);
  ctx.lineTo(-len * 0.34, -w * 0.8);
  ctx.lineTo(-len * 0.54, 0);
  ctx.lineTo(-len * 0.34, w * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = sem.outline.split(' ')[0] || C.ink;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';
  ctx.stroke();
  
  ctx.fillStyle = heavy ? '#8FE8FF' : (opts.follow ? C.cinnabarHi : C.brass);
  diamond(ctx, len * 0.10, 0, r * 0.58, r * 0.36);
  ctx.fill();
  ctx.strokeStyle = alpha(C.ink, 0.88);
  ctx.lineWidth = 1.0;
  ctx.stroke();
  
  ctx.globalAlpha *= 0.9;
  ctx.strokeStyle = sem.color;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(len * 0.55, 0);
  ctx.lineTo(len * 0.1, 0);
  ctx.stroke();
  ctx.restore();
}



export function enemyBullet(ctx, x, y, angle, r, type, t = 0) {
  const sem = SEMANTICS.enemy;
  r = r * 1.18;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.save();
  ctx.globalAlpha *= 0.58;
  ctx.fillStyle = C.shadow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.72, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (type === 'ink') {
    
    ctx.globalAlpha *= 0.96;
    ctx.strokeStyle = alpha(sem.color, 0.55);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, 0);
    ctx.lineTo(-r * 3.6, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    
    const pts = [];
    const spikes = 7;
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * TAU + t * 0.7;
      const rr = i % 2 === 0 ? r * 1.36 : r * 0.84;
      pts.push([Math.cos(a) * rr * 1.08, Math.sin(a) * rr * 0.92]);
    }
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = C.ink2;
    ctx.fill();
    ctx.strokeStyle = sem.color;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'miter';
    ctx.stroke();
    ctx.strokeStyle = alpha(sem.color, 0.85);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, -r * 0.2);
    ctx.lineTo(r * 0.35, 0);
    ctx.lineTo(-r * 0.45, r * 0.2);
    ctx.stroke();
  } else {
    
    const pulse = 0.5 + 0.5 * Math.sin(t * 16.3 + x * 0.05);
    
    ctx.globalAlpha *= 0.9;
    ctx.strokeStyle = alpha(sem.accent, 0.72);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.55 + 0.16 * pulse), 0, TAU);
    ctx.stroke();
    
    ctx.fillStyle = alpha(sem.color, 0.85);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.78;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(r * 0.88, 0);
      ctx.lineTo(r * 1.42, -r * 0.2);
      ctx.lineTo(r * 1.25, 0);
      ctx.lineTo(r * 1.42, r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.05, 0, TAU);
    ctx.fillStyle = C.ink2;
    ctx.fill();
    ctx.strokeStyle = sem.color;
    ctx.lineWidth = 2.3;
    ctx.stroke();
    ctx.strokeStyle = alpha(C.inkWash, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.28, 0, TAU);
    ctx.stroke();
    
    ctx.fillStyle = alpha(sem.accent, 0.92);
    ctx.beginPath();
    ctx.moveTo(r * 0.62, 0);
    ctx.lineTo(-r * 0.34, -r * 0.42);
    ctx.lineTo(-r * 0.12, 0);
    ctx.lineTo(-r * 0.34, r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = alpha(C.inkWash, 0.85);
    ctx.lineWidth = 0.9;
    ctx.stroke();
    
    ctx.fillStyle = sem.color;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34 + 0.8 * pulse, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}


export function interactRing(ctx, x, y, r, color, t = 0, opts = {}) {
  const a = opts.alpha == null ? 0.72 : opts.alpha;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([10, 8]);
  ctx.lineDashOffset = -t * 10;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha *= 0.55;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(x, y, r - 4, 0, TAU);
  ctx.stroke();
  
  ctx.globalAlpha = a * 0.92;
  ctx.fillStyle = color;
  for (let i = 0; i < 4; i++) {
    const ang = i * Math.PI / 2 + t * 0.35;
    const px = x + Math.cos(ang) * r, py = y + Math.sin(ang) * r;
    diamond(ctx, px, py, 4.2, 4.2);
    ctx.fill();
  }
  ctx.restore();
}


export function worldTag(ctx, x, y, text, opts = {}) {
  const size = opts.size || 10;
  ctx.save();
  ctx.font = `bold ${size}px ${FONT.display}`;
  const tw = Math.ceil(ctx.measureText(String(text)).width);
  const w = Math.min(opts.maxW || 180, tw + 18);
  const h = size + 8;
  const bx = Math.max(4, Math.min((opts.viewW || 99999) - w - 4, x - w / 2));
  const by = Math.max(4, y - h / 2);
  cutPath(ctx, { x: bx, y: by + 1.5, w, h }, 4);
  ctx.fillStyle = alpha(C.shadow, 0.32);
  ctx.fill();
  cutPath(ctx, { x: bx, y: by, w, h }, 4);
  ctx.fillStyle = opts.fill || C.paper;
  ctx.fill();
  ctx.strokeStyle = alpha(opts.accent || C.brassDim, 0.9);
  ctx.lineWidth = 1;
  ctx.stroke();
  if (opts.accent) {
    ctx.fillStyle = opts.accent;
    ctx.fillRect(bx + 1.5, by + 3, 2, h - 6);
  }
  ctx.fillStyle = opts.ink || C.paperInk;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text), bx + w / 2 + 2, by + h / 2 + 0.5, w - 12);
  ctx.restore();
  return { x: bx, y: by, w, h };
}

export const WORLDKIT = Object.freeze({
  xpMarker, itemToken, playerBullet, enemyBullet, interactRing, worldTag,
});
