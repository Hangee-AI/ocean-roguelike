#!/usr/bin/env node
// P18-E1 令牌构建与校验：p18-tokens.json → mockups/tokens.css + 对比度报告
// 用法：
//   node docs/art/tools/build-tokens.mjs           生成 tokens.css + contrast-report.json
//   node docs/art/tools/build-tokens.mjs --check   只校验 JSON / CSS 同步 / 对比度门槛
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ART = resolve(HERE, '..');
const JSON_PATH = join(ART, 'p18-tokens.json');
const CSS_PATH = join(ART, 'mockups', 'tokens.css');
const REPORT_PATH = join(ART, 'contrast-report.json');
const checkOnly = process.argv.includes('--check');

const T = JSON.parse(readFileSync(JSON_PATH, 'utf8'));
const warnings = [];
const errors = [];

function flatten(prefix, value, out) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value)) {
      const key = k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
      flatten(prefix ? `${prefix}-${key}` : key, v, out);
    }
  } else if (typeof value === 'string' || typeof value === 'number') {
    out.push([prefix, String(value)]);
  }
}
function kebab(s) {
  return s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()).replace(/[^a-z0-9-]+/gi, '-').replace(/-+/g, '-');
}

function buildCss() {
  const lines = [];
  lines.push('/* 自动生成：node docs/art/tools/build-tokens.mjs · 来源 docs/art/p18-tokens.json */');
  lines.push(':root {');
  for (const [k, v] of Object.entries(T.color.palette)) lines.push(`  --c-${kebab(k)}: ${v};`);
  for (const [k, v] of Object.entries(T.color.semantic)) lines.push(`  --c-${kebab(k)}: ${v};`);
  for (const [biome, def] of Object.entries(T.color.biome)) {
    for (const [k, v] of Object.entries(def)) {
      if (k === 'label' || k === 'keys') continue;
      lines.push(`  --biome-${biome}-${kebab(k)}: ${v};`);
    }
  }
  for (const [k, v] of Object.entries(T.spacing)) lines.push(`  --space-${k}: ${v}px;`);
  for (const [k, v] of Object.entries(T.radius)) {
    if (typeof v === 'number') lines.push(`  --radius-${k}: ${v}px;`);
  }
  for (const [k, v] of Object.entries(T.stroke)) {
    if (typeof v === 'number') lines.push(`  --stroke-${k}: ${v}px;`);
    else if (typeof v === 'string') lines.push(`  --stroke-${k}: ${v};`);
  }
  for (const [k, v] of Object.entries(T.layers)) lines.push(`  --z-${kebab(k)}: ${v};`);
  for (const [k, v] of Object.entries(T.motion.duration)) lines.push(`  --dur-${kebab(k)}: ${v}ms;`);
  for (const [k, v] of Object.entries(T.motion.easing)) lines.push(`  --ease-${kebab(k)}: ${v};`);
  for (const [k, v] of Object.entries(T.motion.loops)) lines.push(`  --loop-${kebab(k)}: ${v}ms;`);
  for (const [k, v] of Object.entries(T.elevation)) {
    if (typeof v === 'string') lines.push(`  --shadow-${kebab(k)}: ${v};`);
  }
  for (const fam of ['display', 'ui', 'numeric', 'mono']) {
    lines.push(`  --font-${fam}: ${T.typography.families[fam]};`);
  }
  // 桌面为默认，移动端由 [data-vp="390"] / [data-vp="320"] 覆盖
  for (const [name, def] of Object.entries(T.typography.scale)) {
    const n = kebab(name);
    lines.push(`  --type-${n}-size: ${def.desktop}px;`);
    lines.push(`  --type-${n}-lh: ${def.lineHeight};`);
    lines.push(`  --type-${n}-weight: ${def.weight};`);
    lines.push(`  --type-${n}-tracking: ${def.letterSpacing};`);
    lines.push(`  --type-${n}-family: var(--font-${def.family});`);
  }
  lines.push(`  --screen-margin: ${T.layout.screenMargin.desktop}px;`);
  lines.push(`  --panel-padding: ${T.layout.panelPadding.desktop}px;`);
  lines.push(`  --header-height: ${T.layout.headerHeight.desktop}px;`);
  lines.push(`  --touch-min: ${T.layout.touchMin}px;`);
  lines.push(`  --panel-chamfer: ${T.radius.panelChamfer.desktop}px;`);
  lines.push(`  --joystick-base: ${T.components.joystick.baseDesktop}px;`);
  lines.push(`  --joystick-knob: ${T.components.joystick.knobDesktop}px;`);
  lines.push(`  --action-size: ${T.components.actionButton.sizeDesktop}px;`);
  lines.push('}');
  lines.push('');
  lines.push(':root[data-vp="390"], :root[data-vp="320"], .stage[data-vp="390"], .stage[data-vp="320"] {');
  for (const [name, def] of Object.entries(T.typography.scale)) {
    const n = kebab(name);
    lines.push(`  --type-${n}-size: ${def.mobile}px;`);
  }
  lines.push(`  --screen-margin: ${T.layout.screenMargin.mobile}px;`);
  lines.push(`  --panel-padding: ${T.layout.panelPadding.mobile}px;`);
  lines.push(`  --header-height: ${T.layout.headerHeight.mobile}px;`);
  lines.push(`  --panel-chamfer: ${T.radius.panelChamfer.mobile}px;`);
  lines.push(`  --joystick-base: ${T.components.joystick.baseMobile}px;`);
  lines.push(`  --joystick-knob: ${T.components.joystick.knobMobile}px;`);
  lines.push(`  --action-size: ${T.components.actionButton.sizeMobile}px;`);
  lines.push('}');
  lines.push('');
  lines.push('.stage[data-vp="320"] { --screen-margin: ' + T.layout.screenMargin.narrow + 'px; }');
  lines.push('');
  return lines.join('\n');
}

