#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-B1 每日潮汐（Daily Tide）实跑探针：
- 真实鼠标从主菜单入口进入（模式选择 → 每日潮汐 → 起锚出海）
- 跑 3 个不同日期：种子/地图/契约/词缀固定可复现；显示今日种子与已挑战状态
- 同日首次结果记奖励，重玩不计奖励；改日期再改回旧日期不能重刷奖励
- 挑战/无尽 的狂潮相位在新模式同样生效（boss.trial = true）
- console/pageerror/HTTP = 0
"""
from __future__ import annotations

import json
import sys

sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))
from playwright.sync_api import sync_playwright  # noqa: E402

from b1_probe_common import EVIDENCE, SHOTS, PageSession, launch, start_server  # noqa: E402

BOT_JS = r"""
window.__DT = {
  pickOne() {
    const g = __game;
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    const p = g.players[g.levelup.playerId ?? 0] || g.players[0];
    let best = -1, br = 999;
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i];
      if (!c || c.picked) continue;
      if (g.levelup.pickedSet && g.levelup.pickedSet.has(i)) continue;
      if (g._choiceLegal && !g._choiceLegal(p, c)) continue;
      if (i < br) { br = i; best = i; }
    }
    if (best < 0) return false;
    g._pickChoice(best);
    return true;
  },
  steer() {
    const g = __game, p = g.players[0];
    if (!p || p.wreck) return;
    const s = p.ship;
    let tx = g.mapGen.map.center.x, ty = g.mapGen.map.center.y, best = 1e18;
    for (const o of g.xpOrbs) {
      const d = (o.x - s.x) ** 2 + (o.y - s.y) ** 2;
      if (d < best) { best = d; tx = o.x; ty = o.y; }
    }
    let dx = tx - s.x, dy = ty - s.y;
    if (s.x < 260) dx += 500;
    if (s.x > g.mapGen.map.width - 260) dx -= 500;
    if (s.y < 260) dy += 500;
    if (s.y > g.mapGen.map.height - 260) dy -= 500;
    const m = Math.hypot(dx, dy) || 1;
    g.input.channels[0] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: 0, touchId: null };
  },
  step(n) {
    const g = __game;
    for (let i = 0; i < n; i++) {
      if (g.finished) break;
      if (g.levelup && g.levelup.active) { if (!this.pickOne()) g.update(1 / 30); continue; }
      this.steer();
      g.update(1 / 30);
    }
    return this.snap();
  },
  finish(win = true) {
    const g = __game;
    for (let k = 0; k < 12; k++) { if (!this.pickOne()) break; }
    for (const p of g.players) p.pendingLevels = 0;
    if (g.levelup && g.levelup.active) g.levelup.close();
    if (!g.finished) g._finishRun(win);
    return this.snap();
  },
  snap() {
    const g = __game;
    const s = __B1P.snap();
    return Object.assign(s, {
      mapSeed: g.mapGen && g.mapGen.map ? g.mapGen.map.seed : null,
      mapTpl: g.mapGen && g.mapGen.map ? g.mapGen.map.template : null,
      mapBiome: g.mapGen && g.mapGen.map ? g.mapGen.map.biome : null,
      plan: g._b1 && g._b1.plan ? {
        day: g._b1.plan.day, seed: g._b1.plan.seed,
        contracts: g._b1.plan.contractNames, contractText: g._b1.plan.contractText,
        affix: g._b1.plan.affix, affixName: g._b1.plan.affixName,
        spawnMul: g._b1.plan.spawnMul, capMul: g._b1.plan.capMul,
        speedMul: g._b1.plan.speedMul, dmgMul: g._b1.plan.dmgMul,
        relicMul: g._b1.plan.relicMul, bonusPicks: g._b1.plan.bonusPicks,
      } : null,
      affixOverride: g.fishSchool ? g.fishSchool.affixOverride || null : null,
      bossTrial: !!(g.boss && g.boss.trial),
      lv: g.players && g.players[0] ? g.players[0].level : null,
      kills: g.director ? g.director.totalKills : 0,
      xp: g.director ? g.director.xp : 0,
      fish: g.fishSchool ? g.fishSchool.fishes.length : 0,
      shipX: g.players && g.players[0] ? +g.players[0].ship.x.toFixed(2) : null,
      shipY: g.players && g.players[0] ? +g.players[0].ship.y.toFixed(2) : null,
      hp: g.players && g.players[0] ? +g.players[0].ship.hp.toFixed(2) : null,
      firstFish: g.fishSchool && g.fishSchool.fishes[0] ? [+g.fishSchool.fishes[0].x.toFixed(2), +g.fishSchool.fishes[0].y.toFixed(2)] : null,
      menuDailyDesc: g.menu ? g.menu._modeRowDesc(g.menu.modes.find(x => x.id === 'daily_tide')) : null,
      menuDailyFoot: g.menu ? g.menu._modeRuleFoot(g.menu.modes.find(x => x.id === 'daily_tide')) : null,
    });
  },
  boot(day) {
    window.__TIDE_DAY = day;
    const g = __game;
    if (g.scene === 'result' && g._pending) g._settleRun();
    if (g.scene !== 'menu') g._toMenu();
    const mi = g.menu.modes.findIndex(m => m.id === 'daily_tide');
    g.menu.selectedMode = mi;
    g.startRun();
    if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
    window.__B1P.installFast();
    return this.snap();
  },
  settleAgain() {
    const g = __game;
    const b = g.result.buttons.find(x => x.id === 'again');
    g.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
    window.__B1P.installFast();
    return this.snap();
  },
  settleMenu() {
    const g = __game;
    const b = g.result.buttons.find(x => x.id === 'menu');
    g.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
    return this.snap();
  },
  renderResultShot(frames = 26) {
    const g = __game;
    for (let i = 0; i < frames; i++) g.result.update(1 / 30);
    g.render();
  },
};
"""


def main():
    proc, url = start_server()
    failed = []
    out = {"ok": True}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            sess = PageSession(browser, url, 960, 540)
            page = sess.page
            page.evaluate(BOT_JS)
            checks = []

            def check(name, cond, detail=""):
                checks.append({"name": name, "pass": bool(cond), "detail": detail})
                if not cond:
                    failed.append(f"{name}: {detail}")

            dates = ["20261217", "20261218", "20261219"]
            runs = []

            # 真实鼠标入口（第一天）：模式选择 → 每日潮汐 → 起锚出海
            page.evaluate("window.__TIDE_DAY='20261217'")
            chip = page.evaluate("window.__B1P.chipCenter()")
            page.mouse.click(chip["x"], chip["y"])
            page.evaluate("window.__B1P.bootMenuRender()")
            mpan = page.evaluate("window.__B1P.modePanelInfo()")
            check("入口: 菜单显示今日种子与未挑战", "20261217" in mpan["dailyDesc"] and "未挑战" in mpan["dailyDesc"], mpan["dailyDesc"])
            check("入口: 选中规则行给出种子/状态/词缀", "20261217" in mpan["dailyFoot"] and "未挑战" in mpan["dailyFoot"] and "词缀" in mpan["dailyFoot"], mpan["dailyFoot"])
            check("入口: 7 行模式不撑爆面板", len(mpan["items"]) == 7 and mpan["rowsIn"] and mpan["footIn"], json.dumps(mpan, ensure_ascii=False)[:180])
            row = page.evaluate("window.__B1P.rowCenter('daily_tide')")
            page.mouse.click(row["x"], row["y"])
            page.evaluate("window.__B1P.bootMenuRender()")
            st = page.evaluate("window.__B1P.startCenter()")
            page.mouse.click(st["x"], st["y"])
            page.evaluate("""() => { const g=__game; if (g._pendingStart) { for (let i=0;i<600 && !g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); } window.__B1P.installFast(); }""")

            for idx, day in enumerate(dates):
                if idx > 0:
                    page.evaluate(f"window.__DT.boot('{day}')")
                s = page.evaluate("window.__DT.snap()")
                plan = s["plan"]
                check(f"{day}: 种子=日期且地图固定", s["seed"] == day and (s["mapSeed"] or "").startswith(day) and s["mapTpl"] and s["mapBiome"], f"{s['seed']} / {s['mapSeed']} / {s['mapTpl']} / {s['mapBiome']}")
                check(f"{day}: 契约2条+词缀1个且注入局内", plan and len(plan["contracts"]) == 2 and plan["affix"] and s["affixOverride"] == plan["affix"], json.dumps(plan, ensure_ascii=False)[:200])
                check(f"{day}: 挑战/无尽的狂潮相位在新模式生效", s["bossTrial"] is True, str(s["bossTrial"]))
                check(f"{day}: HUD 显示今日种子与契约", s["ex"] and s["ex"]["b1"] and day in s["ex"]["b1"]["hudLine"] and plan["contracts"][0] in s["ex"]["b1"]["hudLine"], str(s["ex"]))
                # 跑一段固定帧（非仅强制结算）
                mid = page.evaluate("window.__DT.step(240)")
                check(f"{day}: 局内可正常推进（240帧无错）", mid["t"] >= 7.0 and mid["scene"] == "game", f"t={mid['t']} hp={mid['hp']}")
                # 首次通关结算
                fin = page.evaluate("window.__DT.finish(true)")
                page.evaluate("window.__DT.renderResultShot(30)")
                if idx == 0:
                    page.screenshot(path=str(SHOTS / "dailytide_result_960x540.png"))
                check(f"{day}: 首次结算带今日种子/契约/词缀", fin["resultB1"] and day in fin["resultB1"]["title"] and "首次结果" in fin["resultB1"]["short"], json.dumps(fin["resultB1"], ensure_ascii=False)[:240])
                check(f"{day}: 首次通关给既有遗物奖励且按丰潮倍率", fin["pending"]["win"] and fin["pending"]["relics"] > 0 and fin["againLabel"] == "再跑今日潮", f"relics={fin['pending']['relics']}")
                first_relics = fin["pending"]["relics"]
                page.evaluate("window.__DT.settleMenu()")
                back = page.evaluate("window.__DT.snap()")
                check(f"{day}: 回菜单显示已挑战与最佳", back["tide"] and back["tide"]["challenged"] and back["tide"]["first"] and "已挑战" in back["menuDailyDesc"] and str(back["tide"]["best"]["score"]) in back["menuDailyFoot"], f"{back['menuDailyDesc']} / {back['menuDailyFoot']}")
                runs.append({
                    "day": day, "seed": s["seed"], "mapSeed": s["mapSeed"], "mapTpl": s["mapTpl"], "mapBiome": s["mapBiome"],
                    "contracts": plan["contracts"], "affix": plan["affixName"], "affixId": plan["affix"],
                    "bossTrial": s["bossTrial"], "hudLine": s["ex"]["b1"]["hudLine"],
                    "resultTitle": fin["resultB1"]["title"], "resultShort": fin["resultB1"]["short"],
                    "firstRelics": first_relics, "best": back["tide"]["best"],
                })
                if idx == 0:
                    # 同日重玩（真实点击「再跑今日潮」）：不计奖励，不改首次结果
                    first_at = page.evaluate("() => __game.menu.trials.dailyTide().first && __game.menu.trials.dailyTide().first.at")
                    page.evaluate(f"window.__DT.boot('{day}')")
                    page.evaluate("window.__DT.step(90)")
                    page.evaluate("window.__DT.finish(true)")
                    rep = page.evaluate("window.__DT.snap()")
                    check("同日重玩: 结果为练习且不计遗物", rep["pending"]["relics"] == 0 and rep["resultB1"]["short"] and "练习" in rep["resultB1"]["short"], json.dumps(rep["resultB1"], ensure_ascii=False)[:220])
                    page.evaluate("window.__DT.settleMenu()")
                    sum1 = page.evaluate("() => __game.menu.trials.dailyTide()")
                    check("同日重玩: 首次结果不被覆盖", sum1["first"] and sum1["first"]["at"] == first_at and sum1["attempts"] >= 2, f"attempts={sum1['attempts']}")
                    # 用同一入口的 again 按钮也验证一次（应保持每日潮汐模式）
                    page.evaluate(f"window.__DT.boot('{day}')")
                    page.evaluate("window.__DT.finish(true)")
                    ag = page.evaluate("window.__DT.settleAgain()")
                    check("重开: 再跑今日潮仍为每日潮汐且种子不变", ag["scene"] == "game" and ag["mode"] == "daily_tide" and ag["seed"] == day, f"{ag['scene']} {ag['mode']} {ag['seed']}")
                    page.evaluate("window.__DT.finish(false)")
                    page.evaluate("window.__DT.settleMenu()")

            # 改系统时间刷奖励检查：去 20261219 后再回到 20261217，首次奖励仍为 0
            page.evaluate("window.__DT.boot('20261217')")
            page.evaluate("window.__DT.finish(true)")
            back0 = page.evaluate("window.__DT.snap()")
            check("防改时间: 回到已挑战日期重玩不给奖励", back0["pending"]["relics"] == 0 and back0["tide"]["challenged"], f"relics={back0['pending']['relics']}")
            page.evaluate("window.__DT.settleMenu()")

            # 可复现：两个全新上下文同日同输入，状态/地图/契约/词缀/站位/击杀完全一致
            def repro_once():
                ss = PageSession(browser, url, 960, 540)
                ss.page.evaluate(BOT_JS)
                ss.page.evaluate("window.__DT.boot('20261217')")
                ss.page.evaluate("window.__DT.step(300)")
                snap = ss.page.evaluate("window.__DT.snap()")
                errs = list(ss.errors)
                http = list(ss.http)
                ss.close()
                return snap, errs, http

            r1, e1, h1 = repro_once()
            r2, e2, h2 = repro_once()
            keys = ["seed", "mapSeed", "mapTpl", "mapBiome", "plan", "affixOverride", "bossTrial", "kills", "xp", "t", "shipX", "shipY", "hp", "firstFish", "lv"]
            diff = {k: [r1[k], r2[k]] for k in keys if r1[k] != r2[k]}
            check("可复现: 同一天同输入两次完全一致", not diff, json.dumps(diff, ensure_ascii=False)[:300])
            check("可复现: 两个全新上下文均 0 错误/0 HTTP", not e1 and not h1 and not e2 and not h2, str((e1[:2], h1[:2], e2[:2], h2[:2])))

            out["runs"] = runs
            out["checks"] = checks
            out["repro"] = {k: r1[k] for k in keys}
            out["errors"] = sess.errors
            out["http"] = sess.http
            out["fatal"] = sess.fatal()
            check("探针: console/pageerror/HTTP = 0", not sess.errors and not sess.http, str((sess.errors[:3], sess.http[:3])))
            check("探针: 无致命错误浮层", not sess.fatal().strip(), sess.fatal()[:240])
            out["ok"] = not failed
            out["failed"] = failed
            (EVIDENCE / "dailytide_probe.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
            print(json.dumps({"ok": out["ok"], "runs": runs, "repro": out["repro"], "failed": failed, "checks": len(checks)}, ensure_ascii=False, indent=2))
            sess.close()
            browser.close()
    finally:
        proc.terminate()
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
