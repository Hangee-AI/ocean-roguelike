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
  constructor(map, rand, biome, opts = {}) {
    this.map = map;
    this.rand = rand;
    this.type = BIOME_BOSSES[biome] ? biome : 'reef';
    this.archetype = ARCHETYPE[this.type] || 'reef';
    this.def = BIOME_BOSSES[this.type];
    // 试炼/高难度（挑战关 / 无尽）：首轮循环后必进狂潮相位；普通单人局保持 42% 血量触发
    this.trial = !!opts.trial;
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
    this.cycleIdx = 0;
    this.patternIdx = 0;
    this.attack = null;
    this.telegraphDur = this.def.telegraph;
    this.spawnT = 0;
    this.pendingShake = 0;
    this.enraged = false;
    this.tide = false;
    this.tideReason = '';
    this._tideOpened = false;
    this.rageFxT = 0;
    this.tier = 'high';
    this._hintedRecover = false;
    this.volleyFx = 0;
    this.rocksAdded = [];
    this.wreckMoves = [];
    this.fires = [];
    this.falls = [];
    this.walls = [];
    this.hurtT = 0;
    this.charge = null;
    this.chargeHit = new Set();
    this.fireAt = [];
    this.rays = [];
    this.moveLabelT = 0;
    this._evacCarry = 0;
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
    this.cycleIdx = 0;
    this.patternIdx = 0;
    this.attack = null;
    this.telegraphDur = d.telegraph;
    this.killed = false;
    this.enraged = false;
    this.tide = false;
    this.tideReason = '';
    this._tideOpened = false;
    this.spawnT = 0;
    this._hintedRecover = false;
    this.rageFxT = 0;
    this.aim = 0;
    this.charge = null;
    this.chargeHit.clear();
    this.fires.length = 0;
    this.falls.length = 0;
    this.walls.length = 0;
    this.wreckMoves.length = 0;
    this.fireAt.length = 0;
    this.rays.length = 0;
    this.moveLabelT = 0;
    this._clearTerrain();
    this._setupTerrain();
    eventsPush(this, {
      type: 'bossRise', x: this.x, y: this.y,
      name: this.def.name, bossType: this.type, enraged: false,
      trial: !!this.trial,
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

  _spawnPillars(n, alive) {
    const P = this.def.pillars;
    if (!P) return;
    for (let i = 0; i < n; i++) {
      if (this.rocksAdded.filter((r) => r.coral).length >= P.max) return;
      let x = this.x, y = this.y, ok = false;
      for (let tries = 0; tries < 10; tries++) {
        const a = this.rand() * TWO_PI;
        const rr = P.ring[0] + this.rand() * (P.ring[1] - P.ring[0]);
        x = clamp(this.x + Math.cos(a) * rr, 80, this.map.width - 80);
        y = clamp(this.y + Math.sin(a) * rr, 80, this.map.height - 80);
        ok = true;
        for (const r of this.map.rocks) {
          if (Math.hypot(r.x - x, r.y - y) < r.r + P.radius + 26) { ok = false; break; }
        }
        // 不在船脚下立柱子：避免把船直接卡死在礁石与边界之间
        if (ok && alive) {
          for (const s of alive) {
            if (Math.hypot(s.x - x, s.y - y) < P.radius + (s.radius || 22) + 46) { ok = false; break; }
          }
        }
        if (ok) break;
      }
      if (!ok) continue;
      const rock = {
        x, y, r: P.radius, kind: 'reef', moss: 0.6, coral: true, bossTemp: true,
        shape: [0.82, 1.04, 0.88, 1.0, 0.9, 1.08], sx: 0.85, sy: 1.1,
        phase: this.rand() * TWO_PI,
      };
      this.map.rocks.push(rock);
      this.rocksAdded.push(rock);
    }
  }

  // ── 招式选择 ──
  _selectAttack() {
    const d = this.def;
    if (this.tide && !this._tideOpened && d.tideMove) {
      this._tideOpened = true;
      return d.tideMove;
    }
    const seq = d.patternSeq && d.patternSeq.length ? d.patternSeq : ['sector'];
    const atk = seq[this.patternIdx % seq.length];
    this.patternIdx++;
    return atk;
  }

  _moveMeta(atk) {
    const d = this.def;
    const m = d.moves && d.moves[atk || this.attack];
    return m || { name: atk || '海兽攻击', tip: '看清预警线/圈再走位，别贪输出' };
  }

  _moveDamage(atk) {
    const d = this.def;
    if (atk === 'fire' || atk === 'fireWall' || atk === 'pyreCross') {
      return d.wall ? d.wall.damage || d.damage : d.damage;
    }
    return d.damage;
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
    if (this.moveLabelT > 0) this.moveLabelT = Math.max(0, this.moveLabelT - dt);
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
      if (!this.tide && this.hp <= this.maxHp * d.enrageAt) this._enrage(events, alive);
      // 试炼/高难度：首轮循环结束即进入狂潮相位（必现，且保留力竭输出窗口）
      if (this.trial && !this.tide && this.cycleIdx >= 1) this._enrage(events, alive, 'trial');
    }

    this.timer -= dt;
    switch (this.state) {
      case 'rise':
        if (this.timer <= 0) this._beginTelegraph(target, events, alive);
        break;
      case 'telegraph':
        // 前摇前半段缓慢追踪，后 40% 锁定方向：把"打哪边"读出来也留出横切窗口
        if (target && this.archetype !== 'glacier' && this._tracksAim()) {
          const total = Math.max(0.01, this.telegraphDur);
          const lockAt = 0.42; // 剩余时间比例：高于此值时仍在转向
          if (this.timer > total * lockAt) {
            const want = Math.atan2(target.y - this.y, target.x - this.x);
            const turn = d.turnSpeed * (this.tide ? 1.15 : 1);
            this.aim = lerpAngle(this.aim, want, Math.min(1, dt * turn));
          }
        }
        if (this.type === 'trench') this._pull(dt, alive);
        if (this.timer <= 0) this._beginStrike(events, alive, target);
        break;
      case 'strike':
        if (this.archetype === 'glacier' && (this.attack === 'charge' || this.attack === 'glacierSurge')) {
          this._updateCharge(dt, alive, events);
        }
        if (this.timer <= 0 && this.state === 'strike') this._endStrike(events);
        break;
      case 'recover':
        if (this.timer <= 0) {
          if (this.cyclesLeft > 0) this._beginTelegraph(target, events, alive);
          else this._leave(events);
        }
        break;
    }
  }

  _tracksAim() {
    const atk = this.attack;
    return atk !== 'fire' && atk !== 'fireWall' && atk !== 'pyreCross'
      && atk !== 'iceFalls' && atk !== 'anchor' && atk !== 'voidFalls'
      && atk !== 'volley' && atk !== 'broadside' && atk !== 'maelstrom';
  }

  _beginTelegraph(target, events, alive) {
    const d = this.def;
    this.state = 'telegraph';
    this.attack = this._selectAttack();
    this.telegraphDur = Math.max(0.8, this.enraged ? d.enrageTelegraph : d.telegraph);
    this.timer = this.telegraphDur;
    if (target) this.aim = Math.atan2(target.y - this.y, target.x - this.x);
    else this.aim = this.angle;
    this.angle = this.aim;
    this.walls.length = 0;
    this.fireAt.length = 0;
    this.rays.length = 0;
    this.moveLabelT = 0.85;
    this._prepareAttack(this.attack, target, alive);
    const meta = this._moveMeta(this.attack);
    eventsPush(this, {
      type: 'bossTelegraph', x: this.x, y: this.y,
      bossType: this.type, move: this.attack, moveName: meta.name,
      telegraph: this.telegraphDur, damage: this._moveDamage(this.attack),
      tide: !!this.tide, trial: !!this.trial,
    });
  }

  _prepareAttack(atk, target, alive) {
    const d = this.def;
    const tx = target ? target.x : this.x + Math.cos(this.aim) * 220;
    const ty = target ? target.y : this.y + Math.sin(this.aim) * 220;
    switch (atk) {
      case 'iceFalls':
        this._spawnTargetedFalls(d.iceFalls, tx, ty, 'ice', 'iceFalls');
        break;
      case 'anchor':
        this._spawnTargetedFalls(d.anchorFalls, tx, ty, 'anchor', 'anchor');
        break;
      case 'voidFalls':
        this._spawnTargetedFalls(d.falls, tx, ty, 'rock', 'voidFalls');
        break;
      case 'maelstrom':
        this._spawnTargetedFalls(d.tideFalls, tx, ty, 'rock', 'maelstrom');
        break;
      case 'fire': {
        const F = d.fire;
        const circles = F.circles + (this.tide ? 1 : 0);
        for (let i = 0; i < circles; i++) {
          const off = (i - (circles - 1) / 2) * F.spread;
          this.fireAt.push({
            x: clamp(tx + Math.cos(this.aim + Math.PI / 2) * off, 80, this.map.width - 80),
            y: clamp(ty + Math.sin(this.aim + Math.PI / 2) * off, 80, this.map.height - 80),
          });
        }
        break;
      }
      case 'fireWall': {
        const W = d.wall;
        this._addWall(this.x, this.y, this.aim, W.length, W.width, W);
        break;
      }
      case 'pyreCross': {
        const W = d.pyreCross;
        // 两道垂直火墙以目标点为中心交叉：必须退到斜角象限
        this._addWall(tx - Math.cos(this.aim) * W.length / 2, ty - Math.sin(this.aim) * W.length / 2, this.aim, W.length, W.width, W);
        this._addWall(tx - Math.cos(this.aim + Math.PI / 2) * W.length / 2, ty - Math.sin(this.aim + Math.PI / 2) * W.length / 2,
          this.aim + Math.PI / 2, W.length, W.width, W);
        break;
      }
      case 'volley': {
        const V = d.volley;
        for (let i = 0; i < V.rays; i++) this.rays.push(this.aim + (i - (V.rays - 1) / 2) * V.spread);
        break;
      }
      case 'broadside': {
        const V = d.tideVolley;
        for (let i = 0; i < V.rays; i++) this.rays.push(this.aim + (i - (V.rays - 1) / 2) * V.spread);
        break;
      }
      default:
        break;
    }
  }

  _addWall(x0, y0, angle, length, width, cfg) {
    this.walls.push({
      x1: x0, y1: y0,
      x2: x0 + Math.cos(angle) * length,
      y2: y0 + Math.sin(angle) * length,
      angle, length, width,
      patchRadius: cfg.patchRadius || 64,
      patchTime: cfg.patchTime || 3,
      damage: cfg.damage || this.def.damage,
    });
  }

  _sectorOffsets(count) {
    const n = Math.max(1, count | 0);
    if (n === 1) return [0];
    const out = [];
    for (let i = 0; i < n; i++) out.push((i / n) * TWO_PI);
    return out;
  }

  _beginStrike(events, alive, target) {
    const d = this.def;
    this.state = 'strike';
    this.timer = d.strike;
    this.pendingShake = d.shake;
    eventsPush(this, { type: 'bossSweep', bossType: this.type, move: this.attack });
    const atk = this.attack;

    if (atk === 'sector' || atk === 'cross' || atk === 'triple') {
      this._sectorStrike(atk, events, alive);
      if (this.type === 'reef') this._spawnPillars(d.pillars.perCycle, alive);
    } else if (atk === 'charge') {
      this._startCharge();
    } else if (atk === 'glacierSurge') {
      this._startCharge();
      this._spawnGlacierFalls(target);
    } else if (atk === 'fire') {
      this._ignite(events);
    } else if (atk === 'fireWall' || atk === 'pyreCross') {
      this._wallStrike(events, alive);
    } else if (atk === 'volley') {
      this._volley(events, alive, d.volley, 'volley');
    } else if (atk === 'broadside') {
      this._volley(events, alive, d.tideVolley, 'broadside');
    } else if (atk === 'ring' || atk === 'maelstrom') {
      this._ringStrike(events, alive, atk);
    }
  }

  _sectorStrike(atk, events, alive) {
    const d = this.def;
    const cfg = atk === 'sector' ? d.sector : atk === 'cross' ? d.cross : d.triple;
    const offs = this._sectorOffsets(cfg.count || 1);
    for (const s of alive) {
      const dx = s.x - this.x, dy = s.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < cfg.inner || dist > cfg.radius) continue;
      const a = Math.atan2(dy, dx);
      let hit = false;
      for (const off of offs) {
        if (Math.abs(angDiff(a, this.aim + off)) <= cfg.arc) { hit = true; break; }
      }
      if (hit) this._hit(s, d.damage, events, 'boss', atk);
    }
  }

  _startCharge() {
    const C = this.def.charge;
    this.charge = {
      angle: this.aim, sx: this.x, sy: this.y,
      traveled: 0, hitFloe: false, length: C.length,
    };
    this.chargeHit.clear();
  }

  _spawnGlacierFalls(target) {
    const d = this.def;
    const cfg = d.glacierFalls;
    const C = d.charge;
    for (let i = 0; i < cfg.n; i++) {
      const f = (i + 1) / (cfg.n + 0.4);
      const x = this.x + Math.cos(this.aim) * C.length * f;
      const y = this.y + Math.sin(this.aim) * C.length * f;
      this.falls.push({
        x: clamp(x, 60, this.map.width - 60),
        y: clamp(y, 60, this.map.height - 60),
        r: cfg.radius, t: cfg.warning, max: cfg.warning,
        kind: 'ice', damage: d.damage, move: 'glacierSurge',
        phase: this.rand() * TWO_PI,
      });
    }
  }

  _spawnTargetedFalls(cfg, tx, ty, kind, move) {
    const d = this.def;
    const n = Math.max(1, cfg.n || 3);
    const px = -Math.sin(this.aim), py = Math.cos(this.aim);
    const step = cfg.spread || 130;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * step;
      this.falls.push({
        x: clamp(tx + px * off, 60, this.map.width - 60),
        y: clamp(ty + py * off, 60, this.map.height - 60),
        r: cfg.radius, t: cfg.warning, max: cfg.warning,
        kind, damage: cfg.damage || d.damage, move,
        phase: this.rand() * TWO_PI,
      });
    }
  }

  _endStrike(events) {
    const d = this.def;
    const wasTideMove = this.attack === d.tideMove && this.tide;
    this.cyclesLeft--;
    this.cycleIdx++;
    this.walls.length = 0;
    let recover = d.recover;
    if (wasTideMove) recover += 0.25; // 狂潮招式后给更清楚的力竭窗口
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
        this._hit(s, this.def.damage, events, 'boss', this.attack);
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
      this.fires.push({ x: c.x, y: c.y, r: F.radius, t: F.patchTime, max: F.patchTime, dps: F.patchDps, move: 'fire' });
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

  _wallStrike(events, alive) {
    const hitSet = new Set();
    for (const w of this.walls) {
      for (const s of alive) {
        if (hitSet.has(s.playerId)) continue;
        const d = pointSegDist(s.x, s.y, w.x1, w.y1, w.x2, w.y2);
        if (d > w.width * 0.5 + s.radius) continue;
        hitSet.add(s.playerId);
        this._hit(s, w.damage, events, 'boss', this.attack);
      }
      // 沿火墙铺燃烧带：墙线是直线，退到墙外才安全
      const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      const steps = Math.max(2, Math.round(len / Math.max(40, w.patchRadius * 1.1)));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = w.x1 + (w.x2 - w.x1) * t;
        const y = w.y1 + (w.y2 - w.y1) * t;
        this.fires.push({ x, y, r: w.patchRadius, t: w.patchTime, max: w.patchTime, dps: this.def.fire.patchDps, move: this.attack });
      }
      eventsPush(this, { type: 'pufferBoom', x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, radius: w.width });
    }
  }

  _volley(events, alive, V, move) {
    this.volleyFx = 0.55;
    const hitSet = new Set();
    for (const s of alive) {
      for (const a of this.rays) {
        if (hitSet.has(s.playerId)) break;
        const ex = this.x + Math.cos(a) * V.length;
        const ey = this.y + Math.sin(a) * V.length;
        const d = pointSegDist(s.x, s.y, this.x, this.y, ex, ey);
        if (d > V.width * 0.5 + s.radius) continue;
        // 残骸挡弹：躲在残骸背后就安全（地形联动）
        if (V.blockers && this._rayBlocked(this.x, this.y, s.x, s.y)) continue;
        hitSet.add(s.playerId);
        this._hit(s, this.def.damage, events, 'boss', move);
      }
    }
  }

  _ringStrike(events, alive, move) {
    const R = this.def.ring;
    for (const s of alive) {
      const dist = Math.hypot(s.x - this.x, s.y - this.y);
      if (dist >= R.inner && dist <= R.outer) this._hit(s, this.def.damage, events, 'boss', move);
    }
  }

  _pull(dt, alive) {
    const P = this.def.pull;
    const mul = this.tide ? 1.35 : this.enraged ? 1.15 : 1;
    for (const s of alive) {
      const dx = this.x - s.x, dy = this.y - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist > P.radius || dist < 2) continue;
      const k = (1 - dist / P.radius) * P.force * mul * dt;
      s.vx += (dx / dist) * k;
      s.vy += (dy / dist) * k;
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
    // 火圈/火墙：站在火里持续掉血（火圈会烧到渔屋，渔屋也会烧伤船）
    if (this.fires.length) {
      this.hurtT += dt;
      for (let i = this.fires.length - 1; i >= 0; i--) {
        const f = this.fires[i];
        f.t -= dt;
        for (const s of alive) {
          if (Math.hypot(s.x - f.x, s.y - f.y) < f.r + s.radius * 0.6) {
            s.hp -= (f.dps || this.def.fire.patchDps) * dt * CONFIG.ship.dmgTaken;
            const mv = this._moveMeta(f.move || 'fire');
            eventsPush(this, {
              type: 'causeTag', x: s.x, y: s.y, playerId: s.playerId,
              source: 'boss', bossType: this.type, bossMove: f.move || 'fire', bossMoveName: mv.name,
            });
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
    // 预警落点：到时结算范围伤（冰棱/铁锚/沟底落石）
    // 同一帧多个落点重叠时，每条船最多吃一次：不会因圈重叠被瞬间叠死。
    const fallHit = new Set();
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i];
      f.t -= dt;
      if (f.t <= 0) {
        for (const s of alive) {
          if (fallHit.has(s.playerId)) continue;
          if (Math.hypot(s.x - f.x, s.y - f.y) < f.r + s.radius) {
            fallHit.add(s.playerId);
            this._hit(s, f.damage || this.def.damage, events, 'boss', f.move || this.attack);
          }
        }
        eventsPush(this, { type: 'pufferBoom', x: f.x, y: f.y, radius: f.r });
        this.falls.splice(i, 1);
      }
    }
  }

  // 狂潮相位：新阶段 + 新招式，不是单纯加血/加弹速
  _enrage(events, alive, reason = 'hp') {
    if (this.tide) return;
    const d = this.def;
    this.enraged = true;
    this.tide = true;
    this.tideReason = reason;
    this._tideOpened = false;
    this.rageFxT = 0.9;
    this.cyclesLeft += d.enrageCycles;
    if (this.type === 'reef') this._spawnPillars(1, alive);
    else if (this.type === 'ice') this._addFloe(this.rocksAdded.length, 4);
    else if (this.type === 'village') this._igniteHutsNear(ISLES_GOLD.boss.enrageIgniteHuts);
    else if (this.type === 'graveyard') this._shiftWrecks();
    else if (this.type === 'trench') this._collapseRim(alive || []);
    this.pendingShake = d.shake;
    const phaseName = (d.tide && d.tide.name) || '狂潮相位';
    const line = (d.tide && d.tide.line) || d.enrageLine || `${d.name} · 狂潮相位`;
    eventsPush(this, {
      type: 'bossRage', x: this.x, y: this.y, name: d.name, bossType: this.type,
      tide: true, trial: reason === 'trial', phaseName, cue: line,
    });
    eventsPush(this, { type: 'banner', text: line, color: '#ff7a5c', long: true });
  }

  // 沉船缝合怪狂潮：铁链绞紧，最近的残骸被拖离原位——旧掩体挪位，炮线重新洗牌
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

  // 裂谷之喉狂潮：沟缘塌下几块岩体——多了掩体，也多了卡位（避开船位）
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

  // 焚村海妖狂潮时，把附近还立着的渔屋再点一遍：阶段变化直接改写战场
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

  _hit(ship, damage, events, source, move) {
    if (ship.invincible > 0) return;
    ship.hp -= damage * CONFIG.ship.dmgTaken;
    const mv = this._moveMeta(move || this.attack);
    eventsPush(this, {
      type: 'shipHit', x: ship.x, y: ship.y, sx: this.x, sy: this.y, damage,
      source, playerId: ship.playerId,
      bossType: this.type, bossMove: move || this.attack, bossMoveName: mv.name,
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
    this.walls.length = 0;
    this.falls.length = 0;
    this.fires.length = 0;
    this.pendingShake = d.shake;
    eventsPush(this, { type: 'bossKill', x: this.x, y: this.y, score: d.score, relics: d.relics, bossType: this.type });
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
    this.walls.length = 0;
    this.falls.length = 0;
    this.fires.length = 0;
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
    // 狂潮相位常驻外环：两圈逆时针错相弧，低透明度只交代"它换阶段了"，不盖弹幕
    if (this.tide && this.state !== 'dead') {
      const pulse = 0.55 + 0.45 * Math.sin(t * 4.2);
      ctx.save();
      ctx.globalAlpha = 0.30 + pulse * 0.18;
      ctx.strokeStyle = '#ff8a6a';
      ctx.lineWidth = 3;
      for (let i = 0; i < 2; i++) {
        const a0 = t * 0.7 + i * Math.PI;
        ctx.beginPath();
        ctx.arc(0, 0, 168 + i * 14, a0, a0 + 1.35);
        ctx.stroke();
      }
      ctx.restore();
    }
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
    const vw = cam.viewW || 960, vh = cam.viewH || 540;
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
    if (this.state === 'strike' && (this.attack === 'fireWall' || this.attack === 'pyreCross')) {
      this._drawWalls(ctx, t, true);
    }
    if (this.state === 'strike' && (this.attack === 'volley' || this.attack === 'broadside')) this._drawVolley(ctx);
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
    // 招式名：出招前 0.85s 贴本体上方标出，让"这一下叫什么"可直接读出
    if (this.moveLabelT > 0 && this.state === 'telegraph') {
      const meta = this._moveMeta(this.attack);
      const a = Math.min(1, this.moveLabelT / 0.25) * 0.92;
      const label = `${this.tide ? '狂潮 · ' : ''}${meta.name}`;
      ctx.globalAlpha = a;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = Math.ceil(ctx.measureText(label).width) + 14;
      ctx.fillStyle = 'rgba(4,12,18,0.68)';
      ctx.fillRect(-tw / 2, -164, tw, 18);
      ctx.fillStyle = this.def.accent || '#ffe0a0';
      ctx.fillText(label, 0, -155);
    }
    ctx.restore();
    this._drawHazards(ctx, cam, t);
    this._drawOffscreenCue(ctx, cam, px, py, vw, vh);
  }

  _drawTelegraph(ctx, t) {
    const d = this.def;
    const col = d.color;
    const atk = this.attack || (this.archetype === 'glacier' ? 'charge' : this.archetype === 'pyre' ? 'fire' : this.archetype === 'wrecklord' ? 'volley' : this.type === 'trench' ? 'ring' : 'sector');
    const dur = Math.max(0.01, this.telegraphDur || d.telegraph);
    const k = clamp(1 - Math.max(0, this.timer) / dur, 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(t * 11);
    ctx.save();
    if (atk === 'sector' || atk === 'cross' || atk === 'triple') {
      const cfg = atk === 'sector' ? d.sector : atk === 'cross' ? d.cross : d.triple;
      const offs = this._sectorOffsets(cfg.count || 1);
      for (const off of offs) {
        const c = this.aim + off;
        // 扇区填充：越接近命中越亮；边缘始终有亮线，暗海也能读
        ctx.fillStyle = hexA(col, 0.10 + 0.18 * k + 0.03 * pulse);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, cfg.radius, c - cfg.arc, c + cfg.arc);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = hexA(col, 0.55 + 0.35 * k);
        ctx.lineWidth = 2.4;
        for (const s of [-1, 1]) {
          const a = c + s * cfg.arc;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * cfg.radius, Math.sin(a) * cfg.radius);
          ctx.stroke();
        }
        // 外弧随前摇从内向外推进：把"还剩多久"画出来
        ctx.strokeStyle = hexA('#ffe0a0', 0.45 + 0.45 * k);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, cfg.inner + (cfg.radius - cfg.inner) * k, c - cfg.arc, c + cfg.arc);
        ctx.stroke();
      }
      // 内圈安全提示
      ctx.strokeStyle = hexA('#9fe8cf', 0.42);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, cfg.inner, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (atk === 'charge' || atk === 'glacierSurge') {
      const C = d.charge;
      ctx.rotate(this.aim);
      ctx.fillStyle = hexA(col, 0.10 + 0.14 * k + 0.03 * pulse);
      ctx.fillRect(0, -C.width / 2, C.length, C.width);
      ctx.strokeStyle = hexA(col, 0.62 + 0.3 * k);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -C.width / 2); ctx.lineTo(C.length, -C.width / 2);
      ctx.moveTo(0, C.width / 2); ctx.lineTo(C.length, C.width / 2);
      ctx.stroke();
      // 方向箭头：从巨鲸指向冲锋终点，避免玩家误以为要绕背面
      const front = C.length * (0.25 + 0.7 * k);
      ctx.strokeStyle = hexA('#eafcff', 0.62);
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const x = C.length * (0.18 + i * 0.21);
        ctx.globalAlpha = 0.35 + 0.2 * Math.sin(t * 9 - i);
        ctx.beginPath();
        ctx.moveTo(x - 10, -C.width * 0.22);
        ctx.lineTo(x, 0);
        ctx.lineTo(x - 10, C.width * 0.22);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // 前摇进度条贴在冲锋线上
      ctx.fillStyle = hexA('#ffe0a0', 0.7);
      ctx.fillRect(0, -3, front, 6);
      ctx.strokeStyle = hexA(col, 0.7);
      ctx.lineWidth = 2;
      ctx.setLineDash([14, 10]);
      ctx.strokeRect(0, -C.width / 2, C.length, C.width);
      ctx.setLineDash([]);
    } else if (atk === 'fire') {
      for (const c of this.fireAt) {
        const lx = c.x - this.x, ly = c.y - this.y;
        const r = d.fire.radius;
        ctx.fillStyle = `rgba(255,110,70,${(0.10 + 0.16 * k).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(lx, ly, r, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,180,120,0.85)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([8, 7]);
        ctx.beginPath();
        ctx.arc(lx, ly, r, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        // 收缩内圈：圈缩到中心即落火
        ctx.strokeStyle = 'rgba(255,225,170,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(lx, ly, Math.max(6, r * (1 - k)), 0, TWO_PI);
        ctx.stroke();
      }
    } else if (atk === 'fireWall' || atk === 'pyreCross') {
      this._drawWalls(ctx, t, false, k);
    } else if (atk === 'volley' || atk === 'broadside') {
      const V = atk === 'volley' ? d.volley : d.tideVolley;
      ctx.lineCap = 'butt';
      for (const a of this.rays) {
        const ca = Math.cos(a), sa = Math.sin(a);
        const nx = -sa, ny = ca;
        const hw = V.width / 2;
        // 光束带低透明填充
        ctx.strokeStyle = hexA(col, 0.10 + 0.12 * k + 0.02 * pulse);
        ctx.lineWidth = V.width;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ca * V.length, sa * V.length);
        ctx.stroke();
        // 两条边界线：把可躲射缝的确切宽度画出来
        ctx.strokeStyle = hexA('#ffe8c0', 0.55 + 0.3 * k);
        ctx.lineWidth = 1.8;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(nx * hw * s, ny * hw * s);
          ctx.lineTo(ca * V.length + nx * hw * s, sa * V.length + ny * hw * s);
          ctx.stroke();
        }
        // 中心虚线 + 行进光点
        ctx.strokeStyle = hexA(col, 0.45);
        ctx.lineWidth = 1.2;
        ctx.setLineDash([10, 10]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ca * V.length, sa * V.length);
        ctx.stroke();
        ctx.setLineDash([]);
        const tip = V.length * (0.25 + 0.7 * k);
        ctx.fillStyle = hexA('#fff2d4', 0.8);
        ctx.beginPath();
        ctx.arc(ca * tip, sa * tip, 4, 0, TWO_PI);
        ctx.fill();
      }
    } else if (atk === 'ring' || atk === 'maelstrom') {
      const R = d.ring;
      // 环带填充：用粗描边画环形危险区（内圈 < inner 与外圈 > outer 是安全区）
      ctx.strokeStyle = hexA(col, 0.12 + 0.16 * k + 0.03 * pulse);
      ctx.lineWidth = R.outer - R.inner;
      ctx.beginPath();
      ctx.arc(0, 0, (R.outer + R.inner) / 2, 0, TWO_PI);
      ctx.stroke();
      ctx.strokeStyle = hexA(col, 0.6 + 0.3 * k);
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, R.inner, 0, TWO_PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, R.outer, 0, TWO_PI); ctx.stroke();
      // 外→内推进的收缩圈：把"环击要收拢了"读出来
      ctx.strokeStyle = hexA('#ffe0a0', 0.55 + 0.35 * k);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, R.inner + (R.outer - R.inner) * (1 - k), 0, TWO_PI);
      ctx.stroke();
      // 内圈安全提示 + 吸力箭头
      ctx.strokeStyle = hexA('#9fe8cf', 0.45);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(0, 0, Math.max(8, R.inner - 3), 0, TWO_PI); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = hexA(col, 0.38);
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TWO_PI + t * 0.9;
        const r1 = R.outer * 0.82, r0 = R.outer * 0.92;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawWalls(ctx, t, impact = false, k = 1) {
    for (const w of this.walls) {
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
      const len = Math.hypot(dx, dy) || 1;
      const ang = Math.atan2(dy, dx);
      ctx.save();
      // walls 存世界坐标；renderOver 已把画布原点平移到 BOSS，这里换算回相对坐标
      ctx.translate(w.x1 - this.x, w.y1 - this.y);
      ctx.rotate(ang);
      const a = impact ? 0.22 : 0.10 + 0.16 * k;
      ctx.fillStyle = impact ? 'rgba(255,140,80,0.34)' : `rgba(255,120,70,${a.toFixed(3)})`;
      ctx.fillRect(0, -w.width / 2, len, w.width);
      ctx.strokeStyle = impact ? 'rgba(255,225,170,0.85)' : 'rgba(255,190,130,0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -w.width / 2); ctx.lineTo(len, -w.width / 2);
      ctx.moveTo(0, w.width / 2); ctx.lineTo(len, w.width / 2);
      ctx.stroke();
      // 火墙前摇：两条边界 + 向两侧的退路提示（短箭头指向墙外）
      if (!impact) {
        ctx.strokeStyle = 'rgba(255,225,170,0.8)';
        ctx.lineWidth = 2;
        for (let i = 1; i <= 3; i++) {
          const x = len * (i / 4);
          ctx.beginPath();
          ctx.moveTo(x, -w.width / 2);
          ctx.lineTo(x, -w.width / 2 - 6);
          ctx.moveTo(x, w.width / 2);
          ctx.lineTo(x, w.width / 2 + 6);
          ctx.stroke();
        }
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(len, 0);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
  }

  _drawVolley(ctx) {
    const d = this.def;
    const a = Math.min(1, this.volleyFx / 0.55);
    const V = this.attack === 'broadside' ? d.tideVolley : d.volley;
    ctx.save();
    ctx.globalAlpha = a * 0.7;
    ctx.strokeStyle = '#ffe8c0';
    ctx.lineWidth = 4;
    for (const ang of this.rays) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * V.length, Math.sin(ang) * V.length);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawHazards(ctx, cam, t) {
    for (const f of this.fires) {
      const x = f.x - cam.x, y = f.y - cam.y;
      const q = f.t / f.max;
      ctx.save();
      ctx.globalAlpha = 0.20 + 0.10 * Math.sin(t * 9 + f.x);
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
      const k = clamp(1 - f.t / Math.max(0.01, f.max), 0, 1);
      const color = f.kind === 'ice' ? '#bfeaff'
        : f.kind === 'anchor' ? '#ffe3a2'
          : f.kind === 'rock' ? '#9fc8ff' : '#ff9a7a';
      ctx.save();
      // 落点圈：虚线外圈 + 半透明填充 + 收缩内圈（读倒计时）
      ctx.fillStyle = hexA(color, 0.07 + 0.13 * k);
      ctx.beginPath();
      ctx.arc(x, y, f.r, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = hexA(color, 0.65 + 0.3 * k);
      ctx.lineWidth = 2.2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(x, y, f.r, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = hexA('#ffe0a0', 0.5 + 0.4 * k);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(4, f.r * (1 - k)), 0, TWO_PI);
      ctx.stroke();
      // 落点中心提示符：冰晶 / 锚 / 落石
      ctx.globalAlpha = 0.6 + 0.3 * k;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      if (f.kind === 'ice') {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI + t * 0.4;
          const r = 7 + k * 4;
          ctx.beginPath();
          ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
          ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          ctx.stroke();
        }
      } else if (f.kind === 'anchor') {
        ctx.beginPath();
        ctx.arc(x, y + 2, 7, Math.PI * 0.15, Math.PI * 0.85);
        ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 8);
        ctx.moveTo(x - 5, y - 6); ctx.lineTo(x + 5, y - 6);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(x, y - 7 - k * 3);
        ctx.lineTo(x + 7 + k * 2, y + 6 + k * 2);
        ctx.lineTo(x - 7 - k * 2, y + 6 + k * 2);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 屏幕外威胁提示：BOSS 预警线/冲刺在镜头外时，屏幕边缘给方向箭头 + 招式名 + 倒计时条。
  // 满足"屏幕外命中必须移除或明确预警后仍可躲"：不静默命中，箭头方向即安全区的反面。
  _drawOffscreenCue(ctx, cam, px, py, vw, vh) {
    const active = this.state === 'telegraph'
      || (this.state === 'strike' && (this.attack === 'charge' || this.attack === 'glacierSurge'));
    if (!active) return;
    // 提示箭头落在「安全内框」边缘：避开左上血条/右上小地图/底部按钮区，
    // 不用贴屏幕四角，否则会被 HUD 压住看不到。
    const x0 = vw * 0.22, x1 = vw * 0.78, y0 = vh * 0.20, y1 = vh * 0.78;
    if (px > x0 && px < x1 && py > y0 && py < y1) return;
    const cx = vw / 2, cy = vh / 2;
    const ang = Math.atan2(py - cy, px - cx);
    const ax = Math.abs(Math.cos(ang)), ay = Math.abs(Math.sin(ang));
    const tx = ax > 1e-4 ? (vw * 0.28) / ax : 1e9;
    const ty = ay > 1e-4 ? (vh * 0.28) / ay : 1e9;
    const dist = Math.min(tx, ty);
    const ex = clamp(cx + Math.cos(ang) * dist, x0, x1);
    const ey = clamp(cy + Math.sin(ang) * dist, y0, y1);
    const col = this.def.color || '#ff9a82';
    const meta = this._moveMeta(this.attack);
    const pulse = 0.6 + 0.4 * Math.sin(this.time * 12);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(ang);
    // 指向 BOSS 的箭头（箭头三角 + 外弧）
    ctx.globalAlpha = 0.72 + 0.24 * pulse;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-4, -11);
    ctx.lineTo(-4, 11);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(4,12,18,0.85)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, -0.9, 0.9);
    ctx.stroke();
    ctx.restore();
    // 招式名 + 前摇倒计时条（横向压在屏幕边内，避免出屏）
    const label = `${this.def.name} · ${meta.name}`;
    ctx.save();
    ctx.font = 'bold 11px sans-serif';
    const tw = Math.min(vw - 24, Math.ceil(ctx.measureText(label).width) + 26);
    const bx = clamp(ex - tw / 2, 8, vw - tw - 8);
    const by = clamp(ey > vh / 2 ? ey - 34 : ey + 18, 8, vh - 26);
    ctx.fillStyle = 'rgba(4,12,18,0.78)';
    ctx.fillRect(bx, by, tw, 18);
    ctx.fillStyle = col;
    ctx.fillRect(bx, by, 2.5, 18);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#ffe6d4';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + 9, by + 9);
    // 前摇进度条
    const dur = Math.max(0.01, this.telegraphDur || this.def.telegraph);
    const k = clamp(1 - Math.max(0, this.timer) / dur, 0, 1);
    ctx.fillStyle = hexA(col, 0.8);
    ctx.fillRect(bx, by + 17, tw * k, 2);
    ctx.restore();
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
