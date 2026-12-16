#!/usr/bin/env python3
# P18-E1 原型自动验证：双视口无报错、触控尺寸、关键区域不重叠、升级面板单面板交互、色弱/低特效截图
# 用法：python3 docs/art/tools/verify-mockups.py
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ART = HERE.parent
MOCK = ART / "mockups"
SHOTS = ART / "screenshots"
SHOTS.mkdir(exist_ok=True)
CHROME = os.environ.get("CHROME_PATH", "/opt/google/chrome/chrome")

PAGES = ["battle", "levelup", "result", "menu"]
VPS = [(390, 844), (1280, 720)]

report = {"pages": {}, "interactions": {}, "screenshots": [], "errors": []}


def url(name, vp, extra=""):
    q = f"vp={vp}&bare=1"
    if extra:
        q += "&" + extra
    return (MOCK / f"mockup-{name}.html").as_uri() + "?" + q


def rect(el):
    b = el.bounding_box()
    return None if b is None else {k: round(b[k], 1) for k in ("x", "y", "width", "height")}


def overlaps(a, b):
    if not a or not b:
        return False
    return not (a["x"] + a["width"] <= b["x"] + 0.5 or b["x"] + b["width"] <= a["x"] + 0.5
                or a["y"] + a["height"] <= b["y"] + 0.5 or b["y"] + b["height"] <= a["y"] + 0.5)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox", "--disable-gpu", "--allow-file-access-from-files"])
    for name in PAGES:
        for vw, vh in VPS:
            key = f"{name}-{vw}x{vh}"
            ctx = browser.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=1)
            page = ctx.new_page()
            errs = []
            page.on("console", lambda m: errs.append(f"console:{m.type}:{m.text}") if m.type == "error" else None)
            page.on("pageerror", lambda e: errs.append(f"pageerror:{e}"))
            page.goto(url(name, vw))
            page.wait_for_timeout(700)
            stage = page.locator("#stage")
            box = rect(stage)
            entry = {"stage": box, "errors": errs}
            if box and (abs(box["width"] - vw) > 1 or abs(box["height"] - vh) > 1):
                errs.append(f"stage size {box['width']}x{box['height']} != {vw}x{vh}")
            # 水平溢出检查
            overflow = page.evaluate("""() => {
              const s = document.getElementById('stage');
              const bad = [];
              for (const el of s.querySelectorAll('*')) {
                if (!(el instanceof HTMLElement)) continue;
                const cs = getComputedStyle(el);
                if (cs.position === 'fixed') continue;
                if (el.scrollWidth > el.clientWidth + 2 && cs.overflow !== 'visible' && el.clientWidth > 0) {
                  bad.push((el.id || el.className || el.tagName) + ':' + el.scrollWidth + '>' + el.clientWidth);
                }
              }
              return bad;
            }""")
            entry["overflow"] = overflow[:10]
            if name == "battle":
                boxes = {}
                for sel in [".hud-ship", ".hud-timer", "#pauseBtn", ".boss-hud", ".telegraph-chip", "#joystick", "#dashBtn", "#skillBtn"]:
                    boxes[sel] = rect(page.locator(sel).first)
                entry["boxes"] = boxes
                for sel in ["#joystick", "#dashBtn", "#skillBtn", "#pauseBtn"]:
                    b = boxes.get(sel)
                    if b and (b["width"] < 44 or b["height"] < 44):
                        errs.append(f"touch target {sel} < 44: {b}")
                pairs = [(".hud-ship", ".hud-timer"), (".hud-timer", "#pauseBtn"), (".boss-hud", ".telegraph-chip"), (".telegraph-chip", "#joystick"), (".telegraph-chip", "#dashBtn")]
                for a, b in pairs:
                    if overlaps(boxes.get(a), boxes.get(b)):
                        errs.append(f"overlap {a} / {b}: {boxes.get(a)} vs {boxes.get(b)}")
                # 底部控制区不遮预警芯片
                if boxes.get(".telegraph-chip") and boxes.get("#joystick"):
                    if boxes[".telegraph-chip"]["y"] + boxes[".telegraph-chip"]["height"] > boxes["#joystick"]["y"]:
                        errs.append("telegraph chip overlaps bottom controls zone")
                # 交互：冲刺 / 技能 / 摇杆
                page.locator("#dashBtn").click()
                page.wait_for_timeout(120)
                dash_toast = page.locator("#toast").inner_text()
                jb = boxes["#joystick"]
                cx, cy = jb["x"] + jb["width"] / 2, jb["y"] + jb["height"] / 2
                page.mouse.move(cx, cy)
                page.mouse.down()
                page.mouse.move(cx + 24, cy - 10, steps=4)
                page.wait_for_timeout(80)
                knob_t = page.locator("#knob").evaluate("el => el.style.transform")
                page.mouse.up()
                page.wait_for_timeout(80)
                knob_reset = page.locator("#knob").evaluate("el => el.style.transform")
                report["interactions"][f"battle-{vw}"] = {"dashToast": dash_toast, "knobDrag": knob_t, "knobReset": knob_reset}
                if "冲刺" not in dash_toast:
                    errs.append("dash toast missing")
                if not knob_t or "translate" not in knob_t:
                    errs.append("joystick knob did not move")
                if "translate(0px, 0px)" not in knob_reset and "translate(0, 0)" not in knob_reset and knob_reset != "translate(0,0)":
                    errs.append(f"joystick did not reset: {knob_reset}")
            if name == "levelup":
                panels = page.locator(".upgrade-panel").count()
                entry["panels"] = panels
                if panels != 1:
                    errs.append(f"upgrade panels = {panels}")
                btn = page.locator("#confirmBtn")
                if not btn.is_disabled():
                    errs.append("confirm should start disabled")
                cards = page.locator(".card")
                cards.nth(0).click()
                page.wait_for_timeout(80)
                cards.nth(1).click()
                page.wait_for_timeout(120)
                entry["selected"] = page.locator(".card.selected").count()
                entry["confirmDisabledAfter"] = btn.is_disabled()
                entry["confirmText"] = btn.inner_text()
                if entry["selected"] != 2 or entry["confirmDisabledAfter"]:
                    errs.append("two picks should enable confirm")
                page.screenshot(path=str(SHOTS / f"levelup-selected-{vw}x{vh}.png"))
                report["screenshots"].append(f"levelup-selected-{vw}x{vh}.png")
                btn.click()
                page.wait_for_timeout(160)
                banner = page.locator("#banner").inner_text()
                entry["banner"] = banner
                if "已收入船舱" not in banner:
                    errs.append("confirm banner not shown")
                if page.locator(".upgrade-panel").count() != 1:
                    errs.append("second panel appeared after confirm")
                # 文本不溢出卡片
                card_overflow = page.evaluate("""() => [...document.querySelectorAll('.card')].filter(c => c.scrollWidth > c.clientWidth + 2 || c.scrollHeight > c.clientHeight + 2).length""")
                entry["cardOverflow"] = card_overflow
                if card_overflow:
                    errs.append(f"{card_overflow} cards overflow")
            if name == "result":
                entry["retryH"] = rect(page.locator("#retryBtn"))["height"]
                if entry["retryH"] < 44:
                    errs.append("retry button < 44px")
                page.locator("#retryBtn").click()
                page.wait_for_timeout(120)
                t = page.locator("#toast").inner_text()
                report["interactions"][f"result-{vw}"] = {"retryToast": t}
                if "再闯一潮" not in t:
                    errs.append("retry toast missing")
            if name == "menu":
                page.locator("#startBtn").click()
                page.wait_for_timeout(120)
                t = page.locator("#toast").inner_text()
                report["interactions"][f"menu-{vw}"] = {"startToast": t}
                if "起锚出海" not in t:
                    errs.append("start toast missing")
            if errs:
                report["errors"].extend([f"{key}: {e}" for e in errs])
            report["pages"][key] = entry
            ctx.close()

    # 色弱 + 低特效截图
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1)
    page = ctx.new_page()
    page.goto(url("battle", 390, "cb=1&low=1"))
    page.wait_for_timeout(600)
    cls = page.locator("#stage").get_attribute("class")
    page.screenshot(path=str(SHOTS / "battle-390x844-cb-low.png"))
    report["screenshots"].append("battle-390x844-cb-low.png")
    report["interactions"]["battle-cb-low-classes"] = cls
    if "cb-mode" not in (cls or "") or "fx-low" not in (cls or ""):
        report["errors"].append("cb/low classes missing")
    ctx.close()

    # 40px 剪影整页截图
    ctx = browser.new_context(viewport={"width": 1280, "height": 1280}, device_scale_factor=1)
    page = ctx.new_page()
    page.goto((MOCK / "mockup-silhouettes.html").as_uri() + "?bare=1")
    page.wait_for_timeout(500)
    page.screenshot(path=str(SHOTS / "silhouettes-1280.png"), full_page=True)
    report["screenshots"].append("silhouettes-1280.png")
    report["pages"]["silhouettes"] = {"tiles": page.locator(".sil-tile").count(), "raw40": page.locator(".raw40").count()}
    if report["pages"]["silhouettes"]["tiles"] != 10:
        report["errors"].append("silhouette tiles != 10")
    ctx.close()
    browser.close()

out = ART / "mockup-verify.json"
out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"pages: {len(report['pages'])}  interactions: {len(report['interactions'])}")
print(f"errors: {len(report['errors'])}")
for e in report["errors"]:
    print("  [FAIL]", e)
print("VERIFY:", "PASS" if not report["errors"] else "FAIL")
