"""P20-06 图标：武器 12 / 进化 12 / 被动 9（viewBox 128，木刻线描）。"""
from p20lib import *
import math

# ── 共用小件 ──────────────────────────────────────────────────────────


def evo_ring(color=BRASS):
    """进化统一识别：顶部朱砂宝石 + 两侧断弧铜环。"""
    s = path("M28,88 A48,48 0 0 1 18,54", None, color, 4.2)
    s += path("M18,74 A48,48 0 0 1 24,42", None, color, 2.4, 'opacity="0.75"')
    s += path("M100,40 A48,48 0 0 1 110,74", None, color, 4.2)
    s += path("M104,82 A48,48 0 0 1 110,86", None, color, 2.4, 'opacity="0.75"')
    s += poly([(64, 6), (71, 14), (64, 22), (57, 14)], CINNABAR, INK, 3.0)
    return s


def hull_side(fill=TIDE, y=84, x0=20, x1=108, depth=20, sw=SW_MAIN):
    d = (f"M{x0},{y} L{x1},{y} L{x1 - 10},{y + depth * 0.72} "
         f"Q{(x0 + x1) / 2},{y + depth + 6} {x0 + 14},{y + depth * 0.68} Z")
    return path(d, fill, INK, sw) + hatch(d, "hI", 0.4)


def cannons_pair(y=80, side_fill=BRASS):
    s = ""
    # 左右炮管
    s += rect(8, y - 7, 26, 14, 3, side_fill, INK, 4.2)
    s += rect(94, y - 7, 26, 14, 3, side_fill, INK, 4.2)
    s += line(34, y, 42, y, INK, 4.0) + line(86, y, 94, y, INK, 4.0)
    # 炮口焰
    s += spark(12, y, 14, 4.5, 4, CINNABAR, INK, 2.4, 0)
    s += spark(116, y, 14, 4.5, 4, CINNABAR, INK, 2.4, 0)
    return s


def flame(cx, cy, s=1.0, fill=CINNABAR, inner=BRASS):
    d = (f"M{cx},{cy - 26 * s} C{cx + 6 * s},{cy - 14 * s} {cx + 16 * s},{cy - 8 * s} {cx + 13 * s},{cy + 4 * s} "
         f"C{cx + 10 * s},{cy + 16 * s} {cx - 10 * s},{cy + 16 * s} {cx - 13 * s},{cy + 4 * s} "
         f"C{cx - 15 * s},{cy - 6 * s} {cx - 5 * s},{cy - 12 * s} {cx},{cy - 26 * s} Z")
    out = path(d, fill, INK, 4.2)
    d2 = (f"M{cx},{cy - 10 * s} C{cx + 4 * s},{cy - 2 * s} {cx + 8 * s},{cy + 2 * s} {cx + 6 * s},{cy + 8 * s} "
          f"C{cx + 3 * s},{cy + 15 * s} {cx - 6 * s},{cy + 14 * s} {cx - 7 * s},{cy + 6 * s} "
          f"C{cx - 7 * s},{cy} {cx - 2 * s},{cy - 4 * s} {cx},{cy - 10 * s} Z")
    out += path(d2, inner, None, 0)
    return out


# ── 武器 12 ───────────────────────────────────────────────────────────


def i_broadside():
    s = wave_band(112, 12, 116, 4.5, 4)
    s += hull_side(TIDE, 88, 26, 102, 18)
    s += cannons_pair(84, BRASS)
    s += line(34, 88, 94, 88, BRASS, 3.4)
    s += circle(50, 97, 3.2, BONE, INK, 2.0) + circle(64, 99, 3.2, BONE, INK, 2.0) + circle(78, 97, 3.2, BONE, INK, 2.0)
    # 桅杆与帆（小）
    s += line(64, 22, 64, 88, BRASS, 4.2)
    s += path("M64,26 Q88,42 64,58 Q44,43 64,26 Z", BONE, INK, 3.6)
    s += line(64, 26, 64, 58, INK, 2.0)
    return s


def i_lightning():
    s = wave_band(114, 10, 118, 4, 4, WAVE, 3.6)
    # 桅杆
    s += rect(58, 32, 12, 78, 2, TIDE, INK, 4.2)
    s += line(40, 48, 88, 48, BRASS, 5.0)
    s += path("M44,48 L64,32 L84,48", None, BRASS, 3.2)
    s += circle(64, 24, 5.5, BRASS, INK, 3.0)
    # 雷云
    s += path("M16,44 Q12,28 28,26 Q34,12 52,18 Q64,10 74,22 Q86,20 88,34 Q100,38 92,48 L22,48 Q14,48 16,44 Z", TIDE, INK, 4.4)
    s += hatch("M16,44 Q12,28 28,26 Q34,12 52,18 Q64,10 74,22 Q86,20 88,34 Q100,38 92,48 L22,48 Q14,48 16,44 Z", "hW", 0.7)
    # 主闪电
    s += poly([(80, 40), (52, 70), (68, 70), (44, 108), (92, 62), (72, 62), (96, 40)], BRASS, INK, 4.6)
    s += line(76, 48, 56, 68, BONE, 2.2, 'opacity="0.85"')
    # 侧闪
    s += poly([(28, 54), (20, 72), (28, 72), (22, 88), (38, 66), (29, 66), (38, 54)], BRASS, INK, 2.8)
    return s


def i_lantern():
    s = ""
    # 挂绳与钩
    s += line(64, 4, 64, 20, INK, 4.0)
    s += path("M64,18 Q78,18 78,30 Q78,38 68,38", None, BRASS, 4.2)
    # 顶盖
    s += path("M34,44 L64,22 L94,44 Z", BRASS, INK, 5.0)
    s += hatch("M34,44 L64,22 L94,44 Z", "hI", 0.35)
    s += rect(38, 44, 52, 10, 3, TIDE, INK, 4.4)
    # 灯室
    s += path("M42,54 L86,54 L82,100 L46,100 Z", BONE, INK, 5.0)
    s += line(56, 56, 58, 98, INK, 3.0) + line(72, 56, 70, 98, INK, 3.0)
    s += flame(64, 80, 0.82, CINNABAR, BRASS)
    # 底座
    s += rect(34, 100, 60, 10, 3, BRASS, INK, 4.4)
    s += line(28, 114, 100, 114, INK, 3.4)
    # 光芒
    for a in (-64, -38, 38, 64):
        x1 = 64 + 44 * math.cos(math.radians(a))
        y1 = 78 + 44 * math.sin(math.radians(a))
        x2 = 64 + 56 * math.cos(math.radians(a))
        y2 = 78 + 56 * math.sin(math.radians(a))
        s += line(round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1), BRASS, 3.2)
    return s


