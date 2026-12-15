#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""B1-5 海图重烘探针 / 同机前后对比（开发工具，不进入小游戏包）。

用法（在仓库根目录）：
  python3 -m pip install playwright
  python3 -m playwright install chromium
  python3 -m http.server 8765 --bind 127.0.0.1
  python3 tools/b15_perf_probe.py --rounds 2 --out docs/handoff/B1/B1-5/logs/after.json

基线对比：对未打 patch 的 checkout 在另一端口起同一个静态服务，使用相同
--viewport、--seed、--rounds、--cpu-throttle 与 --executable 再跑一次。
脚本只调用既有 _doLaunchRegion(quick=true)，不修改 CONFIG/mapgen/玩法判定。

注意：
- CPU throttle 是桌面模拟，不是低端真机；SwiftShader 的首帧提交可能形成
  独立长帧，因此 wallMs 是“到 _worldReady + _startRunNow”的墙钟口径，
  不等于首个完整 GPU 画面提交时间。
- 抖音真机 / IDE 的 tt.createCanvas、tt.createWorker 需另行实测；浏览器
  Worker/OffscreenCanvas 结果不能外推为小游戏运行时支持。
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import shutil
import statistics
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

REGIONS = [("strait", "ice"), ("abyss", "graveyard"), ("vortex", "trench"), ("isles", "village")]

INSTALL_TIMING = r"""
(() => {
  const g = window.__game;
  if (window.__b15Installed) return;
  window.__b15Installed = true;
  window.__b15 = { runs: [], frames: [], longtasks: [] };
  let last = 0;
  function frame(ts) {
    if (last) window.__b15.frames.push(ts - last);
    last = ts;
    if (window.__b15.frames.length > 30000) window.__b15.frames.shift();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) {
        window.__b15.longtasks.push({ start: e.startTime, duration: e.duration });
      }
    }).observe({ entryTypes: ['longtask'] });
  } catch (e) { /* 不支持 longtask 时保留空数组 */ }

  function timed(obj, name, bucket) {
    const orig = obj[name];
    if (typeof orig !== 'function' || orig.__b15) return;
    const wrapped = function (...args) {
      const run = window.__b15.current;
      const t0 = performance.now();
      try { return orig.apply(this, args); }
      finally {
        if (run) {
          const dt = performance.now() - t0;
          run[bucket] = (run[bucket] || 0) + dt;
          run[bucket + 'Calls'] = (run[bucket + 'Calls'] || 0) + 1;
          run[bucket + 'Max'] = Math.max(run[bucket + 'Max'] || 0, dt);
        }
      }
    };
    wrapped.__b15 = true;
    obj[name] = wrapped;
  }
  timed(g, '_startBake', 'startMs');
  timed(g, '_finishWorldFromAssets', 'assembleMs');
  timed(g, '_pumpBake', 'pumpMs');
  const sbProto = Object.getPrototypeOf(g.seabed);
  timed(sbProto, 'stepGrid', 'gridMs');
  timed(sbProto, 'stepBuild', 'seabedMs');
  timed(sbProto, 'finishBuild', 'detailsMs');

  const pumpOrig = g._pumpBake;
  g._pumpBake = function (...args) {
    const run = window.__b15.current;
    if (run && g._wtJob && !g._wtJob.step.__b15) timed(g._wtJob, 'step', 'waterMs');
    const wasReady = g._worldReady;
    const result = pumpOrig.apply(this, args);
    if (run && !wasReady && g._worldReady && !run.readyAt) {
      run.readyAt = performance.now();
      run.cacheSize = g._seabedCache ? g._seabedCache.size : 0;
    }
    if (run && g._bake) run.maxOverlayProgress = Math.max(run.maxOverlayProgress || 0, g._bakeProgress());
    return result;
  };

  window.__b15Begin = function (regionId, styleId, round) {
    if (g.scene !== 'menu') g._toMenu();
    const run = window.__b15.current = {
      regionId, styleId, round, t0: performance.now(), readyAt: 0,
      startMs: 0, gridMs: 0, seabedMs: 0, detailsMs: 0, waterMs: 0,
      assembleMs: 0, pumpMs: 0, gridCalls: 0, seabedCalls: 0,
      detailsCalls: 0, waterCalls: 0, pumpCalls: 0,
      framesBefore: window.__b15.frames.length,
      longtaskStart: window.__b15.longtasks.length,
      sandReady: !!(g.images && g.images.get('sandTex')),
      dpr: g.dpr, viewW: g.viewW, viewH: g.viewH, tier: g.renderTier,
    };
    g._worldRegion = regionId;
    g._doLaunchRegion(regionId, true);
    run.afterStartAt = performance.now();
    return { pending: g._pendingStart, baking: !!g._bake, ready: !!g._worldReady };
  };

  window.__b15End = function () {
    const run = window.__b15.current;
    if (!run || !run.readyAt) return null;
    run.wallMs = +(run.readyAt - run.t0).toFixed(1);
    run.syncStartMs = +(run.afterStartAt - run.t0).toFixed(1);
    const fi = window.__b15.frames.slice(run.framesBefore);
    const li = window.__b15.longtasks.slice(run.longtaskStart)
      .filter(x => x.start + x.duration >= run.t0 && x.start <= run.readyAt);
    const sorted = [...fi].sort((a, b) => a - b);
    const pct = p => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0;
    run.frames = fi.length;
    run.frameP50 = +pct(.5).toFixed(2);
    run.frameP95 = +pct(.95).toFixed(2);
    run.frameMax = +(sorted[sorted.length - 1] || 0).toFixed(2);
    run.longtasks = li.length;
    run.longtaskMs = +li.reduce((a, x) => a + x.duration, 0).toFixed(2);
    run.longtaskMax = +Math.max(0, ...li.map(x => x.duration)).toFixed(2);
    run.overlaySeen = run.maxOverlayProgress > 0 || run.wallMs > 100;
    run.styleActual = g.mapGen && g.mapGen.map && g.mapGen.map.styleId;
    run.mapSeed = g.mapGen && g.mapGen.map && g.mapGen.map.seed;
    run.seabedSize = g.seabed ? [g.seabed.width, g.seabed.height] : null;
    run.ready = !!g._worldReady && g.scene === 'game';
    run.seaGL = !!g.seaGL;
    run.waterShared = !!g._waterTile;
    window.__b15.runs.push(run);
    window.__b15.current = null;
    return run;
  };
})();
"""

