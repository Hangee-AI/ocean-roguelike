// 房间服务：建房 / 加入 / 开局 / 转发 / 心跳在线状态 / 30s 断线保留与令牌重连
// 职责边界（路线图 §5）：服务器只做房间管理与消息转发，不做游戏逻辑；
// 房主（seat 0）权威计算并下发快照，客机（seat 1）上报输入。
import crypto from 'node:crypto';
import {
  MSG, ERR, PEER_EVENT, ROOM_STATUS, ROOM_MODE, PROTOCOL_VERSION,
  RECONNECT_GRACE_MS, MAX_PLAYERS, ROOM_CODE_LEN,
  isValidRoomCode, sanitizeName, normalizeDir, normalizeRoomMode as normalizeMode, normalizeBuild,
  normalizePvpActions, message,
} from '../../js/net/protocol.js';

const MAX_MESSAGE_CHARS = 64 * 1024;
const MAX_SNAPSHOT_CHARS = 96 * 1024;
const RATE_LIMIT_PER_SEC = 200;

export class RoomHub {
  constructor({
    graceMs = RECONNECT_GRACE_MS,
    now = Date.now,
    logger = console,
    maxRooms = 500,
  } = {}) {
    this.graceMs = graceMs;
    this.now = now;
    this.logger = logger;
    this.maxRooms = maxRooms;
    this.rooms = new Map();     // code -> room
    this.sessions = new Map();  // token -> player（重连凭证）
    this.stats = { connections: 0, roomsCreated: 0, roomsClosed: 0, resumes: 0, rematches: 0 };
  }

  attach(conn) {
    const player = {
      conn,
      token: crypto.randomBytes(18).toString('hex'),
      name: '船长',
      hello: false,
      roomCode: null,
      seat: -1,
      connected: true,
      graceUntil: 0,
      lastActive: this.now(),
      _rateAt: this.now(),
      _rateN: 0,
    };
    this.sessions.set(player.token, player);
    this.stats.connections++;
    conn.on('message', (raw) => this._onRaw(player, raw));
    conn.on('close', () => this._onClose(player));
    return player;
  }

