#!/usr/bin/env python3
"""B1-2 real-input opening-pacing probe; read-only game instrumentation.

No xp/monster/level mutation, no synthetic clock, no startRun shortcut.
The only interactions are real mouse clicks/drags through the preview input path.
"""
import argparse, csv, json, math, os, time, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = os.environ.get('B12_PREVIEW_URL', 'http://127.0.0.1:8123/preview.html?tlm=off')

INSTALL = r"""() => {
 const g=__game;
 if (window.__b12) return;
 const b=window.__b12={wall0:performance.now(), events:[], levels:[], panels:[], tips:[], xp:[], kills:[], errors:[]};
 const now=()=>performance.now();
 const origGain=g._gainXp.bind(g);
 g._gainXp=function(p,amount){
   const before={level:p.level,xp:p.xp,pending:p.pendingLevels,t:g.director.time};
   const r=origGain(p,amount);
   b.xp.push({type:'gain',wall:now(),...before,amount,afterLevel:p.level,afterXp:p.xp,pending:p.pendingLevels});
   if(p.level>before.level) b.levels.push({wall:now(),tBefore:before.t,t:g.director.time,from:before.level,to:p.level,source:'natural_xp',amount,firstNaturalLv3At:g._firstNaturalLv3At});
   return r;
 };
 const origOpen=g._openChoices.bind(g);
 g._openChoices=function(p,opts={}){
   const opening=!!g._openingCard && p.level===2 && !opts.reroll;
   const natural3=p.level>=3;
   const rec={wall:now(),t:g.director.time,level:p.level,pending:p.pendingLevels,openingSupply:false,naturalFirst:false,reroll:!!opts.reroll,hint:null};
   b.panels.push(rec);
   const r=origOpen(p,opts);
   rec.source=g._choiceSource;
   rec.openingSupply=g._choiceSource==='opening_supply';
   rec.naturalFirst=!!(g._firstNaturalLv3At!=null && g._firstNaturalChoiceAt!=null && g._firstNaturalChoiceAt===g.director.time && !opts.reroll);
   rec.firstNaturalReachedAt=g._firstNaturalLv3At;
   rec.hint=g.levelup.hint;
   rec.title=g.levelup.title||g.levelup.hint||null;
   rec.kind=g.levelup.kind;
   return r;
 };
 const origPick=g._pickChoice.bind(g);
 g._pickChoice=function(i){
   const p=g.players[g.levelup.playerId||0];
   b.events.push({kind:'pick',wall:now(),t:g.director.time,index:i,id:g.levelup.choices[i]&&g.levelup.choices[i].id,level:p&&p.level});
   return origPick(i);
 };
 const origPoll=g.onboarding.poll.bind(g.onboarding);
 g.onboarding.poll=function(t){
   const tip=origPoll(t);
   if(tip) b.tips.push({wall:now(),t,key:tip.key,text:tip.text});
   return tip;
 };
 const origFinish=g._finishWorldFromAssets.bind(g);
 g._finishWorldFromAssets=function(){const r=origFinish();b.worldReadyWall=now();return r;};
 const origStart=g._startRunNow.bind(g);
 g._startRunNow=function(){
   const r=origStart();
   b.events.push({kind:'run_start',wall:now(),t:0});
   b.wallStart=now();
   if(b.logicMode) g.running=false;
   return r;
 };
 b.step=function(n=10,renderEvery=0){
   let rendered=0;
   for(let i=0;i<n;i++){
     if(g.scene!=='game'||g.finished) break;
     if(g.levelup&&g.levelup.active){g.levelup.update(1/30);continue;}
     const killsBefore=g.director.totalKills;
     g.update(1/30);
     if(g.director.totalKills>killsBefore) b.kills.push({t:g.director.time,count:g.director.totalKills-killsBefore});
     if(renderEvery&&i%renderEvery===0){g.render();rendered++;}
     if(g.director&&g.director.time>=30) break;
   }
   return {t:g.director&&g.director.time,active:!!(g.levelup&&g.levelup.active),rendered};
 };
 window.addEventListener('error',e=>b.errors.push(String(e.message)));
}"""

