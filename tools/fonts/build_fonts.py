#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24-NIGHT 字体子集化脚本（长夜灯下字体系统：标题 / 正文 / 数字 三层）。

字体来源（均可商用、可嵌入小游戏，许可文本随包放入 assets/art/licenses/）：
  - 标题：霞鹜文楷 Medium（LXGW WenKai Medium，SIL OFL 1.1）
      https://github.com/lxgw/LxgwWenKai  v1.530
  - 正文：MiSans Regular（小米 MiSans，MiSans 字体知识产权许可协议 · 免费商用）
      https://hyperos.mi.com/font
  - 数字：Cinzel SemiBold（Cinzel，SIL OFL 1.1，静态实例 wght=600）
      https://github.com/google/fonts/tree/main/ofl/cinzel

用法：
  node tools/fonts/extract_charset.mjs        # 1) 抽取全项目字符表
  python3 tools/fonts/build_fonts.py          # 2) 子集化 → assets/fonts/night-*.woff2 + manifest
  node tools/fonts/check_fonts.mjs            # 3) 缺字/哈希/体积校验

源字体不入库（tools/fonts/candidates 已在 .gitignore 逻辑之外，但不进发布包）；
干净 clone 不需要重跑本脚本：子集字体与 manifest 已入库，`npm run check:fonts` 只读校验。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
FONT_DIR = ROOT / "assets" / "fonts"
META_DIR = ROOT / "tools" / "fonts"
CHARSET_FILE = META_DIR / "charset.txt"
CAND_DIR = META_DIR / "candidates"

DEFAULT_TITLE = CAND_DIR / "LXGWWenKai-Medium.ttf"
DEFAULT_BODY = CAND_DIR / "MiSans-Regular.ttf"
DEFAULT_NUM = CAND_DIR / "Cinzel.ttf"

MAX_TITLE_BYTES = 120 * 1024
MAX_BODY_BYTES = 260 * 1024
MAX_NUM_BYTES = 32 * 1024
MAX_TOTAL_BYTES = 320 * 1024
TITLE_TOP_N = 320
NUM_WEIGHT = 600

# 标题/短标签必含字符（缺字检测硬样本；写入 charset 并强制进入标题子集）
TITLE_REQUIRED_TEXT = (
    "怒潮孤帆起锚出海海图大世界船坞图鉴联机升级三选一撤离结算胜利失败继续再战返回"
    "主菜单音量设置须知今日最佳指南标题确认取消开始暂停选择进化武器被动道具海域"
    "长夜灯下深暗回港三分钟一潮活着才算赢航记沉船遗物风暴"
)


def sha256_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def is_cjk(ch: str) -> bool:
    cp = ord(ch)
    return 0x4E00 <= cp <= 0x9FFF or 0x3400 <= cp <= 0x4DBF


def classify(chars: list[str]):
    common, rare = [], []
    for ch in chars:
        if not is_cjk(ch):
            common.append(ch)
            continue
        try:
            b = ch.encode("gb2312")
            if len(b) == 2 and 0xB0 <= b[0] <= 0xD7:
                common.append(ch)
            else:
                rare.append(ch)
        except UnicodeEncodeError:
            rare.append(ch)
    return common, rare


def frequency_order(chars: list[str], sources: list[pathlib.Path]):
    from collections import Counter
    import re
    cnt = Counter()
    for p in sources:
        s = p.read_text(encoding="utf-8", errors="ignore")
        s = re.sub(r"/\*[\s\S]*?\*/", "", s)
        s = re.sub(r"(?m)^\s*//.*$", "", s)
        for m in re.finditer(r"'([^'\\]*(?:\\.[^'\\]*)*)'|\"([^\"\\]*(?:\\.[^\"\\]*)*)\"|`([^`\\]*(?:\\.[^`\\]*)*)`", s):
            t = m.group(1) or m.group(2) or m.group(3) or ""
            for ch in t:
                if ch in chars:
                    cnt[ch] += 1
    return sorted(chars, key=lambda c: (-cnt.get(c, 0), ord(c)))


def subset_run(src: pathlib.Path, text: str, out: pathlib.Path, instancer_wght: int | None = None):
    """把 src 子集化到 text，输出 woff2；返回覆盖字形集合。"""
    from fontTools import subset
    from fontTools.ttLib import TTFont

    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = []
    opts.drop_tables += ["GSUB", "GPOS", "GDEF"]
    opts.hinting = False
    opts.desubroutinize = True
    opts.notdef_outline = True
    opts.recalc_bounds = True
    opts.name_IDs = [1, 2, 4, 6]
    opts.name_languages = [0x409]
    font = TTFont(str(src), lazy=False)
    if instancer_wght is not None and "fvar" in font:
        from fontTools.varLib import instancer
        font = instancer.instantiateVariableFont(font, {"wght": instancer_wght})
    ss = subset.Subsetter(options=opts)
    ss.populate(text=text)
    ss.subset(font)
    out.parent.mkdir(parents=True, exist_ok=True)
    subset.save_font(font, str(out), opts)
    tt = TTFont(str(out))
    cmap = set()
    for table in tt["cmap"].tables:
        cmap.update(chr(cp) for cp in table.cmap.keys())
    tt.close()
    return cmap


