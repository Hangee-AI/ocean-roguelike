#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-04 进化质变演出验收探针（只读 + 截屏，不改游戏文件）。

产出：
  1. 15 条基础进化 before/during/after 逐条截图与船体 ROI 差异指标
  2. 3 条分支进化额外对照截图
  3. 选卡→确认→演出→局内 计时（单击面板确认 / 真实双选两次确认）
  4. 减少动效（settings.reduceFx / reduceMotion）与低特效档（quality=low）各一遍
  5. Boss 预警/弹幕与击杀数/撤离倒计时遮挡对照（像素 + 几何 + 截图）
  6. 320x568 / 390x844 / 1280x720 三视口进化演出截图

用法：python3 docs/性能/P19-04/probe/p19_04_probe.py
"""
from __future__ import annotations
import asyncio, functools, http.server, json, os, pathlib, re, shutil, socket, sys, threading
from playwright.async_api import async_playwright
from PIL import Image, ImageChops

HERE = pathlib.Path(__file__).resolve()
ROOT = HERE.parents[4]
OUT = ROOT / 'docs' / '性能' / 'P19-04' / 'evidence'
CHROME_CANDIDATES = [
    os.environ.get('CHROME_PATH'),
    '/opt/google/chrome/chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
]

KINDS = [
    ('broadside', 'broadside', 'sail', 3),
    ('lightning', 'lightning', 'compass', 2),
    ('lantern', 'lantern', 'net', 2),
    ('dolphin', 'dolphin', 'school', 2),
    ('whirlpool', 'whirlpool', 'tide', 2),
    ('charge', 'charge', 'ram', 2),
    ('frost', 'frost', 'tide', 2),
    ('tentacle', 'tentacle', 'school', 2),
    ('mine', 'mine', 'tide', 2),
    ('beacon', 'beacon', 'compass', 2),
    ('ballista', 'ballista', 'keel', 2),
    ('whalesong', 'whalesong', 'school', 2),
    ('trawl', 'trawl', 'tide', 2),
    ('depthcharge', 'depthcharge', 'keel', 2),
    ('whaleoil', 'whaleoil', 'net', 2),
]


def start_server():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    class Server(http.server.ThreadingHTTPServer):
        def handle_error(self, *a):
            pass

    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    srv = Server(('127.0.0.1', port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{port}'


SETUP_JS = r"""
window.__T = (() => {
  const g = () => window.__game;
  function baseStart(){
    const G=g();
    G.running=false;
    if (G.scene==='result' && G._pending) G._settleRun();
    if (G.scene!=='menu') G._toMenu();
    G.menu.showCodex=false;
    const mi=G.menu.modes.findIndex(m=>m.id==='solo'); G.menu.selectedMode=mi>=0?mi:0;
    const si=G.menu.ships.findIndex(s=>s.id==='sail'); G.menu.selectedShip=si>=0?si:0;
    G.startRun();
    if (G._pendingStart) { for(let i=0;i<600&&!G._worldReady;i++) G._pumpBake(50); G._pendingStart=false; G._startRunNow(); }
    G._openingCard=true; G._introSeen=new Set(); G.fade=0;
    G.director.update=()=>{};
    G._updatePacing=()=>{};
    if (G.sea) G.sea.update=()=>{};
    if (G.seaLife) G.seaLife.update=()=>{};
    return G.players[0];
  }
  function clearTransient(G,p){
    const c=p.cannon;
    c.bullets.length=0; c.flashes.length=0; c.burning.length=0; c.blasts.length=0;
    p.lightning.bolts.length=0;
    p.whirlpool.pools.length=0; p.whirlpool._aim=null;
    p.charge.flash=0; p.ship.ramming=0;
    p.dolphin.pets.length=0;
    p.tentacle.flash=0;
    p.mine.mines.length=0;
    p.beacon.pulse=0;
    p.ballista.bolts.length=0; p.ballista.moors.length=0; p.ballista.recoil=0; p.ballista.huntMark=null;
    p.whalesong.waves.length=0;
    p.trawl.snag=null;
    p.depthcharge.bombs.length=0; p.depthcharge.blasts.length=0;
    p.whaleoil.sprayT=0; p.whaleoil.spray=null;
    p.frost.pulse=0;
    G.vfx.clear(); if (G.fx) G.fx.clear();
    if (G._biome) { G._biome.falls=[]; G._biome.cracks=[]; G._biome.burnFx=[]; }
    G.hud.floaters.length=0; G.hud.impacts.length=0;
    G.hud.evo=null; G.hud.banner=null; G.hud.intro=null; G.hud.bossIntro=null;
    G.hud.clearFx=0; G.hud.castFx=0; G.hud.executeFx=0; G.hud.hurtFx=0;
    G.hud.score=0; G.director.totalKills=0; G.hud.combo=0; G.hud.comboT=0;
    G.hud.feed.length=0; G.hud.streakEnd=null; G.hud._evoDone=new Set(); G.hud._evoHinted=new Set();
    if (G.runEvents) { G.runEvents.render=()=>{}; if (G.runEvents.renderOver) G.runEvents.renderOver=()=>{}; }
    G.camera.shake=0; G.camera.punchK=0; G.camera.kickX=0; G.camera.kickY=0;
    G.slowmo=0; G.hitstop=0;
    G.events.length=0;
    G._pendingEvoFx=[]; G._evoQueuedAt=0; G._evoPerf=null;
    if (G.fishSchool.fishes) G.fishSchool.fishes.length=0;
    if (G.boss) G.boss.active=false;
  }
  function fixCam(G,p){
    p.ship.x=1800; p.ship.y=1600; p.ship.vx=0; p.ship.vy=0; p.ship.angle=-Math.PI/2;
    p.ship.roll=0; p.ship.bank=0; p.ship.heave=0; p.ship.speedNorm=0; p.ship.lean=0;
    p.ship.recoil=0; p.ship.turnVel=0;
    G.camera.x=p.ship.x-G.camera.viewW/2; G.camera.y=p.ship.y-G.camera.viewH/2;
    G.camera.shake=0;
  }
  function configure(G, p, weapon, passive, lv){
    p.pendingLevels=0; G._pendingLevels=0;
    if (G.levelup && G.levelup.active) G.levelup.close();
    p.cannon.evolved=false; p.cannon.reset && p.cannon.reset(); p.cannon.setLevel(0);
    const comps=['lightning','lantern','dolphin','whirlpool','charge','frost','tentacle','mine','beacon','ballista','whalesong','trawl','depthcharge','whaleoil'];
    for (const k of Object.keys(p.weapons)) p.weapons[k]=0;
    for (const k of comps) { if (p[k]) { p[k].evolved=false; if (p[k].variant!==undefined) p[k].variant=null; if (p[k].setLevel) p[k].setLevel(0); } }
    clearTransient(G,p);
    p.ship.maxHp=9999; p.ship.hp=9999; p.ship.invincible=9999;
    p.ship.setStage(3,{silent:true});
    G.director.time=100; G.finished=false; G.evacuating=false;
    G.camera.zoom=2.0; G.camera.viewW=G.viewW/2; G.camera.viewH=G.viewH/2;
    p.weapons[weapon]=lv;
    if (passive) p.weapons[passive]=1;
    if (weapon==='broadside') p.cannon.setLevel(lv);
    else if (p[weapon] && p[weapon].setLevel) p[weapon].setLevel(lv);
    G._syncWeaponMods && G._syncWeaponMods(p);
    fixCam(G,p);
  }
  function renderClean(G){
    if (G.fishSchool.fishes) G.fishSchool.fishes.length=0;
    G.events.length=0;
    if (G.hud) { G.hud.hideBanner=true; G.hud.banner=null; }
    G.render();
  }
  function setupKind(weapon, passive, lv){
    const G=g(); const p=(G.players&&G.players[0])||baseStart();
    configure(G,p,weapon,passive,lv);
    renderClean(G);
    return {ok:true};
  }
  function evolveDirect(kind, variant='base'){
    const G=g(); const p=G.players[0];
    const before=G._evolvedCount(p);
    G._evolve(p, kind, variant);
    G.update(1/60);
    fixCam(G,p);
    const after=G._evolvedCount(p);
    return {before, after, evo: !!(G.hud.evo), perf:G._evoPerf, dur:G.hud.evo&&G.hud.evo.dur};
  }
  function step(n){
    const G=g(); const p=G.players[0];
    for(let i=0;i<n;i++){
      G.update(1/60);
      fixCam(G,p);
    }
    fixCam(G,p);
  }
  function duringShot(){
    const G=g(); fixCam(G,G.players[0]); renderClean(G);
    return {evo:G.hud.evo ? {t:G.hud.evo.t,dur:G.hud.evo.dur,morph:G.hud.evo.morph,reduced:G.hud.evo.reduced,name:G.hud.evo.name} : null, slowmo:G.slowmo};
  }
  function afterFinish(extra=45){
    const G=g(); const p=G.players[0];
    let n=0;
    while(G.hud.evo && n<400){ G.update(1/60); fixCam(G,p); n++; }
    step(extra);
    clearTransient(G,p);
    fixCam(G,p);
    renderClean(G);
    return {frames:n, t:n/60};
  }
  return {baseStart, setupKind, evolveDirect, step, duringShot, afterFinish, renderClean, fixCam, clearTransient, configure, g};
})();
0;
"""

OPEN_PANEL_JS = r"""
window.__OPEN = (kind, picks) => {
  const g=__game, p=g.players[0];
  if (g.levelup.active) g.levelup.close();
  const map={broadside:['broadside','sail',3],lightning:['lightning','compass',2],lantern:['lantern','net',2],dolphin:['dolphin','school',2],whirlpool:['whirlpool','tide',2],charge:['charge','ram',2],frost:['frost','tide',2],tentacle:['tentacle','school',2],mine:['mine','tide',2],beacon:['beacon','compass',2],ballista:['ballista','keel',2],whalesong:['whalesong','school',2],trawl:['trawl','tide',2],depthcharge:['depthcharge','keel',2],whaleoil:['whaleoil','net',2]};
  const req=map[kind];
  p.weapons[req[0]]=req[2]; p.weapons[req[1]]=1;
  if (kind==='broadside') p.cannon.setLevel(req[2]); else if (p[kind]&&p[kind].setLevel) p[kind].setLevel(req[2]);
  for(let a=0;a<300;a++){
    if (g.levelup.active) g.levelup.close();
    p.pendingLevels=picks||1; p._naturalChoicePicks=picks||1; g._pendingLevels=picks||1;
    g._openChoices(p);
    g.levelup.update(0.5);
    const i=(g.levelup.choices||[]).findIndex(c=>c && c.evolve && c.kind===(kind==='broadside'?'broadside':kind));
    if(i>=0) return {idx:i, picks:g.levelup.picksRequired, choices:(g.levelup.choices||[]).map(c=>c&&{id:c.id,evolve:!!c.evolve,title:c.title})};
  }
  return {idx:-1};
};
window.__CARD = (i) => { const g=__game; const c=g.levelup.cards[i]; return {x:c.x+c.w/2, y:c.y+c.h/2, w:c.w, h:c.h}; };
window.__STATE = () => { const g=__game, p=g.players[0]; return {levelupActive:g.levelup.active, picksLeft:g.levelup.picksLeft, evo:g.hud.evo&&{t:g.hud.evo.t,dur:g.hud.evo.dur,reduced:g.hud.evo.reduced}, pending:(g._pendingEvoFx||[]).length, evolved:p.cannon.evolved||p.lightning.evolved||p.charge.evolved, slowmo:g.slowmo, evoPerf:g._evoPerf}; };
window.__STEP_UNTIL_EVO_GONE = (max=300) => {
  const g=__game; let n=0, started=false, startFrame=-1;
  while(n<max){
    g.update(1/60); n++;
    if(g.players[0]) { g.camera.x=g.players[0].ship.x-g.camera.viewW/2; g.camera.y=g.players[0].ship.y-g.camera.viewH/2; }
    if(g.hud.evo){ if(!started){ started=true; startFrame=n; } }
    else if(started){ break; }
  }
  return {frames:n, simTime:n/60, startFrame, started, perf:g._evoPerf, evo:g.hud.evo?{t:g.hud.evo.t,dur:g.hud.evo.dur}:null};
};
0;
"""


def find_chrome():
    for p in CHROME_CANDIDATES:
        if p and os.path.isfile(p) and 'trae-browser' not in os.path.realpath(p):
            return p
    raise RuntimeError('未找到 Chrome/Chromium 可执行文件')


async def open_page(browser, base, viewport):
    ctx = await browser.new_context(viewport=viewport, device_scale_factor=1)
    page = await ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await page.goto(base + '/preview.html?sync=1&seed=p1904', wait_until='load')
    await page.wait_for_function("() => window.__game && window.__game.menu", timeout=30000)
    await page.evaluate(SETUP_JS)
    await page.evaluate(OPEN_PANEL_JS)
    return ctx, page, errs


def img_diff(path_a, path_b, box=None):
    a = Image.open(path_a).convert('RGB')
    b = Image.open(path_b).convert('RGB')
    if box:
        a = a.crop(box)
        b = b.crop(box)
    diff = ImageChops.difference(a, b)
    data = list(diff.getdata())
    n = len(data)
    mean = sum((r + g + bl) for r, g, bl in data) / (n * 3)
    changed = sum(1 for r, g, bl in data if max(r, g, bl) > 12) / n
    return {'meanAbsDiff': round(mean, 3), 'changedFrac': round(changed, 4)}


def rect_overlap(A, B):
    ax, ay, aw, ah = A
    bx, by, bw, bh = B
    return not (ax + aw <= bx or bx + bw <= ax or ay + ah <= by or by + bh <= ay)


async def main():
    for d in ('shots', 'lowfx', 'reduced', 'occlusion', 'viewport', 'branches'):
        p = OUT / d
        if p.exists():
            shutil.rmtree(p)
        p.mkdir(parents=True, exist_ok=True)

    srv, base = start_server()
    report = {'kinds': {}, 'timing': {}, 'lowfx': {}, 'reduced': {}, 'occlusion': {}, 'viewport': {}, 'branches': {}}
    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(executable_path=find_chrome(), headless=True,
                                               args=['--no-sandbox', '--disable-dev-shm-usage'])

            # ── A. 15 条进化 before / during / after ──────────────────────
            ctx, page, errs = await open_page(browser, base, {'width': 960, 'height': 540})
            await page.evaluate("() => window.__T.baseStart()")
            for kind, weapon, passive, lv in KINDS:
                await page.evaluate("() => { const g=__game; g.settings.set('quality','high'); g.settings.set('fxPref','auto'); g.settings.set('reduceFx',false); g.settings.set('reduceShake',false); }")
                await page.evaluate("([w,p,l]) => window.__T.setupKind(w,p,l)", [weapon, passive, lv])
                sdir = OUT / 'shots'
                await page.screenshot(path=str(sdir / f'{kind}_before.png'))
                info = await page.evaluate("(k) => window.__T.evolveDirect(k)", kind)
                await page.evaluate("() => window.__T.step(18)")
                during = await page.evaluate("() => window.__T.duringShot()")
                await page.screenshot(path=str(sdir / f'{kind}_during.png'))
                after = await page.evaluate("() => window.__T.afterFinish(45)")
                await page.screenshot(path=str(sdir / f'{kind}_after.png'))
                diff = img_diff(str(sdir / f'{kind}_before.png'), str(sdir / f'{kind}_after.png'), (310, 90, 650, 450))
                report['kinds'][kind] = {'evolve': info, 'during': during, 'after': after, 'roiDiff': diff}
                print(f'[shots] {kind:11s} evo={info.get("evo")} during_t={during.get("evo",{}).get("t")} diff={diff}')

            # ── B. 3 条分支进化形变对照 ─────────────────────────────────
            for kind, variant in [('mine', 'branch'), ('ballista', 'branch'), ('whalesong', 'branch')]:
                await page.evaluate("() => { const g=__game; g.settings.set('quality','high'); g.settings.set('fxPref','auto'); g.settings.set('reduceFx',false); g.settings.set('reduceShake',false); }")
                wp = {'mine': ('mine', 'tide', 2), 'ballista': ('ballista', 'keel', 2), 'whalesong': ('whalesong', 'school', 2)}[kind]
                await page.evaluate("([w,p,l]) => window.__T.setupKind(w,p,l)", list(wp))
                await page.screenshot(path=str(OUT / 'branches' / f'{kind}_branch_before.png'))
                await page.evaluate("([k,v]) => window.__T.evolveDirect(k,v)", [kind, variant])
                await page.evaluate("() => window.__T.step(18)")
                await page.evaluate("() => window.__T.duringShot()")
                await page.screenshot(path=str(OUT / 'branches' / f'{kind}_branch_during.png'))
                await page.evaluate("() => window.__T.afterFinish(45)")
                await page.screenshot(path=str(OUT / 'branches' / f'{kind}_branch_after.png'))
                diff = img_diff(str(OUT / 'branches' / f'{kind}_branch_before.png'), str(OUT / 'branches' / f'{kind}_branch_after.png'), (310, 90, 650, 450))
                report['branches'][kind] = {'diff': diff}
                print(f'[branch] {kind:11s} diff={diff}')

            # ── C. 计时：单击确认 / 真实双选第二次确认 / 减少动效 / 低特效档 ──
            async def timing_case(tag, kind, weapon, passive, lv, picks, settings_js):
                await page.evaluate("() => { const g=__game; g.settings.set('quality','high'); g.settings.set('fxPref','auto'); g.settings.set('reduceFx',false); g.settings.set('reduceShake',false); }")
                await page.evaluate("([w,p,l]) => window.__T.setupKind(w,p,l)", [weapon, passive, lv])
                await page.evaluate("() => { %s }" % settings_js)
                info = await page.evaluate("(k) => window.__OPEN(k, %d)" % picks, kind)
                c = await page.evaluate("() => window.__CARD(%d)" % info['idx'])
                await page.mouse.click(c['x'], c['y'])
                first_state = await page.evaluate("() => window.__STATE()")
                second_state = None
                if picks > 1:
                    other = await page.evaluate("""() => { const g=__game; return g.levelup.choices.findIndex((c,j)=>c && !g.levelup.pickedSet.has(j)); }""")
                    c2 = await page.evaluate("(i) => window.__CARD(i)", other)
                    await page.mouse.click(c2['x'], c2['y'])
                    second_state = await page.evaluate("() => window.__STATE()")
                res = await page.evaluate("() => window.__STEP_UNTIL_EVO_GONE()")
                return {'panel': info, 'afterFirstClick': first_state, 'afterSecondClick': second_state, 'result': res}

            t_single = await timing_case('single', 'lightning', 'lightning', 'compass', 2, 1,
                                         "window.__T.setupKind('lightning','compass',2);")
            t_two = await timing_case('two', 'lightning', 'lightning', 'compass', 2, 2,
                                      "window.__T.setupKind('lightning','compass',2);")
            t_reduced = await timing_case('reduced', 'charge', 'charge', 'ram', 2, 1,
                                          "const g=__game; g.settings.set('reduceFx',true);")
            t_lowfx = await timing_case('lowfx', 'charge', 'charge', 'ram', 2, 1,
                                        "const g=__game; g.settings.set('quality','low');")
            report['timing'] = {
                'normal_single_pick': t_single, 'normal_two_pick': t_two,
                'reduce_motion': t_reduced, 'low_fx_tier': t_lowfx,
            }
            for k, v in report['timing'].items():
                print(f'[timing] {k:18s} frames={v["result"]["frames"]} simTime={v["result"]["simTime"]:.3f}s dur={v["result"]["perf"]["dur"]} reduced={v["result"]["perf"]["reduced"]}')

            # ── D. 低特效档 & 减少动效 before/after + 截图 ──────────────
            for tag, sjs in [('lowfx', "g.settings.set('quality','low');"), ('reduced', "g.settings.set('quality','high'); g.settings.set('reduceFx',true);")]:
                await page.evaluate("() => { const g=__game; g.settings.set('quality','high'); g.settings.set('fxPref','auto'); g.settings.set('reduceFx',false); g.settings.set('reduceShake',false); }")
                await page.evaluate("() => window.__T.setupKind('charge','ram',2)")
                await page.evaluate("() => { const g=__game; %s }" % sjs)
                await page.screenshot(path=str(OUT / tag / 'charge_before.png'))
                info = await page.evaluate("() => window.__T.evolveDirect('charge')")
                await page.evaluate("() => window.__T.step(18)")
                d = await page.evaluate("() => window.__T.duringShot()")
                await page.screenshot(path=str(OUT / tag / 'charge_during.png'))
                af = await page.evaluate("() => window.__T.afterFinish(45)")
                await page.screenshot(path=str(OUT / tag / 'charge_after.png'))
                diff = img_diff(str(OUT / tag / 'charge_before.png'), str(OUT / tag / 'charge_after.png'), (310, 90, 650, 450))
                report[tag] = {'evolve': info, 'during': d, 'after': af, 'roiDiff': diff}
                print(f'[{tag}] dur={info.get("dur")} reduced={info.get("perf",{}).get("reduced")} diff={diff}')
            await page.evaluate("() => { const g=__game; g.settings.set('reduceFx',false); g.settings.set('quality','high'); g.settings.set('fxPref','auto'); }")

            # ── E. 遮挡对照：Boss 预警 + 弹幕 + 击杀/撤离倒计时 ─────────
            r = await page.evaluate("""() => {
              const g=__game, G=window.__T;
              g.settings.set('quality','high'); g.settings.set('fxPref','auto'); g.settings.set('reduceFx',false); g.settings.set('reduceShake',false);
              G.setupKind('charge','ram',2);
              const p=g.players[0];
              g.director.time=172; g.evacuating=true; g.finished=false;
              g.director.totalKills=42; g.hud.score=42;
              g.hud.banner=null; g.hud.intro=null; g.hud.bossIntro=null; g.hud.evo=null;
              g.hud.hideBanner=false;
              g.render();
              const rc=g.hud._rightColumn(g.viewW,g.viewH);
              const br=g.hud.evolveBannerRect(g.viewW,g.viewH,{evacuating:true,finished:false});
              return {rc, br, w:g.viewW, h:g.viewH, zoom:g.camera.zoom};
            }""")
            await page.screenshot(path=str(OUT / 'occlusion' / 'base.png'))
            await page.evaluate("""() => {
              const g=__game, p=g.players[0];
              g.hud.onEvent({type:'evolve', x:p.ship.x, y:p.ship.y, kind:'charge', playerId:0, evoVariant:'base', evoName:'破城冲角'});
              g.hud.evo.t=0.35;
              g.render();
            }""")
            await page.screenshot(path=str(OUT / 'occlusion' / 'evo.png'))
            rc = r['rc']
            panel_box = (int(rc['panelX']), int(rc['panelY']), int(rc['panelX'] + rc['panelW']), int(rc['panelY'] + rc['panelH']))
            evac_box = (960 // 2 - 92, 42, 960 // 2 + 92, 92)
            # Resize to actual viewport if different
            W, H = r['w'], r['h']
            panel_box = (int(rc['panelX']), int(rc['panelY']), int(rc['panelX'] + rc['panelW']), int(rc['panelY'] + rc['panelH']))
            evac_box = (W // 2 - 92, 42, W // 2 + 92, 92)
            panel_diff = img_diff(str(OUT / 'occlusion' / 'base.png'), str(OUT / 'occlusion' / 'evo.png'), panel_box)
            evac_diff = img_diff(str(OUT / 'occlusion' / 'base.png'), str(OUT / 'occlusion' / 'evo.png'), evac_box)
            br = r['br']
            overlap = {
                'kill_panel': rect_overlap((br['x'], br['y'], br['w'], br['h']), (rc['panelX'], rc['panelY'], rc['panelW'], rc['panelH'])),
                'evac': rect_overlap((br['x'], br['y'], br['w'], br['h']), (W // 2 - 92, 42, 184, 50)),
                'bossbar': rect_overlap((br['x'], br['y'], br['w'], br['h']), (W // 2 - 112, H - 72, 224, 20)),
            }
            scene = await page.evaluate("""() => {
              const g=__game, p=g.players[0];
              const br=g.hud.evolveBannerRect(g.viewW,g.viewH,{evacuating:true,finished:false});
              const z=g.camera.zoom||1;
              const bx=g.camera.x + br.cx/z, by=g.camera.y + br.cy/z;
              const boss=g.boss;
              boss.active=true; boss.state='telegraph'; boss.timer=0.3;
              boss.spawnT=1; boss.time=0; boss.x=bx; boss.y=by; boss.sweepAngle=Math.PI/2; boss.sweepArc=0.85;
              boss.hp=boss.maxHp; boss.enraged=false; boss.tentacles=[];
              const bxp=g.camera.x + (br.cx+70)/z, byp=g.camera.y + (br.cy)/z;
              p.cannon.bullets.length=0;
              p.cannon.bullets.push({x:bxp,y:byp,vx:560,vy:0,life:1,damage:12,follow:false});
              g.render();
              return {br, z, bullet:{sx:br.cx+70, sy:br.cy}};
            }""")
            await page.screenshot(path=str(OUT / 'occlusion' / 'boss_bullet.png'))
            im = Image.open(OUT / 'occlusion' / 'boss_bullet.png').convert('RGB')
            b2 = scene['br']
            x0, y0, wb, hb = int(b2['x']), int(b2['y']), int(b2['w']), int(b2['h'])
            red = 0
            for yy in range(y0, y0 + hb):
                for xx in range(x0, x0 + wb):
                    R, G, B = im.getpixel((xx, yy))
                    if R > G + 45 and R > B + 45 and R > 90:
                        red += 1
            bp = im.getpixel((int(scene['bullet']['sx']), int(scene['bullet']['sy'])))
            report['occlusion'] = {
                'bannerRect': br, 'overlap': overlap,
                'hudCropDiff': {'kill_panel': panel_diff, 'evac': evac_diff},
                'bossRedPixelsInBanner': red, 'bulletPixel': bp,
                'bulletPixelBright': (sum(bp) / 3) > 150,
            }
            print('[occlusion]', report['occlusion'])
            await ctx.close()

            # ── F. 三视口截图（320x568 / 390x844 / 1280x720） ───────────
            for vw, vh in [(320, 568), (390, 844), (1280, 720)]:
                c2, pg, errs2 = await open_page(browser, base, {'width': vw, 'height': vh})
                await pg.evaluate("""() => {
                  const g=__game, p=window.__T.baseStart();
                  g.settings.set('quality','high'); g.settings.set('fxPref','auto'); g.settings.set('reduceFx',false); g.settings.set('reduceShake',false);
                  window.__T.setupKind('charge','ram',2);
                  g.director.time=172; g.evacuating=true; g.finished=false;
                  g.director.totalKills=42; g.hud.score=42;
                  g.hud.banner=null; g.hud.intro=null; g.hud.bossIntro=null; g.hud.evo=null; g.hud.hideBanner=false;
                  g.render();
                }""")
                await pg.evaluate("""() => {
                  const g=__game, p=g.players[0];
                  g.hud.onEvent({type:'evolve', x:p.ship.x, y:p.ship.y, kind:'charge', playerId:0, evoVariant:'base', evoName:'破城冲角'});
                  g.hud.evo.t=0.35;
                  g.render();
                }""")
                rect = await pg.evaluate("() => { const g=__game; const rc=g.hud._rightColumn(g.viewW,g.viewH); const br=g.hud.evolveBannerRect(g.viewW,g.viewH,{evacuating:true,finished:false}); return {rc,br,w:g.viewW,h:g.viewH}; }")
                await pg.screenshot(path=str(OUT / 'viewport' / f'{vw}x{vh}_during.png'))
                # whether banner overlaps HUD rects
                rc2, br2, W2, H2 = rect['rc'], rect['br'], rect['w'], rect['h']
                portrait = W2 < 520
                ey = 214 if portrait else 42
                report['viewport'][f'{vw}x{vh}'] = {
                    'bannerRect': br2,
                    'overlapKillPanel': rect_overlap((br2['x'], br2['y'], br2['w'], br2['h']), (rc2['panelX'], rc2['panelY'], rc2['panelW'], rc2['panelH'])),
                    'overlapEvac': rect_overlap((br2['x'], br2['y'], br2['w'], br2['h']), (W2 // 2 - 92, ey, 184, 50)),
                    'errors': errs2[:3],
                }
                print('[viewport]', vw, vh, report['viewport'][f'{vw}x{vh}'])
                await c2.close()

            await browser.close()
    finally:
        srv.shutdown()

    with open(OUT / 'metrics.json', 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print('done', OUT)


if __name__ == '__main__':
    asyncio.run(main())
