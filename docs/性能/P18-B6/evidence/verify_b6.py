#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-B6 定向验证：死因文案、单人归因、涌流/腐蚀不直接击沉、道具波次耦合检查。"""
import functools
import http.server
import json
import pathlib
import socket
import threading
import sys

import os
ROOT = pathlib.Path(__file__).resolve().parents[4]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    from playwright.sync_api import sync_playwright
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    handler = functools.partial(Quiet, directory=str(ROOT))
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{port}'
    out = {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/opt/google/chrome/chrome', headless=True,
                                     args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = browser.new_context(viewport={'width': 960, 'height': 540})
        page = ctx.new_page()
        page.set_default_timeout(120000)
        page.goto(base + '/tools/sim/harness.html', wait_until='load')
        page.wait_for_function('window.__sim && window.__sim.version', timeout=30000)
        boot = page.evaluate('window.__sim.boot()')
        out['boot'] = boot
        # 1) 死因文案/归因：每个关键 causeKey 都不落回「船体耗尽」
        cases = [
            ('eel', 'eel', None), ('coral', 'coral', None), ('ice', 'ice', None),
            ('fire', 'fire', None), ('salvage', 'salvage', None),
            ('poison', 'fish', 'poison'), ('stormEye', 'stormEye', None),
            ('surge', 'surge', None), ('corrosion', 'corrosion', None),
            ('puffer', 'fish', 'puffer'), ('angler', 'fish', 'angler'),
            ('fish', 'fish', 'swift'), ('shark', 'shark', None),
        ]
        res = page.evaluate("""(cases) => {
          const g = window.__game;
          const out = [];
          for (const [want, lc, lk] of cases) {
            try { g.finished = false; g._pending = null; } catch (e) {}
            if (g.scene === 'result' && g._pending) g._settleRun();
            g.menu.selectedMode = 0; g.menu.selectedShip = 0;
            g.seed = 'sim1';
            g._pending = null; g.finished = false;
            try { g.restart(); } catch (e) {}
            g._worldReady = true;
            g._bake = null;
            try { g.startRun(); } catch (e) {}
            const p = g.players[0];
            p.wreck = false;
            p.lastCause = lc;
            p.lastKind = lk;
            p.lastSummoned = false;
            g.lastCause = 'fish'; // 旧全局变量故意设成 fish，验证单人按 p.lastCause 归因
            g.finished = false;
            g._finishRun(false);
            const pend = g._pending || {};
            out.push({ want, causeKey: pend.causeKey, cause: pend.cause, tip: pend.tip || '', nextTip: pend.nextTip || '' });
          }
          return out;
        }""", cases)
        out['causes'] = res
        # 2) 涌流不直接击沉 + 无敌帧免伤
        res2 = page.evaluate("""() => {
          const g = window.__game;
          if (g.scene === 'result' && g._pending) g._settleRun();
          g.menu.selectedMode = 0; g.menu.selectedShip = 0;
          g.seed = 'sim1'; g._pending = null; g.finished = false;
          g.restart(); g._worldReady = true; g._bake = null; g.startRun();
          const p = g.players[0];
          p.ship.hp = 5;
          p.ship.invincible = 0;
          p.ship.airborne = 0;
          g._surgeWarned = true; g._surgeFired = false;
          g._hullPatchFired = [true, true];
          g.director.time = 126.001;
          g._updateMapEvents(0.01);
          const afterLow = { hp: p.ship.hp, finished: g.finished, cause: p.lastCause || null };
          // 无敌帧免伤
          g._surgeFired = false;
          p.ship.hp = 50;
          p.ship.invincible = 1.0;
          g._updateMapEvents(0.01);
          const afterInv = { hp: p.ship.hp, finished: g.finished };
          return { afterLow, afterInv };
        }""")
        out['surge'] = res2
        # 3) 腐蚀不直接击沉（清场后更新）
        res3 = page.evaluate("""() => {
          const g = window.__game;
          if (g.scene === 'result' && g._pending) g._settleRun();
          g.seed = 'sim1'; g._pending = null; g.finished = false;
          g.restart(); g._worldReady = true; g._bake = null; g.startRun();
          const p = g.players[0];
          p.ship.invincible = 0; p.ship.airborne = 0;
          p.ship.hp = 1.05;
          g._hullPatchFired = [true, true];
          g.director.time = 100;
          g.fishSchool.fishes.length = 0;
          g.shark.state = 'idle'; g.shark.timer = 999;
          if (g.boss) g.boss.active = false;
          g._hullPatchFired = [true, true];
          g.update(0.5);
          return { hp: p.ship.hp, finished: g.finished, cause: p.lastCause || null, t: g.director.time };
        }""")
        out['corrosion'] = res3
        ctx.close()
        browser.close()
    srv.shutdown()
    print(json.dumps(out, ensure_ascii=False, indent=2))
    bad = [c for c in out['causes'] if c['cause'] == '船体耗尽' or c['causeKey'] != c['want']]
    ok = (not bad and out['surge']['afterLow']['hp'] == 1 and not out['surge']['afterLow']['finished']
          and out['surge']['afterInv']['hp'] == 50
          and out['corrosion']['hp'] >= 1 and not out['corrosion']['finished'])
    print('VERIFY_B6:', 'PASS' if ok else 'FAIL', 'bad_causes=', bad)
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
