#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-05 机制与非数值协同验证（无头 Chrome，真实 Game.update）。

逐项验证：
  - 斩浪斧：满势重斩触发碎冰（+寒潮/静滞冻结）；冲撞/冲刺追加回斩（+突进冲角）；撞角被动湿身
  - 缚潮索：系留拖拽/拖撞；被拖鱼湿身（+引雷/寒潮）；进化拖撞碎冻结（+寒潮/静滞）
  - 回潮刃：潮印死亡潮爆；燃烧带印鱼引爆油污（+鲸油/灯笼）；死亡潮爆连锁传印（+范围清场）
  - 图标矢量可达（6 个新 SVG 均注册，非占位）
用法：python3 docs/review/p21/05/tools/p21_05_mechanics.py --out docs/review/p21/05/evidence/mechanics.json --report docs/review/p21/05/evidence/mechanics.md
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

JS = r"""
async () => {
  const { CONFIG } = await import('/js/config.js');
  const { statusSystem } = await import('/js/statuses.js');
  const { hasSvgIcon } = await import('/js/design/icons.js');
  const g = window.__game; g.running = false;
  const out = { checks: {}, icons: {} };
  for (const id of ['cleaver','tether','ricochet','evo_cleaver','evo_tether','evo_ricochet']) out.icons[id] = hasSvgIcon(id);
  const fresh = () => {
    try { localStorage.clear(); } catch (e) {}
    g.restart(); g._worldReady = true; g._bake = null;
    const mi = (g.menu.modes || []).findIndex((m) => m.id === 'solo'); g.menu.selectedMode = mi >= 0 ? mi : 0;
    g.menu.selectedShip = 0; g.startRun();
    if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
    const p = g.players[0];
    g.sound.update = () => {}; g.sound.play = () => {}; g.sound.setTheme = () => {};
    g.hud.update = () => {}; g.fx.update = () => {}; g.seaLife.update = () => {};
    if (g.telemetry) { g.telemetry.event = () => {}; g.telemetry.flush = () => {}; }
    g._openingCard = true; if (p.pendingLevels) { p.pendingLevels = 0; g._pendingLevels = 0; }
    if (g.levelup.active) g.levelup.close();
    g.mode.tunePhase = () => ({ spawnRate: 0, cap: 0, speedMul: 1, dmgMul: 1 });
    g.fishSchool.fishes.length = 0;
    statusSystem.reset();
    return p;
  };
  const spawnFish = (p, x, y, kind = 'common', hp = 200) => {
    const f = g.fishSchool._makeKind(x, y, kind, 0);
    f.x = x; f.y = y; f.hp = hp; f.maxHp = hp;
    g.fishSchool.fishes.push(f);
    return f;
  };
  const stepN = (n, fn) => { for (let i = 0; i < n; i++) { if (fn) fn(i); g.update(1 / 30); } };

  // 1) 斩浪斧 + 寒潮/静滞冻结：满势重斩触发碎冰
  {
    const p = fresh();
    p.weapons.cleaver = 2; p.cleaver.setLevel(2); p.cleaver.momentum = 1; p.cleaver.timer = 0;
    const s = p.ship; s.angle = 0;
    const f = spawnFish(p, s.x + 70, s.y, 'common', 400);
    f.frozenT = 3;
    const before = statusSystem.stats.shatter;
    stepN(3);
    out.checks.cleaver_frost_shatter = {
      ok: statusSystem.stats.shatter > before,
      shatterDelta: statusSystem.stats.shatter - before,
      fishDead: !!f.dead, fishHp: +f.hp.toFixed(1),
      note: '满势重斩走 impact 重击通道，冻结目标触发碎冰',
    };
  }
  // 2) 斩浪斧 + 突进冲角：ship.ramming 期间追加回斩（dashSlash）
  {
    const p = fresh();
    p.weapons.cleaver = 2; p.cleaver.setLevel(2);
    p.weapons.charge = 2; p.charge.setLevel(2); p.charge.timer = 0;
    p.ship.angle = 0;
    const f = spawnFish(p, p.ship.x + 80, p.ship.y, 'common', 400);
    const optsSeen = [];
    const orig = p.cleaver._slash.bind(p.cleaver);
    p.cleaver._slash = (fishes, events, opts) => { optsSeen.push(opts || {}); return orig(fishes, events, opts); };
    stepN(6);
    out.checks.cleaver_charge_dash = {
      ok: optsSeen.some((o) => o.dash) && optsSeen.some((o) => o.heavy),
      optsSeen: optsSeen.map((o) => ({ heavy: !!o.heavy, dash: !!o.dash, mul: o.mul || 1 })),
      note: '突进冲角触发 ship.ramming → 斩浪斧追加回斩',
    };
  }
  // 3) 斩浪斧 + 撞角被动：重斩给命中鱼挂湿身
  {
    const p = fresh();
    p.weapons.cleaver = 2; p.cleaver.setLevel(2); p.cleaver.momentum = 1; p.cleaver.timer = 0;
    p.weapons.ram = 1; p.ship.ramLevel = 1;
    p.ship.angle = 0;
    const f = spawnFish(p, p.ship.x + 70, p.ship.y, 'common', 400);
    stepN(3);
    out.checks.cleaver_ram_wet = {
      ok: (f.wetT || 0) > 0,
      wetT: +(f.wetT || 0).toFixed(2),
      note: '撞角被动使满势重斩附带湿身',
    };
  }
  // 4) 缚潮索：系留拖拽 + 拖撞 + 打湿（接雷/冰）
  {
    const p = fresh();
    p.weapons.tether = 3; p.tether.setLevel(3); p.tether.timer = 0;
    p.weapons.lightning = 3; p.lightning.setLevel(3);
    const s = p.ship;
    const f1 = spawnFish(p, s.x + 130, s.y, 'elite', 600);
    const f2 = spawnFish(p, s.x + 150, s.y + 20, 'common', 60);
    const f3 = spawnFish(p, s.x + 150, s.y - 20, 'common', 60);
    const hist = {};
    const origOn = g.hud.onEvent.bind(g.hud);
    g.hud.onEvent = (e) => { if (e && e.type) hist[e.type] = (hist[e.type] || 0) + 1; try { origOn(e); } catch (err) {} };
    stepN(60, () => { for (const x of g.fishSchool.fishes) { if (x.dead) { x.dead = false; x.hp = 400; } if (x.hp < 100) x.hp += 50; } p.ship.hp = p.ship.maxHp; });
    const wetAny = g.fishSchool.fishes.some((x) => (x.wetT || 0) > 0);
    out.checks.tether_drag_wet = {
      ok: (hist.tetherBind || 0) > 0 && (hist.tetherSlam || 0) > 0 && wetAny,
      events: { bind: hist.tetherBind || 0, slam: hist.tetherSlam || 0, hit: hist.hit || 0 },
      wetAny, links: p.tether.links.length,
      note: '系留拖拽把鱼拴在船侧拖撞；每拍与拖撞均打湿（+引雷/寒潮）',
    };
  }
  // 5) 缚潮索进化 + 寒潮/静滞冻结：拖撞带 impact 触发碎冰
  {
    const p = fresh();
    p.weapons.tether = 2; p.tether.setLevel(2); p.tether.evolved = true; p.tether.timer = 0;
    const s = p.ship;
    const f1 = spawnFish(p, s.x + 120, s.y, 'elite', 600);
    f1.frozenT = 30;
    for (let i = 0; i < 4; i++) { const f = spawnFish(p, s.x + 140 + (i % 2) * 20, s.y + (i < 2 ? 16 : -16), 'common', 300); f.frozenT = 30; }
    const before = statusSystem.stats.shatter;
    stepN(45, () => { for (const x of g.fishSchool.fishes) { if (!x.dead) { x.frozenT = Math.max(x.frozenT || 0, 5); } else { x.dead = false; x.hp = 300; } } p.ship.hp = p.ship.maxHp; });
    out.checks.tether_evo_frost_shatter = {
      ok: statusSystem.stats.shatter > before,
      shatterDelta: statusSystem.stats.shatter - before,
      note: '绞海双索拖撞走 impact 重击通道，拖碎冻结目标（+寒潮/静滞）',
    };
  }
  // 6) 回潮刃 + 鲸油/灯笼燃烧：带印鱼燃烧死亡引爆油池
  {
    const p = fresh();
    p.weapons.ricochet = 2; p.ricochet.setLevel(2);
    const s = p.ship;
    const f = spawnFish(p, s.x + 120, s.y, 'common', 200);
    f.markT = 5; f.burnT = 2;
    statusSystem.spawnOil(f.x, f.y, 90, 3, { playerId: 0 });
    let bursts = 0; const origBurst = g.vfx.markBurst.bind(g.vfx); g.vfx.markBurst = (...a) => { bursts++; return origBurst(...a); };
    const before = statusSystem.stats.ignite;
    f.dead = true;
    stepN(2);
    out.checks.ricochet_burn_oil = {
      ok: bursts > 0 && statusSystem.stats.ignite > before,
      bursts, igniteDelta: statusSystem.stats.ignite - before,
      note: '带印鱼燃烧死亡 → 潮爆当火种引爆油池（+鲸油/灯笼/水雷油区）',
    };
  }
  // 7) 回潮刃：带印鱼死亡潮爆连锁传印（清群/连锁）
  {
    const p = fresh();
    p.weapons.ricochet = 3; p.ricochet.setLevel(3);
    const s = p.ship;
    const base = { x: s.x + 150, y: s.y };
    const list = [];
    for (let i = 0; i < 6; i++) {
      const f = spawnFish(p, base.x + (i % 3) * 16, base.y + (i < 3 ? -10 : 10), 'common', 1);
      list.push(f);
    }
    list[0].markT = 5; list[0].markDepth = 0; list[0].dead = true;
    let bursts = 0; const origBurst = g.vfx.markBurst.bind(g.vfx); g.vfx.markBurst = (...a) => { bursts++; return origBurst(...a); };
    const killsBefore = g.director.totalKills || 0;
    stepN(2);
    const killsDelta = (g.director.totalKills || 0) - killsBefore;
    out.checks.ricochet_chain = {
      ok: bursts >= 2 && killsDelta >= 3,
      bursts, killsDelta,
      note: '带印死亡 → 潮爆伤邻鱼并传印 → 下一条死亡继续炸（链深 2）',
    };
  }
  return out;
}
"""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/review/p21/05/evidence/mechanics.json")
    ap.add_argument("--report", default="docs/review/p21/05/evidence/mechanics.md")
    args = ap.parse_args()
    srv, base = start_server()
    try:
        with sync_playwright() as pw:
            exe = chrome_path()
            br = pw.chromium.launch(**({"executable_path": exe} if exe else {}), headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
            ctx = br.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page(); page.set_default_timeout(120_000)
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.goto(f"{base}/preview.html?nolabels=1", wait_until="load")
            page.wait_for_function("window.__game && window.__game.menu", timeout=30_000)
            page.wait_for_timeout(300)
            res = page.evaluate(JS)
            res["pageErrs"] = errs[:5]
            br.close()
    finally:
        srv.shutdown()
    outp = ROOT / args.out; outp.parent.mkdir(parents=True, exist_ok=True)
    outp.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    names = {
        "cleaver_frost_shatter": "斩浪斧满势重斩 + 冻结 → 碎冰",
        "cleaver_charge_dash": "斩浪斧 + 突进冲角 → 冲刺追加回斩",
        "cleaver_ram_wet": "斩浪斧 + 撞角被动 → 重斩附带湿身",
        "tether_drag_wet": "缚潮索 → 系留拖拽 / 拖撞 / 打湿（接雷/冰）",
        "tether_evo_frost_shatter": "绞海双索 + 冻结 → 拖撞碎冰",
        "ricochet_burn_oil": "回潮刃 + 燃烧/油污 → 潮爆引爆油池",
        "ricochet_chain": "回潮刃 → 死亡潮爆连锁传印",
    }
    lines = ["# P21-05 机制与非数值协同验证", "",
             "| 检查 | 结果 | 数据 | 说明 |", "|---|---|---|---|"]
    all_ok = True
    for k, label in names.items():
        c = res["checks"].get(k, {})
        ok = bool(c.get("ok")); all_ok = all_ok and ok
        data = {kk: vv for kk, vv in c.items() if kk not in ("ok", "note")}
        lines.append(f"| {label} | {'PASS' if ok else 'FAIL'} | `{json.dumps(data, ensure_ascii=False)}` | {c.get('note','')} |")
    lines.append("")
    icons_ok = all(res.get("icons", {}).values()) and len(res.get("icons", {})) == 6
    lines.append(f"- 6 个新 SVG 图标注册（w/ evo）：{'PASS' if icons_ok else 'FAIL'}（{res.get('icons')}）")
    lines.append(f"- 页面错误：{len(res.get('pageErrs') or [])}")
    lines.append(f"- **总判定：{'PASS' if all_ok and icons_ok and not res.get('pageErrs') else 'FAIL'}**")
    rp = ROOT / args.report; rp.parent.mkdir(parents=True, exist_ok=True)
    rp.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))
    return 0 if all_ok and icons_ok and not res.get("pageErrs") else 1

if __name__ == "__main__":
    raise SystemExit(main())
