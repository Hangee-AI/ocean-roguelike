#!/usr/bin/env python3
import json, sys, pathlib
for p in sys.argv[1:]:
    s=json.load(open(p))
    it=s['arms']['items']; no=s['arms']['noitems']
    def rng(a): return max(v['winRate'] for v in a['byArch'].values())-min(v['winRate'] for v in a['byArch'].values())
    print(pathlib.Path(p).stem)
    print(f"  items  {it['winRate']:5.1f}% (range {it['archRangePp']:4.1f}) " + ' '.join(f"{k}:{v['winRate']:.1f}" for k,v in it['byArch'].items()))
    print(f"  noitem {no['winRate']:5.1f}% (range {no['archRangePp']:4.1f}) " + ' '.join(f"{k}:{v['winRate']:.1f}" for k,v in no['byArch'].items()))
    print(f"  gap {s['dependencyGapPp']}  errors {s['errors']}  firstEvo {it['firstEvoAt']['mean']}/{no['firstEvoAt']['mean']}")
