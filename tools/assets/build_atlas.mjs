#!/usr/bin/env node
// P20-10 资源管线：扫描 assets/p20/ 自动生成图集（纯 Node 零依赖 PNG 编解码）+ manifest。
// 约定：
//   assets/p20/icons/*.png         → 图标（帧 id: icons/<name>）
//   assets/p20/illustrations/*.png → 插画（帧 id: illustrations/<name>）
//   assets/p20/ui9/*.png           → 9-slice 面板/按钮（帧 id: ui9/<name>，边距在 ui9/insets.json）
// 产物：
//   assets/p20/atlas/atlas_<group>.<contentHash8>.png   内容寻址文件名（可永久缓存）
//   assets/p20/manifest.json                            运行时唯一索引（帧矩形/9-slice/哈希）
// 用法：
//   node tools/assets/build_atlas.mjs            # 生成
//   node tools/assets/build_atlas.mjs --check    # 只校验，产物与源不一致则非 0 退出
//   node tools/assets/build_atlas.mjs --json     # 在 --check 下输出 JSON
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const P20 = join(ROOT, 'assets', 'p20');
const ATLAS_DIR = join(P20, 'atlas');
const MANIFEST = join(P20, 'manifest.json');
// 源目录约定（运行时只带 manifest + 内容寻址图集，源目录被 packOptions.ignore 排除）：
//   icons/illustrations/ui9 + P20-06 接入的卡框分组（按稀有度拆分，运行时按需懒加载）与 hud 延后预热图集
const GROUPS = [
  'icons', 'illustrations', 'ui9',
  'card_common', 'card_rare', 'card_epic', 'card_legendary',
  'hud',
];
const PAD = 2;
const MAX_WIDTH = 1024;
const argv = process.argv.slice(2);
const CHECK = argv.includes('--check');
const JSON_OUT = argv.includes('--json');

