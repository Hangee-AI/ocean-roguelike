from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
import math

FONT = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
font = TTFont(FONT, fontNumber=2)
gs = font.getGlyphSet(); cmap = font.getBestCmap()

INK = '#06161B'
BONE = '#F0E6D2'
BRASS = '#D9A441'
BRASS_HI = '#F0C36A'
BRASS_DIM = '#8C6A2E'
CINNABAR = '#C94B3A'

def glyph_path_local(ch):
    pen = SVGPathPen(gs)
    gs[cmap[ord(ch)]].draw(pen)
    return pen.getCommands()

PLACE = [
    ('怒', 110, 1000, 0, -2.2),
    ('潮', 1180, 1000, 14, 1.2),
    ('孤', 2250, 1000, -8, -1.2),
    ('帆', 3320, 1000, 10, 1.8),
]

def cut_wave(x0, x1, y, amp=12, thick=13, phase=0.0, segs=24):
    pts=[]
    for i in range(segs+1):
        t=i/segs
        x=x0+(x1-x0)*t
        yy=y+math.sin(t*math.pi*2.2+phase)*amp
        pts.append((x,yy))
    top=[(x, yy-thick/2) for x,yy in pts]
    bot=[(x, yy+thick/2) for x,yy in reversed(pts)]
    return 'M '+' L '.join(f'{x:.1f} {y:.1f}' for x,y in top+bot)+' Z'

def cut_chip(cx, cy, r, rot=0):
    pts=[]
    for i in range(3):
        a=rot+i*2*math.pi/3
        pts.append((cx+math.cos(a)*r, cy+math.sin(a)*r))
    return 'M '+' L '.join(f'{x:.1f} {y:.1f}' for x,y in pts)+' Z'

CUTS = {
    '怒': [
        cut_wave(120, 520, 690, amp=10, thick=14, phase=0.4),
        cut_wave(540, 900, 560, amp=12, thick=13, phase=1.4),
        cut_wave(160, 640, 300, amp=14, thick=15, phase=2.2),
        cut_wave(610, 900, 170, amp=10, thick=13, phase=0.2),
        cut_chip(95, 800, 24, 0.4), cut_chip(925, 220, 20, 1.1),
    ],
    '潮': [
        cut_wave(130, 470, 760, amp=11, thick=14, phase=1.0),
        cut_wave(520, 880, 640, amp=10, thick=13, phase=2.4),
        cut_wave(150, 560, 420, amp=13, thick=14, phase=0.2),
        cut_wave(610, 890, 300, amp=11, thick=13, phase=1.7),
        cut_wave(190, 420, 150, amp=9, thick=12, phase=2.7),
        cut_chip(900, 790, 22, 0.8), cut_chip(110, 230, 20, 0.1),
    ],
    '孤': [
        cut_wave(140, 480, 720, amp=10, thick=14, phase=0.6),
        cut_wave(540, 880, 600, amp=12, thick=13, phase=1.9),
        cut_wave(170, 620, 360, amp=14, thick=15, phase=0.9),
        cut_wave(630, 900, 190, amp=10, thick=13, phase=2.5),
        cut_chip(910, 470, 22, 0.3), cut_chip(120, 340, 19, 1.4),
    ],
    '帆': [
        cut_wave(150, 470, 750, amp=10, thick=14, phase=1.2),
        cut_wave(560, 880, 660, amp=12, thick=13, phase=0.1),
        cut_wave(180, 520, 420, amp=13, thick=15, phase=2.0),
        cut_wave(580, 900, 260, amp=11, thick=13, phase=0.8),
        cut_wave(210, 460, 110, amp=9, thick=12, phase=1.6),
        cut_chip(920, 300, 21, 0.5), cut_chip(110, 620, 19, 1.0),
    ],
}

SEAL_X, SEAL_Y, SEAL_S = 4392, 196, 272
SEAL_D = ('M 4404 208 L 4560 200 L 4660 212 L 4656 360 L 4664 452 L 4510 462 '
          'L 4408 452 L 4414 330 Z')

