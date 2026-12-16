#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-SCORE 基线实测探针（海图/剧情卡/启航路径）：真实点击并记录耗时与截图。
运行：python3 docs/audit/P18-SCORE/evidence/p18_score_world_probe.py
输出：docs/audit/P18-SCORE/evidence/probe-world.json + docs/audit/P18-SCORE/shots/world-*.png
"""
import asyncio, subprocess, time, sys, json, pathlib
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
EVID = ROOT / 'docs/audit/P18-SCORE/evidence'
SHOTS = ROOT / 'docs/audit/P18-SCORE/shots'
PORT = 8843


async def run():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
                           cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.2)
    out = {}
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(channel='chrome', headless=True, args=['--no-sandbox', '--disable-gpu'])
            page = await browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=1)
            errs = []; http = []
            page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            page.on('pageerror', lambda e: errs.append(str(e)))
            page.on('response', lambda r: http.append(r.status) if r.status >= 400 else None)
            await page.goto(f'http://127.0.0.1:{PORT}/preview.html?seed=scan0&tlm=off', wait_until='load')
            await page.wait_for_function('window.__game && window.__game._worldReady', timeout=30000)

            async def click_js(js):
                r = await page.evaluate(js)
                if not r:
                    return None
                await page.mouse.click(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2)
                await page.wait_for_timeout(120)
                return r

            await click_js("(()=>{const b=(__game.menu.buttons||[]).find(x=>x.id==='world');return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null;})()")
            out['after_world_click'] = await page.evaluate('window.__game.scene')
            await page.wait_for_timeout(60)
            await page.screenshot(path=str(SHOTS / 'world-02-map-390x844.png'))
            out['world_state'] = await page.evaluate("(()=>{const w=__game.world;return {mode:w.mode,sel:w.sel&&w.sel.id,launch:w.launchRect,story:!!w.storyCard,storyTitle:w.storyCard&&w.storyCard.title,launchable:w.launchRect!=null,safe:__game.safe,viewW:__game.viewW,viewH:__game.viewH}})()")
            # 进入海图会自动弹区域引子剧情卡：如实点一次「继续」
            if await page.evaluate('!!(__game.world && __game.world.storyCard)'):
                await page.wait_for_timeout(40)
                await page.screenshot(path=str(SHOTS / 'world-03-story-auto-390x844.png'))
                await click_js("(()=>{const b=__game.world.storyBtn;return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null;})()")
                out['auto_story_closed'] = await page.evaluate('!__game.world.storyCard')
            await page.evaluate("(()=>{const w=__game.world;if(!w.launchRect && w.selectRecommended) w.selectRecommended();})()")
            await page.wait_for_timeout(40)
            await page.screenshot(path=str(SHOTS / 'world-04-region-390x844.png'))
            t1 = time.time()
            await click_js("(()=>{const b=__game.world.launchRect;return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null;})()")
            out['after_launch_click'] = await page.evaluate("(()=>{const w=__game.world;return {scene:__game.scene,story:!!w.storyCard,storyTitle:w.storyCard&&w.storyCard.title,storyMode:w.storyCard&&w.storyCard.mode,btn:w.storyBtn,launching:!!__game._launching,voyage:!!w.voyage,launchRect:w.launchRect}})()")
            if out['after_launch_click'].get('story') and out['after_launch_click'].get('btn'):
                await page.wait_for_timeout(40)
                await page.screenshot(path=str(SHOTS / 'world-05-story-card-390x844.png'))
                await click_js("(()=>{const b=__game.world.storyBtn;return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null;})()")
                out['story_after_btn_click'] = await page.evaluate("(()=>({story:!!__game.world.storyCard,scene:__game.scene,launching:!!__game._launching}))()")
            try:
                await page.wait_for_function("window.__game.scene==='game'", timeout=20000)
                out['launch_to_game_s'] = round(time.time() - t1, 3)
            except Exception as e:
                out['launch_to_game_s'] = None
                out['launch_wait_err'] = str(e)
            out['console_errors'] = errs[:10]
            out['http_errors'] = http[:10]
            await browser.close()
    finally:
        srv.terminate()
    (EVID / 'probe-world.json').write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    asyncio.run(run())
