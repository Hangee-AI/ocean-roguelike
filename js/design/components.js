// 「墨海手记」组件库（Canvas 2D）
// 所有组件只读 tokens.js；支持默认/按下/禁用/聚焦四态，命中区与绘制同源，触控 ≥44px。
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

// 旧纸纤维纹理：确定性、低对比，只画在裁切后的纸面内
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
  // 两三处墨渍/水痕：手记纸的呼吸感，不抢正文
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

// 黄铜扣/铆钉：左上受光的一颗小铜钉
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

// 细黄铜刻度线（甲板仪表）：从 x0..x1 均分，长短交替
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

// 绳索：两股绞线的简化横绳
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

// 朱砂印章：方印 + 手刻缺口 + 白文/朱文两种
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
    // 印泥斑驳：低对比缺色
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
    // 竖排：上字下字（印章更像样）
    chars.forEach((ch, i) => {
      const yy = chars.length === 1 ? 1 : (i === 0 ? -fsize * 0.52 : fsize * 0.52);
      ctx.fillText(ch, 0, yy + 1);
    });
  } else {
    ctx.fillText(str, 0, 1, s * 0.82);
  }
  ctx.restore();
}

// 手绘箭头图标（菜单/组件通用）：统一线宽、圆角端点、木刻感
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