def build(mode='color'):
    if mode == 'color':
        glyph_fill = BONE
        glyph_stroke = INK
        glyph_stroke_w = 10
        wave_main, wave_hi, wave_dim = BRASS, BRASS_HI, BRASS_DIM
        seal_fill = CINNABAR
        seal_cut = BONE
        seal_mode = 'color'
    elif mode == 'mono':
        glyph_fill = BONE
        glyph_stroke = 'none'
        glyph_stroke_w = 0
        wave_main = wave_hi = wave_dim = BONE
        seal_fill = BONE
        seal_cut = 'black'
        seal_mode = 'mask'
    else:  # mono_ink
        glyph_fill = INK
        glyph_stroke = 'none'
        glyph_stroke_w = 0
        wave_main = wave_hi = wave_dim = INK
        seal_fill = INK
        seal_cut = 'black'
        seal_mode = 'mask'

    W, H = 4800, 1320
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">']
    out.append('<defs>')
    for i,(ch,x,base,dy,ang) in enumerate(PLACE):
        d = glyph_path_local(ch)
        cuts = ''.join(f'<path d="{c}" fill="black"/>' for c in CUTS[ch])
        out.append(f'<mask id="m{i}" maskUnits="userSpaceOnUse" x="-80" y="-180" width="1160" height="1220">')
        out.append(f'<path d="{d}" fill="white"/>{cuts}</mask>')
    if seal_mode == 'mask':
        out.append('<mask id="sealm" maskUnits="userSpaceOnUse" x="4370" y="180" width="320" height="300">')
        out.append(f'<path d="{SEAL_D}" fill="white"/>')
        out.append('<rect x="4434" y="232" width="196" height="196" fill="none" stroke="black" stroke-width="10"/>')
        for j,ch in enumerate('怒潮'):
            d = glyph_path_local(ch)
            out.append(f'<g transform="translate({4448+j*92},287) scale(0.086,-0.086) translate(0,-1000)"><path d="{d}" fill="black"/></g>')
        out.append('</mask>')
    out.append('</defs>')

    # ── wave underline + small sailboat ──
    wave_path = (
        'M 110 1156 '
        'C 250 1124 360 1104 500 1108 '
        'C 640 1112 760 1136 900 1146 '
        'C 1040 1156 1160 1140 1300 1122 '
        'C 1440 1104 1560 1112 1700 1134 '
        'C 1840 1156 1960 1162 2100 1146 '
        'C 2240 1130 2360 1114 2500 1120 '
        'C 2640 1126 2760 1150 2900 1154 '
        'C 3040 1158 3160 1136 3300 1120 '
        'C 3440 1104 3560 1116 3700 1138 '
        'C 3840 1160 3960 1158 4090 1136'
    )
    # curl crests (woodcut wave hooks)
    curls = [
        'M 512 1108 C 556 1068 620 1068 646 1104 C 662 1128 640 1152 614 1146',
        'M 1312 1122 C 1356 1082 1420 1082 1446 1118 C 1462 1142 1440 1166 1414 1160',
        'M 2112 1146 C 2156 1106 2220 1106 2246 1142 C 2262 1166 2240 1190 2214 1184',
        'M 2512 1120 C 2556 1080 2620 1080 2646 1116 C 2662 1140 2640 1164 2614 1158',
        'M 3312 1120 C 3356 1080 3420 1080 3446 1116 C 3462 1140 3440 1164 3414 1158',
    ]
    if mode == 'color':
        out.append(f'<path d="{wave_path}" fill="none" stroke="{BRASS_DIM}" stroke-width="30" stroke-linecap="round" opacity="0.55" transform="translate(0,6)"/>')
        out.append(f'<path d="{wave_path}" fill="none" stroke="{BRASS}" stroke-width="17" stroke-linecap="round"/>')
        out.append(f'<path d="{wave_path}" fill="none" stroke="{BRASS_HI}" stroke-width="6" stroke-linecap="round" opacity="0.9" transform="translate(0,-5)"/>')
        for c in curls:
            out.append(f'<path d="{c}" fill="none" stroke="{BRASS}" stroke-width="13" stroke-linecap="round"/>')
            out.append(f'<path d="{c}" fill="none" stroke="{BRASS_HI}" stroke-width="5" stroke-linecap="round" opacity="0.85" transform="translate(0,-3)"/>')
        # sailboat on the right end of wave
        out.append(f'<g fill="{BRASS}">')
        out.append('<path d="M 4142 1146 L 4276 1146 L 4252 1182 L 4170 1182 Z"/>')
        out.append('<path d="M 4212 1138 L 4212 1016 L 4226 1016 L 4226 1138 Z"/>')
        out.append('<path d="M 4206 1026 L 4206 1132 L 4128 1132 Z"/>')
        out.append('<path d="M 4232 1042 L 4232 1132 L 4292 1132 Z"/>')
        out.append('</g>')
        out.append(f'<path d="M 4142 1146 L 4276 1146" stroke="{BRASS_HI}" stroke-width="5" opacity="0.85"/>')
        for tx in (300, 900, 1500, 2100, 2700, 3300, 3900):
            out.append(f'<path d="M {tx} 1216 L {tx} 1250" stroke="{BRASS}" stroke-width="10" stroke-linecap="round" opacity="0.7"/>')
    else:
        out.append(f'<path d="{wave_path}" fill="none" stroke="{wave_hi}" stroke-width="18" stroke-linecap="round"/>')
        for c in curls:
            out.append(f'<path d="{c}" fill="none" stroke="{wave_hi}" stroke-width="13" stroke-linecap="round"/>')
        out.append(f'<g fill="{wave_hi}">')
        out.append('<path d="M 4142 1146 L 4276 1146 L 4252 1182 L 4170 1182 Z"/>')
        out.append('<path d="M 4212 1138 L 4212 1016 L 4226 1016 L 4226 1138 Z"/>')
        out.append('<path d="M 4206 1026 L 4206 1132 L 4128 1132 Z"/>')
        out.append('<path d="M 4232 1042 L 4232 1132 L 4292 1132 Z"/>')
        out.append('</g>')
        for tx in (300, 900, 1500, 2100, 2700, 3300, 3900):
            out.append(f'<path d="M {tx} 1216 L {tx} 1250" stroke="{wave_hi}" stroke-width="10" stroke-linecap="round"/>')

    # ── glyphs ──
    for i,(ch,x,base,dy,ang) in enumerate(PLACE):
        d = glyph_path_local(ch)
        stroke_attr = f' stroke="{glyph_stroke}" stroke-width="{glyph_stroke_w}" stroke-linejoin="round" paint-order="stroke fill"' if mode=='color' else ''
        out.append(f'<g transform="translate({x},{base+dy}) scale(1,-1) rotate({ang} 500 400)">')
        out.append(f'<path d="{d}" fill="{glyph_fill}"{stroke_attr} mask="url(#m{i})"/>')
        out.append('</g>')

    # ── seal ──
    out.append('<g transform="rotate(-3 4530 330)">')
    if seal_mode == 'color':
        out.append(f'<path d="{SEAL_D}" fill="{seal_fill}"/>')
        out.append(f'<rect x="4434" y="232" width="196" height="196" fill="none" stroke="{BONE}" stroke-width="10" opacity="0.92"/>')
        for j,ch in enumerate('怒潮'):
            d = glyph_path_local(ch)
            out.append(f'<g transform="translate({4448+j*92},287) scale(0.086,-0.086) translate(0,-1000)"><path d="{d}" fill="{seal_cut}"/></g>')
    else:
        out.append(f'<rect x="4370" y="180" width="320" height="300" fill="{seal_fill}" mask="url(#sealm)"/>')
    out.append('</g>')

    out.append('</svg>')
    return '\n'.join(out)

for mode in ('color','mono','mono_ink'):
    svg = build(mode)
    open(f'logo_{mode}.svg','w').write(svg)
    print(mode, len(svg))
