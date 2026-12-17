import json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path('/workspace/ocean-roguelike')
with socket.socket() as s:
    s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
proc = subprocess.Popen([sys.executable,'-m','http.server',str(port),'--bind','127.0.0.1'],cwd=str(ROOT),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
url=f'http://127.0.0.1:{port}/preview.html'
for _ in range(100):
    try:
        urllib.request.urlopen(url,timeout=0.5); break
    except Exception: time.sleep(0.05)
old_archive = {
  "v":2,"runs":6,"wins":2,"bestKills":100,"bestScore":5000,"bestTime":180,
  "weapons":{"broadside":3,"draught":1,"harpoon":1},"evolutions":{"深渊诱灯":1,"鲸骨巨叉":1,"连环炮阵":1},
  "items":{"sonar":1,"repair":2},"fish":{"common":5},"maps":{"lagoon":2},
}
old_career = {"v":5,"runs":6,"wins":2,"seenAll":False,"seenW":["broadside","draught","sonar"],"seenE":["深渊诱灯","连环炮阵"]}
try:
  with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/opt/google/chrome/chrome', headless=True, args=['--no-sandbox'])
    for label, init in [('fresh', None), ('oldsave', {'nuchaogufan_archive_v1':json.dumps(old_archive,ensure_ascii=False),'nuchaogufan_career_v1':json.dumps(old_career,ensure_ascii=False)})]:
      ctx=b.new_context(viewport={'width':390,'height':844})
      page=ctx.new_page()
      if init:
        page.add_init_script("(() => { const d = %s; for (const [k,v] of Object.entries(d)) localStorage.setItem(k, v); })()" % json.dumps(init,ensure_ascii=False))
      page.goto(url+'?seed=scan0&tlm=off', wait_until='load')
      page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
      res = page.evaluate("""() => {
        const g=window.__game, m=g.menu; m._closeModals(); m.showCodex=true;
        const orig = CanvasRenderingContext2D.prototype.fillText;
        const out={};
        for (let t=0;t<4;t++) {
          m.codexTab=t;
          const texts=[];
          CanvasRenderingContext2D.prototype.fillText = function(txt,...a){ texts.push(String(txt)); return orig.call(this,txt,...a); };
          try { g.render(); } finally { CanvasRenderingContext2D.prototype.fillText = orig; }
          out[t]={retired:texts.filter(x=>x.includes('已退役')), hasSection:texts.some(x=>x.includes('旧船坞')), sample:texts.filter(x=>x.includes('已退役')).slice(0,5)};
        }
        m.showCodex=false; g.render();
        return out;
      }""")
      print(label, json.dumps(res, ensure_ascii=False))
      ctx.close()
    b.close()
finally:
  proc.terminate()
