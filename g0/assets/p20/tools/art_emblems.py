"""P20-06 关键插画：5 张海图徽章 + 5 个 Boss 肖像（512×512 木刻线描）。"""
from p20lib import *


def _medal_frame(inner):
    """海图徽章统一外框：八角铜牌 + 环形铆钉 + 中心场景圆。"""
    s = ""
    # 外框八角牌
    oct_pts = []
    import math
    for i in range(8):
        a = math.radians(i * 45 + 22.5)
        oct_pts.append((256 + 238 * math.cos(a), 256 + 238 * math.sin(a)))
    s += poly(oct_pts, TIDE, INK, 16)
    s += circle(256, 256, 232, INK, BRASS, 10)
    # 铆钉
    for i in range(12):
        a = math.radians(i * 30)
        s += circle(round(256 + 232 * math.cos(a), 1), round(256 + 232 * math.sin(a), 1), 7, BRASS, INK, 4)
    # 内圈
    s += circle(256, 256, 208, INK, WAVE, 8)
    # 顶部罗盘星
    s += star5(256, 34, 26, 10, BRASS, INK, 7)
    # 场景
    s += f'<defs><clipPath id="mapclip"><circle cx="256" cy="256" r="202"/></clipPath></defs>'
    s += f'<g clip-path="url(#mapclip)">{inner}</g>'
    # 圆内暗角
    s += circle(256, 256, 202, None, INK, 16)
    return s


def _sea_lines(y0=320, amp=18, n=3):
    s = ""
    for i in range(n):
        y = y0 + i * 44
        d = f"M20,{y}"
        for k in range(6):
            x = 20 + k * 80
            d += f" Q{x + 20},{y - amp} {x + 40},{y} Q{x + 60},{y + amp} {x + 80},{y}"
        s += path(d, None, WAVE if i % 2 == 0 else TIDE, 11 if i == 0 else 9)
    return s


def map_lagoon_art():
    s = ""
    # 夜空低光
    s += path("M40,140 Q160,64 292,92 Q402,116 474,190", None, TIDE, 18, 'opacity="0.8"')
    s += _sea_lines(268, 16, 4)
    # 环礁（留缺口）
    ring = "M126,286 C104,206 162,120 256,108 C350,96 410,168 402,254 C396,330 330,392 258,396 C196,398 144,360 132,320"
    s += path(ring, None, INK, 42)
    s += path(ring, None, WAVE, 26)
    s += path(ring, None, BONE, 6, 'opacity="0.55"')
    # 珊瑚枝
    for x, y, sc in ((140, 232, 1.0), (196, 150, 0.9), (320, 132, 1.0), (376, 218, 0.9), (198, 366, 0.85), (330, 370, 0.9)):
        s += g(_coral_branch(), f'transform="translate({x} {y}) scale({sc})"')
    # 礁湖中心浅水
    s += path("M180,300 Q254,246 334,300 Q294,352 236,348 Q198,342 180,300 Z", TIDE, INK, 10)
    s += path("M196,300 Q254,262 318,300", None, WAVE, 7, 'opacity="0.8"')
    # 缺口小舟
    s += g(_tiny_ship(1.0), 'transform="translate(148 298) scale(0.9)"')
    # 缺口洋流
    s += path("M96,330 Q126,306 162,318", None, BONE, 8, 'stroke-dasharray="14 12"')
    s += poly([(162, 306), (190, 322), (158, 338)], CINNABAR, INK, 8)
    # 飞鸟
    s += path("M276,74 Q294,58 312,74 Q330,58 348,74", None, BONE, 7)
    return s


def _coral_branch():
    s = ""
    for d in ("M0,36 L0,-8", "M0,12 L-22,-10", "M0,6 L22,-16", "M0,-2 L-12,-26", "M0,-2 L14,-28"):
        s += path(d, None, INK, 18)
    for d in ("M0,36 L0,-8", "M0,12 L-22,-10", "M0,6 L22,-16", "M0,-2 L-12,-26", "M0,-2 L14,-28"):
        s += path(d, None, BRASS, 9)
    for x, y in ((-22, -10), (22, -16), (-12, -26), (14, -28), (0, -8)):
        s += circle(x, y, 8, CINNABAR, INK, 5)
    return s


