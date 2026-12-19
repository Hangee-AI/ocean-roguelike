#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-01 / P21-08 真实渲染录屏 + 关键帧截图（960×540，实时 rAF 驱动）。

输出：
  docs/review/p21/01/evidence/p21_01_upgrade_flow.webm
  docs/review/p21/01/evidence/p21_08_surge_feel.webm
  docs/review/p21/01/screenshots/rec_*.png
"""
from __future__ import annotations

import functools
import http.server
import pathlib
import shutil
import socket
import tempfile
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = ROOT / "docs" / "review" / "p21" / "01" / "evidence"
SHOTS = ROOT / "docs" / "review" / "p21" / "01" / "screenshots"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class QuietSrv(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = QuietSrv(("127.0.0.1", port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def launch(pw):
    for cand in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True,
                                      args=["--no-sandbox", "--disable-dev-shm-usage",
                                            "--autoplay-policy=no-user-gesture-required"])
    return pw.chromium.launch(channel="chrome", headless=True,
                              args=["--no-sandbox", "--disable-dev-shm-usage"])


SETUP = """() => {
  const g = __game;
  // 录屏用固定 30Hz 驱动：update+render 同步推进，避免无头 rAF 节流导致画面/HUD 停表
  g.running = false;
  if (window.__drive) clearInterval(window.__drive);
  g.menu._closeModals && g.menu._closeModals();
  g.menu.showCodex = false;
  g.menu.selectedMode = g.menu.modes.findIndex((m) => m.id === 'solo');
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  if (g.levelup && g.levelup.active) g.levelup._hardClose();
  if (g.contracts && g.contracts.activeOffer && g.contracts.disposeRun) g.contracts.disposeRun();
  g.fade = 0; g.slowmo = 0; g.hitstop = 0; g._openingCard = true; g._evoPityUsed = true;
  if (g.hud) { g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.banner = null; }
  const p = g.players[0];
  g.director.time = 46;
  if (g.hud) g.hud.time = 46;
  p.pendingLevels = 0; p._pendingLevels = 0;
  p.ship.invincible = 999;
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  Object.assign(p.weapons, { broadside: 2, sail: 1, lightning: 1, compass: 1, lantern: 1, net: 1, tide: 1 });
  p.surge = { meter: 0, comboT: 0, activeT: 0, cd: 0, count: 0, best: 0, total: 0, active: false, lastAt: null, peakMeter: 0 };
  window.__drive = setInterval(() => {
    try { if (!g.finished && g.scene === 'game') { g.update(1 / 30); g.render(); } } catch (e) { window.__driveErr = String(e && e.stack || e); clearInterval(window.__drive); }
  }, 33);
  return { w: g.viewW, h: g.viewH };
}"""


def save_video(tmpdir, dest):
    files = sorted(pathlib.Path(tmpdir).glob("*.webm"))
    if not files:
        return None
    shutil.copyfile(files[-1], dest)
    return dest


def main():
    srv, base = start_server()
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            try:
                # 片段 A：P21-01 升级三选一 → 单选盖章 → 回到局内
                td1 = tempfile.mkdtemp(prefix="p21rec1_")
                ctx = browser.new_context(viewport={"width": 960, "height": 540},
                                          record_video_dir=td1, record_video_size={"width": 960, "height": 540})
                page = ctx.new_page()
                page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
                page.evaluate(SETUP)
                page.wait_for_timeout(700)
                page.evaluate("""() => {
                  const g = __game, p = g.players[0];
                  p.pendingLevels = 1; g._pendingLevels = 1;
                  g._openChoices(p, { source: 'natural' });
                  g.levelup.gate = 0; g.levelup.time = 2;
                }""")
                page.wait_for_timeout(1200)
                page.screenshot(path=str(SHOTS / "rec_p21_01_upgrade.png"))
                page.evaluate("""() => {
                  const g = __game, lv = g.levelup, c = lv.cards[1] || lv.cards[0];
                  g.input.onTap(c.x + c.w / 2, c.y + c.h / 2, true);
                }""")
                page.wait_for_timeout(1200)
                page.screenshot(path=str(SHOTS / "rec_p21_01_after_pick.png"))
                # 奇遇面板（v1.1）：第 3 次成长选择替换升级卡
                page.evaluate("""() => {
                  const g = __game, p = g.players[0];
                  if (g.levelup && g.levelup.active) g.levelup._hardClose();
                  p._growthSeq = 2; p._encounterDue = false; p._seenEncounters = new Set();
                  p.pendingLevels = 1; g._pendingLevels = 1;
                  g._openChoices(p, { source: 'natural' });
                  g.levelup.gate = 0; g.levelup.time = 2;
                }""")
                page.wait_for_timeout(1200)
                page.screenshot(path=str(SHOTS / "rec_p21_01_encounter.png"))
                page.evaluate("""() => {
                  const g = __game, lv = g.levelup;
                  if (lv && lv.active) { lv.gate = 0; g._pickChoice(0); }
                }""")
                page.wait_for_timeout(500)
                ctx.close()
                save_video(td1, OUT / "p21_01_upgrade_flow.webm")
                shutil.rmtree(td1, ignore_errors=True)

                # 片段 B：P21-08 潮涌计量累积 → 触发（边缘/海面/炮口/音效）→ 退潮 → Boss 受击条
                td2 = tempfile.mkdtemp(prefix="p21rec2_")
                ctx2 = browser.new_context(viewport={"width": 960, "height": 540},
                                           record_video_dir=td2, record_video_size={"width": 960, "height": 540})
                page2 = ctx2.new_page()
                page2.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
                page2.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
                page2.evaluate(SETUP)
                page2.wait_for_timeout(600)
                # 在船周围铺一圈鱼，保证触发清场与炮口反馈看得到
                page2.evaluate("""() => {
                  const g = __game, p = g.players[0];
                  g.director.time = 20; if (g.hud) g.hud.time = 20; p.ship.invincible = 999;
                  p.surge = { meter: 0, comboT: 0, activeT: 0, cd: 0, count: 0, best: 0, total: 0, active: false, lastAt: null, peakMeter: 0 };
                  g.fishSchool.fishes.length = 0;
                  for (let i = 0; i < 16; i++) {
                    const a = (i / 16) * Math.PI * 2;
                    const f = g.fishSchool._makeKind(p.ship.x + Math.cos(a) * 95, p.ship.y + Math.sin(a) * 95, i % 5 === 0 ? 'swift' : 'common', 2);
                    f.hp = 120; f.maxHp = 120;
                    g.fishSchool.fishes.push(f);
                  }
                }""")
                # 分 1.2s 注入 10 个击杀，看 HUD 计量从 0→10 并触发
                page2.evaluate("""() => {
                  const g = __game, p = g.players[0];
                  let n = 0;
                  const iv = setInterval(() => {
                    if (n++ >= 10) { clearInterval(iv); return; }
                    g.events.push({ type: 'kill', x: p.ship.x + (Math.random() - 0.5) * 120, y: p.ship.y + (Math.random() - 0.5) * 120,
                      score: 10, playerId: 0, xp: 1, kind: 'common', damage: 8, src: 'cannon' });
                  }, 90);
                }""")
                page2.wait_for_timeout(1500)
                page2.screenshot(path=str(SHOTS / "rec_p21_08_surge_start.png"))
                page2.wait_for_timeout(1500)
                page2.screenshot(path=str(SHOTS / "rec_p21_08_surge_active.png"))
                page2.wait_for_timeout(2600)
                page2.screenshot(path=str(SHOTS / "rec_p21_08_surge_after.png"))
                # Boss 受击条
                page2.evaluate("""() => {
                  const g = __game, p = g.players[0];
                  if (!g.boss) return;
                  g.boss.spawn({ x: p.ship.x + 200, y: p.ship.y - 30 });
                  g.boss.state = 'telegraph'; g.boss.timer = 99;
                  g._updateBossHurt(1 / 30);
                  g.boss.hp = g.boss.maxHp * 0.78;
                  g._updateBossHurt(1 / 30);
                }""")
                page2.wait_for_timeout(900)
                page2.screenshot(path=str(SHOTS / "rec_p21_08_boss_hurt.png"))
                page2.wait_for_timeout(600)
                ctx2.close()
                save_video(td2, OUT / "p21_08_surge_feel.webm")
                shutil.rmtree(td2, ignore_errors=True)
            finally:
                browser.close()
    finally:
        srv.shutdown()
    print("record done:", [p.name for p in OUT.glob("*.webm")])


if __name__ == "__main__":
    main()