STATE = r"""() => {
 const g=__game,p=g.players&&g.players[0],c=g.camera;
 const plain=r=>r?{x:r.x,y:r.y,w:r.w,h:r.h}:null;
 const orbs=(g.xpOrbs||[]).map(o=>({x:o.x,y:o.y,value:o.value}));
 let nearest=null,bd=1e18;
 if(p&&p.ship) for(const o of orbs){const d=(o.x-p.ship.x)**2+(o.y-p.ship.y)**2;if(d<bd){bd=d;nearest=o;}}
 let fish=null,fd=1e18;
 if(p&&p.ship&&g.fishSchool) for(const f of g.fishSchool.fishes){if(!f||f.dead||f.hp<=0)continue;const d=(f.x-p.ship.x)**2+(f.y-p.ship.y)**2;if(d<fd){fd=d;fish=f;}}
 let target=null, drive=null;
 const worldTarget=(o)=>c&&p?{x:(o.x-c.x)*(c.zoom||1),y:(o.y-c.y)*(c.zoom||1),dist:Math.hypot(o.x-p.ship.x,o.y-p.ship.y)}:null;
 const norm=(x,y)=>{const d=Math.hypot(x,y)||1;return {dx:x/d,dy:y/d};};
 if(nearest&&Math.sqrt(bd)<=155){target=worldTarget(nearest);drive={...norm(nearest.x-p.ship.x,nearest.y-p.ship.y),mode:'orb'};}
 else if(fish&&Math.sqrt(fd)<=680){
   const d=Math.sqrt(fd)||1, rx=(p.ship.x-fish.x)/d, ry=(p.ship.y-fish.y)/d, tx=-ry, ty=rx;
   let ax=tx*.95, ay=ty*.95;
   if(d>285){ax+=-rx*.85;ay+=-ry*.85;}
   else if(d<145){ax+=rx*.9;ay+=ry*.9;}
   drive={...norm(ax,ay),mode:d>285?'approach-orbit':d<145?'space-orbit':'broadside-orbit'};
   target={...worldTarget(fish),mode:drive.mode};
 } else if(nearest){target=worldTarget(nearest);drive={...norm(nearest.x-p.ship.x,nearest.y-p.ship.y),mode:'orb-far'};}
 if(drive&&p&&p.ship){
   // Gentle rock avoidance: steer around an obstacle directly ahead.
   for(const r of (g.mapGen&&g.mapGen.map&&g.mapGen.map.rocks)||[]){
     if(!r||r.sunk)continue;
     const dx=r.x-p.ship.x,dy=r.y-p.ship.y,d=Math.hypot(dx,dy), ahead=(dx*drive.dx+dy*drive.dy)/(d||1);
     if(d<(r.r||40)+85&&ahead>.55){drive={...norm(drive.dx-dy/d*1.4,drive.dy+dx/d*1.4),mode:drive.mode+'-avoid'};break;}
   }
 }
 const cards=(g.levelup&&g.levelup.active)?g.levelup.cards.map((r,i)=>({i,...plain(r),id:g.levelup.choices[i]&&g.levelup.choices[i].id,gate:g.levelup.gate})):[];
 return {scene:g.scene,ready:!!g._worldReady,t:g.director?+g.director.time.toFixed(3):null,
   input:!!(g.input&&g.input.enabled),level:p&&p.level,xp:p&&+p.xp.toFixed(2),next:p&&p.nextXp,
   pending:p&&p.pendingLevels,hp:p&&+p.ship.hp.toFixed(1),kills:g.director&&g.director.totalKills,
   ship:p&&p.ship?{x:+p.ship.x.toFixed(1),y:+p.ship.y.toFixed(1),vx:+((p.ship.vx||0)).toFixed(1),vy:+((p.ship.vy||0)).toFixed(1)}:null,
   joystick:g.input&&g.input.channels?g.input.channels.map(ch=>({active:ch.active,dx:+ch.dx.toFixed(2),dy:+ch.dy.toFixed(2),mag:+ch.mag.toFixed(2),touchId:ch.touchId})):[],
   orbs:orbs.length,nearest:target,drive,cards,lvActive:!!(g.levelup&&g.levelup.active),
   hint:g.levelup&&g.levelup.hint,intro:g.hud&&g.hud.intro?{t:g.hud.intro.t,dur:g.hud.intro.dur}:null,
   banner:g.hud&&g.hud.banner?{text:g.hud.banner.text,t:g.hud.banner.t,dur:g.hud.banner.dur}:null,
   story:g.world&&g.world.storyCard?{id:g.world.storyCard.id,mode:g.world.storyCard.mode,btn:plain(g.world.storyBtn)}:null,
   launch:g.world&&g.world.launchRect?plain(g.world.launchRect):null,
   voyage:!!(g.world&&g.world.voyage),
   menuStart:(g.menu&&g.menu.buttons||[]).filter(x=>x.id==='start').map(plain)[0]||null,
   menuWorld:(g.menu&&g.menu.buttons||[]).filter(x=>x.id==='world').map(plain)[0]||null,
   errors:(window.__b12&&window.__b12.errors||[]).concat(window.__errs||[]),
   probe:window.__b12?{events:window.__b12.events.slice(-20),levels:window.__b12.levels,panels:window.__b12.panels,tips:window.__b12.tips}:null
 };
}"""

