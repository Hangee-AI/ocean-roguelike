// 联机 PvP 开发入口页控制器：大厅 / 房间 / 对战 / 断线重连 UI
// 仅用于开发与验收，不参与小游戏打包；主线接入见工程根目录「联机接入说明.md」
import { NetClient } from './client.js';
import { createOnlineSession, createLocalSession } from '../pvp/session.js';
import { PvpRenderer } from '../pvp/render.js';

// 安全区调试：?safe=top,right,bottom,left（与 preview.html 同口径）
try {
  const sq = new URLSearchParams(location.search).get('safe');
  if (sq) {
    const [top, right, bottom, left] = sq.split(',').map((v) => Math.max(0, Number(v) || 0));
    globalThis.__SAFE_AREA = { top, right, bottom, left };
  }
} catch (e) { /* ignore */ }

const $ = (id) => document.getElementById(id);
// 改名兼容：新键优先，旧键只读迁移（仅开发工具，同样不改旧键）
const SERVER_KEY = 'nuchaogufan:pvp:server';
const NAME_KEY = 'nuchaogufan:pvp:name';
const MODE_KEY = 'nuchaogufan:pvp:mode';
const LEGACY_SERVER_KEY = 'ocean-roguelike:pvp:server';
const LEGACY_NAME_KEY = 'ocean-roguelike:pvp:name';
const LEGACY_MODE_KEY = 'ocean-roguelike:pvp:mode';
const ROOM_MODES = new Set(['pvp', 'coop']);

// 读新键，读不到再读旧键并迁移（仅开发页的 localStorage）
function lsGet(newKey, oldKey) {
  try {
    const v = localStorage.getItem(newKey);
    if (v !== null && v !== '') return v;
    const old = localStorage.getItem(oldKey);
    if (old !== null && old !== '') {
      try { localStorage.setItem(newKey, old); } catch (e) { /* ignore */ }
      return old;
    }
  } catch (e) { /* ignore */ }
  return null;
}

const els = {
  canvas: $('arena'),
  lobby: $('lobby'),
  serverUrl: $('serverUrl'),
  nickname: $('nickname'),
  btnCreate: $('btnCreate'),
  btnJoin: $('btnJoin'),
  btnLocal: $('btnLocal'),
  btnQuick: $('btnQuick'),
  btnRefresh: $('btnRefresh'),
  roomList: $('roomList'),
  btnRetry: $('btnRetry'),
  modeSwitch: $('modeSwitch'),
  lobbySub: $('lobbySub'),
  codeInput: $('codeInput'),
  lobbyStatus: $('lobbyStatus'),
  lobbyStatusText: $('lobbyStatusText'),
  roomPanel: $('roomPanel'),
  roomCode: $('roomCode'),
  roomHint: $('roomHint'),
  playerList: $('playerList'),
  btnCopy: $('btnCopy'),
  btnStart: $('btnStart'),
  btnLeave: $('btnLeave'),
  conn: $('conn'),
  controls: $('controls'),
  toast: $('toast'),
  endPanel: $('endPanel'),
  endTitle: $('endTitle'),
  endScore: $('endScore'),
  endHint: $('endHint'),
  btnRematch: $('btnRematch'),
  btnBack: $('btnBack'),
  reconnect: $('reconnect'),
  reconnectTitle: $('reconnectTitle'),
  reconnectCount: $('reconnectCount'),
  peerNotice: $('peerNotice'),
};

const ERR_TEXT = {
  'room-not-found': '房间不存在或已关闭',
  'room-full': '房间已满',
  'room-started': '对局已经开始',
  'invalid-code': '请输入 6 位数字房号',
  'already-in-room': '你已经在房间中',
  'not-in-room': '你不在房间中',
  'need-player': '还需要一名对手',
  'peer-offline': '对手尚未连接',
  'not-host': '只有房主可以开始',
  'bad-token': '重连凭证失效，请重新进房',
  'protocol-mismatch': '客户端版本过旧，请升级小游戏后重试',
  'rate-limited': '操作过于频繁',
  offline: '未连接联机服，请先启动 server（npm start）',
};

const renderer = new PvpRenderer(els.canvas);
let client = null;
let session = null;
let scene = 'lobby';       // lobby | room | playing | ended
let localMode = false;
let roomMode = normalizeRoomMode(
  new URLSearchParams(location.search).get('mode') || lsGet(MODE_KEY, LEGACY_MODE_KEY),
);
let pendingAction = null;
let lobbyPending = false;
let reconnectStartedAt = 0;
let toastTimer = 0;
let lastFrame = performance.now();

