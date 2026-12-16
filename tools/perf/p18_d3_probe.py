#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-D3 性能/降级前后对比探针（同机同视口同路径；开发工具，不进小游戏包）。

测量：
  cold    冷启动：页面开始 → 主菜单可交互 → 真实点击「起锚出海」→ 海图烘焙完成 →
          真实点击冲刺热区后 dashCd>0（局内可操作）；含高/中/低端设备模拟与 390×844。
  rebake  海图重烘：菜单→海图启航同一路径 _doLaunchRegion(region, true)，
          区域序列 strait→abyss→vortex→isles × rounds=2（第 2 轮观察缓存命中）；
          支持 --rebake-throttles 1,4（4× CPU 节流近似慢主线程）。
  heavy   最重场景：vortex 166s + 风暴 + BOSS + 满武器满进化，240 帧 update 预热 +
          120 帧 update+render 采样（prof 帧时间 / 粒子 / 内存 / 帧像素亮度）。
  degrade 降级路径：低端设备自动分级、运行时慢帧自动降级、无 WebGL+断网完整一局、
          2D 海面兜底像素亮度（不黑屏）、控制台/页面错误。

用法（仓库根目录）：
  python3 tools/perf/p18_d3_probe.py --root . --label after --out docs/性能/P18-D3/evidence/perf-after.json
  python3 tools/perf/p18_d3_probe.py --root /path/to/e5 --label before --out .../perf-before.json
  --only cold,rebake,heavy,degrade 可只跑部分小节。