def dolphin_shape(cx=64, cy=64, scale=1.0, flip=1, fill=WAVE):
    """跃起的海豚，默认朝右。"""
    pts = (f"M{cx - 34 * scale * flip},{cy + 16 * scale} "
           f"C{cx - 22 * scale * flip},{cy - 8 * scale} {cx - 4 * scale * flip},{cy - 26 * scale} {cx + 20 * scale * flip},{cy - 22 * scale} "
           f"C{cx + 12 * scale * flip},{cy - 10 * scale} {cx + 10 * scale * flip},{cy - 2 * scale} {cx + 26 * scale * flip},{cy + 2 * scale} "
           f"L{cx + 40 * scale * flip},{cy - 2 * scale} "
           f"C{cx + 32 * scale * flip},{cy + 14 * scale} {cx + 12 * scale * flip},{cy + 26 * scale} {cx - 6 * scale * flip},{cy + 22 * scale} "
           f"Q{cx - 22 * scale * flip},{cy + 26 * scale} {cx - 34 * scale * flip},{cy + 16 * scale} Z")
    body = path(pts, fill, INK, 4.8)
    # 背鳍与尾
    body += path(f"M{cx - 2 * scale * flip},{cy - 25 * scale} L{cx - 10 * scale * flip},{cy - 40 * scale} L{cx + 6 * scale * flip},{cy - 28 * scale} Z", fill, INK, 3.6)
    body += path(f"M{cx - 34 * scale * flip},{cy + 16 * scale} L{cx - 50 * scale * flip},{cy + 8 * scale} L{cx - 40 * scale * flip},{cy + 26 * scale} L{cx - 51 * scale * flip},{cy + 34 * scale} L{cx - 26 * scale * flip},{cy + 28 * scale} Z", fill, INK, 3.6)
    # 腹部高光
    body += path(f"M{cx - 18 * scale * flip},{cy + 15 * scale} Q{cx + 6 * scale * flip},{cy + 23 * scale} {cx + 26 * scale * flip},{cy + 8 * scale} Q{cx + 8 * scale * flip},{cy + 14 * scale} {cx - 18 * scale * flip},{cy + 9 * scale} Z", BONE, None, 0, 'opacity="0.85"')
    # 眼
    body += circle(cx + 20 * scale * flip, cy - 10 * scale, 2.8 * scale, INK, None, 0)
    return body


def i_dolphin():
    s = wave_band(112, 8, 120, 5, 4)
    s += path("M20,92 Q34,72 58,78", None, BONE, 3.0, 'opacity="0.8"')
    s += dolphin_shape(62, 62, 1.02, 1, WAVE)
    s += hatch("M24,86 C40,70 70,62 94,72 C82,86 50,94 24,86 Z", "hI", 0.3)
    s += spark(104, 34, 10, 3.2, 4, BRASS, INK, 2.2, 0)
    return s


def i_whirlpool():
    s = ""
    # 外圈涡流
    s += path("M64,112 C20,106 12,66 32,42 C50,20 88,18 104,42 C120,68 104,98 78,100", None, WAVE, 6.5)
    s += path("M64,98 C36,94 30,66 44,50 C56,36 82,36 92,52 C102,68 92,86 74,86", None, WAVE, 4.4)
    # 螺壳
    shell_d = "M54,74 C40,66 38,44 54,32 C72,18 98,32 96,54 C94,76 72,88 56,80 C70,76 78,62 72,50 C66,38 50,44 50,56 C50,66 60,70 66,64"
    s += path(shell_d, BRASS, INK, 5.2)
    s += hatch("M54,74 C40,66 38,44 54,32 C72,18 98,32 96,54 C94,76 72,88 56,80 Z", "hI", 0.3)
    s += path("M60,66 C54,60 56,50 64,46 C72,42 82,48 82,58 C82,68 72,76 62,74", None, INK, 3.0)
    s += path("M50,72 L38,84 L52,88 Z", BRASS, INK, 3.6)
    # 浪点
    s += circle(34, 92, 4, BONE, INK, 2.4) + circle(102, 82, 3.4, BONE, INK, 2.2)
    return s


def i_charge():
    s = ""
    # 速度线与浪
    s += line(8, 62, 34, 62, BONE, 4.0) + line(12, 78, 30, 78, BONE, 3.0) + line(6, 94, 26, 94, WAVE, 4.0)
    s += wave_band(112, 8, 118, 4.5, 4)
    # 船体（朝右）
    hull_d = "M26,64 L96,58 L110,80 L88,98 L34,98 Q20,82 26,64 Z"
    s += path(hull_d, TIDE, INK, 5.2)
    s += hatch(hull_d, "hI", 0.35)
    s += path("M30,70 L94,65 L100,76 L30,82 Z", WAVE, INK, 3.2)
    # 撞角
    s += path("M96,58 L122,72 L106,74 L96,68 Z", BRASS, INK, 4.6)
    s += path("M100,80 L118,86 L104,92 Z", BRASS, INK, 4.0)
    # 船楼与帆
    s += rect(42, 44, 28, 20, 2, BONE, INK, 4.2)
    s += line(56, 22, 56, 60, BRASS, 4.2)
    s += path("M56,24 L84,40 L56,48 Z", BONE, INK, 3.8)
    s += circle(48, 54, 3, INK, None, 0) + circle(62, 54, 3, INK, None, 0)
    # 冲击星
    s += spark(112, 72, 14, 4, 4, CINNABAR, INK, 2.6, 0)
    return s


def i_frost():
    s = ""
    # 外环
    s += circle(64, 64, 48, None, WAVE, 5.0, 'stroke-dasharray="26 12"')
    # 六角冰晶
    for i in range(6):
        a = math.radians(i * 60 - 90)
        x2 = 64 + 40 * math.cos(a)
        y2 = 64 + 40 * math.sin(a)
        s += line(64, 64, round(x2, 1), round(y2, 1), WAVE, 4.4)
        # 分叉
        bx = 64 + 26 * math.cos(a)
        by = 64 + 26 * math.sin(a)
        for da in (-32, 32):
            aa = a + math.radians(da)
            s += line(round(bx, 1), round(by, 1), round(bx + 12 * math.cos(aa), 1), round(by + 12 * math.sin(aa), 1), BONE, 3.2)
    # 中心冰核
    s += poly([(64, 38), (82, 64), (64, 90), (46, 64)], BONE, INK, 4.8)
    s += poly([(64, 48), (74, 64), (64, 80), (54, 64)], WAVE, INK, 2.6)
    s += glint("M54,56 L62,46", INK, 2.4, 0.8)
    # 冰屑
    s += poly([(18, 32), (28, 38), (20, 48)], BONE, INK, 2.8)
    s += poly([(104, 86), (114, 92), (106, 102)], BONE, INK, 2.8)
    return s


def i_mine():
    s = ""
    # 链
    s += path("M98,12 Q112,22 106,38", None, BRASS, 4.0, 'stroke-dasharray="7 6"')
    # 球体
    d = "M64,34 C88,34 104,50 104,70 C104,94 86,106 64,106 C42,106 24,94 24,70 C24,50 40,34 64,34 Z"
    s += path(d, TIDE, INK, 5.2)
    s += hatch(d, "hW", 0.65)
    # 尖刺
    for i in range(8):
        a = math.radians(i * 45)
        x1 = 64 + 35 * math.cos(a)
        y1 = 70 + 32 * math.sin(a)
        x2 = 64 + 50 * math.cos(a)
        y2 = 70 + 46 * math.sin(a)
        s += line(round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1), BRASS, 7.0)
        s += line(round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1), INK, 2.2)
    s += circle(64, 70, 18, BRASS, INK, 4.2)
    s += circle(64, 70, 6.5, CINNABAR, INK, 2.8)
    # 引信火花
    s += spark(98, 42, 12, 3.6, 4, CINNABAR, INK, 2.4, 0)
    # 底部浪
    s += path("M18,112 Q34,104 50,112 Q66,120 82,112 Q98,104 114,112", None, WAVE, 4.0)
    return s