CAPABILITY = r"""
async () => {
  const out = {
    userAgent: navigator.userAgent,
    Worker: typeof Worker,
    OffscreenCanvas: typeof OffscreenCanvas,
    createImageBitmap: typeof createImageBitmap,
    ttCreateCanvas: !!(window.tt && tt.createCanvas),
    ttCreateWorker: !!(window.tt && tt.createWorker),
    canvas2d: null, webgl: null, worker: null, offscreen2d: null,
  };
  try {
    const c = document.createElement('canvas'); c.width = c.height = 8;
    const x = c.getContext('2d'); x.fillRect(0, 0, 1, 1);
    out.canvas2d = { ok: !!x, pixel: [...x.getImageData(0, 0, 1, 1).data] };
  } catch (e) { out.canvas2d = { ok: false, error: String(e) }; }
  try {
    const c = document.createElement('canvas');
    out.webgl = { webgl2: !!c.getContext('webgl2'), webgl1: !!c.getContext('webgl') };
  } catch (e) { out.webgl = { error: String(e) }; }
  try {
    const blob = new Blob(["self.onmessage = e => postMessage({echo:e.data, offscreen:typeof OffscreenCanvas});"], {type:'text/javascript'});
    const url = URL.createObjectURL(blob);
    const w = new Worker(url);
    out.worker = await new Promise(resolve => {
      const timer = setTimeout(() => { resolve({ok:false, error:'timeout'}); w.terminate(); }, 3000);
      w.onmessage = e => { clearTimeout(timer); resolve({ok:true, message:e.data}); w.terminate(); };
      w.onerror = e => { clearTimeout(timer); resolve({ok:false, error:e.message}); w.terminate(); };
      w.postMessage('ping');
    });
    URL.revokeObjectURL(url);
  } catch (e) { out.worker = { ok:false, error:String(e) }; }
  try {
    if (typeof OffscreenCanvas === 'function') {
      const c = new OffscreenCanvas(8, 8);
      const x = c.getContext('2d'); x.fillRect(0, 0, 1, 1);
      const bmp = c.transferToImageBitmap();
      out.offscreen2d = { ok: !!x, bitmap: !!bmp, width: bmp.width };
      bmp.close();
    }
  } catch (e) { out.offscreen2d = { ok:false, error:String(e) }; }
  return out;
}
"""

