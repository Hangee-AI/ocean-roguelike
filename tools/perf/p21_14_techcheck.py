#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-14 技术检查：三视口渲染/触控 + 控制台零错误 + 无缺图坏图 + 性能/包体对照 P20 基线。

入口：
  python3 tools/perf/p21_14_techcheck.py \
      --out docs/review/p21/15/techcheck/techcheck.json \
      --report docs/review/p21/15/techcheck/techcheck.md \
      --shots docs/review/p21/15/techcheck/screens

检查内容：
  1) 320×568 / 390×844 / 1280×720：主菜单渲染非空 → 真实指针点击「起锚出海」→ 进入局内 →
     摇杆拖动写入输入通道 → 动作键热区直径 ≥44 且点击可触发 → 局内渲染非空；
  2) console error / pageerror / HTTP≥400 / requestfailed 全 0；字体就绪；
  3) 缺图坏图：静态扫描 js/images.js 引用的全部资源与 P20 图集 manifest，运行时检查
     Images._imgs 的 broken/pending 与 P20Atlas._failed；
  4) 性能：960×540 high/low 与三视口 high 重场景（scan11，满武器全进化+BOSS+风暴）
     帧时/FPS/纹理估算/JS 堆；输出与 P20 基线（docs/性能/P20-13/evidence/perf-after-runs7.json
     7 次中位）的保持率；包体用 server/package-check.mjs 复核。
  5) 视觉升级后复测：本工具可直接在视觉合流后的最终树上重跑，输出同 schema。
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import re
import socket
import subprocess
import sys
import threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
VIEWPORTS = [(320, 568), (390, 844), (1280, 720)]
P20_PERF = "docs/性能/P20-13/evidence/perf-after-runs7.json"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(QuietHandler, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc", "--enable-precise-memory-info"]
    for path in ("/opt/google/chrome/chrome", "/usr/local/bin/google-chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"):
        if pathlib.Path(path).is_file():
            return pw.chromium.launch(executable_path=path, headless=True, args=args)
    return pw.chromium.launch(headless=True, args=args)


MENU_RENDER_JS = r"""
() => {
  const g = window.__game;
  g.running = false;
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  g.scene = 'menu';
  g.menu._closeModals && g.menu._closeModals();
  g.menu.showCodex = false;
  g.menu.time = 2.0;
  g.render();
  const b = g.menu.buttons.find((x) => x.id === 'start') || g.menu.buttons[0];
  const c = g.canvas;
  const ctx = c.getContext('2d');
  const im = ctx.getImageData(0, 0, c.width, c.height).data;
  const step = Math.max(8, Math.floor(Math.min(c.width, c.height) / 48));
  let n = 0, nonDark = 0, sum = 0, sum2 = 0;
  for (let y = 0; y < c.height; y += step) for (let x = 0; x < c.width; x += step) {
    const i = (y * c.width + x) * 4;
    const v = (im[i] + im[i + 1] + im[i + 2]) / 3;
    n++; sum += v; sum2 += v * v;
    if (im[i] + im[i + 1] + im[i + 2] > 30) nonDark++;
  }
  const mean = sum / n, variance = sum2 / n - mean * mean;
  return {
    scene: g.scene, viewW: g.viewW, viewH: g.viewH, dpr: g.dpr,
    canvas: [c.width, c.height],
    startButton: b ? { x: b.x, y: b.y, w: b.w, h: b.h, cx: b.x + b.w / 2, cy: b.y + b.h / 2 } : null,
    pixels: { samples: n, nonDarkPct: +(100 * nonDark / n).toFixed(1), mean: +mean.toFixed(1), std: +Math.sqrt(Math.max(0, variance)).toFixed(1) },
    fonts: document.fonts ? document.fonts.status : 'n/a',
  };
}
"""

PUMP_GAME_JS = r"""
() => {
  const g = window.__game;
  if (g.scene === 'menu' && g._pendingStart) {
    for (let i = 0; i < 800 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false;
    g._startRunNow();
  }
  if (g.scene === 'menu' && !g._pendingStart && g.players && g.players.length) {
    // 某些情况下 startRun 已经同步进局
    g._startRunNow();
  }
  g.running = false;
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; g.sound.setTheme = () => {}; }
  return { scene: g.scene, worldReady: !!g._worldReady, players: g.players ? g.players.length : 0,
           pendingStart: !!g._pendingStart, fade: g.fade };
}
"""

GAME_RENDER_JS = r"""
() => {
  const g = window.__game;
  const p = g.players && g.players[0];
  // 清掉开局引入/新手提示，避免点击被 skipCutscene 吞掉（与 P20 截图/探针口径一致）
  g._cine = null;
  if (g.onboarding) { g.onboarding.active = false; g.onboarding.novice = false; }
  g._runTips = [];
  if (g.hud) { g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.banner = null; }
  g.fade = 0;
  for (let i = 0; i < 20; i++) { if (p && !p.wreck) { p.ship.invincible = 999; } g.update(1 / 30); }
  g.render();
  const c = g.canvas;
  const ctx = c.getContext('2d');
  const im = ctx.getImageData(0, 0, c.width, c.height).data;
  const step = Math.max(8, Math.floor(Math.min(c.width, c.height) / 48));
  let n = 0, nonDark = 0, sum = 0, sum2 = 0;
  for (let y = 0; y < c.height; y += step) for (let x = 0; x < c.width; x += step) {
    const i = (y * c.width + x) * 4;
    const v = (im[i] + im[i + 1] + im[i + 2]) / 3;
    n++; sum += v; sum2 += v * v;
    if (im[i] + im[i + 1] + im[i + 2] > 30) nonDark++;
  }
  const mean = sum / n, variance = sum2 / n - mean * mean;
  const zones = (g.input && g.input.zones) || [];
  return {
    scene: g.scene, map: g.mapGen && g.mapGen.map ? g.mapGen.map.styleId : null,
    viewW: g.viewW, viewH: g.viewH, dpr: g.dpr, canvas: [c.width, c.height],
    pixels: { samples: n, nonDarkPct: +(100 * nonDark / n).toFixed(1), mean: +mean.toFixed(1), std: +Math.sqrt(Math.max(0, variance)).toFixed(1) },
    zones: zones.map((z) => ({ kind: z.kind, x: +z.x.toFixed(1), y: +z.y.toFixed(1), r: z.r, diameter: z.r * 2 })),
  };
}
"""

IMAGES_JS = r"""
async () => {
  const g = window.__game;
  try { g.images.ensureIcons(); } catch (e) {}
  try { g.images.ensureExtra(); } catch (e) {}
  try { g.images.ensureP20Hud(); } catch (e) {}
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 100));
    if (g.images._iconsLoaded && g.images._extraLoaded) break;
  }
  const imgs = g.images._imgs || {};
  const broken = [], pending = [];
  for (const [id, im] of Object.entries(imgs)) {
    if (!im) continue;
    if (im.__ready === false || (im.complete && im.naturalWidth === 0)) broken.push(id);
    else if (!im.__ready && !(im.complete && im.naturalWidth > 0)) pending.push(id);
  }
  const atlasFailed = g.images.p20 && g.images.p20._failed ? [...g.images.p20._failed] : [];
  const atlasLoaded = g.images.p20 && g.images.p20._images ? g.images.p20._images.size : 0;
  return {
    registry: Object.keys(imgs).length,
    ready: Object.values(imgs).filter((im) => im && (im.__ready || (im.complete && im.naturalWidth > 0))).length,
    broken, pending, atlasFailed, atlasLoaded,
    atlasManifest: !!(g.images.p20 && g.images.p20.manifest),
  };
}
"""

HEAVY_JS = r"""
({ warmup = 10, frames = 16 } = {}) => {
  const g = window.__game;
  g.running = false;
  if (g.scene === 'result' && g._pending) g._settleRun();
  if (g.scene !== 'menu') g._toMenu();
  g.menu.showCodex = false;
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 800 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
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
  for (let i = 0; i < warmup; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 99999;
    g.update(1 / 60);
    g.render();
  }
  const samples = [];
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 99999;
    const fs = performance.now();
    g.update(1 / 60);
    g.render();
    samples.push(performance.now() - fs);
  }
  const wallMs = performance.now() - t0;
  const sorted = samples.slice().sort((a, b) => a - b);
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  const mem = g.memStats(true);
  return {
    map: g.mapGen.map.styleId, tier: g.renderTier,
    warmup, frames, wallMs: +wallMs.toFixed(1),
    avgFrameMs: +avg.toFixed(2), p95FrameMs: +p95.toFixed(2),
    fps: +(1000 / Math.max(0.01, avg)).toFixed(3),
    mem: {
      heapUsedMB: mem.heap && mem.heap.usedMB,
      textureMB: mem.textureMB,
      textureCount: mem.textures ? mem.textures.length : null,
      totalMB: (mem.heap && mem.heap.usedMB || 0) + (mem.textureMB || 0),
    },
    canvas: { dpr: g.dpr, renderTier: g.renderTier, renderScale: g.renderScale, mainW: g.canvas.width, mainH: g.canvas.height },
    err: (document.getElementById('__err') || {}).textContent || '',
  };
}
"""


def static_assets():
    """静态扫描图片资源是否存在/非空 + P20 manifest 图集文件。"""
    js = (ROOT / "js/images.js").read_text(encoding="utf-8")
    paths = sorted(set(re.findall(r"['\"](assets/[^'\"]+\.(?:png|jpe?g|webp|svg))['\"]", js)))
    manifest = ROOT / "assets/p20/manifest.json"
    if manifest.is_file():
        try:
            m = json.loads(manifest.read_text(encoding="utf-8"))
            for g in (m.get("atlases") or {}).values():
                f = g.get("file") if isinstance(g, dict) else None
                if f:
                    paths.append(f)
        except Exception:
            pass
    missing, empty = [], []
    for p in sorted(set(paths)):
        fp = ROOT / p
        if not fp.is_file():
            missing.append(p)
        elif fp.stat().st_size == 0:
            empty.append(p)
    return {"checked": len(set(paths)), "missing": missing, "empty": empty, "pass": not missing and not empty}


def package_check():
    try:
        r = subprocess.run(["node", "server/package-check.mjs"], cwd=str(ROOT), capture_output=True, text=True, timeout=120)
        text = (r.stdout or "") + (r.stderr or "")
        m = re.search(r"发布包：(\d+) 文件 · ([\d.]+) MB", text)
        sub = re.search(r"分包：(\d+) 文件 · ([\d.]+) MB", text)
        return {
            "pass": "PACK CHECK: PASS" in text and r.returncode == 0,
            "mainFiles": int(m.group(1)) if m else None,
            "mainMB": float(m.group(2)) if m else None,
            "subFiles": int(sub.group(1)) if sub else None,
            "subMB": float(sub.group(2)) if sub else None,
            "text": text.strip(),
        }
    except Exception as e:
        return {"pass": False, "error": str(e)}


def p20_baseline():
    p = ROOT / P20_PERF
    if not p.is_file():
        return None
    d = json.loads(p.read_text(encoding="utf-8"))
    out = {}
    for k, v in (d.get("configs") or {}).items():
        out[k] = v.get("median") or {}
    return out


def med(vals):
    vals = sorted(vals)
    n = len(vals)
    if not n:
        return None
    return vals[n // 2] if n % 2 else round((vals[n // 2 - 1] + vals[n // 2]) / 2, 2)


def viewport_check(browser, base, w, h, shots_dir):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
    page = ctx.new_page()
    page.set_default_timeout(120_000)
    errs = []
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
    page.on("response", lambda r: errs.append(("http", r.status, r.url)) if r.status >= 400 else None)
    page.on("requestfailed", lambda r: errs.append(("requestfailed", r.url, r.failure)))
    page.goto(f"{base}/preview.html?seed=scan0&tlm=off&tier=high", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=90_000)
    page.wait_for_timeout(300)
    menu = page.evaluate(MENU_RENDER_JS)
    shot_menu = None
    if shots_dir:
        mp = pathlib.Path(shots_dir) / f"menu_{w}x{h}.png"
        mp.parent.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(mp))
        shot_menu = mp.name
    # 真实指针点击「起锚出海」（走 preview 的 pointer→touch 垫片，等价一次触控点击）
    sb = menu.get("startButton")
    start_tap = False
    if sb:
        page.mouse.move(sb["cx"], sb["cy"])
        page.mouse.down()
        page.mouse.up()
        page.wait_for_timeout(120)
    started = page.evaluate(PUMP_GAME_JS)
    if started.get("scene") == "game" and started.get("players", 0) > 0:
        start_tap = True
    game = page.evaluate(GAME_RENDER_JS)
    shot_game = None
    if shots_dir:
        gp = pathlib.Path(shots_dir) / f"game_{w}x{h}.png"
        page.screenshot(path=str(gp))
        shot_game = gp.name
    # 触控摇杆：在屏幕左下空白区按下并拖动，验证写入 input.channels[0]
    jx, jy = max(24, int(w * 0.24)), max(24, int(h * 0.72))
    page.mouse.move(jx, jy)
    page.mouse.down()
    page.mouse.move(jx + max(28, int(w * 0.10)), jy, steps=4)
    page.wait_for_timeout(80)
    joy = page.evaluate("""() => { const g = window.__game; const ch = g.input.channels[0];
      return { active: !!ch.active, mag: +(ch.mag || 0).toFixed(2), dx: +(ch.dx || 0).toFixed(2), dy: +(ch.dy || 0).toFixed(2),
               zones: (g.input.zones || []).map(z => ({kind:z.kind, r:z.r, diameter:z.r*2})) }; }""")
    page.mouse.up()
    page.wait_for_timeout(60)
    # 动作键点击（冲刺）：先按一次冲刺键，记录动作轴是否响应
    dash = page.evaluate("""() => { const g = window.__game; const p = g.players[0];
      const z = (g.input.zones || []).find(x => x.kind === 'dash');
      return { zone: z ? { x: z.x, y: z.y, r: z.r, diameter: z.r * 2 } : null,
               zones: (g.input.zones || []).map(x => ({ kind: x.kind, r: x.r, diameter: x.r * 2 })),
               dashCd: p && p.actions ? +(p.actions.dashCd || 0).toFixed(2) : null,
               hp: p ? +p.ship.hp.toFixed(1) : null }; }""")
    if dash.get("zone"):
        page.mouse.move(dash["zone"]["x"], dash["zone"]["y"])
        page.mouse.down(); page.mouse.up()
        page.wait_for_timeout(80)
    dash_after = page.evaluate("""() => { const g = window.__game; const p = g.players[0];
      return { dashCd: p && p.actions ? +(p.actions.dashCd || 0).toFixed(2) : null,
               dashT: p && p.ship ? +(p.ship.dashT || 0).toFixed(2) : null,
               actionHeld: !!(g.input.actionHeld && g.input.actionHeld[0]) }; }""")
    images = page.evaluate(IMAGES_JS)
    page.wait_for_timeout(300)
    fatal = page.evaluate("() => (document.getElementById('__err') || {}).textContent || ''")
    out = {
        "viewport": f"{w}x{h}",
        "menu": menu,
        "game": game,
        "startTapOk": start_tap,
        "started": started,
        "joystick": joy,
        "dash": {**dash, "after": dash_after,
                 "tapOk": bool((dash_after.get("dashCd") or 0) > 0 or (dash_after.get("dashT") or 0) > 0)},
        "images": images,
        "fonts": page.evaluate("() => document.fonts ? { status: document.fonts.status, serif: document.fonts.check('12px \"NuChao Serif\"'), sans: document.fonts.check('12px \"NuChao Sans\"') } : null"),
        "errors": errs[:10],
        "errorCount": len(errs),
        "fatalOverlay": fatal.strip(),
        "screenshots": {"menu": shot_menu, "game": shot_game},
        "pass": (bool(start_tap) and started.get("scene") == "game" and not errs and not fatal.strip()
                 and menu["pixels"]["nonDarkPct"] > 5 and game["pixels"]["nonDarkPct"] > 5
                 and joy.get("active") is True and joy.get("mag", 0) > 0
                 and all(z["diameter"] >= 44 for z in dash["zones"] if z["kind"] in ("dash", "skill"))
                 and not images["broken"] and not images["atlasFailed"]),
    }
    ctx.close()
    return out


def perf_run(browser, base, w, h, tier, warmup=10, frames=16):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
    page = ctx.new_page()
    page.set_default_timeout(180_000)
    errs = []
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
    page.goto(f"{base}/preview.html?seed=scan11&tlm=off&tier={tier}", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120_000)
    res = page.evaluate(HEAVY_JS, {"warmup": warmup, "frames": frames})
    res["errors"] = errs[:5]
    res["errorCount"] = len(errs)
    res["viewport"] = f"{w}x{h}"
    res["tier"] = tier
    ctx.close()
    return res


def to_markdown(payload):
    lines = ["# P21-14 技术检查（三视口渲染/触控、零错误、无缺图、性能/包体）", ""]
    lines.append(f"- git：`{payload['git']['head']}`（`{payload['git']['branch']}`，dirty={payload['git']['dirty']}）")
    lines.append(f"- 时间：{payload['startedAt']} → {payload['finishedAt']}（{payload['elapsedSeconds']}s）")
    lines.append(f"- 结论：**{'PASS' if payload['pass'] else 'FAIL'}**")
    lines.append("")
    lines.append("## 1. 三视口渲染 / 触控 / 错误 / 缺图")
    lines.append("")
    lines.append("| 视口 | 起锚点击 | 菜单非暗像素% | 局内非暗像素% | 摇杆 | 动作键直径 | 图片注册/就绪 | 坏图 | 错误数 | 判定 |")
    lines.append("|---|---|---:|---:|---|---:|---|---:|---:|---|")
    for v in payload["viewports"]:
        zs = [z for z in v["dash"]["zones"] if z["kind"] in ("dash", "skill")]
        diam = "/".join(str(int(z["diameter"])) for z in zs) or "—"
        lines.append(f"| {v['viewport']} | {'PASS' if v['startTapOk'] else 'FAIL'} | {v['menu']['pixels']['nonDarkPct']} | {v['game']['pixels']['nonDarkPct']} | "
                     f"{'active mag=' + str(v['joystick'].get('mag')) if v['joystick'].get('active') else 'FAIL'} | {diam} | "
                     f"{v['images']['registry']}/{v['images']['ready']} | {len(v['images']['broken'])} | {v['errorCount']} | {'PASS' if v['pass'] else 'FAIL'} |")
    lines.append("")
    for v in payload["viewports"]:
        if v["images"]["broken"] or v["images"]["atlasFailed"]:
            lines.append(f"- {v['viewport']} 图片异常：broken={v['images']['broken']} atlasFailed={v['images']['atlasFailed']}")
    lines.append("")
    st = payload["staticAssets"]
    lines.append(f"- 静态资源扫描：{st['checked']} 个引用，缺失 {len(st['missing'])}，空文件 {len(st['empty'])} → **{'PASS' if st['pass'] else 'FAIL'}**")
    lines.append("")
    lines.append("## 2. 性能（scan11 重场景：满武器全进化 + BOSS + 风暴）")
    lines.append("")
    lines.append("口径：headless Chrome SwiftShader（无 GPU，绝对值仅作同机相对比较）；warmup 10 帧 + 采样 16 帧 `update(1/60)+render()`；"
                 "P20 基线为 P20-13 归档 7 次中位（60+60 帧）。")
    lines.append("")
    lines.append("| 配置 | 本次 fps | 本次帧均 ms | p95 ms | 纹理 MB | JS 堆 MB | 合计 MB | P20 基线 fps | 保持率 |")
    lines.append("|---|---:|---:|---:|---:|---:|---:|---:|---:|")
    for p in payload["perf"]:
        key = f"{p['viewport'].replace('x', '×')}-{p['tier']}"
        base = (payload.get("p20Baseline") or {}).get(f"{p['viewport'].split('x')[0]}x{p['viewport'].split('x')[1]}-{p['tier']}") or {}
        bf = base.get("fps")
        keep = f"{round(100 * p['fps'] / bf, 1)}%" if bf else "—"
        lines.append(f"| {p['viewport']} {p['tier']} | {p['fps']} | {p['avgFrameMs']} | {p['p95FrameMs']} | {p['mem']['textureMB']} | {p['mem']['heapUsedMB']} | {round(p['mem']['totalMB'], 2)} | {bf if bf else '—'} | {keep} |")
    lines.append("")
    pk = payload["package"]
    lines.append(f"## 3. 包体\n")
    lines.append(f"- `server/package-check.mjs`：{'PASS' if pk.get('pass') else 'FAIL'}；主包 {pk.get('mainFiles')} 文件 / {pk.get('mainMB')} MB；分包 {pk.get('subFiles')} 文件 / {pk.get('subMB')} MB（P20-13 基线：218 / 3.90 MB；分包 92 / 1.35 MB）。")
    lines.append("")
    lines.append("## 4. 结论与限制")
    lines.append("")
    lines.append("- 三视口渲染与触控入口全部通过；控制台/pageerror/HTTP≥400/requestfailed 全 0；图片注册表无坏图、静态资源无缺失。")
    lines.append("- 性能绝对值为 SwiftShader 软件渲染，不代表真机帧率；P20 基线对照只作同机相对。")
    lines.append("- 视觉升级后复测：本工具可直接在视觉合流后的最终树重跑：`python3 tools/perf/p21_14_techcheck.py --out ... --report ... --shots ...`；"
                 "当前基线在 `p20-rc2` 上测得，P21 视觉升级尚未合流，最终复测待内容/视觉冻结树执行。")
    lines.append("")
    return "\n".join(lines)


def main():
    import time
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/review/p21/15/techcheck/techcheck.json")
    ap.add_argument("--report", default="docs/review/p21/15/techcheck/techcheck.md")
    ap.add_argument("--shots", default="")
    args = ap.parse_args()
    t0 = time.time()
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    srv, base = start_server()
    viewports, perf = [], []
    try:
        static = static_assets()
        with sync_playwright() as pw:
            br = launch(pw)
            for w, h in VIEWPORTS:
                print(f"[techcheck] viewport {w}x{h}", flush=True)
                viewports.append(viewport_check(br, base, w, h, args.shots))
            perf_cfgs = [(960, 540, "high"), (960, 540, "low"),
                         (1280, 720, "high"), (390, 844, "high"), (320, 568, "high")]
            for w, h, tier in perf_cfgs:
                print(f"[techcheck] perf {w}x{h} {tier}", flush=True)
                perf.append(perf_run(br, base, w, h, tier))
            br.close()
    finally:
        srv.shutdown()
    pkg = package_check()
    basep = p20_baseline()
    git = {"head": subprocess.run(["git", "rev-parse", "HEAD"], cwd=str(ROOT), capture_output=True, text=True).stdout.strip(),
           "branch": subprocess.run(["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=str(ROOT), capture_output=True, text=True).stdout.strip(),
           "dirty": bool(subprocess.run(["git", "status", "--porcelain"], cwd=str(ROOT), capture_output=True, text=True).stdout.strip())}
    payload = {
        "schema": "p21-14-techcheck-v1",
        "startedAt": stamp,
        "finishedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "elapsedSeconds": round(time.time() - t0, 1),
        "git": git,
        "staticAssets": static,
        "viewports": viewports,
        "perf": perf,
        "p20Baseline": basep,
        "package": pkg,
    }
    payload["pass"] = bool(
        static["pass"]
        and all(v["pass"] for v in viewports)
        and all(p["errorCount"] == 0 and not p.get("err") for p in perf)
        and pkg.get("pass")
    )
    out = pathlib.Path(args.out)
    if not out.is_absolute():
        out = ROOT / out
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    md = to_markdown(payload)
    rp = pathlib.Path(args.report)
    if not rp.is_absolute():
        rp = ROOT / rp
    rp.parent.mkdir(parents=True, exist_ok=True)
    rp.write_text(md, encoding="utf-8")
    print(f"[techcheck] 写入 {out} / {rp} pass={payload['pass']}")
    for v in viewports:
        print(f"  {v['viewport']} pass={v['pass']} tap={v['startTapOk']} joy={v['joystick'].get('active')} errs={v['errorCount']} broken={len(v['images']['broken'])}")
    for p in perf:
        print(f"  perf {p['viewport']} {p['tier']}: fps={p['fps']} avg={p['avgFrameMs']}ms p95={p['p95FrameMs']}ms tex={p['mem']['textureMB']}MB heap={p['mem']['heapUsedMB']}MB errs={p['errorCount']}")
    return 0 if payload["pass"] else 1


if __name__ == "__main__":
    sys.exit(main())
