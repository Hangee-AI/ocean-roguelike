#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-C3 截图矩阵：三视口 × (正常 / 红色盲 / 绿色盲 / 蓝黄色盲 / 灰度) + 改前→改后 Boss 预警灰度度量。"""
from __future__ import annotations

import json
import pathlib
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = ROOT / "shots"
MATRIX = SHOTS / "matrix"
EVID = ROOT / "evidence"
VIEWS = ["320x568", "390x844", "1280x720"]

# Machado et al. (2009) severity=1.0 color-vision-deficiency matrices (linear RGB)
CVD = {
    "protanopia": [
        [0.152286, 1.052583, -0.204868],
        [0.114503, 0.786281, 0.099216],
        [-0.003882, -0.048116, 1.051998],
    ],
    "deuteranopia": [
        [0.367322, 0.860646, -0.227968],
        [0.280085, 0.672501, 0.047413],
        [-0.011820, 0.042940, 0.968881],
    ],
    "tritanopia": [
        [1.255528, -0.076749, -0.178779],
        [-0.078411, 0.930809, 0.147602],
        [0.004733, 0.691367, 0.303900],
    ],
}


def srgb_to_lin(v):
    v = v / 255.0
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def lin_to_srgb(v):
    v = max(0.0, min(1.0, v))
    s = v * 12.92 if v <= 0.0031308 else 1.055 * (v ** (1 / 2.4)) - 0.055
    return max(0, min(255, int(round(s * 255))))


def apply_cvd(rgb, mat):
    lin = [srgb_to_lin(c) for c in rgb]
    out = []
    for row in mat:
        out.append(lin_to_srgb(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]))
    return tuple(out)


def simulate(img: Image.Image, mode: str):
    if mode == "normal":
        return img.copy()
    src = img.convert("RGB")
    px = src.load()
    w, h = src.size
    out = Image.new("RGB", (w, h))
    po = out.load()
    if mode == "grayscale":
        for y in range(h):
            for x in range(w):
                r, g, b = px[x, y]
                v = int(round(0.2126 * r + 0.7152 * g + 0.0722 * b))
                po[x, y] = (v, v, v)
        return out
    mat = CVD[mode]
    cache = {}
    for y in range(h):
        for x in range(w):
            c = px[x, y]
            v = cache.get(c)
            if v is None:
                v = apply_cvd(c, mat)
                cache[c] = v
            po[x, y] = v
    return out


def lum(rgb):
    l = [srgb_to_lin(c) for c in rgb[:3]]
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]


def contrast(a, b):
    la, lb = lum(a), lum(b)
    if la < lb:
        la, lb = lb, la
    return (la + 0.05) / (lb + 0.05)


