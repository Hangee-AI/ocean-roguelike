// 训练木偶：仅用于开发页单机试玩/自动化验证，不参与线上匹配。
// 决策频率 4Hz，输出方向由 PvpSession 写入模拟器。
import { mulberry32, hashSeed } from '../rng.js';
import { PVP_RULES } from './rules.js';

export class PvpBot {
  constructor({ index = 1, seed = 'bot', rules = PVP_RULES, mode = 'pvp' } = {}) {
    this.index = index;
    this.rules = rules;
    this.mode = mode === 'coop' ? 'coop' : 'pvp';
    this.coop = this.mode === 'coop';
    this.rand = mulberry32(hashSeed(String(seed)));
    this.dir = { x: 0, y: 0 };
    this.thinkTimer = 0;
    this.strafe = this.rand() < 0.5 ? 1 : -1;
    this.strafeTimer = 0;
  }

  update(dt, sim) {
    if (!sim) return this.dir;
    this.thinkTimer -= dt;
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeTimer = 1.6 + this.rand() * 1.4;
      this.strafe = -this.strafe;
    }
    if (this.thinkTimer > 0) return this.dir;
    this.thinkTimer = 0.25;
    this.dir = this._decide(sim);
    return this.dir;
  }

  _decide(sim) {
    const rules = this.rules;
    const ship = sim.ships[this.index];
    const enemy = sim.ships[1 - this.index];
    if (!ship || !ship.alive) return { x: 0, y: 0 };

    const storm = sim.storm;
    const distToCenter = Math.hypot(ship.x - storm.x, ship.y - storm.y);
    let tx = null;
    let ty = null;
    let desired = 240;

    if (storm.active && distToCenter > storm.r * 0.82) {
      tx = storm.x;
      ty = storm.y;
      desired = 0;
    } else if (!this.coop && sim.phase === 'battle' && enemy && enemy.alive) {
      tx = enemy.x;
      ty = enemy.y;
      desired = 300;
    } else {
      let best = null;
      let bestD = Infinity;
      for (const fish of sim.fish) {
        const d = Math.hypot(fish.x - ship.x, fish.y - ship.y);
        if (d < bestD) { bestD = d; best = fish; }
      }
      if (best) { tx = best.x; ty = best.y; desired = 190; }
    }

    let dx = 0;
    let dy = 0;
    if (tx !== null) {
      const ux = tx - ship.x;
      const uy = ty - ship.y;
      const d = Math.hypot(ux, uy) || 1;
      if (d > desired + 70) { dx += ux / d; dy += uy / d; }
      else if (d < desired - 70) { dx -= ux / d; dy -= uy / d; }
      else { dx += (-uy / d) * this.strafe; dy += (ux / d) * this.strafe; }
    }

    // 边界回避
    const m = rules.arena.margin * 1.6;
    if (ship.x < m) dx += 1;
    if (ship.x > rules.arena.width - m) dx -= 1;
    if (ship.y < m) dy += 1;
    if (ship.y > rules.arena.height - m) dy -= 1;

    // 轻微游走，避免贴边直线
    dx += (this.rand() - 0.5) * 0.35;
    dy += (this.rand() - 0.5) * 0.35;

    const len = Math.hypot(dx, dy);
    if (len < 0.01) return { x: 0, y: 0 };
    return { x: dx / len, y: dy / len };
  }
}
