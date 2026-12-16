// 大世界静态表：五区、三类线索、图纸与剧情节点。
// 只放数据与文案，不读写存档、不碰局内玩法；改这里的一个常量即可切换策略。
// 方案：docs/大世界探索与三模式方案.md §2 / §3 / §8.2
//
// 剧情链（2026-12 五区收束）：
//   珊瑚礁湖 → 冰裂海峡 → 沉船墓场 → 深渊裂谷 → 渔村浅滩
// 前四区首通各留下一条指向下一区的线索；渔村浅滩首通即是结局。

// ── 四个待拍板项的保守默认值（后续改这里即可） ──
export const WORLD = {
  version: 2,
  key: 'nuchaogufan_world_v1',
  // 1) 剧情模式只高亮推荐顺序，不强制锁定；改为 true 即开启顺序锁
  storyForceOrder: false,
  storyHighlight: true,
  // 2) 快速模式跳过地图、不给图纸，只按比例给遗物
  quickRelicRate: 0.6,
  // 3) PvP 1.0 暂不上线（D5 已列 BLOCKED）；联机地址未注入时主菜单入口置灰，不发起任何网络连接
  pvpEnabled: false,
  // 4) 材料不进钱包，结算折算成区域测绘度 0~3
  materialToSurvey: true,
  surveyMax: 3,
  // 线索保底：首通一次补齐线索；若旧档/异常仍缺，连续 2 次返航没推进则第 3 次直接补齐。
  cluePity: 2,
  // 防刷经济（§3.4）：首通 100%；重复按 clears 递减；每区每天前 3 局按比例，之后固定 30%
  repeatRelicRates: [1, 0.6, 0.3],
  dailySoftCap: 3,
  dailyCapRate: 0.3,
  failRelicRate: 0.5,
};

// 单局遗物结算倍率（纯函数，便于取证）：
// clears = 本局结算前的通关次数；dailyRuns = 本局结算前该区域今天的局数。
// 首通始终 100%（不因当天失败次数被软上限惩罚）；重复通关取“递减倍率”和“每日上限”的较小值。
export function worldRelicRate({ win, clears = 0, dailyRuns = 0 } = {}) {
  if (!win) return WORLD.failRelicRate;
  const n = Math.max(0, clears | 0);
  if (n <= 0) return 1;
  const decay = WORLD.repeatRelicRates[Math.min(n, WORLD.repeatRelicRates.length - 1)];
  const capped = (dailyRuns | 0) >= WORLD.dailySoftCap ? Math.min(decay, WORLD.dailyCapRate) : decay;
  return capped;
}

// 剧情链顺序，也是海图上的航线顺序。渔村浅滩是终点，不是出生港。
export const REGION_ORDER = ['lagoon', 'strait', 'abyss', 'vortex', 'isles'];

// 世界逻辑尺寸 4096 × 2560；x/y 为区域锚点（相对位置沿用可点原型的构图）
export const WORLD_SIZE = { w: 4096, h: 2560 };

