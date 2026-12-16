#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""在 P18-B1 候选分支工作树上复拍「Boss 狂潮相位」实机帧（DRAFT 证据，非最终素材）。

说明：
  - 此脚本只读运行，不修改目标工作树代码；目标仓库需是 `deliver/P18-B1 @ 1a5e87f`
    （或含 B1 的分支）的独立 worktree，避免污染当前 main / deliver/P18-D6。
  - 画面为真实游戏循环推进到「海王试炼 第 1 王 珊瑚礁母 · 狂潮相位 · 三向礁刺预警」时冻结截取，
    1920×1080（960×540 + dsf 2），只隐藏 preview.html 的 #hud 开发水印。
  - 最终售卖素材必须改用验收通过的 P18 构建重拍并写入完整 SHA。

用法：
  git worktree add --detach /tmp/wt_b1 1a5e87f
  python3 docs/handoff/P18/D6/scripts/capture_p18_branch_tide.py --repo /tmp/wt_b1 --out docs/handoff/P18/D6/screenshots/p18-candidate-B1-1a5e87f/boss-tide-phase-1920x1080.png
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import socketserver
import subprocess
import threading
from datetime import datetime, timezone, timedelta

from playwright.sync_api import sync_playwright

BOT = r"""
window.__U = {
  pickOne(g) {
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    const p = g.players[g.levelup.playerId ?? 0] || g.players[0];
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i];
      if (!c || c.picked) continue;
      if (g.levelup.isPicked && g.levelup.isPicked(i)) continue;
      if (g.levelup.canSelect && !g.levelup.canSelect(i)) continue;
      if (g._choiceLegal && !g._choiceLegal(p, c)) continue;
      if (g._pickChoice(i) !== false) return true;
    }
    return false;
  },
  loopUntilTide(g) {
    const dt = 1 / 30;
    let guard = 0, picks = 0;
    while (guard++ < 12000 && !g.finished && g.director.time < 150) {
      if (g.levelup && g.levelup.active) { if (this.pickOne(g)) picks++; continue; }
      const p = g.players[0];
      if (p && !p.wreck) {
        const b = g.boss;
        const tx = (b && b.active) ? b.x : g.mapGen.map.center.x;
        const ty = (b && b.active) ? b.y : g.mapGen.map.center.y;
        const dx = tx - p.ship.x, dy = ty - p.ship.y;
        const m = Math.hypot(dx, dy) || 1;
        g.input.channels[0] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: 0, touchId: null };
      }
      g.update(dt);
      if (g.boss && g.boss.active && g.boss.tide && g.boss.state === 'telegraph') break;
    }
    return {
      t: +g.director.time.toFixed(2), mode: g.mode && g.mode.id, picks, guard,
      boss: g.boss && {
        active: g.boss.active, state: g.boss.state, type: g.boss.type, name: g.boss.bossName,
        tide: !!g.boss.tide, trial: !!g.boss.trial, attack: g.boss.attack, hp: +g.boss.hp.toFixed(1),
      },
    };
  },
};
"""


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):  # noqa: A003
        pass


class ThreadedServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def find_chrome():
    for c in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"):
        if pathlib.Path(c).exists():
            return c
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True, help="P18-B1 worktree 路径")
    ap.add_argument("--out", required=True, help="输出 PNG 路径")
    ap.add_argument("--chrome", default=None)
    args = ap.parse_args()

    repo = pathlib.Path(args.repo).resolve()
    out = pathlib.Path(args.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    try:
        commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip()
    except Exception:
        commit = "unknown"

    httpd = ThreadedServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=str(repo)))
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    chrome = args.chrome or find_chrome()
    meta = {"out": out.name, "source_commit": commit, "status": "DRAFT"}
    errs = []
    try:
        with sync_playwright() as pw:
            kw = {"headless": True, "args": ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]}
            if chrome:
                kw["executable_path"] = chrome
            b = pw.chromium.launch(**kw)
            page = b.new_page(viewport={"width": 960, "height": 540}, device_scale_factor=2)
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.goto(f"http://127.0.0.1:{port}/preview.html?seed=scan0&tlm=off", wait_until="load", timeout=120000)
            page.wait_for_function("() => window.__game && window.__game._worldReady", timeout=90000)
            page.add_style_tag(content="#hud{display:none!important}")
            page.evaluate("() => window.__game.running = false")
            page.evaluate(BOT)
            chip = page.evaluate("() => { const m = __game.menu; const c = m._chips.find((x) => x.id === 'mode'); return { x: c.x + c.w / 2, y: c.y + c.h / 2 }; }")
            page.evaluate("() => __game.render()")
            page.mouse.click(chip["x"], chip["y"])
            page.evaluate("() => __game.render()")
            row = page.evaluate("() => { const m = __game.menu; const bi = m._modeItems.findIndex((it) => it.m.id === 'boss_rush'); const r = m._modeRows[bi]; return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }")
            if not row:
                raise RuntimeError("boss_rush row not found (target worktree is not P18-B1)")
            page.mouse.click(row["x"], row["y"])
            page.evaluate("() => __game.render()")
            start = page.evaluate("() => { const m = __game.menu; const b = m.buttons.find((x) => x.id === 'start'); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }")
            page.mouse.click(start["x"], start["y"])
            page.evaluate("() => { const g = __game; if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); } }")
            page.wait_for_function("() => __game.scene === 'game' && __game.players && __game.players.length > 0", timeout=60000)
            page.evaluate("() => { const g = __game; g.sound.update = () => {}; g.sound.play = () => {}; g.running = false; }")
            info = page.evaluate("() => window.__U.loopUntilTide(__game)")
            page.evaluate("() => { __game.render(); }")
            page.screenshot(path=str(out), type="png")
            meta.update({
                "state": info,
                "errors": errs,
                "captured_at": datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="seconds"),
            })
            b.close()
    finally:
        httpd.shutdown()

    (out.parent / (out.stem + ".json")).write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(meta, ensure_ascii=False))
    if errs:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
