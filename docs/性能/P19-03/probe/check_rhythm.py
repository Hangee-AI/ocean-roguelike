#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-03 验收自检：读取 648 汇总 + 30 局时间戳探针，逐项校验节奏目标。"""
from __future__ import annotations

import json
import pathlib
import statistics
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
EV = ROOT / "evidence"


def main():
    fails = []
    lines = []

    def check(name, ok, detail=""):
        lines.append(f"{'PASS' if ok else 'FAIL'}  {name}  {detail}")
        if not ok:
            fails.append(name)

    summary = json.loads((EV / "summary-after-648.json").read_text(encoding="utf-8"))
    results = json.loads((EV / "results-after-648.json").read_text(encoding="utf-8"))
    probe = json.loads((EV / "probe-after-30.json").read_text(encoding="utf-8"))
    check("648 错误=0 且 648/648", summary.get("errors") == 0 and summary.get("totalRuns") == 648,
          f"runs={summary.get('totalRuns')} errors={summary.get('errors')}")
    for arm in ("items", "noitems"):
        a = summary["arms"][arm]
        rs = [r for r in results["results"] if r.get("arm") == arm]
        ev = [r["firstEvoAt"] for r in rs if r.get("firstEvoAt") is not None]
        rate90 = sum(1 for x in ev if x <= 90) / len(rs)
        check(f"648 {arm} 首升级中位 ≤25s", a["firstLevelAt"]["median"] <= 25, f"{a['firstLevelAt']['median']}s")
        check(f"648 {arm} 首进化中位 ≤80s", a["firstEvoAt"]["median"] <= 80, f"{a['firstEvoAt']['median']}s")
        check(f"648 {arm} 90s 前进化率 ≥70%", rate90 >= 0.70, f"{round(100*rate90,1)}%")
        check(f"648 {arm} 单面板双选保持", abs(a["panel"]["meanPanelsPerLevel"] - 1.0) < 1e-6
              and abs(a["panel"]["meanPicksPerLevel"] - 2.0) < 1e-6,
              f"panels/lv={a['panel']['meanPanelsPerLevel']} picks/lv={a['panel']['meanPicksPerLevel']}")
        check(f"648 {arm} 首升级 ≤90s（≥2 面板）", all(r.get("firstLevelAt") is not None and r["firstLevelAt"] <= 90 for r in rs),
              f"{(sum(1 for r in rs if r.get('firstLevelAt') is not None and r['firstLevelAt'] <= 90))}/{len(rs)}")

    prs = [r for r in probe["results"] if r.get("ok")]
    check("30 局探针无错误", len(prs) == 30, f"n={len(prs)}")
    check("30 局探针无敌人空档 ≤4s", max(r.get("maxZeroEnemyGap", 0) for r in prs) <= 4,
          f"max={max(r.get('maxZeroEnemyGap', 0) for r in prs)}s")
    check("30 局探针 760px 内无目标空档 ≤4s", max(r.get("maxNoNearEnemyGap", 0) for r in prs) <= 4,
          f"max={max(r.get('maxNoNearEnemyGap', 0) for r in prs)}s")
    for arm in ("items", "noitems"):
        rs = [r for r in prs if r["arm"] == arm]
        check(f"30局 {arm} 首升级中位 ≤25s",
              statistics.median([r["firstLevelAt"] for r in rs if r.get("firstLevelAt") is not None]) <= 25)
        check(f"30局 {arm} 首进化中位 ≤80s",
              statistics.median([r["firstEvoAt"] for r in rs if r.get("firstEvoAt") is not None]) <= 80)
        check(f"30局 {arm} 前 90s 进化率 ≥70%",
              sum(1 for r in rs if r.get("evolvedBefore90")) / len(rs) >= 0.70)
        check(f"30局 {arm} 前 90s ≥2 面板", all(r.get("panelsBefore90", 0) >= 2 for r in rs))
        check(f"30局 {arm} 前 90s ≥1 精英/事件",
              all(r.get("eventsBefore90", 0) + r.get("elitesBefore90", 0) >= 1 for r in rs))
        check(f"30局 {arm} 25–45s 首个精英/招牌事件",
              all(r.get("firstEliteOrEventT") is not None and 25 <= r["firstEliteOrEventT"] <= 45 for r in rs))
        alive80 = [r for r in rs if (r.get("duration") or 0) >= 80]
        check(f"30局 {arm} 80–110s 第二决策/高潮（存活局）",
              all((r.get("panels80to110", 0) + r.get("events80to110", 0) + r.get("squads80to110", 0)) >= 1 for r in alive80))
        bos = [r["bossSpawnT"] for r in rs if r.get("bossSpawnT") is not None]
        check(f"30局 {arm} Boss 入场 2:15–2:30",
              len(bos) > 0 and all(135 <= t <= 150 for t in bos), f"{sorted(set(bos))}")
        evs = [r["evacT"] for r in rs if r.get("evacT") is not None]
        check(f"30局 {arm} 撤离窗 2:50", all(168 <= t <= 172 for t in evs), f"{sorted(set(evs))}")
        fins = [r["finishT"] for r in rs if r.get("win")]
        check(f"30局 {arm} 结算 3:00", all(179.5 <= t <= 180.5 for t in fins), f"{sorted(set(fins))}")
    text = "\n".join(lines) + f"\n\nP19-03 CHECK: {'PASS' if not fails else 'FAIL'} ({len(lines)-len(fails)}/{len(lines)})"
    out = ROOT / "evidence" / "p19-check.txt"
    out.write_text(text + "\n", encoding="utf-8")
    print(text)
    return 0 if not fails else 1


if __name__ == "__main__":
    sys.exit(main())
