#!/usr/bin/env python3
# B2-20 三套输入原型：真 Chrome 分步截图 + console/pageerror 采集
# 复现：仓库根目录起 http.server，然后
#   REPO_ROOT=$(git rev-parse --show-toplevel) B2_20_BASE=http://127.0.0.1:8123/preview.html \
#     python docs/handoff/B2/W3-B2-20/artifacts/b220_e2e.py
# 依赖：playwright（外部 venv 安装；不写进主包）
import json, os, pathlib, sys, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("B2_20_BASE", "http://127.0.0.1:8123/preview.html")
ROOT = pathlib.Path(os.environ.get("REPO_ROOT") or pathlib.Path(__file__).resolve().parents[5])
SHOT = ROOT / "docs/handoff/B2/W3-B2-20/screenshots"
ART = ROOT / "docs/handoff/B2/W3-B2-20/artifacts"
SHOT.mkdir(parents=True, exist_ok=True)
ART.mkdir(parents=True, exist_ok=True)

report = {"scenarios": {}, "console": [], "pageerror": [], "notes": []}


def attach(page, tag):
    def on_console(msg):
        if msg.type in ("error", "warning"):
            report["console"].append({"scenario": tag, "type": msg.type, "text": msg.text[:500]})

    def on_pageerror(err):
        report["pageerror"].append({"scenario": tag, "text": str(err)[:800]})

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)


def ev(page, expr):
    return page.evaluate(expr)


def shot(page, name):
    page.screenshot(path=str(SHOT / name))
    return name


def wait_ready(page):
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
    page.wait_for_timeout(600)


def world_to_game(page, key_down="ArrowDown", key_ok="Enter"):
    """只用按键/手柄把海图走完：剧情卡 → 区域 → 启航。"""
    for i in range(40):
        sc = ev(page, "window.__game.scene")
        if sc == "game":
            return True
        info = ev(page, """(() => {
          const g = window.__game;
          const items = g._focusItems();
          const it = items[Math.min(g._focusIdx, items.length - 1)] || null;
          return { scene: g.scene, story: !!(g.world && g.world.storyCard),
                   id: it && it.id, kind: it && it.kind, n: items.length };
        })()""")
        if info["story"]:
            page.keyboard.press(key_ok)
        elif info["kind"] == "launch":
            page.keyboard.press(key_ok)
        elif info["kind"] in ("region", "clue", "quick", "random"):
            page.keyboard.press(key_ok)  # 选中后焦点自动跳到「启航」
        elif info["kind"] == "tab":
            page.keyboard.press(key_ok)
        else:
            page.keyboard.press(key_down)
        page.wait_for_timeout(320)
    return ev(page, "window.__game.scene") == "game"


