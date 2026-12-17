#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""按种子→异象映射汇总 P19-06 仿真样本（每异象 40 局 = 5 种子 × 4 流派 × 2 臂）。"""
from __future__ import annotations
import argparse, json, pathlib, statistics, subprocess

ROOT = pathlib.Path(__file__).resolve().parents[4]
SEEDS = ["sim7","sim8","sim11","sim17","sim25","sim5","sim6","sim12","sim15","sim19",
         "sim4","sim10","sim13","sim18","sim20","sim1","sim9","sim14","sim26","sim29",
         "sim3","sim21","sim36","sim39","sim46","sim2","sim16","sim22","sim27","sim35"]

def seed_map():
    code = ("import { pickAnomaly } from './js/anomalies.js';"
            f"const seeds={json.dumps(SEEDS)};"
            "const o={}; for (const s of seeds) o[s]=pickAnomaly(s,false);"
            "console.log(JSON.stringify(o));")
    out = subprocess.check_output(["node", "--input-type=module", "-e", code], cwd=str(ROOT), text=True)
    return json.loads(out)

def summarize(path, smap):
    raw = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))["results"]
    by = {}
    for r in raw:
        aid = smap.get(r.get("seed"), "?")
        by.setdefault(aid, []).append(r)
    out = {}
    for aid, rows in sorted(by.items()):
        n = len(rows)
        wins = sum(1 for r in rows if r.get("win"))
        arms = {}
        for arm in ("items", "noitems"):
            ar = [r for r in rows if r.get("arm") == arm]
            arms[arm] = {"n": len(ar), "winRate": round(100 * sum(1 for r in ar if r.get("win")) / max(1, len(ar)), 1)}
        durs = [float(r.get("duration") or 0) for r in rows]
        causes = {}
        for r in rows:
            if not r.get("win"):
                k = r.get("causeKey") or "unknown"
                causes[k] = causes.get(k, 0) + 1
        out[aid] = {
            "n": n, "wins": wins, "winRate": round(100 * wins / max(1, n), 1),
            "arms": arms,
            "meanDuration": round(statistics.mean(durs), 1),
            "medianDuration": round(statistics.median(durs), 1),
            "errors": sum(1 for r in rows if not r.get("ok") or r.get("error")),
            "causes": dict(sorted(causes.items(), key=lambda kv: (-kv[1], kv[0]))),
            "minDuration": round(min(durs), 1), "maxDuration": round(max(durs), 1),
        }
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", required=True)
    ap.add_argument("--baseline", default="")
    ap.add_argument("--out", default="")
    args = ap.parse_args()
    smap = seed_map()
    res = summarize(args.results, smap)
    base = summarize(args.baseline, smap) if args.baseline else {}
    payload = {"seedMap": smap, "seedsPerAnomaly": 5, "runsPerAnomaly": 40, "results": res}
    if base:
        payload["baselineSameSeeds"] = base
    out = json.dumps(payload, ensure_ascii=False, indent=2)
    if args.out:
        pathlib.Path(args.out).write_text(out, encoding="utf-8")
    print(out)
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
