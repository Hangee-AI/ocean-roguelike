




import { CONFIG } from './config.js';

const W = () => CONFIG.weapons || {};
const pct = (v) => `${Math.round((Number(v) || 0) * 100)}%`;


export const PILLARS = Object.freeze({
  gunner: Object.freeze({
    id: 'gunner', name: '侧舷炮击',
    how: '贴舷齐射 + 击沉回填 + 引雷/重弩点杀；越贴近鱼群越赚',
    core: ['broadside', 'loader', 'compass', 'lightning', 'ballista', 'sail'],
  }),
  ram: Object.freeze({
    id: 'ram', name: '撞角冲撞',
    how: '蓄势冲进鱼群，用船头撞开缺口；船速与冲撞冷却就是节奏',
    core: ['charge', 'ram', 'keel', 'broadside'],
  }),
  control: Object.freeze({
    id: 'control', name: '区域/召唤控制',
    how: '先布场（涡/灯塔/水雷/拖网）再让召唤物与状态链收尾',
    core: ['whirlpool', 'frost', 'tentacle', 'dolphin', 'tide', 'school', 'mine', 'beacon', 'whalesong', 'trawl'],
  }),
});


export const POSITION_PARTNERS = Object.freeze({
  broadside: Object.freeze([{ id: 'loader', move: '击沉回填下一轮 → 主动贴舷收尾' }, { id: 'sail', move: '提速绕到鱼群侧舷' }]),
  lightning: Object.freeze([{ id: 'compass', move: '往湿身/涡心靠，引雷连锁' }]),
  lantern: Object.freeze([{ id: 'net', move: '聚成一团后贴近点火' }]),
  dolphin: Object.freeze([{ id: 'school', move: '贴怪让海豚接敌' }]),
  whirlpool: Object.freeze([{ id: 'tide', move: '守在涡边收被卷住的鱼' }]),
  charge: Object.freeze([{ id: 'keel', move: '直接冲进鱼群开缺口' }, { id: 'ram', move: '贴船就撞，靠碰撞补刀' }]),
  frost: Object.freeze([{ id: 'tide', move: '绕鱼群外沿磨血' }]),
  tentacle: Object.freeze([{ id: 'school', move: '贴身近防，让触手先抽' }]),
  mine: Object.freeze([{ id: 'tide', move: '拖着追兵绕雷区' }]),
  beacon: Object.freeze([{ id: 'compass', move: '绕圈扫长线鱼群' }]),
  ballista: Object.freeze([{ id: 'keel', move: '船头对准硬壳/精英再放' }]),
  whalesong: Object.freeze([{ id: 'school', move: '被围前一瞬贴身震开' }]),
  trawl: Object.freeze([{ id: 'tide', move: '开船绕鱼群用船尾兜' }]),
  depthcharge: Object.freeze([{ id: 'keel', move: '船头预瞄远处鱼群再投' }]),
  whaleoil: Object.freeze([{ id: 'net', move: '把鱼圈在油里再引火' }]),
});

export const VERBS = Object.freeze({
  broadside: '齐射', lightning: '引雷', lantern: '聚怪', dolphin: '召唤',
  whirlpool: '卷场', charge: '冲撞', frost: '减速', tentacle: '召唤',
  mine: '布雷', beacon: '扫射', ballista: '穿射', whalesong: '震场',
  trawl: '拖网', depthcharge: '远投', whaleoil: '铺油',
  sail: '提速', compass: '引雷', ram: '冲撞', net: '闷烧',
  school: '召唤', tide: '控场', keel: '冲撞', loader: '装填',
  ember: '传火', undertow: '拖拽', barnacle: '反制',
  repair: '抢修', repair2: '抢修', repair3: '抢修', evolve: '进化',
});

export function cardVerb(id) {
  return VERBS[id] || '强化';
}


export const CARD_HEAL = Object.freeze({ repair: 0.30, repair2: 0.20, repair3: 0.10 });
export function cardHealPct(id) {
  return Math.round((CARD_HEAL[id] || 0) * 100);
}



