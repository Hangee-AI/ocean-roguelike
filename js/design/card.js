// 「墨海手记」统一卡框系统（P20-04）
// 一个卡框覆盖武器 / 被动 / 召唤 / 补给（道具）/ 进化 / 契约：
//   纸面打底（PaperCard）+ 稀有度边饰（形状 + 文字双线索）+ 图标主视觉位（P20-06 标准）
//   + 名称（≤6 字，固定 20px）+ 一句规则（≤2 行，固定 12px）+ 进化提示（1 行，固定 11px）+ 页脚。
// 约束落在代码里：超出规范只记违规、不缩字号；内容必须改写。
import { COLOR as C, FONT, RADIUS, alpha } from './tokens.js';
import { PaperCard, InkCard, cutPath, brassNail, seal } from './components.js';
import { drawCardIcon } from './icons.js';

export const CARD_SPEC = Object.freeze({
  nameMax: 6,
  ruleMaxLines: 2,
  evoMaxLines: 1,
  nameSize: 20,
  ruleSize: 12,
  evoSize: 11,
  footerSize: 11,
  kindSize: 10,
  raritySize: 10,
  ruleLineH: 17,
  rowRuleLineH: 15,
  hierarchy: Object.freeze(['icon', 'name', 'rule', 'evo', 'footer']),
  // 规则里不允许出现无法折行的长串（ASCII 连续词 > 12）
  longToken: 12,
});

export const CARD_RARITY = Object.freeze({
  common: Object.freeze({ key: 'common', label: '普通', pips: 1, tone: C.paperInkSoft, edge: C.paperShadow }),
  rare: Object.freeze({ key: 'rare', label: '稀有', pips: 2, tone: C.brassDeep, edge: C.brassDim }),
  epic: Object.freeze({ key: 'epic', label: '史诗', pips: 3, tone: C.brassDeep, edge: C.brassDeep }),
  legendary: Object.freeze({ key: 'legendary', label: '传说', pips: 4, tone: C.cinnabarDim, edge: C.cinnabar }),
});

export const CARD_KIND = Object.freeze({
  weapon: Object.freeze({ key: 'weapon', label: '武 器', tone: C.paperInk }),
  passive: Object.freeze({ key: 'passive', label: '被 动', tone: C.paperInkSoft }),
  summon: Object.freeze({ key: 'summon', label: '召 唤', tone: C.waveDim }),
  item: Object.freeze({ key: 'item', label: '补 给', tone: C.waveDim }),
  evolve: Object.freeze({ key: 'evolve', label: '进 化', tone: C.cinnabarDim }),
  encounter: Object.freeze({ key: 'encounter', label: '奇 遇', tone: C.cinnabarDim }),
  hullmod: Object.freeze({ key: 'hullmod', label: '改 造', tone: C.waveDim }),
  contract: Object.freeze({ key: 'contract', label: '契 约', tone: C.cinnabarDim }),
});

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function setText(ctx, size, weight = '', family = FONT.display) {
  ctx.font = `${weight ? `${weight} ` : ''}${size}px ${family}`;
}

function text(ctx, str, x, y, size, weight, color, align = 'left', family = FONT.display) {
  setText(ctx, size, weight, family);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(str == null ? '' : str), Math.round(x), Math.round(y));
}

// 纯中文/混排按字折行；返回 { lines, overflow }，不依赖 Canvas 压缩字号
export function wrapCardLines(ctx, str, maxW, maxLines, size = CARD_SPEC.ruleSize, weight = '') {
  setText(ctx, size, weight);
  const chars = Array.from(String(str || ''));
  const lines = [];
  let i = 0;
  while (i < chars.length && lines.length < maxLines) {
    let line = '';
    while (i < chars.length && ctx.measureText(line + chars[i]).width <= maxW) {
      line += chars[i++];
    }
    if (!line) line = chars[i++];
    lines.push(line);
  }
  return { lines, overflow: i < chars.length };
}

export function normalizeCardName(raw) {
  let s = String(raw == null ? '' : raw).trim();
  s = s.replace(/^获得\s*/, '');
  s = s.replace(/^(?:分支)?进化\s*[·:：]\s*/, '');
  s = s.replace(/\s*·\s*/g, '·');
  return s;
}

