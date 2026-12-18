#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-10 图集运行时 + 9-slice 浏览器实测（drawFrame / draw9Slice / manifest 矩形）。"""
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

ROOT = pathlib.Path(__file__).resolve().parents[2]


def start_server(root: pathlib.Path):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    base = f"http://127.0.0.1:{port}"
    for _ in range(120):
        try:
            with urllib.request.urlopen(f"{base}/preview.html", timeout=0.5) as r:
                if r.status == 200:
                    return proc, base
        except Exception:
            time.sleep(0.05)
    proc.kill()
    raise RuntimeError("server failed")


JS = r"""
async () => {
  const mod = await import('/js/p20atlas.js');
  const atlas = new mod.P20Atlas();
  await atlas.load();
  const pre = await atlas.preload();
  const cv = document.createElement('canvas'); cv.width = 240; cv.height = 140;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 240, 140);
  const frameOk = atlas.drawFrame(ctx, 'icons/mark_anchor', 8, 8, 32, 32);
  const frameBad = atlas.drawFrame(ctx, 'icons/not_exist', 8, 8, 32, 32);
  const nineOk = atlas.draw9Slice(ctx, 'ui9/panel_paper', 56, 8, 160, 120);
  const nineBad = atlas.draw9Slice(ctx, 'ui9/not_exist', 0, 0, 10, 10);
  const d = ctx.getImageData(0, 0, 240, 140).data;
  let nonEmpty = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) nonEmpty++;
  // 9-slice 中心区域必须被拉伸填充（不是透明洞/只画四角）
  const centerIdx = ((8 + 60) * 240 + (56 + 80)) * 4 + 3;
  const manifest = atlas.manifest;
  const f = atlas.frame('ui9/panel_paper');
  return {
    preload: pre,
    frames: Object.keys(manifest.frames || {}).length,
    atlases: Object.keys(manifest.atlases || {}).length,
    nineSlice: Object.keys(manifest.nineSlice || {}).length,
    frameOk, frameBad, nineOk, nineBad, nonEmpty,
    centerAlpha: d[centerIdx],
    insets: manifest.nineSlice['ui9/panel_paper'].insets,
    frameRect: f ? { x: f.x, y: f.y, w: f.w, h: f.h } : null,
    ok: pre && frameOk && !frameBad && nineOk && !nineBad && nonEmpty > 1000 && d[centerIdx] > 0,
  };
}
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(ROOT))
    ap.add_argument("--out", default="")
    args = ap.parse_args()
    proc, base = start_server(pathlib.Path(args.root).resolve())
    try:
        with sync_playwright() as pw:
            try:
                browser = pw.chromium.launch(channel="chrome", headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
            except Exception:
                browser = pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
            page = browser.new_page(viewport={"width": 960, "height": 540})
            page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            page.wait_for_function("window.__game", timeout=60000)
            res = page.evaluate(JS)
            browser.close()
    finally:
        try:
            proc.terminate(); proc.wait(timeout=3)
        except Exception:
            proc.kill()
    print(json.dumps(res, ensure_ascii=False, indent=2))
    if args.out:
        p = pathlib.Path(args.out); p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(res, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("ATLAS RUNTIME:", "PASS" if res.get("ok") else "FAIL")
    return 0 if res.get("ok") else 1


if __name__ == "__main__":
    raise SystemExit(main())
