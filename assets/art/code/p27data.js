// P27「内容纵深与质量双升」内容注册表：只追加，不删除 P24/P25/P26 任何内容。
// 所有新增战斗规则由 p27game.js 在子包内实现，主包只负责动态载入 p27.js。
import { CONFIG } from '../../../js/config.js';
import {
  FISH_ORDER, FISH, BOSS_ORDER, BOSS, MAP_ORDER, MAPS,
  WEAPON_ORDER, WEAPON_DESC, WEAPON_COST, WEAPON_LORE, WEAPON_LORE_SHORT,
  PASSIVE_ORDER, EVOLUTIONS, EVO_BY_CARD, EVO_BY_WEAPON, EVO_STATES, EVO_PARTNER, EVO_CHAINS,
  ITEM_ORDER, ITEM_NAMES, ITEM_CAT, ITEM_LORE, ITEM_RULE,
} from '../../../js/codexdata.js';
import { BIOME_BOSSES, RUN_EVENTS } from '../../../js/content.js';
import { CONTRACTS, CONTRACT_ORDER } from '../../../js/contracts.js';
import { ACHIEVEMENTS } from '../../../js/achievements.js';
import { JOURNAL, JOURNAL_IDS, JOURNAL_BY_ID } from '../../../js/narrative.js';
import { REGION_ORDER, REGIONS, STORY as WSTORY, STORY_ORDER, BLUEPRINT_IDS } from '../../../js/worlddata.js';
import { SHIP_MASTERY, MASTERY_MAX } from '../../../js/mastery.js';
import { registerArchiveIds } from '../../../js/archive.js';
import { ANOMALIES, ANOMALY_ORDER, anomalyCodexKey } from '../../../js/anomalies.js';
import { BOSS_PHASE2 } from '../../../js/bossPhase2.js';
import { KIND_LOOK, KIND_ASPECT } from '../../../js/fauna.js';

export const P27_REGIONS = ['mirror', 'ember'];
export const P27_SHIPS = ['ship_mirror', 'ship_ember'];
export const P27_WEAPONS = ['mirrorcannon', 'mirrorblade', 'refractlance', 'twincase', 'moltencannon', 'oilbag', 'steamcloud', 'emberlamp'];
export const P27_PASSIVES = ['mirrorRes', 'refractFocus', 'twinEcho', 'oilTouch', 'heatCore', 'ashBell'];
export const P27_EVOS = ['evolveMirrorcannon', 'evolveMirrorblade', 'evolveRefractlance', 'evolveTwincase', 'evolveMoltencannon', 'evolveOilbag', 'evolveSteamcloud', 'evolveEmberlamp', 'branchLightning', 'branchFrost', 'branchWhaleoil', 'branchFrostlance'];
export const P27_MIRROR_ENEMIES = ['twinEcho', 'prismRay', 'mirrorShell', 'echoFish', 'zoneAnchor', 'mirrorDart'];
export const P27_EMBER_ENEMIES = ['oilSac', 'lavaShell', 'steamWisp', 'ventGuard', 'fuseEel', 'slagRoller'];
export const P27_ENEMIES = [...P27_MIRROR_ENEMIES, ...P27_EMBER_ENEMIES];
export const P27_ELITES = ['mirrorPriest', 'mirrorHunter', 'forgeWarden', 'emberRay'];
export const P27_ITEMS = ['mirrorShard', 'echoPearl', 'refractedLens', 'twinTideFlag', 'oilGourd', 'emberHeart', 'steamJar', 'forgeBellows'];
export const P27_CONTRACTS = ['mirrorPact', 'echoDebt', 'emberPact', 'ashOath'];
export const P27_AFFIXES = ['p27Ward', 'p27Split', 'p27Delay', 'p27Reflect', 'p27Ignite', 'p27Berserk'];
export const P27_ANOMALIES = ['twinMirror', 'mirrorRain', 'oilTide', 'emberRain', 'steamWall', 'lowMoon'];
export const P27_ACH = [
  'p27_mirror_clear', 'p27_ember_clear', 'p27_mirrorboss', 'p27_emberboss', 'p27_ship_mirror_win', 'p27_ship_ember_win',
  'p27_evo_mirrorcannon', 'p27_evo_mirrorblade', 'p27_evo_refractlance', 'p27_evo_twincase', 'p27_evo_moltencannon', 'p27_evo_oilbag',
  'p27_evo_steamcloud', 'p27_evo_emberlamp', 'p27_evo_branch_lightning', 'p27_evo_branch_frost', 'p27_evo_branch_whaleoil', 'p27_evo_branch_frostlance',
  'p27_all_regions_visit', 'p27_elite_hunter',
];

// ── 8 把主动武器 + 6 个被动 ──
export const P27_DATA = {
  weapons: {
    mirrorcannon: { name: '镜光炮', icon: 'mirrorcannon', short: '齐射 0.6 秒后镜像复现', desc: '齐射 0.6 秒后从镜像位置复现一次，复现位置随你走位改变。', cost: '伤害 55% · 镜像延迟 0.6s', lore: '炮口照着海面开火，海面照着炮口还了一炮。', field: '镜光炮', passive: 'mirrorRes' },
    mirrorblade: { name: '倒映刃', icon: 'mirrorblade', short: '沿镜像路径回旋，往返命中引爆镜爆', desc: '回旋刃沿镜像路径返回；同一敌人被往返命中触发一次镜爆。', cost: '射程 300 · 往返镜爆 30', lore: '刀刃飞出去时是影子，回来时才是真的。', field: '倒映刃', passive: 'twinEcho' },
    refractlance: { name: '折光矛', icon: 'refractlance', short: '光束沿边缘最多反射 3 次', desc: '光束沿战场边缘最多反射 3 次，可以折返击中身后的敌人。', cost: '射程 420 · 反射 3 次', lore: '光不走直线，它只是懒得绕远路。', field: '折光矛', passive: 'refractFocus' },
    twincase: { name: '双镜匣', icon: 'twincase', short: '两侧浮匣交替齐射，交叉封路', desc: '两枚浮空镜匣在船两侧交替齐射，与主炮形成交叉弹幕。', cost: '浮匣 2 · 交替间隔 0.55s', lore: '它们不看你，只看彼此，然后同时开火。', field: '双镜匣', passive: 'twinEcho' },
    moltencannon: { name: '熔流炮', icon: 'moltencannon', short: '船头铺出熔流，经过的敌人持续灼烧', desc: '朝船头铺出一条短暂熔流，经过的敌人持续灼烧。', cost: '熔流长 220 · 灼烧 6/s', lore: '海被烫开一道口子，伤口久久不肯合上。', field: '熔流炮', passive: 'heatCore' },
    oilbag: { name: '油囊炮', icon: 'oilbag', short: '抛油成池，遇火爆炸', desc: '抛出油囊形成油池，任何火焰或熔流点燃后产生范围爆炸。', cost: '油池半径 64 · 爆炸 44', lore: '油囊砸在甲板上没有声音，只有一股慢慢散开的黑。', field: '油囊炮', passive: 'oilTouch' },
    steamcloud: { name: '蒸云铃', icon: 'steamcloud', short: '蒸汽云减速敌人与弹幕，并显形隐身敌人', desc: '释放蒸汽云，减速云中的敌人和敌方弹幕，并显形云中敌人。', cost: '云半径 86 · 减速 40%', lore: '铃声闷在雾里，偷看的眼睛却一下子全亮了。', field: '蒸云铃', passive: 'ashBell' },
    emberlamp: { name: '烬星灯', icon: 'emberlamp', short: '浮灯周期投烬火，击杀延长浮灯时间', desc: '一盏跟随船的浮灯，周期向附近敌人投下烬火；击杀会延长浮灯时间。', cost: '持续 8s · 烬火冷却 1.1s', lore: '灯芯早就灭了，可它每次落下，海面都多一个焦黑的点。', field: '烬星灯', passive: 'ashBell' },
  },
  passives: {
    mirrorRes: { name: '镜面谐振', desc: '镜像复制伤害 +20%/级 · 镜面潮带额外复现一次', maxLevel: 3, per: 0.2 },
    refractFocus: { name: '折光聚焦', desc: '折光矛反射次数 +1（Lv2 起）· 折返命中伤害 +15%/级', maxLevel: 3, per: 0.15 },
    twinEcho: { name: '双影回声', desc: '倒映刃/双镜匣每次多 1 枚镜像弹（Lv2 起）· 镜爆半径 +15%/级', maxLevel: 3, per: 0.15 },
    oilTouch: { name: '油引', desc: '油池半径 +15%/级 · 点燃爆炸伤害 +20%/级', maxLevel: 3, per: 0.2 },
    heatCore: { name: '蓄热膛', desc: '灼烧伤害 +20%/级 · 蒸汽云减速 +10%/级', maxLevel: 3, per: 0.2 },
    ashBell: { name: '余烬钟', desc: '烬星灯持续 +1 秒/级 · 点燃击杀回复 0.8%/级 船体', maxLevel: 3, per: 0.8 },
  },
};

