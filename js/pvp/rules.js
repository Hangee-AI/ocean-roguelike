// PvP 规则（§9.3 建设-决战）：数值全部从 js/config.js 读取，与单人模式共用同一张表。
// 单独建这个文件，是为了让服务端模拟器、开发页、主线模式插件共用同一套规则。
import { CONFIG } from '../config.js';
import { TICK_RATE, SNAPSHOT_RATE } from '../net/protocol.js';

// 合作局团队胜利的 winner 取值（-1 仍表示平局/失败）
export const WINNER_TEAM = -2;

export const PVP_RULES = Object.freeze({
  duration: 240,                                     // 4:00（建设 2:30 + 决战 1:30）
  buildEnd: 150,                                     // 2:30 建设期结束
  tickRate: TICK_RATE,
  snapshotRate: SNAPSHOT_RATE,
  arena: {
    width: CONFIG.world.width,
    height: CONFIG.world.height,
    margin: 140,
  },
  spawns: [
    { x: CONFIG.world.width * 0.26, y: CONFIG.world.height * 0.5 },
    { x: CONFIG.world.width * 0.74, y: CONFIG.world.height * 0.5 },
  ],
  ship: {
    hp: CONFIG.ship.hp,
    maxSpeed: CONFIG.ship.maxSpeed,
    accel: CONFIG.ship.accel,
    drag: CONFIG.ship.drag,
    radius: CONFIG.ship.radius,
    turnRate: CONFIG.ship.turnRate,
  },
  storm: {
    from: CONFIG.race.stormFrom,
    to: 300,                                         // 决赛圈约 300px
    time: 90,                                        // 决战期 1:30 内收完
    offset: CONFIG.race.stormOffset,
    dps: CONFIG.race.stormDps,
    pull: 26,                                        // 决战期向心浪推（逼贴身）
  },
  // 竞技场 2.0：经验/等级
  xp: {
    first: 6,
    step: 7,
    maxLevel: 12,
  },
  // 竞技场 2.0：复活点
  revive: {
    pickupR: 45,
    maxCharges: 1,
    respawnHp: 0.45,
    respawnDelay: 2,
    invuln: 2,
    spawnAt: [25, 70, 115, 160, 205],
    cap: 1,
  },
  // 竞技场 2.0：BOSS（阶段 5 启用）
  boss: {
    at: 150,
    hp: 900,
    hpPerPlayer: 300,
    contactDamage: 8,
    attackCd: 3.2,
  },
  fish: {
    count: 48,
    hp: CONFIG.fish.hp,
    radius: CONFIG.fish.radius,
    speed: 78,
    chase: 190,                                       // 追击半径
    contactDamage: CONFIG.fish.touchDamage,
    contactCooldown: CONFIG.fish.touchCooldown,
    respawn: 1.4,
  },
  combat: {
    range: 560,
    fireInterval: 0.85,
    bulletSpeed: 560,
    bulletLife: 0.95,
    bulletRadius: 7,
    playerDamage: 9,
    fishDamage: CONFIG.fish.hp * 0.8,
    splash: 26,
  },
  score: {
    fish: 1,
    playerSink: 10,
  },
  // §9.3 决战期双方 30% 翻盘率来自走位：撞船伤害 + 弹道被船体阻挡后靠机动
  collideDamage: 6,
});

export function phaseAt(time, rules = PVP_RULES) {
  if (time >= rules.duration) return 'ended';
  if (time >= rules.buildEnd) return 'battle';
  return 'build';
}

export function phaseLabel(phase) {
  if (phase === 'build') return '建设期';
  if (phase === 'battle') return '决战期';
  if (phase === 'ended') return '已结束';
  return '准备中';
}

export function easeOutCubic(t) {
  const k = Math.max(0, Math.min(1, t));
  return 1 - (1 - k) ** 3;
}

// 风暴缩圈：建设期为“预告圈”（active=false），决战期从 from 收到 to
export function stormAt(time, rules = PVP_RULES, center = null) {
  const c = center || { x: rules.arena.width / 2, y: rules.arena.height / 2 };
  if (time < rules.buildEnd) {
    return { x: c.x, y: c.y, r: rules.storm.from, active: false };
  }
  const k = Math.min(1, (time - rules.buildEnd) / rules.storm.time);
  // 前段留大图、最后 30 秒快速收拢：smoothstep 而不是 easeOut
  const smooth = k * k * (3 - 2 * k);
  const r = rules.storm.from + (rules.storm.to - rules.storm.from) * smooth;
  return { x: c.x, y: c.y, r, active: true };
}

export function resolveWinner(ships, time, rules = PVP_RULES, mode = 'pvp') {
  const alive = ships.map((s) => s.alive && s.hp > 0);
  if (mode === 'coop') {
    // 合作局：只要还有人活着撑到终局即团队胜利；全员沉没则失败
    if (!alive.some(Boolean)) return -1;
    if (time < rules.duration) return -1;
    return WINNER_TEAM;
  }
  const aAlive = alive[0];
  const bAlive = alive[1];
  if (!aAlive && !bAlive) return -1;
  if (!aAlive) return 1;
  if (!bAlive) return 0;
  if (time < rules.duration) return -1;
  if (ships[0].score === ships[1].score) {
    if (ships[0].hp === ships[1].hp) return -1;
    return ships[0].hp > ships[1].hp ? 0 : 1;
  }
  return ships[0].score > ships[1].score ? 0 : 1;
}
