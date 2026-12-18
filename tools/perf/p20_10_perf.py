#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-10 性能探针（同机、同视口、同种子；可对基线 worktree 复跑）。

测量：
  1) 冷启动：新 context（无缓存）→ 主菜单可交互 / 首帧 / 世界烘焙完成（median of --cold-runs）
  2) 战斗 FPS/内存：扫描种子 vortex（scan11）满武器满进化 + 风暴 + BOSS，采样 120 帧 update+render，
     输出 unitFps、frame/update/render p50/p95、heap usedMB、纹理/画布内存估算
  3) 切页耗时：6 屏（menu/levelup/hud/result/shipyard/worldmap）各 30 次 render 的 avg/p95 ms
  4) 低画质降级：BackdropFX low/mid/high 的层数与是否模糊（P20-10 新增契约）

用法：
  python3 tools/perf/p20_10_perf.py --root . --label after --out docs/handoff/P20-10/evidence/perf-after.json
  python3 tools/perf/p20_10_perf.py --root ../baseline-p19 --label baseline --out .../perf-baseline.json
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

HEAVY_JS = r"""
() => {
  const g = window.__game;
  if (!window.__R) {
    window.__R = {
      start() {
        if (g.scene === 'result' && g._pending) g._settleRun();
        if (g.scene !== 'menu') g._toMenu();
        g.menu.showCodex = false;
        const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
        g.menu.selectedMode = mi >= 0 ? mi : 0;
        const si = g.menu.ships.findIndex((s) => s.id === 'sail');
        g.menu.selectedShip = si >= 0 ? si : 0;
        g.startRun();
        if (g._pendingStart) {
          for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
          g._pendingStart = false;
          g._startRunNow();
        }
        if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
      },
    };
  }
  g.running = false;
  window.__R.start();
  const p = g.players[0];
  for (const id of Object.keys(p.weapons)) {
    if (id === 'broadside') { p.weapons[id] = 5; if (p.cannon) p.cannon.setLevel(5); }
    else if (p[id] && p[id].setLevel) { p.weapons[id] = 5; p[id].setLevel(5); }
  }
  for (const k of ['lightning','lantern','dolphin','whirlpool','charge','frost','tentacle','mine','beacon','ballista','whalesong','trawl','depthcharge','whaleoil']) {
    if (p[k]) p[k].evolved = true;
  }
  if (p.cannon && p.cannon.evolve) p.cannon.evolve();
  p.ship.invincible = 99999;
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
  for (let i = 0; i < 240; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 99999;
    g.update(1 / 30);
  }
  g.profStart();
  const pp = g._prof;
  const t0 = performance.now();
  for (let i = 0; i < 120; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 99999;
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
  return {
    map: g.mapGen.map.styleId,
    directorTime: +g.director.time.toFixed(1),
    bossActive: !!(g.boss && g.boss.active),
    storm: !!g.storm,
    prof,
    wallMs: +wallMs.toFixed(1),
    unitFps: +(120 * 1000 / Math.max(1, wallMs)).toFixed(1),
    particles: {
      fish: g.fishSchool ? g.fishSchool.fishes.length : 0,
      wakes: g.wakeParticles ? g.wakeParticles.length : 0,
      orbs: g.xpOrbs ? g.xpOrbs.length : 0,
      fx: g.fx ? g.fx.items.length : 0,
    },
    canvas: {
      dpr: g.dpr, tier: g.renderTier, renderScale: g.renderScale,
      viewW: g.viewW, viewH: g.viewH,
      main: [g.canvas.width, g.canvas.height],
      gl: g.glCanvas ? [g.glCanvas.width, g.glCanvas.height] : null,
      world: g.worldCanvas ? [g.worldCanvas.width, g.worldCanvas.height] : null,
      seaFallback: !!g._seaFallback,
    },
    heapMB: mem && mem.heap ? mem.heap.usedMB : null,
    mem,
    errs: (window.__errs || []).slice(0, 5),
  };
}
"""

