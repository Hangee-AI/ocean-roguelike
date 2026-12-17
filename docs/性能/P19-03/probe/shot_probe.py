import functools,http.server,json,pathlib,socket,threading
from playwright.sync_api import sync_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
def start(repo):
    with socket.socket() as s:
        s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',port),functools.partial(H,directory=str(repo)))
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    return srv,f'http://127.0.0.1:{port}'
INIT=r"""() => {
 const g=window.__game; g.running=false; g.settings.set('quality','high');
 g._noviceArmed=true; g.startRun(); if(g._pendingStart){g._pendingStart=false;g._startRunNow();}
 window.__stepTo=(target)=>{
  const p=g.players[0];
  for(let i=0;i<900;i++){
   if(g.director.time>=target-1e-6) break;
   if(g.levelup && g.levelup.active){
    if(g.levelup.gate>0){g.update(1/30);continue;}
    let idx=-1; for(let j=0;j<g.levelup.choices.length;j++){const c=g.levelup.choices[j]; if(c&&!g.levelup.isPicked(j)&&g._choiceLegal(p,c)){idx=j;break;}}
    if(idx>=0){g._pickChoice(idx);continue;}
   }
   if(p&&!p.wreck) g.input.channels[0]={active:true,dx:0.5,dy:0.5,mag:1};
   g.update(1/30);
  }
  g.render && g.render();
  const b=g.hud.banner;
  return {t:+g.director.time.toFixed(2),banner:b?b.text:null,bannerT:b?+b.t.toFixed(2):null,intro:!!g.hud.intro,hideBanner:!!g.hud.hideBanner,zones:(g.input.zones||[]).map(z=>({kind:z.kind,x:Math.round(z.x),y:Math.round(z.y),r:Math.round(z.r)}))};
 };
 window.__game._noviceArmed=false;
 return true;
}"""
out={}
srv,base=start('/workspace/repo')
shots=pathlib.Path('/workspace/work/shots'); shots.mkdir(exist_ok=True)
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/opt/google/chrome/chrome',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
  for w,h in ((960,540),(390,844)):
   ctx=b.new_context(viewport={'width':w,'height':h}); page=ctx.new_page(); page.set_default_timeout(90000)
   page.goto(f'{base}/preview.html?seed=scan0&tlm=off',wait_until='load')
   page.wait_for_function('window.__game && window.__game._worldReady',timeout=90000)
   page.evaluate(INIT)
   rec={}
   for name,t in (('tip_control',4.0),('tip_target',6.6),('clean_85',8.5)):
    st=page.evaluate('(t)=>window.__stepTo(t)',t)
    page.screenshot(path=str(shots/f'{name}_{w}x{h}.png'))
    rec[name]=st
   out[f'{w}x{h}']=rec
   ctx.close()
  b.close()
finally:
 srv.shutdown()
pathlib.Path('/workspace/work/shot-probe.json').write_text(json.dumps(out,ensure_ascii=False,indent=1),encoding='utf-8')
print(json.dumps(out,ensure_ascii=False,indent=1))
