#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-10 前后截图：同一 viewport/seed 拍 菜单 / 升级面板 / HUD。
用法：python3 capture_p19_10.py --repo <repo-root> --prefix before|after --out <dir>
"""
from __future__ import annotations

import argparse
import pathlib
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright


def start_server(repo: pathlib.Path):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(repo), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    url = f"http://127.0.0.1:{port}/preview.html"
    for _ in range(160):
        if proc.poll() is not None:
            raise RuntimeError(f"server exit {proc.returncode}")
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200:
                    return proc, url
        except Exception:
            time.sleep(0.05)
    proc.terminate()
    raise RuntimeError("server timeout")


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage"]
    for cand in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True, args=args)
    return pw.chromium.launch(headless=True, args=args)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True)
    ap.add_argument("--prefix", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    repo = pathlib.Path(args.repo).resolve()
    out = pathlib.Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    proc, url = start_server(repo)
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1)
            page = ctx.new_page()
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "WebSocket" not in m.text else None)
            page.goto(f"{url}?seed=scan0&tlm=off", wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
            page.evaluate("window.__game.running = false; window.__game.menu._closeModals && window.__game.menu._closeModals(); window.__game.render()")
            page.wait_for_timeout(120)
            page.screenshot(path=str(out / f"{args.prefix}_menu_390x844.png"))

            # 升级面板：同一套武器状态，打开真实 _openChoices
            page.evaluate("""() => {
              const g = __game, p = g.players ? g.players[0] : null;
              g.menu._closeModals && g.menu._closeModals();
              g.menu.selectedMode = (g.menu.modes.findIndex(m => m.id === 'solo'));
              g.startRun();
              if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
              const q = g.players[0];
              g.fade = 0; g.slowmo = 0; g.hitstop = 0;
              g._openingCard = true;
              if (g.levelup && g.levelup.active) g.levelup.close();
              for (const k of Object.keys(q.weapons)) q.weapons[k] = 0;
              Object.assign(q.weapons, { broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, net: 1,
                frost: 2, tide: 1, charge: 2, ram: 1, whaleoil: 2, dolphin: 2, school: 1 });
              if (q.cannon && q.cannon.setLevel) q.cannon.setLevel(3);
              for (const k of ['lightning','lantern','frost','charge','whaleoil','dolphin']) if (q[k] && q[k].setLevel) q[k].setLevel(q.weapons[k]);
              q.pendingLevels = 2; g._pendingLevels = 2;
              g.director.time = 50;
              g._openChoices(q, { source: 'natural' });
              if (g.levelup && g.levelup.active) { g.levelup.gate = 0; g.levelup.time = 2; }
              g.render();
            }""")
            page.wait_for_timeout(160)
            page.screenshot(path=str(out / f"{args.prefix}_levelup_390x844.png"))

            # HUD：同一状态展示道具槽 + 合并后的信息 buff
            page.evaluate("""() => {
              const g = __game, p = g.players[0];
              g.fade = 0; g.slowmo = 0; g.hitstop = 0;
              if (g.levelup) { if (g.levelup._hardClose) g.levelup._hardClose(); else g.levelup.close(); }
              p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
              if (g.hud) { g.hud.intro = null; g.hud.hideBanner = false; }
              g._cine = null;
              if (g.hud) g.hud.onEvent({ type: 'clear' });
              p.items = ['recon']; p.items = p.items.concat([]);
              p.buffs.recon = 6; p.buffs.sonar = 10;
              for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
              Object.assign(p.weapons, { broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, net: 1, frost: 2, tide: 1, charge: 2, ram: 1 });
              if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
              for (const k of ['lightning','lantern','frost','charge']) if (p[k] && p[k].setLevel) p[k].setLevel(2);
              g.director.time = 12;
              for (let i = 0; i < 4; i++) g.update(1 / 30);
              g.render();
            }""")
            page.wait_for_timeout(160)
            page.screenshot(path=str(out / f"{args.prefix}_hud_390x844.png"))

            browser.close()
            if errs:
                print("ERRORS:", errs[:3])
    finally:
        try:
            proc.terminate()
        except Exception:
            pass
    print("saved", args.prefix, "shots to", out)


if __name__ == "__main__":
    main()
