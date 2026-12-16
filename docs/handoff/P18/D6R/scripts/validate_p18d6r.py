#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-D6R 交付自检：文件齐全 / 尺寸 / 视频规格 / SRT 字数 / manifest SHA256 / 禁用词 / DRAFT。"""
from __future__ import annotations

import hashlib
import json
import pathlib
import re
import subprocess
import sys

from PIL import Image  # type: ignore

ROOT = pathlib.Path(__file__).resolve().parents[5]
D6R = ROOT / "docs/handoff/P18/D6R"
D6 = ROOT / "docs/handoff/P18/D6"
FAILS = []
NOTES = []


def fail(msg):
    FAILS.append(msg)


def sha256_file(path: pathlib.Path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def probe(path: pathlib.Path):
    out = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries",
        "format=duration,bit_rate,size:stream=codec_name,profile,width,height,pix_fmt,r_frame_rate,avg_frame_rate,codec_type,sample_rate,channels",
        "-of", "json", str(path),
    ], text=True)
    return json.loads(out)


def parse_srt(path: pathlib.Path):
    txt = path.read_text(encoding="utf-8")
    cues = []
    blocks = [b for b in re.split(r"\n\s*\n", txt.strip()) if b.strip()]
    for b in blocks:
        lines = [x.strip() for x in b.splitlines()]
        if len(lines) < 3:
            fail(f"SRT block malformed {path.name}: {lines}")
            continue
        m = re.match(r"(\d\d:\d\d:\d\d,\d\d\d) --> (\d\d:\d\d:\d\d,\d\d\d)", lines[1])
        if not m:
            fail(f"SRT time malformed {path.name}: {lines[1]}")
            continue
        cues.append((m.group(1), m.group(2), lines[2:]))
    return cues


def srt_sec(s):
    h, m, rest = s.split(":")
    sec, ms = rest.split(",")
    return int(h) * 3600 + int(m) * 60 + int(sec) + int(ms) / 1000


