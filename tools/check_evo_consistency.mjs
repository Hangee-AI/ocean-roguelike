#!/usr/bin/env node
// P18-D1 武器 × 进化单一数据源一致性检查（在 B2-15 基础上扩展）
//
// 唯一数据源：js/evochain.js（EVOLUTIONS 关系表 + 武器卡面数据 + 派生视图）。
// 本脚本做五组检查，任何一项失败以退出码 1 结束：
//   ① 表结构：覆盖 CONFIG 里全部主动武器（当前 12；A3 后自动要求 15）；
//      字段完整（名称/一句话规则/卡面/数值/前置/获取/图鉴）；
//      分支进化按 groupId（缺省 instance）归组：恰好一个主形态（key === 武器 id），
//      分支必须 branchOf 指向主形态；同组共享 id/instance，key/卡 id/名称/规则不重复。
//   ② 卡面文案与数值引用：模板里不许写死数字；{占位符} 必须能由 CONFIG.evolution 解析；
//      占位符 / valueKeys 指向的配置键必须真的被机制代码使用。
//   ③ 消费者派生：图鉴 / 升级卡 / HUD / 菜单导出的派生视图必须与表逐项相同。
//   ④ 无第二份手写表：消费者文件必须 import evochain；源码里不再出现形态名、
//      「武器: '被动'」配对、舷炮门槛特判、手写 withId 配对、手写卡面标题/卡池块/
//      ch.id 武器链；新内容只加数据表即可被卡池/图鉴/升级卡读取。
//   ⑤ 分支互斥与可达路径：对真实表的每个互斥组用运行时同一套 helper 模拟：
//      每个形态在门槛达成时都能被生成成卡（可达）；选中一条后同组其他分支卡消失、
//      applyEvolution 拒绝覆盖（互斥）；旧档只有 evolved=true 时回落主形态。
//      并对检查器自身做合成分支自测（缺 branchOf / 门槛不可达 / 重名 / 重复规则等会失败）。
//
// 用法：node tools/check_evo_consistency.mjs [--quiet]
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { CONFIG } from '../js/config.js';
import { STATUS } from '../js/statusConfig.js';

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

const evo = await import(pathToFileURL(join(ROOT, 'js/evochain.js')).href);
const {
  EVOLUTIONS, EVO_BY_KEY, EVO_BY_WEAPON, EVOS_BY_WEAPON, EVO_BY_INSTANCE, EVOS_BY_INSTANCE,
  EVO_GROUPS, EVO_BY_NAME, EVO_NAMES, EVO_INSTANCES, EVO_PAIRS, EVO_DESC_VARS,
  evoKey, evoGroup, evoNeed, evoDesc, evoCardId, evoIcon, evoRuleText,
  evoEligible, evolutionCard, evolutionCardChoices, applyEvolution, evolvedEntryOf, evolvedEntriesOf,
  WEAPON_ORDER, CARD_POOL_ORDER, WEAPON_CARDS, weaponCard, WEAPON_DESC, WEAPON_COST,
} = evo;

const passiveSet = new Set(CONFIG.buildFocus.passives);
const activeWeapons = Object.keys(CONFIG.weapons).filter((id) => !passiveSet.has(id));

function resolveValuePath(path) {
  if (!String(path).includes('.')) return CONFIG.evolution[path];
  const [root, ...rest] = String(path).split('.');
  const roots = {
    status: STATUS, weapons: CONFIG.weapons, evolution: CONFIG.evolution,
    run: CONFIG.run, fish: CONFIG.fish, items: CONFIG.items,
  };
  let cur = roots[root];
  for (const key of rest) cur = cur == null ? undefined : cur[key];
  return cur;
}

