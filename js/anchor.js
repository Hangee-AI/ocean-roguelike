// 回旋锚（§5.2：锚绕船旋转，碰到的怪被拖走）
// 原型B：等级提升半径/转速/伤害；命中后把鱼往锚的切线方向甩开（"拖走"的雏形）
import { CONFIG } from './config.js';
import { fishDamageMul } from './content.js';
import { applyStatus } from './statuses.js';

export class Anchor {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;      // 0 = 未拥有
    this.angle = 0;
    this.tick = 0;
  }

  reset() {
    this.level = 0;
    this.angle = 0;
    this.tick = 0;
  }

  setLevel(lv) {
    this.level = Math.max(0, Math.min(CONFIG.weapons.anchor.maxLevel, lv));
  }

  get owned() { return this.level > 0; }

  update(dt, fishes, events) {
    if (!this.owned) return;
    const w = CONFIG.weapons.anchor;
    const lv = this.level - 1;
    const radius = w.radius[lv];
    this.angle += w.speed[lv] * dt;
    this.tick -= dt;

    const hx = this.ship.x + Math.cos(this.angle) * radius;
    const hy = this.ship.y + Math.sin(this.angle) * radius;

    if (this.tick <= 0) {
      this.tick = w.tick;
      for (const f of fishes) {
        if (f.dead) continue;
        const dx = hx - f.x, dy = hy - f.y;
        const rr = w.hitRadius + f.radius;
        if (dx * dx + dy * dy < rr * rr) {
          // 锚是重物：扫中冻结目标会碎冰，和寒潮/冲撞组成"先冻后砸"
          applyStatus(f, 'impact', {
            events, playerId: this.ship.playerId, damage: w.damage[lv] * 2.5,
            mods: this.ship.statusMods, fishes, x: f.x, y: f.y,
          });
          f.hp -= w.damage[lv] * fishDamageMul(f);
          f.hitFlash = 1;
          // 拖走：给鱼一个切向速度，被甩出锚的旋转方向
          const tang = this.angle + Math.PI / 2;
          f.vx += Math.cos(tang) * 120;
          f.vy += Math.sin(tang) * 120;
          if (f.hp <= 0 && !f.dead) {
            f.dead = true;
            events.push({ type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: w.damage[lv], src: 'anchor' });
          } else {
            events.push({ type: 'hit', x: f.x, y: f.y, damage: w.damage[lv], src: 'anchor' });
          }
        }
      }
    }
    this._hx = hx;
    this._hy = hy;
  }

  render(ctx, cam) {
    if (!this.owned) return;
    const w = CONFIG.weapons.anchor;
    const lv = this.level - 1;
    const radius = w.radius[lv];
    const sx = this.ship.x - cam.x, sy = this.ship.y - cam.y;
    const hx = (this._hx || this.ship.x) - cam.x;
    const hy = (this._hy || this.ship.y) - cam.y;

    ctx.save();
    // 缆绳
    ctx.strokeStyle = 'rgba(200,205,190,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    // 旋转轨迹（淡）
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = '#bcd6da';
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // 锚体
    ctx.translate(hx, hy);
    ctx.rotate(this.angle);
    ctx.fillStyle = '#2a3438';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.strokeStyle = '#9fb6ba';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 11, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(0, -2);
    ctx.stroke();
    ctx.restore();
  }
}
