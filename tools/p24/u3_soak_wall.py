#!/usr/bin/env python3
# P24-31 真实 30 分钟 wall-clock 连续运行（真实 RAF/真实渲染，非快进）
import json, pathlib, sys, time, datetime, importlib.util
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'ui_snapshots')); import run as R
spec = importlib.util.spec_from_file_location('vfx', str(ROOT / 'tools' / 'p24' / 'u2_vfx_probe.py')); V = importlib.util.module_from_spec(spec); spec.loader.exec_module(V)
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8125'; OUT = ROOT / 'docs' / 'P24' / 'u3'; SHOTS = OUT / 'shots'; SHOTS.mkdir(parents=True, exist_ok=True)
DATA_PATH = OUT / 'soak_wall.json'
WALL_TARGET = 1800.0

SOAK_JS = r"""
window.__soakStart = (opts) => {
  const g = window.__game;
  const meta = window.__vfxLaunch(opts);
  g.__soak = g.__soak || { frames: 0, renders: 0, picks: 0, errors: [], bossSeen: false, tideSeen: false, bossKilledSeen: false, maxPlayers: 0, renderMs: [] };
  const S = g.__soak;
  S.frames = 0; S.renders = 0; S.picks = 0; S.errors = []; S.bossSeen = false; S.tideSeen = false; S.bossKilledSeen = false; S.maxPlayers = g.players.length; S.renderMs = [];
  if (opts.newContent) {
    for (const q of g.players) { q.items = ['moonmirror']; if (q.id === 1) q.items = ['bloodpact']; }
  }
  if (!g.__soakWrapped) {
    const origU = g.update.bind(g), origR = g.render.bind(g);
    g.update = function (dt) {
      const S = window.__game.__soak;
      try {
        if (g.levelup && g.levelup.active) { const ok = window.__u2bot.pickChoice(g); if (ok) S.picks++; }
        for (const q of g.players) if (!q.wreck && q.ship && q.ship.hp > 0) window.__u2bot.steer(g, q);
        if (g.boss && g.boss.active) { S.bossSeen = true; if (g.boss.tide || g.boss.phase === 2) S.tideSeen = true; if (g.boss.killed) S.bossKilledSeen = true; }
        S.maxPlayers = Math.max(S.maxPlayers, g.players.length);
        origU(dt); S.frames++;
      } catch (e) { S.errors.push(String((e && e.stack) || e)); }
    };
    g.render = function (...a) {
      const S = window.__game.__soak;
      const t = performance.now();
      try { const r = origR(...a); S.renderMs.push(performance.now() - t); if (S.renderMs.length > 300) S.renderMs.shift(); S.renders++; return r; }
      catch (e) { S.errors.push('render:' + String((e && e.stack) || e)); }
    };
    g.__soakWrapped = true;
  }
  g.running = false; g.start();
  g.__soakWallT0 = performance.now();
  return meta;
};
window.__soakState = (doGC) => {
  const g = window.__game, S = g.__soak || {};
  try { if (doGC && window.gc) window.gc(); } catch (e) {}
  const rm = (S.renderMs || []).slice();
  const avg = rm.length ? rm.reduce((a, b) => a + b, 0) / rm.length : 0;
  const p = g.players && g.players[0];
  return { scene: g.scene, finished: !!g.finished, win: !!(g.result && (g.result.win ?? (g.result.data && g.result.data.win))),
    t: g.director ? +g.director.time.toFixed(2) : 0, kills: g.director ? g.director.totalKills : 0,
    level: p ? p.level : 0, hp: p ? Math.round(p.ship.hp) : 0, players: g.players ? g.players.length : 0,
    bossActive: !!(g.boss && g.boss.active), mode: g.mode && g.mode.id, style: g.mapGen && g.mapGen.map && g.mapGen.map.styleId,
    frames: S.frames || 0, renders: S.renders || 0, picks: S.picks || 0, errors: (S.errors || []).slice(0, 3),
    bossSeen: !!S.bossSeen, tideSeen: !!S.tideSeen, bossKilledSeen: !!S.bossKilledSeen,
    wallRoundSec: +(g.__soakWallT0 ? (performance.now() - g.__soakWallT0) / 1000 : 0).toFixed(1),
    renderMsAvg: +avg.toFixed(1), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null,
    gc: typeof window.gc === 'function', pxPlayers: g.players ? g.players.map(q => ({ hp: Math.round(q.ship.hp), weapons: Object.keys(q.weapons || {}).filter(k => q.weapons[k] > 0) })) : [] };
};
"""

