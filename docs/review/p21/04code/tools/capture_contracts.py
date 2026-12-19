#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-04-CODE 契约面板/HUD/结算/兼容证据采集。"""
from __future__ import annotations

import functools
import http.server
import json
import pathlib
import socket
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = ROOT / 'docs' / 'review' / 'p21' / '04code'
SHOTS = OUT / 'shots'
SHOTS.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    sock = socket.socket()
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
    sock.close()
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{port}/preview.html'


INIT = """(() => {
  localStorage.setItem('nuchaogufan_contracts_v1', JSON.stringify({ v: 1, contract: {}, runs: 5 }));
})()"""

BASE_JS = r"""
window.__CAP = {
  start(ship = 'sail') {
    const g = window.__game;
    if (g.scene === 'result' && g._pending) g._settleRun();
    if (g.scene !== 'menu') g._toMenu();
    g.menu.showCodex = false;
    g.menu.selectedMode = g.menu.modes.findIndex((m) => m.id === 'solo');
    g.menu.selectedShip = g.menu.ships.findIndex((s) => s.id === ship);
    g.startRun();
    if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
    g.running = false;
    g.fade = 0;
    if (g.hud) { g.hud.intro = null; if (g.hud._setBanner) {} }
    return g;
  },
  pick(id) {
    const g = window.__game, C = g.contracts;
    if (!C.draft) C._openDraft();
    C.draft.offered = [id];
    C.activeDraft = true;
    g.render();
    const ok = C.pickDraft(id);
    g.fade = 0;
    if (g.hud) g.hud.intro = null;
    g.update(1 / 30);
    return ok;
  },
  finish() {
    const g = window.__game;
    for (const p of g.players) { p.ship.hp = p.ship.maxHp; p.ship.invincible = 999; p.pendingLevels = 0; }
    g._pendingLevels = 0;
    if (g.levelup) g.levelup.close();
    g.director.totalKills = 18;
    g.director.time = 60;
    g._finishRun(true);
    g.result.time = 2.2;
    g.result.gradeK = 1;
    g.result.shownScore = (g._pending && g._pending.score) || 0;
    g.fade = 0;
    g.render();
  },
};
"""


