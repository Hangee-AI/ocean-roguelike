#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-15 · 连续 10 局组合记录器。

在完整入口 ContractGame 上，用真实 Game.update(1/30) 连续跑 10 局（含契约 / 模式 / 船 /
海图 / 核心武器 / 进化 / 船体改造 / Boss），输出每局记录、组合哈希与变化度判定：
  - 组合数 ≥ 6；
  - 任意连续 3 局不能完全同「模板 + 核心物品 + 契约」。

用法：
  python3 tools/sim/p21_runs10.py --out docs/review/p21/15/runs10.json \
      --report docs/review/p21/15/runs10.md --workers 2
退出码：0 通过；1 变化度门槛未过或存在失败局。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import p21_common as C

# 10 局计划：刻意覆盖 5 张海图 / 5 艘船 / 4 种模式 / 5 种契约接法；
# 契约/选卡仍由真实局内规则与 bot 决定，不直接改写结果。
RUN_SPECS = [
    {"label": "R01", "seed": "scan0", "ship": "sail", "mode": "solo", "arch": "gunner",
     "contractPolicy": "accept_all"},
    {"label": "R02", "seed": "scan29", "ship": "ram", "mode": "solo", "arch": "ram",
     "contractAccept": {"sacrifice": True, "heavyTide": True, "calmSea": False}},
    {"label": "R03", "seed": "scan2", "ship": "lantern", "mode": "solo", "arch": "control",
     "contractPolicy": "reject_all"},
    {"label": "R04", "seed": "scan1", "ship": "ship_icebreaker", "mode": "solo", "arch": "ram",
     "contractAccept": {"sacrifice": True, "heavyTide": True}},
    {"label": "R05", "seed": "scan11", "ship": "ship_fisher", "mode": "solo", "arch": "lure",
     "contractAccept": {"calmSea": True, "sacrifice": True}},
    {"label": "R06", "seed": "scan29", "ship": "sail", "mode": "solo", "arch": "summon",
     "contractAccept": {"heavyTide": True, "calmSea": True}},
    {"label": "R07", "seed": "scan2", "ship": "lantern", "mode": "solo", "arch": "lure",
     "contractAccept": {"sacrifice": True}},
    {"label": "R08", "seed": "scan1", "ship": "sail", "mode": "challenge:no_supply", "arch": "gunner",
     "contractPolicy": "accept_all"},
    {"label": "R09", "seed": "scan11", "ship": "ram", "mode": "challenge:bare_hull", "arch": "ram",
     "contractPolicy": "reject_all"},
    {"label": "R10", "seed": "scan0", "ship": "sail", "mode": "daily_tide", "arch": "summon",
     "contractPolicy": "reject_all"},
]

PASSIVES = {"sail", "compass", "ram", "net", "school", "tide", "keel", "loader", "ember", "undertow", "barnacle"}