def keyboard_scenario(browser):
    tag = "keyboard"
    ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
    page = ctx.new_page()
    attach(page, tag)
    logs = {}
    page.goto(BASE, wait_until="load")
    wait_ready(page)
    logs["device"] = ev(page, "window.__game.input.deviceInfo()")
    # 先按一次方向键把提示切到键盘，再回到默认焦点「起锚出海」
    page.keyboard.press("ArrowDown")
    page.wait_for_timeout(150)
    page.keyboard.press("ArrowUp")
    page.wait_for_timeout(150)
    logs["device_after_key"] = ev(page, "window.__game.input.deviceInfo()")
    logs["screen_menu"] = shot(page, "10-menu-keyboard-960x540.png")
    logs["focus_menu"] = ev(page, "(() => { const g=window.__game; const i=g._focusItems()[g._focusIdx]; return i && i.id; })()")
    page.keyboard.press("Enter")
    page.wait_for_timeout(1200)
    logs["scene_after_enter"] = ev(page, "window.__game.scene")
    ok = world_to_game(page)
    logs["world_to_game"] = ok
    page.wait_for_timeout(1400)
    logs["scene_game"] = ev(page, "window.__game.scene")
    logs["screen_game"] = shot(page, "20-game-keyboard-960x540.png")

    # 移动：D 键 0.6s
    p0 = ev(page, "(() => { const s=window.__game.players[0].ship; return {x:s.x,y:s.y}; })()")
    page.keyboard.down("d")
    page.wait_for_timeout(600)
    page.keyboard.up("d")
    page.wait_for_timeout(250)
    p1 = ev(page, "(() => { const s=window.__game.players[0].ship; return {x:s.x,y:s.y}; })()")
    logs["move"] = {"dx": round(p1["x"] - p0["x"], 2), "dy": round(p1["y"] - p0["y"], 2)}
    # 冲刺：空格
    ev(page, "window.__game.players[0].actions.dashCd = 0")
    page.keyboard.press("Space")
    page.wait_for_timeout(160)
    logs["dash_cd"] = ev(page, "window.__game.players[0].actions.dashCd")
    # 技能：J
    ev(page, "window.__game.players[0].skill.cd = 0")
    page.keyboard.press("j")
    page.wait_for_timeout(160)
    logs["skill_cd"] = ev(page, "window.__game.players[0].skill.cd")
    logs["screen_game_action"] = shot(page, "21-game-keyboard-action-960x540.png")

    # 升级三选一：键盘 ←/→ + Enter
    ev(page, "(() => { const g=window.__game; g._gainXp(g.players[0], 999999); return g.players[0].level; })()")
    page.wait_for_timeout(1200)
    logs["levelup_probe"] = ev(page, """({scene:__game.scene, running:__game.running, paused:__game.paused,
      level:__game.players[0].level, pending:__game.players[0].pendingLevels,
      active:!!(__game.levelup && __game.levelup.active), wreck:__game.players[0].wreck,
      hp:__game.players[0].ship.hp})""")
    print("LEVELUP_PROBE", logs["levelup_probe"], flush=True)
    page.wait_for_function("window.__game.levelup && window.__game.levelup.active", timeout=20000)
    # 只留一级待选，验证一次键盘选卡即可关面板（连升 34 级会一直弹）
    ev(page, "window.__game.players[0].pendingLevels = 1")
    page.wait_for_timeout(500)
    logs["levelup_active"] = ev(page, "window.__game.levelup.active")
    logs["levelup_focus"] = ev(page, "(() => { const g=window.__game; const i=g._focusItems()[g._focusIdx]; return i && i.id; })()")
    logs["screen_levelup"] = shot(page, "30-levelup-keyboard-960x540.png")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(150)
    page.keyboard.press("Enter")
    for _ in range(8):
        page.wait_for_timeout(450)
        if not ev(page, "window.__game.levelup.active"):
            break
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(80)
        page.keyboard.press("Enter")
    logs["levelup_closed"] = not ev(page, "window.__game.levelup.active")
    logs["level_after_pick"] = ev(page, "window.__game.players[0].level")
    logs["screen_after_pick"] = shot(page, "31-game-after-pick-960x540.png")

    # 暂停 / 继续
    page.keyboard.press("Escape")
    page.wait_for_timeout(350)
    logs["paused"] = ev(page, "window.__game.paused")
    logs["screen_pause"] = shot(page, "40-pause-keyboard-960x540.png")
    page.keyboard.press("Escape")
    page.wait_for_timeout(350)
    logs["resumed"] = not ev(page, "window.__game.paused")

    # 结算 → 键盘重开
    ev(page, "window.__game._finishRun(false)")
    page.wait_for_function("window.__game.scene === 'result' && window.__game.result.active", timeout=15000)
    page.wait_for_timeout(900)
    logs["result_focus"] = ev(page, "(() => { const g=window.__game; const i=g._focusItems()[g._focusIdx]; return i && i.id; })()")
    logs["screen_result"] = shot(page, "50-result-keyboard-960x540.png")
    page.keyboard.press("Enter")
    page.wait_for_function("window.__game.scene === 'game'", timeout=30000)
    page.wait_for_timeout(900)
    logs["restarted_scene"] = ev(page, "window.__game.scene")
    logs["restarted_result_active"] = ev(page, "window.__game.result.active")
    logs["screen_restart"] = shot(page, "51-restart-keyboard-960x540.png")

    report["scenarios"][tag] = logs
    ctx.close()


FAKE_PAD = """
window.__fakePad = {
  index: 0, id: 'Mock Standard Pad (B2-20 prototype)', connected: true, mapping: 'standard',
  axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })),
};
navigator.getGamepads = () => [window.__fakePad, null, null, null];
"""


def pad_state(page, axes=None, down=None, up=None):
    page.evaluate("""(o) => {
      const p = window.__fakePad;
      if (o.axes) p.axes = o.axes;
      for (const i of (o.down || [])) { p.buttons[i].pressed = true; p.buttons[i].value = 1; }
      for (const i of (o.up || [])) { p.buttons[i].pressed = false; p.buttons[i].value = 0; }
    }""", {"axes": axes, "down": down or [], "up": up or []})


