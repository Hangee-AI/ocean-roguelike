// 联机协议（客户端 / 服务端共享的唯一真相）
// 设计约束（发售路线图 §5）：JSON 消息、房主权威、20Hz 快照、30Hz 输入、30s 断线保留。
// 本文件必须保持纯数据/纯函数：不得引用 tt / window / node 内置模块，浏览器、小游戏、Node 服务端共用。

export const PROTOCOL_VERSION = 1;

// 采样率（H=Hz）
export const TICK_RATE = 30;              // 主机权威模拟步进
export const SNAPSHOT_RATE = 20;          // 主机 → 客机快照
export const INPUT_RATE = 30;             // 客机 → 主机输入
export const INTERP_DELAY_MS = 100;       // 客机插值延迟（抗抖动缓冲）
export const RECONNECT_GRACE_MS = 30000;  // 断线保留 30s
export const CLIENT_WATCHDOG_MS = 12000;  // 客户端 12s 收不到任何消息则主动重连
export const MAX_PLAYERS = 2;
export const ROOM_CODE_LEN = 6;
export const MAX_PAYLOAD_BYTES = 256 * 1024;
export const MAX_NAME_LEN = 12;

// 消息类型：客户端 → 服务端
export const MSG = {
  HELLO: 'hello',
  ROOM_CREATE: 'room/create',
  ROOM_JOIN: 'room/join',
  ROOM_LEAVE: 'room/leave',
  ROOM_START: 'room/start',     // 房主开始第一局（兼容旧版重开）
  ROOM_REMATCH: 'room/rematch', // 房主结算后重开：保持房号/座位，matchId+1
  ROOM_LIST: 'room/list',       // 大厅房间列表
  ROOM_QUICK: 'room/quick',     // 快速匹配（有房加入，无房建房）
  INPUT: 'input',               // 客机 → 服务端 → 主机
  SNAPSHOT: 'snapshot',         // 主机 → 服务端 → 客机
  PING: 'ping',
  // 服务端 → 客户端
  WELCOME: 'welcome',
  ROOM_CREATED: 'room/created',
  ROOM_JOINED: 'room/joined',
  ROOM_STATE: 'room/state',
  ROOM_STARTED: 'room-started',   // 第一局开始（含 matchId/seats）
  ROOM_REMATCHED: 'room-rematched', // 重开成功（含 matchId/seats）
  ROOM_RESUMED: 'room/resumed',
  ROOM_CLOSED: 'room/closed',
  ROOM_LISTING: 'room/listing', // 房间列表结果
  PEER: 'room/peer',
  PONG: 'pong',
  ERROR: 'error',
};

export const ROOM_STATUS = {
  WAITING: 'waiting',
  PLAYING: 'playing',
  ENDED: 'ended',
};

// 房间玩法：pvp = 互为对手；coop = 双人合作清图
export const ROOM_MODE = {
  PVP: 'pvp',
  COOP: 'coop',
};

export function normalizeRoomMode(mode) {
  return mode === ROOM_MODE.COOP ? ROOM_MODE.COOP : ROOM_MODE.PVP;
}

export const PEER_EVENT = {
  JOIN: 'join',
  LEAVE: 'leave',
  DISCONNECT: 'disconnect',
  RECONNECT: 'reconnect',
};

export const ERR = {
  BAD_MESSAGE: 'bad-message',
  BAD_TOKEN: 'bad-token',
  NOT_IN_ROOM: 'not-in-room',
  ALREADY_IN_ROOM: 'already-in-room',
  ROOM_NOT_FOUND: 'room-not-found',
  ROOM_FULL: 'room-full',
  ROOM_STARTED: 'room-started',
  NOT_HOST: 'not-host',
  HOST_ONLY: 'host-only',
  GUEST_ONLY: 'guest-only',
  INVALID_CODE: 'invalid-code',
  NAME_INVALID: 'name-invalid',
  NEED_PLAYER: 'need-player',
  PEER_OFFLINE: 'peer-offline',
  MATCH_NOT_STARTED: 'match-not-started',
  PROTOCOL_MISMATCH: 'protocol-mismatch',
  RATE_LIMITED: 'rate-limited',
  ROOM_CLOSED: 'room-closed',
};

