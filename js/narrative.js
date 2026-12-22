// P24-19 叙事 2.0：五图开场 / 五 Boss 入场 / 12 张局内故事卡 / 32 条船长手记。
// 全部为原创中文文本；不依赖外部资源，不阻塞 3 分钟节奏（字幕式淡入淡出，点击可跳过）。

export const OPENINGS = {
  lagoon: {
    title: '引子 · 环礁合拢',
    lines: [
      '退潮把礁湖的缺口收到只剩一线，珊瑚在水下慢慢转向你。',
      '老渔民把那截活珊瑚塞进你手里：趁缺口还在，进去，采一株回来。',
    ],
  },
  strait: {
    title: '引子 · 冷流改道',
    lines: [
      '冰裂海峡的浮冰一夜合拢，峡口传来冰层相互挤压的闷响。',
      '有人在冰缝下留了一盏灯，灯还亮着，像在等一条船来撞开这条路。',
    ],
  },
  abyss: {
    title: '引子 · 浑水船队',
    lines: [
      '沉船墓场的海水浑得看不见船底，断板之间卡着许多没有靠岸的船。',
      '它们不是沉在这里的。墓场中央，有什么东西正一寸寸拖动残骸。',
    ],
  },
  vortex: {
    title: '引子 · 沟底呼吸',
    lines: [
      '断崖一圈圈沉向沟底，吸力从深处醒来，落石在沟缘滚下去。',
      '上一条船就是被这里的吸力留下的。沟底有规律的呼吸声，等你把最后一张图送下去。',
    ],
  },
  isles: {
    title: '引子 · 回到烧过的岸',
    lines: [
      '航线绕回原点，渔村烧了一夜：高脚屋塌进浅滩，渔网挂着火星。',
      '火光里站着焚村海妖——那是这条航线上所有没能回来的人，留下的火。',
    ],
  },
};

export const BOSS_ENTRIES = {
  reef: { title: '巨兽 · 珊瑚礁母', lines: ['整片环礁活了过来。它要把最后一个缺口也封死。'] },
  ice: { title: '巨兽 · 冰海巨鲸', lines: ['浮冰下的旧神醒了，它守着最后一块不化的冰——冰下还有一支没走的船队。'] },
  village: { title: '巨兽 · 焚村海妖', lines: ['火从屋脊上抬起头，海妖在灰里看着你：烧过的岸，不认归人。'] },
  graveyard: { title: '巨兽 · 缝骸巨怪', lines: ['无数残骸被同一副骨架缝在一起，从浑水里坐了起来。'] },
  trench: { title: '巨兽 · 裂谷之喉', lines: ['沟底的呼吸停了。它张开嘴，整条裂谷都在往下沉。'] },
};

// 每图 2 张专属故事卡 + 2 张通用卡（共 12 张）；at 为局内秒数，字幕停留约 6 秒，不冻结操作。
export const STORY_CARDS = [
  { id: 'sc_lagoon_1', style: 'lagoon', at: 18, title: '灯下 · 退潮线', lines: ['水位退下去，礁盘露出半圈干白的珊瑚骨架；你听见缺口里有东西在磨牙。'] },
  { id: 'sc_lagoon_2', style: 'lagoon', at: 92, title: '灯下 · 缺口', lines: ['缺口边的水开始倒流。老渔民说过：等它合拢，就别回头。'] },
  { id: 'sc_strait_1', style: 'strait', at: 18, title: '灯下 · 冰下灯', lines: ['浮冰下面透出一点暖光，像是有人把灯挂在船骸上，已经挂了很久。'] },
  { id: 'sc_strait_2', style: 'strait', at: 92, title: '灯下 · 冻裂声', lines: ['冰层在远处连续炸开，每一声都像有人在敲船舷，催你走快一点。'] },
  { id: 'sc_abyss_1', style: 'abyss', at: 18, title: '灯下 · 浑水', lines: ['浑水吞掉灯影。断板后面有旧船的编号，字迹被水泡得发白。'] },
  { id: 'sc_abyss_2', style: 'abyss', at: 92, title: '灯下 · 拖拽声', lines: ['残骸又被拖走了一截。你手里的灯照过去，只照到一串刚翻起来的泥。'] },
  { id: 'sc_vortex_1', style: 'vortex', at: 18, title: '灯下 · 吸力', lines: ['船身轻轻偏了一下，像被什么含住；落石从断崖滚下，很久才听见回声。'] },
  { id: 'sc_vortex_2', style: 'vortex', at: 92, title: '灯下 · 呼吸', lines: ['沟底的呼吸又慢了一拍。你不敢去数它下一次吸气还要多久。'] },
  { id: 'sc_isles_1', style: 'isles', at: 18, title: '灯下 · 烧过的岸', lines: ['火停在岸线上，高脚屋的影子歪在水里；有人在灰里喊了一条船的名字。'] },
  { id: 'sc_isles_2', style: 'isles', at: 92, title: '灯下 · 渔火', lines: ['渔火一点一点连成线，像有人在岸上替你留了一条回家的路。'] },
  { id: 'sc_any_1', style: '*', at: 52, title: '灯下 · 潮声', lines: ['潮声低下去时，海面会空出一小段安静；老水手说，那是海在换气。'] },
  { id: 'sc_any_2', style: '*', at: 132, title: '灯下 · 最后三分钟', lines: ['灯油剩得不多，风却停了。远处有光在追着你走——那是终局在靠近。'] },
];

