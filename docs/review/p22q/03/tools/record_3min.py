#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q02 3 分钟连续实录（实时 rAF，自动走位/自动选卡，仅作驾驶输入，不摆拍不改数值）。

输出：
  docs/review/p22q/02/recording_3min.mp4
  docs/review/p22q/02/recording_3min.json
  docs/review/p22q/02/scenes/rec_3min_*.png
"""
from __future__ import annotations

import functools, http.server, json, pathlib, socket, subprocess, threading, time, shutil, tempfile
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = ROOT / "docs" / "review" / "p22q" / "03"
SCENES = OUT / "scenes"
CHROME = "/opt/google/chrome/chrome"
DURATION = 180


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


class QuietSrv(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address): pass


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    srv = QuietSrv(("127.0.0.1", port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


INIT = r"""
(() => {
  window.__fp = [];
  let last = 0;
  const loop = (t) => {
    if (last) window.__fp.push(Math.max(0, t - last));
    last = t;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
})();
"""

SETUP = r"""() => {
  const g = window.__game;
  g.running = true;
  if (g.scene !== 'menu') g._toMenu();
  g.menu._closeModals && g.menu._closeModals();
  g.menu.showCodex = false;
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  g.running = true;
  g.settings.set('quality', 'mid');
  g._seaFallback = true;
  if (g._applyPresentationSettings) { try { g._applyPresentationSettings(); } catch (e) {} }
  window.__log = { upgrades: [], evolves: [], bosses: [], finished: null, damageToPlayer: 0 };
  const origPick = g._pickChoice.bind(g);
  g._pickChoice = (i) => { try { const c = g.levelup && g.levelup.choices ? g.levelup.choices[i] : null; window.__log.upgrades.push({ t: +(g.director ? g.director.time : 0).toFixed(1), id: c ? (c.id || c.kind) : String(i) }); } catch (e) {} return origPick(i); };
  const origEvo = g._evolve.bind(g);
  g._evolve = (p, kind, variant) => { window.__log.evolves.push({ t: +(g.director ? g.director.time : 0).toFixed(1), kind, variant }); return origEvo(p, kind, variant); };
  g.running = false;
  window.__frameMs = [];
  if (window.__drive) clearInterval(window.__drive);
  let lastWall = performance.now();
  window.__drive = setInterval(() => {
    try {
      if (g.scene === 'game' && !g.finished) {
        const now = performance.now();
        const dt = Math.max(1 / 60, Math.min(0.05, (now - lastWall) / 1000));
        lastWall = now;
        const t0 = performance.now();
        g.update(dt);
        g.render();
        const ms = performance.now() - t0;
        if (window.__frameMs.length < 6000) window.__frameMs.push(+ms.toFixed(2));
      }
    } catch (e) { window.__log.driveErr = String(e && e.stack || e); clearInterval(window.__drive); }
  }, 33);
  return { scene: g.scene, running: g.running, biome: g.mapGen.map.biome };
}"""

ORDER = {
    "broadside": 0, "lightning": 1, "harpoon": 2, "anchor": 3, "sail": 4,
    "compass": 5, "ram": 6, "keel": 7, "loader": 8, "tide": 9, "school": 10,
    "whirlpool": 11, "frost": 12, "thunderhead": 13, "mine": 14, "whale": 15,
    "seagull": 16, "dolphin": 17, "tentacle": 18, "draught": 19, "repair": 20,
}

TICK = r"""(order) => {
  const g = window.__game;
  if (!g || g.scene !== 'game' || g.finished) return { finished: !!g.finished, scene: g.scene };
  const p = g.players && g.players[0];
  if (g.levelup && g.levelup.active) {
    const chs = g.levelup.choices || [];
    let best = -1, br = 1e9;
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i];
      if (!c || c.picked) continue;
      if (g.levelup.pickedSet && g.levelup.pickedSet.has(i)) continue;
      if (g._choiceLegal && p && !g._choiceLegal(p, c)) continue;
      const id = c.id || c.kind || '';
      let r = c.evolve ? -10 : (order[id] !== undefined ? order[id] : 50);
      if (/repair|repair2|repair3|firstAid|ghost|raft/i.test(id)) r = -5;
      if (r < br) { br = r; best = i; }
    }
    if (best >= 0) g._pickChoice(best);
  }
  if (p && p.ship && !p.wreck && p.ship.hp > 0) {
    const s = p.ship;
    let tx = g.mapGen.map.center.x, ty = g.mapGen.map.center.y, bd = 1e18;
    for (const o of g.xpOrbs || []) {
      if (Math.abs(o.x - s.x) > 420 || Math.abs(o.y - s.y) > 420) continue;
      const d = (o.x - s.x) ** 2 + (o.y - s.y) ** 2;
      if (d < bd) { bd = d; tx = o.x; ty = o.y; }
    }
    let dx = tx - s.x, dy = ty - s.y;
    let fx = 0, fy = 0, n = 0;
    for (const f of g.fishSchool.fishes) {
      if (f.dead) continue;
      const ddx = s.x - f.x, ddy = s.y - f.y, d = Math.hypot(ddx, ddy);
      if (d < 165) { const w = 1 / (d + 10); fx += ddx / d * w; fy += ddy / d * w; n++; }
    }
    if (n) { dx = dx * 0.35 + fx * 1400; dy = dy * 0.35 + fy * 1400; }
    if (g.boss && g.boss.active) {
      const ddx = s.x - g.boss.x, ddy = s.y - g.boss.y, d = Math.hypot(ddx, ddy) || 1;
      if (d < 340) { dx = dx * 0.35 + ddx / d * 850; dy = dy * 0.35 + ddy / d * 850; }
    }
    if (s.x < 320) dx += 600;
    if (s.x > g.mapGen.map.width - 320) dx -= 600;
    if (s.y < 320) dy += 600;
    if (s.y > g.mapGen.map.height - 320) dy -= 600;
    const m = Math.hypot(dx, dy) || 1;
    g.input.channels[0] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: 0, touchId: null };
  }
  if (p && p.actions && p.actions.dashCd <= 0 && p.ship && !p.wreck) {
    let near = 0;
    for (const f of g.fishSchool.fishes) {
      if (!f.dead && (f.x - p.ship.x) ** 2 + (f.y - p.ship.y) ** 2 < 115 * 115) near++;
    }
    if (near >= 2 && g._tryDash) g._tryDash(p);
  }
  return {
    t: g.director ? +g.director.time.toFixed(1) : 0,
    scene: g.scene, finished: !!g.finished,
    score: g.hud ? g.hud.score : 0, kills: g.director ? g.director.totalKills : 0,
    lv: p ? p.level : 0, evo: p && g._evolvedCount ? g._evolvedCount(p) : 0,
    hp: p && p.ship ? +p.ship.hp.toFixed(1) : null,
    boss: !!(g.boss && g.boss.active), bossHp: g.boss && g.boss.maxHp ? +(g.boss.hp / g.boss.maxHp).toFixed(2) : null,
    bossKilled: !!g.bossKilled, evacuating: !!g.evacuating,
  };
}"""

def main():
    SCENES.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    tmp = tempfile.mkdtemp(prefix="p22q02rec_")
    log = {"duration_target": DURATION, "samples": [], "errors": []}
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, headless=True,
                                         args=["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader",
                                               "--autoplay-policy=no-user-gesture-required"])
            ctx = browser.new_context(viewport={"width": 960, "height": 540},
                                      record_video_dir=tmp, record_video_size={"width": 960, "height": 540})
            page = ctx.new_page()
            page.add_init_script(INIT)
            page.set_default_timeout(120000)
            page.on("pageerror", lambda e: log["errors"].append(str(e)))
            page.on("console", lambda m: log["errors"].append("console:" + m.text) if m.type == "error" else None)
            page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
            page.evaluate("async () => { await document.fonts.ready; __game.running = false; }")
            log["setup"] = page.evaluate(SETUP)
            log["render_note"] = "headless SwiftShader: use built-in 2D sea fallback + quality=mid (960x540) so driven 30Hz keeps real time"
            page.bring_to_front()
            time.sleep(0.6)
            t0 = time.time()
            next_shot = [6, 60, 120, 172]
            shots = []
            shot_times = {}
            while time.time() - t0 < DURATION:
                st = page.evaluate(TICK, ORDER)
                elapsed = time.time() - t0
                if int(elapsed) % 10 == 0 and (not log["samples"] or log["samples"][-1].get("wall") != int(elapsed)):
                    st2 = dict(st); st2["wall"] = int(elapsed); log["samples"].append(st2)
                for target in next_shot:
                    if elapsed >= target:
                        nm = f"rec_3min_{target:03d}s.png"
                        page.screenshot(path=str(SCENES / nm))
                        shots.append(nm); next_shot.remove(target)
                        break
                if (st.get("finished") or st.get("scene") != "game") and "ended_early" not in log:
                    log["ended_early"] = {"wall": round(elapsed, 1), "state": st}
                page.wait_for_timeout(120)
            log["wall_seconds"] = round(time.time() - t0, 2)
            log["final"] = page.evaluate(TICK, ORDER)
            log["game_log"] = page.evaluate("() => window.__log || null")
            fp = page.evaluate("() => window.__frameMs || []")
            if fp:
                a = sorted(fp)
                def q(k):
                    return round(a[min(len(a) - 1, int(len(a) * k))], 2)
                log["frame_ms"] = {
                    "frames": len(a), "p50": q(0.5), "p95": q(0.95), "p99": q(0.99),
                    "max": round(a[-1], 2), "over16_7": sum(1 for x in a if x > 16.7),
                    "over33": sum(1 for x in a if x > 33.3),
                }
                log["drive_errors"] = page.evaluate("() => (window.__log && window.__log.driveErr) || null")
            log["shots"] = shots
            ctx.close()
            browser.close()
            vids = sorted(pathlib.Path(tmp).glob("*.webm"))
            if vids:
                webm = vids[-1]
                mp4 = OUT / "recording_3min.mp4"
                subprocess.run(["ffmpeg", "-y", "-i", str(webm), "-vf", "scale=960:540",
                                "-c:v", "libx264", "-preset", "fast", "-crf", "30", "-an", str(mp4)],
                               check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                log["video_webm_bytes"] = webm.stat().st_size
                log["video_mp4_bytes"] = mp4.stat().st_size if mp4.exists() else 0
    finally:
        srv.shutdown()
        shutil.rmtree(tmp, ignore_errors=True)
    (OUT / "recording_3min.json").write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: log.get(k) for k in ["wall_seconds", "ended_early", "final", "game_log", "frame_ms", "drive_errors", "shots", "video_mp4_bytes"]}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
