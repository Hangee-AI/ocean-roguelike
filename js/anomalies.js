// P19-06 潮汐异象：每局随机 1 种规则层（与契约/难度/模式共存）
// 六种都改决策：逆潮/雷暴/血月/鱼汛/沉雾/金潮。只新增本文件 + runEvents/hud 的异象接线。
import { CONFIG } from './config.js';
import { MAPS, MAP_ORDER } from './codexdata.js';
import { Menu } from './menu.js';
import { mulberry32, hashSeed } from './rng.js';

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ITEM_KINDS = ['repair', 'sail', 'vortex', 'powder', 'horn', 'recon', 'light', 'cloak', 'raft', 'sonar', 'stasis', 'tar', 'bell', 'grapple', 'moor'];

// 六种异象数据：文案/规则/图鉴同源；键位与 runEvents / hud 完全一致
export const ANOMALY_ORDER = ['reverseTide', 'thunderstorm', 'bloodMoon', 'fishRun', 'driftFog', 'goldTide'];

export const ANOMALIES = {
  reverseTide: {
    id: 'reverseTide',
    name: '逆潮',
    short: '逆潮',
    color: '#8fd8e8',
    line: '单向水流推船，顺流快逆流慢',
    hint: '单向流推船与鱼 · 顺流快逆流慢',
    mechanic: '单向流推船推鱼',
    bio: '海面只往一个方向淌。顺流省力，逆流被拖住；连鱼群也被推着走。',
    world: '水流',
    safe: true,
  },
  thunderstorm: {
    id: 'thunderstorm',
    name: '雷暴',
    short: '雷暴',
    color: '#ffe066',
    line: '雷区可引鱼入圈，站圈内挨劈',
    hint: '周期落雷区 · 引鱼入圈再闪开',
    mechanic: '雷区可引鱼 · 圈内挨劈',
    bio: '雷云压着海面走，落点先亮圈再落柱。把鱼引进去，自己别站在圈里。',
    world: '雷云落雷',
    safe: false,
  },
  bloodMoon: {
    id: 'bloodMoon',
    name: '血月',
    short: '血月',
    color: '#ff8f86',
    line: '治疗削弱，精英必掉补给',
    hint: '治疗削弱 · 精英必掉补给',
    mechanic: '治疗削弱 · 精英厚赏',
    bio: '血色月光照在海上，船体的伤收得慢；精英鱼身上却泛着暗红的光。',
    world: '血月天光',
    safe: false,
  },
  fishRun: {
    id: 'fishRun',
    name: '鱼汛',
    short: '鱼汛',
    color: '#7fe0c8',
    line: '大群鱼潮压来，抢清场或绕开',
    hint: '大群鱼潮 · 清场抢荧光或绕开',
    mechanic: '鱼潮压来 · 抢清或绕',
    bio: '海面忽然起了一层银鳞，鲱鱼群挤成一片往船边涌。',
    world: '鱼群',
    safe: true,
  },
  driftFog: {
    id: 'driftFog',
    name: '沉雾',
    short: '沉雾',
    color: '#c8d6dc',
    line: '远处看不清，灯塔宝箱危险区高亮',
    hint: '能见度降低 · 灯塔宝箱危险区高亮',
    mechanic: '雾中高亮灯塔宝箱',
    bio: '雾从水面压上来，远处的鱼影只剩轮廓；灯塔、宝箱和危险区却亮得刺眼。',
    world: '雾',
    safe: true,
  },
  goldTide: {
    id: 'goldTide',
    name: '金潮',
    short: '金潮',
    color: '#ffd86a',
    line: '金鱼金箱现身，追宝要离安全路',
    hint: '宝藏鱼与金箱现身 · 追宝与保命取舍',
    mechanic: '追金鱼金箱 · 别贪',
    bio: '海面浮起碎金一样的反光，逃窜的金色鱼影和远方的金箱都在等人离开安全航线。',
    world: '金光',
    safe: true,
  },
};

// 异象图鉴挂进现有 08 海图页（与契约同一做法），但只在渲染时临时进入 MAP_ORDER，
// 不污染成就里的海图口径/存档白名单。
export function anomalyCodexKey(id) {
  return `anomaly_${id}`;
}
for (const id of ANOMALY_ORDER) {
  const def = ANOMALIES[id];
  const key = anomalyCodexKey(id);
  if (!MAPS[key]) {
    MAPS[key] = {
      name: def.name,
      biome: '异象',
      img: '',
      hint: def.hint,
      bio: def.bio,
      intro: def.line,
      win: '',
      lose: '',
      mechanic: def.mechanic,
    };
  }
}

// 新手第一局只从无致命惩罚池抽（逆潮/鱼汛/沉雾/金潮），之后六种全开
export function anomalyPool(noviceFirst = false) {
  if (!noviceFirst) return ANOMALY_ORDER.slice();
  return ANOMALY_ORDER.filter((id) => ANOMALIES[id].safe);
}

