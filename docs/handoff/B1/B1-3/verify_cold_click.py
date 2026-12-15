#!/usr/bin/env python3
"""B1-3 real cold-start click acceptance; no response shim or game-state setup.

Each 320/390 case uses a brand-new browser context, opens preview.html directly,
enters the chart through a real pointer click on the menu's 海图 button, and tests
the first automatically opened lagoon_intro card. No enterWorld/openStory call,
no localStorage seeding/clearing, no route rewriting, no startRun stub.

1280x720 is expected to expose the independent main-side menu.js gap/ch crash.
It is recorded BLOCKED, never bypassed.
"""
from __future__ import annotations

import functools
import http.server
import json
import os
from pathlib import Path
import socketserver
import subprocess
import threading
import time

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
SHOTS = HERE / "screenshots" / "cold-start"
VIDEOS = HERE / "videos" / "cold-start"
LOGS = HERE / "logs"
for d in (SHOTS, VIDEOS, LOGS):
    d.mkdir(parents=True, exist_ok=True)

VIEWPORTS = [(320, 568), (390, 844), (1280, 720)]


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    handler = functools.partial(Handler, directory=str(ROOT))
    server = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/preview.html"


def launch_browser(pw):
    candidates = [os.environ.get("B13_CHROME"), "/opt/google/chrome/chrome", "/usr/bin/google-chrome"]
    for exe in candidates:
        if exe and Path(exe).exists():
            return pw.chromium.launch(headless=True, executable_path=exe, args=["--no-sandbox", "--enable-unsafe-swiftshader"])
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--enable-unsafe-swiftshader"])


def attach_errors(page):
    data = {"consoleErrors": [], "pageErrors": []}
    page.on("pageerror", lambda exc: data["pageErrors"].append({"message": str(exc), "stack": exc.stack}))
    page.on("console", lambda msg: data["consoleErrors"].append(msg.text) if msg.type == "error" else None)
    return data


def tap(page, width, x, y):
    if width < 800:
        page.touchscreen.tap(x, y)
    else:
        page.mouse.click(x, y)


def rect(page, value):
    return value


def point_in(r, x, y):
    return bool(r and r["x"] <= x <= r["x"] + r["w"] and r["y"] <= y <= r["y"] + r["h"])


def install_counters(page):
    """Wrap methods for observation only; do not alter state or suppress actions."""
    page.evaluate("""() => {
      const g = window.__game;
      const b = window.__b13cold = {tapCalls:0, launchCalls:0, backCalls:0, actions:[]};
      const input = g.input;
      const origTap = input.onTap;
      input.onTap = function(x,y,primary=true) { b.tapCalls++; return origTap.call(this,x,y,primary); };
      const origLaunch = g.launchRegion.bind(g);
      g.launchRegion = function(id, quick=false) { b.launchCalls++; return origLaunch(id, quick); };
      const origBack = g._toMenu.bind(g);
      g._toMenu = function() { b.backCalls++; return origBack(); };
      const origAction = g._worldAction.bind(g);
      g._worldAction = function(act) {
        if (act) b.actions.push({type:act.type, at:performance.now()});
        return origAction(act);
      };
    }""")


def state(page):
    return page.evaluate("""() => {
      const g=window.__game, w=g && g.world;
      if (!g || !w) return {scene:g && g.scene, hasWorld:!!w};
      const plain=r=>r?{x:r.x,y:r.y,w:r.w,h:r.h}:null;
      return {
        scene:g.scene,
        worldReady:!!g._worldReady,
        open:w.storyOpen(), storyId:w.storyCard && w.storyCard.id,
        storyMode:w.storyCard && w.storyCard.mode,
        sel:JSON.parse(JSON.stringify(w.sel)), mode:w.mode,
        storyRect:plain(w.storyRect), storyBtn:plain(w.storyBtn), storyHit:plain(w.storyHit),
        launchRect:plain(w.launchRect), voyage:!!w.voyage,
        counters:{...window.__b13cold},
      };
    }""")


def delta(after, before, key):
    return after["counters"][key] - before["counters"][key]


def enter_world_through_menu(page, width):
    button = page.evaluate("""() => {
      const b=__game.menu.buttons.find(x=>x.id==='world');
      return b ? {x:b.x+b.w/2,y:b.y+b.h/2,w:b.w,h:b.h} : null;
    }""")
    assert button, "菜单缺少 world 按钮"
    tap(page, width, button["x"], button["y"])
    page.wait_for_function("__game.scene === 'world' && __game.world.storyOpen()", timeout=15000)
    page.wait_for_timeout(120)
    return button


