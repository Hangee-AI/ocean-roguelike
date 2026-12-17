#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-05 五海必见奇观：全流程截图（1440x810 / 390x844：warn → active → fade）
+ 低画质档可读信号（960x540）+ 屏外边缘指向（390x844）。"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import socket
import subprocess
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]


def short_sha():
    try:
        return subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], cwd=str(ROOT), text=True).strip()
    except Exception:
        return "nosha"


SHA = short_sha()
SEEDS = {
    "reef": "p19seed0",
    "ice": "p19seed35",
    "graveyard": "p19seed4",
    "trench": "p19seed16",
    "village": "p19seed3",
}
VIEWS = [(1440, 810, "1440x810"), (390, 844, "390x844")]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, req, addr):
        pass


def start_server():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = QuietServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


HELP = """() => {
  const g=window.__game; if(!g) return false; g.running=false;
  if(g.sound){ g.sound.update=()=>{}; g.sound.play=()=>{}; }
  g.hud.intro=null; g._cine=null; if(g.menu) g.menu.showCodex=false;
  g._openingCard=true;
  for(const p of (g.players||[])){ if(p){ p.pendingLevels=0; p.ship.invincible=999; } }
  g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close();
  return true;
}"""

STAGED = """(bio) => {
  const g=window.__game, p=g.players[0], s=p.ship, sp=g.spectacle;
  const step=(n)=>{ for(let i=0;i<n;i++){ for(const q of g.players){ if(q) q.pendingLevels=0; } g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close(); g.update(1/30); } };
  const focusAt=(x,y)=>{ g.camera.x=x-g.camera.viewW/2; g.camera.y=y-g.camera.viewH/2; g.camera._clamp&&g.camera._clamp(); };
  const tp=(x,y)=>{ s.x=x; s.y=y; s.vx=0; s.vy=0; focusAt(x,y); };
  s.invincible=999;
  let guard=0;
  while(sp.state==='idle' && guard++<2000) step(1);
  // warn：把镜头带到奇观锚点旁（真实游玩由玩家驶近，这里用于稳定截图）
  tp(sp.anchor.x+86, sp.anchor.y+62);
  step(10);
  focusAt(sp.anchor.x, sp.anchor.y);
  g.render();
  const warn = {state: sp.state, t:+sp.t.toFixed(2), anchor:{x:+sp.anchor.x.toFixed(1), y:+sp.anchor.y.toFixed(1)}};
  return warn;
}"""

ACTIVE = """(bio) => {
  const g=window.__game, p=g.players[0], s=p.ship, sp=g.spectacle;
  const step=(n)=>{ for(let i=0;i<n;i++){ for(const q of g.players){ if(q) q.pendingLevels=0; } g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close(); g.update(1/30); } };
  const focusAt=(x,y)=>{ g.camera.x=x-g.camera.viewW/2; g.camera.y=y-g.camera.viewH/2; g.camera._clamp&&g.camera._clamp(); };
  const tp=(x,y)=>{ s.x=x; s.y=y; s.vx=0; s.vy=0; focusAt(x,y); };
  s.invincible=999;
  let guard=0;
  while(sp.state==='warn' && guard++<400) step(1);
  if(bio==='reef') step(26);
  else if(bio==='ice'){
    guard=0; while(sp.state==='active' && sp.iceZones.filter(z=>z.struck && z.flash>0).length<2 && guard++<120) step(1);
  } else if(bio==='graveyard'){
    guard=0; while(sp.state==='active' && !sp.lanes.some(l=>l.fired && l.flash>0) && guard++<140) step(1);
    step(6);
  } else if(bio==='trench'){
    guard=0; while(sp.state==='active' && sp.geysers.filter(z=>z.erupted && z.flash>0).length<2 && guard++<140) step(1);
    step(4);
  } else {
    step(58);
  }
  // 保持在锚点附近，避免被浪推离取景
  tp(sp.anchor.x+86, sp.anchor.y+62);
  step(1);
  focusAt(sp.anchor.x, sp.anchor.y);
  g.render();
  return {state: sp.state, t:+sp.stateT.toFixed(2), stats:JSON.parse(JSON.stringify(sp.stats))};
}"""

FADE = """(bio) => {
  const g=window.__game, p=g.players[0], s=p.ship, sp=g.spectacle;
  const step=(n)=>{ for(let i=0;i<n;i++){ for(const q of g.players){ if(q) q.pendingLevels=0; } g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close(); g.update(1/30); } };
  const focusAt=(x,y)=>{ g.camera.x=x-g.camera.viewW/2; g.camera.y=y-g.camera.viewH/2; g.camera._clamp&&g.camera._clamp(); };
  s.invincible=999;
  let guard=0;
  while(sp.state!=='fade' && guard++<400) step(1);
  step(12);
  s.x=sp.anchor.x+86; s.y=sp.anchor.y+62; s.vx=0; s.vy=0;
  focusAt(sp.anchor.x, sp.anchor.y);
  g.render();
  return {state: sp.state, t:+sp.stateT.toFixed(2), stats:JSON.parse(JSON.stringify(sp.stats))};
}"""

