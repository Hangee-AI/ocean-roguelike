#!/usr/bin/env python3
"""P25 U1 20 局真实流程/平衡矩阵：真实 preview + Game.update，自动选牌/走位，逐局记录通关、覆盖与错误。"""
import argparse, asyncio, json, sys, time
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/P25/evidence/matrix_runs.json'
HAR = (ROOT / 'tools/p24/evidence_harness.html').read_text()
HAR = HAR[HAR.index('const PREF = {'):HAR.index('let game = null;')]

SCENARIOS = [
  # id, 目标, ship, region, contracts, refits, relics, focus
  dict(id=0, tag='归墟·潮鸣号·引潮钩/刻潮弩·通关候选A', ship='ship_tidesong', region='guixu', contracts=['saltPact'], refits=['tidesongBell','trailLantern','tideCompass','barnaclePlating'], relics=['abyssLantern','mirrorTide','whalesiphon','tideCrown'], focus=['tidehook','tide','tidebrand','compass']),
  dict(id=1, tag='归墟·鲸骨号·刻潮弩/引潮钩·通关候选B', ship='ship_whalebone', region='guixu', contracts=['driftPact'], refits=['whaleboneSpine','echoShell','moonChart','oilCask'], relics=['chainHook','inkCloud','frostPearl','echoBell'], focus=['tidebrand','compass','tidehook','tide']),
  dict(id=2, tag='归墟·帆船·引潮钩/刻潮弩·通关候选C', ship='sail', region='guixu', contracts=['tideTax'], refits=['sailWake','graveBell','foamAnchor','tideCompass'], relics=['boneTrap','starCompass','abyssLantern','tideCrown'], focus=['tidehook','tide','tidebrand','compass']),
  dict(id=3, tag='归墟·破冰船·刻潮弩·通关候选D', ship='ship_icebreaker', region='guixu', contracts=['blindOath'], refits=['icebreakerKeel','barnaclePlating','trailLantern','graveBell'], relics=['mirrorTide','whalesiphon','frostPearl','echoBell'], focus=['tidebrand','compass','tidehook','tide']),
  dict(id=4, tag='归墟·撞角船·双月契', ship='ram', region='guixu', contracts=['twinMoon'], refits=['ramHorn','oilCask','echoShell','foamAnchor'], relics=['chainHook','inkCloud','starCompass'], focus=['tidehook','tide','tidebrand','compass']),
  dict(id=5, tag='礁湖·帆船·常规流程', ship='sail', region='lagoon', contracts=[], refits=['tideCompass'], relics=['abyssLantern'], focus=['tidehook','tide','compass']),
  dict(id=6, tag='礁湖·撞角船', ship='ram', region='lagoon', contracts=[], refits=['ramHorn','graveBell'], relics=['chainHook'], focus=['tidehook','tide']),
  dict(id=7, tag='海峡·灯笼船·旧流派', ship='lantern', region='strait', contracts=[], refits=['lanternMirror','trailLantern'], relics=['starCompass'], focus=['tidebrand','compass']),
  dict(id=8, tag='海峡·渔船舫·渔网', ship='ship_fisher', region='strait', contracts=[], refits=['fisherNet','foamAnchor'], relics=['frostPearl'], focus=['tidehook','tide']),
  dict(id=9, tag='深渊·帆船·潮汐税契对照', ship='sail', region='abyss', contracts=['tideTax'], refits=['sailWake','echoShell'], relics=['boneTrap','inkCloud'], focus=['tidebrand','compass']),
  dict(id=10, tag='深渊·破冰船·破冰龙骨', ship='ship_icebreaker', region='abyss', contracts=['blindOath'], refits=['icebreakerKeel','barnaclePlating'], relics=['mirrorTide','frostPearl'], focus=['tidebrand','compass']),
  dict(id=11, tag='涡流·灯笼船·灯镜', ship='lantern', region='vortex', contracts=[], refits=['lanternMirror','moonChart'], relics=['echoBell','starCompass'], focus=['tidehook','tide']),
  dict(id=12, tag='涡流·潮鸣号·双月契', ship='ship_tidesong', region='vortex', contracts=['twinMoon'], refits=['tidesongBell','tideCompass'], relics=['tideCrown','whalesiphon'], focus=['tidehook','tide']),
  dict(id=13, tag='群岛·渔船舫·旧档船', ship='ship_fisher', region='isles', contracts=[], refits=['fisherNet'], relics=['abyssLantern','boneTrap'], focus=['tidehook','tide']),
  dict(id=14, tag='群岛·撞角船·盐契', ship='ram', region='isles', contracts=['saltPact'], refits=['ramHorn','oilCask'], relics=['chainHook'], focus=['tidebrand','compass']),
  dict(id=15, tag='礁湖·鲸骨号·漂航契', ship='ship_whalebone', region='lagoon', contracts=['driftPact'], refits=['whaleboneSpine','echoShell'], relics=['whalesiphon','echoBell'], focus=['tidebrand','compass']),
  dict(id=16, tag='归墟·潮鸣号·盲眼誓约', ship='ship_tidesong', region='guixu', contracts=['blindOath'], refits=['tidesongBell','trailLantern','foamAnchor'], relics=['abyssLantern','tideCrown','mirrorTide'], focus=['tidehook','tide']),
  dict(id=17, tag='归墟·鲸骨号·潮汐税契', ship='ship_whalebone', region='guixu', contracts=['tideTax'], refits=['whaleboneSpine','moonChart','graveBell'], relics=['chainHook','frostPearl','starCompass'], focus=['tidebrand','compass']),
  dict(id=18, tag='海峡·潮鸣号·双月契', ship='ship_tidesong', region='strait', contracts=['twinMoon'], refits=['tidesongBell','echoShell'], relics=['whalesiphon','inkCloud'], focus=['tidehook','tide']),
  dict(id=19, tag='深渊·鲸骨号·盐契', ship='ship_whalebone', region='abyss', contracts=['saltPact'], refits=['whaleboneSpine','oilCask','barnaclePlating'], relics=['mirrorTide','echoBell','boneTrap'], focus=['tidebrand','compass']),
]

