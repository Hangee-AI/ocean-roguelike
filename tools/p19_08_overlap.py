#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-08 同屏信息重叠检测（浏览器实跑，只读游戏状态/绘制层几何）。

在 390×844 / 1280×800 / 960×540 三视口构造「混战 + Boss 预警 + 撤离倒计时 + 摇杆」
同屏场景，渲染后调用 hud.overlapReport()，统计以下 5 类元素的几何重叠数：
  damage_numbers / boss_warning（含世界危险区与 HUD 血条/横幅）/ joystick / health_bar / evac_countdown
目标：全部为 0；输出 JSON 到 docs/handoff/P19-08/evidence/overlap-*.json。

用法：
  python3 tools/p19_08_overlap.py
  python3 tools/p19_08_overlap.py --viewports 390x844,1280x800 --out-dir docs/handoff/P19-08/evidence
"""
from __future__ import annotations
import argparse
import functools
import http.server
import json
import pathlib
import shutil
import socket
import sys
import threading
import time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / 'docs' / 'handoff' / 'P19-08' / 'evidence'

SCENE_JS = r"""
(() => {
  window.__P1908 = {
    mixed(vw, vh) {
      const g = window.__game;
      if (g.scene !== 'menu') g._toMenu();
      g.menu.showCodex = false;
      const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
      if (mi >= 0) g.menu.selectedMode = mi;
      if (g.menu.ships) {
        const si = g.menu.ships.findIndex((s) => s.id === 'sail');
        if (si >= 0) g.menu.selectedShip = si;
      }
      g._introSeen = new Set(['lagoon', 'strait', 'isles', 'abyss', 'vortex']);
      g.startRun();
      if (g._pendingStart) {
        for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(40);
        g._pendingStart = false;
        g._startRunNow();
      }
      g.running = false;
      g._openingCard = false;
      if (g.levelup && g.levelup.active) g.levelup.close();
      if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
      g.fade = 0;
      g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null;

      const p = g.players[0];
      const s = p.ship;
      s.x = 1600; s.y = 1200; s.vx = 0; s.vy = 0; s.angle = 0;
      g.camera.x = s.x - g.camera.viewW / 2;
      g.camera.y = s.y - g.camera.viewH / 2;
      g.camera.shake = 0; g.camera.kickX = 0; g.camera.kickY = 0;
      g.sea.time = 4.2;

      // 武器/构筑：让血条/构筑条/友好区/护盾状态都出现
      p.weapons.broadside = 3; if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
      p.weapons.mine = 3; if (p.mine && p.mine.setLevel) p.mine.setLevel(3);
      p.weapons.frost = 2; if (p.frost && p.frost.setLevel) p.frost.setLevel(2);
      p.weapons.beacon = 2; if (p.beacon && p.beacon.setLevel) p.beacon.setLevel(2);
      p.weapons.lantern = 2; if (p.lantern && p.lantern.setLevel) p.lantern.setLevel(2);
      p.weapons.lightning = 2; if (p.lightning && p.lightning.setLevel) p.lightning.setLevel(2);
      p.mine.mines.length = 0;
      p.mine.mines.push({ x: s.x + 140, y: s.y + 95, r: 130, dmg: 10, age: 2, arm: 0.5, t: 8, seed: 1.2, detonate: false, flash: 0 });
      p.mine.mines.push({ x: s.x - 150, y: s.y - 90, r: 120, dmg: 10, age: 2, arm: 0.5, t: 8, seed: 0.4, detonate: false, flash: 0 });

      // 5 个关键状态同时出现（减速/中毒/护免/护盾/低血）
      s.hp = s.maxHp * 0.24;
      s.invincible = 1.2;
      s.poison = 2.6; s.poisonDps = 1;
      s.shock = 1.4;
      s.inFog = true;
      p.buffs.light = 4;
      p.buffs.raft = 3;

      // 混战鱼群
      g.fishSchool.fishes.length = 0;
      const kinds = ['common', 'swift', 'puffer', 'eel', 'poison', 'armored', 'herring', 'anchovy'];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + 0.3;
        const rr = 80 + (i % 4) * 38;
        const f = g.fishSchool._makeKind(
          s.x + Math.cos(a) * rr * 1.45, s.y + Math.sin(a) * rr * 0.9,
          kinds[i % kinds.length], 4,
        );
        f.angle = a + Math.PI; f.puff = (i % 3) * 0.4;
        if (i % 4 === 0) f.slowT = 1.2;
        if (i % 5 === 0) f.burnT = 1.2;
        g.fishSchool.fishes.push(f);
      }

      // Boss 预警：焚村海妖火圈（世界危险区）+ 横幅 + 血条
      const b = g.boss;
      b.active = true; b.done = false; b.killed = false;
      b.type = 'village'; b.archetype = 'pyre';
      b.spawnT = 1; b.state = 'telegraph'; b.attack = 'fire';
      b.timer = 0.65; b.telegraphDur = 1.2; b.moveLabelT = 0.5;
      b.x = s.x + 230; b.y = s.y - 150;
      b.fireAt = [
        { x: s.x + 95, y: s.y - 60 },
        { x: s.x - 110, y: s.y + 130 },
        { x: s.x + 210, y: s.y + 70 },
      ];
      b.fires = [{ x: s.x + 270, y: s.y + 160, r: 110, t: 3, max: 3 }];

      // 撤离倒计时
      g.director.time = 171.4;
      g.evacuating = true;

      // 激活摇杆（典型左下拇指区）
      const ch = g.input.channels[0];
      ch.active = true; ch.touchId = 9;
      ch.originX = 104; ch.originY = vh - 158;
      ch.knobX = 136; ch.knobY = vh - 176;
      ch.dx = 0.7; ch.dy = -0.4; ch.mag = 0.8;

      // 预警横幅 + 击杀流
      g.hud.banner = null;
      g.hud.onEvent({ type: 'banner', text: '焚村海妖现身 · 火圈预警', color: '#b4655a', long: true });
      if (g.hud.banner) { g.hud.banner.t = 2.0; g.hud.banner.dur = 2.6; }
      g.hud.feed.length = 0;
      for (let i = 0; i < 4; i++) {
        g.hud.feed.push({ text: `鱼群 +${i + 1}`, color: 'rgba(198,230,236,0.86)', t: 1.2, life: 1.7 });
      }

      // 伤害数字：覆盖屏幕中心/四角/摇杆/HUD/Boss 预警区域，验证避让
      g.hud.floaters.length = 0; g.hud.impacts.length = 0;
      const zoom = g.camera.zoom || 1;
      const toW = (sx, sy) => ({ x: g.camera.x + sx / zoom, y: g.camera.y + sy / zoom });
      const spots = [
        [vw * 0.5, vh * 0.5], [vw * 0.5 + 30, vh * 0.5 - 20],
        [vw * 0.26, vh * 0.42], [vw * 0.72, vh * 0.48], [vw * 0.58, vh * 0.62],
        [vw * 0.42, vh * 0.56], [vw * 0.5, 24], [vw * 0.5, 60],
        [40, 30], [80, 70], [vw - 60, 40], [vw - 90, 110],
        [104, vh - 158], [130, vh - 180], [vw * 0.5, vh * 0.4],
        [vw * 0.66, vh * 0.44], [vw * 0.34, vh * 0.58], [vw * 0.6, vh * 0.55],
        [vw * 0.2, vh * 0.3], [vw * 0.8, vh * 0.35],
      ];
      const dmgs = [14, 18, 22, 26, 33, 36, 41, 45, 52, 58, 63, 68];
      for (let i = 0; i < spots.length; i++) {
        const w = toW(spots[i][0], spots[i][1]);
        g.hud.onEvent({
          type: 'hit', x: w.x, y: w.y,
          damage: dmgs[i % dmgs.length], src: ['cannon', 'lightning', 'fire', 'mine'][i % 4],
          crit: i === 4,
        });
      }
      g.hud.onEvent({ type: 'shipHit', x: s.x, y: s.y - 40, damage: 12 });
      g.hud.time = 10;
      for (const f of g.hud.floaters) f.bornAt = 9.9;
      g.hud.skillPulse = 1.2;

      g.render();
      const ex = g.hudExtra(p);
      const avoid = g._collectHudAvoid(g.camera, g.viewW, g.viewH, ex);
      const report = g.hud.overlapReport(g.ctx, g.camera, g.viewW, g.viewH, s, ex, { avoid });
      return {
        viewport: { w: vw, h: vh },
        game: { viewW: g.viewW, viewH: g.viewH },
        seed: g.seed,
        scene: 'mixed-battle + boss-fire-telegraph + evac + active-joystick + 5-status',
        report,
      };
    },
  };
})();
"""


def start_server():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    class QuietServer(http.server.ThreadingHTTPServer):
        def handle_error(self, request, client_address):
            pass

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    handler = functools.partial(Quiet, directory=str(ROOT))
    srv = QuietServer(('127.0.0.1', port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{port}'


def chrome_path():
    cands = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
             '/usr/bin/chromium', '/usr/bin/chromium-browser']
    import os
    for env in ('PW_CHROME', 'CHROME_PATH'):
        v = os.environ.get(env)
        if v and pathlib.Path(v).is_file():
            cands.insert(0, v)
    for name in ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'):
        p = shutil.which(name)
        if p and 'trae-browser' not in p and 'trae-browser' not in str(pathlib.Path(p).resolve()):
            cands.append(p)
    for p in cands:
        if pathlib.Path(p).is_file():
            return p
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--viewports', default='390x844,1280x800,960x540')
    ap.add_argument('--out-dir', default=str(DEFAULT_OUT))
    args = ap.parse_args()
    out_dir = pathlib.Path(args.out_dir)
    if not out_dir.is_absolute():
        out_dir = ROOT / out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    viewports = []
    for part in args.viewports.split(','):
        w, h = part.lower().split('x')
        viewports.append((int(w), int(h)))
    srv, base = start_server()
    summary = {'script': 'tools/p19_08_overlap.py', 'time': time.strftime('%Y-%m-%d %H:%M:%S'),
               'target_overlap': 0, 'viewports': {}, 'pass': True}
    try:
        with sync_playwright() as pw:
            kw = {'headless': True, 'args': ['--no-sandbox', '--use-gl=swiftshader']}
            cp = chrome_path()
            if cp:
                kw['executable_path'] = cp
            br = pw.chromium.launch(**kw)
            try:
                for vw, vh in viewports:
                    ctx = br.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=1)
                    page = ctx.new_page()
                    errs = []
                    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
                    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
                    page.on('response', lambda r: errs.append(f'http {r.status}: {r.url}') if r.status >= 400 else None)
                    page.goto(f'{base}/preview.html?seed=scan2&tlm=off', wait_until='load')
                    page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
                    page.wait_for_timeout(250)
                    page.evaluate(SCENE_JS)
                    res = page.evaluate('([w,h]) => window.__P1908.mixed(w,h)', [vw, vh])
                    rep = res['report']
                    rep['errors'] = errs
                    rep['pass'] = rep.get('overlapCount', -1) == 0 and not errs
                    key = f'{vw}x{vh}'
                    summary['viewports'][key] = rep
                    if not rep['pass']:
                        summary['pass'] = False
                    (out_dir / f'overlap-{key}.json').write_text(
                        json.dumps({**res, 'errors': errs, 'pass': rep['pass']}, ensure_ascii=False, indent=2),
                        encoding='utf-8')
                    print(f'[{key}] overlap={rep["overlapCount"]} drawn={rep["damageNumbersDrawn"]}/{rep["damageNumbersActive"]} '
                          f'pairs={rep["byPair"]} errs={len(errs)} pass={rep["pass"]}', flush=True)
                    ctx.close()
            finally:
                br.close()
    finally:
        srv.shutdown()
    (out_dir / 'overlap-summary.json').write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    print('OVERLAP CHECK:', 'PASS' if summary['pass'] else 'FAIL')
    print('summary:', out_dir / 'overlap-summary.json')
    return 0 if summary['pass'] else 1


if __name__ == '__main__':
    sys.exit(main())
