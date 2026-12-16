#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-D3 发布产物冒烟：对 `tools/pack-audit.mjs --stage --with-preview` 落盘的
真实发布包文件（255 文件，无 docs/tools/server/开发页）跑浏览器实载。

检查：
  1. 正常路径：加载 → 海图烘焙 → 真实指针「起锚出海 → 海图 → 启航」进局；
     所有请求均为发布包内文件或测试垫片 preview.html，无 404、无 console/page 错误。
  2. 无 WebGL + 外网全断：同一份发布产物仍能进局并渲染（非黑屏）。
只读 staged 产物；开发工具，不进小游戏包。

用法：
  node tools/pack-audit.mjs --stage /tmp/pack-stage --with-preview --quiet
  python3 tools/perf/p18_d3_pack_smoke.py --root /tmp/pack-stage --out docs/性能/P18-D3/evidence/pack-smoke.json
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

NO_WEBGL = r"""
(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    if (String(type || '').toLowerCase().indexOf('webgl') >= 0) return null;
    return orig.call(this, type, ...args);
  };
})();
"""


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
    raise RuntimeError("stage server failed")


def launch(pw):
    exe = None
    for c in ("/opt/google/chrome/chrome",):
        if pathlib.Path(c).exists():
            exe = c
    kw = {"headless": True, "args": ["--no-sandbox", "--enable-unsafe-swiftshader"]}
    if exe:
        kw["executable_path"] = exe
    return pw.chromium.launch(**kw)


def click_rect(page, expr):
    r = page.evaluate(
        """(expr) => { const g=__game, sa=g.safe||{}; const b=eval(expr); if(!b) return null;
          return { x:(sa.left||0)+b.x+b.w/2, y:(sa.top||0)+b.y+b.h/2 }; }""", expr)
    if r:
        page.mouse.click(r["x"], r["y"])
    return bool(r)


def enter_game(page):
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120_000)
    page.wait_for_function("__game.menu && __game.menu.buttons && __game.menu.buttons.length", timeout=60_000)
    page.wait_for_timeout(200)
    assert click_rect(page, "__game.menu.buttons.find(b=>b.id==='start')"), "start button missing"
    page.wait_for_function("__game.scene === 'world' || __game.scene === 'game'", timeout=60_000)
    if page.evaluate("__game.scene") == "world":
        try:
            page.wait_for_function("!!(__game.world && __game.world.storyBtn)", timeout=3000)
            click_rect(page, "__game.world.storyBtn")
            page.wait_for_timeout(350)
        except Exception:
            pass
        page.wait_for_function("!!(__game.world && __game.world.launchRect)", timeout=10000)
        click_rect(page, "__game.world.launchRect")
        page.wait_for_function("__game.scene === 'game' && __game._worldReady", timeout=180_000)
    else:
        page.wait_for_function("__game.scene === 'game' && __game._worldReady", timeout=180_000)
    page.wait_for_timeout(600)


def luminance(page):
    return page.evaluate("""() => { const g=__game; let lum=0,n=0,nonBlack=0;
      try { const cv=g.canvas, d=g.ctx.getImageData(0,0,cv.width,cv.height).data;
        const step=Math.max(1,Math.floor(Math.min(cv.width,cv.height)/32));
        for (let y=0;y<cv.height;y+=step) for (let x=0;x<cv.width;x+=step) {
          const i=(y*cv.width+x)*4; const l=0.2126*d[i]+0.7152*d[i+1]+0.0722*d[i+2];
          lum+=l; if(l>8) nonBlack++; n++;
        }
      } catch(e){}
      return { lum: n?+(lum/n).toFixed(1):null, nonBlackPct: n?+(100*nonBlack/n).toFixed(1):null };
    }""")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    proc, base = start_server(root)
    result = {"schema": "p18-d3-pack-smoke-v1", "stage": str(root), "cases": {}}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            # 1) 正常发布产物
            ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1, has_touch=True)
            page = ctx.new_page()
            page.set_default_timeout(180_000)
            errs, reqs = [], []
            page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
            page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
            page.on("response", lambda r: (reqs.append(r.url), errs.append(("http", r.status, r.url)) if r.status >= 400 else None))
            page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            enter_game(page)
            page.evaluate("__game.running = false")
            lum = luminance(page)
            outside = [u for u in reqs if not (u.startswith(base + "/assets/") or u.startswith(base + "/js/")
                                              or u.startswith(f"{base}/preview.html")
                                              or u in (f"{base}/game.js", f"{base}/game.json"))]
            imgs = page.evaluate("""() => { const g=__game; let ready=0,total=0;
              for (const k of Object.keys(g.images._imgs||{})) { total++; if (g.images._imgs[k] && g.images._imgs[k].__ready) ready++; }
              return { ready, total, scene:g.scene, readyWorld:g._worldReady, tier:g.renderTier }; }""")
            img_requests = [u for u in reqs if "/assets/" in u]
            result["cases"]["normal"] = {
                "ok": not errs and lum["lum"] is not None and lum["lum"] > 5 and imgs["scene"] == "game",
                "lum": lum, "images": imgs, "errors": errs[:5], "requests": len(reqs),
                "assetRequests": len(img_requests), "outsidePackRequests": outside[:10],
                "uniqueRequests": sorted(set(reqs))[:400],
            }
            print(f"[pack-smoke normal] ok={result['cases']['normal']['ok']} lum={lum} images={imgs} requests={len(reqs)} errs={len(errs)}", flush=True)
            ctx.close()

            # 2) 无 WebGL + 外网全断
            ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1, has_touch=True)
            ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
            page = ctx.new_page()
            page.set_default_timeout(180_000)
            errs = []
            page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
            page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
            page.add_init_script(NO_WEBGL)
            page.goto(f"{base}/preview.html?seed=scan0&tlm=off&tier=low", wait_until="load")
            enter_game(page)
            page.evaluate("__game.running = false")
            lum = luminance(page)
            state = page.evaluate("""() => { const g=__game; return { scene:g.scene, fallback:!!g._seaFallback,
              seaGL:!!g.seaGL, tier:g.renderTier, fx:g._fxTier, noted:!!g._fallbackNoted,
              err:(document.getElementById('__err')||{}).textContent||'' }; }""")
            result["cases"]["no-webgl-offline"] = {
                "ok": not errs and state["fallback"] and state["scene"] == "game"
                      and lum["lum"] is not None and lum["lum"] > 5 and not state["err"],
                "lum": lum, "state": state, "errors": errs[:5],
            }
            print(f"[pack-smoke no-webgl] ok={result['cases']['no-webgl-offline']['ok']} lum={lum} state={state} errs={len(errs)}", flush=True)
            ctx.close()
            browser.close()
    finally:
        try:
            proc.terminate()
            proc.wait(timeout=3)
        except Exception:
            proc.kill()
    outp = pathlib.Path(args.out)
    outp.parent.mkdir(parents=True, exist_ok=True)
    outp.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote", outp)
    return 0 if all(c["ok"] for c in result["cases"].values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
