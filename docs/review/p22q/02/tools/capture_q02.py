#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q02 打击反馈与镜头语言 · 证据采集（before/after 同机位）。

用法：
  python3 docs/review/p22q/02/tools/capture_q02.py --root . --mode after
  python3 docs/review/p22q/02/tools/capture_q02.py --root /workspace/ocean-baseline --mode before

输出（--out 默认 docs/review/p22q/02）：
  metrics_<mode>.json           反馈/镜头/数字/震动可测指标
  scenes/<mode>_*_1280x720.png  5 家族、5 Boss、进化、玩家侧、数字减量同机位截图
  families_sheet_<mode>.png     5 家族 0.5s 峰值帧对照表
  audio/family_*.wav            按 audio.js FAMILY_VOICES 参数离线合成的可听样本
  audio/families.wav            5 家族串听
  audio/families_sheet.png      波形/频谱对照
  audio_metrics.json            盲听区分特征（主频/能量/噪声比等）
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import math
import pathlib
import re
import socket
import struct
import threading
import time
import wave

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

CHROME = "/opt/google/chrome/chrome"
SEED_BIOMES = [
    ("reef", "scan0"),
    ("ice", "scan29"),
    ("village", "scan2"),
    ("graveyard", "scan1"),
    ("trench", "scan11"),
]
FAMILIES = [
    ("broadside", "BROADSIDE"),
    ("ram", "RAM"),
    ("area", "AREA/SUMMON"),
    ("control", "CONTROL/DRAG"),
    ("chain", "CHAIN/CLEAR"),
]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class QuietSrv(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server(root: pathlib.Path):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = QuietSrv(("127.0.0.1", port), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


PREP = r"""async () => {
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
  try { if (g.images.ensureP20) { const a = await g.images.ensureP20(); if (a) await a.preload(); } } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 8000) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    if (!imgs.some((im) => im && !im.__ready)) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  g.sound.update = () => {};
  if (!window.__origPlay) window.__origPlay = g.sound.play.bind(g.sound);
  g.sound.play = () => {};
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if ('_cinePause' in g) g._cinePause = 0;
}"""

START = r"""() => {
  const g = window.__game;
  if (g.scene !== 'menu') g._toMenu();
  g.menu._closeModals && g.menu._closeModals();
  g.menu.showCodex = false;
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  g.running = false;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if ('_cinePause' in g) g._cinePause = 0;
  if (g._cine) g._cine = null;
  if (g.levelup && g.levelup.active) g.levelup.close();
  if (g.contracts && g.contracts.activeOffer && g.contracts.disposeRun) g.contracts.disposeRun();
  g._openingCard = true;
  g._evoPityUsed = true;
  const p = g.players[0];
  p.pendingLevels = 0; g._pendingLevels = 0;
  p.ship.invincible = 9999;
  g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.banner = null;
  g.hud.floaters.length = 0; g.hud.impacts.length = 0;
  g.hud.feed.length = 0; g.hud.eliteMarks.length = 0;
  return { biome: g.mapGen.map.biome, template: g.mapGen.map.template };
}"""

CLEAR_SCENE = r"""() => {
  const g = window.__game, p = g.players[0];
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if ('_cinePause' in g) g._cinePause = 0;
  if (g._cine) g._cine = null;
  g.events.length = 0;
  if (g.vfx) g.vfx.clear();
  if (g.fx) g.fx.clear();
  g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.banner = null;
  g.hud.floaters.length = 0; g.hud.impacts.length = 0;
  g.hud.feed.length = 0; g.hud.combo = 0; g.hud.comboT = 0;
  g.hud.hideBanner = true;
  g.hud.hurtFx = 0; g.hud._lastLayout = null;
  p.ship.invincible = 9999;
  p.ship.hp = p.ship.maxHp;
  p.ship.vx = 0; p.ship.vy = 0;
  return true;
}"""

FAMILY_SETUP = r"""(family) => {
  const g = window.__game, p = g.players[0];
  const c = g.mapGen.map.center;
  p.ship.x = c.x; p.ship.y = c.y; p.ship.angle = 0; p.ship.vx = 0; p.ship.vy = 0;
  p.ship.invincible = 9999;
  const z = 1.5;
  g.camera.zoom = z;
  g.camera.viewW = g.viewW / z; g.camera.viewH = g.viewH / z;
  g.camera.x = c.x - g.camera.viewW / 2;
  g.camera.y = c.y - g.camera.viewH / 2;
  g.director.time = 16;
  if (g.hud) g.hud.time = 16;
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  const setW = (key, inst, lv) => {
    p.weapons[key] = lv;
    if (inst && inst.setLevel) inst.setLevel(lv);
  };
  setW('broadside', p.cannon, 1); p.cannon.setLevel(1);
  if (family === 'broadside') { setW('broadside', p.cannon, 3); p.cannon.timer = 0.001; }
  if (family === 'ram') { setW('charge', p.charge, 3); p.charge.timer = 0.001; p.ship.ramming = 0; }
  if (family === 'area') { setW('lantern', p.lantern, 3); p.lantern.timer = 0.01; }
  if (family === 'control') { setW('tether', p.tether, 3); p.tether.timer = 0.001; p.tether.links.length = 0; }
  if (family === 'chain') { setW('lightning', p.lightning, 3); p.lightning.timer = 0.001; p.lightning.bolts.length = 0; }
  g.fishSchool.fishes.length = 0;
  g.fishSchool.projectiles.length = 0;
  g.fishSchool.zones.length = 0;
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rad = family === 'ram' ? 95 : (family === 'area' ? 88 : (family === 'control' ? 132 : 105));
    const kind = i % 4 === 0 ? 'swift' : 'common';
    const f = g.fishSchool._makeKind(c.x + Math.cos(a) * rad, c.y + Math.sin(a) * rad, kind, 2);
    f.hp = 420; f.maxHp = 420; f.hitFlash = 0; f.knockImmune = false;
    g.fishSchool.fishes.push(f);
  }
  if (family === 'ram') {
    g.fishSchool.fishes.length = 0;
    for (let i = 0; i < 6; i++) {
      const f = g.fishSchool._makeKind(c.x + 64 + i * 16, c.y + (i - 2.5) * 13, 'common', 2);
      f.hp = 420; f.maxHp = 420; f.knockImmune = false;
      g.fishSchool.fishes.push(f);
    }
  }
  if (g.vfx) g.vfx.clear();
  if (g.fx) g.fx.clear();
  if (g.vfx) { g.vfx._frameKills = 0; }
  g.hud.floaters.length = 0; g.hud.impacts.length = 0;
  g.hud.banner = null; g.hud.intro = null; g.hud.hideBanner = true;
  g.hud.combo = 0; g.hud.comboT = 0;
  return true;
}"""

FAMILY_STEP = r"""(opts) => {
  const g = window.__game, p = g.players[0];
  const times = opts.times;
  for (let i = 0; i < times.length; i++) {
    const dt = i === 0 ? times[0] : times[i] - times[i - 1];
    g.update(dt);
    g.render();
  }
  return { t: opts.times[opts.times.length - 1], bolts: p.lightning ? p.lightning.bolts.length : 0,
    links: p.tether ? p.tether.links.length : 0, bullets: p.cannon ? p.cannon.bullets.length : 0,
    ramming: p.ship.ramming || 0, parts: g.vfx ? g.vfx.active : 0 };
}"""

BOSS_PREP = r"""() => {
  const g = window.__game, p = g.players[0], b = g.boss;
  const c = g.mapGen.map.center;
  p.ship.x = c.x; p.ship.y = c.y; p.ship.angle = 0; p.ship.vx = 0; p.ship.vy = 0;
  p.ship.invincible = 9999; p.ship.hp = p.ship.maxHp;
  g.camera.x = c.x - g.camera.viewW / 2;
  g.camera.y = c.y - g.camera.viewH / 2;
  g.director.time = 138;
  if (g.hud) { g.hud.time = 138; g.hud.banner = null; g.hud.intro = null; g.hud.evo = null; }
  g.fishSchool.fishes.length = 0;
  g.fishSchool.projectiles.length = 0;
  g.fishSchool.zones.length = 0;
  b.spawn({ x: c.x + 150, y: c.y - 30 });
  b.spawnT = 1;
  g.hud.bossIntro = null;
  g._bossIntroWas = false;
  g._bossTrans = null;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if ('_cinePause' in g) g._cinePause = 0;
  if (g._cine) g._cine = null;
  g.events.length = 0;
  let state = b.state;
  for (let i = 0; i < 500; i++) {
    g.update(1 / 30);
    g.hud.bossIntro = null; g._bossIntroWas = false; g._bossTrans = null;
    g.hitstop = 0; g.slowmo = 0; if ('_cinePause' in g) g._cinePause = 0;
    if (b.state === 'telegraph' && b.timer > 0.25 && b.timer < (b.telegraphDur || 1) * 0.7) { state = b.state; break; }
  }
  b.timer = Math.max(b.timer, 0.45);
  g.render();
  return { type: b.type, state: b.state, attack: b.attack, telegraph: b.telegraphDur, timer: +b.timer.toFixed(2) };
}"""

BOSS_PHASE = r"""() => {
  const g = window.__game, p = g.players[0], b = g.boss;
  g._bossTrans = null;
  if (b.state === 'dead' || b.state === 'leave') { b.spawn({ x: p.ship.x + 150, y: p.ship.y - 30 }); b.spawnT = 1; b.state = 'recover'; b.timer = 0.01; }
  b.hp = b.maxHp * 0.32;
  g.events.length = 0;
  if (!b.enraged && !b.tide) b._enrage(g.events, [p.ship]);
  let ok = false, info = {};
  for (let i = 0; i < 12; i++) {
    g.update(1 / 30);
    g._bossTrans = null;
    if (g.hud.bossIntro && g.hud.bossIntro.mode === 'rage' && g.hud.bossIntro.t > 0.12) { ok = true; break; }
  }
  const c = g._cine || {};
  const out = { ok, mode: g.hud.bossIntro ? g.hud.bossIntro.mode : null, introT: g.hud.bossIntro ? +g.hud.bossIntro.t.toFixed(2) : null,
    cineZoom: +(c.zoom || 0), cineTint: c.tint || null, cinePause: +(g._cinePause || 0), slowmo: +(g.slowmo || 0) };
  g.render();
  return out;
}"""

EVOLVE_SETUP = r"""() => {
  const g = window.__game, p = g.players[0];
  const c = g.mapGen.map.center;
  p.ship.x = c.x; p.ship.y = c.y; p.ship.angle = 0; p.ship.invincible = 9999;
  g.camera.x = c.x - g.camera.viewW / 2;
  g.camera.y = c.y - g.camera.viewH / 2;
  g.director.time = 72;
  if (g.hud) g.hud.time = 72;
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  p.weapons.broadside = 3; p.cannon.setLevel(3);
  p.cannon.evolved = false;
  p.pendingLevels = 0; g._pendingLevels = 0;
  if (g.levelup && g.levelup.active) g.levelup.close();
  if (g.contracts && g.contracts.activeOffer && g.contracts.disposeRun) g.contracts.disposeRun();
  g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.banner = null;
  g.hud.floaters.length = 0; g.hud.impacts.length = 0;
  g.events.length = 0;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if ('_cinePause' in g) g._cinePause = 0;
  if (g._cine) g._cine = null;
  const before = { hp: p.ship.hp, evo: g._evolvedCount ? g._evolvedCount(p) : 0 };
  g._evolve(p, 'broadside');
  const out = { before };
  const pausedAt = g._cinePause || 0;
  const cine = g._cine || {};
  out.cinePause = +pausedAt;
  out.cineZoom = +(cine.zoom || 0);
  out.cineTint = cine.tint || null;
  out.slowmo = +(g.slowmo || 0);
  out.hudEvoImmediate = !!g.hud.evo;
  for (let i = 0; i < 30; i++) {
    g.update(1 / 30);
    if (g.hud.evo && g.hud.evo.t >= 0.30) break;
  }
  out.hudEvo = g.hud.evo ? { name: g.hud.evo.name, t: +g.hud.evo.t.toFixed(2), dur: +g.hud.evo.dur.toFixed(2), variant: g.hud.evo.variant } : null;
  out.cineAfter = g._cine ? { zoom: +(g._cine.zoom || 0), tint: g._cine.tint || null, t: +g._cine.t.toFixed(2) } : null;
  out.cinePauseAfter = +(g._cinePause || 0);
  out.cannonEvolved = !!(p.cannon && p.cannon.evolved);
  out.pendingFx = (g._pendingEvoFx || []).length;
  g.render();
  return out;
}"""

PLAYER_PREP = r"""() => {
  const g = window.__game, p = g.players[0];
  const c = g.mapGen.map.center;
  p.ship.x = c.x; p.ship.y = c.y; p.ship.angle = 0; p.ship.vx = 0; p.ship.vy = 0;
  p.ship.invincible = 0; p.ship.hp = p.ship.maxHp;
  g.camera.x = c.x - g.camera.viewW / 2;
  g.camera.y = c.y - g.camera.viewH / 2;
  g.director.time = 20; if (g.hud) g.hud.time = 20;
  g.fishSchool.fishes.length = 0;
  g.hud.hurtFx = 0; g.hud.banner = null; g.hud.intro = null; g.hud.hideBanner = true;
  g.hud.floaters.length = 0; g.hud.impacts.length = 0;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if ('_cinePause' in g) g._cinePause = 0;
  if (g._cine) g._cine = null;
  if (g.vfx) g.vfx.clear();
  p.actions.dashCd = 0; p.actions.autoCharge = 0; p.actions.autoCd = 0;
  return true;
}"""

PLAYER_DASH = r"""() => {
  const g = window.__game, p = g.players[0];
  g._tryDash && g._tryDash(p);
  let n = 0;
  for (let i = 0; i < 8; i++) { g.update(1 / 60); n = g.vfx.ghosts ? g.vfx.ghosts.filter((x) => x.t > 0).length : 0; }
  p.ship.invincible = 0;
  g.render();
  return { ghosts: n, dashT: +(p.ship.dashT || 0).toFixed(3), inv: +(p.ship.invincible || 0).toFixed(2) };
}"""

PLAYER_CHARGE_RING = r"""() => {
  const g = window.__game, p = g.players[0];
  p.actions.autoCharge = 0.72; p.actions.autoCd = 0;
  g.render();
  return { autoCharge: p.actions.autoCharge };
}"""

PLAYER_INVINCIBLE = r"""() => {
  const g = window.__game, p = g.players[0];
  p.ship.invincible = 2.0;
  g.render();
  return { invincible: p.ship.invincible };
}"""

PLAYER_HURT = r"""() => {
  const g = window.__game, p = g.players[0];
  g.hud.hurtFx = 1; p.ship.invincible = 0;
  g.render();
  return { hurtFx: g.hud.hurtFx };
}"""

PLAYER_LOWHP = r"""() => {
  const g = window.__game, p = g.players[0];
  g.hud.hurtFx = 0; p.ship.invincible = 0;
  p.ship.hp = p.ship.maxHp * 0.12;
  g.render();
  return { hpK: +(p.ship.hp / p.ship.maxHp).toFixed(2) };
}"""

NUMBERS_PREP = r"""() => {
  const g = window.__game, p = g.players[0];
  const c = g.mapGen.map.center;
  p.ship.x = c.x; p.ship.y = c.y; g.camera.x = c.x - g.camera.viewW / 2; g.camera.y = c.y - g.camera.viewH / 2;
  g.director.time = 24; if (g.hud) g.hud.time = 24;
  g.hud.floaters.length = 0; g.hud.impacts.length = 0; g.hud.banner = null; g.hud.intro = null; g.hud.hideBanner = true;
  g.hud.combo = 0; g.hud.comboT = 0; g.hud.feed.length = 0;
  for (let i = 0; i < 36; i++) {
    const a = i * 2.399, rad = 50 + (i * 13) % 170;
    g.hud.onEvent({ type: 'hit', x: c.x + Math.cos(a) * rad, y: c.y + Math.sin(a) * rad, damage: 8 + (i % 3), src: 'cannon' });
  }
  for (let i = 0; i < 12; i++) {
    const a = i * 1.7 + 0.4, rad = 70 + (i * 17) % 150;
    g.hud.onEvent({ type: 'kill', x: c.x + Math.cos(a) * rad, y: c.y + Math.sin(a) * rad, score: 5, xp: 1, kind: 'herring', damage: 12, src: 'cannon' });
  }
  g.hud.onEvent({ type: 'hit', x: c.x + 70, y: c.y - 30, damage: 86, src: 'cannon', crit: true });
  g.render();
  return { floaters: g.hud.floaters.length, texts: g.hud.floaters.map((f) => f.text).slice(0, 12) };
}"""

METRICS = r"""() => {
  const g = __game, p = g.players[0];
  const out = {};
  try {
    const spec = g.getFeedbackSpec ? g.getFeedbackSpec() : null;
    out.families = spec && spec.families ? spec.families.map((f) => f.key) : [];
    out.familyCount = out.families.length;
    out.weaponFamilyMap = spec && spec.weapons ? Object.fromEntries(spec.weapons.map((w) => [w.weapon, w.family])) : {};
    out.familiesTable = spec && spec.families ? spec.families : [];
  } catch (e) { out.specErr = String(e); }
  try {
    out.flashDecay = g.fishSchool.hitFlashDecay;
    out.flashFrames60 = Math.ceil((1 / g.fishSchool.hitFlashDecay) / (1 / 60));
  } catch (e) { out.flashErr = String(e); }
  // isolated light vs heavy hit feel
  const c = g.mapGen.map.center;
  p.ship.x = c.x; p.ship.y = c.y; p.ship.angle = 0; p.ship.invincible = 9999;
  g.fishSchool.fishes.length = 0;
  const f = g.fishSchool._makeKind(c.x + 64, c.y, 'common', 2);
  f.hp = 999; f.maxHp = 999; f.knockImmune = false;
  g.fishSchool.fishes.push(f);
  g.camera.shake = 0; g.camera.kickX = 0; g.camera.kickY = 0; g.camera.punchK = 0;
  if (g._cinePause) g._cinePause = 0;
  g.hitstop = 0; g._lightStopCd = 0; g._hitstopLock = 0; g._hitstopWin = { t: 0, used: 0 };
  g._applyHitFeel({ type: 'hit', x: f.x, y: f.y, damage: 8, src: 'fire' });
  out.lightHit = { shake: +g.camera.shake.toFixed(3), hitstop: +g.hitstop.toFixed(4), knock: 0 };
  g.camera.shake = 0; g.camera.kickX = 0; g.camera.kickY = 0; g.camera.punchK = 0;
  g.hitstop = 0; g._lightStopCd = 0; g._hitstopLock = 0; g._hitstopWin = { t: 0, used: 0 };
  const fx0 = f.x, fy0 = f.y;
  g._applyHitFeel({ type: 'hit', x: f.x, y: f.y, damage: 45, src: 'charge' });
  out.heavyHit = { shake: +g.camera.shake.toFixed(3), hitstop: +g.hitstop.toFixed(4),
    knock: +Math.hypot(f.x - fx0, f.y - fy0).toFixed(2), kick: +Math.hypot(g.camera.kickX, g.camera.kickY).toFixed(2) };
  // shake caps and settings
  g.camera.shake = 0;
  g.camera.addShake(9999);
  out.shakeCap = +g.camera.shake.toFixed(2);
  out.settingsModes = {
    shake: g.settings.shakeMode, hitstop: g.settings.hitstopMode, flash: g.settings.flashMode,
    dmgNum: g.settings.dmgNumMode, knock: g.settings.knockMode,
  };
  g.settings.set('shake', 'off');
  g.camera.setShakeScale(g.settings.reduceShake ? 0 : g.settings.shakeScale);
  g.camera.shake = 0; g.camera.addShake(20);
  out.shakeOff = +g.camera.shake.toFixed(2);
  g.settings.set('shake', 'std');
  g.camera.setShakeScale(g.settings.reduceShake ? 0 : g.settings.shakeScale);
  // sound options captured on hit
  const calls = [];
  const orig = g.sound.play;
  g.sound.play = (name, opts) => { calls.push({ name, ...(opts || {}) }); };
  for (const t of [
    { type: 'hit', x: f.x, y: f.y, damage: 8, src: 'fire' },
    { type: 'hit', x: f.x, y: f.y, damage: 45, src: 'charge' },
  ]) {
    g._applyHitFeel(t); g._soundEvent(t);
  }
  // elite proximity target
  const el = g.fishSchool._makeKind(c.x + 64, c.y, 'elite', 2);
  el.hp = 999; el.maxHp = 999; g.fishSchool.fishes.push(el);
  const eh = { type: 'hit', x: el.x, y: el.y, damage: 30, src: 'cannon' };
  g._applyHitFeel(eh); g._soundEvent(eh);
  g.sound.play = orig;
  out.hitSoundCalls = calls;
  // multi-kill layer (same frame)
  let sparkN = 0;
  const origPfx = g.vfx._pfx.bind(g.vfx);
  const origStyle = g.vfx._hitStyle.bind(g.vfx);
  g.vfx._pfx = (id, x, y, o) => { if (id === 'hitSpark') sparkN++; return origPfx(id, x, y, o); };
  g.vfx._frameKills = 0; g.vfx.clear();
  for (let i = 0; i < 6; i++) {
    g.vfx.hit({ type: 'kill', x: c.x + i * 12, y: c.y, damage: 40, src: 'cannon', kind: 'common' }, 1, i);
  }
  g.vfx._pfx = origPfx;
  out.multiKill = { kills: 6, hitSparks: sparkN, frameKills: g.vfx._frameKills };
  // damage numbers
  g.hud.floaters.length = 0; g.hud.hitKind = null;
  for (let i = 0; i < 30; i++) g.hud.onEvent({ type: 'hit', x: c.x + (i % 5) * 8, y: c.y + 20, damage: 8, src: 'cannon' });
  out.lightHitFloaters = g.hud.floaters.length;
  for (let i = 0; i < 4; i++) g.hud.onEvent({ type: 'hit', x: c.x + 30, y: c.y + 20, damage: 80, src: 'cannon' });
  out.afterCritHeavyFloaters = g.hud.floaters.length;
  out.heavyFloaterTexts = g.hud.floaters.map((f) => f.text);
  // dash ghosts
  g.vfx.clear();
  p.ship.dashT = 0; p.actions.dashCd = 0;
  g._tryDash && g._tryDash(p);
  for (let i = 0; i < 6; i++) g.update(1 / 60);
  out.dashGhosts = g.vfx.ghosts ? g.vfx.ghosts.filter((x) => x.t > 0).length : 0;
  return out;
}"""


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


def shot(page, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(path))


def capture_families(browser, base, out_dir, mode):
    vp = (1280, 720)
    results = {}
    frames = []
    steps_by_family = {
        "broadside": [0.06, 0.14, 0.26, 0.50],
        "ram": [0.05, 0.13, 0.24, 0.50],
        "area": [0.10, 0.22, 0.34, 0.50],
        "control": [0.06, 0.12, 0.24, 0.50],
        "chain": [0.04, 0.08, 0.16, 0.50],
    }
    peak_idx = {"broadside": 1, "ram": 1, "area": 2, "control": 1, "chain": 1}
    for fam, label in FAMILIES:
        ctx, page, errs = open_page(browser, base, "scan0", vp)
        page.evaluate(CLEAR_SCENE)
        page.evaluate(FAMILY_SETUP, fam)
        times = steps_by_family[fam]
        for i, t in enumerate(times):
            st = page.evaluate(FAMILY_STEP, {"times": [t] if i == 0 else [t - times[i - 1]]})
            g = page.evaluate("() => ({t: __game.director.time, bolts: __game.players[0].lightning.bolts.length, links: __game.players[0].tether.links.length})")
            if i == peak_idx[fam]:
                shot(page, out_dir / "scenes" / f"{mode}_family_{fam}_1280x720.png")
                results[fam] = { "at": t, "state": st }
        results[fam]["errors"] = errs[:2]
        shot_peak = out_dir / "scenes" / f"{mode}_family_{fam}_1280x720.png"
        if shot_peak.exists():
            img = Image.open(shot_peak).convert("RGB")
            w, h = img.size
            crop = img.crop((w // 2 - 320, h // 2 - 195, w // 2 + 320, h // 2 + 195))
            frames.append((fam, label, crop))
        ctx.close()
    # contact sheet + pairwise diff
    if frames:
        tile_w, tile_h = 360, 220
        sheet = Image.new("RGB", (tile_w * 2 + 8, (tile_h + 26) * len(frames)), (10, 20, 24))
        draw = ImageDraw.Draw(sheet)
        try:
            font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 15)
        except Exception:
            font = ImageFont.load_default()
        crops = {}
        for i, (fam, label, crop) in enumerate(frames):
            x = (i % 2) * (tile_w + 8)
            y = (i // 2) * (tile_h + 26)
            draw.text((x + 6, y + 5), f"{label}  [0.5s peak]", fill=(240, 230, 210), font=font)
            sheet.paste(crop.resize((tile_w, tile_h)), (x, y + 24))
            crops[fam] = crop
        sheet.save(out_dir / f"families_sheet_{mode}.png")
        diffs = {}
        keys = list(crops.keys())
        for i in range(len(keys)):
            for j in range(i + 1, len(keys)):
                a, b = crops[keys[i]].resize((180, 110)), crops[keys[j]].resize((180, 110))
                d = ImageChops.difference(a, b)
                arr = np.asarray(d, dtype=np.float32)
                diffs[f"{keys[i]}_vs_{keys[j]}"] = round(float(arr.mean()), 3)
        results["_pairwise_mean_abs_diff"] = diffs
    return results


def capture_bosses(browser, base, out_dir, mode):
    vp = (1280, 720)
    out = {}
    for biome, seed in SEED_BIOMES:
        ctx, page, errs = open_page(browser, base, seed, vp)
        page.evaluate(CLEAR_SCENE)
        prep = page.evaluate(BOSS_PREP)
        shot(page, out_dir / "scenes" / f"{mode}_boss_{biome}_telegraph_1280x720.png")
        ph = page.evaluate(BOSS_PHASE)
        shot(page, out_dir / "scenes" / f"{mode}_boss_{biome}_phase2_1280x720.png")
        out[biome] = { "prep": prep, "phase": ph, "errors": errs[:2] }
        ctx.close()
    return out


def capture_evolve(browser, base, out_dir, mode):
    vp = (1280, 720)
    ctx, page, errs = open_page(browser, base, "scan0", vp)
    page.evaluate(CLEAR_SCENE)
    info = page.evaluate(EVOLVE_SETUP)
    shot(page, out_dir / "scenes" / f"{mode}_evolve_1280x720.png")
    info["errors"] = errs[:2]
    ctx.close()
    return info


def capture_player(browser, base, out_dir, mode):
    vp = (1280, 720)
    ctx, page, errs = open_page(browser, base, "scan0", vp)
    out = {}
    page.evaluate(CLEAR_SCENE)
    page.evaluate(PLAYER_PREP)
    out["dash"] = page.evaluate(PLAYER_DASH)
    shot(page, out_dir / "scenes" / f"{mode}_player_dash_ghost_1280x720.png")
    page.evaluate(PLAYER_PREP)
    out["charge"] = page.evaluate(PLAYER_CHARGE_RING)
    shot(page, out_dir / "scenes" / f"{mode}_player_charge_ring_1280x720.png")
    page.evaluate(PLAYER_PREP)
    out["invincible"] = page.evaluate(PLAYER_INVINCIBLE)
    shot(page, out_dir / "scenes" / f"{mode}_player_invincible_1280x720.png")
    page.evaluate(PLAYER_PREP)
    out["hurt"] = page.evaluate(PLAYER_HURT)
    shot(page, out_dir / "scenes" / f"{mode}_player_hurt_vignette_1280x720.png")
    page.evaluate(PLAYER_PREP)
    out["lowhp"] = page.evaluate(PLAYER_LOWHP)
    shot(page, out_dir / "scenes" / f"{mode}_player_lowhp_1280x720.png")
    out["errors"] = errs[:2]
    ctx.close()
    return out


def capture_numbers(browser, base, out_dir, mode):
    vp = (1280, 720)
    ctx, page, errs = open_page(browser, base, "scan0", vp)
    page.evaluate(CLEAR_SCENE)
    info = page.evaluate(NUMBERS_PREP)
    shot(page, out_dir / "scenes" / f"{mode}_numbers_1280x720.png")
    info["errors"] = errs[:2]
    ctx.close()
    return info


def capture_metrics(browser, base, out_dir, mode):
    vp = (1280, 720)
    ctx, page, errs = open_page(browser, base, "scan0", vp)
    page.evaluate(CLEAR_SCENE)
    info = page.evaluate(METRICS)
    info["errors"] = errs[:2]
    ctx.close()
    return info


# ---------------- audio offline synthesis ----------------
def parse_family_voices(audio_js: str):
    m = re.search(r"const FAMILY_VOICES = \{([\s\S]*?)\n\};", audio_js)
    if not m:
        return {}
    out = {}
    for line in m.group(1).splitlines():
        mm = re.search(r"(\w+):\s*\{([^}]+)\}", line)
        if not mm:
            continue
        key = mm.group(1)
        body = mm.group(2)
        def num(k, default=0.0):
            z = re.search(rf"{k}:\s*([-\d.]+)", body)
            return float(z.group(1)) if z else default
        w = re.search(r"wave:\s*'(\w+)'", body)
        filt = re.search(r"filter:\s*'(\w+)'", body)
        out[key] = {
            "f": num("f"), "wave": w.group(1) if w else "sine", "dur": num("dur", 0.08),
            "noise": num("noise", 2000), "filter": filt.group(1) if filt else "bandpass",
            "q": num("q", 1.0), "gain": num("gain", 1.0),
        }
    return out


def synth_family(v, sr=44100, length=0.25, seed=7):
    n = int(sr * length)
    t = np.arange(n) / sr
    f = v["f"]
    ph = 2 * math.pi * f * t
    if v["wave"] == "square":
        tone = np.sign(np.sin(ph))
    elif v["wave"] == "sawtooth":
        tone = 2 * ((f * t) % 1.0) - 1
    elif v["wave"] == "triangle":
        tone = 2 * np.abs(2 * ((f * t) % 1.0) - 1) - 1
    else:
        tone = np.sin(ph)
    env = np.exp(-t / max(0.02, v["dur"] * 0.75)) * np.minimum(1.0, t / 0.003)
    tone = tone * env * 0.55
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal(n)
    # crude FFT filter around v['noise']
    spec = np.fft.rfft(noise)
    freqs = np.fft.rfftfreq(n, 1 / sr)
    bw = max(120.0, v["noise"] / max(0.5, v["q"]))
    if v["filter"] == "lowpass":
        resp = 1.0 / (1.0 + (freqs / v["noise"]) ** 4)
    elif v["filter"] == "highpass":
        resp = (freqs / v["noise"]) ** 2 / (1.0 + (freqs / v["noise"]) ** 2)
    else:
        resp = np.exp(-0.5 * ((freqs - v["noise"]) / bw) ** 2)
    noise_f = np.fft.irfft(spec * resp, n=n)
    noise_f = noise_f / (np.max(np.abs(noise_f)) + 1e-9)
    nenv = np.exp(-t / max(0.02, v["dur"] * 0.6)) * np.minimum(1.0, t / 0.002)
    sig = tone + noise_f * nenv * 0.6
    sig = sig * v["gain"]
    sig = sig / (np.max(np.abs(sig)) + 1e-9) * 0.85
    return sig.astype(np.float32)


def write_wav(path, sig, sr=44100):
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(sig, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def audio_evidence(root: pathlib.Path, out_dir: pathlib.Path):
    js = (root / "js" / "audio.js").read_text(encoding="utf-8")
    voices = parse_family_voices(js)
    metrics = {"source": "js/audio.js#FAMILY_VOICES", "voices": voices, "tracks": {}}
    sheet_rows = []
    concat = []
    sr = 44100
    for key, _label in FAMILIES:
        v = voices.get(key)
        if not v:
            continue
        sig = synth_family(v, sr=sr)
        write_wav(out_dir / "audio" / f"family_{key}.wav", sig, sr)
        spec = np.abs(np.fft.rfft(sig * np.hanning(len(sig))))
        freqs = np.fft.rfftfreq(len(sig), 1 / sr)
        dom = float(freqs[int(np.argmax(spec))])
        centroid = float((spec * freqs).sum() / (spec.sum() + 1e-9))
        zcr = float(np.mean(np.abs(np.diff(np.sign(sig)))) / 2)
        rms = float(np.sqrt(np.mean(sig ** 2)))
        peak = float(np.max(np.abs(sig)))
        metrics["tracks"][key] = {
            "dominant_hz": round(dom, 1), "spectral_centroid_hz": round(centroid, 1),
            "zero_cross_rate": round(zcr, 4), "rms": round(rms, 4), "crest": round(peak / (rms + 1e-9), 2),
            "voice": v,
        }
        sheet_rows.append((key, sig))
        concat.extend([sig, np.zeros(int(sr * 0.35), dtype=np.float32)])
    if concat:
        write_wav(out_dir / "audio" / "families.wav", np.concatenate(concat), sr)
    if sheet_rows:
        # waveform + spectrum image
        W, H = 1000, 80 * len(sheet_rows) + 20
        img = Image.new("RGB", (W, H), (8, 18, 22))
        dr = ImageDraw.Draw(img)
        try:
            font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 13)
        except Exception:
            font = ImageFont.load_default()
        for i, (key, sig) in enumerate(sheet_rows):
            y0 = 12 + i * 80
            dr.text((8, y0), key.upper(), fill=(240, 220, 180), font=font)
            # waveform
            n = len(sig)
            pts = []
            for x in range(240):
                a, b = int(x / 240 * n), int((x + 1) / 240 * n)
                v = float(np.max(np.abs(sig[a:b]))) if b > a else 0
                pts.append((100 + x, y0 + 28 - v * 24))
            dr.line(pts, fill=(140, 235, 225), width=1)
            # spectrum coarse
            spec = np.abs(np.fft.rfft(sig * np.hanning(n)))
            freqs = np.fft.rfftfreq(n, 1 / 44100)
            bins = 360
            mx = float(spec.max()) + 1e-9
            sp = []
            for x in range(bins):
                f0, f1 = x * 8000 / bins, (x + 1) * 8000 / bins
                mask = (freqs >= f0) & (freqs < f1)
                val = float(spec[mask].max()) if np.any(mask) else 0
                sp.append((350 + x, y0 + 66 - val / mx * 54))
            dr.line(sp, fill=(255, 170, 100), width=1)
            dr.text((720, y0 + 18), f"{metrics['tracks'][key]['dominant_hz']} Hz  centroid {metrics['tracks'][key]['spectral_centroid_hz']} Hz",
                    fill=(220, 225, 215), font=font)
        img.save(out_dir / "audio" / "families_sheet.png")
    (out_dir / "audio_metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
    return metrics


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
            browser = pw.chromium.launch(
                executable_path=CHROME, headless=True,
                args=["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader"],
            )
            try:
                if not only or "metrics" in only:
                    m = capture_metrics(browser, base, out_dir, args.mode)
                    (out_dir / f"metrics_{args.mode}.json").write_text(json.dumps(m, ensure_ascii=False, indent=2), encoding="utf-8")
                    print("metrics done", args.mode)
                if not only or "families" in only:
                    fam = capture_families(browser, base, out_dir, args.mode)
                    (out_dir / f"families_{args.mode}.json").write_text(json.dumps(fam, ensure_ascii=False, indent=2), encoding="utf-8")
                    print("families done", args.mode)
                if not only or "bosses" in only:
                    bs = capture_bosses(browser, base, out_dir, args.mode)
                    (out_dir / f"bosses_{args.mode}.json").write_text(json.dumps(bs, ensure_ascii=False, indent=2), encoding="utf-8")
                    print("bosses done", args.mode)
                if not only or "evolve" in only:
                    ev = capture_evolve(browser, base, out_dir, args.mode)
                    (out_dir / f"evolve_{args.mode}.json").write_text(json.dumps(ev, ensure_ascii=False, indent=2), encoding="utf-8")
                    print("evolve done", args.mode)
                if not only or "player" in only:
                    pl = capture_player(browser, base, out_dir, args.mode)
                    (out_dir / f"player_{args.mode}.json").write_text(json.dumps(pl, ensure_ascii=False, indent=2), encoding="utf-8")
                    print("player done", args.mode)
                if not only or "numbers" in only:
                    nb = capture_numbers(browser, base, out_dir, args.mode)
                    (out_dir / f"numbers_{args.mode}.json").write_text(json.dumps(nb, ensure_ascii=False, indent=2), encoding="utf-8")
                    print("numbers done", args.mode)
            finally:
                browser.close()
    finally:
        srv.shutdown()
    if not only or "audio" in only:
        am = audio_evidence(root, out_dir)
        print("audio done", args.mode, list(am["tracks"].keys()))
    print("capture complete:", args.mode, out_dir)


if __name__ == "__main__":
    main()
