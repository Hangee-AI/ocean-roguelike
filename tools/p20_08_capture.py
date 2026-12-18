#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-08 局内表现层 before/after 截图采集（浏览器实跑，不改玩法逻辑）。

产出（--out 目录下）：
  maps/{lagoon,strait,isles,abyss,vortex}.png              高画质 5 图
  maps-low/{...}.png                                       低画质 5 图
  ships/{sail,ram,lantern,icebreaker,fisher}-s{1,2,3}.png  5 船 × 3 阶
  enemies/all-enemies.png                                  12 种敌人（含精英，带字标）
  bosses/{reef,ice,village,graveyard,trench}.png           5 Boss 肖像/本体
  clarity/high-1280x720.png / low-1280x720.png             预警 + 拾取可读性对照

用法：python3 tools/p20_08_capture.py --out docs/handoff/P20-08/evidence/before
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import shutil
import socket
import threading
import time
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
MAP_SEEDS = {
    'lagoon': 'scan0',
    'strait': 'scan29',
    'isles': 'scan2',
    'abyss': 'scan1',
    'vortex': 'scan11',
}
SHIPS = ['sail', 'ram', 'lantern', 'icebreaker', 'fisher']
BOSSES = ['reef', 'ice', 'village', 'graveyard', 'trench']
BOSS_SEED = {
    'reef': 'scan0', 'ice': 'scan29', 'village': 'scan2',
    'graveyard': 'scan1', 'trench': 'scan11',
}
ENEMY_KINDS = [
    ('common', '游鱼 common'), ('swift', '梭鱼 swift'), ('armored', '铁甲 armored'), ('poison', '毒刺 poison'),
    ('puffer', '河豚 puffer'), ('eel', '电鳗 eel'), ('angler', '鮟鱇 angler'), ('herring', '鲱鱼 herring'),
    ('elite', '精英 elite'), ('rammer', '撞角鱼 rammer'), ('siphon', '虹吸鱼 siphon'), ('herald', '唤潮鱼 herald'),
]
FONT_CJK = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'

