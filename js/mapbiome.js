







import { ISLES_GOLD } from './islesgold.js';
import { STRAIT_GOLD, GRAVEYARD_GOLD, TRENCH_GOLD, REEF_GOLD } from './biomegold.js';
import { momentOf } from './biomemoments.js';
import { ART, WARN, hexA as artHexA, dangerDisc } from './artstyle.js';


const MAP_FX = {
  trench: {
    pull: 360,          
    fallEvery: 4.6,     
    fallDamage: 0.06,   
  },
};

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);


export function createBiomeState(map, tier) {
  const fx = map.fx || {};
  return {
    style: fx.style || map.styleId || 'lagoon',
    tier: tier || 'high',
    t: 0,
    cracks: [],     
    falls: [],      
    fallT: 3.2,
    burnFx: [],     
    supplyT: 0,
    hitCd: 0,
    hutHurtT: 0,    
    spreadSaid: false,
    villageObj: null, 
    
    iceObj: null,
    graveObj: null,
    trenchObj: null,
    reefObj: null,
    bursts: [],     
    spores: [],     
    debris: [],     
    banner: {},
    
    moment: null,
    momentDone: false,
    momentT: 0,
    momentName: '',
    reefHarvested: false,
    reefMomentT: 0,
    reefShallowT: 0,
    iceMomentT: 0,
    villageMomentT: 0,
    graveMomentT: 0,
    graveDriftT: 0,
    graveDrift: [],
    graveMoves: [],
    trenchMomentT: 0,
    trenchCalmT: 0,
    trenchCalmDone: false,
  };
}


export function updateBiome(game, dt) {
  const map = game && game.mapGen && game.mapGen.map;
  if (!map || !map.fx) return;
  const st = game._biome || (game._biome = createBiomeState(map, game.renderTier));
  st.t += dt;
  if (st.hitCd > 0) st.hitCd -= dt;

  const style = st.style;
  if (style === 'strait') updateIce(game, map, st, dt);
  else if (style === 'isles') updateVillage(game, map, st, dt);
  else if (style === 'abyss') updateGraveyard(game, map, st, dt);
  else if (style === 'vortex') updateTrench(game, map, st, dt);
  else updateLagoon(game, map, st, dt);
  updateMoment(game, map, st, dt, style);

  
  for (let i = st.cracks.length - 1; i >= 0; i--) {
    st.cracks[i].t -= dt;
    if (st.cracks[i].t <= 0) st.cracks.splice(i, 1);
  }
  for (let i = st.falls.length - 1; i >= 0; i--) {
    const f = st.falls[i];
    f.t -= dt;
    if (f.t <= 0 && !f.done) {
      f.done = true;
      f.impact = 0.5;
      if (!f.hit) {
        f.hit = true;
        strikeFall(game, st, f);
      }
    }
    if (f.done && f.impact !== undefined) {
      f.impact -= dt;
      if (f.impact <= 0) st.falls.splice(i, 1);
    }
  }
  const bursts = st.bursts || (st.bursts = []);
  for (let i = bursts.length - 1; i >= 0; i--) {
    bursts[i].t -= dt;
    if (bursts[i].t <= 0) bursts.splice(i, 1);
  }
  const spores = st.spores || (st.spores = []);
  for (let i = spores.length - 1; i >= 0; i--) {
    spores[i].t -= dt;
    if (spores[i].t <= 0) spores.splice(i, 1);
  }
  
  const rocks = (map && map.rocks) || [];
  const debris = st.debris || (st.debris = []);
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = st.debris[i];
    d.t -= dt;
    if (d.t > 0) continue;
    const j = rocks.indexOf(d.rock);
    if (j >= 0) rocks.splice(j, 1);
    st.debris.splice(i, 1);
  }
}

function aliveShips(game) {
  const out = [];
  for (const p of game.players || []) {
    if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
    out.push(p.ship);
  }
  return out;
}




function updateLagoon(game, map, st, dt) {
  const R = REEF_GOLD;
  const gap = map.gapAngle;
  const boosted = st.reefHarvested || st.reefMomentT > 0;
  if (gap !== undefined) {
    const push = boosted ? R.gap.boostedPush : R.gap.basePush;
    const arc = boosted ? R.gap.boostedArc : R.gap.baseArc;
    for (const s of aliveShips(game)) {
      const dx = s.x - map.center.x, dy = s.y - map.center.y;
      const d = Math.hypot(dx, dy);
      if (d < map.midR * 0.86 || d > map.midR * 1.42) continue;
      let da = Math.atan2(dy, dx) - gap;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > arc) continue;
      const k = (1 - Math.abs(da) / arc) * push * dt;
      s.vx += (dx / (d || 1)) * k;
      s.vy += (dy / (d || 1)) * k;
    }
  }
  
  const shallows = (map.fx && map.fx.shallows) || [];
  if (shallows.length && !(st.reefShallowT > 0)) {
    const sl = Math.exp(-(1 - R.shallow.shipSlow) * 2.4 * dt);
    for (const s of aliveShips(game)) {
      for (const sh of shallows) {
        const ca = Math.cos(-(sh.a || 0)), sa = Math.sin(-(sh.a || 0));
        const rx = (s.x - sh.x) * ca - (s.y - sh.y) * sa;
        const ry = (s.x - sh.x) * sa + (s.y - sh.y) * ca;
        if ((rx * rx) / (sh.rx * sh.rx) + (ry * ry) / (sh.ry * sh.ry) <= 1) {
          s.vx *= sl; s.vy *= sl;
          break;
        }
      }
    }
  }
  const C = R.coral;
  const corals = st.corals || (st.corals = (map.landmarks || []).filter((L) => L && L.type === 'coral'));
  for (const L of corals) if (L.sporeCd > 0) L.sporeCd -= dt;
  updateReefObjective(game, map, st, dt);
  if (corals.length) {
    
    const proj = game.fishSchool && game.fishSchool.projectiles;
    if (proj && proj.length) {
      for (let i = proj.length - 1; i >= 0; i--) {
        const b = proj[i];
        if (coralAt(corals, b.x, b.y, C)) proj.splice(i, 1);
      }
    }
    
    const fishes = game.fishSchool && game.fishSchool.fishes;
    if (fishes) {
      for (const f of fishes) {
        if (!f || f.dead) continue;
        for (const L of corals) {
          const r = C.fishAvoid * 24 * (L.scale || 1) + (f.radius || 10);
          const dx = f.x - L.x, dy = f.y - L.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < r * r && d2 > 0.01) {
            const d = Math.sqrt(d2);
            f.x = L.x + (dx / d) * r;
            f.y = L.y + (dy / d) * r;
            if (!(L.sporeCd > 0) && d < C.triggerRadius * (L.scale || 1) + (f.radius || 10)) {
              L.sporeCd = C.sporeCd;
              st.spores.push({ x: L.x, y: L.y, r: C.sporeRadius, t: C.sporeTime, max: C.sporeTime });
              game.camera && game.camera.addShake(2);
            }
          }
        }
      }
    }
  }
  
  if (st.spores.length) {
    st.coralHurtT = (st.coralHurtT || 0) - dt;
    const fishes = game.fishSchool && game.fishSchool.fishes;
    for (const sp of st.spores) {
      for (const s of aliveShips(game)) {
        const d = Math.hypot(s.x - sp.x, s.y - sp.y);
        if (d > sp.r + (s.radius || 20) * 0.6) continue;
        s.hp -= s.maxHp * C.sporeDps * dt;
        const k = Math.exp(-C.sporeSlow * dt);
        s.vx *= k;
        s.vy *= k;
        s.hurt = 1;
        if (s.hp <= 0) {
          const owner = (game.players || []).find((p) => p && p.ship === s);
          if (owner) { owner.lastCause = 'coral'; owner.lastKind = 'coral'; }
        }
        if (st.coralHurtT <= 0) {
          st.coralHurtT = 0.6;
          game.events && game.events.push({
            type: 'shipHit', x: s.x, y: s.y,
            damage: Math.max(1, Math.round(s.maxHp * C.sporeDps * 0.6)),
            source: 'coral', kind: 'coral', playerId: s.playerId,
          });
        }
      }
      if (fishes) {
        for (const f of fishes) {
          if (!f || f.dead) continue;
          if (Math.hypot(f.x - sp.x, f.y - sp.y) > sp.r + (f.radius || 8)) continue;
          f.hp -= C.sporeFishDps * dt;
          f.slowT = Math.max(f.slowT || 0, 0.4);
          f.hitFlash = Math.max(f.hitFlash || 0, 0.3);
        }
      }
    }
  }
}

function coralRadius(L, C) {
  return 22 * (L.scale || 1) * (C ? C.blockMul : 1);
}

function coralAt(corals, x, y, C) {
  for (const L of corals) {
    if (Math.hypot(x - L.x, y - L.y) < coralRadius(L, C)) return L;
  }
  return null;
}


