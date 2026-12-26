


import { RUN_EVENTS, BIOME_EVENTS, runEventVariant } from './content.js';
import { AnomalyRuntime } from './anomalies.js';
import { COLOR as C, FONT } from './design/tokens.js';
import { interactRing, worldTag } from './design/worldkit.js';

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ITEM_KINDS = ['repair', 'sail', 'vortex', 'powder', 'horn', 'recon', 'light', 'cloak', 'raft', 'stasis', 'tar', 'bell', 'grapple', 'moor'];

const EVENT_ART = {
  driftChest: { id: 'eventChest', size: 124 },
  altar: { id: 'eventAltar', size: 184 },
  merchant: { id: 'eventMerchant', size: 224 },
  stormEye: { id: 'eventStormEye', size: 264 },
  survivor: { id: 'eventSurvivor', size: 156 },
};

export class RunEvents {
  constructor(map, rand, tier = 'high', images = null, opts = null) {
    this.map = map;
    this.rand = rand;
    this.tier = tier;
    this.images = images;
    
    this.opts = opts || null;
    this.list = [];
    
    this._echoes = [];
    this.t = 0;
    this._spawned = 0;
    
    this.biome = map.biome || 'reef';
    this.bio = BIOME_EVENTS[this.biome] || null;
    this._plan = this._makePlan();
    this._chainWait = [];
    this._chainLog = [];
    this.anomaly = null;
  }

  
  
