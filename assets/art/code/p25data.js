// P25「归墟与舰装」内容注册表：只追加新条目，不删除任何 P24 内容。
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
import { JOURNAL, JOURNAL_IDS, JOURNAL_BY_ID, STORY_CARDS } from '../../../js/narrative.js';
import { REGION_ORDER, REGIONS, STORY as WSTORY, STORY_ORDER, BLUEPRINT_IDS } from '../../../js/worlddata.js';
import { SHIP_MASTERY, MASTERY_MAX } from '../../../js/mastery.js';
import { registerArchiveIds } from '../../../js/archive.js';

export const P25_ITEMS = ['abyssLantern', 'chainHook', 'mirrorTide', 'whalesiphon', 'inkCloud', 'boneTrap', 'starCompass', 'tideCrown', 'frostPearl', 'echoBell'];
export const P25_ENEMIES = ['mirrorJelly', 'anchorCrab', 'choirEel', 'voidCod'];
export const P25_AFFIXES = ['frostbind', 'mirror', 'tideHeart', 'lampDraw', 'sealstone', 'mimic'];
export const P25_CONTRACTS = ['tideTax', 'blindOath', 'twinMoon', 'saltPact', 'driftPact'];
export const P25_WEAPONS = ['tidehook', 'tidebrand'];
export const P25_EVOS = ['evolveTidehook', 'evolveTidebrand'];
export const P25_SHIPS = ['ship_tidesong', 'ship_whalebone'];
export const P25_NEW_ACH = [
  'p25_guixu_clear', 'p25_abysseye_slay', 'p25_tidesong_win', 'p25_whalebone_win', 'p25_expedition_clear', 'p25_kraken_clear',
  'p25_refit_three', 'p25_evolve_tidehook', 'p25_evolve_tidebrand', 'p25_abyss_relics', 'p25_chain_complete', 'p25_codex_all',
];

export const P25_REFITS = {
  trailLantern: { name: '航迹灯', slot: 'general', icon: 'refit_trailLantern', short: '拖尾灼浪', desc: '船尾拖出 3 秒灯火航迹，航迹内的敌鱼每秒受到 8 点灼伤。', lore: '灯挂在船尾，照的不是前路，是你刚走过的水。' },
  tideCompass: { name: '潮汐罗盘', slot: 'general', icon: 'refit_tideCompass', short: '提速 · 聚物', desc: '航行速度 +12%，拾取范围 +22%。', lore: '针尖不指北，只指向退潮的方向。' },
  barnaclePlating: { name: '藤壶护板', slot: 'general', icon: 'refit_barnaclePlating', short: '船体 +16%', desc: '船体上限 +16%，开局即回复等量船体。', lore: '一层壳是累赘，十层壳就是甲。' },
  graveBell: { name: '墓铃', slot: 'general', icon: 'refit_graveBell', short: '低血震退', desc: '船体首次低于 35% 时鸣铃：震退并惊散周围敌鱼，造成 24 点伤害；每 40 秒可再鸣一次。', lore: '铃舌是半截船钉，响起来像有人在海底敲更。' },
  oilCask: { name: '油桶', slot: 'general', icon: 'refit_oilCask', short: '周期油渍', desc: '每 11 秒在船尾抛下一片油渍，持续 5 秒；经过的敌鱼减速 35% 并每秒受 5 点伤害。', lore: '桶底永远漏，漏出来的东西比炮弹更黏人。' },
  moonChart: { name: '月图', slot: 'general', icon: 'refit_moonChart', short: '拾取 · 视野', desc: '拾取范围 +38%，夜雾对灯光的遮蔽减少 20%。', lore: '图上没有岛，只有月亮每个月落下的位置。' },
  foamAnchor: { name: '浮沫锚', slot: 'general', icon: 'refit_foamAnchor', short: '撞击震浪', desc: '敌鱼贴近船身时被震开并受到 14 点伤害，冷却 1.6 秒。', lore: '锚不下水，只在船边打出一圈白沫。' },
  echoShell: { name: '回声螺', slot: 'general', icon: 'refit_echoShell', short: '周期声波', desc: '每 8.5 秒释放一圈回声波，半径 105，对范围内敌鱼造成 20 点伤害并减速 25%。', lore: '把耳朵贴上螺口，能听见别的船最后一声号角。' },
  sailWake: { name: '尾浪舵', slot: 'sail', icon: 'refit_sailWake', short: '航速 +14%', desc: '帆船专属：航行速度 +14%，转向速度 +18%，尾流更宽更亮。', lore: '顺浪不是运气，是舵手肯把船交给浪。' },
  ramHorn: { name: '破浪撞艏', slot: 'ram', icon: 'refit_ramHorn', short: '撞角强化', desc: '撞角船专属：船体上限 +12%，船首撞击震退范围 +30%。', lore: '撞角不是用来撞鱼的，是用来告诉海：我不让。' },
  lanternMirror: { name: '灯镜', slot: 'lantern', icon: 'refit_lanternMirror', short: '灯域脉动', desc: '灯船专属：每 6 秒放出一圈灯域脉动，半径 118，灼伤并减速敌鱼；拾取范围 +20%。', lore: '镜面把一束灯折成三束，海雾就少了一面墙。' },
  icebreakerKeel: { name: '破冰龙骨', slot: 'ship_icebreaker', icon: 'refit_icebreakerKeel', short: '船体 +22%', desc: '破冰船专属：船体上限 +22%，撞击震退冷却 -25%。', lore: '龙骨里嵌着旧冰船的钉，过冰时自己会响。' },
  fisherNet: { name: '渔网', slot: 'ship_fisher', icon: 'refit_fisherNet', short: '周期撒网', desc: '渔船专属：每 12 秒在前方撒网，半径 95，困住敌鱼 2 秒并造成 12 点伤害。', lore: '网眼很大，专捞那些以为自己游得够快的。' },
  tidesongBell: { name: '潮鸣钟', slot: 'ship_tidesong', icon: 'refit_tidesongBell', short: '聚怪护盾', desc: '潮鸣号专属：每 9 秒敲钟，把 125 范围内的敌鱼拉近并造成 14 点伤害，同时获得 0.8 秒无敌护盾。', lore: '钟声落下之前，潮水会先替你挡一下。' },
  whaleboneSpine: { name: '鲸骨脊炮', slot: 'ship_whalebone', icon: 'refit_whaleboneSpine', short: '骨层齐射', desc: '鲸骨号专属：每 7 秒朝船头齐射 3 枚骨矢，每枚造成 24 点伤害并穿透 1 个目标。', lore: '那根骨头在主炮位上长了很多年，终于肯听舵令。' },
};
export const P25_REFIT_ORDER = Object.keys(P25_REFITS);

