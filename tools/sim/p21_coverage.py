#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-15 · 新内容覆盖率 / 被选率统计。

口径：
  - 增强样本：4 流派 × 10 种子 × 2 臂 = 80 局，完整 ContractGame（含契约/精英/新敌人），
    记录每次升级面板候选（offered）与实际被选（picked），以及契约出现/接受/拒绝、
    精英与词缀出现、三类新敌人出现/击杀、道具拾取。
  - 基线 648：读取 P21-15 在 p20-rc2 上复跑的 results（81 种子 × 4 流派 × 2 臂），
    计算全武器/被动/进化的持有覆盖率与被选率（沿用 P19-10 audit 口径）。
  - 新内容清单来自 /js/codexdata.js 的 P18_NEW（武器/进化/道具/敌人/契约）；
    P18-B4 新被动（ember/undertow/barnacle）来自 config/images 注释口径；改造另列局内成长与船坞升级。

输出：
  - `*_coverage.json`：全部原始统计 + 每类明细 + 「永远不选 / 永远必选」名单；
  - `*_coverage.md`：可读报告。
  「永远不选 / 永远必选」必须返修：工具只报数不改玩法，问题清单写入报告「需主线改」。

用法：
  python3 tools/sim/p21_coverage.py --out docs/review/p21/15/coverage.json \
      --report docs/review/p21/15/coverage.md \
      --sim648 docs/review/p21/15/baseline-648/results-p21-baseline-648.json --workers 4
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import p21_common as C

P18_NEW_PASSIVES = ["ember", "undertow", "barnacle"]
ARCHS = ["gunner", "summon", "control", "newgear"]
ARMS = [("items", False), ("noitems", True)]
SEEDS = [f"sim{i}" for i in range(1, 11)]


def make_tasks():
    tasks = []
    idx = 0
    for arm, noitems in ARMS:
        for arch in ARCHS:
            for seed in SEEDS:
                # 确定性契约策略：保证三类契约都有出现/接受/拒绝，避免单一策略制造假「永远不选」
                accept = {
                    "heavyTide": idx % 2 == 0,
                    "calmSea": idx % 5 == 0,
                    "sacrifice": idx % 2 == 1,
                }
                tasks.append({
                    "label": f"{arm}:{arch}:{seed}",
                    "seed": seed, "arch": arch, "arm": arm, "noItems": noitems,
                    "mode": "solo", "ship": "sail", "contractAccept": accept,
                })
                idx += 1
    return tasks


def evo_name_from_key(key):
    if not key.startswith("evo:"):
        return None
    return key.split("·", 1)[1].strip() if "·" in key else key[4:].strip()


def norm_offered_picked(r, info=None):
    """把 harness 的 offered/picked key 归一化为统一字符串 key：
    evo:<名字> / weapon:<id> / passive:<id>（来源 info）。"""
    info = info or {}
    wids = set(info.get("weapons") or [])
    pids = set(info.get("passives") or [])
    def norm_key(k):
        name = evo_name_from_key(k)
        if name:
            return f"evo:{name}"
        if k in wids:
            return f"weapon:{k}"
        if k in pids:
            return f"passive:{k}"
        return k
    off = {}
    pick = {}
    for k, v in (r.get("offers") or {}).items():
        key = norm_key(k)
        off[key] = off.get(key, 0) + v
    for k, v in (r.get("picks") or {}).items():
        key = norm_key(k)
        pick[key] = pick.get(key, 0) + v
    return off, pick


def merge_counts(results, info=None):
    """聚合 offered/picked/held（持有=终局武器/被动/进化）。"""
    n = len(results)
    offered, picked = {}, {}
    held = {}
    runs_with = {}
    for r in results:
        off, pk = norm_offered_picked(r, info)
        for k, v in off.items():
            offered[k] = offered.get(k, 0) + v
        for k, v in pk.items():
            picked[k] = picked.get(k, 0) + v
        held_keys = set()
        for wid in (r.get("coreWeapons") or {}):
            held_keys.add(f"weapon:{wid}")
        for pid in (r.get("passives") or {}):
            held_keys.add(f"passive:{pid}")
        for ev in (r.get("evoNames") or []):
            held_keys.add(f"evo:{ev}")
        for k in held_keys:
            held[k] = held.get(k, 0) + 1
        # 按 key 统计出现局数（有该卡被 offer 或持有）
        for k in set(off.keys()) | held_keys:
            runs_with.setdefault(k, set()).add(id(r))
    return n, offered, picked, held, runs_with