def gamepad_scenario(browser):
    tag = "gamepad"
    ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
    ctx.add_init_script(FAKE_PAD)
    page = ctx.new_page()
    attach(page, tag)
    logs = {}
    page.goto(BASE, wait_until="load")
    wait_ready(page)
    # 推一下摇杆让设备检测切到手柄
    pad_state(page, axes=[0.9, 0])
    page.wait_for_timeout(350)
    pad_state(page, axes=[0, 0])
    page.wait_for_timeout(200)
    logs["device"] = ev(page, "window.__game.input.deviceInfo()")
    logs["screen_menu"] = shot(page, "11-menu-gamepad-960x540.png")

    # A 确认进海图
    pad_state(page, down=[0]); page.wait_for_timeout(160); pad_state(page, up=[0])
    page.wait_for_timeout(1200)
    logs["scene_after_a"] = ev(page, "window.__game.scene")
    # 海图：十字键下 + A（与键盘同一套焦点）
    for i in range(40):
        if ev(page, "window.__game.scene") == "game":
            break
        info = ev(page, """(() => {
          const g = window.__game;
          const items = g._focusItems();
          const it = items[Math.min(g._focusIdx, items.length - 1)] || null;
          return { story: !!(g.world && g.world.storyCard), kind: it && it.kind, id: it && it.id };
        })()""")
        if info["story"] or info["kind"] in ("launch", "region", "clue", "quick", "random", "tab"):
            pad_state(page, down=[0]); page.wait_for_timeout(140); pad_state(page, up=[0])
        else:
            pad_state(page, down=[13]); page.wait_for_timeout(140); pad_state(page, up=[13])
        page.wait_for_timeout(360)
    page.wait_for_timeout(1500)
    logs["scene_game"] = ev(page, "window.__game.scene")
    logs["screen_game"] = shot(page, "22-game-gamepad-960x540.png")

    # 左摇杆移动
    p0 = ev(page, "(() => { const s=window.__game.players[0].ship; return {x:s.x,y:s.y}; })()")
    pad_state(page, axes=[0.92, 0.15])
    page.wait_for_timeout(650)
    pad_state(page, axes=[0, 0])
    page.wait_for_timeout(250)
    p1 = ev(page, "(() => { const s=window.__game.players[0].ship; return {x:s.x,y:s.y}; })()")
    logs["move"] = {"dx": round(p1["x"] - p0["x"], 2), "dy": round(p1["y"] - p0["y"], 2)}
    # RB 冲刺 / LB 技能
    ev(page, "window.__game.players[0].actions.dashCd = 0")
    pad_state(page, down=[5]); page.wait_for_timeout(150); pad_state(page, up=[5])
    page.wait_for_timeout(150)
    logs["dash_cd"] = ev(page, "window.__game.players[0].actions.dashCd")
    ev(page, "window.__game.players[0].skill.cd = 0")
    pad_state(page, down=[4]); page.wait_for_timeout(150); pad_state(page, up=[4])
    page.wait_for_timeout(150)
    logs["skill_cd"] = ev(page, "window.__game.players[0].skill.cd")
    # Start 暂停
    pad_state(page, down=[9]); page.wait_for_timeout(160); pad_state(page, up=[9])
    page.wait_for_timeout(300)
    logs["paused"] = ev(page, "window.__game.paused")
    logs["screen_pause"] = shot(page, "41-pause-gamepad-960x540.png")
    pad_state(page, down=[9]); page.wait_for_timeout(160); pad_state(page, up=[9])
    page.wait_for_timeout(300)
    logs["resumed"] = not ev(page, "window.__game.paused")

    # 结算 → A 重开
    ev(page, "window.__game._finishRun(false)")
    page.wait_for_function("window.__game.scene === 'result' && window.__game.result.active", timeout=15000)
    page.wait_for_timeout(900)
    logs["result_focus"] = ev(page, "(() => { const g=window.__game; const i=g._focusItems()[g._focusIdx]; return i && i.id; })()")
    logs["screen_result"] = shot(page, "52-result-gamepad-960x540.png")
    pad_state(page, down=[0]); page.wait_for_timeout(160); pad_state(page, up=[0])
    page.wait_for_function("window.__game.scene === 'game'", timeout=30000)
    page.wait_for_timeout(900)
    logs["restarted_scene"] = ev(page, "window.__game.scene")
    logs["screen_restart"] = shot(page, "53-restart-gamepad-960x540.png")

    # 拔出手柄：必须有可见提示而不是静默失败
    page.evaluate("window.__fakePad.connected = false")
    page.wait_for_timeout(500)
    logs["after_unplug"] = ev(page, "window.__game.input.deviceInfo()")
    logs["unplug_hint"] = ev(page, "window.__game._inputHintMsg")
    logs["screen_unplug"] = shot(page, "54-gamepad-unplugged-960x540.png")

    report["scenarios"][tag] = logs
    ctx.close()


