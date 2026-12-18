"""P20-06 关键插画：5 艘船 × P19 三阶外观（512×512，透明底，木刻线描）。"""
from p20lib import *


def _wave_scene():
    s = ""
    # 三层浪基座
    s += path("M-10,418 Q48,396 106,420 T222,420 T338,420 T454,420 T530,416", None, WAVE, 13)
    s += path("M-10,442 Q60,418 128,444 T256,444 T384,444 T522,440", None, TIDE, 15)
    s += path("M-10,468 Q70,446 148,470 T296,470 T444,470 T526,466", None, WAVE, 11)
    s += path("M40,428 Q70,414 100,428", None, BONE, 5, 'opacity="0.8"')
    s += path("M300,430 Q332,416 364,430", None, BONE, 5, 'opacity="0.8"')
    s += path("M190,454 Q226,438 262,454", None, BONE, 4, 'opacity="0.65"')
    # 飞沫
    for x, y, r in ((72, 404, 6), (442, 402, 6), (364, 412, 4.5), (154, 410, 4.5)):
        s += circle(x, y, r, BONE, INK, 3.5)
    return s


def _flag(x, y, size=1.0, fill=CINNABAR):
    d = (f"M{x},{y} L{x + 46 * size},{y + 12 * size} L{x + 4 * size},{y + 30 * size} Z")
    return path(d, fill, INK, 6.5)


def _lantern(cx, cy, r=18, rays=True):
    s = ""
    s += line(0, cy - r * 2.2, 0, cy - r, INK, 7)
    s += path(f"M{cx - r}, {cy - r} L{cx}, {cy - r * 1.9} L{cx + r}, {cy - r} Z", BRASS, INK, 7.5)
    s += rect(cx - r * 0.8, cy - r, r * 1.6, r * 2.1, 4, BONE, INK, 8)
    s += line(cx - r * 0.3, cy - r * 0.8, cx - r * 0.3, cy + r, INK, 4)
    s += line(cx + r * 0.3, cy - r * 0.8, cx + r * 0.3, cy + r, INK, 4)
    s += path(f"M{cx}, {cy - r * 0.45} C{cx + r * 0.5}, {cy + r * 0.1} {cx + r * 0.35}, {cy + r * 0.75} {cx}, {cy + r * 0.75} "
              f"C{cx - r * 0.4}, {cy + r * 0.7} {cx - r * 0.4}, {cy} {cx}, {cy - r * 0.45} Z", CINNABAR, INK, 3)
    s += rect(cx - r, cy + r * 1.1, r * 2, r * 0.5, 3, BRASS, INK, 6.5)
    if rays:
        for a in (-150, -105, -75, -30):
            import math
            aa = math.radians(a)
            x1 = cx + (r * 2.0) * math.cos(aa)
            y1 = cy + (r * 2.0) * math.sin(aa)
            x2 = cx + (r * 2.9) * math.cos(aa)
            y2 = cy + (r * 2.9) * math.sin(aa)
            s += line(round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1), BRASS, 5.5)
    return s


