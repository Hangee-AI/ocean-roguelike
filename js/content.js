



import { newEliteDamageMul } from './enemyRoles.js';


export const FISH_BEHAVIOR = {
  
  swift: {
    chargeRange: 430,     
    chargeWindup: 0.46,   
    chargeTime: 0.72,
    chargeSpeed: 2.55,    
    restMul: 1.15,        
  },
  
  eel: {
    range: 340,           
    minRange: 92,         
    charge: 0.72,         
    cd: 3.4,
    damage: 5,
    shock: 0.9,
    arc: 0.30,            
  },
  
  armored: {
    braceRange: 280,
    braceTime: 0.9,
    braceCd: 3.6,
    braceMul: 0.35,       
    braceSlow: 0.12,      
    exposeTime: 1.6,      
    exposeMul: 1.35,      
  },
  
  puffer: {
    chaseMul: 1.18,
  },
  
  
  
  elite: {
    swiftDashMul: 1.25,   
    swiftRestMul: 0.62,
    shellBraceMul: 0.5,   
    shellBraceCd: 4.2,
    splitAtHp: 0.5,       
    splitChildren: 2,
    venomRadius: 92,      
    venomCd: 1.8,
    venomTime: 2.4,
    venomDps: 1.8,
    staticRadius: 105,    
    staticCharge: 1.05,
    staticCd: 4.2,
    staticRange: 210,     
    staticDamage: 4,
    staticShock: 0.8,
    tideSummonCharge: 0.95, 
    tideSummonCd: 6.5,
    tideSummonCount: 2,
    tideSummonRange: 520,
    tideSummonMax: 4,
  },
};




export const FISH_AI = {
  
  budget: { base: 3, perStage: 0.55, max: 6, near: 620 },
  
  common: {
    roleTime: [0.9, 1.7],
    intercept: 0.38,       
    flank: 0.3,            
    lead: [0.25, 1.0],     
    flankDist: 120,        
    dashWindup: 0.36,      
  },
  
  herring: {
    ring: 150,             
    slotJitter: 0.22,      
    pressAt: 1.12,         
  },
  
  swift: {
    predict: 0.62,         
    lockAt: 0.55,          
  },
  
  armored: {
    alignRange: 300,
    pressTime: 0.42,
    pressCd: 2.8,
    pressMul: 1.55,        
    pressSlowTurn: 1.5,    
  },
  
  puffer: {
    flankOff: 96,          
    boilTime: 3.0,
    boilRadius: 92,
    boilDrag: 0.9,         
  },
  
  eel: {
    boltSpeed: 330,
    boltLife: 1.6,
    boltRadius: 11,
    boltDamage: 4,
    boltShock: 0.9,
  },
  
  angler: {
    creepMul: 0.62,        
    exposeTime: 2.0,       
    exposeMul: 1.35,       
    ink: {
      minRange: 150, maxRange: 400, charge: 0.68, cd: 5.4,
      speed: 225, life: 2.0, radius: 12, damage: 2,
      puddleRadius: 78, puddleTime: 3.2, puddleDrag: 0.8,
    },
    summon: { charge: 0.8, cd: 9, count: 2, max: 4, range: 560 },
  },
  
  poison: {
    range: 300,
    minRange: 110,
    charge: 0.72,
    cd: 3.2,
    poolRadius: 40,
    poolTime: 1.4,
    poolDps: 0.65,
    poisonTime: 1.4,
    poisonDps: 0.65,
    exposeTime: 1.4,
    exposeMul: 1.35,
  },
  
  
  rammer: {
    range: 360,           
    windup: 0.95,         
    speed: 3.15,          
    time: 0.78,           
    hitMul: 1.35,         
    cd: 4.6,
    stun: 1.6,            
    stunDmgMul: 1.5,      
  },
  
  siphon: {
    range: 380,
    minRange: 190,
    charge: 0.9,
    cd: 5.8,
    radius: 94,
    zoneTime: 2.8,
    drag: 1.5,
    push: 160,
    exposeTime: 2.0,       
    exposeMul: 1.4,        
  },
  
  herald: {
    near: 230,
    far: 520,
    charge: 1.0,
    cd: 7.2,
    pulseRadius: 235,
    buffTime: 5.0,
    exposeTime: 1.8,
    exposeMul: 1.35,
    haste: 1.22,
    heal: 0.22,
    minAllies: 2,
  },
};



export function fishDamageMul(f) {
  if (!f) return 1;
  let mul = 1;
  let early = false;
  if (f.kind === 'armored') {
    if (f.brace > 0) { mul = FISH_BEHAVIOR.armored.braceMul; early = true; }
    else if ((f.armorExposeT || 0) > 0) { mul = FISH_BEHAVIOR.armored.exposeMul; early = true; }
  } else if (f.kind === 'elite' && f.affix === 'shell' && f.brace > 0) {
    mul = FISH_BEHAVIOR.elite.shellBraceMul; early = true;
  } else if (f.kind === 'rammer' && (f.stunT || 0) > 0) {
    mul = FISH_AI.rammer.stunDmgMul; early = true;
  } else if (f.kind === 'siphon' && (f.siphonExposeT || 0) > 0) {
    mul = FISH_AI.siphon.exposeMul; early = true;
  } else if (f.kind === 'angler' && (f.anglerExposeT || 0) > 0) {
    mul = FISH_AI.angler.exposeMul; early = true;
  } else if (f.kind === 'herald' && (f.heraldExposeT || 0) > 0) {
    mul = FISH_AI.herald.exposeMul; early = true;
  } else if (f.kind === 'poison' && (f.poisonExposeT || 0) > 0) {
    mul = FISH_AI.poison.exposeMul; early = true;
  } else if (f.kind === 'elite') {
    const m = newEliteDamageMul(f);
    if (m !== 1) mul = m;
  }
  if (!early && (f.barnacleT || 0) > 0) mul *= 1 + (f.barnacleAmp || 0);
  if ((f.tetherT || 0) > 0) mul *= 1 + (f.tetherAmp || 0);
  return mul;
}