export function message(type, payload) {
  return payload ? { t: type, ...payload } : { t: type };
}

// 6 位纯数字房号（路线图 §5）
export function isValidRoomCode(code) {
  return typeof code === 'string' && /^\d{6}$/.test(code);
}

export function normalizeRoomCode(input) {
  const s = String(input == null ? '' : input).replace(/\D/g, '').slice(0, ROOM_CODE_LEN);
  return s.length === ROOM_CODE_LEN ? s : null;
}

// 昵称只用于展示，去掉控制字符并限长
export function sanitizeName(name, fallback = '船长') {
  if (typeof name !== 'string') return fallback;
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_NAME_LEN);
  return clean || fallback;
}

// 输入方向归一：客户端摇杆数据不可信，服务端/主机都要再夹一次
export function normalizeDir(dir) {
  let x = dir && Number(dir.x);
  let y = dir && Number(dir.y);
  if (!Number.isFinite(x)) x = 0;
  if (!Number.isFinite(y)) y = 0;
  const d = Math.hypot(x, y);
  if (d > 1) { x /= d; y /= d; }
  return { x, y };
}

// 构筑遥测：仅用于 UI 展示，服务端夹紧字段防止伪造/超包
export function normalizeBuild(build) {
  if (!build || typeof build !== 'object') return null;
  const lv = (v) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.max(0, Math.min(9, n)) : 0;
  };
  const weapons = {};
  const passives = {};
  if (build.weapons && typeof build.weapons === 'object') {
    for (const k of Object.keys(build.weapons).slice(0, 8)) {
      const n = lv(build.weapons[k]);
      if (n > 0 && typeof k === 'string') weapons[k.slice(0, 24)] = n;
    }
  }
  if (build.passives && typeof build.passives === 'object') {
    for (const k of Object.keys(build.passives).slice(0, 8)) {
      const n = lv(build.passives[k]);
      if (n > 0 && typeof k === 'string') passives[k.slice(0, 24)] = n;
    }
  }
  const evolved = Array.isArray(build.evolved)
    ? build.evolved.filter((s) => typeof s === 'string').slice(0, 8).map((s) => s.slice(0, 24))
    : [];
  const level = Math.max(1, Math.min(99, Math.round(Number(build.level)) || 1));
  return { level, weapons, passives, evolved };
}

// 竞技场 2.0 动作：客机只传卡序号/刷新位，武器 id 与数值全部由主机生成
export function normalizePvpAction(act) {
  if (!act || typeof act !== 'object') return null;
  const k = act.k === 'p' || act.k === 'r' ? act.k : null;
  const c = Math.round(Number(act.c));
  const i = Math.round(Number(act.i));
  if (!k || !Number.isFinite(c) || c < 0 || !Number.isFinite(i) || i < 0 || i > 2) return null;
  return { k, c, i };
}

export function normalizePvpActions(acts) {
  if (!Array.isArray(acts)) return [];
  return acts.slice(0, 2).map(normalizePvpAction).filter(Boolean);
}

// 客机输入包：seq 单调递增，主机用于丢弃迟到包
export function makeInput(seq, dir, clientTime, build = null, acts = null) {
  const out = {
    seq: Number(seq) | 0,
    dir: normalizeDir(dir),
    at: Number.isFinite(clientTime) ? clientTime : 0,
  };
  const b = normalizeBuild(build);
  if (b) out.build = b;
  const a = normalizePvpActions(acts);
  if (a.length) out.acts = a;
  return out;
}

// 主机快照包：data 由 PvP 模拟器定义（见 js/pvp/sim.js），服务端只转发不解析内容
export function makeSnapshot(tick, data) {
  return { tick: Number(tick) | 0, data };
}

// 统一的结果判定（供 UI 使用）：winner 为玩家下标，-1 表示平局
export function outcomeText(winner, selfId, names) {
  if (winner === -1) return '平局';
  if (winner === selfId) return '胜利';
  const loser = names && names[winner] ? names[winner] : `P${winner + 1}`;
  return `败给了 ${loser}`;
}
