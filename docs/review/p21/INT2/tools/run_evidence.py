#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-INT2 真实对局日志：3 局完整 solo（含单选/奇遇/船体改造/进化/潮涌）+ 1 局海王试炼。

真实 js/game.js Game.update(1/30) 驱动，30Hz 无渲染加速；每局记录面板/选择/奇遇/改造/进化/潮涌时间线。
"""
from __future__ import annotations
import argparse, functools, http.server, json, os, pathlib, shutil, socket, threading, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = ROOT / 'docs' / 'review' / 'p21' / 'INT2' / 'runs'

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class S(http.server.ThreadingHTTPServer):
    def handle_error(self, *a): pass

def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    srv = S(('127.0.0.1', port), functools.partial(Q, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{port}'

def launch(pw):
    for kw in ({'channel':'chrome'}, {'channel':'msedge'}, {}):
        try: return pw.chromium.launch(headless=True, args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader'], **kw)
        except Exception: pass
    raise RuntimeError('no browser')

RUN_JS = r"""
async (opts) => {
  const { CONFIG } = await import('/js/config.js');
  const { EVOLUTIONS } = await import('/js/codexdata.js');
  const g = window.__game; g.running = false;
  try { localStorage.clear(); } catch (e) {}
  g.seed = opts.seed || 'sim1';
  g.restart(); g._worldReady = true; g._bake = null;
  const mi = (g.menu.modes || []).findIndex((m) => m.id === (opts.mode || 'solo'));
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = (g.menu.ships || []).findIndex((s) => s.id === (opts.ship || 'sail'));
  g.menu.selectedShip = si >= 0 ? si : 0;
  if (opts.mode === 'boss_rush') CONFIG.items.maxCarry = 0;
  g.startRun();
  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
  const p = g.players[0];
  g.sound.update = () => {}; g.sound.play = () => {}; g.sound.setTheme = () => {};
  g.hud.update = () => {}; g.fx.update = () => {}; g.seaLife.update = () => {};
  if (g.telemetry) { g.telemetry.event = () => {}; g.telemetry.flush = () => {}; }
  const log = { seed: opts.seed, mode: opts.mode || 'solo', arch: opts.arch || 'gunner', ship: opts.ship || 'sail',
    panels: [], picks: [], encounters: [], hullmods: [], evolutions: [], surges: [], errors: [] };
  const T = () => +(g.director ? g.director.time : 0).toFixed(2);
  // 包装日志钩子
  const origOpen = g.levelup.open.bind(g.levelup);
  g.levelup.open = (choices, ...rest) => {
    const r = origOpen(choices, ...rest);
    log.panels.push({
      t: T(), seq: p._growthSeq, kind: g.levelup.kind || 'level', title: g.levelup.title || '',
      hint: g.levelup.hint || '', picksRequired: g.levelup.picksRequired, picksLeft: g.levelup.picksLeft,
      choices: (g.levelup.choices || []).map((c) => ({ id: c.id, kind: c.kind, title: c.title,
        evolve: !!c.evolve, hullmod: !!c.hullmod, encounter: !!c.encounter, modId: c.modId || null })),
    });
    return r;
  };
  const origPick = g._pickChoice.bind(g);
  g._pickChoice = (idx, ...rest) => {
    const lv = g.levelup; const ch = lv && lv.choices && lv.choices[idx];
    const rec = { t: T(), panelIndex: log.panels.length - 1, idx,
      id: ch && ch.id, title: ch && ch.title, kind: ch && ch.kind,
      evolve: !!(ch && ch.evolve), hullmod: !!(ch && ch.hullmod), modId: ch && ch.modId,
      encounter: !!(ch && ch.encounter), picksRequiredBefore: lv ? lv.picksRequired : null,
      picksLeftBefore: lv ? lv.picksLeft : null };
    const ok = origPick(idx, ...rest);
    rec.ok = ok; rec.picksLeftAfter = g.levelup ? g.levelup.picksLeft : null;
    rec.activeAfter = !!(g.levelup && g.levelup.active);
    log.picks.push(rec);
    return ok;
  };
  const origHull = g._applyHullMod.bind(g);
  g._applyHullMod = (p0, id, ...rest) => {
    const r = origHull(p0, id, ...rest);
    log.hullmods.push({ t: T(), modId: id, owned: Object.keys(p0.hullMods || {}) });
    return r;
  };
  const origEnc = g._applyEncounter.bind(g);
  g._applyEncounter = (p0, ch, ...rest) => {
    const r = origEnc(p0, ch, ...rest);
    log.encounters.push({ t: T(), encId: ch.encId, optId: ch.optId, title: ch.title, tag: ch.tag, effect: ch.effect });
    return r;
  };
  const origEvolve = g._evolve.bind(g);
  g._evolve = (p0, kind, variant, ...rest) => {
    const before = g._evolvedCount ? g._evolvedCount(p0) : 0;
    const r = origEvolve(p0, kind, variant, ...rest);
    log.evolutions.push({ t: T(), kind, variant: variant || 'base', before,
      after: g._evolvedCount ? g._evolvedCount(p0) : null,
      names: g._evolveNames ? g._evolveNames(p0) : [] });
    return r;
  };
  const origSurge = g._activateSurge.bind(g);
  g._activateSurge = (p0, ...rest) => {
    const r = origSurge(p0, ...rest);
    log.surges.push({ t: T(), count: p0.surge && p0.surge.count, total: p0.surge && p0.surge.total });
    return r;
  };

  const PREF = {
    newgear: ['cleaver', 'tether', 'ricochet', 'broadside', 'ram', 'tide', 'ember', 'sail', 'compass', 'keel', 'loader', 'barnacle'],
    gunner: ['broadside', 'lightning', 'compass', 'loader', 'ram', 'keel', 'sail', 'ballista', 'barnacle', 'ember'],
    summon: ['dolphin', 'tentacle', 'school', 'whalesong', 'broadside', 'sail', 'barnacle'],
    control: ['whirlpool', 'frost', 'tide', 'beacon', 'broadside', 'sail', 'undertow', 'barnacle'],
  };
  const PASSIVES = new Set(['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'ember', 'undertow', 'barnacle']);
  const pairs = {}; for (const ev of EVOLUTIONS || []) pairs[ev.weapon] = ev.passive;
  const maxOf = (id) => (CONFIG.weapons[id] && CONFIG.weapons[id].maxLevel) || 3;
  const pref = PREF[opts.arch || 'gunner'] || PREF.gunner;
  const bot = { lastId: null, streak: 0 };
  function scoreOf(c) {
    if (!c) return -1e9;
    if (c.encounter) return 8e6;
    if (c.evolve) return 1e7;
    if (c.hullmod) return 9e6;
    const P = p.weapons || {};
    const lowHp = !p.wreck && p.ship.hp < p.ship.maxHp * 0.42;
    const id = c.kind || c.id;
    if (id === 'repair') return lowHp ? 8e5 : 20;
    const cur = P[id] || 0;
    if (cur >= maxOf(id)) return -1e6;
    let s = 60; const k = pref.indexOf(id); if (k >= 0) s = 1000 - k * 10;
    if (PASSIVES.has(id)) { let need = false; for (const [wep, pas] of Object.entries(pairs)) if (pas === id && (P[wep] || 0) >= 2 && cur < 1) need = true; s += need ? 900 : 40; }
    else if (pairs[id]) { const pc = P[pairs[id]] || 0; if (pc >= 1 && cur === 1) s += 700; else if (pc >= 1 && cur >= 2) s += 500; }
    if (id === bot.lastId && bot.streak >= 2) s -= 400;
    return s;
  }
  function pickChoice() {
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    if (!chs.length) { g.levelup._hardClose(); return true; }
    const scores = chs.map((c, i) => {
      if (!c || c.picked || (g.levelup.pickedSet && g.levelup.pickedSet.has(i))) return -1e7;
      if (g._choiceLegal && !g._choiceLegal(p, c)) return -1e7;
      return scoreOf(c);
    });
    let best = -1, bs = -1e18;
    for (let i = 0; i < scores.length; i++) if (scores[i] > bs) { bs = scores[i]; best = i; }
    if (best < 0) { g.levelup._hardClose(); return true; }
    const ch = chs[best]; const id = ch.kind || ch.id;
    if (id === bot.lastId) bot.streak += 1; else { bot.lastId = id; bot.streak = 1; }
    g._pickChoice(best);
    return true;
  }
  function steer() {
    const s = p.ship;
    const lastDx = p.__ldx || 0, lastDy = p.__ldy === undefined ? 1 : p.__ldy;
    const fish = g.fishSchool ? g.fishSchool.fishes : [];
    const threats = [];
    for (const f of fish) {
      if (f.dead) continue;
      const dx = f.x - s.x, dy = f.y - s.y; const d = Math.hypot(dx, dy);
      const r = f.kind === 'puffer' || f.kind === 'angler' ? 270 : 135;
      if (d < r) threats.push({ dx, dy, d, r, kind: f.kind });
    }
    for (const r of (g.mapGen && g.mapGen.map && g.mapGen.map.rocks) || []) {
      if (!r.tentacle) continue;
      const dx = r.x - s.x, dy = r.y - s.y, d = Math.hypot(dx, dy);
      if (d < 170) threats.push({ dx, dy, d, r: 170, kind: 'tentacle' });
    }
    let orb = null, od = 1e18;
    for (const o of g.xpOrbs) { const dx = o.x - s.x, dy = o.y - s.y, d2 = dx * dx + dy * dy; if (d2 < od) { od = d2; orb = o; } }
    const boss = g.boss && g.boss.active ? g.boss : null;
    let bestAng = 0, bestScore = -1e18;
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a); let sc = 0;
      for (const t of threats) {
        const ux = t.dx / (t.d || 1), uy = t.dy / (t.d || 1);
        const toward = cx * ux + cy * uy;
        const w = t.d < 80 ? 4.2 : t.kind === 'puffer' ? 3.2 : t.kind === 'angler' ? 3.0 : t.kind === 'tentacle' ? 3.0 : 2.0;
        sc -= toward * w * (1 - t.d / (t.r || 240));
      }
      if (orb) { const dx = orb.x - s.x, dy = orb.y - s.y, d = Math.hypot(dx, dy) || 1; sc += (cx * dx / d + cy * dy / d) * 1.9; }
      if (boss) {
        const dx = boss.x - s.x, dy = boss.y - s.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        const towardBoss = cx * ux + cy * uy;
        if (boss.state === 'recover') { const near = 60; if (d > near) sc += towardBoss * 4.2; }
        else if (boss.state === 'telegraph' || boss.state === 'sweep' || boss.state === 'rise') { const ring = 350; if (d > ring + 40) sc += towardBoss * 3.2; else if (d < ring - 40) sc -= towardBoss * 3.2; }
        else if (d < 480) sc -= towardBoss * 3.0;
      }
      if (s.x < 260) sc += cx * 1.5; if (s.x > CONFIG.world.width - 260) sc -= cx * 1.5;
      if (s.y < 260) sc += cy * 1.5; if (s.y > CONFIG.world.height - 260) sc -= cy * 1.5;
      sc += 0.28 * (cx * lastDx + cy * lastDy);
      if (sc > bestScore) { bestScore = sc; bestAng = a; }
    }
    p.__ldx = Math.cos(bestAng); p.__ldy = Math.sin(bestAng);
    g.input.channels[p.id] = { active: true, dx: p.__ldx, dy: p.__ldy, mag: 1 };
    if (p.skill && p.skill.cd <= 0) {
      let near = 0; for (const t of threats) if (t.d < 140) near++;
      const bossClose = boss && boss.state === 'recover' && Math.hypot(boss.x - s.x, boss.y - s.y) < 280;
      if (near >= 2 || bossClose || s.hp < s.maxHp * 0.6) g._castSkill(p);
    }
  }
  const DT = 1 / 30; const MAX = 900 * 30; let steps = 0; let err = null;
  try {
    for (; steps < MAX; steps++) {
      if (g.finished) break;
      if (g.levelup && g.levelup.active) { pickChoice(); continue; }
      steer();
      g.update(DT);
    }
  } catch (e) { err = String((e && e.stack) || e); log.errors.push(err); }
  const pend = g._pending || {};
  const summary = {
    seed: opts.seed, mode: opts.mode || 'solo', arch: opts.arch || 'gunner', ship: opts.ship || 'sail',
    finished: !!g.finished, scene: g.scene, duration: T(), steps,
    win: !!(pend.win), score: pend.score != null ? pend.score : null,
    kills: g.director ? g.director.totalKills : null,
    level: p.level, evolutions: g._evolvedCount ? g._evolvedCount(p) : log.evolutions.length,
    evoNames: g._evolveNames ? g._evolveNames(p) : [],
    firstEvoAt: g._firstEvoAt == null ? null : +g._firstEvoAt.toFixed(2),
    panels: log.panels.length, picks: log.picks.length,
    picksRequiredValues: [...new Set(log.panels.map((x) => x.picksRequired))],
    onePickViolations: log.picks.filter((x) => x.picksRequiredBefore !== 1 || x.picksLeftBefore !== 1).length,
    encounters: log.encounters.length, hullmods: log.hullmods.length,
    surges: log.surges.length, surgeCount: p.surge ? p.surge.count : 0,
    hullModsOwned: Object.keys(p.hullMods || {}),
    encounterLog: p._encounterLog || [],
    bossRush: g._b1 ? {
      cleared: g._b1.cleared, total: (g._b1.bosses || []).length,
      grade: g._b1.grade || null,
      bosses: (g._b1.bosses || []).map((r) => r ? ({ type: r.type, name: r.name, cleared: r.cleared,
        phaseMax: r.phaseMax, phase2At: r.phase2At, startT: +r.startT.toFixed(1),
        endT: r.endT != null ? +r.endT.toFixed(1) : null }) : null),
    } : null,
  };
  return { summary, log, err };
}
"""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    results = {}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            try:
                solo_jobs = [
                    ('solo_sim1_gunner', {'seed':'sim1','mode':'solo','arch':'gunner','ship':'sail'}),
                    ('solo_sim3_newgear', {'seed':'sim3','mode':'solo','arch':'newgear','ship':'sail'}),
                    ('solo_sim2_control', {'seed':'sim2','mode':'solo','arch':'control','ship':'sail'}),
                ]
                boss_job = ('bossrush_sim1_gunner', {'seed':'sim1','mode':'boss_rush','arch':'gunner','ship':'sail'})
                jobs = solo_jobs + [boss_job]
                if args.only:
                    keep = set(args.only.split(','))
                    jobs = [j for j in jobs if j[0] in keep]
                for name, opts in jobs:
                    ctx = browser.new_context(viewport={'width': 960, 'height': 540})
                    page = ctx.new_page(); errs=[]
                    page.on('pageerror', lambda e: errs.append(str(e)))
                    page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
                    page.wait_for_function('window.__game && window.__game._worldReady', timeout=90000)
                    page.wait_for_timeout(300)
                    t0=time.time()
                    res = page.evaluate(RUN_JS, opts)
                    res['wallSeconds'] = round(time.time()-t0, 2)
                    res['pageErrors'] = errs[:5]
                    (OUT / f'{name}.json').write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding='utf-8')
                    s=res['summary']
                    print(f"[{name}] wall={res['wallSeconds']}s finished={s['finished']} win={s['win']} dur={s['duration']} panels={s['panels']} picks={s['picks']} enc={s['encounters']} hull={s['hullmods']} evo={s['evolutions']} firstEvo={s['firstEvoAt']} surge={s['surges']} errs={len(errs)}")
                    results[name]=s
                    ctx.close()
            finally:
                browser.close()
    finally:
        srv.shutdown()
    print(json.dumps(results, ensure_ascii=False, indent=2)[:3000])

if __name__ == '__main__':
    main()
