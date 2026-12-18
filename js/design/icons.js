// 木刻/铜版画线描图标运行时：解析 SVG path（含弧线）到 Canvas 2D，无位图。
import { ICON_DATA, ICON_NAMES } from './icon-data.js';
import { ICON } from './tokens.js';

const cache = new Map();

export const ICON_LABELS = Object.freeze({
  broadside: '舷侧火炮',
  lightning: '引雷桅杆',
  sail: '风帆',
  compass: '罗盘',
  evo_broadside: '连环炮阵',
  evo_lightning: '风暴之心',
});

export const ICON_SIX = Object.freeze(ICON_NAMES);

export function hasSvgIcon(name) {
  return !!ICON_DATA[name];
}

const NUM = /[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g;

function tokenize(d) {
  const out = [];
  const s = String(d || '');
  NUM.lastIndex = 0;
  let m;
  while ((m = NUM.exec(s))) out.push(m[0]);
  return out;
}

function arcTo(ctx, x1, y1, rx, ry, phiDeg, largeArc, sweep, x2, y2, ox, oy, scale) {
  if (!rx || !ry) { ctx.lineTo(x2, y2); return; }
  const phi = (phiDeg * Math.PI) / 180;
  const cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const x1p = cos * dx + sin * dy;
  const y1p = -sin * dx + cos * dy;
  let rxx = Math.abs(rx), ryy = Math.abs(ry);
  const lam = (x1p * x1p) / (rxx * rxx) + (y1p * y1p) / (ryy * ryy);
  if (lam > 1) { const sc = Math.sqrt(lam); rxx *= sc; ryy *= sc; }
  const sign = largeArc === sweep ? -1 : 1;
  const num = rxx * rxx * ryy * ryy - rxx * rxx * y1p * y1p - ryy * ryy * x1p * x1p;
  const den = rxx * rxx * y1p * y1p + ryy * ryy * x1p * x1p;
  const co = sign * Math.sqrt(Math.max(0, num / Math.max(1e-9, den)));
  const cxp = (co * rxx * y1p) / ryy;
  const cyp = (-co * ryy * x1p) / rxx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1;
    const a = Math.acos(Math.max(-1, Math.min(1, dot / len)));
    return ux * vy - uy * vx < 0 ? -a : a;
  };
  const theta1 = ang(1, 0, (x1p - cxp) / rxx, (y1p - cyp) / ryy);
  let dtheta = ang((x1p - cxp) / rxx, (y1p - cyp) / ryy, (-x1p - cxp) / rxx, (-y1p - cyp) / ryy);
  if (!sweep && dtheta > 0) dtheta -= Math.PI * 2;
  if (sweep && dtheta < 0) dtheta += Math.PI * 2;
  ctx.ellipse(ox + cx * scale, oy + cy * scale, rxx * scale, ryy * scale, phi, theta1, theta1 + dtheta, !sweep);
}

