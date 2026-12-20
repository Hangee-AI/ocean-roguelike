#!/usr/bin/env node
// 数值文案一致性检查：以 js/config.js 为唯一准绳。
// 扫描面向玩家的静态文案里的数字，与配置逐项比对；不一致时打印清单并以退出码 1 结束。
// 用法：node tools/check_text_values.mjs
//
// 说明：
// - 动态拼接的文案（从 CONFIG 取值）不在这里比对，它们天然不会漂移；
//   这里专门抓「手写的数字」，例如图鉴条目、教程提示。
// - 大招 ULTIMATE 定义在 hud.js（config 未收录），单独作为次级来源解析。

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

// config.js 是 ESM：用 data URL 导入，避免依赖 package.json 的 type 字段
const cfgSrc = read('js/config.js');
const { CONFIG } = await import('data:text/javascript;base64,' + Buffer.from(cfgSrc).toString('base64'));

const IC = CONFIG.items;
const W = CONFIG.weapons;
const pct = (v) => Math.round(v * 100);
const numIn = (s, re) => {
  const m = String(s == null ? '' : s).match(re);
  return m ? Number(m[1]) : null;
};

const menu = read('js/menu.js');
const game = read('js/game.js');
const levelup = read('js/levelup.js');
const hud = read('js/hud.js');
const onboarding = read('js/onboarding.js'); // 首局引导文案已拆到独立模块，仍需校验数值
const codexdata = read('js/codexdata.js');   // P19-10：图鉴文案单一数据源
const config = read('js/config.js');         // 被动规则文案的唯一来源
const hudNum = (key) => {
  const m = hud.match(new RegExp(`${key}:\\s*([\\d.]+)`));
  return m ? Number(m[1]) : null;
};
const ULT = { maxCd: hudNum('maxCd'), invincible: hudNum('invincible') };

const TEXTS = { menu, game, levelup, hud, onboarding, codexdata, config };
const checks = [];

// re 命中后取第 1 组数字与 expected 比较；present=true 时只要求文案存在（不做数值比较）
function add(file, label, re, expected, opts = {}) {
  checks.push({ file, label, re, expected, ...opts });
}

