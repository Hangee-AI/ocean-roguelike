// 界面主题：A 冷深海电影感 / B 手绘航海图 / C 干净扁平潮汐渐变
// 主菜单、升级三选一、结算、图鉴、船坞、大厅与 HUD 共用同一套语义色，
// 只换「底色 / 边框 / 文字 / 主行动色 / 圆角 / 字体」，血量、稀有度等语义色保持不变。
import { readStored } from './storage.js';

const SKEY = 'nuchaogufan_theme_v1';

function rgba(rgb, a) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

function build(def) {
  const t = { ...def };
  t.accentA = (a) => rgba(t.accentRgb, a);
  t.lineA = (a) => rgba(t.lineRgb, a);
  t.dangerA = (a) => rgba(t.dangerRgb, a);
  t.hudAccentA = (a) => rgba(t.hudAccentRgb, a);
  return t;
}

export const THEMES = {
  A: build({
    id: 'A',
    name: '深海衬线',
    font: "Georgia, 'Songti SC', 'Times New Roman', serif",
    radius: 2,
    dark: true,
    shadow: false,
    // 美术宪法 A：深海黑青 + 暗木褐 + 唯一铜绿。禁止金色/青蓝霓光。
    scrim: 'rgba(3,9,9,0.90)',
    scrimSoft: 'rgba(3,9,9,0.74)',
    panel: 'rgba(8,20,18,0.97)',
    panelHi: 'rgba(12,28,24,0.97)',
    row: 'rgba(6,16,14,0.86)',
    rowHi: 'rgba(12,28,24,0.86)',
    ink: '#d6e2dc',
    inkSoft: '#b9c9c2',
    title0: '#e2ece7',
    title1: '#9db5ac',
    sub: 'rgba(185,201,194,0.76)',
    dim: 'rgba(160,178,170,0.88)',
    faint: 'rgba(118,134,127,0.60)',
    accent: '#6faf98',
    accentRgb: [111, 175, 152],
    hi: '#d8c7a4',
    line: 'rgba(150,180,168,0.32)',
    lineRgb: [150, 180, 168],
    primary: '#2c4a41',
    primaryInk: '#e6f0eb',
    primaryLine: 'rgba(140,180,164,0.42)',
    btnBg: 'rgba(6,16,14,0.64)',
    btnInk: '#c9d8d1',
    chipBg: 'rgba(6,18,16,0.58)',
    chipKey: 'rgba(160,178,170,0.6)',
    note: 'rgba(150,168,160,0.68)',
    tipBg: null,
    tipInk: 'rgba(185,201,194,0.86)',
    danger: '#b4655a',
    dangerRgb: [180, 101, 90],
    success: '#7fb39e',
    hudPanel: 'rgba(5,14,12,0.74)',
    hudInk: '#d6e2dc',
    hudDim: 'rgba(150,168,160,0.76)',
    hudAccent: '#6faf98',
    hudAccentRgb: [111, 175, 152],
  }),
  B: build({
    id: 'B',
    name: '手绘航海图',
    font: "Georgia, 'Kaiti SC', 'STKaiti', 'Songti SC', serif",
    radius: 2,
    dark: false,
    shadow: false,
    scrim: 'rgba(233,217,183,0.94)',
    scrimSoft: 'rgba(233,217,183,0.80)',
    panel: 'rgba(243,231,201,0.98)',
    panelHi: 'rgba(247,237,212,0.98)',
    row: 'rgba(240,228,200,0.92)',
    rowHi: 'rgba(245,235,210,0.95)',
    ink: '#3a2d1c',
    inkSoft: '#3a2d1c',
    title0: '#3a2d1c',
    title1: '#2b2115',
    sub: 'rgba(59,47,29,0.74)',
    dim: 'rgba(80,62,38,0.68)',
    faint: 'rgba(92,72,44,0.56)',
    accent: '#a8452a',
    accentRgb: [168, 69, 42],
    hi: '#8a3a20',
    line: 'rgba(84,66,40,0.50)',
    lineRgb: [84, 66, 40],
    primary: '#a8452a',
    primaryInk: '#f8eed6',
    primaryLine: 'rgba(120,48,24,0.5)',
    btnBg: 'rgba(242,230,200,0.92)',
    btnInk: '#3a2d1c',
    chipBg: 'rgba(243,231,201,0.94)',
    chipKey: 'rgba(100,78,46,0.7)',
    note: 'rgba(92,72,44,0.68)',
    tipBg: null,
    tipInk: 'rgba(58,45,28,0.9)',
    danger: '#b03a26',
    dangerRgb: [176, 58, 38],
    success: '#2f7a5a',
    hudPanel: 'rgba(46,32,14,0.78)',
    hudInk: '#f6e8c8',
    hudDim: 'rgba(230,208,170,0.72)',
    hudAccent: '#e8b464',
    hudAccentRgb: [232, 180, 100],
  }),
  C: build({
    id: 'C',
    name: '扁平潮汐',
    font: "'PingFang SC', 'Microsoft YaHei', sans-serif",
    radius: 12,
    dark: false,
    shadow: true,
    scrim: 'rgba(236,250,253,0.93)',
    scrimSoft: 'rgba(236,250,253,0.80)',
    panel: 'rgba(255,255,255,0.97)',
    panelHi: 'rgba(255,255,255,0.99)',
    row: 'rgba(242,251,253,0.95)',
    rowHi: 'rgba(255,255,255,0.98)',
    ink: '#145b6b',
    inkSoft: '#175d6d',
    title0: '#0a6076',
    title1: '#12a7ba',
    sub: '#2f6d7a',
    dim: '#6f9aa4',
    faint: '#8fb4bc',
    accent: '#ff7a58',
    accentRgb: [255, 122, 88],
    hi: '#e2603f',
    line: 'rgba(20,110,130,0.12)',
    lineRgb: [20, 110, 130],
    primary: '#ff7a58',
    primaryInk: '#ffffff',
    primaryLine: 'rgba(255,255,255,0.45)',
    btnBg: 'rgba(255,255,255,0.95)',
    btnInk: '#175d6d',
    chipBg: 'rgba(255,255,255,0.95)',
    chipKey: '#6fa3ad',
    note: '#7ba6ae',
    tipBg: 'rgba(255,255,255,0.80)',
    tipInk: '#0b4a57',
    danger: '#e2603f',
    dangerRgb: [226, 96, 63],
    hudPanel: 'rgba(8,52,64,0.72)',
    hudInk: '#eafcff',
    hudDim: 'rgba(190,230,236,0.74)',
    hudAccent: '#ff9a7a',
    hudAccentRgb: [255, 154, 122],
  }),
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
