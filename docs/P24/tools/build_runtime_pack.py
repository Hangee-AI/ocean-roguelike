import os, json
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets')
OUT = os.path.join(ROOT, 'runtime-pack')
os.makedirs(OUT, exist_ok=True)

# (category, source relative to assets/, output relative to runtime-pack/, max_w, max_h, quality)
ITEMS = []
for n in ['icon_broadside', 'icon_evo_chain_battery', 'icon_whirlpool', 'icon_evo_abyss_tide', 'icon_ballista', 'icon_evo_headhunter_ballista']:
    ITEMS.append(('weapons', f'weapons/{n}.png', f'weapons/{n}.webp', 256, 256, 88))
for n in ['ship_sail_tier1', 'ship_sail_tier2', 'ship_sail_tier3']:
    ITEMS.append(('ships', f'ships/{n}.png', f'ships/{n}.webp', 512, 512, 88))
ITEMS.append(('boss', 'boss/boss_reef_mother.png', 'boss/boss_reef_mother.webp', 640, 640, 86))
for n in ['enemy_rammer', 'enemy_siphon', 'enemy_herald']:
    ITEMS.append(('enemies', f'enemies/{n}.png', f'enemies/{n}.webp', 384, 384, 88))
for n in ['fx_broadside_projectile', 'fx_broadside_hit', 'fx_whirlpool_projectile', 'fx_whirlpool_hit', 'fx_ballista_projectile', 'fx_ballista_hit']:
    ITEMS.append(('fx', f'fx/{n}.png', f'fx/{n}.webp', 900, 195, 82))
for n in ['evo_broadside_sequence', 'evo_whirlpool_sequence', 'evo_ballista_sequence']:
    ITEMS.append(('evo', f'evo/{n}.png', f'evo/{n}.webp', 1280, 462, 82))
for n in ['bg_menu', 'bg_lagoon', 'bg_upgrade', 'bg_result', 'bg_combat']:
    ITEMS.append(('backgrounds', f'backgrounds/{n}.png', f'backgrounds/{n}.webp', 1280, 720, 82))

manifest = {'format': 'webp', 'target_bytes': 4 * 1024 * 1024, 'note': 'P24 runtime pack: downsampled WebP; replaces P20 counterparts where applicable; do not ship docs master PNGs', 'items': [], 'categories': {}}
raw_total = 0
out_total = 0
for cat, src_rel, out_rel, mw, mh, q in ITEMS:
    src_path = os.path.join(SRC, src_rel)
    out_path = os.path.join(OUT, out_rel)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    im = Image.open(src_path).convert('RGBA')
    sw, sh = im.size
    scale = min(mw / sw, mh / sh, 1.0)
    nw, nh = max(1, round(sw * scale)), max(1, round(sh * scale))
    im2 = im.resize((nw, nh), Image.LANCZOS)
    # flatten backgrounds (no alpha needed) to save bytes
    if cat == 'backgrounds':
        im2 = im2.convert('RGB')
        im2.save(out_path, 'WEBP', quality=q, method=6)
    else:
        im2.save(out_path, 'WEBP', quality=q, method=6, alpha_quality=90)
    raw_b = os.path.getsize(src_path)
    out_b = os.path.getsize(out_path)
    raw_total += raw_b
    out_total += out_b
    manifest['items'].append({
        'category': cat, 'source': f'assets/{src_rel}', 'file': out_rel,
        'src_size': [sw, sh], 'size': [nw, nh], 'quality': q,
        'raw_bytes': raw_b, 'bytes': out_b,
    })
    c = manifest['categories'].setdefault(cat, {'count': 0, 'raw_bytes': 0, 'bytes': 0})
    c['count'] += 1
    c['raw_bytes'] += raw_b
    c['bytes'] += out_b

manifest['raw_total_bytes'] = raw_total
manifest['total_bytes'] = out_total
manifest['headroom_bytes'] = manifest['target_bytes'] - out_total
with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

print(f"raw total: {raw_total/1024/1024:.2f} MB")
print(f"webp total: {out_total/1024/1024:.2f} MB (target 4.00 MB, headroom {manifest['headroom_bytes']/1024/1024:.2f} MB)")
for cat, c in manifest['categories'].items():
    print(f"  {cat:12s} n={c['count']} raw={c['raw_bytes']/1024/1024:.2f}MB -> webp={c['bytes']/1024/1024:.2f}MB")
for it in manifest['items']:
    print(f"  {it['file']:48s} {it['size'][0]}x{it['size'][1]}  {it['bytes']/1024:.1f}KB")
