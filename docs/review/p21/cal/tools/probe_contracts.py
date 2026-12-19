import functools, http.server, socket, threading, json, pathlib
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
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/opt/google/chrome/chrome', headless=True, args=['--no-sandbox','--disable-dev-shm-usage'])
    pg=b.new_page(viewport={'width':960,'height':540})
    pg.goto(f'http://127.0.0.1:{port}/tools/sim/harness.html', wait_until='load')
    pg.wait_for_function('window.__sim && window.__sim.version')
    print('boot', pg.evaluate('window.__sim.boot()'))
    r=pg.evaluate("window.__sim.run({seed:'sim1',arch:'gunner',noItems:true})")
    info=pg.evaluate("""() => { const g = window.__game; return { scene: g.scene, mode: g.mode && g.mode.id, hasContractsField: 'contracts' in g, contractsType: typeof g.contracts, hasContractBoardField: 'contractBoard' in g, contractBoard: g.contractBoard === null ? null : typeof g.contractBoard, makeContracts: typeof g._makeContracts, runClass: g.constructor && g.constructor.name }; }""")
    print(json.dumps({'runOk': r.get('ok'), 'win': r.get('win'), 'duration': r.get('duration'), **info}, ensure_ascii=False, indent=1))
    b.close()
srv.shutdown()
