import os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
OUT = os.path.join(ROOT, 'assets', 'fx')
os.makedirs(OUT, exist_ok=True)

KINDS = [
    'broadside_projectile', 'broadside_hit',
    'whirlpool_projectile', 'whirlpool_hit',
    'ballista_projectile', 'ballista_hit',
]

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/opt/google/chrome/chrome', args=['--force-color-profile=srgb'])
    for kind in KINDS:
        pg = b.new_page(viewport={'width': 1200, 'height': 260}, device_scale_factor=1)
        pg.goto('file://' + os.path.join(SRC, 'fx.html') + f'?kind={kind}')
        pg.wait_for_function("document.title === 'ready'")
        pg.wait_for_timeout(120)
        out = os.path.join(OUT, f'fx_{kind}.png')
        pg.screenshot(path=out, omit_background=True, type='png')
        print(out)
        pg.close()
    b.close()
