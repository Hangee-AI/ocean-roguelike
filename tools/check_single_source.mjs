#!/usr/bin/env node
// P19-10 单一数据源检查：内容表、规则文案与 648 退役结论必须只有一处来源。
// 用法：node tools/check_single_source.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const { CONFIG } = await import(pathToFileURL(join(ROOT, 'js/config.js')).href);
const CD = await import(pathToFileURL(join(ROOT, 'js/codexdata.js')).href);

const fails = [];
const ok = (label, cond, detail = '') => {
  if (!cond) fails.push(`${label}${detail ? `：${detail}` : ''}`);
  else console.log(`[PASS] ${label}${detail ? ` · ${detail}` : ''}`);
};

const W = CONFIG.weapons || {};
const activePassive = new Set(CD.PASSIVE_ORDER);
const activeWeapon = new Set(CD.WEAPON_ORDER);
const activeItem = new Set(CD.ITEM_ORDER);

// 1) 活跃内容列表与 config 完全对齐（无重复、无退役残留、无第二份表）
ok('武器列表无重复', activeWeapon.size === CD.WEAPON_ORDER.length);
ok('被动列表无重复', activePassive.size === CD.PASSIVE_ORDER.length);
ok('道具列表无重复', activeItem.size === CD.ITEM_ORDER.length);
const evoNames = CD.EVOLUTIONS.map((e) => e.name);
ok('进化列表无重复', new Set(evoNames).size === evoNames.length, `${evoNames.length} 条`);

const cfgWeapons = Object.keys(W).filter((id) => !activePassive.has(id));
ok('config.weapons 的主动武器 = WEAPON_ORDER',
  cfgWeapons.length === CD.WEAPON_ORDER.length && cfgWeapons.every((id) => activeWeapon.has(id)),
  `config ${cfgWeapons.length} / codex ${CD.WEAPON_ORDER.length}`);
const bfPassives = (CONFIG.buildFocus && CONFIG.buildFocus.passives) || [];
ok('buildFocus.passives = PASSIVE_ORDER',
  bfPassives.length === CD.PASSIVE_ORDER.length && bfPassives.every((id) => activePassive.has(id)),
  `${bfPassives.length} 项`);

for (const id of CD.RETIRED_PASSIVE_ORDER || []) {
  ok(`退役被动 ${id} 不在活跃表`, !activePassive.has(id) && !W[id]);
}
for (const id of CD.RETIRED_ITEM_ORDER || []) {
  ok(`退役道具 ${id} 不在活跃表`, !activeItem.has(id));
}
for (const name of (CD.RETIRED_EVOLUTIONS || []).map((e) => e.name)) {
  ok(`退役进化 ${name} 不在活跃表`, !evoNames.includes(name));
}

// 2) 卡面 / 图鉴规则来自同一份文本，且与实际机制一致
for (const id of CD.PASSIVE_ORDER) {
  ok(`被动规则非空 ${id}`, !!(CD.PASSIVE_RULE[id] && W[id] && W[id].desc === CD.PASSIVE_RULE[id]));
}
ok('渔网文案不再冒充诱灯范围', !/诱灯范围/.test(CD.PASSIVE_RULE.net || '') && /燃烧|油污/.test(CD.PASSIVE_RULE.net || ''));
ok('罗盘文案写明感电连锁', /连锁/.test(CD.PASSIVE_RULE.compass || ''));
ok('潮汐文案写明湿身/寒潮', /湿身/.test(CD.PASSIVE_RULE.tide || '') && /寒潮/.test(CD.PASSIVE_RULE.tide || ''));
ok('龙骨文案写明碎冰', /碎冰/.test(CD.PASSIVE_RULE.keel || ''));
ok('群游文案写明打湿', /湿身/.test(CD.PASSIVE_RULE.school || ''));

for (const e of CD.EVOLUTIONS) {
  ok(`进化 ${e.name} 武器/被动有效`, !!W[e.weapon] && !!W[e.passive]);
  ok(`进化 ${e.name} 图鉴非空`, !!(CD.EVOLUTIONS.find((x) => x.name === e.name) || {}).lore);
}
for (const id of CD.ITEM_ORDER) {
  ok(`道具规则/名称/小传齐全 ${id}`,
    !!(CD.ITEM_RULE[id] && CD.ITEM_NAMES[id] && CD.ITEM_LORE[id] && CD.itemStats(id)));
}

// 3) 菜单不再保留第二份图鉴表，且只使用 codexdata 导入
const menu = read('js/menu.js');
ok('菜单不再手写武器/被动/道具图鉴表',
  !/const CODEX_WEAPON_DESC\s*=/.test(menu) && !/const CODEX_PASSIVE_DESC\s*=/.test(menu) && !/const CODEX_ITEM_DESC\s*=/.test(menu));
ok('菜单道具分类不再手写第二份', !/const ITEM_CAT\s*=/.test(menu));
ok('菜单进化列表由 EVOLUTIONS 派生', /const CODEX_EVOLVE = EVOLUTIONS\.map/.test(menu));
for (const name of (CD.RETIRED_EVOLUTIONS || []).map((e) => e.name)) {
  ok(`菜单无退役进化残留 ${name}`, !menu.includes(name));
}
ok('菜单无退役道具声呐浮标', !menu.includes('声呐浮标'));
ok('菜单无退役被动吃水线改装', !menu.includes('吃水线改装'));

// 4) 局内卡池 / 道具池不再发放已删内容
const game = read('js/game.js');
ok('局内道具池不含 sonar', !/const ITEM_POOL = \[[^\]]*'sonar'/.test(game));
ok('局内初始武器表不含 draught', !/draught:\s*0/.test(game));
ok('局内道具名表不含 sonar', !/sonar:\s*'声呐浮标'/.test(game));
ok('局内进化卡池不含退役主形态',
  !game.includes('evolveLantern') && !game.includes('evolveDolphin') && !game.includes('evolveCharge')
  && !/id: 'evolveBallista'/.test(game) && !/id: 'evolveWhalesong'/.test(game));
ok('局内进化路径表由单一来源生成', /_evolutionGap[\s\S]*?const paths = this\._evoPathList\(\)/.test(game));

// 5) 新手提示 ≤3 条
const onboarding = read('js/onboarding.js');
const orderM = onboarding.match(/const ORDER = \[([^\]]+)\]/);
const orderKeys = orderM ? orderM[1].split(',').map((s) => s.trim().replace(/'/g, '')).filter(Boolean) : [];
ok('新手提示最多 3 条', orderKeys.length <= 3, orderKeys.join('/'));

// 6) 单模态层控制器存在
ok('菜单单模态层开关', /_closeModals\(/.test(menu));

console.log(`\n单一数据源检查：${fails.length ? 0 : '全部'}通过${fails.length ? `，失败 ${fails.length} 项` : ''}`);
if (fails.length) {
  for (const f of fails) console.log(`[FAIL] ${f}`);
  process.exit(1);
}
