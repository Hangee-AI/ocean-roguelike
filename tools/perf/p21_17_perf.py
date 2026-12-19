#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-17 操作流畅度与帧稳定剖析工具（同机、同视口、同场景；可对基线 worktree 复跑）。

覆盖（1280×720 / seed scan1 沉船墓场，Boss 为三线舷炮弹幕型）：
  1) 3 分钟固定步长对局（60Hz）：连续移动、连续普攻/技能、密集命中（维持 N 敌）、
     Boss 弹幕与狂潮转阶段、进化慢动作；输出帧耗时分布、顿帧占比、长帧、GC/堆、
     对象数峰值、输入→移动响应、开火间隔稳定性、更新分段耗时占比。
  2) 同机降级实时跑（low 画质档 + 2D 海面兜底）：rAF 帧间隔、update/render JS 耗时、
     LongTask、GC 近似（堆回落）、输入/开火响应。用于无真机/无 GPU 环境下的同机前后对比。
  3) WebGL 冒烟：记录同机 SwiftShader 下 high/low 画质档的渲染耗时，作为「真实 60Hz 门槛
     需真机/GPU，当前环境 BLOCKED」的实测依据（不伪造数据）。
  4) 可选 CPU 火焰图（--profile-out）：Chrome CPU Profile + 自绘 SVG 火焰图 + 文本日志。
  5) 可选录屏（--video-out）：降级实时画面录屏（webm）。

用法：
  python3 tools/perf/p21_17_perf.py --root . --label after --out docs/review/p21/17/data/after.json
  python3 tools/perf/p21_17_perf.py --root ../ocean-baseline --label baseline --out .../baseline.json
