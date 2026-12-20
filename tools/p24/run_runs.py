#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24 证据运行器：用真实 js/game.js 的 Game.update（30Hz）在珊瑚礁湖跑局，记录
完整时间轴 / 选牌记录 / 镜头与因果数据。
用法：
  python3 tools/p24/run_runs.py --seed sim11 --arch gunner --out out.json
  python3 tools/p24/run_runs.py --runs sim11:gunner:items:sail,sim2:ram:items:ram --out out.json
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import socket
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parents[2]
HARNESS = "/tools/p24/evidence_harness.html"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server(root: pathlib.Path):
    for _ in range(30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        handler = functools.partial(Quiet, directory=str(root))
        srv = QuietServer(("127.0.0.1", port), handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv, f"http://127.0.0.1:{port}"
    raise RuntimeError("无法启动静态服务")


def launch(pw):
    import shutil
    errors = []
    for exe in [shutil.which(n) for n in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser")] + [
        "/usr/bin/google-chrome", "/usr/bin/chromium",
    ]:
        if not exe:
            continue
        try:
            return pw.chromium.launch(executable_path=exe, headless=True,
                                      args=["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc"])
        except Exception as e:
            errors.append(f"{exe}: {str(e)[:100]}")
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


def parse_runs(spec: str):
    out = []
    for part in spec.split(","):
        part = part.strip()
        if not part:
            continue
        seg = part.split(":")
        seed = seg[0] if len(seg) > 0 and seg[0] else "sim1"
        arch = seg[1] if len(seg) > 1 and seg[1] else "gunner"
        arm = seg[2] if len(seg) > 2 and seg[2] else "items"
        ship = seg[3] if len(seg) > 3 and seg[3] else "sail"
        out.append({"seed": seed, "arch": arch, "noItems": arm == "noitems", "ship": ship})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", default="")
    ap.add_argument("--seed", default="")
    ap.add_argument("--arch", default="gunner")
    ap.add_argument("--arm", default="items")
    ap.add_argument("--ship", default="sail")
    ap.add_argument("--out", required=True)
    ap.add_argument("--root", default=str(ROOT))
    ap.add_argument("--pity-at", type=float, default=None)
    ap.add_argument("--focus", default="", help="window.__focusId")
    ap.add_argument("--style", default="lagoon", help="强制地图模板（默认 lagoon 珊瑚礁湖）")
    args = ap.parse_args()
    if args.pity_at is not None:
        for t in tasks if False else []:
            pass
    if args.runs:
        tasks = parse_runs(args.runs)
    elif args.seed:
        tasks = parse_runs(f"{args.seed}:{args.arch}:{args.arm}:{args.ship}")
    else:
        tasks = parse_runs("sim1:gunner:items:sail,sim2:control:items:sail,sim3:newgear:items:sail,sim4:summon:items:sail,sim5:ram:items:ram")
    if args.pity_at is not None:
        for t in tasks:
            t["pityAt"] = args.pity_at
    for t in tasks:
        t.setdefault("style", args.style)
    root = pathlib.Path(args.root).resolve()
    srv, base = start_server(root)
    from playwright.sync_api import sync_playwright

    results = []
    t0 = time.time()
    with sync_playwright() as pw:
        browser = launch(pw)
        ctx = browser.new_context(viewport={"width": 960, "height": 540})
        page = ctx.new_page()
        page.set_default_timeout(180_000)
        page.goto(f"{base}{HARNESS}", wait_until="load")
        page.wait_for_function("window.__sim && window.__sim.version", timeout=30_000)
        boot = page.evaluate("window.__sim.boot()")
        if not boot.get("ok"):
            raise RuntimeError(f"boot 失败: {boot}")
        if args.focus:
            page.evaluate("(f) => { window.__focusId = f; }", args.focus)
        for task in tasks:
            t1 = time.time()
            try:
                r = page.evaluate("(o) => window.__sim.run(o)", task)
            except Exception as e:
                r = {**task, "ok": False, "error": str(e)}
            r["wallSeconds"] = round(time.time() - t1, 2)
            results.append(r)
            print(f"run {task['seed']}/{task['arch']}/{task['ship']} win={r.get('win')} dur={r.get('duration')} "
                  f"firstUp={r.get('milestones', {}).get('firstUpgradePanel')} "
                  f"firstEvo={r.get('milestones', {}).get('firstEvolve')} err={r.get('error')}")
        ctx.close()
        browser.close()
    srv.shutdown()
    out = {
        "harness": "tools/p24/evidence_harness.html",
        "startedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "elapsedSeconds": round(time.time() - t0, 2),
        "runs": results,
    }
    out_path = pathlib.Path(args.out)
    if not out_path.is_absolute():
        out_path = (root / out_path).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"-> {out_path} ({len(results)} runs, {out['elapsedSeconds']}s)")


if __name__ == "__main__":
    main()
