#!/usr/bin/env node
// P22-Q08 武器/进化单源一致性检查：卡面、升级、图鉴、HUD、模拟器只从 config / codexdata / cards3 读取。
// 用法：node tools/check_content_single_source.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const { CONFIG } = await import(pathToFileURL(join(ROOT, 'js/config.js')).href);
const CD = await import(pathToFileURL(join(ROOT, 'js/codexdata.js')).href);
const C3 = await import(pathToFileURL(join(ROOT, 'js/cards3.js')).href);

const fails = [];
const ok = (label, cond, detail = '') => {
  if (!cond) fails.push(`${label}${detail ? `：${detail}` : ''}`);
  else console.log(`[PASS] ${label}${detail ? ` · ${detail}` : ''}`);
};

const W = CONFIG.weapons || {};
const E = CONFIG.evolution || {};
const evoByName = Object.fromEntries(CD.EVOLUTIONS.map((e) => [e.name, e]));

// 1) 武器/进化基础表：每项都有身份、代价、短标签；图鉴与配置同源
for (const id of CD.WEAPON_ORDER) {
  const cfg = W[id] || {};
  ok(`武器配置存在 ${id}`, !!cfg && !!cfg.name && cfg.maxLevel > 0);
  ok(`武器描述非空 ${id}`, !!(CD.WEAPON_DESC[id] && CD.WEAPON_COST[id] && CD.WEAPON_LORE_SHORT[id]));
  ok(`武器规则非空 ${id}`, !!C3.cardRule(id, 1, W) && C3.cardRule(id, 1, W) !== '拿取后立刻生效');
}
for (const e of CD.EVOLUTIONS) {
  ok(`进化单源字段齐全 ${e.name}`, !!(e.weapon && e.passive && e.desc && e.lore && e.synergy && e.morph && e.color));
  ok(`进化武器/被动有效 ${e.name}`, !!W[e.weapon] && !!W[e.passive]);
}

// 2) 卡面数字 = config（升级卡模板从 cards3.cardRule 读 config）
const numRules = [
  ['broadside', 2, (w, lv) => `每舷 ${w.shots[lv - 1]} 发 · 伤害 ${w.damage[lv - 1]}`],
  ['lightning', 2, (w, lv) => `伤害 ${w.damage[lv - 1]} · 连锁 +${w.extra[lv - 1]}`],
  ['lantern', 2, (w, lv) => `诱怪半径 ${w.radius[lv - 1]}`],
  ['dolphin', 2, (w, lv) => `${w.count[lv - 1]} 只`],
  ['whirlpool', 2, (w, lv) => `${w.maxPools[lv - 1]} 涡`],
  ['charge', 2, (w, lv) => `伤害 ${w.damage[lv - 1]}`],
  ['frost', 2, (w, lv) => `半径 ${w.radius[lv - 1]}`],
  ['tentacle', 2, (w, lv) => `${w.count[lv - 1]} 条`],
  ['mine', 2, (w, lv) => `伤害 ${w.damage[lv - 1]}`],
  ['beacon', 2, (w, lv) => `长度 ${w.length[lv - 1]}`],
  ['ballista', 2, (w, lv) => `穿透 ${w.pierce[lv - 1]}`],
  ['whalesong', 2, (w, lv) => `半径 ${w.radius[lv - 1]}`],
  ['trawl', 3, (w, lv) => `网长 ${w.length[lv - 1]}`],
  ['depthcharge', 2, (w, lv) => `伤害 ${w.damage[lv - 1]}`],
  ['whaleoil', 3, (w, lv) => `射程 ${w.range[lv - 1]}`],
  ['cleaver', 2, (w, lv) => `伤害 ${w.damage[lv - 1]}`],
  ['tether', 2, (w, lv) => `拖撞 ${w.slam[lv - 1]} · 系留 ${w.hold[lv - 1]}s`],
  ['ricochet', 2, (w, lv) => `弹射 ${w.bounces[lv - 1]} · 潮爆 ${w.burstDmg[lv - 1]}`],
];
for (const [id, lv, expect] of numRules) {
  const rule = C3.cardRule(id, lv, W);
  const want = expect(W[id], lv);
  ok(`卡面数字同源 ${id} Lv${lv}`, rule.includes(want), `「${rule}」应含「${want}」`);
}

// 3) 回血卡与消耗品道具分流，数值只从 CARD_HEAL / config 读取
for (const id of ['repair', 'repair2', 'repair3']) {
  const rule = C3.cardRule(id, 1, W);
  const pct = C3.cardHealPct(id);
  ok(`回血卡数字同源 ${id}`, rule.includes(`${pct}%`), `「${rule}」应为 ${pct}%`);
}
ok('回血卡表与配置不混用（升级回血 ≠ 道具修理包 100%）',
  C3.CARD_HEAL.repair === 0.40 && CONFIG.items.repair === 1.0);
