#!/usr/bin/env python3
# P25 真实 30 分钟墙钟浸泡：真实 RAF/真实渲染，不手动 update、不快进；覆盖归墟/远征/双人海王/旧图/新武器遗物舰装/音乐。
import json, pathlib, sys, time, datetime, importlib.util, argparse, os
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'ui_snapshots')); import run as R
spec = importlib.util.spec_from_file_location('vfx', str(ROOT / 'tools' / 'p24' / 'u2_vfx_probe.py')); V = importlib.util.module_from_spec(spec); spec.loader.exec_module(V)
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8125'; OUT = ROOT / 'docs' / 'P25' / 'evidence'; SHOTS = ROOT / 'docs' / 'P25' / 'shots'; OUT.mkdir(parents=True, exist_ok=True); SHOTS.mkdir(parents=True, exist_ok=True)
DATA_PATH = OUT / 'soak_wall.json'

SOAK_JS = r"""
window.__p25SoakStart = (opts) => {
  const g = window.__game; const P = window.__P25;
  // 旧档解锁任一图后归墟可入
  try { const d = g.worldSave.data; d.regions = d.regions || {}; for (const id of ['lagoon','strait','abyss','vortex','isles']) d.regions[id] = Object.assign({}, d.regions[id] || {}, { cleared:true, state:'cleared', clears:2, boss:true }); g.worldSave.save(); g.worldSave.reload(); } catch (e) {}
  try { if (opts.equipRefits) localStorage.setItem('p25_refits_v1', JSON.stringify(opts.equipRefits)); } catch (e) {}
  const S = g.__soak = g.__soak || { frames: 0, renders: 0, picks: 0, errors: [], bossSeen: false, tideSeen: false, bossKilledSeen: false, discover: 0, p25Sfx: 0, renderMs: [], setFrameMs: [], audioCues: {} };
  S.frames = 0; S.renders = 0; S.picks = 0; S.errors = []; S.bossSeen = false; S.tideSeen = false; S.bossKilledSeen = false; S.discover = 0; S.p25Sfx = 0; S.renderMs = []; S.setFrameMs = []; S.audioCues = {};
  if (!g.__p25SoakWrapped) {
    const origU = g.update.bind(g), origR = g.render.bind(g);
    g.update = function (dt) {
      const S = window.__game.__soak;
      try {
        const st = g._p25s;
        if (st && st.discActive && st.discActive.blocking) { window.__P25.ui.dismissDiscover(g); S.discover++; }
        if (g.levelup && g.levelup.active) { const ok = window.__u2bot.pickChoice(g); if (ok) S.picks++; }
        for (const q of g.players) if (!q.wreck && q.ship && q.ship.hp > 0) window.__u2bot.steer(g, q);
        for (const b of (Array.isArray(g.boss) ? g.boss : (g.boss && g.boss.active ? [g.boss] : []))) { S.bossSeen = true; if (b.tide || b.enraged || b.phase === 2) S.tideSeen = true; if (b.killed || b.hp <= 0) S.bossKilledSeen = true; }
        if (g.boss && g.boss.active) { S.bossSeen = true; if (g.boss.tide || g.boss.enraged || g.boss.phase === 2) S.tideSeen = true; if (g.boss.killed) S.bossKilledSeen = true; }
        origU(dt); S.frames++;
      } catch (e) { S.errors.push(String((e && e.stack) || e)); }
    };
    g.render = function (...a) {
      const S = window.__game.__soak;
      const t = performance.now();
      try { const r = origR(...a); S.renderMs.push(performance.now() - t); if (S.renderMs.length > 300) S.renderMs.shift(); S.renders++; return r; }
      catch (e) { S.errors.push('render:' + String((e && e.stack) || e)); }
    };
    const sound = g.sound;
    if (sound) {
      const origPlay = sound.play.bind(sound);
      sound.play = function (name, o) {
        if (typeof name === 'string' && name.indexOf('p25_') === 0) { const S = window.__game.__soak; S.p25Sfx++; S.audioCues[name] = (S.audioCues[name] || 0) + 1; S.frames += 0; }
        return origPlay(name, o);
      };
    }
    g.__p25SoakWrapped = true;
  }
  // reset to menu then launch requested mode
  try { g.running = false; g.paused = false; try { g._toMenu(); } catch (e) {} g.scene = 'menu'; g.fade = 0; g._bossTrans = null; g.slowmo = 0; g.hitstop = 0; } catch (e) {}
  try {
    if (opts.kind === 'expedition') { window.__P25.ui._startMode(g, 'expedition', true); }
    else if (opts.kind === 'coop_kraken') { window.__P25.ui._startMode(g, 'coop_kraken', false); }
    else if (opts.kind === 'guixu') { g._p25ModeOverride = null; g._p25Exp = null; g._doLaunchRegion('guixu', false); }
    else { g._doLaunchRegion(opts.region || 'lagoon', false); }
    g.running = true;
    // 为新武器/遗物 soak 注入构筑：走主线补牌包装，不直接改 update
    if (opts.loadout) {
      setTimeout(() => { try { const p = g.players && g.players[0]; if (!p) return; for (const k of Object.keys(opts.loadout)) p.weapons[k] = opts.loadout[k]; for (const id of (opts.items || [])) if (!p.items.includes(id)) p.items.push(id); } catch (e) {} }, 2500);
    }
  } catch (e) { S.errors.push('start:' + String(e && e.stack || e)); }
  S.frameDelta = 0; g.__soakWallT0 = performance.now();
  return {kind: opts.kind, seed: opts.seed, p25: !!window.__P25};
};
window.__p25SoakState = (doGC) => {
  const g = window.__game, S = g.__soak || {};
  try { if (doGC && window.gc) window.gc(); } catch (e) {}
  const rm = (S.renderMs || []).slice(); const avg = rm.length ? rm.reduce((a, b) => a + b, 0) / rm.length : 0;
  rm.sort((a, b) => a - b); const p95 = rm.length ? rm[Math.floor(rm.length * 0.95)] : 0; const peak = rm.length ? rm[rm.length - 1] : 0;
  const p = g.players && g.players[0];
  return { scene: g.scene, finished: !!g.finished, win: !!(g.result && (g.result.win ?? (g.result.data && g.result.data.win))),
    t: g.director ? +g.director.time.toFixed(2) : 0, kills: g.director ? g.director.totalKills : 0,
    level: p ? p.level : 0, hp: p ? Math.round(p.ship.hp) : 0, players: g.players ? g.players.length : 0,
    bossActive: !!(g.boss && g.boss.active), mode: g.mode && g.mode.id, style: g.mapGen && g.mapGen.map && g.mapGen.map.styleId,
    music: g.sound && g.sound._p25Music || null, frames: S.frames || 0, renders: S.renders || 0, picks: S.picks || 0,
    discover: S.discover || 0, p25Sfx: S.p25Sfx || 0, audioCues: Object.keys(S.audioCues || {}).length,
    errors: (S.errors || []).slice(0, 3), bossSeen: !!S.bossSeen, tideSeen: !!S.tideSeen, bossKilledSeen: !!S.bossKilledSeen,
    wallRoundSec: +(g.__soakWallT0 ? (performance.now() - g.__soakWallT0) / 1000 : 0).toFixed(1),
    renderMsAvg: +avg.toFixed(1), renderMsP95: +p95.toFixed(1), renderMsPeak: +peak.toFixed(1),
    heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null, gc: typeof window.gc === 'function',
    pxPlayers: g.players ? g.players.map(q => ({ hp: Math.round(q.ship.hp), weapons: Object.keys(q.weapons || {}).filter(k => q.weapons[k] > 0) })) : [] };
};
"""