EDGE = """() => {
  const g=window.__game, p=g.players[0], s=p.ship, sp=g.spectacle;
  const step=(n)=>{ for(let i=0;i<n;i++){ for(const q of g.players){ if(q) q.pendingLevels=0; } g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close(); g.update(1/30); } };
  s.invincible=999;
  let guard=0;
  while(sp.state==='idle' && guard++<2000) step(1);
  guard=0; while(sp.state==='warn' && guard++<400) step(1);
  // 船远离锚点，让屏外指向出现
  const a=sp.anchor, m=g.mapGen.map;
  const ang=Math.atan2(a.y-m.center.y, a.x-m.center.x)+Math.PI/2;
  let x=Math.max(120,Math.min(m.width-120,a.x+Math.cos(ang)*820));
  let y=Math.max(120,Math.min(m.height-120,a.y+Math.sin(ang)*820));
  s.x=x; s.y=y; s.vx=0; s.vy=0;
  g.camera.x=x-g.camera.viewW/2; g.camera.y=y-g.camera.viewH/2; g.camera._clamp&&g.camera._clamp();
  step(6);
  g.render();
  const z=g.camera.zoom||1;
  const sx=(a.x-g.camera.x)*z, sy=(a.y-g.camera.y)*z;
  return {state:sp.state, offscreen: sx<-40 || sx>g.viewW+40 || sy<-40 || sy>g.viewH+40};
}"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", default=str(ROOT / "docs/handoff/P19-05/screens"))
    args = ap.parse_args()
    out = pathlib.Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    manifest = {"sha": SHA, "views": {}, "lowTier": {}, "edge": {}}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True, args=["--no-sandbox"])
        for bio, seed in SEEDS.items():
            manifest["views"][bio] = {}
            for vw, vh, tag in VIEWS:
                ctx = browser.new_context(viewport={"width": vw, "height": vh})
                page = ctx.new_page()
                errs = []
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(f"{base}/preview.html?seed={seed}&auto=1&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game.scene==='game' && window.__game.players.length>0", timeout=60_000)
                page.evaluate(HELP)
                warn = page.evaluate(STAGED, bio)
                page.screenshot(path=str(out / f"P19-05_{SHA}_{bio}_{tag}_1_warn.png"))
                active = page.evaluate(ACTIVE, bio)
                page.screenshot(path=str(out / f"P19-05_{SHA}_{bio}_{tag}_2_active.png"))
                fade = page.evaluate(FADE, bio)
                page.screenshot(path=str(out / f"P19-05_{SHA}_{bio}_{tag}_3_fade.png"))
                manifest["views"][bio][tag] = {"warn": warn, "active": active, "fade": fade, "errors": errs[:3]}
                print(bio, tag, "errors", len(errs), active.get("stats", {}).get("id"))
                ctx.close()

            # 低画质档（960x540）
            ctx = browser.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page()
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.goto(f"{base}/preview.html?seed={seed}&auto=1&tlm=off&tier=low", wait_until="load")
            page.wait_for_function("window.__game && window.__game.scene==='game' && window.__game.players.length>0", timeout=60_000)
            page.evaluate(HELP)
            page.evaluate(STAGED, bio)
            info = page.evaluate(ACTIVE, bio)
            info["low"] = page.evaluate("() => !!(window.__game.spectacle && window.__game.spectacle._low(window.__game))")
            page.screenshot(path=str(out / f"P19-05_{SHA}_{bio}_low_960x540_active.png"))
            manifest["lowTier"][bio] = {**info, "errors": errs[:3]}
            ctx.close()

            # 屏外边缘指向（390x844）
            ctx = browser.new_context(viewport={"width": 390, "height": 844})
            page = ctx.new_page()
            page.goto(f"{base}/preview.html?seed={seed}&auto=1&tlm=off", wait_until="load")
            page.wait_for_function("window.__game && window.__game.scene==='game' && window.__game.players.length>0", timeout=60_000)
            page.evaluate(HELP)
            edge = page.evaluate(EDGE)
            page.screenshot(path=str(out / f"P19-05_{SHA}_{bio}_390x844_edge.png"))
            manifest["edge"][bio] = edge
            ctx.close()
        browser.close()
    srv.shutdown()
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    manifest["ts"] = stamp
    (ROOT / "docs/handoff/P19-05/evidence").mkdir(parents=True, exist_ok=True)
    (ROOT / "docs/handoff/P19-05/evidence/screens-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("screens done", len(list(out.glob("*.png"))))


if __name__ == "__main__":
    main()
