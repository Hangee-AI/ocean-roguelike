#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-16 对比册截图采集（只读运行时，不改游戏数值）。

用法：
  python3 docs/review/p21/16pack/tools/capture_compare.py --root . --out docs/review/p21/16pack/shots/p21_after --variant after
  python3 docs/review/p21/16pack/tools/capture_compare.py --root /tmp/pre21 --out docs/review/p21/16pack/shots/p21_before --variant before

after : 7 组（主菜单/战前备战/升级三选一/船体改造/潮涌激活/Boss二阶段/海王试炼）取自 deliver/P21-INT1 最终树。
before: 取自 p20-rc2（5747608）同视口 1280x720；P20 无备战/改造/潮涌/二阶段/试炼新屏时取同场景旧屏并如实标注。
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import socket
import threading

from playwright.sync_api import sync_playwright

PRNG_JS = r"""
window.__seedRandom = function (seed) {
  let a = seed >>> 0;
  Math.random = function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
"""

PREP = r"""
async () => {
  const g = window.__game;
  g.running = false;
  try { await document.fonts.ready; } catch (e) {}
  try {
    await Promise.all([
      document.fonts.load('700 24px "NuChao Serif"'),
      document.fonts.load('13px "NuChao Sans"'),
    ]);
  } catch (e) {}
  try { g.images.ensureIcons && g.images.ensureIcons(); } catch (e) {}
  try { g.images.ensureExtra && g.images.ensureExtra(); } catch (e) {}
  try {
    if (g.images.ensureP20) {
      const atlas = await g.images.ensureP20();
      if (atlas) await atlas.preload();
    }
  } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 6000) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    const pending = imgs.filter((im) => im && !im.__ready);
    if (!pending.length) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  g.sound.update = () => {};
  g.sound.play = () => {};
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.menu) { g.menu.time = 4; g.menu.bg._artAt = 0; g.menu.pressed = null; g.menu._unlockToast = null; }
  return true;
}
"""

START_RUN = r"""
() => {
  window.__seedRandom(0xA11CE);
  const g = window.__game;
  if (g.scene === 'world') g._toMenu();
  g.menu._closeModals && g.menu._closeModals();
  g.menu.showCodex = false;
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false;
    g._startRunNow();
  }
  g.running = false;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.sound.update = () => {}; g.sound.play = () => {};
  window.__seedRandom(0xA11CE);
  if (g._initGulls) g._initGulls();
  return { scene: g.scene, ready: g._worldReady };
}
"""

SET_LOADOUT = r"""
() => {
  window.__seedRandom(0xB0A7);
  const g = window.__game, p = g.players[0];
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  Object.assign(p.weapons, {
    broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, net: 1,
    tide: 1, charge: 2, ram: 1,
  });
  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
  for (const k of ['lightning', 'lantern', 'charge']) {
    if (p[k] && p[k].setLevel) p[k].setLevel(2);
  }
  p.pendingLevels = 0; g._pendingLevels = 0;
  g._openingCard = true;
  g.director.time = 12;
  for (let i = 0; i < 90; i++) g.update(1 / 30);
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.sea.time = 2.5;
  if (g.sea._refreshWind) g.sea._refreshWind(2.5);
  if (g.seaLife) g.seaLife.time = 1.25;
  if (g.vfx) g.vfx.clear();
  if (g.fx) g.fx.clear();
  if (g.hud) { g.hud.intro = null; g.hud.hideBanner = true; g.hud._cine = null; g.hud.time = 0; }
  p.ship.maxHp = 99999; p.ship.hp = 99999; p.ship.invincible = 0;
  return { t: g.director.time, hp: p.ship.hp };
}
"""


def start_server(root: pathlib.Path):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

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


def open_page(browser, base):
    ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1, has_touch=True)
    page = ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.add_init_script(PRNG_JS)
    page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.wait_for_timeout(500)
    page.evaluate(PREP)
    return ctx, page, errs