  // ── 消息入口 ────────────────────────────────────────────────
  _onRaw(player, raw) {
    if (raw.length > MAX_MESSAGE_CHARS) {
      this._fail(player, ERR.BAD_MESSAGE, '消息过大');
      return;
    }
    if (!this._rateOk(player)) {
      this._fail(player, ERR.RATE_LIMITED, '消息过于频繁');
      return;
    }
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      this._fail(player, ERR.BAD_MESSAGE, 'JSON 解析失败');
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') {
      this._fail(player, ERR.BAD_MESSAGE, '消息缺少类型');
      return;
    }
    player.lastActive = this.now();
    switch (msg.t) {
      case MSG.HELLO: this._hello(player, msg); break;
      case MSG.ROOM_CREATE: this._create(player, msg); break;
      case MSG.ROOM_JOIN: this._join(player, msg); break;
      case MSG.ROOM_LIST: this._list(player); break;
      case MSG.ROOM_QUICK: this._quick(player, msg); break;
      case MSG.ROOM_LEAVE: this._leave(player, 'leave'); break;
      case MSG.ROOM_START: this._start(player); break;
      case MSG.ROOM_REMATCH: this._rematch(player, msg); break;
      case MSG.INPUT: this._input(player, msg); break;
      case MSG.SNAPSHOT: this._snapshot(player, msg); break;
      case MSG.PING: this._send(player, message(MSG.PONG, { c: msg.c, serverTime: this.now() })); break;
      default: this._fail(player, ERR.BAD_MESSAGE, `未知消息 ${msg.t}`);
    }
  }

  _rateOk(player) {
    const now = this.now();
    if (now - player._rateAt >= 1000) {
      player._rateAt = now;
      player._rateN = 0;
    }
    player._rateN++;
    return player._rateN <= RATE_LIMIT_PER_SEC;
  }

  _hello(player, msg) {
    if (msg.version !== PROTOCOL_VERSION) {
      this._fail(player, ERR.PROTOCOL_MISMATCH, `协议版本需为 ${PROTOCOL_VERSION}`);
      this._close(player, 1008, 'protocol mismatch');
      return;
    }
    if (player.hello) {
      this._fail(player, ERR.BAD_MESSAGE, '重复 hello');
      return;
    }
    const token = typeof msg.token === 'string' ? msg.token.trim() : '';
    const existing = token ? this.sessions.get(token) : null;

    if (existing && existing !== player) {
      if (existing.connected) {
        this._fail(player, ERR.BAD_TOKEN, '该断线凭证正在其他连接使用');
        this._close(player, 1008, 'token in use');
        return;
      }
      const room = existing.roomCode ? this.rooms.get(existing.roomCode) : null;
      const withinGrace = !existing.graceUntil || this.now() < existing.graceUntil;
      if (room && withinGrace) {
        this._resume(player, existing, room);
        return;
      }
      // 凭证已过期 / 房间已不存在：回收旧会话，当前连接按新玩家处理
      this.sessions.delete(existing.token);
      existing.roomCode = null;
      existing.seat = -1;
    }

    player.hello = true;
    player.name = sanitizeName(msg.name);
    this._send(player, message(MSG.WELCOME, {
      token: player.token,
      name: player.name,
      version: PROTOCOL_VERSION,
      serverTime: this.now(),
      resumed: false,
    }));
  }

  // 断线重连：把新连接接管到旧会话上，保留座位、房号与对局
  _resume(connPlayer, oldPlayer, room) {
    const peer = room.players[1 - oldPlayer.seat];
    oldPlayer.connected = false;
    oldPlayer.conn = null;

    connPlayer.token = oldPlayer.token;
    connPlayer.name = oldPlayer.name;
    connPlayer.hello = true;
    connPlayer.roomCode = oldPlayer.roomCode;
    connPlayer.seat = oldPlayer.seat;
    connPlayer.connected = true;
    connPlayer.graceUntil = 0;
    this.sessions.set(connPlayer.token, connPlayer);
    room.players[oldPlayer.seat] = connPlayer;

    this.stats.resumes++;
    this._send(connPlayer, message(MSG.ROOM_RESUMED, {
      room: this._publicRoom(room),
      selfId: connPlayer.seat,
      role: connPlayer.seat === 0 ? 'host' : 'guest',
      token: connPlayer.token,
      matchId: room.matchId,
      serverTime: this.now(),
    }));
    // 客机重连：立即补发最近一帧快照，避免黑屏等下一帧
    if (connPlayer.seat === 1 && room.lastSnapshot) {
      this._send(connPlayer, { ...room.lastSnapshot, catchup: true });
    }
    if (peer && peer.connected) {
      this._send(peer, message(MSG.PEER, {
        event: PEER_EVENT.RECONNECT,
        playerId: connPlayer.seat,
        name: connPlayer.name,
      }));
    }
    this._broadcastRoomState(room);
  }

  // ── 房间操作 ────────────────────────────────────────────────
  _create(player, msg) {
    if (!player.hello) { this._fail(player, ERR.BAD_MESSAGE, '先发送 hello'); return; }
    if (player.roomCode) { this._fail(player, ERR.ALREADY_IN_ROOM, '已在房间中'); return; }
    if (this.rooms.size >= this.maxRooms) { this._fail(player, ERR.ROOM_FULL, '服务器房间已满'); return; }
    if (msg.name) player.name = sanitizeName(msg.name, player.name);

    const code = this._newCode();
    const mode = normalizeMode(msg.mode);
    const room = {
      code,
      mode,
      status: ROOM_STATUS.WAITING,
      matchId: 0,
      createdAt: this.now(),
      players: [player, null],
      lastSnapshot: null,
    };
    player.roomCode = code;
    player.seat = 0;
    this.rooms.set(code, room);
    this.stats.roomsCreated++;
    this._send(player, message(MSG.ROOM_CREATED, {
      code,
      mode,
      selfId: 0,
      role: 'host',
      room: this._publicRoom(room),
      matchId: 0,
    }));
    this._broadcastRoomState(room);
    this.logger.log?.(`[room] 创建 ${code} (${mode}) by ${player.name}`);
  }

  _join(player, msg) {
    if (!player.hello) { this._fail(player, ERR.BAD_MESSAGE, '先发送 hello'); return; }
    if (player.roomCode) { this._fail(player, ERR.ALREADY_IN_ROOM, '已在房间中'); return; }
    if (!isValidRoomCode(msg.code)) { this._fail(player, ERR.INVALID_CODE, '房号需为 6 位数字'); return; }
    const room = this.rooms.get(msg.code);
    if (!room) { this._fail(player, ERR.ROOM_NOT_FOUND, '房间不存在或已关闭'); return; }
    if (room.status !== ROOM_STATUS.WAITING) { this._fail(player, ERR.ROOM_STARTED, '对局已开始'); return; }
    if (room.players.filter(Boolean).length >= MAX_PLAYERS) { this._fail(player, ERR.ROOM_FULL, '房间已满'); return; }
    if (msg.name) player.name = sanitizeName(msg.name, player.name);

    room.players[1] = player;
    player.roomCode = room.code;
    player.seat = 1;
    this._send(player, message(MSG.ROOM_JOINED, {
      code: room.code,
      selfId: 1,
      role: 'guest',
      room: this._publicRoom(room),
      matchId: room.matchId,
    }));
    this._send(room.players[0], message(MSG.PEER, {
      event: PEER_EVENT.JOIN,
      playerId: 1,
      name: player.name,
    }));
    this._broadcastRoomState(room);
    this.logger.log?.(`[room] ${player.name} 加入 ${room.code}`);
  }

  // 大厅房间列表：只返回等待中、房主在线、仍有空位的房间，按创建时间倒序，最多 50 间
  _list(player) {
    if (!player.hello) { this._fail(player, ERR.BAD_MESSAGE, '先发送 hello'); return; }
    const rooms = [];
    for (const room of this.rooms.values()) {
      if (room.status !== ROOM_STATUS.WAITING) continue;
      if (room.players.filter(Boolean).length >= MAX_PLAYERS) continue;
      const host = room.players[0];
      if (!host || !host.connected) continue;
      rooms.push(this._publicRoom(room));
    }
    rooms.sort((a, b) => b.createdAt - a.createdAt);
    this._send(player, message(MSG.ROOM_LISTING, {
      rooms: rooms.slice(0, 50),
      serverTime: this.now(),
    }));
  }

  // 快速匹配：同模式等待房优先加入，无房则按该模式建房
  _quick(player, msg) {
    if (!player.hello) { this._fail(player, ERR.BAD_MESSAGE, '先发送 hello'); return; }
    if (player.roomCode) { this._fail(player, ERR.ALREADY_IN_ROOM, '已在房间中'); return; }
    const mode = normalizeMode(msg.mode);
    const target = [...this.rooms.values()].find((room) =>
      (room.mode || ROOM_MODE.PVP) === mode &&
      room.status === ROOM_STATUS.WAITING &&
      room.players.filter(Boolean).length < MAX_PLAYERS &&
      room.players[0] && room.players[0].connected
    );
    if (target) this._join(player, { code: target.code, name: msg.name });
    else this._create(player, { mode, name: msg.name });
  }

  _leave(player, reason) {
    const room = player.roomCode ? this.rooms.get(player.roomCode) : null;
    if (!room) {
      player.roomCode = null;
      player.seat = -1;
      return;
    }
    const seat = player.seat;
    player.roomCode = null;
    player.seat = -1;
    player.graceUntil = 0;

    if (seat === 0) {
      this._closeRoom(room, reason === 'leave' ? 'host-left' : reason);
      return;
    }
    room.players[1] = null;
    room.status = ROOM_STATUS.WAITING;
    room.lastSnapshot = null;
    const host = room.players[0];
    if (host) {
      if (host.connected) {
        this._send(host, message(MSG.PEER, { event: PEER_EVENT.LEAVE, playerId: 1, name: player.name }));
      }
      this._broadcastRoomState(room);
    } else {
      this.rooms.delete(room.code);
    }
    this.logger.log?.(`[room] ${player.name} 离开 ${room.code}`);
  }

  _start(player) {
    const room = player.roomCode ? this.rooms.get(player.roomCode) : null;
    if (!room) { this._fail(player, ERR.NOT_IN_ROOM, '不在房间中'); return; }
    if (player.seat !== 0) { this._fail(player, ERR.NOT_HOST, '只有房主可以开始'); return; }
    const guest = room.players[1];
    if (!guest) { this._fail(player, ERR.NEED_PLAYER, '等待对手加入'); return; }
    if (!guest.connected) { this._fail(player, ERR.PEER_OFFLINE, '对手尚未连接'); return; }

    // 允许对局结束后由房主直接重开：matchId 递增，双方据此重置本局状态
    room.status = ROOM_STATUS.PLAYING;
    room.matchId += 1;
    room.lastSnapshot = null;
    this._broadcastRoomState(room);
    this.logger.log?.(`[room] ${room.code} 第 ${room.matchId} 局开始`);
  }

  _rematch(player, msg) {
    const room = player.roomCode ? this.rooms.get(player.roomCode) : null;
    if (!room) { this._fail(player, ERR.NOT_IN_ROOM, '不在房间中'); return; }
    if (player.seat !== 0) { this._fail(player, ERR.NOT_HOST, '只有房主可以重开'); return; }
    // 丢弃连点/迟到请求：客户端携带的局号必须等于服务端当前局号
    if (Number(msg.matchId) !== room.matchId) return;
    const before = room.matchId;
    this._start(player);
    if (room.matchId === before + 1) this.stats.rematches++;
  }

  _input(player, msg) {
    const room = player.roomCode ? this.rooms.get(player.roomCode) : null;
    if (!room) { this._fail(player, ERR.NOT_IN_ROOM, '不在房间中'); return; }
    if (player.seat !== 1) { this._fail(player, ERR.GUEST_ONLY, '只有客机上报输入'); return; }
    const host = room.players[0];
    if (!host || !host.connected) return; // 房主掉线：输入丢弃，等待重连
    const payload = {
      seq: Number(msg.seq) | 0,
      dir: normalizeDir(msg.dir),
      at: Number.isFinite(msg.at) ? msg.at : 0,
      from: 1,
    };
    // 构筑遥测（等级/武器/被动/进化）只转发给房主做 HUD 展示，不进任何判定
    const build = normalizeBuild(msg.build);
    if (build) payload.build = build;
    // 竞技场 2.0：只转发“选卡/刷新”序号，服务端不解析卡池与数值
    const acts = normalizePvpActions(msg.acts);
    if (acts.length) payload.acts = acts;
    this._send(host, message(MSG.INPUT, payload));
  }

  _snapshot(player, msg) {
    const room = player.roomCode ? this.rooms.get(player.roomCode) : null;
    if (!room) { this._fail(player, ERR.NOT_IN_ROOM, '不在房间中'); return; }
    if (player.seat !== 0) { this._fail(player, ERR.HOST_ONLY, '只有房主下发快照'); return; }
    if (!msg.data || typeof msg.data !== 'object') { this._fail(player, ERR.BAD_MESSAGE, '快照格式错误'); return; }
    const encoded = JSON.stringify(msg.data);
    if (encoded.length > MAX_SNAPSHOT_CHARS) { this._fail(player, ERR.BAD_MESSAGE, '快照过大'); return; }
    const snap = {
      t: MSG.SNAPSHOT,
      from: 0,
      tick: Number(msg.tick) | 0,
      data: msg.data,
      serverTime: this.now(),
    };
    room.lastSnapshot = snap;
    const guest = room.players[1];
    if (guest && guest.connected) this._send(guest, snap);
  }

  // ── 连接生命周期 ────────────────────────────────────────────
  _onClose(player) {
    if (!player.connected) return;
    player.connected = false;
    player.conn = null;

    const room = player.roomCode ? this.rooms.get(player.roomCode) : null;
    if (!room || room.players[player.seat] !== player) {
      this.sessions.delete(player.token);
      return;
    }
    player.graceUntil = this.now() + this.graceMs;
    const peer = room.players[1 - player.seat];
    if (peer && peer.connected) {
      this._send(peer, message(MSG.PEER, {
        event: PEER_EVENT.DISCONNECT,
        playerId: player.seat,
        name: player.name,
        graceMs: this.graceMs,
      }));
    }
    this._broadcastRoomState(room);
    this.logger.log?.(`[room] ${room.code} ${player.name} 断线，保留 ${Math.round(this.graceMs / 1000)}s`);
  }

  // 定时清理：断线保留到期、空房间回收
  sweep() {
    const now = this.now();
    for (const room of [...this.rooms.values()]) {
      for (const player of [...room.players]) {
        if (!player || player.connected || !player.graceUntil || now < player.graceUntil) continue;
        this._expire(player, room);
        if (!this.rooms.has(room.code)) break;
      }
      if (this.rooms.has(room.code) && !room.players.some((p) => p && p.connected)) {
        // 双方都不在线且都已无保留期限：回收
        const pending = room.players.some((p) => p && p.graceUntil > now);
        if (!pending) this._closeRoom(room, 'abandoned');
      }
    }
  }

  _expire(player, room) {
    player.graceUntil = 0;
    player.connected = false;
    if (player.seat === 0) {
      this._closeRoom(room, 'host-timeout');
      this.sessions.delete(player.token);
      player.roomCode = null;
      player.seat = -1;
      this.logger.log?.(`[room] ${room.code} 房主重连超时，房间关闭`);
      return;
    }
    this.sessions.delete(player.token);
    player.roomCode = null;
    player.seat = -1;
    room.players[1] = null;
    room.status = ROOM_STATUS.WAITING;
    room.lastSnapshot = null;
    const host = room.players[0];
    if (host && host.connected) {
      this._send(host, message(MSG.PEER, {
        event: PEER_EVENT.LEAVE,
        playerId: 1,
        name: player.name,
        reason: 'timeout',
      }));
      this._broadcastRoomState(room);
    }
    this.logger.log?.(`[room] ${room.code} 客机重连超时，座位释放`);
  }

  _closeRoom(room, reason) {
    for (const p of room.players) {
      if (!p) continue;
      p.roomCode = null;
      p.seat = -1;
      p.graceUntil = 0;
      if (p.connected) this._send(p, message(MSG.ROOM_CLOSED, { reason }));
    }
    this.rooms.delete(room.code);
    this.stats.roomsClosed++;
    this.logger.log?.(`[room] ${room.code} 关闭 (${reason})`);
  }

  _newCode() {
    for (let i = 0; i < 50; i++) {
      const code = String(100000 + crypto.randomInt(0, 900000)).padStart(ROOM_CODE_LEN, '0');
      if (!this.rooms.has(code)) return code;
    }
    // 极端情况兜底：从 100000 顺序找空位
    for (let n = 100000; n < 1000000; n++) {
      const code = String(n);
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('房号耗尽');
  }

  // ── 辅助 ────────────────────────────────────────────────────
  _publicRoom(room) {
    return {
      code: room.code,
      mode: room.mode || ROOM_MODE.PVP,
      status: room.status,
      matchId: room.matchId,
      createdAt: room.createdAt,
      players: room.players.filter(Boolean).map((p) => ({
        id: p.seat,
        name: p.name,
        role: p.seat === 0 ? 'host' : 'guest',
        connected: p.connected,
      })),
    };
  }

  _broadcastRoomState(room) {
    const msg = message(MSG.ROOM_STATE, { room: this._publicRoom(room) });
    for (const p of room.players) {
      if (p && p.connected) this._send(p, msg);
    }
  }

  _send(player, msg) {
    if (!player || !player.connected || !player.conn) return;
    player.conn.sendJson(msg);
  }

  _fail(player, code, detail) {
    this._send(player, message(MSG.ERROR, { code, message: detail }));
  }

  _close(player, code, reason) {
    if (player.conn) player.conn.close(code, reason);
  }

  summary() {
    let players = 0;
    for (const room of this.rooms.values()) players += room.players.filter(Boolean).length;
    return {
      rooms: this.rooms.size,
      players,
      sessions: this.sessions.size,
      maxRooms: this.maxRooms,
      ...this.stats,
    };
  }
}
