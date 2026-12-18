#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-01 60 秒旧版 vs 新版对比视频（1280×720 / H.264）。
素材：真实构建 1280×720 截图（oldshots = p19-rc1，newshots = P20）。
用法：python3 make_video.py --old /workspace/oldshots --new /workspace/newshots --sha <sha> --out <mp4>
"""
from __future__ import annotations
import argparse, pathlib, subprocess, tempfile, shutil
from PIL import Image, ImageDraw, ImageFont

W, H = 1280, 720
INK = (6, 22, 27); PAPER = (232, 220, 195); BRASS = (217, 164, 65); CINN = (201, 75, 58); BONE = (240, 230, 210)
FB = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
FR = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"


def f(path, size): return ImageFont.truetype(path, size)


def bg():
    im = Image.new("RGB", (W, H), INK)
    d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=(int(6 + t * 10), int(22 + t * 30), int(27 + t * 30)))
    d.rectangle([24, 24, W - 24, H - 24], outline=BRASS, width=2)
    for (x, y) in [(40, 40), (W - 40, 40), (40, H - 40), (W - 40, H - 40)]:
        d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=BRASS, outline=(140, 106, 46), width=2)
    return im


def fit(im, w, h):
    k = min(w / im.width, h / im.height)
    nw, nh = int(im.width * k), int(im.height * k)
    r = im.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGB", (w, h), (4, 16, 19))
    out.paste(r, ((w - nw) // 2, (h - nh) // 2))
    return out


def slide_title(sha):
    im = bg(); d = ImageDraw.Draw(im)
    d.text((90, 130), "P20-01 · 墨海手记", font=f(FB, 62), fill=BONE)
    d.text((92, 220), "旧版 vs 新版 · 真实构建对比", font=f(FB, 34), fill=BRASS)
    d.text((92, 286), "风暴墨海 + 船长航海手记：纸 / 墨 / 朱砂印 / 黄铜扣 / 绳索", font=f(FR, 22), fill=(201, 190, 166))
    d.text((92, 340), "主菜单 · 升级三选 · 战斗 HUD · 组件库", font=f(FR, 22), fill=(201, 190, 166))
    d.rectangle([88, 420, 900, 422], fill=BRASS)
    d.text((92, 448), "基线 p19-rc1 @ 09c3b8a  →  deliver/P20-01 @ " + sha[:7], font=f(FB, 21), fill=BONE)
    d.text((92, 486), "完整 SHA: " + sha, font=f(FR, 16), fill=(154, 143, 123))
    d.text((92, 560), "60s · 三视口 1280×720 / 960×540 / 390×844", font=f(FR, 18), fill=(201, 190, 166))
    d.ellipse([1040, 120, 1130, 210], fill=BRASS)
    d.rectangle([1040, 560, 1170, 690], fill=CINN)
    d.text((1060, 588), "怒", font=f(FB, 32), fill=PAPER); d.text((1094, 628), "潮", font=f(FB, 32), fill=PAPER)
    return im


def slide_compare(old, new, title, note):
    im = bg(); d = ImageDraw.Draw(im)
    d.text((48, 34), title, font=f(FB, 30), fill=BONE)
    d.text((48, 78), note, font=f(FR, 18), fill=(201, 190, 166))
    ow, oh = 590, 332
    oi = fit(Image.open(old).convert("RGB"), ow, oh)
    ni = fit(Image.open(new).convert("RGB"), ow, oh)
    oy = 150
    im.paste(oi, (40, oy)); im.paste(ni, (650, oy))
    d.rectangle([40, oy - 34, 40 + ow, oy - 4], fill=(18, 59, 59))
    d.rectangle([650, oy - 34, 650 + ow, oy - 4], fill=BRASS)
    d.text((52, oy - 30), "旧版 p19-rc1", font=f(FB, 19), fill=BONE)
    d.text((662, oy - 30), "新版 P20 · 墨海手记", font=f(FB, 19), fill=INK)
    d.rectangle([40, oy, 40 + ow, oy + oh], outline=(154, 143, 123), width=1)
    d.rectangle([650, oy, 650 + ow, oy + oh], outline=BRASS, width=2)
    d.text((48, 520), "同一机位 · 同一种子 scan0 · 同一真实构建 preview.html（非静态稿）", font=f(FR, 18), fill=(201, 190, 166))
    return im


def slide_components(newdir, sha):
    im = bg(); d = ImageDraw.Draw(im)
    d.text((48, 32), "P20-02 · 设计令牌与组件库（真实构建内可打开）", font=f(FB, 28), fill=BONE)
    files = [("new_uikit_1280x720.png", "组件样张 ?uikit=1", 650), ("new_icons_1280x720.png", "6 个 SVG 木刻图标", 650), ("new_modal_1280x720.png", "Modal / Toast / 键盘+触控", 650)]
    x = 28
    for fn, lab, _ in files:
        p = pathlib.Path(newdir) / fn
        if p.exists():
            t = fit(Image.open(p).convert("RGB"), 400, 225)
            im.paste(t, (x, 150))
            d.rectangle([x, 118, x + 400, 146], fill=BRASS)
            d.text((x + 10, 121), lab, font=f(FB, 16), fill=INK)
        x += 420
    d.text((48, 410), "PrimaryButton / SecondaryButton / IconButton / Panel / PaperCard / InkCard", font=f(FR, 20), fill=BONE)
    d.text((48, 444), "Tabs / Bar / Tooltip / Modal / Toast / IconBadge / SafeArea", font=f(FR, 20), fill=BONE)
    d.text((48, 486), "主/次按钮：默认 · 按下 · 禁用 · 聚焦；触控热区 ≥44px；键盘 Tab/Enter/Esc 可用", font=f(FR, 18), fill=(201, 190, 166))
    d.text((48, 590), "SHA " + sha[:12], font=f(FR, 16), fill=(154, 143, 123))
    return im


def slide_end(newdir, sha):
    im = bg(); d = ImageDraw.Draw(im)
    d.text((60, 54), "交付核对", font=f(FB, 34), fill=BONE)
    items = [
        "✓ 三屏真实构建换装：主菜单 / 升级三选 / 战斗 HUD",
        "✓ 至少 6 个 SVG 图标（2 武器 + 2 进化 + 2 被动）接入升级面板",
        "✓ 设计令牌集中：颜色 / 字体 / 字号 / 间距 / 切角 / 描边 / 阴影 / 纹理 / 动效",
        "✓ 组件示例页：?uikit=1（真实构建可打开，键盘+触控）",
        "✓ 旧样式清理：UI 范围旧色值/旧字体/圆团图标/开发文字 = 0",
        "✓ 玩法数值、异象、奇观、Boss 演出、船坞三阶保持不动",
    ]
    y = 120
    for s in items:
        d.text((70, y), s, font=f(FR, 23), fill=BONE); y += 46
    d.rectangle([68, y + 8, 1120, y + 10], fill=BRASS)
    d.text((70, y + 30), "SHA " + sha, font=f(FR, 17), fill=(154, 143, 123))
    d.text((70, y + 66), "证据：docs/handoff/P20-01/ · 风格板：docs/art/P20/01-风格板.md", font=f(FR, 18), fill=(201, 190, 166))
    return im


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--old", required=True); ap.add_argument("--new", required=True)
    ap.add_argument("--sha", required=True); ap.add_argument("--out", required=True)
    a = ap.parse_args()
    old, new = pathlib.Path(a.old), pathlib.Path(a.new)
    out = pathlib.Path(a.out); out.parent.mkdir(parents=True, exist_ok=True)
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="p20video_"))
    try:
        segs = [
            (slide_title(a.sha), 6),
            (slide_compare(old / "old_menu_1280x720.png", new / "new_menu_1280x720.png", "01 · 主菜单", "旧版：深绿半透明面板 / 开发文字 → 新版：旧纸手记 + 黄铜主按钮 + 朱砂印"), 12),
            (slide_compare(old / "old_levelup_1280x720.png", new / "new_levelup_1280x720.png", "02 · 升级三选", "旧版：深绿卡 + 圆团位图 → 新版：PaperCard + 木刻线描 SVG + 朱砂「进化」印"), 12),
            (slide_compare(old / "old_hud_1280x720.png", new / "new_hud_1280x720.png", "03 · 战斗 HUD", "旧版：深绿半透明 + 旧绿条 → 新版：钉在甲板上的黄铜刻度牌 + 线描道具/构筑"), 12),
            (slide_components(new, a.sha), 10),
            (slide_end(new, a.sha), 8),
        ]
        listfile = tmp / "list.txt"
        parts = []
        for i, (im, dur) in enumerate(segs):
            png = tmp / f"slide{i}.png"; im.save(png)
            mp4 = tmp / f"seg{i}.mp4"
            fps = 30; frames = dur * fps
            vf = (f"scale=1344:756,zoompan=z='min(zoom+0.00018,1.035)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
                  f":d={frames}:s=1280x720:fps={fps},format=yuv420p")
            cmd = ["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", str(png), "-vf", vf,
                   "-t", str(dur), "-r", str(fps), "-c:v", "libx264", "-preset", "medium", "-crf", "21",
                   "-pix_fmt", "yuv420p", str(mp4)]
            subprocess.run(cmd, check=True)
            parts.append(mp4)
        with open(listfile, "w") as fh:
            for p in parts:
                fh.write(f"file '{p}'\n")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listfile),
                        "-c", "copy", str(out)], check=True)
        print("saved", out)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
