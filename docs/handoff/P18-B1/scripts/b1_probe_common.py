#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-B1 探针公共工具：静态服务 + 浏览器页 + 事件统计。"""
from __future__ import annotations

import json
import pathlib
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
EVIDENCE = ROOT / "docs" / "handoff" / "P18-B1" / "evidence"
SHOTS = ROOT / "docs" / "handoff" / "P18-B1" / "screenshots"
EVIDENCE.mkdir(parents=True, exist_ok=True)
SHOTS.mkdir(parents=True, exist_ok=True)


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    url = f"http://127.0.0.1:{port}/preview.html"
    for _ in range(140):
        if proc.poll() is not None:
            raise RuntimeError(f"静态服务提前退出: {proc.returncode}")
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200:
                    return proc, url
        except Exception:
            time.sleep(0.05)
    proc.terminate()
    raise RuntimeError("静态服务启动超时")


def launch(pw):
    last = None
    for channel in ("chrome", "msedge", None):
        try:
            return pw.chromium.launch(channel=channel, headless=True, args=["--no-sandbox"])
        except Exception as e:  # noqa: PERF203
            last = e
    raise RuntimeError(f"无法启动浏览器: {last}")


class PageSession:
    def __init__(self, browser, url, width=960, height=540, init_script="", seed="scan0"):
        self.ctx = browser.new_context(viewport={"width": width, "height": height})
        self.page = self.ctx.new_page()
        self.page.set_default_timeout(240000)
        self.errors = []
        self.http = []
        self.page.on("console", lambda m: self.errors.append(("console", m.type, m.text)) if m.type == "error" else None)
        self.page.on("pageerror", lambda e: self.errors.append(("pageerror", str(e))))
        self.page.on("response", lambda r: self.http.append((r.status, r.url)) if r.status >= 400 else None)
        if init_script:
            self.page.add_init_script(init_script)
        self.page.goto(f"{url}?seed={seed}&tlm=off", wait_until="load")
        self.page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
        self.page.evaluate("window.__game.running = false")
        # 统一挂探针辅助
        self.page.evaluate(COMMON_JS)

    def close(self):
        self.ctx.close()

    def fatal(self):
        return self.page.evaluate("() => (document.getElementById('__err') || {}).textContent || ''")


COMMON_JS = r"""
window.__B1P = {
  g() { return window.__game; },
  bootMenuRender() { this.g().render(); },
  modePanelInfo() {
    const m = this.g().menu, p = m._modePanel;
    const items = m._modeItems.map(it => it.m.name);
    const rows = m._modeRows.map(r => ({ x:r.x, y:r.y, w:r.w, h:r.h, bottom:r.y+r.h, cx:r.x+r.w/2, cy:r.y+r.h/2 }));
    return {
      show: m.showModes, panel: p, vw: m.w, vh: m.h, head: m._modeHeadH,
      foot: m._modeFoot, items, rows,
      rowsIn: rows.every(r => r.y >= p.y - 1 && r.bottom <= p.y + p.h + 1),
      footIn: m._modeFoot.y + m._modeFoot.h <= p.y + p.h + 1,
      rowMinH: Math.min(...rows.map(r => r.h)),
      dailyDesc: m._modeRowDesc(m.modes.find(x => x.id === 'daily_tide')),
      dailyFoot: m._modeRuleFoot(m.modes.find(x => x.id === 'daily_tide')),
      bossDesc: m._modeRowDesc(m.modes.find(x => x.id === 'boss_rush')),
      bossFoot: m._modeRuleFoot(m.modes.find(x => x.id === 'boss_rush')),
      dailyRule: (() => { const x = m.modes.find(q => q.id === 'daily_tide'); return x ? x.desc : ''; })(),
    };
  },
  rowCenter(id) {
    const m = this.g().menu;
    const bi = m._modeItems.findIndex(it => it.m.id === id);
    const r = m._modeRows[bi];
    return r ? { x: r.x + r.w/2, y: r.y + r.h/2 } : null;
  },
  chipCenter() {
    const c = this.g().menu._chips.find(x => x.id === 'mode');
    return { x: c.x + c.w/2, y: c.y + c.h/2 };
  },
  startCenter() {
    const b = this.g().menu.buttons.find(x => x.id === 'start');
    return { x: b.x + b.w/2, y: b.y + b.h/2 };
  },
  installFast() {
    const g = this.g();
    g.sound.update = () => {};
    g.sound.play = () => {};
    g.hud.update = () => {};
  },
  snap(modeOnly) {
    const g = this.g();
    const ex = g.players && g.players[0] ? g.hudExtra(g.players[0]) : null;
    return {
      scene: g.scene, finished: g.finished,
      mode: g.mode && g.mode.id,
      seed: g.seed,
      t: g.director ? +g.director.time.toFixed(2) : 0,
      b1: g._b1 ? { id: g._b1.id, phase: g._b1.phase, day: g._b1.day, round: g._b1.round, cleared: g._b1.cleared, win: g._b1.win, firstRun: g._b1.firstRun } : null,
      boss: g.boss ? { active: g.boss.active, state: g.boss.state, killed: g.boss.killed, hp: Math.round(g.boss.hp), maxHp: g.boss.maxHp, type: g.boss.type, trial: !!g.boss.trial, tide: !!g.boss.tide, attack: g.boss.attack } : null,
      hp: g.players && g.players[0] ? +g.players[0].ship.hp.toFixed(1) : null,
      maxHp: g.players && g.players[0] ? +g.players[0].ship.maxHp.toFixed(1) : null,
      lv: g.players && g.players[0] ? g.players[0].level : null,
      lvActive: !!(g.levelup && g.levelup.active),
      resultActive: !!(g.result && g.result.active),
      ex: ex ? { phase: ex.phase, b1: ex.b1 } : null,
      pending: g._pending ? { win: g._pending.win, score: g._pending.score, relics: g._pending.relics, bossKills: g._pending.bossKills, cause: g._pending.cause } : null,
      resultB1: (g.result && g.result.stats && g.result.stats.b1) || null,
      againLabel: (g.result && g.result.buttons.find(x => x.id === 'again') || {}).label || null,
      tide: g.menu && g.menu.trials ? g.menu.trials.dailyTide() : null,
      err: (document.getElementById('__err') || {}).textContent || '',
    };
  },
};
"""