def i_beacon():
    s = ""
    # 光束
    beam = "M74,40 L120,14 L120,86 L74,60 Z"
    s += path(beam, BONE, INK, 4.0, 'opacity="0.92"')
    s += hatch(beam, "hB", 0.35)
    s += line(82, 50, 118, 34, BRASS, 3.0) + line(82, 54, 118, 64, BRASS, 3.0)
    # 灯塔塔身
    tower = "M34,110 L42,50 L66,50 L74,110 Z"
    s += path(tower, BONE, INK, 5.2)
    s += path("M38,84 L70,84 L71,94 L37,94 Z", CINNABAR, INK, 2.8)
    s += path("M40,68 L68,68 L69,76 L39,76 Z", TIDE, INK, 2.8)
    s += hatch("M34,110 L42,50 L50,50 L42,110 Z", "hI", 0.28)
    # 灯室
    s += rect(38, 30, 32, 22, 3, BRASS, INK, 4.6)
    s += rect(45, 34, 18, 14, 2, BONE, INK, 2.8)
    s += path("M34,30 L54,14 L74,30 Z", CINNABAR, INK, 4.6)
    s += line(54, 10, 54, 16, INK, 3.4)
    # 礁石与浪
    s += wave_band(112, 8, 94, 4, 4)
    s += poly([(64, 112), (80, 100), (96, 112)], TIDE, INK, 3.6)
    return s


def i_ballista():
    s = ""
    # 弩臂
    s += path("M22,88 Q30,52 64,42 Q98,52 106,88", None, BRASS, 8.0)
    s += path("M22,88 Q30,52 64,42 Q98,52 106,88", None, INK, 3.0, 'opacity="0.35"')
    s += line(22, 88, 31, 74, BONE, 3.0) + line(106, 88, 97, 74, BONE, 3.0)
    # 弩弦
    s += line(22, 88, 54, 70, BONE, 3.2) + line(106, 88, 74, 70, BONE, 3.2)
    # 弩身
    s += path("M40,98 L80,66 L94,74 L54,110 Z", TIDE, INK, 5.0)
    s += hatch("M40,98 L80,66 L94,74 L54,110 Z", "hI", 0.4)
    # 重型弩矢
    s += line(44, 100, 104, 24, BONE, 7.0)
    s += line(44, 100, 104, 24, INK, 2.6)
    s += poly([(100, 12), (116, 24), (102, 38)], BRASS, INK, 4.0)
    s += poly([(44, 100), (33, 100), (46, 112)], CINNABAR, INK, 2.8)
    # 冲击点
    s += spark(108, 30, 9, 3, 4, CINNABAR, INK, 2.0, 0)
    return s


def i_whalesong():
    s = wave_band(112, 8, 120, 5, 4)
    # 鲸身（朝右）
    whale = "M16,78 C22,54 48,42 74,48 C86,50 96,58 104,70 C96,86 72,96 48,94 C34,93 22,88 16,78 Z"
    s += path(whale, TIDE, INK, 5.2)
    s += hatch(whale, "hW", 0.6)
    # 腹部弧
    s += path("M26,84 Q56,96 88,82 Q70,74 46,80 Z", BONE, INK, 2.8)
    # 尾
    s += path("M18,78 L4,62 L14,78 L2,92 L24,86 Z", TIDE, INK, 4.2)
    # 眼
    s += circle(78, 64, 3.4, BONE, INK, 2.0)
    # 声波（从头部向右）
    for r, sw in ((20, 4.2), (32, 3.6), (44, 3.0)):
        s += path(f"M92,{64 - r * 0.72} A{r},{r} 0 0 1 92,{64 + r * 0.72}", None, BRASS, sw)
    s += spark(104, 24, 9, 3, 4, BONE, INK, 2.0, 0)
    return s


def i_tentacle():
    s = wave_band(114, 8, 120, 4, 4)
    # 头
    head = "M42,52 C42,30 56,18 70,20 C84,22 94,34 92,52 C90,66 78,74 64,74 C50,74 42,66 42,52 Z"
    s += path(head, WAVE, INK, 5.2)
    s += hatch("M70,22 C84,24 94,36 92,52 C90,66 78,74 64,74 C74,62 76,40 70,22 Z", "hI", 0.3)
    # 眼
    s += ellipse(56, 48, 7, 5, BONE, INK, 2.8) + ellipse(78, 48, 7, 5, BONE, INK, 2.8)
    s += circle(57, 48, 2.6, CINNABAR, None, 0) + circle(77, 48, 2.6, CINNABAR, None, 0)
    # 触手
    for x0, sgn in ((52, -1), (70, 1), (60, -1), (82, 1)):
        d = (f"M{x0},72 C{x0 + 12 * sgn},86 {x0 + 26 * sgn},84 {x0 + 30 * sgn},104 "
             f"C{x0 + 32 * sgn},112 {x0 + 20 * sgn},112 {x0 + 18 * sgn},102")
        s += path(d, None, INK, 9.0)
        s += path(d, None, WAVE, 4.6)
        s += circle(x0 + 22 * sgn, 94, 2.2, BONE, None, 0)
    # 吸盘
    for x, y in ((58, 32), (70, 28), (82, 36), (66, 44), (80, 56)):
        s += circle(x, y, 2.2, BONE, INK, 1.4)
    return s


def i_trawl():
    s = wave_band(114, 8, 120, 4, 4)
    # 船尾小艇（左）
    s += path("M8,66 L38,62 L48,78 L34,92 L14,90 Z", TIDE, INK, 4.6)
    s += line(26, 30, 26, 64, BRASS, 3.8)
    s += path("M26,34 L44,50 L26,58 Z", BONE, INK, 3.0)
    # 拖网大口袋（右）
    net = "M40,66 L112,48 L118,62 L104,110 L58,104 L44,84 Z"
    s += path(net, None, INK, 12.0)
    s += path(net, None, BONE, 5.0)
    for i in range(1, 5):
        x = 44 + i * 14
        s += line(x, 62 - i * 2, x + 8, 106 - i * 2, BONE, 2.8)
    for j in range(1, 4):
        y = 58 + j * 13
        s += path(f"M{46 + j * 2},{y} Q{78},{y + 9} {112 - j * 2},{y - 2}", None, BONE, 2.6)
    # 网中鱼
    s += path("M68,76 Q82,64 98,76 Q84,90 68,76 Z", WAVE, INK, 3.2)
    s += poly([(70, 76), (58, 68), (60, 84)], WAVE, INK, 2.8)
    s += path("M84,92 Q96,84 108,92 Q96,102 84,92 Z", BRASS, INK, 2.8)
    # 网口铜环
    s += circle(112, 54, 8, BRASS, INK, 3.2)
    s += circle(58, 102, 6, BRASS, INK, 2.8)
    return s


