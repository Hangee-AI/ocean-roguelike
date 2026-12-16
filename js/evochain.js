// 武器 × 进化关系的唯一数据源（B2-15 建立，P18-D1 扩展为分支进化 + 新内容数据化）。
//
// 在此之前，「武器 → 配套被动 → 形态名 / 门槛 / 卡面文案 / 图鉴小传」散落在
// js/game.js、js/levelup.js、js/hud.js、js/menu.js、js/codexdata.js、_sim_harness.html，
// 每处一份手写表，改名或调门槛时容易只改一半。现在只保留这一份：
// 其他模块一律从本文件派生，不再出现第二份进化关系表；武器卡池文案/数值模板也在这里。
//
// 本文件只描述"关系与展示"，不复制平衡数值：
// 升级门槛从 CONFIG.evolution 现读，卡面文案里的数字用 {占位符} 或 valueKeys 引用现有配置。
//
// ── 字段说明（B2-16 / P18-D1 验收复验用）────────────────────────────
// key                 进化唯一键（旧 12 条 = 武器 id；同一武器的分支进化用独立 key）
// id                  武器 id，对应 CONFIG.weapons 的键，也是存档 weapons 等级表的键
// instance            局内实例键，对应 player[instance]（舷炮实例叫 cannon，与武器 id 不同）
// weaponLabel         卡面/复盘用的武器短名（CONFIG.weapons[id].name 是图鉴长名，二者用途不同）
// passive             进化所需的配套被动 id（必须是 CONFIG.buildFocus.passives 之一）
// passiveLabel        配套被动短名（同上，用于卡面/复盘）
// name                进化形态名；卡面、图鉴、HUD 演出、结算 ★ 展开共用同一个字符串
// rule                一句话规则（玩家看到的"它让我做什么不同的决策"，不写死数字）
// color               HUD 进化演出的形态配色
// needWeaponKey       武器等级门槛在 CONFIG.evolution 里的键（缺省回落 weaponLv）
// needWeaponFallback  该键缺失时的兜底值（与 config.js 的历史默认一致）
// needPassiveKey      被动等级门槛在 CONFIG.evolution 里的键（缺省回落 passiveLv）
// needPassiveFallback 该键缺失时的兜底值
// desc                卡面描述模板；{key} 由 evoDesc() 从 CONFIG.evolution 解析，
//                     模板里禁止写死数字（tools/check_evo_consistency.mjs 会检查）
// acquire             获取方式（默认升级三选一；分支可写成与其他形态互斥的二选一）
// valueKeys           该进化实际读取的数值键（config/status 路径，不复制数值）
// synergy             图鉴「状态协同」短句
// lore                图鉴小传
// groupId             互斥组（缺省 = instance）；同组多条进化只能选一条
// branchOf            分支进化的主形态 key（旧 12 条缺省为 null；分支必须指向同组主形态）
// icon                卡面图标键（缺省：旧条目 evo_<id>，分支 evo_<key>）
//
// 派生视图（消费者只读这些，不要自己再拼关系）：
//   EVO_BY_KEY / EVO_BY_WEAPON（主形态）/ EVOS_BY_WEAPON（同武器全部形态）
//   EVO_BY_INSTANCE（主形态）/ EVOS_BY_INSTANCE / EVO_GROUPS / EVO_BY_NAME
//   EVO_NAMES / EVO_INSTANCES / EVO_PAIRS（主形态武器→被动）
//   evoNeed() / evoDesc() / evoCardId() / evoIcon() / evoRuleText()
//   EVO_TARGETS / evolutionTargets()（进化目标：武器 → 全部可进化形态）
//   evoKey() / evoGroup() / evoEligible() / evolutionCard() / evolutionCardChoices()
//   applyEvolution() / evolvedEntryOf() / evolvedEntriesOf()
//
// 新内容接入（A3/A4）：
//   - 新武器：改 js/config.js 的 weapons，并在 WEAPON_ORDER / CARD_POOL_ORDER / WEAPON_CARDS
//     与 EVOLUTIONS 里补数据；js/game.js 不再需要写新的 if/ch.id 分支。
//   - 分支进化：同一 id/instance 追加一条 EVOLUTIONS，key 用新值，branchOf 指向主形态 key；
//     两条进化自动归入同一互斥组，检查器验证互斥与两条路径都可达。
import { CONFIG } from './config.js';
import { STATUS } from './statusConfig.js';

