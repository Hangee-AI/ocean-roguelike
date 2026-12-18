"""P20-06 「墨海手记」矢量绘图库。

全部图形仅使用 6 个限色令牌，无外部图片、无字体、无滤镜。
坐标系：图标 viewBox 128x128；插画按各自 viewBox。
统一线宽：主轮廓 5.5，细节 2.6，高光 2.4。
光源统一左上 45°：受光只在上缘/左缘，右缘/下缘用 tide 阴影或斜排线。
"""
from __future__ import annotations

INK = "#06161B"
TIDE = "#123B3B"
WAVE = "#4A9E93"
BRASS = "#D9A441"
BONE = "#F0E6D2"
CINNABAR = "#C94B3A"

TOKENS = {
    "ink": INK,
    "tide": TIDE,
    "wave": WAVE,
    "brass": BRASS,
    "bone": BONE,
    "cinnabar": CINNABAR,
}

SW_MAIN = 5.5
SW_DETAIL = 2.6
SW_LIGHT = 2.4

DEFS = f"""
<defs>
  <pattern id="hI" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="7" stroke="{INK}" stroke-width="2.2"/>
  </pattern>
  <pattern id="hW" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="8" stroke="{TIDE}" stroke-width="2.4"/>
  </pattern>
  <pattern id="hB" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
    <line x1="0" y1="0" x2="0" y2="7" stroke="{TIDE}" stroke-width="2.0"/>
  </pattern>
  <pattern id="xI" width="8" height="8" patternUnits="userSpaceOnUse">
    <path d="M0 8 L8 0 M0 0 L8 8" stroke="{INK}" stroke-width="1.8" fill="none"/>
  </pattern>
  <pattern id="dotsI" width="7" height="7" patternUnits="userSpaceOnUse">
    <circle cx="2" cy="2" r="1.5" fill="{INK}"/>
  </pattern>
  <pattern id="dotsB" width="7" height="7" patternUnits="userSpaceOnUse">
    <circle cx="2" cy="2" r="1.4" fill="{BONE}"/>
  </pattern>
</defs>
"""


def svg(body: str, w: int = 128, h: int = 128, bg: str | None = None) -> str:
    back = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ""
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
        f'width="{w}" height="{h}" shape-rendering="geometricPrecision">'
        f"{DEFS}{back}{body}</svg>"
    )


def _attrs(fill=None, stroke=INK, sw=SW_MAIN, extra=""):
    a = []
    if fill is not None:
        a.append(f'fill="{fill}"')
    else:
        a.append('fill="none"')
    if stroke is not None:
        a.append(f'stroke="{stroke}"')
        a.append(f'stroke-width="{sw}"')
        a.append('stroke-linejoin="round"')
        a.append('stroke-linecap="round"')
    if extra:
        a.append(extra)
    return " ".join(a)


def path(d: str, fill=None, stroke=INK, sw=SW_MAIN, extra="") -> str:
    return f'<path d="{d}" {_attrs(fill, stroke, sw, extra)}/>'


def poly(pts, fill=None, stroke=INK, sw=SW_MAIN, extra="") -> str:
    if isinstance(pts[0], (list, tuple)):
        p = " ".join(f"{x},{y}" for x, y in pts)
    else:
        p = pts
    return f'<polygon points="{p}" {_attrs(fill, stroke, sw, extra)}/>'


def pline(pts, stroke=INK, sw=SW_DETAIL, extra="") -> str:
    if isinstance(pts[0], (list, tuple)):
        p = " ".join(f"{x},{y}" for x, y in pts)
    else:
        p = pts
    return f'<polyline points="{p}" {_attrs(None, stroke, sw, extra)}/>'


def line(x1, y1, x2, y2, stroke=INK, sw=SW_DETAIL, extra="") -> str:
    return (f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{stroke}" '
            f'stroke-width="{sw}" stroke-linecap="round" {extra}/>')


def rect(x, y, w, h, rx=0, fill=None, stroke=INK, sw=SW_MAIN, extra="") -> str:
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" '
            f'{_attrs(fill, stroke, sw, extra)}/>')


def circle(cx, cy, r, fill=None, stroke=INK, sw=SW_MAIN, extra="") -> str:
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" {_attrs(fill, stroke, sw, extra)}/>'


def ellipse(cx, cy, rx, ry, fill=None, stroke=INK, sw=SW_MAIN, extra="", rot=0) -> str:
    tr = f' transform="rotate({rot} {cx} {cy})"' if rot else ""
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" {_attrs(fill, stroke, sw, extra)}{tr}/>'


def g(content: str, extra="") -> str:
    return f"<g {extra}>{content}</g>" if extra else f"<g>{content}</g>"


def hatch(d: str, kind="hI", opacity: float = 0.55, stroke=None, sw=2.2) -> str:
    """在闭合路径内叠排线。kind: hI/hW/hB/xI/dotsI/dotsB"""
    fill = f"url(#{kind})"
    return f'<path d="{d}" fill="{fill}" opacity="{opacity}"/>'


def glint(d: str, color=BONE, sw=SW_LIGHT, opacity=0.9) -> str:
    return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{sw}" stroke-linecap="round" opacity="{opacity}"/>'


