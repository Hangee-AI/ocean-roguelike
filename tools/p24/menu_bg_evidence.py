#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24 主菜单轮换背景验收证据（preview.html 真实渲染，无 GPU headless）。

产出（默认 docs/review/p24/menu-bg/）：
  menu_1920x1080.png / menu_1280x720.png / menu_844x390.png
  menu_bg_30s_1280x720.mp4（30 秒连续录屏：轮换 + 视差 + 雾/灯火）
  soak_60s.json（主菜单停留 60 秒：内存/帧耗时/常驻整图数）
  modes.json（低端档只轮换无视差 / prefers-reduced-motion 静态首图 / 切后台暂停）
  evidence.json（轮换间隔、每层位移、控制台错误）

用法：python3 tools/p24/menu_bg_evidence.py
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import shutil
import socket
import subprocess
import sys
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parents[2]
VIEWPORTS = [("1920x1080", 1920, 1080), ("1280x720", 1280, 720), ("844x390", 844, 390)]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server(root: pathlib.Path):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = QuietServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def launch(pw, extra_args=None):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc"]
    if extra_args:
        args += extra_args
    for exe in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"):
        if pathlib.Path(exe).is_file():
            try:
                return pw.chromium.launch(executable_path=exe, headless=True, args=args)
            except Exception:
                pass
    return pw.chromium.launch(headless=True, args=args)


MENU_PREP = r"""
async () => {
  const g = window.__game;
  try { await document.fonts.ready; } catch (e) {}
  try { await Promise.all([document.fonts.load('700 24px "NuChao Serif"'), document.fonts.load('13px "NuChao Sans"')]); } catch (e) {}
  try { g.images.ensureIcons && g.images.ensureIcons(); } catch (e) {}
  try { g.images.ensureExtra && g.images.ensureExtra(); } catch (e) {}
  try { if (g.images.ensureP20) { const atlas = await g.images.ensureP20(); if (atlas) await atlas.preload(); } } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 2500) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    if (!imgs.some((im) => im && !im.__ready)) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  g._toMenu();
  g.menu._closeModals && g.menu._closeModals();
  g.sound.update = () => {};
  g.sound.play = () => {};
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  return true;
}
"""

WAIT_SCENE0 = r"""
async () => {
  const g = window.__game;
  const t0 = performance.now();
  while (performance.now() - t0 < 5000) {
    if (g.menu.bg.debugState.memory.residentScenes >= 1) return true;
    await new Promise((r) => setTimeout(r, 40));
  }
  return !!g.menu.bg.debugState.memory.residentScenes;
}
"""

MENU_ONLY_LOOP = r"""
() => {
  const g = window.__game;
  g.running = false;
  g.scene = 'menu';
  g.menu._closeModals && g.menu._closeModals();
  // 无 GPU headless：主菜单背景全屏不透明，跳过被遮住的海面渲染，只跑真实 Game.render → menu.render 路径。
  g._seaFallback = true; g.seaGL = null; g._fallbackNoted = true;
  g._renderSea2D = () => {};
  if (g.seaLife) g.seaLife.render = () => {};
  g.menu.time = 0; g.menu.bg._lastT = null; g.menu.bg._artAt = -1;
  const t0 = performance.now();
  const rec = window.__menuRec = { active: true, frames: 0, samples: [], startedAt: t0, lastFrame: 0, maxDt: 0, long50: 0, long33: 0 };
  const step = () => {
    if (!rec.active) return;
    const now = performance.now();
    const t = (now - t0) / 1000;
    if (rec.lastFrame) {
      const dt = now - rec.lastFrame;
      if (dt > rec.maxDt) rec.maxDt = dt;
      if (dt > 50) rec.long50++;
      if (dt > 33) rec.long33++;
    }
    rec.lastFrame = now;
    g.menu.time = t;
    g.render();
    rec.frames++;
    if (rec.frames === 1 || now - (rec.lastSample || 0) >= 250) {
      rec.lastSample = now;
      const d = g.menu.bg.debugState;
      rec.samples.push({
        real: +((now - t0) / 1000).toFixed(2), t: +t.toFixed(2),
        sceneIndex: d.scene.to, sceneId: d.scene.id, transitioning: d.scene.transitioning,
        fadeAlpha: d.scene.fadeAlpha, rem: d.scene.rem, clock: d.clock,
        far: d.layers.far, mid: d.layers.mid, near: d.layers.near, light: d.layers.light,
        mem: d.memory, paused: d.paused,
      });
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return true;
}
"""


