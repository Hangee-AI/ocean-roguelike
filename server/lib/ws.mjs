// 极简 WebSocket 服务端实现（零依赖，仅用 node:crypto）
// 只实现本工程需要的能力：握手、文本帧、分片重组、ping/pong、close。
// 生产环境可整体替换为 ws 库，房间逻辑（rooms.mjs）不依赖这里的具体实现。
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import { MAX_PAYLOAD_BYTES } from '../../js/net/protocol.js';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const OP = { CONT: 0x0, TEXT: 0x1, BINARY: 0x2, CLOSE: 0x8, PING: 0x9, PONG: 0xa };
const FRAME_MAX = 64 * 1024 * 1024;

function frame(opcode, payload) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[1] = 127;
    header.writeUInt32BE(0, 2);
    header.writeUInt32BE(len, 6);
  }
  header[0] = 0x80 | opcode;
  return Buffer.concat([header, payload]);
}

export class WsConnection extends EventEmitter {
  constructor(socket, { maxPayload = MAX_PAYLOAD_BYTES } = {}) {
    super();
    this.socket = socket;
    this.maxPayload = maxPayload;
    this.open = true;
    this.lastSeen = Date.now();
    this.lastPingAt = 0;
    this._buf = Buffer.alloc(0);
    this._frag = null;
    this._closed = false;
    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('error', () => this._onSocketGone());
    socket.on('close', () => this._onSocketGone());
    socket.on('end', () => this._onSocketGone());
  }

  sendText(text) {
    if (!this.open) return false;
    try {
      this.socket.write(frame(OP.TEXT, Buffer.from(String(text), 'utf8')));
      return true;
    } catch {
      this._onSocketGone();
      return false;
    }
  }

  sendJson(obj) {
    return this.sendText(JSON.stringify(obj));
  }

  ping() {
    if (!this.open) return;
    this.lastPingAt = Date.now();
    try {
      this.socket.write(frame(OP.PING, Buffer.alloc(0)));
    } catch {
      this._onSocketGone();
    }
  }

  close(code = 1000, reason = '') {
    if (!this.open) return;
    this.open = false;
    const payload = Buffer.allocUnsafe(2 + Buffer.byteLength(reason));
    payload.writeUInt16BE(code, 0);
    payload.write(reason, 2, 'utf8');
    try {
      this.socket.write(frame(OP.CLOSE, payload));
      this.socket.end();
    } catch {
      /* ignore */
    }
    setTimeout(() => this._onSocketGone(), 50).unref?.();
  }

  terminate() {
    this.open = false;
    try {
      this.socket.destroy();
    } catch {
      /* ignore */
    }
    this._onSocketGone();
  }

  _onSocketGone() {
    if (this._closed) return;
    this._closed = true;
    this.open = false;
    this.emit('close');
  }

  _onData(chunk) {
    this.lastSeen = Date.now();
    if (!this.open) return;
    this._buf = this._buf.length ? Buffer.concat([this._buf, chunk]) : chunk;
    // 防御：异常对端持续灌包且无法解析
    if (this._buf.length > this.maxPayload * 2) {
      this.close(1009, 'payload too large');
      return;
    }
    while (this.open) {
      const f = this._readFrame();
      if (!f) break;
      this._handleFrame(f);
    }
  }

