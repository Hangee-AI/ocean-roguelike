// P20「墨海手记」视觉规范：令牌唯一来源 js/design/tokens.js。
// 这里保留旧 E1 字段名做兼容映射，所有值都从令牌派生，不再出现旧深绿/铜绿散值。
import { COLOR as C, alpha } from './design/tokens.js';
import { InkCard, PaperCard, PrimaryButton, SecondaryButton, cutPath, seal as drawSeal } from './design/components.js';

const BRASS_RGB = [217, 164, 65];
const BONE_RGB = [240, 230, 210];
const CINNABAR_RGB = [201, 75, 58];
const WAVE_RGB = [74, 158, 147];

export const E1 = Object.freeze({
  bg: C.ink,
  bg2: C.ink2,
  panel: C.ink2,
  panelHi: C.tide,
  wood: C.ink3,
  woodHi: C.tideDim,
  accent: C.brass,
  accentHi: C.brassHi,
  paper: C.bone,
  ink: C.bone,
  inkSoft: C.boneDim,
  note: C.boneFaint,
  dim: C.boneFaint,
  danger: C.cinnabar,
  bright: C.bone,
  wave: C.wave,
  brass: C.brass,
  brassHi: C.brassHi,
  cinnabar: C.cinnabar,
  line: alpha(C.brass, 0.28),
  lineStrong: alpha(C.brass, 0.50),
  rim: alpha(C.bone, 0.14),
  accentA: (a) => `rgba(${BRASS_RGB[0]},${BRASS_RGB[1]},${BRASS_RGB[2]},${a})`,
  accentHiA: (a) => `rgba(${BRASS_RGB[0]},${BRASS_RGB[1]},${BRASS_RGB[2]},${a})`,
  paperA: (a) => `rgba(${BONE_RGB[0]},${BONE_RGB[1]},${BONE_RGB[2]},${a})`,
  dangerA: (a) => `rgba(${CINNABAR_RGB[0]},${CINNABAR_RGB[1]},${CINNABAR_RGB[2]},${a})`,
  inkA: (a) => `rgba(${BONE_RGB[0]},${BONE_RGB[1]},${BONE_RGB[2]},${a})`,
  darkA: (a) => alpha(C.ink, a),
  waveA: (a) => `rgba(${WAVE_RGB[0]},${WAVE_RGB[1]},${WAVE_RGB[2]},${a})`,
});

export const MOTION = {
  fast: 0.12,
  panel: 0.2,
  page: 0.36,
  easeOut(k) {
    const x = Math.max(0, Math.min(1, k));
    return 1 - (1 - x) * (1 - x) * (1 - x);
  },
};

// 兼容旧导入（其他模块仍读 UI 常量）
export const UI = {
  radius: { panel: 3, card: 2, pill: 2 },
  line: { panel: 1, card: 1 },
  fill: { panel: E1.panel, card: E1.panelHi },
  stroke: { panel: E1.line, card: E1.line },
  shadow: { alpha: 0.45, oy: 3 },
  overlay: alpha(C.inkWash, 0.92),
};

// ── 全局文字缩放（设置：标准 / 大 / 特大）──
// 通过包装 Canvas 2D 上下文的 font setter 实现，所有直接写 ctx.font 的旧代码也一起缩放。
let uiScale = 1;
export function setUiScale(v) {
  const n = Number(v);
  uiScale = Number.isFinite(n) && n > 0 ? Math.min(1.6, Math.max(0.8, n)) : 1;
}
export function getUiScale() { return uiScale; }

export function patchContext(ctx) {
  if (!ctx || ctx.__e1FontPatched) return;
  try {
    let proto = Object.getPrototypeOf(ctx);
    let desc = null;
    for (let i = 0; i < 4 && proto && !desc; i++) {
      desc = Object.getOwnPropertyDescriptor(proto, 'font');
      proto = Object.getPrototypeOf(proto);
    }
    if (!desc || !desc.get || !desc.set) return;
    let raw = desc.get.call(ctx);
    Object.defineProperty(ctx, 'font', {
      configurable: true,
      get() { return raw; },
      set(v) {
        raw = String(v);
        try {
          const s = uiScale;
          const scaled = s === 1 ? raw : raw.replace(/(\d+(?:\.\d+)?)px/g,
            (m, n) => `${Math.round(parseFloat(n) * s * 10) / 10}px`);
          desc.set.call(ctx, scaled);
        } catch (e) { /* 非标准上下文退回原样 */ }
      },
    });
    ctx.__e1FontPatched = true;
  } catch (e) { /* 迷你游戏上下文不支持属性覆盖时忽略，文字缩放退化为 HUD 局部 */ }
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// 墨海面板：统一走组件库 InkCard（深墨 + 黄铜细边），不再画旧深绿半透明框。
export function drawPanel(ctx, x, y, w, h, opts = {}) {
  if (opts.tone === 'paper') {
    PaperCard(ctx, { x, y, w, h }, {
      fill: opts.fill, stroke: opts.stroke, active: !!opts.active, cut: opts.r == null ? 8 : opts.r,
      shadow: opts.offset !== false, alpha: opts.alpha, nails: opts.nails,
    });
    return;
  }
  InkCard(ctx, { x, y, w, h }, {
    fill: opts.fill, stroke: opts.stroke, active: !!opts.active,
    cut: opts.r == null ? 8 : Math.min(12, Math.max(4, opts.r)),
    shadow: opts.offset !== false, alpha: opts.alpha, nails: opts.nails, innerLine: opts.innerLine,
  });
}

// 兼容旧调用
export function panel(ctx, x, y, w, h, opts = {}) {
  drawPanel(ctx, x, y, w, h, opts);
}

export function drawCard(ctx, x, y, w, h, opts = {}) {
  if (opts.paper) {
    PaperCard(ctx, { x, y, w, h }, {
      active: !!opts.active, alpha: opts.alpha, shadow: opts.offset !== false,
      cut: opts.r == null ? 8 : opts.r,
    });
    return;
  }
  InkCard(ctx, { x, y, w, h }, {
    active: !!opts.active, alpha: opts.alpha, shadow: opts.offset !== false,
    cut: opts.r == null ? 8 : opts.r, innerLine: true,
  });
}

export function drawDivider(ctx, x, y, w, a = 0.28) {
  ctx.save();
  ctx.fillStyle = alpha(C.brass, a * 0.9);
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(0, w), 1);
  ctx.restore();
}

