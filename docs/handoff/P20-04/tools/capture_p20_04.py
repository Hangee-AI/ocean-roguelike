#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-04 真机位截图：三视口三选 / 6 图标 / 按下·选中态 / 色弱 / Boss 预警层级 / 契约卡。
用法：
  python3 capture_p20_04.py --repo <repo> --out <dir> --prefix new
  python3 capture_p20_04.py --repo <old_repo> --out <dir> --prefix old --old
"""
from __future__ import annotations
import argparse, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

VIEWS = [(1280, 720), (960, 540), (390, 844)]

SETUP = """() => {
  const g = __game; g.running = false;
  g.menu._closeModals && g.menu._closeModals();
  g.menu.selectedMode = g.menu.modes.findIndex(m => m.id === 'solo'); g.startRun();
  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
  const q = g.players[0]; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.hud) { g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.banner = null; g.hud.hideBanner = false; g.hud.modalCompact = false; }
  if (g.levelup && g.levelup.active) { if (g.levelup._hardClose) g.levelup._hardClose(); else g.levelup.close(); }
  if (g.contracts && g.contracts.activeOffer) g.contracts.disposeRun();
  for (const k of Object.keys(q.weapons)) q.weapons[k] = 0;
  Object.assign(q.weapons, { broadside: 2, sail: 1, lightning: 1, compass: 1, lantern: 2, net: 1, tide: 1 });
  if (q.cannon && q.cannon.setLevel) q.cannon.setLevel(2);
  q.pendingLevels = 2; g._pendingLevels = 2; q._naturalChoicePicks = 2;
  g.director.time = 50;
  g._openChoices(q, { source: 'natural' });
  const lv = g.levelup;
  if (lv && lv.active) { lv.gate = 0; lv.time = 2; }
  g.render();
}"""

INJECT = """(choices) => {
  const g = __game, lv = g.levelup;
  lv.choices = choices;
  lv.pickedSet = new Set(); lv.pickedList = []; lv.picksLeft = lv.picksRequired; lv.picked = -1;
  if (lv._stamps) lv._stamps = new Map();
  if (typeof lv._layout === 'function') lv._layout();
  lv.gate = 0; lv.time = 2;
  g.render();
}"""

CARD_A = """[
  { kind: 'broadside', id: 'broadside', title: '舷侧火炮', desc: '每舷 5 发 · 伤害 14 · 当前 Lv3', level: 'Lv3 → Lv4' },
  { kind: 'lightning', id: 'lightning', title: '引雷桅杆', desc: '落雷点杀 · 命中湿身连锁', level: 'Lv2 → Lv3' },
  { kind: 'lightning', id: 'evolveLightning', evolve: true, icon: 'evo_lightning', title: '进化 · 风暴之心', desc: '多重连锁闪电，雷云在桅顶盘成风暴眼', level: '形态质变' }
]"""
CARD_B = """[
  { kind: 'sail', id: 'sail', title: '风帆', desc: '航速 +6%/级 · 舷炮进化线', level: 'Lv1 → Lv2' },
  { kind: 'compass', id: 'compass', title: '罗盘', desc: '雷击连锁范围 +15%/级 · Lv3 额外连锁 +1', level: 'Lv1 → Lv2' },
  { kind: 'broadside', id: 'evolve', evolve: true, icon: 'evo_broadside', title: '进化 · 连环炮阵', desc: '每舷扇形 5 连发，炮口重排、齐射更密', level: '形态质变' }
]"""


def start_server(repo: pathlib.Path):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                            cwd=str(repo), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}/preview.html"
    for _ in range(200):
        if proc.poll() is not None:
            raise RuntimeError(f"server exit {proc.returncode}")
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200:
                    return proc, url
        except Exception:
            time.sleep(0.05)
    proc.terminate(); raise RuntimeError("server timeout")


def launch(pw):
    for cand in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--prefix", default="new")
    ap.add_argument("--old", action="store_true")
    a = ap.parse_args()
    repo = pathlib.Path(a.repo).resolve(); out = pathlib.Path(a.out).resolve(); out.mkdir(parents=True, exist_ok=True)
    proc, url = start_server(repo)
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for (w, h) in VIEWS:
                tag = f"{w}x{h}"
                ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
                page = ctx.new_page(); errs = []
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "WebSocket" not in m.text else None)
                page.goto(f"{url}?seed=scan0&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
                page.wait_for_timeout(120)
                page.evaluate(SETUP)
                page.wait_for_timeout(140)
                page.screenshot(path=str(out / f"{a.prefix}_levelup_{tag}.png"))
                if not a.old:
                    page.evaluate(INJECT, page.evaluate(CARD_A))
                    page.wait_for_timeout(120)
                    page.screenshot(path=str(out / f"{a.prefix}_levelup_icons_a_{tag}.png"))
                    page.evaluate(INJECT, page.evaluate(CARD_B))
                    page.wait_for_timeout(120)
                    page.screenshot(path=str(out / f"{a.prefix}_levelup_icons_b_{tag}.png"))
                if tag == "960x540" and not a.old:
                    # 按下态
                    page.evaluate("""() => {
                      const g = __game, lv = g.levelup, q = g.players[0];
                      q.pendingLevels = 2; g._pendingLevels = 2;
                      g._openChoices(q, { source: 'natural' });
                      lv.gate = 0; lv.time = 2; g.render();
                      const c = lv.cards[0]; lv.onTap(c.x + c.w / 2, c.y + c.h / 2);
                      lv._press = { idx: 0, t: 0.1 }; g.render();
                    }""")
                    page.wait_for_timeout(100)
                    page.screenshot(path=str(out / f"{a.prefix}_levelup_pressed_{tag}.png"))
                    # 选中/盖章态（双选进度 1/2 + 已选印）
                    page.evaluate("""() => {
                      const g = __game, lv = g.levelup;
                      lv._press = { idx: -1, t: 0 }; g._pickChoice(0);
                      lv._stamps.set(0, 0.58); g.render();
                    }""")
                    page.wait_for_timeout(90)
                    page.screenshot(path=str(out / f"{a.prefix}_levelup_selected_{tag}.png"))
                    # 色弱档
                    page.evaluate("""() => {
                      const g = __game, lv = g.levelup;
                      if (lv.active) lv._hardClose();
                      g.settings.data.colorblind = true;
                      g.players[0].pendingLevels = 2; g._pendingLevels = 2;
                      g._openChoices(g.players[0], { source: 'natural' });
                      lv.gate = 0; lv.time = 2; g.render();
                    }""")
                    page.wait_for_timeout(120)
                    page.screenshot(path=str(out / f"{a.prefix}_levelup_colorblind_{tag}.png"))
                    page.evaluate("() => { __game.settings.data.colorblind = false; }")
                    # 模态下的 Boss 预警 / 战斗状态
                    page.evaluate("""() => {
                      const g = __game, lv = g.levelup;
                      if (lv.active) lv._hardClose();
                      g.players[0].pendingLevels = 2; g._pendingLevels = 2;
                      g._openChoices(g.players[0], { source: 'natural' });
                      lv.gate = 0; lv.time = 2; lv.colorblind = false;
                      g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null;
                      g.hud.banner = { text: '巨兽来袭 · BOSS 预警', t: 2, dur: 2.6, color: '#fff', priority: 2 };
                      g.render();
                    }""")
                    page.wait_for_timeout(120)
                    page.screenshot(path=str(out / f"{a.prefix}_levelup_boss_{tag}.png"))
                    page.evaluate("() => { const g = __game; g.hud.banner = null; if (g.levelup.active) g.levelup._hardClose(); }")
                    # 契约卡（复用同一卡框）
                    page.evaluate("""() => {
                      const g = __game, c = g.contracts;
                      if (!c) return;
                      c.resetRun(); c.openOffer('heavyTide'); c.activeOffer.t = 0.6; g.render();
                    }""")
                    page.wait_for_timeout(120)
                    page.screenshot(path=str(out / f"{a.prefix}_contract_{tag}.png"))
                    page.evaluate("() => { const g = __game; if (g.contracts) g.contracts.disposeRun(); }")
                if errs:
                    print(f"[{tag}] page errors:", errs[:3])
                ctx.close()
            browser.close()
    finally:
        try:
            proc.terminate()
        except Exception:
            pass
    print("saved", a.prefix, "to", out)


if __name__ == "__main__":
    main()