def shot(page, path: pathlib.Path):
    page.wait_for_timeout(100)
    page.evaluate("() => { try { __game.render(); __game.render(); } catch (e) {} }")
    page.wait_for_timeout(60)
    page.screenshot(path=str(path), full_page=False)


def capture_menu(browser, base, out):
    ctx, page, errs = open_page(browser, base)
    page.evaluate("""() => {
      const g = window.__game;
      g.scene = 'menu';
      g.menu._closeModals && g.menu._closeModals();
      g.menu.showShipyard = false; g.menu.showCodex = false; g.menu.showMore = false;
      g.menu.time = 4; g.menu.bg._artAt = 0;
      g.render(); g.render();
    }""")
    shot(page, out)
    ctx.close()
    return {"errs": errs[:3]}


def capture_prep(browser, base, out, variant):
    ctx, page, errs = open_page(browser, base)
    if variant == "before":
        # p20-rc2 无战前备战页：取当时用来选船的船型查看屏作为同场景旧版
        page.evaluate("""() => {
          const g = window.__game;
          g.running = false; g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals();
          if (g.menu._openShipViewer) g.menu._openShipViewer();
          g.menu.time = 4; g.menu.bg._artAt = 0;
          g.render(); g.render();
        }""")
        state = {"scene": "shipviewer", "note": "p20-rc2 无 prep，取船型查看"}
        shot(page, out)
    else:
        b = page.evaluate("() => __game.menu.buttons.find(x => x.id === 'start')")
        page.evaluate("__game.running = false")
        page.mouse.move(b["x"] + b["w"] / 2, b["y"] + b["h"] / 2)
        page.wait_for_timeout(60)
        page.mouse.click(b["x"] + b["w"] / 2, b["y"] + b["h"] / 2)
        page.wait_for_timeout(260)
        state = page.evaluate("""() => ({ showPrep: !!__game.menu.showPrep,
          ships: (__game.menu._prepShipRects || []).length,
          weapons: (__game.menu._prepWeaponRects || []).length,
          ship: __game.menu.currentShipId ? __game.menu.currentShipId() : '' })""")
        shot(page, out)
    ctx.close()
    state["errs"] = errs[:3]
    return state


def capture_levelup(browser, base, out, variant):
    ctx, page, errs = open_page(browser, base)
    page.evaluate(START_RUN)
    page.evaluate(SET_LOADOUT)
    page.evaluate("""() => {
      const g = __game, p = g.players[0];
      if (g.levelup && g.levelup.active) g.levelup.close();
      const orig = g._maybeOpenEncounter;
      g._maybeOpenEncounter = function () { return false; };
      p.pendingLevels = 1; g._pendingLevels = 1;
      p._growthSeq = 2;
      p._upgradeQueue = [2];
      p._currentOfferNo = 2;
      g.director.time = 32;
      g._openChoices(p, { source: 'natural' });
      g._maybeOpenEncounter = orig;
      if (g.levelup) { g.levelup.gate = 0; g.levelup.time = 2; }
      g.fade = 0; g.slowmo = 0; g.hitstop = 0;
      g.render(); g.render();
    }""")
    state = page.evaluate("""() => { const lv = __game.levelup;
      return { active: !!(lv && lv.active), title: (lv && lv.title) || '',
        choices: (lv && lv.choices || []).map(c => c && c.title) }; }""")
    shot(page, out)
    ctx.close()
    state["errs"] = errs[:3]
    return state