BASE_JS = r"""
const BOSSES = ['reef', 'ice', 'village', 'graveyard', 'trench'];
const ENEMY_KINDS = [
  ['common', '游鱼 common'], ['swift', '梭鱼 swift'], ['armored', '铁甲 armored'], ['poison', '毒刺 poison'],
  ['puffer', '河豚 puffer'], ['eel', '电鳗 eel'], ['angler', '鮟鱇 angler'], ['herring', '鲱鱼 herring'],
  ['elite', '精英 elite'], ['rammer', '撞角鱼 rammer'], ['siphon', '虹吸鱼 siphon'], ['herald', '唤潮鱼 herald'],
];
window.__P2008 = {
  base() {
    const g = window.__game;
    g.running = false;
    if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
    g.fade = 0;
    if (g.hud) {
      g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.banner = null;
      g.hud.feed.length = 0; g.hud.floaters.length = 0; g.hud.impacts.length = 0;
      g.hud.time = 10;
    }
    if (g.fishSchool) { g.fishSchool.fishes.length = 0; g.fishSchool.zones.length = 0; g.fishSchool.projectiles.length = 0; }
    if (g.itemNodes) g.itemNodes.length = 0;
    if (g.xpOrbs) g.xpOrbs.length = 0;
    if (g.itemZones) g.itemZones.length = 0;
    if (g.undertows) g.undertows.length = 0;
    if (g.runEvents && g.runEvents.items) g.runEvents.items.length = 0;
    g._pickupFx = []; g._pickupFly = []; g._eliteFx = [];
    if (g.boss) {
      g.boss.active = false; g.boss.done = true; g.boss.state = 'idle';
      g.boss.fireAt = []; g.boss.fires = []; g.boss.falls = []; g.boss.walls = []; g.boss.rays = [];
    }
    const p = g.players[0], s = p.ship;
    s.hp = s.maxHp; s.invincible = 0; s.poison = 0; s.shock = 0; s.inFog = false;
    s.hurt = 0; s.hitShake = 0; s.vx = 0; s.vy = 0; s.speedNorm = 0; s.heave = 0;
    s.stageFlash = 0; s.recoil = 0; s.lean = 0;
    for (const k of Object.keys(p.weapons || {})) p.weapons[k] = k === 'broadside' ? 1 : 0;
    if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(1);
    for (const k of ['lightning','lantern','dolphin','whirlpool','charge','frost','tentacle','mine','beacon','ballista','whalesong','trawl','depthcharge','whaleoil']) {
      if (p[k] && p[k].setLevel) p[k].setLevel(0);
      if (p[k]) p[k].evolved = false;
    }
    p.items = ['repair', 'powder'];
    for (const k of Object.keys(p.buffs)) p.buffs[k] = 0;
    const ch = g.input.channels[0];
    ch.active = false; ch.touchId = null; ch.mag = 0;
    // 纯局内画面：关掉操作轴/道具槽/触控按钮，避免截图被 UI 压住
    if (g.input) g.input.render = () => {};
    if (g.mode && g.mode.renderUI) g.mode.renderUI = () => {};
    if (g.mode && g.mode.renderWorld) g.mode.renderWorld = () => {};
    if (g.players) for (const pl of g.players) if (pl.actions && pl.actions.renderUI) pl.actions.renderUI = () => {};
    g._drawItems = () => {};
    if (g.hud) { g.hud.renderWorld = () => {}; g.hud.renderScreen = () => {}; }
    g.evacuating = false;
    g.director.time = 60;
    g.sea.time = 4.2;
    g.camera.zoom = 1; g.camera.viewW = g.viewW; g.camera.viewH = g.viewH;
    g.camera.shake = 0; g.camera.kickX = 0; g.camera.kickY = 0; g.camera.punchK = 0;
    return { g, p, s };
  },
  camTo(g, x, y, zoom) {
    const z = zoom || 1;
    g.camera.zoom = z;
    g.camera.viewW = g.viewW / z;
    g.camera.viewH = g.viewH / z;
    g.camera.x = x - g.camera.viewW / 2;
    g.camera.y = y - g.camera.viewH / 2;
  },
  hideShip(g) {
    const s = g.players[0].ship;
    s.x = g.camera.x - 4000; s.y = g.camera.y - 4000;
  },
  map(kind) {
    const { g, p, s } = this.base();
    // 站在地图签名地貌旁（与 preview spot=auto 同口径）
    const m = g.mapGen.map, fx = m.fx || {};
    let pt = null, offX = 0, offY = 0;
    if (fx.style === 'isles' && fx.village) pt = fx.village;
    else if (fx.style === 'abyss' && fx.wrecks && fx.wrecks.length) pt = fx.wrecks[0];
    else if (fx.style === 'strait' && fx.gates && fx.gates.length) pt = fx.gates[0];
    else if (fx.style === 'vortex' && fx.trench) { pt = fx.trench; offX = fx.trench.r1 * 0.72; }
    else if (fx.gardens && fx.gardens.length) pt = fx.gardens[0];
    if (pt) { s.x = pt.x + offX + 40; s.y = pt.y + offY + 60; }
    s.angle = -Math.PI / 2;
    this.camTo(g, s.x, s.y, 1.0);
    // 图内放两个拾取物 + 一处敌方预警，验证底色不把拾取/危险混成一片
    g.itemNodes.push(
      { x: s.x + 120, y: s.y - 60, kind: 'repair', taken: false },
      { x: s.x - 130, y: s.y + 70, kind: 'powder', taken: false },
    );
    if (g.boss) {
      // 只保留一处敌方危险圈（落在船左下）验证与外敌/拾取分区；Boss 本体放到画外，避免抢地图地标
      g.boss.active = true; g.boss.done = false; g.boss.killed = false;
      g.boss.type = m.biome || 'reef';
      g.boss.archetype = 'ray';
      g.boss.x = s.x + 1600; g.boss.y = s.y + 1600;
      g.boss.spawnT = 1; g.boss.state = 'idle'; g.boss.attack = null;
      g.boss.fireAt = []; g.boss.rays = []; g.boss.walls = [];
      g.boss.fires = [{ x: s.x - 170, y: s.y + 60, r: 58, t: 2.8, max: 4.5 }];
      g.boss.falls = [{ x: s.x - 60, y: s.y - 140, t: 0.7, max: 1.1, r: 54, done: false, hit: false, kind: 'rock' }];
    }
    g.render();
    return { map: m.styleId, tier: g.renderTier };
  },
  async ship(kind, stage) {
    const { g, p, s } = this.base();
    const { CONFIG } = await import('/js/config.js');
    const id = kind === 'icebreaker' ? 'ship_icebreaker' : kind === 'fisher' ? 'ship_fisher' : kind;
    const def = CONFIG.ships.find((x) => x.id === id) || CONFIG.ships[0];
    s.shipId = def.id;
    s.shipType = def.mark || def.id;
    s.artHullId = def.art || 'shipMainHull';
    s.setStage(stage, { silent: true });
    s.stageFlash = 0;
    const m = g.mapGen.map;
    s.x = m.center.x + 120; s.y = m.center.y + 40; s.angle = -Math.PI / 2;
    this.camTo(g, s.x, s.y, 2.4);
    g.players[0].items = [];
    g.render();
    return { ship: kind, stage, zoom: 2.4, viewW: g.viewW, viewH: g.viewH };
  },
  enemies(vw, vh) {
    const { g, p, s } = this.base();
    const cx = g.mapGen.map.center.x, cy = g.mapGen.map.center.y;
    this.hideShip(g);
    const cols = 4, rows = 3;
    const sx = 230, sy = 168;
    g.fishSchool.fishes.length = 0;
    const out = [];
    for (let i = 0; i < ENEMY_KINDS.length; i++) {
      const [kind, label] = ENEMY_KINDS[i];
      const x = cx + ((i % cols) - (cols - 1) / 2) * sx;
      const y = cy + (Math.floor(i / cols) - (rows - 1) / 2) * sy;
      const f = g.fishSchool._makeKind(x, y, kind, 4);
      f.angle = 0; f.vx = 0; f.vy = 0; f.speedK = 0; f.scale = (f.scale || 1) * 1.25;
      f.wobble = 0.7 + i * 0.4; f.hitFlash = 0; f.tel = 0; f.slowT = 0; f.burnT = 0;
      if (kind === 'elite') { f.affix = 'swift'; f.affixSpin = 0.4; }
      if (kind === 'puffer') f.puff = 0.15;
      g.fishSchool.fishes.push(f);
      out.push({ kind, label, wx: x, wy: y });
    }
    this.camTo(g, cx, cy, 1.0);
    g.render();
    const screen = out.map((o) => ({
      label: o.label,
      sx: (o.wx - g.camera.x) * g.camera.zoom,
      sy: (o.wy - g.camera.y) * g.camera.zoom,
    }));
    return { positions: screen, vw, vh };
  },
  boss(type) {
    const { g, p, s } = this.base();
    const m = g.mapGen.map;
    const cx = m.center.x, cy = m.center.y;
    const b = g.boss;
    b.active = true; b.done = false; b.killed = false;
    b.type = type; b.archetype = ['reef','glacier','pyre','wrecklord','throat'][BOSSES.indexOf(type)];
    b.x = cx; b.y = cy;
    b.spawnT = 1; b.state = 'idle'; b.attack = null; b.timer = 0; b.aim = 0.4;
    b.tide = false; b.moveLabelT = 0; b.rageFxT = 0;
    b.fires = []; b.falls = []; b.walls = []; b.rays = []; b.fireAt = [];
    s.x = cx - 320; s.y = cy + 180; s.angle = 0;
    this.camTo(g, cx, cy, 1.35);
    g.render();
    return { boss: type, viewW: g.viewW, viewH: g.viewH };
  },
  clarity(vw, vh) {
    const { g, p, s } = this.base();
    const zw = g.viewW, zh = g.viewH;
    const cx = g.mapGen.map.center.x, cy = g.mapGen.map.center.y;
    const z = 1.0;
    s.x = cx - 320 / z; s.y = cy + 120 / z; s.angle = -Math.PI / 2;
    this.camTo(g, cx, cy, z);
    // 拾取物：船左 3 个 + 右下 2 个（图标 + 旋转弧）
    g.itemNodes.push(
      { x: s.x - 120, y: s.y - 130, kind: 'repair', taken: false },
      { x: s.x - 20, y: s.y - 185, kind: 'sail', taken: false },
      { x: s.x - 190, y: s.y - 60, kind: 'recon', taken: false },
      { x: s.x + 270, y: s.y - 40, kind: 'powder', taken: false },
      { x: s.x + 320, y: s.y + 90, kind: 'light', taken: false },
    );
    // 敌方预警：焚村海妖火圈（红虚线 + 45°斜纹）+ 落石圈（固定短时）
    const b = g.boss;
    b.active = true; b.done = false; b.killed = false;
    b.type = 'village'; b.archetype = 'pyre';
    b.x = cx + 280; b.y = cy - 140;
    b.spawnT = 1; b.state = 'telegraph'; b.attack = 'fire';
    b.timer = 0.68; b.telegraphDur = 1.2; b.moveLabelT = 0;
    b.fireAt = [
      { x: cx - 80, y: cy - 30 },
      { x: cx + 70, y: cy + 130 },
      { x: cx - 120, y: cy + 160 },
    ];
    b.fires = [{ x: cx + 200, y: cy + 70, r: 76, t: 2.8, max: 4.5 }];
    b.falls = []; b.walls = []; b.rays = [];
    // 河豚引信危险区（敌方红虚线+斜纹）
    const pf = g.fishSchool._makeKind(cx - 330, cy - 170, 'puffer', 4);
    pf.angle = 0; pf.speedK = 0; pf.puff = 0.9; pf.wobble = 1.7;
    g.fishSchool.fishes.push(pf);
    // 玩家水雷友方区（琥珀实线双环+刻线）：与敌方危险区同屏对照
    p.weapons.mine = 3; if (p.mine && p.mine.setLevel) p.mine.setLevel(3);
    p.mine.mines.length = 0;
    p.mine.mines.push({
      x: cx + 320, y: cy + 178, r: 96 / 0.55, dmg: 10,
      age: 2, arm: 0.5, t: 8, seed: 0.7, detonate: false, flash: 0,
    });
    // 拾取反馈：扩散环 + 火花
    g._pickupFx = [{ x: cx - 120, y: cy - 130, kind: 'powder', t: 0.2, max: 0.55 }];
    g.render();
    return { tier: g.renderTier, viewW: zw, viewH: zh };
  },
};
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
    for p in ('/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium'):
        if pathlib.Path(p).is_file():
            return p
    return None


def open_page(br, base, seed, tier):
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    page.on('response', lambda r: errs.append(f'http {r.status}: {r.url}') if r.status >= 400 else None)
    page.goto(f'{base}/preview.html?seed={seed}&tlm=off&tier={tier}&auto=1&clear=1&hud=off',
              wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady && window.__game.players && window.__game.players.length', timeout=90000)
    page.wait_for_timeout(900)
    page.add_style_tag(content='#hud{display:none!important}')
    page.evaluate('window.__game.running = false')
    page.evaluate(BASE_JS)
    return ctx, page, errs


def snap(page, out_path):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    # 等按需图片（P20 运行时子集）解码后再重绘一帧，避免首帧缺图
    page.wait_for_timeout(180)
    page.evaluate('() => { const g = window.__game; if (g) { g.running = false; g.render(); } }')
    # 截主画布（不含 preview 底部调试字）
    page.locator('canvas').first.screenshot(path=str(out_path))


def label_image(path, positions, font_path=FONT_CJK):
    img = Image.open(path).convert('RGB')
    d = ImageDraw.Draw(img)
    font = ImageFont.truetype(font_path, 16)
    for item in positions:
        tx = item['sx']
        ty = item['sy'] + 56
        text = item['label']
        bb = d.textbbox((0, 0), text, font=font)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]
        x = max(2, min(img.width - tw - 8, tx - tw / 2))
        y = max(2, min(img.height - th - 8, ty))
        d.rectangle([x - 4, y - 2, x + tw + 4, y + th + 4], fill=(6, 22, 27))
        d.rectangle([x - 4, y - 2, x + tw + 4, y + th + 4], outline=(217, 164, 65), width=1)
        d.text((x, y), text, font=font, fill=(240, 230, 210))
    img.save(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=str(ROOT / 'docs/handoff/P20-08/evidence'))
    ap.add_argument('--only', default='')
    args = ap.parse_args()
    out = pathlib.Path(args.out)
    only = set(x for x in args.only.split(',') if x)
    srv, base = start_server()
    manifest = {'out': str(out), 'shots': [], 'errors': []}
    t0 = time.time()
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path=chrome_path(), headless=True,
                                    args=['--no-sandbox', '--disable-dev-shm-usage',
                                          '--js-flags=--expose-gc', '--enable-precise-memory-info'])
            # 1) 五海域 × 高/低画质
            if not only or 'maps' in only:
                for kind, seed in MAP_SEEDS.items():
                    for tier, sub in (('high', 'maps'), ('low', 'maps-low')):
                        ctx, page, errs = open_page(br, base, seed, tier)
                        try:
                            info = page.evaluate('(k) => window.__P2008.map(k)', kind)
                            path = out / sub / f'{kind}.png'
                            snap(page, path)
                            manifest['shots'].append({'file': str(path.relative_to(out)), 'scene': 'map', 'map': kind, 'tier': tier, 'info': info})
                        finally:
                            if errs:
                                manifest['errors'].extend(errs[:4])
                            ctx.close()
                    print(f'[maps] {kind} done')
            # 2) 五艘船 × 三阶
            if not only or 'ships' in only:
                ctx, page, errs = open_page(br, base, 'scan0', 'high')
                try:
                    for kind in SHIPS:
                        for st in (1, 2, 3):
                            info = page.evaluate('([k,s]) => window.__P2008.ship(k,s)', [kind, st])
                            path = out / 'ships' / f'{kind}-s{st}.png'
                            snap(page, path)
                            manifest['shots'].append({'file': str(path.relative_to(out)), 'scene': 'ship', 'ship': kind, 'stage': st, 'info': info})
                finally:
                    if errs:
                        manifest['errors'].extend(errs[:4])
                    ctx.close()
                print('[ships] done')
            # 3) 全部敌人（带标注）
            if not only or 'enemies' in only:
                ctx, page, errs = open_page(br, base, 'scan0', 'high')
                try:
                    info = page.evaluate('([w,h]) => window.__P2008.enemies(w,h)', [1280, 720])
                    path = out / 'enemies' / 'all-enemies.png'
                    snap(page, path)
                    label_image(path, info['positions'])
                    # 逐种裁切（带标注），保证 12 种敌人各有独立截图
                    sheet = Image.open(path).convert('RGB')
                    for kind, label in ENEMY_KINDS:
                        pos = next((x for x in info['positions'] if x['label'] == label), None)
                        if not pos:
                            continue
                        cx, cy = pos['sx'], pos['sy'] - 56
                        box = (max(0, int(cx - 150)), max(0, int(cy - 75)),
                               min(sheet.width, int(cx + 150)), min(sheet.height, int(cy + 105)))
                        sheet.crop(box).save(out / 'enemies' / f'{kind}.png')
                    manifest['shots'].append({'file': str(path.relative_to(out)), 'scene': 'enemies', 'kinds': [k for k, _ in ENEMY_KINDS]})
                finally:
                    if errs:
                        manifest['errors'].extend(errs[:4])
                    ctx.close()
                print('[enemies] done')
            # 4) 五 Boss
            if not only or 'bosses' in only:
                for btype, seed in BOSS_SEED.items():
                    ctx, page, errs = open_page(br, base, seed, 'high')
                    try:
                        info = page.evaluate('(t) => window.__P2008.boss(t)', btype)
                        path = out / 'bosses' / f'{btype}.png'
                        snap(page, path)
                        manifest['shots'].append({'file': str(path.relative_to(out)), 'scene': 'boss', 'boss': btype, 'info': info})
                    finally:
                        if errs:
                            manifest['errors'].extend(errs[:4])
                        ctx.close()
                    print(f'[bosses] {btype} done')
            # 5) 预警+拾取 高低画质对照
            if not only or 'clarity' in only:
                for tier in ('high', 'low'):
                    ctx, page, errs = open_page(br, base, 'scan2', tier)
                    try:
                        info = page.evaluate('([w,h]) => window.__P2008.clarity(w,h)', [1280, 720])
                        path = out / 'clarity' / f'{tier}-1280x720.png'
                        snap(page, path)
                        manifest['shots'].append({'file': str(path.relative_to(out)), 'scene': 'clarity', 'tier': tier, 'info': info})
                    finally:
                        if errs:
                            manifest['errors'].extend(errs[:4])
                        ctx.close()
                    print(f'[clarity] {tier} done')
            br.close()
    finally:
        srv.shutdown()
    manifest['seconds'] = round(time.time() - t0, 1)
    out.mkdir(parents=True, exist_ok=True)
    (out / 'capture-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f"wrote {len(manifest['shots'])} shots to {out} in {manifest['seconds']}s; errors={len(manifest['errors'])}")


if __name__ == '__main__':
    main()
