// 轻量成就：定义 + 结算判定。
// 只读本局摘要与档案，不碰玩法数值；达成反馈由接入层负责（HUD 横幅 / 结算回执）。
// P18-B5：扩展到 40+ 条，覆盖 5 船 / 5 图 / 两种新模式 / 怒潮与契约 / 图鉴 / 结局。
import {
  FISH_ORDER, BOSS_ORDER, WEAPON_ORDER, ITEM_ORDER, MAP_ORDER, EVOLUTIONS,
} from './codexdata.js';
import { REGION_ORDER } from './worlddata.js';
import { SHIP_MASTERY, masteryLevelForXp, runMasteryXp } from './mastery.js';

const SHIP_ACH = [
  ['sail', 'ship_sail', '初掌舵', '驾驶帆船完成一局航行', '在海图或主菜单选择帆船出航'],
  ['ram', 'ship_ram', '铁头功', '驾驶撞角船完成一局航行', '选择撞角船出航（撞角船默认可用）'],
  ['lantern', 'ship_lantern', '守灯人', '驾驶灯船完成一局航行', '选择灯船出航（灯船默认可用）'],
  ['ship_icebreaker', 'ship_icebreaker', '破冰而行', '驾驶破冰号完成一局航行', '首通冰裂海峡取得破冰号图纸，在船型页设为在用'],
  ['ship_fisher', 'ship_fisher', '渔火不熄', '驾驶渔火号完成一局航行', '收束主线取得渔火号图纸，在船型页设为在用'],
];

const MAP_ACH = [
  ['lagoon', 'map_lagoon_clear', '礁湖缺口', '在珊瑚礁湖成功撤离', '在珊瑚礁湖撑到撤离'],
  ['isles', 'map_isles_clear', '归途有灯', '在渔村浅滩成功撤离', '在渔村浅滩撑到撤离'],
  ['abyss', 'map_abyss_clear', '残骸无言', '在沉船墓场成功撤离', '在沉船墓场撑到撤离'],
  ['vortex', 'map_vortex_clear', '沟缘生还', '在深渊裂谷成功撤离', '在深渊裂谷撑到撤离'],
];

