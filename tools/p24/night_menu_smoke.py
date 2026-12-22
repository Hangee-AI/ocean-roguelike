#!/usr/bin/env python3
"""长夜灯下主菜单 · 真实点击冒烟（各视口：CTA → 出海准备；导航/子导航逐项可点）"""
import sys, json
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8125/preview.html"

JS_RECTS = """() => {
  const m = window.__game && window.__game.menu;
  if (!m) return null;
  const sa = m.safe || {left:0, top:0};
  const out = [];
  for (const b of m.buttons) out.push({id:b.id, kind:b.kind, x:b.x+sa.left+Math.min(b.w/2, b.w-10), y:b.y+sa.top+Math.min(b.h/2, b.h-8), w:b.w, h:b.h});
  return {btns: out, chips: (m._chips||[]).map(c=>({id:c.id, x:c.x+sa.left+c.w/2, y:c.y+sa.top+c.h/2}))};
}"""

def run(w, h):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/local/bin/chromium', headless=True, args=['--no-sandbox'])
        pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
        pg.goto(URL, wait_until='load', timeout=60000)
        pg.wait_for_function("window.__game && window.__game.menu && window.__game.menu._night", timeout=60000)
        pg.wait_for_timeout(1800)
        info = pg.evaluate(JS_RECTS)
        res = {}
        for btn in info['btns']:
            if btn['id'] == 'world':
                res['world'] = 'skip-click(mode switch)'
                continue
            pg.evaluate("() => { const m = window.__game.menu; m.showPrep=m.showShipyard=m.showCodex=m.showMore=m.showSettings=m.showDaily=m.showBoard=m.showLobby=false; }")
            pg.wait_for_timeout(60)
            pg.mouse.click(btn['x'], btn['y'])
            pg.wait_for_timeout(160)
            st = pg.evaluate("() => { const g = window.__game, m = g.menu; return m ? {prep:!!m.showPrep, yard:!!m.showShipyard, codex:!!m.showCodex, more:!!m.showMore, settings:!!m.showSettings, daily:!!m.showDaily, board:!!m.showBoard, lobby:!!m.showLobby, sfx: m._lastSfx||''} : {gone:true, state: (g.state||g.mode||'')+''}; }")
            res[btn['id']] = st
        for c in info['chips']:
            pg.evaluate("() => { const m = window.__game.menu; m.showPrep=m.showModes=m.showShipViewer=false; }")
            pg.wait_for_timeout(60)
            pg.mouse.click(c['x'], c['y'])
            pg.wait_for_timeout(160)
            res['chip:' + c['id']] = pg.evaluate("() => { const m = window.__game.menu; return {modes:!!m.showModes, viewer:!!m.showShipViewer}; }")
        print(w, 'x', h, json.dumps(res, ensure_ascii=False))
        b.close()

if __name__ == '__main__':
    for (w, h) in [(1280, 720), (844, 390), (390, 844)]:
        run(w, h)