"""
from __future__ import annotations

import argparse
import json
import pathlib
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

from playwright.sync_api import sync_playwright


LOGIC_JS = r"""
() => {
  const g = window.__game;
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  g.running = false;
  g.menu.showCodex = false;
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false;
    g._startRunNow();
  }
  const p = g.players[0];
  p.ship.invincible = 1e9;
  if (g.levelup && g.levelup.active) g.levelup._hardClose();
  p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
  if (g._cine) g._cine = null;

  // 代表性中后期构筑（自然对局 3 分钟时常见量级），部分进化留给脚本时间点触发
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
  g.director.time = 12; // 跳过开局引入/补给卡，直接进入战斗段
  p.level = 6; p.nextXp = 1e9; p.xp = 0;
  p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;

  // 事件计数（推送钩子：不改变数组内容）
  const evCounts = {};
  let evFrame = 0, evFrameMax = 0;
  const origPush = g.events.push.bind(g.events);
  g.events.push = function (...a) {
    for (const e of a) {
      evFrame++;
      const t = e && e.type ? e.type : 'unknown';
      evCounts[t] = (evCounts[t] || 0) + 1;
    }
    return origPush(...a);
  };

  // 分段计时
  const timers = {}, tcounts = {};
  const wrap = (obj, key, label) => {
    if (!obj || typeof obj[key] !== 'function') return;
    const orig = obj[key].bind(obj);
    obj[key] = function (...a) {
      const t0 = performance.now();
      const r = orig(...a);
      timers[label] = (timers[label] || 0) + (performance.now() - t0);
      tcounts[label] = (tcounts[label] || 0) + 1;
      return r;
    };
  };
  wrap(g.vfx, 'update', 'vfx.update'); wrap(g.fx, 'update', 'fx.update');
  wrap(g.hud, 'update', 'hud.update'); wrap(g.fishSchool, 'update', 'fish.update');
  wrap(g.shark, 'update', 'shark.update'); wrap(g.boss, 'update', 'boss.update');
  wrap(g.camera, 'update', 'camera.update'); wrap(g.sound, 'update', 'sound.update');
  wrap(g.seaLife, 'update', 'sealife.update'); wrap(g.sea, 'update', 'sea.update');
  wrap(g.postfx, 'update', 'postfx.update');
  wrap(p.ship, 'update', 'ship.update'); wrap(p.cannon, 'update', 'cannon.update');
  for (const k of ['lightning', 'lantern', 'dolphin', 'whirlpool', 'charge', 'frost',
    'tentacle', 'mine', 'beacon', 'ballista', 'whalesong', 'trawl', 'depthcharge', 'whaleoil']) {
    wrap(p[k], 'update', 'w.' + k);
  }

  // 主炮开火间隔（游戏时间）
  let fires = [];
  let fireCount = 0;
  const origFire = p.cannon._fire.bind(p.cannon);
  p.cannon._fire = function (events, follow) {
    fireCount++;
    fires.push(+g.director.time.toFixed(4));
    return origFire(events, follow);
  };

  // 顿帧调用统计
  let hsCalls = 0;
  const origHs = g._applyHitstop.bind(g);
  g._applyHitstop = function (sec) {
    const r = origHs(sec);
    if (r > 0) hsCalls++;
    return r;
  };

  // 输入→移动响应（常态 & 顿帧中）；用零初速单帧位移判定，返回所需帧数
  const c = g.mapGen.map.center;
  function responseProbe(forceHitstop) {
    p.ship.x = c.x; p.ship.y = c.y; p.ship.vx = 0; p.ship.vy = 0;
    g.hitstop = forceHitstop ? 0.075 : 0;
    g._hitstopLock = 0; g._lightStopCd = 0;
    if (g._hitstopWin) { g._hitstopWin.t = 0; g._hitstopWin.used = 0; }
    g.input.channels[0] = { active: true, dx: 1, dy: 0, mag: 1, id: 0, touchId: null };
    const x0 = p.ship.x;
    const timer0 = p.cannon.timer;
    p.cannon.timer = 0.005;
    const fc0 = fireCount;
    let frames = 0;
    for (let i = 0; i < 4; i++) {
      g.update(1 / 60);
      frames++;
      if (p.ship.x - x0 > 1e-4) break;
    }
    return {
      frames,
      dx: +(p.ship.x - x0).toFixed(3),
      hitstopStillOn: g.hitstop > 0,
      fired: fireCount > fc0,
      timerBefore: +timer0.toFixed(3),
    };
  }
  const nk = g.settings ? g.settings.data.hitstop : null;
  // 临时确保顿帧倍率为标准（不改变持久化设置之外的值）
  if (g.settings) g.settings.data.hitstop = 'std';
  const latencyNormal = responseProbe(false);
  const latencyHitstop = responseProbe(true);
  if (g.settings) g.settings.data.hitstop = nk || 'std';

  // 3 分钟对局脚本（固定 1/60 步长，按局内时钟推进到 180s）
  const updateMs = [];
  const bucket = { size: 10, rows: [] };
  let frames = 0, hsFrames = 0, freezeRun = 0, maxFreezeRun = 0, freezeRuns = 0;
  let slowmoFrames = 0, lvFrames = 0;
  let bossActiveFrames = 0, bossEnraged = false, bossSpawnCount = 0;
  const bossMoves = {};
  let lastBossAttack = null;
  let dashStart = p.actions ? p.actions.stats.dash : 0;
  let skillStart = p.actions ? p.actions.stats.chargeShots : 0;
  const spans = { skillCastOk: 0 };
  const origCast = g._castSkill ? g._castSkill.bind(g) : null;
  if (origCast) g._castSkill = function (pl) { const r = origCast(pl); if (r) spans.skillCastOk++; return r; };
  const objPeak = { fish: 0, alive: 0, bullets: 0, vfxParts: 0, vfxRings: 0, fxItems: 0, wakes: 0, orbs: 0, floaters: 0, impacts: 0, burning: 0, evFrame: 0 };
  const objLast = {};
  const heapSamples = [];
  const spikes = [];
  const evolveAt = [28, 62, 96, 134];
  const evolveKinds = ['lightning', 'frost', 'whirlpool', 'broadside'];
  let evoIdx = 0;
  const evolveLog = [];
  let lastSec = -1;
  let clientHeapMin = 1e18, clientHeapMax = 0, heapDrops = 0, lastHeap = 0;
  let longTasks16 = 0, longTasks33 = 0, longTasks50 = 0;
  const tWall0 = performance.now();
  let bucketT = 110, bucketHits = 0, bucketHs = 0, bucketMax = 0, bucketSum = 0, bucketFrames = 0;
  const MAX_FRAMES = 30000;

  while (g.director.time < 180 && frames < MAX_FRAMES && !g.finished) {
    const t = g.freshFrame !== undefined ? g.director.time : g.director.time;
    // 连续移动：平滑绕圈 + 每 90 帧一次急转反向
    const baseA = frames * 0.014 + Math.sin(frames * 0.004) * 0.9;
    const ang = (Math.floor(frames / 90) % 2 === 0) ? baseA : baseA + Math.PI;
    g.input.channels[0] = { active: true, dx: Math.cos(ang), dy: Math.sin(ang), mag: 1, id: 0, touchId: null };
    p.ship.invincible = 1e9;
    p.ship.hp = p.ship.maxHp;

    // 密集命中：维持 N=36 敌人（含精英）
    let aliveN = 0;
    for (const f of g.fishSchool.fishes) if (!f.dead) aliveN++;
    for (let j = aliveN; j < 36; j++) {
      const a = j * 2.399 + frames * 0.01;
      const d = 70 + ((j * 37 + frames * 13) % 190);
      const kind = j % 11 === 0 ? 'elite' : (j % 5 === 0 ? 'common' : (j % 7 === 0 ? 'puffer' : 'herring'));
      const nf = g.fishSchool._makeKind(p.ship.x + Math.cos(a) * d, p.ship.y + Math.sin(a) * d, kind, 3);
      g.fishSchool.fishes.push(nf);
    }

    // Boss 弹幕（沉船缝合怪：三线舷炮/狂潮相位）；持续在场以便覆盖 3 分钟
    if (t >= 12 && (!g.boss || !g.boss.active) && g.boss && g.boss.spawn) {
      g.boss.spawn({ x: c.x, y: c.y });
      g.boss.maxHp = Math.max(1, g.boss.maxHp) * 8;
      g.boss.hp = g.boss.maxHp;
      try { g.boss.cyclesLeft = 60; } catch (e) { /* ignore */ }
      bossSpawnCount++;
    }
    if (g.boss && g.boss.active) {
      bossActiveFrames++;
      if (!bossEnraged && t >= 40 && g.boss._enrage) {
        try { g.boss._enrage(g.events, [p.ship]); } catch (e) { /* ignore */ }
        bossEnraged = true;
      }
      if (t >= 40) g.boss.hp = Math.max(g.boss.hp, g.boss.maxHp * 0.55);
      if (g.boss.attack && g.boss.attack !== lastBossAttack) {
        lastBossAttack = g.boss.attack;
        bossMoves[g.boss.attack] = (bossMoves[g.boss.attack] || 0) + 1;
      }
    }

    // 进化（含慢动作/演出）
    if (evoIdx < evolveAt.length && t >= evolveAt[evoIdx]) {
      const kind = evolveKinds[evoIdx++];
      if (g._evolve) {
        const before = p[kind === 'broadside' ? 'cannon' : kind] && p[kind === 'broadside' ? 'cannon' : kind].evolved;
        if (!before) { g._evolve(p, kind); evolveLog.push({ t: +t.toFixed(1), kind }); }
      }
    }
    // 技能：冲刺 + 风暴之眼 + 自动穿甲炮
    if (frames % 45 === 0 && g._tryDash) g._tryDash(p);
    if (frames % 60 === 0 && origCast) g._castSkill(p);

    // 自动选卡（若自然升级弹出面板）：每次选一张合法卡，仍推进 update 让门槛/动画前进
    let picked = false;
    if (g.levelup && g.levelup.active) {
      lvFrames++;
      for (let ci = 0; ci < g.levelup.choices.length; ci++) {
        if (!g.levelup.isPicked(ci) && g.levelup.canSelect(ci)) {
          if (g._pickChoice(ci)) { picked = true; break; }
        }
      }
    }
    const hs = g.hitstop > 0, sm = g.slowmo > 0;
    if (hs) { hsFrames++; freezeRun++; if (freezeRun > maxFreezeRun) maxFreezeRun = freezeRun; }
    else { if (freezeRun > 0) freezeRuns++; freezeRun = 0; }
    if (sm) slowmoFrames++;
    evFrame = 0;
    const t0 = performance.now();
    g.update(1 / 60);
    const dtMs = performance.now() - t0;
    updateMs.push(+dtMs.toFixed(3));
    if (evFrame > evFrameMax) evFrameMax = evFrame;
    if (dtMs > 16) longTasks16++;
    if (dtMs > 33) longTasks33++;
    if (dtMs > 50) longTasks50++;
    if (dtMs > 8 && spikes.length < 20) spikes.push({ frame: frames, t: +g.director.time.toFixed(1), ms: +dtMs.toFixed(2) });
    frames++;
    evFrameMax = Math.max(evFrameMax, 0);

    // 10s 分桶（用于前后帧时间图）
    bucketSum += dtMs; bucketFrames++;
    if (dtMs > bucketMax) bucketMax = dtMs;
    if (hs) bucketHs++;
    if (g.director.time >= bucketT) {
      bucket.rows.push({
        t: bucketT, frames: bucketFrames,
        avgMs: +(bucketSum / Math.max(1, bucketFrames)).toFixed(3),
        maxMs: +bucketMax.toFixed(2),
        hitstopRatio: +(bucketHs / Math.max(1, bucketFrames)).toFixed(3),
      });
      bucketT += 10; bucketSum = 0; bucketFrames = 0; bucketMax = 0; bucketHs = 0;
    }

    // 对象数 / 堆每秒采样
    const sec = Math.floor(g.director.time);
    if (sec !== lastSec) {
      lastSec = sec;
      const counts = {
        fish: g.fishSchool.fishes.length,
        alive: g.fishSchool.aliveCount,
        bullets: p.cannon.bullets.length,
        vfxParts: g.vfx.parts.filter((q) => q.t > 0).length,
        vfxRings: g.vfx.rings.filter((q) => q.t > 0).length,
        fxItems: g.fx.items.length,
        wakes: g.wakeParticles.length,
        orbs: g.xpOrbs.length,
        floaters: g.hud ? g.hud.floaters.length : 0,
        impacts: g.hud ? g.hud.impacts.length : 0,
        burning: p.cannon.burning.length,
        evFrame: evFrame,
      };
      for (const k of Object.keys(objPeak)) objPeak[k] = Math.max(objPeak[k], counts[k] || 0);
      Object.assign(objLast, counts);
      const mem = performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null;
      if (mem != null) {
        heapSamples.push(+mem.toFixed(1));
        if (mem < clientHeapMin) clientHeapMin = mem;
        if (mem > clientHeapMax) clientHeapMax = mem;
        if (lastHeap && lastHeap - mem > 2.5) heapDrops++;
        lastHeap = mem;
      }
    }
  }
  if (freezeRun > 0) freezeRuns++;
  const wallMs = performance.now() - tWall0;
  const gameTime = g.director.time;
  const fsorted = updateMs.slice().sort((a, b) => a - b);
  const q = (a, k) => a[Math.min(a.length - 1, Math.floor(a.length * k))] || 0;
  const iv = [];
  for (let i = 1; i < fires.length; i++) {
    const d = +(fires[i] - fires[i - 1]).toFixed(3);
    if (d > 1e-3) iv.push(d);
  }
  const ivS = iv.slice().sort((a, b) => a - b);
  const qv = (a, k) => a[Math.min(a.length - 1, Math.floor(a.length * k))] || 0;
  const topTimers = Object.keys(timers).sort((a, b) => timers[b] - timers[a])
    .map((k) => [k, +(timers[k] / Math.max(1, frames)).toFixed(4), tcounts[k] || 0]);
  return {
    seed: g.seed, biome: g.mapGen.map.biome, styleId: g.mapGen.map.styleId,
    frames, gameTime: +gameTime.toFixed(1), wallMs: +wallMs.toFixed(0),
    effectiveGameSpeed: +(gameTime / (frames / 60)).toFixed(3),
    frameMs: {
      avg: +(updateMs.reduce((a, b) => a + b, 0) / Math.max(1, frames)).toFixed(3),
      p50: +q(fsorted, 0.5).toFixed(3), p95: +q(fsorted, 0.95).toFixed(3),
      p99: +q(fsorted, 0.99).toFixed(3), max: +q(fsorted, 1).toFixed(2),
      over16: longTasks16, over33: longTasks33, over50: longTasks50,
    },
    spikes, buckets: bucket.rows,
    hitstop: {
      frames: hsFrames, ratio: +(hsFrames / Math.max(1, frames)).toFixed(3),
      runs: freezeRuns, avgRunFrames: +(hsFrames / Math.max(1, freezeRuns)).toFixed(1),
      maxRunFrames: maxFreezeRun, triggers: hsCalls,
      frozenGameSeconds: +(hsFrames / 60).toFixed(1),
    },
    slowmoFrames, lvFrames,
    boss: { spawnCount: bossSpawnCount, activeFrames: bossActiveFrames, enraged: bossEnraged, moves: bossMoves },
    evolve: evolveLog,
    events: evCounts, evFrameMax,
    inputLatency: { normal: latencyNormal, hitstop: latencyHitstop },
    fire: {
      count: fireCount,
      intervalExpected: +p.cannon.interval.toFixed(3),
      ivP50: +qv(ivS, 0.5).toFixed(3), ivP95: +qv(ivS, 0.95).toFixed(3),
      ivMax: +qv(ivS, 1).toFixed(3), ivMin: +qv(ivS, 0).toFixed(3),
    },
    skills: {
      dashCount: p.actions ? p.actions.stats.dash - dashStart : 0,
      chargeShots: p.actions ? p.actions.stats.chargeShots - skillStart : 0,
      castOk: spans.skillCastOk,
    },
    objectsPeak: objPeak,
    objectsLast: objLast,
    heap: {
      samples: heapSamples,
      minMB: heapSamples.length ? +clientHeapMin.toFixed(1) : null,
      maxMB: heapSamples.length ? +clientHeapMax.toFixed(1) : null,
      lastMB: heapSamples.length ? heapSamples[heapSamples.length - 1] : null,
      dropsGte2_5MB: heapDrops,
    },
    timers: topTimers,
    finished: g.finished,
  };
}
"""

REAL_JS = r"""
async (opts) => {
  const seconds = opts.seconds || 30;
  const g = window.__game;
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  g.running = false;
  g.menu.showCodex = false;
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false;
    g._startRunNow();
  }
  const p = g.players[0];
  p.ship.invincible = 1e9;
  if (g.levelup && g.levelup.active) g.levelup._hardClose();
  p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
  if (g._cine) g._cine = null;
  // 同机降级：low 画质档 + 2D 海面兜底（避开无 GPU 环境的 SwiftShader 着色器瓶颈）
  g.settings.set('quality', 'low');
  g._applyPresentationSettings();
  g._seaFallback = true;
  g.seaGL = null;
  const W = window.__CONFIG ? window.__CONFIG.weapons : null;
  const lv = { broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, dolphin: 2,
    whirlpool: 2, tide: 1, charge: 2, frost: 2, mine: 2, ballista: 2, keel: 1, trawl: 2,
    depthcharge: 1, whaleoil: 1, net: 1, school: 1, ram: 1 };
  for (const id of Object.keys(lv)) {
    if (p.weapons[id] === undefined) continue;
    const max = W && W[id] && W[id].maxLevel ? W[id].maxLevel : lv[id];
    p.weapons[id] = Math.min(max, lv[id]);
    if (id === 'broadside' && p.cannon) p.cannon.setLevel(p.weapons[id]);
    else if (p[id] && p[id].setLevel) p[id].setLevel(p.weapons[id]);
  }
  if (g._syncWeaponMods) g._syncWeaponMods(p);
  g.director.time = 20;
  p.level = __CONFIG.progression.maxLevel; p.nextXp = 1e12; p.xp = 0;
  p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;

  const M = { u: [], r: [] };
  const origU = g.update.bind(g), origR = g.render.bind(g);
  g.update = function (dt) { const t0 = performance.now(); origU(dt); M.u.push(performance.now() - t0); };
  g.render = function () { const t0 = performance.now(); origR(); M.r.push(performance.now() - t0); };

  const longtasks = [];
  let po = null;
  try {
    po = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) longtasks.push(+e.duration.toFixed(1));
    });
    po.observe({ entryTypes: ['longtask'] });
  } catch (e) { /* ignore */ }

  const c = g.mapGen.map.center;
  let bossSpawned = false, evoDone = false;
  const startInput = () => {
    const a = performance.now() * 0 + (g.director.time * 1.3) + Math.sin(g.director.time * 2.1) * 0.8;
    g.input.channels[0] = { active: true, dx: Math.cos(a), dy: Math.sin(a), mag: 1, id: 0, touchId: null };
  };
  startInput();
  // 由 rAF 逐帧驱动场景（游戏自身主循环负责 update/render）
  g.lastTs = 0;
  g.running = true;
  g.start();

  const iv = [], heap = [], hsFrames = [];
  let lastTs = 0, frames = 0, hsCount = 0;
  const t0 = performance.now();
  let timer = null;
  timer = setInterval(() => {
    const t = g.director.time;
    startInput();
    p.ship.invincible = 1e9; p.ship.hp = p.ship.maxHp;
    let aliveN = 0;
    for (const f of g.fishSchool.fishes) if (!f.dead) aliveN++;
    for (let j = aliveN; j < 30; j++) {
      const a = j * 2.399 + t;
      const d = 70 + ((j * 37) % 170);
      g.fishSchool.fishes.push(g.fishSchool._makeKind(p.ship.x + Math.cos(a) * d, p.ship.y + Math.sin(a) * d, j % 9 === 0 ? 'elite' : 'herring', 3));
    }
    if (!bossSpawned && t > 24 && g.boss && g.boss.spawn) {
      g.boss.spawn({ x: c.x, y: c.y });
      g.boss.maxHp *= 6; g.boss.hp = g.boss.maxHp;
      try { g.boss.cyclesLeft = 20; } catch (e) {}
      bossSpawned = true;
    }
    if (bossSpawned && g.boss && g.boss.active) {
      g.boss.hp = Math.max(g.boss.hp, g.boss.maxHp * 0.55);
      if (!g.boss.tide && t > 34 && g.boss._enrage) { try { g.boss._enrage(g.events, [p.ship]); } catch (e) {} }
    }
    if (!evoDone && t > 26 && g._evolve) { g._evolve(p, 'lightning'); evoDone = true; }
    if (Math.floor(t * 2) % 2 === 0 && g._tryDash) g._tryDash(p);
    if (Math.floor(t) % 3 === 0 && g._castSkill) g._castSkill(p);
    if (g.levelup && g.levelup.active) {
      for (let ci = 0; ci < g.levelup.choices.length; ci++) {
        if (!g.levelup.isPicked(ci) && g.levelup.canSelect(ci)) { g._pickChoice(ci); break; }
      }
    }
    if (performance.memory) heap.push(+(performance.memory.usedJSHeapSize / 1048576).toFixed(1));
  }, 100);

  await new Promise((resolve) => {
    function tick(ts) {
      if (lastTs) iv.push(+(ts - lastTs).toFixed(1));
      lastTs = ts;
      if (g.hitstop > 0) hsCount++;
      frames++;
      if (performance.now() - t0 < seconds * 1000) requestAnimationFrame(tick);
      else resolve();
    }
    requestAnimationFrame(tick);
  });
  clearInterval(timer);
  g.running = false;
  if (po) try { po.disconnect(); } catch (e) {}
  g.update = origU; g.render = origR;
  g.input.channels[0] = { active: false, dx: 0, dy: 0, mag: 0, id: 0, touchId: null };
  const q = (a, k) => { const s = a.slice().sort((x, y) => x - y); return +(s[Math.min(s.length - 1, Math.floor(s.length * k))] || 0).toFixed(1); };
  const q2 = (a, k) => { const s = a.slice().sort((x, y) => x - y); return +(s[Math.min(s.length - 1, Math.floor(s.length * k))] || 0).toFixed(2); };
  const wall = (performance.now() - t0) / 1000;
  const heapDrops = [];
  for (let i = 1; i < heap.length; i++) if (heap[i - 1] - heap[i] > 2.5) heapDrops.push(i);
  return {
    mode: 'low-tier + 2D sea fallback (headless SwiftShader)',
    timeline: { intervals: iv, update: M.u.map((v) => +v.toFixed(2)), render: M.r.map((v) => +v.toFixed(2)) },
    viewport: [g.viewW, g.viewH], renderScale: g.renderScale, dpr: g.dpr,
    seconds: +wall.toFixed(1), frames, fps: +(frames / Math.max(0.1, wall)).toFixed(1),
    frameIntervalsMs: { p50: q(iv, 0.5), p95: q(iv, 0.95), p99: q(iv, 0.99), max: q(iv, 1),
      over33: iv.filter((v) => v > 33).length, over50: iv.filter((v) => v > 50).length,
      over100: iv.filter((v) => v > 100).length },
    updateMs: { p50: q2(M.u, 0.5), p95: q2(M.u, 0.95), p99: q2(M.u, 0.99), max: q2(M.u, 1) },
    renderMs: { p50: q2(M.r, 0.5), p95: q2(M.r, 0.95), p99: q2(M.r, 0.99), max: q2(M.r, 1) },
    longtasks: { count: longtasks.length, max: longtasks.length ? Math.max(...longtasks) : 0,
      p95: longtasks.length ? +(longtasks.slice().sort((a, b) => a - b)[Math.floor(longtasks.length * 0.95)]).toFixed(1) : 0 },
    hitstopFrames: hsCount, hitstopRatio: +(hsCount / Math.max(1, frames)).toFixed(3),
    heap: { samples: heap, max: heap.length ? Math.max(...heap) : null, last: heap.length ? heap[heap.length - 1] : null, dropsGte2_5MB: heapDrops.length },
    gameTime: +g.director.time.toFixed(1),
    objectsLast: {
      fish: g.fishSchool.fishes.length, vfxParts: g.vfx.parts.filter((x) => x.t > 0).length,
      vfxRings: g.vfx.rings.filter((x) => x.t > 0).length, fx: g.fx.items.length,
      wakes: g.wakeParticles.length, orbs: g.xpOrbs.length,
      floaters: g.hud ? g.hud.floaters.length : 0,
    },
  };
}
"""

WEBGL_JS = r"""
async () => {
  const g = window.__game;
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  g.running = false;
  g.menu.showCodex = false;
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  const p = g.players[0]; p.ship.invincible = 1e9;
  if (g.levelup && g.levelup.active) g.levelup._hardClose();
  p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
  g.director.time = 30;
  for (const id of Object.keys(p.weapons)) {
    p.weapons[id] = 4;
    if (id === 'broadside' && p.cannon) p.cannon.setLevel(4);
    else if (p[id] && p[id].setLevel) p[id].setLevel(4);
  }
  for (const k of ['lightning', 'lantern', 'dolphin', 'whirlpool', 'charge', 'frost', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong', 'trawl', 'depthcharge', 'whaleoil']) {
    if (p[k]) p[k].evolved = true;
  }
  if (p.cannon && p.cannon.evolve) p.cannon.evolve();
  if (!(g.seaGL && g.seaGL.ok)) g._seaFallback = true;
  for (let i = 0; i < 60; i++) {
    g.input.channels[0] = { active: true, dx: Math.cos(i * 0.05), dy: Math.sin(i * 0.05), mag: 1, id: 0, touchId: null };
    g.update(1 / 60);
  }
  const out = { renderer: null, webgl: !!g.seaGL };
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl');
    if (gl) { const d = gl.getExtension('WEBGL_debug_renderer_info'); out.renderer = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); }
  } catch (e) {}
  const measure = (tier) => {
    g._forcedTier = tier;
    try { globalThis.__RENDER_TIER = tier; } catch (e) { /* ignore */ }
    g.settings.set('quality', tier); g._applyPresentationSettings();
    if (g.seaGL) { g.seaGL.setTier(tier); g.seaGL.setLowQuality(tier === 'low'); }
    const ts = [];
    for (let i = 0; i < 3; i++) {
      g.input.channels[0] = { active: true, dx: Math.cos(i), dy: Math.sin(i), mag: 1, id: 0, touchId: null };
      g.update(1 / 60);
      const t0 = performance.now(); g.render(); ts.push(+(performance.now() - t0).toFixed(1));
    }
    ts.sort((a, b) => a - b);
    return { tier, renderScale: g.renderScale, framesMs: ts, medianMs: ts[1] };
  };
  out.high = measure('high');
  out.low = measure('low');
  return out;
}
"""


def start_server(root: pathlib.Path):
    last = None
    for _ in range(30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        proc = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
            cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        base = f"http://127.0.0.1:{port}"
        for _ in range(120):
            if proc.poll() is not None:
                last = f"server exit {proc.returncode}"
                break
            try:
                with urllib.request.urlopen(f"{base}/preview.html", timeout=0.5) as r:
                    if r.status == 200:
                        return proc, base
            except Exception as e:
                last = e
            time.sleep(0.05)
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except Exception:
            proc.kill()
    raise RuntimeError(f"无法启动静态服务: {last}")


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader",
            "--js-flags=--expose-gc", "--enable-precise-memory-info"]
    for kw in ({"channel": "chrome"}, {"executable_path": "/opt/google/chrome/chrome"}, {}):
        try:
            return pw.chromium.launch(headless=True, args=args, **kw)
        except Exception:
            continue
    raise RuntimeError("无法启动 Chromium")


def open_preview(browser, base, seed="scan1", tier="high"):
    ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1, has_touch=True)
    page = ctx.new_page()
    page.set_default_timeout(240000)
    errs = []
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
    page.goto(f"{base}/preview.html?seed={seed}&tlm=off&tier={tier}", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.evaluate("async () => { const m = await import('./js/config.js'); window.__CONFIG = m.CONFIG; }")
    return ctx, page, errs


def run_logic(browser, base, seed="scan1"):
    ctx, page, errs = open_preview(browser, base, seed=seed)
    res = page.evaluate(LOGIC_JS)
    res["pageErrors"] = errs[:5]
    ctx.close()
    return res


def run_real(browser, base, seed="scan1", seconds=30):
    ctx, page, errs = open_preview(browser, base, seed=seed, tier="low")
    res = page.evaluate(REAL_JS, {"seconds": seconds})
    res["pageErrors"] = errs[:5]
    ctx.close()
    return res


def run_webgl(browser, base, seed="scan1"):
    ctx, page, errs = open_preview(browser, base, seed=seed, tier="high")
    res = page.evaluate(WEBGL_JS)
    res["pageErrors"] = errs[:5]
    ctx.close()
    return res


def collect_profile(browser, base, outdir: pathlib.Path, seed="scan1", seconds=6):
    """降级实时跑 + Chrome CPU Profile，输出 cpuprofile / flamegraph.svg / summary.txt。"""
    outdir.mkdir(parents=True, exist_ok=True)
    ctx, page, errs = open_preview(browser, base, seed=seed, tier="low")
    cdp = ctx.new_cdp_session(page)
    cdp.send("Profiler.enable")
    cdp.send("Profiler.setSamplingInterval", {"interval": 1000})
    # 启动降级实时场景（不等待完整结束，只跑 seconds 秒）
    page.evaluate("""(seconds) => {
      const g = window.__game;
      if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
      g.running = false; g.menu.showCodex = false;
      const mi = g.menu.modes.findIndex((m) => m.id === 'solo'); g.menu.selectedMode = mi >= 0 ? mi : 0;
      g.startRun();
      if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
      const p = g.players[0]; p.ship.invincible = 1e9;
      if (g.levelup && g.levelup.active) g.levelup._hardClose();
      p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true; g._cine = null;
      g.settings.set('quality', 'low'); g._applyPresentationSettings();
      g._seaFallback = true; g.seaGL = null;
      for (const id of Object.keys(p.weapons)) {
        p.weapons[id] = 4;
        if (id === 'broadside' && p.cannon) p.cannon.setLevel(4);
        else if (p[id] && p[id].setLevel) p[id].setLevel(4);
      }
      for (const k of ['lightning','lantern','dolphin','whirlpool','charge','frost','tentacle','mine','beacon','ballista','whalesong','trawl','depthcharge','whaleoil']) if (p[k]) p[k].evolved = true;
      if (p.cannon && p.cannon.evolve) p.cannon.evolve();
      g.director.time = 20; p.level = __CONFIG.progression.maxLevel; p.nextXp = 1e12; p.xp = 0;
      p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
      const c = g.mapGen.map.center;
      let bossSpawned = false;
      const t0 = performance.now();
      const timer = setInterval(() => {
        const t = g.director.time;
        const a = t * 1.3 + Math.sin(t * 2.1) * 0.8;
        g.input.channels[0] = { active: true, dx: Math.cos(a), dy: Math.sin(a), mag: 1, id: 0, touchId: null };
        p.ship.invincible = 1e9; p.ship.hp = p.ship.maxHp;
        let aliveN = 0; for (const f of g.fishSchool.fishes) if (!f.dead) aliveN++;
        for (let j = aliveN; j < 30; j++) {
          const aa = j * 2.399 + t, d = 70 + ((j * 37) % 170);
          g.fishSchool.fishes.push(g.fishSchool._makeKind(p.ship.x + Math.cos(aa) * d, p.ship.y + Math.sin(aa) * d, j % 9 === 0 ? 'elite' : 'herring', 3));
        }
        if (!bossSpawned && t > 22 && g.boss && g.boss.spawn) { g.boss.spawn({ x: c.x, y: c.y }); g.boss.maxHp *= 6; g.boss.hp = g.boss.maxHp; try { g.boss.cyclesLeft = 20; } catch (e) {} bossSpawned = true; }
        if (bossSpawned && g.boss && g.boss.active) { g.boss.hp = Math.max(g.boss.hp, g.boss.maxHp * 0.55); if (!g.boss.tide && t > 30 && g.boss._enrage) { try { g.boss._enrage(g.events, [p.ship]); } catch (e) {} } }
        if (Math.floor(t * 2) % 2 === 0 && g._tryDash) g._tryDash(p);
        if (Math.floor(t) % 3 === 0 && g._castSkill) g._castSkill(p);
        if (g.levelup && g.levelup.active) { for (let ci = 0; ci < g.levelup.choices.length; ci++) if (!g.levelup.isPicked(ci) && g.levelup.canSelect(ci)) { g._pickChoice(ci); break; } }
      }, 100);
      g.lastTs = 0; g.running = true; g.start();
      setTimeout(() => { clearInterval(timer); g.running = false; }, seconds * 1000);
    }""", seconds)
    page.wait_for_timeout(600)
    cdp.send("Profiler.start")
    page.wait_for_timeout(int(seconds * 1000))
    prof = cdp.send("Profiler.stop")
    prof = prof.get("profile", prof)
    (outdir / "cpuprofile.json").write_text(json.dumps(prof), encoding="utf-8")
    html = render_flamegraph(prof, outdir / "flamegraph.svg")
    summary = profile_summary(prof)
    (outdir / "summary.txt").write_text(summary + "\n", encoding="utf-8")
    (outdir / "flamegraph.html").write_text(html, encoding="utf-8")
    ctx.close()
    return {"cpuprofile": str(outdir / "cpuprofile.json"), "flamegraph": str(outdir / "flamegraph.svg"),
            "summary": summary.splitlines()[:12]}


def profile_summary(prof):
    nodes = {n["id"]: n for n in prof.get("nodes", [])}
    self_us = {}
    samples = prof.get("samples", [])
    deltas = prof.get("timeDeltas", [])
    for i, sid in enumerate(samples):
        dt = deltas[i] if i < len(deltas) else 0
        self_us[sid] = self_us.get(sid, 0) + max(0, dt)
    rows = []
    for sid, us in self_us.items():
        n = nodes.get(sid) or {}
        cf = n.get("callFrame") or {}
        rows.append((us, cf.get("functionName") or "(anonymous)", cf.get("url") or "", cf.get("lineNumber", 0) + 1))
    rows.sort(reverse=True)
    total = sum(r[0] for r in rows) or 1
    lines = [f"CPU profile: {len(samples)} samples, {total/1000:.0f} ms total", "Top self time:"]
    for us, fn, url, line in rows[:25]:
        lines.append(f"  {us/1000:8.1f} ms  {us/total*100:5.1f}%  {fn}  {url.split('/')[-1]}:{line}")
    return "\n".join(lines)


def render_flamegraph(prof, out_svg: pathlib.Path):
    """由 cpuprofile 生成按总耗时排序的冰柱火焰图 SVG + 可交互 HTML。"""
    nodes = {n["id"]: n for n in prof.get("nodes", [])}
    parent = {}
    for n in prof.get("nodes", []):
        for ch in n.get("children", []) or []:
            parent[ch] = n["id"]
    self_us = {}
    samples = prof.get("samples", [])
    deltas = prof.get("timeDeltas", [])
    for i, sid in enumerate(samples):
        dt = deltas[i] if i < len(deltas) else 0
        self_us[sid] = self_us.get(sid, 0) + max(0, dt)
    total_us = sum(self_us.values()) or 1

    # 自底向上栈汇总
    stacks = {}
    for sid, us in self_us.items():
        names = []
        cur = sid
        guard = 0
        while cur in nodes and guard < 200:
            cf = nodes[cur].get("callFrame") or {}
            nm = cf.get("functionName") or "(anon)"
            names.append(nm)
            cur = parent.get(cur)
            guard += 1
        if names:
            stacks[tuple(reversed(names))] = stacks.get(tuple(reversed(names)), 0) + us
    # 构建前缀树
    root = {"name": "root", "self": 0, "children": {}}
    for stack, us in stacks.items():
        cur = root
        for nm in stack:
            ch = cur["children"].get(nm)
            if not ch:
                ch = {"name": nm, "self": 0, "children": {}}
                cur["children"][nm] = ch
            cur = ch
        cur["self"] += us

    def agg(node):
        tot = node["self"] + sum(agg(c) for c in node["children"].values())
        node["total"] = tot
        return tot
    agg(root)

    W, rowH = 1600, 18
    rects = []
    maxd = [0]

    def layout(node, x, depth):
        maxd[0] = max(maxd[0], depth)
        chs = sorted(node["children"].values(), key=lambda c: -c["total"])
        cx = x
        for c in chs:
            w = c["total"] / total_us * W
            if w >= 1.0 and depth < 64:
                col = color_for(c["name"])
                label = c["name"] if w > 42 else ""
                rects.append((cx, depth * rowH, max(w, 0.6), rowH - 1, col, c["name"],
                              f"{c['total']/1000:.1f}ms ({c['total']/total_us*100:.1f}%)"))
                layout(c, cx, depth + 1)
            cx += w
    layout(root, 0, 0)
    H = min(1200, (maxd[0] + 2) * rowH)
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
           f'<rect width="{W}" height="{H}" fill="#0b1418"/>']
    for x, y, w, h, col, name, tip in rects:
        if y > H:
            break
        svg.append(f'<g><title>{escape_xml(name)} — {escape_xml(tip)}</title>'
                   f'<rect x="{x:.2f}" y="{y}" width="{w:.2f}" height="{h}" fill="{col}" stroke="#0b1418" stroke-width="0.4"/>')
        if w > 42:
            svg.append(f'<text x="{x+3:.1f}" y="{y+13}" font-family="monospace" font-size="11" fill="#0b1418">{escape_xml(name[:26])}</text>')
        svg.append('</g>')
    svg.append('</svg>')
    out_svg.write_text("\n".join(svg), encoding="utf-8")
    html = ["<!doctype html><meta charset='utf-8'><title>P21-17 CPU Flamegraph</title>",
            "<body style='margin:0;background:#0b1418;color:#cfe'>", svg[-1] and "\n".join(svg[:-1]),
            "</svg><p style='font-family:monospace;padding:8px'>P21-17 CPU profile (headless SwiftShader, low-tier + 2D fallback; hover blocks for name/ms)</p></body>"]
    # 简单嵌入 SVG 原文
    html = ["<!doctype html><meta charset='utf-8'><title>P21-17 CPU Flamegraph</title>",
            "<body style='margin:0;background:#0b1418;color:#cfe'>", "\n".join(svg),
            "<p style='font-family:monospace;padding:8px'>P21-17 CPU profile (headless SwiftShader, low-tier + 2D fallback; hover blocks for name/ms)</p></body>"]
    return "\n".join(html)


def escape_xml(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;"))


def color_for(name):
    h = 0
    for ch in name:
        h = (h * 131 + ord(ch)) & 0xffff
    # 暖色到冷色的可读调色
    palette = ["#e8b04a", "#7bc4a4", "#6aa8d8", "#c88ad8", "#e07b6c", "#9ac47a", "#d8c26a"]
    return palette[h % len(palette)]


def record_video(pw, base, outpath: pathlib.Path, seed="scan1", seconds=12):
    """降级实时画面录屏（1280×720，low 档 + 2D 海面兜底；headless Chrome 录 webm）。"""
    outpath = pathlib.Path(outpath)
    outpath.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="p21-17-rec-") as td:
        vr_args = ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader"]
        vbr = None
        for kw in ({"channel": "chrome"}, {"executable_path": "/opt/google/chrome/chrome"}, {}):
            try:
                vbr = pw.chromium.launch(headless=True, args=vr_args, **kw)
                break
            except Exception:
                continue
        if vbr is None:
            raise RuntimeError("无法启动录屏浏览器")
        ctx = vbr.new_context(
            viewport={"width": 1280, "height": 720}, device_scale_factor=1,
            has_touch=True, record_video_dir=td,
            record_video_size={"width": 1280, "height": 720},
        )
        page = ctx.new_page()
        page.set_default_timeout(180000)
        page.goto(f"{base}/preview.html?seed={seed}&tlm=off&tier=low", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        page.evaluate("""(seconds) => {
          const g = window.__game;
          if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
          g.running = false; g.menu.showCodex = false;
          const mi = g.menu.modes.findIndex((m) => m.id === 'solo'); g.menu.selectedMode = mi >= 0 ? mi : 0;
          g.startRun();
          if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
          const p = g.players[0]; p.ship.invincible = 1e9;
          if (g.levelup && g.levelup.active) g.levelup._hardClose();
          p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true; g._cine = null;
          g.settings.set('quality', 'low'); g._applyPresentationSettings();
          g._seaFallback = true; g.seaGL = null;
          const W = window.__CONFIG ? window.__CONFIG.weapons : null;
          for (const id of Object.keys(p.weapons)) {
            const lvl = id === 'broadside' ? 4 : 2;
            const max = W && W[id] && W[id].maxLevel ? W[id].maxLevel : lvl;
            p.weapons[id] = Math.min(max, lvl);
            if (id === 'broadside' && p.cannon) p.cannon.setLevel(p.weapons[id]);
            else if (p[id] && p[id].setLevel) p[id].setLevel(p.weapons[id]);
          }
          for (const k of ['lightning', 'frost', 'whirlpool', 'dolphin', 'ballista']) if (p[k]) p[k].evolved = true;
          if (p.cannon && p.cannon.evolve) p.cannon.evolve();
          if (g._syncWeaponMods) g._syncWeaponMods(p);
          g.director.time = 20; p.level = (window.__CONFIG && window.__CONFIG.progression) ? window.__CONFIG.progression.maxLevel : 99; p.nextXp = 1e12; p.xp = 0;
          const c = g.mapGen.map.center;
          let bossSpawned = false;
          const timer = setInterval(() => {
            const t = g.director.time;
            const a = t * 1.4 + Math.sin(t * 2.1) * 0.9;
            g.input.channels[0] = { active: true, dx: Math.cos(a), dy: Math.sin(a), mag: 1, id: 0, touchId: null };
            p.ship.invincible = 1e9; p.ship.hp = p.ship.maxHp;
            let aliveN = 0; for (const f of g.fishSchool.fishes) if (!f.dead) aliveN++;
            for (let j = aliveN; j < 28; j++) {
              const aa = j * 2.399 + t, d = 70 + ((j * 37) % 170);
              g.fishSchool.fishes.push(g.fishSchool._makeKind(p.ship.x + Math.cos(aa) * d, p.ship.y + Math.sin(aa) * d, j % 9 === 0 ? 'elite' : 'herring', 3));
            }
            if (!bossSpawned && t > 24 && g.boss && g.boss.spawn) {
              g.boss.spawn({ x: c.x, y: c.y }); g.boss.maxHp *= 6; g.boss.hp = g.boss.maxHp;
              try { g.boss.cyclesLeft = 20; } catch (e) {}
              bossSpawned = true;
            }
            if (bossSpawned && g.boss && g.boss.active) {
              g.boss.hp = Math.max(g.boss.hp, g.boss.maxHp * 0.55);
              if (!g.boss.tide && t > 34 && g.boss._enrage) { try { g.boss._enrage(g.events, [p.ship]); } catch (e) {} }
            }
            if (Math.floor(t) % 2 === 0 && g._tryDash) g._tryDash(p);
            if (Math.floor(t) % 3 === 0 && g._castSkill) g._castSkill(p);
            if (g.levelup && g.levelup.active) {
              for (let ci = 0; ci < g.levelup.choices.length; ci++) {
                if (!g.levelup.isPicked(ci) && g.levelup.canSelect(ci)) { g._pickChoice(ci); break; }
              }
            }
          }, 80);
          g.lastTs = 0; g.running = true; g.start();
          window.__recStop = () => { clearInterval(timer); g.running = false; };
        }""", seconds)
        page.wait_for_timeout(int(seconds * 1000))
        page.evaluate("() => window.__recStop && window.__recStop()")
        page.wait_for_timeout(300)
        vid = None
        try:
            vid = page.video
        except Exception:
            vid = None
        ctx.close()
        try:
            vbr.close()
        except Exception:
            pass
        src = pathlib.Path(vid.path()) if vid else None
        if src and src.exists():
            outpath.write_bytes(src.read_bytes())
            return str(outpath)
        # 回退：找临时目录中的 webm
        for f in pathlib.Path(td).glob("*.webm"):
            outpath.write_bytes(f.read_bytes())
            return str(outpath)
    raise RuntimeError("录屏失败：未生成视频文件")


def _has_chrome(pw):
    return True  # 本环境 /opt/google/chrome；其他环境若 channel=chrome 不可用由 launch() 兜底



def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--label", default="after")
    ap.add_argument("--out", required=True)
    ap.add_argument("--seed", default="scan1")
    ap.add_argument("--real-seconds", type=float, default=30.0)
    ap.add_argument("--skip-real", action="store_true")
    ap.add_argument("--profile-out", default="")
    ap.add_argument("--profile-seconds", type=float, default=6.0)
    ap.add_argument("--video-out", default="")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    proc, base = start_server(root)
    result = {
        "schema": "p21-17-perf-v1", "label": args.label, "root": str(root),
        "viewport": [1280, 720], "seed": args.seed, "browser": "chrome-headless",
        "notes": "逻辑 3 分钟为固定 1/60 步长（同内容量、同种子）；实时跑为同机降级（low 档 + 2D 海面兜底，"
                 "无 GPU 的 SwiftShader 环境无法代表真机 60Hz，真实门槛需真机/AppID 验证）。",
    }
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            print(f"[{args.label}] logic 3min ...", flush=True)
            result["logic_3min"] = run_logic(browser, base, seed=args.seed)
            print(f"[{args.label}] webgl probe ...", flush=True)
            result["webgl_probe"] = run_webgl(browser, base, seed=args.seed)
            if not args.skip_real:
                print(f"[{args.label}] downgraded real {args.real_seconds}s ...", flush=True)
                result["real_downgraded"] = run_real(browser, base, seed=args.seed, seconds=args.real_seconds)
            if args.profile_out:
                print(f"[{args.label}] cpu profile ...", flush=True)
                result["profile"] = collect_profile(browser, base, pathlib.Path(args.profile_out),
                                                    seed=args.seed, seconds=args.profile_seconds)
            browser.close()
            if args.video_out:
                print(f"[{args.label}] recording video ...", flush=True)
                result["video"] = record_video(pw, base, args.video_out, seed=args.seed, seconds=10)
    finally:
        try:
            proc.terminate(); proc.wait(timeout=3)
        except Exception:
            proc.kill()
    out = pathlib.Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    logic = result["logic_3min"]
    print(f"[{args.label}] logic: frames={logic['frames']} game={logic['gameTime']}s "
          f"update p50={logic['frameMs']['p50']} p95={logic['frameMs']['p95']} p99={logic['frameMs']['p99']} "
          f"hitstop={logic['hitstop']['ratio']} ({logic['hitstop']['avgRunFrames']}f avg, {logic['hitstop']['maxRunFrames']}f max) "
          f"bossMoves={logic['boss']['moves']} latency(hs)={logic['inputLatency']['hitstop']}")
    rp = result["webgl_probe"]
    print(f"[{args.label}] webgl({rp.get('renderer')}): high={rp['high']['medianMs']}ms low={rp['low']['medianMs']}ms")
    if "real_downgraded" in result:
        rd = result["real_downgraded"]
        print(f"[{args.label}] real downgraded: {rd['fps']}fps ivP50={rd['frameIntervalsMs']['p50']} "
              f"p95={rd['frameIntervalsMs']['p95']} renderP50={rd['renderMs']['p50']} renderP95={rd['renderMs']['p95']}")
    print("wrote", out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