const joystick = { active: false, pointerId: null, ox: 0, oy: 0, x: 0, y: 0 };
const keys = new Set();
let lastInput = { x: 0, y: 0 };

function nickname() {
  return (els.nickname.value || '').trim().slice(0, 12) || '船长';
}

function normalizeRoomMode(mode) {
  return ROOM_MODES.has(mode) ? mode : 'pvp';
}

function isCoop() {
  return roomMode === 'coop';
}

function setMode(mode, { persist = true } = {}) {
  roomMode = normalizeRoomMode(mode);
  if (persist) localStorage.setItem(MODE_KEY, roomMode);
  syncModeUi();
}

// 让大厅所有文案跟随当前模式（对战 / 合作）
function syncModeUi() {
  const coop = isCoop();
  if (els.modeSwitch) {
    els.modeSwitch.dataset.mode = roomMode;
    for (const btn of els.modeSwitch.querySelectorAll('button[data-mode]')) {
      btn.classList.toggle('active', btn.dataset.mode === roomMode);
      btn.setAttribute('aria-pressed', btn.dataset.mode === roomMode ? 'true' : 'false');
    }
  }
  if (els.lobbySub) {
    els.lobbySub.textContent = coop
      ? '开发版 · 双人合作清图 · 建设 2:30 / 决战 1:30 · 两人一队撑到终局'
      : '开发版 · 建设 2:30 / 决战 1:30 · 两台设备各开一个页面即可对战';
  }
  if (els.btnCreate) els.btnCreate.textContent = coop ? '创建合作房间' : '创建房间';
  if (els.btnQuick) els.btnQuick.textContent = coop ? '快速匹配队友' : '快速匹配对手';
  if (els.btnLocal) els.btnLocal.textContent = coop ? '本地合作（AI 陪练）' : '本地试玩（AI 木偶）';
  if (els.controls) {
    els.controls.textContent = coop
      ? 'WASD / 拖动屏幕移动 · 武器自动开火 · 与队友一起清剿鱼群'
      : 'WASD / 拖动屏幕移动 · 武器自动开火';
  }
}

function defaultServerUrl() {
  const param = new URLSearchParams(location.search).get('server');
  if (param) return param;
  if (location.host) return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  return 'ws://127.0.0.1:8787/ws';
}

function resize() {
  renderer.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2));
  // 开发页同一套安全区口径：?safe=top,right,bottom,left
  renderer.setSafeArea(globalThis.__SAFE_AREA);
}
window.addEventListener('resize', resize);
resize();

// ── UI 基础 ─────────────────────────────────────────────────
function toast(text) {
  if (!text) return;
  els.toast.textContent = text;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2800);
}

function setLobbyStatus(text, isError = false, showRetry = false) {
  els.lobbyStatusText.textContent = text;
  els.lobbyStatus.classList.toggle('err', isError);
  els.btnRetry.classList.toggle('hidden', !showRetry);
}

// ── 大厅房间列表 ────────────────────────────────────────────
function renderRooms(rooms) {
  if (!els.roomList) return;
  els.roomList.innerHTML = '';
  const list = Array.isArray(rooms) ? rooms : [];
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'room-empty';
    empty.textContent = client && client.connected
      ? '暂无等待中的房间，点“快速匹配”试试'
      : '联机服未连接，暂无法获取房间';
    els.roomList.append(empty);
    return;
  }
  for (const room of list) {
    const row = document.createElement('div');
    row.className = 'room-item';
    const tag = document.createElement('span');
    tag.className = `tag${room.mode === 'coop' ? ' coop' : ''}`;
    tag.textContent = room.mode === 'coop' ? '合作' : '对战';
    const code = document.createElement('span');
    code.className = 'code';
    code.textContent = room.code;
    const host = document.createElement('span');
    host.className = 'host';
    const hostPlayer = (room.players || []).find((p) => p.role === 'host');
    host.textContent = hostPlayer ? hostPlayer.name : '房主';
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = `${(room.players || []).length}/2 人 · 等待中`;
    const join = document.createElement('button');
    join.className = 'join';
    join.dataset.join = room.code;
    join.textContent = '加入';
    row.append(tag, code, host, meta, join);
    els.roomList.append(row);
  }
}