// 15 个舰装解锁进度：只依赖既有对局进度（通关数 / 两艘新船胜场），没有新货币。
export function p25RefitUnlock(id, prog = {}) {
  const clears = prog.clears | 0;
  const winTide = prog.winTide | 0;
  const winWhale = prog.winWhale | 0;
  const orderGen = ['trailLantern', 'tideCompass', 'barnaclePlating', 'graveBell', 'oilCask', 'moonChart', 'foamAnchor', 'echoShell'];
  const gi = orderGen.indexOf(id);
  if (gi >= 0) return gi < 2 ? { ok: true, need: 0, text: '初始可用' } : { ok: clears >= gi - 1, need: gi - 1, text: `累计通关 ${gi - 1} 张海图（当前 ${clears}）` };
  const ex = { sailWake: ['sail', 0, 0], ramHorn: ['ram', 1, 0], lanternMirror: ['lantern', 2, 0], icebreakerKeel: ['ship_icebreaker', 3, 0], fisherNet: ['ship_fisher', 4, 0], tidesongBell: ['ship_tidesong', 0, 1], whaleboneSpine: ['ship_whalebone', 0, 2] }[id];
  if (!ex) return { ok: false, need: 999, text: '未定义' };
  if (ex[2] > 0) return { ok: winTide >= 1 && winWhale >= ex[2], need: ex[2], text: `${ex[0] === 'ship_whalebone' ? '鲸骨号' : '潮鸣号'}胜场 ${ex[2]}（潮鸣 ${winTide} / 鲸骨 ${winWhale}）` };
  return { ok: clears >= ex[1], need: ex[1], text: `累计通关 ${ex[1]} 张海图（当前 ${clears}）` };
}

