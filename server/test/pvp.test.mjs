// PvP 规则 / 模拟 / 快照插值 / 会话联调 测试（无需浏览器）
import test from 'node:test';
import assert from 'node:assert/strict';
import { PVP_RULES, stormAt, phaseAt } from '../../js/pvp/rules.js';
import { PvpSim } from '../../js/pvp/sim.js';
import { SnapshotBuffer, lerpAngle } from '../../js/net/snapshot.js';
import { PvpSession, createLocalSession } from '../../js/pvp/session.js';

function rulesWith(patch = {}) {
  return {
    ...PVP_RULES,
    ...patch,
    arena: { ...PVP_RULES.arena, ...(patch.arena || {}) },
    ship: { ...PVP_RULES.ship, ...(patch.ship || {}) },
    storm: { ...PVP_RULES.storm, ...(patch.storm || {}) },
    fish: { ...PVP_RULES.fish, ...(patch.fish || {}) },
    combat: { ...PVP_RULES.combat, ...(patch.combat || {}) },
    score: { ...PVP_RULES.score, ...(patch.score || {}) },
    spawns: patch.spawns || PVP_RULES.spawns,
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('2:30 进入决战期、风暴缩圈、3:00 结算', () => {
  const rules = rulesWith({
    buildEnd: 1,
    duration: 3,
    fish: { count: 0, contactDamage: 0 },
    storm: { from: 400, to: 100, time: 2, dps: 0, offset: 0 },
  });
  const sim = new PvpSim({ seed: 'phase', rules });
  assert.equal(sim.phase, 'build');
  assert.equal(sim.storm.active, false);

  for (let i = 0; i < 31; i++) sim.step(); // 略过 1.0s（浮点累加）
  assert.equal(sim.phase, 'battle');
  assert.equal(sim.storm.active, true);
  assert.ok(sim.storm.r < 400 && sim.storm.r > 380, `决战开始应立刻进入缩圈，实际 ${sim.storm.r}`);

  const r0 = sim.storm.r;
  for (let i = 0; i < 15; i++) sim.step(); // +0.5s
  assert.ok(sim.storm.r < r0, '风暴圈应随时间收缩');

  for (let i = 0; i < 60 && !sim.ended; i++) sim.step();
  assert.equal(sim.ended, true);
  assert.equal(sim.phase, 'ended');
  assert.equal(phaseAt(3, rules), 'ended');
  assert.equal(sim.winner, -1, '双方均存活且同分时应为平局');
});

test('同种子同输入 → 快照逐字节一致（主机权威可复现）', () => {
  const rules = rulesWith({ duration: 10, buildEnd: 5 });
  const a = new PvpSim({ seed: 'determinism', rules });
  const b = new PvpSim({ seed: 'determinism', rules });
  for (let i = 0; i < 240; i++) {
    a.setInput(0, { x: 1, y: 0.2 });
    b.setInput(0, { x: 1, y: 0.2 });
    a.setInput(1, { x: -0.4, y: 1 });
    b.setInput(1, { x: -0.4, y: 1 });
    a.step();
    b.step();
  }
  assert.equal(JSON.stringify(a.snapshot()), JSON.stringify(b.snapshot()));
  a.drainEvents();
  b.drainEvents();
});

test('决战期互相炮击直至沉船，胜者获得击杀分', () => {
  const rules = rulesWith({
    buildEnd: 0,
    duration: 60,
    fish: { count: 0, contactDamage: 0 },
    storm: { dps: 0, pull: 0 },
    combat: { range: 600, fireInterval: 0.3, playerDamage: 20 },
  });
  const sim = new PvpSim({ seed: 'duel', rules });
  // 舷炮是侧射且有 0.2rad 散布：拉近到 100px，侧舷对敌，验证真实武器能击沉对方
  sim.ships[0].x = 1600;
  sim.ships[0].y = 1200;
  sim.ships[0].a = Math.PI / 2;
  sim.ships[1].x = 1700;
  sim.ships[1].y = 1200;
  sim.ships[1].a = -Math.PI / 2;
  for (let i = 0; i < 240 && !sim.ended; i++) sim.step();

  assert.equal(sim.ended, true);
  assert.ok([0, 1, -1].includes(sim.winner));
  if (sim.winner >= 0) {
    assert.equal(sim.result().scores[sim.winner], rules.score.playerSink);
  }
});

test('圈外按 DPS 掉血，沉船即结束', () => {
  const rules = rulesWith({
    buildEnd: 0,
    duration: 60,
    fish: { count: 0, contactDamage: 0 },
    combat: { range: 1, playerDamage: 0, fishDamage: 0 },
    storm: { from: 300, to: 100, time: 5, dps: 200, offset: 0 },
  });
  const sim = new PvpSim({ seed: 'storm', rules });
  sim.stormCenter = { x: 1600, y: 1200 };
  sim.ships[0].x = 200;
  sim.ships[0].y = 200;
  sim.ships[1].x = 1600;
  sim.ships[1].y = 1200;
  for (let i = 0; i < 90 && !sim.ended; i++) sim.step();

  assert.equal(sim.ships[0].alive, false);
  assert.equal(sim.ships[1].alive, true);
  assert.equal(sim.winner, 1);
});

test('快照缓冲按 100ms 延迟插值，角度走最短路径', () => {
  const buf = new SnapshotBuffer({ delayMs: 100 });
  const frame = (tick, time, x, a) => ({
    tick,
    time,
    phase: 'build',
    status: 'playing',
    storm: { x: 0, y: 0, r: 1000, active: false },
    ships: [{ id: 0, x, y: 0, a, vx: 100, vy: 0, hp: 100, maxHp: 100, score: 0, alive: true }],
    fish: [],
    bullets: [],
    ended: false,
    winner: -1,
  });
  buf.push(frame(1, 0, 0, 3.0), 0);
  buf.push(frame(2, 0.1, 100, -3.0), 100);

  const mid = buf.sample(150); // target = 50ms → 中点
  assert.ok(Math.abs(mid.ships[0].x - 50) < 0.01);
  assert.ok(Math.abs(mid.ships[0].a - Math.PI) < 0.05, `跨 ±π 应走短弧，实际 ${mid.ships[0].a}`);

  const lead = buf.sample(260); // 目标晚于最后一帧 → 短暂外推（上限 120ms）
  assert.ok(lead.ships[0].x > 100);
  assert.ok(lerpAngle(0.1, -0.1, 0.5) < 0.1);
});

test('本地试玩会话：木偶会移动，3 分钟规则可跑完', () => {
  const rules = rulesWith({
    buildEnd: 1,
    duration: 3,
    fish: { count: 4, contactDamage: 0 },
    storm: { dps: 0 },
    combat: { range: 320, fireInterval: 0.5, playerDamage: 4 },
  });
  const session = createLocalSession({ seed: 'local', names: ['我', '木偶'], rules });
  session.setInput({ x: 1, y: 0 });
  for (let i = 0; i < 300 && session.status !== 'ended'; i++) session.update(1 / 60);

  const view = session.getView();
  assert.ok(view.self && view.enemy, '应同时有己方与对手视图');
  assert.ok(view.time > 1, `时间应推进，实际 ${view.time}`);
  assert.equal(session.status, 'ended', '规则时长耗尽后应结算');
  assert.equal(session.sim.ended, true);
});

class FakeClient {
  constructor(role, selfId) {
    this.role = role;
    this.selfId = selfId;
    this.state = 'playing';
    this.latency = 8;
    this.matchId = 1;
    this.room = {
      code: '654321',
      status: 'playing',
      matchId: 1,
      players: [
        { id: 0, name: 'A', role: 'host', connected: true },
        { id: 1, name: 'B', role: 'guest', connected: true },
      ],
    };
    this.peer = null;
    this._listeners = new Map();
  }

  on(event, fn) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(fn);
    return () => this._listeners.get(event)?.delete(fn);
  }

  emit(event, payload) {
    for (const fn of this._listeners.get(event) || []) fn(payload);
  }

  startMatch() {}

  sendInput(seq, dir) {
    this.peer.emit('input', { seq, dir, at: Date.now() });
  }

  sendSnapshot(tick, data) {
    this.peer.emit('snapshot', { tick, data });
  }
}

test('房主权威 + 客机输入/快照往返（真实时间 1 秒）', async () => {
  const hostClient = new FakeClient('host', 0);
  const guestClient = new FakeClient('guest', 1);
  hostClient.peer = guestClient;
  guestClient.peer = hostClient;

  const host = new PvpSession({ client: hostClient, role: 'host', selfId: 0, names: ['A', 'B'], seed: '654321' });
  const guest = new PvpSession({ client: guestClient, role: 'guest', selfId: 1, names: ['A', 'B'], seed: '654321' });
  hostClient.emit('roomstate', hostClient.room);
  guestClient.emit('roomstate', guestClient.room);

  for (let i = 0; i < 60; i++) {
    host.setInput({ x: 1, y: 0 });
    guest.setInput({ x: -1, y: 0 });
    host.update(1 / 60);
    guest.update(1 / 60);
    await sleep(16);
  }

  assert.ok(host.sim && host.sim.tick > 0, '房主模拟应推进');
  assert.ok(host.remoteSeq >= 0, '房主应收到客机输入');
  const view = guest.getView();
  assert.ok(view.self && view.enemy, '客机应收到快照并渲染双方');
  assert.ok(view.time > 0, '客机时间应来自快照');
  assert.ok(view.self.x > 0 && view.self.y > 0, '客机应有自身预测位置');
});