def i_depthcharge():
    s = ""
    # 落下的深水炸弹（带尾翼）
    bomb = "M38,14 L72,14 L84,48 L78,82 L44,80 L32,48 Z"
    s += path(bomb, TIDE, INK, 5.0)
    s += hatch(bomb, "hW", 0.6)
    s += path("M42,28 L76,28 M40,44 L80,44 M42,60 L78,60", None, BRASS, 3.8)
    s += path("M32,48 L12,36 L20,60 Z", BRASS, INK, 3.4)
    s += path("M84,48 L104,36 L96,60 Z", BRASS, INK, 3.4)
    s += line(58, 12, 58, 4, BRASS, 4.0)
    s += spark(58, 6, 8, 2.6, 4, CINNABAR, INK, 2.0, 0)
    # 入水水柱与冲击环
    s += wave_band(112, 8, 120, 5, 4)
    s += path("M36,106 Q40,76 58,66 Q76,76 80,106", None, BONE, 4.0)
    s += path("M20,96 Q28,102 22,112", None, WAVE, 4.0)
    s += path("M96,96 Q88,102 94,112", None, WAVE, 4.0)
    s += path("M16,112 Q64,98 112,112", None, WAVE, 4.6)
    s += path("M26,122 Q64,110 102,122", None, WAVE, 3.2)
    s += spark(84, 90, 11, 3.2, 4, CINNABAR, INK, 2.2, 0)
    return s


def i_whaleoil():
    s = ""
    # 鲸油压力罐（左）
    tank = "M14,42 Q32,30 54,40 L58,92 Q36,106 16,94 Z"
    s += path(tank, BRASS, INK, 5.0)
    s += hatch(tank, "hI", 0.3)
    for y in (54, 76):
        s += path(f"M15,{y} Q36,{y + 8} 56,{y} L57,{y + 8} Q36,{y + 16} 15,{y + 8} Z", TIDE, INK, 2.6)
    # 鲸尾标
    s += path("M36,66 C30,54 22,54 20,44 C30,46 34,54 36,58 C38,52 42,46 50,44 C48,54 42,58 36,66 Z", BONE, INK, 2.8)
    # 喷筒（右上）
    s += path("M54,46 L92,28 L102,40 L60,62 Z", TIDE, INK, 4.6)
    s += rect(90, 22, 16, 24, 4, BRASS, INK, 3.8, 'transform="rotate(-26 98 34)"')
    # 喷出的油流与火苗
    s += path("M104,36 Q116,54 110,74 Q104,94 92,106", None, INK, 8.0)
    s += path("M104,36 Q116,54 110,74 Q104,94 92,106", None, TIDE, 4.0)
    s += path("M112,64 Q118,52 114,40", None, WAVE, 3.2)
    s += flame(98, 92, 0.72, CINNABAR, BRASS)
    s += wave_band(114, 14, 118, 4, 4)
    s += circle(110, 86, 4, BONE, INK, 2.2) + circle(78, 98, 3.4, BONE, INK, 2.0)
    return s


# ── 进化 12 ───────────────────────────────────────────────────────────


def i_evo_broadside():
    s = evo_ring()
    s += wave_band(112, 16, 112, 4, 4)
    s += hull_side(TIDE, 88, 26, 102, 16, 4.6)
    # 三联舷炮（上中下）
    for i, yy in enumerate((70, 84, 98)):
        s += rect(14, yy - 6, 26, 12, 2, BRASS, INK, 3.8)
        s += rect(88, yy - 6, 26, 12, 2, BRASS, INK, 3.8)
        s += spark(10, yy, 11 - i, 3.4, 4, CINNABAR, INK, 2.0, 0)
        s += spark(118, yy, 11 - i, 3.4, 4, CINNABAR, INK, 2.0, 0)
    # 中央火焰墙
    s += flame(64, 66, 1.15, CINNABAR, BRASS)
    s += line(30, 58, 98, 58, BRASS, 3.6)
    s += circle(48, 96, 3, BONE, INK, 1.8) + circle(80, 96, 3, BONE, INK, 1.8)
    return s


def i_evo_lightning():
    s = evo_ring()
    s += wave_band(114, 14, 114, 4, 4)
    # 心形风暴云
    heart = "M64,102 C28,74 18,50 32,34 C44,20 60,28 64,42 C68,28 84,20 96,34 C110,50 100,74 64,102 Z"
    s += path(heart, TIDE, INK, 5.2)
    s += hatch(heart, "hW", 0.65)
    s += path("M64,88 C38,66 32,50 40,40", None, BRASS, 3.4)
    # 风暴之眼
    s += ellipse(64, 54, 20, 12, BONE, INK, 3.4)
    s += circle(64, 54, 7, CINNABAR, INK, 2.6)
    # 多向落雷
    s += poly([(56, 64), (42, 88), (52, 88), (36, 112), (66, 84), (54, 84), (66, 66)], BRASS, INK, 3.4)
    s += poly([(76, 66), (92, 86), (82, 86), (96, 110), (72, 88), (82, 88), (68, 68)], BRASS, INK, 3.0)
    s += poly([(88, 24), (100, 20), (96, 34)], BRASS, INK, 2.6)
    return s


def i_evo_lantern():
    s = evo_ring()
    # 深渊灯（鮟鱇灯 + 井口）
    s += path("M24,102 C24,70 42,50 64,50 C86,50 104,70 104,102 Z", TIDE, INK, 5.2)
    s += hatch("M24,102 C24,70 42,50 64,50 C86,50 104,70 104,102 Z", "hW", 0.7)
    s += ellipse(64, 92, 30, 16, INK, INK, 3.0)
    # 灯柄
    s += path("M64,56 C64,32 84,24 90,38", None, BRASS, 4.6)
    s += line(64, 56, 64, 44, BRASS, 4.6)
    # 灯体
    s += path("M44,40 Q64,16 84,40 Z", BRASS, INK, 4.6)
    s += path("M48,40 L80,40 L76,68 L52,68 Z", BONE, INK, 4.8)
    s += flame(64, 58, 0.7, CINNABAR, BRASS)
    # 井中光圈与吸力
    for r in (38, 26):
        s += path(f"M{64 - r},92 A{r},{r * 0.4} 0 0 0 {64 + r},92", None, WAVE, 3.4)
    s += circle(64, 90, 5, CINNABAR, INK, 2.4)
    s += glint("M50,44 L56,34", BONE, 2.4, 0.85)
    return s


def i_evo_dolphin():
    s = evo_ring()
    s += wave_band(114, 12, 116, 5, 4)
    s += dolphin_shape(44, 60, 0.72, 1, WAVE)
    s += dolphin_shape(78, 48, 0.66, 1, BONE)
    s += dolphin_shape(82, 86, 0.60, 1, BRASS)
    s += path("M14,104 Q28,90 50,96", None, BONE, 2.8, 'opacity="0.8"')
    s += spark(104, 26, 10, 3.2, 4, CINNABAR, INK, 2.2, 0)
    return s


def i_evo_whirlpool():
    s = evo_ring()
    # 双层逆旋大涡
    s += path("M16,64 C16,30 42,14 72,18 C98,22 114,44 108,70", None, WAVE, 6.0)
    s += path("M112,84 C104,106 80,116 54,112 C30,108 14,90 16,68", None, WAVE, 4.6)
    s += path("M30,82 C26,62 40,48 58,48 C72,48 82,58 80,70", None, BRASS, 4.4)
    # 中心锚形涡眼
    s += circle(64, 66, 22, TIDE, INK, 4.6)
    s += circle(64, 66, 14, BRASS, INK, 3.6)
    s += path("M64,54 L64,82 M52,68 L76,68 M56,58 L64,54 L72,58", None, INK, 3.2)
    s += circle(64, 66, 4.5, CINNABAR, INK, 2.2)
    # 飞沫
    for x, y in ((24, 28), (100, 36), (30, 108), (100, 104)):
        s += circle(x, y, 3.2, BONE, INK, 2.0)
    return s


