import sys, asyncio, re
from playwright.async_api import async_playwright
svg_path, png_path, w, h = sys.argv[1:5]
w=int(w); h=int(h)
svg=open(svg_path).read()
svg=re.sub(r'width="[^"]+"', f'width="{w}"', svg, count=1)
svg=re.sub(r'height="[^"]+"', f'height="{h}"', svg, count=1)
html=f'<html><body style="margin:0;background:transparent">{svg}</body></html>'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/opt/google/chrome/chrome', args=['--no-sandbox'])
        page=await b.new_page(viewport={'width':w,'height':h}, device_scale_factor=1)
        await page.set_content(html)
        await page.screenshot(path=png_path, omit_background=True)
        await b.close()
asyncio.run(main())
