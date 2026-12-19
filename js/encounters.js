// P21-01 v1.1「奇遇」：每局 1–2 次，替换当次升级三选一。
// 每次给 2–3 个后果不同的选择（风险 / 代价 / 未知 / 资源），不是再发两张卡，也不是纯数值。
// 效果由 game._applyEncounter 结算；本文件只放文案与选项标签（单一数据源）。
export const ENCOUNTERS = Object.freeze([
  Object.freeze({
    id: 'wreckCache', name: '沉船暗格', tagline: '礁缝里卡着一只没锁死的铜箱，潮水在退',
    options: Object.freeze([
      Object.freeze({
        id: 'wreckOpen', title: '撬开暗格', tag: '风险', verb: '赌', icon: 'ghost',
        rule: '得 1 件道具，同时惊动 6 条鱼围上来', effect: 'lootAmbush',
      }),
      Object.freeze({
        id: 'wreckPlate', title: '拆铜板', tag: '代价', verb: '修', icon: 'repair',
        rule: '回 25% 船体，但本局潮涌上限 -1', effect: 'healSurgeCost',
      }),
      Object.freeze({
        id: 'wreckMark', title: '记下位置', tag: '资源', verb: '记', icon: 'compass',
        rule: '本局免费重抽 +1，并回 10% 船体', effect: 'rerollHeal',
      }),
    ]),
  }),
  Object.freeze({
    id: 'tideBell', name: '潮钟浮标', tagline: '浮标里传来闷钟声，鱼群在远处打转',
    options: Object.freeze([
      Object.freeze({
        id: 'bellRing', title: '敲钟聚鱼', tag: '未知', verb: '引', icon: 'horn',
        rule: '敲响：12 条鱼绕船现身，清了就是荧光', effect: 'bellSpawn',
      }),
      Object.freeze({
        id: 'bellTake', title: '拆钟带走', tag: '资源', verb: '取', icon: 'mine',
        rule: '拆下铜钟：本局潮涌阈值 -2，更易爆发', effect: 'bellThreshold',
      }),
    ]),
  }),
  Object.freeze({
    id: 'driftBarrel', name: '漂来酒桶', tagline: '一只捆着铁箍的酒桶撞上船舷',
    options: Object.freeze([
      Object.freeze({
        id: 'barrelOpen', title: '劈开酒桶', tag: '未知', verb: '赌', icon: 'ghost',
        rule: '一半得道具，一半船体 -15% 并引来追鱼', effect: 'barrelUnknown',
      }),
      Object.freeze({
        id: 'barrelBurn', title: '点火烧桶', tag: '风险', verb: '烧', icon: 'lantern',
        rule: '烧清船周普通鱼，但会招来 1 只精英', effect: 'burnRingRisk',
      }),
      Object.freeze({
        id: 'barrelPush', title: '推回海里', tag: '资源', verb: '稳', icon: 'sail',
        rule: '不贪：回 12% 船体并护免 1.5 秒', effect: 'healGuard',
      }),
    ]),
  }),
  Object.freeze({
    id: 'fogWhisper', name: '海雾低语', tagline: '雾里有个声音在叫你的船名',
    options: Object.freeze([
      Object.freeze({
        id: 'fogFollow', title: '循声深入', tag: '未知', verb: '探', icon: 'compass',
        rule: '雾里可能是道具，也可能是 15% 船体代价', effect: 'fogUnknown',
      }),
      Object.freeze({
        id: 'fogGuard', title: '守灯不动', tag: '资源', verb: '守', icon: 'repair',
        rule: '守住灯火：护免 2 秒，免费重抽 +1', effect: 'guardReroll',
      }),
    ]),
  }),
]);

// 把奇遇选项转成 levelup 面板可复用的卡面对象（kind='encounter'，独立深色「奇遇」卡）
export function buildEncounterChoices(enc) {
  if (!enc || !Array.isArray(enc.options)) return [];
  return enc.options.map((o) => ({
    id: `enc:${enc.id}:${o.id}`,
    encId: enc.id, optId: o.id,
    kind: 'encounter', encounter: true, effect: o.effect, tag: o.tag,
    title: o.title, verb: o.verb, rule: o.rule, desc: o.rule,
    level: `奇遇 · ${o.tag}`, icon: o.icon, rarity: 'newWeapon',
  }));
}
