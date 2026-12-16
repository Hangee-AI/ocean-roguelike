// 轻量成就：定义 + 结算判定。
// 只读本局摘要与档案，不碰玩法数值；达成反馈由接入层负责（HUD 横幅 / 结算回执）。
import { FISH_ORDER } from './codexdata.js';
import { REGION_ORDER } from './worlddata.js';

export const ACHIEVEMENTS = [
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
  // 5 个探索成就（M5）：只读世界档状态，不参与局内平衡
  { id: 'world_first_light', name: '第一道航迹', desc: '在海图上定位第一片海域', hint: '进入海图，点亮珊瑚礁湖', img: 'compass' },
  { id: 'world_two_seas', name: '雾里两盏灯', desc: '定位 2 片海域', hint: '追查线索，点亮第二片海', img: 'recon' },
  { id: 'world_five_seas', name: '五海通图', desc: '定位全部 5 片海域', hint: '把五片海的迷雾全部推开', img: 'evolve' },
  { id: 'world_first_clear', name: '首航归港', desc: '首次测绘通关任意海域', hint: '撑到 2:50 并成功撤离', img: 'anchor' },
  { id: 'world_ending', name: '航线收束', desc: '走完五区主线，看到结局', hint: '通关渔村浅滩的终局航次', img: 'evacuate' },
  // 三层终局（P18-A7）：结算页主动加码才解锁后两层
  { id: 'endgame_tidefloor', name: '潮底', desc: '第一层 · 潮底：完成一次标准航行结算', hint: '打完一局标准航行（胜负皆可）', img: 'ach_first_win' },
  { id: 'endgame_abyss', name: '深渊渡者', desc: '第二层 · 深渊续行：主动下潜并撑过 90 秒', hint: '在潮底结算页选择「深渊续行」并渡过多层', img: 'ach_endless_5min' },
  { id: 'endgame_eye', name: '海眼终局', desc: '第三层 · 海眼：渡过多层后撑过海眼 60 秒', hint: '通过深渊续行后，在结算页挑战海眼', img: 'ach_boss_slayer' },
];

const BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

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
  add('first_win', !!run.win);
  add('no_item_win', !!run.win && (run.itemsUsed | 0) === 0);
  add('triple_evo', (run.evolutions | 0) >= 3);
  add('ice_survive', !!run.win && run.mapStyle === 'strait');
  add('boss_slayer', (run.bossKills | 0) > 0 || !!run.bossType);
  add('kill_300', (run.kills | 0) >= 300);
  add('endless_5min', !!run.endless && (Number(run.time) || 0) >= 300);
  add('deep_hunter', ((data.bossKills | 0) + Math.max(0, run.bossKills | 0)) >= 3);
  add('challenge_clear', !!run.challengeId && !!run.win);
  add('veteran', ((data.runs | 0) + 1) >= 10);
  add('endgame_tidefloor', (run.endgameLayer | 0) === 1);
  add('endgame_abyss', (run.endgameLayer | 0) === 2 && !!run.win);
  add('endgame_eye', (run.endgameLayer | 0) === 3 && !!run.win);
  if (FISH_ORDER.length) {
    const have = new Set(Object.keys(data.fish || {}).filter((k) => (data.fish[k] | 0) > 0));
    for (const k of run.fishKinds || []) have.add(k);
    add('all_fish', FISH_ORDER.every((k) => have.has(k)));
  }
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
  return out;
}
