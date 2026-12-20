#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q01 操作、输入与帧稳定 —— 本地验收采样工具（同机/同视口/同场景，可对基线 worktree 复跑）。

口径（必须如实标注）：
  - 视口 1280×720，seed scan1（沉船墓场），Chrome headless；本机无 /dev/dri，WebGL 走 ANGLE SwiftShader。
  - 因此实时 rAF 一律走「low 画质档 + 2D 海面兜底」同机降级路径，只用于前后相对对比；
    不得把 SwiftShader 数据冒充真机 GPU 60fps 结论。
  - 逻辑场景（固定 1/60 步长 update+render）分离测量 JS 帧耗时、长帧、>33ms 帧数。
  - 场景覆盖：空场、密集敌群、全屏弹幕、Boss 战、升级面板、进化瞬间。

用法：
  python3 tools/perf/p22q_01_perf.py --root . --mode logic --out docs/review/p22q/01/data/logic_after.json
  python3 tools/perf/p22q_01_perf.py --root /workspace/ocean-baseline --mode logic --out .../logic_before.json
  python3 tools/perf/p22q_01_perf.py --root . --mode realtime --seconds 15 --out .../realtime_after.json
  python3 tools/perf/p22q_01_perf.py --root . --mode input --out .../input_after.json
  python3 tools/perf/p22q_01_perf.py --root . --mode record --video-dir .../videos
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import math
import pathlib
import socket
import subprocess
import sys
import threading
import time
import urllib.request

from playwright.sync_api import sync_playwright

VIEW = {"width": 1280, "height": 720}
DT = 1 / 60.0

