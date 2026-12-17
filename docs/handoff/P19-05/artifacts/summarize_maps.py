#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""汇总 P19-05 240 局仿真样本（按海图分组：5 图 × 6 种子 × 4 流派 × 2 臂 = 240 局）。"""
from __future__ import annotations

import argparse
import json
import pathlib
import statistics

STYLE_TO_BIOME = {
    "lagoon": "reef",
    "strait": "ice",
    "isles": "village",
    "abyss": "graveyard",
    "vortex": "trench",
}
BIOMES = ["reef", "ice", "graveyard", "trench", "village"]


def summarize(path):
    raw = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))["results"]
    by = {b: [] for b in BIOMES}
    for r in raw:
        bio = STYLE_TO_BIOME.get(r.get("mapStyle"), "?")
        by.setdefault(bio, []).append(r)
    out = {}
    for bio in BIOMES:
        rows = by.get(bio, [])
        n = len(rows)
        wins = sum(1 for r in rows if r.get("win"))
        arms = {}
        for arm in ("items", "noitems"):
            ar = [r for r in rows if r.get("arm") == arm]
            arms[arm] = {
                "n": len(ar),
                "wins": sum(1 for r in ar if r.get("win")),
                "winRate": round(100 * sum(1 for r in ar if r.get("win")) / max(1, len(ar)), 1),
            }
        durs = [float(r.get("duration") or 0) for r in rows]
        causes = {}
        for r in rows:
            if not r.get("win"):
                k = r.get("causeKey") or "unknown"
                causes[k] = causes.get(k, 0) + 1
        sp = [r.get("spectacle") for r in rows]
        ids = sorted({s.get("id") for s in sp if s})
        out[bio] = {
            "n": n,
            "wins": wins,
            "winRate": round(100 * wins / max(1, n), 1),
            "arms": arms,
            "meanDuration": round(statistics.mean(durs), 1) if durs else 0,
            "medianDuration": round(statistics.median(durs), 1) if durs else 0,
            "minDuration": round(min(durs), 1) if durs else 0,
            "maxDuration": round(max(durs), 1) if durs else 0,
            "errors": sum(1 for r in rows if not r.get("ok") or r.get("error")),
            "spectacleIds": ids,
            "spectacleFired": sum(1 for s in sp if s and s.get("fired")),
            "spectacleActivated": sum(1 for s in sp if s and s.get("activated")),
            "spectacleStates": sorted({(s or {}).get("state") for s in sp}),
            "causes": dict(sorted(causes.items(), key=lambda kv: (-kv[1], kv[0]))),
        }
    total = {
        "n": sum(v["n"] for v in out.values()),
        "wins": sum(v["wins"] for v in out.values()),
        "errors": sum(v["errors"] for v in out.values()),
        "winRate": round(100 * sum(v["wins"] for v in out.values()) / max(1, sum(v["n"] for v in out.values())), 1),
    }
    return {"runsPerMap": 48, "maps": out, "total": total}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", required=True)
    ap.add_argument("--out", default="")
    args = ap.parse_args()
    payload = summarize(args.results)
    text = json.dumps(payload, ensure_ascii=False, indent=2)
    if args.out:
        pathlib.Path(args.out).write_text(text, encoding="utf-8")
    print(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