function updateReefObjective(game, map, st, dt) {
  const O = REEF_GOLD.objective;
  if (st.reefObj === undefined) st.reefObj = null;
  if (st.reefObj && (st.reefObj.done || st.reefObj.skipped)) return;
  if (!st.reefObj) {
    const gardens = (map.fx.gardens || []).filter((g) => g);
    if (!gardens.length) { st.reefObj = { done: true, skipped: true }; return; }
    const sp = (map.spawns && map.spawns[0]) || map.center;
    let best = gardens[0], bd = Infinity;
    for (const g of gardens) {
      const d = Math.hypot(g.x - sp.x, g.y - sp.y);
      if (d < bd) { bd = d; best = g; }
    }
    st.reefObj = { garden: best, hold: 0, time: 0, done: false, announced: false, nudged: false };
  }
  const o = st.reefObj;
  o.time += dt;
  if (!o.announced) {
    o.announced = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '先去珊瑚花园采一株活珊瑚｜停住采下换补给，采完缺口洋流会认你',
        color: '#ffc0b0', long: true,
      });
    }
  }
  if (!o.nudged && o.time >= O.nudgeAt) {
    o.nudged = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '珊瑚花园还在浅水环上｜靠近停住，珊瑚能帮你挡一阵',
        color: '#ffb0a0', long: true,
      });
    }
  }
  const g = o.garden;
  let rescuer = null, bd = Infinity;
  for (const p of game.players || []) {
    if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
    const d = Math.hypot(p.ship.x - g.x, p.ship.y - g.y);
    if (d < O.radius && d < bd) { bd = d; rescuer = p; }
  }
  if (!rescuer) {
    o.hold = Math.max(0, o.hold - dt * O.holdDecay);
    return;
  }
  o.hold += dt;
  if (o.hold < O.hold) return;
  o.done = true;
  st.reefHarvested = true;
  const s = rescuer.ship;
  if (game.hud) game.hud.score += O.score;
  game.eventScore = (game.eventScore || 0) + O.score;
  s.hp = Math.min(s.maxHp, s.hp + s.maxHp * O.heal);
  if (!game._llNoItems) {
    for (let i = 0; i < O.items.length; i++) {
      const a = (i / Math.max(1, O.items.length)) * TWO_PI;
      game.itemNodes.push({
        x: g.x + Math.cos(a) * (g.r * 0.5 + 20),
        y: g.y + Math.sin(a) * (g.r * 0.4 + 16),
        kind: O.items[i], taken: false, fromReef: true,
      });
    }
  }
  game.events && game.events.push({ type: 'item', x: g.x, y: g.y, text: `活珊瑚 · +${O.score}`, playerId: rescuer.id });
  if (game.hud) {
    game.hud.onEvent({
      type: 'banner',
      text: '活珊瑚采到手｜礁盘里翻出一份补给，缺口洋流认得你了（出流更快）',
      color: '#ffc0b0', long: true,
    });
  }
}



function updateIce(game, map, st, dt) {
  const fx = map.fx;
  for (const rock of fx.floes || []) {
    if (rock.sunk || !rock.drift) continue;
    const D = rock.drift;
    rock.x = D.bx + Math.sin(st.t * D.spd + D.ph) * D.ampX;
    rock.y = D.by + Math.cos(st.t * D.spd * 0.83 + D.ph) * D.ampY;
  }
  updateIceObjective(game, map, st, dt);
  
  for (const p of game.players || []) {
    const bullets = p && p.cannon && p.cannon.bullets;
    if (!bullets || !bullets.length) continue;
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      const rock = fragileIceAt(map, b.x, b.y, 6);
      if (!rock) continue;
      bullets.splice(i, 1);
      strikeIce(game, map, st, rock, 'bullet');
    }
  }
  for (const s of aliveShips(game)) {
    let nearIce = false;
    for (const rock of map.rocks) {
      if (rock.kind !== 'ice' || rock.sunk) continue;
      const dd = Math.hypot(s.x - rock.x, s.y - rock.y);
      if (dd < rock.r + 96) nearIce = true;
      if (dd > rock.r + (s.radius || 20) + 8) continue;
      
      if (st.hitCd > 0) continue;
      st.hitCd = 0.55;
      strikeIce(game, map, st, rock, 'ram');
    }
    if (nearIce) {
      const k = Math.exp(-2.3 * dt);
      s.vx *= k;
      s.vy *= k;
    }
  }
}

function fragileIceAt(map, x, y, pad = 0) {
  for (const rock of map.rocks) {
    if (rock.kind !== 'ice' || rock.sunk || !rock.fragile) continue;
    if (Math.hypot(x - rock.x, y - rock.y) < rock.r + pad) return rock;
  }
  return null;
}


function strikeIce(game, map, st, rock, cause) {
  rock.hits = (rock.hits || 0) + 1;
  const need = rock.gate ? 3 : 2;
  if (rock.hits < need) {
    st.cracks.push({ x: rock.x, y: rock.y, r: rock.r * 0.7, t: 0.7, max: 0.7 });
    game.camera && game.camera.addShake(2);
    return;
  }
  shatterIce(game, map, st, rock, cause);
}


function shatterIce(game, map, st, rock, cause) {
  if (rock.sunk) return;
  const B = STRAIT_GOLD.shatter;
  rock.sunk = true;
  st.cracks.push({ x: rock.x, y: rock.y, r: rock.r * B.crackRadius, t: 1.5, max: 1.5 });
  st.bursts.push({ x: rock.x, y: rock.y, r: B.radius, t: B.burstTime, max: B.burstTime });
  game.camera && game.camera.addShake(5);
  
  const fishes = game.fishSchool && game.fishSchool.fishes;
  if (fishes) {
    for (const f of fishes) {
      if (!f || f.dead) continue;
      const d = Math.hypot(f.x - rock.x, f.y - rock.y);
      if (d > B.radius + (f.radius || 8)) continue;
      f.hp -= B.fishDamage;
      f.hitFlash = 1;
      f.slowT = Math.max(f.slowT || 0, B.fishSlow);
    }
  }
  
  for (const s of aliveShips(game)) {
    const dx = s.x - rock.x, dy = s.y - rock.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < B.pushRadius) {
      s.vx += (dx / d) * B.push;
      s.vy += (dy / d) * B.push;
    }
    if (d < B.hurtRadius && !(s.invincible > 0)) {
      s.hp -= s.maxHp * B.shipDamage;
      s.hurt = 1;
      const owner = (game.players || []).find((p) => p && p.ship === s);
      if (s.hp <= 0 && owner) { owner.lastCause = 'ice'; owner.lastKind = 'ice'; }
      game.events && game.events.push({
        type: 'shipHit', x: s.x, y: s.y,
        damage: Math.max(1, Math.round(s.maxHp * B.shipDamage)),
        source: 'ice', kind: 'ice', playerId: s.playerId,
      });
    }
  }
  if (rock.gate) {
    banner(game, st, 'iceGate', '冰盖被撞碎 · 新通道打开', '#bfeaff');
    const o = st.iceObj;
    if (o && !o.done && !o.skipped && o.gate === rock) completeIceObjective(game, st, o);
  }
}


function updateIceObjective(game, map, st, dt) {
  if (st.iceObj === undefined) st.iceObj = null;
  if (st.iceObj && (st.iceObj.done || st.iceObj.skipped)) return;
  if (!st.iceObj) {
    const gates = (map.fx.gates || []).filter((g) => g && !g.sunk);
    if (!gates.length) { st.iceObj = { done: true, skipped: true }; return; }
    const sp = (map.spawns && map.spawns[0]) || map.center;
    let best = gates[0], bd = Infinity;
    for (const g of gates) {
      const d = Math.hypot(g.x - sp.x, g.y - sp.y);
      if (d < bd) { bd = d; best = g; }
    }
    st.iceObj = { gate: best, time: 0, done: false, announced: false, nudged: false };
  }
  const o = st.iceObj;
  o.time += dt;
  if (!o.announced) {
    o.announced = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '先撞开离你最近的冰盖｜船头撞它，或开炮把它打碎',
        color: '#bfeaff', long: true,
      });
    }
  }
  if (!o.nudged && o.time >= STRAIT_GOLD.objective.nudgeAt) {
    o.nudged = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '冰盖还堵着峡口｜撞碎它，新水道里有东西',
        color: '#8fd6e8', long: true,
      });
    }
  }
  if (o.gate && o.gate.sunk) completeIceObjective(game, st, o);
}

function completeIceObjective(game, st, o) {
  if (!o || o.done) return;
  const O = STRAIT_GOLD.objective;
  o.done = true;
  if (game.hud) game.hud.score += O.score;
  game.eventScore = (game.eventScore || 0) + O.score;
  const sp = nearestPlayerShip(game, o.gate.x, o.gate.y);
  if (sp) sp.ship.hp = Math.min(sp.ship.maxHp, sp.ship.hp + sp.ship.maxHp * O.heal);
  if (!game._llNoItems) {
    for (let i = 0; i < O.items.length; i++) {
      const a = (i / Math.max(1, O.items.length)) * TWO_PI;
      game.itemNodes.push({
        x: o.gate.x + Math.cos(a) * 34,
        y: o.gate.y + Math.sin(a) * 34,
        kind: O.items[i], taken: false, fromGate: true,
      });
    }
  }
  game.events && game.events.push({ type: 'item', x: o.gate.x, y: o.gate.y, text: `冰盖碎裂 · +${O.score}` });
  if (game.hud) {
    game.hud.onEvent({
      type: 'banner',
      text: '冰盖碎了｜碎冰里漂着一箱补给',
      color: '#bfeaff', long: true,
    });
  }
}


