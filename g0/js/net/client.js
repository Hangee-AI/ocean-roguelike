

import {
  MSG, PROTOCOL_VERSION, RECONNECT_GRACE_MS, CLIENT_WATCHDOG_MS, ROOM_MODE,
  isValidRoomCode, normalizeRoomCode, normalizeRoomMode, sanitizeName, normalizePvpActions,
} from './protocol.js';
import { createTransport } from './transport.js';
import { createStorage, createTokenStorage } from './storage.js';


const TOKEN_KEY = 'nuchaogufan:pvp:token';
const NAME_KEY = 'nuchaogufan:pvp:name';
const LEGACY_TOKEN_KEY = 'ocean-roguelike:pvp:token';
const LEGACY_NAME_KEY = 'ocean-roguelike:pvp:name';
const PING_INTERVAL = 4000;
const RETRY_DELAYS = [300, 800, 1600, 2600, 4000];
const UPGRADE_MESSAGE = '客户端版本过旧，请升级小游戏后重试';


function defaultCallsign() {
  return `船长${1000 + Math.floor(Math.random() * 9000)}`;
}

export class NetClient {
  constructor({
    url,
    name = '',
    storage = null,
    tokenStorage = null,
    transportFactory = null,
    autoReconnect = true,
    pingInterval = PING_INTERVAL,
    watchdogMs = CLIENT_WATCHDOG_MS,
    protocolVersion = PROTOCOL_VERSION,
  } = {}) {
    this.url = url;
    this.storage = storage || createStorage();
    
    this.tokenStorage = tokenStorage || (storage ? storage : createTokenStorage());
    this.transportFactory = transportFactory;
    this.autoReconnect = autoReconnect;
    this.pingInterval = pingInterval;
    this.watchdogMs = watchdogMs;
    this.protocolVersion = protocolVersion;

    const legacyName = this.storage.get(LEGACY_NAME_KEY);
    const legacyToken = this.storage.get(LEGACY_TOKEN_KEY);
    const storedName = this.storage.get(NAME_KEY) || legacyName;
    if (name || storedName) {
      this.name = sanitizeName(name || storedName);
    } else {
      this.name = sanitizeName(defaultCallsign());
      this.storage.set(NAME_KEY, this.name);
    }
    this.token = this.tokenStorage.get(TOKEN_KEY) || legacyToken || null;
    
    if (!this.storage.get(NAME_KEY) && legacyName) this.storage.set(NAME_KEY, legacyName);
    if (!this.tokenStorage.get(TOKEN_KEY) && legacyToken) this.tokenStorage.set(TOKEN_KEY, legacyToken);

    this.transport = null;
    this._open = false;
    this.state = 'idle';           
    this.room = null;
    this.selfId = -1;
    this.role = null;              
    this.matchId = 0;
    this.latency = 0;
    this.serverTimeOffset = 0;
    this.lastError = null;
    this._fatalError = null;      
    this.lastSnapshotTick = -1;
    this.lastSnapshotSeq = -1;
    this.stats = { snapshots: 0, lost: 0, reconnects: 0, droppedSnapshots: 0, watchdogResets: 0 };

    this._listeners = new Map();
    this._retryTimer = null;
    this._pingTimer = null;
    this._watchdogTimer = null;
    this._lastRecvAt = 0;
    this._attempts = 0;
    this._expectResume = false;
    this._intentional = false;
    this._disposed = false;
  }

  
  get connected() {
    return this._open;
  }