def hex_rgb(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def gray_metrics(img: Image.Image, box=None):
    """在灰度图上量危险区形状线索：亮度动态范围、亮斜纹像素占比、边缘密度。"""
    g = img.convert("L")
    if box:
        g = g.crop(box)
    w, h = g.size
    px = g.load()
    vals = []
    edges = 0
    bright = 0
    for y in range(2, h - 2, 2):
        for x in range(2, w - 2, 2):
            v = px[x, y]
            vals.append(v)
            if v >= 150:
                bright += 1
            if abs(v - px[x + 1, y]) > 28 or abs(v - px[x, y + 1]) > 28:
                edges += 1
    n = max(1, len(vals))
    mean = sum(vals) / n
    var = sum((v - mean) ** 2 for v in vals) / n
    return {
        "n": n,
        "mean": round(mean, 1),
        "std": round(var ** 0.5, 1),
        "brightFrac": round(bright / n, 3),
        "edgeFrac": round(edges / n, 3),
    }


def main():
    MATRIX.mkdir(parents=True, exist_ok=True)
    EVID.mkdir(parents=True, exist_ok=True)
    report = {"views": {}, "cvdHudContrast": {}, "grayscaleBoss": {}, "files": []}
    modes = ["normal", "protanopia", "deuteranopia", "tritanopia", "grayscale"]
    # HUD 文本 token 在三档色弱/灰度下的对比度
    tokens = {"bright": "#E2ECE7", "ink": "#D6E2DC", "inkSoft": "#B9C9C2", "accent": "#8FC4B0",
              "note": "#A0B2AA", "paper": "#D8C7A4", "dangerText": "#FFB4A0", "white": "#FFFFFF"}
    bgs = ["#0B201C", "#04100F", "#081A18", "#102A24"]
    for mode in modes:
        worst = 99
        pair = None
        for tn, tc in tokens.items():
            for bg in bgs:
                fg = hex_rgb(tc); bgc = hex_rgb(bg)
                if mode == "normal":
                    fg2, bg2 = fg, bgc
                elif mode == "grayscale":
                    fg2 = tuple(int(round(0.2126 * fg[0] + 0.7152 * fg[1] + 0.0722 * fg[2])) for _ in range(3))
                    bg2 = tuple(int(round(0.2126 * bgc[0] + 0.7152 * bgc[1] + 0.0722 * bgc[2])) for _ in range(3))
                else:
                    fg2 = apply_cvd(fg, CVD[mode])
                    bg2 = apply_cvd(bgc, CVD[mode])
                r = contrast(fg2, bg2)
                if r < worst:
                    worst = r; pair = (tn, bg)
        report["cvdHudContrast"][mode] = {"min": round(worst, 2), "worstPair": pair}

    for vk in VIEWS:
        w, h = (int(x) for x in vk.split("x"))
        report["views"][vk] = {}
        for tag in ("before", "after"):
            src = SHOTS / f"hud_{tag}_{vk}_normal.png"
            if not src.exists():
                continue
            img = Image.open(src).convert("RGB")
            for mode in modes:
                out = simulate(img, mode)
                fn = MATRIX / f"hud_{tag}_{vk}_{mode}.png"
                out.save(fn)
                report["files"].append(str(fn.relative_to(ROOT)))
            # 引导条矩阵（仅 after 有 choice；before 为旧提示）
            tsrc = SHOTS / f"tip_{tag}_{vk}_choice.png"
            if not tsrc.exists():
                tsrc = SHOTS / f"tip_{tag}_{vk}.png"
            if tsrc.exists():
                timg = Image.open(tsrc).convert("RGB")
                for mode in ("normal", "grayscale"):
                    simulate(timg, mode).save(MATRIX / f"tip_{tag}_{vk}_{mode}.png")
            # Boss 预警矩阵
            bsrc = SHOTS / f"boss_{tag}_{vk}_telegraph.png"
            if bsrc.exists():
                bimg = Image.open(bsrc).convert("RGB")
                for mode in modes:
                    simulate(bimg, mode).save(MATRIX / f"boss_{tag}_{vk}_{mode}.png")
                gray = simulate(bimg, "grayscale")
                # 预警核心采样区：画面中心 ±min(160,w*0.22)
                half = int(min(170, w * 0.22))
                cx, cy = w // 2, h // 2
                gbox = (max(0, cx - half), max(0, cy - half), min(w, cx + half), min(h, cy + half))
                # 对照：普通海面 + 鱼群区域（取画面左下无预警区）
                fish_box = (max(0, int(w * 0.05)), max(0, int(h * 0.45)), max(0, int(w * 0.05) + half * 2), max(0, int(h * 0.45) + half * 2))
                report["grayscaleBoss"][f"{tag}_{vk}"] = {
                    "warn": gray_metrics(gray, gbox),
                    "plainFishArea": gray_metrics(gray, fish_box),
                }
            # 高对比截图
            hsrc = SHOTS / f"hud_{tag}_{vk}_highcontrast.png"
            if hsrc.exists():
                for mode in ("normal", "grayscale"):
                    simulate(Image.open(hsrc).convert("RGB"), mode).save(MATRIX / f"hud_{tag}_{vk}_highcontrast_{mode}.png")

    # 生成每视口 5 档模拟拼图（色弱/灰度矩阵）与 Boss 预警改前→改后灰度拼图
    for vk in VIEWS:
        modes = ["normal", "protanopia", "deuteranopia", "tritanopia", "grayscale"]
        cols = [SHOTS / f"hud_after_{vk}_{m}.png" for m in modes]
        cols = [SHOTS / "matrix" / f"hud_after_{vk}_{m}.png" for m in modes]
        if not all(p.exists() for p in cols):
            continue
        imgs = [Image.open(p).convert("RGB") for p in cols]
        w, h = imgs[0].size
        tw = 210
        th = int(h * tw / w)
        sheet = Image.new("RGB", (tw * 5 + 24, th + 44), (8, 18, 17))
        d = ImageDraw.Draw(sheet)
        for i, (im, m) in enumerate(zip(imgs, modes)):
            x = 4 + i * (tw + 4)
            sheet.paste(im.resize((tw, th)), (x, 22))
            d.text((x + 4, 6), m[:11], fill=(220, 230, 226))
        d.text((4, th + 26), f"{vk} HUD matrix: normal / protanopia / deuteranopia / tritanopia / grayscale", fill=(220, 230, 226))
        sheet.save(MATRIX / f"matrix_hud_{vk}.png")
        report["files"].append(str((MATRIX / f"matrix_hud_{vk}.png").relative_to(ROOT)))
        gb = [SHOTS / "matrix" / f"boss_{tag}_{vk}_grayscale.png" for tag in ("before", "after")]
        if all(p.exists() for p in gb):
            bi = [Image.open(p).convert("RGB") for p in gb]
            bw, bh = bi[0].size
            btw = 320
            bth = int(bh * btw / bw)
            sh2 = Image.new("RGB", (btw * 2 + 12, bth + 26), (8, 18, 17))
            d2 = ImageDraw.Draw(sh2)
            for i, (im, lbl) in enumerate(zip(bi, ("BEFORE grayscale", "AFTER grayscale"))):
                sh2.paste(im.resize((btw, bth)), (4 + i * (btw + 4), 20))
                d2.text((8 + i * (btw + 4), 4), lbl, fill=(220, 230, 226))
            sh2.save(MATRIX / f"compare_boss_gray_{vk}.png")
            report["files"].append(str((MATRIX / f"compare_boss_gray_{vk}.png").relative_to(ROOT)))

    # 生成每视口 改前→改后 与五档模拟的拼图（便于一眼对比）
    for vk in VIEWS:
        hs = [SHOTS / f"hud_after_{vk}_normal.png", SHOTS / f"hud_before_{vk}_normal.png"]
        if not all(p.exists() for p in hs):
            continue
        after = Image.open(hs[0]).convert("RGB")
        before = Image.open(hs[1]).convert("RGB")
        w, h = after.size
        thumb_w = 300
        scale = thumb_w / w
        th = int(h * scale)
        sheet_h = th * 2 + 28
        sheet = Image.new("RGB", (thumb_w * 2 + 16, sheet_h), (8, 18, 17))
        sheet.paste(before.resize((thumb_w, th)), (4, 24))
        sheet.paste(after.resize((thumb_w, th)), (thumb_w + 12, 24))
        d = ImageDraw.Draw(sheet)
        d.text((6, 6), f"{vk}  BEFORE (P18-INT3)", fill=(220, 230, 226))
        d.text((thumb_w + 14, 6), f"{vk}  AFTER (P18-C3)", fill=(220, 230, 226))
        sheet.save(MATRIX / f"compare_hud_{vk}.png")
        report["files"].append(str((MATRIX / f"compare_hud_{vk}.png").relative_to(ROOT)))

    (EVID / "matrix_metrics.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"cvdHudContrast": report["cvdHudContrast"],
                      "grayscaleBoss_after": {k: v for k, v in report["grayscaleBoss"].items() if k.startswith("after_")},
                      "files": len(report["files"])}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
