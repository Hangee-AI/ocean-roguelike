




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


// P22-Q05 卡面统一口径：一句话规则 + 关键数值；数值全部从 CONFIG 读取，避免手写漂移。
export const CARD_HEAL = Object.freeze({ repair: 0.40, repair2: 0.15, repair3: 0.08 });
export function cardHealPct(id) {
  return Math.round((CARD_HEAL[id] || 0) * 100);
}
export const SAIL_DASH_CD = 0.06;

const at = (arr, i, d) => {
  if (!Array.isArray(arr) || !arr.length) return d;
  const v = arr[Math.max(0, Math.min(arr.length - 1, i))];
  return v == null ? d : v;
};

export function cardRule(id, nextLv = 1, Wc = null) {
  const w = Wc || W();
  const cfg = w[id] || {};
  const i = Math.max(0, Math.min((cfg.maxLevel || 5) - 1, (nextLv | 0) - 1));
  switch (id) {
    case 'broadside':
      return `左右齐射：每舷 ${at(cfg.shots, i, 2)} 发 · 伤害 ${at(cfg.damage, i, 6)}`;
    case 'lightning':
      return `落雷连锁：伤害 ${at(cfg.damage, i, 13)} · 连锁 +${at(cfg.extra, i, 0)}`;
    case 'lantern':
      return `吸引并灼烧：半径 ${at(cfg.radius, i, 120)} · 灼烧 ${at(cfg.burn, i, 4)}/跳`;
    case 'dolphin':
      return `海豚追击：${at(cfg.count, i, 2)} 只 · 伤害 ${at(cfg.damage, i, 16)}`;
    case 'whirlpool':
      return `漩涡聚怪：${at(cfg.maxPools, i, 1)} 涡 · 伤害 ${at(cfg.damage, i, 6)} · 半径 ${at(cfg.radius, i, 90)}`;
    case 'charge':
      return `突进冲撞：伤害 ${at(cfg.damage, i, 18)} · 冷却 ${at(cfg.interval, i, 3.2)}s`;
    case 'frost':
      return `船周减速：半径 ${at(cfg.radius, i, 165)} · 伤害 ${at(cfg.damage, i, 7)}/跳`;
    case 'tentacle':
      return `近身抽打：${at(cfg.count, i, 1)} 条 · 伤害 ${at(cfg.damage, i, 11)}`;
    case 'mine':
      return `船尾布雷：伤害 ${at(cfg.damage, i, 72)} · 半径 ${at(cfg.radius, i, 118)}`;
    case 'beacon':
      return `旋转光柱：伤害 ${at(cfg.damage, i, 19)} · 长度 ${at(cfg.length, i, 320)}`;
    case 'ballista':
      return `船头穿透：伤害 ${at(cfg.damage, i, 92)} · 穿透 ${at(cfg.pierce, i, 2)}`;
    case 'whalesong':
      return `声波震开：伤害 ${at(cfg.damage, i, 36)} · 半径 ${at(cfg.radius, i, 200)}`;
    case 'trawl':
      return `船尾拖网：网长 ${at(cfg.length, i, 160)} · 伤害 ${at(cfg.damage, i, 7)}/跳`;
    case 'depthcharge':
      return `远程爆炸：伤害 ${at(cfg.damage, i, 40)} · 半径 ${at(cfg.radius, i, 102)} · 附带碎冰`;
    case 'whaleoil':
      return `喷油减速：射程 ${at(cfg.range, i, 175)} · 油池 ${at(cfg.slickTime, i, 2.6)}s`;
    case 'cleaver':
      return `横扫与回斩：伤害 ${at(cfg.damage, i, 25)} · 射程 ${at(cfg.range, i, 122)}`;
    case 'tether':
      return `钩索拉敌：拖撞 ${at(cfg.slam, i, 18)} · 钩住 ${at(cfg.hold, i, 3.1)}s`;
    case 'ricochet':
      return `弹射爆炸：弹射 ${at(cfg.bounces, i, 4)} · 爆炸 ${at(cfg.burstDmg, i, 16)}`;
    case 'frostlance':
      return `直线贯穿：贯穿 ${at(cfg.pierce, i, 3)} · 伤害 ${at(cfg.damage, i, 30)} · 减速 ${at(cfg.slowT, i, 1.4)}s`;
    case 'tidestele':
      return `范围减速冻结：范围 ${at(cfg.radius, i, 108)} · 爆炸 ${at(cfg.sealDmg, i, 26)} · 冻结 ${at(cfg.sealStun, i, 0.9)}s`;
    case 'sail': {
      const b = at(cfg.speedBonus, i, 0.06);
      return `提高航速：航速 +${pct(b)} · 冲刺冷却 -${(SAIL_DASH_CD * (nextLv | 0)).toFixed(2)}s`;
    }
    case 'compass':
      return `扩大落雷连锁：范围 +${Math.round(0.15 * (nextLv | 0) * 100)}% · Lv3 额外连锁 +1`;
    case 'ram':
      return `撞击伤害：额外伤害 ${at(cfg.hit, nextLv | 0, at(cfg.hit, 1, 6))} · 撞击使敌人变湿`;
    case 'net':
      return `油网减速：油污/着火敌人减速 ${at(cfg.slowT, i, 0.6)}s · 燃烧伤害 +${Math.round(at(cfg.per, i, 0.12) * (nextLv | 0) * 100)}%`;
    case 'school':
      return `强化召唤物：伤害 +${Math.round((cfg.per || 0.26) * (nextLv | 0) * 100)}% · 命中使敌人变湿`;
    case 'tide':
      return `增强控场：漩涡/寒潮/湿身效果 +${Math.round((cfg.per || 0.17) * (nextLv | 0) * 100)}%`;
    case 'keel':
      return `强化冲撞：冲撞伤害 +${Math.round((cfg.per || 0.20) * (nextLv | 0) * 100)}% · 碎冰 +${Math.round((cfg.per || 0.20) * (nextLv | 0) * 100)}%`;
    case 'loader':
      return `击沉缩短装填：每次击沉减少 ${at(cfg.refill, i, 0.035)}s 冷却`;
    case 'ember':
      return `燃烧传递：每 ${cfg.cd || 2.4}s 点燃 ${at(cfg.radius, i, 120)} 范围内 1 个敌人`;
    case 'undertow':
      return `冲刺留暗流：半径 ${at(cfg.radius, i, 150)} · 持续 ${at(cfg.time, i, 2.0)}s · 拉速 ${at(cfg.pull, i, 120)}`;
    case 'barnacle':
      return `撞船反制：撞船敌人减速 ${at(cfg.time, i, 2.5)}s · 易伤 +${Math.round(at(cfg.amp, i, 0.12) * 100)}%`;
    case 'repair':
      return `船体修理：回复 ${Math.round(CARD_HEAL.repair * 100)}% 船体 · 清除毒/电`;
    case 'repair2':
      return `应急修补：回复 ${Math.round(CARD_HEAL.repair2 * 100)}% 船体 · 无敌 1.5 秒`;
    case 'repair3':
      return `应急补给：回复 ${Math.round(CARD_HEAL.repair3 * 100)}% 船体 · 清空冲刺冷却`;
    default:
      return String(cfg.desc || '拿取后立刻生效');
  }
}


export function card3Signature(ch) {
  return [ch.id || ch.kind || '', ch.title || '', ch.rule || ch.desc || '', ch.level || ''].join('|');
}
