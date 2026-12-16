#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E5 画面质量/性能前后对比探针（浏览器实跑，同机同视口同种子）。

用法：
  python3 tools/perf/p18_e5_probe.py --root . --label after --out docs/handoff/p18-e5/perf-after.json
基线对比：把 --root 指向基线 worktree（main @ 28244a0）跑同一条命令。

测量项：
  - 启动：document start → 主菜单可交互（__game）→ 世界烘焙完成（_worldReady）
  - 最重场景（扫描种子 vortex 图 166s + 风暴 + BOSS + 满武器满进化 + 120 帧真实 update+render）
    · profReport：frame/update/render p50/p95/avg、fps
    · 粒子：vfx.active、fx.items、wakeParticles、floaters、fish、events
    · 内存：memStats（堆 + 离屏画布/纹理像素估算）、canvas/glCanvas/worldCanvas 尺寸
    · 画质档：renderTier/renderScale/dpr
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

CONFIGS = [
    # 三视口：同为高画质，比较视口本身
    {"id": "1280x720-high", "viewport": (1280, 720), "tier": "high", "dpr": 1},
    {"id": "960x540-high", "viewport": (960, 540), "tier": "high", "dpr": 1},
    {"id": "390x844-high", "viewport": (390, 844), "tier": "high", "dpr": 1},
    # 三档降级：同视口 960x540
    {"id": "960x540-mid", "viewport": (960, 540), "tier": "mid", "dpr": 1},
    {"id": "960x540-low", "viewport": (960, 540), "tier": "low", "dpr": 1},
    # 高分屏清晰度：DPR3 手机横屏/竖屏（390x844）
    {"id": "390x844-high-dpr3", "viewport": (390, 844), "tier": "high", "dpr": 3},
]

HEAVY_JS = r"""
() => {
  const g = window.__game;
  const R = window.__R;
  if (!R) throw new Error('helper missing');
  R.start('solo', 'sail', true);
  const p = g.players[0];
  // 满武器 + 全进化：把同屏粒子/特效/子弹推到最重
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
  // 预热 240 帧（8s）：把鱼群/弹道/粒子/风暴/触手拉到稳态
  for (let i = 0; i < 240; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 999;
    g.update(1 / 30);
  }
  // 采样 120 帧真实 update+render（与主循环同一套 _prof 采样口径）
  g.profStart();
  const pp = g._prof;
  const t0 = performance.now();
  for (let i = 0; i < 120; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 999;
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
    bossState: g.boss && g.boss.state,
    storm: !!g.storm,
    prof,
    wallMs: +wallMs.toFixed(1),
    unitFps: +(120 * 1000 / Math.max(1, wallMs)).toFixed(1),
    particles: {
      vfxActive: g.vfx ? g.vfx.active : 0,
      vfxRingLive: g.vfx ? g.vfx._ringLive : 0,
      fxItems: g.fx ? g.fx.items.length : 0,
      wakes: g.wakeParticles ? g.wakeParticles.length : 0,
      floaters: g.hud ? g.hud.floaters.length : 0,
      fish: g.fishSchool ? g.fishSchool.fishes.length : 0,
      bullets: p.cannon && p.cannon.bullets ? p.cannon.bullets.length : 0,
      xpOrbs: g.xpOrbs ? g.xpOrbs.length : 0,
    },
    canvas: {
      dpr: g.dpr, renderTier: g.renderTier, renderScale: g.renderScale,
      viewW: g.viewW, viewH: g.viewH,
      mainW: g.canvas.width, mainH: g.canvas.height,
      glW: g.glCanvas ? g.glCanvas.width : 0,
      worldW: g.worldCanvas ? g.worldCanvas.width : 0,
      seaFallback: !!g._seaFallback,
    },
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
                        return proc, url
            except Exception as e:
                last = e
            time.sleep(0.05)
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except Exception:
            proc.kill()
    raise RuntimeError(f"无法启动静态服务: {last}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--label", default="after")
    ap.add_argument("--out", required=True)
    ap.add_argument("--seed", default="scan11")  # vortex 图（MAP_SEEDS）
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    srv, base = start_server(root)
    out = {"label": args.label, "root": str(root), "seed": args.seed,
           "browser": "chrome-headless", "configs": {}}
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                channel="chrome", headless=True,
                args=["--js-flags=--expose-gc", "--enable-precise-memory-info"],
            )
            for cfg in CONFIGS:
                vw, vh = cfg["viewport"]
                ctx = browser.new_context(
                    viewport={"width": vw, "height": vh},
                    device_scale_factor=cfg["dpr"],
                )
                page = ctx.new_page()
                page.set_default_timeout(180_000)
                errs = []
                page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
                page.on("response", lambda r: errs.append(("http", r.status, r.url)) if r.status >= 400 else None)
                page.add_init_script("window.__t0 = performance.now();")
                url = f"{base}?seed={args.seed}&tlm=off&tier={cfg['tier']}"
                t_wall0 = time.time()
                page.goto(url, wait_until="load")
                page.wait_for_function("window.__game", timeout=60_000)
                menu_ms = page.evaluate("() => +(performance.now() - window.__t0).toFixed(1)")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=120_000)
                world_ms = page.evaluate("() => +(performance.now() - window.__t0).toFixed(1)")
                wall_ready = round((time.time() - t_wall0) * 1000, 1)
                page.evaluate("window.__game.running = false")
                # 注入最小测试助手（与 regress 的 start 等价，避免依赖 baseline 缺失新字段）
                page.evaluate("""() => {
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
                    }
                  };
                }""")
                t0 = time.time()
                res = page.evaluate(HEAVY_JS)
                res["startup"] = {
                    "menuReadyMs": menu_ms,
                    "worldReadyMs": world_ms,
                    "pageReadyWallMs": wall_ready,
                }
                res["measureWallMs"] = round((time.time() - t0) * 1000, 1)
                res["errs"] = errs[:5]
                out["configs"][cfg["id"]] = res
                print(f"[{args.label}] {cfg['id']}: map={res['map']} time={res['directorTime']} "
                      f"boss={res['bossActive']} frame_p95={res['prof']['ms']['frame']['p95']} "
                      f"frame_avg={res['prof']['ms']['frame']['avg']} fps={res['prof']['fps']} "
                      f"fx={res['particles']['vfxActive']} mem={res['mem']['textureMB']}MB "
                      f"startup={res['startup']['worldReadyMs']}ms errs={len(errs)}")
                ctx.close()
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
    outp = pathlib.Path(args.out)
    outp.parent.mkdir(parents=True, exist_ok=True)
    outp.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote", outp)


if __name__ == "__main__":
    main()