const WP = {
  mirrorcannon: { interval: [1.6, 1.48, 1.38, 1.28, 1.18], damage: [18, 24, 31, 39, 48], range: [330, 350, 370, 390, 415] },
  mirrorblade: { interval: [1.55, 1.42, 1.3, 1.2, 1.1], damage: [20, 26, 33, 41, 50], range: [270, 290, 310, 330, 355] },
  refractlance: { interval: [1.9, 1.74, 1.6, 1.48, 1.36], damage: [26, 34, 43, 54, 66], range: [380, 400, 420, 440, 465] },
  twincase: { interval: [1.25, 1.15, 1.06, 0.98, 0.9], damage: [12, 16, 21, 27, 34], range: [290, 310, 330, 350, 375] },
  moltencannon: { interval: [2.0, 1.84, 1.7, 1.58, 1.45], damage: [14, 19, 25, 32, 40], range: [200, 210, 220, 232, 246] },
  oilbag: { interval: [2.3, 2.12, 1.96, 1.82, 1.68], damage: [16, 22, 29, 37, 46], range: [300, 320, 340, 360, 385] },
  steamcloud: { interval: [3.0, 2.78, 2.58, 2.4, 2.22], damage: [8, 11, 14, 18, 22], range: [260, 280, 300, 320, 340] },
  emberlamp: { interval: [1.35, 1.25, 1.16, 1.08, 1.0], damage: [15, 20, 26, 33, 41], range: [260, 280, 300, 320, 345] },
};

for (const id of P27_WEAPONS) {
  const d = P27_DATA.weapons[id]; const s = WP[id];
  CONFIG.weapons[id] = {
    name: d.name, maxLevel: 5, interval: s.interval, damage: s.damage, range: s.range,
    radius: [0, 0, 0, 0, 0], pierce: [0, 0, 0, 0, 0], desc: d.desc, p27: true,
  };
  if (!WEAPON_ORDER.includes(id)) WEAPON_ORDER.push(id);
  WEAPON_DESC[id] = d.desc; WEAPON_COST[id] = d.cost; WEAPON_LORE[id] = d.lore; WEAPON_LORE_SHORT[id] = d.short;
}
for (const id of P27_PASSIVES) {
  const d = P27_DATA.passives[id];
  CONFIG.weapons[id] = { name: d.name, maxLevel: d.maxLevel, desc: d.desc, per: d.per, p27: true };
  if (!CONFIG.buildFocus.passives.includes(id)) CONFIG.buildFocus.passives.push(id);
  if (!PASSIVE_ORDER.includes(id)) PASSIVE_ORDER.push(id);
  WEAPON_DESC[id] = d.desc; WEAPON_COST[id] = `被动 · Lv1-${d.maxLevel}`; WEAPON_LORE[id] = d.desc; WEAPON_LORE_SHORT[id] = d.desc;
}

// ── 12 条进化：8 条新武器进化 + 4 条既有武器支线 ──
const EVO_DEFS = [
  { name: '镜海双映', weapon: 'mirrorcannon', passive: 'mirrorRes', cardId: 'evolveMirrorcannon', icon: 'evo_mirrorcannon', desc: '镜像齐射变为两道，复现伤害 70% · 命中镜印目标再碎一次', lore: '一炮打出去，海面回了三声。', synergy: '镜光炮 → 镜海双映', morph: '双镜重炮', color: '#d8e8ff' },
  { name: '千镜回刃', weapon: 'mirrorblade', passive: 'twinEcho', cardId: 'evolveMirrorblade', icon: 'evo_mirrorblade', desc: '回旋刃 +1 枚镜像刃 · 镜爆半径 ×1.6 并留下短暂镜裂区', lore: '每一面碎镜里都有一把刃在往回飞。', synergy: '倒映刃 → 千镜回刃', morph: '双刃镜轮', color: '#c8d8ff' },
  { name: '万折光河', weapon: 'refractlance', passive: 'refractFocus', cardId: 'evolveRefractlance', icon: 'evo_refractlance', desc: '折光矛反射 +2 次并分裂为两束 · 每次折返伤害 +25%', lore: '光在边缘折了又折，最后从敌人背后回来。', synergy: '折光矛 → 万折光河', morph: '折光长矛', color: '#bfe8ff' },
  { name: '双镜天穹', weapon: 'twincase', passive: 'twinEcho', cardId: 'evolveTwincase', icon: 'evo_twincase', desc: '浮匣齐射变为四连交叉 · 两匣之间连成切割镜线', lore: '两枚镜匣不再交替，它们同时说话。', synergy: '双镜匣 → 双镜天穹', morph: '四镜浮匣', color: '#e0d8ff' },
  { name: '熔海裂谷', weapon: 'moltencannon', passive: 'heatCore', cardId: 'evolveMoltencannon', icon: 'evo_moltencannon', desc: '熔流变为三道扇形并延长 40% · 灼烧敌人死亡时炸开火星', lore: '海面被划开三道口子，里面全是火。', synergy: '熔流炮 → 熔海裂谷', morph: '三膛熔炮', color: '#ffb070' },
  { name: '火海连城', weapon: 'oilbag', passive: 'oilTouch', cardId: 'evolveOilbag', icon: 'evo_oilbag', desc: '一次抛出 2 个油囊 · 点燃后油池连爆并留下火墙 3 秒', lore: '第一把火点起来，整片海都急着跟上。', synergy: '油囊炮 → 火海连城', morph: '双囊油炮', color: '#ffc060' },
  { name: '雾海蒸腾', weapon: 'steamcloud', passive: 'ashBell', cardId: 'evolveSteamcloud', icon: 'evo_steamcloud', desc: '蒸汽云半径 ×1.4 并跟随船移动 · 云中敌人受火伤 +35%', lore: '雾跟着船走，把藏着的东西一件件照出来。', synergy: '蒸云铃 → 雾海蒸腾', morph: '蒸汽铜铃', color: '#c8e0d8' },
  { name: '烬海长明', weapon: 'emberlamp', passive: 'ashBell', cardId: 'evolveEmberlamp', icon: 'evo_emberlamp', desc: '浮灯 +1 盏且不熄灭 · 烬火命中留下短暂火环', lore: '两盏灯轮流落下，海面再没有黑的时候。', synergy: '烬星灯 → 烬海长明', morph: '双盏浮灯', color: '#ffd080' },
  { name: '雷泽引潮', weapon: 'lightning', passive: 'compass', cardId: 'branchLightning', icon: 'evo_branchLightning', branch: true, desc: '雷击在湿身敌人间额外传导一次 · 落点留下 2 秒雷泽区', lore: '水把雷带到了更远的地方。', synergy: '雷击 → 雷泽引潮', morph: '引潮雷杖', color: '#b8e0ff' },
  { name: '冰封回廊', weapon: 'frost', passive: 'tide', cardId: 'branchFrost', icon: 'evo_branchFrost', branch: true, desc: '冰环不再只减速：冻结的敌人死亡时碎成冰爆 · 冰环留下冰墙 2 秒', lore: '冷到极处，连回声都结成了墙。', synergy: '寒潮 → 冰封回廊', morph: '回廊冰环', color: '#c0ecff' },
  { name: '油火焚海', weapon: 'whaleoil', passive: 'ember', cardId: 'branchWhaleoil', icon: 'evo_branchWhaleoil', branch: true, desc: '鲸油弹留下油池并立即点燃 · 火焰会连锁点燃周围油池', lore: '鲸油烧起来没有烟，只有一整片海在亮。', synergy: '燃海鲸油 → 油火焚海', morph: '焚海油罐', color: '#ffb060' },
  { name: '镜河折返', weapon: 'frostlance', passive: 'compass', cardId: 'branchFrostlance', icon: 'evo_branchFrostlance', branch: true, desc: '冰河贯穿到边缘后折返一次 · 折返段留下减速冰痕', lore: '光束从海的尽头折回来，带了一身冷气。', synergy: '冰河贯潮 → 镜河折返', morph: '折返冰矛', color: '#d0e8ff' },
];
export const P27_EVO_DEFS = EVO_DEFS;
for (const e of EVO_DEFS) {
  if (EVOLUTIONS.some((x) => x.cardId === e.cardId)) continue;
  const rec = { ...e, branch: !!e.branch };
  EVOLUTIONS.push(rec);
  EVO_BY_CARD[e.cardId] = rec;
  (EVO_BY_WEAPON[e.weapon] || (EVO_BY_WEAPON[e.weapon] = [])).push(rec);
  if (!EVO_STATES.includes(e.weapon)) EVO_STATES.push(e.weapon);
  if (!rec.branch) {
    EVO_PARTNER[e.weapon] = e.passive;
    EVO_CHAINS[e.weapon] = { name: e.name, branchName: null, withId: e.passive, withName: (CONFIG.weapons[e.passive] || {}).name || e.passive };
  }
}

