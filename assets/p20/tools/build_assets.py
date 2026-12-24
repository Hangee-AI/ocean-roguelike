#!/usr/bin/env python3
"""P20-06 「墨海手记」全套图标 / 关键插画 / 卡牌 9-slice 可复现构建脚本。

用法（仓库根执行）：
  python3 assets/p20/tools/build_assets.py

流程：几何 SVG 源码 → Chromium 无头栅格化（透明底）→ PNG/WebP 导出
      → 预览/对照图 → artpack-manifest.json（P20-INT5 起与 P20-10 运行时 manifest.json 分流）→ first48h 先行包 → 自检。
只依赖：Python3 + Pillow + 本机 /opt/google/chrome/chrome。
全部图形为自绘矢量（无外部图片、无字体嵌入、无 AI 位图）。
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent                      # assets/p20
REPO = ROOT.parent.parent               # repo root
sys.path.insert(0, str(HERE))

from p20lib import (svg, svg_art, TOKENS, INK, TIDE, WAVE, BRASS, BONE, CINNABAR,
                    SW_MAIN, SW_DETAIL, SW_LIGHT)
import icons_weapons as iw
import icons_content as ic
import art_ships as sh
import art_emblems as em
import art_cards as ac

CHROME = "/opt/google/chrome/chrome"
TMP = Path(tempfile.mkdtemp(prefix="p20build_"))

CATEGORIES = [
    ("weapons", "武器", iw.WEAPONS, "CONFIG.weapons / codexdata.WEAPON_ORDER"),
    ("evolutions", "进化", iw.EVOLUTIONS, "CONFIG.evolution / codexdata.EVOLUTIONS"),
    ("passives", "被动", iw.PASSIVES, "CONFIG.weapons / codexdata.PASSIVE_ORDER"),
    ("items", "道具", ic.ITEMS, "CONFIG.items / codexdata.ITEM_ORDER"),
    ("contracts", "契约", ic.CONTRACTS, "js/contracts.js CONTRACT_ORDER"),
    ("endgames", "终局", ic.ENDGAMES, "content.BIOME_BOSSES"),
    ("anomalies", "异象", ic.ANOMALIES, "js/anomalies.js ANOMALY_ORDER / anomaly_<id>"),
    ("maps", "地图", ic.MAPS, "codexdata.MAP_ORDER"),
    ("modes", "模式", ic.MODES, "menu.js / longline.js / trials.js / modes.js / endless.js / challenges.js / pvp"),
    ("nav", "导航", ic.NAV, "P20 提案键（UI 导航）"),
    ("status", "状态", ic.STATUS, "statusConfig.STATUS / CONFIG.fish.poison / hud.ULTIMATE"),
]

CONTRACT_MECH = {
    "heavyTide": "CONTRACTS.heavyTide（重潮：敌强换遗物/卡质）",
    "calmSea": "CONTRACTS.calmSea（静海：封炮换遗物）",
    "sacrifice": "CONTRACTS.sacrifice（献祭：船体换舷炮进化）",
}

ANOMALY_MECH = {
    "reverseTide": "ANOMALIES.reverseTide（单向流推船推鱼）",
    "thunderstorm": "ANOMALIES.thunderstorm（周期落雷区·引鱼入圈）",
    "bloodMoon": "ANOMALIES.bloodMoon（治疗削弱·精英厚赏）",
    "fishRun": "ANOMALIES.fishRun（大群鲱鱼潮）",
    "driftFog": "ANOMALIES.driftFog（低能见度·高亮灯塔宝箱）",
    "goldTide": "ANOMALIES.goldTide（金鱼金箱·追宝取舍）",
}

MODE_CODE = {
    "story": "worlddata.REGION_ORDER（剧情海图）",
    "coop": "modes.js CoopMode（同屏双人）",
    "endless": "endless.js EndlessMode（无尽航行）",
    "no_supply": "challenges.js CHALLENGES.no_supply（断粮航线）",
    "bare_hull": "challenges.js CHALLENGES.bare_hull（残躯试航）",
    "boss_rush": "trials.js BOSS_RUSH / longline.js（海王试炼）",
    "daily_tide": "trials.js DAILY_TIDE / longline.js（每日潮汐）",
    "pvp": "pvp/rules.js（竞技场 1v1）",
}

SHIP_CODE_ID = {
    "sail": "sail",
    "ram": "ram",
    "lantern": "lantern",
    "icebreaker": "ship_icebreaker",
    "fisher": "ship_fisher",
}

FONT_SERIF = "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"
FONT_SANS = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
FONT_MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.truetype(FONT_SERIF, size)


def write_text(path: Path, text: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def save_png_webp(img: Image.Image, png_path: Path, webp_path: Path | None = None, optimize=True):
    png_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(png_path, "PNG", optimize=optimize)
    if webp_path is not None:
        webp_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(webp_path, "WEBP", quality=92, method=6)


def render_grid(svgs, cell, cols, out_path: Path, bg_transparent=True):
    """将 [(key, svg_text)] 以绝对定位网格渲染成一张透明/指定背景图并返回 PIL Image。"""
    tmpdir = Path(tempfile.mkdtemp(dir=TMP))
    rows = (len(svgs) + cols - 1) // cols
    w, h = cols * cell, rows * cell
    parts = [
        '<html><head><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}'
        'img{position:absolute;display:block}</style></head><body>'
    ]
    for idx, (key, text) in enumerate(svgs):
        p = tmpdir / f"{idx:03d}.svg"
        p.write_text('<?xml version="1.0" encoding="UTF-8"?>\n' + text, encoding="utf-8")
        x = (idx % cols) * cell
        y = (idx // cols) * cell
        parts.append(f'<img src="file://{p}" style="left:{x}px;top:{y}px;width:{cell}px;height:{cell}px">')
    parts.append('</body></html>')
    html = tmpdir / "grid.html"
    html.write_text("".join(parts), encoding="utf-8")
    cmd = [
        CHROME, "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
        "--allow-file-access-from-files", "--force-device-scale-factor=1",
        "--no-first-run", "--no-default-browser-check", "--disable-extensions",
        "--mute-audio", "--disable-dev-shm-usage", "--virtual-time-budget=4000",
        f"--user-data-dir={tmpdir / 'profile'}",
        f"--window-size={w},{h}",
    ]
    if bg_transparent:
        cmd.append("--default-background-color=00000000")
    cmd += [f"--screenshot={out_path}", f"file://{html}"]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
    if not Path(out_path).exists():
        raise RuntimeError(f"chromium produced no screenshot: {out_path}")
    return Image.open(out_path).convert("RGBA")


def render_icons(items, cell, cols, out_dir: Path, base: Path, suffix: str, webp_dir: Path | None = None):
    keys = [(f"{cat}_{key}", f"{cat}/{key}", text) for cat, key, text, _ in items]
    sheet_path = TMP / f"icons_{cell}.png"
    sheet = render_grid([(k, t) for k, _, t in keys], cell, cols, sheet_path)
    rows = (len(keys) + cols - 1) // cols
    assert sheet.size == (cols * cell, rows * cell), sheet.size
    for idx, (_, rel, _) in enumerate(keys):
        x = (idx % cols) * cell
        y = (idx // cols) * cell
        icon = sheet.crop((x, y, x + cell, y + cell))
        png = out_dir / f"{rel}.png"
        webp = (webp_dir / f"{rel}.webp") if webp_dir else None
        save_png_webp(icon, png, webp)
    return rows


def slim(arr):
    """去掉内部列，仅保留 key/name/fn。"""
    return arr


def main():
    # ── 0. 目录清理（只清理生成物，不动 tools/ 与文档）──────────────────
    for sub in ("src", "export", "preview", "first48h"):
        p = ROOT / sub
        if p.exists():
            shutil.rmtree(p)
    src = ROOT / "src"
    exp = ROOT / "export"
    prev = ROOT / "preview"
    first = ROOT / "first48h"

    manifest_icons = []
    icon_items = []  # (cat, key, svg_text, meta)
    total_icons = 0
    for cat, cat_cn, arr, code_src in CATEGORIES:
        for key, name, fn in arr:
            body = fn()
            text = svg(body)
            rel = f"{cat}/{key}"
            write_text(src / "icons" / f"{rel}.svg", '<?xml version="1.0" encoding="UTF-8"?>\n' + text)
            meta = {
                "id": f"{cat}:{key}",
                "category": cat,
                "categoryName": cat_cn,
                "key": key,
                "codeKey": key,
                "name": name,
                "codeSource": code_src,
                "src": f"src/icons/{rel}.svg",
                "png128": f"export/icons/png128/{rel}.png",
                "png32": f"export/icons/png32/{rel}.png",
                "webp128": f"export/icons/webp128/{rel}.webp",
                "webp32": f"export/icons/webp32/{rel}.webp",
            }
            if cat == "contracts":
                meta["implementedMechanic"] = CONTRACT_MECH[key]
            if cat == "anomalies":
                meta["implementedMechanic"] = ANOMALY_MECH[key]
                meta["codexKey"] = f"anomaly_{key}"
            if cat == "modes":
                meta["implementedMechanic"] = MODE_CODE[key]
            if cat in ("nav", "status"):
                meta["status"] = "proposed-key"
            manifest_icons.append(meta)
            icon_items.append((cat, key, text, meta))
            total_icons += 1
        print(f"icons {cat}: {len(arr)}")

    # ── 1. 图标栅格化：128 与 32 均直接按目标尺寸渲染（保证 32px 剪影）──
    rows128 = render_icons(icon_items, 128, 10, exp / "icons" / "png128", ROOT, "128", exp / "icons" / "webp128")
    rows32 = render_icons(icon_items, 32, 14, exp / "icons" / "png32", ROOT, "32", exp / "icons" / "webp32")
    print("icon grids rendered:", rows128, rows32)

    # ── 2. 关键插画源与导出 ─────────────────────────────────────────────
    # 2.1 船只 5 × 3 阶
    ship_svgs, ship_meta = [], []
    for kind, name in sh.SHIPS:
        for stage in (1, 2, 3):
            key = f"{kind}_s{stage}"
            text = svg_art(sh.ship_art(kind, stage))
            write_text(src / "illustrations" / "ships" / f"ship_{key}.svg",
                       '<?xml version="1.0" encoding="UTF-8"?>\n' + text)
            ship_svgs.append((key, text))
            ship_meta.append({
                "id": f"ship:{kind}:s{stage}", "kind": kind, "codeId": SHIP_CODE_ID[kind],
                "name": name, "stage": stage, "key": key, "primary": stage == 3,
                "src": f"src/illustrations/ships/ship_{key}.svg",
            })
    sheet = render_grid(ship_svgs, 512, 5, TMP / "ships_512.png")
    for idx, meta in enumerate(ship_meta):
        key = meta["key"]
        img = sheet.crop(((idx % 5) * 512, (idx // 5) * 512, (idx % 5) * 512 + 512, (idx // 5) * 512 + 512))
        for size in (512, 256, 128):
            im2 = img if size == 512 else img.resize((size, size), Image.LANCZOS)
            save_png_webp(im2, exp / "illustrations" / "ships" / f"ship_{key}_{size}.png",
                          exp / "illustrations" / "ships" / f"ship_{key}_{size}.webp" if size >= 256 else None)
        meta["png"] = {str(s): f"export/illustrations/ships/ship_{key}_{s}.png" for s in (512, 256, 128)}
        meta["webp"] = {str(s): f"export/illustrations/ships/ship_{key}_{s}.webp" for s in (512, 256)}
    print("ships:", len(ship_meta))

    # 2.2 海图徽章 5
    map_svgs, map_meta = [], []
    for key, name, fn in em.MAP_ART:
        text = svg_art(em._medal_frame(fn()))
        write_text(src / "illustrations" / "maps" / f"map_{key}_badge.svg",
                   '<?xml version="1.0" encoding="UTF-8"?>\n' + text)
        map_svgs.append((key, text))
        map_meta.append({"id": f"mapBadge:{key}", "key": key, "name": name,
                         "src": f"src/illustrations/maps/map_{key}_badge.svg"})
    sheet = render_grid(map_svgs, 512, 5, TMP / "maps_512.png")
    for idx, meta in enumerate(map_meta):
        key = meta["key"]
        img = sheet.crop((idx * 512, 0, idx * 512 + 512, 512))
        for size in (512, 256, 128):
            im2 = img if size == 512 else img.resize((size, size), Image.LANCZOS)
            save_png_webp(im2, exp / "illustrations" / "maps" / f"map_{key}_badge_{size}.png",
                          exp / "illustrations" / "maps" / f"map_{key}_badge_{size}.webp" if size >= 256 else None)
        meta["png"] = {str(s): f"export/illustrations/maps/map_{key}_badge_{s}.png" for s in (512, 256, 128)}
        meta["webp"] = {str(s): f"export/illustrations/maps/map_{key}_badge_{s}.webp" for s in (512, 256)}
    print("maps:", len(map_meta))

    # 2.3 Boss 肖像 5
    boss_svgs, boss_meta = [], []
    for key, name, fn in em.BOSS_ART:
        text = svg_art(fn())
        write_text(src / "illustrations" / "bosses" / f"boss_{key}_portrait.svg",
                   '<?xml version="1.0" encoding="UTF-8"?>\n' + text)
        boss_svgs.append((key, text))
        boss_meta.append({"id": f"bossPortrait:{key}", "key": key, "name": name,
                          "src": f"src/illustrations/bosses/boss_{key}_portrait.svg"})
    sheet = render_grid(boss_svgs, 512, 5, TMP / "bosses_512.png")
    for idx, meta in enumerate(boss_meta):
        key = meta["key"]
        img = sheet.crop((idx * 512, 0, idx * 512 + 512, 512))
        for size in (512, 256, 128):
            im2 = img if size == 512 else img.resize((size, size), Image.LANCZOS)
            save_png_webp(im2, exp / "illustrations" / "bosses" / f"boss_{key}_portrait_{size}.png",
                          exp / "illustrations" / "bosses" / f"boss_{key}_portrait_{size}.webp" if size >= 256 else None)
        meta["png"] = {str(s): f"export/illustrations/bosses/boss_{key}_portrait_{s}.png" for s in (512, 256, 128)}
        meta["webp"] = {str(s): f"export/illustrations/bosses/boss_{key}_portrait_{s}.webp" for s in (512, 256)}
    print("bosses:", len(boss_meta))

    # 2.4 异象徽记 6
    anom_svgs, anom_meta = [], []
    for key in ac.ANOMALY_KEYS:
        text = svg_art(ac.anomaly_emblem(key))
        write_text(src / "illustrations" / "anomalies" / f"anomaly_{key}_emblem.svg",
                   '<?xml version="1.0" encoding="UTF-8"?>\n' + text)
        anom_svgs.append((key, text))
        anom_name = next(n for k, n, _ in ic.ANOMALIES if k == key)
        anom_meta.append({"id": f"anomalyEmblem:{key}", "key": key, "name": anom_name,
                          "src": f"src/illustrations/anomalies/anomaly_{key}_emblem.svg"})
    sheet = render_grid(anom_svgs, 512, 3, TMP / "anoms_512.png")
    for idx, meta in enumerate(anom_meta):
        key = meta["key"]
        img = sheet.crop(((idx % 3) * 512, (idx // 3) * 512, (idx % 3) * 512 + 512, (idx // 3) * 512 + 512))
        for size in (512, 256, 128):
            im2 = img if size == 512 else img.resize((size, size), Image.LANCZOS)
            save_png_webp(im2, exp / "illustrations" / "anomalies" / f"anomaly_{key}_emblem_{size}.png",
                          exp / "illustrations" / "anomalies" / f"anomaly_{key}_emblem_{size}.webp" if size >= 256 else None)
        meta["png"] = {str(s): f"export/illustrations/anomalies/anomaly_{key}_emblem_{s}.png" for s in (512, 256, 128)}
        meta["webp"] = {str(s): f"export/illustrations/anomalies/anomaly_{key}_emblem_{s}.webp" for s in (512, 256)}
    print("anomaly emblems:", len(anom_meta))

    # ── 3. 卡牌 9-slice（源 384 / margin 96；导出 192 / margin 48）───────
    card_svgs = [("card_bg", svg(ac.card_bg_art(), 384, 384))]
    for r in ac.RARITIES:
        card_svgs.append((f"card_frame_{r}", svg(ac.card_frame_art(r), 384, 384)))
    card_src = src / "ui"
    for key, text in card_svgs:
        write_text(card_src / f"{key}.svg", '<?xml version="1.0" encoding="UTF-8"?>\n' + text)
    sheet384 = render_grid(card_svgs, 384, 5, TMP / "cards_384.png")
    sheet192 = render_grid(card_svgs, 192, 5, TMP / "cards_192.png")
    card_files = {}
    for idx, (key, _) in enumerate(card_svgs):
        im384 = sheet384.crop((idx * 384, 0, idx * 384 + 384, 384))
        im192 = sheet192.crop((idx * 192, 0, idx * 192 + 192, 192))
        save_png_webp(im384, exp / "ui" / f"{key}_384.png", exp / "ui" / f"{key}_384.webp")
        save_png_webp(im192, exp / "ui" / f"{key}_192.png", exp / "ui" / f"{key}_192.webp")
        card_files[key] = {
            "src": f"src/ui/{key}.svg",
            "png384": f"export/ui/{key}_384.png",
            "png192": f"export/ui/{key}_192.png",
            "webp192": f"export/ui/{key}_192.webp",
        }
    print("cards:", len(card_files))

    # ── 4. 预览对照图（PIL 合成，仅预览用，不属于图标集）──────────────
    prev.mkdir(parents=True, exist_ok=True)
    make_icon_sheet(icon_items, exp, prev / "icons_128_sheet.png")
    make_icon32_sheet(icon_items, exp, prev / "icons_32_check.png")
    make_ship_sheet(ship_meta, exp, prev / "ships_stages.png")
    make_illustration_sheet(map_meta, boss_meta, anom_meta, exp, prev / "key_illustrations.png")
    make_card_guide(exp, prev / "card_9slice_guide.png", prev / "card_frames.png")

    # ── 5. first48h 先行包（6 图标 + 9-slice 卡框 + 对照说明图）─────────
    first.mkdir(parents=True, exist_ok=True)
    pick = [
        ("weapons", "broadside"), ("weapons", "lightning"),
        ("evolutions", "evo_broadside"), ("evolutions", "evo_lightning"),
        ("passives", "sail"), ("passives", "compass"),
    ]
    picked_meta = []
    for cat, key in pick:
        m = next(x for x in manifest_icons if x["category"] == cat and x["key"] == key)
        picked_meta.append(m)
        dst = first / "icons" / cat
        dst.mkdir(parents=True, exist_ok=True)
        for kind, ext in (("png128", "png"), ("png32", "png"), ("webp128", "webp"), ("webp32", "webp")):
            shutil.copy2(ROOT / m[kind], dst / f"{key}_{kind.replace('png', '').replace('webp', 'webp') or ''}.{ext}"
                         if False else dst / f"{key}_{kind}.{ext}")
        shutil.copy2(ROOT / m["src"], dst / f"{key}.svg")
    # 卡框与背景
    for key in ("card_bg", "card_frame_common", "card_frame_rare", "card_frame_epic", "card_frame_legendary"):
        shutil.copy2(ROOT / card_files[key]["src"], first / f"{key}.svg")
        shutil.copy2(ROOT / card_files[key]["png192"], first / f"{key}_192.png")
        shutil.copy2(ROOT / card_files[key]["png384"], first / f"{key}_384.png")
    spec = {
        "pack": "P20-06", "style": "墨海手记",
        "card": {
            "source": {"size": 384, "margin": 96, "files": ["first48h/card_frame_common_384.png", "first48h/card_bg_384.png"]},
            "export": {"size": 192, "margin": 48, "files": ["first48h/card_frame_common_192.png", "first48h/card_bg_192.png"]},
            "slice": {"top": 48, "right": 48, "bottom": 48, "left": 48},
            "stretch": "center stretch; edges stretch; corners fixed",
            "contentPadding": {"x": 16, "y": 16, "note": "基于 192 卡面，距内框 12px 起排字"},
            "variants": ["common", "rare", "epic", "legendary"],
            "rarityMap": {"numeric": "common", "synergy": "rare", "newWeapon": "epic", "evolve": "legendary"},
        },
        "icons": [
            {"id": m["id"], "name": m["name"], "png128": m["png128"], "png32": m["png32"],
             "first48h": f"first48h/icons/{m['category']}/{m['key']}_png128.png"}
            for m in picked_meta
        ],
        "palette": TOKENS,
        "lineWidths": {"viewBox": 128, "outline": SW_MAIN, "detail": SW_DETAIL, "highlight": SW_LIGHT},
    }
    write_text(first / "9slice-spec.json", json.dumps(spec, ensure_ascii=False, indent=2))
    make_first48h_sheet(picked_meta, exp, first / "first48h_sheet.png")

    # ── 6. manifest.json ───────────────────────────────────────────────
    coverage = {}
    for cat, cat_cn, arr, code_src in CATEGORIES:
        coverage[cat] = {"label": cat_cn, "count": len(arr), "codeSource": code_src}
    coverage["totalIcons"] = total_icons
    manifest = {
        "pack": "P20-06",
        "title": "怒潮孤帆 · 墨海手记 美术/UI 资产包",
        "base": {"tag": "p19-rc1", "commit": "09c3b8a", "branch": "deliver/P20-06"},
        "artDirection": {
            "keywords": ["暗黑海洋", "低饱和青绿", "黄铜暖光", "风暴墨海", "船长航海手记", "木刻/铜版画线描"],
            "palette": TOKENS,
            "allowedColors": list(TOKENS.values()),
            "forbidden": ["emoji", "浅色圆团", "无身份剪影", "不同笔触混用", "渐变", "位图冒充线描"],
            "light": "屏幕左上 45°（受光只在上缘/左缘）",
            "lineWidth": {"viewBox": 128, "outline": SW_MAIN, "detail": SW_DETAIL, "highlight": SW_LIGHT,
                          "largeViewBox": 512, "largeOutline": 13, "largeDetail": 6.5},
            "iconSizes": [32, 128],
            "illustrationSizes": [128, 256, 512],
        },
        "coverage": coverage,
        "icons": manifest_icons,
        "illustrations": {
            "ships": ship_meta,
            "mapBadges": map_meta,
            "bossPortraits": boss_meta,
            "anomalyEmblems": anom_meta,
            "cards": {
                "files": card_files,
                "slice": {"source": ac.SLICE_SRC, "export192": ac.SLICE_OUT, "export384": ac.SLICE_SRC},
                "rarities": ac.RARITIES,
            },
        },
        "first48h": {
            "dir": "first48h/",
            "sheet": "first48h/first48h_sheet.png",
            "spec": "first48h/9slice-spec.json",
            "icons": [m["id"] for m in picked_meta],
            "cardFrame": "first48h/card_frame_common_192.png",
        },
        "source": {
            "author": "P20-06 自绘（程序化 SVG path/几何构图）",
            "license": "project-original（本项目原创，随仓库交付）",
            "externalAssets": [],
            "aiBitmap": [],
            "reproduce": "python3 assets/p20/tools/build_assets.py",
        },
        "preview": [
            "preview/icons_128_sheet.png", "preview/icons_32_check.png", "preview/ships_stages.png",
            "preview/key_illustrations.png", "preview/card_9slice_guide.png", "preview/card_frames.png",
        ],
    }
    write_text(ROOT / "artpack-manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2))
    print("manifest written; icons =", total_icons)
    print("done ->", ROOT)


# ── 预览/对照图合成 ───────────────────────────────────────────────────

def _bg_canvas(w, h, color=INK):
    return Image.new("RGBA", (w, h), color)


def make_icon_sheet(icon_items, exp, out_path):
    cols = 10
    cell_w, cell_h = 176, 168
    rows = (len(icon_items) + cols - 1) // cols
    head_h = 96
    im = _bg_canvas(cols * cell_w, head_h + rows * cell_h, "#081A1D")
    d = ImageDraw.Draw(im)
    f_title = font(FONT_SERIF, 30)
    f_sub = font(FONT_SANS, 14)
    f_name = font(FONT_SERIF, 14)
    f_key = font(FONT_MONO, 10)
    d.text((24, 18), f"P20-06 · 墨海手记 · 图标总表（128px / {len(icon_items)} 枚）", font=f_title, fill=BONE)
    d.text((24, 58), "木刻/铜版画线描 · 统一线宽 5.5/2.6/2.4 · 单一左上 45° 光 · 限色 6 令牌 · 32px 另见 icons_32_check.png",
           font=f_sub, fill=WAVE)
    # 色板
    x = cols * cell_w - 24 - len(TOKENS) * 92
    for i, (name, hexv) in enumerate(TOKENS.items()):
        bx = x + i * 92
        d.rectangle([bx, 42, bx + 26, 68], fill=hexv, outline=INK, width=2)
        d.text((bx + 32, 44), name, font=f_key, fill=BONE)
        d.text((bx + 32, 56), hexv, font=f_key, fill=WAVE)
    # 分组标题 + 图标
    prev_cat = None
    header_rows = {}
    # 简化：逐格渲染，分组名写在名称上方
    for idx, (cat, key, text, meta) in enumerate(icon_items):
        cx = (idx % cols) * cell_w
        cy = head_h + (idx // cols) * cell_h
        d.rectangle([cx + 2, cy + 2, cx + cell_w - 2, cy + cell_h - 2], fill="#0B2023", outline="#123B3B", width=1)
        icon = Image.open(ROOT / meta["png128"]).convert("RGBA")
        im.alpha_composite(icon, (cx + 24, cy + 8))
        try:
            tw = d.textlength(meta["name"], font=f_name)
        except Exception:
            tw = len(meta["name"]) * 14
        d.text((cx + (cell_w - tw) / 2, cy + 138), meta["name"], font=f_name, fill=BONE)
        label = f"{meta['category']}/{key}"
        try:
            tw2 = d.textlength(label, font=f_key)
        except Exception:
            tw2 = len(label) * 6
        d.text((cx + (cell_w - tw2) / 2, cy + 155), label, font=f_key, fill=WAVE)
    im.convert("RGB").save(out_path, "PNG", optimize=True)


def make_icon32_sheet(icon_items, exp, out_path):
    cols = 14
    cell_w, cell_h = 112, 92
    rows = (len(icon_items) + cols - 1) // cols
    head_h = 78
    im = _bg_canvas(cols * cell_w, head_h + rows * cell_h, "#081A1D")
    d = ImageDraw.Draw(im)
    d.text((20, 14), "P20-06 · 32px 轮廓抽检（实际 32px + 2× 最近邻放大）", font=font(FONT_SERIF, 24), fill=BONE)
    d.text((20, 46), "每格左：32px 原大；右：64px 整数放大。所有图标在 32px 下应能靠剪影+一点高亮辨认。",
           font=font(FONT_SANS, 13), fill=WAVE)
    f_name = font(FONT_SERIF, 11)
    for idx, (cat, key, text, meta) in enumerate(icon_items):
        cx = (idx % cols) * cell_w
        cy = head_h + (idx // cols) * cell_h
        d.rectangle([cx + 1, cy + 1, cx + cell_w - 1, cy + cell_h - 1], fill="#0B2023", outline="#123B3B", width=1)
        ic32 = Image.open(ROOT / meta["png32"]).convert("RGBA")
        im.alpha_composite(ic32, (cx + 6, cy + 12))
        ic64 = ic32.resize((64, 64), Image.NEAREST)
        im.alpha_composite(ic64, (cx + 43, cy + 4))
        name = meta["name"].replace("异象 · ", "").replace("终局 · ", "").replace("模式 · ", "")
        d.text((cx + 6, cy + 70), f"{name}", font=f_name, fill=BONE)
    im.convert("RGB").save(out_path, "PNG", optimize=True)


def _label_bar(im, x, y, w, text, sub="", fc=BONE, sc=WAVE, h=42):
    d = ImageDraw.Draw(im)
    d.rectangle([x, y, x + w, y + h], fill="#06161B")
    d.text((x + 8, y + 4), text, font=font(FONT_SERIF, 15), fill=fc)
    if sub:
        d.text((x + 8, y + 24), sub, font=font(FONT_MONO, 10), fill=sc)


def make_ship_sheet(ship_meta, exp, out_path):
    cell = 256
    cols = 3
    head = 76
    im = _bg_canvas(cols * cell + 200, head + 5 * (cell + 38), "#0A1C1F")
    d = ImageDraw.Draw(im)
    d.text((20, 14), "P20-06 · 五艘船 · P19 三阶外观（胚船 → 加固 → 成型）", font=font(FONT_SERIF, 26), fill=BONE)
    d.text((20, 48), "统一木刻线描 / 限色 6 令牌 / 透明底 512 源 · 展示为 256px", font=font(FONT_SANS, 13), fill=WAVE)
    for idx, meta in enumerate(ship_meta):
        row = idx // 3
        col = idx % 3
        x = col * cell
        y = head + row * (cell + 38)
        d.rectangle([x, y, x + cell - 2, y + cell - 2], fill="#0D2226", outline="#123B3B")
        img = Image.open(ROOT / meta["png"]["256"]).convert("RGBA")
        im.alpha_composite(img, (x, y))
        label = ["胚船 · s1", "加固 · s2", "成型 · s3"][meta["stage"] - 1]
        d.text((x + 10, y + 8), label, font=font(FONT_SERIF, 14), fill=BRASS if meta["stage"] == 3 else BONE)
    # 左侧船名
    for row, (kind, name) in enumerate(sh.SHIPS):
        y = head + row * (cell + 38)
        d.text((cols * cell + 24, y + 100), name, font=font(FONT_SERIF, 22), fill=BONE)
        d.text((cols * cell + 24, y + 132), f"ship_{kind}_s1..s3", font=font(FONT_MONO, 11), fill=WAVE)
    im.convert("RGB").save(out_path, "PNG", optimize=True)


def make_illustration_sheet(map_meta, boss_meta, anom_meta, exp, out_path):
    cell = 256
    cols = 5
    head = 76
    row_h = cell + 44
    rows = 2 + 2  # maps + bosses + anomalies(2 rows of 3)
    im = _bg_canvas(cols * cell, head + row_h * 4 + 64, "#0A1C1F")
    d = ImageDraw.Draw(im)
    d.text((20, 14), "P20-06 · 关键插画（512 源 / 展示 256）", font=font(FONT_SERIF, 26), fill=BONE)
    d.text((20, 48), "上：5 张海图徽章 · 中：5 个 Boss 肖像 · 下：6 个异象徽记", font=font(FONT_SANS, 13), fill=WAVE)
    y = head
    d.text((14, y + 4), "海图徽章 · MAP BADGES", font=font(FONT_SANS, 14), fill=BRASS)
    y += 28
    for i, m in enumerate(map_meta):
        x = i * cell
        d.rectangle([x, y, x + cell - 2, y + cell - 2], fill="#0D2226", outline="#123B3B")
        im.alpha_composite(Image.open(ROOT / m["png"]["256"]).convert("RGBA"), (x, y))
        d.text((x + 10, y + cell + 4), f"map.{m['key']} · {m['name']}", font=font(FONT_SERIF, 13), fill=BONE)
    y += row_h
    d.text((14, y + 4), "Boss 肖像 · ENDGAME PORTRAITS", font=font(FONT_SANS, 14), fill=BRASS)
    y += 28
    for i, m in enumerate(boss_meta):
        x = i * cell
        d.rectangle([x, y, x + cell - 2, y + cell - 2], fill="#0D2226", outline="#123B3B")
        im.alpha_composite(Image.open(ROOT / m["png"]["256"]).convert("RGBA"), (x, y))
        d.text((x + 10, y + cell + 4), f"boss.{m['key']} · {m['name']}", font=font(FONT_SERIF, 13), fill=BONE)
    y += row_h
    d.text((14, y + 4), "异象徽记 · ANOMALY EMBLEMS", font=font(FONT_SANS, 14), fill=BRASS)
    y += 28
    for i, m in enumerate(anom_meta):
        x = (i % 3) * cell
        yy = y + (i // 3) * (cell + 20)
        im.alpha_composite(Image.open(ROOT / m["png"]["256"]).convert("RGBA"), (x, yy))
        d.text((x + 10, yy + cell + 2), f"anomaly.{m['key']}", font=font(FONT_SERIF, 13), fill=BONE)
    im.convert("RGB").save(out_path, "PNG", optimize=True)


def _card_composite(exp, rarity, size):
    bg = Image.open(ROOT / f"export/ui/card_bg_{size}.png").convert("RGBA")
    fr = Image.open(ROOT / f"export/ui/card_frame_{rarity}_{size}.png").convert("RGBA")
    out = bg.copy()
    out.alpha_composite(fr)
    return out


def make_card_guide(exp, out_guide, out_frames):
    # 1) 四种稀有度 + 背景
    w, h = 1400, 1040
    im = _bg_canvas(w, h, "#0A1C1F")
    d = ImageDraw.Draw(im)
    d.text((24, 16), "P20-06 · 卡牌 9-slice 规格（源 384 / 边距 96；导出 192 / 边距 48）", font=font(FONT_SERIF, 26), fill=BONE)
    d.text((24, 50), "四档稀有不改变切片；角饰全部落在 48px 角区，边条与中心可安全拉伸。", font=font(FONT_SANS, 13), fill=WAVE)
    # 左侧：384 源加 9-slice 导线
    src_card = _card_composite(exp, "legendary", 384)
    im.alpha_composite(src_card, (60, 110))
    for off in (96, 288):
        for t in range(0, 384, 12):
            d.line([(60 + off, 110 + t), (60 + off, 110 + min(t + 6, 384))], fill=CINNABAR, width=2)
            d.line([(60 + t, 110 + off), (60 + min(t + 6, 384), 110 + off)], fill=CINNABAR, width=2)
    d.text((60 + 96 + 4, 92), "96", font=font(FONT_MONO, 12), fill=CINNABAR)
    d.text((60 + 288 + 4, 92), "288", font=font(FONT_MONO, 12), fill=CINNABAR)
    d.text((60, 500), "源图 384×384 · slice=96（四边）", font=font(FONT_SANS, 13), fill=BONE)
    # 右侧：9-slice 拉伸演示（PIL 真实切片重组到 460×300，边距固定 48）
    card = _card_composite(exp, "legendary", 192)
    m = 48
    parts = {
        "tl": card.crop((0, 0, m, m)), "t": card.crop((m, 0, 192 - m, m)), "tr": card.crop((192 - m, 0, 192, m)),
        "l": card.crop((0, m, m, 192 - m)), "c": card.crop((m, m, 192 - m, 192 - m)), "r": card.crop((192 - m, m, 192, 192 - m)),
        "bl": card.crop((0, 192 - m, m, 192)), "b": card.crop((m, 192 - m, 192 - m, 192)), "br": card.crop((192 - m, 192 - m, 192, 192)),
    }
    tw, th = 440, 320
    stretched = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    # corners
    stretched.alpha_composite(parts["tl"], (0, 0))
    stretched.alpha_composite(parts["tr"], (tw - m, 0))
    stretched.alpha_composite(parts["bl"], (0, th - m))
    stretched.alpha_composite(parts["br"], (tw - m, th - m))
    stretched.alpha_composite(parts["t"].resize((tw - 2 * m, m), Image.BILINEAR), (m, 0))
    stretched.alpha_composite(parts["b"].resize((tw - 2 * m, m), Image.BILINEAR), (m, th - m))
    stretched.alpha_composite(parts["l"].resize((m, th - 2 * m), Image.BILINEAR), (0, m))
    stretched.alpha_composite(parts["r"].resize((m, th - 2 * m), Image.BILINEAR), (tw - m, m))
    stretched.alpha_composite(parts["c"].resize((tw - 2 * m, th - 2 * m), Image.BILINEAR), (m, m))
    d.text((540, 92), "实际 9-slice 拉伸示意：440×320（边距固定 48px）", font=font(FONT_SANS, 13), fill=BONE)
    im.alpha_composite(stretched, (540, 130))
    # 拉伸卡内文字示意
    d.text((540 + 64, 130 + 120), "传说 · 连环炮阵", font=font(FONT_SERIF, 24), fill=BONE)
    d.text((540 + 64, 130 + 158), "两舷炮口连成一片，", font=font(FONT_SANS, 15), fill=BONE)
    d.text((540 + 64, 130 + 180), "齐射变成持续的火墙。", font=font(FONT_SANS, 15), fill=BONE)
    # 右侧小卡：四档
    for i, r in enumerate(ac.RARITIES):
        x = 540 + i * 200
        y = 520
        im.alpha_composite(_card_composite(exp, r, 192), (x, y))
        d.text((x + 8, y + 198), r, font=font(FONT_MONO, 13), fill=BRASS if r in ("epic", "legendary") else BONE)
    # 令牌与线宽
    d.text((540, 760), "限色令牌", font=font(FONT_SERIF, 17), fill=BONE)
    for i, (n, hx) in enumerate(TOKENS.items()):
        x = 540 + i * 140
        d.rectangle([x, 792, x + 36, 828], fill=hx, outline=INK, width=2)
        d.text((x + 44, 796), n, font=font(FONT_MONO, 12), fill=BONE)
        d.text((x + 44, 812), hx, font=font(FONT_MONO, 11), fill=WAVE)
    d.text((540, 856), "线宽刻度（128 viewBox）", font=font(FONT_SERIF, 17), fill=BONE)
    d.line([(540, 896), (640, 896)], fill=BONE, width=6)
    d.text((652, 884), "主轮廓 5.5", font=font(FONT_SANS, 13), fill=BONE)
    d.line([(760, 896), (860, 896)], fill=BONE, width=3)
    d.text((872, 884), "细节 2.6", font=font(FONT_SANS, 13), fill=BONE)
    d.line([(960, 896), (1060, 896)], fill=BONE, width=2)
    d.text((1072, 884), "高光 2.4（左上）", font=font(FONT_SANS, 13), fill=BONE)
    d.text((540, 948), "背景：assets/p20/export/ui/card_bg_192.png（同 48px 边距）；框与背景叠放顺序：bg → frame → 文本。",
           font=font(FONT_SANS, 13), fill=WAVE)
    im.convert("RGB").save(out_guide, "PNG", optimize=True)

    # 2) 四档框预览（无标注）
    im2 = _bg_canvas(4 * 220 + 40, 260, "#081A1D")
    for i, r in enumerate(ac.RARITIES):
        im2.alpha_composite(_card_composite(exp, r, 192), (20 + i * 220 + 14, 24))
    im2.convert("RGB").save(out_frames, "PNG", optimize=True)


def make_first48h_sheet(picked_meta, exp, out_path):
    w, h = 1400, 900
    im = _bg_canvas(w, h, "#081A1D")
    d = ImageDraw.Draw(im)
    d.text((28, 18), "P20-06 · 48h 先行交付 · 墨海手记", font=font(FONT_SERIF, 32), fill=BONE)
    d.text((28, 60), "6 图标（2 武器 + 2 进化 + 2 被动）+ 卡框 9-slice + 对照说明 · 主线可直接接入升级面板",
           font=font(FONT_SANS, 14), fill=WAVE)
    # 色板
    for i, (n, hx) in enumerate(TOKENS.items()):
        x = 920 + i * 76
        d.rectangle([x, 26, x + 22, 48], fill=hx, outline=INK, width=2)
        d.text((x + 26, 26), n, font=font(FONT_MONO, 10), fill=BONE)
        d.text((x + 26, 37), hx.replace("#", ""), font=font(FONT_MONO, 9), fill=WAVE)
    # 六个图标（128 + 32 + 名称 + 键）
    f_name = font(FONT_SERIF, 16)
    f_key = font(FONT_MONO, 11)
    for i, m in enumerate(picked_meta):
        col = i % 3
        row = i // 3
        x = 28 + col * 296
        y = 108 + row * 252
        d.rectangle([x, y, x + 276, y + 232], fill="#0B2023", outline="#123B3B", width=2)
        icon128 = Image.open(ROOT / m["png128"]).convert("RGBA")
        icon32 = Image.open(ROOT / m["png32"]).convert("RGBA")
        im.alpha_composite(icon128, (x + 16, y + 16))
        im.alpha_composite(icon32, (x + 164, y + 42))
        im.alpha_composite(icon32.resize((64, 64), Image.NEAREST), (x + 164, y + 86))
        d.text((x + 16, y + 156), m["name"], font=f_name, fill=BONE)
        d.text((x + 16, y + 180), f"{m['category']}/{m['key']}", font=f_key, fill=WAVE)
        d.text((x + 164, y + 26), "32px", font=f_key, fill=BRASS)
        d.text((x + 164, y + 152), "2× 放大", font=font(FONT_SANS, 11), fill=WAVE)
        d.text((x + 16, y + 204), f"128px PNG/WebP + 32px PNG/WebP + SVG", font=f_key, fill=WAVE)
    # 右侧：卡框 9-slice 对照
    x0, y0 = 920, 108
    d.rectangle([x0, y0, x0 + 452, y0 + 420], fill="#0B2023", outline="#123B3B", width=2)
    d.text((x0 + 14, y0 + 12), "卡框 9-slice · 192×192 / 边距 48", font=font(FONT_SERIF, 17), fill=BONE)
    card = _card_composite(exp, "common", 192)
    im.alpha_composite(card, (x0 + 24, y0 + 46))
    for off in (48, 144):
        for t in range(0, 192, 8):
            d.line([(x0 + 24 + off, y0 + 46 + t), (x0 + 24 + off, y0 + 46 + min(t + 4, 192))], fill=CINNABAR, width=2)
            d.line([(x0 + 24 + t, y0 + 46 + off), (x0 + 24 + min(t + 4, 192), y0 + 46 + off)], fill=CINNABAR, width=2)
    # 拉伸示意
    m = 48
    parts = {
        "tl": card.crop((0, 0, m, m)), "t": card.crop((m, 0, 192 - m, m)), "tr": card.crop((192 - m, 0, 192, m)),
        "l": card.crop((0, m, m, 192 - m)), "c": card.crop((m, m, 192 - m, 192 - m)), "r": card.crop((192 - m, m, 192, 192 - m)),
        "bl": card.crop((0, 192 - m, m, 192)), "b": card.crop((m, 192 - m, 192 - m, 192)), "br": card.crop((192 - m, 192 - m, 192, 192)),
    }
    tw, th = 196, 250
    st = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    st.alpha_composite(parts["tl"], (0, 0)); st.alpha_composite(parts["tr"], (tw - m, 0))
    st.alpha_composite(parts["bl"], (0, th - m)); st.alpha_composite(parts["br"], (tw - m, th - m))
    st.alpha_composite(parts["t"].resize((tw - 2 * m, m), Image.BILINEAR), (m, 0))
    st.alpha_composite(parts["b"].resize((tw - 2 * m, m), Image.BILINEAR), (m, th - m))
    st.alpha_composite(parts["l"].resize((m, th - 2 * m), Image.BILINEAR), (0, m))
    st.alpha_composite(parts["r"].resize((m, th - 2 * m), Image.BILINEAR), (tw - m, m))
    st.alpha_composite(parts["c"].resize((tw - 2 * m, th - 2 * m), Image.BILINEAR), (m, m))
    im.alpha_composite(st, (x0 + 236, y0 + 46))
    f_small = font(FONT_SANS, 12)
    d.text((x0 + 14, y0 + 258), "左：1:1 原图 192（红虚线为 9-slice 导线，边距 48）", font=f_small, fill=WAVE)
    d.text((x0 + 14, y0 + 282), "右：9-slice 拉伸 196×250（四角固定 48，边与中心拉伸）", font=f_small, fill=WAVE)
    d.text((x0 + 14, y0 + 310), "背景 card_bg_192.png + 框 card_frame_common_192.png", font=f_small, fill=BONE)
    d.text((x0 + 14, y0 + 334), "切片：上/右/下/左 48px · 内容内边距 x/y ≥16px", font=f_small, fill=WAVE)
    d.text((x0 + 14, y0 + 358), "稀有度：numeric→common, synergy→rare,", font=f_small, fill=WAVE)
    d.text((x0 + 14, y0 + 378), "newWeapon→epic, evolve→legendary", font=f_small, fill=WAVE)
    # 底部规则条
    d.rectangle([28, 628, 1372, 872], fill="#0B2023", outline="#123B3B", width=2)
    d.text((48, 642), "统一规则（视觉否决项）", font=font(FONT_SERIF, 19), fill=BRASS)
    rules = [
        "笔触：一律木刻/铜版画线描；统一线宽 5.5（外轮廓）/ 2.6（细节）/ 2.4（高光），128 viewBox。",
        "透视与光：全部正侧 3/4 或正视符号；唯一主光左上 45°，受光只在上缘/左缘，右下只留暗部与斜排线。",
        "限色：只用 ink #06161B / tide #123B3B / wave #4A9E93 / brass #D9A441 / bone #F0E6D2 / cinnabar #C94B3A。",
        "剪影：每个图标一个可命名的主体剪影；32px 仍能辨轮廓；禁止 emoji、浅色圆团、无身份剪影、笔触混用。",
        "来源：全部为自绘矢量 SVG（可复现），无 AI 位图、无外部素材、无字体嵌入；旧 assets/icons 的 Meowa 位图不混入本包。",
        "接入：图标见 export/icons/{png128,png32,webp128,webp32}/<category>/<key>.*；卡框见 export/ui/；完整清单见 artpack-manifest.json（运行时图集索引见 manifest.json）。",
    ]
    for i, r in enumerate(rules):
        d.text((48, 680 + i * 30), "· " + r, font=font(FONT_SANS, 14), fill=BONE if i < 4 else WAVE)
    im.convert("RGB").save(out_path, "PNG", optimize=True)


if __name__ == "__main__":
    main()
