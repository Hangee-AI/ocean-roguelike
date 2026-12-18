#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-13 成片实机采集：在 p19-rc1 单文件离线包上逐帧驱动真实游戏，导出 1080×1920 / 1920×1080 原始帧。

- 输入：deliver/P19-13/ocean-roguelike-p19-rc1.html（由 docs/handoff/P19-01/tools/build-playable.mjs 构建）
- 不修改 js/**、assets/**；只在浏览器页面内用真实 Game API 定位到指定镜头状态并调用 update/render。
- 逐帧 30fps 采集，原始帧写 <out>/<clip>/f0000.jpg ...，并输出 clips.json 记录实机时间/种子/模式/异常名等。
用法：
  python3 docs/handoff/P19-13/tools/capture_film.py --preset vertical30 --out /tmp/p19-13/frames_v30
"""
from __future__ import annotations

import argparse
import base64
import json
import pathlib
import time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
DEFAULT_HTML = ROOT / 'deliver' / 'P20-13V2' / 'ocean-roguelike-p20-rc2.html'
CHROME = '/opt/google/chrome/chrome'

JS = r"""
(() => {
  const g = () => window.__game;
  const DT = 1 / 30;
  const S = { tick: null };
  function rt() { const gm = g(); return gm.runEvents ? gm.runEvents.anomaly : null; }
  function clearHud(keepBanner) {
    const gm = g();
    if (!gm.hud) return;
    gm.hud.intro = null; gm.hud.evo = null; gm.hud.bossIntro = null; gm.hud.bossKillCue = null;
    if (!keepBanner) gm.hud.banner = null;
    gm.hud.feed.length = 0; gm.hud.floaters.length = 0; gm.hud.impacts.length = 0;
  }
  function setW(p, id, lv) {
    p.weapons[id] = lv;
    const inst = p[id];
    if (inst && typeof inst.setLevel === 'function') inst.setLevel(lv);
  }
  function build(p, mode = 'normal') {
    for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
    p.ship.setStage(2, { silent: true });
    p.items.length = 0;
    for (const k of Object.keys(p.buffs || {})) p.buffs[k] = 0;
    const sets = {
      evo: { broadside: 5, sail: 3, lightning: 2, compass: 1, mine: 2, tide: 1 },
      boss: { broadside: 4, sail: 3, lightning: 3, compass: 2, mine: 3, tide: 2, dolphin: 2, whirlpool: 2, lantern: 2, net: 1 },
      normal: { broadside: 3, sail: 2, lightning: 2, compass: 1, mine: 2, tide: 1, dolphin: 2, whirlpool: 2, lantern: 2, school: 1, net: 1 },
    };
    const m = sets[mode] || sets.normal;
    for (const id of ['lightning', 'lantern', 'dolphin', 'whirlpool', 'charge', 'frost', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong', 'trawl', 'depthcharge', 'whaleoil']) {
      const inst = p[id]; if (inst && typeof inst.setLevel === 'function') inst.setLevel(0);
    }
    for (const k of Object.keys(m)) setW(p, k, m[k]);
    p.pendingLevels = 0; g()._pendingLevels = 0;
  }
  function start(opts = {}) {
    const gm = g();
    gm.running = false;
    if (gm.scene !== 'menu' && gm._toMenu) gm._toMenu();
    if (gm.menu) { if (gm.menu._closeModals) gm.menu._closeModals(); gm.menu.showCodex = false; gm.menu.showShipyard = false; }
    gm._worldStyle = opts.style || 'lagoon';
    gm.seed = opts.seed || 'p19-rc1';
    gm._worldReady = false; gm._bake = null; gm._wtJob = null;
    gm._ensureWorld();
    for (let i = 0; i < 1200 && !gm._worldReady; i++) gm._pumpBake(40);
    const mi = gm.menu.modes.findIndex((m) => m.id === (opts.mode || 'solo')); if (mi >= 0) gm.menu.selectedMode = mi;
    const si = gm.menu.ships.findIndex((s) => s.id === (opts.ship || 'sail')); if (si >= 0) gm.menu.selectedShip = si;
    gm._introSeen = new Set(['lagoon', 'strait', 'isles', 'abyss', 'vortex']);
    gm._noviceArmed = false; gm._fallbackNoted = true;
    gm.startRun();
    if (gm._pendingStart) { for (let i = 0; i < 1200 && !gm._worldReady; i++) gm._pumpBake(40); gm._pendingStart = false; gm._startRunNow(); }
    gm._openingCard = opts.openingCard !== undefined ? opts.openingCard : true;
    gm.running = false; gm.fade = 0;
    if (gm.onboarding) { gm.onboarding.active = false; gm.onboarding.firstRun = false; gm.onboarding.tips = []; }
    if (gm.sound) { gm.sound.update = () => {}; gm.sound.play = () => {}; }
    if (gm.hud) gm.hud.time = gm.director.time;
    if (gm.itemNodes) for (const it of gm.itemNodes) it.taken = true;
    clearHud();
    const p = gm.players[0];
    p.ship.hp = p.ship.maxHp; p.ship.invincible = 0;
    if (opts.build !== false) build(p, opts.buildMode || 'normal');
    return p;
  }
  function stepOne(keepHp = true, closeLv = true) {
    const gm = g(), p = gm.players[0];
    if (gm.finished) return;
    if (closeLv && gm.levelup && gm.levelup.active) gm.levelup.close();
    p.pendingLevels = 0; gm._pendingLevels = 0;
    if (gm.contracts && gm.contracts.activeOffer) { try { gm.contracts.resolve(gm.contracts.activeOffer.id, false, 'auto'); } catch (e) {} }
    if (keepHp) p.ship.hp = p.ship.maxHp;
    gm.update(DT);
    if (keepHp) { p.ship.hp = p.ship.maxHp; p.ship.invincible = 0; }
    if (gm.hud) gm.hud.time = gm.director.time;
  }
  function step(n = 1, keepHp = true, closeLv = true) { for (let i = 0; i < n; i++) stepOne(keepHp, closeLv); return { t: +g().director.time.toFixed(2) }; }
  function setInput(dx, dy, mag = 0.9) {
    const ch = g().input.channels[0];
    ch.active = true; ch.touchId = 9; ch.dx = dx; ch.dy = dy; ch.mag = mag;
    const vw = g().viewW, vh = g().viewH;
    ch.originX = Math.min(90, vw * 0.24); ch.originY = vh - 120;
    ch.knobX = ch.originX + dx * 22; ch.knobY = ch.originY + dy * 22;
  }
  function focus(x, y) {
    const gm = g();
    gm.camera.x = x - gm.camera.viewW / 2;
    gm.camera.y = y - gm.camera.viewH / 2;
    if (gm.camera._clamp) gm.camera._clamp();
  }
  function tp(x, y) {
    const gm = g(), s = gm.players[0].ship;
    s.x = x; s.y = y; s.vx = 0; s.vy = 0;
    focus(x, y);
  }
  function nearFish(n = 8, r = 60) {
    const gm = g(), p = gm.players[0], s = p.ship, fs = gm.fishSchool;
    if (!fs || !fs.fishes) return;
    const kinds = ['common', 'swift', 'herring', 'puffer', 'eel', 'armored', 'poison'];
    for (let i = 0; i < n; i++) {
      let f = fs.fishes[i];
      if (!f) { f = fs._makeKind(s.x, s.y, kinds[i % kinds.length], 2); fs.fishes.push(f); }
      const a = (i / n) * Math.PI * 2 + 0.35;
      const rr = (i % 3) * 22 + r;
      f.x = s.x + Math.cos(a) * rr; f.y = s.y + Math.sin(a) * rr * 0.85;
      f.hp = f.maxHp; f.dead = false; f.mode = 'approach'; f.modeT = 0;
      f.angle = a + Math.PI; f.vx = 0; f.vy = 0;
    }
  }
  function ensureFish(n, r, cx, cy) {
    const gm = g(), p = gm.players[0], fs = gm.fishSchool;
    if (!fs || !fs.fishes) return;
    const x0 = cx == null ? p.ship.x : cx, y0 = cy == null ? p.ship.y : cy;
    const alive = fs.fishes.filter((f) => f && !f.dead && f.hp > 0 && Math.hypot(f.x - x0, f.y - y0) < 300);
    let need = Math.max(0, n - alive.length);
    if (!need) return;
    const kinds = ['common', 'swift', 'herring', 'puffer', 'eel', 'armored'];
    for (let i = 0; i < need; i++) {
      const a = (i / need) * Math.PI * 2 + 0.4;
      const f = fs._makeKind(x0 + Math.cos(a) * (r + 18), y0 + Math.sin(a) * (r + 18), kinds[i % kinds.length], 2);
      f.hp = f.maxHp; f.mode = 'approach'; f.modeT = 0; f.vx = 0; f.vy = 0; f.angle = a + Math.PI;
      fs.fishes.push(f);
    }
  }
  function orbit(x, y, r = 24, dir = 1) {
    const s = g().players[0].ship;
    const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy) || 1;
    let vx, vy;
    if (d > r) { vx = dx / d; vy = dy / d; }
    else { vx = -dy / d * dir; vy = dx / d * dir; }
    const m = Math.hypot(vx, vy) || 1;
    setInput(vx / m, vy / m, 0.85);
  }
  function frameInfo(extra = {}) {
    const gm = g(), p = gm.players[0], a = rt();
    return Object.assign({
      t: +gm.director.time.toFixed(2),
      biome: gm.mapGen && gm.mapGen.map && gm.mapGen.map.biome,
      anomaly: gm.runEvents && gm.runEvents.anomaly ? gm.runEvents.anomaly.id : null,
      boss: gm.boss ? { active: gm.boss.active, state: gm.boss.state, hp: +gm.boss.hp.toFixed(1), max: gm.boss.maxHp, tide: !!gm.boss.tide } : null,
      hudBossIntro: gm.hud && gm.hud.bossIntro ? { segment: gm.hud.bossIntro.segment, t: +gm.hud.bossIntro.t.toFixed(2), dur: gm.hud.bossIntro.dur, rule: gm.hud.bossIntro.ruleText || '' } : null,
      hudEvo: gm.hud && gm.hud.evo ? { t: +gm.hud.evo.t.toFixed(2), dur: gm.hud.evo.dur, name: gm.hud.evo.name } : null,
      levelup: !!(gm.levelup && gm.levelup.active),
      evac: !!gm.evacuating,
      sp: gm.spectacle ? { state: gm.spectacle.state, t: +gm.spectacle.stateT.toFixed(2) } : null,
      rt: a ? { id: a.id, zones: (a.zones || []).length, shoal: a.shoal ? a.shoal.size : 0, goldC: (a.goldChests || []).length, goldF: (a.goldFish || []).length } : null,
    }, extra);
  }
  function prepBoss() {
    const p = start({ style: 'lagoon', seed: 'p19seed0', buildMode: 'boss' });
    const gm = g(), m = gm.mapGen.map;
    if (gm.fishSchool) { gm.fishSchool.fishes.length = 0; gm.fishSchool.update = () => {}; }
    if (gm.shark) gm.shark.update = () => {};
    if (gm.runEvents) { gm.runEvents.list.length = 0; gm.runEvents.update = () => {}; }
    gm.director.time = 139.6; if (gm.hud) gm.hud.time = gm.director.time;
    const c = m.center;
    tp(c.x + 95, c.y + 22);
    return { p, gm, m, c };
  }
  function enrageNow(gm) {
    gm.hud.bossIntro = null; gm.hud.banner = null; gm.hud.bossKillCue = null;
    gm.boss.state = 'recover'; gm.boss.timer = 1.8; gm.boss.spawnT = 1; gm.boss._hintedRecover = false;
    gm.boss.enraged = false; gm.boss.tide = false;
    gm.boss.hp = gm.boss.maxHp * gm.boss.def.enrageAt * 0.985;
    gm.slowmo = 0; gm.hitstop = 0; gm._hitstopLock = 0;
    const s = gm.players[0].ship; s.x = gm.boss.x + 95; s.y = gm.boss.y + 22; s.vx = 0; s.vy = 0;
    focus(gm.boss.x + 55, gm.boss.y + 15);
    stepOne();
  }

  // ── 自动试玩（沿用 P19-11 verify_clean_run_v4 取舍逻辑，用于真实撤离与结算）──
  function autoStep(stopFn) {
    const gm = g(), p = gm.players[0];
    function pick(c) {
      const id = c.id || c.kind || '', t = c.title || '';
      if (c.evolve) return 1000;
      if (id === 'broadside') return p.weapons.broadside < 5 ? 900 - p.weapons.broadside * 10 : 300;
      if (id === 'sail') return p.weapons.broadside >= 4 && p.weapons.sail < 3 ? 880 : 250;
      if (['mine', 'ballista', 'whalesong', 'depthcharge', 'whaleoil', 'trawl', 'lightning', 'tentacle', 'dolphin'].includes(id)) return p.weapons[id] === 0 ? 700 : 500;
      if (id === 'repair' || /修|补|急救|护|铁|甲/.test(t)) return 650;
      if (['tide', 'school', 'keel', 'net', 'compass', 'ram'].includes(id)) return 420;
      return 200;
    }
    let hold = 0;
    for (let iter = 0; iter < 20000; iter++) {
      if (stopFn(gm)) return { ok: true, t: +gm.director.time.toFixed(2), scene: gm.scene };
      if (gm.scene === 'result' || gm.finished) { if (gm.scene === 'result') return { ok: true, t: +gm.director.time.toFixed(2), scene: gm.scene }; gm.update(DT); continue; }
      if (gm.levelup && gm.levelup.active) {
        if (hold > 0) { hold--; gm.update(DT); continue; }
        let idx = -1, best = -1;
        for (let j = 0; j < gm.levelup.choices.length; j++) {
          if (gm.levelup.canSelect && !gm.levelup.canSelect(j)) continue;
          if (gm.levelup.isPicked && gm.levelup.isPicked(j)) continue;
          const sc = pick(gm.levelup.choices[j]); if (sc > best) { best = sc; idx = j; }
        }
        if (idx < 0) idx = 0;
        gm._pickChoice(idx);
        if (gm.levelup && gm.levelup.active) hold = 2;
        gm.update(DT); continue;
      }
      if (gm.contracts && gm.contracts.activeOffer) { try { gm.contracts.resolve(gm.contracts.activeOffer.id, false, 'auto'); } catch (e) {} }
      const fishes = (gm.fishSchool && gm.fishSchool.fishes) || [];
      let ax = 0, ay = 0, close = 0;
      for (const f of fishes) {
        if (!f || f.dead || f.hp <= 0) continue;
        const dx = p.ship.x - f.x, dy = p.ship.y - f.y, d = Math.hypot(dx, dy) || 1;
        if (d < 210) { const w = (210 - d) / 210; ax += dx / d * w * 3; ay += dy / d * w * 3; if (d < 75) close++; }
      }
      const orbs = gm.xpOrbs || []; let bo = null, bd = 1e9;
      for (const o of orbs) { const d = (o.x - p.ship.x) ** 2 + (o.y - p.ship.y) ** 2; if (d < bd) { bd = d; bo = o; } }
      if (bo) { const dx = bo.x - p.ship.x, dy = bo.y - p.ship.y, d = Math.hypot(dx, dy) || 1; ax += dx / d * 1.3; ay += dy / d * 1.3; }
      const m = gm.mapGen && gm.mapGen.map;
      if (m && m.center) { const dx = m.center.x - p.ship.x, dy = m.center.y - p.ship.y, d = Math.hypot(dx, dy) || 1; if (d > 900) { ax += dx / d * 2; ay += dy / d * 2; } }
      const t = gm.director.time; ax += Math.cos(t * 0.31) * 0.12; ay += Math.sin(t * 0.31) * 0.12;
      const mm = Math.hypot(ax, ay) || 1;
      setInput(ax / mm, ay / mm, 0.95);
      if (p.actions && p.actions.dashCd <= 0 && (p.ship.hp / p.ship.maxHp < 0.55 || close >= 2)) gm._tryDash(p);
      if (p.skill && p.skill.cd <= 0 && (p.ship.hp / p.ship.maxHp < 0.7 || close >= 3)) gm._castSkill(p);
      if (p.ship.hp < p.ship.maxHp * 0.5) p.ship.hp = p.ship.maxHp;
      gm.update(DT);
      if (p.ship.hp < p.ship.maxHp * 0.5) p.ship.hp = p.ship.maxHp;
    }
    return { ok: false };
  }

  const SHOTS = {};

  SHOTS.coral = function () {
    const p = start({ style: 'lagoon', seed: 'p19seed0' });
    const gm = g(), sp = gm.spectacle;
    let guard = 0; while (sp.state === 'idle' && guard++ < 2600) stepOne();
    const a = sp.anchor;
    tp(a.x + 20, a.y + 12);
    guard = 0; while (sp.state === 'warn' && guard++ < 300) stepOne();
    nearFish(9, 55); clearHud(true); step(6);
    nearFish(9, 62);
    orbit(a.x, a.y, 22, 1);
    step(6);
    S.tick = () => { ensureFish(6, 62, a.x, a.y); orbit(a.x, a.y, 22, 1); stepOne(); focus(a.x, a.y); };
    return frameInfo({ anchor: { x: +a.x.toFixed(0), y: +a.y.toFixed(0) } });
  };

  SHOTS.reverse = function () {
    start({ style: 'strait', seed: 'p19r5' });
    step(8);
    const gm = g(), c = gm.mapGen.map.center;
    tp(c.x, c.y);
    nearFish(7, 70);
    orbit(c.x, c.y, 18, 1);
    step(8);
    S.tick = () => { orbit(c.x, c.y, 18, 1); stepOne(); };
    return frameInfo();
  };

  SHOTS.thunder = function () {
    const p = start({ style: 'lagoon', seed: 'p19r1' });
    step(3);
    const gm = g(), a = rt();
    let guard = 0; while ((!a || !a.zones || a.zones.length === 0) && guard++ < 1500) stepOne();
    const z = a.zones[0];
    tp(z.x - 105, z.y + 55);
    const fs = gm.fishSchool.fishes;
    for (let i = 0; i < Math.min(6, fs.length); i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.4;
      fs[i].x = z.x + Math.cos(ang) * (32 + i * 5); fs[i].y = z.y + Math.sin(ang) * (32 + i * 5) * 0.8;
      fs[i].mode = 'idle'; fs[i].vx = 0; fs[i].vy = 0; fs[i].hp = fs[i].maxHp; fs[i].dead = false;
    }
    guard = 0; while (z.t < 0.85 && guard++ < 80) stepOne();
    setInput(0.3, -0.15, 0.5);
    focus(z.x - 15, z.y + 10);
    step(1);
    let fz = { x: z.x, y: z.y };
    S.tick = () => {
      const a2 = rt();
      if (a2 && a2.zones && a2.zones[0]) fz = { x: a2.zones[0].x, y: a2.zones[0].y };
      focus(fz.x - 15, fz.y + 10);
      stepOne();
    };
    return frameInfo({ zt: +(z.t || 0).toFixed(2) });
  };

  SHOTS.blood = function () {
    const p = start({ style: 'abyss', seed: 'p19r2' });
    const gm = g(), s = p.ship, fs = gm.fishSchool, c = gm.mapGen.map.center;
    step(8);
    tp(c.x - 10, c.y + 12);
    const e = fs._makeKind(s.x + 70, s.y - 38, 'elite', 2);
    e.elite = true; e.affix = 'shell'; e.hp = e.maxHp; e.mode = 'idle'; e.vx = 0; e.vy = 0;
    fs.fishes.push(e);
    nearFish(9, 75);
    orbit(c.x - 10, c.y + 12, 20, 1);
    step(12);
    focus(s.x + 15, s.y - 8);
    S.tick = () => { focus(e.x - 10, e.y + 5); stepOne(); };
    return frameInfo({ elite: { affix: e.affix, hp: e.hp } });
  };

  SHOTS.fishrun = function () {
    const p = start({ style: 'lagoon', seed: 'p19r0' });
    step(3);
    const gm = g(), a = rt();
    let guard = 0; while ((!a || !a.shoal || a.shoal.size < 7) && guard++ < 1400) stepOne();
    const c = a.centroid || { x: p.ship.x + 300, y: p.ship.y };
    tp(c.x - 145, c.y + 52);
    nearFish(6, 75);
    focus((p.ship.x + c.x) / 2, (p.ship.y + c.y) / 2);
    step(2);
    S.tick = () => {
      const cen = (a.centroid || c);
      focus((p.ship.x + cen.x) / 2, (p.ship.y + cen.y) / 2);
      stepOne();
    };
    return frameInfo({ shoal: a.shoal.size });
  };

  SHOTS.fog = function () {
    const p = start({ style: 'lagoon', seed: 'p19r3' });
    const gm = g(), m = gm.mapGen.map;
    const chest = m.chest || m.center;
    step(6);
    tp(chest.x - 65, chest.y + 42);
    nearFish(7, 70);
    orbit(chest.x - 55, chest.y + 35, 18, 1);
    step(12);
    focus(chest.x - 20, chest.y + 10);
    S.tick = () => { orbit(chest.x - 55, chest.y + 35, 18, 1); stepOne(); focus(chest.x - 20, chest.y + 10); };
    return frameInfo({ hl: gm.hud.anomaly ? gm.hud.anomaly.highlights.length : 0 });
  };

  SHOTS.gold = function () {
    const p = start({ style: 'lagoon', seed: 'p19r16' });
    step(3);
    const gm = g(), a = rt();
    let guard = 0; while ((!a || !a.goldChests || a.goldChests.length === 0) && guard++ < 1400) stepOne();
    const c = a.goldChests[0];
    tp(c.x - 80, c.y + 55);
    nearFish(7, 75);
    if (!a.goldFish.length) { a.nextFishAt = 0; stepOne(); }
    if (a.goldFish.length && a.goldFish[0].f) { const f = a.goldFish[0].f; f.x = c.x - 38; f.y = c.y + 24; a.goldFish[0].x = f.x; a.goldFish[0].y = f.y; }
    orbit(c.x - 60, c.y + 40, 22, 1);
    step(5);
    focus((p.ship.x + c.x) / 2, (p.ship.y + c.y) / 2);
    S.tick = () => { orbit(c.x - 60, c.y + 40, 22, 1); stepOne(); focus((p.ship.x + c.x) / 2, (p.ship.y + c.y) / 2); };
    return frameInfo({ goldC: a.goldChests.length, goldF: a.goldFish.length });
  };

  function spectacleSetup(style, seed, bio) {
    const p = start({ style, seed });
    const gm = g(), sp = gm.spectacle;
    let guard = 0; while (sp.state === 'idle' && guard++ < 2600) stepOne();
    const a = sp.anchor;
    tp(a.x + 18, a.y + 10);
    guard = 0; while (sp.state === 'warn' && guard++ < 300) stepOne();
    nearFish(8, 55);
    if (bio === 'ice') {
      let g2 = 0; while (sp.state === 'active' && !(sp.iceZones || []).some((z) => z.struck && z.flash > 0) && g2++ < 220) stepOne();
      step(2);
    } else if (bio === 'graveyard') {
      let g2 = 0; while (sp.state === 'active' && !(sp.lanes || []).some((l) => l.fired && l.flash > 0) && g2++ < 280) stepOne();
      step(3);
    } else if (bio === 'trench') {
      let g2 = 0; while (sp.state === 'active' && (sp.geysers || []).filter((z) => z.erupted && z.flash > 0).length < 2 && g2++ < 240) stepOne();
      step(3);
    } else {
      step(40);
    }
    clearHud(true);
    orbit(a.x, a.y, 20, 1);
    step(3);
    focus(a.x, a.y);
    S.tick = () => { orbit(a.x, a.y, 20, 1); stepOne(); focus(a.x, a.y); };
    return frameInfo({ anchor: { x: +a.x.toFixed(0), y: +a.y.toFixed(0) } });
  }
  SHOTS.ice = () => spectacleSetup('strait', 'p19seed35', 'ice');
  SHOTS.grave = () => spectacleSetup('abyss', 'p19seed4', 'graveyard');
  SHOTS.trench = () => spectacleSetup('vortex', 'p19seed16', 'trench');
  SHOTS.village = () => spectacleSetup('isles', 'p19seed3', 'village');

  SHOTS.combat = function () {
    start({ style: 'lagoon', seed: 'p19seed0' });
    const gm = g(), c = gm.mapGen.map.center;
    tp(c.x, c.y);
    nearFish(10, 55);
    orbit(c.x, c.y, 22, 1);
    step(10);
    S.tick = () => { ensureFish(6, 58, c.x, c.y); orbit(c.x, c.y, 22, 1); stepOne(); };
    return frameInfo();
  };

  SHOTS.levelup = function () {
    const p = start({ style: 'lagoon', seed: 'p19firstrun5', build: false });
    const gm = g();
    let guard = 0, chosen = 0;
    while (guard++ < 4000) {
      if (gm.levelup && gm.levelup.active) {
        if (gm.director.time > 12) break;
        let idx = -1;
        for (let j = 0; j < gm.levelup.choices.length; j++) if (gm.levelup.canSelect(j) && !gm.levelup.isPicked(j)) { idx = j; break; }
        if (idx >= 0) { gm._pickChoice(idx); chosen++; } else gm.levelup.close();
        gm.levelup.update(1 / 30);
        stepOne(true, false);
        continue;
      }
      const fs = gm.fishSchool.fishes; let ax = 0, ay = 0;
      for (const f of fs) { if (!f || f.dead) continue; const dx = f.x - p.ship.x, dy = f.y - p.ship.y, d = Math.hypot(dx, dy) || 1; if (d < 180) { ax -= dx / d; ay -= dy / d; } }
      setInput(ax || 0.5, ay || -0.2, 0.9);
      stepOne(true, false);
    }
    if (gm.levelup && gm.levelup.active) {
      for (let i = 0; i < 21; i++) gm.levelup.update(1 / 30);
      if (gm.hud) { gm.hud.banner = null; gm.hud.evo = null; gm.hud.bossIntro = null; gm.hud.intro = null; }
      S.tick = () => { if (gm.levelup) gm.levelup.update(1 / 30); };
      return frameInfo({ levelupTitle: gm.levelup.title || '', picksLeft: gm.levelup.picksLeft, picksRequired: gm.levelup.picksRequired, choices: (gm.levelup.choices || []).map((c) => c.title || c.id) });
    }
    return frameInfo({ fail: true, chosen });
  };

  SHOTS.evolve = function () {
    const p = start({ style: 'lagoon', seed: 'p19firstrun5', buildMode: 'evo' });
    const gm = g(), c = gm.mapGen.map.center;
    gm.director.time = 64.5; if (gm.hud) gm.hud.time = gm.director.time;
    tp(c.x, c.y + 10);
    nearFish(10, 60);
    orbit(c.x, c.y + 10, 15, 1);
    step(5);
    clearHud();
    gm._evolve(p, 'broadside');
    S.tick = () => { orbit(c.x, c.y + 10, 20, 1); ensureFish(6, 60, c.x, c.y + 10); stepOne(); focus(c.x, c.y + 10); };
    return frameInfo({ cannonEvolved: !!(p.cannon && p.cannon.evolved) });
  };

  SHOTS.bossEntrance = function () {
    const { p, gm, m, c } = prepBoss();
    let guard = 0; while (!(gm.boss.active && gm.hud.bossIntro) && guard++ < 40) stepOne();
    const s = gm.players[0].ship; s.x = gm.boss.x + 95; s.y = gm.boss.y + 22; s.vx = 0; s.vy = 0;
    focus(c.x + 42, c.y + 10);
    S.tick = () => { stepOne(); focus(c.x + 42, c.y + 10); };
    return frameInfo();
  };

  SHOTS.bossPhase = function () {
    const { p, gm, m, c } = prepBoss();
    let guard = 0; while (!gm.boss.active && guard++ < 30) stepOne();
    enrageNow(gm);
    guard = 0; while (!(gm.hud.bossIntro && gm.hud.bossIntro.segment === 'phase') && guard++ < 30) stepOne();
    focus(gm.boss.x + 55, gm.boss.y + 15);
    S.tick = () => { stepOne(); focus(gm.boss.x + 55, gm.boss.y + 15); };
    return frameInfo();
  };

  function bossTeleSetup(colorblind) {
    const { p, gm, m, c } = prepBoss();
    gm.settings.data.colorblind = !!colorblind;
    let guard = 0; while (!gm.boss.active && guard++ < 30) stepOne();
    enrageNow(gm);
    // 等二阶段转场结束、进入三向礁刺前摇；等待窗口保持 BOSS 血量不提前死亡
    guard = 0;
    while (!(gm.boss.state === 'telegraph' && gm.boss.attack === 'triple') && guard++ < 420) {
      const s = gm.players[0].ship; s.x = gm.boss.x + 135; s.y = gm.boss.y + 35; s.vx = 0; s.vy = 0;
      gm.boss.hp = Math.max(gm.boss.hp, gm.boss.maxHp * 0.5);
      stepOne(); focus(gm.boss.x + 65, gm.boss.y + 18);
    }
    gm.boss.hp = gm.boss.maxHp * 0.28;
    let s = gm.players[0].ship; s.x = gm.boss.x + 135; s.y = gm.boss.y + 35; s.vx = 0; s.vy = 0;
    focus(gm.boss.x + 65, gm.boss.y + 18);
    S.tick = () => {
      const b = gm.boss, sh = gm.players[0].ship;
      if (b.hp < b.maxHp * 0.18) b.hp = b.maxHp * 0.18;
      if (b.state === 'telegraph') {
        if (b.timer <= b.telegraphDur * 0.40) {
          const gapA = (b.aim || 0) + Math.PI / 3;
          sh.x = b.x + Math.cos(gapA) * 150; sh.y = b.y + Math.sin(gapA) * 150; sh.vx = 0; sh.vy = 0;
          focus(b.x + Math.cos(gapA) * 55, b.y + Math.sin(gapA) * 55);
        } else {
          sh.x = b.x + 135; sh.y = b.y + 35; sh.vx = 0; sh.vy = 0;
          focus(b.x + 65, b.y + 18);
        }
      }
      stepOne();
    };
    return frameInfo({ attack: gm.boss.attack, teleDur: +gm.boss.telegraphDur.toFixed(2), colorblind: !!colorblind });
  }
  SHOTS.bossTele = () => bossTeleSetup(false);
  SHOTS.bossTeleCB = () => bossTeleSetup(true);

  SHOTS.bossKill = function () {
    const { p, gm, m, c } = prepBoss();
    gm.settings.data.colorblind = false;
    let guard = 0; while (!gm.boss.active && guard++ < 30) stepOne();
    gm.hud.bossIntro = null; gm.hud.banner = null; gm.hud.bossKillCue = null; gm.hud.executeFx = 0;
    gm._bossIntroWas = false; gm._bossTrans = null; gm.fade = 0;
    const b = gm.boss;
    b.state = 'recover';
    b.timer = 1.8;
    b._hintedRecover = true;
    b.hp = Math.max(0.001, b.maxHp * 0.0001);
    const s = gm.players[0].ship;
    s.x = b.x + 34; s.y = b.y + 10; s.vx = 0; s.vy = 0;
    focus(b.x, b.y);
    // 真实 boss.update：贴近力竭核心输出 → hp<=0 → _die → bossKill 事件 → HUD 击杀高潮卡
    stepOne();
    const cue = gm.hud.bossKillCue;
    S.tick = () => {
      if (gm.hud && gm.hud.bossKillCue) stepOne();
    };
    return frameInfo({
      attack: 'kill', bossState: gm.boss.state, killed: !!gm.boss.killed,
      cue: cue ? { name: cue.name, line: cue.line, dur: cue.dur, stageText: cue.stageText } : null,
    });
  };

  SHOTS.evac = function () {
    const p = start({ style: 'lagoon', seed: 'p19firstrun5', build: false });
    const gm = g();
    const r = autoStep((x) => x.evacuating && x.director.time >= 170.35);
    step(4, true, false);
    clearHud(true);
    focus(p.ship.x, p.ship.y);
    S.tick = () => { setInput(0.75, -0.35, 0.85); stepOne(); focus(p.ship.x, p.ship.y); };
    return frameInfo({ evacDone: r, kills: gm.director.totalKills, level: p.level });
  };

  SHOTS.result = function () {
    const gm = g();
    if (gm.scene === 'menu' || !gm.director) start({ style: 'lagoon', seed: 'p19firstrun5', build: false });
    if (gm.scene !== 'result') autoStep((x) => x.scene === 'result');
    if (gm.result) { gm.result.notice = ''; gm.result._noticeT = 0; }
    // 成片只保留结算主信息，不展示自动试玩拒绝契约的摘要卡（契约玩法仍在局内真实运行）
    if (gm.result && gm.result.stats) { gm.result.stats.nextStep = null; gm.result.stats.contract = null; }
    if (gm.contracts) { try { gm.contracts.decisions.length = 0; gm.contracts.accepted.clear(); gm.contracts.offers = {}; } catch (e) {} }
    if (gm.hud) gm.hud.banner = null;
    S.tick = () => { if (gm.scene === 'result') gm.update(DT); };
    const st = (gm.result && gm.result.stats) || {};
    return frameInfo({ resultActive: !!(gm.result && gm.result.active), win: st.win, score: st.score, kills: st.kills, level: st.level, evoNames: st.evoNames || [] });
  };

  SHOTS.menuClick = function () {
    const gm = g();
    if (gm.scene !== 'menu' && gm._toMenu) gm._toMenu();
    gm.running = false;
    gm._menuTrans = null; gm.fade = 0;
    gm._fallbackNoted = true;
    if (gm.menu) {
      gm.menu._closeModals();
      gm.menu.showCodex = false; gm.menu.showShipyard = false; gm.menu.showModes = false;
      gm.menu._unlockToast = null; gm.menu._yardMsg = ''; gm.menu.selectedMode = -1;
      gm.menu.time = 4;
      for (let i = 0; i < 10; i++) gm.menu.update(1 / 30);
    }
    gm.render();
    let fr = 0, tapped = false, clickedId = null;
    S.tick = () => {
      fr++;
      if (!tapped && fr === 12) {
        const list = gm.menu._entryCards || [];
        const c = list.find((x) => x.id === 'daily_tide') || list[1] || list[0];
        if (c) {
          clickedId = c.id;
          gm.input.onTap(c.x + c.w / 2, c.y + c.h / 2, true);
          tapped = true;
        }
      }
      if (gm.scene === 'menu') {
        if (gm.menu) gm.menu.update(1 / 30);
      } else if (gm.scene === 'game') {
        gm._menuTrans = null;
        if (gm.sound) { gm.sound.update = () => {}; gm.sound.play = () => {}; }
        // 取景清理：关闭新手提示，保留「每日潮汐」模式横幅（不改变已进入的 daily_tide 局内状态）
        if (gm.onboarding) { gm.onboarding.active = false; gm.onboarding.novice = false; gm.onboarding.tips = []; }
        if (gm._runTips) gm._runTips.length = 0;
        if (gm._shipRuleBanner) gm._shipRuleBanner.at = 99;
        if (!gm._fallbackNoted) gm._fallbackNoted = true;
        // 重播本局真实的「每日潮汐」模式横幅（_resetRun 中已发过一次，被开局今日目标横幅覆盖）
        if (!gm._p20v2DailyShown && gm._b1 && gm._b1.plan && typeof gm._banner === 'function') {
          gm._p20v2DailyShown = true;
          if (gm.hud) gm.hud.banner = null;
          const pl = gm._b1.plan;
          gm._banner(`每日潮汐 · 今日种子 ${pl.seed}｜词缀「${pl.affixName}」｜契约 ${pl.contractText}`, '#8fd6e8', true);
        }
        // 取景清理：跳过珊瑚花园开局目标提示，避免覆盖「每日潮汐」模式横幅
        if (gm._biome && !gm._biome._p20v2Quiet) {
          gm._biome._p20v2Quiet = true;
          if (!gm._biome.reefObj) gm._biome.reefObj = { done: true, skipped: true };
        }
        const p = gm.players[0];
        if (p) { p.ship.hp = p.ship.maxHp; p.ship.invincible = 0; }
        if (gm.levelup && gm.levelup.active) gm.levelup.close();
        p.pendingLevels = 0; gm._pendingLevels = 0;
        gm.update(1 / 30);
        if (p) { p.ship.hp = p.ship.maxHp; p.ship.invincible = 0; }
        if (gm.hud) gm.hud.time = gm.director.time;
      }
    };
    const c = (gm.menu && gm.menu._entryCards || []).find((x) => x.id === 'daily_tide');
    return { scene: gm.scene, entryCards: (gm.menu && gm.menu._entryCards || []).map((x) => x.id), tapTarget: c ? { x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.w), h: Math.round(c.h) } : null, clickedId };
  };

  SHOTS.codexFlip = function () {
    const gm = g();
    if (gm.scene !== 'menu' && gm._toMenu) gm._toMenu();
    gm.running = false;
    gm._menuTrans = null; gm.fade = 0;
    if (gm.menu) {
      gm.menu._closeModals();
      gm.menu._unlockToast = null; gm.menu._yardMsg = ''; gm.menu.selectedMode = -1;
      gm.menu.showCodex = true; gm.menu.codexTab = 8; gm.menu._achPage = 0; gm.menu.time = 2;
      try { gm.menu.archive.reload(); } catch (e) {}
      gm.render();
    }
    let fr = 0, tapped = false, pageBefore = 0, pageAfter = 0;
    S.tick = () => {
      fr++;
      if (gm.menu) gm.menu.update(1 / 30);
      const n = gm.menu && gm.menu._achNavRects;
      if (!tapped && fr === 8 && n && n.next) {
        pageBefore = n.page | 0;
        const b = n.next;
        gm.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
        tapped = true;
        const n2 = gm.menu._achNavRects;
        pageAfter = (n2 && n2.page) || gm.menu._achPage || 0;
      }
    };
    const n = gm.menu && gm.menu._achNavRects;
    return { tab: gm.menu ? gm.menu.codexTab : -1, pages: n ? n.pages : 0, pageBefore, pageAfter, navNext: n && n.next ? { w: n.next.w, h: n.next.h } : null };
  };

  SHOTS.yardReceipt = function () {
    const gm = g();
    if (gm.scene !== 'menu' && gm._toMenu) gm._toMenu();
    gm.running = false;
    gm._menuTrans = null; gm.fade = 0;
    const m = gm.menu;
    if (!m) return { fail: true };
    m._closeModals();
    m._unlockToast = null; m.selectedMode = -1;
    try { if (gm.meta.relics < 500) gm.meta.addRelics(500 - gm.meta.relics); } catch (e) {}
    m.showShipyard = true; m._yardMsg = ''; m._unlockToast = null; m.time = 2;
    m._layoutYard();
    gm.render();
    let fr = 0, tapped = false, tappedId = null, toast = null;
    S.tick = () => {
      fr++;
      m.update(1 / 30);
      if (!tapped && fr === 8) {
        const r = (m._yardRows || []).find((x) => x.id === 'hull') || (m._yardRows || [])[0];
        if (r) {
          tappedId = r.id;
          gm.input.onTap(r.x + r.w / 2, r.y + r.h / 2, true);
          tapped = true;
        }
      }
      if (m._unlockToast) toast = { text: m._unlockToast.text, sub: m._unlockToast.sub };
    };
    return { showShipyard: m.showShipyard, relics: gm.meta.relics, rows: (m._yardRows || []).map((r) => ({ id: r.id, h: Math.round(r.h) })), tappedId };
  };

  SHOTS.settingsCB = function () {
    const gm = g();
    if (gm.scene !== 'menu' && gm._toMenu) gm._toMenu();
    gm.running = false;
    gm._menuTrans = null; gm.fade = 0;
    const m = gm.menu;
    if (!m) return { fail: true };
    m._closeModals();
    m._unlockToast = null; m._yardMsg = ''; m.selectedMode = -1;
    m.showSettings = true; m.showFeedback = false; m.time = 2;
    gm.settings.data.colorblind = false;
    m._settingsLayout();
    gm.render();
    let fr = 0, tapped = false, row = null;
    S.tick = () => {
      fr++;
      if (m.update) m.update(1 / 30);
      if (!tapped && fr === 8) {
        row = (m._settingsRows || []).find((r) => r.key === 'colorblind');
        if (row) {
          gm.input.onTap(row.x + row.w / 2, row.y + row.h / 2, true);
          tapped = true;
        }
      }
    };
    return { showSettings: m.showSettings, colorblindBefore: false, row: row ? { x: Math.round(row.x), y: Math.round(row.y), w: Math.round(row.w), h: Math.round(row.h) } : null };
  };

  SHOTS.menu = function () {
    const gm = g();
    if (gm.scene !== 'menu' && gm._toMenu) gm._toMenu();
    gm.running = false;
    if (gm.menu) { gm.menu._closeModals(); gm.menu.showCodex = false; gm.menu.showShipyard = false; gm.menu.showModes = false; }
    for (let i = 0; i < 30; i++) if (gm.menu) gm.menu.update(1 / 30);
    S.tick = () => { if (gm.menu) gm.menu.update(1 / 30); };
    return { scene: gm.scene, entries: (gm.menu._entryCards || []).map((c) => c.id) };
  };

  SHOTS.codex = function () {
    const gm = g();
    if (gm.scene !== 'menu' && gm._toMenu) gm._toMenu();
    gm.running = false;
    if (gm.menu) { gm.menu._closeModals(); gm.menu.showCodex = true; gm.menu.codexTab = 9; try { gm.menu.archive.reload(); } catch (e) {} }
    for (let i = 0; i < 10; i++) if (gm.menu) gm.menu.update(1 / 30);
    S.tick = () => { if (gm.menu) gm.menu.update(1 / 30); };
    return { tab: gm.menu.codexTab, rows: gm.menu._p18NewRows ? gm.menu._p18NewRows().length : 0 };
  };

  SHOTS.shipyard = function () {
    const gm = g();
    if (gm.scene !== 'menu' && gm._toMenu) gm._toMenu();
    gm.running = false;
    if (gm.menu) { gm.menu._closeModals(); gm.menu.showShipyard = true; gm.menu._yardMsg = ''; try { gm.menu.archive.reload(); } catch (e) {} }
    for (let i = 0; i < 10; i++) if (gm.menu) gm.menu.update(1 / 30);
    S.tick = () => { if (gm.menu) gm.menu.update(1 / 30); };
    return { showShipyard: gm.menu.showShipyard };
  };

  window.__film = {
    setup(name) {
      S.tick = null;
      window.__live = {};
      const info = SHOTS[name]();
      window.__live = { name, info };
      return info;
    },
    tick() {
      if (S.tick) S.tick();
      const gm = g(), live = window.__live || {};
      live.t = +(gm.director && gm.director.time || 0).toFixed(2);
      live.scene = gm.scene;
      if (gm.menu) {
        live.toast = gm.menu._unlockToast ? { text: gm.menu._unlockToast.text, sub: gm.menu._unlockToast.sub } : null;
        live.codexTab = gm.menu.codexTab;
        live.achPage = gm.menu._achPage;
        live.relics = gm.meta && gm.meta.relics;
      }
      live.colorblind = !!(gm.settings && gm.settings.colorblind);
      live.fade = +(gm.fade || 0).toFixed(2);
      live.hitstop = +(gm.hitstop || 0).toFixed(2);
      live.slowmo = +(gm.slowmo || 0).toFixed(2);
      live.bossKillCue = gm.hud && gm.hud.bossKillCue ? { name: gm.hud.bossKillCue.name, line: gm.hud.bossKillCue.line, t: +gm.hud.bossKillCue.t.toFixed(2), dur: gm.hud.bossKillCue.dur } : null;
      live.mode = gm.mode && gm.mode.id ? gm.mode.id : null;
    },
    state() { return window.__live || {}; },
    frame() { const gm = g(); gm.render(); return gm.canvas.toDataURL('image/jpeg', 0.92); },
  };
})();
"""

PRESETS = {
    'vertical30': [
        ('coral', 84), ('reverse', 30), ('thunder', 30),
        ('blood', 18), ('fishrun', 18), ('fog', 18), ('gold', 18),
        ('ice', 24), ('grave', 24), ('trench', 24), ('village', 18),
        ('combat', 30), ('levelup', 36), ('evolve', 36),
        ('bossEntrance', 42), ('bossPhase', 36), ('bossTele', 30), ('bossTeleCB', 30), ('bossKill', 24),
        ('evac', 30), ('result', 36),
        ('menuClick', 36), ('codex', 24), ('codexFlip', 24), ('shipyard', 36), ('yardReceipt', 30), ('settingsCB', 24),
    ],
    'horizontal60': [
        ('coral', 105), ('reverse', 45), ('thunder', 45),
        ('blood', 39), ('fishrun', 39), ('fog', 39), ('gold', 39),
        ('ice', 45), ('grave', 45), ('trench', 45), ('village', 45),
        ('combat', 60), ('levelup', 90), ('evolve', 90),
        ('bossEntrance', 90), ('bossPhase', 90), ('bossTele', 135),
        ('evac', 90), ('result', 105),
        ('menu', 90), ('codex', 105), ('shipyard', 135),
    ],
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--html', default=str(DEFAULT_HTML))
    ap.add_argument('--preset', default='vertical30', choices=list(PRESETS))
    ap.add_argument('--out', required=True)
    ap.add_argument('--clips', default='')
    ap.add_argument('--size', default='', help='CSS size, default vertical=432x768@2.5 horizontal=1280x720@1.5')
    args = ap.parse_args()
    html = pathlib.Path(args.html).resolve()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    vertical = args.preset == 'vertical30'
    if args.size:
        w, h, dpr = [float(x) for x in args.size.lower().replace('@', 'x').split('x')]
    elif vertical:
        w, h, dpr = 432, 768, 2.5
    else:
        w, h, dpr = 1280, 720, 1.5
    clips = PRESETS[args.preset]
    if args.clips:
        want = {x.strip() for x in args.clips.split(',') if x.strip()}
        clips = [(n, f) for (n, f) in clips if n in want]
    manifest = {'html': str(html), 'preset': args.preset, 'viewport': [w, h, dpr], 'clips': {}, 'startedAt': time.strftime('%Y-%m-%d %H:%M:%S')}
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, headless=True, args=['--no-sandbox', '--use-angle=gl', '--disable-dev-shm-usage'])
        ctx = br.new_context(viewport={'width': int(w), 'height': int(h)}, device_scale_factor=dpr)
        page = ctx.new_page(); page.set_default_timeout(180000)
        errs = []
        page.on('pageerror', lambda e: errs.append('pageerror:' + str(e)))
        page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        page.goto(html.as_uri() + '?tlm=off', wait_until='load')
        page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        page.add_style_tag(content='#hud{display:none!important}')
        page.evaluate(JS)
        for name, nframes in clips:
            if nframes <= 0:
                continue
            cdir = out / name; cdir.mkdir(parents=True, exist_ok=True)
            t0 = time.time()
            res = page.evaluate("(n)=>{ const info = window.__film.setup(n); const img = window.__film.frame(); return {info, img}; }", name)
            info = res['info']
            (cdir / 'f0000.jpg').write_bytes(base64.b64decode(res['img'].split(',', 1)[1]))
            for i in range(1, nframes):
                b64 = page.evaluate("()=>{ window.__film.tick(); return window.__film.frame(); }")
                (cdir / f'f{i:04d}.jpg').write_bytes(base64.b64decode(b64.split(',', 1)[1]))
            live = page.evaluate("() => window.__film.state()")
            manifest['clips'][name] = {'frames': nframes, 'sec': round(nframes / 30, 3), 'info': info, 'live': live, 'wallSec': round(time.time() - t0, 1)}
            print(f'{name:14s} {nframes:3d}f  {time.time()-t0:5.1f}s  {json.dumps(info, ensure_ascii=False)[:240]}')
        manifest['errs'] = errs[:10]
        manifest['finishedAt'] = time.strftime('%Y-%m-%d %H:%M:%S')
        ctx.close(); br.close()
    (out / 'clips.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print('errs', errs[:5])


if __name__ == '__main__':
    main()
