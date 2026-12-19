#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Summarize P21-CAL attribution / tuning 648 results."""
from __future__ import annotations
import json, pathlib, statistics, sys

def med(vals):
    vals = [v for v in vals if v is not None]
    return round(statistics.median(vals), 2) if vals else None

def mean(vals):
    vals = [v for v in vals if v is not None]
    return round(sum(vals)/len(vals), 2) if vals else None

def load(path):
    return json.loads(pathlib.Path(path).read_text(encoding='utf-8'))

def summarize_raw(path):
    d = load(path)
    runs = d['results']
    arms = {}
    for arm in ('items','noitems'):
        rs = [r for r in runs if r.get('arm')==arm]
        wins = sum(1 for r in rs if r.get('win'))
        arch = {}
        for a in ('gunner','summon','control','newgear'):
            ar=[r for r in rs if r.get('arch')==a]
            if ar: arch[a]=round(100*sum(1 for r in ar if r.get('win'))/len(ar),1)
        fe=[r.get('firstEvoAt') for r in rs if r.get('firstEvoAt') is not None]
        causes={}
        for r in rs:
            if not r.get('win'):
                k=r.get('causeKey') or 'unknown'; causes[k]=causes.get(k,0)+1
        evo=[r.get('evolutions') or 0 for r in rs]
        lvl=[r.get('level') or 0 for r in rs]
        dur=[r.get('duration') or 0 for r in rs]
        panels=[r.get('panels') or 0 for r in rs]
        picks=[r.get('picks') or 0 for r in rs]
        item_runs=sum(1 for r in rs if r.get('itemCombos'))
        # weapon / passive adoption and win rate while held
        wadopt={}
        for w in ['broadside','lightning','lantern','dolphin','whirlpool','charge','frost','mine','beacon','ballista','whalesong','tentacle','trawl','depthcharge','whaleoil','cleaver','tether','ricochet']:
            held=[r for r in rs if (r.get('weapons') or {}).get(w,0)>0]
            wadopt[w]={'n':len(held),'winRate':round(100*sum(1 for r in held if r.get('win'))/len(held),1) if held else None}
        evo_names={}
        for r in rs:
            for n in (r.get('evoNames') or []):
                evo_names[n]=evo_names.get(n,0)+1
        arms[arm]={
            'n':len(rs),'wins':wins,'winRate':round(100*wins/len(rs),1) if rs else None,
            'byArch':arch,'archRangePp':round(max(arch.values())-min(arch.values()),1) if arch else None,
            'firstEvoAt':{'median':med(fe),'mean':mean(fe),'hit':len(fe),
                          'before80':sum(1 for v in fe if v<80),'before78':sum(1 for v in fe if v<=78),
                          'before60':sum(1 for v in fe if v<60)},
            'meanLevel':mean(lvl),'meanDuration':mean(dur),'meanPanels':mean(panels),'meanPicks':mean(picks),
            'meanEvolutions':mean(evo),'runsWith2Evo':sum(1 for v in evo if v>=2),
            'itemComboRuns':item_runs,
            'deaths':dict(sorted(causes.items(), key=lambda x:(-x[1],x[0]))),
            'weapons':wadopt,'evoNames':dict(sorted(evo_names.items(), key=lambda x:-x[1])),
        }
    gap=round(arms['items']['winRate']-arms['noitems']['winRate'],1)
    return {'errors':sum(1 for r in runs if not r.get('ok')), 'arms':arms, 'gap':gap, 'meta':d.get('meta',{})}

def main():
    root = pathlib.Path(sys.argv[1] if len(sys.argv)>1 else '/workspace/cal/attribution')
    files = sorted(root.glob('*.json'))
    files = [f for f in files if not f.name.startswith('summary-')]
    if len(sys.argv)>2:
        want=set(sys.argv[2].split(','))
        files=[f for f in files if f.stem in want]
    print('# 648 summary')
    print('| tag | items | noitems | gap | arch i/n | evo med i/n | <78 i/n | hit i/n | lv i/n | dur i/n | err |')
    print('|---|---:|---:|---:|---|---|---|---|---|---|---:|')
    out={}
    for f in files:
        try: s=summarize_raw(f)
        except Exception as e:
            print(f'| {f.stem} | ERROR {e} |'); continue
        out[f.stem]=s
        it=s['arms']['items']; no=s['arms']['noitems']
        print(f"| {f.stem} | {it['winRate']}% | {no['winRate']}% | {s['gap']} | {it['archRangePp']}/{no['archRangePp']} | "
              f"{it['firstEvoAt']['median']}/{no['firstEvoAt']['median']} | {it['firstEvoAt']['before78']}/{no['firstEvoAt']['before78']} | "
              f"{it['firstEvoAt']['hit']}/{no['firstEvoAt']['hit']} | {it['meanLevel']}/{no['meanLevel']} | {it['meanDuration']}/{no['meanDuration']} | {s['errors']} |")
    # details per tag
    for tag,s in out.items():
        print(f'\n## {tag}')
        for arm in ('items','noitems'):
            a=s['arms'][arm]
            print(f"- {arm}: win {a['winRate']}% arch {a['byArch']} deaths {a['deaths']}")
            print(f"  evo: mean {a['meanEvolutions']} ≥2:{a['runsWith2Evo']} names {list(a['evoNames'].items())[:12]}")
        print('  weapons:')
        for w in ('cleaver','tether','ricochet'):
            print(f"    {w}: items {s['arms']['items']['weapons'][w]} noitems {s['arms']['noitems']['weapons'][w]}")
    outp=root/'analysis.json'
    outp.write_text(json.dumps(out,ensure_ascii=False,indent=1),encoding='utf-8')
    print('\nwritten', outp)

if __name__=='__main__':
    main()
