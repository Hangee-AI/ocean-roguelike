// 竞技场 2.0 卡池：只使用 PvP 安全武器 + 可落地被动，主机权威生成/校验。
import { CONFIG } from '../config.js';

export const WEAPON_IDS = ['broadside', 'lightning', 'frost', 'ballista', 'mine', 'beacon', 'whalesong'];
export const PASSIVE_IDS = ['sail', 'loader', 'compass', 'tide', 'draught'];

const PASSIVE_META = {
  sail: { name: '风帆', desc: '航速 +6%' },
  loader: { name: '舷炮装填', desc: '舷炮冷却 -3%' },
  compass: { name: '罗盘', desc: '雷击范围 +15%' },
  tide: { name: '潮汐共鸣', desc: '寒潮伤害 +17%' },
  draught: { name: '吃水线改装', desc: '最大船体 +24' },
};

const WEAPON_SET = new Set(WEAPON_IDS);
const PASSIVE_SET = new Set(PASSIVE_IDS);

export function xpForLevel(level) {
  const x = CONFIG.pvpXp || null;
  const first = (x && x.first) || 10;
  const step = (x && x.step) || 9;
  return first + Math.max(0, (level || 1) - 1) * step;
}

function maxLevelOf(id) {
  const w = CONFIG.weapons[id];
  return Math.max(1, Math.round((w && w.maxLevel) || 3));
}

function cardOf(id, lv, kind) {
  if (kind === 'weapon') {
    return { id, lv, kind, name: (CONFIG.weapons[id] || {}).name || id, desc: `升级到 Lv${lv}` };
  }
  const meta = PASSIVE_META[id] || { name: id, desc: '' };
  return { id, lv, kind: 'passive', name: meta.name, desc: meta.desc };
}

function repairCard() {
  return { id: 'repair', lv: 0, kind: 'repair', name: '船体修理', desc: '立即回复 12 船体' };
}

function eligibleCards(build) {
  const weapons = (build && build.weapons) || {};
  const passives = (build && build.passives) || {};
  const out = [];
  for (const id of WEAPON_IDS) {
    const lv = Math.max(0, Math.round(Number(weapons[id]) || 0));
    const max = maxLevelOf(id);
    if (lv < max) out.push(cardOf(id, lv + 1, 'weapon'));
  }
  for (const id of PASSIVE_IDS) {
    const lv = Math.max(0, Math.round(Number(passives[id]) || 0));
    const max = maxLevelOf(id);
    if (lv < max) out.push(cardOf(id, lv + 1, 'passive'));
  }
  return out;
}

function pickOne(sim, pool, used) {
  const rest = pool.filter((c) => !used.has(c.id));
  if (!rest.length) return null;
  return rest[Math.floor(sim.rand() * rest.length) % rest.length];
}

export function rollChoices(sim, build) {
  const pool = eligibleCards(build);
  const used = new Set();
  const cards = [];
  while (cards.length < 3 && pool.length) {
    const card = pickOne(sim, pool, used);
    if (!card) break;
    used.add(card.id);
    cards.push(card);
  }
  while (cards.length < 3) cards.push(repairCard());
  return {
    id: ++sim.nextChoiceId,
    cards,
    rer: [false, false, false],
  };
}

export function rerollCard(sim, ship, choice, index) {
  if (!ship || !choice || !Array.isArray(choice.cards)) return false;
  const i = Math.round(Number(index));
  if (i < 0 || i > 2) return false;
  if (choice.rer && choice.rer[i]) return false;
  const used = new Set(choice.cards.map((c) => c && c.id));
  const pool = eligibleCards(ship.build).filter((c) => !used.has(c.id));
  if (!pool.length) return false;
  const card = pool[Math.floor(sim.rand() * pool.length) % pool.length];
  choice.cards[i] = card;
  if (!choice.rer) choice.rer = [false, false, false];
  choice.rer[i] = true;
  return true;
}

export function applyPick(sim, ship, choice, index) {
  if (!ship || !choice || !Array.isArray(choice.cards)) return false;
  const i = Math.round(Number(index));
  if (i < 0 || i > 2) return false;
  if (!ship.choices || ship.choices[0] !== choice) return false;
  const card = choice.cards[i];
  if (!card) return false;
  const build = ship.build;
  if (card.kind === 'repair') {
    ship.hp = Math.min(ship.maxHp, ship.hp + 12);
  } else if (card.kind === 'weapon' && WEAPON_SET.has(card.id)) {
    build.weapons[card.id] = Math.max(1, Math.round(Number(card.lv) || 1));
  } else if (card.kind === 'passive' && PASSIVE_SET.has(card.id)) {
    build.passives[card.id] = Math.max(1, Math.round(Number(card.lv) || 1));
  } else {
    return false;
  }
  build.level = Math.max(1, Math.round(Number(build.level) || 1)) + 1;
  ship.choices.shift();
  ship.pending = ship.choices.length;
  if (sim.arsenals && sim.arsenals[ship.id]) sim.arsenals[ship.id].applyBuild(ship.build);
  sim.events.push({ type: 'pick', id: ship.id, card: card.id, lv: card.lv, by: 'levelup' });
  return true;
}

export function maxPassiveLevel(id) {
  return maxLevelOf(id);
}
