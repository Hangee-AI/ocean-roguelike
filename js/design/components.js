

import { COLOR, FONT, TYPE, SPACE, RADIUS, STROKE, SHADOW, TEXTURE, MOTION, TOUCH, alpha } from './tokens.js';

const C = COLOR;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function rectOf(r) {
  if (!r) return { x: 0, y: 0, w: 0, h: 0 };
  if (r.w !== undefined) return { x: r.x || 0, y: r.y || 0, w: r.w || 0, h: r.h || 0 };
  return { x: r.x || 0, y: r.y || 0, w: (r.x2 || 0) - (r.x || 0), h: (r.y2 || 0) - (r.y || 0) };
}

export function hit(r, x, y, pad = TOUCH.pad, min = TOUCH.min) {
  const b = rectOf(r);
  let l = b.x - pad, rr = b.x + b.w + pad, t = b.y - pad, bt = b.y + b.h + pad;
  if (min > b.w) { const d = (min - b.w) / 2; l -= d; rr += d; }
  if (min > b.h) { const d = (min - b.h) / 2; t -= d; bt += d; }
  return x >= l && x <= rr && y >= t && y <= bt;
}

export function cutPath(ctx, r, cut = RADIUS.cut, opts = {}) {
  const b = rectOf(r);
  const { x, y, w, h } = b;
  const k = Math.max(0, Math.min(cut, Math.min(w, h) / 2));
  const tl = opts.tl !== false, tr = opts.tr === true, br = opts.br !== false, bl = opts.bl === true;
  ctx.beginPath();
  ctx.moveTo(x + (tl ? k : 0), y);
  ctx.lineTo(x + w - (tr ? k : 0), y);
  if (tr) ctx.lineTo(x + w, y + k);
  ctx.lineTo(x + w, y + h - (br ? k : 0));
  if (br) ctx.lineTo(x + w - k, y + h);
  ctx.lineTo(x + (bl ? k : 0), y + h);
  if (bl) ctx.lineTo(x, y + h - k);
  ctx.lineTo(x, y + (tl ? k : 0));
  if (tl) ctx.lineTo(x + k, y);
  ctx.closePath();
}

export function roundRect(ctx, r, rad = 6) {
  const b = rectOf(r);
  const k = Math.max(0, Math.min(rad, Math.min(b.w, b.h) / 2));
  ctx.beginPath();
  ctx.moveTo(b.x + k, b.y);
  ctx.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, k);
  ctx.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, k);
  ctx.arcTo(b.x, b.y + b.h, b.x, b.y, k);
  ctx.arcTo(b.x, b.y, b.x + b.w, b.y, k);
  ctx.closePath();
}

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}


