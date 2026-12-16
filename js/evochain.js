// 武器 × 进化关系的唯一数据源（B2-15）。
//
// 在此之前，「武器 → 配套被动 → 形态名 / 门槛 / 卡面文案 / 图鉴小传」散落在
// js/game.js、js/levelup.js、js/hud.js、js/menu.js、js/codexdata.js、_sim_harness.html，
// 每处一份手写表，改名或调门槛时容易只改一半。现在只保留这一份：
// 其他模块一律从本文件派生，不再出现第二份进化关系表。
//
// 本文件只描述"关系与展示"，不复制平衡数值：
// 升级门槛从 CONFIG.evolution 现读，卡面文案里的数字用 {占位符} 从 CONFIG.evolution 解析。
//
// ── 字段说明（B2-16 / 验收复验用）────────────────────────────────────
// id                  武器 id，对应 CONFIG.weapons 的键，也是存档 weapons 等级表的键
// instance            局内实例键，对应 player[instance]（舷炮实例叫 cannon，与武器 id 不同）
// weaponLabel         卡面/复盘用的武器短名（CONFIG.weapons[id].name 是图鉴长名，二者用途不同）
// passive             进化所需的配套被动 id（必须是 CONFIG.buildFocus.passives 之一）
// passiveLabel        配套被动短名（同上，用于卡面/复盘）
// name                进化形态名；卡面、图鉴、HUD 演出、结算 ★ 展开共用同一个字符串
// color               HUD 进化演出的形态配色
// needWeaponKey       武器等级门槛在 CONFIG.evolution 里的键（缺省回落 weaponLv）
// needWeaponFallback  该键缺失时的兜底值（与 config.js 的历史默认一致）
// needPassiveKey      被动等级门槛在 CONFIG.evolution 里的键（缺省回落 passiveLv）
// needPassiveFallback 该键缺失时的兜底值
// desc                卡面描述模板；{key} 由 evoDesc() 从 CONFIG.evolution 解析，
//                     模板里禁止写死数字（tools/check_evo_consistency.mjs 会检查）
// synergy             图鉴「状态协同」短句
// lore                图鉴小传
//
// 派生视图（消费者只读这些，不要自己再拼关系）：
//   EVO_BY_WEAPON / EVO_BY_INSTANCE / EVO_BY_NAME / EVO_NAMES / EVO_INSTANCES
//   EVO_PAIRS（武器→配套被动）/ evoNeed() / evoDesc() / evoCardId() / evoIcon() / evoRuleText()
import { CONFIG } from './config.js';