def main():
    # 1. 必需文件
    ship_m = json.loads((D6R / "videos/ship_clips_manifest.json").read_text(encoding="utf-8"))
    boss_m = json.loads((D6R / "frames/bossrush/bossrush_frames_manifest.json").read_text(encoding="utf-8"))
    daily_m = json.loads((D6R / "frames/daily/daily_frames_manifest.json").read_text(encoding="utf-8"))
    d6_man = json.loads((D6 / "manifest.json").read_text(encoding="utf-8"))

    if len(ship_m.get("clips", [])) != 5:
        fail("ship clips != 5")
    if boss_m.get("errors"):
        fail(f"boss manifest errors: {boss_m['errors']}")
    if daily_m.get("errors"):
        fail(f"daily manifest errors: {daily_m['errors']}")
    if len(daily_m.get("frames", [])) != 3:
        fail("daily frames != 3")

    # 2. 五船视频 / SRT / 海报
    for c in ship_m["clips"]:
        for rel in (f"videos/{c['file']}", f"srt/{c['srt']}", f"frames/ship_rules/{c['poster']}"):
            if not (D6R / rel).exists():
                fail(f"missing {rel}")
        if c.get("errors"):
            fail(f"{c['ship']} errors: {c['errors']}")
        if not c.get("triggers_in_clip"):
            fail(f"{c['ship']} rule not triggered in clip")
        if len(c["source_commit"]) < 40:
            fail(f"{c['ship']} short commit")
        if sha256_file(D6R / "videos" / c["file"]) != c["sha256"]:
            fail(f"{c['ship']} mp4 sha mismatch")
        with Image.open(D6R / "frames/ship_rules" / c["poster"]) as im:
            if im.size != (1080, 1920):
                fail(f"{c['ship']} poster size {im.size}")
        pr = probe(D6R / "videos" / c["file"])
        vs = next(s for s in pr["streams"] if s["codec_type"] == "video")
        au = next((s for s in pr["streams"] if s["codec_type"] == "audio"), None)
        if vs["codec_name"] != "h264" or vs.get("profile") != "High":
            fail(f"{c['ship']} codec {vs}")
        if (vs["width"], vs["height"], vs["pix_fmt"]) != (1080, 1920, "yuv420p"):
            fail(f"{c['ship']} video fmt {vs}")
        if vs.get("avg_frame_rate") != "30/1":
            fail(f"{c['ship']} fps {vs.get('avg_frame_rate')}")
        dur = float(pr["format"]["duration"])
        if not (6.0 <= dur <= 8.0):
            fail(f"{c['ship']} duration {dur}")
        br = int(pr["format"].get("bit_rate") or 0)
        if not (8_000_000 <= br <= 12_500_000):
            fail(f"{c['ship']} bitrate {br}")
        if not au or au["codec_name"] != "aac" or au["sample_rate"] != "48000" or au["channels"] != 2:
            fail(f"{c['ship']} audio {au}")
    NOTES.append(f"五船视频 {len(ship_m['clips'])} 条：1080x1920 / H.264 High / 30fps / 7.0s / ~10Mbps / 规则均触发")

    # 3. Boss 帧 20 张 + 连拍序列
    for run in boss_m["runs"]:
        if len(run.get("shots", [])) != 10:
            fail(f"boss {run['view']} shots != 10")
        if not run.get("win") or run.get("cleared") != 5:
            fail(f"boss {run['view']} run not win")
        got = [(s["type"], s["kind"]) for s in run["shots"]]
        exp = [(t, k) for t in ["reef", "ice", "village", "graveyard", "trench"] for k in ["entry", "tide"]]
        if got != exp:
            fail(f"boss {run['view']} order {got}")
        for s in run["shots"]:
            fp = D6R / s["path"]
            if not fp.exists():
                fail(f"missing boss frame {s['path']}")
                continue
            exp_size = (1920, 1080) if run["view"] == "1920x1080" else (1080, 1920)
            with Image.open(fp) as im:
                if im.size != exp_size:
                    fail(f"boss frame size {s['path']} {im.size}")
            if sha256_file(fp) != s["sha256"]:
                fail(f"boss frame sha {s['path']}")
            if s["kind"] == "tide":
                if not s.get("tide"):
                    fail(f"tide frame not tide {s['path']}")
                if not (s.get("banner") or {}).get("text", "").startswith("狂潮相位"):
                    fail(f"tide banner wrong {s['path']}: {s.get('banner')}")
    NOTES.append("Boss Rush：两套分辨率各 10 帧（5 王登场 + 5 狂潮相位），同一局通关 5/5")

    # 4. 每日潮汐帧
    kinds = [f["kind"] for f in daily_m["frames"]]
    if kinds != ["seed", "contract", "result"]:
        fail(f"daily kinds {kinds}")
    if daily_m.get("seed_expected") != "20261217":
        fail(f"daily seed expected {daily_m.get('seed_expected')}")
    for f in daily_m["frames"]:
        fp = D6R / f["path"]
        if not fp.exists():
            fail(f"missing daily frame {f['path']}")
            continue
        with Image.open(fp) as im:
            if im.size != (1080, 1920):
                fail(f"daily size {f['path']} {im.size}")
        if sha256_file(fp) != f["sha256"]:
            fail(f"daily sha {f['path']}")
        if "20261217" not in json.dumps(f["meta"], ensure_ascii=False):
            fail(f"daily meta missing real date: {f['kind']}")
    NOTES.append("每日潮汐：真实日期 20261217 三帧（种子面板 / 契约 HUD / 结算）")

    # 5. 连拍序列视频 + 全量 SRT
    seqs = sorted((D6R / "videos").glob("*sequence*.mp4"))
    if len(seqs) != 3:
        fail(f"sequence videos {len(seqs)}")
    for v in seqs:
        pr = probe(v)
        vs = next(s for s in pr["streams"] if s["codec_type"] == "video")
        if vs["codec_name"] != "h264" or vs["pix_fmt"] != "yuv420p" or vs.get("avg_frame_rate") != "30/1":
            fail(f"seq spec {v.name} {vs}")
        if vs["width"] not in (1920, 1080) or vs["height"] not in (1080, 1920):
            fail(f"seq dims {v.name}")
        if "bossrush" in v.name and abs(float(pr["format"]["duration"]) - 20.0) > 0.1:
            fail(f"seq duration {v.name} {pr['format']['duration']}")
        if "daily" in v.name and abs(float(pr["format"]["duration"]) - 9.0) > 0.1:
            fail(f"seq duration {v.name} {pr['format']['duration']}")

    srt_files = sorted((D6R / "srt").glob("*.srt"))
    if len(srt_files) != 8:
        fail(f"srt files {len(srt_files)}")
    bad_words = re.compile(r"(最|第一(?!次|王|张|位|章|局|天|帧)|唯一|稳赚|必赢|必过|收益|返利|提现|PvP|联机)")
    for s in srt_files:
        cues = parse_srt(s)
        if not cues:
            fail(f"empty srt {s.name}")
        prev_end = -1
        for a, b, lines in cues:
            sa, sb = srt_sec(a), srt_sec(b)
            if sb <= sa:
                fail(f"srt time order {s.name} {a} {b}")
            if sa < prev_end - 1e-6:
                fail(f"srt overlap {s.name}")
            prev_end = sb
            if s.name.find("daily-tide") < 0 and len(lines) != 1:
                fail(f"srt cue lines {s.name}: {lines}")
            if s.name.find("daily-tide") >= 0 and not (1 <= len(lines) <= 2):
                fail(f"srt cue lines {s.name}: {lines}")
            for ln in lines:
                if len(ln) > 10:
                    fail(f"srt line >10 chars ({len(ln)}) {s.name}: {ln}")
                if bad_words.search(ln):
                    fail(f"srt forbidden word {s.name}: {ln}")
    NOTES.append("SRT 8 份：每句 ≤10 字，时间轴合法；无禁用词")

    # 6. D6 manifest 校验
    if d6_man.get("updated_by") != "P18-D6R" or d6_man.get("status") != "DRAFT":
        fail("D6 manifest header mismatch")
    if not d6_man.get("status_changes"):
        fail("D6 manifest status_changes empty")
    asset_root = ROOT / d6_man["asset_root"]
    for a in d6_man.get("assets", []):
        fp = asset_root / a["file"]
        if not fp.exists():
            fail(f"manifest asset missing: {a['file']}")
            continue
        if sha256_file(fp) != a["sha256"]:
            fail(f"manifest sha mismatch: {a['file']}")
        if not a.get("source_commit") or len(a["source_commit"]) < 40:
            fail(f"manifest asset short commit: {a['file']}")
        if a.get("status") != "已录（DRAFT）":
            fail(f"manifest asset status: {a['file']} {a.get('status')}")
    for ch in d6_man.get("status_changes", []):
        if not ch.get("status_before") or not ch.get("status_after") or not ch.get("source_commit"):
            fail(f"status_change incomplete: {ch.get('item')}")
        for rel, h in (ch.get("sha256") or {}).items():
            if not (asset_root / rel).exists():
                fail(f"status_change file missing {rel}")
            elif sha256_file(asset_root / rel) != h:
                fail(f"status_change sha mismatch {rel}")
    NOTES.append(f"D6 manifest 已更新：{len(d6_man.get('assets', []))} assets / {len(d6_man.get('status_changes', []))} 状态变更（待录→已录 DRAFT）")

    # 7. DRAFT 与凭据
    for rel in ["README.md", "REPORT_P18-D6R.md"]:
        p = D6R / rel
        if p.exists() and "DRAFT" not in p.read_text(encoding="utf-8"):
            fail(f"missing DRAFT in {rel}")
    secret_re = re.compile(r"(" + "ghp" + r"[_][A-Za-z0-9]{20,}|" + "github" + r"[_]" + r"pat[_]|Bearer\s+[A-Za-z0-9._-]{20,})")
    for p in list(D6R.rglob("*")) + [D6 / "manifest.json"]:
        if p.is_file() and p.suffix.lower() in (".md", ".txt", ".py", ".json", ".srt"):
            if secret_re.search(p.read_text(encoding="utf-8", errors="ignore")):
                fail(f"secret pattern in {p}")

    out = {"ok": not FAILS, "fails": FAILS, "notes": NOTES}
    (D6R / "evidence").mkdir(parents=True, exist_ok=True)
    (D6R / "evidence/validation.json").write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False, indent=2))
    if FAILS:
        sys.exit(1)


if __name__ == "__main__":
    main()
