#!/usr/bin/env node
// 把美术线 docs/P24/bg/manifest.json 同步为运行时主菜单轮换背景清单。
// - 分层素材（docs/P24/bg/<scene-id>/）复制到 assets/art/p24/bg/<scene-id>/（保留两档分辨率）
// - 生成 js/menubgmanifest.js；未交付时保留当前 4 张视觉线生成图，不报错不中断。
// 用法：node tools/p24/sync_menu_bg.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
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

function copyEntry(val, sceneId) {
  if (!val) return val;
  if (typeof val === 'string') {
    const src = resolve(DOCS_BG, val);
    const rel = relative(DOCS_BG, src);
    if (!rel.startsWith('..') && existsSync(src) && statSync(src).isFile()) {
      const dst = join(OUT_DIR, rel);
      mkdirSync(dirname(dst), { recursive: true });
      copyFileSync(src, dst);
      return 'assets/art/p24/bg/' + rel.replace(/\\/g, '/');
    }
    return val;
  }
  if (Array.isArray(val)) return val.map((v) => copyEntry(v, sceneId));
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = copyEntry(v, sceneId);
    return out;
  }
  return val;
}

const scenes = scenesRaw.map((sc, i) => {
  const sid = String((sc && (sc.id || sc.scene || sc.sceneId)) || `scene${i}`);
  return copyEntry({ ...sc, id: sid }, sid);
});
const holdRaw = raw.rotation && Number(raw.rotation.hold);
const fadeRaw = raw.rotation && Number(raw.rotation.fade);
const manifest = {
  version: raw.version || 'p24-docs-manifest',
  rotation: {
    hold: Number.isFinite(holdRaw) ? Math.max(8, Math.min(12, holdRaw)) : 10,
    fade: Number.isFinite(fadeRaw) ? Math.max(0.6, Math.min(4, fadeRaw)) : 1.8,
  },
  scenes,
};

const js = `// 自动生成：tools/p24/sync_menu_bg.mjs（来源 docs/P24/bg/manifest.json）\n` +
  `// 请勿手改；美术线更新分层素材后重跑同步脚本。\nexport const MENU_BG_MANIFEST = ${JSON.stringify(manifest, null, 2)};\n`;
writeFileSync(OUT_JS, js, 'utf8');
console.log(`[ok] 已同步 ${scenes.length} 个场景到 ${relative(ROOT, OUT_DIR)}，并重写 js/menubgmanifest.js`);
console.log(`     轮换 hold=${manifest.rotation.hold}s / fade=${manifest.rotation.fade}s`);