def wave_band(y=112, x0=10, x1=118, amp=5, n=4, color=WAVE, sw=4.0, phase=0) -> str:
    """底部波浪带：n 个波峰。"""
    seg = (x1 - x0) / n
    d = f"M{x0},{y}"
    for i in range(n):
        a = x0 + i * seg
        b = a + seg
        m1 = a + seg * 0.25
        m2 = a + seg * 0.75
        s = 1 if (i + phase) % 2 == 0 else -1
        d += f" Q{m1},{y - amp * s} {a + seg / 2},{y} Q{m2},{y + amp * s} {b},{y}"
    return path(d, None, color, sw)


def spark(cx, cy, r1=10, r2=3.2, n=4, fill=BRASS, stroke=INK, sw=SW_DETAIL, rot=0):
    """木刻星芒 / 爆点。"""
    import math
    pts = []
    for i in range(n * 2):
        a = math.radians(rot + i * 180 / n)
        r = r1 if i % 2 == 0 else r2
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return poly(pts, fill, stroke, sw)


def star5(cx, cy, r1=18, r2=7.5, fill=BRASS, stroke=INK, sw=SW_MAIN, rot=-90):
    import math
    pts = []
    for i in range(10):
        a = math.radians(rot + i * 36)
        r = r1 if i % 2 == 0 else r2
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return poly(pts, fill, stroke, sw)


def bolt(d: str, fill=BRASS, sw=SW_MAIN) -> str:
    return path(d, fill, INK, sw)


def arrow(d: str, fill=BONE, sw=SW_DETAIL) -> str:
    return path(d, fill, INK, sw)


def eyes(cx, cy, dx=13, r=6.5, fill=BONE, pupil=CINNABAR, sw=3.0):
    s = ""
    for sx in (-dx, dx):
        s += ellipse(cx + sx, cy, r * 1.25, r * 0.72, INK, INK, sw)
        s += circle(cx + sx + (2 if sx < 0 else -1), cy, r * 0.42, pupil, None, 0)
    return s


def outline_texture(d: str, fill: str, hatch_kind="hI", hatch_op=0.45) -> str:
    """常用组合：实色块 + 暗部斜排线 + 粗墨轮廓。"""
    return path(d, fill, INK, SW_MAIN) + hatch(d, hatch_kind, hatch_op)


def plate(cut=14, fill=TIDE, inset=7, sw=4.0) -> str:
    """统一木刻铜版底托（切角方牌）——只用于需要徽章感的类别。"""
    a = inset + cut
    b = 128 - inset
    d = (f"M{a},{inset} L{b - cut + inset},{inset} L{b},{a} L{b},{b - cut + inset} "
         f"L{b - cut + inset},{b} L{a},{b} L{inset},{b - cut + inset} L{inset},{a} Z")
    return path(d, fill, INK, sw)


# ── 大幅插画用（512 画布）：放大排线纹理与线宽刻度 ─────────────────────

DEFS_L = f"""
<defs>
  <pattern id="hI" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="20" stroke="{INK}" stroke-width="6"/>
  </pattern>
  <pattern id="hW" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="22" stroke="{TIDE}" stroke-width="7"/>
  </pattern>
  <pattern id="hB" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
    <line x1="0" y1="0" x2="0" y2="18" stroke="{TIDE}" stroke-width="5"/>
  </pattern>
  <pattern id="dotsI" width="18" height="18" patternUnits="userSpaceOnUse">
    <circle cx="6" cy="6" r="4" fill="{INK}"/>
  </pattern>
  <pattern id="dotsB" width="18" height="18" patternUnits="userSpaceOnUse">
    <circle cx="6" cy="6" r="3.6" fill="{BONE}"/>
  </pattern>
</defs>
"""

SW_L = 13.0
SW_M = 6.5
SW_S = 5.0


def svg_art(body: str, w: int = 512, h: int = 512, bg: str | None = None) -> str:
    back = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ""
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
        f'width="{w}" height="{h}" shape-rendering="geometricPrecision">'
        f"{DEFS_L}{back}{body}</svg>"
    )


def pth(d, fill=None, stroke=INK, sw=SW_L, extra=""):
    return path(d, fill, stroke, sw, extra)


def pln(pts, stroke=INK, sw=SW_M, extra=""):
    return pline(pts, stroke, sw, extra)


def ln(x1, y1, x2, y2, stroke=INK, sw=SW_M, extra=""):
    return line(x1, y1, x2, y2, stroke, sw, extra)


def crc(cx, cy, r, fill=None, stroke=INK, sw=SW_L, extra=""):
    return circle(cx, cy, r, fill, stroke, sw, extra)


def ell(cx, cy, rx, ry, fill=None, stroke=INK, sw=SW_L, extra="", rot=0):
    return ellipse(cx, cy, rx, ry, fill, stroke, sw, extra, rot)


def pgn(pts, fill=None, stroke=INK, sw=SW_L, extra=""):
    return poly(pts, fill, stroke, sw, extra)


def rectL(x, y, w, h, rx=0, fill=None, stroke=INK, sw=SW_L, extra=""):
    return rect(x, y, w, h, rx, fill, stroke, sw, extra)


def hatchL(d, kind="hI", opacity=0.45):
    return f'<path d="{d}" fill="url(#{kind})" opacity="{opacity}"/>'