COMMON_JS = r"""
window.__P22Q = (() => {
  const G = () => window.__game;
  const DT = 1 / 60;
  function q(arr, k) {
    if (!arr || !arr.length) return 0;
    const a = arr.slice().sort((x, y) => x - y);
    return +(a[Math.min(a.length - 1, Math.floor(a.length * k))] || 0).toFixed(3);
  }
  function stats(arr) {
    const s = arr.slice().sort((x, y) => x - y);
    return {
      n: arr.length, avg: +(arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length)).toFixed(3),
      p50: q(arr, 0.5), p95: q(arr, 0.95), p99: q(arr, 0.99), max: q(arr, 1),
      over16: arr.filter((v) => v > 16).length,
      over33: arr.filter((v) => v > 33).length,
      over50: arr.filter((v) => v > 50).length,
    };
  }
  function setup(opts = {}) {
    const g = G();
    g.running = false;
    try { if (g.scene === 'result' && g._pending) g._settleRun(); } catch (e) {}
    try { if (g.scene !== 'menu') g._toMenu(); } catch (e) {}
    g.menu.showCodex = false;
    const mi = g.menu.modes.findIndex((m) => m.id === (opts.mode || 'solo'));
    g.menu.selectedMode = mi >= 0 ? mi : 0;
    const si = g.menu.ships.findIndex((s) => s.id === (opts.ship || 'sail'));
    g.menu.selectedShip = si >= 0 ? si : 0;
    g.startRun();
    if (g._pendingStart) {
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false;
      g._startRunNow();
    }
    if (opts.low !== false) {
      try { g.settings.set('quality', 'low'); } catch (e) {}
      try { g._applyPresentationSettings(); } catch (e) {}
      g._seaFallback = true;
      g.seaGL = null;
    }
    if (opts.soundOff !== false) {
      if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
    }
    const p = g.players[0];
    if (g.levelup && g.levelup.active) g.levelup._hardClose();
    p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
    if (g._cine) g._cine = null;
    if (g.hud) { g.hud.intro = null; g.hud.banner = null; }
    g.fade = 0;
    g._lvSnapState = 'idle';
    g.director.time = opts.t0 != null ? opts.t0 : 20;
    p.level = 6; p.nextXp = 1e9; p.xp = 0;
    p.ship.invincible = 1e9; p.ship.hp = p.ship.maxHp;
    const c = g.mapGen.map.center;
    p.ship.x = c.x; p.ship.y = c.y; p.ship.vx = 0; p.ship.vy = 0;
    if (g.camera) { g.camera.x = c.x - g.camera.viewW / 2; g.camera.y = c.y - g.camera.viewH / 2; g.camera._clamp(); }
    if (g.fishSchool) {
      g.fishSchool.fishes.length = 0;
      g.fishSchool.projectiles.length = 0;
      g.fishSchool.zones.length = 0;
      g.fishSchool._acc = 0;
    }
    if (g.boss && g.boss.active) { try { g.boss.active = false; } catch (e) {} }
    g.hitstop = 0; g.slowmo = 0; g._hitstopLock = 0; g._lightStopCd = 0;
    if (g._hitstopWin) { g._hitstopWin.t = 0; g._hitstopWin.used = 0; }
    g.input.channels[0] = { active: false, dx: 0, dy: 0, mag: 0, id: 0, touchId: null };
    if (g.input.channels[1]) g.input.channels.forEach((ch) => { ch.active = false; ch.dx = 0; ch.dy = 0; ch.mag = 0; ch.touchId = null; });
    return p;
  }
  function applyBuild(full) {
    const g = G();
    if (!full) return;
    const p = g.players[0];
    const W = window.__CONFIG ? window.__CONFIG.weapons : null;
    const lv = {
      broadside: 4, sail: 2, lightning: 3, lantern: 2, dolphin: 2, whirlpool: 2, charge: 2,
      frost: 2, tentacle: 1, mine: 2, beacon: 1, ballista: 2, whalesong: 1, trawl: 2,
      depthcharge: 2, whaleoil: 2, compass: 2, ram: 1, net: 2, school: 1, tide: 2, keel: 2,
      loader: 2, barnacle: 1,
    };
    for (const id of Object.keys(lv)) {
      if (p.weapons[id] === undefined) continue;
      const max = W && W[id] && W[id].maxLevel ? W[id].maxLevel : lv[id];
      p.weapons[id] = Math.min(max, lv[id]);
      if (id === 'broadside' && p.cannon) p.cannon.setLevel(p.weapons[id]);
      else if (p[id] && p[id].setLevel) p[id].setLevel(p.weapons[id]);
    }
    if (g._syncWeaponMods) g._syncWeaponMods(p);
  }
  function steer(g, p, frame) {
    const a = frame * 0.014 + Math.sin(frame * 0.004) * 0.9;
    const ang = (Math.floor(frame / 90) % 2 === 0) ? a : a + Math.PI;
    g.input.channels[0] = { active: true, dx: Math.cos(ang), dy: Math.sin(ang), mag: 1, id: 0, touchId: null };
  }
  function maintainFish(g, p, n, frame) {
    let alive = 0;
    for (const f of g.fishSchool.fishes) if (!f.dead) alive++;
    for (let j = alive; j < n; j++) {
      const a = j * 2.399 + frame * 0.01;
      const d = 70 + ((j * 37 + frame * 13) % 190);
      const kinds = ['herring', 'common', 'puffer', 'armored', 'elite', 'eel', 'herring', 'common', 'angler', 'herring', 'elite'];
      const kind = kinds[j % kinds.length];
      const nf = g.fishSchool._makeKind(p.ship.x + Math.cos(a) * d, p.ship.y + Math.sin(a) * d, kind, 3);
      g.fishSchool.fishes.push(nf);
    }
  }
  function maintainBullets(g, p, n, frame) {
    const arr = g.fishSchool.projectiles;
    let add = n - arr.length;
    if (add <= 0) return;
    let seed = (frame * 2654435761 + 12345) >>> 0;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < add; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 160 + rnd() * 420;
      const x = p.ship.x + Math.cos(a) * d;
      const y = p.ship.y + Math.sin(a) * d;
      const ta = Math.atan2(p.ship.y - y, p.ship.x - x) + (rnd() - 0.5) * 0.5;
      const sp = 70 + rnd() * 110;
      arr.push({
        type: i % 5 === 0 ? 'ink' : 'water', x, y,
        vx: Math.cos(ta) * sp, vy: Math.sin(ta) * sp,
        r: 7, life: 2.2, dmg: 1, shock: 0.15,
        puddleRadius: 26, puddleTime: 1.2, puddleDrag: 2.4,
        playerId: 0,
      });
    }
  }
  function spawnBoss(g, p, frame) {
    const c = g.mapGen.map.center;
    if (!g.boss || !g.boss.spawn) return;
    if (!g.boss.active) {
      g.boss.spawn({ x: c.x, y: c.y });
      g.boss.maxHp = Math.max(1, g.boss.maxHp) * 8;
      g.boss.hp = g.boss.maxHp;
      try { g.boss.cyclesLeft = 60; } catch (e) {}
    }
    if (g.boss.active) {
      if (frame >= 90 && !g._p22qBossEnraged && g.boss._enrage) {
        try { g.boss._enrage(g.events, [p.ship]); } catch (e) {}
        g._p22qBossEnraged = true;
      }
      g.boss.hp = Math.max(g.boss.hp, g.boss.maxHp * 0.55);
    }
  }
  function sceneTick(scene, frame, dt) {
    const g = G();
    const p = g.players[0];
    p.ship.invincible = 1e9;
    p.ship.hp = p.ship.maxHp;
    p.nextXp = 1e9; p.pendingLevels = 0; g._pendingLevels = 0;
    if (g.levelup && g.levelup.active && scene !== 'levelup') g.levelup._hardClose();
    if (scene === 'empty') {
      steer(g, p, frame);
      g.fishSchool._acc = 0;
      g.fishSchool.fishes.length = 0;
      g.fishSchool.projectiles.length = 0;
    } else if (scene === 'dense') {
      steer(g, p, frame);
      maintainFish(g, p, 36, frame);
    } else if (scene === 'bullets') {
      steer(g, p, frame);
      maintainFish(g, p, 30, frame);
      maintainBullets(g, p, 140, frame);
    } else if (scene === 'boss') {
      steer(g, p, frame);
      maintainFish(g, p, 16, frame);
      spawnBoss(g, p, frame);
    } else if (scene === 'levelup') {
      steer(g, p, frame);
      maintainFish(g, p, 24, frame);
      if (!g.levelup.active) {
        if (frame % 120 === 0 || frame === 0) p.pendingLevels = 1;
      } else if (frame > 0 && frame % 120 === 110) {
        g.levelup._hardClose();
        p.pendingLevels = 1;
      }
    } else if (scene === 'evolve') {
      steer(g, p, frame);
      maintainFish(g, p, 24, frame);
      const kinds = ['lightning', 'frost', 'whirlpool', 'broadside', 'dolphin', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong', 'cleaver', 'tether', 'ricochet', 'charge'];
      if (frame > 0 && frame % 80 === 10) {
        const idx = ((frame / 80) | 0) % kinds.length;
        const kind = kinds[idx];
        const inst = p[kind === 'broadside' ? 'cannon' : kind];
        if (inst && !inst.evolved && g._evolve) g._evolve(p, kind);
      }
    }
  }
  function runSceneLogic(scene, frames, opts = {}) {
    const g = G();
    const p = g.players[0];
    const setupRes = setup({ low: true, soundOff: true });
    applyBuild(opts.build !== undefined ? opts.build : scene !== 'empty');
    g._p22qBossEnraged = false;
    const U = [], R = [], T = [];
    const firstFrames = [];
    for (let f = 0; f < frames; f++) {
      sceneTick(scene, f, DT);
      const t0 = performance.now();
      g.update(DT);
      const t1 = performance.now();
      g.render();
      const t2 = performance.now();
      U.push(+(t1 - t0).toFixed(3));
      R.push(+(t2 - t1).toFixed(3));
      T.push(+(t2 - t0).toFixed(3));
      if (f < 3) firstFrames.push({ frame: f, update: +(t1 - t0).toFixed(2), render: +(t2 - t1).toFixed(2) });
    }
    return {
      scene, frames,
      build: opts.build !== undefined ? opts.build : scene !== 'empty',
      update: stats(U), render: stats(R), frame: stats(T),
      firstFrames,
      objects: {
        fish: g.fishSchool.fishes.length,
        projectiles: g.fishSchool.projectiles.length,
        particles: g.vfx.parts.filter((q) => q.t > 0).length,
        rings: g.vfx.rings.filter((q) => q.t > 0).length,
        fx: g.fx.items.length,
        levelupActive: !!(g.levelup && g.levelup.active),
        bossActive: !!(g.boss && g.boss.active),
      },
      viewport: [g.viewW, g.viewH], tier: g.renderTier, renderScale: g.renderScale,
      barrier: g.glCanvas && g.glCanvas.getContext ? (() => {
        try {
          const gl = g.glCanvas.getContext('webgl');
          const e = gl && gl.getExtension('WEBGL_debug_renderer_info');
          return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : null;
        } catch (e) { return null; }
      })() : null,
    };
  }
  function makeController(scene) {
    const g = G();
    let frame = 0;
    if (scene === 'levelup') { g._p22qLvCycle = 0; }
    return setInterval(() => {
      try { sceneTick(scene, frame, 0.016); } catch (e) { window.__p22qCtrlErr = String(e); }
      frame++;
    }, 50);
  }
  async function runSceneRealtime(scene, seconds, opts = {}) {
    const g = G();
    g.running = false;
    await new Promise((r) => setTimeout(r, 80));
    const p = setup({ low: true, soundOff: true });
    applyBuild(opts.build !== undefined ? opts.build : scene !== 'empty');
    g._p22qBossEnraged = false;
    // 先渲染一帧就绪
    g.update(DT); g.render();
    g.lastTs = 0;
    const hasSampler = typeof g.perfSampleStart === 'function';
    if (hasSampler) g.perfSampleStart({ expectedMs: 16.67 });
    g.running = true;
    g.start();
    const ctrl = makeController(scene);
    const M = { u: [], r: [] };
    const origU = g.update.bind(g), origR = g.render.bind(g);
    g.update = function (dt) { const t0 = performance.now(); origU(dt); M.u.push(+(performance.now() - t0).toFixed(3)); };
    g.render = function () { const t0 = performance.now(); origR(); M.r.push(+(performance.now() - t0).toFixed(3)); };
    const iv = [];
    let long33 = 0, long50 = 0, long100 = 0, dropped = 0, frames = 0;
    const t0 = performance.now();
    await new Promise((resolve) => {
      let last = 0;
      function tick(ts) {
        frames++;
        if (last) {
          const d = ts - last;
          iv.push(+d.toFixed(2));
          if (d > 33) long33++;
          if (d > 50) long50++;
          if (d > 100) long100++;
          if (d > 16.67 * 1.5) dropped++;
        }
        last = ts;
        if (performance.now() - t0 < seconds * 1000) requestAnimationFrame(tick);
        else resolve();
      }
      requestAnimationFrame(tick);
    });
    clearInterval(ctrl);
    const wall = (performance.now() - t0) / 1000;
    const sampler = hasSampler ? g.perfSampleStop() : null;
    g.running = false;
    g.update = origU; g.render = origR;
    const q2 = (a, k) => {
      if (!a.length) return 0;
      const s = a.slice().sort((x, y) => x - y);
      return +s[Math.min(s.length - 1, Math.floor(s.length * k))].toFixed(2);
    };
    return {
      scene, seconds: +wall.toFixed(1), frames, fps: +(frames / Math.max(0.1, wall)).toFixed(1),
      rAF: {
        p50: q2(iv, 0.5), p95: q2(iv, 0.95), p99: q2(iv, 0.99), max: q2(iv, 1),
        over33: long33, over50: long50, over100: long100, dropped,
      },
      updateMs: stats(M.u), renderMs: stats(M.r),
      gameTime: g.director ? +g.director.time.toFixed(1) : 0,
      sampler,
      ctrlErr: window.__p22qCtrlErr || null,
      viewport: [g.viewW, g.viewH], tier: g.renderTier, renderScale: g.renderScale,
      mode: 'low-tier + 2D sea fallback (headless SwiftShader; NOT real-device GPU)',
    };
  }
  function pixHash(g, p) {
    try {
      const dpr = g.dpr || 1;
      const sx = Math.round((p.ship.x - g.camera.x) * dpr) - 80;
      const sy = Math.round((p.ship.y - g.camera.y) * dpr) - 80;
      const w = 160, h = 160;
      const x0 = Math.max(0, Math.min(g.canvas.width - 1, sx));
      const y0 = Math.max(0, Math.min(g.canvas.height - 1, sy));
      const ww = Math.max(1, Math.min(w, g.canvas.width - x0));
      const hh = Math.max(1, Math.min(h, g.canvas.height - y0));
      const data = g.ctx.getImageData(x0, y0, ww, hh).data;
      let sum = 0;
      for (let i = 0; i < data.length; i += 16) sum = (sum * 33 + data[i] + data[i + 1] * 3 + data[i + 2] * 7) >>> 0;
      return sum;
    } catch (e) { return -1; }
  }
  function runLong(seconds, renderEvery = 20) {
    const g = G();
    const p = setup({ low: true, soundOff: true });
    applyBuild(true);
    g._p22qBossEnraged = false;
    const frames = Math.round(seconds * 60);
    const U = [], R = [], T = [];
    let lvOpens = 0, evoN = 0, bossFrames = 0, lvFrames = 0;
    const evoKinds = ['lightning', 'frost', 'whirlpool', 'broadside', 'dolphin', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong', 'cleaver', 'tether', 'ricochet', 'charge', 'lantern'];
    let evoIdx = 0;
    for (let f = 0; f < frames; f++) {
      const t = f / 60;
      const bossPhase = t >= seconds * 0.45;
      p.nextXp = 1e9; p.pendingLevels = 0; g._pendingLevels = 0;
      p.ship.invincible = 1e9; p.ship.hp = p.ship.maxHp;
      steer(g, p, f);
      maintainFish(g, p, bossPhase ? 18 : 30, f);
      if (bossPhase) { spawnBoss(g, p, f); bossFrames++; } else if (g.boss && g.boss.active) { try { g.boss.active = false; } catch (e) {} }
      // 周期进化（每 6s 一次，覆盖慢动作与粒子）
      if (f > 0 && f % 360 === 180) {
        const kind = evoKinds[evoIdx % evoKinds.length];
        const inst = p[kind === 'broadside' ? 'cannon' : kind];
        if (inst && !inst.evolved && g._evolve) { g._evolve(p, kind); evoN++; }
        evoIdx++;
      }
      // 周期升级面板：打开并选 1 张，覆盖面板打开/关闭长帧
      if (f > 0 && f % 600 === 300 && !(g.levelup && g.levelup.active)) {
        p.pendingLevels = 1; lvOpens++;
      }
      if (g.levelup && g.levelup.active) {
        lvFrames++;
        if (g.levelup.gate <= 0) {
          for (let ci = 0; ci < (g.levelup.choices || []).length; ci++) {
            if (g.levelup.canSelect(ci)) { g._pickChoice(ci); break; }
          }
        }
      }
      const t0 = performance.now();
      g.update(DT);
      const t1 = performance.now();
      U.push(+(t1 - t0).toFixed(3));
      if (renderEvery > 0 && f % renderEvery === 0) {
        const r0 = performance.now();
        g.render();
        const r1 = performance.now();
        R.push(+(r1 - r0).toFixed(3));
        T.push(+(r1 - t0).toFixed(3));
      }
    }
    return {
      scene: 'long', seconds, frames,
      update: stats(U), renderSampled: stats(R), frameSampled: stats(T),
      renderEvery, lvOpens, lvFrames, evoN, bossFrames,
      objects: { fish: g.fishSchool.fishes.length, projectiles: g.fishSchool.projectiles.length,
        particles: g.vfx.parts.filter((q) => q.t > 0).length, rings: g.vfx.rings.filter((q) => q.t > 0).length },
      viewport: [g.viewW, g.viewH], tier: g.renderTier, renderScale: g.renderScale,
    };
  }
  function dispatchTouch(g, type, id, x, y) {
    const t = { identifier: id, clientX: x, clientY: y };
    const ev = { changedTouches: [t], touches: type === 'end' ? [] : [t] };
    if (type === 'start') g.input._onStart(ev);
    else if (type === 'move') g.input._onMove(ev);
    else g.input._onEnd(ev);
  }
  return { G, q, stats, setup, applyBuild, sceneTick, runSceneLogic, runSceneRealtime, runLong, dispatchTouch, pixHash, makeController, steer, maintainFish, maintainBullets };
})();
"""

