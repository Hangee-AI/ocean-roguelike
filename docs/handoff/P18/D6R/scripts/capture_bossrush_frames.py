#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-D6R 五王连拍：Boss Rush 一局内五个 Boss「登场 + 狂潮相位」各 1 帧（DRAFT）。

录制参数（固定值，可复现）：
  - 素材源：P18-B1 分支 `deliver/P18-B1 @ 1a5e87fab812a6e1e1e2d5ae751b4637192021a4`（含 B3）
  - 模式：海王试炼（boss_rush），一局连续打完五王（reef→ice→village→graveyard→trench）
  - 地图种子：`scan0`；预览参数 `?seed=scan0&tlm=off`，无调试叠层
  - 两套分辨率：1920×1080（960×540 CSS + dsf2）与 1080×1920（540×960 CSS + dsf2）；直接取 canvas PNG
  - 固定 dt=1/30s 逐帧推进；自动选卡（优先被动/辅助卡），固定走位与径向保持策略（见 BOT_JS）
  - 随机：页面加载前固定种子 PRNG 覆盖 Math.random；玩法随机流使用游戏自身种子
  - 录制点：
      1) 登场：Boss `state=rise` 且 `spawnT>=0.50`（HUD 登场演出卡：名字/绰号/cue/WARNING 横带）
      2) 狂潮相位：`boss.tide=true`、`state=telegraph`、`attack=def.tideMove` 且 `timer≈0.68–0.85*telegraphDur`
         （招式刚显形即抓帧，保证顶部「狂潮相位 · …」横幅未被后续随机事件横幅覆盖）
         （画面同时含顶部狂潮横幅、Boss 血条「狂潮相位」、招式名与真实预警扇区/弹道）
  - 隐藏：仅注入 CSS 隐藏 preview.html 的 `#hud` 开发水印；不截浏览器窗口/地址栏
  - 顶部横幅避让：P18-B1 的第 38s pacing 事件横幅「海面躁动 · 援军入湾」会恰好在第 4 王（沉船缝合怪）
    狂潮相位时覆盖「狂潮相位 · 五线舷炮与锚落…」横幅；录制时仅忽略这一条无关 pacing 横幅（不改玩法/刷鱼/数值）。

用法：
  git worktree add --detach /tmp/wt_b1 1a5e87fab812a6e1e1e2d5ae751b4637192021a4
  python3 docs/handoff/P18/D6R/scripts/capture_bossrush_frames.py --repo /tmp/wt_b1
