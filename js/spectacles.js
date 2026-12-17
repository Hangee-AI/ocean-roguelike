// P19-05 五海必见奇观：每张海图每局固定触发 1 次，确定性出现、可视化 + 音效 + 规则触碰。
// 与 P19-06 潮汐异象并行：本模块只读写 game.spectacle / 自己的 stats、计时与拾取物，
// 不碰 RunEvents.anomaly / hud.anomaly / __anomalyRuntime，也不消耗 eventRand 随机流。
import { CONFIG } from './config.js';

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 固定触发时刻（局内秒）：早于 1:00 潮汐与 2:50 BOSS，每局必见。
export const SPECTACLE_AT = 40;
const WARN_DUR = 2.4;
const FADE_DUR = 1.2;

export const SPECTACLE_ORDER = ['reef', 'ice', 'graveyard', 'trench', 'village'];

// 五个海域各一套：名字/一句话/颜色/规则同源；键位与 map.biome 完全一致。
export const SPECTACLES = {
  reef: {
    id: 'coralBloom',
    biome: 'reef',
    name: '万珊瑚开',
    short: '珊瑚花潮',
    color: '#ffb0a0',
    accent: '#8fe0c0',
    at: SPECTACLE_AT,
    warn: WARN_DUR,
    duration: 7.4,
    announce: '整片礁盘同时开花，花潮把鱼群推开，花心落下光籽',
    rule: '推开鱼群 + 花籽资源',
  },
  ice: {
    id: 'iceCalving',
    biome: 'ice',
    name: '冰峡崩雪',
    short: '冰崩裂峡',
    color: '#bfeaff',
    accent: '#dff6ff',
    at: SPECTACLE_AT,
    warn: WARN_DUR,
    duration: 7.4,
    announce: '冰崖裂响，落冰封住水道，也砸开一道新缺口',
    rule: '可躲落冰 + 碎冰开道',
  },
  graveyard: {
    id: 'ghostBroadside',
    biome: 'graveyard',
    name: '沉船鸣炮',
    short: '鬼舰齐射',
    color: '#d8c08a',
    accent: '#9fe0c0',
    at: SPECTACLE_AT,
    warn: WARN_DUR,
    duration: 7.6,
    announce: '沉船浮起转动炮门，避开齐射，捞走漂出的箱',
    rule: '可躲齐射 + 打捞补给',
  },
  trench: {
    id: 'abyssGeyser',
    biome: 'trench',
    name: '裂谷喷涌',
    short: '热泉齐喷',
    color: '#9fd8ea',
    accent: '#ffb070',
    at: SPECTACLE_AT,
    warn: WARN_DUR,
    duration: 7.4,
    announce: '沟底热泉沿沟缘接连喷起，避开喷柱，借水力脱身',
    rule: '可躲喷柱 + 推力改道',
  },
  village: {
    id: 'lanternTide',
    biome: 'village',
    name: '渔火灯潮',
    short: '灯船渡潮',
    color: '#ffcf8a',
    accent: '#ff9a5c',
    at: SPECTACLE_AT,
    warn: WARN_DUR,
    duration: 7.8,
    announce: '渔火顺潮而来，跟着灯船借暖流，捡起一路灯芯',
    rule: '灯芯资源 + 暖流推船',
  },
};

function alivePlayers(game) {
  return ((game && game.players) || []).filter((p) => p && !p.wreck && p.ship && p.ship.hp > 0);
}

function nearestOf(list, x, y) {
  let best = null;
  let bd = Infinity;
  for (const item of list || []) {
    if (!item) continue;
    const d = Math.hypot(item.x - x, item.y - y);
    if (d < bd) { bd = d; best = item; }
  }
  return best;
}

function unit(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.hypot(dx, dy);
  if (d < 1e-3) return { x: 1, y: 0, d: 0 };
  return { x: dx / d, y: dy / d, d };
}

function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const l2 = vx * vx + vy * vy;
  let t = l2 > 1e-6 ? ((px - ax) * vx + (py - ay) * vy) / l2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

function pathAt(points, s) {
  if (!points || !points.length) return { x: 0, y: 0, tx: 1, ty: 0 };
  let total = 0;
  const segs = [];
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    if (d > 1e-3) { segs.push({ a: points[i - 1], b: points[i], d }); total += d; }
  }
  if (!segs.length) {
    return { x: points[0].x, y: points[0].y, tx: 1, ty: 0 };
  }
  let want = clamp(s, 0, 1) * total;
  for (const sg of segs) {
    if (want <= sg.d || sg === segs[segs.length - 1]) {
      const k = clamp(want / sg.d, 0, 1);
      return {
        x: sg.a.x + (sg.b.x - sg.a.x) * k,
        y: sg.a.y + (sg.b.y - sg.a.y) * k,
        tx: (sg.b.x - sg.a.x) / sg.d,
        ty: (sg.b.y - sg.a.y) / sg.d,
      };
    }
    want -= sg.d;
  }
  const last = segs[segs.length - 1];
  return { x: last.b.x, y: last.b.y, tx: (last.b.x - last.a.x) / last.d, ty: (last.b.y - last.a.y) / last.d };
}

export class SpectacleRuntime {
  constructor(map, game) {
    this.map = map;
    this.game = game;
    this.biome = (map && map.biome) || 'reef';
    this.def = SPECTACLES[this.biome] || SPECTACLES.reef;
    this.t = 0;
    this.state = 'idle';        // idle → warn → active → fade → done
    this.stateT = 0;
    this.anchor = { x: map.center.x, y: map.center.y };
    this.radius = 220;
    this.pickups = [];
    this.iceZones = [];
    this.lanes = [];
    this.geysers = [];
    this.rafts = [];
    this.path = [];
    this._targetRock = null;
    this._vx = 0;
    this._vy = 0;
    this.stats = {
      biome: this.biome,
      id: this.def.id,
      fired: 0,
      activated: 0,
      firedAt: null,
      fishPushed: 0,
      pickups: 0,
      itemPickups: 0,
      routeOpened: 0,
      iceStrikes: 0,
      iceHits: 0,
      volleys: 0,
      volleyHits: 0,
      eruptions: 0,
      geyserHits: 0,
      raftRides: 0,
      soundStart: 0,
      soundPeak: 0,
    };
    if (game) {
      game.spectacle = this;
      if (Array.isArray(game.spectacles)) game.spectacles.push(this);
    }
  }

  _low(game) {
    return !!(game && (game.renderTier === 'low'
      || (typeof game._fxReduced === 'function' && game._fxReduced())
      || (game.settings && game.settings.effectsLevel === 'low')));
  }

  _cue(game, phase) {
    if (!game || !game.sound || typeof game.sound.play !== 'function') return;
    game.sound.play('spectacle', { biome: this.biome, phase });
    if (phase === 'start') this.stats.soundStart++;
    else if (phase === 'peak') this.stats.soundPeak++;
  }

