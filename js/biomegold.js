// 另外四张海图的对齐数值（冰裂海峡 / 沉船墓场 / 深渊裂谷 / 珊瑚礁湖）
//
// 与 islesgold.js 同一口径：
//   · 只放"这一关新增、config.js 里没有"的数值；
//   · config 的定稿平衡一律不动，另一条线的冻结基线仍可逐项对照；
//   · 文案里的数字只写进图鉴小字，局内只说人话。

// ── 冰裂海峡 ────────────────────────────────────────────────────────
export const STRAIT_GOLD = {
  // 前 30 秒：撞开离出生点最近的封口冰盖，换一条新水道
  objective: {
    markerR: 46,
    nudgeAt: 20,
    score: 110,
    items: ['repair', 'powder'],
    heal: 0.06,
  },
  // 冰盖碎裂：救命（清鱼、开道）也害人（冰棱割船、把船推开）
  shatter: {
    radius: 132,        // 碎冰爆裂半径
    fishDamage: 26,     // 对圈内鱼的伤害
    fishSlow: 1.6,      // 鱼被冻慢的时长
    pushRadius: 150,    // 把船推开的半径
    push: 190,          // 推开速度
    hurtRadius: 76,     // 贴冰太近才会被冰棱割到
    shipDamage: 0.035,  // 单次碎冰对最大船体的伤害比例
    crackRadius: 1.6,   // 裂纹特效相对冰块的半径
    burstTime: 0.6,
  },
};

// ── 沉船墓场 ────────────────────────────────────────────────────────
export const GRAVEYARD_GOLD = {
  // 前 30 秒：打捞起离出生点最近的那艘残骸
  objective: {
    markerR: 50,
    nudgeAt: 20,
    score: 130,
    items: ['repair'],
    heal: 0.05,
  },
  // 打捞：停船换补给；同一残骸捞得越深，多拿一件但会吃"怨气"
  salvage: {
    hold: 1.8,          // 贴住低速停留多久算捞起
    cd: 24,             // 同一残骸的冷却
    lureRadius: 230,    // 打捞时会把多远的鱼引过来
    lureSpeed: 24,      // 被引过来的速度（像素/秒）
    deepAt: 2,          // 同一残骸第几次打捞开始有怨气
    deepDamage: 0.05,   // 深捞一次对最大船体的伤害比例
    extraItems: 1,      // 深捞额外多给几件
  },
};

// ── 深渊裂谷 ────────────────────────────────────────────────────────
export const TRENCH_GOLD = {
  // 前 30 秒：去沟缘采一块裂谷晶，采到会被晶石的浮力往沟外托一把
  objective: {
    radius: 88,
    hold: 1.35,
    holdDecay: 1.1,
    markerR: 46,
    nudgeAt: 20,
    score: 130,
    items: ['repair', 'ghost'],
    heal: 0.05,
    escapePush: 260,    // 完成时把船往沟外弹开的瞬时速度
  },
  // 落石：不只是一次伤害，还会把船推开、砸出有寿命的碎石堆
  fall: {
    shockRadius: 160,   // 冲击波推开船的半径
    push: 210,          // 冲击波推力
    debrisR: 30,        // 碎石堆半径
    debrisLife: 10,     // 碎石堆存在时长（秒）
  },
};

// ── 珊瑚礁湖 ────────────────────────────────────────────────────────
export const REEF_GOLD = {
  // 前 30 秒：在珊瑚花园采一株活珊瑚
  objective: {
    radius: 96,
    hold: 1.5,
    holdDecay: 1.4,
    markerR: 46,
    nudgeAt: 20,
    score: 120,
    items: ['repair', 'sail'],
    heal: 0.05,
  },
  // 珊瑚：挡炮弹/水弹、给鱼群改道；打中它则喷孢子，船和鱼一起遭殃
  coral: {
    blockMul: 0.9,      // 挡弹半径 = 珊瑚体量 × 该系数
    sporeRadius: 116,
    sporeTime: 2.6,
    sporeDps: 0.004,    // 孢子每秒损失最大船体的比例
    sporeFishDps: 16,   // 孢子对鱼的每秒伤害
    sporeSlow: 0.3,     // 孢子区内船速的指数压制系数
    sporeCd: 2.4,       // 同一丛珊瑚的孢子冷却
    fishAvoid: 0.95,    // 鱼绕开珊瑚的半径系数
  },
};
