#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21 仿真工具公共驱动：静态服务、无头 Chrome、多进程任务执行、指纹。

只读驱动：不改 js/**，通过 tools/sim/p21_harness.html 在完整 ContractGame 上
用真实 Game.update(1/30) 跑局。P21-15 的 10 局记录 / 三流派固定构筑 / 覆盖统计共用。
"""
from __future__ import annotations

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
import subprocess
import sys
import threading
import time
import traceback

ROOT = pathlib.Path(__file__).resolve().parents[2]
HARNESS = "/tools/sim/p21_harness.html"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server():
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
    out = []
    for env in ("PW_CHROME", "CHROME_PATH", "PUPPETEER_EXECUTABLE_PATH"):
        v = os.environ.get(env)
        if v and os.path.isfile(v):
            out.append(v)
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
                 "chrome", "msedge", "microsoft-edge"):
        p = shutil.which(name)
        if p and p not in out:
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


def git_info():
    def run(args):
        try:
            r = subprocess.run(["git"] + args, cwd=ROOT, capture_output=True, text=True, timeout=10)
            return r.stdout.strip() if r.returncode == 0 else ""
        except Exception:
            return ""
    return {"head": run(["rev-parse", "HEAD"]), "branch": run(["rev-parse", "--abbrev-ref", "HEAD"]),
            "dirty": bool(run(["status", "--porcelain"]))}


def manifest_sha256(extra=()):
    h = hashlib.sha256()
    files = []
    for p in sorted((ROOT / "js").rglob("*.js")):
        files.append(p)
    for p in sorted((ROOT / "tools" / "sim").glob("p21_*")):
        if p.is_file() and p not in files:
            files.append(p)
    for rel in extra:
        p = ROOT / rel
        if p.is_file() and p not in files:
            files.append(p)
    for p in files:
        rel = p.relative_to(ROOT).as_posix()
        h.update(rel.encode("utf-8"))
        h.update(b"\0")
        h.update(p.read_bytes())
    return h.hexdigest(), [p.relative_to(ROOT).as_posix() for p in files]


_PW = None
_BROWSER = None
_BROWSER_LABEL = None


def _worker_init():
    global _PW, _BROWSER, _BROWSER_LABEL
    from playwright.sync_api import sync_playwright
    _PW = sync_playwright().start()
    _BROWSER, _BROWSER_LABEL = launch_browser(_PW)


def _worker_run(chunk, base_url, reload_every=12):
    out = []
    info = None
    page = None
    ctx = None
    page_loads = 0
    t0 = time.time()
    errs = []

    def open_page():
        nonlocal page, ctx, page_loads, info, errs
        if ctx is not None:
            try:
                ctx.close()
            except Exception:
                pass
        ctx = _BROWSER.new_context(viewport={"width": 960, "height": 540})
        page = ctx.new_page()
        page.set_default_timeout(240_000)
        errs = []
        page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
        page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
        page.on("response", lambda r: errs.append(("http", r.status, r.url)) if r.status >= 400 else None)
        page.goto(f"{base_url}{HARNESS}", wait_until="load")
        page.wait_for_function("window.__p21 && window.__p21.version", timeout=30_000)
        boot = page.evaluate("window.__p21.boot()")
        if not boot.get("ok"):
            raise RuntimeError(f"harness boot 失败: {boot}")
        info = page.evaluate("window.__p21.info()")
        page_loads += 1

    try:
        open_page()
        for i, task in enumerate(chunk):
            if i > 0 and reload_every and i % reload_every == 0:
                open_page()
            try:
                r = page.evaluate("(opts) => window.__p21.run(opts)", task)
            except Exception as e:
                r = {**task, "ok": False, "error": f"evaluate: {e}", "errs": ["evaluate: " + str(e)]}
            r["worker_browser"] = _BROWSER_LABEL
            r["__task"] = task
            if errs:
                r.setdefault("pageErrs", []).extend(errs[:4])
                errs.clear()
            out.append(r)
    except Exception as e:
        out.append({"task_error": str(e), "trace": traceback.format_exc()[-1200:],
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
    chunks = [[] for _ in range(workers)]
    for i, t in enumerate(tasks):
        chunks[i % workers].append(t)
    return [c for c in chunks if c]


def run_tasks(tasks, workers=4, reload_every=12, extra_manifest=()):
    srv, base = start_server()
    t0 = time.time()
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    chunks = chunk_tasks(tasks, max(1, min(workers, len(tasks))))
    workers_out = []
    pool = None
    try:
        ctx = mp.get_context("fork") if hasattr(os, "fork") else mp.get_context("spawn")
        pool = ctx.Pool(processes=len(chunks), initializer=_worker_init)
        futs = [pool.apply_async(_worker_run, (c, base, reload_every)) for c in chunks]
        for i, f in enumerate(futs):
            try:
                res = f.get(timeout=7200)
                workers_out.append(res)
                print(f"[p21] worker {i+1}/{len(futs)} 完成 {len(res['results'])} 局 / {res['seconds']}s", flush=True)
            except Exception as e:
                print(f"[p21] worker {i+1} 失败: {e}", flush=True)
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
    # 保持任务顺序（worker 按交错序号切块）
    order = {}
    for i, t in enumerate(tasks):
        order[json.dumps(t, sort_keys=True, ensure_ascii=False)] = i
    results.sort(key=lambda r: order.get(json.dumps(r.get("__task") or {}, sort_keys=True, ensure_ascii=False), 999999))
    return {
        "results": results,
        "info": info,
        "browsers": sorted(set(browsers)),
        "elapsed": elapsed,
        "startedAt": stamp,
        "finishedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "command": " ".join([pathlib.Path(sys.argv[0]).name] + sys.argv[1:]),
    }


def write_json(path, data):
    p = pathlib.Path(path)
    if not p.is_absolute():
        p = ROOT / p
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    try:
        return p.relative_to(ROOT).as_posix()
    except ValueError:
        return str(p)


def meta_block(harness_res, extra_files=()):
    manifest, files = manifest_sha256(extra_files)
    return {
        "manifestSha256": manifest,
        "manifestFiles": len(files),
        "git": git_info(),
        "python": platform.python_version(),
        "platform": platform.platform(),
        "browsers": harness_res.get("browsers"),
        "startedAt": harness_res.get("startedAt"),
        "finishedAt": harness_res.get("finishedAt"),
        "elapsedSeconds": harness_res.get("elapsed"),
        "command": harness_res.get("command"),
        "harnessInfo": harness_res.get("info"),
    }
