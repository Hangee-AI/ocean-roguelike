// E1 视觉规范（docs/art-bible.md）：统一组件与 token。
// 所有一级/二级界面共用：扁平面板、单一铜绿高亮、左上主光、无通用渐变、无彩图标、无大模糊投影。
export const E1 = Object.freeze({
  bg: '#04100F',
  bg2: '#081A18',
  panel: '#0B201C',
  panelHi: '#102A24',
  wood: '#2A1E14',
  woodHi: '#3A2A1C',
  accent: '#6FAF98',
  accentHi: '#8FC4B0',
  paper: '#D8C7A4',
  ink: '#D6E2DC',
  inkSoft: '#B9C9C2',
  note: '#A0B2AA',
  dim: '#73857E',
  danger: '#B4655A',
  bright: '#E2ECE7',
  line: 'rgba(150,180,168,0.28)',
  lineStrong: 'rgba(150,180,168,0.46)',
  rim: 'rgba(143,196,176,0.22)',
  accentA: (a) => `rgba(111,175,152,${a})`,
  accentHiA: (a) => `rgba(143,196,176,${a})`,
  paperA: (a) => `rgba(216,199,164,${a})`,
  dangerA: (a) => `rgba(180,101,90,${a})`,
  inkA: (a) => `rgba(214,226,220,${a})`,
  darkA: (a) => `rgba(4,16,15,${a})`,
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
  overlay: 'rgba(4,16,15,0.92)',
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

// 扁平 E1 面板：实底 + 1px 暗边 + 偏移 3px 暗底；受光只在上/左缘。
export function drawPanel(ctx, x, y, w, h, opts = {}) {
  const r = opts.r == null ? 3 : Math.max(0, Math.min(6, opts.r));
  const fill = opts.fill || (opts.active ? E1.panelHi : E1.panel);
  const stroke = opts.stroke || (opts.active ? E1.accentA(0.72) : E1.line);
  const base = opts.offset !== false;
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
  if (base) {
    roundRect(ctx, x, y + 3, w, h, r);
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fill();
  }
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  // 左上受光：只画两条 1px 亮边，不发光
  ctx.fillStyle = opts.active ? E1.accentA(0.35) : E1.rim;
  ctx.fillRect(x + r, y + 0.5, Math.max(0, w - r * 2), 1);
  ctx.fillRect(x + 0.5, y + r, 1, Math.max(0, h - r * 2));
  // 右下背光暗边
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(x + r, y + h - 1, Math.max(0, w - r * 2), 1);
  ctx.fillRect(x + w - 1, y + r, 1, Math.max(0, h - r * 2));
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0, r - 0.5));
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (opts.active) {
    ctx.fillStyle = E1.accent;
    ctx.fillRect(x, y + Math.min(8, h * 0.18), 2, Math.max(0, h - Math.min(16, h * 0.36)));
  }
  ctx.restore();
}

// 兼容旧调用
export function panel(ctx, x, y, w, h, opts = {}) {
  drawPanel(ctx, x, y, w, h, opts);
}

export function drawCard(ctx, x, y, w, h, opts = {}) {
  drawPanel(ctx, x, y, w, h, {
    r: opts.r == null ? 2 : 2,
    fill: opts.active ? E1.panelHi : E1.bg2,
    stroke: opts.active ? E1.accentA(0.58) : E1.line,
    active: !!opts.active,
    offset: opts.offset === true,
    alpha: opts.alpha,
  });
}

export function drawDivider(ctx, x, y, w, alpha = 0.28) {
  ctx.save();
  ctx.fillStyle = `rgba(150,180,168,${alpha})`;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(0, w), 1);
  ctx.restore();
}

