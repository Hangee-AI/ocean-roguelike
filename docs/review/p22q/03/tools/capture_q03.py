#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q03 战斗可读性 · 三视口证据采集（before/after）。

用法：
  python3 docs/review/p22q/03/tools/capture_q03.py --root . --mode after
  python3 docs/review/p22q/03/tools/capture_q03.py --root /workspace/ocean-baseline --mode before --only normal,dense

输出（--out 默认 docs/review/p22q/03）：
  scenes/{after|before}_normal_<vp>.jpg
  scenes/{after|before}_dense_<vp>.jpg
  scenes/after_boss_<biome>_telegraph_<vp>.jpg
  scenes/after_boss_<biome>_phase2_1280x720.jpg
  scenes/after_telegraph_1280x720.jpg / after_edge_cue_1280x720.jpg
  scenes/dense_1280x720_{gray,deuteranopia,protanopia}.jpg
  metrics_<mode>.json
  semantic_legend.jpg / semantic_simulations.jpg
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import math
import pathlib
import socket
import threading

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

CHROME = "/opt/google/chrome/chrome"
VIEWPORTS = [("1280x720", 1280, 720), ("960x540", 960, 540), ("844x390", 844, 390)]
SEED_BIOMES = [("reef", "scan0"), ("ice", "scan29"), ("village", "scan2"), ("graveyard", "scan1"), ("trench", "scan11")]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


class QuietSrv(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address): pass