function updateVillage(game, map, st, dt) {
  const fx = map.fx;
  const F = ISLES_GOLD.fire;
  
  for (const s of aliveShips(game)) {
    if (st.villageMomentT > 0) break;
    for (const sh of fx.shoals || []) {
      if (Math.hypot(s.x - sh.x, s.y - sh.y) > (sh.r || 70)) continue;
      const k = Math.exp(-1.7 * dt);
      s.vx *= k;
      s.vy *= k;
    }
  }
  
  updateVillageObjective(game, map, st, dt);
  
  for (const p of game.players || []) {
    const bullets = p && p.cannon && p.cannon.bullets;
    if (!bullets || !bullets.length) continue;
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      let hit = null;
      for (const L of fx.huts || []) {
        if (L.burning > 0 || L.burnt) continue;
        if (Math.hypot(b.x - L.x, b.y - L.y) < 46 * (L.scale || 1)) { hit = L; break; }
      }
      if (!hit) continue;
      bullets.splice(i, 1);
      igniteHut(game, st, hit, 'bullet');
    }
  }
  
  const burning = [];
  for (const L of fx.huts || []) {
    if (!(L.burning > 0)) continue;
    L.burning -= dt;
    L.burnAge = (L.burnAge || 0) + dt;
    burning.push(L);
    
    if (!L.spreadDone && L.burnAge >= F.spreadDelay) {
      L.spreadDone = true;
      let next = null, nd = Infinity;
      for (const o of fx.huts || []) {
        if (o === L || o.burnt || o.burning > 0) continue;
        const d = Math.hypot(o.x - L.x, o.y - L.y);
        if (d < F.spreadRadius && d < nd) { nd = d; next = o; }
      }
      if (next) igniteHut(game, st, next, 'spread');
    }
    if (L.burning <= 0) {
      L.burning = 0;
      if (!L.burnt) {
        L.burnt = true;
        const kind = (game.eventRand && game.eventRand() < 0.5) ? 'repair' : 'powder';
        game.itemNodes.push({
          x: L.x + 18, y: L.y + 12, kind, taken: false, fromHut: true,
        });
      }
    }
  }
  
  const fishes = game.fishSchool && game.fishSchool.fishes;
  if (fishes && burning.length) {
    for (const f of fishes) {
      if (!f || f.dead) continue;
      let near = null, nd = Infinity;
      for (const L of burning) {
        const d = Math.hypot(f.x - L.x, f.y - L.y);
        if (d < nd) { nd = d; near = L; }
      }
      if (!near || nd > F.lureRadius) continue;
      const dx = f.x - near.x, dy = f.y - near.y;
      const d = nd || 1;
      if (nd < F.fearRadius) {
        
        f.x += (dx / d) * F.fearSpeed * dt;
        f.y += (dy / d) * F.fearSpeed * dt;
      } else {
        f.x -= (dx / d) * F.lureSpeed * dt;
        f.y -= (dy / d) * F.lureSpeed * dt;
      }
      if (nd < F.fishBurnRadius) {
        f.burnT = Math.max(f.burnT || 0, F.fishBurnRefresh);
        f.burnDps = Math.max(f.burnDps || 0, F.fishDps);
        if (f._statusPid == null) f._statusPid = 0;
      }
    }
  }
  
  if (burning.length) {
    st.hutHurtT = (st.hutHurtT || 0) - dt;
    for (const s of aliveShips(game)) {
      let touched = false;
      for (const L of burning) {
        if (Math.hypot(s.x - L.x, s.y - L.y) < F.hutHurtRadius + (s.radius || 20)) { touched = true; break; }
      }
      if (!touched) continue;
      s.hp = Math.max(0, s.hp - s.maxHp * F.hutHurtDps * dt);
      if (s.hp <= 0) {
        const owner = (game.players || []).find((p) => p && p.ship === s);
        if (owner) { owner.lastCause = 'fire'; owner.lastKind = 'fire'; }
      }
      if (st.hutHurtT <= 0) {
        game.events && game.events.push({
          type: 'shipHit', x: s.x, y: s.y,
          damage: Math.max(1, Math.round(s.maxHp * F.hutHurtDps * F.hurtTick)),
          source: 'fire', kind: 'fire', playerId: s.playerId,
        });
        s.hurt = 1;
      }
    }
    if (st.hutHurtT <= 0) st.hutHurtT = F.hurtTick;
  }
  for (let i = st.burnFx.length - 1; i >= 0; i--) {
    st.burnFx[i].t -= dt;
    if (st.burnFx[i].t <= 0) st.burnFx.splice(i, 1);
  }
  
  const v = fx.village;
  if (!v) return;
  st.supplyT -= dt;
  const hasSupply = (game.itemNodes || []).some((n) => !n.taken && Math.hypot(n.x - v.x, n.y - v.y) < 220);
  if (!hasSupply && st.supplyT <= 0) {
    st.supplyT = 22;
    game.itemNodes.push({
      x: v.x + (st.t % 2 < 1 ? 26 : -26), y: v.y + 14,
      kind: 'repair', taken: false, supply: true,
    });
  }
}


function igniteHut(game, st, L, cause) {
  if (!L || L.burnt || L.burning > 0) return;
  L.burning = 4.2;
  L.burnMax = 4.2;
  L.burnAge = 0;
  L.spreadDone = false;
  st.burnFx.push({ x: L.x, y: L.y, t: 4.2, max: 4.2, phase: Math.random() * TWO_PI });
  game.camera && game.camera.addShake(2);
  if (cause === 'bullet') banner(game, st, 'hutFire', '火上了渔屋 · 烧完会留下半箱东西', '#ffcf9a');
  else if (cause === 'spread' && !st.spreadSaid) {
    st.spreadSaid = true;
    banner(game, st, 'hutSpread', '火借风势 · 渔屋一间接一间烧过去', '#ffb08a');
  }
}



function updateVillageObjective(game, map, st, dt) {
  const O = ISLES_GOLD.objective;
  if (st.villageObj === undefined) st.villageObj = null;
  if (!st.villageObj) {
    const boats = (map.landmarks || []).filter((L) => L && L.type === 'boat');
    if (!boats.length) {
      st.villageObj = { done: true, skipped: true };
      return;
    }
    const sp = (map.spawns && map.spawns[0]) || map.center;
    let best = boats[0], bd = Infinity;
    for (const b of boats) {
      const d = Math.hypot(b.x - sp.x, b.y - sp.y);
      if (d < bd) { bd = d; best = b; }
    }
    st.villageObj = {
      boat: best, hold: 0, time: 0, done: false, announced: false, nudged: false,
    };
  }
  const obj = st.villageObj;
  if (obj.done || obj.skipped) return;
  obj.time += dt;
  if (!obj.announced) {
    obj.announced = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '先救下湾口那条渔船｜靠过去停住拖回湾里；浅滩会拖慢船，1:30 退潮更好走',
        color: '#ffd98e', long: true,
      });
    }
  }
  if (!obj.nudged && obj.time >= O.nudgeAt) {
    obj.nudged = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '湾口的渔船还在漂｜再不去，火就烧到它了（浅滩退潮时再靠）',
        color: '#ffb08a', long: true,
      });
    }
  }
  let rescuer = null, bestD = Infinity;
  for (const p of game.players || []) {
    if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
    const d = Math.hypot(p.ship.x - obj.boat.x, p.ship.y - obj.boat.y);
    if (d < O.radius && d < bestD) { bestD = d; rescuer = p; }
  }
  if (!rescuer) {
    obj.hold = Math.max(0, obj.hold - dt * O.holdDecay);
    return;
  }
  obj.hold += dt;
  if (obj.hold < O.hold) return;
  
  obj.done = true;
  obj.boat.rescued = true;
  if (game.hud) game.hud.score += O.score;
  game.eventScore = (game.eventScore || 0) + O.score;
  rescuer.ship.hp = Math.min(rescuer.ship.maxHp, rescuer.ship.hp + rescuer.ship.maxHp * O.heal);
  if (!game._llNoItems) {
    for (let i = 0; i < O.items.length; i++) {
      const a = (i / Math.max(1, O.items.length)) * TWO_PI;
      game.itemNodes.push({
        x: obj.boat.x + Math.cos(a) * 34,
        y: obj.boat.y + Math.sin(a) * 34,
        kind: O.items[i], taken: false, fromVillage: true,
      });
    }
  }
  game.events && game.events.push({ type: 'rescue', x: obj.boat.x, y: obj.boat.y });
  game.events && game.events.push({
    type: 'item', x: obj.boat.x, y: obj.boat.y,
    text: `渔船拖回湾口 · +${O.score}`, playerId: rescuer.id,
  });
  if (game.hud) {
    game.hud.onEvent({
      type: 'banner',
      text: '渔船拖回湾口｜烧剩的半箱火药还在',
      color: '#ffd98e', long: true,
    });
  }
}


function drawVillageObjectiveMark(ctx, cam, st, t) {
  const o = st && st.villageObj;
  if (!o || o.done || o.skipped || !o.boat) return;
  const O = ISLES_GOLD.objective;
  const x = o.boat.x - cam.x, y = o.boat.y - cam.y;
  if (!inView(cam, x, y, 180)) return;
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
  ctx.save();
  
  ctx.globalAlpha = 0.72 + 0.18 * pulse;
  ctx.strokeStyle = ART.ink;
  ctx.lineWidth = 4.0;
  ctx.beginPath(); ctx.arc(x, y, O.markerR + pulse * 6, 0, TWO_PI); ctx.stroke();
  ctx.strokeStyle = ART.amber;
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(x, y, O.markerR + pulse * 6, 0, TWO_PI); ctx.stroke();
  ctx.globalAlpha = 0.45;
  ctx.beginPath(); ctx.arc(x, y, O.markerR * 0.72, 0, TWO_PI); ctx.stroke();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = ART.amberLight;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + t * 0.5;
    const dx = x + Math.cos(a) * (O.markerR + 6), dy = y + Math.sin(a) * (O.markerR + 6);
    ctx.beginPath(); ctx.moveTo(dx, dy - 4); ctx.lineTo(dx + 4, dy); ctx.lineTo(dx, dy + 4); ctx.lineTo(dx - 4, dy); ctx.closePath(); ctx.fill();
  }
  
  if (o.hold > 0) {
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = ART.bone ? ART.bone : ART.paperLight;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, O.markerR + 13, -Math.PI / 2, -Math.PI / 2 + TWO_PI * Math.min(1, o.hold / O.hold));
    ctx.stroke();
  }
  ctx.restore();
}


function drawObjectiveRing(ctx, cam, x, y, markerR, color, t, hold, holdNeed) {
  const sx = x - cam.x, sy = y - cam.y;
  if (!inView(cam, sx, sy, 200)) return;
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
  ctx.save();
  
  ctx.globalAlpha = 0.70 + 0.20 * pulse;
  ctx.strokeStyle = ART.ink;
  ctx.lineWidth = 4.0;
  ctx.beginPath(); ctx.arc(sx, sy, markerR + pulse * 6, 0, TWO_PI); ctx.stroke();
  ctx.strokeStyle = ART.amber;
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(sx, sy, markerR + pulse * 6, 0, TWO_PI); ctx.stroke();
  ctx.globalAlpha = 0.42;
  ctx.beginPath(); ctx.arc(sx, sy, markerR * 0.72, 0, TWO_PI); ctx.stroke();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = ART.amberLight;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + t * 0.5;
    const dx = sx + Math.cos(a) * (markerR + 6), dy = sy + Math.sin(a) * (markerR + 6);
    ctx.beginPath(); ctx.moveTo(dx, dy - 4); ctx.lineTo(dx + 4, dy); ctx.lineTo(dx, dy + 4); ctx.lineTo(dx - 4, dy); ctx.closePath(); ctx.fill();
  }
  if (hold > 0 && holdNeed > 0) {
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = ART.paperLight;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(sx, sy, markerR + 13, -Math.PI / 2, -Math.PI / 2 + TWO_PI * Math.min(1, hold / holdNeed));
    ctx.stroke();
  }
  ctx.restore();
}