  _makePlan() {
    const kinds = RUN_EVENTS.kinds.slice();
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      const tmp = kinds[i]; kinds[i] = kinds[j]; kinds[j] = tmp;
    }
    const o = this.opts || {};
    const perRun = Math.max(1, Math.min(8, o.eventCount | 0 || RUN_EVENTS.perRun));
    const times = Array.isArray(o.eventTimes) && o.eventTimes.length ? o.eventTimes : RUN_EVENTS.spawnTimes;
    const timeOf = (i) => times[i] || (34 + i * 36);
    let plans = [];
    if (!this.bio) {
      for (let i = 0; i < perRun; i++) {
        plans.push({ kind: kinds[i % kinds.length], time: timeOf(i), spot: this._spot() });
      }
    } else {
      const picked = kinds.slice(0, Math.max(1, perRun - 1));
      const mid = Math.floor(perRun / 2);
      let ci = 0;
      for (let i = 0; i < perRun; i++) {
        const time = timeOf(i);
        if (i === mid) {
          plans.push({ kind: this.bio.kind, time, spot: this._bioSpot(this.bio) });
        } else {
          const kind = picked[ci++] || 'driftChest';
          plans.push({ kind, time, spot: this._spot() });
        }
      }
    }
    // P24-21：每局在前两个事件位插入两条 ≥3 连事件链的起点（可选推进；拒绝即止）。
    const chains = ['lanternFleet1', 'whaleFall1'];
    for (let i = 0; i < chains.length && i < plans.length; i++) {
      plans[i] = { kind: chains[i], time: timeOf(i), spot: this._spot() };
    }
    return plans;
  }

  
  _bioSpot(bio) {
    const m = this.map, fx = m.fx || {};
    let p = null;
    if (bio.kind === 'reefBloom') {
      
      const gs = fx.gardens || [];
      const g = gs[gs.length - 1];
      if (g) p = { x: g.x, y: g.y };
    } else if (bio.kind === 'iceKnock') {
      const rock = (m.rocks || []).find((r) => r.kind === 'ice' && !r.sunk && !r.drift && r.r >= 40 && !r.gate)
        || (fx.gates || []).find((r) => r && !r.sunk)
        || (fx.floes || []).find((r) => r && !r.sunk);
      if (rock) p = { x: rock.x, y: rock.y };
    } else if (bio.kind === 'graveDrift') {
      const ws = fx.wrecks || [];
      const L = ws[ws.length - 1];
      if (L) p = { x: L.x, y: L.y };
    } else if (bio.kind === 'trenchHaul') {
      const rim = fx.rim || [];
      const r = rim[Math.floor(rim.length / 2)];
      if (r) p = { x: r.x, y: r.y };
    } else if (bio.kind === 'villageBlaze') {
      const L = (fx.huts || []).find((h) => h && !h.burnt);
      if (L) p = { x: L.x, y: L.y };
    }
    if (!p) return this._spot();
    return {
      x: clamp(p.x, 170, m.width - 170),
      y: clamp(p.y, 170, m.height - 170),
    };
  }

  _spot() {
    const m = this.map;
    let best = null;
    for (let tries = 0; tries < 40; tries++) {
      const a = this.rand() * TWO_PI;
      const r = m.midR * 0.55 + this.rand() * m.midR * 0.85;
      const x = clamp(m.center.x + Math.cos(a) * r, 180, m.width - 180);
      const y = clamp(m.center.y + Math.sin(a) * r, 180, m.height - 180);
      let ok = true;
      for (const s of m.spawns) if (Math.hypot(x - s.x, y - s.y) < RUN_EVENTS.safeFromSpawn) ok = false;
      if (m.chest && Math.hypot(x - m.chest.x, y - m.chest.y) < 240) ok = false;
      for (const e of this.list) if (Math.hypot(x - e.x, y - e.y) < RUN_EVENTS.minGap) ok = false;
      for (const rock of m.rocks) if (Math.hypot(x - rock.x, y - rock.y) < rock.r + 60) ok = false;
      best = { x, y };
      if (ok) return best;
    }
    return best || { x: m.center.x, y: m.center.y };
  }

  _spawn(plan, game) {
    const bio = this.bio && plan.kind === this.bio.kind ? this.bio : null;
    let def = bio || RUN_EVENTS.defs[plan.kind];
    let choice = null;
    if (!bio && def && def.variants) {
      const variant = runEventVariant(plan.kind, this.biome);
      if (variant) {
        def = Object.assign({}, def, variant);
        choice = variant.options || null;
      }
    }
    if (!bio && !choice && def && Array.isArray(def.options)) choice = def.options;
    const ev = {
      kind: plan.kind, def, bio, choice, x: plan.spot.x, y: plan.spot.y,
      age: 0, hold: 0, used: false, dead: false,
      phase: this.rand() * TWO_PI,
      driftA: this.rand() * TWO_PI,
      target: null, owner: -1, timeLeft: 0,
      ambushT: 0, inside: false, tick: 0,
      previewKey: '', persist: false, lingerT: 0, mode: '', timedOut: false,
      lure: null,
    };
    if (plan.kind === 'survivor') {
      
      let bx = 0, by = 0;
      for (let i = 0; i < 12; i++) {
        const a = this.rand() * TWO_PI;
        const d = 700 + this.rand() * 300;
        bx = clamp(ev.x + Math.cos(a) * d, 200, this.map.width - 200);
        by = clamp(ev.y + Math.sin(a) * d, 200, this.map.height - 200);
        if (Math.hypot(bx - this.map.center.x, by - this.map.center.y) < this.map.midR * 1.6) break;
      }
      ev.target = { x: bx, y: by };
    }
    if (bio) {
      
      if (bio.kind === 'villageBlaze') this._igniteEventHut(ev, game);
    }
    this.list.push(ev);
    this._cue(game, 'ui');
    if (game && game.hud) {
      
      const guide = this._spawned === 0 && game._guideText ? game._guideText('event') : '';
      const text = def.appear
        ? `${def.appear}｜${def.hint}`
        : `海面出现${def.name} · ${def.hint}`;
      game.hud.onEvent({
        type: 'banner',
        text: `${text}${guide ? ` · ${guide}` : ''}`,
        color: def.color,
        long: true,
      });
    }
  }

  update(dt, game) {
    this.t += dt;
    
    
    if (!this.anomaly && game && !game.online && game.players && game.mapGen) {
      this.anomaly = new AnomalyRuntime(this.map, game);
    }
    if (this.anomaly && !(game && game.online)) this.anomaly.update(dt, game);
    
    while (this._spawned < this._plan.length && this.t >= this._plan[this._spawned].time) {
      // 事件不与 Boss 战/契约卡同时抢占停船决策；被占用时顺延 4 秒而不是吞掉。
      // 升级面板期间世界本身已暂停，不再额外顺延，避免改变事件时序。
      const blocked = game && ((game.boss && game.boss.active)
        || (game.contracts && game.contracts.activeOffer));
      if (blocked) {
        this._plan[this._spawned].time = this.t + 4;
        break;
      }
      this._spawn(this._plan[this._spawned], game);
      this._spawned++;
    }
    
    // P24-21：连锁事件链后续幕次按延迟自动入场。
    for (let i = this._chainWait.length - 1; i >= 0; i--) {
      const c = this._chainWait[i];
      c.delay -= dt;
      if (c.delay > 0) continue;
      const blocked = game && ((game.boss && game.boss.active) || (game.contracts && game.contracts.activeOffer));
      if (blocked) { c.delay = 0.6; continue; }
      this._spawn({ kind: c.kind, time: this.t, spot: this._spot() }, game);
      this._chainLog.push({ kind: c.kind, t: Math.round(this.t), from: c.from, step: c.step });
      this._chainWait.splice(i, 1);
    }
    for (let i = this._echoes.length - 1; i >= 0; i--) {
      const e = this._echoes[i];
      e.t -= dt;
      if (e.t <= 0) {
        this._echo(e, game);
        this._echoes.splice(i, 1);
      }
    }
    if (!this.list.length) return;
    for (const ev of this.list) {
      ev.age += dt;
      const life = ev.bio ? (ev.bio.life || RUN_EVENTS.life) : RUN_EVENTS.life;
      if (ev.age > life && !ev.used) {
        if (!ev.timedOut && ev.bio) {
          ev.timedOut = true;
          this._timeoutBiome(ev, game);
        } else if (!ev.timedOut && ev.def.timeoutLine) {
          ev.timedOut = true;
          this._banner(game, ev.def.timeoutLine, ev.def.color, true);
          this._cue(game, 'ui');
        }
        ev.dead = true;
      }
      if (ev.used) {
        if (ev.persist) {
          ev.lingerT -= dt;
          this._updateBiomeLinger(ev, dt, game);
          if (ev.lingerT <= 0) { ev.persist = false; ev.fade = 0; }
        } else {
          ev.fade = (ev.fade || 0) + dt;
          if (ev.fade > 1.2) ev.dead = true;
        }
      }
      if (ev.bio) {
        this._updateBiome(ev, dt, game);
        continue;
      }
      switch (ev.kind) {
        case 'driftChest':
        case 'altar':
        case 'merchant':
        case 'tideBell':
        case 'wreckCache':
        case 'fogLamp':
        case 'lanternFleet1': case 'lanternFleet2': case 'lanternFleet3':
        case 'whaleFall1': case 'whaleFall2': case 'whaleFall3':
        case 'tideBell1': case 'tideBell2': case 'tideBell3': case 'inkMarket1': case 'inkMarket2': case 'inkMarket3': case 'boneChart1': case 'boneChart2': case 'boneChart3': this._updateChoice(ev, dt, game); break;
        case 'stormEye': this._updateStormEye(ev, dt, game); break;
        case 'survivor': this._updateSurvivor(ev, dt, game); break;
      }
    }
    this.list = this.list.filter((e) => !e.dead);
  }

  
  _near(game, ev, radius) {
    let best = null, bd = Infinity;
    for (const p of game.players || []) {
      if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
      const d = Math.hypot(p.ship.x - ev.x, p.ship.y - ev.y);
      if (d < radius && d < bd) { bd = d; best = { p, s: p.ship, d }; }
    }
    return best;
  }

  _hold(ev, near, dt) {
    if (!near) {
      ev.hold = Math.max(0, ev.hold - dt * 1.8);
      return false;
    }
    ev.hold = Math.min(RUN_EVENTS.hold, ev.hold + dt);
    return ev.hold >= RUN_EVENTS.hold;
  }

  _say(game, text, x, y, color) {
    if (game.hud) game.hud.onEvent({ type: 'item', x, y, text, color: color || '#ffe0a0' });
  }

  
  _cue(game, name, opts) {
    const map = { ui: 'eventPing', item: 'eventReward', levelup: 'eventChoice', bossSummon: 'eventHazard' };
    if (game && game.sound) game.sound.play(map[name] || name, opts);
  }

  _addScore(game, n, x, y) {
    if (game.hud) game.hud.score += n;
    game.eventScore = (game.eventScore || 0) + n;
    this._say(game, `+${n} 分`, x, y, '#ffe08a');
  }

  _dropItems(game, ev, n) {
    
    if (game._llNoItems) return;
    for (let i = 0; i < n; i++) {
      const a = this.rand() * TWO_PI;
      const d = 30 + this.rand() * 46;
      game.itemNodes.push({
        x: ev.x + Math.cos(a) * d,
        y: ev.y + Math.sin(a) * d,
        kind: ITEM_KINDS[Math.floor(this.rand() * ITEM_KINDS.length)],
        taken: false,
        fromEvent: ev.kind,
      });
    }
  }

  _ambush(game, ev, table) {
    const school = game.fishSchool;
    if (!school) return;
    for (const kind of Object.keys(table)) {
      const n = table[kind] | 0;
      for (let i = 0; i < n; i++) {
        const a = this.rand() * TWO_PI;
        const d = 70 + this.rand() * 90;
        const f = school._makeKind(
          clamp(ev.x + Math.cos(a) * d, 40, this.map.width - 40),
          clamp(ev.y + Math.sin(a) * d, 40, this.map.height - 40),
          kind, 4
        );
        school.fishes.push(f);
      }
    }
    game.events && game.events.push({ type: 'pufferBoom', x: ev.x, y: ev.y, radius: 120 });
    this._cue(game, 'bossSummon');
  }

  
  _banner(game, text, color, long = true) {
    if (game.hud) game.hud.onEvent({ type: 'banner', text, color, long });
  }

  _dropKind(game, ev, kind) {
    if (game._llNoItems || !kind) return;
    const a = this.rand() * TWO_PI;
    const d = 30 + this.rand() * 46;
    game.itemNodes.push({
      x: ev.x + Math.cos(a) * d,
      y: ev.y + Math.sin(a) * d,
      kind, taken: false, fromEvent: ev.kind,
    });
  }

  _hurtShip(game, ship, p, frac, source, ev) {
    if (!ship || !(frac > 0) || ship.invincible > 0) return;
    ship.hp = Math.max(0, ship.hp - ship.maxHp * frac);
    ship.hurt = 1;
    if (ship.hp <= 0 && p) { p.lastCause = source; p.lastKind = source; }
    game.events && game.events.push({
      type: 'shipHit', x: ship.x, y: ship.y,
      damage: Math.max(1, Math.round(ship.maxHp * frac)),
      source, kind: source, playerId: ship.playerId,
    });
    game.camera && game.camera.addShake(4);
  }

  
  
  _optionPositions(ev, cam) {
    const d = ev.bio;
    const opts = d ? d.options : ev.choice;
    if (!opts) return [];
    const src = d || ev.def;
    const portrait = !!(cam && cam.viewW && cam.viewW < 300);
    const off = portrait ? 64 : (src.offset || 110);
    const ring = portrait ? 38 : (src.ring || 52);
    let ux = 1, uy = 0;
    if (d && d.axis === 'trench') {
      const T = this.map.fx && this.map.fx.trench;
      if (T) {
        const dx = T.x - ev.x, dy = T.y - ev.y;
        const m = Math.hypot(dx, dy) || 1;
        ux = dx / m; uy = dy / m;
      }
    }
    return opts.map((opt) => {
      if (Array.isArray(opt.at)) {
        return { opt, ring, x: ev.x + opt.at[0] * off, y: ev.y + opt.at[1] * off };
      }
      return { opt, ring, x: ev.x + ux * off * opt.side, y: ev.y + uy * off * opt.side };
    });
  }

  _biomeNear(game, ev) {
    const opts = this._optionPositions(ev, game.camera);
    let best = null, bd = Infinity;
    for (const o of opts) {
      for (const p of game.players || []) {
        if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
        const dd = Math.hypot(p.ship.x - o.x, p.ship.y - o.y);
        
        
        if (dd <= o.ring + 34 && dd < bd) { bd = dd; best = { p, s: p.ship, opt: o.opt, x: o.x, y: o.y }; }
      }
    }
    return best;
  }

  _updateBiome(ev, dt, game) {
    if (ev.used) return;
    const d = ev.bio;
    
    if (d.pull) {
      const T = this.map.fx && this.map.fx.trench;
      if (T) {
        const kAge = Math.min(1, ev.age / Math.max(1, d.life || 1));
        for (const p of game.players || []) {
          if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
          const s = p.ship;
          const dx = T.x - s.x, dy = T.y - s.y;
          const dd = Math.hypot(dx, dy);
          if (dd > d.pull.radius || dd < 1) continue;
          const k = d.pull.force * kAge * dt;
          s.vx += (dx / dd) * k;
          s.vy += (dy / dd) * k;
        }
      }
    }
    const hit = this._biomeNear(game, ev);
    if (!hit) {
      ev.nearKey = '';
      
      ev.hold = Math.max(0, ev.hold - dt * 1.2);
      ev.previewKey = '';
      return;
    }
    ev.nearKey = hit.opt.key;
    if (ev.previewKey !== hit.opt.key) {
      ev.previewKey = hit.opt.key;
      this._banner(game, hit.opt.brief, hit.opt.color, true);
      this._cue(game, 'ui');
    }
    ev.hold = Math.min(RUN_EVENTS.hold, ev.hold + dt);
    if (ev.hold < RUN_EVENTS.hold) return;
    ev.hold = 0;
    ev.used = true;
    ev.fade = 0;
    this._applyBiomeOption(ev, hit, game);
  }

  _applyBiomeOption(ev, hit, game) {
    const d = ev.bio, key = hit.opt.key, s = hit.s, p = hit.p;
    if (d.kind === 'reefBloom') {
      if (key === 'harvest') {
        this._dropKind(game, ev, d.harvest.items[0]);
        this._addScore(game, d.harvest.score, ev.x, ev.y);
        this._shrinkNearbyCoral(ev);
      } else {
        ev.persist = true; ev.lingerT = d.keep.coverTime; ev.mode = 'cover';
        this._addScore(game, d.keep.score, ev.x, ev.y);
      }
    } else if (d.kind === 'iceKnock') {
      if (key === 'smash') {
        const R = d.smash;
        this._dropKind(game, ev, R.items[0]);
        this._addScore(game, R.score, ev.x, ev.y);
        if (R.heal) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * R.heal);
        this._shatterIce(ev, game, R);
        this._hurtShip(game, s, p, R.shipDamage, 'ice', ev);
      } else {
        this._addScore(game, d.answer.score, ev.x, ev.y);
      }
    } else if (d.kind === 'graveDrift') {
      if (key === 'deep') {
        const R = d.deep;
        this._dropItems(game, ev, R.items);
        this._addScore(game, R.score, ev.x, ev.y);
        this._hurtShip(game, s, p, R.shipDamage, 'salvage', ev);
        ev.persist = true; ev.lingerT = R.lureTime; ev.mode = 'lure';
      } else {
        this._dropItems(game, ev, d.shallow.items);
        this._addScore(game, d.shallow.score, ev.x, ev.y);
      }
    } else if (d.kind === 'trenchHaul') {
      if (key === 'grab') {
        this._dropItems(game, ev, d.grab.items);
        this._addScore(game, d.grab.score, ev.x, ev.y);
        const T = this.map.fx && this.map.fx.trench;
        if (T) {
          const dx = T.x - ev.x, dy = T.y - ev.y;
          const m = Math.hypot(dx, dy) || 1;
          s.vx += (dx / m) * d.grab.pullImpulse;
          s.vy += (dy / m) * d.grab.pullImpulse;
        }
        game.camera && game.camera.addShake(5);
      } else {
        this._dropItems(game, ev, d.skim.items);
        this._addScore(game, d.skim.score, ev.x, ev.y);
      }
    } else if (d.kind === 'villageBlaze') {
      if (key === 'rush') {
        const R = d.rush;
        this._dropKind(game, ev, R.items[0]);
        this._addScore(game, R.score, ev.x, ev.y);
        if (R.heal) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * R.heal);
        this._settleEventHut(ev, game, false);
        ev.persist = true; ev.lingerT = R.burnTime; ev.mode = 'burn';
        ev.burnPid = p.id; ev.burnTick = 0;
      } else {
        this._dropKind(game, ev, d.douse.items[0]);
        this._addScore(game, d.douse.score, ev.x, ev.y);
        this._settleEventHut(ev, game, true);
      }
    }
    this._banner(game, hit.opt.line, hit.opt.color, true);
    this._cue(game, 'item');
    if (hit.opt.echo) {
      this._echoes.push(Object.assign({}, hit.opt.echo, {
        t: hit.opt.echo.delay,
        x: ev.x, y: ev.y,
        pid: p ? p.id : -1,
        color: hit.opt.echo.color || hit.opt.color,
      }));
    }
  }

  
  
  _updateChoice(ev, dt, game) {
    if (ev.used) {
      
      if (ev.persist && ev.mode === 'lamp' && ev.lure) {
        const fishes = game.fishSchool && game.fishSchool.fishes;
        if (fishes) {
          const R = ev.lure.radius || 240;
          const sp = ev.lure.speed || 28;
          for (const f of fishes) {
            if (!f || f.dead) continue;
            const dx = ev.x - f.x, dy = ev.y - f.y;
            const dd = Math.hypot(dx, dy);
            if (dd > R || dd < 1) continue;
            f.x += (dx / dd) * sp * dt;
            f.y += (dy / dd) * sp * dt;
          }
        }
      }
      return;
    }
    if (ev.def && ev.def.drift) {
      ev.x += Math.cos(ev.driftA) * ev.def.drift * dt;
      ev.y += Math.sin(ev.driftA) * ev.def.drift * dt;
      if (ev.x < 120 || ev.x > this.map.width - 120) ev.driftA = Math.PI - ev.driftA;
      if (ev.y < 120 || ev.y > this.map.height - 120) ev.driftA = -ev.driftA;
    }
    // 漂流宝箱/商船：直接撞进中心仍会触发默认选项（保留原来的走位风险），
    // 停在侧边选项圈则可以选择拿或放走。
    if (ev.def && ev.def.coreAuto && Array.isArray(ev.choice) && ev.choice.length) {
      const cr = ev.def.coreRadius || ev.def.radius || 60;
      const opt0 = ev.choice[0];
      for (const p of game.players || []) {
        if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
        if (Math.hypot(p.ship.x - ev.x, p.ship.y - ev.y) > cr) continue;
        if (opt0 && opt0.needHp && p.ship.hp <= p.ship.maxHp * opt0.needHp + 1) continue;
        ev.used = true;
        ev.fade = 0;
        this._applyChoiceOption(ev, { opt: opt0, p, s: p.ship, x: ev.x, y: ev.y }, game);
        return;
      }
    }
    const hit = this._biomeNear(game, ev);
    if (!hit) {
      ev.nearKey = '';
      ev.hold = Math.max(0, ev.hold - dt * 1.2);
      ev.previewKey = '';
      return;
    }
    ev.nearKey = hit.opt.key;
    if (ev.previewKey !== hit.opt.key) {
      ev.previewKey = hit.opt.key;
      this._banner(game, hit.opt.brief, hit.opt.color, true);
      this._cue(game, 'ui');
    }
    if (hit.opt.needHp && hit.s && hit.s.hp <= hit.s.maxHp * hit.opt.needHp + 1) {
      ev.hold = 0;
      this._banner(game, '船体不足 · 无法献祭', '#ff9a82', true);
      this._cue(game, 'ui');
      return;
    }
    ev.hold = Math.min(RUN_EVENTS.hold, ev.hold + dt);
    if (ev.hold < RUN_EVENTS.hold) return;
    ev.hold = 0;
    ev.used = true;
    ev.fade = 0;
    this._applyChoiceOption(ev, hit, game);
  }

  _applyChoiceOption(ev, hit, game) {
    const opt = hit.opt, p = hit.p, s = hit.s;
    const gain = opt.gain || {}, cost = opt.cost || {}, fx = opt.effect || {};
    if (gain.score) this._addScore(game, gain.score, ev.x, ev.y);
    if (gain.items) {
      if (Array.isArray(gain.items)) {
        for (const k of gain.items) this._dropKind(game, ev, k);
      } else {
        this._dropItems(game, ev, gain.items);
      }
    }
    if (gain.heal) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * gain.heal);
    if (fx.pushFish) this._pushFish(game, ev.x, ev.y, fx.pushFish);
    if (fx.lure) {
      ev.persist = true;
      ev.lingerT = fx.lure.time || 8;
      ev.mode = 'lamp';
      ev.lure = fx.lure;
    }
    if (cost.shipDamage) this._hurtShip(game, s, p, cost.shipDamage, 'event', ev);
    if (fx.boon) {
      const boon = (ev.def && ev.def.boons && ev.def.boons[Math.floor(this.rand() * ev.def.boons.length)]) || 'hull';
      this._applyAltarBoon(game, p, s, boon);
    }
    if (cost.pullTrench) {
      const T = this.map.fx && this.map.fx.trench;
      if (T) {
        const dx = T.x - ev.x, dy = T.y - ev.y;
        const m = Math.hypot(dx, dy) || 1;
        s.vx += (dx / m) * cost.pullTrench;
        s.vy += (dy / m) * cost.pullTrench;
      }
    }
    if (cost.ambush) this._ambush(game, { x: ev.x, y: ev.y }, cost.ambush);
    if (cost.delayedAmbush) {
      const da = cost.delayedAmbush;
      this._echoes.push({
        t: da.delay, x: ev.x, y: ev.y, ambush: da.table,
        text: da.text || '', color: opt.color,
      });
    }
    if (opt.echo) {
      this._echoes.push(Object.assign({}, opt.echo, {
        t: opt.echo.delay,
        x: ev.x, y: ev.y,
        pid: p ? p.id : -1,
        color: opt.echo.color || opt.color,
      }));
    }
    if (opt.chain && opt.chain.kind) {
      const from = ev.kind;
      const step = /^(lanternFleet|whaleFall|tideBell|inkMarket|boneChart)1$/.test(from) ? 2 : 3;
      this._chainWait.push({ kind: opt.chain.kind, delay: opt.chain.delay || 14, from, step });
      this._chainLog.push({ kind: from, t: Math.round(this.t), chosen: opt.key });
    }
    if (opt.chainDone) this._chainLog.push({ kind: opt.chainDone, t: Math.round(this.t), done: true });
    this._banner(game, opt.line, opt.color, true);
    this._cue(game, 'item');
  }

  _applyAltarBoon(game, p, s, boon) {
    let text = '永久强化';
    if (boon === 'hull') {
      s.maxHp = Math.round(s.maxHp * 1.06);
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.04);
      text = '祭坛回响 · 船体上限 +6%';
    } else if (boon === 'powder') {
      if (p.cannon) p.cannon.damageAdd = (p.cannon.damageAdd || 0) + 0.8;
      text = '祭坛回响 · 炮击伤害 +0.8';
    } else if (boon === 'speed') {
      p.speedMul = (p.speedMul || 1) * 1.03;
      text = '祭坛回响 · 航速 +3%';
    } else if (boon === 'broadside') {
      const maxLv = 5;
      if (p.weapons && (p.weapons.broadside || 0) < maxLv) {
        p.weapons.broadside = (p.weapons.broadside || 0) + 1;
        if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(p.weapons.broadside);
        text = '祭坛回响 · 舷炮 +1 级';
      } else {
        s.maxHp = Math.round(s.maxHp * 1.08);
        s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.08);
        text = '祭坛回响 · 船体上限 +8%';
      }
    }
    this._cue(game, 'levelup');
    this._say(game, text, s.x, s.y - 24, '#c8a8ff');
    if (game.hud) game.hud.onEvent({ type: 'banner', text: `沉没祭坛 · ${text}`, color: '#c8a8ff', long: true });
  }

  _pushFish(game, x, y, R) {
    const fishes = game.fishSchool && game.fishSchool.fishes;
    if (!fishes) return;
    for (const f of fishes) {
      if (!f || f.dead) continue;
      const dx = f.x - x, dy = f.y - y;
      const dd = Math.hypot(dx, dy);
      if (dd < R && dd > 1) {
        f.x = x + (dx / dd) * R;
        f.y = y + (dy / dd) * R;
      }
    }
  }

  
  _echo(e, game) {
    if (e.item) this._dropKind(game, { x: e.x, y: e.y, kind: 'echo' }, e.item);
    if (e.score) this._addScore(game, e.score, e.x, e.y);
    if (e.heal) {
      const p = (game.players || []).find((q) => q && q.id === e.pid && !q.wreck && q.ship && q.ship.hp > 0);
      if (p && !(p.ship.invincible > 0)) p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * e.heal);
    }
    if (e.pushFish) {
      const fishes = game.fishSchool && game.fishSchool.fishes;
      if (fishes) {
        for (const f of fishes) {
          if (!f || f.dead) continue;
          const dx = f.x - e.x, dy = f.y - e.y;
          const dd = Math.hypot(dx, dy);
          if (dd < e.pushFish && dd > 1) {
            f.x = e.x + (dx / dd) * e.pushFish;
            f.y = e.y + (dy / dd) * e.pushFish;
          }
        }
      }
    }
    if (e.ambush) this._ambush(game, { x: e.x, y: e.y }, e.ambush);
    if (e.text) this._banner(game, e.text, e.color, true);
    this._cue(game, 'ui');
  }

  _updateBiomeLinger(ev, dt, game) {
    const d = ev.bio;
    if (ev.mode === 'cover') {
      const R = d.radius;
      for (const p of game.players || []) {
        const bl = p && p.cannon && p.cannon.bullets;
        if (bl && bl.length) {
          for (let i = bl.length - 1; i >= 0; i--) {
            const b = bl[i];
            if (Math.hypot(b.x - ev.x, b.y - ev.y) < R) bl.splice(i, 1);
          }
        }
      }
      const proj = game.fishSchool && game.fishSchool.projectiles;
      if (proj && proj.length) {
        for (let i = proj.length - 1; i >= 0; i--) {
          const b = proj[i];
          if (Math.hypot(b.x - ev.x, b.y - ev.y) < R) proj.splice(i, 1);
        }
      }
      const fishes = game.fishSchool && game.fishSchool.fishes;
      if (fishes) {
        for (const f of fishes) {
          if (!f || f.dead) continue;
          const dx = f.x - ev.x, dy = f.y - ev.y;
          const dd = Math.hypot(dx, dy);
          const r = R * 0.9 + (f.radius || 8);
          if (dd < r && dd > 0.01) {
            f.x = ev.x + (dx / dd) * r;
            f.y = ev.y + (dy / dd) * r;
          }
        }
      }
    } else if (ev.mode === 'lure' && d.deep) {
      const fishes = game.fishSchool && game.fishSchool.fishes;
      if (fishes) {
        for (const f of fishes) {
          if (!f || f.dead) continue;
          const dx = ev.x - f.x, dy = ev.y - f.y;
          const dd = Math.hypot(dx, dy);
          if (dd > d.deep.lureRadius || dd < 1) continue;
          f.x += (dx / dd) * d.deep.lureSpeed * dt;
          f.y += (dy / dd) * d.deep.lureSpeed * dt;
        }
      }
    } else if (ev.mode === 'burn' && d.rush) {
      const p = (game.players || []).find((q) => q && q.id === ev.burnPid && !q.wreck && q.ship && q.ship.hp > 0);
      if (p && !(p.ship.invincible > 0)) {
        const s = p.ship;
        s.hp = Math.max(0, s.hp - s.maxHp * d.rush.burnDps * dt);
        s.hurt = 1;
        if (s.hp <= 0) { p.lastCause = 'fire'; p.lastKind = 'fire'; }
        ev.burnTick = (ev.burnTick || 0) - dt;
        if (ev.burnTick <= 0) {
          ev.burnTick = 0.7;
          game.events && game.events.push({
            type: 'shipHit', x: s.x, y: s.y,
            damage: Math.max(1, Math.round(s.maxHp * d.rush.burnDps * 0.7)),
            source: 'fire', kind: 'fire', playerId: s.playerId,
          });
        }
      }
    }
  }

  _timeoutBiome(ev, game) {
    const d = ev.bio;
    this._banner(game, d.timeoutLine, d.color, true);
    if (d.kind === 'villageBlaze') {
      this._igniteNeighborHut(ev, game);
      this._settleEventHut(ev, game, false);
    }
    this._cue(game, 'ui');
  }

  _shrinkNearbyCoral(ev) {
    const corals = (this.map.landmarks || []).filter((L) => L && L.type === 'coral');
    let best = null, bd = 90;
    for (const L of corals) {
      const dd = Math.hypot(L.x - ev.x, L.y - ev.y);
      if (dd < bd) { bd = dd; best = L; }
    }
    if (best) {
      const k = ev.bio.harvest.shrink || 0.4;
      best.scale = Math.min(best.scale || 1, k);
      best.harvested = true;
    }
  }

  _shatterIce(ev, game, R) {
    const rocks = (this.map.rocks || []).filter((r) => r && r.kind === 'ice' && !r.sunk);
    let rock = null, bd = R.findRadius;
    for (const r of rocks) {
      const dd = Math.hypot(r.x - ev.x, r.y - ev.y);
      if (dd < bd) { bd = dd; rock = r; }
    }
    const st = game._biome;
    if (rock) {
      rock.sunk = true;
      rock.hits = 3;
      if (st && st.cracks) st.cracks.push({ x: rock.x, y: rock.y, r: rock.r * 1.6, t: 1.5, max: 1.5 });
      if (st && st.bursts) st.bursts.push({ x: rock.x, y: rock.y, r: R.shatterRadius, t: 0.6, max: 0.6 });
    }
    const cx = rock ? rock.x : ev.x;
    const cy = rock ? rock.y : ev.y;
    for (const p of game.players || []) {
      if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
      const s = p.ship;
      const dx = s.x - cx, dy = s.y - cy;
      const dd = Math.hypot(dx, dy) || 1;
      if (dd < R.shatterRadius) {
        s.vx += (dx / dd) * R.push;
        s.vy += (dy / dd) * R.push;
      }
    }
    const fishes = game.fishSchool && game.fishSchool.fishes;
    if (fishes) {
      for (const f of fishes) {
        if (!f || f.dead) continue;
        const dd = Math.hypot(f.x - cx, f.y - cy);
        if (dd > R.shatterRadius + (f.radius || 8)) continue;
        f.hp -= R.fishDamage;
        f.hitFlash = 1;
        f.slowT = Math.max(f.slowT || 0, R.fishSlow);
      }
    }
    game.camera && game.camera.addShake(6);
  }

  _igniteEventHut(ev, game) {
    const huts = (this.map.fx && this.map.fx.huts) || [];
    let best = null, bd = 1e9;
    for (const L of huts) {
      if (!L || L.burnt) continue;
      const dd = Math.hypot(L.x - ev.x, L.y - ev.y);
      if (dd < bd) { bd = dd; best = L; }
    }
    ev.hut = best;
    if (!best) return;
    best.burning = Math.max(best.burning || 0, ev.bio.igniteTime);
    best.burnMax = ev.bio.igniteTime;
    best.burnAge = 0;
    best.spreadDone = true;   
    const st = game && game._biome;
    if (st && st.burnFx) {
      st.burnFx.push({ x: best.x, y: best.y, t: ev.bio.igniteTime, max: ev.bio.igniteTime, phase: this.rand() * TWO_PI });
    }
  }

  _settleEventHut(ev, game, douse) {
    const L = ev.hut;
    if (!L) return;
    if (douse) {
      L.burning = 0;
      L.burnt = true;
      const st = game && game._biome;
      if (st && st.burnFx) {
        st.burnFx = st.burnFx.filter((f) => Math.hypot(f.x - L.x, f.y - L.y) > 30);
      }
    } else {
      L.burning = Math.min(L.burning || 0, ev.bio.finishBurn);
      L.burnt = true;        
    }
  }

  _igniteNeighborHut(ev, game) {
    const huts = (this.map.fx && this.map.fx.huts) || [];
    let best = null, bd = 1e9;
    for (const L of huts) {
      if (!L || L === ev.hut || L.burnt || L.burning > 0) continue;
      const dd = Math.hypot(L.x - ev.x, L.y - ev.y);
      if (dd < bd) { bd = dd; best = L; }
    }
    if (!best) return;
    const burn = ev.bio.spreadBurn || 4.2;
    best.burning = burn;
    best.burnMax = burn;
    best.burnAge = 0;
    best.spreadDone = false;
    const st = game && game._biome;
    if (st && st.burnFx) {
      st.burnFx.push({ x: best.x, y: best.y, t: burn, max: burn, phase: this.rand() * TWO_PI });
    }
  }

  
  _updateChest(ev, dt, game) {
    if (ev.used) return;
    ev.x += Math.cos(ev.driftA) * ev.def.drift * dt;
    ev.y += Math.sin(ev.driftA) * ev.def.drift * dt;
    if (ev.x < 120 || ev.x > this.map.width - 120) ev.driftA = Math.PI - ev.driftA;
    if (ev.y < 120 || ev.y > this.map.height - 120) ev.driftA = -ev.driftA;
    const near = this._near(game, ev, ev.def.radius + 42);
    if (!near) { ev.hold = Math.max(0, ev.hold - dt * 2); return; }
    
    if (near.d < ev.def.radius) {
      ev.used = true;
      ev.fade = 0;
      this._dropItems(game, ev, ev.def.items);
      this._addScore(game, ev.def.score, ev.x, ev.y);
      this._cue(game, 'item');
      this._ambush(game, ev, ev.def.ambush);
      this._say(game, '宝箱开启 · 伏击!', ev.x, ev.y - 20, '#ff9a82');
      if (game.hud) game.hud.onEvent({ type: 'banner', text: '漂流宝箱开启 · 伏击鱼群扑来', color: '#ff9a82' });
    }
  }

  
  _updateAltar(ev, dt, game) {
    if (ev.used) return;
    const near = this._near(game, ev, ev.def.radius);
    if (!this._hold(ev, near, dt)) return;
    const p = near.p, s = near.s;
    const cost = s.maxHp * ev.def.cost;
    if (s.hp <= cost + 1) {
      ev.hold = 0;
      this._cue(game, 'ui');
      this._say(game, '船体不足 · 无法献祭', ev.x, ev.y - 20, '#ff9a82');
      return;
    }
    s.hp -= cost;
    ev.used = true;
    ev.fade = 0;
    const boon = ev.def.boons[Math.floor(this.rand() * ev.def.boons.length)];
    let text = '永久强化';
    if (boon === 'hull') {
      s.maxHp = Math.round(s.maxHp * 1.06);
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.04);
      text = '祭坛回响 · 船体上限 +6%';
    } else if (boon === 'powder') {
      if (p.cannon) p.cannon.damageAdd = (p.cannon.damageAdd || 0) + 0.8;
      text = '祭坛回响 · 炮击伤害 +0.8';
    } else if (boon === 'speed') {
      p.speedMul = (p.speedMul || 1) * 1.03;
      text = '祭坛回响 · 航速 +3%';
    } else if (boon === 'broadside') {
      const maxLv = 5;
      if (p.weapons && (p.weapons.broadside || 0) < maxLv) {
        p.weapons.broadside = (p.weapons.broadside || 0) + 1;
        if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(p.weapons.broadside);
        text = '祭坛回响 · 舷炮 +1 级';
      } else {
        s.maxHp = Math.round(s.maxHp * 1.08);
        s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.08);
        text = '祭坛回响 · 船体上限 +8%';
      }
    }
    this._cue(game, 'levelup');
    this._say(game, text, ev.x, ev.y - 24, '#c8a8ff');
    if (game.hud) game.hud.onEvent({ type: 'banner', text: `沉没祭坛 · ${text}`, color: '#c8a8ff', long: true });
    game.events && game.events.push({ type: 'pufferBoom', x: ev.x, y: ev.y, radius: 90 });
  }

  
  _updateMerchant(ev, dt, game) {
    if (ev.used) {
      if (ev.ambushT > 0) {
        ev.ambushT -= dt;
        if (ev.ambushT <= 0) {
          ev.ambushT = 0;
          this._ambush(game, ev, ev.def.ambush);
          this._say(game, '商船追兵赶到!', ev.x, ev.y - 20, '#ff9a82');
        }
      }
      return;
    }
    const near = this._near(game, ev, ev.def.radius);
    if (!this._hold(ev, near, dt)) return;
    ev.used = true;
    ev.fade = 0;
    ev.ambushT = ev.def.ambushDelay;
    this._dropItems(game, ev, ev.def.items);
    this._cue(game, 'item');
    this._say(game, '商船卸货 · 8 秒后有追兵', ev.x, ev.y - 22, '#8fe0c0');
    if (game.hud) game.hud.onEvent({ type: 'banner', text: '商船补给到手 · 8 秒后有追兵', color: '#8fe0c0', long: true });
  }

  
  _updateStormEye(ev, dt, game) {
    ev.x += Math.cos(ev.driftA) * ev.def.drift * dt;
    ev.y += Math.sin(ev.driftA) * ev.def.drift * dt;
    if (ev.x < 160 || ev.x > this.map.width - 160) ev.driftA = Math.PI - ev.driftA;
    if (ev.y < 160 || ev.y > this.map.height - 160) ev.driftA = -ev.driftA;
    let inside = null;
    for (const p of game.players || []) {
      if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
      if (Math.hypot(p.ship.x - ev.x, p.ship.y - ev.y) < ev.def.radius) { inside = p; break; }
    }
    if (inside) {
      if (!ev.inside) {
        ev.inside = true;
        this._cue(game, 'bossSummon');
        if (game.hud) game.hud.onEvent({ type: 'banner', text: ev.def.announceIn, color: ev.def.color });
      }
      const s = inside.ship;
      s.hp = Math.max(0, s.hp - s.maxHp * ev.def.dps * dt);
      if (s.hp <= 0) { inside.lastCause = 'stormEye'; inside.lastKind = 'stormEye'; }
      ev.tick += dt;
      if (ev.tick >= ev.def.scoreEvery) {
        ev.tick -= ev.def.scoreEvery;
        this._addScore(game, ev.def.score, s.x, s.y - 16);
        if (game.hud) game.hud.onEvent({ type: 'shipHit', x: s.x, y: s.y, damage: Math.max(1, Math.round(s.maxHp * ev.def.dps * ev.def.scoreEvery)) });
      }
    } else if (ev.inside) {
      ev.inside = false;
      this._cue(game, 'ui');
      if (game.hud) game.hud.onEvent({ type: 'banner', text: ev.def.announceOut, color: '#9fe8ff' });
    }
  }

  
  _updateSurvivor(ev, dt, game) {
    if (ev.used) return;
    if (ev.owner < 0) {
      const near = this._near(game, ev, ev.def.hookRange);
      if (!this._hold(ev, near, dt)) return;
      ev.owner = near.p.id;
      ev.timeLeft = ev.def.escortTime;
      ev.hold = 0;
      this._cue(game, 'item');
      this._say(game, '已挂钩 · 护送到救援浮标', ev.x, ev.y - 22, '#9fe8cf');
      if (game.hud) game.hud.onEvent({ type: 'banner', text: '遇难船员已挂钩 · 送到救援浮标可拿大额奖励', color: '#9fe8cf', long: true });
      return;
    }
    const p = (game.players || []).find((q) => q.id === ev.owner && !q.wreck && q.ship && q.ship.hp > 0);
    if (!p) { ev.dead = true; return; }
    
    const bx = p.ship.x - Math.cos(p.ship.angle) * ev.def.follow;
    const by = p.ship.y - Math.sin(p.ship.angle) * ev.def.follow;
    ev.x += (bx - ev.x) * Math.min(1, dt * 3.2);
    ev.y += (by - ev.y) * Math.min(1, dt * 3.2);
    ev.timeLeft -= dt;
    if (Math.hypot(ev.x - ev.target.x, ev.y - ev.target.y) < 110) {
      ev.used = true;
      ev.fade = 0;
      this._addScore(game, ev.def.rewardScore, ev.target.x, ev.target.y);
      this._dropItems(game, ev, ev.def.rewardItems);
      this._cue(game, 'levelup');
      if (game.hud) game.hud.onEvent({ type: 'banner', text: '遇难船员获救 · 报酬与补给到手', color: '#9fe8cf', long: true });
      game.events && game.events.push({ type: 'rescue', x: ev.x, y: ev.y });
    } else if (ev.timeLeft <= 0) {
      ev.dead = true;
      this._cue(game, 'ui');
      if (game.hud) game.hud.onEvent({ type: 'banner', text: '遇难船员漂远了 · 护送失败', color: '#ff9a82' });
    }
  }

  
  render(ctx, cam, time = 0) {
    if (this.anomaly) this.anomaly.render(ctx, cam, time, 'under');
    for (const ev of this.list) {
      const px = ev.x - cam.x, py = ev.y - cam.y;
      if (px < -180 || px > cam.viewW + 180 || py < -180 || py > cam.viewH + 180) continue;
      const a = ev.used ? Math.max(0, 1 - (ev.fade || 0) / 1.2) : 1;
      ctx.save();
      ctx.globalAlpha = a;
      this._marker(ctx, px, py, ev, time);
      const art = EVENT_ART[ev.kind];
      const spr = art && this.images ? this.images.get(art.id) : null;
      if (ev.bio) {
        this._drawBioArt(ctx, px, py, time, ev);
      } else if (spr) {
        if (ev.kind === 'survivor') this._drawSurvivorGuide(ctx, px, py, time, ev);
        this._drawEventSprite(ctx, px, py, time, ev, spr, art.size);
      } else if (ev.kind === 'driftChest') this._drawChest(ctx, px, py, time, ev);
      else if (ev.kind === 'altar') this._drawAltar(ctx, px, py, time, ev);
      else if (ev.kind === 'merchant') this._drawMerchant(ctx, px, py, time, ev);
      else if (ev.kind === 'stormEye') this._drawStormEye(ctx, px, py, time, ev);
      else if (ev.kind === 'survivor') this._drawSurvivor(ctx, px, py, time, ev);
      else if (ev.kind === 'tideBell') this._drawTideBell(ctx, px, py, time, ev);
      else if (ev.kind === 'wreckCache') this._drawWreckCache(ctx, px, py, time, ev);
      else if (ev.kind === 'fogLamp') this._drawFogLamp(ctx, px, py, time, ev);
      else if (ev.kind.indexOf('lanternFleet') === 0) this._drawFogLamp(ctx, px, py, time, ev);
      else if (ev.kind.indexOf('whaleFall') === 0) this._drawWreckCache(ctx, px, py, time, ev);
      
      if (!ev.bio && !ev.choice) this._label(ctx, px, py, ev, cam.viewH, spr, art ? art.size : 0);
      ctx.restore();
    }
    this._edgePointer(ctx, cam, time);
  }

  
  
  _edgePointer(ctx, cam, time) {
    if (!cam || !cam.viewW || !cam.viewH) return;
    const cx = cam.viewW / 2, cy = cam.viewH / 2;
    const hw = Math.max(60, cx - 42), hh = Math.max(40, cy - 42);
    for (const ev of this.list) {
      if (!ev.bio || ev.used) continue;
      const px = ev.x - cam.x, py = ev.y - cam.y;
      if (px > -40 && px < cam.viewW + 40 && py > -40 && py < cam.viewH + 40) continue;
      const dx = px - cx, dy = py - cy;
      const k = Math.min(hw / Math.max(1e-3, Math.abs(dx)), hh / Math.max(1e-3, Math.abs(dy)));
      const ex = cx + dx * k, ey = cy + dy * k;
      const ang = Math.atan2(dy, dx);
      const pulse = 0.55 + 0.25 * Math.sin(time * 4.2 + (ev.phase || 0));
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = ev.bio.color || '#9fe8ff';
      ctx.beginPath();
      ctx.moveTo(13, 0); ctx.lineTo(-7, -9); ctx.lineTo(-3, 0); ctx.lineTo(-7, 9);
      ctx.closePath();
      ctx.fill();
      ctx.rotate(-ang);
      ctx.globalAlpha = 0.84;
      ctx.fillStyle = C.bone;
      ctx.font = `bold 11px ${FONT.display}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const d = Math.round(Math.hypot(dx, dy) / 10);
      ctx.fillText(`${d}m`, 0, ey > cam.viewH - 70 ? -20 : 20);
      ctx.restore();
    }
  }

  
  renderOver(ctx, cam, time = 0) {
    if (this.anomaly) this.anomaly.render(ctx, cam, time, 'over');
    for (const ev of this.list) {
      if (!ev.bio && !ev.choice) continue;
      const px = ev.x - cam.x, py = ev.y - cam.y;
      if (px < -180 || px > cam.viewW + 180 || py < -180 || py > cam.viewH + 180) continue;
      ctx.save();
      ctx.globalAlpha = ev.used ? Math.max(0, 1 - (ev.fade || 0) / 1.2) : 1;
      if (!ev.used) this._drawBioOptions(ctx, ev, cam, px, py, time);
      this._label(ctx, px, py, ev, cam.viewH);
      ctx.restore();
    }
  }

  
  _drawEventSprite(ctx, x, y, t, ev, spr, size) {
    let bob = 0, rot = 0, scale = 1;
    if (ev.kind === 'driftChest') {
      bob = Math.sin(t * 1.7 + ev.phase) * 3;
      rot = Math.sin(t * 0.6 + ev.phase) * 0.06;
    } else if (ev.kind === 'altar') {
      scale = 1 + Math.sin(t * 1.5 + ev.phase) * 0.018;
    } else if (ev.kind === 'merchant') {
      bob = Math.sin(t * 1.4 + ev.phase) * 1.5;
      rot = Math.sin(t * 0.55 + ev.phase) * 0.035;
    } else if (ev.kind === 'stormEye') {
      rot = t * 0.18 + ev.phase;
      scale = 1 + Math.sin(t * 1.8 + ev.phase) * 0.02;
    } else if (ev.kind === 'survivor') {
      bob = Math.sin(t * 1.6 + ev.phase) * 2.5;
      rot = Math.sin(t * 1.3 + ev.phase) * 0.08;
    }
    const k = size / Math.max(spr.width, spr.height);
    const w = spr.width * k * scale, h = spr.height * k * scale;
    ctx.save();
    ctx.translate(x, y + bob);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(spr, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  _marker(ctx, x, y, ev, t) {
    const col = ev.def.color;
    const r = ev.def.radius;
    
    ctx.save();
    ctx.globalAlpha *= 0.55 + 0.2 * Math.sin(t * 2.2 + ev.phase);
    interactRing(ctx, x, y, r, col, t + ev.phase, { alpha: 0.92 });
    ctx.restore();
    
    if (ev.hold > 0.02 && !ev.used && !ev.bio && !ev.choice) {
      const p = Math.min(1, ev.hold / RUN_EVENTS.hold);
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(x, y, r + 16, -Math.PI / 2, -Math.PI / 2 + TWO_PI * p);
      ctx.stroke();
      ctx.restore();
    }
  }

  _label(ctx, x, y, ev, viewH = 0, spr = null, size = 0) {
    const label = ev.used ? '' : ev.def.name;
    if (!label) return;
    
    let halfH = ev.def.radius * 0.75;
    if (spr && size) halfH = size * (spr.height / Math.max(spr.width, spr.height)) * 0.5;
    const below = viewH > 0 && y > viewH * 0.56;
    const gap = ev.bio ? 40 : 26;
    ctx.save();
    ctx.globalAlpha *= 0.96;
    let ly = below ? y + halfH + (ev.bio ? 40 : 7) : y - halfH - gap;
    ly += 9;
    if (viewH > 0) ly = Math.max(12, Math.min(viewH - 12, ly));
    worldTag(ctx, x, ly, label, { size: 12, accent: ev.def.color, maxW: 200 });
    ctx.restore();
  }

  
  _drawBioOptions(ctx, ev, cam, px, py, t) {
    const opts = this._optionPositions(ev, cam);
    for (const o of opts) {
      const ox = o.x - cam.x;
      const oy = o.y - cam.y;
      const active = ev.hold > 0.02 && ev.previewKey === o.opt.key;
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = o.opt.color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(ox, oy);
      ctx.stroke();
      ctx.setLineDash([]);
      const rr = o.ring + Math.sin(t * 2.2 + ev.phase) * 2;
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = o.opt.color;
      ctx.fillStyle = 'rgba(4,10,14,0.30)';
      ctx.lineWidth = active ? 3 : 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(ox, oy, rr, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      if (active) {
        const k = Math.min(1, ev.hold / RUN_EVENTS.hold);
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(ox, oy, rr + 6, -Math.PI / 2, -Math.PI / 2 + TWO_PI * k);
        ctx.stroke();
        
        ctx.globalAlpha = 0.95;
        worldTag(ctx, ox, oy, k > 0.6 ? '快好了' : '停船中', { size: 11, accent: o.opt.color });
      } else if (ev.nearKey === o.opt.key) {
        
        ctx.globalAlpha = 0.95;
        worldTag(ctx, ox, oy, '停住 1 秒', { size: 11, accent: C.brassHi });
      }
      const outward = o.y < ev.y ? -1 : 1;
      const ly = oy + outward * (o.ring + 16);
      ctx.globalAlpha = 0.96;
      worldTag(ctx, ox, ly, o.opt.label, { size: 12, accent: o.opt.color, maxW: 190 });
      ctx.restore();
    }
  }

  
  _drawBioArt(ctx, x, y, t, ev) {
    const d = ev.bio;
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.6 + ev.phase);
    ctx.save();
    ctx.translate(x, y);
    if (d.kind === 'reefBloom') {
      ctx.globalAlpha = 0.18 + 0.10 * pulse;
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.arc(0, 0, d.radius * 0.62, 0, TWO_PI); ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#ffb4a4';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.34 + Math.sin(t * 0.8 + ev.phase + i) * 0.05;
        const len = 34 + (i % 2) * 14;
        ctx.beginPath();
        ctx.moveTo(0, 12);
        ctx.quadraticCurveTo(Math.cos(a) * len * 0.5, Math.sin(a) * len * 0.5,
          Math.cos(a) * len, Math.sin(a) * len - 8);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ff8f80';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, 16, 30, 10, 0, 0, TWO_PI); ctx.stroke();
    } else if (d.kind === 'iceKnock') {
      ctx.fillStyle = 'rgba(150,210,235,0.38)';
      ctx.strokeStyle = '#dff6ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, 0, 46, 30, 0, 0, TWO_PI); ctx.fill(); ctx.stroke();
      ctx.save();
      ctx.rotate(0.5 + ev.phase * 0.1);
      ctx.strokeStyle = 'rgba(220,246,255,0.8)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo((i - 1) * 20, 24 - i * 4);
        ctx.stroke();
      }
      ctx.restore();
      
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.55 + i / 3 + ev.phase * 0.1) % 1;
        ctx.globalAlpha = (1 - k) * 0.6;
        ctx.strokeStyle = '#9fe8ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 6, 10 + k * 34, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#bfeaff';
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.55 + i / 3 + ev.phase * 0.1) % 1;
        ctx.beginPath();
        ctx.arc(Math.sin(i * 2.1 + ev.phase) * 10, 18 - k * 16, 2.2, 0, TWO_PI);
        ctx.fill();
      }
    } else if (d.kind === 'graveDrift') {
      ctx.rotate(Math.sin(t * 0.7 + ev.phase) * 0.05);
      ctx.fillStyle = '#3a2a1c';
      ctx.strokeStyle = '#d8c08a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-42, 2);
      ctx.quadraticCurveTo(-20, 22, 26, 18);
      ctx.quadraticCurveTo(44, 10, 46, 0);
      ctx.quadraticCurveTo(20, -8, -10, -8);
      ctx.quadraticCurveTo(-30, -8, -42, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(4, -8); ctx.lineTo(14, -46);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(216,192,138,0.6)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(14, -46);
      ctx.quadraticCurveTo(34 + Math.sin(t * 1.2 + ev.phase) * 6, -20, 46, -6);
      ctx.stroke();
      
      const eye = 0.5 + 0.5 * Math.sin(t * 3 + ev.phase);
      ctx.globalAlpha = 0.5 + eye * 0.4;
      ctx.fillStyle = '#ffcf8a';
      ctx.beginPath(); ctx.arc(-12, 2, 4 + eye * 2, 0, TWO_PI); ctx.fill();
    } else if (d.kind === 'trenchHaul') {
      
      for (let i = 0; i < 3; i++) {
        const k = ((t * 0.35 + i / 3) % 1);
        ctx.globalAlpha = (1 - k) * 0.45;
        ctx.strokeStyle = '#9fd8ea';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 30 + k * 52, 0, TWO_PI);
        ctx.stroke();
      }
      
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#e8d8a0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -60); ctx.lineTo(0, -14);
      ctx.stroke();
      ctx.fillStyle = '#6a4a2a';
      ctx.strokeStyle = '#c8a878';
      ctx.lineWidth = 2;
      ctx.fillRect(-18, -14, 36, 28);
      ctx.strokeRect(-18, -14, 36, 28);
      ctx.beginPath();
      ctx.moveTo(-18, -4); ctx.lineTo(18, -4);
      ctx.moveTo(0, -14); ctx.lineTo(0, 14);
      ctx.stroke();
      
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#bfeaff';
      for (let i = 0; i < 4; i++) {
        const k = ((t * 0.7 + i * 0.25 + ev.phase) % 1);
        ctx.beginPath();
        ctx.arc(Math.sin(i * 2.3 + t) * 16, 18 - k * 46, 2, 0, TWO_PI);
        ctx.fill();
      }
    } else if (d.kind === 'villageBlaze') {
      
      ctx.fillStyle = 'rgba(24,14,10,0.7)';
      ctx.fillRect(-20, -8, 40, 24);
      ctx.strokeStyle = '#c8a878';
      ctx.lineWidth = 2;
      ctx.strokeRect(-20, -8, 40, 24);
      for (let i = 0; i < 3; i++) {
        const flick = Math.sin(t * 10 + i * 2.1 + ev.phase) * 4;
        ctx.globalAlpha = (0.85 - i * 0.18) * (0.7 + 0.3 * pulse);
        ctx.fillStyle = i === 0 ? '#ff7a33' : i === 1 ? '#ffb24d' : '#ffe6a0';
        ctx.beginPath();
        ctx.moveTo((-14 + i * 9), 2);
        ctx.quadraticCurveTo((-8 + i * 9 + flick), -24 - i * 7, (0 + i * 9), -34 - i * 9);
        ctx.quadraticCurveTo((10 + i * 9 + flick), -22 - i * 6, (16 + i * 9), 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = '#3a3630';
      ctx.lineWidth = 3;
      for (let i = 0; i < 2; i++) {
        const k = ((t * 0.4 + i * 0.4) % 1);
        ctx.beginPath();
        ctx.arc(4 + Math.sin(k * 5 + i) * 8, -40 - k * 46, 5 + k * 9, 0, TWO_PI);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawChest(ctx, x, y, t, ev) {
    const bob = Math.sin(t * 1.7 + ev.phase) * 3;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.rotate(Math.sin(t * 0.6 + ev.phase) * 0.08);
    
    ctx.fillStyle = '#4a3220';
    ctx.strokeStyle = '#b89458';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(-24, -16, 48, 32);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6a4a2a';
    ctx.fillRect(-24, -16, 48, 9);
    ctx.strokeStyle = '#ffd98e';
    ctx.beginPath();
    ctx.moveTo(-4, -16); ctx.lineTo(-4, 16);
    ctx.moveTo(4, -16); ctx.lineTo(4, 16);
    ctx.stroke();
    
    ctx.globalAlpha *= 0.55 + 0.35 * Math.sin(t * 4 + ev.phase);
    ctx.fillStyle = '#ffe08a';
    ctx.fillRect(-9, -2, 18, 3);
    ctx.restore();
  }

  _drawAltar(ctx, x, y, t, ev) {
    ctx.save();
    ctx.translate(x, y);
    
    ctx.fillStyle = 'rgba(40,34,58,0.85)';
    ctx.strokeStyle = '#c8a8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 46, 30, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 18, 0, 0, TWO_PI);
    ctx.stroke();
    
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + ev.phase);
    ctx.globalAlpha *= 0.4 + 0.4 * pulse;
    ctx.fillStyle = '#ff6a7a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12 + pulse * 4, 7 + pulse * 3, 0, 0, TWO_PI);
    ctx.fill();
    
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#c8a8ff';
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + t * 0.3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 38, Math.sin(a) * 24, 2.6, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawMerchant(ctx, x, y, t, ev) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 0.55 + ev.phase) * 0.06);
    
    ctx.fillStyle = '#2a3a34';
    ctx.strokeStyle = '#8fe0c0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-34, 0);
    ctx.quadraticCurveTo(-20, 18, 0, 18);
    ctx.quadraticCurveTo(24, 18, 38, 0);
    ctx.quadraticCurveTo(22, -14, 0, -14);
    ctx.quadraticCurveTo(-22, -14, -34, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(-12, -34, 24, 22);
    ctx.strokeStyle = '#8fe0c0';
    ctx.strokeRect(-12, -34, 24, 22);
    const glow = 0.5 + 0.5 * Math.sin(t * 3 + ev.phase);
    ctx.globalAlpha *= 0.5 + glow * 0.4;
    ctx.fillStyle = '#ffe0a0';
    ctx.beginPath();
    ctx.arc(0, -20, 5 + glow * 2, 0, TWO_PI);
    ctx.fill();
    
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#6a4a2a';
    ctx.fillRect(20, -8, 12, 12);
    ctx.restore();
  }

  _drawStormEye(ctx, x, y, t, ev) {
    const R = ev.def.radius;
    ctx.save();
    ctx.translate(x, y);
    
    for (let layer = 0; layer < 2; layer++) {
      const dir = layer ? -1 : 1;
      ctx.globalAlpha = layer ? 0.4 : 0.28;
      ctx.strokeStyle = layer ? '#ffd0b0' : '#ff9a82';
      ctx.lineWidth = layer ? 2 : 3;
      for (let i = 0; i < 4; i++) {
        const a0 = dir * t * 1.2 + i * Math.PI / 2 + ev.phase;
        ctx.beginPath();
        ctx.arc(0, 0, R * (0.4 + layer * 0.35), a0, a0 + 0.9);
        ctx.stroke();
      }
    }
    
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#2a1010';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.26, 0, TWO_PI);
    ctx.fill();
    ctx.globalAlpha = 0.8 + 0.2 * Math.sin(t * 5);
    ctx.fillStyle = '#ffb090';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.1, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  
  _drawSurvivorGuide(ctx, x, y, t, ev) {
    if (ev.owner < 0 || !ev.target) return;
    const tx = ev.target.x - ev.x + x;
    const ty = ev.target.y - ev.y + y;
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = '#9fe8cf';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    const pulse = (t * 0.6) % 1;
    ctx.globalAlpha = 0.5 * (1 - pulse);
    ctx.beginPath();
    ctx.arc(tx, ty, 16 + pulse * 46, 0, TWO_PI);
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#9fe8cf';
    ctx.beginPath();
    ctx.arc(tx, ty, 4, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  _drawSurvivor(ctx, x, y, t, ev) {
    this._drawSurvivorGuide(ctx, x, y, t, ev);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 1.3 + ev.phase) * 0.12);
    
    ctx.fillStyle = '#5a4026';
    ctx.strokeStyle = '#c8a878';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 16, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-20, -6); ctx.lineTo(20, -6);
    ctx.moveTo(-20, 6); ctx.lineTo(20, 6);
    ctx.stroke();
    
    ctx.fillStyle = '#d8c8a8';
    ctx.beginPath();
    ctx.arc(0, -2, 4, 0, TWO_PI);
    ctx.fill();
    const wave = Math.sin(t * 5 + ev.phase) * 0.7;
    ctx.strokeStyle = '#d8c8a8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2, -4);
    ctx.lineTo(6, -12 + wave * 4);
    ctx.stroke();
    ctx.restore();
  }

  _drawTideBell(ctx, x, y, t, ev) {
    const col = ev.def.color || '#d8c7a4';
    ctx.save();
    ctx.translate(x, y);
    
    ctx.fillStyle = '#2a3a34';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 20, 32, 12, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-12, 16); ctx.lineTo(-2, -22);
    ctx.moveTo(12, 16); ctx.lineTo(2, -22);
    ctx.stroke();
    
    const sway = Math.sin(t * 1.6 + ev.phase) * 0.14;
    ctx.save();
    ctx.translate(0, -24);
    ctx.rotate(sway);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 8);
    ctx.stroke();
    ctx.fillStyle = '#8a6a3a';
    ctx.beginPath();
    ctx.moveTo(-13, 22);
    ctx.quadraticCurveTo(-12, 8, 0, 7);
    ctx.quadraticCurveTo(12, 8, 13, 22);
    ctx.quadraticCurveTo(0, 27, -13, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4a3220';
    ctx.beginPath(); ctx.arc(0, 25, 3.5, 0, TWO_PI); ctx.fill();
    ctx.restore();
    
    if (!ev.used) {
      for (let i = 0; i < 2; i++) {
        const k = (t * 0.6 + i * 0.5 + ev.phase * 0.1) % 1;
        ctx.globalAlpha = (1 - k) * 0.4;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, -10, 20 + k * 42, 0, TWO_PI);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawWreckCache(ctx, x, y, t, ev) {
    const col = ev.def.color || '#c8a878';
    const bob = Math.sin(t * 1.5 + ev.phase) * 2.2;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.rotate(-0.14 + Math.sin(t * 0.6 + ev.phase) * 0.03);
    
    ctx.fillStyle = '#3a2a1c';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-30, -18, 60, 38);
    ctx.strokeRect(-30, -18, 60, 38);
    
    ctx.beginPath();
    ctx.moveTo(-30, -18); ctx.lineTo(-24, -28); ctx.lineTo(24, -28); ctx.lineTo(30, -18);
    ctx.stroke();
    ctx.fillStyle = '#8a6a3a';
    ctx.fillRect(-6, -22, 12, 10);
    ctx.strokeRect(-6, -22, 12, 10);
    
    ctx.strokeStyle = '#b89458';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(20, 12); ctx.lineTo(42, -30);
    ctx.stroke();
    
    ctx.globalAlpha *= 0.5 + 0.35 * Math.sin(t * 3.2 + ev.phase);
    ctx.fillStyle = '#ffd98e';
    ctx.fillRect(-20, -6, 40, 3);
    ctx.restore();
  }

  _drawFogLamp(ctx, x, y, t, ev) {
    const col = ev.def.color || '#9fd8ea';
    const bob = Math.sin(t * 1.4 + ev.phase) * 2.6;
    ctx.save();
    ctx.translate(x, y + bob);
    
    ctx.fillStyle = '#2a3a34';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 22, 28, 10, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    
    ctx.fillStyle = 'rgba(216,199,164,0.22)';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-16, 18); ctx.lineTo(-12, -18); ctx.lineTo(12, -18); ctx.lineTo(16, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-12, -18); ctx.lineTo(0, -28); ctx.lineTo(12, -18);
    ctx.stroke();
    
    const lit = ev.used && ev.mode === 'lamp' ? 1 : 0;
    const glow = lit ? 0.5 + 0.35 * Math.sin(t * 6 + ev.phase) : 0.25 + 0.15 * Math.sin(t * 2 + ev.phase);
    ctx.globalAlpha *= glow;
    ctx.fillStyle = '#ffe0a0';
    ctx.beginPath();
    ctx.arc(0, 0, lit ? 8 : 5, 0, TWO_PI);
    ctx.fill();
    ctx.globalAlpha *= 0.45;
    ctx.beginPath();
    ctx.arc(0, 0, lit ? 30 : 18, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }
}
