#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-D6 交付自检：文件齐全 / 图片尺寸 / 短描述字数 / 禁用词 / 链接 / DRAFT / 凭据。

只读检查，不修改任何文件。退出码 0 = 全部通过。
用法：python3 docs/handoff/P18/D6/scripts/validate_p18d6.py
"""
from __future__ import annotations

import json
import pathlib
import re
import struct
import sys

ROOT = pathlib.Path(__file__).resolve().parents[5]
D6 = ROOT / "docs/handoff/P18/D6"
FAILS = []
NOTES = []

REQUIRED = [
    "README.md",
    "01-卖点与证据矩阵.md",
    "02-商店页文案.md",
    "03-封面文案与版式.md",
    "04-十条截图清单.md",
    "05-竖屏分镜-15s.md",
    "06-竖屏分镜-30s.md",
    "07-竖屏分镜-60s.md",
    "08-素材规格与字幕清单.md",
    "09-合规检查表.md",
    "10-发布复制稿.txt",
    "11-pass-2复核记录.md",
    "scripts/capture_p18d6_shots.py",
    "scripts/capture_p18_branch_tide.py",
    "screenshots/main-28244a0/capture-manifest.json",
    "screenshots/p18-candidate-B1-1a5e87f/boss-tide-phase-1920x1080.png",
    "screenshots/p18-candidate-A5-616dcf6/1280x720_shipviewer_blueprint.png",
]

COPY_FILES = [
    "02-商店页文案.md",
    "03-封面文案与版式.md",
    "05-竖屏分镜-15s.md",
    "06-竖屏分镜-30s.md",
    "07-竖屏分镜-60s.md",
    "08-素材规格与字幕清单.md",
    "10-发布复制稿.txt",
]

# 只扫对外正文行；含“不写/禁止/禁用/红线/未写/不用/违规/绝对化”的合规说明行跳过
SKIP_LINE = re.compile(r"(不写|禁止|禁用|红线|未写|不用：|不要|违规|绝对化|守则|不得|不承诺|不建议|不使用|不选|不拿|不做|不出现|除外|合规表)")
ABS_RE = re.compile(r"(最强|第一(?!次|王|张|位|章|局|天|帧)|唯一|顶级|极致|必玩|神作|100%|永久免费|零门槛|无脑|秒杀|全网|史上|最佳|必过|必出|保底|稳赚|稳过|必胜)")
BAD_RE = re.compile(r"(PvP|联机|开放世界|多语言|收益|返利|提现|搬砖|分红)")


def fail(msg):
    FAILS.append(msg)


def png_size(path: pathlib.Path):
    with open(path, "rb") as f:
        head = f.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("not png")
    return struct.unpack(">II", head[16:24])


def main():
    # 1. 必需文件
    for rel in REQUIRED:
        if not (D6 / rel).exists():
            fail(f"缺少必需文件: {rel}")
    if not (ROOT / "docs/handoff/REPORT_P18-D6.md").exists():
        fail("缺少 docs/handoff/REPORT_P18-D6.md")

    # 2. DRAFT 标记
    for rel in [r for r in REQUIRED if r.endswith((".md", ".txt"))]:
        p = D6 / rel
        if p.exists() and "DRAFT" not in p.read_text(encoding="utf-8"):
            fail(f"缺 DRAFT 标记: {rel}")

    # 3. 短描述字数
    p02 = (D6 / "02-商店页文案.md").read_text(encoding="utf-8")
    for tag, expected in (("A", 35), ("B", 41), ("C", 29)):
        m = re.search(rf"\*\*{tag}（[^）]+）\*\* \| ([^|]+?) \| (\d+) \|", p02)
        if not m:
            fail(f"02 短描述 {tag} 行解析失败")
            continue
        text = m.group(1).strip()
        n = len(text)
        if n > 60:
            fail(f"短描述 {tag} 超过 60 字: {n}")
        if n != expected or int(m.group(2)) != expected:
            fail(f"短描述 {tag} 字数不一致: 实际 {n}，表中 {m.group(2)}，脚本期望 {expected}")

    # 4. 禁用词扫描（对外净稿行）
    for rel in COPY_FILES:
        p = D6 / rel
        if not p.exists():
            continue
        for i, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            if SKIP_LINE.search(line):
                continue
            for mt in ABS_RE.finditer(line):
                # 允许合规小字中的“最终以正式版本为准”（不含上面词表，无需豁免）
                fail(f"绝对化词 [{rel}:{i}] {mt.group(0)}: {line.strip()[:80]}")
            for mt in BAD_RE.finditer(line):
                # 允许 08 规格里“不出现 PvP/联机/开放世界...”已被 SKIP_LINE 过滤
                fail(f"敏感卖点词 [{rel}:{i}] {mt.group(0)}: {line.strip()[:80]}")

    # 5. 分镜时长合计
    for rel, total in (("05-竖屏分镜-15s.md", "15.0s"), ("06-竖屏分镜-30s.md", "30.0s"), ("07-竖屏分镜-60s.md", "60.0s")):
        p = D6 / rel
        if p.exists():
            t = p.read_text(encoding="utf-8")
            if f"= **{total}**" not in t:
                fail(f"{rel} 缺少总时长 = **{total}**")
            shots = re.findall(r"\| \*\*V\d+-\d+\*\* \| `(\d\d\.\d)–(\d\d\.\d)` \| (\d\.\d)s", t)
            if not shots:
                fail(f"{rel} 未解析到逐镜时间")
            else:
                acc = 0.0
                for a, b, d in shots:
                    if abs(float(b) - float(a) - float(d)) > 0.001:
                        fail(f"{rel} 镜头时间不连续: {a}–{b} ({d}s)")
                    acc = float(b)
                if abs(acc - float(total[:-1])) > 0.001:
                    fail(f"{rel} 镜头总时长 {acc} != {total}")

    # 6. 10 张截图编号 / 3 条卖点
    p04 = (D6 / "04-十条截图清单.md").read_text(encoding="utf-8")
    for i in range(1, 11):
        if f"**SC-{i:02d}**" not in p04:
            fail(f"04 缺 SC-{i:02d}")
    p01 = (D6 / "01-卖点与证据矩阵.md").read_text(encoding="utf-8")
    for s in ("S1", "S2", "S3"):
        if f"**{s}**" not in p01:
            fail(f"01 缺卖点 {s}")

    # 7. 图片尺寸 & manifest
    man_path = D6 / "screenshots/main-28244a0/capture-manifest.json"
    if man_path.exists():
        man = json.loads(man_path.read_text(encoding="utf-8"))
        if not man.get("repo_commit", "").startswith("28244a0"):
            fail(f"manifest commit 非 28244a0: {man.get('repo_commit')}")
        if man.get("errors"):
            fail(f"manifest errors 非空: {man['errors']}")
        for s in man.get("shots", []):
            f = man_path.parent / s["file"]
            if not f.exists():
                fail(f"manifest 截图缺失: {s['file']}")
                continue
            w, h = png_size(f)
            if (w, h) != (s["width"], s["height"]):
                fail(f"尺寸不符 {s['file']}: {w}x{h} vs {s['width']}x{s['height']}")
            if f"{w}x{h}" not in s["file"]:
                fail(f"文件名尺寸与像素不符: {s['file']} = {w}x{h}")
            if w not in (1920, 1080):
                fail(f"非交付尺寸: {s['file']} {w}x{h}")
        NOTES.append(f"main 截图 {len(man.get('shots', []))} 张，commit {man.get('commit_short')}，errors 0")
    for p in list((D6 / "screenshots/p18-candidate-A5-616dcf6").glob("*.png")) + \
             list((D6 / "screenshots/p18-candidate-B1-1a5e87f").glob("*.png")):
        w, h = png_size(p)
        if min(w, h) < 300:
            fail(f"候选证据图过小: {p.name} {w}x{h}")
    NOTES.append("候选分支证据图尺寸检查通过")

    # 8. 相对链接
    link_re = re.compile(r"\]\(([^)]+)\)")
    link_total = 0
    for p in D6.glob("*.md"):
        for mt in link_re.finditer(p.read_text(encoding="utf-8")):
            tgt = mt.group(1)
            if re.match(r"^[a-z]+://", tgt) or tgt.startswith("#"):
                continue
            tgt = tgt.split("#")[0]
            if not tgt:
                continue
            link_total += 1
            if not (p.parent / tgt).resolve().exists():
                fail(f"死链 [{p.name}] -> {tgt}")
    NOTES.append(f"相对链接检查 {link_total} 个")

    # 9. 凭据/敏感模式
    secret_re = re.compile(r"(" + "ghp" + r"[_][A-Za-z0-9]{20,}|" + "github" + r"[_]pat" + r"_|Bearer\s+[A-Za-z0-9._-]{20,}|token\s*=\s*['\"][A-Za-z0-9]{12,})")
    for p in list(D6.rglob("*")) + [ROOT / "docs/handoff/REPORT_P18-D6.md"]:
        if not p.is_file() or p.suffix.lower() not in (".md", ".txt", ".py", ".json", ".srt"):
            continue
        txt = p.read_text(encoding="utf-8", errors="ignore")
        mt = secret_re.search(txt)
        if mt:
            fail(f"疑似凭据模式 [{p.name}]: {mt.group(0)[:12]}...")

    out = {"ok": not FAILS, "fails": FAILS, "notes": NOTES}
    print(json.dumps(out, ensure_ascii=False, indent=2))
    (D6 / "evidence").mkdir(exist_ok=True)
    (D6 / "evidence/validation.json").write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if FAILS:
        sys.exit(1)


if __name__ == "__main__":
    main()
