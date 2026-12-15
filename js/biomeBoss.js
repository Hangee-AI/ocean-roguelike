// 五海域专属终局（本轮新增）：每张地图一只，攻击方式绑该图地形机制。
//   珊瑚礁湖 reef    → 珊瑚礁母：立起珊瑚礁柱封路 + 扇形礁刺
//   冰裂海峡 ice     → 冰海巨鲸：浮冰掩体 + 直线破冰冲锋（撞冰僵直）
//   渔村浅滩 village → 焚村海妖：点燃渔屋 + 火圈落点
//   沉船墓场 graveyard → 沉船缝合怪：残骸挡弹 + 三线舷炮
//   深渊裂谷 trench  → 裂谷之喉：吸力拖船 + 落石 + 环形冲击
// 数值全部在 js/content.js（本轮新开），不动 config.js 的定稿平衡。
import { CONFIG } from './config.js';
import { BIOME_BOSSES } from './content.js';
import { ISLES_GOLD } from './islesgold.js';

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// 地图生物群系键 → BOSS 行为原型（攻击/预警分支按原型走）
const ARCHETYPE = { reef: 'reef', ice: 'glacier', village: 'pyre', graveyard: 'wrecklord', trench: 'trench' };

export class BiomeBoss {
  constructor(map, rand, biome) {
    this.map = map;
    this.rand = rand;
    this.type = BIOME_BOSSES[biome] ? biome : 'reef';
    this.archetype = ARCHETYPE[this.type] || 'reef';
    this.def = BIOME_BOSSES[this.type];
    this.active = false;
    this.done = false;
    this.killed = false;
    this.state = 'idle';       // idle → rise → telegraph → strike → recover … → leave / dead
    this.timer = 0;
    this.time = 0;
    this.x = map.center.x;
    this.y = map.center.y;
    this.angle = 0;
    this.aim = 0;
    this.hp = this.def.hp;
    this.maxHp = this.def.hp;
    this.cyclesLeft = this.def.cycles;
    this.spawnT = 0;
    this.pendingShake = 0;
    this.enraged = false;
    this.rageFxT = 0;
    this.tier = 'high';
    this._hintedRecover = false;
    this.volleyFx = 0;
    this.rocksAdded = [];
    this.wreckMoves = [];
    this.fires = [];
    this.falls = [];
    this.hurtT = 0;
    this.charge = null;
    this.chargeHit = new Set();
    this.fireAt = [];
    this.rays = [];
  }

  get name() { return this.def.name; }
  get bossName() { return this.def.name; }
  get dead() { return this.killed; }

  // ── 上涌 ──
  spawn(anchor) {
    const d = this.def;
    this.active = true;
    this.done = false;
    this.state = 'rise';
    this.timer = d.riseTime;
    this.x = anchor ? anchor.x : this.map.center.x;
    this.y = anchor ? anchor.y : this.map.center.y;
    this.hp = d.hp;
    this.cyclesLeft = d.cycles;
    this.killed = false;
    this.enraged = false;
    this.spawnT = 0;
    this._hintedRecover = false;
    this.rageFxT = 0;
    this.aim = 0;
    this.charge = null;
    this.fires.length = 0;
    this.falls.length = 0;
    this.wreckMoves.length = 0;
    this._clearTerrain();
    this._setupTerrain();
    eventsPush(this, {
      type: 'bossRise', x: this.x, y: this.y,
      name: this.def.name, bossType: this.type, enraged: false,
    });
    eventsPush(this, { type: 'banner', text: `${this.def.name}现身 · ${this.def.hint}`, color: this.def.color, long: true });
  }

  _setupTerrain() {
    if (this.type === 'ice') {
      const F = this.def.floes;
      for (let i = 0; i < F.n; i++) this._addFloe(i, F.n);
    } else if (this.type === 'reef') {
      this._spawnPillars(1);
    }
  }

  _clearTerrain() {
    // 未滑完的残骸直接归位到终点，避免 BOSS 离场后停在中途
    for (const m of this.wreckMoves) {
      m.L.x = m.tx;
      m.L.y = m.ty;
    }
    this.wreckMoves.length = 0;
    for (const rock of this.rocksAdded) {
      const i = this.map.rocks.indexOf(rock);
      if (i >= 0) this.map.rocks.splice(i, 1);
      const fx = this.map.fx;
      if (fx && fx.floes) {
        const j = fx.floes.indexOf(rock);
        if (j >= 0) fx.floes.splice(j, 1);
      }
    }
    this.rocksAdded.length = 0;
  }

