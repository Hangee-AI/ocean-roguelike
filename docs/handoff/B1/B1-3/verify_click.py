#!/usr/bin/env python3
"""B1-3 剧情卡点击可靠性浏览器验收。

只验证 world/input 的真实指针事件路径；不依赖游戏内点击调试钩子。
运行：python docs/handoff/B1/B1-3/verify_click.py
依赖：playwright + Chromium/Chrome。结果写回本目录。

1280×720 注意：origin/main 的 js/menu.js 在该尺寸有独立的 gap/ch 未声明崩溃。
本脚本仅对浏览器网络响应注入两行局部声明，不改磁盘源码；注入内容另存 diff。
"""
from __future__ import annotations

import csv
import difflib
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
SHOTS = HERE / "screenshots"
VIDEOS = HERE / "videos"
LOGS = HERE / "logs"
for d in (SHOTS, VIDEOS, LOGS):
    d.mkdir(parents=True, exist_ok=True)

VIEWPORTS = [(320, 568), (390, 844), (1280, 720)]

BOOT_PATCH_OLD = """    } else {
      const cw = (p.w - pad * 2 - gap * 4) / 5;
      this._shipRosterRects = [];
      for (let i = 0; i < 5; i++) this._shipRosterRects.push({ x: p.x + pad + i * (cw + gap), y: p.y + 104, w: cw, h: ch });
"""
BOOT_PATCH_NEW = """    } else {
      // B1-3 测试垫片：仅网络响应，不落盘；修复 js/menu.js 既有 gap/ch 崩溃。
      const gap = 8, ch = 52;
      const cw = (p.w - pad * 2 - gap * 4) / 5;
      this._shipRosterRects = [];
      for (let i = 0; i < 5; i++) this._shipRosterRects.push({ x: p.x + pad + i * (cw + gap), y: p.y + 104, w: cw, h: ch });
"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    handler = functools.partial(Handler, directory=str(ROOT))
    server = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    server.daemon_threads = True
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/preview.html"


def launch_browser(pw):
    candidates = [
        os.environ.get("B13_CHROME"),
        "/opt/google/chrome/chrome",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
    ]
    last = None
    for exe in candidates:
        if not exe or not Path(exe).exists():
            continue
        try:
            return pw.chromium.launch(
                headless=True,
                executable_path=exe,
                args=["--no-sandbox", "--enable-unsafe-swiftshader"],
            )
        except Exception as exc:  # pragma: no cover - environment dependent
            last = exc
    try:
        return pw.chromium.launch(headless=True, args=["--no-sandbox", "--enable-unsafe-swiftshader"])
    except Exception as exc:
        raise RuntimeError(f"无法启动 Chrome/Chromium: {last or exc}") from exc


def install_boot_shim(context):
    """只修补 1280 启动阻塞的 HTTP 响应，并保存可审计 diff。"""
    diff = difflib.unified_diff(
        BOOT_PATCH_OLD.splitlines(True), BOOT_PATCH_NEW.splitlines(True),
        fromfile="js/menu.js (origin/main response)", tofile="js/menu.js (test-only response shim)",
    )
    (LOGS / "test-only-menu-shim.diff").write_text("".join(diff), encoding="utf-8")

    def route_menu(route):
        response = route.fetch()
        body = response.text()
        if BOOT_PATCH_OLD not in body:
            route.fulfill(response=response)
            return
        route.fulfill(response=response, body=body.replace(BOOT_PATCH_OLD, BOOT_PATCH_NEW, 1))

    context.route("**/js/menu.js", route_menu)


def wait_boot(page):
    page.goto("about:blank")
    page.goto(page.url if page.url.startswith("http") else "http://127.0.0.1/", wait_until="domcontentloaded")


def boot(page, url):
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_function("window.__game && window.__game.menu", timeout=30000)
    # 清掉上一次浏览器上下文里的存档，再冷启动到新档。
    page.evaluate("() => localStorage.clear()")
    page.reload(wait_until="domcontentloaded")
    page.wait_for_function("window.__game && window.__game.world", timeout=30000)
    page.wait_for_timeout(150)


def install_probe(page):
    page.evaluate(
        """() => {
      const g = window.__game;
      const b = window.__b13 = {
        tapCalls: 0, launchCalls: 0, doLaunchCalls: 0, runCalls: 0, backCalls: 0,
        voyageCalls: 0, actions: [], lastLaunch: null, lastDo: null,
      };
      const origTap = g.input.onTap;
      g.input.onTap = function(x, y, primary = true) {
        b.tapCalls++;
        return origTap(x, y, primary);
      };
      const origWorldAction = g._worldAction.bind(g);
      g._worldAction = function(act) {
        if (act) b.actions.push({ type: act.type, at: performance.now() });
        return origWorldAction(act);
      };
      const origLaunch = g.launchRegion.bind(g);
      g.launchRegion = function(regionId, quick = false) {
        b.launchCalls++;
        b.lastLaunch = { regionId, quick, at: performance.now() };
        return origLaunch(regionId, quick);
      };
      g._toMenu = function() { b.backCalls++; };
      // 保留真实 _doLaunchRegion/startRun 调用链，只在 startRun 前截断，
      // 避免重烘/战斗干扰点击验收；runCalls 即“请求启航开局”的次数。
      const origStartRun = g.startRun.bind(g);
      g.startRun = function() {
        b.runCalls++;
        if (b.blockStartRun !== false) return true;
        return origStartRun();
      };
      b.origBeginVoyage = g.world.beginVoyage.bind(g.world);
      g.world.beginVoyage = function(regionId, cb) {
        b.voyageCalls++;
        b.voyageCb = cb;
        return true;
      };
      // 阻止首屏烘焙占用主线程；不改变 world/input 的点击判定。
      g._ensureWorld = function() {};
      g._bake = null;
      g._worldReady = true;
      window.__pointerLog = [];
      for (const type of ['pointerdown', 'pointerup']) {
        window.addEventListener(type, (e) => {
          window.__pointerLog.push({ type, x: e.clientX, y: e.clientY, at: performance.now() });
        }, true);
      }
      g.enterWorld();
      g.worldSave.markStory('lagoon_intro');
      g.world._closeStory(false);
      g.world.selectRegion('lagoon');
      g.world._layout();
    }"""
    )


def geometry(page):
    return page.evaluate(
        """() => {
      const g = window.__game, w = g.world;
      const plain = (r) => r ? { x:r.x, y:r.y, w:r.w, h:r.h } : null;
      return {
        scene:g.scene, open:w.storyOpen(), storyId:w.storyCard && w.storyCard.id,
        sel:JSON.parse(JSON.stringify(w.sel)), mode:w.mode,
        storyRect:plain(w.storyRect), storyBtn:plain(w.storyBtn), storyHit:plain(w.storyHit),
        launchRect:plain(w.launchRect), voyage:!!w.voyage,
        counters:{
          tapCalls:__b13.tapCalls, launchCalls:__b13.launchCalls,
          doLaunchCalls:__b13.doLaunchCalls||0, runCalls:__b13.runCalls, backCalls:__b13.backCalls,
          voyageCalls:__b13.voyageCalls,
        },
      };
    }"""
    )


def open_story(page, mode):
    return page.evaluate(
        """(mode) => {
      const g = window.__game, w = g.world;
      w.voyage = null;
      w.openStory('lagoon_intro', { mode, regionId:'lagoon', quick:false });
      w._layout();
      return true;
    }""",
        mode,
    )


def tap(page, width, x, y):
    if width < 800:
        page.touchscreen.tap(x, y)
    else:
        page.mouse.click(x, y)


def point_in(r, x, y):
    return bool(r and r["x"] <= x <= r["x"] + r["w"] and r["y"] <= y <= r["y"] + r["h"])


def delta(after, before, key):
    return after["counters"][key] - before["counters"][key]


def run_viewport(browser, url, width, height):
    name = f"{width}x{height}"
    context = browser.new_context(
        viewport={"width": width, "height": height},
        device_scale_factor=1,
        has_touch=width < 800,
        record_video_dir=str(VIDEOS),
        record_video_size={"width": width, "height": height},
    )
    if width == 1280:
        install_boot_shim(context)
    page = context.new_page()
    errors, console_errors = [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
    boot(page, url)
    install_probe(page)

    rows = []
    try:
        for i in range(10):
            page.evaluate("""() => {
              const w=__game.world;
              w.voyage=null;
              w.selectRegion('lagoon');
              w._layout();
            }""")
            row = {"round": i + 1}

            # 1) 卡外点击：落点必须位于底层“启航”按钮内，才能证明关闭但不穿透。
            open_story(page, "info")
            geo = geometry(page)
            lr = geo["launchRect"]
            assert lr, f"{name} 缺少底层启航按钮"
            ox, oy = lr["x"] + lr["w"] / 2, lr["y"] + lr["h"] / 2
            assert not point_in(geo["storyRect"], ox, oy), "外部测试点被卡片覆盖"
            before = geo
            if i == 0:
                page.screenshot(path=str(SHOTS / f"story-card-{name}.png"))
            tap(page, width, ox, oy)
            page.wait_for_timeout(55)
            after = geometry(page)
            row["outside"] = {
                "x": ox, "y": oy,
                "insideUnderlyingLaunch": point_in(after["launchRect"], ox, oy),
                "closed": not after["open"],
                "launchDelta": delta(after, before, "launchCalls"),
                "doLaunchDelta": delta(after, before, "doLaunchCalls"),
                "backDelta": delta(after, before, "backCalls"),
                "selectionUnchanged": after["sel"] == before["sel"],
                "modeUnchanged": after["mode"] == before["mode"],
                "scene": after["scene"],
                "action": page.evaluate("__b13.actions.at(-1)?.type || null"),
                "tapDelta": delta(after, before, "tapCalls"),
            }
            row["outside"]["pass"] = all([
                row["outside"]["insideUnderlyingLaunch"], row["outside"]["closed"],
                row["outside"]["launchDelta"] == 0, row["outside"]["doLaunchDelta"] == 0,
                row["outside"]["backDelta"] == 0, row["outside"]["selectionUnchanged"],
                row["outside"]["modeUnchanged"], after["scene"] == "world",
                row["outside"]["action"] == "story-close",
            ])
            if i == 0:
                page.screenshot(path=str(SHOTS / f"after-outside-close-{name}.png"))

            # 2) “继续”：真实点击视觉按钮中心，首次 pointerdown 必须产生一次 onTap。
            open_story(page, "info")
            geo = geometry(page)
            b = geo["storyBtn"]
            bx, by = b["x"] + b["w"] / 2, b["y"] + b["h"] / 2
            before = geo
            tap(page, width, bx, by)
            page.wait_for_timeout(45)
            after = geometry(page)
            row["continue"] = {
                "x": bx, "y": by, "closedFirstTap": not after["open"],
                "tapDelta": delta(after, before, "tapCalls"),
                "launchDelta": delta(after, before, "launchCalls"),
                "action": page.evaluate("__b13.actions.at(-1)?.type || null"),
            }
            row["continue"]["pass"] = (
                row["continue"]["closedFirstTap"] and row["continue"]["tapDelta"] == 1
                and row["continue"]["launchDelta"] == 0
                and row["continue"]["action"] == "story-close"
            )

            # 3) “启航”：同样首点生效，并进入一次 launchRegion。
            open_story(page, "launch")
            geo = geometry(page)
            b = geo["storyBtn"]
            bx, by = b["x"] + b["w"] / 2, b["y"] + b["h"] / 2
            before = geo
            tap(page, width, bx, by)
            page.wait_for_timeout(45)
            after = geometry(page)
            row["launch"] = {
                "x": bx, "y": by, "closedFirstTap": not after["open"],
                "tapDelta": delta(after, before, "tapCalls"),
                "launchDelta": delta(after, before, "launchCalls"),
                "voyageDelta": delta(after, before, "voyageCalls"),
                "lastLaunch": page.evaluate("__b13.lastLaunch"),
            }
            row["launch"]["pass"] = (
                row["launch"]["closedFirstTap"] and row["launch"]["tapDelta"] == 1
                and row["launch"]["launchDelta"] == 1 and row["launch"]["voyageDelta"] == 1
            )
            row["pass"] = all(row[k]["pass"] for k in ("outside", "continue", "launch"))
            rows.append(row)

        # 4) 44px 命中框 + 视觉框外的上下扩展带实际可点。
        open_story(page, "info")
        hit = geometry(page)["storyHit"]
        hit_check = {"rect": hit, "heightAtLeast44": bool(hit and hit["h"] >= 44)}
        for label, hy in (("top", hit["y"] + 2), ("bottom", hit["y"] + hit["h"] - 2)):
            open_story(page, "info")
            before = geometry(page)
            tap(page, width, hit["x"] + hit["w"] / 2, hy)
            page.wait_for_timeout(35)
            after = geometry(page)
            hit_check[label] = {
                "y": hy, "closed": not after["open"],
                "tapDelta": delta(after, before, "tapCalls"),
            }
        hit_check["pass"] = all([
            hit_check["heightAtLeast44"], hit_check["top"]["closed"],
            hit_check["top"]["tapDelta"] == 1, hit_check["bottom"]["closed"],
            hit_check["bottom"]["tapDelta"] == 1,
        ])

        # 5) 同位置、抬起后 20ms 再次按下：旧的 90ms 全局去重会吞第二次。
        rapid = page.evaluate(
            """() => {
          const g=window.__game, w=g.world;
          w.openStory('lagoon_intro',{mode:'info'}); w._layout();
          const x=w.storyBtn.x+w.storyBtn.w/2, y=w.storyBtn.y+w.storyBtn.h/2;
          const start=()=>{
            const e=new PointerEvent('pointerdown',{bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:91,pointerType:'touch',isPrimary:true});
            Object.defineProperty(e,'identifier',{value:91}); window.dispatchEvent(e);
          };
          const end=()=>{
            const e=new PointerEvent('pointerup',{bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:91,pointerType:'touch',isPrimary:true});
            Object.defineProperty(e,'identifier',{value:91}); window.dispatchEvent(e);
          };
          w.openStory('lagoon_intro',{mode:'info'}); w._layout();
          const t0=performance.now(); start(); end();
          const firstClosed=!w.storyOpen();
          const tapsAfterFirst=__b13.tapCalls;
          w.openStory('lagoon_intro',{mode:'info'}); w._layout();
          return new Promise(resolve=>setTimeout(()=>{
            const reopened=w.storyOpen();
            start(); end();
            resolve({
              firstClosed, reopened, secondClosed:!w.storyOpen(),
              tapDelta:__b13.tapCalls-tapsAfterFirst,
              elapsedMs:performance.now()-t0,
            });
          },20));
        }"""
        )
        rapid["pass"] = rapid["firstClosed"] and rapid["reopened"] and rapid["secondClosed"] and rapid["tapDelta"] == 1

        # 同一次按住的重复 start 仍必须只派发一次。
        duplicate = page.evaluate(
            """() => {
          const w=__game.world;
          w.openStory('lagoon_intro',{mode:'info'}); w._layout();
          const x=w.storyBtn.x+w.storyBtn.w/2, y=w.storyBtn.y+w.storyBtn.h/2;
          const down=()=>{const e=new PointerEvent('pointerdown',{bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:92,pointerType:'touch'});Object.defineProperty(e,'identifier',{value:92});window.dispatchEvent(e);};
          const before=__b13.tapCalls;
          down(); down();
          const once=__b13.tapCalls-before;
          const up=new PointerEvent('pointerup',{bubbles:true,clientX:x,clientY:y,pointerId:92,pointerType:'touch'});
          Object.defineProperty(up,'identifier',{value:92}); window.dispatchEvent(up);
          return {tapDelta:once};
        }"""
        )
        duplicate["pass"] = duplicate["tapDelta"] == 1

        input_semantics = page.evaluate(
            """async () => {
          const { Input } = await import('/js/input.js');
          const input = new Input(null, innerWidth, innerHeight);
          let doubleTaps = 0;
          input.onDoubleTap = () => { doubleTaps++; };
          const send = (method, id, x, y) => input[method]({ changedTouches: [{ identifier:id, clientX:x, clientY:y }] });
          send('_onStart', 1, 80, 600);
          send('_onEnd', 1, 80, 600);
          await new Promise(resolve => setTimeout(resolve, 20));
          send('_onStart', 2, 80, 600);
          const secondStartTracked = input._tapTrack.has(2);
          send('_onEnd', 2, 80, 600);
          return { secondStartTracked, doubleTaps, activeAfterEnd: input._activeStarts.size };
        }"""
        )
        input_semantics["pass"] = input_semantics["secondStartTracked"] and input_semantics["doubleTaps"] == 1 and input_semantics["activeAfterEnd"] == 0

        # 6) 剧情“启航”按钮 1 秒内三连点：真实 voyage，只允许一次 launchRegion / 一次开局请求。
        # 先补测卡外落在返回/页签上：同样只关卡，不执行底层动作。
        outside_targets = page.evaluate("""() => {
          const w=__game.world;
          const plain=r=>r?{x:r.x,y:r.y,w:r.w,h:r.h}:null;
          return {back:plain(w.backRect),tabs:w.tabs.map(plain),regions:Object.fromEntries(Object.entries(w.regionRects).map(([k,r])=>[k,plain(r)]))};
        }""")
        route_checks = []
        for target_name, rect in [
            ("back", outside_targets["back"]),
            ("quick-tab", outside_targets["tabs"][1]),
            ("region-lagoon", outside_targets["regions"].get("lagoon")),
        ]:
            if not rect:
                continue
            # 必须在卡片打开后判断该点是否被卡片覆盖；被覆盖的节点不是“卡外点”。
            open_story(page, "info")
            before = geometry(page)
            ox, oy = rect["x"] + rect["w"] / 2, rect["y"] + rect["h"] / 2
            if point_in(before["storyRect"], ox, oy):
                continue
            tap(page, width, ox, oy)
            page.wait_for_timeout(40)
            after = geometry(page)
            item = {
                "target": target_name, "x": ox, "y": oy, "coveredByCard": False,
                "closed": not after["open"], "backDelta": delta(after, before, "backCalls"),
                "launchDelta": delta(after, before, "launchCalls"),
                "selectionUnchanged": after["sel"] == before["sel"],
                "modeUnchanged": after["mode"] == before["mode"],
            }
            item["pass"] = item["closed"] and item["backDelta"] == 0 and item["launchDelta"] == 0 and item["selectionUnchanged"] and item["modeUnchanged"]
            route_checks.append(item)
        # 至少返回与页签在三视口均应可见；区域节点可能被卡片覆盖，不强行制造假坐标。
        route_pass = len(route_checks) >= 2 and all(x["pass"] for x in route_checks)

        page.evaluate("""() => {
          const g=window.__game;
          __b13.launchCalls=0; __b13.runCalls=0; __b13.voyageCalls=0;
          g.world.voyage=null;
          g.world.beginVoyage=__b13.origBeginVoyage;
          g.world.selectRegion('lagoon'); g.world._layout();
          g.world.openStory('lagoon_intro',{mode:'launch',regionId:'lagoon'}); g.world._layout();
        }""")
        geo = geometry(page)
        b = geo["storyBtn"]
        tx, ty = b["x"] + b["w"] / 2, b["y"] + b["h"] / 2
        page.screenshot(path=str(SHOTS / f"launch-before-triple-{name}.png"))
        started = time.monotonic()
        for j in range(3):
            tap(page, width, tx, ty)
            if j < 2:
                page.wait_for_timeout(120)
        elapsed = time.monotonic() - started
        try:
            page.wait_for_function("__b13.runCalls >= 1", timeout=3000)
        except Exception:
            pass
        page.wait_for_timeout(350)
        triple_state = geometry(page)
        triple = {
            "elapsedSeconds": round(elapsed, 3),
            "launchCalls": triple_state["counters"]["launchCalls"],
            "voyageCalls": triple_state["counters"]["voyageCalls"],
            "runCalls": triple_state["counters"]["runCalls"],
        }
        triple["pass"] = triple["elapsedSeconds"] <= 1.0 and triple["launchCalls"] == 1 and triple["runCalls"] == 1
        page.screenshot(path=str(SHOTS / f"launch-after-triple-{name}.png"))

        error_overlay = page.evaluate("document.querySelector('#__err')?.textContent || null")
        result = {
            "viewport": name,
            "rounds": rows,
            "summary": {
                "outsideClose": sum(r["outside"]["pass"] for r in rows),
                "outsideNoPenetration": sum(
                    r["outside"]["closed"] and r["outside"]["launchDelta"] == 0
                    and r["outside"]["doLaunchDelta"] == 0 and r["outside"]["backDelta"] == 0
                    and r["outside"]["selectionUnchanged"] for r in rows
                ),
                "continueFirstTap": sum(r["continue"]["pass"] for r in rows),
                "launchFirstTap": sum(r["launch"]["pass"] for r in rows),
                "roundsPassed": sum(r["pass"] for r in rows),
                "totalRounds": len(rows),
            },
            "hit": hit_check,
            "rapidAfterEnd": rapid,
            "duplicateStart": duplicate,
            "inputSemantics": input_semantics,
            "outsideUnderlyingRoutes": route_checks,
            "tripleClick": triple,
            "consoleErrors": console_errors,
            "pageErrors": errors,
            "errorOverlay": error_overlay,
            "testOnlyMenuShim": width == 1280,
        }
        result["pass"] = (
            result["summary"]["outsideClose"] == 10
            and result["summary"]["outsideNoPenetration"] == 10
            and result["summary"]["continueFirstTap"] == 10
            and result["summary"]["launchFirstTap"] == 10
            and result["summary"]["roundsPassed"] == 10
            and hit_check["pass"] and rapid["pass"] and duplicate["pass"] and triple["pass"] and route_pass
            and input_semantics["pass"] and not errors and not console_errors and not error_overlay
        )
        return result, page.video.path() if page.video else None
    finally:
        context.close()


def capture_1280_baseline(browser, url):
    """单独保留未注入垫片时的既有 menu.js 崩溃；不计入 B1-3 点击结果。"""
    context = browser.new_context(viewport={"width": 1280, "height": 720})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(url, wait_until="domcontentloaded")
    text = None
    try:
        page.wait_for_selector("#__err", timeout=15000)
        text = page.evaluate("document.querySelector('#__err').textContent")
        page.screenshot(path=str(SHOTS / "baseline-unpatched-1280x720-boot-fail.png"))
    except Exception:
        text = page.evaluate("document.querySelector('#__err')?.textContent || null")
    data = {
        "viewport": "1280x720",
        "expectedIndependentBaselineFailure": "gap is not defined",
        "errorOverlay": text,
        "pageErrors": errors,
        "note": "这是 js/menu.js 的既有启动阻塞，不属于 B1-3 三个允许修改文件；点击测试使用仅响应级垫片。",
    }
    (LOGS / "baseline-1280-menu-error.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    context.close()


def main():
    server, url = start_server()
    all_results = []
    video_paths = []
    try:
        with sync_playwright() as pw:
            browser = launch_browser(pw)
            try:
                capture_1280_baseline(browser, url)
                for width, height in VIEWPORTS:
                    print(f"[B1-3] {width}x{height} ...", flush=True)
                    result, video = run_viewport(browser, url, width, height)
                    all_results.append(result)
                    if video:
                        video_paths.append((Path(video), f"B1-3-{width}x{height}.webm"))
                    print(json.dumps(result["summary"], ensure_ascii=False), "PASS" if result["pass"] else "FAIL", flush=True)
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()

    for src, dst in video_paths:
        try:
            if src.exists():
                src.replace(VIDEOS / dst)
        except Exception as exc:
            print("video rename failed", src, exc)

    summary = {
        "task": "P17-B1-3",
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
        "baseline": "origin/main@28244a0",
        "browser": "Chromium via Playwright; viewport CSS px; DPR=1",
        "results": all_results,
        "pass": all(r["pass"] for r in all_results),
        "knownExternalBlocker": "1280×720 原始 js/menu.js 构造崩溃；本报告的 1280 点击数据使用 test-only 响应垫片，不代表该菜单缺陷已修复。",
    }
    (HERE / "click-results.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    with (HERE / "click-results.csv").open("w", newline="", encoding="utf-8-sig") as f:
        fields = ["viewport", "round", "outsideClose", "noPenetration", "continueFirstTap", "launchFirstTap", "pass"]
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        for r in all_results:
            for row in r["rounds"]:
                writer.writerow({
                    "viewport": r["viewport"], "round": row["round"],
                    "outsideClose": int(row["outside"]["closed"]),
                    "noPenetration": int(row["outside"]["launchDelta"] == 0 and row["outside"]["doLaunchDelta"] == 0 and row["outside"]["backDelta"] == 0),
                    "continueFirstTap": int(row["continue"]["pass"]),
                    "launchFirstTap": int(row["launch"]["pass"]),
                    "pass": int(row["pass"]),
                })
    print("OVERALL", "PASS" if summary["pass"] else "FAIL")
    raise SystemExit(0 if summary["pass"] else 1)


if __name__ == "__main__":
    main()