def i_evo_charge():
    s = evo_ring()
    s += wave_band(114, 10, 118, 4, 4)
    # 破城撞角船（更重装）
    hull_d = "M22,64 L94,58 L112,78 L86,102 L28,102 Q16,84 22,64 Z"
    s += path(hull_d, TIDE, INK, 5.2)
    s += hatch(hull_d, "hI", 0.4)
    s += path("M26,70 L90,65 L100,78 L26,84 Z", WAVE, INK, 3.2)
    # 重铁撞角（带倒刺）
    s += path("M94,56 L124,72 L104,76 L96,66 Z", BRASS, INK, 4.6)
    s += path("M102,82 L120,90 L102,98 L92,86 Z", BRASS, INK, 4.2)
    s += path("M22,60 L34,42 L48,52 L36,66 Z", BRASS, INK, 3.8)
    # 船楼
    s += rect(40, 36, 30, 28, 2, BONE, INK, 4.4)
    s += path("M42,42 L68,42 L66,52 L44,52 Z", CINNABAR, INK, 2.4)
    s += line(56, 14, 56, 36, BRASS, 4.2)
    # 破墙碎块
    s += poly([(112, 28), (122, 34), (114, 44)], BONE, INK, 2.8)
    s += poly([(100, 16), (110, 20), (104, 28)], BONE, INK, 2.6)
    s += spark(112, 72, 16, 4.5, 4, CINNABAR, INK, 2.6, 0)
    return s


def i_evo_frost():
    s = evo_ring(WAVE)
    # 冰晶堡垒 / 寒潮之冠
    s += circle(64, 64, 42, None, BONE, 3.0, 'stroke-dasharray="10 9" opacity="0.7"')
    for i in range(8):
        a = math.radians(i * 45 - 90)
        x2 = 64 + 38 * math.cos(a)
        y2 = 64 + 38 * math.sin(a)
        s += line(64, 64, round(x2, 1), round(y2, 1), WAVE, 4.0)
        s += poly([(round(x2, 1), round(y2, 1)), (round(64 + 46 * math.cos(a - 0.12), 1), round(64 + 46 * math.sin(a - 0.12), 1)),
                   (round(64 + 46 * math.cos(a + 0.12), 1), round(64 + 46 * math.sin(a + 0.12), 1))], BONE, INK, 2.4)
    # 中央寒潮之眼 / 冰冠
    s += poly([(40, 82), (48, 44), (64, 28), (80, 44), (88, 82), (64, 96)], BONE, INK, 5.0)
    s += poly([(64, 40), (76, 64), (64, 84), (52, 64)], WAVE, INK, 3.2)
    s += poly([(64, 50), (70, 64), (64, 76), (58, 64)], CINNABAR, INK, 2.4)
    s += glint("M46,80 L52,48", INK, 2.4, 0.7)
    return s


def i_evo_mine():
    s = evo_ring()
    s += wave_band(114, 10, 118, 4, 4)
    # 三枚连锁雷
    for cx, cy, r in ((36, 84, 22), (64, 58, 25), (94, 88, 20)):
        s += circle(cx, cy, r, TIDE, INK, 4.6)
        for i in range(8):
            a = math.radians(i * 45)
            s += line(round(cx + (r - 2) * math.cos(a), 1), round(cy + (r - 2) * math.sin(a), 1),
                      round(cx + (r + 11) * math.cos(a), 1), round(cy + (r + 11) * math.sin(a), 1), BRASS, 5.0)
        s += circle(cx, cy, r * 0.42, BRASS, INK, 3.0)
        s += circle(cx, cy, r * 0.16, CINNABAR, INK, 2.0)
    # 连锁链
    s += path("M54,72 Q60,80 48,88", None, BONE, 3.6, 'stroke-dasharray="5 4"')
    s += path("M82,74 Q78,86 88,90", None, BONE, 3.6, 'stroke-dasharray="5 4"')
    # 连环爆点
    s += spark(64, 20, 15, 4.2, 4, CINNABAR, INK, 2.6, 0)
    s += spark(20, 54, 10, 3.2, 4, BRASS, INK, 2.2, 0)
    return s


def i_evo_beacon():
    s = evo_ring()
    # 交叉双光束
    b1 = "M64,52 L120,14 L120,42 L64,68 Z"
    b2 = "M64,52 L8,14 L8,42 L64,68 Z"
    s += path(b1, BONE, INK, 4.0) + path(b2, BONE, INK, 4.0)
    s += hatch(b1, "hB", 0.3) + hatch(b2, "hB", 0.3)
    # 中央灯楼
    s += path("M44,108 L50,60 L78,60 L84,108 Z", BONE, INK, 5.0)
    s += path("M48,86 L80,86 L81,96 L47,96 Z", CINNABAR, INK, 2.8)
    s += rect(46, 42, 36, 22, 3, BRASS, INK, 4.6)
    s += rect(54, 46, 20, 14, 2, BONE, INK, 2.8)
    s += poly([(64, 44), (90, 40), (74, 62)], CINNABAR, INK, 3.4)
    s += poly([(64, 44), (38, 40), (54, 62)], CINNABAR, INK, 3.4)
    s += path("M42,42 L64,22 L86,42 Z", TIDE, INK, 4.4)
    s += flame(64, 84, 0.72, CINNABAR, BRASS)
    s += wave_band(112, 16, 112, 4, 4)
    return s


def i_evo_ballista():
    s = evo_ring()
    # 猎首重弩：鲸骨重弩 + 一支贯穿两目标的独矢
    s += path("M14,104 Q28,62 64,50 Q100,62 114,104", None, BONE, 10.0)
    s += path("M14,104 Q28,62 64,50 Q100,62 114,104", None, INK, 3.2)
    s += line(64, 62, 64, 108, INK, 10)
    s += line(64, 62, 64, 108, BRASS, 4.8)
    # 独矢（粗长）
    s += line(64, 104, 64, 18, BONE, 7.5)
    s += line(64, 104, 64, 18, INK, 2.6)
    s += poly([(64, 4), (80, 26), (64, 20), (48, 26)], BRASS, INK, 3.8)
    # 贯穿的两个目标环
    s += circle(64, 46, 15, None, CINNABAR, 4.8)
    s += circle(64, 46, 7, None, CINNABAR, 3.0)
    s += path("M38,72 Q64,60 90,72", None, CINNABAR, 3.4)
    s += path("M38,72 L38,84 M90,72 L90,84", None, CINNABAR, 3.0)
    # 鱼群惊散
    s += path("M20,64 Q30,58 38,64 Q30,70 20,64 Z", WAVE, INK, 2.6)
    s += path("M108,64 Q98,58 90,64 Q98,70 108,64 Z", WAVE, INK, 2.6)
    s += spark(64, 24, 10, 3.0, 4, BONE, INK, 2.2, 0)
    return s