// ── 武器图鉴文案（原在 js/codexdata.js；移到唯一数据源后由 codexdata 再导出）──────
export const WEAPON_ORDER = [
  'broadside', 'lightning', 'lantern', 'dolphin', 'whirlpool', 'charge',
  'frost', 'mine', 'beacon', 'ballista', 'whalesong', 'tentacle',
];

export const WEAPON_DESC = {
  broadside: '两舷炮口贴着浪线张开，鱼群从哪边过，哪边就犁出一道白浪。',
  lightning: '桅顶先亮一下，雷再落下来；被点名的鱼，连旁边的水一起导电。',
  lantern: '灯不照路，只把饵鱼一层层骗到船边；灯油滴进水里，海面自己烧起来。',
  dolphin: '海豚不认船，只认最近的鱼；你转舵，它们先一步扑上去。',
  whirlpool: '螺号一响，最密的那团鱼底下先塌出一个涡；鱼越挤，涡转得越沉。',
  charge: '船头压低，整条船像一枚离膛的炮弹；撞开的缺口，就是你逃出去的路。',
  frost: '船周的海水先结出一层薄霜，靠上来的鱼越游越慢，最后连扑上来的那口气都冻住。',
  mine: '水雷从船尾滑下去，引信亮着，等追兵自己撞上来；炸开时，连海面都跟着塌一下。',
  beacon: '灯室一转，光柱贴着海面扫过去；照到的鱼先焦，再慢下来。',
  ballista: '船头一沉，重弩贴着浪面钻出去，硬壳在它面前像一层湿纸。',
  whalesong: '一声鲸歌从船底推出去，鱼群像被一只大手抹开；河豚的引信，也在声浪里灭了。',
  tentacle: '幼体趴在船尾，触手先探出去，谁贴得最近，就先挨一鞭。',
};

export const WEAPON_COST = {
  broadside: '它只认两舷，船头船尾是空档；鱼贴上来时，炮口转不过来。',
  lightning: '雷只找最近的，落完要等云再聚；鱼一散，它就劈空。',
  lantern: '河豚、电鳗、鮟鱇不买灯的账；灯域之外，火够不着。',
  dolphin: '只咬最近的，鱼一多就顾此失彼；离船太远，会被浪叫回来。',
  whirlpool: '它先把鱼拧成一团，河豚也一起被拧进来；空放一次，只能等下一阵潮。',
  charge: '冲出去就收不回；撞进鱼堆，也可能撞进河豚的引信。',
  frost: '它冻得死鱼，却杀得慢；只护船周，远处的冷枪它管不着。',
  mine: '雷要上膛，贴脸才炸；只布在船尾，鱼从船头来就白等。',
  beacon: '它只扫一条线，转得慢；光柱背后，是它照不到的盲区。',
  ballista: '只打船头那一条线，转舵就断火；一矢落空，装填白费。',
  whalesong: '它把鱼推开，也把你的炮线推开；伤害不重，救的是命，不是账。',
  tentacle: '手短，只打船边；抽开的鱼，也可能被抽出你的火圈。',
};

// 图鉴长文：描述 + 代价；风帆是历史原因混在武器页的被动，单独保留。
export const WEAPON_LORE = {
  ...Object.fromEntries(WEAPON_ORDER.map((id) => [id, `${WEAPON_DESC[id]} ${WEAPON_COST[id]}`])),
  sail: '帆吃满风，船就轻；轻到能从鱼群的缝里滑过去。',
};