function refreshRooms() {
  if (!client || !client.connected || scene !== 'lobby' || client.room) return;
  client.listRooms();
}

// §5 降级：连不上联机服时在线入口灰显，单机/本地训练不受影响
function setOnlineActionsEnabled(enabled) {
  for (const el of [els.btnCreate, els.btnJoin, els.btnQuick, els.btnRefresh]) {
    if (el) el.disabled = !enabled;
  }
  if (els.codeInput) els.codeInput.disabled = !enabled;
  if (els.roomList) els.roomList.classList.toggle('disabled', !enabled);
}

function setConnBadge(st) {
  if (localMode) {
    els.conn.textContent = isCoop() ? '本地合作 · AI 陪练' : '本地训练 · AI 木偶';
    els.conn.classList.remove('reconnecting');
    els.conn.classList.toggle('hidden', scene === 'lobby');
    return;
  }
  if (!client) { els.conn.classList.add('hidden'); return; }
  const map = {
    connecting: '连接中…',
    open: '已连接',
    lobby: '已连接 · 未入房',
    reconnecting: '重连中…',
    offline: '联机服未连接',
    closed: '已断开',
    waiting: '房间等待中',
    playing: '在线',
    ended: '在线',
  };
  let text = map[st.state] || st.state;
  if (st.latency && ['waiting', 'playing', 'ended'].includes(st.state)) text += ` · ${st.latency}ms`;
  els.conn.textContent = text;
  els.conn.classList.toggle('reconnecting', st.state === 'reconnecting' || st.state === 'offline');
  els.conn.classList.toggle('hidden', scene === 'lobby');
}

function showReconnectUi() {
  if (scene === 'lobby') return;
  if (!reconnectStartedAt) reconnectStartedAt = Date.now();
  if (els.reconnectTitle) {
    const coop = (client && client.room && client.room.mode === 'coop') || isCoop();
    els.reconnectTitle.textContent = coop
      ? '网络中断 · 合作对局已暂停'
      : '网络中断 · 正在重连';
  }
  els.reconnect.classList.remove('hidden');
  updateReconnectCount();
}

function hideReconnectUi() {
  reconnectStartedAt = 0;
  els.reconnect.classList.add('hidden');
}

function updateReconnectCount() {
  if (!reconnectStartedAt) return;
  const left = Math.max(0, 30 - Math.floor((Date.now() - reconnectStartedAt) / 1000));
  const code = client && client.room ? client.room.code : '';
  els.reconnectCount.textContent = left > 0
    ? `${code ? `房间 ${code} · ` : ''}保留 ${left} 秒，凭证有效`
    : '房间可能已释放，正在重新进入大厅';
}
const uiIntervals = [
  setInterval(updateReconnectCount, 500),
  setInterval(refreshRooms, 2500),
];

function showLobbyUi() {
  scene = 'lobby';
  els.lobby.classList.remove('hidden');
  els.roomPanel.classList.add('hidden');
  els.endPanel.classList.add('hidden');
  els.controls.classList.add('hidden');
  els.conn.classList.add('hidden');
  els.roomPanel.classList.remove('compact');
  hideReconnectUi();
  hidePeerNotice();
  renderer.camReady = false;
  if (!client) setLobbyStatus('正在连接联机服…');
  else if (client.state === 'reconnecting' || client.state === 'connecting') setLobbyStatus('正在连接联机服…');
  else if (client.state === 'offline' || client.state === 'closed') {
    setLobbyStatus('连不上联机服：先在工程根目录运行 node server/index.mjs --port 8787', true, true);
  } else setLobbyStatus('已连接 · 创建房间，或输入房号加入');
  setOnlineActionsEnabled(!!(client && client.connected));
  refreshRooms();
}

function enterGameUi() {
  scene = 'playing';
  els.lobby.classList.add('hidden');
  els.roomPanel.classList.remove('hidden');
  els.roomPanel.classList.add('compact');
  els.endPanel.classList.add('hidden');
  els.controls.classList.remove('hidden');
  els.conn.classList.remove('hidden');
  hideReconnectUi();
}

// 对方（房主/队友/对手）掉线时的常驻提示：带 30s 保留倒计时，重连成功自动消失
function hidePeerNotice() {
  if (els.peerNotice) els.peerNotice.classList.add('hidden');
}

