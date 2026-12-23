#!/usr/bin/env python3
"""P25 最终关键界面截图：1280x720 / 960x540 / 844x390 / 390x844；模式大卡、舰装坞、归墟战斗等。"""
import asyncio, json, time
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[2]
SHOTS = ROOT / 'docs/P25/shots'; SHOTS.mkdir(parents=True, exist_ok=True)
OUT = ROOT / 'docs/P25/evidence/shots.json'

async def boot(browser, w, h):
    ctx = await browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto('http://127.0.0.1:8125/preview.html?seed=p25shot&tlm=off&tier=low', wait_until='load', timeout=60000)
    await pg.wait_for_function('() => window.__game && window.__game._worldReady && window.__P25 && window.__P25.ready', timeout=60000)
    await pg.evaluate("() => { window.__P25.forceUnlockAll(); try { const g=window.__game, ws=g.menu._worldSave||g.worldSave; ws.reload(); for (const b of ['ship_icebreaker','ship_fisher']) ws.addBlueprint&&ws.addBlueprint(b); if (ws.data.regions) { ws.data.regions.lagoon.cleared=true; } ws.save(); ws.reload(); } catch(e){} }")
    await pg.wait_for_timeout(650)
    return ctx, pg, errs

async def snap(pg, w, h, name):
    p = SHOTS / name
    await pg.screenshot(path=str(p)); return {'file': str(p.relative_to(ROOT)), 'w': w, 'h': h}

async def open_modes(pg, scroll=0, select=None):
    await pg.evaluate("""(o) => { const g=window.__game, m=g.menu; window.__P25.ui.closeHub && window.__P25.ui.closeHub();
      m._closeModals && m._closeModals(); m.showPrep=false; m.showCodex=false; m.showModes=true;
      if (o.select) { const i=m.modes.findIndex((x)=>x.id===o.select); if (i>=0) m.selectedMode=i; }
      m._layoutModes(); m._modeScroll = Math.max(0, Math.min(m._modeScrollMax||0, o.scroll)); m._layoutModes(); }""", {'scroll': scroll, 'select': select})
    await pg.wait_for_timeout(280)

async def open_hub(pg, tab, ship='ship_tidesong', expanded=None, scroll=0):
    await pg.evaluate("""(o) => { const g=window.__game, m=g.menu; m.showModes=false; m._closeModals&&m._closeModals();
      const si=g.menu.ships.findIndex((s)=>s.id===o.ship);
      window.__P25.ui.openHub(g, o.tab);
      const h=window.__P25.ui.state.hub; if (h) { h.open=true; h.shipIdx = si>=0?si:0; h.expanded=o.expanded; h.scroll=o.scroll||0; } }""", {'tab': tab, 'ship': ship, 'expanded': expanded, 'scroll': scroll})
    await pg.wait_for_timeout(300)

