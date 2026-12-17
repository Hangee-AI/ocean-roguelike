#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-07 五 Boss 三段演出验收探针（浏览器实跑，不改玩法逻辑）。

覆盖：
  · 5 海域 BOSS × 3 段（入场 / 二阶段转场 / 击杀高潮）
  · 1440×900 与 390×844 各 3 张截图（共 5×3×3×2 = 90 张）
  · 每段真实指针触摸测得遮输入时长（ms）
  · 镜头峰值（shake/punch/kick）、专属音效名、舞台叠层数量 / 地形变化
  · 二阶段规则层信号（招式池切换 + 解锁新招 + 下一招实为 tideMove）
  · 高危招前摇可读性：进入 telegraph 时 HUD 演出已让位 / 不覆盖
  · 击杀高潮撤离倒计时：evacuating 时无 hitstop/slowmo，倒计时继续走
  · 低特效（reduceFx）与减少动效（reduceShake）各 15 段降级验证 + 截图
用法：
  python3 docs/handoff/P19-07/artifacts/probe_p19_07.py --out docs/handoff/P19-07/evidence
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import os
import pathlib
import shutil
import socket
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
MAP_SEEDS = {
    "reef": "scan0",
    "ice": "scan29",
    "village": "scan2",
    "graveyard": "scan1",
    "trench": "scan11",
}
SEGMENTS = ["entrance", "phase", "kill"]
VIEWPORTS = {"1440": {"width": 1440, "height": 900}, "390": {"width": 390, "height": 844}}

