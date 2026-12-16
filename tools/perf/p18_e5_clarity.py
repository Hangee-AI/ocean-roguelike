#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E5 字体/DPR 清晰度对比探针。

同机同视口同路径（390×844 @ DPR3，设置面板文本区），对比旧/新主画布有效 DPR 与
截图文本区锐度（Laplacian 方差）。用法：
  python3 tools/perf/p18_e5_clarity.py --root /workspace/baseline-e5 --tag before --out docs/handoff/p18-e5/clarity-before.json
  python3 tools/perf/p18_e5_clarity.py --root . --tag after --out docs/handoff/p18-e5/clarity-after.json
"""
from __future__ import annotations
import argparse
import json
import pathlib
import socket
import subprocess
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright
import numpy as np
from PIL import Image


def start_server(root: pathlib.Path):
    for _ in range(30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        proc = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
            cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        url = f"http://127.0.0.1:{port}/preview.html"
        for _ in range(100):
            if proc.poll() is not None:
                break
            try:
                with urllib.request.urlopen(url, timeout=0.5) as r:
                    if r.status == 200:
                        return proc, url
            except Exception:
                pass
            time.sleep(0.05)
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except Exception:
            proc.kill()
    raise RuntimeError("server failed")


def lap_var(arr: np.ndarray) -> float:
    a = arr.astype(np.float32)
    lap = (-4 * a[1:-1, 1:-1] + a[:-2, 1:-1] + a[2:, 1:-1] + a[1:-1, :-2] + a[1:-1, 2:])
    return float(np.var(lap))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--tag", default="after")
    ap.add_argument("--out", required=True)
    ap.add_argument("--shot-dir", default="docs/handoff/p18-e5/matrix/clarity")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    shot_dir = pathlib.Path(args.shot_dir)
    shot_dir.mkdir(parents=True, exist_ok=True)
    srv, base = start_server(root)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chrome", headless=True)
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3)
            page = ctx.new_page()
            page.set_default_timeout(120_000)
            page.goto(f"{base}?seed=scan0&tlm=off&tier=high", wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=120_000)
            page.evaluate("window.__game.running=false")
            info = page.evaluate("""() => {
              const g = __game;
              if (g.settings && g.settings.data && g.settings.data.quality !== undefined) g.settings.set('quality', 'high');
              g.scene = 'menu';
              g.menu.showCodex = false;
              g.menu.showSettings = false;
              // 固定时间：两边主菜单同帧同内容，只比较 DPR 带来的清晰度差异
              g.menu.time = 0;
              if (g.sea) g.sea.time = 0;
              g.render();
              // 主菜单标题 + 副标题固定取景框（CSS 像素）
              const crop = { x: 10, y: 70, w: 370, h: 115 };
              return {
                dpr: g.dpr, viewW: g.viewW, viewH: g.viewH,
                canvasW: g.canvas.width, canvasH: g.canvas.height,
                effectiveDpr: +(g.canvas.width / g.viewW).toFixed(3),
                glW: g.glCanvas ? g.glCanvas.width : 0,
                crop, tier: g.renderTier,
              };
            }""")
            shot = shot_dir / f"{args.tag}-menu-dpr3.png"
            page.screenshot(path=str(shot))
            ctx.close()
            browser.close()
    finally:
        try:
            srv.terminate()
            srv.wait(timeout=3)
        except Exception:
            srv.kill()
    img = Image.open(shot).convert("L")
    sx = img.width / info["viewW"]
    sy = img.height / info["viewH"]
    c = info["crop"]
    # 只量右栏选项文字区域（左栏标题大字的锐度不具代表性）
    crop_px = img.crop((int(c["x"] * sx), int(c["y"] * sy),
                        int((c["x"] + c["w"]) * sx), int((c["y"] + c["h"]) * sy)))
    arr = np.asarray(crop_px)
    info.update({
        "tag": args.tag, "screenshot": str(shot), "screenshotSize": [img.width, img.height],
        "textCropSize": list(arr.shape[::-1]),
        "sharpnessLapVar": round(lap_var(arr), 2),
        "textCropStd": round(float(arr.std()), 2),
    })
    out = pathlib.Path(args.out)
    out.write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(info, ensure_ascii=False))


if __name__ == "__main__":
    main()