// 统一按钮：primary / secondary / ghost / danger / ad / disabled
export function drawButton(ctx, b, label, opts = {}) {
  const style = opts.style || 'ghost';
  const size = opts.size || 13;
  const press = !!opts.pressed;
  const disabled = !!opts.disabled || style === 'disabled';
  const x = b.x, y = b.y + (press ? 1 : 0), w = b.w, h = b.h;
  const r = 2;
  let fill = E1.bg2;
  let line = E1.line;
  let ink = E1.inkSoft;
  let bar = null;
  if (style === 'primary') {
    fill = E1.panelHi; line = E1.accentA(0.72); ink = E1.bright; bar = E1.accent;
  } else if (style === 'secondary') {
    fill = E1.bg2; line = E1.accentA(0.42); ink = E1.accentHi;
  } else if (style === 'ad') {
    fill = E1.woodHi; line = E1.paperA(0.48); ink = E1.paper;
  } else if (style === 'danger') {
    fill = E1.bg2; line = E1.dangerA(0.6); ink = E1.danger;
  } else if (disabled) {
    fill = E1.bg2; line = 'rgba(115,133,126,0.22)'; ink = E1.dim;
  }
  ctx.save();
  if (disabled) ctx.globalAlpha *= 0.55;
  // 偏移暗底，不用模糊影子
  if (!press) {
    roundRect(ctx, x, y + 2, w, h, r);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fill();
  }
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = press ? E1.bg : fill;
  ctx.fill();
  if (bar) {
    ctx.fillStyle = bar;
    ctx.fillRect(x + 1, y + Math.min(6, h * 0.2), 2, Math.max(0, h - Math.min(12, h * 0.4)));
  }
  ctx.fillStyle = 'rgba(143,196,176,0.18)';
  ctx.fillRect(x + 2, y + 0.5, Math.max(0, w - 4), 1);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(x + 2, y + h - 1, Math.max(0, w - 4), 1);
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  ctx.font = `bold ${size}px ${opts.font || "Georgia, 'Songti SC', serif"}`;
  const tx = x + w / 2 + (opts.textOffsetX || 0);
  const ty = y + h / 2 + 1 + (opts.textOffsetY || 0);
  if (opts.maxW) ctx.fillText(String(label), tx, ty, opts.maxW);
  else ctx.fillText(String(label), tx, ty);
  if (opts.sub && h >= 44) {
    ctx.font = `10px ${opts.font || "Georgia, 'Songti SC', serif"}`;
    ctx.fillStyle = E1.note;
    ctx.fillText(String(opts.sub), tx, ty + size * 0.78);
  }
  ctx.restore();
}

// 标签：返回绘制的矩形宽度
export function drawTag(ctx, text, x, y, opts = {}) {
  const size = opts.size || 10;
  const tone = opts.tone || 'accent';
  const col = tone === 'danger' ? E1.danger : tone === 'paper' ? E1.paper : tone === 'dim' ? E1.note : E1.accent;
  ctx.save();
  ctx.font = `bold ${size}px ${opts.font || "Georgia, 'Songti SC', serif"}`;
  const tw = Math.ceil(ctx.measureText(String(text)).width);
  const padX = opts.padX == null ? 6 : opts.padX;
  const h = opts.h || (size + 7);
  const w = tw + padX * 2;
  let bx = x;
  if (opts.align === 'right') bx = x - w;
  else if (opts.align === 'center') bx = x - w / 2;
  roundRect(ctx, bx + 0.5, y + 0.5, w - 1, h - 1, 2);
  ctx.fillStyle = tone === 'danger' ? E1.dangerA(0.14) : tone === 'paper' ? E1.paperA(0.12) : E1.accentA(0.10);
  ctx.fill();
  ctx.strokeStyle = tone === 'danger' ? E1.dangerA(0.58) : tone === 'paper' ? E1.paperA(0.48) : E1.accentA(0.45);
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
  const fill = opts.fill || (opts.danger ? E1.danger : E1.accent);
  const r = opts.r == null ? 1 : opts.r;
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = opts.track || E1.bg;
  ctx.fill();
  if (k > 0) {
    roundRect(ctx, x + 1, y + 1, Math.max(0, (w - 2) * k), Math.max(0, h - 2), r);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
  ctx.strokeStyle = opts.stroke || E1.line;
  ctx.lineWidth = 1;
  ctx.stroke();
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