  _banner(game, text, color) {
    if (game && game.hud && typeof game.hud.onEvent === 'function') {
      game.hud.onEvent({ type: 'banner', text, color: color || this.def.color, long: true });
    }
  }

  _say(game, x, y, text, color) {
    if (game && game.hud && typeof game.hud.onEvent === 'function') {
      game.hud.onEvent({ type: 'item', x, y, text, color: color || this.def.color });
    }
  }

  _addScore(game, n, x, y, text) {
    if (!game || !game.hud) return;
    game.hud.score = (game.hud.score || 0) + n;
    if (text) this._say(game, x, y, text, '#ffe08a');
  }

  _shoveShip(ship, dx, dy) {
    if (!dx && !dy) return;
    const m = this.map;
    const nx = clamp(ship.x + dx, 36, m.width - 36);
    const ny = clamp(ship.y + dy, 36, m.height - 36);
    for (const r of m.rocks || []) {
      if (!r || r.sunk) continue;
      const rr = (r.r || 0) + (ship.radius || 16) * 0.6;
      if (Math.hypot(nx - r.x, ny - r.y) < rr) return;
    }
    ship.x = nx;
    ship.y = ny;
  }

  _hurtShip(game, ship, p, frac, source, kind, pushX = 0, pushY = 0) {
    if (!ship || ship.hp <= 0) return false;
    if (ship.invincible > 0 || ship.airborne > 0) return false;
    const dmg = ship.maxHp * frac;
    ship.hp = Math.max(0, ship.hp - dmg);
    ship.hurt = 1;
    // 直接位移改道（不受受击击退上限压制，且不会穿过礁石）
    if (pushX || pushY) this._shoveShip(ship, pushX, pushY);
    if (ship.hp <= 0 && p) { p.lastCause = source; p.lastKind = kind || source; }
    if (game.events) {
      game.events.push({
        type: 'shipHit', x: ship.x, y: ship.y,
        damage: Math.max(1, Math.round(dmg)),
        source, kind: kind || source, playerId: ship.playerId,
      });
    }
    if (game.camera) game.camera.addShake(5);
    return true;
  }

  _pushFish(game, cx, cy, radius, push, slow = 0) {
    const fishes = game.fishSchool && game.fishSchool.fishes;
    if (!fishes) return 0;
    let n = 0;
    for (const f of fishes) {
      if (!f || f.dead) continue;
      const dx = f.x - cx, dy = f.y - cy;
      const dd = Math.hypot(dx, dy);
      if (dd > radius || dd < 1) continue;
      const k = Math.max(0, 1 - dd / radius);
      const nx = f.x + (dx / dd) * push * (0.45 + 0.55 * k);
      const ny = f.y + (dy / dd) * push * (0.45 + 0.55 * k);
      f.x = clamp(nx, 30, this.map.width - 30);
      f.y = clamp(ny, 30, this.map.height - 30);
      if (slow > 0) f.slowT = Math.max(f.slowT || 0, slow);
      f.hitFlash = Math.max(f.hitFlash || 0, 0.15);
      n++;
    }
    return n;
  }

  _spawnPickup(x, y, kind, value, label, color) {
    this.pickups.push({
      x: clamp(x, 40, this.map.width - 40),
      y: clamp(y, 40, this.map.height - 40),
      kind, value: value || 0, label: label || '', color: color || this.def.color,
      taken: false, age: 0, phase: (this.pickups.length * 1.7) % TWO_PI,
    });
  }

  _pickAnchor(game, px, py) {
    const map = this.map;
    const fx = map.fx || {};
    const c = map.center;
    if (this.biome === 'reef') {
      const g = nearestOf(fx.gardens, px, py);
      if (g) {
        this.radius = Math.max(200, (g.r || 120) * 1.5);
        return { x: g.x, y: g.y };
      }
      return { x: c.x, y: c.y };
    }
    if (this.biome === 'ice') {
      const gate = nearestOf((fx.gates || []).filter((r) => r && !r.sunk), px, py);
      const rock = gate || nearestOf(
        (map.rocks || []).filter((r) => r && r.kind === 'ice' && !r.sunk && !r.drift && (r.r || 0) >= 36),
        px, py
      );
      this._targetRock = rock || null;
      if (rock) {
        this.radius = 220;
        return { x: rock.x, y: rock.y };
      }
      return { x: c.x, y: c.y };
    }
    if (this.biome === 'graveyard') {
      const ws = (fx.wrecks || []).filter((L) => L && !L.sunk);
      const big = ws.filter((L) => L.big);
      const w = nearestOf(big.length ? big : ws, px, py);
      if (w) {
        this.radius = 230;
        return { x: w.x, y: w.y };
      }
      return { x: c.x, y: c.y };
    }
    if (this.biome === 'trench') {
      const T = fx.trench;
      if (T) {
        this.radius = Math.max(240, T.r1 * 0.72);
        return { x: T.x, y: T.y };
      }
      return { x: c.x, y: c.y };
    }
    // village
    const v = fx.village;
    if (v) {
      this.radius = 230;
      return { x: v.x, y: v.y };
    }
    const hut = nearestOf(fx.huts, px, py);
    if (hut) {
      this.radius = 210;
      return { x: hut.x, y: hut.y };
    }
    return { x: c.x, y: c.y };
  }

  _begin(game) {
    const alive = alivePlayers(game);
    const ref = alive[0] || (game.players && game.players[0]);
    const px = ref && ref.ship ? ref.ship.x : this.map.center.x;
    const py = ref && ref.ship ? ref.ship.y : this.map.center.y;
    this.anchor = this._pickAnchor(game, px, py);
    this.state = 'warn';
    this.stateT = 0;
    this.stats.fired = 1;
    this.stats.firedAt = +this.t.toFixed(2);
    this._banner(game, `${this.def.name} · ${this.def.announce}`, this.def.color);
    this._cue(game, 'start');
    this._prepareWarn(game, px, py);
  }

