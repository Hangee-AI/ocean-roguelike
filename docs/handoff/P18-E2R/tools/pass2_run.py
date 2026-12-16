#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E2R pass-2：5 海域各完整跑一局到 178s，记录关键帧与 Boss 预警帧。
用法：python3 docs/handoff/P18-E2R/tools/pass2_run.py [OUT_DIR] [--god 0|1]
"""
import asyncio, json, pathlib, subprocess, sys, time
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve()
ROOT = HERE.parents[4]
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else pathlib.Path('/tmp/pass2_e2r')
OUT.mkdir(parents=True, exist_ok=True)
GOD = 1
if '--god' in sys.argv:
    i = sys.argv.index('--god')
    if i + 1 < len(sys.argv):
        GOD = int(sys.argv[i + 1])
PORT = 19140 + int(time.time()) % 200
SEEDS = [('lagoon', 'scan0'), ('strait', 'scan29'), ('isles', 'scan2'), ('abyss', 'scan1'), ('vortex', 'scan11')]
SETUP_JS = """(()=>{
  const g=__game;
  g.running=false;
  if(g.levelup && g.levelup.close) g.levelup.close();
  g._autoStep=(targetT)=>{
    const ch=g.input.channels[0];
    let n=0;
    while(g.director.time < targetT && n<20000){
      const t=g.director.time; const a=t*0.55;
      ch.active=true; ch.dx=Math.cos(a)*0.85; ch.dy=Math.sin(a*1.3+0.6)*0.85; ch.mag=1;
      g.update(1/30); n++;
      let guard=0;
      while(g.levelup && g.levelup.active && guard++<8){
        let idx=-1;
        for(let c=0;c<g.levelup.choices.length;c++){ if(g.levelup.canSelect(c)){ idx=c; break; } }
        if(idx<0){ g.levelup._hardClose(); for(const p of g.players) p.pendingLevels=0; break; }
        g._pickChoice(idx);
      }
    }
    ch.active=false; ch.mag=0; g.running=false;
    try{ g.render(); }catch(e){}
    const p=g.players[0];
    return {
      t:+g.director.time.toFixed(1), n, kills:g.director.kills,
      hp:Math.round(p.ship.hp), maxHp:Math.round(p.ship.maxHp),
      boss:g.boss?g.boss.state:null, bossActive:g.boss?g.boss.active:false,
      bossType:g.boss?g.boss.type:null, bossTimer:g.boss?+g.boss.timer.toFixed(2):null,
      fireAt:g.boss && g.boss.fireAt ? g.boss.fireAt.length : 0,
      fires:g.boss && g.boss.fires ? g.boss.fires.length : 0,
      falls:g.boss && g.boss.falls ? g.boss.falls.length : 0,
      score:g.score, cause:p.lastCause||null, kind:p.lastKind||null,
    };
  };
  return true;
})()"""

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
                errs, https = [], []
                pg.on('pageerror', lambda e: errs.append(str(e)))
                pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
                pg.on('response', lambda r: https.append(f'{r.status} {r.url}') if r.status >= 400 else None)
                godq = 'god=1&' if GOD else ''
                await pg.goto(f'http://127.0.0.1:{PORT}/preview.html?seed={seed}&tlm=off&auto=1&{godq}hud=off',
                              wait_until='load')
                await pg.wait_for_function('window.__game && window.__game._worldReady', timeout=30000)
                await pg.wait_for_timeout(250)
                await pg.evaluate(SETUP_JS)
                steps = []
                # 关键时间帧（先跑 20/60/110/160）
                for st in [20, 60, 110, 160]:
                    info = await pg.evaluate(f'__game._autoStep({st})')
                    await pg.wait_for_timeout(60)
                    await pg.screenshot(path=str(OUT / f'{name}_{st:03d}.png'))
                    steps.append(info)
                    print(name, st, json.dumps(info, ensure_ascii=False), flush=True)
                # 160s 后逐步推进：捕获第一次 Boss 前摇/预警，并拍 168/171/174/178 帧
                tele = None
                stop_set = {168, 171, 174, 178}
                t = 160.0
                while t < 178.0 - 1e-6:
                    t = min(178.0, t + 0.25)
                    info = await pg.evaluate(f'__game._autoStep({t})')
                    if tele is None and info.get('boss') == 'telegraph' and info.get('bossActive'):
                        tele = info
                        await pg.wait_for_timeout(60)
                        await pg.screenshot(path=str(OUT / f'{name}_telegraph.png'))
                        print(name, 'telegraph', json.dumps(info, ensure_ascii=False), flush=True)
                    if abs(t - round(t)) < 1e-6 and int(round(t)) in stop_set:
                        st = int(round(t))
                        await pg.wait_for_timeout(60)
                        await pg.screenshot(path=str(OUT / f'{name}_{st:03d}.png'))
                        steps.append(info)
                        print(name, st, json.dumps(info, ensure_ascii=False), flush=True)
                log[name] = {'steps': steps, 'telegraph': tele, 'errors': errs[:8], 'http': https[:5]}
                await pg.close()
            await b.close()
    finally:
        srv.terminate()
    (OUT / 'summary.json').write_text(json.dumps(log, ensure_ascii=False, indent=1))
    print('SUMMARY saved', OUT / 'summary.json')
    bad = sum(len(v['errors']) + len(v['http']) for v in log.values())
    print('errors+http', bad)
    return 0 if bad == 0 else 1

if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
