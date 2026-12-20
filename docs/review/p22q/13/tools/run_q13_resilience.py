#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22Q-13 异常路径 / 渲染降级 / 旧档迁移 / 版本追溯证据生成。

输出 docs/review/p22q/13/：
  resilience.json                 降级、异常路径、写入中断、版本戳、旧档迁移结果
  screens/                        无 WebGL / 图片失败 / 低端分辨率截图
  old_saves/*.json（已有旧档样本，脚本实际跑迁移）
"""
from __future__ import annotations

import functools
import http.server
import json
import os
import pathlib
import threading
import time

from PIL import Image
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = ROOT / "docs" / "review" / "p22q" / "13"
SCREENS = OUT / "screens"
OLD = OUT / "old_saves"


def start_server():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader",
            "--js-flags=--expose-gc", "--enable-precise-memory-info",
            "--autoplay-policy=no-user-gesture-required"]
    for path in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"):
        if os.path.isfile(path):
            return pw.chromium.launch(executable_path=path, headless=True, args=args)
    return pw.chromium.launch(headless=True, args=args)


def img_stats(path):
    im = Image.open(path).convert("RGB")
    a = np.asarray(im).astype(np.float32)
    return {
        "size": [im.width, im.height],
        "mean": [round(float(x), 1) for x in a.mean(axis=(0, 1))],
        "std": [round(float(x), 1) for x in a.std(axis=(0, 1))],
        "nonUniform": bool(float(a.std()) > 8),
    }


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    SCREENS.mkdir(parents=True, exist_ok=True)
    res = {"schema": "p22q-13-resilience-v1", "collectedAt": time.strftime("%Y-%m-%d %H:%M:%S %z")}
    srv, base = start_server()
    try:
        with sync_playwright() as pw:
            browser = launch(pw)

            def open_page(viewport=None, init_script=None, init=None, block_assets=False, tier=""):
                ctx = browser.new_context(viewport=viewport or {"width": 960, "height": 540})
                page = ctx.new_page()
                page.set_default_timeout(180000)
                errs = []
                page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
                if block_assets:
                    def handler(route):
                        u = route.request.url
                        if "/assets/sprites/" in u or "/assets/keyart" in u or "/assets/art/" in u:
                            route.abort()
                        else:
                            route.continue_()
                    page.route("**/*", handler)
                if init_script:
                    page.add_init_script(init_script)
                if init:
                    body = json.dumps(init, ensure_ascii=False)
                    page.add_init_script(f"(() => {{ const d = {body}; for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); }})()")
                page.goto(f"{base}/preview.html?seed=scan0&tlm=off{tier}", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
                page.evaluate("window.__game.running = false")
                return ctx, page, errs

            HELP = r"""
window.__Q = (() => {
  const g = () => window.__game;
  function start(fast = true) {
    const G = g();
    if (G.scene === 'result' && G._pending && G._settleRun) G._settleRun();
    if (G.scene !== 'menu' && G._toMenu) G._toMenu();
    const mi = G.menu.modes.findIndex((m) => m.id === 'solo'); G.menu.selectedMode = mi >= 0 ? mi : 0;
    const si = G.menu.ships.findIndex((s) => s.id === 'sail'); G.menu.selectedShip = si >= 0 ? si : 0;
    G.startRun();
    if (G._pendingStart) { for (let i = 0; i < 600 && !G._worldReady; i++) G._pumpBake(50); G._pendingStart = false; G._startRunNow(); }
    if (fast) { G.sound.update = () => {}; G.sound.play = () => {}; }
    return G;
  }
  function step(n, renderEvery = 0) {
    const G = g();
    for (let i = 0; i < n; i++) {
      if (G.finished) break;
      if (G.levelup && G.levelup.active) { G._pickChoice(0); continue; }
      G.update(1 / 30);
      if (renderEvery && i % renderEvery === 0) G.render();
    }
    return { t: G.director ? +G.director.time.toFixed(2) : 0, scene: G.scene };
  }
  function finish(win) {
    const G = g();
    if (G.levelup && G.levelup.active) G.levelup.close();
    if (win) { if (!G.finished) G._finishRun(true); }
    else {
      for (const p of G.players) if (p) { p.ship.hp = 0; p.pendingLevels = 0; }
      G.update(1 / 30);
      if (!G.finished) G._finishRun(false);
    }
    return { scene: G.scene, pending: !!G._pending, result: !!(G.result && G.result.active) };
  }
  return { start, step, finish };
})();
"""
            def install(page):
                page.evaluate(HELP)

            # ── 1) 渲染/资源降级 ──
            deg = {}
            # 1a 无 WebGL
            ctx, page, errs = open_page(init_script="""(() => {
              const orig = HTMLCanvasElement.prototype.getContext;
              HTMLCanvasElement.prototype.getContext = function (type, ...a) {
                if (String(type).toLowerCase().includes('webgl')) return null;
                return orig.call(this, type, ...a);
              };
            })();""")
            install(page)
            r = page.evaluate("""() => {
              const G = __Q.start(true);
              const fb = { seaFallback: !!G._seaFallback, seaGL: G.seaGL };
              const st = __Q.step(90, 3);
              G.render();
              const c = document.querySelector('canvas');
              return { ...fb, ...st, canvas: c ? [c.width, c.height] : null, fatal: (document.getElementById('__err') || {}).textContent || '' };
            }""")
            page.screenshot(path=str(SCREENS / "no_webgl_960x540.png"))
            r["shot"] = img_stats(SCREENS / "no_webgl_960x540.png")
            r["pageErrors"] = [e for e in errs if e[0] == "pageerror"]
            deg["noWebGL"] = r
            ctx.close()

            # 1b 图片全部失败
            ctx, page, errs = open_page(block_assets=True)
            install(page)
            r = page.evaluate("""() => {
              const G = __Q.start(true);
              const before = { ship: !!G.images.get('ship'), fish: !!G.images.get('fish'), keyart: !!G.images.get('keyart') };
              const st = __Q.step(90, 3);
              G.render();
              const fin = __Q.finish(false);
              return { before, ...st, fin, fatal: (document.getElementById('__err') || {}).textContent || '' };
            }""")
            page.screenshot(path=str(SCREENS / "image_fail_960x540.png"))
            r["shot"] = img_stats(SCREENS / "image_fail_960x540.png")
            r["consoleResourceErrors"] = sum(1 for e in errs if e[0] == "console")
            r["pageErrors"] = [e for e in errs if e[0] == "pageerror"]
            deg["imageFail"] = r
            ctx.close()

            # 1c 音频加载失败
            ctx, page, errs = open_page(init_script="""(() => {
              try { Object.defineProperty(window, 'AudioContext', { value: undefined, configurable: true }); } catch (e) {}
              try { Object.defineProperty(window, 'webkitAudioContext', { value: undefined, configurable: true }); } catch (e) {}
            })();""")
            install(page)
            r = page.evaluate("""() => {
              const G = window.__game, s = G.sound;
              const out = { soundOk: s.ok, throw: null };
              try { s.setMusicOn(true); s.setSfxOn(true); s.setMusicVolume(.5); s.setSfxVolume(.5); s.update(.1, { scene: 'menu' }); s.play('cannon'); s.play('bossTell'); } catch (e) { out.throw = String(e); }
              __Q.start(false);
              const st = __Q.step(60, 4);
              out.step = st; out.ok2 = s.ok; out.fatal = (document.getElementById('__err') || {}).textContent || '';
              return out;
            }""")
            r["pageErrors"] = [e for e in errs if e[0] == "pageerror"]
            deg["audioFail"] = r
            ctx.close()

            # 1d 低端分辨率（844×390 / 960×540 / 320×568 静态）
            lowres = {}
            for label, vp in (("844x390", {"width": 844, "height": 390}), ("960x540", {"width": 960, "height": 540}), ("320x568", {"width": 320, "height": 568})):
                ctx, page, errs = open_page(viewport=vp, tier="&tier=low")
                install(page)
                r = page.evaluate("""async () => {
                  const G = __Q.start(true);
                  __Q.step(45, 3);
                  const { controlLayout } = await import('./js/actions.js');
                  const lay = controlLayout(G.viewW, G.viewH, 0, 1, 'streamlined');
                  const pr = G._pauseBtnRect(G.viewW, G.viewH);
                  const inView = (x, y, r = 0) => (x - r) >= 0 && (y - r) >= 0 && (x + r) <= G.viewW && (y + r) <= G.viewH;
                  const zones = ['dash', 'skill'].map((k) => ({ k, z: lay[k], ok: !lay[k] || inView(lay[k].x, lay[k].y, lay[k].r) }));
                  const pauseOk = pr.x >= 0 && pr.y >= 0 && pr.x + pr.w <= G.viewW && pr.y + pr.h <= G.viewH;
                  G.render();
                  return { w: G.viewW, h: G.viewH, tier: G.renderTier, scale: G.renderScale, zones, pause: pr, pauseOk,
                    hitPause: G._pauseBtnHit(pr.x + pr.w / 2, pr.y + pr.h / 2),
                    fatal: (document.getElementById('__err') || {}).textContent || '' };
                }""")
                shot = SCREENS / f"lowres_{label}.png"
                page.screenshot(path=str(shot))
                r["shot"] = img_stats(shot)
                lowres[label] = r
                ctx.close()
            deg["lowRes"] = lowres
            res["degradation"] = deg
            print("degradation probes done", flush=True)

            # ── 2) 异常路径 ──
            exc = {}
            # 2a 连续快速重开 10 次
            ctx, page, errs = open_page()
            install(page)
            r = page.evaluate("""() => {
              const G = __Q.start(true);
              const before = ((localStorage.getItem('nuchaogufan_archive_v1') ? (() => { try { let v = JSON.parse(JSON.parse(localStorage.getItem('nuchaogufan_archive_v1'))); return v.runs || 0; } catch (e) { return 0; } })() : 0));
              const cycles = [];
              for (let i = 0; i < 10; i++) {
                __Q.step(15);
                const end = __Q.finish(i % 2 === 0);
                // 点结算页「回船坞」按钮（真实按钮热区）
                const b = G.result.buttons.find((x) => x.id === 'menu');
                if (b) G.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
                cycles.push({ i, endScene: end.scene, scene: G.scene, pending: !!G._pending });
                __Q.start(true);
              }
              __Q.finish(true);
              const b = G.result.buttons.find((x) => x.id === 'menu');
              if (b) G.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
              let arc = null; try { arc = JSON.parse(JSON.parse(localStorage.getItem('nuchaogufan_archive_v1'))); } catch (e) {}
              return { before, cycles, after: arc ? arc.runs : null, scene: G.scene, fatal: (document.getElementById('__err') || {}).textContent || '' };
            }""")
            r["pageErrors"] = [e for e in errs if e[0] == "pageerror"]
            exc["rapidRestart"] = r
            ctx.close()

            # 2b 暂停/失焦/返回 + 返回菜单
            ctx, page, errs = open_page()
            install(page)
            r = page.evaluate("""async () => {
              const G = __Q.start(true);
              __Q.step(30);
              const t0 = G.director.time;
              const opened = G.openPause();
              for (let i = 0; i < 30; i++) G.update(1 / 30);
              const tPaused = G.director.time;
              const closed = G.closePause(true);
              window.__emitHide();
              for (let i = 0; i < 30; i++) G.update(1 / 30);
              const tHidden = G.director.time;
              window.__emitShow();
              for (let i = 0; i < 30; i++) G.update(1 / 30);
              const tShown = G.director.time;
              const back = G._toMenu();
              const menuOk = G.scene === 'menu' && !G.paused;
              const started = __Q.start(true);
              const st = __Q.step(30);
              return { opened, closed, pausedDelta: +(tPaused - t0).toFixed(2), hiddenDelta: +(tHidden - tPaused).toFixed(2),
                shownDelta: +(tShown - tHidden).toFixed(2), menuOk, restartScene: st.scene, restartT: st.t,
                fatal: (document.getElementById('__err') || {}).textContent || '' };
            }""")
            r["pageErrors"] = [e for e in errs if e[0] == "pageerror"]
            exc["pauseBlurBack"] = r
            ctx.close()

            # 2c 升级中退出
            ctx, page, errs = open_page()
            install(page)
            r = page.evaluate("""() => {
              const G = __Q.start(true);
              const p = G.players[0];
              p.pendingLevels = 1; G._pendingLevels = 1;
              G._openChoices(p);
              const open = !!(G.levelup && G.levelup.active);
              G._toMenu();
              const closed = !(G.levelup && G.levelup.active);
              __Q.start(true);
              const st = __Q.step(45);
              return { open, closed, scene: G.scene, lvAfter: !!(G.levelup && G.levelup.active), t: st.t,
                fatal: (document.getElementById('__err') || {}).textContent || '' };
            }""")
            r["pageErrors"] = [e for e in errs if e[0] == "pageerror"]
            exc["exitDuringLevelup"] = r
            ctx.close()

            # 2d 结算页被杀恢复（待落库快照 + 同 context 新页面启动补记）
            ctx3 = browser.new_context(viewport={"width": 960, "height": 540})
            p3 = ctx3.new_page()
            p3.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            p3.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
            p3.evaluate("window.__game.running = false")
            p3.evaluate(HELP)
            pre3 = p3.evaluate("""() => {
              const G = __Q.start(true);
              __Q.step(45);
              const fin = __Q.finish(true);
              const pendingRaw = localStorage.getItem('nuchaogufan_pending_v1');
              let archiveRuns = 0; try { archiveRuns = JSON.parse(JSON.parse(localStorage.getItem('nuchaogufan_archive_v1') || 'null')).runs || 0; } catch (e) {}
              const relics = (() => { try { return JSON.parse(JSON.parse(localStorage.getItem('nuchaogufan_meta_v1') || 'null')).relics || 0; } catch (e) { return null; } })();
              return { fin, hasPendingSnapshot: !!pendingRaw, archiveRuns, relics, pendingRelics: G._pending ? G._pending.relics : 0 };
            }""")
            p3.close()
            p4 = ctx3.new_page()
            p4.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            p4.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
            p4.evaluate("window.__game.running = false")
            p4.evaluate(HELP)
            post3 = p4.evaluate("""() => {
              const G = window.__game;
              const read = (k) => { try { return JSON.parse(JSON.parse(localStorage.getItem(k) || 'null')); } catch (e) { return null; } };
              const arc = read('nuchaogufan_archive_v1');
              const meta = read('nuchaogufan_meta_v1');
              const pendingLeft = localStorage.getItem('nuchaogufan_pending_v1');
              return { scene: G.scene, archiveRuns: arc ? arc.runs : null, relics: meta ? meta.relics : null,
                archiveRunsMem: G.archive ? G.archive.data.runs : null, relicsMem: G.meta ? G.meta.relics : null,
                pendingCleared: !pendingLeft, fatal: (document.getElementById('__err') || {}).textContent || '' };
            }""")
            ctx3.close()
            exc["exitDuringResult"] = {"beforeKill": pre3, "afterRestart": post3}
            print("exception paths partial done", flush=True)

            # 2e Boss 死亡 + 暂停 + 技能
            ctx, page, errs = open_page()
            install(page)
            r = page.evaluate("""() => {
              const G = __Q.start(true);
              const p = G.players[0]; p.ship.invincible = 1e9;
              const c = G.mapGen.map.center;
              G.boss._events = G.events;
              G.boss.spawn({ x: c.x, y: c.y });
              G.boss.maxHp = 120; G.boss.hp = 120;
              G.boss._die(G.events);
              const paused = G.openPause();
              let skill = false; try { skill = !!G._castSkill(p); } catch (e) {}
              __Q.step(20);
              const closed = G.closePause(true);
              __Q.step(30);
              const out = { paused, closed, skill, bossKilled: !!G.bossKilled, bossState: G.boss.state, scene: G.scene,
                pausedAfter: !!G.paused, fatal: (document.getElementById('__err') || {}).textContent || '' };
              const fin = __Q.finish(true);
              out.finScene = fin.scene;
              return out;
            }""")
            r["pageErrors"] = [e for e in errs if e[0] == "pageerror"]
            exc["bossDeathPauseSkill"] = r
            ctx.close()
            res["exceptions"] = exc

            # ── 3) 存档写入中断 + 版本戳 ──
            ctx, page, errs = open_page()
            install(page)
            page.evaluate("""() => {
              try { localStorage.clear(); } catch (e) {}
              localStorage.setItem('nuchaogufan_meta_v1', JSON.stringify(JSON.stringify({ v: 1, relics: 50, upgrades: { hull: 1 }, loadout: [], ship: 'sail' })));
              localStorage.setItem('nuchaogufan_archive_v1', JSON.stringify(JSON.stringify({ v: 2, runs: 3, wins: 1, bestKills: 20, bestScore: 1000, bestTime: 100, bossKills: 0 })));
            }""")
            page.reload(wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
            page.evaluate("window.__game.running = false")
            install(page)
            wr = page.evaluate("""() => {
              const G = window.__game;
              const readJson = (k) => { try { let v = JSON.parse(localStorage.getItem(k) || 'null'); for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v); return v; } catch (e) { return null; } };
              const out = { buildInfo: readJson('nuchaogufan_build_v1'), metaKeys: [] };
              G.meta.addRelics(5);
              const key = 'nuchaogufan_meta_v1';
              const orig = tt.setStorageSync;
              let hit = false;
              tt.setStorageSync = function (k, v) {
                if (k === key && !hit && typeof v === 'string') {
                  hit = true;
                  try { localStorage.setItem(k, JSON.stringify(String(v).slice(0, 28))); } catch (e) {}
                  throw new Error('simulated interrupted write');
                }
                return orig.call(tt, k, v);
              };
              G.meta.addRelics(7);
              tt.setStorageSync = orig;
              out.hit = hit; out.memRelics = G.meta.relics; out.primaryCorrupt = localStorage.getItem(key);
              out.prev = readJson(key + '__prev');
              return out;
            }""")
            page.reload(wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
            page.evaluate("window.__game.running = false")
            install(page)
            rec = page.evaluate("""() => {
              const G = window.__game;
              const readJson = (k) => { try { let v = JSON.parse(localStorage.getItem(k) || 'null'); for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v); return v; } catch (e) { return null; } };
              return { relics: G.meta.relics, rawRelics: (readJson('nuchaogufan_meta_v1') || {}).relics,
                notice: G.saveNoticeText || '', buildInfo: readJson('nuchaogufan_build_v1'),
                fatal: (document.getElementById('__err') || {}).textContent || '' };
            }""")
            page.evaluate("""() => {
              const G = window.__game;
              const key = 'nuchaogufan_archive_v1';
              const orig = tt.setStorageSync;
              let hit = false;
              tt.setStorageSync = function (k, v) {
                if (k === key && !hit && typeof v === 'string') {
                  hit = true; try { localStorage.setItem(k, JSON.stringify(String(v).slice(0, 24))); } catch (e) {}
                  throw new Error('simulated interrupted archive write');
                }
                return orig.call(tt, k, v);
              };
              G.archive.record({ win: true, kills: 9, score: 900, time: 80 });
              tt.setStorageSync = orig;
              window.__archHit = hit;
            }""")
            page.reload(wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
            page.evaluate("window.__game.running = false")
            install(page)
            recA = page.evaluate("""() => {
              const G = window.__game;
              const readJson = (k) => { try { let v = JSON.parse(localStorage.getItem(k) || 'null'); for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v); return v; } catch (e) { return null; } };
              return { runs: G.archive.data.runs, rawRuns: (readJson('nuchaogufan_archive_v1') || {}).runs,
                notice: G.saveNoticeText || '', fatal: (document.getElementById('__err') || {}).textContent || '' };
            }""")
            res["writeInterruption"] = {"metaWrite": wr, "metaRecovered": rec, "archiveRecovered": recA}
            ctx.close()
            print("write interruption done", flush=True)

            # ── 4) 旧档样本迁移 ──
            migrations = []
            for fp in sorted(OLD.glob("*.json")):
                sample = json.loads(fp.read_text(encoding="utf-8"))
                init = {k: json.dumps(v, ensure_ascii=False) for k, v in (sample.get("storage") or {}).items()}
                ctx = browser.new_context(viewport={"width": 960, "height": 540})
                page = ctx.new_page()
                page.set_default_timeout(180000)
                errs = []
                page.on("pageerror", lambda e: errs.append(str(e)))
                body = json.dumps(init, ensure_ascii=False)
                page.add_init_script(f"(() => {{ const d = {body}; for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); }})()")
                page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
                page.evaluate("window.__game.running = false")
                snap = page.evaluate("""async () => {
                  const G = window.__game;
                  const read = (k) => { try { let v = JSON.parse(localStorage.getItem(k) || 'null'); for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v); return v; } catch (e) { return null; } };
                  const arc = read('nuchaogufan_archive_v1') || {};
                  const car = read('nuchaogufan_career_v1') || {};
                  const meta = read('nuchaogufan_meta_v1') || {};
                  const set = read('nuchaogufan_settings_v1') || {};
                  const world = read('nuchaogufan_world_v1') || {};
                  const daily = read('nuchaogufan_daily_v1') || {};
                  let wsData = null;
                  try {
                    const mod = await import('./js/worldsave.js');
                    const ws = new mod.WorldSave();
                    wsData = ws.data;
                    ws.save();
                  } catch (e) {}
                  const worldAfter = read('nuchaogufan_world_v1') || world;
                  return {
                    settingsEffective: G.settings ? { masterVol: G.settings.data.masterVol, musicVol: G.settings.data.musicVol, sfxVol: G.settings.data.sfxVol, colorblind: !!G.settings.data.colorblind, vibrate: !!G.settings.data.vibrate, textScale: G.settings.data.textScale, quality: G.settings.data.quality } : null,
                    worldSave: wsData ? { v: wsData.v, isles: (wsData.regions || {}).isles ? wsData.regions.isles.state : null, lagoon: (wsData.regions || {}).lagoon ? wsData.regions.lagoon.state : null } : null,
                    worldAfterSave: { v: worldAfter.v, isles: (worldAfter.regions || {}).isles ? worldAfter.regions.isles.state : null, lagoon: (worldAfter.regions || {}).lagoon ? worldAfter.regions.lagoon.state : null },
                    archive: { v: arc.v, runs: arc.runs, wins: arc.wins, bestKills: arc.bestKills, bestScore: arc.bestScore, bestTime: arc.bestTime, bossKills: arc.bossKills,
                      fishCommon: (arc.fish || {}).common || 0, mapsLagoon: (arc.maps || {}).lagoon || 0, achCount: Object.keys(arc.ach || {}).length },
                    career: { v: car.v, runs: car.runs, wins: car.wins, bestKills: car.bestKills, bestScore: car.bestScore, bestTime: car.bestTime, bossKills: car.bossKills },
                    meta: { v: meta.v, relics: meta.relics, hull: (meta.upgrades || {}).hull, ballistaUnlock: (meta.upgrades || {}).ballistaUnlock, loadout: meta.loadout },
                    settings: { masterVol: set.masterVol, musicVol: set.musicVol, sfxVol: set.sfxVol, colorblind: !!set.colorblind, vibrate: !!set.vibrate, textScale: set.textScale, quality: set.quality },
                    world: { v: world.v, isles: (world.regions || {}).isles ? (world.regions || {}).isles.state : null,
                      lagoon: (world.regions || {}).lagoon ? (world.regions || {}).lagoon.state : null, clueLagoon: (world.clues || {}).frag_lagoon },
                    daily: { v: daily.v, day: daily.day },
                    saveNotice: G.saveNoticeText || '',
                    fatal: (document.getElementById('__err') || {}).textContent || '',
                  };
                }""")
                snap["sample"] = fp.name
                snap["label"] = sample.get("label")
                snap["pageErrors"] = errs[:5]
                migrations.append(snap)
                ctx.close()
            res["oldSaveMigration"] = migrations
            print("old saves migrated:", len(migrations), flush=True)
            browser.close()
    finally:
        try:
            srv.shutdown(); srv.server_close()
        except Exception:
            pass
    (OUT / "resilience.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote", OUT / "resilience.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