export const P25_DATA = {
  weapons: {
    tidehook: { name: '引潮钩', icon: 'tidehook', desc: '甩出锚钩把一圈敌鱼拽向落点；落点涡流持续牵引并造成伤害。', cost: '射程 300 · 拖拽 90 · 冷却 3.2s', lore: '钩子落水不炸，只把散开的鱼重新收拢成一座岛。', field: '引潮钩', passive: 'tide' },
    tidebrand: { name: '刻潮弩', icon: 'tidebrand', desc: '穿透弩箭给敌鱼刻上潮印；被刻印的鱼受伤加深，低血时被猎印处决。', cost: '射程 360 · 穿透 3 · 冷却 1.55s', lore: '弩手不数自己射了几箭，只数鱼身上有几道印。', field: '刻潮弩', passive: 'compass' },
  },
  evolutions: [
    { name: '归墟涡眼', weapon: 'tidehook', passive: 'tide', cardId: 'evolveTidehook', icon: 'evo_tidehook',
      desc: '涡眼范围 ×1.25 · 牵引 ×1.4 · 伤害 ×1.35；涡眼结束时向四周甩出 6 枚潮刃',
      lore: '锚钩不再收回，它把海水拧成一只睁开的眼；看进去的鱼，都往同一个方向游。',
      synergy: '引潮成涡 → 归墟涡眼', morph: '涡眼锚 · 潮刃环', color: '#93b8ff' },
    { name: '渊瞳猎印', weapon: 'tidebrand', passive: 'compass', cardId: 'evolveTidebrand', icon: 'evo_tidebrand',
      desc: '弩箭 +1 支扇形齐射 · 潮印伤害加深 40% · 对生命 ≤35% 的目标直接处决',
      lore: '箭尖刻的不再是潮纹，是一只睁开的瞳孔；被它看见的鱼，血会先于箭离开身体。',
      synergy: '刻印标记 → 渊瞳处决', morph: '双弦猎弩 · 渊瞳刻印', color: '#b79cff' },
  ],
  enemies: {
    mirrorJelly: { name: '镜水母', img: 'fishMirrorJelly', art: '', role: '反射', bio: '伞盖像一面磨薄的镜子，正面吃掉的弹光会折回海里；它游得慢，却总能把你的节奏照乱。', tip: '正面减伤 35%：从侧面或背后打，用引潮钩扯翻它', w: [0, 0, 0, 6, 9], radius: 0.95, hp: 1.45, speed: 0.72, dmg: 0.85, xp: 3 },
    anchorCrab: { name: '牵锚蟹', img: 'fishAnchorCrab', art: '', role: '拖拽', bio: '背着一截断锚的巨蟹。它不追船，只把锚链甩过来，一寸一寸把船拖进鱼堆。', tip: '锚链蓄力 0.9 秒：横切或打碎石锚，别被拖住', w: [0, 0, 0, 5, 8], radius: 1.18, hp: 1.9, speed: 0.62, dmg: 1.25, xp: 4 },
    choirEel: { name: '鸣潮鳗', img: 'fishChoirEel', art: '', role: '增幅', bio: '成三条群游的细鳗，齐鸣时会给周围鱼群罩上一层潮湿的回声；落单时只是一根会动的线。', tip: '优先打断齐鸣：击杀任意一条，其余两条失声 5 秒', w: [0, 0, 0, 4, 7], radius: 0.8, hp: 1.0, speed: 1.12, dmg: 0.7, xp: 3 },
    voidCod: { name: '吞灯鳕', img: 'fishVoidCod', art: '', role: '吞光', bio: '鳕鱼的嘴里含着一小团黑水。它咬过灯焰后，船灯会暗下去两秒，像是海突然眨了一下眼。', tip: '它靠近时灯域缩小：优先集火，击杀后吐出灯油回复船体', w: [0, 0, 0, 3, 6], radius: 1.08, hp: 1.6, speed: 0.86, dmg: 1.1, xp: 4 },
  },
  affixes: {
    frostbind: { name: '霜缚', hp: 1.15, speed: 0.92, ring: '#a8e6ff', tip: '受到攻击时在附近留下霜圈：离开霜圈或等它融化（2.4 秒）' },
    mirror: { name: '镜影', hp: 1.1, ring: '#d8ccff', tip: '首次被击中时折返一部分弹光并短暂减伤：补第二击打碎镜面' },
    tideHeart: { name: '潮心', hp: 1.35, speed: 0.86, ring: '#6fc8d8', tip: '死亡时炸出一圈潮涌并给周围鱼加速：保持距离击杀' },
    lampDraw: { name: '引灯', hp: 0.95, speed: 1.08, ring: '#ffd48a', tip: '会被船灯吸引并贴近：在灯域边缘提前清掉' },
    sealstone: { name: '镇碑', hp: 1.8, speed: 0.7, knockImmune: true, ring: '#b8a890', tip: '免疫击退，行进时留下减速石印：绕开石印，用重伤害穿甲' },
    mimic: { name: '拟态', hp: 1.05, speed: 1.0, ring: '#9de0c8', tip: '伪装成普通游鱼，受击后变回真身并加速一次：留一手控制' },
  },
  contracts: {
    tideTax: { id: 'tideTax', name: '潮汐税契', short: '潮税', tag: '先拿后还', color: '#7fc8d8', offerAt: 50, chance: 0.8,
      rule: '潮汐税契：先借海的两件遗物补给，之后每 22 秒从船体扣一笔税，撤离时再收重税。',
      cost: '代价：每 22 秒扣最大船体 4%（不致死）。', benefit: '收益：立刻获得 2 件随机遗物，遗物结算 +35%。', refuse: '拒绝：不借不还，船体与遗物原样。',
      codex: { hint: '接受一次潮汐税契', mechanic: '立刻 +2 遗物 · 每 22 秒 -4% 最大船体 · 结算 +35%', bio: '海从不收现钱，它先借你一点甜头，再从龙骨上慢慢刮回去。' },
      effect: { items: 2, interval: 22, hullCut: 0.04, relicMul: 1.35 } },
    blindOath: { id: 'blindOath', name: '盲眼誓约', short: '盲誓', tag: '听声辨位', color: '#c8b0e8', offerAt: 45, chance: 0.78,
      rule: '盲眼誓约：蒙上半只眼，海里的东西变多也变快，但每一件带回的遗物更值钱。',
      cost: '代价：敌群刷新 +18%，敌群速度 +15%。', benefit: '收益：遗物结算 +45%。', refuse: '拒绝：灯照旧亮，不欠海什么。',
      codex: { hint: '接受一次盲眼誓约', mechanic: '敌群刷新 +18% / 速度 +15% · 结算 +45%', bio: '看不见浪的时候，耳朵会替你把鱼群数清楚。' },
      effect: { spawn: 1.18, speed: 1.15, relicMul: 1.45 } },
    twinMoon: { id: 'twinMoon', name: '双月契', short: '双月', tag: '经验换风险', color: '#a8c8ff', offerAt: 60, chance: 0.78,
      rule: '双月契：天上多出第二个月亮，海面的鱼更多，但每条鱼带来的经验也翻涨。',
      cost: '代价：敌群同屏上限 +12%，刷新 +10%。', benefit: '收益：经验获取 +30%，遗物结算 +20%。', refuse: '拒绝：只留一轮月亮。',
      codex: { hint: '接受一次双月契', mechanic: '同屏 +12% / 刷新 +10% · 经验 +30% · 结算 +20%', bio: '两个月亮一起照海时，连鱼影都是双份的。' },
      effect: { cap: 1.12, spawn: 1.10, xpMul: 1.30, relicMul: 1.20 } },
    saltPact: { id: 'saltPact', name: '盐契', short: '盐契', tag: '削甲换航', color: '#e0d8c0', offerAt: 42, chance: 0.8,
      rule: '盐契：把船壳腌去一层，换来更轻的船身；它会一路缓慢渗回船缝。',
      cost: '代价：船体上限 -12%（立刻生效）。', benefit: '收益：航行速度 +15%，每 18 秒回复 3% 最大船体，遗物结算 +22%。', refuse: '拒绝：船壳原样。',
      codex: { hint: '接受一次盐契', mechanic: '上限 -12% · 航速 +15% · 每 18 秒回复 3% · 结算 +22%', bio: '盐把木头里的水抽干，船就轻了；代价是骨头也更脆。' },
      effect: { hullMul: 0.88, speedMul: 1.15, interval: 18, heal: 0.03, relicMul: 1.22 } },
    driftPact: { id: 'driftPact', name: '漂航契', short: '漂契', tag: '快而密', color: '#9fd8b8', offerAt: 58, chance: 0.78,
      rule: '漂航契：把船舵交给洋流，船更快更稳，但洋流也会把更多东西带到你面前。',
      cost: '代价：敌群刷新 +25%。', benefit: '收益：航行速度 +10%、船体上限 +6%，遗物结算 +25%。', refuse: '拒绝：舵仍握在自己手里。',
      codex: { hint: '接受一次漂航契', mechanic: '刷新 +25% · 航速 +10% / 上限 +6% · 结算 +25%', bio: '不跟浪争方向的人，反而先到归墟。' },
      effect: { spawn: 1.25, speedMul: 1.10, hullMul: 1.06, relicMul: 1.25 } },
  },
};

