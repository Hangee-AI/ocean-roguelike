#!/usr/bin/env node
// P20-10 字体缺字检测（Node 零依赖；干净 clone 可直接跑）。
// 校验：
//   1) 两个字体文件存在、体积在目标内、sha256 与 manifest 一致
//   2) 字符表（从 data/文案抽取）在「标题 ∪ 正文」字形集合里 100% 覆盖，缺字为 0
//   3) 标题硬样本全部被标题字体覆盖；常用字/生僻字分类与统计一致
// 用法：
//   npm run check:fonts
//   node tools/fonts/check_fonts.mjs --text "任意新文案"
//   node tools/fonts/check_fonts.mjs --json
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (name, def = '') => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def;
};
const expectJson = argv.includes('--json');
const extraText = opt('--text', '');
const FONT_DIR = join(ROOT, 'assets', 'fonts');
const META = join(ROOT, 'tools', 'fonts', 'fonts.manifest.json');

const failures = [];
const fail = (m) => failures.push(m);
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

if (!existsSync(META)) {
  console.error('[FAIL] 缺少 tools/fonts/fonts.manifest.json；先运行 python3 tools/fonts/build_fonts.py');
  process.exit(1);
}
const meta = JSON.parse(readFileSync(META, 'utf8'));
const fam = meta.families || {};
const families = {};
for (const kind of ['title', 'body', 'num']) {
  const f = fam[kind];
  if (!f) { fail(`manifest 缺少 families.${kind}`); continue; }
  const abs = join(ROOT, f.file);
  if (!existsSync(abs)) { fail(`缺少字体文件：${f.file}`); continue; }
  const st = statSync(abs);
  const buf = readFileSync(abs);
  const hash = sha256(buf);
  if (hash !== f.sha256) fail(`${f.file} sha256 不一致（manifest ${f.sha256.slice(0, 12)}… 实际 ${hash.slice(0, 12)}…）`);
  if (st.size > f.maxBytes) fail(`${f.file} 体积 ${st.size}B 超过目标 ${f.maxBytes}B`);
  if (st.size !== f.bytes) fail(`${f.file} 体积与 manifest 不一致（${st.size} vs ${f.bytes}）`);
  const glyphs = new Set(Array.from(f.glyphs || ''));
  if (glyphs.size !== f.glyphCount) fail(`${f.file} glyphCount 与 glyphs 不一致`);
  families[kind] = { ...f, bytesNow: st.size, glyphSet: glyphs };
}

// 字符表校验
let charsetText = '';
if (meta.charset && meta.charset.file) {
  const csPath = join(ROOT, meta.charset.file);
  if (!existsSync(csPath)) fail(`缺少字符表：${meta.charset.file}`);
  else {
    charsetText = readFileSync(csPath, 'utf8');
    const hash = sha256(readFileSync(csPath));
    if (hash !== meta.charset.sha256) fail(`charset.txt sha256 不一致（请重跑 extract_charset + build_fonts）`);
    const chars = [...new Set(Array.from(charsetText).filter((c) => c !== '\n' && c !== '\r'))];
    if (chars.length !== meta.charset.total) fail(`charset 数量 ${chars.length} 与 manifest ${meta.charset.total} 不一致`);
    const common = Array.from(meta.charset.common.chars || '');
    const rare = Array.from(meta.charset.rare.chars || '');
    if (common.length !== meta.charset.common.count) fail('common 字符数与 manifest 不一致');
    if (rare.length !== meta.charset.rare.count) fail('rare 字符数与 manifest 不一致');
    if (common.length + rare.length !== chars.length) fail('common+rare 数量 != charset total');
    const union = [...common, ...rare].sort().join('');
    if (union !== chars.sort().join('')) fail('common/rare 分类未完整覆盖 charset');
    if (!expectJson) {
      console.log(`字符表：${chars.length} 字符（CJK ${meta.charset.cjk}；常用 ${common.length} / 生僻 ${rare.length}）`);
      const rareCjk = rare.filter((c) => { const cp = c.codePointAt(0); return cp >= 0x4e00 && cp <= 0x9fff; });
      if (rareCjk.length) console.log(`生僻/二级字样本：${rareCjk.slice(0, 32).join('')}${rareCjk.length > 32 ? '…' : ''}`);
    }
  }
}

const unionGlyphs = new Set();
for (const k of Object.keys(families)) for (const c of families[k].glyphSet) unionGlyphs.add(c);

const missingCharset = [];
for (const ch of new Set(Array.from(charsetText))) {
  if (ch === '\n' || ch === '\r') continue;
  if (!unionGlyphs.has(ch)) missingCharset.push(ch);
}
if (missingCharset.length) fail(`缺字 ${missingCharset.length}：${missingCharset.slice(0, 40).join('')}`);

const titleMissing = [];
const titleSet = families.title ? families.title.glyphSet : new Set();
for (const ch of new Set(Array.from(meta.titleRequiredText || ''))) {
  if (ch === '\n' || ch === '\r') continue;
  if (!titleSet.has(ch)) titleMissing.push(ch);
}
if (titleMissing.length) fail(`标题字体缺字 ${titleMissing.length}：${titleMissing.join('')}`);

if (extraText) {
  const miss = [...new Set(Array.from(extraText))].filter((c) => c !== '\n' && c !== '\r' && !unionGlyphs.has(c));
  if (miss.length) fail(`指定文本缺字 ${miss.length}：${miss.join('')}`);
  else if (!expectJson) console.log(`指定文本缺字检测：0（${Array.from(extraText).length} 字符）`);
}

const totalBytes = Object.values(families).reduce((s, f) => s + (f.bytesNow || 0), 0);
if (meta.targets && totalBytes > meta.targets.totalMaxBytes) {
  fail(`字体合计 ${totalBytes}B 超过目标 ${meta.targets.totalMaxBytes}B`);
}

const report = {
  ok: failures.length === 0,
  failures,
  charset: meta.charset ? {
    total: meta.charset.total, cjk: meta.charset.cjk,
    common: meta.charset.common.count, rare: meta.charset.rare.count,
  } : null,
  families: Object.fromEntries(Object.entries(families).map(([k, f]) => [k, {
    file: f.file, bytes: f.bytesNow, maxBytes: f.maxBytes, glyphCount: f.glyphSet.size,
  }])),
  totalBytes,
  missingCharset: missingCharset.length,
  titleMissing: titleMissing.length,
};
if (expectJson) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`字体：title ${families.title?.bytesNow ?? '?'}B / body ${families.body?.bytesNow ?? '?'}B / num ${families.num?.bytesNow ?? '?'}B / 合计 ${totalBytes}B`);
  if (failures.length) {
    for (const f of failures) console.error(`[FAIL] ${f}`);
    console.error(`FONT CHECK: FAIL（${failures.length} 项）`);
    process.exit(1);
  }
  console.log('缺字检测：0 缺字（全字符表 + 标题硬样本）');
  console.log('FONT CHECK: PASS');
}
if (failures.length) process.exitCode = 1;