// 分支结构校验（真实表 ① 与合成自测 ⑤ 共用，确保同一套规则可被检查器证伪）
function branchStructureIssues(entries) {
  const issues = [];
  const seen = { key: new Map(), name: new Map(), card: new Map(), icon: new Map() };
  const uniq = (map, val, label, key) => {
    if (map.has(val)) issues.push(`${key}：${label}重复（${val}，与 ${map.get(val)} 冲突）`);
    else map.set(val, key);
  };
  const groups = {};
  for (const e of entries) {
    const k = evoKey(e);
    if (!k) { issues.push(`${e.id}：缺进化唯一键 key`); continue; }
    uniq(seen.key, k, '进化 key', k);
    uniq(seen.name, e.name, '形态名', k);
    uniq(seen.card, evoCardId(e), '卡面 id', k);
    uniq(seen.icon, evoIcon(e), '图标键', k);
    if (!e.id) issues.push(`${k}：缺武器 id`);
    if (!e.instance) issues.push(`${k}：缺局内实例 instance`);
    if (!e.name) issues.push(`${k}：缺形态名`);
    if (!e.rule) issues.push(`${k}：缺一句话规则 rule`);
    if (/\d/.test(String(e.rule || ''))) issues.push(`${k}：一句话规则写死了数字「${e.rule}」`);
    if (!e.desc) issues.push(`${k}：缺卡面 desc`);
    if (!e.acquire) issues.push(`${k}：缺获取方式 acquire`);
    if (!Array.isArray(e.valueKeys) || !e.valueKeys.length) issues.push(`${k}：缺数值引用 valueKeys`);
    if (!e.synergy || !e.lore || !e.weaponLabel || !e.passiveLabel || !e.color) {
      issues.push(`${k}：展示/图鉴字段有空值`);
    }
    if (!CONFIG.weapons[e.id]) issues.push(`${k}：CONFIG.weapons 里没有武器 ${e.id}`);
    if (passiveSet.has(e.id)) issues.push(`${k}：武器 id ${e.id} 落在了被动列表里`);
    if (!CONFIG.weapons[e.passive] || !passiveSet.has(e.passive)) {
      issues.push(`${k}：配套被动 ${e.passive} 不在 buildFocus.passives`);
    }
    if (!Number.isFinite(CONFIG.evolution[e.needWeaponKey])) issues.push(`${k}：门槛键 ${e.needWeaponKey} 不在 CONFIG.evolution`);
    if (!Number.isFinite(CONFIG.evolution[e.needPassiveKey])) issues.push(`${k}：门槛键 ${e.needPassiveKey} 不在 CONFIG.evolution`);
    const need = evoNeed(e);
    if (!(need.weapon > 0) || !(need.passive > 0)) issues.push(`${k}：门槛必须为正数，实际 ${need.weapon}/${need.passive}`);
    const wMax = (CONFIG.weapons[e.id] || {}).maxLevel || 0;
    const pMax = (CONFIG.weapons[e.passive] || {}).maxLevel || 0;
    if (need.weapon > wMax) issues.push(`${k}：武器门槛 Lv${need.weapon} 超过 maxLevel ${wMax}，不可达`);
    if (need.passive > pMax) issues.push(`${k}：被动门槛 Lv${need.passive} 超过 maxLevel ${pMax}，不可达`);
    if (Array.isArray(e.valueKeys)) {
      for (const path of e.valueKeys) {
        const v = resolveValuePath(path);
        if (!Number.isFinite(v)) issues.push(`${k}：数值引用 ${path} 解析不到有限数值`);
      }
    }
    const gid = evoGroup(e);
    if (!groups[gid]) groups[gid] = [];
    groups[gid].push(e);
  }
  for (const [gid, list] of Object.entries(groups)) {
    const primaries = list.filter((e) => !e.branchOf);
    if (primaries.length !== 1) {
      issues.push(`互斥组 ${gid}：应恰好 1 个主形态（无 branchOf），实际 ${primaries.length}`);
    }
    const primary = primaries[0];
    if (primary) {
      if (evoKey(primary) !== primary.id) issues.push(`互斥组 ${gid}：主形态 key 必须等于武器 id（${primary.id}）`);
      for (const e of list) {
        if (e.id !== primary.id) issues.push(`互斥组 ${gid}：${evoKey(e)} 的武器 id ${e.id} 与主形态 ${primary.id} 不一致`);
        if (e.instance !== primary.instance) issues.push(`互斥组 ${gid}：${evoKey(e)} 的实例 ${e.instance} 与主形态 ${primary.instance} 不一致`);
        if (e !== primary) {
          if (e.branchOf !== evoKey(primary)) issues.push(`互斥组 ${gid}：分支 ${evoKey(e)} 的 branchOf=${e.branchOf}，应指向主形态 ${evoKey(primary)}`);
          if (evoKey(e) === e.id) issues.push(`互斥组 ${gid}：分支 ${evoKey(e)} 不能复用武器 id 作为 key`);
        }
      }
      if (list.length > 1) {
        const rules = new Set();
        const descs = new Set();
        for (const e of list) {
          if (rules.has(e.rule)) issues.push(`互斥组 ${gid}：分支规则与同组重复「${e.rule}」`);
          rules.add(e.rule);
          if (descs.has(e.desc)) issues.push(`互斥组 ${gid}：分支卡面与同组重复「${e.desc}」`);
          descs.add(e.desc);
        }
      }
    }
  }
  return issues;
}

