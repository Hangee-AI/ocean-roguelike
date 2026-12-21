#!/usr/bin/env python3
"""长夜灯下 · 统一截图工具（云端/本机通用）
用法: python3 tools/p24/night_shot.py <url> <out.png> [width height] [--wait ms] [--selector css]
"""
import sys, time
from playwright.sync_api import sync_playwright

def main():
    args = sys.argv[1:]
    if len(args) < 2:
        print(__doc__); return 2
    url, out = args[0], args[1]
    rest = args[2:]
    w, h, wait_ms, sel, full = 1280, 720, 900, None, False
    i = 0
    while i < len(rest):
        a = rest[i]
        if a == '--wait': wait_ms = int(rest[i+1]); i += 2
        elif a == '--selector': sel = rest[i+1]; i += 2
        elif a == '--full': full = True; i += 1
        elif a.isdigit():
            w = int(a); h = int(rest[i+1]); i += 2
        else: i += 1
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/local/bin/chromium', headless=True,
                              args=['--no-sandbox', '--force-color-profile=srgb', '--font-render-hinting=none'])
        pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
        pg.goto(url, wait_until='load', timeout=60000)
        try: pg.evaluate("() => document.fonts.ready")
        except Exception: pass
        pg.wait_for_timeout(wait_ms)
        if sel:
            try: pg.wait_for_selector(sel, timeout=15000)
            except Exception as e: print('selector wait fail', e)
        pg.screenshot(path=out, full_page=full)
        b.close()
    print('shot ->', out, w, 'x', h)
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
