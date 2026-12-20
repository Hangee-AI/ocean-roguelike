#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q07 证据采集：Boss 公平性探针 / 易伤与公平机制断言 / before-after 截图 / 5 Boss 录像 / 3 局死亡追溯 / BossRush。"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import shutil
import socket
import threading
import time

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server(root):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader"]
    try:
        return pw.chromium.launch(channel="chrome", headless=True, args=args)
    except Exception:
        return pw.chromium.launch(headless=True, args=args)


BOSS_PROBE_JS = r"""
async () => {
  const { BiomeBoss } = await import('/js/biomeBoss.js');
  const mkRand=(seed)=>{let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};};
  const makeMap=()=>{const cx=700,cy=550;return{width:1400,height:1100,center:{x:cx,y:cy},rocks:[],fx:{floes:[],huts:[{x:cx+260,y:cy+120,scale:1,burning:0,burnt:false},{x:cx-240,y:cy+140,scale:1,burning:0,burnt:false},{x:cx+120,y:cy-260,scale:1,burning:0,burnt:false}],wrecks:[{x:cx+230,y:cy+60,r:58,salvaged:false},{x:cx-230,y:cy-80,r:58,salvaged:false}],trench:{x:cx,y:cy,r1:320}},trench:{x:cx,y:cy,r1:320}};};
  const run=(type,mode,opts={})=>{
    const m=makeMap();
    const boss=new BiomeBoss(m,mkRand(opts.seed||7),type,{trial:false});
    boss.spawn({x:700,y:550});
    if(opts.preHp) boss.hp=boss.maxHp*opts.preHp;
    const ship={x:850,y:550,hp:opts.shipHp||116,maxHp:116,radius:20,vx:0,vy:0,playerId:0,invincible:0,wreck:false};
    const ev=[]; const seen={hits:0,moves:[],hitsByMove:{},telegraphs:0,rage:null,killed:false,duration:0,hpLossByMove:{},hpLossUntracked:0,hutWarns:0,hutIgnites:0,innerShocks:0};
    const dt=1/30; let t=0,lastHp=ship.hp;
    for(let step=0;step<120*30;step++){
      if(boss.killed||boss.done||ship.hp<=0) break;
      const st=boss.state;
      if(mode==='hug'){
        const a=t*0.4; ship.x=boss.x+Math.cos(a)*40; ship.y=boss.y+Math.sin(a)*40;
      } else if(mode==='light'){
        let locked=true;
        if(boss._tracksAim && boss._tracksAim() && boss.archetype!=='glacier'){
          const total=Math.max(0.01,boss.telegraphDur||1);
          locked=st==='strike'||boss.timer<=total*0.42;
        }
        if(st==='recover'){ ship.x=boss.x+35; ship.y=boss.y; }
        else if(locked){ const a=(boss.aim||0)+Math.PI*0.5; ship.x=boss.x+Math.cos(a)*410; ship.y=boss.y+Math.sin(a)*410; }
        else { ship.x=boss.x+150; ship.y=boss.y; }
      } else { ship.x=boss.x+150; ship.y=boss.y; }
      ship.vx=0; ship.vy=0; ev.length=0;
      boss.update(dt,[ship],ev,0,{x:700,y:550});
      t+=dt;
      for(const e of ev){
        if(e.type==='bossTelegraph'){seen.telegraphs++; if(!seen.moves.includes(e.move)) seen.moves.push(e.move);}
        if(e.type==='bossRage'&&!seen.rage) seen.rage={hp:+(boss.hp/boss.maxHp).toFixed(3), move:e.newMove};
        if(e.type==='shipHit'){seen.hits++; const mv=e.bossMove||'?'; seen.hitsByMove[mv]=(seen.hitsByMove[mv]||0)+1;}
        if(e.type==='bossKill') seen.killed=true;
        if(e.type==='hutWarn') seen.hutWarns++;
        if(e.type==='hutIgnite') seen.hutIgnites++;
        if(e.type==='bossInnerShock') seen.innerShocks++;
      }
      if(ship.hp<lastHp){ const loss=lastHp-ship.hp; const mv=(ev.find(e=>e.type==='shipHit'&&e.bossMove)||{}).bossMove||'env/untracked'; seen.hpLossByMove[mv]=(seen.hpLossByMove[mv]||0)+loss; }
      lastHp=ship.hp;
    }
    seen.duration=+t.toFixed(2); seen.hp=+ship.hp.toFixed(1); seen.bossState=boss.state;
    return seen;
  };
  const out={};
  for(const ty of ['reef','ice','village','graveyard','trench']){
    out[ty]={hug:run(ty,'hug',{seed:11}), light:run(ty,'light',{seed:11}), stand:run(ty,'stand',{seed:11,preHp:0.52})};
  }
  // 3 局死亡原因追溯：真实 BiomeBoss.update，记录最近一次预警→命中→死亡
  const traceRun=(type,shipHp=12)=>{
    const m=makeMap(); const boss=new BiomeBoss(m,mkRand(21),type,{trial:false});
    boss.spawn({x:700,y:550});
    const ship={x:850,y:550,hp:shipHp,maxHp:116,radius:20,vx:0,vy:0,playerId:0,invincible:0,wreck:false};
    const log=[]; let t=0; const dt=1/30;
    for(let i=0;i<60*30;i++){
      if(ship.hp<=0||boss.killed||boss.done) break;
      // 站桩：不躲招（模拟失误）
      const ev=[]; boss.update(dt,[ship],ev,0,{x:700,y:550}); t+=dt;
      for(const e of ev){
        if(['bossTelegraph','bossSweep','bossRage','bossInnerShock','hutWarn','hutIgnite','shipHit','bossKill'].includes(e.type)){
          log.push({t:+t.toFixed(2), type:e.type, move:e.move||e.bossMove||e.newMove||null, name:e.moveName||e.bossMoveName||null, dmg:e.damage||null, x:+(e.x||0).toFixed(0), y:+(e.y||0).toFixed(0)});
        }
      }
    }
    return {type, duration:+t.toFixed(2), dead:ship.hp<=0, hp:+ship.hp.toFixed(1), log:log.slice(-16)};
  };
  out.deathTraces=[
    traceRun('reef', 10),
    traceRun('village', 10),
    traceRun('trench', 10),
  ];
  return out;
}
"""

