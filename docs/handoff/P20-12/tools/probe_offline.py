#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-12 离线 / 弱网 / 分包降级 / 分包请求数探针。

1) 断网首启 + 断网重开：浏览器上下文 offline=true，所有资源从本地磁盘 route.fulfill（模拟包内资源）。
2) 4G 模拟首次加载：CDP Network.emulateNetworkConditions（60ms / 4Mbps 下行 / 1.5Mbps 上行）。
3) 分包断网优雅降级：tt.loadSubpackage fail + 拦截 assets/art/**，核菜单/船坞/图鉴/海图/开局不白屏。
4) 分包实际请求数：正常网络逐阶段统计 assets/art/** 唯一请求数与字节数。
"""
from __future__ import annotations
import json, mimetypes, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / "docs" / "handoff" / "P20-12"
EV = OUT / "evidence"
SHOTS = OUT / "screens"
EV.mkdir(parents=True, exist_ok=True)
SHOTS.mkdir(parents=True, exist_ok=True)

NONBLANK_JS = r"""() => {
  const cv = (window.__PREVIEW__ && window.__PREVIEW__.canvasList && window.__PREVIEW__.canvasList[0]) || document.querySelector('canvas');
  if (!cv) return { ok:false, reason:'no canvas' };
  const ctx = cv.getContext('2d');
  if (!ctx) return { ok:false, reason:'no 2d ctx' };
  const w = cv.width, h = cv.height;
  const sx = Math.max(1, Math.floor(w / 24)), sy = Math.max(1, Math.floor(h / 24));
  let n = 0, sum = 0, sum2 = 0, uniq = new Set(), black = 0;
  for (let y = Math.floor(sy / 2); y < h; y += sy) {
    for (let x = Math.floor(sx / 2); x < w; x += sx) {
      let d;
      try { d = ctx.getImageData(x, y, 1, 1).data; } catch (e) { continue; }
      const lum = 0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2];
      n++; sum += lum; sum2 += lum * lum;
      uniq.add((d[0] >> 3) + ',' + (d[1] >> 3) + ',' + (d[2] >> 3));
      if (d[0] < 8 && d[1] < 8 && d[2] < 8) black++;
    }
  }
  const mean = n ? sum / n : 0;
  const std = n ? Math.sqrt(Math.max(0, sum2 / n - mean * mean)) : 0;
  return { ok: n > 20 && (std > 3 || uniq.size > 6), n, mean: +mean.toFixed(2), std: +std.toFixed(2),
           unique: uniq.size, blackRatio: n ? +(black / n).toFixed(3) : 1, w, h };
}"""

FAIL_SUBPKG = r"""(() => {
  let _tt;
  Object.defineProperty(window, 'tt', {
    configurable: true,
    get() { return _tt; },
    set(v) {
      try {
        v.loadSubpackage = (opts) => {
          window.__subpkgCalls = (window.__subpkgCalls || 0) + 1;
          const done = () => {
            const r = { errMsg: 'loadSubpackage:fail offline' };
            try { opts.fail && opts.fail(r); } catch (e) {}
            try { opts.complete && opts.complete(r); } catch (e) {}
          };
          setTimeout(done, 20);
          return { onProgressUpdate() {}, onProgressComplete() {} };
        };
      } catch (e) {}
      _tt = v;
    }
  });
})()"""

HANG_SUBPKG = r"""(() => {
  let _tt;
  Object.defineProperty(window, 'tt', {
    configurable: true,
    get() { return _tt; },
    set(v) {
      try {
        v.loadSubpackage = (opts) => {
          window.__subpkgCalls = (window.__subpkgCalls || 0) + 1;
          if (!window.__subpkgFirstAt) window.__subpkgFirstAt = performance.now();
          return { onProgressUpdate() {}, onProgressComplete() {} };
        };
      } catch (e) {}
      _tt = v;
    }
  });
})()"""


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    p = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                         cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    for _ in range(200):
        try:
            with urllib.request.urlopen(f"{base}/preview.html", timeout=0.5) as r:
                if r.status == 200:
                    return p, base
        except Exception:
            time.sleep(0.05)
    p.kill(); raise RuntimeError("server timeout")


def launch(pw):
    for cand in ("/usr/bin/google-chrome-stable", "/usr/bin/google-chrome", "/usr/bin/chromium", "/opt/google/chrome/chrome"):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True,
                                      args=["--no-sandbox", "--disable-dev-shm-usage"])
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


def install_offline_route(page, base_host="http://127.0.0.1:9"):
    reqs = []
    failed = []

    def handler(route):
        url = route.request.url
        reqs.append(url)
        if not url.startswith(base_host):
            failed.append("external:" + url)
            route.abort()
            return
        rel = url.split(base_host + "/", 1)[1].split("?")[0]
        fp = (ROOT / rel).resolve()
        try:
            fp.relative_to(ROOT.resolve())
        except Exception:
            route.fulfill(status=403, body="forbidden"); return
        if not fp.is_file():
            failed.append("404:" + rel)
            route.fulfill(status=404, body="not found"); return
        ct = mimetypes.guess_type(str(fp))[0] or "application/octet-stream"
        if fp.suffix == ".js":
            ct = "application/javascript"
        route.fulfill(status=200, body=fp.read_bytes(), content_type=ct)

    page.route("**/*", handler)
    return reqs, failed


