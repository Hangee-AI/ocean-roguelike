#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-D6R 汇总打包：生成 Boss/每日连拍预览视频 + 全量 SRT + 更新 D6 manifest + SHA256。

读取已产出的：
  docs/handoff/P18/D6R/videos/ship_clips_manifest.json
  docs/handoff/P18/D6R/frames/bossrush/bossrush_frames_manifest.json
  docs/handoff/P18/D6R/frames/daily/daily_frames_manifest.json
生成：
  docs/handoff/P18/D6R/videos/*sequence*.mp4 + .srt（DRAFT 连拍预览）
  docs/handoff/P18/D6R/srt/*.srt
  docs/handoff/P18/D6/manifest.json（更新 D6 manifest，标注 待录→已录、commit、SHA256）
  docs/handoff/P18/D6R/sha256.txt
说明：仅汇总已录制的真实游戏帧；无游戏代码改动。
"""
from __future__ import annotations

import hashlib
import json
import pathlib
import subprocess
import tempfile
from datetime import datetime, timezone, timedelta

ROOT = pathlib.Path(__file__).resolve().parents[5]
D6R = ROOT / "docs/handoff/P18/D6R"
D6 = ROOT / "docs/handoff/P18/D6"
TZ = timezone(timedelta(hours=8))
DATE_TAG = "20261217"


def sha256_file(path: pathlib.Path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def srt_time(sec: float):
    ms = int(round(sec * 1000))
    h = ms // 3600000
    ms %= 3600000
    m = ms // 60000
    ms %= 60000
    s = ms // 1000
    ms %= 1000
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def write_srt(path: pathlib.Path, cues):
    lines = []
    for i, (a, b, text) in enumerate(cues, 1):
        lines.append(str(i))
        lines.append(f"{srt_time(a)} --> {srt_time(b)}")
        lines.append(text)
        lines.append("")
    path.write_text("\n".join(lines), encoding="utf-8")


def make_slideshow(frames, out_mp4: pathlib.Path, slide_s: float):
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    total = slide_s * len(frames)
    with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as f:
        lst = pathlib.Path(f.name)
        for p in frames:
            f.write(f"file '{pathlib.Path(p).resolve()}'\n")
            f.write(f"duration {slide_s}\n")
        f.write(f"file '{pathlib.Path(frames[-1]).resolve()}'\n")
    try:
        subprocess.run([
            "ffmpeg", "-y", "-loglevel", "error",
            "-f", "concat", "-safe", "0", "-i", str(lst),
            "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
            "-vf", "fps=30,format=yuv420p",
            "-r", "30", "-g", "60", "-t", f"{total:.3f}",
            "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p",
            "-b:v", "10M", "-maxrate", "12M", "-bufsize", "20M",
            "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
            "-shortest", "-movflags", "+faststart", str(out_mp4),
        ], check=True)
    finally:
        try:
            lst.unlink()
        except OSError:
            pass


def probe(path: pathlib.Path):
    out = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries",
        "format=duration,bit_rate,size:stream=codec_name,profile,width,height,pix_fmt,r_frame_rate,codec_type,sample_rate,channels",
        "-of", "json", str(path),
    ], text=True)
    return json.loads(out)


def main():
    videos_dir = D6R / "videos"
    srt_dir = D6R / "srt"
    srt_dir.mkdir(parents=True, exist_ok=True)
    ship_m = json.loads((videos_dir / "ship_clips_manifest.json").read_text(encoding="utf-8"))
    boss_m = json.loads((D6R / "frames/bossrush/bossrush_frames_manifest.json").read_text(encoding="utf-8"))
    daily_m = json.loads((D6R / "frames/daily/daily_frames_manifest.json").read_text(encoding="utf-8"))

    seq_assets = []
    # ── Boss Rush 连拍序列（五王登场 + 狂潮相位，10 帧 × 2s = 20s）──
    boss_cues = [
        (0.0, 2.0, "1/5 珊瑚礁母"),
        (2.0, 4.0, "狂潮 · 三向礁刺"),
        (4.0, 6.0, "2/5 冰海巨鲸"),
        (6.0, 8.0, "狂潮 · 冰川奔涌"),
        (8.0, 10.0, "3/5 焚村海妖"),
        (10.0, 12.0, "狂潮 · 十字火墙"),
        (12.0, 14.0, "4/5 沉船缝合怪"),
        (14.0, 16.0, "狂潮 · 五线齐射"),
        (16.0, 18.0, "5/5 裂谷之喉"),
        (18.0, 20.0, "狂潮 · 狂潮吸噬"),
    ]
    order = ["reef", "ice", "village", "graveyard", "trench"]
    for run in boss_m["runs"]:
        res = run["view"]
        shots = sorted(run["shots"], key=lambda s: (order.index(s["type"]), 0 if s["kind"] == "entry" else 1))
        frames = [D6R / s["path"] for s in shots]
        base = f"ncgf_p18d6r_dyvid_V15-02_bossrush-sequence_{res}_1a5e87f_{DATE_TAG}_v01_DRAFT"
        mp4 = videos_dir / (base + ".mp4")
        srt = srt_dir / (base + ".srt")
        make_slideshow(frames, mp4, 2.0)
        write_srt(srt, boss_cues)
        pr = probe(mp4)
        vs = next(s for s in pr["streams"] if s["codec_type"] == "video")
        seq_assets.append({
            "id": "V15-02-seq",
            "kind": "sequence",
            "view": res,
            "file": f"videos/{mp4.name}",
            "srt": f"srt/{srt.name}",
            "width": vs["width"], "height": vs["height"],
            "duration_s": round(float(pr["format"]["duration"]), 3),
            "frames": [s["path"] for s in shots],
            "sha256": sha256_file(mp4),
            "srt_sha256": sha256_file(srt),
            "bytes": mp4.stat().st_size,
            "bit_rate": int(pr["format"].get("bit_rate") or 0),
            "source_commit": boss_m["source_commit"],
            "status": "DRAFT",
        })
    # ── 每日潮汐连拍序列（种子 / 契约 HUD / 结算，3 帧 × 3s = 9s）──
    daily_cues = [
        (0.0, 3.0, "今日种子\n20261217"),
        (3.0, 6.0, "当日契约\n重浪 · 丰潮"),
        (6.0, 9.0, "首次结果已记录"),
    ]
    dmap = {f["kind"]: D6R / f["path"] for f in daily_m["frames"]}
    dframes = [dmap["seed"], dmap["contract"], dmap["result"]]
    base = f"ncgf_p18d6r_dyvid_V60-06_daily-tide-sequence_1080x1920_1a5e87f_{DATE_TAG}_v01_DRAFT"
    mp4 = videos_dir / (base + ".mp4")
    srt = srt_dir / (base + ".srt")
    make_slideshow(dframes, mp4, 3.0)
    write_srt(srt, daily_cues)
    pr = probe(mp4)
    vs = next(s for s in pr["streams"] if s["codec_type"] == "video")
    seq_assets.append({
        "id": "V60-06-seq",
        "kind": "sequence",
        "view": "1080x1920",
        "file": f"videos/{mp4.name}",
        "srt": f"srt/{srt.name}",
        "width": vs["width"], "height": vs["height"],
        "duration_s": round(float(pr["format"]["duration"]), 3),
        "frames": [f["path"] for f in daily_m["frames"]],
        "sha256": sha256_file(mp4),
        "srt_sha256": sha256_file(srt),
        "bytes": mp4.stat().st_size,
        "bit_rate": int(pr["format"].get("bit_rate") or 0),
        "source_commit": daily_m["source_commit"],
        "status": "DRAFT",
    })

    # ── 全量 assets 索引 ──
    assets = []
    status_changes = []

    ship_meta = {
        "sail": ("SC-03 / V30-03 帆船·顺浪追射", "待录（仅 main 帆船常规战斗占位）"),
        "ram": ("SC-03 / V30-04 撞角船·船首撞角", "待录"),
        "lantern": ("SC-03 / V30-05 灯船·灯域庇护", "待录"),
        "ship_icebreaker": ("SC-03 / V30-06 破冰号·冲刺冻缓", "待录"),
        "ship_fisher": ("SC-03 / V30-07 渔火号·尾迹点燃", "待录"),
    }
    for c in ship_m["clips"]:
        title, before = ship_meta[c["ship"]]
        files = [f"videos/{c['file']}", f"srt/{c['srt']}", f"frames/ship_rules/{c['poster']}"]
        for rel in files:
            fp = D6R / rel
            assets.append({
                "id": c["id"], "kind": "clip" if rel.endswith(".mp4") else ("srt" if rel.endswith(".srt") else "poster"),
                "file": rel, "type": "video" if rel.endswith(".mp4") else ("subtitle" if rel.endswith(".srt") else "screenshot"),
                "size": f"{c['video']['width']}x{c['video']['height']}" if rel.endswith(".mp4") else "1080x1920",
                "duration_s": c["duration_s"] if rel.endswith(".mp4") else None,
                "codec": "H.264 High yuv420p 30fps 10Mbps + AAC 48k 192k" if rel.endswith(".mp4") else None,
                "source": "实机录制（P18-A5 局内真实规则触发，固定种子/输入，无头 Chromium 直接取 canvas）",
                "source_commit": c["source_commit"],
                "seed": c["seed"],
                "captured_at": c["captured_at"],
                "device": "Chrome headless + SwiftShader 540x960 CSS dsf2 -> canvas 1080x1920",
                "license_status": "本卡内实机画面（DRAFT，未验收）",
                "status": "已录（DRAFT）",
                "status_before": before,
                "sha256": sha256_file(fp),
                "bytes": fp.stat().st_size,
                "srt": f"srt/{c['srt']}" if rel.endswith(".mp4") else None,
                "rule_triggers_in_clip": c["triggers_in_clip"] if rel.endswith(".mp4") else None,
            })
        status_changes.append({
            "item": title,
            "status_before": before,
            "status_after": "已录（DRAFT）",
            "source_commit": c["source_commit"],
            "source_branch": "deliver/P18-A5",
            "seed": c["seed"],
            "duration_s": c["duration_s"],
            "files": files,
            "sha256": {rel: sha256_file(D6R / rel) for rel in files},
            "notes": "规则触发：" + ", ".join(f"{e['t']}s {c['stat']}={e['stat']}" for e in c["triggers_in_clip"]),
        })

    for run in boss_m["runs"]:
        for s in run["shots"]:
            fp = D6R / s["path"]
            assets.append({
                "id": "SC-04" if s["kind"] == "entry" else "SC-05",
                "kind": f"boss-{s['kind']}",
                "file": s["path"],
                "type": "screenshot",
                "size": f"{s['width']}x{s['height']}",
                "duration_s": None,
                "codec": None,
                "source": f"实机截帧（Boss Rush 一局内第 {s['cleared']+1}/5 王 {s['bossName']} · {'登场' if s['kind']=='entry' else '狂潮相位'}）",
                "source_commit": boss_m["source_commit"],
                "seed": boss_m["seed"],
                "captured_at": boss_m["captured_at"],
                "device": "Chrome headless + SwiftShader 960x540/540x960 CSS dsf2（1920x1080 / 1080x1920）",
                "license_status": "本卡内实机画面（DRAFT，未验收）",
                "status": "已录（DRAFT）",
                "sha256": sha256_file(fp),
                "bytes": fp.stat().st_size,
                "state": {k: s.get(k) for k in ("type", "kind", "t", "state", "spawnT", "tide", "attack", "moveName", "hp", "maxHp", "cleared", "banner", "intro")},
            })
    boss_entry_files = [s["path"] for r in boss_m["runs"] for s in r["shots"] if s["kind"] == "entry"]
    boss_tide_files = [s["path"] for r in boss_m["runs"] for s in r["shots"] if s["kind"] == "tide"]
    status_changes.append({
        "item": "SC-04 五王登场（Boss Rush 一局内 5 王 × 1920×1080 + 1080×1920）",
        "status_before": "待录（仅单帧候选/预警参考）",
        "status_after": "已录（DRAFT）",
        "source_commit": boss_m["source_commit"], "source_branch": "deliver/P18-B1（含 B3）",
        "seed": boss_m["seed"],
        "files": boss_entry_files,
        "sha256": {rel: sha256_file(D6R / rel) for rel in boss_entry_files},
        "notes": "HUD 登场演出卡（名字/绰号/cue/WARNING 横带），五王同局顺序 reef→ice→village→graveyard→trench",
    })
    status_changes.append({
        "item": "SC-05 五王狂潮相位（Boss Rush 一局内 5 王 × 1920×1080 + 1080×1920）",
        "status_before": "待录（仅珊瑚礁母 1 帧横屏候选）",
        "status_after": "已录（DRAFT）",
        "source_commit": boss_m["source_commit"], "source_branch": "deliver/P18-B1（含 B3）",
        "seed": boss_m["seed"],
        "files": boss_tide_files,
        "sha256": {rel: sha256_file(D6R / rel) for rel in boss_tide_files},
        "notes": "每王 tideMove 预警帧 + 顶部狂潮横幅 + 血条「狂潮相位」+ 招式名；第 4 王录制时忽略无关 pacing 横幅避免覆盖",
    })

    for f in daily_m["frames"]:
        fp = D6R / f["path"]
        assets.append({
            "id": f["id"],
            "kind": f"daily-{f['kind']}",
            "file": f["path"],
            "type": "screenshot",
            "size": "1080x1920",
            "duration_s": None,
            "codec": None,
            "source": f"实机截帧（每日潮汐 · {f['kind']}，当天真实日期种子 {daily_m['seed_expected']}）",
            "source_commit": daily_m["source_commit"],
            "seed": daily_m["seed_expected"],
            "captured_at": daily_m["captured_at"],
            "device": "Chrome headless + SwiftShader 540x960 CSS dsf2 -> canvas 1080x1920",
            "license_status": "本卡内实机画面（DRAFT，未验收）",
            "status": "已录（DRAFT）",
            "sha256": sha256_file(fp),
            "bytes": fp.stat().st_size,
            "meta": f["meta"],
        })
    d_seed = [f["path"] for f in daily_m["frames"] if f["kind"] == "seed"]
    d_contract = [f["path"] for f in daily_m["frames"] if f["kind"] == "contract"]
    d_result = [f["path"] for f in daily_m["frames"] if f["kind"] == "result"]
    status_changes.extend([
        {
            "item": "SC-09 每日潮汐·当天真实日期种子（模式面板）",
            "status_before": "待录（仅 20261217 假日期候选图）",
            "status_after": "已录（DRAFT）",
            "source_commit": daily_m["source_commit"], "source_branch": "deliver/P18-B1（含 B3）",
            "seed": daily_m["seed_expected"], "files": d_seed,
            "sha256": {rel: sha256_file(D6R / rel) for rel in d_seed},
            "notes": "拍摄当天系统日期 20261217；面板显示今日 20261217 · 未挑战 + 今日种子/词缀「分裂」",
        },
        {
            "item": "SC-10 每日潮汐·契约选择（局内契约 HUD）",
            "status_before": "待录",
            "status_after": "已录（DRAFT，HUD 展示；无交互式契约选择 UI）",
            "source_commit": daily_m["source_commit"], "source_branch": "deliver/P18-B1（含 B3）",
            "seed": daily_m["seed_expected"], "files": d_contract,
            "sha256": {rel: sha256_file(D6R / rel) for rel in d_contract},
            "notes": "P18-B1 契约按日期固定（今日 重浪/丰潮），无独立契约选择界面；本帧抓到局内 HUD「种子 20261217 · 重浪/丰潮」与战斗画面。",
        },
        {
            "item": "SC-10 每日潮汐·结算页（首次结果已记录）",
            "status_before": "待录",
            "status_after": "已录（DRAFT）",
            "source_commit": daily_m["source_commit"], "source_branch": "deliver/P18-B1（含 B3）",
            "seed": daily_m["seed_expected"], "files": d_result,
            "sha256": {rel: sha256_file(D6R / rel) for rel in d_result},
            "notes": "真实 180s 完成局：潮汐完成 / 今日种子 20261217 / 词缀「分裂」/ 契约 重浪/丰潮 / 首次结果已记录；为完整跑完采用 invincible 拍摄辅助（等同 preview ?god=1）。",
        },
    ])

    for s in seq_assets:
        for rel in (s["file"], s["srt"]):
            fp = D6R / rel
            assets.append({
                "id": s["id"],
                "kind": "sequence" if rel.endswith(".mp4") else "srt",
                "file": rel,
                "type": "video" if rel.endswith(".mp4") else "subtitle",
                "size": f"{s['width']}x{s['height']}",
                "duration_s": s["duration_s"] if rel.endswith(".mp4") else None,
                "codec": "H.264 High yuv420p 30fps 10Mbps + AAC 48k 192k" if rel.endswith(".mp4") else None,
                "source": "由本卡已录真实帧按顺序合成的 DRAFT 连拍预览（帧序列来自同一次 Boss Rush / 每日潮汐运行）",
                "source_commit": s["source_commit"],
                "seed": "scan0" if "boss" in rel else daily_m["seed_expected"],
                "captured_at": datetime.now(TZ).isoformat(timespec="seconds"),
                "device": "ffmpeg concat（源帧为无头实机 canvas）",
                "license_status": "本卡内实机画面（DRAFT，未验收）",
                "status": "已录（DRAFT）",
                "sha256": sha256_file(fp),
                "bytes": fp.stat().st_size,
                "srt": s["srt"] if rel.endswith(".mp4") else None,
            })
        status_changes.append({
            "item": f"{s['id']} 连拍预览序列（{s['view']}）",
            "status_before": "待录（无连续/连拍视频）",
            "status_after": "已录（DRAFT）",
            "source_commit": s["source_commit"],
            "files": [s["file"], s["srt"]],
            "sha256": {s["file"]: sha256_file(D6R / s["file"]), s["srt"]: sha256_file(D6R / s["srt"])},
            "notes": "由同局真实帧按时间顺序合成，配 SRT（每句 ≤10 字）",
        })

    manifest = {
        "task": "P18-D6",
        "updated_by": "P18-D6R",
        "status": "DRAFT",
        "updated_at": datetime.now(TZ).isoformat(timespec="seconds"),
        "asset_root": "docs/handoff/P18/D6R/",
        "asset_path_note": "manifest 的 assets.file 相对 asset_root；仓库内为 docs/handoff/P18/D6R/，共享交付目录根即同一布局（videos/ frames/ srt/）",
        "note": "DRAFT：P18 尚未验收；所有新增素材来自候选分支 A5/B1，最终必须用验收通过的构建重拍并写入完整 SHA。",
        "game_version": {
            "base_main": "28244a074c7b9d66eeaa8784973392cf43709bac",
            "candidates": [
                {"task": "P18-A5", "branch": "deliver/P18-A5", "commit": "616dcf6f1fcf9c882a35e79bb8020cfe25d2a568", "used_for": ["SC-03/V30-03..07 五船规则局内特写"]},
                {"task": "P18-B1", "branch": "deliver/P18-B1", "commit": "1a5e87fab812a6e1e1e2d5ae751b4637192021a4", "includes": ["B3 fa864c7"], "used_for": ["SC-04/SC-05 五王连拍", "SC-09/SC-10 每日潮汐"]},
            ],
            "acceptance": "PENDING",
            "appid_env": "占位 tt0000000000000000（未取得真实 AppID）",
        },
        "status_changes": status_changes,
        "assets": assets,
        "recordings": {
            "ship_clips": {
                "seed": "scan0", "dt": "1/30", "fps": 30, "duration_s": 7.0, "frames": 210,
                "viewport": "540x960 CSS dsf2 -> canvas 1080x1920",
                "video": "H.264 High yuv420p 10Mbps 2-pass + AAC 48k 192k silent placeholder",
                "note": "录制视频时海面 GL 离屏层 540x960 渲染后 2x 合成；船/鱼/UI 与海报帧原生 1080x1920；无头软件 GL 录制限制，验收版需真机重录。",
            },
            "bossrush": {
                "seed": "scan0", "mode": "boss_rush", "dt": "1/30",
                "views": ["1920x1080", "1080x1920"], "one_run_per_view": True,
                "note": "五王同局；登场帧取 HUD 登场演出（state=rise, spawnT>=0.50）；狂潮帧取 tideMove telegraph 早段（timer 0.68–0.85）；忽略无关 pacing 横幅避免覆盖第 4 王狂潮横幅。",
            },
            "daily_tide": {
                "date": daily_m["seed_expected"], "seed": daily_m["seed_expected"],
                "plan": daily_m["run"]["plan"],
                "contract_selection_ui": False,
                "note": "当天真实日期；B1 无交互式契约选择界面，契约按日期固定并在 HUD/结算展示；结算页跑满 180s（拍摄辅助 invincible，等同 preview ?god=1）。",
            },
        },
        "remaining_pending": [
            "官方 12+ 标识、健康忠告接入启动路径（js/boot.js）仍未在运行时展示",
            "隐私政策/用户协议运营主体占位未替换；AppID 为占位",
            "字体/音乐/美术/keyart 授权与 AI 生成台账未归档",
            "验收通过构建完整 SHA 与最终重录（本卡全部为 DRAFT 候选分支素材）",
        ],
    }
    D6.mkdir(parents=True, exist_ok=True)
    (D6 / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # sha256.txt（D6R 全量交换文件）
    lines = []
    for p in sorted(D6R.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(D6R)
        if rel.name in ("ship_clips_manifest.json", "bossrush_frames_manifest.json", "daily_frames_manifest.json"):
            continue  # 元数据/台账 JSON 也列出，但放前面？统一列出全部文件（除 sha256.txt 自身）
        if rel.as_posix() == "sha256.txt":
            continue
        lines.append(f"{sha256_file(p)}  {rel.as_posix()}")
    (D6R / "sha256.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({
        "assets": len(assets), "status_changes": len(status_changes),
        "sequences": [s["file"] for s in seq_assets],
        "manifest": str(D6 / "manifest.json"),
        "sha256_lines": len(lines),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
