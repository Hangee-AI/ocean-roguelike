// P21-07 五 Boss 二阶段 2.0：50–60% 血量触发；各图二阶段改写玩法（场地/弱点/弹幕形状/移动/召唤），
// 不只是加速/加血。逻辑由 BiomeBoss 统一读取，Boss Rush / 试炼复用同一套 _enrage 与阶段步骤。
export const BOSS_PHASE2 = {
  reef: {
    threshold: 0.56,
    phaseName: '二阶段 · 珊瑚狂潮',
    line: '二阶段 · 三向礁刺轮转，珊瑚柱可挡礁刺；力竭贴核心',
    moveSeq: ['triple', 'sector', 'triple', 'cross'],
    extraPillars: 1,
    recoverBonus: 0.30,
    coreColor: '#ffd98e',
    changes: ['三向礁刺轮转（留两道缝）', '每轮多立珊瑚柱', '珊瑚柱可挡扇形/三向礁刺'],
    weakpoint: '力竭期贴近礁母核心（exhausted 窗）',
    playerMechanic: '把珊瑚柱当掩体挡礁刺，或贴内圈/钻扇区缝隙',
    counter: '看红扇区沿径向退出，绕到柱子背后输出',
  },
  ice: {
    threshold: 0.54,
    phaseName: '二阶段 · 冰川奔涌',
    line: '二阶段 · 冰川奔涌冲锋 + 沿路碎冰；引它撞浮冰换僵直',
    moveSeq: ['glacierSurge', 'charge', 'iceFalls', 'glacierSurge'],
    extraFloes: 2,
    recoverBonus: 0.32,
    coreColor: '#bfeaff',
    changes: ['破冰冲锋升级为冰川奔涌（冲锋+沿路落冰）', '新增浮冰掩体', '撞浮冰仍触发长僵直'],
    weakpoint: '冲锋撞浮冰后的僵直 + 力竭核心',
    playerMechanic: '把巨鲸的直线冲锋引向浮冰，撞碎后趁僵直贴脸',
    counter: '先横切出冰蓝直线，再绕开沿路落冰圈',
  },
  village: {
    threshold: 0.57,
    phaseName: '二阶段 · 十字火局',
    line: '二阶段 · 十字火墙 + 密火圈，渔屋被点燃可换补给',
    moveSeq: ['pyreCross', 'fire', 'pyreCross', 'fireWall'],
    extraIgniteHuts: 1,
    recoverBonus: 0.30,
    coreColor: '#ffb080',
    changes: ['十字火墙封路（退斜角象限）', '火圈数量加密', '额外点燃渔屋（烧完结出补给/引鱼）'],
    weakpoint: '火墙散尽后的力竭窗口，贴近本体',
    playerMechanic: '主动点燃渔屋或借 BOSS 火点烧屋，烧完拿补给并借火圈清鱼',
    counter: '避开墙线走到斜角安全象限，别贴着烧着的屋子',
  },
  graveyard: {
    threshold: 0.53,
    phaseName: '二阶段 · 五线绞杀',
    line: '二阶段 · 五线舷炮 + 锚落；残骸被拖离原位当移动掩体',
    moveSeq: ['broadside', 'anchor', 'broadside', 'volley'],
    extraAnchor: 1,
    recoverBonus: 0.30,
    coreColor: '#ffe3a2',
    changes: ['三线舷炮升级为五线齐射', '铁锚落区 +1', '最近残骸被拖离原位，掩体位置改写'],
    weakpoint: '力竭期核心；舷炮有射缝、残骸可挡弹',
    playerMechanic: '躲到残骸背后挡炮线，或穿扇间射缝贴近',
    counter: '炮线显形后借残骸/射缝走位，锚落圈先出再移开',
  },
  trench: {
    threshold: 0.52,
    phaseName: '二阶段 · 狂潮吸噬',
    line: '二阶段 · 吸力加重 + 环击落石；贴喉口或退到外圈之外',
    moveSeq: ['maelstrom', 'ring', 'maelstrom', 'voidFalls'],
    recoverBonus: 0.30,
    coreColor: '#b8d0ff',
    changes: ['狂潮吸噬：环形冲击 + 沟底落石同来', '吸力加重', '沟缘塌下岩体改写掩体/卡位'],
    weakpoint: '环击只扫内圈到外圈：贴喉口内圈或退到外圈之外，力竭打核心',
    playerMechanic: '利用环击内/外安全带，把落石引到空处再贴喉口',
    counter: '别停在环带里；吸力强时先外切或贴喉口',
  },
};

export function bossPhase2For(type) {
  return BOSS_PHASE2[type] || BOSS_PHASE2.reef;
}

export const BOSS_PHASE2_TYPES = ['reef', 'ice', 'village', 'graveyard', 'trench'];