def _sail_square(x0, y0, x1, y1, fill=BONE, stripe=WAVE, emblem=None):
    """鼓风方帆：上宽下略窄，带受光边与排线。"""
    d = (f"M{x0},{y0} Q{(x0 + x1) / 2},{y0 - 14} {x1},{y0} "
         f"L{x1 - 8},{y1} Q{(x0 + x1) / 2},{y1 + 16} {x0 + 8},{y1 + 4} Z")
    s = path(d, fill, INK, 12)
    s += hatch(d, "hB", 0.22)
    # 帆骨与拼缝
    for t in (0.33, 0.66):
        yy = y0 + (y1 - y0) * t
        s += line(x0 + 6, yy, x1 - 6, yy + 2, INK, 4.5, 'opacity="0.75"')
    s += line((x0 + x1) / 2, y0 + 8, (x0 + x1) / 2, y1 + 2, INK, 4, 'opacity="0.55"')
    # 色带
    s += path(f"M{x0 + 4},{y0 + (y1 - y0) * 0.45} Q{(x0 + x1) / 2},{y0 + (y1 - y0) * 0.45 - 4} {x1 - 4},{y0 + (y1 - y0) * 0.45}",
              None, stripe, 8, 'opacity="0.8"')
    # 左上受光
    s += path(f"M{x0 + 8},{y0 + 14} Q{(x0 + x1) / 2},{y0 + 4} {x1 - 14},{y0 + 12}", None, BRASS, 5, 'opacity="0.8"')
    if emblem == "cross":
        s += line((x0 + x1) / 2, y0 + 34, (x0 + x1) / 2, y1 - 26, CINNABAR, 8)
        s += line((x0 + x1) / 2 - 30, y0 + (y1 - y0) * 0.55, (x0 + x1) / 2 + 30, y0 + (y1 - y0) * 0.55, CINNABAR, 8)
    return s


def _sail_lateen(points, fill=BONE, stripe=CINNABAR):
    d = "M" + " L".join(f"{x},{y}" for x, y in points) + " Z"
    s = path(d, fill, INK, 12)
    s += hatch(d, "hB", 0.22)
    cx = sum(p[0] for p in points) / len(points)
    cy = sum(p[1] for p in points) / len(points)
    s += line(points[0][0], points[0][1], cx, cy, INK, 4, 'opacity="0.55"')
    s += line(points[1][0], points[1][1], cx + 4, cy - 4, stripe, 7, 'opacity="0.8"')
    return s