INPUT_JS = r"""
async () => {
  const { G, setup, applyBuild, dispatchTouch, pixHash } = window.__P22Q;
  const DT = 1 / 60;
  const g = G();
  const out = { viewport: [g.viewW, g.viewH], tier: g.renderTier, renderScale: g.renderScale };
  // 音频节点探针（先测，不影响后面手动步进）
  try {
    const s = g.sound;
    if (s && s.ok) {
      const t0 = performance.now();
      for (let i = 0; i < 20; i++) { s._last = {}; s.play('hit', { src: 'cannon' }); }
      const t1 = performance.now();
      for (let i = 0; i < 60; i++) { s._musicT = 0; s.update(0.016, { scene: 'game', t: 60, density: 0.8, hp: 0.5, boss: true, bossHp: 0.5, storm: 0.5 }); }
      const t2 = performance.now();
      out.audio = { ok: true, state: s.ctx && s.ctx.state, burst20Ms: +(t1 - t0).toFixed(2), update60Ms: +(t2 - t1).toFixed(2), maxSfx: s._maxSfx, maxMusic: s._maxMusic };
    } else {
      out.audio = { ok: false };
    }
  } catch (e) { out.audio = { ok: false, err: String(e) }; }

  const p = setup({ low: true, soundOff: false });
  applyBuild(true);
  // 固定相机中心，便于像素响应比较
  function recenter() {
    const c = g.mapGen.map.center;
    p.ship.x = c.x; p.ship.y = c.y; p.ship.vx = 0; p.ship.vy = 0;
    if (g.camera) { g.camera.x = c.x - g.camera.viewW / 2; g.camera.y = c.y - g.camera.viewH / 2; g.camera._clamp(); }
    g._lvSnapState = 'idle';
  }
  // 静默渲染稳定一帧
  recenter();
  g.update(DT); g.render();
  const zones = () => (g.input.zones || []).slice();

  function trial(kind, i, withPixels) {
    const zs = zones();
    const z = zs.find((q) => q.kind === kind);
    if (!z) return { trial: i + 1, kind, registered: false, error: 'no-zone' };
    const a = p.actions;
    let before = 0;
    if (kind === 'dash') {
      a.dashCd = 0; a._dashBuf = null; a.dashDeny = 0; a.stats.dash = 0; p.ship.dashT = 0;
      before = a.stats.dash;
    } else if (kind === 'skill') {
      p.skill.cd = 0; p.skill.castT = 0; p._skillBufUntil = 0; g._skillCasts = 0;
      before = 0;
    } else if (kind === 'charge') {
      a.cancelCharge(); a.chargeCd = 0; a._chargeBuf = null; a.chargeDeny = 0; a.stats.chargeShots = 0;
      before = a.stats.chargeShots;
    }
    const hash0 = withPixels ? (recenter(), g.render(), pixHash(g, p)) : 0;
    const tid = 300 + i;
    const t0 = performance.now();
    dispatchTouch(g, 'start', tid, z.x, z.y);
    let frames = 99, visualFrames = -1, visualMs = -1;
    if (kind === 'charge') {
      for (let f = 0; f < 24; f++) { g.update(DT); }
      g.render();
      const tr = performance.now();
      dispatchTouch(g, 'end', tid, z.x, z.y);
      for (let f = 1; f <= 3; f++) {
        g.update(DT);
        if (withPixels) {
          g.render();
          const h = pixHash(g, p);
          if (visualFrames < 0 && hash0 >= 0 && h !== hash0) { visualFrames = f; visualMs = +(performance.now() - t0).toFixed(2); }
        }
        if (a.stats.chargeShots > before) { frames = f; break; }
      }
      if (frames === 99) frames = -1;
      if (visualFrames < 0) visualFrames = frames;
    } else {
      for (let f = 1; f <= 3; f++) {
        g.update(DT);
        if (withPixels) {
          g.render();
          const h = pixHash(g, p);
          if (visualFrames < 0 && hash0 >= 0 && h !== hash0) { visualFrames = f; visualMs = +(performance.now() - t0).toFixed(2); }
        }
        const now = kind === 'dash' ? a.stats.dash : (p.skill.cd > 0.5 ? 1 : 0);
        if (now > before) { frames = f; break; }
      }
      if (frames === 99) frames = -1;
      dispatchTouch(g, 'end', tid, z.x, z.y);
      if (visualFrames < 0) visualFrames = frames;
    }
    return {
      trial: i + 1, kind, stateFrames: frames, visualFrames, visualMs: +visualMs.toFixed(2),
      registered: frames > 0 && frames <= 2,
    };
  }

  // 20 次 冲刺 / 技能 / 蓄力（旧操作蓄力键）输入登记；前 5 次附像素响应
  const trials = { dash: [], skill: [], charge: [] };
  for (let i = 0; i < 20; i++) trials.dash.push(trial('dash', i, i < 5));
  for (let i = 0; i < 20; i++) trials.skill.push(trial('skill', i, i < 5));
  try { g.settings.data.controlScheme = 'legacy'; } catch (e) {}
  p.actions.scheme = 'legacy'; p.actions.legacy = true;
  g._updateActionZones();
  for (let i = 0; i < 20; i++) trials.charge.push(trial('charge', i, i < 5));
  out.trials = trials;
  out.trialSummary = {};
  for (const k of ['dash', 'skill', 'charge']) {
    const arr = trials[k];
    out.trialSummary[k] = {
      total: arr.length,
      registered: arr.filter((t) => t.registered).length,
      stateFrames: arr.map((t) => t.stateFrames),
      visualFrames: arr.slice(0, 5).map((t) => t.visualFrames),
      visualMs: arr.slice(0, 5).map((t) => t.visualMs),
      maxFrames: Math.max(...arr.map((t) => (t.stateFrames < 0 ? 999 : t.stateFrames))),
    };
  }

  // 输入缓冲（80–120ms）；dash/skill 用 streamlined 区域
  try { g.settings.data.controlScheme = 'streamlined'; } catch (e) {}
  p.actions.scheme = 'streamlined'; p.actions.legacy = false;
  g._updateActionZones();
  const buf = {};
  function startAt(kind) {
    let z = zones().find((q) => q.kind === kind);
    if (!z) {
      const diag = { kind, kinds: zones().map((q) => q.kind), scene: g.scene, scheme: g.settings.controlScheme, lv: !!(g.levelup && g.levelup.active), players: g.players.length, running: g.running, paused: g.paused };
      throw new Error('no-zone ' + JSON.stringify(diag));
    }
    return z;
  }
  {
    const a = p.actions;
    a.dashCd = 0.08; a._dashBuf = null; a.stats.dash = 0; a.stats.dashBuffered = 0; p.ship.dashT = 0;
    const z = startAt('dash'); const tid = 501;
    dispatchTouch(g, 'start', tid, z.x, z.y);
    let hit = -1;
    for (let f = 1; f <= 10; f++) { g.update(DT); if (a.stats.dash > 0) { hit = f; break; } }
    dispatchTouch(g, 'end', tid, z.x, z.y);
    buf.dash = { cdAtPress: 0.08, hitFrame: hit, buffered: a.stats.dashBuffered, pass: hit > 0 && hit <= 8 && a.stats.dashBuffered > 0 };
  }
  {
    const a = p.actions;
    a.dashCd = 0.22; a._dashBuf = null; a.stats.dash = 0; a.stats.dashBuffered = 0;
    const z = startAt('dash'); const tid = 502;
    dispatchTouch(g, 'start', tid, z.x, z.y);
    for (let f = 1; f <= 18; f++) g.update(DT);
    dispatchTouch(g, 'end', tid, z.x, z.y);
    buf.dashExpired = { cdAtPress: 0.22, fired: a.stats.dash > 0, buffered: a.stats.dashBuffered, pass: a.stats.dash === 0 && a.stats.dashBuffered === 0 };
  }
  {
    p.skill.cd = 0.08; p.skill.castT = 0; p._skillBufUntil = 0; p._skillBuffered = 0; g._skillCasts = 0;
    const z = startAt('skill'); const tid = 503;
    dispatchTouch(g, 'start', tid, z.x, z.y);
    let hit = -1;
    for (let f = 1; f <= 10; f++) { g.update(DT); if (p.skill.cd > 0.5) { hit = f; break; } }
    dispatchTouch(g, 'end', tid, z.x, z.y);
    const buffered = (p._skillBuffered || 0) + (g._skillCasts || 0);
    buf.skill = { cdAtPress: 0.08, hitFrame: hit, buffered, pass: hit > 0 && hit <= 8 && buffered > 0 };
  }
  {
    p.skill.cd = 0.22; p.skill.castT = 0; p._skillBufUntil = 0; p._skillBuffered = 0; g._skillCasts = 0;
    const z = startAt('skill'); const tid = 504;
    dispatchTouch(g, 'start', tid, z.x, z.y);
    for (let f = 1; f <= 18; f++) g.update(DT);
    dispatchTouch(g, 'end', tid, z.x, z.y);
    const fired = p.skill.cd > 0.5;
    buf.skillExpired = { cdAtPress: 0.22, fired, buffered: (p._skillBuffered || 0) + (g._skillCasts || 0), cdAfter: +p.skill.cd.toFixed(2), pass: !fired && (p._skillBuffered || 0) === 0 };
  }
  try { g.settings.data.controlScheme = 'legacy'; } catch (e) {}
  p.actions.scheme = 'legacy'; p.actions.legacy = true;
  g._updateActionZones();
  {
    const a = p.actions;
    a.cancelCharge(); a.chargeCd = 0.08; a._chargeBuf = null; a.chargeDeny = 0; a.stats.chargeBuffered = 0; a.stats.chargeStarted = 0;
    p.skill.cd = 0; // avoid interference
    const z = startAt('charge'); const tid = 505;
    dispatchTouch(g, 'start', tid, z.x, z.y);
    let hit = -1;
    for (let f = 1; f <= 10; f++) { g.update(DT); if (a.charging) { hit = f; break; } }
    for (let f = 0; f < 24; f++) g.update(DT);
    dispatchTouch(g, 'end', tid, z.x, z.y);
    for (let f = 0; f < 3; f++) g.update(DT);
    buf.charge = { cdAtPress: 0.08, startFrame: hit, buffered: a.stats.chargeBuffered, fired: a.stats.chargeShots > 0, pass: hit > 0 && hit <= 8 && a.stats.chargeBuffered > 0 && a.stats.chargeShots > 0 };
  }
  {
    const a = p.actions;
    a.cancelCharge(); a.chargeCd = 0.22; a._chargeBuf = null; a.chargeDeny = 0; a.stats.chargeBuffered = 0;
    const z = startAt('charge'); const tid = 506;
    dispatchTouch(g, 'start', tid, z.x, z.y);
    for (let f = 1; f <= 18; f++) g.update(DT);
    const startedLate = a.charging;
    dispatchTouch(g, 'end', tid, z.x, z.y);
    a.cancelCharge();
    buf.chargeExpired = { cdAtPress: 0.22, startedLate, buffered: a.stats.chargeBuffered, pass: !startedLate && a.stats.chargeBuffered === 0 };
  }
  out.buffer = buf;

  // 冲刺不被受击/后摇/顿帧吞掉
  {
    const a = p.actions;
    a.dashCd = 0; a._dashBuf = null; a.stats.dash = 0; p.ship.dashT = 0;
    a.cancelCharge(); p.buffs.moor = 0;
    p.ship.hurt = 1; p.ship.recoil = 1; p.ship.hitShake = 1;
    g.hitstop = 0.08; g._hitstopLock = 0; g._hitstopWin = { t: 0, used: 0 }; g._lightStopCd = 0;
    recenter();
    const x0 = p.ship.x, y0 = p.ship.y;
    const z = startAt('dash'); const tid = 601;
    dispatchTouch(g, 'start', tid, z.x, z.y);
    g.update(DT);
    const dashOn = p.ship.dashT > 0;
    for (let f = 0; f < 3; f++) g.update(DT);
    dispatchTouch(g, 'end', tid, z.x, z.y);
    const moved = Math.hypot(p.ship.x - x0, p.ship.y - y0);
    out.dashNotSwallowed = { dashOn, moved: +moved.toFixed(2), hitstop: g.hitstop, pass: dashOn && moved > 2 };
    g.hitstop = 0; p.ship.hurt = 0; p.ship.recoil = 0; p.ship.hitShake = 0;
  }

  // 摇杆死区 / 对角线归一 / 双指不抢指针 / 移出按钮松手 / 移出按钮后松手
  const dead = {};
  {
    g.input.reset();
    const cx = 360, cy = 470;
    dispatchTouch(g, 'start', 701, cx, cy);
    dispatchTouch(g, 'move', 701, cx + 10, cy);
    const inDead = { mag: g.input.channels[0].mag, active: g.input.channels[0].active, dx: g.input.channels[0].dx };
    dispatchTouch(g, 'move', 701, cx + 14, cy);
    const edgeDead = { mag: g.input.channels[0].mag, dx: g.input.channels[0].dx };
    dispatchTouch(g, 'move', 701, cx + 48, cy + 48);
    const diag = {
      dx: +g.input.channels[0].dx.toFixed(5), dy: +g.input.channels[0].dy.toFixed(5),
      mag: +g.input.channels[0].mag.toFixed(5),
      unit: +Math.hypot(g.input.channels[0].dx, g.input.channels[0].dy).toFixed(5),
    };
    // 双指：第二指在空白区按下/移动，不抢第一指摇杆
    const beforeCh = { dx: g.input.channels[0].dx, dy: g.input.channels[0].dy, touchId: g.input.channels[0].touchId };
    dispatchTouch(g, 'start', 702, 640, 300);
    dispatchTouch(g, 'move', 702, 700, 300);
    const afterSecond = {
      ch0: { dx: +g.input.channels[0].dx.toFixed(5), dy: +g.input.channels[0].dy.toFixed(5), touchId: g.input.channels[0].touchId, active: g.input.channels[0].active },
      ch1Active: g.input.channels[1].active,
    };
    // 双指：第二指点冲刺键，移动也不抢摇杆
    const z = zones().find((q) => q.kind === 'dash');
    p.actions.dashCd = 0; p.actions._dashBuf = null; p.actions.stats.dash = 0; p.ship.dashT = 0;
    dispatchTouch(g, 'start', 703, z.x, z.y);
    dispatchTouch(g, 'move', 703, 500, 300);
    const third = {
      dash: p.actions.stats.dash, ch0Active: g.input.channels[0].active,
      ch0Dx: +g.input.channels[0].dx.toFixed(5), ch0Touch: g.input.channels[0].touchId,
    };
    dispatchTouch(g, 'end', 702, 700, 300);
    dispatchTouch(g, 'end', 703, 500, 300);
    dispatchTouch(g, 'end', 701, cx + 48, cy + 48);
    dead.deadzone = {
      cfg: window.__CONFIG ? window.__CONFIG.joystick : null,
      inDead, edgeDead, diag, afterSecond, third,
      pass: inDead.mag === 0 && edgeDead.mag === 0 && Math.abs(diag.unit - 1) < 1e-4 && diag.mag > 0.99 &&
        afterSecond.ch0.touchId === 701 && Math.abs(afterSecond.ch0.dx - beforeCh.dx) < 1e-4 && !afterSecond.ch1Active &&
        third.dash > 0 && third.ch0Active && third.ch0Touch === 701,
    };
  }
  {
    // 手指移出按钮正确松手：coop 救援键（actionHeld 必须释放）
    g.input.reset();
    const origBtns = g.input.actionButtons;
    g.input.actionButtons = [
      { x: 260, y: 240, r: 30, enabled: true, label: '救援', progress: 0 },
      { x: 380, y: 240, r: 30, enabled: true, label: '救援', progress: 0 },
    ];
    dispatchTouch(g, 'start', 801, 260, 240);
    const pressed = g.input.actionHeld[0];
    dispatchTouch(g, 'move', 801, 260, 310);
    const releasedOnLeave = !g.input.actionHeld[0] && g.input._actionTouch[0] === null;
    dispatchTouch(g, 'end', 801, 260, 310);
    g.input.reset();
    g.input.actionButtons = origBtns;
    dead.buttonLeave = { pressed, releasedOnLeave, pass: pressed && releasedOnLeave };
  }
  {
    // 蓄力键按下后手指移出按钮外再松手：摇杆/蓄力必须正确取消，不粘滞
    g.input.reset();
    const a = p.actions;
    a.cancelCharge(); a.chargeCd = 0; a._chargeBuf = null;
    const z = zones().find((q) => q.kind === 'charge');
    dispatchTouch(g, 'start', 802, z.x, z.y);
    const charging0 = a.charging;
    dispatchTouch(g, 'move', 802, z.x - 90, z.y - 50);
    const stillCharging = a.charging;
    dispatchTouch(g, 'end', 802, z.x - 90, z.y - 50);
    const released = !a.charging && a.touchId === null;
    dead.chargeSlideOff = { charging0, stillCharging, released, pass: charging0 && stillCharging && released };
  }
  out.input = dead;

  // 船型惯性差异（纯 Ship 物理隔离测）
  let shipMod = null, cfgMod = null;
  try { shipMod = await import('./js/ship.js'); cfgMod = (await import('./js/config.js')).CONFIG; } catch (e) {}
  const feel = {};
  if (shipMod && cfgMod) {
    const sea = { gradientAt: (x, y, t, out) => { const o = out || {}; o.gx = 0; o.gy = 0; return o; }, currentAt: (x, y, out) => { const o = out || {}; o.x = 0; o.y = 0; o.k = 0; return o; }, heightAt: () => 0 };
    const map = { rocks: [], vortex: null, liveVortex: null, width: cfgMod.world.width, height: cfgMod.world.height };
    for (const def of cfgMod.ships) {
      const s = new shipMod.Ship(1000, 1000);
      s.shipId = def.id; s.shipType = def.mark || def.id;
      const inp = { active: true, dx: 1, dy: 0, mag: 1 };
      for (let i = 0; i < 30; i++) s.update(1 / 60, inp, sea, map, 1);
      const v30 = s.vx;
      for (let i = 0; i < 30; i++) s.update(1 / 60, inp, sea, map, 1);
      const v60 = s.vx;
      // 松手滑行到速度 < 12 的帧数
      const coast = { active: false, dx: 0, dy: 0, mag: 0 };
      let stopFrames = 0;
      while (s.vx > 12 && stopFrames < 300) { s.update(1 / 60, coast, sea, map, 1); stopFrames++; }
      // 反向回正：向右满速后按左，速度降到 0 的帧数
      const s2 = new shipMod.Ship(1000, 1000);
      s2.shipId = def.id; s2.shipType = def.mark || def.id;
      for (let i = 0; i < 120; i++) s2.update(1 / 60, inp, sea, map, 1);
      const rev = { active: true, dx: -1, dy: 0, mag: 1 };
      let revFrames = 0;
      while (s2.vx > 0 && revFrames < 300) { s2.update(1 / 60, rev, sea, map, 1); revFrames++; }
      feel[def.id] = { v30: +v30.toFixed(1), v60: +v60.toFixed(1), stopFrames, revFrames, feel: s._feel };
    }
    const vals = Object.keys(feel);
    const distinct = new Set(vals.map((k) => `${feel[k].v30}|${feel[k].stopFrames}|${feel[k].revFrames}`)).size >= 4;
    feel.pass = distinct && vals.every((k) => feel[k].v30 > 30 && feel[k].stopFrames > 0 && feel[k].revFrames > 0);
  }
  out.shipFeel = feel;

  // 镜头平滑跟随/少量前视：纯转向 180 帧，镜头无抖动、无 NaN、前视有界
  {
    setup({ low: true, soundOff: true });
    const g2 = G(); const p2 = g2.players[0];
    g2.fishSchool.fishes.length = 0; g2.fishSchool.projectiles.length = 0;
    p2.cannon.timer = 999;
    for (const k of ['lightning', 'lantern', 'dolphin', 'whirlpool', 'charge', 'frost', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong', 'trawl', 'depthcharge', 'whaleoil', 'cleaver', 'tether', 'ricochet']) {
      if (p2[k] && p2[k].update) p2[k].update = () => {};
    }
    g2.camera.shake = 0; g2.camera.kickX = 0; g2.camera.kickY = 0; g2.camera.punchK = 0;
    const camSteps = [], lookSamples = [];
    for (let f = 0; f < 180; f++) {
      const a = f * 0.05;
      g2.input.channels[0] = { active: true, dx: Math.cos(a), dy: Math.sin(a), mag: 1, id: 0, touchId: null };
      const cx0 = g2.camera.x, cy0 = g2.camera.y;
      g2.update(1 / 60);
      if (f > 30) {
        camSteps.push(+Math.hypot(g2.camera.x - cx0, g2.camera.y - cy0).toFixed(3));
        lookSamples.push(+Math.hypot(g2.camera._lookX || 0, g2.camera._lookY || 0).toFixed(1));
      }
    }
    const fin = camSteps.every((v) => Number.isFinite(v));
    const maxStep = Math.max(...camSteps), maxLook = Math.max(...lookSamples);
    const mean = camSteps.reduce((a, b) => a + b, 0) / Math.max(1, camSteps.length);
    const jumps = camSteps.filter((v, i, arr) => i > 0 && Math.abs(v - arr[i - 1]) > mean * 1.2 + 0.6).length;
    out.camera = {
      shake: +g2.camera.shake.toFixed(3), maxStep, meanStep: +mean.toFixed(3), maxLook, jumps,
      finite: fin, pass: fin && g2.camera.shake === 0 && maxLook <= (window.__CONFIG.camera.lookMax || 120) + 0.5 && jumps <= 2,
    };
  }
  return out;
}
"""


