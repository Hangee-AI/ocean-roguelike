#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-05 奇观 × P19-06 六异象同局共存探针（只在合并了 deliver/P19-06 的树上跑）。

验证：
  · 五海图同局同时存在 anomaly（P19-06）与 spectacle（P19-05），两者都推进且无报错
  · 奇观 active 时异象 HUD 仍在、奇观信号仍在（截图 coexist_*）
  · noRunEvents（BossRush 独立试炼）下两边都不触发、不残留
"""
from __future__ import annotations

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


def main():
    out_dir = ROOT / "docs/handoff/P19-05/evidence/coexist"
    out_dir.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    report = {"ts": time.strftime("%Y-%m-%d %H:%M:%S"), "sha": SHA, "maps": {}, "checks": {}, "failures": []}
    failures = []

    def check(name, ok, detail=None):
        report["checks"][name] = {"ok": bool(ok), "detail": detail}
        if not ok:
            failures.append(name)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True, args=["--no-sandbox"])
        for bio, seed in SEEDS.items():
            for vw, vh, tag in [(1440, 810, "1440x810"), (390, 844, "390x844")]:
                ctx = browser.new_context(viewport={"width": vw, "height": vh})
                page = ctx.new_page()
                errs = []
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(f"{base}/preview.html?seed={seed}&auto=1&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game.scene==='game' && window.__game.players.length>0", timeout=60_000)
                page.evaluate(HELP)
                res = page.evaluate("""() => {
                  const g=window.__game, p=g.players[0], s=p.ship, sp=g.spectacle, an=g.runEvents&&g.runEvents.anomaly;
                  const step=(n)=>{ for(let i=0;i<n;i++){ for(const q of g.players){ if(q) q.pendingLevels=0; } g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close(); g.update(1/30); } };
                  let guard=0;
                  while(sp.state==='idle' && guard++<2000) step(1);
                  guard=0;
                  while(sp.state==='warn' && guard++<400) step(1);
                  s.invincible=999;
                  step(24);
                  const a=sp.anchor;
                  s.x=a.x+86; s.y=a.y+62; s.vx=0; s.vy=0;
                  g.camera.x=s.x-g.camera.viewW/2; g.camera.y=s.y-g.camera.viewH/2; g.camera._clamp&&g.camera._clamp();
                  g.render();
                  return {
                    biome: g.mapGen.map.biome,
                    spectacle: {id: sp.def.id, state: sp.state, fired: sp.stats.fired, activated: sp.stats.activated},
                    anomaly: an ? {id: an.id, t:+an.stats.t.toFixed(2), hudId: g.hud.anomaly && g.hud.anomaly.id} : null,
                    errs: (window.__errs||[]).slice(0,3),
                  };
                }""")
                page.screenshot(path=str(out_dir / f"coexist_{SHA}_{bio}_{tag}.png"))
                if tag == "1440x810":
                    report["maps"][bio] = res
                ok = (res.get("spectacle", {}).get("state") == "active"
                      and res.get("spectacle", {}).get("fired") == 1
                      and res.get("spectacle", {}).get("activated") == 1
                      and bool(res.get("anomaly"))
                      and res["anomaly"].get("t", 0) > 0
                      and res.get("errs") == [] and not errs)
                check(f"coexist:{bio}:{tag}", ok, {"res": res, "pageErrors": errs[:3]})
                ctx.close()

        # noRunEvents（BossRush 独立试炼）：两边都不触发
        ctx = browser.new_context(viewport={"width": 960, "height": 540})
        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(f"{base}/preview.html?seed=p19seed0&auto=1&tlm=off", wait_until="load")
        page.wait_for_function("window.__game && window.__game.scene==='game' && window.__game.players.length>0", timeout=60_000)
        page.evaluate(HELP)
        res = page.evaluate("""() => {
          const g=window.__game, p=g.players[0], sp=g.spectacle;
          g.mode.noRunEvents = true;
          // 模拟独立试炼开局即 noRunEvents：清掉开局 0.05s 已生成的异象引用，观察后续是否重新创建
          if (g.runEvents) g.runEvents.anomaly = null;
          if (g.hud) g.hud.anomaly = null;
          if (g.__anomalyRuntime) g.__anomalyRuntime = null;
          const step=(n)=>{ for(let i=0;i<n;i++){ for(const q of g.players){ if(q) q.pendingLevels=0; } g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close(); g.update(1/30); } };
          step(1500);
          return {
            t:+g.director.time.toFixed(1),
            anomaly: !!(g.runEvents && g.runEvents.anomaly),
            spectacleFired: sp ? sp.stats.fired : null,
            spectacleState: sp ? sp.state : null,
            errs: (window.__errs||[]).slice(0,3),
          };
        }""")
        ok = res.get("t", 0) > 40.5 and not res.get("anomaly") and res.get("spectacleFired") == 0 and not errs
        check("coexist:noRunEvents:bothOff", ok, {"res": res, "pageErrors": errs[:3]})
        ctx.close()
        browser.close()
    srv.shutdown()
    report["failures"] = failures
    report["pass"] = len(report["checks"]) - len(failures)
    report["fail"] = len(failures)
    (out_dir / "coexist-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"pass": report["pass"], "fail": report["fail"], "failures": failures}, ensure_ascii=False))
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
