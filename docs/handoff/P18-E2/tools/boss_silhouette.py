#!/usr/bin/env python3
# Render boss _drawBody() onto transparent canvas for old/new silhouette comparison
import asyncio, subprocess, time, sys, pathlib, base64
from playwright.async_api import async_playwright
OUT=pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
ROOT=sys.argv[2]
PORT=18900+int(time.time())%100
SEEDS=[('lagoon','scan0'),('strait','scan29'),('isles','scan2'),('abyss','scan1'),('vortex','scan11')]
async def main():
    srv=subprocess.Popen([sys.executable,'-m','http.server',str(PORT),'--bind','127.0.0.1'],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    time.sleep(1)
    errs=[]
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(executable_path='/opt/google/chrome/chrome',headless=True,args=['--no-sandbox','--use-gl=swiftshader'])
            for name,seed in SEEDS:
                pg=await b.new_page(viewport={'width':800,'height':600})
                pg.on('pageerror',lambda e: errs.append(str(e)))
                await pg.goto(f'http://127.0.0.1:{PORT}/preview.html?seed={seed}&tlm=off&auto=1&warp=5&clear=1&god=1&hud=off',wait_until='load')
                await pg.wait_for_function('window.__game && window.__game._worldReady',timeout=30000)
                await pg.wait_for_timeout(500)
                res=await pg.evaluate("""()=>{
                  const g=__game; const b=g.boss;
                  if(!b) return null;
                  const cv=document.createElement('canvas'); cv.width=640; cv.height=520;
                  const ctx=cv.getContext('2d');
                  ctx.translate(320,270); ctx.scale(1.45,1.45);
                  b._drawBody(ctx, 2.0);
                  return {type:b.type,url:cv.toDataURL('image/png')};
                }""")
                if res:
                    open(OUT/f'{name}.png','wb').write(base64.b64decode(res['url'].split(',')[1]))
                    print(name,res['type'],flush=True)
                await pg.close()
            print('errors',errs[:4])
            await b.close()
    finally: srv.terminate()
asyncio.run(main())