for (const id of P25_WEAPONS) {
  const d = P25_DATA.weapons[id];
  CONFIG.weapons[id] = { name: d.name, maxLevel: 5, interval: id === 'tidehook' ? [3.2, 2.95, 2.7, 2.5, 2.3] : [1.55, 1.45, 1.35, 1.25, 1.15], damage: id === 'tidehook' ? [16, 22, 29, 37, 46] : [20, 27, 35, 44, 55], range: id === 'tidehook' ? [260, 280, 300, 320, 345] : [310, 330, 350, 370, 395], radius: id === 'tidehook' ? [86, 94, 102, 112, 122] : [0, 0, 0, 0, 0], pierce: id === 'tidehook' ? [0, 0, 0, 0, 0] : [3, 4, 5, 6, 7], pull: id === 'tidehook' ? [90, 100, 112, 124, 138] : [0, 0, 0, 0, 0], markT: id === 'tidebrand' ? [3.2, 3.5, 3.8, 4.2, 4.6] : [0, 0, 0, 0, 0], desc: d.desc };
  if (!WEAPON_ORDER.includes(id)) WEAPON_ORDER.push(id);
  WEAPON_DESC[id] = d.desc;
  WEAPON_COST[id] = d.cost;
  WEAPON_LORE[id] = d.lore;
  WEAPON_LORE_SHORT[id] = d.desc;
}
for (const e of P25_DATA.evolutions) {
  if (!EVOLUTIONS.some((x) => x.cardId === e.cardId)) EVOLUTIONS.push(e);
  EVO_BY_CARD[e.cardId] = e;
  (EVO_BY_WEAPON[e.weapon] || (EVO_BY_WEAPON[e.weapon] = [])).push(e);
  if (!EVO_STATES.includes(e.weapon)) EVO_STATES.push(e.weapon);
  EVO_PARTNER[e.weapon] = e.passive;
  EVO_CHAINS[e.weapon] = { name: e.name, branchName: null, withId: e.passive, withName: (CONFIG.weapons[e.passive] || {}).name || e.passive };
}

// 10 件遗物：名字/提示已在 js/game.js；这里补图鉴与图鉴白名单。
for (const id of P25_ITEMS) {
  if (!ITEM_ORDER.includes(id)) ITEM_ORDER.push(id);
  const nm = ITEM_NAMES[id] || id;
  ITEM_NAMES[id] = nm;
  ITEM_CAT[id] = ITEM_CAT[id] || '归墟';
  ITEM_LORE[id] = ITEM_LORE[id] || '从归墟灯影里捞上来的东西，还带着潮声。';
  ITEM_RULE[id] = ITEM_RULE[id] || '归墟遗物 · 触碰生效';
  if (CONFIG.items) CONFIG.items[id] = { name: nm, desc: ITEM_RULE[id] };
}

// 4 个归墟敌人
for (const id of P25_ENEMIES) {
  const d = P25_DATA.enemies[id];
  if (!FISH_ORDER.includes(id)) FISH_ORDER.push(id);
  FISH[id] = { name: d.name, img: d.img, art: d.img, role: d.role, bio: d.bio, tip: d.tip };
  CONFIG.fish.kinds[id] = { name: d.name, w: d.w.slice(), radius: d.radius, hp: d.hp, speed: d.speed, dmg: d.dmg, xp: d.xp, p25: id, tip: d.tip };
}
for (const id of P25_AFFIXES) {
  const d = P25_DATA.affixes[id];
  CONFIG.fish.affixes[id] = { name: d.name, hp: d.hp, speed: d.speed || 1, ring: d.ring, biomes: ['abysseye', 'trench', 'abyss'], tip: d.tip, p25: id };
}

