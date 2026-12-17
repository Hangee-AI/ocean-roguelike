#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-03 节奏探针：复用 tools/sim/harness.html 的同一套 648 口径，
通过原型包装只读记录每局时间戳（升级面板/自然升级/事件/精英/进化/BOSS/结算/空档），
不改游戏代码、不改 harness 选卡/驾驶逻辑。"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import socket
import statistics
import threading
import time
import traceback

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server(repo):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    handler = functools.partial(QuietHandler, directory=str(repo))
    srv = QuietServer(("127.0.0.1", port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


PROBE_JS = r"""
async () => {
  const g0 = window.__game;
  if (!g0) return { ok: false, err: 'no game' };
  if (window.__probe && window.__probe.__installed) return { ok: true, reused: true };
  const [{ Game }, { LevelUp }, { Hud }, { RunEvents }, { BiomeBoss }] = await Promise.all([
    import('/js/game.js'), import('/js/levelup.js'), import('/js/hud.js'),
    import('/js/runEvents.js'), import('/js/biomeBoss.js'),
  ]);
  const S = {
    __installed: true, active: false,
    panels: [], picks: [], events: [], squads: [], elites: [], evolves: [], bossSpawns: [],
    bossRises: [], banners: [], firstKillT: null, firstHitT: null, zeroGapMax: 0, nearGapMax: 0, zeroGapAt: 0, nearGapAt: 0,
    _zeroStart: null, _nearStart: null, steps: 0, _lastT: 0, evacT: null,
  };
  window.__probe = S;
  const nowT = () => (g0.director ? +g0.director.time.toFixed(3) : 0);
  const wrap = (proto, name, fn) => {
    if (!proto || !proto[name] || proto[name].__p19w) return;
    const orig = proto[name];
    const w = function (...args) { return fn.call(this, orig, args); };
    w.__p19w = true;
    proto[name] = w;
  };
  // 升级面板
  wrap(LevelUp.prototype, 'open', function (orig, args) {
    const r = orig.apply(this, args);
    if (S.active) {
      const o = args[5] || {};
      S.panels.push({ t: nowT(), kind: o.kind || 'level', n: (args[0] || []).length,
        ids: (args[0] || []).map((c) => c && (c.evolve ? 'EVO:' + (c.kind || c.id) : (c.id || c.kind))) });
    }
    return r;
  });
  // 选卡（用于核对为什么没出进化）
  wrap(Game.prototype, '_pickChoice', function (orig, args) {
    const r = orig.apply(this, args);
    if (S.active) {
      try {
        const lv = g0.levelup; const ch = lv && lv.choices && !r ? lv.choices[args[0]] : null;
        // 选择成功后 choices 仍保留，记录 idx 对应卡；orig 内部已执行 markPicked 但不清空 choices
        const c = lv && lv.choices ? lv.choices[args[0]] : null;
        S.picks.push({ t: nowT(), id: c ? (c.id || c.kind) : null, evolve: !!(c && c.evolve) });
      } catch (e) { /* ignore */ }
    }
    return r;
  });
  // 威胁编队
  wrap(Game.prototype, '_spawnSquad', function (orig, args) {
    const sq = args[0] || {};
    if (S.active) {
      S.squads.push({ t: nowT(), name: sq.name || '', kind: sq.kind || '', count: sq.count || 0,
        escort: sq.escort ? sq.escort.kind : null });
    }
    return orig.apply(this, args);
  });
  // 局内随机事件
  {
    wrap(RunEvents.prototype, '_spawn', function (orig, args) {
      const plan = args[0] || {};
      if (S.active) {
        const def = (this.def || {});
        S.events.push({ t: nowT(), kind: plan.kind || '', name: (def[plan.kind] && def[plan.kind].name) || plan.kind || '' });
      }
      return orig.apply(this, args);
    });
  }
  // BOSS 上涌
  {
    wrap(BiomeBoss.prototype, 'spawn', function (orig, args) {
      if (S.active) S.bossSpawns.push({ t: nowT(), name: this.name || '', type: this.type || '' });
      return orig.apply(this, args);
    });
  }
  // HUD 事件（精英/BOSS/进化/横幅）
  wrap(Hud.prototype, 'onEvent', function (orig, args) {
    const e = args[0];
    if (S.active && e && typeof e === 'object') {
      if (e.type === 'eliteSpawn') S.elites.push({ t: nowT(), affix: e.affix || null, kind: e.kind || 'elite' });
      else if (e.type === 'bossRise') {
        if (!S.bossRises.length) S.bossRises.push({ t: nowT(), name: e.name || '', bossType: e.bossType || '' });
      } else if (e.type === 'evolve') {
        S.evolves.push({ t: nowT(), kind: e.kind || '', name: e.evoName || '', variant: e.evoVariant || 'base' });
      } else if (e.type === 'kill') {
        if (S.firstKillT == null) S.firstKillT = nowT();
      } else if (e.type === 'hit') {
        if (S.firstHitT == null) S.firstHitT = nowT();
      } else if (e.type === 'banner') {
        S.banners.push({ t: nowT(), text: e.text || '', tip: !!e.tip, tipKey: e.tipKey || null });
      }
    }
    return orig.apply(this, args);
  });
  // 每步统计空档（场上无任何可打敌人 / 玩家 760px 内无可打敌人）
  wrap(Game.prototype, 'update', function (orig, args) {
    const r = orig.apply(this, args);
    if (!S.active || this !== g0) return r;
    const t = this.director ? this.director.time : 0;
    if (this.evacuating && S.evacT == null) S.evacT = +t.toFixed(3);
    S.steps++;
    let alive = 0, near = 0;
    const ships = [];
    for (const p of (this.players || [])) if (p && !p.wreck && p.ship && p.ship.hp > 0) ships.push(p.ship);
    for (const f of ((this.fishSchool && this.fishSchool.fishes) || [])) {
      if (f.dead) continue;
      alive++;
      if (ships.length) {
        for (const s of ships) {
          const dx = f.x - s.x, dy = f.y - s.y;
          if (dx * dx + dy * dy <= 760 * 760) { near++; break; }
        }
      }
    }
    if (this.boss && this.boss.active && !this.boss.killed) alive++;
    if (this.shark && this.shark.state && this.shark.state !== 'idle') alive++;
    if (this.boss && this.boss.active && !this.boss.killed) near++;
    if (alive === 0) {
      if (S._zeroStart == null) S._zeroStart = t;
    } else if (S._zeroStart != null) {
      const g = t - S._zeroStart;
      if (g > S.zeroGapMax) { S.zeroGapMax = g; S.zeroGapAt = S._zeroStart; }
      S._zeroStart = null;
    }
    if (near === 0) {
      if (S._nearStart == null) S._nearStart = t;
    } else if (S._nearStart != null) {
      const g = t - S._nearStart;
      if (g > S.nearGapMax) { S.nearGapMax = g; S.nearGapAt = S._nearStart; }
      S._nearStart = null;
    }
    return r;
  });
  S.begin = () => {
    S.active = true;
    S.panels = []; S.picks = []; S.events = []; S.squads = []; S.elites = []; S.evolves = [];
    S.bossSpawns = []; S.bossRises = []; S.banners = []; S.firstKillT = null; S.firstHitT = null;
    S.zeroGapMax = 0; S.nearGapMax = 0; S.zeroGapAt = 0; S.nearGapAt = 0;
    S._zeroStart = null; S._nearStart = null; S.steps = 0; S.evacT = null;
    return { ok: true };
  };
  S.finish = () => {
    const g = g0;
    const dur = g.director ? +g.director.time.toFixed(3) : 0;
    if (S._zeroStart != null) { const x = dur - S._zeroStart; if (x > S.zeroGapMax) { S.zeroGapMax = x; S.zeroGapAt = S._zeroStart; } }
    if (S._nearStart != null) { const x = dur - S._nearStart; if (x > S.nearGapMax) { S.nearGapMax = x; S.nearGapAt = S._nearStart; } }
    S._zeroStart = null; S._nearStart = null;
    const marks = (g._levelMarks || []).slice();
    const panels = S.panels.slice().sort((a, b) => a.t - b.t);
    const evo = S.evolves.slice().sort((a, b) => a.t - b.t);
    const firstEvo = g._firstEvoAt == null ? (evo.length ? evo[0].t : null) : +g._firstEvoAt.toFixed(3);
    const firstEliteT = S.elites.length ? S.elites[0].t : null;
    const firstEventT = S.events.length ? S.events[0].t : null;
    const firstEliteOrEventT = [firstEliteT, firstEventT].filter((x) => x != null).sort((a, b) => a - b)[0];
    const inRange = (arr, a, b) => arr.filter((x) => x.t >= a && x.t <= b);
    const out = {
      panels, picks: S.picks, upgradeTimes: marks.map((m) => ({ t: +(+m.t).toFixed(3), lv: m.lv })),
      evolveTimes: evo, events: S.events, squads: S.squads, elites: S.elites,
      bossSpawns: S.bossSpawns, bossRises: S.bossRises, banners: S.banners, firstKillT: S.firstKillT, firstHitT: S.firstHitT,
      maxZeroEnemyGap: +S.zeroGapMax.toFixed(3), maxNoNearEnemyGap: +S.nearGapMax.toFixed(3),
      zeroGapAt: +S.zeroGapAt.toFixed(3), nearGapAt: +S.nearGapAt.toFixed(3),
      firstEvoT: firstEvo, firstEliteT, firstEventT, firstEliteOrEventT,
      panelsBefore90: inRange(panels, 0, 90).length,
      upgradesBefore90: marks.filter((m) => m.t <= 90).length,
      eventsBefore90: S.events.filter((e) => e.t <= 90).length,
      elitesBefore90: S.elites.filter((e) => e.t <= 90).length,
      squadsBefore90: S.squads.filter((e) => e.t <= 90).length,
      evolvedBefore90: firstEvo != null && firstEvo <= 90,
      panels80to110: inRange(panels, 80, 110).length,
      events80to110: inRange(S.events, 80, 110).length,
      squads80to110: inRange(S.squads, 80, 110).length,
      evacT: S.evacT,
      bossSpawnT: S.bossSpawns.length ? S.bossSpawns[0].t : null,
      bossRiseT: S.bossRises.length ? S.bossRises[0].t : null,
      finishT: dur, win: !!g.finished && !!(g._pending && g._pending.win),
      helmEvents: S.events.length + S.squads.length + S.elites.length,
      timeline: []
    };
    const tl = [];
    for (const p of panels) tl.push({ t: p.t, type: 'panel', detail: p.kind });
    for (const m of marks) tl.push({ t: +(+m.t).toFixed(3), type: 'naturalLevel', detail: 'Lv' + m.lv });
    for (const e of S.events) tl.push({ t: e.t, type: 'runEvent', detail: e.kind });
    for (const e of S.squads) tl.push({ t: e.t, type: 'squad', detail: e.name });
    for (const e of S.elites) tl.push({ t: e.t, type: 'elite', detail: e.affix || 'elite' });
    for (const e of S.evolves) tl.push({ t: e.t, type: 'evolve', detail: e.name || e.kind });
    for (const e of S.bossSpawns) tl.push({ t: e.t, type: 'bossSpawn', detail: e.name });
    tl.sort((a, b) => a.t - b.t);
    out.timeline = tl;
    S.active = false;
    return out;
  };
  return { ok: true };
}
"""


def median(vals):
    vals = [v for v in vals if v is not None]
    return round(statistics.median(vals), 2) if vals else None


def mean(vals):
    vals = [v for v in vals if v is not None]
    return round(sum(vals) / len(vals), 2) if vals else None


def build_tasks(seeds, arms, arches=None):
    archs = ["gunner", "summon", "control", "newgear"]
    tasks = []
    for i, seed in enumerate(seeds):
        arch = arches[i % len(arches)] if arches else archs[i % len(archs)]
        for arm in arms:
            tasks.append({"seed": seed, "arch": arch, "arm": arm, "noItems": arm == "noitems"})
    return tasks


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", default="probe")
    ap.add_argument("--seeds", default="1-15")
    ap.add_argument("--arms", default="items,noitems")
    ap.add_argument("--out", default="")
    ap.add_argument("--browser", default="")
    ap.add_argument("--repo", default="/workspace/repo")
    ap.add_argument("--arch", default="")
    args = ap.parse_args()
    spec = args.seeds
    seeds = []
    for part in spec.split(","):
        part = part.strip()
        if "-" in part:
            a, b = part.split("-", 1)
            seeds.extend(f"sim{i}" for i in range(int(a), int(b) + 1))
        elif part:
            seeds.append(part if not part.isdigit() else f"sim{part}")
    arms = [a.strip() for a in args.arms.split(",") if a.strip()]
    arches = [a.strip() for a in args.arch.split(",") if a.strip()] if args.arch else None
    tasks = build_tasks(seeds, arms, arches)
    out_path = pathlib.Path(args.out) if args.out else (ROOT / f"probe-{args.tag}.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    repo = pathlib.Path(args.repo)
    srv, base = start_server(repo)
    t0 = time.time()
    results = []
    browser = None
    try:
        with sync_playwright() as pw:
            cand = args.browser or ""
            exes = [cand] if cand else []
            for p in ("/usr/local/bin/google-chrome", "/usr/local/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"):
                if pathlib.Path(p).exists() and p not in exes:
                    exes.append(p)
            last_err = None
            for exe in exes:
                try:
                    browser = pw.chromium.launch(executable_path=exe, headless=True,
                                                 args=["--no-sandbox", "--disable-dev-shm-usage"])
                    break
                except Exception as e:
                    last_err = e
            if browser is None:
                browser = pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
            ctx = browser.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page()
            page.set_default_timeout(240_000)
            page.goto(f"{base}/tools/sim/harness.html", wait_until="load")
            page.wait_for_function("window.__sim && window.__sim.version", timeout=30_000)
            boot = page.evaluate("window.__sim.boot()")
            if not boot.get("ok"):
                raise RuntimeError(f"boot failed: {boot}")
            inst = page.evaluate(f"({PROBE_JS})()")
            if not inst.get("ok"):
                raise RuntimeError(f"probe install failed: {inst}")
            for i, task in enumerate(tasks):
                try:
                    page.evaluate("() => window.__probe.begin()")
                    r = page.evaluate("(opts) => window.__sim.run(opts)", task)
                    detail = page.evaluate("() => window.__probe.finish()")
                    if isinstance(r, dict):
                        r.update(detail)
                    else:
                        r = {"ok": False, "error": "bad result", "detail": detail}
                except Exception as e:
                    r = {**task, "ok": False, "error": f"{e}", "trace": traceback.format_exc()[-600:]}
                results.append(r)
            try:
                ctx.close()
                browser.close()
            except Exception:
                pass
    finally:
        srv.shutdown()
    elapsed = round(time.time() - t0, 1)
    payload = {"tag": args.tag, "tasks": tasks, "elapsedSeconds": elapsed, "results": results}
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    # summary + CSVs
    for arm in arms:
        rs = [r for r in results if r.get("arm") == arm and r.get("ok")]
        print(f"[probe] {arm}: n={len(rs)} err={sum(1 for r in results if r.get('arm')==arm and not r.get('ok'))} "
              f"firstLvMed={median([r.get('firstLevelAt') for r in rs])} firstEvoMed={median([r.get('firstEvoAt') for r in rs])} "
              f"evo90={sum(1 for r in rs if r.get('evolvedBefore90'))}/{len(rs)} "
              f"win={sum(1 for r in rs if r.get('win'))}/{len(rs)} "
              f"zeroGapMax={max([r.get('maxZeroEnemyGap') or 0 for r in rs] or [0])} "
              f"nearGapMax={max([r.get('maxNoNearEnemyGap') or 0 for r in rs] or [0])}")
    print(f"[probe] wrote {out_path} in {elapsed}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
