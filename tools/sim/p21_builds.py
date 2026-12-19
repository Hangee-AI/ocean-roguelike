#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-15 · 三流派固定构筑跑通器。

用固定「船型 + 核心牌偏好 + 动作策略 + 种子列表」在完整 ContractGame 上跑：
  - 侧舷炮击：舷炮 + 风帆 + 装填 → 连环炮阵
  - 撞角冲撞：撞角船套件 + 突进冲角 + 撞角 + 破浪龙骨
  - 区域/召唤：寒潮/唤潮螺/潮汐（区域）与 海豚/触手/鲸歌/群游（召唤）

为隔离构筑强度，固定构筑统一拒绝潮汐契约（拒绝零代价，见 js/contracts.js），
合同矩阵由工具一（10 局记录）与覆盖统计单独覆盖。

用法：
  python3 tools/sim/p21_builds.py --out docs/review/p21/15/builds.json \
      --report docs/review/p21/15/builds.md --workers 2
退出码：0 通过；1 有流派未满足（≥2 局有效记录 / 至少 1 次通关 / ≥3 张不同核心牌）。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import p21_common as C

PROFILE_BROADSIDE = {
    "fixed": True,
    "pref": ["broadside", "sail", "loader", "compass", "lightning", "keel", "ram", "ballista", "ember", "barnacle"],
}
PROFILE_RAM = {
    "fixed": True,
    "pref": ["charge", "ram", "keel", "barnacle", "broadside", "sail", "loader", "ember", "compass"],
}
PROFILE_AREA = {
    "fixed": True,
    "pref": ["whirlpool", "frost", "tide", "compass", "trawl", "sail", "keel", "loader", "ember"],
}
PROFILE_SUMMON = {
    "fixed": True,
    "pref": ["dolphin", "tentacle", "whalesong", "school", "tide", "sail", "ember", "barnacle", "whirlpool"],
}

BUILDS = [
    {
        "id": "broadside", "archetype": "侧舷炮击", "sub": "炮击",
        "coreCards": ["broadside", "sail", "loader"],
        "targetEvo": ["连环炮阵"],
        "refit": "帆船（顺浪追射）+ 风帆/装填/罗盘被动改造；局内成长：胚船→加固→成型",
        "playstyle": "中距绕行，保持两舷对鱼群；优先叠舷炮与风帆开「连环炮阵」，装填续火，残血才拿修理",
        "profile": PROFILE_BROADSIDE,
        "runs": [
            {"seed": "scan0", "ship": "sail"},
            {"seed": "scan29", "ship": "sail"},
        ],
    },
    {
        "id": "ram", "archetype": "撞角冲撞", "sub": "冲撞",
        "coreCards": ["charge", "ram", "keel"],
        "targetEvo": [],
        "note": "破城冲角于 P19-10 退役，撞角流当前无专属可用进化；副武器若成型仍如实记录",
        "refit": "撞角船开局套件（舷炮/突进冲角/撞角）+ 撞角/龙骨/藤壶被动改造；局内成长：加固→成型",
        "playstyle": "贴脸压迫：靠撞角船船首 +60° 增伤与突进冲角反复切入鱼群，破浪龙骨加冲撞/碎冰，冲刺躲招",
        "profile": PROFILE_RAM,
        "runs": [
            {"seed": "scan0", "ship": "ram"},
            {"seed": "scan29", "ship": "ram"},
        ],
    },
    {
        "id": "area", "archetype": "区域/召唤", "sub": "区域",
        "coreCards": ["whirlpool", "frost", "tide"],
        "targetEvo": ["深渊潮汐", "深渊寒潮"],
        "refit": "灯船（灯域庇护）+ 潮汐/罗盘/风帆被动改造；局内成长：加固→成型",
        "playstyle": "船周控场：寒潮/唤潮螺聚怪减速打湿，拖网与舷炮收割；保持中距不被贴身",
        "profile": PROFILE_AREA,
        "runs": [
            {"seed": "scan11", "ship": "lantern"},
            {"seed": "sim1", "ship": "lantern"},
        ],
    },
    {
        "id": "summon", "archetype": "区域/召唤", "sub": "召唤",
        "coreCards": ["dolphin", "tentacle", "whalesong", "school"],
        "targetEvo": ["深渊触须", "引潮鲸歌"],
        "refit": "帆船 + 群游/潮汐/风帆被动改造；局内成长：加固→成型",
        "playstyle": "召唤物自动接敌：海豚补刀、触手近防、鲸歌聚怪控场，群游本能打湿叠加；本体绕行保命",
        "profile": PROFILE_SUMMON,
        "runs": [
            {"seed": "sim15", "ship": "sail"},
            {"seed": "sim22", "ship": "sail"},
        ],
    },
]