RUN_JS = r"""async (cfg) => {
  const g = window.__game, core = await import('/assets/art/code/p25core.js'), data = await import('/assets/art/code/p25data.js');
  const out = { id: cfg.id, tag: cfg.tag, ship: cfg.ship, region: cfg.region, contractsReq: cfg.contracts, refitsReq: cfg.refits, relicsReq: cfg.relics, contracts: [], relics: [], errors: [] };
  window.__P25.forceUnlockAll();
  try { let ws = g.menu._worldSave || g.worldSave; if (!ws) { const { WorldSave } = await import('/js/worldsave.js'); ws = g.menu._worldSave = new WorldSave(); } ws.reload(); for (const b of ['ship_icebreaker','ship_fisher']) { try { ws.addBlueprint && ws.addBlueprint(b); } catch (e) {} } if (cfg.region === 'guixu' && core.ensureGuixuRegion) core.ensureGuixuRegion(ws); ws.save(); } catch (e) { out.setupWarn = String(e); }
  g.menu.ships && (g.menu.selectedShip = Math.max(0, g.menu.ships.findIndex((s) => s.id === cfg.ship)));
  g.menu._normalizeShip && g.menu._normalizeShip();
  try { localStorage.removeItem('p25_refits_v1'); localStorage.removeItem('p25_refits_v1__prev'); } catch (e) {}
  for (const id of cfg.refits || []) window.__P25.toggleRefit(cfg.ship, id, g);
  g._p25Exp = null; g._p25Carry = null; g._p25ForceStyle = false; g.finished = false; g._p25ModeOverride = null;
  g._worldRegion = cfg.region; g._worldStyle = cfg.region; g._worldTide = 0; g._worldQuick = true; g._worldReady = false; g._bake = null; g._launching = false;
  g.seed = 'mx' + cfg.id + '-' + cfg.ship;
  try { window.__seedRandom && window.__seedRandom(0x2500 + cfg.id * 97); } catch (e) {}
  if (g.menu) { g.menu._closeModals && g.menu._closeModals(); g.menu.showCodex = false; g.menu.showPrep = false; g.menu.showModes = false; g.menu.showLegal = false; }
  g.scene = 'menu'; g.startRun();
  for (let i = 0; i < 900 && g._pendingStart; i++) g._pumpBake(50);
  if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0; g._bossTrans = null; g._menuTrans = null;
  if (g.sound) { try { g.sound.update = () => {}; g.sound.play = () => {}; } catch (e) {} }
  if (g.hud) g.hud.intro = null; g._openingCard = false;
  let dn = 0; while (g._p25s && g._p25s.discActive && dn++ < 8) window.__P25.ui.dismissDiscover(g);
  const p0 = g.players && g.players[0];
  if (!g.players || !g.players.length || !g.mapGen || !g.mapGen.map) { out.err = 'start_failed'; out.scene = g.scene; return out; }
  out.started = { style: g.mapGen.map.styleId, ship: p0.ship.shipId, maxHp: Math.round(p0.ship.maxHp), refits: p0.p25Refits || [], weapons: Object.fromEntries(Object.entries(p0.weapons || {}).filter(([,v]) => v > 0)) };
  for (const id of cfg.contracts || []) { try { const ok1 = g.contracts.openOffer(id); const ok2 = ok1 && g.contracts.resolve(id, true, 'matrix'); out.contracts.push({ id, opened: !!ok1, accepted: !!ok2, inSet: g.contracts.accepted.has(id) }); } catch (e) { out.errors.push('contract:' + id + ':' + String(e)); } }
  for (const id of cfg.relics || []) { try { if (p0.items && p0.items.length < 6 && !p0.items.includes(id)) p0.items.push(id); const ok = core.p25UseItem(g, p0, id, null); out.relics.push({ id, ok: !!ok }); } catch (e) { out.errors.push('relic:' + id + ':' + String(e)); } }
  g.__engage = 2;
  const focus = cfg.focus || [];
  const seenE = new Set(), seenA = new Set(); let bossSeen = false, bossP2 = false, bossKilledSeen = false, picks = 0, discovered = 0, steps = 0, err = null;
  const evoCount = () => (g.players || []).reduce((s, q) => s + Object.entries((q && q.weapons) || {}).filter(([k, v]) => v > 0 && q[k] && q[k].evolved).length, 0);
  const evo0 = evoCount();
  try {
    for (; steps < (cfg.maxSteps || 7200); steps++) {
      if (g.finished) break;
      if (g.result && g.result.active) break;
      if (g._p25s && g._p25s.discActive) { discovered++; window.__P25.ui.dismissDiscover(g); continue; }
      if (g.levelup && g.levelup.active) { if (!window.__p25Pick(g, focus, true)) break; picks++; continue; }
      if (g.contracts && g.contracts.activeOffer) { g.contracts.resolve(g.contracts.activeOffer.id, false, 'matrix-auto'); continue; }
      for (const q of g.players || []) if (q && !q.wreck && q.ship && q.ship.hp > 0) window.__u2bot.steer(g, q);
      g.update(1 / 30);
      const b = g.boss;
      if (b && b.active) { if (!bossSeen) bossSeen = true; if (b.enraged || b.tide || b.phase === 2) bossP2 = true; if (b.state === 'dead' || b.killed) bossKilledSeen = true; }
      if (g.bossKilled) bossKilledSeen = true;
      for (const f of (g.fishSchool && g.fishSchool.fishes) || []) { if (f.dead) continue; if (f.p25Enemy) seenE.add(f.p25Enemy); if (f.affix && data.P25_AFFIXES.includes(f.affix)) seenA.add(f.affix); }
    }
    for (let i = 0; i < 90 && g.finished && !(g.result && g.result.active); i++) { if (g.levelup && g.levelup.active) { window.__p25Pick(g, focus, true); continue; } g.update(1 / 30); }
  } catch (e) { err = String((e && e.stack) || e); }
  const p = g.players && g.players[0];
  const rstats = (g.result && (g.result.stats || g.result.lines)) || null;
  out.end = {
    steps, finished: !!g.finished, scene: g.scene, result: !!(g.result && g.result.active), resultKeys: g.result ? Object.keys(g.result) : [],
    t: +(g.director ? g.director.time : 0).toFixed(2), kills: g.director ? g.director.totalKills : 0, level: g.director ? g.director.level : ((p && p.level) || 0),
    hp: p ? Math.round(p.ship.hp) : 0, maxHp: p ? Math.round(p.ship.maxHp) : 0, picks, discovered,
    win: !!(g.result && (g.result.win === true || (rstats && rstats.win === true))),
    bossSeen, bossP2, bossKilled: !!(g.bossKilled || bossKilledSeen), bossType: g.boss && g.boss.type, bossHp: g.boss ? Math.round(g.boss.hp) : null,
    evolutions: Math.max(0, evoCount() - evo0), evolvedList: Object.keys(p.weapons || {}).filter((k) => p.weapons[k] > 0 && p[k] && p[k].evolved),
    weapons: Object.fromEntries(Object.entries(p.weapons || {}).filter(([,v]) => v > 0)), items: (p.items || []).slice(), seenEnemies: [...seenE], seenAffixes: [...seenA],
  };
  out.shipFinal = p && p.ship && p.ship.shipId; out.refits = (p && p.p25Refits) || []; out.contractsAccepted = g.contracts ? [...g.contracts.accepted] : [];
  out.err = err; if (err) out.errors.push(err);
  return out;
}"""