export const EVOLUTIONS = [
  {
    id: 'broadside', instance: 'cannon',
    weaponLabel: '舷炮', passive: 'sail', passiveLabel: '风帆',
    name: '连环炮阵', color: '#ffd98e',
    needWeaponKey: 'broadsideLv', needWeaponFallback: 3,
    needPassiveKey: 'sailLv', needPassiveFallback: 1,
    desc: '每舷扇形 {fan} 连发；炮弹引燃，油污遇火爆燃',
    synergy: '引燃→油污爆燃',
    lore: '两舷炮口连成一片，齐射变成持续的火墙。',
  },
  {
    id: 'lightning', instance: 'lightning',
    weaponLabel: '引雷桅', passive: 'compass', passiveLabel: '罗盘',
    name: '风暴之心', color: '#7fe0ff',
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '多重连锁闪电；湿身目标额外传导',
    synergy: '湿身额外传导',
    lore: '落雷开始自己找目标，电鳗的每一次突进都像在献祭。',
  },
  {
    id: 'lantern', instance: 'lantern',
    weaponLabel: '灯笼', passive: 'net', passiveLabel: '渔网',
    name: '深渊诱灯', color: '#ffb06a',
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '聚怪持续灼烧；灯油点燃油污',
    synergy: '灯油点燃油污',
    lore: '灯域变成一口井，鱼被吸进来，再被烧成荧光。',
  },
  {
    id: 'dolphin', instance: 'dolphin',
    weaponLabel: '海豚', passive: 'school', passiveLabel: '群游',
    name: '鲸群', color: '#7fe8cf',
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '海豚 +{summonCount}，撕咬伤害大增',
    synergy: '召唤物打湿',
    lore: '一头海豚变成一群，整片海面都在替你冲锋。',
  },
  {
    id: 'whirlpool', instance: 'whirlpool',
    weaponLabel: '唤潮螺', passive: 'tide', passiveLabel: '潮汐',
    name: '深渊潮汐', color: '#7fd0c8',
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '漩涡 +{evoWhirlPools}；范围内持续打湿，接雷/冰',
    synergy: '持续打湿',
    lore: '漩涡不再消失，它只是换一个更深的中心。',
  },
  {
    id: 'charge', instance: 'charge',
    weaponLabel: '冲角', passive: 'ram', passiveLabel: '撞角',
    name: '破城冲角', color: '#ffc25e',
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '冲刺更久；重击撞碎冻结目标',
    synergy: '撞碎冻结',
    lore: '冲角把船变成一枚会回头的炮弹。',
  },
  {
    id: 'frost', instance: 'frost',
    weaponLabel: '寒潮', passive: 'tide', passiveLabel: '潮汐',
    name: '深渊寒潮', color: '#bfe8ff',
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '领域扩大；湿身目标更快冻结',
    synergy: '湿→冻结',
    lore: '寒潮冻住的不只是鱼，还有它们扑上来的那口气。',
  },
  {
    id: 'mine', instance: 'mine',
    weaponLabel: '水雷', passive: 'tide', passiveLabel: '潮汐',
    name: '深渊雷区', color: '#ffd27a',
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '爆炸扩大并留油污区；遇火引爆',
    synergy: '留油→遇火引爆',
    lore: '水雷开始连环引爆，船尾拖出一条会炸的路。',
  },
  {
    id: 'beacon', instance: 'beacon',
    weaponLabel: '灯塔', passive: 'compass', passiveLabel: '罗盘',
    name: '焚天灯塔', color: '#ffe1a0',
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '双光束反向旋转，照射更长',
    synergy: '点燃油污',
    lore: '双光束交叉扫过海面，照到的地方只剩焦痕。',
  },
  {
    id: 'ballista', instance: 'ballista',
    weaponLabel: '巨弩', passive: 'keel', passiveLabel: '龙骨',
    name: '鲸骨巨弩', color: '#ffcf8e',
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '{ballistaShots} 连弩；重型弩矢击碎冻结目标',
    synergy: '击碎冻结',
    lore: '三连重弩成扇面展开，硬壳也只是一层纸。',
  },
  {
    id: 'whalesong', instance: 'whalesong',
    weaponLabel: '鲸歌', passive: 'school', passiveLabel: '群游',
    name: '深渊鲸歌', color: '#9fe8ff',
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '双声波；命中打湿鱼群，接雷/冰',
    synergy: '声波打湿',
    lore: '双声波叠在一起，鱼群被推成两半。',
  },
  {
    id: 'tentacle', instance: 'tentacle',
    weaponLabel: '触须', passive: 'school', passiveLabel: '群游',
    name: '深渊触须', color: '#d07aee',
    needWeaponKey: 'weaponLv', needWeaponFallback: 2,
    needPassiveKey: 'passiveLv', needPassiveFallback: 1,
    desc: '触手 +{evoTentacleCount}，抽打伤害大增',
    synergy: '召唤物打湿',
    lore: '幼体长成，触手开始主动把鱼拖向船底。',
  },
];

export const EVO_BY_WEAPON = Object.fromEntries(EVOLUTIONS.map((e) => [e.id, e]));
export const EVO_BY_INSTANCE = Object.fromEntries(EVOLUTIONS.map((e) => [e.instance, e]));
export const EVO_BY_NAME = Object.fromEntries(EVOLUTIONS.map((e) => [e.name, e]));
export const EVO_NAMES = EVOLUTIONS.map((e) => e.name);
export const EVO_INSTANCES = EVOLUTIONS.map((e) => e.instance);
// 武器 → 配套被动（卡池保底、HUD 构筑条高亮都用这一份，不再各写一遍）
export const EVO_PAIRS = Object.fromEntries(EVOLUTIONS.map((e) => [e.id, e.passive]));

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

// 进化卡 id：舷炮沿用历史值 'evolve'，其余 'evolve' + 首字母大写（与旧卡 id 保持一致）
export function evoCardId(entry) {
  if (!entry) return '';
  if (entry.id === 'broadside') return 'evolve';
  return `evolve${entry.id.charAt(0).toUpperCase()}${entry.id.slice(1)}`;
}

// 卡面图标键：assets/icons/evo_<武器 id>.png，12 把武器同一套命名
export function evoIcon(entry) {
  return entry ? `evo_${entry.id}` : '';
}

// 玩法说明里的进化规则一句话：门槛与特例都从表 + CONFIG 生成
export function evoRuleText() {
  const evo = CONFIG.evolution || {};
  const base = `武器 Lv${evo.weaponLv} + 被动 Lv${evo.passiveLv} = 形态质变`;
  const special = EVOLUTIONS.find((e) => e.needWeaponKey !== 'weaponLv' || e.needPassiveKey !== 'passiveLv');
  if (!special) return base;
  const need = evoNeed(special);
  return `${base}；${special.weaponLabel} Lv${need.weapon} + ${special.passiveLabel} Lv${need.passive}`;
}