def _tiny_ship(scale=1.0):
    s = ""
    s += path("M0,30 L86,22 L104,36 L88,56 Q42,64 8,50 Z", TIDE, INK, 8)
    s += line(42, 26, 42, -10, BRASS, 7)
    s += path("M42,-8 L72,12 L46,26 Z", BONE, INK, 6)
    s += line(64, 24, 88, 6, BRASS, 5)
    return s


def map_strait_art():
    s = ""
    s += path("M44,132 Q152,70 256,94 Q356,116 462,170", None, TIDE, 18, 'opacity="0.8"')
    # 两侧冰崖
    left = "M24,470 L42,210 L56,92 L86,112 L104,96 L132,128 L158,162 L176,210 L162,270 L150,330 L168,398 L184,470 Z"
    right = "M488,470 L470,216 L460,78 L432,104 L412,88 L382,118 L356,156 L336,208 L350,272 L366,330 L346,404 L328,470 Z"
    s += path(left, BONE, INK, 16)
    s += path(right, BONE, INK, 16)
    s += hatch(left, "hB", 0.35)
    s += hatch(right, "hB", 0.35)
    # 冰壁裂纹
    for d in ("M72,140 L104,214 L88,286 L118,360", "M418,128 L392,204 L416,286 L388,356",
              "M56,108 L52,196", "M452,94 L462,184"):
        s += path(d, None, WAVE, 7)
    s += path("M56,86 L142,120", None, BRASS, 8, 'opacity="0.7"')
    s += path("M456,74 L374,112", None, BRASS, 8, 'opacity="0.7"')
    # 峡道海水
    s += path("M174,468 Q210,300 206,214 Q256,180 306,214 Q302,300 338,468 Z", TIDE, INK, 12)
    s += _sea_lines(300, 14, 4)
    # 浮冰
    for pts in (((204, 292), (246, 268), (274, 296), (238, 318)),
                ((248, 356), (288, 336), (318, 362), (282, 382)),
                ((196, 398), (228, 380), (252, 404), (220, 420))):
        s += poly(pts, BONE, INK, 9)
        s += path(f"M{pts[0][0]},{pts[0][1]} L{pts[1][0]},{pts[1][1]}", None, WAVE, 5)
    # 冰下灯光
    s += circle(256, 250, 26, BRASS, INK, 9)
    s += star5(256, 250, 16, 7, BONE, INK, 5)
    s += path("M232,250 Q256,222 280,250", None, BONE, 6, 'opacity="0.8"')
    # 小舟
    s += g(_tiny_ship(1.0), 'transform="translate(208 214) scale(0.72)"')
    return s


def map_isles_art():
    s = ""
    s += path("M40,150 Q150,72 280,96 Q388,118 474,180", None, TIDE, 18, 'opacity="0.8"')
    s += _sea_lines(330, 16, 4)
    # 月亮
    s += path("M386,74 A44,44 0 1 0 430,158 A34,34 0 1 1 386,74 Z", BONE, INK, 10)
    # 高脚屋群
    houses = [(72, 214, 128), (212, 176, 152), (364, 226, 120)]
    for x, y, w in houses:
        s += rectL(x, y, w, 78, 8, TIDE, INK, 12)
        roof = f"M{x - 16},{y} L{x + w / 2},{y - 72} L{x + w + 16},{y} Z"
        s += path(roof, CINNABAR, INK, 12)
        s += hatch(roof, "hI", 0.3)
        # 高脚
        for px in (x + 16, x + w - 22):
            s += line(px, y + 78, px, y + 178, INK, 15)
            s += line(px, y + 78, px, y + 178, BRASS, 7)
        # 窗与灯
        s += rect(x + w * 0.22, y + 22, 26, 24, 4, BRASS, INK, 7)
        s += rect(x + w * 0.58, y + 22, 26, 24, 4, BRASS, INK, 7)
        s += path(f"M{x + 8},{y + 78} L{x + w - 8},{y + 78}", None, BONE, 6, 'opacity="0.7"')
    # 火焰
    for cx, cy, sc in ((316, 214, 1.1), (182, 206, 0.9), (430, 238, 0.8)):
        s += g(_flame_big(), f'transform="translate({cx} {cy}) scale({sc})"')
    # 渔网杆
    for px in (132, 348):
        s += line(px, 330, px, 210, INK, 9)
        s += line(px, 330, px, 210, BRASS, 4.5)
        s += path(f"M{px},220 Q{px + 32},234 {px + 62},222 L{px + 54},292 L{px + 8},296 Z", None, BONE, 5)
        for i in range(1, 4):
            s += line(px + i * 15, 222, px + i * 13, 294, BONE, 3.5)
        s += line(px, 252, px + 58, 250, BONE, 3.5)
    # 火光倒影
    s += path("M264,378 Q294,352 328,378", None, CINNABAR, 9, 'opacity="0.75"')
    s += path("M286,410 Q312,388 342,410", None, BRASS, 8, 'opacity="0.7"')
    return s