// ── 12 个新敌人（6 镜潮 + 6 熔潮） ──
export const P27_ENEMY_DEFS = {
  twinEcho: { name: '双生鳐', role: '成对复制', bio: '总是一对出现；死掉一条，另一条会立刻红眼加速。', tip: '同时打残两条，再一起收掉', w: [0, 0, 0, 0, 0, 0, 8, 10], biome: 'mirror', radius: 0.95, hp: 1.25, speed: 0.95, dmg: 0.9, xp: 3, color: '#b8d8ff' },
  prismRay: { name: '折光鳐', role: '投射反射', bio: '翼膜像三棱镜，隔一段时间把船的位置折成一道反射弹。', tip: '看到它翼膜亮白就横移，别站原地', w: [0, 0, 0, 0, 0, 0, 7, 9], biome: 'mirror', radius: 0.92, hp: 1.35, speed: 0.82, dmg: 0.95, xp: 3, color: '#b0e8ff' },
  mirrorShell: { name: '镜甲龟', role: '镜面护盾', bio: '龟壳表面是一层水镜，前两次命中会被滑开大半。', tip: '先打碎镜甲；高频率武器最快破盾', w: [0, 0, 0, 0, 0, 0, 5, 8], biome: 'mirror', radius: 1.12, hp: 1.8, speed: 0.62, dmg: 0.9, xp: 4, color: '#9fc8e8' },
  echoFish: { name: '回声鱼', role: '延迟回声', bio: '受击后把这一击记下来，1.4 秒后在原地炸出一圈回声。', tip: '打一下就走，回音圈亮起后离开', w: [0, 0, 0, 0, 0, 0, 6, 9], biome: 'mirror', radius: 0.86, hp: 1.15, speed: 1.02, dmg: 0.8, xp: 3, color: '#c8c0ff' },
  zoneAnchor: { name: '镜钉鱼', role: '区域封锁', bio: '会朝船的对称位置抛下折光钉，圈内减速并持续受伤。', tip: '不要贴着对称圈走；把钉圈引到空处', w: [0, 0, 0, 0, 0, 0, 5, 8], biome: 'mirror', radius: 0.9, hp: 1.45, speed: 0.78, dmg: 0.85, xp: 4, color: '#a8b8f0' },
  mirrorDart: { name: '镜梭', role: '高速冲撞', bio: '停顿亮线后沿直线高速冲过来，撞空会短暂发懵。', tip: '看到虚线就先横移，等它冲空再打', w: [0, 0, 0, 0, 0, 0, 7, 10], biome: 'mirror', radius: 0.78, hp: 0.95, speed: 1.12, dmg: 1.1, xp: 3, color: '#e0f0ff' },

  oilSac: { name: '油囊鱼', role: '油囊遗油', bio: '肚子里全是黑油，死后会在水面留下一滩可点燃的油池。', tip: '别在油池里打火；用火焰武器主动点它', w: [0, 0, 0, 0, 0, 0, 8, 11], biome: 'ember', radius: 0.96, hp: 1.2, speed: 0.9, dmg: 0.85, xp: 3, color: '#c8a050' },
  lavaShell: { name: '熔壳蟹', role: '熔壳重甲', bio: '壳缝里流着熔岩，受击会向四周溅出灼热火星。', tip: '远程消耗；它贴近时先闪开再打', w: [0, 0, 0, 0, 0, 0, 5, 8], biome: 'ember', radius: 1.15, hp: 1.9, speed: 0.6, dmg: 1.0, xp: 4, color: '#e07050' },
  steamWisp: { name: '蒸汽幽灵', role: '蒸汽隐身', bio: '缩在蒸汽里只露两只眼；被蒸云铃照到或受击才现形。', tip: '用蒸云铃显形，或范围攻击逼它出来', w: [0, 0, 0, 0, 0, 0, 6, 9], biome: 'ember', radius: 0.84, hp: 1.1, speed: 0.98, dmg: 0.8, xp: 3, color: '#d8e0d8' },
  ventGuard: { name: '喷口守卫', role: '喷口伏击', bio: '停在喷口旁，隔一段时间把船的位置标成喷发点。', tip: '脚下亮红圈就离开；把它引到油池边', w: [0, 0, 0, 0, 0, 0, 5, 8], biome: 'ember', radius: 1.0, hp: 1.55, speed: 0.68, dmg: 0.95, xp: 4, color: '#e09858' },
  fuseEel: { name: '引信鳗', role: '连锁点燃', bio: '身上拖着一根火星引信；死后爆炸并点燃周围油池。', tip: '别贴着它杀；把爆炸方向留给鱼群', w: [0, 0, 0, 0, 0, 0, 7, 10], biome: 'ember', radius: 0.82, hp: 0.95, speed: 1.18, dmg: 0.8, xp: 3, color: '#ffd060' },
  slagRoller: { name: '熔渣滚鱼', role: '滚冲留火', bio: '把自己卷成熔渣球滚过来，身后拖出一条燃烧的渣道。', tip: '别沿直线逃；绕着它滚过的渣道走', w: [0, 0, 0, 0, 0, 0, 6, 9], biome: 'ember', radius: 0.94, hp: 1.4, speed: 0.84, dmg: 1.0, xp: 4, color: '#ff8848' },
};

export const P27_ELITE_DEFS = {
  mirrorPriest: { name: '镜潮祭司', base: 'prismRay', role: '对称弹幕', color: '#d8e0ff', hpMul: 3.2 },
  mirrorHunter: { name: '倒影猎手', base: 'mirrorDart', role: '镜像冲猎', color: '#c0d8ff', hpMul: 3.0 },
  forgeWarden: { name: '铸炉看守', base: 'ventGuard', role: '熔炉封锁', color: '#ffb060', hpMul: 3.4 },
  emberRay: { name: '炽尾鳐', base: 'slagRoller', role: '火尾回旋', color: '#ff9050', hpMul: 3.1 },
};

for (const id of P27_ENEMIES) {
  const d = P27_ENEMY_DEFS[id];
  if (!FISH_ORDER.includes(id)) FISH_ORDER.push(id);
  FISH[id] = { name: d.name, img: `p27Fish_${id}`, art: `p27Fish_${id}`, role: d.role, bio: d.bio, tip: d.tip };
  CONFIG.fish.kinds[id] = { name: d.name, w: d.w.slice(), radius: d.radius, hp: d.hp, speed: d.speed, dmg: d.dmg, xp: d.xp, p27: id, biome: d.biome, tip: d.tip };
  // 成品立绘接入：让 FishSchool 走 p27Fish_<id> 真图（assets/art/p27/enemy/*.png）
  KIND_LOOK[id] = { art: `p27Fish_${id}`, scale: 1.1, span: 6.0, accent: d.color || '#9fd8ea', pose: 'flex' };
  KIND_ASPECT[id] = 1.15;
}
for (const id of P27_ELITES) {
  const d = P27_ELITE_DEFS[id];
  // 精英单独登记在运行表，不挤占 28 个常规敌人数
  P27_ELITE_DEFS[id] = d;
}