// 墨海卡（局内/弹层）：深墨底 + 黄铜细边 + 角钉，不用深绿半透明
export function InkCard(ctx, r, opts = {}) {
  const b = rectOf(r);
  const oy = opts.pressed ? 1 : 0;
  const x = b.x, y = b.y + oy, w = b.w, h = b.h;
  const cut = opts.cut == null ? RADIUS.cut : opts.cut;
  const fill = opts.fill || (opts.active ? C.tide : C.ink2);
  const line = opts.stroke || (opts.active ? alpha(C.brassHi, 0.92) : alpha(C.brass, opts.borderAlpha == null ? 0.52 : opts.borderAlpha));
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  if (opts.shadow !== false) {
    cutPath(ctx, { x, y: y + SHADOW.offsetY, w, h }, cut, opts.cutOpts || {});
    ctx.fillStyle = opts.pressed ? alpha(C.shadow, 0.30) : SHADOW.color;
    ctx.fill();
  }
  cutPath(ctx, { x, y, w, h }, cut, opts.cutOpts || {});
  ctx.fillStyle = fill;
  ctx.fill();
  // 左上受光 / 右下压暗：单主光
  ctx.save();
  cutPath(ctx, { x, y, w, h }, cut, opts.cutOpts || {});
  ctx.clip();
  ctx.fillStyle = alpha(C.bone, 0.06);
  ctx.fillRect(x, y, w, 1.5);
  ctx.fillStyle = alpha(C.shadow, 0.34);
  ctx.fillRect(x, y + h - 1.5, w, 1.5);
  // 甲板木纹/刻度感：极淡横向纹
  if (opts.grain !== false) {
    for (let i = 0; i < 4; i++) {
      const gy = y + hash(x * 0.021 + i * 4.7 + h * 0.013) * h;
      ctx.fillStyle = alpha(C.bone, i % 2 ? 0.025 : 0.038);
      ctx.fillRect(x + 4, gy, Math.max(0, w - 8), 1);
    }
  }
  ctx.restore();
  cutPath(ctx, { x: x + 0.5, y: y + 0.5, w: w - 1, h: h - 1 }, Math.max(0, cut - 0.5), opts.cutOpts || {});
  ctx.strokeStyle = line;
  ctx.lineWidth = opts.lineWidth || STROKE.line;
  ctx.stroke();
  // 内描线：只做一层，避免层级超过两级
  if (opts.innerLine) {
    cutPath(ctx, { x: x + 4, y: y + 4, w: w - 8, h: h - 8 }, Math.max(0, cut - 3), opts.cutOpts || {});
    ctx.strokeStyle = alpha(C.brass, 0.20);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (opts.nails !== false && opts.nails !== undefined) {
    const nr = opts.nailR || TEXTURE.nailRadius;
    const inset = Math.min(9, Math.max(5, Math.min(w, h) * 0.12));
    brassNail(ctx, x + inset, y + inset, nr, { alpha: 0.92 });
    brassNail(ctx, x + w - inset, y + h - inset, nr, { alpha: 0.92 });
  }
  if (opts.active) {
    ctx.fillStyle = C.brass;
    ctx.fillRect(x + 1.5, y + Math.min(10, h * 0.22), 2.5, Math.max(0, h - Math.min(20, h * 0.44)));
  }
  if (opts.ticks) brassTicks(ctx, x + 8, y + h - 4, w - 16, opts.ticks, { dir: 'up', alpha: 0.34, len: 3 });
  ctx.restore();
}

// 旧纸卡（局外/三选）：骨白纸面 + 墨字 + 黄铜扣 + 朱砂印
export function PaperCard(ctx, r, opts = {}) {
  const b = rectOf(r);
  const oy = opts.pressed ? 1 : 0;
  const x = b.x, y = b.y + oy, w = b.w, h = b.h;
  const cut = opts.cut == null ? RADIUS.cut : opts.cut;
  const fill = opts.fill || (opts.active ? C.paperHi : C.paper);
  const line = opts.stroke || (opts.active ? C.cinnabar : alpha(C.paperShadow, 0.95));
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  if (opts.shadow !== false) {
    cutPath(ctx, { x, y: y + SHADOW.offsetY, w, h }, cut, opts.cutOpts || {});
    ctx.fillStyle = opts.pressed ? alpha(C.shadow, 0.30) : SHADOW.color;
    ctx.fill();
  }
  cutPath(ctx, { x, y, w, h }, cut, opts.cutOpts || {});
  ctx.fillStyle = fill;
  ctx.fill();
  // 纸张受光：上缘亮、下缘暗
  ctx.save();
  cutPath(ctx, { x, y, w, h }, cut, opts.cutOpts || {});
  ctx.clip();
  ctx.fillStyle = alpha(C.paperHi, 0.75);
  ctx.fillRect(x, y, w, 1.5);
  ctx.fillStyle = alpha(C.paperShadow, 0.34);
  ctx.fillRect(x, y + h - 1.5, w, 1.5);
  if (opts.grain !== false) paperGrain(ctx, { x, y, w, h }, { clip: false, lines: opts.grainLines == null ? 8 : opts.grainLines, stains: opts.stains == null ? 2 : opts.stains });
  ctx.restore();
  cutPath(ctx, { x: x + 0.5, y: y + 0.5, w: w - 1, h: h - 1 }, Math.max(0, cut - 0.5), opts.cutOpts || {});
  ctx.strokeStyle = line;
  ctx.lineWidth = opts.lineWidth || STROKE.line;
  ctx.stroke();
  if (opts.innerLine) {
    cutPath(ctx, { x: x + 4, y: y + 4, w: w - 8, h: h - 8 }, Math.max(0, cut - 3), opts.cutOpts || {});
    ctx.strokeStyle = alpha(C.paperShadow, 0.55);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (opts.nails) {
    const nr = opts.nailR || TEXTURE.nailRadius;
    const inset = Math.min(10, Math.max(5, Math.min(w, h) * 0.12));
    brassNail(ctx, x + inset, y + inset, nr);
    brassNail(ctx, x + w - inset, y + inset, nr);
    brassNail(ctx, x + inset, y + h - inset, nr);
    brassNail(ctx, x + w - inset, y + h - inset, nr);
  }
  if (opts.active) {
    ctx.fillStyle = C.cinnabar;
    ctx.fillRect(x + 1.5, y + Math.min(10, h * 0.22), 2.5, Math.max(0, h - Math.min(20, h * 0.44)));
  }
  ctx.restore();
}

export function Panel(ctx, r, opts = {}) {
  if (opts.tone === 'paper') PaperCard(ctx, r, opts);
  else InkCard(ctx, r, opts);
}

const btnBase = (opts) => {
  const state = opts.disabled ? 'disabled' : opts.state || (opts.pressed ? 'pressed' : (opts.focused ? 'focused' : 'default'));
  return state;
};

// 主按钮：黄铜底 + 墨字 + 切角；一屏只出现一个
export function PrimaryButton(ctx, r, opts = {}) {
  const b = rectOf(r);
  const state = btnBase(opts);
  const pressed = state === 'pressed';
  const disabled = state === 'disabled';
  const focused = state === 'focused';
  const oy = pressed ? 2 : 0;
  const x = b.x, y = b.y + oy, w = b.w, h = b.h;
  const cut = opts.cut == null ? RADIUS.cut : opts.cut;
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  if (focused) {
    cutPath(ctx, { x: x - 3, y: y - 3, w: w + 6, h: h + 6 }, cut + 2);
    ctx.strokeStyle = C.bone;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (!pressed && !disabled) {
    cutPath(ctx, { x, y: y + SHADOW.offsetY, w, h }, cut);
    ctx.fillStyle = SHADOW.color;
    ctx.fill();
  }
  const fill = disabled ? C.tideDim : pressed ? C.brassDim : C.brass;
  cutPath(ctx, { x, y, w, h }, cut);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  cutPath(ctx, { x, y, w, h }, cut);
  ctx.clip();
  // 顶部受光 + 底部压暗
  ctx.fillStyle = disabled ? alpha(C.bone, 0.06) : alpha(C.brassHi, pressed ? 0.35 : 0.72);
  ctx.fillRect(x, y, w, Math.max(2, h * 0.34));
  ctx.fillStyle = alpha(C.brassDeep, pressed ? 0.26 : 0.16);
  ctx.fillRect(x, y + h * 0.62, w, h * 0.38);
  // 刻线：黄铜牌边
  ctx.strokeStyle = alpha(C.brassDeep, 0.45);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 5.5); ctx.lineTo(x + w - 8, y + 5.5);
  ctx.moveTo(x + 8, y + h - 5.5); ctx.lineTo(x + w - 8, y + h - 5.5);
  ctx.stroke();
  ctx.restore();
  cutPath(ctx, { x: x + 0.5, y: y + 0.5, w: w - 1, h: h - 1 }, Math.max(0, cut - 0.5));
  ctx.strokeStyle = disabled ? alpha(C.brassDim, 0.65) : alpha(C.brassHi, 0.85);
  ctx.lineWidth = STROKE.line;
  ctx.stroke();
  if (opts.nails !== false) {
    const nr = Math.min(2.4, Math.max(1.8, h * 0.045));
    brassNail(ctx, x + 11, y + h / 2, nr, { alpha: disabled ? 0.4 : 0.9, slot: true });
    brassNail(ctx, x + w - 11, y + h / 2, nr, { alpha: disabled ? 0.4 : 0.9, slot: true });
  }
  const ink = disabled ? alpha(C.boneFaint, 0.85) : C.ink;
  const labelSize = opts.labelSize || Math.max(15, Math.min(22, h * 0.3));
  const hasSub = !!opts.sub && h >= 54;
  const iconName = opts.icon;
  const iconSize = opts.iconSize || Math.min(26, h * 0.42);
  const iconX = x + (opts.compact ? 24 : Math.min(40, h * 0.52));
  if (iconName) glyph(ctx, iconName, iconX, y + h / 2, iconSize, ink, 1.8);
  const tx = iconName ? x + (opts.compact ? 40 : Math.min(66, h * 0.82)) : x + w / 2;
  const align = iconName ? 'left' : 'center';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${labelSize}px ${FONT.display}`;
  ctx.fillStyle = ink;
  const avail = iconName ? w - (tx - x) - 28 : w - 36;
  const ty = hasSub ? y + h / 2 - 7 : y + h / 2 + 1;
  ctx.fillText(String(opts.label || ''), Math.round(tx), Math.round(ty), Math.max(20, avail));
  if (hasSub) {
    ctx.font = `${Math.max(9, Math.min(11, h * 0.16))}px ${FONT.body}`;
    ctx.fillStyle = alpha(C.ink, 0.72);
    ctx.fillText(String(opts.sub), Math.round(tx + 1), Math.round(y + h / 2 + labelSize * 0.62), Math.max(20, avail));
  }
  if (!iconName && opts.arrow !== false) {
    const ax = x + w - 20, ay = y + h / 2;
    ctx.strokeStyle = alpha(C.ink, 0.82);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(ax - 5, ay - 5); ctx.lineTo(ax + 1, ay); ctx.lineTo(ax - 5, ay + 5);
    ctx.stroke();
  }
  ctx.restore();
  return { state, rect: { x: b.x, y: b.y, w, h } };
}

// 次级按钮：纸面/深墨两种语境，描边为主、绝不与主按钮抢黄铜实底
export function SecondaryButton(ctx, r, opts = {}) {
  const b = rectOf(r);
  const state = btnBase(opts);
  const pressed = state === 'pressed';
  const disabled = state === 'disabled';
  const focused = state === 'focused';
  const dark = opts.tone !== 'paper';
  const oy = pressed ? 1 : 0;
  const x = b.x, y = b.y + oy, w = b.w, h = b.h;
  const cut = opts.cut == null ? RADIUS.cutSm + 2 : opts.cut;
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  if (focused) {
    cutPath(ctx, { x: x - 3, y: y - 3, w: w + 6, h: h + 6 }, cut + 2);
    ctx.strokeStyle = dark ? C.bone : C.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (!pressed && !disabled) {
    cutPath(ctx, { x, y: y + 2, w, h }, cut);
    ctx.fillStyle = alpha(C.shadow, dark ? 0.42 : 0.22);
    ctx.fill();
  }
  cutPath(ctx, { x, y, w, h }, cut);
  ctx.fillStyle = disabled
    ? (dark ? alpha(C.ink3, 0.55) : alpha(C.paperDim, 0.45))
    : (dark ? (pressed ? C.ink3 : alpha(C.ink2, 0.92)) : (pressed ? C.paperDim : alpha(C.paperHi, 0.45)));
  ctx.fill();
  if (!dark && !disabled) {
    ctx.save(); cutPath(ctx, { x, y, w, h }, cut); ctx.clip();
    paperGrain(ctx, { x, y, w, h }, { clip: false, lines: 4, stains: 0 });
    ctx.restore();
  }
  cutPath(ctx, { x: x + 0.5, y: y + 0.5, w: w - 1, h: h - 1 }, Math.max(0, cut - 0.5));
  ctx.strokeStyle = disabled
    ? (dark ? alpha(C.boneFaint, 0.24) : alpha(C.paperShadow, 0.45))
    : (dark ? alpha(C.brass, opts.borderAlpha == null ? 0.62 : opts.borderAlpha) : alpha(C.paperInk, 0.62));
  ctx.lineWidth = STROKE.hair;
  ctx.stroke();
  const ink = disabled
    ? (dark ? C.boneFaint : alpha(C.paperInkSoft, 0.55))
    : (dark ? C.bone : C.paperInk);
  const iconSize = opts.iconSize || Math.min(20, h * 0.46);
  const size = opts.size || Math.max(11, Math.min(14, h * 0.36));
  const hasIcon = !!opts.icon;
  const label = String(opts.label || '');
  ctx.font = `bold ${size}px ${FONT.body}`;
  if (hasIcon) {
    const lw = ctx.measureText(label).width;
    const total = iconSize + 7 + lw;
    const sx = x + (w - total) / 2;
    glyph(ctx, opts.icon, sx + iconSize / 2, y + h / 2, iconSize, ink, 1.4);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink;
    ctx.fillText(label, Math.round(sx + iconSize + 7), Math.round(y + h / 2 + 1), Math.max(20, w - 12));
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink;
    ctx.fillText(label, Math.round(x + w / 2), Math.round(y + h / 2 + 1), Math.max(20, w - 16));
  }
  if (opts.arrow) {
    const ax = x + w - 14, ay = y + h / 2;
    ctx.strokeStyle = disabled ? alpha(C.boneFaint, 0.4) : (dark ? C.brassHi : C.paperInk);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ax - 4, ay - 4); ctx.lineTo(ax, ay); ctx.lineTo(ax - 4, ay + 4);
    ctx.stroke();
  }
  ctx.restore();
  return { state, rect: { x: b.x, y: b.y, w, h } };
}

// 图标按钮：触控区 ≥44（调用方给 44×44），黄铜圈 + 木刻/线描图标
export function IconButton(ctx, r, opts = {}) {
  const b = rectOf(r);
  const state = btnBase(opts);
  const pressed = state === 'pressed';
  const disabled = state === 'disabled';
  const focused = state === 'focused';
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2 + (pressed ? 1 : 0);
  const rad = Math.min(b.w, b.h) / 2;
  const dark = opts.tone !== 'paper';
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  if (focused) {
    ctx.strokeStyle = dark ? C.bone : C.ink;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, rad + 2.5, 0, Math.PI * 2); ctx.stroke();
  }
  if (!pressed && !disabled) {
    ctx.fillStyle = alpha(C.shadow, 0.45);
    ctx.beginPath(); ctx.arc(cx, cy + 2, rad, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = disabled ? alpha(C.ink3, 0.5) : (dark ? (pressed ? C.ink3 : C.ink2) : (pressed ? C.paperDim : C.paper));
  ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = disabled ? alpha(C.boneFaint, 0.35) : (dark ? C.brass : alpha(C.paperInk, 0.7));
  ctx.lineWidth = STROKE.line;
  ctx.stroke();
  ctx.strokeStyle = alpha(dark ? C.brassHi : C.paperInk, disabled ? 0.15 : 0.32);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, rad - 3.5, 0, Math.PI * 2); ctx.stroke();
  const ink = disabled ? C.boneFaint : (dark ? C.bone : C.paperInk);
  glyph(ctx, opts.icon || 'compass', cx, cy, opts.iconSize || rad * 1.05, ink, 1.5);
  if (opts.badge) {
    ctx.fillStyle = C.cinnabar;
    ctx.beginPath(); ctx.arc(cx + rad * 0.62, cy - rad * 0.62, Math.max(4, rad * 0.22), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.paper;
    ctx.font = `bold ${Math.max(8, rad * 0.26)}px ${FONT.data}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.badge), cx + rad * 0.62, cy - rad * 0.62 + 0.5);
  }
  ctx.restore();
  return { state, rect: { x: b.x, y: b.y, w: b.w, h: b.h } };
}

