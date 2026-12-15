// 竞技场 2.0：把单机真实武器组件接到 PvpSim。
// 只做“主机权威 + 快照出口”，不依赖渲染；鱼/敌船都是武器可命中的目标。
import { Cannon } from '../cannon.js';
import { Lightning, FrostAura, Ballista, Mine, Beacon, Whalesong } from '../weapons.js';
import { CONFIG } from '../config.js';

const r1 = (v) => Math.round(v * 10) / 10;
const FX_CAP = 24;
const BULLET_CAP = 80;
const BOLT_CAP = 24;

// 把 sim 船包装成武器需要的 shape；hp/dead 都回写权威船
export function makeWeaponShip(sim, ship) {
  const adapter = {
    kind: 'ship',
    playerId: ship.id,
    knockImmune: true,
    radius: ship.radius,
    cdMul: 1,
    rangeMul: 1,
    damageBuff: 0,
    damageAdd: 0,
    statusMods: {},
    get x() { return ship.x; },
    set x(v) { ship.x = v; },
    get y() { return ship.y; },
    set y(v) { ship.y = v; },
    get angle() { return ship.a; },
    set angle(v) { ship.a = v; },
    get vx() { return ship.vx; },
    set vx(v) { ship.vx = v; },
    get vy() { return ship.vy; },
    set vy(v) { ship.vy = v; },
    get hp() { return ship.hp; },
    set hp(v) { ship.hp = Math.max(0, v); },
    get maxHp() { return ship.maxHp; },
    get dead() { return !!ship._weaponDead; },
    set dead(v) { ship._weaponDead = !!v; },
  };
  return adapter;
}