function updatePeerNotice(view) {
  if (!els.peerNotice) return;
  if (!view || !view.peerOffline || scene !== 'playing') { hidePeerNotice(); return; }
  const partner = view.role === 'guest' ? '房主' : (view.mode === 'coop' ? '队友' : '对手');
  const secs = Math.max(0, Math.ceil((view.partnerGraceLeft || 0) / 1000));
  els.peerNotice.textContent = `${partner}掉线，本局暂停 · ${secs}s 后释放房间`;
  els.peerNotice.classList.remove('hidden');
}

function renderRoom(room) {
  if (!room) return;
  els.roomCode.textContent = room.code;
  els.playerList.innerHTML = '';
  const players = room.players || [];
  const coop = room.mode === 'coop';
  for (const p of players) {
    const div = document.createElement('div');
    div.className = `player${p.connected ? ' online' : ''}${p.role === 'host' ? ' host' : ''}`;
    const dot = document.createElement('span');
    dot.className = 'dot';
    const name = document.createElement('span');
    name.textContent = `${p.id === (client ? client.selfId : -1) ? '我 · ' : ''}${p.name}`;
    const role = document.createElement('span');
    role.className = 'role';
    role.textContent = p.role === 'host' ? '房主' : coop ? '队友' : '客机';
    div.append(dot, name, role);
    els.playerList.append(div);
  }
  if (players.length < 2) {
    const empty = document.createElement('div');
    empty.className = 'player';
    empty.innerHTML = `<span class="dot"></span><span>${coop ? '等待队友…' : '等待对手…'}</span>`;
    els.playerList.append(empty);
  }

  const isHost = client && client.role === 'host';
  const playing = room.status === 'playing';
  els.btnStart.classList.toggle('hidden', !isHost || playing);
  els.btnStart.disabled = players.length < 2 || playing;
  els.btnStart.textContent = players.length < 2
    ? (coop ? '等待队友' : '等待对手')
    : (coop ? '开始合作' : '开始对战');
  els.roomHint.textContent = playing
    ? (coop ? '合作对局进行中' : '对局进行中')
    : players.length < 2
      ? (coop ? '把房号发给你的队友' : '把房号发给另一台设备')
      : isHost ? '双方就位' : '等待房主开始';
  els.btnLeave.textContent = '离开房间';
  els.roomPanel.classList.toggle('compact', playing || scene === 'playing');
}

function localRoomView() {
  const coop = isCoop();
  els.roomCode.textContent = 'LOCAL';
  els.playerList.innerHTML = '';
  for (const name of ['我', coop ? 'AI 陪练' : 'AI 木偶']) {
    const div = document.createElement('div');
    div.className = 'player online';
    div.innerHTML = '<span class="dot"></span>';
    const span = document.createElement('span');
    span.textContent = name;
    div.append(span);
    els.playerList.append(div);
  }
  els.roomHint.textContent = coop ? '本地合作训练' : '本地训练赛';
  els.btnStart.classList.add('hidden');
  els.btnLeave.textContent = '结束训练';
  els.roomPanel.classList.remove('hidden');
  els.roomPanel.classList.add('compact');
}

function showEndPanel() {
  if (!session) return;
  scene = 'ended';
  const view = session.getView();
  const coop = view.mode === 'coop';
  const winner = view.winner;
  const selfWin = winner === view.selfId;
  const teamWin = !!view.teamWin;
  const draw = winner === -1;
  els.endPanel.classList.remove('win', 'lose');
  if (coop) {
    els.endPanel.classList.add(teamWin ? 'win' : 'lose');
    els.endTitle.textContent = teamWin ? '合作成功' : '全员沉没';
  } else {
    if (!draw) els.endPanel.classList.add(selfWin ? 'win' : 'lose');
    els.endTitle.textContent = draw ? '平局' : selfWin ? '胜利' : '败北';
  }
  const a = view.self ? view.self.score || 0 : 0;
  const b = view.enemy ? view.enemy.score || 0 : 0;
  els.endScore.textContent = coop
    ? `合作捞获 ${a + b} 条 · 我方 ${a} / 队友 ${b} · ${view.self && view.self.alive ? '存活' : '本方沉没'}`
    : `捕获鱼群比分 ${a} : ${b} · ${view.self && view.self.alive ? '存活' : '沉没'}`;
  const canRematch = session.local || session.role === 'host';
  els.btnRematch.classList.toggle('hidden', !canRematch);
  els.endHint.textContent = canRematch
    ? (coop ? '房主可立即再开一局合作' : '房主可立即重开一局')
    : '等待房主再来一局…';
  els.endPanel.classList.remove('hidden');
  els.controls.classList.add('hidden');
  hidePeerNotice();
}