def item_row(kind, id_, n, offered, picked, held, runs_with):
    k = f"{kind}:{id_}"
    off = offered.get(k, 0)
    pk = picked.get(k, 0)
    h = held.get(k, 0)
    row = {
        "id": id_, "kind": kind,
        "offered": off, "picked": pk,
        "pickRate": round(100.0 * pk / off, 2) if off else None,
        "heldRuns": h,
        "heldRate": round(100.0 * h / n, 2) if n else None,
        "coverageRate": round(100.0 * len(runs_with.get(k, set())) / n, 2) if n else None,
    }
    row["neverPicked"] = bool(off > 0 and pk == 0) or bool(off == 0 and h == 0)
    row["alwaysPicked"] = bool(off >= 10 and pk == off)
    row["notOffered"] = off == 0
    return row


def contract_rows(results):
    ids = ["heavyTide", "calmSea", "sacrifice"]
    out = {}
    for cid in ids:
        offered_runs = 0
        offered_n = 0
        accepted = 0
        rejected = 0
        for r in results:
            c = r.get("contracts") or {}
            offers = [o.get("id") for o in (c.get("offers") or [])]
            if cid in offers:
                offered_runs += 1
                offered_n += offers.count(cid)
            for d in (c.get("decisions") or []):
                if d.get("id") == cid:
                    if d.get("accept"):
                        accepted += 1
                    else:
                        rejected += 1
        decided = accepted + rejected
        out[cid] = {
            "offeredRuns": offered_runs,
            "coverageRate": round(100.0 * offered_runs / len(results), 2) if results else None,
            "offeredCount": offered_n,
            "accepted": accepted,
            "rejected": rejected,
            "acceptRate": round(100.0 * accepted / decided, 2) if decided else None,
            "neverOffered": bool(offered_runs == 0),
            "neverPicked": bool(decided > 0 and accepted == 0),
            "alwaysPicked": bool(decided >= 10 and accepted == decided),
        }
    return out


def enemy_rows(results, info):
    """精英 / 精英词缀 / 三类新敌人。"""
    n = len(results)
    elite_runs = 0
    elite_spawns = 0
    elite_kills = 0
    affix_runs = {a: 0 for a in (info.get("affixes") or [])}
    affix_spawns = {a: 0 for a in (info.get("affixes") or [])}
    new_enemies = {k: {"spawns": 0, "kills": 0, "runsSpawned": 0, "runsKilled": 0} for k in ["rammer", "siphon", "herald"]}
    for r in results:
        sp = (r.get("spawns") or {})
        kinds = sp.get("kinds") or {}
        aff = sp.get("affixes") or {}
        kb = r.get("killsByKind") or {}
        if kinds.get("elite", 0) > 0 or (r.get("eliteSpawns") or []):
            elite_runs += 1
        elite_spawns += kinds.get("elite", 0)
        elite_kills += kb.get("elite", 0)
        for a, c in aff.items():
            if c > 0:
                affix_runs[a] = affix_runs.get(a, 0) + 1
                affix_spawns[a] = affix_spawns.get(a, 0) + c
        for k in new_enemies:
            if kinds.get(k, 0) > 0:
                new_enemies[k]["runsSpawned"] += 1
                new_enemies[k]["spawns"] += kinds.get(k, 0)
            if kb.get(k, 0) > 0:
                new_enemies[k]["runsKilled"] += 1
                new_enemies[k]["kills"] += kb.get(k, 0)
    affix_out = {}
    for a in affix_spawns:
        affix_out[a] = {
            "spawns": affix_spawns[a],
            "runs": affix_runs.get(a, 0),
            "coverageRate": round(100.0 * affix_runs.get(a, 0) / n, 2) if n else None,
            "killRate": round(100.0 * min(affix_spawns[a], elite_kills) / max(1, elite_spawns), 2) if elite_spawns else None,
            "neverSeen": affix_spawns[a] == 0,
        }
    out_new = {}
    for k, v in new_enemies.items():
        out_new[k] = {
            **v,
            "coverageRate": round(100.0 * v["runsSpawned"] / n, 2) if n else None,
            "killCoverageRate": round(100.0 * v["runsKilled"] / n, 2) if n else None,
            "killRate": round(100.0 * v["kills"] / max(1, v["spawns"]), 2) if v["spawns"] else None,
            "neverSeen": v["spawns"] == 0,
        }
    return {
        "elite": {
            "runsWithSpawn": elite_runs,
            "coverageRate": round(100.0 * elite_runs / n, 2) if n else None,
            "spawns": elite_spawns,
            "kills": elite_kills,
            "killRate": round(100.0 * elite_kills / max(1, elite_spawns), 2) if elite_spawns else None,
        },
        "affixes": affix_out,
        "newEnemies": out_new,
    }