  _prepareWarn(game, px, py) {
    const m = this.map;
    if (this.biome === 'trench') {
      const T = (m.fx && m.fx.trench) || { x: this.anchor.x, y: this.anchor.y, r0: 120, r1: 320 };
      // 热泉沿沟心内环齐喷：始终在玩家/镜头可读范围内，不靠随机点
      const ring = Math.max(150, (T.r0 || 160) * 1.15);
      const pts = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TWO_PI + 0.38;
        pts.push({
          x: T.x + Math.cos(a) * ring,
          y: T.y + Math.sin(a) * ring * 0.92,
          phase: i * 1.3,
        });
      }
      this.geysers = pts.map((p, i) => ({
        x: p.x, y: p.y, r: 60 + (i % 2) * 6,
        warn: 1.05 + i * 0.38, t: 0, erupted: false, flash: 0, phase: p.phase || i * 1.1,
      }));
    } else if (this.biome === 'village') {
      // 沿渔村朝海心的方向铺一条灯潮弧线；不依赖随机数
      const toC = unit(this.anchor.x, this.anchor.y, m.center.x, m.center.y);
      const dx = toC.d > 40 ? toC.x : 1;
      const dy = toC.d > 40 ? toC.y : 0;
      const pxv = -dy, pyv = dx;
      const len = Math.min(560, Math.max(320, toC.d * 0.72));
      this.path = [];
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const along = (t - 0.12) * len;
        const bend = Math.sin(t * Math.PI) * 74;
        this.path.push({
          x: clamp(this.anchor.x + dx * along + pxv * bend, 60, m.width - 60),
          y: clamp(this.anchor.y + dy * along + pyv * bend, 60, m.height - 60),
        });
      }
    }
  }

  _activate(game) {
    this.state = 'active';
    this.stateT = 0;
    this.stats.activated = 1;
    this._cue(game, 'peak');
    if (game.camera) game.camera.addShake(6);
    if (game.vfx && typeof game.vfx.shock === 'function') {
      game.vfx.shock(this.anchor.x, this.anchor.y, this.radius, this.def.color, 0.7);
    }
    if (this.biome === 'reef') this._activateReef(game);
    else if (this.biome === 'ice') this._activateIce(game);
    else if (this.biome === 'graveyard') this._activateGraveyard(game);
    else if (this.biome === 'trench') this._activateTrench(game);
    else if (this.biome === 'village') this._activateVillage(game);
  }

  _activateReef(game) {
    const a = this.anchor;
    const R = Math.max(300, this.radius * 1.6);
    this.stats.fishPushed += this._pushFish(game, a.x, a.y, R, 170, 1.3);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TWO_PI - 0.5;
      const d = this.radius * 0.48;
      const item = i === 0;
      this._spawnPickup(
        a.x + Math.cos(ang) * d, a.y + Math.sin(ang) * d,
        item ? 'item' : 'score', item ? 0 : 18,
        item ? '花心 · 修补包' : '花籽 +18',
        item ? '#ffe08a' : '#ffb0a0'
      );
    }
  }

  _activateIce(game) {
    const rock = this._targetRock;
    if (rock) {
      if (!rock.sunk) {
        rock.sunk = true;
        rock.hits = 3;
        const st = game._biome;
        if (st && st.cracks) st.cracks.push({ x: rock.x, y: rock.y, r: (rock.r || 48) * 1.7, t: 1.5, max: 1.5 });
        if (st && st.bursts) st.bursts.push({ x: rock.x, y: rock.y, r: 150, t: 0.7, max: 0.7 });
      }
      this.stats.routeOpened = 1;
    }
    const toC = unit(this.anchor.x, this.anchor.y, this.map.center.x, this.map.center.y);
    const dirX = toC.d > 20 ? toC.x : 1;
    const dirY = toC.d > 20 ? toC.y : 0;
    const perpX = -dirY, perpY = dirX;
    const offs = [-150, -50, 50, 150];
    this.iceZones = offs.map((o, i) => ({
      x: clamp(this.anchor.x + perpX * o + dirX * 34, 50, this.map.width - 50),
      y: clamp(this.anchor.y + perpY * o + dirY * 34, 50, this.map.height - 50),
      r: 58, warn: 1.45 + (i % 2) * 0.28, t: 0, struck: false, flash: 0,
      seed: i * 1.9 + 0.4,
    }));
    // 保证落点在陆上时也覆盖不到玩家出生点：若离任意船太近仍保留，作为可躲预警
    if (game.camera) game.camera.addShake(8);
    if (game.vfx && typeof game.vfx.splash === 'function') game.vfx.splash(this.anchor.x, this.anchor.y, 1.2);
  }

  _activateGraveyard(game) {
    const toC = unit(this.anchor.x, this.anchor.y, this.map.center.x, this.map.center.y);
    const fx = toC.d > 20 ? toC.x : 1;
    const fy = toC.d > 20 ? toC.y : 0;
    const sx = -fy, sy = fx; // 横向齐射
    const len = 270;
    this.lanes = [1, -1].map((side, i) => {
      const ox = this.anchor.x + fx * side * 92;
      const oy = this.anchor.y + fy * side * 92;
      return {
        ax: clamp(ox - sx * len, 20, this.map.width - 20),
        ay: clamp(oy - sy * len, 20, this.map.height - 20),
        bx: clamp(ox + sx * len, 20, this.map.width - 20),
        by: clamp(oy + sy * len, 20, this.map.height - 20),
        w: 74, warn: 1.65 + i * 0.18, t: 0, fired: false, flash: 0, side,
      };
    });
    this._gx = fx; this._gy = fy; this._gsx = sx; this._gsy = sy;
  }

  _activateTrench(game) {
    for (const g of this.geysers) {
      g.t = 0;
      g.erupted = false;
      g.flash = 0;
    }
    this.pickups.length = 0;
    if (game.camera) game.camera.addShake(5);
  }

  _activateVillage(game) {
    this.rafts = [];
    for (let i = 0; i < 3; i++) {
      this.rafts.push({ s: 0.05 + i * 0.3, given: false, phase: i * 2.1 });
    }
    this.pickups.length = 0;
    for (let i = 0; i < 5; i++) {
      const pt = pathAt(this.path, 0.12 + i * 0.19);
      const item = i === 2;
      this._spawnPickup(
        pt.x + (i % 2 ? 18 : -18), pt.y + (i % 2 ? -14 : 14),
        item ? 'item' : 'score', item ? 0 : 16,
        item ? '灯芯 · 修补包' : '灯芯 +16',
        item ? '#ffe08a' : '#ffcf8a'
      );
    }
  }

  _end(game) {
    this.state = 'fade';
    this.stateT = 0;
    this.pickups.length = 0;
    this.iceZones.length = 0;
    this.lanes.length = 0;
    this.rafts.length = 0;
  }

  update(dt, game) {
    if (!game || game.finished) return;
    this.t += dt;
    if (this.state === 'idle') {
      if (this.t >= this.def.at) this._begin(game);
      return;
    }
    if (this.state === 'warn') {
      this.stateT += dt;
      if (this.stateT >= this.def.warn) this._activate(game);
      return;
    }
    if (this.state === 'active') {
      this.stateT += dt;
      this._updatePickups(dt, game);
      if (this.biome === 'ice') this._updateIce(dt, game);
      else if (this.biome === 'graveyard') this._updateGraveyard(dt, game);
      else if (this.biome === 'trench') this._updateTrench(dt, game);
      else if (this.biome === 'village') this._updateVillage(dt, game);
      if (this.stateT >= this.def.duration) this._end(game);
      return;
    }
    if (this.state === 'fade') {
      this.stateT += dt;
      if (this.stateT >= FADE_DUR) this.state = 'done';
    }
  }

  _updatePickups(dt, game) {
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      pk.age += dt;
      for (const p of alivePlayers(game)) {
        const s = p.ship;
        if (Math.hypot(s.x - pk.x, s.y - pk.y) > 48 + (s.radius || 16) * 0.3) continue;
        pk.taken = true;
        this.stats.pickups++;
        if (pk.kind === 'item') {
          if (!game._llNoItems) {
            if (!Array.isArray(game.itemNodes)) game.itemNodes = [];
            game.itemNodes.push({ x: pk.x, y: pk.y, kind: 'repair', taken: false, fromEvent: 'spectacle' });
            this.stats.itemPickups++;
          } else {
            this._addScore(game, 20, pk.x, pk.y, '花籽换分 +20');
          }
          this._say(game, pk.x, pk.y, pk.label || '补给到手', pk.color);
        } else {
          this._addScore(game, pk.value || 15, pk.x, pk.y, pk.label || `+${pk.value || 15}`);
        }
        if (game.sound && typeof game.sound.play === 'function') game.sound.play('item');
        break;
      }
    }
  }

  _updateIce(dt, game) {
    for (const z of this.iceZones) {
      z.t += dt;
      if (z.struck) { z.flash -= dt; continue; }
      if (z.t < z.warn) continue;
      z.struck = true;
      z.flash = 0.5;
      this.stats.iceStrikes++;
      if (game.camera) game.camera.addShake(4);
      if (game.vfx && typeof game.vfx.shock === 'function') game.vfx.shock(z.x, z.y, z.r + 28, '#dff6ff', 0.45);
      for (const p of alivePlayers(game)) {
        const s = p.ship;
        const d = Math.hypot(s.x - z.x, s.y - z.y);
        if (d > z.r + (s.radius || 16) * 0.4) continue;
        const dx = d > 1 ? (s.x - z.x) / d : 0;
        const dy = d > 1 ? (s.y - z.y) / d : 1;
        if (this._hurtShip(game, s, p, 0.07, 'ice', 'ice', dx * 52, dy * 52)) {
          this.stats.iceHits++;
          this._cue(game, 'hit');
        }
      }
      this.stats.fishPushed += this._pushFish(game, z.x, z.y, z.r + 30, 46, 1.5);
    }
  }

  _updateGraveyard(dt, game) {
    for (const lane of this.lanes) {
      lane.t += dt;
      if (lane.fired) { lane.flash -= dt; continue; }
      if (lane.t < lane.warn) continue;
      lane.fired = true;
      lane.flash = 0.55;
      this.stats.volleys++;
      if (game.camera) game.camera.addShake(7);
      const nx = -this._gsy, ny = this._gsx;
      for (const p of alivePlayers(game)) {
        const s = p.ship;
        const dd = segDist(s.x, s.y, lane.ax, lane.ay, lane.bx, lane.by);
        if (dd > lane.w / 2 + (s.radius || 16) * 0.45) continue;
        const side = lane.side || 1;
        if (this._hurtShip(game, s, p, 0.075, 'cannon', 'cannon', nx * side * 30, ny * side * 30)) {
          this.stats.volleyHits++;
          this._cue(game, 'hit');
        }
      }
      // 炮弹惊散鱼群（给玩家一点清场窗口）
      for (const f of (game.fishSchool ? game.fishSchool.fishes : [])) {
        if (!f || f.dead) continue;
        if (segDist(f.x, f.y, lane.ax, lane.ay, lane.bx, lane.by) > lane.w / 2 + (f.radius || 8)) continue;
        f.slowT = Math.max(f.slowT || 0, 1.2);
      }
      // 齐射后漂出打捞箱：一个修补包 + 一份分
      const midX = (lane.ax + lane.bx) / 2;
      const midY = (lane.ay + lane.by) / 2;
      if (!this._salvageSpawned) {
        this._salvageSpawned = true;
        this._spawnPickup(midX, midY, 'item', 0, '残骸箱 · 修补包', '#ffe08a');
        this._spawnPickup(midX + nx * 82, midY + ny * 82, 'score', 22, '残骸箱 +22', '#d8c08a');
      }
    }
  }

  _updateTrench(dt, game) {
    const T = (this.map.fx && this.map.fx.trench) || this.anchor;
    for (const g of this.geysers) {
      g.t += dt;
      if (g.erupted) { g.flash -= dt; continue; }
      if (g.t < g.warn) continue;
      g.erupted = true;
      g.flash = 1.05;
      this.stats.eruptions++;
      if (game.camera) game.camera.addShake(5);
      if (game.vfx && typeof game.vfx.shock === 'function') game.vfx.shock(g.x, g.y, g.r + 30, '#9fd8ea', 0.45);
      const dir = unit(T.x, T.y, g.x, g.y);
      for (const p of alivePlayers(game)) {
        const s = p.ship;
        const dd = Math.hypot(s.x - g.x, s.y - g.y);
        if (dd > g.r + (s.radius || 16) * 0.35) continue;
        // 从沟心向外推：被喷到会吃伤害并被改道
        const ux = dir.d > 1 ? dir.x : (dd > 1 ? (s.x - g.x) / dd : 1);
        const uy = dir.d > 1 ? dir.y : (dd > 1 ? (s.y - g.y) / dd : 0);
        if (this._hurtShip(game, s, p, 0.065, 'surge', 'surge', ux * 72, uy * 72)) {
          this.stats.geyserHits++;
          this._cue(game, 'hit');
        }
      }
      this.stats.fishPushed += this._pushFish(game, g.x, g.y, g.r + 24, 54, 1.4);
    }
  }

  _updateVillage(dt, game) {
    const speed = 1 / (this.def.duration * 0.86);
    for (const r of this.rafts) {
      r.s = Math.min(1, r.s + speed * dt);
      r.age = (r.age || 0) + dt;
      const pt = pathAt(this.path, r.s);
      r.x = pt.x; r.y = pt.y; r.tx = pt.tx; r.ty = pt.ty;
      for (const p of alivePlayers(game)) {
        const s = p.ship;
        const d = Math.hypot(s.x - r.x, s.y - r.y);
        if (d > 78) continue;
        // 暖流：贴着灯船会被顺着航道推一把（改道/省路）
        s.vx = (s.vx || 0) + pt.tx * 190 * dt;
        s.vy = (s.vy || 0) + pt.ty * 190 * dt;
        if (!r.given) {
          r.given = true;
          this.stats.raftRides++;
          s.vx = (s.vx || 0) + (pt.tx || 0) * 120;
          s.vy = (s.vy || 0) + (pt.ty || 0) * 120;
          this._addScore(game, 20, r.x, r.y - 8, '灯船暖流 +20');
          if (game.sound && typeof game.sound.play === 'function') game.sound.play('item');
        }
      }
    }
  }

  // ── 绘制：世界层（under 在实体之下，over 在鱼群之上/船与 BOSS 预警之下）──
  render(ctx, cam, time = 0, layer = 'under') {
    if (this.state === 'idle' || this.state === 'done') return;
    const low = this._low(this.game);
    const a = this.anchor;
    const px = a.x - cam.x;
    const py = a.y - cam.y;
    const fade = this.state === 'fade' ? Math.max(0, 1 - this.stateT / FADE_DUR) : 1;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
    const act = this.state === 'warn'
      ? Math.max(0, Math.min(1, this.stateT / this.def.warn))
      : 1;
    ctx.save();
    ctx.globalAlpha = fade;
    if (layer === 'under') {
      this._drawGround(ctx, px, py, time, low, pulse, act);
    } else {
      this._drawSignals(ctx, cam, px, py, time, low, pulse, act);
    }
    ctx.restore();
  }

  _drawGround(ctx, px, py, t, low, pulse, act) {
    const d = this.def;
    if (this.biome === 'reef') {
      const R = this.radius * 1.65;
      const g = ctx.createRadialGradient(px, py, R * 0.08, px, py, R);
      g.addColorStop(0, `rgba(255,176,160,${0.24 * act})`);
      g.addColorStop(0.55, `rgba(143,224,192,${0.12 * act})`);
      g.addColorStop(1, 'rgba(143,224,192,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, R, R * 0.82, 0, 0, TWO_PI);
      ctx.fill();
      // 向外扩散的花潮环
      const rings = low ? 2 : 3;
      for (let i = 0; i < rings; i++) {
        const k = this.state === 'active'
          ? Math.min(1, ((this.stateT * 0.28 + i / rings) % 1))
          : (1 - act) * 0.25 * i;
        ctx.globalAlpha *= 0.42;
        ctx.strokeStyle = i % 2 ? d.accent : d.color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(px, py, R * (0.28 + k * 0.72), 0, TWO_PI);
        ctx.stroke();
        ctx.globalAlpha /= 0.42;
      }
    } else if (this.biome === 'ice') {
      const R = this.radius * 1.15;
      const g = ctx.createRadialGradient(px, py, 20, px, py, R);
      g.addColorStop(0, `rgba(191,234,255,${0.20 * act})`);
      g.addColorStop(0.55, 'rgba(143,216,232,0.09)');
      g.addColorStop(1, 'rgba(143,216,232,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, R, R * 0.8, 0, 0, TWO_PI);
      ctx.fill();
      // 冰面放射裂纹
      const rays = low ? 6 : 10;
      ctx.strokeStyle = 'rgba(223,246,255,0.78)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * TWO_PI + 0.2;
        const len = R * (0.34 + 0.5 * ((i * 37) % 10) / 10) * (0.4 + 0.6 * act);
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(a) * 18, py + Math.sin(a) * 18);
        const mx = px + Math.cos(a + 0.12) * len * 0.55;
        const my = py + Math.sin(a + 0.12) * len * 0.55;
        const ex = px + Math.cos(a - 0.06) * len;
        const ey = py + Math.sin(a - 0.06) * len;
        ctx.lineTo(mx, my);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
    } else if (this.biome === 'graveyard') {
      const R = this.radius * 1.2;
      const g = ctx.createRadialGradient(px, py, 24, px, py, R);
      g.addColorStop(0, `rgba(159,224,192,${0.16 * act})`);
      g.addColorStop(0.5, 'rgba(216,192,138,0.10)');
      g.addColorStop(1, 'rgba(216,192,138,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, R, R * 0.78, 0, 0, TWO_PI);
      ctx.fill();
      // 墓场潮纹
      ctx.strokeStyle = 'rgba(216,192,138,0.38)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < (low ? 2 : 4); i++) {
        const rr = R * (0.28 + i * 0.17) + Math.sin(t * 1.4 + i) * 4;
        ctx.beginPath();
        ctx.ellipse(px, py, rr, rr * 0.66, 0.3, 0, TWO_PI);
        ctx.stroke();
      }
    } else if (this.biome === 'trench') {
      const R = this.radius * 1.45;
      const g = ctx.createRadialGradient(px, py, 30, px, py, R);
      g.addColorStop(0, `rgba(255,176,112,${0.16 * act})`);
      g.addColorStop(0.5, 'rgba(159,216,234,0.12)');
      g.addColorStop(1, 'rgba(159,216,234,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, R, 0, TWO_PI);
      ctx.fill();
      // 压力同心环
      for (let i = 0; i < (low ? 2 : 3); i++) {
        const k = ((t * 0.35 + i / 3) % 1);
        ctx.globalAlpha *= (1 - k) * 0.5;
        ctx.strokeStyle = i === 0 ? '#ffb070' : '#9fd8ea';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(px, py, 34 + k * R * 0.85, 0, TWO_PI);
        ctx.stroke();
        ctx.globalAlpha /= (1 - k) * 0.5;
      }
    } else {
      // village：暖光水路
      const R = this.radius * 1.1;
      const g = ctx.createRadialGradient(px, py, 20, px, py, R);
      g.addColorStop(0, `rgba(255,207,138,${0.18 * act})`);
      g.addColorStop(0.55, 'rgba(255,154,92,0.09)');
      g.addColorStop(1, 'rgba(255,154,92,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, R, R * 0.8, 0, 0, TWO_PI);
      ctx.fill();
      if (this.path.length > 1) {
        ctx.strokeStyle = 'rgba(255,207,138,0.38)';
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < this.path.length; i++) {
          const p = this.path[i];
          const lx = p.x - this.anchor.x + px, ly = p.y - this.anchor.y + py;
          if (i === 0) ctx.moveTo(lx, ly); else ctx.lineTo(lx, ly);
        }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,230,160,0.65)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([7, 10]);
        ctx.lineDashOffset = -t * 18;
        ctx.beginPath();
        for (let i = 0; i < this.path.length; i++) {
          const p = this.path[i];
          const lx = p.x - this.anchor.x + px, ly = p.y - this.anchor.y + py;
          if (i === 0) ctx.moveTo(lx, ly); else ctx.lineTo(lx, ly);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  _drawSignals(ctx, cam, px, py, t, low, pulse, act) {
    const d = this.def;
    if (this.biome === 'reef') this._drawReef(ctx, px, py, t, low, pulse, act);
    else if (this.biome === 'ice') this._drawIce(ctx, cam, px, py, t, low, pulse, act);
    else if (this.biome === 'graveyard') this._drawGraveyard(ctx, cam, px, py, t, low, pulse, act);
    else if (this.biome === 'trench') this._drawTrench(ctx, cam, px, py, t, low, pulse, act);
    else this._drawVillage(ctx, cam, px, py, t, low, pulse, act);
    this._drawPickups(ctx, cam, t, low);
    this._drawWorldLabel(ctx, px, py, t);
  }

  _drawReef(ctx, px, py, t, low, pulse, act) {
    const d = this.def;
    const open = this.state === 'active'
      ? clamp(this.stateT / 0.9, 0, 1)
      : 0.18 + 0.22 * act;
    ctx.save();
    ctx.translate(px, py);
    const petals = low ? 7 : 12;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * TWO_PI + t * 0.12;
      const len = this.radius * (0.52 + 0.26 * open) * (i % 2 ? 0.86 : 1);
      const w = this.radius * (0.20 + 0.08 * open);
      ctx.save();
      ctx.rotate(a);
      const grad = ctx.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, 'rgba(255,216,200,0.55)');
      grad.addColorStop(0.55, 'rgba(255,150,140,0.38)');
      grad.addColorStop(1, 'rgba(143,224,192,0.08)');
      ctx.fillStyle = grad;
      ctx.strokeStyle = 'rgba(255,230,214,0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.55, -w, len, 0);
      ctx.quadraticCurveTo(len * 0.55, w, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 花脉
      ctx.strokeStyle = 'rgba(255,240,224,0.42)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len * 0.82, 0);
      ctx.stroke();
      ctx.restore();
    }
    // 花心
    const core = ctx.createRadialGradient(0, 0, 2, 0, 0, 42 + pulse * 8);
    core.addColorStop(0, 'rgba(255,244,214,0.95)');
    core.addColorStop(0.45, 'rgba(255,196,150,0.55)');
    core.addColorStop(1, 'rgba(255,176,160,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 44 + pulse * 8, 0, TWO_PI);
    ctx.fill();
    // 上浮光孢
    const n = low ? 5 : 12;
    for (let i = 0; i < n; i++) {
      const k = ((t * 0.32 + i / n) % 1);
      const a = i * 2.3 + t * 0.2;
      const rr = this.radius * (0.22 + 0.42 * k);
      ctx.globalAlpha *= (1 - k) * 0.65;
      ctx.fillStyle = i % 3 ? '#ffd8c4' : '#9fe8d4';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr * 0.8 - k * 26, 2.4 + (i % 2), 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha /= Math.max(0.01, (1 - k) * 0.65);
    }
    ctx.restore();
  }

  _drawIce(ctx, cam, px, py, t, low, pulse, act) {
    // 悬在冰崖上的巨大冰棱（预警时出现，崩落后消失）
    const crack = this.state === 'warn' ? (1 - act) : 0;
    if (crack > 0.02) {
      ctx.save();
      ctx.globalAlpha *= crack * (0.55 + 0.25 * pulse);
      ctx.strokeStyle = '#dff6ff';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < (low ? 4 : 7); i++) {
        const a = -0.4 + i * 0.14;
        const len = 90 + (i % 3) * 32;
        ctx.beginPath();
        ctx.moveTo(px, py - 20);
        ctx.lineTo(px + Math.cos(a) * len, py - 20 - Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.restore();
    }
    // 落冰预警圈与落柱
    for (const z of this.iceZones) {
      const zx = z.x - cam.x, zy = z.y - cam.y;
      if (!z.struck) {
        const k = Math.min(1, z.t / z.warn);
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.3 * pulse;
        ctx.strokeStyle = '#bfeaff';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([8, 7]);
        ctx.beginPath();
        ctx.arc(zx, zy, z.r, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = 'rgba(191,234,255,0.45)';
        ctx.beginPath();
        ctx.arc(zx, zy, z.r * k, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(zx, zy, z.r, -Math.PI / 2, -Math.PI / 2 + TWO_PI * k);
        ctx.stroke();
        // 头顶冰锥指示
        ctx.fillStyle = '#dff6ff';
        ctx.beginPath();
        ctx.moveTo(zx, zy - z.r - 26 - Math.sin(t * 6 + z.seed) * 5);
        ctx.lineTo(zx - 11, zy - z.r - 6);
        ctx.lineTo(zx + 11, zy - z.r - 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (z.flash > 0) {
        const k = Math.max(0, z.flash / 0.5);
        ctx.save();
        ctx.globalAlpha = k;
        const g = ctx.createLinearGradient(zx, zy + 14, zx, zy - 150);
        g.addColorStop(0, 'rgba(223,246,255,0.95)');
        g.addColorStop(0.6, 'rgba(159,216,234,0.55)');
        g.addColorStop(1, 'rgba(159,216,234,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(zx - 22, zy + 14);
        ctx.lineTo(zx - 9, zy - 150 * (0.55 + 0.45 * k));
        ctx.lineTo(zx + 10, zy - 134 * (0.55 + 0.45 * k));
        ctx.lineTo(zx + 24, zy + 14);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#e8fbff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(zx, zy, z.r * (1.1 - k * 0.3), 0, TWO_PI);
        ctx.stroke();
        // 碎冰
        const ch = low ? 6 : 12;
        ctx.fillStyle = '#dff6ff';
        for (let i = 0; i < ch; i++) {
          const a = i * 1.9 + z.seed;
          const rr = 30 + (1 - k) * 90;
          ctx.globalAlpha = k * 0.75;
          ctx.beginPath();
          ctx.arc(zx + Math.cos(a) * rr, zy + Math.sin(a) * rr * 0.65, 2 + (i % 2), 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    // 被崩开的缺口：亮一下
    if (this._targetRock && this.state === 'active' && this.stateT < 2.2) {
      const rx = this._targetRock.x - cam.x, ry = this._targetRock.y - cam.y;
      const a = Math.max(0, 1 - this.stateT / 2.2);
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      ctx.strokeStyle = '#dff6ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rx, ry, 60 + (1 - a) * 70, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawGraveyard(ctx, cam, px, py, t, low, pulse, act) {
    // 升起的鬼舰剪影
    const rise = this.state === 'warn' ? act : 1;
    ctx.save();
    ctx.translate(px, py - 10 - rise * 12);
    ctx.globalAlpha *= 0.86;
    // 船体
    ctx.fillStyle = 'rgba(12,28,28,0.86)';
    ctx.strokeStyle = '#9fe0c0';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-120, 18);
    ctx.quadraticCurveTo(-70, 58, 12, 54);
    ctx.quadraticCurveTo(94, 48, 132, 8);
    ctx.quadraticCurveTo(66, -16, -18, -16);
    ctx.quadraticCurveTo(-78, -14, -120, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 肋骨
    ctx.strokeStyle = 'rgba(216,192,138,0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < (low ? 4 : 7); i++) {
      const rx = -80 + i * 27;
      ctx.beginPath();
      ctx.moveTo(rx, -10);
      ctx.quadraticCurveTo(rx + 8, 16, rx + 2, 42);
      ctx.stroke();
    }
    // 断桅与破帆
    ctx.strokeStyle = '#d8c08a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, -14);
    ctx.lineTo(-22, -122);
    ctx.stroke();
    ctx.fillStyle = 'rgba(159,224,192,0.20)';
    ctx.strokeStyle = 'rgba(216,192,138,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-22, -116);
    ctx.quadraticCurveTo(40, -102 + Math.sin(t * 2 + 1) * 7, 54, -52);
    ctx.quadraticCurveTo(10, -64, -16, -44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 鬼火灯
    const lights = low ? 2 : 4;
    for (let i = 0; i < lights; i++) {
      const lx = -68 + i * 42;
      const ly = -6 - (i % 2) * 4;
      const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, 18 + pulse * 5);
      g.addColorStop(0, 'rgba(223,246,200,0.95)');
      g.addColorStop(0.45, 'rgba(159,224,192,0.42)');
      g.addColorStop(1, 'rgba(159,224,192,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, 19 + pulse * 5, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
    // 齐射预警与炮火
    for (const lane of this.lanes) {
      const ax = lane.ax - cam.x, ay = lane.ay - cam.y;
      const bx = lane.bx - cam.x, by = lane.by - cam.y;
      if (!lane.fired) {
        const k = clamp(lane.t / lane.warn, 0, 1);
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 6 + lane.side);
        ctx.strokeStyle = '#d8c08a';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 9]);
        for (const off of [-lane.w / 2, lane.w / 2]) {
          const nx = -(by - ay), ny = (bx - ax);
          const len = Math.hypot(nx, ny) || 1;
          const ox = nx / len * off, oy = ny / len * off;
          ctx.beginPath();
          ctx.moveTo(ax + ox, ay + oy);
          ctx.lineTo(bx + ox, by + oy);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.16 + 0.10 * k;
        ctx.fillStyle = '#d8c08a';
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.lineWidth = lane.w * 0.8;
        ctx.globalAlpha = 0.10 + 0.10 * k;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + (bx - ax) * k, ay + (by - ay) * k);
        ctx.stroke();
        ctx.restore();
      } else if (lane.flash > 0) {
        const k = Math.max(0, lane.flash / 0.55);
        ctx.save();
        ctx.globalAlpha = k;
        ctx.strokeStyle = 'rgba(216,192,138,0.85)';
        ctx.lineCap = 'round';
        ctx.lineWidth = 3 + (1 - k) * 14;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(223,246,200,0.8)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i <= 6; i++) {
          const u = i / 6;
          const gx = ax + (bx - ax) * u;
          const gy = ay + (by - ay) * u;
          ctx.beginPath();
          ctx.arc(gx + Math.sin(t * 20 + i) * 14, gy + Math.cos(t * 17 + i) * 6, 4 + k * 4, 0, TWO_PI);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  _drawTrench(ctx, cam, px, py, t, low, pulse, act) {
    // 沟心余烬亮起
    const g = ctx.createRadialGradient(px, py, 8, px, py, this.radius * (0.25 + 0.2 * act));
    g.addColorStop(0, `rgba(255,196,140,${0.30 + 0.12 * pulse})`);
    g.addColorStop(0.5, 'rgba(255,154,92,0.16)');
    g.addColorStop(1, 'rgba(255,154,92,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, this.radius * 0.5, 0, TWO_PI);
    ctx.fill();
    const T = (this.map.fx && this.map.fx.trench) || this.anchor;
    for (const z of this.geysers) {
      const zx = z.x - cam.x, zy = z.y - cam.y;
      if (!z.erupted) {
        const k = Math.min(1, z.t / z.warn);
        ctx.save();
        ctx.globalAlpha = 0.62 + 0.25 * pulse;
        ctx.strokeStyle = '#9fd8ea';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.arc(zx, zy, z.r, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#ffcf8a';
        ctx.beginPath();
        ctx.arc(zx, zy, z.r, -Math.PI / 2, -Math.PI / 2 + TWO_PI * k);
        ctx.stroke();
        // 水汽预兆
        ctx.globalAlpha = 0.25 + 0.2 * pulse;
        ctx.fillStyle = '#bfeaff';
        for (let i = 0; i < (low ? 3 : 5); i++) {
          const yy = zy - 10 - ((t * 26 + i * 17) % 44);
          ctx.beginPath();
          ctx.arc(zx + Math.sin(t * 3 + i * 1.7) * 10, yy, 3 + i * 0.6, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      } else if (z.flash > 0) {
        const k = clamp(z.flash / 1.05, 0, 1);
        const dir = unit(T.x, T.y, z.x, z.y);
        const lean = dir.d > 1 ? dir.x * 26 : 0;
        ctx.save();
        ctx.globalAlpha = Math.min(1, k * 1.4);
        const grad = ctx.createLinearGradient(zx, zy + 10, zx + lean, zy - 230);
        grad.addColorStop(0, 'rgba(255,214,154,0.95)');
        grad.addColorStop(0.35, 'rgba(255,164,96,0.62)');
        grad.addColorStop(0.75, 'rgba(159,216,234,0.34)');
        grad.addColorStop(1, 'rgba(159,216,234,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(zx - 26, zy + 12);
        ctx.quadraticCurveTo(zx - 18 + lean, zy - 60, zx - 8 + lean, zy - 190 * (0.6 + 0.4 * k));
        ctx.lineTo(zx + 9 + lean, zy - 210 * (0.6 + 0.4 * k));
        ctx.quadraticCurveTo(zx + 30 + lean, zy - 66, zx + 30, zy + 12);
        ctx.closePath();
        ctx.fill();
        // 喷口环
        ctx.strokeStyle = '#ffd9a0';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(zx, zy, z.r * (1.15 - k * 0.35), 0, TWO_PI);
        ctx.stroke();
        // 余烬
        const n = low ? 5 : 10;
        for (let i = 0; i < n; i++) {
          const age = ((1 - k) + i / n) % 1;
          ctx.globalAlpha = (1 - age) * 0.8;
          ctx.fillStyle = i % 2 ? '#ffe6b0' : '#ffb070';
          ctx.beginPath();
          ctx.arc(zx + Math.sin(i * 2.6 + t * 2) * 22 + lean * age, zy - age * 160, 1.8 + (i % 3), 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  _drawVillage(ctx, cam, px, py, t, low, pulse, act) {
    // 灯船与一路漂灯
    const path = this.path || [];
    const lightN = low ? 6 : 14;
    for (let i = 0; i < lightN; i++) {
      const s = ((i / lightN) + (t * 0.035)) % 1;
      const pt = pathAt(path, s);
      const lx = pt.x - cam.x, ly = pt.y - cam.y + Math.sin(t * 2 + i) * 3;
      const r = low ? 4.6 : 4;
      const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, r * 3.2);
      g.addColorStop(0, 'rgba(255,238,190,0.95)');
      g.addColorStop(0.45, 'rgba(255,196,120,0.42)');
      g.addColorStop(1, 'rgba(255,154,92,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, r * 3.2, 0, TWO_PI);
      ctx.fill();
    }
    // 灯船
    for (const r of this.rafts) {
      if (r.x == null) {
        const pt = pathAt(path, r.s);
        r.x = pt.x; r.y = pt.y; r.tx = pt.tx; r.ty = pt.ty;
      }
      const lx = r.x - cam.x, ly = r.y - cam.y + Math.sin(t * 2.2 + r.phase) * 2.4;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(Math.atan2(r.ty || 0, r.tx || 1));
      // 船身
      ctx.fillStyle = 'rgba(44,32,20,0.88)';
      ctx.strokeStyle = '#ffcf8a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-30, 2);
      ctx.quadraticCurveTo(-18, 18, 2, 16);
      ctx.quadraticCurveTo(22, 14, 34, 0);
      ctx.quadraticCurveTo(16, -10, -4, -10);
      ctx.quadraticCurveTo(-20, -9, -30, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 桅杆与灯笼
      ctx.strokeStyle = '#d8c08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(0, -36);
      ctx.stroke();
      const glow = ctx.createRadialGradient(0, -38, 1, 0, -38, 24 + pulse * 5);
      glow.addColorStop(0, 'rgba(255,244,200,0.98)');
      glow.addColorStop(0.4, 'rgba(255,196,120,0.55)');
      glow.addColorStop(1, 'rgba(255,154,92,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -38, 24 + pulse * 5, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffe6a0';
      ctx.strokeStyle = '#c88a4a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, -38, 6.5, 9, 0, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      // 暖流指向
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.25 * pulse;
      ctx.strokeStyle = '#ffd9a0';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 7]);
      ctx.lineDashOffset = -t * 20;
      ctx.beginPath();
      ctx.moveTo(lx + (r.tx || 1) * 38, ly + (r.ty || 0) * 38);
      ctx.lineTo(lx + (r.tx || 1) * 82, ly + (r.ty || 0) * 82);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  _drawPickups(ctx, cam, t, low) {
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      const x = pk.x - cam.x, y = pk.y - cam.y;
      const bob = Math.sin(t * 3.2 + pk.phase) * 3;
      const isItem = pk.kind === 'item';
      const color = pk.color || this.def.color;
      ctx.save();
      ctx.translate(x, y + bob);
      const pulse = 0.5 + 0.5 * Math.sin(t * 5 + pk.phase);
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 26 + pulse * 6);
      g.addColorStop(0, isItem ? 'rgba(255,240,190,0.95)' : 'rgba(255,226,206,0.85)');
      g.addColorStop(0.44, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.55 + 0.3 * pulse;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + pulse * 6, 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = isItem ? '#ffe6a8' : '#fff0d8';
      ctx.strokeStyle = 'rgba(20,32,32,0.75)';
      ctx.lineWidth = 1.4;
      if (isItem) {
        // 小箱
        ctx.fillRect(-9, -7, 18, 14);
        ctx.strokeRect(-9, -7, 18, 14);
        ctx.beginPath();
        ctx.moveTo(-9, -1); ctx.lineTo(9, -1);
        ctx.stroke();
      } else {
        // 四瓣光籽
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + t * 0.7;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * 5, Math.sin(a) * 5, 4.2, 2.6, a, 0, TWO_PI);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawWorldLabel(ctx, px, py, t) {
    const d = this.def;
    const text = d.name;
    ctx.save();
    ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 26;
    const y = py - Math.min(180, this.radius * 0.78) - 28;
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(5,14,16,0.82)';
    ctx.fillRect(px - w / 2, y - 12, w, 24);
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px - w / 2 + 0.5, y - 11.5, w - 1, 23);
    ctx.fillStyle = d.color;
    ctx.fillText(text, px, y + 1);
    // 小三角指向
    ctx.beginPath();
    ctx.moveTo(px, y + 14);
    ctx.lineTo(px - 6, y + 23);
    ctx.lineTo(px + 6, y + 23);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 屏幕空间：奇观在屏外时给边缘指向（画在 HUD 之下、操作摇杆之下，不挡 BOSS 预警）
  renderScreen(ctx, w, h, time = 0) {
    if (this.state === 'idle' || this.state === 'done') return;
    const cam = this.game && this.game.camera;
    if (!cam) return;
    const z = cam.zoom || 1;
    const sx = (this.anchor.x - cam.x) * z;
    const sy = (this.anchor.y - cam.y) * z;
    if (sx > -40 && sx < w + 40 && sy > -40 && sy < h + 40) return;
    const cx = w / 2, cy = h / 2;
    const left = 34, right = w - 34;
    const top = Math.min(96, h * 0.16), bottom = h - Math.min(140, h * 0.2);
    const dx = sx - cx, dy = sy - cy;
    const hw = Math.max(20, (right - left) / 2);
    const hh = Math.max(20, (bottom - top) / 2);
    const k = Math.min(hw / Math.max(1e-3, Math.abs(dx)), hh / Math.max(1e-3, Math.abs(dy)));
    const ex = clamp(cx + dx * k, left, right);
    const ey = clamp(cy + dy * k, top, bottom);
    const ang = Math.atan2(dy, dx);
    const pulse = 0.62 + 0.28 * Math.sin(time * 4.4);
    const fade = this.state === 'fade' ? Math.max(0, 1 - this.stateT / FADE_DUR) : 1;
    ctx.save();
    ctx.globalAlpha = pulse * fade;
    ctx.translate(ex, ey);
    ctx.rotate(ang);
    ctx.fillStyle = this.def.color;
    ctx.beginPath();
    ctx.moveTo(15, 0); ctx.lineTo(-8, -10); ctx.lineTo(-4, 0); ctx.lineTo(-8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(-ang);
    ctx.globalAlpha = 0.88 * fade;
    ctx.fillStyle = 'rgba(5,14,16,0.85)';
    ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = this.def.name;
    const tw = ctx.measureText(label).width + 14;
    const ly = ey > bottom - 8 ? -22 : 22;
    ctx.fillRect(-tw / 2, ly - 10, tw, 20);
    ctx.strokeStyle = this.def.color;
    ctx.lineWidth = 1;
    ctx.strokeRect(-tw / 2 + 0.5, ly - 9.5, tw - 1, 19);
    ctx.fillStyle = this.def.color;
    ctx.fillText(label, 0, ly + 1);
    ctx.restore();
  }
}