export const RUN_EVENTS = {
  spawnTimes: [34, 62, 106],
  perRun: 3,
  life: 78,               
  hold: 1.15,             
  minGap: 460,            
  safeFromSpawn: 520,
  kinds: ['driftChest', 'altar', 'merchant', 'stormEye', 'survivor', 'tideBell', 'wreckCache', 'fogLamp'],
  defs: {
    driftChest: {
      name: '漂流宝箱',
      hint: '撬开或放走 · 箱底有伏击',
      color: '#ffd98e',
      radius: 62, offset: 110, ring: 52, life: 78, coreAuto: true, coreRadius: 62,
      drift: 14,                      
      ambush: { puffer: 4, herring: 5 },
      items: 2,
      score: 60,
      options: [
        {
          key: 'open', label: '撬开宝箱', color: '#ffd98e', side: -1,
          brief: '撬开 · 2 件补给 + 60 分｜箱底伏击',
          line: '宝箱开启 · 伏击鱼群扑来',
          gain: { score: 60, items: 2 },
          cost: { ambush: { puffer: 4, herring: 5 } },
        },
        {
          key: 'leave', label: '放它漂走', color: '#a0b2aa', side: 1,
          brief: '放走 · 不得分也不惹伏击',
          line: '宝箱漂远了 · 没惊动水下',
          gain: {}, cost: {},
        },
      ],
      timeoutLine: '漂流宝箱沉进浪里 · 没惊动伏击',
    },
    altar: {
      name: '沉没祭坛',
      hint: '献祭 30% 船体换永久强化 · 或绕开',
      color: '#c8a8ff',
      radius: 92, offset: 110, ring: 52, life: 78, coreAuto: true, coreRadius: 92,
      cost: 0.30,                     
      boons: ['hull', 'powder', 'speed', 'broadside'],
      options: [
        {
          key: 'sacrifice', label: '献祭 30% 船体', color: '#c8a8ff', side: -1, needHp: 0.30,
          brief: '献祭 30% 船体 · 换永久强化｜船体不足不能献',
          line: '祭坛吞下船体 · 回响升起',
          gain: {}, cost: { shipDamage: 0.30 }, effect: { boon: true },
        },
        {
          key: 'leave', label: '不碰祭坛', color: '#a0b2aa', side: 1,
          brief: '不碰 · 不扣船体，潮水会淹回供台',
          line: '没碰祭坛 · 潮水把供台淹了回去',
          gain: {}, cost: {},
        },
      ],
      timeoutLine: '潮水淹过供台 · 祭坛沉回水下',
    },
    merchant: {
      name: '商船补给',
      hint: '接货换 2 件补给 · 8 秒后有追兵',
      color: '#8fe0c0',
      radius: 112, offset: 110, ring: 52, life: 78, coreAuto: true, coreRadius: 112,
      items: 2,
      ambushDelay: 4,
      ambush: { puffer: 3, eel: 4 },
      options: [
        {
          key: 'take', label: '领取补给', color: '#8fe0c0', side: -1,
          brief: '领 2 件补给 · 4 秒后有追兵',
          line: '商船卸货 · 4 秒后有追兵',
          gain: { items: 2 },
          cost: { delayedAmbush: { delay: 4, table: { puffer: 3, eel: 4 }, text: '商船追兵赶到 · 河豚与电鳗压上来' } },
        },
        {
          key: 'leave', label: '不接货', color: '#a0b2aa', side: 1,
          brief: '不接货 · 不得补给也不惹追兵',
          line: '没接货 · 商船自己驶远',
          gain: {}, cost: {},
        },
      ],
      timeoutLine: '商船收起跳板 · 自己驶远了',
    },
    stormEye: {
      name: '风暴眼',
      hint: '驶入风暴眼抢分 · 船体持续受损',
      color: '#ff9a82',
      radius: 132,
      drift: 16,
      dps: 0.030,                     
      scoreEvery: 0.5,
      score: 7,
      announceIn: '风暴眼 · 抢分中（船体在掉）',
      announceOut: '离开风暴眼 · 停止掉血',
    },
    survivor: {
      name: '遇难船员',
      hint: '停留挂钩 · 护送到救援浮标',
      color: '#9fe8cf',
      radius: 78,
      hookRange: 116,
      escortTime: 24,
      follow: 72,
      rewardScore: 140,
      rewardItems: 1,
    },

    
    tideBell: {
      name: '潮钟浮标',
      hint: '停船敲钟，声会招鱼',
      color: '#d8c7a4',
      radius: 96, offset: 110, ring: 52, life: 70,
      variants: {
        reef: {
          id: 'tideBell/reef',
          trigger: { biome: 'reef', kind: 'tideBell', slot: 'generic' },
          name: '礁缝里的铜钟',
          hint: '停船敲钟，声会招鱼',
          appear: '退潮的礁缝里卡着一口铜钟，钟绳缠在珊瑚枝上，钟舌还沾着盐。',
          timeoutLine: '潮水退过钟身，钟舌垂下不再响',
          options: [
            {
              key: 'ringOnce', label: '敲一声', color: '#ffd98e', at: [-1, 0],
              brief: '敲一声 · 鱼群散开｜钟声传远，过会儿有鱼循声来',
              line: '钟响一声，礁缝里的鱼四散；钟绳抖了两下，礁缝外的水皮翻起一串鳞光',
              gain: { score: 45 },
              effect: { pushFish: 200 },
              cost: { delayedAmbush: { delay: 12, table: { herring: 2 }, text: '钟声传回来了 · 一队鲱鱼循声望过来' } },
            },
            {
              key: 'ringHard', label: '连敲三声', color: '#ffb0a0', at: [1, 0],
              brief: '连敲三声 · 鱼退得更远｜船舷震裂，来鱼更多',
              line: '三声撞在礁壁上，珊瑚枝里的鱼全钻了出来；船舷震出一道裂缝，退潮声里混进别的响动',
              gain: { score: 85 },
              effect: { pushFish: 280 },
              cost: {
                shipDamage: 0.05,
                delayedAmbush: { delay: 14, table: { herring: 3, puffer: 1 }, text: '钟声把礁湖里的东西都招来了 · 暗涌翻成鱼群' },
              },
            },
            {
              key: 'cutRope', label: '割绳', color: '#a0b2aa', at: [0, 1],
              brief: '割绳放流 · 不敲钟｜不得分，钟随潮漂走',
              line: '你割断钟绳，铜钟歪进水里，顺着退潮漂远了',
              gain: {}, cost: {},
            },
          ],
        },
        ice: {
          id: 'tideBell/ice',
          trigger: { biome: 'ice', kind: 'tideBell', slot: 'generic' },
          name: '冰下的吊钟',
          hint: '敲冰下钟，薄冰割船',
          appear: '冰层下悬着一口铜钟，钟口冻着一圈白霜，钟绳从冰缝里垂出来。',
          timeoutLine: '冰面重新冻住，钟声闷了回去',
          options: [
            {
              key: 'ringOnce', label: '轻敲一声', color: '#ffd98e', at: [-1, 0],
              brief: '轻敲一声 · 鱼群散开｜冰面会裂，钟声引鱼',
              line: '钟声闷在冰下，鱼群一缩；冰缝里渗出细水，远处传来划水声',
              gain: { score: 45 },
              effect: { pushFish: 200 },
              cost: { delayedAmbush: { delay: 12, table: { swift: 2 }, text: '钟声顺着冰缝走远了 · 两条梭鱼贴上来' } },
            },
            {
              key: 'ringHard', label: '砸钟三下', color: '#ffb0a0', at: [1, 0],
              brief: '砸钟三下 · 鱼退得远｜薄冰割船，追来的更多',
              line: '第三下砸穿了冰，钟声炸开；碎冰刮过船板，几条背脊贴着冰底游来',
              gain: { score: 85 },
              effect: { pushFish: 280 },
              cost: {
                shipDamage: 0.06,
                delayedAmbush: { delay: 14, table: { swift: 2, puffer: 1 }, text: '钟声炸开 · 冰下的鱼群朝这边聚' },
              },
            },
            {
              key: 'cutRope', label: '绕开冰钟', color: '#a0b2aa', at: [0, 1],
              brief: '绕开冰钟 · 不敲｜不得分，钟还吊在冰下',
              line: '你把船从冰钟旁推开，白霜下的钟舌没再动',
              gain: {}, cost: {},
            },
          ],
        },
        graveyard: {
          id: 'tideBell/graveyard',
          trigger: { biome: 'graveyard', kind: 'tideBell', slot: 'generic' },
          name: '残桅上的警钟',
          hint: '摇残桅钟，浑水招鱼',
          appear: '半截桅杆上挂着警钟，钟绳垂进浑水，钟舌还沾着泥。',
          timeoutLine: '钟绳泡软，警钟歪在桅杆上不再响',
          options: [
            {
              key: 'ringOnce', label: '摇一下', color: '#ffd98e', at: [-1, 0],
              brief: '摇一下 · 浑水鱼退开｜钟声贴着水皮走，会引东西来',
              line: '警钟晃了一下，近处的鱼沉底；浑水另一头，有几道背鳍翻上来',
              gain: { score: 45 },
              effect: { pushFish: 200 },
              cost: { delayedAmbush: { delay: 12, table: { eel: 1, herring: 2 }, text: '钟声在断板间拐了个弯 · 浑水里的东西循声游来' } },
            },
            {
              key: 'ringHard', label: '猛摇钟绳', color: '#ffb0a0', at: [1, 0],
              brief: '猛摇钟绳 · 鱼退得远｜船板被勒伤，来的更多',
              line: '钟绳勒进船舷，钟声把浑水震出一圈泥；鱼退开了，泥里却浮起更多背鳍',
              gain: { score: 85 },
              effect: { pushFish: 280 },
              cost: {
                shipDamage: 0.05,
                delayedAmbush: { delay: 14, table: { eel: 2, herring: 2 }, text: '泥水翻上来 · 警钟招来的东西到了' },
              },
            },
            {
              key: 'cutRope', label: '割断钟绳', color: '#a0b2aa', at: [0, 1],
              brief: '割断钟绳 · 不碰｜不得分，警钟沉回浑水',
              line: '钟绳一松，警钟砸进浑水，连个响都没传远',
              gain: {}, cost: {},
            },
          ],
        },
        trench: {
          id: 'tideBell/trench',
          trigger: { biome: 'trench', kind: 'tideBell', slot: 'generic' },
          name: '沟沿的告潮钟',
          hint: '敲沟沿钟，提防落石',
          appear: '沟沿立着一根旧木桩，桩上的铜钟被吸力拽得斜斜的，钟绳磨得发白。',
          timeoutLine: '吸力把钟身拽歪，钟舌贴在桩上不动了',
          options: [
            {
              key: 'ringOnce', label: '敲一声', color: '#ffd98e', at: [-1, 0],
              brief: '敲一声 · 鱼被钟声逼开｜吸力把钟声往沟底拖，有东西往上爬',
              line: '钟响一声就被沟底吞了半截，近处的鱼往外散；沟沿滚下几粒碎石',
              gain: { score: 45 },
              effect: { pushFish: 200 },
              cost: { delayedAmbush: { delay: 12, table: { poison: 2 }, text: '沟底有东西顺着钟声爬上来 · 两条毒刺鱼冒出水面' } },
            },
            {
              key: 'ringHard', label: '连敲三声', color: '#ffb0a0', at: [1, 0],
              brief: '连敲三声 · 鱼退得远｜船被吸向沟心，碎石砸舷，追来的鱼更多',
              line: '三声钟响撞进沟里，鱼群往外逃；木桩一歪，碎石砸上船板，船头被吸力拽向沟心',
              gain: { score: 85 },
              effect: { pushFish: 280 },
              cost: {
                shipDamage: 0.04,
                pullTrench: 150,
                delayedAmbush: { delay: 14, table: { poison: 2, eel: 1 }, text: '沟底的泡一串串冒上来 · 鱼群顺着吸力浮起' },
              },
            },
            {
              key: 'cutRope', label: '松绳放钟', color: '#a0b2aa', at: [0, 1],
              brief: '松绳放钟 · 不敲｜不得分，钟坠进沟底',
              line: '你松开钟绳，铜钟被吸力卷下沟沿，很快连影子都没了',
              gain: {}, cost: {},
            },
          ],
        },
        village: {
          id: 'tideBell/village',
          trigger: { biome: 'village', kind: 'tideBell', slot: 'generic' },
          name: '栈桥头的避风钟',
          hint: '敲避风钟，火星烫船',
          appear: '烧黑的栈桥头挂着一口避风钟，钟绳上还系着半截渔网。',
          timeoutLine: '潮水漫过栈桥，钟声沉进水里',
          options: [
            {
              key: 'ringOnce', label: '敲一声', color: '#ffd98e', at: [-1, 0],
              brief: '敲一声 · 浅滩的鱼散开｜火星抖落，钟声还会把鱼引回来',
              line: '钟声贴着浅滩传开，鱼群钻回芦苇；钟绳上的火星掉进水里，滋滋响',
              gain: { score: 45 },
              effect: { pushFish: 200 },
              cost: { delayedAmbush: { delay: 12, table: { herring: 3 }, text: '火星灭了，鱼群又循着钟声聚回滩边' } },
            },
            {
              key: 'ringHard', label: '连敲三声', color: '#ffb0a0', at: [1, 0],
              brief: '连敲三声 · 鱼退到滩外｜震落火星烫船板，招鱼更多',
              line: '三声钟响震得栈桥直晃，火星簌簌落在甲板上；鱼群退到滩外，又贴着桥桩聚回来',
              gain: { score: 85 },
              effect: { pushFish: 280 },
              cost: {
                shipDamage: 0.05,
                delayedAmbush: { delay: 14, table: { puffer: 1, herring: 2 }, text: '栈桥上的火星被风卷起来 · 鱼群跟着火头挤向船' },
              },
            },
            {
              key: 'cutRope', label: '解开钟绳', color: '#a0b2aa', at: [0, 1],
              brief: '解开钟绳 · 不敲｜不得分，钟落进浅滩',
              line: '你解开渔网结，避风钟滑进浅水，钟口朝下扣在沙里',
              gain: {}, cost: {},
            },
          ],
        },
      },
    },

    
    wreckCache: {
      name: '沉船暗格',
      hint: '停船撬箱，箱底有钩',
      color: '#c8a878',
      radius: 98, offset: 110, ring: 52, life: 66,
      variants: {
        reef: {
          id: 'wreckCache/reef',
          trigger: { biome: 'reef', kind: 'wreckCache', slot: 'generic' },
          name: '礁洞里的寄存箱',
          hint: '撬礁洞箱，箱底有钩',
          appear: '珊瑚洞里卡着一只木箱，箱扣缠着渔网，缝里渗出盐渍。',
          timeoutLine: '潮水灌满礁洞，箱盖自己合上了',
          options: [
            {
              key: 'pryOuter', label: '撬外板', color: '#ffd98e', at: [-1, 0],
              brief: '撬外板 · 拿一件补给｜撬棍会刮伤船板',
              line: '外板一撬就开，里面滚出一件补给；撬棍打滑，在船舷刮出一道白痕',
              gain: { score: 60, items: 1 },
              cost: { shipDamage: 0.03 },
            },
            {
              key: 'pryDeep', label: '拆暗格', color: '#ffb0a0', at: [1, 0],
              brief: '拆暗格 · 多拿一件｜船体受伤，腥水招鱼',
              line: '暗格里还压着一件货；箱底盐渍洇成一股腥水，洞外的鱼顺着味撞进来',
              gain: { score: 100, items: 2 },
              cost: {
                shipDamage: 0.06,
                delayedAmbush: { delay: 10, table: { herring: 3 }, text: '腥水散开 · 鱼群撞进珊瑚洞' },
              },
            },
            {
              key: 'backOff', label: '原样放回', color: '#a0b2aa', at: [0, 1],
              brief: '原样放回 · 不碰｜不得分，也不惹鱼',
              line: '你把网结系回去，木箱退回珊瑚洞深处',
              gain: {}, cost: {},
            },
          ],
        },
        ice: {
          id: 'wreckCache/ice',
          trigger: { biome: 'ice', kind: 'wreckCache', slot: 'generic' },
          name: '冻在冰里的行李箱',
          hint: '凿冰撬箱，冰碴割手',
          appear: '冰层里冻着一只行李箱，箱角露出半截铜扣，冰面下还有气泡。',
          timeoutLine: '冰面又冻厚一层，铜扣被埋住了',
          options: [
            {
              key: 'pryOuter', label: '凿开箱角', color: '#ffd98e', at: [-1, 0],
              brief: '凿开箱角 · 拿一件补给｜冰碴会划伤船板',
              line: '冰壳凿开一个角，箱里滑出一件补给；碎冰顺着舷边刮下去',
              gain: { score: 60, items: 1 },
              cost: { shipDamage: 0.03 },
            },
            {
              key: 'pryDeep', label: '连箱底撬起', color: '#ffb0a0', at: [1, 0],
              brief: '连箱底撬起 · 多拿一件｜冰水灌舱，鱼跟进来',
              line: '整只箱子撬出冰面，底下又掉出一件；冰水顺着裂缝灌上甲板，水下游来几条鱼',
              gain: { score: 100, items: 2 },
              cost: {
                shipDamage: 0.06,
                delayedAmbush: { delay: 10, table: { swift: 2 }, text: '冰缝里的水动了 · 梭鱼顺着裂缝游来' },
              },
            },
            {
              key: 'backOff', label: '绕开冰包', color: '#a0b2aa', at: [0, 1],
              brief: '绕开冰包 · 不碰｜不得分，箱子继续冻着',
              line: '你绕开冰包，行李箱还冻在原处，气泡慢慢往上冒',
              gain: {}, cost: {},
            },
          ],
        },
        graveyard: {
          id: 'wreckCache/graveyard',
          trigger: { biome: 'graveyard', kind: 'wreckCache', slot: 'generic' },
          name: '舱底压着的货箱',
          hint: '翻沉船舱，小心暗钩',
          appear: '半沉的货舱里卡着一只铁皮箱，箱盖被断板压住，绳子还绷着。',
          timeoutLine: '浑水漫过舱口，货箱又沉下去半截',
          options: [
            {
              key: 'pryOuter', label: '翻外板', color: '#ffd98e', at: [-1, 0],
              brief: '翻外板 · 拿一件补给｜箱沿暗钩会划船',
              line: '断板一掀，铁箱里滑出一件补给；箱沿的暗钩在你船舷划开一道口子',
              gain: { score: 60, items: 1 },
              cost: { shipDamage: 0.03 },
            },
            {
              key: 'pryDeep', label: '拖箱上甲板', color: '#ffb0a0', at: [1, 0],
              brief: '拖箱上甲板 · 多拿一件｜船体受伤，浑水里的东西围上来',
              line: '铁箱砸上甲板，底下又掉出一件；箱底拖出一片浑泥，断板后头的鱼贴了上来',
              gain: { score: 100, items: 2 },
              cost: {
                shipDamage: 0.06,
                delayedAmbush: { delay: 10, table: { eel: 1, herring: 2 }, text: '浑泥散开 · 水下的东西摸到船边' },
              },
            },
            {
              key: 'backOff', label: '把断板盖回去', color: '#a0b2aa', at: [0, 1],
              brief: '把断板盖回去 · 不碰｜不得分，箱子仍压舱底',
              line: '你把断板推回去，铁箱闷在舱底，绳子松了半寸',
              gain: {}, cost: {},
            },
          ],
        },
        trench: {
          id: 'wreckCache/trench',
          trigger: { biome: 'trench', kind: 'wreckCache', slot: 'generic' },
          name: '沟壁挂着的补给箱',
          hint: '拆沟壁箱，提防吸力',
          appear: '沟壁的断绳上挂着一只补给箱，箱底被吸力扯得直响。',
          timeoutLine: '挂绳被吸力扯断，箱子坠回了沟底',
          options: [
            {
              key: 'pryOuter', label: '解下箱盖', color: '#ffd98e', at: [-1, 0],
              brief: '解下箱盖 · 拿一件补给｜船会被吸力往沟里带',
              line: '箱盖一松，一件补给落上甲板；吸力扯着船头，往沟心滑了半步',
              gain: { score: 60, items: 1 },
              cost: { pullTrench: 110 },
            },
            {
              key: 'pryDeep', label: '连绳一起割', color: '#ffb0a0', at: [1, 0],
              brief: '连绳割下 · 多拿一件｜船被石角磕伤，沟底鱼往上涌',
              line: '你割断挂绳，箱子整只砸进船里，又滚出一件；石角磕在船舷上，沟底冒起一串气泡',
              gain: { score: 100, items: 2 },
              cost: {
                shipDamage: 0.05,
                pullTrench: 150,
                delayedAmbush: { delay: 10, table: { poison: 2, herring: 2 }, text: '沟底起了泡 · 鱼群顺着吸力浮上来' },
              },
            },
            {
              key: 'backOff', label: '松手退开', color: '#a0b2aa', at: [0, 1],
              brief: '松手退开 · 不拆｜不得分，箱子挂回沟壁',
              line: '你松开手，箱子又被吸力扯回沟壁，绳子吱呀响了两声',
              gain: {}, cost: {},
            },
          ],
        },
        village: {
          id: 'wreckCache/village',
          trigger: { biome: 'village', kind: 'wreckCache', slot: 'generic' },
          name: '塌屋下的渔具箱',
          hint: '刨塌屋箱，火星烫手',
          appear: '烧塌的高脚屋下压着一只渔具箱，箱盖还冒烟，旁边是没烧完的渔网。',
          timeoutLine: '屋梁塌下来，渔具箱被埋进灰里',
          options: [
            {
              key: 'pryOuter', label: '扒开屋板', color: '#ffd98e', at: [-1, 0],
              brief: '扒开屋板 · 拿一件补给｜火星落在船板上',
              line: '屋板一掀，箱里滚出一件补给；几点火星蹦上甲板，烫出一股焦味',
              gain: { score: 60, items: 1 },
              cost: { shipDamage: 0.03 },
            },
            {
              key: 'pryDeep', label: '把箱底拖出来', color: '#ffb0a0', at: [1, 0],
              brief: '拖出箱底 · 多拿一件｜船板被火燎伤，烟招鱼群',
              line: '箱底拖出来，底下还压着一件；火舌舔过船舷，烟柱把浅滩的鱼引了过来',
              gain: { score: 100, items: 2 },
              cost: {
                shipDamage: 0.06,
                delayedAmbush: { delay: 10, table: { puffer: 1, herring: 2 }, text: '烟柱压低 · 浅滩的鱼群顺着烟游来' },
              },
            },
            {
              key: 'backOff', label: '由它埋着', color: '#a0b2aa', at: [0, 1],
              brief: '由它埋着 · 不刨｜不得分，火自己烧完',
              line: '你退开塌屋，箱角很快被落灰盖住，只剩一点烟往外冒',
              gain: {}, cost: {},
            },
          ],
        },
      },
    },

    
    fogLamp: {
      name: '雾中浮灯',
      hint: '停船点灯，灯灭招鱼',
      color: '#9fd8ea',
      radius: 96, offset: 110, ring: 52, life: 68,
      variants: {
        reef: {
          id: 'fogLamp/reef',
          trigger: { biome: 'reef', kind: 'fogLamp', slot: 'generic' },
          name: '礁湖里的引鱼灯',
          hint: '点灯引鱼，灯灭回头',
          appear: '浅礁上漂着一盏玻璃浮灯，灯芯还湿着，灯座拴着半截麻绳。',
          timeoutLine: '灯芯被浪打湿，浮灯歪进礁缝里',
          options: [
            {
              key: 'light', label: '点亮', color: '#ffd98e', at: [-1, 0],
              brief: '点亮 · 鱼群游向灯｜灯油耗尽，鱼会掉头找船',
              line: '灯芯亮了，鱼群在灯下挤成一团；灯油熬干，它们掉头往船头游',
              gain: { score: 50 },
              effect: { lure: { radius: 250, time: 9, speed: 30 } },
              cost: { delayedAmbush: { delay: 12, table: { herring: 3 }, text: '灯油耗尽 · 被引来的鱼掉头朝船游来' } },
            },
            {
              key: 'takeWick', label: '拆下灯罩', color: '#9fd8ea', at: [1, 0],
              brief: '拆下灯罩 · 拿走一件补给｜水花会惊起鱼群',
              line: '你把灯罩拧下来揣进舱里；灯座一歪，水花溅开，鱼群立刻朝这边挤过来',
              gain: { score: 40, items: ['light'] },
              cost: { ambush: { herring: 2 } },
            },
            {
              key: 'leave', label: '不碰', color: '#a0b2aa', at: [0, 1],
              brief: '不碰 · 灯顺潮漂走｜不得分，也不招鱼',
              line: '你松开麻绳，浮灯顺着礁湖的潮水漂向缺口',
              gain: {}, cost: {},
            },
          ],
        },
        ice: {
          id: 'fogLamp/ice',
          trigger: { biome: 'ice', kind: 'fogLamp', slot: 'generic' },
          name: '冰缝里的引路灯',
          hint: '点灯聚鱼，小心灯灭',
          appear: '一块浮冰上搁着一盏铜壳灯，玻璃罩上结着霜，里头的灯芯还没湿透。',
          timeoutLine: '霜把灯芯冻住，铜灯歪进雪堆里',
          options: [
            {
              key: 'light', label: '点亮', color: '#ffd98e', at: [-1, 0],
              brief: '点亮 · 鱼群聚向灯火｜灯灭后鱼会追着船影',
              line: '铜灯亮起，冰缝里的鱼贴着光游；灯油耗尽，它们转头朝船底聚来',
              gain: { score: 50 },
              effect: { lure: { radius: 250, time: 9, speed: 30 } },
              cost: { delayedAmbush: { delay: 12, table: { swift: 2 }, text: '灯灭了 · 冰缝里的梭鱼顺着船影追来' } },
            },
            {
              key: 'takeWick', label: '拧下灯罩', color: '#9fd8ea', at: [1, 0],
              brief: '拧下灯罩 · 拿走一件补给｜破冰声惊动附近鱼群',
              line: '灯罩一拧就下，铜壳磕在冰上响了声；附近的鱼被惊动，朝船这边游来',
              gain: { score: 40, items: ['light'] },
              cost: { ambush: { swift: 1, herring: 2 } },
            },
            {
              key: 'leave', label: '不碰', color: '#a0b2aa', at: [0, 1],
              brief: '不碰 · 让灯冻在冰上｜不得分，也不惊鱼',
              line: '你没去碰那盏灯，霜又厚了一层，把玻璃罩蒙住了',
              gain: {}, cost: {},
            },
          ],
        },
        graveyard: {
          id: 'fogLamp/graveyard',
          trigger: { biome: 'graveyard', kind: 'fogLamp', slot: 'generic' },
          name: '浑水上的引魂灯',
          hint: '点灯诱鱼，灯灭反扑',
          appear: '残板上搁着一盏玻璃灯，灯油浮在水面，灯罩里缠着几根水草。',
          timeoutLine: '水草缠死灯芯，灯灭在浑水里',
          options: [
            {
              key: 'light', label: '点亮', color: '#ffd98e', at: [-1, 0],
              brief: '点亮 · 把鱼引向灯｜灯油耗完，鱼群回头找船',
              line: '灯亮在浑水上，鱼群朝光聚过去；灯油烧干那刻，它们又掉头压向船尾',
              gain: { score: 50 },
              effect: { lure: { radius: 260, time: 9, speed: 28 } },
              cost: { delayedAmbush: { delay: 12, table: { eel: 1, herring: 2 }, text: '灯油耗完 · 浑水里的鱼回头压向船尾' } },
            },
            {
              key: 'takeWick', label: '拆下灯芯', color: '#9fd8ea', at: [1, 0],
              brief: '拆下灯芯 · 拿走一件补给｜水花把附近的鱼惊起来',
              line: '你把灯芯和玻璃罩塞进舱里；灯座一翻，浑水炸开一圈浪，断板后头的鱼朝这边挤来',
              gain: { score: 40, items: ['light'] },
              cost: { ambush: { eel: 1, herring: 2 } },
            },
            {
              key: 'leave', label: '不碰', color: '#a0b2aa', at: [0, 1],
              brief: '不碰 · 灯在浑水里漂走｜不得分，也不招鱼',
              line: '你让开船头，那盏灯顺着浑水漂到断板后面去了',
              gain: {}, cost: {},
            },
          ],
        },
        trench: {
          id: 'fogLamp/trench',
          trigger: { biome: 'trench', kind: 'fogLamp', slot: 'generic' },
          name: '沟边的守夜灯',
          hint: '点灯聚鱼，灯灭招鱼',
          appear: '沟沿的岩缝里插着一盏守夜灯，灯罩被吸力压得咯咯响，灯油还是满的。',
          timeoutLine: '吸力把灯拔下沟沿，灯灭在沟底',
          options: [
            {
              key: 'light', label: '点亮', color: '#ffd98e', at: [-1, 0],
              brief: '点亮 · 鱼群绕着灯转｜灯油烧完，鱼顺着船影上来',
              line: '灯亮起来，沟边的鱼都朝灯游；灯油见底时，它们顺着吸力往船这边卷',
              gain: { score: 50 },
              effect: { lure: { radius: 260, time: 9, speed: 28 } },
              cost: { delayedAmbush: { delay: 12, table: { poison: 2 }, text: '守夜灯灭了 · 沟边的鱼顺着吸力卷向船' } },
            },
            {
              key: 'takeWick', label: '拔下灯芯', color: '#9fd8ea', at: [1, 0],
              brief: '拔下灯芯 · 拿走一件补给｜碎石砸舷，鱼群被惊起',
              line: '你把灯芯拔下来，岩缝里掉下一串碎石，砸在舷边；水下的鱼被响声惊起，朝船涌来',
              gain: { score: 40, items: ['light'] },
              cost: { shipDamage: 0.03, ambush: { poison: 2, herring: 2 } },
            },
            {
              key: 'leave', label: '不碰', color: '#a0b2aa', at: [0, 1],
              brief: '不碰 · 让灯留在沟沿｜不得分，也不引鱼',
              line: '你退回沟外，守夜灯还插在岩缝里，被吸力扯得直晃',
              gain: {}, cost: {},
            },
          ],
        },
        village: {
          id: 'fogLamp/village',
          trigger: { biome: 'village', kind: 'fogLamp', slot: 'generic' },
          name: '浅滩上的渔火灯',
          hint: '点灯引鱼，灯灭回滩',
          appear: '烧剩的栈桥桩上挂着一盏渔火灯，灯罩熏得发黑，灯芯还留着一点油。',
          timeoutLine: '浪打翻灯罩，渔火灯熄在桩边',
          options: [
            {
              key: 'light', label: '点亮', color: '#ffd98e', at: [-1, 0],
              brief: '点亮 · 鱼群游向灯火｜灯灭后鱼会转回浅滩',
              line: '灯芯亮起来，浅滩的鱼围着光打转；油尽灯暗，它们又贴着滩边往回游',
              gain: { score: 50 },
              effect: { lure: { radius: 250, time: 9, speed: 30 } },
              cost: { delayedAmbush: { delay: 12, table: { puffer: 1, herring: 2 }, text: '渔火灯灭了 · 浅滩的鱼群转回船边' } },
            },
            {
              key: 'takeWick', label: '摘下灯罩', color: '#9fd8ea', at: [1, 0],
              brief: '摘下灯罩 · 拿走一件补给｜火星烫船，鱼群惊起',
              line: '你摘下熏黑的灯罩，火星落进浅水，滋啦一声；鱼群炸开，随即贴着栈桥朝船挤来',
              gain: { score: 40, items: ['light'] },
              cost: { shipDamage: 0.03, ambush: { puffer: 1, herring: 2 } },
            },
            {
              key: 'leave', label: '不碰', color: '#a0b2aa', at: [0, 1],
              brief: '不碰 · 让灯挂在桩上｜不得分，也不惊鱼',
              line: '你没碰那盏灯，潮水漫过桩脚，灯罩在风里轻轻撞着木桩',
              gain: {}, cost: {},
            },
          ],
        },
      },
    },

    // ── P24-21 连锁事件链（两条各 3 步；选择推进才续下一幕）──
    lanternFleet1: {
      name: '灯船残骸', hint: '点亮残灯，等灯队回信', color: '#ffd98e',
      radius: 78, offset: 110, ring: 52, life: 62, coreAuto: true, coreRadius: 64,
      options: [
        {
          key: 'relight', label: '点亮残灯', color: '#ffd98e', side: -1,
          brief: '点亮残灯 · 灯队会循光而来｜灯油见底，残骸晃动',
          line: '残灯亮起，雾里传来第二声灯号；远处的海面亮起一串小光点',
          gain: { score: 30 },
          chain: { kind: 'lanternFleet2', delay: 13 },
        },
        {
          key: 'takeLamp', label: '摘灯离去', color: '#a0b2aa', side: 1,
          brief: '摘灯离去 · 拿一点分数｜灯队不会再来',
          line: '你摘了灯，雾里的灯号停在原地，慢慢暗下去',
          gain: { score: 15 }, cost: {},
        },
      ],
      timeoutLine: '残灯被雾吞没 · 灯号没有再响',
    },
    lanternFleet2: {
      name: '引航灯索', hint: '续上灯油，把灯队引过来', color: '#ffe0a0',
      radius: 78, offset: 110, ring: 52, life: 62, coreAuto: true, coreRadius: 64,
      options: [
        {
          key: 'feed', label: '续灯引航', color: '#ffd98e', side: -1,
          brief: '续灯引航 · 灯队正在靠近｜灯油灼手，船体小幅受损',
          line: '灯索绷直，雾里传来木桨划水声；三艘灯船排成一线，朝你靠来',
          gain: { score: 50 },
          cost: { shipDamage: 0.05 },
          chain: { kind: 'lanternFleet3', delay: 14 },
        },
        {
          key: 'snuff', label: '熄灯转舵', color: '#a0b2aa', side: 1,
          brief: '熄灯转舵 · 拿一件补给｜灯队散去',
          line: '你罩灭灯索，雾里的灯号迟疑片刻，掉头散了',
          gain: { score: 20, items: 1 }, cost: {},
        },
      ],
      timeoutLine: '灯索烧断 · 雾里再没有回应',
    },
    lanternFleet3: {
      name: '灯队归位', hint: '灯船列阵，接它们一程', color: '#ffd98e',
      radius: 82, offset: 110, ring: 52, life: 62, coreAuto: true, coreRadius: 70,
      options: [
        {
          key: 'escort', label: '接灯队护航', color: '#ffd98e', side: -1,
          brief: '接灯队护航 · 灯队引开鱼群并留下补给｜灯油分你一半',
          line: '三艘灯船围成半圈，灯火把近处的鱼群引开；灯队留下两件补给，缓缓沉入雾里',
          gain: { score: 120, items: 2, heal: 0.08 },
          effect: { lure: { radius: 280, time: 10, speed: 30 } },
          chainDone: 'lanternFleet',
        },
        {
          key: 'oil', label: '只取灯油', color: '#e8d8a0', side: 1,
          brief: '只取灯油 · 拿一件补给与分数｜灯队自行离开',
          line: '你从灯船队尾分走一壶灯油，灯队没有停，顺着雾漂远了',
          gain: { score: 60, items: 1 },
          chainDone: 'lanternFleet',
        },
      ],
      timeoutLine: '灯队等不到回应 · 列队驶入雾里',
    },
    whaleFall1: {
      name: '远处鲸歌', hint: '循着鲸歌靠近看看', color: '#9fd8ea',
      radius: 78, offset: 110, ring: 52, life: 62, coreAuto: true, coreRadius: 64,
      options: [
        {
          key: 'follow', label: '循声靠近', color: '#9fd8ea', side: -1,
          brief: '循声靠近 · 鲸落就在附近｜鲸歌会引来掠食鱼',
          line: '鲸歌沉下去，海面浮起一层银亮的油光；正前方的水面开始翻涌',
          gain: { score: 25 },
          cost: { delayedAmbush: { delay: 8, table: { swift: 2 }, text: '鲸歌引来了掠食鱼 · 梭鱼贴着水面追来' } },
          chain: { kind: 'whaleFall2', delay: 13 },
        },
        {
          key: 'away', label: '绕开鲸歌', color: '#a0b2aa', side: 1,
          brief: '绕开 · 拿一点分数｜不惊动水下的东西',
          line: '你转舵绕开，鲸歌在船尾越落越低，最后听不见了',
          gain: { score: 10 }, cost: {},
        },
      ],
      timeoutLine: '鲸歌沉入深海 · 水面重新平静',
    },
    whaleFall2: {
      name: '鲸落浅滩', hint: '下潜取脂或多割表层', color: '#9fd8ea',
      radius: 82, offset: 110, ring: 52, life: 62, coreAuto: true, coreRadius: 70,
      options: [
        {
          key: 'dive', label: '下潜取脂', color: '#9fd8ea', side: -1,
          brief: '下潜取脂 · 多拿补给｜暗流撞船，风险不小',
          line: '你割开鲸脂层，浓稠的白脂浮上来；暗流撞在船底，整条船猛地一沉',
          gain: { score: 55, items: 1 },
          cost: { shipDamage: 0.07, ambush: { puffer: 2, herring: 2 } },
          chain: { kind: 'whaleFall3', delay: 14 },
        },
        {
          key: 'skim', label: '只割表层', color: '#e8d8a0', side: 1,
          brief: '只割表层 · 拿一件补给｜鲸骨沉回去',
          line: '你只割了浮在水面的薄脂，鲸落缓缓沉进蓝黑色的水里',
          gain: { score: 25, items: 1 }, cost: {},
        },
      ],
      timeoutLine: '鲸落沉入暗流 · 浅滩只剩一层油光',
    },
    whaleFall3: {
      name: '鲸骨回响', hint: '鲸骨浮起，拆料或是放归', color: '#bfe8ff',
      radius: 82, offset: 110, ring: 52, life: 62, coreAuto: true, coreRadius: 70,
      options: [
        {
          key: 'salvage', label: '拆骨成舟料', color: '#9fd8ea', side: -1,
          brief: '拆骨成舟料 · 两件补给与高分｜骨屑引鱼，谨慎撤离',
          line: '你把鲸骨拆成三段拖回船边，骨屑散在水里，引来一圈细碎的水纹',
          gain: { score: 130, items: 2, heal: 0.05 },
          cost: { shipDamage: 0.04 },
          chainDone: 'whaleFall',
        },
        {
          key: 'release', label: '放归深海', color: '#a0b2aa', side: 1,
          brief: '放归深海 · 船体回复与分数｜不再惊动鲸骨',
          line: '你松开缆绳，鲸骨在微光里沉下去，海面像呼出一口长气；船体也松快了些',
          gain: { score: 70, heal: 0.12 },
          chainDone: 'whaleFall',
        },
      ],
      timeoutLine: '鲸骨沉回深海 · 回响渐渐消失',
    },
  },
};


