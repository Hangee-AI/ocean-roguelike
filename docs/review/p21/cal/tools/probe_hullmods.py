import functools, http.server, socket, threading, json, pathlib, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[5]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
class S(http.server.ThreadingHTTPServer):
    def handle_error(self,*a): pass
with socket.socket() as s:
    s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
srv=S(('127.0.0.1',port), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
out=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/opt/google/chrome/chrome', headless=True, args=['--no-sandbox','--disable-dev-shm-usage'])
    pg=b.new_page(viewport={'width':960,'height':540})
    pg.goto(f'http://127.0.0.1:{port}/tools/sim/harness.html', wait_until='load')
    pg.wait_for_function('window.__sim && window.__sim.version')
    pg.evaluate('window.__sim.boot()')
    for arch in ('gunner','summon','control','newgear'):
      for arm in ('items','noitems'):
        for i in range(1,6):
          r=pg.evaluate("opts => window.__sim.run(opts)", {'seed':f'sim{i}','arch':arch,'noItems':arm=='noitems','arm':arm})
          hm=pg.evaluate("() => Object.keys((window.__game.players[0] && window.__game.players[0].hullMods) || {})")
          out.append({'arch':arch,'arm':arm,'seed':f'sim{i}','win':r.get('win'),'hullmods':hm})
    b.close()
srv.shutdown()
from collections import Counter
for arm in ('items','noitems'):
    sub=[x for x in out if x['arm']==arm]
    print(arm,'runs',len(sub),'with hullmod',sum(1 for x in sub if x['hullmods']),'counts',Counter(len(x['hullmods']) for x in sub),'win with',round(100*sum(x['win'] for x in sub if x['hullmods'])/max(1,sum(1 for x in sub if x['hullmods'])),1),'win without',round(100*sum(x['win'] for x in sub if not x['hullmods'])/max(1,sum(1 for x in sub if not x['hullmods'])),1))
pathlib.Path('/workspace/cal/probe_hullmods.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
