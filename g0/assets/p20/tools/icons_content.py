"""P20-06 图标：道具 12 / 契约 5 / 终局 5 / 异象 6 / 地图 5 / 模式 6 / 导航 12 / 状态 14。"""
from p20lib import *
from icons_weapons import flame, evo_ring, dolphin_shape
import math


def _badge_plate(fill=TIDE, sw=4.6):
    """深色切角铜牌（模式/状态/异象统一底托，不抢剪影）。"""
    return plate(cut=15, fill=fill, inset=6, sw=sw)


# ── 道具 12 ───────────────────────────────────────────────────────────


def i_item_repair():
    s = wave_band(116, 16, 112, 3.5, 4, WAVE, 3.2)
    # 木箱
    box = "M20,54 L104,54 L108,100 L16,100 Z"
    s += path(box, TIDE, INK, 5.0)
    s += hatch(box, "hI", 0.35)
    s += path("M20,54 L104,54 L104,64 L20,64 Z", BRASS, INK, 3.4)
    # 斜木板
    s += path("M26,100 L44,54 L58,54 L40,100 Z", WAVE, INK, 3.0)
    # 扳手（骨白）
    s += path("M62,92 L94,44 L104,50 L72,98 Z", BONE, INK, 3.8)
    s += path("M90,38 L104,30 L110,42 L98,50 Z", BONE, INK, 3.6)
    s += circle(96, 40, 5, TIDE, INK, 2.6)
    # 钉与十字标
    s += line(78, 78, 98, 78, CINNABAR, 6.0)
    s += line(88, 68, 88, 88, CINNABAR, 6.0)
    s += circle(26, 88, 3.4, BRASS, INK, 2.2) + circle(94, 94, 3.4, BRASS, INK, 2.2)
    return s


def i_item_raft():
    s = wave_band(116, 8, 120, 4, 4, WAVE, 3.4)
    # 圆木筏
    for i, y in enumerate((78, 90, 102)):
        s += rect(18 + i * 3, y - 6, 86 - i * 4, 12, 6, BRASS if i == 1 else TIDE, INK, 4.2)
        s += circle(24 + i * 3, y, 4.0, BONE, INK, 2.2)
    # 绳结
    s += path("M42,70 L46,106", None, BONE, 5.0) + path("M78,70 L74,106", None, BONE, 5.0)
    s += path("M38,82 L50,86 M34,94 L46,98 M82,82 L72,86 M86,94 L76,98", None, INK, 2.2)
    # 小桅杆与桨
    s += line(64, 26, 64, 80, BRASS, 4.6)
    s += path("M64,28 L92,46 L64,54 Z", BONE, INK, 3.6)
    s += line(96, 44, 116, 86, INK, 5.0) + line(96, 44, 116, 86, BRASS, 2.4)
    return s


def i_item_ghost():
    s = ""
    # 幽灵帆：飘动帆面 + 虚影尾
    ghost = ("M24,34 L64,16 L104,34 L100,76 C100,92 88,96 84,86 C80,100 64,104 60,92 "
             "C54,106 36,102 38,88 C28,100 18,88 24,72 Z")
    s += path(ghost, BONE, INK, 5.0, 'opacity="0.94"')
    s += hatch(ghost, "hB", 0.22)
    # 眼与嘴（木刻刻痕）
    s += ellipse(48, 52, 6, 8, INK, None, 0) + ellipse(78, 52, 6, 8, INK, None, 0)
    s += path("M58,72 Q64,66 70,72 Q64,80 58,72 Z", INK, None, 0)
    # 幽灵光环
    s += path("M14,44 Q22,80 16,104", None, WAVE, 3.6, 'stroke-dasharray="7 6"')
    s += path("M112,40 Q106,74 112,102", None, WAVE, 3.6, 'stroke-dasharray="7 6"')
    s += spark(100, 84, 9, 3, 4, WAVE, INK, 2.0, 0)
    return s


def i_item_sail():
    s = ""
    # 旗杆
    s += line(34, 10, 34, 116, INK, 6.0)
    s += line(34, 10, 34, 116, BRASS, 3.0)
    s += circle(34, 10, 6, BRASS, INK, 3.0)
    # 顺风三角旗
    flag = "M40,20 L112,38 L40,62 Z"
    s += path(flag, CINNABAR, INK, 5.0)
    s += hatch(flag, "hI", 0.3)
    s += line(46, 32, 96, 38, BONE, 2.8)
    # 风线
    s += path("M8,78 Q22,70 34,76", None, WAVE, 4.2)
    s += path("M4,94 Q22,84 40,92", None, WAVE, 4.0)
    s += path("M14,108 Q34,98 56,106", None, WAVE, 3.4)
    s += wave_band(114, 56, 118, 3.5, 4, WAVE, 3.0)
    return s


def i_item_powder():
    s = ""
    # 火药桶
    barrel = "M30,42 Q64,34 98,42 L104,98 Q64,114 24,98 Z"
    s += path(barrel, TIDE, INK, 5.2)
    s += hatch(barrel, "hW", 0.6)
    s += path("M28,58 Q64,50 100,58 L101,68 Q64,60 27,68 Z", BRASS, INK, 3.0)
    s += path("M26,86 Q64,78 102,86 L100,96 Q64,88 28,96 Z", BRASS, INK, 3.0)
    # 骷髅刻痕
    skull = "M48,74 Q48,56 64,56 Q80,56 80,74 Q80,84 72,86 L70,94 L58,94 L56,86 Q48,84 48,74 Z"
    s += path(skull, BONE, INK, 3.4)
    s += circle(57, 72, 3.4, INK, None, 0) + circle(71, 72, 3.4, INK, None, 0)
    s += line(62, 84, 66, 84, INK, 2.6)
    # 引信与爆燃
    s += path("M64,40 C66,28 78,26 86,18", None, INK, 4.0)
    s += path("M64,40 C66,28 78,26 86,18", None, BRASS, 2.0)
    s += spark(90, 16, 14, 4, 4, CINNABAR, INK, 2.6, 0)
    s += spark(28, 28, 9, 3, 4, BRASS, INK, 2.0, 0)
    return s


def i_item_vortex():
    s = ""
    # 瓶身
    body = "M48,34 L80,34 L80,50 C96,58 104,74 98,94 C92,112 66,118 46,110 C26,102 18,82 26,64 C32,52 42,46 48,44 Z"
    s += path(body, BONE, INK, 5.2)
    # 瓶中漩涡
    s += path("M36,86 C34,68 48,58 64,58 C80,58 90,70 86,84 C82,98 66,102 54,96 C44,90 44,78 54,74 C62,70 72,76 72,84", None, WAVE, 4.6)
    s += path("M64,58 C52,62 44,74 48,88", None, BRASS, 3.0)
    # 瓶口与塞
    s += rect(44, 22, 40, 14, 3, BRASS, INK, 4.4)
    s += rect(54, 10, 20, 14, 3, TIDE, INK, 3.6)
    # 气泡
    s += circle(44, 62, 3.2, WAVE, INK, 2.0) + circle(80, 52, 2.6, WAVE, INK, 1.8)
    s += glint("M38,54 Q34,62 34,70", BONE, 3.0, 0.9)
    return s


def i_item_horn():
    s = ""
    # 号角主体（左窄右宽）
    horn = ("M10,100 C8,72 22,44 48,32 C64,24 84,24 98,36 C88,44 82,50 82,60 "
            "C82,80 72,94 56,104 C42,112 22,110 10,100 Z")
    s += path(horn, BRASS, INK, 5.2)
    s += hatch(horn, "hI", 0.34)
    # 大号口（深色内腔 + 骨白口沿）
    s += ellipse(100, 44, 19, 17, BONE, INK, 4.8, rot=-26)
    s += ellipse(100, 44, 12, 10, TIDE, INK, 3.0, rot=-26)
    # 吹嘴
    s += rect(4, 94, 16, 12, 4, BONE, INK, 3.8, 'transform="rotate(-18 12 100)"')
    # 缠带
    s += path("M32,62 Q50,58 60,74", None, CINNABAR, 6.5)
    s += path("M32,62 Q50,58 60,74", None, INK, 2.0)
    # 声波
    s += path("M108,22 A26,26 0 0 1 114,64", None, WAVE, 4.6)
    s += path("M114,10 A40,40 0 0 1 121,74", None, WAVE, 3.6)
    # 藤壶
    s += circle(42, 92, 4.6, BONE, INK, 2.4) + circle(30, 82, 3.4, BONE, INK, 2.0)
    return s


def i_item_stasis():
    s = ""
    # 沙漏
    glass = "M34,22 L94,22 L94,32 Q94,52 70,64 Q94,76 94,96 L94,106 L34,106 L34,96 Q34,76 58,64 Q34,52 34,32 Z"
    s += path(glass, BONE, INK, 5.0)
    # 上/下沙
    s += path("M44,34 L84,34 Q80,48 64,56 Q48,48 44,34 Z", BRASS, INK, 2.8)
    s += path("M44,100 Q50,84 64,84 Q78,84 84,100 Z", BRASS, INK, 2.8)
    s += line(64, 56, 64, 82, BRASS, 3.4)
    # 冻结框
    s += rect(24, 14, 80, 12, 3, TIDE, INK, 4.0)
    s += rect(24, 102, 80, 12, 3, TIDE, INK, 4.0)
    # 冰晶
    for x, y in ((24, 64), (104, 64)):
        s += poly([(x, y - 9), (x + 7, y), (x, y + 9), (x - 7, y)], WAVE, INK, 2.6)
    s += circle(64, 64, 4.4, WAVE, INK, 2.0)
    return s