def run_cold_case(browser, url, width, height, kind, round_no, record_video):
    name = f"{width}x{height}"
    context = browser.new_context(
        viewport={"width": width, "height": height}, device_scale_factor=1,
        has_touch=width < 800,
        record_video_dir=str(VIDEOS) if record_video else None,
        record_video_size={"width": width, "height": height} if record_video else None,
    )
    page = context.new_page()
    errors = attach_errors(page)
    video_path = None
    if record_video:
        video_path = page.video.path()
    item = {
        "viewport": name, "kind": kind, "round": round_no,
        "freshContext": True, "injectedState": False, "routeShim": False,
        "storageSeededOrCleared": False, "entry": "real pointer: menu 海图 -> auto story",
    }
    try:
        page.goto(url, wait_until="domcontentloaded", timeout=30000)
        page.wait_for_function("window.__game && __game.menu && __game.world && __game.scene === 'menu'", timeout=30000)
        # Wait for the normal initial bake only to avoid the loading overlay; no state changes.
        try:
            page.wait_for_function("__game._worldReady === true", timeout=60000)
        except Exception:
            pass
        page.wait_for_timeout(100)
        install_counters(page)
        menu_button = enter_world_through_menu(page, width)
        before = state(page)
        assert before["open"] and before["storyId"] == "lagoon_intro", before
        assert before["storyMode"] == "info", before
        target = before["launchRect"] if kind == "outside" else before["storyBtn"]
        assert target, before
        x, y = target["x"] + target["w"] / 2, target["y"] + target["h"] / 2
        outside_card = not point_in(before["storyRect"], x, y)
        if kind == "outside":
            assert outside_card and point_in(before["launchRect"], x, y), (x, y, before)
        if record_video:
            page.screenshot(path=str(SHOTS / f"cold-{name}-{kind}-before.png"))
        tap(page, width, x, y)
        page.wait_for_timeout(120)
        after = state(page)
        item.update({
            "menuButton": menu_button, "x": x, "y": y,
            "pointOutsideCard": outside_card,
            "closedFirstTap": not after["open"],
            "tapDelta": delta(after, before, "tapCalls"),
            "launchDelta": delta(after, before, "launchCalls"),
            "backDelta": delta(after, before, "backCalls"),
            "selectionUnchanged": after["sel"] == before["sel"],
            "modeUnchanged": after["mode"] == before["mode"],
            "sceneAfter": after["scene"],
            "lastWorldAction": after["counters"]["actions"][-1]["type"] if after["counters"]["actions"] else None,
            "before": {"sel": before["sel"], "mode": before["mode"], "storyHit": before["storyHit"]},
        })
        if kind == "outside":
            item["pass"] = all([
                item["closedFirstTap"], item["tapDelta"] == 1, item["launchDelta"] == 0,
                item["backDelta"] == 0, item["selectionUnchanged"], item["modeUnchanged"],
                after["scene"] == "world", item["lastWorldAction"] == "story-close",
            ])
        else:
            item["pass"] = all([
                item["closedFirstTap"], item["tapDelta"] == 1, item["launchDelta"] == 0,
                item["backDelta"] == 0, after["scene"] == "world",
                item["lastWorldAction"] == "story-close",
            ])
        if record_video:
            page.screenshot(path=str(SHOTS / f"cold-{name}-{kind}-after.png"))
    except Exception as exc:
        item["pass"] = False
        item["exception"] = str(exc)
        try:
            item["stateAtFailure"] = state(page)
            page.screenshot(path=str(SHOTS / f"cold-{name}-{kind}-round{round_no}-FAIL.png"))
        except Exception:
            pass
    finally:
        item["consoleErrors"] = errors["consoleErrors"]
        item["pageErrors"] = errors["pageErrors"]
        item["errorOverlay"] = None
        item["pass"] = bool(item.get("pass")) and not errors["consoleErrors"] and not errors["pageErrors"]
        context.close()
    if video_path and Path(video_path).exists():
        destination = VIDEOS / f"cold-{name}-{kind}.webm"
        Path(video_path).replace(destination)
        item["video"] = str(destination.relative_to(HERE))
    return item


