// 「墨海手记」设计令牌（P20-01/02 唯一来源）
// 风暴墨海 + 船长航海手记：局外=纸/墨/朱砂印章/黄铜扣/绳索；局内 HUD=钉在甲板上的黄铜刻度。
// 业务页面只引用这里的 token 与 components，不再手写散色。
export const COLOR = Object.freeze({
  // 核心六色（任务书指定，同色相内微调）
  ink: '#06161B',
  tide: '#123B3B',
  wave: '#4A9E93',
  brass: '#D9A441',
  bone: '#F0E6D2',
  cinnabar: '#C94B3A',
  // 墨海层次
  ink2: '#0A1F25',
  ink3: '#0E2A2F',
  inkLine: '#1B3A3F',
  inkWash: '#041013',
  tideHi: '#1A4F4D',
  tideDim: '#0D2B2C',
  waveHi: '#6FBDB1',
  waveDim: '#2F6F69',
  // 黄铜
  brassHi: '#F0C36A',
  brassDim: '#8C6A2E',
  brassDeep: '#5E4620',
  // 骨白 / 黑金墨面板（P21 v1.1：'paper' 语义保留为深墨面板，不再用浅色纸卡）
  bone: '#F0E6D2',
  boneDim: '#C9BEA6',
  boneFaint: '#9A8F7B',
  paper: '#0B2327',
  paperHi: '#12343A',
  paperDim: '#07181B',
  paperShadow: '#8C6A2E',
  paperInk: '#F0E6D2',
  paperInkSoft: '#A9B7AF',
  // 朱砂 / 绳索 / 阴影
  cinnabarHi: '#E26A56',
  cinnabarDim: '#8E2F25',
  rope: '#A8895E',
  ropeDim: '#6E5738',
  shadow: '#020A0C',
  white: '#FFF6E4',
});

// 透明色统一从令牌派生，禁止页面再写 rgba 散值
export function alpha(hex, a) {
  const h = String(hex || '').replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

export const FONT = Object.freeze({
  // 手记标题：P20-10 双字体子集优先（NuChao Serif / NuChao Sans），离线回退系统宋体/等宽
  display: "'NuChao Serif', 'NuChao Sans', 'Noto Serif CJK SC', 'Songti SC', 'STSong', Georgia, serif",
  body: "'NuChao Sans', 'Noto Serif CJK SC', 'Songti SC', 'STSong', Georgia, serif",
  data: "'NuChao Sans', 'Noto Sans Mono CJK SC', 'DejaVu Sans Mono', 'Courier New', monospace",
});

export const TYPE = Object.freeze({
  micro: 9,
  caption: 10,
  tiny: 11,
  small: 12,
  body: 13,
  label: 14,
  subtitle: 16,
  cardTitle: 18,
  title: 24,
  heading: 30,
  hero: 42,
  display: 52,
});

export const LINE = Object.freeze({
  micro: 12,
  caption: 13,
  tiny: 15,
  small: 16,
  body: 18,
  label: 20,
  subtitle: 22,
  cardTitle: 24,
  title: 32,
  heading: 38,
  hero: 52,
});

export const SPACE = Object.freeze({
  xxs: 4,
  xs: 8,
  sm: 16,
  md: 24,
  lg: 32,
  xl: 40,
  xxl: 48,
  xxxl: 64,
});

export const RADIUS = Object.freeze({
  none: 0,
  cutSm: 4,
  cut: 8,
  cutLg: 12,
  sm: 4,
  md: 8,
  lg: 12,
});

export const STROKE = Object.freeze({
  hair: 1,
  line: 1.5,
  bold: 2,
  heavy: 2.5,
  icon: 1.6,
});

export const SHADOW = Object.freeze({
  offsetY: 3,
  offsetX: 0,
  color: alpha(COLOR.shadow, 0.55),
  softColor: alpha(COLOR.shadow, 0.32),
});

export const TEXTURE = Object.freeze({
  paperGrain: 0.06,
  paperFiber: 0.10,
  inkWash: 0.08,
  plateTicks: 7,
  nailRadius: 2.2,
  ropeWidth: 3,
});

export const MOTION = Object.freeze({
  fast: 0.12,
  panel: 0.20,
  page: 0.36,
  count: 0.90,
  ease: 'cubic-bezier(0.22, 1, 0.36, 1)',
  easeOut(k) {
    const x = Math.max(0, Math.min(1, k));
    return 1 - (1 - x) * (1 - x) * (1 - x);
  },
});

export const TOUCH = Object.freeze({
  min: 44,
  pad: 8,
});

export const ICON = Object.freeze({
  viewBox: 32,
  stroke: 1.6,
  sizes: Object.freeze([16, 24, 32, 48]),
});

export const TOKENS = Object.freeze({
  color: COLOR,
  font: FONT,
  type: TYPE,
  line: LINE,
  space: SPACE,
  radius: RADIUS,
  stroke: STROKE,
  shadow: SHADOW,
  texture: TEXTURE,
  motion: MOTION,
  touch: TOUCH,
  icon: ICON,
  alpha,
});

export default TOKENS;
