// P22-Q06 海图 1:30 时刻（每图 1 个主时刻，时间错开 88–94s；重复机制必须换时序）

export const MAP_MOMENTS = {
  reef: {
    id: 'reefPulse',
    at: 88,
    name: '万珊瑚齐鸣',
    short: '珊瑚齐鸣',
    color: '#ffb0a0',
    rule: '浅滩退潮 9 秒；缺口洋流加力；花园落补给',
    duration: 9,
  },
  ice: {
    id: 'iceSurge',
    at: 90,
    name: '冰峡回潮',
    short: '冰峡回潮',
    color: '#bfeaff',
    rule: '冰盖开裂；冰流加速 8 秒；落补给',
    duration: 8,
  },
  village: {
    id: 'lanternTide',
    at: 92,
    name: '渔火回潮',
    short: '渔火回潮',
    color: '#ffcf8a',
    rule: '浅滩退潮 10 秒；湾口落补给；暖流推船',
    duration: 10,
  },
  graveyard: {
    id: 'wreckShift',
    at: 90,
    name: '沉船翻身',
    short: '沉船翻身',
    color: '#d8c08a',
    rule: '两具残骸挪位成掩体；12 秒内打捞双份',
    duration: 12,
  },
  trench: {
    id: 'trenchBreath',
    at: 94,
    name: '裂谷换气',
    short: '裂谷换气',
    color: '#9fd8ea',
    rule: '吸力倒转 6 秒；落石暂歇 2.5 秒；沟缘落补给',
    duration: 8,
  },
};

export function momentOf(style) {
  return MAP_MOMENTS[style] || MAP_MOMENTS.reef;
}
