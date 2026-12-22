#!/usr/bin/env python3
"""长夜灯下验收截图：用真实浏览器把 6 个核心界面按 4 个视口落盘。

用法: python3 tools/p24/night_screens.py [screens] [viewports] [base_url]
  screens   逗号分隔，默认 menu,shipyard,worldmap,hud,levelup,result
  viewports 逗号分隔，默认 1280x720,960x540,844x390,390x844
输出: docs/P24/night/shots/s{...}.png（覆盖同名文件）
"""
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve()
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "tools" / "ui_snapshots"))
import run as R  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = ROOT / "docs" / "P24" / "night" / "shots"
VPS = {
    "1280x720": (1280, 720),
    "960x540": (960, 540),
    "844x390": (844, 390),
    "390x844": (390, 844),
}
ALL_SCREENS = ["menu", "shipyard", "codex", "worldmap", "hud", "levelup", "result"]


def main():
    screens = (sys.argv[1] if len(sys.argv) > 1 else ",".join(ALL_SCREENS)).split(",")
    vps = (sys.argv[2] if len(sys.argv) > 2 else ",".join(VPS.keys())).split(",")
    base = sys.argv[3] if len(sys.argv) > 3 else "http://127.0.0.1:8125"
    OUT.mkdir(parents=True, exist_ok=True)
    results = []
    with sync_playwright() as pw:
        browser = R.launch(pw)
        for screen in screens:
            for vp_name in vps:
                w, h = VPS[vp_name]
                vp = {"width": w, "height": h}
                ctx = browser.new_context(viewport=vp, device_scale_factor=1, has_touch=True)
                page = ctx.new_page()
                page.set_default_timeout(120000)
                errs = []
                page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
                page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
                page.add_init_script(R.PRNG_JS)
                page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
                page.add_style_tag(content="#hud,#__err{display:none!important}")
                R.setup_screen(page, screen)
                out = OUT / f"s_{screen}_{vp_name}.png"
                R.capture(page, out)
                st = page.evaluate("() => ({ scene: window.__game.scene, err: (document.getElementById('__err') || {}).textContent || '' })")
                results.append((screen, vp_name, str(out.relative_to(ROOT)), st.get("scene"), len(errs), st.get("err", "")[:80]))
                print(f"{screen:9s} {vp_name:9s} scene={st.get('scene')} errs={len(errs)} {st.get('err','')[:60]}")
                ctx.close()
        browser.close()
    bad = [r for r in results if r[4] > 0 or r[5]]
    print(f"SCREENS DONE {len(results)} shot(s), with-errors={len(bad)}")
    return 0 if not bad else 1


if __name__ == "__main__":
    sys.exit(main())