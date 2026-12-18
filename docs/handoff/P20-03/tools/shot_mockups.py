import asyncio
from pathlib import Path
from playwright.async_api import async_playwright

BASE = Path(__file__).resolve().parent
OUT = BASE.parents[2] / 'art' / 'P20-03' / 'mockups'
OUT.mkdir(parents=True, exist_ok=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/opt/google/chrome/chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
        for v, w, h in [('1280', 1280, 720), ('960', 960, 540), ('390', 390, 844)]:
            for annot in ['0', '1']:
                page = await b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
                await page.goto(f'file://{BASE}/menu_mockup.html?v={v}&annot={annot}')
                await page.wait_for_timeout(350)
                suffix = '_annotated' if annot == '1' else ''
                await page.screenshot(path=str(OUT / f'menu_{v}x{h}{suffix}.png'))
                await page.close()
        await b.close()

asyncio.run(main())