def _flame_big():
    s = ""
    d = "M0,-70 C18,-36 44,-18 36,18 C28,52 -26,56 -40,20 C-50,-8 -22,-26 0,-70 Z"
    s += path(d, CINNABAR, INK, 12)
    s += path("M0,-32 C10,-8 22,6 16,24 C10,44 -14,44 -18,20 C-22,2 -6,-8 0,-32 Z", BRASS, None, 0)
    return s


def map_abyss_art():
    s = ""
    s += path("M40,140 Q150,68 286,94 Q400,118 474,178", None, TIDE, 18, 'opacity="0.8"')
    s += _sea_lines(280, 18, 5)
    # 浑水雾带
    for y in (196, 232, 268):
        s += path(f"M36,{y} Q130,{y - 18} 224,{y} T420,{y} T486,{y - 6}", None, WAVE, 10, 'opacity="0.45"')
    # 倾斜沉船：深色船壳 + 裸露肋骨
    wreck = "M90,336 L174,238 L318,196 L410,232 L428,318 L336,410 L152,414 Z"
    s += path(wreck, TIDE, INK, 16)
    s += hatch(wreck, "hW", 0.7)
    # 船壳板缝（骨白）
    for i in range(3):
        s += path(f"M{116 + i * 8},{352 - i * 26} L{392 + i * 4},{286 - i * 26}", None, BONE, 7, 'opacity="0.85"')
    s += path("M90,336 L152,414", None, BRASS, 10)
    s += path("M410,232 L428,318", None, BRASS, 9)
    # 裸露肋骨
    for x in (196, 244, 292, 340):
        s += path(f"M{x},222 L{x - 8},388", None, BONE, 9)
        s += path(f"M{x},222 L{x - 8},388", None, INK, 3, 'opacity="0.5"')
    # 断桅与破帆
    s += line(210, 240, 150, 88, INK, 15)
    s += line(210, 240, 150, 88, BRASS, 7)
    s += path("M150,102 L238,130 L200,214 L166,184 Z", BONE, INK, 10)
    s += path("M168,112 L182,150 M194,124 L210,172", None, WAVE, 6)
    s += line(348, 214, 388, 112, INK, 12)
    s += line(348, 214, 388, 112, BRASS, 6)
    s += path("M388,122 L350,142 L376,190 Z", CINNABAR, INK, 8)
    # 破洞与幽光
    s += path("M252,302 Q300,278 350,306 Q346,350 300,360 Q258,356 252,302 Z", INK, INK, 8)
    s += circle(300, 318, 16, CINNABAR, INK, 7)
    s += circle(300, 318, 6, BONE, INK, 3)
    # 铁链
    s += path("M74,250 Q150,200 232,238", None, BONE, 10, 'stroke-dasharray="16 12"')
    s += path("M330,376 Q396,360 452,306", None, BONE, 9, 'stroke-dasharray="14 11"')
    # 气泡
    for x, y, r in ((120, 190, 8), (156, 150, 5), (398, 182, 7), (436, 244, 5)):
        s += circle(x, y, r, None, WAVE, 5)
    # 断板漂浮
    s += path("M70,398 L126,378 L140,404 L82,424 Z", TIDE, INK, 8)
    s += path("M388,416 L438,400 L452,424 L402,440 Z", TIDE, INK, 8)
    return s