def capture_hullmod(browser, base, out, variant):
    ctx, page, errs = open_page(browser, base)
    if variant == "before":
        # p20-rc2 无船体改造：取同位置普通升级三选一（无改造牌）
        page.evaluate(START_RUN)
        page.evaluate(SET_LOADOUT)
        page.evaluate("""() => {
          const g = __game, p = g.players[0];
          if (g.levelup && g.levelup.active) g.levelup.close();
          const orig = g._maybeOpenEncounter;
          g._maybeOpenEncounter = function () { return false; };
          p.pendingLevels = 1; g._pendingLevels = 1;
          p._growthSeq = 2; p._upgradeQueue = [2]; p._currentOfferNo = 2;
          g.director.time = 32;
          g._openChoices(p, { source: 'natural' });
          g._maybeOpenEncounter = orig;
          if (g.levelup) { g.levelup.gate = 0; g.levelup.time = 2; }
          g.render(); g.render();
        }""")
        state = {"note": "p20-rc2 无船体改造，取普通升级三选一", "active": page.evaluate("!!(__game.levelup && __game.levelup.active)")}
        shot(page, out)
    else:
        page.evaluate(START_RUN)
        page.evaluate(SET_LOADOUT)
        page.evaluate("""() => {
          const g = __game, p = g.players[0];
          if (g.levelup && g.levelup.active) g.levelup.close();
          // 用默认起手武器，避免三张全被进化卡占满导致改造牌无槽可插入
          for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
          p.weapons.broadside = 1; p.weapons.sail = 1;
          if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(1);
          p._evoPityPending = false;
          const orig = g._maybeOpenEncounter;
          g._maybeOpenEncounter = function () { return false; };
          p.pendingLevels = 1; g._pendingLevels = 1;
          p._growthSeq = 2; p._upgradeQueue = [3]; p._currentOfferNo = 3;
          g.director.time = 52;
          g._openChoices(p, { source: 'natural' });
          g._maybeOpenEncounter = orig;
          if (g.levelup) { g.levelup.gate = 0; g.levelup.time = 2; }
          g.fade = 0; g.slowmo = 0; g.hitstop = 0;
          g.render(); g.render();
        }""")
        state = page.evaluate("""() => { const lv = __game.levelup;
          return { active: !!(lv && lv.active),
            choices: (lv && lv.choices || []).map(c => ({ title: c && c.title, hullmod: !!(c && c.hullmod), level: c && c.level })) }; }""")
        shot(page, out)
    ctx.close()
    state["errs"] = errs[:3]
    return state


def capture_surge(browser, base, out, variant):
    ctx, page, errs = open_page(browser, base)
    page.evaluate(START_RUN)
    page.evaluate(SET_LOADOUT)
    if variant == "before":
        page.evaluate("""() => {
          const g = __game, p = g.players[0];
          g.director.time = 24;
          g.hud.banner = null; g.hud.intro = null; g.hud.hideBanner = true;
          g.camera.zoom = 1.3; g.camera.viewW = g.viewW / 1.3; g.camera.viewH = g.viewH / 1.3;
          g.camera.x = p.ship.x - g.camera.viewW / 2; g.camera.y = p.ship.y - g.camera.viewH / 2;
          g.render(); g.render();
        }""")
        state = {"note": "p20-rc2 无潮涌，取同场景战斗 HUD"}
        shot(page, out)
    else:
        page.evaluate("""() => {
          const g = __game, p = g.players[0];
          g.director.time = 24;
          if (p.surge) { p.surge.count = 0; p.surge.cd = 0; p.surge.activeT = 0; p.surge.meter = 0; }
          g._activateSurge(p);
          g.update(1 / 30);
          if (p.surge) { p.surge.activeT = 3.4; p.surge.meter = g._surgeThreshold(p.surge, p); }
          g.camera.zoom = 1.3; g.camera.viewW = g.viewW / 1.3; g.camera.viewH = g.viewH / 1.3;
          g.camera.x = p.ship.x - g.camera.viewW / 2; g.camera.y = p.ship.y - g.camera.viewH / 2;
          g.hud.banner = null; g.hud.intro = null; g.hud.hideBanner = true;
          g.fade = 0; g.slowmo = 0; g.hitstop = 0;
          g.render(); g.render();
        }""")
        state = page.evaluate("""() => { const p = __game.players[0];
          return { active: !!(p.surge && p.surge.activeT > 0), count: p.surge ? p.surge.count : -1,
            threshold: __game._surgeThreshold(p.surge, p), meter: p.surge ? p.surge.meter : -1 }; }""")
        shot(page, out)
    ctx.close()
    state["errs"] = errs[:3]
    return state