// 归墟海图 + 渊眼 Boss
if (!MAP_ORDER.includes('guixu')) MAP_ORDER.push('guixu');
MAPS.guixu = { name: '归墟', biome: '归墟', img: 'mapGuixu', hint: '五图之后，海图边缘裂开一道向下的潮眼。', bio: '海水在这里不再向前流，而是围绕三瓣潮眼岩环缓缓下沉。灯照不穿渊眼的凝视，只能照着脚下的船。', intro: '潮水在岩环里倒流成一只眼——渊眼就在最深处睁着。', win: '渊眼合上，归墟的潮声第一次安静下来。', lose: '潮眼合拢，你的灯沉进了更深的地方。', mechanic: '三瓣潮眼岩环 · 紫潮减速 · 渊眼凝视/十字潮/归墟坍缩' };
if (!BOSS_ORDER.includes('abysseye')) BOSS_ORDER.push('abysseye');
BOSS.abysseye = { name: '渊眼·归墟之瞳', img: 'bossAbysseye', hint: '在归墟撑到终局并击败渊眼', bio: '一整片下沉的海水凝成一只竖瞳。它不追船，只用凝视、十字潮与坍缩逼你自己撞进光圈；力竭时瞳孔会露出两处裂口。' };

BIOME_BOSSES.abysseye = {
  name: '渊眼·归墟之瞳', epithet: '海图尽头的竖瞳', cue: '潮眼睁开 · 归墟开始凝视',
  hint: '凝视/十字潮/归墟坍缩三招轮转；力竭期贴瞳两处裂口输出',
  color: '#b49cff', accent: '#ffd98e', hp: 310, cycles: 3, enrageCycles: 2, enrageAt: 0.55,
  riseTime: 2.2, telegraph: 1.25, enrageTelegraph: 1.1, strike: 0.34, recover: 2.0, damage: 9, turnSpeed: 1.45,
  sector: { radius: 280, inner: 58, arc: 0.9 }, cross: { radius: 290, inner: 58, arc: 0.52, count: 2 }, triple: { radius: 280, inner: 58, arc: 0.46, count: 3 },
  patternSeq: ['gaze', 'cross', 'sector'], tideMove: 'abyssCollapse',
  pillars: { perCycle: 0, max: 0, radius: 30, ring: [190, 270] },
  moves: {
    gaze: { name: '归墟凝视', tip: '竖瞳亮起后朝你凝视的窄扇区发射光束：横向离开光轴' },
    cross: { name: '十字潮', tip: '两道潮墙沿十字推进，站进斜角空隙' },
    sector: { name: '潮眼扇击', tip: '三向扇区轮流扫过，找缝隙穿过去' },
    abyssCollapse: { name: '归墟坍缩', tip: '力竭前坍缩：先离开外圈再靠近裂口，坍缩结束贴瞳输出' },
  },
  tide: { name: '归墟相位', line: '归墟相位 · 凝视与坍缩交替，力竭时两处裂口同时绽开' },
  exhaustedDps: 78, exhaustedRadius: 250, exhaustedTime: 7.2,
};

// 3 条三幕事件链
const EV = RUN_EVENTS;
EV.kinds.push('tideBell1', 'inkMarket1', 'boneChart1');
EV.defs.tideBell1 = { name: '沉钟问路', hint: '海底有口钟，敲一下看看', color: '#9fd8ea', radius: 78, offset: 110, ring: 52, life: 62, coreAuto: false, options: [
  { key: 'ring', label: '敲钟问路', color: '#9fd8ea', side: -1, brief: '敲钟问路 · 钟声会引来鱼群｜船体小幅受损', line: '钟声沉下去又浮上来，远处有鱼群循声聚拢', gain: { score: 35 }, cost: { shipDamage: 0.04 }, chain: { kind: 'tideBell2', delay: 12 } },
  { key: 'leave', label: '绕钟而行', color: '#a0b2aa', side: 1, brief: '绕钟而行 · 拿少量分数｜事件链到此为止', line: '你绕开沉钟，钟舌在头顶轻轻碰了一下', gain: { score: 15 } } ], timeoutLine: '沉钟重新没入泥沙' };
EV.defs.tideBell2 = { name: '钟下鱼灯', hint: '钟下亮着三盏鱼灯，先捞再走', color: '#b8e0e8', radius: 78, offset: 110, ring: 52, life: 62, coreAuto: false, options: [
  { key: 'fish', label: '捞起鱼灯', color: '#9fd8ea', side: -1, brief: '捞起鱼灯 · 得补给，灯会敲第三声｜船体略微受损', line: '鱼灯出水，钟自己响了第三声；雾里浮出一段石阶', gain: { score: 55, items: 1 }, cost: { shipDamage: 0.05 }, chain: { kind: 'tideBell3', delay: 13 } },
  { key: 'break', label: '砸碎鱼灯', color: '#a0b2aa', side: 1, brief: '砸碎鱼灯 · 拿补给｜钟声熄灭', line: '灯碎在水面，钟再没响过', gain: { score: 20, items: 1 } } ], timeoutLine: '鱼灯被潮水带远' };
EV.defs.tideBell3 = { name: '钟底归客', hint: '石阶尽头坐着一位提灯旧客', color: '#ffd98e', radius: 84, offset: 110, ring: 52, life: 62, coreAuto: false, options: [
  { key: 'escort', label: '接他回航', color: '#ffd98e', side: -1, brief: '接他回航 · 回复船体并留下两件补给｜潮声会暂时安静', line: '旧客把灯挂在你的船头，潮水替你让出一段路，随后他消失在石阶尽头', gain: { score: 140, items: 2, heal: 0.1 }, chainDone: 'tideBell' },
  { key: 'take', label: '只取灯油', color: '#e8d8a0', side: 1, brief: '只取灯油 · 拿一件补给与分数｜旧客继续等', line: '你分走半壶灯油，旧客朝你点了点头', gain: { score: 70, items: 1 }, chainDone: 'tideBell' } ], timeoutLine: '石阶缓缓沉回水底' };
