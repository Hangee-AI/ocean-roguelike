#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E2 交付探针：三视口（320/390/1280）实跑，console/pageerror/HTTP 必须为 0。

用法（仓库根目录）：
    python3 docs/handoff/P18-E2/tools/probe_p18e2.py
产出：
    docs/handoff/P18-E2/evidence/probe.json
    docs/handoff/P18-E2/evidence/viewport_320.png / 390 / 1280
"""
import asyncio, json, subprocess, sys, time
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[4]
EV = Path(__file__).resolve().parents[1] / 'evidence'
EV.mkdir(parents=True, exist_ok=True)
PORT = 19300 + int(time.time()) % 200
CHROME = '/opt/google/chrome/chrome'
VIEWS = [('320', 320, 568), ('390', 390, 844), ('1280', 1280, 720)]

async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
                           cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    rep = {'views': {}, 'console': 0, 'pageerror': 0, 'http': 0}
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, headless=True,
                                        args=['--no-sandbox', '--use-gl=swiftshader'])
            for tag, w, h in VIEWS:
                pg = await b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
                rec = {'console': [], 'pageerror': [], 'http': []}
                pg.on('console', lambda m: rec['console'].append(m.text) if m.type == 'error' else None)
                pg.on('pageerror', lambda e: rec['pageerror'].append(str(e)))
                pg.on('response', lambda r: rec['http'].append(f'{r.status} {r.url}') if r.status >= 400 else None)
                await pg.goto(f'http://127.0.0.1:{PORT}/preview.html?seed=scan0&tlm=off&auto=1&warp=22&clear=1&god=1&spot=auto', wait_until='load')
                await pg.wait_for_function('window.__game && window.__game._worldReady', timeout=30000)
                await pg.wait_for_timeout(500)
                await pg.evaluate('__game.running=false; __game.render()')
                await pg.wait_for_timeout(80)
                await pg.screenshot(path=str(EV / f'viewport_{tag}.png'))
                rep['views'][tag] = {k: len(v) for k, v in rec.items()}
                rep['console'] += len(rec['console'])
                rep['pageerror'] += len(rec['pageerror'])
                rep['http'] += len(rec['http'])
                if rec['console'] or rec['pageerror'] or rec['http']:
                    rep['views'][tag]['details'] = rec
                await pg.close()
            await b.close()
    finally:
        srv.terminate()
    rep['pass'] = (rep['console'] == 0 and rep['pageerror'] == 0 and rep['http'] == 0)
    (EV / 'probe.json').write_text(json.dumps(rep, ensure_ascii=False, indent=1))
    print(json.dumps(rep, ensure_ascii=False))
    return 0 if rep['pass'] else 1

if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