export const REGIONS = {
  lagoon: {
    id: 'lagoon',
    name: '珊瑚礁湖',
    glyph: '礁',
    styleId: 'lagoon',
    danger: 2,
    x: 758, y: 858, radius: 460,
    boss: '珊瑚礁母',
    bossId: 'reef',
    desc: '环形礁石把中央宝箱区围住，只留一个缺口。缺口有单向洋流，进出都要算好浪。',
    quote: '礁湖的缺口重新合拢，你带着珊瑚碎屑驶出了环礁。',
    mods: ['单缺口', '单向洋流'],
    relics: [26, 34], bossRelics: 32,
    blueprint: {
      id: 'weapon_reefspike', kind: 'weapon', name: '武器「礁刺」',
      effect: '开局自带「船首弩」：穿透重弩，打硬壳与铁甲更狠',
      short: '开局自带穿透船首弩',
      perk: { weapon: 'ballista', level: 1 },
    },
    bossReward: '遗物「珊瑚舵」',
    next: 'strait',
  },
  strait: {
    id: 'strait',
    name: '冰裂海峡',
    glyph: '冰',
    styleId: 'strait',
    danger: 3,
    x: 2765, y: 627, radius: 420,
    boss: '冰海巨鲸',
    bossId: 'ice',
    desc: '浮冰在海峡里缓慢漂移，薄冰撞碎后会开出一条新水道。冷流让船变得迟钝，也让退路随时改道。',
    quote: '浮冰在你身后合拢，海峡把最后一阵冷风让给了你。',
    mods: ['浮冰漂移', '薄冰可撞碎'],
    relics: [32, 40], bossRelics: 38,
    blueprint: {
      id: 'ship_icebreaker', kind: 'ship', name: '船型「破冰号」',
      shipId: 'ship_icebreaker',
      effect: '冲刺沿途撞开鱼群并冻缓：解锁后在船型页设为在用才生效',
      short: '冲刺撞开鱼群',
      perk: {},
    },
    bossReward: '武器「碎冰叉」',
    next: 'abyss',
  },
  abyss: {
    id: 'abyss',
    name: '沉船墓场',
    glyph: '墓',
    styleId: 'abyss',
    danger: 4,
    x: 3379, y: 1498, radius: 430,
    boss: '沉船缝合怪',
    bossId: 'graveyard',
    desc: '墨绿色的浑水、密集的断板与残骸。残骸能挡炮弹，也能打捞；代价是视线很差。',
    quote: '残骸重新沉底，你把墓场的寂静留在了身后。',
    mods: ['残骸挡弹', '打捞点更多'],
    relics: [38, 46], bossRelics: 44,
    blueprint: {
      id: 'relic_sewnsail', kind: 'passive', name: '遗物「缝合帆」',
      effect: '开局船体上限 +12%：在裂谷的落石与吸力里多扛一轮',
      short: '船体上限 +12%',
      perk: { hull: 0.12 },
    },
    bossReward: '船坞工位「墓场罗盘」',
    next: 'vortex',
  },
  vortex: {
    id: 'vortex',
    name: '深渊裂谷',
    glyph: '渊',
    styleId: 'vortex',
    danger: 5,
    x: 2273, y: 2163, radius: 400,
    boss: '裂谷之喉',
    bossId: 'trench',
    desc: '同心断崖一圈圈沉向沟底，中心漩涡吸船，沟缘不断落石。这里没有安全的直线。',
    quote: '裂谷空手而归，你从沟缘爬回了有光的海面。',
    mods: ['向心吸力', '沟缘落石'],
    relics: [46, 56], bossRelics: 52,
    blueprint: {
      id: 'weapon_trenchanchor', kind: 'weapon', name: '武器「裂谷螺」',
      effect: '开局自带「唤潮螺」：持续打湿并聚怪，归途的浅滩鱼群更密集',
      short: '开局自带唤潮螺',
      perk: { weapon: 'whirlpool', level: 1 },
    },
    bossReward: '结局章节',
    next: 'isles',
  },
  isles: {
    id: 'isles',
    name: '渔村浅滩',
    glyph: '渔',
    styleId: 'isles',
    danger: 5,
    x: 1167, y: 1600, radius: 460,
    boss: '焚村海妖',
    bossId: 'village',
    desc: '航线绕回原点：你出生的渔村正在烧。高脚屋、渔网和浅滩都成了火场，焚村海妖在灰里等你。',
    quote: '渔村的火停在岸线，你带着灰烬与补给驶入晨雾。',
    mods: ['渔屋点燃换补给', '鱼群沿岸聚集'],
    relics: [20, 28], bossRelics: 26,
    blueprint: {
      id: 'ship_fisher', kind: 'ship', name: '船型「渔火号」',
      // 船型规则只跟随"设为在用"的船，不做解锁即全局生效。
      shipId: 'ship_fisher',
      effect: '行驶时船尾留下渔火，追兵穿过会被点燃：解锁后在船型页设为在用才生效',
      short: '船尾渔火点燃追兵',
      perk: {},
    },
    bossReward: '结局 · 航线尽头',
    next: null,
  },
};

