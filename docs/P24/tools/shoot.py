import os, sys, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'src', 'app.html')
OUT_SCREENS = os.path.join(ROOT, 'screens')
OUT_BENCH = os.path.join(ROOT, 'benchmarks')
OUT_TS = os.path.join(OUT_SCREENS, 'ts')
os.makedirs(OUT_SCREENS, exist_ok=True)
os.makedirs(OUT_BENCH, exist_ok=True)
os.makedirs(OUT_TS, exist_ok=True)

JOBS = [
    # benchmarks 1280x720
    ('menu', 'bench', 1280, 720, 0, '100', os.path.join(OUT_BENCH, '01-main-menu-1280x720.png')),
    ('combat', 'bench', 1280, 720, 0, '100', os.path.join(OUT_BENCH, '02-lagoon-combat-1280x720.png')),
    ('combo', 'bench', 1280, 720, 0, '100', os.path.join(OUT_BENCH, '03-upgrade-result-combo-1280x720.png')),
    # hi-fi screens 1280x720
    ('menu', 'hifi', 1280, 720, 0, '100', os.path.join(OUT_SCREENS, 'main-menu-1280x720.png')),
    ('upgrade', 'hifi', 1280, 720, 0, '100', os.path.join(OUT_SCREENS, 'upgrade-1280x720.png')),
    ('result', 'hifi', 1280, 720, 0, '100', os.path.join(OUT_SCREENS, 'result-1280x720.png')),
]
for scr in ['menu', 'upgrade', 'result']:
    for w, h, tag in [(960, 540, '960x540'), (844, 390, '844x390')]:
        JOBS.append((scr, 'hifi', w, h, 0, '100', os.path.join(OUT_SCREENS, f'{scr}-{tag}.png')))
        JOBS.append((scr, 'hifi', w, h, 1, '100', os.path.join(OUT_SCREENS, f'{scr}-{tag}-safe.png')))

TS_JOBS = []
for scr in ['menu', 'upgrade', 'result']:
    for ts in ['115', '130']:
        TS_JOBS.append((scr, 'hifi', 1280, 720, 0, ts, os.path.join(OUT_TS, f'{scr}-1280x720-ts{ts}.png')))
    for ts in ['115', '130']:
        TS_JOBS.append((scr, 'hifi', 960, 540, 0, ts, os.path.join(OUT_TS, f'{scr}-960x540-ts{ts}.png')))
    for ts in ['115', '130']:
        TS_JOBS.append((scr, 'hifi', 844, 390, 0, ts, os.path.join(OUT_TS, f'{scr}-844x390-ts{ts}.png')))

CHECK_JS = """() => {
  const W = window.innerWidth, H = window.innerHeight;
  const bad = [];
  const scrolls = [];
  const scrollHosts = [];
  for (const el of document.querySelectorAll('.stage *')) {
    if (el.closest('.safe-overlay')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
    if (el.classList.contains('grain') || el.classList.contains('bg') || el.classList.contains('scrim') || el.classList.contains('fog')) continue;
    if (el.classList.contains('menu-wrap') || el.classList.contains('upgrade-cards') || el.classList.contains('upgrade-foot') || el.classList.contains('upgrade-head') || el.classList.contains('hud-top') || el.classList.contains('hud-bottom')) {
      // full-bleed layout wrappers: check their children instead
    }
    if (['auto', 'scroll'].includes(cs.overflowY) && el.scrollHeight > el.clientHeight + 2) {
      scrolls.push({ cls: String(el.className).slice(0, 36), scrollHeight: el.scrollHeight, clientHeight: el.clientHeight });
      scrollHosts.push(el);
    }
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (scrollHosts.some(h => h !== el && h.contains(el))) continue;
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) {
      bad.push({ tag: el.tagName, cls: String(el.className).slice(0, 60), left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), text: (el.textContent || '').trim().slice(0, 24) });
    }
  }
  return { W, H, bad: bad.slice(0, 12), count: bad.length, scrolls };
}"""

def run_jobs(jobs, out_json):
    report = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/opt/google/chrome/chrome', args=['--force-color-profile=srgb', '--font-render-hinting=none'])
        for scr, mode, w, h, safe, ts, out in jobs:
            page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
            page.goto(f'{APP}?screen={scr}&mode={mode}&safe={safe}&ts={ts}')
            page.wait_for_function('window.__P24_READY === true')
            page.evaluate("() => document.fonts.ready")
            page.wait_for_function("""() => Array.from(document.images).every(i => i.complete && i.naturalWidth > 0)""")
            page.wait_for_timeout(170)
            info = page.evaluate(CHECK_JS)
            page.screenshot(path=out, type='png')
            print(os.path.basename(out), f'{w}x{h}', f'ts{ts}', 'overflow', info['count'], 'scrolls', len(info['scrolls']), info['bad'][:3])
            report.append({'file': os.path.relpath(out, ROOT), 'w': w, 'h': h, 'ts': ts, 'overflow': info['count'], 'bad': info['bad'], 'scrolls': info['scrolls']})
            page.close()
        browser.close()
    with open(out_json, 'w') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

run_jobs(JOBS, os.path.join(ROOT, 'src', 'layout-check.json'))
run_jobs(TS_JOBS, os.path.join(ROOT, 'src', 'text-scale-check.json'))
