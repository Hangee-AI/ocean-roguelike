#!/usr/bin/env node
// 墨海手记 · 木刻/铜版画 SVG 图标构建（P20-01）
// 源文件：assets/icons/svg/*.svg（32×32 viewBox，统一 1.6 描边）
// 生成：js/design/icon-data.js（纯数据，运行时 Canvas 用路径解析器重绘，不使用位图）
// 用法：node tools/build_icons.mjs [--check]
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SVG_DIR = join(ROOT, 'assets', 'icons', 'svg');
const OUT = join(ROOT, 'js', 'design', 'icon-data.js');
const CHECK = process.argv.includes('--check');

const REQUIRED = ['broadside', 'lightning', 'sail', 'compass', 'evo_broadside', 'evo_lightning'];

function parseSvg(src, name) {
  const vb = /viewBox="([^"]+)"/.exec(src);
  const width = /stroke-width="([\d.]+)"/.exec(src);
  if (!vb || vb[1] !== '0 0 32 32') throw new Error(`${name}: viewBox 必须是 0 0 32 32`);
  if (!width || Number(width[1]) !== 1.6) throw new Error(`${name}: 统一描边必须为 1.6`);
  const items = [];
  const re = /<path\b([^>]*)\/?>/g;
  let m;
  while ((m = re.exec(src))) {
    const attrs = m[1];
    const d = /\bd="([^"]+)"/.exec(attrs);
    if (!d) continue;
    const cls = /\bclass="([^"]+)"/.exec(attrs);
    const fill = /\bfill="([^"]+)"/.exec(attrs);
    const kind = (cls && cls[1].includes('f')) || (fill && fill[1] === 'currentColor') ? 'f' : 's';
    items.push([kind, d[1].replace(/\s+/g, ' ').trim()]);
  }
  if (!items.length) throw new Error(`${name}: 没有 <path> 路径`);
  return items;
}

const files = readdirSync(SVG_DIR).filter((f) => f.endsWith('.svg')).sort();
const data = {};
for (const f of files) {
  const name = f.replace(/\.svg$/, '');
  data[name] = parseSvg(readFileSync(join(SVG_DIR, f), 'utf8'), name);
}
for (const need of REQUIRED) {
  if (!data[need]) throw new Error(`缺少必需图标：${need}.svg`);
}
const body = `// 由 tools/build_icons.mjs 从 assets/icons/svg/*.svg 生成，请勿手改。
// 统一 32×32 viewBox / 1.6 描边 / 无 AI 位图；"s"=描边路径，"f"=填色路径。
export const ICON_DATA = Object.freeze(${JSON.stringify(data, null, 2)});

export const ICON_NAMES = Object.freeze(${JSON.stringify(files.map((f) => f.replace(/\.svg$/, '')))});
`;
if (CHECK) {
  const old = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  if (old !== body) {
    console.error('[FAIL] js/design/icon-data.js 与 SVG 源不一致，请运行 node tools/build_icons.mjs');
    process.exit(1);
  }
  console.log(`[OK] ${files.length} 个 SVG 图标与生成数据一致`);
} else {
  writeFileSync(OUT, body);
  console.log(`已生成 js/design/icon-data.js：${files.length} 个图标（${Object.keys(data).join(', ')}）`);
}