export function pickAnomaly(seed, noviceFirst = false) {
  const pool = anomalyPool(noviceFirst);
  const rng = mulberry32(hashSeed(`${seed || 'seed'}::anomaly`));
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

function stageOf(game) {
  const phase = game && game.director && game.director.phase;
  const idx = Array.isArray(CONFIG.pressure) ? CONFIG.pressure.indexOf(phase) : 0;
  return Math.max(0, idx);
}

function alivePlayers(game) {
  return (game && game.players ? game.players : []).filter((p) => p && !p.wreck && p.ship && p.ship.hp > 0);
}

function nearestAlive(game, x, y) {
  let best = null;
  let bd = Infinity;
  for (const p of alivePlayers(game)) {
    const d = Math.hypot(p.ship.x - x, p.ship.y - y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function moveWithRocks(ship, dx, dy, map) {
  let nx = ship.x + dx;
  let ny = ship.y + dy;
  for (const rock of map.rocks || []) {
    if (rock.sunk) continue;
    const rr = (rock.r || 0) + (ship.radius || 20) * 0.8;
    const rx = nx - rock.x;
    const ry = ny - rock.y;
    const d2 = rx * rx + ry * ry;
    if (d2 < rr * rr && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      nx = rock.x + (rx / d) * rr;
      ny = rock.y + (ry / d) * rr;
    }
  }
  ship.x = clamp(nx, 40, map.width - 40);
  ship.y = clamp(ny, 40, map.height - 40);
}

function boltPath(ctx, x1, y1, x2, y2, seed) {
  const n = 6;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const jitter = Math.sin(seed * 9.7 + i * 4.1) * 13;
    ctx.lineTo(x1 + (x2 - x1) * t + jitter, y1 + (y2 - y1) * t + Math.sin(seed + i * 2.3) * 5);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

// 图鉴：渲染海图页时临时把 6 条异象挂进 MAP_ORDER（同步 push/pop），
// 不污染成就/存档/潮汐口径；异象条目始终可读（不要求先收录）。
// 在 Menu 原型上包一层：主菜单尚未开局时也能在图鉴里查到六种异象。
function patchCodexRender(proto) {
  if (!proto || proto.__anomalyCodexPatched || typeof proto._renderVoyage !== 'function') return;
  proto.__anomalyCodexPatched = true;
  const origVoyage = proto._renderVoyage;
  proto._renderVoyage = function anomalyVoyage(ctx, content) {
    const keys = ANOMALY_ORDER.map(anomalyCodexKey);
    const added = keys.filter((k) => !MAP_ORDER.includes(k));
    const arc = this.archive;
    const saved = {};
    if (arc && arc.data) {
      arc.data.maps = arc.data.maps || {};
      for (const k of keys) {
        saved[k] = arc.data.maps[k];
        if (!((arc.data.maps[k] | 0) > 0)) arc.data.maps[k] = 1;
      }
    }
    for (const k of added) MAP_ORDER.push(k);
    try {
      origVoyage.call(this, ctx, content);
    } finally {
      for (const k of added) {
        const i = MAP_ORDER.lastIndexOf(k);
        if (i >= 0) MAP_ORDER.splice(i, 1);
      }
      if (arc && arc.data && arc.data.maps) {
        for (const k of keys) {
          if (saved[k] === undefined) delete arc.data.maps[k];
          else arc.data.maps[k] = saved[k];
        }
      }
    }
  };
}
patchCodexRender(Menu && Menu.prototype);

function screenPos(cam, x, y) {
  const z = (cam && cam.zoom) || 1;
  return { x: (x - (cam ? cam.x : 0)) * z, y: (y - (cam ? cam.y : 0)) * z };
}

export class AnomalyRuntime {
  constructor(map, game) {
    this.map = map;
    this.game = game;
    this.t = 0;
    const seed = `${(game && game.seed) || (map && map.seed) || 'seed'}`;
    const firstRun = !!(game && game.onboarding && game.onboarding.firstRun);
    this.id = pickAnomaly(seed, firstRun);
    this.def = ANOMALIES[this.id];
    this.rng = mulberry32(hashSeed(`${seed}::anomaly::play`));
    this.stats = {
      id: this.id,
      kind: this.def.world,
      t: 0,
      pushedShips: 0,
      strikes: 0,
      eliteRewards: 0,
      shoalWaves: 0,
      shoalSpawned: 0,
      goldFishSpawned: 0,
      goldFishKilled: 0,
      goldChests: 0,
      goldChestsOpened: 0,
      healReduced: 0,
    };
    this.low = false;
    this.guide = null;
    game.__anomalyRuntime = this;
    game.anomaly = {
      id: this.id,
      name: this.def.name,
      short: this.def.short,
      line: this.def.line,
      hint: this.def.hint,
      color: this.def.color,
      world: this.def.world,
      noviceSafe: this.def.safe,
      stats: this.stats,
    };
    if (game.hud) {
      game.hud.anomaly = {
        id: this.id,
        name: this.def.name,
        line: this.def.line,
        color: this.def.color,
        t: 0,
        dur: 5,
        highlights: [],
      };
    }
    // 本局遇到即在本会话图鉴可见（不写入白名单，不污染成就口径）
    try {
      const key = anomalyCodexKey(this.id);
      for (const arc of [game.archive, game.menu && game.menu.archive]) {
        if (!arc || !arc.data) continue;
        arc.data.maps = arc.data.maps || {};
        if (!((arc.data.maps[key] | 0) > 0)) arc.data.maps[key] = 1;
      }
    } catch (e) { /* 图鉴显示兜底由 menu 渲染包装处理 */ }
    this._installCommon(game);
    this._init(game);
  }

  _installCommon(game) {
    installGameWrappers(game);
    // 暂停（升级面板）可查：在面板之上补一条异象卡
    if (game.levelup && typeof game.levelup.render === 'function' && !game.levelup.__anomalyWrapped) {
      game.levelup.__anomalyWrapped = true;
      const orig = game.levelup.render.bind(game.levelup);
      game.levelup.render = (ctx) => {
        orig(ctx);
        const hud = game.hud;
        if (hud && typeof hud.renderAnomalyPause === 'function') {
          hud.renderAnomalyPause(ctx, game.viewW, game.viewH);
        }
      };
    }
  }

  _init(game) {
    this._low = () => !!(game && (game.renderTier === 'low' || (typeof game._fxReduced === 'function' && game._fxReduced())));
    if (this.id === 'reverseTide') {
      const dirs = [
        { a: 0, cx: 1, cy: 0 },
        { a: Math.PI, cx: -1, cy: 0 },
        { a: Math.PI / 2, cx: 0, cy: 1 },
        { a: -Math.PI / 2, cx: 0, cy: -1 },
      ];
      this.dir = dirs[Math.floor(this.rng() * dirs.length) % dirs.length];
      this.curSpeed = 42;
    } else if (this.id === 'thunderstorm') {
      this.zones = [];
      this.nextAt = 2.2;
    } else if (this.id === 'bloodMoon') {
      this.healMul = 0.5;
      for (const p of game.players || []) {
        if (p && p.ship) this._wrapShipHeal(p.ship, game);
      }
      if (game.mode && typeof game.mode.beforeUpdate === 'function' && !game.mode.__anomalyBM) {
        game.mode.__anomalyBM = true;
        const mode = game.mode;
        const origBefore = mode.beforeUpdate.bind(mode);
        mode.beforeUpdate = (dt, g) => {
          const rt = game.__anomalyRuntime;
          if (!rt || rt.id !== 'bloodMoon') return origBefore(dt, g);
          const before = (g.players || []).map((p) => (p && p.ship ? p.ship.hp : 0));
          const out = origBefore(dt, g);
          for (let i = 0; i < before.length; i++) {
            const p = g.players[i];
            if (!p || !p.ship || p.ship.hp <= 0) continue;
            const gain = p.ship.hp - before[i];
            if (gain > 0.01) {
              p.ship.hp = Math.min(p.ship.maxHp, before[i] + gain * rt.healMul);
              rt.stats.healReduced += Math.max(0, gain - (p.ship.hp - before[i]));
            }
          }
          return out;
        };
      }
    } else if (this.id === 'fishRun') {
      this.shoal = new Set();
      this.nextAt = 7;
      this.centroid = null;
    } else if (this.id === 'driftFog') {
      this.highlights = [];
    } else if (this.id === 'goldTide') {
      this.goldFish = [];
      this.goldChests = [];
      this.bursts = [];
      this.nextFishAt = 6;
      this.nextChestAt = 14;
    }
  }

  _wrapShipHeal(ship, game) {
    if (!ship || ship.__anomalyBM) return;
    ship.__anomalyBM = true;
    const orig = ship.update;
    ship.update = function wrappedShipUpdate(dt, input, sea, map, speedMul) {
      const before = this.hp;
      const out = orig.call(this, dt, input, sea, map, speedMul);
      const rt = game.__anomalyRuntime;
      if (rt && rt.id === 'bloodMoon') {
        const gain = this.hp - before;
        if (gain > 0.001 && this.hp > 0) {
          this.hp = Math.min(this.maxHp, before + gain * rt.healMul);
          rt.stats.healReduced += Math.max(0, gain - (this.hp - before));
        }
      }
      return out;
    };
  }

  update(dt, game) {
    if (!game || game.finished) return;
    this.t += dt;
    this.stats.t += dt;
    const hv = game.hud && game.hud.anomaly;
    if (hv) hv.t += dt;
    if (this.id === 'reverseTide') this._updateReverseTide(dt, game);
    else if (this.id === 'thunderstorm') this._updateThunderstorm(dt, game);
    else if (this.id === 'bloodMoon') this._updateBloodMoon(dt, game);
    else if (this.id === 'fishRun') this._updateFishRun(dt, game);
    else if (this.id === 'driftFog') this._updateDriftFog(dt, game);
    else if (this.id === 'goldTide') this._updateGoldTide(dt, game);
  }

  // ── 逆潮：单向水流推船与鱼 ─────────────────────────────────────────
  _updateReverseTide(dt, game) {
    const m = this.map;
    const dx = this.dir.cx * this.curSpeed * dt;
    const dy = this.dir.cy * this.curSpeed * dt;
    for (const p of alivePlayers(game)) {
      moveWithRocks(p.ship, dx, dy, m);
      p.ship.current = { x: this.dir.cx * this.curSpeed, y: this.dir.cy * this.curSpeed, k: 1 };
      this.stats.pushedShips++;
    }
    const fishes = game.fishSchool && game.fishSchool.fishes;
    if (fishes) {
      for (const f of fishes) {
        if (f.dead) continue;
        if (f.frozenT > 0 || f.stunT > 0) continue;
        f.x = clamp(f.x + dx * 0.9, 30, m.width - 30);
        f.y = clamp(f.y + dy * 0.9, 30, m.height - 30);
      }
    }
  }

  // ── 雷暴：周期落雷区，引鱼入圈 / 自己别站圈内 ─────────────────────
  _updateThunderstorm(dt, game) {
    this.nextAt -= dt;
    if (this.nextAt <= 0 && this.zones.length < 3) {
      this._spawnThunderZone(game);
      this.nextAt = 4.7 + this.rng() * 1.7;
    }
    const fishes = game.fishSchool && game.fishSchool.fishes;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t += dt;
      if (!z.struck && z.t >= z.warn) {
        z.struck = true;
        z.flash = 0.34;
        this._strikeThunder(z, game, fishes);
      }
      if (z.struck) {
        z.flash -= dt;
        if (z.flash <= 0) this.zones.splice(i, 1);
      }
    }
  }

  _spawnThunderZone(game) {
    const alive = alivePlayers(game);
    if (!alive.length) return;
    const p = alive[Math.floor(this.rng() * alive.length)];
    const a = this.rng() * TWO_PI;
    const d = 190 + this.rng() * 250;
    const m = this.map;
    const x = clamp(p.ship.x + Math.cos(a) * d, 150, m.width - 150);
    const y = clamp(p.ship.y + Math.sin(a) * d, 150, m.height - 150);
    this.zones.push({
      x, y, r: 112, warn: 1.65, t: 0, struck: false, flash: 0, seed: this.rng() * 9,
    });
  }

  _strikeThunder(z, game, fishes) {
    this.stats.strikes++;
    const r = z.r;
    const dmg = 38;
    const events = game.events;
    if (fishes && events) {
      for (const f of fishes) {
        if (f.dead) continue;
        if (Math.hypot(f.x - z.x, f.y - z.y) > r + (f.radius || 0)) continue;
        const owner = nearestAlive(game, f.x, f.y);
        const playerId = owner ? owner.id : 0;
        f.hp -= dmg;
        f.hitFlash = 1;
        f.wetT = Math.max(f.wetT || 0, 2.5);
        if (f.hp <= 0) {
          f.dead = true;
          events.push({
            type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, playerId,
            xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
            kind: f.kind, damage: dmg, src: 'anomalyThunder',
          });
        } else {
          events.push({ type: 'hit', x: f.x, y: f.y, damage: dmg, src: 'anomalyThunder', playerId });
        }
      }
    }
    for (const p of alivePlayers(game)) {
      const s = p.ship;
      if (Math.hypot(s.x - z.x, s.y - z.y) > r * 0.9) continue;
      if (s.invincible > 0 || s.airborne > 0) continue;
      const hitDmg = s.maxHp * 0.06;
      s.hp = Math.max(0, s.hp - hitDmg);
      if (s.hp <= 0) { p.lastCause = 'storm'; p.lastKind = 'storm'; }
      if (events) {
        events.push({
          type: 'shipHit', x: s.x, y: s.y, sx: z.x, sy: z.y,
          damage: Math.max(1, Math.round(hitDmg)), source: 'storm', kind: 'storm', playerId: p.id,
        });
      }
    }
  }

  // ── 血月：治疗削弱，精英必掉补给并多给荧光 ─────────────────────────
  _updateBloodMoon(dt, game) {
    const events = game.events;
    if (!events || !events.length) return;
    for (const e of events) {
      if (!e || e.__bmRewarded) continue;
      if (e.type !== 'kill' || e.kind !== 'elite') continue;
      e.__bmRewarded = true;
      this.stats.eliteRewards++;
      if (!game._llNoItems && typeof game._dropEliteLoot === 'function') {
        game._dropEliteLoot(e.x, e.y);
      }
      if (typeof game._dropXp === 'function') {
        game._dropXp({ x: e.x + 18, y: e.y - 12, xp: 4 });
      }
    }
  }

  // ── 鱼汛：成片鲱鱼潮压来，抢清场或绕开 ──────────────────────────────
  _updateFishRun(dt, game) {
    const fs = game.fishSchool;
    if (!fs || !Array.isArray(fs.fishes)) return;
    for (const f of [...this.shoal]) {
      if (!f || f.dead || !fs.fishes.includes(f)) this.shoal.delete(f);
    }
    this.nextAt -= dt;
    if (this.nextAt <= 0 && this.shoal.size < 14) {
      const alive = alivePlayers(game);
      if (alive.length) {
        const p = alive[Math.floor(this.rng() * alive.length)];
        const a = this.rng() * TWO_PI;
        const d = 520 + this.rng() * 160;
        const cx = clamp(p.ship.x + Math.cos(a) * d, 80, this.map.width - 80);
        const cy = clamp(p.ship.y + Math.sin(a) * d, 80, this.map.height - 80);
        const stage = stageOf(game);
        const n = 7;
        for (let i = 0; i < n; i++) {
          const aa = (i / n) * TWO_PI + this.rng() * 0.4;
          const rr = 24 + this.rng() * 58;
          const f = fs._makeKind(
            clamp(cx + Math.cos(aa) * rr, 40, this.map.width - 40),
            clamp(cy + Math.sin(aa) * rr, 40, this.map.height - 40),
            'herring', stage
          );
          f.fromAnomalyShoal = true;
          fs.fishes.push(f);
          this.shoal.add(f);
          this.stats.shoalSpawned++;
        }
        this.stats.shoalWaves++;
        this.nextAt = 20 + this.rng() * 5;
      } else {
        this.nextAt = 4;
      }
    }
    // 鱼潮中心（用于水面涟漪标记）
    let cx = 0, cy = 0, n = 0;
    for (const f of this.shoal) {
      if (!f || f.dead) continue;
      cx += f.x; cy += f.y; n++;
    }
    this.centroid = n ? { x: cx / n, y: cy / n, n } : null;
  }

  // ── 沉雾：能见度降低，但灯塔/宝箱/危险区高亮 ────────────────────────
  _updateDriftFog(dt, game) {
    const cam = game.camera;
    if (!cam) return;
    const vw = game.viewW || 960;
    const vh = game.viewH || 540;
    const hs = [];
    const pushMarker = (x, y, color, label, radius = 26, clampEdge = false) => {
      let p = screenPos(cam, x, y);
      let edge = false;
      if (clampEdge && (p.x < 20 || p.x > vw - 20 || p.y < 20 || p.y > vh - 20)) {
        const cx = vw / 2, cy = vh / 2;
        const dx = p.x - cx, dy = p.y - cy;
        const d = Math.hypot(dx, dy) || 1;
        const tx = dx > 0 ? (vw - 28 - cx) / dx : (28 - cx) / dx;
        const ty = dy > 0 ? (vh - 28 - cy) / dy : (28 - cy) / dy;
        const k = Math.min(Math.abs(tx), Math.abs(ty));
        p = { x: cx + dx * k, y: cy + dy * k };
        edge = true;
      }
      if (p.x < -40 || p.x > vw + 40 || p.y < -40 || p.y > vh + 40) return;
      hs.push({ x: p.x, y: p.y, r: radius, color, label, edge });
    };
    const m = this.map;
    if (m.chest) pushMarker(m.chest.x, m.chest.y, '#ffd86a', '宝箱', 30, true);
    for (const L of m.landmarks || []) {
      if (!L || L.type !== 'lighthouse') continue;
      pushMarker(L.x, L.y, '#ffe9b0', '灯塔', 34, true);
    }
    for (const v of [m.vortex, m.liveVortex]) {
      if (!v) continue;
      pushMarker(v.x, v.y, '#ff9a82', '漩涡', Math.max(30, (v.r || 150) * 0.5));
    }
    const fs = game.fishSchool;
    if (fs && fs.fishes) {
      let n = 0;
      for (const f of fs.fishes) {
        if (!f || f.dead || !f.elite) continue;
        pushMarker(f.x, f.y, '#ff7a6a', '精英', 28);
        if (++n >= 4) break;
      }
    }
    if (game.boss && game.boss.active) {
      pushMarker(game.boss.x, game.boss.y, '#ff7a6a', '海兽', 42);
    }
    this.highlights = hs;
    const hv = game.hud && game.hud.anomaly;
    if (hv) hv.highlights = hs;
  }

  // ── 金潮：宝藏鱼/金箱现身，追宝与保命冲突 ─────────────────────────
  _updateGoldTide(dt, game) {
    const fs = game.fishSchool;
    if (!fs || !Array.isArray(fs.fishes)) return;
    this.nextFishAt -= dt;
    this.nextChestAt -= dt;
    const alive = alivePlayers(game);
    if (!alive.length) return;
    if (this.nextFishAt <= 0 && this.goldFish.length < 2) {
      this._spawnGoldFish(game, alive);
      this.nextFishAt = 20 + this.rng() * 5;
    }
    if (this.nextChestAt <= 0 && this.goldChests.length < 2) {
      this._spawnGoldChest(game, alive);
      this.nextChestAt = 30 + this.rng() * 8;
    }

    for (let i = this.goldFish.length - 1; i >= 0; i--) {
      const g = this.goldFish[i];
      if (!g.f) { this.goldFish.splice(i, 1); continue; }
      if (g.f.dead || !fs.fishes.includes(g.f)) {
        this._rewardGoldFish(game, g.x, g.y);
        this.goldFish.splice(i, 1);
        continue;
      }
      g.x = g.f.x;
      g.y = g.f.y;
      // 靠近船时略向外逃，追宝要追一段
      const p = nearestAlive(game, g.f.x, g.f.y);
      if (p) {
        const dx = g.f.x - p.ship.x;
        const dy = g.f.y - p.ship.y;
        const d = Math.hypot(dx, dy);
        if (d > 1 && d < 280) {
          const k = 30 * dt;
          g.f.x = clamp(g.f.x + (dx / d) * k, 30, this.map.width - 30);
          g.f.y = clamp(g.f.y + (dy / d) * k, 30, this.map.height - 30);
          g.x = g.f.x;
          g.y = g.f.y;
        }
      }
    }

    for (let i = this.goldChests.length - 1; i >= 0; i--) {
      const c = this.goldChests[i];
      if (c.opened) { this.goldChests.splice(i, 1); continue; }
      c.t += dt;
      for (const p of alive) {
        if (Math.hypot(p.ship.x - c.x, p.ship.y - c.y) <= 58) {
          c.opened = true;
          this._openGoldChest(game, c);
          break;
        }
      }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      this.bursts[i].t -= dt;
      if (this.bursts[i].t <= 0) this.bursts.splice(i, 1);
    }
  }

  _spawnGoldFish(game, alive) {
    const fs = game.fishSchool;
    const p = alive[Math.floor(this.rng() * alive.length)];
    const a = this.rng() * TWO_PI;
    const d = 360 + this.rng() * 190;
    const x = clamp(p.ship.x + Math.cos(a) * d, 60, this.map.width - 60);
    const y = clamp(p.ship.y + Math.sin(a) * d, 60, this.map.height - 60);
    const f = fs._makeKind(x, y, 'herring', stageOf(game));
    f.hp = (f.hp || 4) * 5;
    f.maxHp = f.hp;
    f.speedK = (f.speedK || 1) * 1.2;
    f.scale = (f.scale || 1) * 1.5;
    fs.fishes.push(f);
    this.goldFish.push({ f, x, y });
    this.stats.goldFishSpawned++;
  }

  _rewardGoldFish(game, x, y) {
    this.stats.goldFishKilled++;
    if (!game._llNoItems) {
      const kind = ITEM_KINDS[Math.floor(this.rng() * ITEM_KINDS.length)];
      game.itemNodes.push({ x: x + (this.rng() - 0.5) * 26, y: y + (this.rng() - 0.5) * 26, kind, taken: false, fromAnomaly: true });
    }
    if (typeof game._dropXp === 'function') game._dropXp({ x, y, xp: 3 });
    if (game.hud && game.hud.onEvent) {
      game.hud.onEvent({ type: 'item', x, y, text: '金潮落宝', color: '#ffd86a' });
    }
    this.bursts.push({ x, y, t: 0.5, max: 0.5, color: '#ffd86a' });
  }

  _spawnGoldChest(game, alive) {
    const m = this.map;
    const p = alive[Math.floor(this.rng() * alive.length)];
    let best = null;
    for (let i = 0; i < 12; i++) {
      const away = Math.atan2(p.ship.y - m.center.y, p.ship.x - m.center.x) + (this.rng() - 0.5) * 1.8;
      const d = 420 + this.rng() * 260;
      const x = clamp(p.ship.x + Math.cos(away) * d, 110, m.width - 110);
      const y = clamp(p.ship.y + Math.sin(away) * d, 110, m.height - 110);
      let ok = true;
      for (const rock of m.rocks || []) {
        if (rock.sunk) continue;
        if (Math.hypot(x - rock.x, y - rock.y) < (rock.r || 0) + 62) { ok = false; break; }
      }
      if (m.chest && Math.hypot(x - m.chest.x, y - m.chest.y) < 170) ok = false;
      best = { x, y };
      if (ok) break;
    }
    if (!best) return;
    const c = { x: best.x, y: best.y, r: 58, t: 0, opened: false, phase: this.rng() * TWO_PI };
    this.goldChests.push(c);
    this.stats.goldChests++;
  }

  _openGoldChest(game, c) {
    this.stats.goldChestsOpened++;
    if (!game._llNoItems) {
      const a = this.rng() * TWO_PI;
      const d = 30 + this.rng() * 24;
      game.itemNodes.push({
        x: c.x + Math.cos(a) * d,
        y: c.y + Math.sin(a) * d,
        kind: ITEM_KINDS[Math.floor(this.rng() * ITEM_KINDS.length)],
        taken: false,
        fromAnomaly: true,
      });
    }
    if (typeof game._dropXp === 'function') {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TWO_PI;
        game._dropXp({ x: c.x + Math.cos(a) * 42, y: c.y + Math.sin(a) * 34, xp: 3 });
      }
    }
    if (game.hud) {
      game.hud.score += 60;
      if (game.hud.onEvent) game.hud.onEvent({ type: 'item', x: c.x, y: c.y, text: '金潮宝箱 +60', color: '#ffd86a' });
    }
    this.bursts.push({ x: c.x, y: c.y, t: 0.7, max: 0.7, color: '#ffd86a' });
  }

  // ── 世界层渲染（runEvents.render 调用，压在地貌/实体之下）────────────
  render(ctx, cam, time, layer = 'under') {
    if (!cam || !ctx) return;
    if (layer === 'under') {
      if (this.id === 'reverseTide') this._renderCurrent(ctx, cam, time);
      else if (this.id === 'thunderstorm') this._renderClouds(ctx, cam, time);
      else if (this.id === 'bloodMoon') this._renderBloodSky(ctx, cam, time);
      else if (this.id === 'goldTide') this._renderGoldGlints(ctx, cam, time);
    } else {
      if (this.id === 'thunderstorm') this._renderZones(ctx, cam, time);
      else if (this.id === 'bloodMoon') this._renderEliteHalos(ctx, cam, time);
      else if (this.id === 'fishRun') this._renderShoal(ctx, cam, time);
      else if (this.id === 'goldTide') this._renderGoldEntities(ctx, cam, time);
    }
  }

  _view(cam) {
    return { vw: cam.viewW || 1280, vh: cam.viewH || 720 };
  }

  _renderCurrent(ctx, cam, time) {
    const low = this._low();
    const { vw, vh } = this._view(cam);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, vw, vh);
    ctx.clip();
    ctx.translate(vw / 2, vh / 2);
    ctx.rotate(this.dir.a);
    const span = Math.hypot(vw, vh) + 220;
    const gap = low ? 104 : 68;
    ctx.lineWidth = low ? 2 : 1.6;
    if (!low) {
      ctx.strokeStyle = 'rgba(150,226,240,0.20)';
      ctx.setLineDash([44, 34]);
      ctx.lineDashOffset = -(time * 130) % 78;
      for (let k = -Math.ceil(span / gap / 2); k <= Math.ceil(span / gap / 2); k++) {
        const y = k * gap + (k & 1 ? 20 : 0);
        ctx.beginPath();
        ctx.moveTo(-span / 2, y);
        ctx.lineTo(span / 2, y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = low ? 'rgba(196,246,255,0.78)' : 'rgba(186,240,252,0.58)';
    ctx.lineWidth = low ? 2.6 : 2.2;
    const step = low ? gap * 2 : gap;
    for (let k = -Math.ceil(span / step / 2); k <= Math.ceil(span / step / 2); k++) {
      const y = k * step + (k & 1 ? 20 : 0);
      const off = ((time * 170 + k * 57) % (span + 180)) - span / 2 - 90;
      for (let j = -1; j <= 1; j++) {
        const x = off + j * (span + 180) / 1.5;
        if (x < -span / 2 - 20 || x > span / 2 + 20) continue;
        ctx.beginPath();
        ctx.moveTo(x - 10, y - 6);
        ctx.lineTo(x + 2, y);
        ctx.lineTo(x - 10, y + 6);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _renderClouds(ctx, cam, time) {
    const low = this._low();
    const { vw, vh } = this._view(cam);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, vw, vh);
    ctx.clip();
    const n = low ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const x = ((time * (18 + i * 5) + i * vw * 0.43) % (vw + 260)) - 130;
      const y = vh * (0.18 + i * 0.22);
      const rx = vw * (0.24 + i * 0.06);
      const ry = vh * 0.12;
      ctx.globalAlpha = 0.11;
      ctx.fillStyle = '#07161c';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderZones(ctx, cam, time) {
    const low = this._low();
    for (const z of this.zones) {
      const x = z.x - cam.x;
      const y = z.y - cam.y;
      if (x < -200 || y < -200 || x > (cam.viewW || 1280) + 200 || y > (cam.viewH || 720) + 200) continue;
      ctx.save();
      if (!z.struck) {
        const k = clamp(z.t / z.warn, 0, 1);
        ctx.fillStyle = '#ffe066';
        ctx.globalAlpha = 0.10 + 0.12 * k;
        ctx.beginPath();
        ctx.arc(x, y, z.r, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = 0.96;
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = low ? 3.2 : 2.4;
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = -time * 42;
        ctx.beginPath();
        ctx.arc(x, y, z.r, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#fff3b0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, z.r - 4, -Math.PI / 2, -Math.PI / 2 + TWO_PI * k);
        ctx.stroke();
        // 圈心落雷标记
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = '#fff3b0';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x + 2, y - 16);
        ctx.lineTo(x - 5, y - 2);
        ctx.lineTo(x + 3, y - 2);
        ctx.lineTo(x - 2, y + 16);
        ctx.stroke();
      } else {
        const f = Math.max(0, z.flash / 0.34);
        ctx.globalAlpha = f;
        ctx.fillStyle = 'rgba(255,244,180,0.34)';
        ctx.beginPath();
        ctx.arc(x, y, z.r, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#fff6c0';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(x, y, z.r * (0.9 + 0.15 * (1 - f)), 0, TWO_PI);
        ctx.stroke();
        ctx.lineWidth = low ? 4 : 3;
        ctx.strokeStyle = '#fff9d6';
        boltPath(ctx, x + 18, y - z.r * 3.2, x, y, z.seed);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = 'rgba(255,246,192,0.75)';
        boltPath(ctx, x - 30, y - z.r * 2.3, x - 6, y + 4, z.seed * 1.7 + 2);
      }
      ctx.restore();
    }
  }

  _renderBloodSky(ctx, cam, time) {
    const low = this._low();
    const { vw, vh } = this._view(cam);
    ctx.save();
    const g = ctx.createRadialGradient(vw * 0.78, vh * 0.06, 6, vw * 0.78, vh * 0.06, Math.max(vw, vh) * 0.92);
    g.addColorStop(0, 'rgba(255,96,88,0.20)');
    g.addColorStop(0.35, 'rgba(168,32,42,0.11)');
    g.addColorStop(1, 'rgba(90,10,24,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vw, vh);
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = '#ff8a7a';
    ctx.beginPath();
    ctx.arc(vw * 0.82, vh * 0.14, Math.min(vw, vh) * 0.085, 0, TWO_PI);
    ctx.fill();
    if (!low) {
      ctx.globalAlpha = 0.10;
      ctx.strokeStyle = '#ff9c8c';
      ctx.lineWidth = 16;
      for (let i = 0; i < 3; i++) {
        const ox = ((time * 11 + i * vw * 0.31) % (vw + 220)) - 110;
        ctx.beginPath();
        ctx.moveTo(ox, -20);
        ctx.lineTo(ox - vh * 0.34, vh + 20);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _renderEliteHalos(ctx, cam, time) {
    const fs = this.game && this.game.fishSchool;
    if (!fs || !fs.fishes) return;
    const { vw, vh } = this._view(cam);
    const low = this._low();
    for (const f of fs.fishes) {
      if (!f || f.dead || !f.elite) continue;
      const x = f.x - cam.x;
      const y = f.y - cam.y;
      if (x < -60 || y < -60 || x > vw + 60 || y > vh + 60) continue;
      const r = (f.radius || 24) * 1.6 + 5 + Math.sin(time * 4 + (f.wobble || 0)) * 2;
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = '#ff7a6a';
      ctx.lineWidth = low ? 2.6 : 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#ff5a52';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
  }

  _renderShoal(ctx, cam, time) {
    const c = this.centroid;
    if (!c || !c.n) return;
    const { vw, vh } = this._view(cam);
    const x = c.x - cam.x;
    const y = c.y - cam.y;
    if (x < -80 || y < -80 || x > vw + 80 || y > vh + 80) return;
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.08 * Math.sin(time * 3);
    ctx.strokeStyle = '#9fe8d8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 62, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  _renderGoldGlints(ctx, cam, time) {
    const low = this._low();
    const { vw, vh } = this._view(cam);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, vw, vh);
    ctx.clip();
    const n = low ? 8 : 14;
    for (let i = 0; i < n; i++) {
      const seed = ((i * 37) % 29) / 29;
      const gx = ((seed * vw + time * (24 + seed * 26)) % (vw + 80)) - 40;
      const gy = ((seed * vh * 1.7 + Math.sin(time * 0.8 + i) * 16) % (vh + 60)) - 30;
      const len = 14 + (i % 4) * 9;
      ctx.globalAlpha = 0.20 + 0.14 * Math.sin(time * 2.4 + i * 1.3);
      ctx.strokeStyle = '#ffd86a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx - len, gy);
      ctx.lineTo(gx + len, gy - 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderGoldEntities(ctx, cam, time) {
    const { vw, vh } = this._view(cam);
    const low = this._low();
    // 金箱：金色光柱 + 箱体 + 水圈
    for (const c of this.goldChests) {
      if (c.opened) continue;
      const x = c.x - cam.x;
      const y = c.y - cam.y;
      if (x < -80 || y < -240 || x > vw + 80 || y > vh + 80) continue;
      ctx.save();
      const pulse = 0.72 + 0.28 * Math.sin(time * 3 + c.phase);
      const beam = ctx.createLinearGradient(x, y - 210, x, y);
      beam.addColorStop(0, 'rgba(255,216,106,0)');
      beam.addColorStop(0.55, `rgba(255,216,106,${(0.20 + pulse * 0.16).toFixed(3)})`);
      beam.addColorStop(1, 'rgba(255,236,170,0.58)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(x - 9, y - 210);
      ctx.lineTo(x + 9, y - 210);
      ctx.lineTo(x + 24, y + 6);
      ctx.lineTo(x - 24, y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffd86a';
      ctx.lineWidth = low ? 2.6 : 2;
      ctx.globalAlpha = 0.65 + pulse * 0.3;
      ctx.beginPath();
      ctx.arc(x, y + 6, 52 + pulse * 5, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#6b4a1c';
      ctx.fillRect(x - 20, y - 4, 40, 24);
      ctx.fillStyle = '#ffd86a';
      ctx.fillRect(x - 20, y - 4, 40, 6);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(x - 3, y + 4, 6, 9);
      ctx.restore();
    }
    // 宝藏鱼：金环 + 闪光
    for (const g of this.goldFish) {
      if (!g.f || g.f.dead) continue;
      const x = g.f.x - cam.x;
      const y = g.f.y - cam.y;
      if (x < -60 || y < -60 || x > vw + 60 || y > vh + 60) continue;
      const r = (g.f.radius || 14) * 1.8 + 6 + Math.sin(time * 6 + g.f.wobble) * 2;
      ctx.save();
      ctx.strokeStyle = '#ffd86a';
      ctx.globalAlpha = 0.86;
      ctx.lineWidth = low ? 2.6 : 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = '#ffd86a';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#fff3bf';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        const a = time * 1.6 + i * Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * (r + 3), y + Math.sin(a) * (r + 3));
        ctx.lineTo(x + Math.cos(a) * (r + 10), y + Math.sin(a) * (r + 10));
        ctx.stroke();
      }
      ctx.restore();
    }
    // 开启/击杀金屑
    for (const b of this.bursts) {
      const x = b.x - cam.x, y = b.y - cam.y;
      const k = 1 - b.t / b.max;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 16 + k * 56, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
  }
}

// ── 血月对治疗来源的统一削弱（只包实例，不改 game.js/config.js）────────
function installGameWrappers(game) {
  if (!game || game.__anomalyWrapped) return;
  game.__anomalyWrapped = true;
  // 每局重开先清掉上一局异象引用（BossRush 等跳过 runEvents.update 的模式不残留旧异象）
  const origReset = game._resetRun;
  if (typeof origReset === 'function' && !game.__anomalyResetWrapped) {
    game.__anomalyResetWrapped = true;
    game._resetRun = function anomalyResetRun() {
      const out = origReset.call(this);
      this.__anomalyRuntime = null;
      this.anomaly = null;
      return out;
    };
  }
  const origUse = game._useItem;
  if (typeof origUse === 'function') {
    game._useItem = function anomalyUseItem(p, idx = 0) {
      const rt = game.__anomalyRuntime;
      if (!rt || rt.id !== 'bloodMoon') return origUse.call(this, p, idx);
      const before = p && p.ship ? p.ship.hp : 0;
      const evStart = game.events ? game.events.length : 0;
      const res = origUse.call(this, p, idx);
      if (p && p.ship && p.ship.hp > 0) {
        const gain = p.ship.hp - before;
        if (gain > 0.01) {
          let raw = gain;
          let ev = null;
          if (game.events) {
            for (let i = game.events.length - 1; i >= evStart; i--) {
              const e = game.events[i];
              if (e && e.type === 'item' && typeof e.text === 'string' && /修理|急救/.test(e.text)) {
                ev = e;
                const m = e.text.match(/(\d+)%/);
                if (m) raw = (Number(m[1]) / 100) * p.ship.maxHp;
                break;
              }
            }
          }
          const reduced = Math.max(0, raw * rt.healMul);
          const nextHp = Math.min(p.ship.maxHp, before + reduced);
          p.ship.hp = nextHp;
          rt.stats.healReduced += Math.max(0, gain - (nextHp - before));
          if (ev) {
            const pct = Math.max(0, Math.round(reduced / Math.max(1, p.ship.maxHp) * 100));
            ev.text = `血月 · 治疗削弱 +${pct}%`;
          }
        }
      }
      return res;
    };
  }
  const origItems = game._updateItems;
  if (typeof origItems === 'function') {
    game._updateItems = function anomalyUpdateItems(dt) {
      const rt = game.__anomalyRuntime;
      if (!rt || rt.id !== 'bloodMoon') return origItems.call(this, dt);
      const before = (this.players || []).map((p) => (p && p.ship ? p.ship.hp : 0));
      const res = origItems.call(this, dt);
      for (let i = 0; i < before.length; i++) {
        const p = this.players[i];
        if (!p || !p.ship || p.ship.hp <= 0) continue;
        const gain = p.ship.hp - before[i];
        if (gain > 0.001) {
          const reduced = gain * rt.healMul;
          p.ship.hp = Math.min(p.ship.maxHp, before[i] + reduced);
          rt.stats.healReduced += Math.max(0, gain - reduced);
        }
      }
      return res;
    };
  }
}

export default AnomalyRuntime;