PICK_JS = r"""() => {
  window.__p25Pick = (g, focus = [], preferEvo = true) => {
    const lv = g.levelup; if (!lv || !lv.active) return false;
    const cs = lv.choices || [];
    const legal = (i) => { const c = cs[i]; if (!c || c.picked || (lv.pickedSet && lv.pickedSet.has(i))) return false; if (g._choiceLegal && !g._choiceLegal(g.players[0], c)) return false; return true; };
    if (lv.canSelect && lv.canSelect.length === 0 && lv.picksLeft > 0) { try { lv._hardClose(); return true; } catch (e) {} }
    if (preferEvo) for (let i = 0; i < cs.length; i++) if (legal(i) && cs[i].evolve && (!lv.canSelect || lv.canSelect(i)) && g._pickChoice(i)) return true;
    for (const id of focus) for (let i = 0; i < cs.length; i++) { const c = cs[i]; if (legal(i) && (c.kind === id || c.id === id) && (!lv.canSelect || lv.canSelect(i)) && g._pickChoice(i)) return true; }
    for (let i = 0; i < cs.length; i++) if (legal(i) && cs[i].p25 && (!lv.canSelect || lv.canSelect(i)) && g._pickChoice(i)) return true;
    return !!window.__u2bot.pickChoice(g, 'gunner');
  };
  return true;
}"""

