#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24-CARDUI 实机接入证据：三档截图 / 四态 / 844 滑动 / 录屏 / 布局与行为断言。

用法：python3 tools/p24/cardui_evidence.py [--skip-video]
输出：docs/review/p24/cardui/
"""
from __future__ import annotations

import argparse
import json
import pathlib
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "review" / "p24" / "cardui"

PREP_JS = r"""
async (opts) => {
  const g = window.__game;
  g.running = false;
  try { await document.fonts.ready; } catch (e) {}
  try { g.images.ensureIcons && g.images.ensureIcons(); } catch (e) {}
  try {
    await Promise.all([
      document.fonts.load('700 24px "NuChao Serif"'),
      document.fonts.load('13px "NuChao Sans"'),
    ]);
  } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 6000) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    if (!imgs.some((im) => im && !im.__ready)) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  g.sound.update = () => {}; g.sound.play = () => {};
  g.menu._closeModals && g.menu._closeModals();
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  const p = g.players[0];
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  Object.assign(p.weapons, { broadside: 2, sail: 1, whirlpool: 1, lightning: 2, compass: 1 });
  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(2);
  p.level = 7;
  p.pendingLevels = 1; g._pendingLevels = 1;
  g.director.time = 50;
  const choices = [
    { kind: 'broadside', id: 'evolveBroadside', title: '进化 · 连环炮阵',
      desc: '每舷扇形 5 连发；炮弹引燃，油污遇火爆燃', level: '形态质变',
      evolve: true, icon: 'evo_broadside', rarity: 'evolve', evoName: '连环炮阵' },
    { kind: 'broadside', id: 'evolveBroadsideBranch', title: '分支进化 · 裂浪重炮',
      desc: '双舷重炮 5 发 · 伤害 ×1.15 · 穿透 4；重弹震湿点燃，射速较慢', level: '形态质变',
      evolve: true, branch: true, icon: 'evo_broadside_branch', rarity: 'evolve', evoName: '裂浪重炮' },
    { kind: 'whirlpool', id: 'whirlpool', title: '唤潮螺',
      desc: '放涡聚怪：1 涡 · 伤害 6 · 半径 90', level: 'Lv1 → Lv2', rarity: 'numeric' },
  ];
  if (opts && opts.stateFixture) {
    for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
    p.weapons.broadside = 1; p.weapons.sail = 0;
  }
  if (g.levelup && g.levelup.active) g.levelup._hardClose();
  g.levelup.open(choices, null, { free: true, ad: false, used: false }, p.weapons, null, {
    picks: 1, evolved: opts && opts.stateFixture ? {} : (g._evolvedMap ? g._evolvedMap(p) : {}),
    kind: 'level', meta: g._levelupMeta ? g._levelupMeta(p) : null,
  });
  if (opts && opts.stateFixture) {
    g.levelup.choices[2].evolved = true;
  }
  g.levelup.gate = 0; g.levelup.time = 2;
  if (opts && opts.mode === 'selected') g.levelup.markPicked(0);
  if (opts && opts.mode === 'scroll2') g.levelup.setScrollIndex(1);
  if (opts && opts.mode === 'scroll3') g.levelup.setScrollIndex(2);
  g.render(); g.render();
  await new Promise((r) => setTimeout(r, opts && opts.mode === 'selected' ? 180 : 30));
  if (opts && opts.mode === 'selected') { g.render(); g.render(); }
  return {
    active: g.levelup.active,
    mode: g.levelup._mode,
    tier: g.levelup._tier,
    cards: g.levelup.cards.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h })),
    states: (g.levelup.lastCardLayouts || []).map((l) => l && l.state),
    violations: (g.levelup.cardSpec && g.levelup.cardSpec.violations) || [],
  };
}
"""

def start_server():
    last = None
    for _ in range(30):
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
        proc = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
            cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base = f"http://127.0.0.1:{port}"
        for _ in range(120):
            if proc.poll() is not None:
                last = f"server exit {proc.returncode}"; break
            try:
                with urllib.request.urlopen(f"{base}/preview.html", timeout=0.5) as r:
                    if r.status == 200: return proc, base
            except Exception as e:
                last = e
            time.sleep(0.05)
        proc.terminate()
    raise RuntimeError(f"无法启动静态服务: {last}")

def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader"]
    try: return pw.chromium.launch(channel="chrome", headless=True, args=args)
    except Exception: return pw.chromium.launch(headless=True, args=args)

def open_page(browser, base, w, h):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, has_touch=True)
    page = ctx.new_page(); page.set_default_timeout(120000)
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.add_style_tag(content="#hud,#__err{display:none!important}")
    return ctx, page, errs

def capture(page, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(path))

def record_video(browser, base, out_mp4):
    tmp = OUT / "_video"
    tmp.mkdir(parents=True, exist_ok=True)
    for f in tmp.glob("*"):
        try: f.unlink()
        except Exception: pass
    ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1,
                              has_touch=True, record_video_dir=str(tmp), record_video_size={"width": 1280, "height": 720})
    page = ctx.new_page(); page.set_default_timeout(120000)
    page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.evaluate(r"""async () => {
      const g = window.__game;
      try { await document.fonts.ready; } catch (e) {}
      try { g.images.ensureIcons && g.images.ensureIcons(); } catch (e) {}
      const t0 = performance.now();
      while (performance.now() - t0 < 3000) {
        const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
        if (!imgs.some((im) => im && !im.__ready)) break;
        await new Promise((r) => setTimeout(r, 40));
      }
      g.menu._closeModals && g.menu._closeModals();
      g.menu.selectedMode = Math.max(0, g.menu.modes.findIndex((m) => m.id === 'solo'));
      g.menu.selectedShip = Math.max(0, g.menu.ships.findIndex((s) => s.id === 'sail'));
      g.startRun();
      if (g._pendingStart) {
        for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
        g._pendingStart = false; g._startRunNow();
      }
      const p = g.players[0];
      p.ship.invincible = 1e9;
      p.level = 7; p.nextXp = 1e12; p.pendingLevels = 0; g._pendingLevels = 0;
      p._openingCard = true;
      g.director.time = 40;
      for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
      Object.assign(p.weapons, { broadside: 2, sail: 1, whirlpool: 1, lightning: 2, compass: 1 });
      if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(2);
      g.running = true;
    }""")
    # 战斗中 5 秒
    page.wait_for_timeout(5000)
    # 触发升级面板（走真实 update → _openChoices）
    page.evaluate("() => { const g = __game, p = g.players[0]; p.pendingLevels = 1; g._pendingLevels = 1; g.director.time = 75; }")
    page.wait_for_function("() => window.__game.levelup && window.__game.levelup.active", timeout=10000)
    page.wait_for_timeout(2600)
    # 悬停第一张
    c0 = page.evaluate("() => { const c = __game.levelup.cards[0]; return { x: c.x + c.w / 2, y: c.y + c.h / 2 }; }")
    page.mouse.move(c0["x"], c0["y"] - 8)
    page.wait_for_timeout(700)
    page.mouse.click(c0["x"], c0["y"])
    page.wait_for_timeout(3500)
    # 第二次升级面板 → 选第二张展示重复
    page.evaluate("() => { const g = __game, p = g.players[0]; p.pendingLevels = 1; g._pendingLevels = 1; }")
    page.wait_for_function("() => window.__game.levelup && window.__game.levelup.active", timeout=10000)
    page.wait_for_timeout(2400)
    c0 = page.evaluate("() => { const c = __game.levelup.cards[0]; return { x: c.x + c.w / 2, y: c.y + c.h / 2 }; }")
    page.mouse.click(c0["x"], c0["y"])
    page.wait_for_timeout(5000)
    ctx.close()
    src = None
    for f in tmp.glob("*.webm"):
        src = f
    if not src:
        raise RuntimeError("Playwright 未生成录屏")
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-i", str(src), "-c:v", "libx264", "-pix_fmt", "yuv420p",
                    "-movflags", "+faststart", str(out_mp4)], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return str(out_mp4), src.stat().st_size

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-video", action="store_true")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    proc, base = start_server()
    proc2 = None
    try:
        try:
            base = f"http://127.0.0.1:{proc.args[3]}"
        except Exception:
            pass
        # 重新解析端口（proc.args 里是端口号）
        port = int(proc.args[3])
        base = f"http://127.0.0.1:{port}"
        layout_report = {"viewports": {}}
        picks_report = {}
        with sync_playwright() as pw:
            browser = launch(pw)
            for w, h in [(1280, 720), (960, 540), (844, 390)]:
                vp = f"{w}x{h}"
                ctx, page, errs = open_page(browser, base, w, h)
                info = page.evaluate(PREP_JS, None)
                capture(page, OUT / f"levelup-v2-{vp}-available.png")
                layout = page.evaluate("""() => {
                  const g = __game, lv = g.levelup, ls = lv.lastCardLayouts.filter(Boolean);
                  const hs = (lv.cards || []).map((c) => Math.round(c.h));
                  const out = {
                    mode: lv._mode, tier: lv._tier,
                    equalHeight: hs.length === 3 && new Set(hs).size === 1,
                    heights: hs,
                    overflows: ls.filter((l) => l.overflow).map((l) => l.name),
                    violations: (lv.cardSpec && lv.cardSpec.violations) || [],
                    states: (lv.choices || []).map((_, i) => lv._cardState(i)),
                  };
                  if (lv._scroll) {
                    const sc = lv._scroll;
                    const c1 = lv.cards[1];
                    out.scroll = {
                      cardH: sc.cardH, viewH: sc.view.h, viewTop: sc.view.y,
                      nextVisiblePx: Math.max(0, Math.min(c1.y + c1.h, sc.view.y + sc.view.h) - c1.y),
                      snaps: sc.snaps, scrollable: sc.max > 0,
                      rerollHitH: lv._rerollBtn.h + 2 * Math.max(0, (44 - lv._rerollBtn.h) / 2),
                      skipHitH: lv._skipBtn.h + 2 * Math.max(0, (44 - lv._skipBtn.h) / 2),
                    };
                  } else {
                    out.footer = { rerollHitH: lv._rerollBtn.h + 2 * Math.max(0, (44 - lv._rerollBtn.h) / 2) };
                  }
                  out.rules = (lv.choices || []).map((c) => lv._cardV2View(c).rule);
                  out.rulesHaveDigits = out.rules.filter((r) => /[0-9]/.test(r));
                  return out;
                }""")
                layout_report["viewports"][vp] = layout
                # 已选态（直接标记选中，保留 active 以稳定截取四态；真实流程由 picks-check/录屏验证）
                page.evaluate("() => { const lv = __game.levelup; lv.markPicked(0); __game.render(); __game.render(); }")
                page.wait_for_timeout(180)
                page.evaluate("() => { __game.render(); __game.render(); }")
                sel_layout = page.evaluate("() => (__game.levelup.choices || []).map((_, i) => __game.levelup._cardState(i))")
                layout_report["viewports"][vp]["selectedStates"] = sel_layout
                capture(page, OUT / f"levelup-v2-{vp}-selected.png")
                if vp == "844x390":
                    page.evaluate("""() => { const g = __game, lv = g.levelup; lv._hardClose(); }""")
                    page.evaluate("() => { __game.players[0].pendingLevels = 1; __game._pendingLevels = 1; }")
                    # 重开同固定三张
                    page.evaluate(PREP_JS, {"mode": "scroll2"})
                    capture(page, OUT / "levelup-v2-844x390-scrolled-2.png")
                    layout_report["viewports"][vp]["scroll2"] = page.evaluate("""() => { const lv = __game.levelup, sc = lv._scroll; return { idx: sc.idx, y: sc.y, cardY: lv.cards.map((c) => Math.round(c.y)) }; }""")
                    # 真滑动 + scroll-snap
                    page.evaluate(PREP_JS, {"mode": "none"})
                    page.mouse.move(420, 260); page.mouse.down()
                    page.mouse.move(420, 190, steps=3); page.mouse.move(420, 70, steps=5); page.mouse.up()
                    page.evaluate("() => { for (let i = 0; i < 30; i++) __game.levelup.update(1/30); __game.render(); }")
                    layout_report["viewports"][vp]["dragSnap"] = page.evaluate("""() => { const lv = __game.levelup, sc = lv._scroll; return { idx: sc.idx, y: Math.round(sc.y), target: sc.target }; }""")
                    page.evaluate("() => { __game.render(); }")
                    page.wait_for_timeout(160)
                    # 点第二张（真实 pointerdown/up 路径）完成选择
                    page.mouse.click(420, 150)
                    page.wait_for_timeout(60)
                    layout_report["viewports"][vp]["scrollTap"] = page.evaluate("""() => { const lv = __game.levelup, p = __game.players[0]; return { active: lv.active, picked: [...lv.pickedSet], pending: p.pendingLevels }; }""")
                print(f"[shot] {vp} mode={info['mode']} states={info['states']} errs={errs[:1]}")
                ctx.close()

            # 四态补充：1280 悬停 / 未解锁+已进化 / 减少动效
            ctx, page, errs = open_page(browser, base, 1280, 720)
            page.evaluate(PREP_JS, None)
            c = page.evaluate("() => { const c = __game.levelup.cards[1]; return { x: c.x + c.w / 2, y: c.y + c.h / 2 }; }")
            page.mouse.move(c["x"], c["y"] - 10)
            page.wait_for_timeout(220)
            page.evaluate("() => { __game.render(); __game.render(); }")
            capture(page, OUT / "levelup-v2-1280x720-hover.png")
            layout_report["viewports"]["1280x720"]["hoverStates"] = page.evaluate("() => (__game.levelup.lastCardLayouts || []).filter(Boolean).map((l) => l.state)")
            ctx.close()

            ctx, page, errs = open_page(browser, base, 1280, 720)
            page.evaluate(PREP_JS, {"stateFixture": True})
            page.wait_for_timeout(100)
            page.evaluate("() => { __game.render(); __game.render(); }")
            capture(page, OUT / "levelup-v2-1280x720-unavailable.png")
            layout_report["viewports"]["1280x720"]["unavailableStates"] = page.evaluate("() => (__game.levelup.lastCardLayouts || []).filter(Boolean).map((l) => l.state)")
            ctx.close()

            ctx, page, errs = open_page(browser, base, 1280, 720)
            page.emulate_media(reduced_motion="reduce")
            page.evaluate(PREP_JS, None)
            layout_report["viewports"]["1280x720"]["reducedMotion"] = page.evaluate("() => { const lv = __game.levelup; return { reduced: lv._isReduced(), appear: [0,1,2].map((i) => lv._appear(i)) }; }")
            capture(page, OUT / "levelup-v2-1280x720-reduced-motion.png")
            ctx.close()

            # 行为断言：picksRequired=1 / 三张不重复 / 重抽不重置 / 跳过 / 选中后未选态与关面板
            ctx, page, errs = open_page(browser, base, 960, 540)
            page.evaluate(PREP_JS, None)
            picks_report["open"] = page.evaluate("""() => { const lv = __game.levelup, p = __game.players[0];
              return { picksRequired: lv.picksRequired, picksLeft: lv.picksLeft, ids: (lv.choices || []).map((c) => c.id), unique: new Set((lv.choices || []).map((c) => c.id)).size }; }""")
            page.evaluate("() => { __game.levelup.gate = 0; }")
            rb = page.evaluate("() => { const b = __game.levelup._rerollBtn; return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }")
            page.mouse.click(rb["x"], rb["y"])
            page.wait_for_timeout(200)
            picks_report["afterReroll"] = page.evaluate("""() => { const lv = __game.levelup; lv.gate = 0;
              return { used: !!__game._rerollState.used, picksRequired: lv.picksRequired, picksLeft: lv.picksLeft,
                ids: (lv.choices || []).map((c) => c.id), unique: new Set((lv.choices || []).map((c) => c.id)).size }; }""")
            # 点第一张走真实 input 路径（含 rawEnd），记录选中态
            picks_report["afterPick"] = page.evaluate("""() => {
              const g = __game, lv = g.levelup, p = g.players[0];
              const c = lv.cards[0];
              g.input.onTap(c.x + c.w / 2, c.y + c.h / 2, true);
              lv.render(g.ctx, { backdrop: false });
              return { active: lv.active, closing: lv._closing, picked: [...lv.pickedSet], pending: p.pendingLevels,
                picksLeft: lv.picksLeft,
                states: (lv.choices || []).map((_, i) => lv._cardState(i)),
                ctas: (lv.lastCardLayouts || []).map((l) => l && l.ctaLabel), scene: g.scene, t: g.director.time }; }""")
            page.wait_for_timeout(260)
            picks_report["afterClose"] = page.evaluate("""() => { const g = __game, lv = g.levelup; lv.isFading(); g.render();
              return { active: lv.active, closing: lv._closing, choices: (lv.choices || []).length, scene: g.scene }; }""")
            ctx.close()

            ctx, page, errs = open_page(browser, base, 960, 540)
            page.evaluate(PREP_JS, None)
            page.evaluate("() => { __game.levelup.gate = 0; }")
            sb = page.evaluate("() => { const b = __game.levelup._skipBtn; return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }")
            page.mouse.click(sb["x"], sb["y"])
            page.wait_for_timeout(80)
            picks_report["afterSkip"] = page.evaluate("() => { const lv = __game.levelup, p = __game.players[0]; return { active: lv.active, pending: p.pendingLevels, scene: __game.scene }; }")
            ctx.close()

            video = None
            if not args.skip_video:
                video, vbytes = record_video(browser, base, OUT / "levelup-v2-flow-1280x720.mp4")
                print(f"[video] {video} ({vbytes} bytes webm)")
            browser.close()

        (OUT / "layout-check.json").write_text(json.dumps(layout_report, ensure_ascii=False, indent=2), encoding="utf-8")
        (OUT / "picks-check.json").write_text(json.dumps(picks_report, ensure_ascii=False, indent=2), encoding="utf-8")
        print("[json] layout-check.json / picks-check.json written")
    finally:
        proc.terminate()
        try: proc.wait(timeout=3)
        except Exception: proc.kill()

if __name__ == "__main__":
    main()