"""
from __future__ import annotations

import argparse
import datetime
import json
import pathlib
import platform
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

REGIONS = [("strait", "ice"), ("abyss", "graveyard"), ("vortex", "trench"), ("isles", "village")]

COLLECTOR = r"""
(() => {
  const P = window.__d3 = { marks: {}, frames: [], longtasks: [], errors: [] };
  let last = 0;
  const mark = (k, t) => { if (P.marks[k] === undefined) P.marks[k] = +((t === undefined ? performance.now() : t)).toFixed(1); };
  mark('scriptStart', performance.now());
  try { const nav = performance.getEntriesByType('navigation')[0]; if (nav) P.marks.responseStart = +nav.responseStart.toFixed(1); } catch (e) {}
  document.addEventListener('DOMContentLoaded', () => mark('dcl'));
  window.addEventListener('load', () => mark('load'));
  function frame(ts) {
    if (last) P.frames.push(+(ts - last).toFixed(2)); else mark('firstFrame', ts);
    last = ts;
    const g = window.__game;
    if (g) {
      mark('gameObject');
      if (g.menu && g.menu.buttons && g.menu.buttons.length) mark('menuFrame', ts);
      if (g._worldReady) mark('worldReady', ts);
      if (g.scene === 'world') mark('worldScene', ts);
      if (g.scene === 'game') mark('gameScene', ts);
    }
    if (P.frames.length > 20000) P.frames.shift();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) P.longtasks.push({ start: +e.startTime.toFixed(1), duration: +e.duration.toFixed(1) });
    }).observe({ entryTypes: ['longtask'] });
  } catch (e) {}
  window.addEventListener('pageerror', (e) => P.errors.push(String(e.message || e)));
})();
"""

DEVICE_SHIM = r"""
(device) => {
  let _tt;
  Object.defineProperty(window, 'tt', {
    configurable: true,
    get() { return _tt; },
    set(v) {
      const orig = v.getSystemInfoSync.bind(v);
      v.getSystemInfoSync = () => Object.assign({}, orig(), device);
      _tt = v;
    },
  });
}
"""

NO_WEBGL = r"""
(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    if (String(type || '').toLowerCase().indexOf('webgl') >= 0) return null;
    return orig.call(this, type, ...args);
  };
})();
"""

HELPERS = r"""
() => {
  const G = () => window.__game;
  window.__R = {
    start(mode='solo', ship='sail', fast=true) {
      const g = G();
      if (g.scene === 'result' && g._pending) g._settleRun();
      if (g.scene !== 'menu') g._toMenu();
      g.menu.showCodex = false;
      const mi = g.menu.modes.findIndex((m) => m.id === mode);
      g.menu.selectedMode = mi >= 0 ? mi : 0;
      const si = g.menu.ships.findIndex((s) => s.id === ship);
      g.menu.selectedShip = si >= 0 ? si : 0;
      g.startRun();
      if (g._pendingStart) {
        for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
        g._pendingStart = false;
        g._startRunNow();
      }
      if (fast) { g.sound.update = () => {}; g.sound.play = () => {}; }
      return g.players.length;
    },
    forceEnd(win = false) {
      const g = G();
      for (const p of g.players) if (p) p.pendingLevels = 0;
      g._pendingLevels = 0;
      if (g.levelup) g.levelup.close();
      if (win) { if (!g.finished) g._finishRun(true); }
      else {
        for (const p of g.players) if (p) p.ship.hp = 0;
        g.update(1 / 30);
        if (!g.finished) g._finishRun(false);
      }
      return { scene: g.scene, finished: g.finished, result: !!(g.result && g.result.active) };
    },
  };
}
"""

BAKE_TIMING = r"""
(() => {
  const g = window.__game;
  if (window.__d3bakeInstalled) return;
  window.__d3bakeInstalled = true;
  window.__d3bake = { runs: [], frames: [], longtasks: [] };
  let last = 0;
  function frame(ts) {
    if (last) window.__d3bake.frames.push(ts - last);
    last = ts;
    if (window.__d3bake.frames.length > 30000) window.__d3bake.frames.shift();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__d3bake.longtasks.push({ start: e.startTime, duration: e.duration });
    }).observe({ entryTypes: ['longtask'] });
  } catch (e) {}

  function timed(obj, name, bucket) {
    const orig = obj[name];
    if (typeof orig !== 'function' || orig.__d3b) return;
    const wrapped = function (...args) {
      const run = window.__d3bake.current;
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
    wrapped.__d3b = true;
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
    const run = window.__d3bake.current;
    if (run && g._wtJob && !g._wtJob.step.__d3b) timed(g._wtJob, 'step', 'waterMs');
    const wasReady = g._worldReady;
    const result = pumpOrig.apply(this, args);
    if (run && !wasReady && g._worldReady && !run.readyAt) {
      run.readyAt = performance.now();
      run.cacheSize = g._seabedCache ? g._seabedCache.size : 0;
    }
    return result;
  };

  window.__d3bakeBegin = function (regionId, styleId, round) {
    if (g.scene !== 'menu') g._toMenu();
    const run = window.__d3bake.current = {
      regionId, styleId, round, t0: performance.now(), readyAt: 0,
      startMs: 0, gridMs: 0, seabedMs: 0, detailsMs: 0, waterMs: 0,
      assembleMs: 0, pumpMs: 0, gridCalls: 0, seabedCalls: 0,
      detailsCalls: 0, waterCalls: 0, pumpCalls: 0,
      framesBefore: window.__d3bake.frames.length,
      longtaskStart: window.__d3bake.longtasks.length,
      dpr: g.dpr, viewW: g.viewW, viewH: g.viewH, tier: g.renderTier,
    };
    g._worldRegion = regionId;
    g._doLaunchRegion(regionId, true);
    run.afterStartAt = performance.now();
    return { pending: g._pendingStart, baking: !!g._bake, ready: !!g._worldReady };
  };

  window.__d3bakeEnd = function () {
    const run = window.__d3bake.current;
    if (!run || !run.readyAt) return null;
    run.wallMs = +(run.readyAt - run.t0).toFixed(1);
    run.syncStartMs = +(run.afterStartAt - run.t0).toFixed(1);
    const fi = window.__d3bake.frames.slice(run.framesBefore);
    const li = window.__d3bake.longtasks.slice(run.longtaskStart)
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
    run.styleActual = g.mapGen && g.mapGen.map && g.mapGen.map.styleId;
    run.mapSeed = g.mapGen && g.mapGen.map && g.mapGen.map.seed;
    run.cacheSize = g._seabedCache ? g._seabedCache.size : 0;
    run.ready = !!g._worldReady && g.scene === 'game';
    run.seaGL = !!g.seaGL;
    run.waterShared = !!g._waterTile;
    window.__d3bake.runs.push(run);
    window.__d3bake.current = null;
    return run;
  };
})();
"""

HEAVY_JS = r"""
() => {
  const g = window.__game;
  const R = window.__R;
  if (!R) throw new Error('helper missing');
  R.start('solo', 'sail', true);
  const p = g.players[0];
  for (const id of Object.keys(p.weapons)) {
    if (id === 'broadside') { p.weapons[id] = 5; if (p.cannon) p.cannon.setLevel(5); }
    else if (p[id] && p[id].setLevel) { p.weapons[id] = 5; p[id].setLevel(5); }
  }
  for (const k of ['lightning','lantern','dolphin','whirlpool','charge','frost','tentacle','mine','beacon','ballista','whalesong']) {
    if (p[k]) p[k].evolved = true;
  }
  if (p.cannon && p.cannon.evolve) p.cannon.evolve();
  p.ship.invincible = 9999;
  g.director.time = 166;
  g.stormFired = false;
  if (g._fireStorm) g._fireStorm();
  if (g.storm) g.storm.t = 8;
  const c = g.mapGen.map.center;
  if (g.boss && g.boss.spawn) g.boss.spawn({ x: c.x, y: c.y });
  p.ship.x = c.x - 140; p.ship.y = c.y + 90;
  if (g.camera) {
    g.camera.x = p.ship.x - g.camera.viewW / 2;
    g.camera.y = p.ship.y - g.camera.viewH / 2;
  }
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  for (let i = 0; i < 240; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 999;
    // 最重场景前后对比固定负载：不触发运行时慢帧自动降级（另见 degrade 小节）
    g._perfT = -1e9;
    g.update(1 / 30);
  }
  g.profStart();
  const pp = g._prof;
  const t0 = performance.now();
  for (let i = 0; i < 120; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 999;
    g._perfT = -1e9;
    pp.acc = {};
    const fs = performance.now();
    pp._frameStart = fs;
    pp._last = fs;
    g.update(1 / 60);
    pp.tUpdate = performance.now() - fs;
    pp._last = performance.now();
    g.render();
    pp.tFrame = performance.now() - fs;
    pp.tRender = Math.max(0, pp.tFrame - pp.tUpdate);
    g._profEnd();
  }
  const wallMs = performance.now() - t0;
  const prof = g.profStop();
  const mem = g.memStats(true);
  // 画面非黑：主画布网格采样亮度（0~255）
  let lum = 0, nonBlack = 0, n = 0;
  try {
    const cv = g.canvas, cc = {}; // no-op
    const c2 = g.ctx;
    const step = Math.max(1, Math.floor(Math.min(cv.width, cv.height) / 36));
    const img = c2.getImageData(0, 0, cv.width, cv.height).data;
    for (let y = 0; y < cv.height; y += step) {
      for (let x = 0; x < cv.width; x += step) {
        const i = (y * cv.width + x) * 4;
        const l = 0.2126 * img[i] + 0.7152 * img[i + 1] + 0.0722 * img[i + 2];
        lum += l; if (l > 8) nonBlack++; n++;
      }
    }
  } catch (e) {}
  return {
    map: g.mapGen.map.styleId,
    directorTime: +g.director.time.toFixed(1),
    bossActive: !!(g.boss && g.boss.active),
    storm: !!g.storm,
    prof,
    wallMs: +wallMs.toFixed(1),
    unitFps: +(120 * 1000 / Math.max(1, wallMs)).toFixed(1),
    particles: {
      vfxActive: g.vfx ? g.vfx.active : 0,
      fxItems: g.fx ? g.fx.items.length : 0,
      wakes: g.wakeParticles ? g.wakeParticles.length : 0,
      fish: g.fishSchool ? g.fishSchool.fishes.length : 0,
    },
    canvas: {
      dpr: g.dpr, renderTier: g.renderTier, renderScale: g.renderScale,
      viewW: g.viewW, viewH: g.viewH,
      mainW: g.canvas.width, mainH: g.canvas.height,
      glW: g.glCanvas ? g.glCanvas.width : 0,
      worldW: g.worldCanvas ? g.worldCanvas.width : 0,
      seaFallback: !!g._seaFallback, lowQuality: !!g._lowQuality,
    },
    lum: n ? +(lum / n).toFixed(1) : null,
    nonBlackPct: n ? +(100 * nonBlack / n).toFixed(1) : null,
    mem,
    err: (document.getElementById('__err') || {}).textContent || '',
    errs: (window.__errs || []).slice(0, 5),
  };
}
"""

def start_server(root: pathlib.Path):
    last = None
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
                last = f"server exit {proc.returncode}"
                break
            try:
                with urllib.request.urlopen(url, timeout=0.5) as r:
                    if r.status == 200:
                        return proc, f"http://127.0.0.1:{port}"
            except Exception as e:
                last = e
            time.sleep(0.05)
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except Exception:
            proc.kill()
    raise RuntimeError(f"无法启动静态服务: {last}")


def launch_browser(pw):
    exe = None
    for cand in ("/opt/google/chrome/chrome", shutil.which("google-chrome"), shutil.which("chromium")):
        if cand and pathlib.Path(cand).exists():
            exe = cand
            break
    kw = {
        "headless": True,
        "args": ["--no-sandbox", "--enable-unsafe-swiftshader", "--js-flags=--expose-gc",
                 "--enable-precise-memory-info", "--autoplay-policy=no-user-gesture-required"],
    }
    if exe:
        kw["executable_path"] = exe
    return pw.chromium.launch(**kw)


def rect_center(page, expr):
    return page.evaluate(
        """(expr) => {
          const g = window.__game;
          const sa = (g.safe || {top:0, left:0});
          const r = eval(expr);
          if (!r) return null;
          return { x: sa.left + r.x + r.w / 2, y: sa.top + r.y + r.h / 2, w: r.w, h: r.h };
        }""", expr)


def attach_errs(page):
    errs = []
    page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("response", lambda r: errs.append(("http", r.status, r.url)) if r.status >= 400 else None)
    return errs


def run_cold(browser, base, out):
    configs = [
        {"id": "960x540-high", "vp": (960, 540), "tier": "high", "device": None},
        {"id": "390x844-high", "vp": (390, 844), "tier": "high", "device": None},
        {"id": "960x540-low-end", "vp": (960, 540), "tier": "", "device": {"benchmarkLevel": 5, "memorySize": 1024}},
    ]
    out["cold"] = {}
    for cfg in configs:
        vw, vh = cfg["vp"]
        ctx = browser.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=1, has_touch=True)
        page = ctx.new_page()
        page.set_default_timeout(180_000)
        errs = attach_errs(page)
        if cfg["device"]:
            page.add_init_script(f"({DEVICE_SHIM})({json.dumps(cfg['device'])})")
        page.add_init_script(COLLECTOR)
        url = f"{base}/preview.html?seed=scan0&tlm=off" + (f"&tier={cfg['tier']}" if cfg["tier"] else "")
        t_wall = time.time()
        page.goto(url, wait_until="load")
        page.wait_for_function("window.__d3 && window.__d3.marks.menuFrame", timeout=120_000)
        btn = rect_center(page, "__game.menu.buttons.find(b => b.id === 'start')")
        t_click = time.perf_counter()
        page.mouse.click(btn["x"], btn["y"])
        # 默认「剧情·海图」：起锚出海 → 海图（大世界）→ 关区域引子卡 → 点「启航」
        page.wait_for_function("__game.scene === 'world' || (__game.scene === 'game' && __game._worldReady)", timeout=60_000)
        path = []
        if page.evaluate("__game.scene") == "world":
            try:
                page.wait_for_function("!!(__game.world && __game.world.storyBtn)", timeout=4_000)
                card_btn = rect_center(page, "__game.world.storyBtn")
                page.mouse.click(card_btn["x"], card_btn["y"])
                path.append("closeIntroCard")
                page.wait_for_timeout(400)
            except Exception:
                path.append("noIntroCard")
            page.wait_for_function("!!(__game.world && __game.world.launchRect)", timeout=10_000)
            launch = rect_center(page, "__game.world.launchRect")
            path.append("launchBar")
            t_launch = time.perf_counter()
            page.mouse.click(launch["x"], launch["y"])
            click_to_world = round((t_launch - t_click) * 1000, 1)
            page.wait_for_function("__game.scene === 'game' && __game._worldReady", timeout=180_000)
            launch_to_run = round((time.perf_counter() - t_launch) * 1000, 1)
        else:
            path.append("directGame")
            click_to_world = None
            launch_to_run = round((time.perf_counter() - t_click) * 1000, 1)
        click_to_game = round((time.perf_counter() - t_click) * 1000, 1)
        # 可操作：真实指针点击右下冲刺热区，游戏侧 dashCd 生效
        zones = page.evaluate("() => __game.input.zones.map(z => ({kind:z.kind, x:z.x, y:z.y, r:z.r}))")
        dash = next((z for z in zones if z["kind"] == "dash"), None)
        dash_cd = 0
        if dash:
            for _ in range(4):
                page.mouse.click(dash["x"], dash["y"])
                try:
                    page.wait_for_function(
                        "() => { if (__game.players[0].actions.dashCd > 0) { if (!window.__d3.marks.operableAt) window.__d3.marks.operableAt = performance.now(); return true; } return false; }",
                        timeout=8_000)
                    break
                except Exception:
                    continue
            dash_cd = page.evaluate("() => __game.players[0].actions.dashCd")
        marks = page.evaluate("window.__d3.marks")
        frames = page.evaluate("window.__d3.frames")
        lts = page.evaluate("window.__d3.longtasks")
        game = page.evaluate("""() => { const g = __game; return {
          tier:g.renderTier, deviceTier:g._deviceTier, dpr:g.dpr, scale:g.renderScale,
          viewW:g.viewW, viewH:g.viewH, scene:g.scene, style:g.mapGen&&g.mapGen.map.styleId,
          seaFallback:!!g._seaFallback, seaGL:!!g.seaGL, fx:g._fxTier, post:g.postfx.tier,
          wakes:g._maxWakes, err: (document.getElementById('__err')||{}).textContent||'',
        }; }""")
        mem = page.evaluate("__game.memStats(true)")
        page.evaluate("__game.running = false")
        t_operable = marks.get("operableAt", marks.get("gameScene", 0))
        startup = {
            "navToMenuMs": round(marks.get("menuFrame", 0) - marks.get("scriptStart", 0), 1),
            "navToWorldSceneMs": round(marks.get("worldScene", 0) - marks.get("scriptStart", 0), 1),
            "navToGameSceneMs": round(marks.get("gameScene", 0) - marks.get("scriptStart", 0), 1),
            "navToWorldReadyMs": round(marks.get("worldReady", 0) - marks.get("scriptStart", 0), 1),
            "navToOperableMs": round(t_operable - marks.get("scriptStart", 0), 1),
            "clickToWorldMs": click_to_world,
            "launchToRunMs": launch_to_run,
            "clickToGameMs": click_to_game,
            "launchPath": "+".join(path),
            "wallLoadToOperableMs": round((time.time() - t_wall) * 1000, 1),
            "dashCdAfterTap": round(float(dash_cd or 0), 3),
            "operable": bool(dash_cd and dash_cd > 0),
            "longtaskMaxMs": round(max([x["duration"] for x in lts] or [0]), 1),
            "longtasks": len(lts),
            "framesDuringLaunch": len(frames),
            "frameMaxMs": round(max(frames or [0]), 1),
        }
        out["cold"][cfg["id"]] = {
            "url": url, "startup": startup, "game": game, "mem": mem,
            "marks": marks, "errors": errs[:5],
        }
        print(f"[cold:{cfg['id']}] menu={startup['navToMenuMs']}ms ready={startup['navToWorldReadyMs']}ms "
              f"operable={startup['navToOperableMs']}ms tier={game['tier']} ok={startup['operable']} errs={len(errs)}",
              flush=True)
        ctx.close()


def run_rebake(browser, base, out, rounds, throttles):
    out["rebake"] = {}
    for throttle in throttles:
        cdp = None
        ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
        page = ctx.new_page()
        page.set_default_timeout(180_000)
        errs = attach_errs(page)
        if throttle != 1:
            cdp = ctx.new_cdp_session(page)
            cdp.send("Emulation.setCPUThrottlingRate", {"rate": throttle})
        page.goto(f"{base}/preview.html?seed=scan0&tlm=off&tier=high", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=120_000)
        page.wait_for_function("__game.images && __game.images.get('sandTex')", timeout=60_000)
        page.evaluate(BAKE_TIMING)
        samples = []
        for idx, (region, style) in enumerate(REGIONS * rounds):
            page.evaluate("([r,s,i]) => window.__d3bakeBegin(r,s,i)", [region, style, idx])
            page.wait_for_function("window.__d3bake.current && window.__d3bake.current.readyAt", timeout=180_000)
            page.wait_for_timeout(80)
            run = page.evaluate("window.__d3bakeEnd()")
            samples.append(run)
            print(f"[rebake x{throttle}] r{run['round']} {region}/{run['styleActual']} wall={run['wallMs']}ms "
                  f"seabed={run.get('seabedMsCalls',0)}calls water={run.get('waterCalls',0)}calls "
                  f"cache={run.get('cacheSize')} ready={run['ready']}", flush=True)
        cold = [r for r in samples if r.get("seabedMsCalls", 0) > 0]
        warm = [r for r in samples if r.get("seabedMsCalls", 0) == 0]
        med = lambda rows: round(sorted(r["wallMs"] for r in rows)[len(rows)//2], 1) if rows else None
        out["rebake"][f"cpu{throttle}"] = {
            "viewport": {"width": 960, "height": 540, "dpr": 1},
            "cpuThrottle": throttle, "seed": "scan0", "rounds": rounds,
            "summary": {
                "coldN": len(cold), "coldMedianMs": med(cold),
                "coldMinMs": round(min((r["wallMs"] for r in cold), default=0), 1),
                "coldMaxMs": round(max((r["wallMs"] for r in cold), default=0), 1),
                "warmN": len(warm), "warmMedianMs": med(warm),
                "warmMaxMs": round(max((r["wallMs"] for r in warm), default=0), 1),
            },
            "runs": samples, "errors": errs[:5],
        }
        print(f"[rebake x{throttle}] SUMMARY cold={out['rebake'][f'cpu{throttle}']['summary']}", flush=True)
        ctx.close()


def run_heavy(browser, base, out):
    configs = [
        {"id": "960x540-high", "vp": (960, 540), "tier": "high"},
        {"id": "960x540-low", "vp": (960, 540), "tier": "low"},
        {"id": "390x844-high", "vp": (390, 844), "tier": "high"},
    ]
    out["heavy"] = {}
    for cfg in configs:
        vw, vh = cfg["vp"]
        ctx = browser.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=1)
        page = ctx.new_page()
        page.set_default_timeout(180_000)
        errs = attach_errs(page)
        page.goto(f"{base}/preview.html?seed=scan11&tlm=off&tier={cfg['tier']}", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=180_000)
        page.evaluate("window.__game.running = false")
        page.evaluate("(" + HELPERS + ")()")
        res = page.evaluate(HEAVY_JS)
        res["startup"] = {"errorsDuringLoad": errs[:5]}
        res["errors"] = errs[:5]
        out["heavy"][cfg["id"]] = res
        p = res["prof"]["ms"]
        print(f"[heavy:{cfg['id']}] frame_avg={p['frame']['avg']} p95={p['frame']['p95']} fps={res['prof']['fps']} "
              f"tex={res['mem']['textureMB']}MB heap={res['mem'].get('heap',{}).get('usedMB') if isinstance(res['mem'].get('heap'), dict) else None} "
              f"lum={res['lum']} nonBlack={res['nonBlackPct']}% errs={len(errs)}", flush=True)
        ctx.close()


def run_degrade(browser, base, out):
    out["degrade"] = {}
    # 1) 低端设备自动分级 + 最重场景（低配自动降级）
    ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=2)
    page = ctx.new_page()
    page.set_default_timeout(180_000)
    errs = attach_errs(page)
    page.add_init_script(f"({DEVICE_SHIM})({json.dumps({'benchmarkLevel': 5, 'memorySize': 1024})})")
    page.goto(f"{base}/preview.html?seed=scan11&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120_000)
    page.evaluate("window.__game.running = false")
    page.evaluate("(" + HELPERS + ")()")
    res = page.evaluate("""() => {
      const g = __game;
      const before = { tier:g.renderTier, scale:g.renderScale, dpr:g.dpr, fx:g._fxTier,
        post:g.postfx.tier, wakes:g._maxWakes, soundLow:!!g.sound.low, maxSfx:g.sound._maxSfx };
      window.__R.start('solo');
      const p = g.players[0]; p.ship.invincible = 999;
      g.director.time = 166; g.stormFired = false; if (g._fireStorm) g._fireStorm();
      if (g.storm) g.storm.t = 8;
      const c = g.mapGen.map.center; if (g.boss && g.boss.spawn) g.boss.spawn({x:c.x, y:c.y});
      p.ship.x = c.x - 140; p.ship.y = c.y + 90;
      g.profStart();
      for (let i = 0; i < 120; i++) {
        if (g.levelup && g.levelup.active) g._pickChoice(0);
        p.ship.invincible = 999;
        g.update(1/30);
        if (i % 3 === 0) g.render();
      }
      const prof = g.profStop();
      const mem = g.memStats(true);
      let lum = 0, nonBlack = 0, n = 0;
      try {
        const cv = g.canvas, img = g.ctx.getImageData(0, 0, cv.width, cv.height).data;
        const step = Math.max(1, Math.floor(Math.min(cv.width, cv.height) / 36));
        for (let y = 0; y < cv.height; y += step) for (let x = 0; x < cv.width; x += step) {
          const i = (y * cv.width + x) * 4;
          const l = 0.2126 * img[i] + 0.7152 * img[i + 1] + 0.0722 * img[i + 2];
          lum += l; if (l > 8) nonBlack++; n++;
        }
      } catch (e) {}
      return { before, after: { tier:g.renderTier, low:!!g._lowQuality, fx:g._fxTier, post:g.postfx.tier, wakes:g._maxWakes },
        scene:g.scene, prof, mem, lum: n ? +(lum/n).toFixed(1) : null, nonBlackPct: n ? +(100*nonBlack/n).toFixed(1) : null,
        err: (document.getElementById('__err')||{}).textContent||'' };
    }""")
    res["errors"] = errs[:5]
    out["degrade"]["low-end-auto"] = res
    print(f"[degrade:low-end] tier={res['before']['tier']} scale={res['before']['scale']} dpr={res['before']['dpr']} "
          f"fx={res['before']['fx']} soundLow={res['before']['soundLow']} lum={res['lum']} errs={len(errs)}", flush=True)
    ctx.close()

    # 2) 无 WebGL + 外网全部失败：2D 海面完成一局到结算
    ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
    ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith("http://127.0.0.1") else route.abort())
    page = ctx.new_page()
    page.set_default_timeout(180_000)
    errs = attach_errs(page)
    page.add_init_script(NO_WEBGL)
    page.goto(f"{base}/preview.html?seed=scan11&tlm=off&tier=low", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120_000)
    page.evaluate("window.__game.running = false")
    page.evaluate("(" + HELPERS + ")()")
    res = page.evaluate("""() => {
      const g = __game;
      const fb = { fallback:!!g._seaFallback, seaGL:g.seaGL, fx:g._fxTier, post:g.postfx.tier, dpr:g.dpr };
      window.__R.start('solo');
      const p = g.players[0]; p.ship.invincible = 999;
      const t0 = performance.now();
      for (let i = 0; i < 60; i++) {
        if (g.levelup && g.levelup.active) g._pickChoice(0);
        p.ship.invincible = 999;
        const fs = performance.now(); g.update(1/30); g.render();
        g._d3Frame = g._d3Frame || []; g._d3Frame.push(performance.now() - fs);
      }
      const wall = performance.now() - t0;
      const fr = g._d3Frame.slice().sort((a,b)=>a-b);
      const pct = q => fr[Math.min(fr.length-1, Math.floor(fr.length*q))];
      let lum = 0, nonBlack = 0, n = 0;
      try {
        const cv = g.canvas, img = g.ctx.getImageData(0, 0, cv.width, cv.height).data;
        const step = Math.max(1, Math.floor(Math.min(cv.width, cv.height) / 36));
        for (let y = 0; y < cv.height; y += step) for (let x = 0; x < cv.width; x += step) {
          const i = (y * cv.width + x) * 4;
          const l = 0.2126 * img[i] + 0.7152 * img[i + 1] + 0.0722 * img[i + 2];
          lum += l; if (l > 8) nonBlack++; n++;
        }
      } catch (e) {}
      const noted = !!g._fallbackNoted;
      const ended = window.__R.forceEnd(false);
      g.render();
      const mem = g.memStats(true);
      return { fb, noted, wallMs:+wall.toFixed(1), frameAvg:+(wall/fr.length).toFixed(1),
        frameP95:+pct(.95).toFixed(1), fps:+(fr.length*1000/Math.max(1,wall)).toFixed(1),
        lum: n ? +(lum/n).toFixed(1) : null, nonBlackPct: n ? +(100*nonBlack/n).toFixed(1) : null,
        ended, resultScene:g.scene, resultActive:!!(g.result&&g.result.active), mem,
        err: (document.getElementById('__err')||{}).textContent||'' };
    }""")
    res["errors"] = errs[:5]
    out["degrade"]["no-webgl-offline"] = res
    print(f"[degrade:no-webgl] fallback={res['fb']['fallback']} noted={res['noted']} fps={res['fps']} "
          f"lum={res['lum']} result={res['resultActive']} errs={len(errs)}", flush=True)
    ctx.close()

    # 3) 运行时慢帧自动降级（修复 scene 'play' → 'game'）
    ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
    page = ctx.new_page()
    page.set_default_timeout(180_000)
    errs = attach_errs(page)
    page.goto(f"{base}/preview.html?seed=scan11&tlm=off&tier=high", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120_000)
    page.evaluate("window.__game.running = false")
    page.evaluate("(" + HELPERS + ")()")
    res = page.evaluate("""() => {
      const g = __game; window.__R.start('solo');
      const p = g.players[0]; p.ship.invincible = 999;
      g.director.time = 6;
      const before = { low:!!g._lowQuality, fx:g._fxTier, post:g.postfx.tier, wakes:g._maxWakes };
      // 模拟连续缓慢帧（dt=0.05 > 22ms 阈值）直到触发
      for (let i = 0; i < 60 && !g._lowQuality; i++) {
        if (g.levelup && g.levelup.active) g._pickChoice(0);
        p.ship.invincible = 999;
        g.update(0.05);
      }
      const after = { low:!!g._lowQuality, fx:g._fxTier, post:g.postfx.tier, wakes:g._maxWakes,
        vfx: g.vfx.quality, pfx: g.fx.quality, autoQ: g.vfx.autoQuality,
        seaLow: g.seaGL ? !!g.seaGL._low : null };
      // 降级后继续渲染确认不崩
      g.render();
      return { before, after, scene:g.scene, renderTicks: 1,
        err: (document.getElementById('__err')||{}).textContent||'' };
    }""")
    res["errors"] = errs[:5]
    out["degrade"]["runtime-auto-downshift"] = res
    print(f"[degrade:auto] before={res['before']} after={res['after']} errs={len(errs)}", flush=True)
    ctx.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--label", default="after")
    ap.add_argument("--out", required=True)
    ap.add_argument("--only", default="cold,rebake,heavy,degrade")
    ap.add_argument("--rebake-rounds", type=int, default=2)
    ap.add_argument("--rebake-throttles", default="1,4")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    only = {x.strip() for x in args.only.split(",") if x.strip()}
    throttles = [float(x) for x in args.rebake_throttles.split(",") if x.strip()]
    throttles = [int(t) if t == int(t) else t for t in throttles]
    outp = pathlib.Path(args.out)
    out = {}
    if outp.exists():
        try:
            out = json.loads(outp.read_text(encoding="utf-8"))
        except Exception:
            out = {}
    out.update({
        "schema": "p18-d3-perf-v1",
        "label": args.label,
        "root": str(root),
        "seed": {"cold": "scan0", "rebake": "scan0", "heavy": "scan11"},
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "environment": {
            "python": sys.version.split()[0], "platform": platform.platform(),
            "browser": "chrome-headless (SwiftShader 软光栅)",
            "note": "无 GPU 软件渲染；绝对 fps/耗时仅用于同机同视口前后相对比较，不代表真机",
        },
    })
    srv, base = start_server(root)
    try:
        with sync_playwright() as pw:
            browser = launch_browser(pw)
            try:
                if "cold" in only:
                    run_cold(browser, base, out)
                if "rebake" in only:
                    run_rebake(browser, base, out, args.rebake_rounds, throttles)
                if "heavy" in only:
                    run_heavy(browser, base, out)
                if "degrade" in only:
                    run_degrade(browser, base, out)
            finally:
                browser.close()
    finally:
        try:
            srv.terminate()
            srv.wait(timeout=3)
        except Exception:
            try:
                srv.kill()
            except Exception:
                pass
    outp.parent.mkdir(parents=True, exist_ok=True)
    outp.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote", outp)


if __name__ == "__main__":
    main()