def _hull_base(kind="sail", stage=3):
    """船体（船头朝右），返回 (svg, 关键坐标)。"""
    s = ""
    # 船体轮廓（按船型微调）
    if kind == "ram":
        d = "M82,318 L392,302 L452,318 L424,392 Q256,420 104,388 L70,342 Z"
    elif kind == "icebreaker":
        d = "M74,312 L398,298 L454,322 L436,394 Q256,426 88,390 L58,336 Z"
    elif kind == "lantern":
        d = "M86,318 L398,308 L434,334 L410,392 Q256,424 108,388 L76,342 Z"
    elif kind == "fisher":
        d = "M110,326 L398,312 L430,336 L408,390 Q256,416 126,388 L98,348 Z"
    else:
        d = "M84,318 L402,306 L438,330 L414,392 Q256,424 106,388 L78,342 Z"
    s += path(d, TIDE, INK, 14)
    s += hatch(d, "hI", 0.42)
    # 船板缝与色带
    s += path("M88,342 Q256,354 432,336 L422,362 Q256,380 96,362 Z", WAVE, INK, 6)
    s += path("M90,368 Q256,388 418,376 L414,390 Q256,414 104,388 Z", BRASS, INK, 6)
    for xx in (140, 196, 252, 308, 364):
        s += line(xx, 340 + abs(256 - xx) * 0.07, xx, 388 - abs(256 - xx) * 0.02, INK, 4, 'opacity="0.5"')
    # 舷墙顶条（受光）
    s += path("M86,318 L402,306 L420,314 L94,328 Z", BONE, INK, 6, 'opacity="0.9"')
    # 船首斜桅
    s += line(410, 316, 486, 272, INK, 11)
    s += line(410, 316, 486, 272, BRASS, 5.5)
    # 船尾楼
    s += rect(94, 286, 74, 36, 5, TIDE, INK, 9)
    s += rect(104, 294, 20, 14, 3, BRASS, INK, 5)
    s += rect(132, 294, 20, 14, 3, BRASS, INK, 5)
    s += path("M94,286 L104,270 L158,270 L168,286 Z", BRASS, INK, 7)
    # 船钉
    for xx in (126, 178, 230, 282, 334, 386):
        s += circle(xx, 350 + abs(256 - xx) * 0.02, 4.5, BONE, INK, 3)
    # 船型专属船首 / 装甲
    if kind == "ram":
        # 撞角与铁甲条
        s += path("M432,304 L500,322 L470,336 L432,326 Z", BRASS, INK, 10)
        s += path("M440,344 L494,360 L452,378 L424,360 Z", BRASS, INK, 9)
        if stage >= 2:
            s += path("M96,330 L410,318 L414,332 L100,344 Z", BRASS, INK, 6)
            s += path("M438,330 L494,350 L446,364 L414,350 Z", BRASS, INK, 8)
        if stage >= 3:
            s += path("M464,330 L508,342 L480,356 L462,348 Z", BONE, INK, 7)
            s += path("M96,346 L404,334 L406,348 L98,360 Z", BRASS, INK, 5.5)
            for xx in (130, 200, 270, 340):
                s += poly([(xx, 338), (xx + 16, 336), (xx + 12, 352), (xx - 4, 354)], TIDE, INK, 4.5)
    elif kind == "icebreaker":
        # 破冰船首加强梁 + 冰刀
        s += path("M404,298 L472,312 L462,354 L424,372 L402,340 Z", BRASS, INK, 10)
        s += line(424, 312, 446, 354, INK, 5)
        s += path("M412,350 L470,360 L430,390 L398,384 Z", BONE, INK, 8)
        if stage >= 2:
            s += path("M102,334 L400,322 L402,338 L106,350 Z", WAVE, INK, 5.5)
        if stage >= 3:
            s += path("M100,352 L398,342 L398,356 L104,366 Z", BRASS, INK, 5)
            for xx in (150, 220, 290, 360):
                s += circle(xx, 342, 4.5, BONE, INK, 3)
    elif kind == "lantern":
        if stage >= 3:
            # 两舷渔网
            for x0 in (120, 300):
                dnet = f"M{x0},346 L{x0 + 84},346 L{x0 + 76},388 L{x0 + 8},388 Z"
                s += path(dnet, None, BONE, 4.5)
                for i in range(1, 5):
                    s += line(x0 + i * 17, 346, x0 + i * 15, 388, BONE, 3.5)
                for j in range(1, 4):
                    s += line(x0 + 4, 346 + j * 10, x0 + 80, 346 + j * 10, BONE, 3.2)
                for xx in (x0 + 4, x0 + 80):
                    s += circle(xx, 343, 5, BRASS, INK, 3)
    elif kind == "fisher":
        # 渔网架
        s += line(140, 322, 140, 250, BRASS, 7)
        dnet = "M140,256 Q180,268 214,254 L206,314 L146,318 Z"
        s += path(dnet, None, BONE, 4.5)
        for i in range(1, 4):
            s += line(146 + i * 16, 258, 148 + i * 15, 314, BONE, 3.5)
        for j in range(1, 3):
            s += line(142, 274 + j * 16, 210, 272 + j * 16, BONE, 3.2)
        s += circle(214, 254, 5, BRASS, INK, 3)
    return s