export const ACHIEVEMENTS = [
  // ── 原有 11 条（保持 id 不变，旧档/用例兼容）──
  { id: 'first_win', name: '首次归航', desc: '第一次成功撤离', hint: '撑到 3:00 并成功撤离', img: 'ach_first_win' },
  { id: 'no_item_win', name: '赤手归航', desc: '一局不消耗任何道具并撤离', hint: '不点任何道具，撑到撤离', img: 'ach_no_item_win' },
  { id: 'triple_evo', name: '三度蜕变', desc: '单局完成 3 次进化', hint: '同一局里凑齐 3 条进化线', img: 'ach_triple_evo' },
  { id: 'ice_survive', name: '冰海余生', desc: '在冰裂海峡成功撤离', hint: '抵达冰裂海峡并撑到撤离', img: 'ach_ice_survive' },
  { id: 'boss_slayer', name: '猎兽人', desc: '斩杀一次深海巨兽或沉船母巢', hint: '2:45 后在安全圈中心击杀 BOSS', img: 'ach_boss_slayer' },
  { id: 'kill_300', name: '血染航路', desc: '单局击杀 300 条鱼', hint: '把怪海清到 300 杀', img: 'ach_kill_300' },
  { id: 'endless_5min', name: '不肯靠岸', desc: '无尽模式坚持到 5:00', hint: '在无尽航行中活过 5 分钟', img: 'ach_endless_5min' },
  { id: 'all_fish', name: '博物志', desc: '图鉴收录全部 9 种鱼', hint: '在不同阶段把 9 种鱼都击杀一次', img: 'ach_all_fish' },
  { id: 'deep_hunter', name: '深海猎手', desc: '累计斩杀 3 只 BOSS', hint: '多局累计击杀 3 只 BOSS', img: 'ach_deep_hunter' },
  { id: 'challenge_clear', name: '限制解除', desc: '完成任意一个挑战关', hint: '在断粮航线或残躯试航中撤离', img: 'ach_challenge_clear' },
  { id: 'veteran', name: '老船长', desc: '累计完成 10 次航行', hint: '不论胜负，累计出航 10 次', img: 'ach_veteran' },

  // ── 5 船（每艘船实际驾驶过）──
  ...SHIP_ACH.map(([shipId, id, name, desc, hint]) => ({ id, name, desc, hint, img: `ship_${shipId}`, shipId })),

  // ── 熟练度长线 ──
  { id: 'mastery_3', name: '独当一面', desc: '任意一艘船熟练度达到 3 级', hint: '多驾驶同一艘船累积熟练度，解锁 3 级构件', img: 'evolve' },
  { id: 'mastery_5', name: '船魂合一', desc: '任意一艘船熟练度达到 5 级', hint: '持续使用同一艘船，把熟练度练到满级', img: 'ach_boss_slayer' },
  { id: 'mastery_all', name: '五船通晓', desc: '五艘船的熟练度都达到 2 级', hint: '每艘船都至少驾驶几局，把熟练度练到 2 级', img: 'compass' },
  { id: 'mastery_captain', name: '传奇船长', desc: '五艘船的熟练度都达到 5 级', hint: '把五艘船全部练到满级', img: 'anchor' },

  // ── 5 图（第四张冰海已有 ice_survive）──
  ...MAP_ACH.map(([mapStyle, id, name, desc, hint]) => ({ id, name, desc, hint, img: 'anchor', mapStyle })),
  { id: 'map_all_clear', name: '五海通航', desc: '五张海图都至少成功撤离一次', hint: '在五张海图各自撑到撤离', img: 'evacuate' },

  // ── 两种新模式（无尽 + 断粮/残躯挑战）──
  { id: 'endless_10min', name: '海无尽头', desc: '无尽模式坚持到 10:00', hint: '在无尽航行中活过 10 分钟', img: 'ach_endless_5min' },
  { id: 'no_supply_clear', name: '空舱归航', desc: '在断粮航线中成功撤离', hint: '不靠补给，在断粮航线撑到撤离', img: 'mode_no_supply' },
  { id: 'bare_hull_clear', name: '残躯返港', desc: '在残躯试航中成功撤离', hint: '以六成船体开局，在残躯试航撑到撤离', img: 'mode_bare_hull' },
  { id: 'challenge_all', name: '双关皆破', desc: '通关断粮航线与残躯试航', hint: '两个挑战关都至少撤离一次', img: 'ach_challenge_clear' },

  // ── 潮汐难度与契约 ──
  { id: 'tide_rise_clear', name: '趁涨潮', desc: '在涨潮或更高档位成功撤离', hint: '在海图选图时切到「涨潮」或「怒潮」并撤离', img: 'tide' },
  { id: 'tide_rage_clear', name: '怒潮归帆', desc: '在怒潮档位成功撤离', hint: '把任意海图切到「怒潮」难度并撤离', img: 'tide' },
  { id: 'tide_all_rage', name: '五海怒潮', desc: '五张海图都在怒潮档位成功撤离', hint: '在五张海图分别选择「怒潮」并撤离', img: 'evacuate' },
  { id: 'contract_first', name: '与海签约', desc: '签下第一份深海契约', hint: '在海面找到契约石碑，停船完成签约', img: 'relic' },
  { id: 'contract_10', name: '契约常客', desc: '累计完成 10 份深海契约', hint: '多局累计签下 10 份深海契约', img: 'relic' },

  // ── 图鉴收集 ──
  { id: 'all_bosses', name: '海兽图鉴', desc: '图鉴收录全部 5 只 BOSS', hint: '在五片海分别斩杀对应 BOSS', img: 'recon' },
  { id: 'all_weapons', name: '军械库', desc: '图鉴收录全部主动武器', hint: '在局内把全部主动武器各拿一次', img: 'evolve' },
  { id: 'all_evolutions', name: '百炼成钢', desc: '图鉴收录全部进化形态', hint: '完成全部武器的进化线', img: 'evolve' },
  { id: 'all_items', name: '百宝囊', desc: '图鉴收录全部道具', hint: '在局内拾取并使用/携带全部道具', img: 'relic' },
  { id: 'all_maps_codex', name: '旧海图', desc: '图鉴收录全部 5 张海图', hint: '在五张海图各完成一次航行', img: 'compass' },

  // ── 5 个探索成就（M5）：只读世界档状态，不参与局内平衡 ──
  { id: 'world_first_light', name: '第一道航迹', desc: '在海图上定位第一片海域', hint: '进入海图，点亮珊瑚礁湖', img: 'compass' },
  { id: 'world_two_seas', name: '雾里两盏灯', desc: '定位 2 片海域', hint: '追查线索，点亮第二片海', img: 'recon' },
  { id: 'world_five_seas', name: '五海通图', desc: '定位全部 5 片海域', hint: '把五片海的迷雾全部推开', img: 'evolve' },
  { id: 'world_first_clear', name: '首航归港', desc: '首次测绘通关任意海域', hint: '撑到 2:50 并成功撤离', img: 'anchor' },
  { id: 'world_ending', name: '航线收束', desc: '走完五区主线，看到结局', hint: '通关渔村浅滩的终局航次', img: 'evacuate' },
  // ── 世界档长线补充 ──
  { id: 'world_all_blueprints', name: '图纸齐全', desc: '集齐五张海域图纸', hint: '首通五片海，带回全部图纸', img: 'relic' },
  { id: 'world_all_survey', name: '测绘全图', desc: '五片海全部完成测绘', hint: '把每片海的测绘度都推进到 3/3', img: 'compass' },
  // 三层终局（P18-A7）：结算页主动加码才解锁后两层
  { id: 'endgame_tidefloor', name: '潮底', desc: '第一层 · 潮底：完成一次标准航行结算', hint: '打完一局标准航行（胜负皆可）', img: 'ach_first_win' },
  { id: 'endgame_abyss', name: '深渊渡者', desc: '第二层 · 深渊续行：主动下潜并撑过 90 秒', hint: '在潮底结算页选择「深渊续行」并渡过多层', img: 'ach_endless_5min' },
  { id: 'endgame_eye', name: '海眼终局', desc: '第三层 · 海眼：渡过多层后撑过海眼 60 秒', hint: '通过深渊续行后，在结算页挑战海眼', img: 'ach_boss_slayer' },
];

const BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));
const SHIP_IDS = Object.keys(SHIP_MASTERY);

export function achievement(id) { return BY_ID[id] || null; }

// run: 本局摘要；archive: Archive 实例（判定前，尚未写入本局）
export function evaluate(run = {}, archive = null) {
  const data = archive && archive.data ? archive.data : {};
  const out = [];
  const add = (id, ok) => {
    if (!ok) return;
    if (archive && archive.hasAch && archive.hasAch(id)) return;
    if (!out.includes(id)) out.push(id);
  };
  // 本船熟练度：优先用接入层算好的 levelAfter，否则按当前经验 + 本局经验推算
  const mastered = {};
  for (const id of SHIP_IDS) mastered[id] = masteryLevelForXp(id, (data.mastery || {})[id] | 0);
  if (run.shipId && SHIP_IDS.includes(run.shipId)) {
    if (run.masteryLevelAfter) mastered[run.shipId] = Math.max(mastered[run.shipId], run.masteryLevelAfter | 0);
    else {
      const gain = Number(run.masteryXp) || runMasteryXp(run);
      mastered[run.shipId] = Math.max(mastered[run.shipId], masteryLevelForXp(run.shipId, ((data.mastery || {})[run.shipId] | 0) + gain));
    }
  }
  const anyMastery = (n) => SHIP_IDS.some((id) => mastered[id] >= n);
  const allMastery = (n) => SHIP_IDS.every((id) => mastered[id] >= n);

  add('first_win', !!run.win);
  add('no_item_win', !!run.win && (run.itemsUsed | 0) === 0);
  add('triple_evo', (run.evolutions | 0) >= 3);
  add('ice_survive', !!run.win && run.mapStyle === 'strait');
  add('boss_slayer', (run.bossKills | 0) > 0 || !!run.bossType);
  add('kill_300', (run.kills | 0) >= 300);
  add('endless_5min', !!run.endless && (Number(run.time) || 0) >= 300);
  add('endless_10min', !!run.endless && (Number(run.time) || 0) >= 600);
  add('deep_hunter', ((data.bossKills | 0) + Math.max(0, run.bossKills | 0)) >= 3);
  add('challenge_clear', !!run.challengeId && !!run.win);
  add('no_supply_clear', !!run.win && run.challengeId === 'challenge:no_supply');
  add('bare_hull_clear', !!run.win && run.challengeId === 'challenge:bare_hull');
  add('veteran', ((data.runs | 0) + 1) >= 10);

  // 5 船驾驶
  for (const [shipId, id] of SHIP_ACH) add(id, run.shipId === shipId);

  // 熟练度
  add('mastery_3', anyMastery(3));
  add('mastery_5', anyMastery(5));
  add('mastery_all', allMastery(2));
  add('mastery_captain', allMastery(5));

  // 5 图撤离
  for (const [mapStyle, id] of MAP_ACH) add(id, !!run.win && run.mapStyle === mapStyle);
  const tideClears = (map) => {
    const a = (data.tide || {})[map];
    if (!Array.isArray(a)) return 0;
    return (a[0] | 0) + (a[1] | 0) + (a[2] | 0);
  };
  const mapCleared = (map) => tideClears(map) > 0 || (!!run.win && run.mapStyle === map);
  add('map_all_clear', MAP_ORDER.every(mapCleared));

  // 潮汐与契约
  const tideTier = Math.max(0, Math.min(2, run.tideTier | 0));
  add('tide_rise_clear', !!run.win && tideTier >= 1);
  add('tide_rage_clear', !!run.win && tideTier >= 2);
  const tideRage = (map) => {
    const a = (data.tide || {})[map];
    return (Array.isArray(a) && (a[2] | 0) > 0) || (!!run.win && run.mapStyle === map && tideTier >= 2);
  };
  add('tide_all_rage', MAP_ORDER.every(tideRage));
  const contractsNow = Math.max(0, run.contractsDone | 0);
  add('contract_first', contractsNow >= 1);
  add('contract_10', ((data.contracts | 0) + contractsNow) >= 10);

  // 挑战全通
  const ch = data.challenge || {};
  const cleared = (id) => {
    const c = ch[id];
    return !!((c && (c.clears | 0) > 0) || (run.win && run.challengeId === id));
  };
  add('challenge_all', cleared('challenge:no_supply') && cleared('challenge:bare_hull'));

  // 三层终局（P18-A7）
  add('endgame_tidefloor', (run.endgameLayer | 0) === 1);
  add('endgame_abyss', (run.endgameLayer | 0) === 2 && !!run.win);
  add('endgame_eye', (run.endgameLayer | 0) === 3 && !!run.win);

  // 图鉴
  if (FISH_ORDER.length) {
    const have = new Set(Object.keys(data.fish || {}).filter((k) => (data.fish[k] | 0) > 0));
    for (const k of run.fishKinds || []) have.add(k);
    add('all_fish', FISH_ORDER.every((k) => have.has(k)));
  }
  const haveBoss = new Set(Object.keys(data.bosses || {}).filter((k) => (data.bosses[k] | 0) > 0));
  if (run.bossType) haveBoss.add(run.bossType);
  add('all_bosses', BOSS_ORDER.every((k) => haveBoss.has(k)));
  const haveW = new Set(Object.keys(data.weapons || {}).filter((k) => (data.weapons[k] | 0) > 0));
  for (const id of Object.keys(run.weapons || {})) if ((run.weapons[id] | 0) > 0) haveW.add(id);
  add('all_weapons', WEAPON_ORDER.every((k) => haveW.has(k)));
  const haveE = new Set(Object.keys(data.evolutions || {}).filter((k) => (data.evolutions[k] | 0) > 0));
  for (const n of run.evoNames || []) haveE.add(n);
  add('all_evolutions', EVOLUTIONS.every((e) => haveE.has(e.name)));
  const haveI = new Set(Object.keys(data.items || {}).filter((k) => (data.items[k] | 0) > 0));
  for (const k of run.itemKinds || []) haveI.add(k);
  add('all_items', ITEM_ORDER.every((k) => haveI.has(k)));
  const haveM = new Set(Object.keys(data.maps || {}).filter((k) => (data.maps[k] | 0) > 0));
  if (run.mapStyle) haveM.add(run.mapStyle);
  add('all_maps_codex', MAP_ORDER.every((k) => haveM.has(k)));
  return out;
}

export function namesOf(ids = []) {
  return ids.map((id) => (BY_ID[id] || {}).name).filter(Boolean);
}

// M5 探索成就：只读世界档，由 WorldGame 在回港/结算时判定；不进入局内结算口径
export function evaluateWorld(save) {
  if (!save) return [];
  let located = 0, cleared = 0;
  for (const id of REGION_ORDER) {
    if (save.isLocated(id)) located += 1;
    const r = save.region(id);
    if (r && r.cleared) cleared += 1;
  }
  const out = [];
  const add = (id, ok) => { if (ok && !out.includes(id)) out.push(id); };
  add('world_first_light', located >= 1);
  add('world_two_seas', located >= 2);
  add('world_five_seas', located >= REGION_ORDER.length);
  add('world_first_clear', cleared >= 1);
  add('world_ending', !!(save.isEnding && save.isEnding()));
  add('world_all_blueprints', (save.blueprintCount ? save.blueprintCount() : 0) >= 5);
  add('world_all_survey', REGION_ORDER.every((id) => save.stateOf(id) === 'surveyed'));
  return out;
}