EV.defs.inkMarket1 = { name: '墨市开张', hint: '黑水里浮起一座墨市', color: '#b0a8d8', radius: 78, offset: 110, ring: 52, life: 62, coreAuto: false, options: [
  { key: 'trade', label: '以血换货', color: '#b0a8d8', side: -1, brief: '以血换货 · 得一件补给与分数｜船体受损', line: '墨市掌柜收下你的一截漆皮，递来一件用墨封好的货物', gain: { score: 40, items: 1 }, cost: { shipDamage: 0.06 }, chain: { kind: 'inkMarket2', delay: 12 } },
  { key: 'pass', label: '不逛墨市', color: '#a0b2aa', side: 1, brief: '不逛墨市 · 拿少量分数｜墨市散场', line: '你从墨市旁边驶过，摊位一盏盏熄了', gain: { score: 15 } } ], timeoutLine: '墨市合拢成一滩黑水' };
EV.defs.inkMarket2 = { name: '墨契', hint: '掌柜递来一张墨写的契', color: '#c0b4e8', radius: 78, offset: 110, ring: 52, life: 62, coreAuto: false, options: [
  { key: 'sign', label: '按灯印画押', color: '#b0a8d8', side: -1, brief: '按灯印画押 · 分数与补给｜墨契会缠上船体', line: '灯印按在墨契上，纸页烧成一缕黑烟钻进船舱', gain: { score: 60, items: 1 }, cost: { shipDamage: 0.05 }, chain: { kind: 'inkMarket3', delay: 13 } },
  { key: 'tear', label: '撕掉墨契', color: '#a0b2aa', side: 1, brief: '撕掉墨契 · 拿分数｜墨市记恨你', line: '墨契碎在水面，掌柜的笑声沉进黑水里', gain: { score: 25 } } ], timeoutLine: '墨契被水浸烂' };
EV.defs.inkMarket3 = { name: '墨市夜宴', hint: '墨市最深处的夜宴还空着一个位', color: '#d0c8f0', radius: 84, offset: 110, ring: 52, life: 62, coreAuto: false, options: [
  { key: 'feast', label: '入席夜宴', color: '#c0b4e8', side: -1, brief: '入席夜宴 · 两件补给并回复船体｜墨契结清', line: '席上只有鱼骨与灯影，你吃完最后一道菜，墨契在口袋里化成灰', gain: { score: 120, items: 2, heal: 0.09 }, chainDone: 'inkMarket' },
  { key: 'toast', label: '只敬一杯', color: '#d8c890', side: 1, brief: '只敬一杯 · 拿一件补给与分数｜墨契到此', line: '你举杯一敬，满席灯影朝你低头', gain: { score: 60, items: 1 }, chainDone: 'inkMarket' } ], timeoutLine: '夜宴散席，灯影沉入水下' };
EV.defs.boneChart1 = { name: '骨图残页', hint: '浮木上钉着半张鲸骨海图', color: '#d8d0b8', radius: 78, offset: 110, ring: 52, life: 62, coreAuto: false, options: [
  { key: 'read', label: '取下图页', color: '#d8d0b8', side: -1, brief: '取下图页 · 得分数，下一段路会亮起｜这张图会引来东西', line: '图页上的墨线动了一下，指向更深的潮眼', gain: { score: 35 }, cost: { shipDamage: 0.03 }, chain: { kind: 'boneChart2', delay: 12 } },
  { key: 'burn', label: '让潮水带走', color: '#a0b2aa', side: 1, brief: '让潮水带走 · 拿少量分数｜骨图不再出现', line: '浮木被潮水卷走，图页上的墨线在水里散开', gain: { score: 15 } } ], timeoutLine: '骨图残页沉下去' };
EV.defs.boneChart2 = { name: '鲸骨路标', hint: '图页指向一根插在海里的鲸肋骨', color: '#e0d8c0', radius: 78, offset: 110, ring: 52, life: 62, coreAuto: false, options: [
  { key: 'follow', label: '按图前进', color: '#d8d0b8', side: -1, brief: '按图前进 · 得补给与分数｜船体会被暗流擦伤', line: '鲸骨在雾里逐一倒下，为你铺出一条只容一船的水道', gain: { score: 60, items: 1 }, cost: { shipDamage: 0.05 }, chain: { kind: 'boneChart3', delay: 13 } },
  { key: 'hide', label: '把图页藏好', color: '#a0b2aa', side: 1, brief: '把图页藏好 · 拿分数｜路标不再回应', line: '你把图页塞进舱底，鲸骨在雾里保持沉默', gain: { score: 25 } } ], timeoutLine: '鲸骨路标被潮水淹没' };
EV.defs.boneChart3 = { name: '鲸落宝坞', hint: '鲸骨围出的浅坞里亮着一只旧箱', color: '#ffe0a0', radius: 84, offset: 110, ring: 52, life: 62, coreAuto: false, options: [
  { key: 'open', label: '开箱取宝', color: '#e0d8b0', side: -1, brief: '开箱取宝 · 两件补给、分数并回复船体｜鲸骨路标闭合', line: '旧箱里是别的船没能带走的东西，鲸骨在你身后合拢成一道门', gain: { score: 135, items: 2, heal: 0.08 }, chainDone: 'boneChart' },
  { key: 'mark', label: '只做标记', color: '#d8c890', side: 1, brief: '只做标记 · 拿一件补给与分数｜留给后来的人', line: '你在鲸骨上刻下灯号，取走箱角压着的一件补给', gain: { score: 65, items: 1 }, chainDone: 'boneChart' } ], timeoutLine: '鲸骨浅坞重新被雾吞没' };