def i_item_recon():
    s = ""
    # 海鸟侦察：展翅海鸟（青绿翼）+ 铜镜眼 + 视野弧
    s += wave_band(116, 12, 116, 3.5, 4, WAVE, 3.2)
    s += path("M10,34 Q32,18 58,36", None, BONE, 4.0, 'stroke-dasharray="6 6"')
    s += path("M70,36 Q96,18 118,34", None, BONE, 4.0, 'stroke-dasharray="6 6"')
    wings = ("M64,44 L112,28 L94,54 C98,68 88,84 76,90 L72,104 L64,90 L56,104 L52,90 "
             "C40,84 30,68 34,54 L16,28 Z")
    s += path(wings, WAVE, INK, 5.2)
    s += hatch(wings, "hI", 0.35)
    # 头与腹（骨白受光）
    s += path("M64,30 C76,30 84,38 84,50 C84,66 76,78 64,84 C52,78 44,66 44,50 C44,38 52,30 64,30 Z", BONE, INK, 4.8)
    # 铜镜眼
    s += circle(64, 50, 14, BRASS, INK, 4.2)
    s += circle(64, 50, 7, TIDE, INK, 2.8)
    s += glint("M56,44 L60,38", BONE, 2.6, 0.9)
    # 喙
    s += poly([(64, 62), (74, 72), (64, 80), (54, 72)], CINNABAR, INK, 2.8)
    # 翼羽刻线
    s += line(36, 48, 24, 36, INK, 2.6) + line(92, 48, 104, 36, INK, 2.6)
    s += line(40, 64, 30, 72, INK, 2.4) + line(88, 64, 98, 72, INK, 2.4)
    return s


def i_item_light():
    s = ""
    # 雾带
    s += path("M8,34 Q34,26 58,34 T112,34", None, TIDE, 7.0)
    s += path("M8,50 Q34,42 58,50 T112,50", None, WAVE, 3.4, 'opacity="0.7"')
    # 小灯塔
    tower = "M42,106 L48,46 L76,46 L82,106 Z"
    s += path(tower, BONE, INK, 5.0)
    s += path("M45,76 L79,76 L80,86 L44,86 Z", CINNABAR, INK, 2.8)
    s += rect(44, 30, 36, 18, 3, BRASS, INK, 4.2)
    s += rect(51, 34, 22, 11, 2, BONE, INK, 2.4)
    s += path("M40,30 L62,14 L84,30 Z", TIDE, INK, 4.2)
    # 两侧柔和光
    s += line(28, 40, 8, 32, BRASS, 3.6) + line(96, 40, 116, 32, BRASS, 3.6)
    s += line(30, 50, 12, 54, BRASS, 2.8) + line(94, 50, 112, 54, BRASS, 2.8)
    # 雾浪
    s += path("M10,96 Q24,88 38,94 Q52,100 66,92", None, WAVE, 3.8)
    s += path("M66,106 Q84,96 100,104 Q110,108 120,102", None, WAVE, 3.8)
    return s


def i_item_cloak():
    s = ""
    # 海藻斗篷（兜帽 + 垂叶）
    cloak = ("M64,12 C82,12 92,28 92,46 C104,58 112,80 108,110 C96,102 90,110 82,116 "
             "C76,104 70,108 64,116 C58,106 50,102 44,114 C36,108 30,100 20,110 "
             "C16,80 24,58 36,46 C36,28 46,12 64,12 Z")
    s += path(cloak, TIDE, INK, 5.2)
    s += hatch(cloak, "hW", 0.7)
    # 兜帽内影与眼
    s += path("M46,40 Q64,24 82,40 Q78,58 64,62 Q50,58 46,40 Z", INK, INK, 3.0)
    s += circle(56, 44, 3.2, WAVE, None, 0) + circle(72, 44, 3.2, WAVE, None, 0)
    # 海藻叶脉
    for x, sgn in ((34, -1), (48, -1), (78, 1), (92, 1)):
        s += path(f"M{x},58 Q{x + 8 * sgn},82 {x + 4 * sgn},104", None, WAVE, 3.4)
        s += circle(x + 2 * sgn, 76, 2.6, BRASS, INK, 1.6)
    s += wave_band(116, 16, 112, 3.5, 4, WAVE, 3.0)
    return s


def i_item_sonar():
    s = ""
    # 浮标
    s += path("M64,16 L64,38", None, BRASS, 4.0)
    s += circle(64, 14, 5, CINNABAR, INK, 2.6)
    buoy = "M40,42 Q64,34 88,42 L82,82 Q64,94 46,82 Z"
    s += path(buoy, BRASS, INK, 5.0)
    s += hatch(buoy, "hI", 0.3)
    s += rect(44, 56, 40, 12, 2, TIDE, INK, 2.8)
    # 水下声呐弧
    for r in (24, 36, 48):
        s += path(f"M{64 - r},88 A{r},{r} 0 0 0 {64 + r},88", None, WAVE, 4.0 - (r - 24) * 0.02)
    s += circle(64, 88, 4.5, BONE, INK, 2.2)
    s += wave_band(116, 10, 118, 3.5, 4, WAVE, 3.0)
    return s


def i_item_tar():
    s = ""
    # 焦油罐（倾斜倒出）
    jar = "M24,42 L78,30 L90,44 L86,82 Q56,98 30,86 Z"
    s += path(jar, BRASS, INK, 5.2)
    s += hatch(jar, "hI", 0.3)
    s += rect(20, 34, 54, 14, 4, TIDE, INK, 4.0, 'transform="rotate(-12 47 41)"')
    # 倒出的焦油
    s += path("M82,44 Q110,48 112,68 Q114,90 92,96 Q78,100 70,88 Q62,76 74,66 Q84,58 82,44 Z", TIDE, INK, 4.8)
    s += hatch("M82,44 Q110,48 112,68 Q114,90 92,96 Q78,100 70,88 Q62,76 74,66 Q84,58 82,44 Z", "hW", 0.8)
    s += path("M86,64 Q98,58 104,68", None, BONE, 3.2, 'opacity="0.85"')
    s += circle(92, 84, 4.4, WAVE, INK, 2.2) + circle(78, 88, 3.2, WAVE, INK, 2.0)
    s += wave_band(116, 14, 116, 3.5, 4, WAVE, 3.0)
    # 引火火星
    s += spark(112, 34, 11, 3.4, 4, CINNABAR, INK, 2.2, 0)
    s += path("M98,32 Q104,24 112,22", None, BRASS, 3.2)
    return s


def i_item_bell():
    s = ""
    # 弯杆与铃
    s += path("M18,14 L88,14 Q100,14 100,26", None, BRASS, 5.0)
    s += line(88, 16, 88, 32, INK, 3.6)
    bell = "M54,34 C54,26 62,22 70,22 C78,22 86,26 86,34 L92,66 Q98,76 86,80 L54,80 Q42,76 48,66 Z"
    s += path(bell, BRASS, INK, 5.2)
    s += hatch(bell, "hI", 0.3)
    s += path("M48,64 Q70,72 92,64", None, INK, 3.0)
    s += circle(70, 88, 7, CINNABAR, INK, 3.0)
    s += path("M70,22 L70,30", None, INK, 3.6)
    # 声波与游来的鱼
    s += path("M98,38 A26,26 0 0 1 98,78", None, WAVE, 4.4)
    s += path("M106,28 A38,38 0 0 1 106,88", None, WAVE, 3.4)
    s += path("M16,96 Q34,86 52,96 Q70,104 90,94", None, WAVE, 4.0)
    # 鱼形诱饵
    s += path("M24,64 Q38,54 52,64 Q38,76 24,64 Z", WAVE, INK, 3.2)
    s += poly([(26, 64), (14, 56), (16, 72)], WAVE, INK, 2.8)
    s += circle(42, 62, 2.6, INK, None, 0)
    s += circle(20, 38, 4, BONE, INK, 2.2)
    return s


def i_item_grapple():
    s = ""
    # 绳与拖钩
    s += path("M10,20 Q30,26 38,48 Q46,70 64,74", None, INK, 5.0)
    s += path("M10,20 Q30,26 38,48 Q46,70 64,74", None, BRASS, 2.4)
    # 三爪钩
    s += line(62, 72, 86, 96, INK, 8.0)
    s += line(62, 72, 86, 96, BONE, 3.6)
    s += path("M88,100 L64,108 L68,84", None, INK, 8.0)
    s += path("M88,100 L64,108 L68,84", None, BRASS, 4.0)
    s += path("M90,98 L114,78 L98,60", None, INK, 8.0)
    s += path("M90,98 L114,78 L98,60", None, BRASS, 4.0)
    s += circle(62, 72, 8, BRASS, INK, 3.4)
    # 被钩住的鱼
    s += path("M34,76 Q56,60 82,74 Q62,96 38,88 Z", WAVE, INK, 4.4)
    s += hatch("M34,76 Q56,60 82,74 Q62,96 38,88 Z", "hI", 0.28)
    s += poly([(36, 80), (18, 70), (22, 96)], WAVE, INK, 3.6)
    s += circle(64, 76, 3.6, BONE, INK, 2.0)
    s += path("M26,104 Q54,112 86,102 Q102,98 114,106", None, WAVE, 3.8)
    s += spark(102, 26, 9, 3, 4, CINNABAR, INK, 2.0, 0)
    return s


def i_item_moor():
    s = ""
    # 定海锚：重锚扎入浪中，链绷紧
    s += circle(64, 18, 10, None, BRASS, 5.2)
    s += line(64, 28, 64, 104, INK, 9.0)
    s += line(64, 28, 64, 104, BONE, 4.0)
    s += line(38, 44, 90, 44, INK, 8.0)
    s += line(38, 44, 90, 44, BRASS, 3.6)
    s += path("M18,66 Q22,104 64,106 Q106,104 110,66", None, INK, 10.0)
    s += path("M18,66 Q22,104 64,106 Q106,104 110,66", None, BONE, 4.0)
    s += poly([(10, 64), (26, 84), (36, 60)], BRASS, INK, 3.8)
    s += poly([(118, 64), (102, 84), (92, 60)], BRASS, INK, 3.8)
    # 链
    s += path("M64,14 Q82,8 94,18", None, BONE, 4.4, 'stroke-dasharray="6 5"')
    # 定海环
    s += path("M14,116 Q38,106 62,116 Q86,126 114,114", None, WAVE, 4.6)
    s += path("M30,98 Q42,92 54,100 M74,100 Q86,92 98,98", None, WAVE, 3.4)
    s += circle(34, 34, 4, BONE, INK, 2.2) + circle(96, 34, 4, BONE, INK, 2.2)
    return s