  _readFrame() {
    const buf = this._buf;
    if (buf.length < 2) return null;
    const b0 = buf[0];
    const b1 = buf[1];
    if (b0 & 0x70) { // RSV 未协商扩展，必须为 0
      this.close(1002, 'reserved bits');
      return null;
    }
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let off = 2;
    if (len === 126) {
      if (buf.length < 4) return null;
      len = buf.readUInt16BE(2);
      off = 4;
    } else if (len === 127) {
      if (buf.length < 10) return null;
      const hi = buf.readUInt32BE(2);
      const lo = buf.readUInt32BE(6);
      if (hi !== 0) { this.close(1009, 'payload too large'); return null; }
      len = lo;
      off = 10;
    }
    if (len > this.maxPayload) { this.close(1009, 'payload too large'); return null; }
    if (!masked) { this.close(1002, 'client frames must be masked'); return null; }
    if (len > FRAME_MAX) { this.close(1009, 'too large'); return null; }
    if (buf.length < off + 4 + len) return null;
    const mask = buf.subarray(off, off + 4);
    off += 4;
    const payload = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) payload[i] = buf[off + i] ^ mask[i & 3];
    this._buf = buf.subarray(off + len);
    return { fin, opcode, payload };
  }

  _handleFrame({ fin, opcode, payload }) {
    if (opcode === OP.PING) {
      if (this.open) this.socket.write(frame(OP.PONG, payload));
      return;
    }
    if (opcode === OP.PONG) {
      this.emit('pong');
      return;
    }
    if (opcode === OP.CLOSE) {
      let code = 1000;
      if (payload.length >= 2) code = payload.readUInt16BE(0);
      this.open = false;
      try { this.socket.end(frame(OP.CLOSE, payload.subarray(0, Math.min(2, payload.length)))); } catch { /* ignore */ }
      this._onSocketGone();
      return;
    }
    if (opcode === OP.BINARY) {
      this.close(1003, 'binary unsupported');
      return;
    }
    if (opcode === OP.CONT) {
      if (!this._frag) { this.close(1002, 'unexpected continuation'); return; }
      this._frag.parts.push(payload);
      this._frag.size += payload.length;
      if (this._frag.size > this.maxPayload) { this._frag = null; this.close(1009, 'message too large'); return; }
      if (fin) {
        const parts = this._frag.parts;
        const textOpcode = this._frag.opcode;
        this._frag = null;
        if (textOpcode === OP.TEXT) this.emit('message', Buffer.concat(parts).toString('utf8'));
      }
      return;
    }
    if (opcode === OP.TEXT) {
      if (fin) {
        this.emit('message', payload.toString('utf8'));
      } else {
        this._frag = { opcode: OP.TEXT, parts: [payload], size: payload.length };
      }
      return;
    }
    this.close(1002, 'unknown opcode');
  }
}

export class WsServer extends EventEmitter {
  constructor(httpServer, { path = '/ws', maxPayload = MAX_PAYLOAD_BYTES, idleTimeoutMs = 25000, heartbeatMs = 500 } = {}) {
    super();
    this.path = path;
    this.maxPayload = maxPayload;
    this.idleTimeoutMs = idleTimeoutMs;
    this.connections = new Set();
    this._onUpgrade = (req, socket) => this._upgrade(req, socket);
    httpServer.on('upgrade', this._onUpgrade);
    this._sweep = setInterval(() => this._heartbeatSweep(), heartbeatMs);
    this._sweep.unref?.();
  }

  _upgrade(req, socket) {
    let pathname = '/';
    try {
      pathname = new URL(req.url, 'http://localhost').pathname;
    } catch {
      /* ignore */
    }
    if (pathname !== this.path) {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      return;
    }
    const key = req.headers['sec-websocket-key'];
    const upgrade = String(req.headers.upgrade || '').toLowerCase();
    if (!key || upgrade !== 'websocket') {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      return;
    }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n'
      + 'Upgrade: websocket\r\n'
      + 'Connection: Upgrade\r\n'
      + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    const conn = new WsConnection(socket, { maxPayload: this.maxPayload });
    conn.lastPingAt = Date.now();
    this.connections.add(conn);
    conn.on('close', () => this.connections.delete(conn));
    this.emit('connection', conn);
  }

  _heartbeatSweep() {
    const now = Date.now();
    for (const conn of this.connections) {
      if (!conn.open) { this.connections.delete(conn); continue; }
      if (now - conn.lastSeen > this.idleTimeoutMs) {
        conn.terminate();
        continue;
      }
      if (now - conn.lastPingAt > 10000) conn.ping();
    }
  }

  dispose() {
    clearInterval(this._sweep);
    for (const conn of this.connections) conn.terminate();
    this.connections.clear();
    // httpServer 的 upgrade 监听留在原地，随 http server 关闭释放
  }
}
