#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 648 局原始结果/汇总 JSON 转成可读 Markdown 报告（P18-D2）。"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys

CAUSE_LABEL = {
    "fish": "被鱼群撞沉",
    "shark": "被鲨鱼撕咬",
    "puffer": "被河豚自爆炸沉",
    "angler": "被灯鮟鱇拖进鱼群",
    "summon": "被母巢召唤物围沉",
    "tentacle": "被巨兽触手抽沉",
    "cannon": "被对方炮火击沉",
    "storm": "被风暴吞没",
    "surge": "被深海涌流掀翻",
    "corrosion": "被深海腐蚀耗尽船体",
    "boss": "被终局海兽击沉",
    "eel": "被电鳗电麻/撞击（游戏内文案当前落“船体耗尽”）",
    "coral": "被珊瑚礁体/孢子反伤（游戏内文案当前落“船体耗尽”）",
    "ice": "被碎冰割伤（游戏内文案当前落“船体耗尽”）",
    "fire": "被火/渔屋燃烧（游戏内文案当前落“船体耗尽”）",
    "salvage": "打捞残骸受伤（游戏内文案当前落“船体耗尽”）",
    "unknown": "未知",
}


def fmt_pct(v):
    return "—" if v is None else f"{v:.1f}%"


def arm_block(arm, v):
    lines = []
    lines.append(f"### {arm}（n={v['n']}，胜率 {fmt_pct(v['winRate'])}）")
    lines.append("")
    lines.append("| 指标 | 值 |")
    lines.append("| --- | --- |")
    lines.append(f"| 胜率 | **{fmt_pct(v['winRate'])}**（{v['wins']}/{v['n']}） |")
    arch = " / ".join(f"{k} {fmt_pct(x['winRate'])}（{x['wins']}/{x['n']}）" for k, x in v["byArch"].items())
    lines.append(f"| 流派胜率 | {arch} |")
    lines.append(f"| 流派极差 | {v['archRangePp']}pp |")
    fl = v["firstLevelAt"]
    fp = v["firstPanelAt"]
    fe = v["firstEvoAt"]
    lines.append(f"| 首次自然升级（XP） | 均值 {fl['mean']}s / 中位 {fl['median']}s（n={fl['n']}） |")
    lines.append(f"| 首次升级面板（含 6s 开局卡） | 均值 {fp['mean']}s / 中位 {fp['median']}s |")
    lines.append(f"| 首次进化 | 均值 {fe['mean']}s / 中位 {fe['median']}s（命中 {fe['hit']}/{v['n']} 局） |")
    d = v["deaths"]
    top = "；".join(
        f"#{i+1} `{x['causeKey']}` {CAUSE_LABEL.get(x['causeKey'], x['causeKey'])} {x['count']}（{x['shareOfLosses']}%）"
        for i, x in enumerate(d["top5"])
    ) or "—"
    lines.append(f"| 死亡 Top5（失败 {d['totalLosses']} 局） | {top} |")
    lines.append(f"| 160s 前死亡占比 | {fmt_pct(d['before160sShare'])}（{d['before160s']}/{d['totalLosses']}） |")
    p = v["panel"]
    lines.append(f"| 单级面板次数 | 均值 {p['meanPanelsPerLevel']} / 中位 {p['medianPanelsPerLevel']}；分布 {p['panelHist']} |")
    lines.append(f"| 单级选择次数 | 均值 {p['meanPicksPerLevel']} / 中位 {p['medianPicksPerLevel']} |")
    lines.append(f"| 每面板选项数分布 | {p['panelChoicesHist']} |")
    b = v["builds"]
    lines.append(f"| 构筑组合数 | 核心构筑（武器集合+进化）**{b['uniqueCoreBuilds']}**；完整构筑（含等级）**{b['uniqueFullBuilds']}** |")
    lines.append(f"| 进化覆盖 | {b['runsWithEvo']}/{v['n']} 局有进化；{b['runsWith2Evo']}/{v['n']} 局 ≥2 进化；均值 {b['meanEvolutions']} |")
    combos = "、".join(f"{k} {c}" for k, c in b["itemCombos"].items()) or "—"
    lines.append(f"| 道具组合触发 | {b['runsWithItemCombo']}/{v['n']} 局；{combos} |")
    lines.append(f"| 平均等级 / 平均时长 | {v['meanLevel']} / {v['meanDuration']}s |")
    lines.append(f"| 覆盖地图 | {', '.join(v['mapStyles'])} |")
    lines.append("")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--summary", required=True)
    ap.add_argument("--out", default="")
    args = ap.parse_args()
    s = json.loads(pathlib.Path(args.summary).read_text(encoding="utf-8"))
    meta = s.get("meta") or {}
    lines = []
    lines.append("# 648 局仿真结果")
    lines.append("")
    lines.append(f"- 模拟器版本：`{s['simVersion']}`")
    lines.append(f"- 代码/仿真联合指纹：`{meta.get('manifestSha256', '—')}`（{meta.get('manifestFiles', '—')} 文件）")
    lines.append(f"- git：`{meta.get('git', {}).get('head', '—')}`（{meta.get('git', {}).get('branch', '—')}）")
    lines.append(f"- 时间：{meta.get('startedAt', '—')} → {meta.get('finishedAt', '—')}（{meta.get('elapsedSeconds', '—')}s）")
    lines.append(f"- 口径：{len(meta.get('seeds', []))} 种子 × {len(meta.get('archs', []))} 流派 × {len(meta.get('arms', []))} 臂 = {s['totalRuns']} 局；种子 `{meta.get('seeds', [''])[0]}..{meta.get('seeds', [''])[-1]}`")
    lines.append(f"- 浏览器：{', '.join(meta.get('browsers', []))}；Python {meta.get('python', '—')}；平台 `{meta.get('platform', '—')}`")
    lines.append(f"- 错误：{s['errors']}；依赖差（有道具 − 无道具）：**{s['dependencyGapPp']}pp**；全局去重核心构筑：**{s['uniqueCoreBuildsAll']}**")
    lines.append("")
    for arm in ("items", "noitems"):
        if arm in s["arms"]:
            lines.append(arm_block(arm, s["arms"][arm]))
    if "items" in s["arms"] and "noitems" in s["arms"]:
        gap = s["dependencyGapPp"]
        lines.append("## 验收口径对照（docs/制作手册.md §5.4）")
        lines.append("")
        lines.append("| 编号 | 指标 | B 区间 | 本批实测 |")
        lines.append("| --- | --- | --- | --- |")
        lines.append(f"| AC-NUM-01 | 有道具胜率 | 89–93% | {fmt_pct(s['arms']['items']['winRate'])} |")
        lines.append(f"| AC-NUM-02 | 无道具胜率 | 59–63% | {fmt_pct(s['arms']['noitems']['winRate'])} |")
        lines.append(f"| AC-NUM-03 | 依赖差 | ≤30pp（B 口径 20–30） | {gap}pp |")
        lines.append(f"| AC-NUM-04 | 流派差 | ≤15pp | {s['arms']['items']['archRangePp']} / {s['arms']['noitems']['archRangePp']}pp |")
        lines.append(f"| AC-NUM-05 | 首次进化 | 80–100s（目标~1:30） | {s['arms']['items']['firstEvoAt']['mean']} / {s['arms']['noitems']['firstEvoAt']['mean']}s |")
        lines.append("")
    out = "\n".join(lines)
    if args.out:
        pathlib.Path(args.out).write_text(out, encoding="utf-8")
    else:
        sys.stdout.write(out)


if __name__ == "__main__":
    main()
