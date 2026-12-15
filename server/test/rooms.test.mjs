// 服务端集成测试：真实 WebSocket 连接跑通建房/加入/转发/重连/超时/心跳
// 运行：cd server && npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../index.mjs';
import { MSG, PROTOCOL_VERSION } from '../../js/net/protocol.js';

class TestClient {
  constructor(ws) {
    this.ws = ws;
    this.inbox = [];
    this.waiters = [];
    this.closed = false;
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
      this.inbox.push(msg);
      this.waiters = this.waiters.filter((w) => {
        if (w.predicate(msg)) { w.resolve(msg); return false; }
        return true;
      });
    });
    ws.addEventListener('close', () => {
      this.closed = true;
      for (const w of this.waiters) w.reject(new Error('socket closed'));
      this.waiters = [];
    });
  }

  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    return new TestClient(ws);
  }

  send(obj) {
    this.ws.send(JSON.stringify(obj));
  }

  hello(token, name = '测试船长') {
    this.send({ t: MSG.HELLO, version: PROTOCOL_VERSION, token, name });
  }

  async next(type, timeout = 1500) {
    const msg = await this.waitFor((m) => m.t === type, timeout);
    const idx = this.inbox.indexOf(msg);
    if (idx >= 0) this.inbox.splice(idx, 1);
    return msg;
  }

  async waitFor(predicate, timeout = 1500) {
    const found = this.inbox.find(predicate);
    if (found) return found;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w.resolve !== wrapResolve);
        reject(new Error('等待消息超时'));
      }, timeout);
      const wrapResolve = (msg) => { clearTimeout(timer); resolve(msg); };
      this.waiters.push({ predicate, resolve: wrapResolve, reject });
    });
  }

  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

async function setup(t, opts = {}) {
  const srv = await startServer({ port: 0, host: '127.0.0.1', serveStatic: false, ...opts });
  t.after(async () => { await srv.close(); });
  return srv;
}

async function twoPlayers(srv) {
  const host = await TestClient.connect(srv.wsUrl);
  host.hello(null, '房主');
  const hostWelcome = await host.next(MSG.WELCOME);
  host.send({ t: MSG.ROOM_CREATE });
  const created = await host.next(MSG.ROOM_CREATED);

  const guest = await TestClient.connect(srv.wsUrl);
  guest.hello(null, '客机');
  const guestWelcome = await guest.next(MSG.WELCOME);
  guest.send({ t: MSG.ROOM_JOIN, code: created.code });
  const joined = await guest.next(MSG.ROOM_JOINED);
  await host.waitFor((m) => m.t === MSG.PEER && m.event === 'join');
  return { host, guest, hostWelcome, guestWelcome, created, joined };
}

test('建房 / 加入 / 开局：房号与座位正确', async (t) => {
  const srv = await setup(t);
  const { host, guest, created, joined } = await twoPlayers(srv);

  assert.match(created.code, /^\d{6}$/);
  assert.equal(created.selfId, 0);
  assert.equal(created.role, 'host');
  assert.equal(joined.selfId, 1);
  assert.equal(joined.role, 'guest');

  const state = await host.waitFor((m) => m.t === MSG.ROOM_STATE && m.room.players.length === 2);
  assert.equal(state.room.code, created.code);
  assert.equal(state.room.players[0].role, 'host');
  assert.equal(state.room.players[1].role, 'guest');
  assert.equal(state.room.status, 'waiting');

  host.send({ t: MSG.ROOM_START });
  const playing = await guest.waitFor((m) => m.t === MSG.ROOM_STATE && m.room.status === 'playing');
  assert.equal(playing.room.matchId, 1);
  const hostPlaying = await host.waitFor((m) => m.t === MSG.ROOM_STATE && m.room.status === 'playing');
  assert.equal(hostPlaying.room.matchId, 1);

  host.close();
  guest.close();
});