def i_evo_whalesong():
    s = evo_ring(CINNABAR)
    s += wave_band(114, 12, 116, 5, 4)
    # 引潮鲸歌：鲸身居中，声波折返向内收
    whale = "M22,78 C28,54 50,42 74,46 C92,50 104,66 106,88 C94,100 70,104 48,98 C36,94 26,88 22,78 Z"
    s += path(whale, TIDE, INK, 5.2)
    s += hatch(whale, "hW", 0.65)
    s += path("M78,58 Q86,66 86,78 Q86,88 80,94", None, BONE, 4.0)
    s += path("M84,48 Q108,62 100,94", None, BRASS, 4.6)
    s += path("M84,48 L76,44 L82,58", BRASS, INK, 2.8)
    s += circle(96, 70, 3.2, BONE, INK, 2.0)
    # 内收声环（箭头朝内）
    for r, sw in ((30, 4.4), (42, 3.6)):
        s += path(f"M{64 - r},64 A{r},{r} 0 0 1 {64 + r},64", None, CINNABAR, sw)
        s += poly([(64 + r - 10, 64 - 8), (64 + r - 2, 64), (64 + r - 10, 64 + 8)], CINNABAR, INK, 2.2)
        s += poly([(64 - r + 10, 64 - 8), (64 - r + 2, 64), (64 - r + 10, 64 + 8)], CINNABAR, INK, 2.2)
    # 湿寒碎晶
    s += poly([(20, 34), (28, 24), (34, 36), (26, 44)], WAVE, INK, 2.8)
    s += poly([(98, 28), (108, 24), (106, 36), (96, 38)], BONE, INK, 2.6)
    return s


def i_evo_trawl():
    s = evo_ring()
    s += wave_band(114, 10, 118, 4, 4)
    # 双绞金网：船尾张开到两舷的大网
    net = "M18,34 L108,42 L116,84 L92,106 L40,104 L14,80 Z"
    s += path(net, None, INK, 12.0)
    s += path(net, None, BRASS, 5.8)
    for i in range(1, 6):
        x = 18 + i * 15
        s += line(x, 40 + i * 1.5, x + 2, 104 - abs(64 - x) * 0.08, BRASS, 3.0)
    for j in range(1, 4):
        y = 50 + j * 15
        s += path(f"M20,{y} Q64,{y + 14} 110,{y}", None, BONE, 3.0)
    # 网心聚鱼
    s += path("M44,74 Q60,60 78,74 Q62,90 44,74 Z", WAVE, INK, 3.8)
    s += poly([(46, 74), (34, 64), (36, 82)], WAVE, INK, 3.0)
    s += circle(68, 72, 5.5, CINNABAR, INK, 2.6)
    s += path("M82,88 Q96,78 110,88 Q96,98 82,88 Z", TIDE, INK, 3.0)
    # 四角铜坠
    for x, y in ((18, 34), (108, 42), (14, 80), (92, 106)):
        s += circle(x, y, 6, BRASS, INK, 2.8)
    return s


def i_evo_depthcharge():
    s = evo_ring()
    # 双弹齐落
    for dx, dy in ((-18, 0), (18, 8)):
        bomb = f"M{42 + dx},{10 + dy} L{68 + dx},{10 + dy} L{76 + dx},{38 + dy} L{70 + dx},{62 + dy} L{44 + dx},{62 + dy} L{38 + dx},{38 + dy} Z"
        s += path(bomb, TIDE, INK, 4.6)
        s += path(f"M{44 + dx},{24 + dy} L{68 + dx},{24 + dy} M{42 + dx},{40 + dy} L{70 + dx},{40 + dy}", None, BRASS, 3.4)
        s += line(55 + dx, 8 + dy, 55 + dx, 2 + dy, BRASS, 3.4)
    # 双水柱爆点
    for cx, cy, sc in ((36, 86, 1.0), (94, 90, 0.88)):
        s += path(f"M{cx - 16 * sc},{cy + 18 * sc} Q{cx - 10 * sc},{cy - 18 * sc} {cx},{cy - 28 * sc} Q{cx + 10 * sc},{cy - 18 * sc} {cx + 16 * sc},{cy + 18 * sc} Z", BONE, INK, 4.2)
        s += spark(cx, cy - 20 * sc, 14 * sc, 4, 4, CINNABAR, INK, 2.6, 0)
        s += path(f"M{cx - 30 * sc},{cy + 14 * sc} Q{cx},{cy + 26 * sc} {cx + 30 * sc},{cy + 14 * sc}", None, WAVE, 4.6)
    s += wave_band(114, 8, 120, 4, 4)
    return s


def i_evo_whaleoil():
    s = evo_ring()
    s += wave_band(114, 10, 118, 4, 4)
    # 双罐双管
    for x0, sgn in ((22, -1), (78, 1)):
        tank = f"M{x0},{52} Q{x0 + 14 * sgn},{42} {x0 + 28 * sgn},{50} L{x0 + 30 * sgn},{90} Q{x0 + 15 * sgn},{102} {x0},{90} Z"
        s += path(tank, BRASS, INK, 4.4)
        s += path(f"M{x0 + 4 * sgn},{66} L{x0 + 26 * sgn},{66} M{x0 + 4 * sgn},{80} L{x0 + 26 * sgn},{80}", None, TIDE, 3.0)
        nozzle = f"M{x0 + 28 * sgn},{58} L{x0 + 44 * sgn},{48} L{x0 + 48 * sgn},{62} L{x0 + 30 * sgn},{70} Z"
        s += path(nozzle, TIDE, INK, 3.8)
    # 中央双扇油焰
    s += flame(64, 66, 1.28, CINNABAR, BRASS)
    s += path("M36,84 Q50,72 64,76 Q78,72 92,84", None, TIDE, 6.0)
    s += path("M24,96 Q44,88 64,94 Q84,100 104,92", None, TIDE, 4.4, 'opacity="0.8"')
    s += spark(64, 30, 11, 3.2, 4, BRASS, INK, 2.4, 0)
    s += circle(44, 58, 3.4, CINNABAR, INK, 2.0) + circle(86, 54, 3.4, CINNABAR, INK, 2.0)
    return s


def i_evo_tentacle():
    s = evo_ring()
    s += wave_band(114, 10, 118, 4, 4)
    # 海怪冠 / 多触须
    head = "M44,52 C44,26 54,12 64,12 C74,12 84,26 84,52 C84,64 76,72 64,72 C52,72 44,64 44,52 Z"
    s += path(head, WAVE, INK, 5.2)
    s += hatch("M64,14 C74,14 84,28 84,52 C84,64 76,72 64,72 Z", "hI", 0.35)
    # 冠刺
    for x, y in ((46, 30), (56, 20), (64, 14), (72, 20), (82, 30)):
        s += line(x, y, x + (x - 64) * 0.25, y - 12, BRASS, 4.2)
    # 三眼
    for cx, cy, r in ((54, 46, 5), (74, 46, 5), (64, 36, 4.2)):
        s += circle(cx, cy, r, BONE, INK, 2.4) + circle(cx, cy, r * 0.42, CINNABAR, None, 0)
    # 触须（多而长）
    for x0, sgn, ln in ((48, -1, 34), (58, -1, 28), (70, 1, 28), (80, 1, 34), (64, 0.2, 30)):
        d = (f"M{x0},70 C{x0 + 16 * sgn},84 {x0 + 28 * sgn},86 {x0 + 30 * sgn},104 "
             f"C{x0 + 30 * sgn},116 {x0 + 12 * sgn},114 {x0 + 14 * sgn},102")
        s += path(d, None, INK, 9.5)
        s += path(d, None, BRASS if sgn > 0 else WAVE, 4.8)
        s += circle(x0 + 21 * sgn, 94, 2.4, BONE, None, 0)
    return s


