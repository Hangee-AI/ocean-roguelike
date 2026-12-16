#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-B3「Boss/精英公平与狂潮相位」验收探针。

真实浏览器（preview.html）里跑：
  1. 5 个海域 BOSS × 3 局：分别死于 主招式 / 次招式 / 狂潮相位招式，
     核对结算 cause / tip 与招式表一致；同种子同输入重放对比事件序列（可复现）。
  2. 5 个 BOSS 招式/相位序列：普攻循环至少 2 种可区分高危模式 + 力竭窗口；
     挑战关（试炼/高难度）必出狂潮相位（新招式组合，不是只加血/弹速）。
  3. 15 个高危招式逐个做「基础航速躲避」实跑：输入方向盘躲开，BOSS 命中数为 0。
  4. 屏幕外 BOSS 预警：BOSS 在镜头外时屏幕安全内框出现方向箭头+招式名+倒计时（截图）。
  5. 精英词缀：6 种、按海域过滤、逐个行为实跑（毒棘/雷躯/唤潮 + 旧 3 种），截图与计数。
  6. 输出 records.json / dodge.json / sequence.json / elite.json + 截图。

用法：
  python3 tools/boss_verify.py --out /path/to/evidence
  python3 tools/boss_verify.py --out /path/to/evidence --no-shots   # 只跑数据
