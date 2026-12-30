// P29「Boss 狂潮变体」：不新增美术，给 8 个海域 Boss 各加一套不同出招逻辑与狂潮连携。
// 通过包裹 BiomeBoss.prototype.spawn 在生成时替换为本局变体配置；本体与图鉴仍按原 Boss 记录。
import { BiomeBoss } from '../../../js/biomeBoss.js';
import { BIOME_BOSSES } from '../../../js/content.js';
import { bossPhase2For } from '../../../js/bossPhase2.js';
import { BOSS_ENTRIES } from '../../../js/narrative.js';
import { BOSS_SHOW_SPECS } from '../../../js/bossshows.js';

const mv = (name, tip) => ({ name, tip });
const BASE_BOSS_ENTRIES = {};
for (const [k, v] of Object.entries(BOSS_ENTRIES)) BASE_BOSS_ENTRIES[k] = { title: v.title, lines: v.lines.slice() };
const BASE_SHOW_SPECS = JSON.parse(JSON.stringify(BOSS_SHOW_SPECS));

export const P29_BOSS_VARIANTS = {
  reef: {
    title: '珊瑚回廊', short: '回廊',
    cue: '环礁转成一圈活门 · 珊瑚柱开始合围',
    hint: '三柱合围 · 十字潮→三叉礁刺→扇刺循环，狂潮首招后追一轮十字礁刺',
    rule: '珊瑚柱每轮多立一根；狂潮首招后追一轮十字礁刺',
    seq: ['cross', 'triple', 'sector'], tide: 'triple', combo: 'cross',
    p2seq: ['triple', 'sector', 'cross', 'triple'],
    moves: {
      sector: mv('回廊扇刺·内圈震击', '扇区沿径向扫来；内圈仍会震击，绕到珊瑚柱后等力竭'),
      cross: mv('回廊十字·内圈震击', '两道扇区夹击，退到直角侧或借珊瑚柱挡刺；别贴内圈'),
      triple: mv('三叉囚笼·内圈震击', '三向扇区同时亮，钻扇缝或退柱后；力竭前内圈是死区'),
    },
    tideName: '狂潮 · 珊瑚合围', tideLine: '珊瑚柱一根根立起合围，首招后必追一轮十字礁刺；借柱挡刺，等力竭贴核心',
    enrageLine: '珊瑚柱合拢成回廊 · 它把扇刺的缝隙越收越窄',
    tweak(d, p2) {
      d.pillars = { ...d.pillars, perCycle: 3, max: 8 };
      d.telegraph = Math.max(0.9, d.telegraph * 0.94);
      d.recover = Math.max(1.5, d.recover * 0.95);
      p2.extraPillars = 2;
    },
    p2: {
      phaseName: '二阶段 · 珊瑚合围',
      line: '二阶段 · 三柱合围+狂潮连刺：首招后追加十字礁刺，站柱后挡刺，力竭贴核心',
      changes: ['珊瑚柱每轮多立一根，最多 8 根', '狂潮首招后追加一轮十字礁刺', '内圈震击持续：力竭前不能贴脸'],
      weakpoint: '力竭期贴核心；出招期靠珊瑚柱挡刺',
      playerMechanic: '提前站到柱后，留好退回核心的路线',
      counter: '十字潮走直角，三叉找扇缝，别在出招期内圈贪刀',
    },
  },

  ice: {
    title: '冰川回响', short: '回响',
    cue: '浮冰从海峡尽头漂来 · 冰层下传来第二次呼吸',
    hint: '四块浮冰作掩体 · 冲锋→冰川奔涌→冰棱坠落循环，狂潮首招后追一轮冰棱坠落',
    rule: '浮冰增至 4 块；狂潮首招后追一轮冰棱坠落，撞冰仍可断招',
    seq: ['charge', 'glacierSurge', 'iceFalls'], tide: 'glacierSurge', combo: 'iceFalls',
    p2seq: ['glacierSurge', 'iceFalls', 'charge', 'glacierSurge'],
    moves: {
      charge: mv('回响破冰冲锋', '冰蓝直线亮起立刻横切；把它引向浮冰换长僵直'),
      glacierSurge: mv('回响冰川奔涌', '冲锋沿路落冰，先横切出直线再绕开落点'),
      iceFalls: mv('回响冰棱坠落', '冰圈先显形，离开落点后再贴近输出'),
    },
    tideName: '狂潮 · 冰川回响', tideLine: '冰川奔涌沿路碎冰，首招后必追一轮冰棱坠落；引它撞浮冰断招',
    enrageLine: '海峡又冻上一层 · 它把浮冰也拖进了冲锋线',
    tweak(d, p2) {
      d.charge = { ...d.charge, length: 600, speed: 790 };
      d.iceFalls = { ...d.iceFalls, n: 5 };
      d.glacierFalls = { ...d.glacierFalls, n: 4 };
      d.floes = { ...d.floes, n: 4 };
      d.telegraph = Math.max(0.95, d.telegraph * 0.95);
      p2.extraFloes = 3;
    },
    p2: {
      phaseName: '二阶段 · 冰川回响',
      line: '二阶段 · 冰川回响：首招后追加冰棱坠落，浮冰增至 3 块；撞冰仍可断招',
      changes: ['冰川奔涌后追一轮冰棱坠落', '新增 3 块浮冰，撞冰触发长僵直', '冲锋更长更快，落冰数量增加'],
      weakpoint: '撞浮冰后的僵直 + 力竭核心',
      playerMechanic: '把冲锋引向浮冰，撞碎后趁僵直贴脸',
      counter: '先横切出冰蓝直线，再绕开沿路落冰圈',
    },
  },

  village: {
    title: '双火围村', short: '双火',
    cue: '渔村两头同时起火 · 火墙从两个方向压过来',
    hint: '火墙→十字火墙→密火圈循环 · 狂潮首招后追一轮密火圈，别踩点燃渔屋',
    rule: '火圈增至 4 个；狂潮首招后追一轮密火圈，点燃渔屋多 2 座',
    seq: ['fireWall', 'pyreCross', 'fire'], tide: 'pyreCross', combo: 'fire',
    p2seq: ['pyreCross', 'fire', 'pyreCross', 'fireWall'],
    moves: {
      fire: mv('双火密圈', '四个火圈先落地再燃烧；别站进点燃渔屋红圈'),
      fireWall: mv('双火长墙', '火墙更长，横向走出墙宽再回位'),
      pyreCross: mv('双火十字', '两道火墙交叉成十字，退到斜角安全象限'),
    },
    tideName: '狂潮 · 双火围村', tideLine: '十字火墙封路后又追一轮密火圈；被点渔屋先亮红圈，退斜角象限',
    enrageLine: '渔村两头同时烧起来 · 她要把整片浅滩围成火场',
    tweak(d, p2) {
      d.fire = { ...d.fire, circles: 4, radius: 96 };
      d.wall = { ...d.wall, length: 540, width: 84 };
      d.pyreCross = { ...d.pyreCross, width: 66, length: 320 };
      d.telegraph = Math.max(0.95, d.telegraph * 0.95);
      p2.extraIgniteHuts = 2;
    },
    p2: {
      phaseName: '二阶段 · 双火围村',
      line: '二阶段 · 双火围村：十字火墙后追加一轮密火圈，点燃渔屋多 2 座',
      changes: ['狂潮首招后追加一轮 4 连火圈', '额外点燃 2 座渔屋（先亮红圈预警）', '火墙更长更宽，斜角象限变窄'],
      weakpoint: '火墙散尽后的力竭窗口贴近本体',
      playerMechanic: '避开渔屋红圈，借点燃进度换补给并清鱼',
      counter: '十字火墙退斜角象限，看到报点先离开红圈',
    },
  },

  graveyard: {
    title: '万舰同鸣', short: '万舰',
    cue: '整片墓场的残骸同时响起来 · 三艘沉船被拖进战圈',
    hint: '四线舷炮→五线齐射→铁锚落区循环 · 狂潮首招后追一轮铁锚，残骸可挡弹',
    rule: '三艘残骸当移动掩体；狂潮首招后追一轮四连铁锚',
    seq: ['volley', 'broadside', 'anchor'], tide: 'broadside', combo: 'anchor',
    p2seq: ['broadside', 'volley', 'anchor', 'broadside'],
    moves: {
      volley: mv('万舰四线舷炮', '四条炮线有射缝，躲到残骸背后可挡弹'),
      anchor: mv('万舰铁锚落区', '四枚锚影先落圈，移出圈外；残骸不挡锚'),
      broadside: mv('万舰五线齐射', '五条炮线同显，借残骸挡弹或穿扇间射缝'),
    },
    tideName: '狂潮 · 万舰同鸣', tideLine: '五线齐射与四连铁锚交替，狂潮首招后必追锚落；借三艘残骸穿插',
    enrageLine: '铁链绞紧 · 三艘残骸被拖成一堵移动炮墙',
    tweak(d, p2) {
      d.volley = { ...d.volley, rays: 4 };
      d.tideVolley = { ...d.tideVolley, rays: 6 };
      d.anchorFalls = { ...d.anchorFalls, n: 4 };
      d.wrecks = { ...d.wrecks, n: 3, swing: 0.5 };
      d.telegraph = Math.max(0.95, d.telegraph * 0.95);
      p2.extraAnchor = 2;
    },
    p2: {
      phaseName: '二阶段 · 万舰同鸣',
      line: '二阶段 · 万舰同鸣：首招后追四连铁锚，三艘残骸被拖离原位当掩体',
      changes: ['狂潮首招后追加一轮四连铁锚', '三艘残骸被拖成移动掩体', '舷炮升级为四线/六线，射缝更窄'],
      weakpoint: '力竭期核心；舷炮有射缝、残骸可挡弹',
      playerMechanic: '躲到残骸背后挡炮线，或穿扇间射缝贴近',
      counter: '炮线显形后借残骸/射缝走位，锚落圈先出再移开',
    },
  },

  trench: {
    title: '双涡绞海', short: '双涡',
    cue: '沟底同时响起两次呼吸 · 两个方向的吸力把海水拧成双涡',
    hint: '狂潮吸噬→环形冲击→沟底吐石循环 · 狂潮首招后追一轮环形冲击，贴喉口或退外圈',
    rule: '吸力加重、落石增至 5 枚；狂潮首招后追一轮环形冲击',
    seq: ['maelstrom', 'ring', 'voidFalls'], tide: 'maelstrom', combo: 'ring',
    p2seq: ['maelstrom', 'voidFalls', 'maelstrom', 'ring'],
    moves: {
      ring: mv('双涡环击', '环击扫过内圈到外圈：贴喉口或退到外圈之外'),
      voidFalls: mv('双涡吐石', '四枚落石圈先显形，离开圈再贴近喉口'),
      maelstrom: mv('双涡吸噬', '吸力加重且环击+落石同来：贴喉口或退外圈，别停在环带'),
    },
    tideName: '狂潮 · 双涡绞海', tideLine: '双涡吸噬后追加环击与落石，吸力更沉；贴喉口或退外圈，力竭打核心',
    enrageLine: '吸力翻倍 · 沟缘碎石被双涡卷起来',
    tweak(d, p2) {
      d.pull = { ...d.pull, force: 140, radius: 560 };
      d.ring = { ...d.ring, outer: 300 };
      d.falls = { ...d.falls, n: 4 };
      d.tideFalls = { ...d.tideFalls, n: 5 };
      d.collapse = { ...d.collapse, n: 3 };
      d.telegraph = Math.max(0.95, d.telegraph * 0.95);
    },
    p2: {
      phaseName: '二阶段 · 双涡绞海',
      line: '二阶段 · 双涡绞海：首招后追环形冲击，落石增至 5 枚；贴喉口或退外圈',
      changes: ['狂潮首招后追加一轮环形冲击', '吸力加重、落石与沟缘塌方更多', '环击外圈扩大，安全带变窄'],
      weakpoint: '环击内/外安全带；力竭打核心',
      playerMechanic: '把落石引到空处，再贴喉口或外切',
      counter: '别停在环带里；吸力强时先外切或贴喉口',
    },
  },

  abysseye: {
    title: '双瞳凝视', short: '双瞳',
    cue: '竖瞳裂成两枚 · 两道凝视从不同方向压下来',
    hint: '十字潮→归墟凝视→潮眼扇击循环 · 狂潮首招后追一道凝视，横向离开光轴',
    rule: '凝视与扇击轮转更快；狂潮坍缩后追一道凝视',
    seq: ['cross', 'gaze', 'sector'], tide: 'abyssCollapse', combo: 'gaze',
    p2seq: ['gaze', 'abyssCollapse', 'cross', 'gaze'],
    moves: {
      gaze: mv('双瞳凝视', '竖瞳亮起后沿窄扇区射光束：横向离开光轴'),
      cross: mv('双瞳十字潮', '两道潮墙沿十字推进，站进斜角空隙'),
      sector: mv('双瞳扇击', '三向扇区轮流扫过，找缝隙穿过去'),
      abyssCollapse: mv('双瞳坍缩', '先离开外圈再靠近裂口，坍缩结束贴瞳输出'),
    },
    tideName: '狂潮 · 双瞳凝视', tideLine: '归墟坍缩后必追一道凝视；先离外圈，坍缩结束贴瞳输出',
    enrageLine: '潮眼睁开第二枚竖瞳 · 归墟开始同时凝视两侧',
    tweak(d, p2) {
      d.sector = { ...d.sector, arc: 0.84, radius: 292 };
      d.cross = { ...d.cross, arc: 0.56 };
      d.telegraph = Math.max(1.0, d.telegraph * 0.95);
      d.recover = Math.max(1.6, d.recover * 0.95);
    },
    p2: {
      phaseName: '二阶段 · 双瞳凝视',
      line: '二阶段 · 双瞳凝视：坍缩后追加一道凝视，凝视/十字潮/扇击更快轮转',
      changes: ['狂潮坍缩后追加一道归墟凝视', '扇击与十字潮范围扩大', '力竭期两处裂口同时绽开'],
      weakpoint: '力竭期贴近竖瞳核心（exhausted 窗）',
      playerMechanic: '坍缩先退外圈，结束贴瞳输出；凝视亮起立刻横切',
      counter: '凝视横向离开光轴；坍缩先退外圈再进裂口',
    },
  },

  mirror: {
    title: '万镜回潮', short: '万镜',
    cue: '海面裂出无数面镜子 · 每一个倒影都在装填弹幕',
    hint: '六道对称弹幕→十字潮→扇击循环 · 狂潮首招后追一轮七道对称弹幕',
    rule: '一阶段即放六道对称弹幕；狂潮分裂后追一轮七道弹幕',
    seq: ['volley', 'cross', 'sector'], tide: 'triple', combo: 'volley',
    p2seq: ['triple', 'ring', 'volley', 'cross'],
    moves: {
      volley: mv('万镜对称弹幕', '六道弹幕左右对称，沿中线窄缝穿；只追真身'),
      cross: mv('万镜十字潮', '十字弹道左右对称：站进斜角空隙'),
      sector: mv('万镜扇击', '正面扇区亮起时横移；别往两侧镜面躲'),
      triple: mv('万镜分裂', '两侧镜像交叉开火：先离开镜线，再靠近真身'),
      ring: mv('万镜收束', '内外圈之间震荡：贴内圈或退外圈'),
    },
    tideName: '狂潮 · 万镜回潮', tideLine: '镜面分裂后追一轮七道对称弹幕；只追真身，沿中线缝隙靠近，力竭贴核心',
    enrageLine: '整片海面同时立起镜墙 · 每一面镜子都在复制她的炮口',
    tweak(d, p2) {
      d.volley = { ...d.volley, rays: 6, spread: 0.2 };
      d.tideVolley = { ...d.tideVolley, rays: 8, spread: 0.16 };
      d.ring = { ...d.ring, outer: 300 };
      d.telegraph = Math.max(1.0, d.telegraph * 0.95);
    },
    p2: {
      phaseName: '二阶段 · 万镜回潮',
      line: '二阶段 · 万镜回潮：分裂首招后追一轮七道对称弹幕，环击外圈扩大；只追真身',
      changes: ['狂潮分裂后追加一轮七道对称弹幕', '弹幕更密、中线缝隙更窄', '环击范围扩大，真假镜像每轮换位'],
      weakpoint: '力竭期真身核心（exhausted 窗）',
      playerMechanic: '先辨认发光更实的真身，再沿弹幕中线缝隙靠近',
      counter: '出招期靠外侧，力竭期贴核心',
    },
  },

  ember: {
    title: '熔潮倒灌', short: '倒灌',
    cue: '海沟倒吸一口气 · 熔岩从所有喷口同时倒灌回来',
    hint: '下潜破水→六道熔心齐射→熔潮喷吐循环 · 狂潮首招后追一轮熔心齐射',
    rule: '齐射增至六/八道并点燃油池；狂潮十字后追一轮齐射',
    seq: ['ring', 'volley', 'sector'], tide: 'cross', combo: 'volley',
    p2seq: ['volley', 'cross', 'ring', 'sector'],
    moves: {
      sector: mv('倒灌喷吐', '正面扇区变红就横移；别踩油池'),
      volley: mv('倒灌齐射', '六道熔弹留火：沿岩脉缝隙走'),
      ring: mv('倒灌破水', '内圈之外全会被破水震伤：贴内圈或退外圈'),
      cross: mv('倒灌十字', '十字火线推进并点燃油池：退进斜角象限'),
    },
    tideName: '狂潮 · 熔潮倒灌', tideLine: '十字火线后必追一轮八道熔心齐射；沿冷岩走位，力竭贴胸腔核心',
    enrageLine: '全场喷口倒灌 · 熔心鲸把海沟烧成一口回炉',
    tweak(d, p2) {
      d.volley = { ...d.volley, rays: 6, spread: 0.22 };
      d.tideVolley = { ...d.tideVolley, rays: 8, spread: 0.18 };
      d.ring = { ...d.ring, outer: 300 };
      d.telegraph = Math.max(1.02, d.telegraph * 0.95);
    },
    p2: {
      phaseName: '二阶段 · 熔潮倒灌',
      line: '二阶段 · 熔潮倒灌：十字后追八道齐射，所有喷口轮流倒灌；沿冷岩走位，力竭贴核心',
      changes: ['狂潮十字后追加一轮八道熔心齐射', '全场喷口提前预热并喷发', '齐射点燃油池，安全区被压缩'],
      weakpoint: '力竭期胸腔核心（exhausted 窗）',
      playerMechanic: '站冷岩等喷发结束，再穿过火线贴核心',
      counter: '喷口预热时离开红圈，破水时退外圈',
    },
  },
};

