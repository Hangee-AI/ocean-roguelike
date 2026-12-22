#!/usr/bin/env python3
# P24-26 性能/加载/首屏/升级·进化·Boss 粒子峰值/降级/无 WebGL/30 分钟等效浸泡
import json, pathlib, sys, time, importlib.util, statistics
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'ui_snapshots')); import run as R
spec = importlib.util.spec_from_file_location('vfx', str(ROOT / 'tools' / 'p24' / 'u2_vfx_probe.py')); V = importlib.util.module_from_spec(spec); spec.loader.exec_module(V)
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8125'; OUT = ROOT / 'docs' / 'P24' / 'u2'; SHOTS = OUT / 'shots'

RAF_JS = r"""
window.__perfRAF = (durationMs, tier) => new Promise((resolve) => {
  const g = window.__game, bot = window.__u2bot, out = { done: false };
  const origU = g.update.bind(g), origR = g.render.bind(g);
  const fdt = [], ups = [], rds = [];
  let err = null, pMax = 0, ringMax = 0, ghostMax = 0, fishMax = 0, orbMax = 0, kills0 = 0, pausedFrames = 0;
  const sample = () => {
    pMax = Math.max(pMax, g.vfx.active || 0); ringMax = Math.max(ringMax, g.vfx._ringLive || 0); ghostMax = Math.max(ghostMax, g.vfx._ghostLive || 0);
    fishMax = Math.max(fishMax, g.fishSchool ? g.fishSchool.fishes.length : 0);
    orbMax = Math.max(orbMax, g.xpOrbs ? g.xpOrbs.length : 0);
  };
  try {
    g._hidden = false;
    g._lowQuality = false;
    g.settings.data.quality = tier; g.settings.data.fx = tier; g.settings.data.reduceFx = (tier === 'low');
    g._forcedTier = tier; try { g._applyPresentationSettings(); } catch (e) {}
    const tierInfo = { renderTier: g.renderTier, fxTier: g._fxTier, renderScale: g.renderScale, reduceFx: g.settings.reduceFx, fxPref: g.settings.fxPref };
    kills0 = g.director ? g.director.totalKills : 0;
    const tStart = +(g.director ? g.director.time : 0).toFixed(2);
    g.update = function (dt) {
      try {
        if (g.levelup && g.levelup.active) bot.pickChoice(g);
        for (const q of g.players) if (!q.wreck && q.ship && q.ship.hp > 0) bot.steer(g, q);
        const t = performance.now(); origU(dt); ups.push(performance.now() - t);
      } catch (e) { err = String((e && e.stack) || e); }
    };
    g.render = function (...a) { const t = performance.now(); const r = origR(...a); rds.push(performance.now() - t); return r; };
    if (g.paused) { pausedFrames++; g.paused = false; }
    g._perfT = -1e9; g._perfN = 0;
    g.running = false; g.start();
    const t0 = performance.now(); let last = t0, frames = 0;
    const pct = (arr, p) => { if (!arr.length) return 0; const a = arr.slice().sort((x, y) => x - y); return Math.round(a[Math.min(a.length - 1, Math.floor(a.length * p))] * 10) / 10; };
    const finish = (why) => {
      if (out.done) return; out.done = true;
      try { g.running = false; g.update = origU; g.render = origR; } catch (e) {}
      const mean = fdt.length ? fdt.reduce((a, b) => a + b, 0) / fdt.length : 0;
      try {
        resolve({ why, frames, durationMs: Math.round(performance.now() - t0), err, tierInfo, tierEnd: { renderTier: g.renderTier, fxTier: g._fxTier, renderScale: g.renderScale, lowQ: !!g._lowQuality },
          fpsAvg: +(1000 / (mean || 1)).toFixed(1), frameMs: { p50: pct(fdt, .5), p95: pct(fdt, .95), p99: pct(fdt, .99), max: Math.round(Math.max(0, ...fdt) * 10) / 10 },
          longFrames: { over33: fdt.filter((x) => x > 33.4).length, over50: fdt.filter((x) => x > 50).length, over100: fdt.filter((x) => x > 100).length },
          updateMs: { p50: pct(ups, .5), p95: pct(ups, .95), max: Math.round(Math.max(0, ...ups) * 10) / 10 },
          renderMs: { p50: pct(rds, .5), p95: pct(rds, .95), max: Math.round(Math.max(0, ...rds) * 10) / 10 },
          peaks: { particles: pMax, rings: ringMax, ghosts: ghostMax, fish: fishMax, xpOrbs: orbMax },
          gameTimeStart: tStart, gameTimeAtEnd: +(g.director ? g.director.time : 0).toFixed(2),
          kills: +(g.director ? g.director.totalKills - kills0 : 0), activeAtEnd: g.vfx.active || 0, finished: !!g.finished, scene: g.scene });
      } catch (e) { resolve({ why, frames, err: 'finish:' + String(e), tierInfo }); }
    };
    function tick(now) {
      if (out.done) return;
      if (frames > 0) { const d = now - last; if (d > 0 && d < 5000) fdt.push(d); }
      last = now; frames++; sample();
      if (now - t0 >= durationMs) return finish('duration');
      if (err) return finish('error');
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    setTimeout(() => finish('timeout'), durationMs + 20000);
  } catch (e) { resolve({ err: 'setup:' + String((e && e.stack) || e), done: true }); }
});
"""
SOAK_JS = r"""
window.__perfSoakRun = (maxSteps) => {
  const g = window.__game, u = window.__u2bot, p = g.players[0], DT = 1 / 30;
  let steps = 0, err = null, picks = 0, pMax = 0, fishMax = 0, orbMax = 0, ringMax = 0, ghostMax = 0;
  let bossActiveSeen = false, bossTideSeen = false, bossKilledSeen = false, wrecksSeen = false, maxPlayers = 0;
  const t0 = performance.now();
  try {
    for (; steps < maxSteps; steps++) {
      if (g.finished) break;
      if (g.levelup && g.levelup.active) { const ok = u.pickChoice(g); picks++; if (!ok) break; continue; }
      for (const q of g.players) if (!q.wreck && q.ship && q.ship.hp > 0) u.steer(g, q);
      g.update(DT);
      if (g.boss) { if (g.boss.active) bossActiveSeen = true; if (g.boss.tide) bossTideSeen = true; if (g.boss.killed) bossKilledSeen = true; }
      if (g.players.some((q) => q.wreck)) wrecksSeen = true;
      maxPlayers = Math.max(maxPlayers, g.players.length);
      if (steps % 30 === 0) {
        pMax = Math.max(pMax, g.vfx.active || 0); ringMax = Math.max(ringMax, g.vfx._ringLive || 0); ghostMax = Math.max(ghostMax, g.vfx._ghostLive || 0);
        fishMax = Math.max(fishMax, g.fishSchool ? g.fishSchool.fishes.length : 0); orbMax = Math.max(orbMax, g.xpOrbs ? g.xpOrbs.length : 0);
      }
    }
  } catch (e) { err = String((e && e.stack) || e); }
  return { steps, err, picks, wallMs: Math.round(performance.now() - t0), t: +(g.director ? g.director.time : 0).toFixed(2), finished: !!g.finished,
    win: !!(g.result && (g.result.win ?? (g.result.data && g.result.data.win))), resultKeys: g.result ? Object.keys(g.result).slice(0, 12) : [], kills: g.director ? g.director.totalKills : 0,
    bossActiveSeen, bossTideSeen, bossKilledSeen, wrecksSeen, maxPlayers, scene: g.scene,
    peaks: { particles: pMax, rings: ringMax, ghosts: ghostMax, fish: fishMax, xpOrbs: orbMax },
    heapMB: (()=>{ try { if (window.gc) window.gc(); } catch (e) {} return performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : null; })(),
    heapGC: typeof window.gc === 'function',
    entities: { vfxActive: g.vfx.active || 0, fish: g.fishSchool ? g.fishSchool.fishes.length : 0, orbs: g.xpOrbs ? g.xpOrbs.length : 0, pickups: (g.itemNodes || []).length, bombs: (g.bombs || []).length, helps: (g.helpNodes || []).length } };
};
"""

