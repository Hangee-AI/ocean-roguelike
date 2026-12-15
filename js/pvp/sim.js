// PvP 1v1 主机权威模拟（§9.3 建设-决战）
// 固定 30Hz 步进；主机本地运行，客机只上报输入、接收快照。地图种子双方一致。
// 本模拟器刻意保持无渲染依赖，服务端测试也可直接引用。
import { PVP_RULES, WINNER_TEAM, phaseAt, stormAt, resolveWinner } from './rules.js';
import { mulberry32, hashSeed } from '../rng.js';
import { normalizeDir } from '../net/protocol.js';
import { CONFIG } from '../config.js';
import { statusSystem } from '../statuses.js';
import { createArsenal } from './arsenal.js';
import { rollChoices, rerollCard, applyPick, xpForLevel, WEAPON_IDS, PASSIVE_IDS } from './build.js';
import { ArenaBoss } from './boss-arena.js';

const TAU = Math.PI * 2;
const PASSIVE_SET = new Set((CONFIG.buildFocus && CONFIG.buildFocus.passives) || []);
const ARENA_WEAPONS = new Set(WEAPON_IDS);
const ARENA_PASSIVES = new Set(PASSIVE_IDS);

// 构筑遥测：只做上报/显示，不参与任何伤害、命中和胜负判定
export function cloneBuild(b) {
  if (!b || typeof b !== 'object') return null;
  const weapons = {};
  const passives = {};
  for (const [id, lv] of Object.entries(b.weapons || {})) {
    const n = Math.round(Number(lv));
    if (n > 0 && ARENA_WEAPONS.has(id) && !PASSIVE_SET.has(id)) weapons[id] = n;
  }
  for (const [id, lv] of Object.entries(b.passives || {})) {
    const n = Math.round(Number(lv));
    if (n > 0 && ARENA_PASSIVES.has(id)) passives[id] = n;
  }
  const evolved = Array.isArray(b.evolved) ? b.evolved.filter((s) => typeof s === 'string') : [];
  return {
    level: Math.max(1, Math.round(Number(b.level) || 1)),
    weapons,
    passives,
    evolved,
  };
}