// 三选一窄卡用的短句版：只保留"这件武器做什么"，一行能放完。
// 宽卡与图鉴仍用上面的长句；渲染层按卡片宽度取用，避免长句被切成碎句。
export const WEAPON_LORE_SHORT = {
  broadside: '两舷齐射',
  sail: '顺风提速',
  lightning: '引雷点杀',
  lantern: '诱鱼灼烧',
  dolphin: '海豚补刀',
  whirlpool: '最密处聚怪',
  charge: '突进撞开',
  tentacle: '触手近防',
  frost: '船周减速',
  mine: '船尾布雷',
  beacon: '光柱扫射',
  ballista: '船头破甲',
  whalesong: '推场解引信',
};

// ── 武器/被动升级卡数据（P18-D1：新内容只加数据，不在 game.js 写第二份卡面）──────
// 顺序与旧 game.js 卡池一致（存档种子抽卡顺序依赖它，不要为了美观重排）。
export const CARD_POOL_ORDER = [
  'broadside', 'sail', 'lightning', 'lantern', 'dolphin', 'whirlpool', 'charge',
  'tentacle', 'frost', 'mine', 'beacon', 'ballista', 'whalesong',
  'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'draught',
];

const introText = (id) => `${WEAPON_DESC[id]} ${WEAPON_COST[id]}`;

export const WEAPON_CARDS = {
  broadside: {
    title: '舷侧火炮',
    desc: (lv, w) => `每舷 ${w.shots[lv]} 发 · 伤害 ${w.damage[lv]}`,
  },
  sail: {
    title: '风帆',
    desc: (lv, w) => `极速 +${Math.round(w.speedBonus[lv] * 100)}%`,
  },
  lightning: {
    title: '引雷桅杆', newTitle: '获得 引雷桅杆', newLevel: '新武器',
    desc: (lv, w) => `伤害 ${w.damage[lv]} · 连锁 +${w.extra[lv]}`,
    intro: introText('lightning'),
  },
  lantern: {
    title: '照明灯笼', newTitle: '获得 照明灯笼', newLevel: '新武器',
    desc: (lv, w) => `诱怪半径 ${w.radius[lv]}`,
    intro: introText('lantern'),
  },
  dolphin: {
    title: '海豚伙伴', newTitle: '获得 海豚伙伴', newLevel: '新武器 · 召唤',
    desc: (lv, w) => `海豚 ×${w.count[lv]} · 伤害 ${w.damage[lv]}`,
    intro: introText('dolphin'),
  },
  whirlpool: {
    title: '唤潮螺', newTitle: '获得 唤潮螺', newLevel: '新武器 · 控场',
    desc: (lv, w) => `漩涡 ${w.maxPools[lv]} 个 · 伤害 ${w.damage[lv]}`,
    intro: introText('whirlpool'),
  },
  charge: {
    title: '突进冲角', newTitle: '获得 突进冲角', newLevel: '新武器 · 冲撞',
    desc: (lv, w) => `冲撞伤害 ${w.damage[lv]} · 冷却 ${w.interval[lv]}s`,
    intro: introText('charge'),
  },
  tentacle: {
    title: '章鱼幼体', newTitle: '获得 章鱼幼体', newLevel: '新武器 · 召唤',
    desc: (lv, w) => `触手 ×${w.count[lv]} · 伤害 ${w.damage[lv]}`,
    intro: introText('tentacle'),
  },
  frost: {
    title: '寒潮领域', newTitle: '获得 寒潮领域', newLevel: '新武器 · 风暴',
    desc: (lv, w) => `半径 ${w.radius[lv]} · 伤害 ${w.damage[lv]}`,
    intro: introText('frost'),
  },
  mine: {
    title: '水雷', newTitle: '获得 水雷', newLevel: '新武器 · 控场',
    desc: (lv, w) => `爆炸 ${w.damage[lv]} · 范围 ${w.radius[lv]}`,
    intro: introText('mine'),
  },
  beacon: {
    title: '灯塔光束', newTitle: '获得 灯塔光束', newLevel: '新武器 · 光束',
    desc: (lv, w) => `伤害 ${w.damage[lv]} · 长度 ${w.length[lv]}`,
    intro: introText('beacon'),
  },
  ballista: {
    title: '船首弩', newTitle: '获得 船首弩', newLevel: '新武器 · 直射',
    desc: (lv, w) => `伤害 ${w.damage[lv]} · 穿透 ${w.pierce[lv]}`,
    intro: introText('ballista'),
  },
  whalesong: {
    title: '鲸歌', newTitle: '获得 鲸歌', newLevel: '新武器 · 环击',
    desc: (lv, w) => `伤害 ${w.damage[lv]} · 半径 ${w.radius[lv]}`,
    intro: introText('whalesong'),
  },
  compass: { configTitle: true, configDesc: true },
  ram: { configTitle: true, configDesc: true },
  net: { configTitle: true, configDesc: true },
  school: { configTitle: true, configDesc: true },
  tide: { configTitle: true, configDesc: true },
  keel: { configTitle: true, configDesc: true },
  loader: { configTitle: true, configDesc: true },
  draught: { configTitle: true, configDesc: true },
};

