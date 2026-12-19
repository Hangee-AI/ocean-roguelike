



export const PROTOCOL_VERSION = 1;


export const TICK_RATE = 30;              
export const SNAPSHOT_RATE = 20;          
export const INPUT_RATE = 30;             
export const INTERP_DELAY_MS = 100;       
export const RECONNECT_GRACE_MS = 30000;  
export const CLIENT_WATCHDOG_MS = 12000;  
export const MAX_PLAYERS = 2;
export const ROOM_CODE_LEN = 6;
export const MAX_PAYLOAD_BYTES = 256 * 1024;
export const MAX_NAME_LEN = 12;


export const MSG = {
  HELLO: 'hello',
  ROOM_CREATE: 'room/create',
  ROOM_JOIN: 'room/join',
  ROOM_LEAVE: 'room/leave',
  ROOM_START: 'room/start',     
  ROOM_REMATCH: 'room/rematch', 
  ROOM_LIST: 'room/list',       
  ROOM_QUICK: 'room/quick',     
  INPUT: 'input',               
  SNAPSHOT: 'snapshot',         
  PING: 'ping',
  
  WELCOME: 'welcome',
  ROOM_CREATED: 'room/created',
  ROOM_JOINED: 'room/joined',
  ROOM_STATE: 'room/state',
  ROOM_STARTED: 'room-started',   
  ROOM_REMATCHED: 'room-rematched', 
  ROOM_RESUMED: 'room/resumed',
  ROOM_CLOSED: 'room/closed',
  ROOM_LISTING: 'room/listing', 
  PEER: 'room/peer',
  PONG: 'pong',
  ERROR: 'error',
};

export const ROOM_STATUS = {
  WAITING: 'waiting',
  PLAYING: 'playing',
  ENDED: 'ended',
};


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


export function isValidRoomCode(code) {
  return typeof code === 'string' && /^\d{6}$/.test(code);
}

export function normalizeRoomCode(input) {
  const s = String(input == null ? '' : input).replace(/\D/g, '').slice(0, ROOM_CODE_LEN);
  return s.length === ROOM_CODE_LEN ? s : null;
}


export function sanitizeName(name, fallback = '船长') {
  if (typeof name !== 'string') return fallback;
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_NAME_LEN);
  return clean || fallback;
}


export function normalizeDir(dir) {
  let x = dir && Number(dir.x);
  let y = dir && Number(dir.y);
  if (!Number.isFinite(x)) x = 0;
  if (!Number.isFinite(y)) y = 0;
  const d = Math.hypot(x, y);
  if (d > 1) { x /= d; y /= d; }
  return { x, y };
}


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


export function makeSnapshot(tick, data) {
  return { tick: Number(tick) | 0, data };
}


export function outcomeText(winner, selfId, names) {
  if (winner === -1) return '平局';
  if (winner === selfId) return '胜利';
  const loser = names && names[winner] ? names[winner] : `P${winner + 1}`;
  return `败给了 ${loser}`;
}