// ── 6 个新精英词缀 ──
export const P27_AFFIX_DEFS = {
  p27Ward: { name: '镜护', hp: 1.2, speed: 0.95, ring: '#b8dcff', tip: '开场自带一层镜护，挡下一次攻击；破盾后短暂易伤', biomes: ['mirror', 'ember', 'abysseye'] },
  p27Split: { name: '裂生', hp: 1.15, speed: 1.0, ring: '#c8b8ff', tip: '死亡时分裂出两条小个体：尽快收掉或留范围伤害', biomes: ['mirror', 'ember', 'abysseye'] },
  p27Delay: { name: '迟爆', hp: 1.1, speed: 0.96, ring: '#ffd8a0', tip: '死后 1.2 秒原地爆炸：离开红圈再走', biomes: ['mirror', 'ember', 'abysseye'] },
  p27Reflect: { name: '反照', hp: 1.15, speed: 1.0, ring: '#a8e8ff', tip: '受击隔段时间回射一枚折光弹：别停在同一角度', biomes: ['mirror', 'ember', 'abysseye'] },
  p27Ignite: { name: '引燃', hp: 1.1, speed: 1.04, ring: '#ff9860', tip: '死亡会点燃附近油池：别在油池边杀它', biomes: ['mirror', 'ember', 'abysseye'] },
  p27Berserk: { name: '狂潮', hp: 1.15, speed: 1.02, ring: '#ff7060', tip: '半血后加速并狂冲：留冲刺或控制应对', biomes: ['mirror', 'ember', 'abysseye'] },
};
for (const id of P27_AFFIXES) {
  const d = P27_AFFIX_DEFS[id];
  CONFIG.fish.affixes[id] = { name: d.name, hp: d.hp, speed: d.speed || 1, ring: d.ring, biomes: d.biomes, tip: d.tip, p27: id };
}

// ── 8 件遗物 ──
export const P27_RELIC_DEFS = {
  mirrorShard: { name: '镜潮碎片', cat: '镜潮', rule: '冲刺后下一轮齐射必带一次镜像复现（60% 伤害）', lore: '碎片握在手里是凉的，照出来的脸却比你先眨眼。' },
  echoPearl: { name: '回声珠', cat: '镜潮', rule: '击杀敌人时 28% 概率在镜面对称位置炸出回声（22 伤害）', lore: '珠子里的回声总比海面晚半拍。' },
  refractedLens: { name: '折光镜片', cat: '镜潮', rule: '镜光炮/折光矛伤害 +22%，折光矛额外反射 1 次', lore: '透过它看海，海面是折起来的。' },
  twinTideFlag: { name: '双潮旗', cat: '镜潮', rule: '镜像复制伤害 +45%，镜像持续时间 +0.8 秒', lore: '旗子一摆，海面就跟着摆出第二面。' },
  oilGourd: { name: '油葫芦', cat: '熔潮', rule: '油池持续时间 +2 秒，点燃爆炸半径 +35%', lore: '葫芦口永远擦不干净，船板上总有一圈黑。' },
  emberHeart: { name: '烬心', cat: '熔潮', rule: '灼烧敌人受到的伤害 +25%，点燃击杀爆炸范围 +30%', lore: '一颗还温热的炉渣，贴在心口会听见火声。' },
  steamJar: { name: '蒸云罐', cat: '熔潮', rule: '蒸汽云持续时间 +1.5 秒；进入蒸汽云回复 1.5% 船体', lore: '罐口一开，整条船像刚蒸过一样湿。' },
  forgeBellows: { name: '铸炉风箱', cat: '熔潮', rule: '每 9 秒风箱鼓一次：在最近敌人处喷发一次熔火（30 伤害并点燃）', lore: '没人拉它，它自己会喘气。' },
};
for (const id of P27_ITEMS) {
  const d = P27_RELIC_DEFS[id];
  if (!ITEM_ORDER.includes(id)) ITEM_ORDER.push(id);
  ITEM_NAMES[id] = d.name; ITEM_CAT[id] = d.cat; ITEM_LORE[id] = d.lore; ITEM_RULE[id] = d.rule;
  if (CONFIG.items) CONFIG.items[id] = { name: d.name, desc: d.rule };
}

// ── 4 个新契约 ──
export const P27_CONTRACT_DEFS = {
  mirrorPact: { id: 'mirrorPact', name: '镜契', short: '镜契', tag: '双影换险', color: '#b8d8ff', offerAt: 46, chance: 0.85,
    rule: '镜契：海面多映出你的火力，但倒影也会招来更快的鱼。', cost: '代价：敌群速度 +12%。', benefit: '收益：镜像复制伤害 +40%，镜像持续 +1 秒。', refuse: '拒绝：海面只剩一条船的影子。',
    codex: { hint: '接受一次镜契', mechanic: '镜像伤害 +40% / 持续 +1s · 敌群速度 +12%', bio: '你朝海面开了一炮，海面还了你两炮，也把更多东西引了过来。' },
    effect: { mirrorMul: 1.4, mirrorTime: 1.0, speed: 1.12 } },
  echoDebt: { id: 'echoDebt', name: '回声契', short: '回声', tag: '迟到的债', color: '#c8c0ff', offerAt: 62, chance: 0.82,
    rule: '回声契：击杀会留下回声替你补刀，但每隔 18 秒会有一发回声追着船炸。', cost: '代价：每 18 秒身侧落一发可躲的回声弹（10 伤害）。', benefit: '收益：击杀时 35% 概率追加一次回声伤害，遗物结算 +25%。', refuse: '拒绝：不留回声，不欠回声。',
    codex: { hint: '接受一次回声契', mechanic: '击杀回声 35% · 每 18s 可躲回声弹 · 遗物 +25%', bio: '回声先替你打了鱼，再转过头来问你讨账。' },
    effect: { echoChance: 0.35, echoInterval: 18, relicMul: 1.25 } },
  emberPact: { id: 'emberPact', name: '熔契', short: '熔契', tag: '火盛壳薄', color: '#ffb060', offerAt: 48, chance: 0.85,
    rule: '熔契：火与油更旺，但你的船壳也被烤薄了一层。', cost: '代价：船体上限 -8%。', benefit: '收益：灼烧/爆炸伤害 +30%，油池点燃范围 +25%，遗物结算 +20%。', refuse: '拒绝：甲板还是凉的。',
    codex: { hint: '接受一次熔契', mechanic: '船体 -8% · 灼烧/爆炸 +30% / 油池范围 +25% · 遗物 +20%', bio: '你把船壳借给火烤了一会儿，火答应替你多烧几条鱼。' },
    effect: { hullMul: 0.92, burnMul: 1.3, blastMul: 1.3, oilMul: 1.25, relicMul: 1.2 } },
  ashOath: { id: 'ashOath', name: '灰烬誓约', short: '灰誓', tag: '烧敌回血', color: '#ffd090', offerAt: 64, chance: 0.82,
    rule: '灰烬誓约：点燃击杀会把灰烬收回船体，但海里的鱼也会聚得更多。', cost: '代价：敌群刷新 +15%。', benefit: '收益：点燃击杀回复 1.2% 船体，烬星灯持续 +2 秒，遗物结算 +28%。', refuse: '拒绝：灰烬留海里。',
    codex: { hint: '接受一次灰烬誓约', mechanic: '刷新 +15% · 点燃击杀回血 1.2% / 浮灯 +2s · 遗物 +28%', bio: '烧过的东西不会真的消失，它们只是换一种方式回到船上。' },
    effect: { spawn: 1.15, burnHeal: 0.012, lampTime: 2, relicMul: 1.28 } },
};
for (const id of P27_CONTRACTS) {
  const d = P27_CONTRACT_DEFS[id];
  CONTRACTS[id] = { ...d, trigger: { at: d.offerAt, chance: d.chance, perRun: 1, timing: `局内第 ${d.offerAt} 秒 · 出现率 ${Math.round(d.chance * 100)}%` } };
  if (!CONTRACT_ORDER.includes(id)) CONTRACT_ORDER.push(id);
  MAPS[id] = { name: d.name, biome: '契约', img: '', hint: d.codex.hint, bio: d.codex.bio, intro: d.rule, win: '', lose: '', mechanic: d.codex.mechanic };
  if (!MAP_ORDER.includes(id)) MAP_ORDER.push(id);
}