// ── ① 表结构 + 武器卡面数据表 ────────────────────────────────────────
{
  const issues = branchStructureIssues(EVOLUTIONS);
  const covered = new Set(EVOLUTIONS.map((e) => e.id));
  for (const id of activeWeapons) if (!covered.has(id)) issues.push(`武器 ${id} 没有进化条目`);
  for (const id of covered) if (!activeWeapons.includes(id)) issues.push(`进化条目 ${id} 不是主动武器`);
  for (const e of EVOLUTIONS) {
    const k = evoKey(e);
    if (!EVO_BY_KEY[k]) issues.push(`${k}：EVO_BY_KEY 缺条目`);
    if (!EVOS_BY_WEAPON[e.id] || !EVOS_BY_WEAPON[e.id].includes(e)) issues.push(`${k}：EVOS_BY_WEAPON 缺条目`);
    if (!EVO_BY_WEAPON[e.id]) issues.push(`${k}：EVO_BY_WEAPON 缺主形态`);
    if (!EVOS_BY_INSTANCE[e.instance] || !EVO_BY_INSTANCE[e.instance]) issues.push(`${k}：实例索引缺失`);
    if (!EVO_BY_NAME[e.name]) issues.push(`${k}：形态名索引缺失`);
  }
  if (EVO_PAIRS.broadside !== 'sail') issues.push(`EVO_PAIRS 派生异常：broadside → ${EVO_PAIRS.broadside}`);
  for (const [id, list] of Object.entries(EVOS_BY_WEAPON)) {
    if (EVO_PAIRS[id] !== list.find((e) => !e.branchOf).passive) issues.push(`EVO_PAIRS.${id} 与主形态被动不一致`);
  }
  if (EVO_NAMES.length !== EVOLUTIONS.length) issues.push('EVO_NAMES 长度与表不一致');
  const uniqInst = [...new Set(EVOLUTIONS.map((e) => e.instance))];
  if (EVO_INSTANCES.join(',') !== uniqInst.join(',')) issues.push('EVO_INSTANCES 必须去重且顺序与表一致');

  // 武器卡面数据表：所有主动武器/被动都必须有数据，新武器只加数据表即可进卡池
  if (new Set(WEAPON_ORDER).size !== WEAPON_ORDER.length) issues.push('WEAPON_ORDER 有重复');
  if (WEAPON_ORDER.length !== activeWeapons.length || WEAPON_ORDER.some((id) => !activeWeapons.includes(id))) {
    issues.push(`WEAPON_ORDER 与主动武器集合不一致：${WEAPON_ORDER.join(',')}`);
  }
  if (new Set(CARD_POOL_ORDER).size !== CARD_POOL_ORDER.length) issues.push('CARD_POOL_ORDER 有重复');
  const expectedCards = new Set([...activeWeapons, ...CONFIG.buildFocus.passives]);
  for (const id of expectedCards) {
    if (!CARD_POOL_ORDER.includes(id)) issues.push(`CARD_POOL_ORDER 缺 ${id}`);
    if (!WEAPON_CARDS[id]) issues.push(`WEAPON_CARDS 缺 ${id}（新内容必须走数据表）`);
  }
  for (const id of Object.keys(WEAPON_CARDS)) {
    if (!expectedCards.has(id) || !CONFIG.weapons[id]) issues.push(`WEAPON_CARDS 有多余条目 ${id}`);
  }
  for (const id of CARD_POOL_ORDER) {
    const w = CONFIG.weapons[id];
    if (!w) { issues.push(`CARD_POOL_ORDER 含未知武器 ${id}`); continue; }
    const c0 = weaponCard(id, 0, false, CONFIG.weapons);
    const c1 = weaponCard(id, Math.min(1, w.maxLevel - 1), true, CONFIG.weapons);
    if (!c0 || !c0.title || !c0.desc || !c0.level) issues.push(`武器卡 ${id}（新获得）生成失败`);
    if (!c1 || !c1.title || !c1.desc || !c1.level) issues.push(`武器卡 ${id}（升级）生成失败`);
    if (weaponCard(id, w.maxLevel, true, CONFIG.weapons) !== null) issues.push(`武器卡 ${id} 满级仍可生成`);
  }
  for (const id of activeWeapons) {
    if (!WEAPON_DESC[id] || !WEAPON_COST[id]) issues.push(`主动武器 ${id} 缺图鉴描述/代价`);
  }
  if (issues.length) issues.forEach((m) => fail(`① 表结构 · ${m}`));
  else ok(`① 表结构：${EVOLUTIONS.length} 条进化 / ${activeWeapons.length} 件主动武器全覆盖；分支组由表结构校验`);
}

