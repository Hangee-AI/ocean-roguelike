#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-13 可交付图标资产表：汇总 武器/被动/进化/道具/契约/异象/海图/模式/导航/状态/终局/船 与 UI 9-slice。
产出 icon-atlas.png + icon-atlas.json（供美术/程序/审核共用）。"""
import json, pathlib
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = pathlib.Path(__file__).resolve().parents[1]
SRC = ROOT / 'assets' / 'p20' / 'export' / 'icons' / 'png128'
SHIPS = ROOT / 'assets' / 'art' / 'p20' / 'runtime' / 'ships'
UI9 = ROOT / 'assets' / 'p20' / 'ui9'
FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'

CATS = [
    ('weapons', '武器 weapons', 15),
    ('passives', '被动 passives', 11),
    ('evolutions', '进化 evolutions', 12),
    ('items', '道具 items', 15),
    ('contracts', '契约 contracts', 3),
    ('anomalies', '异象 anomalies', 6),
    ('maps', '海图 maps', 5),
    ('modes', '模式 modes', 8),
    ('nav', '导航/UI 图标 nav', 12),
    ('status', '状态 status', 16),
    ('endgames', '终局 endgames', 5),
]

items = []
for key, label, expect in CATS:
    d = SRC / key
    files = sorted(d.glob('*.png'))
    items.append((key, label, files, str(d.relative_to(ROOT))))
ship_files = sorted((SHIPS).glob('*_s1.png'))
items.append(('ships', '船型 ships(1阶)', ship_files, str(SHIPS.relative_to(ROOT))))
ui_files = sorted([p for p in UI9.glob('*.png')])
items.append(('ui9', 'UI 9-slice', ui_files, str(UI9.relative_to(ROOT))))

COLS = 12
CELL = 82
LABEL_H = 26
SEC_H = 34
PAD = 24
W = PAD * 2 + COLS * CELL
rows = sum((len(f) + COLS - 1) // COLS for _, _, f, _ in items)
H = PAD * 2 + 70 + len(items) * SEC_H + rows * CELL + 60
im = Image.new('RGB', (W, H), (8, 22, 24))
d = ImageDraw.Draw(im)
f_title = ImageFont.truetype(FONT, 26)
f_sec = ImageFont.truetype(FONT, 15)
f_lbl = ImageFont.truetype(FONT, 9)
d.text((PAD, 20), '怒潮孤帆 · P21-13 图标资产表（墨海手记）', font=f_title, fill=(240, 230, 210))
d.text((PAD, 52), '统一：32×32 视框 / 1.6 描边 / 单色剪影 + 材质；源 SVG 见 assets/icons/svg，运行时图集见 assets/p20/atlas', font=f_lbl, fill=(185, 201, 194))
y = 76
manifest = {'set': 'P21-13 图标资产表', 'source': 'assets/p20/export/icons/png128 + assets/art/p20/runtime/ships + assets/p20/ui9', 'categories': []}
for key, label, files, src in items:
    d.rectangle((PAD, y, W - PAD, y + SEC_H - 4), fill=(14, 42, 47))
    d.text((PAD + 8, y + 5), f'{label} · {len(files)}', font=f_sec, fill=(217, 164, 65))
    y += SEC_H
    per_row = 0
    for i, fp in enumerate(files):
        col = i % COLS
        if col == 0 and i > 0:
            y += CELL
        x = PAD + col * CELL
        try:
            ico = Image.open(fp).convert('RGBA')
            if ico.width > 64 or ico.height > 64:
                ico.thumbnail((64, 64), Image.LANCZOS)
            ox = x + (CELL - ico.width) // 2
            oy = y + 2 + (64 - ico.height) // 2
            im.paste(ico, (ox, oy), ico)
        except Exception as e:
            d.text((x + 4, y + 20), 'ERR', font=f_lbl, fill=(201, 75, 58))
        nm = fp.stem
        d.text((x + 2, y + 66), nm[:11], font=f_lbl, fill=(214, 226, 220))
    used_rows = (len(files) + COLS - 1) // COLS
    y += CELL
    manifest['categories'].append({'key': key, 'label': label, 'count': len(files), 'source': src,
                                   'icons': [f.stem for f in files]})

d.text((PAD, H - 44), '使用说明：图标一律经 P20Atlas/Images 按需加载；局内 HUD 用 16/24/32px、卡面 48px，整数倍缩放；', font=f_lbl, fill=(185, 201, 194))
d.text((PAD, H - 26), '未解锁用同色 20% 透明度剪影 + 「未收录」；禁止彩色小画、emoji、圆形光团。', font=f_lbl, fill=(185, 201, 194))
OUT.mkdir(parents=True, exist_ok=True)
im.save(OUT / 'icon-atlas.png', optimize=True)
(OUT / 'icon-atlas.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
print('atlas done', W, H, 'cats', len(manifest['categories']), 'icons', sum(c['count'] for c in manifest['categories']))