// 生成一张武器/被动升级卡；新内容只扩展 WEAPON_CARDS，不在 game.js 重复写卡面。
export function weaponCard(id, lv, owned, W = CONFIG.weapons) {
  const spec = WEAPON_CARDS[id];
  const w = W && W[id];
  if (!spec || !w || lv >= w.maxLevel) return null;
  const isNew = !owned && !!spec.newTitle;
  return {
    kind: id, id,
    title: spec.configTitle ? w.name : (isNew ? spec.newTitle : spec.title),
    desc: spec.configDesc ? w.desc : (owned ? spec.desc(lv, w) : (spec.intro || spec.desc(lv, w))),
    level: isNew ? (spec.newLevel || '新武器') : `Lv${lv} → Lv${lv + 1}`,
  };
}

export const EVOLUTIONS = [
  {
    key: 'broadside', id: 'broadside', instance: 'cannon',
    weaponLabel: '舷炮', passive: 'sail', passiveLabel: '风帆',
    name: '连环炮阵', color: '#ffd98e',
    rule: '两舷齐射点燃海面，油污遇火连环爆燃',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['fan', 'fanSpread', 'burnDps', 'burnTime', 'burnRadius'],
    needWeaponKey: 'broadsideLv', needWeaponFallback: 3,
    needPassiveKey: 'sailLv', needPassiveFallback: 1,
    desc: '每舷扇形 {fan} 连发；炮弹引燃，油污遇火爆燃',
    synergy: '引燃→油污爆燃',
    lore: '两舷炮口连成一片，齐射变成持续的火墙。',
  },
  {
    key: 'lightning', id: 'lightning', instance: 'lightning',
    weaponLabel: '引雷桅', passive: 'compass', passiveLabel: '罗盘',
    name: '风暴之心', color: '#7fe0ff',
    rule: '多重落雷自动连锁，湿身目标额外传导',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['status.shock.evoChain', 'status.shock.evoRadius'],
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '多重连锁闪电；湿身目标额外传导',
    synergy: '湿身额外传导',
    lore: '落雷开始自己找目标，电鳗的每一次突进都像在献祭。',
  },
  {
    key: 'lantern', id: 'lantern', instance: 'lantern',
    weaponLabel: '灯笼', passive: 'net', passiveLabel: '渔网',
    name: '深渊诱灯', color: '#ffb06a',
    rule: '诱灯把鱼群拖近并持续灼烧，点燃油污',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['status.burn.evoMul'],
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '聚怪持续灼烧；灯油点燃油污',
    synergy: '灯油点燃油污',
    lore: '灯域变成一口井，鱼被吸进来，再被烧成荧光。',
  },
  {
    key: 'dolphin', id: 'dolphin', instance: 'dolphin',
    weaponLabel: '海豚', passive: 'school', passiveLabel: '群游',
    name: '鲸群', color: '#7fe8cf',
    rule: '鲸群数量与撕咬大增，群游召唤物打湿目标',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['summonCount', 'summonDmg'],
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '海豚 +{summonCount}，撕咬伤害大增',
    synergy: '召唤物打湿',
    lore: '一头海豚变成一群，整片海面都在替你冲锋。',
  },
  {
    key: 'whirlpool', id: 'whirlpool', instance: 'whirlpool',
    weaponLabel: '唤潮螺', passive: 'tide', passiveLabel: '潮汐',
    name: '深渊潮汐', color: '#7fd0c8',
    rule: '漩涡变多并把鱼群拉向中心，持续打湿',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['evoWhirlRadius', 'evoWhirlPull', 'evoWhirlPools'],
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '漩涡 +{evoWhirlPools}；范围内持续打湿，接雷/冰',
    synergy: '持续打湿',
    lore: '漩涡不再消失，它只是换一个更深的中心。',
  },
  {
    key: 'charge', id: 'charge', instance: 'charge',
    weaponLabel: '冲角', passive: 'ram', passiveLabel: '撞角',
    name: '破城冲角', color: '#ffc25e',
    rule: '冲刺更久更重，撞碎冻结目标开路',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['evoChargeDmg', 'evoChargeTime'],
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '冲刺更久；重击撞碎冻结目标',
    synergy: '撞碎冻结',
    lore: '冲角把船变成一枚会回头的炮弹。',
  },
  {
    key: 'frost', id: 'frost', instance: 'frost',
    weaponLabel: '寒潮', passive: 'tide', passiveLabel: '潮汐',
    name: '深渊寒潮', color: '#bfe8ff',
    rule: '寒潮领域扩大，湿身目标更快冻结并获得护体',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['evoFrostRadius', 'evoFrostDmg', 'weapons.frost.guardEvo', 'status.chill.evoRate'],
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '领域扩大；湿身目标更快冻结',
    synergy: '湿→冻结',
    lore: '寒潮冻住的不只是鱼，还有它们扑上来的那口气。',
  },
  {
    key: 'mine', id: 'mine', instance: 'mine',
    weaponLabel: '水雷', passive: 'tide', passiveLabel: '潮汐',
    name: '深渊雷区', color: '#ffd27a',
    rule: '爆炸范围扩大并留油污区，相邻水雷连环引爆',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['evoMineRadius', 'status.oil.evoPoolR', 'status.oil.evoPoolTime'],
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '爆炸扩大并留油污区；遇火引爆',
    synergy: '留油→遇火引爆',
    lore: '水雷开始连环引爆，船尾拖出一条会炸的路。',
  },
  {
    key: 'beacon', id: 'beacon', instance: 'beacon',
    weaponLabel: '灯塔', passive: 'compass', passiveLabel: '罗盘',
    name: '焚天灯塔', color: '#ffe1a0',
    rule: '双光束反向旋转，照射更长并点燃油污',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['evoBeaconLength'],
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '双光束反向旋转，照射更长',
    synergy: '点燃油污',
    lore: '双光束交叉扫过海面，照到的地方只剩焦痕。',
  },
  {
    key: 'ballista', id: 'ballista', instance: 'ballista',
    weaponLabel: '巨弩', passive: 'keel', passiveLabel: '龙骨',
    name: '鲸骨巨弩', color: '#ffcf8e',
    rule: '弩矢扇形多发，重弩击碎冻结目标',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['evoBallistaCount'],
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '{ballistaShots} 连弩；重型弩矢击碎冻结目标',
    synergy: '击碎冻结',
    lore: '三连重弩成扇面展开，硬壳也只是一层纸。',
  },
  {
    key: 'whalesong', id: 'whalesong', instance: 'whalesong',
    weaponLabel: '鲸歌', passive: 'school', passiveLabel: '群游',
    name: '深渊鲸歌', color: '#9fe8ff',
    rule: '双声波扩散，打湿鱼群并吹散包围',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['evoWhaleRadius'],
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '双声波；命中打湿鱼群，接雷/冰',
    synergy: '声波打湿',
    lore: '双声波叠在一起，鱼群被推成两半。',
  },
  {
    key: 'tentacle', id: 'tentacle', instance: 'tentacle',
    weaponLabel: '触须', passive: 'school', passiveLabel: '群游',
    name: '深渊触须', color: '#d07aee',
    rule: '触手数量与抽打大增，近身抽开鱼群并打湿',
    acquire: '升级三选一 · 武器与配套被动达标后出现',
    valueKeys: ['evoTentacleCount', 'evoTentacleDmg'],
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '触手 +{evoTentacleCount}，抽打伤害大增',
    synergy: '召唤物打湿',
    lore: '幼体长成，触手开始主动把鱼拖向船底。',
  },
];

