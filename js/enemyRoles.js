// P21-06 敌人角色化 2.0：4 类角色口径 + 3 个新精英变体（行为/读招/奖励）。
// 只追加敌人定义与伤害窗口判定，不改 config.js 的定稿数值，也不改卡池/抽卡/进化/契约。
export const ENEMY_ROLES = {
  chase: {
    id: 'chase', name: '追击', color: '#ffb27a',
    read: '贴船绕行后短冲刺，起手会收身压水纹',
    counter: '横向切舵或减速甩开，别停船硬吃',
  },
  ranged: {
    id: 'ranged', name: '远程/区域', color: '#8fd8ff',
    read: '停住蓄力，水面先亮出直线/落点圈',
    counter: '离开预警线或落点圈，优先贴近打断蓄力',
  },
  charger: {
    id: 'charger', name: '冲撞/蓄力', color: '#ff8a6a',
    read: '直线水纹锁方向；冲完有硬直或暴露窗',
    counter: '横切走出直线，引它撞礁/等暴露再集火',
  },
  support: {
    id: 'support', name: '辅助/核心', color: '#ffe08a',
    read: '站在外圈蓄力，给周围鱼上加速/回防/召唤',
    counter: '优先集火核心，旗倒/核碎后小怪失速',
  },
};

export const ROLE_BY_KIND = {
  common: 'chase', swift: 'charger', armored: 'charger', poison: 'chase', puffer: 'ranged',
  eel: 'ranged', angler: 'ranged', herring: 'chase', elite: 'support', rammer: 'charger',
  siphon: 'ranged', herald: 'support',
};

// 新精英仍挂在 kind='elite' 上，沿用现有精英掉落/图鉴/击杀反馈路径；差异来自 affix 行为与专属形体。
export const NEW_ELITE_AFFIX_IDS = ['warden', 'bulwark', 'reaver'];
export const NEW_ELITE_AFFIXES = {
  warden: {
    name: '令旗官', hp: 1.35, speed: 0.88, ring: '#ffe08a',
    biomes: ['reef', 'village', 'graveyard'], role: 'support',
    tip: '令旗官：外圈立旗，旗下鱼群加速回防；先斩旗，旗倒阵散并回血',
    reward: '斩旗：船体回复 10% · 旗下鱼群失速 1.5s · 战利品 25 分 / 5 经验',
    bounty: { score: 25, xp: 5, heal: 0.10 },
  },
  bulwark: {
    name: '礁甲卫', hp: 1.55, speed: 0.64, ring: '#9ad8ff',
    biomes: ['ice', 'graveyard', 'trench'], role: 'core',
    tip: '礁甲卫：扎根占位，正面扇形潮刺有 1s 预警；蓄力核心外露、出招后 2s 易伤，绕背打',
    reward: '碎甲：震慢周围鱼群 1.2s · 船体回复 6% · 战利品 30 分 / 4 经验',
    bounty: { score: 30, xp: 4, heal: 0.06 },
  },
  reaver: {
    name: '断潮猎手', hp: 1.15, speed: 1.12, ring: '#ff9a8a',
    biomes: ['reef', 'ice', 'trench'], role: 'charger',
    tip: '断潮猎手：外圈换位后锁直线突刺，前摇 0.9s 画车道；横切躲开，突刺后 1.8s 易伤',
    reward: '伏诛：战利品 20 分 / 6 经验，突刺后暴露窗口可集火',
    bounty: { score: 20, xp: 6, heal: 0 },
  },
};

export const NEW_ELITE_AI = {
  warden: {
    keepMin: 320, keepMax: 500, pulseRadius: 280,
    pulseCharge: 1.0, pulseCd: 5.2, maxLinks: 5,
    guardRadius: 82, guardTime: 4.8, haste: 1.18, slowOnDeath: 1.5,
  },
  bulwark: {
    range: 260, minRange: 170, charge: 1.0, coneHalf: 0.78, coneRange: 250,
    cd: 4.8, exposeTime: 2.0, knock: 130, damage: 5,
    slowOnDeath: 1.2, shatterRadius: 190,
  },
  reaver: {
    flankRadius: 330, charge: 0.9, dashSpeed: 3.4, dashTime: 0.44,
    dashLen: 430, laneWidth: 56, cd: 4.6, exposeTime: 1.8,
    hitMul: 1.5, damage: 6,
  },
};

export function roleOfKind(kind, affix) {
  if (kind === 'elite') {
    if (affix === 'warden') return 'support';
    if (affix === 'bulwark') return 'charger';
    if (affix === 'reaver') return 'charger';
    return 'support';
  }
  return ROLE_BY_KIND[kind] || 'chase';
}

export function roleDefOfKind(kind, affix) {
  return ENEMY_ROLES[roleOfKind(kind, affix)] || ENEMY_ROLES.chase;
}

// 新精英的“读招/弱点”伤害倍率：由 content.js 的 fishDamageMul 统一调用，
// 和现有顶盾/僵直走同一条伤害入口，不改武器结算代码。
export function newEliteDamageMul(f) {
  if (!f || f.kind !== 'elite' || !f.affix) return 1;
  if (f.affix === 'bulwark') {
    if ((f.bulwarkExpose || 0) > 0) return 1.4;
    if ((f.bulwarkCharge || 0) > 0) return 1.25;
    return 0.85;
  }
  if (f.affix === 'reaver') {
    if ((f.reaverExpose || 0) > 0) return 1.45;
    if ((f.reaverCharge || 0) > 0) return 0.8;
    return 1;
  }
  if (f.affix === 'warden') {
    if ((f.wardenCharge || 0) > 0) return 1.25;
    return 1;
  }
  return 1;
}
