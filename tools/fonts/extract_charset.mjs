#!/usr/bin/env node
// 从现有 js/**/*.js 的字符串字面量（玩家可见文案 / data_* / config / 图鉴 / 引导）抽取字符表。
// 只扫描字符串与模板字面量，跳过注释，避免把开发注释里的生僻字算进字体子集。
// 用法：
//   node tools/fonts/extract_charset.mjs                 # 写 tools/fonts/charset.txt 并打印统计
//   node tools/fonts/extract_charset.mjs --stdout         # 只打印字符表
//   node tools/fonts/extract_charset.mjs --out <file>
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (name, def = '') => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def;
};
const outPath = resolve(ROOT, opt('--out', 'tools/fonts/charset.txt'));
const toStdout = argv.includes('--stdout');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}

// 轻量 JS 扫描器：只取单引号 / 双引号 / 模板字面量里的字符，跳过 // 与 /* */ 注释。
// 模板表达式 ${...} 里的字符串同样会被扫描。
function extractFromSource(src) {
  const chars = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && d === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const q = c;
      i++;
      while (i < n && src[i] !== q) {
        if (src[i] === '\\') {
          const e = src[i + 1];
          const map = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0' };
          if (e in map) chars.push(map[e]);
          else if (e === 'u' && src[i + 2] === '{') {
            const end = src.indexOf('}', i + 3);
            if (end > 0) {
              const cp = parseInt(src.slice(i + 3, end), 16);
              if (Number.isFinite(cp)) chars.push(String.fromCodePoint(cp));
              i = end + 1;
              continue;
            }
          } else if (e === 'u') {
            const cp = parseInt(src.slice(i + 2, i + 6), 16);
            if (Number.isFinite(cp)) chars.push(String.fromCodePoint(cp));
            i += 6;
            continue;
          } else if (e === 'x') {
            const cp = parseInt(src.slice(i + 2, i + 4), 16);
            if (Number.isFinite(cp)) chars.push(String.fromCodePoint(cp));
            i += 4;
            continue;
          } else if (e === '\n') {
            i += 2;
            continue;
          }
          i += 2;
          continue;
        }
        chars.push(src[i]);
        i++;
      }
      i++;
      continue;
    }
    i++;
  }
  return chars;
}

const files = [join(ROOT, 'game.js'), ...walk(join(ROOT, 'js'))].sort();
const set = new Set();
const perFile = [];
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const cs = extractFromSource(src);
  let cjk = 0;
  for (const ch of cs) {
    const cp = ch.codePointAt(0);
    if (cp < 0x20 && ch !== ' ' && ch !== '\n' && ch !== '\t') continue;
    if (cp === 0x7f) continue;
    set.add(ch);
    if (cp >= 0x4e00 && cp <= 0x9fff) cjk++;
  }
  perFile.push({ file: relative(ROOT, f).split(sep).join('/'), cjkSeen: cjk });
}
// 保证基础 ASCII 可见字符与常见中文标点始终有字形（即使文案里暂时没出现）
for (const ch of ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:;!?+-*/=()[]{}%#@&<>"\'\\|~`_^…—·“”‘’《》【】「」『』、。，；：？！（）：％') set.add(ch);
set.delete('\n'); set.delete('\r'); set.delete('\t');
const chars = [...set].sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
const text = chars.join('');
if (toStdout) {
  process.stdout.write(text + '\n');
} else {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, text + '\n', 'utf8');
  let cjk = 0;
  for (const ch of chars) { const cp = ch.codePointAt(0); if (cp >= 0x4e00 && cp <= 0x9fff) cjk++; }
  console.log(`字符表：${chars.length} 字符（CJK ${cjk}）→ ${relative(ROOT, outPath).split(sep).join('/')}`);
  console.log(`扫描文件：${files.length} 个（game.js + js/**/*.js 字符串字面量）`);
}
