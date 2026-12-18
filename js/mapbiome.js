// 逐图水体结构层 + 独有机制
// 与 seagl（通用水面着色）/ config（数值平衡）分开：这里只处理"这张图长什么样"
// 与"这张图怎么玩"，常量全部就近定义，避免动数值线。
//
// 渲染：renderBiomeWater 在 GL 水面合成之后、实体之前调用，画水面结构
// （环礁浅水带 / 冰板与冰裂 / 渔村暖浅水 / 墓场浑水 / 裂谷吸力纹）。
// 更新：updateBiome 在船与炮弹更新之后调用，跑逐图机制
// （冰漂移+撞碎 / 渔屋点燃+补给 / 残骸挡弹+打捞 / 裂谷吸力+落石）。
import { ISLES_GOLD } from './islesgold.js';
import { STRAIT_GOLD, GRAVEYARD_GOLD, TRENCH_GOLD, REEF_GOLD } from './biomegold.js';
import { ART, WARN, hexA as artHexA, dangerDisc } from './artstyle.js';

// 逐图机制常量：刻意不放进 config.js，避免与数值平衡线互相覆盖
const MAP_FX = {
  trench: {
    pull: 360,          // 向心吸力（px/s² 量级，按距离平方衰减）
    fallEvery: 4.6,     // 沟缘落石基础间隔（秒）；越靠中心越短
    fallDamage: 0.06,   // 单次落石伤害（最大船体的比例）
  },
};

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ── 状态 ──────────────────────────────────────────────────────────────
export function createBiomeState(map, tier) {
  const fx = map.fx || {};
  return {
    style: fx.style || map.styleId || 'lagoon',
    tier: tier || 'high',
    t: 0,
    cracks: [],     // 撞冰/破冰裂纹特效
    falls: [],      // 裂谷落石（预警 → 命中）
    fallT: 3.2,
    burnFx: [],     // 渔屋起火余烬
    supplyT: 0,
    hitCd: 0,
    hutHurtT: 0,    // 火舌舔船的飘字间隔
    spreadSaid: false,
    villageObj: null, // 开局渔船目标（仅渔村浅滩）
    // 其余四图的 30 秒小目标 + 地形反馈
    iceObj: null,
    graveObj: null,
    trenchObj: null,
    reefObj: null,
    bursts: [],     // 碎冰爆裂
    spores: [],     // 珊瑚孢子云
    debris: [],     // 裂谷落石堆（有寿命的临时掩体）
    banner: {},
  };
}

// ── 机制更新 ──────────────────────────────────────────────────────────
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

  // 特效寿命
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
  // 落石堆：有寿命的临时掩体，到期从地图礁石里移除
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

// 礁湖：环礁唯一缺口处有单向洋流（洋流本身由 map.currents + Sea.currentAt 生效），
// 这里额外把"通过缺口的船"向外圈推一把，让唯一入口在操作上也能感知。
// 珊瑚不是装饰：挡炮弹/水弹，给鱼群改道；打碎它则喷出孢子，船和鱼一起遭殃。
function updateLagoon(game, map, st, dt) {
  const gap = map.gapAngle;
  if (gap !== undefined) {
    for (const s of aliveShips(game)) {
      const dx = s.x - map.center.x, dy = s.y - map.center.y;
      const d = Math.hypot(dx, dy);
      if (d < map.midR * 0.9 || d > map.midR * 1.35) continue;
      let da = Math.atan2(dy, dx) - gap;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > 0.5) continue;
      const k = (1 - Math.abs(da) / 0.5) * 26 * dt;
      s.vx += (dx / (d || 1)) * k;
      s.vy += (dy / (d || 1)) * k;
    }
  }
  const C = REEF_GOLD.coral;
  const corals = st.corals || (st.corals = (map.landmarks || []).filter((L) => L && L.type === 'coral'));
  for (const L of corals) if (L.sporeCd > 0) L.sporeCd -= dt;
  updateReefObjective(game, map, st, dt);
  if (corals.length) {
    // 炮弹打中珊瑚：弹被吃掉，珊瑚喷孢子（反噬：自己也会被孢子压住）
    for (const p of game.players || []) {
      const bullets = p && p.cannon && p.cannon.bullets;
      if (!bullets || !bullets.length) continue;
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        const L = coralAt(corals, b.x, b.y, C);
        if (!L) continue;
        bullets.splice(i, 1);
        if (!(L.sporeCd > 0)) {
          L.sporeCd = C.sporeCd;
          st.spores.push({ x: L.x, y: L.y, r: C.sporeRadius, t: C.sporeTime, max: C.sporeTime });
          game.camera && game.camera.addShake(2);
        }
      }
    }
    // 鱼的水弹/墨汁被珊瑚吃掉（掩体）
    const proj = game.fishSchool && game.fishSchool.projectiles;
    if (proj && proj.length) {
      for (let i = proj.length - 1; i >= 0; i--) {
        const b = proj[i];
        if (coralAt(corals, b.x, b.y, C)) proj.splice(i, 1);
      }
    }
    // 鱼群绕开珊瑚：近战鱼要绕路，珊瑚因此成为真正的掩体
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
          }
        }
      }
    }
  }
  // 孢子云：鱼被持续灼伤并减速，船被压速；贴在里面会一起掉血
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

