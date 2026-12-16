// P18-E2 战斗美术总控：「暗潮绘本 × 船长日志」
// 仅服务局内画面（船/敌鱼/BOSS/武器/海域）；菜单与 UI 继续遵守 docs/art-bible.md 的 E1 规范。
// 风格规则：粗墨线（ink）+ 有限色块（每物体 2–4 档平涂）+ 柔和光晕（只给焦点/危险/弹道）。
export const ART = Object.freeze({
  ink: '#071411',
  ink2: '#0B1D19',
  inkBlue: '#06101A',
  seaDeep: '#0A2422',
  sea: '#143B38',
  seaLight: '#2B655C',
  verd: '#6FAF98',
  verdLight: '#A9D4C1',
  paper: '#D8C7A4',
  paperLight: '#EAD9B8',
  paperDim: '#A99B7C',
  woodDark: '#2A1E14',
  wood: '#4A3420',
  woodLight: '#6A4C2C',
  coral: '#B4655A',
  coralLight: '#E0A080',
  amber: '#E8B36A',
  amberLight: '#F6D79C',
  ice: '#9FC8D8',
  iceLight: '#D6EEF5',
  indigo: '#3E536E',
  slate: '#2B3A3D',
  slateLight: '#7E9694',
  moss: '#3F5E46',
});

// 五海域：水面/海床/地标/光晕各一套，同族色相 + 纸张暖色，不做荧光。
export const BIOME_ART = Object.freeze({
  reef: {
    id: 'reef', style: 0, label: '珊瑚礁湖',
    skyTop: '#153E42', skyHorizon: '#08262B', water: '#0A3238', fog: '#051A1B',
    tint: '#1E6660', tintK: 0.56, exposure: 0.82, daylight: 0.42,
    foam: '#A8C6B6',
    seabed: { sand: '#354A40', silt: '#1E3A34', abyss: '#021010', grass: '#153A2E', wreck: '#201812', rock: '#172C28' },
    accent: '#E0886A', accentRgb: [224, 136, 106],
    glow: '#8FE0C4', glowRgb: [143, 224, 196],
  },
  ice: {
    id: 'ice', style: 1, label: '冰裂海峡',
    skyTop: '#244C5E', skyHorizon: '#0C2533', water: '#123A48', fog: '#071B25',
    tint: '#3E7C92', tintK: 0.52, exposure: 0.82, daylight: 0.40,
    foam: '#B6D0D8',
    seabed: { sand: '#32454E', silt: '#1E323A', abyss: '#031018', grass: '#10323A', wreck: '#18262E', rock: '#365058' },
    accent: '#B8E0EC', accentRgb: [184, 224, 236],
    glow: '#D8F2F8', glowRgb: [216, 242, 248],
  },
  village: {
    id: 'village', style: 2, label: '渔村浅滩',
    skyTop: '#284A3E', skyHorizon: '#0E271F', water: '#143A30', fog: '#081C17',
    tint: '#4A7864', tintK: 0.52, exposure: 0.84, daylight: 0.43,
    foam: '#BEB69C',
    seabed: { sand: '#4A4434', silt: '#28362A', abyss: '#05100E', grass: '#1A3A2E', wreck: '#241C12', rock: '#1A2E26' },
    accent: '#E8A25E', accentRgb: [232, 162, 94],
    glow: '#F2C272', glowRgb: [242, 194, 114],
  },
  graveyard: {
    id: 'graveyard', style: 3, label: '沉船墓场',
    skyTop: '#1E332C', skyHorizon: '#091712', water: '#0E2C22', fog: '#040F0C',
    tint: '#2E5040', tintK: 0.56, exposure: 0.80, daylight: 0.35,
    foam: '#96927C',
    seabed: { sand: '#2A2E26', silt: '#19261F', abyss: '#020907', grass: '#152820', wreck: '#221A12', rock: '#15221E' },
    accent: '#D8C7A4', accentRgb: [216, 199, 164],
    glow: '#E8B36A', glowRgb: [232, 179, 106],
  },
  trench: {
    id: 'trench', style: 4, label: '深渊裂谷',
    skyTop: '#10223A', skyHorizon: '#06111C', water: '#081A30', fog: '#020810',
    tint: '#22466E', tintK: 0.58, exposure: 0.84, daylight: 0.33,
    foam: '#88A8B0',
    seabed: { sand: '#1A2530', silt: '#101C26', abyss: '#010508', grass: '#0C2028', wreck: '#141C22', rock: '#101A24' },
    accent: '#8FB8E0', accentRgb: [143, 184, 224],
    glow: '#9FD8EA', glowRgb: [159, 216, 234],
  },
});