# ── 契约 3（js/contracts.js CONTRACT_ORDER: heavyTide / calmSea / sacrifice）──


def i_contract_heavytide():
    s = ""
    # 重潮契约：压顶巨浪 +  Brass 供物 + 小船
    wave = "M12,104 C18,56 44,24 78,22 C104,20 118,38 112,58 C104,52 96,56 94,68 C90,58 80,58 76,70 C70,60 60,62 58,76 L58,104 Z"
    s += path(wave, TIDE, INK, 5.4)
    s += hatch(wave, "hW", 0.75)
    s += path("M18,94 C26,58 48,36 78,32", None, WAVE, 5.0)
    s += path("M34,82 C40,62 54,46 74,42", None, BONE, 3.2, 'opacity="0.85"')
    # 浪尖铜冠
    s += poly([(78, 20), (86, 6), (94, 18), (102, 4), (110, 20), (102, 34), (86, 34)], BRASS, INK, 4.2)
    s += circle(94, 24, 4, CINNABAR, INK, 2.2)
    # 浪下小船
    s += path("M24,92 L58,92 L52,104 L30,104 Z", BRASS, INK, 3.8)
    s += line(40, 70, 40, 92, BONE, 3.4)
    s += path("M40,72 L54,84 L40,88 Z", BONE, INK, 2.8)
    # 遗物 / 危险
    s += circle(102, 78, 11, BRASS, INK, 3.8)
    s += star5(102, 78, 7, 3, BONE, INK, 2.0)
    s += spark(26, 34, 10, 3, 4, CINNABAR, INK, 2.2, 0)
    s += wave_band(114, 60, 120, 4, 3, WAVE, 3.6)
    return s


def i_contract_calmsea():
    s = ""
    # 静海契约：镜面海 + 封炮 + 月影
    s += path("M12,74 Q64,66 116,74", None, WAVE, 5.0)
    s += path("M18,90 Q64,84 110,90", None, WAVE, 4.0)
    s += path("M26,104 Q64,98 102,104", None, WAVE, 3.2)
    # 月与倒影
    s += path("M44,14 A22,22 0 1 0 64,52 A16,16 0 1 1 44,14 Z", BONE, INK, 4.4)
    s += path("M40,84 Q56,76 72,84", None, BONE, 3.4, 'opacity="0.8"')
    # 封炮：炮管 + 朱砂封条
    s += path("M68,50 L108,34 L116,48 L76,66 Z", TIDE, INK, 4.6)
    s += rect(104, 28, 16, 28, 4, BRASS, INK, 3.8, 'transform="rotate(-24 112 42)"')
    s += line(62, 76, 112, 42, CINNABAR, 8.0)
    s += line(62, 76, 112, 42, INK, 2.4)
    s += circle(60, 78, 6, BRASS, INK, 2.8)
    # 遗物堆
    s += circle(28, 50, 9, BRASS, INK, 3.2) + circle(42, 42, 7, BRASS, INK, 2.8)
    s += star5(34, 36, 5.5, 2.4, BONE, INK, 1.6)
    s += spark(98, 88, 8, 2.8, 4, BRASS, INK, 2.0, 0)
    return s


def i_contract_sacrifice():
    s = ""
    # 献祭契约：断下的船肋 + 黑潮火焰
    s += path("M14,104 Q36,88 62,96 Q88,104 116,92", None, WAVE, 5.0)
    # 断船肋
    rib = "M22,44 Q54,26 88,40 L96,76 Q64,92 30,78 Z"
    s += path(rib, TIDE, INK, 5.0)
    s += hatch(rib, "hI", 0.4)
    s += path("M22,44 Q54,26 88,40", None, BONE, 4.0)
    for x in (38, 54, 70):
        s += path(f"M{x},38 L{x + 2},82", None, BONE, 3.4)
    s += path("M84,50 L104,62 L88,72 L100,86", None, CINNABAR, 4.4)
    # 献出的火焰（船心）
    s += flame(64, 56, 1.25, CINNABAR, BRASS)
    s += circle(64, 78, 8, CINNABAR, INK, 3.4)
    s += circle(64, 78, 3, INK, None, 0)
    # 海潮吞没
    s += path("M48,96 Q64,84 80,96 Q94,106 112,98", None, WAVE, 4.0)
    s += spark(100, 32, 11, 3.4, 4, BRASS, INK, 2.2, 0)
    s += spark(26, 30, 8, 2.6, 4, CINNABAR, INK, 2.0, 0)
    return s


# ── 终局 5（BIOME_BOSSES）─────────────────────────────────────────────


def i_endgame_reef():
    s = ""
    # 珊瑚冠
    for d in (
        "M64,102 L64,42 M64,62 L38,34 M64,70 L24,52 M64,56 L48,22 M64,56 L80,22 M64,70 L104,52 M64,62 L90,34",
    ):
        pass
    branches = ["M64,104 L64,36", "M64,68 L40,38", "M64,76 L22,56", "M64,56 L48,24",
                "M64,56 L80,24", "M64,76 L106,56", "M64,68 L88,38"]
    for d in branches:
        s += path(d, None, INK, 12.0)
    for d in branches:
        s += path(d, None, WAVE, 6.0)
        s += path(d, None, BONE, 2.2, 'opacity="0.55"')
    # 枝端珊瑚眼
    for x, y in ((40, 38), (22, 56), (48, 24), (80, 24), (106, 56), (88, 38)):
        s += circle(x, y, 7, CINNABAR, INK, 3.0)
        s += circle(x, y, 2.6, INK, None, 0)
    # 中心礁壳核心
    shell = "M42,82 Q64,62 86,82 Q88,104 64,108 Q40,104 42,82 Z"
    s += path(shell, BRASS, INK, 4.6)
    s += circle(64, 88, 10, TIDE, INK, 3.2) + circle(64, 88, 4.5, BONE, INK, 2.0)
    s += wave_band(116, 12, 116, 4, 4)
    return s


def i_endgame_ice():
    s = ""
    # 冰海巨鲸（正面破冰）
    whale = "M20,102 C18,64 38,30 64,30 C90,30 110,64 108,102 C92,112 36,112 20,102 Z"
    s += path(whale, TIDE, INK, 5.2)
    s += hatch(whale, "hW", 0.65)
    # 下颌 / 腹
    s += path("M28,94 Q64,74 100,94 Q86,110 64,110 Q42,110 28,94 Z", BONE, INK, 3.4)
    # 眼
    s += ellipse(48, 60, 7, 5, BONE, INK, 2.8) + ellipse(80, 60, 7, 5, BONE, INK, 2.8)
    s += circle(48, 60, 2.8, CINNABAR, None, 0) + circle(80, 60, 2.8, CINNABAR, None, 0)
    # 喷气孔水柱
    s += path("M64,32 C64,22 54,20 52,12 M64,32 C64,20 76,18 78,10", None, BONE, 3.6)
    # 碎冰
    s += poly([(10, 92), (22, 76), (28, 94)], BONE, INK, 3.4)
    s += poly([(100, 92), (112, 74), (118, 94)], BONE, INK, 3.4)
    s += poly([(40, 108), (50, 96), (58, 110)], WAVE, INK, 3.0)
    return s


def i_endgame_village():
    s = ""
    # 燃烧高脚屋
    s += path("M16,106 L48,106 L48,84 L20,84 Z", TIDE, INK, 4.2)
    s += path("M22,84 L34,66 L46,84 Z", CINNABAR, INK, 3.8)
    s += line(26, 106, 26, 114, INK, 4.0) + line(42, 106, 42, 114, INK, 4.0)
    # 海妖（火里升起的面孔）
    face = "M58,40 C58,24 74,16 86,22 C98,28 102,44 96,60 C92,74 80,84 70,82 C60,80 56,68 58,58 Z"
    s += path(face, BONE, INK, 5.0)
    s += path("M62,54 C66,34 86,32 92,50 C96,64 80,74 70,72", None, WAVE, 3.2)
    s += ellipse(70, 46, 4.5, 3.4, INK, None, 0) + ellipse(86, 44, 4.5, 3.4, INK, None, 0)
    s += path("M72,62 Q80,70 88,60 Q82,82 72,82 Z", INK, INK, 2.2)
    # 火舌与火星
    s += flame(96, 84, 0.88, CINNABAR, BRASS)
    s += flame(44, 40, 0.7, CINNABAR, BRASS)
    s += spark(108, 32, 10, 3, 4, BRASS, INK, 2.0, 0)
    s += spark(28, 44, 8, 2.6, 4, BRASS, INK, 1.8, 0)
    s += wave_band(116, 8, 120, 4, 4)
    return s


def i_endgame_graveyard():
    s = ""
    # 缝合船骸（正面/斜）
    hull = "M14,74 L60,58 L108,64 L114,96 L84,112 L30,108 Z"
    s += path(hull, TIDE, INK, 5.2)
    s += hatch(hull, "hI", 0.4)
    # 断桅与破帆
    s += line(40, 60, 34, 14, BRASS, 5.0)
    s += path("M34,18 L62,26 L48,50 L38,42 Z", BONE, INK, 3.6)
    s += line(82, 62, 94, 22, BRASS, 4.4)
    # 铁链缝合
    s += path("M26,76 Q64,64 104,84", None, BONE, 6.0, 'stroke-dasharray="9 6"')
    s += path("M26,76 Q64,64 104,84", None, INK, 2.2)
    s += path("M38,98 Q72,86 104,100", None, BONE, 4.4, 'stroke-dasharray="7 6"')
    # 核心眼
    s += circle(66, 82, 14, BRASS, INK, 4.0)
    s += circle(66, 82, 7, CINNABAR, INK, 2.6)
    s += circle(66, 82, 2.5, INK, None, 0)
    # 船板钉
    for x, y in ((26, 90), (48, 100), (88, 104), (100, 92)):
        s += circle(x, y, 2.8, BONE, INK, 1.8)
    s += wave_band(116, 8, 120, 4, 4)
    return s


