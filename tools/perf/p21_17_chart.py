#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-17 前后帧时间图（纯 PIL，零第三方绘图依赖）。

用法：
  python3 tools/perf/p21_17_chart.py \
    --before docs/review/p21/17/data/baseline.json \
    --after docs/review/p21/17/data/after.json \
    --outdir docs/review/p21/17
输出：
  frame_time_compare.png   （3 分钟逻辑帧耗时/顿帧冻结占比/关键指标前后对比）
  downgraded_realtime.png  （同机降级实时 rAF 帧间隔与 update/render 耗时前后对比）
"""
from __future__ import annotations

import argparse
import json
import pathlib
from PIL import Image, ImageDraw, ImageFont

BG = (11, 18, 22)
PANEL = (18, 30, 36)
GRID = (38, 56, 64)
TXT = (214, 228, 232)
DIM = (140, 160, 168)
BEFORE = (224, 123, 108)
AFTER = (123, 196, 164)
ACCENT = (232, 176, 74)
BLUE = (106, 168, 216)


def font(size=13):
    # 优先用中文字体（Noto Sans CJK SC），保证图表中文可读；无则回退 DejaVu
    for p, idx in (("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", 2),
                   ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", 0),
                   ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 0),
                   ("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf", 0)):
        try:
            return ImageFont.truetype(p, size, index=idx)
        except Exception:
            pass
    return ImageFont.load_default()


F11 = font(11)
F12 = font(12)
F14 = font(14)
F16 = font(16)
F20 = font(20)


def line_chart(draw, box, title, series, ymax=None, hlines=(), ylabel=""):
    x0, y0, x1, y1 = box
    draw.rectangle(box, fill=PANEL)
    draw.text((x0 + 12, y0 + 8), title, fill=TXT, font=F16)
    px0, py0, px1, py1 = x0 + 68, y0 + 46, x1 - 18, y1 - 42
    draw.rectangle((px0, py0, px1, py1), outline=GRID)
    all_y = [v for s in series for v in s["values"] if v is not None]
    if ymax is None:
        ymax = max(all_y + [0.001]) * 1.15
    else:
        ymax = max(ymax, max(all_y + [0.001]) * 1.05)
    ymax = max(ymax, 0.001)
    for i in range(5):
        yy = py0 + (py1 - py0) * i / 4
        draw.line((px0, yy, px1, yy), fill=GRID)
        draw.text((px0 - 8, yy - 7), f"{ymax * (1 - i / 4):.2f}", fill=DIM, font=F12, anchor="ra")
    if ylabel:
        draw.text((x0 + 10, py0 - 16), ylabel, fill=DIM, font=F12)
    # 参考线
    for val, label, col in hlines:
        if val <= ymax:
            yy = py1 - (py1 - py0) * (val / ymax)
            for xx in range(int(px0), int(px1), 10):
                draw.line((xx, yy, min(xx + 5, px1), yy), fill=col)
            draw.text((px1 - 4, yy - 14), label, fill=col, font=F12, anchor="ra")
    max_n = max((len(s["values"]) for s in series), default=1)
    max_n = max(1, max_n)
    for s in series:
        vals = s["values"]
        col = s["color"]
        pts = []
        for i, v in enumerate(vals):
            if v is None:
                continue
            xx = px0 + (px1 - px0) * (i + 0.5) / max_n
            yy = py1 - (py1 - py0) * (max(0.0, min(v, ymax)) / ymax)
            pts.append((xx, yy))
        if len(pts) > 1:
            draw.line(pts, fill=col, width=2)
        for xx, yy in pts:
            draw.ellipse((xx - 2, yy - 2, xx + 2, yy + 2), fill=col)
    # 图例
    lx = px0 + 6
    for s in series:
        draw.rectangle((lx, y1 - 28, lx + 14, y1 - 16), fill=s["color"])
        draw.text((lx + 19, y1 - 29), s["name"], fill=TXT, font=F12)
        lx += 28 + int(draw.textlength(s["name"], font=F12))


def bar_group(draw, box, title, rows, unit="", lower_better=True):
    x0, y0, x1, y1 = box
    draw.rectangle(box, fill=PANEL)
    draw.text((x0 + 12, y0 + 8), title, fill=TXT, font=F16)
    n = len(rows)
    if n == 0:
        return
    row_h = max(28, (y1 - y0 - 56) // n)
    label_w = 230
    bx0, bx1 = x0 + label_w, x1 - 110
    vmax = max([max(r["before"], r["after"]) for r in rows] + [0.001])
    for i, r in enumerate(rows):
        yy = y0 + 48 + i * row_h
        draw.text((x0 + 12, yy + 3), r["name"], fill=TXT, font=F14)
        for j, (key, col, label) in enumerate((("before", BEFORE, "before"), ("after", AFTER, "after"))):
            val = r[key]
            by = yy + j * 12
            bw = (bx1 - bx0) * (val / vmax)
            draw.rectangle((bx0, by, bx0 + max(1, bw), by + 9), fill=col)
            draw.text((bx1 + 8, by - 3), f"{val:g}{unit}", fill=col, font=F12)
        draw.text((x1 - 54, yy + 3), r.get("dir", ""), fill=DIM, font=F12)


def wrap_text(draw, text, max_w, fnt):
    out, cur = [], ""
    for ch in str(text):
        if ch == "\n":
            out.append(cur); cur = ""; continue
        if draw.textlength(cur + ch, font=fnt) > max_w and cur:
            out.append(cur); cur = ch
        else:
            cur += ch
    if cur:
        out.append(cur)
    return out


def make_compare(before_path, after_path, outdir):
    b = json.loads(pathlib.Path(before_path).read_text(encoding="utf-8"))
    a = json.loads(pathlib.Path(after_path).read_text(encoding="utf-8"))
    bl, al = b["logic_3min"], a["logic_3min"]
    img = Image.new("RGB", (1600, 1120), BG)
    d = ImageDraw.Draw(img)
    d.text((28, 18), "P21-17 前后帧时间与操作流畅度对比（1280x720 / seed scan1 / 3 分钟固定步长）",
           fill=TXT, font=F20)
    d.text((28, 46),
           f"逻辑帧耗时: 更新+武器+鱼群+Boss/事件 (不含渲染);  基线 {b['label']} vs 修复 {a['label']};  "
           "顿帧占比来自世界冻结帧统计",
           fill=DIM, font=F12)

    def bucket_vals(l, key, n=18):
        rows = l.get("buckets", [])
        vals = [r.get(key) for r in rows]
        while len(vals) < n:
            vals.append(vals[-1] if vals else 0)
        return vals[:n]
    xs = [f"{10 * (i + 1)}s" for i in range(18)]
    # Panel 1: 每 10s 平均 update ms
    s1 = [
        {"name": "baseline", "color": BEFORE, "values": bucket_vals(bl, "avgMs")},
        {"name": "after", "color": AFTER, "values": bucket_vals(al, "avgMs")},
    ]
    line_chart(d, (24, 82, 790, 452), "逻辑帧耗时 / 10s 窗口 avg (ms, 越低越好)",
               s1, hlines=((16.7, "60Hz 预算 16.7ms", ACCENT),), ylabel="update ms")
    # Panel 2: 顿帧冻结占比
    s2 = [
        {"name": "baseline", "color": BEFORE, "values": bucket_vals(bl, "hitstopRatio")},
        {"name": "after", "color": AFTER, "values": bucket_vals(al, "hitstopRatio")},
    ]
    line_chart(d, (810, 82, 1576, 452), "世界顿帧冻结占比 / 10s 窗口 (帧占比, 越低越好)",
               s2, ymax=0.35, hlines=((0.12, "预算 12%", ACCENT),), ylabel="hitstop frames / frames")
    # Panel 3: 关键指标 bar
    def row(name, bv, av, unit="", dir_=""):
        return {"name": name, "before": bv, "after": av, "unit": unit, "dir": dir_}
    rows = [
        row("update p95 (ms)", bl["frameMs"]["p95"], al["frameMs"]["p95"], "ms", "持平/更低"),
        row("update p99 (ms)", bl["frameMs"]["p99"], al["frameMs"]["p99"], "ms", "持平/更低"),
        row("update max (ms)", bl["frameMs"]["max"], al["frameMs"]["max"], "ms", "更低"),
        row("顿帧冻结占比", round(bl["hitstop"]["ratio"] * 100, 1), round(al["hitstop"]["ratio"] * 100, 1), "%", "显著下降"),
        row("单次顿帧均长 (帧)", bl["hitstop"]["avgRunFrames"], al["hitstop"]["avgRunFrames"], "f", "更短"),
        row("180s 对局总帧数", bl["frames"], al["frames"], "f", "减少"),
        row("有效对局速度 (180s/帧数)", round(bl["effectiveGameSpeed"] * 100, 1), round(al["effectiveGameSpeed"] * 100, 1), "%", "更接近实时"),
        row("顿帧中输入→移动 (帧)", bl["inputLatency"]["hitstop"]["frames"], al["inputLatency"]["hitstop"]["frames"], "f", "≤2帧"),
        row("顿帧中开火 (1=是)", 1 if bl["inputLatency"]["hitstop"]["fired"] else 0,
            1 if al["inputLatency"]["hitstop"]["fired"] else 0, "", "恢复"),
        row("主炮间隔 p95 (s)", bl["fire"]["ivP95"], al["fire"]["ivP95"], "s", "更稳"),
    ]
    bar_group(d, (24, 476, 790, 1096), "关键指标前后对比", rows)
    # Panel 4: 时间线（update ms + hitstop 占比）
    d.rectangle((810, 476, 1576, 1096), fill=PANEL)
    d.text((822, 484), "帧耗时/顿帧摘要（同场景同内容量）", fill=TXT, font=F16)
    lines = [
        f"场景：1280x720  seed={'scan1'}  biome={bl.get('biome')}  3 分钟游戏时间 180.0s",
        f"敌鱼维持 36 条 + Boss（沉船缝合怪）持续在场：",
        f"  Boss 招式覆盖 baseline={bl['boss']['moves']}",
        f"              after   ={al['boss']['moves']}",
        f"事件量：hit {bl['events'].get('hit', 0)} -> {al['events'].get('hit', 0)}；"
        f"kill {bl['events'].get('kill', 0)} -> {al['events'].get('kill', 0)}；"
        f"bossTelegraph {bl['events'].get('bossTelegraph', 0)} -> {al['events'].get('bossTelegraph', 0)}",
        f"进化：baseline={bl.get('evolve')}",
        f"      after   ={al.get('evolve')}",
        f"顿帧：frames {bl['hitstop']['frames']} -> {al['hitstop']['frames']}；"
        f"runs {bl['hitstop']['runs']} -> {al['hitstop']['runs']}；"
        f"maxRun {bl['hitstop']['maxRunFrames']}f -> {al['hitstop']['maxRunFrames']}f",
        f"输入→移动：常态 {bl['inputLatency']['normal']['frames']} 帧 -> {al['inputLatency']['normal']['frames']} 帧；"
        f"顿帧中 {bl['inputLatency']['hitstop']['frames']} 帧(dx={bl['inputLatency']['hitstop']['dx']}) -> "
        f"{al['inputLatency']['hitstop']['frames']} 帧(dx={al['inputLatency']['hitstop']['dx']})",
        f"顿帧中炮击：baseline fired={bl['inputLatency']['hitstop']['fired']} -> after fired={al['inputLatency']['hitstop']['fired']}",
        f"技能：冲刺 {bl['skills']['dashCount']} -> {al['skills']['dashCount']}；"
        f"穿甲炮 {bl['skills']['chargeShots']} -> {al['skills']['chargeShots']}；"
        f"大招 {bl['skills']['castOk']} -> {al['skills']['castOk']}",
        f"对象峰值：vfxParts {bl['objectsPeak']['vfxParts']}/{bl['objectsPeak']['vfxRings']} -> "
        f"{al['objectsPeak']['vfxParts']}/{al['objectsPeak']['vfxRings']}；"
        f"fish {bl['objectsPeak']['fish']} -> {al['objectsPeak']['fish']}；"
        f"floaters {bl['objectsPeak']['floaters']} -> {al['objectsPeak']['floaters']}；"
        f"impacts {bl['objectsPeak']['impacts']} -> {al['objectsPeak']['impacts']}",
        f"堆高水位：{bl['heap']['maxMB']}MB -> {al['heap']['maxMB']}MB（tight-loop 未主动 GC，高水位随分配率变化）",
        f"长帧(>16/>33/>50ms)：baseline {bl['frameMs']['over16']}/{bl['frameMs']['over33']}/{bl['frameMs']['over50']} -> "
        f"after {al['frameMs']['over16']}/{al['frameMs']['over33']}/{al['frameMs']['over50']}",
        f"WebGL(SwiftShader) 渲染中位：baseline high={b['webgl_probe']['high']['medianMs']}ms/"
        f"low={b['webgl_probe']['low']['medianMs']}ms -> after high={a['webgl_probe']['high']['medianMs']}ms/"
        f"low={a['webgl_probe']['low']['medianMs']}ms（无 GPU，绝对 60Hz 门槛 BLOCKED）",
    ]
    yy = 514
    for t in lines:
        for chunk in wrap_text(d, t, 720, F11):
            d.text((824, yy), chunk, fill=TXT if yy < 700 else DIM, font=F11)
            yy += 19
        yy += 4
    # 10s 轴标注
    for i in range(18):
        xx = 24 + 68 + (790 - 24 - 68 - 18) * (i + 0.5) / 18
        if i % 3 == 0:
            d.text((xx, 452 - 12), "", fill=DIM, font=F12)
    outdir.mkdir(parents=True, exist_ok=True)
    p1 = outdir / "frame_time_compare.png"
    img.save(p1)

    # 降级实时图
    rd_b = b.get("real_downgraded")
    rd_a = a.get("real_downgraded")
    if rd_b and rd_a:
        img2 = Image.new("RGB", (1600, 900), BG)
        d2 = ImageDraw.Draw(img2)
        d2.text((28, 18), "P21-17 同机降级实时帧间隔 / update+render（1280x720 low 档 + 2D 海面兜底）",
                fill=TXT, font=F20)
        d2.text((28, 46),
                f"环境：{rd_a.get('mode')}；headless SwiftShader 合成器限制下绝对帧率低于真机，"
                "此图用于同机前后相对对比；真实 60Hz/30fps 门槛需真机验证（BLOCKED）。",
                fill=DIM, font=F12)
        ib = rd_b.get("timeline", {}).get("intervals", [])
        ia = rd_a.get("timeline", {}).get("intervals", [])
        n = max(len(ib), len(ia), 1)
        # 对齐到同一长度画折线（x=帧序号）
        def pad(v, n):
            return list(v[:n]) + [None] * max(0, n - len(v))
        line_chart(d2, (24, 82, 790, 470), f"rAF 帧间隔（ms）  baseline vs after（各 {rd_b['seconds']}s / {rd_a['seconds']}s）",
                   [{"name": f"before (p95={rd_b['frameIntervalsMs']['p95']}ms)", "color": BEFORE, "values": pad(ib, n)},
                    {"name": f"after (p95={rd_a['frameIntervalsMs']['p95']}ms)", "color": AFTER, "values": pad(ia, n)}],
                   hlines=((33.3, "30fps 33.3ms", ACCENT), (50.0, "50ms", BEFORE)))
        line_chart(d2, (810, 82, 1576, 470), "render JS 耗时（ms/帧）  baseline vs after",
                   [{"name": f"before (p50={rd_b['renderMs']['p50']} / p95={rd_b['renderMs']['p95']})", "color": BEFORE,
                     "values": pad(rd_b.get("timeline", {}).get("render", []), n)},
                    {"name": f"after (p50={rd_a['renderMs']['p50']} / p95={rd_a['renderMs']['p95']})", "color": AFTER,
                     "values": pad(rd_a.get("timeline", {}).get("render", []), n)}],
                   hlines=((20.0, "20ms", ACCENT), (33.3, "33.3ms", BLUE)))
        rows2 = [
            {"name": "rAF 帧间隔 p50 (ms)", "before": rd_b["frameIntervalsMs"]["p50"], "after": rd_a["frameIntervalsMs"]["p50"], "unit": "ms", "dir": ""},
            {"name": "rAF 帧间隔 p95 (ms)", "before": rd_b["frameIntervalsMs"]["p95"], "after": rd_a["frameIntervalsMs"]["p95"], "unit": "ms", "dir": ""},
            {"name": "rAF 帧间隔 >50ms 帧数", "before": rd_b["frameIntervalsMs"]["over50"], "after": rd_a["frameIntervalsMs"]["over50"], "unit": "f", "dir": ""},
            {"name": "update p95 (ms)", "before": rd_b["updateMs"]["p95"], "after": rd_a["updateMs"]["p95"], "unit": "ms", "dir": "低"},
            {"name": "render p95 (ms)", "before": rd_b["renderMs"]["p95"], "after": rd_a["renderMs"]["p95"], "unit": "ms", "dir": "低"},
            {"name": "LongTask 次数", "before": rd_b["longtasks"]["count"], "after": rd_a["longtasks"]["count"], "unit": "", "dir": ""},
            {"name": "顿帧帧占比", "before": round(rd_b["hitstopRatio"] * 100, 1), "after": round(rd_a["hitstopRatio"] * 100, 1), "unit": "%", "dir": "低"},
            {"name": "堆最高水位 (MB)", "before": rd_b["heap"]["max"] or 0, "after": rd_a["heap"]["max"] or 0, "unit": "MB", "dir": ""},
        ]
        bar_group(d2, (24, 494, 790, 876), "同机降级实时对比（同场景同内容量）", rows2)
        d2.rectangle((810, 494, 1576, 876), fill=PANEL)
        d2.text((822, 502), "读图说明", fill=TXT, font=F16)
        notes = [
            f"• baseline: frames={rd_b['frames']} fps={rd_b['fps']} gameTime={rd_b['gameTime']}s "
            f"update p95={rd_b['updateMs']['p95']}ms render p95={rd_b['renderMs']['p95']}ms",
            f"• after:    frames={rd_a['frames']} fps={rd_a['fps']} gameTime={rd_a['gameTime']}s "
            f"update p95={rd_a['updateMs']['p95']}ms render p95={rd_a['renderMs']['p95']}ms",
            f"• LongTasks(>50ms): baseline {rd_b['longtasks']['count']} (max {rd_b['longtasks']['max']}ms) -> "
            f"after {rd_a['longtasks']['count']} (max {rd_a['longtasks']['max']}ms)",
            f"• 帧间隔 >33ms: {rd_b['frameIntervalsMs']['over33']} -> {rd_a['frameIntervalsMs']['over33']}；"
            f">100ms: {rd_b['frameIntervalsMs']['over100']} -> {rd_a['frameIntervalsMs']['over100']}",
            f"• 对象：fish {rd_b['objectsLast']['fish']}->{rd_a['objectsLast']['fish']}；"
            f"vfxParts {rd_b['objectsLast']['vfxParts']}->{rd_a['objectsLast']['vfxParts']}；"
            f"fx {rd_b['objectsLast']['fx']}->{rd_a['objectsLast']['fx']}",
            "• 该实时跑受无 GPU 的 SwiftShader 合成器限制（约 15-20fps 天花板），",
            "  因此绝对帧率不冒充真机；同机对比与逻辑 3 分钟剖析共同证明修复有效。",
        ]
        yy = 532
        for t in notes:
            for chunk in wrap_text(d2, t, 720, F11):
                d2.text((824, yy), chunk, fill=TXT, font=F11)
                yy += 20
            yy += 5
        p2 = outdir / "downgraded_realtime.png"
        img2.save(p2)
    return str(p1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--before", required=True)
    ap.add_argument("--after", required=True)
    ap.add_argument("--outdir", required=True)
    args = ap.parse_args()
    out = make_compare(args.before, args.after, pathlib.Path(args.outdir))
    print("wrote", out)


if __name__ == "__main__":
    raise SystemExit(main())
