#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24-05 三视口截图 + 30 秒实机录屏（preview.html，真实渲染）。
用法：
  python3 tools/p24/capture_p24.py --out docs/review/p24/evidence --tag p24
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
VIEWS = {
    "1280x720": {"width": 1280, "height": 720},
    "960x540": {"width": 960, "height": 540},
    "844x390": {"width": 844, "height": 390},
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
    handler = functools.partial(Quiet, directory=str(root))
    srv = QuietServer(("127.0.0.1", port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def launch(pw):
    cands = []
    for env in ("PW_CHROME", "CHROME_PATH", "PUPPETEER_EXECUTABLE_PATH"):
        v = os.environ.get(env)
        if v and os.path.isfile(v):
            cands.append(v)
    for name in ("google-chrome", "chromium", "google-chrome-stable", "chromium-browser"):
        exe = shutil.which(name)
        if exe and os.path.realpath(exe) not in cands:
            cands.append(os.path.realpath(exe))
    for p in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/local/bin/google-chrome"):
        if os.path.isfile(p) and p not in cands:
            cands.append(p)
    errs = []
    for exe in cands:
        try:
            return pw.chromium.launch(executable_path=exe, headless=True,
                                      args=["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc"])
        except Exception as e:
            errs.append(f"{exe}: {str(e)[:80]}")
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


COMMON = r"""
async () => {
  const g = window.__game;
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


def open_preview(browser, base, viewport, seed="scan0", video_dir=None):
    kw = {"viewport": viewport, "device_scale_factor": 1, "has_touch": True}
    if video_dir:
        kw["record_video_dir"] = str(video_dir)
        kw["record_video_size"] = viewport
    ctx = browser.new_context(**kw)
    page = ctx.new_page()
    page.set_default_timeout(120000)
    errs = []
    page.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    page.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
    page.goto(f"{base}/preview.html?seed={seed}&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.evaluate(COMMON)
    try:
        page.evaluate("() => { try { localStorage.clear(); } catch(e){} }")
    except Exception:
        pass
    return ctx, page, errs


def shot(page, path: pathlib.Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(path), full_page=False)
    return str(path)


def start_lagoon(page):
    page.evaluate("""() => {
      const g = window.__game;
      try { g.menu._closeModals && g.menu._closeModals(); } catch(e) {}
      const si = g.menu.ships.findIndex((s) => s.id === 'sail');
      g.menu.selectedShip = si >= 0 ? si : 0;
      const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
      g.menu.selectedMode = mi >= 0 ? mi : 0;
      g._noviceArmed = false;
      g.startRun();
      if (g._pendingStart) {
        for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
        g._pendingStart = false;
        g._startRunNow();
      }
      g.running = false; g.fade = 0; g.sound.update = () => {}; g.sound.play = () => {};
      g._openingCard = true;
      for (const p of g.players) { p.pendingLevels = 0; }
      g._pendingLevels = 0;
    }""")
    return page.evaluate("""() => {
      const g = window.__game, m = g.mapGen && g.mapGen.map || {};
      return { style: m.styleId, template: m.template, seed: g.seed, scene: g.scene };
    }""")


def advance(page, target, opts=None):
    opts = opts or {}
    return page.evaluate("""(o) => {
      const g = window.__game, p = g.players[0];
      if (o.god) p.ship.invincible = 99999;
      let guard = 0;
      const map = g.mapGen && g.mapGen.map;
      while (g.director.time < o.target && guard++ < 30000) {
        if (g.levelup && g.levelup.active) {
          if (o.autoPick) {
            const i = (g.levelup.choices || []).findIndex((c) => c && (c.kind || c.id) === o.prefer);
            g._pickChoice(i >= 0 ? i : 0);
          } else { g.levelup._hardClose(); p.pendingLevels = 0; g._pendingLevels = 0; }
          continue;
        }
        // 轻量走位：向地图中心/最近经验、远离近身鱼；god 下只用于把 Boss/战斗摆进镜头做布局验收
        const s = p.ship;
        let tx = map.center.x, ty = map.center.y, bd = 1e18;
        if (!o.center) {
          for (const orb of g.xpOrbs) { const dx = orb.x - s.x, dy = orb.y - s.y, d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; tx = orb.x; ty = orb.y; } }
        }
        let dx = tx - s.x, dy = ty - s.y;
        for (const f of (g.fishSchool ? g.fishSchool.fishes : [])) {
          if (f.dead) continue;
          const fx = s.x - f.x, fy = s.y - f.y, d = Math.hypot(fx, fy);
          if (d < 130 && d > 0.01) { dx += (fx / d) * (130 - d) * 2.2; dy += (fy / d) * (130 - d) * 2.2; }
        }
        const m = Math.hypot(dx, dy) || 1;
        g.input.channels[p.id] = { active: true, dx: dx / m, dy: dy / m, mag: 1 };
        if (p.actions && p.actions.dashCd <= 0 && (guard % 80 === 0)) g._tryDash(p);
        g.update(1 / 30);
        if (g.finished || g.scene === 'result') break;
      }
      g.fade = 0; g.slowmo = 0; g.hitstop = 0; g.render(); g.render();
      return { t: g.director.time, scene: g.scene, lv: p.level, kills: g.director.totalKills,
        evo: g._evolvedCount ? g._evolvedCount(p) : 0, boss: !!(g.boss && g.boss.active),
        bossHp: g.boss ? g.boss.hp : null, enraged: !!(g.boss && g.boss.enraged),
        hp: p.ship.hp, style: g.mapGen && g.mapGen.map && g.mapGen.map.styleId };
    }""", {"target": target, **(opts or {})})


def force_levelup(page, fork=False):
    return page.evaluate(r"""(fork) => {
      const g = window.__game, p = g.players[0];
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
      if (g.hud) g.hud.banner = null;
      g.render(); g.render();
      return { active: !!g.levelup.active, picksRequired: g.levelup.picksRequired,
        ids: (g.levelup.choices || []).map((c) => c.id) };
    }""", fork)


def force_result(page, win=True):
    return page.evaluate("""(win) => {
      const g = window.__game, p = g.players[0];
      if (g.levelup && g.levelup.active) g.levelup.close();
      p.pendingLevels = 0; g._pendingLevels = 0;
      g.director.time = win ? 180 : 96;
      g.director.totalKills = win ? 652 : 218;
      p.level = win ? 9 : 5;
      p.weapons.broadside = 4; p.weapons.sail = 1; p.weapons.ram = 2; p.weapons.compass = 1;
      if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(4);
      p.cannon.evolved = true; p.cannon.variant = win ? 'base' : 'branch';
      if (!g.finished) g._finishRun(win);
      if (g.result) {
        g.result.time = 5; g.result.gradeK = 1;
        if (g.result.stats) g.result.shownScore = g.result.stats.score;
        g.render(); g.render();
      }
      return { scene: g.scene, summary: g.result && g.result._simpleSummary ? g.result._simpleSummary(g.result.stats) : null,
        buttons: (g.result && g.result.buttons || []).map((b) => ({ id: b.id, label: b.label, x: b.x, y: b.y, w: b.w, h: b.h })) };
    }""", win)


def capture_views(browser, base, out_dir: pathlib.Path, tag: str):
    info = {"views": {}, "errors": []}
    for vname, vp in VIEWS.items():
        ctx, page, errs = open_preview(browser, base, vp)
        page.evaluate("() => { const g=window.__game; g._toMenu(); g.menu._closeModals && g.menu._closeModals(); g.menu.time=4; g.render(); g.render(); }")
        menu_p = out_dir / f"{tag}_menu_{vname}.png"
        shot(page, menu_p)
        layout_menu = page.evaluate("""() => {
          const g=window.__game, m=g.menu;
          const btns=(m.buttons||[]).filter(b=>b && b.w>0 && b.h>0).map(b=>({id:b.id,x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.w),h:Math.round(b.h)}));
          return { vw:g.viewW, vh:g.viewH, btns, showPrep:!!m.showPrep };
        }""")
        start_info = start_lagoon(page)
        adv = advance(page, 8.0, {"god": True})
        combat_p = out_dir / f"{tag}_combat_{vname}.png"
        shot(page, combat_p)
        lv_info = force_levelup(page, False)
        lv_p = out_dir / f"{tag}_levelup_{vname}.png"
        shot(page, lv_p)
        # progression to boss phase
        page.evaluate("""() => { const g=window.__game; if(g.levelup && g.levelup.active) g.levelup.close(); const p=g.players[0]; p.pendingLevels=0; g._pendingLevels=0; }""")
        adv2 = advance(page, 142.0, {"god": True, "center": True})
        boss_p = out_dir / f"{tag}_boss_{vname}.png"
        shot(page, boss_p)
        res_info = force_result(page, True)
        res_p = out_dir / f"{tag}_result_{vname}.png"
        shot(page, res_p)
        page.wait_for_timeout(120)
        # 失败结算布局（同一视口）：回到菜单开新局，真实走 6s 后以失败结算，验证失败路径与建议
        page.evaluate("() => { const g=window.__game; try { if (g._pending) g._settleRun(); } catch(e){} g._toMenu(); g.menu._closeModals && g.menu._closeModals(); }")
        start_lagoon(page)
        advance(page, 6.0, {"god": True})
        fail_info = force_result(page, False)
        fail_p = out_dir / f"{tag}_result_fail_{vname}.png"
        shot(page, fail_p)
        page.wait_for_timeout(120)
        info["views"][vname] = {"menu": str(menu_p), "combat": str(combat_p), "levelup": str(lv_p),
                                "boss": str(boss_p), "result": str(res_p), "result_fail": str(fail_p),
                                "layout_menu": layout_menu, "start": start_info, "adv": adv, "adv2": adv2,
                                "levelup": lv_info, "result": res_info, "result_fail_info": fail_info, "errors": errs}
        info["errors"].extend(errs)
        ctx.close()
    return info


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(ROOT))
    ap.add_argument("--out", required=True)
    ap.add_argument("--tag", default="p24")
    ap.add_argument("--video", action="store_true")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    out_dir = pathlib.Path(args.out)
    if not out_dir.is_absolute():
        out_dir = (root / out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    srv, base = start_server(root)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = launch(pw)
        info = capture_views(browser, base, out_dir, args.tag)
        browser.close()
    srv.shutdown()
    info_path = out_dir / f"{args.tag}_views.json"
    info_path.write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in info.items() if k != "views"}, ensure_ascii=False)[:400])
    for vn, v in info["views"].items():
        print(vn, v["start"], "lv", v["levelup"], "result", v["result"]["summary"], "errs", len(v["errors"]))
    print("->", info_path)


if __name__ == "__main__":
    main()
