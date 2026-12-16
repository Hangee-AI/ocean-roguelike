// 海图潮汐难度（P18-B5）：5 图 × 3 档。
// 档位只改玩法结构（敌人构成 / 事件密度 / 契约出现率）与结算回报，不做纯加血。
// 默认 0 档 = 平潮 = 既有玩法基线；高难回报按档位乘到遗物/分数/熟练度。
export const TIDE_TIERS = [
  { id: 0, name: '平潮', tag: '标准', tone: 'accent' },
  { id: 1, name: '涨潮', tag: '进阶', tone: 'paper' },
  { id: 2, name: '怒潮', tag: '高难', tone: 'danger' },
];

// 每档的刷怪构成倍率：0 档保持原样（null = 不改权重），高难把重心从杂鱼推向重鱼/精英。
const FAUNA_MULT = [
  null,
  { common: 0.86, herring: 0.92, swift: 0.95, armored: 1.18, poison: 1.22, puffer: 1.22, eel: 1.20, angler: 1.16, elite: 1.35 },
  { common: 0.70, herring: 0.80, swift: 0.85, armored: 1.38, poison: 1.45, puffer: 1.45, eel: 1.45, angler: 1.38, elite: 1.75 },
];

// 事件密度：平潮 3 个（与原版一致），涨潮 4 个，怒潮 5 个。
const EVENT_COUNT = [3, 4, 5];
const EVENT_TIMES = [
  [34, 62, 106],
  [30, 56, 86, 122],
  [26, 50, 74, 100, 128],
];
// 契约出现率：越高的潮位越容易在海面遇到可选的「深海契约」。
const CONTRACT_CHANCE = [0.25, 0.55, 0.85];
// 高难回报：结算时乘到遗物 / 得分 / 本船熟练度经验。
const REWARD = [
  { relicMul: 1.00, scoreMul: 1.00, masteryMul: 1.00, contractScore: 120, contractItems: 1, contractHeal: 0.08, contractCost: 0.08 },
  { relicMul: 1.20, scoreMul: 1.15, masteryMul: 1.25, contractScore: 180, contractItems: 1, contractHeal: 0.10, contractCost: 0.08 },
  { relicMul: 1.45, scoreMul: 1.30, masteryMul: 1.50, contractScore: 260, contractItems: 2, contractHeal: 0.12, contractCost: 0.08 },
];

// 每张海图每档的敌人构成侧重/事件描述（给玩家选档时直接看差异）
export const TIDE_DIFF = {
  lagoon: {
    0: '杂鱼为主 · 事件3 · 契约25% · 遗物×1.0',
    1: '河豚/毒刺+精英1.35 · 事件4 · 契约55% · 遗物×1.2',
    2: '硬壳/电鳗+精英1.75 · 事件5 · 契约85% · 遗物×1.45',
  },
  strait: {
    0: '梭鱼/铁甲为主 · 事件3 · 契约25% · 遗物×1.0',
    1: '铁甲/电鳗+精英1.35 · 事件4 · 契约55% · 遗物×1.2',
    2: '铁甲顶盾+精英1.75 · 事件5 · 契约85% · 遗物×1.45',
  },
  isles: {
    0: '杂鱼/鲱鱼群 · 事件3 · 契约25% · 遗物×1.0',
    1: '毒刺/河豚+精英1.35 · 事件4 · 契约55% · 遗物×1.2',
    2: '毒刺+河豚+精英1.75 · 事件5 · 契约85% · 遗物×1.45',
  },
  abyss: {
    0: '残骸区重鱼混编 · 事件3 · 契约25% · 遗物×1.0',
    1: '鮟鱇/电鳗+精英1.35 · 事件4 · 契约55% · 遗物×1.2',
    2: '鮟鱇诱猎+精英1.75 · 事件5 · 契约85% · 遗物×1.45',
  },
  vortex: {
    0: '河豚/电鳗混编 · 事件3 · 契约25% · 遗物×1.0',
    1: '重鱼+精英1.35 · 事件4 · 契约55% · 遗物×1.2',
    2: '重鱼海+精英1.75 · 事件5 · 契约85% · 遗物×1.45',
  },
};

export function clampTide(tier) {
  const n = Number(tier);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(2, Math.floor(n)));
}

export function tideTierInfo(tier) {
  return TIDE_TIERS[clampTide(tier)];
}

export function tideDiffText(styleId, tier) {
  const t = clampTide(tier);
  const m = TIDE_DIFF[styleId] || TIDE_DIFF.lagoon;
  return m[t];
}

export function tideMods(styleId, tier) {
  const t = clampTide(tier);
  const r = REWARD[t];
  return {
    tier: t,
    name: TIDE_TIERS[t].name,
    tag: TIDE_TIERS[t].tag,
    styleId: styleId || 'lagoon',
    fauna: FAUNA_MULT[t],
    eventCount: EVENT_COUNT[t],
    eventTimes: EVENT_TIMES[t].slice(),
    contractChance: CONTRACT_CHANCE[t],
    reward: { ...r },
    relicMul: r.relicMul,
    scoreMul: r.scoreMul,
    masteryMul: r.masteryMul,
    diffText: tideDiffText(styleId, t),
    summary: t === 0
      ? '标准敌群 / 3 事件 / 契约 25% / 遗物 ×1.0'
      : `${TIDE_TIERS[t].name}：${tideDiffText(styleId, t)}`,
  };
}

export function tideRewardText(tier) {
  const r = REWARD[clampTide(tier)];
  return `遗物 ×${r.relicMul} · 分数 ×${r.scoreMul} · 熟练度 ×${r.masteryMul}`;
}
