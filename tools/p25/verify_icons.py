#!/usr/bin/env python3
"""核对 P24 遗留 P2 图标清零：6 把旧扩充武器+6 进化+8 旧船体改造 全在 P25_IMG 且真实加载。"""
import asyncio, json, time
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/P25/evidence/icons.json'
async def main():
    out = {'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'expectedOld': {}, 'errors': [], 'ok': False}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-gpu'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        pg.on('pageerror', lambda e: out['errors'].append(str(e)))
        await pg.goto('http://127.0.0.1:8125/preview.html?seed=icons&tlm=off&tier=low', wait_until='load', timeout=60000)
        await pg.wait_for_function('() => window.__game && window.__game._worldReady && window.__P25 && window.__P25.ready', timeout=60000)
        await pg.wait_for_function('() => { const g=window.__game; const im=g.images; return im && im.get && im.get("refit_whaleboneSpine") && im.get("tidehook"); }', timeout=15000)
        res = await pg.evaluate("""async () => {
          const core = await import('/assets/art/code/p25core.js');
          const g = window.__game, im = g.images;
          const keys = Object.keys(core.P25_IMG || {});
          const old = ['cleaver','depthcharge','whaleoil','tether','ricochet','trawl','evo_cleaver','evo_depthcharge','evo_whaleoil','evo_tether','evo_ricochet','evo_trawl','hull_anchor','hull_counter','hull_gate','hull_hook','hull_launch','hull_ram','hull_sail','hull_wake'];
          const map = {};
          for (const k of old) { const img = im.get(k); map[k] = { inP25_IMG: k in core.P25_IMG, loaded: !!(img && img.width > 0 && img.height > 0), w: img && img.width || 0, h: img && img.height || 0 }; }
          return { p25ImgCount: keys.length, imagesReady: window.__P25.imagesReady(im), old: map };
        }""")
        out['expectedOld'] = res['old']; out['p25ImgCount'] = res['p25ImgCount']; out['imagesReady'] = res['imagesReady']
        out['ok'] = all(v['inP25_IMG'] and v['loaded'] for v in res['old'].values()) and not out['errors'] and res['imagesReady'] == res['p25ImgCount']
        await b.close()
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2)); print(json.dumps(out, ensure_ascii=False, indent=2))
if __name__ == '__main__': asyncio.run(main())