test('输入上报与快照下发只按角色转发', async (t) => {
  const srv = await setup(t);
  const { host, guest } = await twoPlayers(srv);
  host.send({ t: MSG.ROOM_START });
  await host.waitFor((m) => m.t === MSG.ROOM_STATE && m.room.status === 'playing');

  guest.send({ t: MSG.INPUT, seq: 7, dir: { x: 3, y: 4 }, at: 123 });
  const input = await host.next(MSG.INPUT);
  assert.equal(input.seq, 7);
  assert.equal(input.from, 1);
  assert.ok(Math.abs(Math.hypot(input.dir.x, input.dir.y) - 1) < 1e-6, '方向应被归一化');

  host.send({ t: MSG.SNAPSHOT, tick: 42, data: { ships: [{ id: 0, x: 1, y: 2 }] } });
  const snap = await guest.next(MSG.SNAPSHOT);
  assert.equal(snap.tick, 42);
  assert.equal(snap.data.ships[0].x, 1);
  assert.equal(snap.from, 0);

  // 角色反向：主机不能上报输入，客机不能下发快照
  host.send({ t: MSG.INPUT, seq: 1, dir: { x: 1, y: 0 } });
  const e1 = await host.next(MSG.ERROR);
  assert.equal(e1.code, 'guest-only');
  guest.send({ t: MSG.SNAPSHOT, tick: 1, data: {} });
  const e2 = await guest.next(MSG.ERROR);
  assert.equal(e2.code, 'host-only');

  host.close();
  guest.close();
});

test('客机断线 30s 内用令牌重连：座位/对局保留并补发快照', async (t) => {
  const srv = await setup(t, { graceMs: 30000 });
  const { host, guest, guestWelcome, created } = await twoPlayers(srv);
  host.send({ t: MSG.ROOM_START });
  await host.waitFor((m) => m.t === MSG.ROOM_STATE && m.room.status === 'playing');
  host.send({ t: MSG.SNAPSHOT, tick: 10, data: { ships: [{ id: 0, x: 5, y: 6 }], fish: [] } });
  await guest.next(MSG.SNAPSHOT);

  guest.close();
  const disc = await host.waitFor((m) => m.t === MSG.PEER && m.event === 'disconnect');
  assert.equal(disc.playerId, 1);
  assert.equal(disc.graceMs, 30000);

  const guest2 = await TestClient.connect(srv.wsUrl);
  guest2.hello(guestWelcome.token, '客机');
  const resumed = await guest2.next(MSG.ROOM_RESUMED);
  assert.equal(resumed.selfId, 1);
  assert.equal(resumed.role, 'guest');
  assert.equal(resumed.room.code, created.code);
  assert.equal(resumed.matchId, 1);

  const catchup = await guest2.waitFor((m) => m.t === MSG.SNAPSHOT && m.catchup === true);
  assert.equal(catchup.data.ships[0].x, 5);

  await host.waitFor((m) => m.t === MSG.PEER && m.event === 'reconnect');
  const state = await host.waitFor((m) => m.t === MSG.ROOM_STATE && m.room.players.length === 2 && m.room.players[1].connected);
  assert.equal(state.room.players[1].connected, true);

  host.close();
  guest2.close();
});

test('重连凭证被占用时拒绝第二条连接', async (t) => {
  const srv = await setup(t);
  const { host, guest, guestWelcome } = await twoPlayers(srv);

  const dup = await TestClient.connect(srv.wsUrl);
  dup.hello(guestWelcome.token, '冒名');
  const err = await dup.next(MSG.ERROR);
  assert.equal(err.code, 'bad-token');

  host.close();
  guest.close();
  dup.close();
});

