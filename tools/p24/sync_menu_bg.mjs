#!/usr/bin/env node
// 把美术线 docs/P24/bg/manifest.json 同步为运行时主菜单轮换背景清单。
// - 分层素材（docs/P24/bg/<scene-id>/<layer>-<size>.webp）复制到 assets/art/p24/bg/（分包，不进主包）
// - 生成 js/menubgmanifest.js（4 场景 × far/mid/near/light + composite，两档分辨率 + MOTION_SPEC 参数）
// - 未交付时保留当前清单，不报错不中断。
// 用法：node tools/p24/sync_menu_bg.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS_BG = join(ROOT, 'docs', 'P24', 'bg');
const MANIFEST = join(DOCS_BG, 'manifest.json');
const OUT_JS = join(ROOT, 'js', 'menubgmanifest.js');
const OUT_DIR = join(ROOT, 'assets', 'art', 'p24', 'bg');

if (!existsSync(MANIFEST)) {
  console.log('[skip] docs/P24/bg/manifest.json 尚未交付；保留现有 js/menubgmanifest.js（4 张视觉线生成图）');
  process.exit(0);
}

const raw = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const scenesRaw = Array.isArray(raw) ? raw : (raw.scenes || raw.items || []);
if (!Array.isArray(scenesRaw) || !scenesRaw.length) {
  console.error('[fail] manifest 缺少 scenes');
  process.exit(1);
}
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const copied = new Map();
let copiedBytes = 0;
let missing = 0;
function copyAsset(rel, sceneId) {
  if (typeof rel !== 'string' || !rel) return null;
  const src = resolve(DOCS_BG, rel);
  if (!src.startsWith(DOCS_BG + sep) || !existsSync(src) || !statSync(src).isFile()) {
    console.error(`[fail] 缺少素材: ${sceneId}/${rel}`);
    missing++;
    return null;
  }
  const relOut = relative(DOCS_BG, src).replace(/\\/g, '/');
  if (!copied.has(relOut)) {
    const dst = join(OUT_DIR, relOut);
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
    copied.set(relOut, statSync(dst).size);
    copiedBytes += statSync(dst).size;
  }
  return 'assets/art/p24/bg/' + relOut;
}

function pairSizes(sizeMap, layer, sceneId) {
  if (!sizeMap || typeof sizeMap !== 'object') return null;
  const keys = Object.keys(sizeMap).sort();
  const hiKey = keys.find((k) => /^1280x720$/.test(k)) || keys[keys.length - 1];
  const loKey = keys.find((k) => /^844x390$/.test(k)) || keys[0];
  return {
    hi: copyAsset(sizeMap[hiKey], sceneId),
    lo: copyAsset(sizeMap[loKey], sceneId),
  };
}

const orderIds = (raw.rotation && Array.isArray(raw.rotation.order)) ? raw.rotation.order : scenesRaw.map((s, i) => String(s.id || s.scene || `scene${i}`));
const byId = new Map(scenesRaw.map((sc, i) => [String((sc && (sc.id || sc.scene || sc.sceneId)) || `scene${i}`), sc]));
const compOrder = (raw.compositing && Array.isArray(raw.compositing.order)) ? raw.compositing.order : [];
const layerNames = Array.isArray(raw.layers) ? raw.layers : ['far', 'mid', 'near', 'light', 'composite'];

const scenes = orderIds.map((sid, orderIdx) => {
  const sc = byId.get(String(sid));
  if (!sc) {
    console.error(`[fail] rotation.order 引用了不存在的场景: ${sid}`);
    process.exit(1);
  }
  const files = sc.files || {};
  const entryMap = {};
  for (const [layer, sizeMap] of Object.entries(files)) entryMap[layer] = pairSizes(sizeMap, layer, sid);
  const layers = layerNames.filter((l) => l !== 'composite' && entryMap[l] && entryMap[l].hi).map((l) => {
    const c = compOrder.find((x) => x && x.layer === l);
    return {
      id: l,
      hi: entryMap[l].hi,
      lo: entryMap[l].lo,
      blend: (c && c.blend) || (l === 'light' ? 'lighter' : 'source-over'),
      motion: (sc.motion && sc.motion[l]) || null,
    };
  });
  const composite = entryMap.composite || null;
  const nearMotion = sc.motion && sc.motion.near;
  return {
    id: String(sid),
    label: sc.name_zh || sc.label || String(sid),
    order: Number.isFinite(+sc.order) ? +sc.order : orderIdx + 1,
    layers,
    composite,
    motion: sc.motion || null,
    fogBand: Array.isArray(nearMotion && nearMotion.fog_band_y) ? nearMotion.fog_band_y : null,
  };
});

const rot = raw.rotation || {};
const comp = raw.compositing || {};
const lan = raw.lantern || {};
const lowDeg = (raw.degradation && raw.degradation.low_tier) || {};
const manifest = {
  version: raw.version || 'p24-docs-manifest',
  mode: 'layered',
  source: 'docs/P24/bg/manifest.json',
  rotation: {
    hold: clamp(Number.isFinite(+rot.interval_s) ? +rot.interval_s : (Number.isFinite(+rot.hold) ? +rot.hold : 10), 8, 12),
    fade: clamp(Number.isFinite(+rot.crossfade_s) ? +rot.crossfade_s : 1.8, 0.6, 4),
    midFade: 1.4,
    lowFade: clamp(Number.isFinite(+lowDeg.crossfade_s) ? +lowDeg.crossfade_s : 0.8, 0.4, 2),
  },
  compositing: {
    background_fill: comp.background_fill || '#06161B',
    overscan_scale: Number.isFinite(+comp.overscan_scale) ? +comp.overscan_scale : 1.06,
  },
  lantern: {
    breath_period_s: Number.isFinite(+lan.breath_period_s) ? +lan.breath_period_s : 3.8,
    opacity_range: Array.isArray(lan.opacity_range) ? lan.opacity_range : [0.82, 1.0],
    second_harmonic_period_s: Number.isFinite(+lan.second_harmonic_period_s) ? +lan.second_harmonic_period_s : 6.1,
    second_harmonic_weight: Number.isFinite(+lan.second_harmonic_weight) ? +lan.second_harmonic_weight : 0.3,
    min_opacity: Number.isFinite(+lan.min_opacity) ? +lan.min_opacity : 0.82,
  },
  scenes,
};
if (missing) {
  console.error(`[fail] 共 ${missing} 个素材缺失，未写入清单`);
  process.exit(1);
}

const js = `// 自动生成：tools/p24/sync_menu_bg.mjs（来源 docs/P24/bg/manifest.json）\n` +
  `// 请勿手改；美术线更新分层素材后重跑同步脚本。\nexport const MENU_BG_MANIFEST = ${JSON.stringify(manifest, null, 2)};\n`;
writeFileSync(OUT_JS, js, 'utf8');
console.log(`[ok] 已同步 ${scenes.length} 个场景 / ${copied.size} 个素材到 assets/art/p24/bg（${(copiedBytes / 1024 / 1024).toFixed(2)} MB）`);
console.log(`     分层=${scenes[0] && scenes[0].layers.map((l) => l.id).join('+')}；轮换 hold=${manifest.rotation.hold}s / fade=${manifest.rotation.fade}s / lowFade=${manifest.rotation.lowFade}s`);
console.log(`     已重写 js/menubgmanifest.js`);
