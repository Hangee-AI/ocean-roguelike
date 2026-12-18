#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-07 三视口 before/after 截图（海图选择 / 船坞 / 图鉴 / 模式选择）。"""
from __future__ import annotations
import argparse, json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

VIEWS = [(1280, 720), (960, 540), (390, 844)]
SCREENS = ['menu', 'worldmap', 'worldmap_locked', 'shipyard', 'shipviewer', 'codex_old', 'codex_new', 'modes']

PREP = r"""
async () => {
  const g = window.__game;
  g.running = false;
  try { await document.fonts.ready; } catch (e) {}
  try { g.images.ensureIcons && g.images.ensureIcons(); } catch (e) {}
  try { g.images.ensureExtra && g.images.ensureExtra(); } catch (e) {}
  try {
    if (g.images.ensureP20) {
      const atlas = await g.images.ensureP20();
      if (atlas) await atlas.preload();
    }
  } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 5000) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    if (!imgs.some((im) => im && !im.__ready)) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  g.sound.update = () => {}; g.sound.play = () => {};
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.menu.time = 4; if (g.menu.bg) g.menu.bg._artAt = 0; g.menu.pressed = null; g.menu._unlockToast = null;
  return true;
}
"""

def start_server(root):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                            cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f'http://127.0.0.1:{port}'
    for _ in range(120):
        try:
            with urllib.request.urlopen(f'{base}/preview.html', timeout=0.5) as r:
                if r.status == 200:
                    return proc, base
        except Exception:
            time.sleep(0.05)
    proc.kill(); raise RuntimeError('server failed')

def setup(page, screen):
    page.evaluate(PREP)
    if screen == 'menu':
        page.evaluate("""() => { const g=__game; g.scene='menu'; g.menu._closeModals&&g.menu._closeModals(); g.menu.showShipyard=false; g.menu.showCodex=false; g.menu.showModes=false; g.render(); g.render(); }""")
    elif screen == 'worldmap':
        page.evaluate("""() => { const g=__game; g.scene='menu'; g.menu._closeModals&&g.menu._closeModals(); g.enterWorld(); if(g.world.storyCard) g.world._closeStory(true); g.world.time=0.5; g.render(); g.render(); }""")
    elif screen == 'worldmap_locked':
        page.evaluate("""() => { const g=__game; g.scene='menu'; g.menu._closeModals&&g.menu._closeModals(); g.enterWorld(); if(g.world.storyCard) g.world._closeStory(true); if(g.world.routeCards){ const c=g.world.routeCards.find(c=>c.id==='strait'); if(c) g.world.onTap(c.x+8,c.y+8); } g.world.time=0.5; g.render(); g.render(); }""")
    elif screen == 'shipyard':
        page.evaluate("""() => { const g=__game; g.scene='menu'; g.menu._closeModals&&g.menu._closeModals('showShipyard'); g.menu.showShipyard=true; g.menu.time=4; g.render(); g.render(); }""")
    elif screen == 'shipviewer':
        page.evaluate("""() => { const g=__game; g.scene='menu'; g.menu._closeModals&&g.menu._closeModals('showShipViewer'); g.menu._openShipViewer(); g.menu.time=4; g.render(); g.render(); }""")
    elif screen == 'codex_old':
        page.evaluate("""() => { const g=__game; g.scene='menu'; g.menu._closeModals&&g.menu._closeModals('showCodex'); g.menu.showCodex=true; g.menu.codexTab=0; g.render(); g.render(); }""")
    elif screen == 'codex_new':
        page.evaluate("""() => { const g=__game; g.scene='menu'; g.menu._closeModals&&g.menu._closeModals('showCodex'); g.menu.showCodex=true; g.menu.codexTab=(g.menu._codexRects().tabs.length>=16?15:9); g.render(); g.render(); }""")
    elif screen == 'modes':
        page.evaluate("""() => { const g=__game; g.scene='menu'; g.menu._closeModals&&g.menu._closeModals('showModes'); g.menu.showModes=true; g.menu._layoutModes(); g.render(); g.render(); }""")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default=str(pathlib.Path(__file__).resolve().parents[4]))
    ap.add_argument('--out', required=True)
    ap.add_argument('--screens', default=','.join(SCREENS))
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    out = pathlib.Path(args.out).resolve(); out.mkdir(parents=True, exist_ok=True)
    screens = [s for s in args.screens.split(',') if s]
    proc, base = start_server(root)
    try:
        with sync_playwright() as pw:
            try:
                br = pw.chromium.launch(channel='chrome', headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
            except Exception:
                br = pw.chromium.launch(executable_path='/opt/google/chrome/chrome', headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
            report = {}
            for w, h in VIEWS:
                for screen in screens:
                    ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
                    page = ctx.new_page(); page.set_default_timeout(60000)
                    errs = []
                    page.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'WebSocket' not in m.text else None)
                    page.on('pageerror', lambda e: errs.append(str(e)))
                    page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
                    page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
                    setup(page, screen)
                    page.wait_for_timeout(120)
                    fn = out / f'{screen}_{w}x{h}.png'
                    page.screenshot(path=str(fn))
                    report[f'{screen}_{w}x{h}'] = {'file': str(fn), 'errs': errs[:3]}
                    ctx.close()
            br.close()
    finally:
        try: proc.terminate()
        except Exception: pass
    (out / 'capture.json').write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(json.dumps(report, ensure_ascii=False)[:2000])

if __name__ == '__main__':
    main()