PAGE_RENDER_JS = r"""
async (screen) => {
  const g = window.__game;
  const t = (ms) => +ms.toFixed(2);
  if (screen === 'menu') {
    g.running = false; g.scene = 'menu';
    g.menu._closeModals && g.menu._closeModals();
    g.menu.showShipyard = false; g.menu.showCodex = false;
    g.menu.time = 4; g.menu.bg._artAt = 0;
  } else if (screen === 'shipyard') {
    g.running = false; g.scene = 'menu';
    g.menu._closeModals && g.menu._closeModals('showShipyard');
    g.menu.showShipyard = true; g.menu.time = 4; g.menu.bg._artAt = 0;
  } else if (screen === 'worldmap') {
    g.running = false;
    if (g.scene !== 'menu') g._toMenu();
    g.menu._closeModals && g.menu._closeModals();
    g.menu.showShipyard = false;
    if (g.scene !== 'world' && g.enterWorld) g.enterWorld();
    if (g.world && g.world.storyCard) g.world._closeStory(true);
    if (g.world) g.world.time = 0.5;
  } else {
    g.running = false;
    if (g.scene === 'world') g._toMenu();
    g.menu._closeModals && g.menu._closeModals();
    g.menu.showCodex = false;
    const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
    g.menu.selectedMode = mi >= 0 ? mi : 0;
    g.startRun();
    if (g._pendingStart) {
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false; g._startRunNow();
    }
    g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
    if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
    const p = g.players[0];
    for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
    Object.assign(p.weapons, { broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, net: 1, frost: 2, tide: 1, charge: 2, ram: 1 });
    if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
    for (const k of ['lightning','lantern','frost','charge']) if (p[k] && p[k].setLevel) p[k].setLevel(2);
    p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
    g.director.time = 12;
    for (let i = 0; i < 60; i++) g.update(1 / 30);
    g.fade = 0; g.slowmo = 0; g.hitstop = 0; p.ship.invincible = 9999;
    if (g.hud) { g.hud.intro = null; g.hud.hideBanner = true; g.hud._cine = null; }
    if (screen === 'hud') {
      p.items = ['recon']; p.buffs.recon = 6; p.buffs.sonar = 10;
      g.director.time = 12;
    } else if (screen === 'levelup') {
      if (g.levelup && g.levelup.active) g.levelup.close();
      p.level = 12; p.pendingLevels = 1; g._pendingLevels = 1; g.director.time = 50;
      const choices = [
        { kind: 'lightning', id: 'lightning', title: '引雷桅杆', desc: '连锁落雷 · 命中湿身传导', level: 'Lv2 → Lv3', rarity: 'numeric' },
        { kind: 'frost', id: 'frost', title: '寒潮领域', desc: '贴身减速 · 冻结易伤', level: 'Lv2 → Lv3', rarity: 'numeric' },
        { kind: 'evolve', id: 'evolveBroadside', title: '连环炮阵', desc: '舷炮 + 风帆进化 · 每舷五连发', level: '进化', evolve: true, icon: 'evo_broadside', rarity: 'evolve' },
      ];
      g.levelup.open(choices, null, { left: 0, cost: 0, max: 0 }, p.weapons, null, { picks: 1, evolved: {}, kind: 'level' });
      g.levelup.gate = 0; g.levelup.time = 2;
    } else if (screen === 'result') {
      if (g.levelup && g.levelup.active) g.levelup.close();
      p.level = 12; g.director.time = 118; g.director.totalKills = 186;
      if (!g.finished) g._finishRun(true);
      g.running = false;
      if (g.result) { g.result.time = 5; g.result.gradeK = 1; if (g.result.stats) g.result.shownScore = g.result.stats.score; }
    }
  }
  // 预热 3 帧，再测 30 帧 render
  for (let i = 0; i < 3; i++) g.render();
  const samples = [];
  for (let i = 0; i < 30; i++) {
    const t0 = performance.now();
    g.render();
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  return {
    screen, avg: t(avg), p50: t(samples[Math.floor(samples.length * 0.5)]),
    p95: t(samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))]),
    max: t(samples[samples.length - 1]),
  };
}
"""

BACKDROP_JS = r"""
async () => {
  try {
    const mod = await import('/js/postfx.js');
    if (!mod.BackdropFX) return { present: false };
    const mk = () => {
      const c = document.createElement('canvas'); c.width = 320; c.height = 180; return c;
    };
    const out = {};
    for (const tier of ['low', 'mid', 'high']) {
      const fx = new mod.BackdropFX(tier);
      const src = mk();
      const sg = src.getContext('2d');
      sg.fillStyle = '#336699'; sg.fillRect(0, 0, 320, 180);
      sg.fillStyle = '#ffeeaa'; sg.fillRect(40, 30, 80, 40);
      fx.prepare(src, 320, 180, 'probe');
      const dst = mk();
      const ctx = dst.getContext('2d');
      const stats = fx.draw(ctx, 0, 0, 320, 180);
      out[tier] = { ...stats };
    }
    const reduceFxTier = mod.resolveBackdropTier ? mod.resolveBackdropTier('high', { reduceFx: true }) : null;
    return { present: true, out, reduceFxTier };
  } catch (e) {
    return { present: false, error: String(e && e.message || e) };
  }
}
"""