def record_1280_blocker(browser, url):
    width, height = 1280, 720
    context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1,
                                  record_video_dir=str(VIDEOS), record_video_size={"width":width,"height":height})
    page = context.new_page()
    errors = attach_errors(page)
    video_path = page.video.path()
    item = {
        "viewport": "1280x720", "status": "BLOCKED_EXISTING_MAIN_MENU_CRASH",
        "freshContext": True, "injectedState": False, "routeShim": False,
        "clickRoundsRun": 0, "pass": False,
        "repro": [
            "在干净的 28244a0 或 deliver/B1-3 上启动静态服务；不需要清存档或注入任何脚本。",
            "Chrome 全新上下文，视口设为 1280x720，打开 preview.html。",
            "等待 3 秒；主菜单不出现，window.__game 不存在。",
            "读取 pageerror：ReferenceError: gap is not defined at Menu._layoutShipViewer (js/menu.js:3017:35)。",
            "对照 390x844/320x568 同分支可正常启动；B1-3 三个运行时文件均未参与该构造异常。",
        ],
    }
    try:
        response = page.goto(url, wait_until="domcontentloaded", timeout=30000)
        item["httpStatus"] = response.status if response else None
        page.wait_for_timeout(3500)
        item["bootState"] = page.evaluate("""() => ({hasGame:!!window.__game, hasMenu:!!(window.__game&&__game.menu),
          hasWorld:!!(window.__game&&__game.world), scene:window.__game&&__game.scene,
          canvas:(()=>{const c=document.querySelector('canvas');return c?{width:c.width,height:c.height}:null})()})""")
        page.screenshot(path=str(SHOTS / "cold-1280x720-unpatched-boot-fail.png"), full_page=True)
    except Exception as exc:
        item["exception"] = str(exc)
    item["consoleErrors"] = errors["consoleErrors"]
    item["pageErrors"] = errors["pageErrors"]
    item["conclusion"] = "main 28244a0 与 B1-3 同栈同位置；main 既有，不是 B1-3 引入，列为 B1-1/菜单 owner 依赖。"
    context.close()
    if video_path and Path(video_path).exists():
        destination = VIDEOS / "cold-1280x720-boot-fail.webm"
        Path(video_path).replace(destination)
        item["video"] = str(destination.relative_to(HERE))
    return item


def main():
    server, url = start_server()
    results = []
    blocked = []
    try:
        with sync_playwright() as pw:
            browser = launch_browser(pw)
            try:
                for width, height in VIEWPORTS:
                    if width == 1280:
                        blocked.append(record_1280_blocker(browser, url))
                        print("[B1-3 cold] 1280x720 BLOCKED: existing menu gap crash", flush=True)
                        continue
                    for kind in ("outside", "continue"):
                        for round_no in range(1, 11):
                            item = run_cold_case(browser, url, width, height, kind, round_no, round_no == 1)
                            results.append(item)
                            print(f"[B1-3 cold] {width}x{height} {kind} #{round_no}: {'PASS' if item['pass'] else 'FAIL'}", flush=True)
                # Keep browser open until all contexts/videos are closed.
            finally:
                browser.close()
    finally:
        server.shutdown(); server.server_close()

    summary = {"task":"P17-B1-3-cold-start", "generatedAt":time.strftime("%Y-%m-%dT%H:%M:%S%z"),
               "commit":subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip(),
               "baseline":"28244a0", "shimUsed":False, "injectedStateUsed":False,
               "coldStartResults":results, "blockedViewports":blocked}
    for width,height in VIEWPORTS:
        name=f"{width}x{height}"
        items=[x for x in results if x["viewport"]==name]
        if items:
            summary[name] = {
                "outsideClose":sum(x["kind"]=="outside" and x["closedFirstTap"] for x in items),
                "outsideNoPenetration":sum(x["kind"]=="outside" and x["launchDelta"]==0 and x["backDelta"]==0 and x["selectionUnchanged"] and x["modeUnchanged"] for x in items),
                "continueFirstTap":sum(x["kind"]=="continue" and x["pass"] for x in items),
                "outsidePass":sum(x["kind"]=="outside" and x["pass"] for x in items),
                "continuePass":sum(x["kind"]=="continue" and x["pass"] for x in items),
                "consoleErrors":sum(len(x["consoleErrors"]) for x in items),
                "pageErrors":sum(len(x["pageErrors"]) for x in items),
            }
    summary["pass"] = (
        len([x for x in results if x["viewport"]=="320x568" and x["pass"]]) == 20
        and len([x for x in results if x["viewport"]=="390x844" and x["pass"]]) == 20
        and not blocked
    )
    (HERE/"cold-click-results.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps({k:v for k,v in summary.items() if k in ("320x568","390x844","pass")},ensure_ascii=False),flush=True)
    print("OVERALL", "PASS" if summary["pass"] else "BLOCKED/FAIL (1280 cold start not accepted)",flush=True)
    # Exit 2 for external blocker, 1 for actual 320/390 failure, 0 only if all three accepted.
    raise SystemExit(0 if summary["pass"] else (1 if any(not x["pass"] for x in results) else 2))


if __name__ == "__main__":
    raise SystemExit(main())