# ── 被动 9 ────────────────────────────────────────────────────────────


def i_sail():
    s = ""
    s += line(64, 10, 64, 112, BRASS, 5.2)
    # 方帆
    sail = "M32,26 Q64,18 96,26 L92,78 Q64,88 36,78 Z"
    s += path(sail, BONE, INK, 5.2)
    s += hatch(sail, "hB", 0.28)
    s += line(50, 24, 52, 82, INK, 2.4) + line(78, 24, 76, 82, INK, 2.4)
    s += path("M32,48 Q64,42 95,48", None, CINNABAR, 3.4)
    # 风线
    s += path("M8,46 Q18,40 28,44", None, WAVE, 3.8) + path("M6,62 Q16,56 26,60", None, WAVE, 3.2)
    s += wave_band(112, 16, 112, 4, 4)
    return s


def i_compass():
    s = circle(64, 64, 46, TIDE, INK, 5.2)
    s += circle(64, 64, 36, BONE, INK, 3.4)
    s += circle(64, 64, 36, 'url(#hB)', None, 0, 'opacity="0.25"')
    for i in range(8):
        a = math.radians(i * 45 - 90)
        r1 = 30 if i % 2 == 0 else 22
        s += line(round(64 + r1 * math.cos(a), 1), round(64 + r1 * math.sin(a), 1),
                  round(64 + 34 * math.cos(a), 1), round(64 + 34 * math.sin(a), 1), INK, 2.8)
    # 指针
    s += poly([(64, 26), (74, 64), (64, 58), (54, 64)], CINNABAR, INK, 3.4)
    s += poly([(64, 102), (54, 64), (64, 70), (74, 64)], BRASS, INK, 3.4)
    s += circle(64, 64, 6, BONE, INK, 3.0)
    # 顶环
    s += circle(64, 14, 7, None, BRASS, 4.4)
    return s


def i_ram():
    s = ""
    # 撞角船首（朝右）
    bow = "M18,84 L76,64 L108,84 L84,108 L34,108 Z"
    s += path(bow, TIDE, INK, 5.0)
    s += hatch(bow, "hI", 0.35)
    s += path("M74,62 L122,84 L96,92 L82,78 Z", BRASS, INK, 5.0)
    s += line(84, 76, 106, 86, BONE, 2.8)
    # 倒刺
    s += poly([(94, 90), (108, 108), (86, 102)], BRASS, INK, 3.8)
    s += poly([(64, 58), (74, 40), (86, 62)], BRASS, INK, 3.8)
    # 浪
    s += wave_band(112, 8, 112, 4.5, 4)
    s += spark(110, 84, 13, 3.8, 4, CINNABAR, INK, 2.4, 0)
    return s


def i_net():
    s = ""
    # 网框
    s += path("M18,34 Q64,14 110,34 L104,98 Q64,116 24,98 Z", TIDE, INK, 4.2)
    net_d = "M22,42 L104,38 L98,94 Q64,108 30,94 Z"
    s += path(net_d, None, BONE, 3.0)
    for i in range(1, 6):
        x = 22 + i * 14
        s += line(x, 40, x - 2, 102 - abs(64 - x) * 0.22, BONE, 2.6)
    for j in range(1, 5):
        y = 40 + j * 12
        s += path(f"M{24 + j},{y} Q64,{y + 10} {104 - j},{y}", None, BONE, 2.4)
    # 浮子
    for x in (26, 44, 64, 84, 102):
        s += circle(x, 36, 5, BRASS, INK, 2.8)
    # 鱼
    fish = "M46,68 Q60,54 78,66 Q64,82 46,68 Z"
    s += path(fish, WAVE, INK, 3.2)
    s += poly([(47, 68), (36, 60), (38, 76)], WAVE, INK, 2.8)
    return s


def i_school():
    s = wave_band(112, 10, 118, 4, 4)
    # 三条环绕的鱼
    fish_d = "M0,0 C10,-10 26,-8 32,0 C26,8 10,10 0,0 Z"
    def fish(cx, cy, sc, rot, fill):
        return g(path(fish_d, fill, INK, 3.2) + poly([(0, 0), (-10, -7), (-8, 7)], None, INK, 2.6) + circle(24, -1, 2, INK, None, 0),
                 f'transform="translate({cx} {cy}) rotate({rot}) scale({sc})"')
    s += fish(44, 44, 1.15, 25, WAVE)
    s += fish(86, 58, 1.0, 160, BRASS)
    s += fish(54, 86, 0.95, -35, BONE)
    # 环游弧线
    s += path("M22,30 A44,44 0 1 1 30,104", None, WAVE, 3.4, 'stroke-dasharray="9 7"')
    return s


def i_tide():
    s = ""
    # 月与潮环
    s += path("M78,20 A30,30 0 1 0 92,72 A24,24 0 1 1 78,20 Z", BONE, INK, 4.6)
    # 三层潮波
    s += path("M10,74 Q28,58 46,74 T82,74 T118,74", None, BRASS, 5.0)
    s += path("M10,90 Q28,74 46,90 T82,90 T118,90", None, WAVE, 4.6)
    s += path("M10,104 Q28,90 46,104 T82,104 T118,104", None, WAVE, 3.4)
    s += circle(92, 34, 4, BRASS, INK, 2.2) + circle(104, 50, 2.8, BRASS, INK, 2.0)
    return s


def i_keel():
    s = ""
    # 破浪龙骨：青铜龙骨刃劈开浪面
    s += path("M12,86 Q28,70 48,80 Q68,90 88,78 Q104,68 118,78", None, WAVE, 5.0)
    s += path("M8,104 Q30,90 54,98 Q78,106 100,94 Q110,88 120,94", None, WAVE, 4.0)
    # 龙骨刃（斜插浪中）
    blade = "M24,98 L58,26 L92,34 L84,96 Q54,112 24,98 Z"
    s += path(blade, BRASS, INK, 5.2)
    s += hatch(blade, "hI", 0.32)
    s += path("M58,26 L92,34 L88,52 L56,44 Z", BONE, INK, 3.6)
    s += line(64, 46, 78, 92, INK, 3.0)
    for x, y in ((48, 62), (56, 78), (70, 86)):
        s += circle(x, y, 3.4, TIDE, INK, 2.2)
    # 破浪飞沫
    s += spark(98, 48, 14, 4, 4, BONE, INK, 2.6, 0)
    s += spark(34, 58, 9, 3, 4, BONE, INK, 2.0, 0)
    return s


