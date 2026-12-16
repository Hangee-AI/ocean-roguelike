// 船型熟练度（P18-B5）：5 船 × 5 级，只靠驾驶本船累积。
// 每一级给的是「涂装 / 构件 / 规则小改」，不做纯 +2% 数值。
// 默认 1 级 = 现有船型规则原样，老档（无熟练度字段）读到 0 经验即 1 级，不影响既有平衡。
export const MASTERY_MAX = 5;

// 经验门槛：累计经验达到 xp 即该级
const XP_LEVELS = [0, 100, 280, 520, 820];

export const SHIP_MASTERY = {
  sail: {
    name: '帆船',
    levels: [
      { name: '新水手', rewards: ['基础船型 · 顺浪追射'], },
      { name: '青帆', paint: '#5fb3a2', rewards: ['涂装「青帆」', '规则 · 顺浪追射不要求仍在浪上'], rule: 'hold' },
      { name: '双联舵', part: '双索艉舵', rewards: ['构件「双索艉舵」', '规则 · 顺浪追射连发两轮'], rule: 'follow2' },
      { name: '月白', paint: '#d7e3dc', part: '浪纹护舷', rewards: ['涂装「月白」', '规则 · 追射命中附加冻缓'], rule: 'slow' },
      { name: '鲸骨艏像', part: '鲸骨艏像', title: '驭浪者', rewards: ['构件「鲸骨艏像」', '称号「驭浪者」', '规则 · 追射命中震开鱼群'], rule: 'knock' },
    ],
  },
  ram: {
    name: '撞角船',
    levels: [
      { name: '新水手', rewards: ['基础船型 · 船首撞角'], },
      { name: '铁锈红', paint: '#bf7057', rewards: ['涂装「铁锈红」', '规则 · 撞角扇区扩大到 ±75°'], rule: 'cone' },
      { name: '双层撞角', part: '双层撞角', rewards: ['构件「双层撞角」', '规则 · 侧后方受撞不再增伤'], rule: 'noflank' },
      { name: '赤铜', paint: '#d49a58', rewards: ['涂装「赤铜」', '规则 · 撞角命中附加冻缓'], rule: 'chill' },
      { name: '破浪撞首', part: '破浪撞首', title: '碎浪者', rewards: ['构件「破浪撞首」', '称号「碎浪者」', '规则 · 撞角命中震开周围鱼'], rule: 'shock' },
    ],
  },
  lantern: {
    name: '灯船',
    levels: [
      { name: '新水手', rewards: ['基础船型 · 灯域庇护'], },
      { name: '暖黄', paint: '#e2bd76', rewards: ['涂装「暖黄」', '规则 · 灯域庇护额外弹开河豚'], rule: 'puffer' },
      { name: '引鱼灯罩', part: '引鱼灯罩', rewards: ['构件「引鱼灯罩」', '规则 · 灯域灼烧波及身旁一条鱼'], rule: 'chain' },
      { name: '霜白', paint: '#cbdcd7', rewards: ['涂装「霜白」', '规则 · 灯域庇护额外惊散追兵'], rule: 'fear' },
      { name: '长明灯芯', part: '长明灯芯', title: '引航者', rewards: ['构件「长明灯芯」', '称号「引航者」', '规则 · 危险鱼撞灯船伤害减半'], rule: 'guard' },
    ],
  },
  ship_icebreaker: {
    name: '破冰号',
    levels: [
      { name: '新水手', rewards: ['基础船型 · 破冰冲刺'], },
      { name: '冰蓝', paint: '#86bfdc', rewards: ['涂装「冰蓝」', '规则 · 冲刺撞鱼会连带撞开身旁一条'], rule: 'chain' },
      { name: '碎冰犁', part: '碎冰犁', rewards: ['构件「碎冰犁」', '规则 · 冲刺终点留下寒潮减速区'], rule: 'patch' },
      { name: '极光白', paint: '#d9ecec', part: '冰脊护板', rewards: ['涂装「极光白」', '构件「冰脊护板」'] },
      { name: '鲸骨破冰首', part: '鲸骨破冰首', title: '破冰者', rewards: ['构件「鲸骨破冰首」', '称号「破冰者」', '规则 · 一次冲刺撞到 2 条鱼返还半数冷却'], rule: 'refund' },
    ],
  },
  ship_fisher: {
    name: '渔火号',
    levels: [
      { name: '新水手', rewards: ['基础船型 · 渔火尾迹'], },
      { name: '炉火橙', paint: '#df9658', rewards: ['涂装「炉火橙」', '规则 · 渔火左右交替落下覆盖更宽'], rule: 'weave' },
      { name: '双炉', part: '双炉', rewards: ['构件「双炉」', '规则 · 渔火点燃身旁一条鱼'], rule: 'chain' },
      { name: '青烟', paint: '#98b2aa', rewards: ['涂装「青烟」', '规则 · 渔火拖尾留得更久'], rule: 'linger' },
      { name: '不灭炉心', part: '不灭炉心', title: '拖火者', rewards: ['构件「不灭炉心」', '称号「拖火者」', '规则 · 渔火击杀会在原地留下新火种'], rule: 'spawn' },
    ],
  },
};

export function shipMasteryDef(shipId) {
  return SHIP_MASTERY[shipId] || SHIP_MASTERY.sail;
}

