
export const CONFIG = {
  
  world: {
    width: 3200,
    height: 2400,
  },

  
  sea: {
    layers: [
      { amp: 17, wavelength: 620, speed: 16, dirX: 1.0, dirY: -0.35 },
      { amp: 11, wavelength: 340, speed: 30, dirX: 0.86, dirY: 0.5 },
      { amp: 7, wavelength: 190, speed: 46, dirX: 1.0, dirY: 0.25 },
      { amp: 3, wavelength: 74, speed: 60, dirX: 0.9, dirY: 0.44 },
      { amp: 1.8, wavelength: 41, speed: 80, dirX: 0.7, dirY: -0.7 },
    ],
    steepness: 22,         
    pushForce: 2700,       
    rideBoost: 0.26,       
    surgeRate: 0.8,        
    
    wind: {
      baseAngle: 0.62,     
      veerAmp: 0.34,       
      veerPeriod: 54,      
      gustAmp: 0.22,       
      gustPeriod: 17,      
      turnRate: 0.55,      
    },
    
    current: {
      widthScale: 1.0,     
      pushScale: 1.0,      
      streakAlpha: 0.5,    
    },
    
    jump: {
      speedMin: 0.68,      
      chargeTime: 1.4,     
      airTime: 0.85,       
      cooldown: 1.0,       
      decay: 0.5,          
      height: 30,          
      radius: 118,         
      damage: 18,
      knock: 26,           
      shake: 7,
    },
  },

  
  fog: {
    width: 180,        
    slow: 0.62,        
    items: 3,          
    reveal: 300,       
    drift: 12,         
  },

  
  depth: {
    ringNoiseAmp: 0.16,    
  },

  
  seabed: {
    resolution: 0.25,      
    sandColor: '#5f5844',  
    siltColor: '#2b3736',  
    abyssColor: '#04090f', 
    rockColor: '#1a2226',
    grassColor: '#14302a',
    wreckColor: '#2a1e12',
    rippleStrength: 5,     
    grassClusters: 60,
    shells: 46,
  },

  
  
  ocean: {
    sunDir: [-0.42, 0.55, -0.30],
    sunColor: { r: 236, g: 226, b: 202 },
    
    waterColor: { r: 12, g: 46, b: 66 },
    skyTop: { r: 26, g: 52, b: 72 },
    skyHorizon: { r: 16, g: 34, b: 48 },
    fogColor: { r: 7, g: 20, b: 30 },
    daylight: 0.46,        
    roughness: 0.34,       
    thicknessScale: 54,    
    refract: 220,          
    fogK: 0.00075,
    absorb: { r: 0.29, g: 0.065, b: 0.045 }, 
    foamColor: { r: 158, g: 184, b: 180 },    
    exposure: 0.92,
    
    biomes: {
      reef: { tint: { r: 36, g: 80, b: 88 }, k: 0.22 },        
      strait: { tint: { r: 28, g: 66, b: 82 }, k: 0.24 },      
      graveyard: { tint: { r: 48, g: 66, b: 58 }, k: 0.28 },   
      abyss: { tint: { r: 16, g: 34, b: 52 }, k: 0.30 },       
    },
  },

  
  

  
  sealife: {
    schools: 8,            
    schoolMin: 6,
    schoolMax: 13,
    jellyfish: 4,          
    bubbles: 14,           
    giantInterval: 24,     
    giantLife: 6.0,
    giantSpeed: 120,
  },

  
  shark: {
    cooldown: 16,          
    approachTime: 2.2,     
    chargeTime: 0.95,      
    breachTime: 0.55,      
    diveTime: 1.5,         
    speedApproach: 132,
    speedCharge: 360,
    damage: 16,            
    hitRadius: 54,
    shake: 16,
    spawnDist: [420, 620],
    
    curve: [
      { speed: 1.00, dmg: 1.00, cd: 1.00 },
      { speed: 1.05, dmg: 1.04, cd: 0.92 },
      { speed: 1.10, dmg: 1.10, cd: 0.84 },
      { speed: 1.14, dmg: 1.16, cd: 0.76 },
      { speed: 1.18, dmg: 1.24, cd: 0.68 },
    ],
  },

  
  ship: {
    radius: 22,          
    hullLength: 86,
    hullWidth: 34,
    
    
    accel: 370,
    maxSpeed: 150,
    drag: 1.6,           
    turnRate: 12,        
    turnMax: 11.5,       
    turnGain: 14,        
    turnInertia: 11,     
    turnBrake: 0.34,     
    bankK: 0.028,        
    bankMax: 0.24,       
    rollWaveK: 4,        
    rollMax: 0.22,       
    wakeRate: 0.05,      
    hp: 116,
    dmgTaken: 0.90,      
    regen: 0.26,         
    
    lastStand: { from: 135, hp: 0.26, invincible: 0.8 }, 
    
    
    attrition: { from: 55, dps: 1.35, ramp: -0.48 },
    
    skins: [
      { name: '原木', trim: '#d8b978', glow: 0 },
      { name: '青铜', trim: '#8fd8c4', glow: 0.22 },
      { name: '深渊', trim: '#b07de0', glow: 0.3 },
      { name: '赤金', trim: '#ffcf6a', glow: 0.38 },
    ],
    
    
    
    growth: {
      maxStage: 3,
      startCap: 2,
      
      
      
      
      stages: [
        { name: '胚船', scale: 0.56, radius: 16, parts: [] },
        { name: '加固', scale: 0.84, radius: 19, parts: ['舷侧炮位', '撞角'] },
        { name: '成型', scale: 1.12, radius: 22, parts: ['帆索', '舵轮', '甲板灯'] },
      ],
      
      level: [1, 4, 9],
      keel: [0, 1, 2],
      banner: {
        2: '船肋加固 · 舷炮就位',
        3: '帆索张满 · 舵轮就位',
      },
      bannerColor: '#ffd98e',
    },
  },

  
  cannon: {
    interval: 1.0,       
    bulletSpeed: 560,
    bulletLife: 1.1,     
    bulletRadius: 7,
    splashRadius: 24,    
    blastTime: 0.18,
    damage: 12,
    perSide: 1,          
    muzzleFlashTime: 0.08,
  },

  
  
  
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

  
  
  pressure: [
    { t: 0, name: '平静', spawnRate: 2.2, cap: 18, speed: 1.00, dmg: 1.00, wave: 1.00 },
    { t: 40, name: '起浪', spawnRate: 3.6, cap: 30, speed: 1.05, dmg: 1.03, wave: 1.22 },
    { t: 90, name: '加压', spawnRate: 4.8, cap: 40, speed: 1.09, dmg: 1.11, wave: 1.45 },
    { t: 130, name: '神化', spawnRate: 5.6, cap: 46, speed: 1.13, dmg: 1.15, wave: 1.80 },
    { t: 170, name: '收尾', spawnRate: 6.2, cap: 52, speed: 1.17, dmg: 1.21, wave: 2.10 },
  ],

  
  progression: {
    
    
    xpBase: 50,       
    xpGrowth: 1.14,   
    maxLevel: 18,
    picksPerLevel: 1, 
    repairCap: 1,     
    killXp: 1,        
    
    
    
    
    
    levelXpMul: [0.55, 0.46, 0.58, 0.55, 0.58, 0.62, 0.95, 1.25, 1.4, 3.0],
    
    orb: {
      magnetRadius: 130,   
      earlyMagnetUntil: 40, 
      earlyMagnetBonus: 40, 
      magnetSpeed: 330,    
      pickupRadius: 20,    
      life: 26,            
      max: 140,            
      capMerge: 999,       
    },
    levelPause: true,
  },

  
  
  buildFocus: {
    
    
    
    slots: { weapons: 4, passives: 3 },
    
    loadoutMax: 2,
    focusChoices: 2,      
    
    newWeaponWeight: 1.8, newWeapons: ['cleaver', 'tether', 'ricochet', 'frostlance', 'tidestele'],
    
    passives: ['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'ember', 'undertow', 'barnacle'],
    
    archetypes: {
      gunner: ['lightning', 'ballista', 'frostlance', 'loader', 'compass', 'ram', 'keel'],
      summon: ['dolphin', 'tentacle', 'whalesong', 'school'],
      
      newgear: ['depthcharge', 'mine', 'beacon', 'ballista', 'whalesong', 'keel', 'tide', 'compass', 'school'],
      control: ['trawl', 'whirlpool', 'frost', 'beacon', 'tidestele', 'tide'],
      ram: ['charge', 'ram', 'keel'],
      lure: ['whaleoil', 'lantern', 'net', 'sail', 'ram'],
    },
  },

  
  weapons: {
    broadside: {
      name: '舷侧火炮', maxLevel: 5,
      interval: [0.60, 0.52, 0.45, 0.38, 0.32],
      damage: [6, 7, 8, 10, 11],
      shots: [2, 3, 3, 4, 5],
      spread: 0.20,
    },
    
    
    dolphin: {
      name: '海豚伙伴', maxLevel: 5,
      count: [2, 2, 3, 4, 5],
      
      damage: [19, 28, 37, 49, 64],
      speed: [360, 390, 420, 450, 480],
      aggro: [420, 460, 500, 540, 580],
      orbit: 84,          
      leash: 560,         
      hitCd: 0.40,        
    },
    
    whirlpool: {
      name: '唤潮螺', maxLevel: 5,
      interval: [3.2, 2.85, 2.5, 2.2, 1.95],
      damage: [6, 8, 10, 13, 16],
      radius: [90, 105, 120, 135, 150],
      life: [2.6, 2.8, 3.0, 3.2, 3.4],
      tick: 0.4,
      maxPools: [1, 2, 2, 3, 3],
      pull: 54,           
    },
    
    charge: {
      name: '突进冲角', maxLevel: 5,
      interval: [3.2, 2.9, 2.6, 2.3, 2.0],
      damage: [18, 23, 28, 34, 42],
      dashTime: 0.45,
      speedMul: 1.85,     
      accel: 900,         
      radius: 46,         
    },
    
    tentacle: {
      name: '章鱼幼体', maxLevel: 5,
      count: [1, 2, 3, 4, 5],
      
      damage: [13, 20, 29, 37, 48],
      radius: [130, 150, 170, 190, 210],
      tick: 1.25,
      knock: 26,
    },
    
    frost: {
      name: '寒潮领域', maxLevel: 5,
      radius: [165, 188, 210, 232, 255],
      damage: [7, 9, 13, 16, 20],
      tick: 0.45,
      slow: 0.65,
      
      
      guard: [0.02, 0.03, 0.04, 0.05, 0.06],
      guardEvo: 0.01,
    },
    
    
    mine: {
      name: '水雷', maxLevel: 5,
      interval: [1.15, 1.05, 0.95, 0.85, 0.75],
      
      damage: [72, 88, 104, 122, 146],
      radius: [118, 128, 138, 148, 162],
      arm: [0.16, 0.15, 0.14, 0.13, 0.11],
      life: [7, 7.5, 8, 8.5, 9],
      maxMines: [5, 6, 7, 8, 10],
      knock: 30,
    },
    
    beacon: {
      name: '灯塔光束', maxLevel: 5,
      damage: [19, 25, 32, 40, 50],
      length: [320, 365, 410, 455, 500],
      width: [28, 32, 36, 40, 44],
      speed: [0.9, 1.0, 1.1, 1.2, 1.3],
      tick: [0.27, 0.25, 0.23, 0.21, 0.19],
      slow: 0.45,
    },
    
    ballista: {
      name: '船首弩', maxLevel: 5,
      interval: [1.35, 1.22, 1.10, 0.98, 0.86],
      damage: [92, 118, 146, 176, 212],
      speed: [780, 820, 860, 900, 940],
      pierce: [2, 2, 3, 3, 5],
      hitRadius: 24,   
      knock: 26,
      vsShell: 1.6,   
      vsArmored: 1.35, 
    },
    
    
    whalesong: {
      name: '鲸歌', maxLevel: 5,
      interval: [2.8, 2.5, 2.25, 2.0, 1.8],
      
      damage: [36, 50, 64, 80, 100],
      radius: [200, 235, 270, 305, 340],
      speed: [260, 300, 340, 380, 420],
      fuseLock: 1.8,   
    },
    
    
    trawl: {
      name: '拖网', maxLevel: 5,
      length: [160, 184, 208, 234, 260],   
      width: [64, 74, 86, 98, 112],        
      damage: [7, 10, 13, 17, 22],         
      tick: 0.34,
      slow: 0.8,                           
      snagPull: 6,                         
      sweepLevel: 2,
      sweepMin: 3,
      sweepDmg: [0, 10, 14, 18, 24],
      sweepRadius: [70, 82, 94, 108, 124],
    },
    
    depthcharge: {
      name: '深水炸弹', maxLevel: 5,
      interval: [3.6, 3.2, 2.9, 2.6, 2.3],
      damage: [40, 53, 68, 86, 106],
      radius: [102, 116, 132, 148, 164],
      flight: [0.62, 0.58, 0.54, 0.50, 0.46], 
      fuse: 0.38,                            
      minRange: [150, 140, 130, 120, 110],   
      maxRange: 540,
      arcHalf: 1.15,                         
      clusterR: 125,                         
      knock: 42,
    },
    
    whaleoil: {
      name: '鲸油喷筒', maxLevel: 5,
      interval: [3.2, 2.9, 2.6, 2.3, 2.0],
      damage: [4, 6, 8, 10, 13],
      range: [175, 195, 215, 235, 258],
      halfAngle: [0.55, 0.60, 0.66, 0.72, 0.80], 
      slickR: [58, 66, 74, 82, 92],              
      slickTime: [2.6, 2.9, 3.2, 3.5, 3.8],
      igniteLevel: 2,
      igniteEvery: 2,
    },
    
    
    cleaver: {
      name: '斩浪斧', maxLevel: 5,
      interval: [1.18, 1.06, 0.96, 0.87, 0.78],
      damage: [25, 33, 42, 53, 65],
      range: [122, 134, 147, 160, 175],       
      arc: [0.92, 0.98, 1.04, 1.10, 1.16],    
      chargeRate: [0.58, 0.65, 0.72, 0.79, 0.86], 
      heavyAt: 0.76,                         
      heavyMul: 2.15,                        
      dashCd: 0.42,                          
      dashMul: 1.35,                         
      knock: 18,
    },
    
    tether: {
      name: '缚潮索', maxLevel: 5,
      interval: [2.5, 2.2, 1.95, 1.75, 1.55],
      range: [310, 340, 370, 400, 435],
      damage: [15, 21, 28, 36, 46],          
      tick: 0.32,
      hold: [3.1, 3.4, 3.7, 4.0, 4.3],       
      maxTargets: [2, 2, 3, 3, 4],
      anchorR: [104, 110, 116, 122, 130],    
      dragK: 7.0,                            
      slam: [18, 24, 31, 40, 51],            
      slamCd: 0.40,
      knock: 10,
      exposeAmp: 0.18,
      exposeTime: 0.45,
      bowSpread: 0.34,
    },
    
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
    // P24-20 新增：霜铳（单体/贯穿，船头定向）与镇潮碑（区域控制，船头落碑）
    frostlance: {
      name: '霜铳', maxLevel: 5,
      interval: [2.0, 1.85, 1.70, 1.55, 1.40],
      damage: [30, 40, 52, 66, 82],
      range: [320, 355, 390, 425, 465],
      width: [16, 18, 20, 22, 25],
      pierce: [3, 4, 5, 6, 8],
      slowT: [1.4, 1.6, 1.8, 2.0, 2.3],
      vsArmored: 1.35,
    },
    tidestele: {
      name: '镇潮碑', maxLevel: 5,
      interval: [3.6, 3.3, 3.0, 2.75, 2.5],
      castDist: [150, 160, 170, 180, 190],
      radius: [108, 118, 128, 140, 152],
      life: [3.2, 3.4, 3.6, 3.8, 4.0],
      damage: [9, 12, 16, 20, 25],
      tick: 0.5,
      pull: [26, 32, 38, 44, 52],
      slowT: [0.8, 0.9, 1.0, 1.1, 1.2],
      sealDmg: [26, 34, 44, 56, 70],
      sealStun: [0.9, 1.0, 1.1, 1.2, 1.4],
      maxSteles: [1, 1, 1, 2, 2],
    },
    sail: {
      name: '风帆', maxLevel: 3, desc: '航速 +6%/级；与舷炮组成进化线',
      speedBonus: [0.06, 0.12, 0.18],
    },
    
    lightning: {
      name: '引雷桅杆', maxLevel: 5,
      
      
      interval: [2.0, 1.75, 1.55, 1.35, 1.15],
      damage: [13, 17, 22, 27, 34],
      radius: 38,
      extra: [0, 1, 1, 2, 2],   
      vsEel: 1.6,               
    },
    lantern: {
      name: '照明灯笼', maxLevel: 5,
      radius: [120, 140, 165, 190, 220],
      pull: [30, 38, 46, 55, 66],
      hold: 0.60,          
      burn: [4, 5, 6, 7, 9], 
      burnTick: 0.5,
    },
    
    compass: { name: '罗盘', maxLevel: 3, desc: '雷击连锁范围 +15%/级 · Lv3 额外连锁 +1' },
    ram: {
      name: '撞角', maxLevel: 3, desc: '撞角附加撞击伤害与击退 · 冲撞附带湿身',
      hit: [0, 6, 11, 18],   
      knock: 24,            
    },
    net: {
      name: '渔网', maxLevel: 3,
      desc: '油网缠鱼：油污/燃烧中的鱼减速 · 燃烧与爆燃 +12%/级',
      per: 0.12, slowT: [0.6, 0.9, 1.2],
    },
    
    school: { name: '群游本能', maxLevel: 3, desc: '召唤物伤害 +40%/级 · 命中附带湿身', per: 0.40 },  
    tide: { name: '潮汐共鸣', maxLevel: 3, desc: '漩涡范围、寒潮伤害与湿身时长 +17%/级', per: 0.17 },
    keel: { name: '破浪龙骨', maxLevel: 3, desc: '冲撞伤害与碎冰 +20%/级', per: 0.20 },
    
    
    
    loader: { name: '舷炮装填', maxLevel: 3, desc: '舷炮击沉鱼会回填下一轮装填', refill: [0.030, 0.045, 0.065] },
    
    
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

  
  run: {
    duration: 180,       
    
    
    
    
    rhythm: {
      openingCombat: [0, 3],
      continuousKill: [3, 20],
      firstUpgrade: [20, 25],
      firstHullmodOrSecondCard: [35, 50],
      firstEvolution: [65, 80],
      eliteOrEncounter: [90, 110],
      bossEnter: [135, 150],
      evacAt: 170,
      settleAt: 180,
      openingHintFadeBy: 20,       
      openingTipLead: 0,        
      maxTargetGap: 10,            
      minPanelsBefore90: 2,       
      minEliteOrEventBefore90: 1, 
      minEvolveRateBefore90: 0.70,
    },
    evacuateAt: 170,     
    tideAt: 60,          
    vortexAt: 120,       
    
    hullPatchAt: [60, 120],
    hullPatchHeal: 0.135,
    
    surgeAt: 126,
    surgeWarnAt: 124,
    surgeDmg: 0.16,
    
    
    stormFrontAt: 130,   
    stormFrontSurge: 1.95, 
    stormAt: 160,        
    stormRadius: 430,    
    stormOffset: 320,    
    stormDps: 7,         
    shallowDrag: 2.4,    
    vortexPull: 30,      
  },

  
  meta: {
    upgrades: {
      hull:   { name: '加固船肋', desc: '最大船体 +12', max: 3, cost: [30, 60, 120], per: 12 },
      sail:   { name: '改良风帆', desc: '基础航速 +4%', max: 3, cost: [30, 60, 120], per: 0.04 },
      
      lookout: { name: '瞭望台', desc: '看得更远 · 视野 +9%', max: 3, cost: [80, 160, 280], per: 0.09 },
      powder: { name: '精炼火药', desc: '舷炮伤害 +1', max: 3, cost: [40, 80, 160], per: 1 },
      
      ballistaUnlock: { name: '船首弩架', desc: '解锁 船首弩 · 出海可选', max: 1, cost: [260] },
      lightningUnlock: { name: '引雷索具', desc: '解锁 引雷桅杆 · 出海可选', max: 1, cost: [380] },
      dolphinUnlock: { name: '海豚哨', desc: '解锁 海豚伙伴 · 出海可选', max: 1, cost: [320] },
      tentacleUnlock: { name: '幼体卵', desc: '解锁 章鱼幼体 · 出海可选', max: 1, cost: [340] },
      frostUnlock: { name: '寒潮核心', desc: '解锁 寒潮领域 · 出海可选', max: 1, cost: [360] },
      whirlpoolUnlock: { name: '唤潮螺号', desc: '解锁 唤潮螺 · 出海可选', max: 1, cost: [420] },
      cleaverUnlock: { name: '斩浪斧架', desc: '解锁 斩浪斧 · 出海可选', max: 1, cost: [300] },
      tetherUnlock: { name: '缚潮绞盘', desc: '解锁 缚潮索 · 出海可选', max: 1, cost: [340] },
      ricochetUnlock: { name: '回潮刃匣', desc: '解锁 回潮刃 · 出海可选', max: 1, cost: [380] },
      
      paint: { name: '船体涂装', desc: '解锁船体外观', max: 3, cost: [160, 280, 440] },
    },
    relicPerKill: 1,     
    relicWin: 30,        
    score: { kill: 10, level: 80, second: 5, evolve: 500, win: 1000 },
  },

  
  evolution: {
    broadsideLv: 2,
    sailLv: 1,
    weaponLv: 2,        
    passiveLv: 1,       
    
    
    
    
    
    cardGate: 60,
    
    
    cardWeight: 12,
    cardGateAfter: 100,
    cardWeightAfter: 8,
    pityAt: 80,
    fan: 5,             
    fanSpread: 0.62,
    burnDps: 6,
    burnTime: 2.5,
    burnRadius: 44,
    slowmo: 0.26,       
    shake: 10,
    
    summonCount: 1,     
    summonDmg: 1.28,    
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
    
    evoMineRadius: 1.15,     
    evoMineChain: 1,
    evoBeaconLength: 1.18,   
    evoBallistaCount: 2,     
    evoWhaleRadius: 1.2,     
    evoVortexRadius: 1.18,   
    
    evoTrawlLength: 1.18,    
    evoTrawlWidth: 1.25,     
    evoTrawlDmg: 1.3,        
    evoTrawlPull: 18,        
    evoDepthRadius: 1.15,    
    evoDepthDmg: 1.22,       
    evoDepthCount: 2,        
    evoOilRange: 1.15,       
    evoOilArc: 1.18,         
    evoOilDmg: 1.25,         
    evoOilPools: 2,          
    
    evoCleaverDmg: 1.25,     
    evoCleaverRange: 1.12,   
    evoCleaverWave: 0.85,    
    evoCleaverWaveRange: 190,
    evoTetherTargets: 1,     
    evoTetherSlam: 1.55,     
    evoTetherOrbit: 1.1,     
    evoRicochetCount: 2,     
    evoRicochetBounce: 2,    
    evoRicochetBurst: 1.35,  
    evoRicochetRadius: 1.22, 
    
    
    evoBallistaHuntDmg: 2.2,     
    evoBallistaHuntRange: 1.15,  
    evoBallistaHuntArc: 0.95,    
    evoBallistaHuntRoot: 1.4,    
    evoBallistaHuntPierce: 2,    
    
    evoMineCastMin: 90,
    evoMineCastMax: 310,
    evoMineCastArc: 1.05,        
    evoMineCastArm: 0.12,        
    evoMineCastRadius: 1.2,
    evoMineCastDmg: 1.35,
    evoMineCastWet: 2,
    evoMineCastKnock: 46,
    evoMineCastRetry: 0.22,      
    
    evoWhaleBranchRadius: 1.16,
    evoWhaleBranchDmg: 1.05,
    evoWhaleBranchPull: 0.52,    
    evoWhaleBranchSlow: 0.9,     
    
    
    evoBroadsideBranchDmg: 1.15,
    evoBroadsideBranchShots: 5,
    evoBroadsideBranchSpread: 0.55,
    evoBroadsideBranchPierce: 4,
    evoBroadsideBranchHitMul: 1.8,
    evoBroadsideBranchIntervalMul: 1.22,
    evoBroadsideBranchSpeedMul: 1.3,
    evoBroadsideBranchKnock: 44,
    evoBroadsideBranchSlow: 0.62,
    evoBroadsideBranchSplash: 0.32,
    evoBroadsideBranchSplashR: 70,
    
    evoChargeBranchDmg: 1.45,
    evoChargeBranchOutTime: 0.95,
    evoChargeBranchReturnTime: 0.95,
    
    evoBeaconBranchLength: 1.4,
    evoBeaconBranchWidthMul: 0.84,
    evoBeaconBranchDmg: 2.0,
    evoBeaconBranchTickMul: 0.8,
    evoBeaconBranchAimSpeed: 5.2,
    
    evoDolphinBranchDmg: 1.55,
    evoDolphinBranchSpeedMul: 1.45,
    evoDolphinBranchRangeMul: 1.2,
    evoDolphinBranchCd: 1.0,
    evoDolphinBranchRadius: 22,
    evoDolphinBranchStagger: 0.28,
    // P24-20 新武器进化：冰河贯潮 / 双碑镇海
    evoFrostLanceDmg: 1.35,
    evoFrostLanceLen: 1.15,
    evoFrostLancePierce: 99,
    evoFrostLanceSplash: 46,
    evoFrostLanceSplashDmg: 0.55,
    evoTidesteleCount: 2,
    evoTidesteleRadius: 1.2,
    evoTidesteleSealDmg: 1.3,
    evoTidesteleFreeze: 0.8,
  },

  
  hullmods: {
    slots: [3, 7],             
    ramBow: { dmg: 14, cd: 1.0, knock: 28, bowReach: 1.15, dashMul: 2 },
    winchHook: { interval: 4.0, range: 280, pullTo: 110, stun: 0.9, bossSlow: 1.5, dmg: 8 },
    launchDeck: { radius: 165, knock: 80, dmg: 16, cd: 0.8 },
    squallSail: { window: 1.2, speed: 0.24, wakeTime: 1.6, wakeR: 58, push: 32, drop: 0.14 },
    counterPlating: { radius: 170, dmg: 18, knock: 34, cd: 2.4, heal: 0.03 },
    ramBroadside: { cd: 1.5, reach: 96, arc: 1.15 },
    wakeRudder: { life: 2.2, r: 64, slow: 0.65, slowT: 0.5, pull: 22, drop: 0.12, max: 18 },
    anchorPulse: { still: 0.7, radius: 190, stun: 1.0, dmg: 16, cd: 4.0, heal: 0.035 },
  },

  
  fish: {
    count: 24,           
    radius: 10,
    wanderSpeed: 55,
    chaseSpeed: 110,
    aggroRange: 900,     
    orbitRadius: 118,    
    orbitSpeed: 94,
    dashSpeedMul: 1.22,
    dashTime: 0.60,
    dashWindup: 0.28,    
    dashRest: [1.6, 3.2],
    hp: 16,
    touchDamage: 6,      
    
    
    kinds: {
      common:  { name: '游鱼',   w: [70, 46, 34, 26, 22], radius: 1.0,  hp: 1.0,  speed: 1.0, dmg: 1.0, xp: 1 },
      swift:   { name: '梭鱼',   w: [30, 22, 18, 14, 12], radius: 0.74, hp: 0.55, speed: 1.48, dmg: 0.7, xp: 1 },
      armored: { name: '铁甲鱼', w: [0, 12, 18, 20, 20],  radius: 1.52, hp: 3.1,  speed: 0.68, dmg: 1.8, xp: 4 },
      
      poison:  { name: '毒刺鱼', w: [0, 8, 10, 11, 11],   radius: 0.86, hp: 0.9, speed: 1.05, dmg: 0.5, xp: 2, poison: { dps: 2.4, time: 3.2 } },
      
      
      
      
      puffer:  { name: '爆裂河豚', w: [0, 6, 9, 11, 12],  radius: 1.35, hp: 1.8, speed: 0.72, dmg: 1.6, xp: 3, puff: { range: 205, fuse: 2.2, radius: 96, damage: 11, fishDamage: 11 } },
      
      
      eel:     { name: '电鳗',   w: [0, 4, 7, 10, 11],    radius: 1.05, hp: 1.3, speed: 1.0,  dmg: 1.1, xp: 3, zap: { shock: 0.9 } },
      
      angler:  { name: '灯鮟鱇', w: [0, 3, 5, 8, 10],     radius: 1.2,  hp: 2.0, speed: 0.78, dmg: 1.4, xp: 4, lure: { range: 250, radius: 190, pull: 58, damage: 3, cd: 4.0, charge: 0.7 } },
      
      herring: { name: '群体鲱鱼', w: [0, 20, 17, 13, 10],  radius: 0.58, hp: 0.26, speed: 1.32, dmg: 0.45, xp: 1 },
      
      elite:   { name: '精英鲈', w: [0, 0, 2, 5, 9],      radius: 2.10, hp: 7.0,  speed: 0.80, dmg: 2.2, xp: 9, elite: true },
      
      
      rammer:  { name: '裂礁鱼', w: [0, 0, 8, 12, 14],    radius: 1.45, hp: 2.4,  speed: 0.82, dmg: 1.7, xp: 4 },
      
      siphon:  { name: '潮喷贝', w: [0, 2, 7, 10, 12],    radius: 1.15, hp: 1.6,  speed: 0.66, dmg: 1.0, xp: 3 },
      
      herald:  { name: '鸣潮鱼', w: [0, 1, 4, 7, 9],      radius: 1.05, hp: 1.3,  speed: 0.95, dmg: 0.8, xp: 3 },
    },
    
    
    
    
    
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
    
    burst: { every: [999, 26, 22, 19, 16], count: [0, 11, 14, 17, 20] },
    
    
    squads: [
      { t: 48, name: '河豚哨群', kind: 'puffer', count: 3, formation: 'cluster', dist: [420, 520], color: '#ffb56a', tip: '鼓胀就横切拉开' },
      { t: 84, name: '电鳗纵队', kind: 'eel', count: 3, formation: 'line', dist: [430, 540], color: '#9fe8ff', tip: '被电麻会压转向，提前外切' },
      { t: 100, name: '深海伏击', kind: 'puffer', count: 4, formation: 'ring', dist: [160, 220], color: '#ff8a6a', tip: '贴身连爆，立刻横切脱离' },
      { t: 118, name: '鮟鱇诱猎队', kind: 'angler', count: 1, escort: { kind: 'puffer', count: 1 }, formation: 'cluster', dist: [440, 560], color: '#ffe08a', tip: '诱灯蓄力就冲出红圈' },
      { t: 136, name: '电鳗伏击', kind: 'eel', count: 4, formation: 'ring', dist: [170, 230], color: '#8fe0ff', tip: '被电麻会压转向，先向外切' },
      { t: 148, name: '精英护卫', kind: 'elite', count: 1, escort: { kind: 'herring', count: 4 }, formation: 'ring', dist: [460, 560], color: '#ffd98e', tip: '硬壳用船首弩，迅捷用减速' },
    ],
    touchCooldown: 1.8,  
    score: 1,
    respawnEdge: 120,    
    wobbleAmp: 0.6,      
  },

  
  mapgen: {
    
    ringInner: 0.15,     
    ringMid: 0.36,       
    spawnRing: 1.06,     
    
    rockMin: 16,
    rockMax: 22,
    rockRadiusMin: 30,
    rockRadiusMax: 58,
    rockRingBand: 0.13,  
    gapAngleSize: 0.9,   
    poissonMinDist: 120, 
    spawnSafeRadius: 300,
    
    itemPoints: 3,
    itemMinDist: 220,
    
    maxReroll: 50,
    chestFairnessRatio: 0.10, 
    spawnItemReach: 650, 
    gridCell: 80,        
  },

  
  coop: {
    spawnGap: 64,
    ropeLength: 280,      
    ropeSpeed: 0.42,      
    ropePull: 170,        
    rescueRange: 86,
    rescueTime: 3.0,      
    reviveHp: 0.5,
    monsterMul: 1.35,      
  },

  
  race: {
    buildEnd: 150,          
    stormFrom: 1500,        
    stormTo: 380,           
    stormTime: 30,          
    stormOffset: 260,       
    stormDps: 10,           
  },

  
  items: {
    pickupRadius: 90,
    maxCarry: 2,
    repair: 1.0,          
    repairGuard: 1.5,     
    sailTime: 12,         
    sailSpeed: 0.32,      
    sailWakeR: 70,
    sailWakeSlow: 0.5,
    sailWakeLife: 1.2,
    sailWakeEvery: 0.3,
    powderTime: 10,        
    powderDamage: 0.56,   
    powderPulseR: 130,
    powderPulseKnock: 26,
    powderPulseEvery: 1.5,
    ghostInvincible: 16.0, 
    ghostThreshold: 0.28, 
    ghostBurstR: 160,
    ghostBurstKnock: 60,
    vortexRadius: 260,    
    vortexTime: 6.0,      
    vortexPull: 300,      
    hornRadius: 520,      
    hornScare: 3.2,       
    hornSlow: 1.5,
    
    
    raft: { heal: 1.0, time: 3.6, pulseR: 170, pulseKnock: 55, pulseEvery: 0.7 },        
    sonar: { time: 10 },                  
    stasis: { radius: 300, time: 1.8, slow: 6.0, burst: 20 }, 
    reconTime: 6,
    reconPushR: 180,
    reconPush: 45,
    lightTime: 3,
    lightRadius: 450,
    lightSlow: 1.2,
    lightScare: 0.6,
    cloakTime: 6,
    cloakScareR: 150,
    cloakScare: 1.2,
    
    
    tar: { throwDist: 90, radius: 140, time: 6.0, slow: 0.45, burnTime: 3.5, burnDps: 9.0, burnTick: 0.5 },
    
    bell: { throwDist: 180, radius: 460, time: 4.0, pulseRadius: 280, scare: 1.1, wet: 4.0 },
    
    
    
    grapple: { range: 360, halfAngle: 0.75, max: 5, stun: 1.8, wet: 4.0, landDist: 58, spread: 26 },
    
    moor: { time: 2.6, radius: 210, pull: 230, slow: 0.5, repel: 120, wet: 3.0 },
    // P24-21 新增 4 件遗物（风险收益 / 船构筑 / 经济取舍 / 双人生存）
    bloodpact: { costPct: 0.22, time: 10, dmgBonus: 0.55, guard: 0.6 },
    shipwright: { heal: 0.20, guard: 1.2, freeEmbers: 4, dashRefund: 1 },
    painter: { base: 8, perEmpty: 7, reroll: 1 },
    moonmirror: { heal: 0.14, allyHeal: 0.12, guard: 2.2, radius: 240 },
    waveEvery: 13,        
    waveCount: 3,         
    maxWaves: 8,          
    
    comboWindow: 7,       
    combo: {
      
      fireVortex: { dps: 11, tick: 0.35 },
      
      iceVortex: { slow: 0.8, freeze: 0.58, tick: 0.5 },
      
      windVortex: { pull: 2.4, radius: 1.28 },
      
      tideVortex: { push: 320, scare: 1.8, radius: 1.22 },
      
      firstAid: { minRaft: 0.30 }, 
    },
    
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

  
  feedback: {
    killNumberSize: 15,    
    killNumberLife: 0.7,
    vignetteAlpha: 0.42,   
    grainAlpha: 0.05,      
    
    
    hitStop: [0, 0.028, 0.055],   
    hitShake: [0, 1.4, 3.2],      
    hitKnock: [0, 5, 10],         
    hitScare: [0, 0.15, 0.24],    
    
    caps: {
      hitstop: 0.06,        
      hitShake: 6.5,        
      screenShake: 16,      
      knock: 42,            
      genericKnock: 14,     
      hitFlash: 0.06,       
      floaters: 24,         
      hitFloaters: 12,      
      impacts: 8,           
      kick: 4,              
      punch: 0.08,          
    },
    
    reduced: {
      hitFloaters: 8,
      impacts: 4,
      shakeScale: 0.35,
      hitstopScale: 0.4,
      flashScale: 0.4,
      knockScale: 0.35,
    },
  },

  
  
  surge: {
    window: 2.8,          
    threshold: 9,        
    thresholdStep: 12,    
    duration: 4.0,        
    cooldown: 3.0,        
    minTime: 8,           
    maxPerRun: 3,         
    fireRateMul: 0.72,    
    pierceAdd: 1,         
    speedBonus: 0.12,     
    clearRadius: 150,     
    clearDamage: 60,      
    clearKnock: 26,       
    hitstop: 0.05,        
    shake: 4.5,
  },

  
  camera: {
    
    
    
    zoom: 0.95,
    
    lookoutPer: 0.09,
    lookoutMax: 3,
    lerp: 3.9,           
    lookahead: 0.36,     
    lookMax: 120,        
    lookDamp: 3.4,       
    spawnMargin: 300,    
    kickDamp: 16,        
    fireShake: 0.9,      
    fireShakeEvo: 1.6,   
    firePunch: 0.006,    
    firePunchEvo: 0.012, 
  },

  
  joystick: {
    radius: 68,
    knobRadius: 30,
    deadZone: 14,        
    curve: 1.35,         
    
    
    
    
    curveSeg: [[0, 0], [0.34, 0.16], [0.72, 0.62], [1, 1]],
  },

  
  
  bossNest: {
    name: '沉船母巢',
    hp: 300,
    summonCount: 3,        
    summonEvery: 0.95,     
    summonMax: 2,          
    summonKind: 'herring', 
    summonCap: 46,         
    coreRadius: 100,       
    coreMul: 1.45,         
  },

  
  
  boss: {
    at: 140,             
    riseTime: 1.2,       
    hp: 240,
    sweeps: 3,           
    sweepInterval: 2.4,  
    telegraph: 0.9,      
    strike: 0.3,         
    recover: 1.6,        
    sweepRadius: 320,
    innerRadius: 70,
    sweepArc: 1.15,      
    damage: 7,
    turnSpeed: 1.6,      
    exhaustedDps: 50,    
    exhaustedRadius: 240,
    score: 800,
    relics: 40,
    shake: 16,
    
    tentacles: 3,          
    tentacleRing: [150, 250], 
    tentacleRadius: 30,    
    tentacleDamage: 2,     
    tentacleHitCd: 1.1,
    tentacleSink: 1.3,     
    
    enrageAt: 0.42,        
    enrageSweeps: 2,
    enrageTelegraph: 0.6,  
    enrageTentacles: 2,
    enrageTurnMul: 1.4,
  },

  
  
  ads: {
    unitId: '',
    reviveHp: 0.5,       
    reviveInvincible: 3, 
  },

  
  
  telemetry: {
    enabled: true,
    endpoint: '',
    app: 'ocean-roguelike',
    version: '0.5.0',
    batchSize: 20,
    flushMs: 10000,
    maxQueue: 200,
  },

  
  debug: {
    showStats: false,
  },
};
