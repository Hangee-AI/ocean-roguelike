#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-01/02 真实构建浏览器截图：三视口（1280×720 / 960×540 / 390×844）
菜单 / 升级三选（含 6 个 SVG 图标两组）/ HUD / 组件样张 / 图标页 / 模态。
用法：
  python3 capture_p20.py --repo <repo> --out <dir> [--prefix new] [--old]
"""
from __future__ import annotations
import argparse, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

VIEWS = [(1280, 720), (960, 540), (390, 844)]

LEVELUP_JS = """(choices) => {
  const g = __game;
  g.menu._closeModals && g.menu._closeModals();
  g.menu.selectedMode = g.menu.modes.findIndex(m => m.id === 'solo');
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  const q = g.players[0];
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.levelup && g.levelup.active) g.levelup.close();
  for (const k of Object.keys(q.weapons)) q.weapons[k] = 0;
  Object.assign(q.weapons, { broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, net: 1,
    frost: 2, tide: 1, charge: 2, ram: 1, whaleoil: 2, dolphin: 2, school: 1 });
  if (q.cannon && q.cannon.setLevel) q.cannon.setLevel(3);
  for (const k of ['lightning','lantern','frost','charge','whaleoil','dolphin']) if (q[k] && q[k].setLevel) q[k].setLevel(q.weapons[k]);
  q.pendingLevels = 2; g._pendingLevels = 2;
  g.director.time = 50;
  g._openChoices(q, { source: 'natural' });
  if (g.levelup && g.levelup.active) {
    if (choices) {
      g.levelup.choices = choices;
      if (typeof g.levelup._layout === 'function') g.levelup._layout();
      g.levelup.choices.forEach(c => { if (g.levelup._p2EnsureNewWeapon) g.levelup._p2EnsureNewWeapon = null; });
    }
    g.levelup.gate = 0; g.levelup.time = 2;
  }
  g.render();
}"""

HUD_JS = """() => {
  const g = __game, p = g.players[0];
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.levelup) { if (g.levelup._hardClose) g.levelup._hardClose(); else g.levelup.close(); }
  p.pendingLevels = 0; g._pendingLevels = 0;
  if (g._openingCard !== undefined) g._openingCard = true;
  if (g.hud) { g.hud.intro = null; g.hud.hideBanner = false; g.hud.banner = null; g.hud.score = 2; }
  g._cine = null;
  if (g.hud && g.hud.onEvent) g.hud.onEvent({ type: 'clear' });
  p.items = ['recon'];
  p.buffs.recon = 6; p.buffs.sonar = 10;
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  Object.assign(p.weapons, { broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, net: 1, frost: 2, tide: 1, charge: 2, ram: 1 });
  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
  for (const k of ['lightning','lantern','frost','charge']) if (p[k] && p[k].setLevel) p[k].setLevel(2);
  g.director.time = 12;
  for (let i = 0; i < 4; i++) g.update(1 / 30);
  if (g.hud && g.hud.score !== undefined) g.hud.score = 2;
  if (g.hud && g.hud.feed) g.hud.feed = [];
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
                page.evaluate("window.__game.running=false; window.__game.menu._closeModals&&window.__game.menu._closeModals(); window.__game.render()")
                page.wait_for_timeout(140)
                page.screenshot(path=str(out / f"{a.prefix}_menu_{tag}.png"))
                page.evaluate(LEVELUP_JS, None)
                page.wait_for_timeout(160)
                page.screenshot(path=str(out / f"{a.prefix}_levelup_{tag}.png"))
                if not a.old:
                    page.evaluate(LEVELUP_JS, page.evaluate(CARD_A))
                    page.wait_for_timeout(120)
                    page.screenshot(path=str(out / f"{a.prefix}_levelup_icons_a_{tag}.png"))
                    page.evaluate(LEVELUP_JS, page.evaluate(CARD_B))
                    page.wait_for_timeout(120)
                    page.screenshot(path=str(out / f"{a.prefix}_levelup_icons_b_{tag}.png"))
                page.evaluate(HUD_JS)
                page.wait_for_timeout(160)
                page.screenshot(path=str(out / f"{a.prefix}_hud_{tag}.png"))
                if not a.old:
                    page.evaluate("""() => { const g=__game; g.uikit.resize(g.viewW,g.viewH); g.uikit.setSafe(g.safe); g.uikit.open(); g.uikit.tab=0; g.uikit.focusIdx=0; g.uikit.update(0.016); g.render(); }""")
                    page.wait_for_timeout(120)
                    page.screenshot(path=str(out / f"{a.prefix}_uikit_{tag}.png"))
                    page.evaluate("""() => { const g=__game; g.uikit.tab=2; g.uikit.selectedIcon='broadside'; g.uikit.update(0.016); g.render(); }""")
                    page.wait_for_timeout(100)
                    page.screenshot(path=str(out / f"{a.prefix}_icons_{tag}.png"))
                    page.evaluate("""() => { const g=__game; g.uikit.tab=4; g.uikit.modal=true; g.uikit.update(0.016); g.render(); }""")
                    page.wait_for_timeout(100)
                    page.screenshot(path=str(out / f"{a.prefix}_modal_{tag}.png"))
                if errs:
                    print(f"[{tag}] page errors:", errs[:3])
                ctx.close()
            browser.close()
    finally:
        try: proc.terminate()
        except Exception: pass
    print("saved", a.prefix, "to", out)


if __name__ == "__main__":
    main()
