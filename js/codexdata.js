


import { CONFIG } from './config.js';
import { BIOME_BOSSES } from './content.js';

const num = (v, d = 0) => (Number.isFinite(v) ? Number(v).toFixed(d) : '—');
const pct = (v) => `${Math.round((Number(v) || 0) * 100)}%`;
const firstLast = (arr, unit = '', d = 2) => {
  if (!Array.isArray(arr) || !arr.length) return '';
  const a = arr[0], b = arr[arr.length - 1];
  return a === b ? `${num(a, d)}${unit}` : `${num(a, d)}→${num(b, d)}${unit}`;
};



export const FISH_ORDER = ['common', 'swift', 'armored', 'poison', 'puffer', 'eel', 'angler', 'herring', 'elite', 'rammer', 'siphon', 'herald'];

export const FISH = {
  common: {
    name: '游鱼', img: 'fishCommon', art: 'fishCommonArt', role: '燃料',
    bio: '最普通的深海杂鱼。它们循着船底的血味聚拢，一条不值钱，成片就是活的经验。',
  },
  swift: {
    name: '梭鱼', img: 'fishBarracuda', art: 'fishSwiftArt', role: '追击',
    bio: '瘦长、快、脆。它不围船，只在船转向的瞬间切进内线，专咬贪输出的人。',
  },
  armored: {
    name: '铁甲鱼', img: 'fishArmored', art: 'fishArmoredArt', role: '硬壳',
    bio: '甲片能弹开轻炮与击退。老船长会用船首弩从侧面穿它，而不是拿舷炮硬磨。',
  },
  poison: {
    name: '毒刺鱼', img: 'fishPoison', art: 'fishPoisonArt', role: '消耗',
    bio: '贴身后留下持续的毒。它杀不死人，但会把你的修理包逼出来。',
  },
  puffer: {
    name: '爆裂河豚', img: 'fishPuffer', art: 'fishPufferArt', role: '爆发',
    bio: '靠近后鼓胀引信，炸开时连同类一起掀翻。危险也是资源——把它引进鱼群，就是一次免费清场。',
  },
  eel: {
    name: '电鳗', img: 'fishEel', art: 'fishEelArt', role: '控制',
    bio: '突进命中会电麻船舵。被它咬住的那一刻，往往就是鲨鱼破水的时刻。',
  },
  angler: {
    name: '灯鮟鱇', img: 'fishAngler', art: 'fishAnglerArt', role: '诱捕',
    bio: '用一盏小灯蓄力，再把船拖向鱼群。红圈亮起时向外切，灯就灭了。',
  },
  herring: {
    name: '群体鲱鱼', img: 'fishHerring', art: 'fishHerringArt', role: '包围',
    bio: '单条几乎无害，成簇刷新时却能把退路堵死。范围清场是唯一体面的解法。',
  },
  elite: {
    name: '精英鲈', img: 'fishElite', art: 'fishEliteArt', role: '精英',
    bio: '带着迅捷、硬壳、分裂、毒棘、雷躯、唤潮词缀，以及令旗官、礁甲卫、断潮猎手、拖钩手、毒雾鳐、礁矛手、潮笼客等专属词缀的中层猎手；每种词缀都有独立预警与反制。击杀有概率掉补给，是风险区最值得赌的一注。',
  },
  rammer: {
    name: '裂礁鱼', img: 'fishArmored', art: 'fishArmoredArt', role: '压迫',
    bio: '前摇后沿锁定直线低头冲撞。横切让开冲撞道，或把它引去撞礁——撞上的它会僵直一秒多，僵直期吃到的伤害更重。',
  },
  siphon: {
    name: '潮喷贝', img: 'fishAngler', art: 'fishAnglerArt', role: '区域封控',
    bio: '停下壳缝、锁住落点后喷出一片逆流区：船在里面被拖慢并往外推，不直接掉血。看到落点圈就绕开，或趁它蓄力时先打掉。',
  },
  herald: {
    name: '鸣潮鱼', img: 'fishEel', art: 'fishEelArt', role: '支援',
    bio: '保持距离，长发蓄力给周围鱼清状态、回血并加速。连线与脉冲圈会提前亮起；先拆掉它，或用鲸歌/静滞/钩索打断蓄力。',
  },
};


export const BOSS_ORDER = ['reef', 'ice', 'village', 'graveyard', 'trench'];
export const BOSS = {
  reef: {
    name: '珊瑚礁母', img: 'bossReef',
    hint: '在珊瑚礁湖撑到终局并斩杀',
    bio: '整片环礁活了过来。它是这片礁盘的身体：把珊瑚礁柱一根根立起封住退路，再用扇形礁刺把缺口犁一遍；力竭时核心才从礁壳里露出来。',
  },
  ice: {
    name: '冰海巨鲸', img: 'bossIce',
    hint: '在冰裂海峡撑到终局并斩杀',
    bio: '它守着最后一块不化的冰，冰下压着没能驶出的船队。直线破冰冲锋会撞碎薄冰，也会在撞上厚冰时短暂僵直——那就是还手的窗口。',
  },
  village: {
    name: '焚村海妖', img: 'bossVillage',
    hint: '在渔村浅滩撑到终局并斩杀',
    bio: '被烧死的渔村把怨气聚成了她。她回来点第二次火：一间屋一间屋地点，再把火圈一圈圈丢到海面；浅滩让船跑不快，也让她烧得更久。',
  },
  graveyard: {
    name: '沉船缝合怪', img: 'bossGraveyard',
    hint: '在沉船墓场撑到终局并斩杀',
    bio: '沉船的残骸被触须和铁链缝成一具会走的墓场，它不让任何一艘船再离开浑水。炮弹大多被残骸吃掉，三线舷炮却能从缝里打出来。',
  },
  trench: {
    name: '裂谷之喉', img: 'bossTrench',
    hint: '在深渊裂谷撑到终局并斩杀',
    bio: '沟底本身就是它的嘴，饿得太久，吸力就是它的呼吸。持续的吸力把船往中心拖，落石封住边缘，环形冲击再从沟缘推回来；没有一条直线是安全的。',
  },
};


export const MAP_ORDER = ['lagoon', 'strait', 'isles', 'abyss', 'vortex'];
export const MAPS = {
  lagoon: {
    name: '珊瑚礁湖', biome: '环礁', img: 'mapLagoon',
    hint: '西北的环形礁盘围出一片泻湖，退潮后只留一道缺口。',
    bio: '环形礁石把中央宝箱区围住，只留一个缺口。珊瑚丛能挡住炮火，也会在被打中时喷出孢子——它护着你，也反咬你。',
    intro: '潮水退进环礁，礁石把路合到只剩一个缺口——礁母就在缺口里等。',
    win: '礁湖的缺口重新合拢，你带着一株活珊瑚驶出了环礁。',
    lose: '珊瑚合拢，替你盖上了船。',
    mechanic: '珊瑚挡弹 · 打中珊瑚喷孢子 · 缺口洋流',
  },
  strait: {
    name: '冰裂海峡', biome: '冰海', img: 'mapStrait',
    hint: '北面冷流把海面切开，浮冰在狭长峡口年复一年地合拢。',
    bio: '浮冰在海峡里缓慢漂移，薄冰撞碎后会开出一条新水道。碎冰会割伤贴得太近的船，也会冻慢周围的鱼。',
    intro: '峡口的浮冰一夜之间合拢——有人把最后一盏灯留在冰下，等一条船来撞开。',
    win: '碎冰在你身后重新冻合，海峡把那盏灯留给了你。',
    lose: '浮冰一片片合拢，把这条船也收进了冰里。',
    mechanic: '薄冰撞 2 次碎 · 冰盖撞 3 次开道 · 碎冰爆裂伤鱼也伤船',
  },
  isles: {
    name: '渔村浅滩', biome: '浅滩', img: 'mapIsles',
    hint: '西南浅滩上架着成排高脚渔屋；火烧过一夜，灯还亮着。',
    bio: '高脚渔屋和渔网把浅滩切成碎块。点燃渔屋，火会顺着屋脊走，烧鱼也烧船；火光还会把怕火的鱼群引成一圈。',
    intro: '循着火光进湾——渔村烧了一夜，还有人在等船。',
    win: '火停在岸线：你拖走了最后一条船，也拖走了最后一个人。',
    lose: '火烧到水边：渔村没等到天亮，你也没能驶出浅滩。',
    mechanic: '渔屋点燃 · 火走约 4 秒 · 烧鱼也烧船',
  },
  abyss: {
    name: '沉船墓场', biome: '墓场', img: 'mapAbyss',
    hint: '东侧海水常年浑绿，断板与残骸下面压着没靠岸的船队。',
    bio: '墨绿色的浑水、密集的断板与残骸。残骸能挡炮弹，也能打捞；停船捞得越深，越会把水里的东西引过来。',
    intro: '浑水里全是没靠岸的船——有人还在残骸里打捞，也把自己打捞了进去。',
    win: '残骸重新沉底，你把墓场最后一枚船钉带了出去。',
    lose: '墓场多了一艘船，不多不少。',
    mechanic: '残骸挡弹 · 停船打捞 · 越捞越招鱼',
  },
  vortex: {
    name: '深渊裂谷', biome: '裂谷', img: 'mapVortex',
    hint: '南面断崖一圈圈沉下去，直到海沟的吸力从沟底醒来。',
    bio: '同心断崖一圈圈沉向沟底，中心漩涡吸船，沟缘不断落石。落石会把人推开、砸出临时碎石堆；这里没有安全的直线。',
    intro: '断崖一圈圈沉向沟底——上一条船就是被这里的吸力留下来的。',
    win: '裂谷空手而归，你从沟缘爬回了有光的海面。',
    lose: '裂谷的吸力没有停，它只是把你收得更深。',
    mechanic: '向心吸力 · 落石推开船并砸出碎石堆 · 越靠中心越密',
  },
};


