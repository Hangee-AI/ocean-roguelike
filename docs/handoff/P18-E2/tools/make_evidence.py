#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E2 证据图合成：新旧并排 + 40px 剪影。只在 docs/ 下产出，不进包体。"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np

ROOT = Path('/workspace/ocean-roguelike')
EV = ROOT / 'docs/handoff/P18-E2/evidence'
EV.mkdir(parents=True, exist_ok=True)

OLD_SHOTS = Path('/tmp/p18e2_before')
NEW_SHOTS = Path('/tmp/final_new')
OLD_BOSS = Path('/tmp/bosses_old')
NEW_BOSS = Path('/tmp/bosscheck3')
OLD_W = Path('/tmp/weapons_old')
NEW_W = Path('/tmp/final_new')
OLD_SIL = Path('/tmp/boss_sil_old')
NEW_SIL = Path('/tmp/boss_sil_new')
OLD_ROOT = Path('/tmp/ocean_base')
NEW_ROOT = Path('/workspace/ocean-roguelike')

FONT = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
FONT_S = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
def font(sz, cjk=True):
    try:
        return ImageFont.truetype(FONT if cjk else FONT_S, sz)
    except Exception:
        return ImageFont.load_default()

INK = (7, 20, 17)
PAPER = (234, 217, 184)
BG = (12, 28, 27)
TEAL = (20, 44, 42)

def label(img, xy, text, sz=18, fill=(246, 230, 196)):
    d = ImageDraw.Draw(img)
    f = font(sz)
    x, y = xy
    bb = d.textbbox((x, y), text, font=f)
    d.rectangle([bb[0]-5, bb[1]-3, bb[2]+5, bb[3]+3], fill=(6, 16, 15))
    d.text((x, y), text, font=f, fill=fill)

def alpha_sil(img, height=40, color=INK, bg=PAPER):
    """取 alpha 通道做剪影，裁 bbox 后按高度缩放，垫在纸色底上。"""
    im = img.convert('RGBA')
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > 24)
    if len(xs) == 0:
        return Image.new('RGB', (height + 8, height + 8), bg)
    crop = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    w = max(1, round(crop.width * height / crop.height))
    crop = crop.resize((w, height), Image.LANCZOS)
    al = np.asarray(crop)[..., 3].astype(np.float32) / 255.0
    out = np.zeros((height, w, 3), dtype=np.float32)
    out[:] = np.array(bg, dtype=np.float32)
    ink = np.array(color, dtype=np.float32)
    out = out * (1 - al[..., None]) + ink * al[..., None]
    pad = Image.new('RGB', (w + 12, height + 12), bg)
    pad.paste(Image.fromarray(out.astype(np.uint8)), (6, 6))
    return pad

def fit(im, w, h):
    im = im.copy()
    im.thumbnail((w, h), Image.LANCZOS)
    return im

# 1) 五海域场景 旧|新
biomes = [('lagoon', '珊瑚礁湖 reef'), ('strait', '冰裂海峡 ice'), ('isles', '渔村浅滩 village'),
          ('abyss', '沉船墓场 graveyard'), ('vortex', '深渊裂谷 trench')]
CW, CH = 640, 360
sheet = Image.new('RGB', (CW * 2, (CH + 26) * 5), BG)
for i, (key, name) in enumerate(biomes):
    y = i * (CH + 26)
    for j, (tag, p) in enumerate([('旧 OLD', OLD_SHOTS / f'biome_{key}.png'), ('新 NEW', NEW_SHOTS / f'biome_{key}.png')]):
        im = Image.open(p).convert('RGB').resize((CW, CH), Image.LANCZOS)
        sheet.paste(im, (j * CW, y + 26))
        label(sheet, (j * CW + 10, y + 3), f'{tag} · {name}', 18)
sheet.save(EV / 'compare_biomes.png')

