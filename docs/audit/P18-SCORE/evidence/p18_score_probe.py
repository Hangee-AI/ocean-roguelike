#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-SCORE 基线实测探针：当前集成构建的主菜单→海图→剧情卡→局内真实点击路径与首屏耗时。
运行：python3 docs/audit/P18-SCORE/evidence/p18_score_probe.py
输出：docs/audit/P18-SCORE/evidence/probe-score.json + docs/audit/P18-SCORE/shots/*.png
"""
import asyncio, subprocess, time, sys, json, pathlib
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
EVID = ROOT / 'docs/audit/P18-SCORE/evidence'
SHOTS = ROOT / 'docs/audit/P18-SCORE/shots'
PORT = 8842


async def run():
    EVID.mkdir(parents=True, exist_ok=True)
    SHOTS.mkdir(parents=True, exist_ok=True)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
                           cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.2)
    out = {}
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(channel='chrome', headless=True,
                                              args=['--no-sandbox', '--disable-gpu'])
            page = await browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            errs = []; http = []
            page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            page.on('pageerror', lambda e: errs.append(str(e)))
            page.on('response', lambda r: http.append(r.status) if r.status >= 400 else None)
            t0 = time.time()
            await page.goto(f'http://127.0.0.1:{PORT}/preview.html?seed=scan0&tlm=off', wait_until='load')
            await page.wait_for_function('window.__game && window.__game._worldReady', timeout=30000)
            t_ready = time.time() - t0
            await page.evaluate('window.__game.running=false; window.__game.render()')
            await page.wait_for_timeout(50)
            await page.screenshot(path=str(SHOTS / '01-menu-390x844.png'))

            async def click_rect(js):
                r = await page.evaluate(js)
                if not r:
                    return None
                sa = await page.evaluate('window.__game.safe || {left:0,top:0}')
                await page.mouse.click(r['x'] + (sa.get('left') or 0) + r['w'] / 2,
                                       r['y'] + (sa.get('top') or 0) + r['h'] / 2)
                await page.wait_for_timeout(120)
                return r

            start_btn = await click_rect("(()=>{const b=(__game.menu.buttons||[]).find(x=>x.id==='start');return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null;})()")
            scene_after_start = await page.evaluate('window.__game.scene')
            out['menu_ready_s'] = round(t_ready, 3)
            out['start_button_h'] = start_btn['h'] if start_btn else None
            out['after_start_scene'] = scene_after_start
            if scene_after_start == 'world':
                await page.evaluate('window.__game.running=false; window.__game.render()')
                await page.wait_for_timeout(40)
                await page.screenshot(path=str(SHOTS / '02-worldmap-390x844.png'))
                # 若已有自动弹出的剧情卡，先记录并点击「继续」
                popped = await page.evaluate('!!(__game.world && __game.world.storyCard)')
                if popped:
                    await page.evaluate('window.__game.render()')
                    await page.screenshot(path=str(SHOTS / '03-story-auto-390x844.png'))
                    await click_rect("(()=>{const b=__game.world.storyBtn;return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null;})()")
                # 选中可启航区域并点击启航
                launch_rect = await page.evaluate("(()=>{const w=__game.world; if(!w.launchRect && w.suggest){w.selectRecommended&&w.selectRecommended();} const b=w.launchRect; return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null;})()")
                clicked_launch = False
                if launch_rect:
                    await click_rect("(()=>{const b=__game.world.launchRect;return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null;})()")
                    clicked_launch = True
                story = await page.evaluate("(()=>{const c=__game.world.storyCard; const b=__game.world.storyBtn; return c?{id:c.id,title:c.title,mode:c.mode,btn:b?{x:b.x,y:b.y,w:b.w,h:b.h}:null}:null;})()")
                out['launch_rect'] = launch_rect
                out['story_after_launch'] = story
                if story and story.get('btn'):
                    await page.evaluate('window.__game.render()')
                    await page.wait_for_timeout(40)
                    await page.screenshot(path=str(SHOTS / '03-story-card-390x844.png'))
                    await click_rect("(()=>{const b=__game.world.storyBtn;return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null;})()")
                    await page.wait_for_timeout(80)
                    out['story_after_click'] = await page.evaluate("(()=>({story:!!__game.world.storyCard,scene:__game.scene,launching:!!__game._launching}))()")
                    t1 = time.time()
                    try:
                        await page.wait_for_function("window.__game.scene==='game'", timeout=20000)
                        out['launch_to_game_s'] = round(time.time() - t1, 3)
                    except Exception as e:
                        out['launch_to_game_s'] = None
                        out['launch_wait_err'] = str(e)
                out['launch_clicked'] = clicked_launch
            if await page.evaluate('window.__game.scene') == 'game':
                await page.wait_for_timeout(1600)
                out['game_state'] = await page.evaluate("(()=>({scene:__game.scene,t:__game.t||__game.time||0,level:__game.players&&__game.players[0]?__game.players[0].level:null,fish:(__game.fishes||__game.fish||[]).length,weapons:__game.players&&__game.players[0]?Object.keys(__game.players[0].weapons||{}):[]}))()")
            out['console_errors'] = errs[:10]
            out['http_errors'] = http[:10]
            await browser.close()
    finally:
        srv.terminate()
    (EVID / 'probe-score.json').write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    asyncio.run(run())