def open_page(browser, base, viewport, reduced_motion=None, record_dir=None, tier=None):
    opts = {"viewport": viewport, "device_scale_factor": 1, "has_touch": True}
    if reduced_motion:
        opts["reduced_motion"] = reduced_motion
    if record_dir:
        opts["record_video_dir"] = str(record_dir)
        opts["record_video_size"] = viewport
    ctx = browser.new_context(**opts)
    page = ctx.new_page()
    page.set_default_timeout(120000)
    errs = []
    page.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    page.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
    q = f"/preview.html?seed=scan0&tlm=off" + (f"&tier={tier}" if tier else "")
    page.goto(base + q, wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.evaluate(MENU_PREP)
    page.evaluate(WAIT_SCENE0)
    return ctx, page, errs


def capture_views(browser, base, out_dir, result):
    shots = {}
    for name, w, h in VIEWPORTS:
        ctx, page, errs = open_page(browser, base, {"width": w, "height": h})
        page.evaluate("""() => {
          const g = window.__game; g.running = false; g.scene = 'menu';
          g.menu.time = 4; g.menu.bg._lastT = null; g.menu.bg._artAt = 0;
          g.render(); g.render();
        }""")
        time.sleep(0.15)
        path = out_dir / f"menu_{name}.png"
        page.screenshot(path=str(path), full_page=False)
        shots[name] = str(path)
        result["viewport_state"][name] = page.evaluate("""() => {
          const g=window.__game, b=g.menu.bg, d=b.debugState;
          return { vw:g.viewW, vh:g.viewH, portrait:!!g.menu._portrait, tier:d.tier, scene:d.scene, layers:d.layers, mem:d.memory };
        }""")
        result["errors"].extend(errs)
        ctx.close()
    result["screenshots"] = shots


def capture_video(browser, base, out_dir, result):
    vid_dir = out_dir / "_video_src"
    if vid_dir.exists():
        shutil.rmtree(vid_dir)
    vid_dir.mkdir(parents=True, exist_ok=True)
    t_ctx = time.time()
    ctx, page, errs = open_page(browser, base, {"width": 1280, "height": 720}, record_dir=vid_dir)
    page.evaluate(MENU_ONLY_LOOP)
    loop_start = time.time()
    boot_sec = loop_start - t_ctx
    loop_seconds = 21.5
    # 录 21.5 秒菜单动画 + 启动预热 ≈ 30 秒成片：覆盖 t=10 与 t=20 两次轮换
    while time.time() - loop_start < loop_seconds:
        time.sleep(0.25)
    rec = page.evaluate("""() => {
      const r = window.__menuRec; if (!r) return null;
      r.active = false;
      return { frames: r.frames, maxDt: +r.maxDt.toFixed(1), long33: r.long33, long50: r.long50,
               samples: r.samples, final: window.__game.menu.bg.debugState };
    }""")
    time.sleep(0.2)
    result["errors"].extend(errs)
    ctx.close()
    vids = sorted(vid_dir.glob("*.webm"))
    mp4 = out_dir / "menu_bg_30s_1280x720.mp4"
    video_info = {}
    if vids:
        src = vids[-1]
        subprocess.run([
            "ffmpeg", "-y", "-loglevel", "error", "-i", str(src),
            "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p", "-r", "30",
            "-movflags", "+faststart", str(mp4),
        ], check=False)
        try:
            pr = subprocess.run([
                "ffprobe", "-v", "error", "-show_entries", "format=duration,size",
                "-show_entries", "stream=width,height,r_frame_rate,nb_frames", "-of", "json", str(mp4),
            ], capture_output=True, text=True)
            video_info = json.loads(pr.stdout or "{}")
        except Exception:
            pass
    # 从成片抽帧核对（按启动预热偏移换算到动画时间）：同场景两帧有位移差、跨场景两帧差异更大
    frames_dir = out_dir / "_frames"
    if frames_dir.exists():
        shutil.rmtree(frames_dir)
    frames_dir.mkdir(parents=True, exist_ok=True)
    frame_checks = {}
    if mp4.exists():
        def grab(sec, name):
            fp = frames_dir / f"{name}.png"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{sec:.2f}", "-i", str(mp4),
                            "-frames:v", "1", str(fp)], check=False)
            return fp
        # 预热偏移取实测，动画内取 t=2 / 8 / 12 / 16 / 20
        off = max(0.0, min(boot_sec, 12.0))
        grabs = {k: grab(off + t, f"t{k}") for k, t in [("02", 2.0), ("08", 8.0), ("12", 12.0), ("16", 16.0), ("20", 20.0)]}
        try:
            from PIL import Image, ImageChops, ImageStat
            def diff(a, b):
                ia, ib = Image.open(grabs[a]).convert("RGB"), Image.open(grabs[b]).convert("RGB")
                d = ImageChops.difference(ia, ib)
                st = ImageStat.Stat(d)
                return {"mean_abs": round(sum(st.mean) / 3, 3), "bbox": d.getbbox()}
            frame_checks["boot_sec_used"] = round(off, 2)
            frame_checks["same_scene_t2_vs_t8"] = diff("02", "08")
            frame_checks["cross_scene_t8_vs_t12"] = diff("08", "12")
            frame_checks["same_scene_t12_vs_t16"] = diff("12", "16")
            frame_checks["cross_scene_t16_vs_t20"] = diff("16", "20")
        except Exception as e:
            frame_checks["error"] = str(e)
        for p in frames_dir.glob("*.png"):
            p.unlink()
        frames_dir.rmdir()
    if vid_dir.exists():
        shutil.rmtree(vid_dir)
    video_info["mp4"] = str(mp4)
    video_info["bytes"] = mp4.stat().st_size if mp4.exists() else 0
    result["video"] = {"info": video_info, "frames_checks": frame_checks, "rec": {
        "frames": rec["frames"] if rec else 0,
        "maxDt": rec["maxDt"] if rec else 0,
        "long33": rec["long33"] if rec else 0,
        "long50": rec["long50"] if rec else 0,
        "samples_count": len(rec["samples"]) if rec else 0,
        "boot_sec": round(boot_sec, 2),
        "loop_seconds": loop_seconds,
    }}
    # 轮换间隔与同场景层位移（取自实机样本）
    samples = rec["samples"] if rec else []
    transitions = []
    last_id = None
    for s in samples:
        if s["sceneIndex"] != last_id:
            transitions.append({"real": s["real"], "t": s["t"], "index": s["sceneIndex"], "id": s["sceneId"]})
            last_id = s["sceneIndex"]
    # 取同一场景内的最早/最晚样本计算位移增量
    by_scene = {}
    for s in samples:
        if s["transitioning"]:
            continue
        by_scene.setdefault(s["sceneIndex"], []).append(s)
    layer_measure = {}
    for idx, arr in sorted(by_scene.items()):
        if len(arr) < 2:
            continue
        a, b = arr[0], arr[-1]
        dt = b["t"] - a["t"]
        if dt <= 0.2:
            continue
        layer_measure[str(idx)] = {
            "id": b["sceneId"], "from_t": a["t"], "to_t": b["t"], "dt": round(dt, 2),
            "far_start": a["far"], "far_end": b["far"],
            "far_dx_delta": round(b["far"]["dx"] - a["far"]["dx"], 2),
            "far_dy_delta": round(b["far"]["dy"] - a["far"]["dy"], 2),
            "mid_travel_delta": round(b["mid"]["travel"] - a["mid"]["travel"], 2),
            "mid_speed_px_s": b["mid"]["speed"],
            "near_travel_delta": round(b["near"]["travel"] - a["near"]["travel"], 2),
            "near_speed_px_s": b["near"]["speed"],
            "light_breath_start": a["light"]["breath"], "light_breath_end": b["light"]["breath"],
            "resident_images_max": max(x["mem"]["residentImages"] for x in arr),
        }
    result["video"]["rotation_transitions"] = transitions
    result["video"]["layer_displacement"] = layer_measure
    result["video"]["samples"] = samples