// 本地/无主构筑时的真实起步套件：沿用 config 的船型 kit，不额外编造等级
export function defaultBuild(seat) {
  const ships = (CONFIG.ships && CONFIG.ships.length) ? CONFIG.ships : [{ kit: {} }];
  const ship = ships[seat % ships.length] || ships[0];
  const weapons = { broadside: 1 };
  const passives = {};
  for (const [id, lv] of Object.entries(ship.kit || {})) {
    const n = Math.round(Number(lv));
    if (n <= 0) continue;
    if (ARENA_PASSIVES.has(id)) passives[id] = n;
    else if (ARENA_WEAPONS.has(id)) weapons[id] = Math.max(weapons[id] || 0, n);
  }
  return { level: 1, weapons, passives, evolved: [] };
}
const FISH_KINDS = {
  common: { hpMul: 1, radiusMul: 1, speedMul: 1, score: 1, color: 0 },
  swift: { hpMul: 0.6, radiusMul: 0.76, speedMul: 1.55, score: 1, color: 1 },
  armored: { hpMul: 2.6, radiusMul: 1.5, speedMul: 0.7, score: 2, color: 2 },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;

function angleDelta(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export class PvpSim {
  constructor({ seed = 'pvp', rules = PVP_RULES, names = ['P1', 'P2'], mode = 'pvp', builds = null, obstacles = null } = {}) {
    this.rules = rules;
    this.obstacles = Array.isArray(obstacles)
      ? obstacles.filter((o) => o && Number.isFinite(o.x) && Number.isFinite(o.y) && Number(o.r) > 0)
      : [];
    this.seed = String(seed);
    this.names = names;
    this.mode = mode === 'coop' ? 'coop' : 'pvp';
    this.coop = this.mode === 'coop';
    this.rand = mulberry32(hashSeed(this.seed + '::pvp'));

    this.time = 0;
    this.tick = 0;
    this.phase = 'build';
    this.ended = false;
    this.winner = -1;

    this.ships = rules.spawns.map((p, i) => ({
      id: i,
      name: names[i] || `P${i + 1}`,
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
      a: i === 0 ? 0 : Math.PI,
      hp: rules.ship.hp,
      maxHp: rules.ship.hp,
      baseMaxHp: rules.ship.hp,
      radius: rules.ship.radius,
      speedBonus: 0,
      slowT: 0,
      score: 0,
      fishKills: 0,
      alive: true,
      invuln: 0,
      revive: 0,
      respawnAt: 0,
      xp: 0,
      lvl: 1,
      xpNext: xpForLevel(1),
      pending: 0,
      choices: [],
      fireCd: 0.25 + i * 0.12,
      contactCd: 0,
      ramCd: 0,
      _weaponDead: false,
      _lastHitBy: -1,
      build: cloneBuild(builds && builds[i]) || defaultBuild(i),
    }));
    this.inputs = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
    this.nextChoiceId = 0;
    this.arsenals = this.ships.map((s) => createArsenal(this, s));

    // 同一局同一种子 → 同一个风暴中心（不偏向任何一方）
    const ang = this.rand() * TAU;
    const off = this.rand() * rules.storm.offset;
    this.stormCenter = {
      x: rules.arena.width / 2 + Math.cos(ang) * off,
      y: rules.arena.height / 2 + Math.sin(ang) * off,
    };
    this.storm = stormAt(0, rules, this.stormCenter);

    this.bullets = [];
    this.nextBulletId = 1;
    this.fish = [];
    this.nextFishId = 1;
    this.respawnQueue = [];
    this.events = [];
    this.pickups = [];
    this.nextPickupId = 1;
    this._pickupIdx = 0;
    this.boss = null;
    this.bossSpawned = false;

    for (let i = 0; i < rules.fish.count; i++) this._spawnFish();
  }

  // 输入由 session 每帧写入：{x,y} 已归一化
  setInput(index, dir) {
    if (index !== 0 && index !== 1) return;
    this.inputs[index] = normalizeDir(dir);
  }

  // 构筑遥测由会话侧写入：只影响快照字段，不参与伤害/命中/胜负
  setBuild(index, build) {
    if (index !== 0 && index !== 1) return;
    const ship = this.ships[index];
    if (ship) ship.build = cloneBuild(build) || defaultBuild(index);
  }

  step() {
    if (this.ended) return;
    const rules = this.rules;
    const dt = 1 / rules.tickRate;
    this.tick++;
    this.time = Math.min(rules.duration, this.time + dt);
    // 风暴圈逐帧收缩（决战期）；_applyStorm 与快照都读这一份
    this.storm = stormAt(this.time, rules, this.stormCenter);

    this._moveShips(dt);
    this._updateFish(dt);
    this._updateBoss(dt);
    this._updateWeapons(dt);
    this._resolveFishSpawns();
    this._updatePickups(dt);
    this._updateRevives(dt);
    this._applyStorm(dt);
    this._resolveRam();

    if (this.ended) return;
    const nextPhase = phaseAt(this.time, rules);
    if (nextPhase !== this.phase) {
      this.phase = nextPhase;
      this.storm = stormAt(this.time, rules, this.stormCenter);
      this.events.push({ type: 'phase', phase: nextPhase, time: r3(this.time) });
      if (nextPhase === 'ended') {
        this.ended = true;
        this.winner = resolveWinner(this.ships, this.time, rules, this.mode);
        this.events.push({ type: 'end', winner: this.winner, time: r3(this.time) });
      }
    }
  }

  _moveShips(dt) {
    const rules = this.rules;
    const s = rules.ship;
    const margin = rules.arena.margin;
    for (const ship of this.ships) {
      if (!ship.alive) continue;
      const dir = this.inputs[ship.id] || { x: 0, y: 0 };
      ship.vx += dir.x * s.accel * dt;
      ship.vy += dir.y * s.accel * dt;

      // 决战期风暴向心浪推（§9.3 两船被浪推着急速接近）
      if (this.phase === 'battle') {
        const dx = this.stormCenter.x - ship.x;
        const dy = this.stormCenter.y - ship.y;
        const d = Math.hypot(dx, dy) || 1;
        ship.vx += (dx / d) * rules.storm.pull * dt;
        ship.vy += (dy / d) * rules.storm.pull * dt;
      }

      const dragK = Math.exp(-s.drag * dt);
      ship.vx *= dragK;
      ship.vy *= dragK;
      ship.slowT = Math.max(0, (ship.slowT || 0) - dt);
      const slowK = ship.slowT > 0 ? 0.65 : 1;
      const maxSpeed = s.maxSpeed * (1 + (ship.speedBonus || 0)) * slowK;
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > maxSpeed) {
        const k = maxSpeed / speed;
        ship.vx *= k;
        ship.vy *= k;
      }

      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;

      if (ship.x < margin) { ship.x = margin; ship.vx = Math.abs(ship.vx) * 0.25; }
      if (ship.x > rules.arena.width - margin) { ship.x = rules.arena.width - margin; ship.vx = -Math.abs(ship.vx) * 0.25; }
      if (ship.y < margin) { ship.y = margin; ship.vy = Math.abs(ship.vy) * 0.25; }
      if (ship.y > rules.arena.height - margin) { ship.y = rules.arena.height - margin; ship.vy = -Math.abs(ship.vy) * 0.25; }

      // 大地图礁石：只推船，不阻挡鱼/子弹，避免视觉穿模
      for (const o of this.obstacles) {
        const dx = ship.x - o.x;
        const dy = ship.y - o.y;
        const min = o.r + ship.radius;
        const d = Math.hypot(dx, dy);
        if (d >= min) continue;
        const nx = d > 0.001 ? dx / d : 1;
        const ny = d > 0.001 ? dy / d : 0;
        ship.x = o.x + nx * min;
        ship.y = o.y + ny * min;
        const vn = ship.vx * nx + ship.vy * ny;
        if (vn < 0) {
          ship.vx -= vn * nx * 1.15;
          ship.vy -= vn * ny * 1.15;
        }
      }

      const sp = Math.hypot(ship.vx, ship.vy);
      if (sp > 12) {
        const target = Math.atan2(ship.vy, ship.vx);
        ship.a += angleDelta(ship.a, target) * Math.min(1, s.turnRate * dt);
      }
      ship.contactCd = Math.max(0, ship.contactCd - dt);
      ship.ramCd = Math.max(0, ship.ramCd - dt);
      ship.invuln = Math.max(0, (ship.invuln || 0) - dt);
    }
  }

  // ── 竞技场 2.0：真武器 / 经验 / 复活 / BOSS ─────────────────
  _updateBoss(dt) {
    if (!this.boss && !this.bossSpawned && this.phase === 'battle' && this.time >= this.rules.boss.at) {
      this.boss = new ArenaBoss(this);
      this.bossSpawned = true;
      this.events.push({ type: 'bossSpawn', x: r1(this.boss.x), y: r1(this.boss.y), time: r3(this.time) });
      return;
    }
    if (!this.boss) return;
    this.boss.update(dt, this);
    if (this.boss.dead && this.boss.despawnAt && this.time >= this.boss.despawnAt) this.boss = null;
  }

  _killBoss(by) {
    if (!this.boss || this.boss._killed) return;
    this.boss._killed = true;
    this.boss.dead = true;
    this.boss.hp = 0;
    this.boss.despawnAt = this.time + 2.5;
    const killer = this.ships[by];
    if (killer) killer.score += 5;
    this.pickups.push({ id: this.nextPickupId++, x: r1(this.boss.x), y: r1(this.boss.y) });
    this.events.push({ type: 'bossKill', by, x: r1(this.boss.x), y: r1(this.boss.y), time: r3(this.time) });
  }

  _updateWeapons(dt) {
    const evs = [];
    for (const ship of this.ships) {
      if (!ship.alive) continue;
      this.arsenals[ship.id].update(dt, this.fish, evs);
    }
    statusSystem.update(dt, this.fish, evs);
    this._handleWeaponEvents(evs);
    if (this.fish.some((f) => f.dead)) this.fish = this.fish.filter((f) => !f.dead);
    this._checkSunk();
    if (this.boss && !this.boss.dead && this.boss.hp <= 0) this._killBoss(this.boss.lastHitBy);
  }

  _handleWeaponEvents(evs) {
    for (const e of evs) {
      this.events.push(e);
      if (e.type === 'shipHit') {
        if (e.playerId === -2 && this.boss) {
          this.boss.lastHitBy = e.by;
        } else {
          const target = this.ships[1 - (e.by === undefined ? 0 : e.by)];
          if (target && target.alive) target._lastHitBy = e.by;
        }
      } else if (e.type === 'kill') {
        if (e.kind === 'ship') {
          const target = this.ships[1 - (e.by === undefined ? 0 : e.by)];
          if (target) this._sinkShip(target, e.by);
        } else if (e.kind === 'boss') {
          this._killBoss(e.by);
        } else {
          const owner = this.ships[e.playerId];
          if (owner && owner.alive) {
            const kind = FISH_KINDS[e.kind] || FISH_KINDS.common;
            owner.score += kind.score;
            owner.fishKills++;
            this._gainXp(owner, e.xp || 1);
          }
          this.respawnQueue.push(this.time + this.rules.fish.respawn);
        }
      }
    }
  }

  _checkSunk() {
    for (const ship of this.ships) {
      if (!ship.alive) continue;
      if (ship.hp <= 0 || ship._weaponDead) this._sinkShip(ship, ship._lastHitBy);
    }
  }

  _gainXp(ship, n) {
    const xp = this.rules.xp || { maxLevel: 12 };
    if (ship.lvl >= xp.maxLevel) return;
    ship.xp += Math.max(0, n);
    while (ship.xp >= ship.xpNext && ship.lvl < xp.maxLevel) {
      ship.xp -= ship.xpNext;
      ship.lvl++;
      ship.xpNext = xpForLevel(ship.lvl);
      ship.choices.push(rollChoices(this, ship.build));
      ship.pending = ship.choices.length;
      this.events.push({ type: 'levelup', id: ship.id, level: ship.lvl, time: r3(this.time) });
    }
  }

  _updatePickups(dt) {
    const rv = this.rules.revive;
    if (!rv) return;
    while (this._pickupIdx < rv.spawnAt.length && this.time >= rv.spawnAt[this._pickupIdx]) {
      this._pickupIdx++;
      if (this.pickups.length < rv.cap) this._spawnPickup();
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      for (const ship of this.ships) {
        if (!ship.alive) continue;
        if (Math.hypot(ship.x - p.x, ship.y - p.y) > rv.pickupR) continue;
        ship.revive = Math.min(rv.maxCharges, (ship.revive || 0) + 1);
        this.pickups.splice(i, 1);
        this.events.push({ type: 'pickup', id: p.id, ship: ship.id, x: r1(p.x), y: r1(p.y), time: r3(this.time) });
        break;
      }
    }
  }

  _spawnPickup() {
    const rules = this.rules;
    const margin = rules.arena.margin;
    let x = rules.arena.width / 2;
    let y = rules.arena.height / 2;
    for (let i = 0; i < 30; i++) {
      x = margin + this.rand() * (rules.arena.width - margin * 2);
      y = margin + this.rand() * (rules.arena.height - margin * 2);
      if (this.storm.active && Math.hypot(x - this.storm.x, y - this.storm.y) > this.storm.r * 0.8) continue;
      const nearShip = this.ships.some((s) => s.alive && Math.hypot(s.x - x, s.y - y) < 300);
      if (nearShip) continue;
      break;
    }
    this.pickups.push({ id: this.nextPickupId++, x: r1(x), y: r1(y) });
  }

  _updateRevives(dt) {
    for (const ship of this.ships) {
      if (ship.alive || !ship.respawnAt || this.time < ship.respawnAt) continue;
      this._revive(ship);
    }
  }

  _revive(ship) {
    const rules = this.rules;
    const rv = rules.revive;
    const margin = rules.arena.margin;
    let x = rules.spawns[ship.id].x;
    let y = rules.spawns[ship.id].y;
    for (let i = 0; i < 24; i++) {
      const a = this.rand() * TAU;
      const rr = this.rand() * Math.max(60, (this.storm.active ? this.storm.r : 500) * 0.7);
      x = (this.storm.active ? this.storm.x : rules.arena.width / 2) + Math.cos(a) * rr;
      y = (this.storm.active ? this.storm.y : rules.arena.height / 2) + Math.sin(a) * rr;
      x = clamp(x, margin, rules.arena.width - margin);
      y = clamp(y, margin, rules.arena.height - margin);
      const enemy = this.ships[1 - ship.id];
      if (!enemy.alive || Math.hypot(enemy.x - x, enemy.y - y) >= 300) break;
    }
    ship.x = x;
    ship.y = y;
    ship.vx = 0;
    ship.vy = 0;
    ship.hp = ship.maxHp * rv.respawnHp;
    ship.alive = true;
    ship._weaponDead = false;
    ship.respawnAt = 0;
    ship.invuln = rv.invuln;
    this.events.push({ type: 'revive', id: ship.id, x: r1(x), y: r1(y), time: r3(this.time) });
  }

  // 主机权威动作：客机只传卡序号/刷新位，不传武器 id 或数值
  applyAction(index, act) {
    if (index !== 0 && index !== 1) return false;
    const ship = this.ships[index];
    if (!ship || !act || !ship.choices || !ship.choices.length) return false;
    const choice = ship.choices[0];
    const cid = Math.round(Number(act.c));
    if (!choice || !Number.isFinite(cid) || choice.id !== cid) return false;
    if (act.k === 'p') return applyPick(this, ship, choice, act.i);
    if (act.k === 'r') return rerollCard(this, ship, choice, act.i);
    return false;
  }

  _autoFire(dt) {
    const rules = this.rules;
    const c = rules.combat;
    for (const ship of this.ships) {
      if (!ship.alive) continue;
      ship.fireCd -= dt;
      if (ship.fireCd > 0) continue;
      let target = null;
      const enemy = this.ships[1 - ship.id];
      if (!this.coop && this.phase === 'battle' && enemy.alive && Math.hypot(enemy.x - ship.x, enemy.y - ship.y) <= c.range) {
        target = enemy;
      } else {
        let bestDist = c.range;
        for (const fish of this.fish) {
          const d = Math.hypot(fish.x - ship.x, fish.y - ship.y);
          if (d < bestDist) { bestDist = d; target = fish; }
        }
      }
      if (!target) { ship.fireCd = 0; continue; }
      const dist = Math.hypot(target.x - ship.x, target.y - ship.y) || 1;
      const lead = dist / c.bulletSpeed;
      const tx = target.x + (target.vx || 0) * lead;
      const ty = target.y + (target.vy || 0) * lead;
      const ang = Math.atan2(ty - ship.y, tx - ship.x);
      const isPlayer = target === enemy;
      this.bullets.push({
        id: this.nextBulletId++,
        owner: ship.id,
        x: ship.x + Math.cos(ang) * (rules.ship.radius + 4),
        y: ship.y + Math.sin(ang) * (rules.ship.radius + 4),
        vx: Math.cos(ang) * c.bulletSpeed,
        vy: Math.sin(ang) * c.bulletSpeed,
        life: c.bulletLife,
        dmg: isPlayer ? c.playerDamage : c.fishDamage,
      });
      ship.fireCd = c.fireInterval;
      this.events.push({ type: 'shot', id: ship.id, x: r1(ship.x), y: r1(ship.y), a: r3(ang) });
    }
  }

  _updateBullets(dt) {
    const rules = this.rules;
    const c = rules.combat;
    const keep = [];
    for (const b of this.bullets) {
      b.life -= dt;
      if (b.life <= 0) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let consumed = false;

      const enemy = this.ships[1 - b.owner];
      if (!this.coop && this.phase === 'battle' && enemy.alive
        && Math.hypot(enemy.x - b.x, enemy.y - b.y) <= rules.ship.radius + c.bulletRadius) {
        this._damageShip(enemy, b.dmg, b.owner);
        this.events.push({ type: 'hit', target: enemy.id, by: b.owner, x: r1(b.x), y: r1(b.y), dmg: b.dmg });
        consumed = true;
      }

      if (!consumed) {
        for (const fish of this.fish) {
          if (fish.dead) continue;
          const rr = fish.radius + c.bulletRadius;
          if (Math.hypot(fish.x - b.x, fish.y - b.y) <= rr) {
            this._damageFish(fish, b.dmg, b.owner, b.x, b.y);
            for (const other of this.fish) {
              if (other === fish || other.dead) continue;
              if (Math.hypot(other.x - b.x, other.y - b.y) <= c.splash) {
                this._damageFish(other, b.dmg * 0.5, b.owner, other.x, other.y);
              }
            }
            this.events.push({ type: 'hit', target: -1, by: b.owner, x: r1(b.x), y: r1(b.y) });
            consumed = true;
            break;
          }
        }
      }

      if (!consumed && (b.x < -60 || b.x > rules.arena.width + 60 || b.y < -60 || b.y > rules.arena.height + 60)) {
        consumed = true;
      }
      if (!consumed) keep.push(b);
    }
    this.bullets = keep;
    if (this.fish.some((f) => f.dead)) this.fish = this.fish.filter((f) => !f.dead);
  }

  _damageFish(fish, dmg, by, x, y) {
    if (fish.dead) return;
    fish.hp -= dmg;
    if (fish.hp > 0) return;
    fish.dead = true;
    fish.hp = 0;
    const owner = this.ships[by];
    if (owner) {
      owner.score += FISH_KINDS[fish.kind].score;
      owner.fishKills++;
    }
    this.events.push({ type: 'fishKill', x: r1(x), y: r1(y), kind: fish.kind, by });
    this.respawnQueue.push(this.time + this.rules.fish.respawn);
  }

  _damageShip(ship, dmg, by) {
    if (!ship.alive || ship.invuln > 0) return;
    ship.hp = Math.max(0, ship.hp - dmg);
    if (ship._lastHitBy === undefined || ship._lastHitBy < 0) ship._lastHitBy = by;
    if (ship.hp <= 0) this._sinkShip(ship, by);
  }

  _sinkShip(ship, by) {
    if (!ship.alive) return;
    ship.hp = 0;
    ship.alive = false;
    ship.vx = 0;
    ship.vy = 0;
    ship._weaponDead = false;
    const killer = this.ships[by];
    if (killer && killer !== ship && !this.coop) killer.score += this.rules.score.playerSink;
    this.events.push({ type: 'sink', id: ship.id, by });
    if (ship.revive > 0) {
      ship.revive--;
      ship.respawnAt = this.time + this.rules.revive.respawnDelay;
      this.events.push({ type: 'reviveWait', id: ship.id, at: r3(ship.respawnAt) });
      return;
    }
    // 合作局：队友还活着时继续清图；任一方还有待复活也不结束
    if (this.coop && this.ships.some((s) => s.alive)) return;
    if (this.ships.some((s) => !s.alive && s.respawnAt > 0)) return;
    this.ended = true;
    this.phase = 'ended';
    this.winner = resolveWinner(this.ships, this.time, this.rules, this.mode);
    this.events.push({ type: 'end', winner: this.winner, time: r3(this.time) });
  }

  _updateFish(dt) {
    const rules = this.rules;
    const f = rules.fish;
    const margin = rules.arena.margin * 0.5;
    for (const fish of this.fish) {
      if (fish.dead) continue;
      let nearest = null;
      let nearestDist = Infinity;
      for (const ship of this.ships) {
        if (!ship.alive) continue;
        const d = Math.hypot(ship.x - fish.x, ship.y - fish.y);
        if (d < nearestDist) { nearestDist = d; nearest = ship; }
      }
      let vx;
      let vy;
      if (nearest && nearestDist < f.chase) {
        const k = 1 / (nearestDist || 1);
        vx = (nearest.x - fish.x) * k;
        vy = (nearest.y - fish.y) * k;
      } else {
        fish.wander += (this.rand() - 0.5) * 2.4 * dt;
        vx = Math.cos(fish.wander) * 0.6;
        vy = Math.sin(fish.wander) * 0.6;
      }
      const speed = f.speed * fish.speedMul;
      fish.x += vx * speed * dt;
      fish.y += vy * speed * dt;
      fish.x = clamp(fish.x, margin, rules.arena.width - margin);
      fish.y = clamp(fish.y, margin, rules.arena.height - margin);
      fish.phase += dt * 6;

      if (nearest && nearest.contactCd <= 0) {
        const minDist = rules.ship.radius + fish.radius;
        if (nearestDist <= minDist) {
          this._damageShip(nearest, f.contactDamage, fish.owner === undefined ? -1 : fish.owner);
          nearest.contactCd = f.contactCooldown;
          const k = 1 / (nearestDist || 1);
          fish.x -= (nearest.x - fish.x) * k * 14;
          fish.y -= (nearest.y - fish.y) * k * 14;
          this.events.push({ type: 'fishHit', id: nearest.id, x: r1(fish.x), y: r1(fish.y) });
        }
      }
    }
  }

  _resolveFishSpawns() {
    while (this.respawnQueue.length && this.respawnQueue[0] <= this.time) {
      this.respawnQueue.shift();
      this._spawnFish();
    }
  }

  _spawnFish() {
    const rules = this.rules;
    const margin = rules.arena.margin;
    const alive = this.ships.filter((s) => s.alive);
    const anchor = alive.length ? alive[Math.floor(this.rand() * alive.length) % alive.length] : null;
    let x = rules.arena.width / 2;
    let y = rules.arena.height / 2;
    for (let i = 0; i < 24; i++) {
      if (anchor) {
        const a = this.rand() * TAU;
        const dist = 300 + this.rand() * 400;
        x = anchor.x + Math.cos(a) * dist;
        y = anchor.y + Math.sin(a) * dist;
      } else {
        x = margin + this.rand() * (rules.arena.width - margin * 2);
        y = margin + this.rand() * (rules.arena.height - margin * 2);
      }
      x = clamp(x, margin, rules.arena.width - margin);
      y = clamp(y, margin, rules.arena.height - margin);
      if (this.storm.active && Math.hypot(x - this.storm.x, y - this.storm.y) > this.storm.r * 0.85) continue;
      if (!anchor && rules.spawns.some((s) => Math.hypot(s.x - x, s.y - y) < 420)) continue;
      break;
    }
    const roll = this.rand();
    const kind = roll < 0.62 ? 'common' : roll < 0.9 ? 'swift' : 'armored';
    const k = FISH_KINDS[kind];
    this.fish.push({
      id: this.nextFishId++,
      kind,
      x,
      y,
      hp: rules.fish.hp * k.hpMul,
      maxHp: rules.fish.hp * k.hpMul,
      radius: rules.fish.radius * k.radiusMul,
      speedMul: k.speedMul,
      wander: this.rand() * TAU,
      phase: this.rand() * TAU,
      dead: false,
    });
  }

  _applyStorm(dt) {
    if (this.phase !== 'battle') return;
    const rules = this.rules;
    const storm = this.storm;
    for (const ship of this.ships) {
      if (!ship.alive) continue;
      const d = Math.hypot(ship.x - storm.x, ship.y - storm.y);
      if (d > storm.r) this._damageShip(ship, rules.storm.dps * dt, -1);
    }
  }

  _resolveRam() {
    const [a, b] = this.ships;
    if (!a.alive || !b.alive) return;
    const minDist = this.rules.ship.radius * 2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d >= minDist) return;
    const overlap = (minDist - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;
    if (this.phase !== 'battle') return;
    if (this.coop) return; // 合作局撞船只推开，不互相伤害
    if (a.ramCd > 0 || b.ramCd > 0) return;
    const dmg = this.rules.collideDamage;
    a.ramCd = 1.2;
    b.ramCd = 1.2;
    this.events.push({ type: 'ram', x: r1((a.x + b.x) / 2), y: r1((a.y + b.y) / 2), dmg });
    this._damageShip(a, dmg, 1);
    this._damageShip(b, dmg, 0);
  }

  // ── 输出 ────────────────────────────────────────────────────
  // 主机本地渲染用：不重建 ships/fish，只取武器/掉落/BOSS 的展示数据
  extras() {
    const bullets = [];
    const bolts = [];
    const fx = [];
    const mines = [];
    const waves = [];
    const beams = [];
    const out = { bullets, bolts, fx, mines, waves, beams };
    for (const a of this.arsenals) a.snapshot(out);
    if (this.boss) this.boss.snapshotBullets(out);
    return {
      bullets,
      bolts,
      fx,
      mines,
      waves,
      beams,
      pickups: this.pickups.map((p) => ({ id: p.id, x: r1(p.x), y: r1(p.y) })),
      boss: this.boss ? this.boss.snapshot() : null,
    };
  }

  snapshot(events = null) {
    const bullets = [];
    const bolts = [];
    const fx = [];
    const mines = [];
    const waves = [];
    const beams = [];
    const out = { bullets, bolts, fx, mines, waves, beams };
    for (const a of this.arsenals) a.snapshot(out);
    if (this.boss) this.boss.snapshotBullets(out);
    return {
      tick: this.tick,
      time: r3(this.time),
      phase: this.phase,
      storm: {
        x: r1(this.storm.x),
        y: r1(this.storm.y),
        r: r1(this.storm.r),
        active: this.storm.active,
      },
      ships: this.ships.map((s) => ({
        id: s.id,
        name: s.name,
        x: r1(s.x),
        y: r1(s.y),
        a: r3(s.a),
        vx: r1(s.vx),
        vy: r1(s.vy),
        hp: r1(s.hp),
        maxHp: s.maxHp,
        score: s.score,
        alive: s.alive,
        fishKills: s.fishKills,
        lvl: s.lvl,
        xp: Math.round(s.xp),
        xpNext: s.xpNext,
        pending: s.pending,
        revive: s.revive,
        respawnAt: r1(s.respawnAt || 0),
        invuln: r1(s.invuln || 0),
        choice: s.choices && s.choices[0]
          ? {
            id: s.choices[0].id,
            cards: s.choices[0].cards.map((c) => ({ id: c.id, lv: c.lv, kind: c.kind, name: c.name, desc: c.desc })),
            rer: s.choices[0].rer,
          }
          : null,
        build: s.build,
      })),
      fish: this.fish.map((f) => ({
        id: f.id,
        x: r1(f.x),
        y: r1(f.y),
        hp: r1(f.hp),
        maxHp: f.maxHp,
        kind: f.kind,
        a: r3(f.wander),
      })),
      bullets,
      bolts,
      fx,
      mines,
      waves,
      beams,
      pickups: this.pickups.map((p) => ({ id: p.id, x: r1(p.x), y: r1(p.y) })),
      boss: this.boss ? this.boss.snapshot() : null,
      ended: this.ended,
      winner: this.winner,
      events: events || [],
    };
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  result() {
    return {
      mode: this.mode,
      ended: this.ended,
      winner: this.winner,
      teamWin: this.coop && this.winner === WINNER_TEAM,
      scores: this.ships.map((s) => s.score),
      ships: this.ships.map((s) => ({
        id: s.id,
        name: s.name,
        hp: Math.round(s.hp),
        alive: s.alive,
        score: s.score,
        fishKills: s.fishKills,
        lvl: s.lvl,
        xp: Math.round(s.xp),
        revive: s.revive,
      })),
    };
  }
}