export function cardRule(id, nextLv = 1, Wc = null) {
  const w = Wc || W();
  const cfg = w[id] || {};
  const i = Math.max(0, Math.min((cfg.maxLevel || 5) - 1, (nextLv | 0) - 1));
  switch (id) {
    case 'broadside': {
      const sh = (cfg.shots || [2])[i] || 2;
      const dm = (cfg.damage || [6])[i] || 6;
      return nextLv <= 1 ? '贴舷齐射：两舷自动开火，越近越密' : `贴舷加炮：每舷 ${sh} 发·伤害 ${dm}`;
    }
    case 'lightning': {
      const ex = (cfg.extra || [0])[i] || 0;
      const dm = (cfg.damage || [0])[i] || 0;
      return nextLv <= 1 ? '引雷点杀：把闪电劈进湿鱼堆' : `引雷多跳：连锁 +${ex}·伤害 ${dm}`;
    }
    case 'lantern': {
      const r = (cfg.radius || [0])[i] || 0;
      return nextLv <= 1 ? '点灯聚怪：把散鱼拖成一团再打' : `扩灯域：诱怪半径 ${r}，聚更多`;
    }
    case 'dolphin': {
      const n = (cfg.count || [2])[i] || 2;
      return nextLv <= 1 ? '放海豚：让它自己追咬漏网鱼' : `多放海豚：${n} 只绕船补刀`;
    }
    case 'whirlpool': {
      const n = (cfg.maxPools || [1])[i] || 1;
      return nextLv <= 1 ? '放涡聚怪：守在涡边收被卷的鱼' : `多开一涡：${n} 个涡心轮流聚鱼`;
    }
    case 'charge': {
      const dm = (cfg.damage || [0])[i] || 0;
      return nextLv <= 1 ? '装冲角：冲进鱼群把正面撞开' : `冲更狠：撞伤 ${dm}，撞穿再回头`;
    }
    case 'frost': {
      const r = (cfg.radius || [0])[i] || 0;
      return nextLv <= 1 ? '开寒潮：绕鱼群外沿把追兵冻慢' : `寒潮更宽：半径 ${r}，绕着磨血`;
    }
    case 'tentacle': {
      const n = (cfg.count || [1])[i] || 1;
      return nextLv <= 1 ? '放触手：贴船近防，谁来抽谁' : `多一条触手：${n} 条贴身缠敌`;
    }
    case 'mine': {
      const dm = (cfg.damage || [0])[i] || 0;
      return nextLv <= 1 ? '布水雷：拖着追兵往雷上撞' : `雷更狠：爆炸 ${dm}，引鱼进雷区`;
    }
    case 'beacon': {
      const len = (cfg.length || [0])[i] || 0;
      return nextLv <= 1 ? '点灯塔：绕船光柱扫过鱼群' : `光柱更长：${len}，绕圈扫长线`;
    }
    case 'ballista': {
      const pr = (cfg.pierce || [1])[i] || 1;
      return nextLv <= 1 ? '装船弩：船头对准硬壳一箭穿多' : `弩更重：穿透 ${pr}，调头瞄准再放`;
    }
    case 'whalesong': {
      const r = (cfg.radius || [0])[i] || 0;
      return nextLv <= 1 ? '吹鲸歌：被围时贴身震开一圈' : `声波更广：半径 ${r}，被围前先吹`;
    }
    case 'trawl': {
      const len = (cfg.length || [0])[i] || 0;
      const sweepLv = cfg.sweepLevel || 2;
      if (nextLv <= 1) return '拖网：开船绕鱼群，用船尾兜一遍';
      if (nextLv < sweepLv) return `网更长：${len}，绕大圈兜鱼`;
      return `拖网收束：网长 ${len}，兜住 ${cfg.sweepMin || 3} 条即收网爆一圈`;
    }
    case 'depthcharge': {
      const dm = (cfg.damage || [0])[i] || 0;
      return nextLv <= 1 ? '带深弹：船头对准远处最密鱼群投' : `爆区更大：伤害 ${dm}，预判落点`;
    }
    case 'whaleoil': {
      const rg = (cfg.range || [0])[i] || 0;
      const igniteLv = cfg.igniteLevel || 2;
      if (nextLv <= 1) return '喷鲸油：朝前泼油减速，把鱼留在油里';
      if (nextLv < igniteLv) return `油更远：射程 ${rg}，先泼油等回火`;
      return `喷油回火：射程 ${rg}，每 ${cfg.igniteEvery || 2} 喷点燃油膜`;
    }
    case 'cleaver': {
      const dm = (cfg.damage || [0])[i] || 0;
      const rg = (cfg.range || [0])[i] || 0;
      return nextLv <= 1 ? '斩浪斧：船速蓄势，贴脸横斩；冲刺追加回斩' : `蓄势更沉：横扫 ${dm}·射程 ${rg}，冲刺回斩`;
    }
    case 'tether': {
      const hold = (cfg.hold || [0])[i] || 0;
      const slam = (cfg.slam || [0])[i] || 0;
      return nextLv <= 1 ? '缚潮索：钉住最硬的鱼拖到船头，钉身易伤' : `拖得更久：钉身 ${hold}s·拖撞 ${slam}`;
    }
    case 'ricochet': {
      const bn = (cfg.bounces || [0])[i] || 0;
      const bd = (cfg.burstDmg || [0])[i] || 0;
      return nextLv <= 1 ? '回潮刃：弹射烙印，带印鱼死时潮爆' : `多弹一次：弹射 ${bn}·潮爆 ${bd}`;
    }
    case 'sail': {
      const b = (cfg.speedBonus || [0.06])[i] || 0.06;
      return `拉满帆绕后：航速 +${pct(b)}，甩开追兵`;
    }
    case 'compass':
      return `校罗盘引雷：${cfg.desc || '雷击连锁更远'}`;
    case 'ram':
      return `包撞角：${cfg.desc || '贴船就撞，把追兵顶开'}`;
    case 'net':
      return `补渔网：${cfg.desc || '燃烧与油污更久'}`;
    case 'school':
      return `练群游：${cfg.desc || '召唤物更疼，咬到就湿身'}`;
    case 'tide':
      return `借潮汐控场：${cfg.desc || '湿身/冻结更稳'}`;
    case 'keel':
      return `换龙骨：${cfg.desc || '冲撞更狠、碎冰更痛'}`;
    case 'loader':
      return `练装填：${cfg.desc || '击沉就回填，贴舷连续开火'}`;
    case 'ember':
      return `铺余烬：${cfg.desc || '烧着的鱼点着旁边一串'}`;
    case 'undertow':
      return `放暗流：${cfg.desc || '冲刺落点把鱼群往回拖'}`;
    case 'barnacle':
      return `敷藤壶：${cfg.desc || '撞船的鱼被拖慢并吃易伤'}`;
    case 'repair':
      return `抢修 ${cardHealPct('repair')}% 船体解毒解电 · 马上再战`;
    case 'repair2':
      return `应急修补 ${cardHealPct('repair2')}% 船体 · 立刻再战`;
    case 'repair3':
      return `应急补给 ${cardHealPct('repair3')}% 船体 · 立刻再战`;
    default:
      return String(cfg.desc || '拿取后立刻生效');
  }
}


export function card3Signature(ch) {
  return [ch.id || ch.kind || '', ch.title || '', ch.rule || ch.desc || '', ch.level || ''].join('|');
}