def start_server(root: pathlib.Path):
    last = None
    for _ in range(40):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        proc = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
            cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        url = f"http://127.0.0.1:{port}/preview.html"
        for _ in range(150):
            if proc.poll() is not None:
                last = f"server exit {proc.returncode}"
                break
            try:
                with urllib.request.urlopen(url, timeout=0.5) as r:
                    if r.status == 200:
                        return proc, url
            except Exception as e:
                last = e
            time.sleep(0.05)
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except Exception:
            proc.kill()
    raise RuntimeError(f"无法启动静态服务: {last}")


def launch_browser(pw):
    last = None
    for channel in ("chrome", "msedge", None):
        try:
            b = pw.chromium.launch(
                channel=channel, headless=True,
                args=["--js-flags=--expose-gc", "--autoplay-policy=no-user-gesture-required"],
            )
            print(f"浏览器: {channel or 'bundled chromium'}")
            return b
        except Exception as e:
            last = e
    raise RuntimeError(f"无法启动浏览器: {last}")


def open_game(browser, base, seed="scan1", tier="low", video_dir=None):
    kwargs = dict(viewport=VIEW)
    if video_dir:
        kwargs["record_video_dir"] = str(video_dir)
        kwargs["record_video_size"] = VIEW
    ctx = browser.new_context(**kwargs)
    page = ctx.new_page()
    page.set_default_timeout(240_000)
    errs = []
    page.on("console", lambda m: errs.append((m.type, m.text[:200])) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e)[:300])))
    page.goto(f"{base}?seed={seed}&tlm=off&tier={tier}", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=90_000)
    page.evaluate(COMMON_JS)
    page.evaluate("async () => { const m = await import('./js/config.js'); window.__CONFIG = m.CONFIG; }")
    return ctx, page, errs


