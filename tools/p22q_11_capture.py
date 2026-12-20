#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21 美术/UI 验收截图采集（浏览器实跑，不改玩法；只读状态后 render 截图）。

用法：
  python3 tools/p21_capture.py --set 11 --out docs/review/p21/11/screens
  python3 tools/p21_capture.py --set 13 --out docs/review/p21/13/screens
  python3 tools/p21_capture.py --set 12 --out docs/review/p21/12/shots
  python3 tools/p21_capture.py --set all --out /tmp/p21shots
支持 --root / --viewport 过滤。
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import socket
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]

VPS_DESKTOP = [('1280x720', 1280, 720), ('960x540', 960, 540)]
VPS_PHONE = [('844x390', 844, 390)]
VP_ALL = VPS_DESKTOP + VPS_PHONE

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
() => {
  window.__seedRandom(0xA11CE);
  const g = window.__game;
  if (g.scene === 'world') g._toMenu();
  g.menu._closeModals && g.menu._closeModals();
  g.menu.showCodex = false;
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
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
  return { scene: g.scene, ready: g._worldReady };
}
"""

SET_LOADOUT = r"""
() => {
  window.__seedRandom(0xB0A7);
  const g = window.__game, p = g.players[0];
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  Object.assign(p.weapons, {
    broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, net: 1,
    tide: 1, charge: 2, ram: 1,
  });
  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
  for (const k of ['lightning', 'lantern', 'charge']) {
    if (p[k] && p[k].setLevel) p[k].setLevel(2);
  }
  p.pendingLevels = 0; g._pendingLevels = 0;
  g._openingCard = true;
  g.director.time = 12;
  for (let i = 0; i < 90; i++) g.update(1 / 30);
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.sea.time = 2.5;
  if (g.sea._refreshWind) g.sea._refreshWind(2.5);
  if (g.seaLife) g.seaLife.time = 1.25;
  if (g.vfx) g.vfx.clear();
  if (g.fx) g.fx.clear();
  if (g.hud) { g.hud.intro = null; g.hud.hideBanner = true; g.hud._cine = null; g.hud.time = 0; }
  p.ship.maxHp = 99999; p.ship.hp = 99999; p.ship.invincible = 0;
  return { t: g.director.time, hp: p.ship.hp };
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


def setup_screen(page, screen: str, vp):
    page.evaluate(PREP)
    if screen == 'menu':
        page.evaluate("""(vp) => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals();
          g.menu.showShipyard = false; g.menu.showCodex = false; g.menu.showMore = false;
          g.menu.time = 4; g.menu.bg._artAt = 0;
          g.render(); g.render();
        }""", vp)
    elif screen == 'more':
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals('showMore');
          g.menu.showMore = true; g.menu._layoutMore();
          g.menu.time = 4; g.menu.bg._artAt = 0;
          g.render(); g.render();
        }""")
    elif screen == 'prep':
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals();
          g.menu.time = 4; g.menu.bg._artAt = 0;
          g.menu.openPrep({ from: 'menu' });
          g.render(); g.render();
        }""")
    elif screen == 'feedback':
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals('showSettings');
          g.menu.showSettings = true; g.menu.showFeedback = true;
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
        page.evaluate("""() => {
          const g = window.__game;
          g.scene = 'menu';
          g.menu._closeModals && g.menu._closeModals();
          g.menu._openShipViewer();
          g.menu.time = 4; g.menu.bg._artAt = 0;
          g.render(); g.render();
        }""")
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
    elif screen in ('battle', 'boss', 'pause', 'levelup', 'result', 'contract'):
        page.evaluate(START_RUN)
        page.evaluate(SET_LOADOUT)
        if screen == 'boss':
            page.evaluate("""() => {
              const g = window.__game, p = g.players[0];
              const at = 140;
              g.director.time = at + 1.5;
              for (let i = 0; i < 90; i++) g.update(1 / 30);
              g.fade = 0; g.slowmo = 0; g.hitstop = 0;
              if (g.hud) { g.hud.intro = null; g.hud.bossIntro = null; g.hud.banner = null; g.hud.hideBanner = true; }
              p.ship.maxHp = 99999; p.ship.hp = 70000; p.ship.invincible = 0;
              const b = g.boss;
              if (b) {
                if (b.hp !== undefined) b.hp = b.maxHp * 0.62;
                g.camera.zoom = 1.0;
                g.camera.viewW = g.viewW; g.camera.viewH = g.viewH;
                g.camera.x = (b.x || p.ship.x) - g.viewW / 2;
                g.camera.y = (b.y || p.ship.y) - g.viewH / 2;
              }
              g.render(); g.render();
            }""")
        elif screen == 'battle':
            page.evaluate("""() => {
              const g = window.__game, p = g.players[0];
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
              if (g.levelup && g.levelup.active) g.levelup.close();
              p.level = 12; p.pendingLevels = 1; g._pendingLevels = 1;
              g.director.time = 50;
              const choices = [
                { kind: 'lightning', id: 'lightning', title: '引雷桅杆', desc: '连锁落雷 · 命中湿身传导', level: 'Lv2 → Lv3', rarity: 'numeric' },
                { kind: 'frost', id: 'frost', title: '寒潮领域', desc: '贴身减速 · 冻结易伤', level: 'Lv2 → Lv3', rarity: 'numeric' },
                { kind: 'broadside', id: 'evolveBroadside', title: '连环炮阵', desc: '舷炮 + 风帆进化 · 每舷五连发', level: '进化', evolve: true, icon: 'evo_broadside', rarity: 'evolve' },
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
    else:
        raise ValueError(screen)
    page.wait_for_timeout(80)
    err = page.evaluate("() => (document.getElementById('__err') || {}).textContent || ''")
    if err:
        raise RuntimeError(f'{screen} error: {err[:400]}')


SETS = {
    'p22q': {
        'menu': VP_ALL,
        'more': VP_ALL,
        'modes': VP_ALL,
        'prep': VP_ALL,
        'shipyard': VP_ALL,
        'shipviewer': VP_ALL,
        'codex': VP_ALL,
        'settings': VP_ALL,
        'feedback': VP_ALL,
        'daily': VP_ALL,
        'board': VP_ALL,
        'help': VP_ALL,
        'worldmap': VP_ALL,
        'battle': VP_ALL,
        'boss': VP_ALL,
        'levelup': VP_ALL,
        'result': VP_ALL,
        'pause': VP_ALL,
        'contract': VP_ALL,
    },
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default=str(ROOT))
    ap.add_argument('--out', default='/tmp/p21_capture')
    ap.add_argument('--set', default='11')
    ap.add_argument('--only', default='')
    ap.add_argument('--viewport', default='')
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    out = pathlib.Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    vps = SETS[args.set]
    srv, base = start_server(root)
    manifest = []
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for screen, list_vps in vps.items():
                if args.only and screen != args.only:
                    continue
                for vp_name, w, h in list_vps:
                    if args.viewport and vp_name != args.viewport:
                        continue
                    ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=True)
                    page = ctx.new_page()
                    page.set_default_timeout(120000)
                    errs = []
                    page.on('pageerror', lambda e: errs.append(str(e)))
                    page.add_init_script(PRNG_JS)
                    if vp_name == '844x390':
                        page.add_init_script("globalThis.__SAFE_AREA = { left: 44, right: 44, top: 0, bottom: 0 };")
                    page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
                    page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
                    page.add_style_tag(content='#hud,#__err{display:none!important}')
                    setup_screen(page, screen, {'width': w, 'height': h})
                    path = out / f'{screen}_{vp_name}.png'
                    page.screenshot(path=str(path), full_page=False)
                    st = page.evaluate("""() => {
                      const g = window.__game;
                      return { scene: g.scene, err: (document.getElementById('__err') || {}).textContent || '',
                               fonts: { title: document.fonts.check('700 24px "NuChao Serif"'), body: document.fonts.check('13px "NuChao Sans"') } };
                    }""")
                    if errs or st['err']:
                        print(f'[WARN] {screen}_{vp_name} errs={errs[:2]} dom={st["err"][:120]}')
                    manifest.append({'screen': screen, 'viewport': vp_name, 'file': path.name, 'errs': errs, 'state': st})
                    print(f'[ok] {screen} {vp_name} -> {path.name} ({path.stat().st_size // 1024}KB)')
                    ctx.close()
            browser.close()
    finally:
        srv.shutdown()
    (out / f'capture-manifest-{args.set}.json').write_text(
        json.dumps({'set': args.set, 'root': str(root), 'shots': manifest}, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
