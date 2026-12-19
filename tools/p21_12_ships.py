#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-12 v1.1：5 船 × 3 阶 局内旧完整船体模型回归矩阵（真实 ship.render） + 同屏双人识别截图。"""
import pathlib, sys, json
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import p21_capture as cap
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs/review/p21/12'
SHIPS = [
    ('sail', '帆船'), ('ram', '撞角船'), ('lantern', '灯船'),
    ('ship_icebreaker', '破冰号'), ('ship_fisher', '渔火号'),
]
STAGES = [1, 2, 3]

SET_SHIP = r"""
([shipId, stage]) => {
  const g = window.__game;
  if (!g._worldReady) return { err: 'not ready' };
  g.scene = 'menu'; g.menu._closeModals && g.menu._closeModals();
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === shipId);
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.sound.update = () => {}; g.sound.play = () => {};
  const p = g.players[0];
  const sinfo = (g.menu.ships || []).find((s) => s.id === shipId);
  if (sinfo) {
    p.ship.shipId = sinfo.id;
    p.ship.shipType = sinfo.mark || sinfo.id;
    p.ship.artHullId = sinfo.art;
  }
  p.ship.setStage(stage, { silent: true });
  p.ship.x = g.mapGen.map.center.x; p.ship.y = g.mapGen.map.center.y;
  p.ship.vx = 0; p.ship.vy = 0; p.ship.angle = -Math.PI / 2;
  p.ship.hp = p.ship.maxHp = 99999; p.ship.invincible = 0; p.ship.hurt = 0;
  if (g.fishSchool) { g.fishSchool.fishes.length = 0; g.fishSchool.projectiles.length = 0; g.fishSchool.zones.length = 0; }
  if (g.boss) g.boss.active = false;
  g.director.time = 0;
  g.camera.zoom = 1.9;
  g.camera.viewW = g.viewW / 1.9;
  g.camera.viewH = g.viewH / 1.9;
  g.camera.x = p.ship.x - g.camera.viewW / 2;
  g.camera.y = p.ship.y - g.camera.viewH / 2;
  g.camera.shake = 0;
  if (g.hud) { g.hud.intro = null; g.hud.banner = null; }
  g.render(); g.render();
  return { players: g.players.length, stage: p.ship.stage, scale: p.ship.stageScale,
           art: p.ship.artHullId || p.ship.art, w: g.viewW, h: g.viewH };
}
"""

SET_COOP = r"""
() => {
  const g = window.__game;
  g.scene = 'menu'; g.menu._closeModals && g.menu._closeModals();
  const mi = g.menu.modes.findIndex((m) => m.id === 'coop');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
  g.running = false; g.fade = 0; g.sound.update = () => {}; g.sound.play = () => {};
  if (g.levelup && g.levelup._hardClose) g.levelup._hardClose();
  g._openingCard = true; g._pendingLevels = 0; g.players.forEach((p) => { p.pendingLevels = 0; });
  const p0 = g.players[0];
  if (g.players.length > 1) {
    const p1 = g.players[1];
    p1.id = 1;
    p1.ship.x = p0.ship.x + 150; p1.ship.y = p0.ship.y + 30;
    p0.ship.x -= 90; p0.ship.y -= 20;
    p1.ship.hp = p1.ship.maxHp = 99999;
  }
  if (g.fishSchool) { g.fishSchool.fishes.length = 0; g.fishSchool.projectiles.length = 0; }
  g.director.time = 12;
  for (let i = 0; i < 8; i++) { if (g.levelup && g.levelup.active) g.levelup._hardClose(); g.update(1 / 30); }
  g.camera.zoom = 1.3;
  g.camera.viewW = g.viewW / 1.3; g.camera.viewH = g.viewH / 1.3;
  const p0b = g.players[0];
  g.camera.x = p0b.ship.x + (g.players.length > 1 ? 30 : 0) - g.camera.viewW / 2;
  g.camera.y = p0b.ship.y - g.camera.viewH / 2;
  g.camera.shake = 0;
  if (g.hud) { g.hud.intro = null; g.hud.banner = null; g.hud.hideBanner = true; }
  g.render(); g.render();
  return { players: g.players.length, ids: g.players.map((p) => p.id) };
}
"""


def main():
    srv, base = cap.start_server(ROOT)
    manifest = {}
    try:
        with sync_playwright() as pw:
            b = cap.launch(pw)
            ctx = b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
            page = ctx.new_page(); page.set_default_timeout(120000)
            page.add_init_script(cap.PRNG_JS)
            page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
            page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
            page.evaluate(cap.PREP)
            page.add_style_tag(content='#hud,#__err{display:none!important}')
            cells = []
            for sid, sname in SHIPS:
                row = []
                for st in STAGES:
                    info = page.evaluate(SET_SHIP, [sid, st])
                    page.wait_for_timeout(40)
                    p = OUT / f'_cell_{sid}_{st}.png'
                    page.screenshot(path=str(p))
                    row.append(p)
                    print('ship', sid, st, info)
                cells.append((sname, row))
            ctx.close()
            # 同屏双人
            ctx2 = b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
            pg2 = ctx2.new_page(); pg2.set_default_timeout(120000)
            pg2.add_init_script(cap.PRNG_JS)
            pg2.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
            pg2.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
            pg2.evaluate(cap.PREP)
            pg2.add_style_tag(content='#hud,#__err{display:none!important}')
            ci = pg2.evaluate(SET_COOP)
            pg2.wait_for_timeout(60)
            pg2.screenshot(path=str(OUT / 'coop_1280x720.png'))
            manifest['coop'] = ci
            ctx2.close()
            b.close()
    finally:
        srv.shutdown()

    # 拼 5×3 矩阵（每格裁中心 300×420 后缩放到 210×294）
    font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 18)
    cw, ch = 210, 294
    sheet = Image.new('RGB', (80 + 3 * (cw + 12) + 12, 40 + 5 * (ch + 16) + 12), (4, 14, 17))
    d = ImageDraw.Draw(sheet)
    d.text((90, 10), 'P21-12 v1.1 局内旧完整船体模型回归 · 5 船 × 3 阶（真实 ship.render）', font=font, fill=(240, 230, 210))
    for r, (sname, row) in enumerate(cells):
        y = 40 + r * (ch + 16)
        d.text((8, y + ch // 2), sname, font=font, fill=(217, 164, 65))
        for c, p in enumerate(row):
            im = Image.open(p).convert('RGB')
            w, h = im.size
            crop = im.crop((w // 2 - 190, h // 2 - 260, w // 2 + 190, h // 2 + 260)).resize((cw, ch), Image.LANCZOS)
            x = 80 + c * (cw + 12)
            sheet.paste(crop, (x, y))
            d.text((x + 6, y + 4), f'{c + 1} 阶', font=font, fill=(240, 230, 210))
            p.unlink(missing_ok=True)
    sheet.save(OUT / 'ship-models-5x3.png', optimize=True)
    (OUT / 'ship-models-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print('sheet done')


if __name__ == '__main__':
    main()