def mode_logic(browser, base, args):
    scenes = ["empty", "dense", "bullets", "boss", "levelup", "evolve"]
    frames = args.frames
    ctx, page, errs = open_game(browser, base)
    page.evaluate("window.__game.running = false")
    out = {"mode": "logic fixed-step 1/60 (update+render JS, low + 2D fallback)", "scenes": {}}
    for sc in scenes:
        r = page.evaluate("([sc, n]) => window.__P22Q.runSceneLogic(sc, n)", [sc, frames])
        r.pop("barrier", None)
        out["scenes"][sc] = r
        print(f"  [logic] {sc:8s} frame p50={r['frame']['p50']:.2f} p95={r['frame']['p95']:.2f} p99={r['frame']['p99']:.2f} max={r['frame']['max']:.2f} >33={r['frame']['over33']}  update p95={r['update']['p95']:.2f} render p95={r['render']['p95']:.2f}")
    out["errors"] = errs[:5]
    out["note"] = "同机同视口 1280x720；本机无 GPU（ANGLE SwiftShader），渲染为 2D 海面兜底 low 档；不代表真机 GPU 绝对帧率。"
    ctx.close()
    return out


def mode_realtime(browser, base, args):
    scenes = ["empty", "dense", "bullets", "boss", "levelup", "evolve"]
    ctx, page, errs = open_game(browser, base)
    out = {"mode": "realtime rAF (low + 2D fallback, headless SwiftShader)", "seconds": args.seconds, "scenes": {}}
    for sc in scenes:
        r = page.evaluate("([sc, s]) => window.__P22Q.runSceneRealtime(sc, s)", [sc, args.seconds])
        out["scenes"][sc] = r
        ra = r["rAF"]
        print(f"  [realtime] {sc:8s} rAF p50={ra['p50']:.1f} p95={ra['p95']:.1f} p99={ra['p99']:.1f} >33={ra['over33']} dropped={ra['dropped']} fps={r['fps']:.1f}  update p95={r['updateMs']['p95']:.2f} render p95={r['renderMs']['p95']:.2f}")
    out["errors"] = errs[:5]
    ctx.close()
    return out


