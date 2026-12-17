#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-03 开场 0–10s 验证：真实 preview.html + HUD 更新，
记录 intro / 开场提示横幅时间线、8s 前淡出、0–5s 可操控交战，并截图。"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import socket
import threading
import time

from playwright.sync_api import sync_playwright


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server(repo):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    h = functools.partial(QuietHandler, directory=str(repo))
    srv = QuietServer(("127.0.0.1", port), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


JS = r"""
() => {
  const g = window.__game;
  g.running = false;
  g.settings.set('quality', 'high');
  g.settings.set('reduceShake', false);
  g.settings.set('reduceFx', false);
  g._noviceArmed = true;
  g.startRun();
  if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
  const p = g.players[0];
  const out = [];
  let firstKillT = null, firstHitT = null;
  let autoPicks = 0;
  let maxZeroEnemyGap = 0, zeroStart = null;
  const trace = [];
  let moved0 = null;
  for (let i = 0; i < 700; i++) {
    const t = g.director ? g.director.time : 0;
    if (t >= 10.001) break;
    if (g.levelup && g.levelup.active) {
      if (g.levelup.gate > 0) { g.update(1 / 30); continue; }
      let idx = -1;
      for (let j = 0; j < g.levelup.choices.length; j++) {
        const c = g.levelup.choices[j];
        if (c && !g.levelup.isPicked(j) && g._choiceLegal(p, c)) { idx = j; break; }
      }
      if (idx >= 0) { g._pickChoice(idx); autoPicks++; continue; }
    }
    // 0–5s 持续给右移输入，验证可控
    if (t < 5 && p && !p.wreck) {
      g.input.channels[0] = { active: true, dx: 1, dy: 0, mag: 1 };
      if (moved0 == null) moved0 = { x: p.ship.x, y: p.ship.y };
    }
    g.update(1 / 30);
    const nt = g.director ? g.director.time : 0;
    if (firstKillT == null && g.director.totalKills > 0) firstKillT = +nt.toFixed(3);
    if (firstHitT == null) {
      // 用敌人数量/命中事件近似：若已有伤害事件则记时（只在事件队列里查不到时跳过）
    }
    const alive = (g.fishSchool ? g.fishSchool.fishes : []).filter((f) => !f.dead).length
      + ((g.boss && g.boss.active && !g.boss.killed) ? 1 : 0);
    if (alive === 0) { if (zeroStart == null) zeroStart = nt; }
    else if (zeroStart != null) {
      const gap = nt - zeroStart;
      if (gap > maxZeroEnemyGap) maxZeroEnemyGap = gap;
      zeroStart = null;
    }
    const b = g.hud.banner;
    const row = {
      t: +nt.toFixed(2),
      intro: !!g.hud.intro,
      banner: b ? b.text : null,
      bannerT: b ? +b.t.toFixed(2) : null,
      bannerDur: b ? b.dur : null,
      levelOpen: !!(g.levelup && g.levelup.active),
      kills: g.director.totalKills,
      shipMoved: +Math.hypot(p.ship.x - moved0.x, p.ship.y - moved0.y).toFixed(1),
    };
    trace.push(row);
  }
  // 汇总：每条横幅起止时间
  const banners = [];
  for (const r of trace) {
    const last = banners[banners.length - 1];
    if (r.banner && (!last || last.text !== r.banner || r.t - last.lastT > 0.1)) {
      banners.push({ text: r.banner, firstT: r.t, lastT: r.t, bannerT: r.bannerT });
    } else if (r.banner && last) {
      last.lastT = r.t; last.bannerT = r.bannerT;
    }
  }
  const lastBannerT = banners.length ? Math.max(...banners.map((b) => b.lastT)) : 0;
  return {
    viewport: [g.viewW, g.viewH],
    finalT: +(g.director.time).toFixed(2),
    finalIntro: !!g.hud.intro,
    finalBanner: g.hud.banner ? g.hud.banner.text : null,
    firstKillT, banners, lastBannerT,
    autoPicks, maxZeroEnemyGap: +maxZeroEnemyGap.toFixed(3),
    shipMovedAt5: moved0 ? +Math.hypot(p.ship.x - moved0.x, p.ship.y - moved0.y).toFixed(1) : null,
    levelupKindAt6: trace.find((r) => r.levelOpen) ? trace.find((r) => r.levelOpen).t : null,
    traceSample: trace.filter((r, i) => i % 15 === 0 || (r.banner && !(trace[i - 1] && trace[i - 1].banner))),
  };
}
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default="/workspace/repo")
    ap.add_argument("--shots", default="")
    ap.add_argument("--out", default="")
    args = ap.parse_args()
    repo = pathlib.Path(args.repo)
    shots = pathlib.Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    srv, base = start_server(repo)
    res = {}
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path="/opt/google/chrome/chrome",
                                         headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
            for vp in ({"width": 960, "height": 540}, {"width": 390, "height": 844}):
                ctx = browser.new_context(viewport=vp)
                page = ctx.new_page()
                page.set_default_timeout(120_000)
                errs = []
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=90_000)
                r = page.evaluate(JS)
                r["errs"] = errs
                res[f"{vp['width']}x{vp['height']}"] = r
                if shots:
                    # 截一张 8.5s 后干净首屏（需重新起局推进；复用 evaluate 里状态已到 10s）
                    page.evaluate("() => { const g=window.__game; g.render && g.render(); }")
                    page.screenshot(path=str(shots / f"opening_after10s_{vp['width']}x{vp['height']}.png"))
                ctx.close()
            browser.close()
    finally:
        srv.shutdown()
    out = json.dumps(res, ensure_ascii=False, indent=1)
    if args.out:
        pathlib.Path(args.out).write_text(out, encoding="utf-8")
    print(out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