// ── 最小 PNG 编解码（8-bit，color type 0/2/3/6；非隔行）──
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}
function decodePng(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) if (buf[i] !== sig[i]) throw new Error('不是合法 PNG（签名错误）');
  let off = 8;
  let w = 0, h = 0, bitDepth = 0, colorType = 0, interlace = 0;
  let palette = null, trns = null;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    off += 12 + len;
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9]; interlace = data[12];
    } else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  if (!w || !h) throw new Error('PNG 缺少 IHDR');
  if (bitDepth !== 8) throw new Error(`仅支持 8-bit PNG（当前 ${bitDepth}-bit）`);
  if (interlace !== 0) throw new Error('不支持隔行扫描 PNG');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error(`不支持的 PNG colorType=${colorType}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * channels;
  const rows = Buffer.alloc(stride * h);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[pos++];
    const cur = rows.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? rows.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const b = raw[pos++];
      const a = x >= channels ? cur[x - channels] : 0;
      const up = prev ? prev[x] : 0;
      const ul = prev && x >= channels ? prev[x - channels] : 0;
      let v;
      if (f === 0) v = b;
      else if (f === 1) v = (b + a) & 255;
      else if (f === 2) v = (b + up) & 255;
      else if (f === 3) v = (b + ((a + up) >> 1)) & 255;
      else if (f === 4) v = (b + paeth(a, up, ul)) & 255;
      else throw new Error(`未知 PNG filter=${f}`);
      cur[x] = v;
    }
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = y * stride + x * channels;
      const di = (y * w + x) * 4;
      if (colorType === 6) {
        rgba[di] = rows[si]; rgba[di + 1] = rows[si + 1]; rgba[di + 2] = rows[si + 2]; rgba[di + 3] = rows[si + 3];
      } else if (colorType === 2) {
        rgba[di] = rows[si]; rgba[di + 1] = rows[si + 1]; rgba[di + 2] = rows[si + 2]; rgba[di + 3] = 255;
      } else if (colorType === 0) {
        rgba[di] = rgba[di + 1] = rgba[di + 2] = rows[si]; rgba[di + 3] = 255;
      } else if (colorType === 4) {
        rgba[di] = rgba[di + 1] = rgba[di + 2] = rows[si]; rgba[di + 3] = rows[si + 1];
      } else if (colorType === 3) {
        const idx = rows[si];
        const p = idx * 3;
        rgba[di] = palette[p]; rgba[di + 1] = palette[p + 1]; rgba[di + 2] = palette[p + 2];
        rgba[di + 3] = trns && idx < trns.length ? trns[idx] : 255;
      }
    }
  }
  return { w, h, data: rgba };
}
function pngChunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePng({ w, h, data }) {
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0; // filter None（确定性输出）
    data.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── 工具 ──
const sha = (b) => createHash('sha256').update(b).digest('hex');
const nextPow2 = (v) => { let n = 1; while (n < v) n <<= 1; return n; };

function readInsets(group) {
  const p = join(P20, group, 'insets.json');
  if (!existsSync(p)) {
    if (group === 'ui9') throw new Error('缺少 assets/p20/ui9/insets.json（9-slice 必须声明四边距）');
    return null;
  }
  const raw = JSON.parse(readFileSync(p, 'utf8'));
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!Array.isArray(v) || v.length !== 4 || v.some((n) => !Number.isInteger(n) || n < 0)) {
      throw new Error(`insets.json 的 ${k} 必须是 [left, top, right, bottom] 非负整数`);
    }
    out[k] = v.map((n) => n);
  }
  return out;
}

function collect(group) {
  const dir = join(P20, group);
  if (!existsSync(dir)) return [];
  const items = [];
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith('.png') || name.startsWith('.')) continue;
    const abs = join(dir, name);
    if (!statSync(abs).isFile()) continue;
    const rel = `assets/p20/${group}/${name}`;
    const decoded = decodePng(readFileSync(abs));
    const id = name.replace(/\.png$/, '');
    items.push({ group, id, name, rel, ...decoded, sourceHash: sha(decoded.data) });
  }
  return items;
}

function pack(items) {
  if (!items.length) return null;
  const totalArea = items.reduce((s, it) => s + (it.w + PAD * 2) * (it.h + PAD * 2), 0);
  const maxItemW = Math.max(...items.map((it) => it.w + PAD * 2));
  let width = Math.min(MAX_WIDTH, nextPow2(Math.max(maxItemW, Math.ceil(Math.sqrt(totalArea * 1.25)))));
  if (width < maxItemW) throw new Error(`图集单帧过宽（${maxItemW}px）`);
  const sorted = [...items].sort((a, b) => (b.h - a.h) || a.id.localeCompare(b.id));
  let x = PAD, y = PAD, rowH = 0;
  const placed = [];
  for (const it of sorted) {
    if (x + it.w + PAD > width) { x = PAD; y += rowH + PAD; rowH = 0; }
    placed.push({ ...it, ax: x, ay: y });
    x += it.w + PAD;
    if (it.h > rowH) rowH = it.h;
  }
  const height = nextPow2(Math.max(1, y + rowH + PAD));
  if (height > 4096) throw new Error(`图集高度 ${height}px 超过 4096，请拆分分组`);
  const data = Buffer.alloc(width * height * 4);
  for (const it of placed) {
    for (let row = 0; row < it.h; row++) {
      const src = row * it.w * 4;
      const dst = ((it.ay + row) * width + it.ax) * 4;
      it.data.copy(data, dst, src, src + it.w * 4);
    }
  }
  return { w: width, h: height, data, placed };
}

const groupInsets = {};
const allGroups = {};
for (const group of GROUPS) {
  groupInsets[group] = readInsets(group);
  allGroups[group] = collect(group);
}
for (const group of GROUPS) {
  const insets = groupInsets[group];
  if (!insets) continue;
  const names = new Set((allGroups[group] || []).map((it) => it.id));
  for (const id of names) if (!insets[id]) throw new Error(`${group}/${id}.png 缺少 insets.json 边距声明`);
  for (const k of Object.keys(insets)) if (!names.has(k)) throw new Error(`${group}/insets.json 声明了不存在的 ${group}/${k}.png`);
  for (const it of allGroups[group] || []) {
    const [l, t, r, b] = insets[it.id];
    if (l + r >= it.w || t + b >= it.h) {
      throw new Error(`${group}/${it.id}.png 边距 [${insets[it.id]}] 与尺寸 ${it.w}x${it.h} 冲突（必须 左右/上下 留出至少 1px 中心）`);
    }
  }
}

const manifest = {
  schema: 'p20-atlas-manifest-v1',
  generatedBy: 'tools/assets/build_atlas.mjs',
  convention: {
    sources: {
      icons: 'assets/p20/icons/<name>.png',
      illustrations: 'assets/p20/illustrations/<name>.png',
      ui9: 'assets/p20/ui9/<name>.png + assets/p20/ui9/insets.json [left,top,right,bottom]',
      cards: 'assets/p20/card_<rarity>/card_frame_<rarity>.png + insets.json（按稀有度分图集懒加载）',
      hud: 'assets/p20/hud/<name>.png（HUD 图标图集，首帧后延后预热）',
    },
    frameId: '<group>/<name>',
    padding: PAD,
    compression: 'atlas PNG 8-bit RGBA / zlib level 9；源素材 PNG8-256 量化（图标≤4KB/插画≤20KB）；产物内容寻址文件名可长期缓存',
    cache: 'atlas 文件名含内容哈希 → Cache-Control: public, max-age=31536000, immutable；manifest.json 短缓存/no-cache，按 sha256 校验',
  },
  atlases: {},
  frames: {},
  nineSlice: {},
};

const expectedFiles = new Map();
for (const group of GROUPS) {
  const items = allGroups[group];
  const packed = pack(items);
  if (!packed) continue;
  const png = encodePng(packed);
  const hash = sha(png).slice(0, 8);
  const file = `assets/p20/atlas/atlas_${group}.${hash}.png`;
  expectedFiles.set(file, png);
  manifest.atlases[group] = {
    file,
    size: [packed.w, packed.h],
    bytes: png.length,
    sha256: sha(png),
    frames: packed.placed.length,
  };
  const gIns = groupInsets[group];
  for (const it of packed.placed) {
    const fid = `${it.group}/${it.id}`;
    const frame = {
      atlas: group,
      x: it.ax, y: it.ay, w: it.w, h: it.h,
      source: it.rel,
      sourceSize: [it.w, it.h],
      hash: it.sourceHash.slice(0, 16),
      insets: gIns ? gIns[it.id] : null,
      nineSlice: !!(gIns && gIns[it.id]),
    };
    manifest.frames[fid] = frame;
    if (gIns && gIns[it.id]) {
      manifest.nineSlice[fid] = {
        frame: fid,
        insets: gIns[it.id],
        sourceSize: [it.w, it.h],
        minWidth: gIns[it.id][0] + gIns[it.id][2] + 1,
        minHeight: gIns[it.id][1] + gIns[it.id][3] + 1,
      };
    }
  }
}
const manifestText = JSON.stringify(manifest, null, 2) + '\n';

if (CHECK) {
  const problems = [];
  if (!existsSync(MANIFEST)) problems.push('缺少 assets/p20/manifest.json');
  else {
    const old = readFileSync(MANIFEST, 'utf8');
    if (old !== manifestText) problems.push('assets/p20/manifest.json 与源素材不一致（请运行 npm run assets:build）');
  }
  const actualAtlases = existsSync(ATLAS_DIR)
    ? readdirSync(ATLAS_DIR).filter((f) => f.endsWith('.png'))
    : [];
  const expectNames = [...expectedFiles.keys()].map((f) => f.split('/').pop()).sort();
  const actualNames = actualAtlases.sort();
  for (const name of expectNames) {
    if (!actualNames.includes(name)) problems.push(`缺少图集文件：assets/p20/atlas/${name}`);
    else {
      const abs = join(ATLAS_DIR, name);
      const buf = readFileSync(abs);
      if (!buf.equals(expectedFiles.get(`assets/p20/atlas/${name}`))) problems.push(`图集内容不一致：${name}`);
    }
  }
  for (const name of actualNames) {
    if (!expectNames.includes(name)) problems.push(`存在过期图集文件：assets/p20/atlas/${name}`);
  }
  const report = {
    ok: problems.length === 0,
    groups: Object.fromEntries(Object.entries(manifest.atlases).map(([g, a]) => [g, { file: a.file, size: a.size, bytes: a.bytes, frames: a.frames }])),
    frameCount: Object.keys(manifest.frames).length,
    nineSlice: Object.keys(manifest.nineSlice).length,
    problems,
  };
  if (JSON_OUT) console.log(JSON.stringify(report, null, 2));
  else if (problems.length) {
    for (const p of problems) console.error(`[FAIL] ${p}`);
    console.error('ATLAS CHECK: FAIL');
  } else {
    console.log(`ATLAS CHECK: PASS（${report.frameCount} 帧 / ${Object.keys(manifest.atlases).length} 图集 / ${report.nineSlice} 个 9-slice）`);
    for (const [g, a] of Object.entries(report.groups)) console.log(`  ${g}: ${a.file} ${a.size[0]}x${a.size[1]} ${(a.bytes / 1024).toFixed(1)}KB / ${a.frames} 帧`);
  }
  if (problems.length) process.exit(1);
} else {
  mkdirSync(ATLAS_DIR, { recursive: true });
  // 清理同组旧哈希图集（保留其它未知文件会在 --check 失败）
  for (const name of readdirSync(ATLAS_DIR)) {
    const rel = `assets/p20/atlas/${name}`;
    if (name.endsWith('.png') && !expectedFiles.has(rel)) unlinkSync(join(ATLAS_DIR, name));
  }
  for (const [rel, buf] of expectedFiles) writeFileSync(join(ROOT, rel), buf);
  writeFileSync(MANIFEST, manifestText, 'utf8');
  const total = [...expectedFiles.values()].reduce((s, b) => s + b.length, 0);
  console.log(`已生成 assets/p20/manifest.json + ${expectedFiles.size} 张图集（${(total / 1024).toFixed(1)}KB / ${Object.keys(manifest.frames).length} 帧 / ${Object.keys(manifest.nineSlice).length} 个 9-slice）`);
  for (const [g, a] of Object.entries(manifest.atlases)) {
    console.log(`  ${g}: ${a.file} ${a.size[0]}x${a.size[1]} ${(a.bytes / 1024).toFixed(1)}KB / ${a.frames} 帧`);
  }
}
