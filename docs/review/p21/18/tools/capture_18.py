#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-18 战前备战 2.0 证据采集：流程录屏、三视口截图、局内首帧 HUD 对照、旧存档读取记录。
只读运行时（localStorage 注入测试档），不改源码；输出到 docs/review/p21/18/。
用法：python3 docs/review/p21/18/tools/capture_18.py
"""
from __future__ import annotations
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = pathlib.Path(__file__).resolve().parents[1]
BASE_URL = 'http://127.0.0.1:{port}/preview.html?seed=scan0&tlm=off'

MIXED_META = {"v":1,"relics":500,"upgrades":{"hull":1,"sail":1,"ballistaUnlock":1,"lightningUnlock":1,"dolphinUnlock":1},"loadout":["ballista"],"ship":"sail"}
RICH_META = {"v":1,"relics":999,"upgrades":{"hull":2,"sail":2,"ballistaUnlock":1,"lightningUnlock":1,"dolphinUnlock":1,"tentacleUnlock":1,"frostUnlock":1,"whirlpoolUnlock":1},"loadout":["ballista"],"ship":"sail"}
WORLD_ICE = {"v":2,"blueprints":["ship_icebreaker"],"regions":{},"clues":{},"story":{"chapter":1,"stage":1,"ending":False,"nodes":[]},"pity":{"clueMiss":0},"daily":{"day":"","runs":{}},"tide":{},"updatedAt":1}
OLD_META = {"v":1,"relics":120,"upgrades":{"hull":2,"sail":1,"anchorUnlock":1,"lightningUnlock":1}}

def start_server():
    for _ in range(30):
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
        proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                                cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        url = BASE_URL.format(port=port)
        for _ in range(100):
            if proc.poll() is not None: break
            try:
                with urllib.request.urlopen(url, timeout=0.4) as r:
                    if r.status == 200: return proc, url
            except Exception:
                time.sleep(0.05)
        proc.terminate()
    raise RuntimeError('static server failed')

def launch(pw):
    last = None
    for kw in ({'channel': 'chrome'}, {'channel': 'msedge'}, {'executable_path': '/opt/google/chrome/chrome'}, {}):
        try:
            return pw.chromium.launch(headless=True, args=['--no-sandbox'], **kw)
        except Exception as e:
            last = e
    raise RuntimeError(f'chrome launch failed: {last}')

def read_storage(page, key):
    return page.evaluate("""(k)=>{try{let v=JSON.parse(localStorage.getItem(k)||'null');for(let i=0;i<2&&typeof v==='string';i++)v=JSON.parse(v);return v;}catch(e){return null;}}""", key)

def set_save_reload(page, kv):
    for k, v in kv.items():
        page.evaluate("([k,v])=>localStorage.setItem(k,v)", [k, json.dumps(v, ensure_ascii=False) if not isinstance(v, str) else v])
    page.reload(wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
    page.wait_for_timeout(500)
    page.evaluate("window.__game.sound.play=()=>{}; window.__game.sound.update=()=>{};")

def open_page(browser, w, h, video_dir=None):
    kw = dict(viewport={'width': w, 'height': h})
    if video_dir:
        kw['record_video_dir'] = str(video_dir)
        kw['record_video_size'] = {'width': w, 'height': h}
    ctx = browser.new_context(**kw)
    page = ctx.new_page(); errs = []
    page.on('console', lambda m: errs.append(('console', m.type, m.text)) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errs.append(('pageerror', str(e))))
    page.goto(BASE_URL.format(port=SERVER_PORT), wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
    page.wait_for_timeout(500)
    page.evaluate("window.__game.sound.play=()=>{}; window.__game.sound.update=()=>{}; try{document.fonts.ready;}catch(e){}")
    return ctx, page, errs

def click_rect(page, r, wait=120):
    page.mouse.move(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2)
    page.wait_for_timeout(60)
    page.mouse.click(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2)
    page.wait_for_timeout(wait)

def rect(page, expr):
    return page.evaluate(expr)

def layout_probe(page):
    return page.evaluate("""() => { const m=__game.menu, g=__game;
      const keys={panel:m._prepPanel,mode:m._prepModeRow,detail:m._prepShipDetail,preview:m._prepPreview,back:m._prepBack,go:m._prepGo,close:m._prepClose};
      const ships=m._prepShipRects||[], weapons=m._prepWeaponRects||[];
      const all=[...Object.entries(keys),...ships.map((r,i)=>['ship'+i,r]),...weapons.map((r,i)=>['weapon'+i,r])];
      const overlaps=[];
      for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
        const [an,a]=all[i],[bn,b]=all[j]; if(an==='panel'||bn==='panel')continue;
        const x=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x));
        const y=Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
        if(x>0.5&&y>0.5) overlaps.push([an,bn,Math.round(x),Math.round(y)]);
      }
      const out=all.filter(([n,r])=>n!=='panel').filter(([n,r])=>r.x<0||r.y<0||r.x+r.w>g.viewW||r.y+r.h>g.viewH).map(([n])=>n);
      const minHit=Math.min(...all.filter(([n])=>n!=='panel').map(([n,r])=>Math.min(r.w,r.h)));
      const hitOk=all.filter(([n])=>n!=='panel').every(([n,r])=>Math.max(r.w,r.h)>=44 || Math.min(r.w,r.h)>=28);
      return {viewport:[g.viewW,g.viewH], portrait:m._portrait, panel:m._prepPanel, overlaps, out, minRectSide:minHit, hitOk,
        ships:ships.length, weapons:weapons.length, close:m._prepClose, back:m._prepBack, go:m._prepGo}; }""")

def shot_prep(page, name):
    page.evaluate('__game.render()')
    page.wait_for_timeout(120)
    page.screenshot(path=str(OUT / 'screens' / name))

def capture_viewports(browser):
    probe = {}
    for (w, h) in [(320, 568), (390, 844), (1280, 720), (960, 540)]:
        ctx, page, errs = open_page(browser, w, h)
        set_save_reload(page, {'nuchaogufan_meta_v1': MIXED_META, 'nuchaogufan_world_v1': WORLD_ICE})
        if (w, h) == (390, 844):
            page.screenshot(path=str(OUT / 'screens' / 'menu_390x844.png'))
        b = rect(page, "__game.menu.buttons.find(x=>x.id==='start')")
        page.evaluate('__game.running=false')
        click_rect(page, b)
        page.wait_for_timeout(250)
        probe[f'{w}x{h}'] = layout_probe(page)
        probe[f'{w}x{h}']['errs'] = errs[:5]
        if (w, h) in ((320, 568), (390, 844), (1280, 720)):
            shot_prep(page, f'prep_{w}x{h}.png')
        if (w, h) == (390, 844):
            # 锁定态与选中态各留一张
            click_rect(page, rect(page, '__game.menu._prepShipRects[1]'), 180)
            click_rect(page, rect(page, '__game.menu._prepWeaponRects[1]'), 180)
            shot_prep(page, 'prep_390x844_selected.png')
        ctx.close()
    (OUT / 'screens' / 'layout_probe.json').write_text(json.dumps(probe, ensure_ascii=False, indent=2), encoding='utf-8')
    return probe

def capture_fresh(browser):
    ctx, page, errs = open_page(browser, 390, 844)
    page.evaluate('__game.running=false')
    click_rect(page, rect(page, "__game.menu.buttons.find(x=>x.id==='start')"), 250)
    shot_prep(page, 'prep_fresh_390x844.png')
    data = page.evaluate("""() => ({ship:__game.menu.currentShipId(), pool:__game.menu._prepPool(), carried:__game.menu._prepCarried(), msg:__game.menu._prepMsg})""")
    data['errs'] = errs[:5]
    ctx.close()
    return data

def capture_old_save(browser):
    ctx, page, errs = open_page(browser, 390, 844)
    set_save_reload(page, {'ocean_meta_v1': OLD_META})
    before = read_storage(page, 'nuchaogufan_meta_v1')
    click_rect(page, rect(page, "__game.menu.buttons.find(x=>x.id==='start')"), 250)
    page.evaluate('__game.render()')
    page.screenshot(path=str(OUT / 'old-save' / 'old_save_prep_390x844.png'))
    prep = page.evaluate("""() => ({ship:__game.menu.currentShipId(), metaShip:__game.meta.shipId(), relics:__game.meta.relics,
      upgrades:{...__game.meta.upgrades}, loadout:[...__game.meta.loadout], pool:__game.menu._prepPool().map(x=>[x.id,x.unlocked,x.equipped]),
      carried:__game.menu._prepCarried().map(x=>x.id)})""")
    click_rect(page, rect(page, '__game.menu._prepShipRects[1]'), 180)
    click_rect(page, rect(page, '__game.menu._prepGo'), 800)
    game = page.evaluate("""() => ({scene:__game.scene, ship:__game.players[0]&&__game.players[0].ship.shipId,
      weapons:__game.players[0]?Object.fromEntries(Object.entries(__game.players[0].weapons).filter(([k,v])=>v>0)):null})""")
    after = read_storage(page, 'nuchaogufan_meta_v1')
    legacy = read_storage(page, 'ocean_meta_v1')
    data = {'injectedLegacyOceanMetaV1': OLD_META, 'migratedNewMetaBeforeShipPick': before, 'prep': prep,
            'metaAfterShipPickAndRun': after, 'legacyKeyStillKept': legacy, 'inGame': game, 'errs': errs[:5]}
    (OUT / 'old-save' / 'old_save_load.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    ctx.close()
    return data

def capture_hud_compare(browser):
    ctx, page, errs = open_page(browser, 1280, 720)
    set_save_reload(page, {'nuchaogufan_meta_v1': RICH_META, 'nuchaogufan_world_v1': WORLD_ICE})
    click_rect(page, rect(page, "__game.menu.buttons.find(x=>x.id==='start')"), 250)
    # 选破冰号（蓝图已解锁）+ 海豚伙伴（初始武器第 2 把）
    click_rect(page, rect(page, '__game.menu._prepShipRects[3]'), 200)
    click_rect(page, rect(page, '__game.menu._prepWeaponRects[2]'), 200)
    page.evaluate('__game.render()')
    page.wait_for_timeout(120)
    prep_shot = OUT / 'hud' / 'prep_selected_1280x720.png'
    page.screenshot(path=str(prep_shot))
    prep_state = page.evaluate("""() => ({ship:__game.menu.currentShipId(), loadout:[...__game.meta.loadout],
      carried:__game.menu._prepCarried().map(x=>x.id), previewNames:__game.menu._prepCarried().map(x=>x.name), msg:__game.menu._prepMsg})""")
    # 确认出航
    click_rect(page, rect(page, '__game.menu._prepGo'), 60)
    page.wait_for_function("window.__game.scene==='game'", timeout=10000)
    try:
        page.wait_for_function("window.__game.fade<=0.05", timeout=8000)
    except Exception:
        page.wait_for_timeout(800)
    page.wait_for_timeout(350)
    page.evaluate('__game.render()')
    ing_shot = OUT / 'hud' / 'ingame_firstframe_1280x720.png'
    page.screenshot(path=str(ing_shot))
    game_state = page.evaluate("""() => { const g=__game, p=g.players[0]; const w=p.weapons;
      const order=['broadside','sail','lightning','lantern','dolphin','whirlpool','charge','frost','tentacle','mine','beacon','ballista','whalesong','trawl','depthcharge','whaleoil','compass','ram','net','school','tide','keel','loader','ember','undertow','barnacle'];
      return {scene:g.scene, ship:p.ship.shipId, art:p.ship.artHullId, rule:p.ship.shipRule,
        weapons:Object.fromEntries(Object.entries(w).filter(([k,v])=>v>0)), hudStripOrder:order.filter(k=>w[k]>0), t:g.director&&g.director.time}; }""")
    # 重启后持久化确认
    page.reload(wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
    page.evaluate("window.__game.running=false; __game.sound.play=()=>{}; __game.sound.update=()=>{};")
    persisted = page.evaluate("""() => ({ship:__game.menu.currentShipId(), metaShip:__game.meta.shipId(), loadout:[...__game.meta.loadout]})""")
    data = {'expectedFromPrep': prep_state, 'actualInGameFirstFrame': game_state,
            'persistedAfterReload': persisted, 'storage': read_storage(page, 'nuchaogufan_meta_v1'), 'errs': errs[:5]}
    (OUT / 'hud' / 'verify_firstframe.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    ctx.close()
    # 合成对照图（prep 选中 → 局内首帧，上/下并排缩放）
    try:
        from PIL import Image
        a = Image.open(prep_shot).convert('RGB'); b = Image.open(ing_shot).convert('RGB')
        w = 960; ah = int(a.height * w / a.width); bh = int(b.height * w / b.width)
        a = a.resize((w, ah)); b = b.resize((w, bh))
        canvas = Image.new('RGB', (w, ah + bh + 8), (10, 18, 22))
        canvas.paste(a, (0, 0)); canvas.paste(b, (0, ah + 8))
        canvas.save(OUT / 'hud' / 'compare_prep_vs_ingame_1280x720.png')
    except Exception as e:
        data['montageError'] = str(e)
    return data

def record_flow(browser, w, h, out_name, actions=None):
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='prep_video_'))
    ctx, page, errs = open_page(browser, w, h, video_dir=tmp)
    set_save_reload(page, {'nuchaogufan_meta_v1': RICH_META, 'nuchaogufan_world_v1': WORLD_ICE})
    # 等图集就绪，录屏里船体完整
    page.wait_for_timeout(900)
    t0 = time.time()
    click_rect(page, rect(page, "__game.menu.buttons.find(x=>x.id==='start')"), 500)
    click_rect(page, rect(page, '__game.menu._prepShipRects[3]'), 450)
    click_rect(page, rect(page, '__game.menu._prepWeaponRects[2]'), 450)
    prep = page.evaluate("""() => ({ship:__game.menu.currentShipId(), loadout:[...__game.meta.loadout],
      carried:__game.menu._prepCarried().map(x=>x.id), previewNames:__game.menu._prepCarried().map(x=>x.name)})""")
    click_rect(page, rect(page, '__game.menu._prepGo'), 60)
    page.wait_for_function("window.__game.scene==='game'", timeout=10000)
    elapsed = round(time.time() - t0, 2)
    page.wait_for_timeout(1400)
    page.evaluate('__game.render()')
    game = page.evaluate("""() => { const g=__game,p=g.players[0],w=p.weapons; return {scene:g.scene, ship:p.ship.shipId,
      weapons:Object.fromEntries(Object.entries(w).filter(([k,v])=>v>0)), players:g.players.length}; }""")
    page.wait_for_timeout(600)
    video = page.video
    ctx.close()
    dest = OUT / 'flow' / out_name
    try:
        if video: video.save_as(str(dest))
    except Exception:
        # 回退：从临时目录拷贝最终 webm
        cands = sorted(tmp.glob('*.webm'), key=lambda p: p.stat().st_mtime)
        if cands: shutil.copyfile(cands[-1], dest)
    # 转 mp4（如 ffmpeg 可用），保留 webm 备份
    mp4 = dest.with_suffix('.mp4')
    if dest.exists() and dest.suffix == '.webm':
        r = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(dest), '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
                            '-movflags', '+faststart', str(mp4)])
        if r.returncode == 0 and mp4.exists():
            dest.unlink()
            dest = mp4
    shutil.rmtree(tmp, ignore_errors=True)
    return {'video': str(dest.relative_to(OUT)), 'clickToGameSeconds': elapsed, 'prep': prep, 'inGame': game, 'errs': errs[:5]}

if __name__ == '__main__':
    srv, url = start_server()
    global SERVER_PORT
    SERVER_PORT = int(url.split(':')[2].split('/')[0])
    result = {}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            try:
                result['viewports'] = capture_viewports(browser)
                result['fresh'] = capture_fresh(browser)
                result['oldSave'] = capture_old_save(browser)
                result['hudCompare'] = capture_hud_compare(browser)
                result['flowDesktop'] = record_flow(browser, 1280, 720, 'flow_1280x720.webm')
                result['flowMobile'] = record_flow(browser, 390, 844, 'flow_390x844.webm')
            finally:
                browser.close()
    finally:
        srv.terminate()
        try: srv.wait(timeout=3)
        except Exception: srv.kill()
    (OUT / 'capture_result.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(result, ensure_ascii=False, indent=2))