// 三类线索：只指向区域，不直接给奖励；坐标是区域锚点附近的「大概位置」。
// 五区各对应一条线索：礁湖（初始残图）、海峡（传闻）、墓场（碎片）、
// 裂谷（灯塔）、渔村（归途灯塔）。
export const CLUES = {
  frag_lagoon: {
    id: 'frag_lagoon', type: 'fragment', typeName: '藏宝图碎片',
    title: '礁湖的旧图角', source: '渔村 · 旧图角', leads: 'lagoon', total: 1,
    hint: '已拼合 · 第一段航线', dropFrom: null,
    text: '鱼铺的旧账本里夹着一角湿透的海图，上面画着环形礁石和一个正在合拢的缺口。',
    dx: -150, dy: 110,
  },
  rumor_strait: {
    id: 'rumor_strait', type: 'rumor', typeName: '传闻',
    title: '冰缝里的歌声', source: '酒馆 · 老渔夫', leads: 'strait', total: 1,
    hint: '方向：东北方 · 冰水', dropFrom: 'lagoon',
    text: '老渔夫说，东北方的冰缝里有人在唱歌，船靠近时歌声会停。他说那声音不是鱼。',
    dx: -180, dy: 120,
  },
  frag_abyss: {
    id: 'frag_abyss', type: 'fragment', typeName: '藏宝图碎片',
    title: '墓场的打捞图', source: '沉船残骸 · 残图', leads: 'abyss', total: 3,
    hint: '残图 3 片 · 首通一次拼齐', dropFrom: 'strait',
    text: '三片被海水泡软的图角，拼起来是一处断板密布的浑水区。冰缝里冻在一起的最后两角，被你一次撬了出来。',
    dx: -160, dy: -120,
  },
  light_vortex: {
    id: 'light_vortex', type: 'lighthouse', typeName: '灯塔',
    title: '灯塔残光', source: '废弃灯塔 · 光束', leads: 'vortex', total: 1,
    hint: '方向：南方 · 断崖', dropFrom: 'abyss',
    text: '灯塔每 12 秒扫过一次海面，光柱的尽头是下沉的断崖。校准它，就能标出那条航线。',
    dx: -150, dy: -150,
  },
  light_isles: {
    id: 'light_isles', type: 'lighthouse', typeName: '灯塔',
    title: '港口的灯', source: '深蓝灯塔 · 反向光束', leads: 'isles', total: 1,
    hint: '方向：西南 · 归途', dropFrom: 'vortex',
    text: '追了一路的灯塔突然转向：光束穿过整张海图，落回你出发的渔村。那里还有一盏灯没熄。',
    dx: -170, dy: 150,
  },
};

export const BLUEPRINT_IDS = [
  'weapon_reefspike', 'ship_icebreaker', 'relic_sewnsail',
  'weapon_trenchanchor', 'ship_fisher',
];

export const CLUE_ORDER = [
  'frag_lagoon', 'rumor_strait', 'frag_abyss', 'light_vortex', 'light_isles',
];