// 5 份新契约
for (const id of P25_CONTRACTS) {
  const d = P25_DATA.contracts[id];
  CONTRACTS[id] = { ...d, trigger: { at: d.offerAt, chance: d.chance, perRun: 1, timing: `局内第 ${d.offerAt} 秒 · 出现率 ${Math.round(d.chance * 100)}%` } };
  if (!CONTRACT_ORDER.includes(id)) CONTRACT_ORDER.push(id);
  MAPS[id] = { name: d.name, biome: '契约', img: '', hint: d.codex.hint, bio: d.codex.bio, intro: d.rule, win: '', lose: '', mechanic: d.codex.mechanic };
  if (!MAP_ORDER.includes(id)) MAP_ORDER.push(id);
}

// 12 个成就
const ACH = [
  { id: 'p25_guixu_clear', name: '归墟归客', desc: '通关归墟海图', hint: '击败渊眼·归墟之瞳并成功撤离', img: 'ach_p25_guixu' },
  { id: 'p25_abysseye_slay', name: '合上那只眼', desc: '斩杀渊眼·归墟之瞳', hint: '在归墟击杀最终巨兽', img: 'ach_p25_abysseye' },
  { id: 'p25_tidesong_win', name: '潮鸣有信', desc: '驾驶潮鸣号通关任意海图', hint: '用潮鸣号完成一次撤离', img: 'ach_p25_tidesong' },
  { id: 'p25_whalebone_win', name: '骨中回响', desc: '驾驶鲸骨号通关任意海图', hint: '用鲸骨号完成一次撤离', img: 'ach_p25_whalebone' },
  { id: 'p25_expedition_clear', name: '三图连航', desc: '完成一次远征三图连航', hint: '在一次远征中连续通过三张海图', img: 'ach_p25_expedition' },
  { id: 'p25_kraken_clear', name: '双人斩王', desc: '完成双人海王六王试炼', hint: '双人同屏击败六王连战', img: 'ach_p25_kraken' },
  { id: 'p25_refit_three', name: '满装出航', desc: '单局同时装备 3 件舰装', hint: '在一局中启用三个舰装槽', img: 'ach_p25_refit' },
  { id: 'p25_evolve_tidehook', name: '归墟涡眼', desc: '将引潮钩进化为归墟涡眼', hint: '引潮钩满级并持有潮汐共鸣', img: 'ach_p25_evo_hook' },
  { id: 'p25_evolve_tidebrand', name: '渊瞳猎印', desc: '将刻潮弩进化为渊瞳猎印', hint: '刻潮弩满级并持有罗盘', img: 'ach_p25_evo_brand' },
  { id: 'p25_abyss_relics', name: '归墟拾遗', desc: '单局携带 5 件归墟遗物', hint: '在归墟或远征中收齐五件归墟遗物', img: 'ach_p25_relics' },
  { id: 'p25_chain_complete', name: '听潮到底', desc: '完成任意一条 P25 三幕事件链', hint: '在沉钟/墨市/骨图事件链中走到第三幕', img: 'ach_p25_chain' },
  { id: 'p25_codex_all', name: '归墟图鉴', desc: '图鉴收录全部 P25 新内容', hint: '收录两艘新船、归墟、渊眼与四敌', img: 'ach_p25_codex' },
];
for (const a of ACH) if (!ACHIEVEMENTS.some((x) => x.id === a.id)) ACHIEVEMENTS.push(a);

// 15 条航海日志
const J = [
  ['p25_guixu', '归墟', '向下的海', '归墟的海不往外流，它绕着三瓣岩环往下沉；每盏灯照下去，都像照进另一艘船的窗。'],
  ['p25_abysseye', '归墟', '渊眼的裂口', '渊眼力竭时瞳孔会裂开两道缝，那是海图尽头唯一肯漏光的地方。'],
  ['p25_tidesong', '舰装', '潮鸣号', '潮鸣号的钟不是用来报时的，第一声聚拢鱼群，第二声把潮水按在船壳上。'],
  ['p25_whalebone', '舰装', '鲸骨号', '鲸骨号的脊炮取自一头搁浅的鲸；它开火时没有炮声，只有很远的骨头回响。'],
  ['p25_tidehook', '舰装', '引潮钩', '引潮钩不杀第一条鱼，它只是让所有鱼游向同一个地方。'],
  ['p25_tidebrand', '舰装', '刻潮弩', '刻潮弩的箭头上有一道潮纹，鱼被刻中后，血会顺着纹路走得快一些。'],
  ['p25_refit_lantern', '舰装', '航迹灯', '船尾的灯照不见前路，却能把刚走过的水烧出一道暖线。'],
  ['p25_refit_bell', '舰装', '墓铃', '墓铃响的时候不是有人死了，是船在告诉海：我还没沉。'],
  ['p25_ev_tidebell', '灯下', '沉钟归客', '沉钟下坐着的那位旧客，每艘经过归墟的船都能见到他一次。'],
  ['p25_ev_inkmarket', '灯下', '墨市夜宴', '墨市只在黑水最浓的时候开张，散席后连摊位的影子都不剩。'],
  ['p25_ev_bonechart', '灯下', '鲸骨海图', '把鲸骨海图拼完的人，会在最后一页看到自己的船名。'],
  ['p25_contract_tax', '契约', '潮汐税契', '海先借你两件东西，再每二十二秒从你的龙骨上刮一点回去；它从不做亏本买卖。'],
  ['p25_expedition', '远征', '三图连航', '远征不是三场航行，是一艘船把三片海连成同一夜。'],
  ['p25_kraken', '远征', '海王试炼', '六王按顺序从雾里出来，没有人问它们愿不愿意；海图上写着：双人方可开席。'],
  ['p25_guide', '灯下', '初见灯号', '新海图上遇见的每一种东西，都值得先停一停，让老船长把话说完。'],
];
for (const [id, cat, title, text] of J) {
  if (JOURNAL_BY_ID[id]) continue;
  const entry = { id, cat, title, text, unlock: '归墟与舰装' };
  JOURNAL.push(entry); JOURNAL_IDS.push(id); JOURNAL_BY_ID[id] = entry;
}

