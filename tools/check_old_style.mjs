#!/usr/bin/env node
// 旧样式清理检查（P20-02）：旧深绿框/旧字体/默认按钮/圆团图标/开发文字/emoji
// 用法：node tools/check_old_style.mjs [--json]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const JSON_OUT = process.argv.includes('--json');

const UI_SCOPE = [
  'js/menu.js', 'js/levelup.js', 'js/hud.js', 'js/actions.js', 'js/ui.js',
  'js/theme.js', 'js/typography.js', 'js/menubg.js', 'js/uikit.js',
  'js/design/components.js', 'js/design/icons.js',
];

const OLD_COLOR = /#(?:04100f|081a18|0b201c|102a24|2a1e14|3a2a1c|6faf98|8fc4b0|d6e2dc|b9c9c2|a0b2aa|73857e|b4655a|e2ece7|d8c7a4)|rgba\((?:11,32,28|8,26,24|4,16,15|150,180,168|143,196,176|160,178,170|214,226,220|115,133,126|111,175,152|180,101,90|216,199,164)[^)]*\)/gi;
const OLD_FONT = /Microsoft YaHei|PingFang|Times New Roman|STKaiti|Kaiti SC|sans-serif/g;
const ROUND_ICON = /cat\.halo|_tintIcon|_ICON_CACHE|halo:\s*E1|drawIconCircle/g;
const DEV_TEXT = /preview\s*·|拖动\s*=\s*摇杆/g;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{1F900}-\u{1F9FF}]/gu;
const SOFT_COLOR = /rgba\(\d|\b#[0-9a-fA-F]{3,8}\b/g;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.js')) out.push(relative(ROOT, p).replace(/\\/g, '/'));
  }
  return out;
}

function scan(rel, re) {
  let src = '';
  try { src = readFileSync(join(ROOT, rel), 'utf8'); } catch { return []; }
  const lines = src.split('\n');
  const hits = [];
  lines.forEach((line, i) => {
    re.lastIndex = 0;
    const m = line.match(re);
    if (m) hits.push({ file: rel, line: i + 1, match: m[0], text: line.trim().slice(0, 120) });
  });
  return hits;
}

const allJs = walk(join(ROOT, 'js')).concat(['game.js']);
const result = {
  scope: 'UI 三屏 + 组件库 + 交互层',
  uiFiles: UI_SCOPE,
  oldPalette: { ui: [], all: [] },
  oldFont: [],
  roundIcon: [],
  devText: [],
  emoji: [],
  softColor: {},
};
for (const f of UI_SCOPE) result.oldPalette.ui.push(...scan(f, OLD_COLOR));
for (const f of allJs) result.oldPalette.all.push(...scan(f, OLD_COLOR));
for (const f of UI_SCOPE) result.oldFont.push(...scan(f, OLD_FONT));
for (const f of UI_SCOPE) result.roundIcon.push(...scan(f, ROUND_ICON));
for (const f of [...allJs, 'preview.html']) result.devText.push(...scan(f, DEV_TEXT));
for (const f of [...new Set([...allJs, 'preview.html'])]) result.emoji.push(...scan(f, EMOJI));
for (const f of UI_SCOPE) {
  if (f === 'js/design/tokens.js') continue; // 令牌唯一来源允许写色值
  result.softColor[f] = scan(f, SOFT_COLOR).length;
}

const fail = result.oldPalette.ui.length + result.oldFont.length + result.roundIcon.length
  + result.devText.length + result.emoji.length;
if (JSON_OUT) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`范围：${result.scope}（${UI_SCOPE.length} 个文件）`);
  console.log(`旧色值/旧深绿面板：UI 范围 ${result.oldPalette.ui.length} 命中；全 js 历史 ${result.oldPalette.all.length} 命中（worldmap/artstyle/postfx 等非本轮三屏遗留，见下）`);
  const byFile = {};
  for (const h of result.oldPalette.all) byFile[h.file] = (byFile[h.file] || 0) + 1;
  console.log('  全 js 旧色值分布：', Object.entries(byFile).map(([k, v]) => `${k}=${v}`).join(' ') || '无');
  console.log(`旧字体：${result.oldFont.length} 命中`);
  console.log(`残留圆团图标：${result.roundIcon.length} 命中`);
  console.log(`开发用文字：${result.devText.length} 命中`);
  console.log(`emoji：${result.emoji.length} 命中`);
  const literal = Object.entries(result.softColor).filter(([, v]) => v > 0);
  console.log(`UI 文件手写色值：${literal.length ? literal.map(([k, v]) => `${k}=${v}`).join(' ') : '0（仅 tokens.js 定义）'}`);
  if (fail) {
    for (const h of [...result.oldPalette.ui, ...result.oldFont, ...result.roundIcon, ...result.devText, ...result.emoji].slice(0, 30)) {
      console.log(`[FAIL] ${h.file}:${h.line} ${h.match} :: ${h.text}`);
    }
  }
}
process.exit(fail ? 1 : 0);
