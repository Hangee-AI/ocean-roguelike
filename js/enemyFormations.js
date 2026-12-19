// P21-06 编队 2.0：4 种可读编队 + 五张地图各自的敌人配比/招牌组合。
// 新精英 token 直接写进编队列表（warden / bulwark / reaver），生成时映射到 kind='elite' + 对应 affix。
// 编队只在 24/62/98/126s 各尝试一次，受同屏上限约束：不靠堆数量，不打断 3 分钟节奏。
export const FORMATION_TYPES = ['encircle', 'alternating', 'escort', 'charge_ranged'];

export const FORMATION_TIMES = [24, 62, 98, 126];

export const FORMATION_DEFS = {
  encircle: {
    name: '合围编队', color: '#ffb27a',
    tip: '追兵四面压上：别停船，朝缺口切出再回身清',
  },
  alternating: {
    name: '交替编队', color: '#8fd8ff',
    tip: '两翼轮流压上：先处理当前一侧，别被第二波顶住',
  },
  escort: {
    name: '护航编队', color: '#ffe08a',
    tip: '先斩核心/令旗官，护卫失去加成后会散开',
  },
  charge_ranged: {
    name: '冲锋+远程编队', color: '#ff8a6a',
    tip: '横切避开直线冲锋，趁远程蓄力先贴近打断',
  },
};

// kindBoost 只乘在原有 config.fish.kinds[*].w 与 BIOME_FAUNA.mult 之上；
// 原权重为 0 的鱼种仍保持 0（不破坏阶段解锁）。
// signatures 为每图招牌组合；formations 顺序决定 4 个时间点的编队类型。
export const BIOME_COMPOSITIONS = {
  reef: {
    label: '珊瑚礁湖', signature: '鲱鱼环合围',
    kindBoost: { herring: 1.5, poison: 1.35, swift: 0.8, eel: 0.7 },
    formations: ['encircle', 'alternating', 'escort', 'charge_ranged'],
    kindsByFormation: {
      encircle: ['herring', 'common', 'poison', 'herring', 'common', 'herald'],
      alternating: ['herring', 'poison', 'common', 'herring', 'swift', 'poison'],
      escort: ['warden', 'herring', 'poison', 'common', 'herring', 'common'],
      charge_ranged: ['swift', 'eel', 'rammer', 'poison', 'common', 'herring'],
    },
    eliteSignature: { slot: 2, affix: 'warden' },
  },
  ice: {
    label: '冰裂海峡', signature: '梭鱼破冰冲锋',
    kindBoost: { swift: 1.5, rammer: 1.4, armored: 1.25, herring: 0.8 },
    formations: ['alternating', 'encircle', 'charge_ranged', 'escort'],
    kindsByFormation: {
      alternating: ['swift', 'swift', 'armored', 'rammer', 'eel', 'swift'],
      encircle: ['swift', 'common', 'rammer', 'armored', 'herring', 'siphon'],
      charge_ranged: ['reaver', 'rammer', 'swift', 'eel', 'siphon', 'rammer'],
      escort: ['bulwark', 'swift', 'armored', 'swift', 'rammer', 'eel'],
    },
    eliteSignature: { slot: 2, affix: 'reaver' },
  },
  village: {
    label: '渔村浅滩', signature: '河豚电鳗交替',
    kindBoost: { puffer: 1.45, eel: 1.4, poison: 1.25, herring: 1.2 },
    formations: ['encircle', 'alternating', 'escort', 'charge_ranged'],
    kindsByFormation: {
      encircle: ['herring', 'common', 'puffer', 'poison', 'herring', 'siphon'],
      alternating: ['puffer', 'eel', 'puffer', 'eel', 'poison', 'herring'],
      escort: ['warden', 'puffer', 'eel', 'herring', 'common', 'poison'],
      charge_ranged: ['rammer', 'eel', 'puffer', 'swift', 'eel', 'herring'],
    },
    eliteSignature: { slot: 2, affix: 'warden' },
  },
  graveyard: {
    label: '沉船墓场', signature: '铁甲护航鮟鱇',
    kindBoost: { armored: 1.35, angler: 1.45, siphon: 1.2, herring: 0.8 },
    formations: ['alternating', 'charge_ranged', 'escort', 'encircle'],
    kindsByFormation: {
      alternating: ['armored', 'angler', 'siphon', 'armored', 'eel', 'angler'],
      charge_ranged: ['rammer', 'angler', 'armored', 'eel', 'siphon', 'rammer'],
      escort: ['bulwark', 'armored', 'angler', 'siphon', 'eel', 'angler'],
      encircle: ['armored', 'angler', 'eel', 'siphon', 'common', 'herald'],
    },
    eliteSignature: { slot: 2, affix: 'bulwark' },
  },
  trench: {
    label: '深渊裂谷', signature: '裂谷重压合围',
    kindBoost: { puffer: 1.3, eel: 1.35, rammer: 1.3, armored: 1.2, herring: 0.75 },
    formations: ['encircle', 'alternating', 'charge_ranged', 'escort'],
    kindsByFormation: {
      encircle: ['puffer', 'eel', 'rammer', 'armored', 'puffer', 'siphon'],
      alternating: ['eel', 'puffer', 'rammer', 'angler', 'eel', 'siphon'],
      charge_ranged: ['reaver', 'rammer', 'eel', 'puffer', 'rammer', 'eel'],
      escort: ['warden', 'armored', 'puffer', 'eel', 'rammer', 'angler'],
    },
    eliteSignature: { slot: 2, affix: 'reaver' },
  },
};

export function biomeComp(biome) {
  return BIOME_COMPOSITIONS[biome] || BIOME_COMPOSITIONS.reef;
}

export function formationAt(biome, slot) {
  const comp = biomeComp(biome);
  const type = comp.formations[slot % comp.formations.length] || 'encircle';
  return {
    type,
    def: FORMATION_DEFS[type] || FORMATION_DEFS.encircle,
    kinds: (comp.kindsByFormation[type] || []).slice(),
    signature: comp.signature,
    biome: biome || 'reef',
  };
}