def touch_scenario(browser):
    tag = "touch"
    ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
    page = ctx.new_page()
    attach(page, tag)
    logs = {}
    page.goto(BASE + "?auto=1", wait_until="load")
    page.wait_for_function("window.__game && window.__game.scene === 'game'", timeout=90000)
    page.wait_for_timeout(1500)
    logs["device_before"] = ev(page, "window.__game.input.deviceInfo()")
    # 拖动 = 虚拟摇杆
    page.mouse.move(430, 320)
    page.mouse.down()
    page.mouse.move(560, 320, steps=8)
    page.wait_for_timeout(450)
    logs["touch_channel"] = ev(page, """(() => {
      const c = window.__game.input.channels[0];
      return { active: c.active, dx: +c.dx.toFixed(2), dy: +c.dy.toFixed(2), mag: +c.mag.toFixed(2) };
    })()""")
    logs["device_during_touch"] = ev(page, "window.__game.input.deviceInfo()")
    logs["screen_touch_stick"] = shot(page, "60-game-touch-stick-960x540.png")

    # 触摸占用时按键盘 W：位移必须仍然只听触摸（不叠加）
    page.keyboard.down("w")
    page.wait_for_timeout(350)
    logs["touch_vs_keyboard"] = ev(page, """(() => {
      const c = window.__game.input.channels[0];
      return { active: c.active, dx: +c.dx.toFixed(2), dy: +c.dy.toFixed(2), mag: +c.mag.toFixed(2),
               device: window.__game.input.deviceInfo().device };
    })()""")
    page.keyboard.up("w")
    page.mouse.up()
    page.wait_for_timeout(250)
    logs["touch_release"] = ev(page, "(() => { const c=window.__game.input.channels[0]; return {active:c.active, mag:c.mag}; })()")

    # 双击冲刺 + 同时按空格：只允许一次成功冲刺
    ev(page, """(() => {
      const g = window.__game;
      g.players[0].actions.dashCd = 0;
      window.__dashOk = 0;
      const a = g.players[0].actions;
      if (!a.__wrapped) {
        const orig = a.tryDash.bind(a);
        a.tryDash = (...args) => { const r = orig(...args); if (r) window.__dashOk++; return r; };
        a.__wrapped = true;
      }
    })()""")
    page.mouse.click(470, 300)
    page.wait_for_timeout(90)
    page.mouse.click(472, 301)
    page.keyboard.press("Space")
    page.wait_for_timeout(500)
    logs["double_dash"] = ev(page, "({ ok: window.__dashOk, cd: window.__game.players[0].actions.dashCd })")
    logs["screen_touch_dash"] = shot(page, "61-game-touch-dash-960x540.png")

    report["scenarios"][tag] = logs
    ctx.close()


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True,
                                     args=["--js-flags=--expose-gc", "--autoplay-policy=no-user-gesture-required"])
        try:
            keyboard_scenario(browser)
            gamepad_scenario(browser)
            touch_scenario(browser)
        except Exception as exc:
            print("SCENARIO_EXCEPTION", repr(exc), flush=True)
            print("PAGEERRORS", json.dumps(report["pageerror"], ensure_ascii=False)[:3000], flush=True)
            print("CONSOLE", json.dumps([c for c in report["console"] if c["type"] == "error"], ensure_ascii=False)[:3000], flush=True)
            raise
        finally:
            browser.close()
    (ART / "e2e-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    errs = [c for c in report["console"] if c["type"] == "error"] + report["pageerror"]
    print("CONSOLE_ERRORS:", len(errs))
    return 0 if not errs else 2


if __name__ == "__main__":
    sys.exit(main())
