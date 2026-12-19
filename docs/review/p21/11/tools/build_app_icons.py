#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-11 应用图标生成：从主视觉 keyart 取孤帆主画面，叠「墨海手记」铜环/朱砂印/标题。
产出 docs/review/p21/11/icons/icon_<size>.png 与 preview_sheet.png。"""
import pathlib, json
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = pathlib.Path(__file__).resolve().parents[1] / 'icons'
OUT.mkdir(parents=True, exist_ok=True)
ART = ROOT / 'assets' / 'keyart.jpg'
SERIF = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
SIZES = [1024, 512, 256, 192, 180, 128, 96, 64, 48, 32]

src = Image.open(ART).convert('RGB')
W, H = src.size
# 以孤帆为中心取正方形（源图 1024x439，船在 x≈0.25、y≈0.62）
side = H
left = max(0, min(W - side, int(W * 0.25 - side * 0.44)))
crop = src.crop((left, 0, left + side, side)).resize((1024, 1024), Image.LANCZOS)
img = crop.convert('RGBA')

# 压暗 + 暗角，保证 32px 也能读出船与灯
shade = Image.new('RGBA', (1024, 1024), (4, 16, 15, 0))
d = ImageDraw.Draw(shade)
for y in range(1024):
    a = int(min(150, max(0, (y - 560) * 0.42)))
    d.line([(0, y), (1024, y)], fill=(4, 16, 15, a))
img = Image.alpha_composite(img, shade)

vig = Image.new('L', (1024, 1024), 0)
vd = ImageDraw.Draw(vig)
vd.ellipse((-200, -200, 1224, 1224), fill=255)
vig = vig.filter(ImageFilter.GaussianBlur(120))
edge = Image.new('RGBA', (1024, 1024), (3, 12, 13, 255))
edge.putalpha(Image.eval(vig, lambda v: int((255 - v) * 0.62)))
img = Image.alpha_composite(img, edge)

d = ImageDraw.Draw(img)
# 黄铜罗盘细环（主视觉身份，不抢船）
for r, w, a in [(486, 7, 190), (462, 2, 120)]:
    ring = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    rd.ellipse((512 - r, 512 - r, 512 + r, 512 + r), outline=(217, 164, 65, a), width=w)
    img = Image.alpha_composite(img, ring)
d = ImageDraw.Draw(img)
for i in range(16):
    import math
    ang = i * math.pi / 8
    r0, r1 = 462, (492 if i % 4 == 0 else 478)
    d.line([(512 + math.cos(ang) * r0, 512 + math.sin(ang) * r0),
            (512 + math.cos(ang) * r1, 512 + math.sin(ang) * r1)],
           fill=(217, 164, 65, 170), width=4 if i % 4 == 0 else 2)

# 标题（底部）：骨白 + 墨边偏移，保证小尺寸辨识
title = '怒潮孤帆'
font_title = ImageFont.truetype(SERIF, 132)
font_sub = ImageFont.truetype(SERIF, 34)
box = d.textbbox((0, 0), title, font=font_title)
tw = box[2] - box[0]
tx = (1024 - tw) / 2
ty = 800
d.text((tx + 4, ty + 5), title, font=font_title, fill=(3, 12, 13, 220))
d.text((tx, ty), title, font=font_title, fill=(240, 230, 210, 255))
sub = '墨海手记'
sb = d.textbbox((0, 0), sub, font=font_sub)
d.text(((1024 - (sb[2] - sb[0])) / 2, 950), sub, font=font_sub, fill=(217, 164, 65, 225))

# 朱砂印（右上）
seal_x, seal_y, seal_s = 800, 78, 128
d.rounded_rectangle((seal_x, seal_y, seal_x + seal_s, seal_y + seal_s), radius=10,
                    fill=(201, 75, 58, 238), outline=(240, 230, 210, 150), width=4)
font_seal = ImageFont.truetype(SERIF, 62)
for i, ch in enumerate('怒潮'):
    cb = d.textbbox((0, 0), ch, font=font_seal)
    cw = cb[2] - cb[0]
    d.text((seal_x + seal_s / 2 - cw / 2, seal_y + 6 + i * 58), ch, font=font_seal, fill=(240, 230, 210, 245))

img = img.convert('RGB')
manifest = {'set': 'P21-11 怒潮孤帆 应用图标', 'source': 'assets/keyart.jpg + Noto Serif CJK SC', 'sizes': []}
for s in SIZES:
    out = img.resize((s, s), Image.LANCZOS)
    p = OUT / f'icon_{s}.png'
    out.save(p, optimize=True)
    manifest['sizes'].append({'size': s, 'file': p.name, 'bytes': p.stat().st_size})
(OUT / 'icons-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')

# 预览表（1024/256/64/32 并排）
sheet = Image.new('RGB', (1024 + 256 + 128 + 64 + 96, 1024), (8, 24, 24))
x = 24
for s in [1024, 256, 64, 32]:
    im = img.resize((s, s), Image.LANCZOS)
    sheet.paste(im, (x, 24))
    x += s + 24
sheet.save(OUT / 'preview_sheet.png', optimize=True)
print('icons done:', len(SIZES))
