// 五海域专属终局（本轮新增）：每张地图一只，攻击方式绑该图地形机制。
//   珊瑚礁湖 reef    → 珊瑚礁母：立起珊瑚礁柱封路 + 扇形礁刺
//   冰裂海峡 ice     → 冰海巨鲸：浮冰掩体 + 直线破冰冲锋（撞冰僵直）
//   渔村浅滩 village → 焚村海妖：点燃渔屋 + 火圈落点
//   沉船墓场 graveyard → 沉船缝合怪：残骸挡弹 + 三线舷炮
//   深渊裂谷 trench  → 裂谷之喉：吸力拖船 + 落石 + 环形冲击
// 数值全部在 js/content.js（本轮新开），不动 config.js 的定稿平衡。
import { CONFIG } from './config.js';
import { BIOME_BOSSES } from './content.js';
import { bossPhase2For } from './bossPhase2.js';
import { ISLES_GOLD } from './islesgold.js';
import { ART, WARN, hexA as bossHexA, inkStroke, dangerPath, dangerDisc } from './artstyle.js';
import { worldTag } from './design/worldkit.js';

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
    // P21-07：50–60% 二阶段配置（所有模式共用；Boss Rush 也走同一 _enrage）
    this.p2 = bossPhase2For(this.type);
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
      trial: !!this.trial, phase: 1, epithet: this.def.epithet || '', cue: this.def.cue || '',
      color: this.def.color || '',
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
    if (this.tide) {
      if (!this._tideOpened && d.tideMove) {
        this._tideOpened = true;
        return d.tideMove;
      }
      // P21-07：二阶段使用独立招式序列（含新招轮转），不是原招式加速
      const p2seq = this.p2 && this.p2.moveSeq && this.p2.moveSeq.length ? this.p2.moveSeq : null;
      if (p2seq) {
        const atk = p2seq[this.patternIdx % p2seq.length];
        this.patternIdx++;
        return atk;
      }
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
      const p2thr = (this.p2 && this.p2.threshold) || d.enrageAt;
      // P21-07：全部模式统一在 50–60% 血量进入二阶段（Boss Rush / 试炼复用同一触发与 _enrage）
      if (!this.tide && this.hp <= this.maxHp * p2thr) this._enrage(events, alive);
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
      case 'anchor': {
        const extra = this.tide && this.p2 && this.p2.extraAnchor ? this.p2.extraAnchor : 0;
        const cfg = extra ? { ...d.anchorFalls, n: (d.anchorFalls.n || 3) + extra } : d.anchorFalls;
        this._spawnTargetedFalls(cfg, tx, ty, 'anchor', 'anchor');
        break;
      }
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
      if (this.type === 'reef') {
        const extra = this.tide && this.p2 && this.p2.extraPillars ? this.p2.extraPillars : 0;
        this._spawnPillars(d.pillars.perCycle + extra, alive);
      }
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
      // P21-07 珊瑚柱挡礁刺：玩家可主动绕柱/贴柱借掩体（只挡礁刺，不挡船体移动）
      if (hit && this._coralBlocked(this.x, this.y, s.x, s.y)) hit = false;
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
    if (wasTideMove) recover += (this.p2 && this.p2.recoverBonus) || 0.25; // 二阶段新招后给更清楚的力竭窗口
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
    const p2 = this.p2 || {};
    if (this.type === 'reef') this._spawnPillars(1 + (p2.extraPillars || 0), alive);
    else if (this.type === 'ice') {
      const n = Math.max(1, p2.extraFloes || 1);
      for (let i = 0; i < n; i++) this._addFloe(this.rocksAdded.length, 4);
    } else if (this.type === 'village') {
      this._igniteHutsNear(ISLES_GOLD.boss.enrageIgniteHuts + (p2.extraIgniteHuts || 0));
    } else if (this.type === 'graveyard') this._shiftWrecks();
    else if (this.type === 'trench') this._collapseRim(alive || []);
    this.pendingShake = d.shake;
    const phaseName = p2.phaseName || (d.tide && d.tide.name) || '狂潮相位';
    const line = p2.line || (d.tide && d.tide.line) || d.enrageLine || `${d.name} · 狂潮相位`;
    // P19-07 规则层信号：明确告知"招式池切换"与解锁的新招，不只是换色/加血
    const newMove = d.tideMove || '';
    const newMeta = (d.moves && d.moves[newMove]) || {};
    const basePool = (d.patternSeq && d.patternSeq.length) ? d.patternSeq.slice() : [];
    const nextPool = newMove && !basePool.includes(newMove) ? basePool.concat([newMove]) : basePool.slice();
    const ruleSignal = newMove ? {
      kind: 'movePoolSwitch',
      phase: 2,
      from: basePool,
      to: nextPool,
      added: [newMove],
      newMove,
      newMoveName: newMeta.name || newMove,
      newMoveTip: newMeta.tip || '',
      text: `二阶段 · 招式池切换：解锁【${newMeta.name || newMove}】`,
    } : null;
    eventsPush(this, {
      type: 'bossRage', x: this.x, y: this.y, name: d.name, bossType: this.type,
      tide: true, trial: reason === 'trial', phase: 2, phaseName, cue: line,
      ruleSignal, newMove, newMoveName: newMeta.name || '', stageText: d.enrageLine || '',
      phase2: {
        threshold: p2.threshold || d.enrageAt, changes: (p2.changes || []).slice(),
        weakpoint: p2.weakpoint || '', playerMechanic: p2.playerMechanic || '',
      },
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
    eventsPush(this, {
      type: 'bossKill', x: this.x, y: this.y, score: d.score, relics: d.relics,
      bossType: this.type, killName: d.name, killLine: d.killLine || `斩杀${d.name} · 遗物散落海面`,
    });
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

  // P21-07 珊瑚礁母二阶段：珊瑚柱可挡礁刺（玩家可主动借柱当掩体）
  _coralBlocked(ax, ay, bx, by) {
    if (this.type !== 'reef') return false;
    for (const rock of this.map.rocks || []) {
      if (rock.sunk || !rock.coral) continue;
      const r = (rock.r || 30) * 0.9;
      if (pointSegDist(rock.x, rock.y, ax, ay, bx, by) < r) {
        const t = segT(rock.x, rock.y, ax, ay, bx, by);
        if (t > 0.04 && t < 0.94) return true;
      }
    }
    return false;
  }

  // ─────────────── 渲染 ───────────────
  renderUnder(ctx, cam, sea, images = null) {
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
    // P20-08：去掉圆形焦点光晕；有 P20-06 木刻肖像时以肖像为主辨识面（旧剪影仅作兜底）
    const portraitImg = images && images.get ? images.get(`p20Boss_${this.type}`) : null;
    if (!portraitImg) this._drawBody(ctx, t);
    this._drawPortrait(ctx, t, images);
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
      // 力竭提示：核心亮圈 + 冒泡；二阶段用各图专属色并加核心弱点刻线
      const R = this.def.exhaustedRadius;
      const coreCol = (this.tide && this.p2 && this.p2.coreColor) || '#ffe0a0';
      ctx.globalAlpha = 0.22 + 0.1 * Math.sin(t * 4);
      ctx.strokeStyle = coreCol;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      if (this.tide) {
        // 二阶段弱点核心：12 向短刻线 + 呼吸内环，读成"这里能打"
        ctx.globalAlpha = 0.42 + 0.18 * Math.sin(t * 5);
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TWO_PI + t * 0.25;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 62, Math.sin(a) * 42);
          ctx.lineTo(Math.cos(a) * 82, Math.sin(a) * 56);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 48 + 4 * Math.sin(t * 5), 0, TWO_PI);
        ctx.stroke();
      }
      ctx.fillStyle = coreCol;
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
      ctx.strokeStyle = WARN.danger;
      ctx.lineWidth = 3 + q * 5;
      ctx.beginPath();
      ctx.arc(0, 0, 120 + q * 170, 0, TWO_PI);
      ctx.stroke();
    }
    // 招式名：出招前 0.85s 贴本体上方标出，让"这一下叫什么"可直接读出
    if (this.moveLabelT > 0 && this.state === 'telegraph') {
      const meta = this._moveMeta(this.attack);
      const a = Math.min(1, this.moveLabelT / 0.25) * 0.94;
      const label = `${this.tide ? '二阶段 · ' : ''}${meta.name}`;
      ctx.save();
      ctx.globalAlpha = a;
      worldTag(ctx, 0, -155, label, { size: 11, accent: this.def.accent || WARN.hatch, maxW: 220 });
      ctx.restore();
    }
    ctx.restore();
    this._drawHazards(ctx, cam, t);
    this._drawOffscreenCue(ctx, cam, px, py, vw, vh);
  }

  _drawTelegraph(ctx, t) {
    const d = this.def;
    const atk = this.attack || (this.archetype === 'glacier' ? 'charge' : this.archetype === 'pyre' ? 'fire' : this.archetype === 'wrecklord' ? 'volley' : this.type === 'trench' ? 'ring' : 'sector');
    const dur = Math.max(0.01, this.telegraphDur || d.telegraph);
    const k = clamp(1 - Math.max(0, this.timer) / dur, 0, 1);
    ctx.save();
    if (atk === 'sector' || atk === 'cross' || atk === 'triple') {
      const cfg = atk === 'sector' ? d.sector : atk === 'cross' ? d.cross : d.triple;
      const offs = this._sectorOffsets(cfg.count || 1);
      for (let i = 0; i < offs.length; i++) {
        const c = this.aim + offs[i];
        // 敌方危险区：统一红虚线 + 斜纹 + 呼吸
        dangerPath(ctx, () => {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, cfg.radius, c - cfg.arc, c + cfg.arc);
          ctx.closePath();
        }, { t, phase: i * 0.4, bounds: { x: -cfg.radius, y: -cfg.radius, w: cfg.radius * 2, h: cfg.radius * 2 }, alpha: 0.72 + 0.28 * k, lw: 2.6 });
        // 外弧随前摇从内向外推进：把"还剩多久"画出来
        ctx.save();
        ctx.strokeStyle = hexA(WARN.hatch, 0.45 + 0.45 * k);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, cfg.inner + (cfg.radius - cfg.inner) * k, c - cfg.arc, c + cfg.arc);
        ctx.stroke();
        ctx.restore();
      }
      // 内圈安全提示
      ctx.save();
      ctx.strokeStyle = hexA(WARN.verd, 0.55);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, cfg.inner, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (atk === 'charge' || atk === 'glacierSurge') {
      const C = d.charge;
      ctx.save();
      ctx.rotate(this.aim);
      dangerPath(ctx, () => {
        ctx.beginPath();
        ctx.rect(0, -C.width / 2, C.length, C.width);
      }, { t, bounds: { x: 0, y: -C.width / 2, w: C.length, h: C.width }, lw: 2.6, dash: [14, 9] });
      // 方向箭头：从巨鲸指向冲锋终点，避免玩家误以为要绕背面
      const front = C.length * (0.25 + 0.7 * k);
      ctx.strokeStyle = hexA(WARN.hatch, 0.62);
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
      ctx.fillStyle = hexA(WARN.hatch, 0.7);
      ctx.fillRect(0, -3, front, 6);
      ctx.restore();
    } else if (atk === 'fire') {
      for (let i = 0; i < this.fireAt.length; i++) {
        const c = this.fireAt[i];
        const lx = c.x - this.x, ly = c.y - this.y;
        dangerDisc(ctx, lx, ly, d.fire.radius, d.fire.radius, {
          t, phase: i * 0.55 + (c.x * 0.013), lw: 2.6, hatchGap: 10,
        });
        // 收缩内圈：圈缩到中心即落火
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.35 * k;
        ctx.strokeStyle = WARN.hatch;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(lx, ly, Math.max(6, d.fire.radius * (1 - k)), 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
    } else if (atk === 'fireWall' || atk === 'pyreCross') {
      this._drawWalls(ctx, t, false, k);
    } else if (atk === 'volley' || atk === 'broadside') {
      const V = atk === 'volley' ? d.volley : d.tideVolley;
      ctx.lineCap = 'butt';
      for (let i = 0; i < this.rays.length; i++) {
        const a = this.rays[i];
        ctx.save();
        ctx.rotate(a);
        dangerPath(ctx, () => {
          ctx.beginPath();
          ctx.rect(0, -V.width / 2, V.length, V.width);
        }, { t, phase: i * 0.4, bounds: { x: 0, y: -V.width / 2, w: V.length, h: V.width }, lw: 2.2, hatchGap: 12 });
        // 中心虚线 + 行进光点
        ctx.strokeStyle = hexA(WARN.hatch, 0.55 + 0.25 * k);
        ctx.lineWidth = 1.6;
        ctx.setLineDash([10, 10]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(V.length, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        const tip = V.length * (0.25 + 0.7 * k);
        ctx.fillStyle = WARN.hatch;
        ctx.beginPath();
        ctx.arc(tip, 0, 4, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
      }
    } else if (atk === 'ring' || atk === 'maelstrom') {
      const R = d.ring;
      dangerPath(ctx, () => {
        ctx.beginPath();
        ctx.arc(0, 0, R.outer, 0, TWO_PI);
        ctx.arc(0, 0, R.inner, 0, TWO_PI, true);
      }, {
        t, bounds: { x: -R.outer, y: -R.outer, w: R.outer * 2, h: R.outer * 2 }, lw: 2.6,
        borderFn: () => {
          ctx.beginPath();
          ctx.arc(0, 0, R.outer, 0, TWO_PI);
          ctx.moveTo(R.inner, 0);
          ctx.arc(0, 0, R.inner, 0, TWO_PI);
        },
      });
      // 外→内推进的收缩圈：把"环击要收拢了"读出来
      ctx.save();
      ctx.strokeStyle = hexA(WARN.hatch, 0.55 + 0.35 * k);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, R.inner + (R.outer - R.inner) * (1 - k), 0, TWO_PI);
      ctx.stroke();
      // 内圈安全提示
      ctx.strokeStyle = hexA(WARN.verd, 0.55);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(0, 0, Math.max(8, R.inner - 3), 0, TWO_PI); ctx.stroke();
      ctx.setLineDash([]);
      // 吸力纹：仍保留方向感，改用敌方警示红
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = WARN.danger;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TWO_PI + t * 0.9;
        const r1 = R.outer * 0.82, r0 = R.outer * 0.92;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
      ctx.restore();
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
    ctx.globalAlpha = a * 0.8;
    ctx.strokeStyle = WARN.danger;
    ctx.lineWidth = 5;
    for (const ang of this.rays) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * V.length, Math.sin(ang) * V.length);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawHazards(ctx, cam, t) {
    // 焚村海妖火圈：持续伤害区，和玩家诱灯/灯塔/水雷同一套红虚线+斜纹危险语言，不再用暖橙
    for (const f of this.fires) {
      const x = f.x - cam.x, y = f.y - cam.y;
      const q = f.t / f.max;
      dangerDisc(ctx, x, y, f.r, f.r, {
        t, phase: (f.x * 0.017 + f.y * 0.011), lw: 2.6, hatchGap: 11, alpha: 0.82 + 0.18 * q,
      });
      // 余烬暗红脉动 + 纸色碎火星（只作燃烧生命感，不占危险色相）
      ctx.save();

      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + t * 1.4;
        const rr = f.r * (0.25 + 0.12 * Math.sin(t * 6 + i));
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = i % 2 ? WARN.danger : WARN.hatch;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8, 3 + 1.6 * Math.sin(t * 8 + i), 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }
    // 裂谷之喉落石预警
    for (const f of this.falls) {
      const x = f.x - cam.x, y = f.y - cam.y;
      const k = clamp(1 - f.t / Math.max(0.01, f.max), 0, 1);
      dangerDisc(ctx, x, y, f.r, f.r, { t, phase: (f.x * 0.02), lw: 2.4, hatchGap: 10, alpha: 0.72 + 0.28 * k });
      ctx.save();
      // 收缩内圈（读倒计时）
      ctx.globalAlpha = 0.6 + 0.3 * k;
      ctx.strokeStyle = WARN.hatch;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(4, f.r * (1 - k)), 0, TWO_PI);
      ctx.stroke();
      // 落点中心提示符：冰晶 / 锚 / 落石（形状区分，统一用警示纸色）
      ctx.strokeStyle = WARN.hatch;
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
    // 招式名纸签 + 前摇倒计时条（横向压在屏幕边内，避免出屏）
    const label = `${this.def.name} · ${meta.name}`;
    ctx.save();
    ctx.globalAlpha = 0.96;
    const tag = worldTag(ctx, ex, clamp(ey + (ey > vh / 2 ? -42 : 26), 14, vh - 14), label, {
      size: 11, accent: col, maxW: Math.max(120, vw - 24), viewW: vw,
    });
    // 前摇进度条（贴纸签下缘）
    const dur = Math.max(0.01, this.telegraphDur || this.def.telegraph);
    const k = clamp(1 - Math.max(0, this.timer) / dur, 0, 1);
    ctx.fillStyle = hexA(col, 0.85);
    ctx.fillRect(tag.x + 4, tag.y + tag.h, (tag.w - 8) * k, 2.4);
    ctx.restore();
  }

  // P20-08：P20-06 Boss 肖像/关键帧 —— 木刻线描主视觉，叠在既有剪影之上；
  // 只替换/强化外观，不改任何读招、预警、阶段或判定。
  _drawPortrait(ctx, t, images) {
    const imgs = images || this._images;
    if (!imgs || !imgs.get) return;
    const img = imgs.get(`p20Boss_${this.type}`);
    if (!img) return;
    const baseA = ctx.globalAlpha;
    const deadK = this.state === 'dead' ? Math.max(0, this.timer / 1.6) : 1;
    const breathe = 1 + 0.018 * Math.sin(t * 2.1 + (this.type === 'village' ? 1.2 : 0));
    const tumble = this.type === 'ice' ? Math.sin(t * 1.4) * 0.02 : 0;
    // 不同 Boss 的肖像占幅：鲸/缝合怪更横，海妖更窄高
    const S = this.type === 'ice' ? 344 : this.type === 'village' ? 300 : this.type === 'trench' ? 332 : 330;
    ctx.save();
    ctx.globalAlpha = baseA * (this.state === 'dead' ? deadK * 0.88 : 0.96);
    ctx.scale(breathe, breathe);
    ctx.rotate(tumble);
    // 墨底线稿衬底（非发光、非圆环）：把肖像从墨海里切出来
    ctx.fillStyle = 'rgba(6,22,27,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, S * 0.06, S * 0.46, S * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(img, -S / 2, -S / 2, S, S);
    // 铜钉四角刻线（与 P20-06 肖像边框同一语言，不遮预警）
    ctx.globalAlpha = baseA * 0.72;
    ctx.strokeStyle = ART.amber;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const r0 = S * 0.45, r1 = S * 0.52;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 + S * 0.04);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 + S * 0.04);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 五种剪影：颜色/轮廓/附属结构都不同，远看能认出是哪片海的终局
  // P18-E2：统一「绘本墨线 + 有限色块 + 焦点柔光」，剪影在 40px 仍可区分。
  _drawBody(ctx, t) {
    const baseA = ctx.globalAlpha;
    const ink = (lw = 4.2) => inkStroke(ctx, lw, ART.ink);
    if (this.type === 'ice') {
      // 冰海巨鲸：长纺锤 + 标志性大叉尾（40px 剪影第一识别点）+ 背脊冰棘 + 冰甲侧鳍
      ctx.save();
      // 大叉尾：两片宽尾叶 + 中央深缺口，40px 下也读成鲸尾而不是普通鱼
      ctx.beginPath();
      ctx.moveTo(-66, 0);
      ctx.quadraticCurveTo(-100, -26, -164, -78);
      ctx.quadraticCurveTo(-152, -36, -138, -14);
      ctx.quadraticCurveTo(-128, -3, -116, 0);
      ctx.quadraticCurveTo(-128, 3, -138, 14);
      ctx.quadraticCurveTo(-152, 36, -164, 78);
      ctx.quadraticCurveTo(-100, 26, -66, 0);
      ctx.closePath();
      ctx.fillStyle = '#123B3B';
      ctx.fill(); ink(4.8);
      ctx.fillStyle = '#2C665D';
      ctx.beginPath();
      ctx.moveTo(-78, 0);
      ctx.quadraticCurveTo(-108, -22, -152, -62);
      ctx.quadraticCurveTo(-132, -20, -112, -2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-78, 0);
      ctx.quadraticCurveTo(-108, 22, -152, 62);
      ctx.quadraticCurveTo(-132, 20, -112, 2);
      ctx.closePath();
      ctx.fill();
      // 背脊冰棘：减到 3 根大棘，避免 40px 下变成鱼骨杂刺
      for (let i = 0; i < 3; i++) {
        const x = 42 - i * 34;
        const h = 46 + (i === 1 ? 14 : 0);
        ctx.beginPath();
        ctx.moveTo(x - 16, -44);
        ctx.lineTo(x, -44 - h);
        ctx.lineTo(x + 17, -42);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? ART.iceLight : ART.ice;
        ctx.fill(); ink(3.6);
      }
      // 侧鳍
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(18, s * 40);
        ctx.quadraticCurveTo(-22, s * 96, -70, s * 74);
        ctx.quadraticCurveTo(-32, s * 52, 6, s * 28);
        ctx.closePath();
        ctx.fillStyle = '#1E5556';
        ctx.fill(); ink(4);
      }
      // 主躯干：平涂三块（暗腹 / 主背 / 左上受光）
      ctx.beginPath();
      ctx.moveTo(140, 0);
      ctx.bezierCurveTo(84, -62, -24, -70, -94, -36);
      ctx.quadraticCurveTo(-122, 0, -94, 36);
      ctx.bezierCurveTo(-24, 70, 84, 62, 140, 0);
      ctx.closePath();
      ctx.fillStyle = '#123B3B';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#2C665D';
      ctx.beginPath();
      ctx.moveTo(130, 0);
      ctx.bezierCurveTo(76, -55, -24, -62, -90, -32);
      ctx.lineTo(-88, 4);
      ctx.bezierCurveTo(-20, -24, 76, -20, 130, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#B8D6D8';
      ctx.beginPath();
      ctx.ellipse(-10, 36, 98, 24, 0.04, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      // 背部受光纸白细边
      ctx.strokeStyle = bossHexA(ART.paperLight, 0.5);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(10, -62);
      ctx.bezierCurveTo(54, -54, 92, -32, 116, -8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(140, 0);
      ctx.bezierCurveTo(84, -62, -24, -70, -94, -36);
      ctx.quadraticCurveTo(-122, 0, -94, 36);
      ctx.bezierCurveTo(-24, 70, 84, 62, 140, 0);
      ctx.closePath();
      ink(5.2);
      // 嘴线 + 眼
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(64, 18);
      ctx.quadraticCurveTo(98, 26, 134, 4);
      ctx.stroke();
      ctx.fillStyle = ART.paperLight;
      ctx.beginPath(); ctx.arc(86, -14, 7, 0, TWO_PI); ctx.fill(); ink(2.2);
      ctx.fillStyle = ART.ink;
      ctx.beginPath(); ctx.arc(88, -14, 2.6, 0, TWO_PI); ctx.fill();
      // 冰甲斑块
      ctx.fillStyle = ART.iceLight;
      for (const [px, py, rw] of [[40, -28, 16], [-4, -16, 12], [68, 26, 12]]) {
        ctx.beginPath(); ctx.ellipse(px, py, rw, rw * 0.42, -0.25, 0, TWO_PI); ctx.fill(); ink(2);
      }
      ctx.restore();
    } else if (this.type === 'village') {
      // 焚村海妖：兜帽骨面 + 火焰鬃毛 + 举爪双臂 + 灰烬裙摆
      ctx.save();
      ctx.scale(1.34, 1.34);
      // 火冠：5 簇高耸火焰从兜帽顶端升起（40px 单色剪影第一识别点：火焰王冠）
      const tongues = [
        [-46, -54, -74, -98, 24],
        [-24, -56, -42, -118, 28],
        [0, -58, 4, -132, 32],
        [24, -56, 44, -116, 28],
        [46, -54, 76, -96, 24],
      ];
      for (let i = 0; i < tongues.length; i++) {
        const [bx2, by2, tx, ty, bw] = tongues[i];
        const flick = Math.sin(t * 7 + i * 1.3) * 5;
        const lx = bx2 - bw / 2, rx2 = bx2 + bw / 2;
        const pathFn = () => {
          ctx.beginPath();
          ctx.moveTo(lx, by2);
          ctx.quadraticCurveTo((lx + tx) * 0.5 - 8, (by2 + ty) * 0.48,
            tx + flick, ty);
          ctx.quadraticCurveTo((rx2 + tx) * 0.5 + 10, (by2 + ty) * 0.55,
            rx2, by2);
          ctx.quadraticCurveTo(bx2, by2 + 14, lx, by2);
          ctx.closePath();
        };
        pathFn();
        ctx.fillStyle = i % 2 ? ART.coralLight : ART.amber;
        ctx.fill(); ink(3.4);
        // 焰心亮块
        ctx.beginPath();
        ctx.moveTo(bx2 - bw * 0.22, by2 - 4);
        ctx.quadraticCurveTo((bx2 + tx) * 0.5 - 4, (by2 + ty) * 0.52,
          tx + flick * 0.6, ty + 18);
        ctx.quadraticCurveTo((bx2 + tx) * 0.5 + 6, (by2 + ty) * 0.6,
          bx2 + bw * 0.22, by2 - 4);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? ART.amberLight : ART.paperLight;
        ctx.fill();
      }
      // 兜帽/躯干：更窄更高，暗木炭色（让火冠与双爪在剪影里读得出）
      const bodyPath = () => {
        ctx.beginPath();
        ctx.moveTo(0, -84);
        ctx.quadraticCurveTo(26, -68, 44, -34);
        ctx.quadraticCurveTo(54, 4, 44, 38);
        ctx.lineTo(30, 66);
        ctx.lineTo(-30, 66);
        ctx.lineTo(-44, 38);
        ctx.quadraticCurveTo(-54, 4, -44, -34);
        ctx.quadraticCurveTo(-26, -68, 0, -84);
        ctx.closePath();
      };
      bodyPath();
      ctx.fillStyle = '#1C1410';
      ctx.fill();
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#3A2A1C';
      ctx.beginPath(); ctx.ellipse(-14, -8, 28, 54, -0.1, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#C94B3A';
      ctx.beginPath(); ctx.ellipse(-4, 48, 34, 18, 0, 0, TWO_PI); ctx.fill();
      ctx.restore();
      bodyPath(); ink(5);
      // 双臂（画在躯干之上）：举起的长爪，剪影从身体两侧伸出
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 38, -14);
        ctx.quadraticCurveTo(s * 90, -52, s * 122, -88);
        ctx.quadraticCurveTo(s * 112, -52, s * 88, -26);
        ctx.quadraticCurveTo(s * 68, -6, s * 42, 12);
        ctx.closePath();
        ctx.fillStyle = '#2A1E14';
        ctx.fill(); ink(4);
        // 三根纸色爪
        for (let k = 0; k < 3; k++) {
          const ca = -1.05 + k * 0.34;
          const bx = s * 118, by = -82;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + s * Math.cos(ca) * 20, by + Math.sin(ca) * 20,
            bx + s * Math.cos(ca) * 32, by + Math.sin(ca) * 32);
          ctx.strokeStyle = ART.ink;
          ctx.lineWidth = 7;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.strokeStyle = ART.paper;
          ctx.lineWidth = 3.6;
          ctx.stroke();
        }
      }
      // 兜帽暗面 + 双眼 + 锯齿嘴
      ctx.fillStyle = '#0F0A08';
      ctx.beginPath();
      ctx.ellipse(0, -26, 30, 30, 0, 0, TWO_PI);
      ctx.fill(); ink(2.8);
      for (const sx of [-13, 13]) {
        ctx.fillStyle = ART.paperLight;
        ctx.beginPath(); ctx.arc(sx, -30, 7.2, 0, TWO_PI); ctx.fill(); ink(2.2);
        ctx.fillStyle = ART.coral;
        ctx.beginPath(); ctx.arc(sx, -30, 3, 0, TWO_PI); ctx.fill();
      }
      // 锯齿嘴：黑口 + 纸牙
      ctx.beginPath();
      ctx.moveTo(-18, -10);
      ctx.quadraticCurveTo(0, 3, 18, -10);
      ctx.quadraticCurveTo(9, 14, -9, 14);
      ctx.closePath();
      ctx.fillStyle = '#0F0A08';
      ctx.fill(); ink(2.2);
      ctx.fillStyle = ART.paper;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(k * 9 - 4, -4 + Math.abs(k) * 2);
        ctx.lineTo(k * 9, 5);
        ctx.lineTo(k * 9 + 4, -4 + Math.abs(k) * 2);
        ctx.closePath(); ctx.fill();
      }
      // 灰烬裙摆：五道破布条
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 15 - 9, 62);
        ctx.lineTo(i * 15 + 7 + Math.sin(t * 3 + i) * 6, 98 + Math.abs(i) * 3);
        ctx.lineTo(i * 15 + 13, 62);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? '#3A2A1C' : '#4A3420';
        ctx.fill(); ink(2.8);
      }
      ctx.restore();
    } else if (this.type === 'graveyard') {
      // 沉船缝合怪：高断桅大残帆 + 断船壳 + 肋骨 + 三炮口 + 锁链
      // 40px 单色剪影第一识别点：帆船式「桅杆 + 斜桁 + 破帆」
      ctx.save();
      // 断桅：从船壳中部直插到高空（高过其他 Boss 的体块，剪影读成桅杆）
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 19;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-4, -24); ctx.lineTo(-18, -170); ctx.stroke();
      ctx.strokeStyle = ART.woodLight;
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(-4, -24); ctx.lineTo(-18, -170); ctx.stroke();
      // 斜桁（横桁）：宽出船体两侧，剪影形成十字桅
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 13;
      ctx.beginPath(); ctx.moveTo(-88, -126); ctx.lineTo(78, -112); ctx.stroke();
      ctx.strokeStyle = ART.wood;
      ctx.lineWidth = 6.5;
      ctx.beginPath(); ctx.moveTo(-88, -126); ctx.lineTo(78, -112); ctx.stroke();
      // 大残帆：挂在桁上，宽三角破口，40px 下就是一面帆
      ctx.beginPath();
      ctx.moveTo(-72, -120);
      ctx.lineTo(64, -108);
      ctx.lineTo(48, -64);
      ctx.lineTo(22, -78);
      ctx.lineTo(2, -40);
      ctx.lineTo(-26, -70);
      ctx.lineTo(-54, -82);
      ctx.closePath();
      ctx.fillStyle = ART.paperDim; ctx.fill(); ink(3.6);
      // 桅顶破旗
      ctx.beginPath();
      ctx.moveTo(-18, -170); ctx.lineTo(28, -156); ctx.lineTo(12, -140); ctx.lineTo(-17, -150);
      ctx.closePath();
      ctx.fillStyle = ART.coral; ctx.fill(); ink(2.8);
      // 船壳：平涂木色 + 墨线（略收窄，让桅杆剪影更突出）
      const hull = () => {
        ctx.beginPath();
        ctx.moveTo(120, 0);
        ctx.quadraticCurveTo(70, -50, -4, -52);
        ctx.lineTo(-62, -30);
        ctx.lineTo(-96, 0);
        ctx.lineTo(-62, 30);
        ctx.lineTo(-4, 52);
        ctx.quadraticCurveTo(70, 50, 120, 0);
        ctx.closePath();
      };
      hull();
      ctx.fillStyle = '#3A2A1C';
      ctx.fill();
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#4A3420';
      ctx.beginPath(); ctx.ellipse(-6, -30, 98, 26, 0, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#5A4026';
      ctx.beginPath(); ctx.ellipse(-18, -40, 72, 11, 0, 0, TWO_PI); ctx.fill();
      // 板缝
      ctx.strokeStyle = bossHexA(ART.ink, 0.6);
      ctx.lineWidth = 2.2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.moveTo(-74, i * 18); ctx.lineTo(86, i * 14); ctx.stroke();
      }
      ctx.restore();
      hull(); ink(4.8);
      // 肋骨：旧纸铜弧线（粗墨底 + 纸铜亮线）
      for (let i = -2; i <= 2; i++) {
        for (const pass of [0, 1]) {
          ctx.strokeStyle = pass === 0 ? ART.ink : ART.paper;
          ctx.lineWidth = pass === 0 ? 5.4 : 2.4;
          ctx.beginPath();
          ctx.moveTo(i * 24, -48 + Math.abs(i) * 4);
          ctx.quadraticCurveTo(i * 34, 0, i * 24, 48 - Math.abs(i) * 4);
          ctx.stroke();
        }
      }
      // 三只炮口（外伸剪影）
      for (let i = -1; i <= 1; i++) {
        const cy = i * 24;
        ctx.beginPath();
        ctx.moveTo(78, cy - 8); ctx.lineTo(128, cy - 6);
        ctx.lineTo(128, cy + 6); ctx.lineTo(78, cy + 8);
        ctx.closePath();
        ctx.fillStyle = ART.slate; ctx.fill(); ink(3);
        ctx.beginPath(); ctx.arc(128, cy, 8, 0, TWO_PI);
        ctx.fillStyle = ART.ink; ctx.fill(); ink(2.4);
        ctx.fillStyle = ART.amber;
        ctx.beginPath(); ctx.arc(128, cy, 3, 0, TWO_PI); ctx.fill();
      }
      // 缝合铁链（左尾）
      for (const pass of [0, 1]) {
        ctx.strokeStyle = pass === 0 ? ART.ink : ART.paperDim;
        ctx.lineWidth = pass === 0 ? 8 : 3.6;
        ctx.beginPath();
        ctx.moveTo(-88, 0);
        ctx.quadraticCurveTo(-126, -8 + Math.sin(t * 2) * 6, -154, 2);
        ctx.stroke();
      }
      // 核心眼
      ctx.fillStyle = '#1A120C';
      ctx.beginPath(); ctx.arc(-18, -18, 17, 0, TWO_PI); ctx.fill(); ink(2.8);
      ctx.fillStyle = ART.amber;
      ctx.beginPath(); ctx.arc(-18, -18, 8, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = ART.paperLight;
      ctx.beginPath(); ctx.arc(-20, -20, 3, 0, TWO_PI); ctx.fill();
      ctx.restore();
    } else if (this.type === 'trench') {
      // 裂谷之喉：12 枚大齿锯环（40px 单色剪影第一识别点：齿环）+ 内齿 + 深渊核
      ctx.save();
      // 外围齿环：大而深的三角齿均匀咬合一圈，读成齿轮/巨口而不是圆冠
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TWO_PI + 0.1;
        const big = i % 2 === 0;
        const rr = big ? 194 : 162;
        const half = big ? 0.19 : 0.15;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a - half) * 108, Math.sin(a - half) * 80);
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.78);
        ctx.lineTo(Math.cos(a + half) * 108, Math.sin(a + half) * 80);
        ctx.closePath();
        ctx.fillStyle = big ? '#1E4A52' : '#123B3B';
        ctx.fill(); ink(4.2);
        if (big) {
          ctx.beginPath();
          ctx.moveTo(Math.cos(a - 0.07) * 126, Math.sin(a - 0.07) * 92);
          ctx.lineTo(Math.cos(a) * (rr - 12), Math.sin(a) * (rr - 12) * 0.78);
          ctx.lineTo(Math.cos(a + 0.09) * 126, Math.sin(a + 0.09) * 92);
          ctx.closePath();
          ctx.fillStyle = bossHexA(ART.ice, 0.8);
          ctx.fill();
        }
      }
      // 外环
      ctx.beginPath(); ctx.ellipse(0, 0, 128, 94, 0, 0, TWO_PI);
      ctx.fillStyle = '#0B2426'; ctx.fill(); ink(5);
      // 内环（口）
      ctx.beginPath(); ctx.ellipse(0, 0, 88, 63, 0, 0, TWO_PI);
      ctx.fillStyle = '#06161B'; ctx.fill(); ink(4);
      // 齿：内外两圈三角，纸色/冰色 + 墨线
      for (let ring = 0; ring < 2; ring++) {
        const n = ring === 0 ? 14 : 10;
        const rx = ring === 0 ? 92 : 66, ry = ring === 0 ? 66 : 48;
        const dir = ring === 0 ? -1 : 1;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TWO_PI + t * 0.08 + ring * 0.3;
          const gx = Math.cos(a) * rx, gy = Math.sin(a) * ry;
          ctx.beginPath();
          ctx.moveTo(gx - Math.sin(a) * 10, gy + Math.cos(a) * 8);
          ctx.lineTo(gx + Math.cos(a) * 22 * dir, gy + Math.sin(a) * 16 * dir);
          ctx.lineTo(gx + Math.sin(a) * 10, gy - Math.cos(a) * 8);
          ctx.closePath();
          ctx.fillStyle = ring === 0 ? ART.iceLight : ART.paper;
          ctx.fill(); ink(2.4);
        }
      }
      // 深渊核：冷光 + 墨瞳
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
      // 裂谷核心：不画圆形光晕，用四芒刻线替代
      ctx.save();
      ctx.globalAlpha *= 0.6 + 0.25 * pulse;
      ctx.strokeStyle = ART.amberLight;
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.35;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 40, Math.sin(a) * 34);
        ctx.lineTo(Math.cos(a) * (58 + pulse * 6), Math.sin(a) * (48 + pulse * 5));
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = ART.ice;
      ctx.beginPath(); ctx.arc(0, 0, 26 + pulse * 7, 0, TWO_PI); ctx.fill(); ink(3.6);
      ctx.fillStyle = ART.inkBlue;
      ctx.beginPath(); ctx.arc(0, 0, 12 + pulse * 3, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = ART.paperLight;
      ctx.beginPath(); ctx.arc(-7, -8, 4, 0, TWO_PI); ctx.fill();
      ctx.restore();
    } else {
      // 珊瑚礁母：3 根粗鹿角珊瑚冠（40px 单色剪影第一识别点：王冠）+ 垂须 + 核心眼
      ctx.save();
      // 触须（先画在身体后）：减到 3 条粗须，剪影不糊成毛边
      const tent = [
        [-34, 50, -92, 78, -138, 66],
        [-28, 66, -82, 106, -126, 108],
        [-16, 80, -58, 116, -86, 122],
      ];
      for (let i = 0; i < tent.length; i++) {
        const [x0, y0, cx, cy, ex, ey] = tent[i];
        const sway = Math.sin(t * 2 + i) * 6;
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx, cy, ex + sway, ey);
        ctx.stroke();
        ctx.strokeStyle = i % 2 ? ART.coral : '#8A4A42';
        ctx.lineWidth = 9;
        ctx.stroke();
      }
      // 鹿角珊瑚冠：3 根粗主枝 + 分叉，宽底圆梢；40px 下读成王冠而非海胆
      const antlers = [
        { x0: 0, y0: -34, fx: 2, fy: -98, tips: [[2, -150], [-34, -130], [36, -126]] },
        { x0: -42, y0: -28, fx: -76, fy: -84, tips: [[-120, -112], [-58, -136]] },
        { x0: 42, y0: -28, fx: 78, fy: -82, tips: [[122, -110], [60, -134]] },
      ];
      for (let i = 0; i < antlers.length; i++) {
        const A = antlers[i];
        const col = i === 1 ? ART.coral : (i === 2 ? ART.amber : ART.coralLight);
        const drawTrunk = (lw, color) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = lw;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(A.x0, A.y0);
          ctx.lineTo(A.fx, A.fy);
          for (const [tx, ty] of A.tips) {
            ctx.moveTo(A.fx, A.fy);
            ctx.lineTo(tx, ty);
          }
          ctx.stroke();
        };
        drawTrunk(21, ART.ink);
        drawTrunk(12, col);
        // 受光细边
        ctx.strokeStyle = bossHexA(ART.paperLight, 0.5);
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(A.x0 - 2, A.y0 - 2);
        ctx.lineTo(A.fx - 2, A.fy - 2);
        ctx.stroke();
        for (const [tx, ty] of A.tips) {
          ctx.fillStyle = ART.paperLight;
          ctx.beginPath(); ctx.arc(tx, ty, 8.5, 0, TWO_PI); ctx.fill(); ink(2.4);
        }
      }
      // 主冠：平涂三块（位置略下移，给头顶鹿角让出剪影空间）
      ctx.beginPath(); ctx.ellipse(0, 12, 116, 76, 0, 0, TWO_PI);
      ctx.fillStyle = '#3A2A20'; ctx.fill(); ink(5);
      ctx.save(); ctx.clip();
      ctx.fillStyle = ART.coral;
      ctx.beginPath(); ctx.ellipse(-16, -4, 88, 52, -0.1, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = ART.coralLight;
      ctx.beginPath(); ctx.ellipse(-28, -18, 52, 26, -0.16, 0, TWO_PI); ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.ellipse(0, 12, 116, 76, 0, 0, TWO_PI); ink(5);
      // 表面孔洞/水螅点
      ctx.fillStyle = ART.ink;
      for (const [px, py, pr] of [[-52, 30, 8], [4, 46, 6], [-74, 4, 5], [38, 36, 5]]) {
        ctx.beginPath(); ctx.arc(px, py, pr, 0, TWO_PI); ctx.fill();
      }
      // 裂口：锯齿黑嘴 + 纸白齿，Boss 的压迫感来自“脸”
      ctx.beginPath();
      ctx.moveTo(-38, 24);
      ctx.quadraticCurveTo(2, 48, 44, 26);
      ctx.quadraticCurveTo(18, 56, -22, 50);
      ctx.closePath();
      ctx.fillStyle = '#120B0A';
      ctx.fill(); ink(3);
      ctx.fillStyle = ART.paper;
      for (let i = 0; i < 5; i++) {
        const tx = -26 + i * 14, ty = 34 + Math.abs(i - 2) * 1.5;
        ctx.beginPath();
        ctx.moveTo(tx - 4, ty - 4); ctx.lineTo(tx, ty + 8); ctx.lineTo(tx + 4, ty - 4);
        ctx.closePath(); ctx.fill(); ink(1.6);
      }
      // 核心眼：纸白虹膜 + 墨瞳 + 光晕
      // 核心眼：灯金四芒刻线（不画圆形光晕）
      ctx.save();
      ctx.globalAlpha *= 0.55 + 0.2 * Math.sin(t * 2.2);
      ctx.strokeStyle = ART.amberLight;
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.35;
        ctx.beginPath();
        ctx.moveTo(34 + Math.cos(a) * 22, Math.sin(a) * 22);
        ctx.lineTo(34 + Math.cos(a) * 36, Math.sin(a) * 36);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = ART.paperLight;
      ctx.beginPath(); ctx.arc(34, 0, 17, 0, TWO_PI); ctx.fill(); ink(3);
      ctx.fillStyle = ART.amber;
      ctx.beginPath(); ctx.arc(34, 0, 11, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = ART.ink;
      ctx.beginPath(); ctx.arc(36, 0, 5.4, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = ART.paperLight;
      ctx.beginPath(); ctx.arc(32, -4, 2.2, 0, TWO_PI); ctx.fill();
      ctx.restore();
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
