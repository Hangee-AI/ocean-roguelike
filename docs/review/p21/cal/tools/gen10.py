#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-CAL 10 局抽样日志：使用官方 648 harness 的 bot/steering，记录面板/选择/奇遇/改造/进化/潮涌时间线。"""
from __future__ import annotations
import functools, http.server, socket, threading, json, pathlib, sys, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.')

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class S(http.server.ThreadingHTTPServer):
    def handle_error(self, *a): pass

def start_server():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    srv = S(('127.0.0.1', port), functools.partial(Q, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{port}'

INSTALL_JS = r"""
() => {
  const g = window.__game;
  if (!g || g.__calHooked) return false;
  g.__calHooked = true;
  window.__calLog = null;
  const L = () => window.__calLog || { panels: [], picks: [], encounters: [], hullmods: [], evolutions: [], surges: [] };
  const T = () => +(g.director ? g.director.time : 0).toFixed(2);
  const origOpen = g.levelup.open.bind(g.levelup);
  const myOpen = function(choices, ...rest) {
    const r = origOpen(choices, ...rest);
    const log = L();
    log.panels.push({
      t: T(), seq: g.players[0] ? g.players[0]._growthSeq : null,
      kind: g.levelup.kind || 'level', title: g.levelup.title || '',
      picksRequired: g.levelup.picksRequired, picksLeft: g.levelup.picksLeft,
      choices: (g.levelup.choices || []).map((c) => ({ id: c && c.id, kind: c && c.kind, title: c && c.title,
        evolve: !!(c && c.evolve), hullmod: !!(c && c.hullmod), encounter: !!(c && c.encounter), modId: (c && c.modId) || null })),
    });
    return r;
  };
  g.levelup.open = myOpen;
  const origPick = g._pickChoice.bind(g);
  g._pickChoice = function(idx, ...rest) {
    const lv = g.levelup; const ch = lv && lv.choices && lv.choices[idx];
    const rec = { t: T(), id: ch && ch.id, title: ch && ch.title, kind: ch && (ch.kind || ch.id),
      evolve: !!(ch && ch.evolve), hullmod: !!(ch && ch.hullmod), modId: (ch && ch.modId) || null,
      encounter: !!(ch && ch.encounter), picksLeftBefore: lv ? lv.picksLeft : null };
    const ok = origPick.call(g, idx, ...rest);
    rec.ok = ok; rec.picksLeftAfter = g.levelup ? g.levelup.picksLeft : null;
    L().picks.push(rec);
    return ok;
  };
  const origHull = g._applyHullMod.bind(g);
  g._applyHullMod = function(p, id, ...rest) {
    const r = origHull.call(g, p, id, ...rest);
    L().hullmods.push({ t: T(), modId: id, owned: Object.keys((p && p.hullMods) || {}) });
    return r;
  };
  const origEnc = g._applyEncounter.bind(g);
  g._applyEncounter = function(p, ch, ...rest) {
    const r = origEnc.call(g, p, ch, ...rest);
    L().encounters.push({ t: T(), encId: ch.encId, optId: ch.optId, title: ch.title, tag: ch.tag, effect: ch.effect });
    return r;
  };
  const origEvo = g._evolve.bind(g);
  g._evolve = function(p, kind, variant, ...rest) {
    const r = origEvo.call(g, p, kind, variant, ...rest);
    L().evolutions.push({ t: T(), kind, variant: variant || 'base',
      names: g._evolveNames ? g._evolveNames(p) : [] });
    return r;
  };
  const origSurge = g._activateSurge.bind(g);
  g._activateSurge = function(p, ...rest) {
    const r = origSurge.call(g, p, ...rest);
    L().surges.push({ t: T(), count: p && p.surge ? p.surge.count : null });
    return r;
  };
  return true;
}
"""

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    cases = [
        ('sim1', 'gunner', 'items'), ('sim2', 'gunner', 'noitems'),
        ('sim3', 'summon', 'items'), ('sim4', 'summon', 'noitems'),
        ('sim5', 'control', 'items'), ('sim6', 'control', 'noitems'),
        ('sim7', 'newgear', 'items'), ('sim8', 'newgear', 'noitems'),
        ('sim9', 'gunner', 'items'), ('sim10', 'newgear', 'noitems'),
    ]
    results = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/opt/google/chrome/chrome', headless=True,
                               args=['--no-sandbox', '--disable-dev-shm-usage'])
        pg = b.new_page(viewport={'width': 960, 'height': 540})
        pg.set_default_timeout(180000)
        pg.goto(f'{base}/docs/review/p21/cal/tools/harness_10run.html', wait_until='load')
        pg.wait_for_function('window.__sim && window.__sim.version', timeout=30000)
        boot = pg.evaluate('window.__sim.boot()')
        assert boot.get('ok'), boot
        for i, (seed, arch, arm) in enumerate(cases):
            tag = f'{i+1:02d}_{seed}_{arch}_{arm}'
            pass
            t0 = time.time()
            r = pg.evaluate("opts => window.__sim.run(opts)", {'seed': seed, 'arch': arch, 'noItems': arm == 'noitems', 'arm': arm})
            log = r.get('log') or {'panels':[],'picks':[],'encounters':[],'hullmods':[],'evolutions':[],'surges':[]}
            rec = {'tag': tag, 'seed': seed, 'arch': arch, 'arm': arm,
                   'wallSeconds': round(time.time() - t0, 2), 'result': r, 'log': log}
            results.append(rec)
            print(f"[{i+1}/10] {tag} ok={r.get('ok')} win={r.get('win')} dur={r.get('duration')} lv={r.get('level')} "
                  f"panels={len(log['panels'])} picks={len(log['picks'])} enc={len(log['encounters'])} "
                  f"hull={len(log['hullmods'])} evo={len(log['evolutions'])} surge={len(log['surges'])}")
        b.close()
    srv.shutdown()
    (OUT / 'runs10.json').write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding='utf-8')
    lines = ['# P21-CAL 10 局抽样日志', '',
             '> 真实 `js/game.js` `Game.update(1/30)`，官方 648 harness bot/steering；每局记录面板/选择/奇遇/改造/进化/潮涌时间线。', '',
             '| # | 种子 | 流派 | 臂 | 结果 | 时长 | 等级 | 面板/选择 | 奇遇 | 船体改造 | 进化(首) | 潮涌 |',
             '|---|---|---|---|---|---:|---:|---|---:|---:|---|---:|']
    for i, rec in enumerate(results):
        r = rec['result']; lg = rec['log']
        ev = lg['evolutions']
        first_evo = f"{ev[0]['names'][-1] if ev and ev[0]['names'] else '—'} / {ev[0]['t']}s" if ev else '—'
        lines.append(f"| {i+1} | {rec['seed']} | {rec['arch']} | {rec['arm']} | {'胜' if r.get('win') else '败'} | "
                     f"{r.get('duration')}s | {r.get('level')} | {len(lg['panels'])}/{len(lg['picks'])} | "
                     f"{len(lg['encounters'])} | {[h['modId'] for h in lg['hullmods']]} | {first_evo} | {len(lg['surges'])} |")
    (OUT / 'runs10.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('wrote', OUT)

if __name__ == '__main__':
    main()
