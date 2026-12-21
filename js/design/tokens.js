


export const COLOR = Object.freeze({
  
  ink: '#050D15',
  tide: '#0B1D2B',
  wave: '#5E93A6',
  brass: '#D9A25C',
  bone: '#F1E8D6',
  cinnabar: '#C6472F',
  
  ink2: '#081520',
  ink3: '#0C2030',
  inkLine: '#16303F',
  inkWash: '#030A10',
  tideHi: '#143247',
  tideDim: '#081A26',
  waveHi: '#8CB9C8',
  waveDim: '#3A6C7E',
  
  brassHi: '#F0C383',
  brassDim: '#8A6334',
  brassDeep: '#5B3F20',
  
  bone: '#F1E8D6',
  boneDim: '#CCC2AF',
  boneFaint: '#989080',
  paper: '#07131E',
  paperHi: '#0E2231',
  paperDim: '#050F18',
  paperShadow: '#7A5630',
  paperInk: '#F0E6D2',
  paperInkSoft: '#A3B4BE',
  
  cinnabarHi: '#E2705B',
  cinnabarDim: '#8E3325',
  rope: '#A08663',
  ropeDim: '#6B5840',
  shadow: '#01060A',
  white: '#FFF6E4',
});


export function alpha(hex, a) {
  const h = String(hex || '').replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

export const FONT = Object.freeze({
  
  display: "'Night WenKai', 'LXGW WenKai', 'Kaiti SC', 'STKaiti', 'KaiTi', serif",
  body: "'Night MiSans', 'MiSans', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif",
  data: "'Night Cinzel', 'Cinzel', 'Night MiSans', 'DejaVu Sans Mono', 'Courier New', monospace",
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
