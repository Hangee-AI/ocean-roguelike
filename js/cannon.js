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
    this.variant = 'base';  // P21-02 branch: 裂浪重炮（只朝鱼多的一舷、贯穿震湿）
    this._pairSide = 1;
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
    this._burnPool = [];
  }

  _recycle(pool, obj, cap) {
    if (obj && pool.length < cap) pool.push(obj);
  }

  setLevel(lv) {
    this.level = Math.max(1, Math.min(CONFIG.weapons.broadside.maxLevel, lv));
  }

  evolve(variant = 'base') {
    this.evolved = true;
    this.variant = variant === 'branch' ? 'branch' : 'base';
  }

  get interval() {
    const w = CONFIG.weapons.broadside;
    const branch = this.evolved && this.variant === 'branch';
    const base = w.interval[this.level - 1];
    const tuned = base * (this.intervalMul || 1) * (this.ship.cdMul || 1);
    // P21-02 分支射速与 P21-08 潮涌射速叠加（潮涌结束即恢复）
    const surgeK = (this.ship.surgeT || 0) > 0
      ? Math.max(0.5, (CONFIG.surge && CONFIG.surge.fireRateMul) || 0.72) : 1;
    if (!this.evolved) return tuned * surgeK;
    const evoInterval = branch ? tuned * (CONFIG.evolution.evoBroadsideBranchIntervalMul || 1.25) : tuned * 0.78;
    return evoInterval * surgeK;
  }

  get damage() {
    const w = CONFIG.weapons.broadside;
    const branch = this.evolved && this.variant === 'branch';
    const base = w.damage[this.level - 1] + (this.damageAdd || 0);
    return base * (1 + (this.damageBuff || 0)) * (branch ? (CONFIG.evolution.evoBroadsideBranchDmg || 2.35) : 1);
  }

  // 冲阵炮闸等改造触发的一轮额外齐射（走当前舷炮形态，不改装填计时）
  extraVolley(events) {
    this._fire(events, false, null);
  }

  // targets：PvP 决战期的可命中敌船（player 对象）；传 null 表示只打鱼
  update(dt, fishes, events, targets = null) {
    const c = CONFIG.cannon;
    this._killFeed = 0;
    this.timer -= dt;
    const sailRide = this.ship.shipRule === 'sail_riding' && this.ship.riding;
    if (this.timer <= 0) {
      this.timer = this.interval;
      this._fire(events, false, fishes);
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
          this._fire(events, true, fishes);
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
          const rr = c.bulletRadius * (b.heavy ? (CONFIG.evolution.evoBroadsideBranchHitMul || 1.7) : 1) + f.radius;
          if (dx * dx + dy * dy < rr * rr) {
            if (b.heavy) {
              if (b.hitSet && b.hitSet.has(f)) continue;
              if (!b.hitSet) b.hitSet = new Set();
              b.hitSet.add(f);
              this._heavyHit(b, f, events, fishes);
              // P21-08 潮涌穿透同样作用于分支重弹：剩余穿透次数 > 0 时继续飞
              if ((b.pierceLeft || 0) > 0) {
                b.pierceLeft -= 1;
                this._explode(b.x, b.y, b.damage, fishes, events, !!b.follow);
                continue;
              }
              b.pierce = (b.pierce || 0) - 1;
              if (b.pierce < 0) dead = true;
              break;
            }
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
      if (p.t <= 0) {
        this.burning.splice(i, 1);
        this._recycle(this._burnPool, p, 128);
        continue;
      }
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

  // 裂浪重炮：重炮弹贯穿命中即震退并打湿，落点掀起一圈小范围震爆（不引燃火墙）
  _heavyHit(b, f, events, fishes = null) {
    const c = CONFIG.cannon;
    const evo = CONFIG.evolution || {};
    const dmg = b.damage;
    applyStatus(f, 'wet', {
      stacks: 1, events, playerId: this.ship.playerId,
      mods: this.ship.statusMods, x: f.x, y: f.y,
    });
    f.hp -= dmg * fishDamageMul(f);
    f.hitFlash = 1;
    f.slowT = Math.max(f.slowT || 0, evo.evoBroadsideBranchSlow || 0.6);
    const ang = Math.atan2(b.vy, b.vx);
    const ks = this.ship.knockScale == null ? 1 : this.ship.knockScale;
    if (!f.knockImmune) {
      f.x += Math.cos(ang) * (evo.evoBroadsideBranchKnock || 34) * ks;
      f.y += Math.sin(ang) * (evo.evoBroadsideBranchKnock || 34) * ks;
    }
    // 落点震爆：重炮在鱼群里掀开一片，避免单侧窄线在无道具局清不动群
    const spR = evo.evoBroadsideBranchSplashR || 60;
    const spK = evo.evoBroadsideBranchSplash || 0.35;
    if (fishes && spK > 0) {
      for (const o of fishes) {
        if (!o || o === f || o.dead) continue;
        const ox = o.x - f.x, oy = o.y - f.y;
        const rr = spR + (o.radius || 0);
        if (ox * ox + oy * oy > rr * rr) continue;
        applyStatus(o, 'wet', {
          stacks: 1, events, playerId: this.ship.playerId,
          mods: this.ship.statusMods, x: o.x, y: o.y,
        });
        const sd = dmg * spK;
        o.hp -= sd * fishDamageMul(o);
        o.hitFlash = 1;
        o.slowT = Math.max(o.slowT || 0, 0.4);
        if (!o.knockImmune) {
          const d = Math.hypot(ox, oy) || 1;
          o.x += (ox / d) * 12 * ks;
          o.y += (oy / d) * 12 * ks;
        }
        if (o.hp <= 0) {
          o.dead = true;
          events.push({ type: 'kill', x: o.x, y: o.y, score: CONFIG.fish.score, playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[o.kind] || {}).xp || 1, kind: o.kind, damage: sd, src: 'cannonBranch' });
        } else {
          events.push({ type: 'hit', x: o.x, y: o.y, damage: sd, src: 'cannonBranch' });
        }
      }
    }
    const bl = this._blastPool.pop() || {};
    bl.x = b.x; bl.y = b.y; bl.t = c.blastTime; bl.r = spR;
    this.blasts.push(bl);
    if (f.hp <= 0 && !f.dead) {
      f.dead = true;
      events.push({ type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: dmg, src: 'cannonBranch' });
    } else {
      events.push({ type: 'hit', x: f.x, y: f.y, damage: dmg, src: 'cannonBranch' });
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
      // 燃烧海面同屏上限 128 片（常态到不了）；对象池复用避免每发炮弹新建
      while (this.burning.length >= 128) {
        this._recycle(this._burnPool, this.burning.shift(), 128);
      }
      const bp = this._burnPool.pop() || {};
      bp.x = x; bp.y = y; bp.t = CONFIG.evolution.burnTime; bp.tick = 0; bp.seed = Math.random() * 6.28;
      this.burning.push(bp);
      // 火落进油污区 → 整个油区爆燃
      statusSystem.igniteAt(x, y, c.splashRadius + 40, {
        events, fishes, playerId: this.ship.playerId,
      });
    }
  }

  _fire(events, isFollow = false, fishes = null) {
    const c = CONFIG.cannon;
    const w = CONFIG.weapons.broadside;
    const evo = CONFIG.evolution;
    const s = this.ship;
    const branch = this.evolved && this.variant === 'branch';
    let sides = [-1, 1];
    let shots = this.evolved ? evo.fan : w.shots[this.level - 1];
    let spread = this.evolved ? evo.fanSpread : w.spread;
    let speed = c.bulletSpeed;
    if (branch) {
      shots = evo.evoBroadsideBranchShots || 1;
      spread = evo.evoBroadsideBranchSpread || 0;
      speed = c.bulletSpeed * (evo.evoBroadsideBranchSpeedMul || 1.3);
      // 裂浪重炮：只看鱼多的那一舷；两舷一样多时左右轮换
      let left = 0, right = 0;
      const range = 320;
      if (fishes) {
        const nx = -Math.sin(s.angle), ny = Math.cos(s.angle);
        for (const f of fishes) {
          if (f.dead) continue;
          const dx = f.x - s.x, dy = f.y - s.y;
          if (dx * dx + dy * dy > range * range) continue;
          if (dx * nx + dy * ny < 0) left++; else right++;
        }
      }
      if (left || right) {
        if (left > right) sides = [-1];
        else if (right > left) sides = [1];
        else {
          this._pairSide = -(this._pairSide || 1);
          sides = [this._pairSide];
        }
      }
    }

    for (const side of sides) {
      const baseA = s.angle + side * Math.PI / 2;
      const bx = s.x + Math.cos(baseA) * s.radius * 1.1;
      const by = s.y + Math.sin(baseA) * s.radius * 1.1;
      for (let i = 0; i < shots; i++) {
        const off = shots === 1 ? 0 : (i / (shots - 1) - 0.5) * spread * 2;
        const a = baseA + off;
        const b = this._bulletPool.pop() || {};
        b.x = bx; b.y = by;
        b.vx = Math.cos(a) * speed;
        b.vy = Math.sin(a) * speed;
        b.life = c.bulletLife * (this.ship.rangeMul || 1);
        b.damage = this.damage;
        b.follow = isFollow;
        b.heavy = branch;
        b.pierce = branch ? (evo.evoBroadsideBranchPierce || 4) : 0;
        b.hitSet = branch ? new Set() : null;
        b.pierceLeft = (s.surgeT || 0) > 0 ? ((CONFIG.surge && CONFIG.surge.pierceAdd) || 1) : 0;
        b.lastHit = null;
        this.bullets.push(b);
      }
      const mf = this._flashPool.pop() || {};
      mf.x = bx; mf.y = by; mf.angle = baseA; mf.t = c.muzzleFlashTime;
      mf.surge = (s.surgeT || 0) > 0;
      mf.heavy = branch;
      this.flashes.push(mf);
    }
    // 一次齐射只报一声（音效层再限频），不按炮弹数量叠音；带 playerId 用于开火镜头反馈
    events.push({ type: 'cannon', x: s.x, y: s.y, playerId: s.playerId, branch });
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
        r: c.bulletRadius, follow: !!b.follow, evolved: !!this.evolved, heavy: !!b.heavy,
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
      const hvy = !!f.heavy;
      for (let i = 0; i < (hvy ? 4 : 3); i++) {
        const rr = ((hvy ? 5.6 : 4.6) + out * (hvy ? 12 : 8.5) + i * 2.2) * (0.85 + i * 0.12) * sq;
        const ox = 7 + out * (hvy ? 19 : 14) + i * 5;
        const oy = Math.sin(f.t * 17 + i * 2.3) * (1.2 + i * 0.8) * out;
        ctx.globalAlpha = k * (0.30 - i * (hvy ? 0.05 : 0.06)) * (f.surge ? 1.35 : 1);
        ctx.fillStyle = hvy ? (i === 0 ? '#dff6ff' : '#8fb8c8') : (i === 0 ? '#b8b2a4' : '#918c80');
        ctx.beginPath();
        ctx.arc(ox, oy, rr, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = k * (0.15 - i * 0.03);
        ctx.fillStyle = hvy ? '#f0fcff' : '#d8d2c4';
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