// 剧情节点：世界层只负责「读没读过」，具体在哪触发由 worldgame 决定。
// 五区各一张引子 + 一张收束；渔村浅滩的收束同时是结局节点。
export const STORY = {
  lagoon_intro: {
    id: 'lagoon_intro', region: 'lagoon', kind: 'intro',
    title: '引子 · 环礁在合拢',
    lines: [
      '珊瑚礁湖的缺口正在收窄。退潮时，环礁深处传来像心跳一样的闷响。',
      '老渔民把一截活珊瑚塞给你：趁缺口还在，进去采一株回来。潮水只给三分钟。',
    ],
    footer: '启航',
  },
  lagoon_clear: {
    id: 'lagoon_clear', region: 'lagoon', kind: 'clear',
    title: '线索 · 冰缝里的歌声',
    lines: [
      '你带着活珊瑚冲出缺口。礁湖在身后合拢，海面安静得反常。',
      '回港时，老渔夫盯着船头的珊瑚碎屑压低声音：东北方的冰缝里有人在唱歌，船一靠近，歌声就停。',
      '他说那声音不是鱼。海图上，冰裂海峡的雾散开了一角。',
    ],
    footer: '记下线索',
  },
  strait_intro: {
    id: 'strait_intro', region: 'strait', kind: 'intro',
    title: '引子 · 冷流改道',
    lines: [
      '冰裂海峡的浮冰比传闻里更密。冷流把船推得发钝，薄冰一撞就碎，碎冰又会割船。',
      '你必须在浮冰合拢前撞开一条新水道；否则退路会先一步消失。',
    ],
    footer: '启航',
  },
  strait_clear: {
    id: 'strait_clear', region: 'strait', kind: 'clear',
    title: '线索 · 墓场的打捞图',
    lines: [
      '你从冰缝里挤了出来。浮冰在身后合拢，海峡把最后一阵冷风让给了你。',
      '一块冻在鲸骨上的残图从冰里翻上来，缺了两角。图上是一片断板密布的浑水。',
      '剩下的两角还冻在冰缝里；你把三片残图按在甲板上，拼出了整片墓场。',
    ],
    footer: '收起残图',
  },
  abyss_intro: {
    id: 'abyss_intro', region: 'abyss', kind: 'intro',
    title: '引子 · 浑水下的船队',
    lines: [
      '沉船墓场的浑水能见度不足一船身。断板与残骸挡炮弹，也挡视线；打捞点比别处多。',
      '你在断板间认出几艘旧船：它们不是沉在这里的，是被缝在这里的。墓场中央，有个东西在拖动残骸。',
    ],
    footer: '启航',
  },
  abyss_clear: {
    id: 'abyss_clear', region: 'abyss', kind: 'clear',
    title: '线索 · 灯塔残光',
    lines: [
      '缝合怪散开，残骸重新沉底。你在它拖来的船骸里翻到一枚灯塔透镜。',
      '透镜还亮着，光每隔十二秒扫过海面；光柱尽头不是岸，是南方的断崖。',
      '海图上，深渊裂谷的雾被那束光烧开了一道口子。',
    ],
    footer: '记下光束',
  },
  vortex_intro: {
    id: 'vortex_intro', region: 'vortex', kind: 'intro',
    title: '引子 · 沟底的呼吸',
    lines: [
      '深渊裂谷一圈圈沉向沟底，吸力把船往中心拖，沟缘不断落石。这里没有安全的直线。',
      '你把船贴住沟缘，听见沟底有规律的吸气声——像有什么东西，在等你把最后一张图送下来。',
    ],
    footer: '启航',
  },
  vortex_clear: {
    id: 'vortex_clear', region: 'vortex', kind: 'clear',
    title: '线索 · 港口的灯',
    lines: [
      '裂谷之喉合上，你从沟缘爬回有光的海面。',
      '那盏灯塔突然转了向：光柱不再指向新海域，而是穿过整张海图，落回你出发的渔村。',
      '你终于明白，追了一路的灯，一直是村口那盏。海图最后一角雾散开——渔村浅滩。',
    ],
    footer: '转向归途',
  },
  isles_intro: {
    id: 'isles_intro', region: 'isles', kind: 'intro',
    title: '引子 · 回到烧过的岸',
    lines: [
      '航线绕回原点。你出发的渔村正在烧：高脚屋一间间塌进浅滩，渔网挂着火星。',
      '焚村海妖在灰里等你。它不是新的敌人——它是这趟航线上，所有没被带回去的人留下的火。',
    ],
    footer: '归航',
  },
  isles_clear: {
    id: 'isles_clear', region: 'isles', kind: 'clear', ending: true,
    title: '结局 · 航线的尽头',
    lines: [
      '焚村海妖沉回灰里。你把五张图铺在湿透的甲板上，拼成一张完整的海图：珊瑚礁湖、冰裂海峡、沉船墓场、深渊裂谷，最后都连回渔村浅滩。',
      '这趟航线的尽头不是宝藏，是你出发的地方；追了一路的灯，是村里一直没熄的那盏。',
      '你点起新火，把航图钉回酒馆的墙。从今往后，五片海都向你开着——自由探索已解锁；船型「渔火号」已在船型页解锁，设为在用后，船尾会拖出点燃追兵的渔火。',
    ],
    footer: '收束航线',
  },
};

export const STORY_ORDER = [
  'lagoon_intro', 'lagoon_clear',
  'strait_intro', 'strait_clear',
  'abyss_intro', 'abyss_clear',
  'vortex_intro', 'vortex_clear',
  'isles_intro', 'isles_clear',
];

// 区域状态文案（地图节点只留「状态词」，其余进右侧详情）
export const STATE_TEXT = {
  unknown: { name: '未定位', short: '迷雾' },
  located: { name: '已定位', short: '可启航' },
  surveyed: { name: '已测绘', short: '可反复启航' },
};

export function regionOf(id) { return REGIONS[id] || null; }
export function clueOf(id) { return CLUES[id] || null; }
export function clueForRegion(id) {
  for (const key of CLUE_ORDER) if (CLUES[key].leads === id) return CLUES[key];
  return null;
}

export function storyOf(id) { return STORY[id] || null; }
export function storyForRegion(id, kind = 'intro') {
  for (const key of STORY_ORDER) {
    const s = STORY[key];
    if (s.region === id && s.kind === kind) return s;
  }
  return null;
}
export function regionForBlueprint(id) {
  for (const key of REGION_ORDER) {
    const r = REGIONS[key];
    if (r.blueprint && r.blueprint.id === id) return r;
  }
  return null;
}
