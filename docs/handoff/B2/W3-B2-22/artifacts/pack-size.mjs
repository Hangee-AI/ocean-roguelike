#!/usr/bin/env node
// B2-22 包体明细测量（只读，不改门禁）。
// 与 server/package-check.mjs 用同一份 project.config.json 的 packOptions.ignore，
// 额外输出：文件数/原始字节、Top10 文件、按扩展名构成、gzip 估算（非官方打包体积）。
// 用法（仓库根目录）：node docs/handoff/B2/W3-B2-22/artifacts/pack-size.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../..');
const config = JSON.parse(readFileSync(join(ROOT, 'project.config.json'), 'utf8'));
const rules = ((config.packOptions && config.packOptions.ignore) || []).map((r) => ({
  type: r.type,
  value: String(r.value || '').replace(/\\/g, '/'),
}));

function ignored(rel, isDir) {
  for (const r of rules) {
    if (r.type === 'folder' && (rel === r.value || rel.startsWith(`${r.value}/`))) return true;
    if (r.type === 'file' && !isDir && rel === r.value) return true;
    if (r.type === 'suffix' && !isDir && rel.endsWith(r.value)) return true;
  }
  return false;
}

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules') continue;
    const abs = join(dir, name);
    const rel = abs.slice(ROOT.length + 1).split(sep).join('/');
    const st = statSync(abs);
    if (st.isDirectory()) {
      if (!ignored(rel, true)) walk(abs);
    } else if (!ignored(rel, false)) {
      files.push({ rel, size: st.size });
    }
  }
})(ROOT);

const total = files.reduce((s, f) => s + f.size, 0);
const gz = files.reduce((s, f) => s + gzipSync(readFileSync(join(ROOT, f.rel)), { level: 9 }).length, 0);
const byExt = new Map();
for (const f of files) {
  const ext = extname(f.rel).toLowerCase() || '(none)';
  const cur = byExt.get(ext) || { count: 0, size: 0 };
  cur.count++;
  cur.size += f.size;
  byExt.set(ext, cur);
}
const top = [...files].sort((a, b) => b.size - a.size).slice(0, 10);
const out = {
  schema: 'b22-pack-size-v1',
  projectConfig: 'project.config.json',
  ignoreRules: rules,
  files: files.length,
  bytes: total,
  mb: +(total / 1048576).toFixed(3),
  gzipBytes: gz,
  gzipMb: +(gz / 1048576).toFixed(3),
  byExt: Object.fromEntries([...byExt.entries()].sort((a, b) => b[1].size - a[1].size)),
  topFiles: top.map((f) => ({ rel: f.rel, bytes: f.size })),
};
console.log(JSON.stringify(out, null, 2));