def i_endgame_trench():
    s = ""
    # 同心沟缘
    s += circle(64, 66, 46, None, WAVE, 5.4)
    s += circle(64, 66, 36, None, TIDE, 4.0)
    s += circle(64, 66, 36, None, WAVE, 2.6, 'stroke-dasharray="8 6"')
    # 喉口（齿）
    maw = "M64,34 C86,34 102,50 102,68 C102,90 84,106 64,106 C44,106 26,90 26,68 C26,50 42,34 64,34 Z"
    s += path(maw, TIDE, INK, 4.6)
    s += hatch(maw, "hW", 0.7)
    for i in range(8):
        a = math.radians(i * 45 + 22.5)
        x1 = 64 + 30 * math.cos(a)
        y1 = 68 + 28 * math.sin(a)
        x2 = 64 + 18 * math.cos(a)
        y2 = 68 + 17 * math.sin(a)
        s += line(round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1), BONE, 4.4)
    s += circle(64, 68, 10, CINNABAR, INK, 3.4)
    s += circle(64, 68, 4, INK, None, 0)
    # 落石
    s += poly([(14, 28), (24, 22), (28, 34), (18, 38)], BONE, INK, 2.8)
    s += poly([(100, 20), (112, 26), (106, 38), (96, 32)], BONE, INK, 2.8)
    s += wave_band(116, 10, 118, 4, 4)
    return s


# ── 异象 6（js/anomalies.js ANOMALY_ORDER 精确键位）──────────────────


def i_anomaly_reversetide():
    s = _badge_plate()
    # 逆潮：单向水流拖船推鱼
    s += path("M14,76 Q30,58 48,70 T84,70 T114,66", None, WAVE, 6.0)
    s += path("M14,96 Q32,80 50,90 T86,90 T114,86", None, TIDE, 5.0)
    s += path("M18,42 Q42,30 66,38", None, BONE, 4.0, 'opacity="0.8"')
    # 单向主箭头
    s += path("M22,58 L92,58", None, BRASS, 6.0)
    s += poly([(92, 48), (112, 58), (92, 68)], BRASS, INK, 3.4)
    # 被推的小船
    s += path("M38,62 L68,62 L62,74 L44,74 Z", TIDE, INK, 3.2)
    s += line(52, 40, 52, 62, BONE, 3.2)
    s += path("M52,42 L64,52 L52,56 Z", BONE, INK, 2.4)
    # 逆流鱼影
    s += path("M32,102 Q44,94 56,102 Q44,110 32,102 Z", BONE, INK, 2.6)
    s += poly([(34, 102), (24, 96), (25, 108)], BONE, INK, 2.2)
    s += path("M62,30 Q72,24 82,30", None, WAVE, 3.4)
    return s


def i_anomaly_thunderstorm():
    s = _badge_plate()
    # 雷暴：雷云 + 预警圈 + 落雷 + 圈中鱼
    s += path("M20,44 Q14,28 30,26 Q38,12 56,18 Q68,10 80,22 Q94,20 98,34 Q110,38 102,48 Z", TIDE, INK, 4.6)
    s += hatch("M20,44 Q14,28 30,26 Q38,12 56,18 Q68,10 80,22 Q94,20 98,34 Q110,38 102,48 Z", "hW", 0.7)
    # 预警圈
    s += circle(64, 76, 32, None, CINNABAR, 4.4, 'stroke-dasharray="9 7"')
    # 落雷
    s += poly([(56, 40), (74, 40), (64, 60), (76, 60), (54, 92), (62, 68), (50, 68)], BRASS, INK, 4.0)
    # 圈中鱼
    s += path("M76,84 Q90,74 102,84 Q90,94 76,84 Z", BONE, INK, 3.2)
    s += poly([(78, 84), (68, 78), (70, 90)], BONE, INK, 2.6)
    s += circle(94, 82, 2.4, INK, None, 0)
    s += path("M24,104 Q40,96 56,104", None, WAVE, 3.6)
    return s


def i_anomaly_bloodmoon():
    s = _badge_plate()
    # 血月：赤月当空 + 海面 + 被削弱的治疗
    s += circle(64, 48, 32, CINNABAR, INK, 5.0)
    s += path("M46,24 A32,32 0 0 1 92,64 A24,24 0 0 0 46,24 Z", TIDE, INK, 3.0, 'opacity="0.55"')
    s += hatch("M64,16 A32,32 0 1 1 40,70 A30,30 0 0 0 64,16 Z", "hI", 0.25)
    # 云带
    s += path("M24,42 Q40,34 56,42 M76,38 Q92,30 108,40", None, BONE, 3.8, 'opacity="0.8"')
    # 海面与倒影
    for y in (88, 100, 110):
        s += path(f"M18,{y} Q42,{y - 8} 64,{y} T112,{y}", None, WAVE, 4.0 if y == 88 else 3.2)
    # 治疗削弱：被斜杠划掉的十字
    s += line(78, 86, 102, 86, BONE, 5.0) + line(90, 76, 90, 98, BONE, 5.0)
    s += line(76, 100, 104, 74, CINNABAR, 5.4)
    s += circle(26, 92, 4.2, BONE, INK, 2.2)
    return s


def i_anomaly_fishrun():
    s = _badge_plate()
    # 鱼汛：成片鲱鱼涌成一股潮
    s += path("M14,96 Q32,82 50,92 T86,92 T114,84", None, WAVE, 4.6)
    fish_d = "M0,0 C10,-9 24,-8 32,0 C24,8 10,9 0,0 Z"
    def fish(cx, cy, sc, rot, fill):
        return g(path(fish_d, fill, INK, 3.0) + poly([(0, 0), (-9, -6), (-8, 6)], None, INK, 2.4) + circle(23, -1, 1.8, INK, None, 0),
                 f'transform="translate({cx} {cy}) rotate({rot}) scale({sc})"')
    s += fish(36, 46, 1.0, 18, WAVE)
    s += fish(74, 40, 0.92, 22, BONE)
    s += fish(98, 62, 1.0, 12, WAVE)
    s += fish(62, 68, 1.08, 8, BRASS)
    s += fish(34, 80, 0.9, 24, WAVE)
    s += fish(84, 86, 0.86, 16, BONE)
    s += path("M16,54 Q28,42 42,50", None, BONE, 3.2, 'opacity="0.75"')
    s += path("M78,24 Q92,16 104,26", None, BONE, 3.2, 'opacity="0.75"')
    return s


def i_anomaly_driftfog():
    s = _badge_plate()
    # 沉雾：层叠雾带 + 雾中亮起的灯塔 / 宝箱
    for i, (y, col, sw) in enumerate(((38, BONE, 6.4), (58, WAVE, 5.0), (78, BONE, 6.0), (98, WAVE, 4.6))):
        s += path(f"M14,{y} Q32,{y - 10} 50,{y} T86,{y} T116,{y}", None, col, sw)
        s += path(f"M14,{y} Q32,{y - 10} 50,{y} T86,{y} T116,{y}", None, INK, 1.8, 'opacity="0.55"')
    # 灯塔
    s += path("M38,86 L42,48 L56,48 L60,86 Z", TIDE, INK, 4.0)
    s += rect(40, 36, 18, 14, 3, BRASS, INK, 3.4)
    s += path("M36,36 L49,22 L62,36 Z", CINNABAR, INK, 3.2)
    s += line(30, 42, 16, 36, BRASS, 3.2) + line(68, 42, 82, 36, BRASS, 3.2)
    # 宝箱亮点
    s += rect(78, 58, 22, 16, 3, BRASS, INK, 3.4)
    s += line(89, 58, 89, 74, INK, 2.8) + circle(89, 66, 3.4, CINNABAR, INK, 2.0)
    s += spark(104, 32, 9, 3, 4, BRASS, INK, 2.0, 0)
    return s


def i_anomaly_goldtide():
    s = _badge_plate()
    # 金潮：金色鱼影 + 金箱 + 碎金反光
    s += path("M14,92 Q32,80 50,90 T88,90 T114,82", None, WAVE, 4.6)
    # 金箱
    s += rect(38, 54, 44, 32, 4, BRASS, INK, 4.4)
    s += path("M38,62 L82,62 L82,70 L38,70 Z", TIDE, INK, 2.8)
    s += line(60, 54, 60, 86, INK, 3.2)
    s += circle(60, 70, 5, CINNABAR, INK, 2.4)
    s += rect(54, 46, 12, 12, 3, BONE, INK, 2.8)
    # 宝藏鱼
    s += path("M62,96 Q78,86 94,96 Q78,106 62,96 Z", BRASS, INK, 3.2)
    s += poly([(64, 96), (52, 90), (54, 102)], BRASS, INK, 2.6)
    # 金闪
    s += spark(28, 34, 12, 3.6, 4, BRASS, INK, 2.4, 0)
    s += spark(96, 26, 9, 3, 4, BONE, INK, 2.0, 0)
    s += line(18, 54, 32, 50, BRASS, 3.2) + line(98, 46, 112, 48, BRASS, 3.2)
    return s


# ── 地图 5（MAPS）─────────────────────────────────────────────────────


def _map_base():
    # 海图方牌：深海底 + 双线边框 + 左上光
    s = plate(cut=18, fill=TIDE, inset=5, sw=4.6)
    s += path("M24,28 L52,24 L52,44 L24,48 Z", None, WAVE, 2.6, 'opacity="0.55"')
    s += path("M24,28 L24,48", None, BRASS, 3.0)
    return s