FINGERPRINT = r"""
async () => {
  const { MapGen } = await import('./js/mapgen.js');
  const { Seabed } = await import('./js/seabed.js');
  const { createWaterTileJob } = await import('./js/watertile.js');
  const out = { seabed: {}, water: null };
  function hash(data) {
    let h = 2166136261 >>> 0, h2 = 0x9e3779b9 >>> 0;
    for (let i = 0; i < data.length; i++) {
      h ^= data[i]; h = Math.imul(h, 16777619);
      h2 = (Math.imul(h2 ^ data[i], 2246822519) + 0x7ed55d16) >>> 0;
    }
    return [h >>> 0, h2 >>> 0];
  }
  for (const style of ['lagoon','strait','abyss','vortex','isles']) {
    const mg = new MapGen('scan0', style, 'high');
    const sb = new Seabed(mg, window.__game.images);
    const px = sb.canvas.getContext('2d').getImageData(0, 0, sb.width, sb.height).data;
    out.seabed[style] = {
      size: [sb.width, sb.height], hash: hash(px),
      depthAt: [sb.depthAt(100,100), sb.depthAt(1600,1200), sb.depthAt(3199,2399)],
      mapSeed: mg.map.seed,
    };
  }
  const job = createWaterTileJob();
  while (!job.done) job.step(37);
  const cv = job.result();
  const data = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  out.water = { size: [cv.width, cv.height], hash: hash(data) };
  return out;
}
"""


def browser_executable(explicit: str) -> str | None:
    if explicit:
        return explicit
    for candidate in ("/opt/google/chrome/chrome", shutil.which("google-chrome"),
                      shutil.which("chromium"), shutil.which("chromium-browser")):
        if candidate and Path(candidate).exists():
            return str(candidate)
    return None  # 使用 Playwright 自带 Chromium


