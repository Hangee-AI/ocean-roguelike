#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-10 字体子集化脚本（标题 + 正文两个可商用中文字体家族）。

字体来源（SIL OFL 1.1，可商用）：
  - 标题：Noto Serif CJK SC Bold（NotoSerifCJK-Bold.ttc 第 2 个字面 = SC）
  - 正文：Noto Sans CJK SC Regular（NotoSansCJK-Regular.ttc 第 2 个字面 = SC）

用法：
  # 1) 先从现有 data/文案抽字表（Node 零依赖）
  node tools/fonts/extract_charset.mjs
  # 2) 子集化（需要系统有 Noto CJK 字体；产物 assets/fonts/*.woff2 + fonts.manifest.json 入库）
  python3 tools/fonts/build_fonts.py
  # 3) 缺字检测（Node 零依赖，干净 clone 可跑）
  node tools/fonts/check_fonts.mjs

说明：
  - 清洁 clone 不需要重跑本脚本：子集字体与 manifest 已入库，`npm run check:fonts` 只读校验。
  - 标题子集只覆盖高频 500 汉字 + 全部 ASCII/标点，缺字时由正文家族回退（双层覆盖 100%）；
    正文子集覆盖抽出的全部字符（含生僻字）。
  - 不修改玩法数值、不引入运行时依赖。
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

DEFAULT_SERIF = "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"
DEFAULT_SANS = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
FONT_NUMBER_SC = 2  # Noto CJK TTC 顺序：JP, KR, SC, TC, HK

MAX_TITLE_BYTES = 120 * 1024
MAX_BODY_BYTES = 250 * 1024
MAX_TOTAL_BYTES = 360 * 1024
TITLE_TOP_N = 200

# 标题/短标签必含字符（缺字检测的硬样本；仍写入 charset 并强制进入标题子集）
TITLE_REQUIRED_TEXT = (
    "怒潮孤帆起锚出海海图大世界船坞图鉴联机升级三选一撤离结算胜利失败继续再战返回"
    "主菜单音量设置须知今日最佳指南标题确认取消开始暂停选择进化武器被动道具海域"
)


def sha256_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def is_cjk(ch: str) -> bool:
    cp = ord(ch)
    return 0x4E00 <= cp <= 0x9FFF or 0x3400 <= cp <= 0x4DBF


def classify(chars: list[str]):
    """按 GB2312 一级/二级字与 CJK 范围拆分常用/生僻，供报告与缺字检测使用。"""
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
    """按在当前 JS 字符串字面量里出现次数排序（只用于标题高频子集）。"""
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
    ordered = sorted(chars, key=lambda c: (-cnt.get(c, 0), ord(c)))
    return ordered


