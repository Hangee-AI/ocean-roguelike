// 竞技场 2.0 BOSS：2:30 在风暴中心上浮，双方都能打；死亡掉复活点。
const TAU = Math.PI * 2;
const r1 = (v) => Math.round(v * 10) / 10;

export class ArenaBoss {
  constructor(sim) {
    const rules = sim.rules;
    const alive = sim.ships.filter((s) => s.alive).length;
    this.x = sim.storm.x;
    this.y = sim.storm.y;
    this.vx = 0;
    this.vy = 0;
    this.radius = 70;
    this.kind = 'boss';
    this.dead = false;
    this._killed = false;
    this.knockImmune = true;
    this.hitFlash = 0;
    this.maxHp = rules.boss.hp + rules.boss.hpPerPlayer * Math.max(1, alive);
    this.hp = this.maxHp;
    this.state = 'rise';
    this.stateT = 0;
    this.t = 0;
    this.attackCd = 2.4;
    this.contactCd = 0;
    this.lastHitBy = -1;
    this.despawnAt = 0;
    this.bullets = [];
    this.nextBulletId = 1;
    this._target = null;
  }

  update(dt, sim) {
    this.t += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
    this.contactCd = Math.max(0, this.contactCd - dt);
    this._updateBullets(dt, sim);
    if (this.dead) return;

    this.stateT += dt;
    const boss = sim.rules.boss;
    if (this.state === 'rise') {
      if (this.stateT >= 1.2) { this.state = 'idle'; this.stateT = 0; }
      return;
    }
    if (this.state === 'idle') {
      this.attackCd -= dt;
      if (this.attackCd <= 0) {
        this._target = this._nearestShip(sim);
        if (sim.rand() < 0.52) {
          this.state = 'volley';
          this.stateT = 0;
        } else {
          this.state = 'charge';
          this.stateT = 0;
        }
      }
      return;
    }
    if (this.state === 'volley') {
      if (this.stateT >= 0.8 && !this._fired) {
        this._fired = true;
        const n = 12;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + this.t * 0.2;
          this._shoot(a, 250, 10);
        }
        sim.events.push({ type: 'bossVolley', x: r1(this.x), y: r1(this.y), time: r1(sim.time) });
      }
      if (this.stateT >= 1.1) {
        this.state = 'idle';
        this.stateT = 0;
        this._fired = false;
        this.attackCd = boss.attackCd;
      }
      return;
    }
    if (this.state === 'charge') {
      const target = this._target;
      if (this.stateT < 0.8) {
        if (target) this._targetA = Math.atan2(target.y - this.y, target.x - this.x);
        return;
      }
      if (this.stateT < 1.35 && target) {
        const a = this._targetA || 0;
        this.x += Math.cos(a) * 430 * dt;
        this.y += Math.sin(a) * 430 * dt;
        this._clamp(sim);
      }
      if (this.stateT >= 1.45) {
        this.state = 'idle';
        this.stateT = 0;
        this.attackCd = boss.attackCd;
      }
      return;
    }
  }

  _nearestShip(sim) {
    let best = null;
    let bd = Infinity;
    for (const s of sim.ships) {
      if (!s.alive) continue;
      const d = Math.hypot(s.x - this.x, s.y - this.y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  _clamp(sim) {
    const r = sim.rules.arena;
    this.x = Math.max(r.margin, Math.min(r.width - r.margin, this.x));
    this.y = Math.max(r.margin, Math.min(r.height - r.margin, this.y));
  }

  _shoot(a, speed, dmg) {
    this.bullets.push({
      id: this.nextBulletId++,
      x: this.x + Math.cos(a) * this.radius * 0.8,
      y: this.y + Math.sin(a) * this.radius * 0.8,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: 3.2,
      dmg,
    });
  }

  _updateBullets(dt, sim) {
    const keep = [];
    for (const b of this.bullets) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let hit = false;
      for (const s of sim.ships) {
        if (!s.alive || s.invuln > 0) continue;
        if (Math.hypot(s.x - b.x, s.y - b.y) <= s.radius + 10) {
          sim._damageShip(s, b.dmg, -1);
          sim.events.push({ type: 'bossHit', x: r1(b.x), y: r1(b.y), ship: s.id, time: r1(sim.time) });
          hit = true;
          break;
        }
      }
      if (!hit && b.life > 0) keep.push(b);
    }
    this.bullets = keep;
    const boss = sim.rules.boss;
    for (const s of sim.ships) {
      if (!s.alive || s.invuln > 0) continue;
      if (Math.hypot(s.x - this.x, s.y - this.y) <= this.radius + s.radius && this.contactCd <= 0) {
        sim._damageShip(s, boss.contactDamage, -1);
        this.contactCd = 0.8;
      }
    }
  }

  snapshotBullets(out) {
    for (const b of this.bullets) {
      if (out.bullets.length >= 96) break;
      out.bullets.push({ id: `z${b.id}`, owner: -2, x: r1(b.x), y: r1(b.y), vx: r1(b.vx), vy: r1(b.vy) });
    }
  }

  snapshot() {
    return {
      x: r1(this.x), y: r1(this.y), hp: r1(this.hp), maxHp: this.maxHp,
      state: this.state, stateT: r1(this.stateT), dead: !!this.dead,
      radius: this.radius, lastHitBy: this.lastHitBy, a: r1(this._targetA || 0),
    };
  }
}