def mode_long(browser, base, args):
    ctx, page, errs = open_game(browser, base)
    page.evaluate("window.__game.running = false")
    r = page.evaluate("([sec, re]) => window.__P22Q.runLong(sec, re)", [args.seconds, args.render_every])
    r["errors"] = errs[:5]
    print(f"  [long] {args.seconds:.0f}s update p50={r['update']['p50']:.2f} p95={r['update']['p95']:.2f} p99={r['update']['p99']:.2f} max={r['update']['max']:.2f} >33={r['update']['over33']} | renderSampled p95={r['renderSampled']['p95']:.2f} >33={r['renderSampled']['over33']} lv={r['lvOpens']} evo={r['evoN']}")
    ctx.close()
    return r


def mode_input(browser, base, args):
    ctx, page, errs = open_game(browser, base)
    out = page.evaluate(INPUT_JS)
    out["errors"] = errs[:5]
    if "trialSummary" in out:
        for k, v in out["trialSummary"].items():
            print(f"  [input] {k:6s} registered={v['registered']}/{v['total']} stateFrames={v['stateFrames'][:5]}... max={v['maxFrames']} visualFrames={v['visualFrames']}")
    if "buffer" in out:
        print("  [buffer]", {k: v.get("pass") for k, v in out["buffer"].items()})
    if "input" in out:
        print("  [joystick] deadzone", out["input"]["deadzone"].get("pass"), "buttonLeave", out["input"].get("buttonLeave", {}).get("pass"), "chargeSlide", out["input"].get("chargeSlideOff", {}).get("pass"))
    if "dashNotSwallowed" in out:
        print("  [dashNotSwallowed]", out["dashNotSwallowed"])
    if "shipFeel" in out:
        print("  [shipFeel]", {k: (v.get("stopFrames"), v.get("revFrames")) if isinstance(v, dict) and "stopFrames" in v else v for k, v in out["shipFeel"].items()})
    if "camera" in out:
        print("  [camera]", out["camera"])
    ctx.close()
    return out