MECH_JS = r"""
async () => {
  const g=window.__game; const out={};
  g.seed='scan0'; g.restart(); g._worldReady=true; g._bake=null; g.startRun();
  if(g._pendingStart){ for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
  g._openingCard=true; if(g.levelup&&g.levelup.active) g.levelup.close();
  g.sound.play=()=>{}; g.sound.update=()=>{}; g.hud.update=()=>{};
  const p=g.players[0], s=p.ship, fs=g.fishSchool, m=g.mapGen.map;
  const C=await import('/js/content.js');
  const R=await import('/js/enemyRoles.js');
  let evbuf=[];
  const origEv=g.hud.onEvent.bind(g.hud);
  g.hud.onEvent=(e)=>{ if(e) evbuf.push({type:e.type, source:e.source, kind:e.kind}); return origEv(e); };
  const reset=()=>{ fs.fishes.length=0; fs.projectiles.length=0; fs.zones.length=0; g.events.length=0; g.director.time=0; s.x=m.center.x; s.y=m.center.y; s.vx=0; s.vy=0; s.hp=s.maxHp; s.invincible=0; g.camera.x=s.x-g.camera.viewW/2; g.camera.y=s.y-g.camera.viewH/2; evbuf=[]; };
  const run=(f,steps=90)=>{ const evs=[]; let maxZone=0, maxExpose=0; fs.fishes=[f]; for(let i=0;i<steps;i++){ g.director.time=0; g.events.length=0; g.update(1/30); evs.push(...evbuf); evbuf=[]; maxZone=Math.max(maxZone,fs.zones.length); maxExpose=Math.max(maxExpose, f.armorExposeT||f.siphonExposeT||f.anglerExposeT||f.poisonExposeT||f.heraldExposeT||0); if(f.dead) break; } return {evs, maxZone, maxExpose}; };
  reset(); let f=fs._makeKind(s.x+120,s.y,'armored',2); f.hp=f.maxHp=9999; f.brace=0.5; f.braceCd=99;
  let r=run(f,40);
  out.armored={exposeMax:+r.maxExpose.toFixed(2), exposeEvents:r.evs.filter(e=>e.type==='armorExpose').length, mulBrace:(()=>{f.brace=1;f.armorExposeT=0;return C.fishDamageMul(f);})(), mulExpose:(()=>{f.brace=0;f.armorExposeT=1;return C.fishDamageMul(f);})()};
  reset(); f=fs._makeKind(s.x+220,s.y,'poison',2); f.hp=f.maxHp=9999; f.poisonCd=0;
  r=run(f,70);
  out.poison={tell:r.evs.some(e=>e.type==='poisonTell'), pool:r.evs.some(e=>e.type==='poisonPool'), maxZone:r.maxZone, poison:s.poison>0, exposeMax:+r.maxExpose.toFixed(2), exposeEvent:r.evs.some(e=>e.type==='poisonExpose'), mulExpose:(()=>{f.poisonExposeT=1;return C.fishDamageMul(f);})()};
  reset(); f=fs._makeKind(s.x+120,s.y,'poison',2); f.hp=1; f.dead=true; fs.fishes=[f]; g.events.length=0; g.update(1/30);
  out.poison.deathPool=fs.zones.filter(z=>z.type==='venom').length;
  reset(); f=fs._makeKind(s.x+220,s.y,'angler',2); f.hp=f.maxHp=9999; f.lureT=0; f.summonCd=99;
  r=run(f,60);
  out.angler={exposeMax:+r.maxExpose.toFixed(2), exposeEvent:r.evs.some(e=>e.type==='anglerExpose'), ink:r.evs.filter(e=>e.type==='ink').length, mulExpose:(()=>{f.anglerExposeT=1;return C.fishDamageMul(f);})()};
  reset(); f=fs._makeKind(s.x+240,s.y,'siphon',2); f.hp=f.maxHp=9999; f.siphonCd=0;
  r=run(f,70);
  out.siphon={zone:r.evs.some(e=>e.type==='siphonZone'), exposeMax:+r.maxExpose.toFixed(2), exposeEvent:r.evs.some(e=>e.type==='siphonExpose'), mulExpose:(()=>{f.siphonExposeT=1;return C.fishDamageMul(f);})()};
  reset(); f=fs._makeKind(s.x+250,s.y,'herald',2); f.hp=f.maxHp=9999; f.empowerCd=0;
  const a1=fs._makeKind(s.x+300,s.y+10,'common',2); a1.hp=a1.maxHp=9999;
  const a2=fs._makeKind(s.x+310,s.y-20,'common',2); a2.hp=a2.maxHp=9999;
  fs.fishes=[f,a1,a2]; let exposeMax=0, exposeEv=0;
  for(let i=0;i<70;i++){ g.director.time=0; g.events.length=0; g.update(1/30); exposeMax=Math.max(exposeMax,f.heraldExposeT||0); exposeEv+=evbuf.filter(e=>e.type==='heraldExpose').length; evbuf=[]; }
  out.herald={exposeMax:+exposeMax.toFixed(2), exposeEvent:exposeEv>0, mulExpose:(()=>{f.heraldExposeT=1;return C.fishDamageMul(f);})()};
  reset(); f=fs._makeKind(g.camera.x+g.camera.viewW+300,s.y,'eel',2); f.hp=f.maxHp=9999; f.zapCd=0; run(f,20);
  const off=f.zapCharge;
  reset(); f=fs._makeKind(s.x+240,s.y,'eel',2); f.hp=f.maxHp=9999; f.zapCd=0; run(f,20);
  out.offscreen={eelOffscreen:off, eelOnscreen:+f.zapCharge.toFixed(2)};
  reset(); let minD=999;
  for(let i=0;i<40;i++){ const nf=fs._spawnAtEdge(g.camera,g.camera.viewW,g.camera.viewH,2,[s]); minD=Math.min(minD,Math.hypot(nf.x-s.x,nf.y-s.y)); }
  out.spawn={minDistEdge:+minD.toFixed(0)};
  reset(); for(let i=0;i<8;i++){ const nf=fs._makeKind(s.x+220+i*10,s.y+i*7,'eel',2); nf.hp=nf.maxHp=9999; nf.zapCd=0; fs.fishes.push(nf); } fs.update(1/30,[s],g.camera,g.camera.viewW,g.camera.viewH,g.events,{spawnRate:0,cap:0,speedMul:1,dmgMul:1,stage:2});
  const free=fs.fishes.filter(f=>f.zapCharge>0).length;
  reset(); for(let i=0;i<8;i++){ const nf=fs._makeKind(s.x+220+i*10,s.y+i*7,'eel',2); nf.hp=nf.maxHp=9999; nf.zapCd=0; fs.fishes.push(nf); } fs.update(1/30,[s],g.camera,g.camera.viewW,g.camera.viewH,g.events,{spawnRate:0,cap:0,speedMul:1,dmgMul:1,stage:2,bossBusy:true});
  const capped=fs.fishes.filter(f=>f.zapCharge>0).length;
  out.bossBusy={free, capped};
  reset(); g.openPause(); const pausedBefore=g.paused; g.closePause(true); const grace=g._resumeGrace||0;
  g.director.time=0; g.update(1/30);
  out.pause={pausedBefore, grace:+grace.toFixed(2), graceAfter:+(g._resumeGrace||0).toFixed(2)};
  out.audit={kinds:Object.keys(R.KIND_AUDIT).length, reworked:Object.entries(R.KIND_AUDIT).filter(([,v])=>v.status==='重做').map(([k])=>k), roles:Object.keys(R.ENEMY_ROLES)};
  return out;
}
"""

