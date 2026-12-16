#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""B2-22 首屏加载 / 首局 60 秒帧时间探针（开发工具，只读，不进小游戏包）。

口径：
  1. t_menu      = navigationStart → 主菜单首个可交互帧（menu.buttons 已布局 + 至少渲染过一帧）
  2. t_launch    = t_menu → 真实指针点击「起锚出海」后进入海图（scene==='world'）
  3. t_run_ready = t_launch → 点击区域引子卡「启航」后进入局内且 _worldReady
     （启航动画 0.95s + 海图重烘都算在内；不调用 _pumpBake 快进）
  4. t_operable  = t_run_ready → 一次真实指针拖动让 input.active/dx 生效
  5. 60 秒帧时间  = [t_operable, t_operable+60s] 内每个 rAF 间隔

真实输入：全部用 Playwright 的真实指针事件（mouse/touchscreen），按钮坐标取自运行时的
menu.buttons / world.storyBtn / world.launchRect，不注入假事件、不改游戏状态。

用法（仓库根目录）：
  python docs/handoff/B2/W3-B2-22/artifacts/b22_boot_fps.py \
    --seconds 60 --cpu-throttle 1 --out docs/handoff/B2/W3-B2-22/artifacts/boot-desktop.json \
    --screenshots docs/handoff/B2/W3-B2-22/screenshots
"""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import platform
import shutil
import socketserver
import statistics
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright


def _is_binary(path: str) -> bool:
    """Playwright 的 executable_path 必须指向真正的浏览器可执行文件，不能是启动器 shim。"""
    try:
        with open(path, "rb") as fh:
            magic = fh.read(4)
        return magic in (b"\x7fELF", b"MZ") or magic[:2] == b"\xcf\xfa" or magic[:4] == b"\xca\xfe\xba\xbe"
    except OSError:
        return False


def resolve_exe(explicit: str) -> str | None:
    """显式路径 > 常见安装路径 > PATH 里的 google-chrome/chromium > Playwright 自带 Chromium。"""
    candidates = [explicit, "/opt/google/chrome/chrome", "/usr/bin/google-chrome",
                  "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"]
    candidates += [shutil.which(n) for n in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser")]
    for path in candidates:
        if path and Path(path).exists() and _is_binary(path):
            return path
    return None

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]  # docs/handoff/B2/W3-B2-22/artifacts → 仓库根

COLLECTOR = r"""
(() => {
  const P = window.__b22 = {
    marks: {}, frames: [], longtasks: [], errors: [],
    t0: performance.now(), running: true,
  };
  const mark = (name, t) => { if (P.marks[name] === undefined) P.marks[name] = +(t).toFixed(1); };
  mark('scriptStart', P.t0);
  try {
    const nav = performance.getEntriesByType('navigation')[0];
    if (nav) mark('responseStart', nav.responseStart);
  } catch (e) { /* ignore */ }
  document.addEventListener('DOMContentLoaded', () => mark('dcl', performance.now()));
  window.addEventListener('load', () => mark('load', performance.now()));

  let last = 0;
  function frame(ts) {
    if (last) P.frames.push(+((ts - last)).toFixed(2));
    else mark('firstFrame', ts);
    last = ts;
    const g = window.__game;
    if (g) {
      if (!P.marks.gameObject) mark('gameObject', performance.now());
      if (g.menu && g.menu.buttons && g.menu.buttons.length && P.marks.menuFrame === undefined) {
        mark('menuFrame', ts);
      }
      if (g.scene === 'world') mark('worldScene', ts);
      if (g._worldReady) mark('worldReady', ts);
      if (g.scene === 'game') mark('gameScene', ts);
    }
    if (P.frames.length > 120000) P.frames.shift();
    if (P.running) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) P.longtasks.push({ start: +e.startTime.toFixed(1), duration: +e.duration.toFixed(1) });
    }).observe({ entryTypes: ['longtask'] });
  } catch (e) { /* 不支持 longtask 的容器保留空数组 */ }
  window.addEventListener('pageerror', (e) => P.errors.push(String(e.message || e)));
})();
"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):  # 静默，避免污染探针输出
        pass


