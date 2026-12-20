from PIL import Image, ImageEnhance, ImageOps
import os

ROOT = os.path.dirname(os.path.dirname(__file__))
SRC = os.path.join(ROOT, 'src')
OUT = os.path.join(ROOT, 'assets')

def grade(im, sat=0.92, contrast=1.04, bright=0.97, warm=0.0):
    im = im.convert('RGB')
    im = ImageEnhance.Color(im).enhance(sat)
    im = ImageEnhance.Contrast(im).enhance(contrast)
    im = ImageEnhance.Brightness(im).enhance(bright)
    if warm:
        r, g, b = im.split()
        r = r.point(lambda v: min(255, int(v * (1 + warm * 0.10))))
        b = b.point(lambda v: min(255, int(v * (1 - warm * 0.12))))
        im = Image.merge('RGB', (r, g, b))
    return im

def crop_bg(name, out, sat=0.88, bright=0.92, warm=0.4):
    im = Image.open(os.path.join(SRC, name)).convert('RGB')
    w, h = im.size
    # remove bottom watermark band
    im = im.crop((0, 0, w, int(h * 0.905)))
    w, h = im.size
    # center crop to 16:9
    tw = int(h * 16 / 9)
    if w > tw:
        x = (w - tw) // 2
        im = im.crop((x, 0, x + tw, h))
    else:
        th = int(w * 9 / 16)
        y = (h - th) // 2
        im = im.crop((0, y, w, y + th))
    im = im.resize((1920, 1080), Image.LANCZOS)
    im = grade(im, sat=sat, bright=bright, warm=warm)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out, 'PNG', optimize=True)
    print('bg', out, im.size)

def crop_sq(name, out, size, inset=0.02, bottom=0.11, sat=0.94, bright=0.98, warm=0.25):
    im = Image.open(os.path.join(SRC, name)).convert('RGB')
    w, h = im.size
    l = int(w * inset); t = int(h * inset); r = int(w * (1 - inset)); b = int(h * (1 - bottom))
    im = im.crop((l, t, r, b))
    w, h = im.size
    s = min(w, h)
    x = (w - s) // 2; y = (h - s) // 2
    im = im.crop((x, y, x + s, y + s)).resize((size, size), Image.LANCZOS)
    im = grade(im, sat=sat, bright=bright, warm=warm)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out, 'PNG', optimize=True)
    print('sq', out, im.size)

bg = lambda n: os.path.join(OUT, 'backgrounds', n)
crop_bg('raw_bg_menu.jpg', bg('bg_menu.png'), sat=0.90, bright=0.92, warm=0.3)
crop_bg('raw_bg_lagoon.jpg', bg('bg_lagoon.png'), sat=0.85, bright=0.88, warm=0.3)
crop_bg('raw_bg_upgrade.jpg', bg('bg_upgrade.png'), sat=0.82, bright=0.85, warm=0.3)
crop_bg('raw_bg_result.jpg', bg('bg_result.png'), sat=0.80, bright=0.88, warm=0.5)
crop_bg('raw_bg_combat.jpg', bg('bg_combat.png'), sat=0.78, bright=0.86, warm=0.45)

crop_sq('raw_ship_t1.jpg', os.path.join(OUT, 'ships', 'ship_sail_tier1.png'), 1024, bottom=0.12)
crop_sq('raw_ship_t2.jpg', os.path.join(OUT, 'ships', 'ship_sail_tier2.png'), 1024, bottom=0.12)
crop_sq('raw_ship_t3.jpg', os.path.join(OUT, 'ships', 'ship_sail_tier3.png'), 1024, bottom=0.12)
crop_sq('raw_boss_reef.jpg', os.path.join(OUT, 'boss', 'boss_reef_mother.png'), 1024, bottom=0.12)
crop_sq('raw_enemy_rammer.jpg', os.path.join(OUT, 'enemies', 'enemy_rammer.png'), 768, bottom=0.12)
crop_sq('raw_enemy_siphon.jpg', os.path.join(OUT, 'enemies', 'enemy_siphon.png'), 768, bottom=0.12)
crop_sq('raw_enemy_herald.jpg', os.path.join(OUT, 'enemies', 'enemy_herald.png'), 768, bottom=0.12)

for src, dst in [
    ('raw_icon_broadside.jpg', 'weapons/icon_broadside.png'),
    ('raw_icon_evo_broadside.jpg', 'weapons/icon_evo_chain_battery.png'),
    ('raw_icon_whirlpool.jpg', 'weapons/icon_whirlpool.png'),
    ('raw_icon_evo_whirlpool.jpg', 'weapons/icon_evo_abyss_tide.png'),
    ('raw_icon_ballista.jpg', 'weapons/icon_ballista.png'),
    ('raw_icon_evo_ballista.jpg', 'weapons/icon_evo_headhunter_ballista.png'),
]:
    crop_sq(src, os.path.join(OUT, dst), 512, inset=0.03, bottom=0.12, sat=0.94, bright=0.98, warm=0.25)