export const WEAPON_ORDER = [
  'broadside', 'lightning', 'lantern', 'dolphin', 'whirlpool', 'charge',
  'frost', 'mine', 'beacon', 'ballista', 'whalesong', 'tentacle',
  'trawl', 'depthcharge', 'whaleoil',
  'cleaver', 'tether', 'ricochet',
  'frostlance', 'tidestele',
];


export const WEAPON_DESC = {
  broadside: '两舷炮口贴着浪线张开，鱼群从哪边过，哪边就犁出一道白浪。',
  lightning: '桅顶先亮一下，雷再落下来；被点名的鱼，连旁边的水一起导电。',
  lantern: '灯不照路，只把饵鱼一层层骗到船边；灯油滴进水里，海面自己烧起来。',
  dolphin: '海豚不认船，只认最近的鱼；你转舵，它们先一步扑上去。',
  whirlpool: '螺号一响，最密的那团鱼底下先塌出一个涡；鱼越挤，涡转得越沉。',
  charge: '船头压低，整条船像一枚离膛的炮弹；撞开的缺口，就是你逃出去的路。',
  frost: '船周的海水先结出一层薄霜，靠上来的鱼越游越慢，最后连扑上来的那口气都冻住。',
  mine: '水雷从船尾滑下去，引信亮着，等追兵自己撞上来；炸开时，连海面都跟着塌一下。',
  beacon: '灯室一转，光柱贴着海面扫过去；照到的鱼先焦，再慢下来。',
  ballista: '船头一沉，重弩贴着浪面钻出去，硬壳在它面前像一层湿纸。',
  whalesong: '一声鲸歌从船底推出去，鱼群像被一只大手抹开；河豚的引信，也在声浪里灭了。',
  tentacle: '幼体趴在船尾，触手先探出去，谁贴得最近，就先挨一鞭。',
  trawl: '船尾拖着一张张开的大网，船开到哪里，网就把身后的鱼一路兜住；网里鱼够多时，一记收网把整团鱼拽向网心。',
  depthcharge: '深水炸弹从船头抛出去，越过船边的鱼群，落到远处最密的那一团才沉下去炸开。',
  whaleoil: '鲸油顺着船头喷筒泼出去，把面朝的那片鱼浇得又黏又滑；升到 Lv2 后，每隔一喷就回火把油膜点成一片火。',
  cleaver: '船头绑着一柄随浪起伏的横斧：船开得越急，斧刃蓄得越沉；贴脸的鱼被一斧扫开，冲刺撞出去的那一下，斧刃还会自己再补一记回斩。',
  tether: '绞盘一响，带钩的索子钉进最硬的鱼身，把它拖到船头前钉住；被钉的鱼吃到的伤害更重，撞上同伴还会连它一起打湿震退。',
  ricochet: '月牙回旋刃掷进鱼群，在鱼身之间一弹再弹，烙下潮印才飞回船边；带印的鱼一死，印记会炸开传给邻近。',
  frostlance: '霜铳不认整片海，只认船头那一条线：一根冰芯贴着浪面贯出去，沿途鱼身先挂霜再裂开；船头没对准鱼列，这一发就只冻住海水。',
  tidestele: '船头前落下一块镇潮碑，碑圈里的鱼被缓缓拖住、压慢；碑碎时整圈被镇住，随后碎冰。碑落在哪，由你把船头对到哪。',
};

export const WEAPON_COST = {
  broadside: '它只认两舷，船头船尾是空档；鱼贴上来时，炮口转不过来。',
  lightning: '雷只找最近的，落完要等云再聚；鱼一散，它就劈空。',
  lantern: '河豚、电鳗、鮟鱇不买灯的账；灯域之外，火够不着。',
  dolphin: '只咬最近的，鱼一多就顾此失彼；离船太远，会被浪叫回来。',
  whirlpool: '它先把鱼拧成一团，河豚也一起被拧进来；空放一次，只能等下一阵潮。',
  charge: '冲出去就收不回；撞进鱼堆，也可能撞进河豚的引信。',
  frost: '它冻得死鱼，却杀得慢；只护船周，远处的冷枪它管不着。',
  mine: '雷要上膛，贴脸才炸；只布在船尾，鱼从船头来就白等。',
  beacon: '它只扫一条线，转得慢；光柱背后，是它照不到的盲区。',
  ballista: '只打船头那一条线，转舵就断火；一矢落空，装填白费。',
  whalesong: '它把鱼推开，也把你的炮线推开；伤害不重，救的是命，不是账。',
  tentacle: '手短，只打船边；抽开的鱼，也可能被抽出你的火圈。',
  trawl: '停船网就瘪下去；它只兜船尾拖过的那条路，船头来的鱼它管不着；收网要凑够鱼群。',
  depthcharge: '近处和船侧都是它的死角；船头没对准远处鱼群，它就不落弹；引信还要等一息，鱼散了就只炸起一柱水。',
  whaleoil: 'Lv1 油本身烧不死鱼，要等 Lv2 起的回火；只喷船头扇形，背后够不着。',
  cleaver: '停船就蓄不起势，斧刃只够得着船头前的弧面；鱼绕到船尾，它只能空挥。',
  tether: '同一时间只拴得住几条；索拉得太远会崩断，被拖的鱼也只是被你拽着，不会替你挨咬。',
  ricochet: '刃只认最近的鱼，弹射之间要等它回手；没有鱼给它弹，它就白飞一趟。',
  frostlance: '只打船头一条直线，鱼群横着游开就落空；装填偏慢，逼近的贴脸鱼它来不及转火。',
  tidestele: '碑有寿命，落点也慢半拍；鱼群一散，碑圈就只剩空海水；它更擅长把鱼按住，而不是当场杀干净。',
};


export const WEAPON_LORE = {
  ...Object.fromEntries(WEAPON_ORDER.map((id) => [id, `${WEAPON_DESC[id]} ${WEAPON_COST[id]}`])),
  sail: '帆吃满风，船就轻；轻到能从鱼群的缝里滑过去。',
};



export const WEAPON_LORE_SHORT = {
  broadside: '两舷齐射',
  sail: '顺风提速',
  lightning: '引雷点杀',
  lantern: '诱鱼灼烧',
  dolphin: '海豚补刀',
  whirlpool: '最密处聚怪',
  charge: '突进撞开',
  tentacle: '触手近防',
  frost: '船周减速',
  mine: '船尾布雷',
  beacon: '光柱扫射',
  ballista: '船头破甲',
  whalesong: '推场解引信',
  trawl: '拖网收束',
  depthcharge: '远投震爆',
  whaleoil: '喷油回火',
  cleaver: '横扫与回斩',
  tether: '钉身易伤',
  ricochet: '潮印连锁',
  frostlance: '船头贯列挂霜',
  tidestele: '落碑减速冻结',
};


export const RETIRED_WEAPON_ORDER = ['anchor', 'harpoon', 'thunderhead', 'seagull', 'vortexAnchor'];
export const RETIRED_WEAPONS = {
  anchor: { name: '回旋锚', lore: '锚链甩出去还会回来，回来的路上顺手绞碎一圈鱼。', from: '近防 · 已并入章鱼幼体' },
  harpoon: { name: '鱼叉炮台', lore: '鱼叉不追快鱼，它只负责把硬壳钉在原地。', from: '穿透 · 已并入船首弩' },
  thunderhead: { name: '雷暴云', lore: '召来一小片雷暴，让它自己决定先劈谁。', from: '落雷 · 已并入引雷桅杆' },
  seagull: { name: '海鸥群', lore: '鸥群快、弱、数量多，适合把远处的麻烦提前拆掉。', from: '召唤 · 已并入海豚伙伴' },
  vortexAnchor: { name: '漩涡锚', lore: '锚落成漩涡，专治高机动。电鳗再快，也得先挣脱水。', from: '漩涡 · 已并入唤潮螺' },
};

export const RETIRED_EVOLUTIONS = [
  { name: '鲸骨巨叉', from: '鱼叉炮台', lore: '鱼叉换成鲸骨，穿透更深，后坐更狠。' },
  { name: '风暴鸥群', from: '海鸥群', lore: '鸥群铺开时，远处的鱼还没靠近就先少了一半。' },
  { name: '天怒雷暴', from: '雷暴云', lore: '雷暴云压低到桅杆高度，落雷密得像雨。' },
  { name: '深渊锚链', from: '漩涡锚', lore: '前后双锚同时落水，整条航道都在往中间塌。' },
  
  
  { name: '深渊诱灯', from: '照明灯笼 · P19-10 退役', lore: '灯域变成一口井，鱼被吸进来，再被烧成荧光。已并入照明灯笼本体的诱鱼+灼烧。' },
  { name: '鲸骨巨弩', from: '船首弩 · P19-10 退役', lore: '三连重弩成扇面展开，硬壳也只是一层纸。由分支「猎首重弩」的单点钉杀替代。' },
  { name: '深渊鲸歌', from: '鲸歌 · P19-10 退役', lore: '双声波叠在一起，鱼群被推成两半。与分支「引潮鲸歌」的向心聚怪职责冲突，保留分支。' },
];
export const RETIRED_EVOLUTION_NAMES = RETIRED_EVOLUTIONS.map((e) => e.name);


