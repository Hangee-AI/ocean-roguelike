// 数值表：全部可调数值集中于此，逻辑层不出现具体数字（设计文档 §4 数值层原则）
export const CONFIG = {
  // 世界尺寸（逻辑像素，横屏）
  world: {
    width: 3200,
    height: 2400,
  },

  // 海面（五层正弦波叠加：大波起伏+细波波光；逐像素波面渲染）
  sea: {
    layers: [
      { amp: 17, wavelength: 620, speed: 16, dirX: 1.0, dirY: -0.35 },
      { amp: 11, wavelength: 340, speed: 30, dirX: 0.86, dirY: 0.5 },
      { amp: 7, wavelength: 190, speed: 46, dirX: 1.0, dirY: 0.25 },
      { amp: 3, wavelength: 74, speed: 60, dirX: 0.9, dirY: 0.44 },
      { amp: 1.8, wavelength: 41, speed: 80, dirX: 0.7, dirY: -0.7 },
    ],
    steepness: 22,         // 波面法线陡峭度：决定波光/明暗强度
    pushForce: 2700,       // 浪推加速度系数：终端浪推速度≈极速20%，"借浪"可感知
    rideBoost: 0.26,       // 顺浪速度加成比例
    surgeRate: 0.8,        // 浪档过渡速度（每秒逼近比例，§6.2 浪三档绑节奏曲线）
    // 风场：风向缓慢偏转 + 周期性阵风。海浪方向/浪推方向随之摆动，海面不再"一个方向推到底"
    wind: {
      baseAngle: 0.62,     // 基准风向（弧度，世界坐标）
      veerAmp: 0.34,       // 风向摆动幅度（rad）
      veerPeriod: 54,      // 摆动周期（秒）
      gustAmp: 0.22,       // 阵风对浪高的额外放大比例
      gustPeriod: 17,      // 阵风周期（秒）
      turnRate: 0.55,      // 海面纹理顺风拉伸强度（seagl）
    },
    // 洋流（§7.1 第③层）：沿航道给船恒定推力，是"高速公路"也是走位陷阱
    current: {
      widthScale: 1.0,     // 航道宽度倍率
      pushScale: 1.0,      // 洋流推力倍率
      streakAlpha: 0.5,    // 水面流线可见度
    },
    // §6.2 跳浪：顺浪高速蓄力→腾空无敌→落怪堆范围伤害（高风险高回报高光点）
    jump: {
      speedMin: 0.68,      // 达到极速的此比例才开始蓄力
      chargeTime: 1.4,     // 持续顺浪蓄满所需秒数
      airTime: 0.85,       // 腾空时长（全程无敌）
      cooldown: 1.0,       // 落地后再次蓄力的冷却
      decay: 0.5,          // 中断顺浪时的蓄力衰减（每秒）
      height: 30,          // 腾空视觉抬升（像素）
      radius: 118,         // 落点范围伤害半径
      damage: 18,
      knock: 26,           // 鱼被震飞的距离
      shake: 7,
    },
  },

  // §6.3 雾墙边界：地图边缘不做硬边界，浓雾+灯塔微光，"进雾=高危高收益"
  fog: {
    width: 180,        // 边缘雾带宽度（世界像素）
    slow: 0.62,        // 雾中极速倍率（看不清、走得慢）
    items: 3,          // 雾带里额外撒的补给数（高收益）
    reveal: 300,       // 无照明时能看见雾中补给的半径
    drift: 12,         // 雾面漂移速度（视觉）
  },

  // 深浅海分层（危险度地图，§6.1）：颜色由各海域 palette 决定，这里只留边界噪声
  depth: {
    ringNoiseAmp: 0.16,    // 圈边界噪声变形幅度
  },

  // 海底（参考 godot_water_pro 的程序化沙质海床）：RGB=海床色，A=连续深度
  seabed: {
    resolution: 0.25,      // 世界纹理采样率（1/4 分辨率，GL 线性放大）
    sandColor: '#5f5844',  // 浅滩细沙（暗调，透过浅水呈青灰） 
    siltColor: '#2b3736',  // 中圈淤泥
    abyssColor: '#04090f', // 深渊
    rockColor: '#1a2226',
    grassColor: '#14302a',
    wreckColor: '#2a1e12',
    rippleStrength: 5,     // 沙纹明暗
    grassClusters: 60,
    shells: 46,
  },

  // 海洋材质（照参考实现 three.js 海洋的 preset 与公式）
  // 参考：presets['Black Flag'] = { water:'#096574', fog:0.0012 }
  ocean: {
    sunDir: [-0.42, 0.55, -0.30],
    sunColor: { r: 236, g: 226, b: 202 },
    // 冷青蓝主水色：蓝通道高于绿，避免绿+暖沙叠成橄榄色
    waterColor: { r: 12, g: 46, b: 66 },
    skyTop: { r: 26, g: 52, b: 72 },
    skyHorizon: { r: 16, g: 34, b: 48 },
    fogColor: { r: 7, g: 20, b: 30 },
    daylight: 0.46,        // 参考 uDaylight
    roughness: 0.34,       // 参考 GGX roughness
    thicknessScale: 54,    // 深度 0..1 → 水深(米)，控制吸收（越大深海越黑）
    refract: 220,          // 波面梯度→海床折射偏移（像素）
    fogK: 0.00075,
    absorb: { r: 0.29, g: 0.065, b: 0.045 }, // 参考吸收系数（红衰减最快）
    foamColor: { r: 158, g: 184, b: 180 },    // 泡沫由纯白降为灰青，去掉"贴片白"
    exposure: 0.92,
    // 生物群系水色（同一套海面管线，只换散射基调：三局截图必须能一眼区分）
    biomes: {
      reef: { tint: { r: 36, g: 80, b: 88 }, k: 0.22 },        // 珊瑚礁：低饱和深海青绿
      strait: { tint: { r: 28, g: 66, b: 82 }, k: 0.24 },      // 断崖海峡：冷蓝湍流
      graveyard: { tint: { r: 48, g: 66, b: 58 }, k: 0.28 },   // 沉船墓场：浑浊墨绿
      abyss: { tint: { r: 16, g: 34, b: 52 }, k: 0.30 },       // 开阔深渊：墨蓝
    },
  },

  // 水体渲染参数已统一由 seagl.js 的 shader + CONFIG.ocean / 各图 palette 提供；
  // 旧 CONFIG.water 整块无引用，已于 P18-D4 死配置清理中移除。

  // 水下生物（装饰层，画在水面之下，制造"海底有东西"的深海恐惧）
  sealife: {
    schools: 8,            // 小鱼群数量
    schoolMin: 6,
    schoolMax: 13,
    jellyfish: 4,          // 水母（发光缓慢脉动）
    bubbles: 14,           // 海底气泡
    giantInterval: 24,     // 深海巨影出现间隔（秒，纯氛围不攻击 §6.3）
    giantLife: 6.0,
    giantSpeed: 120,
  },

  // 鲨鱼精英：小鱼人R式三段攻击（水下逼近 → 破水撕咬 → 潜回）
  shark: {
    cooldown: 16,          // 两次袭击间隔（P19-11：19→16，无道具臂首要死因；有道具臂靠幽灵帆补偿）
    approachTime: 2.2,     // 水下逼近（可躲避的预警段）
    chargeTime: 0.95,      // 加速突进（警告环收紧）
    breachTime: 0.55,      // 破水撕咬（伤害判定点）
    diveTime: 1.5,         // 潜回（露出背鳍）
    speedApproach: 132,
    speedCharge: 360,
    damage: 16,            // P18-B6R：12→14→15→16（P18-B6 已 10→12；三段前摇 2.2s/0.95s/0.55s 可躲，透明上调）
    hitRadius: 54,
    shake: 16,
    spawnDist: [420, 620],
    // 威胁曲线（路线图：敌人行为与威胁曲线）：随压力阶段变速/变伤/缩短冷却
    curve: [
      { speed: 1.00, dmg: 1.00, cd: 1.00 },
      { speed: 1.05, dmg: 1.04, cd: 0.92 },
      { speed: 1.10, dmg: 1.10, cd: 0.84 },
      { speed: 1.14, dmg: 1.16, cd: 0.76 },
      { speed: 1.18, dmg: 1.24, cd: 0.68 },
    ],
  },

  // 船（§5.4 转向手感：惯性视觉、街机手感）
  ship: {
    radius: 22,          // 碰撞半径
    hullLength: 86,
    hullWidth: 34,
    // 手感线：极速维持 150。实测降到 130 会让无道具胜率从 64.8 崩到 55.9、
    // 降到 115 崩到 46.3（玩家躲不开鱼群），所以"太快"改用镜头拉远解决（见 camera.zoom）。
    accel: 370,
    maxSpeed: 150,
    drag: 1.6,           // 指数衰减保持：松手滑行手感不变，避免"降速变黏"
    turnRate: 12,        // 朝向插值系数（保留）
    turnMax: 11.5,       // 最大转向角速度：把满舵 90° 从实测 0.25s 压回 0.18–0.24 目标区间
    turnGain: 14,        // 朝向误差 → 目标角速度（原 30）：舵角渐进，不瞬转
    turnInertia: 11,     // 角速度追赶（原 30）：转向有延迟，急转要提前给舵
    turnBrake: 0.34,     // 急转掉速：满舵额外阻力；原 0.5 实测掉速 21.6%，收进 10–20% 区间
    bankK: 0.028,        // 角速度 → 侧倾幅度（原 0.016；实测侧倾仅 0.098rad，手册要求 0.16–0.24）
    bankMax: 0.24,       // 转向侧倾上限（原 0.16）
    rollWaveK: 4,        // 浪梯度→横摇增益
    rollMax: 0.22,       // 横摇上限（rad）
    wakeRate: 0.05,      // 尾迹泡沫生成间隔（秒）
    hp: 116,
    dmgTaken: 0.90,      // 基础减伤：所有来源的船体伤害 ×0.90
    regen: 0.26,         // 基础被动回复（点/秒；P19-11：0.365→0.26，削减无道具臂被动续航）
    // 应急浮力（§8.4 依赖差收口）：末段一次免费保命，只给"没有道具兜底"的船
    lastStand: { from: 135, hp: 0.26, invincible: 0.8 }, // P19-11：0.32/0.9→0.26/0.8，收窄末段免费保命
    // 深海腐蚀（§5.3 开场-中场强度）：55s 起船体持续受损并逐步衰减（ramp 为负=前期重、后期轻），
    // 制造"先掉血、要取舍补给"的前期压力，而不是把致死量堆到末段
    attrition: { from: 55, dps: 1.35, ramp: -0.48 },
    // 船体外观形态改造（附录待补）：船坞涂装解锁，只加可见装饰，不改数值
    skins: [
      { name: '原木', trim: '#d8b978', glow: 0 },
      { name: '青铜', trim: '#8fd8c4', glow: 0.22 },
      { name: '深渊', trim: '#b07de0', glow: 0.3 },
      { name: '赤金', trim: '#ffcf6a', glow: 0.38 },
    ],
    // 局内船体成长（胚船 → 加固 → 成型）：只驱动外观、碰撞半径与提示，不改战斗数值。
    // 起点阶数由船坞「加固船肋 / 改良风帆」共同决定（1 + min(船肋, 风帆)），最高只到第 2 阶；
    // 第 3 阶必须在局内长出来，避免船坞满级后一进局就是"成型"、成长感消失。
    growth: {
      maxStage: 3,
      startCap: 2,
      // 下标 0/1/2 = 第 1/2/3 阶：外观缩放 + 碰撞半径（radius 是怪物/礁石碰撞的唯一出口）
      // 三阶的"体型差"拉大：胚船 0.56 就是一条刚下水的小舢板，成型 1.12 才是压得住浪的大船，
      // 中间 0.84 做过渡。碰撞半径保持旧值 16/19/22：只改"看起来多大"，
      // 不动判定圈（判 24 实测有道具 91.0→88.0，破 B 区间下限）。
      stages: [
        { name: '胚船', scale: 0.56, radius: 16, parts: [] },
        { name: '加固', scale: 0.84, radius: 19, parts: ['舷侧炮位', '撞角'] },
        { name: '成型', scale: 1.12, radius: 22, parts: ['帆索', '舵轮', '甲板灯'] },
      ],
      // 局内触发：玩家等级或「破浪龙骨」等级，任一达到即可（取较高阶）
      level: [1, 4, 9],
      keel: [0, 1, 2],
      banner: {
        2: '船肋加固 · 舷炮就位',
        3: '帆索张满 · 舵轮就位',
      },
      bannerColor: '#ffd98e',
    },
  },

  // 舷侧火炮（§5.2：自动向两侧齐射）
  cannon: {
    interval: 1.0,       // 齐射间隔（秒）
    bulletSpeed: 560,
    bulletLife: 1.1,     // 秒
    bulletRadius: 7,
    splashRadius: 24,    // 落点小范围溅射：成环鱼群才会被"炸开"（怪海=燃料）
    blastTime: 0.18,
    damage: 12,
    perSide: 1,          // 每侧炮弹数（满级进化后变扇形7连发，原型A单发）
    muzzleFlashTime: 0.08,
  },

  // 船型（§5 差异化开局）：同一张卡池，起步套件之外每艘船还有一条规则级差异。
  // 规则只改本船的行为/判定，不改武器表与全局难度数值（P18-A5）。
  // 蓝图船（破冰号 / 渔火号）只在世界档解锁后可从船型页设为在用；未选中不生效。
  ships: [
    {
      id: 'sail', name: '帆船', desc: '均衡 · 顺浪连射',
      feature: '顺浪时舷炮每轮追射一轮',
      rule: 'sail_riding', ruleCfg: { followDelay: 0.14 },
      art: 'shipMainHull', mark: 'sail', kit: {},
    },
    {
      id: 'ram', name: '撞角船', desc: '冲撞流 · 船首撞角',
      feature: '船首±60°撞角×1.5；侧后受撞×1.25',
      rule: 'ram_bow', ruleCfg: { coneCos: 0.5, ramMul: 1.5, flankMul: 1.25, knockMul: 1.35 },
      art: 'shipRamHull', mark: 'ram', kit: { broadside: 1, charge: 1, ram: 1 },
    },
    {
      id: 'lantern', name: '灯船', desc: '灯诱流 · 灯域庇护',
      feature: '灯域内饵鱼贴船不伤船并被灼烧；危险鱼除外',
      rule: 'lantern_ward', ruleCfg: { repulse: 38, dmg: 6, danger: ['puffer', 'eel', 'angler'] },
      art: 'shipLanternHull', mark: 'lantern', kit: { broadside: 1, lantern: 1, net: 1 },
    },
    {
      id: 'ship_icebreaker', name: '破冰号', desc: '破冰冲撞 · 冲刺犁开鱼群',
      feature: '冲刺沿途撞开鱼群并冻缓',
      rule: 'icebreaker_dash', ruleCfg: { hitRadius: 42, dashDamage: 26, knock: 38, slowT: 1.1 },
      art: 'shipIcebreakerHull', mark: 'ram', blueprint: 'ship_icebreaker', kit: { broadside: 1 },
    },
    {
      id: 'ship_fisher', name: '渔火号', desc: '渔火尾迹 · 拖火诱敌',
      feature: '行驶时船尾留下渔火点燃追兵',
      rule: 'fisher_trail', ruleCfg: { dropInterval: 0.22, life: 1.8, radius: 32, tick: 0.35, tickDmg: 6, maxEmbers: 18 },
      art: 'shipFisherHull', mark: 'lantern', blueprint: 'ship_fisher', kit: { broadside: 1 },
    },
  ],

  // ── 原型B：压力曲线（§5.3 3分钟节奏，调度层的数值表）
  // wave：浪档倍率（§6.2 浪三档绑节奏曲线）——平静→起伏→风暴，浪推/横摇/泡沫一起变强
  pressure: [
    { t: 0, name: '平静', spawnRate: 2.2, cap: 18, speed: 1.00, dmg: 1.00, wave: 1.00 },
    { t: 40, name: '起浪', spawnRate: 3.6, cap: 30, speed: 1.04, dmg: 1.00, wave: 1.22 },
    { t: 90, name: '加压', spawnRate: 4.8, cap: 40, speed: 1.08, dmg: 1.08, wave: 1.45 },
    { t: 130, name: '神化', spawnRate: 5.6, cap: 46, speed: 1.12, dmg: 1.12, wave: 1.80 },
    { t: 170, name: '收尾', spawnRate: 6.2, cap: 52, speed: 1.16, dmg: 1.18, wave: 2.10 },
  ],

  // 经验与等级（击杀=燃料；曲线按"90秒左右凑齐第一次进化"反推，§5.3 的 1:30 爆点）
  progression: {
    // 路线图 §3：1:30 前后第一次进化、2:10 左右第二次 → 平缓曲线 + 更高等级上限，
    // 让 3 分钟内持续拿卡，支撑 2~3 次进化（旧曲线 1:50 左右就顶到 14 级、进化几乎不触发）
    xpBase: 50,       // 1→2 级所需（P21-01：一局 8–10 次升级，每次三选一只拿一张）
    xpGrowth: 1.14,   // 每级需求倍率（拉陡曲线，把 17 次暂停压到 ~9 次）
    maxLevel: 18,
    picksPerLevel: 1, // P21-01：每次升级只拿一张，删除同等级选两次流程
    repairCap: 3,     // 纯回复卡有上限：本局最多 3 次抢修（其它补给仍按 hp 需要出现）
    killXp: 1,        // 默认掉落经验值（鱼种可覆盖；各鱼种自带 xp，此项仅兜底）
    // P19-03 三分钟节奏重写：前段升级门槛前置、后段回调（覆盖 FEEL.growth.earlyLevelMul）。
    // 目标：首升级中位 ≤25s（旧 30.7/33.9s），45–80s 首进化（旧 101.8/101.2s）。
    // 下标 0..8 = Lv1→2..Lv9→10 的倍率；Lv10 起沿用 xpGrowth 原线。
    // 累计经验到 Lv9：772（旧 779），终盘等级/强度不膨胀；只是把前 6 级提前兑现。
    // P21-01：单选后 8–10 次升级/局；Lv10→11 门槛拉高（3.0x），把极肥局从 11 面板压回 ≤10 面板。
    levelXpMul: [0.72, 0.52, 0.68, 0.65, 0.69, 0.73, 1.11, 1.44, 1.54, 3.0],
    // 击杀掉落"深海荧光"：走位拾取再升级，而不是原地白送经验
    orb: {
      magnetRadius: 130,   // 进入此范围开始吸附
      earlyMagnetUntil: 40, // A2：前 40 秒磁吸范围加宽，首升级节奏不被散落荧光拉散
      earlyMagnetBonus: 40, // P18-B6R：80→40（130 -> 170，仅前 40 秒；回收 A2 前段过宽吸附）
      magnetSpeed: 330,    // 吸附初速
      pickupRadius: 20,    // 真正拾取判定
      life: 26,            // 未拾取存在时间（最后 3 秒闪烁）
      max: 140,            // 场上上限，超出并入最近一颗
      capMerge: 999,       // 合并后单颗上限（防爆表，仅防御）
    },
    levelPause: true,
  },

  // 卡池聚焦（附二§8 平衡收口）：不靠改数值，而是让"已选的流派"能持续拿到核心卡
  // 目标：召唤流/新武器流中期能成型；主动武器槽位满后不再发新武器，避免摊大饼
  buildFocus: {
    // 槽位上限（§5.3 决策稀缺）：武器 4 / 被动 3，含开局套件。
    // 满槽后该类"新卡"不再进入卡池，三选一只剩升级 + 另一类新卡 + 补给，
    // 每一次选择都真的放弃了一些东西，Build 也不会摊成"什么都拿一点"。
    slots: { weapons: 4, passives: 3 },
    // 出海装备：船坞解锁的武器不再开局全塞，改为出海前从已解锁里挑，最多带这么多件。
    loadoutMax: 2,
    focusChoices: 2,      // 每次升级至少 2 张卡来自当前流派（进化卡额外优先）
    // P21-05：三把新武器进池但不挤掉既有构筑；新卡基础权重降低（满槽后不再发新武器）
    newWeaponWeight: 0.25, newWeapons: ['cleaver', 'tether', 'ricochet'],
    // P19-10：删除未接 UI、零收益的基础属性点死系统；只保留真实可选的 11 张被动
    passives: ['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'ember', 'undertow', 'barnacle'],
    // 舷炮是全员开局基础，不参与流派计分（否则所有人会被锁进炮击流）
    archetypes: {
      gunner: ['lightning', 'ballista', 'loader', 'compass', 'ram', 'keel'],
      summon: ['dolphin', 'tentacle', 'whalesong', 'school'],
      // P18-A3：三把新武器挂进现有流派的最前端，进局即可自然出现并收敛到配套被动
      newgear: ['depthcharge', 'mine', 'beacon', 'ballista', 'whalesong', 'keel', 'tide', 'compass', 'school'],
      control: ['trawl', 'whirlpool', 'frost', 'beacon', 'tide'],
      ram: ['charge', 'ram', 'keel'],
      lure: ['whaleoil', 'lantern', 'net', 'sail', 'ram'],
    },
  },

  // 武器表（组件拼装：触发 × 弹道 × 命中效果 × 进化）
  weapons: {
    broadside: {
      name: '舷侧火炮', maxLevel: 5,
      interval: [0.60, 0.52, 0.45, 0.38, 0.32],
      damage: [6, 7, 8, 10, 11],
      shots: [2, 3, 3, 4, 5],
      spread: 0.20,
    },
    // ── 附录·武器池扩展：召唤流派 + 区域控制
    // 海豚伙伴：召唤物自动巡游/扑咬最近的鱼，数量随等级增长（召唤流核心）
    dolphin: {
      name: '海豚伙伴', maxLevel: 5,
      count: [2, 2, 3, 4, 5],
      // P18-B6R2：召唤流核心输出回调约 14%（该流派无道具 65.4→目标 ~62，不动控场）
      damage: [16, 23, 31, 41, 53],
      speed: [360, 390, 420, 450, 480],
      aggro: [420, 460, 500, 540, 580],
      orbit: 84,          // 无目标时绕船半径
      leash: 560,         // 离船过远强制回巡
      hitCd: 0.40,        // 同一目标连咬间隔
    },
    // 唤潮螺：在鱼群最密处制造漩涡，持续吸附+伤害（控场/聚怪）
    whirlpool: {
      name: '唤潮螺', maxLevel: 5,
      interval: [3.2, 2.85, 2.5, 2.2, 1.95],
      damage: [6, 8, 10, 13, 16],
      radius: [90, 105, 120, 135, 150],
      life: [2.6, 2.8, 3.0, 3.2, 3.4],
      tick: 0.4,
      maxPools: [1, 2, 2, 3, 3],
      pull: 54,           // 每次 tick 把鱼向心拉的距离
    },
    // 冲撞主动技：定时向前突进，撞飞路径上的鱼（冲撞流派主动）
    charge: {
      name: '突进冲角', maxLevel: 5,
      interval: [3.2, 2.9, 2.6, 2.3, 2.0],
      damage: [18, 23, 28, 34, 42],
      dashTime: 0.45,
      speedMul: 1.85,     // 冲刺时的极速倍率
      accel: 900,         // 冲刺推力
      radius: 46,         // 正面撞角判定半宽
    },
    // 召唤流收束：章鱼幼体——随船挥舞触手，抽打最近的鱼并击退
    tentacle: {
      name: '章鱼幼体', maxLevel: 5,
      count: [1, 2, 3, 4, 5],
      // P18-B6R2：召唤流副输出回调约 13%（同上，与 dolphin 同步收口）
      damage: [11, 17, 24, 31, 40],
      radius: [130, 150, 170, 190, 210],
      tick: 1.25,
      knock: 26,
    },
    // 风暴流补位：寒潮领域——船周持续减速与低伤，压制贴身鱼群
    frost: {
      name: '寒潮领域', maxLevel: 5,
      radius: [165, 188, 210, 232, 255],
      damage: [7, 9, 13, 16, 20],
      tick: 0.45,
      slow: 0.65,
      // 抗爆发（附三§2）：寒潮护体，按等级减免受到的伤害，冰甲进化再叠一档。
      // 用减伤收控场流的爆发死因（BOSS 横扫 / 河豚 / 鮟鱇），而不是继续堆 DPS。
      guard: [0.02, 0.03, 0.04, 0.05, 0.06],
      guardEvo: 0.01,
    },
    // ── 路线图 §3：水雷 / 灯塔光束 / 船首弩 / 鲸歌 ──────────────────────
    // 水雷：在船尾布雷，鱼群靠近引爆；进化后连环引爆并留下减速油污
    mine: {
      name: '水雷', maxLevel: 5,
      interval: [2.1, 1.85, 1.65, 1.45, 1.25],
      // P18-B6R2：新武器流核心清群手段回调约 24%（该流派无道具 67.9→目标 ~62，非削控场）
      damage: [44, 56, 69, 85, 104],
      radius: [96, 105, 114, 124, 140],
      arm: [0.28, 0.25, 0.22, 0.19, 0.16],
      life: [7, 7.5, 8, 8.5, 9],
      maxMines: [3, 4, 5, 7, 8],
      knock: 30,
    },
    // 灯塔光束：绕船旋转的探照光柱，持续灼烧经过的鱼；进化后双光束
    beacon: {
      name: '灯塔光束', maxLevel: 5,
      damage: [15, 20, 25, 32, 40],
      length: [300, 340, 380, 420, 460],
      width: [28, 32, 36, 40, 44],
      speed: [0.9, 1.0, 1.1, 1.2, 1.3],
      tick: [0.30, 0.28, 0.26, 0.24, 0.22],
      slow: 0.50,
    },
    // 船首弩：向船头射重型弩矢，穿透并击退；进化后三连扇形
    ballista: {
      name: '船首弩', maxLevel: 5,
      interval: [1.75, 1.55, 1.38, 1.22, 1.05],
      damage: [67, 90, 116, 144, 176],
      speed: [780, 820, 860, 900, 940],
      pierce: [2, 2, 3, 3, 5],
      hitRadius: 24,   // 弩矢命中判定略宽：重弩不靠贴脸，也降低瞄准惩罚
      knock: 26,
      vsShell: 1.6,   // 穿甲：对硬壳精英 +60%（专属反制）
      vsArmored: 1.35, // 对铁甲鱼同样穿甲
    },
    // 鲸歌：以船为中心扩散声波，首次命中的鱼受伤并被推开；进化后双声波
    // 反制：硬壳免疫击退；河豚被推离会重置引信；鲱鱼群被吹散（清场/救援技）
    whalesong: {
      name: '鲸歌', maxLevel: 5,
      interval: [3.8, 3.4, 3.0, 2.7, 2.4],
      // P18-B6R2：鲸歌是召唤/新武器共用的救场清群卡，回调约 13%（控场走灯塔/漩涡，不靠这里）
      damage: [22, 31, 40, 51, 64],
      radius: [200, 235, 270, 305, 340],
      speed: [260, 300, 340, 380, 420],
      fuseLock: 1.8,   // 被声波吹到的河豚引信停摆时间（专属反制）
    },
    // P18-A3 三把新武器：决策身份分别是「航行拖网」「远投深弹」「朝前喷油」
    // 拖网：网口拖在船尾，沿着船实际航过的路线兜鱼；停船网会瘪，只护得住船尾。
    trawl: {
      name: '拖网', maxLevel: 5,
      length: [160, 184, 208, 234, 260],   // 拖网长度（随航速展开）
      width: [64, 74, 86, 98, 112],        // 网口全宽（半宽 = width/2）
      damage: [7, 10, 13, 17, 22],         // 每拍网伤
      tick: 0.34,
      slow: 0.8,                           // 网中鱼的减速标记时长
      snagPull: 6,                         // 把鱼往网心收一点，避免刚碰到就滑出去
    },
    // 深水炸弹：只锁船头前锥内的远处鱼群，延迟落海爆炸；近处/船侧是死角，没对准就不落弹。
    depthcharge: {
      name: '深水炸弹', maxLevel: 5,
      interval: [3.6, 3.2, 2.9, 2.6, 2.3],
      damage: [40, 53, 68, 86, 106],
      radius: [102, 116, 132, 148, 164],
      flight: [0.62, 0.58, 0.54, 0.50, 0.46], // 抛飞时间
      fuse: 0.38,                            // 落水后引信
      minRange: [150, 140, 130, 120, 110],   // 近处死角（不锁太近的鱼）
      maxRange: 540,
      arcHalf: 1.15,                         // 只锁船头前方锥内（不转头就够不着）
      clusterR: 125,                         // 找最密鱼群的统计半径
      knock: 42,
    },
    // 鲸油喷筒：朝船头锥形喷油，只铺油/减速/低伤；要火源（灯/光束/进化炮/油池）才兑现。
    whaleoil: {
      name: '鲸油喷筒', maxLevel: 5,
      interval: [3.2, 2.9, 2.6, 2.3, 2.0],
      damage: [4, 6, 8, 10, 13],
      range: [175, 195, 215, 235, 258],
      halfAngle: [0.55, 0.60, 0.66, 0.72, 0.80], // 锥形半角（弧度）
      slickR: [58, 66, 74, 82, 92],              // 船前油池半径
      slickTime: [2.6, 2.9, 3.2, 3.5, 3.8],
    },
    // ── P21-05 三把新武器：现有卡池没有的三个动词 ──────────────────
    // 斩浪斧（近战/冲撞协同）：船头横斧随航速蓄势；满势重斩像鱼叉重击，冲刺/撞角会立刻追加一记回斩。
    cleaver: {
      name: '斩浪斧', maxLevel: 5,
      interval: [1.18, 1.06, 0.96, 0.87, 0.78],
      damage: [25, 33, 42, 53, 65],
      range: [122, 134, 147, 160, 175],       // 船头弧形半径
      arc: [0.92, 0.98, 1.04, 1.10, 1.16],    // 弧半角（rad）
      chargeRate: [0.58, 0.65, 0.72, 0.79, 0.86], // 航速蓄势速度
      heavyAt: 0.76,                         // 满势阈值
      heavyMul: 2.15,                        // 满势重斩倍率
      dashCd: 0.42,                          // 冲刺回斩冷却
      dashMul: 1.35,                         // 冲刺回斩倍率
      knock: 18,
    },
    // 缚潮索（区域控制/拖拽）：钩住最硬的鱼，把它拴在船侧拖着走；被拖的鱼撞上同伴会拖撞。
    tether: {
      name: '缚潮索', maxLevel: 5,
      interval: [2.5, 2.2, 1.95, 1.75, 1.55],
      range: [310, 340, 370, 400, 435],
      damage: [15, 21, 28, 36, 46],          // 每拍绞伤
      tick: 0.32,
      hold: [3.1, 3.4, 3.7, 4.0, 4.3],       // 系留时长
      maxTargets: [2, 2, 3, 3, 4],
      anchorR: [104, 110, 116, 122, 130],    // 船侧系留点半径
      dragK: 7.0,                            // 拖拽跟随强度
      slam: [18, 24, 31, 40, 51],            // 拖撞伤害
      slamCd: 0.40,
      knock: 10,
    },
    // 回潮刃（清群/连锁）：回旋刃在鱼群间弹射并烙「潮印」；带印的鱼死亡会炸开并把印记传给邻近鱼。
    ricochet: {
      name: '回潮刃', maxLevel: 5,
      interval: [2.0, 1.8, 1.62, 1.46, 1.32],
      damage: [17, 23, 31, 40, 50],
      bounces: [4, 5, 6, 7, 8],
      range: [340, 370, 400, 430, 465],
      speed: [560, 590, 620, 650, 680],
      bounceRange: [128, 138, 148, 158, 172],
      markTime: [4.2, 4.6, 5.0, 5.4, 5.8],
      burstDmg: [16, 22, 29, 37, 46],
      burstRadius: [88, 97, 106, 116, 128],
      chainDepth: 2,
    },
    sail: {
      name: '风帆', maxLevel: 3, desc: '航速 +6%/级；与舷炮组成进化线',
      speedBonus: [0.06, 0.12, 0.18],
    },
    // §5.2 首发武器表：引雷桅杆 / 照明灯笼
    lightning: {
      name: '引雷桅杆', maxLevel: 5,
      // P18-B6R2：炮击流核心武器原本只占该流派伤害 1%（7–18 伤/3.0–1.4s，且湿身连锁需外源），
      // 上调落雷频率/伤害/额外落雷，让它对得起“炮击流主动武器”的卡位（仍不改湿身连锁规则）。
      interval: [2.45, 2.1, 1.8, 1.55, 1.3],
      damage: [10, 13, 17, 21, 27],
      radius: 34,
      extra: [0, 1, 1, 2, 2],   // 额外落雷数（连锁）
      vsEel: 1.6,               // 导电：对电鳗 +60%（专属反制）
    },
    lantern: {
      name: '照明灯笼', maxLevel: 5,
      radius: [120, 140, 165, 190, 220],
      pull: [30, 38, 46, 55, 66],
      hold: 0.60,          // 把鱼拉住在灯域内圈，而不是拖到船体上（灯船生存）
      burn: [4, 5, 6, 7, 9], // 灯油灼烧：每次 tick 伤害（灯船的基础清怪手段）
      burnTick: 0.5,
    },
    // 配套被动：罗盘/撞角/渔网（进化条件）
    compass: { name: '罗盘', maxLevel: 3, desc: '雷击连锁范围 +15%/级 · Lv3 额外连锁 +1' },
    ram: {
      name: '撞角', maxLevel: 3, desc: '撞角附加撞击伤害与击退 · 冲撞附带湿身',
      hit: [0, 6, 11, 18],   // 撞上鱼的额外伤害（Lv0 无撞角；实测撞角船过强，下调）
      knock: 24,            // 被撞飞的鱼向后退开
    },
    net: { name: '渔网', maxLevel: 3, desc: '燃烧伤害与油污时长 +12%/级' },
    // 新流派配套被动（进化条件 + 实际加成）
    school: { name: '群游本能', maxLevel: 3, desc: '召唤物伤害 +26%/级 · 命中附带湿身', per: 0.26 },  // P18-B6R2：0.34→0.26，召唤流专属被动回调
    tide: { name: '潮汐共鸣', maxLevel: 3, desc: '漩涡范围、寒潮伤害与湿身时长 +17%/级', per: 0.17 },
    keel: { name: '破浪龙骨', maxLevel: 3, desc: '冲撞伤害与碎冰 +20%/级', per: 0.20 },
    // 炮击流辅助：装填与船体
    // 重做（P18-A3 pass-2）：旧「舷炮射速 +3%」是纯数值死项（30 局 0 次入池）；
    // 改为击杀回填——舷炮击沉鱼群会推进下一轮装填，清群越顺，齐射越密。
    loader: { name: '舷炮装填', maxLevel: 3, desc: '舷炮击沉鱼会回填下一轮装填', refill: [0.035, 0.055, 0.08] },
    // P19-10：删除纯数值被动「吃水线改装」（最大船体 +24/级，图鉴还写了不存在的减速代价）
    // P18-B4 新被动：都是机制而非纯数值，各自改变一个决策/产生可见联动
    ember: { name: '余烬引线', maxLevel: 3, desc: '燃烧的鱼会引燃附近的鱼', radius: [120, 160, 205], cd: 2.4 },
    undertow: {
      name: '暗流锚', maxLevel: 3, desc: '冲刺与跳浪落点留下聚鱼暗流',
      radius: [150, 185, 225], time: [2.0, 2.2, 2.4], pull: [120, 150, 185],
    },
    barnacle: {
      name: '藤壶敷甲', maxLevel: 3, desc: '撞船的鱼会被藤壶拖慢并易伤',
      time: [2.5, 3.0, 3.5], amp: [0.12, 0.18, 0.25], cd: 4.0,
    },
  },

  // ── 第三步：完整3分钟局 + 撤离结算 + 局外成长（§3 循环闭合）
  run: {
    duration: 180,       // 一局总时长 3:00
    // P19-03 三分钟节奏表（配置即单一事实源；区间单位为秒，含端点语义由验收脚本按闭区间统计）
    // 0–5s 已可操控且正在交战；5–25s 首升级；25–45s 首个精英/招牌事件；
    // 45–80s 首进化；80–110s 第二次构筑决策/第二波高潮；2:15–2:30 Boss 入场；
    // 2:50 撤离窗；3:00 结算。总时长保持 180s。
    rhythm: {
      openingCombat: [0, 5],
      firstUpgrade: [5, 25],
      firstEliteOrEvent: [25, 45],
      firstEvolution: [45, 80],
      secondDecisionOrClimax: [80, 110],
      bossEnter: [135, 150],
      evacAt: 170,
      settleAt: 180,
      openingHintFadeBy: 8,       // 开场引导横幅必须在 8s 内淡出
      openingTipLead: 2.6,        // 开场引导提前量：让 3s/8s 两条提示在 2.8s 后落位、8.0s 前淡完
      maxTargetGap: 4,            // 无目标/无敌人可打的最长空档上限（秒）
      minPanelsBefore90: 2,       // 前 90s 至少 2 次升级面板
      minEliteOrEventBefore90: 1, // 前 90s 至少 1 次精英/事件
      minEvolveRateBefore90: 0.70,// 前 90s 进化率 ≥70%
    },
    evacuateAt: 170,     // 2:50 撤离倒计时（§5.3 收尾钩）
    tideAt: 60,          // 1:00 潮汐：外圈暗礁沉没，浅滩拖慢船（§7.4-1）
    vortexAt: 120,       // 2:00 新漩涡浮现（§7.4-2）
    // 船体自修：1:00 / 2:00 各回 10.5% 最大生命，不依赖道具，给无道具局一条生存底线
    hullPatchAt: [60, 120],
    hullPatchHeal: 0.105,
    // 中场强度检查点：2:06 深海涌流（预警 2 秒，按最大生命值扣血，低血船会被淘汰）
    surgeAt: 126,
    surgeWarnAt: 124,
    surgeDmg: 0.16,
    // 路线图 §3 要求 2:10 风暴：2:10 先来"风暴前锋"（浪升/横摇/泡沫增强），
    // 2:40 才全面缩圈+圈外伤害（保留设计文档 §7.4-3 的缩圈时刻，两个目标都落地）
    stormFrontAt: 130,   // 2:10 风暴前锋
    stormFrontSurge: 1.95, // 前锋期最低浪档（压力表 2:10 时为 1.8）
    stormAt: 160,        // 2:40 风暴缩圈（§7.4-3）
    stormRadius: 430,    // 圈收缩到的最小半径
    stormOffset: 320,    // 安全圈中心随机偏移（每局不同）
    stormDps: 7,         // 圈外每秒伤害
    shallowDrag: 2.4,    // 潮汐后浅滩的额外阻力
    vortexPull: 30,      // 漩涡向心加速度（px/s²）
  },

  // 局外成长：打捞遗物 → 船坞永久改造（§11 第三步；成长树细节为待补项，先做船体三节点）
  meta: {
    upgrades: {
      hull:   { name: '加固船肋', desc: '最大船体 +12', max: 3, cost: [30, 60, 120], per: 12 },
      sail:   { name: '改良风帆', desc: '基础航速 +4%', max: 3, cost: [30, 60, 120], per: 0.04 },
      // 可见性成长：基础视野已拉远 +20%，这里再逐级扩可视半径（每级 +9%，最高 3 级）
      lookout: { name: '瞭望台', desc: '看得更远 · 视野 +9%', max: 3, cost: [80, 160, 280], per: 0.09 },
      powder: { name: '精炼火药', desc: '舷炮伤害 +1', max: 3, cost: [40, 80, 160], per: 1 },
      // 武器解锁：只把武器放进"出海可携带"清单，真正带哪两件由出海前自己挑
      ballistaUnlock: { name: '船首弩架', desc: '解锁 船首弩 · 出海可选', max: 1, cost: [260] },
      lightningUnlock: { name: '引雷索具', desc: '解锁 引雷桅杆 · 出海可选', max: 1, cost: [380] },
      dolphinUnlock: { name: '海豚哨', desc: '解锁 海豚伙伴 · 出海可选', max: 1, cost: [320] },
      tentacleUnlock: { name: '幼体卵', desc: '解锁 章鱼幼体 · 出海可选', max: 1, cost: [340] },
      frostUnlock: { name: '寒潮核心', desc: '解锁 寒潮领域 · 出海可选', max: 1, cost: [360] },
      whirlpoolUnlock: { name: '唤潮螺号', desc: '解锁 唤潮螺 · 出海可选', max: 1, cost: [420] },
      cleaverUnlock: { name: '斩浪斧架', desc: '解锁 斩浪斧 · 出海可选', max: 1, cost: [300] },
      tetherUnlock: { name: '缚潮绞盘', desc: '解锁 缚潮索 · 出海可选', max: 1, cost: [340] },
      ricochetUnlock: { name: '回潮刃匣', desc: '解锁 回潮刃 · 出海可选', max: 1, cost: [380] },
      // 船体外观形态改造：解锁可见涂装（青铜 → 深渊 → 赤金）
      paint: { name: '船体涂装', desc: '解锁船体外观', max: 3, cost: [160, 280, 440] },
    },
    relicPerKill: 1,     // 每击杀打捞 1 遗物
    relicWin: 30,        // 成功撤离额外奖励
    score: { kill: 10, level: 80, second: 5, evolve: 500, win: 1000 },
  },

  // 进化（满级 + 指定被动 → 形态质变，§2 支柱3）
  evolution: {
    broadsideLv: 3,
    sailLv: 1,
    weaponLv: 2,        // 武器 2 级即可进化：控制卡量不变的前提下，让 3 分钟内稳定吃到 2~3 次形态质变
    passiveLv: 1,       // 配套被动 1 级即可
    // P19-03：首进化节奏窗口 45–80s（新增配置项，不改上面的进化门槛）。
    // cardGate：进化卡最早进入候选池的局内时间（旧 FEEL.growth.evoCardGate=80s）；
    // cardWeight：首进化就绪时抽取权重（旧 7），仍按权重抽取、不置顶/不自动送/不强制替换；
    // cardGateAfter / cardWeightAfter：完成首进化后，后续进化回到 100s 闸门与旧权重 7，
    // 对应节奏表 80–110s「第二次构筑决策」，避免 3 分钟内进化数量二次膨胀。
    cardGate: 45,
    // P21-01：取消自动保送配对（不再给缺件加权/强制配对）；进化卡只在条件自然满足后按
    // 普通权重出现，1:20 仍未进化时由一次性保底面板让玩家自选一条已持有武器的进化。
    cardWeight: 8,
    cardGateAfter: 100,
    cardWeightAfter: 5,
    pityAt: 80,
    fan: 5,             // 连环炮阵：每舷 5 连发
    fanSpread: 0.62,
    burnDps: 6,
    burnTime: 2.5,
    burnRadius: 44,
    slowmo: 0.26,       // 进化瞬间慢动作（§5.4）
    shake: 10,
    // 新流派进化（武器满级 + 配套被动 Lv2 → 形态质变）
    summonCount: 1,     // 鲸群/风暴鸥群：额外召唤物
    summonDmg: 1.28,    // 召唤物伤害倍率
    evoWhirlRadius: 1.18,
    evoWhirlPull: 1.35,
    evoWhirlPools: 1,
    evoStormRadius: 1.15,
    evoStormStrikes: 1,
    evoStormCool: 0.95,
    evoChargeDmg: 1.5,
    evoChargeTime: 1.2,
    evoFrostRadius: 1.18,
    evoFrostDmg: 1.28,
    evoTentacleCount: 1,
    evoTentacleDmg: 1.5,
    // 路线图 §3 五把新武器的进化（文档只规定"每把 1 条进化"，具体形态按现有风格补）
    evoMineRadius: 1.15,     // 深渊雷区：爆炸范围与连环引爆
    evoMineChain: 1,
    evoBeaconLength: 1.18,   // 焚天灯塔：双光束 + 更长
    evoBallistaCount: 2,     // 鲸骨巨弩：三连扇形
    evoWhaleRadius: 1.2,     // 深渊鲸歌：双声波 + 更大
    evoVortexRadius: 1.18,   // 深渊锚链：前后双锚
    // P18-A3 三条新进化（每把新武器 1 条）
    evoTrawlLength: 1.18,    // 深渊拖网：网更长
    evoTrawlWidth: 1.25,     // 网口更宽
    evoTrawlDmg: 1.3,        // 网伤更重
    evoTrawlPull: 18,        // 把兜住的鱼往网心收拢（形态质变：聚拢）
    evoDepthRadius: 1.15,    // 连环震爆：爆炸范围扩大
    evoDepthDmg: 1.22,       // 单发伤害
    evoDepthCount: 2,        // 一前一后两枚
    evoOilRange: 1.15,       // 燃海鲸油：喷得更远
    evoOilArc: 1.18,         // 喷得更宽
    evoOilDmg: 1.25,         // 喷伤
    evoOilPools: 2,          // 一次铺开两滩油池
    // P21-05 三把新武器的进化（每把 1 条）
    evoCleaverDmg: 1.25,     // 回澜斩：重斩伤害
    evoCleaverRange: 1.12,   // 回澜斩：横扫半径
    evoCleaverWave: 0.85,    // 回澜斩：前方回澜波伤害比
    evoCleaverWaveRange: 190,// 回澜斩：回澜波射程
    evoTetherTargets: 1,     // 绞海双索：额外一条索
    evoTetherSlam: 1.55,     // 绞海双索：拖撞倍率
    evoTetherOrbit: 1.1,     // 绞海双索：绕船半径
    evoRicochetCount: 2,     // 裂潮轮刃：双刃齐发
    evoRicochetBounce: 2,    // 裂潮轮刃：额外弹射
    evoRicochetBurst: 1.35,  // 裂潮轮刃：潮爆倍率
    evoRicochetRadius: 1.22, // 裂潮轮刃：潮爆范围
    // P18-A4 三条分支进化（与主进化同门槛、同组互斥，玩家二选一）
    // 船首弩·猎首重弩：只锁船头前锥内最有价值目标（精英/硬壳/高血），单发重弩命中后钉住
    evoBallistaHuntDmg: 2.2,     // 单发伤害倍率（放弃扇面齐射，换单点爆发）
    evoBallistaHuntRange: 1.15,  // 索敌/射程倍率
    evoBallistaHuntArc: 0.95,    // 船头前锥半角（rad）
    evoBallistaHuntRoot: 1.4,    // 命中后钉住时长（秒）
    evoBallistaHuntPierce: 2,    // 重弩可贯穿 2 个目标（不靠扇面也能清掉挡路的前锋）
    // 水雷·迎潮猎雷：水雷抛到船头前锥最密鱼群处，短引信近炸；不连环/不留油，改为打湿+大击退
    evoMineCastMin: 90,
    evoMineCastMax: 310,
    evoMineCastArc: 1.05,        // 只锁船头前锥
    evoMineCastArm: 0.12,        // 落点引信（短）
    evoMineCastRadius: 1.2,
    evoMineCastDmg: 1.35,
    evoMineCastWet: 2,
    evoMineCastKnock: 46,
    evoMineCastRetry: 0.22,      // 船头没对准时多久后再看
    // 鲸歌·引潮鲸歌：双波改为内吸聚怪；不再推开/吹灭河豚引信（风险换聚怪）
    evoWhaleBranchRadius: 1.16,
    evoWhaleBranchDmg: 1.05,
    evoWhaleBranchPull: 0.52,    // 每道波把普通鱼收到当前距离的 52%（最低 70px 内圈，不直接拖上船）
    evoWhaleBranchSlow: 0.9,     // 被内吸波扫到的鱼短暂减速，聚在圈里给后续 AoE 一点窗口
    // P21-02 四条机制分支（与主进化同门槛、同组互斥；每条换机制，不是纯数值加成）
    // 舷炮·裂浪重炮：只朝鱼多的一舷重炮贯穿 4 条鱼，放弃扇面与火墙，装填更慢
    evoBroadsideBranchDmg: 2.25,
    evoBroadsideBranchShots: 5,
    evoBroadsideBranchSpread: 0.55,
    evoBroadsideBranchPierce: 4,
    evoBroadsideBranchHitMul: 1.8,
    evoBroadsideBranchIntervalMul: 1.0,
    evoBroadsideBranchSpeedMul: 1.3,
    evoBroadsideBranchKnock: 34,
    evoBroadsideBranchSlow: 0.6,
    evoBroadsideBranchSplash: 0.35,
    evoBroadsideBranchSplashR: 60,
    // 冲角·回旋冲角：冲出后若撞到鱼立刻回旋再撞回，两段短冲、可撞同一批鱼两次
    evoChargeBranchDmg: 1.45,
    evoChargeBranchOutTime: 0.95,
    evoChargeBranchReturnTime: 0.95,
    // 灯塔·猎潮灯塔：不再双束旋转，单束锁定最密鱼群；更远更窄更高频，背后是盲区
    evoBeaconBranchLength: 1.4,
    evoBeaconBranchWidthMul: 0.84,
    evoBeaconBranchDmg: 2.0,
    evoBeaconBranchTickMul: 0.8,
    evoBeaconBranchAimSpeed: 5.2,
    // 海豚·破浪箭豚：不再绕船追咬，从船头直线穿刺整列鱼；只打船头，回头要等装填
    evoDolphinBranchDmg: 1.55,
    evoDolphinBranchSpeedMul: 1.45,
    evoDolphinBranchRangeMul: 1.2,
    evoDolphinBranchCd: 1.0,
    evoDolphinBranchRadius: 22,
    evoDolphinBranchStagger: 0.28,
  },

  // P21-03 船体改造（8 件，第 3/7 次升级并入同一三选一；全部改变动作/站位，不做纯数值）
  hullmods: {
    slots: [3, 7],             // 第 3、7 次升级的选择面板各给 1 张改造牌
    ramBow: { dmg: 14, cd: 1.0, knock: 28, bowReach: 1.15, dashMul: 2 },
    winchHook: { interval: 4.0, range: 280, pullTo: 110, stun: 0.9, bossSlow: 1.5, dmg: 8 },
    launchDeck: { radius: 165, knock: 80, dmg: 16, cd: 0.8 },
    squallSail: { window: 1.2, speed: 0.24, wakeTime: 1.6, wakeR: 58, push: 32, drop: 0.14 },
    counterPlating: { radius: 170, dmg: 18, knock: 34, cd: 2.4, heal: 0.03 },
    ramBroadside: { cd: 1.5, reach: 96, arc: 1.15 },
    wakeRudder: { life: 2.2, r: 64, slow: 0.65, slowT: 0.5, pull: 22, drop: 0.12, max: 18 },
    anchorPulse: { still: 0.7, radius: 190, stun: 1.0, dmg: 16, cd: 4.0, heal: 0.035 },
  },

  // 鱼群（§5.1 怪海是燃料；原型A稀疏小鱼）
  fish: {
    count: 24,           // 场上维持数量（数量↑、单只血量↓，保持总压力）
    radius: 10,
    wanderSpeed: 55,
    chaseSpeed: 110,
    aggroRange: 900,     // 循血汇聚：鱼群持续向船压来（怪海=燃料，不是装饰）
    orbitRadius: 118,    // 入圈后绕船盘旋（横穿两侧炮线 = 燃料），间隙冲刺撞船
    orbitSpeed: 94,
    dashSpeedMul: 1.22,
    dashTime: 0.60,
    dashWindup: 0.28,    // 冲刺前摇：先减速亮预警环，给"贴近后仍有反应时间"
    dashRest: [1.6, 3.2],
    hp: 16,
    touchDamage: 6,      // P18-B6R：5→6（P18-B6 已 4→5；7 会过冲，回退到 6 保 noitems 59–63）
    // 小怪种类：按压力阶段提高危险种权重（§5.1 怪海是燃料）
    // 路线图 §3：敌人 4 → 9（毒刺鱼 / 爆裂河豚 / 电鳗 / 灯鮟鱇 / 群体鲱鱼）
    kinds: {
      common:  { name: '游鱼',   w: [70, 46, 34, 26, 22], radius: 1.0,  hp: 1.0,  speed: 1.0, dmg: 1.0, xp: 1 },
      swift:   { name: '梭鱼',   w: [30, 22, 18, 14, 12], radius: 0.74, hp: 0.55, speed: 1.48, dmg: 0.7, xp: 1 },
      armored: { name: '铁甲鱼', w: [0, 12, 18, 20, 20],  radius: 1.52, hp: 3.1,  speed: 0.68, dmg: 1.8, xp: 4 },
      // 毒刺鱼：贴身命中后持续掉血，逼玩家不能一直贴脸硬扛
      poison:  { name: '毒刺鱼', w: [0, 8, 10, 11, 11],   radius: 0.86, hp: 0.9, speed: 1.05, dmg: 0.5, xp: 2, poison: { dps: 2.4, time: 3.2 } },
      // 爆裂河豚：靠近后鼓胀引信，炸开范围伤害（可提前拉开）；被鲸歌推开可解除引信（反制点）
      // P18-B6R：爆炸伤害 9→11（P18-B6 已 7→9；试过 12 会使 noitems 58.6% 过冲，回退到 11）
      // 2.2s 鼓胀引信与 96px 半径都保留，可走位/鲸歌反制
      // 爆炸同时伤鱼 → 可以故意把河豚引进鱼群，是"危险即资源"的玩法钩子
      puffer:  { name: '爆裂河豚', w: [0, 6, 9, 11, 12],  radius: 1.35, hp: 1.8, speed: 0.72, dmg: 1.6, xp: 3, puff: { range: 205, fuse: 2.2, radius: 96, damage: 11, fishDamage: 11 } },
      // 电鳗：突进命中后电麻，短时间降极速与转向（高压走位失误惩罚）
      // 反制：引雷桅杆对电鳗 +60%（导电），寒潮/灯塔减速能废掉它的突进
      eel:     { name: '电鳗',   w: [0, 4, 7, 10, 11],    radius: 1.05, hp: 1.3, speed: 1.0,  dmg: 1.1, xp: 3, zap: { shock: 0.9 } },
      // 灯鮟鱇：中距游弋，诱灯先蓄力再脉冲拉船；离开红圈即免拉（可走位反制）
      angler:  { name: '灯鮟鱇', w: [0, 3, 5, 8, 10],     radius: 1.2,  hp: 2.0, speed: 0.78, dmg: 1.4, xp: 4, lure: { range: 250, radius: 190, pull: 58, damage: 3, cd: 4.0, charge: 0.7 } },
      // 群体鲱鱼：成簇刷新，单条很弱，靠数量与包围制造压力
      herring: { name: '群体鲱鱼', w: [0, 20, 17, 13, 10],  radius: 0.58, hp: 0.26, speed: 1.32, dmg: 0.45, xp: 1 },
      // §8.3 精英鱼：中后期混入，击杀 30% 掉道具（风险区收益）
      elite:   { name: '精英鲈', w: [0, 0, 2, 5, 9],      radius: 2.10, hp: 7.0,  speed: 0.80, dmg: 2.2, xp: 9, elite: true },
      // P18-B4 三类新基础敌人（行为见 content.js FISH_AI；权重按阶段解锁，不做换皮换血）
      // 裂礁鱼（压迫）：蓄力后沿锁定直线冲撞，撞礁/撞边会僵直并吃额外伤害
      rammer:  { name: '裂礁鱼', w: [0, 0, 8, 12, 14],    radius: 1.45, hp: 2.4,  speed: 0.82, dmg: 1.7, xp: 4 },
      // 潮喷贝（区域封控）：停下蓄力后在海面点出逆流封控区，拖慢并把船往外推
      siphon:  { name: '潮喷贝', w: [0, 2, 7, 10, 12],    radius: 1.15, hp: 1.6,  speed: 0.66, dmg: 1.0, xp: 3 },
      // 鸣潮鱼（支援）：保持距离，蓄力给周围鱼清状态、回血并加速
      herald:  { name: '鸣潮鱼', w: [0, 1, 4, 7, 9],      radius: 1.05, hp: 1.3,  speed: 0.95, dmg: 0.8, xp: 3 },
    },
    // 精英词缀（P18-B3：6 种；各带独立行为/预警与反制，不做纯换色）
    //   迅捷 → 高速追击，吃减速/灯塔；硬壳 → 免疫击退+顶盾，吃船首弩穿甲
    //   分裂 → 半血/死亡分裂，吃范围清场；毒棘 → 贴身毒环，离开圈/远程/修理包解
    //   雷躯 → 蓄电 1.05s 放圈，离开黄圈/静滞网打断；唤潮 → 蓄召小鱼，先打本体/范围清场
    // biomes 用来把词缀绑到匹配的海域（礁湖/冰海/渔村/墓场/裂谷各至少 3 种）
    affixes: {
      swift:      { name: '迅捷', speed: 1.4, hp: 0.75, ring: '#8fe8ff', biomes: ['reef', 'ice', 'village'],
        tip: '高速追击：用寒潮/灯塔减速后集火' },
      shell:      { name: '硬壳', hp: 1.6, speed: 0.85, knockImmune: true, ring: '#ffd98e', biomes: ['reef', 'ice', 'graveyard'],
        tip: '免疫击退、顶盾减伤：用船首弩/猎首重弩穿甲或等盾落' },
      splitter:   { name: '分裂', hp: 0.9, split: 3, childHp: 0.55, ring: '#d8a8ff', biomes: ['village', 'graveyard', 'trench'],
        tip: '半血/死亡分裂：用舷炮、雷暴、水雷范围清场' },
      venom:      { name: '毒棘', hp: 1.05, speed: 0.92, ring: '#9fe86a', biomes: ['reef', 'village', 'graveyard'],
        tip: '毒环贴身挂毒：保持距离远程打，中毒用修理包解' },
      static:     { name: '雷躯', hp: 0.95, speed: 0.95, ring: '#ffe066', biomes: ['ice', 'trench'],
        tip: '蓄电 1.05 秒后放电：离开黄圈或用静滞网冻结打断' },
      tidecaller: { name: '唤潮', hp: 1.1, speed: 0.9, ring: '#8fd8ff', biomes: ['reef', 'village', 'trench'],
        tip: '蓄召小鱼：先集火本体或用范围武器清场' },
    },
    eliteAffixChance: 0.85,
    // 鲱鱼群爆发：阶段 1 起周期整簇刷新，形成"包围感"
    burst: { every: [999, 26, 22, 19, 16], count: [0, 11, 14, 17, 20] },
    // 威胁节拍：按时间编队刷新，每队带一条局内应对提示（§5.1 怪海是燃料 / §7 事件时间表）
    // 编队离船 420~560px 外圈生成，给玩家反应时间；不与 165.5s BOSS 窗口重叠
    squads: [
      { t: 48, name: '河豚哨群', kind: 'puffer', count: 3, formation: 'cluster', dist: [420, 520], color: '#ffb56a', tip: '鼓胀就横切拉开' },
      { t: 84, name: '电鳗纵队', kind: 'eel', count: 3, formation: 'line', dist: [430, 540], color: '#9fe8ff', tip: '被电麻会压转向，提前外切' },
      { t: 100, name: '深海伏击', kind: 'puffer', count: 4, formation: 'ring', dist: [160, 220], color: '#ff8a6a', tip: '贴身连爆，立刻横切脱离' },
      { t: 118, name: '鮟鱇诱猎队', kind: 'angler', count: 1, escort: { kind: 'puffer', count: 1 }, formation: 'cluster', dist: [440, 560], color: '#ffe08a', tip: '诱灯蓄力就冲出红圈' },
      { t: 136, name: '电鳗伏击', kind: 'eel', count: 4, formation: 'ring', dist: [170, 230], color: '#8fe0ff', tip: '被电麻会压转向，先向外切' },
      { t: 148, name: '精英护卫', kind: 'elite', count: 1, escort: { kind: 'herring', count: 4 }, formation: 'ring', dist: [460, 560], color: '#ffd98e', tip: '硬壳用船首弩，迅捷用减速' },
    ],
    touchCooldown: 1.8,  // 同一条鱼撞船间隔
    score: 1,
    respawnEdge: 120,    // 从屏幕外边缘刷新
    wobbleAmp: 0.6,      // 游动摆动
  },

  // 地图生成（§7.1 五层中的①②④层 + §7.2 礁湖之眼模板 + §7.5 校验关卡）
  mapgen: {
    // ①骨架：三圈结构（中心高危圈=宝箱区，中圈深蓝，外圈浅滩），面积比例固定
    ringInner: 0.15,     // 高危圈半径 = min(world) * 此值
    ringMid: 0.36,       // 深蓝圈（外圈浅滩因此有足够宽度放地标与走位）
    spawnRing: 1.06,     // 出生点距中心 = midR * 此值（落在浅滩，面向礁湖）
    // ②障碍：礁湖之眼——环形礁石带围中央宝箱区，只留一个缺口
    rockMin: 16,
    rockMax: 22,
    rockRadiusMin: 30,
    rockRadiusMax: 58,
    rockRingBand: 0.13,  // 环带宽度（相对高危圈半径的偏移带）
    gapAngleSize: 0.9,   // 缺口弧度（rad）
    poissonMinDist: 120, // 礁石最小间距（更密集，地图更"有内容"）
    spawnSafeRadius: 300,// 出生地周围必留空
    // ④资源：道具点≥2、宝箱区恰好1个
    itemPoints: 3,
    itemMinDist: 220,
    // 校验关卡：不合格换种子重摇上限
    maxReroll: 50,
    chestFairnessRatio: 0.10, // 宝箱区距两出生点距离差<10%（PvP公平预留）
    spawnItemReach: 650, // 每个出生点 650px 内至少 1 个道具（否则重摇；保开局有资源引导）
    gridCell: 80,        // 洪水填充校验栅格
  },

  // 第四步：同屏双人合作规则（§9.2）
  coop: {
    spawnGap: 64,
    ropeLength: 280,      // 两船最大自由间距
    ropeSpeed: 0.42,      // 超距后的加速与极速倍率
    ropePull: 170,        // 弹性回拉速度增量
    rescueRange: 86,
    rescueTime: 3.0,      // 靠近残骸长按 3 秒
    reviveHp: 0.5,
    monsterMul: 1.35,      // 共享压力曲线，怪量不是双倍；同屏上限抬高后同步收窄，照顾手机
  },

  // 第五步：PvP 建设-决战（§9.3）
  race: {
    buildEnd: 150,          // 2:30 建设期结束，进入决战
    stormFrom: 1500,        // 风暴初始半径
    stormTo: 380,           // 终局安全圈半径
    stormTime: 30,          // 缩圈用时（2:30 → 3:00）
    stormOffset: 260,       // 安全区随机偏移，每局不同
    stormDps: 10,           // 圈外每秒伤害
  },

  // 第五步：道具体系（§8 最小闭环：主动道具 + 持有上限；§8.3 每40秒刷新一波）
  items: {
    pickupRadius: 90,
    maxCarry: 2,
    repair: 0.9,          // 船体修理：回复 90%（道具供给加密后，单次回满过强）
    sailTime: 12,         // 顺风旗：12 秒
    sailSpeed: 0.24,      // 极速 +24%
    powderTime: 10,        // 超载火药：10 秒
    powderDamage: 0.42,   // 武器伤害 +42%
    ghostInvincible: 12.0, // 幽灵帆：低血时进入 12 秒虚影窗口（P19-11：7→12，有道具臂续航补偿）
    ghostThreshold: 0.28, // 幽灵帆触发血量阈值
    vortexRadius: 190,    // 漩涡瓶：临时漩涡半径
    vortexTime: 6.0,      // 漩涡瓶：持续 6 秒
    vortexPull: 250,      // 漩涡瓶：对鱼的向心拉力
    hornRadius: 400,      // 海怪号角：惊散范围
    hornScare: 3.2,       // 鱼群恐惧时长
    // §8.1 信息类：海鸟侦察（高亮资源/威胁）/ 雾中灯塔（照明+风暴免伤）/ 海藻斗篷（隐身反侦察）
    // 路线图 §3：道具 9 → 12（文档未定名/数值，按 §8.1 四分法补）
    raft: { heal: 1.0, time: 4.5 },        // 生存：救生筏，4.5 秒持续回复 100%
    sonar: { time: 10 },                  // 信息：威胁透视时长（P19-10 并入「海鸟侦察」，数值不动）
    stasis: { radius: 300, time: 1.8, slow: 3.4 }, // 干扰：静滞网冻结 1.8 秒
    reconTime: 6,
    lightTime: 3,
    lightRadius: 330,
    cloakTime: 6,
    // P18-B4 四件新道具（机制/决策/联动，不是纯数值）
    // 焦油罐：前方抛焦油区，鱼群减速并挂油污；遇火/超载火药转为火海
    tar: { throwDist: 90, radius: 140, time: 6.0, slow: 0.45, burnTime: 3.0, burnDps: 5.5, burnTick: 0.5 },
    // 声饵铃：抛出固定声饵 4 秒，范围内鱼群改扑声饵；结束时震散并打湿
    bell: { throwDist: 180, radius: 460, time: 4.0, pulseRadius: 210, scare: 1.1, wet: 4.0 },
    // 拖钩索：把船头前锥内最近的 3 条鱼钩到船首并定身/打湿（面向与站位决定收益）
    // pass-2：实测 24 局自然使用仅 8 局命中（前锥 0.55rad 太窄）；放宽到 0.75rad/360px，
    // 仍要求面向船头，保留「转舵对准」的决策代价。
    grapple: { range: 360, halfAngle: 0.75, max: 3, stun: 1.2, wet: 4.0, landDist: 58, spread: 26 },
    // 定海锚：2.2 秒不能移动，持续把船周鱼群吸近并减速；结束时震开打湿
    moor: { time: 2.2, radius: 210, pull: 150, slow: 0.5, repel: 120, wet: 3.0 },
    waveEvery: 16,        // P18-B6R：20→16（有道具臂续航补偿；无道具臂 maxCarry=0 不拾取，仅回到 89–93）
    waveCount: 3,         // 每波数量（有道具侧续航补偿，无道具侧不受影响）
    maxWaves: 6,          // 一局最多 6 波（组合可玩与供给的折中）
    // 道具组合（§8 扩展）：同一窗口内连续使用两件道具，触发组合效果（不是简单叠加数值）
    comboWindow: 7,       // 连续使用判定窗口（秒）
    combo: {
      // 火药 + 漩涡瓶：漩涡被点燃，持续灼烧圈内鱼群
      fireVortex: { dps: 6, tick: 0.4 },
      // 静滞网 + 漩涡瓶：漩涡冻结，圈内鱼群持续减速/冻结
      iceVortex: { slow: 0.6, freeze: 0.35, tick: 0.5 },
      // 顺风旗 + 漩涡瓶：疾风漩涡，吸力/半径大幅提升（聚怪工具）
      windVortex: { pull: 1.5, radius: 1.12 },
      // 海怪号角 + 漩涡瓶：惊涛漩涡，把鱼向外推开并惊散（清场/开路）
      tideVortex: { push: 210, scare: 1.2, radius: 1.1 },
      // 修理包 + 救生筏：急救——把救生筏剩余回复量一次性兑现，并清掉持续回复
      firstAid: { minRaft: 0.15 }, // 救生筏剩余至少 15% 才值得触发，避免误吃掉开场 HoT
    },
    // 组合可发现性：持有两件可组合道具时提示配方（键为排序后的 kind 对）
    comboHint: {
      'powder+vortex': '烈焰漩涡',
      'sail+vortex': '疾风漩涡',
      'stasis+vortex': '冰封漩涡',
      'horn+vortex': '惊涛漩涡',
      'raft+repair': '急救',
      'powder+tar': '火海',
      'bell+vortex': '聚渔漩涡',
    },
  },

  // 反馈层（§5.4 / P18-C1）
  feedback: {
    killNumberSize: 15,    // 小怪小数字
    killNumberLife: 0.7,
    vignetteAlpha: 0.42,   // 暗角（暗黑质感）
    grainAlpha: 0.05,      // 胶片颗粒
    // 命中强度分级：轻（<30）/ 中（30-69）/ 重（≥70 或精英死亡）
    // 只在中/重档顿帧与震屏，避免机关枪式小伤害把画面抖散
    hitStop: [0, 0.028, 0.055],   // 顿帧时长（秒）
    hitShake: [0, 1.4, 3.2],      // 震屏幅度（像素）
    hitKnock: [0, 5, 10],         // 击退位移（世界像素）
    hitScare: [0, 0.15, 0.24],    // 击退后逃离时长（秒）
    // P18-C1 硬上限：任何武器/连击/设置都不能越过（分级实测见 js/feedback.js）
    caps: {
      hitstop: 0.06,        // 单次顿帧上限（P21-08 v1.1：重击 30–60ms、总时长受控 ≤60ms）
      hitShake: 6.5,        // 单次命中屏震上限（像素）
      screenShake: 16,      // 镜头总震幅上限（像素）
      knock: 42,            // 击退位移上限（世界像素，含武器特性击退）
      genericKnock: 14,     // 通用命中击退上限（世界像素）
      hitFlash: 0.06,       // 鱼体命中白闪上限（秒，AC-HIT-05 60ms）
      floaters: 24,         // 同屏飘字总上限
      hitFloaters: 12,      // 同屏伤害数字上限（连续命中不糊屏）
      impacts: 8,           // 同屏命中冲击形上限
      kick: 4,              // 镜头定向后坐上限（像素）
      punch: 0.08,          // 镜头缩放脉冲上限
    },
    // 低特效档 / 降低震动档的额外预算
    reduced: {
      hitFloaters: 8,
      impacts: 4,
      shakeScale: 0.35,
      hitstopScale: 0.4,
      flashScale: 0.4,
      knockScale: 0.35,
    },
  },

  // P21-08 连杀潮涌（Tide Surge）：2.5–3 秒内连杀累积，达阈值自动进入 3–5 秒强化。
  // 只在玩家主动冲进鱼群连续击杀时触发；不新增按钮，不提供无敌/硬控。
  surge: {
    window: 2.8,          // 连杀窗口（秒）
    threshold: 10,        // 首次触发阈值（建议 10 杀）
    thresholdStep: 12,    // 第 2/3 次阈值递增（10→22→34），把潮涌摊到中后段而不是开局连触
    duration: 3.8,        // 潮涌持续（秒，3–5 秒区间）
    cooldown: 3.0,        // 结束后的退潮冷却（秒），期间不计连杀
    minTime: 8,           // 开局 8 秒后才开始计潮涌（避免出生首轮炮误触）
    maxPerRun: 3,         // 每局最多触发 3 次（避免成为全程常驻/唯一获胜方式）
    fireRateMul: 0.72,    // 潮涌期间舷炮装填间隔 ×0.72（射速约 +39%）
    pierceAdd: 1,         // 潮涌期间舷炮炮弹额外穿透 +1 个目标
    speedBonus: 0.12,     // 潮涌期间航速 +12%
    clearRadius: 150,     // 触发瞬间清场水波半径（只伤普通鱼，不控 BOSS/精英）
    clearDamage: 52,      // 清场水波伤害
    clearKnock: 26,       // 清场水波击退（不附带眩晕/减速）
    hitstop: 0.05,        // 触发瞬间短顿帧
    shake: 4.5,
  },

  // 摄像机
  camera: {
    // 基础视野整体拉远：1.75 → 1.45 → 1.33 → 1.20 → 1.08 → 0.95（累计可视半径 +84%）。
    // 真机反馈"船跑得太快"本质是屏幕上的流速太快——拉远镜头比降极速更安全（不动碰撞与平衡）。
    // 0.95 + growth.stages[0].scale 0.56：开局船体约 1/8 屏高，视野里能同时看到两三个鱼群。
    zoom: 0.95,
    // 「瞭望台」船坞升级：每级再扩 9% 可视半径，最多 3 级（受可读性与性能约束封顶）
    lookoutPer: 0.09,
    lookoutMax: 3,
    lerp: 3.9,           // 跟随平滑系数（原 4.8）：阻尼更强，不抖动
    lookahead: 0.36,     // 朝速度方向预瞄比例（原 0.25）
    lookMax: 120,        // 预瞄位移上限（像素，原 90）
    lookDamp: 3.4,       // 预瞄向量的阻尼（原 3.6）：更柔和，避免高速转向时镜头甩动
    spawnMargin: 300,    // 出生点距世界边缘的最小距离（必须大于雾墙宽度+船体）
    kickDamp: 16,        // 开火后坐偏移的衰减速度
    fireShake: 0.9,      // 普通炮击震感（像素）
    fireShakeEvo: 1.6,   // 进化炮震感
    firePunch: 0.006,    // 普通炮击镜头缩放脉冲（6‰，只做"推一下"）
    firePunchEvo: 0.012, // 进化炮缩放脉冲
  },

  // 摇杆（移动端操作：左下虚拟摇杆）
  joystick: {
    radius: 68,
    knobRadius: 30,
    deadZone: 14,        // 径向死区（原 8；手指微抖不再推船）
    curve: 1.35,         // 兼容旧接口（未给 curveSeg 时使用）
    // 三段触控曲线：[输入比例, 输出推力]
    //  0~34%：轻推微调（只给 16% 推力，贴船/绕礁石不冲过头）
    //  34~72%：正常巡航（62% 左右，日常走位）
    //  72~100%：重推才全速（最后 28% 行程给足极速）
    curveSeg: [[0, 0], [0.34, 0.16], [0.72, 0.62], [1, 1]],
  },

  // 第二 BOSS（路线图 §3：沉船母巢——召唤/地形；与深海巨兽按种子二选一）
  // 文档只给机制方向，具体数值按现有 BOSS 量级推，后续实测再调
  bossNest: {
    name: '沉船母巢',
    hp: 300,
    summonCount: 3,        // 每个力竭窗口的召唤批次数量
    summonEvery: 0.95,     // 召唤间隔
    summonMax: 2,          // 每个力竭窗口最多召唤批次
    summonKind: 'herring', // 母巢吐出的群体鲱鱼
    summonCap: 46,         // 场上鱼数达到此值不再召唤（性能预算）
    coreRadius: 100,       // 力竭时贴近核心的额外伤害半径（风险换收益）
    coreMul: 1.45,         // 核心暴露伤害倍率：逼玩家在"清小怪"与"抢核心"间取舍
  },

  // 第六步：收尾勾 BOSS（§5.3 2:50 深海巨兽上涌 / 附录待补）
  // 站桩巨兽：破水横扫逼迫走位，扫完力竭贴身才能造成伤害（击杀高收益）
  boss: {
    at: 140,             // P19-03：2:20 上涌（落在 2:15–2:30 Boss 入场窗口；原 2:45.5 只留 10s 收尾）
    riseTime: 1.2,       // 上涌预警（水下巨影+漩涡）
    hp: 240,
    sweeps: 3,           // 上涌期横扫次数
    sweepInterval: 2.4,  // 两次横扫间隔
    telegraph: 0.9,      // 横扫前摇（红色扇区预警）
    strike: 0.3,         // 横扫命中判定时长
    recover: 1.6,        // 力竭窗口（贴身输出；与原版相同，收尾窗 2.88s 不变，靠上涌提前多拿窗口）
    sweepRadius: 320,
    innerRadius: 70,
    sweepArc: 1.15,      // 横扫扇区半角（rad）
    damage: 7,
    turnSpeed: 1.6,      // 横扫扫过的角速度
    exhaustedDps: 50,    // 力竭时玩家贴身 DPS（BOSS 斩杀与站桩风险的折中）
    exhaustedRadius: 240,
    score: 800,
    relics: 40,
    shake: 16,
    // 触手变地形（附录待补）：上涌时在巨兽四周竖起触手岩柱，挡路+挤压+撞伤
    tentacles: 3,          // 触手数量
    tentacleRing: [150, 250], // 触手离巨兽中心的距离范围
    tentacleRadius: 30,    // 触手碰撞半径（作为临时礁石，真正挡住船）
    tentacleDamage: 2,     // 撞上触手的伤害（有冷却，不连续糊伤害）
    tentacleHitCd: 1.1,
    tentacleSink: 1.3,     // 巨兽死亡/离开时触手沉没动画时长
    // 二阶段：血量过半后暴怒——多两轮横扫、前摇更短、再立两条触手
    enrageAt: 0.42,        // 血量比例低于此值触发（只在力竭窗口掉血）
    enrageSweeps: 2,
    enrageTelegraph: 0.6,  // 暴怒后前摇（原 telegraph 见 §9）
    enrageTentacles: 2,
    enrageTurnMul: 1.4,
  },

  // 第六步：商业化（§10 复活 / 刷新技能 / 奖励加成）
  // unitId 为空 = 广告未配置：所有看广告入口灰显，绝不白送奖励
  ads: {
    unitId: '',
    reviveHp: 0.5,       // 广告复活：50% 船体
    reviveInvincible: 3, // 复活后 3 秒无敌
  },

  // 上线观测（事件埋点 + 崩溃上报）
  // endpoint 留空 = 只写本地队列不发送；enabled=false 可后台整体关闭（也可本地 nuchaogufan_tlm_off）
  telemetry: {
    enabled: true,
    endpoint: '',
    app: 'ocean-roguelike',
    version: '0.5.0',
    batchSize: 20,
    flushMs: 10000,
    maxQueue: 200,
  },

  // 调试开关（正式体验默认关闭；排查问题再打开）
  debug: {
    showStats: false,
  },
};