def capture_boss(browser, base, out, variant):
    ctx, page, errs = open_page(browser, base)
    page.evaluate(START_RUN)
    if variant == "before":
        page.evaluate("""() => {
          const g = __game; g.running = false;
          g._openingCard = true; g.sound.play = () => {}; g.fade = 0;
          if (g.levelup && g.levelup.active) g.levelup.close();
          const fs = g.fishSchool, s = g.players[0].ship, m = g.mapGen.map;
          fs.fishes.length = 0; fs.projectiles.length = 0; fs.zones.length = 0;
          const c = m.center;
          s.x = c.x; s.y = c.y; s.vx = s.vy = 0; s.hp = s.maxHp; s.invincible = 999;
          g.director.time = 0;
          const boss = g.boss;
          boss.active = true; boss.done = false; boss.killed = false;
          boss.x = s.x; boss.y = s.y; boss.spawnT = 1; boss.state = 'recover'; boss.timer = 1.6;
          boss.enraged = false; boss.tide = false; boss._tideOpened = false;
          if (boss._clearTerrain) boss._clearTerrain();
          if (boss._setupTerrain) boss._setupTerrain();
          const thr = (boss.def && boss.def.enrageAt) || 0.42;
          boss.hp = boss.maxHp * thr * 0.97;
          boss._events = g.events;
          if (boss._enrage) boss._enrage(g.events, [s]);
          g.update(1 / 30);
          boss._tideOpened = true;
          boss.patternIdx = 0;
          if (boss._beginTelegraph) boss._beginTelegraph(s, g.events, [s]);
          g.events.length = 0;
          g.update(1 / 30);
          boss.x = s.x; boss.y = s.y;
          g.camera.x = s.x - g.camera.viewW / 2; g.camera.y = s.y - g.camera.viewH / 2;
          const p = g.players[0];
          if (p.ship) { p.ship.x = s.x + 150; p.ship.y = s.y; p.ship.vx = p.ship.vy = 0; }
          if (g.hud) g.hud.intro = null;
          g.render(); g.render();
        }""")
        state = page.evaluate("""() => { const b = __game.boss; return { active: !!(b && b.active),
          enraged: !!(b && b.enraged), tide: !!(b && b.tide), state: b && b.state }; }""")
        shot(page, out)
    else:
        page.evaluate("""() => {
          const g = __game; g.running = false;
          g._openingCard = true; g.sound.play = () => {}; g.fade = 0;
          if (g.levelup && g.levelup.active) g.levelup.close();
          const fs = g.fishSchool, s = g.players[0].ship, m = g.mapGen.map;
          fs.fishes.length = 0; fs.projectiles.length = 0; fs.zones.length = 0;
          const c = m.center;
          s.x = c.x; s.y = c.y; s.vx = s.vy = 0; s.hp = s.maxHp; s.invincible = 999;
          g.director.time = 0;
          const boss = g.boss;
          boss.active = true; boss.done = false; boss.killed = false;
          boss.x = s.x; boss.y = s.y; boss.spawnT = 1; boss.state = 'recover'; boss.timer = 1.6;
          boss.enraged = false; boss.tide = false; boss._tideOpened = false;
          boss.cyclesLeft = boss.def.cycles;
          boss._clearTerrain(); boss._setupTerrain();
          boss.hp = boss.maxHp * (boss.p2.threshold * 0.97);
          boss._events = g.events;
          boss._enrage(g.events, [s]);
          g.update(1 / 30);
          boss._tideOpened = true;
          boss.patternIdx = 0;
          boss._beginTelegraph(s, g.events, [s]);
          g.events.length = 0;
          g.update(1 / 30);
          boss.x = s.x; boss.y = s.y;
          g.camera.x = s.x - g.camera.viewW / 2; g.camera.y = s.y - g.camera.viewH / 2;
          const p = g.players[0];
          if (p.ship) { p.ship.x = s.x + 150; p.ship.y = s.y; p.ship.vx = p.ship.vy = 0; }
          if (g.hud) { g.hud.intro = null; }
          g.render(); g.render();
        }""")
        state = page.evaluate("""() => { const b = __game.boss; return { active: !!(b && b.active),
          enraged: !!(b && b.enraged), tide: !!(b && b.tide), state: b && b.state,
          phaseName: (b && b.p2 && b.p2.phaseName) || '', threshold: (b && b.p2 && b.p2.threshold) || 0 }; }""")
        shot(page, out)
    ctx.close()
    state["errs"] = errs[:3]
    return state