def subset_font(src: str, font_number: int, text: str, out: pathlib.Path):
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
    font = TTFont(src, fontNumber=font_number, lazy=False)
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
    ap.add_argument("--serif", default=DEFAULT_SERIF)
    ap.add_argument("--sans", default=DEFAULT_SANS)
    ap.add_argument("--title-top-n", type=int, default=TITLE_TOP_N)
    args = ap.parse_args()

    charset_path = pathlib.Path(args.charset)
    if not charset_path.exists():
        print(f"[FAIL] 缺少字符表 {charset_path}；先运行 node tools/fonts/extract_charset.mjs", file=sys.stderr)
        return 2
    charset = sorted(set(charset_path.read_text(encoding="utf-8")) - {"\n", "\r"})
    charset_text = "".join(charset)

    for label, path in (("serif", args.serif), ("sans", args.sans)):
        if not pathlib.Path(path).exists():
            print(f"[FAIL] 缺少源字体 {label}: {path}", file=sys.stderr)
            return 2

    # 标题子集：ASCII/标点全量 + 高频 N 个 CJK + 硬样本
    non_cjk = [c for c in charset if not is_cjk(c)]
    cjk = [c for c in charset if is_cjk(c)]
    ordered_cjk = frequency_order(cjk, collect_sources())
    title_chars = set(non_cjk) | set(ordered_cjk[: args.title_top_n]) | set(TITLE_REQUIRED_TEXT)
    title_text = "".join(sorted(title_chars))
    body_text = charset_text

    FONT_DIR.mkdir(parents=True, exist_ok=True)
    title_out = FONT_DIR / "nuchao-serif-title.woff2"
    body_out = FONT_DIR / "nuchao-sans-body.woff2"
    print(f"标题子集：{len(title_text)} 字符 → {title_out.relative_to(ROOT)}")
    title_glyphs = subset_font(args.serif, FONT_NUMBER_SC, title_text, title_out)
    print(f"正文子集：{len(body_text)} 字符 → {body_out.relative_to(ROOT)}")
    body_glyphs = subset_font(args.sans, FONT_NUMBER_SC, body_text, body_out)

    common, rare = classify(charset)
    union = title_glyphs | body_glyphs
    missing_all = sorted(set(charset) - union)
    missing_title = sorted(set(TITLE_REQUIRED_TEXT) - title_glyphs)

    title_bytes = title_out.stat().st_size
    body_bytes = body_out.stat().st_size
    total_bytes = title_bytes + body_bytes
    manifest = {
        "schema": "p20-fonts-v1",
        "generatedBy": "tools/fonts/build_fonts.py",
        "license": "SIL OFL 1.1（Noto CJK，可商用；见 assets/fonts/OFL.txt）",
        "charset": {
            "file": "tools/fonts/charset.txt",
            "sha256": sha256_bytes(charset_path.read_bytes()),
            "total": len(charset),
            "cjk": len(cjk),
            "common": {"count": len(common), "chars": "".join(common)},
            "rare": {"count": len(rare), "chars": "".join(rare)},
        },
        "families": {
            "title": {
                "file": "assets/fonts/nuchao-serif-title.woff2",
                "family": "NuChao Serif",
                "source": "Noto Serif CJK SC Bold（NotoSerifCJK-Bold.ttc #2）",
                "sourceFile": pathlib.Path(args.serif).name,
                "bytes": title_bytes,
                "maxBytes": MAX_TITLE_BYTES,
                "sha256": sha256_bytes(title_out.read_bytes()),
                "subsetChars": len(title_text),
                "glyphCount": len(title_glyphs),
                "glyphs": "".join(sorted(title_glyphs)),
            },
            "body": {
                "file": "assets/fonts/nuchao-sans-body.woff2",
                "family": "NuChao Sans",
                "source": "Noto Sans CJK SC Regular（NotoSansCJK-Regular.ttc #2）",
                "sourceFile": pathlib.Path(args.sans).name,
                "bytes": body_bytes,
                "maxBytes": MAX_BODY_BYTES,
                "sha256": sha256_bytes(body_out.read_bytes()),
                "subsetChars": len(body_text),
                "glyphCount": len(body_glyphs),
                "glyphs": "".join(sorted(body_glyphs)),
            },
        },
        "targets": {
            "titleMaxBytes": MAX_TITLE_BYTES,
            "bodyMaxBytes": MAX_BODY_BYTES,
            "totalMaxBytes": MAX_TOTAL_BYTES,
            "totalBytes": total_bytes,
        },
        "titleRequiredText": TITLE_REQUIRED_TEXT,
        "missing": {
            "charset": missing_all,
            "titleRequired": missing_title,
        },
    }
    meta_path = META_DIR / "fonts.manifest.json"
    meta_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(
        f"完成：title {title_bytes / 1024:.1f}KB / body {body_bytes / 1024:.1f}KB / "
        f"合计 {total_bytes / 1024:.1f}KB（目标 ≤{MAX_TOTAL_BYTES / 1024:.0f}KB）"
    )
    print(
        f"覆盖：字符表 {len(charset)}（CJK {len(cjk)}；常用 {len(common)} / 生僻 {len(rare)}），"
        f"缺字 {len(missing_all)}；标题硬样本缺字 {len(missing_title)}"
    )
    if missing_all or missing_title:
        print(f"[FAIL] 缺字：charset={missing_all[:20]} title={missing_title[:20]}", file=sys.stderr)
        return 1
    if total_bytes > MAX_TOTAL_BYTES:
        print(f"[FAIL] 字体合计 {total_bytes} B 超过目标 {MAX_TOTAL_BYTES} B", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
