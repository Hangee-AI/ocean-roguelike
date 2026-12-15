// 端到端联机验收：真实 WS 连接 + 真实 NetClient + 房主/客机 PvpSession
// 覆盖：建房/加入/开局 → 主机权威模拟 → 客机输入上报 → 快照插值 → 客机断线自动重连 → 重开一局
// 运行：cd server && npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../index.mjs';
import { NetClient } from '../../js/net/client.js';
import { createOnlineSession } from '../../js/pvp/session.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function memoryStorage() {
  const map = new Map();
  return {
    get: (k) => (map.has(k) ? map.get(k) : null),
    set: (k, v) => { map.set(k, v); },
    remove: (k) => { map.delete(k); },
  };
}

async function waitUntil(fn, { timeout = 4000, label = '条件' } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (fn()) return;
    await sleep(16);
  }
  throw new Error(`等待${label}超时（${timeout}ms）`);
}

const silentLogger = { log() {}, warn() {}, error() {} };

test('两台客户端真实联机对战 + 断线重连 + 再来一局', { timeout: 30000 }, async (t) => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', logger: silentLogger });
  t.after(async () => {
    hostClient?.dispose();
    guestClient?.dispose();
    await srv.close();
  });

  const url = `ws://127.0.0.1:${srv.port}/ws`;
  const hostClient = new NetClient({ url, name: '房主', storage: memoryStorage() });
  hostClient.connect();
  await waitUntil(() => hostClient.state === 'lobby', { label: '房主连接' });
  assert.equal(hostClient.role, null);

  hostClient.createRoom();
  await waitUntil(() => hostClient.room && hostClient.room.code, { label: '建房' });
  const code = hostClient.room.code;
  assert.match(code, /^\d{6}$/);
  assert.equal(hostClient.role, 'host');
  assert.equal(hostClient.selfId, 0);

  // 房主会话先绑定（真实页面也是这个顺序）
  const host = createOnlineSession(hostClient);
  assert.ok(host, '房主会话应创建成功');

  const guestClient = new NetClient({ url, name: '客机', storage: memoryStorage() });
  guestClient.connect();
  await waitUntil(() => guestClient.state === 'lobby', { label: '客机连接' });
  guestClient.joinRoom(code);
  await waitUntil(() => guestClient.room && guestClient.room.players.length === 2, { label: '客机进房' });
  assert.equal(guestClient.role, 'guest');
  assert.equal(guestClient.selfId, 1);

  const guest = createOnlineSession(guestClient);
  assert.ok(guest, '客机会话应创建成功');

  hostClient.startMatch();
  await waitUntil(() => host.sim && guest.status === 'playing', { label: '开局' });
  assert.deepEqual(host.sim.names, ['房主', '客机'], '房主模拟应使用双方真实昵称');

  // 双方同时操作 2 秒：房主向右、客机向左
  const t0 = Date.now();
  while (Date.now() - t0 < 2000) {
    host.setInput({ x: 1, y: 0.3 });
    guest.setInput({ x: -1, y: 0.2 });
    host.update(1 / 60);
    guest.update(1 / 60);
    await sleep(16);
  }

  const hostView = host.getView();
  const guestView = guest.getView();
  assert.ok(host.sim.tick > 30, `主机模拟应推进，tick=${host.sim.tick}`);
  assert.ok(host.remoteSeq >= 0, '房主应收到客机输入');
  assert.ok(hostClient.stats.snapshots >= 0);
  assert.ok(guestClient.stats.snapshots >= 20, `客机应收到快照，实际 ${guestClient.stats.snapshots}`);
  assert.ok(guestView.self && guestView.enemy, '客机应能从快照还原双方');
  assert.ok(guestView.time > 0.5, `客机时间应跟着主机推进，实际 ${guestView.time}`);
  assert.ok(hostView.self.x > PVP_X, '房主船应被输入推动');
  assert.ok(guestView.self.x < 2400, '客机船应有位置');

  // 客机断线 → NetClient 自动重连 → 服务端令牌恢复座位并补发快照
  const snapsBefore = guestClient.stats.snapshots;
  guestClient.transport.close(1000, 'test drop');
  await waitUntil(() => guestClient.stats.reconnects >= 1, { label: '客机自动重连', timeout: 8000 });
  assert.equal(guestClient.role, 'guest');
  assert.equal(guestClient.selfId, 1);
  await waitUntil(() => guestClient.stats.snapshots > snapsBefore, { label: '重连后继续收快照', timeout: 4000 });

  // 房主再开一局：matchId 递增，双方回到新图（等待期间必须持续 pump，和真实页面一致）
  const prevMatch = host.matchId;
  host.requestRematch();
  const pumpUntil = async (fn, label) => {
    const start = Date.now();
    while (Date.now() - start < 5000) {
      host.update(1 / 60);
      guest.update(1 / 60);
      if (fn()) return;
      await sleep(16);
    }
    throw new Error(`等待${label}超时`);
  };
  await pumpUntil(() => host.matchId === prevMatch + 1 && host.sim && host.sim.tick > 0, '重开一局');
  await pumpUntil(() => guest.matchId === prevMatch + 1 && guest.getView().time < 1, '客机重置到新局');

  host.dispose();
  guest.dispose();
});

// 房主出生点 x（PVP_RULES.spawns[0].x = 1600*0.26 = 416）
const PVP_X = 420;

test('房主断线自动重连：房间与座位保留，客机恢复快照', { timeout: 20000 }, async (t) => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', logger: silentLogger });
  const hostClient = new NetClient({ url: `ws://127.0.0.1:${srv.port}/ws`, name: '房主', storage: memoryStorage() });
  const guestClient = new NetClient({ url: `ws://127.0.0.1:${srv.port}/ws`, name: '客机', storage: memoryStorage() });
  t.after(async () => {
    hostClient.dispose();
    guestClient.dispose();
    await srv.close();
  });

  hostClient.connect();
  await waitUntil(() => hostClient.state === 'lobby', { label: '房主连接' });
  hostClient.createRoom();
  await waitUntil(() => hostClient.room, { label: '建房' });
  const code = hostClient.room.code;
  const host = createOnlineSession(hostClient);

  guestClient.connect();
  await waitUntil(() => guestClient.state === 'lobby', { label: '客机连接' });
  guestClient.joinRoom(code);
  await waitUntil(() => guestClient.room && guestClient.room.players.length === 2, { label: '客机进房' });
  const guest = createOnlineSession(guestClient);

  hostClient.startMatch();
  await waitUntil(() => host.sim && guest.status === 'playing', { label: '开局' });

  const pump = async (ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      host.setInput({ x: 1, y: 0 });
      guest.setInput({ x: -1, y: 0 });
      host.update(1 / 60);
      guest.update(1 / 60);
      await sleep(16);
    }
  };
  await pump(600);
  assert.ok(host.sim.tick > 0);

  hostClient.transport.close(1000, 'test drop');
  // 房主是权威端，掉线后客机没有快照可插值，应进入“等待房主数据”状态
  const staleDeadline = Date.now() + 3000;
  while (!guest.stale && Date.now() < staleDeadline) {
    guest.update(1 / 60);
    await sleep(16);
  }
  assert.ok(guest.stale, '房主掉线后客机应进入等待快照状态');
  await waitUntil(() => hostClient.stats.reconnects >= 1, { label: '房主自动重连', timeout: 8000 });
  assert.equal(hostClient.role, 'host');
  assert.equal(hostClient.room.code, code);
  await pump(400);
  assert.equal(guest.stale, false, '房主重连并补发快照后客机应恢复');
  assert.ok(host.sim.tick > 0, '重连后模拟继续推进');
});