const gameSrc = read('js/game.js');
ok('game.js 回血结算读 CARD_HEAL', /CARD_HEAL\[ch\.id\]/.test(gameSrc) && !/ch\.id === 'repair' \? 0\.3/.test(gameSrc));
ok('game.js 升级卡修理描述不再写死道具 90%', !/c\.id === 'repair'\) c\.desc = `立即回复 \$\{Math\.round\(CONFIG\.items\.repair/.test(gameSrc));

// 4) 进化卡只从 EVOLUTIONS 派生，不再在 game.js 手写第二份
ok('game.js 不再手写三条新进化卡', !/evolveCleaver|evolveTether|evolveRicochet/.test(gameSrc));
ok('game.js 进化卡池由 EVOLUTIONS 循环生成', /for \(const e of EVOLUTIONS\)/.test(gameSrc));

// 5) 被动卡面规则由 config.weapons[*].desc 派生
for (const id of CD.PASSIVE_ORDER) {
  const rule = C3.cardRule(id, 2, W);
  const expect = id === 'sail' ? `${Math.round(W.sail.speedBonus[1] * 100)}%` : String(W[id].desc || '').slice(0, 8);
  const key = {
    sail: `${Math.round(W.sail.speedBonus[1] * 100)}%`,
    compass: `${Math.round(0.15 * 2 * 100)}%`,
    ram: `船头撞击伤害 ${W.ram.hit[2]}`,
    net: `${Math.round(0.12 * 2 * 100)}%`,
    school: `${Math.round((W.school.per || 0.26) * 2 * 100)}%`,
    tide: `${Math.round((W.tide.per || 0.17) * 2 * 100)}%`,
    keel: `${Math.round((W.keel.per || 0.20) * 2 * 100)}%`,
    loader: `${W.loader.refill[1]}`,
    ember: `${W.ember.cd}`,
    undertow: `${W.undertow.radius[1]}`,
    barnacle: `${Math.round(W.barnacle.amp[1] * 100)}%`,
  }[id] || expect;
  ok(`被动卡面读 config ${id}`, rule.includes(key), `「${rule}」应含「${key}」`);
}

// 6) 进化文案与配置事实一致（只校验关键可验证数字/规则）
const evoChecks = [
  ['连环炮阵', `${E.fan} 连发`],
  ['深渊潮汐', `+${E.evoWhirlPools}`],
  ['深渊触须', `+${E.evoTentacleCount}`],
  ['连环震爆', E.evoDepthCount === 2 ? '双弹' : '单弹'],
  ['燃海鲸油', `${E.evoOilPools === 2 ? '两滩' : '一滩'}油池`],
  ['燃海鲸油', '回火'],
  ['裂浪重炮', `${E.evoBroadsideBranchShots} 发`],
  ['鲸群', `+${E.summonCount}`],
  ['深渊拖网', '收网'],
  ['绞海双索', '钉身易伤'],
];
for (const [name, kw] of evoChecks) {
  const e = evoByName[name];
  ok(`进化文案与配置一致 ${name}`, !!(e && e.desc.includes(kw)), e ? `「${e.desc}」应含「${kw}」` : '缺条目');
}

// 7) 最弱 3 把重做后的规则字段与文案齐全
ok('拖网收束字段', W.trawl.sweepLevel === 2 && W.trawl.sweepMin >= 2 && W.trawl.sweepDmg.length === 5 && W.trawl.sweepRadius.length === 5);
ok('鲸油回火字段', W.whaleoil.igniteLevel === 2 && W.whaleoil.igniteEvery === 2);
ok('缚潮钉身字段', W.tether.exposeAmp > 0 && W.tether.exposeTime > 0 && W.tether.bowSpread > 0);
ok('重做文案与机制一致',
  /收网/.test(CD.WEAPON_DESC.trawl) && /回火/.test(CD.WEAPON_DESC.whaleoil) && /钉住/.test(CD.WEAPON_DESC.tether));
const weaponsSrc = read('js/weapons.js');
ok('拖网收束已实现', /netSweep/.test(weaponsSrc) && /sweepDmg/.test(weaponsSrc));
ok('鲸油回火已实现', /oilIgnite/.test(weaponsSrc) && /igniteEvery/.test(weaponsSrc));
ok('缚潮钉身已实现', /tetherAmp/.test(weaponsSrc) && /bowSpread/.test(weaponsSrc));
ok('钉身易伤接入统一伤害结算', /f\.tetherT/.test(read('js/content.js')));

// 8) 图鉴 / HUD / 升级 / 模拟器 不再保留第二份武器表
const menuSrc = read('js/menu.js');
ok('菜单武器表由 codexdata 派生', /WEAPON_ORDER/.test(menuSrc) && /EVOLUTIONS/.test(menuSrc));
const hudSrc = read('js/hud.js');
ok('HUD 进化表由 codexdata 派生', /import \{[^}]*EVOLUTIONS[^}]*\} from '\.\/codexdata\.js'/.test(hudSrc));
const levelupSrc = read('js/levelup.js');
ok('升级卡优先读 cardRule/ch.rule', /import \{ cardRule, cardVerb \} from '\.\/cards3\.js'/.test(levelupSrc) && /if \(ch\.rule && String\(ch\.rule\)\.trim\(\)\) return String\(ch\.rule\)\.trim\(\)/.test(levelupSrc));
const harnessSrc = read('tools/sim/harness.html');
ok('模拟器使用真实 game/config/codexdata', /from '\/js\/game\.js'/.test(harnessSrc) && /from '\/js\/codexdata\.js'/.test(harnessSrc));

console.log(`\n武器/进化单源一致性检查：${fails.length ? 0 : '全部'}通过${fails.length ? `，失败 ${fails.length} 项` : ''}`);
if (fails.length) {
  for (const f of fails) console.log(`[FAIL] ${f}`);
  process.exit(1);
}