function drawIceObjectiveMark(ctx, cam, st, t) {
  const o = st && st.iceObj;
  if (!o || o.done || o.skipped || !o.gate || o.gate.sunk) return;
  const O = STRAIT_GOLD.objective;
  drawObjectiveRing(ctx, cam, o.gate.x, o.gate.y, O.markerR, ART.amber, t, o.gate.hits || 0, 3);
}

function drawGraveObjectiveMark(ctx, cam, st, t) {
  const o = st && st.graveObj;
  if (!o || o.done || o.skipped || !o.wreck) return;
  const O = GRAVEYARD_GOLD.objective;
  drawObjectiveRing(ctx, cam, o.wreck.x, o.wreck.y, O.markerR, ART.amber, t, o.wreck.salvageT || 0, GRAVEYARD_GOLD.salvage.hold);
}

function drawTrenchObjectiveMark(ctx, cam, st, t) {
  const o = st && st.trenchObj;
  if (!o || o.done || o.skipped) return;
  const O = TRENCH_GOLD.objective;
  drawObjectiveRing(ctx, cam, o.x, o.y, O.markerR, ART.amber, t, o.hold, O.hold);
  
  const x = o.x - cam.x, y = o.y - cam.y;
  if (!inView(cam, x, y, 120)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t * 0.7);
  ctx.globalAlpha = 0.65 + 0.25 * Math.sin(t * 3);
  ctx.fillStyle = '#d8f4ff';
  ctx.strokeStyle = '#8fcbe0';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(7, 0);
  ctx.lineTo(0, 11);
  ctx.lineTo(-7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawReefObjectiveMark(ctx, cam, st, t) {
  const o = st && st.reefObj;
  if (!o || o.done || o.skipped || !o.garden) return;
  const O = REEF_GOLD.objective;
  drawObjectiveRing(ctx, cam, o.garden.x, o.garden.y, O.markerR, ART.amber, t, o.hold, O.hold);
}


function drawIceBursts(ctx, cam, st) {
  for (const b of st.bursts || []) {
    const x = b.x - cam.x, y = b.y - cam.y;
    if (!inView(cam, x, y, b.r)) continue;
    const k = Math.max(0, b.t / b.max);
    ctx.save();
    ctx.globalAlpha = 0.55 * k;
    ctx.strokeStyle = '#eafcff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, b.r * (0.35 + 0.65 * (1 - k)), 0, TWO_PI);
    ctx.stroke();
    ctx.globalAlpha = 0.4 * k;
    for (let i = 0; i < 10; i++) {
      const a = i * 0.63 + (b.x % 1);
      const rr = b.r * (0.3 + 0.7 * (1 - k));
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * rr * 0.55, y + Math.sin(a) * rr * 0.55);
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      ctx.stroke();
    }
    ctx.restore();
  }
}


function drawSpores(ctx, cam, st, t) {
  for (const sp of st.spores || []) {
    const x = sp.x - cam.x, y = sp.y - cam.y;
    if (!inView(cam, x, y, sp.r)) continue;
    const q = Math.max(0, sp.t / sp.max);
    const g = ctx.createRadialGradient(x, y, sp.r * 0.2, x, y, sp.r);
    g.addColorStop(0, `rgba(255,188,170,${(0.18 * q).toFixed(3)})`);
    g.addColorStop(0.7, `rgba(214,150,160,${(0.10 * q).toFixed(3)})`);
    g.addColorStop(1, 'rgba(180,120,130,0)');
    ctx.save();
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, sp.r, 0, TWO_PI);
    ctx.fill();
    ctx.globalAlpha = 0.28 * q;
    ctx.strokeStyle = '#ffd0c0';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) {
      const a = t * 0.6 + i * 1.26;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * sp.r * 0.45, y + Math.sin(a) * sp.r * 0.34, 2 + 1.5 * Math.sin(t * 3 + i), 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();
  }
}


function drawDebris(ctx, cam, st, t) {
  for (const d of st.debris || []) {
    const r = d.rock;
    const x = r.x - cam.x, y = r.y - cam.y;
    if (!inView(cam, x, y, r.r * 2)) continue;
    const k = Math.max(0, Math.min(1, d.t / TRENCH_GOLD.fall.debrisLife));
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = '#1C2A2C';
    ctx.strokeStyle = 'rgba(240,230,210,0.38)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(x, y, r.r * 1.05, r.r * 0.82, 0.4, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 0.35 * k;
    ctx.strokeStyle = WARN.danger;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, r.r * (1.2 + 0.4 * (1 - k)), 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }
}


function updateGraveyard(game, map, st, dt) {
  const fx = map.fx;
  const wrecks = fx.wrecks || [];
  
  if (st.graveMoves.length) {
    for (let i = st.graveMoves.length - 1; i >= 0; i--) {
      const m = st.graveMoves[i];
      m.t += dt;
      const k = Math.min(1, m.t / m.dur);
      const e = 1 - (1 - k) * (1 - k);
      m.L.x = m.x0 + (m.tx - m.x0) * e;
      m.L.y = m.y0 + (m.ty - m.y0) * e;
      if (k >= 1) st.graveMoves.splice(i, 1);
    }
  }
  
  for (const p of game.players || []) {
    const bullets = p && p.cannon && p.cannon.bullets;
    if (!bullets || !bullets.length) continue;
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      let blocked = false;
      for (const L of wrecks) {
        const r = (L.r || 58) * 0.92;
        if (Math.hypot(b.x - L.x, b.y - L.y) < r) { blocked = true; break; }
      }
      if (blocked) bullets.splice(i, 1);
    }
  }
  
  const fishes = game.fishSchool && game.fishSchool.fishes;
  if (fishes) {
    for (const f of fishes) {
      if (f.dead) continue;
      for (const L of wrecks) {
        const r = (L.r || 58) * 0.95 + (f.radius || 10);
        const dx = f.x - L.x, dy = f.y - L.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r && d2 > 0.01) {
          const d = Math.sqrt(d2);
          f.x = L.x + (dx / d) * r;
          f.y = L.y + (dy / d) * r;
        }
      }
    }
  }
  
  const G = GRAVEYARD_GOLD.salvage;
  const GOOD = ['powder', 'ghost', 'vortex', 'horn', 'cloak', 'repair'];
  updateGraveObjective(game, map, st, dt);
  for (const L of wrecks) {
    if (L.salvageCd > 0) L.salvageCd = Math.max(0, L.salvageCd - dt);
  }
  for (const p of game.players || []) {
    if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
    const s = p.ship;
    const spd = Math.hypot(s.vx, s.vy);
    for (const L of wrecks) {
      if (L.salvageCd > 0) { L.salvageT = 0; continue; }
      const d = Math.hypot(s.x - L.x, s.y - L.y);
      if (d > (L.r || 58) + 46) { L.salvageT = 0; continue; }
      if (spd > G.moveMax) { L.salvageT = 0; continue; }
      L.salvageT = (L.salvageT || 0) + dt;
      if (L.salvaged >= G.deepAt - 1 && L.salvageT > 0.2 && !L.deepWarned) {
        L.deepWarned = true;
        banner(game, st, 'salvageDeepWarn', '残骸在抖 · 再捞一网会惊动怨气（会咬船）', '#e8b08a');
      }
      
      if (L.salvageT > 0.25 && fishes) {
        for (const f of fishes) {
          if (!f || f.dead || f.scared > 0) continue;
          const fd = Math.hypot(f.x - L.x, f.y - L.y);
          if (fd > G.lureRadius || fd < 1) continue;
          f.x += ((L.x - f.x) / fd) * G.lureSpeed * dt;
          f.y += ((L.y - f.y) / fd) * G.lureSpeed * dt;
        }
      }
      if (L.salvageT < G.hold) continue;
      L.salvageT = 0;
      L.salvageCd = G.cd;
      L.deepWarned = false;
      L.salvaged = (L.salvaged || 0) + 1;
      const deep = L.salvaged >= G.deepAt;
      const moment = st.graveMomentT > 0;
      const rnd = game.eventRand ? game.eventRand() : Math.random();
      const kind = GOOD[Math.floor(rnd * GOOD.length)];
      game.itemNodes.push({
        x: L.x + Math.cos(st.t) * 20, y: L.y + Math.sin(st.t) * 16,
        kind, taken: false, salvage: true,
      });
      
      if (deep) {
        const kind2 = GOOD[Math.floor((game.eventRand ? game.eventRand() : Math.random()) * GOOD.length)];
        for (let i = 0; i < G.extraItems; i++) {
          game.itemNodes.push({
            x: L.x - Math.cos(st.t) * 22, y: L.y - Math.sin(st.t) * 18,
            kind: kind2, taken: false, salvage: true,
          });
        }
        if (!moment) {
          if (!(s.invincible > 0)) {
            s.hp -= s.maxHp * G.deepDamage;
            s.hurt = 1;
            if (s.hp <= 0) { p.lastCause = 'salvage'; p.lastKind = 'salvage'; }
            game.events && game.events.push({
              type: 'shipHit', x: s.x, y: s.y,
              damage: Math.max(1, Math.round(s.maxHp * G.deepDamage)),
              source: 'salvage', kind: 'salvage', playerId: s.playerId,
            });
          }
          banner(game, st, 'salvageDeep', '捞得太深 · 残骸里的东西咬了你一口', '#d8b08a');
        } else {
          banner(game, st, 'salvageMoment', '沉船翻身 · 打捞双份，怨气没惊醒', '#e8d8a0');
        }
      } else if (moment) {
        const kind2 = GOOD[Math.floor((game.eventRand ? game.eventRand() : Math.random()) * GOOD.length)];
        game.itemNodes.push({ x: L.x + 26, y: L.y - 20, kind: kind2, taken: false, salvage: true });
        banner(game, st, 'salvageMoment', '沉船翻身 · 打捞双份', '#e8d8a0');
      } else {
        banner(game, st, 'salvage', '打捞成功 · 残骸里翻出补给', '#e8d8a0');
      }
      if (!st.graveObj || !st.graveObj.done) completeGraveObjective(game, st, L, p);
      if (game._pickupFx && game._pickupFx.length < 14) {
        game._pickupFx.push({ x: L.x, y: L.y, kind, t: 0.55, max: 0.55 });
      }
    }
  }
  
  // 洋流带浮货：顺流慢漂可捡，逆流会错过
  st.graveDriftT -= dt;
  const lanes = map.currents || [];
  const drift = st.graveDrift || (st.graveDrift = []);
  for (let i = drift.length - 1; i >= 0; i--) {
    const d = drift[i];
    if (d.node.taken) { drift.splice(i, 1); continue; }
    d.t += dt / d.dur;
    if (d.t >= 1) {
      const j = (game.itemNodes || []).indexOf(d.node);
      if (j >= 0) game.itemNodes.splice(j, 1);
      drift.splice(i, 1);
      continue;
    }
    const x = d.ax + (d.bx - d.ax) * d.t + d.px * Math.sin(d.t * 5 + d.ph);
    const y = d.ay + (d.by - d.ay) * d.t + d.py * Math.sin(d.t * 5 + d.ph);
    d.node.x = x; d.node.y = y;
  }
  if (st.graveDriftT <= 0 && lanes.length && drift.length < G.driftMax && !game._llNoItems) {
    st.graveDriftT = G.driftEvery;
    const L = lanes[Math.floor((game.eventRand ? game.eventRand() : Math.random()) * lanes.length)];
    const dx = L.bx - L.ax, dy = L.by - L.ay;
    const len = Math.hypot(dx, dy) || 1;
    const px = -dy / len, py = dx / len;
    const off = ((game.eventRand ? game.eventRand() : Math.random()) - 0.5) * L.width * 0.7;
    const kind = GOOD[Math.floor((game.eventRand ? game.eventRand() : Math.random()) * GOOD.length)];
    const node = {
      x: L.ax + px * off, y: L.ay + py * off, kind, taken: false, salvage: true, drift: true,
    };
    game.itemNodes.push(node);
    drift.push({ node, ax: L.ax + px * off, ay: L.ay + py * off, bx: L.bx + px * off, by: L.by + py * off, t: 0, dur: Math.max(4, len / 95), px: px * 8, py: py * 8, ph: Math.random() * 6 });
    banner(game, st, 'graveDrift', '洋流卷来浮货 · 顺流靠过去捡', '#d8c08a');
  }
}


