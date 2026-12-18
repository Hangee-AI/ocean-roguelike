#!/usr/bin/env python3
"""P20-06 资产自检：清单/覆盖/尺寸/透明底/限色/无位图冒充/9-slice 规格。"""
from __future__ import annotations
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
REPO = ROOT.parent.parent
ALLOWED = {"#06161B", "#123B3B", "#4A9E93", "#D9A441", "#F0E6D2", "#C94B3A"}

EXPECT = {
    "weapons": ["broadside", "lightning", "lantern", "dolphin", "whirlpool", "charge", "frost", "mine",
                "beacon", "ballista", "whalesong", "tentacle", "trawl", "depthcharge", "whaleoil"],
    "evolutions": ["evo_broadside", "evo_lightning", "evo_whirlpool", "evo_frost", "evo_mine", "evo_beacon",
                   "evo_tentacle", "evo_trawl", "evo_depthcharge", "evo_whaleoil", "evo_ballista", "evo_whalesong"],
    "passives": ["sail", "compass", "ram", "net", "school", "tide", "keel", "loader", "ember", "undertow", "barnacle"],
    "items": ["repair", "raft", "ghost", "sail", "powder", "vortex", "horn", "stasis", "recon", "light",
              "cloak", "tar", "bell", "grapple", "moor"],
    "contracts": ["heavyTide", "calmSea", "sacrifice"],
    "endgames": ["reef", "ice", "village", "graveyard", "trench"],
    "anomalies": ["reverseTide", "thunderstorm", "bloodMoon", "fishRun", "driftFog", "goldTide"],
    "maps": ["lagoon", "strait", "isles", "abyss", "vortex"],
    "modes": ["story", "coop", "endless", "no_supply", "bare_hull", "boss_rush", "daily_tide", "pvp"],
    "nav": ["home", "back", "close", "settings", "codex", "dock", "map", "start", "pause", "retry", "share", "sound"],
    "status": ["hull", "burn", "wet", "shock", "chill", "freeze", "oil", "shatter", "poison", "speed", "combo",
               "boss", "timer", "score", "guard", "ultimate"],
}

errors = []
checks = 0


def ok(cond, msg):
    global checks
    checks += 1
    if not cond:
        errors.append(msg)
    return cond


def check_svg(path: Path, allow_text=False):
    txt = path.read_text(encoding="utf-8")
    try:
        ET.fromstring(txt)
    except Exception as e:
        ok(False, f"SVG parse fail {path}: {e}")
        return
    colors = {c.upper() for c in re.findall(r"#[0-9a-fA-F]{6}", txt)}
    extra = colors - ALLOWED
    ok(not extra, f"{path}: colors outside tokens {sorted(extra)}")
    ok("<image" not in txt and "data:image" not in txt.lower(), f"{path}: embedded raster detected")
    if not allow_text:
        ok("<text" not in txt, f"{path}: text element in art asset")


def check_png(path: Path, size: int):
    if not ok(path.exists(), f"missing {path}"):
        return
    im = Image.open(path)
    ok(im.size == (size, size), f"{path}: size {im.size} != {size}")
    if im.mode == "RGBA":
        a = im.getchannel("A")
        ext = a.getextrema()
        ok(ext[0] == 0, f"{path}: no transparent pixel (alpha extrema {ext})")


