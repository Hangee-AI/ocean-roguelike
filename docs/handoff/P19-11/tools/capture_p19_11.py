#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-11 v4 可玩包 5 段截图：menu / levelup / codex(含已退役徽标) / first-evolve / result × 三视口。
直接打开解压后的包内单文件 HTML（file://，离线）。
"""
import argparse, base64, json, pathlib
from playwright.sync_api import sync_playwright

CHROME = "/opt/google/chrome/chrome"
VIEWPORTS = [(320, 568), (390, 844), (1280, 720)]
SCENES = ["menu", "levelup", "codex", "first-evolve", "result"]

HELPER = r"""
(() => {
  const G = () => window.__game;
  function waitPump(g) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(40); }
  function startRun(style, seed) {
    const g = G();
    g._worldStyle = style; g.seed = seed || 'p19shot';
    g._worldReady = false; g._bake = null; g._wtJob = null;
    g._ensureWorld(); waitPump(g);
    g.menu.showCodex = false; g.menu.showModes = false; g.menu.showSettings = false;
    const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
    if (mi >= 0) g.menu.selectedMode = mi;
    const si = g.menu.ships.findIndex((s) => s.id === 'sail');
    if (si >= 0) g.menu.selectedShip = si;
    g._introSeen = new Set(['lagoon','strait','isles','abyss','vortex']);
    g.startRun();
    if (g._pendingStart) { waitPump(g); g._pendingStart = false; g._startRunNow(); }
    g._openingCard = true;
    if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
    const p = g.players[0];
    p.ship.invincible = 9999;
    return p;
  }
  function nearCombat(g, p, n = 7) {
    const fs = (g.fishSchool && g.fishSchool.fishes) || [];
    for (let i = 0; i < Math.min(n, fs.length); i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      fs[i].x = p.ship.x + Math.cos(a) * (70 + (i % 3) * 26);
      fs[i].y = p.ship.y + Math.sin(a) * (58 + (i % 2) * 20);
    }
  }
  function step(g, p, n, dt = 1 / 60) {
    for (let i = 0; i < n; i++) { g.update(dt); if (p) p.ship.invincible = 999; }
  }
  window.__P19 = {
    setup(kind) {
      const g = G();
      if (kind === 'menu') {
        if (g.scene !== 'menu' && g._toMenu) g._toMenu();
        g.running = false;
        for (let i = 0; i < 30; i++) if (g.menu) g.menu.update(1 / 30);
        g.render();
        return { kind };
      }
      if (kind === 'codex') {
        if (g.scene !== 'menu' && g._toMenu) g._toMenu();
        g.running = false;
        const m = g.menu;
        // 旧档：已解锁活跃条目 + 退役条目，图鉴显示「旧船坞」与「已退役」徽标
        m.career = { v: 5, runs: 8, wins: 4, seenAll: true, seenW: [], seenE: [], recent: [] };
        if (m.archive && m.archive.data) {
          m.archive.data.evolutions = Object.assign({}, m.archive.data.evolutions, {
            '深渊诱灯': 1, '鲸骨巨叉': 1, '鲸群': 1,
          });
          m.archive.data.weapons = Object.assign({}, m.archive.data.weapons, {
            harpoon: 1, draught: 1,
          });
          m.archive.data.items = Object.assign({}, m.archive.data.items, { sonar: 1 });
        }
        m._closeModals(); m.showCodex = true; m.codexTab = 3;
        g.render();
        return { kind, tab: m.codexTab };
      }
      const p0 = startRun('lagoon', 'p19shot');
      step(g, p0, 6);
      if (kind === 'levelup') {
        p0.ship.setStage(2, { silent: true });
        p0.weapons.broadside = 2; if (p0.cannon) p0.cannon.setLevel(2);
        p0.weapons.sail = 2; p0.weapons.lightning = 1; p0.weapons.compass = 1;
        p0.level = 5; p0.pendingLevels = 2; g._pendingLevels = 2;
        g._openChoices(p0);
        for (let i = 0; i < 8; i++) g.update(1 / 60);
        return { kind, active: !!(g.levelup && g.levelup.active), choices: (g.levelup && g.levelup.choices || []).map(c => c.title || c.id) };
      }
      if (kind === 'first-evolve') {
        p0.ship.setStage(2, { silent: true });
        p0.weapons.broadside = 5; if (p0.cannon) p0.cannon.setLevel(5);
        p0.weapons.sail = 3;
        g.director.time = 89.5;
        nearCombat(g, p0, 6);
        step(g, p0, 12);
        if (g.levelup && g.levelup.active) g.levelup.close();
        g._evolve(p0, 'broadside');
        for (let i = 0; i < 62; i++) { g.update(1 / 60); p0.ship.invincible = 999; }
        return { kind, evolved: !!(p0.cannon && p0.cannon.evolved) };
      }
      if (kind === 'result') {
        p0.kills = 128; p0.level = 9; p0.weapons.broadside = 5; p0.weapons.sail = 5;
        if (g.levelup && g.levelup.active) g.levelup.close();
        g.director.totalKills = 128; g.director.level = 9; g.director.time = 180;
        g._firstEvoAt = 90.2; g._levelMarks = [18.1, 38.5, 62.0, 89.8];
        g._pending = null;
        if (!g.finished) g._finishRun(true);
        for (let i = 0; i < 20; i++) g.update(1 / 60);
        return { kind, scene: g.scene, result: !!(g.result && g.result.active) };
      }
      return { kind };
    },
    shot() {
      const g = G();
      g.render();
      return { png: g.canvas.toDataURL('image/png'), scene: g.scene, err: (document.getElementById('__err') || {}).textContent || '' };
    }
  };
})()
"""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--html', required=True)
    ap.add_argument('--out-dir', required=True)
    ap.add_argument('--version', default='local')
    args = ap.parse_args()
    html = pathlib.Path(args.html).resolve()
    url = html.as_uri() + '?seed=p19shot&tlm=off'
    out_dir = pathlib.Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    ver = args.version[:7]
    manifest = {'version': args.version, 'html': str(html), 'items': {}}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, headless=True)
        for (w, h) in VIEWPORTS:
            for scene in SCENES:
                ctx = browser.new_context(viewport={'width': w, 'height': h})
                page = ctx.new_page()
                page.set_default_timeout(120000)
                errs = []
                page.on('pageerror', lambda e: errs.append(('pageerror', str(e))))
                page.on('console', lambda m: errs.append(('console', m.text)) if m.type == 'error' else None)
                page.on('requestfailed', lambda r: errs.append(('reqfail', r.url[:120])))
                page.goto(url, wait_until='load')
                page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
                page.evaluate("window.__game.running = false; if (window.__game.images && window.__game.images.ensureIcons) window.__game.images.ensureIcons()")
                page.wait_for_timeout(1200)
                page.evaluate(HELPER)
                info = page.evaluate("(k) => window.__P19.setup(k)", scene)
                shot = page.evaluate("window.__P19.shot()")
                png = base64.b64decode(shot['png'].split(',', 1)[1])
                fname = f"P19-11_{ver}_{scene}_{w}x{h}.png"
                (out_dir / fname).write_bytes(png)
                manifest['items'][f"{scene}@{w}x{h}"] = {
                    'file': fname, 'w': w, 'h': h, 'info': info, 'scene': shot['scene'],
                    'errOverlay': shot['err'][:300], 'errs': errs[:5], 'bytes': len(png),
                }
                print(f"{scene} {w}x{h}: {info} -> {fname} ({len(png)//1024}KB) errs={len(errs)}")
                ctx.close()
        browser.close()
    (out_dir / 'screenshots-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')

if __name__ == '__main__':
    main()
