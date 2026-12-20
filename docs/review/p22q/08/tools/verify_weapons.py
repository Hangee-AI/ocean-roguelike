#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q08 最弱 3 把武器返修定向验证（同脚本可跑 base 与分支）。"""
import functools, http.server, json, pathlib, socket, sys, threading

ROOT = pathlib.Path(sys.argv[1]).resolve()
OUT = sys.argv[2] if len(sys.argv) > 2 else ""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class QS(http.server.ThreadingHTTPServer):
    def handle_error(self, *a): pass

def start_server():
    for _ in range(30):
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
        h = functools.partial(Quiet, directory=str(ROOT))
        srv = QS(("127.0.0.1", port), h)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv, f"http://127.0.0.1:{port}"
    raise RuntimeError("no port")

def launch(pw):
    for p in ("/usr/bin/google-chrome", "/usr/local/bin/chromium", "/usr/local/bin/google-chrome", "/opt/google/chrome/chrome"):
        try: return pw.chromium.launch(executable_path=p, headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        except Exception: pass
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])

def main():
    srv, base = start_server()
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b = launch(pw)
        ctx = b.new_context(viewport={"width": 960, "height": 540})
        page = ctx.new_page(); page.set_default_timeout(120000)
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
        res = page.evaluate("""async () => {
          const g = window.__game; g.running = false;
          const CFG = (await import('/js/config.js')).CONFIG;
          const W = CFG.weapons;
          g.menu.showCodex = false;
          g.menu.selectedMode = Math.max(0, g.menu.modes.findIndex(m => m.id === 'solo'));
          g.menu.selectedShip = 0;
          g.startRun();
          if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
          g._openingCard = true;
          const p = g.players[0];
          if (g.levelup && g.levelup.active) g.levelup.close();
          p.pendingLevels = 0;
          const map = g.mapGen.map;
          p.ship.x = 400; p.ship.y = 400; p.ship.angle = 0; p.ship.vx = 0; p.ship.vy = 0;
          p.ship.invincible = 999;
          const mk = (x,y,kind='common',hp=9999) => { const f = g.fishSchool._makeKind(x,y,kind,0); f.x=x; f.y=y; f.hp=hp; f.maxHp=hp; f.speedK=0; f.wander=0; return f; };

          // 1) 鲸油喷筒：直接驱动武器，不依赖整局循环
          const whaleoil = () => {
            const fishes = []; const ev = [];
            p.ship.x = 300; p.ship.y = 300; p.ship.angle = 0;
            p.whaleoil.setLevel(2); p.whaleoil.evolved = false; p.whaleoil.variant='base'; p.whaleoil.timer = 0.01; p.whaleoil.shotCount = 0;
            const f = mk(360, 300); fishes.push(f);
            p.whaleoil.update(1/30, fishes, ev);
            const burn1 = (f.burnT || 0) > 0;
            p.whaleoil.timer = 0.01;
            p.whaleoil.update(1/30, fishes, ev);
            const burn2 = (f.burnT || 0) > 0;
            const ev2 = ev.map(e => e.type);
            // Lv1 两喷都不回火
            const f1 = mk(360, 300); const fishes1 = [f1]; const ev1 = [];
            p.whaleoil.setLevel(1); p.whaleoil.evolved = false; p.whaleoil.timer = 0.01; p.whaleoil.shotCount = 0;
            p.whaleoil.update(1/30, fishes1, ev1); p.whaleoil.timer = 0.01; p.whaleoil.update(1/30, fishes1, ev1);
            const burnLv1 = (f1.burnT || 0) > 0;
            // 进化：第一喷就回火
            const fE = mk(360, 300); const fishesE = [fE]; const evE = [];
            p.whaleoil.setLevel(2); p.whaleoil.evolved = true; p.whaleoil.timer = 0.01; p.whaleoil.shotCount = 0;
            p.whaleoil.update(1/30, fishesE, evE);
            return { burnAfterFirst: burn1, burnAfterSecond: burn2, burnLv1: burnLv1, burnEvolvedFirst: (fE.burnT||0) > 0, igniteEvents: ev2.filter(t=>t==='oilIgnite').length };
          };

          // 2) 缚潮索：直接驱动
          const tether = () => {
            const fishes = []; const ev = [];
            p.ship.x = 300; p.ship.y = 300; p.ship.angle = 0;
            p.tether.setLevel(1); p.tether.evolved = false; p.tether.links.length = 0; p.tether.timer = 0.01;
            const f = mk(520, 300, 'armored'); fishes.push(f);
            p.tether.update(1/30, fishes, ev);
            const linked = p.tether.links.length > 0;
            for (let i=0;i<10;i++) p.tether.lateUpdate(1/30, fishes, ev);
            const ang = Math.atan2(f.y - p.ship.y, f.x - p.ship.x);
            let diff = ang - p.ship.angle; while (diff > Math.PI) diff -= Math.PI*2; while (diff < -Math.PI) diff += Math.PI*2;
            return { linked, angleDiff: +Math.abs(diff).toFixed(3), tetherT: +(f.tetherT||0).toFixed(2), tetherAmp: +(f.tetherAmp||0).toFixed(2) };
          };

          // 3) 拖网：直接驱动
          const trawl = () => {
            const fishes = []; const ev = [];
            p.ship.x = 400; p.ship.y = 400; p.ship.angle = 0; p.ship.vx = 0; p.ship.vy = 0; p.ship.speedNorm = 0.5;
            p.trawl.setLevel(2); p.trawl.evolved = false; p.trawl.tick = 0.0;
            for (let i=0;i<5;i++) fishes.push(mk(380 - i*8, 400 + (i-2)*6));
            const hp0 = fishes.reduce((a,f)=>a+f.hp,0);
            for (let i=0;i<3;i++) { p.trawl.tick = 0; p.trawl.update(1/30, fishes, ev); }
            const evs = ev.map(e => e.type);
            const hp1 = fishes.reduce((a,f)=>a+f.hp,0);
            return { sweepEvents: evs.filter(t=>t==='netSweep').length, damage: hp0 - hp1, sweepT: +(p.trawl.sweepT||0).toFixed(2), hasSweepFx: !!p.trawl.sweepFx };
          };

          return { whaleoil: whaleoil(), tether: tether(), trawl: trawl(), errs: window.__errs || [] };
        }""")
        print(json.dumps(res, ensure_ascii=False, indent=2))
        if OUT:
            pathlib.Path(OUT).parent.mkdir(parents=True, exist_ok=True)
            pathlib.Path(OUT).write_text(json.dumps({"root": str(ROOT), "result": res, "pageErrs": errs}, ensure_ascii=False, indent=2), encoding="utf-8")
        ctx.close(); b.close()
    srv.shutdown()

if __name__ == "__main__":
    main()