def map_vortex_art():
    s = ""
    s += path("M40,140 Q150,68 280,92 Q394,116 474,178", None, TIDE, 18, 'opacity="0.8"')
    # 同心断崖（俯视）
    for r, col, sw in ((176, WAVE, 16), (132, TIDE, 22), (132, WAVE, 12), (88, BRASS, 14)):
        s += circle(256, 268, r, None, col, sw)
    for r in (176, 132, 88):
        s += circle(256, 268, r, None, INK, 5, 'stroke-dasharray="26 18"')
    # 中心涡眼
    s += circle(256, 268, 54, TIDE, INK, 12)
    s += path("M256,228 C286,228 306,248 302,274 C298,302 264,314 238,300 C216,288 216,258 238,250 C252,244 270,252 270,268", None, BONE, 10)
    s += circle(256, 268, 18, CINNABAR, INK, 8)
    # 向心吸力线
    for i in range(12):
        import math
        a = math.radians(i * 30 + 12)
        x1 = 256 + 196 * math.cos(a)
        y1 = 268 + 196 * math.sin(a)
        x2 = 256 + 152 * math.cos(a)
        y2 = 268 + 152 * math.sin(a)
        s += line(round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1), BONE, 5, 'stroke-dasharray="12 10" opacity="0.7"')
    # 落石
    for x, y, sc in ((118, 154, 1.0), (390, 132, 0.9), (94, 384, 0.85), (414, 398, 1.0), (222, 88, 0.7)):
        s += g(_rock(), f'transform="translate({x} {y}) scale({sc})"')
    # 被吸住的小船
    s += g(_tiny_ship(1.0), 'transform="translate(332 196) rotate(18) scale(0.78)"')
    return s


def _rock():
    s = ""
    d = "M-24,8 L-12,-24 L14,-28 L30,-4 L18,22 L-10,26 Z"
    s += path(d, BONE, INK, 10)
    s += hatch(d, "hB", 0.3)
    s += path("M-12,-24 L2,-6 L18,22", None, INK, 5)
    return s


MAP_ART = [
    ("lagoon", "珊瑚礁湖", map_lagoon_art),
    ("strait", "冰裂海峡", map_strait_art),
    ("isles", "渔村浅滩", map_isles_art),
    ("abyss", "沉船墓场", map_abyss_art),
    ("vortex", "深渊裂谷", map_vortex_art),
]


# ── Boss 肖像 / 关键帧 512 ────────────────────────────────────────────


def _boss_sea(y=440):
    s = ""
    s += path(f"M-10,{y} Q60,{y - 26} 130,{y} T270,{y} T410,{y} T530,{y - 4}", None, WAVE, 14)
    s += path(f"M-10,{y + 26} Q70,{y + 2} 150,{y + 26} T310,{y + 26} T470,{y + 22}", None, TIDE, 16)
    s += path(f"M60,{y + 4} Q100,{y - 12} 140,{y + 4}", None, BONE, 6, 'opacity="0.75"')
    return s