def save(data):
    DATA_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2))

def main():
    t0 = time.time(); data = {'generatedAt': datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S'), 'wallTargetSec': WALL_TARGET,
        'mode': '真实 RAF 连续墙钟浸泡（无快进、无手动 update；640x360 headless Chromium ?tier=low，无 GPU 软件光栅；为保证软件光栅下仍能跑完整局，采用小视口）',
        'rounds': [], 'errors': [], 'heapSamplesMB': [], 'heapAfterGC': None}
    save(data)
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/local/bin/chromium', headless=True, args=['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width': 640, 'height': 360}, device_scale_factor=1, has_touch=True)
        page = ctx.new_page(); page.add_init_script(R.PRNG_JS)
        errs = []
        page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        # 旧档：career v5 / archive v1 / meta v1（不存在的 v6 字段），启动后读取并迁移
        page.goto(f'{BASE}/preview.html?seed=u3-wall&tlm=off&tier=low', wait_until='load')
        page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        page.evaluate("""() => {
          localStorage.setItem('nuchaogufan_career_v1', JSON.stringify(JSON.stringify({v:5,runs:11,wins:6,bestKills:201,bestScore:28100,bestTime:175.2,bossKills:3,streak:2,bestStreak:3,deaths:{shark:3}})));
          localStorage.setItem('nuchaogufan_archive_v1', JSON.stringify(JSON.stringify({v:2,runs:11,wins:6,weapons:{broadside:5,lantern:3},evolutions:{'连环炮阵':2},items:{},maps:{lagoon:4},ach:{},mastery:{sail:3},tide:{lagoon:1},challenge:{}})));
          localStorage.setItem('nuchaogufan_meta_v1', JSON.stringify({relics:88}));
        }""")
        page.reload(wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        page.add_script_tag(content=V.JS); page.evaluate('window.__vfxReady'); page.add_script_tag(content=SOAK_JS)
        oldSave = page.evaluate("""() => { const raw = JSON.parse(localStorage.getItem('nuchaogufan_career_v1')); let c; try { c = JSON.parse(raw); } catch(e) { c = raw; } return { runs: c && c.runs, wins: c && c.wins, v: c && c.v, archiveV: JSON.parse(JSON.parse(localStorage.getItem('nuchaogufan_archive_v1'))).v, metaRelics: JSON.parse(localStorage.getItem('nuchaogufan_meta_v1')).relics, menuErr: (window.__errLog || []) }; }""")
        data['oldSave'] = oldSave; save(data)
        print('WALL START', time.strftime('%H:%M:%S'), 'oldSave', oldSave, flush=True)
        plan = [
            {'modeId': 'solo', 'region': 'lagoon', 'seed': 'wall-0', 'newContent': True, 'loadout': {'broadside': 2, 'frostlance': 2, 'tidestele': 2}},
            {'modeId': 'coop', 'region': 'strait', 'seed': 'wall-1'},
            {'modeId': 'solo', 'region': 'abyss', 'seed': 'wall-2'},
            {'modeId': 'coop', 'region': 'vortex', 'seed': 'wall-3'},
            {'modeId': 'solo', 'region': 'isles', 'seed': 'wall-4'},
            {'modeId': 'coop', 'region': 'lagoon', 'seed': 'wall-5'},
            {'modeId': 'solo', 'region': 'strait', 'seed': 'wall-6'},
            {'modeId': 'coop', 'region': 'abyss', 'seed': 'wall-7'},
            {'modeId': 'solo', 'region': 'vortex', 'seed': 'wall-8'},
            {'modeId': 'coop', 'region': 'isles', 'seed': 'wall-9'},
        ]
        idx = 0; next_heap = 0.0; loop_err = []
        while time.time() - t0 < WALL_TARGET:
            opts = dict(plan[idx % len(plan)]); opts['seed'] = opts['seed'] + '-' + str(idx)
            meta = page.evaluate('(o)=>window.__soakStart(o)', opts)
            rec = {'index': idx, 'opts': {k: v for k, v in opts.items() if k != 'loadout'}, 'meta': meta, 'wallStart': time.strftime('%H:%M:%S'), 'elapsedStartSec': round(time.time() - t0, 1)}
            last = None
            # 单局最多 420s wall（防卡死），正常 game time 180s；allow finish after 1800 target
            rstart = time.time()
            while time.time() - rstart < 500:
                doGC = (time.time() - t0) >= next_heap
                if doGC: next_heap = time.time() - t0 + 60.0
                try:
                    st = page.evaluate('(gc)=>window.__soakState(gc)', doGC)
                except Exception as e:
                    st = {'finished': True, 'scene': 'eval_error', 'error': str(e)}; loop_err.append(str(e))
                last = st
                if doGC and st.get('heapMB') is not None:
                    data['heapSamplesMB'].append({'wallSec': round(time.time() - t0, 1), 'heapMB': st['heapMB']}); data['heapAfterGC'] = bool(st.get('gc'))
                if st.get('finished') or st.get('scene') in ('result', 'eval_error'):
                    break
                time.sleep(4.0)
                # 到达 1800s 后让当前局自然结束，最多多等 120s
                if time.time() - t0 >= WALL_TARGET + 120 and last and last.get('t', 0) > 20:
                    # 仍在跑：记录 active 状态并收尾
                    data['cutAtTarget'] = True; break
            rec['wallEnd'] = time.strftime('%H:%M:%S'); rec['elapsedEndSec'] = round(time.time() - t0, 1); rec['wallSec'] = round(time.time() - rstart, 1); rec['state'] = last
            rec['consoleErrors'] = errs[-5:]
            try:
                page.wait_for_timeout(180)
                R.capture(page, SHOTS / f'soak_round_{idx}_result.png')
                rec['shot'] = f'shots/soak_round_{idx}_result.png'
            except Exception as e:
                rec['shotErr'] = str(e)
            data['rounds'].append(rec); save(data)
            print('ROUND', idx, opts['modeId'], opts['region'], 'wall', rec['wallSec'], 'st', {k: (last or {}).get(k) for k in ('scene', 'finished', 'win', 't', 'kills', 'level', 'picks', 'bossSeen', 'tideSeen', 'frames', 'renders', 'renderMsAvg')}, 'errs', len(errs), flush=True)
            try: page.evaluate("()=>{const g=window.__game; g.running=false; try{g._toMenu();}catch(e){} g.scene='menu';}")
            except Exception: pass
            idx += 1
            if data.get('cutAtTarget'): break
        data['wallSec'] = round(time.time() - t0, 1); data['endedAt'] = datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        data['consoleErrors'] = errs[:20]; data['loopErr'] = loop_err[:5]; data['roundCount'] = len(data['rounds']); data['errors'] = errs[:20] + loop_err[:5]
        data['allRoundsFinished'] = all((r.get('state') or {}).get('finished') or (r.get('state') or {}).get('scene') == 'result' for r in data['rounds'])
        data['heapFirstMB'] = data['heapSamplesMB'][0]['heapMB'] if data['heapSamplesMB'] else None
        data['heapLastMB'] = data['heapSamplesMB'][-1]['heapMB'] if data['heapSamplesMB'] else None
        save(data); ctx.close(); b.close()
    print('WALL DONE', data['wallSec'], 'rounds', data['roundCount'], 'allFinished', data['allRoundsFinished'], 'heap', data['heapFirstMB'], '->', data['heapLastMB'], 'errs', len(data['errors']), flush=True)

if __name__ == '__main__':
    main()