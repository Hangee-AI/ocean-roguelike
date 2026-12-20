#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Baseline probe: run harness games with event/timeline capture via prototype wrap."""
import functools, http.server, json, pathlib, socket, sys, threading, time, os
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def start_server():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{port}'

INSTALL_JS = r"""
() => {
  const g = window.__game;
  if (!g) return false;
  const Game = g.constructor;
  window.__tr = window.__tr || { events: [], timeline: [], reset() { this.events.length = 0; this.timeline.length = 0; this.lastSample = -1; } };
  const wrapHud = (game) => {
    const h = game && game.hud;
    if (!h || typeof h.onEvent !== 'function') return;
    if (h.__probeWrappedFor === h.onEvent) return;
    const cur = h.onEvent;
    h.__probeWrappedFor = cur;
    const wrapper = (e) => {
      try {
        if (e && window.__tr) {
          const t = +(game.director ? game.director.time : 0).toFixed(2);
          const rec = { t, type: e.type };
          for (const k of ['source','kind','eliteAffix','damage','bossType','bossMove','bossMoveName','move','moveName','affix','text','name','playerId','x','y','score','xp','tide','phase']) {
            if (e[k] !== undefined) rec[k] = e[k];
          }
          window.__tr.events.push(rec);
        }
      } catch (err) {}
      return cur ? cur(e) : undefined;
    };
    h.onEvent = wrapper;
    h.__probeWrappedFor = wrapper;
  };
  if (!Game.prototype.__probeWrapped) {
    Game.prototype.__probeWrapped = true;
    const orig = Game.prototype.update;
    Game.prototype.update = function(dt) {
      wrapHud(this);
      const r = orig.call(this, dt);
      try {
        const tr = window.__tr;
        if (tr) {
          const t = this.director ? this.director.time : 0;
          const sec = Math.floor(t * 2); // 2 samples/sec
          if (sec !== tr.lastSample) {
            tr.lastSample = sec;
            const p = this.players && this.players[0];
            const s = p && p.ship;
            const fs = this.fishSchool;
            const map = this.mapGen && this.mapGen.map;
            const b = this.boss;
            const bio = this._biome || {};
            let alive = 0, kinds = {};
            if (fs && fs.fishes) for (const f of fs.fishes) { if (!f.dead) { alive++; kinds[f.kind] = (kinds[f.kind] || 0) + 1; } }
            const sample = {
              t: +t.toFixed(2),
              hp: s ? +s.hp.toFixed(1) : null,
              maxHp: s ? s.maxHp : null,
              kills: this.director ? this.director.totalKills : 0,
              alive,
              kinds,
              x: s ? +s.x.toFixed(0) : null,
              y: s ? +s.y.toFixed(0) : null,
              r: s && map ? +Math.hypot(s.x - map.center.x, s.y - map.center.y).toFixed(0) : null,
              mapStyle: map ? map.styleId : null,
              biome: map ? map.biome : null,
              formIdx: fs ? (fs._formIdx || 0) : 0,
              boss: b ? { active: !!b.active, state: b.state, hp: +b.hp.toFixed(1), maxHp: b.maxHp, attack: b.attack, tide: !!b.tide } : null,
              bio: {
                reefObj: bio.reefObj ? !!bio.reefObj.done : undefined,
                iceObj: bio.iceObj ? !!bio.iceObj.done : undefined,
                villageObj: bio.villageObj ? !!bio.villageObj.done : undefined,
                graveObj: bio.graveObj ? !!bio.graveObj.done : undefined,
                trenchObj: bio.trenchObj ? !!bio.trenchObj.done : undefined,
                falls: bio.falls ? bio.falls.length : 0,
                spores: bio.spores ? bio.spores.length : 0,
                cracks: bio.cracks ? bio.cracks.length : 0,
                debris: bio.debris ? bio.debris.length : 0,
                momentDone: !!bio.momentDone,
                momentName: bio.momentName || '',
                momentAt: bio.momentFiredAt || null,
                momentT: Math.max(bio.reefMomentT||0, bio.iceMomentT||0, bio.villageMomentT||0, bio.graveMomentT||0, bio.trenchMomentT||0),
                reefHarvested: !!bio.reefHarvested,
                gravelDrift: (bio.graveDrift||[]).length,
                graveHold: (map && map.fx && map.fx.wrecks ? Math.max(...map.fx.wrecks.map(w=>w.salvageT||0)) : 0),
                graveSalvaged: (map && map.fx && map.fx.wrecks ? map.fx.wrecks.reduce((a,w)=>a+(w.salvaged||0),0) : 0),
                reefShallow: bio.reefShallowT || 0,
                trenchCalm: bio.trenchCalmT || 0,
                trenchRev: bio.trenchMomentT || 0,
              },
              spec: this.spectacle ? { state: this.spectacle.state, fired: this.spectacle.stats.fired, activated: this.spectacle.stats.activated } : null,
              itemNodes: this.itemNodes ? this.itemNodes.filter(n => !n.taken).length : 0,
            };
            tr.timeline.push(sample);
          }
        }
      } catch (err) {}
      return r;
    };
  }
  return true;
}
"""

