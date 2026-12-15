// 竞技场 2.0：4:00 规则、经验/三选一、复活点、真实武器、快照字段
import test from 'node:test';
import assert from 'node:assert/strict';
import { PVP_RULES, phaseAt, stormAt } from '../../js/pvp/rules.js';
import { PvpSim } from '../../js/pvp/sim.js';

function rulesWith(patch = {}) {
  return {
    ...PVP_RULES,
    ...patch,
    arena: { ...PVP_RULES.arena, ...(patch.arena || {}) },
    ship: { ...PVP_RULES.ship, ...(patch.ship || {}) },
    storm: { ...PVP_RULES.storm, ...(patch.storm || {}) },
    fish: { ...PVP_RULES.fish, ...(patch.fish || {}) },
    revive: { ...PVP_RULES.revive, ...(patch.revive || {}) },
    xp: { ...PVP_RULES.xp, ...(patch.xp || {}) },
    spawns: patch.spawns || PVP_RULES.spawns,
  };
}

test('4:00 相位：2:30 进决战，4:00 收圈到 300', () => {
  assert.equal(PVP_RULES.duration, 240);
  assert.equal(phaseAt(149.9, PVP_RULES), 'build');
  assert.equal(phaseAt(150, PVP_RULES), 'battle');
  assert.equal(phaseAt(240, PVP_RULES), 'ended');
  const start = stormAt(150, PVP_RULES, { x: 1600, y: 1200 });
  const end = stormAt(240, PVP_RULES, { x: 1600, y: 1200 });
  assert.ok(start.active && end.active);
  assert.ok(Math.abs(start.r - PVP_RULES.storm.from) < 1);
  assert.ok(Math.abs(end.r - 300) < 1);
});

test('鱼击杀经验 → 升级 → 3 张卡；单卡只能刷新一次', () => {
  const rules = rulesWith({ fish: { count: 0 } });
  const sim = new PvpSim({ seed: 'xp', rules });
  const ship = sim.ships[0];
  sim._gainXp(ship, ship.xpNext);
  assert.equal(ship.lvl, 2);
  assert.equal(ship.pending, 1);
  const choice = ship.choices[0];
  assert.equal(choice.cards.length, 3);
  assert.equal(sim.applyAction(0, { k: 'r', c: choice.id, i: 0 }), true);
  assert.equal(choice.rer[0], true);
  assert.equal(sim.applyAction(0, { k: 'r', c: choice.id, i: 0 }), false);
});

test('选卡真应用：build/武器实例同步，非法卡号被拒', () => {
  const rules = rulesWith({ fish: { count: 0 } });
  const sim = new PvpSim({ seed: 'pick', rules });
  const ship = sim.ships[0];
  sim._gainXp(ship, ship.xpNext);
  const choice = ship.choices[0];
  assert.equal(sim.applyAction(0, { k: 'p', c: choice.id + 999, i: 0 }), false);
  const wi = choice.cards.findIndex((c) => c.kind === 'weapon');
  assert.ok(wi >= 0, '首手应至少有一张武器卡');
  assert.equal(sim.applyAction(0, { k: 'p', c: choice.id, i: wi }), true);
  assert.equal(ship.pending, 0);
  assert.equal(ship.build.level, 2);
  const card = choice.cards[wi];
  assert.equal(ship.build.weapons[card.id], card.lv);
  const arsenal = sim.arsenals[0];
  const inst = {
    broadside: arsenal.cannon, lightning: arsenal.lightning, frost: arsenal.frost,
    ballista: arsenal.ballista, mine: arsenal.mine, beacon: arsenal.beacon, whalesong: arsenal.whalesong,
  }[card.id];
  assert.equal(inst.level, card.lv);
});

test('复活点拾取 + 沉船回生，保留 build/经验', () => {
  const rules = rulesWith({ fish: { count: 0 } });
  const sim = new PvpSim({ seed: 'revive', rules });
  const a = sim.ships[0];
  sim.pickups = [{ id: 1, x: a.x, y: a.y }];
  sim._updatePickups(0);
  assert.equal(a.revive, 1);
  assert.equal(sim.pickups.length, 0);

  a.build.level = 3;
  a.lvl = 2;
  sim._damageShip(a, 9999, sim.ships[1].id);
  assert.equal(a.alive, false);
  assert.equal(a.revive, 0);
  assert.ok(a.respawnAt > sim.time);
  assert.equal(sim.ended, false);

  sim.time = a.respawnAt;
  sim._updateRevives(0);
  assert.equal(a.alive, true);
  assert.ok(a.hp > 0 && a.hp <= a.maxHp * 0.5);
  assert.equal(a.build.level, 3);
  assert.equal(a.lvl, 2);
});

test('无复活充能：沉船即结束，击杀者得分', () => {
  const rules = rulesWith({ fish: { count: 0 } });
  const sim = new PvpSim({ seed: 'sink', rules });
  sim._damageShip(sim.ships[0], 9999, 1);
  assert.equal(sim.ships[0].alive, false);
  assert.equal(sim.ended, true);
  assert.equal(sim.winner, 1);
  assert.equal(sim.ships[1].score, rules.score.playerSink);
});

test('真实武器：引雷桅杆在决战期能打掉敌船 HP', () => {
  const rules = rulesWith({
    fish: { count: 0 }, buildEnd: 0, duration: 60,
    storm: { dps: 0, pull: 0 },
  });
  const sim = new PvpSim({ seed: 'lightning', rules });
  sim.phase = 'battle';
  const a = sim.ships[0];
  const b = sim.ships[1];
  b.x = a.x + 200;
  b.y = a.y;
  a.build.weapons.lightning = 1;
  sim.arsenals[0].applyBuild(a.build);
  sim.arsenals[0].lightning.timer = 0;
  const before = b.hp;
  sim.step();
  assert.ok(b.hp < before, `雷击应造成伤害，实际 ${before} -> ${b.hp}`);
});

test('快照 2.0 字段齐全且 <32KB', () => {
  const sim = new PvpSim({ seed: 'snap' });
  for (let i = 0; i < 300; i++) {
    sim.setInput(0, { x: 1, y: 0 });
    sim.setInput(1, { x: -1, y: 0.3 });
    sim.step();
  }
  const snap = sim.snapshot();
  assert.ok(Array.isArray(snap.pickups));
  assert.ok(Array.isArray(snap.bolts));
  assert.ok(Array.isArray(snap.fx));
  assert.equal(snap.boss, null);
  const s0 = snap.ships[0];
  for (const k of ['lvl', 'xp', 'xpNext', 'pending', 'revive', 'respawnAt', 'choice']) {
    assert.ok(k in s0, `缺少字段 ${k}`);
  }
  assert.ok('maxHp' in snap.fish[0]);
  assert.ok(JSON.stringify(snap).length < 32 * 1024, '快照应低于 32KB');
});
