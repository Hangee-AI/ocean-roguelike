#!/usr/bin/env python3
import argparse, csv, hashlib, json, statistics
from pathlib import Path

ap=argparse.ArgumentParser()
ap.add_argument('--evidence',required=True)
ap.add_argument('--batch',type=int,default=1)
ap.add_argument('--all',action='store_true')
args=ap.parse_args()
root=Path(args.evidence)
raw=root/'raw'
runs=[]
for p in sorted(raw.glob('run-*.json')):
    d=json.loads(p.read_text())
    if d.get('status')!='completed': continue
    if not args.all:
        lo=(args.batch-1)*5+1; hi=lo+4
        if not lo<=d.get('run',0)<=hi: continue
    panels=d.get('panels',[])
    natural=next((x for x in panels if x.get('naturalFirst')),None)
    reached=natural.get('firstNaturalReachedAt') if natural else None
    samples=[s for s in d.get('samples',[]) if s.get('ship')]
    active=sum(any(c.get('active') and c.get('mag',0)>0 for c in s.get('joystick',[])) for s in samples)
    ships=[s['ship'] for s in samples if s.get('ship')]
    displacement=((ships[-1]['x']-ships[0]['x'])**2+(ships[-1]['y']-ships[0]['y'])**2)**.5 if len(ships)>1 else 0
    voyage=sum(((b['x']-a['x'])**2+(b['y']-a['y'])**2)**.5 for a,b in zip(ships,ships[1:]))
    maxStep=max((((b['x']-a['x'])**2+(b['y']-a['y'])**2)**.5 for a,b in zip(ships,ships[1:])),default=0)
    tips=d.get('tips',[])
    control=next((x for x in tips if x.get('key')=='control'),None)
    kill_gap='not_recorded'
    if 'killEvents' in d:
        kills=sorted(e['t'] for e in d.get('killEvents',[]) if 0<=e.get('t',-1)<=30)
        gaps=[]; prev=0.0
        for t in kills:
            gaps.append((t-prev,prev,t)); prev=t
        gaps.append((30-prev,prev,30.0))
        longest=max(gaps) if gaps else (30.0,0.0,30.0)
        kill_gap=round(longest[0],3)
    row={
      'run':d['run'],'status':d['status'],'viewport':f"{d['viewport'][0]}x{d['viewport'][1]}",
      'menuVisibleMs':d.get('menuVisibleMs'),'worldReadyMs':d.get('worldReadyMs'),
      'operableMsFromNavigationStart':d.get('operableMs'),'launchToOperableMs':d.get('launchToOperableMs'),
      'controlTipT':control and round(control['t'],3),
      'longestNoKillGap0to30DirectorTime':kill_gap,
      'openingSupplyPanels':sum(x.get('source')=='opening_supply' for x in panels),
      'firstNaturalLv3At':round(reached,3) if reached is not None else None,
      'firstUpgradeIn25to40':bool(reached is not None and 25<=reached<=40),
      'firstUpgradeObserved':reached is not None,
      'samplesWithJoystick':active,'shipEndpointDisplacement':round(displacement,1),
      'shipSampledVoyage':round(voyage,1),'maxAdjacentShipStep':round(maxStep,1),
      'pageErrors':len(d.get('errors',[])),'video':d.get('video'),
      'wallTimeout':bool(d.get('wallTimeout')),
    }
    runs.append((d,row))

outdir=root/('all-10' if args.all else f'batch-{args.batch:02d}')
outdir.mkdir(parents=True,exist_ok=True)
with (outdir/'runs.csv').open('w',newline='',encoding='utf-8') as f:
    w=csv.DictWriter(f,fieldnames=list(runs[0][1]));w.writeheader();w.writerows(r for _,r in runs)

bucket_rows=[]
for d,_ in runs:
    for b in range(3):
        lo,hi=b*10,(b+1)*10
        xpEvents=[e for e in d.get('xpEvents',[]) if lo<=e.get('t',-1)<hi]
        xp=len(xpEvents)
        xpAmount=sum(e.get('amount',0) for e in xpEvents)
        kills=sum(e.get('count',1) for e in d.get('killEvents',[]) if lo<=e.get('t',-1)<hi) if 'killEvents' in d else 'not_recorded'
        levels=sum(1 for e in d.get('levels',[]) if lo<=e.get('t',-1)<hi)
        panels=sum(1 for e in d.get('panels',[]) if lo<=e.get('t',-1)<hi)
        samples=[s for s in d.get('samples',[]) if lo<=(s.get('t') or 0)<hi]
        last=samples[-1] if samples else {}
        bucket_rows.append({'run':d['run'],'bucket':f'{lo:02d}-{hi:02d}','xpPickupEventsInBucket':xp,
          'xpAmountGainedInBucket':xpAmount,'naturalLevelUpsInBucket':levels,'choicePanelsInBucket':panels,
          'killsInBucketFromEvents':kills,'killsCumulativeAtSampleEnd':last.get('kills'),
          'levelAtSampleEnd':last.get('level'),'xpAtSampleEnd':last.get('xp'),'hpAtSampleEnd':last.get('hp'),
          'sampleT':last.get('t')})
with (outdir/'buckets-10s.csv').open('w',newline='',encoding='utf-8') as f:
    w=csv.DictWriter(f,fieldnames=list(bucket_rows[0]));w.writeheader();w.writerows(bucket_rows)

summary={
 'batch':args.batch,'runCount':len(runs),'clock':'director.time; fixed update(1/30) in official logic evidence',
 'wallClockSeparate':True,'firstUpgradeDefinition':'natural XP Lv2 -> Lv3; 6s opening supply excluded',
 'firstUpgradeTimes':[r['firstNaturalLv3At'] for _,r in runs],
 'in25to40':sum(r['firstUpgradeIn25to40'] for _,r in runs),
 'observed':sum(r['firstUpgradeObserved'] for _,r in runs),
 'menuVisibleMs':[r['menuVisibleMs'] for _,r in runs],
 'launchToOperableMs':[r['launchToOperableMs'] for _,r in runs],
 'operableFromNavigationStartMs':[r['operableMsFromNavigationStart'] for _,r in runs],
 'controlTipT':[r['controlTipT'] for _,r in runs],
 'inputValidRuns':sum(r['samplesWithJoystick']>0 and r['shipSampledVoyage']>300 for _,r in runs),
 'pageErrors':sum(r['pageErrors'] for _,r in runs),
}
times=[x for x in summary['firstUpgradeTimes'] if x is not None]
if times:
    summary['firstUpgradeMin']=min(times);summary['firstUpgradeMedian']=statistics.median(times);summary['firstUpgradeMax']=max(times)
(outdir/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')

media=[]
for p in sorted((root/'videos').glob('*.webm')):
    h=hashlib.sha256(p.read_bytes()).hexdigest()
    media.append({'file':str(p.relative_to(root)),'bytes':p.stat().st_size,'sha256':h})
(root/'videos'/'SHA256SUMS.txt').write_text(''.join(f"{x['sha256']}  {Path(x['file']).name}\n" for x in media),encoding='utf-8')
print(json.dumps(summary,ensure_ascii=False,indent=2))