def capture_modes(browser, base, result):
    modes = {}
    # 低端档：只轮换不做视差
    ctx, page, errs = open_page(browser, base, {"width": 1280, "height": 720}, tier="low")
    page.evaluate("() => { const g=window.__game; g.running=false; g.scene='menu'; }")
    modes["low"] = page.evaluate("""() => {
      const g=window.__game, b=g.menu.bg, out={};
      for (const t of [4, 11, 13]) {
        g.menu.time=t; b._lastT=null; b._artAt=0; g.render(); g.render();
        const d=b.debugState;
        out[t]={tier:d.tier, quality:d.quality, parallax:d.parallax, scene:d.scene, far:d.layers.far, mid:d.layers.mid, near:d.layers.near, mem:d.memory};
        if (t === 4) {
          const rec = b._cache.get(0);
          out[t].img = rec && rec.img ? { w: rec.img.width, h: rec.img.height, src: rec.img.src } : null;
        }
      }
      return out;
    }""")
    result["errors"].extend(errs)
    ctx.close()
    # prefers-reduced-motion：静态首图
    ctx, page, errs = open_page(browser, base, {"width": 1280, "height": 720}, reduced_motion="reduce")
    page.evaluate("() => { const g=window.__game; g.running=false; g.scene='menu'; }")
    modes["reduced_motion"] = page.evaluate("""() => {
      const g=window.__game, b=g.menu.bg, out={};
      for (const t of [4, 11, 22]) {
        g.menu.time=t; b._lastT=null; b._artAt=0; g.render(); g.render();
        const d=b.debugState;
        out[t]={reduced:d.reducedMotion, parallax:d.parallax, scene:d.scene, far:d.layers.far, mem:d.memory};
      }
      return out;
    }""")
    result["errors"].extend(errs)
    ctx.close()
    # 切后台暂停：__emitHide 后时钟停住，__emitShow 恢复
    ctx, page, errs = open_page(browser, base, {"width": 1280, "height": 720})
    page.evaluate("() => { const g=window.__game; g.running=false; g.scene='menu'; g.menu.time=4; g.menu.bg._lastT=null; g.menu.bg._artAt=0; g.render(); }")
    before = page.evaluate("() => ({ clock: window.__game.menu.bg.debugState.clock, paused: window.__game.menu.bg.paused, hidden: window.__game._hidden })")
    page.evaluate("() => window.__emitHide()")
    page.evaluate("() => { const g=window.__game; g.menu.time=9; g.render(); }")
    hidden = page.evaluate("() => ({ clock: window.__game.menu.bg.debugState.clock, paused: window.__game.menu.bg.paused, hidden: window.__game._hidden })")
    page.evaluate("() => window.__emitShow()")
    page.evaluate("() => { const g=window.__game; g.menu.time=9.1; g.render(); }")
    resumed = page.evaluate("() => ({ clock: window.__game.menu.bg.debugState.clock, paused: window.__game.menu.bg.paused, hidden: window.__game._hidden })")
    modes["pause"] = {"before": before, "hidden_after_raw_t_9": hidden, "resumed": resumed}
    result["errors"].extend(errs)
    ctx.close()
    result["modes"] = modes