export function storyCardsFor(style) {
  return STORY_CARDS.filter((c) => c.style === style || c.style === '*');
}

// 32 条手记；unlock 记录在存档 notes 桶，未解锁在图鉴以“？？？”呈现。
export const JOURNAL = [
  // 起航 5
  { id: 'open_lagoon', cat: '起航', title: '环礁的缺口', text: '退潮后的礁湖只留一个缺口，进口与出口是同一道缝。', unlock: '五图中首次驶入珊瑚礁湖。' },
  { id: 'open_strait', cat: '起航', title: '冰下的灯', text: '冰裂海峡的灯不是给人看的，是留给撞冰开路的船。', unlock: '五图中首次驶入冰裂海峡。' },
  { id: 'open_abyss', cat: '起航', title: '未靠岸的船', text: '沉船墓场里被缝住的残骸，都在等一条替它们靠岸的船。', unlock: '五图中首次驶入沉船墓场。' },
  { id: 'open_vortex', cat: '起航', title: '沟底的呼吸', text: '深渊裂谷的吸力有节律，像一头睡着的兽在换气。', unlock: '五图中首次驶入深渊裂谷。' },
  { id: 'open_isles', cat: '起航', title: '烧过的岸', text: '渔村烧了一夜，灯却还亮着；有人在等船，也有人在等一个了结。', unlock: '五图中首次驶入渔村浅滩。' },
  // 巨兽 5
  { id: 'boss_reef', cat: '巨兽', title: '珊瑚礁母', text: '礁母力竭时礁壳会松开一道缝，核心就在缝里。', unlock: '在珊瑚礁湖见到珊瑚礁母。' },
  { id: 'boss_ice', cat: '巨兽', title: '冰海巨鲸', text: '浮冰是巨鲸的甲，也是船的掩体；诱它撞冰，它才会僵直。', unlock: '在冰裂海峡见到冰海巨鲸。' },
  { id: 'boss_village', cat: '巨兽', title: '焚村海妖', text: '海妖的火顺着屋脊走，烧鱼也烧船；别贴着燃屋绕圈。', unlock: '在渔村浅滩见到焚村海妖。' },
  { id: 'boss_graveyard', cat: '巨兽', title: '缝骸巨怪', text: '缝骸巨怪把残骸当甲；打碎它的甲，比打本体更快。', unlock: '在沉船墓场见到缝骸巨怪。' },
  { id: 'boss_trench', cat: '巨兽', title: '裂谷之喉', text: '裂谷之喉的每次吸气都先给预警；见暗影就横移。', unlock: '在深渊裂谷见到裂谷之喉。' },
  // 归航 5
  { id: 'win_lagoon', cat: '归航', title: '带着活珊瑚出海', text: '礁湖重新合拢时，活珊瑚还在你舱里发着微光。', unlock: '通关珊瑚礁湖。' },
  { id: 'win_strait', cat: '归航', title: '留给下一艘船的灯', text: '碎冰在你身后冻合，那盏灯留给了后来的人。', unlock: '通关冰裂海峡。' },
  { id: 'win_abyss', cat: '归航', title: '最后一枚船钉', text: '墓场重新沉底，你带走了最后一枚船钉。', unlock: '通关沉船墓场。' },
  { id: 'win_vortex', cat: '归航', title: '有光的海面', text: '裂谷之喉合上，你从沟缘爬回了有光的地方。', unlock: '通关深渊裂谷。' },
  { id: 'win_isles', cat: '归航', title: '新火', text: '你把五张图拼成一张海图，点起新火，把航图钉回酒馆的墙。', unlock: '通关渔村浅滩。' },
  // 灯下 10（事件链 2 + 航行 8）
  { id: 'ev_lantern', cat: '灯下', title: '灯船遗队', text: '雾里传来第二声灯号时，别熄灯——灯队认灯，不认人。', unlock: '完成「灯船遗队」三连事件链。' },
  { id: 'ev_whale', cat: '灯下', title: '鲸落', text: '鲸歌沉下去的地方，海面会浮起一层银亮的油光。', unlock: '完成「鲸落」三连事件链。' },
  { id: 'field_15', cat: '灯下', title: '第一波潮', text: '开局十五秒，鱼群还很散；先把主武器立起来，别急着贪事件。', unlock: '单局坚持 15 秒。' },
  { id: 'field_35', cat: '灯下', title: '起浪', text: '四十秒后海况起浪，鱼群会结队压上来；留一手控场。', unlock: '单局坚持 35 秒。' },
  { id: 'field_55', cat: '灯下', title: '深海腐蚀', text: '五十五秒起船体开始持续受蚀，最低留 1 点；别把修理留到最后一刻。', unlock: '单局坚持 55 秒。' },
  { id: 'field_75', cat: '灯下', title: '加压', text: '九十秒后精英混入编队；先看词缀环，再决定远程还是穿甲。', unlock: '单局坚持 75 秒。' },
  { id: 'field_105', cat: '灯下', title: '神化之前', text: '一百三十秒海况神化；终局巨兽会在中后段上浮。', unlock: '单局坚持 105 秒。' },
  { id: 'field_kill_15', cat: '灯下', title: '十五尾', text: '十五尾只是热身；真正的构筑要等第一次进化成型。', unlock: '单局击杀 15 条鱼。' },
  { id: 'field_kill_45', cat: '灯下', title: '四十五尾', text: '鱼群密起来时，范围与穿透比单点伤害更值钱。', unlock: '单局击杀 45 条鱼。' },
  { id: 'field_kill_90', cat: '灯下', title: '九十尾', text: '打到九十尾，场上应该有两件以上成型武器和一条船规在转。', unlock: '单局击杀 90 条鱼。' },
  // 海图 7
  { id: 'map_reef', cat: '海图', title: '珊瑚挡弹', text: '珊瑚挡弹也喷孢子；别贴着珊瑚开火，孢子云起就驶离。', unlock: '在珊瑚礁湖累计航行。' },
  { id: 'map_ice', cat: '海图', title: '薄冰与冰盖', text: '薄冰撞两次碎，冰盖撞三次开道；裂纹出现后再补一下。', unlock: '在冰裂海峡累计航行。' },
  { id: 'map_grave', cat: '海图', title: '深浅两网', text: '残骸深捞多拿也会招怨气；想深捞先把船体垫高。', unlock: '在沉船墓场累计航行。' },
  { id: 'map_trench', cat: '海图', title: '向心吸力', text: '裂谷吸力把船往中心拖，落石会砸出临时碎石堆。', unlock: '在深渊裂谷累计航行。' },
  { id: 'map_village', cat: '海图', title: '火走屋脊', text: '渔屋点燃后火约四秒走完，火光会把怕火的鱼引成一圈。', unlock: '在渔村浅滩累计航行。' },
  { id: 'map_elite', cat: '海图', title: '词缀先看环', text: '精英词缀先给预警：令旗官、拖钩手、毒雾鳐、礁矛手、潮笼客各有反制。', unlock: '单局击杀一只新词缀精英。' },
  { id: 'map_chains', cat: '海图', title: '灯号与鲸歌', text: '局内前两个事件常是灯船与鲸落的起点；选择推进才续下一幕。', unlock: '单局触发任意事件链。' },
];

export const JOURNAL_IDS = JOURNAL.map((j) => j.id);
export const JOURNAL_BY_ID = Object.fromEntries(JOURNAL.map((j) => [j.id, j]));