def start_server(root):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    srv = QuietSrv(("127.0.0.1", port), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


PREP = r"""async () => {
  const g = window.__game;
  g.running = false;
  try { await document.fonts.ready; } catch (e) {}
  try { g.images.ensureIcons && g.images.ensureIcons(); } catch (e) {}
  try { if (g.images.ensureP20) { const a = await g.images.ensureP20(); if (a) await a.preload(); } } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 8000) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    if (!imgs.some((im) => im && !im.__ready)) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  g.sound.update = () => {}; g.sound.play = () => {};
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
}"""

START = r"""() => {
  const g = window.__game;
  if (g.scene !== 'menu') g._toMenu();
  g.menu._closeModals && g.menu._closeModals();
  g.menu.showCodex = false;
  g.menu.selectedMode = Math.max(0, g.menu.modes.findIndex((m) => m.id === 'solo'));
  g.menu.selectedShip = Math.max(0, g.menu.ships.findIndex((s) => s.id === 'sail'));
  g.startRun();
  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.levelup && g.levelup.active) g.levelup.close();
  if (g.contracts && g.contracts.activeOffer && g.contracts.disposeRun) g.contracts.disposeRun();
  g._openingCard = true; g._evoPityUsed = true;
  const p = g.players[0];
  p.pendingLevels = 0; g._pendingLevels = 0; p.ship.invincible = 9999;
  g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.banner = null;
  g.hud.floaters.length = 0; g.hud.impacts.length = 0; g.hud.feed.length = 0;
  g.hud.hideBanner = true;
  return { biome: g.mapGen.map.biome, w: g.viewW, h: g.viewH, safe: g.safe };
}"""

NORMAL_SETUP = r"""() => {
  const g = __game, p = g.players[0];
  const c = g.mapGen.map.center;
  p.ship.x = c.x; p.ship.y = c.y; p.ship.angle = 0; p.ship.vx = 0; p.ship.vy = 0;
  p.ship.invincible = 9999; p.ship.hp = p.ship.maxHp * 0.82;
  g.camera.x = c.x - g.camera.viewW / 2; g.camera.y = c.y - g.camera.viewH / 2;
  g.director.time = 42; if (g.hud) g.hud.time = 42;
  p.level = 4; p.xp = 14; p.nextXp = 27;
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  Object.assign(p.weapons, { broadside: 3, lightning: 2, frost: 1, tether: 2 });
  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
  for (const k of ['lightning', 'frost', 'tether']) if (p[k] && p[k].setLevel) p[k].setLevel(p.weapons[k]);
  p.buffs.raft = 2.8;
  p.buffs.light = 0;
  if (p.surge) { p.surge.meter = 4; p.surge.cd = 0; p.surge.activeT = 0; }
  g.hud.score = 420; g.director.totalKills = 37; g.hud.combo = 7; g.hud.comboT = 2.0;
  g.hud.feed.length = 0; g.hud.floaters.length = 0; g.hud.impacts.length = 0;
  g.hud.banner = null; g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.hideBanner = true;
  g.fishSchool.fishes.length = 0; g.fishSchool.projectiles.length = 0; g.fishSchool.zones.length = 0;
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    const f = g.fishSchool._makeKind(c.x + Math.cos(a) * (120 + (i % 3) * 26), c.y + Math.sin(a) * (95 + (i % 2) * 22), i % 4 === 0 ? 'swift' : 'common', 2);
    f.hp = 120; f.maxHp = 120;
    g.fishSchool.fishes.push(f);
  }
  g.sea.time = 2.5;
  for (let i = 0; i < 5; i++) g._dropXp({ x: c.x + Math.cos(i * 1.25 + 0.4) * 132, y: c.y + Math.sin(i * 1.25 + 0.4) * 96, xp: 1 });
  p.ship.invincible = 0;
  g.render(); g.render();
  return { w: g.viewW, h: g.viewH };
}"""

DENSE_SETUP = r"""() => {
  const g = __game, p = g.players[0];
  const c = g.mapGen.map.center;
  p.ship.x = c.x; p.ship.y = c.y; p.ship.angle = 0; p.ship.vx = 0; p.ship.vy = 0;
  p.ship.invincible = 9999; p.ship.hp = p.ship.maxHp * 0.7;
  g.camera.x = c.x - g.camera.viewW / 2; g.camera.y = c.y - g.camera.viewH / 2;
  g.director.time = 76; if (g.hud) g.hud.time = 76;
  p.level = 7; p.xp = 12; p.nextXp = 32;
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  Object.assign(p.weapons, { broadside: 3, lightning: 2, frost: 1 });
  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
  if (p.frost && p.frost.setLevel) p.frost.setLevel(1);
  if (p.lightning && p.lightning.setLevel) p.lightning.setLevel(2);
  p.buffs.raft = 1.8;
  g.hud.score = 860; g.director.totalKills = 74; g.hud.combo = 12; g.hud.comboT = 2.2;
  g.hud.surgeFlash = 0; g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.banner = null; g.hud.hideBanner = true;
  g.fishSchool.fishes.length = 0; g.fishSchool.projectiles.length = 0; g.fishSchool.zones.length = 0;
  for (let i = 0; i < 42; i++) {
    const a = i * 2.399, rad = 95 + (i % 5) * 42;
    const type = i % 5 === 0 ? 'ink' : 'water';
    const r = type === 'ink' ? 12 : 11;
    g.fishSchool.projectiles.push({
      type, x: c.x + Math.cos(a) * rad, y: c.y + Math.sin(a) * rad,
      vx: -Math.cos(a) * 22, vy: -Math.sin(a) * 22, r, life: 1.6, dmg: 2,
      puddleRadius: 78, puddleTime: 3.2, puddleDrag: 0.8, playerId: 0,
    });
  }
  g.fishSchool.zones.push({ type: 'ink', x: c.x + 150, y: c.y + 40, r: 78, t: 1.4, max: 2.2, drag: 0.8 });
  g.fishSchool.zones.push({ type: 'press', x: c.x - 150, y: c.y - 60, r: 88, t: 1.2, max: 2.2, drag: 1.5, push: 160 });
  for (let i = 0; i < 8; i++) {
    const f = g.fishSchool._makeKind(c.x + Math.cos(i * 0.78) * 150, c.y + Math.sin(i * 0.78) * 110, 'common', 2);
    f.hp = 80; f.maxHp = 80; g.fishSchool.fishes.push(f);
  }
  for (let i = 0; i < 12; i++) g._dropXp({ x: c.x + Math.cos(i * 0.52 + 0.3) * (130 + (i % 3) * 22), y: c.y + Math.sin(i * 0.52 + 0.3) * (100 + (i % 2) * 18), xp: 1 });
  g.vfx.clear(); g.fx.clear();
  p.cannon.timer = 0.3;
  for (let i = 0; i < 6; i++) {
    const a = 0.2 + i * 0.12;
    p.cannon.bullets.push({ x: c.x + Math.cos(a) * 50, y: c.y + Math.sin(a) * 50, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, life: 1, damage: 10, follow: false, heavy: false, pierce: 0, pierceLeft: 0, hitSet: null, lastHit: null });
  }
  p.ship.invincible = 0;
  g.render(); g.render();
  return { projectiles: g.fishSchool.projectiles.length, orbs: g.xpOrbs.length, bullets: g.cannon.bullets.length };
}"""

TELEGRAPH_SETUP = r"""() => {
  const g = __game, p = g.players[0];
  const c = g.mapGen.map.center;
  p.ship.x = c.x; p.ship.y = c.y; p.ship.invincible = 9999;
  g.camera.x = c.x - g.camera.viewW / 2; g.camera.y = c.y - g.camera.viewH / 2;
  g.fishSchool.fishes.length = 0; g.fishSchool.projectiles.length = 0; g.fishSchool.zones.length = 0;
  g.hud.banner = null; g.hud.hideBanner = true; g.hud.intro = null; g.hud.bossIntro = null;
  const mk = (kind, affix, dx, dy) => g.fishSchool._makeKind(c.x + dx, c.y + dy, kind, 3, 1, affix);
  const eel = mk('eel', null, -150, -10); eel.zapCharge = 0.5; eel.zapAng = 0.2; eel.tel = 0.55;
  const puf = mk('puffer', null, 135, 60); puf.puff = 0.55; puf.tel = 0.6;
  const ram = mk('rammer', null, 0, -145); ram.rushWindup = 0.7; ram.rushAng = Math.PI / 2; ram.tel = 0.75;
  const el = mk('elite', 'static', 160, -95); el.affixCharge = 0.8; el.tel = 0.7;
  const tp = mk('elite', 'tidecaller', -120, 115); tp.affixCharge = 0.7; tp.tel = 0.62;
  g.fishSchool.fishes.push(eel, puf, ram, el, tp);
  p.ship.invincible = 0;
  g.render(); g.render();
  const list = g._readabilityThreats ? g._readabilityThreats(g.camera) : [];
  return { threatCount: list.length, labels: list.map((x) => x.label) };
}"""

EDGE_SETUP = r"""() => {
  const g = __game, p = g.players[0];
  const c = g.mapGen.map.center;
  p.ship.x = c.x; p.ship.y = c.y; p.ship.invincible = 9999;
  g.camera.x = c.x - g.camera.viewW / 2; g.camera.y = c.y - g.camera.viewH / 2;
  g.hud.banner = null; g.hud.hideBanner = true; g.hud.intro = null; g.hud.bossIntro = null;
  g.fishSchool.fishes.length = 0; g.fishSchool.projectiles.length = 0; g.fishSchool.zones.length = 0;
  const ram = g.fishSchool._makeKind(c.x + 780, c.y - 30, 'rammer', 3);
  ram.rushWindup = 0.8; ram.rushAng = Math.PI; ram.tel = 0.5;
  const el = g.fishSchool._makeKind(c.x - 790, c.y + 140, 'elite', 3, 1, 'reaver');
  el.reaverCharge = 0.7; el.tel = 0.65;
  const eel = g.fishSchool._makeKind(c.x - 120, c.y - 480, 'eel', 3);
  eel.zapCharge = 0.5; eel.tel = 0.5;
  g.fishSchool.fishes.push(ram, el, eel);
  p.ship.invincible = 0;
  g.render(); g.render();
  const list = g._readabilityThreats ? g._readabilityThreats(g.camera) : [];
  return { threatCount: list.length, labels: list.map((x) => x.label) };
}"""

LAYOUT_PROBE = r"""async () => {
  const g = __game, p = g.players[0];
  const mod = await import('./js/actions.js');
  const sa = g.safe || { top: 0, left: 0, right: 0, bottom: 0 };
  const sw = Math.max(160, g.viewW - sa.left - sa.right);
  const sh = Math.max(160, g.viewH - sa.top - sa.bottom);
  const layout = mod.controlLayout(sw, sh, 0, 1, 'streamlined');
  const pause = g._pauseBtnRect(sw, sh);
  const boss = g.hud._bossBarRect(sw, sh);
  const tight = sh < 470;
  const rects = [
    { name: 'pause', x: pause.x, y: pause.y, w: pause.w, h: pause.h },
    { name: 'boss', x: boss.x, y: boss.y, w: boss.w, h: boss.h },
    { name: 'right_hud', x: sw - 160, y: 14, w: 150, h: tight ? 58 : 64 },
  ];
  const circles = [];
  for (const [k, v] of Object.entries(layout)) {
    if (v) circles.push({ name: k, x: v.x, y: v.y, r: v.r });
  }
  const hud = g.hud._lastLayout && g.hud._lastLayout.L;
  const leftBox = hud ? { name: 'left_hud', x: hud.bx - 4, y: hud.by - 4, w: Math.max(hud.bw + hud.badge + 8, 150), h: hud.statusY + (hud.statusH || 0) - hud.by + 8 } : null;
  const inBounds = [];
  for (const r of rects) {
    inBounds.push({ name: r.name, ok: r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= sw + 0.5 && r.y + r.h <= sh + 0.5, r });
  }
  for (const c of circles) {
    inBounds.push({ name: c.name, ok: c.x - c.r >= -0.5 && c.y - c.r >= -0.5 && c.x + c.r <= sw + 0.5 && c.y + c.r <= sh + 0.5, r: c });
  }
  const overlaps = [];
  for (let i = 0; i < circles.length; i++) {
    for (let j = i + 1; j < circles.length; j++) {
      const a = circles[i], b = circles[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < a.r + b.r + 4) overlaps.push({ a: a.name, b: b.name, d: +d.toFixed(1), need: a.r + b.r + 4 });
    }
  }
  for (const c of circles) {
    for (const r of rects) {
      const nx = Math.max(r.x, Math.min(c.x, r.x + r.w));
      const ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
      const d = Math.hypot(c.x - nx, c.y - ny);
      if (d < c.r + 4) overlaps.push({ a: c.name, b: r.name, d: +d.toFixed(1), need: c.r + 4 });
    }
  }
  if (leftBox) {
    for (const r of rects) {
      if (!(leftBox.x + leftBox.w <= r.x || leftBox.x >= r.x + r.w || leftBox.y + leftBox.h <= r.y || leftBox.y >= r.y + r.h)) {
        overlaps.push({ a: 'left_hud', b: r.name });
      }
    }
    for (const c of circles) {
      const nx = Math.max(leftBox.x, Math.min(c.x, leftBox.x + leftBox.w));
      const ny = Math.max(leftBox.y, Math.min(c.y, leftBox.y + leftBox.h));
      if (Math.hypot(c.x - nx, c.y - ny) < c.r + 4) overlaps.push({ a: c.name, b: 'left_hud' });
    }
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      if (!(a.x + a.w <= b.x || a.x >= b.x + b.w || a.y + a.h <= b.y || a.y >= b.y + b.h)) {
        overlaps.push({ a: a.name, b: b.name });
      }
    }
  }
  const visibleOldPanels = [];
  if (g.hud._renderMinimalCombatHud) visibleOldPanels.push('minimal');
  const state = {
    viewport: { w: g.viewW, h: g.viewH },
    safe: sa,
    layout, pause, boss,
    hud_obstacles: (g.hud.hudObstacles ? g.hud.hudObstacles(sw, sh, g.hudExtra(p), { ship: p.ship, player: p, count: 1 }) : []).length,
    inBounds, overlaps,
    minimal: !!g.hud._renderMinimalCombatHud,
  };
  return state;
}"""

BOSS_PREP = r"""() => {
  const g = __game, p = g.players[0], b = g.boss;
  const c = g.mapGen.map.center;
  p.ship.x = c.x; p.ship.y = c.y; p.ship.invincible = 9999; p.ship.hp = p.ship.maxHp;
  g.camera.x = c.x - g.camera.viewW / 2; g.camera.y = c.y - g.camera.viewH / 2;
  g.director.time = 138; if (g.hud) { g.hud.time = 138; g.hud.banner = null; g.hud.intro = null; g.hud.evo = null; g.hud.hideBanner = true; }
  g.fishSchool.fishes.length = 0; g.fishSchool.projectiles.length = 0; g.fishSchool.zones.length = 0;
  b.spawn({ x: c.x + 150, y: c.y - 30 }); b.spawnT = 1;
  g.hud.bossIntro = null; g._bossIntroWas = false; g._bossTrans = null;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  let state = b.state;
  for (let i = 0; i < 500; i++) {
    g.update(1 / 30);
    g.hud.bossIntro = null; g._bossIntroWas = false; g._bossTrans = null; g.hitstop = 0; g.slowmo = 0;
    if (b.state === 'telegraph' && b.timer > 0.25 && b.timer < (b.telegraphDur || 1) * 0.7) { state = b.state; break; }
  }
  b.timer = Math.max(b.timer, 0.45);
  p.ship.invincible = 0;
  g.render();
  return { type: b.type, name: b.name, state: b.state, attack: b.attack, telegraph: b.telegraphDur, timer: +b.timer.toFixed(2) };
}"""

BOSS_PHASE = r"""() => {
  const g = __game, p = g.players[0], b = g.boss;
  g._bossTrans = null; g.hud.bossIntro = null; g._bossIntroWas = false;
  if (b.state === 'dead' || b.state === 'leave') { b.spawn({ x: p.ship.x + 150, y: p.ship.y - 30 }); b.spawnT = 1; b.state = 'recover'; b.timer = 0.01; }
  b.hp = b.maxHp * 0.32;
  g.events.length = 0;
  if (!b.enraged && !b.tide) b._enrage(g.events, [p.ship]);
  for (let i = 0; i < 6; i++) { g.update(1 / 30); g._bossTrans = null; g.hud.bossIntro = null; g._bossIntroWas = false; }
  b.timer = 0.45;
  p.ship.invincible = 0;
  g.render();
  return { enraged: b.enraged, tide: b.tide, phase: b.tide ? 2 : 1, state: b.state };
}"""

TELEGRAPH_METRICS = r"""async () => {
  const content = await import('./js/content.js');
  const cfg = await import('./js/config.js');
  const er = await import('./js/enemyRoles.js');
  const defs = [];
  const FB = content.FISH_BEHAVIOR || {};
  const AI = content.FISH_AI || {};
  const NE = er.NEW_ELITE_AI || content.NEW_ELITE_AI || {};
  const C = cfg.CONFIG;
  if (content.FISH_BEHAVIOR) {
    if (FB.swift) defs.push({ name: '梭鱼突刺 swift chargeWindup', sec: FB.swift.chargeWindup });
    if (FB.eel) defs.push({ name: '电鳗蓄电 eel charge', sec: FB.eel.charge });
    if (FB.armored) defs.push({ name: '铁甲鱼压击 armored pressTime', sec: AI.armored && AI.armored.pressTime });
    if (FB.elite) {
      defs.push({ name: '精英雷躯 staticCharge', sec: FB.elite.staticCharge });
      defs.push({ name: '精英唤潮 tideSummonCharge', sec: FB.elite.tideSummonCharge });
      defs.push({ name: '精英毒棘 venomCd? (接触光环)', sec: FB.elite.venomCd });
    }
  }
  if (AI.common) defs.push({ name: '游鱼冲刺 dashWindup', sec: AI.common.dashWindup });
  if (AI.rammer) defs.push({ name: '裂礁鱼冲撞 rammer windup', sec: AI.rammer.windup });
  if (AI.siphon) defs.push({ name: '潮喷贝 siphon charge', sec: AI.siphon.charge });
  if (AI.herald) defs.push({ name: '鸣潮鱼 herald charge', sec: AI.herald.charge });
  if (AI.angler) {
    defs.push({ name: '灯鮟鱇墨袭 ink charge', sec: AI.angler.ink.charge });
    defs.push({ name: '灯鮟鱇召唤 summon charge', sec: AI.angler.summon.charge });
  }
  if (NE.warden) defs.push({ name: '令旗官 warden pulseCharge', sec: NE.warden.pulseCharge });
  if (NE.bulwark) defs.push({ name: '礁甲卫 bulwark charge', sec: NE.bulwark.charge });
  if (NE.reaver) defs.push({ name: '断潮猎手 reaver charge', sec: NE.reaver.charge });
  if (C.fish && C.fish.kinds && C.fish.kinds.puffer) defs.push({ name: '河豚引爆 fuse', sec: C.fish.kinds.puffer.puff.fuse });
  if (C.fish && C.fish.kinds && C.fish.kinds.angler) defs.push({ name: '灯鮟鱇诱灯 lure charge', sec: C.fish.kinds.angler.lure.charge });
  if (C.boss) {
    defs.push({ name: '旧巨兽 telegraph', sec: C.boss.telegraph });
    defs.push({ name: '旧巨兽 enrageTelegraph', sec: C.boss.enrageTelegraph });
  }
  const BB = content.BIOME_BOSSES || {};
  for (const [k, v] of Object.entries(BB)) {
    defs.push({ name: `Boss ${k} telegraph`, sec: v.telegraph });
    defs.push({ name: `Boss ${k} enrageTelegraph`, sec: v.enrageTelegraph });
    if (v.iceFalls) defs.push({ name: `Boss ${k} iceFalls warning`, sec: v.iceFalls.warning });
    if (v.falls) defs.push({ name: `Boss ${k} falls warning`, sec: v.falls.warning });
  }
  const sorted = defs.filter((d) => d.sec != null).sort((a, b) => a.sec - b.sec);
  let bossGuard = null;
  try {
    const g = window.__game, p = g.players[0], b = g.boss;
    const c = g.mapGen.map.center;
    p.ship.x = c.x; p.ship.y = c.y; p.ship.invincible = 9999;
    g.fishSchool.fishes.length = 0; g.fishSchool.projectiles.length = 0;
    b.spawn({ x: c.x + 150, y: c.y }); b.spawnT = 1; b.state = 'telegraph'; b.timer = 0.6;
    g.hud.bossIntro = null; g._bossIntroWas = false; g._bossTrans = null; g.hitstop = 0;
    g.events.length = 0;
    g.update(1 / 30);
    bossGuard = { hold: !!g.fishSchool._holdNewAttacks, budget: g.fishSchool._atkBudget, bossState: b.state };
  } catch (e) { bossGuard = { error: String(e) }; }
  return { min: sorted[0] || null, under03: sorted.filter((d) => d.sec < 0.3), all: sorted, bossGuard };
}"""


def shot(page, path, quality=84):
    path.parent.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(path), type="jpeg", quality=quality)