export function runEventVariant(kind, biome) {
  const def = RUN_EVENTS.defs[kind];
  const v = def && def.variants ? def.variants[biome] : null;
  return v && v.trigger && v.trigger.biome === biome && v.trigger.kind === kind ? v : null;
}






export const BIOME_EVENTS = {
  
  reef: {
    kind: 'reefBloom',
    name: '珊瑚呼吸',
    hint: '停船贴近 · 采它或留它',
    appear: '礁盘里有东西在缓缓开合 · 活珊瑚醒了',
    color: '#ffb0a0',
    radius: 96,
    offset: 104,
    ring: 52,
    life: 64,
    options: [
      {
        key: 'harvest', label: '采下', color: '#ffd98e', side: -1,
        brief: '采下 · 换补给｜大珊瑚枯死，这片水面不再替你吃弹',
        line: '珊瑚被掰下 · 补给到手，掩体没了',
        
        echo: { delay: 18, text: '珊瑚断口塌下一块 · 浮起一只木箱', item: 'repair', score: 30 },
      },
      {
        key: 'keep', label: '留着', color: '#8fe0c0', side: 1,
        brief: '留着 · 记一点分｜珊瑚挡鱼挡弹，也挡你自己的炮',
        line: '珊瑚重新撑开 · 挡鱼挡弹，也挡你的炮',
        
        echo: { delay: 24, text: '珊瑚吸饱了水一合 · 把周围的鱼推开了', pushFish: 260, score: 20, color: '#8fe0c0' },
      },
    ],
    harvest: { score: 70, items: ['repair'], shrink: 0.4 }, 
    keep: { score: 25, coverTime: 1 },
    timeoutLine: '珊瑚合上了口 · 你什么也没取走',
  },

  
  ice: {
    kind: 'iceKnock',
    name: '冰下敲击',
    hint: '贴着冰面停住 · 砸冰或应声',
    appear: '冰下有节奏地敲了三下 · 有人还活着',
    color: '#bfeaff',
    radius: 84,
    offset: 104,
    ring: 52,
    life: 53,
    options: [
      {
        key: 'smash', label: '砸冰', color: '#ffd98e', side: -1,
        brief: '砸冰救人 · 得分与补给｜碎冰会割船',
        line: '冰面裂开 · 人捞上来了，碎冰也割了船',
        echo: { delay: 20, text: '被救的人从舱底摸出一包修理 · 顺手补了船', item: 'repair', heal: 0 },
      },
      {
        key: 'answer', label: '应声', color: '#9fe8ff', side: 1,
        brief: '隔冰应声 · 记一点分｜不伤船，但救不上人',
        line: '你在冰上敲了两下 · 冰下安静了',
        echo: { delay: 26, text: '冰下又敲了三下 · 这次轻得像叹气', score: 25, color: '#9fe8ff' },
      },
    ],
    smash: {
      score: 100, items: ['repair'], heal: 0,
      shipDamage: 0.06, push: 170, shatterRadius: 132,
      fishDamage: 26, fishSlow: 1.6, findRadius: 220,
    },
    answer: { score: 20 },
    timeoutLine: '敲击声沉下去 · 冰面重新冻实',
  },

  
  graveyard: {
    kind: 'graveDrift',
    name: '还在动的残骸',
    hint: '贴住残骸停船 · 深捞或浅捞',
    appear: '一具残骸还在动 · 缆绳绷得像有东西在拽',
    color: '#d8c08a',
    radius: 92,
    offset: 104,
    ring: 52,
    life: 59,
    options: [
      {
        key: 'deep', label: '深捞', color: '#ffd98e', side: -1,
        brief: '深捞 · 多捞些｜怨气咬船，鱼会被引过来',
        line: '捞到箱底 · 多捞了些，也把怨气带上来了',
        echo: { delay: 22, text: '怨气顺着缆绳爬上来 · 甲板缝里滚出一件补给', item: 'powder', score: 20, color: '#d8c08a' },
      },
      {
        key: 'shallow', label: '浅捞', color: '#e8d8a0', side: 1,
        brief: '浅捞 · 少捞些｜停船时鱼会围过来',
        line: '第一网出水 · 够吃，但不够本',
        echo: { delay: 25, text: '残骸又翻了个身 · 浮面漂来一点货屑', score: 35, color: '#e8d8a0' },
      },
    ],
    deep: {
      score: 90, items: 2, shipDamage: 0.06,
      lureRadius: 230, lureTime: 2.4, lureSpeed: 26,
    },
    shallow: { score: 40, items: 1 },
    timeoutLine: '残骸沉回浑水 · 连第一网都没下',
  },

  
  trench: {
    kind: 'trenchHaul',
    name: '沟底浮货',
    hint: '沟缘停船 · 趁吸力变紧前抢',
    appear: '沟底吐上一批货 · 吸力正在变紧',
    color: '#9fd8ea',
    radius: 90,
    offset: 104,
    ring: 52,
    life: 36,
    axis: 'trench',          
    options: [
      {
        key: 'grab', label: '抢货', color: '#ffd98e', side: 1,
        brief: '抢货 · 多捞些｜吸力正把你往沟心拽',
        line: '整箱拖上甲板 · 吸力还在往下拽',
        echo: { delay: 18, text: '沟底又把另一只箱子顶了上来', item: 'repair', score: 25 },
      },
      {
        key: 'skim', label: '捞浮面', color: '#9fe8ff', side: -1,
        brief: '只捞浮面 · 少捞些｜够不着底下的整箱',
        line: '只捞到浮面 · 底下的箱子沉回去了',
        echo: { delay: 24, text: '浮面又聚起一层货屑 · 够再捞一网', score: 40, color: '#9fe8ff' },
      },
    ],
    grab: { score: 90, items: 2, pullImpulse: 190 },
    skim: { score: 40, items: 1 },
    
    pull: { radius: 250, force: 70 },
    timeoutLine: '货箱沉回沟底 · 吸力替它合上了盖',
  },

  
  village: {
    kind: 'villageBlaze',
    name: '还烧着的渔屋',
    hint: '靠近火屋停船 · 闯进去或泼火',
    appear: '一间渔屋还烧着 · 火里有人拍门',
    color: '#ff9a5c',
    radius: 90,
    offset: 104,
    ring: 52,
    life: 28,
    options: [
      {
        key: 'rush', label: '闯火', color: '#ffd98e', side: -1,
        brief: '闯火救人 · 得分与补给｜火舌会卷上甲板',
        line: '人从火里出来了 · 火也顺着缆绳上了你的甲板',
        echo: { delay: 20, text: '被救的人提着水桶上来 · 甲板的火压下去了', heal: 0, color: '#ffd98e' },
      },
      {
        key: 'douse', label: '泼火', color: '#9fe8ff', side: 1,
        brief: '隔水泼火 · 保住屋子｜人救不出来',
        line: '火压下去了 · 屋里没再传出声音',
        echo: { delay: 24, text: '屋里的人拍了两下门 · 然后没声了', score: 30, color: '#9fe8ff' },
      },
    ],
    
    igniteTime: 24,         
    finishBurn: 6,          
    spreadBurn: 4.2,        
    rush: { score: 110, items: ['repair'], heal: 0, burnDps: 0.024, burnTime: 3.4 },
    douse: { score: 30, items: ['powder'] },
    timeoutLine: '屋顶烧穿 · 火借风势，点着了邻屋',
  },
};