def main():
    man = json.loads((ROOT / "artpack-manifest.json").read_text(encoding="utf-8"))
    icons = man["icons"]
    ok(len(icons) == 108, f"icon count {len(icons)} != 108")
    by_cat = {}
    for m in icons:
        by_cat.setdefault(m["category"], []).append(m["key"])
    for cat, keys in EXPECT.items():
        ok(sorted(by_cat.get(cat, [])) == sorted(keys), f"category {cat} keys mismatch: {by_cat.get(cat)}")
        ok(man["coverage"][cat]["count"] == len(keys), f"coverage {cat} count mismatch")

    # code key 交叉核对（只读 js 数据，不改）
    codex = (REPO / "js/codexdata.js").read_text(encoding="utf-8")
    config = (REPO / "js/config.js").read_text(encoding="utf-8")
    for k in EXPECT["weapons"]:
        ok(k in config, f"weapon key {k} missing in config.js")
    for k in EXPECT["passives"]:
        ok(k in config, f"passive key {k} missing in config.js")
    for k in EXPECT["items"]:
        ok(f"ITEM_ORDER" in codex and k in codex, f"item key {k} missing in codexdata.js")
    for k in EXPECT["maps"]:
        ok(k in codex, f"map key {k} missing in codexdata.js")
    contracts_js = (REPO / "js/contracts.js").read_text(encoding="utf-8")
    anomalies_js = (REPO / "js/anomalies.js").read_text(encoding="utf-8")
    trials_js = (REPO / "js/trials.js").read_text(encoding="utf-8")
    for k in EXPECT["contracts"]:
        ok(k in contracts_js, f"contract id {k} missing in contracts.js")
    for k in EXPECT["anomalies"]:
        ok(k in anomalies_js, f"anomaly id {k} missing in anomalies.js")
        ok("anomalyCodexKey" in anomalies_js and "anomaly_" in anomalies_js, f"anomaly codex key template for {k} missing")
    for k in EXPECT["modes"]:
        if k in ("boss_rush", "daily_tide"):
            ok(k in trials_js, f"mode id {k} missing in trials.js")
        elif k in ("story",):
            ok("REGION_ORDER" in (REPO / "js/worlddata.js").read_text(encoding="utf-8"), "story mode source missing")
        elif k in ("endless", "coop", "pvp"):
            pass
        else:
            ok(k in (REPO / "js/challenges.js").read_text(encoding="utf-8"), f"challenge id {k} missing")
    for k in EXPECT["endgames"]:
        ct = (REPO / "js/content.js").read_text(encoding="utf-8")
        ok(k in ct, f"endgame key {k} missing in content.js")

    # 图标文件、尺寸、透明底、SVG 校验
    for m in icons:
        check_svg(ROOT / m["src"])
        check_png(ROOT / m["png128"], 128)
        check_png(ROOT / m["png32"], 32)
        ok((ROOT / m["webp128"]).exists(), f"missing {m['webp128']}")
        ok((ROOT / m["webp32"]).exists(), f"missing {m['webp32']}")

    # 插画
    il = man["illustrations"]
    ok(len(il["ships"]) == 15, f"ships count {len(il['ships'])}")
    cfg = (REPO / "js/config.js").read_text(encoding="utf-8")
    for m in il["ships"]:
        ok(m["codeId"] in cfg, f"ship codeId {m['codeId']} missing in config.js")
    ok(len(il["mapBadges"]) == 5, "map badges count")
    ok(len(il["bossPortraits"]) == 5, "boss portraits count")
    ok(len(il["anomalyEmblems"]) == 6, "anomaly emblems count")
    for group in ("ships", "mapBadges", "bossPortraits", "anomalyEmblems"):
        for m in il[group]:
            check_svg(ROOT / m["src"])
            for s in (512, 256, 128):
                p = ROOT / m["png"][str(s)]
                ok(p.exists(), f"missing {p}")
                if p.exists():
                    im = Image.open(p)
                    ok(im.size == (s, s), f"{p}: size {im.size} != {s}")
            for s in (512, 256):
                ok((ROOT / m["webp"][str(s)]).exists(), f"missing {m['webp'][str(s)]}")

    # 卡牌
    cards = il["cards"]
    ok(il["cards"]["slice"] == {"source": 96, "export192": 48, "export384": 96}, "slice spec mismatch")
    for key, info in cards["files"].items():
        check_svg(ROOT / info["src"], allow_text=False)
        for s, field in ((384, "png384"), (192, "png192")):
            p = ROOT / info[field]
            ok(p.exists(), f"missing {p}")
            if p.exists():
                im = Image.open(p)
                ok(im.size == (s, s), f"{p}: size {im.size} != {s}")
        ok((ROOT / info["webp192"]).exists(), f"missing {info['webp192']}")

    # first48h
    spec = json.loads((ROOT / "first48h/9slice-spec.json").read_text(encoding="utf-8"))
    ok(spec["card"]["slice"] == {"top": 48, "right": 48, "bottom": 48, "left": 48}, "first48h slice mismatch")
    ok(len(spec["icons"]) == 6, "first48h should list 6 icons")
    for ic in spec["icons"]:
        ok((ROOT / ic["first48h"]).exists(), f"missing first48h icon {ic['first48h']}")
    ok((ROOT / "first48h/first48h_sheet.png").exists(), "missing first48h sheet")
    ok((ROOT / "first48h/card_frame_common_192.png").exists(), "missing first48h card frame")
    ok((ROOT / "first48h/card_bg_192.png").exists(), "missing first48h card bg")

    # 预览
    for p in man["preview"]:
        ok((ROOT / p).exists(), f"missing preview {p}")

    # 来源声明
    ok(man["source"]["externalAssets"] == [], "external assets declared")
    ok(man["source"]["aiBitmap"] == [], "ai bitmap declared")
    ok(man["source"]["reproduce"].startswith("python3 assets/p20/tools/build_assets.py"), "reproduce cmd")

    print(f"checks={checks} errors={len(errors)}")
    for e in errors[:40]:
        print("ERROR:", e)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
