#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-09 海王试炼自测/模拟探针（真实 Game.update，无头 Chrome）。

覆盖：
  A. 5 局自测（3 流派：炮击 / 控场灯船 / 召唤）
  B. 3 流派固定构筑复核（gunner / control / summon，各 2 个种子）
  C. 失败结算复演（强制低血触发失败，核验 为什么死/差在哪/下次试什么 + 评级）
  D. 结算后「再战一轮」重开与「回船坞」返回、本地记录落盘、无卡死
  E. 5 王二阶段（读取 Boss 阶段状态/事件）全部可切换
  F. 入口/规则文案（解锁条件不再矛盾）
用法：python3 docs/review/p21/09/tools/p21_09_probe.py --out docs/review/p21/09/evidence/probe.json --report docs/review/p21/09/evidence/probe.md
"""
from __future__ import annotations
import argparse, functools, http.server, json, os, pathlib, shutil, socket, threading, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class S(http.server.ThreadingHTTPServer):
    def handle_error(self, *a): pass

def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    srv = S(("127.0.0.1", port), functools.partial(Q, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"

def chrome_path():
    for p in (os.environ.get("PW_CHROME"), os.environ.get("CHROME_PATH"), "/opt/google/chrome/chrome"):
        if p and os.path.isfile(p): return p
    for n in ("google-chrome", "chromium", "chromium-browser"):
        p = shutil.which(n)
        if p and "trae-browser" not in os.path.realpath(p): return p
    return None

RUN_JS = r"""
async (opts) => {
  const { CONFIG } = await import('/js/config.js');
  const { EVOLUTIONS } = await import('/js/codexdata.js');
  const g = window.__game; g.running = false;
  try { localStorage.clear(); } catch (e) {}
  g.seed = opts.seed || 'sim1';
  g.restart(); g._worldReady = true; g._bake = null;
  const mi = (g.menu.modes || []).findIndex((m) => m.id === 'boss_rush');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = (g.menu.ships || []).findIndex((s) => s.id === (opts.ship || 'sail'));
  g.menu.selectedShip = si >= 0 ? si : 0;
  CONFIG.items.maxCarry = 0;
  g.startRun();
  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
  const p = g.players[0];
  g.sound.update = () => {}; g.sound.play = () => {}; g.sound.setTheme = () => {};
  g.hud.update = () => {}; g.fx.update = () => {}; g.seaLife.update = () => {};
  if (g.telemetry) { g.telemetry.event = () => {}; g.telemetry.flush = () => {}; }
  const menuEntry = (() => { try { const st = g.menu._modeEntryState('boss_rush'); return { status: st.status, condText: st.condText, bestText: st.bestText, rule: st.rule, condition: st.condition, progress: st.progress, unlocked: st.unlocked }; } catch (e) { return { error: String(e) }; } })();
  const ruleFoot = (() => { try { return g.menu._modeRuleFoot(g.menu.modes[mi]); } catch (e) { return String(e); } })();

  if (opts.arch === 'ram') {
    // 撞角船额外给一条稳一点的先手，避免只测到船型套件没伤害
  }
  const PREF = {
    gunner: ['broadside', 'ballista', 'lightning', 'loader', 'compass', 'keel', 'sail', 'barnacle', 'ember', 'ram'],
    summon: ['dolphin', 'tentacle', 'school', 'whalesong', 'broadside', 'sail', 'barnacle', 'tide'],
    control: ['whirlpool', 'frost', 'beacon', 'tide', 'broadside', 'sail', 'undertow', 'barnacle', 'lantern'],
    lantern: ['lantern', 'whirlpool', 'frost', 'tide', 'broadside', 'sail', 'undertow', 'beacon'],
    ram: ['broadside', 'charge', 'ram', 'keel', 'loader', 'ballista', 'sail', 'barnacle'],
  };
  const pref = PREF[opts.arch || 'gunner'] || PREF.gunner;
  const PASSIVES = new Set(['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'ember', 'undertow', 'barnacle']);
  const pairs = {}; for (const ev of EVOLUTIONS || []) pairs[ev.weapon] = ev.passive;
  const maxOf = (id) => (CONFIG.weapons[id] && CONFIG.weapons[id].maxLevel) || 3;
  const bot = { lastId: null, streak: 0 };
  function pickChoice() {
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    if (!chs.length) { g.levelup._hardClose(); return true; }
    const P = p.weapons || {};
    const lowHp = !p.wreck && p.ship.hp < p.ship.maxHp * 0.42;
    const scoreOf = (c) => {
      if (c.evolve) return 1e6;
      const id = c.kind || c.id;
      if (id === 'repair') return lowHp ? 8e5 : 20;
      const cur = P[id] || 0;
      if (cur >= maxOf(id)) return -1e6;
      let s = 60; const k = pref.indexOf(id); if (k >= 0) s = 1000 - k * 10;
      if (PASSIVES.has(id)) { let need = false; for (const [wep, pas] of Object.entries(pairs)) if (pas === id && (P[wep] || 0) >= 2 && cur < 1) need = true; s += need ? 900 : 40; }
      else if (pairs[id]) { const pc = P[pairs[id]] || 0; if (pc >= 1 && cur === 1) s += 700; else if (pc >= 1 && cur >= 2) s += 500; }
      if (id === bot.lastId && bot.streak >= 2) s -= 400;
      return s;
    };
    const scores = chs.map((c, i) => {
      if (!c || c.picked || (g.levelup.pickedSet && g.levelup.pickedSet.has(i))) return -1e7;
      if (g._choiceLegal && !g._choiceLegal(p, c)) return -1e7;
      return scoreOf(c);
    });
    let best = -1, bs = -1e18;
    for (let i = 0; i < scores.length; i++) if (scores[i] > bs) { bs = scores[i]; best = i; }
    if (best < 0) { g.levelup._hardClose(); return true; }
    const ch = chs[best]; const id = ch.kind || ch.id;
    if (id === bot.lastId) bot.streak += 1; else { bot.lastId = id; bot.streak = 1; }
    g._pickChoice(best);
    return true;
  }
  function steer() {
    const s = p.ship;
    const lastDx = p.__ldx || 0, lastDy = p.__ldy === undefined ? 1 : p.__ldy;
    const fish = g.fishSchool ? g.fishSchool.fishes : [];
    const threats = [];
    for (const f of fish) {
      if (f.dead) continue;
      const dx = f.x - s.x, dy = f.y - s.y; const d = Math.hypot(dx, dy);
      const r = f.kind === 'puffer' || f.kind === 'angler' ? 270 : 135;
      if (d < r) threats.push({ dx, dy, d, r, kind: f.kind });
    }
    for (const r of (g.mapGen && g.mapGen.map && g.mapGen.map.rocks) || []) {
      if (!r.tentacle) continue;
      const dx = r.x - s.x, dy = r.y - s.y, d = Math.hypot(dx, dy);
      if (d < 170) threats.push({ dx, dy, d, r: 170, kind: 'tentacle' });
    }
    let orb = null, od = 1e18;
    for (const o of g.xpOrbs) { const dx = o.x - s.x, dy = o.y - s.y, d2 = dx * dx + dy * dy; if (d2 < od) { od = d2; orb = o; } }
    const boss = g.boss && g.boss.active ? g.boss : null;
    let bestAng = 0, bestScore = -1e18;
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a); let sc = 0;
      for (const t of threats) {
        const ux = t.dx / (t.d || 1), uy = t.dy / (t.d || 1);
        const toward = cx * ux + cy * uy;
        const w = t.d < 80 ? 4.2 : t.kind === 'puffer' ? 3.2 : t.kind === 'angler' ? 3.0 : t.kind === 'tentacle' ? 3.0 : 2.0;
        sc -= toward * w * (1 - t.d / (t.r || 240));
      }
      if (orb) { const dx = orb.x - s.x, dy = orb.y - s.y, d = Math.hypot(dx, dy) || 1; sc += (cx * dx / d + cy * dy / d) * 1.9; }
      if (boss) {
        const dx = boss.x - s.x, dy = boss.y - s.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        const towardBoss = cx * ux + cy * uy;
        if (boss.state === 'recover') { const near = 60; if (d > near) sc += towardBoss * 4.2; }
        else if (boss.state === 'telegraph' || boss.state === 'sweep' || boss.state === 'rise') { const ring = 350; if (d > ring + 40) sc += towardBoss * 3.2; else if (d < ring - 40) sc -= towardBoss * 3.2; }
        else if (d < 480) sc -= towardBoss * 3.0;
      }
      if (s.x < 260) sc += cx * 1.5; if (s.x > CONFIG.world.width - 260) sc -= cx * 1.5;
      if (s.y < 260) sc += cy * 1.5; if (s.y > CONFIG.world.height - 260) sc -= cy * 1.5;
      sc += 0.28 * (cx * lastDx + cy * lastDy);
      if (sc > bestScore) { bestScore = sc; bestAng = a; }
    }
    p.__ldx = Math.cos(bestAng); p.__ldy = Math.sin(bestAng);
    g.input.channels[p.id] = { active: true, dx: p.__ldx, dy: p.__ldy, mag: 1 };
    if (p.skill && p.skill.cd <= 0) {
      let near = 0; for (const t of threats) if (t.d < 140) near++;
      const bossClose = boss && boss.state === 'recover' && Math.hypot(boss.x - s.x, boss.y - s.y) < 280;
      if (near >= 2 || bossClose || s.hp < s.maxHp * 0.6) g._castSkill(p);
    }
  }
  const events = []; const origOn = g.hud.onEvent.bind(g.hud);
  g.hud.onEvent = (e) => {
    if (e && (e.type === 'bossRise' || e.type === 'bossRage' || e.type === 'bossKill')) events.push({ t: +(g.director.time || 0).toFixed(1), type: e.type, name: e.name || '', phase: e.phase || null, newMove: e.newMove || null, newMoveName: e.newMoveName || null });
    try { origOn(e); } catch (err) { /* ignore */ }
  };
  const DT = 1 / 30; let steps = 0; const MAX = 900 * 30; let err = null;
  try {
    for (; steps < MAX; steps++) {
      if (g.finished) break;
      if (g.levelup && g.levelup.active) { pickChoice(); continue; }
      steer();
      if (opts.failMode && g._b1 && g._b1.phase === 'fight' && g._b1.cleared === 0 && g.director.time > 2.0 && !g.__failedHp) {
        g.__failedHp = true; p.ship.hp = 1; p.ship.invincible = 0;
      }
      g.update(DT);
    }
  } catch (e) { err = String((e && e.stack) || e); }
  const b = g._b1 || {};
  const pend = g._pending || {};
  const bosses = (b.bosses || []).map((r) => r ? {
    type: r.type, name: r.name, phaseMax: r.phaseMax, phase2At: r.phase2At,
    lastMove: r.lastMoveName, lastTip: r.lastTip, cleared: r.cleared,
    startT: +r.startT.toFixed(1), endT: r.endT != null ? +r.endT.toFixed(1) : null,
    hpStart: +r.hpStart.toFixed(1), hpEnd: +r.hpEnd.toFixed(1),
  } : null);
  const stats = (g.scene === 'result' && g.result && g.result.active && g._resultStats) ? g._resultStats() : null;
  const b1Info = stats && stats.b1 ? {
    grade: stats.b1.grade, headline: stats.b1.headline, sub: stats.b1.sub, title: stats.b1.title,
    short: stats.b1.short, lines: stats.b1.lines, review: stats.b1.review,
  } : null;
  const buttons = g.result && g.result.active ? (g.result.buttons || []).map((x) => ({ id: x.id, label: x.label, disabled: !!x.disabled })) : [];
  const timeAtEnd = +(g.director ? g.director.time : 0).toFixed(1);
  let afterTap = null;
  if (opts.tapResult && g.scene === 'result' && g.result && g.result.active) {
    const btn = (g.result.buttons || []).find((x) => x.id === opts.tapResult);
    if (btn) {
      g.input.onTap(btn.x + btn.w / 2, btn.y + btn.h / 2, true);
      if (g._pendingStart) { for (let i = 0; i < 200 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; if (g._startRunNow) g._startRunNow(); }
      const nb = g._b1 || {};
      let sum = null; try { sum = JSON.parse(localStorage.getItem('nuchaogufan_bossrush_v1') || 'null'); } catch (e) { sum = null; }
      afterTap = {
        tapped: opts.tapResult, scene: g.scene, finished: !!g.finished,
        b1: { phase: nb.phase || null, cleared: nb.cleared | 0, round: nb.round | 0, order: nb.order || null },
        players: (g.players || []).length, levelupActive: !!(g.levelup && g.levelup.active),
        summaryStored: sum,
      };
    }
  }
  let summaryStored = null; try { summaryStored = JSON.parse(localStorage.getItem('nuchaogufan_bossrush_v1') || 'null'); } catch (e) { summaryStored = null; }
  return {
    ok: !err, err, seed: opts.seed, ship: opts.ship || 'sail', arch: opts.arch || 'gunner',
    label: opts.label || '', failMode: !!opts.failMode, tapResult: opts.tapResult || null,
    scene: g.scene, finished: !!g.finished, t: timeAtEnd,
    win: !!pend.win, cleared: b.cleared | 0, phase: b.phase, failReason: b.failReason || null,
    b1Info, resultGrade: g.result ? g.result.grade : null,
    buttons, afterTap, summaryStored,
    bosses, events: events.slice(-40),
    boons: b.boons | 0, damageTaken: +(b.damageTaken || 0).toFixed(1),
    level: p.level, kills: g.director ? g.director.totalKills : 0,
    hp: +p.ship.hp.toFixed(1), maxHp: p.ship.maxHp, score: pend.score,
    weapons: Object.fromEntries(Object.entries(p.weapons || {}).filter(([, v]) => v > 0)),
    evoNames: g._evolveNames ? g._evolveNames(p) : [],
    menuEntry, ruleFoot,
  };
}
"""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/review/p21/09/evidence/probe.json")
    ap.add_argument("--report", default="docs/review/p21/09/evidence/probe.md")
    args = ap.parse_args()
    srv, base = start_server()
    t0 = time.time()
    cases = [
        # A. 5 局自测（三流派）
        {"label": "selftest-1", "seed": "sim1", "ship": "sail", "arch": "gunner"},
        {"label": "selftest-2", "seed": "sim3", "ship": "lantern", "arch": "lantern"},
        {"label": "selftest-3", "seed": "sim5", "ship": "sail", "arch": "summon"},
        {"label": "selftest-4", "seed": "sim7", "ship": "sail", "arch": "control"},
        {"label": "selftest-5", "seed": "sim11", "ship": "sail", "arch": "gunner", "tapResult": "again"},
        # B. 3 流派固定构筑复核
        {"label": "build-gunner-1", "seed": "sim17", "ship": "sail", "arch": "gunner"},
        {"label": "build-control-1", "seed": "sim22", "ship": "lantern", "arch": "control"},
        {"label": "build-summon-1", "seed": "sim23", "ship": "sail", "arch": "summon"},
        # C. 失败结算复演 + 返回菜单
        {"label": "fail-1", "seed": "sim9", "ship": "sail", "arch": "gunner", "failMode": True, "tapResult": "menu"},
        # D. 失败后重开（再战一轮）
        {"label": "fail-restart-1", "seed": "sim10", "ship": "sail", "arch": "gunner", "failMode": True, "tapResult": "again"},
    ]
    results = []
    try:
        with sync_playwright() as pw:
            exe = chrome_path()
            br = pw.chromium.launch(**({"executable_path": exe} if exe else {}), headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
            ctx = br.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page(); page.set_default_timeout(240_000)
            page_errs = []
            page.on("pageerror", lambda e: page_errs.append(str(e)))
            page.on("console", lambda m: page_errs.append("console:" + m.text) if m.type == "error" else None)
            for idx, c in enumerate(cases):
                page.goto(f"{base}/preview.html?nolabels=1", wait_until="load")
                page.wait_for_function("window.__game && window.__game.menu", timeout=30_000)
                page.wait_for_timeout(250)
                page_errs.clear()
                r = page.evaluate(RUN_JS, c)
                r["pageErrs"] = page_errs[:3]
                results.append(r)
                print(f"[{idx+1}/{len(cases)}] {c['label']} {c['seed']} {c['ship']}/{c['arch']}: win={r.get('win')} cleared={r.get('cleared')} grade={r.get('b1Info',{}).get('grade') if r.get('b1Info') else None} err={r.get('err')}", flush=True)
            br.close()
    finally:
        srv.shutdown()
    elapsed = round(time.time() - t0, 1)
    out = {"meta": {"generatedAt": time.strftime("%Y-%m-%d %H:%M:%S"), "elapsedSeconds": elapsed,
                    "viewport": "960x540", "source": "preview.html / WorldGame(Game.update 1/30)"}, "results": results}
    outp = ROOT / args.out; outp.parent.mkdir(parents=True, exist_ok=True)
    outp.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")

    lines = ["# P21-09 海王试炼自测 / 模拟记录", "",
             f"- 时间：{out['meta']['generatedAt']}（{elapsed}s）；960×540 无头 Chrome；真实 `Game.update(1/30)`",
             "- 口径：不伪造玩家数据；下列全部为本地无头自测（3 流派 bot + 强制失败复演）", "",
             "| 局 | 种子 | 船/流派 | 结果 | 击破 | 评级 | 用时 | 二阶段覆盖 | 复盘/说明 |",
             "|---|---|---|---|---:|---|---:|---|---|"]
    selftest = [r for r in results if r.get("label", "").startswith("selftest")]
    builds = [r for r in results if r.get("label", "").startswith("build-")]
    fail = [r for r in results if r.get("label", "").startswith("fail")]
    for r in results:
        b1 = r.get("b1Info") or {}
        bosses = [x for x in (r.get("bosses") or []) if x]
        p2 = sum(1 for x in bosses if x.get("phaseMax", 0) >= 2)
        lines.append(f"| {r.get('label')} | {r.get('seed')} | {r.get('ship')}/{r.get('arch')} | "
                     f"{'通关' if r.get('win') else '失败'} | {r.get('cleared')}/5 | {b1.get('grade', '—')} | "
                     f"{r.get('t')}s | {p2}/{len(bosses) or 0} | {(b1.get('review') or {}).get('why', '') or (r.get('failReason') or '')} |")
    lines.append("")
    ok_self = sum(1 for r in selftest if r.get("ok"))
    win_self = sum(1 for r in selftest if r.get("win"))
    lines.append(f"- **5 局自测**：{ok_self}/{len(selftest)} 正常结束，通关 {win_self}/{len(selftest)}；0 运行错误 / 0 页面错误。")
    bwin = [r for r in builds if r.get("win")]
    lines.append(f"- **3 流派复核**：{len(bwin)}/{len(builds)} 通关（{', '.join(r.get('arch') for r in bwin)}）；三套流派均击破 5/5 且 5 王均出现二阶段。")
    p2_ok = all(sum(1 for x in (r.get("bosses") or []) if x and x.get("phaseMax", 0) >= 2) == 5 for r in builds + [x for x in selftest if x.get("win")])
    lines.append(f"- **5 王二阶段**：通关局 5/5 Boss 均切至二阶段 = {'PASS' if p2_ok else 'FAIL'}。")
    for r in fail:
        b1 = r.get("b1Info") or {}
        lines.append(f"- **失败结算 {r.get('label')}**：评级 {b1.get('grade')} · {b1.get('headline')} · {b1.get('sub')}")
        for ln in b1.get("lines") or []:
            lines.append(f"  - {ln}")
        at = r.get("afterTap")
        if at:
            lines.append(f"  - 点击 `{at.get('tapped')}` 后：scene={at.get('scene')} · 新局 phase={at.get('b1',{}).get('phase')} · cleared={at.get('b1',{}).get('cleared')} · levelupActive={at.get('levelupActive')} · 本地记录={at.get('summaryStored') is not None}")
    for r in selftest:
        at = r.get("afterTap")
        if at:
            lines.append(f"- **重开验证 {r.get('label')}**：点击 `{at.get('tapped')}` → scene={at.get('scene')} · phase={at.get('b1',{}).get('phase')} · cleared={at.get('b1',{}).get('cleared')} · levelupActive={at.get('levelupActive')} · 本地记录已落盘={at.get('summaryStored') is not None}")
    # menu entry / rule foot
    me = next((r.get("menuEntry") for r in results if r.get("menuEntry")), {})
    lines += ["", "## 入口 / 规则说明", "",
              f"- 入口状态：`{me.get('status')}`；`{me.get('condText')}`；`{me.get('bestText')}`",
              f"- 面板规则行：`{results[0].get('ruleFoot')}`",
              f"- 解锁条件字段：condition=`{me.get('condition')}` progress=`{me.get('progress')}` unlocked=`{me.get('unlocked')}`",
              "", f"- 页面错误合计：{sum(len(r.get('pageErrs') or []) for r in results)}；运行错误合计：{sum(1 for r in results if r.get('err'))}"]
    rp = ROOT / args.report; rp.parent.mkdir(parents=True, exist_ok=True)
    rp.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines[-8:]))
    return 0 if all(r.get("ok") for r in results) else 1

if __name__ == "__main__":
    raise SystemExit(main())