function updateGraveObjective(game, map, st, dt) {
  if (st.graveObj === undefined) st.graveObj = null;
  if (st.graveObj && (st.graveObj.done || st.graveObj.skipped)) return;
  if (!st.graveObj) {
    const wrecks = (map.fx.wrecks || []).filter((L) => L);
    if (!wrecks.length) { st.graveObj = { done: true, skipped: true }; return; }
    const sp = (map.spawns && map.spawns[0]) || map.center;
    let best = wrecks[0], bd = Infinity;
    for (const L of wrecks) {
      const d = Math.hypot(L.x - sp.x, L.y - sp.y);
      if (d < bd) { bd = d; best = L; }
    }
    st.graveObj = { wreck: best, time: 0, done: false, announced: false, nudged: false };
  }
  const o = st.graveObj;
  o.time += dt;
  if (!o.announced) {
    o.announced = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '先打捞离你最近的那艘残骸｜贴住它慢速拖网（别全速冲过）',
        color: '#e8d8a0', long: true,
      });
    }
  }
  if (!o.nudged && o.time >= GRAVEYARD_GOLD.objective.nudgeAt) {
    o.nudged = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '残骸还在浑水里｜贴住减速拖网，第一网有额外的东西',
        color: '#d8c08a', long: true,
      });
    }
  }
}

function completeGraveObjective(game, st, L, owner) {
  const o = st.graveObj;
  if (!o || o.done) return;
  const O = GRAVEYARD_GOLD.objective;
  o.done = true;
  if (game.hud) game.hud.score += O.score;
  game.eventScore = (game.eventScore || 0) + O.score;
  const sp = owner && !owner.wreck && owner.ship ? owner : nearestPlayerShip(game, L.x, L.y);
  if (sp) sp.ship.hp = Math.min(sp.ship.maxHp, sp.ship.hp + sp.ship.maxHp * O.heal);
  if (!game._llNoItems) {
    for (let i = 0; i < O.items.length; i++) {
      game.itemNodes.push({
        x: L.x + Math.cos(st.t + i) * 30, y: L.y + Math.sin(st.t + i) * 24,
        kind: O.items[i], taken: false, salvage: true,
      });
    }
  }
  game.events && game.events.push({ type: 'item', x: L.x, y: L.y, text: `第一网 · +${O.score}` });
  if (game.hud) {
    game.hud.onEvent({
      type: 'banner',
      text: '第一网出水｜残骸里还有东西，但也开始有动静',
      color: '#e8d8a0', long: true,
    });
  }
}


function updateTrench(game, map, st, dt) {
  const T = map.fx.trench;
  if (!T) return;
  const reversed = st.trenchMomentT > 0;
  for (const s of aliveShips(game)) {
    const dx = T.x - s.x, dy = T.y - s.y;
    const d = Math.hypot(dx, dy);
    if (d > T.r1 || d < 1) continue;
    const k = Math.pow(1 - d / T.r1, 1.4) * MAP_FX.trench.pull * (reversed ? -1.35 : 1) * dt;
    s.vx += (dx / d) * k;
    s.vy += (dy / d) * k;
  }
  updateTrenchObjective(game, map, st, dt);
  
  const proj = game.fishSchool && game.fishSchool.projectiles;
  if (proj && proj.length && st.debris.length) {
    for (let i = proj.length - 1; i >= 0; i--) {
      const b = proj[i];
      for (const d of st.debris) {
        if (Math.hypot(b.x - d.rock.x, b.y - d.rock.y) < d.rock.r + (b.r || 8)) {
          proj.splice(i, 1);
          break;
        }
      }
    }
  }
  
  st.fallT -= dt;
  if (st.fallT <= 0) {
    if (st.trenchCalmT > 0) {
      st.fallT = 0.8;
    } else {
      const s = nearestShip(game, T.x, T.y);
      let focus = 0;
      if (s) focus = clamp(1 - Math.hypot(s.x - T.x, s.y - T.y) / T.r1, 0, 1);
      st.fallT = MAP_FX.trench.fallEvery * (1 - 0.45 * focus);
      
      const rnd = game.eventRand || Math.random;
      const a = s ? Math.atan2(s.y - T.y, s.x - T.x) + (rnd() - 0.5) * 0.7 : rnd() * TWO_PI;
      const rr = T.r1 * (0.82 + rnd() * 0.2);
      st.falls.push({
        x: T.x + Math.cos(a) * rr,
        y: T.y + Math.sin(a) * rr * 0.92,
        t: 1.25, max: 1.25, done: false, hit: false,
      });
    }
  }
}


function updateTrenchObjective(game, map, st, dt) {
  const O = TRENCH_GOLD.objective;
  if (st.trenchObj === undefined) st.trenchObj = null;
  if (st.trenchObj && (st.trenchObj.done || st.trenchObj.skipped)) return;
  if (!st.trenchObj) {
    const rim = map.fx.rim || [];
    const T = map.fx.trench;
    if (!rim.length || !T) { st.trenchObj = { done: true, skipped: true }; return; }
    const sp = (map.spawns && map.spawns[0]) || map.center;
    let best = rim[0], bd = Infinity;
    for (const p of rim) {
      const d = Math.hypot(p.x - sp.x, p.y - sp.y);
      if (d < bd) { bd = d; best = p; }
    }
    st.trenchObj = {
      x: best.x, y: best.y, hold: 0, time: 0, done: false, announced: false, nudged: false,
    };
  }
  const o = st.trenchObj;
  o.time += dt;
  if (!o.announced) {
    o.announced = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '去沟缘采一块裂谷晶｜停住别被吸进去；1:30 换气时吸力倒转更好采',
        color: '#9fd8ea', long: true,
      });
    }
  }
  if (!o.nudged && o.time >= O.nudgeAt) {
    o.nudged = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '裂谷晶还在沟缘｜吸力会把你往中心拖，等换气或贴沟缘采',
        color: '#8fcbe0', long: true,
      });
    }
  }
  let s = null, bd = Infinity;
  for (const p of game.players || []) {
    if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
    const d = Math.hypot(p.ship.x - o.x, p.ship.y - o.y);
    if (d < O.radius && d < bd) { bd = d; s = p.ship; }
  }
  if (!s) {
    o.hold = Math.max(0, o.hold - dt * O.holdDecay);
    return;
  }
  o.hold += dt;
  if (o.hold < O.hold) return;
  o.done = true;
  if (game.hud) game.hud.score += O.score;
  game.eventScore = (game.eventScore || 0) + O.score;
  s.hp = Math.min(s.maxHp, s.hp + s.maxHp * O.heal);
  
  const T = map.fx.trench;
  if (T) {
    const dx = o.x - T.x, dy = o.y - T.y;
    const d = Math.hypot(dx, dy) || 1;
    s.vx += (dx / d) * O.escapePush;
    s.vy += (dy / d) * O.escapePush;
  }
  if (!game._llNoItems) {
    for (let i = 0; i < O.items.length; i++) {
      const a = (i / Math.max(1, O.items.length)) * TWO_PI;
      game.itemNodes.push({
        x: o.x + Math.cos(a) * 30, y: o.y + Math.sin(a) * 30,
        kind: O.items[i], taken: false, fromTrench: true,
      });
    }
  }
  game.events && game.events.push({ type: 'item', x: o.x, y: o.y, text: `裂谷晶 · +${O.score}` });
  if (game.hud) {
    game.hud.onEvent({
      type: 'banner',
      text: '裂谷晶到手｜它把你往沟外托了一把',
      color: '#9fd8ea', long: true,
    });
  }
}

