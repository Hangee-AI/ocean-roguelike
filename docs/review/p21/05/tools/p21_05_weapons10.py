#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-05 独立测试：10 局里三把新武器被选、被用于通关（真实 Game.update，无头 Chrome）。

每局固定焦点武器（cleaver/tether/ricochet 轮换），bot 偏好按焦点切换（含进化配套被动），
记录：是否拿到/升级/进化、战斗事件次数（证明被实际使用）、是否通关、时长与构筑。
用法：
  python3 docs/review/p21/05/tools/p21_05_weapons10.py \
    --out docs/review/p21/05/evidence/weapons10.json \
    --report docs/review/p21/05/evidence/weapons10.md
"""
from __future__ import annotations
import argparse, functools, http.server, json, os, pathlib, shutil, socket, threading, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class QuietSrv(http.server.ThreadingHTTPServer):
    def handle_error(self, *a): pass

def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    srv = QuietSrv(("127.0.0.1", port), functools.partial(Quiet, directory=str(ROOT)))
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
  const g = window.__game;
  if (!g) return { ok: false, error: 'no game' };
  g.running = false;
  try { localStorage.clear(); } catch (e) {}
  g.seed = opts.seed;
  try { g.restart(); } catch (e) { return { ok: false, error: String(e) }; }
  g._worldReady = true; g._bake = null;
  const mi = (g.menu.modes || []).findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = (g.menu.ships || []).findIndex((s) => s.id === opts.ship);
  g.menu.selectedShip = si >= 0 ? si : 0;
  CONFIG.items.maxCarry = 2;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  const p = g.players[0];
  g.sound.update = () => {}; g.sound.play = () => {}; g.sound.setTheme = () => {};
  g.hud.update = () => {}; g.fx.update = () => {}; g.seaLife.update = () => {};
  g._updateWakes = () => {}; g._updateUltRings = () => {};
  if (g.telemetry) { g.telemetry.event = () => {}; g.telemetry.flush = () => {}; }

  const counters = {};
  const origOn = g.hud.onEvent.bind(g.hud);
  g.hud.onEvent = (e) => {
    if (e && e.type) counters[e.type] = (counters[e.type] || 0) + 1;
    try { origOn(e); } catch (err) { /* 表现层不影响仿真 */ }
  };
  if (g.levelup && typeof opts.injectSeq === 'number') g.levelup._p18InjectSeq = opts.injectSeq;
  const pref = opts.pref;
  const PASSIVES = new Set(['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'ember', 'undertow', 'barnacle']);
  const pairs = {};
  for (const ev of EVOLUTIONS || []) pairs[ev.weapon] = ev.passive;
  const maxOf = (id) => (CONFIG.weapons[id] && CONFIG.weapons[id].maxLevel) || 3;
  const bot = { lastId: null, streak: 0, rerollLv: -1 };
  function pickChoice() {
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    if (!chs.length) { g.levelup._hardClose(); return true; }
    const P = p.weapons || {};
    const lvNow = (g.director && g.director.level) || p.level || 0;
    const lowHp = !p.wreck && p.ship.hp < p.ship.maxHp * 0.42;
    const scoreOf = (c) => {
      if (c.evolve) return 1e6;
      const id = c.kind || c.id;
      if (id === 'repair') return lowHp ? 8e5 : 15;
      const cur = P[id] || 0;
      if (cur >= maxOf(id)) return -1e6;
      let s = 55;
      const k = pref.indexOf(id);
      if (k >= 0) s = 1000 - k * 8;
      if (PASSIVES.has(id)) {
        let need = false;
        for (const [wep, pas] of Object.entries(pairs)) if (pas === id && (P[wep] || 0) >= 2 && cur < 1) need = true;
        s += need ? 900 : 40;
      } else if (pairs[id]) {
        const pc = P[pairs[id]] || 0;
        if (pc >= 1 && cur === 1) s += 800;
        else if (pc >= 1 && cur >= 2) s += 500;
      }
      if (id === bot.lastId && bot.streak >= 2) s -= 400;
      return s;
    };
    const scores = chs.map((c, i) => {
      if (!c || c.picked || (g.levelup.pickedSet && g.levelup.pickedSet.has(i))) return -1e7;
      if (g._choiceLegal && !g._choiceLegal(p, c)) return -1e7;
      return scoreOf(c);
    });
    const unpicked = scores.map((s, i) => (s > -1e6 ? i : -1)).filter((i) => i >= 0);
    if (!unpicked.length) { g.levelup._hardClose(); return true; }
    const allDead = scores.every((s) => s <= -1e5);
    const canReroll = g._freeReroll > 0 && g._rerollState && !g._rerollState.used
      && bot.rerollLv !== lvNow && (!g.levelup.picksRequired || g.levelup.picksLeft >= g.levelup.picksRequired);
    if (allDead && canReroll) { bot.rerollLv = lvNow; g._rerollChoices(); return true; }
    let best = unpicked[0], bs = -1e18;
    for (const i of unpicked) if (scores[i] > bs) { bs = scores[i]; best = i; }
    const ch = chs[best]; const pid = ch.kind || ch.id;
    if (pid === bot.lastId) bot.streak += 1; else { bot.lastId = pid; bot.streak = 1; }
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
    let orb = null, od = 1e18;
    for (const o of g.xpOrbs) {
      const dx = o.x - s.x, dy = o.y - s.y, d2 = dx * dx + dy * dy;
      if (d2 < od) { od = d2; orb = o; }
    }
    let item = null, idist = 1e18;
    if (p.items.length < CONFIG.items.maxCarry) {
      for (const n of g.itemNodes || []) {
        if (n.taken) continue;
        const dx = n.x - s.x, dy = n.y - s.y, d2 = dx * dx + dy * dy;
        if (d2 < idist) { idist = d2; item = n; }
      }
    }
    const boss = g.boss && g.boss.active ? g.boss : null;
    const storm = g.storm || null; const sr = storm ? g.stormRadius() : 0;
    const m = 260; let bestAng = 0, bestScore = -1e18;
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a); let sc = 0;
      for (const t of threats) {
        const ux = t.dx / (t.d || 1), uy = t.dy / (t.d || 1);
        const toward = cx * ux + cy * uy;
        const w = t.d < 80 ? 4.2 : t.kind === 'puffer' ? 3.2 : t.kind === 'angler' ? 3.0 : 2.0;
        sc -= toward * w * (1 - t.d / (t.r || 240));
      }
      if (orb) { const dx = orb.x - s.x, dy = orb.y - s.y, d = Math.hypot(dx, dy) || 1; sc += (cx * dx / d + cy * dy / d) * 1.9; }
      if (item) { const dx = item.x - s.x, dy = item.y - s.y, d = Math.hypot(dx, dy) || 1; sc += (cx * dx / d + cy * dy / d) * 0.85; }
      if (storm) { const dx = storm.cx - s.x, dy = storm.cy - s.y, d = Math.hypot(dx, dy) || 1; const w = d > sr * 0.72 ? 2.6 : 0.15; sc += (cx * dx / d + cy * dy / d) * w; }
      if (boss) {
        const dx = boss.x - s.x, dy = boss.y - s.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        const towardBoss = cx * ux + cy * uy;
        if (boss.state === 'recover') { const near = 60; if (d > near) sc += towardBoss * 4.2; }
        else if (boss.state === 'telegraph' || boss.state === 'sweep' || boss.state === 'rise') { const ring = 350; if (d > ring + 40) sc += towardBoss * 3.2; else if (d < ring - 40) sc -= towardBoss * 3.2; }
        else if (d < 480) sc -= towardBoss * 3.0;
      }
      if (s.x < m) sc += cx * 1.5; if (s.x > CONFIG.world.width - m) sc -= cx * 1.5;
      if (s.y < m) sc += cy * 1.5; if (s.y > CONFIG.world.height - m) sc -= cy * 1.5;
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
    if (p.items.length && p.itemCd <= 0) {
      const hurt = s.hp < s.maxHp * 0.82;
      const bossWindow = boss && boss.state === 'recover';
      const close = threats.some((t) => t.d < 180);
      if (bossWindow && p.items.includes('powder')) g._useItem(p, p.items.indexOf('powder'));
      else if (hurt) { const hi = p.items.findIndex((k) => k === 'repair' || k === 'raft' || k === 'ghost'); g._useItem(p, hi >= 0 ? hi : 0); }
      else if (bossWindow || close) g._useItem(p, 0);
    }
  }
  const DT = 1 / 30; let steps = 0; const MAX = 420 * 30; let err = null;
  try {
    for (; steps < MAX; steps++) {
      if (g.finished) break;
      if (g.levelup && g.levelup.active) { pickChoice(); continue; }
      steer();
      g.update(DT);
    }
  } catch (e) { err = String((e && e.stack) || e); }
  const pend = g._pending || {};
  const weapons = {};
  for (const [k, v] of Object.entries(p.weapons || {})) if (v > 0) weapons[k] = v;
  const evoNames = g._evolveNames ? g._evolveNames(p) : [];
  return {
    ok: !err, err, seed: opts.seed, ship: opts.ship, focus: opts.focus,
    picked: (weapons[opts.focus] || 0) > 0, focusLevel: weapons[opts.focus] || 0,
    evolved: evoNames.length > 0, evoNames,
    win: !!pend.win, finished: !!g.finished,
    duration: +(g.director ? g.director.time : 0).toFixed(1),
    level: p.level, kills: g.director ? g.director.totalKills : 0,
    hp: +p.ship.hp.toFixed(1), maxHp: p.ship.maxHp,
    weapons,
    events: Object.fromEntries(Object.entries(counters).filter(([k]) => ['cleaverSlash','tetherBind','tetherSlam','tetherSnap','ricochetThrow','ricochetHit','markBurst','evolve','bossKill'].includes(k))),
    steps,
  };
}
"""