RUN_JS = r"""
(opts) => {
  window.__tr.reset();
  const r = window.__sim.run(opts);
  const tr = window.__tr;
  // summarize events
  const dmg = {}, hits = {}, banners = [];
  for (const e of tr.events) {
    if (e.type === 'shipHit') {
      const k = e.source + (e.kind ? ':' + e.kind : '') + (e.bossMove ? ':' + e.bossMove : '');
      dmg[k] = (dmg[k] || 0) + (e.damage || 0);
      hits[k] = (hits[k] || 0) + 1;
    }
    if (e.type === 'banner' && e.text) banners.push({ t: e.t, text: e.text });
  }
  const evTypes = {};
  for (const e of tr.events) evTypes[e.type] = (evTypes[e.type] || 0) + 1;
  const fs = window.__game.fishSchool;
  return {
    result: r,
    timeline: tr.timeline,
    damage: dmg,
    hitCounts: hits,
    banners,
    eventTypes: evTypes,
    events: tr.events.filter(e => ['bossTelegraph','bossSweep','bossRage','bossRise','bossKill','eliteTell','eliteSpawn','shipHit','spectacle','spectaclePeak','pufferBoom','siphonZone','rammerRush','mapMoment'].includes(e.type)),
    spawnStats: fs ? fs.spawnStats : null,
    formations: fs ? fs.spawnStats.formations : null,
  };
}
"""

def main():
    srv, base = start_server()
    out = {}
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='chrome', headless=True)
            ctx = browser.new_context(viewport={'width': 960, 'height': 540})
            page = ctx.new_page()
            page.set_default_timeout(180000)
            page.goto(base + '/tools/sim/harness.html', wait_until='load')
            page.wait_for_function('window.__sim && window.__sim.version')
            boot = page.evaluate('window.__sim.boot()')
            print('boot', boot, file=sys.stderr)
            page.evaluate(INSTALL_JS)
            runs = json.loads(sys.argv[1]) if len(sys.argv) > 1 else []
            for i, opts in enumerate(runs):
                t0 = time.time()
                res = page.evaluate(RUN_JS, opts)
                res['elapsed'] = round(time.time() - t0, 2)
                key = opts.get('tag') or f"{opts.get('seed')}_{opts.get('arch','gunner')}_{opts.get('mode','solo')}"
                out[key] = res
                r = res['result']
                print(f"[{i+1}/{len(runs)}] {key} biome={r.get('mapStyle')} win={r.get('win')} dur={r.get('duration')} kills={r.get('kills')} dmg={res['damage']} ({res['elapsed']}s)", file=sys.stderr)
            browser.close()
    finally:
        srv.shutdown()
    path = sys.argv[2] if len(sys.argv) > 2 else '/tmp/probe_out.json'
    pathlib.Path(path).write_text(json.dumps(out, ensure_ascii=False), encoding='utf-8')
    print('wrote', path, file=sys.stderr)

if __name__ == '__main__':
    main()
