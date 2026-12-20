#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q06 海图返修证据采集（浏览器实跑，真实 js/mapbiome.js）。

产出 docs/review/p22q/06/after/：
  - map_{lagoon,strait,isles,abyss,vortex}.png  五图实跑截图
  - worldmap.png                                海图选择页（规则/解锁/首次奖励）
  - moment_{style}.png                          五图 1:30 时刻触发画面
  - reef_after_harvest.webm                     珊瑚采下 → 缺口洋流加力 + 鱼触珊瑚孢子
  - graveyard_after_salvage.webm                残骸慢速拖网 → 第一网 + 浮货
  - mechanic_checks.json                        受控机制断言
"""
from __future__ import annotations

import functools
import http.server
import json
import os
import pathlib
import shutil
import socket
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "review" / "p22q" / "06" / "after"
SEEDS = {"lagoon": "scan0", "strait": "scan29", "isles": "scan2", "abyss": "scan1", "vortex": "scan11"}
MOMENT_AT = {"lagoon": 88, "strait": 90, "isles": 92, "abyss": 90, "vortex": 94}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader"]
    try:
        return pw.chromium.launch(channel="chrome", headless=True, args=args)
    except Exception:
        return pw.chromium.launch(headless=True, args=args)


def wait_game(page, base, seed, extra=""):
    page.goto(f"{base}/preview.html?seed={seed}&auto=1{extra}", wait_until="load")
    page.wait_for_function('window.__game && window.__game._worldReady && window.__game.scene==="game"', timeout=120000)
    page.wait_for_timeout(500)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    checks = {}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            # 1) 五图截图 + 1:30 时刻
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            page = ctx.new_page()
            page.set_default_timeout(120000)
            page.goto(f"{base}/preview.html?seed=scan0", wait_until="load")
            page.wait_for_function("window.__game && window.__game.menu", timeout=120000)
            page.evaluate("""() => {
              const g=window.__game; g.running=false; g._toMenu();
              g.menu._closeModals && g.menu._closeModals();
              g.menu.showShipyard=false; g.menu.showCodex=false;
              g.enterWorld();
              if (g.world && g.world.storyCard) g.world._closeStory(true);
              if (g.world) { g.world.time=0.5; g.world.selectRecommended && g.world.selectRecommended(); }
              g.render(); g.render();
            }""")
            page.wait_for_timeout(300)
            page.screenshot(path=str(OUT / "worldmap.png"))
            for style, seed in SEEDS.items():
                wait_game(page, base, seed, "&warp=6&spot=auto")
                page.wait_for_timeout(600)
                page.screenshot(path=str(OUT / f"map_{style}.png"))
                # 1:30 moment
                page.evaluate("""(at) => {
                  const g=window.__game, p=g.players[0];
                  g.running=false; g.fade=0; g.slowmo=0; g.hitstop=0;
                  g.sound.update=()=>{}; g.sound.play=()=>{};
                  p.ship.invincible=999; p.ship.hp=p.ship.maxHp;
                  g.director.time=Math.max(0, at-0.2);
                  for(let i=0;i<14;i++) g.update(1/30);
                  g.camera.x=p.ship.x-g.camera.viewW/2; g.camera.y=p.ship.y-g.camera.viewH/2;
                  g.render(); g.render();
                }""", MOMENT_AT[style])
                page.wait_for_timeout(250)
                page.screenshot(path=str(OUT / f"moment_{style}.png"))
            ctx.close()

            # 2) 受控机制断言
            ctx = browser.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page()
            page.set_default_timeout(120000)
            page.goto(f"{base}/tools/sim/harness.html", wait_until="load")
            page.wait_for_function("window.__sim && window.__sim.version")
            page.evaluate("window.__sim.boot()")
            checks = page.evaluate(r"""async () => {
              const g=window.__game; const out={};
              const start=async(seed)=>{
                g.seed=seed; g.restart(); g._worldReady=true; g._bake=null; g.startRun();
                if(g._pendingStart){ for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
                g._openingCard=true; if(g.levelup&&g.levelup.active) g.levelup.close();
                g.sound.play=()=>{}; g.sound.update=()=>{}; g.hud.update=()=>{};
                const p=g.players[0], s=p.ship; s.invincible=999; s.hp=s.maxHp; s.vx=0; s.vy=0;
                g.fishSchool.fishes.length=0; g.fishSchool.projectiles.length=0; g.director.time=0;
                return {p,s};
              };
              // reef: 采珊瑚 → 缺口洋流加力；炮弹穿珊瑚；鱼触珊瑚触发孢子
              {
                const {p,s}=await start('scan0'); const m=g.mapGen.map, fx=m.fx, st=g._biome;
                const sp=m.spawns[0];
                const garden=(fx.gardens||[]).slice().sort((a,b)=>Math.hypot(a.x-sp.x,a.y-sp.y)-Math.hypot(b.x-sp.x,b.y-sp.y))[0];
                s.x=garden.x; s.y=garden.y; s.vx=0; s.vy=0;
                let doneT=null;
                for(let i=0;i<120;i++){ g.fishSchool.fishes.length=0; g.events.length=0; s.x=garden.x; s.y=garden.y; s.vx=0; s.vy=0; g.update(1/30); if(st.reefObj&&st.reefObj.done){doneT=+g.director.time.toFixed(2);break;} }
                const harvested=!!st.reefHarvested;
                const gap=m.gapAngle, d=m.midR*1.12;
                s.x=m.center.x+Math.cos(gap)*d; s.y=m.center.y+Math.sin(gap)*d; s.vx=0; s.vy=0;
                for(let i=0;i<10;i++){ g.fishSchool.fishes.length=0; g.update(1/30); }
                const gapSpeed=+Math.hypot(s.vx,s.vy).toFixed(1);
                const coral=m.landmarks.find(L=>L.type==='coral');
                const before=st.spores.length;
                p.cannon.bullets.push({x:coral.x-20,y:coral.y,vx:400,vy:0,r:6,life:0.2,dmg:1});
                for(let i=0;i<6;i++){ g.fishSchool.fishes.length=0; g.update(1/30); }
                const sporeFromBullet=st.spores.length-before;
                const fish=g.fishSchool._makeKind(coral.x+20,coral.y,'common',1); fish.hp=999;
                let sporeFromFish=0;
                for(let i=0;i<30;i++){ g.fishSchool.fishes=[fish]; g.update(1/30); if(st.spores.length>before) sporeFromFish=1; }
                // shallow slow: place ship in shallow center and compare damping
                const sh=fx.shallows[0]; s.x=sh.x; s.y=sh.y; s.vx=100; s.vy=0; s.invincible=999;
                g.fishSchool.fishes.length=0; g.events.length=0; g.update(1/30);
                out.reef={doneT,harvested,gapSpeed,sporeFromBullet,sporeFromFish,shallows:fx.shallows.length,shallowVx:+s.vx.toFixed(1)};
              }
              // graveyard: 慢速拖网可完成；全速重置；浮货存在
              {
                const {p,s}=await start('scan1'); const m=g.mapGen.map, fx=m.fx, st=g._biome;
                const w=fx.wrecks[0]; const G=(await import('/js/biomegold.js')).GRAVEYARD_GOLD.salvage;
                s.x=w.x-90; s.y=w.y; s.vx=40; s.vy=0;
                let doneT=null, maxHold=0;
                for(let i=0;i<120;i++){ g.fishSchool.fishes.length=0; g.events.length=0; s.x=w.x-90; s.y=w.y; s.vx=40; s.vy=0; g.update(1/30); maxHold=Math.max(maxHold,w.salvageT||0); if(st.graveObj&&st.graveObj.done){doneT=+g.director.time.toFixed(2);break;} }
                const salvaged=w.salvaged||0;
                s.x=w.x-90; s.y=w.y; s.vx=G.moveMax+40; s.vy=0; g.update(1/30);
                out.grave={doneT,salvaged,maxHold:+maxHold.toFixed(2),moveMax:G.moveMax,holdAtFull:+(w.salvageT||0).toFixed(2),drift:(st.graveDrift||[]).length};
              }
              // trench: 落石碰撞半径 == 绘制半径；洋流碰撞半宽 == 绘制边界
              {
                const TG=(await import('/js/biomegold.js')).TRENCH_GOLD;
                const src=await (await fetch('/js/mapbiome.js')).text();
                const gsrc=await (await fetch('/js/game.js')).text();
                const ssrc=await (await fetch('/js/sea.js')).text();
                out.visibility={
                  fallRadius: TG.fall.radius,
                  fallUsesRadius: /if \(d > F\.radius\) continue;/.test(src) && /const rr = TRENCH_GOLD\.fall\.radius/.test(src),
                  currentEdgeHalfWidth: /i \* L\.width \* 0\.5/.test(gsrc),
                  currentCollisionHalfWidth: /const w = L\.width \* CONFIG\.sea\.current\.widthScale/.test(ssrc),
                  trenchPullRing: /ctx\.arc\(x, y, r1, 0, TWO_PI\)/.test(src),
                };
              }
              return out;
            }""")
            ctx.close()

            # 3) 录屏：reef after / graveyard after
            def record(name, seed, setup_js, frames=100):
                ctx = browser.new_context(viewport={"width": 1280, "height": 720},
                                          record_video_dir=f"/tmp/p22q06_{name}",
                                          record_video_size={"width": 1280, "height": 720})
                page = ctx.new_page()
                page.set_default_timeout(120000)
                page.goto(f"{base}/preview.html?seed={seed}&auto=1&warp=3&still=1", wait_until="load")
                page.wait_for_function('window.__game && window.__game._worldReady && window.__game.scene==="game"', timeout=120000)
                page.wait_for_timeout(300)
                res = page.evaluate("""async ({setup, frames}) => {
                  const g=window.__game; g.running=false; g.fade=0; g.slowmo=0; g.hitstop=0;
                  g.sound.update=()=>{}; g.sound.play=()=>{};
                  const info=(new Function('g', setup))(g);
                  const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
                  for(let i=0;i<frames;i++){
                    g.update(1/30);
                    if(info.tick) info.tick(g,i);
                    g.render();
                    if(i%2===0) await sleep(16);
                  }
                  return {t:+g.director.time.toFixed(2), hp:+g.players[0].ship.hp.toFixed(1)};
                }""", {"setup": setup_js, "frames": frames})
                ctx.close()
                vids = list(pathlib.Path(f"/tmp/p22q06_{name}").glob("*.webm"))
                if vids:
                    shutil.move(str(vids[0]), str(OUT / f"{name}.webm"))
                print(name, res)

            reef_setup = r"""
const p=g.players[0], s=p.ship, m=g.mapGen.map, fx=m.fx, st=g._biome;
const sp=m.spawns[0];
const garden=(fx.gardens||[]).slice().sort((a,b)=>Math.hypot(a.x-sp.x,a.y-sp.y)-Math.hypot(b.x-sp.x,b.y-sp.y))[0];
const coral=(m.landmarks||[]).find(L=>L.type==='coral'&&Math.hypot(L.x-garden.x,L.y-garden.y)<garden.r+40)||{x:garden.x,y:garden.y};
s.x=garden.x; s.y=garden.y; s.vx=0; s.vy=0; s.hp=s.maxHp; s.invincible=999;
g.camera.x=s.x-g.camera.viewW/2; g.camera.y=s.y-g.camera.viewH/2;
g.fishSchool.fishes.length=0;
let spawned=false;
return {tick:(g,i)=>{
  if(i<45){ s.x=garden.x; s.y=garden.y; s.vx=0; s.vy=0; }
  else if(i===50){ const fish=g.fishSchool._makeKind(coral.x+18,coral.y,'common',1); fish.hp=999; g.fishSchool.fishes=[fish]; }
  else if(i===75){ const gap=m.gapAngle; const d=m.midR*1.12; s.x=m.center.x+Math.cos(gap)*d; s.y=m.center.y+Math.sin(gap)*d; s.vx=0; s.vy=0; g.fishSchool.fishes.length=0; }
  if(i>=75){ const gap=m.gapAngle; const d=m.midR*1.12; g.camera.x=s.x-g.camera.viewW/2; g.camera.y=s.y-g.camera.viewH/2; }
  else { g.camera.x=s.x-g.camera.viewW/2; g.camera.y=s.y-g.camera.viewH/2; }
}};
"""
            grave_setup = r"""
const p=g.players[0], s=p.ship, m=g.mapGen.map, fx=m.fx, st=g._biome;
const wrecks=(fx.wrecks||[]).slice().sort((a,b)=>Math.hypot(a.x-s.x,a.y-s.y)-Math.hypot(b.x-s.x,b.y-s.y));
const w=wrecks[0]||{x:s.x+100,y:s.y,r:58};
s.x=w.x-100; s.y=w.y; s.vx=40; s.vy=0; s.hp=s.maxHp; s.invincible=999;
g.fishSchool.fishes.length=0;
return {tick:(g,i)=>{
  if((w.salvageCd||0)<=0){ s.x=w.x-100; s.y=w.y; s.vx=40; s.vy=0; }
  g.camera.x=s.x-g.camera.viewW/2; g.camera.y=s.y-g.camera.viewH/2;
}};
"""
            if os.environ.get("SKIP_VIDEOS") != "1":
                record("reef_after_harvest", "scan0", reef_setup, 110)
                record("graveyard_after_salvage", "scan1", grave_setup, 100)
            browser.close()
    finally:
        srv.shutdown()
    (OUT / "mechanic_checks.json").write_text(json.dumps(checks, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(checks, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
