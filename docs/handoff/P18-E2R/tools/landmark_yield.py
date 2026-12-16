#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E2R Boss / 地标让位对比（高画质 + 低画质；E2 旧 vs E2R 新）。
用法：python3 docs/handoff/P18-E2R/tools/landmark_yield.py [OLD_ROOT] [NEW_ROOT] [OUT_DIR]
"""
import asyncio, pathlib, subprocess, sys, time
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve()
REPO = HERE.parents[4]
OLD_ROOT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path('/tmp/ocean_e2')
NEW_ROOT = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else REPO
OUT = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else HERE.parents[1] / 'evidence'
OUT.mkdir(parents=True, exist_ok=True)
FONT_CJK = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
CHROME = '/opt/google/chrome/chrome'

SCENE_JS = """()=>{
  const g=__game,p=g.players[0],s=p.ship,b=g.boss,fx=g.mapGen.map.fx;
  g.running=false;
  const huts=fx.huts||[];
  if(!huts.length) return {ok:false};
  const L=huts[0];
  b.active=true; b.done=false; b.type='village'; b.archetype='pyre'; b.spawnT=1;
  b.state='strike'; b.timer=0.5; b.hp=b.maxHp*0.4;
  b.x=L.x+118; b.y=L.y+58;
  s.x=L.x-170; s.y=L.y+150;
  g.camera.zoom=1.45; g.camera.viewW=g.viewW/1.45; g.camera.viewH=g.viewH/1.45;
  g.camera.x=(L.x+30)-g.camera.viewW/2; g.camera.y=(L.y+20)-g.camera.viewH/2;
  g.camera.shake=0; g.camera.kickX=0; g.camera.kickY=0;
  g.sea.time=4.2;
  g.render();
  return {ok:true,tier:g.renderTier,hut:{x:L.x,y:L.y,scale:L.scale},boss:{x:b.x,y:b.y}};
}"""

async def cap(root: pathlib.Path, tier: str, out: pathlib.Path, port: int):
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                           cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, headless=True,
                                        args=['--no-sandbox', '--use-gl=swiftshader'])
            pg = await b.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.goto(f'http://127.0.0.1:{port}/preview.html?seed=scan2&tier={tier}&tlm=off&auto=1&warp=4&clear=1&god=1&hud=off',
                          wait_until='load')
            await pg.wait_for_function('window.__game && window.__game._worldReady', timeout=30000)
            await pg.wait_for_timeout(450)
            info = await pg.evaluate(SCENE_JS)
            await pg.wait_for_timeout(90)
            await pg.screenshot(path=str(out))
            print('yield', root.name, tier, info, 'errs', errs[:3], flush=True)
            await b.close()
    finally:
        srv.terminate()

def main():
    raw = OUT / '_yield'
    raw.mkdir(exist_ok=True)
    jobs = [
        (OLD_ROOT, 'high', raw / 'old_high.png', 19130),
        (OLD_ROOT, 'low', raw / 'old_low.png', 19131),
        (NEW_ROOT, 'high', raw / 'new_high.png', 19132),
        (NEW_ROOT, 'low', raw / 'new_low.png', 19133),
    ]
    for root, tier, out, port in jobs:
        asyncio.run(cap(root, tier, out, port))
    font = lambda s: ImageFont.truetype(FONT_CJK, s)
    CW, CH = 560, 315
    sheet = Image.new('RGB', (CW * 2 + 24, 100 + 2 * (CH + 50) + 30), (16, 28, 27))
    d = ImageDraw.Draw(sheet)
    d.text((18, 14), 'P18-E2R · Boss 与地标重叠：地标让位（高画质 / 低画质）', font=font(22), fill=(238, 222, 190))
    d.text((18, 48), '左列 E2 旧（地标全不透明）；右列 E2R 新（Boss 260px 内地标半透明让位，低画质同路径生效）',
           font=font(13), fill=(170, 190, 180))
    cells = [('E2 旧 · 高画质', raw / 'old_high.png', 0, 0),
             ('E2R 新 · 高画质', raw / 'new_high.png', 1, 0),
             ('E2 旧 · 低画质', raw / 'old_low.png', 0, 1),
             ('E2R 新 · 低画质', raw / 'new_low.png', 1, 1)]
    for label, p, ci, ri in cells:
        im = Image.open(p).convert('RGB').crop((20, 10, 1260, 710)).resize((CW, CH), Image.LANCZOS)
        x = 12 + ci * (CW + 12)
        y = 88 + ri * (CH + 50)
        d.text((x, y), label, font=font(15), fill=(238, 222, 190))
        sheet.paste(im, (x, y + 24))
    out = OUT / 'boss_landmark_yield.png'
    sheet.save(out)
    print('saved', out, sheet.size)

if __name__ == '__main__':
    main()