def boss_reef_art():
    s = ""
    # 珊瑚冠：鹿角状大枝（两级分叉）
    branches = [
        ("M256,320 L256,146", 44, 26),
        ("M256,236 L168,152", 32, 20), ("M168,152 L132,88", 24, 15), ("M168,152 L116,176", 22, 14),
        ("M256,236 L344,152", 32, 20), ("M344,152 L380,88", 24, 15), ("M344,152 L396,176", 22, 14),
        ("M256,200 L210,100", 26, 16), ("M210,100 L190,52", 20, 12),
        ("M256,200 L302,100", 26, 16), ("M302,100 L322,52", 20, 12),
    ]
    for d, w, cw in branches:
        s += path(d, None, INK, w + 14)
    for d, w, cw in branches:
        s += path(d, None, BRASS, w)
        s += path(d, None, BONE, 4, 'opacity="0.35" transform="translate(-4 -4)"')
    # 枝端珊瑚眼（仅 5 处，留呼吸）
    for x, y, r in ((132, 88, 20), (380, 88, 20), (190, 52, 17), (322, 52, 17), (116, 176, 15), (396, 176, 15)):
        s += circle(x, y, r, CINNABAR, INK, 8)
        s += circle(x, y, r * 0.42, INK, None, 0)
        s += circle(x - r * 0.24, y - r * 0.24, 3.5, BONE, None, 0)
    # 藤壶
    for x, y, r in ((160, 214, 10), (352, 214, 10), (206, 286, 8), (310, 294, 9)):
        s += circle(x, y, r, BONE, INK, 5)
        s += circle(x, y, r * 0.35, INK, None, 0)
    # 礁壳主体
    shell = "M128,306 C128,212 182,158 256,158 C330,158 384,212 384,306 C384,382 328,438 256,438 C184,438 128,382 128,306 Z"
    s += path(shell, TIDE, INK, 16)
    s += hatch(shell, "hI", 0.5)
    # 放射礁脊
    for a in range(0, 360, 40):
        import math
        aa = math.radians(a)
        x1 = 256 + 80 * math.cos(aa)
        y1 = 300 + 86 * math.sin(aa)
        x2 = 256 + 122 * math.cos(aa)
        y2 = 300 + 132 * math.sin(aa)
        s += line(round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1), WAVE, 8)
    # 巨眼核心
    s += ellipse(256, 276, 80, 52, BONE, INK, 12)
    s += ellipse(256, 276, 58, 34, WAVE, INK, 7)
    s += ellipse(256, 276, 22, 31, INK, INK, 6)
    s += circle(242, 258, 10, BONE, None, 0)
    s += hatch("M176,276 Q256,224 336,276 Q256,328 176,276 Z", "hB", 0.2)
    # 裂口与齿
    maw = "M170,362 Q256,318 342,362 Q322,422 256,430 Q190,422 170,362 Z"
    s += path(maw, INK, INK, 10)
    for i in range(7):
        x = 186 + i * 23
        yy = 362 + abs(3 - i) * 3
        s += poly([(x, yy + 4), (x + 9, yy + 27), (x + 18, yy + 4)], BONE, INK, 5)
    # 水花
    s += _boss_sea(456)
    for x, y, r in ((96, 408, 7), (416, 392, 7), (166, 444, 5)):
        s += circle(x, y, r, BONE, INK, 4)
    return s


def boss_ice_art():
    s = ""
    # 冰冠
    for x in (144, 204, 256, 308, 368):
        h = 96 if x == 256 else (72 if x in (204, 308) else 52)
        s += poly([(x - 26, 178), (x, 178 - h), (x + 26, 178)], BONE, INK, 13)
        s += line(x, 178 - h + 12, x, 168, WAVE, 6)
    # 鲸身
    whale = "M72,386 C64,230 150,122 266,122 C382,122 452,228 444,386 C396,434 128,434 72,386 Z"
    s += path(whale, TIDE, INK, 16)
    s += hatch(whale, "hW", 0.6)
    # 头部肿块 / 旧伤
    s += path("M110,254 Q150,160 246,148", None, WAVE, 14)
    s += path("M128,206 L174,190 M140,232 L186,222", None, CINNABAR, 9)
    # 下颌与腹褶
    s += path("M92,350 Q256,268 420,350 Q392,424 256,436 Q120,424 92,350 Z", BONE, INK, 13)
    for i in range(5):
        s += path(f"M{134 + i * 22},{352 - i * 2} Q{156 + i * 22},388 {142 + i * 22},416", None, TIDE, 7)
    # 眼与眉
    s += path("M160,246 Q214,222 266,246", None, INK, 16)
    s += ellipse(214, 272, 30, 21, BONE, INK, 10)
    s += circle(220, 274, 11, CINNABAR, INK, 5)
    s += circle(216, 268, 5, BONE, None, 0)
    # 喷气孔水柱
    s += path("M296,146 C296,94 268,76 258,44", None, BONE, 13)
    s += path("M296,146 C310,96 340,80 352,50", None, BONE, 12)
    s += path("M296,146 C302,112 322,104 332,84", None, WAVE, 10)
    for x, y, r in ((236, 36, 7), (374, 40, 8), (330, 28, 6)):
        s += circle(x, y, r, BONE, INK, 5)
    # 碎冰
    s += poly([(28, 424), (74, 376), (110, 430), (66, 452)], BONE, INK, 11)
    s += poly([(394, 426), (438, 378), (482, 432), (436, 456)], BONE, INK, 11)
    s += hatch("M28,424 L74,376 L110,430 L66,452 Z", "hB", 0.35)
    s += _boss_sea(452)
    return s


