// 舷侧火炮（§5.2 一句话规则：自动向两侧齐射）
// 原型B：等级成长 → 满级 + 风帆满级 → 进化「连环炮阵」：每舷扇形 7 连发 + 命中点燃烧海面
import { CONFIG } from './config.js';
import { fishDamageMul } from './content.js';
import { applyStatus, statusSystem } from './statuses.js';
import { ART, WARN, hexA as cHexA, inkStroke } from './artstyle.js';
import { playerBullet } from './design/worldkit.js';

export class Cannon {
  constructor(ship) {
    this.ship = ship;
    this.reset();
  }

  reset() {
    this.level = 1;
    this.evolved = false;
    this.intervalMul = 1;   // 装填被动
    this.loaderRefill = 0;  // 舷炮装填（重做）：每次击沉回填的冷却秒数
    this._killFeed = 0;
    this.timer = 0;
    this.followT = 0;       // 帆船·顺浪追射的延时（0 = 无待发追射）
    this.followLeft = 0;    // 熟练度「双联舵」：顺浪追射剩余轮数
    this.bullets = [];
    this.flashes = [];
    this.burning = [];
    this.blasts = [];
    // 对象池：舷炮齐射每 0.4~1s 一批，回收复用避免持续分配
    this._bulletPool = [];
    this._flashPool = [];
    this._blastPool = [];
  }

  _recycle(pool, obj, cap) {
    if (obj && pool.length < cap) pool.push(obj);
  }

  setLevel(lv) {
    this.level = Math.max(1, Math.min(CONFIG.weapons.broadside.maxLevel, lv));
  }

  evolve() {
    this.evolved = true;
  }

  get interval() {
    const w = CONFIG.weapons.broadside;
    const base = w.interval[this.level - 1];
    const tuned = base * (this.intervalMul || 1) * (this.ship.cdMul || 1);
    // P21-08 潮涌：装填间隔缩短（只在 surgeT 期间，结束即恢复）
    const surgeK = (this.ship.surgeT || 0) > 0
      ? Math.max(0.5, (CONFIG.surge && CONFIG.surge.fireRateMul) || 0.72) : 1;
    return (this.evolved ? tuned * 0.78 : tuned) * surgeK;
  }

  get damage() {
    const base = CONFIG.weapons.broadside.damage[this.level - 1] + (this.damageAdd || 0);
    return base * (1 + (this.damageBuff || 0));
  }

  // targets：PvP 决战期的可命中敌船（player 对象）；传 null 表示只打鱼
  update(dt, fishes, events, targets = null) {
    const c = CONFIG.cannon;
    this._killFeed = 0;
    this.timer -= dt;
    const sailRide = this.ship.shipRule === 'sail_riding' && this.ship.riding;
    if (this.timer <= 0) {
      this.timer = this.interval;
      this._fire(events);
      // 帆船·顺浪连射：顺浪滑行时在主齐射后补一轮追射，逆风/停船只有单轮。
      if (sailRide) {
        const rc = this.ship.ruleCfg || {};
        this.followLeft = Math.max(1, Math.min(3, rc.followCount || 1));
        this.followT = rc.followDelay || 0.14;
      }
    }
    if (this.followT > 0) {
      this.followT -= dt;
      if (this.followT <= 0) {
        this.followT = 0;
        const rc = this.ship.ruleCfg || {};
        const hold = !!(this.ship.masteryFlags && this.ship.masteryFlags.hold);
        if (this.ship.shipRule === 'sail_riding' && (this.ship.riding || hold)) {
          if (this.ship.ruleStats) this.ship.ruleStats.sailFollow++;
          this._fire(events, true);
          this.followLeft -= 1;
          if (this.followLeft > 0) this.followT = rc.followDelay || 0.14;
        } else {
          this.followLeft = 0;
        }
      }
    }

    // 子弹推进与命中
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let dead = b.life <= 0;
      if (!dead && targets) {
        for (const t of targets) {
          const s = t.ship;
          const dx = b.x - s.x, dy = b.y - s.y;
          const rr = c.bulletRadius + s.radius * 0.9;
          if (dx * dx + dy * dy < rr * rr) {
            dead = true;
            s.hp -= b.damage;
            const bl = this._blastPool.pop() || {};
            bl.x = b.x; bl.y = b.y; bl.t = c.blastTime; bl.r = c.splashRadius;
            this.blasts.push(bl);
            events.push({ type: 'shipHit', x: s.x, y: s.y, sx: b.x, sy: b.y, damage: Math.round(b.damage), source: 'cannon', playerId: t.id });
            break;
          }
        }
      }
      if (!dead) {
        for (const f of fishes) {
          if (f.dead) continue;
          if (b.lastHit === f) continue;
          const dx = b.x - f.x, dy = b.y - f.y;
          const rr = c.bulletRadius + f.radius;
          if (dx * dx + dy * dy < rr * rr) {
            b.lastHit = f;
            // P21-08 潮涌穿透：剩余穿透次数 > 0 时炮弹穿身继续飞，不原地消失
            if ((b.pierceLeft || 0) > 0) {
              b.pierceLeft -= 1;
              this._explode(b.x, b.y, b.damage, fishes, events, !!b.follow);
              continue;
            }
            dead = true;
            this._explode(b.x, b.y, b.damage, fishes, events, !!b.follow);
            break;
          }
        }
      }
      if (dead) {
        this.bullets.splice(i, 1);
        this._recycle(this._bulletPool, b, 512);
      }
    }