  _addFloe(i, n) {
    const F = this.def.floes;
    const a = (i / Math.max(1, n)) * TWO_PI + this.rand() * 0.7;
    const rr = F.ring[0] + this.rand() * (F.ring[1] - F.ring[0]);
    const r = F.radius[0] + this.rand() * (F.radius[1] - F.radius[0]);
    const x = clamp(this.x + Math.cos(a) * rr, 90, this.map.width - 90);
    const y = clamp(this.y + Math.sin(a) * rr, 90, this.map.height - 90);
    const rock = {
      x, y, r, kind: 'ice', moss: 0, floe: true, fragile: true, hits: 0, bossTemp: true,
      shape: [0.9, 1.05, 0.86, 1.02, 0.92, 1.06],
      sx: 1.2, sy: 0.9, phase: this.rand() * TWO_PI,
      drift: {
        bx: x, by: y,
        ampX: 40 + this.rand() * 40, ampY: 18 + this.rand() * 24,
        spd: 0.09 + this.rand() * 0.05, ph: this.rand() * TWO_PI,
      },
    };
    this.map.rocks.push(rock);
    const fx = this.map.fx;
    if (fx && fx.floes) fx.floes.push(rock);
    this.rocksAdded.push(rock);
  }

  _spawnPillars(n) {
    const P = this.def.pillars;
    for (let i = 0; i < n; i++) {
      if (this.rocksAdded.filter((r) => r.coral).length >= P.max) return;
      let x = this.x, y = this.y;
      for (let tries = 0; tries < 8; tries++) {
        const a = this.rand() * TWO_PI;
        const rr = P.ring[0] + this.rand() * (P.ring[1] - P.ring[0]);
        x = clamp(this.x + Math.cos(a) * rr, 80, this.map.width - 80);
        y = clamp(this.y + Math.sin(a) * rr, 80, this.map.height - 80);
        let ok = true;
        for (const r of this.map.rocks) {
          if (Math.hypot(r.x - x, r.y - y) < r.r + P.radius + 26) { ok = false; break; }
        }
        if (ok) break;
      }
      const rock = {
        x, y, r: P.radius, kind: 'reef', moss: 0.6, coral: true, bossTemp: true,
        shape: [0.82, 1.04, 0.88, 1.0, 0.9, 1.08], sx: 0.85, sy: 1.1,
        phase: this.rand() * TWO_PI,
      };
      this.map.rocks.push(rock);
      this.rocksAdded.push(rock);
    }
  }