export function paperGrain(ctx, r, opts = {}) {
  const b = rectOf(r);
  const clip = opts.clip !== false;
  const lines = opts.lines == null ? 10 : opts.lines;
  ctx.save();
  if (clip) { cutPath(ctx, b, opts.cut == null ? RADIUS.cut : opts.cut, opts.cutOpts || {}); ctx.clip(); }
  for (let i = 0; i < lines; i++) {
    const fy = b.y + hash(b.x * 0.013 + i * 7.3 + b.y * 0.017) * b.h;
    const fx = b.x + hash(i * 3.1 + b.w * 0.011) * b.w * 0.55;
    const len = 10 + hash(i * 5.7 + b.y * 0.019) * Math.min(54, b.w * 0.35);
    ctx.strokeStyle = i % 3 === 0 ? alpha(C.paperShadow, TEXTURE.paperGrain * 1.6) : alpha(C.bone, TEXTURE.paperGrain);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(Math.round(fx), Math.round(fy) + 0.5);
    ctx.lineTo(Math.round(fx + len), Math.round(fy) + 0.5);
    ctx.stroke();
  }
  
  const stains = opts.stains == null ? 2 : opts.stains;
  for (let i = 0; i < stains; i++) {
    const sx = b.x + hash(i * 11.3 + b.w * 0.023) * b.w;
    const sy = b.y + hash(i * 17.9 + b.h * 0.031) * b.h;
    const sr = 10 + hash(i * 2.7 + b.x) * 22;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    g.addColorStop(0, alpha(C.paperShadow, 0.10));
    g.addColorStop(1, alpha(C.paperShadow, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}


export function brassNail(ctx, x, y, r = TEXTURE.nailRadius, opts = {}) {
  ctx.save();
  ctx.globalAlpha *= opts.alpha == null ? 1 : opts.alpha;
  ctx.fillStyle = alpha(C.shadow, 0.5);
  ctx.beginPath();
  ctx.arc(x + 0.7, y + 1.0, r + 0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = opts.tint || C.brass;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = alpha(C.brassDeep, 0.75);
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = alpha(C.white, 0.62);
  ctx.beginPath();
  ctx.arc(x - r * 0.32, y - r * 0.34, Math.max(0.6, r * 0.34), 0, Math.PI * 2);
  ctx.fill();
  if (opts.slot) {
    ctx.strokeStyle = alpha(C.brassDeep, 0.9);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.5, y); ctx.lineTo(x + r * 0.5, y);
    ctx.stroke();
  }
  ctx.restore();
}


export function brassTicks(ctx, x, y, w, count, opts = {}) {
  const n = Math.max(2, count | 0);
  const len = opts.len || 4;
  const dir = opts.dir === 'down' ? 1 : -1;
  ctx.save();
  ctx.strokeStyle = opts.color || alpha(C.brass, opts.alpha == null ? 0.68 : opts.alpha);
  ctx.lineWidth = opts.width || 1;
  for (let i = 0; i <= n; i++) {
    const tx = Math.round(x + (w * i) / n) + 0.5;
    const tl = i % 2 === 0 ? len : len * 0.55;
    ctx.beginPath();
    ctx.moveTo(tx, y);
    ctx.lineTo(tx, y + dir * tl);
    ctx.stroke();
  }
  ctx.restore();
}


export function rope(ctx, x1, y1, x2, y2, opts = {}) {
  const w = opts.width || TEXTURE.ropeWidth;
  const a = opts.alpha == null ? 0.9 : opts.alpha;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.shadow;
  ctx.lineWidth = w + 1.5;
  ctx.beginPath(); ctx.moveTo(x1, y1 + 1); ctx.lineTo(x2, y2 + 1); ctx.stroke();
  ctx.strokeStyle = opts.color || C.rope;
  ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  ctx.strokeStyle = alpha(C.ropeDim, 0.85);
  ctx.lineWidth = 1;
  const step = 7;
  const n = Math.floor(len / step);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const px = x1 + dx * t, py = y1 + dy * t;
    ctx.beginPath();
    ctx.moveTo(px - nx * w * 0.42 - dx / len * 1.8, py - ny * w * 0.42 - dy / len * 1.8);
    ctx.lineTo(px + nx * w * 0.42 + dx / len * 1.8, py + ny * w * 0.42 + dy / len * 1.8);
    ctx.stroke();
  }
  ctx.restore();
}


export function seal(ctx, cx, cy, size, text, opts = {}) {
  const s = Math.max(16, size || 32);
  const tone = opts.tone === 'outline' ? C.cinnabar : (opts.color || C.cinnabar);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((opts.rotate == null ? -0.035 : opts.rotate));
  ctx.globalAlpha *= opts.alpha == null ? 0.95 : opts.alpha;
  const r = { x: -s / 2, y: -s / 2, w: s, h: s };
  cutPath(ctx, r, s * 0.14);
  if (opts.tone === 'outline') {
    ctx.fillStyle = alpha(C.ink, 0.35);
    ctx.fill();
    ctx.strokeStyle = tone;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else {
    ctx.fillStyle = tone;
    ctx.fill();
    
    ctx.fillStyle = alpha(C.paper, 0.18);
    for (let i = 0; i < 4; i++) {
      const px = -s * 0.42 + hash(i * 3.17 + s) * s * 0.84;
      const py = -s * 0.42 + hash(i * 5.31 + s * 2) * s * 0.84;
      ctx.fillRect(px, py, 1.6, 1.6);
    }
  }
  const str = String(text || '');
  const chars = Array.from(str);
  const fsize = chars.length <= 1 ? s * 0.58 : chars.length <= 2 ? s * 0.38 : s * 0.30;
  ctx.fillStyle = opts.tone === 'outline' ? tone : (opts.ink || C.paper);
  ctx.font = `bold ${Math.round(fsize)}px ${FONT.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (chars.length <= 2) {
    
    chars.forEach((ch, i) => {
      const yy = chars.length === 1 ? 1 : (i === 0 ? -fsize * 0.52 : fsize * 0.52);
      ctx.fillText(ch, 0, yy + 1);
    });
  } else {
    ctx.fillText(str, 0, 1, s * 0.82);
  }
  ctx.restore();
}


export function glyph(ctx, name, cx, cy, size, color = C.bone, lw = STROKE.line) {
  const h = size / 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (name === 'anchor' || name === 'start') {
    ctx.beginPath(); ctx.arc(cx, cy - h * 0.62, h * 0.16, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.46); ctx.lineTo(cx, cy + h * 0.62); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - h * 0.34, cy - h * 0.20); ctx.lineTo(cx + h * 0.34, cy - h * 0.20); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - h * 0.58, cy + h * 0.18);
    ctx.quadraticCurveTo(cx - h * 0.48, cy + h * 0.64, cx, cy + h * 0.64);
    ctx.quadraticCurveTo(cx + h * 0.48, cy + h * 0.64, cx + h * 0.58, cy + h * 0.18);
    ctx.stroke();
  } else if (name === 'compass') {
    ctx.beginPath(); ctx.arc(cx, cy, h * 0.68, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - h * 0.46); ctx.lineTo(cx + h * 0.20, cy + h * 0.24);
    ctx.lineTo(cx, cy + h * 0.12); ctx.lineTo(cx - h * 0.20, cy + h * 0.24);
    ctx.closePath(); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * h * 0.82, cy + Math.sin(a) * h * 0.82);
      ctx.lineTo(cx + Math.cos(a) * h * 0.98, cy + Math.sin(a) * h * 0.98);
      ctx.stroke();
    }
  } else if (name === 'book' || name === 'codex') {
    ctx.beginPath();
    ctx.moveTo(cx - h * 0.78, cy - h * 0.52);
    ctx.quadraticCurveTo(cx - h * 0.22, cy - h * 0.72, cx, cy - h * 0.34);
    ctx.quadraticCurveTo(cx + h * 0.22, cy - h * 0.72, cx + h * 0.78, cy - h * 0.52);
    ctx.lineTo(cx + h * 0.78, cy + h * 0.48);
    ctx.quadraticCurveTo(cx + h * 0.22, cy + h * 0.28, cx, cy + h * 0.54);
    ctx.quadraticCurveTo(cx - h * 0.22, cy + h * 0.28, cx - h * 0.78, cy + h * 0.48);
    ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.34); ctx.lineTo(cx, cy + h * 0.54); ctx.stroke();
  } else if (name === 'harbor' || name === 'shipyard') {
    ctx.beginPath(); ctx.arc(cx, cy - h * 0.60, h * 0.15, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.44); ctx.lineTo(cx, cy + h * 0.60); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - h * 0.34, cy - h * 0.18); ctx.lineTo(cx + h * 0.34, cy - h * 0.18); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - h * 0.58, cy + h * 0.18);
    ctx.quadraticCurveTo(cx - h * 0.46, cy + h * 0.64, cx, cy + h * 0.64);
    ctx.quadraticCurveTo(cx + h * 0.46, cy + h * 0.64, cx + h * 0.58, cy + h * 0.18);
    ctx.stroke();
  } else if (name === 'today' || name === 'sun') {
    ctx.beginPath(); ctx.arc(cx, cy, h * 0.45, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * h * 0.64, cy + Math.sin(a) * h * 0.64);
      ctx.lineTo(cx + Math.cos(a) * h * 0.92, cy + Math.sin(a) * h * 0.92);
      ctx.stroke();
    }
  } else if (name === 'daily' || name === 'check') {
    ctx.beginPath(); ctx.arc(cx, cy, h * 0.68, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - h * 0.32, cy + h * 0.02);
    ctx.lineTo(cx - h * 0.06, cy + h * 0.28);
    ctx.lineTo(cx + h * 0.36, cy - h * 0.26);
    ctx.stroke();
  } else if (name === 'help') {
    ctx.beginPath(); ctx.arc(cx, cy, h * 0.68, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - h * 0.12, h * 0.20, Math.PI * 1.05, Math.PI * 2.35);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy + h * 0.08); ctx.lineTo(cx, cy + h * 0.26); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy + h * 0.44, h * 0.06, 0, Math.PI * 2); ctx.fill();
  } else if (name === 'settings') {
    ctx.beginPath(); ctx.arc(cx, cy, h * 0.30, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * h * 0.52, cy + Math.sin(a) * h * 0.52);
      ctx.lineTo(cx + Math.cos(a) * h * 0.84, cy + Math.sin(a) * h * 0.84);
      ctx.stroke();
    }
  } else if (name === 'lobby' || name === 'link') {
    ctx.beginPath(); ctx.arc(cx - h * 0.46, cy + h * 0.32, h * 0.26, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + h * 0.46, cy - h * 0.32, h * 0.26, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - h * 0.24, cy + h * 0.16); ctx.lineTo(cx + h * 0.24, cy - h * 0.16); ctx.stroke();
  } else if (name === 'relic') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - h * 0.72); ctx.lineTo(cx + h * 0.56, cy);
    ctx.lineTo(cx, cy + h * 0.72); ctx.lineTo(cx - h * 0.56, cy);
    ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, h * 0.16, 0, Math.PI * 2); ctx.stroke();
  } else if (name === 'close') {
    ctx.beginPath();
    ctx.moveTo(cx - h * 0.46, cy - h * 0.46); ctx.lineTo(cx + h * 0.46, cy + h * 0.46);
    ctx.moveTo(cx + h * 0.46, cy - h * 0.46); ctx.lineTo(cx - h * 0.46, cy + h * 0.46);
    ctx.stroke();
  } else if (name === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(cx - h * 0.55, cy); ctx.lineTo(cx + h * 0.42, cy);
    ctx.moveTo(cx + h * 0.10, cy - h * 0.38); ctx.lineTo(cx + h * 0.46, cy); ctx.lineTo(cx + h * 0.10, cy + h * 0.38);
    ctx.stroke();
  } else if (name === 'kit' || name === 'grid') {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      ctx.strokeRect(cx - h * 0.62 + i * h * 0.72, cy - h * 0.62 + j * h * 0.72, h * 0.52, h * 0.52);
    }
  }
  ctx.restore();
}


export function InkCard(ctx, r, opts = {}) {
  const b = rectOf(r);
  const oy = opts.pressed ? 1 : 0;
  const x = b.x, y = b.y + oy, w = b.w, h = b.h;
  const paper = opts.tone === 'paper';
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  // 长夜灯下：无切角 / 无描边框 / 无铆钉 —— 只有一层深潭雾面 + 一道暖色灯线
  const fill = opts.fill || (opts.active ? alpha(C.tide, 0.92) : alpha(C.ink2, 0.9));
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, paper ? 'rgba(34,48,62,0.20)' : 'rgba(24,44,60,0.16)');
  g.addColorStop(0.45, 'rgba(4,10,16,0)');
  g.addColorStop(1, 'rgba(2,6,10,0.60)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  const tg = ctx.createLinearGradient(x, 0, x + w, 0);
  tg.addColorStop(0, 'rgba(228,178,110,0)');
  tg.addColorStop(0.5, opts.active ? 'rgba(240,195,131,0.85)' : 'rgba(228,178,110,0.5)');
  tg.addColorStop(1, 'rgba(228,178,110,0)');
  ctx.fillStyle = tg;
  ctx.fillRect(x, y, w, 1);
  ctx.fillStyle = 'rgba(1,5,9,0.55)';
  ctx.fillRect(x, y + h - 1, w, 1);
  if (opts.active) {
    ctx.fillStyle = alpha(C.cinnabar, 0.92);
    ctx.fillRect(x, y, 2, h);
  }
  ctx.restore();
}
export function PaperCard(ctx, r, opts = {}) {
  InkCard(ctx, Object.assign({}, opts, { tone: 'paper' }));
}
export function Panel(ctx, r, opts = {}) {
  if (opts.tone === 'paper') PaperCard(ctx, r, opts);
  else InkCard(ctx, r, opts);
}

const btnBase = (opts) => {
  const state = opts.disabled ? 'disabled' : opts.state || (opts.pressed ? 'pressed' : (opts.focused ? 'focused' : 'default'));
  return state;
};


export function PrimaryButton(ctx, r, opts = {}) {
  const b = rectOf(r);
  const state = btnBase(opts);
  const pressed = state === 'pressed';
  const disabled = state === 'disabled';
  const focused = state === 'focused';
  const x = b.x, y = b.y, w = b.w, h = b.h;
  const dy = pressed ? 1 : 0;
  const label = String(opts.label || '');
  const hasSub = !!opts.sub && h >= 54;
  const base = opts.labelSize || Math.max(15, Math.min(22, h * 0.3));
  const size = Math.max(16, base * 1.24);
  const ink = disabled ? alpha(C.boneFaint, 0.6) : pressed ? C.brassHi : C.bone;
  const warm = disabled ? alpha(C.brassDim, 0.6) : pressed ? C.brassHi : C.brass;
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  if (focused) {
    ctx.fillStyle = 'rgba(228,178,110,0.10)';
    ctx.fillRect(x, y, w, h);
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `${size}px ${FONT.display}`;
  const track = size * 0.07;
  let tw = 0;
  for (const ch of Array.from(label)) tw += ctx.measureText(ch).width + track;
  tw = Math.max(0, tw - track);
  const iconName = opts.icon;
  const iconSize = opts.iconSize || Math.min(24, h * 0.38);
  const arrow = !iconName && opts.arrow !== false;
  const arrowW = arrow ? size * 0.9 : 0;
  const total = (iconName ? iconSize + 12 : 0) + tw + (arrow ? 12 + arrowW : 0);
  let sx = x + (w - total) / 2;
  const cy = y + h / 2 + dy - (hasSub ? 6 : 0);
  if (iconName) {
    glyph(ctx, iconName, sx + iconSize / 2, cy, iconSize, warm, 1.7);
    sx += iconSize + 12;
  }
  ctx.fillStyle = ink;
  if (pressed) { ctx.shadowColor = 'rgba(255,180,100,0.45)'; ctx.shadowBlur = size * 0.45; }
  const tx0 = sx;
  for (const ch of Array.from(label)) {
    ctx.fillText(ch, Math.round(sx), Math.round(cy + 1));
    sx += ctx.measureText(ch).width + track;
  }
  ctx.shadowBlur = 0;
  if (pressed || focused) {
    ctx.fillStyle = alpha(C.brassHi, 0.85);
    ctx.fillRect(Math.round(tx0), Math.round(cy + size * 0.62), Math.round(tw), 1);
  }
  if (arrow) {
    const ax0 = Math.round(sx + 6), ay = Math.round(cy + 1);
    const al = Math.round(size * 0.82);
    ctx.strokeStyle = warm;
    ctx.lineWidth = Math.max(1.5, size * 0.055);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(ax0, ay); ctx.lineTo(ax0 + al, ay);
    ctx.moveTo(ax0 + al - al * 0.36, ay - al * 0.3); ctx.lineTo(ax0 + al, ay);
    ctx.lineTo(ax0 + al - al * 0.36, ay + al * 0.3);
    ctx.stroke();
  }
  if (hasSub) {
    ctx.font = `${Math.max(10, Math.min(12, h * 0.16))}px ${FONT.body}`;
    ctx.fillStyle = alpha(C.boneDim, 0.72);
    ctx.textAlign = 'center';
    ctx.fillText(String(opts.sub), Math.round(x + w / 2), Math.round(cy + size * 0.62 + 14), Math.max(20, w - 24));
  }
  ctx.restore();
  return { state, rect: { x: b.x, y: b.y, w, h } };
}
export function SecondaryButton(ctx, r, opts = {}) {
  const b = rectOf(r);
  const state = btnBase(opts);
  const pressed = state === 'pressed';
  const disabled = state === 'disabled';
  const focused = state === 'focused';
  const x = b.x, y = b.y + (pressed ? 1 : 0), w = b.w, h = b.h;
  const size = Math.max(12, (opts.size || Math.max(11, Math.min(14, h * 0.36))) * 1.12);
  const label = String(opts.label || '');
  const ink = disabled ? alpha(C.boneFaint, 0.55) : (pressed || focused) ? C.brassHi : alpha(C.bone, 0.9);
  const iconSize = opts.iconSize || Math.min(20, h * 0.46);
  const hasIcon = !!opts.icon;
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  ctx.font = `${size}px ${FONT.body}`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const track = size * 0.12;
  let tw = 0;
  for (const ch of Array.from(label)) tw += ctx.measureText(ch).width + track;
  tw = Math.max(0, tw - track);
  const total = (hasIcon ? iconSize + 8 : 0) + tw + (opts.arrow ? 16 : 0);
  let sx = x + (w - total) / 2;
  const cy = y + h / 2 + 0.5;
  if (hasIcon) {
    glyph(ctx, opts.icon, sx + iconSize / 2, cy, iconSize, (pressed || focused) ? C.brassHi : C.brass, 1.5);
    sx += iconSize + 8;
  }
  ctx.fillStyle = ink;
  const tx0 = sx;
  for (const ch of Array.from(label)) {
    ctx.fillText(ch, Math.round(sx), Math.round(cy + 1));
    sx += ctx.measureText(ch).width + track;
  }
  if (opts.arrow) {
    const ax = sx + 4, ay = cy + 1;
    ctx.strokeStyle = disabled ? alpha(C.boneFaint, 0.4) : C.brass;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ax, ay - 4); ctx.lineTo(ax + 4, ay); ctx.lineTo(ax, ay + 4);
    ctx.stroke();
  }
  ctx.fillStyle = (pressed || focused) ? alpha(C.brassHi, 0.85) : alpha(C.brass, 0.24);
  ctx.fillRect(Math.round(tx0), Math.round(cy + size * 0.72), Math.round(tw), 1);
  ctx.restore();
  return { state, rect: { x: b.x, y: b.y, w: b.w, h: b.h } };
}
export function IconButton(ctx, r, opts = {}) {
  const b = rectOf(r);
  const state = btnBase(opts);
  const pressed = state === 'pressed';
  const disabled = state === 'disabled';
  const focused = state === 'focused';
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2 + (pressed ? 1 : 0);
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  const ink = disabled ? alpha(C.boneFaint, 0.45) : (pressed || focused) ? C.brassHi : alpha(C.bone, 0.88);
  const rad = Math.min(b.w, b.h) / 2;
  glyph(ctx, opts.icon || 'compass', cx, cy, opts.iconSize || rad * 1.1, ink, 1.5);
  if (focused) {
    ctx.fillStyle = alpha(C.brassHi, 0.8);
    ctx.fillRect(Math.round(cx - rad * 0.5), Math.round(cy + rad * 0.85), Math.round(rad), 1);
  }
  if (opts.badge) {
    ctx.fillStyle = C.cinnabar;
    ctx.beginPath(); ctx.arc(cx + rad * 0.62, cy - rad * 0.62, Math.max(4, rad * 0.22), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.bone;
    ctx.font = `600 ${Math.max(8, rad * 0.26)}px ${FONT.data}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.badge), cx + rad * 0.62, cy - rad * 0.62 + 0.5);
  }
  ctx.restore();
  return { state, rect: { x: b.x, y: b.y, w: b.w, h: b.h } };
}
export function Tabs(ctx, r, items = [], active = 0, opts = {}) {
  const b = rectOf(r);
  const n = Math.max(1, items.length);
  const tabW = b.w / n;
  ctx.save();
  const lg = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
  lg.addColorStop(0, 'rgba(228,178,110,0.04)');
  lg.addColorStop(0.5, 'rgba(228,178,110,0.30)');
  lg.addColorStop(1, 'rgba(228,178,110,0.04)');
  ctx.fillStyle = lg;
  ctx.fillRect(b.x, b.y + b.h - 1, b.w, 1);
  items.forEach((it, i) => {
    const label = typeof it === 'string' ? it : it.label;
    const x = b.x + i * tabW;
    const on = i === active;
    ctx.fillStyle = on ? C.bone : alpha(C.boneDim, 0.68);
    ctx.font = `${opts.size || TYPE.body}px ${on ? FONT.display : FONT.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(label), Math.round(x + tabW / 2), Math.round(b.y + b.h / 2), tabW - 12);
    if (on) {
      ctx.fillStyle = C.brassHi;
      ctx.fillRect(Math.round(x + Math.max(10, tabW * 0.22)), b.y + b.h - 2, Math.max(8, tabW - Math.max(20, tabW * 0.44)), 1.5);
    }
    if (it && it.badge) {
      ctx.fillStyle = C.cinnabar;
      ctx.beginPath(); ctx.arc(x + tabW / 2 + ctx.measureText(String(label)).width / 2 + 8, b.y + b.h / 2 - 6, 3, 0, Math.PI * 2); ctx.fill();
    }
  });
  ctx.restore();
}
export function Bar(ctx, r, opts = {}) {
  const b = rectOf(r);
  const k = clamp(Number(opts.value) || 0, 0, 1);
  const danger = !!opts.danger;
  const fill = opts.fill || (danger ? C.cinnabar : C.wave);
  const h = b.h;
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  ctx.fillStyle = alpha(C.inkWash, 0.78);
  ctx.fillRect(b.x, b.y, b.w, h);
  if (k > 0) {
    const fw = Math.max(1, b.w * k);
    const hex = typeof fill === 'string' && fill.charAt(0) === '#';
    if (hex && !opts.flatFill) {
      const gr = ctx.createLinearGradient(b.x, 0, b.x + fw, 0);
      gr.addColorStop(0, alpha(fill, 0.5));
      gr.addColorStop(1, fill);
      ctx.fillStyle = gr;
    } else ctx.fillStyle = fill;
    ctx.fillRect(b.x, b.y, fw, h);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(b.x, b.y, fw, 1);
  }
  ctx.fillStyle = alpha(C.brass, 0.34);
  ctx.fillRect(b.x, b.y + h, b.w, 1);
  if (opts.ticks) {
    const n = Math.max(2, opts.ticks | 0);
    ctx.strokeStyle = alpha(C.brass, 0.5);
    ctx.lineWidth = 1;
    for (let i = 1; i < n; i++) {
      const tx = Math.round(b.x + (b.w * i) / n) + 0.5;
      const tl = i % 2 === 0 ? h * 0.55 : h * 0.34;
      ctx.beginPath();
      ctx.moveTo(tx, b.y + h - tl);
      ctx.lineTo(tx, b.y + h);
      ctx.stroke();
    }
  }
  if (opts.label) {
    ctx.font = `600 ${opts.labelSize || TYPE.caption}px ${FONT.body}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.bone;
    ctx.fillText(String(opts.label), b.x, b.y - 10);
  }
  if (opts.valueText) {
    ctx.font = `600 ${opts.valueSize || TYPE.caption}px ${FONT.data}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.bone;
    ctx.fillText(String(opts.valueText), b.x + b.w, b.y - 10);
  }
  ctx.restore();
}
export function Tooltip(ctx, anchor, text, opts = {}) {
  const a = rectOf(anchor);
  const dark = opts.tone === 'dark';
  const padX = 12, padY = 8;
  const maxW = opts.maxW || 240;
  ctx.save();
  ctx.font = `${opts.size || TYPE.small}px ${FONT.body}`;
  const lines = [];
  let cur = '';
  for (const ch of Array.from(String(text || ''))) {
    if (ctx.measureText(cur + ch).width > maxW - padX * 2 && cur) { lines.push(cur); cur = ch; } else cur += ch;
  }
  if (cur) lines.push(cur);
  const lh = (opts.size || TYPE.small) + 5;
  let tw = 0;
  for (const l of lines) tw = Math.max(tw, ctx.measureText(l).width);
  const w = Math.min(maxW, Math.ceil(tw) + padX * 2);
  const h = lines.length * lh + padY * 2;
  let x = a.x + a.w / 2 - w / 2;
  x = clamp(x, 8, (opts.w || 10000) - w - 8);
  let y = opts.place === 'below' ? a.y + a.h + 10 : a.y - h - 10;
  if (y < 8) y = a.y + a.h + 10;
  const r = { x, y, w, h };
  if (dark) InkCard(ctx, r, { cut: 6, shadow: false, nails: false });
  else PaperCard(ctx, r, { cut: 6, shadow: true, grainLines: 3, stains: 0 });
  ctx.fillStyle = dark ? C.bone : C.paperInk;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `${opts.size || TYPE.small}px ${FONT.body}`;
  lines.forEach((l, i) => ctx.fillText(l, Math.round(x + padX), Math.round(y + padY + (opts.size || TYPE.small) + i * lh - 2)));
  ctx.restore();
  return r;
}


export function Modal(ctx, w, h, opts = {}) {
  const scrim = opts.scrim == null ? 0.93 : opts.scrim;
  ctx.save();
  ctx.fillStyle = alpha(C.inkWash, scrim);
  ctx.fillRect(0, 0, w, h);
  
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, alpha(C.ink, 0));
  g.addColorStop(1, alpha(C.inkWash, 0.72));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  let p = opts.rect;
  if (!p) {
    const pw = Math.min(opts.maxW || (w < 560 ? w - 24 : 920), w - 24);
    const ph = Math.min(opts.maxH || (h < 560 ? h - 24 : 620), h - 24);
    p = { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
  }
  Panel(ctx, p, { tone: opts.tone || 'paper', nails: opts.nails !== false, innerLine: true, cut: opts.cut == null ? RADIUS.cutLg : opts.cut });
  if (opts.title) {
    const dark = opts.tone !== 'paper';
    const pad = opts.pad || (w < 560 ? 20 : 32);
    ctx.fillStyle = dark ? C.bone : C.paperInk;
    ctx.font = `bold ${opts.titleSize || 26}px ${FONT.display}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(opts.title), p.x + pad, p.y + pad + (opts.titleSize || 26));
    if (opts.subtitle) {
      ctx.fillStyle = dark ? C.boneDim : C.paperInkSoft;
      ctx.font = `${TYPE.small}px ${FONT.body}`;
      ctx.fillText(String(opts.subtitle), p.x + pad, p.y + pad + (opts.titleSize || 26) + 19);
    }
  }
  if (opts.close) IconButton(ctx, opts.close, { icon: 'close', tone: opts.tone === 'paper' ? 'paper' : 'dark', iconSize: 16 });
  ctx.restore();
  return p;
}