// 房主断线/离开：按《发售路线图》§5“该局结束并结算”，保留最后一帧显示结算面板
function showRoomClosedPanel(msg) {
  scene = 'ended';
  const view = session ? session.getView() : null;
  const coop = !!(view && view.mode === 'coop');
  els.endPanel.classList.remove('win', 'lose');
  els.endPanel.classList.add('lose');
  els.endTitle.textContent = msg && msg.reason === 'host-left' ? '房主已离开' : '房主断线';
  const a = view && view.self ? view.self.score || 0 : 0;
  const b = view && view.enemy ? view.enemy.score || 0 : 0;
  els.endScore.textContent = coop
    ? `合作捞获 ${a + b} 条 · 对局已结束`
    : `捕获鱼群比分 ${a} : ${b} · 对局已结束`;
  els.btnRematch.classList.add('hidden');
  els.endHint.textContent = '本局结束，返回大厅可重新匹配';
  els.endPanel.classList.remove('hidden');
  els.controls.classList.add('hidden');
  hidePeerNotice();
}

// ── 会话 ────────────────────────────────────────────────────
function disposeSession() {
  if (session) {
    session.dispose();
    session = null;
  }
}

function bindSession(s) {
  s.on('matchstart', () => {
    enterGameUi();
    if (client && client.room) renderRoom(client.room);
  });
  s.on('ended', () => {
    if (!session || session.status === 'closed') return;
    showEndPanel();
  });
  s.on('status', (st) => {
    if (st.status === 'waiting' && client && client.room) renderRoom(client.room);
  });
  s.on('peer', (msg) => {
    const partner = s.mode === 'coop' ? '队友' : '对手';
    if (msg.event === 'disconnect') toast(`${partner}掉线，30 秒内可重连`);
    else if (msg.event === 'reconnect') toast(`${partner}已重连`);
    else if (msg.event === 'leave') toast(`${partner}已离开房间`);
    else if (msg.event === 'join') toast(`${partner}已加入`);
  });
}

function startOnlineSession() {
  if (!client || !client.room) return null;
  disposeSession();
  localMode = false;
  session = createOnlineSession(client);
  if (session) bindSession(session);
  return session;
}

function startLocalSession() {
  if (client && client.room) client.leaveRoom();
  disposeSession();
  localMode = true;
  scene = 'playing';
  const coop = isCoop();
  els.lobby.classList.add('hidden');
  els.endPanel.classList.add('hidden');
  els.controls.classList.remove('hidden');
  els.conn.classList.remove('hidden');
  localRoomView();
  els.conn.textContent = coop ? '本地合作 · AI 陪练' : '本地训练 · AI 木偶';
  els.conn.classList.remove('reconnecting');
  session = createLocalSession({
    seed: `local-${Date.now()}`,
    names: coop ? ['我', '陪练木偶'] : ['我', '训练木偶'],
    mode: roomMode,
  });
  bindSession(session);
  setConnBadge({ state: 'playing' });
  toast(coop ? '本地合作：与陪练一起清剿鱼群，撑到终局' : '本地训练：拖动/WASD 移动，武器自动开火');
}

function goLobby(doLeave) {
  if (doLeave && client && !localMode && client.room) client.leaveRoom();
  disposeSession();
  localMode = false;
  showLobbyUi();
}

