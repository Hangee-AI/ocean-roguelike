#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22Q-12 三分钟连续实机音频实录（真实 AudioContext 输出 + 全 cues 日志）。

流程：主菜单 UI → 出航 → 多武器/进化/潮涌/奇遇/精英 → Boss 入场/转阶段/击杀 → 结算胜利 → 再开一局 → 失败结算。
输出：
  docs/review/p22q/12/three_min_recording.webm  （MediaRecorder 捕获的真实 WebAudio 输出）
  docs/review/p22q/12/three_min_recording.mp3   （ffmpeg 转码，便于播放）
  docs/review/p22q/12/three_min_cues.json       （逐条 cue 时间线 + 分类统计 + 音乐混合采样）
"""
from __future__ import annotations

import base64
import functools
import http.server
import json
import os
import pathlib
import subprocess
import tempfile
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = ROOT / "docs" / "review" / "p22q" / "12"
DURATION = 180.0


def start_server():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required",
            "--enable-unsafe-swiftshader", "--js-flags=--expose-gc"]
    errs = []
    for path in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"):
        if os.path.isfile(path):
            try:
                return pw.chromium.launch(executable_path=path, headless=True, args=args)
            except Exception as e:
                errs.append(f"{path}: {e}")
    raise RuntimeError("无法启动浏览器: " + " | ".join(errs))


SETUP_JS = r"""
() => {
  const g = window.__game;
  g.running = false;
  const p = g.players && g.players[0];
  // 低画质 + 2D 海面兜底：保证无 GPU 环境 30Hz 实时推进（音频链路不降级）
  g.settings.set('quality', 'low');
  g._applyPresentationSettings();
  g._seaFallback = true;
  g.seaGL = null;
  // 捕获真实输出（compressor 后，与设备输出同口径）
  const dest = g.sound.ctx.createMediaStreamDestination();
  (g.sound.comp || g.sound.master).connect(dest);
  const mr = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus' });
  const chunks = [];
  mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  window.__rec = { mr, chunks, started: false };
  // 所有 cue 日志
  window.__cues = [];
  const origPlay = g.sound.play.bind(g.sound);
  g.sound.play = function (name, opts = {}) {
    const rec = { t: +(performance.now() / 1000).toFixed(2), gt: g.director ? +g.director.time.toFixed(2) : null,
      scene: g.scene, name };
    if (opts && Object.keys(opts).length) rec.opts = JSON.parse(JSON.stringify(opts));
    window.__cues.push(rec);
    return origPlay(name, opts);
  };
  // 音乐混合采样（每 0.5s）
  window.__mixLog = [];
  window.__mixTimer = setInterval(() => {
    try {
      const st = g.sound.mixState();
      window.__mixLog.push({
        t: +(performance.now() / 1000).toFixed(2), gt: g.director ? +g.director.time.toFixed(2) : null,
        scene: g.scene, theme: st.theme, biome: st.biome,
        mix: Object.fromEntries(Object.entries(st.mix).map(([k, v]) => [k, +v.toFixed(3)])),
      });
    } catch (e) {}
  }, 500);
  window.__startRec = () => {
    if (window.__rec.started) return true;
    window.__rec.started = true;
    window.__rec.mr.start(1000);
    return true;
  };
  window.__stopRec = () => new Promise((resolve) => {
    const { mr, chunks } = window.__rec;
    const done = async () => {
      const blob = new Blob(chunks, { type: 'audio/webm' });
      const buf = await blob.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      const step = 0x8000;
      for (let i = 0; i < bytes.length; i += step) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
      }
      resolve({ b64: btoa(bin), bytes: bytes.length, mime: mr.mimeType || 'audio/webm' });
    };
    mr.onstop = done;
    try { mr.stop(); } catch (e) { done(); }
  });
  return { ok: g.sound.ok, ctxState: g.sound.ctx.state, scene: g.scene };
}
"""

RUN_JS = r"""
async (duration) => {
  const g = window.__game;
  const p = g.players[0];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const cues = window.__cues;
  const played = (n, o) => { try { g.sound.play(n, o || {}); } catch (e) {} };
  const pushEv = (e) => { g.events.push(e); };

  await g.sound.ctx.resume().catch(() => {});
  window.__startRec();
  const t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;
  const fired = new Set();
  const once = (key, fn) => { if (!fired.has(key)) { fired.add(key); try { fn(); } catch (e) { window.__cueErr = (window.__cueErr || []).concat(String(e)); } } };

  // 0) 主菜单 UI 操作音
  once('ui', () => {
    ['ui_btn', 'ui_toggle', 'ui_confirm', 'ui_primary', 'ui_cancel', 'ui_error'].forEach((n, i) => {
      setTimeout(() => { try { g.menu._playSfx(n); } catch (e) { played(n); } }, i * 120);
    });
  });

  // 1) 2.4s 后出航（真实 startRun 流程；保持低画质/2D 兜底）
  let runStarted = false;
  const doStartRun = () => {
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
    g.settings.set('quality', 'low');
    g._applyPresentationSettings();
    g._seaFallback = true;
    g.seaGL = null;
    const q = g.players[0];
    q.ship.invincible = 1e9;
    if (g.levelup && g.levelup.active) g.levelup._hardClose();
    q.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
  };
  const startRun = () => {
    if (runStarted) return;
    runStarted = true;
    doStartRun();
  };

  const W = (await import('./js/config.js')).CONFIG.weapons;
  let armed = false;
  let evoIdx = 0;
  const evoKinds = ['lightning', 'frost', 'charge', 'broadside', 'dolphin', 'whirlpool', 'tentacle', 'ricochet'];
  let bossSpawned = false, bossEnraged = false, bossDead = false;
  let firstFinished = false, secondRun = false, secondStarted = false;
  let pausedOnce = false, resumedOnce = false;

  const timer = setInterval(() => {
    const t = now();
    if (t >= 2.4 && !runStarted) startRun();
    if (!runStarted) return;
    const q = g.players[0];
    if (!q || !q.ship) return;
    // 连续走位 + 不死
    q.ship.invincible = 1e9;
    q.ship.hp = q.ship.maxHp;
    const gt = g.director ? g.director.time : 0;
    const a = t * 1.15 + Math.sin(t * 0.8) * 0.7;
    g.input.channels[0] = { active: true, dx: Math.cos(a), dy: Math.sin(a), mag: 1, id: 0, touchId: null };

    // 配装（开局直接给多武器以覆盖各家族起手/命中）
    if (!armed && t > 4.2) {
      armed = true;
      const lv = { broadside: 4, charge: 3, lightning: 3, frost: 3, whirlpool: 2, dolphin: 2, tentacle: 2,
        tether: 2, ricochet: 2, mine: 2, depthcharge: 2, whaleoil: 2, beacon: 2, trawl: 2, cleaver: 2, ballista: 2,
        lantern: 2, sail: 1, compass: 1, net: 1, school: 1, tide: 1, keel: 1, loader: 1 };
      for (const id of Object.keys(lv)) {
        if (q.weapons[id] === undefined) continue;
        const max = W[id] && W[id].maxLevel ? W[id].maxLevel : lv[id];
        q.weapons[id] = Math.min(max, lv[id]);
        if (id === 'broadside' && q.cannon && q.cannon.setLevel) q.cannon.setLevel(q.weapons[id]);
        else if (q[id] && q[id].setLevel) q[id].setLevel(q.weapons[id]);
      }
      if (g._syncWeaponMods) g._syncWeaponMods(q);
    }

    // 维持 30 条敌群（含精英/河豚/电鳗/撞角鱼等），自然触发敌人音效
    let aliveN = 0;
    for (const f of g.fishSchool.fishes) if (!f.dead) aliveN++;
    const kinds = ['herring', 'common', 'puffer', 'eel', 'rammer', 'armored', 'elite'];
    for (let j = aliveN; j < 30; j++) {
      const aa = j * 2.399 + t * 0.7;
      const d = 80 + ((j * 37) % 180);
      const kind = kinds[j % kinds.length];
      try {
        g.fishSchool.fishes.push(g.fishSchool._makeKind(q.ship.x + Math.cos(aa) * d, q.ship.y + Math.sin(aa) * d, kind, 3));
      } catch (e) {}
    }
    // 自动选卡
    if (g.levelup && g.levelup.active) {
      for (let ci = 0; ci < g.levelup.choices.length; ci++) {
        if (!g.levelup.isPicked(ci) && g.levelup.canSelect(ci)) { g._pickChoice(ci); break; }
      }
    }

    // 时间轴
    const at = (key, sec, fn) => { if (t >= sec) once(key, fn); };
    at('evo1', 9, () => { if (g._evolve) g._evolve(q, evoKinds[evoIdx++]); });
    at('evo2', 19, () => { if (g._evolve) g._evolve(q, evoKinds[evoIdx++]); });
    at('surge1', 24, () => { if (g._activateSurge) g._activateSurge(q); });
    at('eliteTell1', 14, () => pushEv({ type: 'eliteTell', x: q.ship.x + 90, y: q.ship.y, radius: 80, color: '#ffe066' }));
    at('eliteSpawn1', 15, () => pushEv({ type: 'eliteSpawn', x: q.ship.x + 120, y: q.ship.y, affix: 'splitter', kind: 'elite' }));
    at('eliteSplit1', 16, () => pushEv({ type: 'eliteSplit', x: q.ship.x + 100, y: q.ship.y, affix: 'splitter' }));
    at('event1', 17, () => { try { g.runEvents._cue(g, 'ui'); g.runEvents._cue(g, 'item'); } catch (e) {} });
    at('evo3', 28, () => { if (g._evolve) g._evolve(q, evoKinds[evoIdx++]); });
    at('evo4', 38, () => { if (g._evolve) g._evolve(q, evoKinds[evoIdx++]); });
    at('event2', 34, () => { try { g.runEvents._cue(g, 'levelup'); g.runEvents._cue(g, 'bossSummon'); } catch (e) {} });
    at('pause', 42, () => {
      if (g.openPause) { g.openPause(); pausedOnce = true; }
      setTimeout(() => { if (g.closePause) g.closePause(true); resumedOnce = true; }, 420);
    });
    at('eliteTell2', 46, () => pushEv({ type: 'eliteTell', x: q.ship.x + 80, y: q.ship.y + 30, radius: 70, color: '#ffe066' }));
    at('hazard1', 47, () => pushEv({ type: 'eelZap', x: q.ship.x + 60, y: q.ship.y, x2: q.ship.x, y2: q.ship.y }));
    at('surge2', 50, () => pushEv({ type: 'sharkBreach', x: q.ship.x + 150, y: q.ship.y }));
    at('rammer', 52, () => { pushEv({ type: 'rammerRush', x: q.ship.x + 160, y: q.ship.y, ang: 0 }); pushEv({ type: 'rammerCrash', x: q.ship.x + 60, y: q.ship.y }); });
    // Boss 55s 入场 / 82s 转阶段 / 120s 击杀
    at('bossSpawn', 55, () => {
      const c = g.mapGen.map.center;
      if (g.boss && g.boss.spawn) {
        g.boss.spawn({ x: c.x, y: c.y });
        g.boss.maxHp = Math.max(1, g.boss.maxHp) * 1.2;
        g.boss.hp = g.boss.maxHp;
        bossSpawned = true;
      }
    });
    at('evo5', 60, () => { if (g._evolve) g._evolve(q, evoKinds[evoIdx++]); });
    at('bossEnrage', 82, () => {
      if (bossSpawned && g.boss && g.boss._enrage) {
        g.boss._enrage(g.events, [q.ship]);
        bossEnraged = true;
      }
    });
    at('event3', 70, () => { try { g.runEvents._cue(g, 'ui'); g.runEvents._cue(g, 'item'); } catch (e) {} });
    at('surge3', 96, () => { if (g._activateSurge) g._activateSurge(q); });
    at('puffer', 100, () => pushEv({ type: 'pufferBoom', x: q.ship.x + 80, y: q.ship.y, radius: 100 }));
    at('evo6', 104, () => { if (g._evolve) g._evolve(q, evoKinds[evoIdx++]); });
    at('event4', 112, () => { try { g.runEvents._cue(g, 'bossSummon'); } catch (e) {} });
    at('bossDie', 120, () => {
      if (bossSpawned && g.boss && g.boss._die) {
        g.boss._die(g.events);
        bossDead = true;
      }
    });
    at('finishWin', 133, () => {
      if (!firstFinished) {
        firstFinished = true;
        if (g.levelup && g.levelup.active) g.levelup._hardClose();
        for (const pl of g.players) if (pl) pl.pendingLevels = 0;
        g._pendingLevels = 0;
        if (!g.finished) g._finishRun(true);
      }
    });
    at('resultUi', 146, () => { played('ui_confirm'); });
    at('restart', 148, () => {
      if (g.scene === 'result' && g._settleRun) g._settleRun();
      if (g._toMenu) g._toMenu();
      secondRun = true;
      doStartRun();
      secondStarted = true;
      const q2 = g.players[0];
      if (q2) { q2.ship.invincible = 1e9; q2.pendingLevels = 0; }
    });
    at('finishLose', 166, () => {
      if (secondStarted && g.scene === 'game') {
        if (g.levelup && g.levelup.active) g.levelup._hardClose();
        for (const pl of g.players) if (pl) { pl.ship.hp = 0; pl.pendingLevels = 0; }
        g.update(1 / 30);
        if (!g.finished) g._finishRun(false);
      }
    });
    at('resultUi2', 173, () => { played('ui_toggle'); });
  }, 100);

  // 保持游戏主循环实时运行（音频按真实 dt 调度）
  g.lastTs = 0;
  g.running = true;
  g.start();
  const startT = performance.now();
  while (performance.now() - startT < duration * 1000) await wait(200);
  clearInterval(timer);
  clearInterval(window.__mixTimer);
  try { g.running = false; } catch (e) {}
  try { g.input.channels[0] = { active: false, dx: 0, dy: 0, mag: 0, id: 0, touchId: null }; } catch (e) {}
  await wait(250);
  const rec = await window.__stopRec();
  return {
    rec,
    cues: window.__cues,
    mixLog: window.__mixLog,
    summary: {
      scene: g.scene, time: +now().toFixed(2),
      directorTime: g.director ? +g.director.time.toFixed(2) : null,
      runStarted, secondRun, secondStarted, bossSpawned, bossEnraged, bossDead, pausedOnce, resumedOnce,
      cueCount: window.__cues.length, errors: window.__cueErr || [],
    },
    audioState: g.sound.audioState(),
  };
}
"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    print(f"server {base}; recording {DURATION:.0f}s real-time ...", flush=True)
    result = None
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1, has_touch=True)
            page = ctx.new_page()
            page.set_default_timeout(240000)
            errs = []
            page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
            page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
            page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
            page.evaluate("async () => { const g = window.__game; g.running=false; try { await g.sound.ctx.resume(); } catch(e){} }")
            setup = page.evaluate(SETUP_JS)
            print("setup", setup, flush=True)
            res = page.evaluate(RUN_JS, DURATION)
            result = {**res, "errors": errs[:20], "setup": setup}
            ctx.close()
            browser.close()
    finally:
        try:
            srv.shutdown()
            srv.server_close()
        except Exception:
            pass

    webm = OUT / "three_min_recording.webm"
    webm.write_bytes(base64.b64decode(result["rec"]["b64"]))
    print("wrote", webm, webm.stat().st_size, "bytes", flush=True)
    # 转 mp3 便于播放，并统计音量
    mp3 = OUT / "three_min_recording.mp3"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(webm), "-vn", "-codec:a", "libmp3lame", "-b:a", "96k", str(mp3)], check=False)
    stats = {}
    try:
        with tempfile.TemporaryDirectory() as td:
            wav = pathlib.Path(td) / "rec.wav"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(webm), "-ac", "1", "-ar", "44100", str(wav)], check=True)
            import wave
            import numpy as np
            with wave.open(str(wav), "rb") as w:
                sr = w.getframerate(); n = w.getnframes()
                d = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768.0
            stats = {
                "durSec": round(len(d) / sr, 2), "sr": sr,
                "peak": round(float(np.max(np.abs(d))), 4),
                "rms": round(float(np.sqrt(np.mean(d ** 2))), 5),
                "clippedSamples": int(np.sum(np.abs(d) >= 0.999)),
            }
    except Exception as e:
        stats = {"error": str(e)}

    cues = result["cues"]
    mix = result["mixLog"]
    counts = {}
    for c in cues:
        counts[c["name"]] = counts.get(c["name"], 0) + 1
    themes = []
    last = None
    for m in mix:
        if m["theme"] != last:
            themes.append({"t": m["t"], "gt": m["gt"], "theme": m["theme"], "biome": m["biome"], "mix": m["mix"]})
            last = m["theme"]
    out = {
        "schema": "p22q-12-recording-v1",
        "viewport": [960, 540],
        "seed": "scan0",
        "quality": "low + 2D sea fallback",
        "durationSec": DURATION,
        "audio": {**stats, "webmBytes": webm.stat().st_size,
                  "mp3Bytes": mp3.stat().st_size if mp3.exists() else 0},
        "run": result["summary"],
        "audioState": result.get("audioState"),
        "errors": result["errors"],
        "cueCount": len(cues),
        "cueCounts": dict(sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))),
        "cues": cues,
        "themeTransitions": themes,
        "mixLog": mix,
    }
    (OUT / "three_min_cues.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"audio": stats, "run": result["summary"], "cueCount": len(cues),
                      "uniqueCues": len(counts), "themeTransitions": len(themes)}, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