// 静态 + 实测规范检查（名称 ≤6 字 / 规则 ≤2 行 / 进化提示 1 行 / 无超长不换行词）
export function checkCardSpec(ctx, view, opts = {}) {
  const violations = [];
  const name = String(view.name || '');
  const nameChars = Array.from(name);
  if (!nameChars.length) violations.push({ field: 'name', reason: 'empty' });
  if (nameChars.length > CARD_SPEC.nameMax) {
    violations.push({ field: 'name', reason: `len ${nameChars.length}>${CARD_SPEC.nameMax}`, value: name });
  }
  const rule = String(view.rule || '');
  if (!rule) violations.push({ field: 'rule', reason: 'empty' });
  const tokenHit = rule.match(/[A-Za-z0-9_/%+.:-]{13,}/);
  if (tokenHit) violations.push({ field: 'rule', reason: 'long-token', value: tokenHit[0] });
  if (view.evo != null && String(view.evo).length) {
    const ev = String(view.evo);
    if (/\n/.test(ev)) violations.push({ field: 'evo', reason: 'multiline' });
  } else if (!opts.allowEmptyEvo) {
    violations.push({ field: 'evo', reason: 'empty' });
  }
  const m = opts.metrics || null;
  if (ctx && m) {
    setText(ctx, CARD_SPEC.nameSize, 'bold');
    if (ctx.measureText(nameChars.slice(0, CARD_SPEC.nameMax).join('')).width > m.nameW + 0.5) {
      violations.push({ field: 'name', reason: 'width', value: name });
    }
    const rw = opts.ruleW || m.ruleW;
    if (rw > 0) {
      const w = wrapCardLines(ctx, rule, rw, CARD_SPEC.ruleMaxLines, CARD_SPEC.ruleSize);
      if (w.overflow) violations.push({ field: 'rule', reason: 'lines>2', value: rule });
    }
    const ew = opts.evoW || m.evoW;
    if (ew > 0 && view.evo) {
      setText(ctx, CARD_SPEC.evoSize, 'bold');
      if (ctx.measureText(String(view.evo)).width > ew + 0.5) {
        violations.push({ field: 'evo', reason: 'width>1line', value: String(view.evo) });
      }
    }
  }
  return { ok: violations.length === 0, violations };
}