async def start_battle(pg, ship='ship_tidesong', refits=None, phase='battle'):
    refits = refits or ['tidesongBell', 'trailLantern', 'tideCompass', 'echoShell']
    await pg.evaluate("""(o) => { const g=window.__game, m=g.menu; window.__P25.ui.closeHub&&window.__P25.ui.closeHub();
      m.showModes=false; m.showPrep=false; m.showCodex=false; m._closeModals&&m._closeModals();
      try { localStorage.removeItem('p25_refits_v1'); localStorage.removeItem('p25_refits_v1__prev'); } catch(e){}
      for (const id of o.refits) window.__P25.toggleRefit(o.ship, id, g);
      const si=g.menu.ships.findIndex((s)=>s.id===o.ship); if (si>=0) g.menu.selectedShip=si; g.menu._normalizeShip&&g.menu._normalizeShip();
      const ws=g.menu._worldSave||g.worldSave; ws.reload(); if (ws.data.regions) ws.data.regions.lagoon.cleared=true; ws.save(); ws.reload();
      window.__P25.resetSeen(); g._p25Exp=null; g._p25Carry=null; g._p25ModeOverride=null; g.finished=false; g._p25ForceStyle=false;
      g._doLaunchRegion('guixu', false); }""", {'ship': ship, 'refits': refits})
    await pg.wait_for_function("() => { const g=window.__game; return g.scene==='game' && g.players && g.players.length>0 && g.mapGen && g.mapGen.map && g.mapGen.map.styleId==='guixu' && g.running && g._worldReady; }", timeout=25000)
    await pg.wait_for_timeout(500)
    if phase == 'intro':
        return
    await pg.evaluate("""async () => { const g=window.__game; let n=0; while(g._p25s && g._p25s.discActive && n++<8) window.__P25.ui.dismissDiscover(g);
      g._p25s.discQueue = []; g.running=false; g.fade=0; g.slowmo=0; g.hitstop=0; g._bossTrans=null; g._menuTrans=null; if(g.hud) g.hud.intro=null; g._openingCard=false;
      const core=await import('/assets/art/code/p25core.js'); const p=g.players[0]; const s=p.ship;
      p.weapons.tidehook=5; p.tide=2; p.tidebrand=5; p.compass=2;
      if (p.tidehook && p.tidehook.setLevel) p.tidehook.setLevel(5); if (p.tidebrand && p.tidebrand.setLevel) p.tidebrand.setLevel(5);
      if (p.tide && p.tide.setLevel) p.tide.setLevel(2); if (p.compass && p.compass.setLevel) p.compass.setLevel(2);
      if (p.tidehook) p.tidehook.evolved=true; if (p.tidebrand) p.tidebrand.evolved=true;
      s.invincible = 999;
      for (const id of ['abyssLantern','mirrorTide']) { if (p.items.length>=6) break; p.items.push(id); core.p25UseItem(g,p,id,null); }
      const fs=g.fishSchool; const kinds=['mirrorJelly','anchorCrab','choirEel','voidCod'];
      const offs=[[-130,-60],[120,-80],[-100,80],[135,75],[0,-135],[-155,0],[150,10]];
      for (let i=0;i<offs.length;i++) { const f=fs._makeKind(s.x+offs[i][0], s.y+offs[i][1], kinds[i%kinds.length], 3, 1, i>=4?['mirror','frostbind','tideHeart'][i-4]:null); if (f) { f.spawnGrace=0; fs.fishes.push(f); } }
      const autoCloseLv=()=>{ const lv=g.levelup; if(!lv||!lv.active) return; const k=(lv.choices||[]).findIndex((c,j)=>c&&!lv.pickedSet.has(j)); if(k>=0) g._pickChoice(k); else if (lv.close) lv.close(); if (lv&&lv.active) lv._hardClose(); };
      for (let i=0;i<54;i++) { autoCloseLv(); if (g._p25s&&g._p25s.discActive) window.__P25.ui.dismissDiscover(g); g.update(1/30); autoCloseLv(); }
      const lvEnd=g.levelup; if (lvEnd) { lvEnd._closing=0; lvEnd._closeAt=0; lvEnd._hardClose(); } if (g._p25s) { g._p25s.discActive=null; g._p25s.discQueue=[]; }
      for (const q of (g.players||[])) { q.pendingLevels=0; q.xp=0; q._naturalChoicePicks=0; q._openingSupplyPicks=0; }
      g._pendingLevels=0; g._openingCard=false; g._chainPanelGate=false; g.running=false;
      const cam=g.camera; if (cam) { cam.x=s.x-cam.viewW/2; cam.y=s.y-cam.viewH/2; cam._clamp&&cam._clamp(); cam.shake=0; }
      g.render(); }""")
    await pg.wait_for_timeout(420)

async def main():
    meta = {'shots': [], 'errors': [], 'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S')}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-gpu'])
        sizes = [(1280,720,'1280'),(960,540,'960'),(844,390,'844x390'),(390,844,'portrait390')]
        for (w,h,tag) in sizes:
            ctx, pg, errs = await boot(b, w, h)
            try:
                # 主菜单
                m = await snap(pg, w, h, f'p25_menu_{tag}.png'); m.update({'view': 'menu', 'tag': tag}); meta['shots'].append(m)
                # 模式大卡
                await open_modes(pg, 0, 'solo'); m = await snap(pg, w, h, f'p25_modes_{tag}.png'); m.update({'view': 'modes_top', 'tag': tag}); meta['shots'].append(m)
                await open_modes(pg, 99999, 'expedition'); m = await snap(pg, w, h, f'p25_modes_bottom_{tag}.png'); m.update({'view': 'modes_bottom', 'tag': tag}); meta['shots'].append(m)
                # 舰装坞
                await open_hub(pg, 'refit', 'ship_tidesong', 'refit:tidesongBell', 0); m = await snap(pg, w, h, f'p25_hub_refit_{tag}.png'); m.update({'view': 'hub_refit', 'tag': tag}); meta['shots'].append(m)
                await open_hub(pg, 'guixu', 'ship_tidesong', None, 0); m = await snap(pg, w, h, f'p25_hub_guixu_{tag}.png'); m.update({'view': 'hub_guixu', 'tag': tag}); meta['shots'].append(m)
                # 归墟战斗（四新敌+词缀+新武器进化）
                await start_battle(pg, 'ship_tidesong', None, 'battle')
                m = await snap(pg, w, h, f'p25_battle_guixu_{tag}.png'); m.update({'view': 'guixu_battle', 'tag': tag}); meta['shots'].append(m)
                # 记录状态错误
                if errs: meta['errors'].append({'tag': tag, 'errs': errs[:]})
            except Exception as e:
                meta['errors'].append({'tag': tag, 'exception': str(e)})
            await ctx.close()
        await b.close()
    meta['ok'] = len(meta['errors']) == 0
    OUT.write_text(json.dumps(meta, ensure_ascii=False, indent=2))
    print(json.dumps({'ok': meta['ok'], 'n': len(meta['shots']), 'errors': meta['errors']}, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    asyncio.run(main())
