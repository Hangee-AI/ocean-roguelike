#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-12 局内画面验收：5 张海图 × 1280x720 / 320x568 封面级战斗截图（真实游戏状态渲染）。"""
import argparse, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import p21_capture as cap
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
STYLES = ['lagoon', 'strait', 'isles', 'abyss', 'vortex']
VPS = [('1280x720', 1280, 720), ('320x568', 320, 568)]

SET_STYLE = r"""
(style) => {
  const g = window.__game;
  g._worldStyle = style;
  g._initWorld();
  if (!g._worldReady) {
    for (let i = 0; i < 400 && !g._worldReady; i++) { if (g._pumpBake) g._pumpBake(200); else break; }
  }
  g.scene = 'menu';
  g.menu._closeModals && g.menu._closeModals();
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(100);
    g._pendingStart = false;
    g._startRunNow();
  }
  g.running = false;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.sound.update = () => {}; g.sound.play = () => {};
  window.__seedRandom(0xC0FFEE);
  const p = g.players[0];
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  Object.assign(p.weapons, { broadside: 3, sail: 1, lightning: 2, lantern: 2, compass: 1, net: 1 });
  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
  if (p.lightning && p.lightning.setLevel) p.lightning.setLevel(2);
  if (p.lantern && p.lantern.setLevel) p.lantern.setLevel(2);
  p.pendingLevels = 0; g._pendingLevels = 0;
  g._openingCard = true;
  g.director.time = 12;
  p.ship.maxHp = 99999; p.ship.hp = 99999; p.ship.invincible = 0;
  for (let i = 0; i < 80; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 0;
    g.update(1 / 30);
  }
  // 站到该图签名地貌旁
  const m = g.mapGen.map, fx = m.fx || {};
  let anchor = null, offX = 0, offY = 0;
  if (style === 'lagoon' && fx.gardens && fx.gardens.length) anchor = fx.gardens[0];
  else if (style === 'strait' && fx.floes && fx.floes.length) anchor = fx.floes[0];
  else if (style === 'isles' && fx.village) anchor = fx.village;
  else if (style === 'abyss' && fx.wrecks && fx.wrecks.length) anchor = fx.wrecks[0];
  else if (style === 'vortex' && fx.trench) { anchor = fx.trench; offX = (fx.trench.r1 || 480) * 0.66; }
  const s = p.ship;
  if (anchor) { s.x = anchor.x + offX; s.y = anchor.y + offY; }
  g.camera.x = s.x - g.camera.viewW / 2;
  g.camera.y = s.y - g.camera.viewH / 2;
  // 让鱼群涌入镜头（真实 spawn + update）
  for (let k = 0; k < 3; k++) g.fishSchool._spawnBurst(g.camera, g.viewW, g.viewH, 1);
  for (let i = 0; i < 26; i++) {
    if (g.levelup && g.levelup.active) g._pickChoice(0);
    p.ship.invincible = 0; p.ship.hp = 99999;
    g.update(1 / 30);
  }
  // —— 封面构图：只移动位置/姿态，不改数值、不改鱼种表；真实渲染管线 ——
  const distToShip = (f) => Math.hypot(f.x - s.x, f.y - s.y);
  const fish = g.fishSchool.fishes.filter((f) => !f.dead);
  // 1) 把船周 132px 内的鱼挪到前上方 150–230px 包围弧，保证玩家船轮廓完整可读
  let placed = 0;
  for (const f of fish) {
    if (distToShip(f) < 132) {
      const a = -2.45 + placed * 0.34;
      const rr = 152 + (placed % 3) * 26;
      f.x = s.x + Math.cos(a) * rr;
      f.y = s.y + Math.sin(a) * rr;
      f.angle = Math.atan2(s.y - f.y, s.x - f.x);
      placed++;
    }
  }
  // 2) 取离船最近的 9 条鱼排到前上方弧线，保证镜头里敌人数量和分组可读
  const near = fish.slice().sort((a, b) => distToShip(a) - distToShip(b)).slice(0, 9);
  near.forEach((f, i) => {
    const a = -2.35 + i * 0.20 + (i % 2) * 0.06;
    const rr = 160 + (i % 3) * 28;
    f.x = s.x + Math.cos(a) * rr;
    f.y = s.y + Math.sin(a) * rr;
    f.angle = Math.atan2(s.y - f.y, s.x - f.x);
  });
  // 3) 右前方放一只正在蓄力的裂礁鱼（细线冲撞道预警），左前方放一只电鳗（蓄电）
  const rf = g.fishSchool._makeKind(s.x + 188, s.y - 112, 'rammer', 1);
  rf.rushWindup = 0.24; rf.rushAng = Math.atan2(s.y - rf.y, s.x - rf.x) + 0.18; rf.tel = 0.7;
  g.fishSchool.fishes.push(rf);
  const ef = g.fishSchool._makeKind(s.x - 196, s.y - 92, 'eel', 1);
  ef.zapCharge = 0.20; ef.zapAng = Math.atan2(s.y - ef.y, s.x - ef.x); ef.pulse = 0.55; ef.tel = 0.6;
  g.fishSchool.fishes.push(ef);
  // 4) 敌方弹幕样例：真实 enemyBullet 绘制，距船 70–110px 处可读
  const EB = { boltSpeed: 240, boltRadius: 6, boltLife: 2.4, boltDamage: 1, boltShock: 0 };
  const INK = { speed: 190, radius: 7, life: 2.4, damage: 1, puddleRadius: 60, puddleTime: 2, puddleDrag: 0.5 };
  for (let i = 0; i < 2; i++) {
    const ang = Math.atan2(s.y - rf.y, s.x - rf.x) + (i - 0.5) * 0.5;
    g.fishSchool._spawnInk(rf, ang, INK);
  }
  for (let i = 0; i < 3; i++) {
    const ang = Math.atan2(s.y - ef.y, s.x - ef.x) + (i - 1) * 0.28;
    g.fishSchool._spawnBolt(ef, ang, EB, []);
  }
  for (const b of g.fishSchool.projectiles) { b.x -= b.vx * 0.15; b.y -= b.vy * 0.15; }
  g.camera.zoom = 1.18;
  g.camera.viewW = g.viewW / 1.18;
  g.camera.viewH = g.viewH / 1.18;
  g.camera.x = s.x - g.camera.viewW / 2;
  g.camera.y = s.y - g.camera.viewH / 2;
  g.camera.shake = 0; g.camera.kickX = 0; g.camera.kickY = 0;
  g.director.time = 40;
  if (g.hud) { g.hud.banner = null; g.hud.intro = null; g.hud.hideBanner = true; g.hud._cine = null; }
  p.ship.invincible = 0; p.ship.hp = 99999;
  g.fade = 0;
  g.render(); g.render();
  return { style: g.mapGen.map.styleId, fish: g.fishSchool.fishes.filter(f => !f.dead).length,
           proj: g.fishSchool.projectiles.length, bullets: p.cannon.bullets.length, time: g.director.time };
}
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='/tmp/p21_12')
    ap.add_argument('--root', default=str(ROOT))
    args = ap.parse_args()
    out = pathlib.Path(args.out).resolve(); out.mkdir(parents=True, exist_ok=True)
    srv, base = cap.start_server(pathlib.Path(args.root).resolve())
    manifest = []
    try:
        with sync_playwright() as pw:
            b = cap.launch(pw)
            for style in STYLES:
                for vp_name, w, h in VPS:
                    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=True)
                    page = ctx.new_page()
                    page.set_default_timeout(120000)
                    errs = []
                    page.on('pageerror', lambda e: errs.append(str(e)))
                    page.add_init_script(cap.PRNG_JS)
                    page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
                    page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
                    page.evaluate(cap.PREP)
                    page.add_style_tag(content='#hud,#__err{display:none!important}')
                    st = page.evaluate(SET_STYLE, style)
                    page.wait_for_timeout(60)
                    path = out / f'battle_{style}_{vp_name}.png'
                    page.screenshot(path=str(path))
                    dom = page.evaluate("() => (document.getElementById('__err') || {}).textContent || ''")
                    manifest.append({'style': style, 'viewport': vp_name, 'file': path.name, 'state': st, 'errs': errs, 'dom': dom[:200]})
                    print(f'[ok] {style} {vp_name} fish={st["fish"]} proj={st["proj"]} bullets={st["bullets"]} errs={len(errs)}')
                    ctx.close()
            b.close()
    finally:
        srv.shutdown()
    (out / 'capture-manifest-12.json').write_text(json.dumps({'shots': manifest}, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