export function drawRarityEdge(ctx, b, key, toneOverride = null) {
  const rr = CARD_RARITY[key] || CARD_RARITY.common;
  const tone = toneOverride || rr.edge;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  ctx.save();
  // 外框：稀有度由线宽/内线/角饰形状区分，颜色只是辅助（色弱可辨）
  const baseCut = Math.max(0, RADIUS.cut - 1);
  cutPath(ctx, { x: b.x + 1.5, y: b.y + 1.5, w: b.w - 3, h: b.h - 3 }, baseCut);
  ctx.strokeStyle = alpha(tone, key === 'common' ? 0.55 : 0.92);
  ctx.lineWidth = key === 'legendary' ? 2.2 : key === 'epic' ? 1.7 : key === 'rare' ? 1.4 : 1;
  ctx.stroke();
  if (key !== 'common') {
    cutPath(ctx, { x: b.x + 6, y: b.y + 6, w: b.w - 12, h: b.h - 12 }, Math.max(0, baseCut - 4));
    ctx.strokeStyle = alpha(tone, key === 'legendary' ? 0.55 : 0.34);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const arm = key === 'rare' ? 8 : key === 'epic' ? 12 : key === 'legendary' ? 16 : 0;
  if (arm) {
    const p = key === 'legendary' ? 4 : key === 'epic' ? 5 : 5;
    const lw = key === 'legendary' ? 2.4 : key === 'epic' ? 2 : 1.6;
    const corners = [
      [b.x + p, b.y + p, 1, 1],
      [b.x + b.w - p, b.y + p, -1, 1],
      [b.x + p, b.y + b.h - p, 1, -1],
      [b.x + b.w - p, b.y + b.h - p, -1, -1],
    ];
    ctx.strokeStyle = alpha(tone, 0.95);
    ctx.lineWidth = lw;
    for (const [px, py, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(px + sx * arm, py);
      ctx.lineTo(px, py);
      ctx.lineTo(px, py + sy * arm);
      ctx.stroke();
    }
  }
  if (key === 'legendary') {
    // 传说：上下中央菱形刻记（非颜色线索）
    for (const [px, py] of [[cx, b.y + 1], [cx, b.y + b.h - 1]]) {
      ctx.fillStyle = C.cinnabar;
      ctx.beginPath();
      ctx.moveTo(px, py - 4); ctx.lineTo(px + 4, py); ctx.lineTo(px, py + 4); ctx.lineTo(px - 4, py);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (key === 'epic') {
    // 史诗：左右两侧双刻度（非颜色线索）
    ctx.strokeStyle = alpha(tone, 0.8);
    ctx.lineWidth = 1.4;
    for (const px of [b.x + 2, b.x + b.w - 2]) {
      ctx.beginPath();
      ctx.moveTo(px, cy - 12); ctx.lineTo(px, cy - 4);
      ctx.moveTo(px, cy + 4); ctx.lineTo(px, cy + 12);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function backFace(ctx, b, opts = {}) {
  InkCard(ctx, b, {
    cut: 10, fill: C.ink2, stroke: alpha(C.brass, 0.78), innerLine: true,
    nails: true, nailR: 2.2, shadow: opts.shadow !== false,
  });
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  ctx.save();
  ctx.strokeStyle = alpha(C.brass, 0.38);
  ctx.lineWidth = 1;
  for (let l = 0; l < 2; l++) {
    const y0 = cy + (l === 0 ? -16 : 16);
    ctx.beginPath();
    for (let x = -28; x <= 28; x += 7) {
      const yy = y0 + Math.sin(x * 0.16 + l * 1.6) * 3.2;
      if (x === -28) ctx.moveTo(cx + x, yy); else ctx.lineTo(cx + x, yy);
    }
    ctx.stroke();
  }
  ctx.restore();
  seal(ctx, cx, cy, Math.min(40, Math.max(24, Math.min(b.w, b.h) * 0.24)), '择', { alpha: 0.82, rotate: -0.04 });
}

// 统一卡框：返回 layout（供命中/探针/规范检查读取）
export function CardFrame(ctx, r, view, opts = {}) {
  const b = { x: r.x, y: r.y, w: r.w, h: r.h };
  const row = opts.layout === 'row';
  const state = opts.state || 'default';
  const pressed = state === 'pressed';
  const selected = state === 'selected';
  const disabled = state === 'disabled';
  const rarityKey = CARD_RARITY[view.rarity] ? view.rarity : 'common';
  const rr = CARD_RARITY[rarityKey];
  const kindKey = CARD_KIND[view.kind] ? view.kind : 'weapon';
  const kk = CARD_KIND[kindKey];
  // P21-01 v1.1 视觉回暗黑电影感：升级/奇遇面板用深墨卡面，不再用米白纸卡
  const dark = !!opts.dark;
  const darkEdge = { common: C.brassDim, rare: C.brass, epic: C.brassHi, legendary: C.cinnabarHi }[rarityKey] || C.brass;
  const rarTone = dark ? (rarityKey === 'legendary' ? C.cinnabarHi : rarityKey === 'common' ? C.boneDim : C.brassHi) : rr.tone;
  const fg = dark ? C.bone : C.paperInk;
  const fgSoft = dark ? C.boneDim : C.paperInkSoft;
  const appear = opts.appear == null ? 1 : clamp(opts.appear, 0, 1);
  const flip = opts.flip !== false && appear < 1;
  const ang = (1 - appear) * Math.PI;
  const face = appear < 0.5 && opts.flip !== false ? 'back' : 'front';
  const sx = flip ? Math.max(0.04, Math.abs(Math.cos(ang))) : 1;
  const oy = pressed ? 2 : 0;
  const padX = row ? 12 : 14;
  const bandH = row ? 18 : 22;
  const footerH = opts.footerH != null ? opts.footerH : (row ? 24 : 30);
  const nameSize = CARD_SPEC.nameSize;
  const ruleSize = CARD_SPEC.ruleSize;
  const ruleLH = row ? CARD_SPEC.rowRuleLineH : CARD_SPEC.ruleLineH;
  const evoSize = CARD_SPEC.evoSize;

  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  if (flip) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2 + oy;
    ctx.translate(cx, cy);
    ctx.scale(sx, 1);
    ctx.translate(-cx, -cy);
  }
  if (oy) ctx.translate(0, oy);

  if (face === 'back') {
    backFace(ctx, b, { shadow: opts.shadow !== false });
    ctx.restore();
    return { rect: b, face: 'back', state, stateKey: state, kind: kindKey, rarity: rarityKey, layout: row ? 'row' : 'column' };
  }

  // 卡面打底：P21 v1.1 升级面板用深墨 InkCard（暗黑电影感）；其余仍用 paper 手记
  if (dark) {
    InkCard(ctx, b, {
      cut: 10,
      fill: selected ? C.tide : (pressed ? C.ink3 : (disabled ? C.ink : (view.kind === 'encounter' ? C.ink3 : C.ink2))),
      stroke: alpha(darkEdge, keyAlpha(rarityKey)),
      innerLine: true, grain: true, nails: false,
      shadow: opts.shadow !== false && !pressed,
      lineWidth: rarityKey === 'legendary' ? 1.8 : 1.2,
    });
  } else {
    const fill = selected ? C.paper : (pressed ? C.paperHi : (disabled ? C.paperDim : (view.kind === 'evolve' ? C.paperHi : C.paper)));
    PaperCard(ctx, b, {
      cut: 10, fill, stroke: alpha(rr.edge, keyAlpha(rarityKey)),
      shadow: opts.shadow !== false && !pressed,
      grainLines: row ? 6 : 8, stains: 1, nails: false,
      lineWidth: rarityKey === 'legendary' ? 1.6 : 1.1,
    });
  }
  // P20-06 卡框接入 P20-10 图集：按稀有度懒加载（首次遇到该稀有度才拉对应图集）；
  // 图集未就绪/加载失败时保留原有矢量边饰兜底，保证首帧与离线都不空白。
  let atlasFrameDrawn = false;
  // 暗黑电影感卡面不走 P20 米白纸卡图集框（其粗金底条/角饰会盖掉深墨卡面），改用矢量黄铜细边
  if (!dark && opts.atlas && typeof opts.atlas.draw9Slice === 'function') {
    const frameId = `card_${rarityKey}/card_frame_${rarityKey}`;
    atlasFrameDrawn = opts.atlas.draw9Slice(ctx, frameId, b.x, b.y, b.w, b.h, {
      alpha: disabled ? 0.68 : (pressed ? 0.9 : 1),
    });
  }
  if (!atlasFrameDrawn) drawRarityEdge(ctx, b, rarityKey, dark ? darkEdge : null);

  // 顶带：卡种 + 稀有度（文字 + 点数），色弱不靠色
  ctx.save();
  cutPath(ctx, b, 10);
  ctx.clip();
  ctx.fillStyle = dark ? alpha(C.ink, 0.72) : alpha(C.paperShadow, selected ? 0.18 : 0.26);
  ctx.fillRect(b.x, b.y, b.w, bandH);
  ctx.fillStyle = dark ? alpha(C.brass, 0.34) : alpha(C.paperShadow, 0.72);
  ctx.fillRect(b.x, b.y + bandH - 1, b.w, 1);
  ctx.restore();

  const bandBase = b.y + bandH / 2 + 3.5;
  text(ctx, kk.label, b.x + padX, bandBase, CARD_SPEC.kindSize, 'bold', dark ? alpha(C.brassHi, 0.92) : kk.tone);
  // 稀有度：pips + 文案（从右往左排，避免压到标题）
  setText(ctx, CARD_SPEC.raritySize, 'bold');
  const rarW = ctx.measureText(rr.label).width;
  const pipW = rr.pips * 5;
  const rarRight = b.x + b.w - padX;
  text(ctx, rr.label, rarRight - pipW, bandBase, CARD_SPEC.raritySize, 'bold', rarTone, 'right');
  for (let i = 0; i < rr.pips; i++) {
    const px = rarRight - pipW + 1 + i * 5;
    const py = b.y + bandH / 2 - 2;
    ctx.save();
    ctx.fillStyle = rarTone;
    ctx.beginPath();
    ctx.moveTo(px + 1.6, py - 2); ctx.lineTo(px + 3.4, py); ctx.lineTo(px + 1.6, py + 2); ctx.lineTo(px - 0.2, py);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  if (view.p18New) {
    ctx.save();
    ctx.translate(b.x + b.w / 2, b.y + bandH / 2);
    ctx.fillStyle = C.cinnabar;
    cutPath(ctx, { x: -10, y: -7, w: 20, h: 14 }, 3);
    ctx.fill();
    text(ctx, '新', 0, 3.5, 9, 'bold', C.paper, 'center');
    ctx.restore();
  }

  // ── 布局槽（列 / 行共用同一层级顺序：图标→名称→规则→进化→页脚）──
  let iconSize, iconCX, iconCY, nameX, nameY, ruleX, ruleY, ruleW, evoX, evoY, evoW, evoH, footerY;
  const reserved = opts.bottomReserve || 0;
  const footerDividerY = b.y + b.h - footerH - reserved;
  if (row) {
    const usableH = b.h - bandH - footerH - (opts.bottomReserve || 0);
    iconSize = clamp(usableH - 16, 44, 72);
    iconCX = b.x + padX + iconSize / 2;
    iconCY = b.y + bandH + usableH / 2;
    const tx = b.x + padX + iconSize + 12;
    const tw = b.x + b.w - padX - tx;
    nameX = tx;
    nameY = b.y + bandH + 24;
    ruleX = tx;
    ruleY = nameY + 17;
    ruleW = tw;
    evoX = tx;
    evoH = 20;
    evoY = b.y + b.h - footerH - 26 - 6;
    evoW = tw;
    footerY = b.y + b.h - 8;
  } else {
    const core = b.h - bandH - footerH - reserved;
    const fixed = 10 + 26 + nameSize + 8 + (ruleLH * CARD_SPEC.ruleMaxLines) + 12 + 22 + 10;
    iconSize = clamp(Math.round((core - fixed) * 0.78), 48, 96);
    const spare = Math.max(0, core - fixed - iconSize);
    const topExtra = Math.floor(spare * 0.32);
    const midExtra = spare - topExtra;
    const iconTop = b.y + bandH + 10 + topExtra;
    iconCX = b.x + b.w / 2;
    iconCY = iconTop + iconSize / 2;
    nameX = b.x + b.w / 2;
    nameY = iconTop + iconSize + 26;
    ruleX = b.x + padX;
    ruleY = nameY + 20;
    ruleW = b.w - padX * 2;
    evoX = b.x + padX;
    evoH = 22;
    evoY = ruleY + ruleLH * CARD_SPEC.ruleMaxLines + 12 + midExtra;
    evoW = b.w - padX * 2;
    footerY = footerDividerY + 19;
  }

  // 图标主视觉位：方形版位 + 四角定位线（不是圆团/光圈）；P20-06/P20-01/线描兜底
  const iconColor = dark
    ? (view.kind === 'evolve' || view.kind === 'encounter' ? C.cinnabarHi : C.bone)
    : (selected ? C.paperInkSoft : (view.kind === 'evolve' ? C.cinnabarDim : C.paperInk));
  ctx.save();
  const ir = iconSize * 0.5;
  ctx.strokeStyle = dark ? alpha(C.brass, 0.55) : alpha(C.paperShadow, 0.65);
  ctx.lineWidth = 1;
  const tick = Math.max(5, iconSize * 0.09);
  for (const [sx2, sy2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = iconCX + sx2 * (ir + 5), py = iconCY + sy2 * (ir + 5);
    ctx.beginPath();
    ctx.moveTo(px - sx2 * tick, py); ctx.lineTo(px, py); ctx.lineTo(px, py - sy2 * tick);
    ctx.stroke();
  }
  ctx.restore();
  const iconKind = view.icon || (view.kind === 'evolve' ? 'evolve' : view.id);
  drawCardIcon(ctx, iconKind, iconCX, iconCY, iconSize, iconColor, {
    strokeWidth: 1.6,
    fallback: opts.iconFallback,
    monogram: opts.monogram || view.monogram || Array.from(String(view.name || '?'))[0],
  });
  if (view.kind === 'evolve' && view.baseId) {
    // 进化承接：原武器小方章（木刻线描，方章非圆团）
    const br = Math.max(9, iconSize * 0.17);
    const bx = iconCX + iconSize * 0.46, by = iconCY - iconSize * 0.34;
    ctx.save();
    ctx.strokeStyle = alpha(C.cinnabar, 0.72);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx - br - 6, by); ctx.lineTo(bx - br - 2, by);
    ctx.stroke();
    cutPath(ctx, { x: bx - br, y: by - br, w: br * 2, h: br * 2 }, 3);
    ctx.fillStyle = C.paperHi;
    ctx.fill();
    ctx.strokeStyle = C.cinnabar;
    ctx.stroke();
    ctx.restore();
    drawCardIcon(ctx, view.baseId, bx, by, br * 1.55, C.paperInk, {
      strokeWidth: 1.4, fallback: opts.iconFallback, monogram: Array.from(String(view.baseName || '?'))[0],
    });
  }

  // 名称：固定 20px 粗体，不缩字号；超 6 字已被规范层拦截并截断显示
  const nameShown = Array.from(String(view.name || '')).slice(0, CARD_SPEC.nameMax).join('');
  const nameAlign = row ? 'left' : 'center';
  text(ctx, nameShown, nameX, nameY, nameSize, 'bold', fg, nameAlign);

  // 规则：固定 12px，最多 2 行；超行只记违规，不缩字号
  const wrapped = wrapCardLines(ctx, view.rule, ruleW, CARD_SPEC.ruleMaxLines, ruleSize);
  const ruleColor = dark ? C.boneDim : fgSoft;
  for (let i = 0; i < wrapped.lines.length; i++) {
    text(ctx, wrapped.lines[i], ruleX, ruleY + i * ruleLH, ruleSize, '', ruleColor, 'left');
  }

  // 进化提示：1 行墨线签（固定 11px，不缩字号、不换行）
  const evoTone = dark
    ? (view.evoTone === 'ready' ? C.cinnabarHi
      : view.evoTone === 'oneAway' ? C.brassHi
        : view.evoTone === 'evolved' ? C.waveHi : alpha(C.bone, 0.72))
    : (view.evoTone === 'ready' ? C.cinnabarDim
      : view.evoTone === 'oneAway' ? C.brassDeep
        : view.evoTone === 'evolved' ? C.waveDim : C.paperInkSoft);
  const evoText = String(view.evo || '');
  ctx.save();
  cutPath(ctx, { x: evoX, y: evoY, w: evoW, h: evoH }, 5);
  ctx.fillStyle = dark
    ? (view.evoTone === 'ready' ? alpha(C.cinnabar, 0.24)
      : view.evoTone === 'oneAway' ? alpha(C.brass, 0.16)
        : alpha(C.ink, 0.55))
    : (view.evoTone === 'ready' ? alpha(C.brass, 0.20)
      : view.evoTone === 'oneAway' ? alpha(C.brass, 0.12)
        : alpha(C.paperHi, 0.55));
  ctx.fill();
  ctx.strokeStyle = dark
    ? (view.evoTone === 'ready' ? alpha(C.brassHi, 0.7)
      : view.evoTone === 'oneAway' ? alpha(C.brass, 0.6)
        : alpha(C.brass, 0.36))
    : (view.evoTone === 'ready' ? alpha(C.cinnabar, 0.55)
      : view.evoTone === 'oneAway' ? alpha(C.brassDeep, 0.55)
        : alpha(C.paperInkSoft, 0.34));
  ctx.lineWidth = view.evoTone === 'ready' ? 1.2 : 1;
  ctx.stroke();
  // 左端箭头刻记（形状线索）
  ctx.fillStyle = evoTone;
  ctx.beginPath();
  const ax = evoX + 8, ay = evoY + evoH / 2;
  ctx.moveTo(ax - 2, ay - 3); ctx.lineTo(ax + 2, ay); ctx.lineTo(ax - 2, ay + 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  setText(ctx, evoSize, view.evoTone === 'ready' || view.evoTone === 'oneAway' ? 'bold' : '');
  const evoAlign = row ? 'left' : 'center';
  const evoTextX = row ? evoX + 16 : evoX + evoW / 2 + 4;
  text(ctx, evoText, evoTextX, evoY + evoH / 2 + 4, evoSize,
    view.evoTone === 'ready' || view.evoTone === 'oneAway' ? 'bold' : '', evoTone, evoAlign);

  // 页脚：等级 / 代价收益
  ctx.fillStyle = dark ? alpha(C.brass, 0.32) : alpha(C.paperShadow, 0.78);
  ctx.fillRect(b.x + padX, footerDividerY, b.w - padX * 2, 1);
  const footText = String(view.footer || opts.footer || '');
  if (footText) {
    const footCol = dark
      ? (view.kind === 'evolve' || view.kind === 'encounter' ? C.cinnabarHi : C.boneDim)
      : (view.kind === 'evolve' ? C.cinnabarDim : C.paperInkSoft);
    text(ctx, footText, row ? b.x + padX : b.x + b.w / 2, footerY, CARD_SPEC.footerSize, 'bold',
      footCol, row ? 'left' : 'center', FONT.data);
  }
  if (view.levelText && row) {
    text(ctx, view.levelText, b.x + b.w - padX, nameY, 11, 'bold', dark ? C.boneDim : C.paperInkSoft, 'right', FONT.data);
  }

  // 选中态：墨色压暗 + 朱砂双框 + 「已选」盖章（盖章动效由 stamp 进度驱动）
  if (selected) {
    ctx.save();
    cutPath(ctx, b, 10);
    ctx.fillStyle = dark ? alpha(C.wave, 0.12) : alpha(C.ink, 0.20);
    ctx.fill();
    cutPath(ctx, { x: b.x + 2.5, y: b.y + 2.5, w: b.w - 5, h: b.h - 5 }, 8);
    ctx.strokeStyle = dark ? C.cinnabarHi : C.cinnabar;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    const k = opts.stamp == null ? 1 : clamp(opts.stamp, 0, 1);
    const ease = 1 - (1 - k) * (1 - k);
    const ss = (row ? 34 : 42) * (1 + (1 - ease) * 0.85);
    // 印章盖在图标位右上（不压名称/规则）；行式盖在左侧图标上
    const scx = row ? iconCX : b.x + b.w - 54;
    const scy = row ? iconCY : b.y + bandH + iconSize / 2 + 4;
    if (k < 1) {
      ctx.save();
      ctx.strokeStyle = alpha(C.cinnabar, 0.55 * (1 - k));
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(scx, scy, ss * 0.62 + k * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    seal(ctx, scx, scy, ss, opts.stampText || '已选', { alpha: 0.96 * Math.min(1, 0.35 + k), rotate: -0.05 });
  } else if (disabled) {
    ctx.save();
    cutPath(ctx, b, 10);
    ctx.fillStyle = dark ? alpha(C.inkWash, 0.5) : alpha(C.paperShadow, 0.34);
    ctx.fill();
    ctx.restore();
  } else if (pressed) {
    ctx.save();
    cutPath(ctx, b, 10);
    ctx.fillStyle = alpha(C.brassHi, dark ? 0.12 : 0.16);
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = alpha(C.shadow, 0.16);
    ctx.fillRect(b.x, b.y, b.w, 4);
    ctx.restore();
    ctx.save();
    cutPath(ctx, { x: b.x + 1, y: b.y + 1, w: b.w - 2, h: b.h - 2 }, 9);
    ctx.strokeStyle = alpha(C.brassHi, 0.98);
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  // 角钉点缀（纸面手记）
  if (opts.nails) {
    brassNail(ctx, b.x + 10, b.y + b.h - 10, 2, { alpha: 0.8 });
    brassNail(ctx, b.x + b.w - 10, b.y + b.h - 10, 2, { alpha: 0.8 });
  }

  ctx.restore();
  return {
    rect: b,
    face: 'front',
    layout: row ? 'row' : 'column',
    state,
    stateKey: state,
    kind: kindKey,
    rarity: rarityKey,
    name: nameShown,
    nameRect: { x: row ? nameX : b.x + padX, y: nameY - nameSize, w: row ? ruleW : b.w - padX * 2, h: nameSize + 4 },
    iconRect: { x: iconCX - iconSize / 2, y: iconCY - iconSize / 2, w: iconSize, h: iconSize },
    ruleRect: { x: ruleX, y: ruleY - ruleSize, w: ruleW, h: ruleLH * CARD_SPEC.ruleMaxLines },
    evoRect: { x: evoX, y: evoY, w: evoW, h: evoH },
    footerRect: { x: b.x + padX, y: footerDividerY + 2, w: b.w - padX * 2, h: footerH - 4 },
    lines: wrapped.lines,
    ruleText: String(view.rule || ''),
    evoText,
    nameSize,
    ruleSize,
    evoSize,
    ruleOverflow: wrapped.overflow,
    violations: checkCardSpec(ctx, view, {
      metrics: { nameW: row ? ruleW * 0.55 : b.w - padX * 2, ruleW, evoW: evoW - 14 },
      ruleW: ruleW, evoW: evoW - 14,
      allowEmptyEvo: opts.allowEmptyEvo,
    }).violations,
  };
}

function keyAlpha(key) {
  if (key === 'common') return 0.75;
  if (key === 'rare') return 0.85;
  if (key === 'epic') return 0.95;
  return 0.95;
}
