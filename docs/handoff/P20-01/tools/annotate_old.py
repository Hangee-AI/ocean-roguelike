#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-01 旧界面问题标注图：把基线截图扩成 左图 + 右问题清单，输出到 docs/art/P20/。"""
from PIL import Image, ImageDraw, ImageFont
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / "docs" / "art" / "P20"
OUT.mkdir(parents=True, exist_ok=True)
SRC = pathlib.Path("/workspace/before")
FONT_B = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
FONT_R = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"

INK = (6, 22, 27)
PAPER = (232, 220, 195)
BRASS = (217, 164, 65)
CINN = (201, 75, 58)
BONE = (240, 230, 210)

def font(path, size):
    return ImageFont.truetype(path, size)

CASES = {
    "menu": {
        "file": "before_menu_390x844.png",
        "title": "旧主菜单问题标注",
        "issues": [
            ((14, 200, 376, 440), "旧深绿半透明面板 + 铜绿描边：重色叠重色，信息与背景粘连"),
            ((14, 445, 376, 750), "底部控制台与卡片层叠三层边框，主次按钮同权重"),
            ((14, 795, 200, 838), "开发用文字「preview · 拖动=摇杆」混进画面"),
            ((24, 96, 300, 168), "旧字体/无手记纸墨语言，标题缺朱砂印与黄铜扣"),
        ],
        "replace": "替换：旧纸 PaperCard + 墨字 + 朱砂印 + 黄铜扣；一屏仅一枚黄铜主按钮；开发文字已删除。",
    },
    "levelup": {
        "file": "before_levelup_390x844.png",
        "title": "旧升级三选问题标注",
        "issues": [
            ((14, 236, 376, 372), "深绿卡片 + 圆形光环里的位图图标（圆团图标），进化卡三张完全同色"),
            ((190, 366, 370, 396), "协同提示用旧深绿小框，和卡底混成一层"),
            ((110, 700, 280, 742), "重抽按钮像缺省按钮，无明确主/次层级"),
            ((60, 96, 330, 160), "标题/副标题无纸墨层次，旧字体在窄屏发糊"),
        ],
        "replace": "替换：旧纸卡 PaperCard + 墨字；6 个 SVG 木刻/铜版画图标替换旧位图；进化用朱砂「进化」方印；重抽降级为描边次按钮。",
    },
    "hud": {
        "file": "before_hud_390x844.png",
        "title": "旧战斗 HUD 问题标注",
        "issues": [
            ((14, 16, 250, 80), "血条/经验条是旧铜绿实条，无黄铜刻度与铆接感"),
            ((240, 40, 376, 116), "右上信息板是旧深绿半透明矩形，文字压在亮水面上发虚"),
            ((14, 208, 220, 300), "构筑条/道具槽混用旧位图图标，浅色圆团与圆环难分"),
            ((14, 790, 200, 838), "开发用文字「preview · 拖动=摇杆」"),
        ],
        "replace": "替换：墨底黄铜刻度牌（GaugeBar + 角钉 + 刻度）；道具/构筑改木刻线描或单字方章；预警用朱砂+形状+文字三重冗余。",
    },
}

def wrap(draw, text, f, maxW):
    lines, cur = [], ""
    for ch in text:
        if draw.textlength(cur + ch, font=f) > maxW and cur:
            lines.append(cur); cur = ch
        else:
            cur += ch
    if cur: lines.append(cur)
    return lines

for key, cfg in CASES.items():
    src = Image.open(SRC / cfg["file"]).convert("RGB")
    sw, sh = src.size
    legendW = 430
    canvas = Image.new("RGB", (sw + legendW + 24, sh), INK)
    canvas.paste(src, (0, 0))
    d = ImageDraw.Draw(canvas, "RGBA")
    # 右侧说明板
    d.rectangle([sw + 8, 8, sw + legendW + 8, sh - 8], fill=(232, 220, 195))
    d.rectangle([sw + 8, 8, sw + legendW + 8, 72], fill=(201, 75, 58))
    d.text((sw + 24, 20), "P20-01 · 旧界面问题", font=font(FONT_B, 22), fill=(240, 230, 210))
    d.text((sw + 24, 48), "基线 p19-rc1（09c3b8a）· 390×844", font=font(FONT_R, 13), fill=(240, 230, 210))
    y = 92
    for i, (box, text) in enumerate(cfg["issues"], 1):
        b = box
        d.rectangle(b, outline=CINN, width=3)
        # 编号圆章
        bx, by = b[0], b[1]
        d.ellipse([bx - 13, by - 13, bx + 13, by + 13], fill=CINN, outline=(240, 230, 210), width=2)
        d.text((bx - 5, by - 11), str(i), font=font(FONT_B, 16), fill=(240, 230, 210))
        # 说明
        d.ellipse([sw + 22, y + 4, sw + 46, y + 28], fill=CINN)
        d.text((sw + 29, y + 5), str(i), font=font(FONT_B, 14), fill=(240, 230, 210))
        lines = wrap(d, text, font(FONT_R, 15), legendW - 70)
        for ln in lines:
            d.text((sw + 54, y + 4), ln, font=font(FONT_R, 15), fill=(27, 42, 43))
            y += 22
        y += 18
    y += 8
    lines = wrap(d, cfg["replace"], font(FONT_B, 14), legendW - 44)
    d.rounded_rectangle([sw + 20, y - 6, sw + legendW - 4, y + len(lines) * 22 + 14], radius=6, fill=(217, 164, 65, 70), outline=BRASS, width=1)
    for ln in lines:
        d.text((sw + 30, y), ln, font=font(FONT_B, 14), fill=(27, 42, 43))
        y += 22
    out = OUT / f"old-{key}-issues.png"
    canvas.save(out)
    print("saved", out)