const BIOME_ALIAS = {
  lagoon: 'reef', reef: 'reef',
  strait: 'ice', ice: 'ice',
  isles: 'village', village: 'village',
  abyss: 'graveyard', graveyard: 'graveyard',
  vortex: 'trench', trench: 'trench',
};

export function biomeArt(key) {
  return BIOME_ART[BIOME_ALIAS[key] || key] || BIOME_ART.reef;
}

// 配色小工具（运行时与离线生成脚本共用同一组语义）
export function hexA(hex, a = 1) {
  const h = String(hex || '#ffffff').replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(n.slice(0, 2), 16) || 0;
  const g = parseInt(n.slice(2, 4), 16) || 0;
  const b = parseInt(n.slice(4, 6), 16) || 0;
  return `rgba(${r},${g},${b},${a})`;
}

export function rgbA(rgb, a = 1) {
  const c = rgb || [255, 255, 255];
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
}

// 只留“上左受光”的一档亮边（与 art-bible 的主光方向一致）
export function inkStroke(ctx, lw = 2.2, color = ART.ink) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

export function flatFill(ctx, fill, opts = {}) {
  ctx.fillStyle = fill;
  ctx.fill();
  if (opts.ink !== false) inkStroke(ctx, opts.lw === undefined ? 2.2 : opts.lw, opts.inkColor || ART.ink);
}