export const BIOME_BOSSES = {
  reef: {
    name: '珊瑚礁母',
    epithet: '环礁的活体',
    
    cue: '整片环礁活了过来 · 它要把最后一个缺口封死',
    hint: '珊瑚礁柱封路 · 扇形/对向/三向礁刺+内圈震击，力竭才贴核心',
    color: '#ff9a9a', accent: '#ffd0a0',
    hp: 240, cycles: 3, enrageCycles: 2,
    riseTime: 2.0, telegraph: 1.1, enrageTelegraph: 1.0, strike: 0.32, recover: 1.9,
    damage: 7, turnSpeed: 1.5,
    
    sector: { radius: 260, inner: 64, arc: 0.92 },
    cross: { radius: 260, inner: 64, arc: 0.58, count: 2 },
    triple: { radius: 260, inner: 64, arc: 0.48, count: 3 },
    patternSeq: ['sector', 'cross', 'sector'],
    tideMove: 'triple',
    pillars: { perCycle: 2, max: 6, radius: 30, ring: [170, 260] },
    moves: {
      sector: { name: '扇形礁刺·内圈震击', tip: '见红扇区沿径向退出；内圈也会震击，只能力竭期贴核心' },
      cross: { name: '对向礁刺·内圈震击', tip: '两道扇区对向扫，站到侧面直角方向；别贴内圈' },
      triple: { name: '三向礁刺·内圈震击', tip: '三向扇区留两道缝，或躲珊瑚柱后；内圈仍会震击' },
    },
    tide: { name: '狂潮相位', line: '狂潮相位 · 三向礁刺轮转+内圈震击，站扇区缝隙或柱后，力竭再贴核心' },
    exhaustedDps: 68, exhaustedRadius: 270,
    recoverLine: '礁壳松开一道缝 · 核心就在缝里',
    enrageLine: '珊瑚柱一根根立起 · 它要把退路全封死',
    killLine: '礁母碎成珊瑚沙 · 环礁重新让开了路',
    leaveLine: '珊瑚重新合拢 · 它把缺口留给下一艘船',
    enrageAt: 0.56, score: 800, relics: 40, shake: 16,
  },
  ice: {
    name: '冰海巨鲸',
    epithet: '浮冰下的旧神',
    
    cue: '它守着最后一块不化的冰 · 冰下的船队还没走',
    hint: '浮冰作掩体 · 直线破冰冲锋 / 冰棱坠落，撞冰僵直',
    color: '#b8ecff', accent: '#eafcff',
    hp: 250, cycles: 3, enrageCycles: 2,
    riseTime: 2.0, telegraph: 1.05, enrageTelegraph: 1.0, strike: 0.75, recover: 2.0,
    damage: 8, turnSpeed: 2.0,
    charge: { length: 560, width: 96, speed: 760, stunRecover: 1.1 },
    iceFalls: { n: 4, radius: 80, spread: 150, warning: 1.05, damage: 7 },
    glacierFalls: { n: 3, radius: 76, warning: 1.05, spacing: 0.4 },
    patternSeq: ['charge', 'iceFalls', 'charge'],
    tideMove: 'glacierSurge',
    floes: { n: 3, radius: [26, 38], ring: [180, 260] },
    moves: {
      charge: { name: '破冰直线冲锋', tip: '看到冰蓝直线立刻横切，或把巨鲸引去撞浮冰' },
      iceFalls: { name: '冰棱坠落', tip: '冰圈先显形，离开落点圈再贴近输出' },
      glacierSurge: { name: '冰川奔涌', tip: '先横切冲锋线，再绕开沿路碎冰圈' },
    },
    tide: { name: '狂潮相位', line: '狂潮相位 · 冲锋沿路碎冰，先横切再绕开落点' },
    exhaustedDps: 68, exhaustedRadius: 270,
    recoverLine: '它撞碎了冰，也撞空了自己 · 趁现在贴近',
    enrageLine: '海峡又冻上一层 · 它把最后一块厚冰也撞开了',
    killLine: '它沉回冰下 · 这条海峡终于肯放船过去',
    leaveLine: '冰面重新合拢 · 它还在下面等下一支船队',
    enrageAt: 0.54, score: 800, relics: 40, shake: 16,
  },
  village: {
    name: '焚村海妖',
    epithet: '灰烬里的哭腔',
    
    cue: '烧死的人留在灰里 · 她回来点第二次火',
    hint: '火圈落点 / 火墙推进；渔屋点燃前有 1.2s 预警，力竭火势回落',
    color: '#ff9a5c', accent: '#ffe0a0',
    hp: 235, cycles: 3, enrageCycles: 2,
    riseTime: 2.0, telegraph: 1.1, enrageTelegraph: 1.0, strike: 0.4, recover: 1.9,
    damage: 6, turnSpeed: 1.6,
    fire: { circles: 3, radius: 90, spread: 120, patchTime: 4.5, patchDps: 2.2, igniteHut: 260, hutWarn: 1.2 },
    wall: { width: 78, length: 500, patchRadius: 66, patchTime: 3.2, damage: 6 },
    pyreCross: { width: 60, length: 300, patchRadius: 62, patchTime: 3.0, damage: 6 },
    patternSeq: ['fire', 'fireWall', 'fire'],
    tideMove: 'pyreCross',
    exhaustedDps: 68, exhaustedRadius: 270,
    moves: {
      fire: { name: '火圈落点', tip: '火圈先落地再燃烧；别站在燃烧渔屋红圈里' },
      fireWall: { name: '火墙推进', tip: '火墙是一条直线，横向走出墙宽再回位' },
      pyreCross: { name: '十字火墙', tip: '两道火墙交叉成十字，退到斜角安全象限；力竭火势回落' },
    },
    tide: { name: '狂潮相位', line: '狂潮相位 · 十字火墙封路；被点渔屋先亮 1.2s 红圈，退斜角象限' },
    
    recoverLine: '她烧空了 · 火势回落，贴到核心打',
    enrageLine: '渔村第二次烧起来 · 她在火里催得更急',
    killLine: '她沉回灰里 · 渔村这一夜的火烧到头了',
    leaveLine: '她沉回火里 · 渔村这一夜还没熬完',
    enrageAt: 0.57, score: 800, relics: 40, shake: 16,
  },
  graveyard: {
    name: '沉船缝合怪',
    epithet: '万船的缝合者',
    
    cue: '它把沉船缝成一具身体 · 不让任何一艘船离开',
    hint: '残骸挡弹 · 三线舷炮 / 铁锚落区，躲到残骸背后',
    color: '#c8b090', accent: '#ffe3a2',
    hp: 260, cycles: 3, enrageCycles: 2,
    riseTime: 2.0, telegraph: 1.1, enrageTelegraph: 1.0, strike: 0.45, recover: 1.95,
    damage: 7, turnSpeed: 1.2,
    volley: { rays: 3, spread: 0.55, length: 560, width: 36, blockers: true },
    tideVolley: { rays: 5, spread: 0.52, length: 560, width: 30, blockers: true },
    anchorFalls: { n: 3, radius: 80, spread: 130, warning: 1.05, damage: 7 },
    patternSeq: ['volley', 'anchor', 'volley'],
    tideMove: 'broadside',
    
    wrecks: { n: 2, swing: 0.42, push: 1.12, tween: 1.1, splash: 90, shake: 9 },
    exhaustedDps: 68, exhaustedRadius: 270,
    moves: {
      volley: { name: '三线舷炮', tip: '三条炮线有射缝，躲到残骸背后可挡弹' },
      anchor: { name: '铁锚落区', tip: '锚影先落圈，移出圈外；残骸不挡锚' },
      broadside: { name: '五线齐射', tip: '五条炮线同显，借残骸挡弹或穿扇间射缝' },
    },
    tide: { name: '狂潮相位', line: '狂潮相位 · 五线舷炮与锚落，借残骸或找射缝' },
    recoverLine: '铁链松了半圈 · 残骸背后是它的空档',
    enrageLine: '铁链绞紧 · 残骸被拖离原位，炮线换了方向',
    killLine: '缝合散开 · 墓场这一回真的沉了底',
    leaveLine: '它拖着残骸退回浑水 · 墓场还留着位置',
    enrageAt: 0.53, score: 800, relics: 40, shake: 16,
  },
  trench: {
    name: '裂谷之喉',
    epithet: '沟底的咽喉',
    
    cue: '沟底饿了太久 · 吸力就是它的呼吸',
    hint: '持续吸力拖船 · 环形冲击 / 沟底吐石',
    color: '#8fb8ff', accent: '#d8e8ff',
    hp: 245, cycles: 3, enrageCycles: 2,
    riseTime: 2.0, telegraph: 1.1, enrageTelegraph: 1.0, strike: 0.4, recover: 1.9,
    damage: 7, turnSpeed: 1.0,
    pull: { radius: 520, force: 120, telegraphMul: 1.5 },
    ring: { inner: 72, outer: 280 },
    falls: { n: 3, radius: 80, warning: 1.1, damage: 7 },
    tideFalls: { n: 4, radius: 82, warning: 1.05, damage: 7 },
    patternSeq: ['ring', 'voidFalls', 'ring'],
    tideMove: 'maelstrom',
    
    collapse: { n: 2, radius: 42, ring: [0.92, 1.05], minShip: 180, shake: 8 },
    exhaustedDps: 68, exhaustedRadius: 270,
    moves: {
      ring: { name: '环形冲击', tip: '环击只扫内圈到外圈，贴喉口或退到外圈之外' },
      voidFalls: { name: '沟底吐石', tip: '落石圈先显形，离开圈再贴近喉口' },
      maelstrom: { name: '狂潮吸噬', tip: '吸力加重且环击+落石同来：贴喉口或退到外圈之外' },
    },
    tide: { name: '狂潮相位', line: '狂潮相位 · 吸力加重 + 环击落石，贴喉口或远离沟缘' },
    recoverLine: '它吸空了一口气 · 贴近沟缘打它的喉口',
    enrageLine: '吸力陡然加重 · 沟底开始吐石',
    killLine: '咽喉合上 · 你从裂谷的呼吸里挣了出来',
    leaveLine: '它把吸力收了回去 · 沟底还在等你',
    enrageAt: 0.52, score: 800, relics: 40, shake: 16,
  },
};




