#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""对比两份 648 汇总 JSON（改前/改后），先校验同口径再输出 delta（P18-D2）。

用法：
  python3 tools/sim/compare648.py --before docs/性能/P18-D2/summary-before.json --after docs/性能/P18-D2/summary-after.json
口径校验：种子/流派/臂必须一致；浏览器/平台不一致会显式警告（跨机数据不可直接对比）。
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys


def get(s, *path):
    cur = s
    for p in path:
        if not isinstance(cur, dict):
            return None
        cur = cur.get(p)
    return cur


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--before", required=True)
    ap.add_argument("--after", required=True)
    ap.add_argument("--out", default="")
    args = ap.parse_args()
    b = json.loads(pathlib.Path(args.before).read_text(encoding="utf-8"))
    a = json.loads(pathlib.Path(args.after).read_text(encoding="utf-8"))
    bm, am = b.get("meta") or {}, a.get("meta") or {}
    problems, warnings = [], []
    for key in ("seeds", "archs", "arms"):
        if bm.get(key) != am.get(key):
            problems.append(f"口径不一致 {key}: before={bm.get(key)} after={am.get(key)}")
    for key in ("platform", "browsers"):
        if bm.get(key) != am.get(key):
            warnings.append(f"环境不一致 {key}: before={bm.get(key)} after={am.get(key)}")
    rows = []
    def row(name, bv, av, unit="", lower_better=False):
        if bv is None or av is None:
            d = "—"
        else:
            diff = round(av - bv, 2)
            d = f"{diff:+g}{unit}"
        rows.append((name, bv, av, d, unit))
    row("有道具胜率", get(b, "arms", "items", "winRate"), get(a, "arms", "items", "winRate"), "%")
    row("无道具胜率", get(b, "arms", "noitems", "winRate"), get(a, "arms", "noitems", "winRate"), "%")
    row("依赖差", b.get("dependencyGapPp"), a.get("dependencyGapPp"), "pp")
    for arm in ("items", "noitems"):
        row(f"{arm}·流派差", get(b, "arms", arm, "archRangePp"), get(a, "arms", arm, "archRangePp"), "pp")
        row(f"{arm}·首次自然升级均值", get(b, "arms", arm, "firstLevelAt", "mean"), get(a, "arms", arm, "firstLevelAt", "mean"), "s")
        row(f"{arm}·首次进化均值", get(b, "arms", arm, "firstEvoAt", "mean"), get(a, "arms", arm, "firstEvoAt", "mean"), "s")
        row(f"{arm}·单级面板均值", get(b, "arms", arm, "panel", "meanPanelsPerLevel"), get(a, "arms", arm, "panel", "meanPanelsPerLevel"), "")
        row(f"{arm}·单级选择均值", get(b, "arms", arm, "panel", "meanPicksPerLevel"), get(a, "arms", arm, "panel", "meanPicksPerLevel"), "")
        row(f"{arm}·核心构筑数", get(b, "arms", arm, "builds", "uniqueCoreBuilds"), get(a, "arms", arm, "builds", "uniqueCoreBuilds"), "")
        row(f"{arm}·160s 前死亡占比", get(b, "arms", arm, "deaths", "before160sShare"), get(a, "arms", arm, "deaths", "before160sShare"), "%")
    lines = ["# 648 前后对比", ""]
    lines.append(f"- before：`{bm.get('tag', '—')}` / manifest `{bm.get('manifestSha256', '—')}`")
    lines.append(f"- after：`{am.get('tag', '—')}` / manifest `{am.get('manifestSha256', '—')}`")
    if problems:
        lines.append("")
        lines.append("**不可比（口径不一致）**：")
        lines += [f"- {p}" for p in problems]
    if warnings:
        lines.append("")
        lines.append("**环境警告**：")
        lines += [f"- {w}" for w in warnings]
    lines += ["", "| 指标 | before | after | delta |", "| --- | --- | --- | --- |"]
    for name, bv, av, d, unit in rows:
        lines.append(f"| {name} | {bv if bv is not None else '—'} | {av if av is not None else '—'} | {d} |")
    out = "\n".join(lines)
    if args.out:
        pathlib.Path(args.out).write_text(out, encoding="utf-8")
    print(out)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
