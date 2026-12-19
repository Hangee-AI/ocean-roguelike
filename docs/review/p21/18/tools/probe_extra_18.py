#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-18 补充探针：船型页「设为在用」↔备战同步、再战复用配置、同屏双人、锁定态回执、关闭/返回。
输出 docs/review/p21/18/probe_extra.json（只读运行时，不改源码）。
"""
from __future__ import annotations
import json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = pathlib.Path(__file__).resolve().parents[1]
BASE = 'http://127.0.0.1:{port}/preview.html?seed=scan0&tlm=off'
MIXED_META = {"v":1,"relics":500,"upgrades":{"hull":1,"sail":1,"ballistaUnlock":1,"lightningUnlock":1,"dolphinUnlock":1},"loadout":["ballista"],"ship":"sail"}
WORLD_ICE = {"v":2,"blueprints":["ship_icebreaker"],"regions":{},"clues":{},"story":{"chapter":1,"stage":1,"ending":False,"nodes":[]},"pity":{"clueMiss":0},"daily":{"day":"","runs":{}},"tide":{},"updatedAt":1}

def start_server():
    for _ in range(30):
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
        proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                                cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        url = BASE.format(port=port)
        for _ in range(100):
            if proc.poll() is not None: break
            try:
                with urllib.request.urlopen(url, timeout=0.4) as r:
                    if r.status == 200: return proc, url
            except Exception: time.sleep(0.05)
        proc.terminate()
    raise RuntimeError('server failed')

def launch(pw):
    for kw in ({'channel':'chrome'}, {'channel':'msedge'}, {'executable_path':'/opt/google/chrome/chrome'}, {}):
        try: return pw.chromium.launch(headless=True, args=['--no-sandbox'], **kw)
        except Exception: pass
    raise RuntimeError('chrome failed')

def read_store(page, k):
    return page.evaluate("""(k)=>{try{let v=JSON.parse(localStorage.getItem(k)||'null');for(let i=0;i<2&&typeof v==='string';i++)v=JSON.parse(v);return v;}catch(e){return null;}}""", k)

def open_page(browser, port, w=1280, h=720, saves=None):
    ctx = browser.new_context(viewport={'width': w, 'height': h})
    page = ctx.new_page(); errs = []
    page.on('console', lambda m: errs.append(('console', m.type, m.text)) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errs.append(('pageerror', str(e))))
    page.goto(BASE.format(port=port), wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
    if saves:
        for k, v in saves.items():
            page.evaluate("([k,v])=>localStorage.setItem(k,v)", [k, json.dumps(v, ensure_ascii=False)])
        page.reload(wait_until='load')
        page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
    page.wait_for_timeout(400)
    page.evaluate("window.__game.sound.play=()=>{}; window.__game.sound.update=()=>{};")
    return ctx, page, errs

def tap(page, expr, wait=120):
    r = page.evaluate(expr)
    page.mouse.move(r['x']+r['w']/2, r['y']+r['h']/2); page.wait_for_timeout(50)
    page.mouse.click(r['x']+r['w']/2, r['y']+r['h']/2); page.wait_for_timeout(wait)
    return r

def main():
    srv, url = start_server(); port = int(url.split(':')[2].split('/')[0])
    data = {}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            try:
                # A 船型页 ↔ 备战一致 + 重启持久化
                ctx, page, errs = open_page(browser, port, 1280, 720, {'nuchaogufan_meta_v1': MIXED_META, 'nuchaogufan_world_v1': WORLD_ICE})
                page.evaluate('__game.running=false')
                page.evaluate("__game.menu._openShipViewer(); __game.render();")
                # 点撞角船名片 → 设为在用
                tap(page, '__game.menu._shipRosterRects[1]', 120)
                tap(page, '__game.menu._shipUse', 150)
                a1 = page.evaluate("({viewerUse:__game.menu.ships[__game.menu.selectedShip].id, metaShip:__game.meta.shipId(), msg:__game.menu._shipMsg, store:JSON.parse(localStorage.getItem('nuchaogufan_meta_v1')||'null')})")
                page.evaluate('__game.menu.showShipViewer=false; __game.menu.openPrep({from:"probe"}); __game.render();')
                a2 = page.evaluate("({prepShip:__game.menu.currentShipId(), focus:__game.menu._prepFocus, inUseTags:__game.menu._shipRoster().map(s=>[s.id,__game.menu._shipInUse(s)])})")
                # 备战选灯船 → 回船型页应显示在用灯船
                tap(page, '__game.menu._prepShipRects[2]', 150)
                a3 = page.evaluate("({prepShip:__game.menu.currentShipId(), metaShip:__game.meta.shipId()})")
                page.evaluate('__game.menu.closePrep(); __game.menu._openShipViewer(); __game.render();')
                a4 = page.evaluate("({viewerSelected:__game.menu.ships[__game.menu.selectedShip].id, focusShip:__game.menu._shipRoster()[__game.menu.shipFocus].id, inUse:__game.menu._shipInUse(__game.menu._shipRoster()[__game.menu.shipFocus])})")
                page.reload(wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
                a5 = page.evaluate("({afterReload:__game.menu.currentShipId(), metaShip:__game.meta.shipId()})")
                data['shipSync'] = {'setInViewer': a1, 'prepAfterViewer': a2, 'setInPrep': a3, 'viewerAfterPrep': a4, 'afterReload': a5, 'errs': errs[:5]}
                ctx.close()

                # B 锁定态 / 关闭 / 返回
                ctx, page, errs = open_page(browser, port, 320, 568, {'nuchaogufan_meta_v1': MIXED_META, 'nuchaogufan_world_v1': WORLD_ICE})
                page.evaluate('__game.running=false')
                tap(page, "__game.menu.buttons.find(x=>x.id==='start')", 180)
                tap(page, '__game.menu._prepShipRects[4]', 100)  # 渔火号 locked
                lockShip = page.evaluate("({ship:__game.menu.currentShipId(), focus:__game.menu._prepFocus, msg:__game.menu._prepMsg})")
                tap(page, '__game.menu._prepWeaponRects[5]', 100)  # 唤潮螺 locked
                lockWpn = page.evaluate("({loadout:[...__game.meta.loadout], msg:__game.menu._prepMsg})")
                tap(page, '__game.menu._prepModeRow', 100)
                modeOverPrep = page.evaluate("({showPrep:__game.menu.showPrep, showModes:__game.menu.showModes, fromPrep:__game.menu._modesFromPrep})")
                tap(page, '__game.menu._modeClose', 100)
                modeClosed = page.evaluate("({showPrep:__game.menu.showPrep, showModes:__game.menu.showModes})")
                tap(page, '__game.menu._prepClose', 100)
                closedX = page.evaluate("({showPrep:__game.menu.showPrep, scene:__game.scene})")
                tap(page, "__game.menu.buttons.find(x=>x.id==='start')", 120)
                tap(page, '__game.menu._prepBack', 100)
                backed = page.evaluate("({showPrep:__game.menu.showPrep, scene:__game.scene})")
                data['lockedAndClose'] = {'lockedShip': lockShip, 'lockedWeapon': lockWpn, 'modeOpen': modeOverPrep, 'modeClosedReturnsPrep': modeClosed, 'closeX': closedX, 'back': backed, 'errs': errs[:5]}
                ctx.close()

                # C 再战：复用配置但仍先进备战，确认后同配置进局
                ctx, page, errs = open_page(browser, port, 1280, 720, {'nuchaogufan_meta_v1': MIXED_META, 'nuchaogufan_world_v1': WORLD_ICE})
                tap(page, "__game.menu.buttons.find(x=>x.id==='start')", 180)
                tap(page, '__game.menu._prepShipRects[1]', 120)      # 撞角船
                tap(page, '__game.menu._prepWeaponRects[1]', 120)    # 引雷桅杆
                tap(page, '__game.menu._prepGo', 500)
                before = page.evaluate("({scene:__game.scene, ship:__game.players[0].ship.shipId, weapons:Object.fromEntries(Object.entries(__game.players[0].weapons).filter(([k,v])=>v>0))})")
                page.evaluate("""()=>{const g=__game; g.director.time=10; g.finished=false; g._finishRun(false); g.update(0.016); g.render();}""")
                page.wait_for_timeout(150)
                page.evaluate('__game.running=false')
                againRect = page.evaluate("(()=>{const b=__game.result.buttons.find(b=>b.id==='again'); return b.hit||b;})()")
                page.mouse.click(againRect['x']+againRect['w']/2, againRect['y']+againRect['h']/2)
                page.wait_for_timeout(150)
                page.evaluate('__game.render()')
                mid = page.evaluate("({scene:__game.scene, showPrep:__game.menu.showPrep, ship:__game.menu.currentShipId(), loadout:[...__game.meta.loadout], carried:__game.menu._prepCarried().map(x=>x.id)})")
                # 再战里改配置：换灯船 + 卸掉 ballista 装 dolphin
                tap(page, '__game.menu._prepShipRects[2]', 120)
                tap(page, '__game.menu._prepWeaponRects[2]', 120)
                tap(page, '__game.menu._prepGo', 500)
                after = page.evaluate("({scene:__game.scene, ship:__game.players[0].ship.shipId, weapons:Object.fromEntries(Object.entries(__game.players[0].weapons).filter(([k,v])=>v>0)), loadout:[...__game.meta.loadout]})")
                data['again'] = {'firstRun': before, 'afterResultAgainTap': mid, 'afterConfirmEdited': after, 'errs': errs[:5]}
                ctx.close()

                # D 同屏双人：备战切模式后确认，双人配置一致
                ctx, page, errs = open_page(browser, port, 390, 844, {'nuchaogufan_meta_v1': MIXED_META, 'nuchaogufan_world_v1': WORLD_ICE})
                page.evaluate('__game.running=false')
                tap(page, "__game.menu.buttons.find(x=>x.id==='start')", 180)
                tap(page, '__game.menu._prepModeRow', 150)
                ci = page.evaluate("__game.menu._modeItems.findIndex(it=>it.m&&it.m.id==='coop')")
                tap(page, f'__game.menu._modeRows[{ci}]', 150)
                mid2 = page.evaluate("({showPrep:__game.menu.showPrep, mode:(__game.menu.modes[__game.menu.selectedMode]||{}).id})")
                tap(page, '__game.menu._prepShipRects[1]', 100)
                tap(page, '__game.menu._prepGo', 600)
                coop = page.evaluate("({scene:__game.scene, mode:(__game.menu.modes[__game.menu.selectedMode]||{}).id, players:__game.players.length, ships:__game.players.map(p=>p.ship.shipId), weapons:__game.players.map(p=>Object.fromEntries(Object.entries(p.weapons).filter(([k,v])=>v>0)))})")
                data['coop'] = {'afterModePick': mid2, 'inGame': coop, 'errs': errs[:5]}
                ctx.close()
            finally:
                browser.close()
    finally:
        srv.terminate()
        try: srv.wait(timeout=3)
        except Exception: srv.kill()
    (OUT / 'probe_extra.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(data, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    main()