def i_map_lagoon():
    s = _map_base()
    # 环礁，一处缺口
    s += path("M34,44 C58,26 98,36 102,62 C106,88 78,106 52,98 C34,92 30,76 38,68", None, WAVE, 8.0)
    s += path("M34,44 C58,26 98,36 102,62 C106,88 78,106 52,98 C34,92 30,76 38,68", None, INK, 2.4)
    for x, y in ((42, 42), (64, 34), (86, 42), (98, 60), (90, 84), (68, 96), (46, 88)):
        s += circle(x, y, 4.6, BRASS, INK, 2.2)
    # 缺口与向内洋流
    s += path("M42,64 Q50,56 58,60", None, BONE, 3.0)
    s += poly([(56, 62), (72, 58), (68, 74)], CINNABAR, INK, 2.8)
    s += path("M58,78 Q64,70 72,72", None, WAVE, 2.8)
    return s


def i_map_strait():
    s = _map_base()
    # 两侧冰崖
    s += poly([(16, 96), (22, 34), (48, 42), (44, 82), (34, 102)], BONE, INK, 4.4)
    s += poly([(112, 96), (106, 30), (82, 40), (84, 82), (94, 102)], BONE, INK, 4.4)
    s += hatch("M16,96 L22,34 L48,42 L44,82 L34,102 Z", "hB", 0.35)
    # 峡道浮冰
    s += path("M52,90 Q58,56 70,46 Q78,40 82,48", None, WAVE, 5.0)
    s += poly([(56, 68), (68, 62), (72, 76), (60, 80)], WAVE, INK, 2.8)
    s += poly([(60, 40), (70, 32), (76, 44), (66, 50)], BONE, INK, 2.6)
    # 冰下灯光
    s += circle(64, 90, 6, BRASS, INK, 2.6)
    s += line(64, 80, 64, 90, BRASS, 2.6)
    return s


def i_map_isles():
    s = _map_base()
    # 浅滩水纹
    for y in (84, 96, 106):
        s += path(f"M16,{y} Q34,{y - 7} 52,{y} T88,{y} T114,{y}", None, WAVE, 3.2)
    # 高脚屋两间
    for x, y, w in ((28, 50, 34), (72, 40, 38)):
        s += path(f"M{x},{y + 22} L{x + w},{y + 22} L{x + w - 6},{y} L{x + 6},{y} Z", TIDE, INK, 3.6)
        s += path(f"M{x + 2},{y} L{x + w / 2},{y - 16} L{x + w - 2},{y} Z", CINNABAR, INK, 3.2)
        s += line(x + 8, y + 22, x + 8, y + 44, INK, 3.4)
        s += line(x + w - 8, y + 22, x + w - 8, y + 44, INK, 3.4)
        # 窗灯
        s += rect(x + w * 0.38, y + 7, 10, 9, 1, BRASS, INK, 2.2)
    # 火光
    s += flame(62, 66, 0.6, CINNABAR, BRASS)
    return s


def i_map_abyss():
    s = _map_base()
    # 浑水纹
    for y in (32, 44):
        s += path(f"M20,{y} Q40,{y - 6} 60,{y} T100,{y}", None, WAVE, 2.8, 'opacity="0.7"')
    # 倾斜沉船
    ship = "M26,88 L70,58 L100,62 L106,84 L82,102 L34,102 Z"
    s += path(ship, BONE, INK, 4.4)
    s += hatch(ship, "hI", 0.35)
    s += line(48, 68, 42, 38, BRASS, 4.0)
    s += path("M42,44 L62,50 L52,64 Z", TIDE, INK, 3.2)
    s += line(78, 62, 86, 34, BRASS, 3.6)
    # 断板
    s += path("M18,64 L34,58 L38,68 L22,74 Z", TIDE, INK, 2.8)
    s += path("M96,100 Q108,92 116,98", None, WAVE, 3.0)
    s += circle(62, 82, 5, CINNABAR, INK, 2.4)
    return s


def i_map_vortex():
    s = _map_base()
    # 同心断崖
    for r, col, sw in ((42, WAVE, 3.4), (32, WAVE, 3.8), (22, BRASS, 4.0)):
        s += path(f"M{64 - r},{64} A{r},{r} 0 1 1 {64 + r},64", None, col, sw, 'stroke-dasharray="20 9"')
    # 中心漩涡
    s += path("M64,48 C78,48 88,58 86,70 C84,84 68,90 56,84 C46,78 46,64 56,60 C62,58 70,62 70,68", None, BONE, 3.6)
    s += circle(64, 66, 7, CINNABAR, INK, 2.6)
    # 落石
    for x, y in ((28, 32), (96, 40), (30, 98), (98, 98)):
        s += poly([(x - 5, y + 4), (x, y - 5), (x + 6, y + 2), (x + 2, y + 7)], BONE, INK, 2.2)
    return s


# ── 模式 6 ────────────────────────────────────────────────────────────


def i_mode_story():
    s = _badge_plate()
    # 海图卷轴 + 航线
    s += path("M22,38 Q44,30 64,38 Q84,46 106,36 L104,88 Q84,98 64,90 Q44,82 22,90 Z", BONE, INK, 4.6)
    s += path("M22,38 L22,90 M106,36 L104,88", None, TIDE, 4.0)
    s += path("M32,76 C40,56 54,68 64,52 C74,36 86,56 96,44", None, TIDE, 3.4, 'stroke-dasharray="4 7"')
    s += circle(32, 76, 4.4, BRASS, INK, 2.2)
    s += poly([(90, 38), (102, 42), (96, 54), (86, 50)], CINNABAR, INK, 2.6)
    s += line(50, 88, 62, 78, INK, 2.4)
    return s


def i_mode_coop():
    s = _badge_plate()
    s += wave_band(104, 12, 116, 3.5, 4, WAVE, 3.0)
    # 两艘船 + 缆绳
    for x, col in ((34, WAVE), (90, BRASS)):
        s += path(f"M{x - 16},82 L{x + 16},82 L{x + 10},96 L{x - 10},96 Z", TIDE, INK, 3.8)
        s += line(x, 44, x, 82, BONE, 3.8)
        s += path(f"M{x},46 L{x + 14},64 L{x},70 Z", col, INK, 3.0)
    s += path("M50,76 Q62,56 74,76", None, BONE, 3.4, 'stroke-dasharray="5 5"')
    s += circle(62, 58, 4.4, CINNABAR, INK, 2.2)
    return s


def i_mode_endless():
    s = _badge_plate()
    # 无穷环（浪与航迹）
    s += path("M64,64 C46,34 16,38 18,64 C20,90 48,94 64,64 C80,34 108,38 106,64 C104,90 76,94 64,64", None, WAVE, 6.0)
    s += path("M64,64 C52,48 34,50 34,64 C34,78 52,80 64,64 C76,48 94,50 94,64 C94,78 76,80 64,64", None, BRASS, 3.6)
    # 小帆船
    s += path("M52,64 L76,64 L70,78 L58,78 Z", TIDE, INK, 3.4)
    s += line(64, 44, 64, 70, BONE, 3.4)
    s += path("M64,44 L76,58 L64,62 Z", CINNABAR, INK, 2.6)
    return s


def i_mode_no_supply():
    s = _badge_plate()
    # 空箱
    box = "M34,56 L94,56 L90,98 L38,98 Z"
    s += path(box, TIDE, INK, 4.6)
    s += path("M34,56 L48,80 M94,56 L80,80", None, BRASS, 3.6)
    s += line(64, 70, 64, 92, INK, 3.0)
    # 禁行斜杠
    s += line(22, 102, 106, 28, CINNABAR, 8.0)
    s += line(22, 102, 106, 28, INK, 2.4)
    # 空钩
    s += path("M64,22 L64,52 Q64,62 74,62", None, BONE, 4.0)
    return s


def i_mode_bare_hull():
    s = _badge_plate()
    # 裸露船肋
    s += path("M26,44 Q64,30 102,44 L92,92 Q64,108 36,92 Z", None, BONE, 4.0)
    for x in (40, 52, 64, 76, 88):
        y = 46 + abs(64 - x) * 0.12
        s += path(f"M{x},{y} L{round(64 + (x - 64) * 0.78, 1)},94", None, WAVE, 4.2)
    s += path("M26,44 Q36,62 34,86 M102,44 Q92,62 94,86", None, TIDE, 5.0)
    # 裂口
    s += path("M58,54 L66,64 L58,72 L68,84", None, CINNABAR, 4.4)
    s += path("M24,102 Q44,94 64,102 Q84,110 106,100", None, WAVE, 3.4)
    return s


def i_mode_pvp():
    s = _badge_plate()
    # 竞技场环
    s += circle(64, 66, 40, None, BRASS, 4.4)
    s += circle(64, 66, 40, None, INK, 1.6, 'stroke-dasharray="4 8"')
    # 交叉双炮 / 双剑
    for sgn in (-1, 1):
        s += line(64 - 30 * sgn, 38, 64 + 30 * sgn, 94, BONE, 7.0)
        s += line(64 - 30 * sgn, 38, 64 + 30 * sgn, 94, INK, 2.2)
        s += poly([(64 - 32 * sgn, 30), (64 - 22 * sgn, 40), (64 - 30 * sgn, 46)], BRASS, INK, 2.8)
        s += path(f"M{64 - 16 * sgn},84 L{64 - 30 * sgn},94", None, CINNABAR, 5.0)
    # 中央盾
    s += poly([(64, 50), (78, 58), (76, 78), (64, 88), (52, 78), (50, 58)], TIDE, INK, 3.4)
    s += circle(64, 68, 5, CINNABAR, INK, 2.2)
    return s


