// 「墨海手记」局内世界实体编码（P20-05）
// 与 P19-08 的色弱冗余语言直接接上：
//   友方/玩家：骨白 + 黄铜，实线双环 / 尖梭 / 菱形刻线
//   敌方/危险：朱砂 + 纸色斜纹，虚线 / 锯齿 / 三角弹
//   拾取/互物：黄铜 + 旧纸，四角星 / 纸签方牌（四面铜钉）
// 全部只用设计令牌，不再画「圆光球」；低画质档也保留形状与描边。
import { COLOR as C, alpha, FONT } from './tokens.js';
import { cutPath } from './components.js';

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

// 经验拾取：四角罗盘星（普通=浪青，金=黄铜），实线墨边 + 中心菱形芯。
// opts: { gold, fade, pulse, expired }
export function xpMarker(ctx, x, y, base = 5.2, opts = {}) {
  const gold = !!opts.gold;
  const fade = opts.fade == null ? 1 : Math.max(0, Math.min(1, opts.fade));
  const pulse = opts.pulse == null ? 1 : opts.pulse;
  const R = base * (gold ? 1.35 : 1) * pulse;
  const col = gold ? C.brassHi : C.waveHi;
  const core = C.bone;
  ctx.save();
  ctx.globalAlpha *= fade;
  // 墨边垫底：任何海色上都读得出星的轮廓
  star4(ctx, x, y, R * 1.32, R * 0.42);
  ctx.fillStyle = alpha(C.shadow, 0.72);
  ctx.fill();
  // 星体：四角实心 + 黄铜/浪青
  star4(ctx, x, y, R * 1.16, R * 0.34);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.strokeStyle = alpha(C.ink, 0.9);
  ctx.lineWidth = 1.35;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 中心菱形芯（数值/高亮）
  diamond(ctx, x, y, R * 0.46, R * 0.46);
  ctx.fillStyle = core;
  ctx.fill();
  ctx.strokeStyle = alpha(C.ink, 0.82);
  ctx.lineWidth = 1;
  ctx.stroke();
  // 大颗（value>1）加一圈四向铜码，形态上区别于普通星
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

// 可拾取道具方牌：黄铜切角方牌 + 旧纸面 + 四角铜码 + 底部小尖角（地图签读法）。
// 返回图标可绘制区域 { x, y, w, h }，由调用方在牌面上画木刻/图标。
export function itemToken(ctx, x, y, size, opts = {}) {
  const t = opts.t || 0;
  const col = opts.color || C.brassHi;
  const s = size;
  const half = s / 2;
  const bob = opts.bob || 0;
  const cy = y + bob;
  ctx.save();
  ctx.globalAlpha *= opts.alpha == null ? 1 : opts.alpha;
  // 水面投影：菱形影，不做圆光晕
  ctx.save();
  ctx.translate(x, y + 14);
  ctx.scale(1, 0.34);
  diamond(ctx, 0, 0, half * 1.05, half * 1.05);
  ctx.fillStyle = alpha(C.shadow, 0.35);
  ctx.fill();
  ctx.restore();
  // 外牌：墨底切角方牌 + 黄铜粗边
  const cut = Math.max(4, s * 0.16);
  cutPath(ctx, { x: x - half, y: cy - half, w: s, h: s }, cut);
  ctx.fillStyle = C.ink2;
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 纸面内牌：纸签质感，木刻图标画在纸上
  cutPath(ctx, { x: x - half + 4, y: cy - half + 4, w: s - 8, h: s - 8 }, Math.max(2, cut - 2));
  ctx.fillStyle = C.paper;
  ctx.fill();
  ctx.strokeStyle = alpha(C.paperShadow, 0.95);
  ctx.lineWidth = 1;
  ctx.stroke();
  // 四角铜码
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
  // 底部小尖角：可交互/可拾取的地图签读法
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
  // 四面铜钉/刻度：旋转相位缓动，提示可拾取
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

// 玩家子弹（舷炮）：黄铜/骨白尖梭弹，墨边 + 双折尾，替代圆形光球。
// opts: { r, follow, evolved }
export function playerBullet(ctx, x, y, angle, opts = {}) {
  const r = opts.r || 7;
  const heavy = !!opts.heavy;
  const len = r * (heavy ? 3.4 : 2.35);
  const w = r * (heavy ? 1.35 : 1.05);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // 尾焰：两道纸白短线（非圆晕）；裂浪重炮拖更长青白水线
  ctx.globalAlpha *= 0.65;
  ctx.strokeStyle = heavy ? '#bfe8ff' : C.bone;
  ctx.lineWidth = heavy ? 2.0 : 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-len - r * (heavy ? 2.6 : 1.5), -w * 0.34);
  ctx.lineTo(-len * 0.55, -w * 0.14);
  ctx.moveTo(-len - r * (heavy ? 2.2 : 1.1), w * 0.34);
  ctx.lineTo(-len * 0.55, w * 0.14);
  ctx.stroke();
  // 墨边垫底
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.moveTo(len * 0.92, 0);
  ctx.lineTo(-len * 0.38, -w);
  ctx.lineTo(-len * 0.62, 0);
  ctx.lineTo(-len * 0.38, w);
  ctx.closePath();
  ctx.fillStyle = alpha(C.shadow, 0.85);
  ctx.fill();
  // 弹体：骨白 + 黄铜芯（重炮改为青白弹体 + 蓝芯）
  ctx.fillStyle = heavy ? '#dff6ff' : (opts.evolved ? C.brassHi : C.bone);
  ctx.beginPath();
  ctx.moveTo(len * 0.82, 0);
  ctx.lineTo(-len * 0.34, -w * 0.78);
  ctx.lineTo(-len * 0.52, 0);
  ctx.lineTo(-len * 0.34, w * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 黄铜实芯：小菱形
  ctx.fillStyle = heavy ? '#8fe8ff' : (opts.follow ? C.cinnabarHi : C.brass);
  diamond(ctx, len * 0.10, 0, r * 0.58, r * 0.36);
  ctx.fill();
  ctx.strokeStyle = alpha(C.ink, 0.8);
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();
}

// 敌方弹道：与 P19-08 危险语言接上（朱砂 + 虚线/锯齿），形状完全区别于玩家尖梭。
// type: 'water' | 'ink'
export function enemyBullet(ctx, x, y, angle, r, type, t = 0) {
  // P21-12：敌方弹体视觉半径放大 18%（判定半径不变），先垫一层深墨底影，
  // 让朱砂弹在浅水/特效/鱼群上都能被一眼读出。
  r = r * 1.18;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.save();
  ctx.globalAlpha *= 0.52;
  ctx.fillStyle = C.shadow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.62, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (type === 'ink') {
    // 墨弹：五角锯齿墨团 + 朱砂粗描边 + 纸白内刻线
    ctx.globalAlpha *= 0.95;
    // 尾迹：断续墨点（菱形）
    ctx.strokeStyle = alpha(C.cinnabar, 0.5);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, 0);
    ctx.lineTo(-r * 3.6, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    // 锯齿轮廓
    const pts = [];
    const spikes = 7;
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * TAU + t * 0.7;
      const rr = i % 2 === 0 ? r * 1.32 : r * 0.82;
      pts.push([Math.cos(a) * rr * 1.08, Math.sin(a) * rr * 0.92]);
    }
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = C.ink2;
    ctx.fill();
    ctx.strokeStyle = C.cinnabarHi;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'miter';
    ctx.stroke();
    ctx.strokeStyle = alpha(C.bone, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, -r * 0.2);
    ctx.lineTo(r * 0.35, 0);
    ctx.lineTo(-r * 0.45, r * 0.2);
    ctx.stroke();
  } else {
    // 水弹：朱砂描边的三角尖刺 + 双实线尾，替代椭圆光球
    ctx.globalAlpha *= 0.95;
    ctx.strokeStyle = alpha(C.bone, 0.62);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 1.1, -r * 0.34);
    ctx.lineTo(-r * 3.3, -r * 0.34);
    ctx.moveTo(-r * 1.1, r * 0.34);
    ctx.lineTo(-r * 3.3, r * 0.34);
    ctx.stroke();
    // 三角尖刺
    ctx.beginPath();
    ctx.moveTo(r * 1.65, 0);
    ctx.lineTo(-r * 0.95, -r * 1.02);
    ctx.lineTo(-r * 0.35, 0);
    ctx.lineTo(-r * 0.95, r * 1.02);
    ctx.closePath();
    ctx.fillStyle = alpha(C.ink, 0.86);
    ctx.fill();
    ctx.fillStyle = C.bone;
    ctx.beginPath();
    ctx.moveTo(r * 1.28, 0);
    ctx.lineTo(-r * 0.62, -r * 0.68);
    ctx.lineTo(-r * 0.18, 0);
    ctx.lineTo(-r * 0.62, r * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = C.cinnabarHi;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'miter';
    ctx.stroke();
    // 三角芯：朱砂点（菱形）
    ctx.fillStyle = C.cinnabar;
    diamond(ctx, r * 0.28, 0, r * 0.3, r * 0.3);
    ctx.fill();
  }
  ctx.restore();
}

// 可互动物（事件/落点）交互圈：双线 + 四向菱形铜码（与拾取物星/方牌同族）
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
  // 四向菱形铜码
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

// 世界层小纸签（道具名/事件名）：纸签 + 纸墨字，替代黑底小字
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