def refit_rows(results, info):
    """改造：新被动选择率 + 局内成长阶 + 船坞永久改造清单。"""
    n, offered, picked, held, runs_with = merge_counts(results, info)
    new_passives = {}
    for pid in P18_NEW_PASSIVES:
        new_passives[pid] = item_row("passive", pid, n, offered, picked, held, runs_with)
    stages = info.get("growthStages") or ["胚船", "加固", "成型"]
    reached = {s: 0 for s in stages}
    final = {s: 0 for s in stages}
    for r in results:
        g = r.get("growth") or {}
        log = g.get("stageLog") or []
        seen = set()
        for ev in log:
            st = ev.get("stage") or 1
            if 1 <= st <= len(stages):
                seen.add(st)
        # 到达过第 i 阶 = 日志最大阶 >= i（或终局阶 >= i）
        maxSeen = max(seen) if seen else (g.get("stage") or 0)
        for i, s in enumerate(stages, start=1):
            if maxSeen >= i:
                reached[s] += 1
        name = g.get("name")
        if name in final:
            final[name] += 1
    growth_stages = {}
    for s in stages:
        growth_stages[s] = {
            "reachedRuns": reached[s],
            "reachedRate": round(100.0 * reached[s] / n, 2) if n else None,
            "finalStageRuns": final[s],
        }
    shipyard = {u: {"available": True, "note": "船坞永久改造：局外遗物购买，不在局内卡池；干净仿真档全 0 级，不产生局内选取率"} for u in (info.get("upgrades") or [])}
    return {"newPassives": new_passives, "growthStages": growth_stages, "shipyardUpgrades": shipyard}


def analyze_648(path):
    p = pathlib.Path(path)
    if not p.is_absolute():
        p = C.ROOT / p
    if not p.is_file():
        return None
    data = json.loads(p.read_text(encoding="utf-8"))
    runs = data.get("results") or []
    out = {"path": str(path), "runs": len(runs), "arms": {}, "info": data.get("meta", {}).get("harnessInfo")}
    for arm in ("items", "noitems"):
        rs = [r for r in runs if r.get("arm") == arm]
        n = len(rs)
        weapons, passives, evos = {}, {}, {}
        for r in rs:
            for k in (r.get("weapons") or {}):
                weapons.setdefault(k, {"held": 0, "wins": 0})
                weapons[k]["held"] += 1
                if r.get("win"):
                    weapons[k]["wins"] += 1
            for k in (r.get("evoNames") or []):
                evos.setdefault(k, {"held": 0, "wins": 0})
                evos[k]["held"] += 1
                if r.get("win"):
                    evos[k]["wins"] += 1
            for k in (r.get("passives") or {}):
                passives.setdefault(k, {"held": 0, "wins": 0})
                passives[k]["held"] += 1
                if r.get("win"):
                    passives[k]["wins"] += 1
        def fmt(d):
            return {k: {"held": v["held"], "heldRate": round(100.0 * v["held"] / n, 2) if n else None,
                        "winRate": round(100.0 * v["wins"] / v["held"], 1) if v["held"] else None}
                    for k, v in sorted(d.items())}
        out["arms"][arm] = {"n": n, "winRate": round(100.0 * sum(1 for r in rs if r.get("win")) / n, 2) if n else None,
                            "weapons": fmt(weapons), "passives": fmt(passives), "evolutions": fmt(evos)}
    return out


