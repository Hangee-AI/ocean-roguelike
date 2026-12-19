#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""怒潮孤帆 · 可复跑的 648 局仿真驱动（P18-D2）。

口径（与 docs/制作手册.md §5.2 一致）：
  - 81 个种子：sim1..sim81
  - 4 个流派：gunner / summon / control / newgear
  - 2 个臂：items（有道具，maxCarry=2）/ noitems（无道具，maxCarry=0）
  - 合计 648 局，全部跑真实 js/game.js 的 Game.update（30Hz），不渲染、不落盘。

用法：
  python3 tools/sim/run_sim.py --tag base --out tools/sim/results/results-base.json
  python3 tools/sim/run_sim.py --tag smoke --seeds 1-2 --arms items --arch gunner --workers 1
  python3 tools/sim/run_sim.py --summarize-only --out tools/sim/results/results-base.json

退出码：0 全部完成；1 存在失败/错误。
"""
from __future__ import annotations

import argparse
import functools
import hashlib
import http.server
import json
import multiprocessing as mp
import os
import pathlib
import platform
import shutil
import socket
import statistics
import subprocess
import sys
import threading
import time
import traceback

ROOT = pathlib.Path(__file__).resolve().parents[5]
HARNESS = "/tools/sim/harness.html"
SIM_VERSION = "p18-d2-sim-1"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server():
    """在父进程起静态服务（子进程通过 127.0.0.1 访问）。"""
    last = None
    for _ in range(30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        handler = functools.partial(QuietHandler, directory=str(ROOT))
        srv = QuietServer(("127.0.0.1", port), handler)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        return srv, f"http://127.0.0.1:{port}"
    raise RuntimeError(f"无法启动静态服务: {last}")


def resolve_chrome_candidates():
    """按环境变量 → PATH → 常见安装路径返回可执行文件候选（不写死本机绝对路径）。"""
    out = []
    for env in ("PW_CHROME", "CHROME_PATH", "PUPPETEER_EXECUTABLE_PATH"):
        v = os.environ.get(env)
        if v and os.path.isfile(v):
            out.append(v)
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
                 "chrome", "msedge", "microsoft-edge"):
        p = shutil.which(name)
        if p and p not in out:
            # trae-browser 之类的托管壳不是真实 Chrome，过滤掉
            try:
                real = os.path.realpath(p)
                if "trae-browser" in real or "trae-browser" in p:
                    continue
            except Exception:
                pass
            out.append(p)
    for p in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium",
              "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge",
              "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"):
        if os.path.isfile(p) and p not in out:
            out.append(p)
    return out


def launch_browser(pw):
    """返回 (browser, label)。优先真实 Chrome/Edge，其次 Playwright 自带浏览器。"""
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc"]
    errors = []
    for path in resolve_chrome_candidates():
        try:
            b = pw.chromium.launch(executable_path=path, headless=True, args=args)
            return b, path
        except Exception as e:
            errors.append(f"exe {path}: {str(e)[:120]}")
    for channel in ("msedge", "chrome", None):
        try:
            b = pw.chromium.launch(channel=channel, headless=True, args=args)
            return b, channel or "bundled-chromium"
        except Exception as e:
            errors.append(f"channel {channel}: {str(e)[:120]}")
    raise RuntimeError("无法启动浏览器: " + " | ".join(errors))


def manifest_sha256():
    """js/** + 仿真驱动文件的联合哈希，作为模拟器版本指纹。"""
    h = hashlib.sha256()
    files = []
    for p in sorted((ROOT / "js").rglob("*.js")):
        files.append(p)
    for p in sorted((ROOT / "tools" / "sim").glob("*")):
        if p.is_file() and p.suffix in (".html", ".py") and p.name not in (
            "run_sim.py", "report648.py", "compare648.py",
        ):
            files.append(p)
    for p in files:
        rel = p.relative_to(ROOT).as_posix()
        h.update(rel.encode("utf-8"))
        h.update(b"\0")
        h.update(p.read_bytes())
    return h.hexdigest(), [p.relative_to(ROOT).as_posix() for p in files]


def git_info():
    def run(args):
        try:
            r = subprocess.run(["git"] + args, cwd=ROOT, capture_output=True, text=True, timeout=10)
            return r.stdout.strip() if r.returncode == 0 else ""
        except Exception:
            return ""
    return {"head": run(["rev-parse", "HEAD"]), "branch": run(["rev-parse", "--abbrev-ref", "HEAD"]),
            "dirty": bool(run(["status", "--porcelain"]))}


def worker_init():
    global _PW, _BROWSER, _BROWSER_LABEL
    from playwright.sync_api import sync_playwright
    _PW = sync_playwright().start()
    _BROWSER, _BROWSER_LABEL = launch_browser(_PW)


def worker_run(chunk, base_url, reload_every=24, flags_json="{}"):
    """一个 worker 顺序处理一批 run；每 reload_every 局重载页面避免渲染进程内存膨胀。"""
    from playwright.sync_api import sync_playwright  # noqa: F401
    out = []
    info = None
    page = None
    ctx = None
    page_loads = 0
    t0 = time.time()

    def open_page():
        nonlocal page, ctx, page_loads, info
        if ctx is not None:
            try:
                ctx.close()
            except Exception:
                pass
        ctx = _BROWSER.new_context(viewport={"width": 960, "height": 540})
        ctx.add_init_script(f"window.__calFlags = {flags_json};")
        page = ctx.new_page()
        page.set_default_timeout(180_000)
        page.goto(f"{base_url}{HARNESS}", wait_until="load")
        page.wait_for_function("window.__sim && window.__sim.version", timeout=30_000)
        boot = page.evaluate("window.__sim.boot()")
        if not boot.get("ok"):
            raise RuntimeError(f"harness boot 失败: {boot}")
        info = page.evaluate("window.__sim.info()")
        page_loads += 1

    try:
        open_page()
        for i, task in enumerate(chunk):
            if i > 0 and reload_every and i % reload_every == 0:
                open_page()
            try:
                r = page.evaluate("""(opts) => window.__sim.run(opts)""", task)
            except Exception as e:
                r = {**task, "ok": False, "error": f"evaluate: {e}", "errs": []}
            r["worker_browser"] = _BROWSER_LABEL
            out.append(r)
    except Exception as e:
        out.append({"task_error": str(e), "trace": traceback.format_exc()[-1000:],
                    "pending": len(chunk) - len(out)})
    finally:
        try:
            if ctx is not None:
                ctx.close()
        except Exception:
            pass
        try:
            _BROWSER.close()
        except Exception:
            pass
    return {"results": out, "info": info, "browser": _BROWSER_LABEL,
            "page_loads": page_loads, "seconds": round(time.time() - t0, 2)}


def chunk_tasks(tasks, workers):
    """按交错序号切块，保证各 worker 的种子/流派分布均衡。"""
    chunks = [[] for _ in range(workers)]
    for i, t in enumerate(tasks):
        chunks[i % workers].append(t)
    return [c for c in chunks if c]


def median(vals):
    vals = [v for v in vals if v is not None]
    return round(statistics.median(vals), 2) if vals else None


def mean(vals):
    vals = [v for v in vals if v is not None]
    return round(sum(vals) / len(vals), 2) if vals else None


def summarize(raw, meta=None):
    runs = [r for r in raw if not r.get("task_error")]
    meta = meta or {}
    def per_arm(arm):
        rs = [r for r in runs if r.get("arm") == arm]
        wins = sum(1 for r in rs if r.get("win"))
        losses = [r for r in rs if not r.get("win")]
        by_arch = {}
        for a in ("gunner", "summon", "control", "newgear"):
            ar = [r for r in rs if r.get("arch") == a]
            if ar:
                by_arch[a] = {
                    "n": len(ar),
                    "wins": sum(1 for r in ar if r.get("win")),
                    "winRate": round(100.0 * sum(1 for r in ar if r.get("win")) / len(ar), 1),
                }
        causes = {}
        for r in losses:
            k = r.get("causeKey") or "unknown"
            causes[k] = causes.get(k, 0) + 1
        top5 = sorted(causes.items(), key=lambda x: (-x[1], x[0]))[:5]
        panel_hist = {}
        choice_hist = {}
        for r in rs:
            for k, v in (r.get("panelHist") or {}).items():
                panel_hist[str(k)] = panel_hist.get(str(k), 0) + v
            for k, v in (r.get("panelChoicesHist") or {}).items():
                choice_hist[str(k)] = choice_hist.get(str(k), 0) + v
        combos = {}
        for r in rs:
            for k, v in (r.get("itemCombos") or {}).items():
                combos[k] = combos.get(k, 0) + v
        # 构筑组合
        def core_key(r):
            w = sorted((r.get("weapons") or {}).keys())
            ev = sorted(r.get("evoNames") or [])
            return "|".join(w) + ("::" + "+".join(ev) if ev else "")
        def full_key(r):
            w = sorted(f"{k}:{v}" for k, v in (r.get("weapons") or {}).items())
            ev = sorted(r.get("evoNames") or [])
            return "|".join(w) + "::" + "+".join(ev)
        core_sets = {core_key(r) for r in rs}
        full_sets = {full_key(r) for r in rs}
        return {
            "n": len(rs),
            "wins": wins,
            "winRate": round(100.0 * wins / len(rs), 1) if rs else None,
            "byArch": by_arch,
            "archRangePp": (round(max(v["winRate"] for v in by_arch.values()) -
                                  min(v["winRate"] for v in by_arch.values()), 1)
                            if by_arch else None),
            "firstLevelAt": {
                "mean": mean([r.get("firstLevelAt") for r in rs]),
                "median": median([r.get("firstLevelAt") for r in rs]),
                "n": sum(1 for r in rs if r.get("firstLevelAt") is not None),
            },
            "firstPanelAt": {
                "mean": mean([r.get("firstPanelAt") for r in rs]),
                "median": median([r.get("firstPanelAt") for r in rs]),
            },
            "firstEvoAt": {
                "mean": mean([r.get("firstEvoAt") for r in rs]),
                "median": median([r.get("firstEvoAt") for r in rs]),
                "hit": sum(1 for r in rs if r.get("firstEvoAt") is not None),
            },
            "deaths": {
                "totalLosses": len(losses),
                "top5": [{"causeKey": k, "count": v,
                          "shareOfLosses": round(100.0 * v / len(losses), 1) if losses else None}
                         for k, v in top5],
                "byCause": dict(sorted(causes.items(), key=lambda x: (-x[1], x[0]))),
                "before160s": sum(1 for r in losses if (r.get("duration") or 0) < 160),
                "before160sShare": (round(100.0 * sum(1 for r in losses if (r.get("duration") or 0) < 160) / len(losses), 1)
                                    if losses else None),
            },
            "panel": {
                "meanPanelsPerLevel": mean([r.get("panelsPerLevel") for r in rs]),
                "medianPanelsPerLevel": median([r.get("panelsPerLevel") for r in rs]),
                "meanPicksPerLevel": mean([r.get("picksPerLevel") for r in rs]),
                "medianPicksPerLevel": median([r.get("picksPerLevel") for r in rs]),
                "panelHist": panel_hist,
                "panelChoicesHist": choice_hist,
                "meanPanels": mean([r.get("panels") for r in rs]),
                "meanPicks": mean([r.get("picks") for r in rs]),
            },
            "builds": {
                "uniqueCoreBuilds": len(core_sets),
                "uniqueFullBuilds": len(full_sets),
                "runsWithEvo": sum(1 for r in rs if (r.get("evolutions") or 0) > 0),
                "runsWith2Evo": sum(1 for r in rs if (r.get("evolutions") or 0) >= 2),
                "meanEvolutions": mean([r.get("evolutions") for r in rs]),
                "itemCombos": dict(sorted(combos.items(), key=lambda x: (-x[1], x[0]))),
                "runsWithItemCombo": sum(1 for r in rs if r.get("itemCombos")),
            },
            "meanLevel": mean([r.get("level") for r in rs]),
            "meanDuration": mean([r.get("duration") for r in rs]),
            "mapStyles": sorted({r.get("mapStyle") for r in rs if r.get("mapStyle")}),
        }

    arms = {a: per_arm(a) for a in ("items", "noitems") if any(r.get("arm") == a for r in runs)}
    gap = None
    if "items" in arms and "noitems" in arms:
        gap = round(arms["items"]["winRate"] - arms["noitems"]["winRate"], 1)
    all_core = set()
    for r in runs:
        w = sorted((r.get("weapons") or {}).keys())
        ev = sorted(r.get("evoNames") or [])
        all_core.add("|".join(w) + ("::" + "+".join(ev) if ev else ""))
    return {
        "simVersion": SIM_VERSION,
        "meta": meta,
        "totalRuns": len(runs),
        "errors": sum(1 for r in raw if r.get("task_error") or not r.get("ok")),
        "arms": arms,
        "dependencyGapPp": gap,
        "uniqueCoreBuildsAll": len(all_core),
        "errorsSample": [{"task": r.get("task_error"), "error": r.get("error")}
                         for r in raw if r.get("task_error") or not r.get("ok")][:5],
    }


def build_seeds(spec, count):
    if spec:
        out = []
        for part in spec.split(","):
            part = part.strip()
            if not part:
                continue
            if "-" in part and all(x.isdigit() for x in part.split("-", 1)):
                a, b = [int(x) for x in part.split("-", 1)]
                out.extend(f"sim{i}" for i in range(a, b + 1))
            elif part.isdigit():
                out.append(f"sim{int(part)}")
            else:
                out.append(part)
        return out
    return [f"sim{i}" for i in range(1, count + 1)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", default="run")
    ap.add_argument("--out", default="")
    ap.add_argument("--seeds", default="", help="种子列表/区间，如 1-81 或 sim1,sim2；默认 1-81")
    ap.add_argument("--seed-count", type=int, default=81)
    ap.add_argument("--arms", default="items,noitems")
    ap.add_argument("--arch", default="all")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--reload-every", type=int, default=24)
    ap.add_argument("--max-runs", type=int, default=0)
    ap.add_argument("--summarize-only", action="store_true")
    ap.add_argument("--flags", default="{}")
    args = ap.parse_args()

    out_path = pathlib.Path(args.out) if args.out else (ROOT / "tools" / "sim" / "results" / f"results-{args.tag}.json")
    if not out_path.is_absolute():
        out_path = (ROOT / out_path).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if args.summarize_only:
        data = json.loads(out_path.read_text(encoding="utf-8"))
        summ = summarize(data["results"], data.get("meta", {}))
        sp = out_path.with_name("summary-" + out_path.name)
        sp.write_text(json.dumps(summ, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps(summ, ensure_ascii=False, indent=2))
        return 0

    seeds = build_seeds(args.seeds, args.seed_count)
    arms = [a.strip() for a in args.arms.split(",") if a.strip()]
    archs = (["gunner", "summon", "control", "newgear"] if args.arch == "all"
             else [a.strip() for a in args.arch.split(",") if a.strip()])
    tasks = []
    for arm in arms:
        for arch in archs:
            for seed in seeds:
                tasks.append({"seed": seed, "arch": arch, "noItems": arm == "noitems", "arm": arm})
    if args.max_runs > 0:
        tasks = tasks[:args.max_runs]
    srv, base = start_server()
    t0 = time.time()
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    print(f"[sim] version={SIM_VERSION} tasks={len(tasks)} seeds={len(seeds)} archs={len(archs)} arms={arms} workers={args.workers}")
    print(f"[sim] base={base}")
    chunks = chunk_tasks(tasks, max(1, min(args.workers, len(tasks))))
    workers_out = []
    pool = None
    try:
        ctx = mp.get_context("fork") if hasattr(os, "fork") else mp.get_context("spawn")
        pool = ctx.Pool(processes=len(chunks), initializer=worker_init)
        futs = [pool.apply_async(worker_run, (c, base, args.reload_every, args.flags)) for c in chunks]
        for i, f in enumerate(futs):
            try:
                res = f.get(timeout=3600)
                workers_out.append(res)
                print(f"[sim] worker {i+1}/{len(futs)} 完成 {len(res['results'])} 局 / {res['seconds']}s / {res['browser']}")
            except Exception as e:
                print(f"[sim] worker {i+1} 失败: {e}")
                workers_out.append({"results": [], "error": str(e), "info": None})
    finally:
        if pool is not None:
            pool.close()
            pool.join()
        srv.shutdown()
    elapsed = round(time.time() - t0, 1)
    results = []
    info = None
    browsers = []
    for w in workers_out:
        results.extend(w.get("results") or [])
        if info is None and w.get("info"):
            info = w["info"]
        if w.get("browser"):
            browsers.append(w["browser"])
    order = {f"{t['arm']}|{t['arch']}|{t['seed']}": i for i, t in enumerate(tasks)}
    results.sort(key=lambda r: order.get(f"{r.get('arm')}|{r.get('arch')}|{r.get('seed')}", 999999))
    manifest, manifest_files = manifest_sha256()
    meta = {
        "tag": args.tag,
        "simVersion": SIM_VERSION,
        "manifestSha256": manifest,
        "manifestFiles": len(manifest_files),
        "git": git_info(),
        "startedAt": stamp,
        "finishedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "elapsedSeconds": elapsed,
        "python": platform.python_version(),
        "platform": platform.platform(),
        "browsers": sorted(set(browsers)),
        "command": " ".join(sys.argv),
        "seeds": seeds,
        "archs": archs,
        "arms": arms,
        "requestedRuns": len(tasks),
        "harnessInfo": info,
    }
    payload = {"meta": meta, "results": results}
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    summ = summarize(results, meta)
    sp = out_path.with_name("summary-" + out_path.name)
    sp.write_text(json.dumps(summ, ensure_ascii=False, indent=2), encoding="utf-8")
    def rel(p):
        try:
            return str(p.relative_to(ROOT))
        except ValueError:
            return str(p)
    print(f"[sim] 写入 {rel(out_path)} / {rel(sp)} · {elapsed}s")
    print(json.dumps({k: summ[k] for k in ("totalRuns", "errors", "dependencyGapPp", "uniqueCoreBuildsAll")}, ensure_ascii=False))
    for arm, v in summ["arms"].items():
        print(f"[sim] {arm}: n={v['n']} win={v['winRate']}% archRange={v['archRangePp']}pp "
              f"firstLv={v['firstLevelAt']['mean']}s firstEvo={v['firstEvoAt']['mean']}s "
              f"panels/lv={v['panel']['meanPanelsPerLevel']} picks/lv={v['panel']['meanPicksPerLevel']} "
              f"builds={v['builds']['uniqueCoreBuilds']}")
    return 0 if summ["errors"] == 0 and len(results) == len(tasks) else 1


if __name__ == "__main__":
    sys.exit(main())