def boss_village_art():
    s = ""
    # 燃烧背景屋顶
    s += path("M34,420 L106,336 L170,420 Z", TIDE, INK, 12)
    s += path("M42,420 L104,352 L162,420 Z", CINNABAR, INK, 6, 'opacity="0.8"')
    for x in (72, 132):
        s += line(x, 420, x, 462, INK, 12)
    # 火焰长发
    hair = ("M256,68 C332,68 386,118 386,190 C386,246 366,286 346,318 "
            "C336,276 318,254 300,246 C316,292 310,344 288,380 "
            "C272,340 258,316 244,304 C240,352 224,390 198,414 "
            "C200,370 188,332 170,312 C166,350 152,380 128,398 "
            "C140,340 120,294 112,242 C104,180 148,68 256,68 Z")
    s += path(hair, CINNABAR, INK, 16)
    s += hatch(hair, "hI", 0.32)
    # 脸部
    face = "M186,176 C186,114 222,88 256,88 C290,88 326,114 326,176 C326,242 296,286 256,286 C216,286 186,242 186,176 Z"
    s += path(face, BONE, INK, 13)
    s += path("M204,164 C210,122 236,104 256,104 C276,104 302,122 308,164 C282,148 230,148 204,164 Z", TIDE, INK, 8)
    # 空眼
    s += ellipse(224, 186, 18, 23, INK, INK, 6)
    s += ellipse(288, 186, 18, 23, INK, INK, 6)
    s += circle(224, 192, 6, CINNABAR, None, 0)
    s += circle(288, 192, 6, CINNABAR, None, 0)
    # 泪痕与口
    s += path("M216,214 L208,254 M296,214 L304,254", None, TIDE, 7)
    s += path("M232,246 Q256,224 280,246 Q268,276 256,280 Q244,276 232,246 Z", INK, INK, 6)
    for x in (242, 256, 270):
        s += line(x, 240, x, 268, BONE, 4)
    # 头顶火冠
    s += g(_flame_big(), 'transform="translate(256 76) scale(1.15)"')
    s += g(_flame_big(), 'transform="translate(178 112) scale(0.66)"')
    s += g(_flame_big(), 'transform="translate(336 116) scale(0.72)"')
    # 火星
    for x, y in ((102, 96), (404, 112), (68, 230), (446, 244), (190, 44), (322, 42)):
        s += spark_l(x, y, 12, 4, 4, BRASS, 6)
    s += _boss_sea(448)
    return s


def spark_l(cx, cy, r1, r2, n, fill, sw=6):
    import math
    pts = []
    for i in range(n * 2):
        a = math.radians(i * 180 / n)
        r = r1 if i % 2 == 0 else r2
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return poly(pts, fill, INK, sw)


