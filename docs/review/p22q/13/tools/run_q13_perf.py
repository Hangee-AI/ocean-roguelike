#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22Q-13 性能与长时稳定证据生成。

固定参考环境：
  - 无头 Chromium（SwiftShader，无真实 GPU；GPU/真机帧率不冒充）
  - 1280×720 / seed scan0 / low 画质 + 2D 海面兜底（同 p21-17 口径）
  - 冷启动 ×3：导航→世界就绪→首帧
  - 实时 rAF 15s：帧间隔 / update / render / LongTask / heap
  - 连续 5 局 × 240s 固定 60Hz 步长（共 20 游戏分钟）：主菜单→船坞→出航→升级→Boss→结算→重开，
    逐帧 update + 每 2 帧 render，记录帧耗时、长帧、内存峰值与对象峰值。

输出：docs/review/p22q/13/perf.json
"""
from __future__ import annotations

import functools
import http.server
import json
import os
import pathlib
import platform
import re
import subprocess
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = ROOT / "docs" / "review" / "p22q" / "13"
VIEW = {"width": 1280, "height": 720}
SEED = "scan0"
CYCLES = 5
CYCLE_SEC = 240.0
DT = 1 / 60.0


def start_server():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    class QuietServer(http.server.ThreadingHTTPServer):
        def handle_error(self, request, client_address):
            pass
    srv = QuietServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader",
            "--js-flags=--expose-gc", "--enable-precise-memory-info",
            "--autoplay-policy=no-user-gesture-required"]
    errs = []
    for path in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"):
        if os.path.isfile(path):
            try:
                return pw.chromium.launch(executable_path=path, headless=True, args=args)
            except Exception as e:
                errs.append(f"{path}: {e}")
    raise RuntimeError("无法启动浏览器: " + " | ".join(errs))


def env_info():
    def sh(cmd):
        try:
            return subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=10).stdout.strip()
        except Exception as e:
            return f"ERR: {e}"
    mem = "n/a"
    try:
        for line in pathlib.Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemTotal:"):
                mem = line.strip()
                break
    except Exception:
        pass
    cpu = "n/a"
    try:
        for line in pathlib.Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                cpu = line.split(":", 1)[1].strip()
                break
    except Exception:
        pass
    return {
        "collectedAt": time.strftime("%Y-%m-%d %H:%M:%S %z"),
        "os": platform.platform(),
        "kernel": platform.release(),
        "cpu": cpu,
        "cores": os.cpu_count(),
        "memory": mem,
        "node": sh("node --version"),
        "python": sh("python3 --version"),
        "chrome": sh("/opt/google/chrome/chrome --version"),
        "gitHead": sh(f"git -C {ROOT} rev-parse HEAD"),
        "gitBranch": sh(f"git -C {ROOT} branch --show-current"),
        "packageVersion": json.loads((ROOT / "package.json").read_text()).get("version"),
        "viewport": VIEW,
        "seed": SEED,
        "gpu": "BLOCKED：无真实 GPU；Chromium 使用 SwiftShader 软件光栅（实时帧率不代表真机/手机）",
        "device": "BLOCKED：无抖音真机/模拟器；持续 20 分钟为桌面无头同机验证",
    }


INIT_SCRIPT = r"""
(() => {
  window.__navT0 = performance.now();
  window.__firstRender = null;
  const iv = setInterval(() => {
    if (window.__game && !window.__game.__perfHook) {
      const g = window.__game;
      g.__perfHook = true;
      const r = g.render.bind(g);
      g.render = function () {
        if (window.__firstRender == null) window.__firstRender = +(performance.now() - window.__navT0).toFixed(1);
        return r();
      };
      clearInterval(iv);
    }
  }, 0);
})();
"""

COLD_JS = r"""
() => {
  const g = window.__game;
  const nav = (performance.getEntriesByType('navigation') || [])[0] || {};
  return {
    ready: !!g._worldReady,
    firstRenderMs: window.__firstRender,
    worldReadyMs: +(performance.now() - window.__navT0).toFixed(1),
    domContentLoadedMs: nav.domContentLoadedEventEnd != null ? +nav.domContentLoadedEventEnd.toFixed(1) : null,
    loadEventMs: nav.loadEventEnd != null ? +nav.loadEventEnd.toFixed(1) : null,
    images: Object.keys(g.images._imgs || {}).length,
    tier: g.renderTier, scale: g.renderScale, dpr: g.dpr,
    fatal: (document.getElementById('__err') || {}).textContent || '',
  };
}
"""

PREP_SOAK_JS = r"""
() => {
  const g = window.__game;
  g.running = false;
  g.settings.set('quality', 'low');
  g._applyPresentationSettings();
  g._seaFallback = true;
  g.seaGL = null;
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  window.__soak = { errs: [] };
  window.addEventListener('error', (e) => window.__soak.errs.push(String(e.message || e)));
  return {
    view: [g.viewW, g.viewH], renderScale: g.renderScale, dpr: g.dpr,
    tier: g.renderTier, seaFallback: !!g._seaFallback, soundStubbed: true,
  };
}
"""

REALTIME_JS = r"""
async (seconds) => {
  const g = window.__game;
  g.running = false;
  g.menu.showCodex = false;
  g.settings.set('quality', 'low'); g._applyPresentationSettings();
  g._seaFallback = true; g.seaGL = null;
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  g.startRun();
  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
  const p = g.players[0];
  p.ship.invincible = 1e9;
  if (g.levelup && g.levelup.active) g.levelup._hardClose();
  p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
  const lv = { broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, dolphin: 2, whirlpool: 2, tide: 1,
    charge: 2, frost: 2, mine: 2, ballista: 2, keel: 1, trawl: 2, depthcharge: 1, whaleoil: 1, net: 1, school: 1, ram: 1 };
  const W = (await import('./js/config.js')).CONFIG.weapons;
  for (const id of Object.keys(lv)) {
    if (p.weapons[id] === undefined) continue;
    const max = W[id] && W[id].maxLevel ? W[id].maxLevel : lv[id];
    p.weapons[id] = Math.min(max, lv[id]);
    if (id === 'broadside' && p.cannon) p.cannon.setLevel(p.weapons[id]);
    else if (p[id] && p[id].setLevel) p[id].setLevel(p.weapons[id]);
  }
  if (g._syncWeaponMods) g._syncWeaponMods(p);
  g.director.time = 12; p.level = 8; p.nextXp = 1e12; p.xp = 0;
  const M = { u: [], r: [] };
  const origU = g.update.bind(g), origR = g.render.bind(g);
  g.update = function (dt) { const t0 = performance.now(); origU(dt); M.u.push(performance.now() - t0); };
  g.render = function () { const t0 = performance.now(); origR(); M.r.push(performance.now() - t0); };
  const longtasks = [];
  let po = null;
  try { po = new PerformanceObserver((list) => { for (const e of list.getEntries()) longtasks.push(+e.duration.toFixed(1)); }); po.observe({ entryTypes: ['longtask'] }); } catch (e) {}
  const t0 = performance.now();
  const timer = setInterval(() => {
    const t = g.director.time;
    const a = t * 1.3 + Math.sin(t * 2.1) * 0.8;
    g.input.channels[0] = { active: true, dx: Math.cos(a), dy: Math.sin(a), mag: 1, id: 0, touchId: null };
    p.ship.invincible = 1e9; p.ship.hp = p.ship.maxHp;
    let aliveN = 0; for (const f of g.fishSchool.fishes) if (!f.dead) aliveN++;
    for (let j = aliveN; j < 28; j++) {
      const aa = j * 2.399 + t, d = 70 + ((j * 37) % 170);
      g.fishSchool.fishes.push(g.fishSchool._makeKind(p.ship.x + Math.cos(aa) * d, p.ship.y + Math.sin(aa) * d, j % 9 === 0 ? 'elite' : 'herring', 3));
    }
    if (g.levelup && g.levelup.active) { for (let ci = 0; ci < g.levelup.choices.length; ci++) if (!g.levelup.isPicked(ci) && g.levelup.canSelect(ci)) { g._pickChoice(ci); break; } }
  }, 100);
  const iv = [], heap = [];
  let lastTs = 0, frames = 0;
  await new Promise((resolve) => {
    function tick(ts) {
      if (lastTs) iv.push(+(ts - lastTs).toFixed(1));
      lastTs = ts; frames++;
      if (frames % 10 === 0 && performance.memory) heap.push(+(performance.memory.usedJSHeapSize / 1048576).toFixed(1));
      if (performance.now() - t0 < seconds * 1000) requestAnimationFrame(tick);
      else resolve();
    }
    g.lastTs = 0; g.running = true; g.start();
    requestAnimationFrame(tick);
  });
  clearInterval(timer); g.running = false;
  if (po) try { po.disconnect(); } catch (e) {}
  g.update = origU; g.render = origR;
  const q = (a, k) => { const s = a.slice().sort((x, y) => x - y); return +(s[Math.min(s.length - 1, Math.floor(s.length * k))] || 0).toFixed(2); };
  const wall = (performance.now() - t0) / 1000;
  return {
    seconds: +wall.toFixed(1), frames, fps: +(frames / Math.max(0.1, wall)).toFixed(1),
    frameIntervals: { p50: q(iv, .5), p95: q(iv, .95), p99: q(iv, .99), max: q(iv, 1),
      over33: iv.filter((v) => v > 33).length, over50: iv.filter((v) => v > 50).length, over100: iv.filter((v) => v > 100).length },
    updateMs: { p50: q(M.u, .5), p95: q(M.u, .95), p99: q(M.u, .99), max: q(M.u, 1) },
    renderMs: { p50: q(M.r, .5), p95: q(M.r, .95), p99: q(M.r, .99), max: q(M.r, 1) },
    longtasks: { count: longtasks.length, max: longtasks.length ? Math.max(...longtasks) : 0 },
    heap: { max: heap.length ? Math.max(...heap) : null, last: heap.length ? heap[heap.length - 1] : null },
    gameTime: +(g.director ? g.director.time : 0).toFixed(1),
  };
}
"""

CYCLE_JS = r"""
(args) => {
  const { cycleSec, dt, renderEvery, cycle } = args;
  const g = window.__game;
  const q = (a, k) => { const s = a.slice().sort((x, y) => x - y); return +(s[Math.min(s.length - 1, Math.floor(s.length * k))] || 0).toFixed(2); };
  const archiveBefore = ((g.archive && g.archive.data && g.archive.data.runs) || 0);
  const r = window.__R || null;
  const pick = () => {
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    const pr = g.players[g.levelup.playerId ?? 0] || g.players[0];
    let best = -1, br = 1e9;
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i];
      if (!c || c.picked) continue;
      if (g.levelup.pickedSet && g.levelup.pickedSet.has(i)) continue;
      if (g._choiceLegal && pr && !g._choiceLegal(pr, c)) continue;
      const id = c.id || c.kind || '';
      const rk = c.evolve ? -10 : (['broadside','lightning','harpoon','anchor','sail','compass','ram','keel','loader','tide','school','whirlpool','frost','thunderhead','mine','whale','seagull','dolphin','tentacle','draught','repair'].indexOf(id) >= 0 ? ['broadside','lightning','harpoon','anchor','sail','compass','ram','keel','loader','tide','school','whirlpool','frost','thunderhead','mine','whale','seagull','dolphin','tentacle','draught','repair'].indexOf(id) : 50);
      if (rk < br) { br = rk; best = i; }
    }
    if (best < 0) return false;
    g._pickChoice(best);
    return true;
  };
  const steer = () => {
    for (const p of g.players) {
      if (!p || p.wreck || p.ship.hp <= 0) continue;
      const s = p.ship;
      let tx = g.mapGen.map.center.x, ty = g.mapGen.map.center.y, best = 1e18;
      for (const o of g.xpOrbs) { const dd = (o.x - s.x) ** 2 + (o.y - s.y) ** 2; if (dd < best) { best = dd; tx = o.x; ty = o.y; } }
      let dx = tx - s.x, dy = ty - s.y;
      if (s.x < 260) dx += 500;
      if (s.x > g.mapGen.map.width - 260) dx -= 500;
      if (s.y < 260) dy += 500;
      if (s.y > g.mapGen.map.height - 260) dy -= 500;
      const m = Math.hypot(dx, dy) || 1;
      g.input.channels[p.id] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: p.id, touchId: null };
    }
  };
  const startRun = () => {
    if (g.scene === 'result' && g._pending && g._settleRun) g._settleRun();
    if (g.scene !== 'menu' && g._toMenu) g._toMenu();
    g.menu.showCodex = false;
    const mi = g.menu.modes.findIndex((m) => m.id === 'solo'); g.menu.selectedMode = mi >= 0 ? mi : 0;
    const si = g.menu.ships.findIndex((s) => s.id === 'sail'); g.menu.selectedShip = si >= 0 ? si : 0;
    g.startRun();
    if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
    const p = g.players[0];
    p.ship.invincible = 1e9;
    if (g.levelup && g.levelup.active) g.levelup.close();
    p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
    if (g._cine) g._cine = null;
  };
  const totalFrames = Math.round(cycleSec / dt);
  const upd = [], ren = [];
  const heap = [];
  let heapMax = 0, heapLast = 0;
  let over16 = 0, over33 = 0, over50 = 0, renderFrames = 0;
  let maxFish = 0, maxParticles = 0, maxFx = 0, evFrames = 0;
  let sceneSeq = [];
  let lastScene = g.scene;
  let resultAt = -1, settled = false, runStarted = false, lvPicks = 0, evos = 0;
  let bossSeen = false, bossEnraged = false;
  let gameEndAt = -1, lastGameT = 0;
  let updateErr = null;
  const t0 = performance.now();
  for (let f = 0; f < totalFrames; f++) {
    const t = f * dt;
    try {
      // 0-10s：主菜单 + 船坞浏览
      if (t < 10) {
        if (g.scene !== 'menu') g._toMenu();
        if (t > 2 && t < 6) g.menu.showShipyard = true;
        else if (t >= 6) g.menu.showShipyard = false;
        if (t > 4 && t < 7) g.menu.showCodex = true;
        else g.menu.showCodex = false;
      } else if (!runStarted) {
        runStarted = true; startRun();
        lastGameT = 0;
      }
      let tU0 = performance.now();
      if (g.scene === 'result') {
        if (resultAt < 0) resultAt = t;
        if (!settled && t - resultAt > 20) {
          settled = true;
          if (g._pending && g._settleRun) g._settleRun();
          if (g._toMenu) g._toMenu();
        }
        g.update(dt);
      } else if (g.scene === 'game') {
        const p = g.players[0];
        p.ship.invincible = 1e9;
        if (g.levelup && g.levelup.active) { if (pick()) lvPicks++; }
        else {
          if (f % 45 === 0 && g._tryDash) g._tryDash(p);
          if (f % 60 === 0 && g._castSkill) g._castSkill(p);
        }
        steer();
        let alive = 0;
        for (const fi of g.fishSchool.fishes) if (!fi.dead) alive++;
        const kk = ['herring','common','puffer','eel','rammer','armored','elite'];
        for (let j = alive; j < 28; j++) {
          const aa = j * 2.399 + t, d = 70 + ((j * 37) % 170);
          try { g.fishSchool.fishes.push(g.fishSchool._makeKind(p.ship.x + Math.cos(aa) * d, p.ship.y + Math.sin(aa) * d, kk[j % kk.length], 3)); } catch (e) {}
        }
        if (g.director) lastGameT = g.director.time;
        const evoBefore = g.players.reduce((n, qq) => n + (qq && g._evolvedCount ? g._evolvedCount(qq) : 0), 0);
        g.update(dt);
        const evoAfter = g.players.reduce((n, qq) => n + (qq && g._evolvedCount ? g._evolvedCount(qq) : 0), 0);
        if (evoAfter > evoBefore) evos += evoAfter - evoBefore;
        if (g.boss && g.boss.active && !g.boss.killed) { bossSeen = true; if (g.boss.enraged || g.boss.tide) bossEnraged = true; }
        if (g.scene === 'result' && gameEndAt < 0) { gameEndAt = t; resultAt = t; }
      } else {
        g.update(dt);
      }
      const du = performance.now() - tU0;
      upd.push(du);
      // 每 2 帧渲染一次（30Hz）
      let dr = 0;
      if (f % renderEvery === 0) {
        const tR0 = performance.now();
        g.render();
        dr = performance.now() - tR0;
        ren.push(dr); renderFrames++;
      }
      const dframe = du + dr;
      if (dframe > 16.7) over16++;
      if (dframe > 33) over33++;
      if (dframe > 50) over50++;
      if (g.scene !== lastScene) { sceneSeq.push({ t: +t.toFixed(1), scene: g.scene }); lastScene = g.scene; }
      if (f % 60 === 0) {
        if (performance.memory) {
          const hm = +(performance.memory.usedJSHeapSize / 1048576).toFixed(1);
          heap.push(hm);
          if (hm > heapMax) heapMax = hm;
          heapLast = hm;
        }
        const aliveN = g.fishSchool ? g.fishSchool.fishes.length : 0;
        if (aliveN > maxFish) maxFish = aliveN;
        const parts = g.vfx && g.vfx.parts ? g.vfx.parts.filter((x) => x.t > 0).length : 0;
        if (parts > maxParticles) maxParticles = parts;
        const fxN = g.fx && g.fx.items ? g.fx.items.length : 0;
        if (fxN > maxFx) maxFx = fxN;
      }
    } catch (e) {
      updateErr = String(e && e.stack || e);
      break;
    }
  }
  // 收尾：若仍在结算/局内则结算回菜单，保证下一局可重开
  try {
    if (g.scene === 'game') {
      if (g.levelup && g.levelup.active) g.levelup.close();
      if (!g.finished) g._finishRun(true);
    }
    if (g.scene === 'result' && g._pending && g._settleRun) g._settleRun();
    if (g.scene !== 'menu' && g._toMenu) g._toMenu();
  } catch (e) { if (!updateErr) updateErr = String(e); }
  const wall = performance.now() - t0;
  const archiveAfter = ((g.archive && g.archive.data && g.archive.data.runs) || 0);
  const n = upd.length || 1;
  const avg = (a) => +(a.reduce((s, v) => s + v, 0) / Math.max(1, a.length)).toFixed(3);
  const top = (a, k) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * k))] || 0;
  return {
    cycle, cycleSec, frames: upd.length, wallMs: +wall.toFixed(0),
    effectiveSpeed: +(cycleSec / (wall / 1000)).toFixed(2),
    gameTimeAtEnd: +lastGameT.toFixed(1), resultReached: resultAt >= 0, resultAtSec: resultAt >= 0 ? +resultAt.toFixed(1) : null,
    bossSeen, bossEnraged, levelupPicks: lvPicks, evolutions: evos,
    sceneSeq,
    updateMs: { avg: avg(upd), p50: +top(upd, .5).toFixed(3), p95: +top(upd, .95).toFixed(3), p99: +top(upd, .99).toFixed(3), max: +top(upd, 1).toFixed(2) },
    renderMs: { avg: avg(ren), p50: +top(ren, .5).toFixed(3), p95: +top(ren, .95).toFixed(3), p99: +top(ren, .99).toFixed(3), max: +top(ren, 1).toFixed(2), frames: renderFrames },
    frameMs: { avg: +(avg(upd) + avg(ren) / renderEvery).toFixed(3),
      over16_7: over16, over33: over33, over50: over50 },
    heap: { samples: heap, maxMB: heapMax, lastMB: heapLast },
    objectsPeak: { fish: maxFish, vfxParts: maxParticles, fxItems: maxFx },
    archive: { before: archiveBefore, after: archiveAfter },
    errors: window.__soak ? window.__soak.errs.slice(0, 5) : [],
    updateErr,
    fatal: (document.getElementById('__err') || {}).textContent || '',
  };
}
"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    res = {"schema": "p22q-13-perf-v1", "env": env_info()}
    srv, base = start_server()
    print("server", base, flush=True)
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            # 1) 冷启动 ×3
            cold = []
            for i in range(3):
                ctx = browser.new_context(viewport=VIEW, device_scale_factor=1)
                page = ctx.new_page()
                page.set_default_timeout(120000)
                errs = []
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.add_init_script(INIT_SCRIPT)
                t_wall = time.time()
                page.goto(f"{base}/preview.html?seed={SEED}&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
                info = page.evaluate(COLD_JS)
                info["wallSec"] = round(time.time() - t_wall, 2)
                info["errors"] = errs[:3]
                cold.append(info)
                print(f"cold {i+1}: ready={info['worldReadyMs']}ms firstRender={info['firstRenderMs']}ms imgs={info['images']}", flush=True)
                ctx.close()
            res["coldStart"] = cold

            # 2) 实时 rAF 15s（low + 2D 兜底）
            ctx = browser.new_context(viewport=VIEW, device_scale_factor=1)
            page = ctx.new_page()
            page.set_default_timeout(180000)
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.goto(f"{base}/preview.html?seed={SEED}&tlm=off", wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
            setup = page.evaluate(PREP_SOAK_JS)
            page.evaluate("async () => { const m = await import('./js/config.js'); window.__CONFIG = m.CONFIG; }")
            rt = page.evaluate(REALTIME_JS, 15.0)
            rt["errors"] = errs[:5]
            rt["setup"] = setup
            res["realtime15s"] = rt
            print("realtime15s:", {k: rt[k] for k in ("fps", "frameIntervals", "updateMs", "renderMs", "heap")}, flush=True)

            # 3) 连续 5 局 × 240s 固定 60Hz（共 20 游戏分钟）
            ctx2 = browser.new_context(viewport=VIEW, device_scale_factor=1)
            page2 = ctx2.new_page()
            page2.set_default_timeout(600000)
            errs2 = []
            page2.on("pageerror", lambda e: errs2.append(str(e)))
            page2.add_init_script(INIT_SCRIPT)
            page2.goto(f"{base}/preview.html?seed={SEED}&tlm=off", wait_until="load")
            page2.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
            page2.evaluate("window.__game.running = false")
            page2.evaluate("""() => {
              const store = { meta: {}, career: {}, archive: {}, daily: {}, lb: {} };
              const read = (k) => { try { let v = JSON.parse(localStorage.getItem(k) || 'null'); for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v); return v; } catch (e) { return null; } };
              window.__R = {
                store: () => ({ meta: read('nuchaogufan_meta_v1'), archive: read('nuchaogufan_archive_v1'), career: read('nuchaogufan_career_v1') }),
              };
            }""")
            prep = page2.evaluate(PREP_SOAK_JS)
            page2.evaluate("""() => {
              // 固定参考：先清档，保证 5 局从同一初始状态开始
              try { localStorage.clear(); } catch (e) {}
            }""")
            # 清档后重新加载
            page2.reload(wait_until="load")
            page2.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
            page2.evaluate("window.__game.running = false")
            prep = page2.evaluate(PREP_SOAK_JS)
            page2.evaluate("""() => {
              const read = (k) => { try { let v = JSON.parse(localStorage.getItem(k) || 'null'); for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v); return v; } catch (e) { return null; } };
              window.__R = { store: () => ({ meta: read('nuchaogufan_meta_v1'), archive: read('nuchaogufan_archive_v1'), career: read('nuchaogufan_career_v1') }) };
            }""")
            cycles = []
            for c in range(CYCLES):
                out = page2.evaluate(CYCLE_JS, {"cycleSec": CYCLE_SEC, "dt": DT, "renderEvery": 10, "cycle": c})
                cycles.append(out)
                print(f"cycle {c+1}: wall={out['wallMs']}ms speed={out['effectiveSpeed']}x game={out['gameTimeAtEnd']}s "
                      f"result={out['resultReached']} boss={out['bossSeen']}/{out['bossEnraged']} picks={out['levelupPicks']} evo={out['evolutions']} "
                      f"updP95={out['updateMs']['p95']} renP95={out['renderMs']['p95']} long33={out['frameMs']['over33']} "
                      f"heapMax={out['heap']['maxMB']} runs={out['archive']['before']}->{out['archive']['after']} err={out['updateErr']}", flush=True)
            res["fiveRuns"] = {
                "cycles": cycles,
                "totalGameSec": CYCLES * CYCLE_SEC,
                "totalFrames": sum(c["frames"] for c in cycles),
                "archiveRuns": [cycles[0]["archive"]["before"], cycles[-1]["archive"]["after"]],
                "pageErrors": errs2[:10],
            }
            ctx.close()
            ctx2.close()
            browser.close()
    finally:
        try:
            srv.shutdown(); srv.server_close()
        except Exception:
            pass
    (OUT / "perf.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote", OUT / "perf.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