def start_server() -> tuple[socketserver.ThreadingTCPServer, str]:
    handler = functools.partial(Handler, directory=str(ROOT))
    server = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/preview.html"


def pct(sorted_vals: list[float], p: float) -> float:
    if not sorted_vals:
        return 0.0
    return sorted_vals[min(len(sorted_vals) - 1, int(len(sorted_vals) * p))]


def rect_center(page, expr: str):
    return page.evaluate(
        """(expr) => {
          const g = window.__game;
          const sa = (g.safe || {top:0,left:0});
          const r = eval(expr);
          if (!r) return null;
          return { x: sa.left + r.x + r.w / 2, y: sa.top + r.y + r.h / 2, w: r.w, h: r.h };
        }""",
        expr,
    )


def main() -> int:
    ap = argparse.ArgumentParser(description="B2-22 首屏与 60 秒帧时间探针")
    ap.add_argument("--seconds", type=float, default=60)
    ap.add_argument("--cpu-throttle", type=float, default=1.0)
    ap.add_argument("--viewport", default="960x540")
    ap.add_argument("--seed", default="scan0")
    ap.add_argument("--autoclose", action="store_true", help="自动跳过升级三选一，保持世界不停")
    ap.add_argument("--tier", default="", help="强制画质档 low/mid/high（空=按视口自动）")
    ap.add_argument("--executable", default="", help="留空则自动查找 Google Chrome / Chromium")
    ap.add_argument("--out", required=True)
    ap.add_argument("--screenshots", default="")
    args = ap.parse_args()

    width, height = (int(v) for v in args.viewport.lower().split("x", 1))
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    shots = Path(args.screenshots) if args.screenshots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)

    server, base = start_server()
    url = f"{base}?seed={args.seed}&tlm=off" + ("&autoclose=1" if args.autoclose else "") + (f"&tier={args.tier}" if args.tier else "")
    console_errors: list[str] = []
    result: dict = {"schema": "b22-boot-fps-v1", "url": url, "viewport": args.viewport,
                    "cpuThrottle": args.cpu_throttle, "seconds": args.seconds,
                    "autoclose": args.autoclose, "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z")}

    with sync_playwright() as pw:
        exe = resolve_exe(args.executable)
        launch_kwargs = {"headless": True, "args": ["--no-sandbox", "--enable-unsafe-swiftshader"]}
        if exe:
            launch_kwargs["executable_path"] = exe
        browser = pw.chromium.launch(**launch_kwargs)
        ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1,
                                  has_touch=True)
        page = ctx.new_page()
        if args.cpu_throttle and args.cpu_throttle != 1:
            cdp = ctx.new_cdp_session(page)
            cdp.send("Emulation.setCPUThrottlingRate", {"rate": args.cpu_throttle})
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.add_init_script(COLLECTOR)

        t_wall0 = time.perf_counter()
        page.goto(url, wait_until="load")
        page.wait_for_function("window.__b22 && window.__b22.marks.menuFrame", timeout=120_000)
        if shots:
            page.screenshot(path=str(shots / f"10-menu-{args.viewport}.png"))

        marks = page.evaluate("window.__b22.marks")
        result["marks"] = dict(marks)

        # 真实指针点击「起锚出海」
        start_btn = rect_center(page, "__game.menu.buttons.find(b => b.id === 'start')")
        result["startButton"] = start_btn
        t_click0 = time.perf_counter()
        page.mouse.click(start_btn["x"], start_btn["y"])
        page.wait_for_function("__game.scene === 'world'", timeout=60_000)
        result["marks"] = page.evaluate("window.__b22.marks")
        result["clickToWorldMs"] = round((time.perf_counter() - t_click0) * 1000, 1)
        if shots:
            page.screenshot(path=str(shots / f"20-world-{args.viewport}.png"))

        # 海图：先关掉自动弹出的区域引子卡（info 模式只有「继续」），再点右下「启航」条
        path = []
        try:
            page.wait_for_function("!!(__game.world && __game.world.storyBtn)", timeout=4_000)
            card_btn = rect_center(page, "__game.world.storyBtn")
            page.mouse.click(card_btn["x"], card_btn["y"])
            path.append("closeIntroCard")
            page.wait_for_timeout(400)
        except Exception:
            path.append("noIntroCard")
        launch = None
        try:
            page.wait_for_function("!!(__game.world && __game.world.launchRect)", timeout=10_000)
            launch = rect_center(page, "__game.world.launchRect")
            path.append("launchBar")
        except Exception as exc:  # 记录而不用程序化入口冒充真实点击
            path.append(f"BLOCKED:{exc}")
        result["launchPath"] = "+".join(path)
        if not launch:
            print("BLOCKED: 海图启航入口不可自动点击", file=sys.stderr)
            browser.close()
            return 2

        result["launchButton"] = launch
        t_launch0 = time.perf_counter()
        page.mouse.click(launch["x"], launch["y"])
        page.wait_for_function("__game.scene === 'game' && __game._worldReady", timeout=180_000)
        result["marks"] = page.evaluate("window.__b22.marks")
        result["launchToRunMs"] = round((time.perf_counter() - t_launch0) * 1000, 1)
        if shots:
            page.screenshot(path=str(shots / f"30-first-run-{args.viewport}.png"))

        # 可操作性（真实指针）：
        #   a) 点右下「冲刺」热区（input.zones，按下即触发，不依赖 pointer identifier 匹配）
        #   b) 再试一次拖动摇杆；main 的 preview 垫片按 pointerdown 计数发 identifier、
        #      pointermove 固定回落 1，第 2 次以后的按下与 move 对不上（B2-20 分支已修），
        #      因此拖动结果如实记录，不作为「不可操作」的判据。
        zones = page.evaluate("() => __game.input.zones.map(z => ({kind: z.kind, x: z.x, y: z.y, r: z.r}))")
        result["zones"] = zones
        dash = next((z for z in zones if z["kind"] == "dash"), None)
        dash_cd = 0
        if dash:
            for _ in range(3):
                page.mouse.click(dash["x"], dash["y"])
                try:
                    page.wait_for_function(
                        """() => {
                          if (__game.players[0].actions.dashCd > 0) {
                            if (!window.__b22.operableAt) window.__b22.operableAt = performance.now();
                            return true;
                          }
                          return false;
                        }""", timeout=8_000)
                    break
                except Exception:
                    continue
            dash_cd = page.evaluate("() => __game.players[0].actions.dashCd")
        result["dashCdAfterTap"] = round(float(dash_cd or 0), 3)
        result["operable"] = bool(dash_cd and dash_cd > 0)
        t_operable = page.evaluate("() => __b22.operableAt || performance.now()")

        cx, cy = width / 2, height / 2
        page.mouse.move(cx, cy)
        page.mouse.down()
        page.mouse.move(cx + 90, cy, steps=6)
        try:
            page.wait_for_function("__game.input.active && __game.input.mag > 0.3", timeout=8_000)
            stick_ok = True
        except Exception:
            stick_ok = False
        stick = page.evaluate("() => ({active: __game.input.active, dx: __game.input.dx, dy: __game.input.dy, mag: __game.input.mag})")
        page.mouse.up()
        result["stickAfterDrag"] = stick
        result["stickOk"] = stick_ok
        result["marks"] = page.evaluate("window.__b22.marks")
        marks = result["marks"]
        # 可操作时间以冲刺响应成立的那一帧为准（operableAt 由游戏侧记录）
        result["timing"] = {
            "navToMenuMs": round(marks.get("menuFrame", 0) - marks.get("scriptStart", 0), 1),
            "navToWorldMs": round(marks.get("worldScene", 0) - marks.get("scriptStart", 0), 1),
            "clickToWorldMs": result["clickToWorldMs"],
            "launchToRunMs": result["launchToRunMs"],
            "navToRunMs": round(marks.get("gameScene", 0) - marks.get("scriptStart", 0), 1),
            "navToOperableMs": round(t_operable - marks.get("scriptStart", 0), 1),
            "worldBakeMs": round(marks.get("worldReady", 0) - marks.get("scriptStart", 0), 1),
        }
        result["game"] = page.evaluate("""() => ({
          tier: __game.renderTier, viewW: __game.viewW, viewH: __game.viewH, dpr: __game.dpr,
          seaGL: !!__game.seaGL, scene: __game.scene, seed: __game.seed,
          styleId: __game.mapGen && __game.mapGen.map && __game.mapGen.map.styleId,
          webgl: (() => { try { const c=document.createElement('canvas');
            const gl=c.getContext('webgl2')||c.getContext('webgl');
            if (!gl) return null;
            const dbg=gl.getExtension('WEBGL_debug_renderer_info');
            return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'webgl(no dbg ext)';
          } catch(e){ return String(e); } })(),
        })""")

        # 60 秒帧时间（用游戏自带的 profStart 取分段耗时，另用 rAF 采集完整分布）
        page.evaluate("() => { __game.profStart(); window.__b22.startIdx = window.__b22.frames.length; window.__b22.tA = performance.now(); }")
        page.wait_for_timeout(int(args.seconds * 1000))
        window = page.evaluate("""() => {
          const P = window.__b22;
          return { frames: P.frames.slice(P.startIdx), tA: P.tA, tB: performance.now(),
                   longtasks: P.longtasks.filter(x => x.start >= P.tA), errors: P.errors };
        }""")
        prof = page.evaluate("__game.profStop()")
        mem = page.evaluate("__game.memStats(true)")
        result["prof"] = prof
        result["mem"] = mem
        if shots:
            page.screenshot(path=str(shots / f"40-after-{int(args.seconds)}s-{args.viewport}.png"))

        wall_s = (window["tB"] - window["tA"]) / 1000
        raw = window["frames"]
        frames = sorted(raw)
        n = len(frames)
        # 10 秒桶：看帧时间是否随时间收敛（前段常含首帧/贴图上传尖峰）
        buckets: list[dict] = []
        acc = 0.0
        cur = {"fromSec": 0, "frames": 0, "sumMs": 0.0, "maxMs": 0.0}
        for d in raw:
            acc += d / 1000
            idx = int(acc // 10)
            if idx != cur["fromSec"] // 10:
                buckets.append({**cur, "avgMs": round(cur["sumMs"] / max(1, cur["frames"]), 2)})
                cur = {"fromSec": idx * 10, "frames": 0, "sumMs": 0.0, "maxMs": 0.0}
            cur["frames"] += 1
            cur["sumMs"] += d
            cur["maxMs"] = max(cur["maxMs"], d)
        if cur["frames"]:
            buckets.append({**cur, "avgMs": round(cur["sumMs"] / max(1, cur["frames"]), 2)})
        for b in buckets:
            b["fps"] = round(b["frames"] / 10, 1)
            b["maxMs"] = round(b["maxMs"], 2)
            b["sumMs"] = round(b["sumMs"], 1)
        result["buckets10s"] = buckets
        result["frames60"] = {
            "windowSec": round(wall_s, 2),
            "frames": n,
            "fps": round(n / wall_s, 1) if wall_s else 0,
            "p50ms": round(pct(frames, 0.50), 2),
            "p95ms": round(pct(frames, 0.95), 2),
            "p99ms": round(pct(frames, 0.99), 2),
            "maxMs": round(max(frames), 2) if frames else 0,
            "under16_7": round(sum(1 for f in frames if f <= 16.7) / n * 100, 1) if n else 0,
            "under33": round(sum(1 for f in frames if f <= 33.4) / n * 100, 1) if n else 0,
            "over50": sum(1 for f in frames if f > 50),
            "over100": sum(1 for f in frames if f > 100),
        }
        lt = window["longtasks"]
        result["longtasks60"] = {
            "count": len(lt),
            "totalMs": round(sum(x["duration"] for x in lt), 1),
            "maxMs": round(max([x["duration"] for x in lt], default=0), 1),
        }
        result["errors"] = {"page": window["errors"], "console": console_errors[:10]}
        result["environment"] = {"platform": platform.platform(), "python": sys.version.split()[0],
                                 "executable": exe or "playwright-bundled-chromium"}
        result["wallClockTotalMs"] = round((time.perf_counter() - t_wall0) * 1000, 1)
        browser.close()

    server.shutdown()
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: result.get(k) for k in ("timing", "frames60", "longtasks60", "launchPath")}, ensure_ascii=False))
    print(f"JSON: {out}")
    if result["errors"]["page"]:
        print(f"FAIL: pageerror={result['errors']['page'][:3]}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