def open_page(browser, base, seed, vp):
    ctx = browser.new_context(viewport={"width": vp[0], "height": vp[1]})
    page = ctx.new_page()
    page.set_default_timeout(120000)
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    page.goto(f"{base}/preview.html?seed={seed}&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.evaluate(PREP)
    page.evaluate(START)
    return ctx, page, errs


def capture_normal_dense(browser, base, out_dir, mode):
    out = {"viewports": {}}
    for name, w, h in VIEWPORTS:
        ctx, page, errs = open_page(browser, base, "scan0", (w, h))
        page.evaluate(NORMAL_SETUP)
        shot(page, out_dir / "scenes" / f"{mode}_normal_{name}.jpg")
        layout = page.evaluate(LAYOUT_PROBE)
        page.evaluate("() => { const g = __game; g.paused = true; g.render(); g.render(); }")
        shot(page, out_dir / "scenes" / f"{mode}_pause_{name}.jpg")
        page.evaluate("() => { const g = __game; g.paused = false; }")
        page.evaluate(DENSE_SETUP)
        shot(page, out_dir / "scenes" / f"{mode}_dense_{name}.jpg")
        out["viewports"][name] = {"layout": layout, "errors": errs[:3]}
        ctx.close()
    return out


def capture_bosses(browser, base, out_dir, mode):
    out = {}
    for biome, seed in SEED_BIOMES:
        for name, w, h in VIEWPORTS:
            ctx, page, errs = open_page(browser, base, seed, (w, h))
            prep = page.evaluate(BOSS_PREP)
            shot(page, out_dir / "scenes" / f"{mode}_boss_{biome}_telegraph_{name}.jpg")
            key = f"{biome}@{name}"
            out[key] = {"prep": prep, "errors": errs[:2]}
            if name == "1280x720":
                ph = page.evaluate(BOSS_PHASE)
                shot(page, out_dir / "scenes" / f"{mode}_boss_{biome}_phase2_1280x720.jpg")
                out[key]["phase"] = ph
            ctx.close()
    return out


def capture_special(browser, base, out_dir, mode):
    out = {}
    vp = (1280, 720)
    ctx, page, errs = open_page(browser, base, "scan0", vp)
    out["telegraph"] = page.evaluate(TELEGRAPH_SETUP)
    shot(page, out_dir / "scenes" / f"{mode}_telegraph_1280x720.jpg")
    out["edge"] = page.evaluate(EDGE_SETUP)
    shot(page, out_dir / "scenes" / f"{mode}_edge_cue_1280x720.jpg")
    out["errors"] = errs[:3]
    ctx.close()
    return out


# ---------------- image simulations / semantic legend ----------------
def simulate_colorblind(arr, kind):
    x = arr.astype(np.float32)
    if kind == "gray":
        y = 0.299 * x[..., 0] + 0.587 * x[..., 1] + 0.114 * x[..., 2]
        return np.stack([y, y, y], axis=-1).clip(0, 255).astype(np.uint8)
    if kind == "deuteranopia":
        m = np.array([[0.625, 0.375, 0.0], [0.700, 0.300, 0.0], [0.0, 0.300, 0.700]], dtype=np.float32)
    else:
        m = np.array([[0.567, 0.433, 0.0], [0.558, 0.442, 0.0], [0.0, 0.242, 0.758]], dtype=np.float32)
    y = x @ m.T
    return np.clip(y, 0, 255).astype(np.uint8)


def make_simulations(out_dir):
    src = out_dir / "scenes" / "after_dense_1280x720.jpg"
    res = {}
    if src.exists():
        im = Image.open(src).convert("RGB")
        arr = np.asarray(im)
        for kind in ["gray", "deuteranopia", "protanopia"]:
            sim = Image.fromarray(simulate_colorblind(arr, kind))
            p = out_dir / "scenes" / f"dense_1280x720_{kind}.jpg"
            sim.save(p, "JPEG", quality=84, optimize=True)
            res[kind] = str(p.name)
            crop = sim.crop((im.width // 2 - 280, im.height // 2 - 170, im.width // 2 + 280, im.height // 2 + 170))
            crop.save(out_dir / "scenes" / f"dense_1280x720_{kind}_center.jpg", "JPEG", quality=86, optimize=True)
    # semantic legend
    W, H = 1080, 720
    img = Image.new("RGB", (W, H), (8, 20, 24))
    dr = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 15)
        font_s = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 12)
    except Exception:
        font = ImageFont.load_default(); font_s = font
    items = [
        ("friendly", "FRIENDLY BULLET", "#FFF6E4", "#F0C36A", "long arrow + diamond core"),
        ("enemy", "ENEMY BULLET", "#E26A56", "#FFE8DC", "dark round core + 4 spikes + ring"),
        ("pickup", "PICKUP", "#6FBDB1", "#F0C36A", "diamond + breathing ring"),
        ("danger", "DANGER ZONE", "#D24A3C", "#F2D8C4", "hatched fill + dashed border"),
        ("shield", "SHIELD/BLOCK", "#F0C36A", "#FFF6E4", "double solid arcs + ticks"),
        ("heal", "HEAL", "#8FE8A8", "#D8FFE0", "plus + rising crosses"),
        ("bossWarn", "BOSS WARNING", "#FF9A82", "#F2D8C4", "hatch + double edge + wedge"),
    ]
    def draw_item(d, idx, ox, oy):
        key, label, col, acc, desc = items[idx]
        rgb = tuple(int(col.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
        ar = tuple(int(acc.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
        cx, cy = ox + 70, oy + 62
        if key == "friendly":
            d.polygon([(cx + 25, cy), (cx - 12, cy - 9), (cx - 18, cy), (cx - 12, cy + 9)], fill=rgb, outline=(6, 22, 27))
            d.ellipse((cx - 4, cy - 4, cx + 4, cy + 4), fill=ar)
            d.line((cx - 50, cy - 4, cx - 26, cy - 2), fill=ar, width=2)
            d.line((cx - 50, cy + 4, cx - 26, cy + 2), fill=ar, width=2)
        elif key == "enemy":
            r = 18
            d.ellipse((cx - r * 1.5, cy - r * 1.5, cx + r * 1.5, cy + r * 1.5), outline=ar, width=2)
            for k in range(4):
                a = k * math.pi / 2 + 0.78
                d.line((cx + math.cos(a) * r, cy + math.sin(a) * r, cx + math.cos(a) * r * 1.5, cy + math.sin(a) * r * 1.5), fill=rgb, width=3)
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(10, 31, 37), outline=rgb, width=3)
            d.polygon([(cx + 10, cy), (cx - 5, cy - 6), (cx - 2, cy), (cx - 5, cy + 6)], fill=ar)
        elif key == "pickup":
            d.ellipse((cx - 26, cy - 26, cx + 26, cy + 26), outline=rgb, width=2)
            d.polygon([(cx, cy - 16), (cx + 14, cy), (cx, cy + 16), (cx - 14, cy)], fill=rgb, outline=(6, 22, 27))
            d.ellipse((cx - 4, cy - 4, cx + 4, cy + 4), fill=ar)
        elif key == "danger":
            for x in range(ox + 8, ox + 132, 11):
                d.line((x, oy + 18, x - 30, oy + 106), fill=ar, width=2)
            d.rounded_rectangle((ox + 4, oy + 14, ox + 136, oy + 110), radius=8, outline=rgb, width=3)
        elif key == "shield":
            d.arc((cx - 30, cy - 30, cx + 30, cy + 30), 20, 160, fill=(6, 22, 27), width=7)
            d.arc((cx - 30, cy - 30, cx + 30, cy + 30), 20, 160, fill=rgb, width=3)
            d.arc((cx - 22, cy - 22, cx + 22, cy + 22), 200, 340, fill=rgb, width=2)
        elif key == "heal":
            d.line((cx - 15, cy, cx + 15, cy), fill=(6, 22, 27), width=8)
            d.line((cx, cy - 15, cx, cy + 15), fill=(6, 22, 27), width=8)
            d.line((cx - 15, cy, cx + 15, cy), fill=rgb, width=4)
            d.line((cx, cy - 15, cx, cy + 15), fill=rgb, width=4)
        else:
            for x in range(ox + 8, ox + 132, 11):
                d.line((x, oy + 18, x - 30, oy + 106), fill=ar, width=2)
            d.rounded_rectangle((ox + 4, oy + 14, ox + 136, oy + 110), radius=8, outline=rgb, width=2)
            d.rounded_rectangle((ox + 9, oy + 19, ox + 131, oy + 105), radius=6, outline=ar, width=1)
            d.polygon([(cx, cy - 14), (cx + 15, cy + 10), (cx - 15, cy + 10)], fill=rgb, outline=(6, 22, 27))
    for i, (key, label, col, acc, desc) in enumerate(items):
        ox = 20 + (i % 2) * 530
        oy = 20 + (i // 2) * 136
        dr.rectangle((ox, oy, ox + 150, oy + 124), fill=(10, 28, 32), outline=(30, 60, 64))
        draw_item(dr, i, ox, oy)
        dr.text((ox + 162, oy + 18), label, fill=(240, 230, 210), font=font)
        dr.text((ox + 162, oy + 42), desc, fill=(200, 215, 210), font=font_s)
        dr.text((ox + 162, oy + 64), col + "  /  " + acc, fill=tuple(int(col.lstrip("#")[j:j + 2], 16) for j in (0, 2, 4)), font=font_s)
    img.save(out_dir / "semantic_legend.jpg", "JPEG", quality=86, optimize=True)
    # simulations of legend
    arr = np.asarray(img)
    sims = [Image.fromarray(simulate_colorblind(arr, k)) for k in ["gray", "deuteranopia", "protanopia"]]
    sheet = Image.new("RGB", (W, H * 3), (0, 0, 0))
    for i, sim in enumerate(sims):
        d = ImageDraw.Draw(sim)
        lab = ["GRAYSCALE", "DEUTERANOPIA", "PROTANOPIA"][i]
        d.rectangle((0, 0, 240, 30), fill=(4, 14, 18))
        d.text((10, 7), lab, fill=(240, 230, 210), font=font)
        sheet.paste(sim, (0, H * i))
    sheet.save(out_dir / "semantic_simulations.jpg", "JPEG", quality=84, optimize=True)
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(pathlib.Path(__file__).resolve().parents[5]))
    ap.add_argument("--out", default=str(pathlib.Path(__file__).resolve().parents[1]))
    ap.add_argument("--mode", default="after", choices=["before", "after"])
    ap.add_argument("--only", default="")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    out_dir = pathlib.Path(args.out).resolve()
    (out_dir / "scenes").mkdir(parents=True, exist_ok=True)
    only = set(x for x in args.only.split(",") if x)
    srv, base = start_server(root)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, headless=True,
                                         args=["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader"])
            try:
                metrics = {}
                if not only or "normal" in only or "dense" in only:
                    nd = capture_normal_dense(browser, base, out_dir, args.mode)
                    metrics["viewports"] = nd["viewports"]
                    print("normal/dense done", args.mode)
                if (not only or "bosses" in only) and args.mode == "after":
                    bs = capture_bosses(browser, base, out_dir, args.mode)
                    metrics["bosses"] = bs
                    print("bosses done", args.mode)
                if (not only or "special" in only) and args.mode == "after":
                    sp = capture_special(browser, base, out_dir, args.mode)
                    metrics["special"] = sp
                    metrics["telegraphs"] = page_eval_telegraph(browser, base)
                    print("special done", args.mode)
                if not only or "sim" in only:
                    metrics["simulations"] = make_simulations(out_dir)
                    print("sims done", args.mode)
                (out_dir / f"metrics_{args.mode}.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
            finally:
                browser.close()
    finally:
        srv.shutdown()
    print("capture complete:", args.mode, out_dir)


def page_eval_telegraph(browser, base):
    ctx, page, errs = open_page(browser, base, "scan0", (960, 540))
    res = page.evaluate(TELEGRAPH_METRICS)
    res["errors"] = errs[:2]
    ctx.close()
    return res


if __name__ == "__main__":
    main()
