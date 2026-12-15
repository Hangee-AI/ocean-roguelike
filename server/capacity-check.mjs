#!/usr/bin/env node
// 单机容量压测（对应《部署手册》§1/§9）：默认 20 房 / 40 socket，跑 3 轮。
// 每房真实走完 建房 → 加入 → 开局 → 快照/输入转发 → 关闭回收，并用 /healthz 校验。
// 用法：
//   npm run capacity                 # 20 房 × 3 轮
//   npm run capacity:long            # 20 房 × 10 轮
//   node capacity-check.mjs --rooms 30 --rounds 5
import { startServer } from './index.mjs';
import { MSG, PROTOCOL_VERSION } from '../js/net/protocol.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseArgs(argv) {
  const out = { rooms: 20, rounds: 3 };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--rooms') out.rooms = Math.max(1, Number(argv[++i]) || out.rooms);
    else if (arg === '--rounds') out.rounds = Math.max(1, Number(argv[++i]) || out.rounds);
  }
  return out;
}

class Client {
  constructor(ws) {
    this.ws = ws;
    this.inbox = [];
    this.waiters = [];
    this.closed = false;
    ws.addEventListener('message', (ev) => {
      let msg = null;
      try {
        msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
      } catch {
        return;
      }
      this._resolve(msg);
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
      ws.addEventListener('error', () => reject(new Error('WebSocket 连接失败')), { once: true });
    });
    return new Client(ws);
  }

  _resolve(msg) {
    for (const w of this.waiters) {
      if (w.predicate(msg)) {
        this.waiters = this.waiters.filter((x) => x !== w);
        w.resolve(msg);
        return;
      }
    }
    this.inbox.push(msg);
  }

  send(obj) {
    this.ws.send(JSON.stringify(obj));
  }

  next(predicate, timeout = 5000) {
    const hit = this.inbox.find(predicate);
    if (hit) {
      this.inbox = this.inbox.filter((m) => m !== hit);
      return Promise.resolve(hit);
    }
    return new Promise((resolve, reject) => {
      const w = { predicate, resolve: null, reject: null };
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((x) => x !== w);
        reject(new Error(`等待消息超时（${timeout}ms）`));
      }, timeout);
      w.resolve = (msg) => { clearTimeout(timer); resolve(msg); };
      w.reject = (err) => { clearTimeout(timer); reject(err); };
      this.waiters.push(w);
    });
  }

  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

async function healthz(port) {
  const res = await fetch(`http://127.0.0.1:${port}/healthz`);
  if (!res.ok) throw new Error(`/healthz ${res.status}`);
  return res.json();
}

async function waitUntil(fn, { timeout = 5000, label = '条件' } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return;
    await sleep(40);
  }
  throw new Error(`等待${label}超时（${timeout}ms）`);
}

async function setupPair(url, i) {
  const host = await Client.connect(url);
  host.send({ t: MSG.HELLO, version: PROTOCOL_VERSION, name: `H${i}` });
  await host.next((m) => m.t === MSG.WELCOME);
  host.send({ t: MSG.ROOM_CREATE, mode: 'pvp', name: `H${i}` });
  const created = await host.next((m) => m.t === MSG.ROOM_CREATED);

  const guest = await Client.connect(url);
  guest.send({ t: MSG.HELLO, version: PROTOCOL_VERSION, name: `G${i}` });
  await guest.next((m) => m.t === MSG.WELCOME);
  guest.send({ t: MSG.ROOM_JOIN, code: created.code, name: `G${i}` });
  await guest.next((m) => m.t === MSG.ROOM_JOINED);

  host.send({ t: MSG.ROOM_START });
  const playing = (m) => m.t === MSG.ROOM_STATE && m.room && m.room.status === 'playing';
  await host.next(playing);
  await guest.next(playing);

  host.send({ t: MSG.SNAPSHOT, tick: 1, data: { tick: 1, ships: [], fish: [], bullets: [] } });
  await guest.next((m) => m.t === MSG.SNAPSHOT);
  guest.send({ t: MSG.INPUT, seq: 1, dir: { x: 1, y: 0 }, at: Date.now() });
  await host.next((m) => m.t === MSG.INPUT);

  return { host, guest, code: created.code };
}

async function runRound(url, port, rooms) {
  const pairs = [];
  try {
    // 并发建房/加入，模拟真实大厅瞬时并发，而不是串行排队
    const results = await Promise.all(
      Array.from({ length: rooms }, (_, i) => setupPair(url, i))
    );
    pairs.push(...results);

    const h = await healthz(port);
    if (h.rooms !== rooms) throw new Error(`/healthz rooms=${h.rooms}，期望 ${rooms}`);
    if (h.players !== rooms * 2) throw new Error(`/healthz players=${h.players}，期望 ${rooms * 2}`);
    if (h.sockets !== rooms * 2) throw new Error(`/healthz sockets=${h.sockets}，期望 ${rooms * 2}`);

    for (const p of pairs) {
      p.host.send({ t: MSG.ROOM_LEAVE });
      p.guest.send({ t: MSG.ROOM_LEAVE });
    }
    await sleep(120);
    for (const p of pairs) {
      p.host.close();
      p.guest.close();
    }
    pairs.length = 0;
    await waitUntil(async () => {
      const s = await healthz(port);
      return s.rooms === 0 && s.sockets === 0;
    }, { timeout: 6000, label: '房间与连接回收' });
    return h;
  } finally {
    for (const p of pairs) {
      p.host.close();
      p.guest.close();
    }
  }
}

const opts = parseArgs(process.argv.slice(2));
const silent = { log() {}, warn() {}, error() {} };
const srv = await startServer({ port: 0, host: '127.0.0.1', logger: silent });
const url = `ws://127.0.0.1:${srv.port}/ws`;

let failed = false;
try {
  console.log(`容量压测：${opts.rooms} 房 / ${opts.rooms * 2} socket × ${opts.rounds} 轮`);
  for (let round = 1; round <= opts.rounds; round++) {
    const t0 = Date.now();
    const h = await runRound(url, srv.port, opts.rooms);
    if (typeof global.gc === 'function') global.gc();
    const mem = process.memoryUsage();
    const mb = (v) => Math.round(v / 1024 / 1024);
    console.log(
      `第 ${round}/${opts.rounds} 轮：建房/加入/开局/快照/输入/回收 全部通过 · `
      + `峰值 ${h.rooms} 房 / ${h.sockets} socket · ${Date.now() - t0}ms · `
      + `rss ${mb(mem.rss)}MB / heap ${mb(mem.heapUsed)}MB`
    );
  }
} catch (err) {
  failed = true;
  console.error(`[FAIL] ${err && err.message || err}`);
} finally {
  await srv.close();
}

if (failed) {
  console.error('结论: FAIL');
  process.exit(1);
}
console.log('结论: PASS');