// 统一按钮：主按钮 brass / 次级纸墨描边；旧调用仍可用
export function drawButton(ctx, b, label, opts = {}) {
  const style = opts.style || 'ghost';
  const disabled = !!opts.disabled || style === 'disabled';
  const state = disabled ? 'disabled' : (opts.pressed ? 'pressed' : (opts.focused ? 'focused' : 'default'));
  if (style === 'primary') {
    PrimaryButton(ctx, b, { label, sub: opts.sub, state, labelSize: opts.size || 14, icon: opts.icon, arrow: opts.arrow !== false });
  } else {
    SecondaryButton(ctx, b, {
      label, tone: opts.tone || 'dark', state, size: opts.size || 13,
      icon: opts.icon, arrow: opts.arrow, borderAlpha: style === 'danger' ? 0.4 : 0.62,
    });
  }
}

// 标签：纸签/朱砂印风格（返回绘制宽度）
export function drawTag(ctx, text, x, y, opts = {}) {
  const size = opts.size || 10;
  const tone = opts.tone || 'accent';
  const col = tone === 'danger' ? C.cinnabar : tone === 'paper' ? C.brassHi : tone === 'dim' ? C.boneFaint : C.brass;
  ctx.save();
  ctx.font = `bold ${size}px ${opts.font || "'Noto Serif CJK SC', 'Songti SC', Georgia, serif"}`;
  const tw = Math.ceil(ctx.measureText(String(text)).width);
  const padX = opts.padX == null ? 6 : opts.padX;
  const h = opts.h || (size + 7);
  const w = tw + padX * 2;
  let bx = x;
  if (opts.align === 'right') bx = x - w;
  else if (opts.align === 'center') bx = x - w / 2;
  cutPath(ctx, { x: bx + 0.5, y: y + 0.5, w: w - 1, h: h - 1 }, Math.min(4, h * 0.3));
  ctx.fillStyle = tone === 'danger' ? alpha(C.cinnabar, 0.16) : tone === 'paper' ? alpha(C.brass, 0.16) : alpha(C.brass, 0.12);
  ctx.fill();
  ctx.strokeStyle = tone === 'danger' ? alpha(C.cinnabar, 0.75) : alpha(C.brass, 0.55);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text), bx + w / 2, y + h / 2 + 0.5);
  ctx.restore();
  return w;
}

export function drawBar(ctx, x, y, w, h, ratio, opts = {}) {
  const k = Math.max(0, Math.min(1, Number(ratio) || 0));
  const fill = opts.fill || (opts.danger ? C.cinnabar : C.wave);
  ctx.save();
  ctx.fillStyle = opts.track || C.ink;
  ctx.fillRect(x, y, w, h);
  if (k > 0) {
    ctx.fillStyle = fill;
    ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * k), Math.max(0, h - 2));
  }
  ctx.strokeStyle = opts.stroke || alpha(C.brass, 0.68);
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.restore();
}

// 命中区：默认四周扩 4px 触摸容差；重要操作保证 ≥44px
export function hitBox(b, x, y, pad = 0, min = 0) {
  if (!b) return false;
  let left = b.x - pad, right = b.x + b.w + pad;
  let top = b.y - pad, bottom = b.y + b.h + pad;
  if (min > b.w) { const d = (min - b.w) / 2; left -= d; right += d; }
  if (min > b.h) { const d = (min - b.h) / 2; top -= d; bottom += d; }
  return x >= left && x <= right && y >= top && y <= bottom;
}

// 单色图标缓存：用于 HUD / 物品槽 / 模式图等，保证全界面图标只有单色材质（美术宪法 §5）
const _tintCache = new WeakMap();
function _mkCanvas(w, h) {
  let c = null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) { /* ignore */ }
  if (!c && typeof document !== 'undefined') c = document.createElement('canvas');
  if (!c) return null;
  c.width = Math.max(1, Math.floor(w));
  c.height = Math.max(1, Math.floor(h));
  return c;
}
export function tintImage(img, w, h, color = E1.inkSoft) {
  if (!img) return null;
  const cw = Math.max(1, Math.round(w)), ch = Math.max(1, Math.round(h));
  let m = _tintCache.get(img);
  if (!m) { m = new Map(); _tintCache.set(img, m); }
  const key = `${cw}x${ch}|${color}`;
  let c = m.get(key);
  if (c) return c;
  c = _mkCanvas(cw, ch);
  if (!c) return null;
  const g = c.getContext('2d');
  if (!g) return null;
  g.clearRect(0, 0, cw, ch);
  g.drawImage(img, 0, 0, cw, ch);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.86;
  g.fillStyle = color;
  g.fillRect(0, 0, cw, ch);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  if (m.size > 64) m.clear();
  m.set(key, c);
  return c;
}