    // 舷炮装填：本帧击沉的鱼推进下一轮装填（上限 0.24s，怪海清屏才会滚雪球）
    if (this.loaderRefill > 0 && this._killFeed > 0) {
      this.timer = Math.max(0, this.timer - Math.min(0.24, this._killFeed * this.loaderRefill));
    }

    // 燃烧海面：持续伤害
    const evo = CONFIG.evolution;
    for (let i = this.burning.length - 1; i >= 0; i--) {
      const p = this.burning[i];
      p.t -= dt;
      p.tick -= dt;
      if (p.t <= 0) { this.burning.splice(i, 1); continue; }
      if (p.tick <= 0) {
        p.tick = 0.4;
        for (const f of fishes) {
          if (f.dead) continue;
          const dx = p.x - f.x, dy = p.y - f.y;
          const rr = evo.burnRadius + f.radius;
          if (dx * dx + dy * dy < rr * rr) {
            // 进化：燃烧海面把"燃烧"挂到鱼身上；有油污则继续放大
            applyStatus(f, 'burn', {
              events, playerId: this.ship.playerId, evolved: true,
              mods: this.ship.statusMods, x: f.x, y: f.y,
            });
            f.hp -= evo.burnDps * 0.4;
            f.hitFlash = 1;
            if (f.hp <= 0 && !f.dead) {
              f.dead = true;
              events.push({ type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: evo.burnDps, src: 'fire' });
            }
          }
        }
      }
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].t -= dt;
      if (this.flashes[i].t <= 0) {
        this._recycle(this._flashPool, this.flashes.splice(i, 1)[0], 64);
      }
    }
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      this.blasts[i].t -= dt;
      if (this.blasts[i].t <= 0) {
        this._recycle(this._blastPool, this.blasts.splice(i, 1)[0], 64);
      }
    }
  }

  // 炮弹落点溅射：命中点周围一圈鱼一起吃伤害（成环鱼群才会"炸开"）
  _explode(x, y, damage, fishes, events, follow = false) {
    const c = CONFIG.cannon;
    const bl = this._blastPool.pop() || {};
    bl.x = x; bl.y = y; bl.t = c.blastTime; bl.r = c.splashRadius;
    this.blasts.push(bl);
    let hitAny = false;
    const mf = this.ship.masteryFlags || {};
    const rcfg = this.ship.ruleCfg || {};
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = x - f.x, dy = y - f.y;
      const rr = c.splashRadius + f.radius;
      if (dx * dx + dy * dy < rr * rr) {
        hitAny = true;
        // 进化炮阵：炮弹命中点引燃鱼身
        if (this.evolved) {
          applyStatus(f, 'burn', {
            events, playerId: this.ship.playerId, evolved: true,
            mods: this.ship.statusMods, x: f.x, y: f.y,
          });
        }
        // 帆船熟练度 4/5 级：追射落点附带冻缓/击退（只作用于顺浪追射）
        if (follow && mf.slow) {
          applyStatus(f, 'chill', {
            events, playerId: this.ship.playerId, slowT: rcfg.followSlow || 0.8,
            mods: this.ship.statusMods, x: f.x, y: f.y,
          });
        }
        if (follow && mf.knock && !f.knockImmune) {
          const dd = Math.hypot(dx, dy) || 1;
          const k = rcfg.followKnock || 34;
          f.x += (dx / dd) * k;
          f.y += (dy / dd) * k;
        }
        f.hp -= damage * fishDamageMul(f);
        f.hitFlash = 1;
        if (f.hp <= 0) {
          f.dead = true;
          this._killFeed++;
          events.push({ type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage, src: 'cannon' });
        } else {
          events.push({ type: 'hit', x: f.x, y: f.y, damage, src: 'cannon' });
        }
      }
    }
    if (!hitAny) events.push({ type: 'hit', x, y, damage, miss: true, src: 'cannon' });
    // 进化：命中点灼烧海面
    if (this.evolved) {
      this.burning.push({ x, y, t: CONFIG.evolution.burnTime, tick: 0, seed: Math.random() * 6.28 });
      // 火落进油污区 → 整个油区爆燃
      statusSystem.igniteAt(x, y, c.splashRadius + 40, {
        events, fishes, playerId: this.ship.playerId,
      });
    }
  }

  _fire(events, isFollow = false) {
    const c = CONFIG.cannon;
    const w = CONFIG.weapons.broadside;
    const evo = CONFIG.evolution;
    const s = this.ship;
    const shots = this.evolved ? evo.fan : w.shots[this.level - 1];
    const spread = this.evolved ? evo.fanSpread : w.spread;

    for (const side of [-1, 1]) {
      const baseA = s.angle + side * Math.PI / 2;
      const bx = s.x + Math.cos(baseA) * s.radius * 1.1;
      const by = s.y + Math.sin(baseA) * s.radius * 1.1;
      for (let i = 0; i < shots; i++) {
        const off = shots === 1 ? 0 : (i / (shots - 1) - 0.5) * spread * 2;
        const a = baseA + off;
        const b = this._bulletPool.pop() || {};
        b.x = bx; b.y = by;
        b.vx = Math.cos(a) * c.bulletSpeed;
        b.vy = Math.sin(a) * c.bulletSpeed;
        b.life = c.bulletLife * (this.ship.rangeMul || 1);
        b.damage = this.damage;
        b.follow = isFollow;
        b.pierceLeft = (s.surgeT || 0) > 0 ? ((CONFIG.surge && CONFIG.surge.pierceAdd) || 1) : 0;
        b.lastHit = null;
        this.bullets.push(b);
      }
      const mf = this._flashPool.pop() || {};
      mf.x = bx; mf.y = by; mf.angle = baseA; mf.t = c.muzzleFlashTime;
      mf.surge = (s.surgeT || 0) > 0;
      this.flashes.push(mf);
    }
    // 一次齐射只报一声（音效层再限频），不按炮弹数量叠音；带 playerId 用于开火镜头反馈
    events.push({ type: 'cannon', x: s.x, y: s.y, playerId: s.playerId });
  }

  render(ctx, cam) {
    const c = CONFIG.cannon;
    const evo = CONFIG.evolution;

    // 燃烧海面（进化后）：焦黑油膜 + 几簇摇曳火舌，不再用亮核/光斑
    for (const p of this.burning) {
      const px = p.x - cam.x, py = p.y - cam.y;
      const k = Math.min(1, p.t / evo.burnTime);
      const flick = 0.7 + 0.3 * Math.sin(p.seed + p.t * 14);
      ctx.save();
      ctx.globalAlpha = 0.34 * k;
      ctx.fillStyle = '#14100c';
      ctx.beginPath();
      ctx.ellipse(px, py, evo.burnRadius * 1.05, evo.burnRadius * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      // 火舌：不对称的三角/弧线，向上偏，像贴着水面烧
      ctx.globalAlpha = 0.30 * k * flick;
      ctx.fillStyle = '#b84614';
      for (let i = 0; i < 4; i++) {
        const a = p.seed + i * 1.7;
        const ox = Math.cos(a) * evo.burnRadius * 0.46;
        const oy = Math.sin(a) * evo.burnRadius * 0.26;
        const h = evo.burnRadius * (0.34 + 0.22 * flick) * (0.7 + 0.3 * Math.sin(p.t * 9 + i));
        const w = evo.burnRadius * 0.18;
        ctx.beginPath();
        ctx.moveTo(px + ox - w, py + oy);
        ctx.quadraticCurveTo(px + ox - w * 0.3, py + oy - h * 0.6, px + ox + Math.sin(p.t * 7 + i) * w * 0.5, py + oy - h);
        ctx.quadraticCurveTo(px + ox + w * 0.6, py + oy - h * 0.4, px + ox + w, py + oy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 0.20 * k * flick;
      ctx.fillStyle = '#e08a3a';
      for (let i = 0; i < 3; i++) {
        const a = p.seed * 0.7 + i * 2.1;
        const ox = Math.cos(a) * evo.burnRadius * 0.34;
        const oy = Math.sin(a) * evo.burnRadius * 0.18;
        const h = evo.burnRadius * (0.2 + 0.12 * flick);
        ctx.beginPath();
        ctx.moveTo(px + ox - 2, py + oy);
        ctx.quadraticCurveTo(px + ox, py + oy - h * 0.7, px + ox, py + oy - h);
        ctx.quadraticCurveTo(px + ox + 2, py + oy - h * 0.4, px + ox + 2, py + oy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 命中溅射：纸白泡沫环 + 墨线，高对比但不刺眼
    for (const bl of this.blasts) {
      const px = bl.x - cam.x, py = bl.y - cam.y;
      const k = bl.t / c.blastTime;
      ctx.save();
      ctx.globalAlpha = k * 0.72;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(px, py, bl.r * (1.15 - k * 0.5), bl.r * (1.15 - k * 0.5) * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = ART.paperLight;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    // 装填末段：两舷炮口微亮蓄势（高频连射只用余烬级亮度，不抢视野）
    if (this.level > 0 && this.timer > 0 && this.timer < 0.15) {
      const k = 1 - this.timer / 0.15;
      const s = this.ship;
      for (const side of [-1, 1]) {
        const a = s.angle + side * Math.PI / 2;
        const px = s.x + Math.cos(a) * s.radius * 1.1 - cam.x;
        const py = s.y + Math.sin(a) * s.radius * 1.1 - cam.y;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(a);
        ctx.globalAlpha = 0.07 + 0.18 * k;
        ctx.fillStyle = '#ffcf8a';
        ctx.beginPath();
        ctx.arc(0, 0, 2.2 + 3.0 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.20 + 0.26 * k;
        ctx.strokeStyle = '#fff0c0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-6 + 2 * k, 0);
        ctx.lineTo(-1, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 玩家子弹：黄铜/骨白尖梭弹（P20-05 统一弹道编码，替代圆形光球）
    for (const b of this.bullets) {
      const px = b.x - cam.x, py = b.y - cam.y;
      const a = Math.atan2(b.vy, b.vx);
      ctx.save();
      ctx.globalAlpha = 1;
      playerBullet(ctx, px, py, a, {
        r: c.bulletRadius, follow: !!b.follow, evolved: !!this.evolved,
      });
      ctx.restore();
    }

    // 炮口：一团缓慢外散的灰白硝烟，没有焰锥和火星
    for (const f of this.flashes) {
      const px = f.x - cam.x, py = f.y - cam.y;
      const k = f.t / c.muzzleFlashTime;
      const out = 1 - k;
      const sq = f.surge ? 1.4 : 1;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(f.angle);
      for (let i = 0; i < 3; i++) {
        const rr = (4.6 + out * 8.5 + i * 2.2) * (0.85 + i * 0.12) * sq;
        const ox = 7 + out * 14 + i * 5;
        const oy = Math.sin(f.t * 17 + i * 2.3) * (1.2 + i * 0.8) * out;
        ctx.globalAlpha = k * (0.30 - i * 0.06) * (f.surge ? 1.35 : 1);
        ctx.fillStyle = i === 0 ? '#b8b2a4' : '#918c80';
        ctx.beginPath();
        ctx.arc(ox, oy, rr, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = k * (0.15 - i * 0.03);
        ctx.fillStyle = '#d8d2c4';
        ctx.beginPath();
        ctx.arc(ox - 2, oy - 1.5, rr * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }
      // 潮涌炮口：贴浪的两道短水线（非圆形光环），读得出"这一轮炮更快更穿"
      if (f.surge) {
        ctx.globalAlpha = k * 0.62;
        ctx.strokeStyle = ART.verdigLight;
        ctx.lineWidth = 1.8;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(4, s * 4.2);
          ctx.lineTo(17 + out * 8, s * 7.5);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }
}
