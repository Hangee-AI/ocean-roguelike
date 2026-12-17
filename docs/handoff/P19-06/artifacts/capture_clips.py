#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-06 六种异象 5-10 秒实机片段（预览页真实 update/render 逐帧录制 → ffmpeg）。"""
from __future__ import annotations
import functools, http.server, json, pathlib, shutil, socket, subprocess, threading, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
def short_sha():
    try:
        return subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], cwd=str(ROOT), text=True).strip()
    except Exception:
        return "nosha"
SHA = short_sha()
CLIPS = ROOT / "docs/handoff/P19-06/clips"
TMP = pathlib.Path("/tmp/p19_06_clips")
SEEDS = {
    "reverseTide": "scan10",
    "thunderstorm": "scan2",
    "bloodMoon": "scan4",
    "fishRun": "scan5",
    "driftFog": "scan0",
    "goldTide": "scan1",
}
DUR = {
    "reverseTide": 7,
    "thunderstorm": 8,
    "bloodMoon": 8,
    "fishRun": 8,
    "driftFog": 7,
    "goldTide": 8,
}

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, req, addr): pass

def start_server():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    srv = QuietServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"

SETUP = """({aid}) => {
  const g=window.__game, rt=g.runEvents&&g.runEvents.anomaly, p=g.players[0], s=p.ship, m=g.mapGen.map;
  if(g.sound){ g.sound.update=()=>{}; g.sound.play=()=>{}; }
  g.hud.intro=null; g._cine=null; g._openingCard=true;
  p.pendingLevels=0; g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close();
  s.invincible=999;
  const step=(n)=>{ for(let i=0;i<n;i++){ p.pendingLevels=0; g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close(); g.update(1/30); } };
  const tp=(x,y)=>{ s.x=x; s.y=y; s.vx=0; s.vy=0; g.camera.x=x-g.camera.viewW/2; g.camera.y=y-g.camera.viewH/2; g.camera._clamp&&g.camera._clamp(); };
  if(aid==='reverseTide'){
    tp(m.center.x-140, m.center.y);
    step(20);
  } else if(aid==='thunderstorm'){
    tp(m.center.x, m.center.y);
    rt.zones.length=0; rt.nextAt=0.8;
    step(15);
  } else if(aid==='bloodMoon'){
    tp(m.center.x, m.center.y);
    step(25);
    // 在舷侧摆一条真实精英鱼（正常兵种工厂生成），让视频能看到血月精英光环与必掉补给
    const a=(s.angle||0)+Math.PI/2;
    const f=g.fishSchool._makeKind(s.x+Math.cos(a)*150, s.y+Math.sin(a)*150, 'elite', 3);
    f.hp=55; f.maxHp=112;
    g.fishSchool.fishes.push(f);
  } else if(aid==='fishRun'){
    step(20);
    rt.nextAt=0;
    step(2);
    if(rt.centroid && rt.centroid.n){
      const c=rt.centroid;
      tp(c.x-90, c.y+60);
    }
    step(5);
  } else if(aid==='driftFog'){
    const c=m.chest || m.center;
    tp(c.x-130, c.y+60);
    step(20);
  } else if(aid==='goldTide'){
    step(20);
    rt.nextFishAt=0; rt.nextChestAt=0; step(2);
    let c=rt.goldChests[0];
    if(!c && g.runEvents && rt.goldChests.length===0){ rt.nextChestAt=0; step(2); c=rt.goldChests[0]; }
    if(c){
      tp(c.x-250, c.y+30);
      const dx=c.x-s.x, dy=c.y-s.y, d=Math.hypot(dx,dy)||1;
      g.input.channels[0]={active:true,dx:dx/d,dy:dy/d,mag:1,id:0,touchId:null};
    }
    step(6);
  }
  // 让镜头/水面稳定一帧
  g.update(1/30); g.render();
  return {id:rt&&rt.id, t:+g.director.time.toFixed(2), goldChests:rt&&rt.goldChests?rt.goldChests.length:0};
}"""

UPDATE_STEP = """() => {
  const g=window.__game; const p=g.players[0];
  if(g.levelup&&g.levelup.active) g.levelup.close();
  p.pendingLevels=0; g._pendingLevels=0; p.ship.invincible=999;
  if(g.input && g.input.channels && g.input.channels[0] && g.input.channels[0].active){
    // 保持朝向当前目标移动（金潮开箱片段）
    const ch=g.input.channels[0];
    if(!window.__clipDir) window.__clipDir={dx:ch.dx,dy:ch.dy};
    g.input.channels[0]={active:true,dx:window.__clipDir.dx,dy:window.__clipDir.dy,mag:1,id:0,touchId:null};
  }
  g.update(1/30);
  return true;
}"""

def main():
    CLIPS.mkdir(parents=True, exist_ok=True)
    if TMP.exists(): shutil.rmtree(TMP)
    TMP.mkdir(parents=True)
    srv, base = start_server()
    manifest = {"sha": SHA, "fps": 15, "viewport": "960x540", "clips": {}}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True, args=["--no-sandbox"])
        for aid, seed in SEEDS.items():
            d = TMP / aid
            d.mkdir(parents=True, exist_ok=True)
            ctx = browser.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page()
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            q = f"{base}/preview.html?seed={seed}&auto=1&tlm=off"
            if aid == "bloodMoon":
                q += "&weapons=broadside"
            page.goto(q, wait_until="load")
            page.wait_for_function("window.__game && window.__game.scene==='game' && window.__game.players && window.__game.players.length>0", timeout=60000)
            page.evaluate("()=>{window.__game.running=false;}")
            setup = page.evaluate(SETUP, {"aid": aid})
            if setup.get("id") != aid:
                raise RuntimeError(f"clip setup anomaly mismatch {aid}: {setup}")
            sec = DUR[aid]
            fps = 15
            frames = sec * fps
            for i in range(frames):
                page.evaluate(UPDATE_STEP)
                page.evaluate(UPDATE_STEP)
                page.evaluate("()=>{ window.__game.render(); }")
                page.screenshot(path=str(d / f"f_{i:04d}.jpg"), type="jpeg", quality=82)
            out = CLIPS / f"P19-06_{SHA}_{aid}_960x540_{sec}s.mp4"
            subprocess.run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-framerate", str(fps), "-i", str(d / "f_%04d.jpg"),
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "25",
                "-movflags", "+faststart", str(out)
            ], check=True)
            manifest["clips"][aid] = {
                "file": out.name, "duration": sec, "fps": fps, "seed": seed,
                "setup": setup, "errors": errs[:3],
            }
            print(aid, out.name, f"{out.stat().st_size/1024:.0f}KB", "errors", len(errs))
            ctx.close()
        browser.close()
    srv.shutdown()
    (ROOT / "docs/handoff/P19-06/evidence/clips-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("clips done")

if __name__ == "__main__":
    main()
