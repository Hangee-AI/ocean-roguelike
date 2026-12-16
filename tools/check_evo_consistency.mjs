#!/usr/bin/env node
// B2-15 武器 × 进化一致性检查
//
// 唯一数据源：js/evochain.js（EVOLUTIONS + 派生视图）。
// 本脚本做四类检查，任何一项失败以退出码 1 结束：
//   ① 表结构：12 把武器全覆盖、id/实例/形态名唯一、武器与被动都在 CONFIG 里、门槛键存在
//   ② 卡面文案：模板里不许写死数字；{占位符} 必须能由 CONFIG.evolution 解析；
//      占位符对应的 config 键必须真的被机制代码使用（防止卡面引用了一个没人读的键）
//   ③ 消费者派生：图鉴 / 升级卡 / HUD / 菜单导出的派生视图必须与表逐项相同
//   ④ 无第二份手写表：消费者文件必须 import evochain，且源码里不再出现形态名、
//      「武器: '被动'」配对、或舷炮门槛特判；卡面标题/描述必须来自表
//
// 用法：node tools/check_evo_consistency.mjs [--quiet]
// 失败示例（都会让本脚本非 0 退出）：
//   - 改 js/evochain.js 里的形态名后，某处又手写回旧名字 → ④ 名称残留
//   - 卡面模板写成「每舷扇形 7 连发」→ ② 写死数字
//   - 把 desc 里的 {fan} 写成 {fans}（CONFIG 没有这个键）→ ② 占位符失配
//   - 舷炮门槛又被写成 `id === 'broadside' ? ...` → ④ 门槛特判
//   - 图鉴/HUD 的派生视图与表不一致 → ③ 派生不一致
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, relative } from 'node:path';
import { CONFIG } from '../js/config.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const QUIET = process.argv.includes('--quiet');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
// 静态扫描前先去掉注释，避免注释里的历史名称被误报
const stripComments = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:])\/\/.*$/gm, '$1');

let failed = 0;
const fail = (msg) => {
  failed++;
  console.log(`[FAIL] ${msg}`);
};
const ok = (msg) => { if (!QUIET) console.log(`[ OK ] ${msg}`); };

const {
  EVOLUTIONS, EVO_BY_WEAPON, EVO_BY_INSTANCE, EVO_BY_NAME, EVO_NAMES, EVO_INSTANCES,
  EVO_PAIRS, EVO_DESC_VARS, evoNeed, evoDesc, evoRuleText,
} = await import(pathToFileURL(join(ROOT, 'js/evochain.js')).href);

