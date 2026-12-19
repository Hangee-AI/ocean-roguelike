#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-11 自证脚本：三手机视口不裁切/按钮在屏内/主菜单到开局点击次数/首屏操作提示。
产出 verify_11.json 与 opening_*.png（真实浏览器运行）。"""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[5] / 'tools'))
import p21_capture as cap
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = pathlib.Path(__file__).resolve().parents[1]
VPS = [(390, 844), (375, 667), (320, 568), (1280, 720), (960, 540)]
res = []
srv, base = cap.start_server(ROOT)
try:
    with sync_playwright() as pw:
        b = cap.launch(pw)
        for w, h in VPS:
            ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=True)
            page = ctx.new_page()
            page.add_init_script(cap.PRNG_JS)
            page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
            page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
            page.evaluate("""() => { const g=window.__game; g.running=false; g.sound.update=()=>{}; g.sound.play=()=>{}; g.menu.time=4; g.menu.bg._artAt=0; g.fade=0; g.render(); }""")
            page.wait_for_timeout(120)
            info = page.evaluate("""() => {
              const g = window.__game;
              const cv = document.querySelector('canvas');
              const r = cv ? cv.getBoundingClientRect() : null;
              const bs = g.menu.buttons.map(b => ({ id: b.id, kind: b.kind, x: b.x, y: b.y, w: b.w, h: b.h }));
              const primary = bs.filter(b => b.kind === 'primary');
              const secondary = bs.filter(b => b.kind === 'secondary');
              const dockRect = g.menu._deck;
              const inView = (r0) => r0.x >= -1 && r0.y >= -1 && r0.x + r0.w <= g.menu.w + (g.menu.vw - g.menu.w) + 1 && r0.y + r0.h <= g.menu.vh + 1;
              return {
                vw: innerWidth, vh: innerHeight,
                canvas: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
                scroll: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight },
                primaryCount: primary.length, primaryLabel: primary[0] && primary[0].id,
                secondaryCount: secondary.length, secondary: secondary.map(b => b.id),
                buttonsInView: bs.every(inView),
                deck: dockRect ? { x: dockRect.x, y: dockRect.y, w: dockRect.w, h: dockRect.h } : null,
                portrait: g.menu._portrait,
                oldIds: bs.filter(b => ['codex','lobby','daily','today','help','settings','mode'].includes(b.id)).length,
              };
            }""")
            page.screenshot(path=str(OUT / 'screens' / f'menu_verified_{w}x{h}.png'))
            # 主菜单 → 开局：真实点击唯一主按钮「出发」
            clicks = 0
            pt = page.evaluate("""() => { const g=window.__game; const b=g.menu.buttons.find(x=>x.id==='start'); return {x:b.x+b.w/2, y:b.y+b.h/2}; }""")
            page.mouse.click(pt['x'], pt['y'])
            clicks += 1
            for _ in range(120):
                st = page.evaluate("() => ({ scene: window.__game.scene, pending: !!window.__game._pendingStart, ready: !!(window.__game.director && window.__game.players && window.__game.players.length) })")
                if st['scene'] == 'game' and not st['pending'] and st['ready']:
                    break
                page.wait_for_timeout(50)
            # 让开场约 1 秒，观察首屏提示与鱼群
            page.evaluate("() => { const g=window.__game; g.fade=0; g.running=false; for(let i=0;i<30;i++) g.update(1/30); g.render(); }")
            opening = page.evaluate("""() => {
              const g = window.__game, p = g.players && g.players[0];
              const ex = (g.director && p) ? g.hudExtra(p) : null;
              return { scene: g.scene, runT: ex && ex.runT, fish: g.fishSchool ? g.fishSchool.fishes.filter(f=>!f.dead).length : 0,
                       cueHook: typeof g.hud._renderOpeningCue === 'function', hasShipVisible: !!(p && p.ship && !p.wreck) };
            }""")
            page.screenshot(path=str(OUT / 'screens' / f'opening_{w}x{h}.png'))
            res.append({'viewport': f'{w}x{h}', 'menu': info, 'opening': opening, 'clicksToStart': clicks})
            print('verified', w, h, 'clicks', clicks, 'secondary', info['secondaryCount'], 'inView', info['buttonsInView'])
            ctx.close()
        b.close()
finally:
    srv.shutdown()
(OUT / 'verify_11.json').write_text(json.dumps({'viewports': res}, ensure_ascii=False, indent=2), encoding='utf-8')
