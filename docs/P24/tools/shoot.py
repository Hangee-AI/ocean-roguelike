import os, sys, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'src', 'app.html')
OUT_SCREENS = os.path.join(ROOT, 'screens')
OUT_BENCH = os.path.join(ROOT, 'benchmarks')
os.makedirs(OUT_SCREENS, exist_ok=True)
os.makedirs(OUT_BENCH, exist_ok=True)

JOBS = [
    # benchmarks 1280x720
    ('menu', 'bench', 1280, 720, 0, os.path.join(OUT_BENCH, '01-main-menu-1280x720.png')),
    ('combat', 'bench', 1280, 720, 0, os.path.join(OUT_BENCH, '02-lagoon-combat-1280x720.png')),
    ('combo', 'bench', 1280, 720, 0, os.path.join(OUT_BENCH, '03-upgrade-result-combo-1280x720.png')),
    # hi-fi screens 1280x720
    ('menu', 'hifi', 1280, 720, 0, os.path.join(OUT_SCREENS, 'main-menu-1280x720.png')),
    ('upgrade', 'hifi', 1280, 720, 0, os.path.join(OUT_SCREENS, 'upgrade-1280x720.png')),
    ('result', 'hifi', 1280, 720, 0, os.path.join(OUT_SCREENS, 'result-1280x720.png')),
]
for scr in ['menu', 'upgrade', 'result']:
    for w, h, tag in [(960, 540, '960x540'), (844, 390, '844x390')]:
        JOBS.append((scr, 'hifi', w, h, 0, os.path.join(OUT_SCREENS, f'{scr}-{tag}.png')))
        JOBS.append((scr, 'hifi', w, h, 1, os.path.join(OUT_SCREENS, f'{scr}-{tag}-safe.png')))

def check_layout(page):
    return page.evaluate("""() => {
      const W = window.innerWidth, H = window.innerHeight;
      const bad = [];
      const els = document.querySelectorAll('.stage *');
      for (const el of els) {
        if (el.closest('.safe-overlay')) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) {
          bad.push({tag: el.tagName, cls: String(el.className).slice(0,60), left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), text: (el.textContent||'').trim().slice(0,24)});
        }
      }
      return { W, H, bad: bad.slice(0, 12), count: bad.length };
    }""")

report = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/opt/google/chrome/chrome', args=['--force-color-profile=srgb', '--font-render-hinting=none'])
    for scr, mode, w, h, safe, out in JOBS:
        page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
        page.goto(f'{APP}?screen={scr}&mode={mode}&safe={safe}')
        page.wait_for_function('window.__P24_READY === true')
        page.evaluate("() => document.fonts.ready")
        page.wait_for_function("""() => Array.from(document.images).every(i => i.complete && i.naturalWidth > 0)""")
        page.wait_for_timeout(180)
        info = check_layout(page)
        page.screenshot(path=out, type='png')
        print(os.path.basename(out), f'{w}x{h}', 'overflow', info['count'], info['bad'][:4])
        report.append({'file': os.path.relpath(out, ROOT), 'w': w, 'h': h, 'overflow': info['count'], 'bad': info['bad']})
        page.close()
    browser.close()

with open(os.path.join(ROOT, 'src', 'layout-check.json'), 'w') as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