// 页签：纸面/墨面通用，选中态黄铜下划线 + 朱砂点
export function Tabs(ctx, r, items = [], active = 0, opts = {}) {
  const b = rectOf(r);
  const dark = opts.tone !== 'paper';
  const n = Math.max(1, items.length);
  const tabW = b.w / n;
  ctx.save();
  ctx.fillStyle = dark ? alpha(C.ink, 0.35) : alpha(C.paperShadow, 0.22);
  ctx.fillRect(b.x, b.y + b.h - 1, b.w, 1);
  items.forEach((it, i) => {
    const label = typeof it === 'string' ? it : it.label;
    const x = b.x + i * tabW;
    const on = i === active;
    ctx.fillStyle = on ? (dark ? C.brassHi : C.paperInk) : (dark ? alpha(C.boneDim, 0.78) : alpha(C.paperInkSoft, 0.82));
    ctx.font = `${on ? 'bold ' : ''}${opts.size || TYPE.body}px ${FONT.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(label), Math.round(x + tabW / 2), Math.round(b.y + b.h / 2), tabW - 12);
    if (on) {
      ctx.fillStyle = dark ? C.brass : C.cinnabar;
      ctx.fillRect(x + 10, b.y + b.h - 2.5, Math.max(8, tabW - 20), 2.5);
    }
    if (it && it.badge) {
      ctx.fillStyle = C.cinnabar;
      ctx.beginPath(); ctx.arc(x + tabW / 2 + ctx.measureText(String(label)).width / 2 + 8, b.y + b.h / 2 - 6, 3, 0, Math.PI * 2); ctx.fill();
    }
  });
  ctx.restore();
}

// 进度/血量条：黄铜刻度尺。HUD 与纸面通用；无需再套黑框
export function Bar(ctx, r, opts = {}) {
  const b = rectOf(r);
  const k = clamp(Number(opts.value) || 0, 0, 1);
  const dark = opts.tone !== 'paper';
  const danger = !!opts.danger;
  const fill = opts.fill || (danger ? C.cinnabar : C.wave);
  const h = b.h;
  const frame = opts.frame !== false;
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  if (frame) {
    ctx.fillStyle = dark ? alpha(C.shadow, 0.62) : alpha(C.paperShadow, 0.55);
    ctx.fillRect(b.x - 1.5, b.y - 1.5, b.w + 3, h + 3);
    ctx.fillStyle = dark ? C.ink : C.paperDim;
    ctx.fillRect(b.x, b.y, b.w, h);
  } else {
    ctx.fillStyle = dark ? alpha(C.ink, 0.78) : alpha(C.paperDim, 0.7);
    ctx.fillRect(b.x, b.y, b.w, h);
  }
  if (k > 0) {
    ctx.fillStyle = fill;
    ctx.fillRect(b.x + 1, b.y + 1, Math.max(0, (b.w - 2) * k), Math.max(0, h - 2));
    // 顶部细高光
    ctx.fillStyle = alpha(opts.hi || C.bone, 0.24);
    ctx.fillRect(b.x + 1, b.y + 1, Math.max(0, (b.w - 2) * k), Math.max(1, (h - 2) * 0.34));
  }
  if (opts.ticks) {
    const n = Math.max(2, opts.ticks | 0);
    ctx.strokeStyle = dark ? alpha(C.brass, 0.62) : alpha(C.paperInk, 0.50);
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
  ctx.strokeStyle = dark ? alpha(C.brass, opts.frameAlpha == null ? 0.82 : opts.frameAlpha) : alpha(C.paperInk, 0.65);
  ctx.lineWidth = opts.frameWidth || 1.2;
  ctx.strokeRect(b.x - 1, b.y - 1, b.w + 2, h + 2);
  if (opts.label) {
    ctx.font = `bold ${opts.labelSize || TYPE.caption}px ${FONT.body}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = dark ? C.bone : C.paperInk;
    ctx.fillText(String(opts.label), b.x, b.y - 10);
  }
  if (opts.valueText) {
    ctx.font = `bold ${opts.valueSize || TYPE.caption}px ${FONT.data}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = dark ? C.bone : C.paperInk;
    ctx.fillText(String(opts.valueText), b.x + b.w, b.y - 10);
  }
  ctx.restore();
}

// 提示气泡：纸签 + 墨字；自动翻转避免出屏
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

// 模态层：全屏墨色遮罩 + 纸/墨主面板；单模态原则由调用方保证
export function Modal(ctx, w, h, opts = {}) {
  const scrim = opts.scrim == null ? 0.93 : opts.scrim;
  ctx.save();
  ctx.fillStyle = alpha(C.inkWash, scrim);
  ctx.fillRect(0, 0, w, h);
  // 暗角与纸纹：不叠第二块面板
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

// 轻提示：顶部/底部纸签，不打断操作
export function Toast(ctx, w, h, text, opts = {}) {
  const size = opts.size || TYPE.small;
  ctx.save();
  ctx.font = `${size}px ${FONT.body}`;
  const tw = Math.ceil(ctx.measureText(String(text || '')).width);
  const bw = Math.min(w - 32, Math.max(120, tw + 42));
  const bh = opts.h || 36;
  const x = (w - bw) / 2;
  const y = opts.top != null ? opts.top : (opts.bottom != null ? h - opts.bottom - bh : h - bh - 24);
  ctx.globalAlpha *= opts.alpha == null ? 1 : opts.alpha;
  PaperCard(ctx, { x, y, w: bw, h: bh }, { cut: 6, shadow: true, grainLines: 4, stains: 0, stroke: opts.stroke || alpha(C.paperShadow, 0.95) });
  seal(ctx, x + 18, y + bh / 2, 20, opts.seal || '记', { alpha: 0.9 });
  ctx.fillStyle = opts.color || C.paperInk;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text || ''), Math.round(x + 34), Math.round(y + bh / 2 + 1), bw - 44);
  ctx.restore();
  return { x, y, w: bw, h: bh };
}

// 图标徽章：木刻/铜版画线描图标 + 可选等级；直接接入 SVG 图标表
export function IconBadge(ctx, r, opts = {}) {
  const b = rectOf(r);
  const tone = opts.tone || 'ink';
  const paper = tone === 'paper';
  const dark = tone !== 'paper';
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  const cut = opts.cut == null ? 6 : opts.cut;
  cutPath(ctx, b, cut);
  ctx.fillStyle = paper ? (opts.active ? C.paperHi : C.paper) : (opts.active ? C.tide : C.ink2);
  ctx.fill();
  ctx.strokeStyle = opts.active ? (paper ? C.cinnabar : C.brassHi) : (paper ? alpha(C.paperInk, 0.5) : alpha(C.brass, 0.62));
  ctx.lineWidth = opts.active ? 1.6 : 1.1;
  ctx.stroke();
  const color = opts.color || (paper ? C.paperInk : C.bone);
  if (typeof opts.draw === 'function') {
    opts.draw(ctx, b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) * 0.72, color);
  } else if (opts.icon && opts.renderIcon) {
    opts.renderIcon(ctx, opts.icon, b.x + b.w / 2, b.y + b.h / 2, opts.iconSize || Math.min(b.w, b.h) * 0.7, color);
  } else if (opts.icon) {
    glyph(ctx, opts.icon, b.x + b.w / 2, b.y + b.h / 2, (opts.iconSize || Math.min(b.w, b.h)) * 0.66, color, 1.5);
  }
  if (opts.level) {
    const lr = opts.levelR || Math.max(8, b.w * 0.22);
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.arc(b.x + b.w - lr + 1, b.y + b.h - lr + 1, lr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.brass;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = C.bone;
    ctx.font = `bold ${Math.max(8, lr * 0.95)}px ${FONT.data}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.level), b.x + b.w - lr + 1, b.y + b.h - lr + 1.5);
  }
  if (opts.stamp) seal(ctx, b.x + b.w - 10, b.y + 10, 18, opts.stamp, { alpha: 0.95 });
  ctx.restore();
}