def mode_record(browser, base, args):
    scenes = ["dense", "bullets", "boss"]
    vdir = pathlib.Path(args.video_dir)
    vdir.mkdir(parents=True, exist_ok=True)
    meta = {}
    for sc in scenes:
        tmp = vdir / f"_tmp_{sc}"
        tmp.mkdir(parents=True, exist_ok=True)
        ctx, page, errs = open_game(browser, base, video_dir=tmp)
        secs = args.seconds
        # 录制时让场景先就绪 2 秒，再录 30 秒
        page.evaluate("async ([sc, secs]) => { await window.__P22Q.runSceneRealtime(sc, secs); }", [sc, secs])
        page.close()
        ctx.close()
        vids = sorted(tmp.glob("*.webm"), key=lambda p: p.stat().st_mtime)
        if not vids:
            meta[sc] = {"error": "no video"}
            continue
        raw = vdir / f"录屏_{sc}_30s.webm"
        raw.write_bytes(vids[-1].read_bytes())
        mp4 = vdir / f"录屏_{sc}_30s.mp4"
        try:
            subprocess.run(
                ["ffmpeg", "-y", "-i", str(raw), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(mp4)],
                check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
        except Exception as e:
            meta[sc] = {"webm": str(raw.name), "mp4Error": str(e)}
            continue
        meta[sc] = {"webm": raw.name, "mp4": mp4.name, "bytes": mp4.stat().st_size, "seconds": secs}
        print(f"  [record] {sc}: {mp4.name} ({mp4.stat().st_size} bytes)")
        try:
            raw.unlink()
        except Exception:
            pass
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--mode", choices=["logic", "realtime", "input", "record", "long"], required=True)
    ap.add_argument("--out", default="")
    ap.add_argument("--video-dir", default="docs/review/p22q/01/videos")
    ap.add_argument("--frames", type=int, default=360)
    ap.add_argument("--seconds", type=float, default=12.0)
    ap.add_argument("--render-every", type=int, default=20)
    ap.add_argument("--label", default="")
    args = ap.parse_args()

    root = pathlib.Path(args.root).resolve()
    srv, base = start_server(root)
    print(f"服务: {base}  根: {root}")
    try:
        with sync_playwright() as pw:
            browser = launch_browser(pw)
            try:
                if args.mode == "logic":
                    result = mode_logic(browser, base, args)
                elif args.mode == "realtime":
                    result = mode_realtime(browser, base, args)
                elif args.mode == "input":
                    result = mode_input(browser, base, args)
                elif args.mode == "long":
                    result = mode_long(browser, base, args)
                else:
                    result = mode_record(browser, base, args)
            finally:
                browser.close()
    finally:
        try:
            srv.terminate()
            srv.wait(timeout=3)
        except Exception:
            try:
                srv.kill()
            except Exception:
                pass
    result = {"label": args.label or args.mode, "root": str(root), "viewport": VIEW, **result}
    out_text = json.dumps(result, ensure_ascii=False, indent=1)
    if args.out:
        p = pathlib.Path(args.out)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(out_text, encoding="utf-8")
        print(f"已写入 {p}")
    else:
        print(out_text)


if __name__ == "__main__":
    main()