def i_mode_boss_rush():
    s = _badge_plate(CINNABAR)
    # 海王试炼：五尖王冠 + 巨口獠牙 + 五颗试炼珠
    skull = "M36,62 C36,36 48,22 64,22 C80,22 92,36 92,62 C92,80 84,92 76,98 L52,98 C44,92 36,80 36,62 Z"
    s += path(skull, BONE, INK, 5.0)
    # 王冠
    crown = "M34,52 L26,20 L44,34 L54,12 L64,30 L74,12 L84,34 L102,20 L94,52 Z"
    s += path(crown, BRASS, INK, 4.6)
    for x, y in ((26, 20), (54, 12), (74, 12), (102, 20)):
        s += circle(x, y, 4.4, CINNABAR, INK, 2.2)
    # 眼与獠牙
    s += poly([(46, 66), (58, 60), (58, 76)], INK, None, 0)
    s += poly([(82, 66), (70, 60), (70, 76)], INK, None, 0)
    s += line(54, 88, 54, 108, INK, 4.4) + line(64, 88, 64, 112, INK, 4.4) + line(74, 88, 74, 108, INK, 4.4)
    s += path("M28,100 Q64,112 100,100", None, WAVE, 3.8)
    return s


def i_mode_daily_tide():
    s = _badge_plate()
    # 每日潮汐：半日半月 + 潮汐 + 日历环
    s += circle(64, 60, 40, None, BRASS, 4.6, 'stroke-dasharray="10 8"')
    # 左半日
    s += path("M64,22 A28,28 0 0 0 64,78 Z", BRASS, INK, 4.6)
    for a in range(-120, -40, 25):
        import math
        aa = math.radians(a)
        s += line(round(64 + 22 * math.cos(aa), 1), round(56 + 22 * math.sin(aa), 1),
                  round(64 + 32 * math.cos(aa), 1), round(56 + 32 * math.sin(aa), 1), INK, 2.8)
    # 右半月
    s += path("M64,26 A26,26 0 1 1 64,78 A20,20 0 1 0 64,26 Z", BONE, INK, 4.4)
    # 潮汐波
    s += path("M16,96 Q34,84 52,94 T88,94 T114,86", None, WAVE, 5.0)
    s += path("M22,108 Q40,98 58,106 T94,106 T116,100", None, WAVE, 3.6)
    s += spark(96, 34, 9, 3, 4, BONE, INK, 2.0, 0)
    return s


# ── 导航 12（透明底，粗剪影）──────────────────────────────────────────


def i_nav_home():
    s = wave_band(112, 12, 116, 4, 4)
    # 港口高脚屋 + 灯
    s += path("M24,64 L80,64 L72,48 L32,48 Z", TIDE, INK, 5.0)
    s += path("M22,64 L40,36 L58,64 Z", CINNABAR, INK, 4.6)
    s += line(34, 64, 34, 96, INK, 6.0) + line(70, 64, 70, 96, INK, 6.0)
    s += rect(44, 72, 16, 14, 2, BRASS, INK, 3.0)
    s += line(88, 26, 88, 102, BRASS, 4.6)
    s += path("M88,30 L112,40 L88,52 Z", BONE, INK, 3.6)
    return s


def i_nav_back():
    s = ""
    # 木刻回转箭头（向左）
    d = "M104,40 L62,40 L62,20 L16,64 L62,108 L62,88 L104,88 Z"
    s += path(d, WAVE, INK, 5.4)
    s += hatch(d, "hI", 0.3)
    s += path("M62,28 L28,64 L62,100", None, BONE, 3.2, 'opacity="0.9"')
    # 绳结
    s += circle(96, 40, 5, BRASS, INK, 2.6)
    s += circle(96, 88, 5, BRASS, INK, 2.6)
    s += line(88, 40, 88, 88, BRASS, 4.0)
    return s


def i_nav_close():
    s = ""
    # 交叉木桨
    s += line(24, 24, 104, 104, INK, 14.0)
    s += line(24, 24, 104, 104, CINNABAR, 7.0)
    s += line(104, 24, 24, 104, INK, 14.0)
    s += line(104, 24, 24, 104, CINNABAR, 7.0)
    # 桨叶
    s += ellipse(106, 106, 12, 6, BRASS, INK, 3.6, rot=45)
    s += ellipse(22, 106, 12, 6, BRASS, INK, 3.6, rot=-45)
    s += circle(64, 64, 8, BONE, INK, 3.6)
    return s


def i_nav_settings():
    s = ""
    # 铜齿轮 / 阀轮
    teeth = ""
    for i in range(8):
        a = math.radians(i * 45)
        x1 = 64 + 34 * math.cos(a)
        y1 = 64 + 34 * math.sin(a)
        x2 = 64 + 48 * math.cos(a)
        y2 = 64 + 48 * math.sin(a)
        teeth += line(round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1), BRASS, 13.0)
    s += teeth
    s += circle(64, 64, 34, BRASS, INK, 5.0)
    s += circle(64, 64, 34, 'url(#hI)', None, 0, 'opacity="0.35"')
    s += circle(64, 64, 20, TIDE, INK, 4.0)
    s += circle(64, 64, 10, BONE, INK, 3.0)
    for i in range(4):
        a = math.radians(i * 90 + 45)
        s += circle(round(64 + 27 * math.cos(a), 1), round(64 + 27 * math.sin(a), 1), 3.4, BONE, INK, 2.0)
    return s


def i_nav_codex():
    s = ""
    # 摊开的航海日志
    s += path("M14,30 Q38,20 64,34 Q90,20 114,30 L114,100 Q90,90 64,104 Q38,90 14,100 Z", BONE, INK, 5.2)
    s += path("M64,34 L64,104", None, INK, 4.0)
    s += path("M20,36 Q40,28 58,40 L58,94 Q40,84 20,92 Z", TIDE, INK, 2.8)
    s += path("M70,40 Q88,28 108,36 L108,92 Q88,84 70,94 Z", TIDE, INK, 2.8)
    # 左页鱼 + 右页罗盘
    s += path("M28,62 Q40,52 52,62 Q40,72 28,62 Z", BRASS, INK, 2.6)
    s += poly([(28, 62), (20, 56), (22, 68)], BRASS, INK, 2.2)
    s += circle(90, 62, 12, BONE, INK, 2.8)
    s += poly([(90, 52), (94, 62), (90, 72), (86, 62)], CINNABAR, INK, 2.0)
    s += line(74, 82, 104, 82, WAVE, 2.8)
    return s


def i_nav_dock():
    s = ""
    # 船坞吊臂与船
    s += line(24, 114, 110, 114, INK, 7.0)
    s += line(28, 114, 28, 20, BRASS, 6.0)
    s += line(28, 24, 100, 24, BRASS, 6.0)
    s += line(84, 24, 84, 56, INK, 3.6)
    s += path("M76,56 L92,56 L86,70 L82,70 Z", BONE, INK, 3.4)
    # 干船坞船体
    hull = "M28,86 L102,86 L92,108 L38,108 Z"
    s += path(hull, TIDE, INK, 5.0)
    s += hatch(hull, "hI", 0.4)
    s += path("M42,86 L48,62 L74,62 L80,86 Z", BONE, INK, 4.2)
    s += rect(52, 68, 16, 10, 2, BRASS, INK, 2.6)
    s += line(60, 62, 60, 40, BRASS, 4.0)
    s += path("M60,42 L82,52 L60,58 Z", CINNABAR, INK, 3.2)
    return s


def i_nav_map():
    s = ""
    # 折叠海图
    s += path("M14,30 L44,22 L84,32 L114,24 L114,96 L84,106 L44,96 L14,104 Z", BONE, INK, 5.2)
    s += path("M44,22 L44,96 M84,32 L84,106", None, TIDE, 4.0)
    s += path("M20,76 Q36,52 54,66 Q72,80 90,54 Q100,40 108,48", None, WAVE, 4.0, 'stroke-dasharray="6 6"')
    s += poly([(96, 32), (110, 42), (100, 54), (88, 44)], CINNABAR, INK, 3.0)
    s += circle(28, 42, 4.6, BRASS, INK, 2.4)
    return s


def i_nav_start():
    s = ""
    # 起锚：锚 + 上箭头
    s += circle(64, 18, 9, None, BRASS, 5.0)
    s += line(64, 26, 64, 104, INK, 7.0)
    s += line(64, 26, 64, 104, BONE, 3.2)
    s += line(42, 42, 86, 42, INK, 7.0)
    s += line(42, 42, 86, 42, BRASS, 3.0)
    s += path("M24,68 Q26,102 64,104 Q102,102 104,68", None, INK, 8.0)
    s += path("M24,68 Q26,102 64,104 Q102,102 104,68", None, BONE, 3.2)
    s += poly([(18, 66), (30, 82), (38, 64)], BRASS, INK, 3.4)
    s += poly([(110, 66), (98, 82), (90, 64)], BRASS, INK, 3.4)
    # 上箭头
    s += poly([(98, 16), (114, 34), (104, 34), (104, 48), (92, 48), (92, 34), (82, 34)], WAVE, INK, 3.4)
    return s


def i_nav_pause():
    s = ""
    # 两根系缆桩
    for x in (36, 76):
        s += rect(x, 22, 22, 84, 5, TIDE, INK, 5.0)
        s += path(f"M{x - 5},38 Q{x + 11},30 {x + 27},38", None, BRASS, 5.0)
        s += path(f"M{x - 5},92 Q{x + 11},84 {x + 27},92", None, BRASS, 5.0)
        s += hatch(f"M{x},22 L{x + 12},22 L{x + 12},106 L{x},106 Z", "hW", 0.55)
    s += path("M30,32 L70,28 M58,96 L104,100", None, WAVE, 3.4)
    return s