def i_loader():
    s = ""
    # 舷炮炮管（斜向右上）
    barrel = "M28,86 L82,36 L100,54 L46,104 Z"
    s += path(barrel, BRASS, INK, 5.2)
    s += hatch(barrel, "hI", 0.3)
    s += path("M78,32 L104,58 L112,50 L86,24 Z", TIDE, INK, 4.4)
    s += line(64, 58, 86, 80, BONE, 3.0)
    # 推杆
    s += line(96, 24, 116, 8, BONE, 6.0)
    s += line(96, 24, 116, 8, INK, 2.0)
    # 循环装填箭
    s += path("M22,36 A38,38 0 1 1 18,78", None, WAVE, 5.4)
    s += poly([(4, 72), (32, 76), (18, 100)], WAVE, INK, 3.0)
    # 火药与弹丸
    s += circle(38, 66, 9, TIDE, INK, 3.0)
    s += circle(38, 66, 3.4, BONE, INK, 1.8)
    s += circle(22, 24, 3.2, CINNABAR, INK, 1.8) + circle(34, 16, 2.6, CINNABAR, INK, 1.6)
    return s


def i_draught():
    s = ""
    # 船体剖面 + 吃水线
    hull = "M16,42 L104,42 L92,92 Q64,108 30,92 Z"
    s += path(hull, TIDE, INK, 5.0)
    s += hatch(hull, "hW", 0.6)
    # 内层船壳（改良）
    s += path("M28,52 L96,52 L86,86 Q64,96 38,86 Z", BRASS, INK, 3.4)
    s += path("M38,62 L88,62 L82,82 Q64,90 46,82 Z", TIDE, INK, 2.4)
    # 吃水线
    s += path("M10,70 Q36,62 64,70 T118,70", None, WAVE, 4.6)
    s += path("M8,84 Q34,76 64,84 T120,84", None, BONE, 3.0)
    # 刻度尺
    for x in (28, 44, 60, 76, 92):
        s += line(x, 26, x, 40, BRASS, 3.6)
    s += line(24, 22, 96, 22, BRASS, 3.6)
    return s


def i_ember():
    s = ""
    # 余烬引线：一条引线串起三簇火
    d = "M10,92 Q30,72 44,84 Q58,98 72,78 Q86,58 104,70 Q114,76 118,62"
    s += path(d, None, INK, 8.0)
    s += path(d, None, BRASS, 4.0)
    for cx, cy, sc in ((38, 82, 0.72), (72, 78, 0.86), (108, 68, 0.72)):
        s += flame(cx, cy, sc, CINNABAR, BRASS)
    s += spark(118, 52, 10, 3.2, 4, BRASS, INK, 2.2, 0)
    s += path("M20,104 Q48,96 76,104 Q96,110 114,100", None, WAVE, 3.6)
    return s


def i_undertow():
    s = ""
    # 暗流锚：锚下沉入暗流涡眼
    s += path("M64,16 A10,10 0 1 0 64,22", None, BRASS, 5.0)
    s += line(64, 22, 64, 88, INK, 7.0)
    s += line(64, 22, 64, 88, BONE, 3.0)
    s += line(44, 38, 84, 38, INK, 7.0)
    s += line(44, 38, 84, 38, BRASS, 3.0)
    s += path("M28,62 Q32,88 64,90 Q96,88 100,62", None, INK, 8.0)
    s += path("M28,62 Q32,88 64,90 Q96,88 100,62", None, BONE, 3.0)
    s += poly([(20, 62), (32, 78), (40, 58)], BRASS, INK, 3.2)
    s += poly([(108, 62), (96, 78), (88, 58)], BRASS, INK, 3.2)
    # 暗流涡
    for r, sw in ((30, 4.4), (20, 3.8)):
        s += path(f"M{64 - r},98 A{r},{r * 0.48} 0 0 0 {64 + r},98", None, WAVE, sw, 'stroke-dasharray="10 7"')
    s += circle(64, 100, 7, TIDE, INK, 3.0) + circle(64, 100, 3, CINNABAR, INK, 1.8)
    s += path("M18,36 Q26,28 34,34 M94,28 Q104,22 112,30", None, WAVE, 3.2)
    return s


def i_barnacle():
    s = ""
    # 藤壶敷甲：船壳甲板 + 一簇藤壶
    plate_d = "M16,42 Q64,22 112,42 L106,94 Q64,116 22,94 Z"
    s += path(plate_d, TIDE, INK, 5.2)
    s += hatch(plate_d, "hW", 0.65)
    s += path("M22,52 Q64,34 106,52", None, BRASS, 4.0)
    # 藤壶锥体
    for cx, cy, r in ((42, 66, 15), (70, 58, 17), (92, 74, 13), (62, 88, 14), (34, 88, 11)):
        d = f"M{cx - r},{cy + r * 0.5} L{cx},{cy - r} L{cx + r},{cy + r * 0.5} Q{cx},{cy + r * 0.95} {cx - r},{cy + r * 0.5} Z"
        s += path(d, BONE, INK, 4.0)
        s += circle(cx, cy - r * 0.2, r * 0.32, INK, INK, 2.0)
        s += hatch(d, "hI", 0.22)
    s += glint("M26,48 Q42,38 58,34", BONE, 2.8, 0.8)
    s += wave_band(114, 12, 116, 4, 4)
    return s


# ── 导出表 ────────────────────────────────────────────────────────────

WEAPONS = [
    ("broadside", "舷侧火炮", i_broadside),
    ("lightning", "引雷桅杆", i_lightning),
    ("lantern", "照明灯笼", i_lantern),
    ("dolphin", "海豚伙伴", i_dolphin),
    ("whirlpool", "唤潮螺", i_whirlpool),
    ("charge", "突进冲角", i_charge),
    ("frost", "寒潮领域", i_frost),
    ("mine", "水雷", i_mine),
    ("beacon", "灯塔光束", i_beacon),
    ("ballista", "船首弩", i_ballista),
    ("whalesong", "鲸歌", i_whalesong),
    ("tentacle", "章鱼幼体", i_tentacle),
    ("trawl", "拖网", i_trawl),
    ("depthcharge", "深水炸弹", i_depthcharge),
    ("whaleoil", "鲸油喷筒", i_whaleoil),
]

EVOLUTIONS = [
    ("evo_broadside", "连环炮阵", i_evo_broadside),
    ("evo_lightning", "风暴之心", i_evo_lightning),
    ("evo_whirlpool", "深渊潮汐", i_evo_whirlpool),
    ("evo_frost", "深渊寒潮", i_evo_frost),
    ("evo_mine", "深渊雷区", i_evo_mine),
    ("evo_beacon", "焚天灯塔", i_evo_beacon),
    ("evo_tentacle", "深渊触须", i_evo_tentacle),
    ("evo_trawl", "深渊拖网", i_evo_trawl),
    ("evo_depthcharge", "连环震爆", i_evo_depthcharge),
    ("evo_whaleoil", "燃海鲸油", i_evo_whaleoil),
    ("evo_ballista", "猎首重弩", i_evo_ballista),
    ("evo_whalesong", "引潮鲸歌", i_evo_whalesong),
]

PASSIVES = [
    ("sail", "风帆", i_sail),
    ("compass", "罗盘", i_compass),
    ("ram", "撞角", i_ram),
    ("net", "渔网", i_net),
    ("school", "群游本能", i_school),
    ("tide", "潮汐共鸣", i_tide),
    ("keel", "破浪龙骨", i_keel),
    ("loader", "舷炮装填", i_loader),
    ("ember", "余烬引线", i_ember),
    ("undertow", "暗流锚", i_undertow),
    ("barnacle", "藤壶敷甲", i_barnacle),
]