function buildPath(ctx, d, ox, oy, scale) {
  const t = tokenize(d);
  let i = 0;
  let cmd = '';
  let x = 0, y = 0, sx = 0, sy = 0;
  let lastCx = null, lastCy = null, lastQx = null, lastQy = null;
  const X = (v) => ox + v * scale;
  const Y = (v) => oy + v * scale;
  ctx.beginPath();
  const num = () => parseFloat(t[i++]);
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) cmd = t[i++];
    else if (!cmd) { i++; continue; }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    if (C === 'Z') {
      ctx.closePath();
      x = sx; y = sy;
      lastCx = lastCy = lastQx = lastQy = null;
      continue;
    }
    if (C === 'M') {
      let nx = num(), ny = num();
      if (rel) { nx += x; ny += y; }
      x = nx; y = ny; sx = x; sy = y;
      ctx.moveTo(X(x), Y(y));
      lastCx = lastCy = lastQx = lastQy = null;
      cmd = rel ? 'l' : 'L';
      continue;
    }
    if (C === 'L') {
      let nx = num(), ny = num();
      if (rel) { nx += x; ny += y; }
      x = nx; y = ny;
      ctx.lineTo(X(x), Y(y));
      lastCx = lastCy = lastQx = lastQy = null;
    } else if (C === 'H') {
      let nx = num();
      if (rel) nx += x;
      x = nx;
      ctx.lineTo(X(x), Y(y));
      lastCx = lastCy = lastQx = lastQy = null;
    } else if (C === 'V') {
      let ny = num();
      if (rel) ny += y;
      y = ny;
      ctx.lineTo(X(x), Y(y));
      lastCx = lastCy = lastQx = lastQy = null;
    } else if (C === 'C') {
      let x1 = num(), y1 = num(), x2 = num(), y2 = num(), nx = num(), ny = num();
      if (rel) { x1 += x; y1 += y; x2 += x; y2 += y; nx += x; ny += y; }
      ctx.bezierCurveTo(X(x1), Y(y1), X(x2), Y(y2), X(nx), Y(ny));
      lastCx = x2; lastCy = y2; x = nx; y = ny;
      lastQx = lastQy = null;
    } else if (C === 'S') {
      let x2 = num(), y2 = num(), nx = num(), ny = num();
      if (rel) { x2 += x; y2 += y; nx += x; ny += y; }
      const x1 = lastCx == null ? x : 2 * x - lastCx;
      const y1 = lastCy == null ? y : 2 * y - lastCy;
      ctx.bezierCurveTo(X(x1), Y(y1), X(x2), Y(y2), X(nx), Y(ny));
      lastCx = x2; lastCy = y2; x = nx; y = ny;
      lastQx = lastQy = null;
    } else if (C === 'Q') {
      let qx = num(), qy = num(), nx = num(), ny = num();
      if (rel) { qx += x; qy += y; nx += x; ny += y; }
      ctx.quadraticCurveTo(X(qx), Y(qy), X(nx), Y(ny));
      lastQx = qx; lastQy = qy; x = nx; y = ny;
      lastCx = lastCy = null;
    } else if (C === 'T') {
      let nx = num(), ny = num();
      if (rel) { nx += x; ny += y; }
      const qx = lastQx == null ? x : 2 * x - lastQx;
      const qy = lastQy == null ? y : 2 * y - lastQy;
      ctx.quadraticCurveTo(X(qx), Y(qy), X(nx), Y(ny));
      lastQx = qx; lastQy = qy; x = nx; y = ny;
      lastCx = lastCy = null;
    } else if (C === 'A') {
      const rx = num(), ry = num(), rot = num(), large = num(), sweep = num();
      let nx = num(), ny = num();
      if (rel) { nx += x; ny += y; }
      arcTo(ctx, x, y, rx, ry, rot, !!large, !!sweep, nx, ny, ox, oy, scale);
      x = nx; y = ny;
      lastCx = lastCy = lastQx = lastQy = null;
    } else {
      // 不支持的指令：跳过，避免死循环
      i++;
    }
  }
}

function getCommands(name) {
  if (!cache.has(name)) cache.set(name, ICON_DATA[name] || null);
  return cache.get(name);
}

// 在 (cx, cy) 居中绘制 size px 图标；统一以 32 视框缩放到 1.6 描边
export function drawIcon(ctx, name, cx, cy, size, color, opts = {}) {
  let key = name;
  if (!ICON_DATA[key] && String(key).indexOf('evo_') === 0) key = String(key).slice(4);
  const cmds = getCommands(key);
  if (!cmds) return false;
  const s = (Number(size) || 32) / ICON.viewBox;
  const ox = cx - (ICON.viewBox * s) / 2;
  const oy = cy - (ICON.viewBox * s) / 2;
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [kind, d] of cmds) {
    buildPath(ctx, d, ox, oy, s);
    if (kind === 'f') {
      ctx.fillStyle = opts.fill || color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = (opts.strokeWidth || ICON.stroke) * s;
      ctx.stroke();
    }
  }
  ctx.restore();
  return true;
}

export const ICONS = Object.freeze({ drawIcon, hasSvgIcon, ICON_SIX, ICON_LABELS, ICON_DATA });