def i_nav_retry():
    s = ""
    # 循环箭 + 浪
    s += path("M98,38 A42,42 0 1 0 102,80", None, BRASS, 7.0)
    s += path("M98,38 A42,42 0 1 0 102,80", None, INK, 2.6)
    s += poly([(88, 14), (114, 28), (96, 52)], BRASS, INK, 4.0)
    s += wave_band(88, 28, 98, 4, 3, WAVE, 4.0)
    s += path("M46,78 L78,78 L72,90 L52,90 Z", TIDE, INK, 3.6)
    s += line(62, 50, 62, 78, BONE, 3.6)
    s += path("M62,52 L80,64 L62,70 Z", CINNABAR, INK, 2.8)
    return s


def i_nav_share():
    s = ""
    # 信号旗 + 传播弧
    s += line(30, 12, 30, 116, INK, 6.0)
    s += line(30, 12, 30, 116, BRASS, 3.0)
    flag = "M36,20 L94,30 L36,54 Z"
    s += path(flag, CINNABAR, INK, 5.0)
    s += line(44, 32, 78, 36, BONE, 2.6)
    s += path("M58,34 L34,34 M58,42 L34,44", None, INK, 2.4)
    # 传播箭
    s += path("M66,68 A30,30 0 0 1 66,106", None, WAVE, 4.6)
    s += path("M78,56 A44,44 0 0 1 78,118", None, WAVE, 3.6)
    s += poly([(44, 98), (62, 86), (62, 110)], BRASS, INK, 3.2)
    return s


def i_nav_sound():
    s = ""
    # 船钟
    s += circle(64, 16, 7, None, BRASS, 4.6)
    bell = "M32,88 C32,52 42,38 64,38 C86,38 96,52 96,88 Z"
    s += path(bell, BRASS, INK, 5.2)
    s += hatch(bell, "hI", 0.3)
    s += path("M32,74 Q64,84 96,74", None, INK, 3.0)
    s += rect(46, 86, 36, 12, 4, TIDE, INK, 4.0)
    s += circle(64, 100, 7, CINNABAR, INK, 3.0)
    s += line(64, 30, 64, 38, INK, 4.0)
    # 声波
    s += path("M106,44 A28,28 0 0 1 106,84", None, WAVE, 4.4)
    s += path("M114,34 A40,40 0 0 1 114,94", None, WAVE, 3.4)
    s += path("M22,44 A28,28 0 0 0 22,84", None, WAVE, 3.4, 'opacity="0.8"')
    return s


# ── 状态 14（统一深色铜牌 + 高辨识符号）──────────────────────────────


def i_status_hull():
    s = _badge_plate()
    hull = "M18,54 L108,54 L96,92 Q64,108 32,92 Z"
    s += path(hull, WAVE, INK, 5.0)
    s += hatch(hull, "hI", 0.35)
    s += path("M18,54 L108,54 L104,66 L22,66 Z", BRASS, INK, 3.0)
    s += line(40, 68, 40, 98, INK, 2.6) + line(88, 68, 88, 98, INK, 2.6)
    # 修补十字
    s += line(58, 74, 70, 74, BONE, 5.0) + line(64, 68, 64, 80, BONE, 5.0)
    s += circle(32, 60, 3, BONE, INK, 1.8) + circle(96, 60, 3, BONE, INK, 1.8)
    return s


def i_status_burn():
    s = _badge_plate()
    s += flame(64, 66, 1.65, CINNABAR, BRASS)
    s += path("M28,100 Q64,90 100,100", None, BRASS, 4.0)
    s += spark(84, 38, 10, 3, 4, BRASS, INK, 2.0, 0)
    s += spark(36, 48, 8, 2.6, 4, BRASS, INK, 1.8, 0)
    return s


def i_status_wet():
    s = _badge_plate()
    drop = "M64,14 C84,40 96,54 96,70 C96,90 82,104 64,104 C46,104 32,90 32,70 C32,54 44,40 64,14 Z"
    s += path(drop, WAVE, INK, 5.2)
    s += hatch(drop, "hI", 0.28)
    s += glint("M48,66 Q46,78 54,88", BONE, 4.0, 0.9)
    s += path("M44,84 Q54,92 64,86 Q74,80 84,86", None, BONE, 3.0, 'opacity="0.8"')
    s += circle(78, 40, 5, BONE, INK, 2.2)
    return s


def i_status_shock():
    s = _badge_plate()
    # 电弧环
    s += path("M20,64 A44,44 0 0 1 108,64", None, WAVE, 4.0, 'stroke-dasharray="9 8"')
    s += path("M108,84 A44,44 0 0 1 20,84", None, WAVE, 4.0, 'stroke-dasharray="9 8"')
    # 主闪电
    s += poly([(72, 12), (38, 62), (58, 62), (44, 108), (92, 52), (68, 52), (90, 12)], BRASS, INK, 4.8)
    s += line(72, 28, 54, 54, BONE, 2.4)
    s += circle(36, 40, 4, WAVE, INK, 2.0) + circle(94, 92, 4, WAVE, INK, 2.0)
    return s


def i_status_chill():
    s = _badge_plate()
    for i in range(6):
        a = math.radians(i * 60 - 90)
        x2 = 64 + 40 * math.cos(a)
        y2 = 64 + 40 * math.sin(a)
        s += line(64, 64, round(x2, 1), round(y2, 1), WAVE, 5.0)
        bx = 64 + 24 * math.cos(a)
        by = 64 + 24 * math.sin(a)
        for da in (-36, 36):
            aa = a + math.radians(da)
            s += line(round(bx, 1), round(by, 1), round(bx + 13 * math.cos(aa), 1), round(by + 13 * math.sin(aa), 1), BONE, 3.2)
    s += poly([(64, 42), (78, 64), (64, 86), (50, 64)], BONE, INK, 3.8)
    s += poly([(64, 52), (70, 64), (64, 76), (58, 64)], TIDE, INK, 2.2)
    return s


def i_status_freeze():
    s = _badge_plate()
    # 冰封鱼
    block = "M22,30 L96,24 L106,88 L32,104 Z"
    s += path(block, BONE, INK, 5.0)
    s += path("M22,30 L96,24 L98,40 L24,46 Z", WAVE, INK, 2.6)
    s += hatch(block, "hB", 0.3)
    fish = "M36,66 Q54,50 76,64 Q58,82 36,66 Z"
    s += path(fish, TIDE, INK, 3.6)
    s += poly([(38, 66), (26, 56), (28, 76)], TIDE, INK, 3.0)
    s += circle(64, 64, 2.8, BONE, None, 0)
    s += path("M30,34 L42,44 M88,84 L100,94", None, WAVE, 3.0)
    return s


def i_status_oil():
    s = _badge_plate()
    # 油膜与油滴
    slick = "M16,84 C20,62 42,54 56,64 C66,48 94,52 102,70 C116,74 116,96 98,100 C78,112 40,110 24,100 C14,96 12,90 16,84 Z"
    s += path(slick, TIDE, INK, 5.0)
    s += hatch(slick, "hW", 0.75)
    s += path("M28,88 Q48,80 62,90 Q78,100 96,88", None, WAVE, 4.0)
    s += path("M36,74 Q52,68 64,76", None, BONE, 3.0, 'opacity="0.8"')
    # 油滴
    s += path("M54,32 C62,42 66,48 66,56 C66,66 58,70 52,66 C44,60 46,46 54,32 Z", BRASS, INK, 3.6)
    s += circle(82, 42, 6, BRASS, INK, 2.8)
    s += circle(34, 56, 4.4, BONE, INK, 2.2)
    return s


def i_status_shatter():
    s = _badge_plate()
    # 中央裂冰 + 四向碎片
    s += poly([(48, 44), (76, 38), (88, 64), (70, 84), (44, 78), (36, 60)], BONE, INK, 4.8)
    s += path("M60,42 L66,58 L56,66 L68,82", None, CINNABAR, 4.2)
    # 碎片
    for pts in (
        [(18, 34), (32, 26), (38, 40), (24, 48)],
        [(90, 26), (108, 32), (104, 48), (88, 42)],
        [(22, 88), (38, 84), (42, 100), (26, 104)],
        [(84, 88), (102, 80), (108, 96), (92, 106)],
    ):
        s += poly(pts, WAVE, INK, 3.2)
    s += spark(64, 62, 12, 3.4, 4, BRASS, INK, 2.2, 0)
    return s


def i_status_speed():
    s = _badge_plate()
    # 船首破浪 + 三道速度线
    hull = "M34,86 L94,86 L106,76 L96,96 L48,102 Z"
    s += path(hull, WAVE, INK, 4.6)
    s += line(66, 40, 66, 86, BONE, 4.4)
    s += path("M66,42 L92,64 L66,72 Z", BRASS, INK, 3.6)
    for i, x0 in enumerate((16, 22, 28)):
        s += line(x0, 52 + i * 14, x0 + 22, 52 + i * 14, BONE, 4.0 - i * 0.6)
    s += path("M24,106 Q50,98 78,106 Q96,112 112,102", None, WAVE, 4.0)
    return s


def i_status_combo():
    s = _badge_plate()
    # 三道上升斩痕 + 火花
    for i, (x, y0, y1) in enumerate(((38, 84, 52), (58, 92, 40), (78, 84, 30))):
        s += path(f"M{x},{y0} Q{x + 10},{y0 - 16} {x + 8},{y1}", None, INK, 11.0)
        s += path(f"M{x},{y0} Q{x + 10},{y0 - 16} {x + 8},{y1}", None, CINNABAR if i == 1 else BRASS, 5.2)
    s += spark(92, 32, 12, 3.6, 4, BONE, INK, 2.4, 0)
    s += spark(30, 38, 8, 2.6, 4, BRASS, INK, 1.8, 0)
    return s


