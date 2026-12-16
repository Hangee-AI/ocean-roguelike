#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-C4 同屏双人 2.0 内部双人会话（脚本驱动两套独立输入，不是真人）。

3 组会话 × 2 局 = 6 局双人合作 + 1 局单人对照；每局：
  - 走正常进局/升级三连选/结算路径，双人各自摇杆 / 冲刺 / 技能 / 道具 / 救援 / 选卡
  - 记录每名玩家的贡献（击杀/伤害/移动/冲刺/选卡/技能/道具），用于判定「没有乘客」
  - 记录「双帆合流 · 潮汐弦」每次成弦的站位/时机/控鱼/挡弹，用于证明「没有对方就做不到」
  - 记录营救/复活（若自然发生）与局内结果；任何 console/page/HTTP 错误都算 P0

用法：
  python3 tools/perf/p18_c4_sessions.py --out docs/性能/P18-C4/evidence/sessions.json
  python3 tools/perf/p18_c4_sessions.py --seconds 60 --limit 1   # 调试单局
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys
import time

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "regress"))
import run as regress  # noqa: E402

# 3 组会话：每组 2 局；seed 对应五张海图模板（与回归/性能口径一致）
SESSIONS = [
    {
        "id": "S1",
        "name": "并舷护航（帆船）",
        "ship": "sail",
        "games": [
            {"seed": "scan0", "map": "lagoon", "profile": "escort"},
            {"seed": "scan29", "map": "strait", "profile": "escort"},
        ],
    },
    {
        "id": "S2",
        "name": "轮流引怪（撞角船）",
        "ship": "ram",
        "games": [
            {"seed": "scan2", "map": "isles", "profile": "bait"},
            {"seed": "scan1", "map": "abyss", "profile": "bait"},
        ],
    },
    {
        "id": "S3",
        "name": "穿雾双灯（灯船）",
        "ship": "lantern",
        "games": [
            {"seed": "scan11", "map": "vortex", "profile": "lantern"},
            {"seed": "scan0", "map": "lagoon", "profile": "lantern"},
        ],
    },
]