  on(event, fn) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    const set = this._listeners.get(event);
    if (set) set.delete(fn);
  }

  emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(payload); } catch (err) { console.warn('[net] listener error', err); }
    }
  }

  status() {
    return {
      state: this.state,
      connected: this._open,
      room: this.room,
      selfId: this.selfId,
      role: this.role,
      matchId: this.matchId,
      latency: Math.round(this.latency),
      error: this.lastError,
      upgradeRequired: !!this._fatalError,
      stats: { ...this.stats },
    };
  }

  _setState(state) {
    if (this.state === state) { this.emit('status', this.status()); return; }
    this.state = state;
    this.emit('status', this.status());
  }

  
  connect() {
    if (this._disposed) return;
    if (this._fatalError) {
      this.lastError = this._fatalError;
      this._setState('offline');
      return;
    }
    if (this.transport) return;
    clearTimeout(this._retryTimer);
    this._retryTimer = null;
    this._intentional = false;
    this.lastError = null;
    this._setState(this.room ? 'reconnecting' : 'connecting');
    try {
      this.transport = createTransport(this.url, {
        onOpen: () => this._onOpen(),
        onMessage: (msg) => this._onMessage(msg),
        onClose: (info) => this._onClose(info),
        onError: () => {
          this.lastError = { code: 'transport', message: '连接错误' };
        },
      }, this.transportFactory);
    } catch (err) {
      this.lastError = { code: 'unsupported', message: String(err && err.message || err) };
      this._setState('offline');
      this.emit('error', this.lastError);
    }
  }

  retry() {
    this._attempts = 0;
    this._fatalError = null;
    this.lastError = null;
    this.connect();
  }

  _onOpen() {
    if (this._disposed) {
      try { if (this.transport) this.transport.close(1000, 'disposed'); } catch {  }
      return;
    }
    this._attempts = 0;
    this._open = true;
    this._lastRecvAt = Date.now();
    this._send({
      t: MSG.HELLO,
      version: this.protocolVersion,
      name: this.name,
      token: this.token || null,
    });
    this._startPing();
    this._startWatchdog();
    if (this.room) this._expectResume = true;
  }

  _onClose(info = {}) {
    this.transport = null;
    this._open = false;
    this._stopPing();
    this._stopWatchdog();
    if (this._disposed) {
      this._setState('closed');
      return;
    }
    
    if (!this._fatalError && info.code === 1008 && /upgrade|protocol/i.test(String(info.reason || ''))) {
      this._fatalError = {
        code: 'protocol-mismatch',
        message: UPGRADE_MESSAGE,
        action: 'upgrade-client',
      };
      this.lastError = this._fatalError;
      this.token = null;
      this.storage.remove(TOKEN_KEY);
      this.emit('error', this._fatalError);
    }
    if (this._fatalError) {
      this._setState('offline');
      return;
    }
    if (this._intentional) {
      this._setState('closed');
      return;
    }
    this._setState('reconnecting');
    if (!this.autoReconnect) {
      this._setState('offline');
      return;
    }
    const canResume = !!(this.token && (this.room || this._expectResume));
    const maxAttempts = canResume ? 99 : 3;
    if (this._attempts >= maxAttempts) {
      this._setState('offline');
      this.lastError = this.lastError || { code: 'offline', message: '无法连接联机服务器' };
      this.emit('error', this.lastError);
      return;
    }
    const delay = RETRY_DELAYS[Math.min(this._attempts, RETRY_DELAYS.length - 1)];
    this._attempts++;
    clearTimeout(this._retryTimer);
    this._retryTimer = setTimeout(() => this.connect(), delay);
  }

  _startPing() {
    this._stopPing();
    const tick = () => {
      this._send({ t: MSG.PING, c: Date.now() });
    };
    tick();
    this._pingTimer = setInterval(tick, this.pingInterval);
  }

  _stopPing() {
    if (this._pingTimer) clearInterval(this._pingTimer);
    this._pingTimer = null;
  }

  
  
  _startWatchdog() {
    this._stopWatchdog();
    const tick = Math.max(250, Math.min(2000, this.watchdogMs / 2));
    this._watchdogTimer = setInterval(() => {
      if (!this._open || this._disposed) return;
      if (Date.now() - this._lastRecvAt <= this.watchdogMs) return;
      this.stats.watchdogResets++;
      this._stopWatchdog();
      
      try {
        if (this.transport) this.transport.close(4000, 'heartbeat timeout');
      } catch {
        this._onClose();
      }
    }, tick);
  }

  _stopWatchdog() {
    if (this._watchdogTimer) clearInterval(this._watchdogTimer);
    this._watchdogTimer = null;
  }

  _send(msg) {
    if (!this.transport || !this._open) return false;
    try {
      this.transport.send(msg);
      return true;
    } catch {
      return false;
    }
  }

  
  _onMessage(msg) {
    if (this._disposed) return;
    this._lastRecvAt = Date.now();
    switch (msg.t) {
      case MSG.WELCOME: {
        const expectedResume = this._expectResume;
        this._expectResume = false;
        if (typeof msg.token === 'string') {
          this.token = msg.token;
          this.tokenStorage.set(TOKEN_KEY, msg.token);
        }
        this.serverTimeOffset = msg.serverTime - Date.now();
        this.emit('welcome', msg);
        if (expectedResume && !msg.resumed) {
          this._clearRoom();
          this.token = null;
          this.tokenStorage.remove(TOKEN_KEY);
          this._setState('lobby');
          this.emit('resumefailed', { message: '断线超过 30 秒，房间已释放' });
          return;
        }
        if (!this.room) this._setState('lobby');
        break;
      }
      case MSG.ROOM_CREATED:
      case MSG.ROOM_JOINED: {
        this.room = msg.room;
        this.selfId = msg.selfId;
        this.role = msg.role;
        this.matchId = msg.matchId || 0;
        this.lastSnapshotTick = -1;
        this.lastSnapshotSeq = -1;
        this.lastError = null;
        this.emit('room', {
          room: this.room, selfId: this.selfId, role: this.role, matchId: this.matchId, resumed: false,
        });
        this._setState(this.room ? (this.room.status || 'waiting') : 'lobby');
        break;
      }
      case MSG.ROOM_RESUMED: {
        this.room = msg.room;
        this.selfId = msg.selfId;
        this.role = msg.role;
        this.matchId = msg.matchId || 0;
        this._expectResume = false;
        this.lastSnapshotTick = -1;
        this.lastSnapshotSeq = -1;
        this.lastError = null;
        this.stats.reconnects++;
        this.emit('room', {
          room: this.room, selfId: this.selfId, role: this.role, matchId: this.matchId, resumed: true,
        });
        this._setState(this.room ? (this.room.status || 'waiting') : 'lobby');
        break;
      }
      case MSG.ROOM_STATE: {
        if (typeof msg.room.matchId === 'number' && msg.room.matchId !== this.matchId) {
          
          this.lastSnapshotTick = -1;
          this.lastSnapshotSeq = -1;
        }
        this.room = msg.room;
        if (typeof msg.room.matchId === 'number') this.matchId = msg.room.matchId;
        this.emit('roomstate', msg.room);
        this._setState(this.room ? (this.room.status || this.state) : 'lobby');
        break;
      }
      case MSG.PEER:
        this.emit('peer', msg);
        break;
      case MSG.ROOM_LISTING:
        this.emit('rooms', msg);
        break;
      case MSG.ROOM_STARTED:
      case MSG.ROOM_REMATCHED: {
        
        if (typeof msg.matchId === 'number') this.matchId = msg.matchId;
        this.lastSnapshotTick = -1;
        this.lastSnapshotSeq = -1;
        this.emit('match', {
          code: msg.code,
          matchId: this.matchId,
          rematch: msg.t === MSG.ROOM_REMATCHED,
          seats: msg.seats,
        });
        break;
      }
      case MSG.SNAPSHOT: {
        
        if (typeof msg.matchId === 'number' && this.matchId && msg.matchId !== this.matchId) {
          this.stats.droppedSnapshots++;
          break;
        }
        if (typeof msg.seq === 'number' && msg.seq <= this.lastSnapshotSeq) {
          this.stats.droppedSnapshots++;
          break;
        }
        this.stats.snapshots++;
        if (this.lastSnapshotTick >= 0 && msg.tick > this.lastSnapshotTick + 1) {
          this.stats.lost += msg.tick - this.lastSnapshotTick - 1;
        }
        if (typeof msg.tick === 'number') this.lastSnapshotTick = Math.max(this.lastSnapshotTick, msg.tick);
        if (typeof msg.seq === 'number') this.lastSnapshotSeq = msg.seq;
        this.emit('snapshot', msg);
        break;
      }
      case MSG.INPUT:
        this.emit('input', msg);
        break;
      case MSG.PONG: {
        const now = Date.now();
        const rtt = now - Number(msg.c);
        if (Number.isFinite(rtt) && rtt >= 0 && rtt < 10000) {
          this.latency = this.latency ? this.latency * 0.7 + rtt * 0.3 : rtt;
          this.serverTimeOffset = msg.serverTime - (now - rtt / 2);
        }
        this.emit('latency', Math.round(this.latency));
        break;
      }
      case MSG.ROOM_CLOSED: {
        
        this.emit('roomclosed', msg);
        this._clearRoom();
        this._setState('lobby');
        break;
      }
      case MSG.ERROR: {
        this.lastError = msg;
        if (msg.code === 'protocol-mismatch') {
          
          this._fatalError = msg;
          this._open = false;
          this._stopPing();
          this._stopWatchdog();
          this._setState('offline');
        }
        this.emit('error', msg);
        if (msg.code === 'bad-token' || msg.code === 'protocol-mismatch') {
          this.token = null;
          this.tokenStorage.remove(TOKEN_KEY);
        }
        if (msg.code === 'protocol-mismatch' && this.transport) {
          try {
            this.transport.close(1008, 'upgrade client');
          } catch {
            this._onClose({ code: 1008, reason: 'upgrade client' });
          }
        }
        break;
      }
      default:
        break;
    }
  }

  _clearRoom() {
    this.room = null;
    this.selfId = -1;
    this.role = null;
    this.matchId = 0;
    this.lastSnapshotTick = -1;
    this.lastSnapshotSeq = -1;
    this.emit('room', null);
  }

  
  setName(name) {
    this.name = sanitizeName(name, this.name);
    this.storage.set(NAME_KEY, this.name);
  }

  createRoom(mode = ROOM_MODE.PVP) {
    if (!this._open) { this._offlineError(); return false; }
    return this._send({ t: MSG.ROOM_CREATE, name: this.name, mode: normalizeRoomMode(mode) });
  }

  joinRoom(code) {
    if (!this._open) { this._offlineError(); return false; }
    const normalized = normalizeRoomCode(code);
    if (!isValidRoomCode(normalized)) {
      this.lastError = { code: 'invalid-code', message: '请输入 6 位房号' };
      this.emit('error', this.lastError);
      return false;
    }
    return this._send({ t: MSG.ROOM_JOIN, code: normalized, name: this.name });
  }

  
  listRooms() {
    if (!this._open) { this._offlineError(); return false; }
    return this._send({ t: MSG.ROOM_LIST });
  }

  
  quickMatch(mode = ROOM_MODE.PVP) {
    if (!this._open) { this._offlineError(); return false; }
    return this._send({ t: MSG.ROOM_QUICK, mode: normalizeRoomMode(mode), name: this.name });
  }

  leaveRoom() {
    if (!this.transport) {
      this._clearRoom();
      this._setState('lobby');
      return;
    }
    this._send({ t: MSG.ROOM_LEAVE });
    this._clearRoom();
    this._setState('lobby');
  }

  startMatch() {
    if (!this._open) { this._offlineError(); return false; }
    return this._send({ t: MSG.ROOM_START });
  }

  
  rematch(matchId = this.matchId) {
    if (!this._open) { this._offlineError(); return false; }
    if (!this.room) {
      this.lastError = { code: 'not-in-room', message: '不在房间中' };
      this.emit('error', this.lastError);
      return false;
    }
    return this._send({ t: MSG.ROOM_REMATCH, matchId });
  }

  sendInput(seq, dir, matchId = this.matchId, build = null, acts = null) {
    if (!this._open || !this.room) return false;
    const msg = { t: MSG.INPUT, seq, dir, matchId, at: Date.now() };
    if (build) msg.build = build;
    const a = normalizePvpActions(acts);
    if (a.length) msg.acts = a;
    return this._send(msg);
  }

  sendSnapshot(tick, data, matchId = this.matchId) {
    if (!this._open || !this.room) return false;
    return this._send({ t: MSG.SNAPSHOT, tick, matchId, data });
  }

  _offlineError() {
    this.lastError = { code: 'offline', message: '尚未连接服务器' };
    this.emit('error', this.lastError);
  }

  reconnectGraceMs() {
    return RECONNECT_GRACE_MS;
  }

  dispose() {
    this._disposed = true;
    this._intentional = true;
    clearTimeout(this._retryTimer);
    this._retryTimer = null;
    this._stopPing();
    this._stopWatchdog();
    if (this.transport) {
      this.transport.close(1000, 'client dispose');
      this.transport = null;
    }
    this._open = false;
    this._setState('closed');
  }
}
