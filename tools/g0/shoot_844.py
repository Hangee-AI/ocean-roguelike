#!/usr/bin/env python3
"""G0 验收：844×390 实机截图（升级卡 + 升级后战斗）与数据。"""
import json, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
W, H = 844, 390
URL = 'http://127.0.0.1:8125/preview.html?seed=g0844&tlm=off&v=shot'


def main():
    errors, bad = [], []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/local/bin/chromium', headless=True,
                              args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        pg = b.new_page(viewport={'width': W, 'height': H})
        pg.on('pageerror', lambda e: errors.append('PE:' + str(e)))
        pg.on('console', lambda m: errors.append('CE:' + m.text) if m.type == 'error' else None)
        pg.on('response', lambda r: bad.append({'status': r.status, 'url': r.url}) if r.status >= 400 else None)
        pg.goto(URL, wait_until='load')
        t0 = time.time()
        card_shot = battle = False
        picked = False
        # 实测一次触摸拖动：解锁音频并让船动起来
        pg.wait_for_timeout(900)
        pg.mouse.move(W / 2, H / 2)
        pg.mouse.down()
        pg.mouse.move(W / 2 + 80, H / 2 + 10, steps=6)
        pg.wait_for_timeout(600)
        pg.mouse.up()
        while time.time() - t0 < 22:
            pg.wait_for_timeout(80)
            st = pg.evaluate('''()=>{const g=window.__game;if(!g||!g.g0||!g.director)return null;return {t:+g.director.time.toFixed(2),card:!!g.g0.card,up:g.g0.upgrades};}''')
            if not st:
                continue
            if st['card']:
                if not card_shot:
                    pg.wait_for_timeout(120)
                    pg.screenshot(path=str(ROOT / 'docs/G0/shots/g0_card_844x390.png'))
                    card_shot = True
                if not picked:
                    r = pg.evaluate('()=>{const rr=window.__game.g0.cardRects()[0];return {x:rr.x+rr.w/2,y:rr.y+rr.h/2};}')
                    pg.mouse.click(r['x'], r['y'])
                    picked = True
                continue
            if picked and not battle and st['t'] >= 15.7:
                pg.screenshot(path=str(ROOT / 'docs/G0/shots/g0_battle_844x390.png'))
                battle = True
                break
        summary = pg.evaluate('()=>window.__game.g0.summary()')
        b.close()
    ev = {'view': f'{W}x{H}', 'summary': summary, 'errors': errors[:20], 'badResponses': bad[:20]}
    (ROOT / 'docs/G0/g0_844.json').write_text(json.dumps(ev, ensure_ascii=False, indent=2))
    print(json.dumps(ev, ensure_ascii=False)[:1800])


if __name__ == '__main__':
    main()