def ship_art(kind="sail", stage=3):
    """返回 512×512 的船插画主体。kind: sail/ram/lantern/icebreaker/fisher"""
    scale = {1: 0.68, 2: 0.84, 3: 1.0}[stage]
    body = _wave_scene()

    ship = ""
    # ── 船体 ──
    ship += _hull_base(kind, stage)

    # ── 桅杆与帆 ──
    if kind == "ram":
        # 撞角船不张帆：低桅 + 战旗 + 桨
        mh = 78 if stage == 1 else 104
        ship += line(286, 304, 286, 304 - mh, INK, 12)
        ship += line(286, 304, 286, 304 - mh, BRASS, 6)
        ship += _flag(286, 304 - mh + 4, 0.9 if stage < 3 else 1.1)
        if stage >= 2:
            ship += line(196, 302, 196, 302 - mh * 0.72, INK, 9)
            ship += line(196, 302, 196, 302 - mh * 0.72, BRASS, 4.5)
        if stage >= 3:
            # 桨列
            for xx in (150, 198, 246, 294, 342):
                ship += line(xx, 376, xx - 26, 418, INK, 8)
                ship += line(xx, 376, xx - 26, 418, BRASS, 3.5)
            ship += _flag(196, 302 - mh * 0.72 + 4, 0.8, BRASS)
    elif kind == "lantern":
        # 灯船：主帆较小，舷侧留给大灯
        ship += line(250, 310, 250, 118, INK, 12)
        ship += line(250, 310, 250, 118, BRASS, 6)
        ship += _sail_square(176, 150, 302, 286, BONE, WAVE) if stage >= 2 else _sail_lateen([(250, 136), (338, 188), (260, 286)], BONE, WAVE)
        if stage >= 2:
            ship += line(340, 308, 340, 186, INK, 10)
            ship += line(340, 308, 340, 186, BRASS, 5)
            ship += _sail_square(304, 204, 380, 292, BONE, BRASS)
        if stage >= 3:
            ship += line(150, 316, 150, 206, INK, 10)
            ship += line(150, 316, 150, 206, BRASS, 5)
            ship += _sail_lateen([(150, 210), (222, 238), (164, 316)], BONE, CINNABAR)
        # 船尾大灯
        lx, ly = 86, 252
        ship += line(96, 290, 78, 252, BRASS, 9)
        ship += line(78, 252, 78, 236, INK, 6)
        ship += g(_lantern(0, 0, 24), f'transform="translate({lx} {ly - 14})"')
        # 灯晕
        for r in (52, 68):
            ship += path(f"M{lx + 14},{ly - 42} A{r},{r} 0 0 1 {lx + 14},{ly + 34}", None, BRASS, 5, 'opacity="0.7"')
        if stage >= 2:
            ship += line(424, 318, 452, 286, BRASS, 7)
            ship += g(_lantern(0, 0, 13, False), 'transform="translate(452 274)"')
        ship += _flag(250, 114, 0.9)
    elif kind == "icebreaker":
        ship += line(228, 306, 228, 96, INK, 13)
        ship += line(228, 306, 228, 96, BRASS, 6.5)
        ship += _flag(228, 92, 1.0, WAVE)
        if stage == 1:
            ship += _sail_lateen([(228, 116), (330, 176), (240, 286)], BONE, WAVE)
        else:
            ship += _sail_square(154, 128, 300, 282, BONE, WAVE)
        if stage >= 2:
            ship += line(344, 304, 344, 178, INK, 11)
            ship += line(344, 304, 344, 178, BRASS, 5.5)
            ship += _sail_square(306, 198, 388, 290, BONE, WAVE)
        if stage >= 3:
            ship += line(132, 314, 132, 214, INK, 10)
            ship += line(132, 314, 132, 214, BRASS, 5)
            ship += _sail_lateen([(132, 218), (206, 246), (150, 316)], BONE, CINNABAR)
            # 桅索
            ship += line(228, 102, 420, 310, BRASS, 4, 'opacity="0.8"')
            ship += line(228, 102, 100, 300, BRASS, 4, 'opacity="0.8"')
        # 冰排
        for pts in (((40, 432), (86, 414), (118, 438), (70, 446)),
                    ((400, 426), (450, 408), (486, 432), (438, 440)),
                    ((168, 442), (198, 430), (220, 446), (190, 452))):
            ship += poly(pts, BONE, INK, 8)
            ship += poly(pts[:3], WAVE, INK, 3.5, 'opacity="0.7"')
    elif kind == "fisher":
        ship += line(300, 312, 300, 150, INK, 11)
        ship += line(300, 312, 300, 150, BRASS, 5.5)
        if stage == 1:
            ship += _sail_lateen([(300, 162), (376, 208), (306, 302)], BONE, CINNABAR)
        else:
            ship += _sail_square(238, 172, 356, 292, BONE, CINNABAR)
        if stage >= 2:
            ship += line(198, 314, 198, 218, INK, 9)
            ship += line(198, 314, 198, 218, BRASS, 4.5)
            ship += _sail_lateen([(198, 222), (264, 248), (214, 316)], BONE, BRASS)
        # 船尾渔火灯
        ship += line(150, 320, 132, 244, BRASS, 8)
        ship += g(_lantern(0, 0, 20), 'transform="translate(132 230)"')
        if stage >= 3:
            ship += g(_lantern(0, 0, 14, False), 'transform="translate(398 282)"')
            ship += line(398, 308, 398, 292, BRASS, 6)
        ship += _flag(300, 146, 0.9, CINNABAR)
        # 船头渔火盆
        ship += path("M360,304 L396,304 L388,282 L368,282 Z", BRASS, INK, 8)
        ship += path("M378,284 C370,270 378,260 382,250 C388,262 396,270 388,284 Z", CINNABAR, INK, 5.5)
    else:  # sail
        ship += line(232, 310, 232, 96, INK, 13)
        ship += line(232, 310, 232, 96, BRASS, 6.5)
        ship += _flag(232, 92, 1.0)
        if stage == 1:
            # 第 1 阶：单面小三角帆 + 红顶旗（P19 口径）
            ship += _sail_lateen([(232, 118), (346, 180), (244, 286)], BONE, CINNABAR)
        elif stage == 2:
            ship += _sail_square(158, 132, 304, 280, BONE, WAVE)
            ship += line(346, 304, 346, 190, INK, 11)
            ship += line(346, 304, 346, 190, BRASS, 5.5)
            ship += _sail_square(308, 214, 388, 292, BONE, BRASS)
        else:
            ship += _sail_square(152, 126, 306, 280, BONE, WAVE, "cross")
            ship += line(346, 306, 346, 178, INK, 11)
            ship += line(346, 306, 346, 178, BRASS, 5.5)
            ship += _sail_square(306, 198, 392, 292, BONE, BRASS)
            ship += line(136, 314, 136, 210, INK, 10)
            ship += line(136, 314, 136, 210, BRASS, 5)
            ship += _sail_lateen([(136, 214), (212, 244), (154, 316)], BONE, CINNABAR)
            # 索具
            ship += line(232, 102, 418, 308, BRASS, 4, 'opacity="0.8"')
            ship += line(232, 102, 96, 300, BRASS, 4, 'opacity="0.8"')
            ship += line(346, 184, 462, 288, BRASS, 3.5, 'opacity="0.7"')
    # 舷侧炮位
    if kind not in ("ram",):
        ports = [] if stage == 1 else ([(196, 356), (286, 356)] if stage == 2 else [(180, 354), (252, 356), (324, 352)])
        for px, py in ports:
            ship += rect(px - 20, py - 14, 40, 28, 5, INK, INK, 5)
            ship += rect(px - 14, py - 9, 28, 18, 3, TIDE, INK, 4)
            ship += line(px + 18, py, px + 40, py, INK, 10)
            ship += line(px + 18, py, px + 40, py, BRASS, 5)
    # 甲板灯 / 舵轮（第 3 阶）
    if stage >= 3 and kind in ("sail", "icebreaker"):
        ship += line(308, 300, 308, 276, BRASS, 6)
        ship += circle(308, 270, 9, BRASS, INK, 4.5)
        ship += line(308, 261, 308, 279, INK, 3) + line(299, 270, 317, 270, INK, 3)

    # 整体按阶缩放（以吃水线为锚）
    body += f'<g transform="translate(256 396) scale({scale}) translate(-256 -396)">{ship}</g>'

    # 顶层飞沫盖住船底
    body += path("M64,402 Q120,388 176,404 Q230,418 288,402 Q344,386 400,404 Q444,418 480,402", None, BONE, 8, 'opacity="0.75"')
    return body


SHIPS = [
    ("sail", "帆船"),
    ("ram", "撞角船"),
    ("lantern", "灯船"),
    ("icebreaker", "破冰号"),
    ("fisher", "渔火号"),
]