REFITS = {
  'sail': ['trailLantern', 'tideCompass', 'sailWake'],
  'ram': ['trailLantern', 'echoShell', 'ramHorn'],
  'lantern': ['moonChart', 'barnaclePlating', 'lanternMirror'],
  'ship_icebreaker': ['barnaclePlating', 'oilCask', 'icebreakerKeel'],
  'ship_fisher': ['foamAnchor', 'graveBell', 'fisherNet'],
  'ship_tidesong': ['echoShell', 'tideCompass', 'tidesongBell'],
  'ship_whalebone': ['moonChart', 'foamAnchor', 'whaleboneSpine'],
}

def save(data):
    tmp = DATA_PATH.with_suffix('.tmp'); tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2)); os.replace(tmp, DATA_PATH)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--minutes', type=float, default=30.0); ap.add_argument('--out', default=str(DATA_PATH)); args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True); SHOTS.mkdir(parents=True, exist_ok=True)
    WALL_TARGET = max(5.0, args.minutes * 60.0)
    t0 = time.time()
    data = {'generatedAt': datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S'), 'wallTargetSec': WALL_TARGET,
        'mode': '真实 RAF 连续墙钟浸泡（无快进、无手动 update；640x360 headless Chromium tier=low，无 GPU 软件光栅）',
        'rounds': [], 'errors': [], 'heapSamplesMB': [], 'heapAfterGC': None}
    save(data)
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/local/bin/chromium', headless=True, args=['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width': 640, 'height': 360}, device_scale_factor=1, has_touch=True)
        page = ctx.new_page(); page.add_init_script(R.PRNG_JS)
        errs = []
        page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        # 旧档模拟：career v5 / archive v2 / meta v1
        page.goto(f'{BASE}/preview.html?seed=p25-wall&tlm=off&tier=low', wait_until='load')
        page.wait_for_function('window.__game && window.__game._worldReady && window.__P25', timeout=120000)
        page.evaluate("""() => {
          localStorage.setItem('nuchaogufan_career_v1', JSON.stringify(JSON.stringify({v:5,runs:11,wins:6,bestKills:201,bestScore:28100,bestTime:175.2,bossKills:3,streak:2,bestStreak:3,deaths:{shark:3}})));
          localStorage.setItem('nuchaogufan_archive_v1', JSON.stringify(JSON.stringify({v:2,runs:11,wins:6,weapons:{broadside:5,lantern:3},evolutions:{'连环炮阵':2},items:{},maps:{lagoon:4},ach:{},mastery:{sail:3},tide:{lagoon:1},challenge:{}})));
          localStorage.setItem('nuchaogufan_meta_v1', JSON.stringify({relics:88}));
        }""")
        page.reload(wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady && window.__P25', timeout=120000)
        page.add_script_tag(content=V.JS); page.evaluate('window.__vfxReady'); page.add_script_tag(content=SOAK_JS)
        oldSave = page.evaluate("""() => { const raw = JSON.parse(localStorage.getItem('nuchaogufan_career_v1')); let c; try { c = JSON.parse(raw); } catch(e) { c = raw; } return { runs: c && c.runs, wins: c && c.wins, v: c && c.v, archiveV: JSON.parse(JSON.parse(localStorage.getItem('nuchaogufan_archive_v1'))).v, metaRelics: JSON.parse(localStorage.getItem('nuchaogufan_meta_v1')).relics }; }""")
        data['oldSave'] = oldSave; save(data)
        print('WALL START', time.strftime('%H:%M:%S'), 'targetSec', WALL_TARGET, 'oldSave', oldSave, flush=True)
        plan = [
            {'kind': 'guixu', 'seed': 'wall-0', 'ship': 'ship_tidesong', 'loadout': {'tidehook': 3, 'tidebrand': 3, 'tide': 2, 'compass': 2}, 'items': ['abyssLantern', 'tideCrown'], 'equipRefits': REFITS},
            {'kind': 'expedition', 'seed': 'wall-1', 'ship': 'ship_whalebone', 'loadout': {'tidehook': 2, 'tidebrand': 3, 'tide': 1, 'compass': 2}, 'equipRefits': REFITS},
            {'kind': 'coop_kraken', 'seed': 'wall-2', 'equipRefits': REFITS},
            {'kind': 'old', 'region': 'lagoon', 'seed': 'wall-3', 'equipRefits': REFITS},
            {'kind': 'old', 'region': 'abyss', 'seed': 'wall-4', 'equipRefits': REFITS},
            {'kind': 'guixu', 'seed': 'wall-5', 'ship': 'ship_whalebone', 'loadout': {'tidehook': 3, 'tidebrand': 2, 'tide': 2, 'compass': 1}, 'items': ['mirrorTide', 'whaleboneSpine'.replace('whaleboneSpine','whalesiphon')], 'equipRefits': REFITS},
        ]
        idx = 0; next_heap = 0.0; loop_err = []
        while time.time() - t0 < WALL_TARGET:
            opts = dict(plan[idx % len(plan)]); opts['seed'] = opts['seed'] + '-' + str(idx)
            meta = page.evaluate('(o)=>window.__p25SoakStart(o)', opts)
            rec = {'index': idx, 'opts': {k: v for k, v in opts.items() if k not in ('loadout','equipRefits')}, 'meta': meta, 'wallStart': time.strftime('%H:%M:%S'), 'elapsedStartSec': round(time.time() - t0, 1)}
            last = None; rstart = time.time(); maxRound = min(480.0, max(60.0, WALL_TARGET * 0.85))
            while time.time() - rstart < maxRound:
                doGC = (time.time() - t0) >= next_heap
                if doGC: next_heap = time.time() - t0 + 60.0
                try: st = page.evaluate('(gc)=>window.__p25SoakState(gc)', doGC)
                except Exception as e:
                    st = {'finished': True, 'scene': 'eval_error', 'error': str(e)}; loop_err.append(str(e))
                last = st
                if doGC and st.get('heapMB') is not None:
                    data['heapSamplesMB'].append({'wallSec': round(time.time() - t0, 1), 'heapMB': st['heapMB']}); data['heapAfterGC'] = bool(st.get('gc'))
                if st.get('finished') or st.get('scene') in ('result', 'eval_error'): break
                time.sleep(3.0)
                if time.time() - t0 >= WALL_TARGET + 90 and last and last.get('t', 0) > 20:
                    data['cutAtTarget'] = True; break
            rec['wallEnd'] = time.strftime('%H:%M:%S'); rec['elapsedEndSec'] = round(time.time() - t0, 1); rec['wallSec'] = round(time.time() - rstart, 1); rec['state'] = last
            rec['consoleErrors'] = errs[-5:]
            try:
                page.wait_for_timeout(160); R.capture(page, SHOTS / f'soak_round_{idx}.png'); rec['shot'] = f'shots/soak_round_{idx}.png'
            except Exception as e: rec['shotErr'] = str(e)
            data['rounds'].append(rec); save(data)
            print('ROUND', idx, opts['kind'], opts.get('region',''), 'wall', rec['wallSec'], 'st', {k: (last or {}).get(k) for k in ('scene','finished','win','t','kills','level','picks','discover','p25Sfx','bossSeen','tideSeen','frames','renders','renderMsAvg','renderMsP95','renderMsPeak','music')}, 'errs', len(errs), flush=True)
            idx += 1
            if data.get('cutAtTarget'): break
        data['wallSec'] = round(time.time() - t0, 1); data['endedAt'] = datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        data['consoleErrors'] = errs[:20]; data['loopErr'] = loop_err[:5]; data['roundCount'] = len(data['rounds']); data['errors'] = errs[:20] + loop_err[:5]
        data['allRoundsFinished'] = all((r.get('state') or {}).get('finished') or (r.get('state') or {}).get('scene') == 'result' for r in data['rounds'])
        data['heapFirstMB'] = data['heapSamplesMB'][0]['heapMB'] if data['heapSamplesMB'] else None
        data['heapLastMB'] = data['heapSamplesMB'][-1]['heapMB'] if data['heapSamplesMB'] else None
        save(data); ctx.close(); b.close()
    print('WALL DONE', data['wallSec'], 'rounds', data['roundCount'], 'allFinished', data['allRoundsFinished'], 'heap', data['heapFirstMB'], '->', data['heapLastMB'], 'errs', len(data['errors']), flush=True)

if __name__ == '__main__': main()