// 安全区：返回扣除刘海/圆角后的可用矩形；绘制与点击共用
// P21-13 列表行（统一组件）：纸面/深墨两种语境，支持默认/按下/不可用/锁定四态；
// 命中区与绘制同源（hit）≥44px。用于手记抽屉、模式列表等纵向入口。
export function ListRow(ctx, r, opts = {}) {
  const b = rectOf(r);
  const state = opts.disabled ? 'disabled' : (opts.locked ? 'locked' : (opts.pressed ? 'pressed' : 'default'));
  const dark = opts.tone === 'dark';
  const paper = !dark;
  const pressed = state === 'pressed';
  const disabled = state === 'disabled' || state === 'locked';
  const y = b.y + (pressed ? 1 : 0);
  const fill = paper
    ? (disabled ? C.paperDim : (pressed ? C.paperDim : C.paperHi))
    : (disabled ? alpha(C.ink3, 0.55) : (pressed ? C.ink3 : alpha(C.ink2, 0.92)));
  const ink = paper ? (disabled ? alpha(C.paperInkSoft, 0.55) : C.paperInk) : (disabled ? C.boneFaint : C.bone);
  const sub = paper ? alpha(C.paperInkSoft, disabled ? 0.5 : 0.85) : (disabled ? C.boneFaint : C.boneDim);
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  if (!disabled) {
    cutPath(ctx, { x: b.x, y: y + 2, w: b.w, h: b.h }, RADIUS.cutSm + 2);
    ctx.fillStyle = alpha(C.shadow, paper ? 0.22 : 0.42);
    ctx.fill();
  }
  cutPath(ctx, { x: b.x, y, w: b.w, h: b.h }, RADIUS.cutSm + 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (paper && !disabled) {
    ctx.save(); cutPath(ctx, { x: b.x, y, w: b.w, h: b.h }, RADIUS.cutSm + 2); ctx.clip();
    paperGrain(ctx, { x: b.x, y, w: b.w, h: b.h }, { clip: false, lines: 3, stains: 0 });
    ctx.restore();
  }
  ctx.strokeStyle = disabled
    ? (paper ? alpha(C.paperShadow, 0.45) : alpha(C.boneFaint, 0.24))
    : (opts.active ? C.cinnabar : (paper ? alpha(C.paperShadow, 0.9) : alpha(C.brass, opts.borderAlpha == null ? 0.62 : opts.borderAlpha)));
  ctx.lineWidth = opts.active ? 1.5 : STROKE.hair;
  cutPath(ctx, { x: b.x + 0.5, y: y + 0.5, w: b.w - 1, h: b.h - 1 }, Math.max(0, RADIUS.cutSm + 1));
  ctx.stroke();
  let tx = b.x + (opts.pad == null ? 14 : opts.pad);
  const cy = y + b.h / 2;
  if (opts.icon) {
    const is = Math.min(20, b.h * 0.46);
    glyph(ctx, opts.icon, tx + is / 2, cy, is, disabled ? sub : (paper ? C.paperInk : C.brass), 1.4);
    tx += is + 8;
  }
  const size = opts.size || Math.max(12, Math.min(15, b.h * 0.34));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  ctx.font = `bold ${size}px ${FONT.display}`;
  const arrowW = opts.arrow === false ? 0 : 22;
  ctx.fillText(String(opts.label || ''), Math.round(tx), Math.round(cy + 1), Math.max(20, b.x + b.w - tx - arrowW - 8));
  if (opts.note) {
    ctx.font = `${Math.max(10, size - 3)}px ${FONT.body}`;
    ctx.fillStyle = sub;
    ctx.textAlign = 'right';
    ctx.fillText(String(opts.note), Math.round(b.x + b.w - (arrowW ? 24 : 12)), Math.round(cy + 1), Math.max(20, b.w * 0.46));
  }
  if (arrowW) {
    const ax = b.x + b.w - 14, ay = cy;
    ctx.strokeStyle = disabled ? sub : (paper ? alpha(C.paperInk, 0.72) : C.brass);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ax - 4, ay - 4); ctx.lineTo(ax, ay); ctx.lineTo(ax - 4, ay + 4);
    ctx.stroke();
  }
  if (state === 'locked') {
    ctx.fillStyle = sub;
    ctx.textAlign = 'right';
    ctx.font = `bold 10px ${FONT.body}`;
    ctx.fillText('未解锁', Math.round(b.x + b.w - 30), Math.round(cy + 1));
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