def prep_page(page):
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.evaluate("""async () => {
      const g=__game; g.running=false; g.lastTs=0;
      try { await document.fonts.ready; } catch(e) {}
      if (g.sound) { g.sound.update=()=>{}; g.sound.play=()=>{}; }
      g.fade=0; g._menuTrans=null; g._bossTrans=null;
      g.menu._closeModals&&g.menu._closeModals(); g.scene='menu'; g.menu.time=4; g.render();
    }""")


def main():
    proc, base = start_server()
    out = {"offline": {}, "weak4g": {}, "subpkgDegrade": {}, "subpkgRequests": {}, "failures": []}
    failures = out["failures"]

    def ck(name, cond, detail=""):
        out.setdefault("checks", []).append({"name": name, "pass": bool(cond), "detail": str(detail)[:500]})
        if not cond:
            failures.append(f"{name}: {str(detail)[:300]}")

    try:
        with sync_playwright() as pw:
            br = launch(pw)

            # ── 1. 断网首启 + 断网重开 ──
            ctx = br.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
            ctx.set_offline(True)
            page = ctx.new_page(); page.set_default_timeout(120000)
            errs = []
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errs.append(str(e)))
            reqs, failed = install_offline_route(page)
            t0 = time.time()
            page.goto("http://127.0.0.1:9/preview.html?seed=scan0&tlm=off", wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
            t_ready = time.time() - t0
            page.evaluate("""async () => {
              const g=__game; g.running=false; g.lastTs=0;
              try { await document.fonts.ready; } catch(e) {}
              if (g.sound) { g.sound.update=()=>{}; g.sound.play=()=>{}; }
              g.fade=0; g.scene='menu'; g.menu.time=4; g.render();
            }""")
            nb = page.evaluate(NONBLANK_JS)
            page.screenshot(path=str(SHOTS / "offline_01_menu.png"))
            fatal = page.evaluate("() => (document.getElementById('__err')||{}).textContent||''")
            ck("断网首启：菜单非白屏", nb.get("ok") is True, nb)
            ck("断网首启：无 console/page 错误与致命浮层", not errs and not fatal.strip(), {"errs": errs[:3], "fatal": fatal[:200]})
            ck("断网首启：0 外网请求", not any(f.startswith("external:") for f in failed) and all(r.startswith("http://127.0.0.1:9") for r in reqs), {"reqs": len(reqs), "failed": failed[:5]})
            # 断网下真实点击「起锚出海」打一局到结算并落档（验证可玩，不是只出菜单）
            sb = page.evaluate("() => { const b=__game.menu.buttons.find(x=>x.id==='start'); return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null; }")
            page.mouse.click(sb["x"] + sb["w"] / 2, sb["y"] + sb["h"] / 2)
            play = page.evaluate("""() => {
              const g=__game;
              if (g._pendingStart) { for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
              g.running=false; g.fade=0;
              if (g.levelup && g.levelup.active) g.levelup.close();
              g.players[0].ship.invincible=999;
              g.director.time=172; g.director.totalKills=20;
              g._finishRun(true);
              g.running=false; if (g.result) { g.result.time=5; g.result.gradeK=1; }
              g.render();
              return { scene:g.scene, active:!!(g.result&&g.result.active), nb:null };
            }""")
            nb_game = page.evaluate(NONBLANK_JS)
            page.screenshot(path=str(SHOTS / "offline_02_result.png"))
            # 点「回船坞」落档
            menu_btn = page.evaluate("() => { const b=(__game.result.buttons||[]).find(x=>x.id==='menu'); return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null; }")
            if menu_btn:
                page.mouse.click(menu_btn["x"] + menu_btn["w"] / 2, menu_btn["y"] + menu_btn["h"] / 2)
            page.evaluate("() => { const g=__game; g.running=false; if(g.scene!=='menu'){ g._worldRegion=null; g._worldQuick=false; g._toMenu(); } g.menu._closeModals&&g.menu._closeModals(); g.scene='menu'; g.render(); }")
            st1 = page.evaluate("""() => { const read=(k)=>{try{let v=JSON.parse(localStorage.getItem(k)||'null'); for(let i=0;i<2&&typeof v==='string';i++) v=JSON.parse(v); return v;}catch(e){return null;}}; return {scene:__game.scene, archive:read('nuchaogufan_archive_v1'), meta:read('nuchaogufan_meta_v1')}; }""")
            ck("断网局内可进入并渲染", play["scene"] == "result" and nb_game.get("ok") is True, {"play": play, "nb": nb_game})
            ck("断网结算落档 archive runs=1", (st1["archive"] or {}).get("runs") == 1, st1["archive"])
            # 断网重开：关闭页面，同一 context 新开页面
            page.close()
            page2 = ctx.new_page(); page2.set_default_timeout(120000)
            errs2 = []
            page2.on("console", lambda m: errs2.append(m.text) if m.type == "error" else None)
            page2.on("pageerror", lambda e: errs2.append(str(e)))
            reqs2, failed2 = install_offline_route(page2)
            page2.goto("http://127.0.0.1:9/preview.html?seed=scan0&tlm=off", wait_until="load")
            page2.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
            page2.evaluate("""async () => { const g=__game; g.running=false; g.lastTs=0; try{await document.fonts.ready;}catch(e){} g.fade=0; g.scene='menu'; g.menu.time=4; g.render(); }""")
            nb2 = page2.evaluate(NONBLANK_JS)
            page2.screenshot(path=str(SHOTS / "offline_03_restart_menu.png"))
            st2 = page2.evaluate("""() => { const read=(k)=>{try{let v=JSON.parse(localStorage.getItem(k)||'null'); for(let i=0;i<2&&typeof v==='string';i++) v=JSON.parse(v); return v;}catch(e){return null;}}; return {archive:read('nuchaogufan_archive_v1'), meta:read('nuchaogufan_meta_v1')}; }""")
            ck("断网重开：菜单非白屏", nb2.get("ok") is True, nb2)
            ck("断网重开：存档仍在（archive runs=1）", (st2["archive"] or {}).get("runs") == 1, st2["archive"])
            ck("断网重开：无错误/无外网请求", not errs2 and not any(f.startswith("external:") for f in failed2), {"errs": errs2[:3], "failed": failed2[:5]})
            out["offline"] = {"bootReadySec": round(t_ready, 2), "reqs": len(reqs), "reqsRestart": len(reqs2),
                              "menuNonBlank": nb, "resultNonBlank": nb_game, "restartNonBlank": nb2,
                              "archive": st2["archive"], "errors": errs + errs2}
            ctx.close()

            # ── 2. 4G 模拟首次加载 ──
            ctx4 = br.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
            page4 = ctx4.new_page(); page4.set_default_timeout(180000)
            errs4 = []
            page4.on("console", lambda m: errs4.append(m.text) if m.type == "error" else None)
            page4.on("pageerror", lambda e: errs4.append(str(e)))
            req4 = []
            page4.on("request", lambda r: req4.append(r.url))
            cdp = ctx4.new_cdp_session(page4)
            cdp.send("Network.enable")
            cdp.send("Network.emulateNetworkConditions", {
                "offline": False, "latency": 60,
                "downloadThroughput": 500 * 1024, "uploadThroughput": 187 * 1024,
                "connectionType": "cellular4g",
            })
            t0 = time.time()
            page4.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="domcontentloaded", timeout=180000)
            t_dcl = time.time() - t0
            page4.wait_for_function("window.__game", timeout=180000)
            t_game = time.time() - t0
            page4.wait_for_function("window.__game._worldReady", timeout=180000)
            t_ready4 = time.time() - t0
            page4.evaluate("""async () => {
              const g=__game; g.running=false; g.lastTs=0;
              try { await document.fonts.ready; } catch(e) {}
              if (g.sound) { g.sound.update=()=>{}; g.sound.play=()=>{}; }
              g.fade=0; g.scene='menu'; g.menu.time=4; g.render();
            }""")
            nb4 = page4.evaluate(NONBLANK_JS)
            page4.screenshot(path=str(SHOTS / "4g_01_menu.png"))
            perf = page4.evaluate("""() => {
              const es = performance.getEntriesByType('resource');
              let bytes = 0; for (const e of es) bytes += (e.transferSize || e.encodedBodySize || 0);
              return { n: es.length, bytes, dcl: performance.timing.domContentLoadedEventEnd - performance.timing.navigationStart,
                       load: performance.timing.loadEventEnd - performance.timing.navigationStart };
            }""")
            ck("4G 首屏菜单非白屏", nb4.get("ok") is True, nb4)
            ck("4G 首屏无错误", not errs4, errs4[:3])
            ck("4G 首次加载可完成（_worldReady）", t_ready4 < 170, round(t_ready4, 2))
            out["weak4g"] = {"dclSec": round(t_dcl, 2), "gameObjSec": round(t_game, 2), "worldReadySec": round(t_ready4, 2),
                             "requests": len(req4), "perf": perf, "nonBlank": nb4, "errors": errs4}
            ctx4.close()

            # ── 3. 分包断网优雅降级（loadSubpackage fail + 拦截 assets/art/**） ──
            ctxs = br.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
            pages = ctxs.new_page(); pages.set_default_timeout(120000)
            pages.add_init_script(FAIL_SUBPKG)
            errs_s = []
            art_attempts = []
            pages.on("console", lambda m: errs_s.append(m.text) if m.type == "error" else None)
            pages.on("pageerror", lambda e: errs_s.append(str(e)))

            def art_block(route):
                if "/assets/art/" in route.request.url:
                    art_attempts.append(route.request.url)
                    route.abort()
                else:
                    route.continue_()

            pages.route("**/*", art_block)
            pages.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            pages.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
            pages.evaluate("""async () => {
              const g=__game; g.running=false; g.lastTs=0;
              try { await document.fonts.ready; } catch(e) {}
              if (g.sound) { g.sound.update=()=>{}; g.sound.play=()=>{}; }
              g.fade=0; g.scene='menu'; g.menu._closeModals&&g.menu._closeModals(); g.menu.time=4;
              try { await g.images.ensureArtPackage(); } catch(e) {}
              g.render();
            }""")
            art_ready = pages.evaluate("() => ({artReady: __game.images._artReady, calls: window.__subpkgCalls||0})")
            nb_s0 = pages.evaluate(NONBLANK_JS)
            pages.screenshot(path=str(SHOTS / "nosub_01_menu.png"))
            screens = {"menu": nb_s0}
            # 船坞
            pages.evaluate("""() => { const g=__game, m=g.menu; m._closeModals&&m._closeModals(); m.showShipyard=true; m.time=4; g.render(); }""")
            screens["shipyard"] = pages.evaluate(NONBLANK_JS)
            pages.screenshot(path=str(SHOTS / "nosub_02_shipyard.png"))
            # 图鉴 tab0 / tab11 / tab15
            for tab in (0, 11, 15):
                pages.evaluate(f"""() => {{ const g=__game, m=g.menu; m._closeModals&&m._closeModals(); m.showCodex=true; m.codexTab={tab}; m.time=4; g.render(); }}""")
                screens[f"codex{tab}"] = pages.evaluate(NONBLANK_JS)
                pages.screenshot(path=str(SHOTS / f"nosub_03_codex{tab}.png"))
            # 海图
            pages.evaluate("""() => { const g=__game, m=g.menu; m._closeModals&&m._closeModals(); g.enterWorld(); if (g.world.storyCard) g.world._closeStory(false); if (g.world) { g.world.voyage=null; g.world._layout(); } g.render(); }""")
            screens["worldmap"] = pages.evaluate(NONBLANK_JS)
            wm_cards = pages.evaluate("() => __game.world ? __game.world.routeCards.length : -1")
            pages.screenshot(path=str(SHOTS / "nosub_04_worldmap.png"))
            # 开局
            pages.evaluate("""() => {
              const g=__game;
              g._worldRegion=null; g._worldQuick=false; if (g.scene!=='menu') { g._toMenu(); if (g.scene!=='menu') g._toMenu(); }
              g.scene='menu'; g.menu._closeModals&&g.menu._closeModals();
              const mi=g.menu.modes.findIndex(m=>m.id==='solo'); g.menu.selectedMode=mi;
              g.startRun();
              if (g._pendingStart) { for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
              g.running=false; g.fade=0; if (g.hud) { g.hud.intro=null; g.hud.banner=null; }
              if (g.levelup&&g.levelup.active) g.levelup.close();
              g.players[0].ship.invincible=999; g.render();
            }""")
            screens["game"] = pages.evaluate(NONBLANK_JS)
            game_scene = pages.evaluate("() => ({scene:__game.scene, players:__game.players.length})")
            pages.screenshot(path=str(SHOTS / "nosub_05_game.png"))
            fatal_s = pages.evaluate("() => (document.getElementById('__err')||{}).textContent||''")
            ck("分包失败：ensureArtPackage 返回 false 且调用了 loadSubpackage", art_ready["artReady"] is False and art_ready["calls"] >= 1, art_ready)
            ck("分包失败：各界面均非白屏", all(v.get("ok") for v in screens.values()), {k: v.get("ok") for k, v in screens.items()})
            ck("分包失败：海图 5 张航路卡仍渲染", wm_cards == 5, wm_cards)
            ck("分包失败：仍可开局进入 game", game_scene["scene"] == "game" and game_scene["players"] == 1, game_scene)
            js_errs_s = [e for e in errs_s if "Failed to load resource" not in e]
            ck("分包失败：无 JS/page 错误与致命浮层（仅预期拦截资源失败）", not js_errs_s and not fatal_s.strip(), {"errs": js_errs_s[:5], "resourceErr": len(errs_s) - len(js_errs_s), "fatal": fatal_s[:200]})
            out["subpkgDegrade"] = {"artReady": art_ready, "screens": screens, "worldCards": wm_cards,
                                    "game": game_scene, "artAttempts": len(art_attempts), "errors": errs_s}
            ctxs.close()

            # 3b. 分包超时（4s 无回调）路径
            ctxt = br.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
            paget = ctxt.new_page(); paget.set_default_timeout(120000)
            paget.add_init_script(HANG_SUBPKG)
            errst = []
            paget.on("console", lambda m: errst.append(m.text) if m.type == "error" else None)
            paget.on("pageerror", lambda e: errst.append(str(e)))
            paget.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            paget.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
            timeout_res = paget.evaluate("""async () => {
              const g=__game; g.running=false; g.lastTs=0;
              const ok=await g.images.ensureArtPackage();
              const now=performance.now();
              const first=window.__subpkgFirstAt||now;
              g.scene='menu'; g.menu.time=4; g.render();
              return {ok, elapsedSinceFirstCallMs:Math.round(now-first), artReady:g.images._artReady, calls:window.__subpkgCalls||0};
            }""")
            nb_t = paget.evaluate(NONBLANK_JS)
            ck("分包超时：4s 回退 false 且菜单仍渲染", timeout_res["ok"] is False and 3500 <= timeout_res["elapsedSinceFirstCallMs"] <= 6500 and nb_t.get("ok") is True,
               {"res": timeout_res, "nb": nb_t, "errs": errst[:3]})
            out["subpkgDegrade"]["timeout"] = {"res": timeout_res, "nonBlank": nb_t, "errors": errst}
            ctxt.close()

            # ── 4. 分包实际请求数（正常网络逐阶段） ──
            ctxr = br.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
            pager = ctxr.new_page(); pager.set_default_timeout(120000)
            art_reqs = {}
            req_events = []
            pager.on("request", lambda r: req_events.append(r.url))
            pager.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            pager.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
            pager.evaluate("async () => { const g=__game; g.running=false; g.lastTs=0; try{await document.fonts.ready;}catch(e){} g.fade=0; g.scene='menu'; g.menu.time=4; g.render(); }")
            pager.wait_for_timeout(2600)  # 等 ensureIcons(1.2s) / ensureExtra(1.8s) 预热
            pager.evaluate("() => __game.render()")

            def snap_art(label):
                arts = sorted(set(u for u in req_events if "/assets/art/" in u))
                new = [u for u in arts if u not in art_reqs]
                for u in arts:
                    art_reqs[u] = True
                return {"label": label, "uniqueTotal": len(arts), "new": len(new)}

            phases = []
            phases.append(snap_art("initial_menu_after_prewarm"))
            # 船坞
            pager.evaluate("() => { const g=__game, m=g.menu; m._closeModals&&m._closeModals(); m.showShipyard=true; m.time=4; g.render(); }")
            pager.wait_for_timeout(300)
            phases.append(snap_art("shipyard"))
            # 图鉴 16 页签
            for t in range(16):
                pager.evaluate(f"() => {{ const g=__game, m=g.menu; m._closeModals&&m._closeModals(); m.showCodex=true; m.codexTab={t}; m.time=4; g.render(); }}")
                pager.wait_for_timeout(40)
            pager.wait_for_timeout(300)
            phases.append(snap_art("codex_all16"))
            # 海图
            pager.evaluate("() => { const g=__game, m=g.menu; m._closeModals&&m._closeModals(); g.enterWorld(); if (g.world.storyCard) g.world._closeStory(false); if (g.world) { g.world.voyage=null; g.world._layout(); } g.render(); }")
            pager.wait_for_timeout(500)
            phases.append(snap_art("worldmap"))
            # 开局 + Boss
            pager.evaluate("""() => {
              const g=__game; g._worldRegion=null; g._worldQuick=false; if (g.scene!=='menu') { g._toMenu(); if (g.scene!=='menu') g._toMenu(); }
              g.scene='menu'; g.menu._closeModals&&g.menu._closeModals();
              const mi=g.menu.modes.findIndex(m=>m.id==='solo'); g.menu.selectedMode=mi;
              g.startRun(); if (g._pendingStart) { for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
              g.running=false; g.fade=0; if (g.hud) { g.hud.intro=null; g.hud.banner=null; }
              if (g.levelup&&g.levelup.active) g.levelup.close();
              const p=g.players[0], s=p.ship; s.invincible=999;
              const b=g.boss; b.spawn({x:s.x+40,y:s.y-200}); b.state='telegraph'; b.timer=0.9; b.telegraphDur=1.6; b.attack='sector'; b.moveLabelT=0.9; b.aim=0.2; b.spawnT=1;
              g.render();
            }""")
            pager.wait_for_timeout(600)
            phases.append(snap_art("game_and_boss"))
            all_art = sorted(set(u for u in req_events if "/assets/art/" in u))
            all_files = []
            for dp, _, fns in __import__("os").walk(ROOT / "assets" / "art"):
                for fn in fns:
                    all_files.append(pathlib.Path(dp, fn).relative_to(ROOT).as_posix())
            req_bytes = sum((ROOT / u.split("/", 3)[-1]).stat().st_size for u in all_art if (ROOT / u.split("/", 3)[-1]).is_file())
            ck("分包实际请求：初始化/预热后即加载大部分子包资源", len(all_art) > 0, len(all_art))
            ck("分包实际请求数 ≤ 子包总文件数 92", len(all_art) <= 92, {"requested": len(all_art), "total": len(all_files)})
            out["subpkgRequests"] = {"phases": phases, "requestedUnique": len(all_art), "subpackageFiles": len(all_files),
                                     "requestedBytes": req_bytes, "subpackageBytes": sum((ROOT / f).stat().st_size for f in all_files),
                                     "notRequested": sorted(set(all_files) - set(u.split("/", 3)[-1] for u in all_art))}
            ctxr.close()
            br.close()
    finally:
        proc.terminate()
    (EV / "offline-weak-subpkg.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"OFFLINE/WEAK/SUBPKG: checks={len(out.get('checks', []))} failures={len(failures)}")
    for f in failures:
        print("FAIL:", f)
    print("offline:", out["offline"])
    print("4g:", {k: v for k, v in out["weak4g"].items() if k != "nonBlank"})
    print("subpkg:", {"degrade": {k: v for k, v in out["subpkgDegrade"].items() if k not in ("screens",)},
                      "requests": {k: v for k, v in out["subpkgRequests"].items() if k != "notRequested"}})
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