function nearestShip(game, x, y) {
  let best = null, bd = Infinity;
  for (const s of aliveShips(game)) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

function nearestPlayerShip(game, x, y) {
  let best = null, bd = Infinity;
  for (const p of game.players || []) {
    if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
    const d = Math.hypot(p.ship.x - x, p.ship.y - y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function strikeFall(game, st, f) {
  const F = TRENCH_GOLD.fall;
  
  for (const s of aliveShips(game)) {
    const dx = s.x - f.x, dy = s.y - f.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < F.shockRadius) {
      s.vx += (dx / d) * F.push * (1 - d / F.shockRadius);
      s.vy += (dy / d) * F.push * (1 - d / F.shockRadius);
    }
    if (d > F.radius) continue;
    if (s.invincible > 0) continue;
    s.hp -= s.maxHp * MAP_FX.trench.fallDamage;
    s.hurt = 1;
    if (s.hp < 1) s.hp = 1;
    game.camera && game.camera.addShake(7);
    game.events && game.events.push({ type: 'shipHit', x: s.x, y: s.y, damage: Math.max(1, Math.round(s.maxHp * MAP_FX.trench.fallDamage)), source: 'rockfall', kind: 'rockfall', playerId: s.playerId });
    banner(game, undefined, 'rockfall', '沟缘落石 · 越靠中心越密（红圈先显形）', '#ff9a7a');
  }
  
  if (st && st.debris.length < 6) {
    const rock = {
      x: clamp(f.x, 80, (game.mapGen ? game.mapGen.map.width : 2400) - 80),
      y: clamp(f.y, 80, (game.mapGen ? game.mapGen.map.height : 2400) - 80),
      r: F.debrisR, kind: 'basalt', moss: 0.2, debris: true,
      sx: 1.05, sy: 0.9, phase: Math.random() * TWO_PI,
      shape: [0.86, 1.02, 0.9, 1.0, 0.88, 1.04],
    };
    if (game.mapGen && game.mapGen.map.rocks) {
      game.mapGen.map.rocks.push(rock);
      st.debris.push({ rock, t: F.debrisLife });
    }
  }
}

function updateMoment(game, map, st, dt, style) {
  const m = momentOf(map.biome || style);
  if (st.reefMomentT > 0) st.reefMomentT = Math.max(0, st.reefMomentT - dt);
  if (st.reefShallowT > 0) st.reefShallowT = Math.max(0, st.reefShallowT - dt);
  if (st.iceMomentT > 0) st.iceMomentT = Math.max(0, st.iceMomentT - dt);
  if (st.villageMomentT > 0) st.villageMomentT = Math.max(0, st.villageMomentT - dt);
  if (st.graveMomentT > 0) st.graveMomentT = Math.max(0, st.graveMomentT - dt);
  if (st.trenchMomentT > 0) st.trenchMomentT = Math.max(0, st.trenchMomentT - dt);
  if (st.trenchCalmT > 0) st.trenchCalmT = Math.max(0, st.trenchCalmT - dt);
  const boost = st.iceMomentT > 0 || st.villageMomentT > 0 || st.reefMomentT > 0;
  map._currentBoost = boost ? 1.25 : 1;
  if (st.momentDone || st.t < m.at) return;
  st.momentDone = true;
  st.moment = m;
  st.momentName = m.name;
  st.momentFiredAt = +st.t.toFixed(2);
  const rnd = game.eventRand || Math.random;
  const ships = aliveShips(game);
  const sp = ships[0] || { x: map.center.x, y: map.center.y };

  if (style === 'lagoon') {
    st.reefMomentT = m.duration;
    st.reefShallowT = m.duration;
    const gardens = (map.fx.gardens || []).filter((g) => g);
    let near = gardens[0] || map.center;
    let bd = Infinity;
    for (const g of gardens) {
      const d = Math.hypot(g.x - sp.x, g.y - sp.y);
      if (d < bd) { bd = d; near = g; }
    }
    if (!game._llNoItems) {
      game.itemNodes.push({ x: near.x + 28, y: near.y + 14, kind: 'repair', taken: false, fromMoment: true });
      game.itemNodes.push({ x: near.x - 28, y: near.y - 12, kind: 'sail', taken: false, fromMoment: true });
    }
    game.camera && game.camera.addShake(6);
  } else if (style === 'strait') {
    st.iceMomentT = m.duration;
    const gates = (map.fx.gates || []).filter((g) => g && !g.sunk);
    for (const g of gates) {
      g.hits = Math.max(g.hits || 0, 2);
      st.cracks.push({ x: g.x, y: g.y, r: g.r * 1.3, t: 1.2, max: 1.2 });
      st.bursts.push({ x: g.x, y: g.y, r: 120, t: 0.6, max: 0.6 });
    }
    const g0 = gates[0];
    if (g0 && !game._llNoItems) game.itemNodes.push({ x: g0.x + 34, y: g0.y, kind: 'repair', taken: false, fromMoment: true });
    game.camera && game.camera.addShake(6);
  } else if (style === 'isles') {
    st.villageMomentT = Math.min(8, m.duration);
    const v = map.fx.village || map.center;
    if (!game._llNoItems) {
      game.itemNodes.push({ x: v.x + 30, y: v.y + 16, kind: 'repair', taken: false, fromMoment: true });
      game.itemNodes.push({ x: v.x - 30, y: v.y - 14, kind: 'powder', taken: false, fromMoment: true });
    }
    game.camera && game.camera.addShake(5);
  } else if (style === 'abyss') {
    st.graveMomentT = Math.min(8, m.duration);
    const wrecks = (map.fx.wrecks || []).filter((L) => L);
    wrecks.sort((a, b) => Math.hypot(a.x - sp.x, a.y - sp.y) - Math.hypot(b.x - sp.x, b.y - sp.y));
    const pick = wrecks.slice(0, 2);
    for (let i = 0; i < pick.length; i++) {
      const L = pick[i];
      const dx = L.x - map.center.x, dy = L.y - map.center.y;
      const rr = Math.hypot(dx, dy) || 1;
      const a = Math.atan2(dy, dx) + (i % 2 ? -1 : 1) * 0.62;
      const nr = clamp(rr, map.innerR * 1.1, map.midR * 0.95);
      const tx = clamp(map.center.x + Math.cos(a) * nr, 140, map.width - 140);
      const ty = clamp(map.center.y + Math.sin(a) * nr * 0.9, 140, map.height - 140);
      st.graveMoves.push({ L, x0: L.x, y0: L.y, tx, ty, t: 0, dur: 1.1 });
      if (!game._llNoItems) game.itemNodes.push({ x: tx + 20, y: ty, kind: 'repair', taken: false, fromMoment: true });
    }
    if (!pick.length && !game._llNoItems) game.itemNodes.push({ x: map.center.x, y: map.center.y, kind: 'repair', taken: false, fromMoment: true });
    game.camera && game.camera.addShake(6);
  } else if (style === 'vortex') {
    st.trenchMomentT = Math.min(5, m.duration);
    st.trenchCalmT = Math.min(1.5, m.duration);
    const rim = map.fx.rim || [];
    let best = rim[0] || map.center;
    let bd = Infinity;
    for (const p of rim) {
      const d = Math.hypot(p.x - sp.x, p.y - sp.y);
      if (d < bd) { bd = d; best = p; }
    }
    if (!game._llNoItems) game.itemNodes.push({ x: best.x, y: best.y, kind: 'repair', taken: false, fromMoment: true });
    game.camera && game.camera.addShake(6);
  }
  if (game.events) {
    game.events.push({ type: 'mapMoment', style, biome: map.biome, id: m.id, name: m.name, rule: m.rule, at: st.momentFiredAt });
  }
  banner(game, st, 'moment_' + style, `${m.name} · ${m.rule}`, m.color);
}

function banner(game, st, key, text, color) {
  if (!game.hud) return;
  const bag = st ? st.banner : (game._biomeBanner = game._biomeBanner || {});
  if (bag[key]) return;
  bag[key] = true;
  game.hud.onEvent({ type: 'banner', text, color });
}



export function renderBiomeWater(ctx, cam, map, st, t, tier) {
  const fx = map && map.fx;
  if (!fx) return;
  const low = tier === 'low';
  ctx.save();
  if (fx.style === 'lagoon') {
    drawLagoonWater(ctx, cam, map, fx, st, t, low);
    drawReefObjectiveMark(ctx, cam, st, t);
    drawSpores(ctx, cam, st, t);
  } else if (fx.style === 'strait') {
    drawIceWater(ctx, cam, map, fx, st, t, low);
    drawIceObjectiveMark(ctx, cam, st, t);
    drawIceBursts(ctx, cam, st);
  } else if (fx.style === 'isles') {
    drawVillageWater(ctx, cam, map, fx, st, t, low);
    drawVillageObjectiveMark(ctx, cam, st, t);
  } else if (fx.style === 'abyss') {
    drawGraveyardWater(ctx, cam, map, fx, st, t, low);
    drawGraveObjectiveMark(ctx, cam, st, t);
  } else if (fx.style === 'vortex') {
    drawTrenchWater(ctx, cam, map, fx, st, t, low);
    drawTrenchObjectiveMark(ctx, cam, st, t);
    drawDebris(ctx, cam, st, t);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function inView(cam, x, y, pad) {
  return x > -pad && x < cam.viewW + pad && y > -pad && y < cam.viewH + pad;
}


function h1(i, k) {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
}


function drawLagoonWater(ctx, cam, map, fx, st, t, low) {
  const cx = map.center.x - cam.x, cy = map.center.y - cam.y;
  const receded = st && st.reefShallowT > 0;
  
  const g = ctx.createRadialGradient(cx, cy, map.innerR * 0.86, cx, cy, map.midR * 1.5);
  
  g.addColorStop(0, 'rgba(30,94,86,0)');
  g.addColorStop(0.44, 'rgba(42,104,96,0.012)');
  g.addColorStop(0.50, 'rgba(74,158,147,0.070)');
  g.addColorStop(0.55, 'rgba(40,96,90,0.024)');
  g.addColorStop(0.60, 'rgba(74,158,147,0.052)');
  g.addColorStop(0.65, 'rgba(32,82,78,0.016)');
  g.addColorStop(1, 'rgba(18,54,56,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cam.viewW, cam.viewH);

  
  for (const s of fx.shallows || []) {
    const x = s.x - cam.x, y = s.y - cam.y;
    if (!inView(cam, x, y, s.rx)) continue;
    const sg = ctx.createRadialGradient(x, y, 4, x, y, Math.max(s.rx, s.ry));
    sg.addColorStop(0, receded ? 'rgba(176,152,100,0.07)' : 'rgba(176,152,100,0.20)');
    sg.addColorStop(0.6, receded ? 'rgba(136,124,84,0.03)' : 'rgba(136,124,84,0.10)');
    sg.addColorStop(1, 'rgba(110,104,72,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(x, y, s.rx, s.ry, s.a || 0, 0, TWO_PI);
    ctx.fill();
    
    ctx.strokeStyle = receded ? 'rgba(255,214,150,0.62)' : artHexA(ART.ink, 0.34);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, s.rx * 0.96, s.ry * 0.92, s.a || 0, 0, TWO_PI);
    ctx.stroke();
    ctx.strokeStyle = artHexA(ART.paperLight, 0.30);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x, y, s.rx * 0.90, s.ry * 0.86, s.a || 0, Math.PI * 1.02, Math.PI * 1.86);
    ctx.stroke();
    
    ctx.strokeStyle = 'rgba(226,212,166,0.22)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.ellipse(x, y, s.rx * (0.42 + i * 0.22), s.ry * (0.4 + i * 0.2), s.a || 0, 0.4, 2.4);
      ctx.stroke();
    }
    
    const bladeN = low ? 16 : 30;
    for (let i = 0; i < bladeN; i++) {
      const a = h1(i, s.x) * TWO_PI;
      const rr = Math.sqrt(h1(i + 9, s.y)) * s.rx * 0.75;
      const bx = x + Math.cos(a) * rr;
      const by = y + Math.sin(a) * rr * 0.72;
      const h = 9 + h1(i + 3, s.x) * 14;
      const sway = Math.sin(t * 1.3 + i) * 3;
      ctx.strokeStyle = i % 3 ? 'rgba(28,82,60,0.55)' : 'rgba(111,175,152,0.5)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + sway * 0.5, by - h * 0.6, bx + sway, by - h);
      ctx.stroke();
    }
  }
  
  const n = low ? 12 : 22;
  for (let i = 0; i < n; i++) {
    const bx = h1(i, 7) * cam.viewW + Math.sin(t * 0.22 + i) * 18;
    const by = h1(i, 13) * cam.viewH + Math.cos(t * 0.19 + i * 1.7) * 14;
    const k = 0.5 + 0.5 * Math.sin(t * 0.9 + i * 2.3);
    ctx.globalAlpha = 0.018 + 0.028 * k;
    ctx.strokeStyle = ART.verdigLight;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(bx, by, 7 + k * 10, 2.6 + k * 3.2, i * 0.7, 0, TWO_PI);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  
  if (map.gapAngle !== undefined) {
    const boosted = st && (st.reefHarvested || st.reefMomentT > 0);
    const a = map.gapAngle;
    const r0 = map.midR * 0.82, r1 = map.midR * 1.42;
    const x0 = cx + Math.cos(a) * r0, y0 = cy + Math.sin(a) * r0;
    const x1 = cx + Math.cos(a) * r1, y1 = cy + Math.sin(a) * r1;
    ctx.save();
    ctx.globalAlpha = boosted ? 0.55 : 0.28;
    ctx.strokeStyle = boosted ? '#ffe0a0' : '#bfeef2';
    ctx.lineWidth = boosted ? 3.2 : 2.0;
    ctx.setLineDash(boosted ? [14, 10] : [8, 14]);
    ctx.lineDashOffset = -t * (boosted ? 70 : 30);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.setLineDash([]);
    const dx = Math.cos(a), dy = Math.sin(a);
    for (let i = 0; i < 3; i++) {
      const f = ((t * (boosted ? 0.32 : 0.18) + i / 3) % 1);
      const px = x0 + (x1 - x0) * f, py = y0 + (y1 - y0) * f;
      const s = boosted ? 14 : 10;
      ctx.globalAlpha = boosted ? 0.75 : 0.4;
      ctx.beginPath();
      ctx.moveTo(px - dx * s - dy * s * 0.55, py - dy * s + dx * s * 0.55);
      ctx.lineTo(px, py);
      ctx.lineTo(px - dx * s + dy * s * 0.55, py - dy * s - dx * s * 0.55);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (st && st.reefMomentT > 0) {
    for (const g of fx.gardens || []) {
      const x = g.x - cam.x, y = g.y - cam.y;
      if (!inView(cam, x, y, 260)) continue;
      const k = 1 - (st.reefMomentT / 9);
      ctx.save();
      ctx.globalAlpha = 0.55 * (1 - k * 0.5);
      ctx.strokeStyle = '#ffd0b0';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, g.r * (0.7 + k * 0.8), 0, TWO_PI); ctx.stroke();
      ctx.restore();
    }
  }
}


function drawIceWater(ctx, cam, map, fx, st, t, low) {
  
  const vg = ctx.createLinearGradient(0, 0, 0, cam.viewH);
  vg.addColorStop(0, 'rgba(3,20,32,0.20)');
  vg.addColorStop(0.55, 'rgba(4,24,38,0.10)');
  vg.addColorStop(1, 'rgba(2,16,28,0.22)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, cam.viewW, cam.viewH);

  
  for (const rock of map.rocks) {
    if (rock.kind !== 'ice') continue;
    const x = rock.x - cam.x + rock.r * 0.18;
    const y = rock.y - cam.y + rock.r * 0.24;
    if (!inView(cam, x, y, rock.r * 2)) continue;
    ctx.fillStyle = 'rgba(1,10,18,0.30)';
    ctx.beginPath();
    ctx.ellipse(x, y, rock.r * 1.16 * (rock.sx || 1), rock.r * 0.96 * (rock.sy || 1), 0, 0, TWO_PI);
    ctx.fill();
  }

  
  for (const s of fx.sheets || []) {
    const x = s.x - cam.x, y = s.y - cam.y;
    if (!inView(cam, x, y, Math.max(s.rx, s.ry) * 1.4)) continue;
    jaggedPath(ctx, x, y, s.rx, s.ry, s.a || 0, s.jag || 0.18, s.phase || 0);
    
    ctx.fillStyle = '#3A6572';
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.save();
    jaggedPath(ctx, x, y, s.rx, s.ry, s.a || 0, s.jag || 0.18, s.phase || 0);
    ctx.clip();
    ctx.fillStyle = 'rgba(184,214,216,0.34)';
    ctx.beginPath();
    ctx.ellipse(x - s.rx * 0.16, y - s.ry * 0.18, s.rx * 0.72, s.ry * 0.62,
      (s.a || 0) - 0.18, 0, TWO_PI);
    ctx.fill();
    
    for (let i = 0; i < 3; i++) {
      const px = x + (h1(i, s.x) - 0.5) * s.rx;
      const py = y + (h1(i + 4, s.y) - 0.5) * s.ry;
      ctx.strokeStyle = i % 2 ? 'rgba(10,32,40,0.72)' : 'rgba(240,230,210,0.58)';
      ctx.lineWidth = i % 2 ? 1.8 : 1.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (h1(i + 1, s.x) - 0.5) * s.rx * 0.9, py + (h1(i + 2, s.y) - 0.5) * s.ry * 0.9);
      ctx.stroke();
    }
    ctx.restore();
    
    ctx.globalAlpha = 0.16 + 0.05 * Math.sin(t * 0.7 + (s.phase || 0));
    ctx.strokeStyle = ART.paperLight;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - s.rx * 0.62, y + s.ry * 0.24);
    ctx.lineTo(x + s.rx * 0.42, y - s.ry * 0.34);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  
  for (const c of st.cracks || []) {
    const x = c.x - cam.x, y = c.y - cam.y;
    if (!inView(cam, x, y, c.r * 2)) continue;
    const k = c.t / c.max;
    ctx.globalAlpha = 0.55 * k;
    ctx.strokeStyle = '#eafcff';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + (c.x % 1);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * c.r * (0.5 + 0.5 * (1 - k)), y + Math.sin(a) * c.r * 0.8 * (0.5 + 0.5 * (1 - k)));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}


function drawVillageWater(ctx, cam, map, fx, st, t, low) {
  const v = fx.village;
  if (!v) return;
  const x = v.x - cam.x, y = v.y - cam.y;
  if (inView(cam, x, y, v.r * 2.2)) {
    const g = ctx.createRadialGradient(x, y, 20, x, y, v.r * 2.1);
    g.addColorStop(0, 'rgba(180,146,78,0.16)');
    g.addColorStop(0.5, 'rgba(140,124,80,0.09)');
    g.addColorStop(1, 'rgba(60,110,96,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, v.r * 2.1, v.r * 1.5, 0, 0, TWO_PI);
    ctx.fill();
    
    ctx.strokeStyle = artHexA(ART.ink, 0.28);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(x, y, v.r * 1.82, v.r * 1.28, 0, 0, TWO_PI);
    ctx.stroke();
    ctx.strokeStyle = artHexA(ART.amberLight, 0.30);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x, y, v.r * 1.72, v.r * 1.2, 0, Math.PI * 1.02, Math.PI * 1.84);
    ctx.stroke();
    
    for (const L of fx.huts || []) {
      if (!inView(cam, L.x - cam.x, L.y - cam.y, 220)) continue;
      const hx = L.x - cam.x, hy = L.y - cam.y;
      const s = L.scale || 1;
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = '#3a2a1a';
      ctx.beginPath();
      ctx.ellipse(hx + 6 * s, hy + 26 * s, 24 * s, 9 * s, 0, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  
  const receded = st && st.villageMomentT > 0;
  for (const sh of fx.shoals || []) {
    const sx = sh.x - cam.x, sy = sh.y - cam.y;
    const r = sh.r || 70;
    if (!inView(cam, sx, sy, r * 1.4)) continue;
    ctx.strokeStyle = receded ? 'rgba(255,214,150,0.55)' : 'rgba(217,164,65,0.20)';
    ctx.lineWidth = receded ? 2 : 1.3;
    if (receded) ctx.setLineDash([7, 7]);
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.14 + i * 0.5 + (sh.phase || 0) * 0.1) % 1;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * (0.35 + k * 0.55), r * (0.24 + k * 0.4), 0, 0, TWO_PI);
      ctx.stroke();
    }
    if (receded) ctx.setLineDash([]);
  }
  
  for (const L of fx.huts || []) {
    if (!(L.burning > 0)) continue;
    const hx = L.x - cam.x, hy = L.y - cam.y;
    if (!inView(cam, hx, hy, 180)) continue;
    const R = ISLES_GOLD.fire.hutHurtRadius;
    const pulse = 0.5 + 0.5 * Math.sin(t * 7 + (L.x || 0) * 0.01);
    ctx.save();
    ctx.globalAlpha = 0.14 + 0.08 * pulse;
    ctx.fillStyle = WARN.danger;
    ctx.beginPath(); ctx.arc(hx, hy, R, 0, TWO_PI); ctx.fill();
    ctx.globalAlpha = 0.62 + 0.25 * pulse;
    ctx.strokeStyle = WARN.danger;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -t * 26;
    ctx.beginPath(); ctx.arc(hx, hy, R, 0, TWO_PI); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}


function drawGraveyardWater(ctx, cam, map, fx, st, t, low) {
  
  ctx.fillStyle = 'rgba(18,44,36,0.15)';
  ctx.fillRect(0, 0, cam.viewW, cam.viewH);
  
  const n = low ? 4 : 7;
  for (let i = 0; i < n; i++) {
    const px = (h1(i, 21) * 1.3 - 0.15) * cam.viewW + Math.sin(t * 0.06 + i) * 90;
    const py = (h1(i, 33) * 1.3 - 0.15) * cam.viewH + Math.cos(t * 0.05 + i * 1.6) * 55;
    const rr = 150 + h1(i, 5) * 190;
    const g = ctx.createRadialGradient(px, py, rr * 0.25, px, py, rr);
    g.addColorStop(0, 'rgba(38,70,52,0.17)');
    g.addColorStop(0.7, 'rgba(28,56,44,0.08)');
    g.addColorStop(1, 'rgba(20,40,34,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, rr, rr * 0.66, i * 0.6, 0, TWO_PI);
    ctx.fill();
  }
  
  for (const L of fx.wrecks || []) {
    const x = L.x - cam.x, y = L.y - cam.y;
    if (!inView(cam, x, y, 260)) continue;
    const rr = (L.r || 58) * 1.5;
    const g = ctx.createRadialGradient(x, y, rr * 0.2, x, y, rr);
    g.addColorStop(0, 'rgba(6,18,16,0.34)');
    g.addColorStop(0.55, 'rgba(18,40,34,0.18)');
    g.addColorStop(1, 'rgba(12,28,24,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rr, rr * 0.62, L.a || 0, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,150,120,0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, rr * 0.7, rr * 0.42, (L.a || 0) + 0.3, 0.3, 2.7);
    ctx.stroke();
    if ((L.salvageT || 0) > 0) {
      const G = GRAVEYARD_GOLD.salvage;
      const p = Math.min(1, (L.salvageT || 0) / G.hold);
      const deepNext = (L.salvaged || 0) >= G.deepAt - 1;
      ctx.save();
      ctx.strokeStyle = deepNext ? WARN.danger : '#ffe0a0';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(x, y, (L.r || 58) + 16, -Math.PI / 2, -Math.PI / 2 + TWO_PI * p);
      ctx.stroke();
      if (deepNext) {
        ctx.globalAlpha = 0.45 + 0.25 * Math.sin(t * 8);
        ctx.setLineDash([8, 6]);
        ctx.beginPath(); ctx.arc(x, y, (L.r || 58) + 28, 0, TWO_PI); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
  }
  for (const d of (st && st.graveDrift) || []) {
    if (!d.node || d.node.taken) continue;
    const x = d.node.x - cam.x, y = d.node.y - cam.y;
    if (!inView(cam, x, y, 60)) continue;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#e8d8a0';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, 16 + 3 * Math.sin(t * 4 + (d.ph || 0)), 0, TWO_PI); ctx.stroke();
    ctx.restore();
  }
  
  const m = low ? 6 : 12;
  for (let i = 0; i < m; i++) {
    const px = (h1(i, 41) * cam.viewW + t * (8 + i % 3 * 4)) % (cam.viewW + 80) - 40;
    const py = h1(i, 51) * cam.viewH;
    ctx.globalAlpha = 0.30;
    ctx.strokeStyle = i % 2 ? '#6b5a3a' : '#3e5a48';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + 10 + (i % 4) * 3, py + 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}


function drawTrenchWater(ctx, cam, map, fx, st, t, low) {
  const T = fx.trench;
  if (!T) return;
  const x = T.x - cam.x, y = T.y - cam.y;
  const reversed = st && st.trenchMomentT > 0;
  
  const r0 = T.r0 * 0.8, r1 = T.r1;
  for (let i = 0; i < (low ? 6 : 10); i++) {
    const a0 = (reversed ? -t * 0.16 : t * 0.16) + i * 0.62;
    const rr = r0 + (r1 - r0) * ((i % 5) / 5);
    ctx.globalAlpha = 0.10 + 0.03 * Math.sin(t + i);
    ctx.strokeStyle = reversed ? '#ffd08a' : (i % 3 === 0 ? ART.amber : '#3E7C78');
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, rr, a0, a0 + 0.9);
    ctx.stroke();
  }
  
  ctx.save();
  ctx.globalAlpha = reversed ? 0.55 : 0.34;
  ctx.strokeStyle = reversed ? '#ffd08a' : '#8fd0d8';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([12, 9]);
  ctx.lineDashOffset = (reversed ? 1 : -1) * t * 28;
  ctx.beginPath(); ctx.arc(x, y, r1, 0, TWO_PI); ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TWO_PI + t * (reversed ? -0.2 : 0.2);
    const ri = reversed ? r1 * 0.72 : r1 * 0.94;
    const ro = reversed ? r1 * 0.96 : r1 * 0.7;
    const ax = x + Math.cos(a) * ri, ay = y + Math.sin(a) * ri;
    const bx = x + Math.cos(a) * ro, by = y + Math.sin(a) * ro;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    const dx = bx - ax, dy = by - ay, dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl, uy = dy / dl;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - ux * 10 - uy * 5, by - uy * 10 + ux * 5);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - ux * 10 + uy * 5, by - uy * 10 - ux * 5);
    ctx.stroke();
  }
  ctx.restore();
  
  for (const p of fx.rim || []) {
    const px = p.x - cam.x, py = p.y - cam.y;
    if (!inView(cam, px, py, 40)) continue;
    const k = 0.5 + 0.5 * Math.sin(t * 1.4 + p.phase);
    ctx.globalAlpha = 0.12 + 0.16 * k;
    ctx.fillStyle = ART.amberLight;
    ctx.beginPath();
    ctx.arc(px, py, 2.2 + k * 1.6, 0, TWO_PI);
    ctx.fill();
  }
  
  for (const f of st.falls || []) {
    const px = f.x - cam.x, py = f.y - cam.y;
    if (!inView(cam, px, py, 160)) continue;
    if (!f.done) {
      const k = 1 - f.t / f.max;
      
      const rr = TRENCH_GOLD.fall.radius;
      dangerDisc(ctx, px, py, rr, rr, {
        t: 10 - f.t, phase: (f.x * 0.013 + f.y * 0.007), lw: 2.4, hatchGap: 10, alpha: 0.68 + 0.32 * k,
      });
      
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = '#02060c';
      ctx.beginPath();
      ctx.ellipse(px, py, 20, 12, 0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    } else {
      const k = Math.max(0, f.impact / 0.5);
      ctx.globalAlpha = 0.6 * k;
      ctx.strokeStyle = ART.amberLight;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, 40 + (1 - k) * 70, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 0.35 * k;
      ctx.fillStyle = '#3a2a20';
      ctx.beginPath();
      ctx.arc(px, py, 26, 0, TWO_PI);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function jaggedPath(ctx, x, y, rx, ry, rot, jag, phase) {
  const n = 18;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TWO_PI;
    const k = 1 + jag * Math.sin(a * 3 + phase) + jag * 0.5 * Math.sin(a * 5 - phase * 1.3);
    const px = Math.cos(a) * rx * k;
    const py = Math.sin(a) * ry * k;
    const rx2 = px * Math.cos(rot) - py * Math.sin(rot);
    const ry2 = px * Math.sin(rot) + py * Math.cos(rot);
    if (i === 0) ctx.moveTo(x + rx2, y + ry2);
    else ctx.lineTo(x + rx2, y + ry2);
  }
  ctx.closePath();
}