// 前 30 秒：在珊瑚花园里采一株活珊瑚，换一份补给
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
        text: '先去珊瑚花园采一株活珊瑚｜停住，别让船蹭碎了它',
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
      text: '活珊瑚采到手｜礁盘里翻出一份补给，缺口洋流也认得了你',
      color: '#ffc0b0', long: true,
    });
  }
}

// 冰裂海峡：浮冰漂移 + 撞冰减速 + 撞碎开新通道
// 碎裂不是纯特效：冰棱会割伤贴得太近的船，也会冻慢并打死周围的鱼。
function updateIce(game, map, st, dt) {
  const fx = map.fx;
  for (const rock of fx.floes || []) {
    if (rock.sunk || !rock.drift) continue;
    const D = rock.drift;
    rock.x = D.bx + Math.sin(st.t * D.spd + D.ph) * D.ampX;
    rock.y = D.by + Math.cos(st.t * D.spd * 0.83 + D.ph) * D.ampY;
  }
  updateIceObjective(game, map, st, dt);
  // 炮弹也能敲碎薄冰：站远了打是开道，站近了打是自找冰棱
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
      // 贴冰：累计撞击（0.55s 内只记一次），薄冰撞够次数后碎裂成可通行碎冰区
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

// 记一次撞击；够次数就碎裂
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

// 冰盖碎裂：开通道（救命） / 冰棱割船（害人） / 冻慢并打死周围的鱼
function shatterIce(game, map, st, rock, cause) {
  if (rock.sunk) return;
  const B = STRAIT_GOLD.shatter;
  rock.sunk = true;
  st.cracks.push({ x: rock.x, y: rock.y, r: rock.r * B.crackRadius, t: 1.5, max: 1.5 });
  st.bursts.push({ x: rock.x, y: rock.y, r: B.radius, t: B.burstTime, max: B.burstTime });
  game.camera && game.camera.addShake(5);
  // 圈内的鱼被冰棱打中并冻慢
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
  // 船：近处被冰棱割伤，圈内被浪推开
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

// 前 30 秒：撞开离出生点最近的封口冰盖，换一条新水道与一箱补给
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

// 渔村浅滩：浅水拖慢 + 开局救渔船 + 火势蔓延/烧鱼/烧船 + 村口补给
function updateVillage(game, map, st, dt) {
  const fx = map.fx;
  const F = ISLES_GOLD.fire;
  // 浅滩减速（沙洲 r 内）
  for (const s of aliveShips(game)) {
    for (const sh of fx.shoals || []) {
      if (Math.hypot(s.x - sh.x, s.y - sh.y) > (sh.r || 70)) continue;
      const k = Math.exp(-1.7 * dt);
      s.vx *= k;
      s.vy *= k;
    }
  }
  // 开局目标：先把湾口那条渔船拖回湾里（救人也是救己）
  updateVillageObjective(game, map, st, dt);
  // 炮弹点燃渔屋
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
  // 燃烧结算：烧完掉补给；烧到一半引燃邻屋；火舌同时烧鱼、烧船
  const burning = [];
  for (const L of fx.huts || []) {
    if (!(L.burning > 0)) continue;
    L.burning -= dt;
    L.burnAge = (L.burnAge || 0) + dt;
    burning.push(L);
    // 火借风势：烧到一半，点着最近的一间还没烧的屋子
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
  // 火光：把怕火的鱼群引成一圈，圈内的鱼被烤死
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
        // 怕火：往火圈外躲，却又被火光牵着，最后挤在火边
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
  // 火舌舔船：贴着烧着的渔屋会被迫挪开（也给出可读的受击回执）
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
  // 村口补给：村中心附近没有补给节点时，每 22s 补一个修理包（持续供给点）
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

// 点着一间渔屋：炮弹、蔓延、BOSS 暴怒都走这里，保证燃烧表现一致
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

// 开局小目标：把离出生点最近的那条渔船拖回湾里。
// 完成给分、给两件补给、补一点船体；水面用一圈呼吸的金线标出来。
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
        text: '先救下湾口那条渔船｜靠过去，把它拖回湾里',
        color: '#ffd98e', long: true,
      });
    }
  }
  if (!obj.nudged && obj.time >= O.nudgeAt) {
    obj.nudged = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '湾口的渔船还在漂｜再不去，火就烧到它了',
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
  // 完成：渔船归湾，烧剩的补给归你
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

// 渔船目标的水面标记：一圈呼吸的金线 + 拖拽进度弧，不占 HUD
function drawVillageObjectiveMark(ctx, cam, st, t) {
  const o = st && st.villageObj;
  if (!o || o.done || o.skipped || !o.boat) return;
  const O = ISLES_GOLD.objective;
  const x = o.boat.x - cam.x, y = o.boat.y - cam.y;
  if (!inView(cam, x, y, 180)) return;
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
  ctx.save();
  // P20-08：目标点走「灯金实线双环 + 4 向菱形刻线」，不用移动虚线（让位给敌方危险区编码）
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
  // 已经贴住时，画一段进度弧（拖船读条）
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

// 通用目标圈：一圈呼吸虚线 + 可选的读条弧（hold/holdNeed）
function drawObjectiveRing(ctx, cam, x, y, markerR, color, t, hold, holdNeed) {
  const sx = x - cam.x, sy = y - cam.y;
  if (!inView(cam, sx, sy, 200)) return;
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
  ctx.save();
  // 目标圈统一灯金实线双环 + 菱形刻线（与敌方红虚线+斜纹彻底分区）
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
  // 晶石本体：一枚缓慢旋转的冷光菱形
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

// 碎冰爆裂：一圈向外炸开的白裂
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

// 珊瑚孢子：低透明度的粉白雾团，边界清楚，读得出"这里不能久留"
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

// 落石堆：碎石轮廓 + 剩余寿命的余震光，读成"临时掩体，会消失"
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

// 沉船墓场：残骸挡炮弹 + 鱼群绕行 + 贴船打捞得道具
function updateGraveyard(game, map, st, dt) {
  const fx = map.fx;
  const wrecks = fx.wrecks || [];
  // 残骸挡弹：炮弹进入残骸范围即被吞掉（海战掩体）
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
  // 鱼群绕行残骸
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
  // 打捞：贴着残骸低速停留；收益是道具，风险是停船时鱼群会被残骸里的动静引来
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
      if (L.salvageCd > 0) continue;
      const d = Math.hypot(s.x - L.x, s.y - L.y);
      if (d > (L.r || 58) + 46) { L.salvageT = 0; continue; }
      if (spd > 65) { L.salvageT = 0; continue; }
      L.salvageT = (L.salvageT || 0) + dt;
      // 打捞时残骸里的动静把附近的鱼往这边引（停船越久，围过来的越多）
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
      L.salvaged = (L.salvaged || 0) + 1;
      const deep = L.salvaged >= G.deepAt;
      const rnd = game.eventRand ? game.eventRand() : Math.random();
      const kind = GOOD[Math.floor(rnd * GOOD.length)];
      game.itemNodes.push({
        x: L.x + Math.cos(st.t) * 20, y: L.y + Math.sin(st.t) * 16,
        kind, taken: false, salvage: true,
      });
      // 同一残骸第二次起：翻得更深，也多拿一件，但会吃一口"怨气"
      if (deep) {
        const kind2 = GOOD[Math.floor((game.eventRand ? game.eventRand() : Math.random()) * GOOD.length)];
        for (let i = 0; i < G.extraItems; i++) {
          game.itemNodes.push({
            x: L.x - Math.cos(st.t) * 22, y: L.y - Math.sin(st.t) * 18,
            kind: kind2, taken: false, salvage: true,
          });
        }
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
        banner(game, st, 'salvage', '打捞成功 · 残骸里翻出补给', '#e8d8a0');
      }
      if (!st.graveObj || !st.graveObj.done) completeGraveObjective(game, st, L, p);
      if (game._pickupFx && game._pickupFx.length < 14) {
        game._pickupFx.push({ x: L.x, y: L.y, kind, t: 0.55, max: 0.55 });
      }
    }
  }
}

// 前 30 秒：打捞起离出生点最近的那艘残骸，第一网额外给一份补给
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
        text: '先打捞离你最近的那艘残骸｜贴住它，停船别动',
        color: '#e8d8a0', long: true,
      });
    }
  }
  if (!o.nudged && o.time >= GRAVEYARD_GOLD.objective.nudgeAt) {
    o.nudged = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '残骸还在浑水里｜停船打捞，第一网有额外的东西',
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

// 深渊裂谷：持续吸力（越靠中心越强）+ 沟缘落石 + 中心更好掉落
function updateTrench(game, map, st, dt) {
  const T = map.fx.trench;
  if (!T) return;
  for (const s of aliveShips(game)) {
    const dx = T.x - s.x, dy = T.y - s.y;
    const d = Math.hypot(dx, dy);
    if (d > T.r1 || d < 1) continue;
    const k = Math.pow(1 - d / T.r1, 1.4) * MAP_FX.trench.pull * dt;
    s.vx += (dx / d) * k;
    s.vy += (dy / d) * k;
  }
  updateTrenchObjective(game, map, st, dt);
  // 碎石堆挡鱼的水弹/墨汁：落石砸出的掩体不只是好看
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
  // 落石：越靠中心间隔越短；以最近玩家为锚在沟缘附近落
  st.fallT -= dt;
  if (st.fallT <= 0) {
    const s = nearestShip(game, T.x, T.y);
    let focus = 0;
    if (s) focus = clamp(1 - Math.hypot(s.x - T.x, s.y - T.y) / T.r1, 0, 1);
    st.fallT = MAP_FX.trench.fallEvery * (1 - 0.45 * focus);
    // 落石走局内种子随机流：Math.random() 会让同种子/同操作跨批漂移（非视觉逻辑）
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

// 前 30 秒：在沟缘采一块裂谷晶；吸力与落石会把这段路变成一次真正的走位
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
        text: '去沟缘采一块裂谷晶｜停住别被吸进去，采到能借它上浮',
        color: '#9fd8ea', long: true,
      });
    }
  }
  if (!o.nudged && o.time >= O.nudgeAt) {
    o.nudged = true;
    if (game.hud) {
      game.hud.onEvent({
        type: 'banner',
        text: '裂谷晶还在沟缘｜吸力会把你往中心拖，算好航线',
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
  // 晶石的浮力把船往沟外弹一把：这是"完成小目标"最直接的回报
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
  // 冲击波先把船往外推，再判定落点伤害：落石因此改变走位，而不只是扣血
  for (const s of aliveShips(game)) {
    const dx = s.x - f.x, dy = s.y - f.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < F.shockRadius) {
      s.vx += (dx / d) * F.push * (1 - d / F.shockRadius);
      s.vy += (dy / d) * F.push * (1 - d / F.shockRadius);
    }
    if (d > 96) continue;
    if (s.invincible > 0) continue;
    s.hp -= s.maxHp * MAP_FX.trench.fallDamage;
    s.hurt = 1;
    if (s.hp < 1) s.hp = 1;
    game.camera && game.camera.addShake(7);
    game.events && game.events.push({ type: 'hit', x: s.x, y: s.y, dmg: 1, playerId: 0 });
    banner(game, undefined, 'rockfall', '沟缘落石 · 越靠中心越密', '#ff9a7a');
  }
  // 砸出一块有寿命的碎石堆：暂时挡船、挡水弹，给沟缘多一个可用的凹位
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

function banner(game, st, key, text, color) {
  if (!game.hud) return;
  const bag = st ? st.banner : (game._biomeBanner = game._biomeBanner || {});
  if (bag[key]) return;
  bag[key] = true;
  game.hud.onEvent({ type: 'banner', text, color });
}

// ── 水面结构绘制 ──────────────────────────────────────────────────────
// 在 GL 水面之后、实体之前调用；camera 缩放在外部已处理，这里用屏幕坐标。
export function renderBiomeWater(ctx, cam, map, st, t, tier) {
  const fx = map && map.fx;
  if (!fx) return;
  const low = tier === 'low';
  ctx.save();
  if (fx.style === 'lagoon') {
    drawLagoonWater(ctx, cam, map, fx, t, low);
    drawReefObjectiveMark(ctx, cam, st, t);
    drawSpores(ctx, cam, st, t);
  } else if (fx.style === 'strait') {
    drawIceWater(ctx, cam, map, fx, st, t, low);
    drawIceObjectiveMark(ctx, cam, st, t);
    drawIceBursts(ctx, cam, st);
  } else if (fx.style === 'isles') {
    drawVillageWater(ctx, cam, map, fx, t, low);
    drawVillageObjectiveMark(ctx, cam, st, t);
  } else if (fx.style === 'abyss') {
    drawGraveyardWater(ctx, cam, map, fx, t, low);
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

// 恒定哈希：同一张图的光斑/藻带位置稳定，不逐帧跳
function h1(i, k) {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

// 礁湖：环礁青绿浅水带 + 透底沙斑 + 海草 + 水面光斑
function drawLagoonWater(ctx, cam, map, fx, t, low) {
  const cx = map.center.x - cam.x, cy = map.center.y - cam.y;
  // 环带浅水：一圈明显更亮更青的通透水
  const g = ctx.createRadialGradient(cx, cy, map.innerR * 0.86, cx, cy, map.midR * 1.5);
  // 只留两道很窄的环带：避免整屏出现一块"无层次的大渐变"（塑料感主因）
  g.addColorStop(0, 'rgba(30,94,86,0)');
  g.addColorStop(0.44, 'rgba(42,104,96,0.012)');
  g.addColorStop(0.50, 'rgba(74,158,147,0.070)');
  g.addColorStop(0.55, 'rgba(40,96,90,0.024)');
  g.addColorStop(0.60, 'rgba(74,158,147,0.052)');
  g.addColorStop(0.65, 'rgba(32,82,78,0.016)');
  g.addColorStop(1, 'rgba(18,54,56,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cam.viewW, cam.viewH);

  // 透底沙斑：花园位置先铺一层暖沙，让"能看见底"成立
  for (const s of fx.shallows || []) {
    const x = s.x - cam.x, y = s.y - cam.y;
    if (!inView(cam, x, y, s.rx)) continue;
    const sg = ctx.createRadialGradient(x, y, 4, x, y, Math.max(s.rx, s.ry));
    sg.addColorStop(0, 'rgba(176,152,100,0.20)');
    sg.addColorStop(0.6, 'rgba(136,124,84,0.10)');
    sg.addColorStop(1, 'rgba(110,104,72,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(x, y, s.rx, s.ry, s.a || 0, 0, TWO_PI);
    ctx.fill();
    // 绘本墨线：浅滩外缘一圈暗墨 + 左上纸色受光弧，把"透底沙洲"从水面里勾出来
    ctx.strokeStyle = artHexA(ART.ink, 0.34);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, s.rx * 0.96, s.ry * 0.92, s.a || 0, 0, TWO_PI);
    ctx.stroke();
    ctx.strokeStyle = artHexA(ART.paperLight, 0.30);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x, y, s.rx * 0.90, s.ry * 0.86, s.a || 0, Math.PI * 1.02, Math.PI * 1.86);
    ctx.stroke();
    // 沙纹：两道弧线，读成"水下的沙坡"
    ctx.strokeStyle = 'rgba(226,212,166,0.22)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.ellipse(x, y, s.rx * (0.42 + i * 0.22), s.ry * (0.4 + i * 0.2), s.a || 0, 0.4, 2.4);
      ctx.stroke();
    }
    // 海草：成片的短竖笔触（比 seabed 的细线更粗，正常视距可辨）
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
  // 水面光斑（焦散）：成组的小亮斑缓慢漂移，读成"清澈见底"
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
}

// 冰海：冷白冰板 + 深色水裂 + 浮冰投影 + 霜光反射
function drawIceWater(ctx, cam, map, fx, st, t, low) {
  // 水下暗部：整体压冷，冰板之外是深水
  const vg = ctx.createLinearGradient(0, 0, 0, cam.viewH);
  vg.addColorStop(0, 'rgba(3,20,32,0.20)');
  vg.addColorStop(0.55, 'rgba(4,24,38,0.10)');
  vg.addColorStop(1, 'rgba(2,16,28,0.22)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, cam.viewW, cam.viewH);

  // 浮冰落水投影（画在冰体之前，给厚度）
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

  // 大冰板：冻住的海面，裂开的地方露出深水
  for (const s of fx.sheets || []) {
    const x = s.x - cam.x, y = s.y - cam.y;
    if (!inView(cam, x, y, Math.max(s.rx, s.ry) * 1.4)) continue;
    jaggedPath(ctx, x, y, s.rx, s.ry, s.a || 0, s.jag || 0.18, s.phase || 0);
    // 平涂冰板：两档冰蓝 + 粗墨线（与浮冰/船/鱼同一套轮廓语言）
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
    // 板内冰裂：墨蓝折线 + 纸白折光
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
    // 霜光斜带（受光上缘）
    ctx.globalAlpha = 0.16 + 0.05 * Math.sin(t * 0.7 + (s.phase || 0));
    ctx.strokeStyle = ART.paperLight;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - s.rx * 0.62, y + s.ry * 0.24);
    ctx.lineTo(x + s.rx * 0.42, y - s.ry * 0.34);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 破冰裂纹：撞碎瞬间的放射状白裂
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

// 渔村：暖浅水 + 倒影 + 浅滩波纹
function drawVillageWater(ctx, cam, map, fx, t, low) {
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
    // 浅滩墨线：暖沙外沿一圈暗墨 + 纸色受光弧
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
    // 渔屋/渔船倒影：竖直拉长的暖色暗影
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
  // 浅滩波纹：只画沙洲边缘的两道亮线，强调"这里能搁浅"
  for (const sh of fx.shoals || []) {
    const sx = sh.x - cam.x, sy = sh.y - cam.y;
    const r = sh.r || 70;
    if (!inView(cam, sx, sy, r * 1.4)) continue;
    ctx.strokeStyle = 'rgba(217,164,65,0.20)';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.14 + i * 0.5 + (sh.phase || 0) * 0.1) % 1;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * (0.35 + k * 0.55), r * (0.24 + k * 0.4), 0, 0, TWO_PI);
      ctx.stroke();
    }
  }
}

// 墓场：浑绿低能见度 + 油污 + 漂浮碎屑
function drawGraveyardWater(ctx, cam, map, fx, t, low) {
  // 整体薄雾：压低能见度（保留水面纹理）
  ctx.fillStyle = 'rgba(18,44,36,0.15)';
  ctx.fillRect(0, 0, cam.viewW, cam.viewH);
  // 漂移的浑水团：边界清晰一点，避免又变成整片换色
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
  // 残骸油污：每艘大残骸一圈虹彩暗斑，读成"这里沉过船"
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
  }
  // 漂浮碎屑：短木条/破布，顺浑水缓慢漂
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

// 裂谷：中心吸力纹 + 沟缘冷光 + 落石预警/冲击
function drawTrenchWater(ctx, cam, map, fx, st, t, low) {
  const T = fx.trench;
  if (!T) return;
  const x = T.x - cam.x, y = T.y - cam.y;
  // 向心吸力纹：沿沟缘旋转的弧线，方向指向中心
  const r0 = T.r0 * 0.8, r1 = T.r1;
  for (let i = 0; i < (low ? 6 : 10); i++) {
    const a0 = t * 0.16 + i * 0.62;
    const rr = r0 + (r1 - r0) * ((i % 5) / 5);
    ctx.globalAlpha = 0.10 + 0.03 * Math.sin(t + i);
    ctx.strokeStyle = i % 3 === 0 ? ART.amber : '#3E7C78';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, rr, a0, a0 + 0.9);
    ctx.stroke();
  }
  // 沟缘冷光点：呼吸式明灭，给"沟里在动"的证据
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
  // 落石：预警圈 → 砸落冲击
  for (const f of st.falls || []) {
    const px = f.x - cam.x, py = f.y - cam.y;
    if (!inView(cam, px, py, 160)) continue;
    if (!f.done) {
      const k = 1 - f.t / f.max;
      // 落石预警：敌方危险圈（红虚线 + 斜纹 + 呼吸），和玩家暖色技能区彻底分开
      const rr = 82 * (1.1 - k * 0.3);
      dangerDisc(ctx, px, py, rr, rr, {
        t: 10 - f.t, phase: (f.x * 0.013 + f.y * 0.007), lw: 2.4, hatchGap: 10, alpha: 0.68 + 0.32 * k,
      });
      // 下坠的阴影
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