"""
from __future__ import annotations

import argparse
import functools
import hashlib
import http.server
import json
import os
import pathlib
import re
import socketserver
import subprocess
import threading
import time
import urllib.parse
from datetime import datetime, timezone, timedelta

from PIL import Image  # type: ignore
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
TZ = timezone(timedelta(hours=8))
SRC_COMMIT = "1a5e87fab812a6e1e1e2d5ae751b4637192021a4"
DATE_TAG = "20261217"

BOT_JS = r"""
window.__BR2 = {
  pick(g) {
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    const p = g.players[g.levelup.playerId ?? 0] || g.players[0];
    const pref = { sail: 0, compass: 1, net: 2, keel: 3, draught: 4, loader: 5, broadside: 20, lightning: 21, lantern: 22 };
    let best = -1, br = 999;
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i];
      if (!c || c.picked) continue;
      if (g.levelup.pickedSet && g.levelup.pickedSet.has(i)) continue;
      if (g._choiceLegal && !g._choiceLegal(p, c)) continue;
      const id = c.id || c.kind || '';
      const r = pref[id] !== undefined ? pref[id] : (c.evolve ? 0.5 : 10);
      if (r < br) { br = r; best = i; }
    }
    if (best < 0) return false;
    g._pickChoice(best);
    return true;
  },
  pickAll(g) {
    let n = 0;
    while (g.levelup && g.levelup.active && n < 10) { if (!this.pick(g)) break; n++; }
  },
  steer(g, p, dx, dy, mag = 1) {
    const m = Math.hypot(dx, dy) || 1;
    if (m < 1e-6) {
      g.input.channels[0] = { active: false, dx: 0, dy: 0, mag: 0, id: 0, touchId: null };
      return;
    }
    g.input.channels[0] = { active: true, dx: dx / m, dy: dy / m, mag, id: 0, touchId: null };
  },
  start() {
    const g = window.__game;
    if (g.scene !== 'menu') g._toMenu();
    const mi = g.menu.modes.findIndex((m) => m.id === 'boss_rush');
    g.menu.selectedMode = mi >= 0 ? mi : -1;
    g.startRun();
    if (g._pendingStart) {
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false;
      g._startRunNow();
    }
    g.sound.update = () => {};
    g.sound.play = () => {};
    return { mode: g.mode.id, seed: g.seed };
  },
  tick(g) {
    // 返回 false 表示本循环仅关升级面板、不推进一帧（与 B1 探针同口径）
    if (g.levelup && g.levelup.active) { this.pickAll(g); return false; }
    const p = g.players[0], s = p.ship, b = g.boss, c = g.mapGen.map.center;
    if (p && !p.wreck) {
      const bActive = !!(b && b.active && !b.killed && b.def);
      let mode = 'center';
      if (bActive) {
        const bd = Math.hypot(b.x - s.x, b.y - s.y);
        if (!this.doneEntry[b.type]) {
          if (bd > 310) mode = 'approach'; else mode = 'away';
        } else if (!this.doneTide[b.type]) {
          if (b.tide) { if (bd > 260) mode = 'approach'; else mode = 'away'; }
          else { if (bd > 310) mode = 'approach'; else mode = 'away'; }
        } else mode = 'attack';
        if (mode === 'approach' || mode === 'attack') this.steer(g, p, b.x - s.x, b.y - s.y);
        else if (mode === 'away') this.steer(g, p, s.x - b.x, s.y - b.y);
      } else {
        const cd = Math.hypot(s.x - c.x, s.y - c.y);
        if (cd > 60) this.steer(g, p, c.x - s.x, c.y - s.y);
        else this.steer(g, p, 0, 0, 0);
      }
    }
    if (!g.finished) g.update(1 / 30);
    return true;
  },
  async postPng(blob, url) {
    const r = await fetch(url, { method: 'POST', body: blob });
    if (!r.ok) throw new Error('post failed ' + r.status);
  },
  async run(maxFrames, prefix, folder, dateTag, src7) {
    const g = window.__game;
    this.doneEntry = {}; this.doneTide = {};
    const shots = [];
    const g0 = this.start();
    // 仅忽略与 Boss 狂潮无关的 pacing 横幅，避免覆盖第 4 王狂潮提示；玩法更新不变
    if (g.hud && g.hud.onEvent && !g.hud.__pacingFilter) {
      const orig = g.hud.onEvent.bind(g.hud);
      g.hud.onEvent = (e) => {
        if (e && e.type === 'banner' && String(e.text || '').indexOf('海面躁动') >= 0) return;
        return orig(e);
      };
      g.hud.__pacingFilter = true;
    }
    const order = ['reef', 'ice', 'village', 'graveyard', 'trench'];
    const names = { reef: 'reef', ice: 'ice', village: 'village', graveyard: 'graveyard', trench: 'trench' };
    for (let f = 0; f < maxFrames; f++) {
      if (g.finished) break;
      if (!this.tick(g)) continue;
      const b = g.boss;
      if (!(b && b.active && !b.killed && b.def)) continue;
      const type = b.type;
      let kind = null;
      if (!this.doneEntry[type] && b.state === 'rise' && b.spawnT >= 0.50) {
        this.doneEntry[type] = true; kind = 'entry';
      } else if (this.doneEntry[type] && !this.doneTide[type] && b.tide && b.state === 'telegraph'
                 && b.attack === b.def.tideMove && b.timer <= b.telegraphDur * 0.85 && b.timer >= b.telegraphDur * 0.68) {
        this.doneTide[type] = true; kind = 'tide';
      }
      if (!kind) continue;
      const s = g.players[0].ship;
      const meta = {
        kind, type, t: +g.director.time.toFixed(3), state: b.state, spawnT: +b.spawnT.toFixed(3),
        tide: !!b.tide, attack: b.attack, moveName: (b.def.moves[b.attack] || {}).name || b.attack,
        hp: +b.hp.toFixed(1), maxHp: b.maxHp, cleared: g._b1.cleared,
        bossName: b.def.name, intro: g.hud.bossIntro ? { mode: g.hud.bossIntro.mode, t: +g.hud.bossIntro.t.toFixed(2), name: g.hud.bossIntro.name } : null,
        banner: g.hud.banner ? { text: g.hud.banner.text, t: +g.hud.banner.t.toFixed(2) } : null,
        dist: +Math.hypot(b.x - s.x, b.y - s.y).toFixed(0),
        shipHp: +s.hp.toFixed(1),
      };
      const shotNo = kind === 'entry' ? 'SC-04' : 'SC-05';
      const fname = `${prefix}_${shotNo}_${names[type]}-${kind}_${g.canvas.width}x${g.canvas.height}_${src7}_${dateTag}_v01_DRAFT.png`;
      const rngState = window.__rng.get();
      g.render();
      window.__rng.set(rngState); // 截帧渲染消耗的随机数不回流到后续玩法流
      const blob = await new Promise((res) => g.canvas.toBlob(res, 'image/png'));
      await this.postPng(blob, `/__frame?dir=${encodeURIComponent(folder)}&name=${encodeURIComponent(fname)}`);
      meta.file = fname;
      shots.push(meta);
    }
    const p = g.players[0];
    return {
      info: g0, shots,
      finished: g.finished, win: !!(g._pending && g._pending.win), cleared: g._b1 ? g._b1.cleared : null,
      t: +g.director.time.toFixed(2), level: p.level, shipHp: +p.ship.hp.toFixed(1),
      order, expectedOrder: order,
      errors: (document.getElementById('__err') || {}).textContent || '',
    };
  },
};
"""

INIT_JS = "window.__rng = (()=>{let s=123456789; return {next(){s=(s*1664525+1013904223)>>>0; return s/4294967296;}, get(){return s;}, set(v){s=v;}};})(); window.Math.random = () => window.__rng.next();"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):  # noqa: A003
        pass

    def do_POST(self):  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(parsed.query)
        folder = (q.get("dir") or [""])[0]
        name = (q.get("name") or [""])[0]
        if not folder or not name or ".." in folder or ".." in name or not re.fullmatch(r"[A-Za-z0-9_./-]+", folder) or not re.fullmatch(r"[A-Za-z0-9_.-]+", name):
            self.send_error(400, "bad path")
            return
        n = int(self.headers.get("Content-Length") or 0)
        data = self.rfile.read(n) if n > 0 else b""
        root = pathlib.Path(self.server.frame_root)  # type: ignore[attr-defined]
        dest = root / folder / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        self.send_response(200)
        self.send_header("Content-Length", "2")
        self.end_headers()
        self.wfile.write(b"ok")


class ThreadedServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def find_chrome():
    env = os.environ.get("CHROME_PATH")
    cands = [env] if env else []
    cands += ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]
    for c in cands:
        if c and pathlib.Path(c).exists():
            return c
    return None


def sha256_file(path: pathlib.Path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True, help="P18-B1 worktree 路径（1a5e87f）")
    ap.add_argument("--out", default=None, help="交付根目录（默认 docs/handoff/P18/D6R）")
    args = ap.parse_args()

    repo = pathlib.Path(args.repo).resolve()
    out_root = pathlib.Path(args.out).resolve() if args.out else (ROOT / "docs/handoff/P18/D6R")
    frames_root = out_root / "frames/bossrush"
    (frames_root / "1920x1080").mkdir(parents=True, exist_ok=True)
    (frames_root / "1080x1920").mkdir(parents=True, exist_ok=True)
    try:
        commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip()
    except Exception:
        commit = "unknown"
    if commit != SRC_COMMIT:
        print(f"[warn] 源 worktree HEAD={commit}，预期 {SRC_COMMIT}")

    handler = functools.partial(QuietHandler, directory=str(repo))
    httpd = ThreadedServer(("127.0.0.1", 0), handler)
    httpd.frame_root = str(frames_root)  # type: ignore[attr-defined]
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    chrome = find_chrome()
    launch_kwargs = {"headless": True, "args": ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]}
    if chrome:
        launch_kwargs["executable_path"] = chrome

    views = [
        ("1920x1080", 960, 540, 2, "1920x1080"),
        ("1080x1920", 540, 960, 2, "1080x1920"),
    ]
    out = {
        "task": "P18-D6R",
        "status": "DRAFT",
        "source_commit": commit,
        "seed": "scan0",
        "mode": "boss_rush",
        "recording": {
            "dt": "1/30", "fps": 30,
            "views": {"1920x1080": "960x540 CSS + dsf2", "1080x1920": "540x960 CSS + dsf2"},
            "input": "fixed radial-hold/approach bot + auto-pick (prefers passive/utility cards)",
            "random": "Math.random fixed-seed PRNG override before page load",
            "ui": "preview #hud hidden via CSS; canvas PNG captured directly (no browser chrome)",
        },
        "runs": [],
        "errors": [],
    }
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(**launch_kwargs)
            for tag, w, h, dsf, folder in views:
                ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=dsf)
                page = ctx.new_page()
                page.set_default_timeout(240000)
                errs = []
                page.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))
                page.on("console", lambda m: errs.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
                page.add_init_script(INIT_JS)
                page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load", timeout=120000)
                page.wait_for_function("() => window.__game && window.__game._worldReady", timeout=90000)
                page.add_style_tag(content="#hud{display:none!important}")
                page.evaluate("() => { const g = window.__game; g.running = false; g.sound.update = () => {}; g.sound.play = () => {}; }")
                page.evaluate(BOT_JS)
                t0 = time.time()
                rec = page.evaluate("(a) => window.__BR2.run(20000, a.prefix, a.folder, a.date, a.src7)", {"prefix": "ncgf_p18d6r_src", "folder": folder, "date": DATE_TAG, "src7": SRC_COMMIT[:7]})
                rec["seconds"] = round(time.time() - t0, 1)
                rec["errors"] = errs + ([rec["errors"]] if rec.get("errors") else [])
                ctx.close()
                # verify 10 frames, order, names, dims, sha
                shots = rec["shots"]
                expected = [(t, k) for t in ["reef", "ice", "village", "graveyard", "trench"] for k in ["entry", "tide"]]
                got = [(s["type"], s["kind"]) for s in shots]
                if got != expected:
                    out["errors"].append(f"[{tag}] shots order mismatch: {got}")
                if rec["errors"]:
                    out["errors"].extend([f"[{tag}] {e}" for e in rec["errors"]])
                if not rec.get("win") or rec.get("cleared") != 5:
                    out["errors"].append(f"[{tag}] run not win/cleared=5: win={rec.get('win')} cleared={rec.get('cleared')}")
                for s in shots:
                    fp = frames_root / folder / s["file"]
                    if not fp.exists():
                        out["errors"].append(f"[{tag}] missing frame {s['file']}")
                        continue
                    with Image.open(fp) as im:
                        if im.size != (w * dsf, h * dsf):
                            out["errors"].append(f"[{tag}] size {im.size} for {s['file']}")
                    s["path"] = str(fp.relative_to(out_root))
                    s["width"] = w * dsf
                    s["height"] = h * dsf
                    s["bytes"] = fp.stat().st_size
                    s["sha256"] = sha256_file(fp)
                out["runs"].append({
                    "view": tag, "folder": folder, "canvas": [w * dsf, h * dsf],
                    "seconds": rec["seconds"], "finished": rec["finished"], "win": rec["win"],
                    "cleared": rec["cleared"], "t": rec["t"], "level": rec["level"],
                    "shipHp": rec["shipHp"], "shots": shots,
                })
                print(f"[boss] {tag} shots={len(shots)} win={rec['win']} t={rec['t']} ({rec['seconds']}s)", flush=True)
            browser.close()
    finally:
        httpd.shutdown()

    out["captured_at"] = datetime.now(TZ).isoformat(timespec="seconds")
    man = frames_root / "bossrush_frames_manifest.json"
    man.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[boss] manifest -> {man} errors={len(out['errors'])}")
    if out["errors"]:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
