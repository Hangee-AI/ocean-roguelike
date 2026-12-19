#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-07 验收证据采集：5 Boss 二阶段阈值/击杀/团灭/轻/重伤/BossRush 复用 + 5 张阶段截图。

输出 docs/review/p21/07/：
  - boss_kill_records.json
  - SUMMARY.md
  - phase2_{reef,ice,village,graveyard,trench}.png
全部为浏览器无头模拟（真实 js/biomeBoss.js / js/content.js / js/bossPhase2.js），非真机、非手编。
"""
from __future__ import annotations

import functools
import http.server
import json
import pathlib
import socket
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "review" / "p21" / "07"
TYPES = ["reef", "ice", "village", "graveyard", "trench"]
BIOME_SEEDS = {"reef": "scan0", "ice": "scan29", "village": "scan2", "graveyard": "scan1", "trench": "scan11"}
BIOME_LABEL = {"reef": "珊瑚礁湖", "ice": "冰裂海峡", "village": "渔村浅滩", "graveyard": "沉船墓场", "trench": "深渊裂谷"}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


SIM_JS = r"""async () => {
  const { BiomeBoss } = await import('/js/biomeBoss.js');
  const { BIOME_BOSSES } = await import('/js/content.js');
  const { BOSS_PHASE2 } = await import('/js/bossPhase2.js');
  const types = ['reef', 'ice', 'village', 'graveyard', 'trench'];
  const mkRand = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  const makeMap = () => {
    const cx = 700, cy = 550;
    return {
      width: 1400, height: 1100, center: { x: cx, y: cy }, rocks: [],
      fx: {
        floes: [],
        huts: [{ x: cx + 260, y: cy + 120, scale: 1, burning: 0, burnt: false },
               { x: cx - 240, y: cy + 140, scale: 1, burning: 0, burnt: false },
               { x: cx + 120, y: cy - 260, scale: 1, burning: 0, burnt: false }],
        wrecks: [{ x: cx + 230, y: cy + 60, r: 58, salvaged: false },
                 { x: cx - 230, y: cy - 80, r: 58, salvaged: false }],
        trench: { x: cx, y: cy, r1: 320 },
      },
      trench: { x: cx, y: cy, r1: 320 },
    };
  };
  const runSim = (type, mode, opts = {}) => {
    const m = makeMap();
    const initWrecks = m.fx.wrecks.map((w) => ({ x: w.x, y: w.y }));
    const boss = new BiomeBoss(m, mkRand(opts.seed || 7), type, { trial: !!opts.trial });
    boss.spawn({ x: 700, y: 550 });
    if (opts.preHp) boss.hp = boss.maxHp * opts.preHp;
    const ship = { x: 850, y: 550, hp: opts.shipHp || 116, maxHp: 116, radius: 20,
                   vx: 0, vy: 0, playerId: 0, invincible: 0, wreck: false };
    const events = [];
    const trace = [];
    const seen = { moves1: [], moves2: [], rageHp: null, rageEvent: null, telegraphs: 0,
                   sweeps: 0, kills: 0, hits: 0, recovers: 0, maxRecover: 0, killLine: '' };
    let lastState = '', t = 0, phaseTriggered = false;
    const dt = 1 / 30;
    const safeSpot = () => {
      const a = (boss.aim || 0) + Math.PI * 0.5;
      return { x: boss.x + Math.cos(a) * 410, y: boss.y + Math.sin(a) * 410 };
    };
    const near = (off) => ({ x: boss.x + off, y: boss.y });
    for (let step = 0; step < 150 * 30; step++) {
      if (boss.killed || boss.done || ship.hp <= 0) break;
      const st = boss.state;
      if (mode === 'wipe') {
        if (st === 'recover' && boss.tide) {
          const dx = ship.x - boss.x, dy = ship.y - boss.y, dd = Math.hypot(dx, dy) || 1;
          ship.x = boss.x + (dx / dd) * 300; ship.y = boss.y + (dy / dd) * 300;
        } else if (st === 'telegraph') {
          const tracking = boss._tracksAim && boss._tracksAim() && boss.archetype !== 'glacier';
          if (tracking) {
            const total = Math.max(0.01, boss.telegraphDur || 1);
            if (boss.timer <= total * 0.42) {
              const dx = ship.x - boss.x, dy = ship.y - boss.y, dd = Math.hypot(dx, dy) || 1;
              ship.x = boss.x + (dx / dd) * 150; ship.y = boss.y + (dy / dd) * 150;
            }
          }
        }
      } else if (st === 'recover') {
        const close = (mode === 'heavy' ? boss.timer <= 0.95 : true) || opts.trial;
        const p = close ? near(35) : safeSpot();
        ship.x = p.x; ship.y = p.y;
      } else if (st === 'strike' && mode !== 'light') {
        // 重型样本：出招瞬间不跟着 BOSS 平移
      } else {
        const dodge = mode === 'light' || opts.trial || (mode === 'heavy' && ship.hp <= ship.maxHp * 0.32);
        if (dodge) {
          let locked = true;
          if (boss._tracksAim && boss._tracksAim() && boss.archetype !== 'glacier') {
            const total = Math.max(0.01, boss.telegraphDur || 1);
            locked = st === 'strike' || boss.timer <= total * 0.42;
          }
          if (locked) { const sp = safeSpot(); ship.x = sp.x; ship.y = sp.y; }
          else { const p = near(150); ship.x = p.x; ship.y = p.y; }
        } else { const p = near(150); ship.x = p.x; ship.y = p.y; }
      }
      ship.vx = 0; ship.vy = 0;
      events.length = 0;
      boss.update(dt, [ship], events, 0, { x: 700, y: 550 });
      t += dt;
      for (const e of events) {
        if (e.type === 'bossTelegraph') {
          seen.telegraphs++;
          const arr = boss.tide ? seen.moves2 : seen.moves1;
          if (!arr.includes(e.move)) arr.push(e.move);
          if (trace.length < 60) trace.push({ t: +t.toFixed(2), type: 'bossTelegraph', move: e.move, telegraph: e.telegraph, phase: boss.tide ? 2 : 1 });
        }
        if (e.type === 'bossSweep') seen.sweeps++;
        if (e.type === 'bossRage' && !phaseTriggered) {
          phaseTriggered = true;
          seen.rageHp = +(boss.hp / boss.maxHp).toFixed(3);
          seen.rageEvent = { phase: e.phase, phaseName: e.phaseName, tide: e.tide,
            moves: e.ruleSignal && e.ruleSignal.added, phase2: e.phase2 || null, cue: e.cue };
          trace.push({ t: +t.toFixed(2), type: 'bossRage', phase: e.phase, phaseName: e.phaseName,
                       rageHp: seen.rageHp, ruleSignal: e.ruleSignal, phase2: e.phase2 });
        }
        if (e.type === 'shipHit') {
          seen.hits++;
          trace.push({ t: +t.toFixed(2), type: 'shipHit', damage: e.damage, move: e.bossMove, source: e.source });
        }
        if (e.type === 'bossKill') {
          seen.kills++;
          seen.killLine = e.killLine || '';
          trace.push({ t: +t.toFixed(2), type: 'bossKill', score: e.score, relics: e.relics, killLine: e.killLine });
        }
      }
      if (boss.state === 'recover' && lastState !== 'recover') {
        seen.recovers++;
        seen.maxRecover = Math.max(seen.maxRecover, +(boss.timer).toFixed(2));
        if (trace.length < 60) trace.push({ t: +t.toFixed(2), type: 'recover', timer: +boss.timer.toFixed(2), tide: !!boss.tide });
      }
      lastState = boss.state;
    }
    const wreckMoved = m.fx.wrecks.some((w, i) => initWrecks[i] && (Math.abs(w.x - initWrecks[i].x) > 2 || Math.abs(w.y - initWrecks[i].y) > 2));
    return {
      type, mode, trial: !!opts.trial, killed: boss.killed, done: boss.done,
      duration: +t.toFixed(2), shipHp: +ship.hp.toFixed(1), shipMaxHp: 116, startHp: opts.shipHp || 116,
      bossHp: Math.round(boss.hp), bossMaxHp: boss.maxHp, phase: boss.tide ? 2 : 1,
      seen,
      remnants: {
        rocks: m.rocks.length, floes: m.fx.floes.length,
        hutsBurning: m.fx.huts.filter((h) => h.burning > 0).length,
        hutsBurnt: m.fx.huts.filter((h) => h.burnt).length, wreckMoved,
        wrecks: m.fx.wrecks.map((w) => ({ x: +w.x.toFixed(1), y: +w.y.toFixed(1) })),
        huts: m.fx.huts.map((h) => ({ x: h.x, y: h.y, burning: +(h.burning || 0).toFixed(1), burnt: !!h.burnt })),
      },
      trace: trace.slice(0, 40),
    };
  };
  // 珊瑚柱挡礁刺对照
  const m = makeMap();
  const rb = new BiomeBoss(m, mkRand(3), 'reef', { trial: false });
  rb.spawn({ x: 700, y: 550 });
  rb.x = 700; rb.y = 550; rb.aim = 0; rb.attack = 'sector'; rb.tide = false;
  const sh = { x: 850, y: 550, hp: 100, maxHp: 100, radius: 20, vx: 0, vy: 0, playerId: 0, invincible: 0, wreck: false };
  const ev1 = []; rb._events = ev1; rb._sectorStrike('sector', ev1, [sh]);
  const hpNo = sh.hp; sh.hp = 100;
  m.rocks.push({ x: 780, y: 550, r: 30, kind: 'reef', coral: true, bossTemp: true, sunk: false });
  const ev2 = []; rb._events = ev2; rb._sectorStrike('sector', ev2, [sh]);
  const hpPillar = sh.hp;

  const meta = {};
  for (const ty of types) {
    const p2 = BOSS_PHASE2[ty], d = BIOME_BOSSES[ty];
    meta[ty] = { threshold: p2.threshold, enrageAt: d.enrageAt, tideMove: d.tideMove,
      moveSeq: p2.moveSeq, baseSeq: d.patternSeq, name: p2.phaseName, line: p2.line,
      changes: p2.changes, weakpoint: p2.weakpoint, playerMechanic: p2.playerMechanic, counter: p2.counter };
  }
  const sims = {};
  for (const ty of types) {
    sims[ty] = {};
    for (const [mode, tag] of [['light', 'kill_light'], ['heavy', 'kill_heavy']]) {
      sims[ty][tag] = runSim(ty, mode, mode === 'heavy' ? { seed: 12, shipHp: 55 } : { seed: 11 });
    }
    sims[ty].wipe = runSim(ty, 'wipe', { seed: 13, shipHp: 10, preHp: BOSS_PHASE2[ty].threshold + 0.015 });
    sims[ty].rush = runSim(ty, 'light', { seed: 14, trial: true });
  }
  return { meta, sims, pillar: { hpNo, hpPillar } };
}"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    try:
        with sync_playwright() as pw:
            browser = None
            for channel in ("chrome", "msedge", None):
                try:
                    browser = pw.chromium.launch(channel=channel, headless=True)
                    break
                except Exception:
                    continue
            if browser is None:
                raise RuntimeError("no browser")
            ctx = browser.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page()
            page.set_default_timeout(180_000)
            page.goto(base + "/tools/sim/harness.html", wait_until="load")
            page.wait_for_function("window.__sim && window.__sim.version")
            page.evaluate("window.__sim.boot()")
            data = page.evaluate(SIM_JS)
            ctx.close()

            # 阶段截图：实际 preview 渲染，逐 BOSS 进入二阶段并展示二阶段新招前摇
            for ty in TYPES:
                c2 = browser.new_context(viewport={"width": 960, "height": 540})
                pv = c2.new_page()
                pv.goto(f"{base}/preview.html?seed={BIOME_SEEDS[ty]}", wait_until="load")
                pv.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
                pv.evaluate(r"""(ty) => {
                  const g = __game; g.running = false;
                  if (g.scene !== 'menu') g._toMenu();
                  g.menu.showCodex = false; g.startRun();
                  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
                  g._openingCard = true; g.sound.play = () => {}; g.fade = 0;
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  const fs = g.fishSchool, s = g.players[0].ship, m = g.mapGen.map;
                  fs.fishes.length = 0; fs.projectiles.length = 0; fs.zones.length = 0;
                  const c = m.center;
                  s.x = c.x; s.y = c.y; s.vx = s.vy = 0; s.hp = s.maxHp; s.invincible = 999;
                  g.director.time = 0;
                  const boss = g.boss;
                  boss.active = true; boss.done = false; boss.killed = false;
                  boss.x = s.x; boss.y = s.y; boss.spawnT = 1; boss.state = 'recover'; boss.timer = 1.6;
                  boss.enraged = false; boss.tide = false; boss._tideOpened = false;
                  boss.cyclesLeft = boss.def.cycles;
                  boss._clearTerrain(); boss._setupTerrain();
                  boss.hp = boss.maxHp * (boss.p2.threshold * 0.97);
                  boss._events = g.events;
                  boss._enrage(g.events, [s]);
                  g.update(1 / 30);
                  // 进入二阶段第一招的前摇，展示新弹幕形状/场地
                  boss._tideOpened = true;
                  boss.patternIdx = 0;
                  boss._beginTelegraph(s, g.events, [s]);
                  g.events.length = 0;
                  g.update(1 / 30);
                  boss.x = s.x; boss.y = s.y;
                  g.camera.x = s.x - g.camera.viewW / 2;
                  g.camera.y = s.y - g.camera.viewH / 2;
                  const p = g.players[0];
                  if (p.ship) { p.ship.x = s.x + 150; p.ship.y = s.y; p.ship.vx = p.ship.vy = 0; }
                  g.render();
                }""", ty)
                pv.wait_for_timeout(100)
                pv.screenshot(path=str(OUT / f"phase2_{ty}.png"))
                c2.close()
            browser.close()
    finally:
        try:
            srv.shutdown()
        except Exception:
            pass

    meta, sims = data["meta"], data["sims"]
    payload = {
        "generated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "note": "浏览器无头模拟真实 BiomeBoss.update；非真机。轻伤=全程躲招击杀；重伤=起始 55/116 吃招后存活击杀；团灭=起始 10/116 站桩吃招（残血进二阶段后被击杀）；rush=BiomeBoss trial:true 复用同一二阶段阈值。",
        "threshold_range": "50-60%",
        "meta": meta,
        "sims": sims,
        "pillar_cover": data["pillar"],
        "checks": {
            "thresholds_in_50_60": all(0.50 <= v["threshold"] <= 0.60 for v in meta.values()),
            "content_matches_phase2": all(abs(v["threshold"] - v["enrageAt"]) < 1e-9 for v in meta.values()),
            "five_distinct_move_seqs": len(set(json.dumps(v["moveSeq"]) for v in meta.values())) == 5,
            "all_light_kills": all(sims[t]["kill_light"]["killed"] for t in TYPES),
            "all_heavy_kills": all(sims[t]["kill_heavy"]["killed"] for t in TYPES),
            "all_wipe_phase2_deaths": all((not sims[t]["wipe"]["killed"]) and sims[t]["wipe"]["shipHp"] <= 0 and sims[t]["wipe"]["phase"] == 2 for t in TYPES),
            "all_rush_reuse": all(sims[t]["rush"]["killed"] and sims[t]["rush"]["phase"] == 2 for t in TYPES),
            "pillar_cover": data["pillar"]["hpNo"] < 100 and data["pillar"]["hpPillar"] == 100,
        },
    }
    (OUT / "boss_kill_records.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    lines = [
        "# P21-07 证据摘要（五 Boss 二阶段 / 击杀 / 团灭 / BossRush 复用）",
        "",
        "> 浏览器无头模拟真实 `js/biomeBoss.js`；非真机、非手编。",
        "> 轻伤=全程躲招击杀；重伤=起始 55/116 吃招后存活；团灭=起始 10/116 站桩（残血进二阶段后被击杀）；rush=`trial:true` 复用同一二阶段阈值。",
        "",
        "## 二阶段阈值与机制",
        "",
        "| Boss | 阈值(enrageAt) | 二阶段名 | 二阶段招式序列 | 机制变化 | 弱点/安全窗 | 玩家可用机制 |",
        "|---|---|---|---|---|---|---|",
    ]
    for ty in TYPES:
        v = meta[ty]
        lines.append(f"| {ty} {BIOME_LABEL[ty]} | {round(v['threshold']*100)}% ({v['enrageAt']}) | {v['name']} | "
                     f"{' → '.join(v['moveSeq'])} | {'；'.join(v['changes'])} | {v['weakpoint']} | {v['playerMechanic']} |")
    lines += [
        "",
        f"珊瑚柱挡礁刺对照：无柱 shipHp {data['pillar']['hpNo']} / 有柱 shipHp {data['pillar']['hpPillar']}（应为 100）。",
        "",
        "## 击杀/团灭/复用记录",
        "",
        "| Boss | 样本 | 结果 | 用时(s) | 船体(起→终) | 二阶段触发血线 | 一阶段招式 | 二阶段招式 | 吃招次数 | 力竭窗 | 击杀事件 |",
        "|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for ty in TYPES:
        for key, label in [("kill_light", "首杀/轻伤"), ("kill_heavy", "重伤击杀"), ("wipe", "团灭"), ("rush", "BossRush复用")]:
            r = sims[ty][key]
            s = r["seen"]
            res = "击杀" if r["killed"] else ("团灭(船沉)" if r["shipHp"] <= 0 else "未结束")
            lines.append(
                f"| {ty} | {label} | {res} | {r['duration']} | {r['startHp']}→{r['shipHp']} | "
                f"{s['rageHp'] if s['rageHp'] is not None else '-'} | {', '.join(s['moves1'])} | {', '.join(s['moves2'])} | "
                f"{s['hits']} | {s['recovers']}次/最长{s['maxRecover']}s | {s['kills']} |")
    lines += [
        "",
        "检查汇总：",
        "",
        "```json",
        json.dumps(payload["checks"], ensure_ascii=False, indent=2),
        "```",
        "",
        "## 阶段截图",
        "",
    ]
    for ty in TYPES:
        lines.append(f"- `phase2_{ty}.png`：{BIOME_LABEL[ty]} 二阶段新招前摇 + 弱点/场地")
    (OUT / "SUMMARY.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("wrote", OUT)
    print(json.dumps(payload["checks"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