BOSSRUSH_JS = r"""
async () => {
  const g=window.__game; const out={};
  g.seed='sim1'; g.restart(); g._worldReady=true; g._bake=null;
  const si=g.menu.ships.findIndex(s=>s.id==='sail'); if(si>=0) g.menu.selectedShip=si;
  const mi=(g.menu.modes||[]).findIndex(m=>m.id==='boss_rush'); if(mi>=0) g.menu.selectedMode=mi;
  g.startRun(); if(g._pendingStart){ for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
  g._openingCard=true; if(g.levelup&&g.levelup.active) g.levelup.close();
  g.sound.play=()=>{}; g.sound.update=()=>{}; g.hud.update=()=>{};
  return {scene:g.scene, mode:(g.mode&&g.mode.id)||null};
}
"""



TRIAL_JS = r"""
async () => {
  const { BiomeBoss } = await import('/js/biomeBoss.js');
  const { BOSS_RUSH } = await import('/js/trials.js');
  const mkRand=(seed)=>{let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};};
  const makeMap=()=>{const cx=700,cy=550;return{width:1400,height:1100,center:{x:cx,y:cy},rocks:[],fx:{floes:[],huts:[{x:cx+260,y:cy+120,scale:1,burning:0,burnt:false},{x:cx-240,y:cy+140,scale:1,burning:0,burnt:false},{x:cx+120,y:cy-260,scale:1,burning:0,burnt:false}],wrecks:[{x:cx+230,y:cy+60,r:58,salvaged:false},{x:cx-230,y:cy-80,r:58,salvaged:false}],trench:{x:cx,y:cy,r1:320}},trench:{x:cx,y:cy,r1:320}};};
  const out={order:BOSS_RUSH.order.slice(), bosses:{}};
  for(const type of BOSS_RUSH.order){
    const m=makeMap(); const boss=new BiomeBoss(m,mkRand(11),type,{trial:true}); boss.spawn({x:700,y:550});
    const ship={x:850,y:550,hp:116,maxHp:116,radius:20,vx:0,vy:0,playerId:0,invincible:0,wreck:false};
    let t=0, hits=0, rageHp=null, killed=false, killLine='';
    for(let i=0;i<120*30;i++){
      if(boss.killed||boss.done||ship.hp<=0) break;
      const st=boss.state; let locked=true;
      if(boss._tracksAim&&boss._tracksAim()&&boss.archetype!=='glacier'){ const total=Math.max(0.01,boss.telegraphDur||1); locked=st==='strike'||boss.timer<=total*0.42; }
      if(st==='recover'){ ship.x=boss.x+35; ship.y=boss.y; }
      else if(locked){ const a=(boss.aim||0)+Math.PI*0.5; ship.x=boss.x+Math.cos(a)*410; ship.y=boss.y+Math.sin(a)*410; }
      else { ship.x=boss.x+150; ship.y=boss.y; }
      ship.vx=0; ship.vy=0; const ev=[];
      boss.update(1/30,[ship],ev,0,{x:700,y:550}); t+=1/30;
      for(const e of ev){ if(e.type==='shipHit') hits++; if(e.type==='bossRage'&&rageHp==null) rageHp=+(boss.hp/boss.maxHp).toFixed(3); if(e.type==='bossKill'){ killed=true; killLine=e.killLine||''; } }
    }
    out.bosses[type]={trial:true,killed,phase:boss.tide?2:1,rageHp,hits,duration:+t.toFixed(2),shipHp:+ship.hp.toFixed(1),killLine};
  }
  out.allKilled=Object.values(out.bosses).every(b=>b.killed&&b.phase===2);
  return out;
}
"""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(pathlib.Path(__file__).resolve().parents[1]))
    ap.add_argument("--out", default="")
    ap.add_argument("--phase", default="after", choices=["before", "after"])
    ap.add_argument("--videos", action="store_true")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    out = pathlib.Path(args.out).resolve() if args.out else root / "docs" / "review" / "p22q" / "07" / args.phase
    out.mkdir(parents=True, exist_ok=True)
    srv, base = start_server(root)
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            # 1) boss probe + death traces
            ctx = browser.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page(); page.set_default_timeout(180000)
            page.goto(base + "/tools/sim/harness.html", wait_until="load")
            page.wait_for_function("window.__sim && window.__sim.version")
            page.evaluate("window.__sim.boot()")
            probe = page.evaluate(BOSS_PROBE_JS)
            (out / "boss_probe.json").write_text(json.dumps(probe, ensure_ascii=False, indent=2), encoding="utf-8")
            if args.phase == "after":
                mech = page.evaluate(MECH_JS)
                (out / "mechanic_checks.json").write_text(json.dumps(mech, ensure_ascii=False, indent=2), encoding="utf-8")
                print("mech", json.dumps(mech, ensure_ascii=False))
            # boss_rush run via harness
            ctx.close()

            # 2) before/after 截图：reef 内圈 / village 渔屋预警
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            page = ctx.new_page(); page.set_default_timeout(120000)
            for style, seed in [("reef", "scan0"), ("village", "scan2")]:
                page.goto(f"{base}/preview.html?seed={seed}&auto=1&warp=4&still=1", wait_until="load")
                page.wait_for_function('window.__game && window.__game._worldReady && window.__game.scene==="game"', timeout=120000)
                page.wait_for_timeout(300)
                page.evaluate("""(style) => {
                  const g=window.__game, p=g.players[0], s=p.ship;
                  g.running=false; g.fade=0; g.slowmo=0; g.hitstop=0;
                  g.sound.update=()=>{}; g.sound.play=()=>{};
                  g._openingCard=true;
                  if(g.levelup && g.levelup.active) g.levelup._hardClose();
                  s.invincible=999; s.hp=s.maxHp;
                  g.director.time=139.8;
                  const c=g.mapGen.map.center;
                  s.x=c.x+45; s.y=c.y; s.vx=0; s.vy=0;
                  if(g.boss && !g.boss.active) g.boss.spawn({x:c.x,y:c.y});
                  if(g.boss){ g.boss.state='rise'; g.boss.timer=0.05; }
                  g.camera.x=s.x-g.camera.viewW/2; g.camera.y=s.y-g.camera.viewH/2;
                  for(let i=0;i<300;i++){
                    g.update(1/30);
                    if(g.boss && g.boss.state==='telegraph' && g.boss.timer < (g.boss.telegraphDur||1)*0.55) break;
                  }
                  if(style==='village'){
                    const huts=(g.mapGen.map.fx&&g.mapGen.map.fx.huts)||[];
                    const hut=huts[0];
                    if(hut){
                      s.x=hut.x-100; s.y=hut.y; s.vx=0; s.vy=0;
                      if(g.boss && g.boss._warnHut) g.boss._warnHut(hut, []);
                      else { hut.burning=4.2; hut.burnMax=4.2; hut.burnAge=0; hut.spreadDone=false; }
                    }
                    for(let i=0;i<4;i++) g.update(1/30);
                  }
                  g.hud.bossIntro=null; g.hud.hideBanner=true; g.hud.banner=null; g._cine=null; g._bossTrans=null; g.fade=0;
                  g.camera.x=s.x-g.camera.viewW/2; g.camera.y=s.y-g.camera.viewH/2;
                  g.render(); g.render();
                }""", style)
                page.wait_for_timeout(200)
                page.screenshot(path=str(out / f"{style}_{args.phase}.png"))
            ctx.close()

            # 3) 5 Boss 录像（after）
            if args.videos and args.phase == "after":
                for style, seed in [("reef", "scan0"), ("ice", "scan29"), ("village", "scan2"), ("graveyard", "scan1"), ("trench", "scan11")]:
                    ctx = browser.new_context(viewport={"width": 960, "height": 540},
                                              record_video_dir=f"/tmp/p22q07_{style}",
                                              record_video_size={"width": 960, "height": 540})
                    page = ctx.new_page(); page.set_default_timeout(120000)
                    page.goto(f"{base}/preview.html?seed={seed}&auto=1&warp=4&still=1", wait_until="load")
                    page.wait_for_function('window.__game && window.__game._worldReady && window.__game.scene==="game"', timeout=120000)
                    page.wait_for_timeout(300)
                    page.evaluate("""async () => {
                      const g=window.__game, p=g.players[0], s=p.ship;
                      g.running=false; g.fade=0; g.slowmo=0; g.hitstop=0;
                      g.sound.update=()=>{}; g.sound.play=()=>{};
                      g._openingCard=true;
                      if(g.levelup && g.levelup.active) g.levelup._hardClose();
                      s.invincible=999; s.hp=s.maxHp;
                      g.director.time=139.8;
                      const c=g.mapGen.map.center;
                      s.x=c.x+300; s.y=c.y; s.vx=0; s.vy=0;
                      if(g.boss && !g.boss.active) g.boss.spawn({x:c.x,y:c.y});
                      if(g.boss){ g.boss.state='rise'; g.boss.timer=0.15; g.boss.hp=g.boss.maxHp*0.52; }
                      const origEv=g.hud.onEvent.bind(g.hud);
                      g.hud.onEvent=(e)=>{ if(e && (e.type==='bossRise'||e.type==='banner')) return; return origEv(e); };
                      g.hud.hideBanner=true;
                      g.camera.x=s.x-g.camera.viewW/2; g.camera.y=s.y-g.camera.viewH/2;
                      const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
                      for(let i=0;i<115;i++){
                        const a=(g.boss?g.boss.aim:0)+Math.PI*0.62;
                        if(g.boss && g.boss.state!=='recover'){ s.x=g.boss.x+Math.cos(a)*320; s.y=g.boss.y+Math.sin(a)*320; }
                        else if(g.boss){ s.x=g.boss.x+45; s.y=g.boss.y; }
                        g.update(1/30); g.render();
                        if(i%2===0) await sleep(16);
                      }
                    }""")
                    ctx.close()
                    vids = list(pathlib.Path(f"/tmp/p22q07_{style}").glob("*.webm"))
                    if vids:
                        shutil.move(str(vids[0]), str(out / f"boss_{style}.webm"))
                    print("video", style)
            # 4) BossRush 实跑
            ctx = browser.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page(); page.set_default_timeout(180000)
            page.goto(base + "/tools/sim/harness.html", wait_until="load")
            page.wait_for_function("window.__sim && window.__sim.version")
            page.evaluate("window.__sim.boot()")
            rush = page.evaluate(TRIAL_JS)
            (out / "boss_rush.json").write_text(json.dumps(rush, ensure_ascii=False, indent=2), encoding="utf-8")
            print("rush allKilled", rush.get("allKilled"))
            ctx.close()
            browser.close()
    finally:
        srv.shutdown()
    print("wrote", out)


if __name__ == "__main__":
    main()