def open_page(browser, base, viewport):
    ctx = browser.new_context(viewport=viewport)
    page = ctx.new_page()
    errs = []
    page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script(INIT)
    page.goto(base + '?seed=scan0&tlm=off', wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
    page.evaluate('window.__game.running = false')
    page.evaluate(BASE_JS)
    return ctx, page, errs


def main():
    srv, base = serve()
    summary = {'panels': [], 'hud': [], 'results': [], 'compat': {}, 'viewports': {}, 'tenRuns': None, 'errors': []}
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='chrome', headless=True,
                                         args=['--no-sandbox', '--disable-dev-shm-usage'])

            # 1) 960x540 面板覆盖 8 张契约
            ctx, page, errs = open_page(browser, base, {'width': 960, 'height': 540})
            covered = set()
            panel_i = 0
            for k in range(40):
                if len(covered) >= 8:
                    break
                info = page.evaluate("""(k) => {
                  const g = window.__CAP.start('sail');
                  g.seed = 'cap' + k;
                  g.contracts.resetRun();
                  g.fade = 0;
                  if (g.hud) g.hud.intro = null;
                  g.render();
                  return {
                    offered: g.contracts.draft.offered.slice(),
                    viol: (g.contracts.lastDraftSpec && g.contracts.lastDraftSpec.violations) || [],
                  };
                }""", k)
                new = [x for x in info['offered'] if x not in covered]
                if not new:
                    continue
                panel_i += 1
                name = f'panel-{panel_i:02d}-' + '-'.join(info['offered']) + '.png'
                page.screenshot(path=str(SHOTS / name))
                summary['panels'].append({'file': f'shots/{name}', 'offered': info['offered'],
                                          'new': new, 'violations': info['viol']})
                covered.update(info['offered'])
            # HUD 标识 8 张
            for cid in ['heavyTide', 'calmSea', 'sacrifice', 'leakTide', 'bountyTide', 'lootTide', 'ripenTide', 'squallTide']:
                hud = page.evaluate("""(id) => {
                  const g = window.__CAP.start('sail');
                  const ok = window.__CAP.pick(id);
                  g.render();
                  const ex = g.hudExtra(g.players[0]);
                  return { ok, badge: ex.contract, hudShort: ex.contract && ex.contract.hudShort };
                }""", cid)
                name = f'hud-{cid}.png'
                page.screenshot(path=str(SHOTS / name))
                summary['hud'].append({'id': cid, 'file': f'shots/{name}', **hud})
            # 结算回述：献祭 / 贪潮
            for cid in ['sacrifice', 'lootTide']:
                res = page.evaluate("""(id) => {
                  const g = window.__CAP.start('sail');
                  window.__CAP.pick(id);
                  const C = g.contracts;
                  if (id === 'lootTide') {
                    const c = (g.lootChests || [])[0];
                    if (c) {
                      const p = g.players[0];
                      p.ship.x = c.x; p.ship.y = c.y;
                      C._updateLoot(0.01);
                    }
                  }
                  window.__CAP.finish();
                  const s = g._resultStats(true);
                  return {
                    recall: s && s.contract && s.contract.recall,
                    title: s && s.contract && s.contract.title,
                    relics: g._pending && g._pending.relics,
                    score: g._pending && g._pending.score,
                  };
                }""", cid)
                name = f'result-{cid}.png'
                page.screenshot(path=str(SHOTS / name))
                summary['results'].append({'id': cid, 'file': f'shots/{name}', **res})
            # 兼容：双人 / 海王试炼
            coop = page.evaluate("""() => {
              const g = window.__game;
              if (g.scene === 'result' && g._pending) g._settleRun();
              if (g.scene !== 'menu') g._toMenu();
              g.menu.showCodex = false;
              g.menu.selectedMode = g.menu.modes.findIndex((m) => m.id === 'coop');
              g.menu.selectedShip = g.menu.ships.findIndex((s) => s.id === 'sail');
              g.startRun();
              if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
              g.running = false; g.fade = 0; if (g.hud) g.hud.intro = null;
              g.render();
              const C = g.contracts;
              return { players: g.players.length, draft: C.draft, active: C.activeDraft, badge: C.hudBadge() };
            }""")
            page.screenshot(path=str(SHOTS / 'compat-coop.png'))
            boss = page.evaluate("""() => {
              const g = window.__game;
              if (g.scene === 'result' && g._pending) g._settleRun();
              if (g.scene !== 'menu') g._toMenu();
              g.menu.showCodex = false;
              g.menu.selectedMode = g.menu.modes.findIndex((m) => m.id === 'boss_rush');
              g.menu.selectedShip = g.menu.ships.findIndex((s) => s.id === 'sail');
              g.startRun();
              if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
              g.running = false; g.fade = 0; if (g.hud) g.hud.intro = null;
              g.render();
              const C = g.contracts;
              return { b1: !!g._b1, draft: C.draft, active: C.activeDraft, badge: C.hudBadge() };
            }""")
            page.screenshot(path=str(SHOTS / 'compat-bossrush.png'))
            summary['compat'] = {'coop': coop, 'bossRush': boss}
            summary['errors'] = list(errs)
            ctx.close()

            # 2) 其它视口面板与卡面违规检查
            for label, vp in [('390x844', {'width': 390, 'height': 844}),
                              ('1280x800', {'width': 1280, 'height': 800}),
                              ('320x568', {'width': 320, 'height': 568})]:
                ctx, page, errs = open_page(browser, base, vp)
                info = page.evaluate("""() => {
                  const g = window.__CAP.start('sail');
                  g.render();
                  const spec = g.contracts.lastDraftSpec || {};
                  return { offered: g.contracts.draft.offered.slice(), violations: spec.violations || [],
                           layouts: g.contracts.lastDraftLayouts };
                }""")
                name = f'panel-{label}.png'
                page.screenshot(path=str(SHOTS / name))
                summary['viewports'][label] = {'file': f'shots/{name}', 'offered': info['offered'],
                                               'violations': info['violations'], 'errors': errs[:5]}
                ctx.close()

            # 3) 10 局实选（不同契约 ≥4）
            ctx, page, errs = open_page(browser, base, {'width': 960, 'height': 540})
            ten = page.evaluate("""() => {
              const g = window.__game, C = g.contracts;
              C.store.runs = 0; C.store.drafts = [];
              const picked = [], offers = [];
              for (let i = 0; i < 10; i++) {
                const gi = window.__CAP.start('sail');
                const offered = gi.contracts.draft.offered.slice();
                offers.push(offered);
                const cand = offered.find((id) => !picked.includes(id)) || offered[i % offered.length];
                gi.contracts.pickDraft(cand);
                picked.push(cand);
                for (const p of gi.players) { p.ship.hp = p.ship.maxHp; p.ship.invincible = 999; p.pendingLevels = 0; }
                gi._pendingLevels = 0; if (gi.levelup) gi.levelup.close();
                gi.director.totalKills = 20; gi.director.time = 60;
                gi._finishRun(true);
                const b = gi.result.buttons.find((x) => x.id === 'menu') || gi.result.buttons[0];
                if (b) gi.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
              }
              return { picked, distinct: [...new Set(picked)], offers, storeRuns: C.store.runs,
                       drafts: (C.store.drafts || []).length };
            }""")
            summary['tenRuns'] = {**ten, 'errors': errs[:5]}
            ctx.close()
            browser.close()
    finally:
        srv.shutdown()
    (OUT / 'capture-summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(summary, ensure_ascii=False, indent=1)[:4000])


if __name__ == '__main__':
    main()