def sha(obj, n=12):
    return hashlib.sha256(json.dumps(obj, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:n]


def core_items(r):
    w = dict(r.get("coreWeapons") or {})
    return {k: w[k] for k in sorted(w)}


def normalize(r):
    """从原始返回中提取 10 局记录字段。"""
    contracts = r.get("contracts") or {}
    accepted = sorted(contracts.get("accepted") or [])
    decisions = contracts.get("decisions") or []
    offers = [o.get("id") for o in (contracts.get("offers") or [])]
    growth = r.get("growth") or {}
    meta = r.get("meta") or {}
    rec = {
        "label": r.get("orchestration"),
        "seed": r.get("seed"),
        "ship": r.get("ship"),
        "mode": r.get("mode"),
        "arch": r.get("arch"),
        "mapStyle": r.get("mapStyle"),
        "mapTemplate": r.get("mapTemplate"),
        "biome": r.get("biome"),
        "bossType": r.get("bossType"),
        "bossKilled": bool(r.get("bossKilled")),
        "contracts": {
            "offered": offers,
            "accepted": accepted,
            "rejected": sorted(contracts.get("rejected") or []),
            "decisions": decisions,
        },
        "coreWeapons": core_items(r),
        "passives": r.get("passives") or {},
        "evoNames": sorted(r.get("evoNames") or []),
        "refit": {
            "growthStage": growth.get("stage"),
            "growthName": growth.get("name"),
            "stageLog": growth.get("stageLog") or [],
            "metaUpgrades": meta.get("upgrades") or {},
            "metaLoadout": meta.get("loadout") or [],
            "skin": growth.get("skin"),
        },
        "result": {
            "ok": bool(r.get("ok")),
            "finished": bool(r.get("finished")),
            "win": bool(r.get("win")),
            "duration": r.get("duration"),
            "level": r.get("level"),
            "kills": r.get("kills"),
            "causeKey": r.get("causeKey"),
        },
        "firstEvoAt": r.get("firstEvoAt"),
        "items": r.get("items") or [],
        "itemCombos": r.get("itemCombos") or {},
        "errs": r.get("errs") or [],
    }
    # 组合标识（与需求字段一一对应）
    token = {
        "ship": rec["ship"],
        "mode": rec["mode"],
        "map": f"{rec['mapStyle']}/{rec['mapTemplate']}/{rec['biome']}",
        "boss": rec["bossType"],
        "contracts": accepted,
        "coreWeapons": sorted(rec["coreWeapons"].items()),
        "evolutions": rec["evoNames"],
        "refit": f"{rec['refit']['growthName']}|{json.dumps(rec['refit']['metaUpgrades'], sort_keys=True)}",
    }
    rec["comboKey"] = "|".join([
        rec["ship"], rec["mode"], f"{rec['mapStyle']}/{rec['mapTemplate']}/{rec['biome']}",
        str(rec["bossType"]), "+".join(accepted),
        ",".join(f"{k}:{v}" for k, v in sorted(rec["coreWeapons"].items())),
        "+".join(rec["evoNames"]),
        rec["refit"]["growthName"] or "",
    ])
    rec["comboHash"] = sha(token)
    # 模板+核心物品+契约（任意连续 3 局检查口径）
    rec["templateCoreContract"] = "|".join([
        f"{rec['mapStyle']}/{rec['mapTemplate']}/{rec['biome']}", str(rec["bossType"]),
        ",".join(f"{k}:{v}" for k, v in sorted(rec["coreWeapons"].items())),
        "+".join(accepted),
    ])
    return rec


def check(records):
    n = len(records)
    combos = {r["comboHash"] for r in records}
    template_combos = {r["templateCoreContract"] for r in records}
    triplets = []
    bad = []
    for i in range(max(0, n - 2)):
        keys = [records[i + j]["templateCoreContract"] for j in range(3)]
        same = len(set(keys)) == 1
        triplets.append({"start": i + 1, "end": i + 3, "same": same,
                         "keys": [records[i + j]["comboHash"] for j in range(3)]})
        if same:
            bad.append(triplets[-1])
    hist = {}
    for r in records:
        hist[r["comboHash"]] = hist.get(r["comboHash"], 0) + 1
    checks = {
        "runs": n == 10,
        "allOk": all(r["result"]["ok"] for r in records),
        "allFinished": all(r["result"]["finished"] for r in records),
        "noErrors": all(not r["errs"] for r in records),
        "uniqueCombos": len(combos),
        "uniqueCombosGe6": len(combos) >= 6,
        "uniqueTemplateCombos": len(template_combos),
        "noConsecutive3Same": len(bad) == 0,
        "consecutive3Violations": bad,
        "comboCounts": hist,
    }
    checks["pass"] = bool(checks["runs"] and checks["allOk"] and checks["allFinished"]
                          and checks["noErrors"] and checks["uniqueCombosGe6"]
                          and checks["noConsecutive3Same"])
    return checks


def to_markdown(payload):
    recs = payload["records"]
    chk = payload["checks"]
    lines = []
    lines.append("# P21-15 · 连续 10 局组合记录")
    lines.append("")
    lines.append(f"- 代码/仿真联合指纹：`{payload['meta']['manifestSha256']}`（{payload['meta']['manifestFiles']} 文件）")
    lines.append(f"- git：`{payload['meta']['git']['head']}`（{payload['meta']['git']['branch']}，dirty={payload['meta']['git']['dirty']}）")
    lines.append(f"- 时间：{payload['meta']['startedAt']} → {payload['meta']['finishedAt']}（{payload['meta']['elapsedSeconds']}s）")
    lines.append(f"- 结论：**{'PASS' if chk['pass'] else 'FAIL'}**；组合数 {chk['uniqueCombos']}（要求 ≥6）；"
                 f"模板+核心物品+契约去重 {chk['uniqueTemplateCombos']}；连续 3 局同模板违规 {len(chk['consecutive3Violations'])} 处")
    lines.append("")
    lines.append("| # | 种子 | 船 | 模式 | 地图/模板/Boss | 契约（接受/拒绝） | 核心武器 | 进化 | 船体改造/成长 | 结果 | 组合哈希 |")
    lines.append("|---|---|---|---|---|---|---|---|---|---|---|")
    for i, r in enumerate(recs):
        c = r["contracts"]
        acc = "+".join(c["accepted"]) or "—"
        rej = "+".join(c["rejected"]) or "—"
        cw = ", ".join(f"{k}{v}" for k, v in sorted(r["coreWeapons"].items()))
        ev = "+".join(r["evoNames"]) or "—"
        rf = f"{r['refit']['growthName']}(阶{r['refit']['growthStage']})，被动 {', '.join(sorted(r['passives'])) or '—'}"
        res = r["result"]
        outcome = ("撤离" if res["win"] else "沉船") + f" {res['duration']}s Lv{res['level']} {res['causeKey'] or ''}"
        lines.append(f"| {i+1} | {r['seed']} | {r['ship']} | {r['mode']} | {r['mapStyle']}/{r['mapTemplate']}/{r['biome']} · {r['bossType']} | {acc} / {rej} | {cw} | {ev} | {rf} | {outcome} | `{r['comboHash']}` |")
    lines.append("")
    lines.append("## 连续 3 局检查")
    lines.append("")
    lines.append("| 窗口 | 3 局模板+核心物品+契约是否完全相同 | 3 局组合哈希 |")
    lines.append("|---|---|---|")
    for t in chk["consecutive3Violations"] or []:
        lines.append(f"| {t['start']}–{t['end']} | 是（违规） | {' / '.join(t['keys'])} |")
    if not chk["consecutive3Violations"]:
        lines.append("| 1–3 … 8–10 | 全部否（0 违规） | — |")
    lines.append("")
    lines.append("判定口径：组合哈希包含 船+模式+地图/模板/生物群系+Boss+契约+核心武器(等级)+进化+改造/成长；"
                 "连续 3 局检查只看「模板+核心物品+契约」，与验收条文一致。")
    lines.append("")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/review/p21/15/runs10.json")
    ap.add_argument("--report", default="docs/review/p21/15/runs10.md")
    ap.add_argument("--workers", type=int, default=2)
    args = ap.parse_args()
    tasks = [dict(s) for s in RUN_SPECS]
    res = C.run_tasks(tasks, workers=args.workers, reload_every=5,
                      extra_manifest=("tools/sim/p21_runs10.py",))
    by_label = {}
    for r in res["results"]:
        label = (r.get("__task") or {}).get("label") or r.get("orchestration")
        by_label[label] = r
    records = []
    for spec in RUN_SPECS:
        r = by_label.get(spec["label"])
        if r is None:
            r = {"ok": False, "finished": False, "errs": ["missing result"], "orchestration": spec["label"],
                 **{k: spec[k] for k in ("seed", "ship", "mode", "arch")}}
        records.append(normalize(r))
    chk = check(records)
    payload = {
        "schema": "p21-runs10-v1",
        "meta": C.meta_block(res, extra_files=("tools/sim/p21_runs10.py",)),
        "checks": chk,
        "records": records,
        "raw": res["results"],
    }
    out_rel = C.write_json(args.out, payload)
    md = to_markdown(payload)
    rp = pathlib.Path(args.report)
    if not rp.is_absolute():
        rp = C.ROOT / rp
    rp.parent.mkdir(parents=True, exist_ok=True)
    rp.write_text(md, encoding="utf-8")
    print(f"[runs10] 写入 {out_rel} / {args.report}")
    print(json.dumps({k: chk[k] for k in ("pass", "runs", "allFinished", "noErrors", "uniqueCombos",
                                          "uniqueTemplateCombos", "noConsecutive3Same")}, ensure_ascii=False))
    return 0 if chk["pass"] else 1


if __name__ == "__main__":
    sys.exit(main())
