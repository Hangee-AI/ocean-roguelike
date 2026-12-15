#!/usr/bin/env python3
"""Render B1-8 internal layout previews from existing keyart and real game frames.

Requirements: Pillow, Noto Sans/Serif CJK. No game runtime files are modified.
This is a documentation/evidence utility, not part of the mini-game package.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

ROOT = Path(__file__).resolve().parents[5]
PKG = Path(__file__).resolve().parents[1]
SHOTS = PKG / "screenshots"
COVERS = PKG / "covers"
ANIM = PKG / "animatics"
COVERS.mkdir(exist_ok=True)
ANIM.mkdir(exist_ok=True)

SANS = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
SERIF = "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"
FONT_INDEX_SC = 2
GOLD = (232, 195, 126)
PALE = (218, 239, 239)
MUTED = (151, 181, 184)
DARK = (5, 15, 20)


def font(size, serif=False):
    return ImageFont.truetype(SERIF if serif else SANS, size, index=FONT_INDEX_SC)


def text(draw, xy, s, size, fill=PALE, serif=False, anchor="la", stroke=0, stroke_fill=DARK):
    draw.text(xy, s, font=font(size, serif), fill=fill, anchor=anchor,
              stroke_width=stroke, stroke_fill=stroke_fill)


def cover_bg(w, h, source):
    src = Image.open(source).convert("RGB")
    scale = max(w / src.width, h / src.height)
    bg = src.resize((round(src.width * scale), round(src.height * scale)), Image.Resampling.LANCZOS)
    left = (bg.width - w) // 2
    top = (bg.height - h) // 2
    bg = bg.crop((left, top, left + w, top + h))
    bg = ImageEnhance.Brightness(bg.filter(ImageFilter.GaussianBlur(28))).enhance(0.55)
    shade = Image.new("RGB", (w, h), DARK)
    bg = Image.blend(bg, shade, 0.38)
    return bg


def contain(im, box):
    x, y, w, h = box
    scale = min(w / im.width, h / im.height)
    nw, nh = round(im.width * scale), round(im.height * scale)
    return im.resize((nw, nh), Image.Resampling.LANCZOS), (x + (w - nw) // 2, y + (h - nh) // 2)


def mark_preview(im):
    d = ImageDraw.Draw(im, "RGBA")
    w, h = im.size
    pad = max(10, w // 45)
    fs = max(16, w // 42)
    label = "B1-8 内部样稿 · 非投放成片"
    f = font(fs)
    bb = d.textbbox((0, 0), label, font=f)
    tw = bb[2] - bb[0]
    d.rounded_rectangle((pad, pad, pad + tw + 2 * pad, pad + fs + 2 * pad), radius=8, fill=(4, 12, 16, 210))
    d.text((pad * 2, pad * 1.35), label, font=f, fill=(255, 211, 133, 255))
    return im


def brand(w, h, path):
    im = cover_bg(w, h, ROOT / "assets/keyart.jpg")
    d = ImageDraw.Draw(im, "RGBA")
    # Keep the ship and lighthouse in a wide central band.
    art = Image.open(ROOT / "assets/keyart.jpg").convert("RGB")
    art, pos = contain(art, (0, int(h * 0.25), w, int(h * 0.34)))
    im.paste(art, pos)
    d = ImageDraw.Draw(im, "RGBA")
    d.rectangle((0, int(h * 0.20), w, int(h * 0.29)), fill=(4, 13, 18, 145))
    d.rectangle((0, int(h * 0.55), w, h), fill=(4, 13, 18, 175))
    unit = w / 1080
    text(d, (w / 2, h * 0.105), "海上 ROGUELIKE 生存", round(30 * unit), GOLD, anchor="mm")
    text(d, (w / 2, h * 0.165), "怒潮孤帆", round(126 * unit), PALE, serif=True, anchor="mm", stroke=2)
    text(d, (w / 2, h * 0.64), "掌舵，活下去", round(72 * unit), PALE, serif=True, anchor="mm")
    d.line((w * 0.30, h * 0.695, w * 0.70, h * 0.695), fill=(190, 154, 91, 180), width=max(2, round(2 * unit)))
    text(d, (w / 2, h * 0.735), "升级三选一  ·  武器进化  ·  风暴撤离", round(29 * unit), MUTED, anchor="mm")
    text(d, (w / 2, h * 0.805), "你能撑到撤离吗？", round(39 * unit), GOLD, anchor="mm")
    text(d, (w / 2, h * 0.925), "开发版本画面 · 最终以正式体验版本为准", round(22 * unit), MUTED, anchor="mm")
    im = mark_preview(im)
    im.save(path)


def evolution(w, h, path):
    shot = SHOTS / "evolve-card-first-960x540.png"
    im = cover_bg(w, h, shot)
    d = ImageDraw.Draw(im, "RGBA")
    unit = w / 1080
    text(d, (w / 2, h * 0.09), "这局，走出自己的构筑", round(31 * unit), GOLD, anchor="mm")
    text(d, (w / 2, h * 0.16), "这门炮，进化了", round(91 * unit), PALE, serif=True, anchor="mm", stroke=2)
    art = Image.open(shot).convert("RGB")
    art, pos = contain(art, (int(w * 0.035), int(h * 0.235), int(w * 0.93), int(h * 0.38)))
    # Border and shadow for the actual game frame.
    x, y = pos
    d.rectangle((x - 4, y - 4, x + art.width + 4, y + art.height + 4), outline=(198, 164, 101, 190), width=max(2, round(2 * unit)))
    im.paste(art, pos)
    d = ImageDraw.Draw(im, "RGBA")
    d.rectangle((0, h * 0.65, w, h * 0.86), fill=(4, 13, 18, 180))
    text(d, (w / 2, h * 0.69), "三选一，搭出你的海上打法", round(43 * unit), PALE, anchor="mm")
    text(d, (w / 2, h * 0.745), "连环炮阵 · 真实对局进化卡", round(29 * unit), GOLD, anchor="mm")
    text(d, (w / 2, h * 0.795), "12 条进化路线", round(34 * unit), PALE, anchor="mm")
    text(d, (w / 2, h * 0.91), "拖舵走位 / 舷炮开火 / 撑到撤离", round(27 * unit), MUTED, anchor="mm")
    text(d, (w / 2, h * 0.955), "数量以最终版本图鉴为准", round(20 * unit), MUTED, anchor="mm")
    im = mark_preview(im)
    im.save(path)


def task_icon():
    w = h = 512
    src = ROOT / "assets/keyart.jpg"
    im = cover_bg(w, h, src)
    art = Image.open(src).convert("RGB")
    # Square crop centered on the ship (left-middle of keyart).
    crop = art.crop((250, 100, 1100, 620)).resize((512, 312), Image.Resampling.LANCZOS)
    im.paste(crop, (0, 105))
    d = ImageDraw.Draw(im, "RGBA")
    d.rectangle((0, 0, 512, 112), fill=(5, 16, 22, 210))
    d.rectangle((0, 388, 512, 512), fill=(5, 16, 22, 220))
    text(d, (256, 55), "怒潮孤帆", 64, PALE, serif=True, anchor="mm")
    text(d, (256, 438), "掌舵，活下去", 38, GOLD, serif=True, anchor="mm")
    text(d, (256, 482), "内部构图样稿", 20, MUTED, anchor="mm")
    im.save(COVERS / "task-icon-512_PREVIEW.png", optimize=True)


def task_shots():
    items = [
        ("opening-02s-960x540.png", "拖舵走位", "舷炮自动开火"),
        ("evolve-card-first-960x540.png", "金色进化卡", "凑出武器进化"),
        ("boss-recover-960x540.png", "迎战巨兽", "抓住力竭窗口"),
    ]
    for i, (shot, title, sub) in enumerate(items, 1):
        w, h = 312, 444
        im = cover_bg(w, h, SHOTS / shot)
        art = Image.open(SHOTS / shot).convert("RGB")
        art, pos = contain(art, (12, 104, 288, 190))
        im.paste(art, pos)
        d = ImageDraw.Draw(im, "RGBA")
        text(d, (156, 48), "怒潮孤帆", 37, PALE, serif=True, anchor="mm")
        text(d, (156, 86), title, 25, GOLD, anchor="mm")
        text(d, (156, 330), sub, 24, PALE, anchor="mm")
        text(d, (156, 382), "开发版本实机", 16, MUTED, anchor="mm")
        text(d, (156, 410), "内部样稿 · 待真机替换", 14, GOLD, anchor="mm")
        im.save(COVERS / f"task-{i:02d}-312x444_PREVIEW.png", optimize=True)


def animatic(name, duration, scenes):
    """scenes: (start,end,image,title,subtitle). Frames are generated at 12fps."""
    w, h, fps = 1080, 1920, 12
    outdir = ANIM / f"frames-{name}"
    outdir.mkdir(exist_ok=True)
    # Avoid stale frames from an earlier longer render.
    for old in outdir.glob("f*.jpg"):
        old.unlink()
    total = round(duration * fps)
    cache = {}
    for n in range(total):
        t = n / fps
        sc = next((s for s in scenes if s[0] <= t < s[1]), scenes[-1])
        _, _, shot, title, sub = sc
        key = (shot, title, sub)
        if key not in cache:
            im = cover_bg(w, h, SHOTS / shot)
            art = Image.open(SHOTS / shot).convert("RGB")
            art, pos = contain(art, (40, 530, 1000, 590))
            x, y = pos
            d0 = ImageDraw.Draw(im, "RGBA")
            d0.rectangle((x - 3, y - 3, x + art.width + 3, y + art.height + 3), outline=(198, 164, 101, 170), width=3)
            im.paste(art, pos)
            d = ImageDraw.Draw(im, "RGBA")
            d.rectangle((0, 210, w, 440), fill=(4, 13, 18, 175))
            # Wrap title manually at explicit newline; subtitles at lower safe area.
            lines = title.split("\n")
            yy = 275 if len(lines) > 1 else 320
            for line in lines:
                text(d, (w / 2, yy), line, 62 if len(line) < 13 else 53, PALE, serif=True, anchor="mm", stroke=2)
                yy += 82
            d.rectangle((0, 1210, w, 1400), fill=(4, 13, 18, 165))
            text(d, (w / 2, 1280), sub, 38, GOLD, anchor="mm")
            text(d, (w / 2, 1345), f"参考事件：{shot.replace('-960x540.png', '')}", 23, MUTED, anchor="mm")
            text(d, (w / 2, 1620), "你能撑到撤离吗？", 46, PALE, serif=True, anchor="mm")
            text(d, (w / 2, 1710), "B1-8 动态分镜样片 · 非连续真人录屏", 26, GOLD, anchor="mm")
            text(d, (w / 2, 1760), "无声 / 无授权音乐 / 正式发布前替换最终真机素材", 21, MUTED, anchor="mm")
            text(d, (w / 2, 1840), "开发版本画面 · 最终以正式体验版本为准", 22, MUTED, anchor="mm")
            cache[key] = im
        im = cache[key].copy()
        # Subtle Ken Burns only on the central artwork, implemented as a light overlay progress bar.
        d = ImageDraw.Draw(im, "RGBA")
        d.rounded_rectangle((300, 1530, 780, 1540), radius=5, fill=(255, 255, 255, 35))
        d.rounded_rectangle((300, 1530, 300 + int(480 * t / duration), 1540), radius=5, fill=(220, 180, 105, 180))
        im.save(outdir / f"f{n:04d}.jpg", quality=88, subsampling=1)
    print(outdir)


if __name__ == "__main__":
    brand(1080, 1920, COVERS / "A-brand-1080x1920_PREVIEW.png")
    brand(1080, 1440, COVERS / "A-brand-1080x1440_PREVIEW.png")
    evolution(1080, 1920, COVERS / "B-evolution-1080x1920_PREVIEW.png")
    evolution(1080, 1440, COVERS / "B-evolution-1080x1440_PREVIEW.png")
    task_icon()
    task_shots()
    # Frame sequences are intermediates. Run with --animatics only when needed,
    # encode with ffmpeg, then delete animatics/frames-* before committing.
    if "--animatics" not in __import__("sys").argv:
        raise SystemExit(0)
    animatic("15s", 15, [
        (0, 1.5, "evolve-card-first-960x540.png", "这张金卡\n是炮的进化", "金色进化卡 · 98.43s"),
        (1.5, 3.5, "evolve-after-960x540.png", "同一艘船\n换种打法", "进化后实战 · 98.93s"),
        (3.5, 6.5, "opening-02s-960x540.png", "拖舵走位\n舷炮自动开火", "开局 · 2.01s"),
        (6.5, 9.5, "levelup-first-960x540.png", "升级三选一\n这局选什么？", "首次选卡 · 6.01s"),
        (9.5, 12.5, "combat-90s-960x540.png", "武器 + 被动\n凑出进化条件", "构筑战斗 · 90.02s"),
        (12.5, 15.0, "evolve-after-960x540.png", "你会选哪条进化？", "收尾互动"),
    ])
    animatic("30s", 30, [
        (0, 3, "boss-telegraph-960x540.png", "风暴末尾\n海底有东西上来了", "Boss 上场 · 165.52s"),
        (3, 6, "opening-02s-960x540.png", "一艘船，一片海\n先活下去", "开局 · 2.01s"),
        (6, 9.5, "levelup-first-960x540.png", "升级三选一\n搭出武器组合", "首次选卡 · 6.01s"),
        (9.5, 13, "evolve-card-first-960x540.png", "满足条件\n武器进化", "进化卡 · 98.43s"),
        (13, 17, "storm-130s-960x540.png", "风暴前锋来了", "风暴 · 130.01s"),
        (17, 21, "boss-telegraph-960x540.png", "巨兽浮出水面\n横扫来了", "Boss 预警 · 165.52s"),
        (21, 24, "boss-recover-960x540.png", "横扫之后\n出现力竭窗口", "Boss 力竭 · 168.21s"),
        (24, 27, "result-960x540.png", "撑到撤离\n把构筑带回家", "撤离成功 · 180.01s"),
        (27, 30, "result-960x540.png", "你能撑到撤离吗？", "结算 · Boss 未击杀"),
    ])