def boss_graveyard_art():
    s = ""
    # 破帆双翼
    wing_l = "M120,300 L56,120 L148,168 L176,268 Z"
    wing_r = "M392,300 L456,112 L366,164 L340,270 Z"
    s += path(wing_l, TIDE, INK, 14)
    s += path(wing_r, TIDE, INK, 14)
    s += hatch(wing_l, "hW", 0.6)
    s += hatch(wing_r, "hW", 0.6)
    # 桅杆角
    s += line(176, 220, 138, 62, INK, 16)
    s += line(176, 220, 138, 62, BRASS, 7)
    s += line(336, 220, 378, 58, INK, 16)
    s += line(336, 220, 378, 58, BRASS, 7)
    s += path("M134,60 L176,78 L142,96 Z", CINNABAR, INK, 8)
    s += path("M382,56 L340,76 L374,94 Z", CINNABAR, INK, 8)
    # 缝合船体头
    hull = "M104,368 L140,236 L214,196 L326,196 L400,238 L430,368 L374,432 L156,432 Z"
    s += path(hull, TIDE, INK, 16)
    s += hatch(hull, "hI", 0.45)
    # 船板缝 + 铆钉
    for y in (264, 318, 372):
        s += path(f"M120,{y} Q256,{y + 22} 412,{y}", None, INK, 8, 'opacity="0.7"')
    # 铁链交叉缝合
    s += path("M128,228 Q256,318 390,230", None, BONE, 13, 'stroke-dasharray="20 15"')
    s += path("M140,398 Q256,320 382,398", None, BONE, 12, 'stroke-dasharray="18 14"')
    # 舷窗眼
    for x, y, r in ((196, 274, 28), (316, 274, 28), (256, 342, 34)):
        s += circle(x, y, r, BRASS, INK, 11)
        s += circle(x, y, r * 0.56, TIDE, INK, 6)
        s += circle(x, y, r * 0.24, CINNABAR, INK, 4)
        s += circle(x - r * 0.3, y - r * 0.3, 4, BONE, None, 0)
    # 齿状船首
    for i in range(5):
        x = 184 + i * 34
        s += poly([(x, 404), (x + 14, 438), (x + 28, 404)], BONE, INK, 6)
    # 修补补丁
    s += path("M148,352 L196,344 L204,388 L156,396 Z", WAVE, INK, 8)
    s += path("M320,356 L372,362 L364,406 L312,398 Z", BRASS, INK, 8)
    # 触须
    for x0, sgn in ((150, -1), (368, 1)):
        d = f"M{x0},414 C{x0 + 50 * sgn},448 {x0 + 80 * sgn},432 {x0 + 96 * sgn},474"
        s += path(d, None, INK, 22)
        s += path(d, None, WAVE, 11)
    s += _boss_sea(452)
    return s


def boss_trench_art():
    s = ""
    # 外圈沟缘
    s += circle(256, 268, 208, TIDE, INK, 18)
    s += circle(256, 268, 208, None, WAVE, 12, 'stroke-dasharray="60 30"')
    s += circle(256, 268, 164, INK, WAVE, 10)
    s += circle(256, 268, 124, TIDE, INK, 14)
    # 环形牙齿（两圈）
    for ring_r, n, size in ((148, 14, 34), (96, 10, 28)):
        import math
        for i in range(n):
            a = math.radians(i * 360 / n + 10)
            x1 = 256 + ring_r * math.cos(a)
            y1 = 268 + ring_r * math.sin(a)
            x2 = 256 + (ring_r - size) * math.cos(a)
            y2 = 268 + (ring_r - size) * math.sin(a)
            s += line(round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1), INK, 18)
            s += line(round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1), BONE, 8)
    # 咽喉中心眼
    s += circle(256, 268, 60, BONE, INK, 14)
    s += circle(256, 268, 42, CINNABAR, INK, 9)
    s += ellipse(256, 268, 16, 34, INK, INK, 6)
    s += circle(246, 250, 10, BONE, None, 0)
    # 吸力螺旋线
    for i in range(3):
        r = 78 + i * 26
        s += path(f"M{256 - r},268 A{r},{r} 0 0 1 {256 + r},268", None, BONE, 6, 'opacity="0.55" stroke-dasharray="16 14"')
    # 落石
    for x, y, sc in ((86, 132, 1.1), (420, 112, 1.0), (66, 384, 0.9), (432, 404, 1.1), (256, 46, 0.8)):
        s += g(_rock(), f'transform="translate({x} {y}) scale({sc})"')
    # 沟缘小舟
    s += g(_tiny_ship(1.0), 'transform="translate(378 402) rotate(14) scale(0.66)"')
    s += _boss_sea(464)
    return s


BOSS_ART = [
    ("reef", "珊瑚礁母", boss_reef_art),
    ("ice", "冰海巨鲸", boss_ice_art),
    ("village", "焚村海妖", boss_village_art),
    ("graveyard", "沉船缝合怪", boss_graveyard_art),
    ("trench", "裂谷之喉", boss_trench_art),
]
