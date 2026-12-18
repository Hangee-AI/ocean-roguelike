#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""perf-k14 等价性能脚本：同机、同种子 scan11（vortex 重场景）、960x540 high/low，
每配置跑 N 次（默认 7），输出每次原始值 + 中位数，用于 p19-rc1 与 p20/integration 对比。
口径沿用 tools/p20_08_perf.py（满武器全进化 + BOSS + 风暴；60 帧预热 + 60 帧 update+render）。
"""
from __future__ import annotations
import argparse, functools, http.server, json, pathlib, socket, statistics, threading
from playwright.sync_api import sync_playwright

CONFIGS = [
    {'id': '960x540-high', 'tier': 'high'},
    {'id': '960x540-low', 'tier': 'low'},
]

JS = r"""
() => {
  const g = window.__game;
  const R = window.__R;
  R.start('solo', 'sail', true);
  const p = g.players[0];
  for (const id of Object.keys(p.weapons)) {
    if (id === 'broadside') { p.weapons[id] = 5; if (p.cannon) p.cannon.setLevel(5); }
    else if (p[id] && p[id].setLevel) { p.weapons[id] = 5; p[id].setLevel(5); }
  }
  for (const k of ['lightning','lantern','dolphin','whirlpool','charge','frost','tentacle','mine','beacon','ballista','whalesong']) {
    if (p[k]) p[k].evolved = true;
  }
  if (p.cannon && p.cannon.evolve) p.cannon.evolve();
  p.ship.invincible = 9999;
  g.director.time = 166;
  g.stormFired = false;
  if (g._fireStorm) g._fireStorm();
  if (g.storm) g.storm.t = 8;
  const c = g.mapGen.map.center;
  if (g.boss && g.boss.spawn) g.boss.spawn({ x: c.x, y: c.y });
  p.ship.x = c.x - 140; p.ship.y = c.y + 90;
  if (g.camera) {
    g.camera.x = p.ship.x - g.camera.viewW / 2;
    g.camera.y = p.ship.y - g.camera.viewH / 2;
  }
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  for (let i = 0; i < 60; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 999;
    g.update(1 / 60);
    g.render();
  }
  const frames = [];
  const t0 = performance.now();
  for (let i = 0; i < 60; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 999;
    const fs = performance.now();
    g.update(1 / 60);
    g.render();
    frames.push(performance.now() - fs);
  }
  const wallMs = performance.now() - t0;
  const sorted = frames.slice().sort((a, b) => a - b);
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
  const mem = g.memStats(true);
  return {
    map: g.mapGen.map.styleId,
    tier: g.renderTier,
    wallMs: +wallMs.toFixed(1),
    avgFrameMs: +avg.toFixed(2),
    p95FrameMs: +p95.toFixed(2),
    fps: +(1000 / Math.max(0.01, avg)).toFixed(3),
    mem: { heapUsedMB: mem.heap && mem.heap.usedMB, textureMB: mem.textureMB, textureCount: mem.textures.length, pool: mem.pool },
    canvas: { dpr: g.dpr, renderTier: g.renderTier, renderScale: g.renderScale, mainW: g.canvas.width, mainH: g.canvas.height },
    err: (document.getElementById('__err') || {}).textContent || '',
  };
}
"""

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

def start_server(root):
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{port}'

def med(vals):
    return round(statistics.median(vals), 3) if vals else None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--label', default='after')
    ap.add_argument('--runs', type=int, default=7)
    ap.add_argument('--out', required=True)
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    srv, base = start_server(root)
    out = {'label': args.label, 'root': str(root), 'seed': 'scan11', 'runs': args.runs,
           'schema': 'perf-k14-equiv-v1', 'configs': {}}
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path='/opt/google/chrome/chrome', headless=True,
                                    args=['--no-sandbox', '--disable-dev-shm-usage',
                                          '--js-flags=--expose-gc', '--enable-precise-memory-info'])
            for cfg in CONFIGS:
                runs = []
                for ri in range(args.runs):
                    ctx = br.new_context(viewport={'width': 960, 'height': 540}, device_scale_factor=1)
                    page = ctx.new_page()
                    page.set_default_timeout(180000)
                    errs = []
                    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
                    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
                    page.goto(f"{base}/preview.html?seed=scan11&tlm=off&tier={cfg['tier']}", wait_until='load')
                    page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
                    page.evaluate('window.__game.running = false')
                    page.evaluate('''() => {
                      const G = () => window.__game;
                      window.__R = {
                        start(mode='solo', ship='sail', fast=true) {
                          const g = G();
                          if (g.scene === 'result' && g._pending) g._settleRun();
                          if (g.scene !== 'menu') g._toMenu();
                          g.menu.showCodex = false;
                          const mi = g.menu.modes.findIndex((m) => m.id === mode);
                          g.menu.selectedMode = mi >= 0 ? mi : 0;
                          const si = g.menu.ships.findIndex((s) => s.id === ship);
                          g.menu.selectedShip = si >= 0 ? si : 0;
                          g.startRun();
                          if (g._pendingStart) {
                            for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
                            g._pendingStart = false;
                            g._startRunNow();
                          }
                          if (fast) { g.sound.update = () => {}; g.sound.play = () => {}; }
                          return g.players.length;
                        }
                      };
                    }''')
                    res = page.evaluate(JS)
                    res['errs'] = errs[:3]
                    res['run'] = ri + 1
                    runs.append(res)
                    print(f"[{args.label}] {cfg['id']} run {ri+1}/{args.runs}: fps={res['fps']} avg={res['avgFrameMs']}ms p95={res['p95FrameMs']}ms tex={res['mem']['textureMB']}MB heap={res['mem']['heapUsedMB']}MB errs={len(errs)}", flush=True)
                    ctx.close()
                key = cfg['id']
                out['configs'][key] = {
                    'runs': runs,
                    'median': {
                        'fps': med([r['fps'] for r in runs]),
                        'avgFrameMs': med([r['avgFrameMs'] for r in runs]),
                        'p95FrameMs': med([r['p95FrameMs'] for r in runs]),
                        'textureMB': med([r['mem']['textureMB'] for r in runs]),
                        'heapUsedMB': med([r['mem']['heapUsedMB'] for r in runs]),
                        'totalMB': med([r['mem']['textureMB'] + r['mem']['heapUsedMB'] for r in runs]),
                        'errors': sum(len(r['errs']) + (1 if r['err'] else 0) for r in runs),
                    }
                }
            br.close()
    finally:
        srv.shutdown()
    outp = pathlib.Path(args.out)
    outp.parent.mkdir(parents=True, exist_ok=True)
    outp.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
    print('wrote', outp)

if __name__ == '__main__':
    main()