def capture_soak(browser, base, out_dir, result, seconds=60):
    ctx, page, errs = open_page(browser, base, {"width": 1280, "height": 720})
    page.evaluate("""() => {
      const g = window.__game;
      g.running = false; g.scene = 'menu';
      g.menu._closeModals && g.menu._closeModals();
      g._seaFallback = true; g.seaGL = null; g._fallbackNoted = true;
      g._renderSea2D = () => {};
      if (g.seaLife) g.seaLife.render = () => {};
      g.menu.time = 0; g.menu.bg._lastT = null; g.menu.bg._artAt = -1;
      const rec = window.__soak = { active: true, t0: performance.now(), frames: 0, last: 0, dts: [], heap: [], resident: [], residentScenes: [], scenes: [] };
      const step = () => {
        if (!rec.active) return;
        const now = performance.now();
        if (rec.last) rec.dts.push(now - rec.last);
        rec.last = now;
        const t = (now - rec.t0) / 1000;
        g.menu.time = t;
        g.render();
        rec.frames++;
        if (rec.frames === 1 || now - (rec.lastHeap || 0) >= 1000) {
          rec.lastHeap = now;
          const mem = performance.memory || {};
          const d = g.menu.bg.debugState;
          rec.heap.push({ real: +((now - rec.t0) / 1000).toFixed(2), used: mem.usedJSHeapSize || 0, total: mem.totalJSHeapSize || 0, images: d.memory.residentImages, scenes: d.memory.residentScenes, scene: d.scene.to });
          rec.resident.push(d.memory.residentImages);
          rec.residentScenes.push(d.memory.residentScenes);
          rec.scenes.push(d.scene.id);
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      return true;
    }""")
    time.sleep(seconds)
    data = page.evaluate("""() => {
      const r = window.__soak; r.active = false;
      const dts = r.dts.slice().sort((a, b) => a - b);
      const pct = (p) => dts.length ? +dts[Math.min(dts.length - 1, Math.floor(dts.length * p))].toFixed(2) : 0;
      const avg = dts.length ? dts.reduce((a, b) => a + b, 0) / dts.length : 0;
      return {
        seconds: +((performance.now() - r.t0) / 1000).toFixed(2), frames: r.frames,
        fps_avg: +(1000 / Math.max(0.001, avg)).toFixed(1),
        frame_ms: { avg: +avg.toFixed(2), p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), max: +Math.max(0, ...dts).toFixed(2), over33: dts.filter((x) => x > 33).length, over50: dts.filter((x) => x > 50).length },
        heap: r.heap, resident_images_max: Math.max(0, ...(r.resident.length ? r.resident : [0])),
        resident_scenes_max: Math.max(0, ...(r.residentScenes.length ? r.residentScenes : [0])),
        scenes_seen: [...new Set(r.scenes)],
      };
    }""")
    result["errors"].extend(errs)
    ctx.close()
    if data["heap"]:
        h0 = data["heap"][0]["used"]
        h1 = data["heap"][-1]["used"]
        data["heap_summary"] = {"start_bytes": h0, "end_bytes": h1, "delta_bytes": h1 - h0, "peak_bytes": max(x["used"] for x in data["heap"]), "precision_mem_supported": h0 > 0}
    data["note"] = "无 GPU headless Chrome；主菜单全屏背景遮挡海面，仅跑真实 Game.render→menu.render 路径；内存为 performance.memory usedJSHeapSize。"
    (out_dir / "soak_60s.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    result["soak"] = {k: v for k, v in data.items() if k not in ("heap",)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/review/p24/menu-bg")
    ap.add_argument("--soak-seconds", type=int, default=60)
    args = ap.parse_args()
    out_dir = pathlib.Path(args.out)
    if not out_dir.is_absolute():
        out_dir = ROOT / out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    srv, base = start_server(ROOT)
    result = {"version": "p24-menu-bg", "env": "Linux / Chrome headless / 无 GPU", "errors": [], "viewport_state": {}}
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = launch(pw, ["--enable-precise-memory-info"])
        capture_views(browser, base, out_dir, result)
        print("[views] done", flush=True)
        capture_modes(browser, base, result)
        print("[modes] done", flush=True)
        capture_video(browser, base, out_dir, result)
        print("[video] done", flush=True)
        capture_soak(browser, base, out_dir, result, args.soak_seconds)
        print("[soak] done", flush=True)
        browser.close()
    srv.shutdown()
    (out_dir / "evidence.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({
        "screenshots": result.get("screenshots"),
        "video": result["video"]["info"],
        "frames_checks": result["video"]["frames_checks"],
        "rotations": result["video"]["rotation_transitions"],
        "layers": result["video"]["layer_displacement"],
        "modes": result["modes"],
        "soak": result["soak"],
        "errors": result["errors"],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
