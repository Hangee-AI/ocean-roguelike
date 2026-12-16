// 界面主题：P18-E1《美术宪法》唯一色板（深海黑青 + 暗木褐 + 唯一铜绿）。
// 主菜单、升级、结算、图鉴、船坞、HUD 共用同一套语义 token；主题只保留字体气质差异。
import { readStored } from './storage.js';

const SKEY = 'nuchaogufan_theme_v1';

function rgba(rgb, a) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

const E1_BASE = {
  radius: 2,
  dark: true,
  shadow: false,
  scrim: 'rgba(4,16,15,0.92)',
  scrimSoft: 'rgba(4,16,15,0.78)',
  panel: 'rgba(11,32,28,0.97)',
  panelHi: 'rgba(16,42,36,0.97)',
  row: 'rgba(8,26,24,0.88)',
  rowHi: 'rgba(16,42,36,0.90)',
  ink: '#d6e2dc',
  inkSoft: '#b9c9c2',
  title0: '#e2ece7',
  title1: '#8fc4b0',
  sub: 'rgba(185,201,194,0.86)',
  dim: '#a0b2aa',
  faint: '#73857e',
  accent: '#6faf98',
  accentRgb: [111, 175, 152],
  hi: '#d8c7a4',
  line: 'rgba(150,180,168,0.28)',
  lineRgb: [150, 180, 168],
  primary: '#102a24',
  primaryInk: '#e2ece7',
  primaryLine: 'rgba(111,175,152,0.72)',
  btnBg: 'rgba(8,26,24,0.88)',
  btnInk: '#b9c9c2',
  chipBg: 'rgba(8,26,24,0.88)',
  chipKey: '#a0b2aa',
  note: '#a0b2aa',
  tipBg: null,
  tipInk: '#b9c9c2',
  danger: '#b4655a',
  dangerRgb: [180, 101, 90],
  success: '#6faf98',
  hudPanel: 'rgba(11,32,28,0.88)',
  hudInk: '#d6e2dc',
  hudDim: '#a0b2aa',
  hudAccent: '#6faf98',
  hudAccentRgb: [111, 175, 152],
};

function build(def) {
  const t = { ...E1_BASE, ...def };
  t.accentA = (a) => rgba(t.accentRgb, a);
  t.lineA = (a) => rgba(t.lineRgb, a);
  t.dangerA = (a) => rgba(t.dangerRgb, a);
  t.hudAccentA = (a) => rgba(t.hudAccentRgb, a);
  return t;
}

export const THEMES = {
  A: build({ id: 'A', name: '深海衬线', font: "Georgia, 'Songti SC', 'Times New Roman', serif" }),
  B: build({ id: 'B', name: '手绘航海', font: "Georgia, 'Kaiti SC', 'STKaiti', 'Songti SC', serif" }),
  C: build({ id: 'C', name: '干净扁平', font: "'PingFang SC', 'Microsoft YaHei', sans-serif" }),
};

export const THEME_ORDER = ['A', 'B', 'C'];
const DEFAULT_THEME = 'A';

let current = null;

// URL ?theme= 优先（截图/验收直接指定），其次本地存档，最后默认 A
export function resolveThemeId() {
  try {
    const qs = new URLSearchParams((globalThis.location && location.search) || '');
    const q = (qs.get('theme') || qs.get('menuTheme') || '').toUpperCase();
    if (THEMES[q]) return q;
  } catch (e) { /* ignore */ }
  try {
    const v = String(readStored(SKEY, '') || '').toUpperCase();
    if (THEMES[v]) return v;
  } catch (e) { /* ignore */ }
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
  try { tt.setStorageSync(SKEY, v); } catch (e) { /* ignore */ }
  return v;
}

export function cycleTheme() {
  const i = THEME_ORDER.indexOf(getThemeId());
  return setTheme(THEME_ORDER[(i + 1) % THEME_ORDER.length]);
}

export function themeName() {
  return theme().name;
}