export function isTrialMode(modeId) {
  const id = String(modeId || '');
  
  return id === 'endless' || id === 'boss_rush' || id === 'coop_kraken' || id === 'daily_tide' || id.startsWith('challenge:');
}

export function bossMoveMeta(type, move) {
  const def = BIOME_BOSSES[type];
  const m = def && def.moves && def.moves[move];
  return m || { name: move || '海兽攻击', tip: '看清预警线/圈再走位，别贪输出' };
}



export const FEEL = {
  
  combo: {
    window: 2.8,
    endMin: 5,               
    feedMax: 3,              
    feedLife: 1.7,
    tiers: [
      { n: 10, label: '血战', sound: 'item',   shake: 1.6, vibrate: 'light',  hitstop: 0 },
      { n: 25, label: '屠戮', sound: 'levelup', shake: 3.0, vibrate: 'medium', hitstop: 0.02 },
      { n: 50, label: '无双', sound: 'evolve', shake: 5.0, vibrate: 'heavy',  hitstop: 0.03 },
    ],
  },
  
  hit: {
    lightStop: 0.014,
    lightCd: 0.28,           
    midStop: 0.032,
    heavyStop: 0.045,        
    killExtra: 0.008,
    critExtra: 0.006,
    maxStop: 0.06,
    lightShake: 0.7,
    midShake: 1.8,
    heavyShake: 4.6,
    lightKnock: 4,
    midKnock: 8,
    heavyKnock: 14,
    shipImpulse: [0, 9, 16],  
    shipImpulseMax: 22,
  },
  
  growth: {
    
    
    
    
    
    
    
    
    earlyLevelMul: [0.72, 0.83, 0.92, 0.85, 0.85, 0.85, 0.85, 1.35, 1.35],
    xpTable: [16, 23, 24, 25, 26, 27, 28, 29], 
    evoCardGate: 80,                   
    earlyHintUntil: 40,                
  },
  
  rarity: {
    evolve: { label: '传说', color: '#ffd98e' },
    newWeapon: { label: '史诗', color: '#c8a8ff' },
    synergy: { label: '稀有', color: '#8ee8e0' },
    hullmod: { label: '稀有', color: '#8ee8e0' },
    numeric: { label: '普通', color: 'rgba(160,195,200,0.62)' },
  },
  
  pacing: {
    beats: [38, 78, 118, 158],
    reinforcements: 3,       
    banner: true,
  },
  execute: { hitstop: 0.12, slowmo: 0.42, shake: 16, punch: 0.06 },
  
  evolveFx: {
    slowmo: 0.5, shake: 12, punch: 0.05,
    dur: 1.35,          
    durLowFx: 1.1,      
    durReduced: 0.42,   
    bannerDelay: 0.02,
  },
};