export const evoKey = (entry) => (entry ? (entry.key || entry.id) : '');
export const evoGroup = (entry) => (entry ? (entry.groupId || entry.instance) : '');

const groupBy = (keyOf) => {
  const out = {};
  for (const e of EVOLUTIONS) {
    const k = keyOf(e);
    if (!k) continue;
    if (!out[k]) out[k] = [];
    out[k].push(e);
  }
  return out;
};

export const EVOS_BY_WEAPON = groupBy((e) => e.id);
export const EVOS_BY_INSTANCE = groupBy((e) => e.instance);
export const EVO_GROUPS = groupBy((e) => evoGroup(e));
const primaryOf = (list) => (list || []).find((e) => !e.branchOf) || (list || [])[0] || null;

export const EVO_BY_KEY = Object.fromEntries(EVOLUTIONS.map((e) => [evoKey(e), e]));
export const EVO_BY_WEAPON = Object.fromEntries(Object.entries(EVOS_BY_WEAPON).map(([k, list]) => [k, primaryOf(list)]));
// 进化目标：武器 id → 该武器全部可进化形态（主形态 + 分支；A3/A4 新内容由表自动给出）
export const EVO_TARGETS = EVOS_BY_WEAPON;
export function evolutionTargets(weaponId) {
  return EVOS_BY_WEAPON[weaponId] || [];
}
export const EVO_BY_INSTANCE = Object.fromEntries(Object.entries(EVOS_BY_INSTANCE).map(([k, list]) => [k, primaryOf(list)]));
export const EVO_BY_NAME = Object.fromEntries(EVOLUTIONS.map((e) => [e.name, e]));
export const EVO_NAMES = EVOLUTIONS.map((e) => e.name);
// 局内实例键去重（分支共享同一把武器实例；HUD EVO_STATES 只遍历实例）
export const EVO_INSTANCES = [...new Set(EVOLUTIONS.map((e) => e.instance))];
// 武器 → 主形态配套被动（卡池保底/构建条兼容；分支配套被动由 game 直接遍历 EVOLUTIONS）
export const EVO_PAIRS = Object.fromEntries(EVOLUTIONS.filter((e) => !e.branchOf).map((e) => [e.id, e.passive]));