function cloneDef(base, v) {
  const d = { ...base };
  for (const k of ['sector', 'cross', 'triple', 'pillars', 'charge', 'iceFalls', 'glacierFalls', 'fire', 'wall', 'pyreCross', 'volley', 'tideVolley', 'anchorFalls', 'wrecks', 'ring', 'falls', 'tideFalls', 'collapse', 'pull', 'floes']) {
    if (base[k] && typeof base[k] === 'object') d[k] = { ...base[k] };
  }
  d.moves = { ...(base.moves || {}) };
  for (const [id, meta] of Object.entries(v.moves || {})) d.moves[id] = meta;
  d.tide = { ...(base.tide || {}), name: v.tideName, line: v.tideLine };
  d.patternSeq = v.seq.slice();
  d.tideMove = v.tide;
  d.enrageLine = v.enrageLine || base.enrageLine;
  d.name = `${base.name}·${v.short}`;
  d.epithet = `狂潮变体 · ${v.title}`;
  d.cue = v.cue;
  d.hint = `狂潮变体：${v.hint}`;
  d.score = (Number(base.score) || 900) + 300;
  d.relics = (Number(base.relics) || 44) + 4;
  return d;
}

function cloneP2(base, v) {
  return {
    ...base,
    ...(v.p2 || {}),
    threshold: (v.p2 && v.p2.threshold) || base.threshold,
    moveSeq: (v.p2seq || base.moveSeq || []).slice(),
    changes: ((v.p2 && v.p2.changes) || base.changes || []).slice(),
  };
}

