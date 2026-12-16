#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E2 战斗资产重绘（可复现，无扩散模型 / 无随机外部输入）

风格：「暗潮绘本 × 船长日志」= 粗墨线 + 有限色块 + 柔和光晕 + 纸纹颗粒。
输入源：git 基线 commit c82bfafe0830efd241626ea212dc1ef39ea4be68（P18-E3）的 assets/。
输出：覆写/新增 assets/ 下运行期资产；本脚本只放 docs/ 不进发布包。

用法（仓库根目录）：
    python3 docs/handoff/P18-E2/tools/restyle_assets.py all
    python3 docs/handoff/P18-E2/tools/restyle_assets.py ships
    python3 docs/handoff/P18-E2/tools/restyle_assets.py fish
    python3 docs/handoff/P18-E2/tools/restyle_assets.py decor
    python3 docs/handoff/P18-E2/tools/restyle_assets.py codex

复现性：所有噪点由资产名哈希得到固定种子；无时间/环境随机量。
提示词等价记录（程序化重绘指令）：
  「top-down woodcut picture-book ship, thick ink outline, flat limited palette
   (wood browns / verdigris / parchment / coral / amber), paper grain, soft lantern glow,
   distinct silhouette at 40px」——通过确定性 PIL 矢量绘制实现，非差分模型。