// ── ① 表结构 ────────────────────────────────────────────────────────
{
  const issues = [];
  const passiveSet = new Set(CONFIG.buildFocus.passives);
  const activeWeapons = Object.keys(CONFIG.weapons).filter((id) => !passiveSet.has(id));
  if (EVOLUTIONS.length !== 12) issues.push(`进化条数 ${EVOLUTIONS.length}，应为 12`);
  const uniq = (arr, label) => {
    const seen = new Set();
    for (const v of arr) {
      if (seen.has(v)) issues.push(`${label}重复：${v}`);
      seen.add(v);
    }
  };
  uniq(EVOLUTIONS.map((e) => e.id), '武器 id ');
  uniq(EVOLUTIONS.map((e) => e.instance), '实例键 ');
  uniq(EVOLUTIONS.map((e) => e.name), '形态名 ');
  for (const e of EVOLUTIONS) {
    if (!CONFIG.weapons[e.id]) issues.push(`${e.id}：CONFIG.weapons 里没有这件武器`);
    if (passiveSet.has(e.id)) issues.push(`${e.id}：武器 id 落在了被动列表里`);
    if (!CONFIG.weapons[e.passive]) issues.push(`${e.id}：配套被动 ${e.passive} 不在 CONFIG.weapons`);
    if (!passiveSet.has(e.passive)) issues.push(`${e.id}：配套被动 ${e.passive} 不在 buildFocus.passives`);
    if (!Number.isFinite(CONFIG.evolution[e.needWeaponKey])) issues.push(`${e.id}：门槛键 ${e.needWeaponKey} 不在 CONFIG.evolution`);
    if (!Number.isFinite(CONFIG.evolution[e.needPassiveKey])) issues.push(`${e.id}：门槛键 ${e.needPassiveKey} 不在 CONFIG.evolution`);
    const need = evoNeed(e);
    if (!(need.weapon > 0) || !(need.passive > 0)) issues.push(`${e.id}：门槛必须为正数，实际 ${need.weapon}/${need.passive}`);
    if (!EVO_BY_WEAPON[e.id] || !EVO_BY_INSTANCE[e.instance] || !EVO_BY_NAME[e.name]) issues.push(`${e.id}：派生索引缺失`);
    if (!e.color || !e.lore || !e.synergy || !e.weaponLabel || !e.passiveLabel) issues.push(`${e.id}：展示字段有空值`);
  }
  const covered = new Set(EVOLUTIONS.map((e) => e.id));
  for (const id of activeWeapons) if (!covered.has(id)) issues.push(`武器 ${id} 没有进化条目`);
  for (const id of covered) if (!activeWeapons.includes(id)) issues.push(`进化条目 ${id} 不是主动武器`);
  if (EVO_PAIRS.broadside !== 'sail') issues.push(`EVO_PAIRS 派生异常：broadside → ${EVO_PAIRS.broadside}`);
  if (EVO_NAMES.length !== EVOLUTIONS.length || EVO_INSTANCES.length !== EVOLUTIONS.length) issues.push('EVO_NAMES / EVO_INSTANCES 长度与表不一致');
  if (issues.length) issues.forEach((m) => fail(`① 表结构 · ${m}`));
  else ok(`① 表结构：12 条进化 / ${activeWeapons.length} 件主动武器全覆盖`);
}