async def inject(pg):
    await pg.evaluate("""async (har) => {
      const { CONFIG } = await import('/js/config.js');
      const { WEAPON_ORDER, EVOLUTIONS } = await import('/js/codexdata.js');
      const fn = new Function('CONFIG', 'WEAPON_ORDER', 'EVOLUTIONS', har + '; return { pickChoice, steer };');
      window.__u2bot = fn(CONFIG, WEAPON_ORDER, EVOLUTIONS);
      return true;
    }""", HAR)
    await pg.evaluate(PICK_JS)

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--only', default=''); ap.add_argument('--out', default=str(OUT)); ap.add_argument('--max-steps', type=int, default=7200)
    args = ap.parse_args(); only = set(int(x) for x in args.only.split(',') if x.strip()) if args.only else None
    scen = [s for s in SCENARIOS if not only or s['id'] in only]
    res = {'ok': False, 'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'harness': 'tools/p25/matrix_runs.py', 'scenarios': len(scen), 'runs': [], 'errors': []}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-gpu'])
        for cfg in scen:
            cfg = dict(cfg); cfg['maxSteps'] = args.max_steps
            ctx = await b.new_context(viewport={'width':960,'height':540})
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('pageerror:' + str(e)))
            pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
            t0 = time.time()
            try:
                await pg.goto('http://127.0.0.1:8125/preview.html?tlm=off&tier=low', wait_until='load', timeout=60000)
                await pg.wait_for_function('() => window.__game && window.__game._worldReady && window.__P25 && window.__P25.ready', timeout=60000)
                await inject(pg)
                r = await pg.evaluate(RUN_JS, cfg)
            except Exception as e:
                r = {'id': cfg['id'], 'tag': cfg['tag'], 'err': str(e), 'errors': [str(e)]}
            r['wallSec'] = round(time.time() - t0, 2); r['pageErrors'] = errs[:]
            res['runs'].append(r)
            res['errors'] += [e for e in errs if e not in res['errors']]
            e = r.get('end') or {}
            print(f"[{cfg['id']:02d}] {cfg['tag']} | {r.get('wallSec')}s t={e.get('t')} win={e.get('win')} done={e.get('finished')} hp={e.get('hp')}/{e.get('maxHp')} kills={e.get('kills')} boss={e.get('bossType')} seen={e.get('bossSeen')} p2={e.get('bossP2')} killed={e.get('bossKilled')} evo={e.get('evolutions')} err={r.get('err') or len(errs)}", flush=True)
            await ctx.close()
        await b.close()
    # 汇总
    runs = res['runs']; ends = [r.get('end') or {} for r in runs]
    res['summary'] = {
        'runs': len(runs), 'wins': sum(1 for e in ends if e.get('win')), 'bossSeen': sum(1 for e in ends if e.get('bossSeen')), 'bossKilled': sum(1 for e in ends if e.get('bossKilled')), 'bossP2': sum(1 for e in ends if e.get('bossP2')),
        'ships': sorted(set(r.get('shipFinal') or r.get('ship') for r in runs if r.get('shipFinal') or r.get('ship'))),
        'regions': sorted(set(r.get('region') for r in runs if r.get('started'))),
        'contracts': sorted(set(c for r in runs for c in r.get('contractsAccepted', []))),
        'refits': sorted(set(x for r in runs for x in r.get('refits', []))),
        'relics': sorted(set(x for r in runs for x in r.get('relicsReq', []))),
        'evolutions': sorted(set(x for e in ends for x in e.get('evolvedList', []))),
        'enemiesSeen': sorted(set(x for e in ends for x in e.get('seenEnemies', []))),
        'affixesSeen': sorted(set(x for e in ends for x in e.get('seenAffixes', []))),
        'errors': len(res['errors']),
    }
    res['ok'] = len(runs) == len(scen) and res['summary']['errors'] == 0 and all(r.get('err') is None for r in runs)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True); Path(args.out).write_text(json.dumps(res, ensure_ascii=False, indent=2))
    print('SUMMARY', json.dumps(res['summary'], ensure_ascii=False))
    sys.exit(0 if res['ok'] else 1)
if __name__ == '__main__':
    asyncio.run(main())