def capture_trials(browser, base, out, variant):
    ctx, page, errs = open_page(browser, base)
    if variant == "before":
        # p20-rc2 海王试炼：取模式入口（旧 Boss Rush）
        page.evaluate("""() => {
          const g = __game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals('showModes');
          g.menu.showModes = true;
          if (g.menu._layoutModes) g.menu._layoutModes();
          g.menu.time = 4; g.menu.bg._artAt = 0;
          g.render(); g.render();
        }""")
        state = {"note": "p20-rc2 海王试炼：模式入口"}
        shot(page, out)
    else:
        page.evaluate("""() => {
          window.__seedRandom(0xB055);
          const g = __game;
          if (g.scene === 'world') g._toMenu();
          g.menu._closeModals && g.menu._closeModals();
          const mi = g.menu.modes.findIndex(m => m && m.id === 'boss_rush');
          g.menu.selectedMode = mi;
          g.menu._normalizeMode();
          const si = g.menu.ships.findIndex(s => s.id === 'sail');
          g.menu.selectedShip = si >= 0 ? si : 0;
          g.startRun();
          if (g._pendingStart) {
            for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
            g._pendingStart = false;
            g._startRunNow();
          }
          g._openingCard = true;
          g.sound.play = () => {}; g.sound.update = () => {};
          g.director.time = 0.2;
          for (let i = 0; i < 24; i++) g.update(1 / 30);
          g.running = false;
          g.fade = 0; g.slowmo = 0; g.hitstop = 0;
          if (g.levelup && g.levelup.active) g.levelup.close();
          g.render(); g.render();
        }""")
        state = page.evaluate("""() => { const g = __game, b = g._b1; const sm = g.menu.modes[g.menu.selectedMode];
          return { scene: g.scene, mode: sm && sm.id, b1: b && b.id, phase: b && b.phase,
            banner: (g.hud && g.hud.banner && g.hud.banner.text) || '',
            phaseText: g.players[0] && g.hudExtra ? (g.hudExtra(g.players[0]).phase || '') : '' }; }""")
        shot(page, out)
    ctx.close()
    state["errs"] = errs[:3]
    return state


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--out", required=True)
    ap.add_argument("--variant", choices=["after", "before"], required=True)
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    out = pathlib.Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    sp = cap = None
    srv, base = start_server(root)
    result = {"variant": args.variant, "root": str(root), "viewport": "1280x720", "shots": {}}
    jobs = [
        ("menu", capture_menu),
        ("prep", capture_prep),
        ("levelup", capture_levelup),
        ("hullmod", capture_hullmod),
        ("surge", capture_surge),
        ("boss_phase2", capture_boss),
        ("trials", capture_trials),
    ]
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for name, fn in jobs:
                path = out / f"{name}.png"
                if name in ("menu",):
                    st = fn(browser, base, path)
                else:
                    st = fn(browser, base, path, args.variant)
                result["shots"][name] = {"file": path.name, **st}
                print(f"[ok] {name} -> {path} {path.stat().st_size // 1024}KB {st}")
            browser.close()
    finally:
        srv.shutdown()
    (out / "capture-meta.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
