#!/usr/bin/env node
// P22-Q05 自动一致性检查：卡面「一句话规则 + 关键数值」与 CONFIG / 实现对齐，卡池逐张有标签，
// 单张三选一、1:20 保底、无“双选”残留。
// 用法：node tools/p22q/check_card_rules.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const { CONFIG } = await import(pathToFileURL(join(ROOT, 'js/config.js')).href);
const CD = await import(pathToFileURL(join(ROOT, 'js/codexdata.js')).href);
const C3 = await import(pathToFileURL(join(ROOT, 'js/cards3.js')).href);

const fails = [];
const ok = (label, cond, detail = '') => {
  if (!cond) fails.push(`${label}${detail ? `：${detail}` : ''}`);
};
const W = CONFIG.weapons || {};
const E = CONFIG.evolution || {};
const at = (arr, i, d) => (Array.isArray(arr) && arr[i] != null ? arr[i] : d);
const has = (rule, v) => String(rule).includes(String(v));

// 1) 卡池逐张标签 / 方向 / 审计覆盖
const VALID_TAGS = new Set(Object.values(CD.CARD_TAG_LABELS));
const VALID_DIRS = new Set(['输出', '控场', '召唤', '机动', '生存', '功能', '构筑', '奇遇']);
const allCards = [];
for (const id of CD.WEAPON_ORDER) allCards.push({ id, kind: 'weapon', cfg: W[id] });
for (const id of CD.PASSIVE_ORDER) allCards.push({ id, kind: 'passive', cfg: W[id] });
for (const id of ['repair', 'repair2', 'repair3']) allCards.push({ id, kind: 'repair', cfg: W[id] || { maxLevel: 1 } });
for (const id of CD.HULL_MOD_ORDER) allCards.push({ id: 'hull_' + id, kind: 'hullmod', cfg: {} });
for (const e of CD.EVOLUTIONS) allCards.push({ id: e.cardId, kind: 'evolve', cfg: {}, ch: { evolve: true, kind: e.weapon, id: e.cardId } });
for (const c of allCards) {
  const ch = c.ch || { id: c.id, kind: c.id };
  const tag = CD.cardTagOf(ch);
  const dir = CD.cardDirectionOf(ch);
  ok(`卡池标签有效 ${c.id}`, VALID_TAGS.has(tag), tag);
  ok(`卡池方向有效 ${c.id}`, VALID_DIRS.has(dir), dir);
}
const auditEntries = Object.entries(CD.CARD_AUDIT || {});
ok('卡池审计至少处理 8 张', auditEntries.filter(([, v]) => v.action === 'rework' || v.action === 'delete').length >= 8,
  `${auditEntries.length} 条`);
const activeIds = new Set([
  ...CD.WEAPON_ORDER, ...CD.PASSIVE_ORDER, 'repair', 'repair2', 'repair3',
  ...CD.HULL_MOD_ORDER.map((x) => 'hull_' + x), ...CD.EVOLUTIONS.map((e) => e.cardId),
  'pityEvolve', 'opening_supply',
]);
for (const [id, v] of auditEntries) {
  if (v.action !== 'delete') ok(`审计 id 存在 ${id}`, activeIds.has(id));
  ok(`审计 action 合法 ${id}`, ['keep', 'rework', 'delete'].includes(v.action), v.action);
  ok(`审计理由非空 ${id}`, !!(v.reason && v.reason.length >= 8));
}