// ── 对比度 ──────────────────────────────────────────────────────────
function srgbToLin(v) {
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
function parseColor(s) {
  if (s.startsWith('#')) {
    let h = s.slice(1);
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  }
  const m = s.match(/rgba?\(([^)]+)\)/);
  if (m) return m[1].split(',').slice(0, 3).map((x) => Number(x.trim()) / 255);
  throw new Error('bad color ' + s);
}
function lum(hex) {
  const [r, g, b] = parseColor(hex).map(srgbToLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const x = lum(a), y = lum(b);
  const hi = Math.max(x, y), lo = Math.min(x, y);
  return (hi + 0.05) / (lo + 0.05);
}
function lstar(hex) {
  const y = lum(hex);
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
}

const P = T.color.palette;
const S = T.color.semantic;
const checks = [];
function checkContrast(label, fg, bg, min) {
  const v = contrast(fg, bg);
  checks.push({ label, fg, bg, ratio: Number(v.toFixed(2)), min, pass: v >= min });
}
checkContrast('正文 ivory100 / panel800', P.ivory100, P.panel800, 7.0);
checkContrast('次文 ivory200 / panel800', P.ivory200, P.panel800, 4.5);
checkContrast('注释 ivory300 / panel800', P.ivory300, P.panel800, 3.5);
checkContrast('禁用 ivory400 / panel800', P.ivory400, P.panel800, 3.5);
checkContrast('主按钮 inkOnAmber / amber500', P.inkOnAmber, P.amber500, 4.5);
checkContrast('琥珀当前态 amber400 / panel800', P.amber400, P.panel800, 4.5);
// 五海域海面：玩家 / 危险 / 可拾取物 对海面中深两档 ≥4.5（取更亮的海面中色做最严检查）
for (const [key, b] of Object.entries(T.color.biome)) {
  checkContrast(`玩家 ${key} / seaMid`, S.playerHull, b.seaMid, 4.5);
  checkContrast(`危险 ${key} / seaMid`, S.danger, b.seaMid, 4.5);
  checkContrast(`可拾取 ${key} / seaMid`, S.pickup, b.seaMid, 4.5);
}
// 语义亮度差（色弱辅助；形状/纹理为主，亮度差为辅）
const semanticL = {
  player: lstar(S.playerHull),
  danger: lstar(S.danger),
  pickup: lstar(S.pickup),
};
const semanticPairs = [
  ['player', 'danger'],
  ['player', 'pickup'],
  ['danger', 'pickup'],
].map(([a, b]) => ({
  pair: `${a} vs ${b}`,
  dLStar: Number(Math.abs(semanticL[a] - semanticL[b]).toFixed(1)),
  nonColorCue: a === 'player' || b === 'player' ? '象牙帆 + 暖橙柔光 vs 斜线/菱形' : '斜线危险纹 vs 菱形拾取',
}));

// ── JSON 基本完整性 ─────────────────────────────────────────────────
const required = [
  ['meta', T.meta],
  ['color.palette', T.color.palette],
  ['typography.scale', T.typography.scale],
  ['spacing', T.spacing],
  ['radius', T.radius],
  ['stroke', T.stroke],
  ['elevation', T.elevation],
  ['motion', T.motion],
  ['components', T.components],
  ['battleReadability', T.battleReadability],
  ['silhouette', T.silhouette],
  ['budgets', T.budgets],
];
for (const [name, val] of required) if (!val) errors.push(`tokens 缺少 ${name}`);
const shipKeys = Object.keys(T.silhouette.ships);
const bossKeys = Object.keys(T.silhouette.bosses);
for (const k of ['sail', 'ram', 'lantern', 'icebreaker', 'fisher']) {
  if (!shipKeys.includes(k)) errors.push(`silhouette.ships 缺少 ${k}`);
}
for (const k of ['reef', 'ice', 'village', 'graveyard', 'trench']) {
  if (!bossKeys.includes(k)) errors.push(`silhouette.bosses 缺少 ${k}`);
}
for (const c of checks) {
  if (!c.pass) warnings.push(`对比度未达标：${c.label} ${c.ratio}:1 < ${c.min}:1`);
}
for (const p of semanticPairs) {
  const min = p.pair.includes('player') && p.pair.includes('danger')
    ? T.battleReadability.contrast.semanticPairMinLStar
    : 10;
  if (p.dLStar < min) {
    warnings.push(`语义亮度差不足：${p.pair} ΔL*=${p.dLStar} < ${min}（需靠纹理/形状补足）`);
  }
}

const css = buildCss();
if (checkOnly) {
  let existing = '';
  try { existing = readFileSync(CSS_PATH, 'utf8'); } catch { errors.push('tokens.css 不存在，先运行生成'); }
  if (existing && existing !== css) errors.push('tokens.css 与 p18-tokens.json 不同步，重新运行生成');
} else {
  mkdirSync(dirname(CSS_PATH), { recursive: true });
  writeFileSync(CSS_PATH, css, 'utf8');
  writeFileSync(REPORT_PATH, JSON.stringify({
    generatedAt: '2026-12-16',
    source: 'docs/art/p18-tokens.json',
    contrastChecks: checks,
    semanticLStar: semanticL,
    semanticPairs,
    warnings,
    errors,
  }, null, 2) + '\n', 'utf8');
}

console.log(`tokens: palette=${Object.keys(T.color.palette).length}, semantic=${Object.keys(T.color.semantic).length}, scale=${Object.keys(T.typography.scale).length}, ships=${shipKeys.length}, bosses=${bossKeys.length}`);
console.log(`contrast: ${checks.filter((c) => c.pass).length}/${checks.length} pass`);
for (const c of checks) {
  if (!c.pass) console.log(`  [WARN] ${c.label}: ${c.ratio}:1 < ${c.min}:1`);
}
for (const p of semanticPairs) console.log(`  semantic ΔL* ${p.pair} = ${p.dLStar} (${p.nonColorCue})`);
for (const w of warnings) console.log('  [WARN] ' + w);
for (const e of errors) console.log('  [FAIL] ' + e);
if (errors.length) process.exit(1);
console.log(checkOnly ? 'TOKEN CHECK: PASS' : `wrote ${CSS_PATH.replace(process.cwd() + '/', '')} + contrast-report.json`);
