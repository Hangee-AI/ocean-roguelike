#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-A7 三视口截图：三层终局结算 / 局内 HUD / 成就页。

用法：python3 shots_p18a7.py --root /path/to/repo --out screenshots/
"""
from __future__ import annotations

import argparse
import functools
import http.server
import pathlib
import socket
import threading

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, *args):
        pass


def start_server(root: pathlib.Path):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = QuietServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


FLOW = r"""
(kind) => {
  const g = __game; g.running=false; g.sound.play=()=>{}; g.sound.update=()=>{}; g.hud.update=()=>{};
  if (g.scene === 'result' && g._pending) g._settleRun();
  if (g.scene !== 'menu') g._toMenu();
  const mi = g.menu.modes.findIndex(m => m.id === 'solo'); g.menu.selectedMode = mi;
  g.startRun();
  if (g._pendingStart) { for (let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
  g._openingCard = true; if (g.levelup && g.levelup.active) g.levelup.close();
  const p = g.players[0]; p.pendingLevels = 0; g._pendingLevels = 0;
  g.director.totalKills = 120; p.kills = 120; p.level = 9;
  p.weapons.broadside = 3; p.weapons.sail = 2; p.weapons.lightning = 2;
  p.ship.maxHp = 130; p.ship.hp = 90;
  if (kind === 'l1win') { g.director.time = 180; g._finishRun(true); }
  else if (kind === 'l1fail') {
    g.director.time = 95; p.ship.hp = 0; p.wreck = true; p.lastCause = 'shark'; p.lastKind = 'shark'; p._fatalGap = 4;
    g._finishRun(false);
  } else {
    g.director.time = 180; g._finishRun(true);
    const eb = g.result.buttons.find(b => b.id === 'endgame');
    g.input.onTap(eb.x + eb.w / 2, eb.y + eb.h / 2, true);
    const p2 = g.players[0]; p2.ship.invincible = 999; p2.ship.hp = p2.ship.maxHp;
    if (kind === 'l2fail') {
      p2.usedLastStand = true; p2.ship.invincible = 0; p2.ship.hp = 0; p2.wreck = true;
      p2.lastCause = 'puffer'; p2.lastKind = 'puffer'; p2._fatalGap = 3;
      for (let i=0;i<4;i++) { if (g.levelup && g.levelup.active) g.levelup.close(); g.update(1 / 30); }
    } else {
      g.director.time = g._eg.deadline - 0.01;
      for (let i=0;i<5;i++) { if (g.levelup && g.levelup.active) g.levelup.close(); p2.ship.hp = p2.ship.maxHp; g.update(1 / 30); }
      if (kind === 'l2win') { /* stop on layer2 win */ }
      else {
        const eb3 = g.result.buttons.find(b => b.id === 'endgame');
        g.input.onTap(eb3.x + eb3.w / 2, eb3.y + eb3.h / 2, true);
        const p3 = g.players[0]; p3.ship.invincible = 999; p3.ship.hp = p3.ship.maxHp;
        if (kind === 'l3fail') {
          p3.usedLastStand = true; p3.ship.invincible = 0; p3.ship.hp = 0; p3.wreck = true;
          p3.lastCause = 'boss'; p3._fatalGap = 5;
          for (let i=0;i<4;i++) { if (g.levelup && g.levelup.active) g.levelup.close(); g.update(1 / 30); }
        } else {
          g.director.time = g._eg.deadline - 0.01;
          for (let i=0;i<5;i++) { if (g.levelup && g.levelup.active) g.levelup.close(); p3.ship.hp = p3.ship.maxHp; g.update(1 / 30); }
        }
      }
    }
  }
  g.result.update(1.5); g.render();
  return {
    scene: g.scene,
    buttons: g.result.buttons.map(b => ({ id: b.id, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) })),
    eg: g.result.stats && g.result.stats.endgame && {
      layer: g.result.stats.endgame.layer, next: !!g.result.stats.endgame.next,
      title: g.result.stats.endgame.resultTitle, sub: g.result.stats.endgame.subtitle,
    },
  };
}
"""

HUD = r"""
(target) => {
  const g = __game; g.running=false; g.sound.play=()=>{}; g.sound.update=()=>{}; g.hud.update=()=>{};
  if (g.scene === 'result' && g._pending) g._settleRun();
  if (g.scene !== 'menu') g._toMenu();
  const mi = g.menu.modes.findIndex(m => m.id === 'solo'); g.menu.selectedMode = mi;
  g.startRun();
  if (g._pendingStart) { for (let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
  g._openingCard = true; if (g.levelup && g.levelup.active) g.levelup.close();
  const p = g.players[0]; p.pendingLevels = 0; g._pendingLevels = 0;
  g.director.time = 180; g.director.totalKills = 100; p.kills = 100; p.level = 9;
  p.ship.maxHp = 130; p.ship.hp = 90;
  g._finishRun(true);
  if (target === 3) {
    let b = g.result.buttons.find(x => x.id === 'endgame');
    g.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
    const p2 = g.players[0]; p2.ship.invincible = 999; p2.ship.hp = p2.ship.maxHp;
    g.director.time = g._eg.deadline - 0.01;
    for (let i=0;i<4;i++) { if (g.levelup && g.levelup.active) g.levelup.close(); p2.ship.hp = p2.ship.maxHp; g.update(1 / 30); }
  }
  const b = g.result.buttons.find(x => x.id === 'endgame');
  g.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
  const pl = g.players[0]; pl.ship.invincible = 999; pl.ship.hp = pl.ship.maxHp;
  g.director.time += 22;
  if (g.levelup && g.levelup.active) g.levelup.close();
  g.update(1 / 30); g.fade = 0; g.render();
  return { layer: g._eg && g._eg.layer, scene: g.scene };
}
"""

ACH = r"""
() => {
  const g = __game; g.sound.play=()=>{}; g.sound.update=()=>{};
  g.archive.data.endgame = {
    abyss: { runs: 3, clears: 2, bestScore: 9810, bestTime: 90, bestKills: 704 },
    eye: { runs: 1, clears: 1, bestScore: 7750, bestTime: 60, bestKills: 549 },
    eyeUnlocked: true,
  };
  g.archive.data.ach.endgame_tidefloor = { at: 1, run: 1 };
  g.archive.data.ach.endgame_abyss = { at: 2, run: 2 };
  g.archive.data.ach.endgame_eye = { at: 3, run: 3 };
  g.menu.showCodex = true; g.menu.codexTab = 8; g.menu.tutorialSeen = true;
  g.render();
  return { tab: g.menu.codexTab, show: g.menu.showCodex };
}
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="/workspace/ocean-roguelike")
    ap.add_argument("--out", default=str(pathlib.Path(__file__).resolve().parent / "screenshots"))
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    srv, base = start_server(root)
    report = {}
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path="/opt/google/chrome/chrome", headless=True,
                                    args=["--no-sandbox"])
            try:
                for name, w, h in [("320x568", 320, 568), ("390x844", 390, 844), ("1280x720", 1280, 720)]:
                    ctx = br.new_context(viewport={"width": w, "height": h})
                    page = ctx.new_page()
                    errs = []
                    page.on("pageerror", lambda e: errs.append(str(e)))
                    page.goto(f"{base}/preview.html?seed=shots&tlm=off", wait_until="load")
                    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
                    page.evaluate("window.__game.running=false")
                    report[name] = {}
                    for kind in ["l1win", "l1fail", "l2win", "l2fail", "l3fail", "l3win"]:
                        info = page.evaluate(FLOW, kind)
                        page.screenshot(path=str(out / f"{kind}_{name}.png"))
                        report[name][kind] = info
                    for target in [2, 3]:
                        info = page.evaluate(HUD, target)
                        page.wait_for_timeout(80)
                        page.screenshot(path=str(out / f"hud_l{target}_{name}.png"))
                        report[name][f"hud_l{target}"] = info
                    info = page.evaluate(ACH)
                    page.screenshot(path=str(out / f"ach_{name}.png"))
                    report[name]["ach"] = info
                    report[name]["errs"] = errs
                    ctx.close()
            finally:
                br.close()
    finally:
        try:
            srv.shutdown()
        except Exception:
            pass
    (out.parent / "shots_summary.json").write_text(
        __import__("json").dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(__import__("json").dumps({k: {"errs": v["errs"], "eg": {kk: vv.get("eg") for kk, vv in v.items() if isinstance(vv, dict) and kk.startswith("l")}} for k, v in report.items()}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
