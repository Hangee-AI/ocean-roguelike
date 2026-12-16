// 敌人海域倾向 + 外观元数据（纯表现与刷新分布，不改 config.js 的任何平衡数值）
// 五套地图模板对应五种海域：珊瑚礁湖 / 冰裂海峡 / 渔村浅滩 / 沉船墓场 / 深渊裂谷。
// mult 只乘在 config.fish.kinds[id].w 上：原权重为 0 的鱼种仍然不会在该阶段出现。
// 2026-12-11 按 81 种子 648（324 局/臂，无道具）回调三种重鱼海域：
// 冰裂海峡 5.0% / 深渊裂谷 7.1% / 沉船墓场 16.7% 对 珊瑚礁湖 72.2%，差在"轻鱼:重鱼"权重比
// （冰 1.2:6.1、墓场 1.0:5.6、裂谷 0.7:6.1，礁湖 4.1:1.65）。这里只压重鱼/抬轻鱼，
// 保留各海域的鱼种倾向与阶段解锁（权重为 0 的鱼种仍不出现），不动 config 的任何单鱼数值。
export const BIOME_FAUNA = {
  reef: {
    label: '珊瑚礁湖',
    mult: { common: 1.5, herring: 2.6, poison: 1.5, puffer: 1.4, swift: 0.7, armored: 0.5, eel: 0.25, angler: 0.2, elite: 0.7, rammer: 0.6, siphon: 1.1, herald: 0.9 },
  },
  ice: {
    label: '冰裂海峡',
    mult: { common: 1.1, herring: 1.0, poison: 0.3, puffer: 0.35, swift: 1.6, armored: 1.4, eel: 1.0, angler: 0.5, elite: 1.0, rammer: 1.2, siphon: 0.7, herald: 0.8 },
  },
  village: {
    label: '渔村浅滩',
    mult: { common: 1.5, herring: 1.7, poison: 1.4, puffer: 1.3, swift: 1.0, armored: 0.8, eel: 0.5, angler: 0.5, elite: 0.8, rammer: 0.9, siphon: 1.3, herald: 1.0 },
  },
  graveyard: {
    label: '沉船墓场',
    mult: { common: 1.1, herring: 0.9, poison: 0.8, puffer: 0.7, swift: 0.8, armored: 1.0, eel: 1.1, angler: 1.2, elite: 1.4, rammer: 1.1, siphon: 0.9, herald: 1.2 },
  },
  trench: {
    label: '深渊裂谷',
    mult: { common: 1.0, herring: 0.8, poison: 0.8, puffer: 1.3, swift: 0.8, armored: 1.1, eel: 1.1, angler: 1.1, elite: 1.4, rammer: 1.1, siphon: 1.2, herald: 0.8 },
  },
};

// 每种鱼的“远看识别包”：体量倍率、精灵横向跨度、识别色、游动姿态。
// span 是精灵宽度相对碰撞半径的倍数；scale 只放大绘制，不改变碰撞与伤害。
export const KIND_LOOK = {
  common:  { art: 'fishCommon',  scale: 1.00, span: 4.4, accent: '#8FD8C8', pose: 'flex' },
  swift:   { art: 'fishBarracuda', scale: 1.08, span: 7.8, accent: '#A8D8E0', pose: 'straight' },
  armored: { art: 'fishArmored', scale: 1.00, span: 5.2, accent: '#E8C27A', pose: 'heavy' },
  poison:  { art: 'fishPoison',  scale: 1.00, span: 5.2, accent: '#B8D47A', pose: 'bob' },
  puffer:  { art: 'fishPuffer',  scale: 1.10, span: 4.2, accent: '#E89A5C', pose: 'float' },
  eel:     { art: 'fishEel',     scale: 1.00, span: 7.4, accent: '#9FD8F0', pose: 'serpent' },
  angler:  { art: 'fishAngler',  scale: 1.10, span: 5.6, accent: '#F2C272', pose: 'drift' },
  herring: { art: 'fishHerring', scale: 1.00, span: 5.2, accent: '#D8E6E2', pose: 'dart' },
  elite:   { art: 'fishElite',   scale: 1.08, span: 5.0, accent: '#F2D28A', pose: 'heavy' },
  // P18-B4 三类新敌人：局内走独立矢量形态（不借用旧贴图，避免换皮观感）
  rammer:  { scale: 1.12, span: 4.6, accent: '#ffb07a', pose: 'straight' },
  siphon:  { scale: 1.05, span: 3.8, accent: '#9fe8ff', pose: 'float' },
  herald:  { scale: 1.05, span: 4.4, accent: '#b8f0a8', pose: 'serpent' },
};

// 贴图真实宽高比（assets/sprites/*.png 实测）：只用于把现有绘制尺寸换算成碰撞体积，
// 不参与平衡。新增鱼种时按实际 PNG 补一行即可。
export const KIND_ASPECT = {
  common: 220 / 135,
  swift: 260 / 108,
  armored: 260 / 169,
  poison: 260 / 195,
  puffer: 200 / 187,
  eel: 320 / 138,
  angler: 200 / 150,
  herring: 200 / 125,
  elite: 340 / 255,
  rammer: 2.0,
  siphon: 1.8,
  herald: 1.9,
};

// 软碰撞体积半径：以当前绘制尺寸为准取“鱼身半高”（视觉上最厚的方向）。
// 绘制宽 = drawR * span * drawScale，绘制高 = 宽 / aspect，因此半高 = 宽 / (2*aspect)。
// 这样碰撞圆恰好包住鱼身横截面，既不会凭空定半径，也不会把长尾/尖吻算成硬墙。
// 分档天然成立：小鱼（鲱鱼/梭鱼/游鱼）< 大鱼（毒刺/电鳗/铁甲/河豚/鮟鱇）< 精英；
// BOSS 不属于鱼群（boss.js 绘制基准半径 150，单独一档）。
export function bodyRadiusOf(kind, drawR, drawScale = 1) {
  const look = KIND_LOOK[kind];
  if (!look) return drawR;
  const aspect = KIND_ASPECT[kind] || 1.6;
  return drawR * look.span * drawScale / (2 * aspect);
}

// 低/中/高三档的同屏数量与特效预算：只削表现与刷怪上限，不改单条鱼的数值。
export const TIER_BUDGET = {
  low:  { cap: 0.60, burst: 0.65, fx: 0 },
  mid:  { cap: 0.82, burst: 0.85, fx: 1 },
  high: { cap: 1.00, burst: 1.00, fx: 2 },
};
