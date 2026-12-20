#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22Q-INT C 级定向 10 局样本：对每个目标卡/进化强制偏好（window.__focusId），
用真实 js/game.js 的 Game.update 跑 10 局，记录是否被选到、构筑与结果。
用法：python3 tools/p22q/run_c_samples.py --out docs/review/p22q/14/evidence/c-samples.json
"""
from __future__ import annotations
import argparse, functools, http.server, json, multiprocessing as mp, pathlib, socket, threading, time

ROOT = pathlib.Path(__file__).resolve().parents[2]
HARNESS = "/tools/p22q/evidence_harness.html"
ITEMS = [
    ("net", "control"), ("depthcharge", "gunner"),
    ("whaleoil", "control"), ("tether", "control"), ("trawl", "control"),
    ("evolveMineBranch", "control"), ("evolveDepthcharge", "gunner"),
    ("evolveBroadsideBranch", "newgear"), ("evolveLightning", "gunner"),
    ("evolveBeaconBranch", "control"), ("evolveCharge", "ram"),
    ("evolveChargeBranch", "ram"), ("evolveDolphinBranch", "summon"),
    ("evolveCleaver", "ram"), ("evolveRicochet", "control"),
]
EVO_NAME = {
    "evolveMineBranch": "迎潮猎雷", "evolveDepthcharge": "连环震爆",
    "evolveBroadsideBranch": "裂浪重炮", "evolveLightning": "风暴之心",
    "evolveBeaconBranch": "猎潮灯塔", "evolveCharge": "破城冲角",
    "evolveChargeBranch": "回旋冲角", "evolveDolphinBranch": "破浪箭豚",
    "evolveCleaver": "回澜斩", "evolveRicochet": "裂潮轮刃",
}

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address): pass

def start_server():
    for _ in range(30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
        h = functools.partial(Quiet, directory=str(ROOT))
        srv = QuietServer(("127.0.0.1", port), h)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv, f"http://127.0.0.1:{port}"
    raise RuntimeError("no server")

def launch(pw):
    for ch in ("chrome", "msedge", None):
        try:
            return pw.chromium.launch(channel=ch, headless=True, args=["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc"])
        except Exception:
            pass
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])

def worker(chunk, base_url):
    from playwright.sync_api import sync_playwright
    out = []
    with sync_playwright() as pw:
        b = launch(pw)
        ctx = b.new_context(viewport={"width": 960, "height": 540})
        page = ctx.new_page(); page.set_default_timeout(180_000)
        page.goto(f"{base_url}{HARNESS}", wait_until="load")
        page.wait_for_function("window.__sim && window.__sim.version", timeout=30_000)
        boot = page.evaluate("window.__sim.boot()")
        if not boot.get("ok"): raise RuntimeError(str(boot))
        for i, t in enumerate(chunk):
            if i > 0 and i % 12 == 0:
                ctx.close(); ctx = b.new_context(viewport={"width": 960, "height": 540})
                page = ctx.new_page(); page.set_default_timeout(180_000)
                page.goto(f"{base_url}{HARNESS}", wait_until="load")
                page.wait_for_function("window.__sim && window.__sim.version", timeout=30_000)
                page.evaluate("window.__sim.boot()")
            page.evaluate("(f) => { window.__focusId = f; }", t["focus"])
            try:
                r = page.evaluate("(o) => window.__sim.run(o)", t)
            except Exception as e:
                r = {**t, "ok": False, "error": str(e)}
            focus = t["focus"]
            if focus.startswith("evolve"):
                want = EVO_NAME.get(focus, focus)
                picked = want in (r.get("evoNames") or [])
            else:
                picked = bool((r.get("weapons") or {}).get(focus) or (r.get("passives") or {}).get(focus))
            r["focus"] = focus; r["focusedPicked"] = picked
            r["pickIds"] = [p.get("id") for p in (r.get("pickLog") or []) if p.get("id")]
            out.append(r)
        ctx.close(); b.close()
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--seeds", default="sim1,sim2,sim3,sim4,sim5,sim6,sim7,sim8,sim9,sim10")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--items", default="")
    ap.add_argument("--arm", default="items")
    args = ap.parse_args()
    seeds = [s.strip() for s in args.seeds.split(",") if s.strip()]
    items = ITEMS
    if args.items:
        want = {x.strip() for x in args.items.split(",") if x.strip()}
        items = [(f, a) for f, a in ITEMS if f in want]
    tasks = []
    for focus, arch in items:
        for seed in seeds:
            tasks.append({"focus": focus, "seed": seed, "arch": arch, "noItems": args.arm == "noitems", "ship": "sail"})
    srv, base = start_server()
    chunks = [tasks[i::args.workers] for i in range(args.workers)]
    t0 = time.time()
    results = []
    try:
        ctx = mp.get_context("fork") if hasattr(mp, "get_context") else mp.get_context()
        with ctx.Pool(processes=len(chunks)) as pool:
            futs = [pool.apply_async(worker, (c, base)) for c in chunks]
            for f in futs:
                results.extend(f.get(timeout=3600))
    finally:
        srv.shutdown()
    order = {(t["focus"], t["seed"]): i for i, t in enumerate(tasks)}
    results.sort(key=lambda r: order.get((r.get("focus"), r.get("seed")), 99999))
    summary = {}
    for focus, arch in items:
        rs = [r for r in results if r.get("focus") == focus]
        ok = [r for r in rs if r.get("ok")]
        picked = [r for r in ok if r.get("focusedPicked")]
        summary[focus] = {
            "arch": arch, "n": len(rs), "ok": len(ok),
            "picked": len(picked), "pickedRate": round(100.0 * len(picked) / max(1, len(ok)), 1),
            "wins": sum(1 for r in ok if r.get("win")),
            "sampleDuration": round(sum(r.get("duration") or 0 for r in ok) / max(1, len(ok)), 1),
            "seeds": [r.get("seed") for r in picked][:10],
        }
    out = {"generatedAt": time.strftime("%Y-%m-%d %H:%M:%S"), "elapsedSeconds": round(time.time() - t0, 1),
           "harness": HARNESS, "seeds": seeds, "summary": summary, "runs": results}
    path = pathlib.Path(args.out)
    if not path.is_absolute(): path = (ROOT / path).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    print(f"-> {path} ({len(results)} runs, {out['elapsedSeconds']}s)")
if __name__ == "__main__":
    main()
