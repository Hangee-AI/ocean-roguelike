#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E5 录屏/截图矩阵（浏览器实拍；真机录屏仍需 AppID/真机，见 REPORT）。

做法：用真实游戏循环 render() 逐帧输出 canvas 帧（12fps × 2s=24 帧），
再以 ffmpeg 合成 VP8 webm，并从动作中段取一张 JPG 静帧。
相比实时录屏：无头 SwiftShader 只有 1~4fps，会把 2 秒片段拉成 60 秒；
逐帧采样保证同机同视口同风格路径下新旧片段帧数一致、可复跑。

用法：
  python3 tools/perf/p18_e5_capture.py --root . --tag new --out-dir docs/handoff/p18-e5/matrix
  python3 tools/perf/p18_e5_capture.py --root /workspace/baseline-e5 --tag old --out-dir ...

产出（每项一段 2.0~2.2s webm + 一张 jpg 静帧）：
  5 图 / 5 BOSS / 进化 / 升级 / 结算 / 色弱 / 低特效。
"""
from __future__ import annotations
import argparse
import base64
import json
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from playwright.sync_api import sync_playwright

ITEMS = [
    ("map-lagoon", "map", {"style": "lagoon", "dur": 2.0, "still": 0.68}),
    ("map-strait", "map", {"style": "strait", "dur": 2.0, "still": 0.68}),
    ("map-isles", "map", {"style": "isles", "dur": 2.0, "still": 0.68}),
    ("map-abyss", "map", {"style": "abyss", "dur": 2.0, "still": 0.68}),
    ("map-vortex", "map", {"style": "vortex", "dur": 2.0, "still": 0.68}),
    ("boss-reef", "boss", {"style": "lagoon", "dur": 2.2, "still": 0.72}),
    ("boss-ice", "boss", {"style": "strait", "dur": 2.2, "still": 0.72}),
    ("boss-village", "boss", {"style": "isles", "dur": 2.2, "still": 0.72}),
    ("boss-graveyard", "boss", {"style": "abyss", "dur": 2.2, "still": 0.72}),
    ("boss-trench", "boss", {"style": "vortex", "dur": 2.2, "still": 0.72}),
    ("evolve", "evolve", {"style": "lagoon", "dur": 2.2, "still": 0.42}),
    ("levelup", "levelup", {"style": "lagoon", "dur": 2.0, "pickAt": 1.5, "still": 0.38}),
    ("result", "result", {"style": "lagoon", "dur": 2.0, "still": 0.78}),
    ("colorblind", "colorblind", {"style": "lagoon", "dur": 2.2, "still": 0.72, "hits": True}),
    ("lowfx", "lowfx", {"style": "lagoon", "dur": 2.2, "still": 0.4, "hits": True}),
    ("unlock", "unlock", {"style": "lagoon", "dur": 1.4, "still": 0.42}),
]

HELPER_JS = r"""
(() => {
  const G = () => window.__game;
  function waitPump(g) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(40);
  }
  function switchStyle(style, seed) {
    const g = G();
    if (g.scene !== 'menu' && g._toMenu) g._toMenu();
    g._worldStyle = style;
    g.seed = seed || ('e5-' + style);
    g._worldReady = false;
    g._bake = null;
    g._wtJob = null;
    g._ensureWorld();
    waitPump(g);
  }
  function startRun(style, seed) {
    const g = G();
    if (style) switchStyle(style, seed);
    g.menu.showCodex = false;
    const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
    if (mi >= 0) g.menu.selectedMode = mi;
    const si = g.menu.ships.findIndex((s) => s.id === 'sail');
    if (si >= 0) g.menu.selectedShip = si;
    g._introSeen = new Set(['lagoon', 'strait', 'isles', 'abyss', 'vortex']);
    g.startRun();
    if (g._pendingStart) { waitPump(g); g._pendingStart = false; g._startRunNow(); }
    if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
    const p = g.players[0];
    p.ship.invincible = 9999;
    return p;
  }
  function nearCombat(g, p, n = 7) {
    const fs = (g.fishSchool && g.fishSchool.fishes) || [];
    for (let i = 0; i < Math.min(n, fs.length); i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      fs[i].x = p.ship.x + Math.cos(a) * (70 + (i % 3) * 26);
      fs[i].y = p.ship.y + Math.sin(a) * (58 + (i % 2) * 20);
    }
  }
  function step(g, p, n, dt = 1 / 60) {
    for (let i = 0; i < n; i++) {
      if (g.levelup && g.levelup.active) { g._pickChoice(0); continue; }
      p.ship.invincible = 999;
      g.update(dt);
    }
  }
  window.__E5 = {
    setup(kind, opts) {
      const g = G();
      // 旧基线没有 reduceFx 字段：低特效对照项用 ?tier=low 加载
      if (g.settings && g.settings.data && g.settings.data.reduceFx !== undefined && opts.lowTierShowcase) {
        g.settings.set('reduceFx', true);
        g.settings.set('reduceShake', true);
      }
      if (kind === 'unlock') {
        // 船坞解锁转场：给足遗物，点一个可买节点；新版有底部解锁横幅，旧版只有行内提示
        const g2 = G();
        g2._toMenu && g2.scene !== 'menu' && g2._toMenu();
        g2.scene = 'menu';
        g2.meta.relics = 0;
        g2.meta.addRelics(9999);
        g2.menu.showCodex = false;
        g2.menu.showShipyard = true;
        if (!g2.menu._yardRows || !g2.menu._yardRows.length) {
          if (g2.menu._layoutYard) g2.menu._layoutYard();
        }
        g2.render();
        const rows = g2.menu._yardRows || [];
        const row = rows.find((r) => !g2.meta.isMax(r.id) && g2.meta.cost(r.id) <= g2.meta.relics) || rows[0];
        if (row) g2.menu.onTap(row.x + row.w / 2, row.y + row.h / 2);
        return { toast: g2.menu && g2.menu._unlockToast ? g2.menu._unlockToast.text : null,
                 msg: g2.menu ? g2.menu._yardMsg : null };
      }
      const p0 = startRun(opts.style, null);
      if (kind === 'map') {
        p0.ship.setStage(2, { silent: true });
        p0.weapons.broadside = 2; if (p0.cannon) p0.cannon.setLevel(2);
        p0.weapons.lightning = 1; if (p0.lightning && p0.lightning.setLevel) p0.lightning.setLevel(1);
        const m = g.mapGen.map, fx = m.fx || {};
        let pt = null, ox = 0, oy = 0;
        if (opts.style === 'lagoon' && fx.gardens && fx.gardens.length) pt = fx.gardens[0];
        else if (opts.style === 'strait' && fx.gates && fx.gates.length) pt = fx.gates[0];
        else if (opts.style === 'isles' && fx.village) pt = fx.village;
        else if (opts.style === 'abyss' && fx.wrecks && fx.wrecks.length) pt = fx.wrecks[0];
        else if (opts.style === 'vortex' && fx.trench) { pt = fx.trench; ox = fx.trench.r1 * 0.72; }
        if (!pt) pt = m.center;
        p0.ship.x = pt.x + ox; p0.ship.y = pt.y + oy + 30;
        g.camera.x = p0.ship.x - g.camera.viewW / 2;
        g.camera.y = p0.ship.y - g.camera.viewH / 2;
        g.camera._clamp && g.camera._clamp();
        nearCombat(g, p0, 3);
        step(g, p0, 20);
        return { style: opts.style, map: m.styleId, boss: null };
      }
      if (kind === 'boss') {
        p0.ship.setStage(2, { silent: true });
        const c = g.mapGen.map.center;
        p0.ship.x = c.x - 230; p0.ship.y = c.y + 80;
        g.camera.x = p0.ship.x - g.camera.viewW / 2;
        g.camera.y = p0.ship.y - g.camera.viewH / 2;
        g.director.time = 165.2;
        g.boss._events = g.events;
        g.boss.spawn({ x: c.x, y: c.y });
        step(g, p0, 14);
        return { style: opts.style, map: g.mapGen.map.styleId, boss: g.boss.type, bossState: g.boss.state };
      }
      if (kind === 'evolve') {
        p0.ship.setStage(2, { silent: true });
        p0.weapons.broadside = 5; if (p0.cannon) p0.cannon.setLevel(5);
        p0.weapons.sail = 3;
        g.director.time = 89.5;
        nearCombat(g, p0, 6);
        step(g, p0, 12);
        g._evolve(p0, 'broadside');
        return { style: opts.style, dur: 1.8 };
      }
      if (kind === 'levelup') {
        p0.ship.setStage(2, { silent: true });
        p0.weapons.broadside = 2; if (p0.cannon) p0.cannon.setLevel(2);
        p0.weapons.sail = 2; p0.weapons.lightning = 1; p0.weapons.compass = 1;
        p0.level = 5; p0.pendingLevels = 1; g._pendingLevels = 1;
        g._openChoices(p0);
        return { style: opts.style, active: !!(g.levelup && g.levelup.active) };
      }
      if (kind === 'result') {
        p0.kills = 128; p0.level = 9; p0.weapons.broadside = 5; p0.weapons.sail = 5;
        g.director.totalKills = 128; g.director.time = 180;
        g._firstEvoAt = 90.2; g._levelMarks = [18.1, 38.5, 62.0, 89.8];
        g._pending = null;
        if (!g.finished) g._finishRun(true);
        return { style: opts.style, scene: g.scene, result: !!(g.result && g.result.active) };
      }
      if (kind === 'colorblind' || kind === 'lowfx') {
        if (kind === 'colorblind' && g.settings) g.settings.set('colorblind', true);
        p0.ship.setStage(2, { silent: true });
        p0.weapons.broadside = 3; if (p0.cannon) p0.cannon.setLevel(3);
        p0.weapons.lightning = 2; if (p0.lightning && p0.lightning.setLevel) p0.lightning.setLevel(2);
        nearCombat(g, p0, 7);
        step(g, p0, 20);
        if (kind === 'lowfx' && g.vfx) {
          g.vfx.evolveBurst(p0.ship.x, p0.ship.y);
          g.vfx.boom(p0.ship.x + 74, p0.ship.y + 16, 1.4, 'mine');
          g.vfx.splash(p0.ship.x - 60, p0.ship.y + 30, 1.2);
        }
        return { style: opts.style, colorblind: !!(g.settings && g.settings.colorblind),
                 reduceFx: !!(g.settings && g.settings.reduceFx) };
      }
      return {};
    },
    // 逐帧采样：12fps，返回 JPEG data URL 数组（同时保证新旧机/同视口/同路径）
    capture(seconds, opts = {}) {
      const g = G();
      const fps = 12;
      const frames = Math.max(12, Math.round(seconds * fps));
      const dt = 1 / fps;
      const pickFrame = opts.pickAt ? Math.round(opts.pickAt * fps) : -1;
      const out = [];
      for (let i = 0; i < frames; i++) {
        if (pickFrame >= 0 && i === pickFrame && g.levelup && g.levelup.active) g._pickChoice(0);
        const p = g.players && g.players[0];
        if (p && g.scene === 'game') p.ship.invincible = 999;
        if (opts.hits && p && i % 5 === 0) {
          const a = i * 0.9;
          g.hud.onEvent({ type: 'hit', x: p.ship.x + Math.cos(a) * 48, y: p.ship.y + Math.sin(a) * 34,
                          damage: i % 10 === 0 ? 45 : 12, crit: i % 10 === 0, src: 'broadside', playerId: 0 });
          g.hud.onEvent({ type: 'shipHit', x: p.ship.x, y: p.ship.y, damage: 8, playerId: 0 });
        }
        g.update(dt);
        g.render();
        out.push(g.canvas.toDataURL('image/jpeg', 0.78));
      }
      return { frames: out, scene: g.scene, err: (document.getElementById('__err') || {}).textContent || '' };
    },
  };
})();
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
    ap.add_argument("--tag", default="new")
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--seed", default="scan0")
    ap.add_argument("--only", default="", help="逗号分隔只抓指定项（保留已有 manifest 项）")
    args = ap.parse_args()
    only = {x.strip() for x in args.only.split(",") if x.strip()}
    root = pathlib.Path(args.root).resolve()
    out_dir = pathlib.Path(args.out_dir)
    clips_dir = out_dir / "clips"
    stills_dir = out_dir / "stills"
    clips_dir.mkdir(parents=True, exist_ok=True)
    stills_dir.mkdir(parents=True, exist_ok=True)
    srv, base = start_server(root)
    mf = out_dir / f"manifest-{args.tag}.json"
    manifest = {"tag": args.tag, "root": str(root), "items": {}}
    if only and mf.exists():
        try:
            manifest = json.loads(mf.read_text(encoding="utf-8"))
            manifest["root"] = str(root)
        except Exception:
            pass
    tmp_root = pathlib.Path(tempfile.mkdtemp(prefix=f"e5cap-{args.tag}-"))
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                channel="chrome", headless=True, args=["--js-flags=--expose-gc"],
            )
            for name, kind, opts in ITEMS:
                if only and name not in only:
                    continue
                extra = "&tier=low" if (kind == "lowfx" and args.tag == "old") else ""
                ctx = browser.new_context(viewport={"width": 960, "height": 540})
                page = ctx.new_page()
                page.set_default_timeout(180_000)
                errs = []
                page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
                page.on("response", lambda r: errs.append(("http", r.status, r.url)) if r.status >= 400 else None)
                page.add_init_script("window.__t0 = performance.now();")
                page.goto(f"{base}?seed={args.seed}&tlm=off{extra}", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=120_000)
                page.evaluate("window.__game.running = false")
                page.evaluate(HELPER_JS)
                setup = page.evaluate("(a) => window.__E5.setup(a.kind, a.opts)",
                                      {"kind": kind, "opts": dict(opts, lowTierShowcase=(kind == "lowfx"))})
                captured = page.evaluate(
                    "(a) => window.__E5.capture(a.dur, {pickAt: a.pickAt || 0, hits: !!a.hits})",
                    {"dur": opts["dur"], "pickAt": opts.get("pickAt"), "hits": opts.get("hits")})
                frames = captured["frames"]
                fdir = tmp_root / name
                fdir.mkdir(parents=True, exist_ok=True)
                for i, url in enumerate(frames):
                    b64 = url.split(",", 1)[1]
                    (fdir / f"f{i:04d}.jpg").write_bytes(base64.b64decode(b64))
                clip = clips_dir / f"{args.tag}-{name}.webm"
                subprocess.run(
                    ["ffmpeg", "-y", "-framerate", "12", "-i", str(fdir / "f%04d.jpg"),
                     "-c:v", "libvpx", "-crf", "33", "-b:v", "500k", "-pix_fmt", "yuv420p", str(clip)],
                    check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                )
                mid = frames[min(len(frames) - 1, int(len(frames) * opts.get("still", 0.66)))]
                still = stills_dir / f"{args.tag}-{name}.jpg"
                still.write_bytes(base64.b64decode(mid.split(",", 1)[1]))
                manifest["items"][name] = {
                    "kind": kind, "durationSec": opts["dur"], "frames": len(frames),
                    "clip": str(clip.relative_to(out_dir)),
                    "still": str(still.relative_to(out_dir)),
                    "setup": setup, "scene": captured["scene"],
                    "errOverlay": captured["err"], "errs": errs[:3],
                    "sizeBytes": clip.stat().st_size,
                }
                print(f"[{args.tag}] {name}: {setup} frames={len(frames)} "
                      f"clip={clip.stat().st_size//1024}KB errs={len(errs)}")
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
        shutil.rmtree(tmp_root, ignore_errors=True)
    mf.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote", mf)


if __name__ == "__main__":
    main()