"""
from __future__ import annotations

import hashlib
import io
import math
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[4]
BASE = "c82bfafe0830efd241626ea212dc1ef39ea4be68"

# ── 基础色（与 js/artstyle.js 的 ART 同步）────────────────────────────
INK = (7, 20, 17)
PAPER = (216, 199, 164)
PAPER_L = (234, 217, 184)
VERD = (111, 175, 152)
VERD_L = (169, 212, 193)
CORAL = (180, 101, 90)
CORAL_L = (224, 160, 128)
AMBER = (232, 179, 106)
AMBER_L = (246, 215, 156)
ICE = (159, 200, 216)
ICE_L = (214, 238, 245)
INDIGO = (62, 83, 110)
SLATE = (43, 58, 61)
SLATE_L = (126, 150, 148)
WOOD_D = (42, 30, 20)
WOOD = (74, 52, 32)
WOOD_L = (106, 76, 44)


def hex_rgb(h: str):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def seed_of(name: str) -> int:
    return int(hashlib.sha256(name.encode("utf-8")).hexdigest()[:8], 16)


def save_png(path: Path, img: Image.Image, colors: int = 32):
    """统一压成有限色板 PNG（含 alpha），控制包体（上限 4MB）。"""
    q = img.quantize(colors=colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    q.save(path, optimize=True)


def read_baseline(rel: str) -> Image.Image:
    """从 git 基线读取原图（保证脚本可反复在已覆写的工作区运行）。"""
    raw = subprocess.check_output(["git", "show", f"{BASE}:{rel}"], cwd=str(ROOT))
    return Image.open(io.BytesIO(raw)).convert("RGBA")


# ── 通用：有限色块 + 粗墨线 + 纸纹 + 左上受光 ─────────────────────────
def restyle(img: Image.Image, palette, outline=3, rules=None, rim=True,
            grain=3.0, seed=1, alpha_floor=0):
    """把写实/杂色贴图压成同一套绘本语言。

    palette: 暗→亮的有限色列表（hex）；按源图亮度分档平涂。
    rules: [(cond, color_hex)] 保留语义高光（灯火/毒刺/冰蓝等），cond(r,g,b,v) -> bool 数组。
    """
    src = np.asarray(img, dtype=np.float32) / 255.0
    rgb = src[..., :3]
    a = src[..., 3]
    body = a > 0.07
    if not body.any():
        return img
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    v = r * 0.30 + g * 0.59 + b * 0.11
    vals = v[body]
    lo, hi = np.percentile(vals, 3), np.percentile(vals, 97)
    t = np.clip((v - lo) / max(1e-4, hi - lo), 0.0, 1.0)

    pal = np.array([hex_rgb(c) for c in palette], dtype=np.float32) / 255.0
    n = len(pal)
    idx = np.clip((t * n).astype(np.int32), 0, n - 1)
    out = pal[idx]

    # 语义高光规则（保留灯、毒、冰、红布等识别色）
    if rules:
        for cond, col in rules:
            m = body & cond(r, g, b, v)
            if m.any():
                out[m] = np.array(hex_rgb(col), dtype=np.float32) / 255.0

    # 左上受光边：源掩膜向右下平移 1px，边缘落在受光侧 → 提亮一档
    if rim:
        b2 = np.roll(body, (1, 1), axis=(0, 1))
        edge = body & (~b2)
        edge = np.roll(edge, (-1, -1), axis=(0, 1)) & body
        light = pal[-1]
        out[edge] = out[edge] * 0.31 + light * 0.69

    # 纸纹颗粒（确定性）
    rng = np.random.default_rng(seed)
    noise = rng.normal(0.0, grain / 255.0, size=body.shape).astype(np.float32)
    out = np.clip(out + noise[..., None] * body[..., None], 0.0, 1.0)

    # 组装主体
    out_a = np.where(body, np.maximum(a, alpha_floor / 255.0), 0.0)
    body_img = Image.fromarray(
        np.dstack([(out * 255).astype(np.uint8), (out_a * 255).astype(np.uint8)]),
        "RGBA",
    )

    # 粗墨线：对 alpha 做最大值膨胀，只填外圈
    if outline > 0:
        m = Image.fromarray(np.where(body, 255, 0).astype(np.uint8), "L")
        k = outline * 2 + 1
        dil = np.asarray(m.filter(ImageFilter.MaxFilter(k))) > 127
        ring = dil & (~body)
        ink = np.zeros((*body.shape, 4), dtype=np.uint8)
        ink[..., 0], ink[..., 1], ink[..., 2] = INK
        ink[..., 3] = np.where(ring, 255, 0).astype(np.uint8)
        ink_img = Image.fromarray(ink, "RGBA")
        return Image.alpha_composite(ink_img, body_img)
    return body_img


# ── 鱼：九种敌鱼贴图（保留原剪影，统一色块与墨线）──────────────────────
FISH_PALETTES = {
    "assets/sprites/fish_common.png": (["#071411", "#173F48", "#2E6470", "#7FB6B4", "#DCE8DC"], 3, [
        (lambda r, g, b, v: (b > r * 1.18) & (g > r * 1.05) & (v > 0.62), "#A9D4C1"),
    ]),
    "assets/sprites/fish_barracuda.png": (["#071411", "#16303A", "#28505E", "#5E8C98", "#CFE2E0"], 3, [
        (lambda r, g, b, v: (b > r * 1.3) & (v > 0.55), "#A8D8E0"),
    ]),
    "assets/sprites/fish_armored.png": (["#071411", "#1E2628", "#37464E", "#6E5A3C", "#D8C7A4"], 3, [
        (lambda r, g, b, v: (r > b * 1.35) & (g > b * 1.15) & (v > 0.34), "#E8C27A"),
    ]),
    "assets/sprites/fish_poison.png": (["#071411", "#1C2C1C", "#33502E", "#6A8A48", "#C6D688"], 3, [
        (lambda r, g, b, v: (g > r * 1.15) & (g > b * 1.3) & (v > 0.50), "#B8D47A"),
    ]),
    "assets/sprites/fish_puffer.png": (["#071411", "#231E1A", "#403226", "#7A5238", "#DCB47A"], 3, [
        (lambda r, g, b, v: (r > g * 1.22) & (g > b * 1.3) & (v > 0.42), "#E89A5C"),
    ]),
    "assets/sprites/fish_eel.png": (["#071411", "#101A34", "#20365E", "#3E6E8E", "#B8E4F0"], 3, [
        (lambda r, g, b, v: (b > r * 1.5) & (v > 0.60), "#A8E4F4"),
    ]),
    "assets/sprites/fish_angler.png": (["#071411", "#1C1612", "#33261C", "#5A4430", "#C9B48C"], 3, [
        (lambda r, g, b, v: (r > b * 1.5) & (g > b * 1.15) & (v > 0.55), "#F2C272"),
    ]),
    "assets/sprites/fish_herring.png": (["#071411", "#243438", "#4C6266", "#8EA4A6", "#E0EAE4"], 3, [
        (lambda r, g, b, v: (v > 0.82), "#F2ECD8"),
    ]),
    "assets/sprites/fish_elite.png": (["#071411", "#182422", "#2A3E3A", "#48645C", "#B8A074"], 3, [
        (lambda r, g, b, v: (b > r * 1.4) & (g > r * 1.15) & (v > 0.45), "#9FD8F0"),
        (lambda r, g, b, v: (r > b * 1.4) & (g > b * 1.15) & (v > 0.42), "#D8C7A4"),
    ]),
    "assets/sprites/shark.png": (["#071411", "#141F22", "#26383E", "#4E6C70", "#C2D4D0"], 3, [
        (lambda r, g, b, v: (v > 0.72), "#D8E6E2"),
    ]),
}


def do_fish():
    for rel, (pal, outline, rules) in FISH_PALETTES.items():
        img = read_baseline(rel)
        out = restyle(img, pal, outline=outline, rules=rules, grain=3.2, seed=seed_of(rel))
        save_png(ROOT / rel, out, 32)
        print("fish", rel, out.size, (ROOT / rel).stat().st_size)


# ── 场景摆件 / 事件物件 / 图鉴素材 ───────────────────────────────────
DECOR = {
    "assets/sprites/hut_stilt.png": (["#071411", "#1A130D", "#2E2116", "#4A3420", "#8E6E44", "#D8C7A4"], 4, [
        (lambda r, g, b, v: (r > g * 1.18) & (g > b * 1.25) & (v > 0.38), "#E8B36A"),
    ]),
    "assets/sprites/boat_row.png": (["#071411", "#17120D", "#2A2017", "#46331F", "#7E6038", "#C9B48C"], 3, [
        (lambda r, g, b, v: (r > g * 1.2) & (g > b * 1.2) & (v > 0.45), "#D8C7A4"),
    ]),
    "assets/sprites/wreck.png": (["#071411", "#121A19", "#22302C", "#3A3426", "#6A5A3C", "#B8A67C"], 4, [
        (lambda r, g, b, v: (b > r * 1.12) & (v > 0.46), "#6FAF98"),
    ]),
    "assets/sprites/lighthouse.png": (["#071411", "#111819", "#263436", "#46585A", "#8E9C96", "#D8C7A4"], 4, [
        (lambda r, g, b, v: (r > g * 1.22) & (r > b * 1.15) & (v > 0.30), "#B4655A"),
        (lambda r, g, b, v: (r > g * 1.1) & (g > b * 1.35) & (v > 0.55), "#F2C272"),
    ]),
    "assets/sprites/kelp.png": (["#071411", "#0C1C16", "#173326", "#2A5038", "#4E7A50", "#A8C480"], 3, []),
    "assets/sprites/net_rack.png": (["#071411", "#17120D", "#2A2017", "#443220", "#7A5C36", "#C9B48C"], 3, [
        (lambda r, g, b, v: (g > r * 1.12) & (g > b * 1.15) & (v > 0.45), "#8FC4B0"),
    ]),
    "assets/sprites/event_chest.png": (["#071411", "#1A130C", "#332416", "#584022", "#9A7838", "#E8C27A"], 4, [
        (lambda r, g, b, v: (r > g * 1.15) & (g > b * 1.3) & (v > 0.52), "#F2C272"),
    ]),
    "assets/sprites/event_altar.png": (["#071411", "#121A18", "#22322E", "#3A504A", "#6E867C", "#C8D0BA"], 4, [
        (lambda r, g, b, v: (g > r * 1.15) & (b > r * 1.05) & (v > 0.55), "#8FC4B0"),
    ]),
    "assets/sprites/event_merchant.png": (["#071411", "#1A130D", "#302216", "#4E3820", "#8A6A3E", "#D8C7A4"], 4, [
        (lambda r, g, b, v: (r > g * 1.18) & (g > b * 1.25) & (v > 0.40), "#E8B36A"),
    ]),
    "assets/sprites/event_stormEye.png": (["#071411", "#0C1626", "#182C46", "#2E4E6C", "#6A94B0", "#CFE4EC"], 4, [
        (lambda r, g, b, v: (b > r * 1.35) & (v > 0.52), "#9FD8EA"),
    ]),
    "assets/sprites/event_survivor.png": (["#071411", "#1A140E", "#2E2418", "#4C3A24", "#8A6E44", "#D8C7A4"], 4, [
        (lambda r, g, b, v: (r > g * 1.25) & (r > b * 1.2) & (v > 0.34), "#B4655A"),
    ]),
}


def do_decor():
    for rel, (pal, outline, rules) in DECOR.items():
        img = read_baseline(rel)
        out = restyle(img, pal, outline=outline, rules=rules, grain=3.6, seed=seed_of(rel))
        save_png(ROOT / rel, out, 32)
        print("decor", rel, out.size, (ROOT / rel).stat().st_size)


CODEX_BOSS = {
    "assets/codex/boss_reef.png": ("reef", ["#071411", "#2A1A1E", "#4A2C2A", "#7A4A3E", "#B4655A", "#E0A080"]),
    "assets/codex/boss_reef_close.png": ("reef", ["#071411", "#2A1A1E", "#4A2C2A", "#7A4A3E", "#B4655A", "#E0A080"]),
    "assets/codex/boss_ice.png": ("ice", ["#071411", "#0E1C26", "#1C3444", "#33586C", "#6E98AA", "#CFEAF2"]),
    "assets/codex/boss_ice_close.png": ("ice", ["#071411", "#0E1C26", "#1C3444", "#33586C", "#6E98AA", "#CFEAF2"]),
    "assets/codex/boss_village.png": ("village", ["#071411", "#1C120C", "#2E1C12", "#4A2C18", "#8A5A32", "#E8B36A"]),
    "assets/codex/boss_village_close.png": ("village", ["#071411", "#1C120C", "#2E1C12", "#4A2C18", "#8A5A32", "#E8B36A"]),
    "assets/codex/boss_graveyard.png": ("graveyard", ["#071411", "#161C18", "#26302A", "#3E3A2C", "#6E6044", "#C9B48C"]),
    "assets/codex/boss_graveyard_close.png": ("graveyard", ["#071411", "#161C18", "#26302A", "#3E3A2C", "#6E6044", "#C9B48C"]),
    "assets/codex/boss_trench.png": ("trench", ["#071411", "#0A1420", "#16283C", "#294664", "#5A84A4", "#BFE0EC"]),
    "assets/codex/boss_trench_close.png": ("trench", ["#071411", "#0A1420", "#16283C", "#294664", "#5A84A4", "#BFE0EC"]),
    "assets/boss/boss_beast.png": ("reef", ["#071411", "#122022", "#1E3438", "#2E4E52", "#587C78", "#B8D0C4"]),
    "assets/boss/boss_nest.png": ("reef", ["#071411", "#2A181C", "#48282C", "#70443C", "#B4655A", "#E0A080"]),
}

CODEX_FISH = {
    "assets/codex/fish_common_art.png": (["#071411", "#173F48", "#2E6470", "#7FB6B4", "#DCE8DC"], 2, []),
    "assets/codex/fish_swift_art.png": (["#071411", "#16303A", "#28505E", "#5E8C98", "#CFE2E0"], 2, []),
    "assets/codex/fish_armored_art.png": (["#071411", "#1E2628", "#37464E", "#6E5A3C", "#D8C7A4"], 2, []),
    "assets/codex/fish_poison_art.png": (["#071411", "#1C2C1C", "#33502E", "#6A8A48", "#C6D688"], 2, []),
    "assets/codex/fish_puffer_art.png": (["#071411", "#231E1A", "#403226", "#7A5238", "#DCB47A"], 2, []),
    "assets/codex/fish_eel_art.png": (["#071411", "#101A34", "#20365E", "#3E6E8E", "#B8E4F0"], 2, []),
    "assets/codex/fish_angler_art.png": (["#071411", "#1C1612", "#33261C", "#5A4430", "#C9B48C"], 2, []),
    "assets/codex/fish_herring_art.png": (["#071411", "#243438", "#4C6266", "#8EA4A6", "#E0EAE4"], 2, []),
    "assets/codex/fish_elite_art.png": (["#071411", "#182422", "#2A3E3A", "#48645C", "#B8A074"], 2, []),
}

CODEX_MAPS = {
    "assets/codex/map_lagoon.png": (["#071411", "#0C2C30", "#174A48", "#3A7264", "#C9B98C", "#EAD9B8"], 3, [
        (lambda r, g, b, v: (r > g * 1.15) & (g > b * 1.1) & (v > 0.42), "#E0886A"),
    ]),
    "assets/codex/map_strait.png": (["#071411", "#112C39", "#254A5C", "#5A8CA0", "#B8E0EC", "#E0F2F8"], 3, [
        (lambda r, g, b, v: (b > r * 1.12) & (v > 0.48), "#B8E0EC"),
    ]),
    "assets/codex/map_isles.png": (["#071411", "#122D26", "#24483A", "#4A7058", "#C6B389", "#EAD9B8"], 3, [
        (lambda r, g, b, v: (r > g * 1.15) & (g > b * 1.1) & (v > 0.45), "#E8A25E"),
    ]),
    "assets/codex/map_abyss.png": (["#071411", "#0C1D17", "#1A3328", "#335244", "#7A6B4A", "#D8C7A4"], 3, []),
    "assets/codex/map_vortex.png": (["#071411", "#081420", "#152C46", "#2C4E70", "#8FB8E0", "#D8EEF8"], 3, [
        (lambda r, g, b, v: (r > g * 1.12) & (v > 0.45), "#D8806A"),
    ]),
}


def do_codex():
    for rel, (biome, pal) in CODEX_BOSS.items():
        img = read_baseline(rel)
        rules = []
        if biome in ("village", "reef"):
            rules.append((lambda r, g, b, v: (r > g * 1.22) & (g > b * 1.18) & (v > 0.42), "#E8B36A"))
        if biome == "ice":
            rules.append((lambda r, g, b, v: (b > r * 1.2) & (v > 0.58), "#D6EEF5"))
        if biome == "trench":
            rules.append((lambda r, g, b, v: (b > r * 1.25) & (v > 0.58), "#9FD8EA"))
        out = restyle(img, pal, outline=3, rules=rules, grain=4.0, seed=seed_of(rel))
        save_png(ROOT / rel, out, 32)
        print("codex-boss", rel, out.size, (ROOT / rel).stat().st_size)
    for rel, (pal, outline, rules) in CODEX_FISH.items():
        img = read_baseline(rel)
        out = restyle(img, pal, outline=outline, rules=rules, grain=3.0, seed=seed_of(rel))
        save_png(ROOT / rel, out, 32)
        print("codex-fish", rel, out.size, (ROOT / rel).stat().st_size)
    for rel, (pal, outline, rules) in CODEX_MAPS.items():
        img = read_baseline(rel)
        out = restyle(img, pal, outline=outline, rules=rules, grain=4.0, seed=seed_of(rel))
        save_png(ROOT / rel, out, 32)
        print("codex-map", rel, out.size, (ROOT / rel).stat().st_size)


# ── 5 艘船：程序化俯视重绘（40px 剪影各不同）──────────────────────────
SHIP_W, SHIP_H = 200, 480
SS = 4  # 超采样倍数


def _scale_pts(pts):
    return [(x * SS, y * SS) for x, y in pts]


def _line(draw, pts, color, w):
    seq = _scale_pts(pts)
    draw.line(seq + [seq[0]], fill=color, width=max(1, int(round(w * SS))), joint="curve")
    r = max(1, int(round(w * SS / 2)))
    for x, y in seq:
        draw.ellipse([x - r, y - r, x + r, y + r], fill=color)


def _poly(draw, pts, fill, ink=None, lw=4):
    seq = _scale_pts(pts)
    draw.polygon(seq, fill=fill)
    if ink is not None:
        _line(draw, pts, ink, lw)


def _ellipse(draw, cx, cy, rx, ry, fill, ink=None, lw=3):
    box = [(cx - rx) * SS, (cy - ry) * SS, (cx + rx) * SS, (cy + ry) * SS]
    draw.ellipse(box, fill=fill, outline=ink, width=max(1, int(round(lw * SS))))


def _profile(cx, prof):
    """prof: [(t, half_w_frac_of_W)] 对称船体剖面 → 闭合多边形。"""
    right = [(cx + w * SHIP_W, t * SHIP_H) for t, w in prof]
    left = [(cx - w * SHIP_W, t * SHIP_H) for t, w in reversed(prof)]
    return right + left


def _inset(prof, sx, sy=1.0, cy=SHIP_H * 0.5):
    """把剖面按比例内缩（甲板/舷墙）。"""
    return [(t, w * sx) for t, w in prof]


def _draw_ship(kind: str) -> Image.Image:
    W, H = SHIP_W, SHIP_H
    cx = W / 2
    img = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # 剖面与专属船体配色
    if kind == "sail":
        prof = [(0.035, 0.02), (0.075, 0.075), (0.16, 0.19), (0.30, 0.34), (0.44, 0.42),
                (0.58, 0.44), (0.72, 0.43), (0.84, 0.38), (0.925, 0.29), (0.975, 0.18), (0.992, 0.10)]
        hull_fill, deck_fill, accent, trim = WOOD_D, WOOD_L, VERD, VERD_L
    elif kind == "ram":
        prof = [(0.06, 0.03), (0.11, 0.12), (0.20, 0.28), (0.32, 0.40), (0.46, 0.46),
                (0.60, 0.47), (0.74, 0.45), (0.86, 0.40), (0.945, 0.31), (0.985, 0.17)]
        hull_fill, deck_fill, accent, trim = (36, 46, 48), (74, 86, 84), CORAL, CORAL_L
    elif kind == "lantern":
        prof = [(0.045, 0.02), (0.09, 0.11), (0.21, 0.24), (0.36, 0.36), (0.52, 0.43),
                (0.66, 0.44), (0.80, 0.45), (0.90, 0.41), (0.965, 0.30), (0.992, 0.16)]
        hull_fill, deck_fill, accent, trim = (52, 44, 30), (98, 80, 50), AMBER, AMBER_L
    elif kind == "icebreaker":
        prof = [(0.14, 0.14), (0.19, 0.26), (0.31, 0.39), (0.46, 0.46), (0.60, 0.48),
                (0.74, 0.46), (0.86, 0.41), (0.945, 0.32), (0.985, 0.18)]
        hull_fill, deck_fill, accent, trim = (28, 42, 52), (70, 98, 112), ICE, ICE_L
    else:  # fisher
        prof = [(0.055, 0.03), (0.11, 0.12), (0.22, 0.26), (0.36, 0.38), (0.50, 0.45),
                (0.64, 0.47), (0.78, 0.46), (0.89, 0.40), (0.955, 0.29), (0.988, 0.15)]
        hull_fill, deck_fill, accent, trim = (60, 44, 28), (118, 92, 54), VERD, AMBER

    # 0) 专属外轮廓附件（先画，让主船体压在上面形成一体墨线；40px 剪影靠这些外凸区分）
    if kind == "ram":
        # 撞角铁喙（大三角，剪影读成箭头）+ 倒钩 + 两舷铁甲
        _poly(d, [(cx, -0.115 * H), (cx + 0.20 * W, 0.17 * H), (cx + 0.24 * W, 0.27 * H),
                  (cx - 0.24 * W, 0.27 * H), (cx - 0.20 * W, 0.17 * H)], (30, 40, 44), INK, 5.0)
        _poly(d, [(cx, 0.02 * H), (cx + 0.10 * W, 0.19 * H), (cx - 0.10 * W, 0.19 * H)], SLATE_L, INK, 2.2)
        for s in (-1, 1):
            _poly(d, [(cx + s * 0.22 * W, 0.19 * H), (cx + s * 0.34 * W, 0.23 * H),
                      (cx + s * 0.25 * W, 0.31 * H)], SLATE, INK, 3.2)
            _poly(d, [(cx + s * 0.42 * W, 0.34 * H), (cx + s * 0.58 * W, 0.39 * H),
                      (cx + s * 0.58 * W, 0.77 * H), (cx + s * 0.41 * W, 0.82 * H)], (38, 48, 50), INK, 4.2)
            for yy in (0.46, 0.58, 0.70):
                _ellipse(d, cx + s * 0.50 * W, yy * H, 3.4, 3.4, PAPER, INK, 1.2)
    elif kind == "icebreaker":
        for s in (-1, 1):
            # 双叉冰首：更长更外张
            _poly(d, [(cx + s * 0.11 * W, 0.19 * H), (cx + s * 0.21 * W, -0.065 * H),
                      (cx + s * 0.035 * W, 0.035 * H), (cx + s * 0.025 * W, 0.21 * H)], ICE, INK, 5.0)
            _poly(d, [(cx + s * 0.185 * W, -0.035 * H), (cx + s * 0.20 * W, -0.06 * H),
                      (cx + s * 0.09 * W, 0.055 * H)], ICE_L, None)
            # 肩部冰甲：外凸锯齿
            _poly(d, [(cx + s * 0.29 * W, 0.34 * H), (cx + s * 0.58 * W, 0.41 * H),
                      (cx + s * 0.50 * W, 0.50 * H), (cx + s * 0.60 * W, 0.58 * H),
                      (cx + s * 0.42 * W, 0.63 * H), (cx + s * 0.29 * W, 0.53 * H)], (54, 84, 98), INK, 3.8)
    elif kind == "lantern":
        # 艉部大灯架（外凸圆笼，剪影认得出灯船）+ 两舷渔网浮球
        _ellipse(d, cx, 0.985 * H, 0.155 * W, 0.105 * H, (30, 26, 20), INK, 4.5)
        for s in (-1, 1):
            for yy in (0.44, 0.58, 0.72):
                _ellipse(d, cx + s * 0.49 * W, yy * H, 0.075 * W, 0.040 * H, PAPER, INK, 3.2)
                _ellipse(d, cx + s * 0.49 * W, yy * H, 0.036 * W, 0.020 * H, (30, 26, 20), None)
    elif kind == "fisher":
        # 两舷外伸浮筒（与船体留缝）+ 横梁；剪影最宽、最“渔”
        for s in (-1, 1):
            _poly(d, [(cx + s * 0.60 * W, 0.24 * H), (cx + s * 0.70 * W, 0.33 * H),
                      (cx + s * 0.70 * W, 0.73 * H), (cx + s * 0.60 * W, 0.82 * H),
                      (cx + s * 0.53 * W, 0.73 * H), (cx + s * 0.53 * W, 0.33 * H)], WOOD, INK, 4.4)
        for yy in (0.36, 0.70):
            _line(d, [(cx - 0.52 * W, yy * H), (cx + 0.52 * W, yy * H)], INK, 4.2)
            _line(d, [(cx - 0.52 * W, yy * H), (cx + 0.52 * W, yy * H)], WOOD_L, 2.2)
        # 艉部双灯柱（伸出船尾，形成两个尾灯剪影）
        for s in (-1, 1):
            _line(d, [(cx + s * 0.19 * W, 0.86 * H), (cx + s * 0.19 * W, 1.035 * H)], INK, 5.5)
            _line(d, [(cx + s * 0.19 * W, 0.86 * H), (cx + s * 0.19 * W, 1.035 * H)], WOOD_L, 2.4)
            _ellipse(d, cx + s * 0.19 * W, 1.02 * H, 0.070 * W, 0.070 * W, AMBER, INK, 3.4)
    elif kind == "sail":
        # 细长艏斜桅（尖头剪影）+ 三对明显外凸的炮口
        _line(d, [(cx, 0.06 * H), (cx, -0.025 * H)], INK, 6.5)
        _line(d, [(cx, 0.06 * H), (cx, -0.02 * H)], PAPER, 2.4)
        for s in (-1, 1):
            for yy in (0.44, 0.56, 0.68):
                _ellipse(d, cx + s * 0.44 * W, yy * H, 0.050 * W, 0.038 * H, (34, 40, 40), INK, 3.2)
                _ellipse(d, cx + s * 0.55 * W, yy * H, 0.032 * W, 0.024 * H, SLATE_L, INK, 2.4)

    # 1) 主船体（墨线粗轮廓）
    hull = _profile(cx, prof)
    _poly(d, hull, hull_fill, INK, 5.2)
    # 左侧受光色块（平涂一档）
    _poly(d, [(cx - 0.0 * W, 0.10 * H), (cx - 0.30 * W, 0.28 * H), (cx - 0.42 * W, 0.54 * H),
              (cx - 0.34 * W, 0.84 * H), (cx - 0.10 * W, 0.94 * H), (cx - 0.06 * W, 0.50 * H)],
          tuple(min(255, int(c * 1.22 + 18)) for c in hull_fill), None)
    # 右侧背光色块
    _poly(d, [(cx + 0.0 * W, 0.10 * H), (cx + 0.30 * W, 0.28 * H), (cx + 0.42 * W, 0.54 * H),
              (cx + 0.34 * W, 0.84 * H), (cx + 0.10 * W, 0.94 * H), (cx + 0.06 * W, 0.50 * H)],
          tuple(max(0, int(c * 0.72 - 4)) for c in hull_fill), None)

    # 2) 舷墙 + 甲板内缩
    gun = _profile(cx, [(t, w * 0.90) for t, w in prof])
    _poly(d, gun, accent if kind in ("sail", "fisher") else hull_fill, INK, 3.0)
    deck_prof = [(t, w * 0.70) for t, w in prof if 0.08 < t < 0.95]
    deck_prof = [(0.09, 0.24)] + deck_prof[1:-1] + [(0.94, 0.20)]
    deck = _profile(cx, deck_prof)
    _poly(d, deck, deck_fill, INK, 2.6)

    # 3) 甲板板缝 + 中龙骨（有限线条）
    for frac in (-0.42, -0.20, 0.0, 0.20, 0.42):
        pts = []
        for t, w in [(0.13, 0.20), (0.30, 0.33), (0.50, 0.40), (0.70, 0.38), (0.88, 0.24)]:
            pts.append((cx + frac * w * W, t * H))
        _line(d, pts, tuple(max(0, int(c * 0.68)) for c in deck_fill), 1.6 if frac else 2.6)

    # 4) 桅座（与 ship.js 的两桅落点对齐：-0.154H / +0.175H 相对中心）
    for my, mr in ((0.346 * H, 15), (0.675 * H, 17)):
        _ellipse(d, cx, my, mr, mr, WOOD_D, INK, 3.2)
        _ellipse(d, cx, my, mr * 0.62, mr * 0.62, PAPER, INK, 2.2)
        _ellipse(d, cx, my, mr * 0.26, mr * 0.26, WOOD_D, None)

    # 5) 艉楼（船尾高台）+ 暖窗
    stern_y0 = 0.775 * H
    _poly(d, [(cx - 0.30 * W, stern_y0), (cx + 0.30 * W, stern_y0),
              (cx + 0.24 * W, 0.935 * H), (cx - 0.24 * W, 0.935 * H)], WOOD_D, INK, 3.4)
    _poly(d, [(cx - 0.24 * W, stern_y0 + 10), (cx + 0.24 * W, stern_y0 + 10),
              (cx + 0.20 * W, stern_y0 + 30), (cx - 0.20 * W, stern_y0 + 30)], WOOD, INK, 2.0)
    for wx in (-0.12, 0.0, 0.12):
        _ellipse(d, cx + wx * W, 0.885 * H, 4.6, 5.6, AMBER_L, INK, 1.8)

    # 6) 船型识别细节
    if kind == "sail":
        # 两舷铜绿饰条 + 船头纹章
        for s in (-1, 1):
            _line(d, [(cx + s * 0.22 * W, 0.20 * H), (cx + s * 0.40 * W, 0.42 * H),
                      (cx + s * 0.39 * W, 0.74 * H), (cx + s * 0.25 * W, 0.86 * H)], VERD, 4.2)
        _poly(d, [(cx, 0.105 * H), (cx + 0.075 * W, 0.20 * H), (cx, 0.30 * H),
                  (cx - 0.075 * W, 0.20 * H)], VERD, INK, 2.4)
        _poly(d, [(cx, 0.145 * H), (cx + 0.036 * W, 0.20 * H), (cx, 0.255 * H),
                  (cx - 0.036 * W, 0.20 * H)], PAPER, INK, 1.6)
    elif kind == "ram":
        # 铁甲板与珊瑚警示条
        for s in (-1, 1):
            for yy in (0.40, 0.52, 0.64):
                _poly(d, [(cx + s * 0.30 * W, yy * H - 12), (cx + s * 0.41 * W, yy * H - 8),
                          (cx + s * 0.40 * W, yy * H + 12), (cx + s * 0.29 * W, yy * H + 9)], (44, 56, 58), INK, 2.4)
                _ellipse(d, cx + s * 0.36 * W, yy * H, 3.0, 3.0, PAPER, INK, 1.4)
        _line(d, [(cx - 0.14 * W, 0.20 * H), (cx + 0.14 * W, 0.20 * H)], CORAL, 5.0)
        _line(d, [(cx, 0.06 * H), (cx, 0.22 * H)], PAPER, 2.4)
    elif kind == "lantern":
        # 艉部大灯 + 船头小灯 + 两舷渔网
        _ellipse(d, cx, 0.985 * H, 0.105 * W, 0.074 * H, (34, 30, 22), INK, 3.6)
        _ellipse(d, cx, 0.985 * H, 0.070 * W, 0.050 * H, AMBER, INK, 2.4)
        _ellipse(d, cx, 0.985 * H, 0.030 * W, 0.022 * H, AMBER_L, None)
        _poly(d, [(cx, 0.075 * H), (cx + 0.055 * W, 0.15 * H), (cx, 0.24 * H),
                  (cx - 0.055 * W, 0.15 * H)], (40, 34, 24), INK, 2.4)
        _ellipse(d, cx, 0.155 * H, 0.032 * W, 0.032 * W, AMBER, INK, 2.0)
        for s in (-1, 1):
            for i in range(3):
                yy = (0.42 + i * 0.13) * H
                d.arc([(cx + s * 0.33 * W - 0.10 * W) * SS, (yy - 0.07 * H) * SS,
                       (cx + s * 0.33 * W + 0.10 * W) * SS, (yy + 0.07 * H) * SS],
                      0 if s > 0 else 150, 210 if s > 0 else 360, fill=PAPER, width=int(2.4 * SS))
    elif kind == "icebreaker":
        # 冰甲块 + 霜线
        for s in (-1, 1):
            _poly(d, [(cx + s * 0.16 * W, 0.28 * H), (cx + s * 0.30 * W, 0.34 * H),
                      (cx + s * 0.26 * W, 0.42 * H), (cx + s * 0.14 * W, 0.34 * H)], ICE_L, INK, 2.2)
            _line(d, [(cx + s * 0.30 * W, 0.46 * H), (cx + s * 0.38 * W, 0.66 * H),
                      (cx + s * 0.30 * W, 0.82 * H)], ICE, 3.6)
        _line(d, [(cx, 0.20 * H), (cx, 0.82 * H)], ICE, 3.2)
        _line(d, [(cx - 0.10 * W, 0.32 * H), (cx + 0.10 * W, 0.32 * H)], PAPER, 2.4)
    else:  # fisher
        # 渔网浮球 + 甲板鱼筐 + 铜绿条
        for s in (-1, 1):
            for i, yy in enumerate((0.42, 0.56, 0.70)):
                _ellipse(d, cx + s * 0.36 * W, yy * H, 8, 8, VERD if i % 2 else CORAL, INK, 2.2)
            _line(d, [(cx + s * 0.24 * W, 0.24 * H), (cx + s * 0.39 * W, 0.42 * H),
                      (cx + s * 0.36 * W, 0.72 * H)], PAPER, 2.6)
        # 双灯柱
        for s in (-1, 1):
            _ellipse(d, cx + s * 0.19 * W, 1.02 * H, 0.035 * W, 0.048 * H, AMBER, None)
            _ellipse(d, cx + s * 0.19 * W, 1.02 * H, 0.012 * W, 0.016 * H, AMBER_L, None)
        for bx in (-0.14, 0.0, 0.14):
            _ellipse(d, cx + bx * W, 0.56 * H, 12, 9, WOOD_L, INK, 2.0)
            _line(d, [(cx + bx * W - 8, 0.56 * H), (cx + bx * W + 8, 0.56 * H)], WOOD_D, 1.6)

    # 7) 灯光柔和光晕（最后叠，低透明；不遮轮廓）
    glow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    lamps = []
    if kind == "lantern":
        lamps = [(cx, 0.985 * H, 46, 0.40), (cx, 0.155 * H, 28, 0.30)]
    elif kind == "fisher":
        lamps = [(cx - 0.19 * W, 1.02 * H, 30, 0.34), (cx + 0.19 * W, 1.02 * H, 30, 0.34)]
    else:
        for wx in (-0.12, 0.0, 0.12):
            lamps.append((cx + wx * W, 0.885 * H, 16, 0.26))
    for lx, ly, lr, la in lamps:
        for k, a in ((1.0, 0.22), (0.66, 0.34), (0.36, 0.55)):
            gd.ellipse([(lx - lr * k) * SS, (ly - lr * k) * SS, (lx + lr * k) * SS, (ly + lr * k) * SS],
                       fill=(*AMBER, int(255 * la * a)))
    img = Image.alpha_composite(img, glow)
    out = img.resize((W, H), Image.LANCZOS)
    return out


def do_ships():
    out_dir = ROOT / "assets/sprites"
    mapping = {
        "sail": "ship_main_hull.png",
        "ram": "ship_ram_hull.png",
        "lantern": "ship_lantern_hull.png",
        "icebreaker": "ship_icebreaker_hull.png",
        "fisher": "ship_fisher_hull.png",
    }
    for kind, fname in mapping.items():
        im = _draw_ship(kind)
        p = out_dir / fname
        save_png(p, im, 64)
        print("ship", kind, p.name, im.size, p.stat().st_size)


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    if cmd in ("fish", "all"):
        do_fish()
    if cmd in ("decor", "all"):
        do_decor()
    if cmd in ("codex", "all"):
        do_codex()
    if cmd in ("ships", "all"):
        do_ships()


if __name__ == "__main__":
    main()
