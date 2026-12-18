#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-05 战斗 HUD 与局内可读性：三视口真实构建截图（新/旧同一脚本同机位）。

截图：
  {prefix}_hud_{view}.png      常规战斗：船徽/血条/等级/道具/构筑/拾取物/敌弹/玩家子弹/危险圈
  {prefix}_boss_evo_{view}.png Boss 条 + 扇形预警 + 进化标题 + 拾取物
  {prefix}_low_cb_{view}.png   低画质 + 色弱档：预警/拾取物保留，无全屏模糊压暗
  {prefix}_pause_{view}.png    升级暂停态纸签
用法：python3 capture_p20_05.py --repo <repo> --out <dir> --prefix after
"""
from __future__ import annotations
import argparse, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

VIEWS = [(1280, 720), (960, 540), (390, 844)]

START_JS = """() => {
  const g = __game;
  g.running = false;
  if (g.menu && g.menu._closeModals) g.menu._closeModals();
  if (g.menu) g.menu.selectedMode = g.menu.modes.findIndex(m => m.id === 'solo');
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  if (g.levelup) { if (g.levelup._hardClose) g.levelup._hardClose(); else if (g.levelup.active) g.levelup.close(); }
  return true;
}"""

SCENE_JS = """(opts) => {
  const g = __game, p = g.players[0], s = p.ship;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.levelup) { if (g.levelup._hardClose) g.levelup._hardClose(); else if (g.levelup.active) g.levelup.close(); }
  p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
  if (g.hud) {
    g.hud.intro = null; g.hud.hideBanner = false; g.hud.banner = null;
    g.hud.score = 7; g.hud.time = 42; g.hud.feed = []; g.hud.evo = null; g.hud.bossIntro = null;
  }
  p.items = ['recon', 'repair'];
  p.buffs.recon = 8; p.buffs.sonar = 10;
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  Object.assign(p.weapons, { broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, net: 1, frost: 2, tide: 1, charge: 2, ram: 1 });
  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
  for (const k of ['lightning','lantern','frost','charge']) if (p[k] && p[k].setLevel) p[k].setLevel(2);
  p.ship.invincible = 999;
  const m = g.mapGen.map, c = m.center;
  s.x = c.x; s.y = c.y; s.vx = 0; s.vy = 0;
  if (g.camera) {
    g.camera.zoom = opts.zoom || 1; g.camera.punchK = 0;
    const z = g.camera.zoom;
    g.camera.viewW = g.viewW / z; g.camera.viewH = g.viewH / z;
    g.camera.x = s.x - g.camera.viewW / 2; g.camera.y = s.y - g.camera.viewH / 2;
  }
  g.director.time = opts.time || 12;
  if (g.xpOrbs) {
    g.xpOrbs.length = 0;
    const vals = [1, 1, 1, 2, 5];
    for (let i = 0; i < vals.length; i++) {
      const a = -0.8 + i * 0.9;
      g.xpOrbs.push({ x: s.x + Math.cos(a) * (78 + i * 9), y: s.y + Math.sin(a) * (62 + i * 5), value: vals[i], t: 12, phase: i * 1.2 });
    }
  }
  if (g.itemNodes && g.itemNodes.length) {
    g.itemNodes[0].x = s.x - 96; g.itemNodes[0].y = s.y + 58; g.itemNodes[0].taken = false; g.itemNodes[0].fog = false;
    if (g.itemNodes[1]) { g.itemNodes[1].x = s.x + 102; g.itemNodes[1].y = s.y - 62; g.itemNodes[1].taken = false; g.itemNodes[1].fog = false; }
  }
  if (p.cannon) {
    p.cannon.bullets.length = 0;
    p.cannon.bullets.push({ x: s.x + 64, y: s.y, vx: 500, vy: 0, life: 0.4, damage: 12 });
    p.cannon.bullets.push({ x: s.x - 62, y: s.y + 12, vx: -500, vy: 60, life: 0.4, damage: 12 });
    p.cannon.bullets.push({ x: s.x + 30, y: s.y - 62, vx: 180, vy: -420, life: 0.4, damage: 12 });
  }
  if (g.fishSchool) {
    g.fishSchool.projectiles.length = 0;
    g.fishSchool.projectiles.push({ type: 'water', x: s.x + 110, y: s.y - 40, vx: -220, vy: 40, r: 8, life: 3, dmg: 8 });
    g.fishSchool.projectiles.push({ type: 'water', x: s.x - 105, y: s.y + 46, vx: 220, vy: -30, r: 8, life: 3, dmg: 8 });
    g.fishSchool.projectiles.push({ type: 'ink', x: s.x + 48, y: s.y + 118, vx: -30, vy: -160, r: 9, life: 3, dmg: 10 });
    const f = g.fishSchool.fishes.find(q => !q.dead);
    if (f) { f.kind = 'puffer'; f.x = s.x + 128; f.y = s.y + 96; f.puff = 0.78; f.radius = 22; f.wobble = 1.2; }
  }
  if (opts.boss) {
    const b = g.boss;
    if (b && b.spawn) {
      b.spawn({ x: s.x + 40, y: s.y - 210 });
      b.state = 'telegraph'; b.timer = 0.9; b.telegraphDur = 1.6; b.attack = 'sector';
      b.moveLabelT = 0.9; b.aim = 0.2; b.spawnT = 1;
    }
    if (opts.evo && g.hud) {
      g.hud.onEvent({ type: 'evolve', x: s.x, y: s.y, kind: 'broadside', playerId: 0 });
      if (g.hud.evo) g.hud.evo.t = 0.4;
    }
  }
  if (opts.low) { g.settings.data.quality = 'low'; g.settings.data.colorblind = true; g.settings.save(); }
  else { g.settings.data.quality = 'high'; g.settings.data.colorblind = false; g.settings.save(); }
  if (g.hud && g.hud.update) g.hud.update(0.01, 0.01);
  g.render();
  return { w: g.viewW, h: g.viewH, tier: g.renderTier, post: g.postfx && g.postfx.tier };
}"""


def start_server(root: pathlib.Path):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                            cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f'http://127.0.0.1:{port}/preview.html'
    for _ in range(200):
        if proc.poll() is not None:
            raise RuntimeError(f'server exit {proc.returncode}')
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200:
                    return proc, url
        except Exception:
            time.sleep(0.05)
    proc.terminate(); raise RuntimeError('server timeout')


def launch(pw):
    for cand in ('/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
    return pw.chromium.launch(headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--prefix', default='after')
    a = ap.parse_args()
    root = pathlib.Path(a.repo).resolve(); out = pathlib.Path(a.out).resolve(); out.mkdir(parents=True, exist_ok=True)
    proc, url = start_server(root)
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for (w, h) in VIEWS:
                tag = f'{w}x{h}'
                ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
                page = ctx.new_page(); errs = []
                page.on('pageerror', lambda e: errs.append(str(e)))
                page.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'WebSocket' not in m.text else None)
                page.goto(f'{url}?seed=scan0&tlm=off', wait_until='load')
                page.wait_for_function('window.__game && window.__game._worldReady', timeout=90000)
                page.evaluate(START_JS)
                # 常规战斗
                page.evaluate(SCENE_JS, {'boss': False, 'evo': False, 'low': False, 'time': 12})
                page.wait_for_timeout(120)
                page.screenshot(path=str(out / f'{a.prefix}_hud_{tag}.png'))
                # Boss + 进化
                page.evaluate(START_JS)
                page.evaluate(SCENE_JS, {'boss': True, 'evo': True, 'low': False, 'time': 170})
                page.wait_for_timeout(120)
                page.screenshot(path=str(out / f'{a.prefix}_boss_evo_{tag}.png'))
                # 低画质 + 色弱
                page.evaluate(START_JS)
                page.evaluate(SCENE_JS, {'boss': True, 'evo': False, 'low': True, 'time': 170})
                page.wait_for_timeout(120)
                page.screenshot(path=str(out / f'{a.prefix}_low_cb_{tag}.png'))
                # 升级暂停态
                page.evaluate(START_JS)
                page.evaluate("""() => {
                  const g = __game, p = g.players[0];
                  g.fade = 0; g.slowmo = 0; g.hitstop = 0; g._openingCard = true;
                  if (g.hud) { g.hud.intro = null; g.hud.banner = null; }
                  g.director.time = 30; p.pendingLevels = 2; g._pendingLevels = 2;
                  g._openChoices(p, { source: 'natural' });
                  if (g.levelup && g.levelup.active) { g.levelup.gate = 0; g.levelup.time = 2; }
                  g.render();
                }""")
                page.wait_for_timeout(120)
                page.screenshot(path=str(out / f'{a.prefix}_pause_{tag}.png'))
                if errs:
                    print(f'[{tag}] errors:', errs[:3])
                ctx.close()
            browser.close()
    finally:
        try: proc.terminate()
        except Exception: pass
    print('saved', a.prefix, 'to', out)


if __name__ == '__main__':
    main()
