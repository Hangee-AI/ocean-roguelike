#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E2R Boss 40px 灰度/单色剪影矩阵（旧 E2 工作树 vs 新 E2R 工作树）。
用法：python3 docs/handoff/P18-E2R/tools/boss_matrix.py [OLD_ROOT] [NEW_ROOT] [OUT_DIR]
"""
import asyncio, base64, pathlib, subprocess, sys, time
from PIL import Image, ImageDraw, ImageFont
import numpy as np
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve()
REPO = HERE.parents[4]
OLD_ROOT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path('/tmp/ocean_e2')
NEW_ROOT = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else REPO
OUT = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else HERE.parents[1] / 'evidence'
OUT.mkdir(parents=True, exist_ok=True)
FONT_CJK = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
SEEDS = [('lagoon', 'scan0'), ('strait', 'scan29'), ('isles', 'scan2'), ('abyss', 'scan1'), ('vortex', 'scan11')]
NAMES = [('lagoon', '珊瑚礁母 reef', '冠'), ('strait', '冰海巨鲸 ice', '鲸尾'),
         ('isles', '焚村海妖 village', '火冠'), ('abyss', '沉船缝合怪 graveyard', '桅杆'),
         ('vortex', '裂谷之喉 trench', '齿环')]
CHROME = '/opt/google/chrome/chrome'

async def render_root(root: pathlib.Path, outdir: pathlib.Path, port: int):
    outdir.mkdir(parents=True, exist_ok=True)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                           cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, headless=True,
                                        args=['--no-sandbox', '--use-gl=swiftshader'])
            for name, seed in SEEDS:
                pg = await b.new_page(viewport={'width': 800, 'height': 600})
                pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(f'http://127.0.0.1:{port}/preview.html?seed={seed}&tlm=off&auto=1&warp=5&clear=1&god=1&hud=off',
                              wait_until='load')
                await pg.wait_for_function('window.__game && window.__game._worldReady', timeout=30000)
                await pg.wait_for_timeout(400)
                res = await pg.evaluate("""()=>{
                  const g=__game; const b=g.boss;
                  if(!b) return null;
                  const cv=document.createElement('canvas'); cv.width=720; cv.height=600;
                  const ctx=cv.getContext('2d');
                  ctx.translate(360,310); ctx.scale(1.45,1.45);
                  b._drawBody(ctx, 2.0);
                  return {type:b.type,url:cv.toDataURL('image/png')};
                }""")
                if res:
                    (outdir / f'{name}.png').write_bytes(base64.b64decode(res['url'].split(',')[1]))
                    print('render', root.name, name, res['type'], flush=True)
                await pg.close()
            await b.close()
    finally:
        srv.terminate()
    print('errors', root.name, errs[:4])
    return errs

def crop_alpha(im):
    im = im.convert('RGBA')
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > 24)
    return im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))

def alpha_sil(im, h=40, ink=(7, 20, 17), bg=(216, 199, 164)):
    crop = crop_alpha(im)
    w = max(1, round(crop.width * h / crop.height))
    crop = crop.resize((w, h), Image.LANCZOS)
    al = np.asarray(crop)[..., 3].astype(np.float32) / 255.0
    out = np.zeros((h, w, 3), dtype=np.float32)
    out[:] = np.array(bg, dtype=np.float32)
    out = out * (1 - al[..., None]) + np.array(ink, dtype=np.float32) * al[..., None]
    pad = Image.new('RGB', (w + 12, h + 12), bg)
    pad.paste(Image.fromarray(out.astype(np.uint8)), (6, 6))
    return pad

def gray_40(im, h=40, bg=(216, 199, 164)):
    crop = crop_alpha(im)
    w = max(1, round(crop.width * h / crop.height))
    crop = crop.resize((w, h), Image.LANCZOS)
    tile = Image.new('RGB', (w, h), bg)
    tile.paste(crop, (0, 0), crop)
    g = tile.convert('L').convert('RGB')
    pad = Image.new('RGB', (w + 12, h + 12), bg)
    pad.paste(g, (6, 6))
    return pad

def color_40(im, h=40, bg=(216, 199, 164)):
    crop = crop_alpha(im)
    w = max(1, round(crop.width * h / crop.height))
    crop = crop.resize((w, h), Image.LANCZOS)
    tile = Image.new('RGB', (w, h), bg)
    tile.paste(crop, (0, 0), crop)
    pad = Image.new('RGB', (w + 12, h + 12), bg)
    pad.paste(tile, (6, 6))
    return pad

def main():
    old_png = OUT / '_boss_old'
    new_png = OUT / '_boss_new'
    asyncio.run(render_root(OLD_ROOT, old_png, 19110))
    asyncio.run(render_root(NEW_ROOT, new_png, 19111))
    font = lambda s: ImageFont.truetype(FONT_CJK, s)
    cellw, cellh = 190, 130
    rows = [('E2 旧 · alpha 40px', lambda p: alpha_sil(p, 40), 50),
            ('E2R 新 · alpha 40px', lambda p: alpha_sil(p, 40), 50),
            ('E2R 新 · 灰度 40px', lambda p: gray_40(p, 40), 50),
            ('E2R 新 · 彩色 40px', lambda p: color_40(p, 40), 50)]
    W, H = cellw * 5, 86 + len(rows) * (cellh + 16) + 80
    sheet = Image.new('RGB', (W, H), (216, 199, 164))
    d = ImageDraw.Draw(sheet)
    d.text((18, 14), 'P18-E2R · 5 Boss 40px 单色/灰度剪影矩阵', font=font(24), fill=(20, 28, 26))
    d.text((18, 48), '每个 Boss 单靠轮廓区分：珊瑚礁母=鹿角冠 · 冰海巨鲸=大叉尾 · 焚村海妖=火冠+举爪 · 沉船缝合怪=高桅残帆 · 裂谷之喉=大齿环',
           font=font(13), fill=(38, 48, 44))
    for ri, (label, fn, oy) in enumerate(rows):
        y0 = 86 + ri * (cellh + 16)
        d.text((18, y0), label, font=font(14), fill=(30, 40, 36))
        for i, (key, name, trait) in enumerate(NAMES):
            src = old_png if ri == 0 else new_png
            im = Image.open(src / f'{key}.png')
            tile = fn(im)
            cx = i * cellw + (cellw - tile.width) // 2
            cy = y0 + 26 + (50 - tile.height) // 2
            sheet.paste(tile, (cx, cy))
            if ri == 0:
                d.text((i * cellw + 14, y0 + 82), name, font=font(12), fill=(20, 28, 26))
                d.text((i * cellw + cellw - 46, y0 + 82), trait, font=font(13), fill=(90, 28, 20))
    # 底部识别要点
    yb = H - 58
    d.rectangle([0, yb - 8, W, H], fill=(24, 38, 35))
    d.text((18, yb), '验收：40px 纯单色下 5 个轮廓互不混淆；type mark/名称只作辅助，不再是识别必需。',
           font=font(14), fill=(232, 214, 180))
    out = OUT / 'bosses_40px_gray_matrix.png'
    sheet.save(out)
    print('saved', out, sheet.size)

if __name__ == '__main__':
    main()
