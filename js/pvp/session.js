// PvP 会话层：把 NetClient 的字节流组织成可渲染的对局
//  - 房主：本地跑权威模拟，30Hz 本地输入、20Hz 快照下发、接收客机输入
//  - 客机：30Hz 输入上报、快照插值渲染、自身船预测 + 平滑纠偏
//  - 本地：同一套模拟 + 训练木偶，用于开发页一键试玩
import { INPUT_RATE, RECONNECT_GRACE_MS } from '../net/protocol.js';
import { SnapshotBuffer, nowMs, angleDelta } from '../net/snapshot.js';
import { PVP_RULES, WINNER_TEAM, phaseAt } from './rules.js';
import { PvpSim } from './sim.js';
import { PvpBot } from './bot.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class PvpSession {
  constructor({
    client = null,
    role = 'host',
    selfId = 0,
    names = ['P1', 'P2'],
    seed = 'pvp',
    local = false,
    mode = 'pvp',
    rules = PVP_RULES,
    builds = null,
    map = null,
  } = {}) {
    this.client = client;
    this._obstacles = map && Array.isArray(map.rocks) ? map.rocks : null;
    this.local = local;
    this._builds = Array.isArray(builds) ? builds.slice() : null;
    this.mode = mode === 'coop' ? 'coop' : 'pvp';
    this.coop = this.mode === 'coop';
    this.role = local ? 'host' : role;
    this.selfId = local ? 0 : selfId;
    this.rules = rules;
    this.seed = String(seed);
    this.names = names.length >= 2 ? names : [...names, '对手'];

    this.status = local ? 'playing' : 'waiting';
    this.roomCode = local ? 'LOCAL' : (client && client.room ? client.room.code : null);
    this.matchId = local ? 1 : (client ? client.matchId : 0);
    this.connection = local ? 'local' : (client ? client.state : 'offline');
    this.latency = client ? client.latency : 0;
    this.paused = false;
    this.stale = false;
    this.peerOffline = null;
    this.partnerGraceLeft = 0;

    this.sim = null;
    this.bot = local ? new PvpBot({ index: 1, seed: this.seed, mode: this.mode }) : null;
    this.snapshotBuffer = new SnapshotBuffer();
    this.localInput = { x: 0, y: 0 };
    this.remoteInput = { x: 0, y: 0 };
    this.remoteSeq = -1;
    this.inputSeq = 0;
    this._actQueue = [];

    this.acc = 0;
    this._lastSnapAt = 0;
    this._lastInputAt = 0;
    this._lastSnapRecv = 0;
    this._simMatchId = 0;
    this._renderShips = [];
    this._pred = null;
    this._corr = { x: 0, y: 0 };
    this._feed = [];
    this._pendingSnapEvents = [];
    this._recentEvents = [];
    this._endedEmitted = false;
    this._listeners = new Map();
    this._unsubs = [];
    this.view = this._emptyView(this.status);

    if (client) this._bindClient();
    if (local) this._startLocalMatch();
  }

  // ── 事件 ────────────────────────────────────────────────────
  on(event, fn) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    const set = this._listeners.get(event);
    if (set) set.delete(fn);
  }

  _emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(payload); } catch (err) { console.warn('[pvp] listener error', err); }
    }
  }

  statusOf() {
    return {
      status: this.status,
      role: this.role,
      selfId: this.selfId,
      connection: this.connection,
      latency: Math.round(this.latency),
      paused: this.paused,
      stale: this.stale,
      peerOffline: !!this.peerOffline,
      partnerGraceLeft: Math.max(0, Math.round(this.partnerGraceLeft)),
      roomCode: this.roomCode,
      matchId: this.matchId,
    };
  }

  // ── 客户端接入 ──────────────────────────────────────────────
  _bindClient() {
    const c = this.client;
    const bind = (event, fn) => this._unsubs.push(c.on(event, fn));

    bind('status', (st) => {
      this.connection = st.state;
      this.latency = st.latency;
      if (st.room && !this.roomCode) this.roomCode = st.room.code;
      this._emit('status', this.statusOf());
    });
    bind('room', (info) => {
      if (!info) {
        if (this.status !== 'ended') this.status = 'closed';
        this._emit('status', this.statusOf());
        return;
      }
      this.roomCode = info.room.code;
      this.matchId = info.matchId;
      if (this.role !== info.role) this.role = info.role;
      this._emit('room', info);
    });
    bind('roomstate', (room) => this._handleRoom(room));
    bind('peer', (msg) => this._handlePeer(msg));
    bind('input', (msg) => {
      if (this.role !== 'host') return;
      if (typeof msg.seq === 'number' && msg.seq <= this.remoteSeq) return;
      this.remoteSeq = typeof msg.seq === 'number' ? msg.seq : this.remoteSeq;
      this.remoteInput = { x: Number(msg.dir && msg.dir.x) || 0, y: Number(msg.dir && msg.dir.y) || 0 };
      // 竞技场 2.0：客机动作只传卡序号/刷新位，主机权威应用
      if (Array.isArray(msg.acts) && this.sim) {
        for (const act of msg.acts.slice(0, 2)) this.sim.applyAction(1, act);
      }
    });
    bind('snapshot', (msg) => {
      if (this.role !== 'guest') return;
      // 重开一局后旧局快照（含重连补发）不能污染当前渲染
      if (typeof msg.matchId === 'number' && this.matchId && msg.matchId !== this.matchId) return;
      this._lastSnapRecv = nowMs();
      this.stale = false;
      this.snapshotBuffer.push(msg.data, this._lastSnapRecv);
      this._handleGuestSnapshot(msg.data);
    });
    bind('roomclosed', (msg) => {
      this._endSession('roomclosed', { reason: msg && msg.reason });
    });
    bind('resumefailed', () => {
      this._endSession('resumefailed', { reason: 'resume-timeout' });
    });
  }

  _handleRoom(room) {
    const wasPlaying = this.status === 'playing';
    const matchChanged = (room.matchId || 0) !== this.matchId;
    this.matchId = room.matchId || 0;
    // 队友加入后房间才有完整名单：开局前用真实昵称替换建造会话时的占位名
    if (Array.isArray(room.players) && room.players.length >= 2) {
      this.names = room.players
        .slice()
        .sort((a, b) => a.id - b.id)
        .map((p) => p.name);
    }
    if (matchChanged) {
      // 新一局：清掉上一局的预测/插值/模拟，避免客机把旧快照当新局
      this.status = 'waiting';
      this._endedEmitted = false;
      this.snapshotBuffer = new SnapshotBuffer();
      this._pred = null;
      this._corr = { x: 0, y: 0 };
      this._lastSnapRecv = 0;
      this.stale = false;
      this.paused = false;
      this.peerOffline = null;
      this.partnerGraceLeft = 0;
      this.remoteSeq = -1;
      this.remoteInput = { x: 0, y: 0 };
      if (this.role === 'host') {
        this.sim = null;
        this._simMatchId = 0;
        this._renderShips = [];
      }
    }
    if (room.status === 'playing') {
      this.status = 'playing';
      this.stale = false;
      if (this.role === 'host') this._ensureSim(this.matchId);
      if (!wasPlaying || matchChanged) this._emit('matchstart', { matchId: this.matchId, role: this.role });
    } else if (room.status === 'waiting') {
      if (this.status !== 'waiting') {
        this.status = 'waiting';
        this.sim = null;
        this._simMatchId = 0;
        this._renderShips = [];
        this._pred = null;
        this._corr = { x: 0, y: 0 };
        this.snapshotBuffer = new SnapshotBuffer();
        this._endedEmitted = false;
        this.paused = false;
        this.peerOffline = null;
        this.partnerGraceLeft = 0;
      }
    }
    this._emit('status', this.statusOf());
  }

  _handlePeer(msg) {
    if (!msg) return;
    if (msg.event === 'disconnect') {
      const graceMs = Number.isFinite(msg.graceMs) ? msg.graceMs : RECONNECT_GRACE_MS;
      this.peerOffline = { id: msg.playerId, name: msg.name, until: nowMs() + graceMs };
      this.partnerGraceLeft = graceMs;
      // 对局中任一方掉线都暂停本局，等待重连：客机尤其不能在没有房主快照时继续跑
      if (this.status === 'playing') this.paused = true;
      // 房主：队友输入立即归零，避免客机船带着最后一次方向持续漂移
      if (this.role === 'host') this.remoteInput = { x: 0, y: 0 };
    } else if (msg.event === 'reconnect') {
      this.paused = false;
      this.peerOffline = null;
      this.partnerGraceLeft = 0;
      if (this.role === 'host') this._sendSnapshotNow();
    } else if (msg.event === 'leave') {
      this.paused = false;
      this.peerOffline = null;
      this.partnerGraceLeft = 0;
    }
    this._emit('peer', msg);
    this._emit('status', this.statusOf());
  }

  _ensureSim(matchId) {
    if (this.sim && this._simMatchId === matchId) return;
    this._simMatchId = matchId;
    this.sim = new PvpSim({
      seed: `${this.seed}:${matchId}`,
      rules: this.rules,
      names: this.names,
      mode: this.mode,
      builds: this._builds,
      obstacles: this._obstacles,
    });
    this.acc = 0;
    this._lastSnapAt = 0;
    this._endedEmitted = false;
    this._renderShips = this.sim.ships.map((s) => ({ ...s }));
    this._feed = [];
    this._pendingSnapEvents = [];
  }

  _startLocalMatch() {
    this._ensureSim(this.matchId || 1);
    this.status = 'playing';
    this.connection = 'local';
    this._emit('matchstart', { matchId: this.matchId, role: 'host', local: true });
    this._emit('status', this.statusOf());
  }

  // ── 对外动作 ────────────────────────────────────────────────
  start() {
    if (this.local) {
      if (!this.sim) this._startLocalMatch();
      return;
    }
    if (this.client && this.role === 'host') this.client.startMatch();
  }

  requestRematch() {
    if (this.local) {
      this.matchId += 1;
      this._ensureSim(this.matchId);
      this.status = 'playing';
      this._emit('matchstart', { matchId: this.matchId, role: 'host', local: true });
      return;
    }
    if (this.client && this.role === 'host') this.client.rematch(this.matchId);
  }

  setInput(dir) {
    const x = Number(dir && dir.x) || 0;
    const y = Number(dir && dir.y) || 0;
    const d = Math.hypot(x, y);
    this.localInput = d > 1 ? { x: x / d, y: y / d } : { x, y };
  }

  // 竞技场 2.0：build 由 sim 的卡牌决定，不再用本机单机 build 覆盖
  setBuild() {}

  // 三选一动作：host 直接应用；guest 排队随下一次输入上报
  submitAction(act) {
    if (!act) return false;
    if (this.role === 'host') return this.sim ? this.sim.applyAction(this.selfId, act) : false;
    if (this._actQueue.length >= 4) this._actQueue.shift();
    this._actQueue.push(act);
    return true;
  }

  takeEvents() {
    return this._feed.splice(0);
  }

  _trackEvents(evs) {
    if (!evs || !evs.length) return;
    const at = nowMs();
    for (const e of evs) this._recentEvents.push({ ...e, _at: at });
    if (this._recentEvents.length > 16) {
      this._recentEvents.splice(0, this._recentEvents.length - 16);
    }
  }

  update(dt) {
    const now = nowMs();
    if (this.peerOffline) {
      this.partnerGraceLeft = Math.max(0, this.peerOffline.until - now);
      if (this.partnerGraceLeft <= 0) {
        // 服务端会随后下发 roomclosed / 状态变更；这里先解除暂停避免卡死
        this.paused = false;
        this.peerOffline = null;
      }
    }
    if (this._recentEvents.length) {
      const cutoff = now - 2200;
      this._recentEvents = this._recentEvents.filter((e) => e._at >= cutoff);
    }
    if (this.client) {
      this.connection = this.client.state;
      this.latency = this.client.latency;
    }
    const step = 1 / this.rules.tickRate;

    if (this.role === 'host') {
      const netPaused = !!this.client && (this.client.state === 'reconnecting' || this.client.state === 'offline');
      const running = this.status === 'playing' && !this.paused && !netPaused && this.sim && !this.sim.ended;
      if (running) {
        this.acc += Math.min(dt, 0.12);
        let steps = 0;
        while (this.acc >= step && steps < 6) {
          this.sim.setInput(0, this.localInput);
          if (this.local) {
            this.bot.update(step, this.sim);
            this.sim.setInput(1, this.bot.dir);
          } else {
            this.sim.setInput(1, this.remoteInput);
          }
          this.sim.step();
          this.acc -= step;
          steps++;
          const evs = this.sim.drainEvents();
          if (evs.length) {
            this._feed.push(...evs);
            this._pendingSnapEvents.push(...evs);
            this._trackEvents(evs);
          }
          if (this.sim.ended) break;
        }
      }
      if (!this.local && this.client && this.status === 'playing'
        && now - this._lastSnapAt >= 1000 / this.rules.snapshotRate) {
        this._sendSnapshotNow();
      }
      if (this.sim && this.sim.ended && !this._endedEmitted) {
        if (!this.local) this._sendSnapshotNow();
        this._endedEmitted = true;
        this.status = 'ended';
        this._emit('ended', this.sim.result());
        this._emit('status', this.statusOf());
      }
      this.view = this._hostView(dt);
    } else {
      // 客机：输入上报 + 预测 + 插值；自身重连或房主掉线期间冻结，等待快照恢复
      const netOk = this.connection === 'playing';
      if (this.client && this.status === 'playing' && netOk && !this.paused
        && now - this._lastInputAt >= 1000 / INPUT_RATE) {
        const acts = this._actQueue.length ? this._actQueue.splice(0, 2) : null;
        this.client.sendInput(this.inputSeq++, this.localInput, this.matchId, null, acts);
        this._lastInputAt = now;
      }
      if (netOk && !this.paused) this._predict(dt);
      this.stale = !!(this._lastSnapRecv && now - this._lastSnapRecv > 1500);
      this.view = this._guestView();
      if (this.view.ended && !this._endedEmitted) {
        this._endedEmitted = true;
        this.status = 'ended';
        this._emit('ended', {
          ended: true,
          mode: this.mode,
          teamWin: this.mode === 'coop' && this.view.winner === WINNER_TEAM,
          winner: this.view.winner,
          scores: [this.view.self ? this.view.self.score : 0, this.view.enemy ? this.view.enemy.score : 0],
          snapshot: this.view,
        });
        this._emit('status', this.statusOf());
      }
    }
  }

  // ── 快照发送 ────────────────────────────────────────────────
  _sendSnapshotNow() {
    if (!this.client || !this.sim) return;
    const events = this._pendingSnapEvents.splice(0);
    this.client.sendSnapshot(this.sim.tick, this.sim.snapshot(events), this.matchId);
    this._lastSnapAt = nowMs();
  }

  _handleGuestSnapshot(data) {
    if (!data || !Array.isArray(data.ships)) return;
    if (Array.isArray(data.events) && data.events.length) {
      this._feed.push(...data.events);
      this._trackEvents(data.events);
    }
    const auth = data.ships.find((s) => s.id === this.selfId);
    if (!auth) return;
    if (!this._pred) {
      this._pred = {
        x: auth.x, y: auth.y, vx: auth.vx || 0, vy: auth.vy || 0,
        a: auth.a || 0, alive: auth.alive !== false, hp: auth.hp,
      };
      this._corr = { x: 0, y: 0 };
      return;
    }
    const ex = auth.x - this._pred.x;
    const ey = auth.y - this._pred.y;
    const dist = Math.hypot(ex, ey);
    if (dist > 180) {
      this._pred.x = auth.x;
      this._pred.y = auth.y;
      this._pred.vx = auth.vx || 0;
      this._pred.vy = auth.vy || 0;
      this._pred.a = auth.a || 0;
      this._corr = { x: 0, y: 0 };
    } else if (dist > 3) {
      this._corr = { x: ex, y: ey };
    }
    this._pred.alive = auth.alive !== false;
    this._pred.hp = auth.hp;
    if (!this._pred.alive) {
      this._pred.x = auth.x;
      this._pred.y = auth.y;
    }
  }

  _predict(dt) {
    const p = this._pred;
    if (!p || !p.alive) return;
    const s = this.rules.ship;
    const margin = this.rules.arena.margin;
    const dir = this.localInput;
    p.vx += dir.x * s.accel * dt;
    p.vy += dir.y * s.accel * dt;
    const dragK = Math.exp(-s.drag * dt);
    p.vx *= dragK;
    p.vy *= dragK;
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > s.maxSpeed) {
      const k = s.maxSpeed / speed;
      p.vx *= k;
      p.vy *= k;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, margin, this.rules.arena.width - margin);
    p.y = clamp(p.y, margin, this.rules.arena.height - margin);
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 12) p.a += angleDelta(p.a, Math.atan2(p.vy, p.vx)) * Math.min(1, s.turnRate * dt);
    const decay = Math.exp(-dt * 9);
    this._corr.x *= decay;
    this._corr.y *= decay;
  }

  // ── 视图 ────────────────────────────────────────────────────
  _hostView(dt) {
    const sim = this.sim;
    if (!sim) return this._emptyView(this.status);
    for (const s of sim.ships) {
      let r = this._renderShips.find((q) => q.id === s.id);
      if (!r) { r = { ...s }; this._renderShips.push(r); }
      const k = Math.min(1, dt * 18);
      r.x += (s.x - r.x) * k;
      r.y += (s.y - r.y) * k;
      r.a += angleDelta(r.a, s.a) * k;
      r.hp = s.hp;
      r.score = s.score;
      r.alive = s.alive;
      r.fishKills = s.fishKills;
      r.build = s.build;
      r.lvl = s.lvl;
      r.xp = s.xp;
      r.xpNext = s.xpNext;
      r.pending = s.pending;
      r.choice = s.choices && s.choices[0] ? s.choices[0] : null;
      r.revive = s.revive;
      r.respawnAt = s.respawnAt;
      r.invuln = s.invuln;
    }
    const ex = sim.extras();
    return this._makeView(this._renderShips, sim.fish, ex.bullets, sim.storm, sim.time, sim.phase, sim.ended, sim.winner, ex);
  }

  _guestView() {
    const sample = this.snapshotBuffer.sample();
    if (!sample) return this._emptyView(this.status);
    const ships = sample.ships.map((s) => ({ ...s }));
    const self = ships.find((s) => s.id === this.selfId);
    if (self && this._pred) {
      self.x = this._pred.x + this._corr.x;
      self.y = this._pred.y + this._corr.y;
      self.a = this._pred.a;
    }
    return this._makeView(ships, sample.fish, sample.bullets, sample.storm, sample.time, sample.phase, sample.ended, sample.winner, sample);
  }

  _makeView(ships, fish, bullets, storm, time, phase, ended, winner, extra = null) {
    const self = ships.find((s) => s.id === this.selfId) || ships[0] || null;
    const enemy = ships.find((s) => s.id !== this.selfId) || ships[1] || null;
    const t = Number(time) || 0;
    return {
      status: this.status,
      mode: this.mode,
      role: this.role,
      selfId: this.selfId,
      names: this.names,
      phase: phase || phaseAt(t, this.rules),
      time: t,
      timeLeft: Math.max(0, this.rules.duration - t),
      buildLeft: Math.max(0, this.rules.buildEnd - t),
      battleLeft: Math.max(0, this.rules.duration - Math.max(t, this.rules.buildEnd)),
      self,
      enemy,
      ships,
      fish: fish || [],
      bullets: bullets || [],
      bolts: (extra && extra.bolts) || [],
      fx: (extra && extra.fx) || [],
      mines: (extra && extra.mines) || [],
      waves: (extra && extra.waves) || [],
      beams: (extra && extra.beams) || [],
      pickups: (extra && extra.pickups) || [],
      boss: (extra && extra.boss) || null,
      storm: storm || this.sim && this.sim.storm || { x: this.rules.arena.width / 2, y: this.rules.arena.height / 2, r: this.rules.storm.from, active: false },
      ended: !!ended,
      winner: typeof winner === 'number' ? winner : -1,
      teamWin: this.mode === 'coop' && winner === WINNER_TEAM,
      events: this._recentEvents,
      paused: this.paused,
      stale: this.stale,
      peerOffline: !!this.peerOffline,
      partnerGraceLeft: Math.max(0, Math.round(this.partnerGraceLeft)),
      connection: this.connection,
      latency: Math.round(this.latency),
      roomCode: this.roomCode,
      matchId: this.matchId,
    };
  }

  _emptyView(status) {
    return {
      status,
      mode: this.mode,
      role: this.role,
      selfId: this.selfId,
      names: this.names,
      phase: 'build',
      time: 0,
      timeLeft: this.rules.duration,
      buildLeft: this.rules.buildEnd,
      battleLeft: this.rules.duration - this.rules.buildEnd,
      self: null,
      enemy: null,
      ships: [],
      fish: [],
      bullets: [],
      bolts: [],
      fx: [],
      mines: [],
      waves: [],
      beams: [],
      pickups: [],
      boss: null,
      storm: { x: this.rules.arena.width / 2, y: this.rules.arena.height / 2, r: this.rules.storm.from, active: false },
      ended: false,
      winner: -1,
      teamWin: false,
      events: [],
      paused: this.paused,
      stale: this.stale,
      peerOffline: !!this.peerOffline,
      partnerGraceLeft: Math.max(0, Math.round(this.partnerGraceLeft)),
      connection: this.connection,
      latency: Math.round(this.latency),
      roomCode: this.roomCode,
      matchId: this.matchId,
    };
  }

  getView() {
    return this.view || this._emptyView(this.status);
  }

  _endSession(reason, extra = {}) {
    if (this.status === 'ended' || this.status === 'closed') return;
    this.status = 'closed';
    this.paused = true;
    this._emit('ended', { ended: false, reason, ...extra });
    this._emit('status', this.statusOf());
  }

  dispose() {
    for (const unsub of this._unsubs) {
      try { unsub(); } catch { /* ignore */ }
    }
    this._unsubs = [];
    this._listeners.clear();
  }
}

export function createOnlineSession(client, { names = null, map = null } = {}) {
  if (!client || !client.room) return null;
  const room = client.room;
  const list = names || room.players
    .slice()
    .sort((a, b) => a.id - b.id)
    .map((p) => p.name);
  return new PvpSession({
    client,
    mode: room.mode === 'coop' ? 'coop' : 'pvp',
    role: client.role,
    selfId: client.selfId,
    names: list,
    seed: room.code,
    map,
    local: false,
  });
}

export function createLocalSession({ seed = 'local', names = ['我', '训练木偶'], mode = 'pvp', rules = PVP_RULES, builds = null } = {}) {
  return new PvpSession({ client: null, role: 'host', selfId: 0, names, seed, mode, local: true, rules, builds });
}
