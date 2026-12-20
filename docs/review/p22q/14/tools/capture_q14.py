#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q14 质量审计截图采集（只读运行 preview.html，不改游戏逻辑）。

用法：
  python3 docs/review/p22q/14/tools/capture_q14.py --tag baseline
  python3 docs/review/p22q/14/tools/capture_q14.py --tag final
可选：--only menu,levelup  --viewport 844x390  --root <repo>
输出：docs/review/p22q/14/evidence/<tag>/*.png + capture-manifest-<tag>.json
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import socket
import threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]

PRNG_JS = r"""
window.__seedRandom = function (seed) {
  let a = seed >>> 0;
  Math.random = function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
"""

PREP = r"""
async () => {
  const g = window.__game;
  g.running = false;
  try { await document.fonts.ready; } catch (e) {}
  try {
    await Promise.all([
      document.fonts.load('700 24px "NuChao Serif"'),
      document.fonts.load('13px "NuChao Sans"'),
    ]);
  } catch (e) {}
  try { g.images.ensureIcons && g.images.ensureIcons(); } catch (e) {}
  try { g.images.ensureExtra && g.images.ensureExtra(); } catch (e) {}
  try {
    if (g.images.ensureP20) {
      const atlas = await g.images.ensureP20();
      if (atlas) await atlas.preload();
    }
  } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 6000) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    const pending = imgs.filter((im) => im && !im.__ready);
    if (!pending.length) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  g.sound.update = () => {};
  g.sound.play = () => {};
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.menu) { g.menu.time = 4; g.menu.bg._artAt = 0; g.menu.pressed = null; g.menu._unlockToast = null; }
  return true;
}
"""

START_RUN = r"""
(opts) => {
  window.__seedRandom(0xA11CE);
  const g = window.__game;
  if (g.scene === 'world') g._toMenu();
  g.menu._closeModals && g.menu._closeModals();
  g.menu.showCodex = false;
  const mi = g.menu.modes.findIndex((m) => m.id === (opts.mode || 'solo'));
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === (opts.ship || 'sail'));
  g.menu.selectedShip = si >= 0 ? si : 0;
  if (opts.seed) g.seed = opts.seed;
  if (opts.mapStyle) {
    try {
      const w = g.menu.modes.find((m) => m.id === 'solo');
      if (w) w.mapStyle = opts.mapStyle;
      if (g.world && opts.mapStyle) g.world.nextMapStyle = opts.mapStyle;
    } catch (e) {}
  }
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false;
    g._startRunNow();
  }
  g.running = false;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.sound.update = () => {}; g.sound.play = () => {};
  window.__seedRandom(0xA11CE);
  if (g._initGulls) g._initGulls();
  return { scene: g.scene };
}
"""

SET_LOADOUT = r"""
() => {
  const g = window.__game, p = g.players[0];
  if (!p) return false;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.sea.time = 2.5;
  if (g.sea._refreshWind) g.sea._refreshWind(2.5);
  if (g.seaLife) g.seaLife.time = 1.25;
  if (g.vfx) g.vfx.clear();
  if (g.fx) g.fx.clear();
  if (g.hud) { g.hud.intro = null; g.hud.hideBanner = true; g.hud._cine = null; g.hud.time = 0; }
  p.ship.maxHp = 99999; p.ship.hp = 99999; p.ship.invincible = 0;
  return true;
}
"""

SHIP_VIEWER = r"""
(opts) => {
  const g = window.__game;
  g.scene = 'menu';
  g.menu._closeModals && g.menu._closeModals();
  g.menu._openShipViewer();
  g.menu.time = 4; g.menu.bg._artAt = 0;
  const idx = g.menu.ships.findIndex((s) => s.id === opts.ship);
  if (idx >= 0) g.menu.shipFocus = idx;
  g.menu.shipStageView = opts.stage || 1;
  g.render(); g.render();
  return { ship: opts.ship, stage: g.menu.shipStageView };
}
"""


def start_server(root: pathlib.Path):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Q, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{port}'


def launch(pw):
    args = ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader']
    try:
        return pw.chromium.launch(channel='chrome', headless=True, args=args)
    except Exception:
        return pw.chromium.launch(headless=True, args=args)


def setup_screen(page, screen: str, opts: dict):
    page.evaluate(PREP)
    if screen == 'menu':
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals();
          g.menu.showShipyard = false; g.menu.showCodex = false; g.menu.showMore = false;
          g.menu.time = 4; g.menu.bg._artAt = 0;
          g.render(); g.render();
        }""")
    elif screen == 'shipyard':
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals('showShipyard');
          g.menu.showShipyard = true;
          g.menu.time = 4; g.menu.bg._artAt = 0;
          g.render(); g.render();
        }""")
    elif screen == 'shipviewer':
        page.evaluate(SHIP_VIEWER, {'ship': opts.get('ship', 'sail'), 'stage': opts.get('stage', 1)})
    elif screen == 'modes':
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals('showModes');
          g.menu.showModes = true; g.menu._layoutModes();
          g.render(); g.render();
        }""")
    elif screen == 'settings':
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals('showSettings');
          g.menu.showSettings = true; g.menu.showFeedback = false;
          g.render(); g.render();
        }""")
    elif screen == 'codex':
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals('showCodex');
          g.menu.showCodex = true; g.menu.codexTab = 0;
          g.menu.time = 4; g.menu.bg._artAt = 0;
          g.render(); g.render();
        }""")
    elif screen == 'help':
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals('showHelp');
          g.menu.showHelp = true;
          g.render(); g.render();
        }""")
    elif screen == 'daily':
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals('showDaily');
          g.menu.showDaily = true; g.menu._layoutDaily();
          g.render(); g.render();
        }""")
    elif screen == 'board':
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals('showBoard');
          g.menu.showBoard = true;
          g.render(); g.render();
        }""")
    elif screen == 'worldmap':
        page.evaluate("""() => {
          const g = window.__game;
          if (g.scene !== 'menu') g._toMenu();
          g.menu._closeModals && g.menu._closeModals();
          g.menu.showShipyard = false;
          g.enterWorld();
          if (g.world && g.world.storyCard) g.world._closeStory(true);
          if (g.world) g.world.time = 0.5;
          g.render(); g.render();
        }""")
    elif screen in ('battle', 'pause', 'levelup', 'result', 'contract', 'event'):
        page.evaluate(START_RUN, {'ship': opts.get('ship', 'sail'), 'seed': opts.get('seed'), 'mapStyle': opts.get('mapStyle')})
        page.evaluate(SET_LOADOUT)
        if screen == 'battle':
            page.evaluate("""() => {
              const g = window.__game, p = g.players[0];
              if (!p) return;
              g.director.time = 14;
              g.hud.banner = null; g.hud.intro = null; g.hud.hideBanner = true;
              g.camera.zoom = 1.3;
              g.camera.viewW = g.viewW / 1.3;
              g.camera.viewH = g.viewH / 1.3;
              g.camera.x = p.ship.x - g.camera.viewW / 2;
              g.camera.y = p.ship.y - g.camera.viewH / 2;
              g.render(); g.render();
            }""")
        elif screen == 'pause':
            page.evaluate("""() => {
              const g = window.__game;
              g.director.time = 40;
              g.paused = true; g.render(); g.render();
            }""")
        elif screen == 'levelup':
            page.evaluate("""() => {
              const g = window.__game, p = g.players[0];
              if (!p) return;
              if (g.levelup && g.levelup.active) g.levelup.close();
              p.level = 12; p.pendingLevels = 1; g._pendingLevels = 1;
              g.director.time = 50;
              const choices = [
                { kind: 'lightning', id: 'lightning', title: '引雷桅杆', desc: '连锁落雷 · 命中湿身传导', level: 'Lv2 → Lv3', rarity: 'numeric' },
                { kind: 'frost', id: 'frost', title: '寒潮领域', desc: '贴身减速 · 冻结易伤', level: 'Lv2 → Lv3', rarity: 'numeric' },
                { kind: 'broadside', id: 'evolveBroadside', title: '进化 · 连环炮阵', desc: '每舷扇形 5 连发；炮弹引燃，油污遇火爆燃', level: '形态质变', evolve: true, icon: 'evo_broadside', rarity: 'evolve', evoName: '连环炮阵' },
              ];
              g.levelup.open(choices, null, { left: 0, cost: 0, max: 0 }, p.weapons, null, {
                picks: 1, evolved: g._evolvedMap ? g._evolvedMap(p) : {}, kind: 'level',
              });
              g.levelup.gate = 0; g.levelup.time = 2;
              g.render(); g.render();
            }""")
        elif screen == 'result':
            page.evaluate("""() => {
              const g = window.__game, p = g.players[0];
              if (!p) return;
              if (g.levelup && g.levelup.active) g.levelup.close();
              p.level = 12; g.director.time = 118; g.director.totalKills = 186;
              p.pendingLevels = 0; g._pendingLevels = 0;
              if (!g.finished) g._finishRun(true);
              g.running = false;
              if (g.result) {
                g.result.time = 5; g.result.gradeK = 1;
                if (g.result.stats) g.result.shownScore = g.result.stats.score;
                g.result.notice = ''; g.result._noticeT = 0;
              }
              g.render(); g.render();
            }""")
        elif screen == 'contract':
            page.evaluate("""() => {
              const g = window.__game;
              if (g.contracts && g.contracts.openOffer) {
                try { g.contracts.openOffer('heavyTide'); } catch (e) {}
                if (g.contracts.activeOffer) g.contracts.activeOffer.t = 1.2;
              }
              g.render(); g.render();
            }""")
        elif screen == 'event':
            page.evaluate("""() => {
              const g = window.__game, p = g.players[0];
              if (!p) return;
              const enc = (g._encounterChoices || g.encounterChoices || []);
              try {
                if (g._openEncounterPanel) g._openEncounterPanel();
                else if (g._eventOffer) g._eventOffer();
              } catch (e) {}
              g.render(); g.render();
            }""")
    else:
        raise ValueError(screen)
    page.wait_for_timeout(100)
    err = page.evaluate("() => (document.getElementById('__err') || {}).textContent || ''")
    if err:
        raise RuntimeError(f'{screen} error: {err[:400]}')


VIEWPORTS = [('1280x720', 1280, 720), ('960x540', 960, 540), ('844x390', 844, 390)]
SCREENS = ['menu', 'shipyard', 'shipviewer', 'modes', 'worldmap', 'codex', 'settings',
           'help', 'daily', 'board', 'battle', 'levelup', 'result', 'pause', 'contract', 'event']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default=str(ROOT))
    ap.add_argument('--out', default='')
    ap.add_argument('--tag', default='baseline')
    ap.add_argument('--only', default='')
    ap.add_argument('--viewport', default='')
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    out = pathlib.Path(args.out) if args.out else pathlib.Path(__file__).resolve().parents[1] / 'evidence' / args.tag
    out.mkdir(parents=True, exist_ok=True)
    srv, base = start_server(root)
    manifest = []
    only = set(x.strip() for x in args.only.split(',') if x.strip())
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            jobs = []
            for screen in SCREENS:
                if only and screen not in only:
                    continue
                for vp_name, w, h in VIEWPORTS:
                    if args.viewport and vp_name != args.viewport:
                        continue
                    jobs.append((screen, vp_name, w, h, {}))
            if not only or 'ships' in only:
                for sid in ['sail', 'ram', 'lantern', 'ship_icebreaker', 'ship_fisher']:
                    for stage in [1, 2, 3]:
                        jobs.append(('shipviewer', '1280x720', 1280, 720, {'ship': sid, 'stage': stage, '_name': f'ship_{sid}_s{stage}'}))
            for screen, vp_name, w, h, opts in jobs:
                ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=True)
                page = ctx.new_page()
                page.set_default_timeout(120000)
                errs = []
                page.on('pageerror', lambda e: errs.append(str(e)))
                page.add_init_script(PRNG_JS)
                page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
                page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
                page.add_style_tag(content='#hud,#__err{display:none!important}')
                try:
                    setup_screen(page, screen, opts)
                except Exception as e:
                    print(f'[ERR] {screen}_{vp_name}: {e}')
                    manifest.append({'screen': screen, 'viewport': vp_name, 'error': str(e)})
                    ctx.close()
                    continue
                name = opts.get('_name', screen)
                path = out / f'{name}_{vp_name}.png'
                page.screenshot(path=str(path), full_page=False)
                st = page.evaluate("""() => {
                  const g = window.__game;
                  return { scene: g.scene, err: (document.getElementById('__err') || {}).textContent || '',
                           vw: window.innerWidth, vh: window.innerHeight };
                }""")
                if errs or st['err']:
                    print(f'[WARN] {name}_{vp_name} errs={errs[:2]} dom={st["err"][:120]}')
                manifest.append({'screen': screen, 'name': name, 'viewport': vp_name, 'file': path.name,
                                 'opts': {k: v for k, v in opts.items() if k != '_name'}, 'errs': errs, 'state': st})
                print(f'[ok] {name} {vp_name} -> {path.name}')
                ctx.close()
            browser.close()
    finally:
        srv.shutdown()
    (out / f'capture-manifest-{args.tag}.json').write_text(
        json.dumps({'tag': args.tag, 'root': str(root), 'shots': manifest}, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
