// 开发期联机服务入口：HTTP 静态托管（开发入口页）+ /ws 房间服
// 零第三方依赖。启动：node server/index.mjs --port 8787
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WsServer } from './lib/ws.mjs';
import { RoomHub } from './lib/rooms.mjs';
import { RECONNECT_GRACE_MS } from '../js/net/protocol.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(HERE, '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

function makeStaticHandler(root) {
  return (req, res) => {
    const method = req.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      send(res, 405, 'Method Not Allowed');
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      send(res, 400, 'Bad Request');
      return;
    }
    if (pathname === '/') pathname = '/preview.html';
    if (pathname === '/favicon.ico') {
      res.writeHead(204, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    const target = path.resolve(root, `.${pathname}`);
    if (target !== root && !target.startsWith(root + path.sep)) {
      send(res, 403, 'Forbidden');
      return;
    }
    fs.stat(target, (err, stat) => {
      if (err || !stat.isFile()) {
        send(res, 404, 'Not Found');
        return;
      }
      const type = MIME[path.extname(target).toLowerCase()] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': type,
        'Content-Length': stat.size,
        'Cache-Control': 'no-store',
      });
      if (method === 'HEAD') { res.end(); return; }
      fs.createReadStream(target).on('error', () => res.destroy()).pipe(res);
    });
  };
}

export function startServer({
  port = 8787,
  host = '0.0.0.0',
  root = PROJECT_ROOT,
  serveStatic = true,
  graceMs = RECONNECT_GRACE_MS,
  idleTimeoutMs = 25000,
  heartbeatMs = 500,
  sweepMs = 500,
  logger = console,
} = {}) {
  const hub = new RoomHub({ graceMs, logger });
  const httpServer = http.createServer((req, res) => {
    if (req.url && req.url.split('?')[0] === '/healthz') {
      const mem = process.memoryUsage();
      send(res, 200, JSON.stringify({
        ok: true,
        uptime: process.uptime(),
        ...hub.summary(),
        sockets: wss.connections.size,
        memory: { rss: mem.rss, heapUsed: mem.heapUsed },
      }), {
        'Content-Type': 'application/json; charset=utf-8',
      });
      return;
    }
    if (!serveStatic) {
      send(res, 404, 'Not Found');
      return;
    }
    staticHandler(req, res);
  });
  const staticHandler = makeStaticHandler(path.resolve(root));
  const wss = new WsServer(httpServer, { path: '/ws', idleTimeoutMs, heartbeatMs });
  wss.on('connection', (conn) => hub.attach(conn));

  const sweep = setInterval(() => hub.sweep(), sweepMs);
  sweep.unref?.();

  return new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, host, () => {
      httpServer.removeListener('error', reject);
      const addr = httpServer.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      const info = {
        port: actualPort,
        host,
        wsUrl: `ws://${host === '0.0.0.0' ? '127.0.0.1' : host}:${actualPort}/ws`,
        pageUrl: `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${actualPort}/preview.html`,
        hub,
        wss,
        httpServer,
        close: () => new Promise((done) => {
          clearInterval(sweep);
          wss.dispose();
          for (const room of hub.rooms.values()) {
            for (const p of room.players) if (p && p.conn) p.conn.terminate();
          }
          httpServer.close(() => done());
          // 防止 keep-alive 连接拖住测试退出
          httpServer.closeAllConnections?.();
        }),
      };
      resolve(info);
    });
  });
}

function lanAddresses(port) {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) out.push(`http://${item.address}:${port}/preview.html`);
    }
  }
  return out;
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    const key = eq >= 0 ? arg.slice(2, eq) : arg.slice(2);
    const inline = eq >= 0 ? arg.slice(eq + 1) : null;
    const value = inline !== null ? inline : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true');
    if (key === 'port') opts.port = Number(value);
    else if (key === 'host') opts.host = value;
    else if (key === 'grace') opts.graceMs = Number(value) * 1000;
    else if (key === 'root') opts.root = path.resolve(value);
    else if (key === 'no-static') opts.serveStatic = false;
  }
  return opts;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  startServer(opts).then((srv) => {
    console.log('┌─ 海洋肉鸽 · 联机开发服 ─────────────────────────');
    console.log(`│ 页面  ${srv.pageUrl}`);
    for (const url of lanAddresses(srv.port)) console.log(`│ 局域网 ${url}`);
    console.log(`│ WS    ${srv.wsUrl}`);
    console.log(`│ 断线保留 ${Math.round((opts.graceMs ?? RECONNECT_GRACE_MS) / 1000)}s · 房间统计 /healthz`);
    console.log('└──────────────────────────────────────────────');
    const shutdown = async () => {
      console.log('\n正在关闭联机服...');
      await srv.close();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  }).catch((err) => {
    console.error('联机服启动失败:', err);
    process.exit(1);
  });
}