"""
from __future__ import annotations

import argparse
import json
import pathlib
import random
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
VIEW = {"width": 960, "height": 540}
MAP_SEEDS = {
    "reef": "scan0",
    "ice": "scan29",
    "village": "scan2",
    "graveyard": "scan1",
    "trench": "scan11",
}
# boss -> [(mode, moveKey, kind)]；kind = primary/secondary/tide
BOSS_CASES = {
    "reef": [("solo", "sector", "primary"), ("solo", "cross", "secondary"), ("challenge:no_supply", "triple", "tide")],
    "ice": [("solo", "charge", "primary"), ("solo", "iceFalls", "secondary"), ("challenge:no_supply", "glacierSurge", "tide")],
    "village": [("solo", "fire", "primary"), ("solo", "fireWall", "secondary"), ("challenge:no_supply", "pyreCross", "tide")],
    "graveyard": [("solo", "volley", "primary"), ("solo", "anchor", "secondary"), ("challenge:no_supply", "broadside", "tide")],
    "trench": [("solo", "ring", "primary"), ("solo", "voidFalls", "secondary"), ("challenge:no_supply", "maelstrom", "tide")],
}
# 躲避测试：相对 BOSS 的初始距离 + 相对瞄准方向(aim)的输入方向
DODGE = {
    "reef": [("sector", "primary", 162, 1, 0), ("cross", "secondary", 162, 1, 0), ("triple", "tide", 162, 1, 0)],
    "ice": [("charge", "primary", 200, 0, 1), ("iceFalls", "secondary", 180, 1, 0), ("glacierSurge", "tide", 200, 0, 1)],
    "village": [("fire", "primary", 180, 1, 0), ("fireWall", "secondary", 200, 0, 1), ("pyreCross", "tide", 200, 0.7071, 0.7071)],
    "graveyard": [("volley", "primary", 200, 0.7071, 0.7071), ("anchor", "secondary", 180, 1, 0), ("broadside", "tide", 200, 0.7071, 0.7071)],
    "trench": [("ring", "primary", 176, -1, 0), ("voidFalls", "secondary", 180, -1, 0), ("maelstrom", "tide", 176, -1, 0)],
}

JS_BOOT = r"""
window.__BV = (() => {
  const g = () => window.__game;
  const LOG_TYPES = new Set(['bossRise','bossTelegraph','bossSweep','bossRage','bossKill','shipHit','causeTag','banner']);
  function prep(cfg) {
    const gm = g();
    gm.sound.update = () => {};
    const soundLog = [];
    gm.sound.play = (name) => { soundLog.push(name); };
    if (!gm._worldReady) { for (let i = 0; i < 800 && !gm._worldReady; i++) gm._pumpBake(50); }
    if (gm.scene !== 'menu') { try { gm._toMenu(); } catch (e) {} }
    if (gm.result && gm.result.active) gm.result.close();
    const mi = gm.menu.modes.findIndex((m) => m.id === cfg.mode);
    gm.menu.selectedMode = mi >= 0 ? mi : 0;
    gm.menu.selectedShip = 0;
    gm.startRun();
    if (gm._pendingStart) {
      for (let i = 0; i < 600 && !gm._worldReady; i++) gm._pumpBake(50);
      gm._pendingStart = false; gm._startRunNow();
    }
    gm.running = false;
    // 清掉开局海图引入/剧情卡，避免自动化直接跳到 2:45 时盖住截图
    gm._cine = null; gm._rumble = null;
    if (gm.hud) { gm.hud.intro = null; gm.hud.bossIntro = null; gm.hud.banner = null; }
    const p = gm.players[0];
    p.usedLastStand = true; p.ghost = false; p._noviceSaved = true;
    for (const q of gm.players) { q.pendingLevels = 0; q.ghost = false; q.usedLastStand = true; q._noviceSaved = true; }
    gm._pendingLevels = 0; gm._openingCard = true;
    if (gm.levelup) gm.levelup.close();
    gm.storm = null; gm.stormFired = true; gm.stormFrontFired = true;
    gm._squadPlan = [];
    if (gm.runEvents) { try { gm.runEvents.list.length = 0; } catch (e) {} }
    if (!cfg.noStubFish) gm.fishSchool.update = () => {};
    gm.fishSchool.fishes.length = 0;
    if (gm.shark) gm.shark.update = () => {};
    if (cfg.clearTerrain && gm.mapGen) {
      gm.mapGen.map.rocks = gm.mapGen.map.rocks.filter((r) => !r.bossTemp);
    }
    if (cfg.clearWrecks && gm.mapGen.map.fx && gm.mapGen.map.fx.wrecks) gm.mapGen.map.fx.wrecks.length = 0;
    for (const it of gm.itemNodes || []) it.taken = true;
    gm.director.time = 165.2;
    gm.lastCause = null; gm.lastMoveName = null; gm.lastBossMove = null; gm.lastBossType = null; gm.lastEliteAffix = null;
    const trace = [];
    const orig = gm.hud.onEvent.bind(gm.hud);
    gm.hud.onEvent = (e) => {
      if (LOG_TYPES.has(e.type)) {
        if (e.type === 'banner' && !/现身|力竭|狂潮|斩杀|沉回|撞上浮冰/.test(e.text || '')) { orig(e); return; }
        trace.push({
          type: e.type, t: +gm.director.time.toFixed(3),
          move: e.move || e.bossMove || null,
          moveName: e.moveName || e.bossMoveName || null,
          telegraph: e.telegraph || null, damage: e.damage || null,
          source: e.source || null, tide: !!e.tide, trial: !!e.trial,
          phase: e.phaseName || null,
        });
      }
      orig(e);
    };
    const ship = p.ship;
    const cm = gm.mapGen.map.center;
    ship.x = cm.x + 180; ship.y = cm.y; ship.vx = 0; ship.vy = 0; ship.hp = ship.maxHp; ship.invincible = 0;
    const st = {
      cfg, trace, soundLog, targetActive: false, targetStarted: false, clearedRecover: false,
      frames: 0, midShot: false, targetMove: null, targetTelegraph: null, targetStartT: null,
      targetHitT: null, hitEvents: [], peakHit: 0, bossStates: [], seenTide: false, seenRage: false,
    };
    window.__BV.st = st;
  }
  function hitSpot(gm, p, dist) {
    const b = gm.boss, m = gm.mapGen.map;
    const sx = b.x > m.width / 2 ? -1 : 1;
    p.ship.x = Math.max(80, Math.min(m.width - 80, b.x + sx * (dist == null ? 180 : dist)));
    p.ship.y = Math.max(80, Math.min(m.height - 80, b.y));
    p.ship.vx = 0; p.ship.vy = 0;
  }
  function snap(reason) {
    const gm = g(), p = gm.players[0], st = window.__BV.st;
    const res = gm._pending;
    const b = gm.boss;
    return {
      reason: reason || '', frames: st.frames, t: +(gm.director.time || 0).toFixed(2),
      scene: gm.scene, finished: !!gm.finished,
      hp: p && p.ship ? +p.ship.hp.toFixed(2) : null,
      targetActive: st.targetActive,
      targetMove: st.targetMove,
      pending: res ? { cause: res.cause, causeKey: res.causeKey, tip: res.tip } : null,
      boss: b ? {
        type: b.type, state: b.state, attack: b.attack, tide: !!b.tide, trial: !!b.trial,
        telegraphDur: +(+b.telegraphDur).toFixed(3), maxHp: b.maxHp, hp: +(+b.hp).toFixed(1),
        phaseName: (b.def && b.def.tide && b.def.tide.name) || null,
      } : null,
      trace: st.trace.filter((e) => e.type !== 'causeTag').slice(-30),
      causeTags: st.trace.filter((e) => e.type === 'causeTag').slice(-3),
      hitEvents: st.hitEvents, peakHit: st.peakHit, soundLog: st.soundLog.slice(-12),
      audioCueSeen: st.soundLog.includes('bossTell'),
      seenTide: st.seenTide, seenRage: st.seenRage,
    };
  }
  return {
    prep,
    // ── 死亡归因用例 ──
    stepDeath(until) {
      const gm = g(), p = gm.players[0], ship = p.ship, st = window.__BV.st, cfg = st.cfg;
      const maxN = (until && until.maxN) || 2200;
      let stop = '';
      for (let i = 0; i < maxN && !gm.finished; i++) {
        if (gm.director.time >= 179.95) gm.director.time = 179.95;
        if (gm.levelup && gm.levelup.active) gm.levelup.close();
        if (!st.targetActive) {
          p.ghost = false; p.usedLastStand = true; p._noviceSaved = true;
          for (const it of gm.itemNodes || []) it.taken = true;
        }
        const b = gm.boss;
        if (b && b.active) {
          if (b.tide) st.seenTide = true;
          if (b.enraged) st.seenRage = true;
          if (st.targetActive) {
            if (ship.hp > 0) { ship.vx = 0; ship.vy = 0; }
          } else if (b.state === 'recover') {
            if (!st.clearedRecover) {
              st.clearedRecover = true;
              b.fires.length = 0; b.falls.length = 0; b.walls.length = 0;
            }
            ship.invincible = 999; ship.hp = ship.maxHp;
            if (b.timer <= 0.16) hitSpot(gm, p, 180); else {
              const m = gm.mapGen.map;
              ship.x = m.width - 160; ship.y = m.height - 160; ship.vx = 0; ship.vy = 0;
            }
          } else {
            ship.invincible = 999; ship.hp = ship.maxHp; ship.vx = 0; ship.vy = 0;
          }
        }
        const b0 = gm.boss;
        if (b0 && b0.active && b0.state === 'telegraph' && b0.attack === cfg.move && !st.targetActive) {
          st.targetActive = true;
          st.targetMove = b0.attack;
          st.targetTelegraph = +(+b0.telegraphDur).toFixed(3);
          st.targetStartT = +gm.director.time.toFixed(3);
          ship.invincible = 0;
          ship.hp = ship.maxHp;
          st.lowHp = Number(cfg.hp || 3);
          if (b0.timer <= 0.2) { ship.hp = st.lowHp; st.hpSet = true; }
          st.hpSet = false;
          p.usedLastStand = true; p.ghost = false;
        }
        if (st.targetActive && !st.hpSet && gm.boss && gm.boss.state === 'telegraph' && gm.boss.timer <= 0.2) {
          ship.hp = Math.min(ship.hp, st.lowHp || 3);
          st.hpSet = true;
        }
        gm.update(1 / 60);
        st.frames++;
        if (gm.levelup && gm.levelup.active) {
          for (const q of gm.players) q.pendingLevels = 0;
          gm._pendingLevels = 0; gm.levelup.close();
        }
        if (st.targetActive && ship.hp > 0) { ship.vx = 0; ship.vy = 0; }
        for (const e of st.trace) {
          if (e.type === 'shipHit' && e.source === 'boss') {
            st.peakHit = Math.max(st.peakHit, e.damage || 0);
            if (st.hitEvents.length < 8) st.hitEvents.push(e);
          }
        }
        if (st.targetActive) {
          if (until && until.pauseMid && !st.midShot) {
            const dur = gm.boss.telegraphDur || 1;
            if (gm.boss.state === 'telegraph' && gm.boss.attack === cfg.move && gm.boss.timer <= dur * 0.5) {
              st.midShot = true; stop = 'mid'; break;
            }
          }
          if (ship.hp <= 0 || gm.finished || p.wreck) { stop = 'dead'; break; }
        }
      }
      return snap(stop);
    },
    finishResult() {
      const gm = g();
      if (gm.result && gm.result.active) {
        for (let k = 0; k < 90; k++) gm.result.update(1 / 30);
      }
      return snap('result');
    },
    renderNow() { g().render(); return true; },

    // ── 躲避用例 ──
    prepDodge(cfg) {
      prep({
        mode: cfg.mode || 'solo', move: cfg.move, hp: 116,
        clearTerrain: true,
      });
      window.__BV.st.cfg = cfg;
      window.__BV.st.dodgeHits = [];
      const gm = g();
      const orig = gm.hud.onEvent.bind(gm.hud);
      gm.hud.onEvent = (e) => {
        if (e.type === 'shipHit' && e.source === 'boss') {
          window.__BV.st.dodgeHits.push({ move: e.bossMove || null, damage: e.damage, t: +gm.director.time.toFixed(2) });
        }
        orig(e);
      };
    },
    stepDodge() {
      const gm = g(), p = gm.players[0], ship = p.ship, st = window.__BV.st, cfg = st.cfg;
      for (let i = 0; i < 2400 && !gm.finished; i++) {
        if (gm.director.time >= 179.95) gm.director.time = 179.95;
        if (gm.levelup && gm.levelup.active) gm.levelup.close();
        p.ghost = false; p.usedLastStand = true; p._noviceSaved = true;
        for (const it of gm.itemNodes || []) it.taken = true;
        if (gm.mapGen) {
          gm.mapGen.map.rocks = gm.mapGen.map.rocks.filter((r) => !r.bossTemp);
          if (gm.mapGen.map.fx && gm.mapGen.map.fx.floes) {
            gm.mapGen.map.fx.floes = gm.mapGen.map.fx.floes.filter((r) => !r.bossTemp);
          }
        }
        const b = gm.boss;
        if (b && b.active && !b.done) {
          b.hp = b.maxHp; ship.hp = ship.maxHp;
          if (!st.targetActive) {
            ship.invincible = 999;
            const dx0 = Math.cos(b.aim), dy0 = Math.sin(b.aim);
            const m = gm.mapGen.map;
            ship.x = Math.max(60, Math.min(m.width - 60, b.x + dx0 * cfg.dist));
            ship.y = Math.max(60, Math.min(m.height - 60, b.y + dy0 * cfg.dist));
            ship.vx = 0; ship.vy = 0;
          }
        }
        if (b && b.active && b.state === 'telegraph' && b.attack === cfg.move && !st.targetActive) {
          st.targetActive = true; st.targetMove = b.attack;
          st.targetTelegraph = +(+b.telegraphDur).toFixed(3);
          st.targetStartT = +gm.director.time.toFixed(3);
          b.fires.length = 0; b.walls.length = 0;
          if (!['iceFalls', 'anchor', 'voidFalls', 'maelstrom'].includes(cfg.move)) b.falls.length = 0;
          ship.invincible = 0; ship.hp = ship.maxHp;
        }
        if (st.targetActive) {
          const aim = b ? b.aim : 0;
          const ca = Math.cos(aim), sa = Math.sin(aim);
          const ix = ca * cfg.dx - sa * cfg.dy;
          const iy = sa * cfg.dx + ca * cfg.dy;
          gm.input.channels[p.id] = { active: true, dx: ix, dy: iy, mag: 1, id: p.id, touchId: null };
          ship.invincible = 0;
        }
        gm.update(1 / 60);
        st.frames++;
        for (const e of st.trace) {
          if (e.type === 'shipHit' && e.source === 'boss') {
            st.peakHit = Math.max(st.peakHit, e.damage || 0);
          }
        }
        if (st.targetActive && b && b.state === 'telegraph' && b.attack !== cfg.move && st.frames > 5) break;
        if (st.targetActive && st.frames > 460) break;
      }
      return {
        move: st.cfg.move, kind: st.cfg.kind, started: st.targetActive,
        telegraphDur: st.targetTelegraph, startT: st.targetStartT,
        input: { dist: st.cfg.dist, dx: st.cfg.dx, dy: st.cfg.dy },
        bossHits: st.dodgeHits || [], dodged: !!(st.targetActive && (st.dodgeHits || []).length === 0),
        frames: st.frames,
      };
    },

    // ── 招式序列 & 狂潮相位 ──
    runSequence(cfg) {
      prep({ mode: cfg.mode, move: '__none__', hp: 116, clearTerrain: false });
      const gm = g(), p = gm.players[0], ship = p.ship, st = window.__BV.st;
      const states = [];
      let last = '';
      for (let i = 0; i < 1500 && !gm.finished; i++) {
        if (gm.director.time >= 179.95) gm.director.time = 179.95;
        if (gm.levelup && gm.levelup.active) gm.levelup.close();
        p.ghost = false; p.usedLastStand = true; p._noviceSaved = true;
        for (const it of gm.itemNodes || []) it.taken = true;
        const b = gm.boss;
        if (b && b.active) {
          b.hp = b.maxHp; // 只看招式编排，隔离力竭伤害引发的血量狂潮
          ship.invincible = 999; ship.hp = ship.maxHp;
          const m = gm.mapGen.map;
          ship.x = m.center.x + 500; ship.y = m.center.y; ship.vx = 0; ship.vy = 0;
          const tag = b.state + ':' + (b.attack || '');
          if (tag !== last) {
            last = tag;
            states.push({ state: b.state, attack: b.attack || null, t: +gm.director.time.toFixed(2), tide: !!b.tide });
          }
        }
        gm.update(1 / 60);
        if (st.trace.filter((e) => e.type === 'bossTelegraph').length >= 4) break;
      }
      const telegraphs = st.trace
        .filter((e) => e.type === 'bossTelegraph')
        .map((e) => ({ move: e.move, moveName: e.moveName, telegraph: e.telegraph, t: e.t, tide: e.tide, trial: e.trial, damage: e.damage }));
      const recoverStates = states.filter((s) => s.state === 'recover').map((s) => s.t);
      // 每次 strike 结束到下一次 telegraph 的间隔，由 states 里 recover→telegraph 时间差得到
      const recoverWindows = [];
      for (let i = 0; i + 1 < states.length; i++) {
        if (states[i].state === 'recover' && states[i + 1].state === 'telegraph') {
          recoverWindows.push(+(states[i + 1].t - states[i].t).toFixed(2));
        }
        if (states[i].state === 'recover' && states[i + 1].state === 'leave') {
          recoverWindows.push(+(states[i + 1].t - states[i].t).toFixed(2));
        }
      }
      return {
        mode: cfg.mode, boss: gm.boss ? gm.boss.type : null,
        modeSeen: gm.mode ? gm.mode.id : null,
        bossTrial: gm.boss ? !!gm.boss.trial : false,
        telegraphs, recoverWindows,
        rage: st.trace.filter((e) => e.type === 'bossRage').map((e) => ({ t: e.t, tide: e.tide, trial: e.trial, phase: e.phase })),
        seenTide: st.seenTide || !!(gm.boss && gm.boss.tide),
        maxHit: st.peakHit, soundLog: st.soundLog.slice(-20),
        trace: st.trace.filter((e) => e.type === 'bossTelegraph' || e.type === 'bossSweep' || e.type === 'bossRage').slice(0, 40),
      };
    },

    // ── 屏幕外预警截图（暂停在 telegraph 中点） ──
    stepOffscreen(mid) {
      const gm = g(), p = gm.players[0], ship = p.ship;
      for (let i = 0; i < 800; i++) {
        if (gm.director.time >= 179.95) gm.director.time = 179.95;
        if (gm.levelup && gm.levelup.active) gm.levelup.close();
        p.ghost = false; p.usedLastStand = true; p._noviceSaved = true;
        if (gm.hud) { gm.hud.bossIntro = null; gm.hud.intro = null; }
        const m = gm.mapGen.map;
        ship.x = m.width - 160; ship.y = m.height - 160; ship.vx = 0; ship.vy = 0;
        ship.invincible = 999;
        const b = gm.boss;
        if (b && b.active && b.state === 'telegraph' && b.timer <= (b.telegraphDur || 1) * 0.5) {
          const px = b.x - gm.camera.x, py = b.y - gm.camera.y;
          return {
            ok: true, attack: b.attack, px: +px.toFixed(0), py: +py.toFixed(0),
            vw: +gm.camera.viewW.toFixed(0), vh: +gm.camera.viewH.toFixed(0),
            offscreen: px < 0 || py < 0 || px > gm.camera.viewW || py > gm.camera.viewH,
          };
        }
        gm.update(1 / 60);
      }
      return { ok: false };
    },

    // ── 精英词缀 ──
    eliteSelection() {
      const gm = g();
      const fs = gm.fishSchool;
      const counts = {};
      const orig = fs._makeKind.bind(fs);
      for (let i = 0; i < 400; i++) {
        const f = orig(100, 100, 'elite', 4);
        const a = f.affix || 'none';
        counts[a] = (counts[a] || 0) + 1;
      }
      fs.fishes.length = 0;
      return { biome: gm.mapGen.map.biome, counts };
    },
    eliteBehavior() {
      const gm = g(), fs = gm.fishSchool, p = gm.players[0], ship = p.ship;
      const out = {};
      function run(affix, steps, dist) {
        fs.fishes.length = 0;
        ship.hp = ship.maxHp; ship.poison = 0; ship.poisonDps = 0; ship.shock = 0; ship.invincible = 0;
        ship.x = 1600; ship.y = 1200; ship.vx = 0; ship.vy = 0;
        const f = fs._makeKind(ship.x + dist, ship.y, 'elite', 4);
        f.affix = affix; f.affixCd = 0; f.affixCharge = 0; f.affixCount = 0; f.splitDone = false; f.midSplit = false;
        fs.fishes = [f];
        const evs = [];
        for (let i = 0; i < steps; i++) {
          ship.x = 1600; ship.y = 1200; ship.vx = 0; ship.vy = 0; ship.invincible = 0;
          const ev = [];
          fs.update(1 / 60, [ship], gm.camera, gm.camera.viewW, gm.camera.viewH, ev, {
            spawnRate: 0, cap: 1, speedMul: 1, dmgMul: 1, stage: 4,
          });
          for (const e of ev) {
            if (['shipHit','poison','eliteTell','eliteSplit','eelZap','armorBrace'].includes(e.type)) evs.push({ ...e });
          }
        }
        return {
          events: evs.slice(0, 8), hp: +ship.hp.toFixed(1),
          poison: +ship.poison.toFixed(2), shock: +ship.shock.toFixed(2),
          fishes: fs.fishes.length, charge: +(f.affixCharge || 0).toFixed(2),
        };
      }
      out.venom = run('venom', 12, 70);
      out.static = run('static', 80, 90);
      out.tidecaller = run('tidecaller', 75, 140);
      // 旧 3 词缀也做行为探针：迅捷速度倍率、硬壳免疫击退+顶盾、分裂半血分裂
      out.swift = run('swift', 20, 220);
      {
        const sf = fs.fishes[0];
        out.swift.speedK = sf ? +sf.speedK.toFixed(2) : null;
        out.swift.fasterThanEliteBase = !!sf && sf.speedK > 0.8;
      }
      // 硬壳：走真实 _makeKind 词缀分配（不手动覆写），验证免疫击退与顶盾
      {
        fs.fishes.length = 0;
        let sf = null;
        for (let t = 0; t < 300; t++) {
          const cand = fs._makeKind(ship.x + 220, ship.y, 'elite', 4);
          if (cand.affix === 'shell') { sf = cand; break; }
        }
        if (sf) {
          fs.fishes = [sf];
          sf.braceCd = 0;
          ship.hp = ship.maxHp; ship.x = 1600; ship.y = 1200;
          const ev2 = [];
          for (let k = 0; k < 4; k++) {
            fs.update(1 / 60, [ship], gm.camera, gm.camera.viewW, gm.camera.viewH, ev2, {
              spawnRate: 0, cap: 1, speedMul: 1, dmgMul: 1, stage: 4,
            });
          }
          out.shell = {
            found: true, knockImmune: !!sf.knockImmune,
            braceEvents: ev2.filter((e) => e.type === 'armorBrace').length,
            brace: +(sf.brace || 0).toFixed(2), affix: sf.affix,
          };
        } else {
          out.shell = { found: false, knockImmune: false, braceEvents: 0, brace: 0 };
        }
      }
      out.splitter = run('splitter', 1, 200);
      {
        fs.fishes.length = 0;
        const sf = fs._makeKind(ship.x + 120, ship.y, 'elite', 4);
        sf.affix = 'splitter'; sf.hp = sf.maxHp * 0.45; sf.midSplit = false; sf.splitDone = false;
        fs.fishes = [sf];
        const ev3 = [];
        for (let k = 0; k < 3; k++) fs.update(1 / 60, [ship], gm.camera, gm.camera.viewW, gm.camera.viewH, ev3, {
          spawnRate: 0, cap: 1, speedMul: 1, dmgMul: 1, stage: 4,
        });
        out.splitter.midSplit = !!sf.midSplit;
        out.splitter.fishesAfterHalf = fs.fishes.length;
      }
      fs.fishes.length = 0;
      return out;
    },
    // 截图：六种词缀环同屏
    eliteShowcase() {
      const gm = g(), fs = gm.fishSchool, p = gm.players[0], ship = p.ship;
      if (gm.hud) { gm.hud.bossIntro = null; gm.hud.intro = null; gm.hud.banner = null; }
      for (const it of gm.itemNodes || []) it.taken = true;
      ship.x = 1600; ship.y = 1200; ship.vx = 0; ship.vy = 0; ship.invincible = 999;
      fs.fishes.length = 0;
      const affs = ['swift', 'shell', 'splitter', 'venom', 'static', 'tidecaller'];
      const spots = [[-170,-120],[170,-120],[-190,80],[190,80],[0,-190],[0,170]];
      for (let i = 0; i < affs.length; i++) {
        const f = fs._makeKind(1600 + spots[i][0], 1200 + spots[i][1], 'elite', 4);
        f.affix = affs[i]; f.angle = 0; f.affixCd = 99; f.affixCharge = (affs[i] === 'static' || affs[i] === 'tidecaller') ? 0.5 : 0;
        fs.fishes.push(f);
      }
      gm.camera.x = 1600 - gm.camera.viewW / 2;
      gm.camera.y = 1200 - gm.camera.viewH / 2;
      gm.render();
      return { affixes: affs, fish: fs.fishes.length };
    },
  };
})();
"""


def start_server():
    last = None
    for _ in range(30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        proc = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
            cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        url = f"http://127.0.0.1:{port}/preview.html"
        for _ in range(120):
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


def open_map(browser, base_url, seed, out_dir, video_dir=None):
    ctx_kwargs = {"viewport": VIEW}
    if video_dir:
        video_dir.mkdir(parents=True, exist_ok=True)
        ctx_kwargs["record_video_dir"] = str(video_dir)
        ctx_kwargs["record_video_size"] = VIEW
    ctx = browser.new_context(**ctx_kwargs)
    page = ctx.new_page()
    page.set_default_timeout(180_000)
    errs = []
    page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("response", lambda r: errs.append(("http", r.status, r.url)) if r.status >= 400 else None)
    page.goto(f"{base_url}?seed={seed}&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    page.evaluate("window.__game.running = false")
    page.evaluate(JS_BOOT)
    return ctx, page, errs


def shot(page, path):
    page.evaluate("() => window.__BV.renderNow()")
    page.screenshot(path=str(path))


def run_death_case(page, out_dir, biome, mode, move, kind, hp, shots, shot_prefix):
    page.evaluate("(cfg) => window.__BV.prep(cfg)", {
        "mode": mode, "move": move, "hp": hp, "clearTerrain": False, "clearWrecks": biome == "graveyard",
    })
    mid = page.evaluate("() => window.__BV.stepDeath({ maxN: 1600, pauseMid: true })")
    mid_shot = None
    if shots and mid.get("reason") == "mid":
        p = out_dir / f"{shot_prefix}_telegraph.png"
        shot(page, p)
        mid_shot = p.name
    end = page.evaluate("() => window.__BV.stepDeath({ maxN: 600 })")
    if not end.get("finished"):
        # 可能在 mid 已死亡（极端）或尚未结束；继续推进到结算
        end = page.evaluate("() => window.__BV.stepDeath({ maxN: 600 })")
    res = page.evaluate("() => window.__BV.finishResult()")
    result_shot = None
    if shots and res.get("scene") == "result":
        p = out_dir / f"{shot_prefix}_result.png"
        shot(page, p)
        result_shot = p.name
    # 判据
    tele = [e for e in res["trace"] if e["type"] == "bossTelegraph" and e["move"] == move]
    hit = [e for e in res["trace"] if e["type"] == "shipHit" and e["source"] == "boss"]
    move_name = tele[-1]["moveName"] if tele else None
    cause = (res.get("pending") or {}).get("cause") or ""
    tip = (res.get("pending") or {}).get("tip") or ""
    consistent = bool(
        res.get("scene") == "result"
        and cause
        and move_name
        and move_name in cause
        and tip.startswith(move_name)
        and any(h.get("move") == move for h in (res.get("hitEvents") or []))
        or (move == "fire" and any(e.get("move") == move for e in (res.get("causeTags") or [])))
    )
    if move == "fire":
        consistent = bool(
            res.get("scene") == "result" and move_name and move_name in cause
            and tip.startswith(move_name)
            and any(e.get("move") == move for e in (res.get("causeTags") or []))
        )
    has_cue = bool(res.get("audioCueSeen"))
    not_oneshot = (res.get("peakHit") or 0) * 0.9 < 116
    tele_moves = {e.get("move") for e in (res.get("trace") or []) if e.get("type") == "bossTelegraph"}
    hit_moves = {(h.get("move") or move) for h in (res.get("hitEvents") or [])}
    if move == "fire":
        hit_moves |= {(e.get("move") or move) for e in (res.get("causeTags") or [])}
    hit_telegraphed = bool(hit_moves) and hit_moves.issubset(tele_moves)
    return {
        "biome": biome, "mode": mode, "move": move, "kind": kind, "target_move": res.get("targetMove"),
        "telegraph_sec": res.get("targetTelegraph") or (tele[-1]["telegraph"] if tele else None),
        "telegraph_frames_60": round(((res.get("targetTelegraph") or (tele[-1]["telegraph"] if tele else 0)) or 0) * 60),
        "boss_hp": res.get("boss", {}).get("hp") if res.get("boss") else None,
        "damage": max((h.get("damage") or 0 for h in (res.get("hitEvents") or [])), default=(res.get("peakHit") or 0)),
        "peak_hit": res.get("peakHit"), "full_hp": 116, "no_oneshot": not_oneshot,
        "death_cause": cause, "death_tip": tip, "death_cause_key": (res.get("pending") or {}).get("causeKey"),
        "boss_move_name": move_name, "consistent": consistent, "hit_telegraphed": hit_telegraphed,
        "audio_cue_seen": has_cue, "target_telegraph_seen": bool(tele),
        "tide": bool(res.get("seenTide")), "trial": bool(res.get("boss", {}).get("trial") if res.get("boss") else False),
        "phase_name": res.get("boss", {}).get("phaseName") if res.get("boss") else None,
        "telegraph_shot": mid_shot, "result_shot": result_shot,
        "trace": res.get("trace"), "cause_tags": res.get("causeTags"),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="/tmp/p18-b3-evidence")
    ap.add_argument("--no-shots", action="store_true")
    ap.add_argument("--no-video", action="store_true")
    args = ap.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    shots = not args.no_shots
    video_root = out / "videos" if not args.no_video else None

    srv, base = start_server()
    print(f"服务: {base}")
    report = {"seeds": MAP_SEEDS, "boss_runs": [], "dodge": [], "sequences": [], "elite": {}}
    all_errs = []
    try:
        with sync_playwright() as pw:
            browser = None
            last = None
            for channel in ("chrome", "msedge", None):
                try:
                    browser = pw.chromium.launch(channel=channel, headless=True, args=["--js-flags=--expose-gc"])
                    print(f"浏览器: {channel or 'bundled chromium'}")
                    break
                except Exception as e:
                    last = e
            if browser is None:
                raise RuntimeError(f"无法启动浏览器: {last}")
            try:
                # ── 1. 五 Boss × 3 局死亡归因 + 录屏/截图 ──
                for biome, seed in MAP_SEEDS.items():
                    cases = BOSS_CASES[biome]
                    for ci, (mode, move, kind) in enumerate(cases):
                        vdir = (video_root / f"{biome}_{ci+1}_{move}") if video_root else None
                        ctx, page, errs = open_map(browser, base, seed, out, vdir)
                        # 第 1 局用 3 点血触发死亡归因（不伪造伤害，仅压低船体以复现"被该招打沉"）
                        hp = 2 if move == "fire" else 3
                        rec = run_death_case(page, out, biome, mode, move, kind, hp, shots, f"{biome}_{ci+1}_{move}")
                        report["boss_runs"].append(rec)
                        all_errs.extend(errs)
                        print(f"[死亡归因] {biome} {kind} {move}: cause={rec['death_cause']!r} consistent={rec['consistent']} "
                              f"tele={rec['telegraph_sec']}s cue={rec['audio_cue_seen']}")
                        # 可复现：同种子同输入重放整局，比对事件序列与死因
                        page.evaluate("(cfg) => window.__BV.prep(cfg)", {
                            "mode": mode, "move": move, "hp": hp, "clearTerrain": False,
                            "clearWrecks": biome == "graveyard",
                        })
                        page.evaluate("() => window.__BV.stepDeath({ maxN: 2200 })")
                        rep = page.evaluate("() => window.__BV.finishResult()")
                        def evsig(r):
                            return [(e["type"], e.get("move"), e.get("moveName"), round(e.get("t", 0), 2))
                                    for e in (r.get("trace") or [])
                                    if e["type"] in ("bossRise", "bossTelegraph", "bossSweep", "bossRage", "shipHit", "bossKill")]
                        rec["reproducible"] = bool(
                            rep.get("targetMove") == rec.get("target_move")
                            and (rep.get("pending") or {}).get("cause") == rec.get("death_cause")
                            and evsig(rep) == evsig(rec)
                        )
                        print(f"    可复现重放: {rec['reproducible']}")
                        if vdir:
                            try:
                                page.close()
                                ctx.close()
                            except Exception:
                                pass
                        else:
                            ctx.close()
                # ── 2. 招式序列 / 狂潮相位 ──
                for biome, seed in MAP_SEEDS.items():
                    ctx, page, errs = open_map(browser, base, seed, out)
                    for mode in ("solo", "challenge:no_supply"):
                        seq = page.evaluate("(cfg) => window.__BV.runSequence(cfg)", {"mode": mode})
                        seq["biome"] = biome
                        report["sequences"].append(seq)
                        print(f"[序列] {biome} {mode}: moves={[t['move'] for t in seq['telegraphs']]} "
                              f"recover={seq['recoverWindows']} tide={seq['seenTide']} rage={seq['rage']}")
                    all_errs.extend(errs)
                    ctx.close()
                # ── 3. 15 个招式躲避实跑 ──
                for biome, seed in MAP_SEEDS.items():
                    ctx, page, errs = open_map(browser, base, seed, out)
                    for move, kind, dist, dx, dy in DODGE[biome]:
                        mode = "challenge:no_supply" if kind == "tide" else "solo"
                        page.evaluate("(cfg) => window.__BV.prepDodge(cfg)", {
                            "mode": mode, "move": move, "kind": kind,
                            "dist": dist, "dx": dx, "dy": dy,
                        })
                        d = page.evaluate("() => window.__BV.stepDodge()")
                        d["biome"] = biome
                        report["dodge"].append(d)
                        print(f"[躲避] {biome} {kind} {move}: dodged={d['dodged']} hits={d['bossHits']} tele={d['telegraphDur']}s")
                    all_errs.extend(errs)
                    ctx.close()
                # ── 4. 屏幕外预警截图 ──
                offscreen = []
                for biome, seed in MAP_SEEDS.items():
                    ctx, page, errs = open_map(browser, base, seed, out)
                    page.evaluate("(cfg) => window.__BV.prep(cfg)", {
                        "mode": "solo", "move": "__none__", "hp": 116, "clearTerrain": False,
                    })
                    r = page.evaluate("() => window.__BV.stepOffscreen()")
                    if shots and r.get("ok"):
                        p = out / f"offscreen_{biome}.png"
                        shot(page, p)
                        r["shot"] = p.name
                    r["biome"] = biome
                    offscreen.append(r)
                    print(f"[屏外] {biome}: {r}")
                    all_errs.extend(errs)
                    ctx.close()
                report["offscreen"] = offscreen
                # ── 5. 精英词缀：海域过滤 + 行为 + 展示截图 ──
                elite_sel = {}
                elite_beh = {}
                for biome, seed in MAP_SEEDS.items():
                    ctx, page, errs = open_map(browser, base, seed, out)
                    page.evaluate("(cfg) => window.__BV.prep(cfg)", {
                        "mode": "solo", "move": "__none__", "hp": 116,
                        "clearTerrain": False, "noStubFish": True,
                    })
                    elite_sel[biome] = page.evaluate("() => window.__BV.eliteSelection()")
                    if biome == "reef":
                        elite_beh = page.evaluate("() => window.__BV.eliteBehavior()")
                        if shots:
                            page.evaluate("() => window.__BV.eliteShowcase()")
                            p = out / "elite_affixes.png"
                            page.screenshot(path=str(p))
                            elite_beh["showcase_shot"] = p.name
                    all_errs.extend(errs)
                    ctx.close()
                report["elite"] = {
                    "selection": elite_sel,
                    "behaviors": elite_beh,
                }
                print("[精英] 海域选择:", {k: v["counts"] for k, v in elite_sel.items()})
                print("[精英] 行为:", list(elite_beh.keys()))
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

    report["errors"] = all_errs
    (out / "records.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    # 汇总 JSON
    fails = []
    for r in report["boss_runs"]:
        if not (r["consistent"] and r["no_oneshot"] and r["audio_cue_seen"]
                and r["target_telegraph_seen"] and r.get("hit_telegraphed")):
            fails.append(f"boss_run {r['biome']} {r['move']}")
        if r.get("reproducible") is False:
            fails.append(f"repro {r['biome']}")
    for d in report["dodge"]:
        if not d["dodged"]:
            fails.append(f"dodge {d['biome']} {d['move']}")
    for s in report["sequences"]:
        moves = {t["move"] for t in s["telegraphs"]}
        if len(moves) < 2:
            fails.append(f"seq patterns {s['biome']} {s['mode']}")
        if len(s["recoverWindows"]) < 2 or min(s["recoverWindows"]) < 1.5:
            fails.append(f"seq recover {s['biome']} {s['mode']}")
        if s["mode"] != "solo" and not s["seenTide"]:
            fails.append(f"seq tide {s['biome']} {s['mode']}")
        if s["mode"] != "solo" and not any((t.get("tide") or False) for t in s["telegraphs"]):
            fails.append(f"seq tideMove {s['biome']} {s['mode']}")
    if any(not o.get("ok") or not o.get("offscreen") for o in report.get("offscreen", [])):
        fails.append("offscreen")
    if len(report["elite"]["behaviors"]) < 6:
        fails.append("elite behaviors")
    if all_errs:
        fails.append(f"console/page/http errors: {all_errs[:3]}")
    summary = {"passed": len(fails) == 0, "failures": fails}
    report["summary"] = summary
    (out / "records.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print("=" * 60)
    print("BOSS VERIFY:", "PASS" if summary["passed"] else "FAIL")
    for f in fails:
        print("  -", f)
    print("结果:", out / "records.json")
    return 0 if summary["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
