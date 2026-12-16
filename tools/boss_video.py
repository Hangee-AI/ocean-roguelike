#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-B3 录屏证据：5 个 BOSS × 3 局（主招/次招/狂潮招）死亡归因短片。

每段录屏从目标招式预警开始，截到命中/沉船结算死因卡；逐帧用 3 次 1/60s 更新 +
真实 canvas 渲染（10fps 捕获），ffmpeg 编码 mp4。用途：与 records.json 的死因逐条对照。

用法：python3 tools/boss_video.py --out /path/to/evidence/videos
"""
from __future__ import annotations

import argparse
import base64
import pathlib
import shutil
import subprocess
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from boss_verify import BOSS_CASES, JS_BOOT, MAP_SEEDS, VIEW, start_server  # noqa: E402

JS_VIDEO_HELP = r"""
(() => {
  if (window.__BVV) return;
  window.__BVV = {
    simToTarget() {
      for (let i = 0; i < 2400; i++) {
        const s = window.__BV.stepDeath({ maxN: 1 });
        if (s.targetActive || s.finished) return s;
      }
      return window.__BV.snap('timeout');
    },
    frame() {
      const s = window.__BV.stepDeath({ maxN: 6 });
      window.__game.render();
      return s;
    },
    resultFrame() {
      const g = window.__game;
      if (g.result && g.result.active) g.result.update(0.1);
      g.render();
      return !!(g.result && g.result.active);
    },
  };
})();
"""


def grab(page):
    data = page.evaluate("() => document.querySelector('canvas').toDataURL('image/jpeg', 0.78)")
    return base64.b64decode(data.split(",", 1)[1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="/tmp/p18-b3-evidence/videos")
    ap.add_argument("--fps", type=int, default=10)
    ap.add_argument("--only", default="")
    args = ap.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    only = {x.strip() for x in args.only.split(",") if x.strip()}
    srv, base = start_server()
    print("服务:", base)
    made = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chrome", headless=True, args=["--js-flags=--expose-gc"])
            try:
                for biome, seed in MAP_SEEDS.items():
                    ctx = browser.new_context(viewport=VIEW)
                    page = ctx.new_page()
                    page.set_default_timeout(180_000)
                    errs = []
                    page.on("pageerror", lambda e: errs.append(str(e)))
                    page.goto(f"{base}?seed={seed}&tlm=off", wait_until="load")
                    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
                    page.evaluate("window.__game.running = false")
                    page.evaluate(JS_BOOT)
                    page.evaluate(JS_VIDEO_HELP)
                    for ci, (mode, move, kind) in enumerate(BOSS_CASES[biome]):
                        key = f"{biome}_{ci+1}_{move}"
                        if only and key not in only:
                            continue
                        hp = 2 if move == "fire" else 3
                        page.evaluate("(cfg) => window.__BV.prep(cfg)", {
                            "mode": mode, "move": move, "hp": hp,
                            "clearTerrain": False, "clearWrecks": biome == "graveyard",
                        })
                        page.evaluate("() => window.__BVV.simToTarget()")
                        tmp = pathlib.Path(tempfile.mkdtemp(prefix="p18b3_frames_"))
                        n = 0
                        s = None
                        for _ in range(90):
                            s = page.evaluate("() => window.__BVV.frame()")
                            (tmp / f"f{n:04d}.jpg").write_bytes(grab(page))
                            n += 1
                            if s.get("finished") or s.get("scene") == "result":
                                break
                        for _ in range(14):
                            page.evaluate("() => window.__BVV.resultFrame()")
                            (tmp / f"f{n:04d}.jpg").write_bytes(grab(page))
                            n += 1
                        mp4 = out / f"{key}.mp4"
                        subprocess.run([
                            "ffmpeg", "-y", "-loglevel", "error",
                            "-framerate", str(args.fps),
                            "-i", str(tmp / "f%04d.jpg"),
                            "-c:v", "libx264", "-pix_fmt", "yuv420p",
                            "-crf", "26", "-movflags", "+faststart", str(mp4),
                        ], check=True)
                        shutil.rmtree(tmp, ignore_errors=True)
                        made.append({"file": mp4.name, "frames": n, "seconds": round(n / args.fps, 2),
                                     "cause": (s or {}).get("pending", {}).get("cause") if s else None,
                                     "move": move, "kind": kind})
                        print(f"[录屏] {key}: {n} 帧 / {n/args.fps:.1f}s -> {mp4.name} errs={errs[:2]}")
                    ctx.close()
            finally:
                browser.close()
    finally:
        try:
            srv.terminate(); srv.wait(timeout=3)
        except Exception:
            try: srv.kill()
            except Exception: pass
    import json
    (out.parent / "videos.json").write_text(json.dumps(made, ensure_ascii=False, indent=1), encoding="utf-8")
    print("完成:", len(made), "段录屏")


if __name__ == "__main__":
    main()