function variantEnabled(boss) {
  try {
    if (typeof window !== 'undefined') {
      const q = String((window.location && window.location.search) || '');
      if (/[?&](p29=off|p29=0|variant=0)(?:&|$)/.test(q)) return false;
      if (/[?&](p29=variant|p29=1|variant=1)(?:&|$)/.test(q)) return true;
      const g = window.__game;
      const ws = g && (g.worldSave || (g.menu && g.menu.world));
      const region = (boss.map && (boss.map.p27Style || boss.map.styleId)) || '';
      const rec = ws && ws.data && ws.data.regions && ws.data.regions[region];
      if (rec && (rec.cleared || rec.firstClear || (rec.clears | 0) > 0)) return true;
    }
  } catch (e) {  }
  return boss.rand() < 0.35;
}

function applyVariant(boss) {
  const v = P29_BOSS_VARIANTS[boss.type];
  if (!v) return null;
  const base = biomeBaseDef(boss);
  if (!base) return null;
  const d = cloneDef(base, v);
  const p2 = cloneP2(bossPhase2For(boss.type) || boss.p2 || {}, v);
  if (typeof v.tweak === 'function') v.tweak(d, p2);
  boss.def = d;
  boss.p2 = p2;
  boss._p29Variant = v;
  boss._p29ComboDone = false;
  boss._p29ForcedMove = null;
  if (BOSS_ENTRIES[boss.type]) {
    BOSS_ENTRIES[boss.type] = { title: `巨兽 · ${d.name}`, lines: [`狂潮变体 · ${v.title}：${v.cue}。`] };
  }
  const showKey = BASE_SHOW_SPECS[boss.type] ? boss.type : 'reef';
  const baseShow = BASE_SHOW_SPECS[showKey];
  BOSS_SHOW_SPECS[showKey] = {
    name: d.name,
    color: d.color || baseShow.color,
    accent: d.accent || baseShow.accent,
    entrance: { ...baseShow.entrance, stage: { ...baseShow.entrance.stage, label: `狂潮变体 · ${v.title}` } },
    phase: { ...baseShow.phase, stage: { ...baseShow.phase.stage, label: `狂潮二阶段 · ${String((v.p2 && v.p2.phaseName) || '').replace(/^二阶段 · /, '')}` } },
    kill: { ...baseShow.kill, stage: { ...baseShow.kill.stage, label: d.killLine || baseShow.kill.stage.label } },
  };
  return v;
}