export function createArsenal(sim, ship) {
  const adapter = makeWeaponShip(sim, ship);
  const cannon = new Cannon(adapter);
  const lightning = new Lightning(adapter);
  const frost = new FrostAura(adapter);
  const ballista = new Ballista(adapter);
  const mine = new Mine(adapter);
  const beacon = new Beacon(adapter);
  const whalesong = new Whalesong(adapter);
  const arsenal = {
    adapter,
    cannon,
    lightning,
    frost,
    ballista,
    mine,
    beacon,
    whalesong,
    _bulletSeq: 0,
    _boltSeq: 0,
    _mineSeq: 0,
    _waveSeq: 0,
    applyBuild(build) {
      const b = build || {};
      const w = b.weapons || {};
      const p = b.passives || {};
      cannon.setLevel(Math.max(1, Math.round(w.broadside || 1)));
      lightning.setLevel(Math.max(0, Math.round(w.lightning || 0)));
      frost.setLevel(Math.max(0, Math.round(w.frost || 0)));
      ballista.setLevel(Math.max(0, Math.round(w.ballista || 0)));
      mine.setLevel(Math.max(0, Math.round(w.mine || 0)));
      beacon.setLevel(Math.max(0, Math.round(w.beacon || 0)));
      whalesong.setLevel(Math.max(0, Math.round(w.whalesong || 0)));

      adapter.cdMul = 1;
      adapter.rangeMul = 1;
      adapter.damageBuff = 0;
      adapter.damageAdd = 0;
      adapter.statusMods = {};

      const loader = Math.max(0, Math.round(p.loader || 0));
      if (loader) cannon.intervalMul = Math.max(0.7, 1 - 0.03 * loader);
      else cannon.intervalMul = 1;

      const tide = Math.max(0, Math.round(p.tide || 0));
      frost.dmgMul = 1 + 0.17 * tide;

      const compass = Math.max(0, Math.round(p.compass || 0));
      adapter.statusMods = {
        chainMul: 1 + 0.15 * compass,
        chainExtra: compass >= 3 ? 1 : 0,
      };

      const sail = Math.max(0, Math.round(p.sail || 0));
      ship.speedBonus = 0.06 * sail;

      const draught = Math.max(0, Math.round(p.draught || 0));
      ship.maxHp = (ship.baseMaxHp || ship.maxHp) + 24 * draught;
      ship.hp = Math.min(ship.hp, ship.maxHp);
    },
    update(dt, fish, events) {
      const enemy = sim.ships[1 - ship.id];
      const enemyLive = !sim.coop && sim.phase === 'battle' && enemy && enemy.alive;
      const enemyAdapter = enemyLive && sim.arsenals[enemy.id] ? sim.arsenals[enemy.id].adapter : null;
      const boss = sim.boss;
      const bossLive = !!(boss && !boss.dead && sim.phase === 'battle');
      const start = events.length;

      const cannonTargets = [];
      if (enemyLive) cannonTargets.push({ ship: enemyAdapter, id: enemy.id });
      if (bossLive) cannonTargets.push({ ship: boss, id: -2 });
      cannon.update(dt, fish, events, cannonTargets.length ? cannonTargets : null);
      let targets = enemyLive ? fish.concat(enemyAdapter) : fish;
      if (bossLive) targets = targets.concat(boss);
      lightning.update(dt, fish, events, targets);
      frost.update(dt, targets, events);
      ballista.update(dt, targets, events);
      mine.update(dt, targets, events);
      beacon.update(dt, targets, events);
      whalesong.update(dt, targets, events);

      // 武器事件补上开火者；命中敌船时记录最后来源
      for (let i = start; i < events.length; i++) {
        const e = events[i];
        if (e.by === undefined) e.by = ship.id;
        if (e.type === 'shipHit') enemy._lastHitBy = ship.id;
      }

    },
    snapshot(out) {
      const bulletBase = out.bullets.length;
      const boltBase = out.bolts.length;
      const fxBase = out.fx.length;
      for (const b of cannon.bullets) {
        if (out.bullets.length - bulletBase >= BULLET_CAP) break;
        if (!b.__pvpId) b.__pvpId = `c${ship.id}_${++arsenal._bulletSeq}`;
        out.bullets.push({
          id: b.__pvpId, owner: ship.id, x: r1(b.x), y: r1(b.y),
          vx: r1(b.vx), vy: r1(b.vy),
        });
      }
      for (const b of ballista.bolts) {
        if (out.bolts.length - boltBase >= BOLT_CAP) break;
        if (!b.__pvpId) b.__pvpId = `b${ship.id}_${++arsenal._boltSeq}`;
        out.bolts.push({
          id: b.__pvpId, owner: ship.id, x: r1(b.x), y: r1(b.y),
          vx: r1(b.vx), vy: r1(b.vy),
        });
      }
      for (const b of lightning.bolts) {
        if (out.fx.length - fxBase >= FX_CAP) break;
        out.fx.push({ k: 'bolt', x: r1(b.x1), y: r1(b.y1), x2: r1(b.x2), y2: r1(b.y2), life: r1(b.t) });
      }
      for (const b of cannon.blasts) {
        if (out.fx.length - fxBase >= FX_CAP) break;
        out.fx.push({ k: 'boom', x: r1(b.x), y: r1(b.y), r: r1(b.r || 0), life: r1(b.t) });
      }
      for (const b of cannon.flashes) {
        if (out.fx.length - fxBase >= FX_CAP) break;
        out.fx.push({ k: 'muzzle', x: r1(b.x), y: r1(b.y), a: r1(b.angle || 0), life: r1(b.t) });
      }

      // 水雷/声波/灯塔光束：客机需要看到持续实体
      if (!out.mines) out.mines = [];
      const mineBase = out.mines.length;
      for (const m of mine.mines) {
        if (out.mines.length - mineBase >= 8) break;
        if (!m.__pvpId) m.__pvpId = `m${ship.id}_${++arsenal._mineSeq}`;
        out.mines.push({ id: m.__pvpId, owner: ship.id, x: r1(m.x), y: r1(m.y), r: r1(m.r), armed: m.age >= m.arm, life: r1(m.t) });
      }
      if (!out.waves) out.waves = [];
      const waveBase = out.waves.length;
      for (const wv of whalesong.waves) {
        if (out.waves.length - waveBase >= 6) break;
        if (!wv.__pvpId) wv.__pvpId = `w${ship.id}_${++arsenal._waveSeq}`;
        out.waves.push({ id: wv.__pvpId, owner: ship.id, x: r1(wv.x), y: r1(wv.y), r: r1(wv.r), max: r1(wv.max), delay: r1(wv.delay || 0) });
      }
      if (!out.beams) out.beams = [];
      if (beacon.level > 0) {
        const lv = Math.min(5, beacon.level) - 1;
        const len = (CONFIG.weapons.beacon.length[lv] || 300) * (adapter.rangeMul || 1);
        const half = (CONFIG.weapons.beacon.width[lv] || 30) * 0.5;
        out.beams.push({ owner: ship.id, x: r1(ship.x), y: r1(ship.y), a: r1(beacon.phase), len: r1(len), half: r1(half), pulse: r1(beacon.pulse || 0) });
      }
    },
  };
  arsenal.applyBuild(ship.build);
  return arsenal;
}