// 柔和光晕：固定 3 层平涂椭圆，避免每个实体每帧建渐变；比单层硬圆更柔。
export function halo(ctx, x, y, rx, ry, color, alpha = 0.18) {
  if (!(alpha > 0) || !(rx > 0) || !(ry > 0)) return;
  ctx.save();
  ctx.fillStyle = color;
  const layers = [[1, 0.26], [0.66, 0.42], [0.34, 0.78]];
  for (const [k, a] of layers) {
    ctx.globalAlpha = alpha * a;
    ctx.beginPath();
    ctx.ellipse(x, y, rx * k, ry * k, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// 焦点光晕（BOSS / 船 / 弹道落点用，数量少，允许渐变）
export function radialGlow(ctx, x, y, r, color, alpha = 0.24) {
  if (!(r > 0) || !(alpha > 0)) return;
  const g = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
  g.addColorStop(0, hexA(color, alpha));
  g.addColorStop(0.5, hexA(color, alpha * 0.35));
  g.addColorStop(1, hexA(color, 0));
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 墨线强调边：先描一圈深墨，再叠受光侧亮线，让暗海里的剪影立起来。
export function rimLight(ctx, x, y, r, color, alpha = 0.5) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI * 1.05, Math.PI * 1.75);
  ctx.stroke();
  ctx.restore();
}

// 固定种子纸纹：给大色块加一层极轻的纤维噪点（仅用于预烘焙，不逐帧）。
export function paperSpeckle(ctx, x, y, w, h, seed = 1, density = 0.0005) {
  let s = (seed * 1664525 + 1013904223) >>> 0;
  const next = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const n = Math.max(1, Math.round(w * h * density));
  for (let i = 0; i < n; i++) {
    const px = x + next() * w;
    const py = y + next() * h;
    const a = 0.018 + next() * 0.045;
    ctx.fillStyle = next() < 0.5 ? `rgba(234,217,184,${a})` : `rgba(4,16,14,${a})`;
    ctx.fillRect(px, py, 1 + (next() < 0.25 ? 1 : 0), 1);
  }
}

// 武器色：每件武器只保留主色 / 亮部 / 光晕三档；形状负责区分，不再靠彩光。
export const WEAPON_ART = Object.freeze({
  broadside: { main: '#D8C7A4', light: '#F2E6C6', glow: '#E8B36A', dark: '#3A2E1E' },
  cannon: { main: '#E8D2A0', light: '#FAF0D2', glow: '#E8B36A', dark: '#3A2E1E' },
  lightning: { main: '#B8E4E4', light: '#F0FFFF', glow: '#8FD8E0', dark: '#16343A' },
  harpoon: { main: '#C6D8CC', light: '#EAF4EC', glow: '#9FC8B8', dark: '#22342E' },
  lantern: { main: '#E8B36A', light: '#F8DFA8', glow: '#F2C272', dark: '#3A2A16' },
  dolphin: { main: '#7FB8C0', light: '#C4E6E2', glow: '#A9D4C1', dark: '#163840' },
  whirlpool: { main: '#3E7C7C', light: '#8FC4B0', glow: '#6FAF98', dark: '#0E2E2C' },
  charge: { main: '#D8C7A4', light: '#F2E2BE', glow: '#E0A25A', dark: '#3A2A1C' },
  thunderhead: { main: '#8FB0C0', light: '#D8EEF0', glow: '#A8D2C0', dark: '#1C303A' },
  seagull: { main: '#D8D2BC', light: '#F2ECD8', glow: '#D8C7A4', dark: '#2E3028' },
  frost: { main: '#9FC8D8', light: '#E4F6FA', glow: '#9FC8D8', dark: '#1A3440' },
  tentacle: { main: '#8A6A58', light: '#C9A07E', glow: '#B4655A', dark: '#2E1E18' },
  mine: { main: '#4A5A58', light: '#C9B58A', glow: '#E8B36A', dark: '#111C1A' },
  beacon: { main: '#E8D7A8', light: '#FFF0C8', glow: '#F2C272', dark: '#3A2E18' },
  ballista: { main: '#D8C7A4', light: '#F2E6C6', glow: '#6FAF98', dark: '#2A2A20' },
  whalesong: { main: '#8FC4B0', light: '#D8F2E4', glow: '#8FC4B0', dark: '#153A34' },
  vortexAnchor: { main: '#4A7C88', light: '#9FD4D8', glow: '#6FAF98', dark: '#0E262C' },
  shark: { main: '#3A5058', light: '#9AB8B8', glow: '#B4655A', dark: '#0C181C' },
});

export function weaponArt(id) {
  return WEAPON_ART[id] || WEAPON_ART.broadside;
}

// 敌鱼识别色（光晕/描边/词缀）：统一降到“绘本”色域，仍保留种间差异
export const FISH_ART = Object.freeze({
  common:  { accent: '#8FD8C8', rgb: [143, 216, 200] },
  swift:   { accent: '#A8D8E0', rgb: [168, 216, 224] },
  armored: { accent: '#E8C27A', rgb: [232, 194, 122] },
  poison:  { accent: '#B8D47A', rgb: [184, 212, 122] },
  puffer:  { accent: '#E89A5C', rgb: [232, 154, 92] },
  eel:     { accent: '#9FD8F0', rgb: [159, 216, 240] },
  angler:  { accent: '#F2C272', rgb: [242, 194, 114] },
  herring: { accent: '#D8E6E2', rgb: [216, 230, 226] },
  elite:   { accent: '#F2D28A', rgb: [242, 210, 138] },
});

// 敌方危险区专用警示色：深红 + 纸色斜纹（与玩家琥珀/铜绿/纸白彻底分区）。
// 色弱/灰度下靠「红虚线 + 内部 45° 斜纹 + 呼吸节奏」三重形状线索识别，不只靠色相。
export const WARN = Object.freeze({
  danger: '#D24A3C',
  dangerRgb: [210, 74, 60],
  dangerDeep: '#5A1713',
  dangerDeepRgb: [90, 23, 19],
  hatch: '#F2D8C4',
  hatchRgb: [242, 216, 196],
  paper: '#D8C7A4',
  paperRgb: [216, 199, 164],
  verd: '#6FAF98',
  verdRgb: [111, 175, 152],
});

// 危险区呼吸节奏：所有敌方预警共用同一档（约 1.4s 一个呼吸），不随武器/海域漂移
export function dangerBreath(t, rate = 4.4, phase = 0) {
  return 0.5 + 0.5 * Math.sin(t * rate + phase);
}

// 通用敌方危险区：半透明深红底 + 裁剪在路径内的 45° 斜纹 + 红虚线双层描边。
// pathFn 每次调用自行 beginPath()/构建闭合路径；bounds 为裁剪区/斜纹覆盖范围（当前变换坐标）。
export function dangerPath(ctx, pathFn, opts = {}) {
  const t = opts.t || 0;
  const phase = opts.phase || 0;
  const breath = opts.breath !== undefined ? opts.breath : dangerBreath(t, opts.rate || 4.4, phase);
  const k = opts.alpha === undefined ? 1 : Math.max(0, opts.alpha);
  const bounds = opts.bounds || { x: -600, y: -600, w: 1200, h: 1200 };
  const hatchOn = opts.hatch !== false;
  const borderOn = opts.border !== false;
  ctx.save();
  ctx.globalAlpha = 1;
  // ① 深红底 + 红罩（两层都跟随呼吸）
  pathFn();
  ctx.fillStyle = hexA(WARN.dangerDeep, Math.min(1, k * (0.34 + 0.12 * breath)));
  ctx.fill();
  pathFn();
  ctx.fillStyle = hexA(WARN.danger, Math.min(1, k * (0.16 + 0.09 * breath)));
  ctx.fill();
  // ② 内填充斜纹：灰度/色弱下也能靠纹理读成"敌方危险区"
  if (hatchOn) {
    ctx.save();
    pathFn();
    ctx.clip();
    const gap = opts.hatchGap || 11;
    const lw = opts.hatchWidth || 2.6;
    const x0 = bounds.x, y0 = bounds.y, w = bounds.w, h = bounds.h;
    ctx.beginPath();
    for (let d = -h; d <= w + h; d += gap) {
      ctx.moveTo(x0 + d, y0);
      ctx.lineTo(x0 + d - h, y0 + h);
    }
    ctx.strokeStyle = hexA(WARN.hatch, Math.min(1, k * (0.48 + 0.20 * breath)));
    ctx.lineWidth = lw;
    ctx.lineCap = 'butt';
    ctx.setLineDash([]);
    ctx.stroke();
    ctx.restore();
  }
  // ③ 红虚线描边：墨底粗线 + 危险红虚线，虚线流动方向提示"正在读条"
  if (borderOn) {
    const borderFn = opts.borderFn || pathFn;
    const lw = opts.lw || 2.4;
    const dash = opts.dash || [9, 7];
    ctx.save();
    borderFn();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash(dash);
    ctx.lineDashOffset = opts.dashOffset !== undefined ? opts.dashOffset : -(t * (opts.dashSpeed || 18)) + phase * 4;
    ctx.strokeStyle = hexA(ART.ink, 0.94 * Math.min(1, k + 0.15));
    ctx.lineWidth = lw + 2.8;
    ctx.stroke();
    borderFn();
    ctx.setLineDash(dash);
    ctx.lineDashOffset = opts.dashOffset !== undefined ? opts.dashOffset : -(t * (opts.dashSpeed || 18)) + phase * 4;
    ctx.strokeStyle = hexA(WARN.danger, Math.min(1, (0.82 + 0.18 * breath) * k));
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  return breath;
}

// 圆形/椭圆危险区便捷封装
export function dangerDisc(ctx, x, y, rx, ry, opts = {}) {
  const r = Math.max(rx, ry);
  const rot = opts.rot || 0;
  const pathFn = () => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  };
  return dangerPath(ctx, pathFn, { ...opts, bounds: opts.bounds || { x: x - r, y: y - r, w: r * 2, h: r * 2 } });
}