// 2) 武器 / 被动 / 补给卡面：一句话规则 + 关键数值（与 CONFIG 对齐）
const WEAPON_FIELDS = {
  broadside: ['shots', 'damage'], lightning: ['damage', 'extra'], lantern: ['radius', 'burn'],
  dolphin: ['count', 'damage'], whirlpool: ['maxPools', 'damage', 'radius'], charge: ['damage', 'interval'],
  frost: ['radius', 'damage'], tentacle: ['count', 'damage'], mine: ['damage', 'radius'],
  beacon: ['damage', 'length'], ballista: ['damage', 'pierce'], whalesong: ['damage', 'radius'],
  trawl: ['length', 'damage'], depthcharge: ['damage', 'radius'], whaleoil: ['range', 'slickTime'],
  cleaver: ['damage', 'range'], tether: ['slam', 'hold'], ricochet: ['bounces', 'burstDmg'],
};
for (const id of CD.WEAPON_ORDER) {
  const cfg = W[id];
  for (let lv = 1; lv <= cfg.maxLevel; lv++) {
    const rule = C3.cardRule(id, lv, W);
    const i = lv - 1;
    ok(`武器卡面非空 ${id} Lv${lv}`, rule && rule.length >= 6 && rule.length <= 40, rule);
    ok(`武器卡面含关键数值 ${id} Lv${lv}`, /\d/.test(rule), rule);
    for (const k of WEAPON_FIELDS[id] || []) {
      const v = at(cfg[k], i);
      if (v == null) continue;
      ok(`武器卡面与配置一致 ${id}.${k} Lv${lv}`, has(rule, v), `rule="${rule}" cfg=${v}`);
    }
  }
}
for (const id of CD.PASSIVE_ORDER) {
  const cfg = W[id];
  for (let lv = 1; lv <= cfg.maxLevel; lv++) {
    const rule = C3.cardRule(id, lv, W);
    ok(`被动卡面非空 ${id} Lv${lv}`, rule && rule.length >= 6 && rule.length <= 40, rule);
    ok(`被动卡面含关键数值 ${id} Lv${lv}`, /\d/.test(rule), rule);
  }
}
const sail1 = C3.cardRule('sail', 1, W);
ok('风帆卡面含航速与冲刺冷却', has(sail1, Math.round(W.sail.speedBonus[0] * 100)) && has(sail1, (C3.SAIL_DASH_CD).toFixed(2)), sail1);
ok('罗盘卡面含连锁与 Lv3 额外连锁', has(C3.cardRule('compass', 3, W), 45) && has(C3.cardRule('compass', 3, W), '额外连锁 +1'));
for (const lv of [1, 2, 3]) {
  ok(`渔网卡面含燃烧与爆燃 ${lv}`, has(C3.cardRule('net', lv, W), Math.round(0.12 * lv * 100)));
  ok(`渔网卡面含油网缠鱼减速 ${lv}`, /油网缠鱼/.test(C3.cardRule('net', lv, W)) && has(C3.cardRule('net', lv, W), at(W.net.slowT, lv - 1, 0)));
  ok(`潮汐卡面含三角联动 ${lv}`, has(C3.cardRule('tide', lv, W), Math.round((W.tide.per || 0.17) * lv * 100)));
  ok(`龙骨卡面含冲撞与碎冰 ${lv}`, has(C3.cardRule('keel', lv, W), Math.round((W.keel.per || 0.20) * lv * 100)));
  ok(`群游卡面含召唤与湿身 ${lv}`, has(C3.cardRule('school', lv, W), Math.round((W.school.per || 0.26) * lv * 100)) && /湿身/.test(C3.cardRule('school', lv, W)));
  ok(`装填卡面含回填秒 ${lv}`, has(C3.cardRule('loader', lv, W), at(W.loader.refill, lv - 1, 0)));
  ok(`余烬卡面含间隔与半径 ${lv}`, has(C3.cardRule('ember', lv, W), at(W.ember.radius, lv - 1, 0)) && has(C3.cardRule('ember', lv, W), W.ember.cd));
  ok(`暗流卡面含半径/时长/拉力 ${lv}`, has(C3.cardRule('undertow', lv, W), at(W.undertow.radius, lv - 1, 0)) && has(C3.cardRule('undertow', lv, W), at(W.undertow.time, lv - 1, 0)) && has(C3.cardRule('undertow', lv, W), at(W.undertow.pull, lv - 1, 0)));
  ok(`藤壶卡面含时长与易伤 ${lv}`, has(C3.cardRule('barnacle', lv, W), at(W.barnacle.time, lv - 1, 0)) && has(C3.cardRule('barnacle', lv, W), Math.round(at(W.barnacle.amp, lv - 1, 0.12) * 100)));
}
for (const id of ['repair', 'repair2', 'repair3']) {
  const rule = C3.cardRule(id, 1, W);
  ok(`补给卡面含回血% ${id}`, has(rule, Math.round(C3.CARD_HEAL[id] * 100)), rule);
}
ok('补给卡面规则与实现一致（repair 清毒电 / repair2 无敌 1.5 秒 / repair3 清空冲刺）',
  /清除毒\/电/.test(C3.cardRule('repair', 1, W)) && /无敌 1.5 秒/.test(C3.cardRule('repair2', 1, W))
  && /清空冲刺冷却/.test(C3.cardRule('repair3', 1, W)));

// 3) 实现侧常量核对（卡面不是第二份数值表）
const game = read('js/game.js');
const statuses = read('js/statuses.js');
ok('实现·罗盘连锁 0.15/级', /0\.15 \* \(w\.compass \|\| 0\)/.test(game));
ok('实现·潮汐湿身 0.17/级', /0\.17 \* \(w\.tide \|\| 0\)/.test(game));
ok('实现·渔网燃烧/油污 0.12/级', /0\.12 \* \(w\.net \|\| 0\)/.test(game) && /oilK = \(ctx\.mods && ctx\.mods\.oilMul\)/.test(statuses));
ok('实现·渔网油网缠鱼减速接入状态', /netSlowT:/.test(game) && /mods\.netSlowT/.test(statuses) && /f\.netSlow/.test(statuses));
ok('深水炸弹卡面含身份与联动（碎冰/引油）', /碎冰/.test(C3.cardRule('depthcharge', 1, W)) && /引油/.test(C3.cardRule('depthcharge', 1, W)));
ok('实现·龙骨碎冰 0.20/级', /0\.20 \* \(w\.keel \|\| 0\)/.test(game));
ok('实现·风帆冲刺冷却读 SAIL_DASH_CD', /SAIL_DASH_CD \* sailLv/.test(game) && /sailLv = \(p\.weapons && p\.weapons\.sail\) \| 0/.test(game));
ok('实现·补给回血读 CARD_HEAL', /CARD_HEAL\.repair/.test(game) && !/CONFIG\.items\.repair \* 100\}% 船体/.test(game));
ok('实现·pityAt=80（1:20 保底）', Number(E.pityAt) === 80, String(E.pityAt));
ok('实现·单张选择 picksPerLevel=1', Number(CONFIG.progression.picksPerLevel) === 1);