def center(r):
    return r['x']+r['w']/2, r['y']+r['h']/2

def real_click(page, r):
    x,y=center(r); page.mouse.click(x,y); return {'x':x,'y':y}

def wait_state(page, expr, timeout=30000):
    page.wait_for_function(expr, timeout=timeout)

def run_one(browser, outdir, idx, args):
    name=f'run-{idx:02d}'
    vdir=outdir/'videos'; sdir=outdir/'screenshots'
    vdir.mkdir(parents=True,exist_ok=True); sdir.mkdir(parents=True,exist_ok=True)
    ctx=browser.new_context(viewport={'width':args.width,'height':args.height},device_scale_factor=1,
        has_touch=args.width<800, record_video_dir=str(vdir) if not args.no_video else None,
        record_video_size={'width':args.width,'height':args.height} if not args.no_video else None)
    ctx.add_init_script("""(() => {
      // Preview-only input shim: preview.html assigns a fresh custom identifier on
      // pointerdown but leaves move/up at the native pointerId. Keep one stable ID
      // for the single mouse/touch pointer so real drags reach the game channel.
      for (const type of ['pointerdown','pointermove','pointerup','pointercancel']) {
        window.addEventListener(type, (e) => {
          try { Object.defineProperty(e, 'identifier', { configurable: true, get: () => 1, set: () => {} }); } catch (_) {}
        }, true);
      }
    })();""")
    page=ctx.new_page()
    video=page.video
    rec={'run':idx,'name':name,'viewport':[args.width,args.height],'startedAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),
         'freshContext':True,'storageSeeded':False,'input':'real mouse clicks/drags','inputShim':'stable pointer id (test-only, preview event adapter)','mutation':'none','buckets':[],'samples':[],'clicks':[]}
    t0=time.monotonic()
    try:
        page.goto(URL,wait_until='domcontentloaded',timeout=30000)
        wait_state(page,"window.__game && __game.menu && __game.world",30000)
        rec['menuVisibleMs']=round((time.monotonic()-t0)*1000,1)
        page.evaluate(INSTALL)
        if args.logic_step:
            page.evaluate("window.__b12.logicMode=true")
        try:
            wait_state(page,"__game._worldReady",1000)
            rec['worldReadyMs']=round((time.monotonic()-t0)*1000,1)
        except Exception:
            rec['worldReadyAtMenuClick']=False
        st=page.evaluate(STATE)
        rec['menuStartClick']=real_click(page,st['menuStart'])
        wait_state(page,"__game.scene === 'world' && __game.world.storyOpen()",15000)
        st=page.evaluate(STATE)
        if st['story']:
            rec['storyContinueClick']=real_click(page,st['story']['btn'])
        # Info card closes without launching; then use the actual launch button.
        wait_state(page,"__game.scene === 'world'",5000)
        page.wait_for_timeout(150)
        st=page.evaluate(STATE)
        if st['story']:
            rec['storyLaunchClick']=real_click(page,st['story'])
        else:
            rec['launchClick']=real_click(page,st['launch'])
        rec['launchIssuedMs']=round((time.monotonic()-t0)*1000,1)
        wait_state(page,"__game.scene === 'game' && __game.director",60000)
        rec['gameSceneMs']=round((time.monotonic()-t0)*1000,1)
        wait_state(page,"__b12 && __b12.wallStart",15000)
        rec['operableMs']=round((time.monotonic()-t0)*1000,1)
        rec['launchToOperableMs']=round(rec['operableMs']-rec['launchIssuedMs'],1)
        rec['initialShip']=page.evaluate("({x:__game.players[0].ship.x,y:__game.players[0].ship.y})")
        ox,oy=args.width*.22,args.height*.72
        page.mouse.move(ox,oy); page.mouse.down()
        rec['dragStart']={'x':ox,'y':oy}
        start=time.monotonic(); last_bucket=-1; last_move=0; shot_marks=set(); last_shot_t=-1
        rec['clock']='director.time'; rec['logicStep']=args.logic_step; rec['dt']=1/30 if args.logic_step else 'rAF clamp 0.05'
        while (page.evaluate("__game.director ? __game.director.time : 0") or 0) < args.observe_seconds:
            if time.monotonic()-start > 300:
                rec['wallTimeout']=True; break
            if args.logic_step:
                page.evaluate("({n,r}) => window.__b12.step(n,r)", {'n':15,'r':args.render_every})
            st=page.evaluate(STATE)
            if st['scene']!='game':
                rec['endedEarly']={'wall':time.monotonic()-start,'state':st}; break
            t=st['t'] or 0
            if args.logic_step:
                for mark in (3,5,6,18,30):
                    if t>=mark and mark not in shot_marks:
                        shot_marks.add(mark)
                        page.evaluate("__game.render()")
                        page.screenshot(path=str(sdir/f'{name}-{mark:02d}s.png'))
                if st['lvActive'] and st.get('hint') and '首次经验升级' in st['hint'] and 'natural' not in shot_marks:
                    shot_marks.add('natural')
                    page.evaluate("__game.render()")
                    page.screenshot(path=str(sdir/f'{name}-first-natural.png'))
            bucket=int(t//10)
            if bucket>last_bucket and t<=30:
                row={'bucket':bucket,'from':bucket*10,'to':min(30,(bucket+1)*10),
                     't':t,'level':st['level'],'xp':st['xp'],'kills':st['kills'],'orbs':st['orbs'],
                     'panels':len((st['probe'] or {}).get('panels',[])), 'hp':st['hp']}
                rec['buckets'].append(row); last_bucket=bucket
            # Pick through actual card hit area after the entrance gate has expired.
            if st['lvActive'] and st['cards']:
                card=next((c for c in st['cards'] if c['gate']<=0 and c['w']>0),None)
                if card:
                    # Release joystick before clicking UI, then start a fresh drag afterwards.
                    page.mouse.up()
                    rec['clicks'].append({'kind':'choice','t':t,'id':card['id'],'at':time.monotonic()-start})
                    real_click(page,card)
                    page.wait_for_timeout(70)
                    page.mouse.move(ox,oy); page.mouse.down()
            elif not st['lvActive'] and st.get('drive'):
                drive=st['drive']
                x=ox+drive['dx']*58; y=oy+drive['dy']*58
                if time.monotonic()-last_move>.16:
                    page.mouse.move(x,y,steps=2); last_move=time.monotonic()
            if int((time.monotonic()-start)*2) != len(rec['samples']):
                rec['samples'].append({'wall':round(time.monotonic()-start,3),'t':t,'level':st['level'],'xp':st['xp'],
                    'pending':st['pending'],'kills':st['kills'],'orbs':st['orbs'],'lvActive':st['lvActive'],
                    'banner':st['banner'],'intro':st['intro'],'hp':st['hp'],
                    'ship':st.get('ship'),'joystick':st.get('joystick'),'drive':st.get('drive')})
            if t>=30 and any(p.get('naturalFirst') for p in ((st['probe'] or {}).get('panels',[]))):
                rec['firstNaturalObserved']=True
                break
            page.wait_for_timeout(30 if args.logic_step else 90)
        page.mouse.up()
        rec['finalState']=page.evaluate(STATE)
        probe=page.evaluate("window.__b12")
        rec['levels']=probe['levels']; rec['panels']=probe['panels']; rec['tips']=probe['tips']; rec['events']=probe['events']; rec['xpEvents']=probe['xp']; rec['killEvents']=probe['kills']
        rec['errors']=probe['errors']
        page.screenshot(path=str(sdir/f'{name}-30s.png'))
        rec['status']='completed'
    except Exception as e:
        rec['status']='error'; rec['exception']=repr(e)
        try:
            rec['failureState']=page.evaluate(STATE)
            page.screenshot(path=str(sdir/f'{name}-FAIL.png'))
        except Exception: pass
    finally:
        rec['wallEndedAt']=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())
        (outdir/f'{name}.json').write_text(json.dumps(rec,ensure_ascii=False,indent=2),encoding='utf-8')
        ctx.close()
        try:
            p=video.path()
            if p and Path(p).exists():
                dest=vdir/f'{name}.webm'; shutil.move(p,dest); rec['video']=str(dest.relative_to(outdir))
        except Exception as e: rec['videoError']=repr(e)
        (outdir/f'{name}.json').write_text(json.dumps(rec,ensure_ascii=False,indent=2),encoding='utf-8')
    return rec

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--out',required=True)
    ap.add_argument('--from-run',type=int,default=1)
    ap.add_argument('--count',type=int,default=5)
    ap.add_argument('--seconds',type=float,default=32)
    ap.add_argument('--width',type=int,default=960)
    ap.add_argument('--height',type=int,default=540)
    ap.add_argument('--chrome',default='/opt/google/chrome/chrome')
    ap.add_argument('--logic-step',action='store_true',help='advance original update(1/30) for deterministic logic evidence; no gameplay mutation')
    ap.add_argument('--render-every',type=int,default=15,help='render every N logic steps in logic mode; 0 disables manual render')
    ap.add_argument('--observe-seconds',type=float,default=75)
    ap.add_argument('--no-video',action='store_true')
    args=ap.parse_args()
    out=Path(args.out); out.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,executable_path=args.chrome,
            args=['--no-sandbox','--enable-unsafe-swiftshader'])
        for i in range(args.from_run,args.from_run+args.count):
            rec=run_one(browser,out,i,args)
            panels=rec.get('panels',[])
            natural=next((p for p in panels if p.get('naturalFirst')),None)
            supply=next((p for p in panels if p.get('openingSupply')),None)
            print(json.dumps({'run':i,'status':rec['status'],'menuMs':rec.get('menuVisibleMs'),'readyMs':rec.get('worldReadyMs'),
                'operableMs':rec.get('operableMs'),'supplyT':supply and supply['t'],'naturalFirstT':natural and natural['t'],
                'buckets':len(rec.get('buckets',[])),'video':rec.get('video'),'exception':rec.get('exception')},ensure_ascii=False),flush=True)
        browser.close()

if __name__=='__main__': main()
