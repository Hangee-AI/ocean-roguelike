#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-B6R pass-2 10 局实打记录器（详细死亡/胜利过程）。

口径与 648 一致：tools/sim/harness.html + window.__sim.run（同种子、同流派、同机、同视口、
Game.update(1/30)、同 bot），额外在运行时注入只读采集包装，记录：
  - 逐秒状态快照（血量/等级/进度/进化/道具/阶段/最近威胁）
  - 每次伤害（来源、数值、帧前后血量、附近威胁、无敌/毒/电麻状态）
  - 升级选卡、进化、道具使用、大招/冲刺、横幅/事件
  - 结算原因（causeKey/cause/nextTip/时长/等级/击杀/构筑）
不注入经验/怪/随机数，不改变任何玩法判定。

用法：
  python3 docs/性能/P18-B6R/tools/play10.py \
    --games docs/性能/P18-B6R/tools/play10-games.json \
    --out docs/性能/P18-B6R/play10
"""
from __future__ import annotations

import argparse
import http.server
import json
import pathlib
import socket
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parents[4]
HARNESS = "/tools/sim/harness.html"

TRACE_JS = r"""() => {
  if (window.__traceInstall) return true;
  const T = window.__trace = null;
  const trNow = () => window.__trace;
  const tOf = (g) => +(g && g.director ? g.director.time : 0).toFixed(3);
  function nearThreats(g, p, n) {
    const s = p.ship, out = [];
    for (const f of ((g.fishSchool && g.fishSchool.fishes) || [])) {
      if (f.dead) continue;
      const dx = f.x - s.x, dy = f.y - s.y, d = Math.hypot(dx, dy);
      if (d < 360) out.push({
        kind: f.kind, affix: f.affix || null, elite: !!f.elite, d: Math.round(d),
        mode: f.mode || null, hp: +(f.hp || 0).toFixed(1),
        fuse: f.fuse != null ? +(f.fuse).toFixed(2) : null,
        x: Math.round(f.x), y: Math.round(f.y),
      });
    }
    out.sort((a, b) => a.d - b.d);
    let shark = null, boss = null;
    if (g.shark) {
      const sh = g.shark;
      const d = Math.hypot((sh.x || 0) - s.x, (sh.y || 0) - s.y);
      if (d < 500) shark = { state: sh.state || sh.phase || null, d: Math.round(d), x: Math.round(sh.x || 0), y: Math.round(sh.y || 0) };
    }
    if (g.boss && g.boss.active) {
      const b = g.boss;
      boss = { name: b.bossName || b.type || 'boss', state: b.state || null, move: b.move || b.currentMove || null,
        d: Math.round(Math.hypot((b.x || 0) - s.x, (b.y || 0) - s.y)), hp: Math.round(b.hp || 0) };
    }
    return { fishes: out.slice(0, n), shark, boss };
  }
  function snapshot(g, p, t) {
    const s = p.ship;
    const fish = (g.fishSchool && g.fishSchool.fishes) || [];
    let alive = 0, near160 = 0;
    for (const f of fish) {
      if (f.dead) continue;
      alive++;
      if (Math.hypot(f.x - s.x, f.y - s.y) < 160) near160++;
    }
    const buffs = {};
    for (const k of ['sail', 'powder', 'raft', 'cloak', 'recon', 'light', 'sonar']) {
      if (p.buffs && p.buffs[k] > 0) buffs[k] = +p.buffs[k].toFixed(1);
    }
    let boss = null;
    if (g.boss && g.boss.active) {
      const b = g.boss;
      boss = { name: b.bossName || b.type || 'boss', state: b.state || null,
        move: b.move || b.currentMove || null, hp: Math.round(b.hp || 0), maxHp: Math.round(b.maxHp || 0),
        d: Math.round(Math.hypot((b.x || 0) - s.x, (b.y || 0) - s.y)) };
    }
    const near = nearThreats(g, p, 3);
    return {
      t: +t.toFixed(2), hp: +s.hp.toFixed(1), maxHp: Math.round(s.maxHp),
      level: p.level, xp: +p.xp.toFixed(1), nextXp: p.nextXp,
      kills: g.director ? g.director.totalKills : 0,
      fishAlive: alive, fishNear160: near160,
      nearest: near.fishes, shark: near.shark, boss,
      items: [...(p.items || [])], ghost: !!p.ghost,
      buffs, poison: +(s.poison || 0).toFixed(1), shock: +(s.shock || 0).toFixed(1),
      invincible: +(s.invincible || 0).toFixed(2), airborne: +(s.airborne || 0).toFixed(2),
      usedLastStand: !!p.usedLastStand, stage: s.stage,
      evoNames: g._evolveNames ? g._evolveNames(p) : [],
      weapons: { ...(p.weapons || {}) },
      phase: g.director && g.director.phase ? g.director.phase.name : null,
      x: Math.round(s.x), y: Math.round(s.y),
    };
  }
  function ensureHud(g) {
    const tr = trNow(), h = g.hud;
    if (!tr || !h || h.__traceHud === tr) return;
    const orig = h.onEvent.bind(h);
    h.onEvent = function (e) {
      const t2 = trNow();
      if (t2 && e && e.type) {
        const t = tOf(g);
        if (e.type === 'banner') {
          t2.banners.push({ t, text: e.text || '', color: e.color || null });
        } else if (e.type === 'shipHit') {
          const p = g.players ? g.players[0] : null;
          t2.shipHits.push({
            t, source: e.source || null, kind: e.kind || null, damage: e.damage != null ? Math.round(e.damage) : null,
            eliteAffix: e.eliteAffix || null, bossMove: e.bossMove || null, bossMoveName: e.bossMoveName || null,
            hp: p && p.ship ? +p.ship.hp.toFixed(1) : null,
            near: p ? nearThreats(g, p, 4) : null,
            items: p ? [...(p.items || [])] : null,
            level: p ? p.level : null,
          });
        } else if (['causeTag', 'pufferBoom', 'eelZap', 'poison', 'eliteTell', 'bossTelegraph',
                     'bossSweep', 'bossRise', 'bossRage', 'bossKill', 'bossSummon', 'lastStand',
                     'jumpSlam', 'squadSpawn', 'item', 'evolve', 'wreck', 'bossRecover', 'camera'].includes(e.type)) {
          t2.events.push({
            t, type: e.type, source: e.source || null, text: e.text || null,
            damage: e.damage != null ? Math.round(e.damage) : null,
            eliteAffix: e.eliteAffix || null, bossMove: e.bossMove || null, playerId: e.playerId,
          });
        }
      }
      return orig(e);
    };
    h.__traceHud = tr;
  }
  window.__traceInstall = true;
  const g = window.__game;
  if (!g) return false;
  const origUpdate = g.update.bind(g);
  g.update = function (dt) {
    const tr = trNow();
    const p = g.players && g.players[0];
    if (tr) ensureHud(g);
    const hp0 = p && p.ship ? p.ship.hp : null;
    const r = origUpdate(dt);
    if (tr && p && tr.open) {
      const t = g.director ? g.director.time : 0;
      if (hp0 != null && p.ship.hp < hp0 - 0.05) {
        const delta = p.ship.hp - hp0;
        const last = tr.hpDrops.length ? tr.hpDrops[tr.hpDrops.length - 1] : null;
        const small = delta > -0.5;
        const merge = small && last && (t - last.t) < 0.7 && last.cause === p.lastCause && last.small;
        const rec = {
          t: +t.toFixed(3), from: +hp0.toFixed(2), to: +p.ship.hp.toFixed(2), delta: +delta.toFixed(2),
          small, cause: p.lastCause || null, kind: p.lastKind || null,
          summon: !!p.lastSummoned, eliteAffix: p.lastEliteAffix || null, bossMove: p.lastMoveName || null,
          invincible: +(p.ship.invincible || 0).toFixed(2), airborne: +(p.ship.airborne || 0).toFixed(2),
          poison: +(p.ship.poison || 0).toFixed(1), shock: +(p.ship.shock || 0).toFixed(1),
          level: p.level, items: [...(p.items || [])],
          near: t2Near(g, p, 4),
        };
        if (merge) {
          last.to = rec.to; last.delta = +(last.to - last.from).toFixed(2); last.count = (last.count || 1) + 1;
          last.endT = rec.t;
        } else {
          tr.hpDrops.push(rec);
        }
      }
      const sec = Math.floor(t + 1e-6);
      if (sec > tr.lastSample) {
        tr.lastSample = sec;
        tr.samples.push(snapshot(g, p, t));
      }
      // 道具拾取（p.items 变化）/ 幽灵帆记账
      const curItems = [...(p.items || [])];
      if (!tr.prevItems) tr.prevItems = [];
      if (curItems.length > tr.prevItems.length) {
        const before = tr.prevItems.slice();
        tr.prevItems = curItems;
        // 找新增项（不依赖顺序）
        for (let i = 0; i < curItems.length; i++) {
          const k = curItems[i];
          const j = before.indexOf(k);
          if (j >= 0) before.splice(j, 1);
          else tr.actions.push({ t: +t.toFixed(2), type: 'pickupItem', kind: k, itemsNow: curItems.slice() });
        }
      } else {
        tr.prevItems = curItems;
      }
      if (p.ghost && !tr.prevGhost) tr.actions.push({ t: +t.toFixed(2), type: 'pickupItem', kind: 'ghost', itemsNow: curItems.slice() });
      tr.prevGhost = !!p.ghost;
    }
    return r;
  };
  function t2Near(g, p, n) { return nearThreats(g, p, n); }
  const wrapAct = (name, fn) => {
    const orig = g[name] && g[name].bind(g);
    if (!orig) return;
    g[name] = function (...a) {
      const tr = trNow();
      const before = fn && fn.before ? fn.before(a) : null;
      const r = orig(...a);
      if (tr && tr.open) {
        try { fn && fn.after && fn.after(a, r, before, tr); } catch (e) { /* trace only */ }
      }
      return r;
    };
  };
  const p0 = () => (g.players && g.players[0]) || null;
  wrapAct('_useItem', {
    before: (a) => { const p = a[0] || p0(); const idx = a[1] | 0; return { kind: p && p.items ? p.items[idx] : null, hp: p && p.ship ? p.ship.hp : null }; },
    after: (a, r, b, tr) => {
      const p = a[0] || p0();
      tr.actions.push({ t: tOf(g), type: 'useItem', kind: b.kind, hpBefore: b.hp != null ? +b.hp.toFixed(1) : null,
        hpAfter: p && p.ship ? +p.ship.hp.toFixed(1) : null, itemsLeft: p ? [...(p.items || [])] : [] });
    },
  });
  wrapAct('_castSkill', {
    before: (a) => { const p = a[0] || p0(); return { hp: p && p.ship ? p.ship.hp : null, level: p ? p.level : null }; },
    after: (a, r, b, tr) => {
      const p = a[0] || p0();
      tr.actions.push({ t: tOf(g), type: 'castSkill', hp: b.hp != null ? +b.hp.toFixed(1) : null,
        level: b.level, near: p ? nearThreats(g, p, 4).fishes : [] });
    },
  });
  wrapAct('_tryDash', {
    before: (a) => { const p = a[0] || p0(); return { hp: p && p.ship ? p.ship.hp : null, level: p ? p.level : null }; },
    after: (a, r, b, tr) => {
      tr.actions.push({ t: tOf(g), type: 'dash', hp: b.hp != null ? +b.hp.toFixed(1) : null, level: b.level });
    },
  });
  wrapAct('_evolve', {
    before: (a) => ({ kind: a[1] || null, level: a[0] ? a[0].level : null }),
    after: (a, r, b, tr) => { tr.actions.push({ t: tOf(g), type: 'evolve', kind: b.kind, level: b.level }); },
  });
  wrapAct('_openChoices', {
    before: (a, b) => null,
    after: (a, r, b, tr) => {
      const p = a[0] || p0();
      tr.actions.push({ t: tOf(g), type: 'panel', level: p ? p.level : null, source: g._choiceSource || null });
    },
  });
  wrapAct('_pickChoice', {
    before: (a) => {
      const lv = g.levelup || {};
      const idx = a[0] | 0;
      const ch = (lv.choices || [])[idx] || null;
      return { level: (p0() || {}).level || null, chose: ch ? (ch.id || ch.kind) : null,
        title: ch ? (ch.title || null) : null, evolve: !!(ch && ch.evolve),
        offered: (lv.choices || []).map((c) => c && (c.id || c.kind)) };
    },
    after: (a, r, b, tr) => { tr.actions.push({ t: tOf(g), type: 'pick', ...b }); },
  });
  wrapAct('_dropXp', {
    before: (a) => {
      const e = a[0] || {};
      return { kind: e.kind || null, affix: e.affix || null, elite: !!e.elite || e.kind === 'elite',
        xp: e.xp || 1, x: Math.round(e.x || 0), y: Math.round(e.y || 0) };
    },
    after: (a, r, b, tr) => { tr.kills.push({ t: tOf(g), ...b }); },
  });
  wrapAct('_gainXp', {
    before: (a) => ({ level: a[0] ? a[0].level : null, amount: a[1] }),
    after: (a, r, b, tr) => {
      const p = a[0];
      if (p && b.level != null && p.level > b.level) tr.levelUps.push({ t: tOf(g), from: b.level, to: p.level, xp: b.amount });
    },
  });
  wrapAct('_finishRun', {
    before: (a) => null,
    after: (a, r, b, tr) => {
      const p = p0();
      tr.finished = {
        t: tOf(g), win: !!a[0],
        causeKey: g._pending ? g._pending.causeKey : null,
        cause: g._pending ? g._pending.cause : null,
        nextTip: g._pending ? g._pending.nextTip : null,
        duration: +(g.director ? g.director.time : 0).toFixed(2),
        level: p ? p.level : null, kills: g.director ? g.director.totalKills : 0,
        evolutions: p && g._evolvedCount ? g._evolvedCount(p) : 0,
        evoNames: p && g._evolveNames ? g._evolveNames(p) : [],
        weapons: p ? { ...(p.weapons || {}) } : {},
        items: p ? [...(p.items || [])] : [],
        bossKilled: !!g.bossKilled,
        hp: p && p.ship ? +p.ship.hp.toFixed(1) : null,
      };
    },
  });
  return true;
}"""


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server():
    while True:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        handler = __import__("functools").partial(QuietHandler, directory=str(ROOT))
        try:
            srv = QuietServer(("127.0.0.1", port), handler)
            break
        except OSError:
            continue
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--games", required=True, help="JSON: [{name, seed, arm, arch}]")
    ap.add_argument("--out", required=True)
    ap.add_argument("--width", type=int, default=960)
    ap.add_argument("--height", type=int, default=540)
    args = ap.parse_args()
    games = json.loads(pathlib.Path(args.games).read_text(encoding="utf-8"))
    outdir = pathlib.Path(args.out)
    outdir.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    from playwright.sync_api import sync_playwright
    results = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/opt/google/chrome/chrome", headless=True,
                                     args=["--no-sandbox", "--disable-dev-shm-usage"])
        ctx = browser.new_context(viewport={"width": args.width, "height": args.height})
        page = ctx.new_page()
        page.set_default_timeout(180_000)
        page.goto(base + HARNESS, wait_until="load")
        page.wait_for_function("window.__sim && window.__sim.version", timeout=30_000)
        boot = page.evaluate("window.__sim.boot()")
        if not boot.get("ok"):
            raise RuntimeError(f"boot failed: {boot}")
        page.evaluate(TRACE_JS)
        for i, gm in enumerate(games):
            name = gm.get("name") or f"game-{i+1:02d}"
            opts = {"seed": gm["seed"], "arch": gm.get("arch", "gunner"),
                    "noItems": gm.get("arm", "noitems") == "noitems"}
            page.evaluate("""(meta) => { window.__trace = {
                meta, open: true, lastSample: -1, samples: [], shipHits: [], hpDrops: [],
                banners: [], events: [], actions: [], levelUps: [], kills: [],
                finished: null, errors: []
            }; }""", {"name": name, **gm, "opts": opts})
            r = page.evaluate("(o) => window.__sim.run(o)", opts)
            tr = page.evaluate("window.__trace")
            tr["result"] = r
            tr["errors"] = (r or {}).get("errs") or []
            rec = {"name": name, "game": gm, "run": r, "trace": tr}
            results.append(rec)
            (outdir / f"{name}.json").write_text(json.dumps(rec, ensure_ascii=False), encoding="utf-8")
            fin = tr.get("finished") or {}
            print(f"[{i+1}/{len(games)}] {name} seed={gm['seed']} {gm.get('arm','noitems')}/{opts['arch']} "
                  f"win={fin.get('win')} cause={fin.get('causeKey')} dur={fin.get('duration')} "
                  f"lv={fin.get('level')} items={fin.get('items')} evo={fin.get('evoNames')}")
        browser.close()
    srv.shutdown()
    (outdir / "all.json").write_text(json.dumps(results, ensure_ascii=False), encoding="utf-8")
    print(f"wrote {outdir / 'all.json'}")


if __name__ == "__main__":
    main()
