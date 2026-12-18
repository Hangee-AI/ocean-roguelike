#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-01/02 浏览器探针：三视口组件示例页（触控 + 键盘）、模态/轻提示、主菜单单主按钮、
升级面板 6 个 SVG 图标、低画质/色弱 HUD 可读性（无运行时错误）。
输出：docs/handoff/P20-01/evidence/p20-probe.json
"""
from __future__ import annotations
import json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / "docs" / "handoff" / "P20-01" / "evidence"
OUT.mkdir(parents=True, exist_ok=True)
VIEWS = [(1280, 720), (960, 540), (390, 844)]


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    p = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                         cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}/preview.html"
    for _ in range(160):
        if p.poll() is not None:
            raise RuntimeError("server exit")
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200:
                    return p, url
        except Exception:
            time.sleep(0.05)
    p.terminate(); raise RuntimeError("server timeout")


def launch(pw):
    for cand in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


def main():
    proc, url = start_server()
    out = {"views": [], "failures": []}
    failures = out["failures"]
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for (w, h) in VIEWS:
                tag = f"{w}x{h}"
                ctx = browser.new_context(viewport={"width": w, "height": h})
                page = ctx.new_page(); page.set_default_timeout(60000)
                errs = []
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "WebSocket" not in m.text else None)
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(f"{url}?seed=scan0&tlm=off&uikit=1", wait_until="load")
                page.wait_for_function("window.__game && window.__game.uikit && window.__game.uikit.active", timeout=60000)
                page.wait_for_timeout(250)
                rec = {"view": tag, "checks": []}

                def ck(name, cond, detail=""):
                    rec["checks"].append({"name": name, "pass": bool(cond), "detail": str(detail)})
                    if not cond:
                        failures.append(f"[{tag}] {name}: {detail}")

                # 1. 组件页 5 个页签 + 无报错 + 手写散色=0（构建内）
                tabs = page.evaluate("""() => {
                  const g = __game; const u = g.uikit; const out = [];
                  for (let i = 0; i < 5; i++) { u.tab = i; u.focusIdx = 0; g.render(); out.push(u.focusables.length); }
                  return { tabs: out, active: u.active, w: g.viewW, h: g.viewH };
                }""")
                ck("5 页签可渲染", all(n > 0 for n in tabs["tabs"]), tabs)
                # 2. 触控：点主按钮（按真实坐标）
                page.evaluate("() => { const g=__game,u=g.uikit; u.tab=0; u.focusIdx=0; g.render(); }")
                pt = page.evaluate("""() => {
                  const g=__game, u=g.uikit, f=u.focusables.find(x=>x.id==='primary');
                  const sa=g.safe||{}; return { x: f.x + f.w/2 + (sa.left||0), y: f.y + f.h/2 + (sa.top||0), before: u.counter };
                }""")
                page.mouse.click(pt["x"], pt["y"])
                page.wait_for_timeout(120)
                after = page.evaluate("__game.uikit.counter")
                ck("触控：PrimaryButton 点按生效", after == pt["before"] + 1, f'{pt["before"]}->{after}')
                # 3. 键盘：ArrowRight 移动焦点、Enter 启用
                page.evaluate("() => { const g=__game,u=g.uikit; u.tab=0; u.focusIdx=0; g.render(); }")
                before_f = page.evaluate("__game.uikit.focusIdx")
                page.keyboard.press("Tab")
                after_f = page.evaluate("__game.uikit.focusIdx")
                ck("键盘：Tab 移动焦点", after_f != before_f, f"{before_f}->{after_f}")
                # focus on primary via keyboard then Enter
                page.evaluate("""() => { const g=__game,u=g.uikit; u.tab=0; u.focusIdx=u.focusables.findIndex(f=>f.id==='primary'); u._lastC=u.counter; g.render(); }""")
                page.keyboard.press("Enter")
                page.wait_for_timeout(100)
                c2 = page.evaluate("({c:__game.uikit.counter,last:__game.uikit._lastC})")
                ck("键盘：Enter 启用主按钮", c2["c"] == c2["last"] + 1, c2)
                # 4. 禁用/按下/默认三态数据存在（渲染无异常 + 状态列表）
                states = page.evaluate("""() => {
                  const g=__game,u=g.uikit; u.tab=0; g.render();
                  return { hasPrimary: u.focusables.some(f=>f.id==='primary'), hasSecondary: u.focusables.some(f=>f.id==='secondary'),
                    hasIcon: u.focusables.some(f=>String(f.id).startsWith('icon_')) };
                }""")
                ck("按钮/图标组件示例齐全", all(states.values()), states)
                # 5. 图标页：6 个 SVG 图标可点选
                icons = page.evaluate("""() => {
                  const g=__game,u=g.uikit; u.tab=2; u.selectedIcon='broadside'; g.render();
                  const ids=u.focusables.filter(f=>String(f.id).startsWith('iconpick_')).map(f=>f.id.slice(9));
                  return ids;
                }""")
                ck("图标页 6 个 SVG 图标", len(icons) == 6 and len(set(icons)) == 6, icons)
                # 6. 模态 + Esc + 轻提示 + 触控
                page.evaluate("() => { const g=__game,u=g.uikit; u.tab=4; u.focusIdx=0; g.render(); }")
                mpos = page.evaluate("""() => { const g=__game,u=g.uikit, f=u.focusables.find(x=>x.id==='modal_open'); const sa=g.safe||{}; return {x:f.x+f.w/2+(sa.left||0),y:f.y+f.h/2+(sa.top||0)}; }""")
                page.mouse.click(mpos["x"], mpos["y"]); page.wait_for_timeout(120)
                ck("触控：打开 Modal", page.evaluate("__game.uikit.modal") is True)
                page.keyboard.press("Escape"); page.wait_for_timeout(100)
                ck("键盘：Esc 关闭 Modal", page.evaluate("__game.uikit.modal") is False)
                page.evaluate("() => { const g=__game,u=g.uikit; u.showToast('测试轻提示'); g.render(); }")
                ck("Toast 状态", page.evaluate("__game.uikit.toast") == "测试轻提示")
                # 7. 主菜单：唯一主按钮 + 触控热区 >=44 + 关闭组件页
                page.evaluate("() => { __game.uikit.close(); __game.running=false; __game.menu._closeModals&&__game.menu._closeModals(); __game.render(); }")
                menu = page.evaluate("""() => {
                  const g=__game, m=g.menu; const ps=m.buttons.filter(b=>b.primary);
                  const minH = Math.min(...m.buttons.map(b=>b.h));
                  return { primaries: ps.length, startH: (ps[0]||{}).h||0, minBtnH: minH, buttons: m.buttons.length };
                }""")
                ck("主菜单一屏唯一主按钮", menu["primaries"] == 1, menu)
                ck("主菜单主按钮触控 ≥44", menu["startH"] >= 44, menu)
                # 8. 低画质 + 色弱档 HUD 可渲染（形状+文字线索不丢）
                cb = page.evaluate("""() => {
                  const g=__game;
                  g.settings.data.colorblind = true; g.settings.data.quality = 'low'; g.settings.save();
                  g.menu.selectedMode = g.menu.modes.findIndex(m=>m.id==='solo'); g.startRun();
                  if (g._pendingStart) { for (let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
                  const p=g.players[0]; if (g.levelup && g.levelup._hardClose) g.levelup._hardClose();
                  g.director.time = 12; g.fade=0; g.update(1/30); g.render();
                  const pal = g.settings.palette();
                  return { colorblind: pal.danger !== pal.safe, danger: pal.danger, safe: pal.safe,
                    tier: g.renderTier, scene: g.scene, running: g.running };
                }""")
                ck("低画质+色弱档 HUD 可分辨预警/拾取", cb["colorblind"] and cb["scene"] == "game", cb)
                ck("无 console/page 错误", len(errs) == 0, errs[:3])
                out["views"].append(rec)
                ctx.close()
            browser.close()
    finally:
        try: proc.terminate()
        except Exception: pass
    out["ok"] = len(failures) == 0
    (OUT / "p20-probe.json").write_text(json.dumps(out, ensure_ascii=False, indent=2))
    total = sum(len(v["checks"]) for v in out["views"])
    print(f"P20 probe: {total - len(failures)}/{total} PASS; failures={len(failures)}")
    for f in failures:
        print("FAIL", f)
    sys.exit(0 if out["ok"] else 1)


if __name__ == "__main__":
    main()
