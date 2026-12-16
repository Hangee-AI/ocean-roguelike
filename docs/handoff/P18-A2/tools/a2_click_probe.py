#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-A2 三视口点击路径探针（沿用 P18-E3 点击探针脚本，仅改输出目录；真实鼠标点击）。
运行：python docs/handoff/P18-A2/tools/a2_click_probe.py
输出：docs/handoff/P18-A2/evidence/probe/a2_click_probe.json + probe/screenshots/<视口>/*.png
"""
import asyncio, subprocess, time, sys, os, json, pathlib
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / 'docs/handoff/P18-A2/evidence/probe/screenshots'
EVID = ROOT / 'docs/handoff/P18-A2/evidence/probe'
PORT = 8820
VIEWS = [(320, 568), (390, 844), (1280, 720)]


async def run():
    res = {}
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
                           cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(channel='chrome', headless=True, args=['--no-sandbox', '--disable-gpu'])
            for (w, h) in VIEWS:
                page = await browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
                errs = []; http = []
                page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
                page.on('pageerror', lambda e: errs.append(str(e)))
                page.on('response', lambda r: http.append(r.status) if r.status >= 400 else None)
                await page.goto(f'http://127.0.0.1:{PORT}/preview.html?seed=scan0&tlm=off', wait_until='load')
                await page.wait_for_function('window.__game && window.__game._worldReady', timeout=30000)
                await page.evaluate('window.__game.running=false')
                d = OUT / f'{w}x{h}'; d.mkdir(parents=True, exist_ok=True)

                async def snap(name):
                    await page.evaluate('window.__game.render()')
                    await page.wait_for_timeout(40)
                    await page.screenshot(path=str(d / f'{name}.png'))

                async def click_rect(js):
                    r = await page.evaluate(js)
                    if not r:
                        return None
                    await page.mouse.click(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2)
                    await page.wait_for_timeout(90)
                    return r

                r = {}
                # 1) 主菜单 → 开局：1 次点击
                before = await page.evaluate('window.__game.scene')
                start_btn = await click_rect("(()=>{const b=(__game.menu.buttons||[]).find(x=>x.id==='start'); return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null;})()")
                r['start'] = {'before': before, 'after': await page.evaluate('window.__game.scene'), 'clicks': 1,
                              'hits': start_btn is not None and start_btn['h'] >= 44}
                await page.evaluate('window.__game.running=false; window.__game.render()')
                await snap('click_1_start_game')
                await page.evaluate('window.__game._toMenu(); window.__game.menu._layout()')
                # 2) 选船：开船型层 → 选第 2 艘 → 设为在用 → 关闭
                chip = await click_rect("(()=>{const c=__game.menu._chips.find(x=>x.id==='ship'); return {x:c.x,y:c.y,w:c.w,h:c.h};})()")
                opened = await page.evaluate('window.__game.menu.showShipViewer')
                await snap('click_2_ship_viewer')
                await click_rect("(()=>{const r=__game.menu._shipRosterRects[1]; return {x:r.x,y:r.y,w:r.w,h:r.h};})()")
                focus = await page.evaluate('__game.menu.shipFocus')
                await click_rect("(()=>{const r=__game.menu._shipUse; return {x:r.x,y:r.y,w:r.w,h:r.h};})()")
                ship = await page.evaluate('__game.menu.selectedShip')
                await click_rect("(()=>{const r=__game.menu._shipClose; return {x:r.x,y:r.y,w:r.w,h:r.h};})()")
                closed = await page.evaluate('!window.__game.menu.showShipViewer')
                r['ship'] = {'chip_h': chip['h'], 'opened': opened, 'focus': focus, 'selectedShip': ship,
                             'closed': closed, 'use_h': await page.evaluate('__game.menu._shipUse.h')}
                # 3) 模式选择
                await click_rect("(()=>{const c=__game.menu._chips.find(x=>x.id==='mode'); return {x:c.x,y:c.y,w:c.w,h:c.h};})()")
                mopened = await page.evaluate('window.__game.menu.showModes')
                await snap('click_3_modes')
                row = await click_rect("(()=>{const r=__game.menu._modeRows[1]; return {x:r.x,y:r.y,w:r.w,h:r.h};})()")
                mode = await page.evaluate('window.__game.menu.selectedMode')
                r['modes'] = {'opened': mopened, 'row_h': row['h'] if row else None, 'selectedMode': mode}
                await page.evaluate('window.__game.menu.selectedMode=-1')
                # 4) 设置：打开 → 点击文字大小 → 点击色盲 → 复位
                await click_rect("(()=>{const b=(__game.menu.buttons||[]).find(x=>x.id==='settings'); return {x:b.x,y:b.y,w:b.w,h:b.h};})()")
                sopened = await page.evaluate('window.__game.menu.showSettings')
                await snap('click_4_settings')
                rowt = await page.evaluate("(()=>{const r=__game.menu._settingsRows.find(x=>x.key==='text'); return {x:r.x,y:r.y,w:r.w,h:r.h};})()")
                await page.mouse.click(rowt['x'] + rowt['w'] / 2, rowt['y'] + rowt['h'] / 2)
                await page.wait_for_timeout(80)
                ts = await page.evaluate('__game.settings.textScale')
                rowc = await page.evaluate("(()=>{const r=__game.menu._settingsRows.find(x=>x.key==='colorblind'); return {x:r.x,y:r.y,w:r.w,h:r.h};})()")
                await page.mouse.click(rowc['x'] + rowc['w'] / 2, rowc['y'] + rowc['h'] / 2)
                await page.wait_for_timeout(80)
                cb = await page.evaluate('__game.settings.colorblind')
                await page.evaluate("__game.settings.cycleText(); __game.settings.cycleText(); if(__game.settings.colorblind) __game.settings.toggle('colorblind'); __game.menu.showSettings=false;")
                r['settings'] = {'opened': sopened, 'textScaleAfterClick': ts, 'colorblindAfterClick': cb, 'row_h': rowt['h']}
                # 5) 开局 → 升级面板：真点两张卡（A1 单面板双选）
                await page.evaluate('__game.menu._layout()')
                await click_rect("(()=>{const b=(__game.menu.buttons||[]).find(x=>x.id==='start'); return {x:b.x,y:b.y,w:b.w,h:b.h};})()")
                await page.evaluate("""(()=>{const g=__game; g.running=false; const p=g.players[0]; p.pendingLevels=2; p.level=1; g._openChoices(p); if(g.levelup){g.levelup.gate=0; g.levelup.time=1;} g.render();})()""")
                await snap('click_5_levelup_before')
                cards = await page.evaluate('__game.levelup.cards.map(c=>({x:c.x,y:c.y,w:c.w,h:c.h}))')
                picks0 = await page.evaluate('__game.levelup.picksRequired')
                await page.mouse.click(cards[0]['x'] + cards[0]['w'] / 2, cards[0]['y'] + cards[0]['h'] / 2)
                await page.wait_for_timeout(60)
                mid = await page.evaluate('({active:__game.levelup.active,left:__game.levelup.picksLeft,picked:__game.levelup.pickedSet.size})')
                cards2 = await page.evaluate('__game.levelup.cards.map(c=>({x:c.x,y:c.y,w:c.w,h:c.h}))')
                idx2 = 1 if len(cards2) > 1 else 0
                await page.mouse.click(cards2[idx2]['x'] + cards2[idx2]['w'] / 2, cards2[idx2]['y'] + cards2[idx2]['h'] / 2)
                await page.wait_for_timeout(80)
                end = await page.evaluate('({active:__game.levelup.active,left:__game.levelup.picksLeft,picked:__game.levelup.pickedList.length})')
                r['levelup'] = {'required': picks0, 'card_h': cards[0]['h'], 'mid': mid, 'end': end}
                # 6) 结算：再闯一潮 / 收帆回港
                await page.evaluate("(()=>{const g=__game; if(g.levelup) g.levelup._hardClose(); g._finishRun(true); if(g.result) g.result.time=1.2; g.render();})()")
                await snap('click_6_result')
                btns = await page.evaluate('__game.result.buttons.map(b=>({id:b.id,x:b.x,y:b.y,w:b.w,h:b.h}))')
                again = [b for b in btns if b['id'] == 'again'][0]
                await page.mouse.click(again['x'] + again['w'] / 2, again['y'] + again['h'] / 2)
                await page.wait_for_timeout(150)
                restarted = await page.evaluate('({scene:__game.scene,finished:__game.finished})')
                await page.evaluate("(()=>{const g=__game; g.running=false; g._finishRun(true); if(g.result) g.result.time=1.2; g.render();})()")
                btns2 = await page.evaluate('__game.result.buttons.map(b=>({id:b.id,x:b.x,y:b.y,w:b.w,h:b.h}))')
                menuB = [b for b in btns2 if b['id'] == 'menu'][0]
                await page.mouse.click(menuB['x'] + menuB['w'] / 2, menuB['y'] + menuB['h'] / 2)
                await page.wait_for_timeout(100)
                back = await page.evaluate('__game.scene')
                r['result'] = {'again_h': again['h'], 'restarted': restarted, 'menu_h': menuB['h'], 'back': back}
                r['errors'] = errs[:5]; r['http'] = http[:5]
                res[f'{w}x{h}'] = r
                print(w, h, json.dumps(r, ensure_ascii=False), flush=True)
                await page.close()
            await browser.close()
    finally:
        srv.terminate()
    EVID.mkdir(parents=True, exist_ok=True)
    (EVID / 'a2_click_probe.json').write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    asyncio.run(run())
