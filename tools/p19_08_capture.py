#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-08 战斗可读性截图与色弱/灰度对比（浏览器实拍，不改玩法数值）。

产出：
  docs/handoff/P19-08/evidence/screens/{390x844,1280x800,960x540}-{scene}.png
    3 视口 × 5 场景 = 15 张（混战核心 / Boss 预警 / 五状态 / 敌我区域 / 低血撤离）
  docs/handoff/P19-08/evidence/colorblind/zone-{normal,protanopia,deuteranopia,tritanopia,achromatomaly,gray}.jpg
  docs/handoff/P19-08/evidence/colorblind_zones_compare.png   （4 种色弱 + 灰度对比图）
  docs/handoff/P19-08/evidence/grayscale-contrast.json        （实测灰度/色弱对比度数字）
  docs/handoff/P19-08/evidence/capture-manifest.json

用法：
  python3 tools/p19_08_capture.py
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
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / 'docs' / 'handoff' / 'P19-08' / 'evidence'
VIEWPORTS = [(390, 844), (1280, 800), (960, 540)]
SCENES = ['mixed-core', 'boss-telegraph', 'statuses', 'zones', 'lowhp-evac']
FONT_CJK = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'

SCENE_JS = r"""
(() => {
  function toWorld(g, sx, sy) {
    const z = g.camera.zoom || 1;
    return { x: g.camera.x + sx / z, y: g.camera.y + sy / z };
  }
  function base(vw, vh) {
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
    g.hud.banner = null; g.hud.feed.length = 0;
    g.hud.floaters.length = 0; g.hud.impacts.length = 0;
    g.hud.time = 10;
    const p = g.players[0], s = p.ship;
    s.x = 1600; s.y = 1200; s.vx = 0; s.vy = 0; s.angle = 0;
    s.hp = s.maxHp; s.invincible = 0; s.poison = 0; s.poisonDps = 0;
    s.shock = 0; s.inFog = false; s.airborne = 0;
    s.hurt = 0; s.hitShake = 0;
    g.camera.x = s.x - g.camera.viewW / 2;
    g.camera.y = s.y - g.camera.viewH / 2;
    g.camera.shake = 0; g.camera.kickX = 0; g.camera.kickY = 0;
    g.sea.time = 4.2;
    const b = g.boss;
    if (b) { b.active = false; b.done = true; b.state = 'idle'; b.fireAt = []; b.fires = []; b.falls = []; b.walls = []; }
    if (g.fishSchool) { g.fishSchool.fishes.length = 0; g.fishSchool.zones.length = 0; }
    if (g.itemNodes) g.itemNodes.length = 0;
    if (g.xpOrbs) g.xpOrbs.length = 0;
    if (g.itemZones) g.itemZones.length = 0;
    if (g.undertows) g.undertows.length = 0;
    g.activeDecoy = null;
    // 默认给一套成型构筑，HUD 构筑条/道具槽有内容
    p.weapons.broadside = 3; if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
    p.weapons.mine = 3; if (p.mine && p.mine.setLevel) p.mine.setLevel(3);
    p.weapons.frost = 0; if (p.frost && p.frost.setLevel) p.frost.setLevel(0);
    p.weapons.beacon = 2; if (p.beacon && p.beacon.setLevel) p.beacon.setLevel(2);
    p.weapons.lantern = 2; if (p.lantern && p.lantern.setLevel) p.lantern.setLevel(2);
    p.weapons.lightning = 2; if (p.lightning && p.lightning.setLevel) p.lightning.setLevel(2);
    p.weapons.whirlpool = 1; if (p.whirlpool && p.whirlpool.setLevel) p.whirlpool.setLevel(1);
    p.weapons.dolphin = 1; if (p.dolphin && p.dolphin.setLevel) p.dolphin.setLevel(1);
    // 清空配套被动，避免测试场景打开时弹出“进化就绪”横幅顶掉预警横幅
    for (const pid of ['sail', 'compass', 'net', 'school', 'tide', 'ram', 'keel']) p.weapons[pid] = 0;
    p.mine.mines.length = 0;
    p.items = ['repair', 'raft'];
    p.buffs.light = 0; p.buffs.raft = 0; p.buffs.sonar = 0; p.buffs.recon = 0; p.buffs.cloak = 0;
    const ch0 = g.input.channels[0];
    ch0.active = false; ch0.touchId = null; ch0.mag = 0;
    g.evacuating = false;
    g.director.time = 60;
    return { g, p, s };
  }
  function addFish(g, p, n, kinds) {
    const s = p.ship;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.35;
      const rr = 78 + (i % 4) * 36;
      const f = g.fishSchool._makeKind(
        s.x + Math.cos(a) * rr * 1.42, s.y + Math.sin(a) * rr * 0.88,
        kinds[i % kinds.length], 4,
      );
      f.angle = a + Math.PI;
      f.wobble = i * 0.7;
      if (i % 4 === 0) f.slowT = 1.2;
      if (i % 5 === 0) f.burnT = 1.2;
      if (f.kind === 'puffer') f.puff = 0.3 + (i % 3) * 0.2;
      g.fishSchool.fishes.push(f);
    }
  }
  function addMines(g, p, vw, vh) {
    const s = p.ship;
    const z = g.camera.zoom || 1;
    const pts = [[vw * 0.72, vh * 0.48], [vw * 0.26, vh * 0.62]];
    const rs = [132, 118];
    for (let i = 0; i < pts.length; i++) {
      const w = toWorld(g, pts[i][0], pts[i][1]);
      p.mine.mines.push({ x: w.x, y: w.y, r: rs[i], dmg: 10, age: 2, arm: 0.5, t: 8, seed: 0.6 + i, detonate: false, flash: 0 });
    }
  }
  function addStatuses(g, p, mode) {
    const s = p.ship;
    const b = p.buffs;
    if (mode === 'all') {
      s.hp = s.maxHp * 0.24;
      s.invincible = 1.6;
      s.poison = 3.2; s.poisonDps = 1;
      s.shock = 1.8;
      s.inFog = true;
      b.light = 5;
      b.raft = 3;
      p.weapons.frost = 2; if (p.frost && p.frost.setLevel) p.frost.setLevel(2);
    } else if (mode === 'status-showcase') {
      s.hp = s.maxHp * 0.18;
      s.invincible = 1.8;
      s.poison = 4.2; s.poisonDps = 1;
      s.shock = 2.4;
      s.inFog = false;
      b.light = 6;
      p.weapons.frost = 2; if (p.frost && p.frost.setLevel) p.frost.setLevel(2);
    } else if (mode === 'lowhp') {
      s.hp = s.maxHp * 0.12;
      s.poison = 2.2; s.poisonDps = 1;
      s.inFog = true;
      p.weapons.frost = 0; if (p.frost && p.frost.setLevel) p.frost.setLevel(0);
    }
  }
  function addJoystick(g, vw, vh) {
    const ch = g.input.channels[0];
    ch.active = true; ch.touchId = 9;
    ch.originX = Math.min(120, vw * 0.28);
    ch.originY = vh - 158;
    ch.knobX = ch.originX + 32;
    ch.knobY = ch.originY - 18;
    ch.dx = 0.72; ch.dy = -0.42; ch.mag = 0.82;
  }
  function addFloat(g, vw, vh, spots, skipShip) {
    const ps = g.players[0];
    const dmgs = [14, 18, 22, 26, 33, 36, 41, 45, 52, 58, 63, 68];
    for (let i = 0; i < spots.length; i++) {
      const w = toWorld(g, spots[i][0], spots[i][1]);
      g.hud.onEvent({
        type: 'hit', x: w.x, y: w.y,
        damage: dmgs[i % dmgs.length],
        src: ['cannon', 'lightning', 'fire', 'mine'][i % 4],
        crit: i === 4,
      });
    }
    g.hud.onEvent({ type: 'shipHit', x: ps.ship.x, y: ps.ship.y - 40, damage: 12 });
    for (const f of g.hud.floaters) f.bornAt = 9.9;
  }
  function addBanner(g, text, color) {
    g.hud.banner = null;
    g.hud.onEvent({ type: 'banner', text, color, long: true });
    if (g.hud.banner) { g.hud.banner.t = 2.2; g.hud.banner.dur = 3.0; }
  }
  function addFeed(g) {
    g.hud.feed.length = 0;
    const names = ['鱼群 +1', '河豚 +2', '精英 · 迅捷 +5', '鱼群 +1'];
    for (let i = 0; i < names.length; i++) {
      g.hud.feed.push({ text: names[i], color: i === 2 ? '#d8c7a4' : 'rgba(198,230,236,0.86)', t: 1.4, life: 1.7 });
    }
  }
  function setupBossFire(g, p, vw, vh, opts = {}) {
    const s = p.ship;
    const b = g.boss;
    b.active = true; b.done = false; b.killed = false;
    b.type = 'village'; b.archetype = 'pyre';
    b.spawnT = 1; b.state = 'telegraph'; b.attack = 'fire';
    b.timer = 0.68; b.telegraphDur = 1.2; b.moveLabelT = opts.label ? 0.55 : 0;
    b.def = b.def || {};
    const own = toWorld(g, vw * (opts.bx || 0.72), vh * (opts.by || 0.30));
    const off = toWorld(g, -700, -700);
    if (opts.body !== false) { b.x = own.x; b.y = own.y; } else { b.x = off.x; b.y = off.y; }
    const fp = opts.firePts || [[vw * 0.24, vh * 0.34], [vw * 0.73, vh * 0.64], [vw * 0.25, vh * 0.76]];
    b.fireAt = fp.map(([x, y]) => { const w = toWorld(g, x, y); return { x: w.x, y: w.y }; });
    b.fires = [];
    if (opts.fires) b.fires = [{ x: own.x + 90, y: own.y + 120, r: 100, t: 3, max: 3 }];
    b.falls = []; b.walls = []; b.rays = [];
    return b;
  }

  window.__P1908C = {
    shot(kind, vw, vh) {
      const { g, p, s } = base(vw, vh);
      const st = g.settings;
      if (kind === 'mixed-core') {
        g.director.time = 171.4; g.evacuating = true;
        addStatuses(g, p, 'all');
        addMines(g, p, vw, vh);
        addFish(g, p, 15, ['common', 'swift', 'puffer', 'eel', 'poison', 'armored', 'herring', 'anchovy']);
        addFeed(g);
        addJoystick(g, vw, vh);
        addBanner(g, '风暴缩圈 · 向安全海域靠拢', '#b4655a');
        addFloat(g, vw, vh, [
          [vw * 0.5, vh * 0.5], [vw * 0.5 + 34, vh * 0.5 - 24], [vw * 0.27, vh * 0.42],
          [vw * 0.72, vh * 0.47], [vw * 0.58, vh * 0.63], [vw * 0.40, vh * 0.58],
          [vw * 0.5, 26], [vw * 0.26, vh * 0.72], [vw * 0.66, vh * 0.76],
          [vw * 0.36, vh * 0.30], [vw * 0.62, vh * 0.36], [vw * 0.46, vh * 0.68],
        ]);
        g.hud.skillPulse = 1.1;
      } else if (kind === 'boss-telegraph') {
        g.director.time = 171.8; g.evacuating = true;
        addStatuses(g, p, 'all');
        addMines(g, p, vw, vh);
        addFish(g, p, 12, ['common', 'swift', 'puffer', 'poison', 'armored', 'herring']);
        setupBossFire(g, p, vw, vh, { label: true, fires: true });
        addJoystick(g, vw, vh);
        addBanner(g, '焚村海妖现身 · 火圈预警', '#b4655a');
        addFloat(g, vw, vh, [
          [vw * 0.5, vh * 0.5], [vw * 0.46, vh * 0.44], [vw * 0.56, vh * 0.56],
          [vw * 0.33, vh * 0.62], [vw * 0.60, vh * 0.40], [vw * 0.24, vh * 0.48],
          [vw * 0.5, 28], [vw * 0.68, vh * 0.76], [vw * 0.70, vh * 0.44],
        ]);
        g.hud.skillPulse = 1.5;
      } else if (kind === 'statuses') {
        addStatuses(g, p, 'status-showcase');
        addMines(g, p, vw, vh);
        addFish(g, p, 8, ['common', 'puffer', 'poison', 'eel']);
        addJoystick(g, vw, vh);
        addFloat(g, vw, vh, [
          [vw * 0.68, vh * 0.36], [vw * 0.74, vh * 0.44], [vw * 0.30, vh * 0.62],
          [vw * 0.26, vh * 0.36], [vw * 0.62, vh * 0.70],
        ]);
        // 让世界状态环/护盾弧不被浮字压住：清掉船边过近的
        g.hud.floaters = g.hud.floaters.filter((f) => Math.hypot(f.x - s.x, f.y - s.y) > 70);
        // 额外道具/护免来源，方便看出“护免·灯塔”
        p.buffs.light = 6;
      } else if (kind === 'zones') {
        // 敌我区域对照（同屏）：左=河豚引信危险区（红虚线+45°斜纹），右=玩家水雷友方区（琥珀实线双环+涟漪+刻线）
        const z = g.camera.zoom || 1;
        const pfW = toWorld(g, vw * 0.28, vh * 0.5);
        const pf = g.fishSchool._makeKind(pfW.x, pfW.y, 'puffer', 4);
        pf.x = pfW.x; pf.y = pfW.y; pf.puff = 0.92; pf.wobble = 1.7; pf.vx = 0; pf.vy = 0;
        g.fishSchool.fishes.push(pf);
        const mineW = toWorld(g, vw * 0.72, vh * 0.5);
        const pufferR = 96;
        p.weapons.mine = 3; if (p.mine && p.mine.setLevel) p.mine.setLevel(3);
        p.mine.mines.length = 0;
        p.mine.mines.push({
          x: mineW.x, y: mineW.y, r: pufferR / 0.55, dmg: 10,
          age: 2, arm: 0.5, t: 8, seed: 0.7, detonate: false, flash: 0,
        });
      } else if (kind === 'lowhp-evac') {
        g.director.time = 174.9; g.evacuating = true;
        addStatuses(g, p, 'lowhp');
        addMines(g, p, vw, vh);
        addFish(g, p, 13, ['common', 'swift', 'puffer', 'eel', 'poison', 'herring']);
        addFeed(g);
        addJoystick(g, vw, vh);
        addBanner(g, '撤离窗口收紧 · 撑住！', '#b4655a');
        addFloat(g, vw, vh, [
          [vw * 0.5, vh * 0.5], [vw * 0.54, vh * 0.56], [vw * 0.42, vh * 0.44],
          [vw * 0.28, vh * 0.40], [vw * 0.70, vh * 0.46], [vw * 0.62, vh * 0.64],
          [vw * 0.5, 28], [vw * 0.30, vh * 0.68], [vw * 0.68, vh * 0.74],
        ]);
      }
      g.render();
      return { kind, vw, vh, viewW: g.viewW, viewH: g.viewH, zoom: g.camera.zoom || 1 };
    },

    zonePair(vw, vh) {
      const { g, p, s } = base(vw, vh);
      // 隐藏 HUD，仅保留世界层：敌方危险区（焚村海妖火圈，红虚线+45°斜纹）vs 玩家友方区（水雷，琥珀）
      g.hud.renderScreen = () => {};
      g.hud.renderWorld = () => {};
      const b = g.boss;
      b.active = true; b.done = false; b.killed = false;
      b.type = 'village'; b.archetype = 'pyre';
      b.spawnT = 1; b.state = 'telegraph'; b.attack = 'fire';
      b.timer = 0.6; b.telegraphDur = 1.2; b.moveLabelT = 0;
      const off = toWorld(g, -900, -900);
      b.x = off.x; b.y = off.y;
      const eW = toWorld(g, vw * 0.28, vh * 0.5);
      b.fireAt = [{ x: eW.x, y: eW.y }];
      b.fires = []; b.falls = []; b.walls = []; b.rays = [];
      const R = (b.def && b.def.fire && b.def.fire.radius) || 90;
      p.weapons.mine = 3; if (p.mine && p.mine.setLevel) p.mine.setLevel(3);
      p.mine.mines.length = 0;
      const fW = toWorld(g, vw * 0.72, vh * 0.5);
      p.mine.mines.push({
        x: fW.x, y: fW.y, r: R / 0.55, dmg: 10,
        age: 2, arm: 0.5, t: 8, seed: 0.7, detonate: false, flash: 0,
      });
      g.render();
      const z = g.camera.zoom || 1;
      return {
        viewW: g.viewW, viewH: g.viewH, zoom: z, R_world: R, R_screen: R * z,
        enemy: { sx: vw * 0.28, sy: vh * 0.5 },
        friendly: { sx: vw * 0.72, sy: vh * 0.5 },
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
    import os
    cands = []
    for env in ('PW_CHROME', 'CHROME_PATH'):
        v = os.environ.get(env)
        if v and pathlib.Path(v).is_file():
            cands.append(v)
    for p in ('/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
              '/usr/bin/chromium', '/usr/bin/chromium-browser'):
        if pathlib.Path(p).is_file():
            cands.append(p)
    for name in ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'):
        p = shutil.which(name)
        if p and 'trae-browser' not in p and 'trae-browser' not in str(pathlib.Path(p).resolve()):
            cands.append(p)
    return cands[0] if cands else None


def open_page(br, base, vw, vh):
    ctx = br.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=1)
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    page.on('response', lambda r: errs.append(f'http {r.status}: {r.url}') if r.status >= 400 else None)
    page.goto(f'{base}/preview.html?seed=scan2&tlm=off', wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
    page.wait_for_timeout(200)
    page.evaluate(SCENE_JS)
    return ctx, page, errs


# Machado et al. 2009 (severity 1.0) matrices in linear RGB
CVD = {
    'protanopia': np.array([[0.152286, 1.052583, -0.204868],
                            [0.114503, 0.786281, 0.099216],
                            [-0.003882, -0.048116, 1.051998]]),
    'deuteranopia': np.array([[0.367322, 0.860646, -0.227968],
                              [0.280085, 0.672501, 0.047413],
                              [-0.011820, 0.042940, 0.968881]]),
    'tritanopia': np.array([[1.255528, -0.076749, -0.178779],
                            [-0.078411, 0.930809, 0.147602],
                            [0.004733, 0.691367, 0.303900]]),
}
SIM_ORDER = [
    ('normal', '正常色觉'),
    ('protanopia', '红色盲（Protanopia）'),
    ('deuteranopia', '绿色盲（Deuteranopia）'),
    ('tritanopia', '蓝黄色盲（Tritanopia）'),
    ('achromatomaly', '全色弱（Achromatomaly 60%）'),
    ('gray', '全色盲 / 灰度'),
]


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.clip(c, 0, None), 1 / 2.4) - 0.055)


def simulate_img(arr_srgb, kind):
    lin = srgb_to_lin(arr_srgb.astype(np.float64))
    if kind == 'normal':
        out = lin
    elif kind == 'gray':
        y = lin @ np.array([0.2126, 0.7152, 0.0722])
        out = np.stack([y, y, y], axis=-1)
    elif kind == 'achromatomaly':
        y = lin @ np.array([0.2126, 0.7152, 0.0722])
        out = lin * 0.4 + np.stack([y, y, y], axis=-1) * 0.6
    else:
        out = lin @ CVD[kind].T
    return np.clip(lin_to_srgb(np.clip(out, 0, 1)), 0, 1)


def simulate_color(rgb_srgb, kind):
    lin = srgb_to_lin(np.asarray(rgb_srgb, dtype=np.float64))
    if kind == 'normal':
        out = lin
    elif kind == 'gray':
        y = float(lin @ np.array([0.2126, 0.7152, 0.0722]))
        out = np.array([y, y, y])
    elif kind == 'achromatomaly':
        y = float(lin @ np.array([0.2126, 0.7152, 0.0722]))
        out = lin * 0.4 + np.array([y, y, y]) * 0.6
    else:
        out = lin @ CVD[kind].T
    Y = float(out @ np.array([0.2126, 0.7152, 0.0722]))
    return max(0.0, Y)


def hex_rgb(h):
    h = h.lstrip('#')
    return [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]


def contrast(a, b):
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def build_colorblind_and_metrics(raw_path, info, warn_colors, out_dir, evidence_dir):
    cdir = out_dir / 'colorblind'
    cdir.mkdir(parents=True, exist_ok=True)
    img = np.asarray(Image.open(raw_path).convert('RGB')).astype(np.float64) / 255.0
    h, w, _ = img.shape
    yy, xx = np.mgrid[0:h, 0:w]
    R = float(info['R_screen'])
    e_c = info['enemy']; f_c = info['friendly']

    def mask_ann(cx, cy, rad, band):
        d = np.hypot(xx - cx, yy - cy)
        return (d >= rad - band) & (d <= rad + band)

    def mask_fill(cx, cy, rad):
        d = np.hypot(xx - cx, yy - cy)
        return d <= rad * 0.75

    em_ring = mask_ann(e_c['sx'], e_c['sy'], R, 7.0)
    fm_ring = mask_ann(f_c['sx'], f_c['sy'], R, 7.0)
    em_fill = mask_fill(e_c['sx'], e_c['sy'], R)
    fm_fill = mask_fill(f_c['sx'], f_c['sy'], R)

    enemy_stroke = hex_rgb(warn_colors.get('danger', '#D24A3C'))
    enemy_deep = hex_rgb(warn_colors.get('dangerDeep', '#5A1713'))
    enemy_hatch = hex_rgb(warn_colors.get('hatch', '#F2D8C4'))
    friendly_bright = hex_rgb('#F6D79C')
    friendly_amber = hex_rgb('#E8B36A')

    metrics = {
        'source_scene': str(raw_path.relative_to(ROOT)) if raw_path.is_relative_to(ROOT) else str(raw_path),
        'scene': {'viewport': [w, h], 'enemy_center': e_c, 'friendly_center': f_c, 'zone_radius_px': round(R, 2)},
        'semantic_colors': {
            'enemy_stroke': warn_colors.get('danger', '#D24A3C'),
            'enemy_deep': warn_colors.get('dangerDeep', '#5A1713'),
            'enemy_hatch': warn_colors.get('hatch', '#F2D8C4'),
            'friendly_bright': '#F6D79C',
            'friendly_amber': '#E8B36A',
            'pattern_cue': {
                'enemy': '移动虚线描边 + 内部 45° 斜纹 + 呼吸',
                'friendly': '实线双环 + 同心涟漪 + 8 向实线刻线（无斜纹/无移动虚线）',
            },
        },
        'variants': {},
    }
    sheet_rows = []
    for kind, label in SIM_ORDER:
        sim = simulate_img(img, kind)
        Image.fromarray((sim * 255 + 0.5).astype(np.uint8)).save(cdir / f'zone-{kind}.jpg', quality=92)
        # 语义色对比度（线性相对亮度 → WCAG 对比度）
        y_e_stroke = simulate_color(enemy_stroke, kind)
        y_e_deep = simulate_color(enemy_deep, kind)
        y_e_hatch = simulate_color(enemy_hatch, kind)
        y_f_bright = simulate_color(friendly_bright, kind)
        y_f_amber = simulate_color(friendly_amber, kind)
        # 渲染像素实测（线性相对亮度）
        lin = srgb_to_lin(sim)
        Y = lin @ np.array([0.2126, 0.7152, 0.0722])
        er = Y[em_ring]; fr = Y[fm_ring]
        ef = Y[em_fill]; ff = Y[fm_fill]
        er_p95 = float(np.percentile(er, 95))
        fr_p95 = float(np.percentile(fr, 95))
        metrics['variants'][kind] = {
            'label': label,
            'semantic_contrast_stroke_vs_friendly_bright': round(contrast(y_e_stroke, y_f_bright), 2),
            'semantic_contrast_stroke_vs_friendly_amber': round(contrast(y_e_stroke, y_f_amber), 2),
            'semantic_luminance': {
                'enemy_stroke': round(y_e_stroke, 4),
                'enemy_deep': round(y_e_deep, 4),
                'enemy_hatch': round(y_e_hatch, 4),
                'friendly_bright': round(y_f_bright, 4),
                'friendly_amber': round(y_f_amber, 4),
            },
            'rendered_ring_p95_luminance': {
                'enemy': round(er_p95, 4), 'friendly': round(fr_p95, 4),
                'contrast': round(contrast(er_p95, fr_p95), 2),
            },
            'rendered_fill_mean_luminance': {
                'enemy': round(float(ef.mean()), 4), 'friendly': round(float(ff.mean()), 4),
                'contrast': round(contrast(float(ef.mean()), float(ff.mean())), 2),
            },
        }
        sheet_rows.append((kind, label, sim, metrics['variants'][kind]))
    # 对比图拼版：正常 + 4 种色弱 + 灰度
    try:
        font = lambda s: ImageFont.truetype(FONT_CJK, s)
    except Exception:
        font = lambda s: ImageFont.load_default()
    CW, CH = 600, 338
    CROP = 190
    col_gap = 12
    sheet_w = 24 + CW + 16 + CROP + 12 + CROP + 24
    row_h = CH + 44
    header_h = 96
    sheet_h = header_h + len(sheet_rows) * row_h + 24
    sheet = Image.new('RGB', (sheet_w, sheet_h), (16, 28, 27))
    d = ImageDraw.Draw(sheet)
    d.text((20, 14), 'P19-08 · 敌方危险区 vs 玩家友方区：4 种色弱模拟 + 灰度对比', font=font(23), fill=(238, 222, 190))
    d.text((20, 48), '左：敌方危险区（红虚线 + 45°斜纹 + 呼吸）  右：玩家友方区（琥珀实线双环 + 同心涟漪 + 8向刻线）',
           font=font(13), fill=(170, 190, 180))
    d.text((20, 70), '同场景同一帧；四角小图为两区域等比放大。灰度下环带亮度对比度见各行右侧（目标 ≥3:1）。',
           font=font(12), fill=(150, 172, 164))
    # 从原图裁两个放大区域（用模拟后的图，保证色弱一致）
    cx_e, cy_e = int(e_c['sx']), int(e_c['sy'])
    cx_f, cy_f = int(f_c['sx']), int(f_c['sy'])
    cr = int(R * 1.28)
    def crop_box(cx, cy):
        x0 = max(0, min(w - 2 * cr, cx - cr)); y0 = max(0, min(h - 2 * cr, cy - cr))
        return (x0, y0, x0 + 2 * cr, y0 + 2 * cr)
    box_e = crop_box(cx_e, cy_e); box_f = crop_box(cx_f, cy_f)
    for i, (kind, label, sim, met) in enumerate(sheet_rows):
        y0 = header_h + i * row_h
        d.text((20, y0), label, font=font(15), fill=(238, 222, 190))
        sim_img = Image.fromarray((sim * 255 + 0.5).astype(np.uint8))
        full = sim_img.resize((CW, CH), Image.LANCZOS)
        sheet.paste(full, (24, y0 + 24))
        # crops
        ec = sim_img.crop(box_e).resize((CROP, CROP), Image.LANCZOS)
        fc = sim_img.crop(box_f).resize((CROP, CROP), Image.LANCZOS)
        ex = 24 + CW + 16
        sheet.paste(ec, (ex, y0 + 24))
        sheet.paste(fc, (ex + CROP + 12, y0 + 24))
        d.rectangle([ex, y0 + 24, ex + 82, y0 + 46], fill=(6, 16, 15))
        d.text((ex + 7, y0 + 26), '敌方放大', font=font(12), fill=(238, 222, 190))
        d.rectangle([ex + CROP + 12, y0 + 24, ex + CROP + 12 + 82, y0 + 46], fill=(6, 16, 15))
        d.text((ex + CROP + 19, y0 + 26), '友方放大', font=font(12), fill=(238, 222, 190))
        ring_c = met['rendered_ring_p95_luminance']['contrast']
        sem_c = met['semantic_contrast_stroke_vs_friendly_bright']
        d.text((ex, y0 + 24 + CROP + 4), f'灰度环带对比 {ring_c}:1 · 语义描边对比 {sem_c}:1',
               font=font(11), fill=(170, 190, 180))
    out_sheet = out_dir / 'colorblind_zones_compare.png'
    sheet.save(out_sheet)
    (evidence_dir / 'grayscale-contrast.json').write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding='utf-8')
    return out_sheet, metrics


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out-dir', default=str(DEFAULT_OUT))
    args = ap.parse_args()
    out_dir = pathlib.Path(args.out_dir)
    if not out_dir.is_absolute():
        out_dir = ROOT / out_dir
    evidence_dir = out_dir
    screens_dir = out_dir / 'screens'
    screens_dir.mkdir(parents=True, exist_ok=True)
    colorblind_dir = out_dir / 'colorblind'
    colorblind_dir.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    manifest = {
        'script': 'tools/p19_08_capture.py',
        'time': time.strftime('%Y-%m-%d %H:%M:%S'),
        'base': 'p18/integration4@ed41ebe',
        'viewports': [f'{w}x{h}' for w, h in VIEWPORTS],
        'scenes': SCENES,
        'screenshots': [],
        'errors': {},
    }
    try:
        with sync_playwright() as pw:
            kw = {'headless': True, 'args': ['--no-sandbox', '--use-gl=swiftshader']}
            cp = chrome_path()
            if cp:
                kw['executable_path'] = cp
            br = pw.chromium.launch(**kw)
            try:
                all_errs = []
                for vw, vh in VIEWPORTS:
                    for scene in SCENES:
                        ctx, page, errs = open_page(br, base, vw, vh)
                        info = page.evaluate('([k,w,h]) => window.__P1908C.shot(k,w,h)', [scene, vw, vh])
                        path = screens_dir / f'{vw}x{vh}-{scene}.png'
                        page.screenshot(path=str(path))
                        manifest['screenshots'].append({
                            'file': str(path.relative_to(ROOT)),
                            'viewport': [vw, vh], 'scene': scene, 'info': info,
                        })
                        if errs:
                            all_errs.extend([f'{vw}x{vh}/{scene}: {e}' for e in errs])
                        print(f'shot {vw}x{vh} {scene}: {path.name} errs={len(errs)}', flush=True)
                        ctx.close()
                # 色弱/灰度对照（1280×720）
                ctx, page, errs = open_page(br, base, 1280, 720)
                warn = page.evaluate("async () => { const m = await import('/js/artstyle.js'); return m.WARN; }")
                info = page.evaluate('() => window.__P1908C.zonePair(1280, 720)')
                raw = colorblind_dir / 'zone_pair_raw.png'
                page.screenshot(path=str(raw))
                if errs:
                    all_errs.extend([f'colorblind: {e}' for e in errs])
                ctx.close()
                sheet, metrics = build_colorblind_and_metrics(raw, info, warn, out_dir, evidence_dir)
                manifest['colorblind'] = {
                    'raw_scene': str(raw.relative_to(ROOT)),
                    'compare_sheet': str(sheet.relative_to(ROOT)),
                    'simulations': [k for k, _ in SIM_ORDER],
                    'contrast_json': str((evidence_dir / 'grayscale-contrast.json').relative_to(ROOT)),
                }
                manifest['errors']['browser'] = all_errs
                print('colorblind sheet:', sheet.name, 'errors', len(all_errs), flush=True)
            finally:
                br.close()
    finally:
        srv.shutdown()
    (out_dir / 'capture-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print('CAPTURE DONE', len(manifest['screenshots']), 'screens; manifest:', out_dir / 'capture-manifest.json')
    return 0


if __name__ == '__main__':
    sys.exit(main())