def fresh_page(browser, tag, w=1280, h=720, query='', args=None):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=True)
    page = ctx.new_page(); page.add_init_script(R.PRNG_JS); page.add_init_script('window.__perfT0 = performance.now();')
    errs = []
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    reqs = []
    page.on('response', lambda r: reqs.append((r.url, r.status, r.headers.get('content-length'))))
    page.goto(f'{BASE}/preview.html?seed={tag}&tlm=off{query}', wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
    readyMs = page.evaluate('performance.now() - (window.__perfT0 || 0)')
    page.add_script_tag(content=V.JS)
    page.evaluate('window.__vfxReady')
    page.add_script_tag(content=RAF_JS)
    page.add_script_tag(content=SOAK_JS)
    return ctx, page, errs, reqs, readyMs

def main():
    data = {'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'note': 'Headless Chromium 软件光栅（无 GPU/真机），1280x720 DPR1；主循环真实 RAF，帧耗时受无 GPU Canvas2D 光栅限制，仅作相对回归与降级对比，不等同真机帧率；updateMs 为逻辑耗时', 'load': {}, 'bake': {}, 'raf': {}, 'lowTier': {}, 'noWebgl': {}, 'soak': {}}
    t0 = time.time()
    with sync_playwright() as pw:
        b = R.launch(pw)
        # A 首屏 + 五图预烘
        ctx, page, errs, reqs, readyMs = fresh_page(b, 'perfload')
        nav = page.evaluate("""() => { const n = performance.getEntriesByType('navigation')[0]; const res = performance.getEntriesByType('resource');
          return { dns: +(n.domainLookupEnd - n.domainLookupStart).toFixed(1), connect: +(n.connectEnd - n.connectStart).toFixed(1), response: +(n.responseEnd - n.responseStart).toFixed(1),
            domContentLoaded: +n.domContentLoadedEventEnd.toFixed(1), loadEvent: +n.loadEventEnd.toFixed(1), resources: res.length,
            transferKB: +(res.reduce((a, r) => a + (r.transferSize || 0), 0) / 1024).toFixed(1), decodedKB: +(res.reduce((a, r) => a + (r.decodedBodySize || 0), 0) / 1024).toFixed(1),
            navType: n.type, canvas: Array.from(document.querySelectorAll('canvas')).map(c => c.width + 'x' + c.height), webglUsed: (() => { try { return Array.from(document.querySelectorAll('canvas')).some(c => { try { return !!c.getContext('webgl2') || !!c.getContext('webgl'); } catch (e) { return false; } }); } catch (e) { return false; } })() }; }""")
        canvasCtx = page.evaluate("() => { const c = document.querySelector('canvas'); let gl = false; try { gl = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) {} return { ctx2d: !!(c.getContext('2d')), webgl: gl }; }")
        bake = []
        for i, region in enumerate(['lagoon', 'strait', 'abyss', 'vortex', 'isles']):
            if i > 0:
                page.evaluate("()=>{ const g=window.__game; try{g._toMenu();}catch(e){} g.scene='menu'; }")
            r = page.evaluate("""(o) => { const g = window.__game;
              g.menu.selectedMode = 0; g._worldRegion = o.region; g._worldStyle = o.region; g._worldTide = 0; g._worldReady = false; g._bake = null; g.seed = 'perf-' + o.region;
              const t0 = performance.now(); g.startRun(); let pumps = 0; while (g._pendingStart && pumps < 2000) { g._pumpBake(50); pumps++; }
              const tBake = performance.now() - t0; const t1 = performance.now(); if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); } const tStart = performance.now() - t1;
              return { region: o.region, bakeMs: +tBake.toFixed(1), startMs: +tStart.toFixed(1), pumps, scene: g.scene, biome: g.boss && g.boss.type, animals: g.fishSchool ? g.fishSchool.fishes.length : 0, rocks: (g.mapGen && g.mapGen.map && g.mapGen.map.rocks || []).length }; }""", {'region': region})
            bake.append(r)
        data['load'] = {'readyToMenuMs': round(readyMs, 1), 'nav': nav, 'mainCanvasContext': canvasCtx, 'requests': len(reqs), 'errors': errs[:5]}
        data['bake'] = bake
        print('LOAD', data['load']['readyToMenuMs'], nav['domContentLoaded'], nav['loadEvent'], 'reqs', len(reqs), 'errors', len(errs))
        print('BAKE', [(x['region'], x['bakeMs'], x['startMs']) for x in bake])
        ctx.close()

        # B 正常档 RAF 性能（1280x720，全武器 + abyss，最重 Boss 图）
        ctx, page, errs, reqs, readyMs = fresh_page(b, 'perfraf', query='&tier=high')
        page.evaluate("(o)=>window.__vfxLaunch(o)", {'modeId': 'solo', 'region': 'abyss', 'seed': 'u2-perf-raf', 'allWeapons': True})
        # 先快进 20 秒进入战斗密度
        pre = page.evaluate("(o)=>window.__vfxRun(o)", {'until': 22, 'maxSteps': 1200})
        page.wait_for_timeout(80)
        raf = page.evaluate('window.__perfRAF(10000, "high")')
        page.wait_for_timeout(100); R.capture(page, SHOTS / 'u2_perf_combat_1280x720.png')
        raf['pre'] = {'t': pre['t'], 'kills': pre['kills'], 'err': pre['err']}; raf['errors'] = errs[:5]
        data['raf'] = raf
        print('RAF', {k: raf[k] for k in ['frames','fpsAvg','frameMs','longFrames','updateMs','renderMs','peaks','tierInfo','tierEnd','err','why']})
        ctx.close()

        # C 低配档（?tier=low）
        ctx, page, errs, reqs, readyMs = fresh_page(b, 'perflow', query='&tier=low')
        meta = page.evaluate("(o)=>window.__vfxLaunch(o)", {'modeId': 'solo', 'region': 'abyss', 'seed': 'u2-perf-low', 'allWeapons': True})
        pre = page.evaluate("(o)=>window.__vfxRun(o)", {'until': 12, 'maxSteps': 800})
        page.wait_for_timeout(80)
        raf = page.evaluate('window.__perfRAF(8000, "low")')
        page.wait_for_timeout(100); R.capture(page, SHOTS / 'u2_perf_low_1280x720.png')
        data['lowTier'] = {'meta': meta, 'pre': {'t': pre['t'], 'kills': pre['kills'], 'err': pre['err']}, 'raf': raf, 'errors': errs[:5]}
        print('LOW', {k: raf[k] for k in ['frames','fpsAvg','frameMs','longFrames','peaks','tierInfo','tierEnd','err','why']}, 'errors', errs[:2])
        ctx.close()
        b.close()

        # D 无 WebGL 浏览器
        try:
            b2 = pw.chromium.launch(executable_path='/usr/local/bin/chromium', headless=True, args=['--no-sandbox','--disable-dev-shm-usage','--disable-webgl','--disable-webgl2','--disable-3d-apis','--enable-unsafe-swiftshader'])
        except Exception:
            b2 = R.launch(pw)
        ctx, page, errs, reqs, readyMs = fresh_page(b2, 'perfnowebgl')
        webglProbe = page.evaluate("() => { const c = document.createElement('canvas'); let gl = false, gl2 = false; try { gl = !!c.getContext('webgl'); } catch (e) {} try { gl2 = !!c.getContext('webgl2'); } catch (e) {} return { webgl: gl, webgl2: gl2 }; }")
        page.evaluate("(o)=>window.__vfxLaunch(o)", {'modeId': 'solo', 'region': 'lagoon', 'seed': 'u2-perf-nowebgl'})
        # 35s 游玩 + 继续到结算，验证无 WebGL 可完成一局并真实渲染结算页
        run35 = page.evaluate("(o)=>window.__vfxRun(o)", {'until': 35, 'maxSteps': 1500})
        runFull = page.evaluate("(o)=>window.__vfxRun(o)", {'maxSteps': 9500})
        page.wait_for_timeout(200)
        R.capture(page, SHOTS / 'u2_nowebgl_result_960x540.png')
        resultCanvas = page.evaluate("()=>{const c=document.getElementById('game')||document.querySelector('canvas'); if(!c) return null; try{const d=c.toDataURL('image/png'); return {w:c.width,h:c.height,len:d.length,scene:(window.__game||{}).scene};}catch(e){return {err:String(e)};}}")
        data['noWebgl'] = {'webglContextAvailable': webglProbe, 'readyMs': round(readyMs, 1), 'run35': {k: run35.get(k) for k in ['steps','t','err','kills','finished']}, 'run': {k: runFull.get(k) for k in ['steps','t','err','kills','finished','hp','pickCount']}, 'resultCanvas': resultCanvas, 'errors': errs[:5]}
        print('NOWEBGL', data['noWebgl'])
        ctx.close(); b2.close()

        # E 30 分钟等效浸泡（10 局 × 180s 模拟 = 54000 步=1800s）
        b3 = pw.chromium.launch(executable_path='/usr/local/bin/chromium', headless=True, args=['--no-sandbox','--disable-dev-shm-usage','--js-flags=--expose-gc'])
        ctx, page, errs, reqs, readyMs = fresh_page(b3, 'perfsoak', 960, 540, query='&tier=high')
        regions = ['lagoon', 'strait', 'abyss', 'vortex', 'isles']
        runs = []
        for i in range(10):
            region = regions[i % len(regions)]
            modeId = 'coop' if i % 2 == 1 else 'solo'
            if i > 0:
                page.evaluate("()=>{ const g=window.__game; try{ if(g.result&&g.result.close) g.result.close(); g._toMenu(); }catch(e){} g.scene='menu'; }")
            meta = page.evaluate("(o)=>window.__vfxLaunch(o)", {'modeId': modeId, 'region': region, 'seed': f'u2-soak-{i}', 'allWeapons': i % 2 == 0})
            page.evaluate("""()=>{const g=window.__game; g._lowQuality=false; g.settings.data.quality='high'; g.settings.data.fx='high'; g.settings.data.reduceFx=false; g._forcedTier='high'; try{g._applyPresentationSettings();}catch(e){} g.vfx.setQuality(2);
              for (const q of g.players) { for (const k of ['frostlance','tidestele','lantern']) { if (k in q.weapons) { q.weapons[k] = 2; if (q[k] && q[k].setLevel) q[k].setLevel(2); } } if (q.items.length < 2) q.items.push('moonmirror'); } }""")
            r = page.evaluate("(o)=>window.__perfSoakRun(o)", 6800)
            r['index'] = i; r['region'] = region; r['modeId'] = modeId; r['meta'] = meta
            runs.append(r)
            print('SOAK', i, modeId, region, 't', r['t'], 'fin', r['finished'], 'kills', r['kills'], 'boss', r['bossActiveSeen'], r['bossTideSeen'], 'p', r['maxPlayers'], 'heap', r['heapMB'], 'err', r['err'])
        heaps = [r['heapMB'] for r in runs if r['heapMB'] is not None]
        data['soak'] = {'runs': runs, 'totalSimSteps': sum(r['steps'] for r in runs), 'totalGameSec': round(sum(r['t'] for r in runs), 1),
            'totalWallMs': sum(r['wallMs'] for r in runs), 'errors': [r['err'] for r in runs if r['err']] + errs[:5],
            'heapFirstMB': heaps[0] if heaps else None, 'heapLastMB': heaps[-1] if heaps else None,
            'heapSamplesMB': heaps, 'heapAfterGC': bool(runs and runs[0].get('heapGC')), 'allRunsFinished': all(r['finished'] for r in runs)}
        ctx.close(); b3.close()
    data['elapsedSec'] = round(time.time() - t0, 1)
    (OUT / 'perf_probe.json').write_text(json.dumps(data, ensure_ascii=False, indent=2))
    print('WROTE', OUT / 'perf_probe.json', 'elapsed', data['elapsedSec'])

if __name__ == '__main__':
    main()