// ── 6 个新潮汐异象 ──
export const P27_ANOMALY_DEFS = {
  twinMirror: { id: 'twinMirror', name: '双镜潮', short: '双镜', color: '#b8d8ff', line: '齐射会在镜面位置复现一次，敌人也会成对出现', hint: '玩家齐射复现 · 敌群成对', mechanic: '齐射镜像复现 · 敌人双生', bio: '海面像被摆了两面镜子，你打出去的东西总会回来第二次。', world: '镜面反光', safe: false },
  mirrorRain: { id: 'mirrorRain', name: '碎镜雨', short: '镜雨', color: '#d0e8ff', line: '镜片会定期落下：踩进镜片圈可增伤，也会被割伤', hint: '镜片落区：增伤与割伤取舍', mechanic: '碎镜落区 · 增伤/割伤', bio: '碎镜从云里落下来，插在水面上像一圈圈亮着的刀。', world: '碎镜光影', safe: false },
  oilTide: { id: 'oilTide', name: '油潮', short: '油潮', color: '#c8a050', line: '油池会在海面漂移，火焰一碰就连片炸开', hint: '移动油池 · 遇火连爆', mechanic: '油池漂移 · 连锁点燃', bio: '黑油从海底渗上来，顺着浪慢慢铺成一整片。', world: '油面反光', safe: false },
  emberRain: { id: 'emberRain', name: '熔雨', short: '熔雨', color: '#ff9050', line: '熔火球落地成火圈，能烧船也能烧鱼', hint: '熔雨落区：引鱼入火或避开', mechanic: '熔雨火圈 · 敌我皆伤', bio: '天上下起火雨，海面被砸出一个个橘红色的坑。', world: '熔火雨', safe: false },
  steamWall: { id: 'steamWall', name: '雾墙', short: '雾墙', color: '#c8d8d8', line: '移动雾墙遮挡视线并减速，雾中敌人更难打但脆', hint: '移动雾墙：减速 · 雾中易伤', mechanic: '雾墙移动 · 减速/易伤取舍', bio: '一整面白雾贴着海面推过来，里面什么都看不清。', world: '移动雾墙', safe: true },
  lowMoon: { id: 'lowMoon', name: '暗月', short: '暗月', color: '#d8c890', line: '夜色更深视野变短，但经验和精英都变多', hint: '视野变短 · 经验/精英增加', mechanic: '暗月减视野 · 收益翻倍', bio: '月亮沉到海平线下，只剩一线冷光；黑暗里全是亮晶晶的经验。', world: '暗月', safe: false },
};
for (const id of P27_ANOMALIES) {
  const d = P27_ANOMALY_DEFS[id];
  if (!ANOMALIES[id]) ANOMALIES[id] = d;
  if (!ANOMALY_ORDER.includes(id)) ANOMALY_ORDER.push(id);
  const key = anomalyCodexKey(id);
  if (!MAPS[key]) MAPS[key] = { name: d.name, biome: '异象', img: '', hint: d.hint, bio: d.bio, intro: d.line, win: '', lose: '', mechanic: d.mechanic };
}

// ── 4 条新事件链（2 镜潮 + 2 熔潮，各三幕） ──
const EV = RUN_EVENTS;
const EV_STARTS = ['mirrorFleet1', 'mirrorLamp1', 'forgeWreck1', 'whaleMarket1'];
for (const s of EV_STARTS) if (!EV.kinds.includes(s)) EV.kinds.push(s);
function evAct(kind, name, hint, color, opts) { EV.defs[kind] = { name, hint, color, radius: 80, offset: 110, ring: 52, life: 64, coreAuto: false, options: opts, timeoutLine: `${name}沉回海里` }; }
const gainA = (label, brief, line, gain, chain, chainDone, cost) => ({ key: 'a', label, color: '#b8d8ff', side: -1, brief, line, gain, cost, chain, chainDone });
const passB = (label, brief, line, gain) => ({ key: 'b', label, color: '#a0b2aa', side: 1, brief, line, gain });
evAct('mirrorFleet1', '镜中船队', '海面映出另一支船队', '#b8d8ff', [
  gainA('举灯呼应', '举灯呼应 · 得分数与一件补给｜会惊动镜中船', '灯举起来，对面那支船队也举起了同一盏灯；雾里传来桨声', { score: 40, items: 1 }, { kind: 'mirrorFleet2', delay: 12 }),
  passB('绕开船影', '绕开船影 · 只拿少量分数｜船队继续远航', '你从船影旁驶过，它们没有回头', { score: 15 }),
]);
evAct('mirrorFleet2', '镜舱分岔', '船队分出一艘倒着走的船', '#c8d8ff', [
  gainA('跟住倒影船', '跟住倒影船 · 得补给与分数｜船体被暗流擦伤', '倒影船带你穿过一片没有浪的水，船底被什么刮了一下', { score: 60, items: 1 }, { kind: 'mirrorFleet3', delay: 13 }, { shipDamage: 0.05 }),
  passB('按原路走', '按原路走 · 拿分数｜倒影船消失', '倒影船在雾里调转船头，慢慢透明', { score: 25 }),
]);
evAct('mirrorFleet3', '双船对灯', '两支船队在镜面潮带两边停下', '#e0e8ff', [
  gainA('与倒影换灯', '与倒影换灯 · 两件补给并回复船体｜镜中船队收灯', '你把自己的灯递过去，对面的灯落到你手里，还带着潮水的凉意', { score: 130, items: 2, heal: 0.08 }, null, 'mirrorFleet'),
  passB('各自点灯', '各自点灯 · 拿一件补给与分数｜船队散开', '两支船队各自亮灯，朝相反方向驶进雾里', { score: 60, items: 1 }, null, 'mirrorFleet'),
]);
evAct('mirrorLamp1', '倒影灯塔', '水底立着一座倒着的灯塔', '#d8e8ff', [
  gainA('潜入灯影', '潜入灯影 · 得分数｜会引来折光鳐', '灯影在水里旋转，几双亮眼从暗处靠近', { score: 35 }, { kind: 'mirrorLamp2', delay: 12 }),
  passB('只记方位', '只记方位 · 拿少量分数｜灯塔继续倒悬', '你在海图上画了一个倒三角，灯塔还在原处', { score: 15 }),
]);
evAct('mirrorLamp2', '镜窗回廊', '灯塔内部是一圈圈镜窗', '#e0e8ff', [
  gainA('穿过镜窗', '穿过镜窗 · 得补给与分数｜船体略损', '每穿过一扇镜窗，船就像多出了一条影子', { score: 60, items: 1 }, { kind: 'mirrorLamp3', delay: 13 }, { shipDamage: 0.04 }),
  passB('从外侧绕行', '从外侧绕行 · 拿分数｜不触发镜窗', '你贴着灯塔外侧绕过去，镜窗里空无一人', { score: 25 }),
]);
evAct('mirrorLamp3', '灯顶照海', '塔顶的灯照着整片海，也照着你', '#ffe8b0', [
  gainA('把灯转向海面', '把灯转向海面 · 两件补给、回复船体并得分｜灯塔熄灯', '灯转向海面，倒影里的灯塔慢慢熄灭，你的船却亮了起来', { score: 135, items: 2, heal: 0.09 }, null, 'mirrorLamp'),
  passB('借一束灯光', '借一束灯光 · 拿一件补给与分数｜灯塔保留', '你借走一束光，灯塔的倒影缺了一角', { score: 65, items: 1 }, null, 'mirrorLamp'),
]);

