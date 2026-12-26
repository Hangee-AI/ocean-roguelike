"""P20-06 关键插画：6 个异象徽记（512）+ 卡牌 9-slice 边框/背景（384 源，192 输出）。"""
from p20lib import *
import icons_content as ic


# ── 异象徽记：图标纹章放大 + 铜牌外环 ─────────────────────────────────

def _icon_fn(key):
    for k, n, fn in ic.ANOMALIES:
        if k == key:
            return fn
    raise KeyError(key)


def anomaly_emblem(key):
    body = _icon_fn(key)()
    s = ""
    # 外框：墨黑切角牌 + 铜环 + 浪线
    s += path("M74,10 L438,10 L502,74 L502,438 L438,502 L74,502 L10,438 L10,74 Z", INK, BRASS, 11)
    s += path("M88,34 L424,34 L478,88 L478,424 L424,478 L88,478 L34,424 L34,88 Z", None, WAVE, 4.5, 'opacity="0.75"')
    # 四角铆钉
    for x, y in ((64, 64), (448, 64), (64, 448), (448, 448)):
        s += circle(x, y, 11, BRASS, INK, 6)
        s += circle(x, y, 4, CINNABAR, INK, 2.5)
    # 上下左右卡口
    for x, y in ((256, 22), (256, 490), (22, 256), (490, 256)):
        s += poly([(x, y - 10), (x + 12, y), (x, y + 10), (x - 12, y)], CINNABAR, INK, 4)
    # 图标本体（128 → 416）
    s += f'<g transform="translate(48 48) scale(3.25)">{body}</g>'
    return s


ANOMALY_KEYS = ["reverseTide", "thunderstorm", "bloodMoon", "fishRun", "driftFog", "goldTide"]


# ── 卡牌 9-slice（384 源 / margin 96；输出 192 / margin 48）───────────

CARD_BG = ""


def card_bg_art():
    """卡牌底：墨黑面板 + 潮线内框 + 四角铜钉；中心留空给文本。"""
    s = ""
    s += rect(2, 2, 380, 380, 30, INK, INK, 4)
    # 内框细线
    s += rect(14, 14, 356, 356, 22, None, TIDE, 5)
    s += rect(24, 24, 336, 336, 16, None, WAVE, 2.2, 'opacity="0.45"')
    # 四角浪纹刻痕
    for cx, cy, sx, sy in ((48, 48, 1, 1), (336, 48, -1, 1), (48, 336, 1, -1), (336, 336, -1, -1)):
        s += path(f"M{cx},{cy + 26 * sy} Q{cx + 4 * sx},{cy + 10 * sy} {cx + 20 * sx},{cy + 6 * sy}", None, WAVE, 4, 'opacity="0.7"')
        s += circle(cx, cy, 5, BRASS, INK, 3)
    # 四角内侧刻度（全部落在 96 切片区内，9-slice 拉伸不变形）
    for x in (68, 82):
        s += line(x, 12, x, 22, BRASS, 3, 'opacity="0.55"')
        s += line(384 - x, 12, 384 - x, 22, BRASS, 3, 'opacity="0.55"')
        s += line(x, 362, x, 372, BRASS, 3, 'opacity="0.55"')
        s += line(384 - x, 362, 384 - x, 372, BRASS, 3, 'opacity="0.55"')
    # 底边一条潮线
    s += path("M30,356 Q60,348 90,356 T150,356 T210,356 T270,356 T330,356 T354,354", None, WAVE, 3.2, 'opacity="0.55"')
    return s


def _corner_cap(x, y, sx, sy, col=BRASS, gem=CINNABAR, big=False):
    """角饰：L 形铜片 + 铆钉 + 宝石（全部落在 96 切片内）。"""
    s = ""
    L = 64 if big else 52
    w = 16 if big else 13
    # L 形
    d = (f"M{x},{y + (L) * sy} L{x},{y} L{x + L * sx},{y} "
         f"L{x + L * sx},{y + w * sy} L{x + w * sx},{y + w * sy} L{x + w * sx},{y + L * sy} Z")
    s += path(d, col, INK, 5.5)
    s += hatch(d, "hI", 0.28)
    # 转角宝石
    s += poly([(x + (w + 12) * sx, y + (w + 12) * sy), (x + (w + 22) * sx, y + (w + 20) * sy),
               (x + (w + 12) * sx, y + (w + 30) * sy), (x + (w + 2) * sx, y + (w + 20) * sy)],
              gem, INK, 4.5)
    # 铆钉
    s += circle(x + (L - 10) * sx, y + w * 0.5 * sy, 5, BONE, INK, 3)
    s += circle(x + w * 0.5 * sx, y + (L - 10) * sy, 5, BONE, INK, 3)
    return s


def card_frame_art(rarity="common"):
    """9-slice 卡框（透明中心）。rarity: common/rare/epic/legendary"""
    s = ""
    pal = {
        "common": dict(rim=TIDE, edge=WAVE, cap=WAVE, gem=BRASS, big=False, sw=18),
        "rare": dict(rim=WAVE, edge=TIDE, cap=BRASS, gem=WAVE, big=False, sw=18),
        "epic": dict(rim=BRASS, edge=WAVE, cap=BRASS, gem=CINNABAR, big=True, sw=18),
        "legendary": dict(rim=BRASS, edge=CINNABAR, cap=BONE, gem=CINNABAR, big=True, sw=20),
    }[rarity]
    # 外框（圆角 26，留在 48px 切片内）
    s += rect(10, 10, 364, 364, 26, None, INK, pal["sw"] + 8)
    s += rect(10, 10, 364, 364, 26, None, pal["rim"], pal["sw"])
    s += rect(10, 10, 364, 364, 26, None, 'url(#hI)', 0, 'opacity="0.25"')
    # 内细线
    s += rect(25, 25, 334, 334, 18, None, INK, 4)
    s += rect(29, 29, 326, 326, 15, None, pal["edge"], 4.5)
    # 四角
    if rarity == "legendary":
        s += rect(6, 6, 372, 372, 30, None, CINNABAR, 3.5, 'opacity="0.8"')
    s += _corner_cap(34, 34, 1, 1, pal["cap"], pal["gem"], pal["big"])
    s += _corner_cap(350, 34, -1, 1, pal["cap"], pal["gem"], pal["big"])
    s += _corner_cap(34, 350, 1, -1, pal["cap"], pal["gem"], pal["big"])
    s += _corner_cap(350, 350, -1, -1, pal["cap"], pal["gem"], pal["big"])
    # 角边刻度（全部落在 96 切片区内，9-slice 拉伸不变形）
    for off in (68, 82):
        s += line(off, 10, off, 22, pal["edge"], 3.5, 'opacity="0.8"')
        s += line(384 - off, 10, 384 - off, 22, pal["edge"], 3.5, 'opacity="0.8"')
        s += line(off, 362, off, 374, pal["edge"], 3.5, 'opacity="0.8"')
        s += line(384 - off, 362, 384 - off, 374, pal["edge"], 3.5, 'opacity="0.8"')
        s += line(10, off, 22, off, pal["edge"], 3.5, 'opacity="0.8"')
        s += line(10, 384 - off, 22, 384 - off, pal["edge"], 3.5, 'opacity="0.8"')
        s += line(362, off, 374, off, pal["edge"], 3.5, 'opacity="0.8"')
        s += line(362, 384 - off, 374, 384 - off, pal["edge"], 3.5, 'opacity="0.8"')
    return s


RARITIES = ["common", "rare", "epic", "legendary"]
SLICE_SRC = 96
SLICE_OUT = 48