CASES = [
    # seed, ship, focus, injectSeq, pref（焦点武器优先，其次进化配套与协同被动）
    ("sim1",  "ram",     "cleaver",  0, ["cleaver", "ram", "broadside", "charge", "keel", "sail", "frost", "tide", "loader"]),
    ("sim2",  "sail",    "tether",   1, ["tether", "tide", "broadside", "frost", "lightning", "whirlpool", "sail", "keel"]),
    ("sim3",  "lantern", "ricochet", 2, ["ricochet", "ember", "broadside", "whaleoil", "lantern", "depthcharge", "sail", "tide"]),
    ("sim5",  "ram",     "cleaver",  0, ["cleaver", "ram", "broadside", "charge", "keel", "frost", "sail", "loader"]),
    ("sim7",  "sail",    "tether",   1, ["tether", "tide", "broadside", "frost", "lightning", "whirlpool", "sail", "keel"]),
    ("sim9",  "sail",    "ricochet", 2, ["ricochet", "ember", "broadside", "whaleoil", "depthcharge", "lantern", "sail", "tide"]),
    ("sim11", "ram",     "cleaver",  0, ["cleaver", "ram", "charge", "broadside", "keel", "sail", "frost"]),
    ("sim13", "lantern", "tether",   1, ["tether", "tide", "frost", "broadside", "lightning", "whirlpool", "sail", "keel"]),
    ("sim15", "sail",    "ricochet", 2, ["ricochet", "ember", "broadside", "whaleoil", "depthcharge", "mine", "sail", "tide"]),
    ("sim17", "sail",    "cleaver",  0, ["cleaver", "ram", "broadside", "sail", "charge", "keel", "frost"]),
]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/review/p21/05/evidence/weapons10.json")
    ap.add_argument("--report", default="docs/review/p21/05/evidence/weapons10.md")
    ap.add_argument("--headed", action="store_true")
    args = ap.parse_args()
    srv, base = start_server()
    t0 = time.time()
    results = []
    try:
        with sync_playwright() as pw:
            exe = chrome_path()
            br = pw.chromium.launch(**({"executable_path": exe} if exe else {}), headless=not args.headed,
                                    args=["--no-sandbox", "--disable-dev-shm-usage"])
            ctx = br.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page()
            page.set_default_timeout(240_000)
            page_errs = []
            page.on("pageerror", lambda e: page_errs.append(str(e)))
            page.on("console", lambda m: page_errs.append("console:" + m.text) if m.type == "error" else None)
            for idx, (seed, ship, focus, inject_seq, pref) in enumerate(CASES):
                if idx % 3 == 0 or idx > 0:
                    page.goto(f"{base}/preview.html?nolabels=1&seed={seed}", wait_until="load")
                    page.wait_for_function("window.__game && window.__game.menu", timeout=30_000)
                    page.wait_for_timeout(250)
                page_errs.clear()
                r = page.evaluate(RUN_JS, {"seed": seed, "ship": ship, "focus": focus, "pref": pref, "injectSeq": inject_seq})
                r["pageErrs"] = page_errs[:3]
                r["index"] = idx + 1
                results.append(r)
                print(f"[{idx+1}/10] {seed} {ship} {focus}: picked={r.get('picked')} lv={r.get('focusLevel')} "
                      f"evolved={r.get('evolved')} win={r.get('win')} t={r.get('duration')}s err={r.get('err')}", flush=True)
            br.close()
    finally:
        srv.shutdown()
    elapsed = round(time.time() - t0, 1)
    out = {"meta": {"generatedAt": time.strftime("%Y-%m-%d %H:%M:%S"), "elapsedSeconds": elapsed,
                    "viewport": "960x540", "source": "preview.html / WorldGame(Game.update 1/30)"},
           "results": results}
    outp = ROOT / args.out; outp.parent.mkdir(parents=True, exist_ok=True)
    outp.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    lines = ["# P21-05 新武器 10 局独立测试", "",
             f"- 时间：{out['meta']['generatedAt']}（{elapsed}s）；960×540 无头 Chrome；真实 `Game.update(1/30)`",
             "- 口径：每局焦点武器轮换（cleaver/tether/ricochet），bot 按焦点偏好 + 进化配套被动选卡；有道具（maxCarry=2）",
             "", "| # | 种子 | 船 | 焦点武器 | 被选(等级) | 进化 | 实战事件 | 结果 | 时长 | 等级/击杀 | 构筑 |",
             "|---|---|---|---|---|---|---|---|---|---|---|"]
    ok_pick = ok_clear = ok_evolve = 0
    ev_types = ["cleaverSlash", "tetherBind", "tetherSlam", "tetherSnap", "ricochetThrow", "ricochetHit", "markBurst"]
    for r in results:
        ev = r.get("events") or {}
        ev_txt = " ".join(f"{k}={ev.get(k,0)}" for k in ev_types if ev.get(k, 0) > 0) or "—"
        w = r.get("weapons") or {}
        build = " ".join(f"{k}{v}" for k, v in sorted(w.items(), key=lambda kv: -kv[1]))
        if r.get("picked"): ok_pick += 1
        if r.get("picked") and r.get("win"): ok_clear += 1
        if r.get("evolved"): ok_evolve += 1
        lines.append(f"| {r.get('index')} | {r.get('seed')} | {r.get('ship')} | {r.get('focus')} | "
                     f"{'是' if r.get('picked') else '否'} (Lv{r.get('focusLevel')}) | "
                     f"{','.join(r.get('evoNames') or []) or '—'} | {ev_txt} | "
                     f"{'通关' if r.get('win') else '失败'} | {r.get('duration')}s | {r.get('level')}/{r.get('kills')} | {build} |")
    new_ids = ("cleaver", "tether", "ricochet")
    any_pick = sum(1 for r in results if any((r.get("weapons") or {}).get(k, 0) > 0 for k in new_ids))
    any_clear = sum(1 for r in results if any((r.get("weapons") or {}).get(k, 0) > 0 for k in new_ids) and r.get("win"))
    per = {}
    for k in new_ids:
        held = [r for r in results if (r.get("weapons") or {}).get(k, 0) > 0]
        per[k] = (len(held), sum(1 for r in held if r.get("win")))
    lines += ["", f"- **10 局中有新武器被选入实战**：{any_pick}/10；**带新武器通关**：{any_clear}/10",
              f"- **焦点武器被选**：{ok_pick}/10；**带焦点武器通关**：{ok_clear}/10",
              f"- **三把新武器各自被选 / 通关**：回澜斩 {per['cleaver'][0]}/{per['cleaver'][1]}、绞海双索 {per['tether'][0]}/{per['tether'][1]}、裂潮轮刃 {per['ricochet'][0]}/{per['ricochet'][1]}",
              f"- **发生进化**：{ok_evolve}/10",
              f"- **页面错误**：{sum(len(r.get('pageErrs') or []) for r in results)}；运行错误：{sum(1 for r in results if r.get('err'))}"]
    rp = ROOT / args.report; rp.parent.mkdir(parents=True, exist_ok=True)
    rp.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines[-5:]))
    return 0 if all(r.get("ok") for r in results) else 1

if __name__ == "__main__":
    raise SystemExit(main())
