#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24 主菜单分层轮换背景验收证据（preview.html 真实渲染，无 GPU headless）。

产出（默认 docs/review/p24/menu-bg/）：
  menu_1920x1080.png / menu_1280x720.png / menu_844x390.png
  menu_bg_30s_1280x720.mp4（30 秒连续录屏：轮换 + 远/中/近层位移 + 灯火呼吸）
  soak_60s.json（分层版 60s：帧耗时/内存/常驻贴图/解码估算）
  soak_flat_60s.json（整图版 60s 同机对比）
  compare_flat_layered.json（两版并排数据）
  modes.json（低端 composite 844×390 / prefers-reduced-motion / 切后台）
  evidence.json（轮换间隔、逐层位移/速度 vs MOTION_SPEC、控制台错误）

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
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parents[2]
VIEWPORTS = [("1920x1080", 1920, 1080), ("1280x720", 1280, 720), ("844x390", 844, 390)]

FLAT_MANIFEST = {
    "version": "p24-menu-bg-flat",
    "rotation": {"hold": 10, "fade": 1.8},
    "scenes": [
        {"id": "menu", "hi": "assets/art/p24/bg/bg_menu.webp", "lo": "assets/art/p24/bg/bg_menu_960.webp"},
        {"id": "lagoon", "hi": "assets/art/p24/bg/bg_lagoon.webp", "lo": "assets/art/p24/bg/bg_lagoon_960.webp"},
        {"id": "combat", "hi": "assets/art/p24/bg/bg_combat.webp", "lo": "assets/art/p24/bg/bg_combat_960.webp"},
        {"id": "result", "hi": "assets/art/p24/bg/bg_result.webp", "lo": "assets/art/p24/bg/bg_result_960.webp"},
    ],
}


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
  while (performance.now() - t0 < 6000) {
    if (g.menu.bg.debugState.memory.residentScenes >= 1) return true;
    await new Promise((r) => setTimeout(r, 40));
  }
  return !!g.menu.bg.debugState.memory.residentScenes;
}
"""

MENU_ONLY_LOOP = r"""
(loopCfg) => {
  const g = window.__game;
  g.running = false;
  g.scene = 'menu';
  g.menu._closeModals && g.menu._closeModals();
  // 无 GPU headless：主菜单背景全屏不透明，跳过被遮住的海面渲染，只跑真实 Game.render → menu.render 路径。
  g._seaFallback = true; g.seaGL = null; g._fallbackNoted = true;
  g._renderSea2D = () => {};
  if (g.seaLife) g.seaLife.render = () => {};
  if (loopCfg && loopCfg.manifest) {
    g.menu.bg.setManifest(loopCfg.manifest);
  }
  g.menu.time = 0; g.menu.bg._lastT = null; g.menu.bg._artAt = -1;
  const t0 = performance.now();
  const rec = window.__menuRec = {
    active: true, frames: 0, samples: [], startedAt: t0, lastFrame: 0, maxDt: 0,
    long33: 0, long50: 0, work: [], maxImages: 0, maxScenes: 0, maxDecodedMB: 0,
    heap: [], resident: [], residentScenes: [], scenes: [],
  };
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
    const w0 = performance.now();
    g.render();
    rec.work.push(performance.now() - w0);
    rec.frames++;
    const d = g.menu.bg.debugState;
    if (d.memory.residentImages > rec.maxImages) rec.maxImages = d.memory.residentImages;
    if (d.memory.residentScenes > rec.maxScenes) rec.maxScenes = d.memory.residentScenes;
    if (d.memory.decodedMB > rec.maxDecodedMB) rec.maxDecodedMB = d.memory.decodedMB;
    if (rec.frames === 1 || now - (rec.lastSample || 0) >= 250) {
      rec.lastSample = now;
      rec.samples.push({
        real: +((now - t0) / 1000).toFixed(2), t: +t.toFixed(2),
        mode: d.renderMode, tier: d.tier,
        sceneIndex: d.scene.to, sceneId: d.scene.id, transitioning: d.scene.transitioning,
        fadeAlpha: d.scene.fadeAlpha, rem: d.scene.rem, clock: d.clock,
        layers: d.layers, mem: d.memory, paused: d.paused,
      });
    }
    if (rec.frames === 1 || now - (rec.lastHeap || 0) >= 1000) {
      rec.lastHeap = now;
      const mem = performance.memory || {};
      rec.heap.push({ real: +((now - t0) / 1000).toFixed(2), used: mem.usedJSHeapSize || 0, total: mem.totalJSHeapSize || 0, images: d.memory.residentImages, scenes: d.memory.residentScenes, decodedMB: d.memory.decodedMB, scene: d.scene.to });
      rec.resident.push(d.memory.residentImages);
      rec.residentScenes.push(d.memory.residentScenes);
      rec.scenes.push(d.scene.id);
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
    q = "/preview.html?seed=scan0&tlm=off" + (f"&tier={tier}" if tier else "")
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
          return { vw:g.viewW, vh:g.viewH, portrait:!!g.menu._portrait, tier:d.tier, mode:d.renderMode, scene:d.scene, layers:d.layers, mem:d.memory };
        }""")
        result["errors"].extend(errs)
        ctx.close()
    result["screenshots"] = shots


def summarize_rec(rec, loop_seconds, boot_sec):
    dts = sorted(rec["dts"]) if rec.get("dts") else []
    work = sorted(rec["work"])
    def pct(arr, p):
        return round(arr[min(len(arr) - 1, int(len(arr) * p))], 2) if arr else 0
    avg_dt = (sum(dts) / len(dts)) if dts else 0
    avg_work = (sum(work) / len(work)) if work else 0
    heap = rec["heap"]
    h0 = heap[0]["used"] if heap else 0
    h1 = heap[-1]["used"] if heap else 0
    return {
        "seconds": round(loop_seconds, 2), "frames": rec["frames"],
        "fps_avg": round(1000 / max(0.001, avg_dt), 1) if dts else None,
        "frame_ms": {
            "avg": round(avg_dt, 2), "p50": pct(dts, 0.5), "p95": pct(dts, 0.95), "p99": pct(dts, 0.99),
            "max": round(max(dts), 2) if dts else 0,
            "over33": sum(1 for x in dts if x > 33), "over50": sum(1 for x in dts if x > 50),
        },
        "render_work_ms": {
            "avg": round(avg_work, 2), "p50": pct(work, 0.5), "p95": pct(work, 0.95),
            "p99": pct(work, 0.99), "max": round(max(work), 2) if work else 0,
        },
        "resident_images_max": rec["maxImages"],
        "resident_scenes_max": rec["maxScenes"],
        "decoded_mb_max": round(rec["maxDecodedMB"], 2),
        "scenes_seen": sorted(set(rec["scenes"])),
        "heap_summary": {
            "start_bytes": h0, "end_bytes": h1, "delta_bytes": h1 - h0,
            "peak_bytes": max((x["used"] for x in heap), default=0),
            "precision_mem_supported": h0 > 0,
        },
        "boot_sec": round(boot_sec, 2),
        "note": "无 GPU headless Chrome；主菜单全屏背景遮挡海面，仅跑真实 Game.render→menu.render 路径；内存为 performance.memory usedJSHeapSize，decodedMB 按图片宽高×4 估算。",
    }


def capture_video(browser, base, out_dir, result):
    vid_dir = out_dir / "_video_src"
    if vid_dir.exists():
        shutil.rmtree(vid_dir)
    vid_dir.mkdir(parents=True, exist_ok=True)
    t_ctx = time.time()
    ctx, page, errs = open_page(browser, base, {"width": 1280, "height": 720}, record_dir=vid_dir)
    page.evaluate(MENU_ONLY_LOOP, {"manifest": None})
    loop_start = time.time()
    boot_sec = loop_start - t_ctx
    loop_seconds = 21.5
    while time.time() - loop_start < loop_seconds:
        time.sleep(0.25)
    rec = page.evaluate("""() => {
      const r = window.__menuRec; if (!r) return null;
      r.active = false;
      const out = { frames: r.frames, maxDt: +r.maxDt.toFixed(1), long33: r.long33, long50: r.long50,
                    samples: r.samples, work: r.work, heap: r.heap, maxImages: r.maxImages,
                    maxScenes: r.maxScenes, maxDecodedMB: r.maxDecodedMB,
                    resident: r.resident, residentScenes: r.residentScenes, scenes: r.scenes,
                    final: window.__game.menu.bg.debugState };
      return out;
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
    result["video"] = {
        "info": video_info,
        "frames_checks": frame_checks,
        "rec": {"frames": rec["frames"] if rec else 0, "boot_sec": round(boot_sec, 2), "loop_seconds": loop_seconds},
    }
    samples = rec["samples"] if rec else []
    # 轮换切换与淡入时长
    transitions = []
    last_idx = None
    for s in samples:
        if s["sceneIndex"] != last_idx:
            transitions.append({"real": s["real"], "t": s["t"], "index": s["sceneIndex"], "id": s["sceneId"], "fade": s.get("fadeAlpha")})
            last_idx = s["sceneIndex"]
    # 淡入连续区间（取单次连续 transitioning 区间最大时长）
    fade_run = 0.0
    run_start = None
    run_last = None
    for s in samples:
        if s["transitioning"]:
            if run_start is None:
                run_start = s["t"]
            run_last = s["t"]
        else:
            if run_start is not None:
                fade_run = max(fade_run, s["t"] - run_start)
            run_start = None
            run_last = None
    if run_start is not None and run_last is not None:
        fade_run = max(fade_run, run_last - run_start)
    result["video"]["rotation_transitions"] = transitions
    result["video"]["fade_measured_s"] = round(fade_run, 2)

    # 逐层实测（非过渡样本按场景分段）
    segs = []
    cur = []
    cur_id = None
    for s in samples:
        if s["transitioning"]:
            if cur:
                segs.append(cur)
            cur = []
            cur_id = None
            continue
        if cur_id is None:
            cur_id = s["sceneIndex"]
        if s["sceneIndex"] != cur_id:
            if cur:
                segs.append(cur)
            cur = []
            cur_id = s["sceneIndex"]
        cur.append(s)
    if cur:
        segs.append(cur)
    layer_measure = []
    for arr in segs:
        if len(arr) < 2:
            continue
        a, b = arr[0], arr[-1]
        dt = b["t"] - a["t"]
        if dt <= 0.3:
            continue
        la, lb = a["layers"], b["layers"]
        item = {
            "id": b["sceneId"], "from_t": a["t"], "to_t": b["t"], "dt": round(dt, 2),
            "resident_images_max": max(x["mem"]["residentImages"] for x in arr),
            "decoded_mb_max": max(x["mem"].get("decodedMB", 0) for x in arr),
        }
        for role in ("far", "mid", "near", "light"):
            if role not in la or role not in lb:
                continue
            ra, rb = la[role], lb[role]
            deltas = []
            speeds = []
            for i in range(1, len(arr)):
                ddt = arr[i]["t"] - arr[i - 1]["t"]
                if ddt <= 0.01:
                    continue
                ddx = arr[i]["layers"][role]["dx"] - arr[i - 1]["layers"][role]["dx"]
                ddy = arr[i]["layers"][role]["dy"] - arr[i - 1]["layers"][role]["dy"]
                speeds.append(abs(ddx) / ddt)
                speeds.append(abs(ddy) / ddt)
                deltas.append((ddx, ddy))
            ent = {
                "dx_start": ra.get("dx"), "dy_start": ra.get("dy"),
                "dx_end": rb.get("dx"), "dy_end": rb.get("dy"),
                "dx_delta": round((rb.get("dx", 0) - ra.get("dx", 0)), 2),
                "dy_delta": round((rb.get("dy", 0) - ra.get("dy", 0)), 2),
                "amp_x_px": rb.get("ax"), "amp_y_px": rb.get("ay"),
                "period_x_s": rb.get("tx"), "period_y_s": rb.get("ty"),
                "phase_rad": rb.get("phase"),
                "max_sampled_speed_px_s": round(max(speeds), 2) if speeds else 0,
            }
            if role == "near":
                ent["fog_speed_px_s"] = rb.get("fogSpeed")
                ent["fog_travel_delta"] = round((rb.get("fogTravel", 0) - ra.get("fogTravel", 0)), 2)
                ent["fog_dir"] = "right_to_left"
                ent["fill_ratio"] = round((rb.get("fogTravel", 0) - ra.get("fogTravel", 0)) / dt, 2) if dt > 0 else 0
                ent["bob_px"] = rb.get("bob")
            if role == "light":
                ent["opacity_start"] = ra.get("opacity")
                ent["opacity_end"] = rb.get("opacity")
                ent["opacity_min"] = min(x["layers"][role].get("opacity", 9) for x in arr if role in x["layers"])
                ent["opacity_max"] = max(x["layers"][role].get("opacity", 0) for x in arr if role in x["layers"])
            item[role] = ent
        layer_measure.append(item)
    result["video"]["layer_displacement"] = layer_measure
    result["video"]["samples"] = samples
    result["video"]["soak_like"] = summarize_rec(rec, loop_seconds, boot_sec) if rec else None


def capture_modes(browser, base, result):
    modes = {}
    # 低端档：composite 844x390，只轮换不做视差，0.8s 淡入
    ctx, page, errs = open_page(browser, base, {"width": 1280, "height": 720}, tier="low")
    page.evaluate("() => { const g=window.__game; g.running=false; g.scene='menu'; }")
    modes["low"] = page.evaluate(r"""async () => {
      const g=window.__game, b=g.menu.bg, out={};
      const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
      g.menu.time=4; b._lastT=null; b._artAt=0; g.render(); g.render();
      out.t4={mode:b.debugState.renderMode, tier:b.debugState.tier, quality:b.debugState.quality, parallax:b.debugState.parallax,
              scene:b.debugState.scene, layers:b.debugState.layers, mem:b.debugState.memory};
      const rec0=b._cache.get(0);
      out.t4.img = rec0 && rec0.img ? { w:rec0.img.width, h:rec0.img.height, src:rec0.img.src } : null;
      // 预取下一场景并等待 composite 就绪，再切到淡入中段验证 0.8s 淡入
      b._ensureScene(1);
      for (let i=0;i<120;i++) { const r=b._cache.get(1); if (r && r.ready) break; await sleep(30); }
      g.menu.time=10.4; b._lastT=null; b._artAt=0; g.render(); g.render();
      out.t10_4={scene:b.debugState.scene, parallax:b.debugState.parallax, layers:b.debugState.layers, mem:b.debugState.memory};
      g.menu.time=14; b._lastT=null; b._artAt=0; g.render(); g.render();
      out.t14={scene:b.debugState.scene, parallax:b.debugState.parallax, layers:b.debugState.layers, mem:b.debugState.memory};
      const rec1=b._cache.get(1);
      out.t14.img = rec1 && rec1.img ? { w:rec1.img.width, h:rec1.img.height, src:rec1.img.src } : null;
      return out;
    }""")
    result["errors"].extend(errs)
    ctx.close()
    # 中端：四层+1.4s 淡入+雾 7px/s+灯火 0.86-1.0
    ctx, page, errs = open_page(browser, base, {"width": 1280, "height": 720}, tier="mid")
    page.evaluate("() => { const g=window.__game; g.running=false; g.scene='menu'; g.menu.time=4; g.menu.bg._lastT=null; g.menu.bg._artAt=0; g.render(); g.render(); }")
    modes["mid"] = page.evaluate("() => { const d=window.__game.menu.bg.debugState; return {mode:d.renderMode, tier:d.tier, quality:d.quality, parallax:d.parallax, rotation:d.rotation, scene:d.scene, layers:d.layers, mem:d.memory}; }")
    result["errors"].extend(errs)
    ctx.close()
    # prefers-reduced-motion：固定首屏静态 composite，停止轮换
    ctx, page, errs = open_page(browser, base, {"width": 1280, "height": 720}, reduced_motion="reduce")
    page.evaluate("() => { const g=window.__game; g.running=false; g.scene='menu'; }")
    modes["reduced_motion"] = page.evaluate("""() => {
      const g=window.__game, b=g.menu.bg, out={};
      for (const t of [4, 11, 22]) {
        g.menu.time=t; b._lastT=null; b._artAt=0; g.render(); g.render();
        const d=b.debugState;
        out[t]={mode:d.renderMode, reduced:d.reducedMotion, parallax:d.parallax, scene:d.scene, layers:d.layers, mem:d.memory};
      }
      const rec=b._cache.get(0);
      out.img = rec && rec.img ? { w:rec.img.width, h:rec.img.height, src:rec.img.src } : null;
      return out;
    }""")
    result["errors"].extend(errs)
    ctx.close()
    # 切后台暂停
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


def capture_soak(browser, base, out_dir, result, seconds=60, manifest=None, filename="soak_60s.json"):
    ctx, page, errs = open_page(browser, base, {"width": 1280, "height": 720})
    if manifest is not None:
        page.evaluate("(m) => { window.__game.menu.bg.setManifest(m); }", manifest)
        for _ in range(120):
            if page.evaluate("() => window.__game.menu.bg.debugState.memory.residentScenes") >= 1:
                break
            time.sleep(0.05)
    page.evaluate(MENU_ONLY_LOOP, {"manifest": None})
    page_started = time.time()
    time.sleep(seconds)
    data = page.evaluate("""() => {
      const r = window.__menuRec; if (!r) return null;
      r.active = false;
      const dts = []; // 由 samples/真实 rAF 间隔未存，改在外部用 frames/seconds 与 maxDt；这里重算 dts 不可得
      const work = r.work.slice().sort((a,b)=>a-b);
      const pct=(arr,p)=>arr.length?+arr[Math.min(arr.length-1,Math.floor(arr.length*p))].toFixed(2):0;
      const avgWork=work.length?work.reduce((a,b)=>a+b,0)/work.length:0;
      const heap=r.heap;
      const h0=heap.length?heap[0].used:0, h1=heap.length?heap[heap.length-1].used:0;
      return {
        seconds: +((performance.now()-r.startedAt)/1000).toFixed(2),
        frames: r.frames,
        fps_avg: +(r.frames / Math.max(0.001, (performance.now()-r.startedAt)/1000)).toFixed(1),
        frame_ms: { avg: +(1000/(r.frames/Math.max(0.001,(performance.now()-r.startedAt)/1000))).toFixed(2), max: +r.maxDt.toFixed(2), over33: r.long33, over50: r.long50 },
        render_work_ms: { avg: +avgWork.toFixed(2), p50: pct(work,0.5), p95: pct(work,0.95), p99: pct(work,0.99), max: +(work[work.length-1]||0).toFixed(2) },
        resident_images_max: r.maxImages, resident_scenes_max: r.maxScenes,
        decoded_mb_max: +r.maxDecodedMB.toFixed(2),
        scenes_seen: [...new Set(r.scenes)],
        heap,
        heap_summary: { start_bytes: h0, end_bytes: h1, delta_bytes: h1-h0, peak_bytes: Math.max(0,...heap.map(x=>x.used)), precision_mem_supported: h0>0 },
      };
    }""")
    result["errors"].extend(errs)
    ctx.close()
    if data:
        data["note"] = "无 GPU headless Chrome；主菜单全屏背景遮挡海面，仅跑真实 Game.render→menu.render 路径；内存为 performance.memory usedJSHeapSize，decoded_mb_max 按图片宽高×4 估算。"
        (out_dir / filename).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return data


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
    result = {"version": "p24-menu-bg-layered", "env": "Linux / Chrome headless / 无 GPU", "errors": [], "viewport_state": {}}
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = launch(pw, ["--enable-precise-memory-info"])
        capture_views(browser, base, out_dir, result)
        print("[views] done", flush=True)
        capture_modes(browser, base, result)
        print("[modes] done", flush=True)
        capture_video(browser, base, out_dir, result)
        print("[video] done", flush=True)
        layered_soak = capture_soak(browser, base, out_dir, result, args.soak_seconds, None, "soak_60s.json")
        print("[soak layered] done", flush=True)
        flat_soak = capture_soak(browser, base, out_dir, result, args.soak_seconds, FLAT_MANIFEST, "soak_flat_60s.json")
        print("[soak flat] done", flush=True)
        browser.close()
    srv.shutdown()
    result["soak"] = layered_soak
    result["soak_flat"] = flat_soak
    # 规格对照（MOTION_SPEC.md / manifest.json）
    try:
        doc = json.loads((ROOT / "docs" / "P24" / "bg" / "manifest.json").read_text(encoding="utf-8"))
        spec = {
            "rotation": {"interval_s": doc["rotation"]["interval_s"], "crossfade_s": doc["rotation"]["crossfade_s"]},
            "lantern": doc["lantern"],
            "low_tier": doc.get("degradation", {}).get("low_tier", {}),
            "motion": doc["scenes"][0]["motion"],
        }
        result["motion_spec"] = spec
    except Exception as e:
        result["motion_spec_error"] = str(e)
    # 两版对比
    comparison = {"layered": layered_soak, "flat": flat_soak}
    if layered_soak and flat_soak:
        comparison["delta"] = {
            "render_work_ms_avg": round((layered_soak["render_work_ms"]["avg"] - flat_soak["render_work_ms"]["avg"]), 2),
            "render_work_ms_p95": round((layered_soak["render_work_ms"]["p95"] - flat_soak["render_work_ms"]["p95"]), 2),
            "decoded_mb_max": round((layered_soak["decoded_mb_max"] - flat_soak["decoded_mb_max"]), 2),
            "decoded_mb_ratio": round(layered_soak["decoded_mb_max"] / max(0.01, flat_soak["decoded_mb_max"]), 2),
            "resident_images_max": layered_soak["resident_images_max"] - flat_soak["resident_images_max"],
            "heap_end_delta_bytes": layered_soak["heap_summary"]["delta_bytes"] - flat_soak["heap_summary"]["delta_bytes"],
        }
    try:
        andir = ROOT / "assets" / "art" / "p24" / "bg"
        flat_files = [p for p in andir.glob("bg_*.webp")]
        layered_files = [p for p in andir.rglob("*") if p.is_file() and p.parent != andir]
        comparison["assets"] = {
            "flat_bytes": sum(p.stat().st_size for p in flat_files),
            "flat_files": len(flat_files),
            "layered_bytes": sum(p.stat().st_size for p in layered_files),
            "layered_files": len(layered_files),
        }
    except Exception as e:
        comparison["assets_error"] = str(e)
    (out_dir / "compare_flat_layered.json").write_text(json.dumps(comparison, ensure_ascii=False, indent=2), encoding="utf-8")
    (out_dir / "evidence.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({
        "screenshots": result.get("screenshots"),
        "video": result["video"]["info"],
        "frames_checks": result["video"]["frames_checks"],
        "rotations": result["video"]["rotation_transitions"],
        "fade_measured_s": result["video"]["fade_measured_s"],
        "layers": result["video"]["layer_displacement"],
        "soak_layered": {k: layered_soak[k] for k in ("fps_avg", "frame_ms", "render_work_ms", "resident_images_max", "resident_scenes_max", "decoded_mb_max", "scenes_seen", "heap_summary")},
        "soak_flat": {k: flat_soak[k] for k in ("fps_avg", "frame_ms", "render_work_ms", "resident_images_max", "resident_scenes_max", "decoded_mb_max", "scenes_seen", "heap_summary")},
        "delta": comparison.get("delta"),
        "assets": comparison.get("assets"),
        "errors": result["errors"],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