BOT_JS = r"""
(cfg) => {
  const R = window.__R;
  const CONFIG = window.__CONFIG;
  const DT = 1 / 30;
  const isCoop = cfg.mode === 'coop';
  R.start(cfg.mode, cfg.ship || 'sail');
  const g = window.__game;
  const P = g.players;
  const P1 = P[0], P2 = P[1];
  const origOnEvent = g.hud.onEvent.bind(g.hud);
  const stats = {
    frames: 0, updates: 0, renders: 0,
    damage: [0, 0], hits: [0, 0], itemsPicked: [0, 0], healItems: [0, 0],
    skillCasts: [0, 0], distMoved: [0, 0],
    picks: [0, 0], pickIds: [[], []],
    rescues: 0, rescueEvents: [],
    soloDashes: 0, soloDashNoChord: 0,
    panelOpened: 0, panelMaxFrames: 0, panelStuck: false,
    chordMoments: [], events: [],
  };
  let lastX = P.map((p) => p.ship.x), lastY = P.map((p) => p.ship.y);
  let lastChordId = 0, lastDashCount = P.map((p) => p.actions.dashCount);
  let panelFrames = 0;
  let lastChordT = -99;

  g.hud.onEvent = (e) => {
    if (e) {
      const pid = e.playerId;
      if ((e.type === 'hit' || e.type === 'kill') && e.damage > 0 && pid != null) stats.damage[pid] += e.damage;
      if (e.type === 'item' && e.text && String(e.text).indexOf('拾取') === 0 && pid != null) stats.itemsPicked[pid]++;
      if (e.type === 'rescue' && pid != null && P[pid]) {
        stats.rescues++;
        stats.rescueEvents.push({ t: +g.director.time.toFixed(1), rescued: pid, by: 1 - pid,
          x: Math.round(e.x), y: Math.round(e.y), hpAfter: Math.round(P[pid].ship.hp) });
      }
    }
    return origOnEvent(e);
  };

  const pickPriority = (c) => {
    const id = c.id || c.kind || '';
    const order = { evolve: -10, broadside: 0, lightning: 1, dolphin: 2, whalesong: 3,
      ballista: 4, charge: 5, mine: 6, frost: 7, lantern: 8, whirlpool: 9,
      sail: 10, tide: 11, school: 12, compass: 13, ram: 14, keel: 15, net: 16, loader: 17, draught: 18 };
    if (c.evolve) return -10;
    return order[id] !== undefined ? order[id] : 40;
  };

  const steerOne = (p, mate, profile) => {
    const s = p.ship;
    const m = g.mapGen.map;
    const t = g.director.time;
    // 编队点：绕队友/中点小幅换位，两个玩家各有自己的相位，避免叠在一条线上
    const side = p.id === 0 ? 1 : -1;
    const ang = t * (profile === 'lantern' ? 0.42 : 0.55) * side + (p.id ? Math.PI : 0);
    const formX = mate.ship.x + Math.cos(ang) * 84;
    const formY = mate.ship.y + Math.sin(ang) * 84;
    let tx = formX, ty = formY;

    // 找经验球
    let bestOrb = null, bdOrb = 460 * 460;
    for (const o of g.xpOrbs) {
      const d = (o.x - s.x) ** 2 + (o.y - s.y) ** 2;
      if (d < bdOrb) { bdOrb = d; bestOrb = o; }
    }
    if (bestOrb) { tx = bestOrb.x; ty = bestOrb.y; }
    // 找道具（未满包）
    if (p.items.length < CONFIG.items.maxCarry) {
      let bi = null, bdi = 420 * 420;
      for (const n of g.itemNodes) {
        if (n.taken) continue;
        const d = (n.x - s.x) ** 2 + (n.y - s.y) ** 2;
        if (d < bdi) { bdi = d; bi = n; }
      }
      if (bi) { tx = bi.x; ty = bi.y; }
    }
    // 主动找鱼：两人都要开火输出（不做乘客），血线太低时优先保命/找补
    const hpK = s.hp / Math.max(1, s.maxHp);
    if (hpK > 0.34) {
      let bf = null, bfd = 360 * 360;
      for (const f of g.fishSchool.fishes) {
        if (f.dead) continue;
        const d = (f.x - s.x) ** 2 + (f.y - s.y) ** 2;
        if (d < bfd) { bfd = d; bf = f; }
      }
      if (bf && (!bestOrb || bfd < bdOrb * 0.65)) { tx = bf.x; ty = bf.y; }
    }
    // 绳距/编队约束：离队友太远先收拢（否则合流站位也触发不了）
    const dp = Math.hypot(mate.ship.x - s.x, mate.ship.y - s.y);
    if (dp > 150) {
      tx = tx * 0.25 + formX * 0.75;
      ty = ty * 0.25 + formY * 0.75;
    }
    // 避鱼 / 避礁 / 避边界
    let ax = 0, ay = 0;
    for (const f of g.fishSchool.fishes) {
      if (f.dead) continue;
      const dx = s.x - f.x, dy = s.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 68 + (f.radius || 0)) { ax += dx / d; ay += dy / d; }
    }
    for (const r of m.rocks) {
      if (r.sunk) continue;
      const dx = s.x - r.x, dy = s.y - r.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < r.r + 52) { ax += (dx / d) * 1.7; ay += (dy / d) * 1.7; }
    }
    if (s.x < 130) ax += 1;
    if (s.x > m.width - 130) ax -= 1;
    if (s.y < 130) ay += 1;
    if (s.y > m.height - 130) ay -= 1;
    let dx = tx - s.x, dy = ty - s.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    dx += ax * 1.35; dy += ay * 1.35;
    const n = Math.hypot(dx, dy) || 1;
    return { dx: dx / n, dy: dy / n };
  };

  const profileBias = (p, profile) => {
    // 让两组会话的行为有区别：bait 更靠外引怪、lantern 更贴中、escort 更护球
    if (profile === 'bait' && p.id === 1) return 1.04;
    if (profile === 'escort' && p.id === 0) return 0.97;
    return 1;
  };

  const maxSteps = Math.ceil(cfg.seconds / DT) + 6000;
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  while (!g.finished && g.scene !== 'result' && g.director.time < cfg.seconds + 0.2 && stats.updates < maxSteps) {
    if (g.finished) break;
    // 升级面板：双方待选串行处理；等 gate 过后由当前面板归属方选一张（走真实点击入口）
    if (g.levelup && g.levelup.active) {
      panelFrames++;
      if (panelFrames > stats.panelMaxFrames) stats.panelMaxFrames = panelFrames;
      if (panelFrames > 900) { stats.panelStuck = true; break; }
      if (g.levelup.gate <= 0) {
        panelFrames = 0;
        const owner = g.levelup.playerId ?? 0;
        const chs = g.levelup.choices || [];
        let best = 0, br = 1e9;
        for (let i = 0; i < chs.length; i++) {
          const r = pickPriority(chs[i]);
          if (r < br) { br = r; best = i; }
        }
        const card = g.levelup.cards[best] || g.levelup.cards[0];
        if (card && g.levelup.active) {
          stats.picks[owner]++;
          stats.pickIds[owner].push(chs[best] ? (chs[best].id || chs[best].kind || '?') : '?');
          if (owner >= 0 && owner < P.length) g.input.onTap(card.x + card.w / 2, card.y + card.h / 2, true);
        }
        stats.updates++;
        continue;
      }
      g.update(DT);
      stats.updates++;
      stats.frames++;
      continue;
    }
    panelFrames = 0;
    stats.frames++;

    if (isCoop) {
      // 沉船救援：存活方贴近残骸并按住自己的救援键
      for (const p of P) {
        const mate = P[1 - p.id];
        if (p.wreck) {
          g.input.actionHeld[p.id] = false;
          g.input.channels[p.id] = { active: false, dx: 0, dy: 0, mag: 0, id: p.id, touchId: null };
          continue;
        }
        if (mate.wreck) {
          const dx = mate.ship.x - p.ship.x, dy = mate.ship.y - p.ship.y;
          const d = Math.hypot(dx, dy) || 1;
          g.input.channels[p.id] = { active: true, dx: dx / d, dy: dy / d, mag: 1, id: p.id, touchId: null };
          g.input.actionHeld[p.id] = d <= 78;
          continue;
        }
        const dir = steerOne(p, mate, cfg.profile || 'escort');
        const k = profileBias(p, cfg.profile);
        g.input.channels[p.id] = { active: true, dx: dir.dx * k, dy: dir.dy * k, mag: 1, id: p.id, touchId: null };
        g.input.actionHeld[p.id] = false;
      }
      // 技能：贴脸鱼群或低血时各自放自己的大招
      for (const p of P) {
        if (p.wreck || p.ship.hp <= 0 || !p.skill || p.skill.cd > 0) continue;
        let near = 0;
        for (const f of g.fishSchool.fishes) {
          if (f.dead) continue;
          if (Math.hypot(f.x - p.ship.x, f.y - p.ship.y) < 108) near++;
        }
        if (near >= 1 || p.ship.hp < p.ship.maxHp * 0.42) {
          if (g._castSkill(p)) stats.skillCasts[p.id]++;
        }
      }
      // 道具：低血优先修理/救生筏；背包满则用掉第一件（不占槽）
      for (const p of P) {
        if (p.wreck || p.ship.hp <= 0 || !p.items.length || p.itemCd > 0) continue;
        const low = p.ship.hp < p.ship.maxHp * (p.id === 0 ? 0.62 : 0.55);
        if (low) {
          let idx = -1;
          for (let i = 0; i < p.items.length; i++) {
            if (p.items[i] === 'repair' || p.items[i] === 'raft') { idx = i; break; }
          }
          if (idx >= 0) { g._useItem(p, idx); stats.healItems[p.id]++; }
          else if (p.items.length >= 2) { g._useItem(p, 0); stats.healItems[p.id]++; }
        } else if (p.items.length >= 2) {
          g._useItem(p, 0); stats.healItems[p.id]++;
        }
      }
      // 合流协调：两人都在场、绳内、冷却好、冲刺都就绪且附近有威胁 → 同一帧两人各自冲刺
      const aliveBoth = P1 && P2 && !P1.wreck && !P2.wreck && P1.ship.hp > 0 && P2.ship.hp > 0;
      const dist = aliveBoth ? Math.hypot(P2.ship.x - P1.ship.x, P2.ship.y - P1.ship.y) : 9999;
      let synced = false;
      if (aliveBoth && g.mode.chord && g.mode.chord.cd <= 0 && dist <= 150
        && P1.actions.dashCd <= 0 && P2.actions.dashCd <= 0) {
        const mx = (P1.ship.x + P2.ship.x) / 2, my = (P1.ship.y + P2.ship.y) / 2;
        let threat = 0;
        for (const f of g.fishSchool.fishes) {
          if (!f.dead && Math.hypot(f.x - mx, f.y - my) < 235) threat++;
        }
        for (const pr of g.fishSchool.projectiles) {
          if (Math.hypot(pr.x - mx, pr.y - my) < 320) threat += 2;
        }
        if (threat >= 1 || g.director.time - lastChordT > 7) {
          const d1 = g._tryDash(P1), d2 = g._tryDash(P2);
          if (d1 && d2) synced = true;
        }
      }
      // 各自应急冲刺（单人触发——用于证明单人冲刺不会成弦）
      for (const p of P) {
        if (!p || p.wreck || p.ship.hp <= 0 || p.actions.dashCd > 0 || synced) continue;
        const mate = P[1 - p.id];
        let nearF = 0;
        for (const f of g.fishSchool.fishes) {
          if (!f.dead && Math.hypot(f.x - p.ship.x, f.y - p.ship.y) < 86) nearF++;
        }
        const distP = Math.hypot(mate.ship.x - p.ship.x, mate.ship.y - p.ship.y);
        if (p.ship.hp < p.ship.maxHp * 0.3 || nearF >= 4) {
          if (g.mode.chord.cd > 0 || distP > 160 || p.ship.hp < p.ship.maxHp * 0.24) {
            const before = g.mode.chords;
            if (g._tryDash(p)) {
              stats.soloDashes++;
              stats.soloDashNoChord = stats.soloDashNoChord + (g.mode.chords === before ? 1 : 0);
            }
          }
        }
      }
    } else {
      // 单人对照：一根摇杆照常玩（不参与任何双人状态）
      const p = P[0];
      if (p && !p.wreck && p.ship.hp > 0) {
        const dir = steerOne(p, p, 'solo');
        g.input.channels[0] = { active: true, dx: dir.dx, dy: dir.dy, mag: 1, id: 0, touchId: null };
        if (p.skill && p.skill.cd <= 0) {
          let near = 0;
          for (const f of g.fishSchool.fishes) {
            if (!f.dead && Math.hypot(f.x - p.ship.x, f.y - p.ship.y) < 108) near++;
          }
          if (near >= 1 || p.ship.hp < p.ship.maxHp * 0.42) g._castSkill(p);
        }
        if (p.items.length && p.itemCd <= 0 && p.ship.hp < p.ship.maxHp * 0.6) {
          const idx = p.items.findIndex((k) => k === 'repair' || k === 'raft');
          if (idx >= 0) g._useItem(p, idx);
        }
        if (p.actions.dashCd <= 0 && p.ship.hp < p.ship.maxHp * 0.3) g._tryDash(p);
      }
    }

    g.update(DT);
    stats.updates++;

    // 统计位移、掉落/命中事件已在 update 内同步到 hud.onEvent
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.wreck) { lastX[i] = p.ship.x; lastY[i] = p.ship.y; continue; }
      const d = Math.hypot(p.ship.x - lastX[i], p.ship.y - lastY[i]);
      if (Number.isFinite(d) && d < 500) stats.distMoved[i] += d;
      lastX[i] = p.ship.x; lastY[i] = p.ship.y;
    }
    // 新成弦事件：记录是哪两名玩家同时冲刺、站位与时机
    if (isCoop && g.mode.chord && g.mode.chord.id > lastChordId) {
      lastChordId = g.mode.chord.id;
      lastChordT = g.director.time;
      const rec = g.mode.chordHistory[g.mode.chordHistory.length - 1] || {};
      const tm = Math.max(P1.actions.time, P2.actions.time);
      const fresh1 = P1.actions.dashAt >= 0 && tm - P1.actions.dashAt <= 0.7;
      const fresh2 = P2.actions.dashAt >= 0 && tm - P2.actions.dashAt <= 0.7;
      stats.chordMoments.push({
        id: lastChordId, t: rec.t, dist: rec.dist, gapMs: Math.round((rec.gap || 0) * 1000),
        by: rec.by ? rec.by.slice() : [],
        bothDashed: fresh1 && fresh2,
        dashDelta: [P1.actions.dashCount - lastDashCount[0], P2.actions.dashCount - lastDashCount[1]],
        mid: [Math.round((P1.ship.x + P2.ship.x) / 2), Math.round((P1.ship.y + P2.ship.y) / 2)],
      });
    }
    if (isCoop) lastDashCount = [P1.actions.dashCount, P2.actions.dashCount];
    if (stats.frames % 450 === 0) { g.render(); stats.renders++; }
  }
  // 把每次成弦的累计控鱼/挡弹（chordHistory 里的 hits/blocks）合并回触发记录
  if (isCoop && g.mode && g.mode.chordHistory) {
    const hist = g.mode.chordHistory;
    for (const cm of stats.chordMoments) {
      const h = hist.find((x) => x.id === cm.id);
      if (h) { cm.hits = h.hits; cm.blocks = h.blocks; }
    }
  }
  // 收尾：正常整局应已由超时/双沉自行结算；调试短局未到点才按当前状态强制结算
  let ended = !!(g.finished && g.scene === 'result');
  if (!ended) {
    try {
      if (cfg.seconds >= 180) g._finishRun(true); else window.__R.forceEnd(false);
      ended = !!(g.finished && g.scene === 'result');
    } catch (e) { stats.forceEndErr = String(e); }
  }
  let result = null;
  try { result = g._pending ? g._resultStats() : null; } catch (e) { stats.resultErr = String(e); }
  const out = {
    mode: cfg.mode, seed: cfg.seed, ship: cfg.ship, profile: cfg.profile,
    seconds: cfg.seconds,
    wallMs: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
    ended,
    scene: g.scene, finished: g.finished,
    time: g.director ? +g.director.time.toFixed(1) : 0,
    win: result ? !!result.win : null,
    localPlayers: g.players.length,
    players: g.players.map((p, i) => ({
      id: i, hull: p.ship.shipType, level: p.level, kills: p.kills,
      hp: Math.round(p.ship.hp), maxHp: p.ship.maxHp,
      wreck: !!p.wreck,
      damage: Math.round(stats.damage[i] || 0),
      picks: stats.picks[i] || 0, pickIds: stats.pickIds[i],
      dashes: p.actions ? p.actions.dashCount : 0,
      skillCasts: stats.skillCasts[i] || 0,
      itemsPicked: stats.itemsPicked[i] || 0,
      healItemsUsed: stats.healItems[i] || 0,
      distMoved: Math.round(stats.distMoved[i] || 0),
      weapons: { ...p.weapons },
    })),
    chords: {
      total: g.mode && g.mode.chords ? g.mode.chords : 0,
      moments: stats.chordMoments,
      history: g.mode && g.mode.chordHistory ? g.mode.chordHistory.map((h) => ({ ...h })) : [],
      soloDashes: stats.soloDashes,
      soloDashNoChord: stats.soloDashNoChord,
    },
    rescues: { count: stats.rescues, events: stats.rescueEvents },
    panels: {
      maxFrames: stats.panelMaxFrames, stuck: stats.panelStuck,
      pendingAtEnd: g.players.reduce((n, p) => n + (p.pendingLevels || 0), 0),
      activeAtEnd: !!(g.levelup && g.levelup.active),
    },
    stats: { frames: stats.frames, updates: stats.updates, renders: stats.renders, forceEndErr: stats.forceEndErr || null, resultErr: stats.resultErr || null },
    result: result ? {
      win: result.win, players: result.players ? result.players.length : null,
      coop: !!result.players, score: result.score, kills: result.kills, level: result.level,
    } : null,
  };
  return out;
}
"""

