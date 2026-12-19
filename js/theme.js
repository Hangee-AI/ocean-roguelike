

import { readStored } from './storage.js';
import { COLOR as C, alpha } from './design/tokens.js';
import { fontStack, ensureFonts } from './fonts.js';

const SKEY = 'nuchaogufan_theme_v1';

function rgba(rgb, a) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

const BRASS_RGB = [217, 164, 65];
const WAVE_RGB = [74, 158, 147];
const CINNABAR_RGB = [201, 75, 58];

const INK_BASE = {
  radius: 4,
  dark: true,
  shadow: false,
  
  scrim: alpha(C.inkWash, 0.94),
  scrimSoft: alpha(C.inkWash, 0.80),
  panel: C.ink2,
  panelHi: C.tide,
  row: C.ink,
  rowHi: C.ink3,
  ink: C.bone,
  inkSoft: C.boneDim,
  title0: C.bone,
  title1: C.brassHi,
  sub: alpha(C.boneDim, 0.88),
  dim: C.boneFaint,
  faint: alpha(C.boneFaint, 0.72),
  accent: C.brass,
  accentRgb: BRASS_RGB,
  hi: C.brassHi,
  line: alpha(C.brass, 0.28),
  lineRgb: BRASS_RGB,
  primary: C.brass,
  primaryInk: C.ink,
  primaryLine: alpha(C.brassHi, 0.78),
  btnBg: C.ink2,
  btnInk: C.boneDim,
  chipBg: C.ink2,
  chipKey: C.boneFaint,
  note: C.boneFaint,
  tipBg: C.ink3,
  tipInk: C.bone,
  danger: C.cinnabar,
  dangerRgb: CINNABAR_RGB,
  success: C.waveHi,
  hudPanel: C.ink2,
  hudInk: C.bone,
  hudDim: C.boneDim,
  hudAccent: C.brass,
  hudAccentRgb: BRASS_RGB,
  
  brass: C.brass,
  brassHi: C.brassHi,
  wave: C.wave,
  cinnabar: C.cinnabar,
  bone: C.bone,
  paper: C.bone,
  paperInk: C.bone,
  paperInkSoft: C.boneDim,
  waveRgb: WAVE_RGB,
};

function build(def) {
  const t = { ...INK_BASE, ...def };
  t.accentA = (a) => rgba(t.accentRgb, a);
  t.lineA = (a) => rgba(t.lineRgb, a);
  t.dangerA = (a) => rgba(t.dangerRgb, a);
  t.hudAccentA = (a) => rgba(t.hudAccentRgb, a);
  t.waveA = (a) => rgba(WAVE_RGB, a);
  return t;
}

ensureFonts();
export const THEMES = {
  A: build({ id: 'A', name: '墨海手记', font: fontStack('title') }),
  B: build({ id: 'B', name: '手记 · 行书', font: fontStack('title') }),
  C: build({ id: 'C', name: '手记 · 铜版', font: fontStack('body') }),
};

export const THEME_ORDER = ['A', 'B', 'C'];
const DEFAULT_THEME = 'A';

let current = null;


export function resolveThemeId() {
  try {
    const qs = new URLSearchParams((globalThis.location && location.search) || '');
    const q = (qs.get('theme') || qs.get('menuTheme') || '').toUpperCase();
    if (THEMES[q]) return q;
  } catch (e) {  }
  try {
    const v = String(readStored(SKEY, '') || '').toUpperCase();
    if (THEMES[v]) return v;
  } catch (e) {  }
  return DEFAULT_THEME;
}

export function getThemeId() {
  if (!current) current = resolveThemeId();
  return current;
}

export function theme() {
  return THEMES[getThemeId()] || THEMES[DEFAULT_THEME];
}

export function themeFont() {
  return theme().font;
}

export function themeRadius(r) {
  const t = theme();
  return r >= 8 ? t.radius : r;
}

export function setTheme(id) {
  const v = String(id || '').toUpperCase();
  if (!THEMES[v]) return getThemeId();
  current = v;
  try { tt.setStorageSync(SKEY, v); } catch (e) {  }
  return v;
}

export function cycleTheme() {
  const i = THEME_ORDER.indexOf(getThemeId());
  return setTheme(THEME_ORDER[(i + 1) % THEME_ORDER.length]);
}

export function themeName() {
  return theme().name;
}