// ── 客户端 ──────────────────────────────────────────────────
function bindClient(c) {
  c.on('welcome', () => {
    lobbyPending = false;
    setLobbyStatus('已连接 · 创建房间，或输入房号加入');
    setOnlineActionsEnabled(true);
    refreshRooms();
    if (pendingAction) {
      const action = pendingAction;
      pendingAction = null;
      action();
    }
  });
  c.on('status', (st) => {
    setConnBadge(st);
    if (st.state === 'reconnecting') {
      setOnlineActionsEnabled(false);
      showReconnectUi();
    } else if (st.state === 'offline') {
      lobbyPending = false;
      setOnlineActionsEnabled(false);
      const upgrade = !!(st.upgradeRequired || (st.error && st.error.code === 'protocol-mismatch'));
      if (upgrade) {
        const text = (st.error && st.error.message) || ERR_TEXT['protocol-mismatch'];
        setLobbyStatus(text, true, false);
        hideReconnectUi();
      } else {
        setLobbyStatus('连不上联机服：先在工程根目录运行 node server/index.mjs --port 8787', true, true);
        if (scene !== 'lobby') showReconnectUi();
        else renderRooms([]);
      }
    } else {
      hideReconnectUi();
      if (scene === 'lobby' && (st.state === 'lobby' || st.state === 'open')) {
        setOnlineActionsEnabled(true);
        setLobbyStatus('已连接 · 创建房间，或输入房号加入');
        refreshRooms();
      }
    }
  });
  c.on('rooms', (msg) => renderRooms(msg && msg.rooms));
  c.on('error', (err) => {
    lobbyPending = false;
    const coop = (c.room && c.room.mode === 'coop') || isCoop();
    let text = ERR_TEXT[err.code] || err.message || err.code || '联机错误';
    if (err.code === 'protocol-mismatch' && err.message) text = err.message;
    if (coop && err.code === 'need-player') text = '还需要一名队友';
    else if (coop && err.code === 'peer-offline') text = '队友尚未连接';
    toast(text);
    if (scene === 'lobby') setLobbyStatus(text, true);
  });
  c.on('room', (info) => {
    lobbyPending = false;
    if (!info) {
      if (scene !== 'lobby' && scene !== 'ended') {
        disposeSession();
        showLobbyUi();
      }
      refreshRooms();
      return;
    }
    // 房主进程被杀/页面刷新后，主机内存里的权威模拟已丢失：不要用新模拟从 0 秒覆盖客机
    if (info.resumed && info.role === 'host' && !session && info.room.status === 'playing') {
      toast('房主进程已重启，本局无法恢复，已结束');
      c.leaveRoom();
      showLobbyUi();
      return;
    }
    // 断线恢复：同一局且本地会话还在时保留权威模拟/预测状态，不能重建重开
    const canKeepSession = !!(info.resumed && session && !localMode
      && session.matchId === (info.matchId || 0));
    if (!canKeepSession) startOnlineSession();
    scene = info.room.status === 'playing' ? 'playing' : 'room';
    renderRoom(info.room);
    if (info.room.status === 'playing') enterGameUi();
    else {
      els.lobby.classList.add('hidden');
      els.endPanel.classList.add('hidden');
      els.roomPanel.classList.remove('hidden');
      els.roomPanel.classList.remove('compact');
    }
    if (info.resumed) toast(`已恢复房间 ${info.room.code}`);
  });
  c.on('roomstate', (room) => {
    renderRoom(room);
    if (room.status === 'playing') enterGameUi();
    else if (scene === 'playing') {
      // 队友/对手离开，回到等待
      scene = 'room';
      els.roomPanel.classList.remove('compact');
      els.endPanel.classList.add('hidden');
      els.controls.classList.add('hidden');
      toast(`对局结束：${room.mode === 'coop' ? '队友' : '对手'}已离开`);
    }
  });
  c.on('peer', (msg) => {
    const partner = c.room && c.room.mode === 'coop' ? '队友' : '对手';
    if (msg.event === 'join') toast(`${partner}已加入，准备开始`);
    else if (msg.event === 'disconnect') toast(`${partner}掉线，30 秒内可重连`);
    else if (msg.event === 'reconnect') toast(`${partner}已重连`);
    else if (msg.event === 'leave') toast(`${partner}已离开房间`);
    if (client && client.room) renderRoom(client.room);
  });
  c.on('roomclosed', (msg) => {
    const hostGone = msg && (msg.reason === 'host-timeout' || msg.reason === 'host-left');
    if (hostGone && scene === 'playing') {
      showRoomClosedPanel(msg);
      disposeSession();
      toast('房主断线，本局结束');
      refreshRooms();
      return;
    }
    toast(msg.reason === 'host-timeout' ? '房主断线超时，房间已关闭' : '房间已关闭');
    goLobby(false);
    refreshRooms();
  });
  c.on('resumefailed', () => {
    toast('断线超过 30 秒，房间已释放');
    goLobby(false);
    refreshRooms();
  });
}

function connectClient() {
  const url = els.serverUrl.value.trim() || defaultServerUrl();
  localStorage.setItem(SERVER_KEY, url);
  if (client && client.url === url) {
    if (!client.transport && (client.state === 'offline' || client.state === 'closed' || client.state === 'idle')) {
      client.retry();
    }
    return client;
  }
  if (client) client.dispose();
  client = new NetClient({ url, name: nickname(), autoReconnect: true });
  client.setName(nickname());
  bindClient(client);
  client.connect();
  setLobbyStatus('正在连接联机服…');
  return client;
}