def to_markdown(payload):
    cov = payload["coverage"]
    sample = cov["sample"]
    lines = ["# P21-15 · 新内容覆盖率与被选率统计", ""]
    lines.append(f"- 代码/仿真联合指纹：`{payload['meta']['manifestSha256']}`（{payload['meta']['manifestFiles']} 文件）")
    lines.append(f"- git：`{payload['meta']['git']['head']}`（`{payload['meta']['git']['branch']}`，dirty={payload['meta']['git']['dirty']}）")
    lines.append(f"- 增强样本：{sample['n']} 局（4 流派 × 10 种子 × 2 臂，完整 ContractGame）；"
                 f"时间 {payload['meta']['startedAt']} → {payload['meta']['finishedAt']}（{payload['meta']['elapsedSeconds']}s）")
    lines.append(f"- 类别：新武器 {', '.join(payload['newContent']['weapons'])}；新分支 {', '.join(payload['newContent']['branches'])}；"
                 f"新契约 {', '.join(payload['newContent']['contracts'])}；新被动改造 {', '.join(payload['newContent']['newPassives'])}；新敌人 {', '.join(payload['newContent']['enemies'])}")
    lines.append("")

    def table(title, rows, cols):
        lines.append(f"## {title}")
        lines.append("")
        lines.append("| 条目 | " + " | ".join(c[1] for c in cols) + " | 永远不选 | 永远必选 |")
        lines.append("|---|" + "---|" * len(cols) + "---|---|")
        for name, r in rows:
            vals = [str(r.get(k)) if r.get(k) is not None else "—" for k, _ in cols]
            lines.append(f"| {name} | " + " | ".join(vals) + f" | {'是' if r.get('neverPicked') else '否'} | {'是' if r.get('alwaysPicked') else '否'} |")
        lines.append("")

    def section_rows(group, ids, kind):
        out = []
        for i in ids:
            r = cov["sample"]["cards"].get(f"{kind}:{i}")
            if r:
                out.append((i, r))
        return out

    wrows = section_rows("newWeapons", payload["newContent"]["weapons"], "weapon")
    table("新武器（增强样本 offered→picked / 持有）", wrows,
          [("offered", "候选"), ("picked", "被选"), ("pickRate", "被选率%"), ("heldRuns", "持有局"), ("heldRate", "持有率%"), ("coverageRate", "覆盖率%")])
    brows = section_rows("newBranches", payload["newContent"]["branches"], "evo")
    table("新分支进化", brows,
          [("offered", "候选"), ("picked", "被选"), ("pickRate", "被选率%"), ("heldRuns", "持有局"), ("heldRate", "持有率%"), ("coverageRate", "覆盖率%")])
    erows = section_rows("newEvolutions", payload["newContent"]["evolutions"], "evo")
    table("P18 新进化（含主形态+分支）", erows,
          [("offered", "候选"), ("picked", "被选"), ("pickRate", "被选率%"), ("heldRuns", "持有局"), ("heldRate", "持有率%"), ("coverageRate", "覆盖率%")])
    prows = section_rows("newPassives", payload["newContent"]["newPassives"], "passive")
    table("新被动改造（ember/undertow/barnacle）", prows,
          [("offered", "候选"), ("picked", "被选"), ("pickRate", "被选率%"), ("heldRuns", "持有局"), ("heldRate", "持有率%"), ("coverageRate", "覆盖率%")])

    lines.append("## 新契约（重潮/静海/献祭）")
    lines.append("")
    lines.append("| 契约 | 出现局 | 覆盖率% | 出现次数 | 接受 | 拒绝 | 接受率% | 永远不选 | 永远必选 |")
    lines.append("|---|---:|---:|---:|---:|---:|---:|---|---|")
    for cid, r in cov["contracts"].items():
        lines.append(f"| {cid} | {r['offeredRuns']} | {r['coverageRate']} | {r['offeredCount']} | {r['accepted']} | {r['rejected']} | {r['acceptRate']} | {'是' if r['neverPicked'] else '否'} | {'是' if r['alwaysPicked'] else '否'} |")
    lines.append("")
    e = cov["enemies"]
    lines.append("## 新精英 / 精英词缀 / 三类新敌人")
    lines.append("")
    lines.append(f"- 精英：{e['elite']['runsWithSpawn']}/{sample['n']} 局出现（覆盖率 {e['elite']['coverageRate']}%），"
                 f"刷新 {e['elite']['spawns']} 只 / 击杀 {e['elite']['kills']} 只（击杀率 {e['elite']['killRate']}%）。")
    lines.append("")
    lines.append("| 精英词缀 | 刷新数 | 出现局 | 覆盖率% | 击杀率% | 永远不遇 |")
    lines.append("|---|---:|---:|---:|---:|---|")
    for a, r in e["affixes"].items():
        lines.append(f"| {a} | {r['spawns']} | {r['runs']} | {r['coverageRate']} | {r['killRate']} | {'是' if r['neverSeen'] else '否'} |")
    lines.append("")
    lines.append("| 新敌人 | 刷新数 | 出现局 | 覆盖率% | 击杀数 | 击杀局 | 击杀率% | 永远不遇 |")
    lines.append("|---|---:|---:|---:|---:|---:|---:|---|")
    for k, r in e["newEnemies"].items():
        lines.append(f"| {k} | {r['spawns']} | {r['runsSpawned']} | {r['coverageRate']} | {r['kills']} | {r['runsKilled']} | {r['killRate']} | {'是' if r['neverSeen'] else '否'} |")
    lines.append("")
    lines.append("## 改造：局内船体成长与船坞永久改造")
    lines.append("")
    lines.append("| 成长阶 | 到达局 | 到达率% |")
    lines.append("|---|---:|---:|")
    for s, r in cov["refits"]["growthStages"].items():
        lines.append(f"| {s} | {r['reachedRuns']} | {r['reachedRate']} |")
    lines.append("")
    lines.append("船坞永久改造：" + "、".join(cov["refits"]["shipyardUpgrades"].keys()) +
                 f"（共 {len(cov['refits']['shipyardUpgrades'])} 项；干净仿真档全 0 级，局外购买不在局内卡池，未计入选率）。")
    lines.append("")
    # 648 summary
    s648 = payload.get("sim648")
    if s648:
        lines.append("## 648 基线（p20-rc2）持有覆盖率（全武器 / 全被动 / 全进化）")
        lines.append("")
        for arm in ("items", "noitems"):
            a = s648["arms"][arm]
            lines.append(f"### {arm}（n={a['n']}，胜率 {a['winRate']}%）")
            lines.append("")
            for grp in ("weapons", "passives", "evolutions"):
                rows = sorted(a[grp].items(), key=lambda kv: (kv[1]["heldRate"] or 0, kv[0]))
                line = "；".join(f"{k} {v['heldRate']}%" for k, v in rows)
                lines.append(f"- **{grp}**：{line}")
            lines.append("")
    # never/always lists
    lines.append("## 「永远不选 / 永远必选」名单（必须返修）")
    lines.append("")
    never = []
    always = []
    for k, r in cov["sample"]["cards"].items():
        if r.get("neverPicked"):
            never.append(f"增强样本 {k}（offered={r['offered']}, picked={r['picked']}, held={r['heldRuns']}）")
        if r.get("alwaysPicked"):
            always.append(f"增强样本 {k}（offered={r['offered']}, picked={r['picked']}）")
    for cid, r in cov["contracts"].items():
        if r.get("neverPicked"):
            never.append(f"契约 {cid}（offered={r['offeredCount']}, accepted={r['accepted']}）")
        if r.get("alwaysPicked"):
            always.append(f"契约 {cid}（offered={r['offeredCount']}, accepted={r['accepted']}）")
    if s648:
        for arm in ("items", "noitems"):
            a = s648["arms"][arm]
            for grp in ("weapons", "passives", "evolutions"):
                for k, v in a[grp].items():
                    if v["held"] == 0:
                        never.append(f"648/{arm}/{grp} {k}（held=0）")
                    if v["held"] == a["n"]:
                        always.append(f"648/{arm}/{grp} {k}（held={v['held']}/{a['n']}=100%）")
    lines.append("### 永远不选")
    lines.append("")
    if never:
        lines += [f"- {x}" for x in never]
    else:
        lines.append("- 无（所有列入统计的条目均至少在增强样本或 648 基线中被选中/持有；船坞永久改造不在局内卡池，单列于上）。")
    lines.append("")
    low = [f"增强样本 {k}（offered=0, held=0；648 基线握有 {r.get('baseline648Held', 0)} 局）"
           for k, r in cov["sample"]["cards"].items() if r.get("lowSampleOnly")]
    if low:
        lines.append("### 低覆盖条目（增强样本未出现，但 648 基线可被持有，非「永远不选」）")
        lines.append("")
        lines += [f"- {x}" for x in low]
        lines.append("")
    lines.append("### 永远必选 / 100% 持有")
    lines.append("")
    if always:
        lines += [f"- {x}" for x in always]
    else:
        lines.append("- 无")
    lines.append("")
    lines.append("口径：`heldRate` = 终局持有的局数/该臂局数；`pickRate` = 被选次数/进入升级面板候选的次数；"
                 "`coverageRate` = 该条目进入候选或终局持有的局数/局数。契约 `acceptRate` = 接受/（接受+拒绝）。")
    lines.append("")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/review/p21/15/coverage.json")
    ap.add_argument("--report", default="docs/review/p21/15/coverage.md")
    ap.add_argument("--sim648", default="docs/review/p21/15/baseline-648/results-p21-baseline-648.json")
    ap.add_argument("--workers", type=int, default=4)
    args = ap.parse_args()
    tasks = make_tasks()
    res = C.run_tasks(tasks, workers=args.workers, reload_every=20,
                      extra_manifest=("tools/sim/p21_coverage.py",))
    results = res["results"]
    info = res.get("info") or {}
    p18 = info.get("p18") or {}
    evo_info = info.get("evolutions") or []
    branches = []
    evo_names = []
    for e in evo_info:
        # 格式 weapon->passive:name[:branch]
        parts = e.split(":")
        name = parts[1] if len(parts) > 1 else e
        evo_names.append(name)
        if len(parts) > 2 and parts[2] == "branch":
            branches.append(name)
    new_content = {
        "weapons": p18.get("weapons") or ["trawl", "depthcharge", "whaleoil"],
        "evolutions": p18.get("evolutions") or evo_names,
        "branches": branches or ["猎首重弩", "迎潮猎雷", "引潮鲸歌"],
        "items": p18.get("items") or [],
        "enemies": p18.get("enemies") or ["rammer", "siphon", "herald"],
        "contracts": p18.get("contracts") or ["heavyTide", "calmSea", "sacrifice"],
        "newPassives": P18_NEW_PASSIVES,
    }
    n, offered, picked, held, runs_with = merge_counts(results, info)
    cards = {}
    for wid in (info.get("weapons") or []):
        cards[f"weapon:{wid}"] = item_row("weapon", wid, n, offered, picked, held, runs_with)
    for pid in (info.get("passives") or []):
        cards[f"passive:{pid}"] = item_row("passive", pid, n, offered, picked, held, runs_with)
    for ev in evo_names:
        cards[f"evo:{ev}"] = item_row("evo", ev, n, offered, picked, held, runs_with)
    coverage = {
        "sample": {"n": n, "cards": cards},
        "contracts": contract_rows(results),
        "enemies": enemy_rows(results, info),
        "refits": refit_rows(results, info),
    }
    s648 = analyze_648(args.sim648)
    # 结合 648 基线修正「未在增强样本出现但 648 有持有」的假永远不选
    if s648:
        for key, row in cards.items():
            if row["offered"] == 0 and row["heldRuns"] == 0:
                grp = "weapons" if row["kind"] == "weapon" else ("passives" if row["kind"] == "passive" else "evolutions")
                ident = row["id"]
                base_held = sum((s648["arms"][arm][grp].get(ident, {}).get("held", 0) or 0) for arm in ("items", "noitems"))
                if base_held > 0:
                    row["neverPicked"] = False
                    row["lowSampleOnly"] = True
                    row["baseline648Held"] = base_held
    payload = {
        "schema": "p21-coverage-v1",
        "meta": C.meta_block(res, extra_files=("tools/sim/p21_coverage.py",)),
        "newContent": new_content,
        "coverage": coverage,
        "sim648": s648,
        "raw": results,
    }
    out_rel = C.write_json(args.out, payload)
    md = to_markdown(payload)
    rp = pathlib.Path(args.report)
    if not rp.is_absolute():
        rp = C.ROOT / rp
    rp.parent.mkdir(parents=True, exist_ok=True)
    rp.write_text(md, encoding="utf-8")
    never = [k for k, r in cards.items() if r.get("neverPicked")]
    always = [k for k, r in cards.items() if r.get("alwaysPicked")]
    print(f"[coverage] 写入 {out_rel} / {args.report}")
    print(json.dumps({
        "runs": n, "errors": sum(1 for r in results if not r.get("ok")),
        "neverPickedCards": never, "alwaysPickedCards": always,
        "contracts": {k: {"offered": v["offeredCount"], "accepted": v["accepted"], "rejected": v["rejected"]} for k, v in coverage["contracts"].items()},
        "eliteCoverage": coverage["enemies"]["elite"]["coverageRate"],
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