def main() -> int:
    ap = argparse.ArgumentParser(description="B1-5 海图重烘性能/能力/纹理探针")
    ap.add_argument("--base-url", default="http://127.0.0.1:8765/preview.html")
    ap.add_argument("--seed", default="scan0")
    ap.add_argument("--rounds", type=int, default=2, help="每区域切换次数；第 2 轮可观察 LRU 命中")
    ap.add_argument("--cpu-throttle", type=float, default=1.0, help="CDP CPU 节流倍率，4 近似复现慢主线程")
    ap.add_argument("--viewport", default="960x540")
    ap.add_argument("--executable", default=os.environ.get("CHROME_PATH", ""))
    ap.add_argument("--out", required=True)
    ap.add_argument("--screenshots", default="")
    ap.add_argument("--fingerprint", action="store_true", help="额外输出五风格海床/水面 RGBA 哈希")
    ap.add_argument("--skip-timing", action="store_true")
    args = ap.parse_args()

    try:
        width, height = (int(x) for x in args.viewport.lower().split("x", 1))
    except Exception:
        ap.error("--viewport 必须形如 960x540")
        return 2

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    shots = Path(args.screenshots) if args.screenshots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    sep = "&" if "?" in args.base_url else "?"
    url = f"{args.base_url}{sep}seed={args.seed}&tlm=off"
    errors: list[str] = []
    samples: list[dict] = []
    capability: dict = {}
    fingerprints = None

    with sync_playwright() as pw:
        launch_kwargs = {"headless": True, "args": ["--no-sandbox", "--enable-unsafe-swiftshader"]}
        executable = browser_executable(args.executable)
        if executable:
            launch_kwargs["executable_path"] = executable
        browser = pw.chromium.launch(**launch_kwargs)
        ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1)
        page = ctx.new_page()
        if args.cpu_throttle != 1:
            cdp = ctx.new_cdp_session(page)
            cdp.send("Emulation.setCPUThrottlingRate", {"rate": args.cpu_throttle})
        page.set_default_timeout(180_000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(url, wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=180_000)
        capability = page.evaluate(CAPABILITY)
        capability["game"] = page.evaluate("""() => ({
          tier: __game.renderTier, viewW: __game.viewW, viewH: __game.viewH,
          dpr: __game.dpr, seed: __game.seed,
        })""")
        if args.fingerprint:
            page.wait_for_function("__game.images && __game.images.get('sandTex')", timeout=60_000)
            fingerprints = page.evaluate(FINGERPRINT)
        if not args.skip_timing:
            page.evaluate(INSTALL_TIMING)
            if shots:
                page.screenshot(path=str(shots / "00-menu-ready.png"))
            sequence = REGIONS * args.rounds
            for idx, (region, style) in enumerate(sequence):
                page.evaluate("([r,s,i]) => window.__b15Begin(r,s,i)", [region, style, idx])
                if idx == 0 and shots:
                    try:
                        page.wait_for_function(
                            "__game._bakeProgress() > 0.12 && __game._bakeProgress() < 0.85",
                            timeout=3000,
                        )
                        page.screenshot(path=str(shots / "01-bake-progress.png"))
                    except Exception:
                        pass
                page.wait_for_function("window.__b15.current && window.__b15.current.readyAt", timeout=180_000)
                page.wait_for_timeout(100)
                run = page.evaluate("window.__b15End()")
                samples.append(run)
                print(json.dumps({k: run.get(k) for k in (
                    "round", "regionId", "styleActual", "wallMs", "gridMs", "seabedMs",
                    "detailsMs", "waterMs", "pumpMs", "frameMax", "longtaskMax", "ready",
                )}, ensure_ascii=False), flush=True)
                if idx == 0 and shots:
                    page.screenshot(path=str(shots / "02-first-region-ready.png"))
                page.wait_for_timeout(100)
        browser.close()

    cold = [r for r in samples if r.get("seabedMsCalls", 0) > 0]
    warm = [r for r in samples if r.get("seabedMsCalls", 0) == 0]
    walls = [r["wallMs"] for r in samples]
    cold_walls = [r["wallMs"] for r in cold]
    warm_walls = [r["wallMs"] for r in warm]

    def summarize(rows: list[dict]) -> dict:
        vals = [r["wallMs"] for r in rows]
        if not vals:
            return {"n": 0}
        return {"n": len(vals), "medianMs": round(statistics.median(vals), 1),
                "minMs": round(min(vals), 1), "maxMs": round(max(vals), 1)}

    by_region = {}
    for region, _ in REGIONS:
        by_region[region] = {
            "cold": summarize([r for r in cold if r["regionId"] == region]),
            "warm": summarize([r for r in warm if r["regionId"] == region]),
        }
    result = {
        "schema": "b15-perf-v1",
        "generatedAt": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),
        "url": url, "seed": args.seed, "rounds": args.rounds,
        "viewport": {"width": width, "height": height, "dpr": 1},
        "cpuThrottle": args.cpu_throttle,
        "environment": {
            "python": sys.version.split()[0],
            "platform": platform.platform(),
            "executable": executable or "playwright-bundled-chromium",
        },
        "capability": capability,
        "summary": {"all": summarize(samples), "cold": summarize(cold), "warm": summarize(warm),
                    "allMedianMs": round(statistics.median(walls), 1) if walls else None,
                    "coldMedianMs": round(statistics.median(cold_walls), 1) if cold_walls else None,
                    "coldMaxMs": round(max(cold_walls), 1) if cold_walls else None,
                    "warmMedianMs": round(statistics.median(warm_walls), 1) if warm_walls else None,
                    "warmMaxMs": round(max(warm_walls), 1) if warm_walls else None,
                    "allMaxMs": round(max(walls), 1) if walls else None,
                    "byRegion": by_region},
        "runs": samples, "fingerprints": fingerprints, "errors": errors,
    }
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print("SUMMARY", json.dumps(result["summary"], ensure_ascii=False))
    print(f"JSON: {out}")
    if errors or any(not r.get("ready") for r in samples):
        print(f"FAIL: errors={errors[:5]}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
