#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-C3 改前基线截图（在 P18-INT3 代码树上运行，只读）：
采集 320/390/1280 三视口 HUD、Boss 预警、首局引导提示，供改前→改后矩阵对照。
"""
from __future__ import annotations

import argparse
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from p18c3_probe import VIEWS, Sess, launch, start_server  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

PREP_OLD = r"""
(() => {
  const g = window.__game;
  if (g.scene !== 'game') {
    if (g.scene === 'result' && g._pending) g._settleRun();
    if (g.scene !== 'menu') g._toMenu();
    g.menu.showCodex = false; g.menu.showSettings = false; g.menu.showModes = false;
    g.menu.selectedMode = Math.max(0, g.menu.modes.findIndex((m) => m.id === 'solo'));
    g.menu.selectedShip = Math.max(0, g.menu.ships.findIndex((s) => s.id === 'sail'));
    g.startRun();
    if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
  }
  g.sound.update = () => {}; g.sound.play = () => {};
  g.fade = 0; g.hud.intro = null; g._cine = null; g.hud.time = 65; g.director.time = 65;
  const p = g.players[0];
  p.ship.hp = p.ship.maxHp * 0.72;
  p.weapons.broadside = 3; p.weapons.lightning = 2; p.weapons.mine = 1; p.weapons.ballista = 1;
  p.items = ['repair', 'vortex'];
  g.hud.score = 128; g.hud.banner = null;
  g.hud.feed = [
    { text: '鲈鱼 +8', color: 'rgba(226,240,242,0.96)', t: 1.6, life: 1.7 },
    { text: '河豚 +12', color: 'rgba(226,240,242,0.96)', t: 1.6, life: 1.7 },
  ];
  if (g.levelup) g.levelup.active = false;
  return { w: g.viewW, h: g.viewH };
})()
"""

TIP_OLD = r"""
(() => {
  const g = window.__game;
  try { ['nuchaogufan_run_tips_v4', 'nuchaogufan_run_tips_v3', 'nuchaogufan_run_tips_v2', 'nuchaogufan_run_tips_v5'].forEach((k) => localStorage.removeItem(k)); } catch (e) {}
  g.hud.intro = null; g._cine = null; g.hud.banner = null;
  g.onboarding.begin(0, true, '');
  g.director.time = 8;
  g._updateRunTips();
  for (const e of g.events) { if (e.type === 'banner') g.hud.onEvent(e); }
  g.events.length = 0;
  g.hud.update(0.6);
  g.render();
  return { text: g.hud.banner ? g.hud.banner.text : null };
})()
"""

BOSS_OLD = r"""
(() => {
  const g = window.__game;
  const map = g.mapGen.map;
  const p = g.players[0];
  try {
    g.hud.banner = null; g.hud.intro = null;
    if (!g.boss || typeof g.boss.spawn !== 'function') return { ok: false };
    g.boss.active = true; g.boss.killed = false; g.boss.done = false;
    g.boss.x = map.center.x; g.boss.y = map.center.y;
    g.boss.spawnT = 1; g.boss.state = 'telegraph'; g.boss.attack = 'sector';
    g.boss.timer = 0.7; g.boss.telegraphDur = 1.2; g.boss.aim = 0;
    g.boss.def = g.boss.def || {};
    if (!g.boss.def.sector) g.boss.def.sector = { radius: 170, arc: 0.7, inner: 46, count: 1 };
    p.ship.x = map.center.x + 120; p.ship.y = map.center.y + 60;
    g.camera.x = map.center.x - g.camera.viewW / 2;
    g.camera.y = map.center.y - g.camera.viewH / 2;
    g.render();
    return { ok: true };
  } catch (e) { return { ok: false, err: String(e) }; }
})()
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="/workspace/ocean")
    ap.add_argument("--shots", default=str(pathlib.Path(__file__).resolve().parents[1] / "shots"))
    args = ap.parse_args()
    shots = pathlib.Path(args.shots); shots.mkdir(parents=True, exist_ok=True)
    srv, url = start_server(pathlib.Path(args.root))
    info = {}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            try:
                for (w, h) in VIEWS:
                    vk = f"{w}x{h}"
                    s = Sess(browser, url, w, h)
                    try:
                        s.page.evaluate(PREP_OLD)
                        s.page.evaluate("() => window.__game.render()")
                        s.shot(shots / f"hud_before_{vk}_normal.png")
                        tip = s.page.evaluate(TIP_OLD)
                        s.shot(shots / f"tip_before_{vk}.png")
                        boss = s.page.evaluate(BOSS_OLD)
                        s.shot(shots / f"boss_before_{vk}_telegraph.png")
                        info[vk] = {"tip": tip, "boss": boss}
                    finally:
                        s.close()
            finally:
                browser.close()
    finally:
        srv.terminate()
    print(info)


if __name__ == "__main__":
    main()
