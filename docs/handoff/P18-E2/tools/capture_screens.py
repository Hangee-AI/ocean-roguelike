#!/usr/bin/env python3
# P18-E2 final evidence capture (new code)
import asyncio, subprocess, time, sys, pathlib, json, base64
from playwright.async_api import async_playwright
OUT=pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
ROOT=sys.argv[2] if len(sys.argv)>2 else '/workspace/ocean-roguelike'
PORT=18800+int(time.time())%100
SEEDS=[('lagoon','scan0'),('strait','scan29'),('isles','scan2'),('abyss','scan1'),('vortex','scan11')]
WEAPONS=['broadside','lightning','lantern','dolphin','whirlpool','charge','tentacle','frost','mine','beacon','ballista','whalesong']
SHIPS=['sail','ram','lantern']
async def main():
    srv=subprocess.Popen([sys.executable,'-m','http.server',str(PORT),'--bind','127.0.0.1'],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    time.sleep(1)
    probe={'errors':[],'http':[]}
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(executable_path='/opt/google/chrome/chrome',headless=True,args=['--no-sandbox','--use-gl=swiftshader'])
            async def newpage(w=1280,h=720,no_webgl=False):
                pg=await b.new_page(viewport={'width':w,'height':h},device_scale_factor=1)
                pg.on('pageerror',lambda e: probe['errors'].append('pageerror:'+str(e)))
                pg.on('console',lambda m: probe['errors'].append('console:'+m.text) if m.type=='error' else None)
                pg.on('response',lambda r: probe['http'].append(r.status) if r.status>=400 else None)
                if no_webgl:
                    await pg.add_init_script("""(()=>{const orig=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(t,...a){ if(t==='webgl'||t==='experimental-webgl'||t==='webgl2') return null; return orig.call(this,t,...a); };})();""")
                return pg
            async def load(pg, qs):
                await pg.goto(f'http://127.0.0.1:{PORT}/preview.html?{qs}',wait_until='load')
                await pg.wait_for_function('window.__game && window.__game._worldReady',timeout=30000)
                await pg.wait_for_timeout(350)
            # biomes
            for name,seed in SEEDS:
                pg=await newpage()
                await load(pg,f'seed={seed}&tlm=off&auto=1&warp=22&clear=1&god=1&hud=off&spot=auto')
                await pg.evaluate('__game.running=false; __game.render()')
                await pg.wait_for_timeout(60)
                await pg.screenshot(path=str(OUT/f'biome_{name}.png'))
                await pg.close(); print('biome',name,flush=True)
            # bestiary / fishshow
            pg=await newpage()
            await load(pg,'seed=scan0&tlm=off&auto=1&bestiary=1&god=1')
            await pg.evaluate('__game.running=false; __game.render()'); await pg.wait_for_timeout(60)
            await pg.screenshot(path=str(OUT/'bestiary.png'))
            await load(pg,'seed=scan0&tlm=off&auto=1&fishshow=1&god=1&hud=off')
            await pg.evaluate('__game.running=false; __game.render()'); await pg.wait_for_timeout(60)
            await pg.screenshot(path=str(OUT/'fishshow.png'))
            # menu
            await pg.goto(f'http://127.0.0.1:{PORT}/preview.html?seed=scan0&tlm=off',wait_until='load')
            await pg.wait_for_function('window.__game && window.__game._worldReady',timeout=30000)
            await pg.wait_for_timeout(300)
            await pg.evaluate('__game.running=false; __game.render()'); await pg.wait_for_timeout(60)
            await pg.screenshot(path=str(OUT/'menu.png'))
            await pg.close(); print('misc shots',flush=True)
            # weapons active 12
            for wid in WEAPONS:
                pg=await newpage()
                await load(pg,f'seed=scan0&tlm=off&auto=1&warp=8&clear=1&god=1&hud=off&stress=10&weapons={wid}')
                await pg.evaluate("""()=>{const g=__game,p=g.players[0]; g.running=false; for(let i=0;i<45;i++){ g.update(1/30); let guard=0; while(g.levelup&&g.levelup.active&&guard++<8){ let idx=-1; for(let c=0;c<g.levelup.choices.length;c++){ if(g.levelup.canSelect(c)){idx=c;break;} } if(idx<0){g.levelup._hardClose(); for(const q of g.players)q.pendingLevels=0; break;} g._pickChoice(idx); } } g.render(); }""")
                await pg.wait_for_timeout(60)
                await pg.screenshot(path=str(OUT/f'w_{wid}.png'))
                await pg.close(); print('weapon',wid,flush=True)
            # ships closeup
            for sid in SHIPS:
                pg=await newpage()
                await load(pg,f'seed=scan0&tlm=off&auto=1&warp=3&clear=1&god=1&hud=off&zoom=1.8&ship={sid}')
                await pg.evaluate('__game.running=false; __game.render()'); await pg.wait_for_timeout(50)
                await pg.screenshot(path=str(OUT/f'ship_{sid}.png'))
                await pg.close(); print('ship',sid,flush=True)
            # viewports (HUD on, 320/390/1280)
            for w,h,tag in [(320,568,'320'),(390,844,'390'),(1280,720,'1280')]:
                pg=await newpage(w,h)
                await load(pg,'seed=scan0&tlm=off&auto=1&warp=22&clear=1&god=1&spot=auto')
                await pg.evaluate('__game.running=false; __game.render()'); await pg.wait_for_timeout(60)
                await pg.screenshot(path=str(OUT/f'viewport_{tag}.png'))
                await pg.close(); print('viewport',tag,flush=True)
            # low quality & no webgl
            pg=await newpage()
            await load(pg,'seed=scan0&tlm=off&tier=low&auto=1&warp=22&clear=1&god=1&hud=off&spot=auto')
            await pg.evaluate('__game.running=false; __game.render()'); await pg.wait_for_timeout(60)
            await pg.screenshot(path=str(OUT/'low_quality.png'))
            await pg.close()
            pg=await newpage(no_webgl=True)
            await load(pg,'seed=scan0&tlm=off&auto=1&warp=22&clear=1&god=1&hud=off&spot=auto')
            await pg.evaluate('__game.running=false; __game.render()'); await pg.wait_for_timeout(60)
            await pg.screenshot(path=str(OUT/'no_webgl.png'))
            await pg.close(); print('fallbacks done',flush=True)
            open(OUT/'probe.json','w').write(json.dumps(probe,ensure_ascii=False,indent=1))
            print('probe errors',len(probe['errors']),'http',len(probe['http']))
            await b.close()
    finally: srv.terminate()
asyncio.run(main())
