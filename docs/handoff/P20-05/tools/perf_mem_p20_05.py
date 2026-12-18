#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-05 内存对照（公平口径）：先等图标/非战斗重图预热完成，再进同一重场景读数。

用法：
  python3 perf_mem_p20_05.py --root <repo> --label after --out <json>
基线：--root /tmp/base-p19-rc1 --label p19-rc1
输出：三视口高画质下的 textureMB / heap / 合计，用于与 p19-rc1 的 95% 门槛比较。
"""
from __future__ import annotations
import argparse, json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

VIEWS = [(1280, 720), (960, 540), (390, 844)]
SETUP = """() => {
  const g = __game;
  g.running = false;
  if (g.menu && g.menu._closeModals) g.menu._closeModals();
  g.menu.selectedMode = g.menu.modes.findIndex(m => m.id === 'solo');
  g.startRun();
  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
  if (g.levelup) { if (g.levelup._hardClose) g.levelup._hardClose(); else if (g.levelup.active) g.levelup.close(); }
  const p = g.players[0];
  for (const id of Object.keys(p.weapons)) {
    p.weapons[id] = 5;
    if (id === 'broadside') { if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(5); if (p.cannon && p.cannon.evolve) p.cannon.evolve(); }
    else if (p[id] && p[id].setLevel) p[id].setLevel(5);
  }
  p.ship.invincible = 999;
  g.director.time = 166;
  if (g.boss && g.boss.spawn) g.boss.spawn({ x: g.mapGen.map.center.x, y: g.mapGen.map.center.y });
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  for (let i = 0; i < 90; i++) {
    if (g.levelup && g.levelup.active) {
      if (g.levelup._hardClose) g.levelup._hardClose(); else g.levelup.close();
      for (const q of g.players) q.pendingLevels = 0;
      g._pendingLevels = 0;
    }
    p.ship.invincible = 999;
    g.update(1 / 30);
  }
  g.render();
  const m = g.memStats(true);
  return {
    textureMB: m.textureMB, textureMPx: m.textureMPx,
    heapUsedMB: m.heap ? m.heap.usedMB : null,
    heapTotalMB: m.heap ? m.heap.totalMB : null,
    textures: m.textures.length,
    iconsLoaded: g.images ? Object.keys(g.images._imgs || {}).filter(k => g.images._imgs[k] && g.images._imgs[k].__ready).length : 0,
    canvas: { dpr: g.dpr, tier: g.renderTier, w: g.canvas.width, h: g.canvas.height },
  };
}"""


def start_server(root: pathlib.Path):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    p = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                         cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f'http://127.0.0.1:{port}/preview.html'
    for _ in range(200):
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200: return p, url
        except Exception: time.sleep(0.05)
    p.terminate(); raise RuntimeError('server timeout')


def launch(pw):
    for cand in ('/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True,
                                      args=['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--expose-gc', '--enable-precise-memory-info'])
    return pw.chromium.launch(headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--label', default='after')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    root = pathlib.Path(a.root).resolve()
    proc, url = start_server(root)
    out = {'label': a.label, 'root': str(root), 'configs': {}}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for (w, h) in VIEWS:
                tag = f'{w}x{h}-high'
                ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
                page = ctx.new_page(); page.set_default_timeout(120000)
                page.goto(f'{url}?seed=scan11&tlm=off&tier=high', wait_until='load')
                page.wait_for_function('window.__game && window.__game._worldReady', timeout=90000)
                # 等启动后的空闲预热定时器（1200ms 图标 / 1800ms 重图）全部落完，再以同一口径测量
                page.wait_for_function("""() => {
                  const im = window.__game && window.__game.images;
                  if (!im || !im._iconsLoaded || !im._extraLoaded) return false;
                  const vals = Object.values(im._imgs || {});
                  return vals.length >= 100 && vals.filter(x => x && x.__ready).length >= 100;
                }""", timeout=30000)
                page.wait_for_timeout(500)
                res = page.evaluate(SETUP)
                out['configs'][tag] = res
                print(f"[{a.label}] {tag}: tex={res['textureMB']}MB heap={res['heapUsedMB']}MB images={res['iconsLoaded']} textures={res['textures']}")
                ctx.close()
            browser.close()
    finally:
        try: proc.terminate()
        except Exception: pass
    pathlib.Path(a.out).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
    print('wrote', a.out)


if __name__ == '__main__':
    main()