evAct('forgeWreck1', '熔炉沉船', '一艘还在烧的沉船卡在礁石间', '#ffb060', [
  gainA('拆下炉芯', '拆下炉芯 · 得补给与分数｜船体被烫伤', '你撬下炉芯，滚烫的金属在海水里嘶了一声', { score: 40, items: 1 }, { kind: 'forgeWreck2', delay: 12 }, { shipDamage: 0.055 }),
  passB('让它烧完', '让它烧完 · 拿少量分数｜沉船继续燃烧', '船壳烧得发红，最后塌进水里', { score: 15 }),
]);
evAct('forgeWreck2', '油舱裂口', '沉船的油舱正在往外漏', '#ffc070', [
  gainA('引火点油', '引火点油 · 得补给与分数｜会惊动鱼群', '火顺着油面铺开，海里的东西全都朝亮处游来', { score: 65, items: 1 }, { kind: 'forgeWreck3', delay: 13 }),
  passB('堵住裂口', '堵住裂口 · 拿分数｜不再漏油', '你用木板堵住裂口，黑油慢慢停了', { score: 25 }),
]);
evAct('forgeWreck3', '炉底宝匣', '烧空的炉底露出一只铁匣', '#ffd890', [
  gainA('开匣取宝', '开匣取宝 · 两件补给并回复船体｜炉火渐熄', '匣子里是上一条船没能带走的遗物，还带着炉温', { score: 135, items: 2, heal: 0.08 }, null, 'forgeWreck'),
  passB('只取一块炉砖', '只取一块炉砖 · 拿一件补给与分数｜铁匣沉底', '你掰下一块还热的炉砖，铁匣慢慢沉进海里', { score: 65, items: 1 }, null, 'forgeWreck'),
]);
evAct('whaleMarket1', '鲸骨集市', '鲸骨搭成的摊棚下有人在换东西', '#ffd080', [
  gainA('拿灯油换货', '拿灯油换货 · 得一件补给与分数｜船体略损', '你把半壶灯油推过去，摊主递来一个用鲸皮包好的东西', { score: 40, items: 1 }, { kind: 'whaleMarket2', delay: 12 }, { shipDamage: 0.04 }),
  passB('空手离开', '空手离开 · 拿少量分数｜集市继续开张', '摊主没有抬头，鲸骨棚在身后合拢', { score: 15 }),
]);
evAct('whaleMarket2', '骨牌拍卖', '一块刻着海图的鲸骨被摆上台面', '#ffe090', [
  gainA('出价竞拍', '出价竞拍 · 得补给与分数｜船体再损一点', '你敲了敲船帮算是出价，鲸骨被推到你面前', { score: 65, items: 1 }, { kind: 'whaleMarket3', delay: 13 }, { shipDamage: 0.05 }),
  passB('只看不买', '只看不买 · 拿分数｜鲸骨被别人拍走', '鲸骨被另一盏灯拍走，摊主耸了耸肩', { score: 25 }),
]);
evAct('whaleMarket3', '鲸腹藏宝', '集市尽头挂着一盏用鲸腹油点的灯', '#fff0b0', [
  gainA('换走鲸腹灯', '换走鲸腹灯 · 两件补给并回复船体｜集市收摊', '你提走那盏灯，鲸骨棚一间接一间熄了下去', { score: 140, items: 2, heal: 0.09 }, null, 'whaleMarket'),
  passB('买一罐鲸油', '买一罐鲸油 · 拿一件补给与分数｜灯留在原处', '你抱走一罐鲸油，灯还在风里轻轻晃', { score: 65, items: 1 }, null, 'whaleMarket'),
]);

// ── 2 张新海域 + 2 个新 Boss ──
if (!MAP_ORDER.includes('mirror')) MAP_ORDER.push('mirror');
MAPS.mirror = { name: '镜潮海', biome: '镜潮', img: 'mapMirror', hint: '归墟之外，一片会映出另一艘船的海。', bio: '海面平得像一面磨过的镜子，船、敌人和弹幕都在水里多出一份倒影。镜面潮带缓慢移动，穿过它的人，下一轮齐射会在对岸重现。', intro: '镜面潮带从船底滑过——你看见另一艘船，也看见它朝你开火。', win: '镜潮退去，海面终于只剩一条船的影子。', lose: '倒影比你多开了一炮，镜潮把你留在了里面。', mechanic: '镜面潮带复制齐射 · 折光礁反射弹道 · 镜潮母真假镜像/对称弹幕' };
if (!BOSS_ORDER.includes('mirrormother')) BOSS_ORDER.push('mirrormother');
BOSS.mirrormother = { name: '镜潮母', img: 'bossMirrormother', hint: '在镜潮海撑到终局并击败镜潮母', bio: '一整片镜面潮水凝成的母体。阶段一用真假镜像与对称弹幕逼你分辨哪边是真；阶段二镜面分裂，两侧同时交叉开火。' };
BIOME_BOSSES.mirror = {
  name: '镜潮母', epithet: '海面另一侧的母体', cue: '镜面裂开 · 两个镜潮母同时睁眼', hint: '阶段一辨认真身躲对称弹幕；阶段二离开镜线，在力竭期贴核心',
  color: '#c8dcff', accent: '#ffffff', hp: 300, cycles: 5, enrageCycles: 3, enrageAt: 0.55,
  exhaustedDps: 72, exhaustedRadius: 280,
  riseTime: 2.0, telegraph: 1.25, enrageTelegraph: 1.1, strike: 0.32, recover: 2.6, damage: 7, turnSpeed: 1.6,
  sector: { radius: 300, inner: 60, arc: 0.62 }, cross: { radius: 310, inner: 58, arc: 0.5, count: 2 }, triple: { radius: 300, inner: 58, arc: 0.42, count: 4 },
  volley: { rays: 5, spread: 0.22, range: 340, speed: 250, width: 16 }, tideVolley: { rays: 7, spread: 0.18, range: 360, speed: 270, width: 16 },
  ring: { inner: 95, outer: 290 }, tideMove: 'triple',
  pillars: { perCycle: 0, max: 0, radius: 30, ring: [190, 270] }, charge: { warn: 0.9, speed: 330, time: 0.85, radius: 46 },
  patternSeq: ['sector', 'cross', 'volley'],
  moves: {
    sector: { name: '镜面扇击', tip: '正面扇区亮起时横向离开，别往两边镜面躲' },
    cross: { name: '对称十字潮', tip: '十字弹道左右对称：站进斜角空隙' },
    triple: { name: '镜面分裂', tip: '两侧镜像交叉开火：先离开镜线，再靠近真身' },
    volley: { name: '对称弹幕', tip: '真假镜像同时射出对称弹幕：只追真身，沿中线缝隙穿' },
    ring: { name: '镜环收束', tip: '内外圈之间会震荡：贴内圈或退外圈' },
  },
  killLine: '镜潮母碎成千万片镜光 · 海面只剩一条船影',
  leaveLine: '镜潮母合上了镜面 · 撤离倒计时继续',
};
BOSS_PHASE2.mirror = {
  threshold: 0.55, phaseName: '二阶段 · 镜面分裂', line: '二阶段 · 真身分裂成两侧镜像，交叉火力封住中线；只追真身，等力竭贴核心',
  moveSeq: ['triple', 'volley', 'cross', 'ring'], recoverBonus: 0.28, coreColor: '#dce8ff',
  changes: ['镜面分裂：两侧镜像同时交叉开火', '新增“对称弹幕”五线封路，只留中线窄缝', '十字潮变快，真假镜像每轮换位'],
  weakpoint: '力竭期真身核心（exhausted 窗）', playerMechanic: '先辨认发光更实的真身，再沿弹幕中线缝隙靠近', counter: '出招期靠外侧，力竭期贴核心',
};