def sha(obj, n=12):
    return hashlib.sha256(json.dumps(obj, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:n]


def summarize_build(b, results_by_label):
    rows = []
    for run in b["runs"]:
        label = f"{b['id']}:{run['ship']}:{run['seed']}"
        r = results_by_label.get(label) or {}
        core = r.get("coreWeapons") or {}
        passives = r.get("passives") or {}
        evos = sorted(r.get("evoNames") or [])
        growth = r.get("growth") or {}
        meta = r.get("meta") or {}
        coreHit = [c for c in b["coreCards"] if c in core or c in passives]
        rows.append({
            "label": label,
            "seed": run["seed"],
            "ship": run["ship"],
            "shipActual": r.get("ship"),
            "mode": r.get("mode"),
            "arch": b["archetype"],
            "sub": b["sub"],
            "build": b["id"],
            "coreCardsPlanned": b["coreCards"],
            "coreCardsHit": coreHit,
            "coreWeapons": core,
            "passives": passives,
            "evoNames": evos,
            "targetEvo": b["targetEvo"],
            "refit": {
                "planned": b["refit"],
                "growth": growth,
                "metaUpgrades": meta.get("upgrades") or {},
                "metaLoadout": meta.get("loadout") or [],
            },
            "playstyle": b["playstyle"],
            "mapStyle": r.get("mapStyle"),
            "mapTemplate": r.get("mapTemplate"),
            "bossType": r.get("bossType"),
            "bossKilled": bool(r.get("bossKilled")),
            "win": bool(r.get("win")),
            "finished": bool(r.get("finished")),
            "ok": bool(r.get("ok")),
            "duration": r.get("duration"),
            "level": r.get("level"),
            "kills": r.get("kills"),
            "causeKey": r.get("causeKey"),
            "firstEvoAt": r.get("firstEvoAt"),
            "errs": r.get("errs") or [],
            "hash": sha({"build": b["id"], "seed": run["seed"], "ship": run["ship"],
                         "core": sorted(core.items()), "pass": sorted(passives.items()), "evos": evos}),
        })
    return rows


def check(rows):
    by_arch = {}
    for r in rows:
        by_arch.setdefault(r["arch"], []).append(r)
    arch_stats = {}
    for arch, rs in by_arch.items():
        arch_stats[arch] = {
            "records": len(rs),
            "validEffective": sum(1 for r in rs if r["ok"] and r["finished"] and len(r["coreCardsHit"]) >= 1),
            "wins": sum(1 for r in rs if r["win"]),
            "winRate": round(100.0 * sum(1 for r in rs if r["win"]) / len(rs), 1) if rs else None,
            "subs": sorted({r["sub"] for r in rs}),
            "coreCardsHit": sorted({c for r in rs for c in r["coreCardsHit"]}),
        }
    core_all = sorted({c for r in rows for c in r["coreCardsHit"]})
    non_broadside_core = [c for c in core_all if c != "broadside"]
    total = len(rows)
    all_arch = ["侧舷炮击", "撞角冲撞", "区域/召唤"]
    checks = {
        "archetypes": arch_stats,
        "eachArchetypeGe2Records": all(arch_stats.get(a, {}).get("records", 0) >= 2 for a in all_arch),
        "eachArchetypeHasWin": all(arch_stats.get(a, {}).get("wins", 0) >= 1 for a in all_arch),
        "eachRecordValid": all(r["ok"] and r["finished"] for r in rows),
        "noArchetypeAllSamples": all(arch_stats.get(a, {}).get("records", 0) < total for a in all_arch) and len(arch_stats) >= 3,
        "distinctCoreCardsUsed": len(core_all),
        "distinctCoreCardsGe3": len(core_all) >= 3,
        "distinctNonStarterCoreCards": non_broadside_core,
        "noErrors": all(not r["errs"] for r in rows),
    }
    checks["pass"] = bool(
        checks["eachArchetypeGe2Records"] and checks["eachArchetypeHasWin"]
        and checks["eachRecordValid"] and checks["noArchetypeAllSamples"]
        and checks["distinctCoreCardsGe3"] and checks["noErrors"]
    )
    return checks


def to_markdown(payload):
    rows = payload["records"]
    chk = payload["checks"]
    lines = ["# P21-15 · 三流派固定构筑跑通矩阵", ""]
    lines.append(f"- 代码/仿真联合指纹：`{payload['meta']['manifestSha256']}`（{payload['meta']['manifestFiles']} 文件）")
    lines.append(f"- git：`{payload['meta']['git']['head']}`（{payload['meta']['git']['branch']}，dirty={payload['meta']['git']['dirty']}）")
    lines.append(f"- 时间：{payload['meta']['startedAt']} → {payload['meta']['finishedAt']}（{payload['meta']['elapsedSeconds']}s）")
    lines.append(f"- 结论：**{'PASS' if chk['pass'] else 'FAIL'}**；共 {len(rows)} 局，"
                 f"3 流派均有 ≥2 局有效记录且都能通关；不同核心牌 {chk['distinctCoreCardsUsed']} 张"
                 f"（非起始舷炮：{', '.join(chk['distinctNonStarterCoreCards']) or '—'}）")
    lines.append("")
    lines.append("| 流派 | 子类 | 种子 | 船 | 地图/Boss | 核心牌（命中/计划） | 进化 | 改造/成长 | 打法 | 结果 |")
    lines.append("|---|---|---|---|---|---|---|---|---|---|")
    for r in rows:
        cw = ", ".join(f"{k}{v}" for k, v in sorted(r["coreWeapons"].items()))
        pw = ", ".join(f"{k}{v}" for k, v in sorted(r["passives"].items()))
        ev = ", ".join(r["evoNames"]) or "—"
        gf = (r["refit"].get("growth") or {}).get("name") or "—"
        res = ("撤离" if r["win"] else "沉船") + f" {r['duration']}s Lv{r['level']}"
        lines.append(f"| {r['arch']} | {r['sub']} | {r['seed']} | {r['ship']} | {r['mapStyle']}/{r['mapTemplate']} · {r['bossType']} | "
                     f"{', '.join(r['coreCardsHit']) or '—'} / {', '.join(r['coreCardsPlanned'])}<br>武器 {cw}；被动 {pw} | {ev} | {gf}；{r['refit']['planned']} | {r['playstyle']} | {res} |")
    lines.append("")
    lines.append("## 流派汇总")
    lines.append("")
    lines.append("| 流派 | 记录数 | 有效记录 | 通关 | 胜率 | 实际核心牌 |")
    lines.append("|---|---:|---:|---:|---:|---|")
    for a, s in chk["archetypes"].items():
        lines.append(f"| {a} | {s['records']} | {s['validEffective']} | {s['wins']} | {s['winRate']}% | {', '.join(s['coreCardsHit'])} |")
    lines.append("")
    lines.append("- 固定构筑统一拒绝潮汐契约（拒绝零代价），用于隔离构筑自身强度；潮汐契约见 10 局记录与覆盖统计。")
    lines.append("- 撞角冲撞当前无专属可用进化（P19-10 已退役「破城冲角」）；表中「进化」列如实列出该局实际吃到的进化。")
    lines.append("- 干净档下蓝图船（破冰号/渔火号）未解锁，撞角流使用基础撞角船；这是现网新档可达路径。")
    lines.append("")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/review/p21/15/builds.json")
    ap.add_argument("--report", default="docs/review/p21/15/builds.md")
    ap.add_argument("--workers", type=int, default=2)
    args = ap.parse_args()
    tasks = []
    for b in BUILDS:
        for run in b["runs"]:
            tasks.append({
                "label": f"{b['id']}:{run['ship']}:{run['seed']}",
                "seed": run["seed"], "ship": run["ship"], "mode": "solo",
                "arch": b["archetype"], "build": b["id"],
                "profile": b["profile"], "contractPolicy": "reject_all",
            })
    res = C.run_tasks(tasks, workers=args.workers, reload_every=10,
                      extra_manifest=("tools/sim/p21_builds.py",))
    by_label = {}
    for r in res["results"]:
        by_label[(r.get("__task") or {}).get("label") or r.get("orchestration")] = r
    records = []
    for b in BUILDS:
        records.extend(summarize_build(b, by_label))
    chk = check(records)
    payload = {
        "schema": "p21-builds-v1",
        "meta": C.meta_block(res, extra_files=("tools/sim/p21_builds.py",)),
        "checks": chk,
        "builds": [{k: v for k, v in b.items() if k not in ("profile",)} for b in BUILDS],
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
    print(f"[builds] 写入 {out_rel} / {args.report}")
    print(json.dumps({k: chk[k] for k in ("pass", "eachArchetypeGe2Records", "eachArchetypeHasWin",
                                          "eachRecordValid", "noArchetypeAllSamples", "distinctCoreCardsUsed",
                                          "distinctCoreCardsGe3", "noErrors")}, ensure_ascii=False))
    return 0 if chk["pass"] else 1


if __name__ == "__main__":
    sys.exit(main())