  // ── 主循环 ──
  update(dt, ships, events, time, anchor) {
    const d = this.def;
    this._events = events;
    this.time += dt;
    if (!this.active) {
      if (!this.done && time >= CONFIG.boss.at) this.spawn(anchor);
      return;
    }
    if (this.volleyFx > 0) this.volleyFx = Math.max(0, this.volleyFx - dt);
    if (this.rageFxT > 0) this.rageFxT = Math.max(0, this.rageFxT - dt);
    this.spawnT = Math.min(1, this.spawnT + dt / Math.max(0.01, d.riseTime));

    const alive = (ships || []).filter((s) => s && !s.wreck && s.hp > 0);
    this._updateTerrain(dt, alive, events);

    if (this.state === 'dead' || this.state === 'leave') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.active = false;
        this._clearTerrain();
      }
      return;
    }

    const target = nearest(alive, this.x, this.y);

    // 力竭窗口：只有贴近才能造成伤害（风险换输出）
    if (this.state === 'recover') {
      if (!this._hintedRecover) {
        this._hintedRecover = true;
        eventsPush(this, {
          type: 'banner',
          text: d.recoverLine || `${d.name}力竭 · 贴近核心输出（越近伤害越高）`,
          color: '#ffe0a0',
        });
      }
      for (const s of alive) {
        const dist = Math.hypot(s.x - this.x, s.y - this.y);
        if (dist < d.exhaustedRadius) {
          this.hp -= d.exhaustedDps * dt * (1 - (dist / d.exhaustedRadius) * 0.5);
        }
      }
      if (this.hp <= 0) return this._die(events);
      if (!this.enraged && this.hp <= this.maxHp * d.enrageAt) this._enrage(events, alive);
    }

    this.timer -= dt;
    switch (this.state) {
      case 'rise':
        if (this.timer <= 0) this._beginTelegraph(target);
        break;
      case 'telegraph':
        // 前摇期缓慢转向：把"打哪边"读出来
        if (target && this.archetype !== 'glacier') {
          const want = Math.atan2(target.y - this.y, target.x - this.x);
          const turn = d.turnSpeed * (this.enraged ? 1.35 : 1);
          this.aim = lerpAngle(this.aim, want, Math.min(1, dt * turn));
        }
        if (this.type === 'trench') this._pull(dt, alive);
        if (this.timer <= 0) this._beginStrike(events, alive, target);
        break;
      case 'strike':
        if (this.archetype === 'glacier') this._updateCharge(dt, alive, events);
        if (this.timer <= 0 && this.state === 'strike') this._endStrike(events);
        break;
      case 'recover':
        if (this.timer <= 0) {
          if (this.cyclesLeft > 0) this._beginTelegraph(target);
          else this._leave(events);
        }
        break;
    }
  }

  _beginTelegraph(target) {
    const d = this.def;
    this.state = 'telegraph';
    this.timer = this.enraged ? d.enrageTelegraph : d.telegraph;
    if (target) this.aim = Math.atan2(target.y - this.y, target.x - this.x);
    if (this.archetype === 'glacier') {
      // 锁定一条冲锋直线（前摇内不再转向，玩家可横切）
      this.charge = { angle: this.aim, sx: this.x, sy: this.y, traveled: 0, hitFloe: false };
      this.chargeHit.clear();
    } else if (this.archetype === 'pyre') {
      const F = d.fire;
      this.fireAt = [];
      const bx = target ? target.x : this.x + Math.cos(this.aim) * 280;
      const by = target ? target.y : this.y + Math.sin(this.aim) * 280;
      // 暴怒阶段多丢一圈火：海的这一夜没有退路，只有更密的落点
      const extra = this.type === 'village' ? ISLES_GOLD.boss.enrageExtraCircles : 0;
      const circles = F.circles + (this.enraged ? extra : 0);
      for (let i = 0; i < circles; i++) {
        const off = (i - (circles - 1) / 2) * F.spread;
        this.fireAt.push({
          x: clamp(bx + Math.cos(this.aim + Math.PI / 2) * off, 80, this.map.width - 80),
          y: clamp(by + Math.sin(this.aim + Math.PI / 2) * off, 80, this.map.height - 80),
        });
      }
    } else if (this.archetype === 'wrecklord') {
      const V = d.volley;
      this.rays = [];
      for (let i = 0; i < V.rays; i++) {
        this.rays.push(this.aim + (i - (V.rays - 1) / 2) * V.spread);
      }
    } else if (this.type === 'reef') {
      if (this.cyclesLeft === this.def.cycles) this._spawnPillars(1);
    } else if (this.type === 'trench') {
      this._spawnFalls();
    }
  }

  _beginStrike(events, alive, target) {
    const d = this.def;
    this.state = 'strike';
    this.timer = d.strike;
    this.pendingShake = d.shake;
    eventsPush(this, { type: 'bossSweep' });

    if (this.type === 'reef') {
      // 扇形礁刺：只打扇区内，外圈/背后安全
      const S = d.sector;
      for (const s of alive) {
        const dx = s.x - this.x, dy = s.y - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist < S.inner || dist > S.radius) continue;
        if (Math.abs(angDiff(Math.atan2(dy, dx), this.aim)) > S.arc) continue;
        this._hit(s, d.damage, events, 'boss');
      }
      this._spawnPillars(d.pillars.perCycle);
    } else if (this.archetype === 'glacier') {
      // 冲锋在 update 中逐帧结算
      this.charge = this.charge || { angle: this.aim, sx: this.x, sy: this.y, traveled: 0, hitFloe: false };
      this.charge.angle = this.aim;
      this.charge.sx = this.x;
      this.charge.sy = this.y;
      this.charge.traveled = 0;
      this.chargeHit.clear();
    } else if (this.archetype === 'pyre') {
      this._ignite(events);
    } else if (this.archetype === 'wrecklord') {
      this._volley(events, alive);
    } else if (this.type === 'trench') {
      this._ringStrike(events, alive);
    }
  }

  _endStrike(events) {
    const d = this.def;
    this.cyclesLeft--;
    let recover = d.recover;
    if (this.archetype === 'glacier' && this.charge && this.charge.hitFloe) recover += d.charge.stunRecover;
    this.state = 'recover';
    this.timer = recover;
    this._hintedRecover = false;
    if (this.archetype === 'glacier') this.charge = null;
  }

  _updateCharge(dt, alive, events) {
    const C = this.def.charge;
    const ch = this.charge;
    if (!ch) return;
    const step = C.speed * dt;
    this.x += Math.cos(ch.angle) * step;
    this.y += Math.sin(ch.angle) * step;
    ch.traveled += step;
    this.angle = ch.angle;
    this.pendingShake = Math.max(this.pendingShake, 3);
    // 撞船
    for (const s of alive) {
      if (this.chargeHit.has(s.playerId)) continue;
      const dist = Math.hypot(s.x - this.x, s.y - this.y);
      if (dist < 74 + s.radius) {
        this.chargeHit.add(s.playerId);
        this._hit(s, this.def.damage, events, 'boss');
        this.pendingShake = this.def.shake;
      }
    }
    // 撞浮冰：碎冰 + 自己僵直（地形反制：把 BOSS 引到浮冰上）
    for (const rock of this.map.rocks) {
      if (rock.kind !== 'ice' || rock.sunk) continue;
      if (Math.hypot(rock.x - this.x, rock.y - this.y) < rock.r + 60) {
        rock.sunk = true;
        ch.hitFloe = true;
        eventsPush(this, { type: 'pufferBoom', x: rock.x, y: rock.y, radius: 110 });
        eventsPush(this, { type: 'banner', text: '破冰撞上浮冰 · 巨鲸僵直', color: '#bfeaff' });
        this.pendingShake = 12;
        this._endStrike(events);
        return;
      }
    }
    if (ch.traveled >= C.length || this.x < 70 || this.y < 70
      || this.x > this.map.width - 70 || this.y > this.map.height - 70) {
      this._endStrike(events);
    }
  }

  _ignite(events) {
    const F = this.def.fire;
    const huts = (this.map.fx && this.map.fx.huts) || [];
    for (const c of this.fireAt) {
      this.fires.push({ x: c.x, y: c.y, r: F.radius, t: F.patchTime, max: F.patchTime });
      eventsPush(this, { type: 'pufferBoom', x: c.x, y: c.y, radius: F.radius });
      // 借火：落点附近的渔屋被点燃（mapbiome 会继续烧完掉补给，形成"风险即资源"）
      for (const L of huts) {
        if (!L.burnt && Math.hypot(L.x - c.x, L.y - c.y) < F.igniteHut) {
          L.burning = Math.max(4.2, L.burning || 0);
          L.burnMax = 4.2;
          L.burnAge = 0;
          L.spreadDone = false;
        }
      }
    }
  }

  _volley(events, alive) {
    const V = this.def.volley;
    this.volleyFx = 0.55;
    for (const s of alive) {
      for (const a of this.rays) {
        const ex = this.x + Math.cos(a) * V.length;
        const ey = this.y + Math.sin(a) * V.length;
        const d = pointSegDist(s.x, s.y, this.x, this.y, ex, ey);
        if (d > V.width * 0.5 + s.radius) continue;
        // 残骸挡弹：躲在残骸背后就安全（地形联动）
        if (V.blockers && this._rayBlocked(this.x, this.y, s.x, s.y)) continue;
        this._hit(s, this.def.damage, events, 'boss');
      }
    }
  }

  _ringStrike(events, alive) {
    const R = this.def.ring;
    for (const s of alive) {
      const dist = Math.hypot(s.x - this.x, s.y - this.y);
      if (dist >= R.inner && dist <= R.outer) this._hit(s, this.def.damage, events, 'boss');
    }
    eventsPush(this, { type: 'bossRage', x: this.x, y: this.y, name: this.def.name, bossType: this.type });
    this._spawnFalls();
  }

  _pull(dt, alive) {
    const P = this.def.pull;
    for (const s of alive) {
      const dx = this.x - s.x, dy = this.y - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist > P.radius || dist < 2) continue;
      const k = (1 - dist / P.radius) * P.force * (this.enraged ? 1.25 : 1) * dt;
      s.vx += (dx / dist) * k;
      s.vy += (dy / dist) * k;
    }
  }

  _spawnFalls() {
    const F = this.def.falls;
    for (let i = 0; i < F.n; i++) {
      const a = this.rand() * TWO_PI;
      const rr = 100 + this.rand() * 260;
      this.falls.push({
        x: clamp(this.x + Math.cos(a) * rr, 80, this.map.width - 80),
        y: clamp(this.y + Math.sin(a) * rr, 80, this.map.height - 80),
        r: F.radius, t: F.warning, max: F.warning, phase: this.rand() * TWO_PI,
      });
    }
  }

  _updateTerrain(dt, alive, events) {
    // 被拖拽的残骸：滑到新位置（渲染与挡弹共用同一坐标，1.1s 内到位）
    for (let i = this.wreckMoves.length - 1; i >= 0; i--) {
      const m = this.wreckMoves[i];
      m.t += dt;
      const k = Math.min(1, m.t / Math.max(0.01, m.dur));
      const e = 1 - (1 - k) * (1 - k);
      m.L.x = m.x0 + (m.tx - m.x0) * e;
      m.L.y = m.y0 + (m.ty - m.y0) * e;
      if (k >= 1) this.wreckMoves.splice(i, 1);
    }
    // 火圈：站在火里持续掉血（火圈会烧到渔屋，渔屋也会烧伤船）
    if (this.fires.length) {
      this.hurtT += dt;
      for (let i = this.fires.length - 1; i >= 0; i--) {
        const f = this.fires[i];
        f.t -= dt;
        for (const s of alive) {
          if (Math.hypot(s.x - f.x, s.y - f.y) < f.r + s.radius * 0.6) {
            s.hp -= this.def.fire.patchDps * dt * CONFIG.ship.dmgTaken;
          }
        }
        if (f.t <= 0) this.fires.splice(i, 1);
      }
      if (this.hurtT > 0.55 && alive.length) {
        this.hurtT = 0;
        eventsPush(this, { type: 'hit', x: this.x, y: this.y, damage: 1 });
      }
    }
    // 燃烧渔屋的贴身灼烧
    const huts = (this.map.fx && this.map.fx.huts) || [];
    for (const L of huts) {
      if (!(L.burning > 0)) continue;
      for (const s of alive) {
        if (Math.hypot(s.x - L.x, s.y - L.y) < 92 + s.radius) {
          s.hp -= 1.4 * dt * CONFIG.ship.dmgTaken;
        }
      }
    }
    // 裂谷落石：预警 → 落点范围伤
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i];
      f.t -= dt;
      if (f.t <= 0) {
        for (const s of alive) {
          if (Math.hypot(s.x - f.x, s.y - f.y) < f.r + s.radius) this._hit(s, this.def.damage, events, 'boss');
        }
        eventsPush(this, { type: 'pufferBoom', x: f.x, y: f.y, radius: f.r });
        this.falls.splice(i, 1);
      }
    }
  }

  _enrage(events, alive) {
    const d = this.def;
    this.enraged = true;
    this.rageFxT = 0.9;
    this.cyclesLeft += d.enrageCycles;
    if (this.type === 'reef') this._spawnPillars(1);
    else if (this.type === 'ice') this._addFloe(this.rocksAdded.length, 4);
    else if (this.type === 'village') this._igniteHutsNear(ISLES_GOLD.boss.enrageIgniteHuts);
    else if (this.type === 'graveyard') this._shiftWrecks();
    else if (this.type === 'trench') this._collapseRim(alive);
    this.pendingShake = d.shake;
    eventsPush(this, { type: 'bossRage', x: this.x, y: this.y, name: d.name, bossType: this.type });
    eventsPush(this, {
      type: 'banner',
      text: d.enrageLine || `${d.name}暴怒 · 攻势更急`,
      color: '#ff7a5c', long: true,
    });
  }

  // 沉船缝合怪暴怒：铁链绞紧，最近的残骸被拖离原位——旧掩体挪位，炮线重新洗牌
  _shiftWrecks() {
    const G = this.def.wrecks;
    if (!G) return;
    const wrecks = ((this.map.fx && this.map.fx.wrecks) || [])
      .filter((L) => L && !L.salvaged && !(L.salvageT > 0));
    wrecks.sort((a, b) => Math.hypot(a.x - this.x, a.y - this.y) - Math.hypot(b.x - this.x, b.y - this.y));
    const pick = wrecks.slice(0, G.n);
    for (let i = 0; i < pick.length; i++) {
      const L = pick[i];
      const dir = i % 2 ? 1 : -1;
      const dx = L.x - this.x, dy = L.y - this.y;
      const rr = Math.hypot(dx, dy) || 1;
      const a = Math.atan2(dy, dx) + dir * G.swing;
      const nr = clamp(rr * G.push, 180, 620);
      const tx = clamp(this.x + Math.cos(a) * nr, 100, this.map.width - 100);
      const ty = clamp(this.y + Math.sin(a) * nr, 100, this.map.height - 100);
      this.wreckMoves.push({ L, x0: L.x, y0: L.y, tx, ty, t: 0, dur: G.tween });
      eventsPush(this, { type: 'pufferBoom', x: tx, y: ty, radius: G.splash });
    }
    if (pick.length) this.pendingShake = Math.max(this.pendingShake, G.shake);
  }

  // 裂谷之喉暴怒：吸力加重，沟缘塌下几块岩体——多了掩体，也多了卡位
  _collapseRim(alive) {
    const C = this.def.collapse;
    if (!C) return;
    const T = (this.map.fx && this.map.fx.trench) || this.map.trench;
    const cx = T ? T.x : this.x;
    const cy = T ? T.y : this.y;
    const rim = T ? T.r1 : 320;
    for (let i = 0; i < C.n; i++) {
      let x = this.x, y = this.y, ok = false;
      for (let tries = 0; tries < 12 && !ok; tries++) {
        const a = this.rand() * TWO_PI;
        const rr = rim * (C.ring[0] + this.rand() * (C.ring[1] - C.ring[0]));
        x = clamp(cx + Math.cos(a) * rr, 90, this.map.width - 90);
        y = clamp(cy + Math.sin(a) * rr, 90, this.map.height - 90);
        ok = true;
        for (const r of this.map.rocks) {
          if (Math.hypot(r.x - x, r.y - y) < r.r + C.radius + 34) { ok = false; break; }
        }
        if (ok) {
          for (const s of alive || []) {
            if (Math.hypot(s.x - x, s.y - y) < C.radius + C.minShip) { ok = false; break; }
          }
        }
      }
      if (!ok) continue;
      const rock = {
        x, y, r: C.radius, kind: 'basalt', moss: 0.2, bossTemp: true,
        shape: [0.86, 1.06, 0.9, 1.0, 0.88, 1.08], sx: 1.0, sy: 1.02,
        phase: this.rand() * TWO_PI,
      };
      this.map.rocks.push(rock);
      this.rocksAdded.push(rock);
      eventsPush(this, { type: 'pufferBoom', x, y, radius: C.radius * 2.2 });
    }
    this.pendingShake = Math.max(this.pendingShake, C.shake);
  }

  // 焚村海妖暴怒时，把附近还立着的渔屋再点一遍：阶段变化直接改写战场
  _igniteHutsNear(n) {
    const huts = (this.map.fx && this.map.fx.huts) || [];
    const near = huts
      .filter((L) => L && !L.burnt && !(L.burning > 0))
      .sort((a, b) => Math.hypot(a.x - this.x, a.y - this.y) - Math.hypot(b.x - this.x, b.y - this.y))
      .slice(0, Math.max(0, n | 0));
    for (const L of near) {
      L.burning = 4.2;
      L.burnMax = 4.2;
      L.burnAge = 0;
      L.spreadDone = false;
    }
    return near.length;
  }

  _hit(ship, damage, events, source) {
    if (ship.invincible > 0) return;
    ship.hp -= damage * CONFIG.ship.dmgTaken;
    eventsPush(this, {
      type: 'shipHit', x: ship.x, y: ship.y, sx: this.x, sy: this.y, damage,
      source, playerId: ship.playerId,
    });
  }

  _die(events) {
    if (this.state === 'dead') return;
    const d = this.def;
    this.hp = 0;
    this.state = 'dead';
    this.timer = 1.6;
    this.killed = true;
    this.done = true;
    this.pendingShake = d.shake;
    eventsPush(this, { type: 'bossKill', x: this.x, y: this.y, score: d.score, relics: d.relics });
    eventsPush(this, {
      type: 'banner',
      text: d.killLine || `斩杀${d.name} · 遗物散落海面`,
      color: '#ffd98e', long: true,
    });
  }

  _leave(events) {
    this.state = 'leave';
    this.timer = 1.4;
    this.done = true;
    this._clearTerrain();
    eventsPush(this, {
      type: 'banner',
      text: this.def.leaveLine || `${this.def.name}沉回深渊 · 撤离倒计时继续`,
      color: '#8fd6e8', long: true,
    });
  }

  _rayBlocked(ax, ay, bx, by) {
    const wrecks = (this.map.fx && this.map.fx.wrecks) || [];
    for (const L of wrecks) {
      const r = (L.r || 58) * 0.9;
      if (pointSegDist(L.x, L.y, ax, ay, bx, by) < r) {
        const t = segT(L.x, L.y, ax, ay, bx, by);
        if (t > 0.04 && t < 0.94) return true;
      }
    }
    return false;
  }

  // ─────────────── 渲染 ───────────────
  renderUnder(ctx, cam, sea) {
    if (!this.active) return;
    const px = this.x - cam.x, py = this.y - cam.y;
    const t = sea ? sea.time : this.time;
    const k = this.spawnT;
    if (k < 0.02) return;
    ctx.save();
    ctx.translate(px, py);
    const scale = 0.55 + 0.45 * k;
    ctx.scale(scale, scale);
    // 水下暗影
    ctx.globalAlpha = (this.state === 'dead' ? 0.3 : 0.45) * k;
    ctx.fillStyle = '#031018';
    ctx.beginPath();
    ctx.ellipse(0, 0, 175, 118, Math.sin(t * 0.4) * 0.06, 0, TWO_PI);
    ctx.fill();
    ctx.globalAlpha = this.state === 'dead'
      ? Math.max(0, this.timer / 1.6) * 0.85
      : 0.6 + 0.4 * k;
    this._drawBody(ctx, t);
    ctx.restore();
  }

  renderOver(ctx, cam) {
    if (!this.active) return;
    const px = this.x - cam.x, py = this.y - cam.y;
    const t = this.time;
    ctx.save();
    ctx.translate(px, py);
    // 上涌水幕
    if (this.state === 'rise' || this.spawnT < 0.999) {
      const r = 140 * Math.max(0.3, this.spawnT);
      ctx.globalAlpha = 0.45 * (1 - this.spawnT) + 0.15;
      ctx.strokeStyle = '#d6f2f4';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.66, 0, 0, TWO_PI);
      ctx.stroke();
    }
    if (this.state === 'telegraph') this._drawTelegraph(ctx, t);
    if (this.state === 'strike' && this.archetype === 'wrecklord') this._drawVolley(ctx);
    if (this.state === 'recover') {
      // 力竭提示：核心亮圈 + 冒泡
      const R = this.def.exhaustedRadius;
      ctx.globalAlpha = 0.22 + 0.1 * Math.sin(t * 4);
      ctx.strokeStyle = '#ffe0a0';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffe0a0';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TWO_PI + t * 0.8;
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 46, Math.sin(a) * 30, 2.4, 0, TWO_PI);
        ctx.fill();
      }
    }
    if (this.rageFxT > 0) {
      const q = 1 - this.rageFxT / 0.9;
      ctx.globalAlpha = (1 - q) * 0.7;
      ctx.strokeStyle = '#ff7a5c';
      ctx.lineWidth = 3 + q * 5;
      ctx.beginPath();
      ctx.arc(0, 0, 120 + q * 170, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();
    this._drawHazards(ctx, cam, t);
  }

  _drawTelegraph(ctx, t) {
    const d = this.def;
    const col = d.color;
    ctx.save();
    if (this.type === 'reef') {
      const S = d.sector;
      const k = 1 - Math.max(0, this.timer) / (this.enraged ? d.enrageTelegraph : d.telegraph);
      ctx.fillStyle = hexA(col, 0.14 + 0.2 * k);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, S.radius, this.aim - S.arc, this.aim + S.arc);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = hexA(col, 0.55 + 0.35 * k);
      ctx.lineWidth = 2.4;
      for (const s of [-1, 1]) {
        const a = this.aim + s * S.arc;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * S.radius, Math.sin(a) * S.radius);
        ctx.stroke();
      }
    } else if (this.archetype === 'glacier') {
      const C = d.charge;
      ctx.rotate(this.aim);
      ctx.fillStyle = hexA(col, 0.12 + 0.12 * Math.sin(t * 8));
      ctx.fillRect(0, -C.width / 2, C.length, C.width);
      ctx.strokeStyle = hexA(col, 0.75);
      ctx.lineWidth = 2.4;
      ctx.setLineDash([16, 10]);
      ctx.strokeRect(0, -C.width / 2, C.length, C.width);
      ctx.setLineDash([]);
    } else if (this.archetype === 'pyre') {
      for (const c of this.fireAt) {
        const lx = c.x - this.x, ly = c.y - this.y;
        ctx.fillStyle = 'rgba(255,110,70,0.16)';
        ctx.beginPath();
        ctx.arc(lx, ly, d.fire.radius, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,170,110,0.8)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 7]);
        ctx.beginPath();
        ctx.arc(lx, ly, d.fire.radius, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else if (this.archetype === 'wrecklord') {
      ctx.strokeStyle = 'rgba(255,220,160,0.65)';
      ctx.lineWidth = d.volley.width;
      ctx.globalAlpha = 0.16 + 0.1 * Math.sin(t * 7);
      for (const a of this.rays) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * d.volley.length, Math.sin(a) * d.volley.length);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,230,180,0.9)';
      ctx.lineWidth = 1.4;
      for (const a of this.rays) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * d.volley.length, Math.sin(a) * d.volley.length);
        ctx.stroke();
      }
    } else if (this.type === 'trench') {
      const R = d.ring;
      ctx.strokeStyle = hexA(col, 0.25 + 0.15 * Math.sin(t * 6));
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, R.inner, 0, TWO_PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, R.outer, 0, TWO_PI);
      ctx.stroke();
      // 吸力纹
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TWO_PI + t * 0.9;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * R.inner, Math.sin(a) * R.inner * 0.9);
        ctx.lineTo(Math.cos(a) * R.outer * 0.8, Math.sin(a) * R.outer * 0.72);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawVolley(ctx) {
    const d = this.def;
    const a = Math.min(1, this.volleyFx / 0.55);
    ctx.save();
    ctx.globalAlpha = a * 0.8;
    ctx.strokeStyle = '#ffe8c0';
    ctx.lineWidth = 5;
    for (const ang of this.rays) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * d.volley.length, Math.sin(ang) * d.volley.length);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawHazards(ctx, cam, t) {
    for (const f of this.fires) {
      const x = f.x - cam.x, y = f.y - cam.y;
      const q = f.t / f.max;
      ctx.save();
      ctx.globalAlpha = 0.22 + 0.12 * Math.sin(t * 9 + f.x);
      ctx.fillStyle = '#ff6a3a';
      ctx.beginPath();
      ctx.arc(x, y, f.r, 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha = 0.55 + 0.2 * Math.sin(t * 7);
      ctx.strokeStyle = '#ffb070';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, f.r * (0.7 + 0.3 * q), 0, TWO_PI);
      ctx.stroke();
      // 火舌
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + t * 1.4;
        const rr = f.r * (0.25 + 0.12 * Math.sin(t * 6 + i));
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8, 4 + 2 * Math.sin(t * 8 + i), 0, TWO_PI);
        ctx.fillStyle = '#ffd27a';
        ctx.fill();
      }
      ctx.restore();
    }
    for (const f of this.falls) {
      const x = f.x - cam.x, y = f.y - cam.y;
      const k = 1 - f.t / f.max;
      ctx.save();
      ctx.strokeStyle = '#ff9a7a';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 8);
      ctx.beginPath();
      ctx.arc(x, y, f.r, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.4 + 0.4 * k;
      ctx.fillStyle = '#ffd0b0';
      ctx.beginPath();
      ctx.arc(x, y, 6 + k * 10, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
  }

  // 五种剪影：颜色/轮廓/附属结构都不同，远看能认出是哪片海的终局
  _drawBody(ctx, t) {
    const d = this.def;
    if (this.type === 'ice') {
      // 冰海巨鲸：长纺锤 + 大尾鳍 + 背脊冰棘
      ctx.fillStyle = '#0d2c3a';
      ctx.strokeStyle = d.accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(120, 0);
      ctx.bezierCurveTo(70, -58, -30, -64, -96, -34);
      ctx.quadraticCurveTo(-130, 0, -96, 34);
      ctx.bezierCurveTo(-30, 64, 70, 58, 120, 0);
      ctx.fill();
      ctx.stroke();
      // 尾鳍
      ctx.beginPath();
      ctx.moveTo(-92, 0);
      ctx.lineTo(-150, -46);
      ctx.quadraticCurveTo(-128, 0, -150, 46);
      ctx.closePath();
      ctx.fill();
      // 冰棘
      ctx.fillStyle = d.accent;
      for (let i = 0; i < 6; i++) {
        const x = 48 - i * 26;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.moveTo(x - 8, -38);
        ctx.lineTo(x, -62 - (i % 2) * 10);
        ctx.lineTo(x + 8, -34);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#eafcff';
      ctx.beginPath();
      ctx.arc(78, -12, 5, 0, TWO_PI);
      ctx.fill();
    } else if (this.type === 'village') {
      // 焚村海妖：焦黑船体 + 火焰鬃毛
      ctx.fillStyle = '#2a150e';
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(96, 0);
      ctx.quadraticCurveTo(60, -54, 0, -58);
      ctx.quadraticCurveTo(-74, -58, -104, 0);
      ctx.quadraticCurveTo(-74, 58, 0, 58);
      ctx.quadraticCurveTo(60, 54, 96, 0);
      ctx.fill();
      ctx.stroke();
      // 火焰鬃毛
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * 0.85 + (i / 8) * Math.PI * 0.85;
        const flick = Math.sin(t * 7 + i) * 10;
        ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 9 + i);
        ctx.fillStyle = i % 2 ? '#ffb05c' : '#ff6a3a';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a - 0.12) * 54, Math.sin(a - 0.12) * 54);
        ctx.quadraticCurveTo(Math.cos(a) * (96 + flick), Math.sin(a) * (96 + flick), Math.cos(a + 0.12) * 54, Math.sin(a + 0.12) * 54);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffe0a0';
      for (const sx of [-30, 18]) {
        ctx.beginPath();
        ctx.arc(sx, -10, 6, 0, TWO_PI);
        ctx.fill();
      }
    } else if (this.type === 'graveyard') {
      // 沉船缝合怪：断船首 + 肋骨 + 炮口
      ctx.fillStyle = '#241a12';
      ctx.strokeStyle = d.accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(110, 0);
      ctx.quadraticCurveTo(64, -52, -6, -54);
      ctx.lineTo(-64, -30);
      ctx.lineTo(-96, 0);
      ctx.lineTo(-64, 30);
      ctx.lineTo(-6, 54);
      ctx.quadraticCurveTo(64, 52, 110, 0);
      ctx.fill();
      ctx.stroke();
      // 肋骨
      ctx.strokeStyle = 'rgba(200,176,144,0.55)';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 22, -48 + Math.abs(i) * 4);
        ctx.quadraticCurveTo(i * 30, 0, i * 22, 48 - Math.abs(i) * 4);
        ctx.stroke();
      }
      // 三只炮口
      ctx.fillStyle = '#0a0806';
      ctx.strokeStyle = '#c8b090';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(44 + i * 4, i * 26, 10, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#ffe3a2';
      ctx.beginPath();
      ctx.arc(-18, -16, 5, 0, TWO_PI);
      ctx.fill();
    } else if (this.type === 'trench') {
      // 裂谷之喉：同心巨口 + 齿环 + 深渊核心
      ctx.fillStyle = '#07101e';
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 132, 96, 0, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = hexA(d.accent, 0.5);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 96, 68, 0, 0, TWO_PI);
      ctx.stroke();
      // 齿
      ctx.fillStyle = d.accent;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TWO_PI + t * 0.08;
        const gx = Math.cos(a) * 96, gy = Math.sin(a) * 68;
        ctx.beginPath();
        ctx.moveTo(gx - 6, gy - 4);
        ctx.lineTo(gx + Math.cos(a) * 18, gy + Math.sin(a) * 14);
        ctx.lineTo(gx + 6, gy + 4);
        ctx.closePath();
        ctx.fill();
      }
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
      ctx.globalAlpha = 0.55 + 0.3 * pulse;
      ctx.fillStyle = '#8fb8ff';
      ctx.beginPath();
      ctx.arc(0, 0, 22 + pulse * 8, 0, TWO_PI);
      ctx.fill();
    } else {
      // 珊瑚礁母：珊瑚冠 + 粗壮触须
      ctx.fillStyle = '#3a1f2a';
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 118, 82, 0, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      // 珊瑚冠
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * 0.9 + (i / 8) * Math.PI * 0.8;
        const bx = Math.cos(a) * 70, by = Math.sin(a) * 52;
        ctx.strokeStyle = i % 2 ? d.accent : d.color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a) * 34, by + Math.sin(a) * 30);
        ctx.lineTo(bx + Math.cos(a + 0.3) * 50, by + Math.sin(a + 0.3) * 42);
        ctx.stroke();
      }
      // 触须
      ctx.strokeStyle = 'rgba(255,154,154,0.65)';
      ctx.lineWidth = 6;
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * 0.25 + (i / 4) * Math.PI * 0.5;
        ctx.beginPath();
        ctx.moveTo(-20, Math.sin(a) * 30);
        ctx.quadraticCurveTo(-70, Math.sin(a) * 58, -96 + Math.sin(t * 2 + i) * 10, Math.sin(a) * 70);
        ctx.stroke();
      }
      ctx.fillStyle = d.accent;
      ctx.beginPath();
      ctx.arc(34, -12, 6, 0, TWO_PI);
      ctx.fill();
    }
  }
}

// ── 工具 ──
function eventsPush(boss, e) {
  if (boss._events) boss._events.push(e);
}
function nearest(ships, x, y) {
  let best = null, bd = Infinity;
  for (const s of ships) {
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TWO_PI;
  while (d < -Math.PI) d += TWO_PI;
  return d;
}
function lerpAngle(a, b, t) {
  return a + angDiff(b, a) * t;
}
function pointSegDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
function segT(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  return clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
}
function hexA(hex, a) {
  const h = String(hex || '#ffffff').replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) || 255;
  const g = parseInt(h.slice(2, 4), 16) || 255;
  const b = parseInt(h.slice(4, 6), 16) || 255;
  return `rgba(${r},${g},${b},${a})`;
}
