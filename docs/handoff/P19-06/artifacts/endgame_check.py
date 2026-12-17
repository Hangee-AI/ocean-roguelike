import functools, http.server, socket, threading, pathlib, json
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[4]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
with socket.socket() as s:
    s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
srv=http.server.ThreadingHTTPServer(('127.0.0.1',port), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome', headless=True, args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':960,'height':540}); page=ctx.new_page(); errs=[]
    page.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(f'http://127.0.0.1:{port}/preview.html?seed=scan10&auto=1&tlm=off', wait_until='load')
    page.wait_for_function("window.__game && window.__game.scene==='game' && window.__game.players && window.__game.players.length>0", timeout=60000)
    res=page.evaluate("""() => {
      const g=window.__game; g.running=false;
      if(g.sound){g.sound.update=()=>{};g.sound.play=()=>{};}
      g.hud.intro=null; g._cine=null; g._openingCard=true;
      const p=g.players[0]; p.ship.invincible=999;
      const out={};
      const step=(n)=>{for(let i=0;i<n;i++){p.pendingLevels=0;g._pendingLevels=0;if(g.levelup&&g.levelup.active)g.levelup.close();g.update(1/30);}};
      step(45);
      out.before={anomaly:g.runEvents.anomaly&&g.runEvents.anomaly.id, layer:g._eg&&g._eg.layer};
      g._beginEndgameLayer(2); p.ship.invincible=999; step(45); g.render();
      out.layer2={anomaly:g.runEvents.anomaly&&g.runEvents.anomaly.id, layer:g._eg&&g._eg.layer, mode:g.mode&&g.mode.id,
                  hud:g.hud.anomaly&&g.hud.anomaly.id, scene:g.scene, players:g.players.length};
      g._beginEndgameLayer(3); p.ship.invincible=999; step(45); g.render();
      out.layer3={anomaly:g.runEvents.anomaly&&g.runEvents.anomaly.id, layer:g._eg&&g._eg.layer, mode:g.mode&&g.mode.id,
                  hud:g.hud.anomaly&&g.hud.anomaly.id, scene:g.scene, boss:!!(g.boss&&g.boss.active)};
      return out;
    }""")
    print(json.dumps(res,ensure_ascii=False), 'errs', errs[:3])
    ROOT.joinpath('docs/handoff/P19-06/evidence/endgame-check.json').write_text(json.dumps({'result':res,'errors':errs[:5]},ensure_ascii=False,indent=2),encoding='utf-8')
    ctx.close(); b.close()