// 4) 进化卡面：含关键数值 + 双分支名称可见
const EVO_NUM = {
  evolveBroadside: [E.fan], evolveBroadsideBranch: [E.evoBroadsideBranchShots, E.evoBroadsideBranchDmg, E.evoBroadsideBranchPierce],
  evolveLightning: [2, 25], evolveWhirlpool: [E.evoWhirlPools, E.evoWhirlRadius, E.evoWhirlPull],
  evolveFrost: [E.evoFrostRadius, E.evoFrostDmg], evolveTentacle: [E.evoTentacleCount, E.evoTentacleDmg],
  evolveMine: [E.evoMineRadius, E.evoMineChain], evolveMineBranch: [E.evoMineCastMin, E.evoMineCastMax, E.evoMineCastDmg, E.evoMineCastRadius],
  evolveBeacon: [E.evoBeaconLength], evolveBeaconBranch: [E.evoBeaconBranchLength, E.evoBeaconBranchDmg],
  evolveCharge: [E.evoChargeDmg, E.evoChargeTime], evolveChargeBranch: [E.evoChargeBranchDmg, E.evoChargeBranchOutTime],
  evolveDolphin: [E.summonCount, E.summonDmg], evolveDolphinBranch: [E.evoDolphinBranchDmg, E.evoDolphinBranchSpeedMul, E.evoDolphinBranchRangeMul],
  evolveBallistaBranch: [E.evoBallistaHuntDmg, E.evoBallistaHuntPierce, E.evoBallistaHuntRoot],
  evolveWhalesongBranch: [E.evoWhaleBranchRadius, E.evoWhaleBranchPull, E.evoWhaleBranchSlow],
  evolveTrawl: [E.evoTrawlLength, E.evoTrawlWidth, E.evoTrawlDmg, E.evoTrawlPull],
  evolveDepthcharge: [E.evoDepthCount, E.evoDepthDmg, E.evoDepthRadius],
  evolveWhaleoil: [E.evoOilRange, E.evoOilArc, E.evoOilDmg, E.evoOilPools],
  evolveCleaver: [E.evoCleaverDmg, E.evoCleaverRange, E.evoCleaverWave],
  evolveTether: [E.evoTetherTargets, E.evoTetherSlam, E.evoTetherOrbit],
  evolveRicochet: [E.evoRicochetCount, E.evoRicochetBounce, E.evoRicochetBurst, E.evoRicochetRadius],
};
for (const e of CD.EVOLUTIONS) {
  ok(`进化卡面含关键数值 ${e.name}`, /\d/.test(e.desc || ''), e.desc);
  for (const v of EVO_NUM[e.cardId] || []) {
    const s = String(v);
    const pct = Math.round((Number(v) - 1) * 100);
    const alt = Number(v) > 1 && Number(v) < 3 ? String(pct)
      : (Number(v) > 0 && Number(v) < 1 ? String(Math.round(Number(v) * 100)) : null);
    ok(`进化卡面与配置一致 ${e.name} (${s})`, has(e.desc, s) || (alt && has(e.desc, alt)), e.desc);
  }
  ok(`进化有明确武器/被动来源 ${e.name}`, !!(W[e.weapon] && W[e.passive]));
}
const forks = CD.EVOLUTIONS.filter((e) => e.branch);
ok('分支进化保留 ≥5 条', forks.length >= 5, String(forks.length));
const chains = Object.values(CD.EVO_CHAINS || {});
const forkChains = chains.filter((c) => c.branchName);
ok('双分支 EVO_CHAINS 含 branchName ≥5 条', forkChains.length >= 5, JSON.stringify(forkChains.map((c) => `${c.name}/${c.branchName}`)));

// 5) 单张 / 文案残留：无“双选/两张牌/1:05 保底”
const jsFiles = ['game.js', ...readdirSync(join(ROOT, 'js')).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`)];
const dualHits = [];
const oldPityHits = [];
for (const rel of jsFiles) {
  const src = read(rel);
  if (/双选|两张牌|拿两张/.test(src)) dualHits.push(rel);
  if (/1:05\s*保底|1:05 仍未进化/.test(src)) oldPityHits.push(rel);
}
ok('JS 中无“双选/两张牌”残留', dualHits.length === 0, dualHits.join(','));
ok('JS 中无“1:05 保底”残留', oldPityHits.length === 0, oldPityHits.join(','));
ok('pity 文案为 1:20', /1:20 保底/.test(game) && /1:20 保底/.test(read('js/levelup.js')));

console.log(`\n卡面/卡池一致性检查：失败 ${fails.length} 项，覆盖 ${allCards.length} 张卡。`);
if (fails.length) {
  for (const f of fails) console.log('[FAIL]', f);
  process.exit(1);
}
console.log('全部通过与 CONFIG / 实现对齐。');