if (!MAP_ORDER.includes('ember')) MAP_ORDER.push('ember');
MAPS.ember = { name: '熔潮海沟', biome: '熔潮', img: 'mapEmber', hint: '更深的海沟里，海底裂开了一道道火脉。', bio: '海底裂谷淌着熔岩，油池漂在暗水上，蒸汽柱从裂缝里立起来。熔潮喷口会先预热再喷发；油池遇火会连锁点燃；蒸汽遮住视野，也遮住里面的敌人。', intro: '海底传来一阵闷响，第一口熔潮喷口开始预热。', win: '熔潮退下，海沟只剩冷却的黑色岩脉。', lose: '熔潮吞没了航迹，你的灯在蒸汽里熄灭。', mechanic: '熔潮喷口预热喷发 · 油池连锁点燃 · 蒸汽柱遮挡 · 熔心鲸两阶段' };
if (!BOSS_ORDER.includes('emberwhale')) BOSS_ORDER.push('emberwhale');
BOSS.emberwhale = { name: '熔心鲸', img: 'bossEmberwhale', hint: '在熔潮海沟撑到终局并击败熔心鲸', bio: '熔心鲸的胸腔里烧着一整条熔岩河。阶段一下潜、破水、留下油迹；阶段二全场升温，熔潮从每个喷口喷发。' };
BIOME_BOSSES.ember = {
  name: '熔心鲸', epithet: '海底熔炉的心脏', cue: '海沟轰鸣 · 熔心鲸破水而出', hint: '阶段一看油迹和喷口；阶段二全场升温，沿冷掉的岩脉走位',
  color: '#ffb060', accent: '#ffe0a0', hp: 300, cycles: 5, enrageCycles: 3, enrageAt: 0.55,
  exhaustedDps: 72, exhaustedRadius: 280,
  riseTime: 2.2, telegraph: 1.3, enrageTelegraph: 1.15, strike: 0.34, recover: 2.6, damage: 8, turnSpeed: 1.5,
  sector: { radius: 300, inner: 62, arc: 0.72 }, cross: { radius: 300, inner: 58, arc: 0.5, count: 2 }, triple: { radius: 300, inner: 58, arc: 0.46, count: 3 },
  volley: { rays: 5, spread: 0.26, range: 340, speed: 240, width: 20 }, tideVolley: { rays: 8, spread: 0.2, range: 360, speed: 260, width: 20 },
  ring: { inner: 100, outer: 310 }, tideMove: 'cross',
  pillars: { perCycle: 0, max: 0, radius: 30, ring: [190, 270] }, charge: { warn: 0.95, speed: 340, time: 0.9, radius: 50 },
  patternSeq: ['sector', 'volley', 'ring'],
  moves: {
    sector: { name: '熔潮喷吐', tip: '正面扇区变红就横移；别踩油池' },
    volley: { name: '熔心齐射', tip: '五道熔弹留火：沿岩脉缝隙走' },
    ring: { name: '下潜破水', tip: '内圈之外全会被破水震伤：贴内圈或退到外圈' },
    cross: { name: '熔流十字', tip: '十字火线推进：退进斜角象限' },
  },
  killLine: '熔心鲸沉回海沟 · 海水慢慢凉了下来',
  leaveLine: '熔心鲸潜入海沟深处 · 撤离倒计时继续',
};
BOSS_PHASE2.ember = {
  threshold: 0.55, phaseName: '二阶段 · 全场升温', line: '二阶段 · 全场升温，所有喷口轮流喷发，油迹会自己烧起来；沿冷岩走位，力竭贴核心',
  moveSeq: ['cross', 'volley', 'ring', 'sector'], recoverBonus: 0.30, coreColor: '#ffd090',
  changes: ['全场升温：所有熔潮喷口提前预热并喷发', '熔心齐射增加到八道并点燃油池', '熔流十字推进并留火线，逼你离开安全区'],
  weakpoint: '力竭期胸腔核心（exhausted 窗）', playerMechanic: '站冷岩等喷发结束，再穿过火线贴核心', counter: '喷口预热时离开红圈，破水时退外圈',
};

// ── 2 艘新船 ──
const SHIPS = [
  { id: 'ship_mirror', name: '照影号', desc: '镜像冲刺 · 双舷复现', feature: '冲刺结束原地留下 2.5 秒镜像，镜像复现下一次舷炮齐射（50% 伤害）', rule: 'mirror_dash', ruleCfg: { mirrorTime: 2.5, mirrorMul: 0.5 }, art: 'p27Ship_mirrorship_s1', mark: 'mirrorship', kit: { mirrorcannon: 1 } },
  { id: 'ship_ember', name: '铸潮号', desc: '熔渣航迹 · 点燃爆裂', feature: '冲刺后留下 2.5 秒熔渣航迹，经过的敌人被点燃；点燃敌人死亡时小范围爆炸', rule: 'ember_dash', ruleCfg: { slagTime: 2.5 }, art: 'p27Ship_embership_s1', mark: 'embership', kit: { moltencannon: 1 } },
];
for (const ship of SHIPS) {
  if (!CONFIG.ships.some((s) => s.id === ship.id)) CONFIG.ships.push(ship);
  if (!SHIP_MASTERY[ship.id]) SHIP_MASTERY[ship.id] = { name: ship.name, levels: Array.from({ length: MASTERY_MAX }, (_, i) => ({ name: i === 0 ? '新水手' : `${ship.name}·${['初映', '双潮', '镜海', '长夜'][i - 1]}`, rewards: [`${ship.name} 构件 ${i}`, i ? `规则强化 ${i}` : '基础船型'], rule: i ? `sr${i}` : undefined })) };
  MAPS[ship.id] = { name: ship.name, biome: '船型', img: '', hint: 'P27 试玩全解锁：可在船坞直接选用', bio: ship.feature, intro: ship.desc, win: '', lose: '', mechanic: ship.feature };
  if (!MAP_ORDER.includes(ship.id)) MAP_ORDER.push(ship.id);
}

// ── 2 张新海图（大世界） ──
REGIONS.mirror = { id: 'mirror', name: '镜潮海', glyph: '镜', styleId: 'mirror', danger: 7, x: 1760, y: 1220, radius: 430, boss: '镜潮母', bossId: 'mirrormother', rule: '镜面潮带复制齐射 · 折光礁反射弹道 · 对称危险区', desc: '镜面潮带在海上缓慢移动，穿过后下一轮齐射在对称位置复现；折光礁会把弹道折回去。', mods: ['镜面潮带', '折光礁', '对称危险区'], relics: ['mirrorShard', 'echoPearl'], bossRelics: 48, blueprint: { id: 'weapon_mirrorcannon', kind: 'weapon', name: '武器「镜光炮」', effect: '开局自带镜光炮 Lv1：齐射 0.6 秒后镜像复现', short: '开局自带镜光炮', perk: { weapon: 'mirrorcannon', level: 1 } }, bossReward: '遗物「镜潮碎片」', next: 'ember' };
REGIONS.ember = { id: 'ember', name: '熔潮海沟', glyph: '熔', styleId: 'ember', danger: 8, x: 3110, y: 2010, radius: 430, boss: '熔心鲸', bossId: 'emberwhale', rule: '熔潮喷口预热喷发 · 油池遇火连锁点燃 · 蒸汽柱遮挡视野', desc: '先看喷口预热圈再走位，引怪踩油池点火，利用蒸汽柱藏身或显形。', mods: ['熔潮喷口', '油池连爆', '蒸汽柱'], relics: ['oilGourd', 'emberHeart'], bossRelics: 50, blueprint: { id: 'weapon_moltencannon', kind: 'weapon', name: '武器「熔流炮」', effect: '开局自带熔流炮 Lv1：船头铺出灼烧熔流', short: '开局自带熔流炮', perk: { weapon: 'moltencannon', level: 1 } }, bossReward: '遗物「烬心」', next: 'mirror' };
for (const id of P27_REGIONS) if (!REGION_ORDER.includes(id)) REGION_ORDER.push(id);
WSTORY.mirror_intro = { id: 'mirror_intro', region: 'mirror', kind: 'intro', title: '镜潮海 · 另一艘船', lines: ['海面平得没有一道浪，船底却多出一艘倒着的船。', '镜面潮带从远处推来，倒影里的炮口先亮了起来。'] };
WSTORY.mirror_clear = { id: 'mirror_clear', region: 'mirror', kind: 'clear', title: '镜潮海 · 只剩一条船影', lines: ['镜潮母碎成千万片镜光，落回海里。', '你低头看水面，那里终于只剩你自己的灯。'] };
WSTORY.ember_intro = { id: 'ember_intro', region: 'ember', kind: 'intro', title: '熔潮海沟 · 海在烧', lines: ['海底裂开一道发红的缝，黑油顺着缝往上冒。', '第一口熔潮喷口开始预热，蒸汽把远处的光都吞了。'] };
WSTORY.ember_clear = { id: 'ember_clear', region: 'ember', kind: 'clear', title: '熔潮海沟 · 冷却的岩脉', lines: ['熔心鲸沉回海沟，海水一寸寸凉下来。', '你从蒸汽里驶出来，船壳上还带着火烤过的颜色。'] };
for (const id of ['mirror_intro', 'mirror_clear', 'ember_intro', 'ember_clear']) if (!STORY_ORDER.includes(id)) STORY_ORDER.push(id);

