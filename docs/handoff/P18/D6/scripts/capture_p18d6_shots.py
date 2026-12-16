#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-D6 商店/短视频基线实机截图脚本（只读运行，不改游戏代码）。

用途：
  在仓库当前 main 提交上，用无头 Chromium 打开 preview.html（本地调试垫片），
  真实点击菜单并推进真实游戏逻辑，输出 1920×1080 横屏与 1080×1920 竖屏截图，
  同时写出 capture-manifest.json（commit / 视口 / 状态 / sha256 / 错误列表）。

边界：
  - 不改 js/**、assets/**、project.config.json；只注入 CSS 隐藏 preview.html 的
    开发水印 #hud（不是游戏画面），不使用任何 ?debug= 伪造画面。
  - 只使用预览页已有的调试入口（?auto=1&god=1）与真实鼠标点击；分镜/清单标注
    「main 基线」，P18 新内容（五船规则/狂潮相位/海王试炼/每日潮汐）需在验收
    通过的构建上重拍（见 docs/handoff/P18/D6/04-十条截图清单.md）。
  - 1280×720 在 main@28244a0 已知冷启动报 `gap is not defined`（B1-1 分支已修），
    本脚本因此用 960×540 + dsf=2 产出 1920×1080、540×960 + dsf=2 产出 1080×1920。

复跑：
  python3 docs/handoff/P18/D6/scripts/capture_p18d6_shots.py --out docs/handoff/P18/D6/screenshots/main-<short>
  可用环境变量 CHROME_PATH 指定 Chromium/Chrome 可执行文件。
"""
from __future__ import annotations

import argparse
import functools
import hashlib
import http.server
import json
import os
import pathlib
import socketserver
import struct
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone, timedelta

from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parents[5]
TZ = timezone(timedelta(hours=8))

# preview.html 的调试水印，不属于游戏画面
HIDE_PREVIEW_HUD = "#hud{display:none!important}"

DRIVER_JS = r"""
window.__D6 = {
  _steer(g, tx, ty) {
    const p = g.players && g.players[0];
    if (!p || p.wreck) return;
    const s = p.ship;
    const dx = tx - s.x, dy = ty - s.y;
    const m = Math.hypot(dx, dy) || 1;
    g.input.channels[0] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: 0, touchId: null };
  },
  pickAll(g) {
    let n = 0;
    while (g.levelup && g.levelup.active && n < 8) {
      g._pickChoice(0);
      n += 1;
    }
    return n;
  },
  advanceTo(g, seconds) {
    const dt = 1 / 30;
    let guard = 0;
    while (g.director.time < seconds && !g.finished && guard++ < 12000) {
      if (g.levelup && g.levelup.active) { this.pickAll(g); continue; }
      const p = g.players && g.players[0];
      if (p && !p.wreck) {
        const c = g.mapGen.map.center;
        this._steer(g, c.x, c.y);
      }
      g.update(dt);
    }
    return { t: +g.director.time.toFixed(2), level: g.players[0].level, hp: g.players[0].ship.hp,
             fish: g.fishSchool.fishes.length, finished: g.finished };
  },
  advanceToLevelup(g) {
    const dt = 1 / 30;
    let guard = 0;
    while (guard++ < 1200) {
      if (g.levelup && g.levelup.active) break;
      const p = g.players && g.players[0];
      if (p && !p.wreck) {
        const c = g.mapGen.map.center;
        this._steer(g, c.x, c.y);
      }
      g.update(dt);
    }
    // 让卡面入场动画走完（0.36s），否则截图只剩背景
    if (g.levelup && g.levelup.active) {
      for (let i = 0; i < 24; i++) g.update(dt);
    }
    return { t: +g.director.time.toFixed(2), active: !!(g.levelup && g.levelup.active),
             choices: ((g.levelup && g.levelup.choices) || []).map((c) => ({
               id: c && c.id, name: c && c.name, rarity: c && c.rarity,
             })).filter((c) => c.id || c.name) };
  },
  advanceToBossTelegraph(g, minTime = 165.6) {
    const dt = 1 / 30;
    let guard = 0;
    while (guard++ < 8000) {
      if (g.finished) break;
      if (g.levelup && g.levelup.active) { this.pickAll(g); continue; }
      const p = g.players && g.players[0];
      if (p && !p.wreck) {
        const b = g.boss;
        const tx = (b && b.active && !b.killed) ? b.x : g.mapGen.map.center.x;
        const ty = (b && b.active && !b.killed) ? b.y : g.mapGen.map.center.y;
        this._steer(g, tx, ty);
      }
      g.update(dt);
      if (g.director.time >= minTime && g.boss && g.boss.active && g.boss.state === 'telegraph') break;
    }
    const b = g.boss || {};
    return { t: +g.director.time.toFixed(2), boss: {
      active: !!b.active, state: b.state, type: b.type, name: b.bossName, hp: b.hp, maxHp: b.maxHp,
    }, finished: g.finished };
  },
  advanceToResult(g) {
    const dt = 1 / 30;
    let guard = 0;
    while (!g.finished && guard++ < 3000) {
      if (g.levelup && g.levelup.active) { this.pickAll(g); continue; }
      const p = g.players && g.players[0];
      if (p && !p.wreck) {
        const c = g.mapGen.map.center;
        this._steer(g, c.x, c.y);
      }
      g.update(dt);
    }
    for (let i = 0; i < 45; i++) {
      if (g.scene === 'result' && g.result) g.result.update(1 / 30);
    }
    return { t: +g.director.time.toFixed(2), finished: g.finished, scene: g.scene };
  },
  freeze(g) {
    g.running = false;
    if (typeof g.render === 'function') g.render();
  },
};
"""


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):  # noqa: A003
        pass


class ThreadedServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def start_server(root: pathlib.Path):
    handler = functools.partial(QuietHandler, directory=str(root))
    httpd = ThreadedServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f"http://127.0.0.1:{port}"


def git_head(repo: pathlib.Path):
    sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip()
    short = sha[:7]
    dirty = subprocess.check_output(["git", "status", "--porcelain"], cwd=repo, text=True).strip()
    return sha, short, dirty


def find_chrome():
    env = os.environ.get("CHROME_PATH")
    cands = [env] if env else []
    cands += [
        "/opt/google/chrome/chrome",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
    ]
    for c in cands:
        if c and pathlib.Path(c).exists():
            return c
    return None


def png_size(path: pathlib.Path):
    with open(path, "rb") as f:
        head = f.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"not png: {path}")
    w, h = struct.unpack(">II", head[16:24])
    return w, h


def sha256_file(path: pathlib.Path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def new_page(browser, url, w, h, dsf, errors):
    page = browser.new_page(viewport={"width": w, "height": h}, device_scale_factor=dsf)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.goto(url, wait_until="load", timeout=120000)
    page.wait_for_function("() => !!window.__game", timeout=60000)
    page.add_style_tag(content=HIDE_PREVIEW_HUD)
    page.evaluate(DRIVER_JS)
    return page


def settle(page, ms=450):
    page.wait_for_timeout(ms)


def capture_menu(browser, base, out, name, w, h, dsf, errors):
    page = new_page(browser, f"{base}/preview.html", w, h, dsf, errors)
    page.wait_for_function("() => window.__game && window.__game.scene === 'menu' && window.__game.menu", timeout=60000)
    settle(page, 1800)
    info = page.evaluate("""() => {
      const g = window.__game, m = g.menu;
      return { scene: g.scene, ships: m.ships.map((s) => ({ id: s.id, name: s.name })),
               modes: m.modes.map((x) => ({ id: x.id, name: x.name })),
               size: [m.vw, m.vh] };
    }""")
    page.evaluate("() => window.__D6.freeze(window.__game)")
    page.screenshot(path=str(out / name), type="png")
    page.close()
    return info


def capture_shipviewer(browser, base, out, name, w, h, dsf, errors):
    page = new_page(browser, f"{base}/preview.html", w, h, dsf, errors)
    page.wait_for_function("() => window.__game && window.__game.scene === 'menu'", timeout=60000)
    settle(page, 1800)
    chip = page.evaluate("() => { const m = window.__game.menu; const c = (m._chips || []).find((x) => x.id === 'ship'); return c && { x: c.x + c.w / 2, y: c.y + c.h / 2 }; }")
    if not chip:
        raise RuntimeError("ship chip not found")
    page.mouse.click(chip["x"], chip["y"])
    settle(page, 500)
    info = page.evaluate("""() => {
      const g = window.__game, m = g.menu;
      return { scene: g.scene, showShipViewer: !!m.showShipViewer,
               ships: m.ships.map((s) => ({ id: s.id, name: s.name, desc: s.desc, locked: !!s.locked })) };
    }""")
    page.evaluate("() => window.__D6.freeze(window.__game)")
    page.screenshot(path=str(out / name), type="png")
    page.close()
    return info


def capture_modes(browser, base, out, name, w, h, dsf, errors):
    page = new_page(browser, f"{base}/preview.html", w, h, dsf, errors)
    page.wait_for_function("() => window.__game && window.__game.scene === 'menu'", timeout=60000)
    settle(page, 1800)
    chip = page.evaluate("() => { const m = window.__game.menu; const c = (m._chips || []).find((x) => x.id === 'mode'); return c && { x: c.x + c.w / 2, y: c.y + c.h / 2 }; }")
    if not chip:
        raise RuntimeError("mode chip not found")
    page.mouse.click(chip["x"], chip["y"])
    settle(page, 500)
    info = page.evaluate("""() => {
      const g = window.__game, m = g.menu;
      return { scene: g.scene, showModes: !!m.showModes,
               items: (m._modeItems || []).map((it) => m.modes[it.i] && { id: m.modes[it.i].id, name: m.modes[it.i].name, desc: m.modes[it.i].desc }) };
    }""")
    page.evaluate("() => window.__D6.freeze(window.__game)")
    page.screenshot(path=str(out / name), type="png")
    page.close()
    return info


def capture_menu_panel(browser, base, out, name, w, h, dsf, errors, button_id, state_key):
    page = new_page(browser, f"{base}/preview.html", w, h, dsf, errors)
    page.wait_for_function("() => window.__game && window.__game.scene === 'menu'", timeout=60000)
    settle(page, 1800)
    btn = page.evaluate("""(id) => { const m = window.__game.menu; const b = (m.buttons || []).find((x) => x.id === id); return b && { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }""", button_id)
    if not btn:
        raise RuntimeError(f"menu button not found: {button_id}")
    page.mouse.click(btn["x"], btn["y"])
    settle(page, 700)
    info = page.evaluate("""(key) => { const g = window.__game, m = g.menu; return { scene: g.scene, [key]: !!m[key] }; }""", state_key)
    if state_key == "showCodex":
        page.wait_for_timeout(500)
    page.evaluate("() => window.__D6.freeze(window.__game)")
    page.screenshot(path=str(out / name), type="png")
    page.close()
    return info


def capture_world(browser, base, out, name, w, h, dsf, errors):
    page = new_page(browser, f"{base}/preview.html", w, h, dsf, errors)
    page.wait_for_function("() => window.__game && window.__game.scene === 'menu'", timeout=60000)
    settle(page, 1800)
    btn = page.evaluate("() => { const m = window.__game.menu; const b = (m.buttons || []).find((x) => x.id === 'world'); return b && { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }")
    page.mouse.click(btn["x"], btn["y"])
    settle(page, 1400)
    info = page.evaluate("() => ({ scene: window.__game.scene })")
    page.evaluate("() => window.__D6.freeze(window.__game)")
    page.screenshot(path=str(out / name), type="png")
    page.close()
    return info


def capture_run(browser, base, out, name, w, h, dsf, errors, mode, ship="sail"):
    q = f"auto=1&god=1&ship={ship}" if ship else "auto=1&god=1"
    page = new_page(browser, f"{base}/preview.html?{q}", w, h, dsf, errors)
    page.wait_for_function("() => window.__game && window.__game.scene === 'game' && window.__game.players && window.__game.players.length > 0", timeout=90000)
    settle(page, 600)
    page.evaluate(DRIVER_JS)
    page.evaluate("() => { window.__game.running = false; }")
    if mode == "levelup":
        info = page.evaluate("() => window.__D6.advanceToLevelup(window.__game)")
    elif mode == "combat":
        info = page.evaluate("() => window.__D6.advanceTo(window.__game, 24)")
    elif mode == "boss":
        info = page.evaluate("() => window.__D6.advanceToBossTelegraph(window.__game)")
    elif mode == "result":
        info = page.evaluate("() => window.__D6.advanceToResult(window.__game)")
    else:
        raise ValueError(mode)
    page.evaluate("() => window.__D6.freeze(window.__game)")
    page.wait_for_timeout(80)
    page.screenshot(path=str(out / name), type="png")
    page.close()
    return info


def main():
    ap = argparse.ArgumentParser(description="P18-D6 main 基线实机截图")
    ap.add_argument("--out", default=None, help="输出目录（默认 docs/handoff/P18/D6/screenshots/main-<short>）")
    ap.add_argument("--chrome", default=None, help="Chrome/Chromium 路径（默认自动探测）")
    ap.add_argument("--only", default=None, help="只跑指定 shot id（调试用）")
    args = ap.parse_args()

    sha, short, dirty = git_head(REPO)
    out = pathlib.Path(args.out) if args.out else (REPO / "docs/handoff/P18/D6/screenshots" / f"main-{short}")
    if not out.is_absolute():
        out = (REPO / out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    chrome = args.chrome or find_chrome()

    httpd, base = start_server(REPO)
    started = datetime.now(TZ)
    manifest = {
        "task": "P18-D6",
        "status": "DRAFT",
        "note": "main 基线实机截图；P18 新内容（五船规则/狂潮相位/海王试炼/每日潮汐）不在此构建，需在验收通过的构建上重拍并写入完整 SHA。",
        "repo_commit": sha,
        "commit_short": short,
        "worktree_dirty_at_capture": bool(dirty),
        "captured_at": started.isoformat(timespec="seconds"),
        "chrome": chrome or "playwright-default",
        "viewport_note": "1920x1080 = 960x540 CSS + dsf 2；1080x1920 = 540x960 CSS + dsf 2（规避 main 1280+ 的 gap is not defined）",
        "shots": [],
        "errors": [],
    }

    jobs = [
        ("SC-01-menu-1920x1080", "menu", dict(w=960, h=540, dsf=2)),
        ("SC-01-menu-1080x1920", "menu", dict(w=540, h=960, dsf=2)),
        ("SC-02-shipviewer-1920x1080", "shipviewer", dict(w=960, h=540, dsf=2)),
        ("SC-02-shipviewer-1080x1920", "shipviewer", dict(w=540, h=960, dsf=2)),
        ("SC-03-combat-sail-1920x1080", "combat", dict(w=960, h=540, dsf=2)),
        ("SC-03-combat-sail-1080x1920", "combat", dict(w=540, h=960, dsf=2)),
        ("SC-04-levelup-1920x1080", "levelup", dict(w=960, h=540, dsf=2)),
        ("SC-05-boss-telegraph-1920x1080", "boss", dict(w=960, h=540, dsf=2)),
        ("SC-06-modes-1920x1080", "modes", dict(w=960, h=540, dsf=2)),
        ("SC-06-modes-1080x1920", "modes", dict(w=540, h=960, dsf=2)),
        ("SC-07-result-1920x1080", "result", dict(w=960, h=540, dsf=2)),
        ("SC-08-daily-goals-1920x1080", "daily", dict(w=960, h=540, dsf=2)),
        ("SC-09-world-1920x1080", "world", dict(w=960, h=540, dsf=2)),
        ("SC-10-codex-1920x1080", "codex", dict(w=960, h=540, dsf=2)),
    ]

    try:
        with sync_playwright() as pw:
            launch_kwargs = {"headless": True, "args": ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]}
            if chrome:
                launch_kwargs["executable_path"] = chrome
            browser = pw.chromium.launch(**launch_kwargs)
            for name, kind, vp in jobs:
                sid = name.split("-")[0] + "-" + name.split("-")[1]
                if args.only and not (name.startswith(args.only) or sid == args.only):
                    continue
                t0 = time.time()
                errors = []
                if kind == "menu":
                    state = capture_menu(browser, base, out, name + ".png", errors=errors, **vp)
                elif kind == "shipviewer":
                    state = capture_shipviewer(browser, base, out, name + ".png", errors=errors, **vp)
                elif kind == "modes":
                    state = capture_modes(browser, base, out, name + ".png", errors=errors, **vp)
                elif kind == "daily":
                    state = capture_menu_panel(browser, base, out, name + ".png", errors=errors, button_id="daily", state_key="showDaily", **vp)
                elif kind == "codex":
                    state = capture_menu_panel(browser, base, out, name + ".png", errors=errors, button_id="codex", state_key="showCodex", **vp)
                elif kind == "world":
                    state = capture_world(browser, base, out, name + ".png", errors=errors, **vp)
                elif kind in ("combat", "levelup", "boss", "result"):
                    state = capture_run(browser, base, out, name + ".png", errors=errors, mode=kind, **vp)
                else:
                    raise ValueError(kind)
                f = out / (name + ".png")
                w, h = png_size(f)
                rec = {
                    "file": f.name,
                    "kind": kind,
                    "width": w,
                    "height": h,
                    "bytes": f.stat().st_size,
                    "sha256": sha256_file(f),
                    "seconds": round(time.time() - t0, 1),
                    "errors": errors,
                    "state": state,
                }
                manifest["shots"].append(rec)
                manifest["errors"].extend(errors)
                print(f"[D6] {f.name} {w}x{h} {rec['bytes']}B {rec['seconds']}s errors={len(errors)}", flush=True)
            browser.close()
    finally:
        httpd.shutdown()

    manifest["finished_at"] = datetime.now(TZ).isoformat(timespec="seconds")
    (out / "capture-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[D6] manifest -> {out / 'capture-manifest.json'} ({len(manifest['shots'])} shots, errors={len(manifest['errors'])})")
    if manifest["errors"]:
        sys.exit(2)


if __name__ == "__main__":
    main()