export function Toast(ctx, w, h, text, opts = {}) {
  const size = opts.size || TYPE.body;
  ctx.save();
  ctx.font = `${size}px ${FONT.body}`;
  const tw = Math.ceil(ctx.measureText(String(text || '')).width);
  const bw = Math.min(w - 32, Math.max(120, tw + 28));
  const bh = opts.h || 36;
  const x = (w - bw) / 2;
  const y = opts.top != null ? opts.top : (opts.bottom != null ? h - opts.bottom - bh : h - bh - 24);
  ctx.globalAlpha *= opts.alpha == null ? 1 : opts.alpha;
  // 长夜灯下 · 无框提示：一条短灯线 + 居中文字（可带朱印）
  ctx.fillStyle = alpha(C.brass, 0.75);
  ctx.fillRect(Math.round(w / 2) - 14, Math.round(y + 2), 28, 1);
  if (opts.seal) {
    seal(ctx, x + 14, y + bh / 2 + 7, 18, opts.seal, { alpha: 0.92 });
    ctx.fillStyle = opts.color || C.bone;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(String(text || ''), Math.round(x + 32), Math.round(y + bh / 2 + 8), Math.max(20, bw - 36));
  } else {
    ctx.fillStyle = opts.color || C.bone;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6;
    ctx.fillText(String(text || ''), Math.round(w / 2), Math.round(y + bh / 2 + 7), Math.max(20, bw - 8));
  }
  ctx.restore();
  return { x, y, w: bw, h: bh };
}
export function IconBadge(ctx, r, opts = {}) {
  const b = rectOf(r);
  const active = !!opts.active;
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  ctx.fillStyle = active ? alpha(C.tide, 0.72) : alpha(C.ink2, 0.62);
  ctx.fillRect(b.x, b.y, b.w, b.h);
  if (active) {
    ctx.fillStyle = alpha(C.brassHi, 0.85);
    ctx.fillRect(b.x, b.y + b.h - 1, b.w, 1);
  }
  const color = opts.color || (active ? C.bone : alpha(C.bone, 0.86));
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  if (typeof opts.draw === 'function') {
    opts.draw(ctx, cx, cy, Math.min(b.w, b.h) * 0.72, color);
  } else if (opts.icon && opts.renderIcon) {
    opts.renderIcon(ctx, opts.icon, cx, cy, opts.iconSize || Math.min(b.w, b.h) * 0.7, color);
  } else if (opts.icon) {
    glyph(ctx, opts.icon, cx, cy, (opts.iconSize || Math.min(b.w, b.h)) * 0.66, color, 1.5);
  }
  if (opts.level) {
    const lr = opts.levelR || Math.max(8, b.w * 0.22);
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.arc(b.x + b.w - lr + 1, b.y + b.h - lr + 1, lr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = alpha(C.brass, 0.8);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = C.bone;
    ctx.font = `600 ${Math.max(8, lr * 0.95)}px ${FONT.data}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.level), b.x + b.w - lr + 1, b.y + b.h - lr + 1.5);
  }
  if (opts.stamp) seal(ctx, b.x + b.w - 10, b.y + 10, 18, opts.stamp, { alpha: 0.95 });
  ctx.restore();
}
export function ListRow(ctx, r, opts = {}) {
  const b = rectOf(r);
  const state = opts.disabled ? 'disabled' : (opts.locked ? 'locked' : (opts.pressed ? 'pressed' : 'default'));
  const pressed = state === 'pressed';
  const disabled = state === 'disabled' || state === 'locked';
  const y = b.y + (pressed ? 1 : 0);
  const ink = disabled ? alpha(C.boneFaint, 0.5) : (opts.active || pressed) ? C.brassHi : alpha(C.bone, 0.94);
  const sub = disabled ? alpha(C.boneFaint, 0.55) : alpha(C.boneDim, 0.72);
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  // 无卡片：行 = 文字 + 一条渐隐的暖色细线
  if (opts.active || pressed) {
    ctx.fillStyle = alpha(C.brass, opts.active ? 0.10 : 0.06);
    ctx.fillRect(b.x, y, b.w, b.h);
    ctx.fillStyle = C.cinnabar;
    ctx.fillRect(b.x, y + 3, 2, b.h - 6);
  }
  const lg = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
  lg.addColorStop(0, alpha(C.brass, opts.active ? 0.42 : 0.22));
  lg.addColorStop(0.7, alpha(C.brass, opts.active ? 0.22 : 0.10));
  lg.addColorStop(1, alpha(C.brass, 0));
  ctx.fillStyle = lg;
  ctx.fillRect(b.x, y + b.h - 1, b.w, 1);
  let tx = b.x + (opts.pad == null ? 10 : opts.pad);
  const cy = y + b.h / 2;
  if (opts.icon) {
    const is = Math.min(20, b.h * 0.46);
    glyph(ctx, opts.icon, tx + is / 2, cy, is, disabled ? sub : C.brass, 1.4);
    tx += is + 10;
  }
  const size = opts.size || Math.max(12, Math.min(16, b.h * 0.36));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  ctx.font = `${size}px ${FONT.display}`;
  const arrowW = opts.arrow === false ? 0 : 18;
  ctx.fillText(String(opts.label || ''), Math.round(tx), Math.round(cy + 1), Math.max(20, b.x + b.w - tx - arrowW - 8));
  if (opts.note) {
    ctx.font = `${Math.max(10, size - 4)}px ${FONT.body}`;
    ctx.fillStyle = sub;
    ctx.textAlign = 'right';
    ctx.fillText(String(opts.note), Math.round(b.x + b.w - (arrowW ? 22 : 8)), Math.round(cy + 1), Math.max(20, b.w * 0.46));
  }
  if (arrowW) {
    const ax = b.x + b.w - 10, ay = cy;
    ctx.strokeStyle = disabled ? sub : alpha(C.brass, 0.8);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ax - 4, ay - 4); ctx.lineTo(ax, ay); ctx.lineTo(ax - 4, ay + 4);
    ctx.stroke();
  }
  if (state === 'locked') {
    ctx.fillStyle = sub;
    ctx.textAlign = 'right';
    ctx.font = `10px ${FONT.body}`;
    ctx.fillText('未解锁', Math.round(b.x + b.w - 26), Math.round(cy + 1));
  }
  ctx.restore();
  return { state, rect: { x: b.x, y: b.y, w: b.w, h: b.h } };
}
export function safeRect(w, h, safe = {}, pad = 0) {
  const l = Math.max(0, safe.left || 0) + pad;
  const t = Math.max(0, safe.top || 0) + pad;
  const r = Math.max(0, safe.right || 0) + pad;
  const b = Math.max(0, safe.bottom || 0) + pad;
  return { x: l, y: t, w: Math.max(0, w - l - r), h: Math.max(0, h - t - b) };
}

export function withSafeArea(ctx, safe, fn) {
  const s = safe || {};
  ctx.save();
  ctx.translate(Math.max(0, s.left || 0), Math.max(0, s.top || 0));
  try { return fn({ left: Math.max(0, s.left || 0), top: Math.max(0, s.top || 0), right: Math.max(0, s.right || 0), bottom: Math.max(0, s.bottom || 0) }); }
  finally { ctx.restore(); }
}

export const COMPONENTS = Object.freeze({
  PrimaryButton, SecondaryButton, IconButton, Panel, PaperCard, InkCard, Tabs, Bar,
  Tooltip, Modal, Toast, IconBadge, SafeArea: safeRect, withSafeArea,
});
