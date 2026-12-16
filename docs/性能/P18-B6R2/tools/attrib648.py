#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-B6R2 流派归因采集（只读包装，口径与 tools/sim/run_sim.py 完全一致）。

在标准 harness.html + window.__sim.run 之上叠加只读事件采集：
  - 玩家造成伤害/击杀按 src 汇总（伤害构成）
  - 船体受击按 source/kind 汇总（死因/受伤来源）
  - 逐帧血量下降按 p.lastCause 汇总（真实掉血来源，含中毒/腐蚀/风暴等）
  - 选卡记录、进化时刻、20s 采样快照（血量/等级/击杀/附近鱼/武器等级）
不改任何玩法判定、不注入随机、不触碰 tools/sim/**。

用法：
  python3 docs/性能/P18-B6R2/tools/attrib648.py \
    --tag attrib-base --arms noitems --out docs/性能/P18-B6R2/attrib-base-noitems.json --workers 4
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import multiprocessing as mp
import os
import pathlib
import socket
import threading
import time
import traceback

ROOT = pathlib.Path(__file__).resolve().parents[4]
HARNESS = "/tools/sim/harness.html"

ATTR_JS = r"""() => {
  if (window.__attrInstall) return true;
  window.__attrInstall = true;
  function ensure(g) {
    const tr = window.__attrTrace;
    if (!g || !g.hud) return;
    if (g.hud.__attrTrace === tr) return;
    const orig = g.hud.onEvent.bind(g.hud);
    g.hud.onEvent = function (e) {
      const T = window.__attrTrace;
      if (T && T.open && e && e.type) {
        if ((e.type === 'hit' || e.type === 'kill') && e.damage > 0 && !e.miss) {
          const s = e.src || 'ram';
          T.dmg[s] = (T.dmg[s] || 0) + e.damage;
          T.hits[s] = (T.hits[s] || 0) + 1;
          if (e.type === 'kill') T.kills[e.src || 'ram'] = (T.kills[e.src || 'ram'] || 0) + 1;
        } else if (e.type === 'shipHit') {
          const s = e.source || 'other';
          T.shipDmg[s] = (T.shipDmg[s] || 0) + (e.damage || 0);
          T.shipHits[s] = (T.shipHits[s] || 0) + 1;
          const k = e.kind || s;
          T.shipKindDmg[k] = (T.shipKindDmg[k] || 0) + (e.damage || 0);
        } else if (e.type === 'evolve') {
          T.evos.push({ t: +(g.director ? g.director.time : 0).toFixed(2), kind: e.kind || null });
        }
      }
      return orig(e);
    };
    g.hud.__attrTrace = tr;
  }
  const g0 = window.__game;
  if (!g0) return false;
  const origUpdate = g0.update.bind(g0);
  g0.update = function (dt) {
    const T = window.__attrTrace;
    ensure(g0);
    const p = g0.players && g0.players[0];
    const hp0 = p && p.ship ? p.ship.hp : null;
    const r = origUpdate(dt);
    if (T && T.open && p && p.ship) {
      const t = g0.director ? g0.director.time : 0;
      if (hp0 != null && p.ship.hp < hp0 - 0.01) {
        const c = p.lastCause || 'unknown';
        T.hpLoss[c] = +(((T.hpLoss[c] || 0) + (hp0 - p.ship.hp)).toFixed(2));
      }
      const sec = Math.floor(t + 1e-6);
      if (sec > T.lastSample) {
        T.lastSample = sec;
        if (sec % 20 === 0 || sec === 1) {
          const s = p.ship;
          let alive = 0, near160 = 0, near240 = 0;
          for (const f of ((g0.fishSchool && g0.fishSchool.fishes) || [])) {
            if (f.dead) continue;
            alive++;
            const d = Math.hypot(f.x - s.x, f.y - s.y);
            if (d < 160) near160++;
            if (d < 240) near240++;
          }
          T.samples.push({
            t: sec, hp: +s.hp.toFixed(1), maxHp: Math.round(s.maxHp), level: p.level,
            kills: g0.director ? g0.director.totalKills : 0,
            alive, near160, near240, items: (p.items || []).length,
            weapons: Object.assign({}, p.weapons),
          });
        }
      }
    }
    return r;
  };
  const origPick = g0._pickChoice.bind(g0);
  g0._pickChoice = function (idx) {
    const T = window.__attrTrace;
    if (T && T.open) {
      const lv = g0.levelup || {};
      const ch = (lv.choices || [])[idx] || null;
      T.picks.push({
        t: +(g0.director ? g0.director.time : 0).toFixed(2),
        id: ch ? (ch.id || ch.kind) : null,
        evolve: !!(ch && ch.evolve),
      });
    }
    return origPick(idx);
  };
  return true;
}"""


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server():
    while True:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        handler = functools.partial(QuietHandler, directory=str(ROOT))
        try:
            srv = QuietServer(("127.0.0.1", port), handler)
            break
        except OSError:
            continue
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def worker_init():
    global _PW, _BROWSER
    from playwright.sync_api import sync_playwright
    _PW = sync_playwright().start()
    _BROWSER = _PW.chromium.launch(
        executable_path="/opt/google/chrome/chrome", headless=True,
        args=["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc"])


def worker_run(chunk, base_url, reload_every=24):
    out = []
    page = ctx = None
    page_loads = 0
    t0 = time.time()

    def open_page():
        nonlocal page, ctx, page_loads
        if ctx is not None:
            try:
                ctx.close()
            except Exception:
                pass
        ctx = _BROWSER.new_context(viewport={"width": 960, "height": 540})
        page = ctx.new_page()
        page.set_default_timeout(180_000)
        page.goto(f"{base_url}{HARNESS}", wait_until="load")
        page.wait_for_function("window.__sim && window.__sim.version", timeout=30_000)
        boot = page.evaluate("window.__sim.boot()")
        if not boot.get("ok"):
            raise RuntimeError(f"harness boot 失败: {boot}")
        page.evaluate(ATTR_JS)
        page_loads += 1

    try:
        open_page()
        for i, task in enumerate(chunk):
            if i > 0 and reload_every and i % reload_every == 0:
                open_page()
            try:
                page.evaluate("""() => { window.__attrTrace = {
                    open: true, lastSample: -1, dmg: {}, hits: {}, kills: {},
                    shipDmg: {}, shipHits: {}, shipKindDmg: {}, hpLoss: {},
                    picks: [], evos: [], samples: []
                }; }""")
                r = page.evaluate("(opts) => window.__sim.run(opts)", task)
                tr = page.evaluate("window.__attrTrace")
                tr["open"] = False
                out.append({**task, "result": r, "trace": tr})
            except Exception as e:
                out.append({**task, "result": {"ok": False, "error": f"evaluate: {e}"},
                            "trace": {"err": traceback.format_exc()[-500:]}})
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
    return {"results": out, "page_loads": page_loads, "seconds": round(time.time() - t0, 2)}


def chunk_tasks(tasks, workers):
    chunks = [[] for _ in range(workers)]
    for i, t in enumerate(tasks):
        chunks[i % workers].append(t)
    return [c for c in chunks if c]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", default="attrib")
    ap.add_argument("--out", required=True)
    ap.add_argument("--arms", default="noitems")
    ap.add_argument("--archs", default="gunner,summon,control,newgear")
    ap.add_argument("--seeds", default="1-81")
    ap.add_argument("--workers", type=int, default=4)
    args = ap.parse_args()

    seeds = [f"sim{i}" for i in range(1, 82)]
    if args.seeds != "1-81":
        seeds = [s.strip() if not s.strip().isdigit() else f"sim{int(s.strip())}"
                 for s in args.seeds.split(",")]
    arms = [a.strip() for a in args.arms.split(",") if a.strip()]
    archs = [a.strip() for a in args.archs.split(",") if a.strip()]
    tasks = []
    for arm in arms:
        for arch in archs:
            for seed in seeds:
                tasks.append({"seed": seed, "arch": arch, "noItems": arm == "noitems", "arm": arm})

    srv, base = start_server()
    t0 = time.time()
    chunks = chunk_tasks(tasks, max(1, min(args.workers, len(tasks))))
    workers_out = []
    pool = None
    try:
        ctx = mp.get_context("fork") if hasattr(os, "fork") else mp.get_context("spawn")
        pool = ctx.Pool(processes=len(chunks), initializer=worker_init)
        futs = [pool.apply_async(worker_run, (c, base, 24)) for c in chunks]
        for i, f in enumerate(futs):
            res = f.get(timeout=3600)
            workers_out.append(res)
            print(f"[attrib] worker {i+1}/{len(futs)} 完成 {len(res['results'])} 局 / {res['seconds']}s")
    finally:
        if pool is not None:
            pool.close()
            pool.join()
        srv.shutdown()

    results = []
    for w in workers_out:
        results.extend(w.get("results") or [])
    order = {f"{t['arm']}|{t['arch']}|{t['seed']}": i for i, t in enumerate(tasks)}
    results.sort(key=lambda r: order.get(f"{r.get('arm')}|{r.get('arch')}|{r.get('seed')}", 999999))
    payload = {"tag": args.tag, "elapsed": round(time.time() - t0, 1), "results": results}
    out = pathlib.Path(args.out)
    if not out.is_absolute():
        out = (ROOT / out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"[attrib] 写入 {out} · {len(results)} 局 · {round(time.time()-t0,1)}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
