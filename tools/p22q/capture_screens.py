#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q05/Q04 截图与首局流程采集（preview.html，真实渲染）。
用法：
  python3 tools/p22q/capture_screens.py --root . --out docs/review/p22q/05 --prefix after
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import os
import shutil
import socket
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parents[2]
VIEW = {"width": 960, "height": 540}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server(root: pathlib.Path):
    for _ in range(30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        handler = functools.partial(Quiet, directory=str(root))
        srv = QuietServer(("127.0.0.1", port), handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv, f"http://127.0.0.1:{port}"
    raise RuntimeError("no port")


def launch(pw):
    errs = []
    cands = []
    for env in ("PW_CHROME", "CHROME_PATH", "PUPPETEER_EXECUTABLE_PATH"):
        v = os.environ.get(env)
        if v and os.path.isfile(v):
            cands.append(v)
    for name in ("google-chrome", "chromium", "google-chrome-stable", "chromium-browser"):
        exe = shutil.which(name)
        if exe and os.path.realpath(exe) not in cands:
            cands.append(os.path.realpath(exe))
    for p in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium",
              "/usr/local/bin/google-chrome"):
        if os.path.isfile(p) and p not in cands:
            cands.append(p)
    for exe in cands:
        try:
            return pw.chromium.launch(executable_path=exe, headless=True,
                                      args=["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc"])
        except Exception as e:
            errs.append(f"{exe}: {str(e)[:100]}")
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


COMMON = r"""
async () => {
  const g = window.__game;
  g.running = false;
  try { await document.fonts.ready; } catch (e) {}
  try { await Promise.all([document.fonts.load('700 24px "NuChao Serif"'), document.fonts.load('13px "NuChao Sans"')]); } catch (e) {}
  try { g.images.ensureIcons && g.images.ensureIcons(); } catch (e) {}
  try { g.images.ensureExtra && g.images.ensureExtra(); } catch (e) {}
  try { if (g.images.ensureP20) { const atlas = await g.images.ensureP20(); if (atlas) await atlas.preload(); } } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 5000) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    if (!imgs.some((im) => im && !im.__ready)) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  g.sound.update = () => {};
  g.sound.play = () => {};
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.menu) { g.menu.time = 4; g.menu.bg && (g.menu.bg._artAt = 0); }
  return true;
}
"""


def open_preview(browser, base, viewport=VIEW, fresh=True, video_dir=None):
    kw = {"viewport": viewport, "device_scale_factor": 1, "has_touch": True}
    if video_dir:
        kw["record_video_dir"] = str(video_dir)
        kw["record_video_size"] = viewport
    ctx = browser.new_context(**kw)
    page = ctx.new_page()
    page.set_default_timeout(120000)
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.add_style_tag(content="#hud,#__err{display:none!important}")
    page.evaluate(COMMON)
    if fresh:
        page.evaluate("() => { try { localStorage.clear(); } catch(e){} }")
    return ctx, page, errs


def shot(page, path: pathlib.Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(path), full_page=False)
    return str(path)


def force_levelup(page, fork=False):
    page.evaluate(r"""(fork) => {
      const g = window.__game, p = g.players[0];
      if (g.scene !== 'game') { return 'not-game'; }
      for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
      if (fork) { p.weapons.broadside = 3; p.weapons.sail = 1; p.weapons.lightning = 2; p.weapons.compass = 1; }
      else { p.weapons.broadside = 1; p.weapons.sail = 0; }
      if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(fork ? 2 : 1);
      p.pendingLevels = 0; g._pendingLevels = 0;
      g._openingCard = true; p._growthSeq = 90; p._encounterDue = false; p._evoPityUsed = true;
      p._evoPityPending = false; p._evoPityLast = null;
      g.director.time = 70;
      if (g.levelup && g.levelup.active) g.levelup._hardClose();
      p.pendingLevels = 1; g._pendingLevels = 1;
      g._openChoices(p);
      g.levelup.gate = 0; g.levelup.time = 2;
      g.fade = 0; g.slowmo = 0; g.hitstop = 0;
      if (g.hud) { g.hud.banner = null; }
      g.render(); g.render();
      return {
        active: !!g.levelup.active,
        ids: (g.levelup.choices || []).map((c) => c.id),
        hints: (g.levelup.choices || []).map((c) => g.levelup._evoHintFor ? g.levelup._evoHintFor(c, g.levelup._kindOf(c)).text : ''),
        views: (g.levelup.choices || []).map((c) => g.levelup._cardView(c)),
        violations: (g.levelup.cardSpec && g.levelup.cardSpec.violations) || [],
      };
    }""", fork)
    return page.evaluate("""() => {
      const g = window.__game, lv = g.levelup;
      return { choices: (lv.choices||[]).map(c => ({id:c.id, title:c.title, rule:c.rule, desc:c.desc, level:c.level, evolve:!!c.evolve, branch:!!c.branch})),
        violations: lv.cardSpec && lv.cardSpec.violations || [] };
    }""")


def capture_root(browser, base, out_dir: pathlib.Path, prefix: str):
    out_dir.mkdir(parents=True, exist_ok=True)
    info = {"shots": {}, "flow": {}, "levelup": {}}
    # 1) menu / prep / first-run flow with fresh storage
    ctx, page, errs = open_preview(browser, base, video_dir=out_dir / "_vid")
    page.evaluate("() => { const g = window.__game; g._toMenu(); g.menu._closeModals && g.menu._closeModals(); g.menu.time = 4; g.render(); g.render(); }")
    info["shots"]["menu"] = shot(page, out_dir / f"{prefix}_menu_960x540.png")

    # click menu start button
    b = page.evaluate("""() => {
      const g = window.__game;
      const btn = g.menu.buttons.find((x) => x.id === 'start');
      return btn ? { x: btn.x + btn.w / 2, y: btn.y + btn.h / 2 } : null;
    }""")
    t0 = time.time()
    if b:
        page.mouse.click(b["x"], b["y"])
        page.wait_for_function("window.__game.menu.showPrep === true", timeout=5000)
    prep_ms = round((time.time() - t0) * 1000, 1)
    page.evaluate("() => { window.__game.menu.time = 3; window.__game.render(); window.__game.render(); }")
    info["shots"]["prep"] = shot(page, out_dir / f"{prefix}_prep_960x540.png")

    # click prep confirm
    go = page.evaluate("""() => {
      const g = window.__game; const r = g.menu._prepGo;
      return r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : null;
    }""")
    t1 = time.time()
    if go:
        page.mouse.click(go["x"], go["y"])
    page.wait_for_function("() => { const g = window.__game; return g.scene === 'game' && g._worldReady && g.input && g.input.enabled; }", timeout=30000)
    sail_ms = round((time.time() - t1) * 1000, 1)
    info["flow"] = {"clicks_to_control": 2, "prep_ms": prep_ms, "sail_ms": sail_ms, "total_ms": round((time.time() - t0) * 1000, 1),
                    "tutorial_active": page.evaluate("() => !!(window.__game.onboarding && window.__game.onboarding.active)")}

    # hook banners & advance world 19s quickly, capturing at 3/6/18
    page.evaluate("""() => {
      const g = window.__game;
      window.__banners = [];
      const orig = g.hud.onEvent.bind(g.hud);
      g.hud.onEvent = (e) => { if (e && e.type === 'banner') window.__banners.push({ t: +(g.director.time||0).toFixed(2), text: e.text, tipKey: e.tipKey || null }); return orig(e); };
    }""")
    def advance(target):
        page.evaluate("""(t) => {
          const g = window.__game;
          let guard = 0;
          while (g.director.time < t && guard++ < 4000) {
            if (g.levelup && g.levelup.active) { g.levelup._hardClose(); const p=g.players[0]; p.pendingLevels=0; g._pendingLevels=0; }
            g.update(1 / 30);
          }
          g.fade = 0; g.render(); g.render();
        }""", target)
    advance(3.0)
    info["shots"]["run_3s"] = shot(page, out_dir / f"{prefix}_run_3s_960x540.png")
    advance(6.4)
    info["shots"]["tip_6s"] = shot(page, out_dir / f"{prefix}_tip_6s_960x540.png")
    advance(18.4)
    info["shots"]["tip_18s"] = shot(page, out_dir / f"{prefix}_tip_18s_960x540.png")
    info["flow"]["banners"] = page.evaluate("() => window.__banners")
    info["flow"]["help_overlay"] = page.evaluate("() => !!(window.__game.menu && window.__game.menu.showHelp)")
    # second run: settle first run -> career.runs=1 -> restart -> no tutorial tips
    second = page.evaluate("""() => {
      const g = window.__game, p = g.players[0];
      if (g.levelup && g.levelup.active) g.levelup.close();
      if (!g.finished) g._finishRun(true);
      if (g._pending) g._settleRun(); else { try { const c = window.__game.career; } catch(e){} }
      g._toMenu(); g.menu._closeModals && g.menu._closeModals();
      g._noviceArmed = true;
      const si = g.menu.ships.findIndex((s) => s.id === 'sail');
      g.menu.selectedShip = si >= 0 ? si : 0;
      g.startRun();
      if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
      window.__banners2 = [];
      const orig = g.hud.onEvent.bind(g.hud);
      g.hud.onEvent = (e) => { if (e && e.type === 'banner') window.__banners2.push({ t: +(g.director.time||0).toFixed(2), text: e.text, tipKey: e.tipKey || null }); return orig(e); };
      for (let i = 0; i < 600 && g.director.time < 19; i++) {
        if (g.levelup && g.levelup.active) { g.levelup._hardClose(); const q=g.players[0]; q.pendingLevels=0; g._pendingLevels=0; }
        g.update(1 / 30);
      }
      return { active: !!(g.onboarding && g.onboarding.active), firstRun: !!(g.onboarding && g.onboarding.firstRun),
        tips: (g.onboarding && g.onboarding.tips) || [], banners: window.__banners2 };
    }""")
    info["flow"]["second_run"] = second

    # result screen
    page.evaluate("""() => {
      const g = window.__game, p = g.players[0];
      if (g.levelup && g.levelup.active) g.levelup.close();
      p.pendingLevels = 0; g._pendingLevels = 0;
      g.director.time = 118; g.director.totalKills = 186; p.level = 9;
      p.weapons.broadside = 3; p.weapons.sail = 1; p.cannon.evolved = true; p.cannon.variant = 'base';
      if (!g.finished) g._finishRun(false);
      if (g.result) { g.result.time = 5; g.result.gradeK = 1; if (g.result.stats) g.result.shownScore = g.result.stats.score; g.render(); g.render(); }
    }""")
    page.wait_for_timeout(120)
    info["shots"]["result"] = shot(page, out_dir / f"{prefix}_result_960x540.png")

    # ===== levelup standard & fork screenshots (fresh page after result) =====
    ctx.close()
    ctx, page, errs = open_preview(browser, base, video_dir=None)
    page.evaluate("""() => {
      const g = window.__game, p = g.players[0];
      g.menu._closeModals && g.menu._closeModals();
      const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
      g.menu.selectedMode = mi >= 0 ? mi : 0;
      g.startRun();
      if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
      g.running = false; g.fade = 0; g.sound.update = () => {}; g.sound.play = () => {};
      g._openingCard = true;
      p.pendingLevels = 0; g._pendingLevels = 0;
    }""")
    info["levelup"]["std"] = force_levelup(page, False)
    shot(page, out_dir / f"{prefix}_levelup_960x540.png")
    # fork at 3 viewports
    for vp_name, vp in [("1280x720", {"width": 1280, "height": 720}), ("390x844", {"width": 390, "height": 844}), ("960x540", VIEW)]:
        c2, p2, _ = open_preview(browser, base, viewport=vp, video_dir=None)
        p2.evaluate("""() => {
          const g = window.__game, p = g.players[0];
          g.menu._closeModals && g.menu._closeModals();
          const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
          g.menu.selectedMode = mi >= 0 ? mi : 0;
          g.startRun();
          if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
          g.running = false; g.fade = 0; g.sound.update = () => {}; g.sound.play = () => {};
          g._openingCard = true;
          p.pendingLevels = 0; g._pendingLevels = 0;
        }""")
        info["levelup"][f"fork_{vp_name}"] = force_levelup(p2, True)
        shot(p2, out_dir / f"{prefix}_levelup_fork_{vp_name}.png")
        c2.close()

    # free reroll keeps pity guarantee: test via evaluate on existing ctx
    reroll_res = page.evaluate("""() => {
      const g = window.__game, p = g.players[0], lv = g.levelup;
      p.level = 6;
      p.weapons.broadside = 2; p.weapons.sail = 1; p.cannon.evolved = false;
      p._evoPityUsed = false; p._evoPityPending = false; p._evoPityLast = null;
      p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
      g.director.time = 80; p._growthSeq = 90; p._encounterDue = false;
      if (lv && lv.active) lv._hardClose();
      g._updateEvoPity && g._updateEvoPity();
      const pendingAfterPity = !!p._evoPityPending;
      p.pendingLevels = 0; g._pendingLevels = 0;
      g._openChoices(p, { source: 'pity' });
      const first = (g.levelup.choices || []).map((c) => c.id);
      const beforeFree = g._freeReroll;
      g._rerollChoices();
      const after = (g.levelup.choices || []).map((c) => c.id);
      const pityUsedLater = p._evoPityUsed;
      const stillHasPity = after.some((id) => String(id).startsWith('pityEvolve:'));
      return { pendingAfterPity, first, after, beforeFree, freeAfter: g._freeReroll, pityUsedLater, stillHasPity,
        kind: g.levelup.kind, used: g._rerollState && g._rerollState.used };
    }""")
    info["levelup"]["reroll_pity"] = reroll_res
    ctx.close()
    return info


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(ROOT))
    ap.add_argument("--out", required=True)
    ap.add_argument("--prefix", default="after")
    ap.add_argument("--out-info", default="")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    out_dir = pathlib.Path(args.out)
    if not out_dir.is_absolute():
        out_dir = (root / out_dir).resolve()
    srv, base = start_server(root)
    from playwright.sync_api import sync_playwright
    result = {}
    with sync_playwright() as pw:
        browser = launch(pw)
        result = capture_root(browser, base, out_dir, args.prefix)
        browser.close()
    srv.shutdown()
    # convert video if any
    vdir = out_dir / "_vid"
    vids = sorted(vdir.glob("*.webm")) if vdir.exists() else []
    if vids:
        mp4 = out_dir / f"{args.prefix}_first_run_flow.mp4"
        import subprocess
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(vids[-1]), "-vf", "fps=12,scale=960:-2", str(mp4)], check=False)
        result["flow_video"] = str(mp4)
    info_path = pathlib.Path(args.out_info) if args.out_info else out_dir / f"{args.prefix}_capture.json"
    info_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in result.items() if k != "levelup"}, ensure_ascii=False)[:800])
    print("levelup std ids:", result.get("levelup", {}).get("std", {}).get("choices"))
    print("levelup fork 960:", [c.get("id") for c in result.get("levelup", {}).get("fork_960x540", {}).get("choices", [])])
    print("reroll:", result.get("levelup", {}).get("reroll_pity"))
    print("->", info_path)


if __name__ == "__main__":
    main()
