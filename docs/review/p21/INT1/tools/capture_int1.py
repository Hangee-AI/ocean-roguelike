#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-INT1 集成验收采集：主菜单/备战/船坞/局内三海域/Boss 二阶段 + 两段流程录屏。

只读运行时状态与测试输入，不改玩法数值；截图/录屏均来自合并后的 deliver/P21-INT1 树。
"""
from __future__ import annotations
import argparse, json, pathlib, shutil, subprocess, sys, tempfile, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[5] / 'tools'))
import p21_capture as cap
import p21_12_capture as cap12
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = pathlib.Path(__file__).resolve().parents[1]

def click_rect(page, r, wait=150):
    page.mouse.move(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2)
    page.wait_for_timeout(50)
    page.mouse.click(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2)
    page.wait_for_timeout(wait)

def open_page(browser, base, w, h, video_dir=None):
    kw = dict(viewport={'width': w, 'height': h}, device_scale_factor=1)
    if video_dir:
        kw['record_video_dir'] = str(video_dir)
        kw['record_video_size'] = {'width': w, 'height': h}
    ctx = browser.new_context(**kw)
    page = ctx.new_page()
    errs = []
    page.on('console', lambda m: errs.append(('console', m.type, m.text)) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errs.append(('pageerror', str(e))))
    page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=90000)
    page.wait_for_timeout(700)
    page.evaluate("window.__game.sound.play=()=>{}; window.__game.sound.update=()=>{};")
    return ctx, page, errs

def shot_menu(browser, base):
    ctx, page, errs = open_page(browser, base, 1280, 720)
    page.evaluate(cap.PREP)
    page.evaluate("""() => {
      const g=__game; g.scene='menu'; g.menu._closeModals&&g.menu._closeModals();
      g.menu.showShipyard=false; g.menu.showCodex=false; g.menu.showMore=false;
      g.menu.time=4; g.menu.bg._artAt=0; g.render(); g.render();
    }""")
    page.wait_for_timeout(120)
    page.screenshot(path=str(OUT / 'screens' / 'menu_1280x720.png'))
    ctx.close()
    return {'errs': errs[:3]}

def shot_prep(browser, base):
    ctx, page, errs = open_page(browser, base, 1280, 720)
    page.evaluate(cap.PREP)
    b = page.evaluate("() => __game.menu.buttons.find(x=>x.id==='start')")
    page.evaluate("__game.running=false")
    click_rect(page, b, 250)
    page.evaluate("__game.render()")
    page.wait_for_timeout(100)
    page.screenshot(path=str(OUT / 'screens' / 'prep_1280x720.png'))
    state = page.evaluate("""() => ({
      showPrep:__game.menu.showPrep, ships:(__game.menu._prepShipRects||[]).length,
      weapons:(__game.menu._prepWeaponRects||[]).length, ship:__game.menu.currentShipId()
    })""")
    # 选中第二艘船（撞角船）后再留一张，验证设船即时预览
    click_rect(page, page.evaluate("() => __game.menu._prepShipRects[1]"), 180)
    page.evaluate("__game.render()")
    page.wait_for_timeout(80)
    page.screenshot(path=str(OUT / 'screens' / 'prep_selected_1280x720.png'))
    state['selectedShip'] = page.evaluate("() => __game.menu.currentShipId()")
    ctx.close()
    state['errs'] = errs[:3]
    return state

def shot_shipyard(browser, base):
    ctx, page, errs = open_page(browser, base, 1280, 720)
    page.evaluate(cap.PREP)
    page.evaluate("""() => {
      const g=__game; g.running=false; g.scene='menu';
      g.menu._closeModals&&g.menu._closeModals('showShipyard');
      g.menu.showShipyard=true; g.menu.time=4; g.menu.bg._artAt=0;
      g.render(); g.render();
    }""")
    page.wait_for_timeout(120)
    page.screenshot(path=str(OUT / 'screens' / 'shipyard_1280x720.png'))
    ctx.close()
    page2 = None
    return {'errs': errs[:3]}

def shot_shipviewer(browser, base):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 720})
    page = ctx.new_page(); errs=[]
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=90000)
    page.wait_for_timeout(500)
    page.evaluate(cap.PREP)
    page.evaluate("""() => {
      const g=__game; g.running=false; g.scene='menu';
      g.menu._closeModals&&g.menu._closeModals();
      g.menu._openShipViewer(); g.menu.time=4; g.menu.bg._artAt=0;
      g.render(); g.render();
    }""")
    page.wait_for_timeout(120)
    page.screenshot(path=str(OUT / 'screens' / 'shipviewer_1280x720.png'))
    ctx.close()
    return {'errs': errs[:3]}

def capture_battles(browser, base):
    results = {}
    for style in ['lagoon', 'strait', 'isles', 'abyss', 'vortex']:
        ctx = browser.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1, has_touch=True)
        page = ctx.new_page(); errs=[]
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.add_init_script(cap.PRNG_JS)
        page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
        page.wait_for_function('window.__game && window.__game._worldReady', timeout=90000)
        page.evaluate(cap.PREP)
        page.add_style_tag(content='#hud,#__err{display:none!important}')
        st = page.evaluate(cap12.SET_STYLE, style)
        page.wait_for_timeout(80)
        path = OUT / 'shots' / f'battle_{style}_1280x720.png'
        page.screenshot(path=str(path))
        results[style] = {'state': st, 'errs': errs[:3]}
        ctx.close()
    return results

def capture_boss_phase2(browser, base):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 720})
    page = ctx.new_page(); errs=[]
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=90000)
    page.wait_for_timeout(500)
    page.evaluate(cap.PREP)
    page.evaluate(r"""() => {
      const g = __game; g.running = false;
      if (g.scene !== 'menu') g._toMenu();
      g.menu.showCodex = false; g.startRun();
      if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
      g._openingCard = true; g.sound.play = () => {}; g.fade = 0;
      if (g.levelup && g.levelup.active) g.levelup.close();
      const fs = g.fishSchool, s = g.players[0].ship, m = g.mapGen.map;
      fs.fishes.length = 0; fs.projectiles.length = 0; fs.zones.length = 0;
      const c = m.center;
      s.x = c.x; s.y = c.y; s.vx = s.vy = 0; s.hp = s.maxHp; s.invincible = 999;
      g.director.time = 0;
      const boss = g.boss;
      boss.active = true; boss.done = false; boss.killed = false;
      boss.x = s.x; boss.y = s.y; boss.spawnT = 1; boss.state = 'recover'; boss.timer = 1.6;
      boss.enraged = false; boss.tide = false; boss._tideOpened = false;
      boss.cyclesLeft = boss.def.cycles;
      boss._clearTerrain(); boss._setupTerrain();
      boss.hp = boss.maxHp * (boss.p2.threshold * 0.97);
      boss._events = g.events;
      boss._enrage(g.events, [s]);
      g.update(1 / 30);
      boss._tideOpened = true;
      boss.patternIdx = 0;
      boss._beginTelegraph(s, g.events, [s]);
      g.events.length = 0;
      g.update(1 / 30);
      boss.x = s.x; boss.y = s.y;
      g.camera.x = s.x - g.camera.viewW / 2;
      g.camera.y = s.y - g.camera.viewH / 2;
      const p = g.players[0];
      if (p.ship) { p.ship.x = s.x + 150; p.ship.y = s.y; p.ship.vx = p.ship.vy = 0; }
      if (g.hud) { g.hud.intro = null; }
      g.render(); g.render();
    }""")
    page.wait_for_timeout(120)
    page.screenshot(path=str(OUT / 'screens' / 'boss_phase2_reef_1280x720.png'))
    state = page.evaluate("""() => { const b=__game.boss; return {
      active:!!b.active, tide:!!b.tide, state:b.state, hp:Math.round(b.hp), maxHp:b.maxHp,
      phaseName: (b.p2&&b.p2.phaseName)||'', type:b.type||'' }; }""")
    ctx.close()
    state['errs'] = errs[:3]
    return state

def record_flow(browser, base, w, h, filename):
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='int1_video_'))
    ctx, page, errs = open_page(browser, base, w, h, video_dir=tmp)
    page.evaluate(cap.PREP)
    page.evaluate("window.__game.start()")  # PREP 会停帧；录屏需要恢复主循环
    states = {}
    page.wait_for_timeout(900)
    states['menu'] = page.evaluate("() => ({scene:__game.scene, buttons:__game.menu.buttons.map(b=>b.id)})")
    # 主菜单 → 出发（进战前备战，不能一键跳过）
    click_rect(page, page.evaluate("() => __game.menu.buttons.find(x=>x.id==='start')"), 550)
    states['prep'] = page.evaluate("() => ({scene:__game.scene, showPrep:__game.menu.showPrep})")
    # 在备战页选撞角船，再确认出航
    shipRect = page.evaluate("() => __game.menu._prepShipRects && __game.menu._prepShipRects[1]")
    if shipRect:
        click_rect(page, shipRect, 400)
    states['prepSelected'] = page.evaluate("() => ({ship:__game.menu.currentShipId(), msg:__game.menu._prepMsg})")
    click_rect(page, page.evaluate("() => __game.menu._prepGo"), 80)
    page.wait_for_function("window.__game.scene==='game'", timeout=15000)
    page.wait_for_timeout(2600)
    states['game'] = page.evaluate("() => ({scene:__game.scene, paused:__game.paused, ship:__game.players[0].ship.shipId, t:+(__game.director.time||0).toFixed(2)})")
    # 暂停
    page.keyboard.press('Escape')
    page.wait_for_timeout(1500)
    states['paused'] = page.evaluate("() => ({paused:__game.paused, hasOverlay:!!__game._pauseBtns})")
    # 继续 → 快进到撤离结算（仅推进测试时钟，不改玩法数值）
    page.keyboard.press('Escape')
    page.wait_for_timeout(500)
    page.evaluate("""() => { const g=__game,p=g.players[0];
      if (g.paused) g.closePause(true);
      if (g.levelup && g.levelup.active) g.levelup.close();
      g._openingCard=true; p.pendingLevels=0; g._pendingLevels=0; g.director.time=179.8; }""")
    try:
        page.wait_for_function("window.__game.scene==='result'", timeout=8000)
    except Exception:
        dbg = page.evaluate("""() => { const g=__game; return {
          scene:g.scene, t:g.director.time, paused:g.paused, lv:!!(g.levelup&&g.levelup.active),
          fin:g.finished, opening:g._openingCard, fade:g.fade, running:g.running }; }""")
        print('FLOW DEBUG', filename, dbg, errs[:5], flush=True)
        raise
    page.wait_for_timeout(3800)
    states['result'] = page.evaluate("() => ({scene:__game.scene, result:!!(__game.result&&__game.result.active)})")
    video = page.video
    ctx.close()
    dest = OUT / 'flow' / filename
    try:
        if video: video.save_as(str(dest))
    except Exception:
        cands = sorted(tmp.glob('*.webm'), key=lambda p: p.stat().st_mtime)
        if cands: shutil.copyfile(cands[-1], dest)
    mp4 = dest.with_suffix('.mp4')
    if dest.exists() and dest.suffix == '.webm':
        r = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(dest),
                            '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(mp4)])
        if r.returncode == 0 and mp4.exists():
            dest.unlink(); dest = mp4
    shutil.rmtree(tmp, ignore_errors=True)
    return {'video': str(dest.relative_to(OUT)), 'states': states, 'errs': errs[:5]}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    args = ap.parse_args()
    srv, base = cap.start_server(ROOT)
    result = {}
    try:
        with sync_playwright() as pw:
            b = cap.launch(pw)
            try:
                only = set(x for x in args.only.split(',') if x)
                def want(k): return not only or k in only
                if want('screens'):
                    result['menu'] = shot_menu(b, base)
                    result['prep'] = shot_prep(b, base)
                    result['shipyard'] = shot_shipyard(b, base)
                    result['shipviewer'] = shot_shipviewer(b, base)
                if want('battles'):
                    result['battles'] = capture_battles(b, base)
                if want('boss'):
                    result['bossPhase2'] = capture_boss_phase2(b, base)
                if want('flows'):
                    result['flowDesktop'] = record_flow(b, base, 1280, 720, 'flow_1280x720.webm')
                    result['flowMobile'] = record_flow(b, base, 390, 844, 'flow_390x844.webm')
            finally:
                b.close()
    finally:
        srv.shutdown()
    out_file = OUT / 'capture_result.json'
    merged = {}
    if out_file.exists():
        try:
            merged = json.loads(out_file.read_text(encoding='utf-8'))
        except Exception:
            merged = {}
    merged.update(result)
    out_file.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(merged, ensure_ascii=False, indent=2)[:4500])

if __name__ == '__main__':
    main()