// 卡面描述可用的占位符：CONFIG.evolution 全部数值 + 由进化机制推导出的派生值。
// 派生值只做展示换算，不改机制：鲸骨巨弩进化后每轮发射 evoBallistaCount 支弩矢。
export const EVO_DESC_VARS = {
  ...CONFIG.evolution,
  ballistaShots: (CONFIG.evolution.evoBallistaCount || 0),
};

// 进化门槛：只认表里的键，缺键才回落兜底值（舷炮是 broadsideLv/sailLv，其余 weaponLv/passiveLv）
export function evoNeed(entry) {
  if (!entry) return { weapon: 0, passive: 0 };
  const evo = CONFIG.evolution || {};
  const w = evo[entry.needWeaponKey];
  const p = evo[entry.needPassiveKey];
  return {
    weapon: Number.isFinite(w) ? w : entry.needWeaponFallback,
    passive: Number.isFinite(p) ? p : entry.needPassiveFallback,
  };
}

// 卡面描述：模板里的 {key} 一律从 EVO_DESC_VARS 现取，数值改 config 不会留下旧数字。
// 未解析的占位符原样保留，交给一致性检查报错，而不是静默显示 "{fan}"。
export function evoDesc(entry) {
  if (!entry) return '';
  return String(entry.desc || '').replace(/\{(\w+)\}/g, (raw, key) => {
    const v = EVO_DESC_VARS[key];
    return v === undefined ? raw : String(v);
  });
}