JS_HELP = r"""
(() => {
  if (window.__P19) return;
  const DT = 1 / 30;
  const g = () => window.__game;
  const P = {
    st: { events: [], sounds: [], cfg: {} },
    _hooked: false,
  };
  function logEvents(gm) {
    const orig = gm.hud.onEvent.bind(gm.hud);
    gm.hud.onEvent = (e) => {
      if (e && (String(e.type).startsWith('boss') || e.type === 'banner')) {
        P.st.events.push({
          type: e.type,
          t: +(gm.director ? gm.director.time : 0).toFixed(3),
          bossType: e.bossType || null,
          segment: e.segment || null,
          phase: e.phase || null,
          move: e.move || null,
          moveName: e.moveName || null,
          telegraph: e.telegraph || null,
          blocking: e.blocking === false ? false : true,
          ruleSignal: e.ruleSignal ? JSON.parse(JSON.stringify(e.ruleSignal)) : null,
          stageText: e.stageText || null,
          killLine: e.killLine || null,
          killName: e.killName || null,
          cue: e.cue || null,
        });
      }
      orig(e);
    };
  }
  function pump(gm) {
    for (let i = 0; i < 900 && !gm._worldReady; i++) gm._pumpBake(50);
  }
  function stageInfo(gm) {
    const b = gm.boss || {};
    const map = gm.mapGen && gm.mapGen.map;
    const fx = (map && map.fx) || {};
    const added = b.rocksAdded || [];
    return {
      coralPillars: added.filter((r) => r && r.coral).length,
      floes: added.filter((r) => r && r.floe).length,
      rocksAdded: added.length,
      burningHuts: (fx.huts || []).filter((L) => L && L.burning > 0).length,
      wreckMoves: (b.wreckMoves || []).length,
      fires: (b.fires || []).length,
      falls: (b.falls || []).length,
      walls: (b.walls || []).length,
      cinePull: gm._cine ? +(gm._cine.pull || 0) : 0,
      stageFx: (gm._bossStageFx || []).length,
      tentacles: (b.tentacles || []).length,
    };
  }
  P.prep = function (cfg) {
    const gm = g();
    if (!gm) return { error: 'no game' };
    if (!gm.sound.__p19stub) {
      gm.__p19sounds = [];
      gm.sound.update = () => {};
      gm.sound.play = (name) => { (gm.__p19sounds || (gm.__p19sounds = [])).push(name); };
      gm.sound.__p19stub = true;
    }
    gm.__p19sounds.length = 0;
    P.st.sounds = gm.__p19sounds;
    P.st.events = [];
    P.st.cfg = { ...cfg };
    pump(gm);
    if (gm.scene !== 'menu') { try { gm._toMenu(); } catch (e) {} }
    if (gm.result && gm.result.active) gm.result.close();
    const mi = gm.menu.modes.findIndex((m) => m.id === (cfg.mode || 'solo'));
    gm.menu.selectedMode = mi >= 0 ? mi : 0;
    gm.menu.selectedShip = 0;
    gm.settings.data.reduceShake = !!cfg.reduceShake;
    gm.settings.data.reduceFx = !!cfg.reduceFx;
    gm.settings.data.vibrate = false;
    gm.settings.data.colorblind = false;
    gm.settings.data.quality = (cfg.viewport === '390' ? 'high' : 'high');
    if (!gm._worldReady) pump(gm);
    gm.startRun();
    if (gm._pendingStart) {
      pump(gm);
      gm._pendingStart = false;
      gm._startRunNow();
    }
    gm.running = false;
    gm._lowQuality = false;
    gm._cine = null;
    gm._rumble = null;
    logEvents(gm);
    for (const p of gm.players) {
      p.pendingLevels = 0;
      p.ghost = false;
      p.usedLastStand = true;
      p._noviceSaved = true;
      p.ship.hp = p.ship.maxHp;
      p.ship.invincible = 999;
      p.ship.vx = 0; p.ship.vy = 0;
    }
    gm._pendingLevels = 0;
    gm._openingCard = true;
    gm.director.time = 0;
    gm._levelMarks = [];
    if (gm.levelup) { try { gm.levelup.close(); } catch (e) {} }
    if (gm.hud) {
      gm.hud.intro = null;
      gm.hud.bossIntro = null;
      gm.hud.bossKillCue = null;
      gm.hud.banner = null;
      gm.hud.evo = null;
      gm.hud.executeFx = 0;
      gm.hud.effectsLevel = cfg.reduceFx ? 'low' : 'high';
    }
    gm.storm = null; gm.stormFired = true; gm.stormFrontFired = true;
    gm.tideFired = true; gm.vortexFired = true;
    gm._surgeWarned = true; gm._surgeFired = true;
    gm._attritionWarned = true; gm._hullPatchFired = [1, 1, 1, 1, 1];
    gm._squadPlan = []; gm._squadFired = [];
    for (const p of gm.players) {
      if (p.cannon) p.cannon.update = () => {};
      if (p.lightning) p.lightning.update = () => {};
      if (p.lantern) p.lantern.update = () => {};
      if (p.dolphin) p.dolphin.update = () => {};
    }
    if (gm.runEvents) {
      gm.runEvents.list.length = 0;
      gm.runEvents.update = () => {};
    }
    if (gm.fishSchool) {
      gm.fishSchool.update = () => {};
      gm.fishSchool.fishes.length = 0;
    }
    if (gm.shark) gm.shark.update = () => {};
    for (const it of gm.itemNodes || []) it.taken = true;
    gm._bossStageFx = [];
    gm._bossShowLog = [];
    gm._bossShowState = null;
    gm._bossSeg = null;
    gm._bossWarned = true;
    gm.bossKilled = false;
    gm.slowmo = 0; gm.hitstop = 0; gm._hitstopLock = 0;
    gm.events.length = 0;
    // 重置 BOSS（真实上涌仍由 update 走到 140s 触发）
    const b = gm.boss;
    b.active = false; b.done = false; b.killed = false; b.state = 'idle';
    b.spawnT = 0; b.enraged = false; b.tide = false; b.tideReason = '';
    b.hp = b.maxHp; b.cyclesLeft = b.def.cycles; b.cycleIdx = 0; b.patternIdx = 0;
    b.attack = null; b._tideOpened = false; b._hintedRecover = false;
    b.fires.length = 0; b.falls.length = 0; b.walls.length = 0;
    b.wreckMoves.length = 0; b.rays.length = 0; b.charge = null;
    b.rageFxT = 0; b.timer = 0; b.moveLabelT = 0; b.pendingShake = 0;
    b._clearTerrain();
    if (b.map && b.map.fx) {
      if (b.map.fx.huts) for (const L of b.map.fx.huts) { L.burning = 0; L.burnMax = 0; L.burnt = false; }
      if (b.map.fx.floes) b.map.fx.floes.length = 0;
      if (b.map.fx.wrecks) for (const w of b.map.fx.wrecks) { w.salvaged = false; w.salvageT = 0; }
    }
    gm._applyPresentationSettings();
    gm._applyFeedbackSettings();
    gm.director.time = (cfg.startTime != null ? cfg.startTime : 165.40);
    if (gm.hud) gm.hud.time = gm.director.time;
    const mCenter = gm.mapGen.map.center;
    b.x = mCenter.x; b.y = mCenter.y;
    const s0 = gm.players[0].ship;
    s0.x = b.x + 110; s0.y = b.y + 10; s0.vx = 0; s0.vy = 0;
    gm.camera.x = s0.x - gm.camera.viewW / 2;
    gm.camera.y = s0.y - gm.camera.viewH / 2;
    if (gm.camera._clamp) gm.camera._clamp();
    P.st.baseStage = stageInfo(gm);
    return {
      biome: b.type, bossName: b.name, maxHp: b.maxHp,
      reduceShake: !!gm.settings.reduceShake, reduceFx: !!gm.settings.reduceFx,
      camScale: gm.camera.shakeScale, vfxQ: gm.vfx.quality,
      fxTier: gm._fxTier, renderTier: gm.renderTier,
    };
  };
  P.tick = function (n = 1, dt = DT) {
    const gm = g();
    const peak = { shake: 0, punch: 0, kick: 0 };
    let last = null;
    for (let i = 0; i < n; i++) {
      if (gm.finished) break;
      if (gm.levelup && gm.levelup.active) gm.levelup.close();
      gm._pendingLevels = 0;
      if (gm.fishSchool) gm.fishSchool.fishes.length = 0;
      gm.update(dt);
      const c = gm.camera;
      if (c) {
        peak.shake = Math.max(peak.shake, c.shake || 0);
        peak.punch = Math.max(peak.punch, Math.abs(c.punchK || 0));
        peak.kick = Math.max(peak.kick, Math.hypot(c.kickX || 0, c.kickY || 0));
      }
      last = {
        time: +(gm.director ? gm.director.time : 0).toFixed(3),
        evacuating: !!gm.evacuating,
        slowmo: +(gm.slowmo || 0).toFixed(3),
        hitstop: +(gm.hitstop || 0).toFixed(3),
        boss: {
          active: !!gm.boss.active, state: gm.boss.state, attack: gm.boss.attack,
          tide: !!gm.boss.tide, enraged: !!gm.boss.enraged,
          hp: +(+gm.boss.hp).toFixed(2), maxHp: gm.boss.maxHp,
        },
        hud: {
          bossIntro: gm.hud.bossIntro ? {
            dur: gm.hud.bossIntro.dur, t: +gm.hud.bossIntro.t.toFixed(2),
            segment: gm.hud.bossIntro.segment, blocking: gm.hud.bossIntro.blocking,
            ruleText: gm.hud.bossIntro.ruleText || '',
            newMoveName: gm.hud.bossIntro.newMoveName || '',
            stageText: gm.hud.bossIntro.stageText || '',
            mode: gm.hud.bossIntro.mode,
          } : null,
          killCue: gm.hud.bossKillCue ? {
            dur: gm.hud.bossKillCue.dur, t: +gm.hud.bossKillCue.t.toFixed(2),
            line: gm.hud.bossKillCue.line, name: gm.hud.bossKillCue.name,
            evacuating: gm.hud.bossKillCue.evacuating,
          } : null,
          executeFx: +(gm.hud.executeFx || 0).toFixed(3),
        },
        stageFx: (gm._bossStageFx || []).length,
        stage: stageInfo(gm),
      };
    }
    last.peak = peak;
    last.cam = gm.camera ? {
      shake: +(gm.camera.shake || 0).toFixed(3),
      punchK: +(gm.camera.punchK || 0).toFixed(4),
      kick: +(Math.hypot(gm.camera.kickX || 0, gm.camera.kickY || 0)).toFixed(3),
    } : null;
    return last;
  };
  P.render = function () { const gm = g(); gm.render(); return true; };
  P.beginEntrance = function () {
    const gm = g();
    let r = null;
    for (let i = 0; i < 12; i++) {
      r = P.tick(1);
      if (gm.boss.active) break;
    }
    P.st.t0 = gm.director.time;
    return {
      r,
      t0: +gm.director.time.toFixed(3),
      showLog: gm._bossShowLog.slice(),
      sounds: gm.__p19sounds.slice(),
      events: P.st.events.slice(),
      baseStage: P.st.baseStage,
      stage: stageInfo(gm),
    };
  };
  P.beginPhase = function () {
    const gm = g();
    for (let i = 0; i < 12 && !gm.boss.active; i++) P.tick(1);
    gm.hud.bossIntro = null; gm.hud.banner = null; gm.hud.bossKillCue = null;
    gm._bossShowLog.length = 0; gm.__p19sounds.length = 0; P.st.events.length = 0;
    gm.boss.state = 'recover';
    gm.boss.timer = 1.8;
    gm.boss.spawnT = 1;
    gm.boss._hintedRecover = false;
    gm.boss.enraged = false; gm.boss.tide = false;
    gm.boss.hp = gm.boss.maxHp * gm.boss.def.enrageAt * 0.985;
    gm.slowmo = 0; gm.hitstop = 0; gm._hitstopLock = 0;
    const ps = gm.players[0].ship;
    ps.x = gm.boss.x + 110; ps.y = gm.boss.y + 10; ps.vx = 0; ps.vy = 0; ps.invincible = 999;
    gm.camera.x = ps.x - gm.camera.viewW / 2;
    gm.camera.y = ps.y - gm.camera.viewH / 2;
    P.st.phaseBefore = stageInfo(gm);
    const r = P.tick(1);
    P.st.t0 = gm.director.time;
    return {
      r,
      t0: +gm.director.time.toFixed(3),
      showLog: gm._bossShowLog.slice(),
      sounds: gm.__p19sounds.slice(),
      events: P.st.events.slice(),
      before: P.st.phaseBefore,
      stage: stageInfo(gm),
    };
  };
  P.checkTelegraph = function (maxFrames = 140) {
    const gm = g();
    // 把船挪出力竭伤害圈，避免等待前摇期间把 BOSS 打死，污染预警可读性验证
    if (gm.boss && gm.players && gm.players[0]) {
      const s = gm.players[0].ship;
      s.x = gm.boss.x + 520; s.y = gm.boss.y + 40;
      s.vx = 0; s.vy = 0; s.invincible = 999;
      gm.camera.x = s.x - gm.camera.viewW / 2;
      gm.camera.y = s.y - gm.camera.viewH / 2;
      if (gm.camera._clamp) gm.camera._clamp();
    }
    let r = null;
    let frames = 0;
    for (let i = 0; i < maxFrames; i++) {
      r = P.tick(1);
      frames++;
      if (gm.boss.state === 'telegraph') break;
    }
    const d = gm.boss.def;
    const mv = d.tideMove;
    const meta = (d.moves && d.moves[mv]) || {};
    const tele = P.st.events.filter((e) => e.type === 'bossTelegraph');
    return {
      frames,
      r,
      attack: gm.boss.attack,
      expectedTick: mv,
      expectedName: meta.name || mv,
      telegraphDur: +(gm.boss.telegraphDur || 0).toFixed(3),
      hudIntroActive: !!gm.hud.bossIntro,
      hudKillActive: !!gm.hud.bossKillCue,
      teleEvent: tele.length ? tele[tele.length - 1] : null,
      showState: gm._bossShowState ? gm._bossShowState.segment : null,
    };
  };
  P.beginKill = function () {
    const gm = g();
    for (let i = 0; i < 12 && !gm.boss.active; i++) P.tick(1);
    gm.hud.bossIntro = null; gm.hud.banner = null; gm.hud.bossKillCue = null;
    gm._bossShowLog.length = 0; gm.__p19sounds.length = 0; P.st.events.length = 0;
    const b = gm.boss;
    b.state = 'recover'; b.timer = 1.8; b.spawnT = 1; b.enraged = false; b.tide = false;
    b.hp = 0.5; b._hintedRecover = true;
    gm.slowmo = 0; gm.hitstop = 0; gm._hitstopLock = 0;
    const ship = gm.players[0].ship;
    ship.x = b.x + 40; ship.y = b.y; ship.vx = 0; ship.vy = 0; ship.invincible = 999; ship.hp = ship.maxHp;
    gm.camera.x = ship.x - gm.camera.viewW / 2;
    gm.camera.y = ship.y - gm.camera.viewH / 2;
    P.st.killBefore = stageInfo(gm);
    let r = null;
    for (let i = 0; i < 6; i++) {
      r = P.tick(1);
      if (b.state === 'dead') break;
    }
    P.st.t0 = gm.director.time;
    return {
      r,
      t0: +gm.director.time.toFixed(3),
      showLog: gm._bossShowLog.slice(),
      sounds: gm.__p19sounds.slice(),
      events: P.st.events.slice(),
      before: P.st.killBefore,
      stage: stageInfo(gm),
      slowmo: +(gm.slowmo || 0).toFixed(3),
      hitstop: +(gm.hitstop || 0).toFixed(3),
    };
  };
  P.beginEvacKill = function () {
    const gm = g();
    for (let i = 0; i < 12 && !gm.boss.active; i++) P.tick(1);
    gm.hud.bossIntro = null; gm.hud.banner = null; gm.hud.bossKillCue = null;
    gm._bossShowLog.length = 0; gm.__p19sounds.length = 0; P.st.events.length = 0;
    gm.director.time = 170.05;
    if (gm.hud) gm.hud.time = gm.director.time;
    P.tick(1); // 让 evacuating 状态先点亮
    const b = gm.boss;
    b.state = 'recover'; b.timer = 1.8; b.spawnT = 1; b.enraged = false; b.tide = false;
    b.hp = 0.5; b._hintedRecover = true;
    gm.slowmo = 0; gm.hitstop = 0; gm._hitstopLock = 0;
    const ship = gm.players[0].ship;
    ship.x = b.x + 40; ship.y = b.y; ship.vx = 0; ship.vy = 0; ship.invincible = 999; ship.hp = ship.maxHp;
    gm.camera.x = ship.x - gm.camera.viewW / 2;
    gm.camera.y = ship.y - gm.camera.viewH / 2;
    let r = null;
    for (let i = 0; i < 6; i++) {
      r = P.tick(1);
      if (b.state === 'dead') break;
    }
    const afterKillTime = gm.director.time;
    const afterKill = {
      evacuating: !!gm.evacuating,
      slowmo: +(gm.slowmo || 0).toFixed(3),
      hitstop: +(gm.hitstop || 0).toFixed(3),
      killCue: gm.hud.bossKillCue ? {
        evacuating: gm.hud.bossKillCue.evacuating,
        t: +gm.hud.bossKillCue.t.toFixed(2),
        dur: gm.hud.bossKillCue.dur,
      } : null,
      events: P.st.events.slice(),
      sounds: gm.__p19sounds.slice(),
      showLog: gm._bossShowLog.slice(),
    };
    P.st.evacAfterTime = afterKillTime;
    return { afterKill };
  };
  P.finishEvacKill = function () {
    const gm = g();
    const afterKillTime = P.st.evacAfterTime || gm.director.time;
    P.tick(30); // 1 秒
    return {
      timeDelta: +(gm.director.time - afterKillTime).toFixed(3),
      evacuating: !!gm.evacuating,
      remain: +(Math.max(0, 180 - gm.director.time)).toFixed(2),
      finished: !!gm.finished,
      killCue: gm.hud.bossKillCue ? {
        evacuating: gm.hud.bossKillCue.evacuating,
        t: +gm.hud.bossKillCue.t.toFixed(2),
      } : null,
      executeFx: +(gm.hud.executeFx || 0).toFixed(3),
    };
  };
  // 真实指针触摸：每帧发起一次全新按下，看游戏是否把触点交给摇杆（挡住输入=channel 不 active）
  P.measureInput = function (ms = 650) {
    const gm = g();
    const canvas = window;
    const cx = Math.round((window.innerWidth || 960) * 0.5);
    const cy = Math.round((window.innerHeight || 540) * 0.56);
    const dispatch = (type, x, y, id) => {
      const ev = new PointerEvent(type, {
        bubbles: true, cancelable: true, clientX: x, clientY: y,
        pointerId: id, pointerType: 'touch', isPrimary: true,
      });
      ev.identifier = id;
      canvas.dispatchEvent(ev);
    };
    let firstActiveMs = null;
    let firstMoveMs = null;
    const ship = gm.players && gm.players[0] ? gm.players[0].ship : null;
    const x0 = ship ? ship.x : 0, y0 = ship ? ship.y : 0;
    const frames = Math.max(1, Math.ceil(ms / 1000 * 30));
    for (let i = 0; i < frames; i++) {
      const id = 300 + i;
      dispatch('pointerdown', cx, cy, id);
      dispatch('pointermove', cx + 76, cy + 6, id);
      const ch = gm.input && gm.input.channels && gm.input.channels[0];
      const active = !!(ch && ch.active);
      if (active && firstActiveMs == null) firstActiveMs = Math.round(i * 1000 / 30);
      if (gm.levelup && gm.levelup.active) gm.levelup.close();
      gm._pendingLevels = 0;
      if (gm.fishSchool) gm.fishSchool.fishes.length = 0;
      gm.update(DT);
      if (ship && Math.hypot(ship.x - x0, ship.y - y0) > 2 && firstMoveMs == null) {
        firstMoveMs = Math.round(i * 1000 / 30);
      }
      dispatch('pointerup', cx + 76, cy + 6, id);
      if (gm.input) gm.input.reset();
      if (firstActiveMs != null && firstMoveMs != null) break;
    }
    if (gm.input) gm.input.reset();
    return {
      blockMs: firstActiveMs == null ? Math.round(frames * 1000 / 30) : firstActiveMs,
      firstActiveMs,
      firstMoveMs,
      inputEnabled: !!(gm.input && gm.input.enabled),
      overlayBlocking: gm.hud && gm.hud.bossIntro ? gm.hud.bossIntro.blocking !== false : false,
      frames,
    };
  };
  P.state = function () {
    const gm = g();
    return {
      time: +(gm.director ? gm.director.time : 0).toFixed(3),
      boss: gm.boss ? { state: gm.boss.state, tide: !!gm.boss.tide, attack: gm.boss.attack } : null,
      hud: {
        bossIntro: gm.hud.bossIntro ? { segment: gm.hud.bossIntro.segment, t: +gm.hud.bossIntro.t.toFixed(2), dur: gm.hud.bossIntro.dur } : null,
        killCue: gm.hud.bossKillCue ? { t: +gm.hud.bossKillCue.t.toFixed(2), dur: gm.hud.bossKillCue.dur } : null,
        executeFx: +(gm.hud.executeFx || 0).toFixed(3),
      },
      stageFx: (gm._bossStageFx || []).length,
      sounds: (gm.__p19sounds || []).slice(),
      showLog: (gm._bossShowLog || []).slice(),
      events: P.st.events.slice(),
      cam: gm.camera ? {
        shake: +(gm.camera.shake || 0).toFixed(3),
        punchK: +(gm.camera.punchK || 0).toFixed(4),
        kick: +(Math.hypot(gm.camera.kickX || 0, gm.camera.kickY || 0)).toFixed(3),
      } : null,
    };
  };
  window.__P19 = P;
})();
"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    handler = functools.partial(Quiet, directory=str(ROOT))
    srv = QuietServer(("127.0.0.1", port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def launch_browser(pw):
    paths = [
        os.environ.get("PW_CHROME"), "/opt/google/chrome/chrome",
        shutil.which("google-chrome"), shutil.which("chromium"), shutil.which("chromium-browser"),
    ]
    paths = [p for p in paths if p and os.path.isfile(p)]
    last = None
    for p in paths:
        try:
            return pw.chromium.launch(executable_path=p, headless=True, args=[
                "--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc",
            ])
        except Exception as e:
            last = e
    for ch in ("chrome", None):
        try:
            return pw.chromium.launch(channel=ch, headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        except Exception as e:
            last = e
    raise RuntimeError(f"cannot launch browser: {last}")


def open_page(browser, base, seed, viewport, errors):
    ctx = browser.new_context(viewport=viewport)
    page = ctx.new_page()
    page.set_default_timeout(180_000)
    page.on("console", lambda m: errors.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(("pageerror", str(e))))
    page.on("response", lambda r: errors.append(("http", r.status, r.url)) if r.status >= 400 else None)
    page.goto(f"{base}/preview.html?seed={seed}&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    page.evaluate("window.__game.running = false")
    page.evaluate(JS_HELP)
    return ctx, page


def shot(page, path):
    page.evaluate("() => window.__P19.render()")
    page.screenshot(path=str(path), type='jpeg', quality=82)


def run_segment_shots(page, biome, seg, vp_name, shots_dir, errors):
    """触发一段，按 3 个时间点截图，并返回观测数据。"""
    page.evaluate("(cfg) => window.__P19.prep(cfg)", {
        "mode": "solo", "reduceShake": False, "reduceFx": False,
        "viewport": vp_name, "startTime": 165.40,
    })
    if seg == "entrance":
        res = page.evaluate("() => window.__P19.beginEntrance()")
        frame_plan = [(2, 1), (15, 2), (18, 3)]  # (再走多少帧, 第几张)
    elif seg == "phase":
        res = page.evaluate("() => window.__P19.beginPhase()")
        frame_plan = [(2, 1), (4, 2), (8, 3)]
    else:
        res = page.evaluate("() => window.__P19.beginKill()")
        frame_plan = [(1, 1), (4, 2), (8, 3)]
    peaks = {k: 0.0 for k in ("shake", "punch", "kick")}
    def absorb(r):
        if not r:
            return
        p = r.get("peak") or {}
        for k in peaks:
            peaks[k] = max(peaks[k], float(p.get(k) or 0))
    absorb(res.get("r"))
    files = []
    for add_frames, idx in frame_plan:
        r = page.evaluate("(n) => window.__P19.tick(n)", add_frames)
        absorb(r)
        fn = f"P19-07_{biome}_{seg}_{idx}_{vp_name}.jpg"
        p = shots_dir / fn
        shot(page, p)
        files.append(fn)
    # 记录截图后状态（showLog/sounds/events/阶段）
    st = page.evaluate("() => window.__P19.state()")
    absorb({"peak": st.get("cam") or {}})
    return {
        "biome": biome, "segment": seg, "viewport": vp_name,
        "shots": files, "peak": {k: round(v, 4) for k, v in peaks.items()},
        "t0": res.get("t0"),
        "showLog": res.get("showLog"),
        "sounds": res.get("sounds") or st.get("sounds"),
        "events": res.get("events") or st.get("events"),
        "stage": res.get("stage"),
        "before": res.get("before") or res.get("baseStage"),
        "afterState": st,
    }


def run_segment_measure(page, biome, seg, evac_shot=None):
    """独立一遍：触发后立刻用真实指针测量遮输入时长，并验证预警告示/撤离倒计时。"""
    page.evaluate("(cfg) => window.__P19.prep(cfg)", {
        "mode": "solo", "reduceShake": False, "reduceFx": False,
        "viewport": "960", "startTime": 165.40,
    })
    if seg == "entrance":
        res = page.evaluate("() => window.__P19.beginEntrance()")
        inp = page.evaluate("() => window.__P19.measureInput(650)")
        tele = None
    elif seg == "phase":
        res = page.evaluate("() => window.__P19.beginPhase()")
        inp = page.evaluate("() => window.__P19.measureInput(650)")
        # 重新触发一次再走 telegraph 检查（measureInput 会跳过/消耗演出）
        page.evaluate("(cfg) => window.__P19.prep(cfg)", {
            "mode": "solo", "reduceShake": False, "reduceFx": False,
            "viewport": "960", "startTime": 165.40,
        })
        page.evaluate("() => window.__P19.beginPhase()")
        tele = page.evaluate("() => window.__P19.checkTelegraph(160)")
    else:
        res = page.evaluate("() => window.__P19.beginKill()")
        inp = page.evaluate("() => window.__P19.measureInput(650)")
        tele = None
    # 撤离击杀单独验证
    evac = None
    if seg == "kill":
        page.evaluate("(cfg) => window.__P19.prep(cfg)", {
            "mode": "solo", "reduceShake": False, "reduceFx": False,
            "viewport": "960", "startTime": 165.40,
        })
        evac = page.evaluate("() => window.__P19.beginEvacKill()")
        if evac_shot is not None:
            shot(page, evac_shot)
        evac["after1s"] = page.evaluate("() => window.__P19.finishEvacKill()")
    return {
        "biome": biome, "segment": seg,
        "input": inp,
        "res": res,
        "telegraph": tele,
        "evac": evac,
    }


def run_degrade_case(page, biome, seg, mode, shot_path=None):
    """低特效 / reduce-motion 降级验证：返回观测与一张截图。"""
    page.evaluate("(cfg) => window.__P19.prep(cfg)", {
        "mode": "solo", "reduceShake": mode == "reduceShake", "reduceFx": mode == "reduceFx",
        "viewport": "360", "startTime": 165.40,
    })
    if seg == "entrance":
        res = page.evaluate("() => window.__P19.beginEntrance()")
    elif seg == "phase":
        res = page.evaluate("() => window.__P19.beginPhase()")
    else:
        res = page.evaluate("() => window.__P19.beginKill()")
    peaks = {k: 0.0 for k in ("shake", "punch", "kick")}
    p = (res.get("r") or {}).get("peak") or {}
    for k in peaks:
        peaks[k] = max(peaks[k], float(p.get(k) or 0))
    # 多走几帧覆盖镜头峰值，并在演出中段截图（phase 的 checkTelegraph 之前）
    steps = [4, 4, 4] if seg != "entrance" else [4, 6, 6]
    for n in steps:
        r = page.evaluate("(n) => window.__P19.tick(n)", n)
        p = (r or {}).get("peak") or {}
        for k in peaks:
            peaks[k] = max(peaks[k], float(p.get(k) or 0))
    if shot_path is not None:
        shot(page, shot_path)
    st = page.evaluate("() => window.__P19.state()")
    c = st.get("cam") or {}
    for k in peaks:
        peaks[k] = max(peaks[k], float(c.get(k) or 0))
    tele = None
    if seg == "phase":
        tele = page.evaluate("() => window.__P19.checkTelegraph(160)")
    return {
        "biome": biome, "segment": seg, "mode": mode,
        "peak": {k: round(v, 4) for k, v in peaks.items()},
        "showLog": res.get("showLog"),
        "events": res.get("events"),
        "sounds": res.get("sounds"),
        "stage": res.get("stage"),
        "hud": {
            "bossIntro": st.get("hud", {}).get("bossIntro"),
            "killCue": st.get("hud", {}).get("killCue"),
        },
        "telegraph": tele,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "docs/handoff/P19-07/evidence"))
    ap.add_argument("--only", default="")
    ap.add_argument("--no-shots", action="store_true")
    ap.add_argument("--skip-degrade", action="store_true")
    args = ap.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    shots_1440 = out / "shots_1440"
    shots_390 = out / "shots_390"
    shots_1440.mkdir(exist_ok=True)
    shots_390.mkdir(exist_ok=True)
    degrade_dir = out / "degraded"
    degrade_dir.mkdir(exist_ok=True)
    telegraph_dir = out / "telegraph"
    telegraph_dir.mkdir(exist_ok=True)
    evac_dir = out / "evac"
    evac_dir.mkdir(exist_ok=True)
    only = {x.strip() for x in args.only.split(",") if x.strip()}
    biomes = [b for b in MAP_SEEDS if not only or b in only]

    errors_all = []
    results = {
        "task": "P19-07",
        "seeds": {k: MAP_SEEDS[k] for k in biomes},
        "viewports": VIEWPORTS,
        "segments": [],
        "input_measure": [],
        "evac": [],
        "telegraph": [],
        "degrade": [],
    }
    srv, base = start_server()
    print("服务:", base)
    try:
        with sync_playwright() as pw:
            browser = launch_browser(pw)
            try:
                for biome in biomes:
                    seed = MAP_SEEDS[biome]
                    # ── 1) 双视口 × 3 段截图 + 观测 ──
                    for vp_name, vp in VIEWPORTS.items():
                        errors = []
                        ctx, page = open_page(browser, base, seed, vp, errors)
                        shots_dir = shots_1440 if vp_name == "1440" else shots_390
                        try:
                            for seg in SEGMENTS:
                                rec = run_segment_shots(page, biome, seg, vp_name, shots_dir, errors)
                                results["segments"].append(rec)
                                print(f"[{vp_name}] {biome} {seg}: peak={rec['peak']} shots={len(rec['shots'])} "
                                      f"sounds={rec['sounds'][-4:]}")
                                if seg == "phase" and vp_name == "1440":
                                    tele = page.evaluate("() => window.__P19.checkTelegraph(160)")
                                    # 截图留证：前摇中不应被 HUD 演出覆盖
                                    tp = telegraph_dir / f"P19-07_{biome}_phase_telegraph_{vp_name}.jpg"
                                    shot(page, tp)
                                    tele["biome"] = biome
                                    tele["shot"] = tp.name
                                    results["telegraph"].append(tele)
                                    print(f"    telegraph: attack={tele['attack']} expected={tele['expectedTick']} "
                                          f"hudIntro={tele['hudIntroActive']} dur={tele['telegraphDur']}")
                        finally:
                            errors_all.extend(errors)
                            ctx.close()
                    # ── 2) 每段遮输入实测（960×540）──
                    errors = []
                    ctx, page = open_page(browser, base, seed, {"width": 960, "height": 540}, errors)
                    try:
                        for seg in SEGMENTS:
                            evac_shot = None
                            if seg == "kill" and not args.no_shots:
                                evac_shot = evac_dir / f"P19-07_{biome}_evac_kill_960x540.jpg"
                            m = run_segment_measure(page, biome, seg, evac_shot)
                            m["biome"] = biome
                            results["input_measure"].append({
                                "biome": biome, "segment": seg,
                                "input": m["input"],
                            })
                            if m["telegraph"]:
                                m["telegraph"]["biome"] = biome
                                results["telegraph"].append(m["telegraph"])
                            if m["evac"]:
                                m["evac"]["biome"] = biome
                                results["evac"].append(m["evac"])
                            print(f"[遮输入] {biome} {seg}: {m['input']}")
                            if m["evac"]:
                                print(f"    撤离击杀: afterKill={m['evac']['afterKill']['evacuating']} "
                                      f"slowmo={m['evac']['afterKill']['slowmo']} "
                                      f"timeDelta={m['evac']['after1s']['timeDelta']}")
                    finally:
                        errors_all.extend(errors)
                        ctx.close()
                    # ── 3) 低特效 / reduce-motion 各验一遍 ──
                    if not args.skip_degrade:
                        errors = []
                        ctx, page = open_page(browser, base, seed, {"width": 960, "height": 540}, errors)
                        try:
                            for mode in ("reduceFx", "reduceShake"):
                                for seg in SEGMENTS:
                                    shot_path = None
                                    if not args.no_shots:
                                        shot_path = degrade_dir / f"P19-07_{biome}_{seg}_{mode}_960x540.jpg"
                                    d = run_degrade_case(page, biome, seg, mode, shot_path)
                                    results["degrade"].append(d)
                                    print(f"[降级:{mode}] {biome} {seg}: peak={d['peak']} "
                                          f"stageFx={(d['stage'] or {}).get('stageFx')}")
                        finally:
                            errors_all.extend(errors)
                            ctx.close()
            finally:
                browser.close()
    finally:
        try:
            srv.shutdown()
        except Exception:
            pass
    results["errors"] = errors_all
    (out / "p19-07-results.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")
    print("错误数:", len(errors_all), errors_all[:3])
    print("结果:", out / "p19-07-results.json")


if __name__ == "__main__":
    main()