SOLO_JS = BOT_JS


def run_game(browser, base, cfg, seconds, timeout_ms=900000):
    ctx = browser.new_context(viewport=regress.VIEW)
    page = ctx.new_page()
    page.set_default_timeout(timeout_ms)
    errs = []
    page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("response", lambda r: errs.append(("http", r.status, r.url)) if r.status >= 400 else None)
    page.goto(f"{base}?seed={cfg['seed']}&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120_000)
    page.evaluate("window.__game.running = false")
    regress.install_helpers(page)
    started = time.time()
    try:
        out = page.evaluate(BOT_JS, {**cfg, "seconds": seconds})
    except Exception as e:
        out = {"evalError": str(e)}
    wall = round(time.time() - started, 2)
    fatal = ""
    try:
        fatal = page.evaluate("() => (document.getElementById('__err') || {}).textContent || ''")
    except Exception:
        pass
    out.setdefault("map", cfg.get("map"))
    out["errors"] = errs
    out["fatal"] = fatal
    out["wallSec"] = wall
    ctx.close()
    # P0 / P1 判定（脚本定义，报告里逐条列出）
    p0 = []
    p1 = []
    if out.get("evalError"):
        p0.append("evalError: " + out["evalError"][:200])
    if errs:
        p0.append("console/page/HTTP 错误: " + str(errs[:3]))
    if fatal.strip():
        p0.append("致命浮层: " + fatal[:120])
    if not out.get("ended"):
        p0.append("未走到结算页")
    if out.get("stats", {}).get("forceEndErr") or out.get("stats", {}).get("resultErr"):
        p0.append("收尾异常")
    if out.get("panels", {}).get("stuck"):
        p1.append("升级面板卡死")
    if out.get("masks"):
        p1.append(out["masks"])
    if out.get("mode") == "coop":
        players = out.get("players") or []
        if len(players) != 2:
            p0.append(f"双人局玩家数={len(players)}")
        else:
            for p in players:
                if p["kills"] <= 0:
                    p1.append(f"P{p['id']+1} 0 击杀（乘客风险）")
                if p["damage"] <= 0:
                    p1.append(f"P{p['id']+1} 0 伤害")
                if p["picks"] <= 0:
                    p1.append(f"P{p['id']+1} 0 次升级选择")
                if p["distMoved"] < 400:
                    p1.append(f"P{p['id']+1} 移动仅 {p['distMoved']}px")
                if p["dashes"] <= 0:
                    p1.append(f"P{p['id']+1} 0 次冲刺")
        cm = (out.get("chords") or {}).get("moments") or []
        if not cm:
            p1.append("整局未成弦（新机制未触发）")
        else:
            if any((not m.get("bothDashed")) or m.get("by") != [0, 1] for m in cm):
                p1.append("存在非双人同步冲刺的成弦记录")
            if not any((m.get("hits") or 0) > 0 or (m.get("blocks") or 0) > 0 for m in cm):
                p1.append("所有成弦均未控鱼/未挡弹（未产生无对方做不到的效果）")
        if out.get("panels", {}).get("activeAtEnd"):
            p1.append("结算时升级面板仍打开")
        if out.get("panels", {}).get("pendingAtEnd", 0) > 0:
            # 仅在双方都活着时算吞选择
            if not any(p["wreck"] for p in players):
                p1.append(f"结算时仍有 {out['panels']['pendingAtEnd']} 个待选升级未消费")
    if out.get("mode") == "solo":
        if (out.get("chords") or {}).get("total", 0) != 0:
            p0.append("单人局出现双人合流状态")
        if out.get("localPlayers") != 1:
            p0.append("单人局玩家数不为 1")
    out["p0"] = p0
    out["p1"] = p1
    out["verdict"] = "PASS" if not p0 and not p1 else ("P0" if p0 else "P1")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "docs/性能/P18-C4/evidence/sessions.json"))
    ap.add_argument("--seconds", type=int, default=180, help="每局时长（默认整局 180s）")
    ap.add_argument("--limit", type=int, default=0, help=">0 仅跑前 N 局（调试）")
    ap.add_argument("--no-solo", action="store_true")
    args = ap.parse_args()

    srv, base = regress.start_server()
    results = {"script": "tools/perf/p18_c4_sessions.py", "kind": "internal_scripted",
               "note": "脚本驱动两套独立输入通道的内部双人会话，不是真人；用于验证机制/兼容/无乘客，不冒充真人测试。",
               "secondsPerGame": args.seconds, "sessions": [], "solo": None}
    try:
        with regress.sync_playwright() as pw:
            browser = None
            for ch in ("msedge", "chrome", None):
                try:
                    browser = pw.chromium.launch(channel=ch, headless=True,
                                                 args=["--js-flags=--expose-gc"])
                    break
                except Exception:
                    continue
            if browser is None:
                raise RuntimeError("无法启动浏览器")
            try:
                count = 0
                for s in SESSIONS:
                    entry = {"id": s["id"], "name": s["name"], "ship": s["ship"], "games": []}
                    for i, g in enumerate(s["games"]):
                        if args.limit and count >= args.limit:
                            break
                        cfg = {"mode": "coop", "seed": g["seed"], "ship": s["ship"], "profile": g["profile"],
                               "map": g["map"], "session": s["id"], "game": i + 1}
                        print(f"[{s['id']} #{i+1}] {g['map']} seed={g['seed']} ship={s['ship']} ...", flush=True)
                        res = run_game(browser, base, cfg, args.seconds)
                        res["map"] = g["map"]
                        res["session"] = s["id"]
                        res["game"] = i + 1
                        entry["games"].append(res)
                        count += 1
                        print(f"  -> {res['verdict']} t={res.get('time')}s win={res.get('win')} "
                              f"chords={(res.get('chords') or {}).get('total')} "
                              f"kills={[p['kills'] for p in res.get('players', [])]} "
                              f"picks={[p['picks'] for p in res.get('players', [])]} "
                              f"rescues={(res.get('rescues') or {}).get('count')} "
                              f"par=({res.get('par', '-')})", flush=True)
                        if res["p0"] or res["p1"]:
                            print("     p0:", res["p0"], " p1:", res["p1"], flush=True)
                    results["sessions"].append(entry)
                    if args.limit and count >= args.limit:
                        break

                if not args.no_solo and not args.limit:
                    cfg = {"mode": "solo", "seed": "scan0", "ship": "sail", "profile": "solo",
                           "map": "lagoon", "session": "solo", "game": 1}
                    print("[solo control] lagoon seed=scan0 ship=sail ...", flush=True)
                    res = run_game(browser, base, cfg, args.seconds)
                    results["solo"] = res
                    print(f"  -> {res['verdict']} t={res.get('time')}s win={res.get('win')} "
                          f"kills={[p['kills'] for p in res.get('players', [])]}", flush=True)
                    if res["p0"] or res["p1"]:
                        print("     p0:", res["p0"], " p1:", res["p1"], flush=True)
            finally:
                browser.close()
    finally:
        try:
            srv.terminate(); srv.wait(timeout=3)
        except Exception:
            try: srv.kill()
            except Exception: pass

    # 汇总
    all_games = [gm for s in results["sessions"] for gm in s["games"]]
    results["summary"] = {
        "sessions": len(results["sessions"]),
        "games": len(all_games),
        "pass": sum(1 for g in all_games if g["verdict"] == "PASS"),
        "p0": sum(1 for g in all_games if g["p0"]),
        "p1": sum(1 for g in all_games if g["p1"]),
        "chordsTotal": sum((g.get("chords") or {}).get("total", 0) for g in all_games),
        "chordFishHits": sum(sum((m.get("hits") or 0) for m in (g.get("chords") or {}).get("moments", [])) for g in all_games),
        "chordProjectileBlocks": sum(sum((m.get("blocks") or 0) for m in (g.get("chords") or {}).get("moments", [])) for g in all_games),
        "rescues": sum((g.get("rescues") or {}).get("count", 0) for g in all_games),
        "soloVerdict": (results["solo"] or {}).get("verdict"),
        "allPass": all(g["verdict"] == "PASS" for g in all_games)
                   and (results["solo"] is None or results["solo"]["verdict"] == "PASS"),
    }
    out = pathlib.Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n" + "=" * 72)
    print(json.dumps(results["summary"], ensure_ascii=False, indent=2))
    print(f"写入: {out}")
    return 0 if results["summary"]["allPass"] else 1


if __name__ == "__main__":
    sys.exit(main())
