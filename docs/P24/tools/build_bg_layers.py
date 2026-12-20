#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24 暗黑海面主背景分层生成脚本（P24-BG）

只读仓库内 P24 已生成的美术资产（docs/P24/assets/** 与 assets/keyart.jpg），
统一压回 P24-01 暗黑墨青口径，拆成 far/mid/near/light/composite 五层，
输出 1280x720 与 844x390 两档 WebP 到 docs/P24/bg/<scene-id>/。

不修改 js/**、assets/**，不改变运行时包体。
"""
import os
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageDraw

HERE = Path(__file__).resolve().parent
P24 = HERE.parent                      # docs/P24
REPO = P24.parents[1]                  # repo root
BG_SRC = P24 / "assets" / "backgrounds"
OUT = P24 / "bg"

MW, MH = 2560, 1440                    # 单场景母版尺寸（随 native 比例切换）


# ----------------------------------------------------------------------------
# 基础工具
# ----------------------------------------------------------------------------
def to_f(im):
    return np.asarray(im.convert("RGB"), dtype=np.float32) / 255.0


def to_u8(a):
    return (np.clip(a, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)


def to_im(a):
    return Image.fromarray(to_u8(a), "RGB")


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _box1d(a, r, axis):
    if r <= 0:
        return a
    a = np.moveaxis(a, axis, 0)
    pad = np.concatenate([np.repeat(a[:1], r, axis=0), a, np.repeat(a[-1:], r, axis=0)], axis=0)
    cs = np.cumsum(pad, axis=0, dtype=np.float32)
    cs = np.concatenate([np.zeros_like(cs[:1]), cs], axis=0)
    w = 2 * r + 1
    out = (cs[w:] - cs[:-w]) / float(w)
    return np.moveaxis(out, 0, axis)


def box_blur(a, r, passes=3):
    if r <= 0:
        return a
    r = int(max(1, round(r / math.sqrt(passes))))
    for _ in range(passes):
        a = _box1d(a, r, 0)
        a = _box1d(a, r, 1)
    return a


def blur(a, r):
    """快速近似高斯模糊；大半径先降采样再模糊。"""
    if r <= 0:
        return a
    h, w = a.shape[:2]
    if r > 8:
        f = 4
        small = np.asarray(
            Image.fromarray(to_u8(a) if a.ndim == 2 else to_u8(a), "L" if a.ndim == 2 else "RGB")
            .resize((w // f, h // f), Image.BILINEAR),
            dtype=np.float32,
        ) / 255.0
        b = box_blur(small, r / f)
        if b.ndim == 2:
            im = Image.fromarray(to_u8(b), "L").resize((w, h), Image.BILINEAR)
            return np.asarray(im, dtype=np.float32) / 255.0
        im = Image.fromarray(to_u8(b), "RGB").resize((w, h), Image.BILINEAR)
        return np.asarray(im, dtype=np.float32) / 255.0
    return box_blur(a, r)


def noise_layer(w, h, seed, cells_x, cells_y, aspect=1.0):
    rng = np.random.default_rng(seed)
    gw = max(2, int(cells_x))
    gh = max(2, int(cells_y))
    g = rng.random((gh, gw), dtype=np.float32)
    im = Image.fromarray((g * 255).astype(np.uint8), "L").resize((w, h), Image.BICUBIC)
    return np.asarray(im, dtype=np.float32) / 255.0


def fbm(w, h, seed, base=4, octaves=5, persistence=0.55, aspect=1.0):
    out = np.zeros((h, w), dtype=np.float32)
    amp, norm = 1.0, 0.0
    for i in range(octaves):
        cx = max(2, base * (2 ** i) * aspect)
        cy = max(2, base * (2 ** i))
        out += amp * noise_layer(w, h, seed + i * 97, cx, cy)
        norm += amp
        amp *= persistence
    return out / norm


def load_master(name, native="16x9"):
    """读取 P24 资产到原生比例母版：16:9 -> 2560x1440；20:9 keyart -> 3200x1440。"""
    global MW, MH
    p = Path(name)
    if not p.is_absolute():
        p = BG_SRC / name
    im = Image.open(p).convert("RGB")
    if native == "20x9":
        MW, MH = 3200, 1440
    else:
        MW, MH = 2560, 1440
    return to_f(im.resize((MW, MH), Image.LANCZOS))


def regrade(a, gain=0.72, contrast=1.02, sat=0.80, tint=(0.94, 1.0, 0.96),
            lift=0.0, warm_keep=0.85, warm_boost=1.0, cool=0.0):
    """压回暗黑墨青：降曝光/降饱和/偏青，同时保住琥珀灯火。"""
    lum = a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722
    r, g = a[..., 0], a[..., 1]
    ratio = g / np.maximum(r, 1e-4)
    warm = (smoothstep(0.015, 0.09, r - g)
            * smoothstep(0.10, 0.30, lum)
            * smoothstep(0.50, 0.68, ratio))
    grey = lum[..., None]
    out = grey + (a - grey) * sat
    if contrast != 1.0:
        out = np.clip((out - 0.5) * contrast + 0.5, 0.0, 1.0)
    out = out * gain * np.array(tint, dtype=np.float32)
    ink = np.array([0.024, 0.086, 0.106], dtype=np.float32)  # #06161B
    out = out * (1 - lift) + ink * lift
    if cool > 0:
        # 冷色压暗偏青（不碰暖灯火）
        tint_cool = np.array([0.88, 1.0, 1.02], dtype=np.float32)
        out *= 1 - (1 - tint_cool) * cool * (1 - warm[..., None] * 0.8)
    if warm_keep > 0:
        ws = (warm * warm_keep)[..., None]
        warm_src = np.clip(a * np.array([1.02, 0.86, 0.62], dtype=np.float32) * warm_boost, 0, 1)
        out = out * (1 - ws) + warm_src * ws
    return np.clip(out, 0, 1)


def lit_mask_from_orig(a):
    lum = a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722
    r, g = a[..., 0], a[..., 1]
    ratio = g / np.maximum(r, 1e-4)
    warm = (smoothstep(0.02, 0.10, r - g)
            * smoothstep(0.16, 0.42, lum)
            * smoothstep(0.50, 0.68, ratio))
    return warm


def extract_light(base_orig, strength=1.0, warm_keep=0.95, warm_boost=1.0,
                  cool_strength=0.0, cool_region=None):
    """从原图暖色像素提炼灯火层：小核 + 中晕 + 大扩散（screen 叠加）。"""
    warm = lit_mask_from_orig(base_orig) * warm_keep
    if warm.max() < 1e-4:
        m = np.zeros((MH, MW), np.float32)
    else:
        m = warm
    small = blur(m, 5)
    mid = blur(m, 46)
    big = blur(m, 160)
    a = np.clip(small * 0.85 + mid * 1.05 + big * 0.55, 0, 1) * strength
    core = np.clip(small * 1.6, 0, 1)[..., None]
    c_outer = np.array([0.85, 0.64, 0.25], dtype=np.float32)   # #D9A441
    c_core = np.array([1.0, 0.96, 0.86], dtype=np.float32)     # #FFF6DC
    rgb = c_outer * (1 - core) + c_core * core

    if cool_strength > 0:
        lum = base_orig[..., 0] * 0.2126 + base_orig[..., 1] * 0.7152 + base_orig[..., 2] * 0.0722
        cool_m = smoothstep(0.20, 0.46, lum) * (1 - np.clip(warm * 2.0, 0, 1))
        if cool_region is not None:
            cool_m = cool_m * cool_region
        cm = blur(cool_m, 22)
        ca = np.clip(cm * 1.1, 0, 1) * cool_strength
        cool_rgb = np.array([0.50, 0.72, 0.68], dtype=np.float32)  # #7FB8AE
        # 合并
        total_a = np.clip(a + ca * (1 - a), 0, 1)
        mixc = np.where((ca > 0.01)[..., None],
                        (rgb * a[..., None] + cool_rgb * (ca * (1 - a))[..., None]) / np.maximum(total_a[..., None], 1e-5),
                        rgb)
        rgb, a = mixc, total_a
    return np.clip(rgb, 0, 1), np.clip(a, 0, 1)


def poly_mask(points, feather=30):
    if not points:
        return np.zeros((MH, MW), np.float32)
    im = Image.new("L", (MW, MH), 0)
    d = ImageDraw.Draw(im)
    d.polygon([(int(x * MW), int(y * MH)) for x, y in points], fill=255)
    m = np.asarray(im, dtype=np.float32) / 255.0
    return blur(m, feather)


def rect_mask(x0, x1, y0, y1, feather=40):
    yy, xx = np.mgrid[0:MH, 0:MW].astype(np.float32)
    xx /= MW
    yy /= MH
    m = (smoothstep(x0 - 0.02, x0 + 0.02, xx) * (1 - smoothstep(x1 - 0.02, x1 + 0.02, xx))
         * smoothstep(y0 - 0.02, y0 + 0.02, yy) * (1 - smoothstep(y1 - 0.02, y1 + 0.02, yy)))
    return blur(m, feather)


def horizon_mask(y0, amp=0.012, seed=1, feather=36, invert=False):
    yy, xx = np.mgrid[0:MH, 0:MW].astype(np.float32)
    yy /= MH
    xx /= MW
    n = fbm(MW // 8, 96, seed, base=3, octaves=3, aspect=4.0)
    n = np.asarray(Image.fromarray(to_u8(n), "L").resize((MW, MH), Image.BILINEAR), dtype=np.float32) / 255.0
    line = y0 + amp * np.sin(xx * math.pi * 5.0 + seed) + (n - 0.5) * amp * 2.4
    d = yy - line
    if invert:
        m = 1 - smoothstep(-0.012, 0.012, d)
    else:
        m = smoothstep(-0.012, 0.012, d)
    return blur(m.astype(np.float32), feather)


def inpaint_rows(img, mask, feather=30, blur_r=40):
    """用每行左右未遮罩像素线性插值填补，再柔化；用于从 far 层抹掉中景船体。"""
    h, w, _ = img.shape
    m = mask > 0.15
    out = img.copy()
    any_row = False
    for y in range(h):
        if not m[y].any():
            continue
        any_row = True
        xs = np.where(~m[y])[0]
        if len(xs) < 2:
            continue
        xm = np.where(m[y])[0]
        for c in range(3):
            out[y, xm, c] = np.interp(xm, xs, img[y, xs, c])
    if not any_row:
        return img
    filled = blur(out, blur_r)
    det = fbm(w // 8, h // 8, 101, base=6, octaves=4, aspect=2.4)
    det = np.asarray(Image.fromarray(to_u8(det), "L").resize((w, h), Image.BILINEAR), dtype=np.float32) / 255.0
    filled = filled * (0.88 + 0.24 * det[..., None])
    ms = blur(mask.astype(np.float32), feather)[..., None]
    return np.clip(img * (1 - ms) + filled * ms, 0, 1)


def over(dst, src, a):
    a = a[..., None]
    return dst * (1 - a) + src * a


def screen(base, light_rgb, light_a):
    l = light_rgb * light_a[..., None]
    return 1 - (1 - base) * (1 - l)


def make_fog(w, h, seed, y0=0.62, band=0.16, strength=1.0, stretch=3.0):
    n1 = fbm(w // 4, h // 4, seed, base=3, octaves=5, persistence=0.56, aspect=stretch)
    n1 = np.asarray(Image.fromarray(to_u8(n1), "L").resize((w, h), Image.BILINEAR), dtype=np.float32) / 255.0
    yy = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    band_m = np.exp(-((yy - y0) / band) ** 2) * 0.85 + np.exp(-((yy - 0.88) / 0.16) ** 2) * 0.45
    n = np.clip((n1 - 0.34) * 2.0, 0, 1)
    a = np.clip(n * band_m * 0.36 * strength, 0, 1)
    rgb = np.array([0.42, 0.63, 0.59], dtype=np.float32)  # 雾青 #7FB8AE 压暗
    return rgb, a


def make_rain(w, h, seed, count=420, angle=-0.22, len_range=(22, 84), alpha_max=0.34, width=2):
    rng = np.random.default_rng(seed)
    im = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(im)
    for _ in range(count):
        x = rng.uniform(-0.05, 1.05) * w
        y = rng.uniform(-0.05, 1.0) * h
        ln = rng.uniform(*len_range)
        dx = math.sin(angle) * ln
        dy = math.cos(angle) * ln
        a = int(255 * rng.uniform(0.25, 1.0) * alpha_max)
        d.line([(x, y), (x + dx, y + dy)], fill=a, width=width)
    m = np.asarray(im, dtype=np.float32) / 255.0
    m = blur(m, 0.8)
    rgb = np.array([0.66, 0.78, 0.74], dtype=np.float32)
    return rgb, m


def add_overlay(dst_rgb, dst_a, ov_rgb, ov_a):
    """把半透明叠加（雾/雨）合并进 RGBA 层。"""
    a = np.clip(ov_a, 0, 1)
    out_a = dst_a + a * (1 - dst_a)
    num = dst_rgb * dst_a[..., None] + ov_rgb * (a * (1 - dst_a))[..., None]
    out_rgb = num / np.maximum(out_a[..., None], 1e-5)
    # 没有 alpha 的地方填叠加色，便于 WebP 压缩
    empty = out_a < 1e-5
    out_rgb = np.where(empty[..., None], ov_rgb, out_rgb)
    # 抗边缘脏色：alpha 很小时也退到叠加色
    return np.clip(out_rgb, 0, 1), np.clip(out_a, 0, 1)


def finalize(comp, seed=7, vignette=0.5, grain=0.065):
    h, w, _ = comp.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xx = (xx / w - 0.5) * 2.0
    yy = (yy / h - 0.5) * 2.0
    r = np.sqrt(xx * xx * 0.85 + yy * yy * 0.95)
    v = smoothstep(0.52, 1.30, r) * vignette
    ink = np.array([0.016, 0.063, 0.075], dtype=np.float32)  # #041013
    comp = comp * (1 - v[..., None]) + ink * v[..., None]
    # 画布颗粒：fbm 高频，overlay 混合约 6-8%
    n = fbm(w // 2, h // 2, seed, base=48, octaves=3, persistence=0.6)
    n = np.asarray(Image.fromarray(to_u8(n), "L").resize((w, h), Image.BILINEAR), dtype=np.float32) / 255.0
    n2 = box_blur(n, 1)
    n = ((n2 - 0.5) * 2.0)[..., None]
    base = comp
    ov = np.where(base < 0.5, 2 * base * (n * 0.5 + 0.5), 1 - 2 * (1 - base) * (1 - (n * 0.5 + 0.5)))
    comp = base * (1 - grain) + ov * grain
    return np.clip(comp, 0, 1)


def save_variants(scene_id, far, mid, near, light, comp, native="16x9", wide_v0=0.03):
    out_dir = OUT / scene_id
    out_dir.mkdir(parents=True, exist_ok=True)
    if native == "20x9":
        # keyart 20:9：两档都是横向裁切，保留完整高度
        variants = {
            "1280x720": (294, 0, 294 + 2560, MH, 1280, 720),
            "844x390": (42, 0, 42 + 3116, MH, 844, 390),
        }
    else:
        # 16:9 母版：1280x720 全幅；844x390 保持满宽，上下按 wide_v0 裁切（cover-fit）
        ch = int(round(MW * 390 / 844))  # 1183
        y0 = int(round(wide_v0 * MH))
        y0 = max(0, min(MH - ch, y0))
        variants = {
            "1280x720": (0, 0, MW, MH, 1280, 720),
            "844x390": (0, y0, MW, y0 + ch, 844, 390),
        }
    files = {}
    for tag, (x0, y0, x1, y1, tw, th) in variants.items():
        for name, arr, mode in [
            ("far", far, "RGBA"), ("mid", mid, "RGBA"), ("near", near, "RGBA"),
            ("light", light, "RGBA"), ("composite", comp, "RGB"),
        ]:
            if mode == "RGB":
                im = Image.fromarray(to_u8(arr), "RGB")
            else:
                rgb, a = arr
                rgba = np.concatenate([to_u8(rgb), to_u8(a)[..., None]], axis=2)
                im = Image.fromarray(rgba, "RGBA")
            im = im.crop((x0, y0, x1, y1)).resize((tw, th), Image.LANCZOS)
            fname = f"{name}-{tag}.webp"
            fpath = out_dir / fname
            if mode == "RGB":
                im.save(fpath, "WEBP", quality=84, method=6)
            else:
                im.save(fpath, "WEBP", quality=82, method=6, alpha_quality=86)
            files.setdefault(name, {})[tag] = f"{scene_id}/{fname}"
    return files


# ----------------------------------------------------------------------------
# 场景构建：通用单图分层（far/mid/near/light/composite）
# ----------------------------------------------------------------------------
def build_from_plate(scene_id, plate_path, cfg):
    base_orig = load_master(plate_path, cfg.get("native", "16x9"))
    base_reg = regrade(base_orig, **cfg["grade"])

    # ---- 遮罩 ----
    sea = horizon_mask(cfg["horizon"], amp=cfg.get("wave_amp", 0.012), seed=cfg.get("seed", 1))
    ship_m = poly_mask(cfg["ship_poly"], feather=cfg.get("ship_feather", 42))
    mid_mask = np.clip(np.maximum(sea, ship_m), 0, 1)
    # 可选：把某些中景元素（如巨构）留在 far，不让海面遮罩覆盖
    if cfg.get("mid_extra_poly"):
        mid_mask = np.clip(np.maximum(mid_mask, poly_mask(cfg["mid_extra_poly"], feather=40)), 0, 1)

    near_mask = np.zeros((MH, MW), np.float32)
    for r in cfg.get("near_rects", []):
        near_mask = np.maximum(near_mask, rect_mask(*r, feather=cfg.get("near_feather", 46)))
    if cfg.get("near_bottom", True):
        near_mask = np.maximum(near_mask, horizon_mask(cfg.get("near_y", 0.86), amp=0.01, seed=cfg.get("seed", 1) + 9))

    # ---- far：抹掉船体，只留远山/巨构/星 --------
    far_rgb = inpaint_rows(base_reg, ship_m, feather=32, blur_r=44)
    if cfg.get("far_alpha_from_near"):
        far_a = np.clip(1.0 - near_mask * 0.92, 0, 1)
    else:
        far_a = np.ones((MH, MW), np.float32)

    # 额外远景叠加（如剪影船/远山贴片）
    for sil in cfg.get("far_silhouettes", []):
        srgb, sa = build_silhouette(sil)
        # 只叠加到 far 区域
        far_rgb = over(far_rgb, srgb, sa)

    # ---- mid：海面 + 船 + 礁 --------
    mid_rgb = base_reg.copy()
    mid_a = mid_mask

    # ---- near：前景浪/礁/雾片/雨丝 --------
    near_rgb = base_reg.copy()
    near_a = near_mask
    near_rgb, near_a = add_overlay(near_rgb, near_a, *make_fog(
        MW, MH, cfg.get("seed", 1) + 31,
        y0=cfg.get("fog_y", 0.66), band=cfg.get("fog_band", 0.13),
        strength=cfg.get("fog_strength", 1.0)))
    if cfg.get("rain_count", 0) > 0:
        near_rgb, near_a = add_overlay(near_rgb, near_a, *make_rain(
            MW, MH, cfg.get("seed", 1) + 57,
            count=cfg["rain_count"], angle=cfg.get("rain_angle", -0.22),
            alpha_max=cfg.get("rain_alpha", 0.30)))

    # ---- light：灯火 + 冷光斑 ----
    cool_region = None
    if cfg.get("cool_region") is not None:
        x0, x1, y0, y1 = cfg["cool_region"]
        yy, xx = np.mgrid[0:MH, 0:MW].astype(np.float32)
        xx /= MW
        yy /= MH
        cool_region = ((smoothstep(x0 - 0.05, x0 + 0.05, xx) * (1 - smoothstep(x1 - 0.05, x1 + 0.05, xx)))
                       * (smoothstep(y0 - 0.03, y0 + 0.03, yy) * (1 - smoothstep(y1 - 0.03, y1 + 0.03, yy))))
    light_rgb, light_a = extract_light(
        base_orig,
        strength=cfg.get("light_strength", 1.0),
        warm_keep=cfg.get("warm_keep", 0.95),
        warm_boost=cfg.get("warm_boost", 1.05),
        cool_strength=cfg.get("cool_strength", 0.0),
        cool_region=cool_region,
    )

    # ---- composite（渲染口径：先铺 ink 底，再 far→mid→near→light）----
    comp = np.zeros_like(base_reg)
    comp[..., 0], comp[..., 1], comp[..., 2] = 0.024, 0.086, 0.106  # #06161B
    comp = over(comp, far_rgb, far_a)
    comp = over(comp, mid_rgb, mid_a)
    comp = over(comp, near_rgb, near_a)
    comp = screen(comp, light_rgb, light_a)
    comp = finalize(comp, seed=cfg.get("seed", 1) + 101,
                    vignette=cfg.get("vignette", 0.5), grain=cfg.get("grain", 0.065))
    # 记录并不是严格等于 comp 的 far/mid 组合（因为我们没有在 composite 里把 far 的 alpha 当底色处理）
    return (far_rgb, far_a), (mid_rgb, mid_a), (near_rgb, near_a), (light_rgb, light_a), comp


def build_silhouette(sil):
    """在 far 层叠加一个切片剪影（如船/巨构）。"""
    kind = sil["kind"]
    if kind == "ship":
        rgba = make_ship_cutout(sil.get("tier", 1))
        rgb, a, warm = rgba
    else:
        raise ValueError(kind)
    # 目标位置
    cx, cy = sil.get("cx", 0.4), sil.get("cy", 0.7)
    h_ratio = sil.get("h", 0.32)
    yaw = sil.get("flip", False)
    if yaw:
        rgb = rgb[:, ::-1]
        a = a[:, ::-1]
        warm = warm[:, ::-1]
    sh, sw = rgb.shape[:2]
    th = int(MH * h_ratio)
    tw = max(1, int(sw * th / sh))
    im_rgb = Image.fromarray(to_u8(rgb), "RGB").resize((tw, th), Image.LANCZOS)
    im_a = Image.fromarray(to_u8(a), "L").resize((tw, th), Image.LANCZOS)
    im_w = Image.fromarray(to_u8(warm), "L").resize((tw, th), Image.LANCZOS)
    rgb2 = np.asarray(im_rgb, dtype=np.float32) / 255.0
    a2 = np.asarray(im_a, dtype=np.float32) / 255.0
    w2 = np.asarray(im_w, dtype=np.float32) / 255.0
    # 剪影压暗（保留暖灯火）
    g = regrade(rgb2, gain=sil.get("gain", 0.42), contrast=1.0, sat=0.55,
                tint=(0.88, 1.0, 0.96), warm_keep=0.0)
    if sil.get("keep_lights", True):
        g = g * (1 - w2[..., None] * 0.8) + rgb2 * (w2[..., None] * 0.8)
    # 底部柔和
    yy = np.linspace(0, 1, th, dtype=np.float32)[:, None]
    a2 = a2 * (1 - smoothstep(0.93, 1.0, yy) * 0.85)
    a2 = a2 * sil.get("opacity", 0.88)

    out_rgb = np.zeros((MH, MW, 3), np.float32)
    out_a = np.zeros((MH, MW), np.float32)
    x0 = int(cx * MW - tw / 2)
    y0 = int(cy * MH - th / 2)
    xs0, xs1 = max(0, x0), min(MW, x0 + tw)
    ys0, ys1 = max(0, y0), min(MH, y0 + th)
    if xs1 > xs0 and ys1 > ys0:
        out_rgb[ys0:ys1, xs0:xs1] = g[ys0 - y0:ys1 - y0, xs0 - x0:xs1 - x0]
        out_a[ys0:ys1, xs0:xs1] = a2[ys0 - y0:ys1 - y0, xs0 - x0:xs1 - x0]
    return out_rgb, out_a


_CUTOUT_CACHE = {}


def make_ship_cutout(tier=1):
    """从 P24 切片资产抠出帆船（背景建模色差 + 形态学 + 羽化）。"""
    if tier in _CUTOUT_CACHE:
        return _CUTOUT_CACHE[tier]
    p = P24 / "assets" / "ships" / f"ship_sail_tier{tier}.png"
    im = Image.open(p).convert("RGB").resize((512, 512), Image.LANCZOS)
    a = np.asarray(im, dtype=np.float32) / 255.0
    h, w, _ = a.shape
    k = max(4, w // 40)
    # 逐行左右边缘背景模型
    left = np.array([a[y, 0:k].mean(axis=0) for y in range(h)], dtype=np.float32)
    right = np.array([a[y, w - k:w].mean(axis=0) for y in range(h)], dtype=np.float32)
    n = 25
    for c in range(3):
        left[:, c] = np.convolve(np.pad(left[:, c], (n // 2, n // 2), mode="edge"), np.ones(n) / n, mode="valid")
        right[:, c] = np.convolve(np.pad(right[:, c], (n // 2, n // 2), mode="edge"), np.ones(n) / n, mode="valid")
    xs = np.linspace(0, 1, w, dtype=np.float32)[None, :, None]
    bg = left[:, None, :] * (1 - xs) + right[:, None, :] * xs
    dist = np.abs(a - bg).max(axis=2)
    chroma = (a[..., 0] - a[..., 1]) - (bg[..., 0] - bg[..., 1])
    score = dist + np.clip(-chroma, 0, 1) * 0.6
    mask = (score > 0.10).astype(np.uint8) * 255
    m = Image.fromarray(mask, "L").filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
    m = m.filter(ImageFilter.GaussianBlur(2.0))
    alpha = np.asarray(m, dtype=np.float32) / 255.0
    # 暖灯保护遮罩（原图）
    r, g = a[..., 0], a[..., 1]
    lum = r * 0.2126 + g * 0.7152 + a[..., 2] * 0.0722
    warm = (smoothstep(0.03, 0.12, r - g) * smoothstep(0.2, 0.5, lum)
            * smoothstep(0.5, 0.68, g / np.maximum(r, 1e-4)))
    res = (a, alpha, warm)
    _CUTOUT_CACHE[tier] = res
    return res


# ----------------------------------------------------------------------------
# 场景配置
# ----------------------------------------------------------------------------
SCENES = [
    {
        "id": "ink-tide-home",
        "name_zh": "墨潮归航",
        "atmosphere": "残月压在墨青海面上，老船提着一盏暖灯往灯塔方向回港。",
        "order": 1,
        "native": "20x9",
        "plate": str(REPO / "assets" / "keyart.jpg"),
        "grade": dict(gain=1.23, contrast=1.03, sat=0.92, tint=(0.96, 1.0, 0.99),
                      lift=0.04, warm_keep=0.88, warm_boost=1.18, cool=0.25),
        "seed": 11,
        "horizon": 0.515,
        "wave_amp": 0.014,
        "ship_poly": [(0.135, 0.58), (0.155, 0.32), (0.235, 0.08), (0.325, 0.09),
                      (0.375, 0.28), (0.385, 0.55), (0.36, 0.82), (0.15, 0.82), (0.125, 0.68)],
        "ship_feather": 38,
        "near_rects": [(0.0, 0.11, 0.55, 1.0), (0.88, 1.0, 0.62, 1.0)],
        "near_y": 0.855,
        "fog_y": 0.60, "fog_band": 0.12, "fog_strength": 0.95,
        "rain_count": 220, "rain_angle": -0.20, "rain_alpha": 0.24,
        "light_strength": 1.05, "warm_keep": 0.96, "warm_boost": 1.12,
        "cool_strength": 0.10, "cool_region": (0.12, 0.78, 0.50, 0.98),
        "vignette": 0.36, "grain": 0.06,
        "sources": ["assets/keyart.jpg", "docs/P24/assets/backgrounds/bg_menu.png（暗黑色板参照）"],
    },
    {
        "id": "leviathan-night",
        "name_zh": "沉渊巨影",
        "atmosphere": "巨兽化作远海的黑色轮廓，只剩船尾一点暖灯在雾里走。",
        "order": 2,
        "native": "16x9",
        "wide_v0": 0.055,
        "plate": str(BG_SRC / "bg_menu.png"),
        "grade": dict(gain=0.55, contrast=1.04, sat=0.76, tint=(0.93, 1.0, 0.95),
                      lift=0.05, warm_keep=0.88, warm_boost=1.12, cool=0.35),
        "seed": 22,
        "horizon": 0.695,
        "wave_amp": 0.014,
        "ship_poly": [(0.085, 0.55), (0.13, 0.28), (0.22, 0.09), (0.34, 0.08),
                      (0.42, 0.25), (0.43, 0.55), (0.40, 0.94), (0.095, 0.93), (0.08, 0.72)],
        "ship_feather": 44,
        "near_rects": [(0.0, 0.20, 0.86, 1.0), (0.72, 1.0, 0.82, 1.0)],
        "near_y": 0.86,
        "fog_y": 0.68, "fog_band": 0.12, "fog_strength": 1.10,
        "rain_count": 320, "rain_angle": -0.24, "rain_alpha": 0.28,
        "light_strength": 1.15, "warm_keep": 0.98, "warm_boost": 1.15,
        "cool_strength": 0.14, "cool_region": (0.18, 0.62, 0.62, 0.98),
        "vignette": 0.5, "grain": 0.065,
        "sources": ["docs/P24/assets/backgrounds/bg_menu.png",
                    "docs/P24/src/raw_bg_menu.jpg", "docs/P24/benchmarks/01-main-menu-1280x720.png"],
    },
    {
        "id": "reef-ring-moon",
        "name_zh": "礁环残月",
        "atmosphere": "环礁像一圈旧骨沉在雾里，月色冷，船灯暖。",
        "order": 3,
        "native": "16x9",
        "wide_v0": 0.04,
        "grade": dict(gain=0.80, contrast=1.05, sat=0.72, tint=(0.92, 1.0, 0.95),
                      lift=0.04, warm_keep=0.90, warm_boost=1.16, cool=0.30),
        "seed": 33,
        "plate": str(BG_SRC / "bg_lagoon.png"),
        "horizon": 0.335,
        "wave_amp": 0.014,
        "ship_poly": [(0.235, 0.415), (0.27, 0.48), (0.325, 0.55), (0.335, 0.72),
                      (0.315, 0.878), (0.19, 0.862), (0.172, 0.72), (0.19, 0.55), (0.225, 0.48)],
        "ship_feather": 36,
        "near_rects": [(0.0, 0.16, 0.45, 1.0), (0.82, 1.0, 0.48, 1.0)],
        "near_y": 0.87,
        "fog_y": 0.55, "fog_band": 0.16, "fog_strength": 1.05,
        "rain_count": 200, "rain_angle": -0.18, "rain_alpha": 0.22,
        "light_strength": 1.12, "warm_keep": 0.98, "warm_boost": 1.18,
        "cool_strength": 0.14, "cool_region": (0.02, 0.28, 0.24, 0.92),
        "vignette": 0.44, "grain": 0.06,
        "sources": ["docs/P24/assets/backgrounds/bg_lagoon.png",
                    "docs/P24/src/raw_bg_lagoon.jpg", "docs/P24/scenes/lagoon-scene-1280x720.png"],
    },
    {
        "id": "lantern-cove",
        "name_zh": "灯窟雾港",
        "atmosphere": "洞窟深处垂着几盏旧灯，雾里只看得见船的剪影。",
        "order": 4,
        "native": "16x9",
        "wide_v0": 0.11,
        "plate": str(BG_SRC / "bg_upgrade.png"),
        "grade": dict(gain=0.80, contrast=1.04, sat=0.76, tint=(0.93, 1.0, 0.96),
                      lift=0.05, warm_keep=0.92, warm_boost=1.20, cool=0.15),
        "seed": 44,
        "horizon": 0.855,
        "wave_amp": 0.006,
        "ship_poly": [],
        "ship_feather": 30,
        "near_rects": [(0.0, 0.30, 0.0, 1.0), (0.70, 1.0, 0.0, 1.0)],
        "near_y": 0.93,
        "fog_y": 0.80, "fog_band": 0.09, "fog_strength": 0.95,
        "rain_count": 140, "rain_angle": -0.04, "rain_alpha": 0.18,
        "light_strength": 1.20, "warm_keep": 0.98, "warm_boost": 1.22,
        "cool_strength": 0.08, "cool_region": (0.30, 0.62, 0.62, 0.98),
        "vignette": 0.5, "grain": 0.06,
        "far_alpha_from_near": True,
        "far_silhouettes": [
            {"kind": "ship", "tier": 1, "cx": 0.397, "cy": 0.645, "h": 0.36, "opacity": 0.86, "gain": 0.40},
        ],
        "sources": ["docs/P24/assets/backgrounds/bg_upgrade.png",
                    "docs/P24/src/raw_bg_upgrade.jpg", "docs/P24/assets/ships/ship_sail_tier1.png"],
    },
]


FOG_BAND = {
    "ink-tide-home": [0.50, 0.78],
    "leviathan-night": [0.58, 0.84],
    "reef-ring-moon": [0.38, 0.72],
    "lantern-cove": [0.68, 0.90],
}
LIGHT_PHASE = {
    "ink-tide-home": 0.0,
    "leviathan-night": 1.3,
    "reef-ring-moon": 2.4,
    "lantern-cove": 3.1,
}


def layer_motion(scene_id):
    """每层建议位移幅度与速度（1280x720 基准；844x390 按宽度比例 0.659 缩放）。"""
    return {
        "far": {
            "x_px_1280": 6, "y_px_1280": 3,
            "x_ratio_1280": 0.0047, "y_ratio_1280": 0.0042,
            "period_x_s": 26, "period_y_s": 31, "phase_rad": 0.0,
            "speed_note": "最慢，远山/巨构/星只做轻微漂移",
        },
        "mid": {
            "x_px_1280": 14, "y_px_1280": 5,
            "x_ratio_1280": 0.0109, "y_ratio_1280": 0.0069,
            "period_x_s": 19, "period_y_s": 23, "phase_rad": 0.8,
            "speed_note": "海面/船/礁跟随，幅度约为 far 的 2.3 倍",
        },
        "near": {
            "x_px_1280": 26, "y_px_1280": 9,
            "x_ratio_1280": 0.0203, "y_ratio_1280": 0.0125,
            "period_x_s": 13, "period_y_s": 17, "phase_rad": 1.7,
            "fog_flow_px_s_1280": 14, "fog_flow_ratio_w_per_s": 0.0109,
            "fog_direction": "right_to_left",
            "fog_band_y": FOG_BAND.get(scene_id, [0.55, 0.82]),
            "speed_note": "前景浪/雨/雾片最快；雾带另做 14px/s 横向流动",
        },
        "light": {
            "x_px_1280": 3, "y_px_1280": 2,
            "period_x_s": 7.6, "period_y_s": 9.2,
            "phase_rad": LIGHT_PHASE.get(scene_id, 0.0),
            "breath_period_s": 3.8, "breath_opacity": [0.82, 1.0],
            "blend": "screen/lighter",
            "speed_note": "灯火呼吸 3.8s，透明度 0.82–1.0，不闪烁、不熄灭",
        },
    }


def write_manifest(summary):
    scenes = []
    for sc, st in zip(SCENES, summary):
        entry = {
            "id": sc["id"],
            "name_zh": sc["name_zh"],
            "order": sc["order"],
            "atmosphere": sc["atmosphere"],
            "sources": sc["sources"],
            "palette_stats_1280x720": {
                "mean_rgb": st["mean_rgb"],
                "mean_lum": st["mean_lum"],
                "dark_lt_015_pct": st["dark_lt015_pct"],
                "bright_gt_060_pct": st["bright_gt060_pct"],
                "p90_lum": st["p90"],
            },
            "files": st["files"],
            "motion": layer_motion(sc["id"]),
        }
        scenes.append(entry)
    manifest = {
        "version": "P24-BG-v1",
        "generated_by": "docs/P24/tools/build_bg_layers.py",
        "baseline": "deliver/P24-integration @ ad412e2",
        "branch": "deliver/P24-visual",
        "date": "2026-12-20",
        "sizes": ["1280x720", "844x390"],
        "layers": ["far", "mid", "near", "light", "composite"],
        "naming": "docs/P24/bg/<scene-id>/<layer>-<size>.webp",
        "layer_roles": {
            "far": "远：天空/远山/巨构/星（不透明铺底；灯窟场景两侧透明给前景）",
            "mid": "中：海面/船/礁（RGBA，海平线以上透明）",
            "near": "近：前景浪/雨丝/雾片（RGBA）",
            "light": "光：灯火/灯塔光/水面光斑（RGBA，screen 或 lighter 叠加）",
            "composite": "合成预览（RGB，不含 UI）",
        },
        "compositing": {
            "background_fill": "#06161B",
            "order": [
                {"layer": "far", "blend": "source-over"},
                {"layer": "mid", "blend": "source-over"},
                {"layer": "near", "blend": "source-over"},
                {"layer": "light", "blend": "screen"},
            ],
            "overscan_scale": 1.06,
            "note": "先铺 #06161B，再按序叠加；各层按 cover 绘制并统一放大 1.06 倍，给视差留边。",
        },
        "rotation": {
            "order": [sc["id"] for sc in sorted(SCENES, key=lambda x: x["order"])],
            "start_scene": "ink-tide-home",
            "interval_s": 10,
            "interval_range_s": [8, 12],
            "crossfade_s": 1.8,
            "easing": "ease-in-out",
            "loop": True,
            "note": "每 10 秒交叉淡入下一场景；淡入期间旧场景继续视差，淡出结束后释放旧场景贴图。",
        },
        "lantern": {
            "breath_period_s": 3.8,
            "opacity_range": [0.82, 1.0],
            "second_harmonic_period_s": 6.1,
            "second_harmonic_weight": 0.3,
            "min_opacity": 0.82,
        },
        "degradation": {
            "reduce_motion": {
                "rotation": "停止自动轮换，固定 start_scene（或用户手选场景）",
                "parallax": "全部位移 0，静态合成图",
                "fog": "雾不流动",
                "rain": "雨丝不运动",
                "lantern": "灯火固定 opacity 0.90，不呼吸",
                "crossfade": "禁用交叉淡入，仅手动切换时瞬时换图",
            },
            "low_tier": {
                "assets": "844x390 档（等比放大）",
                "layers": "只画 far+mid 两层或单张 composite；不做 4 层视差",
                "fps": 30,
                "rotation_interval_s": 10,
                "crossfade_s": 0.8,
                "fog": "静态（烘焙在贴图里）",
                "rain": "关闭独立雨粒子",
                "lantern": "固定 opacity 0.90，不呼吸",
                "parallax": "仅整体 ±4px / 24s 缓慢呼吸，或关闭",
            },
        },
        "scenes": scenes,
    }
    with open(OUT / "manifest.json", "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    return manifest


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    summary = []
    for sc in SCENES:
        far, mid, near, light, comp = build_from_plate(sc["id"], sc["plate"], sc)
        files = save_variants(sc["id"], far, mid, near, light, comp,
                              native=sc.get("native", "16x9"), wide_v0=sc.get("wide_v0", 0.03))
        # 统计
        csmall = np.asarray(Image.fromarray(to_u8(comp), "RGB").resize((320, 144), Image.BILINEAR), dtype=np.float32) / 255.0
        lum = csmall[..., 0] * 0.2126 + csmall[..., 1] * 0.7152 + csmall[..., 2] * 0.0722
        st = {
            "id": sc["id"], "name_zh": sc["name_zh"],
            "mean_rgb": [round(float(x) * 255, 1) for x in csmall.mean(axis=(0, 1))],
            "mean_lum": round(float(lum.mean()), 3),
            "dark_lt015_pct": round(float((lum < 0.15).mean() * 100), 1),
            "bright_gt060_pct": round(float((lum > 0.60).mean() * 100), 2),
            "p90": round(float(np.percentile(lum, 90)), 3),
            "files": files,
        }
        summary.append(st)
        print(json.dumps(st, ensure_ascii=False))
        # 预览（与交付裁切一致）
        im_c = Image.fromarray(to_u8(comp), "RGB")
        if sc.get("native", "16x9") == "20x9":
            im_c.crop((294, 0, 294 + 2560, MH)).resize((1280, 720), Image.LANCZOS).save(f"/tmp/prev/{sc['id']}-1280.png")
            im_c.crop((42, 0, 42 + 3116, MH)).resize((844, 390), Image.LANCZOS).save(f"/tmp/prev/{sc['id']}-844.png")
        else:
            im_c.resize((1280, 720), Image.LANCZOS).save(f"/tmp/prev/{sc['id']}-1280.png")
            ch = int(round(MW * 390 / 844))
            y0 = int(round(sc.get("wide_v0", 0.03) * MH))
            y0 = max(0, min(MH - ch, y0))
            im_c.crop((0, y0, MW, y0 + ch)).resize((844, 390), Image.LANCZOS).save(f"/tmp/prev/{sc['id']}-844.png")
    write_manifest(summary)
    with open("/tmp/prev/bg_stats.json", "w") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
