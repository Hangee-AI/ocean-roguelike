#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 P18-A2 10 局原始 JSON 汇总成 all-10 口径数据（参照 B1-2 all-10）。

输入：<evidence>/run-01.json … run-10.json（collect_a2.py 产物）
输出：
  <evidence>/all-10/runs.csv
  <evidence>/all-10/buckets-10s.csv
  <evidence>/all-10/summary.json
  <evidence>/all-10/raw/run-01.json …（原始逐次事件/逐秒采样原样复制）
  <evidence>/logs/all-10-summary.log
"""
import argparse, csv, json, shutil, statistics
from pathlib import Path

PAIRS = {
    'broadside': 'sail', 'lightning': 'compass', 'lantern': 'net',
    'dolphin': 'school', 'tentacle': 'school', 'whalesong': 'school',
    'whirlpool': 'tide', 'frost': 'tide', 'mine': 'tide',
    'charge': 'ram', 'ballista': 'keel', 'beacon': 'compass',
}
NEED_W = {k: 2 for k in list(PAIRS.keys()) + list(PAIRS.values())}
NEED_W['broadside'] = 3
NEED_P = {k: 1 for k in list(PAIRS.keys()) + list(PAIRS.values())}


def classify_stage(text):
    t = text or ''
    if t.startswith('海况 ·'):
        return 'phase'
    if t.startswith('威胁 ·'):
        return 'enemy'
    if '涨潮' in t and '暗礁' in t:
        return 'terrain'
    if '深海腐蚀' in t:
        return 'risk'
    if t.startswith('海面出现'):
        return 'event'
    if '物资刷新' in t:
        return 'supply'
    if any(x in t for x in ('礁盘里', '残骸还在', '沟底吐', '一间渔屋', '冰下有', '火上了渔屋', '火借风势', '屋顶烧穿')):
        return 'biome_event'
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--evidence', required=True)
    args = ap.parse_args()
    root = Path(args.evidence)
    outdir = root / 'all-10'
    rawdir = outdir / 'raw'
    logdir = root / 'logs'
    rawdir.mkdir(parents=True, exist_ok=True)
    logdir.mkdir(parents=True, exist_ok=True)

    runs = []
    for p in sorted(root.glob('run-*.json')):
        d = json.loads(p.read_text(encoding='utf-8'))
        if d.get('status') != 'completed':
            continue
        shutil.copy2(p, rawdir / p.name)
        runs.append(d)

    rows = []
    bucket_rows = []
    stage_rows = []
    for d in runs:
        samples = d.get('samples', [])
        kills = d.get('kills', [])
        k30 = sorted([k for k in kills if 0 <= k['t'] <= 30], key=lambda x: x['t'])
        gaps = []
        prev = 0.0
        for k in k30:
            gaps.append((k['t'] - prev, prev, k['t']))
            prev = k['t']
        gaps.append((30.0 - prev, prev, 30.0))
        longest = max(gaps, key=lambda x: x[0])
        nat = (d.get('final') or {}).get('firstNaturalLv3At')
        if nat is None:
            lv = [e for e in d.get('levels', []) if e.get('from') == 2 and e.get('to') == 3]
            nat = lv[0]['t'] if lv else None
        evo = (d.get('final') or {}).get('firstEvoAt')
        if evo is None and d.get('evolves'):
            evo = d['evolves'][0]['t']
        ready = None
        for s in samples:
            if s['t'] > 110:
                break
            w = s.get('weapons') or {}
            for wp, pp in PAIRS.items():
                if w.get(wp, 0) >= NEED_W[wp] and w.get(pp, 0) >= NEED_P[pp]:
                    if ready is None or s['t'] < ready[0]:
                        ready = (s['t'], wp, pp)
                    break
        panels = d.get('panels', [])
        opening_panels = sum(1 for x in panels if x.get('source') == 'opening_supply')
        evo_offered = [x for x in panels if x['t'] <= 110 and any((c or {}).get('evolve') for c in (x.get('choices') or []))]
        # 阶段变化（0–90s，按类别归类，去重同一类别重复播报）
        stage_events = []
        for b in d.get('banners', []):
            if not (0 <= b['t'] <= 90):
                continue
            cat = classify_stage(b.get('text', ''))
            if cat:
                stage_events.append({'t': round(b['t'], 2), 'category': cat, 'text': b.get('text', '')})
        for q in d.get('squads', []):
            if 0 <= q['t'] <= 90:
                stage_events.append({'t': round(q['t'], 2), 'category': 'enemy', 'text': q.get('name', '')})
        # 只保留每类首次出现作为“可感知阶段变化”（同类别后续继续记在 all）
        stage_events.sort(key=lambda x: x['t'])
        first_by_cat = []
        seen_cat = set()
        for e in stage_events:
            if e['category'] in seen_cat:
                continue
            seen_cat.add(e['category'])
            first_by_cat.append(e)
        stage_rows.append({'run': d['run'], 'seed': d['seed'], 'stageEvents': stage_events, 'firstByCategory': first_by_cat})
        tip_keys = [t['key'] for t in d.get('tips', [])]
        at3 = d.get('at3s') or {}
        drag = at3.get('realDrag') or {}
        map_info = d.get('map') or {}
        rows.append({
            'run': d['run'], 'seed': d['seed'], 'status': d['status'],
            'viewport': '960x540', 'biome': map_info.get('biome'), 'style': map_info.get('style'),
            'openingSupplyPanels': opening_panels,
            'firstNaturalLv3At': round(nat, 3) if nat is not None else None,
            'firstUpgradeIn25to40': bool(nat is not None and 25 <= nat <= 40),
            'longestNoKillGap0to30DirectorTime': round(longest[0], 3),
            'kills0to30': len(k30),
            'firstEvoAt': round(evo, 3) if evo is not None else None,
            'firstEvoBy110': bool(evo is not None and evo <= 110),
            'pathReadyAt110': round(ready[0], 3) if ready else None,
            'pathReadyWeapon': ready[1] if ready else None,
            'pathReadyPassive': ready[2] if ready else None,
            'evoCardOfferedBy110': len(evo_offered) > 0,
            'at3sFishInView': at3.get('fishInView'),
            'at3sShipOnScreen': bool((at3.get('screenShip') or {}).get('onScreen')),
            'at3sJoystickActive': bool(drag.get('active')) and (drag.get('mag') or 0) > 0,
            'at3sJoystickRealDrag': drag,
            'stageChanges0to90': len(stage_events),
            'stageCategories0to90': len(seen_cat),
            'stageFirstCategories': ','.join(e['category'] for e in first_by_cat),
            'tips': '|'.join(tip_keys),
            'tipDuplicates': '|'.join(sorted({k for k in tip_keys if tip_keys.count(k) > 1})),
            'panels': len(panels),
            'pageErrors': len(d.get('errors') or []),
        })
        for b in range(3):
            lo, hi = b * 10, (b + 1) * 10
            xp_ev = [e for e in d.get('xpEvents', []) if lo <= e.get('t', -1) < hi]
            k_ev = [k for k in kills if lo <= k.get('t', -1) < hi]
            lv_ev = [e for e in d.get('levels', []) if lo <= e.get('t', -1) < hi]
            pn_ev = [p for p in panels if lo <= p.get('t', -1) < hi]
            ss = [s for s in samples if lo <= (s.get('t') or 0) < hi]
            last = ss[-1] if ss else {}
            bucket_rows.append({
                'run': d['run'], 'seed': d['seed'], 'bucket': f'{lo:02d}-{hi:02d}',
                'xpPickupEventsInBucket': len(xp_ev), 'xpAmountGainedInBucket': sum(e.get('amount', 0) for e in xp_ev),
                'naturalLevelUpsInBucket': len(lv_ev), 'killsInBucket': len(k_ev),
                'choicePanelsInBucket': len(pn_ev),
                'levelAtSampleEnd': last.get('level'), 'xpAtSampleEnd': last.get('xp'), 'hpAtSampleEnd': last.get('hp'),
                'sampleT': last.get('t'),
            })

    # runs.csv
    with (outdir / 'runs.csv').open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader(); w.writerows(rows)
    with (outdir / 'buckets-10s.csv').open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(bucket_rows[0].keys()))
        w.writeheader(); w.writerows(bucket_rows)

    up_times = [r['firstNaturalLv3At'] for r in rows if r['firstNaturalLv3At'] is not None]
    evo_times = [r['firstEvoAt'] for r in rows if r['firstEvoAt'] is not None]
    summary = {
        'batch': 'P18-A2 all-10',
        'runCount': len(rows),
        'clock': 'director.time; fixed update(1/30) in logic evidence; 960x540 DPR1 fresh context',
        'firstUpgradeDefinition': 'natural XP Lv2 -> Lv3; 6s opening supply excluded',
        'firstUpgradeTimes': up_times,
        'firstUpgradeIn25to40': sum(1 for r in rows if r['firstUpgradeIn25to40']),
        'observed': sum(1 for r in rows if r['firstNaturalLv3At'] is not None),
        'firstUpgradeMin': min(up_times) if up_times else None,
        'firstUpgradeMedian': round(statistics.median(up_times), 3) if up_times else None,
        'firstUpgradeMax': max(up_times) if up_times else None,
        'longestNoKillGapMax': max(r['longestNoKillGap0to30DirectorTime'] for r in rows),
        'runsNoOver6sGap': sum(1 for r in rows if r['longestNoKillGap0to30DirectorTime'] <= 6),
        'killEventsRetainedPerRun': True,
        'firstEvoTimes': evo_times,
        'firstEvoMedian': round(statistics.median(evo_times), 3) if evo_times else None,
        'runsEvolvedBy110': sum(1 for r in rows if r['firstEvoBy110']),
        'runsPathReadyBy110': sum(1 for r in rows if r['pathReadyAt110'] is not None),
        'runsEvoCardOfferedBy110': sum(1 for r in rows if r['evoCardOfferedBy110']),
        'runs3sEvidence': sum(1 for r in rows if (r['at3sFishInView'] or 0) > 0 and r['at3sShipOnScreen'] and r['at3sJoystickActive']),
        'runs3StageChanges': sum(1 for r in rows if r['stageCategories0to90'] >= 3),
        'runsTipNoDup': sum(1 for r in rows if not r['tipDuplicates']),
        'runsZeroErrors': sum(1 for r in rows if r['pageErrors'] == 0),
        'rows': rows,
        'stages': stage_rows,
    }
    (outdir / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    lines = []
    for r in rows:
        lines.append(
            f"run {r['run']:02d} seed={r['seed']} biome={r['biome']} "
            f"firstNatural={r['firstNaturalLv3At']} in25-40={r['firstUpgradeIn25to40']} "
            f"noKillGap0-30={r['longestNoKillGap0to30DirectorTime']} kills0-30={r['kills0to30']} "
            f"firstEvo={r['firstEvoAt']} pathReady110={r['pathReadyAt110']} "
            f"at3sFish={r['at3sFishInView']} stages(cat)={r['stageCategories0to90']} errors={r['pageErrors']}"
        )
    lines.append(json.dumps({k: v for k, v in summary.items() if k not in ('rows', 'stages')}, ensure_ascii=False))
    (logdir / 'all-10-summary.log').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('\n'.join(lines))


if __name__ == '__main__':
    main()