function whenReady(action) {
  if (client && client._open) {
    action();
    return;
  }
  pendingAction = action;
  connectClient();
  if (client && client._open) {
    const run = pendingAction;
    pendingAction = null;
    run();
  }
}

// 弱网下按钮连点保护：一次只发一个建房/匹配/加入请求，避免重复房间
function runLobbyAction(action) {
  if (lobbyPending) return;
  lobbyPending = true;
  whenReady(() => {
    const ok = action();
    if (!ok) lobbyPending = false;
  });
  setTimeout(() => { lobbyPending = false; }, 2500);
}

// ── 按钮 ────────────────────────────────────────────────────
els.serverUrl.value = lsGet(SERVER_KEY, LEGACY_SERVER_KEY) || defaultServerUrl();
els.nickname.value = lsGet(NAME_KEY, LEGACY_NAME_KEY) || '船长';
els.nickname.addEventListener('input', () => {
  localStorage.setItem(NAME_KEY, nickname());
  if (client) client.setName(nickname());
});
els.serverUrl.addEventListener('change', () => {
  localStorage.setItem(SERVER_KEY, els.serverUrl.value.trim());
  if (scene === 'lobby' && client) {
    client.dispose();
    client = null;
    connectClient();
  }
});

els.btnCreate.addEventListener('click', () => {
  if (client && client.room) return;
  runLobbyAction(() => client.createRoom(roomMode));
});
els.btnQuick.addEventListener('click', () => {
  if (client && client.room) return;
  runLobbyAction(() => client.quickMatch(roomMode));
});
els.btnRefresh.addEventListener('click', () => {
  if (!client || !client.connected) { connectClient(); return; }
  refreshRooms();
});
els.roomList.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-join]');
  if (!btn) return;
  runLobbyAction(() => client.joinRoom(btn.dataset.join));
});
els.btnRetry.addEventListener('click', () => {
  setLobbyStatus('正在重新连接联机服…');
  if (client) {
    client.retry();
    setConnBadge(client.status());
  } else {
    connectClient();
  }
});
els.btnJoin.addEventListener('click', () => {
  if (client && client.room) return;
  const code = els.codeInput.value.replace(/\D/g, '').slice(0, 6);
  els.codeInput.value = code;
  if (code.length !== 6) { toast('请输入 6 位房号'); return; }
  runLobbyAction(() => client.joinRoom(code));
});
els.codeInput.addEventListener('input', () => {
  els.codeInput.value = els.codeInput.value.replace(/\D/g, '').slice(0, 6);
});
els.codeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') els.btnJoin.click();
});
els.btnLocal.addEventListener('click', () => startLocalSession());
els.modeSwitch.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-mode]');
  if (!btn) return;
  if ((client && client.room) || (session && scene !== 'lobby')) {
    toast('对局中不可切换模式');
    return;
  }
  setMode(btn.dataset.mode);
});

window.addEventListener('offline', () => toast('网络已断开，正在等待恢复…'));
window.addEventListener('online', () => {
  toast('网络已恢复，正在重连…');
  if (client) client.retry();
});

els.btnCopy.addEventListener('click', async () => {
  const code = els.roomCode.textContent;
  try {
    await navigator.clipboard.writeText(code);
    toast('房号已复制');
  } catch {
    const tmp = document.createElement('textarea');
    tmp.value = code;
    document.body.appendChild(tmp);
    tmp.select();
    try { document.execCommand('copy'); toast('房号已复制'); } catch { toast(`房号：${code}`); }
    tmp.remove();
  }
});

els.btnStart.addEventListener('click', () => {
  if (session) session.start();
  else if (client) client.startMatch();
  els.btnStart.disabled = true;
  els.roomHint.textContent = '正在开始…';
});
els.btnLeave.addEventListener('click', () => goLobby(true));
els.btnBack.addEventListener('click', () => goLobby(true));
els.btnRematch.addEventListener('click', () => {
  if (!session) return;
  els.endPanel.classList.add('hidden');
  enterGameUi();
  session.requestRematch();
});