// ── 20 个新成就 ──
const ACH_DEFS = [
  ['p27_mirror_clear', '镜海归客', '通关镜潮海', '击败镜潮母并成功撤离', 'ach_p27_mirror'],
  ['p27_ember_clear', '熔潮归客', '通关熔潮海沟', '击败熔心鲸并成功撤离', 'ach_p27_ember'],
  ['p27_mirrorboss', '碎镜者', '斩杀镜潮母', '在镜潮海击杀最终巨兽', 'ach_p27_mirrorboss'],
  ['p27_emberboss', '熄炉者', '斩杀熔心鲸', '在熔潮海沟击杀最终巨兽', 'ach_p27_emberboss'],
  ['p27_ship_mirror_win', '照影成双', '驾驶照影号通关任意海图', '用照影号完成一次撤离', 'ach_p27_ship_mirror'],
  ['p27_ship_ember_win', '铸潮有火', '驾驶铸潮号通关任意海图', '用铸潮号完成一次撤离', 'ach_p27_ship_ember'],
  ['p27_evo_mirrorcannon', '镜海双映', '将镜光炮进化为镜海双映', '镜光炮 5 级并持有镜面谐振', 'ach_p27_evo_1'],
  ['p27_evo_mirrorblade', '千镜回刃', '将倒映刃进化为千镜回刃', '倒映刃 5 级并持有双影回声', 'ach_p27_evo_2'],
  ['p27_evo_refractlance', '万折光河', '将折光矛进化为万折光河', '折光矛 5 级并持有折光聚焦', 'ach_p27_evo_3'],
  ['p27_evo_twincase', '双镜天穹', '将双镜匣进化为双镜天穹', '双镜匣 5 级并持有双影回声', 'ach_p27_evo_4'],
  ['p27_evo_moltencannon', '熔海裂谷', '将熔流炮进化为熔海裂谷', '熔流炮 5 级并持有蓄热膛', 'ach_p27_evo_5'],
  ['p27_evo_oilbag', '火海连城', '将油囊炮进化为火海连城', '油囊炮 5 级并持有油引', 'ach_p27_evo_6'],
  ['p27_evo_steamcloud', '雾海蒸腾', '将蒸云铃进化为雾海蒸腾', '蒸云铃 5 级并持有余烬钟', 'ach_p27_evo_7'],
  ['p27_evo_emberlamp', '烬海长明', '将烬星灯进化为烬海长明', '烬星灯 5 级并持有余烬钟', 'ach_p27_evo_8'],
  ['p27_evo_branch_lightning', '雷泽引潮', '将雷击进化为雷泽引潮', '雷击 5 级并持有罗盘', 'ach_p27_evo_b1'],
  ['p27_evo_branch_frost', '冰封回廊', '将寒潮进化为冰封回廊', '寒潮 5 级并持有潮汐共鸣', 'ach_p27_evo_b2'],
  ['p27_evo_branch_whaleoil', '油火焚海', '将燃海鲸油进化为油火焚海', '燃海鲸油 5 级并持有余烬', 'ach_p27_evo_b3'],
  ['p27_evo_branch_frostlance', '镜河折返', '将冰河贯潮进化为镜河折返', '冰河贯潮 5 级并持有罗盘', 'ach_p27_evo_b4'],
  ['p27_all_regions_visit', '八海行灯', '踏足全部 8 张海域', '在海图进入过全部 8 张海图', 'ach_p27_regions'],
  ['p27_elite_hunter', '四凶猎手', '击败全部 4 种 P27 新精英', '在战斗中击杀镜潮祭司、倒影猎手、铸炉看守与炽尾鳐', 'ach_p27_elites'],
];
for (const [id, name, desc, hint, img] of ACH_DEFS) if (!ACHIEVEMENTS.some((a) => a.id === id)) ACHIEVEMENTS.push({ id, name, desc, hint, img });

// ── 图鉴 / 手记 ──
registerArchiveIds({
  weapons: P27_WEAPONS, evolutions: P27_EVOS, items: P27_ITEMS,
  maps: ['mirror', 'ember', ...P27_SHIPS, ...P27_CONTRACTS, ...P27_ANOMALIES.map(anomalyCodexKey)],
  fish: P27_ENEMIES, bosses: ['mirrormother', 'emberwhale'], notes: [],
});
const J = [
  ['p27_mirror', '海图', '镜潮海', '海面平得像磨过的铜镜；穿过镜面潮带后，下一轮齐射会在对岸重来一次。'],
  ['p27_mirrormother', '海王', '镜潮母', '它总有两个影子，但只有真身会先眨一下眼。'],
  ['p27_ember', '海图', '熔潮海沟', '海底裂缝淌着熔岩；喷口先红、再响、最后才喷。'],
  ['p27_emberwhale', '海王', '熔心鲸', '它下潜时海面会安静两秒，然后整片海一起升温。'],
  ['p27_ship_mirror', '舰装', '照影号', '照影号冲出去，原地留下一个还会开炮的自己。'],
  ['p27_ship_ember', '舰装', '铸潮号', '铸潮号驶过的地方，海水会黑一阵，然后烧起来。'],
  ['p27_mirrorcannon', '镜潮', '镜光炮', '开炮的不是炮口，是海面倒着的那只炮口。'],
  ['p27_mirrorblade', '镜潮', '倒映刃', '刃飞出去时是影子，回来时沾了真的血。'],
  ['p27_refractlance', '镜潮', '折光矛', '海图边缘像镜子，光撞上去会折回来。'],
  ['p27_twincase', '镜潮', '双镜匣', '两只匣子从不看敌人，只看彼此。'],
  ['p27_moltencannon', '熔潮', '熔流炮', '船头犁过的地方，海水很久都不肯合拢。'],
  ['p27_oilbag', '熔潮', '油囊炮', '油囊破了以后，整片海都成了引信。'],
  ['p27_steamcloud', '熔潮', '蒸云铃', '雾里藏着的鱼，听见铃响就会露眼睛。'],
  ['p27_emberlamp', '熔潮', '烬星灯', '灯灭不灭不重要，只要它还在往下落火星。'],
  ['p27_anomaly_twin', '异象', '双镜潮', '打出去的东西总会回来第二次，连敌人也是。'],
  ['p27_anomaly_rain', '异象', '碎镜雨', '镜片落进水里不沉，立成一圈圈亮着的刀。'],
  ['p27_contract_mirror', '契约', '镜契', '你朝海面开一炮，海面还你两炮，也把更多东西引过来。'],
  ['p27_contract_ember', '契约', '熔契', '船壳借给火烤一会儿，火就替你多烧几条鱼。'],
];
for (const [id, cat, title, text] of J) {
  if (JOURNAL_BY_ID[id]) continue;
  const entry = { id, cat, title, text, unlock: '内容纵深与质量双升' };
  JOURNAL.push(entry); JOURNAL_IDS.push(id); JOURNAL_BY_ID[id] = entry;
}
if (!BLUEPRINT_IDS.includes('weapon_mirrorcannon')) BLUEPRINT_IDS.push('weapon_mirrorcannon');

P27_DATA.counts = {
  regions: REGION_ORDER.length, bosses: BOSS_ORDER.length, ships: CONFIG.ships.length,
  activeWeapons: WEAPON_ORDER.filter((id) => !(CONFIG.buildFocus.passives || []).includes(id)).length,
  passives: PASSIVE_ORDER.length, evolutions: EVOLUTIONS.length, relics: ITEM_ORDER.length,
  contracts: CONTRACT_ORDER.length, enemies: Object.keys(CONFIG.fish.kinds).length,
  elites: P27_ELITES.length, affixes: Object.keys(CONFIG.fish.affixes).length,
  anomalies: ANOMALY_ORDER.length, achievements: ACHIEVEMENTS.length, journal: JOURNAL.length,
  // 事件链：一条链 = 至少 2 个有因果/顺序关系的可玩事件（P27 四条新链各三幕）
  eventChains: EV_STARTS.length, eventKinds: EV.kinds.length,
};
export { EV_STARTS, ACH_DEFS };