COMMON = r"""
async () => {
  try { await document.fonts.ready; } catch (e) {}
  const g = window.__game;
  if (g && g.running) g.running = false;
  return {
    scene: g.scene, ready: g._worldReady,
    err: (document.getElementById('__err') || {}).textContent || '',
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
        base = f"http://127.0.0.1:{port}"
        for _ in range(120):
            if proc.poll() is not None:
                last = f"server exit {proc.returncode}"
                break
            try:
                with urllib.request.urlopen(f"{base}/preview.html", timeout=0.5) as r:
                    if r.status == 200:
                        return proc, base
            except Exception as e:
                last = e
            time.sleep(0.05)
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except Exception:
            proc.kill()
    raise RuntimeError(f"无法启动静态服务: {last}")


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader",
            "--js-flags=--expose-gc", "--enable-precise-memory-info"]
    try:
        return pw.chromium.launch(channel="chrome", headless=True, args=args)
    except Exception:
        return pw.chromium.launch(headless=True, args=args)


def median(vals):
    a = sorted(vals)
    return a[len(a) // 2] if a else None


def cold_start(browser, base, runs, viewport):
    rows = []
    for _ in range(runs):
        ctx = browser.new_context(viewport=viewport, device_scale_factor=1, has_touch=True)
        page = ctx.new_page()
        page.set_default_timeout(120000)
        page.goto(f"{base}/preview.html?seed=scan0&tlm=off&tier=high", wait_until="load")
        dom_ms = page.evaluate("() => +(performance.timing.domContentLoadedEventEnd - performance.timing.navigationStart).toFixed(1)")
        page.wait_for_function("window.__game && window.__game.menu && window.__game.menu.buttons && window.__game.menu.buttons.length", timeout=60000)
        menu_ms = page.evaluate("() => +performance.now().toFixed(1)")
        first_frame_ms = page.evaluate("() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(+performance.now().toFixed(1)))))")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        world_ms = page.evaluate("() => +performance.now().toFixed(1)")
        page.evaluate(COMMON)
        rows.append({"dom_ms": dom_ms, "menu_ms": menu_ms, "first_frame_ms": first_frame_ms, "world_ms": world_ms})
        ctx.close()
    return {
        "runs": rows,
        "median": {
            "dom_ms": median([r["dom_ms"] for r in rows]),
            "menu_ms": median([r["menu_ms"] for r in rows]),
            "first_frame_ms": median([r["first_frame_ms"] for r in rows]),
            "world_ms": median([r["world_ms"] for r in rows]),
        },
    }


def battle_probe(browser, base, viewport, dpr=1):
    ctx = browser.new_context(viewport=viewport, device_scale_factor=dpr, has_touch=True)
    page = ctx.new_page()
    page.set_default_timeout(180000)
    errs = []
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
    page.goto(f"{base}/preview.html?seed=scan11&tlm=off&tier=high", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.evaluate(COMMON)
    res = page.evaluate(HEAVY_JS)
    res["errs"] = errs[:5]
    ctx.close()
    return res


def page_switch_probe(browser, base, viewport):
    ctx = browser.new_context(viewport=viewport, device_scale_factor=1, has_touch=True)
    page = ctx.new_page()
    page.set_default_timeout(180000)
    page.goto(f"{base}/preview.html?seed=scan0&tlm=off&tier=high", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.evaluate(COMMON)
    out = {}
    for screen in ["menu", "levelup", "hud", "result", "shipyard", "worldmap"]:
        out[screen] = page.evaluate(PAGE_RENDER_JS, screen)
    ctx.close()
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--label", default="after")
    ap.add_argument("--out", required=True)
    ap.add_argument("--cold-runs", type=int, default=3)
    ap.add_argument("--seed", default="scan11")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    proc, base = start_server(root)
    result = {"schema": "p20-10-perf-v1", "label": args.label, "root": str(root), "browser": "chrome-headless"}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            print(f"[{args.label}] cold start ...", flush=True)
            result["cold_start_960x540"] = cold_start(browser, base, args.cold_runs, {"width": 960, "height": 540})
            print(f"[{args.label}] battle viewports ...", flush=True)
            result["battle"] = {}
            for name, vp in [("1280x720", {"width": 1280, "height": 720}),
                             ("960x540", {"width": 960, "height": 540}),
                             ("390x844", {"width": 390, "height": 844})]:
                result["battle"][name] = battle_probe(browser, base, vp)
            print(f"[{args.label}] page switch ...", flush=True)
            result["page_switch_960x540"] = page_switch_probe(browser, base, {"width": 960, "height": 540})
            print(f"[{args.label}] low quality backdrop guard ...", flush=True)
            ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
            page = ctx.new_page()
            page.goto(f"{base}/preview.html?seed=scan0&tlm=off&tier=high", wait_until="load")
            page.wait_for_function("window.__game", timeout=60000)
            result["backdrop_guard"] = page.evaluate(BACKDROP_JS)
            ctx.close()
            browser.close()
    finally:
        try:
            proc.terminate()
            proc.wait(timeout=3)
        except Exception:
            proc.kill()
    out = pathlib.Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    cs = result["cold_start_960x540"]["median"]
    print(f"[{args.label}] cold: dom={cs['dom_ms']}ms menu={cs['menu_ms']}ms first_frame={cs['first_frame_ms']}ms world={cs['world_ms']}ms")
    for name, b in result["battle"].items():
        print(f"[{args.label}] battle {name}: fps={b['unitFps']} frame p50={b['prof']['ms']['frame']['p50']}ms p95={b['prof']['ms']['frame']['p95']}ms heap={b['heapMB']}MB")
    ps = result["page_switch_960x540"]
    print(f"[{args.label}] page switch avg ms: " + " ".join(f"{k}={v['avg']}" for k, v in ps.items()))
    print(f"[{args.label}] backdrop: {result['backdrop_guard']}")
    print("wrote", out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