// ── 输入 ────────────────────────────────────────────────────
const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (MOVE_KEYS.has(k)) {
    keys.add(k);
    e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

els.canvas.addEventListener('pointerdown', (e) => {
  if (scene !== 'playing' && scene !== 'ended') return;
  if (joystick.active) return;
  joystick.active = true;
  joystick.pointerId = e.pointerId;
  joystick.ox = e.clientX;
  joystick.oy = e.clientY;
  joystick.x = e.clientX;
  joystick.y = e.clientY;
  try { els.canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
});
els.canvas.addEventListener('pointermove', (e) => {
  if (!joystick.active || e.pointerId !== joystick.pointerId) return;
  const dx = e.clientX - joystick.ox;
  const dy = e.clientY - joystick.oy;
  const d = Math.hypot(dx, dy);
  const max = 58;
  if (d <= max) {
    joystick.x = e.clientX;
    joystick.y = e.clientY;
  } else {
    joystick.x = joystick.ox + (dx / d) * max;
    joystick.y = joystick.oy + (dy / d) * max;
  }
});
function endPointer(e) {
  if (!joystick.active || e.pointerId !== joystick.pointerId) return;
  joystick.active = false;
  joystick.pointerId = null;
}
els.canvas.addEventListener('pointerup', endPointer);
els.canvas.addEventListener('pointercancel', endPointer);
els.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function readInput() {
  let x = 0;
  let y = 0;
  if (joystick.active) {
    const dx = joystick.x - joystick.ox;
    const dy = joystick.y - joystick.oy;
    const d = Math.hypot(dx, dy);
    if (d > 6) { x = dx / 58; y = dy / 58; }
  } else {
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) y -= 1;
    if (keys.has('s') || keys.has('arrowdown')) y += 1;
  }
  const d = Math.hypot(x, y);
  if (d > 1) { x /= d; y /= d; }
  if (Math.abs(x - lastInput.x) > 0.01 || Math.abs(y - lastInput.y) > 0.01) lastInput = { x, y };
  return lastInput;
}

// ── 主循环 ──────────────────────────────────────────────────
function frame(ts) {
  const dt = Math.min(Math.max((ts - lastFrame) / 1000, 0), 0.05);
  lastFrame = ts;
  if (session && (scene === 'playing' || scene === 'ended')) {
    session.setInput(readInput());
    session.update(dt);
    const view = session.getView();
    updatePeerNotice(view);
    renderer.render(view, {
      dt,
      time: ts / 1000,
      mode: session.local ? 'local' : 'online',
      input: joystick,
    });
  } else {
    renderer.renderIdle(ts / 1000, { brand: false });
    showLobbyUiIfNeeded();
  }
  requestAnimationFrame(frame);
}

let _lastScene = null;
function showLobbyUiIfNeeded() {
  if (scene === 'lobby' && _lastScene !== 'lobby') {
    _lastScene = 'lobby';
    showLobbyUi();
  } else if (scene !== 'lobby') {
    _lastScene = scene;
  }
}

// URL 自动化入口：?auto=host|join|local[&mode=coop][&code=123456]
// 用于双标签页/端到端验收，正常打开页面不会触发。
function runAuto() {
  const q = new URLSearchParams(location.search);
  const auto = q.get('auto');
  if (!auto) return;
  const mode = q.get('mode');
  if (mode) setMode(mode);
  if (auto === 'host') whenReady(() => client.createRoom(roomMode));
  else if (auto === 'join') {
    const code = (q.get('code') || '').replace(/\D/g, '').slice(0, 6);
    if (code.length === 6) whenReady(() => client.joinRoom(code));
  } else if (auto === 'local') startLocalSession();
}

syncModeUi();
setOnlineActionsEnabled(false);
showLobbyUi();
connectClient();
runAuto();
requestAnimationFrame(frame);

// 便于自动化验收读取状态（不参与游戏逻辑）
window.__pvp = {
  get client() { return client; },
  get session() { return session; },
  get scene() { return scene; },
  get mode() { return roomMode; },
  get view() { return session ? session.getView() : null; },
  get renderer() { return renderer; },
  setMode: (mode) => setMode(mode),
  createRoom: (mode = roomMode) => {
    setMode(mode);
    whenReady(() => client.createRoom(roomMode));
  },
  joinRoom: (code) => whenReady(() => client.joinRoom(code)),
  startLocal: () => startLocalSession(),
  startMatch: () => (session ? session.start() : client && client.startMatch()),
  rematch: () => (session ? session.requestRematch() : null),
  backToLobby: () => goLobby(true),
  dispose: () => {
    for (const id of uiIntervals) clearInterval(id);
    if (client) client.dispose();
    disposeSession();
  },
};