// 归墟海图+故事
if (!REGION_ORDER.includes('guixu')) REGION_ORDER.push('guixu');
REGIONS.guixu = { id: 'guixu', name: '归墟', glyph: '墟', styleId: 'guixu', danger: 6, x: 3370, y: 640, radius: 460, boss: '渊眼·归墟之瞳', bossId: 'abysseye', rule: '三瓣潮眼岩环围住渊眼；紫潮会拖慢船，凝视必须横向避开', story: '潮水倒流成眼，海图到这里就没有下一页。' };
WSTORY.guixu_intro = { id: 'guixu_intro', region: 'guixu', kind: 'intro', title: '归墟 · 向下的海', lines: ['海图到了这里不再画岛，只画三瓣向内的岩环。', '潮水绕着中心下沉，像一只慢慢睁开的眼睛。'] };
WSTORY.guixu_clear = { id: 'guixu_clear', region: 'guixu', kind: 'clear', ending: true, title: '归墟 · 潮声止处', lines: ['渊眼合上以后，潮水第一次停了。', '你抬头看见海面有光——那是你自己的灯。'] };
if (!STORY_ORDER.includes('guixu_intro')) STORY_ORDER.push('guixu_intro', 'guixu_clear');
if (!BLUEPRINT_IDS.includes('weapon_whalebone')) BLUEPRINT_IDS.push('weapon_whalebone');

// 新船 + 熟练度 + 船体图鉴
for (const id of P25_SHIPS) {
  const tide = id === 'ship_tidesong';
  const ship = { id, name: tide ? '潮鸣号' : '鲸骨号', desc: tide ? '钟声聚怪 · 潮盾护体' : '骨矢齐射 · 重脊破甲', feature: tide ? '每 10 秒敲潮鸣钟：把周围敌鱼拉向钟心并短暂获得护盾' : '每 8 秒朝船头齐射 3 枚鲸骨矢，穿透敌群', rule: tide ? 'tidesong_bell' : 'whalebone_volley', ruleCfg: tide ? { interval: 10, radius: 130, pull: 120 } : { interval: 8, bolts: 3 }, art: 'shipMainHull', mark: tide ? 'tidesong' : 'whalebone', kit: tide ? { tidehook: 1 } : { tidebrand: 1 } };
  if (!CONFIG.ships.some((s) => s.id === id)) CONFIG.ships.push(ship);
  if (!SHIP_MASTERY[id]) SHIP_MASTERY[id] = { name: ship.name, levels: Array.from({ length: MASTERY_MAX }, (_, i) => ({ name: i === 0 ? '新水手' : `${ship.name}·${['初鸣', '回潮', '定波', '归墟'][i - 1]}`, rewards: [`${ship.name} 涂装/构件 ${i}`, i ? `规则强化 ${i}` : '基础船型'], rule: i ? `sr${i}` : undefined })) };
  MAPS[id] = { name: ship.name, biome: '船型', img: '', hint: `职业解锁：${tide ? '累计胜利 1 次' : '累计胜利 2 次'}`, bio: ship.feature, intro: ship.desc, win: '', lose: '', mechanic: ship.feature };
  if (!MAP_ORDER.includes(id)) MAP_ORDER.push(id);
}

registerArchiveIds({
  weapons: P25_WEAPONS, evolutions: P25_EVOS, items: P25_ITEMS, maps: ['guixu', ...P25_SHIPS, ...P25_CONTRACTS], fish: P25_ENEMIES, bosses: ['abysseye'], notes: [],
});
// 图鉴条目总数用于 __p25Counts 自检
P25_DATA.counts = {
  maps: MAP_ORDER.length, bosses: BOSS_ORDER.length, ships: CONFIG.ships.length,
  activeWeapons: WEAPON_ORDER.filter((id) => !(CONFIG.buildFocus.passives || []).includes(id)).length,
  evolutions: EVOLUTIONS.length, items: ITEM_ORDER.length, contracts: CONTRACT_ORDER.length,
  achievements: ACHIEVEMENTS.length, fish: FISH_ORDER.length, affixes: Object.keys(CONFIG.fish.affixes).length,
  journal: JOURNAL.length, refits: P25_REFIT_ORDER.length, events: EV.kinds.length,
};
export { STORY_CARDS };