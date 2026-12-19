#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-09 海王试炼截图：入口/出征整备/二阶段战斗/三选一强化/通关结算/失败结算 + 三视口。"""
from __future__ import annotations
import functools, http.server, json, os, pathlib, shutil, socket, threading, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = ROOT / "docs/review/p21/09/screens"

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class S(http.server.ThreadingHTTPServer):
    def handle_error(self, *a): pass

def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    srv = S(("127.0.0.1", port), functools.partial(Q, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"

def chrome_path():
    for p in (os.environ.get("PW_CHROME"), os.environ.get("CHROME_PATH"), "/opt/google/chrome/chrome"):
        if p and os.path.isfile(p): return p
    for n in ("google-chrome", "chromium", "chromium-browser"):
        p = shutil.which(n)
        if p and "trae-browser" not in os.path.realpath(p): return p
    return None

# 复用 probe 的 bot 逻辑的精简版：返回停在某个阶段
SETUP_JS = r"""
async (opts) => {
  const { CONFIG } = await import('/js/config.js');
  const { EVOLUTIONS } = await import('/js/codexdata.js');
  const g = window.__game; g.running = false;
  try { localStorage.clear(); } catch (e) {}
  g.seed = opts.seed || 'sim1';
  g.restart(); g._worldReady = true; g._bake = null;
  const mi = (g.menu.modes || []).findIndex((m) => m.id === 'boss_rush');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = (g.menu.ships || []).findIndex((s) => s.id === (opts.ship || 'sail'));
  g.menu.selectedShip = si >= 0 ? si : 0;
  CONFIG.items.maxCarry = 0;
  g.startRun();
  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
  const p = g.players[0];
  g.sound.update = () => {}; g.sound.play = () => {}; g.sound.setTheme = () => {};
  g.hud.update = () => {}; g.fx.update = () => {}; g.seaLife.update = () => {};
  if (g.telemetry) { g.telemetry.event = () => {}; g.telemetry.flush = () => {}; }
  const pref = ['broadside', 'ballista', 'lightning', 'loader', 'compass', 'keel', 'sail', 'barnacle', 'ember', 'ram'];
  const PASSIVES = new Set(['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'ember', 'undertow', 'barnacle']);
  const pairs = {}; for (const ev of EVOLUTIONS || []) pairs[ev.weapon] = ev.passive;
  const maxOf = (id) => (CONFIG.weapons[id] && CONFIG.weapons[id].maxLevel) || 3;
  function pickChoice() {
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    if (!chs.length) { g.levelup._hardClose(); return true; }
    const P = p.weapons || {};
    const lowHp = !p.wreck && p.ship.hp < p.ship.maxHp * 0.42;
    const scoreOf = (c) => {
      if (c.evolve) return 1e6;
      const id = c.kind || c.id;
      if (id === 'repair') return lowHp ? 8e5 : 20;
      const cur = P[id] || 0; if (cur >= maxOf(id)) return -1e6;
      let s = 60; const k = pref.indexOf(id); if (k >= 0) s = 1000 - k * 10;
      if (PASSIVES.has(id)) { let need = false; for (const [wep, pas] of Object.entries(pairs)) if (pas === id && (P[wep] || 0) >= 2 && cur < 1) need = true; s += need ? 900 : 40; }
      else if (pairs[id]) { const pc = P[pairs[id]] || 0; if (pc >= 1 && cur === 1) s += 700; else if (pc >= 1 && cur >= 2) s += 500; }
      return s;
    };
    const scores = chs.map((c, i) => { if (!c || c.picked || (g.levelup.pickedSet && g.levelup.pickedSet.has(i))) return -1e7; if (g._choiceLegal && !g._choiceLegal(p, c)) return -1e7; return scoreOf(c); });
    let best = -1, bs = -1e18; for (let i = 0; i < scores.length; i++) if (scores[i] > bs) { bs = scores[i]; best = i; }
    if (best < 0) { g.levelup._hardClose(); return true; }
    g._pickChoice(best); return true;
  }
  function steer() {
    const s = p.ship;
    const threats = [];
    for (const f of g.fishSchool.fishes) { if (f.dead) continue; const dx = f.x - s.x, dy = f.y - s.y, d = Math.hypot(dx, dy); if (d < 150) threats.push({ dx, dy, d, r: 135 }); }
    let orb = null, od = 1e18; for (const o of g.xpOrbs) { const dx = o.x - s.x, dy = o.y - s.y, d2 = dx * dx + dy * dy; if (d2 < od) { od = d2; orb = o; } }
    const boss = g.boss && g.boss.active ? g.boss : null;
    let bestAng = 0, bestScore = -1e18;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a); let sc = 0;
      for (const t of threats) { const toward = (cx * t.dx + cy * t.dy) / (t.d || 1); sc -= toward * 2.2 * (1 - t.d / 200); }
      if (orb) { const dx = orb.x - s.x, dy = orb.y - s.y, d = Math.hypot(dx, dy) || 1; sc += (cx * dx / d + cy * dy / d) * 1.9; }
      if (boss) {
        const dx = boss.x - s.x, dy = boss.y - s.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, tb = cx * ux + cy * uy;
        if (boss.state === 'recover') { if (d > 60) sc += tb * 4.2; }
        else if (boss.state === 'telegraph' || boss.state === 'sweep' || boss.state === 'rise') { const ring = 350; if (d > ring + 40) sc += tb * 3.2; else if (d < ring - 40) sc -= tb * 3.2; }
        else if (d < 480) sc -= tb * 3.0;
      }
      if (sc > bestScore) { bestScore = sc; bestAng = a; }
    }
    g.input.channels[p.id] = { active: true, dx: Math.cos(bestAng), dy: Math.sin(bestAng), mag: 1 };
  }
  const DT = 1 / 30;
  const stopAt = opts.stopAt || 'finish';
  let err = null; let steps = 0, shotReady = false;
  try {
    for (; steps < 900 * 30; steps++) {
      if (g.finished) break;
      if (g.levelup && g.levelup.active) {
        if (stopAt === 'prep' && g._b1 && g._b1.phase === 'intro') { shotReady = true; break; }
        if (stopAt === 'node' && g._b1 && g._b1.phase === 'node') { shotReady = true; break; }
        pickChoice(); continue;
      }
      if (stopAt === 'phase2' && g._b1 && g._b1.current && g._b1.current.phaseMax >= 2 && g.boss && g.boss.active) {
        // 再跑几帧到二阶段招式出现
        for (let i = 0; i < 20; i++) { steer(); g.update(DT); }
        shotReady = true; break;
      }
      steer();
      if (opts.failMode && g._b1 && g._b1.phase === 'fight' && g._b1.cleared === 0 && g.director.time > 2.0 && !g.__failedHp) { g.__failedHp = true; p.ship.hp = 1; p.ship.invincible = 0; }
      g.update(DT);
    }
  } catch (e) { err = String(e && e.stack || e); }
  if (g.scene === 'result' && g.result) { g.result.time = 6; for (let i = 0; i < 30; i++) g.result.update(1 / 30); }
  if (g.levelup && g.levelup.active) { g.levelup.time = 1.2; }
  g.render();
  return { ok: !err, err, scene: g.scene, shotReady, t: +(g.director ? g.director.time : 0).toFixed(1),
    phase: g._b1 ? g._b1.phase : null, cleared: g._b1 ? g._b1.cleared : 0,
    levelupActive: !!(g.levelup && g.levelup.active), win: !!(g._pending && g._pending.win) };
}
"""

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    info = {}
    try:
        with sync_playwright() as pw:
            exe = chrome_path()
            br = pw.chromium.launch(**({"executable_path": exe} if exe else {}), headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
            for (vw, vh) in [(960, 540), (390, 844), (320, 568)]:
                ctx = br.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=1)
                page = ctx.new_page(); page.set_default_timeout(120_000)
                page.goto(f"{base}/preview.html?nolabels=1", wait_until="load")
                page.wait_for_function("window.__game && window.__game.menu", timeout=30_000)
                page.wait_for_timeout(2200 if vw == 960 else 900)
                # 入口：主菜单（含海王试炼入口卡）
                page.evaluate("() => { const g=window.__game; g.running=false; try{localStorage.clear();}catch(e){} g.restart(); g.render(); }")
                page.wait_for_timeout(200)
                page.screenshot(path=str(OUT / f"entry_menu_{vw}x{vh}.png"))
                if vw == 960:
                    for stop, name, extra in [
                        ("prep", "opening_prep_960x540", {}),
                        ("phase2", "boss_phase2_960x540", {}),
                        ("node", "node_choice_960x540", {}),
                        ("finish", "result_win_960x540", {}),
                    ]:
                        r = page.evaluate(SETUP_JS, {"seed": "sim1", "ship": "sail", "stopAt": stop, **extra})
                        info[name] = r
                        page.wait_for_timeout(400)
                        page.screenshot(path=str(OUT / f"{name}.png"))
                    r = page.evaluate(SETUP_JS, {"seed": "sim9", "ship": "sail", "stopAt": "finish", "failMode": True})
                    info["result_fail_960x540"] = r
                    page.wait_for_timeout(400)
                    page.screenshot(path=str(OUT / "result_fail_960x540.png"))
                    # 失败结算 390 视口
                if vw in (390, 320):
                    r = page.evaluate(SETUP_JS, {"seed": "sim1", "ship": "sail", "stopAt": "finish"})
                    info[f"result_win_{vw}x{vh}"] = r
                    page.wait_for_timeout(400)
                    page.screenshot(path=str(OUT / f"result_win_{vw}x{vh}.png"))
                    if vw == 390:
                        r = page.evaluate(SETUP_JS, {"seed": "sim9", "ship": "sail", "stopAt": "finish", "failMode": True})
                        info[f"result_fail_{vw}x{vh}"] = r
                        page.wait_for_timeout(400)
                        page.screenshot(path=str(OUT / f"result_fail_{vw}x{vh}.png"))
                    r = page.evaluate(SETUP_JS, {"seed": "sim5", "ship": "sail", "stopAt": "prep"})
                    info[f"prep_{vw}x{vh}"] = r
                    page.wait_for_timeout(300)
                    page.screenshot(path=str(OUT / f"opening_prep_{vw}x{vh}.png"))
                ctx.close()
            br.close()
    finally:
        srv.shutdown()
    (OUT / "shots.json").write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(info, ensure_ascii=False, indent=1)[:1500])
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