def collect_sources():
    return sorted([ROOT / "game.js"] + list((ROOT / "js").rglob("*.js")))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--charset", default=str(CHARSET_FILE))
    ap.add_argument("--title", default=str(DEFAULT_TITLE))
    ap.add_argument("--body", default=str(DEFAULT_BODY))
    ap.add_argument("--num", default=str(DEFAULT_NUM))
    ap.add_argument("--title-top-n", type=int, default=TITLE_TOP_N)
    args = ap.parse_args()

    charset_path = pathlib.Path(args.charset)
    if not charset_path.exists():
        print(f"[FAIL] 缺少字符表 {charset_path}；先运行 node tools/fonts/extract_charset.mjs", file=sys.stderr)
        return 2
    charset = sorted(set(charset_path.read_text(encoding="utf-8")) - {"\n", "\r"})
    charset_text = "".join(charset)

    for label, path in (("title", args.title), ("body", args.body), ("num", args.num)):
        if not pathlib.Path(path).exists():
            print(f"[FAIL] 缺少源字体 {label}: {path}", file=sys.stderr)
            print("       候选字体目录 tools/fonts/candidates/ 需要以下文件：LXGWWenKai-Medium.ttf / MiSans-Regular.ttf / Cinzel.ttf")
            return 2

    non_cjk = [c for c in charset if not is_cjk(c)]
    cjk = [c for c in charset if is_cjk(c)]
    ordered_cjk = frequency_order(cjk, collect_sources())
    title_chars = set(non_cjk) | set(ordered_cjk[: args.title_top_n]) | set(TITLE_REQUIRED_TEXT)
    title_text = "".join(sorted(title_chars))
    body_text = charset_text
    num_text = "".join(sorted(set(non_cjk) | set("0123456789")))

    FONT_DIR.mkdir(parents=True, exist_ok=True)
    specs = [
        ("title", "night-wenkai-title.woff2", args.title, title_text, None, MAX_TITLE_BYTES),
        ("body", "night-misans-body.woff2", args.body, body_text, None, MAX_BODY_BYTES),
        ("num", "night-cinzel-numerals.woff2", args.num, num_text, NUM_WEIGHT, MAX_NUM_BYTES),
    ]
    families = {}
    glyph_sets = {}
    for key, fname, src, text, wght, cap in specs:
        out = FONT_DIR / fname
        print(f"[{key}] {len(text)} 字符 → {out.relative_to(ROOT)}")
        glyphs = subset_run(pathlib.Path(src), text, out, wght)
        glyph_sets[key] = glyphs
        size = out.stat().st_size
        families[key] = {
            "file": f"assets/fonts/{fname}",
            "family": {"title": "Night WenKai", "body": "Night MiSans", "num": "Night Cinzel"}[key],
            "source": {
                "title": "霞鹜文楷 Medium / LXGW WenKai Medium v1.530（SIL OFL 1.1）",
                "body": "MiSans Regular（MiSans 字体知识产权许可协议 · 免费商用）",
                "num": "Cinzel SemiBold（SIL OFL 1.1，Google Fonts，静态实例 wght=600）",
            }[key],
            "sourceFile": pathlib.Path(src).name,
            "bytes": size,
            "maxBytes": cap,
            "sha256": sha256_bytes(out.read_bytes()),
            "subsetChars": len(text),
            "glyphCount": len(glyphs),
            "glyphs": "".join(sorted(glyphs)),
        }

    common, rare = classify(charset)
    union = glyph_sets["title"] | glyph_sets["body"] | glyph_sets["num"]
    missing_all = sorted(set(charset) - union)
    missing_title = sorted(set(TITLE_REQUIRED_TEXT) - glyph_sets["title"])
    total_bytes = sum(f["bytes"] for f in families.values())

    manifest = {
        "schema": "p24-night-fonts-v1",
        "generatedBy": "tools/fonts/build_fonts.py",
        "license": "标题 霞鹜文楷 Medium（SIL OFL 1.1）；正文 MiSans Regular（小米免费商用）；数字 Cinzel（SIL OFL 1.1）。许可文本见 assets/art/licenses/",
        "charset": {
            "file": "tools/fonts/charset.txt",
            "sha256": sha256_bytes(charset_path.read_bytes()),
            "total": len(charset),
            "cjk": len(cjk),
            "common": {"count": len(common), "chars": "".join(common)},
            "rare": {"count": len(rare), "chars": "".join(rare)},
        },
        "families": families,
        "targets": {
            "titleMaxBytes": MAX_TITLE_BYTES,
            "bodyMaxBytes": MAX_BODY_BYTES,
            "numMaxBytes": MAX_NUM_BYTES,
            "totalMaxBytes": MAX_TOTAL_BYTES,
            "totalBytes": total_bytes,
        },
        "titleRequiredText": TITLE_REQUIRED_TEXT,
        "missing": {"charset": missing_all, "titleRequired": missing_title},
    }
    (META_DIR / "fonts.manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"完成：title {families['title']['bytes']/1024:.1f}KB / body {families['body']['bytes']/1024:.1f}KB / "
          f"num {families['num']['bytes']/1024:.1f}KB / 合计 {total_bytes/1024:.1f}KB（目标 ≤{MAX_TOTAL_BYTES/1024:.0f}KB）")
    print(f"覆盖：字符表 {len(charset)}（CJK {len(cjk)}；常用 {len(common)} / 生僻 {len(rare)}），缺字 {len(missing_all)}；标题硬样本缺字 {len(missing_title)}")
    for key, f in families.items():
        if f["bytes"] > f["maxBytes"]:
            print(f"[FAIL] {key} {f['bytes']}B 超过目标 {f['maxBytes']}B", file=sys.stderr)
            return 1
    if missing_all or missing_title:
        print(f"[FAIL] 缺字：charset={missing_all[:20]} title={missing_title[:20]}", file=sys.stderr)
        return 1
    if total_bytes > MAX_TOTAL_BYTES:
        print(f"[FAIL] 字体合计 {total_bytes} B 超过目标 {MAX_TOTAL_BYTES} B", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
