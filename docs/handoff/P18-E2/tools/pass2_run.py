#!/usr/bin/env python3
import asyncio, subprocess, time, sys, pathlib, json
from playwright.async_api import async_playwright
OUT=pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
ROOT='/workspace/ocean-roguelike'; PORT=18100+int(time.time())%500
SEEDS=[('lagoon','scan0'),('strait','scan29'),('isles','scan2'),('abyss','scan1'),('vortex','scan11')]
async def main():
    srv=subprocess.Popen([sys.executable,'-m','http.server',str(PORT),'--bind','127.0.0.1'],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    time.sleep(1)
    log={}
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(executable_path='/opt/google/chrome/chrome',headless=True,args=['--no-sandbox','--use-gl=swiftshader'])
            for name,seed in SEEDS:
                pg=await b.new_page(viewport={'width':1280,'height':720},device_scale_factor=1)
                errs=[]; https=[]
                pg.on('pageerror',lambda e: errs.append(str(e)))
                pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
                pg.on('response',lambda r: https.append(r.status) if r.status>=400 else None)
                await pg.goto(f'http://127.0.0.1:{PORT}/preview.html?seed={seed}&tlm=off&auto=1&god=1&hud=off',wait_until='load')
                await pg.wait_for_function('window.__game && window.__game._worldReady',timeout=30000)
                await pg.wait_for_timeout(250)
                await pg.evaluate("""(()=>{const g=__game; g.running=false; g.levelup && g.levelup.close && g.levelup.close(); g._autoStep=(targetT)=>{ const ch=g.input.channels[0]; let n=0; while(g.director.time < targetT && n<20000){ const t=g.director.time; const a=t*0.55; ch.active=true; ch.dx=Math.cos(a)*0.85; ch.dy=Math.sin(a*1.3+0.6)*0.85; ch.mag=1; g.update(1/30); n++; let guard=0; while(g.levelup && g.levelup.active && guard++<8){ let idx=-1; for(let c=0;c<g.levelup.choices.length;c++){ if(g.levelup.canSelect(c)){ idx=c; break; } } if(idx<0) { g.levelup._hardClose(); for(const p of g.players) p.pendingLevels=0; break; } g._pickChoice(idx); } } ch.active=false; ch.mag=0; g.running=false; g.render(); return {t:+g.director.time.toFixed(1),n,kills:g.director.kills, hp:Math.round(g.players[0].ship.hp), boss:g.boss?g.boss.state:null, bossActive:g.boss?g.boss.active:false, score:g.score}; };})()""")
                stops=[20,60,110,160,168,171,174,178]
                sts=[]
                for st in stops:
                    info=await pg.evaluate(f"__game._autoStep({st})")
                    await pg.wait_for_timeout(80)
                    await pg.screenshot(path=str(OUT/f'{name}_{st:03d}.png'))
                    sts.append(info)
                    print(name,st,json.dumps(info,ensure_ascii=False),flush=True)
                log[name]={'steps':sts,'errors':errs[:8],'http':https[:5]}
                await pg.close()
            open(str(OUT/'summary.json'),'w').write(json.dumps(log,ensure_ascii=False,indent=1)); print('SUMMARY')
            print(json.dumps(log,ensure_ascii=False,indent=1))
            await b.close()
    finally:
        srv.terminate()
asyncio.run(main())