// 进化卡 id：主形态沿用历史值（舷炮 'evolve'，其余 'evolve' + 首字母大写），
// 分支进化用独立 key 派生唯一卡 id，避免同武器两条进化互相覆盖。
export function evoCardId(entry) {
  if (!entry) return '';
  const k = evoKey(entry);
  if (k === 'broadside') return 'evolve';
  return `evolve${k.charAt(0).toUpperCase()}${k.slice(1)}`;
}

// 卡面图标键：旧 12 条仍是 assets/icons/evo_<武器 id>.png；分支可用 icon 指定或 evo_<key>。
export function evoIcon(entry) {
  if (!entry) return '';
  if (entry.icon) return entry.icon;
  return evoKey(entry) === entry.id ? `evo_${entry.id}` : `evo_${evoKey(entry)}`;
}

// 玩法说明里的进化规则一句话：门槛与特例都从表 + CONFIG 生成
export function evoRuleText() {
  const evo = CONFIG.evolution || {};
  const base = `武器 Lv${evo.weaponLv} + 被动 Lv${evo.passiveLv} = 形态质变`;
  const specials = [];
  const seen = new Set();
  for (const e of EVOLUTIONS) {
    if (e.needWeaponKey === 'weaponLv' && e.needPassiveKey === 'passiveLv') continue;
    const need = evoNeed(e);
    const label = `${e.weaponLabel} Lv${need.weapon} + ${e.passiveLabel} Lv${need.passive}`;
    const sig = `${e.id}|${e.passive}|${need.weapon}|${need.passive}|${label}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    specials.push(label);
  }
  const branches = Object.values(EVO_GROUPS).filter((list) => list.length > 1);
  const branchNote = branches.length ? `；分支进化同武器互斥（${branches.length} 组二选一）` : '';
  return `${base}${specials.length ? `；${specials.join('；')}` : ''}${branchNote}`;
}

// ── 运行时分支互斥/可达性 helper（game / 检查器 / 回归共用同一套逻辑）────────────
// 玩家已选中的进化条目：新档写 inst.evoKey；旧档只有 evolved=true → 回落主形态（兼容旧档）。
export function evolvedEntryOf(instance, inst) {
  if (!inst || !inst.evolved) return null;
  if (inst.evoKey && EVO_BY_KEY[inst.evoKey]) return EVO_BY_KEY[inst.evoKey];
  const list = EVOS_BY_INSTANCE[instance] || [];
  return primaryOf(list);
}

export function evolvedEntriesOf(player) {
  const out = [];
  if (!player) return out;
  for (const instance of Object.keys(EVOS_BY_INSTANCE)) {
    const entry = evolvedEntryOf(instance, player[instance]);
    if (entry) out.push(entry);
  }
  return out;
}

export function evoEligible(entry, player, w) {
  if (!entry || !player || !w) return false;
  const inst = player[entry.instance];
  if (!inst || inst.evolved) return false; // 同组任一形态已选，其余分支永久互斥
  const need = evoNeed(entry);
  return (w[entry.id] | 0) >= need.weapon && (w[entry.passive] | 0) >= need.passive;
}

// 生成进化卡数据（卡面关系/门槛/文案全部来自本表）
export function evolutionCard(entry) {
  return {
    kind: evoKey(entry), id: evoCardId(entry), evolve: true, icon: evoIcon(entry),
    title: `进化 · ${entry.name}`,
    desc: evoDesc(entry),
    rule: entry.rule || '',
    level: '形态质变',
  };
}

export function evolutionCardChoices(player, w, entries = EVOLUTIONS) {
  const out = [];
  for (const entry of entries) if (evoEligible(entry, player, w)) out.push(evolutionCard(entry));
  return out;
}

// 应用一次进化：先占用互斥组（evolved + evoKey），再调用武器实例的 evolve(entry) 钩子。
// 分支机制由各武器类按 entry.key / 实例 evoKey 实现，game.js 不写分支特判。
export function applyEvolution(player, entry) {
  if (!player || !entry) return null;
  const inst = player[entry.instance];
  if (!inst || inst.evolved) return null;
  inst.evolved = true;
  inst.evoKey = evoKey(entry);
  if (typeof inst.evolve === 'function') inst.evolve(entry);
  return inst;
}