def i_status_boss():
    s = _badge_plate(CINNABAR)
    # 海兽王冠 / 角
    skull = "M34,58 C34,34 48,22 64,22 C80,22 94,34 94,58 C94,74 82,86 76,92 L76,104 L52,104 L52,92 C46,86 34,74 34,58 Z"
    s += path(skull, BONE, INK, 5.0)
    # 角冠
    s += path("M36,42 L18,20 L32,54 Z", BRASS, INK, 3.8)
    s += path("M92,42 L110,20 L96,54 Z", BRASS, INK, 3.8)
    s += poly([(64, 14), (72, 30), (56, 30)], BRASS, INK, 3.2)
    # 眼与牙
    s += poly([(46, 58), (58, 54), (58, 66)], INK, None, 0)
    s += poly([(82, 58), (70, 54), (70, 66)], INK, None, 0)
    s += line(56, 84, 56, 98, INK, 3.4) + line(64, 84, 64, 98, INK, 3.4) + line(72, 84, 72, 98, INK, 3.4)
    return s


def i_status_timer():
    s = _badge_plate()
    glass = "M34,18 L94,18 L94,30 Q94,50 70,62 Q94,74 94,94 L94,106 L34,106 L34,94 Q34,74 58,62 Q34,50 34,30 Z"
    s += path(glass, BONE, INK, 5.0)
    s += path("M44,30 L84,30 Q80,46 64,54 Q48,46 44,30 Z", BRASS, INK, 2.8)
    s += path("M44,96 Q50,78 64,78 Q78,78 84,96 Z", BRASS, INK, 2.8)
    s += line(64, 54, 64, 82, CINNABAR, 3.6)
    s += rect(26, 10, 76, 12, 3, TIDE, INK, 3.8)
    s += rect(26, 102, 76, 12, 3, TIDE, INK, 3.8)
    return s


def i_status_score():
    s = _badge_plate()
    # 铜币 + 浪纹
    s += circle(64, 64, 42, BRASS, INK, 5.4)
    s += circle(64, 64, 34, None, INK, 3.0, 'stroke-dasharray="6 6"')
    s += circle(64, 64, 28, TIDE, INK, 3.4)
    s += star5(64, 62, 18, 7.5, BONE, INK, 2.8)
    s += path("M40,88 Q52,80 64,88 Q76,96 88,88", None, WAVE, 3.8)
    # 顶部穿孔
    s += circle(64, 24, 6, TIDE, INK, 3.0)
    return s


def i_status_guard():
    s = _badge_plate()
    shield = "M64,16 L102,28 L98,70 Q92,94 64,112 Q36,94 30,70 L26,28 Z"
    s += path(shield, WAVE, INK, 5.4)
    s += hatch(shield, "hI", 0.35)
    s += path("M64,28 L90,36 L86,68 Q82,84 64,96 Q46,84 42,68 L38,36 Z", None, BRASS, 4.0)
    s += path("M64,40 L78,46 L75,68 Q72,78 64,86 Q56,78 53,68 L50,46 Z", TIDE, INK, 2.8)
    s += path("M64,48 L64,78 M54,60 L64,54 L74,60", None, BONE, 3.4)
    s += circle(64, 46, 4, CINNABAR, INK, 2.0)
    return s


def i_status_poison():
    s = _badge_plate()
    # 中毒：毒滴 + 骷髅刻痕 + 气泡
    drop = "M64,12 C82,38 92,52 92,68 C92,88 80,102 64,102 C48,102 36,88 36,68 C36,52 46,38 64,12 Z"
    s += path(drop, WAVE, INK, 5.2)
    s += hatch(drop, "hI", 0.3)
    skull = "M46,70 Q46,50 64,50 Q82,50 82,70 Q82,82 74,86 L72,96 L56,96 L54,86 Q46,82 46,70 Z"
    s += path(skull, BONE, INK, 3.8)
    s += circle(56, 68, 3.6, INK, None, 0) + circle(72, 68, 3.6, INK, None, 0)
    s += line(60, 82, 68, 82, INK, 2.8)
    s += circle(34, 40, 5, BONE, INK, 2.4) + circle(92, 48, 4, BONE, INK, 2.2) + circle(98, 66, 3, BONE, INK, 2.0)
    s += line(24, 94, 38, 88, CINNABAR, 3.8) + line(90, 94, 104, 88, CINNABAR, 3.8)
    return s


def i_status_ultimate():
    s = _badge_plate()
    # 风暴之眼：环形风暴 + 眼 + 放射雷芒
    s += path("M18,64 C18,36 38,18 64,18 C92,18 110,38 110,64 C110,92 88,110 64,110 C38,110 20,90 18,64 Z", None, WAVE, 4.4, 'stroke-dasharray="16 9"')
    s += path("M30,64 C30,46 44,32 64,32 C82,32 96,46 96,64 C96,82 82,96 64,96 C46,96 32,82 30,64 Z", None, BRASS, 3.6)
    s += ellipse(64, 64, 24, 15, BONE, INK, 4.2)
    s += circle(64, 64, 8, CINNABAR, INK, 3.0)
    s += circle(64, 64, 3, INK, None, 0)
    for a in (-90, -45, 0, 45, 90, 135, 180, 225):
        import math
        aa = math.radians(a)
        s += line(round(64 + 43 * math.cos(aa), 1), round(64 + 43 * math.sin(aa), 1),
                  round(64 + 52 * math.cos(aa), 1), round(64 + 52 * math.sin(aa), 1), BRASS, 4.0)
    return s


# ── 导出表 ────────────────────────────────────────────────────────────

ITEMS = [
    ("repair", "修理包", i_item_repair),
    ("raft", "救生筏", i_item_raft),
    ("ghost", "幽灵帆", i_item_ghost),
    ("sail", "顺风旗", i_item_sail),
    ("powder", "超载火药", i_item_powder),
    ("vortex", "漩涡瓶", i_item_vortex),
    ("horn", "海怪号角", i_item_horn),
    ("stasis", "静滞网", i_item_stasis),
    ("recon", "海鸟侦察", i_item_recon),
    ("light", "雾中灯塔", i_item_light),
    ("cloak", "海藻斗篷", i_item_cloak),
    ("tar", "焦油罐", i_item_tar),
    ("bell", "声饵铃", i_item_bell),
    ("grapple", "拖钩索", i_item_grapple),
    ("moor", "定海锚", i_item_moor),
]

CONTRACTS = [
    ("heavyTide", "重潮契约", i_contract_heavytide),
    ("calmSea", "静海契约", i_contract_calmsea),
    ("sacrifice", "献祭契约", i_contract_sacrifice),
]

ENDGAMES = [
    ("reef", "终局 · 珊瑚礁母", i_endgame_reef),
    ("ice", "终局 · 冰海巨鲸", i_endgame_ice),
    ("village", "终局 · 焚村海妖", i_endgame_village),
    ("graveyard", "终局 · 沉船缝合怪", i_endgame_graveyard),
    ("trench", "终局 · 裂谷之喉", i_endgame_trench),
]

ANOMALIES = [
    ("reverseTide", "异象 · 逆潮", i_anomaly_reversetide),
    ("thunderstorm", "异象 · 雷暴", i_anomaly_thunderstorm),
    ("bloodMoon", "异象 · 血月", i_anomaly_bloodmoon),
    ("fishRun", "异象 · 鱼汛", i_anomaly_fishrun),
    ("driftFog", "异象 · 沉雾", i_anomaly_driftfog),
    ("goldTide", "异象 · 金潮", i_anomaly_goldtide),
]

MAPS = [
    ("lagoon", "海图 · 珊瑚礁湖", i_map_lagoon),
    ("strait", "海图 · 冰裂海峡", i_map_strait),
    ("isles", "海图 · 渔村浅滩", i_map_isles),
    ("abyss", "海图 · 沉船墓场", i_map_abyss),
    ("vortex", "海图 · 深渊裂谷", i_map_vortex),
]

MODES = [
    ("story", "模式 · 剧情航程", i_mode_story),
    ("coop", "模式 · 同屏双人", i_mode_coop),
    ("endless", "模式 · 无尽航行", i_mode_endless),
    ("no_supply", "模式 · 断粮航线", i_mode_no_supply),
    ("bare_hull", "模式 · 残躯试航", i_mode_bare_hull),
    ("boss_rush", "模式 · 海王试炼", i_mode_boss_rush),
    ("daily_tide", "模式 · 每日潮汐", i_mode_daily_tide),
    ("pvp", "模式 · 竞技场", i_mode_pvp),
]

NAV = [
    ("home", "导航 · 回港", i_nav_home),
    ("back", "导航 · 返回", i_nav_back),
    ("close", "导航 · 关闭", i_nav_close),
    ("settings", "导航 · 设置", i_nav_settings),
    ("codex", "导航 · 图鉴", i_nav_codex),
    ("dock", "导航 · 船坞", i_nav_dock),
    ("map", "导航 · 海图", i_nav_map),
    ("start", "导航 · 起锚", i_nav_start),
    ("pause", "导航 · 暂停", i_nav_pause),
    ("retry", "导航 · 再来", i_nav_retry),
    ("share", "导航 · 分享", i_nav_share),
    ("sound", "导航 · 声音", i_nav_sound),
]

STATUS = [
    ("hull", "状态 · 船体", i_status_hull),
    ("burn", "状态 · 燃烧", i_status_burn),
    ("wet", "状态 · 湿身", i_status_wet),
    ("shock", "状态 · 感电", i_status_shock),
    ("chill", "状态 · 寒意", i_status_chill),
    ("freeze", "状态 · 冻结", i_status_freeze),
    ("oil", "状态 · 油污", i_status_oil),
    ("shatter", "状态 · 碎裂", i_status_shatter),
    ("poison", "状态 · 中毒", i_status_poison),
    ("speed", "状态 · 航速", i_status_speed),
    ("combo", "状态 · 连杀", i_status_combo),
    ("boss", "状态 · 终局", i_status_boss),
    ("timer", "状态 · 计时", i_status_timer),
    ("score", "状态 · 分数", i_status_score),
    ("guard", "状态 · 护盾", i_status_guard),
    ("ultimate", "状态 · 风暴之眼", i_status_ultimate),
]