# 2) 鱼 旧|新 + 40px 剪影
fish = [('fish_common.png', '常见鱼'), ('fish_barracuda.png', '迅鱼'), ('fish_armored.png', '铁甲鱼'),
        ('fish_poison.png', '毒棘鱼'), ('fish_puffer.png', '河豚'), ('fish_eel.png', '电鳗'),
        ('fish_angler.png', '鮟鱇'), ('fish_herring.png', '银鲱'), ('fish_elite.png', '精英鱼')]
cellw, cellh = 300, 170
sheet = Image.new('RGB', (cellw * 3, (cellh + 24) * 6), TEAL)
for i, (fn, name) in enumerate(fish):
    col, row = i % 3, (i // 3) * 2
    for j, (tag, root) in enumerate([('旧', OLD_ROOT), ('新', NEW_ROOT)]):
        im = Image.open(root / 'assets/sprites' / fn).convert('RGBA')
        tile = Image.new('RGB', (cellw, cellh), TEAL)
        f = fit(im, cellw - 40, cellh - 20)
        tile.paste(f, ((cellw - f.width) // 2, (cellh - f.height) // 2), f)
        y = (row + j) * (cellh + 24)
        sheet.paste(tile, (col * cellw, y + 24))
        label(sheet, (col * cellw + 8, y + 2), f'{tag} · {name}', 16)
sheet.save(EV / 'compare_fish.png')

sh = Image.new('RGB', (9 * 92, 2 * 66 + 24), TEAL)
label(sh, (8, 2), '40px 剪影：上排 旧 / 下排 新', 16)
for i, (fn, name) in enumerate(fish):
    for j, root in enumerate([OLD_ROOT, NEW_ROOT]):
        sil = alpha_sil(Image.open(root / 'assets/sprites' / fn), 40)
        sh.paste(sil, (i * 92 + (92 - sil.width) // 2, 24 + j * 60 + 10))
sh.save(EV / 'fish_40px.png')

# 3) 5 艘船：贴图旧新 + 游戏内旧新 + 40px 剪影
old_map = ['ship_main_hull.png', 'ship_ram_hull.png', 'ship_lantern_hull.png', 'ship_ram_hull.png', 'ship_lantern_hull.png']
new_map = ['ship_main_hull.png', 'ship_ram_hull.png', 'ship_lantern_hull.png', 'ship_icebreaker_hull.png', 'ship_fisher_hull.png']
ship_names = ['帆船 sail', '撞角船 ram', '灯船 lantern', '破冰号 icebreaker(蓝图)', '渔火号 fisher(蓝图)']
SWH, SHH = 190, 380
sheet = Image.new('RGB', (SWH * 5, SHH * 2 + 50), TEAL)
for i, name in enumerate(ship_names):
    for j, (tag, root, fn) in enumerate([('旧', OLD_ROOT, old_map[i]), ('新', NEW_ROOT, new_map[i])]):
        im = Image.open(root / 'assets/sprites' / fn).convert('RGBA')
        tile = Image.new('RGB', (SWH, SHH), TEAL)
        f = fit(im, SWH - 14, SHH - 16)
        tile.paste(f, ((SWH - f.width) // 2, (SHH - f.height) // 2), f)
        sheet.paste(tile, (i * SWH, j * SHH + 26))
        label(sheet, (i * SWH + 6, j * SHH + 3), f'{tag} · {name}', 15)
sheet.save(EV / 'compare_ships.png')

sh = Image.new('RGB', (5 * 96, 2 * 66 + 24), TEAL)
label(sh, (8, 2), '40px 剪影（单色）上排 旧 / 下排 新', 16)
for i in range(5):
    for j, (root, fn) in enumerate([(OLD_ROOT, old_map[i]), (NEW_ROOT, new_map[i])]):
        sil = alpha_sil(Image.open(root / 'assets/sprites' / fn), 40)
        sh.paste(sil, (i * 96 + (96 - sil.width) // 2, 24 + j * 60 + 10))
sh.save(EV / 'ships_40px.png')

# 3b) 游戏内船 旧新
ingame = [('sail', '帆船 sail'), ('ram', '撞角船 ram'), ('lantern', '灯船 lantern')]
SW, SH = 520, 180
sheet = Image.new('RGB', (SW, SH * 6), BG)
for i, (sid, name) in enumerate(ingame):
    for j, (tag, p) in enumerate([('旧', OLD_W / f'ship_{sid}.png'), ('新', NEW_W / f'ship_{sid}.png')]):
        im = Image.open(p).convert('RGB')
        w, h = im.size
        cr = im.crop((w // 2 - 260, h // 2 - 140, w // 2 + 260, h // 2 + 140)).resize((SW, SH), Image.LANCZOS)
        y = (i * 2 + j) * SH
        sheet.paste(cr, (0, y))
        label(sheet, (8, y + 4), f'{tag} · {name}', 16)
sheet.save(EV / 'compare_ships_ingame.png')

# 4) 5 Boss 旧新 + 40px 剪影
bosses = [('lagoon', '珊瑚礁母 reef'), ('strait', '冰海巨鲸 ice'), ('isles', '焚村海妖 village'),
          ('abyss', '沉船缝合怪 graveyard'), ('vortex', '裂谷之喉 trench')]
BW, BH = 440, 300
sheet = Image.new('RGB', (BW * 5, BH * 2 + 30), BG)
for i, (key, name) in enumerate(bosses):
    for j, (tag, p) in enumerate([('旧', OLD_BOSS / f'{key}.png'), ('新', NEW_BOSS / f'{key}.png')]):
        im = Image.open(p).convert('RGB')
        w, h = im.size
        cr = im.crop((w // 2 - 280, h // 2 - 190, w // 2 + 280, h // 2 + 190)).resize((BW, BH), Image.LANCZOS)
        sheet.paste(cr, (i * BW, j * BH + 30))
        label(sheet, (i * BW + 8, j * BH + 5), f'{tag} · {name}', 16)
sheet.save(EV / 'compare_bosses.png')

sh = Image.new('RGB', (5 * 146, 2 * 66 + 24), PAPER)
label(sh, (8, 2), '40px 剪影（alpha）上排 旧 / 下排 新', 16)
for i, (key, name) in enumerate(bosses):
    for j, root in enumerate([OLD_SIL, NEW_SIL]):
        sil = alpha_sil(Image.open(root / f'{key}.png'), 40)
        sh.paste(sil, (i * 146 + (146 - sil.width) // 2, 24 + j * 60 + 10))
sh.save(EV / 'bosses_40px.png')

# 5) 12 个局内武器 旧|新
weapons = ['broadside', 'lightning', 'lantern', 'dolphin', 'whirlpool', 'charge',
           'tentacle', 'frost', 'mine', 'beacon', 'ballista', 'whalesong']
names = {'broadside': '舷炮 broadside', 'lightning': '引雷 lightning', 'lantern': '诱灯 lantern',
         'dolphin': '海豚 dolphin', 'whirlpool': '漩涡 whirlpool', 'charge': '冲撞 charge',
         'tentacle': '触手 tentacle', 'frost': '霜环 frost', 'mine': '水雷 mine',
         'beacon': '灯塔 beacon', 'ballista': '弩炮 ballista', 'whalesong': '鲸歌 whalesong'}
TW, TH = 560, 315
sheet = Image.new('RGB', (TW * 2, (TH + 26) * 12), BG)
for i, wid in enumerate(weapons):
    for j, (tag, root) in enumerate([('旧', OLD_W), ('新', NEW_W)]):
        im = Image.open(root / f'w_{wid}.png').convert('RGB').resize((TW, TH), Image.LANCZOS)
        y = i * (TH + 26)
        sheet.paste(im, (j * TW, y + 26))
        label(sheet, (j * TW + 8, y + 3), f'{tag} · {names[wid]}', 16)
sheet.save(EV / 'compare_weapons.png')

# 6) 武器 40px 图标剪影（15 类；E3 单色图标未改）
wclasses = [('lightning', '引雷'), ('harpoon', '鱼叉(退)'), ('lantern', '诱灯'), ('dolphin', '海豚'),
            ('whirlpool', '漩涡'), ('charge', '冲撞'), ('thunderhead', '雷暴(退)'), ('seagull', '海鸥(退)'),
            ('frost', '霜环'), ('tentacle', '触手'), ('mine', '水雷'), ('beacon', '灯塔'),
            ('ballista', '弩炮'), ('whalesong', '鲸歌'), ('vortexAnchor', '锚涡(退)')]
sh = Image.new('RGB', (15 * 92, 98), PAPER)
label(sh, (8, 0), '15 武器类 40px 图标剪影（沿用 E3 单色规范；局内图形新旧见 compare_weapons）', 14)
for i, (wid, nm) in enumerate(wclasses):
    p = NEW_ROOT / 'assets/icons' / f'{wid}.png'
    if not p.exists():
        continue
    im = Image.open(p).convert('RGBA')
    tile = Image.new('RGB', (74, 52), PAPER)
    f = fit(im, 66, 42)
    tile.paste(f, ((74 - f.width) // 2, (52 - f.height) // 2), f)
    # 转墨色剪影
    arr = np.asarray(tile).astype(np.float32)
    lum = arr.mean(axis=2)
    m = (lum < 200).astype(np.float32)[..., None]
    out = arr * (1 - m) + np.array(INK, dtype=np.float32) * m
    sh.paste(Image.fromarray(out.astype(np.uint8)), (i * 92 + 9, 24))
    label(sh, (i * 92 + 3, 78), nm, 11)
sh.save(EV / 'weapons_40px_icons.png')

# 7) 摆件 / 事件 / 图鉴 抽样 旧|新
samples = ['hut_stilt.png', 'boat_row.png', 'wreck.png', 'lighthouse.png', 'kelp.png', 'net_rack.png',
           'event_chest.png', 'event_altar.png', 'event_merchant.png', 'event_stormEye.png', 'event_survivor.png']
cell = 150
sheet = Image.new('RGB', (cell * 11, cell * 2 + 30), TEAL)
for i, fn in enumerate(samples):
    for j, (tag, root) in enumerate([('旧', OLD_ROOT), ('新', NEW_ROOT)]):
        im = Image.open(root / 'assets/sprites' / fn).convert('RGBA')
        tile = Image.new('RGB', (cell, cell), TEAL)
        f = fit(im, cell - 18, cell - 18)
        tile.paste(f, ((cell - f.width) // 2, (cell - f.height) // 2), f)
        sheet.paste(tile, (i * cell, j * cell + 26))
    label(sheet, (i * cell + 4, 2), fn.replace('.png', '').replace('event_', ''), 12)
label(sheet, (4, cell + 30), '下排：新（上排：旧）', 14)
sheet.save(EV / 'compare_decor.png')

# 8) 拷贝关键截图
import shutil
shots = ROOT / 'docs/handoff/P18-E2/screenshots'
shots.mkdir(parents=True, exist_ok=True)
for fn in ['biome_lagoon.png', 'biome_strait.png', 'biome_isles.png', 'biome_abyss.png', 'biome_vortex.png',
           'bestiary.png', 'fishshow.png', 'menu.png', 'viewport_320.png', 'viewport_390.png',
           'viewport_1280.png', 'low_quality.png', 'no_webgl.png']:
    src = NEW_SHOTS / fn
    if src.exists():
        shutil.copy2(src, shots / fn)
for key, _ in bosses:
    src = NEW_BOSS / f'{key}.png'
    if src.exists():
        shutil.copy2(src, shots / f'boss_{key}.png')
# pass2 frames
p2 = Path('/tmp/pass2_final')
if p2.exists():
    for b in ['lagoon', 'strait', 'isles', 'abyss', 'vortex']:
        for st in [60, 168, 174]:
            src = p2 / f'{b}_{st:03d}.png'
            if src.exists():
                shutil.copy2(src, shots / f'pass2_{b}_{st}.png')
    if (p2 / 'summary.json').exists():
        shutil.copy2(p2 / 'summary.json', ROOT / 'docs/handoff/P18-E2/evidence/pass2_summary.json')
print('evidence generated at', EV)
