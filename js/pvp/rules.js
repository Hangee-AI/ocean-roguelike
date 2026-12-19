

import { CONFIG } from '../config.js';
import { TICK_RATE, SNAPSHOT_RATE } from '../net/protocol.js';


export const WINNER_TEAM = -2;

export const PVP_RULES = Object.freeze({
  duration: 240,                                     
  buildEnd: 150,                                     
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
    to: 300,                                         
    time: 90,                                        
    offset: CONFIG.race.stormOffset,
    dps: CONFIG.race.stormDps,
    pull: 26,                                        
  },
  
  xp: {
    first: 6,
    step: 7,
    maxLevel: 12,
  },
  
  revive: {
    pickupR: 45,
    maxCharges: 1,
    respawnHp: 0.45,
    respawnDelay: 2,
    invuln: 2,
    spawnAt: [25, 70, 115, 160, 205],
    cap: 1,
  },
  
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
    chase: 190,                                       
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


export function stormAt(time, rules = PVP_RULES, center = null) {
  const c = center || { x: rules.arena.width / 2, y: rules.arena.height / 2 };
  if (time < rules.buildEnd) {
    return { x: c.x, y: c.y, r: rules.storm.from, active: false };
  }
  const k = Math.min(1, (time - rules.buildEnd) / rules.storm.time);
  
  const smooth = k * k * (3 - 2 * k);
  const r = rules.storm.from + (rules.storm.to - rules.storm.from) * smooth;
  return { x: c.x, y: c.y, r, active: true };
}

export function resolveWinner(ships, time, rules = PVP_RULES, mode = 'pvp') {
  const alive = ships.map((s) => s.alive && s.hp > 0);
  if (mode === 'coop') {
    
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
