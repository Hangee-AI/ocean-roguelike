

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
  common: 'chase', swift: 'charger', armored: 'charger', poison: 'ranged', puffer: 'ranged',
  eel: 'ranged', angler: 'ranged', herring: 'chase', elite: 'support', rammer: 'charger',
  siphon: 'ranged', herald: 'support',
};

// P22-Q07 敌人池逐类审计（运行时仍归入 4 个行为大类，审计表用 6 个职责标签）
export const KIND_AUDIT = {
  common:  { tag: '追击', status: '保留', note: '基础燃料/靶子，提供连续击杀与经验节奏' },
  herring: { tag: '追击/合围', status: '保留', note: '群体包抄堵路，落单失压，范围清场解法' },
  swift:   { tag: '冲撞', status: '保留', note: '高速直线突刺，横切躲开' },
  rammer:  { tag: '冲撞', status: '保留', note: '长前摇直线冲撞，撞礁硬直易伤' },
  puffer:  { tag: '自爆', status: '保留', note: '近身引信自爆+沸水区，可引炸鱼群' },
  eel:     { tag: '远程/控制', status: '保留', note: '停住蓄力直线电弹，附带电麻压舵' },
  elite:   { tag: '精英', status: '保留', note: '词缀载体，8 种词缀各有预警与解法' },
  armored: { tag: '冲撞/护阵', status: '重做', note: '从纯血厚改为顶盾-破甲窗：顶盾减伤、收盾后 1.6s 易伤 1.35×' },
  poison:  { tag: '区域/远程', status: '重做', note: '从贴脸挂毒改为蓄力吐毒池：落点圈预警、离开毒池；死亡留小毒池' },
  angler:  { tag: '远程/诱捕', status: '重做', note: '淘汰重叠墨水弹；保留诱灯+召唤，诱灯脉冲后灯灭 2s 易伤 1.35×' },
  siphon:  { tag: '区域控制', status: '重做', note: '保留逆流封路；喷发后贝壳敞开 2s 易伤 1.4×，可打断/集火' },
  herald:  { tag: '支援', status: '重做', note: '保留回血/清状态/加速；新增连线护盾 4.5s（受伤 ×0.78），先斩支援' },
};


export const NEW_ELITE_AFFIX_IDS = ['warden', 'bulwark', 'reaver', 'hooker', 'venomer', 'sniper', 'trapper'];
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
  // P24-21 新增 4 个改变站位/优先级的精英词缀
  hooker: {
    name: '拖钩手', hp: 1.2, speed: 0.92, ring: '#ffb27a',
    biomes: ['reef', 'village', 'trench'], role: 'support',
    tip: '拖钩手：中距蓄力后把船强行拽向自己；横切离开钩线，或趁蓄力先集火',
    reward: '斩钩：战利品 22 分 / 5 经验，钩线落空有 1.2s 硬直',
    bounty: { score: 22, xp: 5, heal: 0 },
  },
  venomer: {
    name: '毒雾鳐', hp: 1.1, speed: 0.98, ring: '#9fe86a',
    biomes: ['reef', 'village', 'graveyard'], role: 'charger',
    tip: '毒雾鳐：把毒雾罩在船当前位置；一看到落点圈就立刻驶离，雾里会持续中毒',
    reward: '破鳐：战利品 18 分 / 5 经验，击破后 2 秒周围毒雾散去',
    bounty: { score: 18, xp: 5, heal: 0 },
  },
  sniper: {
    name: '礁矛手', hp: 1.05, speed: 0.9, ring: '#bfe8ff',
    biomes: ['ice', 'graveyard', 'trench'], role: 'support',
    tip: '礁矛手：远处蓄力后射出一根可躲的礁矛；提前侧移，它蓄力时站位固定是输出窗口',
    reward: '折矛：战利品 20 分 / 6 经验，蓄力期间不动且受伤 +15%',
    bounty: { score: 20, xp: 6, heal: 0 },
  },
  trapper: {
    name: '潮笼客', hp: 1.25, speed: 0.82, ring: '#c8a8ff',
    biomes: ['ice', 'graveyard', 'village'], role: 'charger',
    tip: '潮笼客：在船当前位置落下一圈会拖慢并外推的潮笼；别在笼里恋战，优先打掉施术者',
    reward: '拆笼：战利品 24 分 / 5 经验，笼子持续 2.4 秒后自行散开',
    bounty: { score: 24, xp: 5, heal: 0 },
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
  hooker: {
    keepMin: 250, keepMax: 400, charge: 0.85, range: 430, halfAngle: 0.42,
    cd: 4.6, pull: 260, damage: 4, missExpose: 1.2,
  },
  venomer: {
    keepMin: 310, keepMax: 480, charge: 0.9, radius: 130, zoneTime: 2.8,
    cd: 4.9, poisonDps: 2.2, poisonTime: 1.6,
  },
  sniper: {
    keepMin: 350, keepMax: 560, charge: 0.8, len: 540, laneWidth: 24,
    projSpeed: 430, damage: 5, cd: 3.8, exposedMul: 1.15,
  },
  trapper: {
    keepMin: 260, keepMax: 430, charge: 1.0, radius: 108, zoneTime: 2.4,
    cd: 5.2, drag: 5.0, push: 85,
  },
};

export function roleOfKind(kind, affix) {
  if (kind === 'elite') {
    if (affix === 'warden' || affix === 'sniper') return 'support';
    if (affix === 'bulwark' || affix === 'reaver' || affix === 'hooker' || affix === 'venomer' || affix === 'trapper') return 'charger';
    return 'support';
  }
  return ROLE_BY_KIND[kind] || 'chase';
}

export function roleDefOfKind(kind, affix) {
  return ENEMY_ROLES[roleOfKind(kind, affix)] || ENEMY_ROLES.chase;
}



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
  if (f.affix === 'sniper') {
    return (f.sniperCharge || 0) > 0 ? 1.15 : 1;
  }
  if (f.affix === 'hooker') {
    return (f.hookCharge || 0) > 0 ? 0.9 : 1;
  }
  return 1;
}