function biomeBaseDef(boss) {
  return BIOME_BOSSES[boss.type] || null;
}

let installed = false;
export function installP29Variants() {
  if (installed || BiomeBoss.prototype.__p29Installed) return;
  installed = true;
  BiomeBoss.prototype.__p29Installed = true;

  const origSpawn = BiomeBoss.prototype.spawn;
  BiomeBoss.prototype.spawn = function p29Spawn(anchor) {
    let v = null;
    if (variantEnabled(this)) v = applyVariant(this);
    else {
      const base = biomeBaseDef(this);
      if (base) this.def = base;
      this.p2 = bossPhase2For(this.type);
      this._p29Variant = null;
      if (BASE_BOSS_ENTRIES[this.type] && BOSS_ENTRIES[this.type]) {
        BOSS_ENTRIES[this.type] = { title: BASE_BOSS_ENTRIES[this.type].title, lines: BASE_BOSS_ENTRIES[this.type].lines.slice() };
      }
      const showKey = BASE_SHOW_SPECS[this.type] ? this.type : 'reef';
      if (BASE_SHOW_SPECS[showKey]) BOSS_SHOW_SPECS[showKey] = JSON.parse(JSON.stringify(BASE_SHOW_SPECS[showKey]));
    }
    const r = origSpawn.apply(this, arguments);
    if (v && this._events) {
      this._events.push({ type: 'banner', text: `狂潮变体 · ${v.title}｜${v.rule}`, color: '#ff9a7a', long: true });
    }
    return r;
  };

  const origUpdate = BiomeBoss.prototype.update;
  BiomeBoss.prototype.update = function p29Update(dt, ships) {
    this._p29Alive = (ships || []).filter((s) => s && !s.wreck && s.hp > 0);
    return origUpdate.apply(this, arguments);
  };

  const origSelect = BiomeBoss.prototype._selectAttack;
  BiomeBoss.prototype._selectAttack = function p29Select() {
    if (this._p29ForcedMove) {
      const m = this._p29ForcedMove;
      this._p29ForcedMove = null;
      return m;
    }
    return origSelect.apply(this, arguments);
  };

  const origEnrage = BiomeBoss.prototype._enrage;
  BiomeBoss.prototype._enrage = function p29Enrage() {
    if (!this.tide) {
      this._p29ComboDone = false;
      this._p29ForcedMove = null;
    }
    return origEnrage.apply(this, arguments);
  };

  const origEnd = BiomeBoss.prototype._endStrike;
  BiomeBoss.prototype._endStrike = function p29End(events) {
    const v = this._p29Variant;
    const atk = this.attack;
    const r = origEnd.apply(this, arguments);
    if (v && v.combo && this.tide && !this._p29ComboDone && atk !== v.combo
      && this.state === 'recover' && this._p29Alive && this._p29Alive.length) {
      const meta = this._moveMeta(v.combo);
      this._p29ComboDone = true;
      this._p29ForcedMove = v.combo;
      this.cyclesLeft += 1; // 连携不额外消耗轮次
      this._beginTelegraph(null, events, this._p29Alive);
      if (events) events.push({ type: 'banner', text: `狂潮连携 · ${meta.name}`, color: '#ffb080', long: false });
    }
    return r;
  };
}

if (typeof window !== 'undefined') {
  window.__P29 = { variants: P29_BOSS_VARIANTS, install: installP29Variants };
}
