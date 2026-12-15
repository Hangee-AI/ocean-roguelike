// 状态协同系统：燃烧 / 湿身 / 感电 / 冰霜 / 油污 / 碎裂
// 设计口径：状态本身只做"标记 + 低持续伤害"，真正的收益来自组合：
//   油污 + 火 → 点燃/爆燃；湿身 + 电 → 连锁；湿身 + 冰 → 冻结；冻结 + 重击 → 碎裂。
// 这是一个模块级单例：一局一个 Game，restart 时 reset 即可；不改变现有武器 update 签名。
import { STATUS } from './statusConfig.js';
import { fishDamageMul } from './content.js';
import { CONFIG } from './config.js';

const KILL_SRC = { burn: 'fire', chain: 'lightning', ignite: 'fire', shatter: 'frost', aoe: 'frost' };

class StatusSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.time = 0;
    this.pools = [];
    this.fx = [];
    this._textCd = new Map();
    this.stats = { ignite: 0, chain: 0, freeze: 0, shatter: 0, burnTicks: 0 };
  }

  // ── 对外：施加状态 ────────────────────────────────────────────────
  // type: burn | wet | shock | chill | oil | impact
  apply(f, type, ctx = {}) {
    if (!f || f.dead) return;
    if (ctx.playerId != null) f._statusPid = ctx.playerId;
    const mods = ctx.mods || {};
    if (type === 'wet') {
      const stacks = Math.min(STATUS.wet.maxStacks, (f.wetStacks || 0) + (ctx.stacks || 1));
      f.wetStacks = stacks;
      const extra = (stacks - 1) * STATUS.wet.stackTime;
      f.wetT = Math.max(f.wetT || 0, (STATUS.wet.time + extra) * (mods.wetMul || 1));
      return;
    }
    if (type === 'burn') {
      const hadOil = (f.oilT || 0) > 0;
      f.burnT = Math.max(f.burnT || 0, STATUS.burn.time * (ctx.evolved ? STATUS.burn.evoMul : 1));
      const dps = STATUS.burn.dps * (mods.burnMul || 1) * (ctx.evolved ? STATUS.burn.evoMul : 1);
      f.burnDps = Math.max(f.burnDps || 0, dps);
      if (f.burnTick == null) f.burnTick = 0;
      if (hadOil) this._text(ctx, '油助燃', 'burn-oil', '#ffb06a');
      // 火点进油污区：立刻引爆
      this.igniteAt(f.x, f.y, 24, ctx);
      return;
    }
    if (type === 'shock') {
      f.shockT = Math.max(f.shockT || 0, STATUS.shock.time);
      // 感电对湿身目标才导电；连锁伤害来自本次触发伤害
      if ((f.wetT || 0) > 0) this._chain(f, ctx);
      return;
    }
    if (type === 'chill') {
      f.chillT = Math.max(f.chillT || 0, STATUS.chill.time);
      f.chillEvo = ctx.evolved ? 1 : 0;
      if ((ctx.slowT || 0) > 0) f.slowT = Math.max(f.slowT || 0, ctx.slowT);
      return;
    }
    if (type === 'oil') {
      f.oilT = Math.max(f.oilT || 0, STATUS.oil.time * (mods.oilMul || 1));
      f.slowT = Math.max(f.slowT || 0, STATUS.oil.slowT);
      if ((f.burnT || 0) > 0) {
        f.burnDps = Math.max(f.burnDps || 0, STATUS.burn.dps * STATUS.burn.oilMul * (mods.burnMul || 1));
        this._text(ctx, '油助燃', 'oil-burn', '#ffb06a');
        this.igniteAt(f.x, f.y, 24, ctx);
      }
      return;
    }
    if (type === 'impact') {
      this._shatter(f, ctx);
      return;
    }
  }

  // 重击命中冻结目标 → 碎裂（额外伤害 + 小范围冰爆）
  _shatter(f, ctx) {
    if ((f.frozenT || 0) <= 0) return;
    const dmg = ctx.damage || 0;
    if (dmg < STATUS.shatter.threshold) return;
    const mods = ctx.mods || {};
    const mul = (STATUS.shatter.dmgMul - 1) * (mods.shatterMul || 1) * (ctx.evolved ? STATUS.shatter.evoMul : 1);
    if (mul > 0) this._hitFish(f, dmg * mul, ctx, KILL_SRC.shatter, false);
    f.frozenT = 0;
    f.freezeMeter = 0;
    this.stats.shatter++;
    this._text(ctx, '碎冰', 'shatter', '#dff8ff');
    this._fx({ kind: 'shatter', x: f.x, y: f.y, r: STATUS.shatter.aoe, life: 0.4 });
    // 冰爆波及周围：不再连锁碎裂，避免滚雪球
    const fishes = ctx.fishes || [];
    for (const o of fishes) {
      if (o === f || o.dead) continue;
      const rr = STATUS.shatter.aoe + (o.radius || 0);
      if ((o.x - f.x) ** 2 + (o.y - f.y) ** 2 > rr * rr) continue;
      this._hitFish(o, STATUS.shatter.aoeDmg, ctx, KILL_SRC.aoe, false);
    }
  }

  // 感电连锁：以湿身目标为导体，跳到附近鱼；湿身目标可继续传导一跳
  _chain(start, ctx) {
    const fishes = ctx.fishes || [];
    if (!fishes.length) return;
    const mods = ctx.mods || {};
    const radius = STATUS.shock.chainRadius * (ctx.evolved ? STATUS.shock.evoRadius : 1) * (mods.chainMul || 1);
    const max = STATUS.shock.chainMax + (ctx.evolved ? STATUS.shock.evoChain : 0) + (mods.chainExtra || 0);
    const base = Math.max(1, ctx.damage || 0);
    const hit = new Set([start]);
    let frontier = [start];
    let total = 0, wave = 0;
    while (frontier.length && total < max && wave < 2) {
      const next = [];
      for (const src of frontier) {
        const cand = [];
        for (const o of fishes) {
          if (o.dead || hit.has(o)) continue;
          const d2 = (o.x - src.x) ** 2 + (o.y - src.y) ** 2;
          if (d2 > radius * radius) continue;
          cand.push({ o, d2, wet: (o.wetT || 0) > 0 ? 0 : 1 });
        }
        cand.sort((a, b) => a.wet - b.wet || a.d2 - b.d2);
        for (const c of cand) {
          if (total >= max) break;
          hit.add(c.o);
          total++;
          const f = c.o;
          const mul = STATUS.shock.chainMul * Math.pow(STATUS.shock.chainFalloff, total - 1);
          this._hitFish(f, base * mul, ctx, KILL_SRC.chain, true);
          f.shockT = Math.max(f.shockT || 0, STATUS.shock.time);
          this._fx({ kind: 'chain', x: src.x, y: src.y, x2: f.x, y2: f.y, life: 0.22, seed: Math.random() * 9 });
          // 只有湿身目标能继续把电导出去
          if ((f.wetT || 0) > 0 && wave < 1) next.push(f);
        }
      }
      frontier = next;
      wave++;
    }
    if (total > 0) {
      this.stats.chain++;
      this._text({ ...ctx, x: start.x, y: start.y }, `感电连锁 ×${total}`, 'chain', '#9fe8ff');
    }
  }

  // 油污区：由进化水雷留下；火焰靠近/带火鱼进入时引爆
  spawnOil(x, y, r = STATUS.oil.evoPoolR, life = STATUS.oil.evoPoolTime, ctx = {}) {
    this.pools.push({
      x, y, r, t: life, life, tick: 0,
      seed: Math.random() * 6.28,
      playerId: ctx.playerId,
      igniteR: STATUS.oil.poolIgniteR,
    });
    this._fx({ kind: 'oilslick', x, y, r, life: 0.6 });
  }

  igniteAt(x, y, r, ctx = {}) {
    if (!this.pools.length) return;
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      const rr = r + p.r * 0.9;
      if ((p.x - x) ** 2 + (p.y - y) ** 2 > rr * rr) continue;
      this.pools.splice(i, 1);
      this._ignitePool(p, ctx);
    }
  }

  _ignitePool(p, ctx) {
    this.stats.ignite++;
    const fishes = ctx.fishes || [];
    const events = ctx.events || [];
    const pid = p.playerId != null ? p.playerId : (ctx.playerId != null ? ctx.playerId : 0);
    const ictx = { ...ctx, playerId: pid, fishes, events, x: p.x, y: p.y };
    for (const f of fishes) {
      if (f.dead) continue;
      const rr = STATUS.oil.igniteRadius + (f.radius || 0);
      if ((f.x - p.x) ** 2 + (f.y - p.y) ** 2 > rr * rr) continue;
      this._hitFish(f, STATUS.oil.igniteDmg, ictx, KILL_SRC.ignite, true);
      if (!f.dead) {
        f.burnT = Math.max(f.burnT || 0, STATUS.oil.igniteBurn);
        f.burnDps = Math.max(f.burnDps || 0, STATUS.burn.dps * STATUS.burn.oilMul);
        f.oilT = 0;
      }
    }
    this._text(ictx, '油污爆燃', 'oilfire', '#ffb06a');
    this._fx({ kind: 'oilfire', x: p.x, y: p.y, r: STATUS.oil.igniteRadius, life: 0.55, seed: Math.random() * 9 });
  }

  // ── 每帧结算：燃烧跳伤 / 冻结核 / 油污区 ─────────────────────────
  update(dt, fishes, events = []) {
    this.time += dt;
    const cBurn = STATUS.burn, cOil = STATUS.oil, cChill = STATUS.chill;
    for (const f of fishes) {
      if (f.dead) continue;
      // 湿身衰减
      if ((f.wetT || 0) > 0) {
        f.wetT -= dt;
        if (f.wetT <= 0) { f.wetT = 0; f.wetStacks = 0; }
      }
      // 燃烧：低持续伤害；有油污时放大并加速烧掉油污
      if ((f.burnT || 0) > 0) {
        f.burnT -= dt;
        f.burnTick = (f.burnTick || 0) + dt;
        const oil = (f.oilT || 0) > 0;
        const dps = (f.burnDps || cBurn.dps) * (oil ? cBurn.oilMul : 1);
        while (f.burnTick >= cBurn.tick) {
          f.burnTick -= cBurn.tick;
          this._hitFish(f, dps * cBurn.tick, { events, fishes, playerId: f._statusPid }, KILL_SRC.burn, false);
          this.stats.burnTicks++;
          if (f.dead) break;
        }
        if (oil) f.oilT = Math.max(0, f.oilT - dt * cBurn.oilBurnMul);
        if (f.burnT <= 0) { f.burnT = 0; f.burnDps = 0; }
      }
      // 冰霜：湿身目标累积冻结；离开寒潮后缓慢回退
      if ((f.chillT || 0) > 0) {
        f.chillT -= dt;
        if ((f.wetT || 0) > 0) {
          const rate = (cChill.freezeRate + cChill.wetStackRate * ((f.wetStacks || 1) - 1))
            * (f.chillEvo ? cChill.evoRate : 1);
          f.freezeMeter = (f.freezeMeter || 0) + dt * rate;
        } else {
          f.freezeMeter = Math.max(0, (f.freezeMeter || 0) - dt * cChill.decay);
        }
        if (f.freezeMeter >= 1 && (f.frozenT || 0) <= 0) {
          f.frozenT = cChill.freezeTime;
          f.freezeMeter = 0;
          f.wetT = 0; f.wetStacks = 0;
          f.chillT = 0;
          f.vx = 0; f.vy = 0;
          this.stats.freeze++;
          this._text({ x: f.x, y: f.y, events }, '冻结', 'freeze', '#bfe8ff');
          this._fx({ kind: 'freeze', x: f.x, y: f.y, r: (f.radius || 10) * 2.6, life: 0.45 });
        }
      } else if ((f.freezeMeter || 0) > 0) {
        f.freezeMeter = Math.max(0, f.freezeMeter - dt * cChill.decay);
      }
      // 油污：减速 + 可以被火点着
      if ((f.oilT || 0) > 0) {
        f.oilT -= dt;
        f.slowT = Math.max(f.slowT || 0, cOil.slowT);
        if ((f.burnT || 0) > 0) this.igniteAt(f.x, f.y, 24, { events, fishes, playerId: f._statusPid });
        if (f.oilT <= 0) f.oilT = 0;
      }
      // 感电只作为导电标记，不独立跳伤
      if ((f.shockT || 0) > 0) f.shockT = Math.max(0, f.shockT - dt);
    }
    // 油污区：刷新鱼身上的油污；区内有火 → 引爆
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      p.t -= dt;
      p.tick -= dt;
      if (p.t <= 0) { this.pools.splice(i, 1); continue; }
      if (p.tick > 0) {
        // 即使没到刷新 tick，也检查火源
        for (const f of fishes) {
          if (f.dead || (f.burnT || 0) <= 0) continue;
          const rr = p.r * 0.9 + (f.radius || 0);
          if ((f.x - p.x) ** 2 + (f.y - p.y) ** 2 <= rr * rr) {
            this.pools.splice(i, 1);
            this._ignitePool(p, { events, fishes, playerId: p.playerId });
            break;
          }
        }
        continue;
      }
      p.tick = cOil.poolTick;
      let burningInside = false;
      for (const f of fishes) {
        if (f.dead) continue;
        const rr = p.r + (f.radius || 0);
        if ((f.x - p.x) ** 2 + (f.y - p.y) ** 2 > rr * rr) continue;
        f.oilT = Math.max(f.oilT || 0, STATUS.oil.time);
        f.slowT = Math.max(f.slowT || 0, cOil.slowT);
        if ((f.burnT || 0) > 0) burningInside = true;
      }
      if (burningInside) {
        this.pools.splice(i, 1);
        this._ignitePool(p, { events, fishes, playerId: p.playerId });
      }
    }
    // 特效计时
    for (let i = this.fx.length - 1; i >= 0; i--) {
      this.fx[i].t -= dt;
      if (this.fx[i].t <= 0) this.fx.splice(i, 1);
    }
    if (this.fx.length > 80) this.fx.splice(0, this.fx.length - 80);
  }

  // ── 内部：伤害 / 文本 / 特效 ─────────────────────────────────────
  _hitFish(f, dmg, ctx, src, fromStatus) {
    if (!f || f.dead) return false;
    const real = Math.max(1, Math.round(dmg * fishDamageMul(f)));
    f.hp -= real;
    f.hitFlash = 1;
    if (f._statusPid == null && ctx && ctx.playerId != null) f._statusPid = ctx.playerId;
    const events = (ctx && ctx.events) || [];
    const pid = ctx && ctx.playerId != null ? ctx.playerId : 0;
    if (f.hp <= 0) {
      f.dead = true;
      events.push({
        type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
        playerId: pid, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: real, src,
      });
    } else {
      events.push({ type: 'hit', x: f.x, y: f.y, damage: real, src });
    }
    return true;
  }

  _text(ctx, text, key, color) {
    if (!ctx || !ctx.events) return;
    const last = this._textCd.get(key);
    if (last != null && this.time - last < STATUS.text.cd) return;
    this._textCd.set(key, this.time);
    ctx.events.push({
      type: 'statusText',
      x: ctx.x != null ? ctx.x : 0,
      y: ctx.y != null ? ctx.y : 0,
      text, color: color || '#e8f6f7',
    });
  }

  _fx(o) {
    o.t = o.life;
    // 同类高频特效上限：连锁电弧最多 10 条，超出丢最旧的，避免整屏白线。
    if (o.kind === 'chain') {
      let n = 0;
      for (const f of this.fx) if (f.kind === 'chain') n++;
      if (n >= 10) {
        const i = this.fx.findIndex((f) => f.kind === 'chain');
        if (i >= 0) this.fx.splice(i, 1);
      }
    }
    this.fx.push(o);
  }

  // ── 渲染：油污区（鱼下方）与组合特效（鱼上方） ────────────────────
  renderGround(ctx, cam) {
    for (const p of this.pools) {
      const x = p.x - cam.x, y = p.y - cam.y;
      const k = Math.max(0, Math.min(1, p.t / p.life));
      ctx.save();
      // 油膜：深色椭圆 + 冷色虹边，读成"水面一层油"
      ctx.globalAlpha = 0.14 + 0.16 * k;
      ctx.fillStyle = '#090b10';
      ctx.beginPath();
      ctx.ellipse(x, y, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.22 + 0.16 * k;
      ctx.strokeStyle = '#6a5aa0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(x, y, p.r * 0.94, p.r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      // 少量油泡：小圆点缓慢漂
      ctx.globalAlpha = 0.3 * k;
      for (let i = 0; i < 4; i++) {
        const a = p.seed + i * 1.7 + this.time * 0.35;
        const rr = p.r * (0.2 + 0.5 * ((i * 0.37) % 1));
        ctx.fillStyle = i % 2 ? '#8a7ac0' : '#4a4268';
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.5, 1.8 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  renderFx(ctx, cam, anchor = null) {
    for (const fx of this.fx) {
      const k = Math.max(0, Math.min(1, fx.t / fx.life));
      ctx.save();
      if (fx.kind === 'chain') {
        // 中心抑制：电弧经过船体附近时压低亮度，船体和敌人轮廓优先
        const sx = anchor ? anchor.x - cam.x : cam.viewW / 2;
        const sy = anchor ? anchor.y - cam.y : cam.viewH / 2;
        const mx = ((fx.x + fx.x2) / 2) - cam.x;
        const my = ((fx.y + fx.y2) / 2) - cam.y;
        const near = 0.42 + 0.58 * Math.min(1, Math.hypot(mx - sx, my - sy) / 140);
        this._drawBolt(ctx, fx.x - cam.x, fx.y - cam.y, fx.x2 - cam.x, fx.y2 - cam.y, k, fx.seed, near);
      } else if (fx.kind === 'oilfire') {
        const x = fx.x - cam.x, y = fx.y - cam.y;
        const age = 1 - k;
        ctx.globalAlpha = 0.55 * k;
        ctx.strokeStyle = '#ff9a4a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(x, y, fx.r * (0.2 + 0.8 * age), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.4 * k;
        ctx.fillStyle = '#ffb056';
        for (let i = 0; i < 5; i++) {
          const a = (fx.seed || 0) + i * 1.26;
          const px = x + Math.cos(a) * fx.r * 0.32 * age;
          const py = y + Math.sin(a) * fx.r * 0.2 * age;
          const h = 10 + 20 * k;
          ctx.beginPath();
          ctx.moveTo(px - 4, py);
          ctx.quadraticCurveTo(px, py - h * 0.7, px + 4, py);
          ctx.closePath();
          ctx.fill();
        }
      } else if (fx.kind === 'freeze' || fx.kind === 'shatter') {
        const x = fx.x - cam.x, y = fx.y - cam.y;
        const age = 1 - k;
        const col = fx.kind === 'freeze' ? '#bfe8ff' : '#eafcff';
        ctx.globalAlpha = 0.55 * k;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, fx.r * (0.35 + 0.65 * age), 0, Math.PI * 2);
        ctx.stroke();
        // 冰棱碎片：短线段向外崩开
        ctx.globalAlpha = 0.8 * k;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const a = i * (Math.PI / 3) + (fx.seed || 0) * 0.2;
          const r0 = fx.r * (0.2 + 0.5 * age);
          const r1 = r0 + 6 + 10 * k;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.7);
          ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1 * 0.7);
          ctx.stroke();
        }
      } else if (fx.kind === 'oilslick') {
        const x = fx.x - cam.x, y = fx.y - cam.y;
        const age = 1 - k;
        ctx.globalAlpha = 0.35 * k;
        ctx.strokeStyle = '#7a6ab0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, y, fx.r * (0.3 + 0.7 * age), fx.r * 0.55 * (0.3 + 0.7 * age), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawBolt(ctx, x1, y1, x2, y2, k, seed, near = 1) {
    const fade = k * k * near; // 存在时间衰减 + 中心抑制
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.52 * fade;
    ctx.strokeStyle = '#2b7fa8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      const j = (i === 0 || i === 5) ? 0 : 1;
      ctx.lineTo(
        x1 + (x2 - x1) * t + Math.sin(seed + i * 2.1) * 8 * j,
        y1 + (y2 - y1) * t + Math.cos(seed + i * 1.7) * 8 * j
      );
    }
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.globalAlpha = 0.68 * fade;
    ctx.strokeStyle = '#eafaff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

export const statusSystem = new StatusSystem();
export function applyStatus(f, type, ctx) { return statusSystem.apply(f, type, ctx); }