export function masteryLevelForXp(shipId, xp) {
  const v = Math.max(0, Number(xp) || 0);
  let lv = 1;
  for (let i = 1; i < XP_LEVELS.length; i++) {
    if (v >= XP_LEVELS[i]) lv = i + 1;
  }
  return Math.max(1, Math.min(MASTERY_MAX, lv));
}

// 单船熟练度状态：等级 / 当前经验 / 下一级门槛与差多少 / 进度 / 升级给什么
export function masteryState(shipId, xp) {
  const def = shipMasteryDef(shipId);
  const curXp = Math.max(0, Math.floor(Number(xp) || 0));
  const level = masteryLevelForXp(shipId, curXp);
  const maxed = level >= MASTERY_MAX;
  const nextLevel = maxed ? 0 : level + 1;
  const nextXp = maxed ? XP_LEVELS[XP_LEVELS.length - 1] : XP_LEVELS[nextLevel - 1];
  const prevXp = XP_LEVELS[level - 1] || 0;
  const need = maxed ? 0 : Math.max(0, nextXp - curXp);
  const progress = maxed ? 1 : Math.max(0, Math.min(1, (curXp - prevXp) / Math.max(1, nextXp - prevXp)));
  const curDef = def.levels[level - 1] || def.levels[0];
  const nextDef = nextLevel ? def.levels[nextLevel - 1] : null;
  return {
    shipId, name: def.name, xp: curXp, level, maxed, nextLevel, nextXp, need, progress,
    curName: curDef.name, curRewards: curDef.rewards.slice(),
    nextName: nextDef ? nextDef.name : '', nextRewards: nextDef ? nextDef.rewards.slice() : [],
    nextRewardText: nextDef ? nextDef.rewards.join(' · ') : '已满级 · 构件齐全',
    paint: curDef.paint || null, part: curDef.part || null, title: curDef.title || '',
  };
}

// 一局结束按「驾驶这艘船的成果」结算熟练度经验；不区分输赢都能涨，撤离/击杀/BOSS 额外多。
export function runMasteryXp(run = {}) {
  const t = Math.max(0, Math.min(180, Number(run.time) || 0));
  const kills = Math.max(0, run.kills | 0);
  const base = 30 + t / 3 + Math.min(160, kills * 0.2);
  const win = run.win ? 50 : 0;
  const boss = (run.bossKills | 0) > 0 ? 25 : 0;
  const evo = Math.min(3, run.evolutions | 0) * 8;
  const raw = base + win + boss + evo;
  const mul = Number(run.masteryMul) || 1;
  return Math.max(1, Math.round(raw * mul));
}

// 把当前等级的外观/规则写进局内船对象；level<=1 保持原样（零回退）。
export function applyShipMastery(player, shipId, level) {
  if (!player || !player.ship) return;
  const s = player.ship;
  const lv = Math.max(1, Math.min(MASTERY_MAX, level | 0));
  const def = shipMasteryDef(shipId);
  const cfg = def.levels[lv - 1] || {};
  s.masteryLevel = lv;
  s.masteryFlags = {};
  s.masteryPaint = null;
  s.masteryPart = '';
  s.masteryTitle = '';
  // 累积整条线已解锁的涂装/构件/称号（当前等级之前全部生效）
  let paint = null;
  let part = '';
  let title = '';
  for (let i = 0; i < lv; i++) {
    const d = def.levels[i] || {};
    if (d.paint) paint = d.paint;
    if (d.part) part = d.part;
    if (d.title) title = d.title;
    if (d.rule) s.masteryFlags[d.rule] = true;
  }
  s.masteryPaint = paint;
  s.masteryPart = part;
  s.masteryTitle = title;
  if (lv <= 1) return;
  const flags = s.masteryFlags;
  const rc = s.ruleCfg || (s.ruleCfg = {});
  if (shipId === 'sail') {
    if (flags.follow2) rc.followCount = 2;
    if (flags.slow) rc.followSlow = 0.8;
    if (flags.knock) rc.followKnock = 34;
  } else if (shipId === 'ram') {
    if (flags.cone) rc.coneCos = 0.26;
    if (flags.noflank) rc.flankMul = 1;
    if (flags.shock) rc.ramShock = 96;
  } else if (shipId === 'lantern') {
    if (flags.puffer) {
      rc.danger = (rc.danger || ['puffer', 'eel', 'angler']).filter((k) => k !== 'puffer');
    }
    if (flags.fear) rc.repulseScare = 1.6;
    if (flags.guard) rc.dangerMul = 0.5;
  } else if (shipId === 'ship_icebreaker') {
    if (flags.chain) rc.chainPush = 54;
    if (flags.patch) rc.patchRadius = 52;
    if (flags.slide) rc.patchSlide = true;
    if (flags.refund) rc.refundHits = 2;
  } else if (shipId === 'ship_fisher') {
    if (flags.weave) rc.weave = 18;
    if (flags.chain) rc.chain = 1;
    if (flags.linger) rc.lifeBonus = 0.9;
    if (flags.spawn) rc.spawnOnKill = true;
  }
}

export function masteryMaxLevel() { return MASTERY_MAX; }
export function masteryXpLevels() { return XP_LEVELS.slice(); }
