#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E2R pass-2 补充：5 海域不带无敌跑一局，记录实际沉船时间与最近受击来源，
用于回答「我刚才为什么会死」。用法：python3 docs/handoff/P18-E2R/tools/pass2_death_run.py [OUT_DIR]
"""
import asyncio, json, pathlib, subprocess, sys, time
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve()
ROOT = HERE.parents[4]
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path('/tmp/pass2_death_e2r')
OUT.mkdir(parents=True, exist_ok=True)
PORT = 19240 + int(time.time()) % 150
SEEDS = [('lagoon', 'scan0'), ('strait', 'scan29'), ('isles', 'scan2'), ('abyss', 'scan1'), ('vortex', 'scan11')]
STEP_JS = """(targetT)=>{
  const g=__game,p=g.players[0];
  g.running=false;
  const ch=g.input.channels[0];
  let n=0;
  while(g.director.time < targetT && n<20000 && !p.wreck && p.ship.hp > 0){
    const t=g.director.time; const a=t*0.55;
    ch.active=true; ch.dx=Math.cos(a)*0.85; ch.dy=Math.sin(a*1.3+0.6)*0.85; ch.mag=1;
    g.update(1/30); n++;
    let guard=0;
    while(g.levelup && g.levelup.active && guard++<8){
      let idx=-1;
      for(let c=0;c<g.levelup.choices.length;c++){ if(g.levelup.canSelect(c)){ idx=c; break; } }
      if(idx<0){ g.levelup._hardClose(); for(const q of g.players) q.pendingLevels=0; break; }
      g._pickChoice(idx);
    }
  }
  ch.active=false; ch.mag=0; g.running=false;
  return {
    t:+g.director.time.toFixed(1), n, hp:Math.round(p.ship.hp), maxHp:Math.round(p.ship.maxHp),
    wreck:!!p.wreck, cause:p.lastCause||null, kind:p.lastKind||null,
    boss:g.boss?g.boss.state:null, bossType:g.boss?g.boss.type:null,
    scene:g.scene, kills:g.hud?g.hud.kills:null, score:g.hud?g.hud.score:null,
  };
}"""

async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
                           cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    log = {}
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/opt/google/chrome/chrome', headless=True,
                                        args=['--no-sandbox', '--use-gl=swiftshader'])
            for name, seed in SEEDS:
                pg = await b.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
                errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)))
                pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
                await pg.goto(f'http://127.0.0.1:{PORT}/preview.html?seed={seed}&tlm=off&auto=1&hud=off',
                              wait_until='load')
                await pg.wait_for_function('window.__game && window.__game._worldReady', timeout=30000)
                await pg.wait_for_timeout(250)
                info = await pg.evaluate(STEP_JS, 178)
                await pg.wait_for_timeout(80)
                await pg.screenshot(path=str(OUT / f'{name}_death.png'))
                info['errors'] = errs[:5]
                log[name] = info
                print(name, json.dumps(info, ensure_ascii=False), flush=True)
                await pg.close()
            await b.close()
    finally:
        srv.terminate()
    (OUT / 'summary.json').write_text(json.dumps(log, ensure_ascii=False, indent=1))
    print('saved', OUT / 'summary.json')

if __name__ == '__main__':
    asyncio.run(main())
