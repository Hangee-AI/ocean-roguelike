#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-05 证据截图 + 移动端触控验证：新武器卡面/图标/图鉴/局内战斗（960/390/320）。"""
from __future__ import annotations
import functools, http.server, json, os, pathlib, shutil, socket, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = ROOT / "docs/review/p21/05/evidence/screens"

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

PREP_JS = r"""
async (opts) => {
  const { CONFIG } = await import('/js/config.js');
  const g = window.__game; g.running = false;
  try { localStorage.clear(); } catch (e) {}
  g.seed = opts.seed || 'sim1';
  g.restart(); g._worldReady = true; g._bake = null;
  const mode = opts.mode || 'card';
  if (mode === 'codex') {
    g.scene = 'menu';
    try { g.menu.career = Object.assign({}, g.menu.career || {}, { seenAll: true }); } catch (e) {}
    g.menu.showCodex = true; g.menu.showSettings = false; g.menu.showShipyard = false;
    g.menu.codexTab = opts.tab || 0; g.render();
    return { ok: true, tab: g.menu.codexTab };
  }
  const mi = (g.menu.modes || []).findIndex((m) => m.id === 'solo'); g.menu.selectedMode = mi >= 0 ? mi : 0;
  g.menu.selectedShip = 0; g.startRun();
  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
  const p = g.players[0];
  g.sound.update = () => {}; g.sound.play = () => {}; g.sound.setTheme = () => {};
  g.hud.update = () => {}; g.fx.update = () => {}; g.seaLife.update = () => {};
  if (g.telemetry) { g.telemetry.event = () => {}; g.telemetry.flush = () => {}; }
  g._openingCard = true; if (p.pendingLevels) { p.pendingLevels = 0; g._pendingLevels = 0; }
  if (g.levelup.active) g.levelup.close();
  if (mode === 'card') {
    g.menu.showCodex = false;
    CONFIG.buildFocus.newWeaponWeight = 999;
    let found = null;
    for (let t = 0; t < 30; t++) {
      if (g.levelup.active) g.levelup.close();
      g._openChoices(p);
      const chs = g.levelup.choices || [];
      const hit = chs.find((c) => ['cleaver','tether','ricochet'].includes(c.kind || c.id));
      if (hit) { found = chs.map((c) => ({ id: c.id, title: c.title, kind: c.kind })); break; }
    }
    g.levelup.time = 1.2; g.levelup.gate = 0;
    g.fade = 0; g.hitstop = 0; g.slowmo = 0; g._menuTrans = null;
    g.render();
    return { ok: true, found, cardRects: g.levelup.cards.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h })) };
  }
  if (mode === 'combat') {
    g.menu.showCodex = false;
    g.mode.tunePhase = () => ({ spawnRate: 0, cap: 0, speedMul: 1, dmgMul: 1 });
    g.fishSchool.fishes.length = 0;
    for (const id of ['cleaver','tether','ricochet']) {
      p.weapons[id] = 4; p[id].setLevel(4);
      p[id].evolved = true; p[id].variant = 'base';
    }
    p.weapons.ram = 2; p.weapons.tide = 2; p.weapons.ember = 2; g._syncWeaponMods(p);
    const s = p.ship;
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, r = 80 + (i % 3) * 26;
      const f = g.fishSchool._makeKind(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, i % 4 === 0 ? 'elite' : (i % 3 === 0 ? 'armored' : 'common'), 2);
      f.x = s.x + Math.cos(a) * r; f.y = s.y + Math.sin(a) * r; f.hp = 9999; f.maxHp = 9999;
      g.fishSchool.fishes.push(f);
    }
    p.ship.angle = 0;
    for (let i = 0; i < 75; i++) {
      p.ship.hp = p.ship.maxHp;
      for (const f of g.fishSchool.fishes) { if (f.hp < 5000) f.hp = 9999; }
      if (i === 20) p.ship.ramming = 0.4;
      g.update(1 / 30);
    }
    p.cleaver.momentum = 1;
    g.update(1 / 30);
    g.render();
    return { ok: true, weapons: Object.keys(p.weapons).filter((k) => p.weapons[k] > 0), evolved: g._evolveNames(p),
      links: p.tether.links.length, waves: p.cleaver.waves.length, marks: g.fishSchool.fishes.filter((f) => f.markT > 0).length };
  }
  return { ok: false };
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
                ctx = br.new_context(viewport={"width": vw, "height": vh}, has_touch=(vw <= 390))
                page = ctx.new_page(); page.set_default_timeout(120_000)
                page.goto(f"{base}/preview.html?nolabels=1", wait_until="load")
                page.wait_for_function("window.__game && window.__game.menu", timeout=30_000)
                page.wait_for_timeout(2200 if vw == 960 else 900)
                r = page.evaluate(PREP_JS, {"mode": "card", "seed": "sim1"})
                page.wait_for_timeout(250)
                page.screenshot(path=str(OUT / f"levelup_new_weapon_{vw}x{vh}.png"))
                info[f"card_{vw}x{vh}"] = r
                if vw == 960:
                    r = page.evaluate(PREP_JS, {"mode": "codex", "tab": 0})
                    page.wait_for_timeout(300)
                    page.screenshot(path=str(OUT / "codex_weapons_960x540.png"))
                    r = page.evaluate(PREP_JS, {"mode": "codex", "tab": 3})
                    page.wait_for_timeout(300)
                    page.screenshot(path=str(OUT / "codex_evolutions_960x540.png"))
                r = page.evaluate(PREP_JS, {"mode": "combat", "seed": "sim5"})
                page.wait_for_timeout(300)
                page.screenshot(path=str(OUT / f"combat_new_weapons_{vw}x{vh}.png"))
                info[f"combat_{vw}x{vh}"] = r
                if vw == 390:
                    # 真实触控点选新武器卡（卡片坐标 = 逻辑坐标，画布 1:1 CSS）
                    r = page.evaluate(PREP_JS, {"mode": "card", "seed": "sim2"})
                    page.wait_for_timeout(300)
                    rects = r.get("cardRects") or []
                    # 找到含新武器的卡索引
                    idx = -1
                    for i, ch in enumerate(r.get("found") or []):
                        if ch["id"] in ("cleaver", "tether", "ricochet"):
                            idx = i; break
                    tap = None
                    if idx >= 0 and idx < len(rects):
                        rect = rects[idx]
                        # 取卡内“择”按钮/中心位置（避开按下态即可）
                        cx = rect["x"] + rect["w"] / 2
                        cy = rect["y"] + rect["h"] * 0.78
                        try:
                            page.touchscreen.tap(cx, cy)
                            page.wait_for_timeout(500)
                            tap = page.evaluate("""() => {
                              const g = window.__game; const p = g.players[0];
                              return { active: !!(g.levelup && g.levelup.active), picked: g.levelup ? g.levelup.pickedSet.size : 0,
                                cleaver: p.weapons.cleaver||0, tether: p.weapons.tether||0, ricochet: p.weapons.ricochet||0 };
                            }""")
                        except Exception as e:
                            tap = {"err": str(e)}
                    info["touch_390x844"] = {"idx": idx, "card": (r.get("found") or [None])[idx] if idx >= 0 else None, "tap": tap}
                ctx.close()
            br.close()
    finally:
        srv.shutdown()
    (OUT / "shots.json").write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(info, ensure_ascii=False, indent=1)[:1800])
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