test('客机重连超时：座位释放，房主回到等待状态', async (t) => {
  const srv = await setup(t, { graceMs: 120 });
  const { host, guest, guestWelcome } = await twoPlayers(srv);
  host.send({ t: MSG.ROOM_START });
  await host.waitFor((m) => m.t === MSG.ROOM_STATE && m.room.status === 'playing');

  guest.close();
  const leave = await host.waitFor((m) => m.t === MSG.PEER && m.event === 'leave', 2500);
  assert.equal(leave.playerId, 1);
  assert.equal(leave.reason, 'timeout');

  const waiting = await host.waitFor((m) => m.t === MSG.ROOM_STATE && m.room.status === 'waiting' && m.room.players.length === 1, 2500);
  assert.equal(waiting.room.players.length, 1);

  // 凭证已过期：同 token 重连视为新玩家
  const late = await TestClient.connect(srv.wsUrl);
  late.hello(guestWelcome.token, '迟到的客机');
  const welcome = await late.next(MSG.WELCOME);
  assert.equal(welcome.resumed, false);

  host.close();
  late.close();
});

test('房主重连超时：房间关闭并通知客机', async (t) => {
  const srv = await setup(t, { graceMs: 120 });
  const { host, guest, hostWelcome } = await twoPlayers(srv);

  host.close();
  await guest.waitFor((m) => m.t === MSG.PEER && m.event === 'disconnect', 2500);
  const closed = await guest.waitFor((m) => m.t === MSG.ROOM_CLOSED, 2500);
  assert.equal(closed.reason, 'host-timeout');

  const late = await TestClient.connect(srv.wsUrl);
  late.hello(hostWelcome.token, '房主');
  const welcome = await late.next(MSG.WELCOME);
  assert.equal(welcome.resumed, false);

  guest.close();
  late.close();
});

test('房号 / 房间状态错误处理', async (t) => {
  const srv = await setup(t);
  const a = await TestClient.connect(srv.wsUrl);
  a.hello(null, 'A');
  await a.next(MSG.WELCOME);

  a.send({ t: MSG.ROOM_JOIN, code: '12' });
  assert.equal((await a.next(MSG.ERROR)).code, 'invalid-code');
  a.send({ t: MSG.ROOM_JOIN, code: '999999' });
  assert.equal((await a.next(MSG.ERROR)).code, 'room-not-found');

  a.send({ t: MSG.ROOM_CREATE });
  const created = await a.next(MSG.ROOM_CREATED);

  const b = await TestClient.connect(srv.wsUrl);
  b.hello(null, 'B');
  await b.next(MSG.WELCOME);
  b.send({ t: MSG.ROOM_JOIN, code: created.code });
  await b.next(MSG.ROOM_JOINED);

  const c = await TestClient.connect(srv.wsUrl);
  c.hello(null, 'C');
  await c.next(MSG.WELCOME);
  c.send({ t: MSG.ROOM_JOIN, code: created.code });
  assert.equal((await c.next(MSG.ERROR)).code, 'room-full');

  // 房主开局前必须有对手在线
  b.close();
  await a.waitFor((m) => m.t === MSG.PEER && m.event === 'disconnect');
  a.send({ t: MSG.ROOM_START });
  assert.equal((await a.next(MSG.ERROR)).code, 'peer-offline');

  a.close();
  c.close();
});

test('协议版本不匹配直接拒绝', async (t) => {
  const srv = await setup(t);
  const c = await TestClient.connect(srv.wsUrl);
  c.send({ t: MSG.HELLO, version: 999, name: '旧版本' });
  const err = await c.next(MSG.ERROR);
  assert.equal(err.code, 'protocol-mismatch');
  c.close();
});

test('心跳超时会断开静默连接', async (t) => {
  const srv = await setup(t, { idleTimeoutMs: 150, heartbeatMs: 50, sweepMs: 50 });
  const c = await TestClient.connect(srv.wsUrl);
  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.equal(c.closed, true);
});

test('ping/pong 返回服务器时间', async (t) => {
  const srv = await setup(t);
  const c = await TestClient.connect(srv.wsUrl);
  c.hello(null, 'P');
  await c.next(MSG.WELCOME);
  c.send({ t: MSG.PING, c: 99 });
  const pong = await c.next(MSG.PONG);
  assert.equal(pong.c, 99);
  assert.ok(pong.serverTime > 0);
  c.close();
});