// ── 图鉴 · 道具（codexdata.js，P19-10 单一数据源）────────────────────
// 这两项改为从 config 动态取值（另一条线在调平衡），只校验模板绑定，不再比对字面数字
add('codexdata', '图鉴·修理包回血读 config', /repair: `立刻回复 \$\{Math\.round\(CONFIG\.items\.repair \* 100\)\}% 船体/, null, { present: true });
add('codexdata', '图鉴·修理包解毒说明', /repair: `[^`]*解毒\/解电/, null, { present: true });
add('codexdata', '图鉴·顺风旗时长', /sail: '(\d+) 秒顺风加速/, IC.sailTime);
add('codexdata', '图鉴·顺风旗极速', /sail: '[^']*极速 \+(\d+)%/, pct(IC.sailSpeed));
add('codexdata', '图鉴·火药时长', /powder: '(\d+) 秒火药增伤/, IC.powderTime);
add('codexdata', '图鉴·火药增伤', /powder: '[^']*炮伤 \+(\d+)%/, pct(IC.powderDamage));
// 幽灵帆已从"回血复活"改为"低血触发虚影窗口"：按新机制校验阈值与时长
add('codexdata', '图鉴·幽灵帆触发阈值', /ghost: '[^']*低于 (\d+)%/, pct(IC.ghostThreshold));
add('codexdata', '图鉴·幽灵帆虚影时长', /ghost: '[^']*触发 (\d+(?:\.\d+)?) 秒虚影/, IC.ghostInvincible);
add('codexdata', '图鉴·漩涡时长', /vortex: '漩涡瓶 (\d+(?:\.\d+)?) 秒/, IC.vortexTime);
add('codexdata', '图鉴·号角惊散时长', /horn: '[^']*惊散周围鱼 (\d+(?:\.\d+)?) 秒/, IC.hornScare);
add('codexdata', '图鉴·侦察时长', /recon: '[^']*高亮 (\d+) 秒/, IC.reconTime);
add('codexdata', '图鉴·灯塔时长', /light: '[^']*照亮船周 (\d+(?:\.\d+)?) 秒/, IC.lightTime);
add('codexdata', '图鉴·斗篷时长', /cloak: '[^']*隐身 (\d+) 秒/, IC.cloakTime);
add('codexdata', '图鉴·救生筏时长读 config', /raft: `救生筏：\$\{CONFIG\.items\.raft\.time\} 秒持续回复/, null, { present: true });
add('codexdata', '图鉴·救生筏回复读 config', /raft: `[^`]*持续回复 \$\{Math\.round\(CONFIG\.items\.raft\.heal \* 100\)\}%/, null, { present: true });
add('codexdata', '图鉴·侦察威胁透视时长', /recon: '海鸟侦察：[^']*威胁透视 (\d+) 秒/, IC.sonar.time);
add('codexdata', '图鉴·静滞时长', /stasis: '静滞网：冻结 (\d+(?:\.\d+)?) 秒/, IC.stasis.time);

// ── 图鉴 · 被动（config.weapons[*].desc 为唯一来源，P19-10 规则对齐）──
add('config', '图鉴·撞角无数字承诺', /desc: '撞角附加撞击伤害[^']*'/, null, { present: true });
add('config', '图鉴·渔网真实效果', /desc: '燃烧伤害与油污时长 \+(\d+)%\/级'/, numIn(W.net && W.net.desc, /\+(\d+)%/));
add('codexdata', '图鉴·吃水线改装已退役', /RETIRED_PASSIVE_ORDER = \['draught'\]/, null, { present: true });
add('config', '图鉴·罗盘雷击范围', /desc: '雷击连锁范围 \+(\d+)%\/级/, numIn(W.compass && W.compass.desc, /\+(\d+)%/));
add('config', '图鉴·风帆每级航速', /desc: '航速 \+(\d+)%\/级/, pct(W.sail.speedBonus[0]));
add('codexdata', '图鉴·引雷描述与代价', /WEAPON_DESC = \{[\s\S]*?lightning: '[^']*导电[\s\S]*?WEAPON_COST = \{[\s\S]*?lightning: '[^']*鱼一散，它就劈空。/, null, { present: true });

// ── 大招（hud.js ULTIMATE）──────────────────────────────────────────
add('menu', '大招冷却', /冷却 (\d+) 秒/, ULT.maxCd);
add('menu', '大招无敌时长', /(\d+(?:\.\d+)?) 秒无敌/, ULT.invincible);
add('onboarding', '教程·大招无敌时长', /(\d+(?:\.\d+)?) 秒无敌/, ULT.invincible);

// ── 局外说明（menu.js 对 config.run / coop）──────────────────────────
add('menu', '双人救援时长', /长按救援 (\d+) 秒/, CONFIG.coop.rescueTime);
add('menu', '撤离倒计时', /撤离倒计时 (\d+) 秒/, CONFIG.run.duration - CONFIG.run.evacuateAt);
const evacMM = Math.floor(CONFIG.run.evacuateAt / 60);
const evacSS = String(Math.floor(CONFIG.run.evacuateAt % 60)).padStart(2, '0');
add('menu', '撤离时刻', /(\d+):(\d+) 撤离倒计时/, null, { expectedText: `${evacMM}:${evacSS}` });

// ── 局内卡片 / 提示（game.js）───────────────────────────────────────
// 新武器卡改为「航海语汇描述 + 真实机制代价」，不再手写数值；数值由升级卡模板从 config 读取。
add('game', '船首弩新武器描述', /WEAPON_DESC\.ballista.*WEAPON_COST\.ballista/, null, { present: true });
add('game', '引雷新武器描述', /WEAPON_DESC\.lightning.*WEAPON_COST\.lightning/, null, { present: true });
add('game', '道具说明改为读 config', /function itemTip\(kind\)[\s\S]*?CONFIG\.items/, null, { present: true });
add('game', '修理包升级卡改读 cardRule/CARD_HEAL（道具回血仍读 config）', /desc: cardRule\('repair', 1, W\)|CARD_HEAL\[ch\.id\]/, null, { present: true });
add('game', '修理包升级卡改为读 config', /CARD_HEAL\.repair/, null, { present: true });

// ── 执行比对 ────────────────────────────────────────────────────────
let failed = 0;
for (const c of checks) {
  const text = TEXTS[c.file] || '';
  const m = text.match(c.re);
  if (!m) {
    failed++;
    console.log(`[FAIL] ${c.file} · ${c.label}：文案缺失，应为 ${c.present ? '存在' : c.expected}`);
    continue;
  }
  if (c.present) continue;
  if (c.expectedText) {
    if (!m[0].includes(c.expectedText)) {
      failed++;
      console.log(`[FAIL] ${c.file} · ${c.label}：文案「${m[0].trim()}」，应为 ${c.expectedText}`);
    }
    continue;
  }
  const got = Number(m[1]);
  const ok = Number.isFinite(got) && Math.abs(got - c.expected) < 1e-6;
  if (!ok) {
    failed++;
    console.log(`[FAIL] ${c.file} · ${c.label}：文案 ${m[1]}，config ${c.expected}`);
  }
}

console.log(`\n文案数值检查：${checks.length} 项，失败 ${failed} 项。`);
if (failed) {
  console.log('以 js/config.js 为准修正文案后重跑本脚本。');
  process.exit(1);
}
console.log('全部与 config 一致。');