export const PASSIVE_ORDER = ['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'ember', 'undertow', 'barnacle'];
export const RETIRED_PASSIVE_ORDER = ['draught'];
export const RETIRED_PASSIVES = {
  draught: { name: '吃水线改装', desc: '最大船体 +24/级', lore: '吃水线改装换来更厚的船体。', from: '被动 · P19-10 退役：纯数值且图鉴承诺了不存在的减速代价' },
};
export const PASSIVE_LORE = {
  sail: '多一块帆，就多一分在风暴里掉头的余地。',
  compass: '罗盘不指北，只把感电的连锁往外推一圈。',
  ram: '撞角是把"躲"换成"撞"的改装；撞上去还会把鱼打湿。',
  net: '渔网淋过灯油：油污与燃烧中的鱼被网缠住减速，火也烧得更久更宽。',
  school: '群游本能：召唤物会学着鱼群一起围猎，咬中就把鱼打湿。',
  tide: '潮汐共鸣把漩涡、寒潮与湿身一起往深里推。',
  keel: '破浪龙骨让冲撞更重，碎冰也更碎。',
  loader: '装填索具缩短舷炮的呼吸；鱼沉得越多，下一轮来得越快。',
  ember: '火星不灭，它只沿着鱼群一路借道。',
  undertow: '船冲过去的地方，海自己会留下一口回流的涡。',
  barnacle: '撞上来的东西，先替船背上一层甩不掉的壳。',
};


export const PASSIVE_LORE_SHORT = {
  sail: '航速提升',
  compass: '感电连锁',
  ram: '撞角与湿身',
  net: '油网缠鱼',
  school: '召唤增伤打湿',
  tide: '水冰控场更久',
  keel: '冲撞与碎冰',
  loader: '击沉回填装填',
  ember: '燃烧传火',
  undertow: '冲刺落点聚鱼',
  barnacle: '撞船者拖慢易伤',
};


export const PASSIVE_RULE = Object.fromEntries(
  [...PASSIVE_ORDER, ...RETIRED_PASSIVE_ORDER].map((id) => [
    id,
    ((CONFIG.weapons || {})[id] || RETIRED_PASSIVES[id] || {}).desc || '',
  ]),
);



export const EVOLUTIONS = [
  { name: '连环炮阵', weapon: 'broadside', passive: 'sail', cardId: 'evolveBroadside', icon: 'evo_broadside',
    desc: '每舷扇形 5 连发；炮弹引燃，油污遇火爆燃',
    lore: '两舷炮口连成一片，齐射变成持续的火墙。',
    synergy: '引燃→油污爆燃', morph: '舷炮展开 · 铜甲炮廊', color: '#e8ddd0' },
  { name: '裂浪重炮', weapon: 'broadside', passive: 'sail', branch: true, cardId: 'evolveBroadsideBranch', icon: 'evo_broadside_branch',
    desc: '双舷重炮 5 发 · 伤害 ×1.15 · 穿透 4；重弹震湿点燃，射速较慢',
    lore: '把整条舷炮压成一座裂浪重炮：鱼从哪边多，就只朝哪边轰出一条湿透的直线，落点再掀开一圈水墙。',
    synergy: '单侧重炮 → 贯穿震湿', morph: '单侧重炮 · 裂浪贯穿', color: '#8fe8ff', feedbackSrc: 'cannonBranch' },
  { name: '风暴之心', weapon: 'lightning', passive: 'compass', cardId: 'evolveLightning', icon: 'evo_lightning',
    desc: '落雷 +2 目标 · 间隔 -25%；湿身目标额外传导',
    lore: '落雷开始自己找目标，电鳗的每一次突进都像在献祭。',
    synergy: '湿身额外传导', morph: '桅顶双叉 · 常驻电弧', color: '#ffd98e' },
  { name: '深渊潮汐', weapon: 'whirlpool', passive: 'tide', cardId: 'evolveWhirlpool', icon: 'evo_whirlpool',
    desc: '漩涡 +1 · 半径 ×1.18 · 拉力 ×1.35；持续打湿接雷/冰',
    lore: '漩涡不再消失，它只是换一个更深的中心。',
    synergy: '持续打湿', morph: '旋螺绕船 · 四臂深涡', color: '#ffd98e' },
  { name: '深渊寒潮', weapon: 'frost', passive: 'tide', cardId: 'evolveFrost', icon: 'evo_frost',
    desc: '领域半径 ×1.18 · 伤害 ×1.28；湿身更快冻结',
    lore: '寒潮冻住的不只是鱼，还有它们扑上来的那口气。',
    synergy: '湿→冻结', morph: '霜甲覆舷 · 八棱寒潮', color: '#ffd98e' },
  { name: '深渊触须', weapon: 'tentacle', passive: 'school', cardId: 'evolveTentacle', icon: 'evo_tentacle',
    desc: '触手 +1 条 · 抽打伤害 ×1.5',
    lore: '幼体长成，触手开始主动把鱼拖向船底。',
    synergy: '召唤物打湿', morph: '两舷盘触 · 深渊眼纹', color: '#ffd98e' },
  { name: '深渊雷区', weapon: 'mine', passive: 'tide', cardId: 'evolveMine', icon: 'evo_mine',
    desc: '爆炸范围 ×1.15 · 连环 +1；留油遇火引爆',
    lore: '水雷开始连环引爆，船尾拖出一条会炸的路。',
    synergy: '留油→遇火引爆', morph: '双联链雷 · 八刺雷体', color: '#ffd98e' },
  { name: '迎潮猎雷', weapon: 'mine', passive: 'tide', branch: true, cardId: 'evolveMineBranch', icon: 'evo_mine_branch',
    desc: '船头抛雷 90–310 · 伤害 ×1.35 · 范围 ×1.2；震湿拖慢，放弃连环',
    lore: '水雷不再只等追兵：把它抛到船头最密的鱼群里，短引信近炸，把鱼震湿、拖慢、震开，再交给电与冰；不再连环，也不留油。',
    synergy: '船头抛雷 → 震湿接雷/冰', morph: '船头抛雷 · 青蓝猎环', color: '#8fe8ff', feedbackSrc: 'mineBranch' },
  { name: '焚天灯塔', weapon: 'beacon', passive: 'compass', cardId: 'evolveBeacon', icon: 'evo_beacon',
    desc: '双光束反向旋转 · 长度 ×1.18',
    lore: '双光束交叉扫过海面，照到的地方只剩焦痕。',
    synergy: '点燃油污', morph: '船首双塔 · 双灯同照', color: '#e8ddd0' },
  { name: '猎潮灯塔', weapon: 'beacon', passive: 'compass', branch: true, cardId: 'evolveBeaconBranch', icon: 'evo_beacon_branch',
    desc: '单束锁群 · 长度 ×1.4 · 伤害 ×2.0；放弃双束，背后盲区',
    lore: '把旋转的双灯收成一座独塔：光不再扫圈，只咬住最密的那团鱼，照得更远、烧得更狠，代价是背后的海面重新黑下去。',
    synergy: '单束锁群 → 点燃油污', morph: '独塔锁潮 · 追踪长束', color: '#bfe8ff', feedbackSrc: 'beaconBranch' },
  { name: '破城冲角', weapon: 'charge', passive: 'ram', cardId: 'evolveCharge', icon: 'evo_charge',
    desc: '冲刺更长 · 伤害 ×1.5 · 时长 ×1.2；碾碎冻结目标',
    lore: '冲角把船变成一枚会回头的炮弹；撞上去，整条船都替你用力。',
    synergy: '重击→碎冰', morph: '巨型铁甲船首 · 双倒刺', color: '#f0c88a' },
  { name: '回旋冲角', weapon: 'charge', passive: 'ram', branch: true, cardId: 'evolveChargeBranch', icon: 'evo_charge_branch',
    desc: '去 0.95s 回 0.95s · 伤害 ×1.45；去而复返连撞两次',
    lore: '不再一头扎到底：撞到鱼便借浪回旋，沿着来路再犁一遍，把整团鱼夹在两道弧刃之间。',
    synergy: '往返双撞 → 挂湿', morph: '双月回旋刃 · 去而复返', color: '#8fe8ff', feedbackSrc: 'chargeBranch' },
  { name: '鲸群', weapon: 'dolphin', passive: 'school', cardId: 'evolveDolphin', icon: 'evo_dolphin',
    desc: '海豚 +1 只 · 伤害 ×1.28；仍自动追咬最近的鱼',
    lore: '一头海豚变成一群，整片海面都在替你冲锋。',
    synergy: '召唤物打湿', morph: '船头双豚 · 前导水弧', color: '#ffd98e' },
  { name: '破浪箭豚', weapon: 'dolphin', passive: 'school', branch: true, cardId: 'evolveDolphinBranch', icon: 'evo_dolphin_branch',
    desc: '船头直线穿刺 · 伤害 ×1.55 · 速度 ×1.45 · 射程 ×1.2；只打船头',
    lore: '海豚不再绕船追着咬：它们伏在船头弩轨上，等船头对准鱼列，便一支支射出去，把整列鱼穿成湿透的一串。',
    synergy: '直线穿刺 → 群游打湿', morph: '船头弩轨 · 箭豚贯列', color: '#8fe8ff', feedbackSrc: 'dolphinBranch' },
  { name: '猎首重弩', weapon: 'ballista', passive: 'keel', branch: true, cardId: 'evolveBallistaBranch', icon: 'evo_ballista_branch',
    desc: '只猎船头精英/硬壳 · 伤害 ×2.2 · 穿透 2 · 定身 1.4s',
    lore: '不再铺扇面，只把一发重弩留给船头最有价值的那条命；弩矢可贯穿两个目标，钉住它，让整个鱼群看着它被拆。',
    synergy: '高价值单体 → 钉身集火', morph: '独矢重弩 · 猎首钉身', color: '#f6ead0', feedbackSrc: 'harpoonBranch' },
  { name: '引潮鲸歌', weapon: 'whalesong', passive: 'school', branch: true, cardId: 'evolveWhalesongBranch', icon: 'evo_whalesong_branch',
    desc: '向心收拢普通鱼 · 半径 ×1.16 · 拉速 52% · 冻慢 0.9s',
    lore: '声波不再把人推开，而是把普通鱼群往船周里收，湿寒交加把它们冻在船边；河豚、电鳗与鮟鱇不吃这套，引信也不再被吹灭，换来的是把整团饵鱼押到炮口前。',
    synergy: '向心聚怪（不推开/不解引信）', morph: '双角聚潮 · 内吸声环', color: '#c8a8ff', feedbackSrc: 'sonicBranch' },
  { name: '深渊拖网', weapon: 'trawl', passive: 'tide', cardId: 'evolveTrawl', icon: 'evo_trawl',
    desc: '网长 ×1.18 · 网宽 ×1.25 · 伤害 ×1.3 · 收心 18；收网爆发，停船不瘪',
    lore: '网口张开到船身两侧，兜住的鱼被一路拖回网心。',
    synergy: '拖网打湿聚拢', morph: '双绞金网 · 停船不瘪', color: '#ffd98e' },
  { name: '连环震爆', weapon: 'depthcharge', passive: 'keel', cardId: 'evolveDepthcharge', icon: 'evo_depthcharge',
    desc: '双弹齐投 · 伤害 ×1.22 · 范围 ×1.15；击碎冻结目标',
    lore: '两枚深弹一前一后砸进海里，整片海面都被从底下掀起来。',
    synergy: '击碎冻结 / 引爆油池', morph: '四筒抛架 · 连环震爆', color: '#e8ddd0' },
  { name: '燃海鲸油', weapon: 'whaleoil', passive: 'net', cardId: 'evolveWhaleoil', icon: 'evo_whaleoil',
    desc: '射程 ×1.15 · 扇角 ×1.18 · 伤害 ×1.25 · 两滩油池；每喷回火点燃',
    lore: '鲸油泼得更远，海面浮起两片黑亮的油膜，只等一点火星。',
    synergy: '双油池引燃', morph: '双罐双管 · 双扇燃海', color: '#ffd98e' },
  
  { name: '回澜斩', weapon: 'cleaver', passive: 'ram', cardId: 'evolveCleaver', icon: 'evo_cleaver',
    desc: '满势 360° 环斩 · 伤害 ×1.25 · 射程 ×1.12 · 回澜波 85%',
    lore: '斧势蓄满时，整条船被一圈回澜扫开；冲出去的浪头把前方鱼群犁成两半。',
    synergy: '环身回澜 + 冲刺回斩', morph: '横斧蓄势 · 环身回澜', color: '#e8ddd0' },
  { name: '绞海双索', weapon: 'tether', passive: 'tide', cardId: 'evolveTether', icon: 'evo_tether',
    desc: '双索 +1 目标 · 拖撞 ×1.55 · 绳距 ×1.1；钉身易伤仍在，撞碎冻结鱼',
    lore: '两条钩索一左一右绕船绞紧，被拖的鱼群撞成一团，冻住的直接撞碎。',
    synergy: '双索绕船拖撞碎冰', morph: '双索绕船 · 绞拽拖撞', color: '#ffd98e' },
  { name: '裂潮轮刃', weapon: 'ricochet', passive: 'ember', cardId: 'evolveRicochet', icon: 'evo_ricochet',
    desc: '双刃齐发 · 弹射 +2 · 潮爆 ×1.35 · 范围 ×1.22；点燃油污',
    lore: '双刃交替回旋，潮印连成一片；被点燃的带印鱼炸开时，油污也跟着烧起来。',
    synergy: '双刃潮爆点燃油污', morph: '双刃回旋 · 潮印连爆', color: '#e8ddd0' },
  { name: '灯海长明', weapon: 'lantern', passive: 'net', cardId: 'evolveLantern', icon: 'evo_lantern',
    desc: '灯域半径 ×1.25 · 灼烧伤害 ×1.5 · 内圈常明诱鱼更稳；油网减速仍在',
    lore: '灯芯不再只照一夜：外圈把鱼群一层层骗进来，内圈常明不灭，灯油落进渔网围拢的那片海里，烧成一条不会退的火线。',
    synergy: '诱鱼聚圈 → 油网缠烧', morph: '长明灯芯 · 灯海覆舷', color: '#ffd98e' },
  { name: '冰河贯潮', weapon: 'frostlance', passive: 'compass', cardId: 'evolveFrostlance', icon: 'evo_frostlance',
    desc: '贯穿整列 · 射程 ×1.15 · 伤害 ×1.35；命中挂霜并在命中点炸开碎冰圈',
    lore: '冰芯脱膛后不再停在任何一条鱼身上，它沿着船头那条线一路冻过去；每钉住一条鱼，霜层就顺着鱼身爆成一圈碎冰，把旁边的鱼一起拖慢。',
    synergy: '船头贯列 → 挂霜碎冰', morph: '长铳冰芯 · 贯列碎冰', color: '#9fe8ff' },
  { name: '双碑镇海', weapon: 'tidestele', passive: 'tide', cardId: 'evolveTidestele', icon: 'evo_tidestele',
    desc: '双碑并落 · 碑圈 ×1.2 · 碎碑伤害 ×1.3；碑碎时冻结已挂霜目标',
    lore: '一块碑镇不住整片潮，那就让船头左右各落一块：两道碑纹在水下连成一线，圈里的鱼先被拖住、压慢，碑碎的一刻连海水都沉了半拍。',
    synergy: '双碑锁潮 → 压慢冻结', morph: '双碑连纹 · 镇海沉潮', color: '#8fe8ff' },
];


// P22-Q05 卡池标签：每张牌必须有 分类（武器/进化/船改/生存/功能/数值）+ 决策方向。
// direction 用于「三张候选至少两张给不同方向」的校验与 UI 数据。
export const CARD_TAG_LABELS = Object.freeze({
  weapon: '武器', evolve: '进化', hullmod: '船改', survival: '生存', utility: '功能', numeric: '数值', encounter: '奇遇',
});

export const CARD_DIRECTION = Object.freeze({
  broadside: '输出', lightning: '输出', beacon: '输出', ballista: '输出', depthcharge: '输出',
  cleaver: '输出', ricochet: '输出', compass: '输出', loader: '输出',
  lantern: '控场', whirlpool: '控场', frost: '控场', mine: '控场', whalesong: '控场',
  trawl: '控场', whaleoil: '控场', tether: '控场', net: '控场', tide: '控场', ember: '控场', undertow: '控场',
  frostlance: '输出', tidestele: '控场',
  dolphin: '召唤', tentacle: '召唤', school: '召唤',
  charge: '机动', sail: '机动', ram: '机动', keel: '机动',
  barnacle: '生存', repair: '生存', repair2: '生存', repair3: '机动',
  hull_ramBow: '机动', hull_winchHook: '控场', hull_launchDeck: '机动', hull_squallSail: '机动',
  hull_counterPlating: '生存', hull_ramBroadside: '输出', hull_wakeRudder: '控场', hull_anchorPulse: '控场',
});

export function cardDirectionOf(ch) {
  if (!ch) return '功能';
  if (ch.encounter) return '奇遇';
  if (ch.hullmod) return CARD_DIRECTION[ch.id] || CARD_DIRECTION['hull_' + (ch.modId || '')] || '功能';
  if (ch.evolve) return CARD_DIRECTION[ch.kind] || '输出';
  const id = ch.kind || ch.id || '';
  if (id === 'evolve') return '输出';
  if (String(ch.id || '').startsWith('repair4')) return '机动';
  return CARD_DIRECTION[id] || CARD_DIRECTION[ch.id] || '功能';
}

export function cardTagOf(ch) {
  if (!ch) return '功能';
  if (ch.encounter) return '奇遇';
  if (ch.evolve) return '进化';
  if (ch.hullmod) return '船改';
  const id = ch.kind || ch.id || '';
  if (ch.filler || String(ch.id || '').indexOf('repair') === 0) return '生存';
  if (PASSIVE_ORDER.includes(id)) return '功能';
  return '武器';
}

// 逐张审计结果（P22-Q05）：keep=保留 / rework=重做 / delete=删除；未标注默认保留。
export const CARD_AUDIT = Object.freeze({
  repair2: { action: 'rework', reason: '原为纯回复且被 repair 完全支配 → 改为 15% 回复 + 1.5 秒无敌，给防守时机决策' },
  repair3: { action: 'rework', reason: '原为 10% 纯回复 → 改为 8% 回复 + 立刻清空冲刺冷却，给机动脱身决策' },
  repair4: { action: 'delete', reason: '与 repair3 同文案同效果的重复补位卡，删除' },
  evolveCleaver: { action: 'delete', reason: '_evoCardChoices 手写重复项（EVOLUTIONS 已有单源），删除并统一单源' },
  evolveTether: { action: 'delete', reason: '_evoCardChoices 手写重复项（EVOLUTIONS 已有单源），删除并统一单源' },
  evolveRicochet: { action: 'delete', reason: '_evoCardChoices 手写重复项（EVOLUTIONS 已有单源），删除并统一单源' },
  opening_supply: { action: 'delete', reason: '0:06 额外发牌打乱首升级节奏（P22-Q04）与 8–10 次选择，改为 6 秒操作提示' },
  pityEvolve: { action: 'rework', reason: '原 1:05 保送自选进化 → 1:20 保底、展示主/分支分叉、重抽不重置保底' },
  sail: { action: 'rework', reason: '原纯航速 +6%/级 → 航速 +6%/级 + 冲刺冷却 -0.06s/级' },
  net: { action: 'rework', reason: 'P22Q-INT：原纯数值 → 油网缠鱼（油污/燃烧中的鱼减速 0.6/0.9/1.2s，且燃烧/爆燃 +12%/级），卡面与实现同步' },
  trawl: { action: 'rework', reason: 'P22Q-INT：Q08 收网爆发保留；纳入 newWeapons 权重/控场构筑并补 10 局定向样本，证明可被选到' },
  whaleoil: { action: 'rework', reason: 'P22Q-INT：Q08 两拍回火保留；卡面点明油池/回火身份，纳入 newWeapons 权重/控场构筑并补 10 局定向样本' },
  tether: { action: 'rework', reason: 'P22Q-INT：Q08 钉身易伤/拖撞保留；纳入 newWeapons 权重/控场构筑并补 10 局定向样本' },
  depthcharge: { action: 'rework', reason: 'P22Q-INT：卡面补身份与联动（船头远投·爆半径·碎冰引油）；纳入 newWeapons 权重/新构筑并补 10 局样本' },
  evolveBroadsideBranch: { action: 'rework', reason: 'P22Q-INT：保留单侧重炮身份，双分支同台展示并补 10 局定向样本；纳入 newgear 构筑' },
  evolveLightning: { action: 'rework', reason: 'P22Q-INT：保留多目标/额外传导身份；纳入控场/新构筑偏好并补 10 局定向样本' },
  evolveMineBranch: { action: 'rework', reason: 'P22Q-INT：保留船头抛雷/震湿拖慢身份，与深渊雷区分叉同台展示并补 10 局定向样本' },
  evolveBeaconBranch: { action: 'rework', reason: 'P22Q-INT：保留单束锁群/高伤长束身份，与焚天灯塔分叉同台展示并补 10 局定向样本' },
  evolveCharge: { action: 'rework', reason: 'P22Q-INT：保留长冲/碎冰身份，与回旋冲角分叉同台展示并补 10 局定向样本' },
  evolveChargeBranch: { action: 'rework', reason: 'P22Q-INT：保留去而复返双撞身份，与破城冲角分叉同台展示并补 10 局定向样本' },
  evolveDolphinBranch: { action: 'rework', reason: 'P22Q-INT：保留船头直线穿刺身份，与鲸群分叉同台展示并补 10 局定向样本' },
  evolveDepthcharge: { action: 'rework', reason: 'P22Q-INT：保留双弹齐投/碎冰/引爆油池身份；随深水炸弹进入构筑并补 10 局定向样本' },
  evolveCleaver: { action: 'rework', reason: 'P22Q-INT：保留满势 360° 环斩+回澜波身份；斩浪斧进入构筑并补 10 局定向样本' },
  evolveRicochet: { action: 'rework', reason: 'P22Q-INT：保留双刃齐发/潮爆点燃油污身份；回潮刃进入构筑并补 10 局定向样本' },
  compass: { action: 'rework', reason: '原卡面漏写 Lv3 额外连锁；卡面统一为一句话规则+关键数值（范围/额外连锁）' },
  school: { action: 'rework', reason: '原卡面漏写 +26%/级；卡面统一为规则+数值（召唤增伤/湿身）' },
  tide: { action: 'rework', reason: '原卡面漏写 +17%/级；卡面统一为规则+数值（涡域/寒潮/湿身三角联动）' },
  keel: { action: 'rework', reason: '原卡面漏写 +20%/级；卡面统一为规则+数值（冲撞/碎冰）' },
  loader: { action: 'rework', reason: '原卡面缺回填数值；卡面统一为规则+数值（击沉回填%）' },
  ember: { action: 'rework', reason: '原卡面缺半径/冷却；卡面统一为规则+数值（半径/间隔）' },
  undertow: { action: 'rework', reason: '原卡面缺半径/拉力；卡面统一为规则+数值（半径/时长/拉力）' },
  barnacle: { action: 'rework', reason: '原卡面缺时长/易伤；卡面统一为规则+数值（时长/易伤%）' },
  cleaver: { action: 'rework', reason: '新武器权重 0.25 导致 24 局 1 次候选 0 次选取 → 恢复可发现性并显示进化解锁' },
  tether: { action: 'rework', reason: '新武器权重 0.25 导致 24 局 1 次候选 0 次选取 → 恢复可发现性并显示进化解锁' },
  ricochet: { action: 'rework', reason: '新武器权重 0.25 导致 24 局 1 次候选 0 次选取 → 恢复可发现性并显示进化解锁' },
  whaleoil: { action: 'rework', reason: '24 局 12 次候选 0 选取 → 纳入控场方向候选并统一卡面规则+数值' },
  lantern: { action: 'rework', reason: '24 局 12 次候选 0 选取 → 纳入控场方向候选并统一卡面规则+数值' },
  frostlance: { action: 'keep', reason: 'P24-20 新增：船头直线贯穿 + 挂霜，单体/穿透身份，独立图标/粒子/音色' },
  tidestele: { action: 'keep', reason: 'P24-20 新增：船头落碑聚怪压慢 + 碎碑冻结，区域控制身份' },
});

export function cardAuditOf(id) {
  const key = String(id || '');
  if (key.startsWith('pityEvolve:')) return CARD_AUDIT.pityEvolve;
  if (key.startsWith('hull_')) return null;
  return CARD_AUDIT[key] || null;
}

export const EVO_BY_CARD = Object.fromEntries(EVOLUTIONS.map((e) => [e.cardId, e]));
export const EVO_BY_WEAPON = EVOLUTIONS.reduce((m, e) => {
  (m[e.weapon] || (m[e.weapon] = [])).push(e);
  return m;
}, {});
export const EVO_STATES = [...new Set(EVOLUTIONS.map((e) => (e.weapon === 'broadside' ? 'cannon' : e.weapon)))];
export const EVO_PARTNER = Object.fromEntries(Object.entries(EVO_BY_WEAPON).map(([w, list]) => [w, list[0].passive]));
export const EVO_CHAINS = Object.fromEntries(Object.entries(EVO_BY_WEAPON).map(([w, list]) => {
  const base = list.find((e) => !e.branch) || list[0];
  const branch = list.find((e) => e.branch && e !== base) || null;
  const passive = base.passive;
  return [w, {
    name: base.name,
    branchName: branch ? branch.name : null,
    withId: passive,
    withName: ((CONFIG.weapons || {})[passive] || {}).name || passive,
  }];
}));


export const HULL_MOD_ORDER = ['ramBow', 'winchHook', 'launchDeck', 'squallSail', 'counterPlating', 'ramBroadside', 'wakeRudder', 'anchorPulse'];
export const HULL_MODS = {
  ramBow: {
    name: '破浪撞艏', slot: '船首', icon: 'hull_ram', color: '#ffcf8a',
    card: '船头撞鱼震退打湿；冲撞翻倍',
    rule: '主动用船头撞鱼；冲撞/冲刺时更重',
  },
  winchHook: {
    name: '倒钩拖索', slot: '舵', icon: 'hull_hook', color: '#c8b0e0',
    card: '拖最近鱼到船头并定身',
    rule: '把鱼拖到船头集中火力',
  },
  launchDeck: {
    name: '弹射甲板', slot: '甲板', icon: 'hull_launch', color: '#ffb56a',
    card: '冲刺结束弹飞周围鱼并震伤',
    rule: '冲进鱼堆再弹射清场',
  },
  squallSail: {
    name: '冲阵折帆', slot: '帆', icon: 'hull_sail', color: '#8fe8ff',
    card: '冲刺后借风加速并留破浪带',
    rule: '冲阵穿出，借风脱身',
  },
  counterPlating: {
    name: '反震护舷', slot: '护舷', icon: 'hull_counter', color: '#ff9f7a',
    card: '受击反震周围鱼并修补船体',
    rule: '受击反制，被围时故意触发',
  },
  ramBroadside: {
    name: '冲阵炮闸', slot: '炮门', icon: 'hull_gate', color: '#ffd98e',
    card: '冲撞撞鱼触发额外齐射',
    rule: '用冲撞触发额外交叉齐射',
  },
  wakeRudder: {
    name: '潮痕舵', slot: '舵', icon: 'hull_wake', color: '#8fd8f0',
    card: '船尾潮痕拖慢并吸住追兵',
    rule: '把追兵引进船尾潮痕',
  },
  anchorPulse: {
    name: '落锚定波', slot: '船尾', icon: 'hull_anchor', color: '#b8e8dc',
    card: '停船落锚定身震伤并修补船体',
    rule: '停船稳住，以静制动',
  },
};



export const ITEM_ORDER = ['repair', 'raft', 'ghost', 'sail', 'powder', 'vortex', 'horn', 'stasis', 'recon', 'light', 'cloak', 'tar', 'bell', 'grapple', 'moor', 'bloodpact', 'shipwright', 'painter', 'moonmirror'];
export const RETIRED_ITEM_ORDER = ['sonar'];
export const RETIRED_ITEMS = {
  sonar: { name: '声呐浮标', lore: '把黑暗里的轮廓一个个点出来。', from: '信息道具 · P19-10 并入海鸟侦察' },
};
export const ITEM_NAMES = {
  repair: '修理包', raft: '救生筏', ghost: '幽灵帆', sail: '顺风旗', powder: '超载火药', vortex: '漩涡瓶',
  horn: '海怪号角', stasis: '静滞网', recon: '海鸟侦察', light: '雾中灯塔', cloak: '海藻斗篷',
  tar: '焦油罐', bell: '声饵铃', grapple: '拖钩索', moor: '定海锚',
  bloodpact: '赤潮血契', shipwright: '船匠铃', painter: '拾荒秤', moonmirror: '月镜灯',
};
export const ITEM_CAT = {
  repair: ['生存', '#9fe8cf'], raft: ['生存', '#9fe8cf'], ghost: ['生存', '#9fe8cf'], moor: ['生存', '#9fe8cf'],
  recon: ['信息', '#8fd8ff'], light: ['信息', '#8fd8ff'], cloak: ['信息', '#8fd8ff'],
  horn: ['干扰', '#d8a8ff'], vortex: ['干扰', '#d8a8ff'], stasis: ['干扰', '#d8a8ff'], tar: ['干扰', '#d8a8ff'], bell: ['干扰', '#d8a8ff'],
  powder: ['强化', '#ffd98e'], sail: ['强化', '#ffd98e'], grapple: ['强化', '#ffd98e'],
  bloodpact: ['强化', '#ff7a6a'], shipwright: ['强化', '#ffd98e'], painter: ['信息', '#d8c890'], moonmirror: ['生存', '#bfe8ff'],
};
export const ITEM_LORE = {
  repair: '一桶沥青、几块木板，和一句"再撑一会儿"；糊上船板还能顶一阵。',
  raft: '把船暂时交给海，让它替你浮着；筏子托底时，追兵也会被水花推开。',
  ghost: '幽灵帆不救人，它只让船在沉没前再虚影一次，并把贴船的鱼震开。',
  sail: '顺风旗一升，船尾拖出一条慢住追兵的亮水线。',
  powder: '超载火药让每门炮都多吼一嗓子，回火脉冲把贴船的鱼推开。',
  vortex: '把一小片海拧成瓶，扔出去。',
  horn: '海怪的号角，吹散的是鱼，不是恐惧。',
  stasis: '静滞网落下时，连浪花都停半拍。',
  recon: '海鸟看得比你远，也比你先怕：补给、宝箱与威胁一起标出来。',
  light: '雾中灯塔只照亮船周，但足够让你看清脚下的路。',
  cloak: '海藻斗篷让鱼群忘记你，鲨鱼也是。',
  tar: '一罐熬稠的焦油，泼出去就粘住一片海；点火之前，它只是慢。',
  bell: '铃响的地方有鱼，船在不在那里不重要。',
  grapple: '把够得着的鱼拽到船头来——前提是你正好面向它。',
  moor: '把锚砸进浪里：船停两秒，海替你收网。',
  bloodpact: '把心口的一滴血按进契书：船会疼，但接下来十秒，每一次命中都像替你把那滴血讨回来。',
  shipwright: '老船匠的铜铃只在最险的时候摇响；铃声落下，裂缝自己合拢，龙骨重新吃上力。',
  painter: '秤不称鱼，只称你留了多少余地：行囊越空，换回来的遗物币越沉。',
  moonmirror: '月光只有一面镜子，却照得到两条船；你亮起灯，队友的甲板也跟着暖。',
};

export const ITEM_RULE = {
  repair: `立刻回复 ${Math.round(CONFIG.items.repair * 100)}% 船体 · 解毒/解电 · 护盾 ${CONFIG.items.repairGuard}s`,
  sail: '12 秒顺风加速 · 极速 +32% · 尾流减速追兵',
  powder: '10 秒火药增伤 · 炮伤 +56% · 周期回火脉冲震开贴船鱼',
  ghost: '幽灵帆：血量低于 28% 触发 16 秒虚影 · 清毒/解电 · 触发震开周围鱼',
  vortex: '漩涡瓶 6 秒：聚鱼',
  horn: '海怪号角：惊散周围鱼 3.2 秒 · 附加减速 1.2 秒',
  recon: '海鸟侦察：资源高亮 6 秒 · 威胁透视 10 秒 · 惊起近船鱼',
  light: '雾中灯塔：照亮船周 3 秒 · 风暴免伤 · 照到鱼减速',
  cloak: '海藻斗篷：隐身 6 秒 · 藻屑惊鱼 1.2 秒',
  raft: `救生筏：${CONFIG.items.raft.time} 秒持续回复 ${Math.round(CONFIG.items.raft.heal * 100)}% · 周期震开贴船鱼 · 归零保底浮起一次`,
  stasis: '静滞网：冻结 1.8 秒 · 冻结瞬间碎冰 20',
  tar: `焦油罐：${CONFIG.items.tar.time} 秒减速区 · 减速 ${Math.round(CONFIG.items.tar.slow * 100)}% · 火药点成火海`,
  bell: `声饵铃：${CONFIG.items.bell.time} 秒引鱼 · 半径 ${CONFIG.items.bell.radius} · 结束震散打湿`,
  grapple: `拖钩索：钩船头前 ${CONFIG.items.grapple.max} 条鱼 · 定身 ${CONFIG.items.grapple.stun} 秒并打湿`,
  moor: `定海锚：定船 ${CONFIG.items.moor.time} 秒 · 半径 ${CONFIG.items.moor.radius} 聚鱼减速 · 结束震开打湿`,
  bloodpact: `赤潮血契：消耗当前船体 ${Math.round(CONFIG.items.bloodpact.costPct * 100)}%（至少留 1 点）· 10 秒内全部武器伤害 +${Math.round(CONFIG.items.bloodpact.dmgBonus * 100)}% · 0.6 秒护盾`,
  shipwright: `船匠铃：立刻回复 ${Math.round(CONFIG.items.shipwright.heal * 100)}% 船体 · 清空冲刺冷却 · 按船型立刻触发一次船规（渔火/灯域/撞角/顺风）`,
  painter: `拾荒秤：把空余遗物位折成遗物币（基 ${CONFIG.items.painter.base} + 每空位 ${CONFIG.items.painter.perEmpty}）· 免费重抽 +1`,
  moonmirror: `月镜灯：自身回复 ${Math.round(CONFIG.items.moonmirror.heal * 100)}% · 队友回复 ${Math.round(CONFIG.items.moonmirror.allyHeal * 100)}% · 全队护盾 ${CONFIG.items.moonmirror.guard} 秒 · 队友刷新冲刺`,
};


function phaseHint(kindId) {
  const w = ((CONFIG.fish.kinds || {})[kindId] || {}).w;
  if (!Array.isArray(w)) return '在鱼群中遭遇一次';
  const idx = w.findIndex((v) => (v | 0) > 0);
  if (idx <= 0) return '开局即会出现在鱼群中';
  const t = (CONFIG.pressure[idx] || {}).t || 0;
  return `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')} 起混入鱼群`;
}

export function fishStats(id) {
  const k = (CONFIG.fish.kinds || {})[id];
  if (!k) return '';
  return `生命 ${num(CONFIG.fish.hp * k.hp)} · 速度 ${num(CONFIG.fish.chaseSpeed * k.speed)} · 撞击 ${num(CONFIG.fish.touchDamage * k.dmg, 1)} · 经验 ${k.xp || 1}`;
}

export function bossStats(type) {
  const b = BIOME_BOSSES[type];
  if (b) {
    return `生命 ${num(b.hp)} · ${num(b.cycles)} 轮循环 · ${num((b.enrageAt || 0) * 100)}% 狂暴`;
  }
  const legacy = CONFIG.boss || {};
  return `生命 ${num(legacy.hp)} · 横扫 ${num(legacy.sweeps)} 次 · 力竭窗口 ${num(legacy.recover, 1)}s`;
}

export function weaponStats(id) {
  const w = (CONFIG.weapons || {})[id];
  if (!w) return '';
  const parts = [];
  if (w.maxLevel) parts.push(`最高 Lv${w.maxLevel}`);
  if (Array.isArray(w.damage)) parts.push(`伤害 ${firstLast(w.damage, '', 0)}`);
  if (Array.isArray(w.interval)) parts.push(`间隔 ${firstLast(w.interval, 's')}`);
  if (Array.isArray(w.cool)) parts.push(`冷却 ${firstLast(w.cool, 's', 1)}`);
  if (Array.isArray(w.count)) parts.push(`数量 ${firstLast(w.count, '', 0)}`);
  if (Array.isArray(w.radius)) parts.push(`半径 ${firstLast(w.radius, '', 0)}`);
  if (!parts.length && w.desc) parts.push(w.desc);
  return parts.join(' · ');
}

export function passiveStats(id) {
  const w = (CONFIG.weapons || {})[id];
  if (w) return w.desc || `最高 Lv${w.maxLevel}`;
  const rp = RETIRED_PASSIVES[id];
  return rp ? rp.desc : '';
}

export function itemStats(id) {
  const ic = CONFIG.items || {};
  switch (id) {
    case 'repair': return `回复 ${pct(ic.repair)} 船体 · 解毒 / 解电`;
    case 'raft': return `${num(ic.raft && ic.raft.time, 0)}s 持续回复 ${pct(ic.raft && ic.raft.heal)}`;
    case 'ghost': return `船体低于 ${pct(ic.ghostThreshold)} 时 ${num(ic.ghostInvincible, 1)}s 虚影`;
    case 'sail': return `${num(ic.sailTime, 0)}s 极速 +${pct(ic.sailSpeed)}`;
    case 'powder': return `${num(ic.powderTime, 0)}s 武器伤害 +${pct(ic.powderDamage)}`;
    case 'vortex': return `${num(ic.vortexTime, 1)}s 漩涡 · 半径 ${num(ic.vortexRadius)}`;
    case 'horn': return `惊散 ${num(ic.hornRadius)} 范围 · ${num(ic.hornScare, 1)}s`;
    case 'stasis': return `冻结 ${num(ic.stasis && ic.stasis.time, 1)}s · 半径 ${num(ic.stasis && ic.stasis.radius)}`;
    case 'recon': return `${num(ic.reconTime, 0)}s 资源高亮 · ${num(ic.sonar && ic.sonar.time, 0)}s 威胁透视`;
    case 'light': return `${num(ic.lightTime, 0)}s 照明 · 风暴免伤 · 半径 ${num(ic.lightRadius)}`;
    case 'cloak': return `${num(ic.cloakTime, 0)}s 隐身 · 不被索敌`;
    case 'sonar': return `${num(ic.sonar && ic.sonar.time, 0)}s 威胁高亮（已并入海鸟侦察）`;
    case 'tar': return `${num(ic.tar && ic.tar.time, 1)}s 焦油区 · 减速 ${pct((ic.tar && ic.tar.slow) || 0)}`;
    case 'bell': return `${num(ic.bell && ic.bell.time, 1)}s 声饵 · 半径 ${num(ic.bell && ic.bell.radius)}`;
    case 'grapple': return `钩 ${num(ic.grapple && ic.grapple.max)} 条 · 定身 ${num(ic.grapple && ic.grapple.stun, 1)}s`;
    case 'moor': return `${num(ic.moor && ic.moor.time, 1)}s 定船聚鱼 · 半径 ${num(ic.moor && ic.moor.radius)}`;
    case 'bloodpact': return `耗 ${pct(ic.bloodpact && ic.bloodpact.costPct)} 现血 · ${num(ic.bloodpact && ic.bloodpact.time, 0)}s 伤害 +${pct(ic.bloodpact && ic.bloodpact.dmgBonus)}`;
    case 'shipwright': return `回复 ${pct(ic.shipwright && ic.shipwright.heal)} · 清冲刺 · 立刻触发船规`;
    case 'painter': return `空位折遗物币（基 ${num(ic.painter && ic.painter.base)} + 每空位 ${num(ic.painter && ic.painter.perEmpty)}）· 重抽 +1`;
    case 'moonmirror': return `自身回 ${pct(ic.moonmirror && ic.moonmirror.heal)} · 队友 ${pct(ic.moonmirror && ic.moonmirror.allyHeal)} · 护盾 ${num(ic.moonmirror && ic.moonmirror.guard, 1)}s`;
    default: return '';
  }
}

export function evolutionStats(evo) {
  if (!evo) return '';
  const e = CONFIG.evolution || {};
  const needW = evo.weapon === 'broadside' ? (e.broadsideLv || 3) : (e.weaponLv || 2);
  const needP = evo.weapon === 'broadside' ? (e.sailLv || 1) : (e.passiveLv || 1);
  const wn = ((CONFIG.weapons || {})[evo.weapon] || {}).name || evo.weapon;
  const pn = ((CONFIG.weapons || {})[evo.passive] || {}).name || evo.passive;
  return `${wn} Lv${needW} + ${pn} Lv${needP}${evo.branch ? ' · 分支二选一' : ''}`;
}



export function entryView(group, id, data = {}) {
  const countOf = (g, key) => {
    const bucket = data[g] || {};
    return (bucket[key] | 0) || 0;
  };
  let meta, stats = '', lore = '', sprite = null, art = null, cat = null;
  if (group === 'fish') {
    meta = FISH[id];
    if (!meta) return null;
    stats = fishStats(id);
    lore = meta.bio;
    sprite = meta.img;
    art = meta.art || null;
    cat = meta.role;
  } else if (group === 'boss') {
    meta = BOSS[id];
    if (!meta) return null;
    stats = bossStats(id);
    lore = meta.bio;
    sprite = meta.img;
    cat = 'BOSS';
  } else if (group === 'weapons') {
    const retired = RETIRED_WEAPONS[id];
    meta = { name: ((CONFIG.weapons || {})[id] || retired || {}).name || id };
    stats = weaponStats(id);
    lore = WEAPON_LORE[id] || (retired && retired.lore) || '';
    cat = retired ? '已退役' : '武器';
  } else if (group === 'passives') {
    const rp = RETIRED_PASSIVES[id];
    meta = { name: ((CONFIG.weapons || {})[id] || rp || {}).name || id };
    stats = passiveStats(id);
    lore = PASSIVE_LORE[id] || (rp && rp.lore) || '';
    cat = rp ? '已退役' : '被动';
  } else if (group === 'items') {
    const ri = RETIRED_ITEMS[id];
    meta = { name: ITEM_NAMES[id] || (ri && ri.name) || id };
    stats = itemStats(id);
    lore = ITEM_LORE[id] || (ri && ri.lore) || '';
    cat = ri ? '已退役' : (ITEM_CAT[id] || ['道具'])[0];
  } else if (group === 'maps') {
    meta = MAPS[id];
    if (!meta) return null;
    stats = meta.mechanic || '';
    lore = meta.bio;
    sprite = meta.img;
    cat = meta.biome;
  } else if (group === 'evolutions') {
    const evo = EVOLUTIONS.find((e) => e.name === id);
    const retired = evo ? null : RETIRED_EVOLUTIONS.find((e) => e.name === id);
    meta = { name: id };
    stats = evo ? evolutionStats(evo) : (retired ? `${retired.from} · 已退役` : '');
    lore = evo ? evo.lore : (retired ? retired.lore : '');
    cat = retired ? '已退役' : '进化';
  }
  if (!meta) return null;
  const bucket = group === 'boss' ? 'bosses' : (group === 'weapons' || group === 'passives') ? 'weapons' : group;
  const count = countOf(bucket, id);
  const locked = count <= 0;
  
  
  if (locked) {
    return {
      group, id, locked: false, placeholder: true, count: 0,
      name: '', cat: '', stats: '', lore: '', sprite: null, art: null, hint: '',
    };
  }
  
  const hint = group === 'fish' ? phaseHint(id)
    : group === 'boss' ? BOSS[id].hint
      : group === 'maps' ? MAPS[id].hint
        : group === 'evolutions' ? '完成一次对应进化'
          : (group === 'items' && !RETIRED_ITEMS[id]) ? '拾取并使用一次该道具'
            : '升级三选一中持有一次';
  return { group, id, locked, count, name: meta.name, cat, stats, lore, sprite, art, hint };
}

export function progressOf(data = {}) {
  const groups = [
    { id: 'fish', label: '鱼群', keys: FISH_ORDER },
    { id: 'boss', label: '海兽', keys: BOSS_ORDER, bucket: 'bosses' },
    { id: 'weapons', label: '武器', keys: WEAPON_ORDER },
    { id: 'passives', label: '被动', keys: PASSIVE_ORDER, bucket: 'weapons' },
    { id: 'evolutions', label: '进化', keys: EVOLUTIONS.map((e) => e.name) },
    { id: 'items', label: '道具', keys: ITEM_ORDER },
    { id: 'maps', label: '海图', keys: MAP_ORDER },
  ];
  const out = {};
  let gotAll = 0, totalAll = 0;
  for (const g of groups) {
    const bucket = data[g.bucket || g.id] || {};
    const got = g.keys.filter((k) => (bucket[k] | 0) > 0).length;
    out[g.id] = { label: g.label, got, total: g.keys.length };
    gotAll += got;
    totalAll += g.keys.length;
  }
  out.total = { got: gotAll, total: totalAll, pct: totalAll ? gotAll / totalAll : 0 };
  return out;
}



export const P18_NEW_TAG_VERSION = '0.5.0';
export const P18_NEW = {
  weapons: ['cleaver', 'tether', 'ricochet', 'trawl', 'depthcharge', 'whaleoil', 'frostlance', 'tidestele'],
  evolutions: ['深渊拖网', '连环震爆', '燃海鲸油', '猎首重弩', '迎潮猎雷', '引潮鲸歌', '回澜斩', '绞海双索', '裂潮轮刃', '灯海长明', '冰河贯潮', '双碑镇海'],
  items: ['tar', 'bell', 'grapple', 'moor', 'bloodpact', 'shipwright', 'painter', 'moonmirror'],
  enemies: ['rammer', 'siphon', 'herald'],
  contracts: ['heavyTide', 'calmSea', 'sacrifice'],
  modes: ['boss_rush', 'daily_tide'],
  events: ['tideBell', 'wreckCache', 'fogLamp'],
};
export const P18_EVENT_KINDS = P18_NEW.events.slice();

export function p18BadgeActive() {
  return String((CONFIG.telemetry || {}).version || '') === P18_NEW_TAG_VERSION;
}

export function isP18NewWeapon(id) {
  return P18_NEW.weapons.includes(id);
}

export function isP18NewEvolution(name) {
  return P18_NEW.evolutions.includes(name);
}

export function p18CardIsNew(ch) {
  if (!ch) return false;
  if (ch.evolve) {
    if (ch.id && /branch/i.test(ch.id)) return true;
    const title = String(ch.title || '');
    if (P18_NEW.evolutions.some((n) => title.includes(n))) return true;
    return ['trawl', 'depthcharge', 'whaleoil'].includes(ch.kind) && /trawl|depthcharge|whaleoil/i.test(String(ch.id || ''))
      ? true : false;
  }
  return P18_NEW.weapons.includes(ch.kind || ch.id);
}



export const P18_CATALOG = [
  { group: 'weapons', id: 'trawl', name: '拖网', role: '武器', rule: '沿航迹拖网兜鱼', time: '首个升级面板起可出（新档前三局优先出现）' },
  { group: 'weapons', id: 'depthcharge', name: '深水炸弹', role: '武器', rule: '船头远投定点爆', time: '首个升级面板起可出（新档前三局优先出现）' },
  { group: 'weapons', id: 'whaleoil', name: '鲸油喷筒', role: '武器', rule: '喷油减速待火点燃', time: '首个升级面板起可出（新档前三局优先出现）' },
  { group: 'weapons', id: 'cleaver', name: '斩浪斧', role: '武器', rule: '横扫船头前方敌人，冲刺后追加一次回斩', time: '首个升级面板起可出（新档前三局优先出现）' },
  { group: 'weapons', id: 'tether', name: '缚潮索', role: '武器', rule: '系留拖拽，拖鱼撞群', time: '首个升级面板起可出（新档前三局优先出现）' },
  { group: 'weapons', id: 'ricochet', name: '回潮刃', role: '武器', rule: '弹射烙印，死亡连锁', time: '首个升级面板起可出（新档前三局优先出现）' },
  { group: 'weapons', id: 'frostlance', name: '霜铳', role: '武器', rule: '船头直线贯穿，挂霜碎冰', time: '首个升级面板起可出（新构筑方向可遇）' },
  { group: 'weapons', id: 'tidestele', name: '镇潮碑', role: '武器', rule: '在船头砸下镇潮碑：范围内敌人减速，碑碎时短暂冻结', time: '首个升级面板起可出（新构筑方向可遇）' },
  { group: 'evolutions', id: '深渊拖网', name: '深渊拖网', role: '进化', rule: '网更宽兜鱼收心', time: '约 1:00–1:30（拖网 Lv2 + 潮汐共鸣 Lv1）' },
  { group: 'evolutions', id: '连环震爆', name: '连环震爆', role: '进化', rule: '双弹齐投范围更大', time: '约 1:00–1:30（深水炸弹 Lv2 + 破浪龙骨 Lv1）' },
  { group: 'evolutions', id: '燃海鲸油', name: '燃海鲸油', role: '进化', rule: '喷更远一次两滩', time: '约 1:00–1:30（鲸油喷筒 Lv2 + 渔网 Lv1）' },
  { group: 'evolutions', id: '猎首重弩', name: '猎首重弩', role: '分支进化', rule: '单发重弩锁头钉住', time: '约 1:00–1:40（船首弩 Lv2 + 破浪龙骨 Lv1 二选一）' },
  { group: 'evolutions', id: '迎潮猎雷', name: '迎潮猎雷', role: '分支进化', rule: '抛雷近炸湿身拖慢', time: '约 1:00–1:40（水雷 Lv2 + 潮汐共鸣 Lv1 二选一）' },
  { group: 'evolutions', id: '引潮鲸歌', name: '引潮鲸歌', role: '分支进化', rule: '内吸聚鱼不推不灭', time: '约 1:00–1:40（鲸歌 Lv2 + 群游本能 Lv1 二选一）' },
  { group: 'evolutions', id: '回澜斩', name: '回澜斩', role: '进化', rule: '满势环斩，回澜成波', time: '约 1:00–1:30（斩浪斧 Lv2 + 撞角 Lv1）' },
  { group: 'evolutions', id: '绞海双索', name: '绞海双索', role: '进化', rule: '双索绕船绞拽撞碎', time: '约 1:00–1:30（缚潮索 Lv2 + 潮汐共鸣 Lv1）' },
  { group: 'evolutions', id: '裂潮轮刃', name: '裂潮轮刃', role: '进化', rule: '双刃回旋，潮爆燃油', time: '约 1:00–1:30（回潮刃 Lv2 + 余烬引线 Lv1）' },
  { group: 'evolutions', id: '灯海长明', name: '灯海长明', role: '进化', rule: '灯域更大，灼烧更重', time: '约 1:00–1:30（照明灯笼 Lv2 + 渔网 Lv1）' },
  { group: 'evolutions', id: '冰河贯潮', name: '冰河贯潮', role: '进化', rule: '贯穿整列并炸碎冰圈', time: '约 1:00–1:30（霜铳 Lv2 + 罗盘 Lv1）' },
  { group: 'evolutions', id: '双碑镇海', name: '双碑镇海', role: '进化', rule: '双碑并落，碎碑冻结', time: '约 1:00–1:30（镇潮碑 Lv2 + 潮汐共鸣 Lv1）' },
  { group: 'items', id: 'tar', name: '焦油罐', role: '道具', rule: '铺焦油遇火成海', time: '0:13 起道具波（每 13 秒一波，首次 30 分钟内可遇）' },
  { group: 'items', id: 'bell', name: '声饵铃', role: '道具', rule: '抛饵聚鱼结束震湿', time: '0:13 起道具波（每 13 秒一波，首次 30 分钟内可遇）' },
  { group: 'items', id: 'grapple', name: '拖钩索', role: '道具', rule: '钩船头前方鱼定身', time: '0:13 起道具波（每 13 秒一波，首次 30 分钟内可遇）' },
  { group: 'items', id: 'moor', name: '定海锚', role: '道具', rule: '停船聚鱼收锚震开', time: '0:13 起道具波（每 13 秒一波，首次 30 分钟内可遇）' },
  { group: 'items', id: 'bloodpact', name: '赤潮血契', role: '道具', rule: '以血换十秒狂潮', time: '0:13 起道具波（每 13 秒一波，可遇）' },
  { group: 'items', id: 'shipwright', name: '船匠铃', role: '道具', rule: '修船并立刻刷新船规', time: '0:13 起道具波（每 13 秒一波，可遇）' },
  { group: 'items', id: 'painter', name: '拾荒秤', role: '道具', rule: '把未拾遗物折成遗物币', time: '0:13 起道具波（每 13 秒一波，可遇）' },
  { group: 'items', id: 'moonmirror', name: '月镜灯', role: '道具', rule: '双人分浪：队友同享回复与护盾', time: '0:13 起道具波（每 13 秒一波，可遇）' },
  { group: 'enemies', id: 'rammer', name: '裂礁鱼', role: '敌人', rule: '直线冲撞撞礁僵直', time: '1:30 加压阶段起混入鱼群' },
  { group: 'enemies', id: 'siphon', name: '潮喷贝', role: '敌人', rule: '落点逆流拖慢外推', time: '0:40 起浪阶段起混入鱼群' },
  { group: 'enemies', id: 'herald', name: '鸣潮鱼', role: '敌人', rule: '为鱼群清状态回血', time: '0:40 起浪阶段起混入鱼群' },
  { group: 'contracts', id: 'heavyTide', name: '重潮契约', role: '契约', rule: '强敌换遗物卡质', time: '0:55 出现（单局 80% 概率，可拒绝）', condition: '单局 0:55 出现契约卡，接受或拒绝都算已遇' },
  { group: 'contracts', id: 'calmSea', name: '静海契约', role: '契约', rule: '封炮撑久换遗物', time: '1:10 出现（单局 80% 概率，可拒绝）', condition: '单局 1:10 出现契约卡，接受或拒绝都算已遇' },
  { group: 'contracts', id: 'sacrifice', name: '献祭契约', role: '契约', rule: '船体换舷炮进化', time: '0:35 出现（单局 80% 概率，可拒绝）', condition: '单局 0:35 出现契约卡（需舷炮未进化），接受或拒绝都算已遇' },
  { group: 'modes', id: 'boss_rush', name: '海王试炼', role: '模式', rule: '五王连战·斩后三选一强化·本地评级', time: '主菜单一级入口卡片 1 次点击直达', condition: '默认开放 · 失败可「再战一轮」' },
  { group: 'modes', id: 'daily_tide', name: '每日潮汐', role: '模式', rule: '每日同种子竞速', time: '主菜单一级入口卡片 1 次点击直达', condition: '默认开放；每日 0 点刷新种子' },
  { group: 'endgame', id: 'abyss', name: '深渊续行', role: '终局', rule: '结算页下潜九十秒', time: '任意局结算页点「深渊续行」进入', condition: '任意局结算页主动下潜（船体上限 -25%）' },
  { group: 'endgame', id: 'eye', name: '海眼', role: '终局', rule: '海眼再战海域头目', time: '通关深渊续行后解锁', condition: '通关深渊续行后，结算页出现「海眼挑战」' },
];