// ── ② 卡面文案 ──────────────────────────────────────────────────────
{
  const issues = [];
  const mechanicsSrc = stripComments(read('js/weapons.js') + '\n' + read('js/cannon.js'));
  // 占位符 → 机制代码里应出现的 config 键（派生值回指它的来源键）
  const SOURCE_KEY = { ballistaShots: 'evoBallistaCount' };
  for (const e of EVOLUTIONS) {
    const tpl = String(e.desc || '');
    if (/\d/.test(tpl)) issues.push(`${e.id}：卡面模板写死了数字「${tpl}」，请改用 {config 键} 占位符`);
    const keys = [...tpl.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    for (const key of keys) {
      if (!(key in EVO_DESC_VARS)) issues.push(`${e.id}：占位符 {${key}} 不在 CONFIG.evolution，解析不到`);
      const srcKey = SOURCE_KEY[key] || key;
      if (!mechanicsSrc.includes(srcKey)) issues.push(`${e.id}：占位符 {${key}} 指向的 ${srcKey} 没有任何机制代码读取`);
    }
    const desc = evoDesc(e);
    if (/\{\w+\}/.test(desc)) issues.push(`${e.id}：卡面仍有未解析占位符「${desc}」`);
    // 数值型占位符必须真的出现在渲染结果里，防止模板漏掉占位符却保留旧文案
    for (const key of keys) {
      const v = String(EVO_DESC_VARS[key]);
      if (!desc.includes(v)) issues.push(`${e.id}：卡面「${desc}」没有体现 {${key}} 的值 ${v}`);
    }
  }
  if (issues.length) issues.forEach((m) => fail(`② 卡面文案 · ${m}`));
  else ok('② 卡面文案：无写死数字，占位符全部可解析且与机制同键');
}

// ── ③ 消费者派生视图 ────────────────────────────────────────────────
{
  const issues = [];
  const { EVOLUTIONS: CODEX, evolutionStats } = await import(pathToFileURL(join(ROOT, 'js/codexdata.js')).href);
  const { EVO_CHAIN } = await import(pathToFileURL(join(ROOT, 'js/levelup.js')).href);
  const { EVO_INFO, EVO_PARTNER, EVO_STATES } = await import(pathToFileURL(join(ROOT, 'js/hud.js')).href);
  const { CODEX_EVOLVE, EVO_SYNERGY } = await import(pathToFileURL(join(ROOT, 'js/menu.js')).href);

  if (CODEX.length !== EVOLUTIONS.length) issues.push(`图鉴 EVOLUTIONS 条数 ${CODEX.length} ≠ 表 ${EVOLUTIONS.length}`);
  EVOLUTIONS.forEach((e, i) => {
    const c = CODEX[i] || {};
    if (c.name !== e.name || c.weapon !== e.id || c.passive !== e.passive || c.lore !== e.lore) {
      issues.push(`图鉴第 ${i + 1} 条与表不一致：${JSON.stringify(c)}`);
    }
    // 图鉴数值行必须与表门槛一致（舷炮 Lv3、其余 Lv2 都由 evoNeed 现算）
    const need = evoNeed(e);
    const expectStats = `${CONFIG.weapons[e.id].name} Lv${need.weapon} + ${CONFIG.weapons[e.passive].name} Lv${need.passive}`;
    if (evolutionStats(c) !== expectStats) issues.push(`图鉴 ${e.name} 门槛行「${evolutionStats(c)}」≠「${expectStats}」`);
    const chain = EVO_CHAIN[e.id];
    if (!chain) issues.push(`levelup EVO_CHAIN 缺 ${e.id}`);
    else {
      if (chain.name !== e.name) issues.push(`levelup ${e.id} 形态名 ${chain.name} ≠ ${e.name}`);
      if (chain.withId !== e.passive) issues.push(`levelup ${e.id} 配套被动 ${chain.withId} ≠ ${e.passive}`);
      const full = (CONFIG.weapons[e.passive] || {}).name || e.passive;
      if (chain.withName !== full) issues.push(`levelup ${e.id} 被动名 ${chain.withName} ≠ ${full}`);
    }
    const info = EVO_INFO[e.id];
    if (!info) issues.push(`HUD EVO_INFO 缺 ${e.id}`);
    else if (info.name !== e.name || info.color !== e.color) issues.push(`HUD ${e.id} 名称/配色与表不一致`);
    if (EVO_PARTNER[e.id] !== e.passive) issues.push(`HUD EVO_PARTNER.${e.id} ${EVO_PARTNER[e.id]} ≠ ${e.passive}`);
    const row = CODEX_EVOLVE.find((r) => r[0] === e.id);
    if (!row) issues.push(`菜单 CODEX_EVOLVE 缺 ${e.id}`);
    else if (row[1] !== e.passive || row[2] !== e.name) issues.push(`菜单 ${e.id} 行 ${JSON.stringify(row)} 与表不一致`);
    if (EVO_SYNERGY[e.name] !== e.synergy) issues.push(`菜单 EVO_SYNERGY[${e.name}] 与表不一致`);
  });
  if (EVO_STATES.join(',') !== EVO_INSTANCES.join(',')) issues.push('HUD EVO_STATES 与表的实例键顺序不一致');
  // 玩法说明里的规则句必须包含通用门槛与舷炮特例
  const rule = evoRuleText();
  const need = evoNeed(EVO_BY_WEAPON.broadside);
  if (!rule.includes(`Lv${CONFIG.evolution.weaponLv}`) || !rule.includes(`Lv${CONFIG.evolution.passiveLv}`)
    || !rule.includes(`Lv${need.weapon}`) || !rule.includes(`Lv${need.passive}`)) {
    issues.push(`evoRuleText 未覆盖门槛：${rule}`);
  }
  if (issues.length) issues.forEach((m) => fail(`③ 派生视图 · ${m}`));
  else ok('③ 派生视图：图鉴 / 升级卡 / HUD / 菜单与表逐项一致');
}

// ── ④ 无第二份手写表 ────────────────────────────────────────────────
{
  const issues = [];
  const CONSUMERS = [
    'js/game.js', 'js/levelup.js', 'js/hud.js', 'js/menu.js', 'js/codexdata.js', '_sim_harness.html',
  ];
  const sources = Object.fromEntries(CONSUMERS.map((f) => [f, stripComments(read(f))]));
  for (const f of CONSUMERS) {
    const spec = f.endsWith('.html') ? './js/evochain.js' : './evochain.js';
    if (!sources[f].includes(`from '${spec}'`) && !sources[f].includes(`from "${spec}"`)) {
      issues.push(`${f} 没有从 evochain 派生（缺 import ${spec}）`);
    }
  }
  // 形态名残留：消费者里只允许出现"引用"，不允许手写形态名
  for (const e of EVOLUTIONS) {
    for (const f of CONSUMERS) {
      if (sources[f].includes(e.name)) issues.push(`${f} 仍手写形态名「${e.name}」`);
    }
  }
  // 「武器: '被动'」对象表或 [武器, 被动] / [实例, 武器, 被动] 路径行残留。
  // 注意：_sim_harness.html 的 PREF 是「流派拿卡偏好」，数组里可能恰好相邻出现某对武器/被动，
  // 那不是在描述进化关系，所以数组行只扫 js/**；对象表在所有消费者里都扫。
  for (const e of EVOLUTIONS) {
    const re1 = new RegExp(`${e.id}\\s*:\\s*['"]${e.passive}['"]`);
    const reRow = new RegExp(`\\[\\s*['"]${e.id}['"]\\s*,\\s*['"]${e.passive}['"]`);
    const rePath = new RegExp(`\\[\\s*['"]${e.instance}['"]\\s*,\\s*['"]${e.id}['"]\\s*,\\s*['"]${e.passive}['"]`);
    for (const f of CONSUMERS) {
      if (re1.test(sources[f])) issues.push(`${f} 仍有手写配对 ${e.id} → ${e.passive}`);
      if (f.endsWith('.js') && (reRow.test(sources[f]) || rePath.test(sources[f]))) {
        issues.push(`${f} 仍有手写路径行 ${e.id} → ${e.passive}`);
      }
    }
  }
  // 舷炮门槛特判
  for (const f of ['js/game.js', 'js/levelup.js', 'js/hud.js', 'js/menu.js', 'js/codexdata.js', '_sim_harness.html']) {
    if (/===\s*'broadside'\s*\?/.test(sources[f])) issues.push(`${f} 仍有舷炮门槛特判`);
    if (/withId\s*:\s*'[a-z]+'/.test(sources[f])) issues.push(`${f} 仍有手写 withId 配对`);
  }
  // 进化卡标题/描述必须来自表，不许手写「进化 · 形态名」
  if (/title:\s*'进化/.test(sources['js/game.js'])) issues.push('js/game.js 仍手写进化卡标题');
  // 玩法说明必须调用 evoRuleText()
  if (!sources['js/menu.js'].includes('evoRuleText()')) issues.push('js/menu.js 玩法说明没有使用 evoRuleText()');
  if (issues.length) issues.forEach((m) => fail(`④ 第二份手写表 · ${m}`));
  else ok('④ 无第二份手写表：消费者只 import + 派生，名称/配对/门槛/卡面均无手写副本');
}

const total = 4;
console.log(`\n武器×进化一致性检查：${total} 组，失败 ${failed} 项。`);
if (failed) {
  console.log('以 js/evochain.js 为唯一准绳修正后重跑本脚本。');
  process.exit(1);
}
console.log('全部与 js/evochain.js 一致。');
