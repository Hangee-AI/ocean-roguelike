import { COLOR as C, FONT, alpha } from './tokens.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function roundRect(ctx, x, y, w, h, rad) {
const k = Math.max(0, Math.min(rad, Math.min(w, h) / 2));
ctx.beginPath();
ctx.moveTo(x + k, y);
ctx.arcTo(x + w, y, x + w, y + h, k);
ctx.arcTo(x + w, y + h, x, y + h, k);
ctx.arcTo(x, y + h, x, y, k);
ctx.arcTo(x, y, x + w, y, k);
ctx.closePath();
}
function fillRR(ctx, x, y, w, h, rad, fill) {
roundRect(ctx, x, y, w, h, rad);
ctx.fillStyle = fill;
ctx.fill();
}
function strokeRR(ctx, x, y, w, h, rad, stroke, lw = 1) {
roundRect(ctx, x, y, w, h, rad);
ctx.strokeStyle = stroke;
ctx.lineWidth = lw;
ctx.stroke();
}
function setF(ctx, size, weight = '', family = FONT.display) {
ctx.font = `${weight ? `${weight} ` : ''}${size}px ${family}`;
}
function txt(ctx, s, x, y, size, weight, color, align = 'left', family = FONT.display, maxW = 0) {
setF(ctx, size, weight, family);
ctx.fillStyle = color;
ctx.textAlign = 'left';
ctx.textBaseline = 'alphabetic';
const str = String(s == null ? '' : s);
const w = ctx.measureText(str).width;
let tx = x;
if (align === 'center') tx = x - w / 2;
else if (align === 'right') tx = x - w;
if (maxW > 0 && w > maxW) {
const fitted = ellipsis(ctx, str, maxW);
if (align === 'center') tx = x - ctx.measureText(fitted).width / 2;
else if (align === 'right') tx = x - ctx.measureText(fitted).width;
ctx.fillText(fitted, Math.round(tx), Math.round(y));
return ctx.measureText(fitted).width;
}
ctx.fillText(str, Math.round(tx), Math.round(y));
return w;
}
function ellipsis(ctx, str, maxW) {
if (maxW <= 0) return str;
if (ctx.measureText(str).width <= maxW) return str;
const chars = Array.from(str);
let lo = 0, hi = chars.length;
while (lo < hi) {
const mid = (lo + hi + 1) >> 1;
const s = chars.slice(0, mid).join('') + '…';
if (ctx.measureText(s).width <= maxW) lo = mid; else hi = mid - 1;
}
return chars.slice(0, Math.max(0, lo)).join('') + '…';
}
function wrapTwo(ctx, str, maxW, size, weight, family, maxLines = 2) {
setF(ctx, size, weight, family);
const chars = Array.from(String(str || ''));
const lines = [];
let i = 0;
while (i < chars.length && lines.length < maxLines) {
let line = '';
while (i < chars.length && (ctx.measureText(line + chars[i]).width <= maxW
|| (line && /[。，、；：！？》”’]/.test(chars[i])))) line += chars[i++];
if (!line) line = chars[i++];
lines.push(line);
}
if (i < chars.length && lines.length) {
const last = lines[lines.length - 1];
lines[lines.length - 1] = ellipsis(ctx, last + chars.slice(i).join(''), maxW);
}
return lines;
}
export function drawCvGlyph(ctx, name, cx, cy, size, color, lwScale = 1) {
const s = size / 16;
ctx.save();
ctx.translate(cx - size / 2, cy - size / 2);
ctx.scale(s, s);
ctx.strokeStyle = color;
ctx.fillStyle = color;
ctx.lineWidth = (name === 'check' ? 1.8 : 1.5) * lwScale;
ctx.lineCap = 'round';
ctx.lineJoin = 'round';
ctx.beginPath();
if (name === 'check') {
ctx.moveTo(3, 8.5); ctx.lineTo(6.2, 11.7); ctx.lineTo(13, 4.6); ctx.stroke();
} else if (name === 'lock') {
ctx.rect(3.2, 7, 9.6, 6.6);
ctx.moveTo(5.2, 7); ctx.lineTo(5.2, 5.4);
ctx.bezierCurveTo(5.2, 3.6, 6.4, 2.6, 8, 2.6);
ctx.bezierCurveTo(9.6, 2.6, 10.8, 3.6, 10.8, 5.4);
ctx.lineTo(10.8, 7);
ctx.stroke();
ctx.beginPath(); ctx.moveTo(8, 9.6); ctx.lineTo(8, 11.4); ctx.stroke();
} else if (name === 'arrow') {
ctx.moveTo(2, 8); ctx.lineTo(12, 8);
ctx.moveTo(8, 4); ctx.lineTo(12, 8); ctx.lineTo(8, 12);
ctx.stroke();
} else if (name === 'refresh') {
ctx.arc(8, 8, 5.2, 0.62 * Math.PI, 2.36 * Math.PI);
ctx.stroke();
ctx.beginPath(); ctx.moveTo(13.4, 3.4); ctx.lineTo(13.4, 6.4); ctx.lineTo(10.4, 6.4); ctx.stroke();
} else if (name === 'skip') {
ctx.moveTo(3, 4); ctx.lineTo(8, 8); ctx.lineTo(3, 12); ctx.closePath();
ctx.moveTo(8.2, 4); ctx.lineTo(13.2, 8); ctx.lineTo(8.2, 12); ctx.closePath();
ctx.stroke();
} else if (name === 'dot') {
ctx.arc(8, 8, 3, 0, Math.PI * 2); ctx.fill();
} else if (name === 'wave') {
ctx.strokeStyle = color; ctx.lineWidth = 1.8;
ctx.moveTo(2, 10.6);
ctx.bezierCurveTo(4.4, 10.6, 4.4, 7.6, 6.8, 7.6);
ctx.bezierCurveTo(9.2, 7.6, 9.2, 10.6, 11.6, 10.6);
ctx.bezierCurveTo(13, 10.6, 13.6, 9.6, 14, 9.2);
ctx.stroke();
ctx.globalAlpha *= 0.72;
ctx.beginPath(); ctx.lineWidth = 1.3;
ctx.moveTo(3.4, 13);
ctx.bezierCurveTo(5.4, 13, 5.4, 11, 7.6, 11);
ctx.bezierCurveTo(9.8, 11, 9.8, 13, 12, 13);
ctx.stroke();
ctx.globalAlpha = 1;
ctx.beginPath(); ctx.moveTo(8, 1.8); ctx.lineTo(9.8, 5.8); ctx.lineTo(8, 7.6); ctx.lineTo(6.2, 5.8); ctx.closePath();
ctx.fill();
} else {
ctx.arc(8, 8, 3, 0, Math.PI * 2); ctx.fill();
}
ctx.restore();
}
function drawIconBox(ctx, img, r, opts = {}) {
const rad = opts.radius == null ? 8 : opts.radius;
const dim = opts.dim || 0;
ctx.save();
roundRect(ctx, r.x, r.y, r.w, r.h, rad);
ctx.clip();
ctx.fillStyle = C.ink;
ctx.fillRect(r.x, r.y, r.w, r.h);
if (img && (img.__ready !== false)) {
try {
const iw = img.width || img.naturalWidth || 1;
const ih = img.height || img.naturalHeight || 1;
const side = Math.min(iw, ih);
const sx = (iw - side) / 2, sy = (ih - side) / 2;
ctx.drawImage(img, sx, sy, side, side, r.x, r.y, r.w, r.h);
} catch (e) { /* 图片未就绪时保持墨青底 */ }
}
if (dim > 0) {
ctx.fillStyle = alpha(C.inkWash, dim);
ctx.fillRect(r.x, r.y, r.w, r.h);
}
const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
g.addColorStop(0, alpha(C.inkWash, 0.10));
g.addColorStop(0.55, alpha(C.inkWash, 0));
g.addColorStop(1, alpha(C.inkWash, 0.58));
ctx.fillStyle = g;
ctx.fillRect(r.x, r.y, r.w, r.h);
ctx.restore();
strokeRR(ctx, r.x, r.y, r.w, r.h, rad, opts.border || alpha(C.brass, 0.54), opts.borderW || 1);
roundRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, Math.max(0, rad - 1));
ctx.strokeStyle = alpha(C.bone, 0.08);
ctx.lineWidth = 1;
ctx.stroke();
}
const SIZES = {
lg: {
padX: 18, padTop: 14, padBottom: 15, bandH: 23, radius: 8,
topH: 22, tagH: 21, tagFont: 10, chipH: 22, chipFont: 10,
icon: 122, iconRadius: 9,
nameFont: 26, lvFont: 10, lineageFont: 10, ruleFont: 13.5, ruleLH: 20,
pathH: 84, pathPadX: 10, pathPadY: 8, pathHeadFont: 9, pathNodeH: 25, pathNodeFont: 10, pathArrow: 13,
deltaFont: 10, deltaH: 24, deltaGap: 5, deltasH: 55,
ctaH: 40, ctaFont: 12,
corner: 9, cornerW: 1,
},
md: {
padX: 12, padTop: 11, padBottom: 11, bandH: 20, radius: 8,
topH: 19, tagH: 19, tagFont: 9, chipH: 19, chipFont: 9,
icon: 86, iconRadius: 7,
nameFont: 21, lvFont: 9, lineageFont: 9, ruleFont: 11.5, ruleLH: 16.5,
pathH: 66, pathPadX: 8, pathPadY: 6, pathHeadFont: 8, pathNodeH: 22, pathNodeFont: 9, pathArrow: 11,
deltaFont: 9, deltaH: 21, deltaGap: 4, deltasH: 46,
ctaH: 33, ctaFont: 10.5,
corner: 9, cornerW: 1,
},
sm: {
padX: 12, padTop: 8, padBottom: 9, bandH: 18, radius: 7,
topH: 18, tagH: 18, tagFont: 8, chipH: 18, chipFont: 8,
icon: 56, iconRadius: 6,
nameFont: 17, lvFont: 8, lineageFont: 8, ruleFont: 9.8, ruleLH: 13.4,
pathH: 40, pathPadX: 7, pathPadY: 4, pathHeadFont: 7.5, pathNodeH: 19, pathNodeFont: 8.5, pathArrow: 10,
deltaFont: 8.3, deltaH: 19, deltaGap: 4, deltasH: 19,
ctaH: 30, ctaFont: 9.5,
corner: 9, cornerW: 1,
},
};
function drawTags(ctx, tags, x, y, M, maxRight) {
let tx = x;
for (const tag of tags || []) {
const label = String(tag.t || '');
setF(ctx, M.tagFont, 'bold', FONT.body);
const tw = ctx.measureText(label).width;
const w = Math.min(120, tw + 14);
if (maxRight && tx + w > maxRight) break;
const tone = tag.cls || 'bone';
const border = tone === 'amber' ? alpha(C.brass, 0.58)
: tone === 'verm' ? alpha(C.cinnabar, 0.66)
: tone === 'teal' ? alpha(C.wave, 0.55) : alpha(C.bone, 0.24);
const fill = tone === 'amber' ? alpha(C.brass, 0.12)
: tone === 'verm' ? alpha(C.cinnabar, 0.14)
: tone === 'teal' ? alpha(C.wave, 0.13) : alpha(C.bone, 0.06);
const col = tone === 'amber' ? C.brassHi
: tone === 'verm' ? C.cinnabarHi
: tone === 'teal' ? C.waveHi : C.boneDim;
fillRR(ctx, tx, y, w, M.tagH, 4, fill);
strokeRR(ctx, tx + 0.5, y + 0.5, w - 1, M.tagH - 1, 4, border, 1);
txt(ctx, label, tx + w / 2, y + M.tagH / 2 + M.tagFont * 0.36, M.tagFont, 'bold', col, 'center', FONT.body, w - 6);
tx += w + 6;
}
return tx;
}
function drawStateChip(ctx, state, xRight, y, M, band) {
const meta = {
available: { label: '可选', tone: 'amber', icon: '' },
hover: { label: '可择定', tone: 'amber', icon: '' },
pressed: { label: '松手择定', tone: 'amber', icon: '' },
selected: { label: '已选', tone: 'solid', icon: 'check' },
unpicked: { label: '未选', tone: 'dim', icon: '' },
locked: { label: '未解锁', tone: 'verm', icon: 'lock' },
evolved: { label: '已进化', tone: 'amber', icon: 'check' },
disabled: { label: '未选', tone: 'dim', icon: '' },
}[state] || { label: '可选', tone: 'amber', icon: '' };
setF(ctx, M.chipFont, 'bold', FONT.body);
const iconW = meta.icon ? M.chipFont + 4 : 0;
const tw = ctx.measureText(meta.label).width;
const w = Math.min(110, tw + iconW + 16);
const h = M.chipH;
const x = xRight - w;
const fill = meta.tone === 'solid' ? C.brass
: meta.tone === 'verm' ? alpha(C.cinnabar, 0.14)
: meta.tone === 'dim' ? alpha(C.bone, 0.04)
: meta.tone === 'hover' ? alpha(C.brass, 0.18) : alpha(C.brass, 0.08);
const border = meta.tone === 'solid' ? C.brassHi
: meta.tone === 'verm' ? alpha(C.cinnabar, 0.70)
: meta.tone === 'dim' ? alpha(C.bone, 0.20)
: alpha(C.brass, 0.44);
const col = meta.tone === 'solid' ? C.ink
: meta.tone === 'verm' ? C.cinnabarHi
: meta.tone === 'dim' ? C.boneDim : C.brassHi;
fillRR(ctx, x, y, w, h, 4, fill);
strokeRR(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 4, border, 1);
if (meta.icon) drawCvGlyph(ctx, meta.icon, x + 8 + M.chipFont * 0.5, y + h / 2, M.chipFont + 1, col, 0.9);
txt(ctx, meta.label, x + 8 + iconW + (tw / 2), y + h / 2 + M.chipFont * 0.36, M.chipFont, 'bold', col, 'center', FONT.body, w - iconW - 12);
}
function drawCorners(ctx, r, inset, width, color, alphaMul = 0.9) {
const arm = Math.max(10, Math.min(16, Math.min(r.w, r.h) * 0.045));
ctx.save();
ctx.globalAlpha *= alphaMul;
ctx.strokeStyle = color;
ctx.lineWidth = width;
const p = inset;
const x0 = r.x + p, y0 = r.y + p, x1 = r.x + r.w - p, y1 = r.y + r.h - p;
ctx.beginPath();
ctx.moveTo(x0 + arm, y0); ctx.lineTo(x0, y0); ctx.lineTo(x0, y0 + arm);
ctx.moveTo(x1 - arm, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + arm);
ctx.moveTo(x0 + arm, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - arm);
ctx.moveTo(x1 - arm, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - arm);
ctx.stroke();
ctx.restore();
}
function drawBand(ctx, r, M, text, isEvolved, k) {
const bh = M.bandH;
const yy = r.y + (1 - k) * 4;
ctx.save();
ctx.globalAlpha *= k;
const g = ctx.createLinearGradient(r.x, 0, r.x + r.w, 0);
g.addColorStop(0, alpha(C.brass, 0.04));
g.addColorStop(0.5, alpha(C.brass, isEvolved ? 0.16 : 0.22));
g.addColorStop(1, alpha(C.brass, 0.04));
ctx.fillStyle = g;
ctx.fillRect(r.x, yy, r.w, bh);
ctx.fillStyle = alpha(C.brassHi, 0.34);
ctx.fillRect(r.x, yy + bh - 1, r.w, 1);
const fs = M === SIZES.sm ? 8.5 : (M === SIZES.md ? 9 : 10);
const label = text;
setF(ctx, fs, 'bold', FONT.body);
const lw = ctx.measureText(label).width;
const cx = r.x + r.w / 2;
drawCvGlyph(ctx, 'check', cx - lw / 2 - 6, yy + bh / 2, fs + 1, C.brassHi, 0.9);
txt(ctx, label, cx + 5, yy + bh / 2 + fs * 0.36, fs, 'bold', C.brassHi, 'center', FONT.body);
ctx.restore();
}
function drawPathBox(ctx, r, view, M, state) {
const path = view.path || { title: '进化路径', nodes: [], note: '' };
const locked = state === 'locked';
const border = locked ? alpha(C.cinnabar, 0.24) : alpha(C.bone, 0.12);
fillRR(ctx, r.x, r.y, r.w, r.h, 5, alpha(C.ink, 0.62));
strokeRR(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 5, border, 1);
const headY = r.y + M.pathPadY + M.pathHeadFont;
const noteMax = Math.max(20, r.w - M.pathPadX * 2 - 74);
txt(ctx, path.title || '进化路径', r.x + M.pathPadX, headY, M.pathHeadFont, '', C.boneDim, 'left', FONT.body, 70);
setF(ctx, M.pathHeadFont, '', FONT.body);
const noteW = Math.min(noteMax, ctx.measureText(String(path.note || '')).width + 2);
const noteCol = locked ? alpha(C.cinnabarHi, 0.88)
: path.tone === 'ready' ? C.brassHi
: path.tone === 'evolved' ? C.waveHi : C.boneDim;
txt(ctx, path.note || '', r.x + r.w - M.pathPadX, headY, M.pathHeadFont, path.tone === 'ready' ? 'bold' : '', noteCol, 'right', FONT.body, noteMax);
const flowY = headY + 5;
const nodeH = Math.min(M.pathNodeH, Math.max(16, r.y + r.h - M.pathPadY - flowY));
const arrowW = M.pathArrow + 6;
const innerW = r.w - M.pathPadX * 2;
const nodeW = Math.max(28, (innerW - arrowW) / 2);
const nodes = (path.nodes || []).slice(0, 2);
for (let i = 0; i < 2; i++) {
const n = nodes[i] || { text: i ? '—' : '', tone: '' };
const nx = r.x + M.pathPadX + i * (nodeW + arrowW);
const done = n.tone === 'done' || n.tone === 'next';
const next = n.tone === 'next';
const isLockedNode = locked && !done;
const bg = next ? alpha(C.brass, 0.11) : alpha(C.ink2, 0.72);
const bd = isLockedNode ? alpha(C.cinnabar, 0.35)
: next ? alpha(C.brassHi, 0.78)
: n.tone === 'done' ? alpha(C.wave, 0.55) : alpha(C.bone, 0.16);
const col = isLockedNode ? C.boneDim
: next ? C.brassHi
: n.tone === 'done' ? C.waveHi : C.boneDim;
fillRR(ctx, nx, flowY, nodeW, nodeH, 4, bg);
strokeRR(ctx, nx + 0.5, flowY + 0.5, nodeW - 1, nodeH - 1, 4, bd, next ? 1.1 : 1);
txt(ctx, n.text || '', nx + nodeW / 2, flowY + nodeH / 2 + M.pathNodeFont * 0.36, M.pathNodeFont, next ? 'bold' : '', col, 'center', FONT.body, nodeW - 8);
if (i === 0) drawCvGlyph(ctx, 'arrow', nx + nodeW + arrowW / 2, flowY + nodeH / 2, M.pathArrow, C.brass, 0.9);
}
}
function drawDeltas(ctx, r, deltas, M) {
const chips = (deltas || []).slice(0, 6);
const maxRows = M === SIZES.sm ? 1 : 2;
const rowH = M.deltaH;
const gap = M.deltaGap;
let cx = r.x, cy = r.y, row = 0;
for (const chip of chips) {
const parts = chip && chip.parts ? chip.parts : [{ t: String(chip || '') }];
setF(ctx, M.deltaFont, '', FONT.body);
let tw = 0;
for (const p of parts) {
setF(ctx, M.deltaFont, p.hi ? 'bold' : '', FONT.body);
tw += ctx.measureText(String(p.t || '')).width;
}
let w = tw + 14;
const maxChipW = r.w;
if (w > maxChipW) w = maxChipW;
if (cx + w > r.x + r.w + 0.5) {
if (row + 1 >= maxRows) break;
row++; cx = r.x; cy += rowH + gap;
}
fillRR(ctx, cx, cy, w, rowH, 4, alpha(C.ink, 0.72));
strokeRR(ctx, cx + 0.5, cy + 0.5, w - 1, rowH - 1, 4, alpha(C.bone, 0.13), 1);
let tx = cx + 7;
const maxText = w - 14;
let left = maxText;
const baseY = cy + rowH / 2 + M.deltaFont * 0.36;
for (const p of parts) {
const s = String(p.t || '');
setF(ctx, M.deltaFont, p.hi ? 'bold' : '', FONT.body);
const sw = ctx.measureText(s).width;
if (sw <= left + 0.5) {
ctx.fillStyle = p.hi ? C.brassHi : C.boneDim;
ctx.textAlign = 'left';
ctx.textBaseline = 'alphabetic';
ctx.fillText(s, Math.round(tx), Math.round(baseY));
tx += sw; left -= sw;
} else if (left > 6) {
const fitted = ellipsis(ctx, s, left);
ctx.fillStyle = p.hi ? C.brassHi : C.boneDim;
ctx.textAlign = 'left';
ctx.textBaseline = 'alphabetic';
ctx.fillText(fitted, Math.round(tx), Math.round(baseY));
left = 0; break;
}
}
cx += w + gap;
}
}
function drawCta(ctx, r, state, label, M) {
const primary = state === 'pressed' || state === 'selected';
const disabled = state === 'locked' || state === 'evolved' || state === 'unpicked' || state === 'disabled';
const hover = state === 'hover';
if (primary) {
const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
g.addColorStop(0, C.brassHi);
g.addColorStop(0.56, C.brass);
g.addColorStop(1, C.brassDim);
fillRR(ctx, r.x, r.y, r.w, r.h, 5, g);
strokeRR(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 5, alpha(C.white, 0.4), 1);
} else if (disabled) {
const locked = state === 'locked';
fillRR(ctx, r.x, r.y, r.w, r.h, 5, locked ? alpha(C.cinnabar, 0.08) : alpha(C.ink, 0.52));
strokeRR(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 5,
locked ? alpha(C.cinnabar, 0.45) : (state === 'evolved' ? alpha(C.brass, 0.34) : alpha(C.bone, 0.16)), 1);
} else {
fillRR(ctx, r.x, r.y, r.w, r.h, 5, hover ? alpha(C.brass, 0.16) : alpha(C.tideHi, 0.62));
strokeRR(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 5,
hover ? C.brassHi : alpha(C.brass, 0.46), hover ? 1.2 : 1);
}
const col = primary ? C.ink
: disabled ? (state === 'locked' ? alpha(C.cinnabarHi, 0.85) : C.boneFaint)
: hover ? C.brassHi : C.bone;
txt(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + M.ctaFont * 0.36, M.ctaFont, 'bold', col, 'center', FONT.body, r.w - 16);
}
function pickImage(view, getImage) {
if (!getImage) return null;
const ids = view.iconIds || [];
for (const id of ids) {
try {
const img = getImage(id);
if (img && img.__ready !== false) return img;
} catch (e) { /* ignore */ }
}
return null;
}
export function drawCardV2(ctx, rect, view, opts = {}) {
const state = opts.state || 'available';
const tier = opts.tier || 'md';
const M = SIZES[tier] || SIZES.md;
const r = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
const reduce = !!opts.reduceMotion;
const appear = reduce ? 1 : clamp(opts.appear == null ? 1 : opts.appear, 0, 1);
const selectedK = reduce ? 1 : clamp(opts.selectedK == null ? 1 : opts.selectedK, 0, 1);
const unpickedK = reduce ? 1 : clamp(opts.unpickedK == null ? 1 : opts.unpickedK, 0, 1);
const hoverK = reduce ? (state === 'hover' ? 1 : 0) : clamp(opts.hoverK == null ? (state === 'hover' ? 1 : 0) : opts.hoverK, 0, 1);
const pressed = state === 'pressed' || state === 'selected';
const disabled = state === 'unpicked' || state === 'locked' || state === 'evolved' || state === 'disabled';
const isBand = state === 'selected' || state === 'evolved';
const bandH = isBand ? M.bandH : 0;
const oy = state === 'pressed' ? 2 : (state === 'hover' ? -3 * hoverK : (state === 'selected' ? -2 : 0));
const scale = state === 'selected' && !reduce ? 1 + 0.015 * (1 - selectedK) : 1;
ctx.save();
if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
if (appear < 1) {
const e = 1 - Math.pow(1 - appear, 3);
const dy = 12 * (1 - e);
const sc = 0.985 + 0.015 * e;
const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + dy;
ctx.translate(cx, cy);
ctx.scale(sc, sc);
ctx.translate(-cx, -cy - dy);
ctx.globalAlpha *= e;
}
if (scale !== 1) {
const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
ctx.translate(cx, cy);
ctx.scale(scale, scale);
ctx.translate(-cx, -cy);
}
if (oy) ctx.translate(0, oy);
const borderCol = state === 'hover' || state === 'pressed' || state === 'selected' ? C.brassHi
: state === 'evolved' ? alpha(C.brassHi, 0.72)
: state === 'locked' ? alpha(C.cinnabar, 0.66)
: state === 'unpicked' || state === 'disabled' ? alpha(C.bone, 0.16)
: alpha(C.brass, 0.34);
const borderW = state === 'hover' || state === 'pressed' || state === 'selected' ? 1.6 : 1;
roundRect(ctx, r.x, r.y + 4, r.w, r.h, M.radius);
ctx.fillStyle = alpha(C.shadow, 0.62);
ctx.fill();
const grad = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
if (state === 'selected') {
grad.addColorStop(0, C.tideHi); grad.addColorStop(0.44, C.tide); grad.addColorStop(1, C.ink2);
} else if (state === 'hover') {
grad.addColorStop(0, C.tideHi); grad.addColorStop(0.46, C.tide); grad.addColorStop(1, C.ink2);
} else if (state === 'locked') {
grad.addColorStop(0, C.ink3); grad.addColorStop(0.54, C.ink2); grad.addColorStop(1, C.ink);
} else if (state === 'unpicked' || state === 'disabled') {
grad.addColorStop(0, C.ink2); grad.addColorStop(1, C.ink);
} else {
grad.addColorStop(0, '#102A2F'); grad.addColorStop(0.46, '#0A1F25'); grad.addColorStop(1, '#07181D');
}
roundRect(ctx, r.x, r.y, r.w, r.h, M.radius);
ctx.fillStyle = grad;
ctx.fill();
ctx.save();
roundRect(ctx, r.x, r.y, r.w, r.h, M.radius);
ctx.clip();
ctx.strokeStyle = alpha(C.bone, 0.022);
ctx.lineWidth = 1;
for (let i = 1; i <= 4; i++) {
const yy = r.y + (r.h * i) / 5 + ((i * 37) % 11) - 5;
ctx.beginPath(); ctx.moveTo(r.x + 6, yy); ctx.lineTo(r.x + r.w - 6, yy); ctx.stroke();
}
if (state === 'locked') {
ctx.strokeStyle = alpha(C.cinnabar, 0.075);
ctx.lineWidth = 2;
const step = 10;
for (let d = -r.h; d < r.w + r.h; d += step) {
ctx.beginPath();
ctx.moveTo(r.x + d, r.y);
ctx.lineTo(r.x + d + r.h, r.y + r.h);
ctx.stroke();
}
}
if (state === 'hover' && hoverK > 0) {
const hg = ctx.createLinearGradient(0, r.y, 0, r.y + r.h * 0.16);
hg.addColorStop(0, alpha(C.brassHi, 0.16 * hoverK));
hg.addColorStop(1, alpha(C.brassHi, 0));
ctx.fillStyle = hg;
ctx.fillRect(r.x, r.y, r.w, r.h * 0.16);
}
if (state === 'pressed') {
const pg = ctx.createLinearGradient(0, r.y, 0, r.y + r.h * 0.24);
pg.addColorStop(0, alpha(C.inkWash, 0.42));
pg.addColorStop(1, alpha(C.inkWash, 0));
ctx.fillStyle = pg;
ctx.fillRect(r.x, r.y, r.w, r.h * 0.24);
ctx.fillStyle = alpha(C.brassHi, 0.10);
ctx.fillRect(r.x, r.y, r.w, r.h);
}
if (state === 'unpicked' || state === 'disabled') {
const u = state === 'unpicked' ? unpickedK : 1;
ctx.fillStyle = alpha(C.inkWash, 0.30 * u);
ctx.fillRect(r.x, r.y, r.w, r.h);
ctx.fillStyle = alpha(C.bone, 0.035 * u);
ctx.fillRect(r.x, r.y, r.w, r.h);
}
if (state === 'selected' && !reduce && selectedK < 1) {
const sweep = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
sweep.addColorStop(0, alpha(C.brassHi, 0.28 * (1 - selectedK)));
sweep.addColorStop(0.45, alpha(C.brassHi, 0.06 * (1 - selectedK)));
sweep.addColorStop(1, alpha(C.brassHi, 0));
ctx.fillStyle = sweep;
ctx.fillRect(r.x, r.y, r.w, r.h);
}
ctx.restore();
strokeRR(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, M.radius, borderCol, borderW);
if (state === 'hover' && hoverK > 0) {
strokeRR(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, M.radius + 1, alpha(C.brassHi, 0.30 * hoverK), 1);
}
if (state === 'selected' || state === 'evolved') {
strokeRR(ctx, r.x - 2.5, r.y - 2.5, r.w + 5, r.h + 5, M.radius + 2,
alpha(C.brassHi, state === 'selected' ? 0.12 : 0.24), 4);
}
if (state === 'selected') {
ctx.fillStyle = alpha(C.brassHi, 0.9);
ctx.fillRect(r.x + 6, r.y, r.w - 12, 2.5);
}
const cornerInset = reduce ? M.corner
: state === 'hover' ? 9 - 4 * hoverK
: state === 'pressed' ? 4
: state === 'selected' ? 9 + 4 * selectedK
: state === 'evolved' ? 11 : M.corner;
const cornerCol = state === 'hover' || state === 'pressed' || state === 'selected' ? C.brassHi
: state === 'locked' ? alpha(C.cinnabarHi, 0.9)
: state === 'evolved' ? C.brass
: state === 'unpicked' || state === 'disabled' ? alpha(C.bone, 0.18)
: alpha(C.brass, 0.46);
const cornerW = state === 'hover' || state === 'pressed' || state === 'selected' ? 2 : M.cornerW;
drawCorners(ctx, r, cornerInset, cornerW, cornerCol, state === 'unpicked' || state === 'disabled' ? 0.55 : 0.9);
if (state === 'selected') {
drawBand(ctx, r, M, '已选 · 待确认', false, reduce ? 1 : selectedK);
} else if (state === 'evolved') {
drawBand(ctx, r, M, '已进化 · 形态质变', true, 1);
}
const cx = r.x + r.w / 2;
const padX = M.padX;
const innerX = r.x + padX;
const innerW = r.w - padX * 2;
const contentTop = r.y + M.padTop + bandH;
const tagY = contentTop + (M.topH - M.tagH) / 2;
const tags = view.tags || [];
const chipW = 88;
drawTags(ctx, tags, innerX, tagY, M, r.x + r.w - padX - chipW - 6);
drawStateChip(ctx, state, r.x + r.w - padX, tagY + (M.tagH - M.chipH) / 2, M, bandH);
const data = { state, selected: state === 'selected', disabled, rect: { ...r } };
let iconRect, nameRect, ruleRect, pathRect, deltasRect, ctaRect, lineageY = 0;
let ruleLines = [];
let overflow = false;
let iconSize = M.icon;
let layoutTries = 0;
const buildLayout = (iconSz) => {
if (tier === 'sm') {
const y0 = contentTop + M.topH + 3;
const icon = { x: innerX, y: y0, w: iconSz, h: iconSz };
const identX = innerX + iconSz + 9;
const identW = innerW - iconSz - 9;
const nameTop = y0 + 2;
const nameH = M.nameFont + 4;
const ruleTop = nameTop + M.nameFont + 3;
const ruleH = M.ruleLH * 2;
const pathY = Math.max(y0 + iconSz, ruleTop + ruleH) + 4;
const path = { x: innerX, y: pathY, w: innerW, h: Math.min(M.pathH, Math.max(30, r.y + r.h - M.padBottom - M.ctaH - 4 - M.deltasH - 4 - pathY)) };
const deltas = { x: innerX, y: path.y + path.h + 3, w: innerW, h: M.deltasH };
const cta = { x: innerX, y: r.y + r.h - M.padBottom - M.ctaH, w: innerW, h: M.ctaH };
return { icon, identX, identW, nameTop, nameH, ruleTop, ruleH, path, deltas, cta };
}
const yStart = contentTop + M.topH + (tier === 'lg' ? 12 : 6);
const iconX = cx - iconSz / 2;
const icon = { x: iconX, y: yStart, w: iconSz, h: iconSz };
const nameTop = icon.y + iconSz + (tier === 'lg' ? 10 : 6);
const nameH = M.nameFont + 4;
const lineageH = M.lineageFont + 6;
const lineageYPos = nameTop + M.nameFont + 4 + M.lineageFont;
const ruleTop = lineageYPos + 8;
const ruleH = M.ruleLH * 2;
const ctaH = M.ctaH;
const cta = { x: innerX, y: r.y + r.h - M.padBottom - ctaH, w: innerW, h: ctaH };
const deltas = { x: innerX, y: cta.y - (tier === 'lg' ? 7 : 5) - M.deltasH, w: innerW, h: M.deltasH };
const path = { x: innerX, y: deltas.y - (tier === 'lg' ? 8 : 5) - M.pathH, w: innerW, h: M.pathH };
const name = { x: innerX, y: nameTop, w: innerW, h: nameH };
const rule = { x: innerX, y: ruleTop, w: innerW, h: ruleH };
return { icon, name, rule, lineageYPos, path, deltas, cta };
};
let L = buildLayout(iconSize);
if (tier !== 'sm') {
let guard = 0;
while (L.rule && L.path.y < L.rule.y + L.rule.h + 4 && iconSize > 40 && guard++ < 12) {
iconSize -= 6;
L = buildLayout(iconSize);
}
if (L.rule && L.path.y < L.rule.y + L.rule.h + 4) overflow = true;
nameRect = L.name; ruleRect = L.rule; lineageY = L.lineageYPos;
} else {
nameRect = { x: L.identX, y: L.nameTop, w: L.identW, h: L.nameH };
ruleRect = { x: L.identX, y: L.ruleTop, w: L.identW, h: L.ruleH };
overflow = L.path.y < L.ruleTop + L.ruleH - 1 || L.deltas.y + L.deltas.h > L.cta.y + 0.5;
}
iconRect = L.icon; pathRect = L.path; deltasRect = L.deltas; ctaRect = L.cta;
const img = pickImage(view, opts.getImage);
const iconDim = state === 'locked' ? 0.46 : state === 'unpicked' || state === 'disabled' ? 0.28
: state === 'pressed' ? 0.08 : 0;
drawIconBox(ctx, img, iconRect, {
radius: M.iconRadius, dim: iconDim,
border: state === 'locked' ? alpha(C.cinnabar, 0.6) : state === 'selected' || state === 'evolved' || state === 'hover' ? C.brassHi : alpha(C.brass, 0.54),
borderW: state === 'selected' || state === 'evolved' ? (tier === 'sm' ? 1.8 : 2) : 1,
});
if (!img) {
if (opts.fallbackIcon) {
try {
ctx.save();
opts.fallbackIcon(ctx, view.fallbackKey || view.id, iconRect.x + iconRect.w / 2, iconRect.y + iconRect.h / 2, iconRect.w * 0.56, state === 'locked' ? C.boneDim : C.bone);
ctx.restore();
} catch (e) { /* ignore */ }
} else {
drawCvGlyph(ctx, 'wave', iconRect.x + iconRect.w / 2, iconRect.y + iconRect.h / 2, iconRect.w * 0.42, state === 'locked' ? C.boneDim : alpha(C.bone, 0.78), 1.1);
}
}
if (state === 'locked' || state === 'evolved') {
const br = tier === 'sm' ? 10 : (tier === 'md' ? 11 : 13);
const bx = iconRect.x + iconRect.w - br * 0.7;
const by = iconRect.y + iconRect.h - br * 0.7;
ctx.save();
ctx.fillStyle = state === 'locked' ? C.inkWash : C.brass;
ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
ctx.strokeStyle = state === 'locked' ? alpha(C.cinnabar, 0.75) : C.brassHi;
ctx.lineWidth = 1;
ctx.stroke();
drawCvGlyph(ctx, state === 'locked' ? 'lock' : 'check', bx, by, br * 1.15, state === 'locked' ? C.cinnabarHi : C.ink, 0.9);
ctx.restore();
}
if (view.p18New) {
const bw = 22, bh = 15;
const bx = iconRect.x + iconRect.w / 2 - bw / 2, by = iconRect.y + 5;
fillRR(ctx, bx, by, bw, bh, 3, C.cinnabar);
txt(ctx, '新', bx + bw / 2, by + bh / 2 + 4, 9, 'bold', C.paperInk, 'center', FONT.body);
}
const nameTxt = view.name || '';
const lvTxt = view.levelText || '';
const nameCol = state === 'locked' ? '#D9CEB8' : (state === 'unpicked' || state === 'disabled' ? C.boneDim : C.bone);
if (tier === 'sm') {
setF(ctx, M.nameFont, 'bold');
const nw = ctx.measureText(nameTxt).width;
const baseY = nameRect.y + M.nameFont;
txt(ctx, nameTxt, nameRect.x, baseY, M.nameFont, 'bold', nameCol, 'left', FONT.display, nameRect.w * 0.62);
if (lvTxt) {
txt(ctx, lvTxt, nameRect.x + Math.min(nameRect.w * 0.64, nw + 7), baseY - 1, M.lvFont, '', alpha(C.brassHi, 0.9), 'left', FONT.body, nameRect.w * 0.36);
}
} else {
setF(ctx, M.nameFont, 'bold');
const nw = ctx.measureText(nameTxt).width;
setF(ctx, M.lvFont, '');
const lvw = lvTxt ? ctx.measureText(lvTxt).width : 0;
const totalW = nw + (lvTxt ? 10 + lvw : 0);
const startX = cx - totalW / 2;
const baseY = nameRect.y + M.nameFont;
txt(ctx, nameTxt, startX, baseY, M.nameFont, 'bold', nameCol, 'left', FONT.display);
if (lvTxt) txt(ctx, lvTxt, startX + nw + 10, baseY - 2, M.lvFont, '', alpha(C.brassHi, 0.9), 'left', FONT.body);
if (view.lineage) {
txt(ctx, view.lineage, cx, lineageY, M.lineageFont, '', C.boneDim, 'center', FONT.body, innerW);
}
}
setF(ctx, M.ruleFont, '', FONT.body);
ruleLines = wrapTwo(ctx, view.rule || '', ruleRect.w, M.ruleFont, '', FONT.body, 2);
const ruleBase = ruleRect.y + M.ruleFont * 0.92;
for (let i = 0; i < 2; i++) {
if (!ruleLines[i]) continue;
txt(ctx, ruleLines[i], ruleRect.x, ruleBase + i * M.ruleLH, M.ruleFont, '', state === 'locked' ? C.boneDim : C.boneDim, 'left', FONT.body);
}
drawPathBox(ctx, pathRect, view, M, state);
drawDeltas(ctx, deltasRect, view.deltas || [], M);
const ctaLabel = state === 'selected' || state === 'pressed' ? '择定此牌'
: state === 'unpicked' || state === 'disabled' ? '未选'
: state === 'locked' ? '未满足条件'
: state === 'evolved' ? '已进化' : '选择此牌';
const finalCta = (state === 'available' || state === 'hover') ? (view.cta || ctaLabel) : ctaLabel;
drawCta(ctx, ctaRect, state, finalCta, M);
ctx.restore();
return {
rect: r,
face: 'front',
layout: tier === 'sm' ? 'row' : 'column',
state,
stateKey: state,
tier,
kind: view.kind,
rarity: view.rarity,
name: nameTxt,
nameRect,
iconRect,
ruleRect,
pathRect,
deltasRect,
ctaRect,
lines: ruleLines,
ruleText: String(view.rule || ''),
evoText: String(view.path && view.path.note || ''),
ruleOverflow: ruleLines.length >= 2 && String(view.rule || '').length > ruleLines.join('').length,
overflow,
violations: overflow ? [{ field: 'layout', reason: 'card-overflow' }] : [],
badgeAnchor: { x: r.x + r.w - padX, y: r.y + M.padTop + bandH + M.topH / 2 },
ctaLabel: finalCta,
};
}
export function drawLevelupBackdropV2(ctx, w, h, opts = {}) {
const img = opts.bgImg;
ctx.save();
ctx.fillStyle = C.inkWash;
ctx.fillRect(0, 0, w, h);
if (img && img.__ready !== false) {
try {
const iw = img.width || 1280, ih = img.height || 720;
const scale = Math.max(w / iw, h / ih) * 1.035;
const dw = iw * scale, dh = ih * scale;
const dx = (w - dw) / 2, dy = (h - dh) / 2;
ctx.drawImage(img, dx, dy, dw, dh);
} catch (e) { /* ignore */ }
}
const lg = ctx.createLinearGradient(0, 0, 0, h);
lg.addColorStop(0, alpha(C.inkWash, 0.78));
lg.addColorStop(0.26, alpha(C.inkWash, 0.55));
lg.addColorStop(0.72, alpha(C.inkWash, 0.72));
lg.addColorStop(1, alpha(C.inkWash, 0.92));
ctx.fillStyle = lg;
ctx.fillRect(0, 0, w, h);
const rg = ctx.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.10, w / 2, h * 0.46, Math.max(w, h) * 0.62);
rg.addColorStop(0, alpha(C.inkWash, 0.26));
rg.addColorStop(0.58, alpha(C.inkWash, 0.58));
rg.addColorStop(1, alpha(C.inkWash, 0.90));
ctx.fillStyle = rg;
ctx.fillRect(0, 0, w, h);
if (!opts.reduceMotion) {
const t = opts.time || 0;
const fx = w * (0.18 + Math.sin(t * 0.08) * 0.02);
const fg = ctx.createRadialGradient(fx, h * 0.70, 0, fx, h * 0.70, Math.max(w, h) * 0.36);
fg.addColorStop(0, alpha(C.wave, 0.10));
fg.addColorStop(1, alpha(C.wave, 0));
ctx.fillStyle = fg;
ctx.fillRect(0, 0, w, h);
}
ctx.restore();
}
export function drawLevelupHeaderV2(ctx, hd, data = {}) {
const tier = data.tier || 'md';
const x = hd.x, y = hd.y, w = hd.w;
const tiny = tier === 'sm';
const seal = tiny ? 26 : (tier === 'lg' ? 40 : 34);
const sealX = x, sealY = y + (tiny ? 1 : 2);
const sealG = ctx.createLinearGradient(0, sealY, 0, sealY + seal);
sealG.addColorStop(0, C.cinnabar);
sealG.addColorStop(1, C.cinnabarDim);
fillRR(ctx, sealX, sealY, seal, seal, tiny ? 5 : 7, sealG);
strokeRR(ctx, sealX + 0.5, sealY + 0.5, seal - 1, seal - 1, tiny ? 5 : 7, alpha(C.brassHi, 0.55), 1);
drawCvGlyph(ctx, 'wave', sealX + seal / 2, sealY + seal / 2, seal * 0.58, C.bone, 1.1);
const tx = sealX + seal + (tiny ? 8 : 13);
const titleSize = tiny ? 19 : (tier === 'lg' ? 34 : 27);
const titleY = y + (tiny ? seal * 0.82 : (tier === 'lg' ? 44 : 36));
if (!tiny) {
txt(ctx, data.kicker || '潮 流 闸 口 · 择 卡', tx, y + 10, tier === 'lg' ? 10 : 9, 'bold', C.brassHi, 'left', FONT.body, w * 0.5);
}
txt(ctx, data.title || '潮流闸口', tx, titleY, titleSize, 'bold', C.bone, 'left', FONT.display, w * 0.55);
if (!tiny && data.subtitle) {
setF(ctx, titleSize, 'bold');
const tw = ctx.measureText(data.title || '潮流闸口').width;
txt(ctx, data.subtitle, tx + tw + 12, titleY - 2, tier === 'lg' ? 11 : 10, '', C.boneDim, 'left', FONT.body, Math.max(40, w * 0.55 - tw - 12));
}
if (tiny && data.hint) {
const hw = Math.min(112, w * 0.3);
const hight = 20;
const hx = tx + (data.titleW || 86) + 7;
fillRR(ctx, hx, y + 6, hw, hight, 4, alpha(C.brass, 0.12));
strokeRR(ctx, hx + 0.5, y + 6.5, hw - 1, hight - 1, 4, alpha(C.brass, 0.5), 1);
txt(ctx, data.hint, hx + hw / 2, y + 6 + hight / 2 + 3.5, 8.5, 'bold', C.brassHi, 'center', FONT.body, hw - 8);
}
const pills = data.pills || [];
const pillH = tiny ? 19 : (tier === 'lg' ? 24 : 21);
const pillFont = tiny ? 8 : (tier === 'lg' ? 10 : 9);
let px = x + w;
const py = y + (tiny ? 13 : (tier === 'lg' ? 10 : 6));
for (let i = pills.length - 1; i >= 0; i--) {
const p = pills[i];
if (tiny && p.hideShort) continue;
const label = String(p.t || '');
setF(ctx, pillFont, '', FONT.body);
const pw = Math.min(tiny ? 96 : 160, ctx.measureText(label).width + (tiny ? 12 : 18));
px -= pw;
if (px < tx + 120) break;
fillRR(ctx, px, py, pw, pillH, 4, p.amber ? alpha(C.brass, 0.10) : alpha(C.ink2, 0.72));
strokeRR(ctx, px + 0.5, py + 0.5, pw - 1, pillH - 1, 4, p.amber ? alpha(C.brass, 0.46) : alpha(C.bone, 0.15), 1);
txt(ctx, label, px + pw / 2, py + pillH / 2 + pillFont * 0.36, pillFont, '', p.amber ? C.brassHi : C.boneDim, 'center', FONT.body, pw - 8);
px -= (tiny ? 4 : 8);
}
}
export function drawLevelupFooterV2(ctx, ft, data = {}) {
const tier = data.tier || 'md';
const tiny = tier === 'sm';
const r = ft.rect;
fillRR(ctx, r.x, r.y, r.w, r.h, tiny ? 6 : 7, alpha(C.ink2, 0.92));
strokeRR(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, tiny ? 6 : 7, alpha(C.bone, 0.12), 1);
const drawBtn = (b, label, glyph, disabled, note = '') => {
const usable = !disabled;
fillRR(ctx, b.x, b.y, b.w, b.h, 5, alpha(C.ink, 0.62));
strokeRR(ctx, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, 5, usable ? alpha(C.bone, 0.22) : alpha(C.bone, 0.12), 1);
const col = usable ? C.boneDim : C.boneFaint;
const fs = tiny ? 9.5 : (tier === 'lg' ? 10.5 : 9.5);
setF(ctx, fs, '', FONT.body);
const lw = ctx.measureText(label).width;
const iconSize = tiny ? 13 : 14;
const totalW = iconSize + (glyph ? 5 : 0) + lw + (note && !tiny ? ctx.measureText(note).width : 0);
let bx = b.x + Math.max(6, (b.w - totalW) / 2);
if (glyph) { drawCvGlyph(ctx, glyph, bx + iconSize / 2, b.y + b.h / 2, iconSize, col, 0.9); bx += iconSize + 5; }
txt(ctx, label, bx, b.y + b.h / 2 + fs * 0.36, fs, '', col, 'left', FONT.body);
if (note && !tiny) {
setF(ctx, fs, '', FONT.body);
const lw2 = ctx.measureText(label).width;
txt(ctx, note, bx + lw2 + 2, b.y + b.h / 2 + fs * 0.36, fs * 0.9, '', C.boneFaint, 'left', FONT.body, Math.max(0, b.x + b.w - (bx + lw2) - 4));
}
};
if (data.reroll) {
const b = data.reroll;
drawBtn(b, b.label || '重抽 1 次', 'refresh', b.disabled, b.note || '');
}
if (data.skip) {
const b = data.skip;
drawBtn(b, b.label || '跳过', 'skip', b.disabled);
}
if (tiny) {
const fs = 8.5;
setF(ctx, fs, 'bold', FONT.body);
const pager = data.pager || '1 / 3';
const pagerW = ctx.measureText(pager).width;
let right = r.x + r.w - 9;
txt(ctx, pager, right, r.y + r.h / 2 + 3.5, fs, '', C.boneDim, 'right', FONT.body);
right -= pagerW + 7;
const dots = data.dots || 3, cur = (data.page || 1) - 1;
for (let i = dots - 1; i >= 0; i--) {
if (i === cur) {
fillRR(ctx, right - 13, r.y + r.h / 2 - 2.5, 13, 5, 2.5, C.brassHi);
right -= 16;
} else {
ctx.fillStyle = alpha(C.bone, 0.26);
ctx.beginPath(); ctx.arc(right - 2.5, r.y + r.h / 2, 2.5, 0, Math.PI * 2); ctx.fill();
right -= 8;
}
}
const hint = data.scrollHint || '滑动看 3 张牌';
txt(ctx, hint, right, r.y + r.h / 2 + 3.5, fs, 'bold', C.brassHi, 'right', FONT.body, Math.max(40, right - (data.skip ? data.skip.x + data.skip.w + 8 : r.x + 120)));
} else {
if (data.build && data.build.length) {
let bx = (data.skip ? data.skip.x + data.skip.w : (data.reroll ? data.reroll.x + data.reroll.w : r.x)) + 12;
const by = r.y + r.h / 2;
txt(ctx, '本局构筑', bx, by + 3.5, 9, '', C.boneDim, 'left', FONT.body);
bx += 40;
for (const it of data.build.slice(0, 5)) {
const s = tier === 'lg' ? 24 : 20;
if (bx + s + 34 > r.x + r.w - 120) break;
const ir = { x: bx, y: by - s / 2, w: s, h: s };
const img = data.getImage ? data.getImage(it.iconId) : null;
drawIconBox(ctx, img, ir, { radius: 4, border: alpha(C.brass, 0.42) });
fillRR(ctx, bx + s - 11, by + s / 2 - 11, 11, 11, 2, C.brass);
txt(ctx, String(it.lv || ''), bx + s - 5.5, by + s / 2 - 2.5, 7.5, 'bold', C.ink, 'center', FONT.body);
txt(ctx, String(it.name || ''), bx + s + 4, by + 3.5, 9, '', C.boneDim, 'left', FONT.data, 44);
bx += s + 4 + Math.min(44, ctx.measureText(String(it.name || '')).width) + 6;
}
}
if (data.hint) {
txt(ctx, data.hint, r.x + r.w - 10, r.y + r.h / 2 + 3.5, 9.5, '', C.boneDim, 'right', FONT.body, Math.max(50, r.w * 0.34));
}
}
if (data.notice) {
txt(ctx, data.notice, r.x + r.w / 2, r.y - 6, 10, 'bold', C.cinnabarHi, 'center', FONT.body, r.w - 20);
}
}
export function drawScrollFade(ctx, scrollRect) {
const g1 = ctx.createLinearGradient(0, scrollRect.y, 0, scrollRect.y + 10);
g1.addColorStop(0, alpha(C.inkWash, 0.55));
g1.addColorStop(1, alpha(C.inkWash, 0));
ctx.fillStyle = g1;
ctx.fillRect(scrollRect.x, scrollRect.y, scrollRect.w, 10);
const y2 = scrollRect.y + scrollRect.h - 12;
const g2 = ctx.createLinearGradient(0, y2, 0, scrollRect.y + scrollRect.h);
g2.addColorStop(0, alpha(C.inkWash, 0));
g2.addColorStop(1, alpha(C.inkWash, 0.62));
ctx.fillStyle = g2;
ctx.fillRect(scrollRect.x, y2, scrollRect.w, 12);
}