// ── ② 卡面文案与数值引用 ─────────────────────────────────────────────
{
  const issues = [];
  const mechanicsSrc = stripComments([
    read('js/weapons.js'), read('js/cannon.js'), read('js/statuses.js'), read('js/game.js'),
  ].join('\n'));
  // 占位符 → 机制代码里应出现的 config 键（派生值回指它的来源键）
  const SOURCE_KEY = { ballistaShots: 'evoBallistaCount' };
  for (const e of EVOLUTIONS) {
    const k = evoKey(e);
    const tpl = String(e.desc || '');
    if (/\d/.test(tpl)) issues.push(`${k}：卡面模板写死了数字「${tpl}」，请改用 {config 键} 占位符`);
    const keys = [...tpl.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    for (const key of keys) {
      if (!(key in EVO_DESC_VARS)) issues.push(`${k}：占位符 {${key}} 不在 CONFIG.evolution，解析不到`);
      const srcKey = SOURCE_KEY[key] || key;
      if (!mechanicsSrc.includes(srcKey)) issues.push(`${k}：占位符 {${key}} 指向的 ${srcKey} 没有任何机制代码读取`);
    }
    const desc = evoDesc(e);
    if (/\{\w+\}/.test(desc)) issues.push(`${k}：卡面仍有未解析占位符「${desc}」`);
    for (const key of keys) {
      const v = String(EVO_DESC_VARS[key]);
      if (!desc.includes(v)) issues.push(`${k}：卡面「${desc}」没有体现 {${key}} 的值 ${v}`);
    }
    // valueKeys：数值不复制，但每个引用必须能解析且机制真的读取该键
    if (Array.isArray(e.valueKeys)) {
      for (const path of e.valueKeys) {
        const leaf = String(path).split('.').pop();
        if (!mechanicsSrc.includes(leaf)) issues.push(`${k}：valueKeys ${path} 的 ${leaf} 没有任何机制代码读取`);
      }
    }
    if (/\{\w+\}/.test(String(e.rule || ''))) issues.push(`${k}：rule 不应包含占位符`);
  }
  if (issues.length) issues.forEach((m) => fail(`② 卡面文案 · ${m}`));
  else ok('② 卡面文案：无写死数字，占位符/数值键全部可解析且与机制同键');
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
    const k = evoKey(e);
    const c = CODEX[i] || {};
    if (c.key !== k || c.name !== e.name || c.weapon !== e.id || c.passive !== e.passive
      || c.rule !== e.rule || c.lore !== e.lore) {
      issues.push(`图鉴第 ${i + 1} 条与表不一致：${JSON.stringify(c)}`);
    }
    const need = evoNeed(e);
    const expectStats = `${CONFIG.weapons[e.id].name} Lv${need.weapon} + ${CONFIG.weapons[e.passive].name} Lv${need.passive}`;
    if (evolutionStats(c) !== expectStats) issues.push(`图鉴 ${e.name} 门槛行「${evolutionStats(c)}」≠「${expectStats}」`);
    const chain = EVO_CHAIN[k];
    if (!chain) issues.push(`levelup EVO_CHAIN 缺 ${k}`);
    else {
      if (chain.key !== k) issues.push(`levelup ${k} key 不一致`);
      if (chain.weaponId !== e.id) issues.push(`levelup ${k} weaponId ${chain.weaponId} ≠ ${e.id}`);
      if (chain.name !== e.name) issues.push(`levelup ${k} 形态名 ${chain.name} ≠ ${e.name}`);
      if (chain.withId !== e.passive) issues.push(`levelup ${k} 配套被动 ${chain.withId} ≠ ${e.passive}`);
      const full = (CONFIG.weapons[e.passive] || {}).name || e.passive;
      if (chain.withName !== full) issues.push(`levelup ${k} 被动名 ${chain.withName} ≠ ${full}`);
      if (chain.rule !== (e.rule || '')) issues.push(`levelup ${k} 规则句与表不一致`);
    }
    const info = EVO_INFO[k];
    if (!info) issues.push(`HUD EVO_INFO 缺 ${k}`);
    else if (info.name !== e.name || info.color !== e.color || info.rule !== (e.rule || '')) {
      issues.push(`HUD ${k} 名称/配色/规则与表不一致`);
    }
    if (EVO_PARTNER[k] !== e.passive) issues.push(`HUD EVO_PARTNER.${k} ${EVO_PARTNER[k]} ≠ ${e.passive}`);
    const row = CODEX_EVOLVE.find((r) => r[3] === k) || CODEX_EVOLVE.find((r) => r[0] === e.id && r[2] === e.name);
    if (!row) issues.push(`菜单 CODEX_EVOLVE 缺 ${k}`);
    else if (row[0] !== e.id || row[1] !== e.passive || row[2] !== e.name || row[3] !== k) {
      issues.push(`菜单 ${k} 行 ${JSON.stringify(row)} 与表不一致`);
    }
    if (EVO_SYNERGY[e.name] !== e.synergy) issues.push(`菜单 EVO_SYNERGY[${e.name}] 与表不一致`);
  });
  if (EVO_STATES.join(',') !== EVO_INSTANCES.join(',')) issues.push('HUD EVO_STATES 与表的实例键顺序不一致');
  // 玩法说明里的规则句必须包含通用门槛 + 全部特例门槛；有分支组时写明互斥
  const rule = evoRuleText();
  if (!rule.includes(`Lv${CONFIG.evolution.weaponLv}`) || !rule.includes(`Lv${CONFIG.evolution.passiveLv}`)) {
    issues.push(`evoRuleText 未覆盖通用门槛：${rule}`);
  }
  for (const e of EVOLUTIONS) {
    if (e.needWeaponKey === 'weaponLv' && e.needPassiveKey === 'passiveLv') continue;
    const need = evoNeed(e);
    if (!rule.includes(`Lv${need.weapon}`) || !rule.includes(`Lv${need.passive}`)) {
      issues.push(`evoRuleText 未覆盖 ${evoKey(e)} 门槛 ${need.weapon}/${need.passive}：${rule}`);
    }
  }
  const branchGroups = Object.values(EVO_GROUPS).filter((list) => list.length > 1);
  if (branchGroups.length && !rule.includes('互斥')) issues.push(`evoRuleText 未说明分支互斥：${rule}`);
  if (issues.length) issues.forEach((m) => fail(`③ 派生视图 · ${m}`));
  else ok(`③ 派生视图：图鉴 / 升级卡 / HUD / 菜单与表逐项一致（${EVOLUTIONS.length} 条）`);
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
  // 舷炮门槛特判 / 手写 withId 配对
  for (const f of CONSUMERS) {
    if (/===\s*'broadside'\s*\?/.test(sources[f])) issues.push(`${f} 仍有舷炮门槛特判`);
    if (/withId\s*:\s*'[a-z]+'/.test(sources[f])) issues.push(`${f} 仍有手写 withId 配对`);
  }
  // 进化卡标题/描述必须来自表，不许手写「进化 · 形态名」
  if (/title:\s*'进化/.test(sources['js/game.js'])) issues.push('js/game.js 仍手写进化卡标题');
  // 玩法说明必须调用 evoRuleText()
  if (!sources['js/menu.js'].includes('evoRuleText()')) issues.push('js/menu.js 玩法说明没有使用 evoRuleText()');

  // 新内容数据化：game.js 只读 CARD_POOL_ORDER / weaponCard / 进化 helper，不再按武器写卡池/选卡/标题块
  const gameSrc = sources['js/game.js'];
  for (const needle of ['CARD_POOL_ORDER', 'weaponCard(', 'evolutionCardChoices(', 'applyEvolution(']) {
    if (!gameSrc.includes(needle)) issues.push(`js/game.js 没有使用单一数据源 helper：${needle}`);
  }
  for (const id of activeWeapons) {
    if (new RegExp(`if\\s*\\(\\s*w\\.${id}\\s*<`).test(gameSrc)) issues.push(`js/game.js 仍有手写卡池块 w.${id} < ...`);
    if (new RegExp(`ch\\.id\\s*===\\s*['"]${id}['"]`).test(gameSrc)) issues.push(`js/game.js 仍有手写选卡分支 ch.id === '${id}'`);
  }
  if (/WEAPON_DESC\.|WEAPON_COST\./.test(gameSrc)) issues.push('js/game.js 仍直接拼接武器图鉴文案（应走 WEAPON_CARDS）');
  // 图鉴文案与菜单文案只保留单一来源
  const codexSrc = sources['js/codexdata.js'];
  if (/export\s+const\s+WEAPON_DESC\s*=/.test(codexSrc)) issues.push('js/codexdata.js 仍有第二份 WEAPON_DESC');
  const menuSrc = sources['js/menu.js'];
  if (/const\s+CODEX_WEAPON_DESC\s*=\s*\{/.test(menuSrc)) issues.push('js/menu.js 仍有手写 CODEX_WEAPON_DESC');
  if (!menuSrc.includes('WEAPON_ORDER.map((id) => [id, WEAPON_LORE[id]])')) {
    issues.push('js/menu.js 武器图鉴未从 WEAPON_LORE 派生');
  }
  if (issues.length) issues.forEach((m) => fail(`④ 第二份手写表 · ${m}`));
  else ok('④ 无第二份手写表：消费者只 import + 派生，卡池/选卡/图鉴/名称/门槛/卡面均无手写副本');
}

// ── ⑤ 分支互斥与可达路径（真实表模拟 + 检查器合成自测）─────────────────
{
  const issues = [];
  const groups = Object.entries(EVO_GROUPS);
  let branchGroups = 0;
  let reachable = 0;
  for (const [gid, list] of groups) {
    const primary = list.find((e) => !e.branchOf);
    const instKey = list[0].instance;
    for (const entry of list) {
      const need = evoNeed(entry);
      const player = { [instKey]: { evolved: false } };
      const w = { [entry.id]: need.weapon, [entry.passive]: need.passive };
      const cards = evolutionCardChoices(player, w, list);
      const hit = cards.find((c) => c.id === evoCardId(entry));
      if (!hit) {
        issues.push(`组 ${gid} · ${evoKey(entry)}：门槛达成后没有生成进化卡（不可达）`);
      } else if (hit.kind !== evoKey(entry) || hit.title !== `进化 · ${entry.name}`) {
        issues.push(`组 ${gid} · ${evoKey(entry)}：进化卡标题/kind 与表不一致`);
      } else {
        reachable++;
      }
      const inst = applyEvolution(player, entry);
      if (!inst || !inst.evolved || inst.evoKey !== evoKey(entry)) {
        issues.push(`组 ${gid} · ${evoKey(entry)}：applyEvolution 未写入 evolved/evoKey`);
      }
      const after = evolutionCardChoices(player, w, list);
      if (after.length) issues.push(`组 ${gid} · ${evoKey(entry)}：选中后同组仍出现 ${after.length} 张互斥卡`);
      for (const sibling of list) {
        if (sibling === entry) continue;
        const before = inst.evoKey;
        const res = applyEvolution(player, sibling);
        if (res !== null || inst.evoKey !== before) {
          issues.push(`组 ${gid} · ${evoKey(entry)}：同组 ${evoKey(sibling)} 未被互斥拦截`);
        }
      }
      const names = evolvedEntriesOf(player);
      if (names.length !== 1 || evolvedEntryOf(instKey, inst).key !== evoKey(entry)) {
        issues.push(`组 ${gid} · ${evoKey(entry)}：结算计数/名称未按互斥组只记 1 条`);
      }
    }
    // 旧档兼容：只有 evolved=true 无 evoKey 时回落主形态
    const legacy = { [instKey]: { evolved: true } };
    const legacyEntry = evolvedEntryOf(instKey, legacy[instKey]);
    if (!legacyEntry || evoKey(legacyEntry) !== evoKey(primary)) {
      issues.push(`组 ${gid}：旧档 evolved=true 未回落主形态 ${primary ? evoKey(primary) : '?'}`);
    }
    if (evolvedEntriesOf(legacy).length !== 1) issues.push(`组 ${gid}：旧档 evolved=true 计数应只记 1 条`);
    if (list.length > 1) branchGroups++;
  }

  // 检查器合成自测：证明分支检查本身能抓出坏数据（也证明真分支接入后会自动拦截）
  // 使用真实主形态作为模板，仅在内存中合成，不写入数据表/游戏包。
  const template = EVOLUTION_BASE();
  function EVOLUTION_BASE() {
    const e = EVOLUTIONS[0];
    return {
      ...e, key: e.key, id: e.id, instance: e.instance,
      needWeaponKey: 'weaponLv', needWeaponFallback: 2,
      needPassiveKey: 'passiveLv', needPassiveFallback: 1,
      valueKeys: ['fan'],
    };
  }
  const validPrimary = { ...template, key: template.id, branchOf: null, name: '__测试主形态__', rule: '__测试主规则__', desc: '主形态卡面' };
  const validBranch = {
    ...template, key: `${template.id}Alt`, branchOf: template.id,
    passive: 'school', passiveLabel: '群游',
    name: '__测试分支形态__', rule: '__测试分支规则__', desc: '分支形态卡面',
  };
  const cases = [
    ['合法双分支', [validPrimary, validBranch], true],
    ['分支缺 branchOf', [validPrimary, { ...validBranch, branchOf: null }], false],
    ['分支 branchOf 指错', [validPrimary, { ...validBranch, branchOf: 'not-the-primary' }], false],
    ['分支门槛键缺失/超过 maxLevel', [validPrimary, { ...validBranch, needWeaponKey: '__missingWeaponLv', needWeaponFallback: 99 }], false],
    ['分支与主形态重名', [validPrimary, { ...validBranch, name: validPrimary.name }], false],
    ['分支与主形态规则重复', [validPrimary, { ...validBranch, rule: validPrimary.rule }], false],
    ['分支 key 复用武器 id', [validPrimary, { ...validBranch, key: template.id }], false],
    ['缺 valueKeys', [validPrimary, { ...validBranch, valueKeys: [] }], false],
    ['两个主形态', [validPrimary, { ...validBranch, branchOf: null }], false],
  ];
  // 合成双分支还要通过运行时互斥：两条都能出卡，选一条后另一条消失
  {
    const fixtureList = [validPrimary, validBranch];
    const needA = evoNeed(validPrimary), needB = evoNeed(validBranch);
    const player = { [validPrimary.instance]: { evolved: false } };
    const w = { [validPrimary.id]: Math.max(needA.weapon, needB.weapon), [validPrimary.passive]: needA.passive, [validBranch.passive]: needB.passive };
    const both = evolutionCardChoices(player, w, fixtureList);
    if (both.length !== 2) issues.push(`自测：合法分支应同时给出 2 张卡，实际 ${both.length}`);
    applyEvolution(player, validBranch);
    if (evolutionCardChoices(player, w, fixtureList).length !== 0) issues.push('自测：选中分支后另一条仍可选（未互斥）');
    if (applyEvolution(player, validPrimary) !== null) issues.push('自测：互斥后仍能应用主形态');
  }
  let selfOk = 0;
  const selfFail = [];
  for (const [label, list, wantClean] of cases) {
    const got = branchStructureIssues(list);
    const clean = got.length === 0;
    if (clean === wantClean) selfOk++;
    else selfFail.push(`${label}：期望${wantClean ? '通过' : '失败'}，实际 ${got.length ? got[0] : '无问题'}`);
  }
  for (const m of selfFail) issues.push(`自测失败 · ${m}`);

  if (issues.length) issues.forEach((m) => fail(`⑤ 分支可达/互斥 · ${m}`));
  else {
    ok(`⑤ 分支互斥与可达路径：${groups.length} 组 / ${reachable} 条全部可达且互斥；`
      + `当前分支组 ${branchGroups}（A4 接入后自动校验）；自测 ${selfOk}/${cases.length}`);
  }
}

const total = 5;
console.log(`\n武器×进化一致性检查：${total} 组，失败 ${failed} 项。`);
if (failed) {
  console.log('以 js/evochain.js 为唯一准绳修正后重跑本脚本。');
  process.exit(1);
}
console.log('全部与 js/evochain.js 一致。');
